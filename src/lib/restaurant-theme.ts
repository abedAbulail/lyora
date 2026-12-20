import type { CSSProperties } from "react";

export type RestaurantBranding = { primary_color?: unknown; secondary_color?: unknown; text_color?: unknown; name?: unknown; logo_data?: unknown };
const validColor = (value: unknown, fallback: string) => typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
function rgb(hex: string) { return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16)); }
function mix(a: string, b: string, weight: number) {
  const other = rgb(b);
  return "#" + rgb(a).map((value, i) => Math.round(value * (1 - weight) + other[i] * weight).toString(16).padStart(2, "0")).join("");
}
function luminance(color: string) {
  const channels = rgb(color).map(value => { const channel = value / 255; return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4; });
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
export function restaurantTheme(branding: RestaurantBranding = {}): CSSProperties {
  const primary = validColor(branding.primary_color, "#28004f");
  const secondary = validColor(branding.secondary_color, "#e9d5e8");
  const dark = luminance(secondary) < .179;
  const surface = mix(secondary, dark ? "#1c1233" : "#ede7f6", dark ? .1 : .78);
  const ink = validColor(branding.text_color, dark ? "#ede7f6" : "#1c1233");
  const onPrimary = contrast(primary, "#ede7f6") >= contrast(primary, "#1c1233") ? "#ede7f6" : "#1c1233";
  let link = primary;
  for (let step = 1; contrast(link, surface) < 4.5 && step <= 10; step++) link = mix(primary, ink, step / 10);
  if (typeof branding.text_color === "string" && /^#[\da-f]{6}$/i.test(branding.text_color)) link = branding.text_color;
  return {
    "--brand-royal": primary, "--brand-primary": primary, "--brand-light": secondary,
    "--brand-deep": ink, "--brand-on-primary": onPrimary, "--brand-link": link,
    "--brand-surface": surface, "--brand-tint": mix(surface, primary, .16),
    "--brand-muted": mix(surface, ink, .73), "--brand-line": mix(surface, ink, .22),
    "--brand-sidebar-shade": mix(primary, onPrimary === "#ede7f6" ? "#1c1233" : "#ede7f6", .16),
    "--brand-chart-2": mix(primary, surface, .32), "--brand-chart-3": mix(primary, surface, .58),
    "--brand-yellow": link, "--brand-shadow": `0 6px 24px ${mix(primary, "#1c1233", .4)}0a`,
    colorScheme: dark ? "dark" : "light",
  } as CSSProperties;
}
