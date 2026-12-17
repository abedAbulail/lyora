"use client";

import { useId, useState } from "react";
import { RestaurantFields, RestaurantForm, type RestaurantField } from "./restaurant-controls";
import { restaurantTheme } from "@/lib/restaurant-theme";
import { text, type Language } from "@/lib/restaurant-i18n";

function BrandColor({ name, label, value, onChange }: { name: string; label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return <div className="rw-color-field"><label htmlFor={id}>{label}</label><div>
    <input type="color" aria-label={`${label} — color picker`} value={/^#[\da-f]{6}$/i.test(value) ? value : "#000000"} onChange={event => onChange(event.target.value)} />
    <input id={id} name={name} value={value} required pattern="#[0-9a-fA-F]{6}" maxLength={7} dir="ltr" onChange={event => onChange(event.target.value)} spellCheck={false} />
  </div></div>;
}

export function RestaurantSettingsForm({ storeId, fields, lang }: { storeId: string; fields: RestaurantField[]; lang: Language }) {
  const ar = lang === "ar";
  const [primary, setPrimary] = useState(String(fields.find(field => field.name === "primaryColor")?.value ?? "#4a0086"));
  const [secondary, setSecondary] = useState(String(fields.find(field => field.name === "secondaryColor")?.value ?? "#efdeff"));
  const [textColor, setTextColor] = useState(String(fields.find(field => field.name === "textColor")?.value ?? "#000000"));
  const group = (names: string[]) => fields.filter(field => names.includes(field.name));
  return <div className="rw-settings-editor"><RestaurantForm action="settings" storeId={storeId} label="save" lang={lang}>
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
    <section className="rw-card rw-settings-section" id="restaurant-loyalty">
      <header><span className="rw-settings-step">03</span><div><h2>{ar ? "برنامج الولاء" : "Loyalty program"}</h2><p>{text(lang, "settingsHelp")}</p></div></header>
      <div className="rw-settings-fields"><RestaurantFields fields={group(["kind", "earningMode", "earnUnits", "spendAmount", "timezone"])} lang={lang} /></div>
    </section>
  </RestaurantForm></div>;
}
