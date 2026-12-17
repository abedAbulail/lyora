import { redirect } from "next/navigation";
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  redirect(`/restaurant/register?lang=${lang}`);
}
