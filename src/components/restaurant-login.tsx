"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { text, type Language } from "@/lib/restaurant-i18n";
export function RestaurantLogin({ lang }: { lang: Language }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      if (!response.ok)
        throw Error(
          lang === "ar"
            ? "تعذر الدخول. تحقق من البريد وكلمة المرور."
            : "Unable to sign in. Check your email and password.",
        );
      const me = await (await fetch("/api/me")).json();
      router.replace(
        me.platformRole === "platform_admin"
          ? "/admin"
          : me.restaurantId
            ? `/restaurant/${me.restaurantId}?lang=${lang}`
            : "/dashboard",
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : text(lang, "retry"));
      setPending(false);
    }
  }
  return (
    <form className="rw-form" onSubmit={submit}>
      <label>
        {text(lang, "email")}
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          maxLength={254}
        />
      </label>
      <label>
        {lang === "ar" ? "كلمة المرور" : "Password"}
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      {error && (
        <p role="alert" className="rw-error">
          {error}
        </p>
      )}
      <button disabled={pending}>
        {text(lang, pending ? "saving" : "login")}
      </button>
      <div className="rw-actions">
        <Link href={"/restaurant/register?lang=" + lang}>
          {text(lang, "register")}
        </Link>
        <Link href="/forgot-password">
          {lang === "ar" ? "نسيت كلمة المرور؟" : "Forgot password?"}
        </Link>
      </div>
    </form>
  );
}
