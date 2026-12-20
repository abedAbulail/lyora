"use client";
import { restaurantTheme, type RestaurantBranding } from "@/lib/restaurant-theme";
import { CustomerPhoneInput } from "./customer-phone-input";
import { CustomerWalletCard } from "./customer-wallet-card";
import { UiIcon } from "./ui-icon";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loyaltyProgress, type CustomerPortalData } from "@/modules/customers/portal";
const CustomerBrandingContext = createContext<((branding: RestaurantBranding) => void) | null>(null);

const words = {
  en: { welcome: "Your visits, rewarded.", intro: "Your loyalty card, always with you.", phone: "Mobile number with country code", send: "Send login code", code: "6-digit verification code", verify: "Open my loyalty card", sent: "If this store is available, a code has been sent. It expires in 5 minutes.", change: "Use another number / resend", wait: "Please wait…", error: "Something went wrong. Please try again.", overview: "My card", rewards: "Rewards", history: "Activity", balance: "Current balance", earned: "Total earned", points: "points", stamps: "stamps", next: "Next reward", remaining: "remaining", ready: "Your rewards are ready!", noRewards: "New rewards are on their way.", available: "Available", locked: "Locked", redeemed: "Redeemed", redeemHelp: "Show your card to a team member to collect units or redeem a reward.", qr: "Your personal loyalty QR", logout: "Sign out", refresh: "Refresh", updated: "Updates automatically", offline: "Could not refresh. Showing your last update.", empty: "Your story starts with your first visit.", earn: "Earned", redeem: "Reward redeemed", deduct: "Balance adjustment", previous: "Previous", more: "Next", page: "Page", stores: "Stores", scan: "Show this code at checkout", allUnlocked: "You have enough for every current reward.", retired: "No longer offered" },
  ar: { welcome: "زياراتك تستحق المكافأة.", intro: "بطاقة ولائك، معك في كل زيارة.", phone: "رقم الجوال مع رمز الدولة", send: "إرسال رمز الدخول", code: "رمز التحقق المكوّن من ٦ أرقام", verify: "فتح بطاقة ولائي", sent: "إذا كان المتجر متاحاً، تم إرسال رمز صالح لمدة ٥ دقائق.", change: "تغيير الرقم / إعادة الإرسال", wait: "لحظة من فضلك…", error: "تعذرت العملية. حاول مجدداً.", overview: "بطاقتي", rewards: "المكافآت", history: "السجل", balance: "الرصيد الحالي", earned: "إجمالي المكتسب", points: "نقطة", stamps: "ختم", next: "المكافأة التالية", remaining: "متبقية", ready: "مكافآتك بانتظارك!", noRewards: "ترقّب المكافآت الجديدة قريباً.", available: "متاحة", locked: "مقفلة", redeemed: "تم استبدالها", redeemHelp: "اعرض بطاقتك على الموظف لجمع الرصيد أو استبدال المكافآت.", qr: "رمز بطاقة الولاء الخاصة بك", logout: "تسجيل الخروج", refresh: "تحديث", updated: "يتحدث تلقائياً", offline: "تعذر التحديث. نعرض آخر بيانات متاحة.", empty: "تبدأ حكايتك مع أول زيارة.", earn: "رصيد مكتسب", redeem: "استبدال مكافأة", deduct: "تعديل الرصيد", previous: "السابق", more: "التالي", page: "صفحة", stores: "المتاجر", scan: "اعرض هذا الرمز عند الدفع", allUnlocked: "رصيدك يكفي لكل المكافآت الحالية.", retired: "لم تعد متاحة" },
};
export function CustomerLogin({ storeId, name, lang, stores = [], phoneOnly = true, returnPath }: { storeId?: string; name: string; lang: "ar" | "en"; stores?: { id: string; name: string }[]; phoneOnly?: boolean; returnPath?: string }) {
  const w = words[lang];
  const router = useRouter();
  const [challenge, setChallenge] = useState("");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [signupName, setSignupName] = useState("");
  const [selectedStore, setSelectedStore] = useState(storeId ?? stores[0]?.id ?? "");
  return <section className="cp-login rw-card"><header className="cp-login-heading"><p className="cp-login-restaurant">{name}</p><h1>{w.welcome}</h1><p>{w.intro}</p></header>
    <form className="rw-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError("");
      const fields = new FormData(e.currentTarget);
      try {
        const displayName = String(fields.get("displayName") ?? signupName).trim();
        if (mode === "signup") setSignupName(displayName);
        const account = { mode, ...(mode === "signup" ? { displayName } : {}) };
        const r = await fetch(`/api/customer/${selectedStore}/auth`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(phoneOnly ? { action: "phone", phone: fields.get("phone"), ...account } : challenge ? { action: "verify", challengeId: challenge, code: fields.get("code"), ...account } : { action: "send", phone: fields.get("phone"), ...account }) });
        const data = await r.json();
        if (!r.ok) throw Error(data.message || w.error);
        if (phoneOnly || challenge) { router.replace(`${returnPath ?? `/customer/${selectedStore}`}?lang=${lang}`); router.refresh(); }
        else { setChallenge(data.challengeId); setPreview(data.previewCode ?? ""); }
      } catch(e) { setError(e instanceof Error ? e.message : w.error); } finally { setBusy(false); }
    }}>
      {!challenge && <div className="cp-login-mode" role="group" aria-label={lang === "en" ? "Account action" : "نوع العملية"}>
        <button type="button" aria-pressed={mode === "login"} disabled={busy} onClick={() => setMode("login")}>{lang === "en" ? "Log in" : "تسجيل الدخول"}</button>
        <button type="button" aria-pressed={mode === "signup"} disabled={busy} onClick={() => setMode("signup")}>{lang === "en" ? "Create account" : "إنشاء حساب"}</button>
      </div>}
      {!storeId && <label>{lang === "en" ? "Store" : "المتجر"}<select aria-label={lang === "en" ? "Store" : "المتجر"} required value={selectedStore} disabled={busy || Boolean(challenge)} onChange={e => setSelectedStore(e.target.value)}>{!stores.length && <option value="">{lang === "en" ? "No stores available" : "لا توجد متاجر متاحة"}</option>}{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      {!challenge && mode === "signup" && <label>{lang === "en" ? "Your name" : "اسمك"}<input name="displayName" autoComplete="name" minLength={2} maxLength={80} required disabled={busy} value={signupName} onChange={e => setSignupName(e.target.value)} /></label>}
      {challenge ? <><p role="status">{w.sent}</p><label>{w.code}<input key="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required dir="ltr" /></label>{preview && <p className="cp-preview">Development code: <strong>{preview}</strong></p>}</> : <CustomerPhoneInput lang={lang} label={w.phone} disabled={busy} />}
      <button disabled={busy || !selectedStore}>{busy ? w.wait : phoneOnly ? mode === "signup" ? (lang === "en" ? "Create account" : "إنشاء حساب") : (lang === "en" ? "Log in" : "تسجيل الدخول") : challenge ? w.verify : w.send}</button>
      {challenge && <button type="button" disabled={busy} onClick={() => { setChallenge(""); setPreview(""); setError(""); }}>{w.change}</button>}
      {error && <p role="alert" className="rw-error">{error}</p>}
    </form>
  </section>;
}

export function CustomerPortal({ initial, storeId, qr, lang, returnPath }: { initial: CustomerPortalData; storeId: string; qr: string; lang: "ar" | "en"; returnPath?: string }) {
  const updateBranding = useContext(CustomerBrandingContext);
  const w = words[lang];
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState("card");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    updateBranding?.({ primary_color: data.card.primary_color, secondary_color: data.card.secondary_color, text_color: data.card.text_color, name: data.card.name, logo_data: data.card.logo_data });
  }, [data.card.primary_color, data.card.secondary_color, data.card.text_color, data.card.name, data.card.logo_data, updateBranding]);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const r = await fetch(`/api/customer/${storeId}?page=${page}`, { cache: "no-store", signal: controller.signal });
        if (r.status === 401 || r.status === 403) { router.refresh(); return; }
        if (!r.ok) throw Error();
        setData(await r.json()); setError("");
      } catch { if (!controller.signal.aborted) setError(w.offline); } finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [storeId, page, revision, router, w.offline]);
  const { card, rewards, entries } = data;
  const progress = loyaltyProgress(data);
  const unit = card.loyalty_kind === "points" ? w.points : w.stamps;
  const n = (v: string | number) => BigInt(v).toLocaleString(lang);
  return <>
    <div className="cp-heading"><div><p>{card.name}</p><h1>{card.display_name}</h1><span dir="ltr">{card.phone}</span></div><button disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        const r = await fetch(`/api/customer/${storeId}/auth`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
        if (!r.ok) throw Error();
        await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        router.replace(`${returnPath ?? `/customer/${storeId}`}?lang=${lang}`); router.refresh();
      } catch { setError(w.error); } finally { setBusy(false); }
    }}>{w.logout}</button></div>
    <nav className="cp-tabs" aria-label={w.overview}>{[["card",w.overview],["rewards",w.rewards],["history",w.history]].map(([key,label]) => <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>{label}</button>)}</nav>
    <div className="cp-sync"><span role="status">{error || w.updated}</span><button onClick={() => setRevision(v => v+1)}>{w.refresh}</button></div>
    {tab === "card" && <>
      <CustomerWalletCard card={card} qr={qr} storeId={storeId} lang={lang} />
      <section className="rw-card cp-card" style={{ background: card.secondary_color, borderColor: card.primary_color }}>
        <div className="cp-card-top"><span>{card.name} / {w.overview}</span>{card.logo_data ? <Image src={card.logo_data} alt={card.name} width={48} height={48} unoptimized /> : <span aria-hidden="true"><UiIcon name="sparkle"/></span>}</div>
        <p>{w.balance}</p><strong className="cp-balance">{n(card.balance)} <small>{unit}</small></strong>
        <div className="cp-earned"><span>{w.earned}</span><strong>{n(card.total_earned)} {unit}</strong></div>
        {progress.goal !== "0" ? <div className="cp-progress"><div><strong>{progress.next ? `${w.next}: ${progress.next.name}` : w.ready}</strong><span>{n(progress.remaining)} {unit} {w.remaining}</span></div><progress max={100} value={progress.percent} aria-label={w.next} /><p>{progress.next ? `${n(card.balance)} / ${n(progress.goal)} ${unit}` : w.allUnlocked}</p>
          {card.loyalty_kind === "stamps" && <div className="cp-stamps" aria-label={`${n(card.balance)} / ${n(progress.goal)} ${unit}`}>{Array.from({length:Math.min(Number(progress.goal),100)},(_,i) => <span key={i} className={BigInt(i)<BigInt(card.balance) ? "collected" : ""} aria-hidden="true">{BigInt(i)<BigInt(card.balance) ? <UiIcon name="sparkle" size={14}/> : i+1}</span>)}{BigInt(progress.goal)>100n && <small>+{n((BigInt(progress.goal)-100n).toString())} {unit}</small>}</div>}
        </div> : <p>{w.noRewards}</p>}
        {progress.available > 0 && <button className="cp-reward-link" onClick={() => setTab("rewards")}><UiIcon name="sparkle" size={16}/> {n(progress.available)} {w.available} →</button>}
      </section>
    </>}
    {tab === "rewards" && <section className="cp-rewards"><h2>{w.rewards}</h2><p>{w.redeemHelp}</p>{!rewards.length && <div className="rw-card">{w.noRewards}</div>}{rewards.map(r => {
      const unlocked = r.active && BigInt(card.balance)>=BigInt(r.cost);
      return <article className="rw-card cp-reward" key={r.id}>
        {r.image_data ? <Image src={r.image_data} alt="" width={64} height={64} unoptimized /> : <span className="cp-gift" aria-hidden="true"><UiIcon name="gift" size={26}/></span>}
        <div><h3>{r.name}</h3>{r.description && <p>{r.description}</p>}<p>{n(r.cost)} {unit}</p><span className={`cp-badge ${unlocked ? "available" : ""}`}>{!r.active ? w.retired : unlocked ? w.available : w.locked}</span>{r.redeemed>0 && <span className="cp-badge">{w.redeemed} · {n(r.redeemed)}</span>}</div>
      </article>;
    })}</section>}
    {tab === "history" && <section className="rw-card cp-history"><h2>{w.history}</h2>{!entries.length && <p>{w.empty}</p>}{entries.map(e => <article key={e.id}><span className="cp-entry-icon" aria-hidden="true">{e.kind==="earn" ? "+" : "−"}</span><div><strong>{e.kind==="earn" ? w.earn : e.kind==="redeem" ? w.redeem : w.deduct}{e.reward ? ` · ${e.reward}` : ""}</strong><small>{new Date(e.created_at).toLocaleString(lang,{ timeZone:card.timezone })}</small><small>{card.name}{e.actor ? ` · ${e.actor}` : ""}</small>{e.note && <p>{e.note}</p>}</div><strong dir="ltr" className={BigInt(e.amount)>0n ? "cp-positive" : ""}>{BigInt(e.amount)>0n ? "+" : ""}{n(e.amount)} <small>{unit}</small></strong></article>)}
      {data.total_entries>20 && <div className="cp-pagination"><button disabled={page===1} onClick={() => setPage(v=>v-1)}>{w.previous}</button><span>{w.page} {page}</span><button disabled={page*20>=data.total_entries} onClick={() => setPage(v=>v+1)}>{w.more}</button></div>}
    </section>}
  </>;
}

