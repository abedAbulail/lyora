import Link from "next/link";
import { Workspace, StatCard, Badge } from "@/components/workspace";
import { ProfileForm } from "@/components/profile-form";
import { requireUser } from "@/server/auth/session";
import { withIdentityTransaction } from "@/server/db";
import { listAccessibleStores } from "@/modules/accounts/access";
import { UiIcon } from "@/components/ui-icon";

const roleNames = { owner: "صاحب المتجر", employee: "موظف", customer: "عميل" };

export default async function Dashboard() {
  const user = await requireUser();
  const stores = await withIdentityTransaction(user.id, listAccessibleStores);
  const owned = stores.filter((store) => store.role !== "customer");
  const memberships = stores.filter((store) => store.role === "customer");
  return <Workspace user={user} title={`أهلًا، ${user.name}`} description="ملفك الشخصي، ومطاعمك، وبرامج الولاء التي انضممت إليها.">
    <div className="stats-grid three-stats"><StatCard title="مطاعمي" value={owned.length.toLocaleString("ar")} symbol="store" /><StatCard title="برامج انضممت لها" value={memberships.length.toLocaleString("ar")} symbol="rewards" /><StatCard title="حالة الحساب" value="نشط" symbol="check" note={user.platformRole === "platform_admin" ? "مدير المنصة" : owned.length ? "صاحب مطعم" : "حساب Lyora"} /></div>
    <section className="panel"><div className="panel-heading"><div><h2>الملف الشخصي</h2><p>حدث اسمك، وسيظهر في مساحتك وبرامج الولاء.</p></div><Badge tone="green">الحساب نشط</Badge></div><ProfileForm name={user.name} email={user.email} /></section>
    <section className="panel"><div className="panel-heading"><div><h2>مطاعمي وبرامج الولاء</h2><p>لكل مطعم مساحته ورصيده المستقل.</p></div><Link className="button inline-button" href="/onboarding">+ إنشاء مطعم</Link></div>{stores.length ? <div className="store-list">{stores.map((store) => <article className="store-item" key={store.id}><Badge>{roleNames[store.role]}</Badge><h3>{store.name}</h3><Link href={store.role === "customer" ? `/cards/${store.id}` : `/stores/${store.id}`}>{store.role === "customer" ? "عرض رصيدي ومكافآتي" : "فتح لوحة المطعم"} ←</Link></article>)}</div> : <div className="empty-box"><span><UiIcon name="sparkle" size={32}/></span><h3>ابدأ أول علاقة ولاء</h3><p>استكشف المطاعم وانضم لبرنامجها، أو أنشئ مساحة لمطعمك.</p><Link href="/restaurants" className="button inline-button">استكشف المطاعم</Link></div>}</section>
  </Workspace>;
}
