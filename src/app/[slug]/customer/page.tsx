import { notFound } from "next/navigation";
import { getCustomerStore } from "@/server/customer-portal";
import { CustomerStorePage } from "@/components/customer-store-page";
import "../../restaurant/restaurant.css";
import "../../customer/customer.css";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { slug } = await params;
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  const store = await getCustomerStore({ slug });
  if (!store) notFound();
  return <CustomerStorePage store={store} lang={lang} />;
}
