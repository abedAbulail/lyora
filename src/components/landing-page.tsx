"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import styles from "@/app/landing.module.css";
import { LandingJourney } from "@/components/landing-journey";
import { LandingWorkspace } from "@/components/landing-workspace";
import { useLandingMotion } from "@/components/use-landing-motion";
import { LandingLoyaltyPreview } from "@/components/landing-loyalty-preview";
import { UiIcon, type IconName } from "@/components/ui-icon";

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
  const heroPointer = useRef<HTMLDivElement>(null);
  const moveHero = (event: React.PointerEvent<HTMLElement>) => {
    const hero = heroRef.current;
    if (event.pointerType === "touch" || !hero || !heroPointer.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = hero.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    hero.style.setProperty("--pointer-x", `${x.toFixed(3)}`);
    hero.style.setProperty("--pointer-y", `${y.toFixed(3)}`);
    hero.style.setProperty("--pointer-x-px", `${x * 24}px`);
    hero.style.setProperty("--pointer-y-px", `${y * 18}px`);
  };
  const resetHero = () => { const hero = heroRef.current; if (!hero) return; hero.style.setProperty("--pointer-x", "0"); hero.style.setProperty("--pointer-y", "0"); hero.style.setProperty("--pointer-x-px", "0px"); hero.style.setProperty("--pointer-y-px", "0px"); };
  const t = (arabic: string, english: string) => ar ? arabic : english;
  const sectors: { icon: IconName; label: string }[] = [
    { icon: "cafe", label: t("المقاهي", "Cafés") }, { icon: "restaurant", label: t("المطاعم", "Restaurants") },
    { icon: "shop", label: t("المتاجر", "Shops") }, { icon: "salon", label: t("الصالونات", "Salons") },
    { icon: "bakery", label: t("الحلويات والمخابز", "Dessert & bakeries") }, { icon: "sparkle", label: t("أنشطة متنوعة", "More businesses") },
  ];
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
        <a href="#experience">{t("لماذا ليورا؟", "Why Lyora")}</a><a href="#how-it-works">{t("كيف تعمل", "How it works")}</a><a href="#pricing">{t("الأسعار", "Pricing")}</a><Link href={`/customer?lang=${lang}`}>{t("بطاقة العميل", "Customer cards")}</Link>
      </nav>
      <div className={styles.headerActions}>
        <Link className={styles.language} href={`?lang=${ar ? "en" : "ar"}`} hrefLang={ar ? "en" : "ar"}>{ar ? "EN" : "عربي"}</Link>
        <Link className={styles.loginLink} href={login}>{t("تسجيل الدخول", "Log in")}</Link>
        <Link className={styles.headerCta} href={register}>{t("ابدأ الآن", "Get started")}<Symbol name="arrow" className={styles.arrow}/></Link>
        <details className={styles.mobileMenu}><summary aria-label={t("فتح القائمة", "Open navigation")}><Symbol name="menu"/></summary><nav aria-label={t("قائمة الهاتف", "Mobile navigation")}><a href="#experience">{t("لماذا ليورا؟", "Why Lyora")}</a><a href="#how-it-works">{t("كيف تعمل", "How it works")}</a><a href="#pricing">{t("الأسعار", "Pricing")}</a><Link href={`/customer?lang=${lang}`}>{t("بطاقة العميل", "Customer cards")}</Link><Link href={login}>{t("تسجيل الدخول", "Log in")}</Link></nav></details>
      </div>
    </header>

    <main id="main">
      <section ref={heroRef} onPointerMove={moveHero} onPointerLeave={resetHero} className={styles.hero} aria-labelledby="hero-title">
        <div ref={heroPointer} className={styles.heroPointer} aria-hidden="true"/>
        <div className={styles.heroAtmosphere} aria-hidden="true"><span/><span/><span/><svg viewBox="0 0 1440 720" preserveAspectRatio="none">
          <path d="M0 150C175 72 302 246 486 204s294-155 473-88 285 174 481 56v210c-205 100-317-67-491-83s-278 104-462 141S182 404 0 502Z" fill="#622e91" opacity=".23"/>
          <path d="M0 386c188-138 320-95 488-14s278 66 428-27 291-113 524 25v244c-193-133-331-151-511-62s-284 92-463 20S181 451 0 624Z" fill="#622e91" opacity=".26"/>
          <path d="M0 126C177 49 306 222 490 180s291-155 470-88 286 174 480 56" fill="none" stroke="#dcd1eb" strokeOpacity=".35" strokeWidth="2"/>
          <path d="M0 361c188-138 320-95 488-14s278 66 428-27 291-113 524 25" fill="none" stroke="#dcd1eb" strokeOpacity=".28" strokeWidth="2"/>
          <path d="M0 528c177-74 311 71 496 109s287-87 465-125 286 13 479 112" fill="none" stroke="#dcd1eb" strokeOpacity=".24" strokeWidth="2"/>
          <path d="M0 610c92-66 162 83 260 18s157-76 250-12 157 76 250 12 157-76 250-12 157 76 250 12 140-58 180-24v116H0Z" fill="currentColor"/>
          <path d="M0 662c88-46 166 55 260 5s166-45 260 5 166 45 260-5 166-45 260 5 166 45 260-5 140-16 140-16v64H0Z" fill="currentColor" opacity=".55"/>
        </svg></div>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}><span/>{t("علاقات أقرب. ولاء يدوم.", "GOOD CONNECTIONS. GREAT RETURNS.")}</span>
          <h1 id="hero-title">{t("أكثر من زيارة.", "More than a visit.")}<br/><span>{t("علاقة تستمر.", "A lasting connection.")}</span></h1>
          <p className={styles.heroDescription}>{t("حوّل اللحظات الصغيرة إلى أسباب للعودة. ليورا تجمع مطعمك وفريقك وعملاءك في تجربة ولاء بسيطة، وتحمل هويتك.", "Turn the little moments into reasons to return. Lyora brings your restaurant, team, and customers together in one simple loyalty experience. Made yours.")}</p>
          <div className={styles.heroActions}><Link className={styles.primaryButton} href={register}>{t("أنشئ برنامج ولائك", "Build your loyalty program")}<Symbol name="arrow" className={styles.arrow}/></Link><a className={styles.textLink} href="#how-it-works">{t("تعرّف على التجربة", "Explore the experience")}<span aria-hidden="true">↙</span></a></div>
          <div className={styles.heroNote}><Symbol name="check"/><span>{t("بطاقة رقمية. بلا تعقيد. ولا تطبيق إضافي.", "Digital cards. Less friction. No extra app.")}</span></div>
        </div>

        <div className={styles.productStage}>
          <div className={styles.productHalo} aria-hidden="true"/>
          <div className={styles.productDecor} aria-hidden="true">
            <span className={styles.decorSpark}><UiIcon name="sparkle" size={25}/></span>
            <span className={styles.decorReward}><UiIcon name="gift" size={20}/><span>{t("مكافأة جديدة", "REWARD UNLOCKED")}</span></span>
            <span className={styles.decorPoints}><b dir="ltr">+120</b><small>{t("نقطة ولاء", "LOYALTY POINTS")}</small></span>
          </div>
          <div className={styles.stageHeading}><span>{t("بطاقتك. بطريقتك.", "YOUR BRAND. THEIR EVERYDAY.")}</span><span className={styles.stageNumber}>LY / 01</span></div>
          <div className={styles.previewControls} role="group" aria-label={t("معاينة برنامج الولاء", "Loyalty program preview")}><button type="button" aria-pressed={mode==="stamps"} onClick={()=>setMode("stamps")}>{t("أختام", "Stamps")}</button><button type="button" aria-pressed={mode==="points"} onClick={()=>setMode("points")}>{t("نقاط", "Points")}</button></div>
          <div className={styles.phoneMockup} aria-label={t("بطاقة الولاء داخل الهاتف", "Loyalty card shown on a phone")}><Image className={styles.phoneFrameImage} src="/phone-frame.png" alt="" fill sizes="(max-width: 500px) 310px, 300px" priority/><div className={styles.phoneScreen}><div className={styles.phoneStatus}><span>9:41</span><span className={styles.phoneSignals}><i/><i/><i/><b/></span></div><div className={styles.phoneWallet}><span>Lyora Wallet</span><span aria-hidden="true">•••</span></div><LandingLoyaltyPreview key={mode} mode={mode} lang={lang} qr={qr}/></div></div>
          <div className={styles.previewCaption}><span className={styles.captionDot}/>{t("معاينة توضيحية — برنامجك يحمل اسم مطعمك وهويته", "ILLUSTRATIVE PREVIEW · YOUR PROGRAM, YOUR IDENTITY")}</div>
        </div>
        <svg className={styles.heroWaveEdge} viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 22C125 38 190 63 310 58S500 17 625 20s215 43 335 40 178-34 292-33 132 14 188 22V90H0Z" fill="var(--light)"/>
        </svg>
      </section>

      <div className={styles.promiseStrip}><p>{t("ولاء يليق بكل عودة.", "MADE FOR THE WAY PEOPLE COME BACK.")}</p><span><Symbol name="coffee"/>{t("مطاعم ومقاهٍ", "Restaurants & cafés")}</span><span><Symbol name="gift"/>{t("نقاط وأختام ومكافآت", "Points, stamps & rewards")}</span><span><Symbol name="scan"/>{t("تجربة واحدة متصلة", "One connected experience")}</span></div>

      <section id="experience" className={styles.features} aria-labelledby="features-title"><div className={styles.sectionHeading}><div><h2 id="features-title">{t("أبسط لفريقك.", "Simple for your team.")}<br/>{t("أقرب لعملائك.", "Meaningful for your customers.")}</h2></div><p>{t("كل جزء في ليورا يعمل مع الآخر، لتقضي وقتاً أقل في إدارة التفاصيل، ووقتاً أكثر في الاهتمام بعملائك.", "Every part of Lyora works together, so you spend less time managing the details and more time looking after your customers.")}</p></div><div className={styles.featureGrid}>{features.map((f,i)=><article key={f.icon}><div className={styles.featureTop}><Symbol name={f.icon}/><span>0{i+1}</span></div><h3>{f.title}</h3><p>{f.copy}</p></article>)}</div></section>

      <LandingWorkspace lang={lang}/>
      <section id="pricing" className={styles.pricing}><div className={styles.journeyHeading}><span className={styles.kicker}>{t("باقات تسعير مرنة", "FLEXIBLE PLANS")}</span><h2>{t("خطة تناسب حجم نشاطك", "A plan that fits your business")}</h2><p>{t("ابدأ بتجربة مجانية ثم وسّع برنامج الولاء مع نمو فروعك.", "Start with a free trial, then grow your loyalty program as your business grows.")}</p></div><div className={styles.planGrid}>{[
        {name:"FREE",price:"$0",audience:t("تجربة 14 يومًا","14-day trial"),items:[t("فرع واحد وبطاقة ولاء واحدة","1 branch and loyalty card"),t("نظام نقاط وأختام ومكافآت","Points, stamps and rewards"),t("بطاقة رقمية ودعم المحافظ","Digital card and wallet support"),t("لوحة رئيسية وإدارة الفريق","Dashboard and team management")]},
        {name:"GROW",price:"$25",audience:t("للمشاريع الناشئة","For growing businesses"),items:[t("فرع واحد وبطاقات ولاء متعددة","1 branch with multiple loyalty cards"),t("تصميم هوية رقمية لبطاقاتك","Branded digital loyalty cards"),t("حسابات مستقلة للموظفين","Individual staff accounts"),t("إدارة الولاء والتحليلات","Loyalty management and analytics")]},
        {name:"THRIVE",price:"$49",audience:t("للشركات المتوسطة · الأكثر طلبًا","Mid-sized businesses · Popular"),items:[t("حتى 3 فروع و3 بطاقات ولاء لكل فرع","Up to 3 branches and 3 cards each"),t("تخصيص البرامج لكل فرع","Programs tailored to each branch"),t("إدارة الموظفين وسجل العمليات","Staff management and activity logs"),t("15 إشعارًا للزبائن شهريًا","15 customer notifications monthly")]},
        {name:"SCALE",price:"$79",audience:t("لتعدد الفروع","For multiple locations"),items:[t("حتى 5 فروع وبطاقات متعددة","Up to 5 branches with multiple cards"),t("برامج ولاء مخصصة لكل فرع","Loyalty programs tailored by branch"),t("صلاحيات الموظفين حسب الدور","Role-based staff permissions"),t("15 إشعارًا للزبائن شهريًا","15 customer notifications monthly")]},
        {name:"+SCALE",price:"$199",audience:t("للأنشطة الواسعة","For larger operations"),items:[t("حتى 10 فروع وبطاقات ولاء","Up to 10 branches and loyalty cards"),t("إدارة مركزية وموظفون بلا حدود","Central management and unlimited staff"),t("تحليلات متقدمة وتقارير مركزية","Advanced analytics and central reports"),t("20 إشعارًا للزبائن شهريًا","20 customer notifications monthly")]},
        {name:"ENTERPRISE",price:t("مخصص","Custom"),audience:t("للمؤسسات الكبرى","For enterprise"),items:[t("عدد فروع وبرامج مخصص","Custom branches and programs"),t("حسابات موظفين وصلاحيات مخصصة","Custom staff accounts and permissions"),t("تقارير وتحليلات شاملة","Comprehensive reports and analytics"),t("خدمات مخصصة وخطة تشغيل متكاملة","Custom services and rollout plan")]}
      ].map((plan,i)=><article key={plan.name} className={`${styles.planCard} ${i===2?styles.featuredPlan:""}`}><span className={styles.planAudience}>{plan.audience}</span><h3>{plan.name}</h3><div className={styles.planPrice}>{plan.price}<small>{plan.name==="ENTERPRISE"?"":t(" / شهريًا"," / month")}</small></div><ul>{plan.items.map(item=><li key={item}>{item}</li>)}</ul><Link href={plan.name==="ENTERPRISE"?"mailto:hello@lyora.com":register} className={i===2?styles.yellowButton:styles.planButton}>{plan.name==="ENTERPRISE"?t("تواصل مع المبيعات","Contact sales"):t("ابدأ الآن","Get started")}</Link></article>)}</div></section>
      <LandingJourney lang={lang}/>

      <section className={styles.comparison} aria-labelledby="comparison-title"><div className={styles.sectionHeading}><div><span className={styles.kicker}>{t("مقارنة ذكية", "A smarter way to reward")}</span><h2 id="comparison-title">{t("ليه تستبدل الكروت الورقية؟", "Why switch from paper loyalty cards?")}</h2></div><p>{t("كل التقدم والمكافآت في محفظة العميل، جاهزة في كل زيارة.", "Keep every visit and reward together in the customer’s phone wallet.")}</p></div><div className={styles.compareGrid}><article className={styles.digitalCompare}><h3>{t("بطاقة Lyora الرقمية", "Lyora digital card")} <span>✓</span></h3><ul><li>{t("موجودة دائمًا في Apple Wallet وGoogle Wallet", "Always available in Apple Wallet and Google Wallet")}</li><li>{t("النقاط والأختام تتحدث مباشرة", "Points and stamps update instantly")}</li><li>{t("إشعارات وعروض على شاشة الهاتف", "Offers and updates reach the phone")}</li></ul></article><article className={styles.paperCompare}><h3>{t("الكروت الورقية القديمة", "Traditional paper cards")} <span>×</span></h3><ul><li>{t("تُنسى أو تضيع بسهولة", "Easy to forget or lose")}</li><li>{t("لا تمنحك صورة عن تفاعل العملاء", "No clear view of customer activity")}</li><li>{t("تحتاج طباعة متكررة", "Requires repeated printing")}</li></ul></article></div></section>

      <section id="sectors" className={styles.sectors}><div className={styles.journeyHeading}><span className={styles.kicker}>{t("مصممة لكل نشاط تجاري", "MADE FOR EVERY KIND OF BUSINESS")}</span><h2>{t("تجربة ولاء تحمل طابعك", "A loyalty experience with your character")}</h2><p>{t("قهوة مختصة أو مطعم أو صالون؛ خصص برنامجًا يناسب زيارات عملائك.", "From cafés and restaurants to salons and shops, shape a program around your customers.")}</p></div><div className={styles.sectorPills}>{sectors.map(({ icon, label }) => <span key={label}><UiIcon name={icon} size={18}/>{label}</span>)}</div></section>

      <section className={styles.customerBand} aria-labelledby="customer-title"><div className={styles.customerIcon}><Symbol name="scan"/></div><div><h2 id="customer-title">{t("بطاقتك معك، في كل زيارة.", "Your next reward is closer than you think.")}</h2><p>{t("افتح بطاقة مطعمك، تابع رصيدك، واعرض QR للموظف. كل ما تحتاجه، على هاتفك.", "Find your restaurant’s card, check your progress, and show your QR. Everything you need, right on your phone.")}</p></div><Link href={`/customer?lang=${lang}`} className={styles.outlineButton}>{t("افتح بطاقة ولائك", "Find your loyalty card")}<Symbol name="arrow" className={styles.arrow}/></Link></section>

      <section id="faq" className={styles.faq} aria-labelledby="faq-title"><div><h2 id="faq-title">{t("سؤالك، له جواب.", "Good questions.")}<br/>{t("وبداية أسهل.", "Simple answers.")}</h2></div><div className={styles.faqList}>{questions.map(([question,answer])=><details key={question}><summary>{question}<Symbol name="plus"/></summary><p>{answer}</p></details>)}</div></section>

    </main>

    <footer className={styles.footer}>
      <svg className={styles.footerWave} viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 54C145 86 240 84 382 52S625 13 770 42s247 57 388 38 192-45 282-22V100H0Z" fill="currentColor"/></svg>
      <div className={styles.footerInner}>
        <section className={styles.finalCta} aria-labelledby="footer-cta-title"><div><span className={styles.kicker}>{t("ليورا. كل عودة، علاقة أقرب.", "LYORA. A LITTLE CLOSER, EVERY VISIT.")}</span><h2 id="footer-cta-title">{t("امنحهم سبباً للعودة.", "Give them a reason to come back.")}</h2><p>{t("وابنِ مع عملائك علاقة تستحق الاستمرار.", "Build the kind of connection that keeps growing.")}</p></div><Link href={register} className={styles.yellowButton}>{t("ابدأ مع ليورا", "Get started with Lyora")}<Symbol name="arrow" className={styles.arrow}/></Link></section>
        <div className={styles.footerBrand}><Link className={styles.brand} href={`/?lang=${lang}`} aria-label="Lyora"><Logo/></Link><p>{t("نقرّب المسافة بين مطعمك وعملائك، زيارة بعد زيارة.", "Bringing restaurants and customers closer, one visit at a time.")}</p><a className={styles.footerEmail} href="mailto:hello@lyora.com">hello@lyora.com</a></div>
        <nav className={styles.footerColumn} aria-label={t("المنتج", "Product")}><h2>{t("المنتج", "PRODUCT")}</h2><a href="#experience">{t("المميزات", "Why Lyora")}</a><a href="#how-it-works">{t("كيف تعمل", "How it works")}</a><a href="#pricing">{t("الأسعار", "Pricing")}</a></nav>
        <nav className={styles.footerColumn} aria-label={t("للعملاء", "For customers")}><h2>{t("للعملاء", "CUSTOMERS")}</h2><Link href={`/customer?lang=${lang}`}>{t("بطاقة العميل", "Customer cards")}</Link><a href="#faq">{t("الأسئلة الشائعة", "FAQs")}</a><a href="#sectors">{t("الأنشطة التجارية", "Business types")}</a></nav>
        <nav className={styles.footerColumn} aria-label={t("الحساب", "Account")}><h2>{t("الحساب", "ACCOUNT")}</h2><Link href={register}>{t("ابدأ مع ليورا", "Get started")}</Link><Link href={login}>{t("تسجيل الدخول", "Log in")}</Link><Link href="/restaurants">{t("استكشف المطاعم", "Explore restaurants")}</Link></nav>
        <div className={styles.footerBottom}><span>© {new Date().getFullYear()} Lyora</span><span>{t("جميع الحقوق محفوظة", "All rights reserved")}</span></div>
      </div>
    </footer>
  </div>;
}