export function CustomerFrame({ lang, children, storePath, branding }: { lang: "ar" | "en"; children: React.ReactNode; storePath?: string; branding?: RestaurantBranding }) {
  const [liveBranding, setLiveBranding] = useState<RestaurantBranding | null>(null);
  const theme = liveBranding ?? branding;
  const restaurantName = typeof theme?.name === "string" ? theme.name : words[lang].stores;
  const logo = typeof theme?.logo_data === "string" ? theme.logo_data : "";
  return <CustomerBrandingContext.Provider value={setLiveBranding}>
    <div className={`rw-root cp-root${theme ? " rw-tenant-theme" : ""}`} style={theme ? restaurantTheme(theme) : undefined} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <div className="cp-shell">
        <header className="cp-header">
          <Link className="cp-brand cp-restaurant-brand" href={`${storePath ?? "/customer"}?lang=${lang}`} aria-label={restaurantName}>
            {logo ? <Image src={logo} alt={restaurantName} width={160} height={64} className="cp-restaurant-logo" unoptimized loading="eager" /> : <span className="cp-restaurant-name">{restaurantName}</span>}
          </Link>
          <div><Link href={`${storePath ?? "/customer"}?lang=${lang}`}>{storePath ? words[lang].overview : words[lang].stores}</Link><Link href={`?lang=${lang === "ar" ? "en" : "ar"}`}>{lang === "ar" ? "English" : "العربية"}</Link></div>
        </header>
        <main>{children}</main>
        <footer className="cp-footer">{storePath ? `${restaurantName} · ` : ""}{words[lang].intro}</footer>
      </div>
    </div>
  </CustomerBrandingContext.Provider>;
}
