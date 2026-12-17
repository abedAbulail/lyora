import { getCustomerStore } from "@/server/customer-portal";
import { customerAppManifest } from "@/server/customer-app";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const store = await getCustomerStore({ slug: (await params).slug });
  if (!store) return new Response(null, { status: 404 });
  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "ar";
  return Response.json(customerAppManifest(store, lang), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" },
  });
}
