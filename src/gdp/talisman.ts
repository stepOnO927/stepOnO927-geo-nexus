// 鬼画符 / Ghost Talisman — draw a border, get the country/city whose outline matches best.
// Pure functions (unit-tested). Size never matters (everything is normalised to its bounding
// box) and proportions matter only a little (small aspect term), as requested.
import type { Rarity } from "./config";

export type Pt = [number, number];
export const GRID = 40;

/** Parse an "M x,y L x,y … Z" body path (0..100 box) into polygons. */
export function parseBody(d: string): Pt[][] {
  const polys: Pt[][] = []; let cur: Pt[] = [];
  for (const m of d.matchAll(/([MLZ])\s*([-\d.]+)?,?([-\d.]+)?/gi)) {
    const c = m[1].toUpperCase();
    if (c === "M") { if (cur.length > 2) polys.push(cur); cur = [[+m[2], +m[3]]]; }
    else if (c === "L") cur.push([+m[2], +m[3]]);
    else if (c === "Z") { if (cur.length > 2) polys.push(cur); cur = []; }
  }
  if (cur.length > 2) polys.push(cur);
  return polys;
}

function bbox(polys: Pt[][]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polys) for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, w: Math.max(1e-6, x1 - x0), h: Math.max(1e-6, y1 - y0) };
}

/** Fill each polygon (even-odd per polygon, union across polygons) into a GRID×GRID mask,
 *  stretched to the bounding box so that size and proportion are removed. */
export function rasterize(polys: Pt[][], n = GRID): Uint8Array {
  const b = bbox(polys), m = new Uint8Array(n * n);
  const P = polys.map(p => p.map(([x, y]) => [((x - b.x0) / b.w) * n, ((y - b.y0) / b.h) * n] as Pt));
  for (const poly of P) {
    for (let r = 0; r < n; r++) {
      const yc = r + 0.5, xs: number[] = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > yc) !== (yj > yc)) xs.push(xi + ((yc - yi) / (yj - yi)) * (xj - xi));
      }
      xs.sort((a, b2) => a - b2);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(xs[k] - 0.5)), e = Math.min(n - 1, Math.floor(xs[k + 1] - 0.5));
        for (let c = a; c <= e; c++) m[r * n + c] = 1;
      }
    }
    // thin slivers (tiny islands, narrow countries) still leave a mark
    for (const [x, y] of poly) { const c = Math.min(n - 1, Math.max(0, Math.floor(x))), r = Math.min(n - 1, Math.max(0, Math.floor(y))); m[r * n + c] = 1; }
  }
  return m;
}

function edges(m: Uint8Array, n = GRID): Pt[] {
  const out: Pt[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!m[r * n + c]) continue;
    if (r === 0 || c === 0 || r === n - 1 || c === n - 1 || !m[(r - 1) * n + c] || !m[(r + 1) * n + c] || !m[r * n + c - 1] || !m[r * n + c + 1]) out.push([c, r]);
  }
  return out;
}

/** Two-pass chamfer distance transform to the nearest edge cell. */
function distField(e: Pt[], n = GRID): Float32Array {
  const INF = 1e9, d = new Float32Array(n * n).fill(INF);
  for (const [c, r] of e) d[r * n + c] = 0;
  const a = 1, b = Math.SQRT2;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    let v = d[r * n + c];
    if (c > 0) v = Math.min(v, d[r * n + c - 1] + a);
    if (r > 0) { v = Math.min(v, d[(r - 1) * n + c] + a); if (c > 0) v = Math.min(v, d[(r - 1) * n + c - 1] + b); if (c < n - 1) v = Math.min(v, d[(r - 1) * n + c + 1] + b); }
    d[r * n + c] = v;
  }
  for (let r = n - 1; r >= 0; r--) for (let c = n - 1; c >= 0; c--) {
    let v = d[r * n + c];
    if (c < n - 1) v = Math.min(v, d[r * n + c + 1] + a);
    if (r < n - 1) { v = Math.min(v, d[(r + 1) * n + c] + a); if (c < n - 1) v = Math.min(v, d[(r + 1) * n + c + 1] + b); if (c > 0) v = Math.min(v, d[(r + 1) * n + c - 1] + b); }
    d[r * n + c] = v;
  }
  return d;
}

