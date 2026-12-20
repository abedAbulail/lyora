import "server-only";
import { cookies } from "next/headers";
import type { PoolClient } from "pg";
import sharp from "sharp";
import { z } from "zod";
import { getCustomerPortal, getCustomerStore, sessionCookie, tokenHash } from "./customer-portal";
import { getCurrentUser } from "./auth/session";
import { readAuthEnvironment } from "./auth/environment";
import { withIdentityTransaction } from "./db";
import { getPool } from "./db/pool";
import { walletIdentitySpec } from "@/modules/customers/wallet";

const passSchema = z.object({
  serialNumber: z.string().min(1).max(200),
  applePass: z.string().min(4).max(14000000).regex(/^[A-Za-z0-9+/=]+$/),
  googleSaveUrl: z.url().refine(value => { const url = new URL(value); return url.protocol === "https:" && url.hostname === "pay.google.com" && url.pathname.startsWith("/gp/v/save/"); }),
});
export class WalletUnavailable extends Error {
  constructor(public readonly reason: "configuration" | "provider" | "plan") { super("Wallet unavailable"); }
}

export async function customerWalletPass(storeId: string, lang: "ar" | "en") {
  // Authorization is checked before cache access or any external request.
  const { card } = await getCustomerPortal(storeId);
  const store = await getCustomerStore({ storeId });
  if (!store) throw new WalletUnavailable("configuration");
  card.wallet_design = store.wallet_design;
  const token = (await cookies()).get(sessionCookie(storeId))?.value;
  const hash = token ? tokenHash(token) : "";
  const user = await getCurrentUser();
  async function issue(client: PoolClient) {
    const cached = (await client.query("SELECT customer_wallet_record($1,$2) AS data", [storeId, hash])).rows[0].data;
    const key = process.env.WALLET_API_KEY;
    if (cached && !key) return passSchema.parse(cached);
    if (!key) throw new WalletUnavailable("configuration");
    let logo: string | undefined;
    if (card.logo_data) {
      const match = card.logo_data.match(/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) throw new WalletUnavailable("configuration");
      const png = await sharp(Buffer.from(match[1], "base64"), { limitInputPixels: 16000000 }).resize(160, 160, { fit: "contain", background: "#1c123300" }).png().toBuffer();
      logo = `data:image/png;base64,${png.toString("base64")}`;
    }
    const spec = walletIdentitySpec(card, storeId, readAuthEnvironment().origin, lang, logo);
    const response = await fetch(cached
      ? `https://api.walletwallet.dev/api/passes/${encodeURIComponent(passSchema.parse(cached).serialNumber)}`
      : "https://api.walletwallet.dev/api/passes", {
      method: cached ? "PUT" : "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(25000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(spec),
    });
    if (!response.ok) {
      // Never log provider bodies, customer details, API keys, or signed wallet links.
      console.error("Wallet generation failed with status", response.status);
      throw new WalletUnavailable(response.status === 403 ? "plan" : "provider");
    }
    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > 15000000) throw new WalletUnavailable("provider");
    const raw = await response.text();
    if (raw.length > 15000000) throw new WalletUnavailable("provider");
    const pass = passSchema.parse(JSON.parse(raw));
    const bytes = Buffer.from(pass.applePass, "base64");
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new WalletUnavailable("provider");
    const saved = (await client.query("SELECT customer_wallet_record($1,$2,$3) AS data", [storeId, hash, JSON.stringify(pass)])).rows[0].data;
    return passSchema.parse(saved);
  }
  if (user) return withIdentityTransaction(user.id, issue);
  const client = await getPool().connect();
  let discard = false;
  try { await client.query("BEGIN"); const pass = await issue(client); await client.query("COMMIT"); return pass; }
  catch (error) { try { await client.query("ROLLBACK"); } catch { discard = true; } throw error; }
  finally { client.release(discard); }
}
