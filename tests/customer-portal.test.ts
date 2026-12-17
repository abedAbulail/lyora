import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../scripts/migration-runner";
import { customerPhone, loyaltyProgress, type CustomerPortalData } from "../src/modules/customers/portal";

const db = new PGlite();
const store = randomUUID(), other = randomUUID(), owner = randomUUID();
const hash = "a".repeat(64), session = "b".repeat(64), otherSession = "c".repeat(64);
const phone = "201001234567";
async function asApp<T>(fn:()=>Promise<T>, actor?: string) {
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    if (actor) await db.query("SELECT set_config('app.user_id',$1,true)",[actor]);
    const result = await fn(); await db.exec("COMMIT"); return result;
  } catch(e) { await db.exec("ROLLBACK"); throw e; }
}
async function scalar(sql: string, args: unknown[] = []) { return (await db.query<{ value: unknown }>(sql,args)).rows[0].value; }
const portal = (s=store,token=session,page=1) => asApp(async()=>await scalar("SELECT customer_portal($1,$2,$3) AS value",[s,token,page]) as CustomerPortalData);
async function challenge(s=store,p=phone) {
  const id=randomUUID();
  assert.equal(await asApp(()=>scalar("SELECT customer_request_code($1,$2,$3,$4) AS value",[id,s,p,hash])),true);
  return id;
}
async function verify(id: string,s=store,token=session,h=hash) { return asApp(()=>scalar("SELECT customer_verify_code($1,$2,$3,$4) AS value",[id,s,h,token])); }
before(async()=>{
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({ async query(sql,args) { if(args) return db.query<Record<string,unknown>>(sql,args); const r=await db.exec(sql); return {rows:(r.at(-1)?.rows??[]) as Record<string,unknown>[]}; } });
  await db.query("INSERT INTO auth_users(id,name,email,email_verified) VALUES($1,'Owner','customer-test@example.test',true)",[owner]);
  for (const [id,kind] of [[store,"points"],[other,"stamps"]]) {
    await db.query("INSERT INTO stores(id,name,slug,loyalty_kind) VALUES($1::uuid,$2,$1::text,$3)",[id,kind+" Store",kind]);
    await db.query("INSERT INTO store_memberships(store_id,user_id,role) VALUES($1,$2,'owner')",[id,owner]);
    await db.query("INSERT INTO store_subscriptions(store_id,status,activation_mode,activated_at,expires_at) VALUES($1,'active','test',now(),now()+interval '30 days')",[id]);
    await db.query("INSERT INTO loyalty_programs(store_id,name,kind,status) VALUES($1,'Loyalty',$2,'active')",[id,kind]);
    await db.query("INSERT INTO rewards(store_id,program_id,name,cost,description) SELECT $1,id,'Coffee',5,'A freshly brewed coffee' FROM loyalty_programs WHERE store_id=$1",[id]);
  }
});
after(()=>db.close());

test("phone normalization and bigint progress preserve exact ledger amounts",()=>{
  assert.equal(customerPhone.parse("+20 (100) 123-4567"),phone);
  assert.equal(customerPhone.safeParse("1234").success,false);
  const data={card:{balance:"9007199254740993"},rewards:[{active:true,cost:"9007199254741000",name:"Large reward"}]} as CustomerPortalData;
  assert.equal(loyaltyProgress(data).remaining,"7");
});
test("first purchase creates one reusable customer and uses existing ledger",async()=>{
  const purchase={phone:"+20 (100) 123-4567",name:"Mona",amount:10,requestKey:randomUUID()};
  const entry=await asApp(()=>scalar("SELECT restaurant_purchase($1,$2) AS value",[store,JSON.stringify(purchase)]),owner);
  assert.equal(await asApp(()=>scalar("SELECT restaurant_purchase($1,$2) AS value",[store,JSON.stringify(purchase)]),owner),entry);
  const id=await challenge();
  assert.equal(await verify(id),true);
  assert.equal(await verify(id,store,"d".repeat(64)),false);
  const card=await portal();
  assert.equal(card.card.display_name,"Mona"); assert.equal(card.card.balance,"10"); assert.equal(card.card.total_earned,"10");
  assert.equal(card.rewards[0].description,"A freshly brewed coffee"); assert.equal(card.entries[0].actor,"Owner");
  assert.match(card.card.qr_token,/^[a-f0-9]{64}$/);
  assert.equal(await scalar("SELECT count(*)::int AS value FROM customers WHERE store_id=$1",[store]),1);
  assert.equal(await scalar("SELECT count(*)::int AS value FROM platform_activity WHERE details::text LIKE '%qr_token%'"),0);
});
test("wallet records require the customer's own store session and repeated issuance reuses the original pass", async () => {
  const pass = { serialNumber: "test-serial", applePass: "UEs=", googleSaveUrl: "https://pay.google.com/gp/v/save/test" };
  assert.equal(await asApp(() => scalar("SELECT customer_wallet_record($1,$2) AS value", [store,session])), null);
  assert.deepEqual(await asApp(() => scalar("SELECT customer_wallet_record($1,$2,$3) AS value", [store,session,JSON.stringify(pass)])), pass);
  assert.deepEqual(await asApp(() => scalar("SELECT customer_wallet_record($1,$2,$3) AS value", [store,session,JSON.stringify({ ...pass, serialNumber: "duplicate" })])), pass);
  await assert.rejects(asApp(() => scalar("SELECT customer_wallet_record($1,$2) AS value", [other,session])), { code: "42501" });
  await assert.rejects(asApp(() => scalar("SELECT customer_wallet_record($1,$2) AS value", [store,"invalid"])), { code: "42501" });
  await assert.rejects(asApp(() => db.query("SELECT * FROM customer_wallet_passes")), { code: "42501" });
});

