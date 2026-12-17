import { notFound, redirect } from "next/navigation";
import { getCustomerStore } from "@/server/customer-portal";
import { customerPath } from "@/modules/customers/portal";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { storeId } = await params;
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  const store = await getCustomerStore({ storeId });
  if (!store) notFound();
  redirect(`${customerPath(store.slug)}?lang=${lang}`);
}
