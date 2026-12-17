import { Pool } from "pg";
import { readDatabaseUrl } from "../../lib/environment";

const globalDatabase = globalThis as unknown as { lyoraPool?: Pool };

export function getPool(): Pool {
  if (!globalDatabase.lyoraPool) {
    globalDatabase.lyoraPool = new Pool({
      connectionString: readDatabaseUrl(),
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      statement_timeout: 10000,
      application_name: "lyora",
    });
    // Do not log the error object: connection errors may contain credentials.
    globalDatabase.lyoraPool.on("error", () => console.error("Database pool connection failed."));
  }
  return globalDatabase.lyoraPool;
}
