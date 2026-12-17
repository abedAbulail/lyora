import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from ".";
import { withIdentityTransaction } from "../db";
import { AccessDenied } from "@/modules/accounts/access";

export async function getVerifiedSession() {
  const jar = await cookies();
  if (!jar.has("lyora.session_token") && !jar.has("__Secure-lyora.session_token")) return null;
  return getAuth().api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
}

export async function getCurrentUser() {
  const session = await getVerifiedSession();
  if (!session) return null;
  try {
    const identity = await withIdentityTransaction(session.user.id, async (_client, identity) => identity);
    return { ...identity, name: session.user.name, email: session.user.email };
  } catch (error) {
    if (error instanceof AccessDenied) return null;
    throw error;
  }
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireApiUser() {
  const user = await getCurrentUser();
  if (!user) throw new AccessDenied(401);
  return user;
}
