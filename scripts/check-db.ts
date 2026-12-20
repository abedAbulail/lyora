import { Client } from "pg";
import { readDatabaseUrl } from "../src/lib/environment";

async function main() {
  const client = new Client({ connectionString: readDatabaseUrl(), connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    const role = await client.query<{ unsafe: boolean }>(`SELECT (rolsuper OR rolbypassrls OR EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user
    )) AS unsafe FROM pg_roles WHERE rolname = current_user`);
    if (role.rows[0]?.unsafe !== false) throw new Error("Unsafe role");
    const tables = await client.query<{ tablename: string; rowsecurity: boolean }>("SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1)", [["stores", "store_memberships", "customers", "loyalty_programs", "rewards", "loyalty_accounts", "loyalty_entries", "store_subscriptions", "subscription_events"]]);
    if (tables.rows.length !== 9 || tables.rows.some((row) => !row.rowsecurity)) throw new Error("Missing schema or RLS");
    const authTables = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1)", [["auth_users", "auth_sessions", "auth_accounts", "auth_verifications", "auth_rate_limits"]]);
    if (authTables.rows.length !== 5) throw new Error("Missing auth schema");
    const functions = await client.query<{ count: number }>("SELECT count(*)::int AS count FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=ANY($1) AND has_function_privilege(oid,'EXECUTE')", [["create_restaurant", "activate_test_subscription", "record_restaurant_loyalty", "admin_set_user_state", "customer_login_phone_account"]]);
    if (functions.rows[0]?.count !== 5) throw new Error("Missing business or customer login functions / permissions");
    const rows = await client.query("SELECT id FROM customers LIMIT 1");
    if (rows.rows.length !== 0) throw new Error("Unscoped query returned data");
    console.log("Connected. Runtime role is restricted, tenant tables exist, RLS is enabled, customer phone login is available, and unscoped reads return no customers.");
  } finally { await client.end(); }
}

main().catch(() => {
  console.error("Database check failed. Check DATABASE_URL, migrations, and role permissions. See docs/setup.md.");
  process.exitCode = 1;
});