test("sessions and QR resolution are isolated by store and reject anonymous staff calls",async()=>{
  const id=await challenge(other);
  assert.equal(await verify(id,store,otherSession),false);
  assert.equal(await verify(id,other,otherSession),true);
  assert.equal((await portal(other,otherSession)).card.loyalty_kind,"stamps");
  await assert.rejects(portal(other,session),{code:"42501"});
  await assert.rejects(portal(store,"bad-session"),{code:"42501"});
  const token=(await portal()).card.qr_token;
  await assert.rejects(asApp(()=>scalar("SELECT customer_qr($1,NULL,$2) AS value",[store,token])),{code:"42501"});
  await assert.rejects(asApp(()=>scalar("SELECT customer_qr($1,NULL,$2) AS value",[other,token]),owner),{code:"42501"});
  const resolved=await asApp(()=>scalar("SELECT customer_qr($1,NULL,$2) AS value",[store,token]),owner) as {customerId:string};
  assert.ok(resolved.customerId);
  await assert.rejects(asApp(()=>db.query("SELECT * FROM customer_sessions")),{code:"42501"});
  await assert.rejects(asApp(()=>db.query("SELECT * FROM customer_login_codes")),{code:"42501"});
});
test("redemption, archived rewards, adjustments and paginated history match employee operations",async()=>{
  const account=await scalar("SELECT id AS value FROM loyalty_accounts WHERE store_id=$1",[store]);
  const reward=await scalar("SELECT id AS value FROM rewards WHERE store_id=$1",[store]);
  await asApp(()=>scalar("SELECT restaurant_transaction($1,$2) AS value",[store,JSON.stringify({action:"redeem",accountId:account,rewardId:reward,requestKey:randomUUID()})]),owner);
  await asApp(()=>scalar("SELECT restaurant_transaction($1,$2) AS value",[store,JSON.stringify({action:"deduct",accountId:account,amount:1,note:"Correction",requestKey:randomUUID()})]),owner);
  let card=await portal();
  assert.equal(card.card.balance,"4"); assert.equal(card.card.total_earned,"10"); assert.equal(card.rewards[0].redeemed,1);
  assert.equal(card.entries.find(e=>e.kind==="redeem")?.reward,"Coffee");
  await db.query("UPDATE rewards SET archived_at=now(),enabled=false WHERE id=$1",[reward]);
  card=await portal(); assert.equal(card.rewards[0].active,false); assert.equal(card.rewards[0].redeemed,1);
  for(let i=0;i<21;i++) await asApp(()=>scalar("SELECT restaurant_transaction($1,$2) AS value",[store,JSON.stringify({action:"earn",accountId:account,amount:1,requestKey:randomUUID()})]),owner);
  assert.equal((await portal()).entries.length,20);
  assert.equal((await portal(store,session,2)).entries.length,4);
});
test("codes expire, throttle resends, lock after five wrong attempts, and sessions revoke",async()=>{
  const id=await challenge(store,"201111111111");
  assert.equal(await asApp(()=>scalar("SELECT customer_request_code($1,$2,$3,$4) AS value",[randomUUID(),store,"201111111111",hash])),false);
  for(let i=0;i<5;i++) assert.equal(await verify(id,store,"d".repeat(64),"f".repeat(64)),false);
  assert.equal(await verify(id),false);
  const expired=await challenge(store,"201222222222");
  await db.query("UPDATE customer_login_codes SET expires_at=now()-interval '1 second' WHERE id=$1",[expired]);
  assert.equal(await verify(expired),false);
  await db.query("UPDATE customer_login_codes SET created_at=now()-interval '2 minutes' WHERE store_id=$1 AND phone=$2",[store,phone]);
  const returning=await challenge();
  assert.equal(await verify(returning,store,"e".repeat(64)),true);
  assert.equal((await portal(store,"e".repeat(64))).card.balance,"25");
  assert.equal(await scalar("SELECT count(*)::int AS value FROM customers WHERE store_id=$1 AND phone=$2",[store,phone]),1);
  await asApp(()=>db.query("SELECT customer_logout($1)",[session]));
  await assert.rejects(portal(),{code:"42501"});
  assert.equal((await portal(other,otherSession)).card.balance,"0");
  await db.query("UPDATE customer_sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[otherSession]);
  await assert.rejects(portal(other,otherSession),{code:"42501"});
});

test("temporary phone login creates scoped sessions without generating codes and reuses the existing card",async()=>{
  const before=await scalar("SELECT count(*)::int AS value FROM customer_login_codes");
  const direct="9".repeat(64);
  assert.equal(await asApp(()=>scalar("SELECT customer_login_phone($1,$2,$3) AS value",[store,phone,direct])),true);
  assert.equal((await portal(store,direct)).card.balance,"25");
  assert.equal(await scalar("SELECT count(*)::int AS value FROM customers WHERE store_id=$1 AND phone=$2",[store,phone]),1);
  assert.equal(await scalar("SELECT count(*)::int AS value FROM customer_login_codes"),before);
  await assert.rejects(portal(other,direct),{code:"42501"});
  assert.equal(await asApp(()=>scalar("SELECT customer_login_phone($1,$2,$3) AS value",[randomUUID(),phone,"8".repeat(64)])),false);
  assert.equal(await asApp(()=>scalar("SELECT customer_login_phone($1,$2,$3) AS value",[store,"bad-phone","8".repeat(64)])),false);
  assert.equal(await asApp(()=>scalar("SELECT customer_login_phone($1,$2,$3) AS value",[other,"201333333333","7".repeat(64)])),true);
  assert.equal((await portal(other,"7".repeat(64))).card.balance,"0");
});
