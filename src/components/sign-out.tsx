"use client";

import { useState } from "react";

export function SignOut() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function signOut() {
    setPending(true); setError(false);
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error("Sign out failed");
      window.location.replace("/login");
    } catch { setError(true); setPending(false); }
  }
  return <div><button className="text-button" onClick={signOut} disabled={pending}>{pending ? "جارٍ الخروج…" : "تسجيل الخروج"}</button>{error && <p role="alert">تعذر تسجيل الخروج. حاول مجددًا.</p>}</div>;
}
