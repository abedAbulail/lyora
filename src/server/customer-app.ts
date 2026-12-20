import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Metadata, MetadataRoute } from "next";
import type { CustomerStore } from "./customer-portal";
import { customerPath } from "@/modules/customers/portal";

export function customerAppIconUrl(store: CustomerStore, size: number) {
  const version = createHash("sha256").update(store.logo_data || store.name).digest("hex").slice(0, 12);
  return `${customerPath(store.slug)}/app-icon?size=${size}&v=${version}`;
}

export function customerAppMetadata(store: CustomerStore, lang: "ar" | "en"): Metadata {
  return {
    title: { absolute: store.name },
    applicationName: store.name,
    description: lang === "ar" ? `بطاقة الولاء الخاصة بك لدى ${store.name}` : `Your loyalty card at ${store.name}`,
    manifest: `${customerPath(store.slug)}/manifest.webmanifest?lang=${lang}`,
    appleWebApp: { capable: true, title: store.name, statusBarStyle: "default" },
    icons: {
      icon: { url: customerAppIconUrl(store, 192), type: "image/png", sizes: "192x192" },
      apple: { url: customerAppIconUrl(store, 180), type: "image/png", sizes: "180x180" },
    },
  };
}

export function customerAppManifest(store: CustomerStore, lang: "ar" | "en"): MetadataRoute.Manifest {
  const path = customerPath(store.slug);
  return {
    id: path, name: store.name, short_name: store.name,
    start_url: `${path}?lang=${lang}`, scope: path,
    display: "standalone", lang, dir: lang === "ar" ? "rtl" : "ltr",
    theme_color: store.primary_color || "#28004f",
    background_color: store.secondary_color || "#e9d5e8",
    icons: [192, 512].map(size => ({ src: customerAppIconUrl(store, size), sizes: `${size}x${size}`, type: "image/png", purpose: "any" })),
  };
}

export async function customerAppIcon(store: CustomerStore, size: number) {
  const logo = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(store.logo_data || "");
  if (logo) {
    return sharp(Buffer.from(logo[1], "base64"), { limitInputPixels: 16_000_000 })
      .rotate().resize(size, size, { fit: "contain", background: "#ede7f6" }).flatten({ background: "#ede7f6" }).png().toBuffer();
  }
  const initial = [...store.name.trim()][0] || "";
  const escaped = initial.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#ede7f6"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="${size / 2}" fill="#1c1233">${escaped}</text></svg>`)).png().toBuffer();
}
