import { xlsxReport } from "../lib/admin-xlsx";
import PDFDocument from "pdfkit";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const fields: Record<string, string[]> = {
  businesses: [
    "name",
    "business_type",
    "owner_name",
    "email",
    "employees",
    "created_at",
    "subscription_status",
    "status",
    "deleted_at",
    "phone",
    "address",
  ],
  employees: ["name", "business", "email", "role", "status", "created_at"],
  subscriptions: [
    "business",
    "plan",
    "activated_at",
    "expires_at",
    "price",
    "currency",
    "payment_due_at",
    "payment_status",
    "subscription_status",
    "remaining_days",
    "overdue",
    "balance",
  ],
  payments: [
    "business",
    "amount",
    "currency",
    "paid_at",
    "reference",
    "billing_id",
    "actor",
    "created_at",
  ],
  activity: ["action", "actor", "business", "created_at", "details"],
  dashboard: ["metric", "value", "currency", "from", "to"],
};
const label = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const cell = (value: unknown) =>
  value == null
    ? ""
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
export function csvCell(value: unknown) {
  let text = cell(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export async function exportReport(
  kind: string,
  format: "csv" | "xlsx" | "pdf",
  rows: Record<string, unknown>[],
  filterDescription: string,
) {
  if (format === "pdf" && rows.length > 5000)
    throw new Error(
      "PDF reports support up to 5,000 records. Narrow the filters or use CSV/XLSX.",
    );
  const columns = fields[kind];
  const generated = new Date().toISOString();
  const title = `Lyora | ${label(kind)} report`;
  let body: Uint8Array;
  let mime: string;
  if (format === "csv") {
    body = new TextEncoder().encode(
      "\uFEFF" +
        [
          [title, `Generated ${generated}`, filterDescription]
            .map(csvCell)
            .join(","),
          columns.map((c) => csvCell(label(c))).join(","),
          ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(",")),
        ].join("\r\n"),
    );
    mime = "text/csv; charset=utf-8";
  } else if (format === "xlsx") {
    body = xlsxReport(title, generated, filterDescription, columns, rows);
    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  } else {
    const doc = new PDFDocument({
      size: "A4",
      margin: 42,
      bufferPages: true,
      info: { Title: title, Author: "Lyora" },
    });
    const font = resolve("public/fonts/NotoSansArabic.ttf");
    if (existsSync(font)) doc.font(font);
    const chunks: Buffer[] = [];
    const ready = new Promise<Buffer>((res, rej) => {
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => res(Buffer.concat(chunks)));
      doc.on("error", rej);
    });
    doc.fontSize(20).text(title);
    doc.moveDown(0.5).fontSize(9).text(`Generated ${generated}`);
    doc.text(filterDescription);
    doc.moveDown();
    if (!rows.length) doc.text("No matching records.");
    rows.forEach((r, index) => {
      if (doc.y > 650) doc.addPage();
      doc
        .fontSize(12)
        .text(
          `${index + 1}. ${cell(r.name ?? r.business ?? r.metric ?? r.action ?? "Record")}`,
        );
      doc.moveDown(0.3);
      for (const c of columns) {
        doc.fontSize(9).text(`${label(c)}: ${cell(r[c])}`, { paragraphGap: 4 });
      }
      doc.moveDown();
    });
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .text(`Lyora · ${i + 1} / ${range.count}`, 42, 800, {
          lineBreak: false,
        });
    }
    doc.end();
    body = new Uint8Array(await ready);
    mime = "application/pdf";
  }
  return new Response(body as BodyInit, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="lyora-${kind}-${generated.slice(0, 10)}.${format}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
