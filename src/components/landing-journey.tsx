"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "@/app/landing.module.css";

const desktopRoute = "M100 208 C200 208 200 320 300 320 S400 208 500 208 S600 320 700 320 S800 208 900 208 S1000 320 1100 320";
const mobileRoute = "M30 124 C42 178 42 234 30 288 S18 398 30 452 S42 562 30 616 S18 726 30 780 S42 890 30 944";

// Each leg eases in and out, with a 1.2-second rest at every card.
// The narrow layout measures its stops so the route follows wrapped text.
const journeyKeyPoints = "0;0;0.2;0.2;0.4;0.4;0.6;0.6;0.8;0.8;1;1";
const journeyKeyTimes = "0;0.03;0.194;0.224;0.388;0.418;0.582;0.612;0.776;0.806;0.97;1";
const journeyKeySplines = Array.from({ length: 11 }, (_, i) => i % 2 === 0 ? "0 0 1 1" : "0.42 0 0.58 1").join(";");

function StepIcon({ step }: { step: number }) {
  const drawings = [
    <path key="register" d="M14 4h6v16h-6M3 12h12M10 7l5 5-5 5"/>,
    <g key="gift"><path d="M4 9h16v11H4zM3 5h18v4H3zM12 5v15"/><path d="M12 5H8a2 2 0 1 1 2-2l2 2Zm0 0h4a2 2 0 1 0-2-2l-2 2Z"/></g>,
    <g key="team"><circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 4v3"/></g>,
    <g key="link"><path d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 -1) scale(.92)"/></g>,
    <path key="scan" d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M3 12h18M8 7v2M16 15v2"/>,
    <path key="report" d="M3 3v18h18M7 16v-4M12 16V7M17 16v-7"/>,
  ];
  return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[step]}</svg>;
}

