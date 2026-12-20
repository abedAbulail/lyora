import "server-only";
import { createHash, createHmac, randomBytes, randomInt, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { getPool } from "./db/pool";
import { getCurrentUser } from "./auth/session";
import { withIdentityTransaction } from "./db";
import { readAuthEnvironment } from "./auth/environment";
import { AccessDenied } from "@/modules/accounts/access";
import type { CustomerPortalData } from "@/modules/customers/portal";

export interface CustomerStore { id: string; name: string; slug: string; subscription_active: boolean; primary_color: string; secondary_color: string; text_color: string | null; logo_data: string; wallet_design: import("@/modules/stores/wallet-design").WalletDesign }
export async function getCustomerStore(input: { slug: string } | { storeId: string }) {
  if ("storeId" in input && !z.uuid().safeParse(input.storeId).success) return null;
  let slug: string | null = null;
  if ("slug" in input) {
    try { slug = decodeURIComponent(input.slug); } catch { return null; }
    if (!slug || slug.length > 100) return null;
  }
  return (await getPool().query<CustomerStore>("SELECT * FROM customer_store_info($1,$2)", [slug, "storeId" in input ? input.storeId : null])).rows[0] ?? null;
}
export async function getCustomerStores() {
  return (await getPool().query<Pick<CustomerStore, "id" | "name" | "slug" | "subscription_active">>("SELECT id,name,slug,subscription_active FROM customer_store_info() WHERE subscription_active ORDER BY name,id LIMIT 200")).rows;
}

export const sessionCookie = (storeId: string) => `${process.env.NODE_ENV === "production" ? "__Host-" : ""}lyora.customer.${storeId}`;
export const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex");
// Temporary customer trial mode: no SMS or confirmation until the production flow is ready.
export const phoneLoginEnabled = () => true;
export async function loginCustomerPhone(storeId: string, phone: string, displayName: string | null, signup: boolean) {
  if (!phoneLoginEnabled()) throw new AccessDenied();
  const token = randomBytes(32).toString("hex");
  const result = await getPool().query<{ ok: boolean }>("SELECT customer_login_phone_account($1,$2,$3,$4,$5) AS ok", [storeId,phone,tokenHash(token),displayName,signup]);
  if (!result.rows[0].ok) return false;
  (await cookies()).set(sessionCookie(storeId), token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 604800 });
  return true;
}
function codeHash(id: string, code: string) {
  return createHmac("sha256", readAuthEnvironment().AUTH_SECRET).update(id+":"+code).digest("hex");
}
export async function requestCustomerCode(storeId: string, phone: string) {
  const preview = process.env.NODE_ENV !== "production" && process.env.CUSTOMER_SMS_MODE === "preview";
  const endpoint = process.env.CUSTOMER_SMS_WEBHOOK_URL;
  const secret = process.env.CUSTOMER_SMS_WEBHOOK_SECRET;
  if (!preview && (!endpoint || !secret || new URL(endpoint).protocol !== "https:")) throw new Error("SMS delivery is not configured");
  const id = randomUUID();
  const code = String(randomInt(100000, 1000000));
  const result = await getPool().query<{ ok: boolean }>("SELECT customer_request_code($1,$2,$3,$4) AS ok", [id,storeId,phone,codeHash(id,code)]);
  if (!result.rows[0].ok) return { challengeId: id }; // No store/account enumeration.
  if (!preview) {
    const response = await fetch(endpoint!, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}`, "Idempotency-Key": id },
      body: JSON.stringify({ to: "+"+phone, code, expiresInSeconds: 300, message: `Your Lyora login code is ${code}. Valid for 5 minutes.` }) });
    if (!response.ok) throw new Error("SMS delivery failed");
  }
  return { challengeId: id, ...(preview ? { previewCode: code } : {}) };
}
export async function verifyCustomerCode(storeId: string, id: string, code: string, displayName: string | null, signup: boolean) {
  const token = randomBytes(32).toString("hex");
  const result = await getPool().query<{ ok: boolean }>("SELECT customer_verify_code_account($1,$2,$3,$4,$5,$6) AS ok", [id,storeId,codeHash(id,code),tokenHash(token),displayName,signup]);
  if (!result.rows[0].ok) return false;
  (await cookies()).set(sessionCookie(storeId), token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 604800 });
  return true;
}
export async function logoutCustomer(storeId: string) {
  const jar = await cookies();
  const value = jar.get(sessionCookie(storeId))?.value;
  if (value) await getPool().query("SELECT customer_logout($1)", [tokenHash(value)]);
  jar.delete(sessionCookie(storeId));
}
export async function getCustomerPortal(storeId: string, page = 1): Promise<CustomerPortalData> {
  z.uuid().parse(storeId);
  const token = (await cookies()).get(sessionCookie(storeId))?.value;
  const user = await getCurrentUser();
  const query = "SELECT customer_portal($1,$2,$3) AS data";
  const args = [storeId,token ? tokenHash(token) : "",page];
  try {
    let data: CustomerPortalData;
    if (user) data = await withIdentityTransaction(user.id, async client => (await client.query<{ data: CustomerPortalData }>(query,args)).rows[0].data);
    else {
      if (!token) throw new AccessDenied(401);
      data = (await getPool().query<{ data: CustomerPortalData }>(query,args)).rows[0].data;
    }
    const store = await getCustomerStore({ storeId });
    if (store) data.card.wallet_design = store.wallet_design;
    return data;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "42501") throw new AccessDenied(401);
    throw error;
  }
}
