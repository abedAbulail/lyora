import { parseArgs } from "node:util";
import { Client } from "pg";
import { readMigrationUrl } from "../src/lib/environment";
import { accessAssignment, assignAccess } from "./access-admin";

async function main() {
  const { values } = parseArgs({ options: { email: { type: "string" }, role: { type: "string" }, store: { type: "string" } }, strict: true });
  const input = accessAssignment.safeParse(values);
  if (!input.success) throw new Error("Invalid assignment");
  const client = new Client({ connectionString: readMigrationUrl(), connectionTimeoutMillis: 5000 });
  try { await client.connect(); await assignAccess(client, input.data); console.log("Access updated and audited."); }
  finally { await client.end(); }
}

main().catch(() => {
  console.error("Access assignment failed. Check the verified account, active store, owner connection and arguments. See docs/authentication.md.");
  process.exitCode = 1;
});
