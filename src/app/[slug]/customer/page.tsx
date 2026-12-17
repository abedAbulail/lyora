import { notFound } from "next/navigation";
import { getCustomerStore } from "@/server/customer-portal";
import { CustomerStorePage } from "@/components/customer-store-page";
import { customerAppMetadata } from "@/server/customer-app";
import "../../restaurant/restaurant.css";
import "../../customer/customer.css";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }) {
  const store = await getCustomerStore({ slug: (await params).slug });
  if (!store) notFound();
  return customerAppMetadata(store, (await searchParams).lang === "en" ? "en" : "ar");
}

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { slug } = await params;
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  const store = await getCustomerStore({ slug });
  if (!store) notFound();
  return <CustomerStorePage store={store} lang={lang} />;
}
