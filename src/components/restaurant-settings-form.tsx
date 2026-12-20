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

export function RestaurantSettingsForm({ storeId, fields, lang, initialWalletDesign }: { storeId: string; fields: RestaurantField[]; lang: Language; initialWalletDesign?: unknown }) {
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
      <header><span className="rw-settings-step">03</span><div><h2>{ar ? "تصميم بطاقة الـWallet" : "Wallet card design"}</h2><p>{ar ? "اختر قالباً، ثم عدّل النصوص والألوان وترتيب البطاقة." : "Choose a template, then tune its text, colors, and card layout."}</p></div></header>
      <div className="rw-wallet-templates" role="group" aria-label={ar ? "قوالب بطاقة المحفظة" : "Wallet card templates"}>
        {(["classic", "balance", "compact"] as const).map(template => <button type="button" key={template} aria-pressed={walletDesign.template === template} onClick={() => setWalletDesign(value => ({ ...value, template }))}>
          <span className={`rw-wallet-template-art is-${template}`} aria-hidden="true"><i/><i/><i/><b/></span>
          <strong>{template === "classic" ? ar ? "كلاسيكي" : "Classic" : template === "balance" ? ar ? "الرصيد أولاً" : "Balance first" : ar ? "مختصر" : "Compact"}</strong>
          <small>{template === "classic" ? ar ? "الاسم ثم الرصيد" : "Name then balance" : template === "balance" ? ar ? "الرصيد الأبرز" : "Highlight the balance" : ar ? "معلومات أقل ومساحة أكبر" : "Less text, more room"}</small>
        </button>)}
      </div>
      <div className="rw-wallet-design-fields">
        <label>{ar ? "عنوان البطاقة" : "Card title"}<input maxLength={64} value={walletDesign.headerText} onChange={event => setWalletDesign(value => ({ ...value, headerText: event.target.value }))} placeholder={ar ? "اسم المطعم تلقائياً" : "Restaurant name by default"} /></label>
        <label>{ar ? "نص اسم العضو" : "Member label"}<input maxLength={64} value={walletDesign.memberLabel} onChange={event => setWalletDesign(value => ({ ...value, memberLabel: event.target.value }))} placeholder={ar ? "اسم العضو" : "Member name"} /></label>
        <label>{ar ? "نص الرصيد" : "Balance label"}<input maxLength={64} value={walletDesign.balanceLabel} onChange={event => setWalletDesign(value => ({ ...value, balanceLabel: event.target.value }))} placeholder={ar ? "الرصيد" : "Balance"} /></label>
        <label>{ar ? "لون خلفية البطاقة" : "Card background color"}<input type="color" value={walletDesign.backgroundColor || secondary} onChange={event => setWalletDesign(value => ({ ...value, backgroundColor: event.target.value }))} /></label>
        <label>{ar ? "لون النص" : "Card text color"}<input type="color" value={walletDesign.textColor || textColor} onChange={event => setWalletDesign(value => ({ ...value, textColor: event.target.value }))} /></label>
        <label>{ar ? "لون الإطار والتفاصيل" : "Border and detail color"}<input type="color" value={walletDesign.accentColor || primary} onChange={event => setWalletDesign(value => ({ ...value, accentColor: event.target.value }))} /></label>
        <label>{ar ? "مكان QR على بطاقة العميل" : "QR position on the customer card"}<select value={walletDesign.qrPosition} onChange={event => setWalletDesign(value => ({ ...value, qrPosition: event.target.value as WalletDesign["qrPosition"] }))}><option value="side">{ar ? "بجانب المعلومات" : "Beside the details"}</option><option value="bottom">{ar ? "أسفل المعلومات" : "Below the details"}</option></select></label>
        <label className="rw-wallet-phone-toggle"><input type="checkbox" checked={walletDesign.showPhone} onChange={event => setWalletDesign(value => ({ ...value, showPhone: event.target.checked }))} />{ar ? "عرض رقم الهاتف على البطاقة" : "Show the phone number on the card"}</label>
      </div>
      <div className="rw-wallet-preview-wrap"><span className="rw-preview-label">{ar ? "معاينة مباشرة" : "Live preview"}</span><div className="rw-wallet-card-preview" data-template={walletDesign.template} data-qr-position={walletDesign.qrPosition} style={{ background: walletDesign.backgroundColor || secondary, color: walletDesign.textColor || textColor, borderColor: walletDesign.accentColor || primary }}>
        <div className="rw-wallet-preview-copy"><small>{walletDesign.headerText || (ar ? "اسم المطعم" : "Restaurant name")}</small><strong>{walletDesign.template === "balance" ? "120" : ar ? "اسم العضو" : "Member name"}</strong><span>{walletDesign.template === "balance" ? walletDesign.balanceLabel || (ar ? "نقطة متاحة" : "points available") : walletDesign.memberLabel || (ar ? "عضو في برنامج الولاء" : "Loyalty member")}</span>{walletDesign.template !== "balance" && <em>{walletDesign.balanceLabel || (ar ? "الرصيد" : "Balance")}: 120</em>}{walletDesign.showPhone && <small dir="ltr">+20 100 000 0000</small>}</div>
        <span className="rw-wallet-preview-qr" aria-label={ar ? "مكان رمز QR" : "QR code placement"}>{[1,1,0,1,0,1,0,0,1,1,1,0,1,0,1,0].map((on,index) => <i key={index} data-on={on} />)}</span>
      </div><p className="rw-muted">{ar ? "تطبيقات Apple وGoogle Wallet تحدد موضع QR بنفسها؛ اختيار المكان هنا يخص بطاقة العميل داخل Lyora." : "Apple and Google Wallet place their QR automatically. This position applies to the customer card in Lyora."}</p></div>
    </section>
    <section className="rw-card rw-settings-section" id="restaurant-loyalty">
      <header><span className="rw-settings-step">04</span><div><h2>{ar ? "برنامج الولاء" : "Loyalty program"}</h2><p>{text(lang, "settingsHelp")}</p></div></header>
      <div className="rw-settings-fields"><RestaurantFields fields={group(["kind", "earningMode", "earnUnits", "spendAmount", "timezone"])} lang={lang} /></div>
    </section>
  </RestaurantForm></div>;
}
