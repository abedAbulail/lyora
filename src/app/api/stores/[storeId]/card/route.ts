import { requireApiUser } from "@/server/auth/session";
import { accessError } from "@/server/auth/http";
import { withStoreTransaction } from "@/server/db";

export async function GET(_request: Request, context: { params: Promise<{ storeId: string }> }) {
  try {
    const user = await requireApiUser();
    const { storeId } = await context.params;
    const profile = await withStoreTransaction(user.id, storeId, "view_own_card", async (client, identity) => {
      const result = await client.query("SELECT id, display_name FROM customers WHERE store_id = $1 AND user_id = $2 AND archived_at IS NULL", [storeId, identity.id]);
      return result.rows[0];
    });
    return Response.json(profile, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return accessError(error); }
}
