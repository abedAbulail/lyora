import { redirect } from "next/navigation";
export default async function StorePage({
  params,
}: {
  params: Promise<{ storeId: string }>;
}) {
  const { storeId } = await params;
  redirect("/restaurant/" + encodeURIComponent(storeId));
}
