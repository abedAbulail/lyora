import { z } from "zod";
import { requireApiUser } from "@/server/auth/session";
import { withIdentityTransaction } from "@/server/db";
import { accessError } from "@/server/auth/http";
import { AccessDenied } from "@/modules/accounts/access";
export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  try {
    const user = await requireApiUser();
    const { storeId } = await context.params;
    const token = new URL(request.url).searchParams.get("token");
    if (!z.uuid().safeParse(storeId).success || !token || !/^[0-9a-f]{64}$/.test(token)) return Response.json({ message: "Invalid QR" }, { status: 400 });
    const result = await withIdentityTransaction(user.id, async client => (await client.query("SELECT customer_qr($1,NULL,$2) AS data",[storeId,token])).rows[0].data);
    return Response.json({ customerId: result.customerId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "42501") return accessError(new AccessDenied());
    return accessError(error);
  }
}
