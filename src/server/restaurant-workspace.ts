import "server-only";
import { hashPassword } from "better-auth/crypto";
import { withIdentityTransaction } from "./db";
import type { RestaurantMutation } from "@/modules/stores/restaurant";
import { restaurantFilters } from "@/modules/stores/restaurant";
import { z } from "zod";

export type RestaurantRecord = Record<string, unknown>;
export async function restaurantContext(userId: string, storeId: string) {
  z.uuid().parse(storeId);
  return withIdentityTransaction(
    userId,
    async (client) =>
      (
        await client.query<{ r: RestaurantRecord }>(
          "SELECT r FROM restaurant_records($1,'context') r",
          [storeId],
        )
      ).rows[0].r,
  );
}
export async function restaurantList(
  userId: string,
  storeId: string,
  kind: string,
  raw: unknown = {},
) {
  z.uuid().parse(storeId);
  z.enum([
    "customers",
    "employees",
    "rewards",
    "activity",
    "transactions",
  ]).parse(kind);
  const f = restaurantFilters.parse(raw);
  return withIdentityTransaction(userId, async (client) => {
    const args: unknown[] = [storeId, kind];
    const bind = (v: unknown) => {
      args.push(v);
      return "$" + args.length;
    };
    const terms: string[] = [];
    if (f.q) {
      const param = bind("%" + f.q.replace(/[\\%_]/g, "\\$&") + "%");
      if (kind === "customers" && /^[+\d\s()\-]+$/.test(f.q)) {
        const phone = bind("%" + f.q.replace(/\D/g, "") + "%");
        terms.push(`(r::text ILIKE ${param} OR r->>'phone' ILIKE ${phone})`);
      } else terms.push(`r::text ILIKE ${param}`);
    }
    if (f.customerId)
      terms.push(`coalesce(r->>'customer_id',r->>'id')=${bind(f.customerId)}`);
    if (f.status && kind === "employees")
      terms.push(
        f.status === "active"
          ? `r->>'disabled_at' IS NULL AND r->>'account_disabled_at' IS NULL`
          : `(r->>'disabled_at' IS NOT NULL OR r->>'account_disabled_at' IS NOT NULL)`,
      );
    if (kind === "rewards" && f.status === "active")
      terms.push("r->>'enabled'='true' AND r->>'archived_at' IS NULL");
    const where = terms.length ? "WHERE " + terms.join(" AND ") : "";
    const result = await client.query<{
      rows: RestaurantRecord[];
      total: string;
    }>(
      `WITH filtered AS MATERIALIZED (SELECT r FROM restaurant_records($1,$2) r ${where}), page AS (SELECT r FROM filtered ORDER BY r->>'created_at' DESC,r->>'id' LIMIT 20 OFFSET ${(f.page - 1) * 20}) SELECT coalesce((SELECT jsonb_agg(r ORDER BY r->>'created_at' DESC,r->>'id') FROM page),'[]') AS rows,(SELECT count(*) FROM filtered) AS total`,
      args,
    );
    return { rows: result.rows[0].rows, total: Number(result.rows[0].total) };
  });
}
export async function restaurantStats(userId: string, storeId: string) {
  z.uuid().parse(storeId);
  return withIdentityTransaction(userId, async (client) => {
    await client.query("SELECT restaurant_require($1,'history')", [storeId]);
    const result = await client.query<{
      data: {
        counts: Record<string, number | string>;
        top: RestaurantRecord | null;
      };
    }>(
      `WITH today AS (SELECT date_trunc('day',now() AT TIME ZONE timezone) AT TIME ZONE timezone AS start FROM stores WHERE id=$1), entries AS MATERIALIZED (SELECT * FROM loyalty_entries WHERE store_id=$1 AND created_at>=(SELECT start FROM today))
 SELECT jsonb_build_object('counts',jsonb_build_object(
 'employees',(SELECT count(*) FROM store_memberships WHERE store_id=$1 AND role='employee'),
 'activeEmployees',(SELECT count(*) FROM store_memberships m JOIN app_users u ON u.id=m.user_id WHERE m.store_id=$1 AND m.role='employee' AND m.disabled_at IS NULL AND u.disabled_at IS NULL),
 'inactiveEmployees',(SELECT count(*) FROM store_memberships m JOIN app_users u ON u.id=m.user_id WHERE m.store_id=$1 AND m.role='employee' AND (m.disabled_at IS NOT NULL OR u.disabled_at IS NOT NULL)),
 'customersToday',(SELECT count(DISTINCT account_id) FROM entries),
 'customers',(SELECT count(*) FROM customers WHERE store_id=$1 AND archived_at IS NULL),
 'earnedToday',(SELECT coalesce(sum(amount),0)::text FROM entries WHERE kind='earn'),
 'redeemedToday',(SELECT coalesce(-sum(amount),0)::text FROM entries WHERE kind='redeem'),
 'deductedToday',(SELECT coalesce(-sum(amount),0)::text FROM entries WHERE kind='adjustment' AND amount<0),
 'redemptions',(SELECT count(*) FROM loyalty_entries WHERE store_id=$1 AND kind='redeem')),
 'top',(SELECT to_jsonb(r) FROM (SELECT c.display_name AS name,sum(e.amount)::text AS earned FROM entries e JOIN loyalty_accounts a ON a.store_id=$1 AND a.id=e.account_id JOIN customers c ON c.store_id=$1 AND c.id=a.customer_id WHERE e.kind='earn' GROUP BY c.id ORDER BY sum(e.amount) DESC,c.id LIMIT 1) r)) AS data`,
      [storeId],
    );
    return result.rows[0].data;
  });
}
export async function restaurantMutate(
  userId: string,
  storeId: string,
  input: RestaurantMutation,
) {
  if (input.action !== "create") z.uuid().parse(storeId);
  const hash =
    input.action === "employee" && input.password
      ? await hashPassword(input.password)
      : null;
  return withIdentityTransaction(userId, async (client) => {
    if (input.action === "create") {
      const s = input.settings;
      const created = await client.query<{ id: string }>(
        "SELECT create_restaurant($1,$2,$3,$4) AS id",
        [s.name, s.kind, s.phone, s.address],
      );
      const id = created.rows[0].id;
      await client.query("SELECT restaurant_configure($1,$2)", [
        id,
        JSON.stringify(s),
      ]);
      for (const r of s.rewards)
        await client.query("SELECT restaurant_reward($1,NULL,$2)", [
          id,
          JSON.stringify({ ...r, active: true }),
        ]);
      return { storeId: id };
    }
    if (input.action === "settings")
      await client.query("SELECT restaurant_configure($1,$2)", [
        storeId,
        JSON.stringify(input.settings),
      ]);
    else if (input.action === "employee") {
      const safe = {
        name: input.name,
        phone: input.phone,
        email: input.email,
        permissions: input.permissions,
        active: input.active,
      };
      const r = await client.query<{ id: string }>(
        "SELECT restaurant_employee($1,$2,$3,$4) AS id",
        [storeId, input.userId ?? null, JSON.stringify(safe), hash],
      );
      return { id: r.rows[0].id };
    } else if (input.action === "customer") {
      const r = await client.query<{ id: string }>(
        "SELECT restaurant_customer($1,$2,$3) AS id",
        [storeId, input.name, input.phone],
      );
      return { customerId: r.rows[0].id };
    } else if (input.action === "purchase") {
      const r = await client.query<{ id: string }>("SELECT restaurant_purchase($1,$2) AS id",[storeId,JSON.stringify(input)]);
      return { transactionId: r.rows[0].id };
    } else if (input.action === "reward")
      await client.query("SELECT restaurant_reward($1,$2,$3)", [
        storeId,
        input.rewardId ?? null,
        JSON.stringify(input),
      ]);
    else if (input.action === "delete_reward")
      await client.query("SELECT restaurant_reward($1,$2,'{}',true)", [
        storeId,
        input.rewardId,
      ]);
    else {
      const r = await client.query<{ id: string }>(
        "SELECT restaurant_transaction($1,$2) AS id",
        [storeId, JSON.stringify(input)],
      );
      return { transactionId: r.rows[0].id };
    }
    return { updated: true };
  });
}
