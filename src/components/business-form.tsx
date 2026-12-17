"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BusinessRequest } from "@/modules/stores/schemas";

export interface FormField {
  name: string; label: string; type?: "text" | "email" | "password" | "number" | "select" | "textarea";
  value?: string; placeholder?: string; min?: number; max?: number; required?: boolean;
  options?: { value: string; label: string }[];
}

export function BusinessForm({ action, fields, fixed = {}, label, redirectTo, resetOnSuccess = false, children }: {
  action: BusinessRequest["action"]; fields: FormField[]; fixed?: Record<string, unknown>; label: string;
  redirectTo?: "restaurant" | "card"; resetOnSuccess?: boolean; children?: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const inFlight = useRef(false);
  const retry = useRef<{ signature: string; key: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true; setPending(true); setNotice(null);
    const form = event.currentTarget;
    const values: Record<string, unknown> = { action, ...fixed, ...Object.fromEntries(new FormData(form)) };
    for (const field of fields) if (field.type === "number") values[field.name] = Number(values[field.name]);
    if (action === "earn" || action === "redeem") {
      const signature = JSON.stringify(values);
      if (retry.current?.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
      values.requestKey = retry.current.key;
    }
    try {
      const response = await fetch("/api/business", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const result = await response.json();
      if (!response.ok) { setNotice({ error: true, text: result.message ?? "تعذرت العملية. حاول مجددًا." }); return; }
      retry.current = null;
      setNotice({ error: false, text: action === "activate_subscription" ? "تم تفعيل الاشتراك الاختباري لمدة 30 يومًا." : "تم حفظ العملية بنجاح." });
      if (resetOnSuccess) form.reset();
      if (redirectTo && result.storeId) {
        if (redirectTo === "restaurant") { try { localStorage.removeItem("lyora.restaurantIntent"); } catch { /* Optional navigation hint. */ } }
        router.push(`/${redirectTo === "restaurant" ? "stores" : "cards"}/${result.storeId}`);
      }
      router.refresh();
    } catch { setNotice({ error: true, text: "تعذر الاتصال. حاول مجددًا." }); }
    finally { inFlight.current = false; setPending(false); }
  }
  return <form onSubmit={submit} className="business-form">
    <div className="form-fields">{fields.map((field) => <label className={field.type === "textarea" ? "field field-wide" : "field"} key={field.name}><span>{field.label}</span>
      {field.type === "select" ? <select name={field.name} defaultValue={field.value ?? ""} required={field.required !== false}><option value="" disabled>اختر…</option>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        : field.type === "textarea" ? <textarea name={field.name} defaultValue={field.value} maxLength={240} rows={3} required={field.required !== false} />
        : <input name={field.name} type={field.type ?? "text"} defaultValue={field.value} placeholder={field.placeholder} min={field.min} max={field.max} minLength={field.type === "password" ? 12 : field.type === "text" || !field.type ? 2 : undefined} maxLength={field.type === "password" ? 128 : field.name === "phone" ? 40 : field.type === "email" ? 254 : 80} step={field.type === "number" ? 1 : undefined} dir={field.type === "email" || field.type === "password" ? "ltr" : undefined} autoComplete={field.type === "password" ? "new-password" : undefined} required={field.required !== false} />}
    </label>)}</div>
    {children}
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "form-error" : "form-success"}>{notice.text}</p>}
    <button type="submit" className="button" disabled={pending}>{pending ? "جارٍ الحفظ…" : label}</button>
  </form>;
}

export function BusinessButton({ payload, label, secondary = false }: { payload: BusinessRequest; label: string; secondary?: boolean }) {
  return <div className={secondary ? "compact-action secondary-action" : "compact-action"}><BusinessForm action={payload.action} fixed={payload} fields={[]} label={label} redirectTo={payload.action === "join_restaurant" ? "card" : undefined} /></div>;
}
