import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { migrate } from "../scripts/migration-runner";
import { createAuth } from "../src/server/auth/config";
import type { AuthMessage } from "../src/server/auth/email";
import { readAuthEnvironment } from "../src/server/auth/environment";
import { AccessDenied, readIdentity } from "../src/modules/accounts/access";
import { assignAccess } from "../scripts/access-admin";

const db = new PGlite();
const kysely = new Kysely<Record<string, Record<string, unknown>>>({ dialect: new PGliteDialect({ pglite: db }) });
const messages: AuthMessage[] = [];
const origin = "http://localhost:3000";
const email = "member@example.test";
const password = "Test password with spaces 42!";
let userId: string;
const auth = createAuth({
  database: { db: kysely, type: "postgres", transaction: true },
  secret: randomBytes(32).toString("hex"), origin, production: false,
  sendEmail: async (message) => { messages.push(message); },
  isUserActive: async (id) => (await db.query("SELECT id FROM app_users WHERE id = $1 AND disabled_at IS NULL", [id])).rows.length === 1,
});

async function post(path: string, body: Record<string, unknown>, cookie?: string, requestOrigin = origin) {
  return auth.handler(new Request(`${origin}/api/auth/${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: requestOrigin, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body),
  }));
}
async function getSession(cookie: string) {
  const response = await auth.handler(new Request(`${origin}/api/auth/get-session`, { headers: { Cookie: cookie } }));
  return response.json();
}
async function signIn() {
  const response = await post("sign-in/email", { email, password });
  assert.equal(response.status, 200);
  const header = response.headers.getSetCookie().find((value) => value.startsWith("lyora.session_token="));
  assert.ok(header, "a server-issued session cookie is required");
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  return header.split(";")[0];
}

before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({ async query(sql, params) {
    if (params) return db.query<Record<string, unknown>>(sql, params);
    const result = await db.exec(sql);
    return { rows: (result.at(-1)?.rows ?? []) as Record<string, unknown>[] };
  } });
  await db.exec("SET ROLE lyora_app");
  const registration = await post("sign-up/email", { name: "Test Member", email, password, platform_role: "platform_admin", role: "owner", callbackURL: `${origin}/login` });
  assert.equal(registration.status, 200);
  userId = (await registration.json()).user.id;
  const unverified = await post("sign-in/email", { email, password });
  assert.equal(unverified.status, 403);
  const verification = messages.find((message) => message.purpose === "verify" && message.to === email);
  assert.ok(verification);
  const response = await auth.handler(new Request(verification.url));
  assert.ok([200, 302, 303].includes(response.status));
});
beforeEach(async () => { await db.query("DELETE FROM auth_rate_limits"); });
after(async () => { await kysely.destroy(); });

test("public registration provisions a normal identity and cannot self-assign a role", async () => {
  const identity = await readIdentity(db, userId);
  assert.equal(identity.platformRole, "user");
  const memberships = await db.query("SELECT * FROM store_memberships WHERE user_id = $1", [userId]);
  assert.deepEqual(memberships.rows, []);
  await assert.rejects(db.query("UPDATE app_users SET platform_role = 'platform_admin' WHERE id = $1", [userId]), (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === "42501");
});

test("passwords are hashed, valid credentials produce a verified session, wrong credentials fail", async () => {
  const accounts = await db.query<{ password: string }>("SELECT password FROM auth_accounts WHERE user_id = $1", [userId]);
  assert.ok(accounts.rows[0].password);
  assert.notEqual(accounts.rows[0].password, password);
  const cookie = await signIn();
  const session = await getSession(cookie);
  assert.equal(session.user.id, userId);
  assert.equal(session.user.emailVerified, true);
  const wrong = await post("sign-in/email", { email, password: "Incorrect password 42!" });
  assert.equal(wrong.status, 401);
});

test("forged cookies and expired database sessions are rejected", async () => {
  const cookie = await signIn();
  assert.equal(await getSession(`${cookie}tampered`), null);
  await db.query("UPDATE auth_sessions SET expires_at = now() - interval '1 day' WHERE user_id = $1", [userId]);
  assert.equal(await getSession(cookie), null);
});

test("sign-out invalidates the server session, including a replayed cookie", async () => {
  const cookie = await signIn();
  const response = await post("sign-out", {}, cookie);
  assert.equal(response.status, 200);
  assert.equal(await getSession(cookie), null);
});

test("cross-origin credential requests are rejected", async () => {
  const response = await post("sign-in/email", { email, password }, undefined, "https://attacker.example");
  assert.equal(response.status, 403);
});

test("login rate limiting persists in the database and rejects the sixth attempt", async () => {
  for (let index = 0; index < 5; index++) {
    const response = await post("sign-in/email", { email, password: "Wrong password 42!" });
    assert.equal(response.status, 401);
  }
  assert.equal((await post("sign-in/email", { email, password: "Wrong password 42!" })).status, 429);
});

test("disabled users cannot start a session and existing app access is rejected", async () => {
  await db.exec("RESET ROLE");
  await db.query("UPDATE app_users SET disabled_at = now() WHERE id = $1", [userId]);
  await db.exec("SET ROLE lyora_app");
  try {
    await assert.rejects(readIdentity(db, userId), AccessDenied);
    assert.equal((await post("sign-in/email", { email, password })).status, 403);
  } finally {
    await db.exec("RESET ROLE");
    await db.query("UPDATE app_users SET disabled_at = NULL WHERE id = $1", [userId]);
    await db.exec("SET ROLE lyora_app");
  }
});

test("password reset is single-use, revokes old sessions, and uses a generic response for unknown email", async () => {
  const cookie = await signIn();
  const known = await post("request-password-reset", { email, redirectTo: `${origin}/reset-password` });
  const unknown = await post("request-password-reset", { email: "unknown@example.test", redirectTo: `${origin}/reset-password` });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(await known.json(), await unknown.json());
  const message = messages.findLast((message) => message.purpose === "reset" && message.to === email);
  assert.ok(message);
  const callback = await auth.handler(new Request(message.url));
  const location = callback.headers.get("location");
  assert.ok(location);
  const token = new URL(location).searchParams.get("token");
  assert.ok(token);
  const newPassword = "A different password with spaces 99!";
  assert.equal((await post("reset-password", { token, newPassword })).status, 200);
  assert.equal(await getSession(cookie), null);
  assert.equal((await post("reset-password", { token, newPassword })).status, 400);
  assert.equal((await post("sign-in/email", { email, password })).status, 401);
  assert.equal((await post("sign-in/email", { email, password: newPassword })).status, 200);
});

test("production rejects preview mail, HTTP origins, and missing secrets", () => {
  const base = { AUTH_URL: "https://lyora.example", AUTH_SECRET: randomBytes(32).toString("hex"), NODE_ENV: "production", SMTP_URL: "smtps://example.test", AUTH_EMAIL_FROM: "accounts@example.test" };
  assert.throws(() => readAuthEnvironment({ ...base, AUTH_EMAIL_MODE: "preview" }), /preview is local only/);
  assert.throws(() => readAuthEnvironment({ ...base, AUTH_URL: "http://lyora.example" }), /HTTPS/);
  assert.throws(() => readAuthEnvironment({ ...base, AUTH_SECRET: "short" }), /configuration/);
});

test("hosted testing works without SMTP and explicit SMTP still requires credentials", () => {
  const base = { AUTH_URL: "https://lyora-pi.vercel.app", AUTH_SECRET: randomBytes(32).toString("hex"), NODE_ENV: "production" };
  assert.equal(readAuthEnvironment(base).AUTH_EMAIL_MODE, "disabled");
  assert.equal(readAuthEnvironment({ ...base, AUTH_EMAIL_MODE: "disabled" }).AUTH_EMAIL_MODE, "disabled");
  assert.throws(() => readAuthEnvironment({ ...base, AUTH_EMAIL_MODE: "smtp" }), /SMTP_URL and AUTH_EMAIL_FROM/);
  assert.throws(() => readAuthEnvironment({ ...base, AUTH_URL: "http://localhost:3000" }), /HTTPS/);
});

test("owner-only provisioning requires a verified account and audits grants and revocation", async () => {
  await db.exec("RESET ROLE");
  const connection = { async query(sql: string, params?: unknown[]) {
    if (params) return db.query<Record<string, unknown>>(sql, params);
    const results = await db.exec(sql);
    return { rows: (results.at(-1)?.rows ?? []) as Record<string, unknown>[] };
  } };
  try {
    const store = await db.query<{ id: string }>("INSERT INTO stores (name, slug) VALUES ('Provisioning test', 'provisioning-test') RETURNING id");
    const storeId = store.rows[0].id;
    await db.query("INSERT INTO auth_users (name, email) VALUES ('Unverified user', 'unverified@example.test')");
    await assert.rejects(assignAccess(connection, { email: "unverified@example.test", role: "owner", store: storeId }), /verified, active account/);
    await assignAccess(connection, { email, role: "employee", store: storeId });
    await assignAccess(connection, { email, role: "customer", store: storeId });
    await assignAccess(connection, { email, role: "revoke", store: storeId });
    const member = await db.query<{ disabled_at: Date | null }>("SELECT disabled_at FROM store_memberships WHERE user_id = $1 AND store_id = $2", [userId, storeId]);
    assert.ok(member.rows[0].disabled_at);
    const customers = await db.query<{ archived_at: Date | null }>("SELECT archived_at FROM customers WHERE user_id = $1 AND store_id = $2", [userId, storeId]);
    assert.ok(customers.rows[0].archived_at);
    const audit = await db.query("SELECT * FROM access_audit WHERE target_user_id = $1", [userId]);
    assert.equal(audit.rows.length, 3);
  } finally { await db.exec("SET ROLE lyora_app"); }
});
