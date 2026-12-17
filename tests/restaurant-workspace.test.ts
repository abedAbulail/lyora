import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { hashPassword } from "better-auth/crypto";
import { migrate } from "../scripts/migration-runner";
import { createAuth } from "../src/server/auth/config";
import {
  restaurantRegistration,
  restaurantMutation,
} from "../src/modules/stores/restaurant";
import type { AuthMessage } from "../src/server/auth/email";

const db = new PGlite();
const kysely = new Kysely<Record<string, Record<string, unknown>>>({
  dialect: new PGliteDialect({ pglite: db }),
});
const origin = "http://localhost:3000";
const messages: AuthMessage[] = [];
const password = "Restaurant owner password 42!";
const employeePassword = "Employee password secure 42!";
const settings = {
  name: "Registered Restaurant",
  kind: "points",
  phone: "02012345678",
  address: "Cairo",
  logo: "",
  primaryColor: "#123456",
  secondaryColor: "#f1f1f1",
  earningMode: "purchase",
  earnUnits: 2,
  spendAmount: 10,
  timezone: "Africa/Cairo",
  rewards: [{ name: "Coffee", cost: 10, image: "" }],
};
const auth = createAuth({
  database: { db: kysely, type: "postgres", transaction: true },
  secret: randomBytes(32).toString("hex"),
  origin,
  production: false,
  sendEmail: async (m) => {
    messages.push(m);
  },
  isUserActive: async (id) =>
    (
      await db.query(
        "SELECT id FROM app_users WHERE id=$1 AND disabled_at IS NULL",
        [id],
      )
    ).rows.length === 1,
});
let owner: string;
let otherOwner: string;
let employee: string;
let store: string;
let otherStore: string;
let customer: string;
let account: string;
let reward: string;
before(async () => {
  await db.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS");
  await migrate({
    async query(sql, params) {
      if (params) return db.query<Record<string, unknown>>(sql, params);
      const result = await db.exec(sql);
      return { rows: (result.at(-1)?.rows ?? []) as Record<string, unknown>[] };
    },
  });
});
after(async () => {
  await kysely.destroy();
});
async function acting<T>(actor: string, fn: () => Promise<T>) {
  await db.exec("BEGIN; SET LOCAL ROLE lyora_app");
  try {
    await db.query("SELECT set_config('app.user_id',$1,true)", [actor]);
    const result = await fn();
    await db.exec("COMMIT");
    return result;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}
async function post(path: string, data: Record<string, unknown>) {
  await db.exec("SET ROLE lyora_app");
  try {
    return await auth.handler(
      new Request(origin + "/api/auth/" + path, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
    );
  } finally {
    await db.exec("RESET ROLE");
  }
}
async function records(kind: string) {
  return (
    await db.query<{ r: Record<string, unknown> }>(
      "SELECT r FROM restaurant_records($1,$2) r",
      [store, kind],
    )
  ).rows.map((v) => v.r);
}
test("restaurant registration validates setup, removes credential metadata, and provisions only on email verification", async () => {
  const invalid = await post("sign-up/email", {
    name: "Owner Bad",
    email: "invalid@example.test",
    password,
    restaurantSetup: '{"name":"x"}',
  });
  assert.equal(invalid.status, 400);
  const signup = await post("sign-up/email", {
    name: "Restaurant Owner",
    email: "owner@example.test",
    password,
    restaurantSetup: JSON.stringify({
      ...settings,
      password: "must-not-be-persisted",
      platformRole: "platform_admin",
    }),
  });
  assert.equal(signup.status, 200);
  owner = (await signup.json()).user.id;
  const pending = await db.query<{ restaurant_setup: string }>(
    "SELECT restaurant_setup FROM auth_users WHERE id=$1",
    [owner],
  );
  assert.doesNotMatch(
    pending.rows[0].restaurant_setup,
    /must-not-be-persisted|platformRole/,
  );
  assert.equal((await db.query("SELECT id FROM stores")).rows.length, 0);
  assert.equal(
    (await post("sign-in/email", { email: "owner@example.test", password }))
      .status,
    403,
  );
  const mail = messages.find((m) => m.to === "owner@example.test");
  assert.ok(mail);
  await db.exec("SET ROLE lyora_app");
  const verified = await auth.handler(new Request(mail.url));
  await db.exec("RESET ROLE");
  assert.ok([200, 302, 303].includes(verified.status));
  const result = await db.query<{
    id: string;
    primary_color: string;
    earn_units: number;
  }>("SELECT id,primary_color,earn_units FROM stores");
  assert.equal(result.rows.length, 1);
  store = result.rows[0].id;
  assert.equal(result.rows[0].primary_color, "#123456");
  assert.equal(result.rows[0].earn_units, 2);
  assert.equal(
    (
      await db.query<{ restaurant_setup: string | null }>(
        "SELECT restaurant_setup FROM auth_users WHERE id=$1",
        [owner],
      )
    ).rows[0].restaurant_setup,
    null,
  );
  assert.equal(
    (
      await db.query<{ platform_role: string }>(
        "SELECT platform_role FROM app_users WHERE id=$1",
        [owner],
      )
    ).rows[0].platform_role,
    "user",
  );
  reward = (
    await db.query<{ id: string }>("SELECT id FROM rewards WHERE store_id=$1", [
      store,
    ])
  ).rows[0].id;
  assert.equal(
    (await post("sign-in/email", { email: "owner@example.test", password }))
      .status,
    200,
  );
  otherOwner = randomUUID();
  await db.query(
    "INSERT INTO auth_users(id,name,email,email_verified) VALUES($1,'Other owner','other@example.test',true)",
    [otherOwner],
  );
  otherStore = await acting(
    otherOwner,
    async () =>
      (
        await db.query<{ id: string }>(
          "SELECT create_restaurant('Other restaurant','stamps') AS id",
        )
      ).rows[0].id,
  );
});
test("owner creates a usable employee account with local profile and granular permissions", async () => {
  const hash = await hashPassword(employeePassword);
  employee = await acting(
    owner,
    async () =>
      (
        await db.query<{ id: string }>(
          "SELECT restaurant_employee($1,NULL,$2,$3) AS id",
          [
            store,
            JSON.stringify({
              name: "Cashier",
              phone: "123",
              email: "cashier@example.test",
              active: true,
              permissions: ["customers", "earn", "history"],
            }),
            hash,
          ],
        )
      ).rows[0].id,
  );
  assert.equal(
    (
      await post("sign-in/email", {
        email: "cashier@example.test",
        password: employeePassword,
      })
    ).status,
    200,
  );
  await acting(owner, async () => {
    const staff = await records("employees");
    assert.equal(staff[0].name, "Cashier");
    assert.deepEqual(staff[0].permissions, ["customers", "earn", "history"]);
  });
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT restaurant_configure($1,$2)", [
        store,
        JSON.stringify(settings),
      ]),
    ),
    /access denied/,
  );
  await assert.rejects(
    acting(employee, () => records("employees")),
    /access denied/,
  );
  await assert.rejects(
    acting(otherOwner, () =>
      db.query("SELECT * FROM restaurant_records($1,'customers')", [store]),
    ),
    /access denied/,
  );
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT * FROM restaurant_records($1,'context')", [otherStore]),
    ),
    /access denied/,
  );
});
test("customer registration normalizes and deduplicates phones within a restaurant", async () => {
  customer = await acting(
    employee,
    async () =>
      (
        await db.query<{ id: string }>(
          "SELECT restaurant_customer($1,$2,$3) AS id",
          [store, "Customer One", "+20 (123) 456-789"],
        )
      ).rows[0].id,
  );
  const duplicate = await acting(
    owner,
    async () =>
      (
        await db.query<{ id: string }>(
          "SELECT restaurant_customer($1,$2,$3) AS id",
          [store, "Duplicate", "20123456789"],
        )
      ).rows[0].id,
  );
  assert.equal(duplicate, customer);
  await acting(employee, async () => {
    const customers = await records("customers");
    assert.equal(customers.length, 1);
    assert.equal(customers[0].phone, "20123456789");
    account = String(customers[0].account_id);
  });
  await acting(owner, async () => {
    await db.query("SELECT set_config('app.test_mode','on',true)");
    await db.query("SELECT activate_test_subscription($1)", [store]);
  });
});
test("purchase rules calculate whole units, repeated requests do not double credit, and legacy endpoints obey permissions", async () => {
  const input = {
    action: "earn",
    accountId: account,
    spend: 55,
    requestKey: randomUUID(),
  };
  await acting(employee, async () => {
    const first = await db.query<{ id: string }>(
      "SELECT restaurant_transaction($1,$2) AS id",
      [store, JSON.stringify(input)],
    );
    const replay = await db.query<{ id: string }>(
      "SELECT restaurant_transaction($1,$2) AS id",
      [store, JSON.stringify(input)],
    );
    assert.equal(first.rows[0].id, replay.rows[0].id);
    assert.equal((await records("customers"))[0].balance, "10");
  });
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT record_restaurant_loyalty($1,$2,'redeem',NULL,$3,$4)", [
        store,
        account,
        reward,
        randomUUID(),
      ]),
    ),
    /access denied/,
  );
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT restaurant_transaction($1,$2)", [
        store,
        JSON.stringify({
          action: "deduct",
          accountId: account,
          amount: 1,
          note: "Correction",
          requestKey: randomUUID(),
        }),
      ]),
    ),
    /access denied/,
  );
  await assert.rejects(
    acting(employee, () =>
      db.query(
        "SELECT record_restaurant_loyalty_base($1,$2,'earn',999,NULL,$3)",
        [store, account, randomUUID()],
      ),
    ),
    /permission denied/,
  );
});
test("permission updates take effect immediately; deductions are replay safe and cannot exceed balance", async () => {
  await acting(owner, () =>
    db.query("SELECT restaurant_employee($1,$2,$3)", [
      store,
      employee,
      JSON.stringify({
        name: "Senior cashier",
        phone: "456",
        email: "cashier@example.test",
        active: true,
        permissions: ["customers", "earn", "deduct", "redeem", "history"],
      }),
    ]),
  );
  const input = {
    action: "deduct",
    accountId: account,
    amount: 3,
    note: "Receipt correction",
    requestKey: randomUUID(),
  };
  await acting(employee, async () => {
    await db.query("SELECT restaurant_transaction($1,$2)", [
      store,
      JSON.stringify(input),
    ]);
    await db.query("SELECT restaurant_transaction($1,$2)", [
      store,
      JSON.stringify(input),
    ]);
    assert.equal((await records("customers"))[0].balance, "7");
    const tx = await records("transactions");
    assert.equal(tx[0].actor, "Senior cashier");
  });
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT restaurant_transaction($1,$2)", [
        store,
        JSON.stringify({ ...input, requestKey: randomUUID(), amount: 8 }),
      ]),
    ),
    /insufficient balance/,
  );
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT restaurant_transaction($1,$2)", [
        store,
        JSON.stringify({ ...input, amount: 4 }),
      ]),
    ),
    /request key reused/,
  );
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT restaurant_transaction($1,$2)", [
        otherStore,
        JSON.stringify({ ...input, requestKey: randomUUID() }),
      ]),
    ),
    /access denied/,
  );
});
test("reward edits, activation and deletion preserve historical redemptions and balance", async () => {
  await acting(owner, () =>
    db.query("SELECT restaurant_reward($1,$2,$3)", [
      store,
      reward,
      JSON.stringify({
        name: "Updated Coffee",
        cost: 5,
        image: "",
        active: true,
      }),
    ]),
  );
  const input = {
    action: "redeem",
    accountId: account,
    rewardId: reward,
    requestKey: randomUUID(),
  };
  await acting(employee, () =>
    db.query("SELECT restaurant_transaction($1,$2)", [
      store,
      JSON.stringify(input),
    ]),
  );
  await acting(employee, async () => {
    assert.equal((await records("customers"))[0].balance, "2");
  });
  await acting(owner, () =>
    db.query("SELECT restaurant_reward($1,$2,$3)", [
      store,
      reward,
      JSON.stringify({
        name: "Updated Coffee",
        cost: 5,
        image: "",
        active: false,
      }),
    ]),
  );
  await assert.rejects(
    acting(employee, () =>
      db.query("SELECT restaurant_transaction($1,$2)", [
        store,
        JSON.stringify({ ...input, requestKey: randomUUID() }),
      ]),
    ),
    /invalid reward/,
  );
  await acting(owner, () =>
    db.query("SELECT restaurant_reward($1,$2,'{}',true)", [store, reward]),
  );
  await acting(owner, async () => {
    assert.equal((await records("rewards")).length, 0);
    assert.ok(
      (await records("transactions")).some(
        (r) => r.kind === "redeem" && r.reward === "Updated Coffee",
      ),
    );
  });
});
test("settings preserve balances and disallow changing loyalty type after activity; inactive staff immediately lose access", async () => {
  await assert.rejects(
    acting(owner, () =>
      db.query("SELECT restaurant_configure($1,$2)", [
        store,
        JSON.stringify({ ...settings, kind: "stamps" }),
      ]),
    ),
    /program type cannot change/,
  );
  await acting(owner, () =>
    db.query("SELECT restaurant_configure($1,$2)", [
      store,
      JSON.stringify({ ...settings, name: "Renamed Restaurant", earnUnits: 3 }),
    ]),
  );
  await acting(owner, async () => {
    assert.equal((await records("customers"))[0].balance, "2");
    const log = await records("activity");
    assert.ok(log.some((r) => r.action === "customers.insert"));
    assert.ok(log.some((r) => r.action === "store_memberships.update"));
    assert.ok(log.some((r) => r.action === "rewards.update"));
    assert.doesNotMatch(
      JSON.stringify(log),
      /Employee password secure|private-password|restaurant_setup/,
    );
  });
  await acting(owner, () =>
    db.query("SELECT restaurant_employee($1,$2,$3)", [
      store,
      employee,
      JSON.stringify({
        name: "Senior cashier",
        phone: "456",
        email: "cashier@example.test",
        active: false,
        permissions: ["customers"],
      }),
    ]),
  );
  await assert.rejects(
    acting(employee, () => records("context")),
    /access denied/,
  );
});

