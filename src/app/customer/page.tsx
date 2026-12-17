import Link from "next/link";
import { CustomerFrame } from "@/components/customer-portal";
import { getCustomerStores } from "@/server/customer-portal";
import { customerPath } from "@/modules/customers/portal";
import "../restaurant/restaurant.css";
import "./customer.css";
export const dynamic = "force-dynamic";
export default async function Customers({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  const stores = await getCustomerStores();
  return <CustomerFrame lang={lang}><h1>{lang==="en" ? "Your loyalty starts here." : "ولاؤك يبدأ من هنا."}</h1><p>{lang==="en" ? "Choose your store to open your digital loyalty card." : "اختر متجرك لفتح بطاقة ولائك الرقمية."}</p><div className="cp-directory">{stores.map(s=><Link href={`${customerPath(s.slug)}?lang=${lang}`} key={s.id}><strong>{s.name}</strong><span aria-hidden="true">←</span></Link>)}</div>{!stores.length && <p>{lang==="en" ? "No active loyalty programs available yet." : "لا توجد برامج ولاء متاحة حالياً."}</p>}</CustomerFrame>;
}
