import Link from "next/link";
import { requireUser } from "@/server/auth/session";
import { getRestaurantDirectory } from "@/server/restaurant-data";
import { Workspace, Badge } from "@/components/workspace";
import { BusinessButton } from "@/components/business-form";
import { UiIcon } from "@/components/ui-icon";

export default async function RestaurantsPage() {
  const user = await requireUser();
  const restaurants = await getRestaurantDirectory(user.id);
  return <Workspace user={user} active="restaurants" title="اكتشف مطعمك القادم" description="انضم لبرامج الولاء وتابع نقاطك أو أختامك من حسابك.">{restaurants.length ? <div className="restaurant-grid">{restaurants.map((store) => <article className="panel restaurant-tile" key={store.id}><div className="restaurant-cover"><span>{Array.from(store.name)[0]}</span><Badge tone={store.subscription_active ? "green" : "amber"}>{store.subscription_active ? "متاح للانضمام" : "قريبًا"}</Badge></div><h2>{store.name}</h2><p>{store.address || "أهلًا بك في برنامج الولاء الخاص بالمطعم."}</p><p className="kind-label"><UiIcon name={store.loyalty_kind === "points" ? "points" : "rewards"} size={16}/>{store.loyalty_kind === "points" ? "اكسب النقاط واستبدلها بمكافآت" : "اجمع الأختام واكمل مكافأتك"}</p>{store.subscription_active ? <BusinessButton payload={{ action: "join_restaurant", storeId: store.id }} label="انضم واعرض رصيدك" /> : <span className="form-note">برنامج الولاء بانتظار التفعيل.</span>}</article>)}</div> : <section className="panel empty-box"><span><UiIcon name="store" size={32}/></span><h3>المطاعم ستظهر هنا</h3><p>يمكنك إنشاء مطعمك ليكون أول المطاعم على المنصة.</p><Link className="button inline-button" href="/onboarding">إنشاء مطعم</Link></section>}</Workspace>;
}
