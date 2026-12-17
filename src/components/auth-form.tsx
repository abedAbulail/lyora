"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type AuthMode = "login" | "forgot" | "reset" | "verify";
const content = {
  login: { title: "أهلاً بعودتك", description: "سجّل دخولك لإدارة مطعمك.", button: "تسجيل الدخول" },
  forgot: { title: "استعادة الوصول", description: "أدخل بريدك لنرسل لك رابط إعادة تعيين كلمة المرور.", button: "إرسال الرابط" },
  reset: { title: "كلمة مرور جديدة", description: "اختر كلمة مرور من 12 إلى 128 حرفاً.", button: "حفظ كلمة المرور" },
  verify: { title: "تأكيد البريد الإلكتروني", description: "أدخل بريدك لإرسال رابط تأكيد جديد.", button: "إرسال رابط التأكيد" },
};
export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const text = content[mode];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setPending(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");
    let path: string;
    let body: Record<string, unknown>;
    if (mode === "login") { path = "sign-in/email"; body = { email, password }; }
    else if (mode === "forgot") { path = "request-password-reset"; body = { email, redirectTo: `${window.location.origin}/reset-password` }; }
    else if (mode === "verify") { path = "send-verification-email"; body = { email, callbackURL: `${window.location.origin}/login` }; }
    else {
      path = "reset-password";
      const token = new URLSearchParams(window.location.search).get("token");
      if (!token) { setError("رابط إعادة التعيين غير صالح. اطلب رابطاً جديداً."); setPending(false); return; }
      body = { token, newPassword: password };
    }
    try {
      const response = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        setError(response.status === 429 ? "محاولات كثيرة. انتظر دقيقة وحاول مجدداً." : response.status >= 500 ? "خدمة الحسابات غير متاحة حالياً. حاول لاحقاً." : mode === "login" ? "تعذر الدخول. تحقق من البريد وكلمة المرور." : "تعذرت العملية. تحقق من البيانات أو اطلب رابطاً جديداً.");
        return;
      }
      if (mode === "login") {
        const identityResponse = await fetch("/api/me", { cache: "no-store" });
        if (!identityResponse.ok) throw Error();
        const identity = await identityResponse.json();
        router.replace(identity.platformRole === "platform_admin" ? "/admin" : identity.restaurantId ? `/restaurant/${identity.restaurantId}` : "/dashboard"); router.refresh();
      } else if (mode === "reset") {
        window.history.replaceState(null, "", "/reset-password");
        setMessage("تم تغيير كلمة المرور وإلغاء الجلسات السابقة. يمكنك تسجيل الدخول الآن.");
      } else setMessage("إذا كان البريد مؤهلاً، سيصلك رابط لإكمال العملية. راجع بريدك الإلكتروني.");
    } catch { setError("تعذر الاتصال. تحقق من الشبكة وحاول مجدداً."); }
    finally { setPending(false); }
  }
  return <section className="auth-card">
    <p className="eyebrow">حساب مطعمك في Lyora</p><h1>{text.title}</h1><p className="auth-description">{text.description}</p>
    <form onSubmit={submit}>
      {mode !== "reset" && <label>البريد الإلكتروني<input name="email" type="email" dir="ltr" autoComplete="email" maxLength={254} required /></label>}
      {(mode === "login" || mode === "reset") && <label>كلمة المرور<input name="password" type="password" dir="ltr" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 12} maxLength={128} required /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-success" role="status">{message}</p>}
      <button className="button" disabled={pending}>{pending ? "جارٍ التنفيذ…" : text.button}</button>
    </form>
    <nav className="auth-links" aria-label="روابط الحساب">
      {mode !== "login" && <Link href="/restaurant/login">تسجيل الدخول</Link>}
      {mode === "reset" && <Link href="/forgot-password">طلب رابط جديد</Link>}
      {mode === "login" && <><Link href="/restaurant/register">إنشاء حساب مطعم</Link><Link href="/forgot-password">نسيت كلمة المرور؟</Link></>}
    </nav>
  </section>;
}
