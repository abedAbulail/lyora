import { requireApiUser } from "@/server/auth/session";
import { accessError } from "@/server/auth/http";
import { withStoreTransaction } from "@/server/db";

export async function GET(_request: Request, context: { params: Promise<{ storeId: string }> }) {
  try {
    const user = await requireApiUser();
    const { storeId } = await context.params;
    const store = await withStoreTransaction(user.id, storeId, "view_store", async (client, _identity, role) => {
      const result = await client.query<{ id: string; name: string; slug: string }>("SELECT id, name, slug FROM stores WHERE id = $1", [storeId]);
      return { ...result.rows[0], role };
    });
    return Response.json(store, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return accessError(error); }
}
