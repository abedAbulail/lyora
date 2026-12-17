import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../scripts/migration-runner";

const db = new PGlite();
const actors = { admin: randomUUID(), owner: randomUUID(), outsider: randomUUID(), customer: randomUUID() };
let restaurant: string;
let otherRestaurant: string;
let account: string;
let reward: string;

before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({ async query(sql, params) {
    if (params) return db.query<Record<string, unknown>>(sql, params);
    const results = await db.exec(sql);
    return { rows: (results.at(-1)?.rows ?? []) as Record<string, unknown>[] };
  } });
  for (const [name, id] of Object.entries(actors)) {
    await db.query("INSERT INTO auth_users(id,name,email,email_verified) VALUES($1,$2,$3,true)", [id, `User ${name}`, `${name}@example.test`]);
  }
  await db.query("UPDATE app_users SET platform_role='platform_admin' WHERE id=$1", [actors.admin]);
});
after(async () => { await db.close(); });

async function acting<T>(actor: string, callback: () => Promise<T>, testMode = false) {
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    await db.query("SELECT set_config('app.user_id',$1,true)", [actor]);
    if (testMode) await db.query("SELECT set_config('app.test_mode','on',true)");
    const result = await callback();
    await db.exec("COMMIT");
    return result;
  } catch (error) { await db.exec("ROLLBACK"); throw error; }
}

test("a verified user can create a restaurant, owner membership, program, and pending subscription atomically", async () => {
  restaurant = await acting(actors.owner, async () => {
    const result = await db.query<{ id: string }>("SELECT create_restaurant('Points restaurant','points') AS id");
    const id = result.rows[0].id;
    const membership = await db.query<{ role: string }>("SELECT role FROM store_memberships WHERE store_id=$1 AND user_id=$2", [id, actors.owner]);
    assert.equal(membership.rows[0].role, "owner");
    assert.equal((await db.query<{ status: string }>("SELECT status FROM store_subscriptions WHERE store_id=$1", [id])).rows[0].status, "pending");
    return id;
  });
  otherRestaurant = await acting(actors.outsider, async () => (await db.query<{ id: string }>("SELECT create_restaurant('Other restaurant','stamps') AS id")).rows[0].id);
});

test("regular users cannot create another owner's restaurant, create owner identities, or access the admin directory", async () => {
  await assert.rejects(acting(actors.outsider, () => db.query("SELECT create_restaurant('Forged','points','','',$1)", [actors.owner])), /access denied/);
  await assert.rejects(acting(actors.owner, () => db.query("SELECT admin_create_owner('Bad actor','bad@example.test',$1)", ["x".repeat(64)])), /access denied/);
  await assert.rejects(acting(actors.customer, () => db.query("SELECT * FROM platform_user_directory()")), /access denied/);
  await assert.rejects(acting(actors.outsider, () => db.query("SELECT admin_set_restaurant_status($1,'suspended')", [restaurant])), /access denied/);
});

test("test activation requires the server flag and store ownership; repeated activation is idempotent", async () => {
  await assert.rejects(acting(actors.owner, () => db.query("SELECT activate_test_subscription($1)", [restaurant])), /test activation disabled/);
  await assert.rejects(acting(actors.outsider, () => db.query("SELECT activate_test_subscription($1)", [restaurant]), true), /access denied/);
  await acting(actors.owner, async () => {
    const first = await db.query<{ expires: Date }>("SELECT activate_test_subscription($1) AS expires", [restaurant]);
    const second = await db.query<{ expires: Date }>("SELECT activate_test_subscription($1) AS expires", [restaurant]);
    assert.equal(first.rows[0].expires.getTime(), second.rows[0].expires.getTime());
    assert.equal((await db.query("SELECT id FROM subscription_events WHERE store_id=$1", [restaurant])).rows.length, 1);
  }, true);
});

test("customers join only active subscriptions and can see only their own customer data", async () => {
  await assert.rejects(acting(actors.customer, () => db.query("SELECT join_restaurant($1)", [otherRestaurant])), /subscription inactive/);
  await acting(actors.customer, async () => {
    const customer = await db.query<{ id: string }>("SELECT join_restaurant($1) AS id", [restaurant]);
    account = (await db.query<{ id: string }>("SELECT id FROM loyalty_accounts WHERE customer_id=$1", [customer.rows[0].id])).rows[0].id;
    assert.equal((await db.query("SELECT * FROM customers WHERE user_id<>$1", [actors.customer])).rows.length, 0);
  });
});

