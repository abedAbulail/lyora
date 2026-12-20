"use client";

import { useId, useState } from "react";
import { RestaurantFields, RestaurantForm, type RestaurantField } from "./restaurant-controls";
import { restaurantTheme } from "@/lib/restaurant-theme";
import { text, type Language } from "@/lib/restaurant-i18n";
import { defaultWalletDesign, walletDesignSchema, type WalletDesign } from "@/modules/stores/wallet-design";

function BrandColor({ name, label, value, onChange }: { name: string; label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return <div className="rw-color-field"><label htmlFor={id}>{label}</label><div>
    <input type="color" aria-label={`${label} — color picker`} value={/^#[\da-f]{6}$/i.test(value) ? value : "#1c1233"} onChange={event => onChange(event.target.value)} />
    <input id={id} name={name} value={value} required pattern="#[0-9a-fA-F]{6}" maxLength={7} dir="ltr" onChange={event => onChange(event.target.value)} spellCheck={false} />
  </div></div>;
}

export function RestaurantSettingsForm({ storeId, fields, lang, initialWalletDesign, walletPreviewQr, walletPreviewLogo }: { storeId: string; fields: RestaurantField[]; lang: Language; initialWalletDesign?: unknown; walletPreviewQr: string; walletPreviewLogo?: string | null }) {
  const ar = lang === "ar";
  const [primary, setPrimary] = useState(String(fields.find(field => field.name === "primaryColor")?.value ?? "#28004f"));
  const [secondary, setSecondary] = useState(String(fields.find(field => field.name === "secondaryColor")?.value ?? "#e9d5e8"));
  const [textColor, setTextColor] = useState(String(fields.find(field => field.name === "textColor")?.value ?? "#1c1233"));
  const parsedDesign = walletDesignSchema.safeParse(initialWalletDesign);
  const [walletDesign, setWalletDesign] = useState<WalletDesign>(parsedDesign.success ? parsedDesign.data : defaultWalletDesign);
  const group = (names: string[]) => fields.filter(field => names.includes(field.name));
  return <div className="rw-settings-editor"><RestaurantForm action="settings" storeId={storeId} label="save" lang={lang}>
    <input type="hidden" name="walletDesign" value={JSON.stringify(walletDesign)} />
    <section className="rw-card rw-settings-section" id="restaurant-identity">
      <header><span className="rw-settings-step">01</span><div><h2>{ar ? "بيانات المطعم" : "Restaurant details"}</h2><p>{ar ? "الاسم وبيانات التواصل التي تعرّف عملاءك بك." : "The name and contact details your customers know you by."}</p></div></header>
      <div className="rw-settings-fields"><RestaurantFields fields={group(["name", "phone", "address", "logo"])} lang={lang} /></div>
    </section>
    <section className="rw-card rw-settings-section" id="restaurant-appearance">
      <header><span className="rw-settings-step">02</span><div><h2>{ar ? "الألوان والمظهر" : "Colors & appearance"}</h2><p>{ar ? "تُطبق الألوان بعد الحفظ على لوحة المطعم وملف العميل." : "Saved colors apply to every restaurant workspace page and customer profile."}</p></div></header>
      <div className="rw-branding-layout"><div className="rw-branding-controls">
        <BrandColor name="primaryColor" label={text(lang, "primaryColor")} value={primary} onChange={setPrimary} />
        <BrandColor name="secondaryColor" label={text(lang, "secondaryColor")} value={secondary} onChange={setSecondary} />
        <BrandColor name="textColor" label={text(lang, "textColor")} value={textColor} onChange={setTextColor} />
        <p className="rw-muted">{ar ? "الأساسي للأزرار والقائمة والرسوم البيانية، والثانوي لخلفيات الصفحات." : "Primary sets navigation, buttons, and charts. Secondary sets page backgrounds."}</p>
      </div><div className="rw-brand-preview" style={restaurantTheme({ primary_color: primary, secondary_color: secondary, text_color: textColor })}>
        <span className="rw-preview-label">{ar ? "معاينة مباشرة" : "Live preview"}</span>
        <div className="rw-preview-dashboard"><aside aria-hidden="true"><i/><i/><i/></aside><div><strong>{text(lang, "dashboard")}</strong><div className="rw-preview-stats"><span>—</span><span>—</span></div><div className="rw-preview-bars" aria-hidden="true"><i/><i/><i/><i/><i/></div><span className="rw-preview-button">{text(lang, "save")}</span></div></div>
        <div className="rw-preview-customer"><span>{ar ? "بطاقة العميل" : "Customer card"}</span><strong>— <small>{text(lang, "points")}</small></strong><div/></div>
      </div></div>
    </section>
    <section className="rw-card rw-settings-section rw-wallet-designer" id="restaurant-wallet-design">
      <header><span className="rw-settings-step">03</span><div><h2>{ar ? "تصميم بطاقة الـWallet" : "Wallet card design"}</h2><p>{ar ? "عدّل حقول العضوية ومكانها، والاسم والألوان الظاهرة في المعاينة." : "Edit supported pass fields, their placement, the title, and preview colors."}</p></div></header>
      <div className="rw-wallet-design-fields">
        <label>{ar ? "اسم البطاقة الظاهر بجانب الشعار" : "Name beside the logo"}<input maxLength={64} value={walletDesign.headerText} onChange={event => setWalletDesign(value => ({ ...value, headerText: event.target.value }))} placeholder={ar ? "اسم المطعم تلقائياً" : "Restaurant name by default"} /></label>
        <label>{ar ? "عنوان حقل الاسم" : "Member name label"}<input maxLength={64} value={walletDesign.memberLabel} onChange={event => setWalletDesign(value => ({ ...value, memberLabel: event.target.value }))} placeholder={ar ? "اسم العضو" : "MEMBER"} /></label>
        <label>{ar ? "عنوان حقل الهاتف" : "Phone field label"}<input maxLength={64} value={walletDesign.phoneLabel} onChange={event => setWalletDesign(value => ({ ...value, phoneLabel: event.target.value }))} placeholder={ar ? "رقم الجوال" : "PHONE"} /></label>
        <label>{ar ? "مكان حقل الهاتف في Wallet" : "Phone field location in Wallet"}<select value={walletDesign.phonePlacement} onChange={event => setWalletDesign(value => ({ ...value, phonePlacement: event.target.value as WalletDesign["phonePlacement"] }))}><option value="header">{ar ? "أعلى البطاقة" : "Header"}</option><option value="secondary">{ar ? "تحت الاسم" : "Below the name"}</option><option value="back">{ar ? "خلف البطاقة" : "Back of pass"}</option><option value="hidden">{ar ? "إخفاؤه" : "Hidden"}</option></select></label>
        <label>{ar ? "النص تحت QR" : "Text under the QR"}<input maxLength={128} value={walletDesign.barcodeAltText} onChange={event => setWalletDesign(value => ({ ...value, barcodeAltText: event.target.value }))} placeholder={ar ? "افتراضي من Wallet" : "Wallet default"} /></label>
        <label>{ar ? "لون خلفية البطاقة" : "Card background color"}<input type="color" value={walletDesign.backgroundColor || secondary} onChange={event => setWalletDesign(value => ({ ...value, backgroundColor: event.target.value }))} /></label>
        <label>{ar ? "لون النص" : "Card text color"}<input type="color" value={walletDesign.textColor || textColor} onChange={event => setWalletDesign(value => ({ ...value, textColor: event.target.value }))} /></label>
        <label>{ar ? "لون الإطار والتفاصيل" : "Border and detail color"}<input type="color" value={walletDesign.accentColor || primary} onChange={event => setWalletDesign(value => ({ ...value, accentColor: event.target.value }))} /></label>
      </div>
      <div className="rw-wallet-preview-wrap"><span className="rw-preview-label">{ar ? "معاينة شكل Wallet" : "Wallet pass preview"}</span><div className="rw-wallet-native-preview" style={{ background: walletDesign.backgroundColor || primary, color: walletDesign.textColor || "#ffffff", borderColor: walletDesign.accentColor || primary }}>
        <header>{walletPreviewLogo ? <img className="rw-wallet-native-logo-image" src={walletPreviewLogo} alt="" /> : <span className="rw-wallet-native-logo">ly</span>}<strong>{walletDesign.headerText || (ar ? "اسم المطعم" : "Restaurant name")}</strong>{walletDesign.phonePlacement === "header" && <small>{walletDesign.phoneLabel || (ar ? "الجوال" : "PHONE")}<b dir="ltr">+20 100 000 0000</b></small>}</header>
        <div className="rw-wallet-native-primary"><small>{walletDesign.memberLabel || (ar ? "اسم العضو" : "MEMBER")}</small><strong>{ar ? "سارة أحمد" : "Sarah Ahmed"}</strong></div>
        {walletDesign.phonePlacement === "secondary" && <div className="rw-wallet-native-secondary"><small>{walletDesign.phoneLabel || (ar ? "رقم الجوال" : "PHONE")}</small><b dir="ltr">+20 100 000 0000</b></div>}
        <div className="rw-wallet-native-code"><img src={walletPreviewQr} alt={ar ? "رمز QR تجريبي" : "Sample QR code"} /><small>{walletDesign.barcodeAltText || (ar ? "رمز عضوية" : "Membership QR")}</small></div>
      </div><p className="rw-muted">{ar ? "موضع QR ثابت في Apple وGoogle Wallet؛ لون النص والإطار هنا يخص بطاقة Lyora. لا يظهر الرصيد أو عدد الأختام على البطاقة." : "Apple and Google Wallet set the QR position. Text and border colors apply to the Lyora card; points and stamp counts never appear on the pass."}</p></div>
    </section>
    <section className="rw-card rw-settings-section" id="restaurant-loyalty">
      <header><span className="rw-settings-step">04</span><div><h2>{ar ? "برنامج الولاء" : "Loyalty program"}</h2><p>{text(lang, "settingsHelp")}</p></div></header>
      <div className="rw-settings-fields"><RestaurantFields fields={group(["kind", "earningMode", "earnUnits", "spendAmount", "timezone"])} lang={lang} /></div>
    </section>
  </RestaurantForm></div>;
}
