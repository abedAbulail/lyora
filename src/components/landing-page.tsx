"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import styles from "@/app/landing.module.css";
import { LandingJourney } from "@/components/landing-journey";
import { LandingWorkspace } from "@/components/landing-workspace";
import { useLandingMotion } from "@/components/use-landing-motion";
import { LandingLoyaltyPreview } from "@/components/landing-loyalty-preview";

function Logo({ small = false }: { small?: boolean }) {
  return <Image src="/lyora-logo.png" alt="Lyora" width={small ? 126 : 174} height={small ? 42 : 58} className={small ? styles.cardLogo : styles.brandLogo} sizes={small ? "126px" : "(max-width: 360px) 112px, (max-width: 800px) 132px, 174px"}/>;
}
function Symbol({ name, className }: { name: "arrow" | "check" | "gift" | "scan" | "people" | "chart" | "coffee" | "menu" | "plus"; className?: string }) {
  const paths = {
    arrow: <><path d="M4 12h15M13 5l7 7-7 7"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    gift: <><rect x="4" y="10" width="16" height="10" rx="1"/><path d="M3 6h18v4H3zM12 6v14M12 6H8a2.5 2.5 0 1 1 2.4-3.2L12 6Zm0 0h4a2.5 2.5 0 1 0-2.4-3.2L12 6Z"/></>,
    scan: <><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M3 12h18"/><path d="M8 7v2M16 7v2M8 15v2M16 15v2"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 4v3"/></>,
    chart: <><path d="M4 3v17h17M8 15v-4M13 15V7M18 15v-6"/></>,
    coffee: <><path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8ZM16 9h2a3 3 0 1 1 0 6h-2M8 3v2M12 3v2"/></>,
    menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
    plus: <path d="M12 5v14M5 12h14"/>,
  };
  return <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function LandingPage({ lang, qr }: { lang: "ar" | "en"; qr: string }) {
  const { pageRef, heroRef } = useLandingMotion();
  const ar = lang === "ar";
  const [mode, setMode] = useState<"stamps" | "points">("stamps");
  const t = (arabic: string, english: string) => ar ? arabic : english;
  const register = `/restaurant/register?lang=${lang}`;
  const login = `/restaurant/login?lang=${lang}`;
  const features = [
    { icon: "gift" as const, title: t("مكافآت تستحق العودة", "A reason to return"), copy: t("نقاط أو أختام، ومكافآت تعبّر عن مطعمك. أنت تختار البرنامج، والعميل يرى تقدّمه بوضوح.", "Points or stamps, with rewards that feel like your business. You set the program. Customers see their progress.") },
    { icon: "scan" as const, title: t("لحظة مسح. تجربة أسهل.", "One scan. All connected."), copy: t("يفتح الموظف بطاقة العميل عبر QR ليضيف الرصيد أو يستبدل المكافأة. خطوات أقل في وقت الذروة.", "Your team scans the customer’s QR to add loyalty credit or redeem a reward. Fewer steps when it gets busy.") },
    { icon: "people" as const, title: t("فريقك، على نفس الصفحة", "Your team, in sync"), copy: t("صلاحيات واضحة لكل موظف، وسجل يوثّق كل عملية. تجربة بسيطة للفريق، وتحكّم كامل لك.", "Clear permissions for every team member and a record of every action. Simple for your team. In control for you.") },
    { icon: "chart" as const, title: t("الصورة الكاملة، أمامك", "Clarity comes standard"), copy: t("تابع عملاءك وأرصدة الولاء والمكافآت المستبدلة من لوحة واحدة مرتبطة بنشاط مطعمك.", "See your customers, loyalty balances, and reward redemptions in one workspace connected to your restaurant.") },
  ];
  const questions = [
    [t("هل يحتاج العميل إلى تحميل تطبيق؟", "Do customers need to download an app?"), t("لا. يفتح العميل رابط مطعمك من متصفح هاتفه، ويدخل برقم الجوال ليشاهد بطاقته ورصيده ومكافآته.", "No. Customers open your restaurant’s link in their phone browser and log in with their mobile number to see their card, balance, and rewards.")],
    [t("هل يمكنني اختيار النقاط أو الأختام؟", "Can I choose between points and stamps?"), t("نعم. تختار نوع برنامج الولاء عند تسجيل مطعمك، وتضبط طريقة اكتساب الرصيد وتكلفة المكافآت بما يناسب نشاطك.", "Yes. Choose your loyalty program when registering your restaurant, then configure how customers earn credit and what each reward costs.")],
    [t("هل تبقى بيانات كل مطعم مستقلة؟", "Does each restaurant have its own space?"), t("نعم. لكل مطعم فريقه وعملاؤه وبرنامج ولائه. ويمكن للعميل استخدام رقمه في أكثر من مطعم مع بطاقة ورصيد مستقلّين لكل واحد.", "Yes. Each restaurant has its own team, customers, and loyalty program. Customers can use the same number at different restaurants with a separate card and balance for each.")],
  ];
  return <div ref={pageRef} className={styles.page} lang={lang} dir={ar ? "rtl" : "ltr"}>
    <a href="#main" className={styles.skip}>{t("انتقل إلى المحتوى", "Skip to content")}</a>
    <header className={styles.header}>
      <Link className={styles.brand} href={`/?lang=${lang}`} aria-label="Lyora"><Logo/></Link>
      <nav className={styles.navigation} aria-label={t("التنقل الرئيسي", "Main navigation")}>
        <a href="#experience">{t("لماذا ليورا؟", "Why Lyora")}</a><a href="#how-it-works">{t("كيف تعمل", "How it works")}</a><Link href={`/customer?lang=${lang}`}>{t("بطاقة العميل", "Customer cards")}</Link>
      </nav>
      <div className={styles.headerActions}>
        <Link className={styles.language} href={`?lang=${ar ? "en" : "ar"}`} hrefLang={ar ? "en" : "ar"}>{ar ? "EN" : "عربي"}</Link>
        <Link className={styles.loginLink} href={login}>{t("تسجيل الدخول", "Log in")}</Link>
        <Link className={styles.headerCta} href={register}>{t("ابدأ الآن", "Get started")}<Symbol name="arrow" className={styles.arrow}/></Link>
        <details className={styles.mobileMenu}><summary aria-label={t("فتح القائمة", "Open navigation")}><Symbol name="menu"/></summary><nav aria-label={t("قائمة الهاتف", "Mobile navigation")}><a href="#experience">{t("لماذا ليورا؟", "Why Lyora")}</a><a href="#how-it-works">{t("كيف تعمل", "How it works")}</a><Link href={`/customer?lang=${lang}`}>{t("بطاقة العميل", "Customer cards")}</Link><Link href={login}>{t("تسجيل الدخول", "Log in")}</Link></nav></details>
      </div>
    </header>

    <main id="main">
      <section ref={heroRef} className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroAtmosphere} aria-hidden="true"><span/><span/><span/><svg viewBox="0 0 1440 260" preserveAspectRatio="none"><path d="M0 260V180h55v-40h55v40h40v-80h85v30h40v90h35V70h95v150h40v-60h80v40h40V110h90v110h30v-70h75v110h40V130h85v65h35V70h95v150h50V160h65v55h40V90h90v120h40v-40h80v90Z" fill="currentColor"/><path d="M0 260v-45h75v-30h80v75h80v-60h100v60h90v-45h70v45h120v-65h85v65h100v-35h70v35h90v-70h80v70h100v-45h90v45h110v-60h100v60Z" fill="currentColor" opacity=".5"/></svg></div>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}><span/>{t("علاقات أقرب. ولاء يدوم.", "GOOD CONNECTIONS. GREAT RETURNS.")}</span>
          <h1 id="hero-title">{t("أكثر من زيارة.", "More than a visit.")}<br/><span>{t("علاقة تستمر.", "A lasting connection.")}</span></h1>
          <p className={styles.heroDescription}>{t("حوّل اللحظات الصغيرة إلى أسباب للعودة. ليورا تجمع مطعمك وفريقك وعملاءك في تجربة ولاء بسيطة، وتحمل هويتك.", "Turn the little moments into reasons to return. Lyora brings your restaurant, team, and customers together in one simple loyalty experience. Made yours.")}</p>
          <div className={styles.heroActions}><Link className={styles.primaryButton} href={register}>{t("أنشئ برنامج ولائك", "Build your loyalty program")}<Symbol name="arrow" className={styles.arrow}/></Link><a className={styles.textLink} href="#how-it-works">{t("تعرّف على التجربة", "Explore the experience")}<span aria-hidden="true">↙</span></a></div>
          <div className={styles.heroNote}><Symbol name="check"/><span>{t("بطاقة رقمية. بلا تعقيد. ولا تطبيق إضافي.", "Digital cards. Less friction. No extra app.")}</span></div>
        </div>

        <div className={styles.productStage}>
          <div className={styles.stageHeading}><span>{t("بطاقتك. بطريقتك.", "YOUR BRAND. THEIR EVERYDAY.")}</span><span className={styles.stageNumber}>LY / 01</span></div>
          <div className={styles.previewControls} role="group" aria-label={t("معاينة برنامج الولاء", "Loyalty program preview")}><button type="button" aria-pressed={mode==="stamps"} onClick={()=>setMode("stamps")}>{t("أختام", "Stamps")}</button><button type="button" aria-pressed={mode==="points"} onClick={()=>setMode("points")}>{t("نقاط", "Points")}</button></div>
          <LandingLoyaltyPreview key={mode} mode={mode} lang={lang} qr={qr}/>
          <div className={styles.previewCaption}><span className={styles.captionDot}/>{t("معاينة توضيحية — برنامجك يحمل اسم مطعمك وهويته", "ILLUSTRATIVE PREVIEW · YOUR PROGRAM, YOUR IDENTITY")}</div>
          <svg className={styles.orbit} viewBox="0 0 580 540" fill="none" aria-hidden="true"><path d="M72 451C-42 343 85 35 288 28c187-7 306 224 214 364-91 141-315 162-430 59Z" stroke="currentColor"/><path d="M103 461C-23 355 79 74 286 48c185-23 308 198 236 346" stroke="currentColor"/></svg>
        </div>
      </section>

      <div className={styles.promiseStrip}><p>{t("ولاء يليق بكل عودة.", "MADE FOR THE WAY PEOPLE COME BACK.")}</p><span><Symbol name="coffee"/>{t("مطاعم ومقاهٍ", "Restaurants & cafés")}</span><span><Symbol name="gift"/>{t("نقاط وأختام ومكافآت", "Points, stamps & rewards")}</span><span><Symbol name="scan"/>{t("تجربة واحدة متصلة", "One connected experience")}</span></div>

      <section id="experience" className={styles.features} aria-labelledby="features-title"><div className={styles.sectionHeading}><div><h2 id="features-title">{t("أبسط لفريقك.", "Simple for your team.")}<br/>{t("أقرب لعملائك.", "Meaningful for your customers.")}</h2></div><p>{t("كل جزء في ليورا يعمل مع الآخر، لتقضي وقتاً أقل في إدارة التفاصيل، ووقتاً أكثر في الاهتمام بعملائك.", "Every part of Lyora works together, so you spend less time managing the details and more time looking after your customers.")}</p></div><div className={styles.featureGrid}>{features.map((f,i)=><article key={f.icon}><div className={styles.featureTop}><Symbol name={f.icon}/><span>0{i+1}</span></div><h3>{f.title}</h3><p>{f.copy}</p></article>)}</div></section>

      <LandingWorkspace lang={lang}/>
      <LandingJourney lang={lang}/>

      <section className={styles.customerBand} aria-labelledby="customer-title"><div className={styles.customerIcon}><Symbol name="scan"/></div><div><h2 id="customer-title">{t("بطاقتك معك، في كل زيارة.", "Your next reward is closer than you think.")}</h2><p>{t("افتح بطاقة مطعمك، تابع رصيدك، واعرض QR للموظف. كل ما تحتاجه، على هاتفك.", "Find your restaurant’s card, check your progress, and show your QR. Everything you need, right on your phone.")}</p></div><Link href={`/customer?lang=${lang}`} className={styles.outlineButton}>{t("افتح بطاقة ولائك", "Find your loyalty card")}<Symbol name="arrow" className={styles.arrow}/></Link></section>

      <section className={styles.faq} aria-labelledby="faq-title"><div><h2 id="faq-title">{t("سؤالك، له جواب.", "Good questions.")}<br/>{t("وبداية أسهل.", "Simple answers.")}</h2></div><div className={styles.faqList}>{questions.map(([question,answer])=><details key={question}><summary>{question}<Symbol name="plus"/></summary><p>{answer}</p></details>)}</div></section>

      <section className={styles.finalCta}><div><span className={styles.kicker}>{t("ليورا. كل عودة، علاقة أقرب.", "LYORA. A LITTLE CLOSER, EVERY VISIT.")}</span><h2>{t("امنحهم سبباً للعودة.", "Give them a reason to come back.")}</h2><p>{t("وابنِ مع عملائك علاقة تستحق الاستمرار.", "Build the kind of connection that keeps growing.")}</p></div><Link href={register} className={styles.yellowButton}>{t("ابدأ مع ليورا", "Get started with Lyora")}<Symbol name="arrow" className={styles.arrow}/></Link></section>
    </main>

    <footer className={styles.footer}><div><Link className={styles.brand} href={`/?lang=${lang}`} aria-label="Lyora"><Logo/></Link><p lang="en" dir="ltr">Building Connections. Creating Loyalty.</p></div><nav aria-label={t("روابط الموقع", "Footer navigation")}><Link href={register}>{t("لأصحاب المطاعم", "For restaurants")}</Link><Link href={`/customer?lang=${lang}`}>{t("للعملاء", "For customers")}</Link><Link href={login}>{t("تسجيل الدخول", "Log in")}</Link></nav><span className={styles.copyright}>© {new Date().getFullYear()} Lyora</span></footer>
  </div>;
}
