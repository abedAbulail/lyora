import type { RestaurantField } from "./restaurant-controls";
import { text, type Language } from "@/lib/restaurant-i18n";
import { restaurantTheme } from "@/lib/restaurant-theme";
export function restaurantSettingsFields(
  lang: Language,
  store: Record<string, unknown> = {},
): RestaurantField[] {
  const get = (key: string, fallback: string | number) =>
    String(store[key] ?? fallback);
  return [
    { name: "name", label: "restaurantName", value: get("name", "") },
    { name: "phone", label: "phone", value: get("phone", "") },
    { name: "address", label: "address", value: get("address", "") },
    { name: "logo", label: "logo", type: "image", value: get("logo_data", "") },
    {
      name: "primaryColor",
      label: "primaryColor",
      type: "color",
      value: get("primary_color", "#4a0086"),
    },
    {
      name: "secondaryColor",
      label: "secondaryColor",
      type: "color",
      value: get("secondary_color", "#efdeff"),
    },
    {
      name: "textColor",
      label: "textColor",
      type: "color",
      value: String((restaurantTheme(store) as Record<string, unknown>)["--brand-deep"]),
    },
    {
      name: "kind",
      label: "kind",
      value: get("loyalty_kind", "points"),
      options: [
        { value: "points", label: text(lang, "points") },
        { value: "stamps", label: text(lang, "stamps") },
      ],
    },
    {
      name: "earningMode",
      label: "earningMode",
      value: get("earning_mode", "purchase"),
      options: [
        { value: "purchase", label: text(lang, "purchase") },
        { value: "visit", label: text(lang, "visit") },
      ],
    },
    {
      name: "earnUnits",
      label: "earnUnits",
      type: "number",
      value: get("earn_units", 1),
      min: 1,
      max: 1000000,
    },
    {
      name: "spendAmount",
      label: "spendAmount",
      type: "number",
      value: get("spend_amount", 1),
      min: 0.01,
      max: 1000000,
      step: "0.01",
    },
    {
      name: "timezone",
      label: "timezone",
      value: get("timezone", "Africa/Cairo"),
      options: [
        "Africa/Cairo",
        "Asia/Riyadh",
        "Asia/Dubai",
        "UTC",
        "Europe/London",
        "America/New_York",
      ].map((value) => ({ value, label: value })),
    },
  ];
}
