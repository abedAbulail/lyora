import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./theme.css";
import "./restaurant-theme.css";

const jakarta = localFont({ src: "../../public/fonts/PlusJakartaSans.ttf", variable: "--font-app-latin", weight: "200 800", display: "swap", adjustFontFallback: false });
const arabic = localFont({ src: "../../public/fonts/NotoSansArabic.ttf", variable: "--font-app-arabic", weight: "100 900", display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  title: "Lyora | منصة الولاء الرقمي",
  description: "منصة لإدارة برامج الولاء والمتاجر والعملاء.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" className={`${jakarta.variable} ${arabic.variable}`}><body>{children}</body></html>;
}