export interface Shape { id: string; rarity: Rarity; mask: Uint8Array; edge: Pt[]; dist: Float32Array; aspect: number; area: number; polys: Pt[][]; alt?: Shape[] }
const polyArea = (p: Pt[]) => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2);
/** Candidate outline plus "main landmass" variants, because people draw Japan as Honshu,
 *  Britain as Great Britain, Indonesia as … well, something. The best variant counts. */
export function makeCandidate(id: string, rarity: Rarity, polys: Pt[][]): Shape {
  const full = makeShape(id, rarity, polys);
  const sorted = polys.map(p => ({ p, a: polyArea(p) })).sort((x, y) => y.a - x.a);
  const alt: Shape[] = [];
  if (sorted.length > 1) {
    alt.push(makeShape(id, rarity, [sorted[0].p]));
    const big = sorted.filter(x => x.a >= sorted[0].a * 0.15).map(x => x.p);
    if (big.length > 1 && big.length < sorted.length) alt.push(makeShape(id, rarity, big));
  }
  full.alt = alt; return full;
}
export function makeShape(id: string, rarity: Rarity, polys: Pt[][]): Shape {
  const b = bbox(polys), mask = rasterize(polys), edge = edges(mask);
  let area = 0; for (const v of mask) area += v;
  return { id, rarity, mask, edge, dist: distField(edge), aspect: b.w / b.h, area, polys };
}

/** Similarity 0..1. 55% filled-area overlap (IoU), 35% border agreement (symmetric chamfer),
 *  10% proportion. All three ignore absolute size. */
export function similarity(a: Shape, b: Shape): { score: number; iou: number; border: number; asp: number } {
  if (b.alt?.length) return [b, ...b.alt].map(v => sim1(a, v)).reduce((x, y) => (y.score > x.score ? y : x));
  return sim1(a, b);
}
function sim1(a: Shape, b: Shape) {
  let inter = 0, uni = 0;
  for (let i = 0; i < a.mask.length; i++) { const x = a.mask[i], y = b.mask[i]; inter += x & y; uni += x | y; }
  const iou = uni ? inter / uni : 0;
  const mean = (pts: Pt[], d: Float32Array) => pts.length ? pts.reduce((s, [c, r]) => s + d[r * GRID + c], 0) / pts.length : GRID;
  const ch = (mean(a.edge, b.dist) + mean(b.edge, a.dist)) / 2;
  const border = Math.exp(-ch / (GRID * 0.05));
  const asp = Math.exp(-Math.abs(Math.log(a.aspect / b.aspect)) / 0.7);
  return { score: 0.55 * iou + 0.35 * border + 0.1 * asp, iou, border, asp };
}

/** UR / LR targets must be matched closely; everything else just needs to be the best match.
 *  (EX characters are not in the talisman pool at all.) */
export const STRICT: Partial<Record<Rarity, number>> = { UR: 0.78, LR: 0.86 };

export interface Verdict { id: string; rarity: Rarity; score: number; ranking: { id: string; rarity: Rarity; score: number }[]; skipped: { id: string; rarity: Rarity; score: number; need: number }[] }

/** Strokes (any units) → each stroke closed into a polygon. Returns null if the drawing is too small. */
export function drawingShape(strokes: Pt[][]): Shape | null {
  const polys = strokes.filter(s => s.length >= 3);
  const pts = polys.reduce((n, p) => n + p.length, 0);
  if (pts < 8) return null;
  const b = bbox(polys); if (Math.max(b.w, b.h) < 1e-3) return null;
  const s = makeShape("you", "N", polys);
  return s.area >= 6 ? s : null;
}

export function judge(drawing: Shape, cands: Shape[]): Verdict {
  const ranking = cands.map(c => ({ id: c.id, rarity: c.rarity, score: similarity(drawing, c).score })).sort((a, b) => b.score - a.score);
  const skipped: Verdict["skipped"] = [];
  for (const r of ranking) {
    const need = STRICT[r.rarity];
    if (need !== undefined && r.score < need) { if (skipped.length < 5) skipped.push({ ...r, need }); continue; }
    return { ...r, ranking: ranking.slice(0, 8), skipped };
  }
  const last = ranking[ranking.length - 1];
  return { ...last, ranking: ranking.slice(0, 8), skipped };
}
