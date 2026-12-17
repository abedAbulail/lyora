import { BrandImage } from "@/components/brand";
import Link from "next/link";
import { RestaurantRegistration } from "@/components/restaurant-registration";
import { text } from "@/lib/restaurant-i18n";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  return (
    <main
      className="rw-root rw-register"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      <header className="rw-heading">
        <div>
          <Link href="/" aria-label="Lyora"><BrandImage /></Link>
          <h1>{text(lang, "register")}</h1>
          <p>{text(lang, "registerHelp")}</p>
        </div>
        <Link href={"?lang=" + (lang === "ar" ? "en" : "ar")}>
          {lang === "ar" ? "English" : "العربية"}
        </Link>
      </header>
      <section className="rw-card">
        <RestaurantRegistration lang={lang} />
      </section>
    </main>
  );
}
