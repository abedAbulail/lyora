import { BrandImage } from "@/components/brand";
import Link from "next/link";
import { RestaurantLogin } from "@/components/restaurant-login";
import { text } from "@/lib/restaurant-i18n";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  return (
    <main
      className="rw-root rw-signin"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      <section className="rw-card rw-signin-card">
      <header className="rw-signin-heading">
        <div>
          <Link href="/" aria-label="Lyora"><BrandImage /></Link>
          <h1>{text(lang, "login")}</h1>
          <p>{text(lang, "workspace")}</p>
        </div>
        <Link href={"?lang=" + (lang === "ar" ? "en" : "ar")}>
          {lang === "ar" ? "English" : "العربية"}
        </Link>
      </header>
        <RestaurantLogin lang={lang} />
      </section>
    </main>
  );
}