test("earning is replay-safe and rewards use server-owned costs without allowing a negative balance", async () => {
  await acting(actors.owner, async () => {
    reward = (await db.query<{ id: string }>("SELECT create_restaurant_reward($1,'Coffee',10) AS id", [restaurant])).rows[0].id;
    const key = randomUUID();
    const first = await db.query<{ id: string }>("SELECT record_restaurant_loyalty($1,$2,'earn',15,NULL,$3) AS id", [restaurant, account, key]);
    const replay = await db.query<{ id: string }>("SELECT record_restaurant_loyalty($1,$2,'earn',15,NULL,$3) AS id", [restaurant, account, key]);
    assert.equal(first.rows[0].id, replay.rows[0].id);
    await db.query("SELECT record_restaurant_loyalty($1,$2,'redeem',NULL,$3,$4)", [restaurant, account, reward, randomUUID()]);
    const balance = await db.query<{ balance: string }>("SELECT sum(amount)::text AS balance FROM loyalty_entries WHERE account_id=$1", [account]);
    assert.equal(balance.rows[0].balance, "5");
  });
  await assert.rejects(acting(actors.owner, () => db.query("SELECT record_restaurant_loyalty($1,$2,'redeem',NULL,$3,$4)", [restaurant, account, reward, randomUUID()])), /insufficient balance/);
});

test("customers and other restaurant owners cannot award loyalty or manipulate another restaurant", async () => {
  await assert.rejects(acting(actors.customer, () => db.query("SELECT record_restaurant_loyalty($1,$2,'earn',999,NULL,$3)", [restaurant, account, randomUUID()])), /access denied/);
  await assert.rejects(acting(actors.outsider, () => db.query("SELECT create_restaurant_reward($1,'Invalid',1)", [restaurant])), /access denied/);
  await assert.rejects(acting(actors.outsider, () => db.query("SELECT update_restaurant($1,'Hijacked','','','points')", [restaurant])), /access denied/);
});

test("request keys cannot be reused with a changed amount", async () => {
  const key = randomUUID();
  await acting(actors.owner, () => db.query("SELECT record_restaurant_loyalty($1,$2,'earn',2,NULL,$3)", [restaurant, account, key]));
  await assert.rejects(acting(actors.owner, () => db.query("SELECT record_restaurant_loyalty($1,$2,'earn',100,NULL,$3)", [restaurant, account, key])), /request key reused/);
});

test("program type cannot change after real rewards or transactions exist", async () => {
  await assert.rejects(acting(actors.owner, () => db.query("SELECT update_restaurant($1,'Points restaurant','','','stamps')", [restaurant])), /program type cannot change/);
});

test("an expired subscription blocks new entries while preserving balances", async () => {
  await db.query("UPDATE store_subscriptions SET activated_at=now()-interval '31 days',expires_at=now()-interval '1 day' WHERE store_id=$1", [restaurant]);
  try {
    await assert.rejects(acting(actors.owner, () => db.query("SELECT record_restaurant_loyalty($1,$2,'earn',1,NULL,$3)", [restaurant, account, randomUUID()])), /subscription inactive/);
    const balance = await db.query<{ value: string }>("SELECT sum(amount)::text AS value FROM loyalty_entries WHERE account_id=$1", [account]);
    assert.equal(balance.rows[0].value, "7");
  } finally { await db.query("UPDATE store_subscriptions SET activated_at=now(),expires_at=now()+interval '30 days' WHERE store_id=$1", [restaurant]); }
});

test("admin can create an owner and a restaurant and inspect real directory data", async () => {
  await acting(actors.admin, async () => {
    const owner = await db.query<{ id: string }>("SELECT admin_create_owner('Created owner','created@example.test',$1) AS id", ["test-hash-".repeat(8)]);
    const created = await db.query<{ id: string }>("SELECT create_restaurant('Admin created','stamps','','',$1) AS id", [owner.rows[0].id]);
    await db.query("SELECT activate_test_subscription($1)", [created.rows[0].id]);
    const users = await db.query<{ email: string }>("SELECT * FROM platform_user_directory()");
    assert.ok(users.rows.some((user) => user.email === "created@example.test"));
    assert.equal((await db.query("SELECT id FROM stores")).rows.length, 3);
  }, true);
});

test("only admin can disable users, and the administrator cannot disable their own account", async () => {
  await assert.rejects(acting(actors.owner, () => db.query("SELECT admin_set_user_state($1,true)", [actors.customer])), /access denied/);
  await assert.rejects(acting(actors.admin, () => db.query("SELECT admin_set_user_state($1,true)", [actors.admin])), /administrator account is protected/);
  await acting(actors.admin, () => db.query("SELECT admin_set_user_state($1,true)", [actors.customer]));
  const audit = await db.query<{ actor_user_id: string }>("SELECT actor_user_id FROM access_audit WHERE target_user_id=$1 AND action='disable_user' ORDER BY created_at DESC LIMIT 1", [actors.customer]);
  assert.equal(audit.rows[0].actor_user_id, actors.admin);
  await assert.rejects(acting(actors.customer, () => db.query("SELECT business_actor()")), /authentication required/);
  await acting(actors.admin, () => db.query("SELECT admin_set_user_state($1,false)", [actors.customer]));
});
