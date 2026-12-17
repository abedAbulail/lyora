import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate, type MigrationConnection } from "../scripts/migration-runner";

const database = new PGlite();
let migrationNames: string[];
const ids = Object.fromEntries([
  "storeA", "storeB", "userA", "userB", "customerA", "customerB",
  "programA", "programB", "otherProgramA", "rewardA", "rewardB", "otherRewardA", "accountA", "accountB",
].map((name) => [name, randomUUID()]));

const connection: MigrationConnection = {
  async query(sql, params) {
    if (params) return database.query<Record<string, unknown>>(sql, params);
    const results = await database.exec(sql);
    return { rows: (results.at(-1)?.rows ?? []) as Record<string, unknown>[] };
  },
};

function sqlState(code: string) {
  return (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === code;
}

async function removeFixture(directory: string) {
  const target = resolve(directory);
  assert.equal(dirname(target), resolve(tmpdir()));
  assert.ok(basename(target).startsWith("lyora-migration-"));
  await rm(target, { recursive: true, force: true });
}

async function scoped<T>(storeId: string | null, operation: () => Promise<T>, writer = false): Promise<T> {
  await database.exec("BEGIN");
  try {
    await database.exec(writer ? "SET LOCAL ROLE lyora_writer_test" : "SET LOCAL ROLE lyora_app");
    if (storeId) await database.query("SELECT set_config('app.store_id', $1, true)", [storeId]);
    return await operation();
  } finally { await database.exec("ROLLBACK"); }
}

before(async () => {
  await database.exec("CREATE ROLE lyora_app NOLOGIN NOSUPERUSER NOBYPASSRLS; CREATE ROLE lyora_writer_test NOLOGIN NOSUPERUSER NOBYPASSRLS;");
  migrationNames = (await readdir(resolve("db/migrations"))).filter((name) => name.endsWith(".sql")).sort();
  assert.deepEqual(await migrate(connection), migrationNames);
  await database.exec("GRANT USAGE ON SCHEMA public TO lyora_writer_test; GRANT SELECT, INSERT ON customers TO lyora_writer_test;");
  await database.exec(`
    INSERT INTO app_users (id, email, display_name) VALUES
      ('${ids.userA}', 'owner-a@example.test', 'Owner A'), ('${ids.userB}', 'owner-b@example.test', 'Owner B');
    INSERT INTO stores (id, name, slug) VALUES ('${ids.storeA}', 'Store A', 'store-a'), ('${ids.storeB}', 'Store B', 'store-b');
    INSERT INTO store_memberships (store_id, user_id, role) VALUES ('${ids.storeA}', '${ids.userA}', 'owner'), ('${ids.storeB}', '${ids.userB}', 'owner');
    INSERT INTO customers (id, store_id, user_id, display_name) VALUES
      ('${ids.customerA}', '${ids.storeA}', '${ids.userA}', 'Customer A'), ('${ids.customerB}', '${ids.storeB}', '${ids.userB}', 'Customer B');
    INSERT INTO loyalty_programs (id, store_id, name, kind) VALUES
      ('${ids.programA}', '${ids.storeA}', 'Points A', 'points'), ('${ids.programB}', '${ids.storeB}', 'Points B', 'points'),
      ('${ids.otherProgramA}', '${ids.storeA}', 'Stamps A', 'stamps');
    INSERT INTO rewards (id, store_id, program_id, name, cost) VALUES
      ('${ids.rewardA}', '${ids.storeA}', '${ids.programA}', 'Reward A', 10),
      ('${ids.rewardB}', '${ids.storeB}', '${ids.programB}', 'Reward B', 10),
      ('${ids.otherRewardA}', '${ids.storeA}', '${ids.otherProgramA}', 'Stamp reward A', 5);
    INSERT INTO loyalty_accounts (id, store_id, customer_id, program_id) VALUES
      ('${ids.accountA}', '${ids.storeA}', '${ids.customerA}', '${ids.programA}'),
      ('${ids.accountB}', '${ids.storeB}', '${ids.customerB}', '${ids.programB}');
    INSERT INTO loyalty_entries (store_id, program_id, account_id, actor_user_id, kind, amount, request_key)
      VALUES ('${ids.storeA}', '${ids.programA}', '${ids.accountA}', '${ids.userA}', 'earn', 20, 'initial-earn');
  `);
});

after(async () => { await database.close(); });

test("reapplying migrations is a no-op and preserves rows", async () => {
  assert.deepEqual(await migrate(connection), []);
  const result = await database.query<{ count: number }>("SELECT count(*)::integer AS count FROM stores");
  assert.equal(result.rows[0].count, 2);
});

test("unscoped runtime reads return no tenant data", async () => {
  await scoped(null, async () => {
    for (const table of ["stores", "store_memberships", "customers", "loyalty_programs", "rewards", "loyalty_accounts", "loyalty_entries"]) {
      const result = await database.query(`SELECT * FROM ${table}`);
      assert.equal(result.rows.length, 0, table);
    }
  });
});

test("a scoped runtime role sees only that store across all tenant tables", async () => {
  await scoped(ids.storeA, async () => {
    const stores = await database.query<{ id: string }>("SELECT id FROM stores");
    assert.deepEqual(stores.rows.map((row) => row.id), [ids.storeA]);
    for (const table of ["store_memberships", "customers", "loyalty_programs", "rewards", "loyalty_accounts", "loyalty_entries"]) {
      const result = await database.query<{ store_id: string }>(`SELECT store_id FROM ${table}`);
      assert.ok(result.rows.length > 0, table);
      assert.ok(result.rows.every((row) => row.store_id === ids.storeA), table);
    }
    const hidden = await database.query("SELECT id FROM customers WHERE id = $1", [ids.customerB]);
    assert.deepEqual(hidden.rows, []);
  });
});

test("transaction-local scope does not leak after rollback or commit", async () => {
  await scoped(ids.storeA, async () => { await database.query("SELECT id FROM customers"); });
  await database.exec("BEGIN; SET LOCAL ROLE lyora_app");
  await database.query("SELECT set_config('app.store_id', $1, true)", [ids.storeB]);
  await database.exec("COMMIT");
  // SET LOCAL ROLE and the tenant scope must both be gone on the reused connection.
  await scoped(null, async () => {
    assert.deepEqual((await database.query("SELECT id FROM customers")).rows, []);
  });
});

test("runtime cannot read global user PII or write business records", async () => {
  await assert.rejects(scoped(ids.storeA, () => database.query("SELECT * FROM app_users")), sqlState("42501"));
  await assert.rejects(scoped(ids.storeA, () => database.query("INSERT INTO customers (store_id, display_name) VALUES ($1, 'Blocked')", [ids.storeA])), sqlState("42501"));
  await assert.rejects(scoped(ids.storeA, () => database.query("UPDATE store_memberships SET role = 'owner'")), sqlState("42501"));
});

test("RLS WITH CHECK rejects a cross-store insert even when INSERT is granted", async () => {
  await scoped(ids.storeA, async () => {
    await database.query("INSERT INTO customers (store_id, display_name) VALUES ($1, 'Allowed in A')", [ids.storeA]);
  }, true);
  await assert.rejects(scoped(ids.storeA, () => database.query("INSERT INTO customers (store_id, display_name) VALUES ($1, 'Blocked in B')", [ids.storeB]), true), sqlState("42501"));
});

test("composite foreign keys reject customer and program links from another store", async () => {
  await assert.rejects(database.query("INSERT INTO loyalty_accounts (store_id, customer_id, program_id) VALUES ($1, $2, $3)", [ids.storeA, ids.customerB, ids.programA]), sqlState("23503"));
  await assert.rejects(database.query("INSERT INTO rewards (store_id, program_id, name, cost) VALUES ($1, $2, 'Invalid', 10)", [ids.storeA, ids.programB]), sqlState("23503"));
});

test("redemption cannot reference a reward in a different program of the same store", async () => {
  await assert.rejects(database.query(`INSERT INTO loyalty_entries (store_id, program_id, account_id, reward_id, actor_user_id, kind, amount, request_key)
    VALUES ($1, $2, $3, $4, $5, 'redeem', -5, 'wrong-program')`, [ids.storeA, ids.programA, ids.accountA, ids.otherRewardA, ids.userA]), sqlState("23503"));
});

test("ledger rejects actors without membership in the ledger's store", async () => {
  await assert.rejects(database.query(`INSERT INTO loyalty_entries (store_id, program_id, account_id, actor_user_id, kind, amount, request_key)
    VALUES ($1, $2, $3, $4, 'earn', 5, 'wrong-actor')`, [ids.storeA, ids.programA, ids.accountA, ids.userB]), sqlState("23503"));
});

test("request keys prevent duplicate credits within a store and remain independent across stores", async () => {
  await assert.rejects(database.query(`INSERT INTO loyalty_entries (store_id, program_id, account_id, actor_user_id, kind, amount, request_key)
    VALUES ($1, $2, $3, $4, 'earn', 20, 'initial-earn')`, [ids.storeA, ids.programA, ids.accountA, ids.userA]), sqlState("23505"));
  await database.query(`INSERT INTO loyalty_entries (store_id, program_id, account_id, actor_user_id, kind, amount, request_key)
    VALUES ($1, $2, $3, $4, 'earn', 20, 'initial-earn')`, [ids.storeB, ids.programB, ids.accountB, ids.userB]);
});

test("ledger entries cannot be edited or deleted, including by normal owner DML", async () => {
  await assert.rejects(database.query("UPDATE loyalty_entries SET amount = 999 WHERE store_id = $1", [ids.storeA]), sqlState("23514"));
  await assert.rejects(database.query("DELETE FROM loyalty_entries WHERE store_id = $1", [ids.storeA]), sqlState("23514"));
});

test("invalid reward costs, negative earnings, and unexplained adjustments are rejected", async () => {
  await assert.rejects(database.query("INSERT INTO rewards (store_id, program_id, name, cost) VALUES ($1, $2, 'Invalid', 0)", [ids.storeA, ids.programA]), sqlState("23514"));
  for (const kind of ["earn", "adjustment"]) {
    await assert.rejects(database.query(`INSERT INTO loyalty_entries (store_id, program_id, account_id, actor_user_id, kind, amount, request_key)
      VALUES ($1, $2, $3, $4, $5, -5, 'invalid-entry')`, [ids.storeA, ids.programA, ids.accountA, ids.userA, kind]), sqlState("23514"));
  }
});

test("editing an applied migration is detected without changing migration history", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lyora-migration-"));
  try {
    for (const name of migrationNames) await writeFile(join(directory, name), await readFile(resolve("db/migrations", name), "utf8"));
    const sql = await readFile(resolve("db/migrations/0001_foundation.sql"), "utf8");
    await writeFile(join(directory, "0001_foundation.sql"), `${sql}\n-- changed`);
    await assert.rejects(migrate(connection, directory), /Applied migration was edited/);
    assert.deepEqual(await migrate(connection), []);
  } finally { await removeFixture(directory); }
});

test("a failed migration rolls back its schema changes and history atomically", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lyora-migration-"));
  try {
    for (const name of migrationNames) await writeFile(join(directory, name), await readFile(resolve("db/migrations", name), "utf8"));
    await writeFile(join(directory, "9999_failure.sql"), "CREATE TABLE should_rollback (id integer); SELECT * FROM nonexistent_lyora_test_table;");
    await assert.rejects(migrate(connection, directory), /nonexistent_lyora_test_table/);
    const result = await database.query<{ relation: string | null }>("SELECT to_regclass('public.should_rollback')::text AS relation");
    assert.equal(result.rows[0].relation, null);
    assert.equal((await database.query("SELECT * FROM schema_migrations")).rows.length, migrationNames.length);
  } finally { await removeFixture(directory); }
});
