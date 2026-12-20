import { z } from "zod";
import type { WalletDesign } from "@/modules/stores/wallet-design";

export const customerPath = (slug: string) => `/${encodeURIComponent(slug)}/customer`;

// Store enrollment uses digits, so formatted +country numbers match that record.
export const customerPhone = z.string().trim().max(40).regex(/^[+\d\s()-]+$/)
  .transform(v => v.replace(/\D/g, "")).pipe(z.string().regex(/^[1-9][0-9]{7,14}$/));
export const customerLogin = z.discriminatedUnion("action", [
  z.object({ action: z.literal("phone"), phone: customerPhone, mode: z.enum(["login", "signup"]).default("login"), displayName: z.string().trim().min(2).max(80).optional() }),
  z.object({ action: z.literal("send"), phone: customerPhone, mode: z.enum(["login", "signup"]).default("login"), displayName: z.string().trim().min(2).max(80).optional() }),
  z.object({ action: z.literal("verify"), challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/), mode: z.enum(["login", "signup"]).default("login"), displayName: z.string().trim().min(2).max(80).optional() }),
  z.object({ action: z.literal("logout") }),
]);
export interface CustomerPortalData {
  card: { name: string; display_name: string; phone: string | null; loyalty_kind: "points" | "stamps";
    primary_color: string; secondary_color: string; text_color?: string | null; logo_data: string; timezone: string; qr_token: string; wallet_design?: WalletDesign;
    balance: string; total_earned: string };
  rewards: { id: string; name: string; description: string; image_data: string; cost: string; active: boolean; redeemed: number }[];
  entries: { id: string; kind: string; amount: string; created_at: string; note: string | null; reward: string | null; actor: string | null }[];
  total_entries: number; page: number;
}
export function loyaltyProgress(data: CustomerPortalData) {
  const balance = BigInt(data.card.balance);
  const rewards = data.rewards.filter(r => r.active).toSorted((a,b) => BigInt(a.cost) < BigInt(b.cost) ? -1 : BigInt(a.cost) > BigInt(b.cost) ? 1 : 0);
  const next = rewards.find(r => BigInt(r.cost) > balance);
  const goal = next ? BigInt(next.cost) : rewards.length ? BigInt(rewards.at(-1)!.cost) : 0n;
  return { next, goal: goal.toString(), remaining: (goal > balance ? goal-balance : 0n).toString(),
    percent: goal > 0n ? Number((balance > goal ? goal : balance)*100n/goal) : 0,
    available: rewards.filter(r => BigInt(r.cost) <= balance).length };
}
