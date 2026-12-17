import Link from "next/link";
import { requireUser } from "@/server/auth/session";
import { RestaurantRegistration } from "@/components/restaurant-registration";
import { text } from "@/lib/restaurant-i18n";
import "../restaurant/restaurant.css";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  await requireUser();
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  return (
    <main
      className="rw-root rw-register"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      <header className="rw-heading">
        <div>
          <Link href="/dashboard">Lyora</Link>
          <h1>{text(lang, "register")}</h1>
        </div>
        <Link href={"?lang=" + (lang === "ar" ? "en" : "ar")}>
          {lang === "ar" ? "English" : "العربية"}
        </Link>
      </header>
      <section className="rw-card">
        <RestaurantRegistration lang={lang} authenticated />
      </section>
    </main>
  );
}
