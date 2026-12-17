import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { before, after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { customerPath } from "../src/modules/customers/portal";

const db = new PGlite();
const owner = randomUUID(), store = randomUUID(), other = randomUUID();
const primary = randomUUID(), duplicate = randomUUID(), program = randomUUID();
const phone = "201001234567";
let migration: string;
const laterMigrations: string[] = [];
async function acting<T>(fn: () => Promise<T>) {
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    await db.query("SELECT set_config('app.user_id',$1,true)", [owner]);
    const value = await fn(); await db.exec("COMMIT"); return value;
  } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  for (const file of (await readdir("db/migrations")).filter(f => f.endsWith(".sql")).sort()) {
    const sql = await readFile("db/migrations/" + file, "utf8");
    if (file === "0013_store_customer_identity.sql") migration = sql;
    else if (file > "0013_store_customer_identity.sql") laterMigrations.push(sql);
    else await db.exec(sql);
  }
  await db.query("INSERT INTO auth_users(id,name,email,email_verified) VALUES($1,'Owner','identity-owner@example.test',true)", [owner]);
  for (const id of [store, other]) {
    await db.query("INSERT INTO stores(id,name,slug) VALUES($1,'مطعم الورد',$2)", [id, "restaurant-" + id.replaceAll("-", "")]);
    await db.query("INSERT INTO store_memberships(store_id,user_id,role) VALUES($1,$2,'owner')", [id,owner]);
  }
  await db.query("INSERT INTO loyalty_programs(id,store_id,name,kind,status) VALUES($1,$2,'Loyalty','points','active')", [program,store]);
  await db.query("INSERT INTO customers(id,store_id,display_name,phone,created_at) VALUES($1,$2,'Original',$3,now()-interval '1 hour'),($4,$2,'Duplicate',$5,now())", [primary,store,phone,duplicate,"+20 (100) 123-4567"]);
  for (const id of [primary,duplicate]) await db.query("INSERT INTO loyalty_accounts(store_id,customer_id,program_id) VALUES($1,$2,$3)",[store,id,program]);
  await db.query("INSERT INTO loyalty_entries(store_id,program_id,account_id,actor_user_id,kind,amount,request_key) SELECT $1,$2,id,$3,'earn',5,'initial' FROM loyalty_accounts WHERE customer_id=$4",[store,program,owner,primary]);
});
after(() => db.close());

