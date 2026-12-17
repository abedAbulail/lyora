"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "@/app/landing.module.css";

type PreviewState = { value: number; phase: "earning" | "exiting" | "celebrating" };

function PreviewIcon({ gift = false }: { gift?: boolean }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{gift ? <><rect x="4" y="10" width="16" height="10" rx="1"/><path d="M3 6h18v4H3zM12 6v14M12 6H8a2.5 2.5 0 1 1 2.4-3.2L12 6Zm0 0h4a2.5 2.5 0 1 0-2.4-3.2L12 6Z"/></> : <><path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8ZM16 9h2a3 3 0 1 1 0 6h-2M8 3v2M12 3v2"/></>}</svg>;
}

export function LandingLoyaltyPreview({ mode, lang, qr }: { mode: "stamps" | "points"; lang: "ar" | "en"; qr: string }) {
  const card = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState<PreviewState>({ value: 0, phase: "earning" });
  const t = (arabic: string, english: string) => lang === "ar" ? arabic : english;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let elapsed = 0;
    let previousTime = 0;
    let frame = 0;
    let visible = false;
    const paint = () => {
      const fraction = Math.min(1, Math.max(0, (elapsed - 600) / 2400));
      const value = mode === "stamps" ? Math.floor(fraction * 10) : Math.round(fraction * 100);
      const phase = elapsed >= 3700 ? "celebrating" : elapsed >= 3400 ? "exiting" : "earning";
      setPreview(current => current.value === value && current.phase === phase ? current : { value, phase });
    };
    const tick = (time: number) => {
      elapsed = Math.min(3700, elapsed + (previousTime ? time - previousTime : 0));
      previousTime = time;
      paint();
      frame = elapsed < 3700 ? requestAnimationFrame(tick) : 0;
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      if (preference.matches) elapsed = 3700;
      paint();
      if (!preference.matches && visible && !document.hidden && elapsed < 3700) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: .2 });
    if (card.current) observer.observe(card.current);
    document.addEventListener("visibilitychange", sync);
    preference.addEventListener("change", sync);
    sync();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener("visibilitychange", sync); preference.removeEventListener("change", sync); };
  }, [mode]);

  const won = preview.phase === "celebrating";
  const remaining = (mode === "stamps" ? 10 : 100) - preview.value;
  return <article ref={card} className={styles.loyaltyCard} aria-label={t("نموذج توضيحي لبطاقة الولاء", "Illustrative loyalty card preview")}>
      <div className={styles.cardHeader}><span className={styles.miniBrand} dir="ltr"><Image src="/lyora-logo.png" alt="Lyora" width={126} height={42} className={styles.cardLogo} sizes="126px"/></span><span className={styles.cardLabel}>{t("لحظات تستحق العودة", "THE LITTLE THINGS ADD UP")}</span></div>
      <div className={styles.cardTitle}><span>{t("لمحبي القهوة، والعودة.", "For the love of coffee.")}</span><strong>{t("كل زيارة، أقرب.", "A little closer, every visit.")}</strong></div>
      <div className={styles.demoStage} data-phase={preview.phase}>
        <div className={styles.demoEarning} inert={won} aria-hidden={won}>
          {mode === "stamps" ? <div className={styles.stamps} aria-label={t(`معاينة: ${preview.value} أختام من عشرة`, `Preview: ${preview.value} stamps out of ten`)}>{Array.from({ length: 10 }, (_, i) => <span key={i} className={i < preview.value ? styles.stampFilled : styles.stampEmpty} aria-hidden="true">{i < preview.value ? <PreviewIcon/> : <span>{i + 1}</span>}</span>)}</div> : <div className={styles.pointsPreview}><div><strong dir="ltr">{preview.value}<span>/ 100</span></strong><span>{t("نقطة", "points")}</span></div><progress aria-label={t("معاينة اكتساب النقاط", "Preview points progress")} value={preview.value} max={100}/></div>}
        </div>
        {won && <div className={styles.demoPrize}>
          <div className={styles.prizeIllustration} aria-hidden="true"><span className={styles.prizeHalo}/><span className={styles.prizeGift}><PreviewIcon gift/></span><div className={styles.prizeConfetti}>{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ "--piece": i } as React.CSSProperties}/>)}</div></div>
          <div role="status"><strong>{t("مبروك! ربحت معنا هدية", "Congratulations! You earned a gift.")}</strong><span>{t("قهوتك المفضّلة بانتظارك", "Your favorite coffee is waiting for you.")}</span></div>
        </div>}
      </div>
      <div className={styles.cardBottom}><div><span>{won ? t("مكافأتك جاهزة", "YOUR REWARD IS READY") : t("المكافأة التالية", "YOUR NEXT LITTLE JOY")}</span><strong>{t("قهوتك المفضلة، علينا.", "Your next coffee is on us.")}</strong><small className={styles.demoBalance}>{remaining === 0 ? t("اكتمل رصيد المكافأة!", "Reward unlocked!") : mode === "stamps" ? t(`باقي ${remaining} أختام للمكافأة`, `${remaining} stamps until your reward`) : t(`باقي ${remaining} نقطة للمكافأة`, `${remaining} points until your reward`)}</small></div><Link href={`/customer?lang=${lang}`} aria-label={t("افتح بوابة العملاء", "Open the customer portal")} className={styles.cardQr}><Image src={qr} alt={t("رمز يفتح دليل بطاقات العملاء", "QR opens the customer card directory")} width={76} height={76} unoptimized/></Link></div>
  </article>;
}
