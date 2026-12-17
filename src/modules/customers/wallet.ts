import type { CustomerPortalData } from "./portal";

export function walletIdentitySpec(card: CustomerPortalData["card"], storeId: string, origin: string, lang: "ar" | "en", logoPNG?: string) {
  return {
    logoText: card.name,
    organizationName: card.name.slice(0, 64),
    description: `${card.name} — ${lang === "ar" ? "بطاقة العضوية" : "Member ID"}`,
    primaryFields: [{ label: lang === "ar" ? "الاسم" : "MEMBER", value: card.display_name }],
    secondaryFields: [{ label: lang === "ar" ? "رقم الجوال" : "PHONE", value: card.phone ?? "—" }],
    barcodeValue: `${origin}/customer/${storeId}/scan?token=${card.qr_token}`,
    barcodeFormat: "QR",
    barcodeAltText: "",
    sharingProhibited: true,
    color: card.primary_color,
    ...(logoPNG ? { logoURL: logoPNG, iconURL: logoPNG } : {}),
  };
}
