import { notFound, redirect } from "next/navigation";
import { getCustomerStore } from "@/server/customer-portal";
import { customerPath } from "@/modules/customers/portal";

export const dynamic = "force-dynamic";
export default async function CustomerLoginPage({ searchParams }: { searchParams: Promise<{ lang?: string; storeId?: string }> }) {
  const query = await searchParams;
  const lang = query.lang === "en" ? "en" : "ar";
  if (!query.storeId) redirect(`/customer?lang=${lang}`);
  const store = await getCustomerStore({ storeId: query.storeId });
  if (!store) notFound();
  redirect(`${customerPath(store.slug)}?lang=${lang}`);
}
