import { Client } from "pg";
import { readMigrationUrl } from "../src/lib/environment";
import { migrate } from "./migration-runner";

async function main() {
  const client = new Client({ connectionString: readMigrationUrl(), connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    const applied = await migrate(client);
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
  } finally { await client.end(); }
}

main().catch(() => {
  console.error("Migration failed. Check the owner connection, runtime role, and migration history. See docs/setup.md.");
  process.exitCode = 1;
});
