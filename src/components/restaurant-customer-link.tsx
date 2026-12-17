"use client";

import { useRef, useState } from "react";
import { text, type Language } from "@/lib/restaurant-i18n";

export function RestaurantCustomerLink({ url, lang }: { url: string; lang: Language }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"ready" | "copied" | "manual">("ready");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("manual");
    }
  }

  return <div className="rw-customer-link">
    <label>{text(lang, "customerLoginUrl")}<input ref={input} value={url} readOnly dir="ltr" onFocus={event => event.currentTarget.select()}/></label>
    <div className="rw-actions">
      <button type="button" className="rw-button" onClick={copy}>{text(lang, "copyLink")}</button>
      <a href={url} target="_blank" rel="noopener noreferrer" className="rw-secondary">{text(lang, "openCustomerLink")} <span aria-hidden="true">↗</span></a>
    </div>
    <p className="rw-customer-link-status" role="status">{status === "copied" ? text(lang, "linkCopied") : status === "manual" ? text(lang, "copyLinkManual") : ""}</p>
  </div>;
}
