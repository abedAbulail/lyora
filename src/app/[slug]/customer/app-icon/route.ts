import { getCustomerStore } from "@/server/customer-portal";
import { customerAppIcon } from "@/server/customer-app";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const store = await getCustomerStore({ slug: (await params).slug });
  if (!store) return new Response(null, { status: 404 });
  const requestedSize = Number(new URL(request.url).searchParams.get("size"));
  const size = [180, 192, 512].includes(requestedSize) ? requestedSize : 192;
  return new Response(new Uint8Array(await customerAppIcon(store, size)), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
