export interface Rating { grade: string; title: string; cls: string }

/** Normalised performance in [0,1] → grade. Each mode supplies its own normalisation. */
export function rate(norm: number): Rating {
  const p = Math.round(norm * 1000) / 10; // percent with 0.1 precision
  if (p >= 100) return { grade: "S+", title: "ATLAS GOD", cls: "g-splus" };
  if (p >= 95) return { grade: "S", title: "WORLD MASTER", cls: "g-s" };
  if (p >= 85) return { grade: "A", title: "CARTOGRAPHER", cls: "g-a" };
  if (p >= 70) return { grade: "B", title: "EXPLORER", cls: "g-b" };
  if (p >= 50) return { grade: "C", title: "NAVIGATOR", cls: "g-c" };
  if (p >= 30) return { grade: "D", title: "RECRUIT", cls: "g-d" };
  return { grade: "F", title: "LOST SIGNAL", cls: "g-f" };
}

export const COMBO_TIERS: [number, string, string][] = [
  [100, "BEYOND HUMAN", "c-100"], [50, "GEO OVERLORD", "c-50"], [20, "UNSTOPPABLE", "c-20"],
  [10, "DOMINATING", "c-10"], [5, "ON FIRE", "c-5"], [3, "COMBO", "c-3"],
];
export function comboTier(n: number) {
  return COMBO_TIERS.find(([k]) => n >= k) || null;
}
/** Exact thresholds trigger the banner, so each tier fires once per run. */
export function comboTriggered(prev: number, next: number) {
  return COMBO_TIERS.find(([k]) => prev < k && next >= k) || null;
}
