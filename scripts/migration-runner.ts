import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

export interface MigrationConnection {
  query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export async function migrate(connection: MigrationConnection, directory = resolve("db/migrations")): Promise<string[]> {
  // All changes and migration bookkeeping use one transaction and one connection.
  await connection.query("BEGIN");
  try {
    await connection.query("SELECT pg_advisory_xact_lock(1280919378)");
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const applied = await connection.query("SELECT name, checksum FROM schema_migrations ORDER BY name");
    const files = (await readdir(directory)).filter((file) => /^\d+_[a-z0-9_]+\.sql$/.test(file)).sort();
    for (const row of applied.rows) {
      if (!files.includes(String(row.name))) throw new Error(`Applied migration is missing: ${row.name}`);
    }
    const completed: string[] = [];
    let unappliedSeen = false;
    for (const file of files) {
      const sql = await readFile(resolve(directory, file), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const existing = applied.rows.find((row) => row.name === file);
      if (existing) {
        if (unappliedSeen) throw new Error(`Migration inserted before existing history: ${file}`);
        if (existing.checksum !== checksum) throw new Error(`Applied migration was edited: ${file}`);
        continue;
      }
      unappliedSeen = true;
      await connection.query(sql);
      await connection.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [file, checksum]);
      completed.push(file);
    }
    await connection.query("COMMIT");
    return completed;
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  }
}
