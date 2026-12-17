import { z } from "zod";

export function readAuthEnvironment(source: Readonly<Record<string, string | undefined>> = process.env) {
  const production = source.NODE_ENV === "production";
  const schema = z.object({
    AUTH_URL: z.url(),
    AUTH_SECRET: z.string().min(32),
    AUTH_EMAIL_MODE: z.enum(["disabled", "preview", "smtp"]).default(production ? "disabled" : "preview"),
    AUTH_TRUSTED_IP_HEADER: z.string().regex(/^[a-z0-9-]+$/).optional(),
  });
  const parsed = schema.safeParse(source);
  if (!parsed.success) throw new Error("Auth configuration is missing or invalid. See docs/authentication.md.");
  const config = parsed.data;
  const url = new URL(config.AUTH_URL);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Error("AUTH_URL must contain an origin only.");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !production && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
    throw new Error("AUTH_URL requires HTTPS, except for local development.");
  }
  if (production && config.AUTH_EMAIL_MODE === "preview") throw new Error("Hosted deployments require disabled or smtp email mode; preview is local only.");
  if (config.AUTH_EMAIL_MODE === "smtp" && (!source.SMTP_URL || !source.AUTH_EMAIL_FROM)) throw new Error("SMTP_URL and AUTH_EMAIL_FROM are required for SMTP delivery.");
  return { ...config, origin: url.origin, production };
}
