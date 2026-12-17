import { z } from "zod";

const name = z.string().trim().min(2).max(80);
const storeId = z.uuid();
const kind = z.enum(["points", "stamps"]);
const restaurant = { name, kind, phone: z.string().trim().max(40).default(""), address: z.string().trim().max(240).default("") };

export const businessRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create_restaurant"), ...restaurant }),
  z.object({ action: z.literal("admin_create_restaurant"), ...restaurant, ownerName: name, email: z.string().trim().toLowerCase().pipe(z.email()), password: z.string().min(12).max(128) }),
  z.object({ action: z.literal("activate_subscription"), storeId }),
  z.object({ action: z.literal("set_status"), storeId, status: z.enum(["active", "suspended"]) }),
  z.object({ action: z.literal("set_user_state"), userId: z.uuid(), disabled: z.boolean() }),
  z.object({ action: z.literal("update_restaurant"), storeId, ...restaurant }),
  z.object({ action: z.literal("join_restaurant"), storeId }),
  z.object({ action: z.literal("add_customer"), storeId, name, phone: restaurant.phone }),
  z.object({ action: z.literal("create_reward"), storeId, name, cost: z.number().int().min(1).max(1000000) }),
  z.object({ action: z.literal("earn"), storeId, accountId: z.uuid(), amount: z.number().int().min(1).max(1000000), requestKey: z.uuid() }),
  z.object({ action: z.literal("redeem"), storeId, accountId: z.uuid(), rewardId: z.uuid(), requestKey: z.uuid() }),
]);

export type BusinessRequest = z.infer<typeof businessRequest>;
