import { z } from "zod";

export const dataset = z.enum([
  "businesses",
  "employees",
  "subscriptions",
  "payments",
  "activity",
  "accounts",
  "operations",
]);
export type Dataset = z.infer<typeof dataset>;
export const filtersSchema = z
  .object({
    q: z.string().trim().max(160).default(""),
    status: z.string().max(60).default(""),
    payment: z
      .enum(["", "paid", "unpaid", "partial", "free", "overdue"])
      .default(""),
    type: z.enum(["", "restaurant", "store"]).default(""),
    storeId: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.uuid().optional(),
    ),
    from: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.iso.date().optional(),
    ),
    to: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.iso.date().optional(),
    ),
    sort: z
      .enum([
        "created_at",
        "name",
        "business",
        "status",
        "expires_at",
        "amount",
        "action",
        "email",
      ])
      .default("created_at"),
    direction: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "Start date must precede end date.",
  });
export type AdminFilters = z.infer<typeof filtersSchema>;
export function reportRange(filters: Pick<AdminFilters, "from" | "to">) {
  const to = filters.to ?? new Date().toISOString().slice(0, 10);
  const from =
    filters.from ??
    new Date(Date.parse(to) - 29 * 86400000).toISOString().slice(0, 10);
  const duration = Date.parse(to) - Date.parse(from);
  if (duration < 0 || duration > 366 * 86400000)
    throw new RangeError("Choose a valid date range up to 366 days.");
  return { from, to };
}
const business = {
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(40).default(""),
  address: z.string().trim().max(240).default(""),
  businessType: z.enum(["restaurant", "store"]),
};
const money = z.coerce
  .number()
  .finite()
  .min(0)
  .max(9999999999.99)
  .refine(
    (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.0001,
    "Use at most two decimal places.",
  );
const date = z.union([z.iso.datetime({ offset: true }), z.literal("")]);
export const adminMutation = z
  .discriminatedUnion("action", [
    z.object({
      action: z.literal("create"),
      ...business,
      ownerName: z.string().trim().min(2).max(80),
      email: z.email().max(254),
      password: z.string().min(12).max(128),
      kind: z.enum(["points", "stamps"]).default("points"),
    }),
    z.object({ action: z.literal("edit"), storeId: z.uuid(), ...business }),
    z.object({ action: z.literal("delete"), storeId: z.uuid() }),
    z.object({
      action: z.literal("status"),
      storeId: z.uuid(),
      status: z.enum(["active", "suspended"]),
    }),
    z.object({
      action: z.literal("account"),
      userId: z.uuid(),
      disabled: z.boolean(),
    }),
    z.object({
      action: z.literal("subscription"),
      storeId: z.uuid(),
      plan: z.string().trim().min(1).max(80),
      price: money,
      currency: z.string().regex(/^[A-Z]{3}$/),
      intervalMonths: z.coerce.number().int().min(1).max(36),
      status: z.enum(["pending", "active"]),
      startsAt: date,
      expiresAt: date,
      dueAt: date,
    }),
    z.object({
      action: z.literal("payment"),
      storeId: z.uuid(),
      billingId: z.uuid(),
      amount: money.refine((v) => v > 0),
      currency: z.string().regex(/^[A-Z]{3}$/),
      reference: z.string().trim().min(1).max(160),
      paidAt: z.iso.datetime({ offset: true }),
    }),
  ])
  .superRefine((v, ctx) => {
    if (
      v.action === "subscription" &&
      v.status === "active" &&
      (!v.startsAt ||
        !v.expiresAt ||
        Date.parse(v.expiresAt) <= Date.parse(v.startsAt))
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Active subscriptions require a start and later expiration date.",
      });
    if (
      v.action === "subscription" &&
      v.status === "active" &&
      v.startsAt &&
      Date.parse(v.startsAt) > Date.now()
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Future subscriptions must remain pending until their start date.",
      });
    if (v.action === "subscription" && v.price > 0 && !v.dueAt)
      ctx.addIssue({
        code: "custom",
        message: "Paid plans require a payment due date.",
      });
  });
export type AdminMutation = z.infer<typeof adminMutation>;
