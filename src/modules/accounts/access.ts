import { z } from "zod";
import { canPerform, type StoreAction, type StoreRole } from "./permissions";

export interface AccessConnection {
  query<Row extends Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Row[] }>;
}

export class AccessDenied extends Error {
  constructor(public readonly status: 401 | 403 = 403) {
    super(status === 401 ? "Authentication required" : "Access denied");
  }
}

export interface AppIdentity {
  id: string;
  platformRole: "user" | "platform_admin";
}

/** userId must originate from a verified server session. */
export async function readIdentity(
  connection: AccessConnection,
  userId: string,
): Promise<AppIdentity> {
  if (!z.uuid().safeParse(userId).success) throw new AccessDenied(401);
  const result = await connection.query<{
    id: string;
    platform_role: "user" | "platform_admin";
  }>(
    "SELECT id, platform_role FROM app_users WHERE id = $1 AND disabled_at IS NULL",
    [userId],
  );
  if (!result.rows[0]) throw new AccessDenied(401);
  return { id: result.rows[0].id, platformRole: result.rows[0].platform_role };
}

export async function authorizeStore(
  connection: AccessConnection,
  identity: AppIdentity,
  storeId: string,
  action: StoreAction,
): Promise<StoreRole> {
  if (!z.uuid().safeParse(storeId).success) throw new AccessDenied();
  const stores = await connection.query(
    "SELECT id FROM stores WHERE id = $1 AND status = 'active'",
    [storeId],
  );
  if (!stores.rows.length) throw new AccessDenied();
  const memberships = await connection.query<{
    role: "owner" | "employee";
    disabled_at: Date | null;
    permissions?: string[];
  }>(
    "SELECT role, disabled_at, permissions FROM store_memberships WHERE store_id = $1 AND user_id = $2",
    [storeId, identity.id],
  );
  const membership = memberships.rows[0];
  // A revoked staff membership must not fall back to customer privileges.
  if (membership?.disabled_at) throw new AccessDenied();
  const custom: Partial<Record<StoreAction, string>> = {
    view_customers: "customers",
    award_loyalty: "earn",
    redeem_rewards: "redeem",
  };
  if (
    membership?.role === "employee" &&
    custom[action] &&
    membership.permissions &&
    !membership.permissions.includes(custom[action]!)
  )
    throw new AccessDenied();
  if (membership && canPerform(membership.role, action)) return membership.role;
  if (action === "view_own_card") {
    const customers = await connection.query(
      "SELECT id FROM customers WHERE store_id = $1 AND user_id = $2 AND archived_at IS NULL",
      [storeId, identity.id],
    );
    if (customers.rows.length) return "customer";
  }
  throw new AccessDenied();
}

export async function listAccessibleStores(
  connection: AccessConnection,
  identity: AppIdentity,
) {
  const result = await connection.query<{
    id: string;
    name: string;
    role: StoreRole;
  }>(
    `
    SELECT s.id, s.name, CASE WHEN m.role IS NOT NULL THEN m.role ELSE 'customer' END AS role
    FROM stores s
    LEFT JOIN store_memberships m ON m.store_id = s.id AND m.user_id = $1
    LEFT JOIN customers c ON c.store_id = s.id AND c.user_id = $1 AND c.archived_at IS NULL
    WHERE s.status = 'active' AND (
      (m.user_id IS NOT NULL AND m.disabled_at IS NULL) OR (m.user_id IS NULL AND c.id IS NOT NULL)
    ) ORDER BY s.name, s.id
  `,
    [identity.id],
  );
  return result.rows;
}
