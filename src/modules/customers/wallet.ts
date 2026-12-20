import type { CustomerPortalData } from "./portal";

export function walletIdentitySpec(card: CustomerPortalData["card"], storeId: string, origin: string, lang: "ar" | "en", logoPNG?: string) {
  const design = card.wallet_design;
  const phonePlacement = design?.phonePlacement ?? "secondary";
  const phone = { label: design?.phoneLabel || (lang === "ar" ? "رقم الجوال" : "PHONE"), value: card.phone ?? "—" };
  return {
    logoText: design?.headerText || card.name,
    organizationName: card.name.slice(0, 64),
    description: `${card.name} — ${lang === "ar" ? "بطاقة العضوية" : "Member card"}`,
    primaryFields: [{ label: design?.memberLabel || (lang === "ar" ? "اسم العضو" : "MEMBER"), value: card.display_name }],
    ...(phonePlacement === "header" ? { headerFields: [phone] } : {}),
    secondaryFields: phonePlacement === "secondary" ? [phone] : [],
    ...(phonePlacement === "back" ? { backFields: [phone] } : {}),
    barcodeValue: `${origin}/customer/${storeId}/scan?token=${card.qr_token}`,
    barcodeFormat: "QR",
    barcodeAltText: design?.barcodeAltText || "",
    sharingProhibited: true,
    color: design?.backgroundColor || card.primary_color,
    ...(logoPNG ? { logoURL: logoPNG, iconURL: logoPNG } : {}),
  };
}