test("migration refuses to hide duplicate histories and rolls back without altering balances", async () => {
  await db.exec("BEGIN");
  await db.query("INSERT INTO loyalty_entries(store_id,program_id,account_id,actor_user_id,kind,amount,request_key) SELECT $1,$2,id,$3,'earn',7,'duplicate-history' FROM loyalty_accounts WHERE customer_id=$4",[store,program,owner,duplicate]);
  await assert.rejects(db.exec(migration), { code: "23514" });
  await db.exec("ROLLBACK");
  assert.equal((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM customers WHERE store_id=$1 AND archived_at IS NULL",[store])).rows[0].n,2);
  assert.equal((await db.query<{ balance: string }>("SELECT sum(amount)::text AS balance FROM loyalty_entries WHERE store_id=$1",[store])).rows[0].balance,"5");
});
test("migration archives only empty duplicate profiles, preserving original customer and ledger", async () => {
  await db.exec("BEGIN"); await db.exec(migration); await db.exec("COMMIT");
  for (const sql of laterMigrations) await db.exec(sql);
  const rows = (await db.query<{ id: string; archived_at: Date | null }>("SELECT id,archived_at FROM customers WHERE store_id=$1",[store])).rows;
  assert.equal(rows.find(r=>r.id===primary)?.archived_at,null);
  assert.ok(rows.find(r=>r.id===duplicate)?.archived_at);
  assert.equal((await db.query("SELECT * FROM loyalty_entries WHERE store_id=$1",[store])).rows.length,1);
  assert.equal((await db.query("SELECT * FROM loyalty_accounts WHERE store_id=$1",[store])).rows.length,2);
});
test("database rejects a repeated normalized phone within one store but accepts another store", async () => {
  await assert.rejects(db.query("INSERT INTO customers(store_id,display_name,phone) VALUES($1,'Duplicate again',$2)",[store,"+20 (100) 123-4567"]), { code:"23505" });
  await db.query("INSERT INTO customers(store_id,display_name,phone) VALUES($1,'Other store',$2)",[other,phone]);
  assert.equal((await db.query("SELECT * FROM customers WHERE store_id=$1 AND phone=$2",[other,phone])).rows.length,1);
});
test("legacy and current enrollment reuse the same customer instead of blocking phone login", async () => {
  const legacy = await acting(()=>db.query<{ id:string }>("SELECT add_restaurant_customer($1,'Legacy duplicate',$2) AS id",[store,"+20 (100) 123-4567"]));
  const current = await acting(()=>db.query<{ id:string }>("SELECT restaurant_customer($1,'Current duplicate',$2) AS id",[store,phone]));
  assert.equal(legacy.rows[0].id,primary); assert.equal(current.rows[0].id,primary);
});
test("restaurant URLs derive from Arabic names, resolve uniquely, and remain stable after a rename", async () => {
  const slugs = (await db.query<{slug:string}>("SELECT slug FROM stores WHERE id=ANY($1::uuid[]) ORDER BY slug",[[store,other]])).rows.map(r=>r.slug);
  assert.deepEqual(slugs,["مطعم-الورد","مطعم-الورد-2"]);
  const found=await acting(()=>db.query<{ id:string;slug:string }>("SELECT * FROM customer_store_info($1)",[slugs[0]]));
  assert.equal(found.rows.length,1);
  await db.query("UPDATE stores SET name='اسم جديد' WHERE id=$1",[found.rows[0].id]);
  assert.equal((await db.query<{slug:string}>("SELECT slug FROM stores WHERE id=$1",[found.rows[0].id])).rows[0].slug,slugs[0]);
  assert.equal(customerPath(slugs[0]),`/${encodeURIComponent(slugs[0])}/customer`);
});
test("new registrations get readable slugs and reserved routes cannot shadow application pages", async () => {
  const id=randomUUID();
  const r=await acting(()=>db.query<{id:string}>("SELECT create_restaurant('Coffee House','points','','') AS id"));
  assert.equal((await db.query<{slug:string}>("SELECT slug FROM stores WHERE id=$1",[r.rows[0].id])).rows[0].slug,"coffee-house");
  await db.query("INSERT INTO stores(id,name,slug) VALUES($1,'Admin',$2)",[id,"restaurant-"+id.replaceAll("-","")]);
  assert.equal((await db.query<{slug:string}>("SELECT slug FROM stores WHERE id=$1",[id])).rows[0].slug,"store-admin");
});

test("public store branding exposes saved colors only for active, non-deleted stores", async () => {
  await db.query("UPDATE stores SET primary_color='#16745c',secondary_color='#edf8f3',text_color='#334155',logo_data='data:image/png;base64,aGVsbG8=' WHERE id=$1", [store]);
  const result = await acting(() => db.query<{ primary_color: string; secondary_color: string; text_color: string; logo_data: string }>("SELECT * FROM customer_store_info(NULL,$1)", [store]));
  assert.equal(result.rows[0].primary_color, "#16745c");
  assert.equal(result.rows[0].secondary_color, "#edf8f3");
  assert.equal(result.rows[0].text_color, "#334155");
  assert.equal(result.rows[0].logo_data, "data:image/png;base64,aGVsbG8=");
  await db.query("UPDATE stores SET status='archived',deleted_at=now() WHERE id=$1", [store]);
  assert.equal((await acting(() => db.query("SELECT * FROM customer_store_info(NULL,$1)", [store]))).rows.length, 0);
});
