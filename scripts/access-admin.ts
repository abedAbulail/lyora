import { z } from "zod";
import type { MigrationConnection } from "./migration-runner";

export const accessAssignment = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: z.enum(["platform_admin", "user", "owner", "employee", "customer", "revoke"]),
  store: z.uuid().optional(),
}).refine((value) => ["platform_admin", "user"].includes(value.role) ? !value.store : !!value.store);

export async function assignAccess(connection: MigrationConnection, input: z.input<typeof accessAssignment>) {
  const assignment = accessAssignment.parse(input);
  await connection.query("BEGIN");
  try {
    const user = await connection.query(`SELECT u.id, u.display_name FROM app_users u
      JOIN auth_users a ON a.id = u.auth_user_id
      WHERE a.email = $1 AND a.email_verified = true AND u.disabled_at IS NULL FOR UPDATE OF u`, [assignment.email]);
    if (!user.rows[0]) throw new Error("A verified, active account is required.");
    const userId = user.rows[0].id;
    if (["platform_admin", "user"].includes(assignment.role)) {
      await connection.query("UPDATE app_users SET platform_role = $1 WHERE id = $2", [assignment.role, userId]);
    } else {
      const store = await connection.query("SELECT id FROM stores WHERE id = $1 AND status = 'active' FOR UPDATE", [assignment.store]);
      if (!store.rows.length) throw new Error("An active store is required.");
      if (assignment.role === "revoke") {
        await connection.query("UPDATE store_memberships SET disabled_at = now() WHERE store_id = $1 AND user_id = $2", [assignment.store, userId]);
        await connection.query("UPDATE customers SET archived_at = now() WHERE store_id = $1 AND user_id = $2", [assignment.store, userId]);
      } else if (assignment.role === "customer") {
        await connection.query("INSERT INTO customers (store_id, user_id, display_name) VALUES ($1, $2, $3) ON CONFLICT (store_id, user_id) DO UPDATE SET archived_at = NULL", [assignment.store, userId, user.rows[0].display_name]);
      } else {
        await connection.query("INSERT INTO store_memberships (store_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT (store_id, user_id) DO UPDATE SET role = EXCLUDED.role, disabled_at = NULL", [assignment.store, userId, assignment.role]);
      }
    }
    await connection.query("INSERT INTO access_audit (target_user_id, store_id, action, assigned_role) VALUES ($1, $2, 'assign_access', $3)", [userId, assignment.store ?? null, assignment.role]);
    await connection.query("COMMIT");
  } catch (error) { await connection.query("ROLLBACK"); throw error; }
}
