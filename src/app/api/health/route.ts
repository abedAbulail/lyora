export function GET() {
  return Response.json({ status: "ok", service: "lyora" }, { headers: { "Cache-Control": "no-store" } });
}
