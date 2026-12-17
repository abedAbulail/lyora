import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../scripts/migration-runner";
import {
  adminMutation,
  filtersSchema,
  reportRange,
} from "../src/modules/accounts/admin";
import { exportReport, csvCell } from "../src/server/admin-export";
import { unzipSync, strFromU8 } from "fflate";

const db = new PGlite();
const admin = randomUUID();
const owner = randomUUID();
const employee = randomUUID();
let store: string;
let cycle: string;
before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({
    async query(sql, params) {
      if (params) return db.query<Record<string, unknown>>(sql, params);
      const results = await db.exec(sql);
      return {
        rows: (results.at(-1)?.rows ?? []) as Record<string, unknown>[],
      };
    },
  });
  for (const [id, name] of [
    [admin, "Admin"],
    [owner, "Owner"],
    [employee, "Employee"],
  ])
    await db.query(
      "INSERT INTO auth_users(id,name,email,email_verified) VALUES($1,$2,$3,true)",
      [id, name, name.toLowerCase() + "@test.example"],
    );
  await db.query(
    "UPDATE app_users SET platform_role='platform_admin' WHERE id=$1",
    [admin],
  );
});
after(async () => {
  await db.close();
});
async function acting<T>(actor: string, fn: () => Promise<T>) {
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    await db.query("SELECT set_config('app.user_id',$1,true)", [actor]);
    const result = await fn();
    await db.exec("COMMIT");
    return result;
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
async function rows(kind: string) {
  return (
    await db.query<{ r: Record<string, unknown> }>(
      "SELECT r FROM admin_records($1) r",
      [kind],
    )
  ).rows.map((v) => v.r);
}
const plan = (overrides: Record<string, unknown> = {}) => ({
  plan: "Professional",
  price: 100,
  currency: "EGP",
  intervalMonths: 1,
  status: "active",
  startsAt: "2026-01-01T00:00:00Z",
  expiresAt: "2026-02-01T00:00:00Z",
  dueAt: "2026-01-01T00:00:00Z",
  ...overrides,
});
test("admin datasets and mutations reject ordinary users and unscoped callers", async () => {
  for (const kind of [
    "businesses",
    "employees",
    "subscriptions",
    "payments",
    "activity",
    "accounts",
    "operations",
  ])
    await assert.rejects(
      acting(owner, () => rows(kind)),
      /access denied/,
    );
  await assert.rejects(
    acting(owner, () =>
      db.query("SELECT admin_manage('delete',$1,'{}')", [randomUUID()]),
    ),
    /access denied/,
  );
  await assert.rejects(
    db.query("SELECT * FROM admin_records('businesses')"),
    /authentication required/,
  );
});
test("business creation, store type, editing and employee inspection use real records", async () => {
  store = await acting(admin, async () => {
    const result = await db.query<{ id: string }>(
      "SELECT create_restaurant('Initial','points','','',$1) AS id",
      [owner],
    );
    return result.rows[0].id;
  });
  await acting(admin, () =>
    db.query("SELECT admin_manage('edit',$1,$2)", [
      store,
      JSON.stringify({
        name: "Edited store",
        phone: "123",
        address: "Cairo",
        businessType: "store",
      }),
    ]),
  );
  await db.query(
    "INSERT INTO store_memberships(store_id,user_id,role) VALUES($1,$2,'employee')",
    [store, employee],
  );
  await acting(admin, async () => {
    const business = (await rows("businesses"))[0];
    assert.equal(business.name, "Edited store");
    assert.equal(business.business_type, "store");
    assert.equal(business.employees, 1);
    const people = await rows("employees");
    assert.equal(people[0].email, "employee@test.example");
    assert.equal(people[0].business, "Edited store");
  });
});
test("subscription expiration, unpaid balances, partial receipts and overdue are independent", async () => {
  await acting(admin, () =>
    db.query("SELECT admin_manage('subscription',$1,$2)", [
      store,
      JSON.stringify(plan()),
    ]),
  );
  await acting(admin, async () => {
    const sub = (await rows("subscriptions"))[0];
    assert.equal(sub.subscription_status, "expired");
    assert.equal(sub.payment_status, "unpaid");
    assert.equal(sub.overdue, true);
    cycle = String(sub.billing_id);
  });
  await acting(admin, () =>
    db.query("SELECT admin_manage('payment',$1,$2)", [
      store,
      JSON.stringify({
        billingId: cycle,
        amount: 40,
        currency: "EGP",
        reference: "receipt-1",
        paidAt: "2026-01-02T00:00:00Z",
      }),
    ]),
  );
  await acting(admin, async () => {
    const sub = (await rows("subscriptions"))[0];
    assert.equal(sub.payment_status, "partial");
    assert.equal(sub.balance, 60);
    assert.equal(sub.overdue, true);
  });
  await acting(admin, () =>
    db.query("SELECT admin_manage('payment',$1,$2)", [
      store,
      JSON.stringify({
        billingId: cycle,
        amount: 60,
        currency: "EGP",
        reference: "receipt-2",
        paidAt: "2026-01-03T00:00:00Z",
      }),
    ]),
  );
  await acting(admin, async () => {
    const sub = (await rows("subscriptions"))[0];
    assert.equal(sub.payment_status, "paid");
    assert.equal(sub.subscription_status, "expired");
    assert.equal(sub.overdue, false);
  });
  await assert.rejects(
    acting(admin, () =>
      db.query("SELECT admin_manage('payment',$1,$2)", [
        store,
        JSON.stringify({
          billingId: cycle,
          amount: 1,
          currency: "USD",
          reference: "wrong",
          paidAt: "2026-01-04T00:00:00Z",
        }),
      ]),
    ),
    /currency changed/,
  );
  await assert.rejects(
    acting(admin, () =>
      db.query("SELECT admin_manage('payment',$1,$2)", [
        store,
        JSON.stringify({
          billingId: cycle,
          amount: 60,
          currency: "EGP",
          reference: "receipt-2",
          paidAt: "2026-01-03T00:00:00Z",
        }),
      ]),
    ),
    /duplicate key/,
  );
});
test("renewal preserves prior receipts and audit snapshots without paying the new billing cycle", async () => {
  await acting(admin, () =>
    db.query("SELECT admin_manage('subscription',$1,$2)", [
      store,
      JSON.stringify(
        plan({
          startsAt: "2026-02-01T00:00:00Z",
          expiresAt: "2099-03-01T00:00:00Z",
        }),
      ),
    ]),
  );
  await acting(admin, async () => {
    const sub = (await rows("subscriptions"))[0];
    assert.notEqual(sub.billing_id, cycle);
    assert.equal(sub.payment_status, "unpaid");
    assert.equal((await rows("payments")).length, 2);
    assert.ok(
      (await rows("activity")).some(
        (r) =>
          r.action === "store_subscriptions.update" &&
          r.actor_user_id === admin,
      ),
    );
  });
  await assert.rejects(
    acting(admin, () =>
      db.query("SELECT admin_manage('payment',$1,$2)", [
        store,
        JSON.stringify({
          billingId: cycle,
          amount: 1,
          currency: "EGP",
          reference: "stale",
          paidAt: "2026-01-04T00:00:00Z",
        }),
      ]),
    ),
    /cycle or currency changed/,
  );
});
test("suspension blocks operations and deletion permanently closes access while retaining financial history", async () => {
  await acting(admin, () =>
    db.query("SELECT admin_set_restaurant_status($1,'suspended')", [store]),
  );
  await assert.rejects(
    acting(owner, () =>
      db.query("SELECT require_restaurant_access($1)", [store]),
    ),
    /access denied/,
  );
  await acting(admin, () =>
    db.query("SELECT admin_set_restaurant_status($1,'active')", [store]),
  );
  await acting(admin, () =>
    db.query("SELECT admin_manage('delete',$1,'{}')", [store]),
  );
  await acting(admin, async () => {
    assert.equal((await rows("businesses"))[0].status, "archived");
    assert.equal((await rows("employees"))[0].status, "suspended");
    assert.equal((await rows("payments")).length, 2);
    assert.ok((await rows("activity")).length > 5);
  });
  await assert.rejects(
    acting(admin, () =>
      db.query("SELECT admin_set_restaurant_status($1,'active')", [store]),
    ),
    /check constraint/,
  );
  await assert.rejects(
    acting(admin, () =>
      db.query("SELECT admin_manage('edit',$1,$2)", [
        store,
        JSON.stringify({
          name: "Resurrect",
          phone: "",
          address: "",
          businessType: "store",
        }),
      ]),
    ),
    /not found or deleted/,
  );
});
test("exports include Unicode, headers, generated date, and neutralize spreadsheet formulas", async () => {
  const input = [
    {
      name: "مطعم القاهرة",
      email: '=HYPERLINK("https://bad.test")',
      employees: 3,
      status: "active",
    },
  ];
  const csv = await exportReport("businesses", "csv", input, "Search: Cairo");
  const csvText = await csv.text();
  assert.match(csvText, /مطعم القاهرة/);
  assert.match(csvText, /Generated/);
  assert.match(csvText, /'=HYPERLINK/);
  assert.match(csvText, /Search: Cairo/);
  assert.equal(csvCell("+1"), `"'+1"`);
  const xlsx = await exportReport("businesses", "xlsx", input, "Search: Cairo");
  const files = unzipSync(new Uint8Array(await xlsx.arrayBuffer()));
  assert.ok(files["[Content_Types].xml"]);
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  assert.match(sheet, /مطعم القاهرة/);
  assert.match(sheet, /inlineStr/);
  assert.doesNotMatch(sheet, /<f>/);
  assert.match(sheet, /autoFilter/);
  assert.match(sheet, /frozen/);
  const pdf = await exportReport("businesses", "pdf", input, "Search: Cairo");
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(bytes.length > 4000);
  assert.match(bytes.toString("latin1"), /\/FontFile2/);
  const empty = await exportReport("payments", "pdf", [], "No records");
  assert.equal((await empty.arrayBuffer()).byteLength > 1000, true);
});
test("input validation handles empty date filters, rejects invalid ranges and malformed billing data", () => {
  assert.equal(
    adminMutation.safeParse({
      action: "subscription",
      storeId: randomUUID(),
      ...plan({
        startsAt: "2099-01-01T00:00:00Z",
        expiresAt: "2099-02-01T00:00:00Z",
      }),
    }).success,
    false,
  );
  assert.equal(
    adminMutation.safeParse({
      action: "subscription",
      storeId: randomUUID(),
      ...plan({
        startsAt: "2026-01-01T10:00:00+02:00",
        expiresAt: "2026-01-01T09:00:00Z",
      }),
    }).success,
    true,
  );
  assert.deepEqual(reportRange({ to: "2026-02-01" }), {
    from: "2026-01-03",
    to: "2026-02-01",
  });
  assert.throws(
    () => reportRange({ from: "2025-01-01", to: "2026-12-01" }),
    RangeError,
  );
  assert.throws(() => reportRange({ from: "2099-01-01" }), RangeError);
  assert.equal(filtersSchema.parse({ from: "", to: "" }).from, undefined);
  assert.equal(
    filtersSchema.safeParse({ from: "2026-03-02", to: "2026-01-01" }).success,
    false,
  );
  assert.equal(
    adminMutation.safeParse({
      action: "subscription",
      storeId: randomUUID(),
      ...plan({ price: -1 }),
    }).success,
    false,
  );
  assert.equal(
    adminMutation.safeParse({
      action: "subscription",
      storeId: randomUUID(),
      ...plan({ dueAt: "" }),
    }).success,
    false,
  );
  assert.equal(
    adminMutation.safeParse({
      action: "subscription",
      storeId: randomUUID(),
      ...plan({ price: 1.123 }),
    }).success,
    false,
  );
});
test("admin security and export audit records never retain session tokens or password hashes", async () => {
  await db.query(
    "INSERT INTO auth_accounts(user_id,account_id,provider_id,password) VALUES($1::uuid,$1::text,'credential','private-first-hash')",
    [admin],
  );
  await db.query(
    "UPDATE auth_accounts SET password='private-second-hash' WHERE user_id=$1",
    [admin],
  );
  const session = await db.query<{ id: string }>(
    "INSERT INTO auth_sessions(user_id,token,expires_at) VALUES($1,'private-session-token',now()+interval '1 day') RETURNING id",
    [admin],
  );
  await db.query("DELETE FROM auth_sessions WHERE id=$1", [session.rows[0].id]);
  await assert.rejects(
    acting(owner, () => db.query("SELECT admin_audit_export('{}')")),
    /access denied/,
  );
  await acting(admin, () =>
    db.query(
      'SELECT admin_audit_export(\'{"dataset":"businesses","format":"csv"}\')',
    ),
  );
  const audit = await acting(admin, () => rows("activity"));
  for (const event of [
    "admin.password_updated",
    "admin.session_started",
    "admin.session_ended",
    "admin.report_exported",
  ])
    assert.ok(
      audit.some((r) => r.action === event && r.actor_user_id === admin),
    );
  assert.doesNotMatch(
    JSON.stringify(audit),
    /private-first-hash|private-second-hash|private-session-token/,
  );
});
