import type { Metadata } from "next";
import localFont from "next/font/local";
import QRCode from "qrcode";
import { LandingPage } from "@/components/landing-page";

const jakarta = localFont({ src: "../../public/fonts/PlusJakartaSans.ttf", variable: "--font-landing-latin", weight: "200 800", display: "swap", adjustFontFallback: false });
const arabic = localFont({ src: "../../public/fonts/NotoSansArabic.ttf", variable: "--font-landing-arabic", weight: "100 900", display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  title: "Lyora | Building Connections. Creating Loyalty.",
  description: "تجربة ولاء تحمل هوية مطعمك. نقاط وأختام ومكافآت تجمع فريقك وعملاءك في مكان واحد.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const lang = (await searchParams).lang === "en" ? "en" : "ar";
  const directory = new URL("/customer", process.env.AUTH_URL ?? "http://localhost:3000");
  directory.searchParams.set("lang", lang);
  const qr = await QRCode.toDataURL(directory.href, { width: 128, margin: 1, color: { dark: "#28004f", light: "#ede7f6" } });
  return <div className={`${jakarta.variable} ${arabic.variable}`}><LandingPage key={lang} lang={lang} qr={qr}/></div>;
}
