"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setMessage(""); setFailed(false);
    const form = new FormData(event.currentTarget);
    try {
      const result = await fetch("/api/auth/update-user", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: String(form.get("name")).trim() }) });
      if (!result.ok) throw new Error("Unable to save");
      setMessage("تم تحديث ملفك الشخصي."); router.refresh();
    } catch { setFailed(true); setMessage("تعذر حفظ التغيير. حاول مجددًا."); }
    finally { setPending(false); }
  }
  return <form onSubmit={update} className="business-form"><div className="form-fields"><label className="field"><span>الاسم الكامل</span><input name="name" defaultValue={name} minLength={2} maxLength={80} required autoComplete="name" /></label><label className="field"><span>البريد الإلكتروني المؤكد</span><input value={email} readOnly dir="ltr" /></label></div>{message && <p role={failed ? "alert" : "status"} className={failed ? "form-error" : "form-success"}>{message}</p>}<button className="button" disabled={pending}>{pending ? "جارٍ الحفظ…" : "حفظ الملف الشخصي"}</button></form>;
}
