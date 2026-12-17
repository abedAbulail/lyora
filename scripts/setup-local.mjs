import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";

try {
  const template = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  await writeFile(new URL("../.env", import.meta.url), template.replace(/^AUTH_SECRET=$/m, `AUTH_SECRET=${randomBytes(32).toString("hex")}`), { flag: "wx", mode: 0o600 });
  console.log("Created .env with a random local auth secret. See docs/setup.md for the database.");
} catch (error) {
  if (error?.code === "EEXIST") console.log(".env already exists; no settings were changed.");
  else { console.error("Unable to create local settings."); process.exitCode = 1; }
}
