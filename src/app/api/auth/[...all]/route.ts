import { getAuth } from "@/server/auth";

export const runtime = "nodejs";

async function handle(request: Request) {
  try {
    const response = await getAuth().handler(request);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return Response.json({ message: "خدمة الحسابات غير متاحة حاليًا. حاول لاحقًا." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = handle;
export const POST = handle;
