"use client";

import { useId, useRef, useState } from "react";

export function AddToPhone({ lang }: { lang: "ar" | "en" }) {
  const ar = lang === "ar";
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [platform, setPlatform] = useState<"iphone" | "android">("iphone");
  const iphoneSteps = ar ? [
    "افتح هذه الصفحة في متصفح Safari على هاتفك.",
    "اضغط على زر المشاركة في Safari. قد تجده داخل قائمة المزيد (…)، حسب إصدار جهازك.",
    "اختر «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، مرّر لأسفل أو اختر «تعديل الإجراءات» لإظهاره.",
    "عدّل الاسم إن أردت، واترك «فتح كتطبيق ويب» مفعّلًا إذا ظهر، ثم اضغط «إضافة».",
  ] : [
    "Open this page in Safari on your phone.",
    "Tap Safari’s Share button. Depending on your version, it may be inside the More (…) menu.",
    "Choose Add to Home Screen. If it is missing, scroll down or use Edit Actions to find it.",
    "Change the name if you like, leave Open as Web App on if shown, then tap Add.",
  ];
  const androidSteps = ar ? [
    "افتح هذه الصفحة في متصفح Chrome على هاتفك.",
    "اضغط على قائمة النقاط الثلاث (⋮).",
    "اختر «إضافة إلى الشاشة الرئيسية»، ثم «إنشاء اختصار» أو «تثبيت» حسب الخيارات الظاهرة.",
    "أكّد الاسم واضغط «إضافة» أو «تثبيت» لإكمال العملية.",
  ] : [
    "Open this page in Chrome on your phone.",
    "Tap the three-dot menu (⋮).",
    "Choose Add to Home screen, then Create shortcut or Install, depending on the options shown.",
    "Confirm the name and tap Add or Install to finish.",
  ];

  function open() {
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(ios || !/Android/i.test(navigator.userAgent) ? "iphone" : "android");
    dialog.current?.showModal();
  }

  return <div className="cp-add-phone">
    <button className="cp-add-phone-button" type="button" onClick={open} aria-haspopup="dialog">
      {ar ? "إضافة إلى الهاتف" : "Add to phone"}
      <small>{ar ? "افتح بطاقتك من الشاشة الرئيسية" : "Open your card from your home screen"}</small>
    </button>
    <dialog ref={dialog} className="cp-phone-dialog" aria-labelledby={titleId} dir={ar ? "rtl" : "ltr"} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="cp-phone-dialog-content">
        <header><h2 id={titleId}>{ar ? "بطاقتك، على شاشة هاتفك" : "Your card, on your home screen"}</h2><button type="button" className="cp-phone-close" onClick={() => dialog.current?.close()} aria-label={ar ? "إغلاق" : "Close"}>×</button></header>
        <p>{ar ? "أضف اختصارًا لهذه الصفحة لتصل إلى بطاقتك بسهولة في زيارتك القادمة." : "Save a shortcut to this page for easy access on your next visit."}</p>
        <div className="cp-phone-platforms" role="group" aria-label={ar ? "نوع الهاتف" : "Phone type"}>
          <button type="button" aria-pressed={platform === "iphone"} onClick={() => setPlatform("iphone")}>iPhone / iPad</button>
          <button type="button" aria-pressed={platform === "android"} onClick={() => setPlatform("android")}>Android</button>
        </div>
        <ol>{(platform === "iphone" ? iphoneSteps : androidSteps).map(step => <li key={step}>{step}</li>)}</ol>
        <p className="cp-phone-hint">{ar ? "إذا كنت داخل Instagram أو WhatsApp، افتح الصفحة في Safari أو Chrome أولًا. قد تحتاج إلى تسجيل الدخول عند فتح الاختصار لأول مرة." : "If you are in Instagram or WhatsApp, open the page in Safari or Chrome first. You may need to sign in the first time you open the shortcut."}</p>
        <button type="button" className="cp-phone-done" onClick={() => dialog.current?.close()}>{ar ? "فهمت" : "Got it"}</button>
      </div>
    </dialog>
  </div>;
}
