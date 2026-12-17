import { access, mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createConnection } from "node:net";
import EmbeddedPostgres from "embedded-postgres";
import { Client, escapeIdentifier, escapeLiteral } from "pg";
import { readDatabaseUrl, readMigrationUrl } from "../src/lib/environment";
import { migrate } from "./migration-runner";

const execute = promisify(execFile);
const directory = resolve(".local/postgres18");

function portIsOpen(port: number, host: string) {
  return new Promise<boolean>((done) => {
    const socket = createConnection({ host, port });
    const finish = (open: boolean) => { socket.destroy(); done(open); };
    socket.setTimeout(1500, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Local PostgreSQL is for development only.");
  const platform = process.platform === "win32" ? "windows" : process.platform;
  const packageName = `@embedded-postgres/${platform}-${process.arch}`;
  const binaries: { pg_ctl: string } = await import(packageName);
  const control = (args: string[]) => execute(binaries.pg_ctl, ["-D", directory, ...args], { windowsHide: true, timeout: 30000 });
  if (process.argv.includes("--stop")) {
    await control(["stop", "-m", "fast", "-w", "-t", "20"]);
    console.log("Local PostgreSQL stopped. Data has been preserved.");
    return;
  }
  const owner = new URL(readMigrationUrl());
  const runtime = new URL(readDatabaseUrl());
  const port = Number(owner.port || 5432);
  const isLocal = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!isLocal(owner) || !isLocal(runtime) || owner.username !== "lyora_owner" || runtime.username !== "lyora_app"
    || owner.pathname !== "/lyora" || runtime.pathname !== owner.pathname || Number(runtime.port || 5432) !== port
    || !owner.password || !runtime.password) throw new Error("Use the local lyora connection settings in .env.example.");
  await mkdir(resolve(".local"), { recursive: true });
  let initialized = false;
  try { await access(resolve(directory, "PG_VERSION")); initialized = true; } catch { /* New cluster. */ }
  if (initialized && (await readFile(resolve(directory, "PG_VERSION"), "utf8")).trim() !== "18") throw new Error("The local data directory belongs to a different PostgreSQL major version.");
  let running = false;
  if (initialized) { try { await control(["status"]); running = true; } catch { /* Not running. */ } }
  if (!running) {
    const occupied = await Promise.all([portIsOpen(port, "127.0.0.1"), portIsOpen(port, "::1")]);
    if (occupied.some(Boolean)) throw new Error("The database port is already in use by another service.");
    if (!initialized) {
      console.log("Initializing PostgreSQL 18 inside .local/postgres18...");
      const cluster = new EmbeddedPostgres({
        databaseDir: directory, user: "lyora_owner", password: decodeURIComponent(owner.password), port,
        persistent: true, createPostgresUser: false, authMethod: "scram-sha-256",
        autoRehydrateSymlinks: true, initdbFlags: ["--encoding=UTF8", "--locale=C"],
        onLog: () => {}, onError: () => {},
      });
      await cluster.initialise();
    }
    await control(["start", "-l", resolve(".local/postgres18.log"), "-w", "-t", "20", "-o", `-h 127.0.0.1,::1 -p ${port}`]);
  }
  const administrativeUrl = new URL(owner);
  administrativeUrl.pathname = "/postgres";
  const administrative = new Client({ connectionString: administrativeUrl.href, connectionTimeoutMillis: 5000 });
  try {
    await administrative.connect();
    const role = await administrative.query("SELECT 1 FROM pg_roles WHERE rolname = 'lyora_app'");
    if (!role.rows.length) await administrative.query(`CREATE ROLE lyora_app LOGIN PASSWORD ${escapeLiteral(decodeURIComponent(runtime.password))} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
    const database = await administrative.query("SELECT 1 FROM pg_database WHERE datname = 'lyora'");
    if (!database.rows.length) await administrative.query(`CREATE DATABASE ${escapeIdentifier("lyora")} OWNER ${escapeIdentifier("lyora_owner")}`);
    await administrative.query("GRANT CONNECT ON DATABASE lyora TO lyora_app");
  } finally { await administrative.end(); }
  const client = new Client({ connectionString: owner.href, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    const applied = await migrate(client);
    console.log(applied.length ? `Applied ${applied.length} migrations.` : "Schema is up to date.");
  } finally { await client.end(); }
  console.log(`PostgreSQL is ready on localhost:${port}. Run npm run db:check to verify the runtime role.`);
}

main().catch(() => {
  console.error("Local PostgreSQL setup failed. Check local .env settings, the database port and .local/postgres18.log. No existing data has been deleted.");
  process.exitCode = 1;
});
