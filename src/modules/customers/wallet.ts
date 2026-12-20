import type { CustomerPortalData } from "./portal";

export function walletIdentitySpec(card: CustomerPortalData["card"], storeId: string, origin: string, lang: "ar" | "en", logoPNG?: string) {
  const design = card.wallet_design ?? { template: "classic", qrPosition: "side", showPhone: true, headerText: "", memberLabel: "", balanceLabel: "", backgroundColor: "", textColor: "", accentColor: "" };
  const member = { label: design.memberLabel || (lang === "ar" ? "اسم العضو" : "MEMBER"), value: card.display_name };
  const balance = { label: design.balanceLabel || (card.loyalty_kind === "points" ? lang === "ar" ? "الرصيد بالنقاط" : "POINTS" : lang === "ar" ? "الرصيد بالأختام" : "STAMPS"), value: card.balance };
  const phone = { label: lang === "ar" ? "رقم الجوال" : "PHONE", value: card.phone ?? "—" };
  const primaryFields = design.template === "balance" ? [balance] : design.template === "compact" ? [{ value: card.display_name }] : [member];
  const secondaryFields = design.template === "balance" ? [member, ...(design.showPhone ? [phone] : [])] : design.template === "classic" ? (design.showPhone ? [phone] : []) : [];
  return {
    logoText: design.headerText || card.name,
    organizationName: card.name.slice(0, 64),
    description: `${card.name} — ${lang === "ar" ? "بطاقة العضوية" : "Member ID"}`,
    primaryFields,
    secondaryFields,
    ...(design.showPhone && design.template === "compact" ? { backFields: [phone] } : {}),
    barcodeValue: `${origin}/customer/${storeId}/scan?token=${card.qr_token}`,
    barcodeFormat: "QR",
    barcodeAltText: "",
    sharingProhibited: true,
    color: design.backgroundColor || card.primary_color,
    ...(logoPNG ? { logoURL: logoPNG, iconURL: logoPNG } : {}),
  };
}
