import { z } from "zod";

export const walletDesignSchema = z.object({
  template: z.enum(["classic", "balance", "compact"]).default("classic"),
  qrPosition: z.enum(["side", "bottom"]).default("side"),
  showPhone: z.boolean().default(true),
  headerText: z.string().trim().max(64).default(""),
  memberLabel: z.string().trim().max(64).default(""),
  balanceLabel: z.string().trim().max(64).default(""),
  backgroundColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/).default(""),
  textColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/).default(""),
  accentColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/).default(""),
});

export type WalletDesign = z.infer<typeof walletDesignSchema>;
export const defaultWalletDesign: WalletDesign = walletDesignSchema.parse({});
