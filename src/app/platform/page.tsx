import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { getPlatformData } from "@/server/restaurant-data";
import { testSubscriptionsEnabled } from "@/server/business";
import { Workspace, StatCard, Badge } from "@/components/workspace";
import { BusinessButton, BusinessForm } from "@/components/business-form";
import { restaurantFields } from "@/components/restaurant-fields";
import { dateLabel, units } from "@/lib/format";
import { UiIcon } from "@/components/ui-icon";

export default async function PlatformPage() {
  const user = await requireUser();
  if (user.platformRole !== "platform_admin") notFound();
  const data = await getPlatformData(user.id);
  const testMode = testSubscriptionsEnabled();
  return <Workspace user={user} active="platform" title="نظرة على المنصة" description="كل المطاعم والحسابات والاشتراكات، من مكان واحد.">
    <div className="stats-grid"><StatCard title="المطاعم" value={units(data.counts.stores)} symbol="store" note="جميع المطاعم المسجلة" /><StatCard title="المستخدمون" value={units(data.counts.users)} symbol="users" note="حسابات فعلية على المنصة" /><StatCard title="اشتراكات فعالة" value={units(data.counts.active)} symbol="subscription" note="مطاعم فعالة باشتراك سارٍ" /><StatCard title="عملاء المطاعم" value={units(data.counts.customers)} symbol="points" note={`${units(data.counts.entries)} عملية ولاء مسجلة`} /></div>
    <section className="panel"><div className="panel-heading"><div><h2>المطاعم والاشتراكات</h2><p>فعّل الاشتراك الاختباري أو تحكم بحالة أي مطعم.</p></div><Badge tone="amber">اشتراكات اختبارية</Badge></div>
      {data.restaurants.length ? <div className="table-wrap"><table><thead><tr><th>المطعم</th><th>صاحب الحساب</th><th>برنامج الولاء</th><th>الحالة</th><th>الاشتراك</th><th>الإجراءات</th></tr></thead><tbody>{data.restaurants.map((store) => <tr key={store.id}><td><strong>{store.name}</strong><small>{units(store.customer_count)} عميل</small></td><td dir="ltr">{store.owner_email || "—"}</td><td>{store.loyalty_kind === "points" ? "نقاط" : "أختام"}</td><td><Badge tone={store.status === "active" ? "green" : "red"}>{store.status === "active" ? "فعّال" : "موقوف"}</Badge></td><td><Badge tone={store.subscription_active ? "green" : "amber"}>{store.subscription_active ? "اشتراك سارٍ" : "بانتظار التفعيل"}</Badge><small>{store.expires_at ? `حتى ${dateLabel(store.expires_at)}` : "لم يُفعّل بعد"}</small></td><td><div className="row-actions">{!store.subscription_active && store.status === "active" && testMode && <BusinessButton payload={{ action: "activate_subscription", storeId: store.id }} label="تفعيل تجريبي" />}<BusinessButton payload={{ action: "set_status", storeId: store.id, status: store.status === "active" ? "suspended" : "active" }} label={store.status === "active" ? "إيقاف" : "إعادة تشغيل"} secondary /></div></td></tr>)}</tbody></table></div> : <div className="empty-box"><span><UiIcon name="store" size={32}/></span><h3>أول مطعم يبدأ من هنا</h3><p>أنشئ حساب صاحب مطعم من النموذج أدناه، وسيظهر هنا فورًا.</p></div>}
    </section>
    <div className="dashboard-columns"><section className="panel"><div className="panel-heading"><div><h2>إنشاء حساب مطعم</h2><p>حساب صاحب المطعم وبيانات المطعم في خطوة واحدة.</p></div></div><BusinessForm action="admin_create_restaurant" fields={[{ name: "ownerName", label: "اسم صاحب المطعم" }, { name: "email", label: "بريد صاحب المطعم", type: "email" }, { name: "password", label: "كلمة مرور الحساب الجديد (12 حرفًا على الأقل)", type: "password" }, ...restaurantFields]} label="إنشاء الحساب والمطعم" resetOnSuccess><p className="form-note">إذا كان البريد لحساب مؤكد موجود، يُربط المطعم به وتبقى كلمة مروره كما هي.</p></BusinessForm></section>
    <section className="panel"><div className="panel-heading"><div><h2>حسابات المستخدمين</h2><p>أحدث الحسابات المسجلة والتحكم بوصولها.</p></div></div><div className="people-list">{data.users.map((member) => <article key={member.id}><span className="avatar small-avatar">{Array.from(member.name)[0]}</span><div><strong>{member.name}</strong><small dir="ltr">{member.email}</small><small>{member.role === "platform_admin" ? "مدير المنصة" : data.restaurants.some((store) => store.owner_email === member.email) ? "صاحب مطعم" : "مستخدم عادي"}</small></div><div className="person-actions"><Badge tone={member.disabled ? "red" : "green"}>{member.disabled ? "معطل" : "نشط"}</Badge>{member.role !== "platform_admin" && <BusinessButton payload={{ action: "set_user_state", userId: member.id, disabled: !member.disabled }} label={member.disabled ? "إعادة تفعيل" : "تعطيل الحساب"} secondary />}</div></article>)}</div></section></div>
  </Workspace>;
}
