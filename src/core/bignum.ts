// Big-number helpers for unbounded commercial assets and economy display.
// Counts are BigInt (stored as decimal strings in saves); display supports K/M/B/T/Qa/Qi/…,
// 万/亿/万亿/亿亿 and scientific notation. Never prints Infinity or NaN.

export type Big = bigint;
export const big = (v: number | string | bigint | undefined | null): bigint => {
  if (typeof v === "bigint") return v;
  if (v === undefined || v === null || v === "") return 0n;
  if (typeof v === "number") { if (!Number.isFinite(v) || v <= 0) return 0n; return BigInt(Math.floor(v)); }
  const t = String(v).trim();
  if (/^-?\d+$/.test(t)) return BigInt(t);
  const n = Number(t); return Number.isFinite(n) && n > 0 ? BigInt(Math.floor(n)) : 0n;
};
export const bigStr = (b: bigint) => b.toString();
/** BigInt → Number without throwing; values beyond 1e308 saturate at Number.MAX_VALUE (never Infinity). */
export function toNum(b: bigint): number { const n = Number(b); return Number.isFinite(n) ? n : Number.MAX_VALUE; }
/** Safe finite number (NaN / Infinity → fallback). */
export const fin = (n: number, fallback = 0) => (Number.isFinite(n) ? n : n === Infinity ? Number.MAX_VALUE : fallback);

const EN = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
/** Digits of a non-negative BigInt / number as a decimal string. */
function digits(v: bigint | number): string {
  if (typeof v === "bigint") return (v < 0n ? -v : v).toString();
  const n = Math.abs(fin(v));
  if (n < 1e21) return Math.floor(n).toString();
  // large doubles: build the integer string from the exponent form
  const [m, e] = n.toExponential(15).split("e+"); const [a, b = ""] = m.split(".");
  return (a + b).padEnd(+e + 1, "0").slice(0, +e + 1);
}
export type NumStyle = "short" | "full" | "sci";
/** Format a count / amount. style "short" = K/M/B… (en) or 万/亿/万亿 (zh), "full" = grouped digits, "sci" = 1.23e45. */
export function fmtBig(v: bigint | number, lang: "zh" | "en" = "en", style: NumStyle = "short"): string {
  const neg = typeof v === "bigint" ? v < 0n : v < 0;
  if (typeof v === "number" && Math.abs(v) < 1000 && style !== "sci") { const r = Math.abs(v) < 10 && !Number.isInteger(v) ? (Math.round(v * 10) / 10).toString() : Math.round(v).toString(); return r; }
  const d = digits(v); const sign = neg ? "-" : "";
  if (style === "full") return sign + d.replace(/\B(?=(\d{3})+(?!\d))/g, lang === "zh" ? "," : ",");
  const len = d.length;
  if (style === "sci" || (lang === "en" ? len > 3 * EN.length : len > 21)) return sign + `${d[0]}.${d.slice(1, 3)}e${len - 1}`;
  if (len <= 3) return sign + d;
  if (lang === "zh") {
    const units: [number, string][] = [[16, "亿亿"], [12, "万亿"], [8, "亿"], [4, "万"]];
    for (const [p, u] of units) if (len > p) { const head = d.slice(0, len - p), tail = d.slice(len - p, len - p + 2); return sign + (head.length < 3 ? `${head}.${tail}`.replace(/\.?0+$/, "") : head) + u; }
  }
  const g = Math.floor((len - 1) / 3), head = d.slice(0, len - g * 3), tail = d.slice(len - g * 3, len - g * 3 + 2);
  return sign + (head.length < 3 ? `${head}.${tail}`.replace(/\.?0+$/, "") : head) + EN[g];
}
