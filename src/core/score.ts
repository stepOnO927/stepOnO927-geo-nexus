// All scores are computed in integer TENTHS to avoid floating-point drift,
// then displayed with exactly one decimal place.

/** Precision Strike curve (km → points). Piecewise linear through the spec anchors. */
export const PRECISION_CURVE: [number, number][] = [
  [0, 1000], [250, 750], [500, 500], [1000, 250], [2500, 100], [5000, 60], [10000, 35], [20040, 20],
];
/** Every answer scores: beyond the last anchor (≈ the antipode) the score stays at this floor. */
export const SCORE_FLOOR = 20;
// Near anchors (unchanged): 50 km → 950, 100 → 900, 250 → 750, 500 → 500, 1000 → 250.
// Long tail so even the far side of the planet scores: 2500 → 100, 5000 → 60, 10000 → 35, ≥20040 → 20.
// Slope stays ≥ 0.1 point/km up to 2500 km, so two whole-km distances there always differ.

/** Round a distance to 0.1 km (as integer tenths). The score uses this rounded value. */
export const kmToTenths = (km: number) => Math.round(km * 10);

/** Integer division of num/den rounded half-up (den > 0). */
function divRound(num: number, den: number) {
  return Math.floor((2 * num + den) / (2 * den));
}

/** Score in tenths of a point for a distance given in tenths of a km. */
export function precisionScoreTenths(dTenths: number, inside = false): number {
  if (inside || dTenths <= 0) return 10000;
  const c = PRECISION_CURVE;
  if (dTenths >= c[c.length - 1][0] * 10) return c[c.length - 1][1] * 10;
  for (let i = 0; i < c.length - 1; i++) {
    const [d0, s0] = c[i], [d1, s1] = c[i + 1];
    if (dTenths <= d1 * 10) {
      // s = s0 + (s1 - s0) * (d - d0) / (d1 - d0), in tenths:
      // s10 = [s0*10*(d1-d0) + (s1-s0)*(d10 - d0*10)] / (d1-d0)
      const num = s0 * 10 * (d1 - d0) + (s1 - s0) * (dTenths - d0 * 10);
      return divRound(num, d1 - d0);
    }
  }
  return 0;
}

export function precisionScore(km: number, inside = false) {
  const t = kmToTenths(km);
  return { distTenths: inside ? 0 : t, scoreTenths: precisionScoreTenths(t, inside) };
}

/** Human-readable breakdown of how a precision score was computed. */
export function precisionExplain(distTenths: number, inside: boolean): string {
  if (inside) return "inside → 1000.0";
  const d = distTenths / 10, c = PRECISION_CURVE;
  const last = c[c.length - 1]; if (d >= last[0]) return `${d.toFixed(1)} km ≥ ${last[0]} km → ${last[1].toFixed(1)}`;
  for (let i = 0; i < c.length - 1; i++) {
    const [d0, s0] = c[i], [d1, s1] = c[i + 1];
    if (d <= d1) {
      return `${s0} − ${s0 - s1}×(${d.toFixed(1)} − ${d0})/${d1 - d0} = ${(precisionScoreTenths(distTenths) / 10).toFixed(1)}`;
    }
  }
  return "";
}

export const fmt1 = (tenths: number) => (tenths / 10).toFixed(1);

/** Timed answer: 500 for correct + up to 500 speed bonus decaying linearly over `windowMs`. In tenths. */
export function speedScoreTenths(correct: boolean, ms: number, windowMs = 10000): number {
  if (!correct) return 0;
  // A valid answer retains its base points when there is no usable timer.
  if (!Number.isFinite(ms) || ms < 0 || !Number.isFinite(windowMs) || windowMs <= 0 || ms >= windowMs) return 5000;
  const remaining = windowMs - ms;
  const bonus = divRound(5000 * remaining, windowMs);
  // For extreme finite windows, divide first if the intermediate products overflow.
  return 5000 + (Number.isFinite(bonus) ? bonus : Math.round(5000 * (remaining / windowMs)));
}

/** Unknown Nation stage base points (clue 1..5). */
export const UNKNOWN_STAGE_POINTS = [1000, 800, 600, 400, 200];
export const UNKNOWN_WRONG_PENALTY = 100;
export function unknownScore(stage: number, wrong: number) {
  if (!Number.isInteger(stage) || stage < 0 || stage >= UNKNOWN_STAGE_POINTS.length || !Number.isFinite(wrong)) return 0;
  wrong = Math.max(0, Math.trunc(wrong));
  return Math.max(0, UNKNOWN_STAGE_POINTS[stage] - UNKNOWN_WRONG_PENALTY * wrong);
}

/** Border Chains: 1000 for a shortest route; −150 per extra hop, −50 per wrong entry, −2/s after 30 s. Floor 0. */
export function chainScore(hops: number, shortest: number, wrong: number, seconds: number) {
  const s = 1000 - 150 * Math.max(0, hops - shortest) - 50 * wrong - 2 * Math.max(0, Math.floor(seconds) - 30);
  return Math.max(0, s);
}

/** Capital Strike curve (km from the capital point → points). Capitals are points, not areas,
 *  so anything within CAPITAL_HIT_KM (a metro-area radius) counts as a direct hit = 1000. */
export const CAPITAL_HIT_KM = 10;
export const CAPITAL_CURVE: [number, number][] = [
  [10, 1000], [50, 900], [100, 800], [250, 600], [500, 400], [1000, 200], [2000, 100], [5000, 60], [10000, 35], [20040, 20],
];
// Slope stays ≥ 0.1 point/km up to 2000 km (e.g. 956 vs 955 km differ by 0.4); beyond that a long tail
// keeps every answer above zero (≥ 20 points even at the antipode).

/** Score in tenths for a distance (in tenths of a km) to the capital. */
export function capitalScoreTenths(dTenths: number): number {
  const c = CAPITAL_CURVE;
  if (dTenths <= c[0][0] * 10) return 10000;
  if (dTenths >= c[c.length - 1][0] * 10) return c[c.length - 1][1] * 10;
  for (let i = 0; i < c.length - 1; i++) {
    const [d0, s0] = c[i], [d1, s1] = c[i + 1];
    if (dTenths <= d1 * 10) return divRound(s0 * 10 * (d1 - d0) + (s1 - s0) * (dTenths - d0 * 10), d1 - d0);
  }
  return 0;
}
export function capitalScore(km: number) {
  const t = kmToTenths(km);
  return { distTenths: t, scoreTenths: capitalScoreTenths(t) };
}
export function capitalExplain(distTenths: number): string {
  const d = distTenths / 10, c = CAPITAL_CURVE;
  if (d <= c[0][0]) return `${d.toFixed(1)} km ≤ ${c[0][0]} km → 1000.0`;
  if (d >= c[c.length - 1][0]) return `${d.toFixed(1)} km ≥ ${c[c.length - 1][0]} km → ${c[c.length - 1][1].toFixed(1)}`;
  for (let i = 0; i < c.length - 1; i++) {
    const [d0, s0] = c[i], [d1, s1] = c[i + 1];
    if (d <= d1) return `${s0} − ${s0 - s1}×(${d.toFixed(1)} − ${d0})/${d1 - d0} = ${(capitalScoreTenths(distTenths) / 10).toFixed(1)}`;
  }
  return "";
}
