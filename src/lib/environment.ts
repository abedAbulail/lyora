import { z } from "zod";

const postgresUrl = z.string().url().refine((value) => /^postgres(?:ql)?:\/\//.test(value));

type Environment = Readonly<Record<string, string | undefined>>;

export function readDatabaseUrl(source: Environment = process.env): string {
  const result = postgresUrl.safeParse(source.DATABASE_URL);
  if (!result.success) throw new Error("DATABASE_URL must be a PostgreSQL connection URL. See .env.example.");
  return result.data;
}

export function readMigrationUrl(source: Environment = process.env): string {
  const result = postgresUrl.safeParse(source.MIGRATION_DATABASE_URL);
  if (!result.success) throw new Error("MIGRATION_DATABASE_URL must be set separately for schema changes. See docs/setup.md.");
  return result.data;
}
