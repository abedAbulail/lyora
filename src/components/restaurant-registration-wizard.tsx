"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RestaurantFields } from "./restaurant-controls";
import { restaurantSettingsFields } from "./restaurant-settings-fields";
import { restaurantRegistration } from "@/modules/stores/restaurant";
import { text, type Language } from "@/lib/restaurant-i18n";

export function RestaurantRegistration({ lang, authenticated = false }: { lang: Language; authenticated?: boolean }) {
  const ar = lang === "ar";
  const steps = [
    ...(!authenticated ? [{ key: "account", title: ar ? "حساب المالك" : "Owner account", help: ar ? "بيانات دخولك لإدارة المطعم." : "Your login details for managing the restaurant." }] : []),
    { key: "restaurant", title: ar ? "بيانات المطعم" : "Your restaurant", help: ar ? "عرّفنا بمطعمك. يمكنك إضافة الشعار والألوان الآن أو لاحقاً." : "Tell us about your restaurant. Branding can be added now or later." },
    { key: "loyalty", title: ar ? "برنامج الولاء" : "Loyalty program", help: ar ? "اختر النقاط أو الأختام وطريقة اكتسابها." : "Choose points or stamps and how customers earn them." },
    { key: "rewards", title: ar ? "أول مكافأة" : "Your first reward", help: ar ? "أضف مكافأة تشجّع عملاءك على العودة." : "Add a reward that gives your customers a reason to return." },
  ];
  const [step, setStep] = useState(0);
  const [rewards, setRewards] = useState([0]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const router = useRouter();
  const fields = restaurantSettingsFields(lang);
  useEffect(() => { heading.current?.focus(); }, [step]);

  function validate(index: number) {
    const panel = form.current?.querySelector<HTMLElement>(`[data-step="${index}"]`);
    const controls = panel?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select");
    for (const control of controls ?? []) {
      if (!control.checkValidity()) {
        setStep(index);
        requestAnimationFrame(() => control.reportValidity());
        return false;
      }
    }
    return true;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !validate(step)) return;
    setMessage(""); setFailed(false);
    if (form.current?.querySelector('[data-image-pending="true"]')) { setMessage(text(lang,"saving")); return; }
    if (step < steps.length - 1) { setStep(step + 1); return; }
    for (let i = 0; i < steps.length; i++) if (!validate(i)) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = restaurantRegistration.safeParse({
      ...Object.fromEntries(fields.map(f => [f.name, values[f.name]])),
      rewards: rewards.map(i => ({ name: values["rewardName" + i], cost: Number(values["rewardCost" + i]), image: values["rewardImage" + i] ?? "" })),
    });
    if (!parsed.success) { setFailed(true); setMessage(ar ? "تحقق من البيانات المدخلة قبل إنشاء المطعم." : "Please check your details before creating the restaurant."); return; }
    lock.current = true; setPending(true);
    try {
      const response = await fetch(authenticated ? "/api/restaurants/new/manage" : "/api/auth/sign-up/email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authenticated ? { action: "create", settings: parsed.data } : {
          name: values.ownerName, email: values.email, password: values.password, restaurantSetup: JSON.stringify(parsed.data),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.message ?? text(lang,"retry"));
      let storeId = authenticated ? data.storeId : null;
      if (!authenticated) {
        const identityResponse = await fetch("/api/me", { cache: "no-store" });
        if (!identityResponse.ok) throw Error(text(lang,"retry"));
        storeId = (await identityResponse.json()).restaurantId;
      }
      if (!storeId) throw Error(text(lang,"retry"));
      router.replace(`/restaurant/${storeId}?lang=${lang}`); router.refresh();
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : text(lang,"retry"));
    } finally { lock.current = false; setPending(false); }
  }
  return <form ref={form} className="rw-wizard" noValidate onSubmit={submit}>
    <ol className="rw-steps" aria-label={ar ? "خطوات التسجيل" : "Registration steps"}>
      {steps.map((s,i) => <li key={s.key} aria-current={step===i ? "step" : undefined} className={i<step ? "complete" : ""}><span aria-hidden="true">{i<step ? "✓" : i+1}</span><strong>{s.title}</strong></li>)}
    </ol>
    <div className="rw-wizard-heading"><p>{ar ? `الخطوة ${(step+1).toLocaleString("ar")} من ${steps.length.toLocaleString("ar")}` : `Step ${step+1} of ${steps.length}`}</p><h2 ref={heading} tabIndex={-1}>{steps[step].title}</h2><p>{steps[step].help}</p></div>
    {steps.map((s,index) => <fieldset key={s.key} data-step={index} hidden={step!==index} className="rw-form rw-wizard-panel" aria-label={s.title}>
      {s.key==="account" && <RestaurantFields lang={lang} fields={[
        { name: "ownerName", label: "ownerName" }, { name: "email", label: "email", type: "email" }, { name: "password", label: "password", type: "password" },
      ]} />}
      {s.key==="restaurant" && <>
        <RestaurantFields lang={lang} fields={fields.filter(f=>["name","phone","address"].includes(f.name))} />
        <details className="rw-full rw-wizard-optional"><summary>{ar ? "الشعار والألوان — اختياري" : "Logo and colors — optional"}</summary><div className="rw-form"><RestaurantFields lang={lang} fields={fields.filter(f=>["logo","primaryColor","secondaryColor"].includes(f.name))} /></div></details>
      </>}
      {s.key==="loyalty" && <RestaurantFields lang={lang} fields={fields.filter(f=>["kind","earningMode","earnUnits","spendAmount","timezone"].includes(f.name))} />}
      {s.key==="rewards" && <div className="rw-full">
        {rewards.map(i=><div className="rw-reward-fields" key={i}><RestaurantFields lang={lang} fields={[
          { name: "rewardName"+i, label: "rewardName" },
          { name: "rewardCost"+i, label: "cost", type: "number", min: 1, max: 1000000 },
          { name: "rewardImage"+i, label: "rewardImage", type: "image", required: false },
        ]} />{rewards.length>1 && <button type="button" className="rw-secondary" onClick={()=>setRewards(r=>r.filter(v=>v!==i))}>{text(lang,"remove")}</button>}</div>)}
        {rewards.length<10 && <button type="button" className="rw-secondary" onClick={()=>setRewards(r=>[...r,Math.max(...r)+1])}>{text(lang,"addReward")}</button>}
      </div>}
    </fieldset>)}
    {message && <p role={failed ? "alert" : "status"} className={failed ? "rw-error" : "rw-success"}>{message}</p>}
    <div className="rw-wizard-actions">
      {step>0 && <button type="button" className="rw-secondary" disabled={pending} onClick={()=>{setStep(step-1);setMessage("");}}>{ar ? "السابق" : "Back"}</button>}
      <button type="submit" disabled={pending}>{pending ? text(lang,"saving") : step===steps.length-1 ? text(lang,"register") : ar ? "التالي" : "Next"}</button>
    </div>
    {!authenticated && <p className="rw-wizard-login">{ar ? "لديك حساب مطعم؟" : "Already have a restaurant account?"} <Link href={`/restaurant/login?lang=${lang}`}>{text(lang,"login")}</Link></p>}
  </form>;
}
