import { Client } from "pg";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { readMigrationUrl } from "../src/lib/environment";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Local admin bootstrap is disabled in production.");
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 8) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.");
  const databaseUrl = new URL(readMigrationUrl());
  if (!["localhost", "127.0.0.1", "[::1]"].includes(databaseUrl.hostname)) throw new Error("Local bootstrap requires a local database.");
  const client = new Client({ connectionString: databaseUrl.href, connectionTimeoutMillis: 5000 });
  try {
    await client.connect(); await client.query("BEGIN");
    const existing = await client.query<{ id: string }>("SELECT id FROM auth_users WHERE email=$1 FOR UPDATE", [email]);
    let id = existing.rows[0]?.id;
    if (!id) {
      const created = await client.query<{ id: string }>("INSERT INTO auth_users(name,email,email_verified) VALUES('مدير المنصة',$1,true) RETURNING id", [email]);
      id = created.rows[0].id;
    } else await client.query("UPDATE auth_users SET email_verified=true WHERE id=$1", [id]);
    const credentials = await client.query<{ id: string; password: string }>("SELECT id,password FROM auth_accounts WHERE user_id=$1 AND provider_id='credential'", [id]);
    const credential = credentials.rows[0];
    if (!credential || !await verifyPassword({ hash: credential.password, password })) {
      const hash = await hashPassword(password);
      if (credential) await client.query("UPDATE auth_accounts SET password=$1,updated_at=now() WHERE id=$2", [hash, credential.id]);
      else await client.query("INSERT INTO auth_accounts(user_id,account_id,provider_id,password) VALUES($1::uuid,$1::text,'credential',$2)", [id, hash]);
      await client.query("DELETE FROM auth_sessions WHERE user_id=$1", [id]);
    }
    await client.query("UPDATE app_users SET platform_role='platform_admin',disabled_at=NULL WHERE id=$1", [id]);
    await client.query("INSERT INTO access_audit(target_user_id,action,assigned_role) VALUES($1,'bootstrap_local_admin','platform_admin')", [id]);
    await client.query("COMMIT");
    console.log("Local administrator is ready. Credentials are read from .env and were not printed.");
  } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
  finally { await client.end(); }
}
main().catch(() => { console.error("Admin bootstrap failed. Check .env and the local database. Production is not supported."); process.exitCode = 1; });
