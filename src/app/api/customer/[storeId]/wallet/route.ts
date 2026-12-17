import { z } from "zod";
import { customerWalletPass, WalletUnavailable } from "@/server/customer-wallet";
import { readAuthEnvironment } from "@/server/auth/environment";
import { accessError } from "@/server/auth/http";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    if (request.headers.get("origin") !== readAuthEnvironment().origin) return Response.json({ message: "Access denied" }, { status: 403, headers });
    const { storeId } = await context.params;
    if (!z.uuid().safeParse(storeId).success) return Response.json({ message: "Invalid store" }, { status: 400, headers });
    if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ message: "JSON required" }, { status: 415, headers });
    const raw = await request.text();
    if (raw.length > 512) return Response.json({ message: "Invalid request" }, { status: 413, headers });
    let body: unknown;
    try { body = JSON.parse(raw); } catch { body = null; }
    const input = z.object({ platform: z.enum(["apple", "google"]), lang: z.enum(["ar", "en"]).default("ar") }).strict().safeParse(body);
    if (!input.success) return Response.json({ message: "Invalid request" }, { status: 400, headers });
    const pass = await customerWalletPass(storeId, input.data.lang);
    if (input.data.platform === "google") return Response.json({ url: pass.googleSaveUrl }, { headers });
    return new Response(Buffer.from(pass.applePass, "base64"), { headers: { ...headers, "Content-Type": "application/vnd.apple.pkpass", "Content-Disposition": 'attachment; filename="member-card.pkpass"', "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof WalletUnavailable) {
      console.error("Wallet request unavailable:", error.reason);
      return Response.json({ message: "Wallet is temporarily unavailable. Please try again later." }, { status: 503, headers });
    }
    if (!(typeof error === "object" && error && "status" in error)) {
      console.error("Wallet request failed:", error instanceof Error ? error.name : "Unknown");
    }
    return accessError(error);
  }
}
