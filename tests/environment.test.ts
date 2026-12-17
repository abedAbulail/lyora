import assert from "node:assert/strict";
import { test } from "node:test";
import { readDatabaseUrl, readMigrationUrl } from "../src/lib/environment";

test("invalid connection values are rejected without echoing credentials", () => {
  const secret = "https://user:private-password@example.test/database";
  assert.throws(() => readDatabaseUrl({ DATABASE_URL: secret }), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.ok(!error.message.includes("private-password"));
    assert.match(error.message, /DATABASE_URL/);
    return true;
  });
});

test("schema changes require a distinct explicit migration setting", () => {
  assert.throws(() => readMigrationUrl({ DATABASE_URL: "postgresql://runtime@localhost/lyora" }), /MIGRATION_DATABASE_URL/);
  assert.equal(readDatabaseUrl({ DATABASE_URL: "postgresql://runtime@localhost/lyora" }), "postgresql://runtime@localhost/lyora");
});
