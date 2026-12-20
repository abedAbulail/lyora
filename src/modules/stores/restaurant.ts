import { z } from "zod";
import { defaultWalletDesign, walletDesignSchema } from "./wallet-design";

export const staffPermissions = [
  "customers",
  "earn",
  "deduct",
  "redeem",
  "history",
] as const;
export type StaffPermission = (typeof staffPermissions)[number];
export const imageData = z
  .string()
  .max(200000)
  .refine(
    (v) =>
      v === "" ||
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v),
    "Use a PNG, JPEG, or WebP image under 145 KB.",
  )
  .default("");
const name = z.string().trim().min(2).max(80);
const walletDesignInput = z.union([
  walletDesignSchema,
  z.string().transform((value, context) => {
    try { return JSON.parse(value) as unknown; }
    catch { context.addIssue({ code: "custom", message: "Invalid wallet design." }); return z.NEVER; }
  }).pipe(walletDesignSchema),
]);
export const rewardFields = {
  name,
  description: z.string().trim().max(500).default(""),
  cost: z.coerce.number().int().min(1).max(1000000),
  image: imageData,
};
export const restaurantSettings = z.object({
  name,
  kind: z.enum(["points", "stamps"]),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(240),
  logo: imageData,
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  earningMode: z.enum(["purchase", "visit"]),
  earnUnits: z.coerce.number().int().min(1).max(1000000),
  spendAmount: z.coerce.number().finite().min(0.01).max(1000000),
  timezone: z
    .enum([
      "Africa/Cairo",
      "Asia/Riyadh",
      "Asia/Dubai",
      "UTC",
      "Europe/London",
      "America/New_York",
    ])
    .default("Africa/Cairo"),
  walletDesign: walletDesignInput.default(defaultWalletDesign),
});
export const restaurantRegistration = restaurantSettings.extend({
  rewards: z.array(z.object(rewardFields)).min(1).max(10),
});
export const restaurantMutation = z
  .discriminatedUnion("action", [
    z.object({ action: z.literal("create"), settings: restaurantRegistration }),
    z.object({ action: z.literal("settings"), settings: restaurantSettings }),
    z.object({
      action: z.literal("employee"),
      userId: z.uuid().optional(),
      name,
      phone: z.string().trim().max(40),
      email: z.string().trim().toLowerCase().pipe(z.email()),
      password: z.string().min(12).max(128).optional(),
      active: z.boolean(),
      permissions: z
        .array(z.enum(staffPermissions))
        .min(1)
        .max(5)
        .refine(
          (p) => p.includes("customers"),
          "Customer access is required for a staff account.",
        ),
    }),
    z.object({
      action: z.literal("customer"),
      name,
      phone: z
        .string()
        .trim()
        .min(4)
        .max(40)
        .regex(/^[+\d\s()\-]+$/),
    }),
    z.object({
      action: z.literal("reward"),
      rewardId: z.uuid().optional(),
      ...rewardFields,
      active: z.boolean(),
    }),
    z.object({ action: z.literal("delete_reward"), rewardId: z.uuid() }),
    z.object({
      action: z.literal("purchase"),
      name: name.optional(),
      phone: z.string().trim().max(40).regex(/^[+\d\s()\-]+$/),
      amount: z.coerce.number().int().min(1).max(1000000).optional(),
      spend: z.coerce.number().finite().min(0.01).max(100000000).optional(),
      requestKey: z.uuid(),
    }),
    z.object({
      action: z.literal("earn"),
      accountId: z.uuid(),
      amount: z.coerce.number().int().min(1).max(1000000).optional(),
      spend: z.coerce.number().finite().min(0.01).max(100000000).optional(),
      requestKey: z.uuid(),
    }),
    z.object({
      action: z.literal("deduct"),
      accountId: z.uuid(),
      amount: z.coerce.number().int().min(1).max(1000000),
      note: z.string().trim().min(3).max(240),
      requestKey: z.uuid(),
    }),
    z.object({
      action: z.literal("redeem"),
      accountId: z.uuid(),
      rewardId: z.uuid(),
      requestKey: z.uuid(),
    }),
  ])
  .superRefine((v, ctx) => {
    if (v.action === "employee" && !v.userId && !v.password)
      ctx.addIssue({
        code: "custom",
        message: "An initial password is required for a new employee.",
      });
    if ((v.action === "earn" || v.action === "purchase") && Boolean(v.amount) === Boolean(v.spend))
      ctx.addIssue({
        code: "custom",
        message: "Enter units or a purchase amount, not both.",
      });
  });
export type RestaurantMutation = z.infer<typeof restaurantMutation>;
export const restaurantFilters = z.object({
  rewardPage: z.coerce.number().int().min(1).max(100000).default(1),
  q: z.string().trim().max(160).default(""),
  customerId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  status: z.enum(["", "active", "inactive"]).default(""),
});