export function LandingJourney({ lang }: { lang: "ar" | "en" }) {
  const ar = lang === "ar";
  const t = (arabic: string, english: string) => ar ? arabic : english;
  const section = useRef<HTMLElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const desktop = useRef<SVGSVGElement>(null);
  const mobile = useRef<SVGSVGElement>(null);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [mobileGeometry, setMobileGeometry] = useState({ path: mobileRoute, width: 360, height: 1170, keyPoints: journeyKeyPoints });
  useEffect(() => {
    const element = map.current;
    if (!element) return;
    const measure = () => {
      if (!window.matchMedia("(max-width: 1200px)").matches) return;
      const bounds = element.getBoundingClientRect();
      const stops = Array.from(element.querySelectorAll("li"), item => {
        const card = item.getBoundingClientRect();
        return card.top + card.height / 2 - bounds.top - element.clientTop;
      });
      if (stops.length !== 6) return;
      const x = 30;
      let path = `M${x} ${stops[0]}`;
      const lengths: number[] = [];
      const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
      for (let i = 1; i < stops.length; i++) {
        const distance = stops[i] - stops[i - 1];
        const bend = i % 2 === 0 ? -12 : 12;
        const curve = `C${x + bend} ${stops[i - 1] + distance / 3} ${x + bend} ${stops[i] - distance / 3} ${x} ${stops[i]}`;
        probe.setAttribute("d", `M${x} ${stops[i - 1]} ${curve}`);
        lengths.push(probe.getTotalLength());
        path += ` ${curve}`;
      }
      const total = lengths.reduce((sum, length) => sum + length, 0);
      let travelled = 0;
      const positions = [0, ...lengths.map(length => (travelled += length) / total)];
      const keyPoints = positions.flatMap(position => [position, position]).join(";");
      const next = { path, width: element.clientWidth, height: element.clientHeight, keyPoints };
      setMobileGeometry(current => current.path === path && current.width === next.width && current.height === next.height ? current : next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.querySelectorAll("li").forEach(item => observer.observe(item));
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    update();
    preference.addEventListener("change", update);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .1 });
    if (section.current) observer.observe(section.current);
    return () => { observer.disconnect(); preference.removeEventListener("change", update); };
  }, []);
  useEffect(() => {
    for (const svg of [desktop.current, mobile.current]) {
      if (reduced || !inView) svg?.pauseAnimations();
      else svg?.unpauseAnimations();
    }
  }, [reduced, inView]);
  const steps = [
    { title: t("سجّل مطعمك", "Register your restaurant"), copy: t("أنشئ حسابك وأضف اسم مطعمك وهويته، واختر النقاط أو الأختام.", "Create your account, add your restaurant’s identity, and choose points or stamps.") },
    { title: t("أنشئ المكافآت", "Create your rewards"), copy: t("أضف الجوائز التي يحبّها عملاؤك، وحدّد الرصيد المطلوب لكل مكافأة.", "Add rewards your customers will love and set the credit needed to redeem them.") },
    { title: t("أضف فريقك", "Bring your team aboard"), copy: t("أضف موظفيك وحدّد صلاحياتهم، ليصبح فريقك جاهزاً لاستقبال العملاء.", "Add employees and set their permissions. Your team is ready to welcome customers.") },
    { title: t("شارك رابط مطعمك", "Share your restaurant link"), copy: t("يُدخل العميل رقم هاتفه في صفحة مطعمك، ويفتح بطاقة ولائه مباشرة.", "Customers open your restaurant’s page and enter their phone number to access their card.") },
    { title: t("ابدأ رحلة الولاء", "Make every visit count"), copy: t("امسح QR العميل لإضافة النقاط أو الأختام، واستبدل المكافآت المستحقة.", "Scan the customer’s QR to add points or stamps and redeem earned rewards.") },
    { title: t("تابع نمو العلاقة", "Watch the connection grow"), copy: t("تابع العملاء والأرصدة والاستبدالات من لوحة تحكّم مطعمك.", "Follow your customers, balances, and reward redemptions in your dashboard.") },
  ];
  function route(small: boolean) {
    const path = small ? mobileGeometry.path : desktopRoute;
    const className = small ? styles.mobileRoute : styles.desktopRoute;
    const viewBox = small ? `0 0 ${mobileGeometry.width} ${mobileGeometry.height}` : "0 0 1200 520";
    const transform = ar ? `translate(${small ? mobileGeometry.width : 1200} 0) scale(-1 1)` : undefined;
    return <><svg className={`${className} ${styles.routeTrack}`} viewBox={viewBox} preserveAspectRatio="none" aria-hidden="true">
      <g transform={transform}>
        <path d={path} fill="none" stroke="var(--border)" strokeWidth={small ? 7 : 12}/>
        <path d={path} fill="none" stroke="#4a0086" strokeWidth={small ? 1.5 : 2} strokeDasharray={small ? "3 7" : "5 9"} strokeLinecap="round"/>
      </g>
    </svg><svg ref={small ? mobile : desktop} className={className} viewBox={viewBox} preserveAspectRatio="none" aria-hidden="true">
      <g transform={transform}>
        <g><animateMotion path={path} dur="40s" repeatCount="indefinite" rotate="auto" calcMode="spline" keyPoints={small ? mobileGeometry.keyPoints : journeyKeyPoints} keyTimes={journeyKeyTimes} keySplines={journeyKeySplines}/>
          {!reduced && <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.003;0.023;0.98;0.997;1" begin="0s" dur="40s" repeatCount="indefinite"/>}
          <g transform={small ? "scale(.72)" : undefined}>
            <circle r="22" fill="#f4b400" stroke="#f8f7f5" strokeWidth="5"/>
            <path d="m-10-9 22 9-22 9 5-9Z" fill="#2a0053"/>
            <path d="M-5 0h13" stroke="#f8f7f5" strokeWidth="1.5"/>
          </g>
        </g>
      </g>
    </svg></>;
  }
  return <section ref={section} id="how-it-works" className={styles.journeySection} aria-labelledby="how-title">
    <div className={styles.journeyHeading}>
      
      <h2 id="how-title">{t("من أول خطوة، إلى كل عودة.", "From your first step to their next visit.")}</h2>
      <p>{t("ست محطات بسيطة. وتجربة ولاء تجمع الجميع.", "Six simple stops. One connected loyalty experience.")}</p>
    </div>
    <div ref={map} className={styles.journeyMap} data-paused={reduced || !inView}>
      <div className={styles.mapCompass} aria-hidden="true">↑<span>N</span></div>
      {route(false)}{route(true)}
      <ol className={styles.islands}>
        {steps.map((step, i) => <li key={step.title} style={{ "--step": i } as React.CSSProperties}>
          <span className={styles.stepPin} aria-hidden="true">{i + 1}</span>
          <div className={styles.islandCard}>
            <div className={styles.islandTop}><span>{t("الخطوة", "STEP")} 0{i + 1}</span><b><StepIcon step={i}/></b></div>
            <h3>{step.title}</h3><p>{step.copy}</p>
          </div>
        </li>)}
      </ol>
      <span className={styles.mapStart}>{t("البداية", "START")}</span>
      <span className={styles.mapFinish}>{t("والرحلة مستمرة", "KEEP GROWING")}</span>
    </div>
    <div className={styles.journeyBottom}>
      <Link href={`/restaurant/register?lang=${lang}`} className={styles.primaryButton}>{t("ابدأ رحلتك مع ليورا", "Start your Lyora journey")}<span aria-hidden="true">↗</span></Link>
    </div>
  </section>;
}
