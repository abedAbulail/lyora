import { z } from "zod";
import { customerLogin } from "@/modules/customers/portal";
import { readAuthEnvironment } from "@/server/auth/environment";
import { logoutCustomer, requestCustomerCode, verifyCustomerCode, loginCustomerPhone, phoneLoginEnabled } from "@/server/customer-portal";

export async function POST(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const headers = { "Cache-Control": "no-store" };
  try {
    if (request.headers.get("origin") !== readAuthEnvironment().origin) return Response.json({ message: "Access denied" }, { status: 403, headers });
    const { storeId } = await context.params;
    if (!z.uuid().safeParse(storeId).success) return Response.json({ message: "Invalid store" }, { status: 400, headers });
    if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ message: "JSON required" }, { status: 415, headers });
    const raw = await request.text();
    if (raw.length > 2000) return Response.json({ message: "Request too large" }, { status: 413, headers });
    let body: unknown;
    try { body = JSON.parse(raw); } catch { body = null; }
    const input = customerLogin.safeParse(body);
    if (!input.success) return Response.json({ message: "Check your phone number or code." }, { status: 400, headers });
    if (input.data.action === "logout") { await logoutCustomer(storeId); return Response.json({ ok: true }, { headers }); }
    if (input.data.action === "phone") {
      if (!phoneLoginEnabled()) return Response.json({ message: "Phone verification required." }, { status: 403, headers });
      if (input.data.mode === "signup" && !input.data.displayName) return Response.json({ message: "Name is required to create an account." }, { status: 400, headers });
      const ok = await loginCustomerPhone(storeId,input.data.phone,input.data.mode === "signup" ? input.data.displayName ?? null : null,input.data.mode === "signup");
      return Response.json({ ok, ...(!ok ? { message: "Unable to open this loyalty card. Check your store and phone number." } : {}) }, { status: ok ? 200 : 400, headers });
    }
    if (phoneLoginEnabled()) return Response.json({ message: "Use phone login." }, { status: 400, headers });
    if (input.data.action === "send") return Response.json(await requestCustomerCode(storeId,input.data.phone), { headers });
    if (input.data.mode === "signup" && !input.data.displayName) return Response.json({ message: "Name is required to create an account." }, { status: 400, headers });
    const ok = await verifyCustomerCode(storeId,input.data.challengeId,input.data.code,input.data.mode === "signup" ? input.data.displayName ?? null : null,input.data.mode === "signup");
    return Response.json({ ok, ...(!ok ? { message: "Invalid or expired code. Request a new code after one minute." } : {}) }, { status: ok ? 200 : 400, headers });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : "unknown";
    // Log only the database/runtime code; never log the customer's phone, name, or request body.
    console.error("Customer login request failed", code);
    return Response.json({ message: "Login is temporarily unavailable. Please try again." }, { status: 503, headers });
  }
}
