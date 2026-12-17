import "server-only";
import { hashPassword } from "better-auth/crypto";
import { AccessDenied } from "@/modules/accounts/access";
import type { BusinessRequest } from "@/modules/stores/schemas";
import { withIdentityTransaction } from "./db";

export function testSubscriptionsEnabled() {
  return process.env.NODE_ENV !== "production" && process.env.ENABLE_TEST_SUBSCRIPTIONS === "true";
}

export async function executeBusiness(userId: string, request: BusinessRequest) {
  return withIdentityTransaction(userId, async (client, identity) => {
    switch (request.action) {
      case "create_restaurant": {
        const result = await client.query<{ store_id: string }>("SELECT create_restaurant($1,$2,$3,$4) AS store_id", [request.name, request.kind, request.phone, request.address]);
        return { storeId: result.rows[0].store_id };
      }
      case "admin_create_restaurant": {
        if (identity.platformRole !== "platform_admin") throw new AccessDenied();
        const hash = await hashPassword(request.password);
        const owner = await client.query<{ id: string }>("SELECT admin_create_owner($1,$2,$3) AS id", [request.ownerName, request.email, hash]);
        const result = await client.query<{ store_id: string }>("SELECT create_restaurant($1,$2,$3,$4,$5) AS store_id", [request.name, request.kind, request.phone, request.address, owner.rows[0].id]);
        return { storeId: result.rows[0].store_id };
      }
      case "activate_subscription": {
        if (!testSubscriptionsEnabled()) throw new AccessDenied();
        await client.query("SELECT set_config('app.test_mode','on',true)");
        await client.query("SELECT activate_test_subscription($1)", [request.storeId]);
        return { activated: true };
      }
      case "set_status":
        if (identity.platformRole !== "platform_admin") throw new AccessDenied();
        await client.query("SELECT admin_set_restaurant_status($1,$2)", [request.storeId, request.status]);
        return { updated: true };
      case "set_user_state":
        if (identity.platformRole !== "platform_admin") throw new AccessDenied();
        await client.query("SELECT admin_set_user_state($1,$2)", [request.userId, request.disabled]);
        return { updated: true };
      case "update_restaurant":
        await client.query("SELECT update_restaurant($1,$2,$3,$4,$5)", [request.storeId, request.name, request.phone, request.address, request.kind]);
        return { updated: true };
      case "join_restaurant":
        await client.query("SELECT join_restaurant($1)", [request.storeId]);
        return { storeId: request.storeId };
      case "add_customer":
        await client.query("SELECT add_restaurant_customer($1,$2,$3)", [request.storeId, request.name, request.phone]);
        return { created: true };
      case "create_reward":
        await client.query("SELECT create_restaurant_reward($1,$2,$3)", [request.storeId, request.name, request.cost]);
        return { created: true };
      case "earn":
        await client.query("SELECT record_restaurant_loyalty($1,$2,'earn',$3,NULL,$4)", [request.storeId, request.accountId, request.amount, request.requestKey]);
        return { recorded: true };
      case "redeem":
        await client.query("SELECT record_restaurant_loyalty($1,$2,'redeem',NULL,$3,$4)", [request.storeId, request.accountId, request.rewardId, request.requestKey]);
        return { recorded: true };
    }
  });
}
