import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { withIdentityTransaction } from "@/server/db";
export default async function Scan({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ token?: string }> }) {
  const user = await requireUser();
  const { storeId } = await params;
  const { token } = await searchParams;
  if (!z.uuid().safeParse(storeId).success || !token || !/^[0-9a-f]{64}$/.test(token)) notFound();
  let customerId;
  try { customerId = await withIdentityTransaction(user.id, async client => (await client.query("SELECT customer_qr($1,NULL,$2) AS data",[storeId,token])).rows[0].data.customerId); }
  catch (e) { if (e && typeof e === "object" && "code" in e && e.code === "42501") notFound(); throw e; }
  redirect(`/restaurant/${storeId}/customers/${customerId}`);
}
