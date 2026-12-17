import { z } from "zod";
import { getCustomerPortal } from "@/server/customer-portal";
import { accessError } from "@/server/auth/http";
export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  try {
    const { storeId } = await context.params;
    const page = z.coerce.number().int().min(1).max(100000).safeParse(new URL(request.url).searchParams.get("page") ?? 1);
    if (!z.uuid().safeParse(storeId).success || !page.success) return Response.json({ message: "Invalid request" }, { status: 400 });
    return Response.json(await getCustomerPortal(storeId,page.data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return accessError(error); }
}
