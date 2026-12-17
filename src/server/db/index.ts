import "server-only";
import type { PoolClient } from "pg";
import { z } from "zod";
import { getPool } from "./pool";
import { AccessDenied, authorizeStore, readIdentity, type AppIdentity } from "@/modules/accounts/access";
import type { StoreAction, StoreRole } from "@/modules/accounts/permissions";

/** userId is supplied exclusively by the verified session layer. */
export async function withIdentityTransaction<T>(userId: string, operation: (client: PoolClient, identity: AppIdentity) => Promise<T>): Promise<T> {
  const parsedId = z.uuid().parse(userId);
  const client = await getPool().connect();
  let discardConnection = false;
  try {
    await client.query("BEGIN");
    const role = await client.query<{ unsafe: boolean }>(`
      SELECT (rolsuper OR rolbypassrls OR EXISTS (
        SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user
      )) AS unsafe FROM pg_roles WHERE rolname = current_user
    `);
    if (role.rows[0]?.unsafe !== false) throw new Error("Runtime database role must not own tables or bypass RLS.");
    await client.query("SELECT set_config('app.user_id', $1, true)", [parsedId]);
    const identity = await readIdentity(client, parsedId);
    const result = await operation(client, identity);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { discardConnection = true; }
    throw error;
  } finally {
    client.release(discardConnection);
  }
}

/** Both store authorization and queries run in the same scoped transaction. */
export async function withStoreTransaction<T>(userId: string, storeId: string, action: StoreAction, operation: (client: PoolClient, identity: AppIdentity, role: StoreRole) => Promise<T>): Promise<T> {
  const parsedId = z.uuid().safeParse(storeId);
  if (!parsedId.success) throw new AccessDenied();
  return withIdentityTransaction(userId, async (client, identity) => {
    await client.query("SELECT set_config('app.store_id', $1, true)", [parsedId.data]);
    const role = await authorizeStore(client, identity, parsedId.data, action);
    return operation(client, identity, role);
  });
}
