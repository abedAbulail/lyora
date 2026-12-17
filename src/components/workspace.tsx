import Link from "next/link";
import { Brand } from "./brand";
import { SignOut } from "./sign-out";

export function Workspace({ user, title, description, active = "dashboard", children }: {
  user: { name: string; email: string; platformRole: string }; title: string; description?: string;
  active?: "platform" | "dashboard" | "restaurants" | "onboarding"; children: React.ReactNode;
}) {
  const links = [
    ...(user.platformRole === "platform_admin" ? [{ key: "platform", href: "/admin", label: "إدارة المنصة", icon: "◈" }] : []),
    { key: "dashboard", href: "/dashboard", label: "حسابي ومطاعمي", icon: "▦" },
    { key: "restaurants", href: "/restaurants", label: "استكشف المطاعم", icon: "⌕" },
    { key: "onboarding", href: "/onboarding", label: "إنشاء مطعم", icon: "+" },
  ];
  return <div className="app-frame">
    <aside className="app-side"><Brand /><p className="nav-caption">مساحة العمل</p><nav aria-label="التنقل الرئيسي">{links.map((link) => <Link className={active === link.key ? "nav-item selected" : "nav-item"} href={link.href} key={link.key}><span aria-hidden="true">{link.icon}</span>{link.label}</Link>)}</nav><div className="side-bottom"><span className="avatar">{Array.from(user.name)[0]}</span><div><strong>{user.name}</strong><small>{user.platformRole === "platform_admin" ? "مدير المنصة" : "حساب Lyora"}</small></div></div></aside>
    <div className="app-main"><header className="workspace-header"><span>Lyora / مساحة العمل</span><SignOut /></header><main className="workspace-content"><div className="page-heading"><div><p className="eyebrow">كل زيارة، علاقة أقرب</p><h1>{title}</h1>{description && <p>{description}</p>}</div><span className="live-label"><i /> متصل</span></div>{children}</main><footer className="workspace-footer">Lyora · منصة الولاء الرقمي</footer></div>
  </div>;
}

export function StatCard({ title, value, note, symbol }: { title: string; value: React.ReactNode; note?: string; symbol: string }) {
  return <article className="stat-card"><div><span>{title}</span><i aria-hidden="true">{symbol}</i></div><strong>{value}</strong>{note && <small>{note}</small>}</article>;
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "green" | "amber" | "red" | "neutral" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
