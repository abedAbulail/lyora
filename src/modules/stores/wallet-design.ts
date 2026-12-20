import { z } from "zod";

export const walletDesignSchema = z.object({
  phonePlacement: z.enum(["header", "secondary", "back", "hidden"]).default("secondary"),
  qrPosition: z.enum(["side", "bottom"]).default("side"),
  headerText: z.string().trim().max(64).default(""),
  memberLabel: z.string().trim().max(64).default(""),
  phoneLabel: z.string().trim().max(64).default(""),
  barcodeAltText: z.string().trim().max(128).default(""),
  backgroundColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/).default(""),
  textColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/).default(""),
  accentColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/).default(""),
});

export type WalletDesign = z.infer<typeof walletDesignSchema>;
export const defaultWalletDesign: WalletDesign = walletDesignSchema.parse({});
