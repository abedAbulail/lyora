import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../scripts/migration-runner";
import { AccessDenied, authorizeStore, listAccessibleStores, readIdentity } from "../src/modules/accounts/access";
import type { StoreAction } from "../src/modules/accounts/permissions";

const db = new PGlite();
const keys = ["storeA", "storeB", "owner", "employee", "customer", "stranger", "admin", "disabled", "revoked"];
const ids = Object.fromEntries(keys.map((key) => [key, randomUUID()]));

before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({ async query(sql, params) {
    if (params) return db.query<Record<string, unknown>>(sql, params);
    const result = await db.exec(sql);
    return { rows: (result.at(-1)?.rows ?? []) as Record<string, unknown>[] };
  } });
  for (const key of keys.filter((key) => !key.startsWith("store"))) {
    await db.query("INSERT INTO app_users (id, email, display_name, platform_role, disabled_at) VALUES ($1, $2, $3, $4, $5)", [ids[key], `${key}@example.test`, key, key === "admin" ? "platform_admin" : "user", key === "disabled" ? new Date() : null]);
  }
  await db.query("INSERT INTO stores (id, name, slug) VALUES ($1, 'Store A', 'store-a'), ($2, 'Store B', 'store-b')", [ids.storeA, ids.storeB]);
  for (const [key, role] of [["owner", "owner"], ["employee", "employee"], ["revoked", "employee"], ["disabled", "owner"]]) {
    await db.query("INSERT INTO store_memberships (store_id, user_id, role, disabled_at) VALUES ($1, $2, $3, $4)", [ids.storeA, ids[key], role, key === "revoked" ? new Date() : null]);
  }
  for (const key of ["customer", "revoked"]) await db.query("INSERT INTO customers (store_id, user_id, display_name) VALUES ($1, $2, $3)", [ids.storeA, ids[key], key]);
});
after(async () => { await db.close(); });

async function asUser<T>(userId: string, storeId: string | null, work: () => Promise<T>) {
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    await db.query("SELECT set_config('app.user_id', $1, true)", [userId]);
    if (storeId) await db.query("SELECT set_config('app.store_id', $1, true)", [storeId]);
    return await work();
  } finally { await db.exec("ROLLBACK"); }
}

async function allowed(user: string, store: string, action: StoreAction) {
  return asUser(ids[user], ids[store], async () => authorizeStore(db, await readIdentity(db, ids[user]), ids[store], action));
}

test("owner can manage their team; employee cannot escalate to owner operations", async () => {
  assert.equal(await allowed("owner", "storeA", "manage_team"), "owner");
  assert.equal(await allowed("employee", "storeA", "award_loyalty"), "employee");
  await assert.rejects(allowed("employee", "storeA", "manage_team"), AccessDenied);
  await assert.rejects(allowed("employee", "storeA", "manage_store"), AccessDenied);
});

test("an authenticated user cannot access another store by supplying its UUID", async () => {
  await assert.rejects(allowed("owner", "storeB", "view_store"), AccessDenied);
  await assert.rejects(allowed("stranger", "storeA", "view_store"), AccessDenied);
});

test("customer access is limited to their own card, not staff or customer lists", async () => {
  assert.equal(await allowed("customer", "storeA", "view_own_card"), "customer");
  await assert.rejects(allowed("customer", "storeA", "view_customers"), AccessDenied);
  await assert.rejects(allowed("customer", "storeA", "award_loyalty"), AccessDenied);
});

test("disabled identities and revoked memberships fail closed even with a customer profile", async () => {
  await assert.rejects(allowed("disabled", "storeA", "manage_store"), (error: unknown) => error instanceof AccessDenied && error.status === 401);
  await assert.rejects(allowed("revoked", "storeA", "view_own_card"), AccessDenied);
  await assert.rejects(allowed("revoked", "storeA", "view_store"), AccessDenied);
});

test("platform administrator role does not implicitly bypass store authorization", async () => {
  await asUser(ids.admin, null, async () => assert.equal((await readIdentity(db, ids.admin)).platformRole, "platform_admin"));
  await assert.rejects(allowed("admin", "storeA", "manage_store"), AccessDenied);
});

test("store discovery returns only active access, including a customer's store", async () => {
  for (const [user, role] of [["owner", "owner"], ["employee", "employee"], ["customer", "customer"]]) {
    await asUser(ids[user], null, async () => {
      const stores = await listAccessibleStores(db, await readIdentity(db, ids[user]));
      assert.deepEqual(stores.map((store) => [store.id, store.role]), [[ids.storeA, role]]);
    });
  }
  await asUser(ids.revoked, null, async () => assert.deepEqual(await listAccessibleStores(db, await readIdentity(db, ids.revoked)), []));
});

test("suspended store immediately rejects previously authorized members", async () => {
  await db.query("UPDATE stores SET status = 'suspended' WHERE id = $1", [ids.storeA]);
  try { await assert.rejects(allowed("owner", "storeA", "view_store"), AccessDenied); }
  finally { await db.query("UPDATE stores SET status = 'active' WHERE id = $1", [ids.storeA]); }
});