test("text color persists through settings and older callers cannot accidentally erase it", async () => {
  await acting(owner, () => db.query("SELECT restaurant_configure($1,$2)", [store, JSON.stringify({ ...settings, textColor: "#334155" })]));
  assert.equal((await acting(owner, () => records("context")))[0].text_color, "#334155");
  await acting(owner, () => db.query("SELECT restaurant_configure($1,$2)", [store, JSON.stringify(settings)]));
  assert.equal((await acting(owner, () => records("context")))[0].text_color, "#334155");
  assert.equal(restaurantMutation.safeParse({ action: "settings", settings: { ...settings, textColor: "red; background: black" } }).success, false);
});
test("registration and mutation schemas reject script images, invalid amounts and missing employee credentials", () => {
  assert.equal(
    restaurantRegistration.safeParse({
      ...settings,
      logo: "data:image/svg+xml;base64,PHN2Zz4=",
    }).success,
    false,
  );
  assert.equal(
    restaurantMutation.safeParse({
      action: "employee",
      name: "Employee",
      email: "e@example.test",
      phone: "",
      active: true,
      permissions: ["customers"],
    }).success,
    false,
  );
  assert.equal(
    restaurantMutation.safeParse({
      action: "earn",
      accountId: randomUUID(),
      amount: 2,
      spend: 4,
      requestKey: randomUUID(),
    }).success,
    false,
  );
  assert.equal(
    restaurantMutation.safeParse({
      action: "deduct",
      accountId: randomUUID(),
      amount: -1,
      note: "Reason",
      requestKey: randomUUID(),
    }).success,
    false,
  );
});
