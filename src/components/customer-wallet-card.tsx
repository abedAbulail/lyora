"use client";

import Image from "next/image";
import { useState } from "react";
import { AddToPhone } from "./add-to-phone";
import type { CustomerPortalData } from "@/modules/customers/portal";

export function CustomerWalletCard({ card, qr, storeId, lang }: { card: CustomerPortalData["card"]; qr: string; storeId: string; lang: "ar" | "en" }) {
  const ar = lang === "ar";
  const design = card.wallet_design ?? { template: "classic" as const, qrPosition: "side" as const, showPhone: true, headerText: "", memberLabel: "", balanceLabel: "", backgroundColor: "", textColor: "", accentColor: "" };
  const [pending, setPending] = useState<"apple" | "google" | null>(null);
  const [error, setError] = useState("");
  async function add(platform: "apple" | "google") {
    if (pending) return;
    setPending(platform); setError("");
    try {
      const response = await fetch(`/api/customer/${storeId}/wallet`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform, lang }) });
      if (!response.ok) throw new Error();
      if (platform === "google") {
        const { url } = await response.json();
        const target = new URL(url);
        if (target.protocol !== "https:" || target.hostname !== "pay.google.com") throw new Error();
        window.location.assign(target.href);
      } else {
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a"); link.href = url; link.download = "member-card.pkpass";
        document.body.appendChild(link); link.click(); link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch { setError(ar ? "تعذرت إضافة البطاقة الآن. حاول مرة أخرى لاحقاً." : "Unable to add your card right now. Please try again later."); }
    finally { setPending(null); }
  }
  const unit = card.loyalty_kind === "points" ? (ar ? "نقطة" : "points") : (ar ? "ختم" : "stamps");
  return <section className="cp-member-section">
    <div className="cp-member-card" data-template={design.template} data-qr-position={design.qrPosition} style={{ background: design.backgroundColor || card.secondary_color, color: design.textColor || card.text_color || "var(--brand-deep)", borderColor: design.accentColor || card.primary_color }}>
      <header><div><span>{ar ? "بطاقة العضوية" : "MEMBER CARD"}</span><h2>{design.headerText || card.name}</h2></div>{card.logo_data && <Image src={card.logo_data} alt={card.name} width={64} height={64} className="cp-member-logo" unoptimized />}</header>
      <div className="cp-member-body">
        <div className="cp-member-person">
          {design.template === "balance" && <><span>{design.balanceLabel || (ar ? "الرصيد" : "Balance")}</span><strong className="cp-member-balance">{card.balance} <small>{unit}</small></strong></>}
          <span>{design.memberLabel || (ar ? "اسم العضو" : "Member name")}</span><strong>{card.display_name}</strong>
          {design.template !== "balance" && <><span>{design.balanceLabel || (ar ? "الرصيد" : "Balance")}</span><b>{card.balance} {unit}</b></>}
          {design.showPhone && <><span>{ar ? "رقم الجوال" : "Phone number"}</span><b dir="ltr">{card.phone ?? "—"}</b></>}
          <p>{ar ? "اعرض هذه البطاقة لفريق المطعم عند كل زيارة." : "Show this card to the restaurant team when you visit."}</p>
        </div>
        <div className="cp-member-code"><Image src={qr} alt={ar ? "رمز بطاقة العضوية" : "Member card QR code"} width={184} height={184} unoptimized priority /><span>{ar ? "امسح للتعرّف على العميل" : "Scan to identify member"}</span></div>
      </div>
    </div>
    <div className="cp-wallet-actions"><button type="button" disabled={pending !== null} onClick={() => void add("apple")}><span>{pending === "apple" ? ar ? "جارٍ التجهيز…" : "Preparing…" : ar ? "إضافة إلى Apple Wallet" : "Add to Apple Wallet"}</span><small>iPhone</small></button><button type="button" disabled={pending !== null} onClick={() => void add("google")}><span>{pending === "google" ? ar ? "جارٍ التجهيز…" : "Preparing…" : ar ? "إضافة إلى Google Wallet" : "Add to Google Wallet"}</span><small>Android</small></button></div>
    <AddToPhone lang={lang} />
    {error && <p className="cp-wallet-error" role="alert">{error}</p>}
    <p className="cp-wallet-note">{ar ? "بطاقة تعريف فقط. رصيد النقاط والأختام متاح في حسابك هنا." : "Your wallet card is a member ID. Points and stamps stay in your account here."}</p>
  </section>;
}
