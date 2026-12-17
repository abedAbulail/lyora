import { z } from "zod";
import {
  dataset,
  filtersSchema,
  adminMutation,
  reportRange,
} from "@/modules/accounts/admin";
import {
  requireAdmin,
  records,
  dashboard,
  mutateAdmin,
  adminTransaction,
} from "@/server/admin-data";
import { AccessDenied } from "@/modules/accounts/access";
import { readAuthEnvironment } from "@/server/auth/environment";
import { exportReport } from "@/server/admin-export";

export const runtime = "nodejs";
function failure(error: unknown) {
  if (error instanceof RangeError)
    return Response.json({ message: error.message }, { status: 400 });
  if (error instanceof AccessDenied)
    return Response.json({ message: error.message }, { status: error.status });
  if (error instanceof z.ZodError)
    return Response.json(
      { message: error.issues.map((i) => i.message).join(" ") },
      { status: 400 },
    );
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "42501")
      return Response.json({ message: "Access denied." }, { status: 403 });
    if (
      ["22023", "22007", "22008", "23505", "23514", "23502", "23503"].includes(
        String(error.code),
      )
    )
      return Response.json(
        {
          message:
            error.code === "23505"
              ? "A record with this email or payment reference already exists."
              : "Invalid data, unavailable business, or billing cycle changed. Reload and check your inputs.",
        },
        { status: 400 },
      );
  }
  return Response.json(
    {
      message:
        "Unable to complete the request. Please try again or narrow your filters.",
    },
    { status: 503 },
  );
}
export async function GET(
  request: Request,
  { params }: { params: Promise<{ resource: string }> },
) {
  try {
    const user = await requireAdmin(true);
    const { resource } = await params;
    const url = new URL(request.url);
    const values = Object.fromEntries(url.searchParams);
    const filters = filtersSchema.parse(values);
    if (resource === "dashboard") {
      const { from, to } = reportRange(filters);
      return Response.json(await dashboard(user.id, from, to), {
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (resource === "export") {
      const kind = z
        .enum([
          "businesses",
          "employees",
          "subscriptions",
          "payments",
          "activity",
          "dashboard",
        ])
        .parse(values.dataset);
      const format = z.enum(["csv", "xlsx", "pdf"]).parse(values.format);
      const selected =
        values.scope === "all" ? filtersSchema.parse({}) : filters;
      let rows: Record<string, unknown>[];
      if (kind === "dashboard") {
        const { from, to } = reportRange(selected);
        const data = await dashboard(user.id, from, to);
        rows = [
          ...Object.entries(data.counts).map(([metric, value]) => ({
            metric,
            value,
            currency: "",
            from,
            to,
          })),
          ...data.currencies.flatMap((r) => [
            { metric: "MRR", value: r.mrr, currency: r.currency, from, to },
            {
              metric: "Collected revenue",
              value: r.collected,
              currency: r.currency,
              from,
              to,
            },
          ]),
          ...data.daily.flatMap((r) => [
            {
              metric: `Registrations ${r.day}`,
              value: r.registrations,
              currency: "",
              from,
              to,
            },
            {
              metric: `Growth ${r.day}`,
              value: r.growth,
              currency: "",
              from,
              to,
            },
          ]),
          ...data.revenue.map((r) => ({
            metric: `Revenue ${r.month}`,
            value: r.revenue,
            currency: r.currency,
            from,
            to,
          })),
        ];
      } else rows = (await records(user.id, kind, selected, true)).rows;
      const report = await exportReport(
        kind,
        format,
        rows,
        values.scope === "all" ? "All records" : JSON.stringify(selected),
      );
      await adminTransaction(user.id, (client) =>
        client.query("SELECT admin_audit_export($1)", [
          JSON.stringify({
            dataset: kind,
            format,
            scope: values.scope === "all" ? "all" : "filtered",
            filters: selected,
            records: rows.length,
          }),
        ]),
      );
      return report;
    }
    return Response.json(
      await records(user.id, dataset.parse(resource), filters),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ resource: string }> },
) {
  try {
    if (request.headers.get("origin") !== readAuthEnvironment().origin)
      throw new AccessDenied();
    const user = await requireAdmin(true);
    if ((await params).resource !== "manage")
      return Response.json({ message: "Not found" }, { status: 404 });
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return Response.json({ message: "JSON required." }, { status: 415 });
    const body = await request.text();
    if (body.length > 16000)
      return Response.json({ message: "Request too large." }, { status: 413 });
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return Response.json({ message: "Invalid JSON." }, { status: 400 });
    }
    const result = await mutateAdmin(user.id, adminMutation.parse(parsed));
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
