export function units(value: string | number) { return BigInt(value).toLocaleString("ar"); }
export function dateLabel(value: Date | string | null) { return value ? new Date(value).toLocaleDateString("ar", { timeZone: "Africa/Cairo", year: "numeric", month: "short", day: "numeric" }) : "—"; }
export function unitLabel(kind: "points" | "stamps") { return kind === "points" ? "نقطة" : "ختم"; }
