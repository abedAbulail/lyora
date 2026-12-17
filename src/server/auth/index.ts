import "server-only";
import { PostgresDialect } from "kysely";
import { getPool } from "../db/pool";
import { createAuth } from "./config";
import { readAuthEnvironment } from "./environment";
import { deliverAuthEmail } from "./email";

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  if (!instance) {
    const config = readAuthEnvironment();
    instance = createAuth({
      database: { dialect: new PostgresDialect({ pool: getPool() }), type: "postgres", transaction: true },
      origin: config.origin, secret: config.AUTH_SECRET, production: config.production,
      restaurantOnlyRegistration: true,
      requireEmailVerification: false,
      ipHeader: config.AUTH_TRUSTED_IP_HEADER,
      sendEmail: deliverAuthEmail,
      isUserActive: async (userId) => {
        const result = await getPool().query("SELECT id FROM app_users WHERE id = $1 AND disabled_at IS NULL", [userId]);
        return result.rows.length === 1;
      },
    });
  }
  return instance;
}
