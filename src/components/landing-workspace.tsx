"use client";

import { useState } from "react";
import { UiIcon } from "@/components/ui-icon";
import styles from "@/app/landing.module.css";

export function LandingWorkspace({ lang }: { lang: "ar" | "en" }) {
  const [selected, setSelected] = useState(0);
  const ar = lang === "ar";
  const t = (arabic: string, english: string) => ar ? arabic : english;
  const sections = [
    { label: t("المكافآت", "Rewards"), title: t("مكافآت بطعم مطعمك.", "Rewards with your signature."), copy: t("من قهوة على حسابك إلى وجبة مفضلة. أنشئ مكافآتك وحدّد رصيد استبدالها، ليعرف العميل دائماً ما ينتظره.", "From a coffee on the house to a favorite meal. Create rewards and set their redemption cost, so customers know what to look forward to."), notes: [t("نقاط أو أختام حسب برنامجك", "Points or stamps to suit your program"), t("تكلفة استبدال واضحة لكل مكافأة", "A clear redemption cost for every reward"), t("بطاقة تحمل اسم مطعمك وهويته", "A card with your restaurant’s identity")] },
    { label: t("الفريق", "Team"), title: t("كل موظف يعرف دوره.", "Everyone knows their role."), copy: t("اجمع فريقك في مساحة واحدة، مع صلاحيات تناسب كل دور. الموظف يهتم بالعميل، وأنت تتابع الصورة الكاملة.", "Bring your team into one workspace, with permissions for each role. Your staff look after customers while you keep the full picture in view."), notes: [t("إدارة حسابات الموظفين", "Manage employee accounts"), t("صلاحيات لكل دور", "Permissions for each role"), t("سجل لعمليات الولاء", "A record of loyalty activity")] },
    { label: t("المتابعة", "Activity"), title: t("كل زيارة تحكي أكثر.", "Every visit tells you more."), copy: t("تابع إضافة الرصيد واستبدال المكافآت، وارجع إلى سجل العمليات عندما تحتاج إلى تفاصيل الزيارة.", "Follow loyalty credit and reward redemptions, and return to the activity history whenever you need the details of a visit."), notes: [t("أرصدة العملاء في مكان واحد", "Customer balances in one place"), t("متابعة المكافآت المستبدلة", "Keep track of redeemed rewards"), t("تفاصيل واضحة لكل عملية", "Clear details for each transaction")] },
  ];
  const current = sections[selected];
  return <section className={styles.workspaceSection} aria-labelledby="workspace-title">
    <div className={styles.journeyHeading}><h2 id="workspace-title">{t("مطعمك. فريقك. لوحة واحدة.", "Your restaurant. Your team. One workspace.")}</h2><p>{t("تعرّف على التفاصيل التي تجعل إدارة الولاء أسهل.", "Explore the little details that make loyalty easier to manage.")}</p></div>
    <div className={styles.workspaceLayout}>
      <div className={styles.workspaceCopy}>
        <div className={styles.workspaceTabs} role="group" aria-label={t("استكشف مزايا ليورا", "Explore Lyora features")}>{sections.map((section, i) => <button key={section.label} type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}>{section.label}<span aria-hidden="true">↗</span></button>)}</div>
        <h3>{current.title}</h3><p>{current.copy}</p><ul>{current.notes.map(note => <li key={note}><span aria-hidden="true">✓</span>{note}</li>)}</ul>
      </div>
      <div className={styles.workspaceWindow}>
        <div className={styles.windowBar}><span className={styles.windowDots} aria-hidden="true"><i/><i/><i/></span><span dir="ltr">lyora / {selected === 0 ? "rewards" : selected === 1 ? "team" : "activity"}</span><span>{t("معاينة توضيحية", "ILLUSTRATIVE PREVIEW")}</span></div>
        <div className={styles.windowContent} key={selected}>
          <div className={styles.windowHeading}><div><span>{t("مساحة مطعمك", "YOUR RESTAURANT")}</span><h3>{current.label}</h3></div><span className={styles.previewBadge}>{t("معاينة", "PREVIEW")}</span></div>
          {selected === 0 ? <div className={styles.rewardExamples}>
            {[{ name: t("قهوة على حسابنا", "Coffee on the house"), cost: 100, kind: "coffee" }, { name: t("حلوى تستحق العودة", "Something sweet"), cost: 150, kind: "cake" }].map(reward => <div key={reward.kind} className={styles.rewardExample}><div className={styles.rewardArt}><svg width="65" height="65" viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{reward.kind === "coffee" ? <><path d="M18 30h36v22a15 15 0 0 1-15 15h-6a15 15 0 0 1-15-15V30ZM54 33h5a9 9 0 1 1 0 18h-5M28 15v7M40 11v11M12 69h50"/></> : <><path d="m17 38 43-18 4 41H17V38ZM17 47h46M17 61h47M23 69h35"/><path d="M17 38h46M49 14v8"/><circle cx="49" cy="10" r="4"/></>}</svg></div><h4>{reward.name}</h4><span>{reward.cost} {t("نقطة", "points")}</span></div>)}
          </div> : selected === 1 ? <div className={styles.teamExamples}>
            {[t("مدير المطعم", "Restaurant manager"), t("موظف الكاشير", "Cashier")].map((role, i) => <div key={role}><span className={styles.exampleAvatar} aria-hidden="true">{i === 0 ? "M" : "C"}</span><div><strong>{role}</strong><small>{i === 0 ? t("إدارة الفريق والبرنامج", "Team and program management") : t("إضافة الرصيد واستبدال المكافآت", "Loyalty credit and redemptions")}</small></div><span className={styles.exampleStatus}>{t("نشط", "Active")}</span></div>)}
            <p className={styles.exampleFootnote}>{t("فريق واحد. صلاحيات واضحة.", "One team. Clear permissions.")}</p>
          </div> : <div className={styles.activityExamples}>
            {[{ title: t("إضافة نقاط", "Points added"), detail: t("زيارة العميل", "Customer visit"), value: "+25" }, { title: t("استبدال مكافأة", "Reward redeemed"), detail: t("قهوة على حسابنا", "Coffee on the house"), value: "−100" }, { title: t("إضافة نقاط", "Points added"), detail: t("زيارة العميل", "Customer visit"), value: "+50" }].map((event, i) => <div key={i}><span className={styles.activityDot}/><div><strong>{event.title}</strong><small>{event.detail}</small></div><b dir="ltr">{event.value}</b></div>)}
          </div>}
          <div className={styles.windowFooter}><span aria-hidden="true"><UiIcon name="sparkle" size={15}/></span>{t("كل التفاصيل، أقرب إليك.", "All the details, a little closer.")}</div>
        </div>
      </div>
    </div>
  </section>;
}
