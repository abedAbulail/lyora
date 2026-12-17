import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { migrate } from "../scripts/migration-runner";
import { createAuth } from "../src/server/auth/config";
import type { AuthMessage } from "../src/server/auth/email";

const db = new PGlite();
const kysely = new Kysely<Record<string, Record<string, unknown>>>({ dialect: new PGliteDialect({ pglite: db }) });
const messages: AuthMessage[] = [];
const origin = "http://localhost:3000";
const email = "direct-owner@example.test", password = "Direct restaurant password 42!";
const settings = {
  name: "Direct Restaurant", kind: "points", phone: "201001234567", address: "Cairo",
  logo: "", primaryColor: "#18181b", secondaryColor: "#f4f4f5", earningMode: "purchase",
  earnUnits: 2, spendAmount: 10, timezone: "Africa/Cairo", rewards: [{ name: "Free coffee", cost: 5, image: "", description: "Fresh coffee" }],
};
const auth = createAuth({
  database: { db: kysely, type: "postgres", transaction: true }, secret: randomBytes(32).toString("hex"),
  origin, production: false, restaurantOnlyRegistration: true, requireEmailVerification: false,
  sendEmail: async m => { messages.push(m); },
  isUserActive: async id => (await db.query("SELECT id FROM app_users WHERE id=$1 AND disabled_at IS NULL",[id])).rows.length===1,
});
let owner: string;
let cookie: string;
before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({ async query(sql,args) { if(args) return db.query<Record<string,unknown>>(sql,args);const r=await db.exec(sql);return {rows:(r.at(-1)?.rows??[]) as Record<string,unknown>[]}; } });
});
beforeEach(async () => { await db.query("DELETE FROM auth_rate_limits"); });
after(() => kysely.destroy());
async function post(path:string, data:Record<string,unknown>) {
  await db.exec("SET ROLE lyora_app");
  try { return await auth.handler(new Request(`${origin}/api/auth/${path}`, { method:"POST", headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(data) })); }
  finally { await db.exec("RESET ROLE"); }
}
test("public personal signup and a forged readiness flag are rejected",async()=>{
  const r=await post("sign-up/email",{name:"Personal user",email,password,restaurantReady:true,role:"owner"});
  assert.equal(r.status,400);
  assert.equal((await db.query("SELECT id FROM auth_users")).rows.length,0);
});
test("invalid restaurant setup is rejected before creating an account or business",async()=>{
  const r=await post("sign-up/email",{name:"Bad owner",email,password,restaurantSetup:JSON.stringify({...settings,rewards:[{name:"Bad",cost:-1}]})});
  assert.equal(r.status,400);
  assert.equal((await db.query("SELECT id FROM auth_users")).rows.length,0);
  assert.equal((await db.query("SELECT id FROM stores")).rows.length,0);
});
test("restaurant signup creates one usable restaurant and session without verification or email",async()=>{
  const r=await post("sign-up/email",{name:"Restaurant Owner",email,password,restaurantSetup:JSON.stringify({...settings,password:"must-not-persist",platformRole:"platform_admin"}),emailVerified:true,platform_role:"platform_admin"});
  assert.equal(r.status,200);
  const data=await r.json();owner=data.user.id;
  const header=r.headers.getSetCookie().find(v=>v.startsWith("lyora.session_token="));
  assert.ok(header);assert.match(header,/HttpOnly/i);cookie=header.split(";")[0];
  assert.ok(data.token);assert.equal(data.user.emailVerified,false);
  const row=(await db.query<{email_verified:boolean;restaurant_ready:boolean;restaurant_setup:null}>("SELECT email_verified,restaurant_ready,restaurant_setup FROM auth_users WHERE id=$1",[owner])).rows[0];
  assert.equal(row.email_verified,false);assert.equal(row.restaurant_ready,true);assert.equal(row.restaurant_setup,null);
  assert.equal(messages.length,0);
  const stores=(await db.query<{id:string;slug:string}>("SELECT s.* FROM stores s JOIN store_memberships m ON m.store_id=s.id WHERE m.user_id=$1 AND m.role='owner'",[owner])).rows;
  assert.equal(stores.length,1);assert.equal(stores[0].slug,"direct-restaurant");
  assert.equal((await db.query<{description:string}>("SELECT * FROM rewards WHERE store_id=$1",[stores[0].id])).rows[0].description,"Fresh coffee");
  assert.equal((await db.query<{platform_role:string}>("SELECT platform_role FROM app_users WHERE id=$1",[owner])).rows[0].platform_role,"user");
});
test("the automatic session and subsequent logins work before email verification",async()=>{
  const r=await auth.handler(new Request(`${origin}/api/auth/get-session`,{headers:{Cookie:cookie}}));
  assert.equal((await r.json()).user.id,owner);
  assert.equal((await post("sign-in/email",{email,password})).status,200);
  assert.equal(messages.length,0);
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    await db.query("SELECT set_config('app.user_id',$1,true)",[owner]);
    assert.equal((await db.query<{id:string}>("SELECT business_actor() AS id")).rows[0].id,owner);
    const store=(await db.query<{id:string}>("SELECT id FROM stores")).rows[0].id;
    assert.equal((await db.query("SELECT * FROM restaurant_records($1,'context')",[store])).rows.length,1);
  } finally { await db.exec("ROLLBACK"); }
});
test("repeated signup cannot create a second restaurant for the same email",async()=>{
  const r=await post("sign-up/email",{name:"Restaurant Owner",email,password,restaurantSetup:JSON.stringify(settings)});
  assert.ok(!r.ok);
  assert.equal((await db.query("SELECT id FROM stores")).rows.length,1);
});
test("disabled direct restaurant owners still cannot start sessions",async()=>{
  await db.query("UPDATE app_users SET disabled_at=now() WHERE id=$1",[owner]);
  assert.equal((await post("sign-in/email",{email,password})).status,403);
});
