const TZ = "Asia/Kolkata";
const at = (iso: string) => new Date(iso);
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...o });

export const rupees = (paise: number) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });

export const screeningNo = (n: number) => String(n).padStart(3, "0");

/** Saturday 23 January 2027 */
export const longDate = (iso: string) => f({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(at(iso)).replace(",", "");
/** Sat 23 Jan */
export const shortDate = (iso: string) => f({ weekday: "short", day: "numeric", month: "short" }).format(at(iso)).replace(",", "");
/** 7:30 pm */
export const clock = (iso: string) => f({ hour: "numeric", minute: "2-digit", hour12: true }).format(at(iso));
export const year = (iso: string) => f({ year: "numeric" }).format(at(iso));
export const stamp = (iso: string) => f({ day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(at(iso));
/** A date with no time attached, as in 14 November 2026 */
export const plainDate = (d: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(d + "T00:00:00Z"));

/** Black or white, whichever reads better on the colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) > (l + 0.05) / 0.0555 ? "#ffffff" : "#1b1a18";
}

/** Cuts text at a word for meta descriptions. */
export function excerpt(s: string | null | undefined, max = 155) {
  const t = (s ?? "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_]/g, "").replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, "") + "…";
}
