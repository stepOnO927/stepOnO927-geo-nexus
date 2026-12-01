// Spherical geometry used for scoring. Exact on a sphere of radius R.
// R = IUGG mean Earth radius (6371.0088 km). Using one fixed model for every
// player and every target keeps scoring identical and reproducible.
import { geoContains } from "d3-geo";

export const EARTH_RADIUS_KM = 6371.0088;
const RAD = Math.PI / 180;

export type LonLat = [number, number];
export type V3 = [number, number, number];
export interface MultiPolygon { type: "MultiPolygon"; coordinates: number[][][][] }

export function toV(lon: number, lat: number): V3 {
  const l = lon * RAD, p = lat * RAD, c = Math.cos(p);
  return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)];
}
export function toLL(v: V3): LonLat {
  return [Math.atan2(v[1], v[0]) / RAD, Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD];
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
/** Central angle between unit vectors (numerically stable atan2 form). */
export const angle = (a: V3, b: V3) => Math.atan2(norm(cross(a, b)), dot(a, b));

/** Great-circle distance in km between two lon/lat points. */
export function distanceKm(a: LonLat, b: LonLat): number {
  return angle(toV(a[0], a[1]), toV(b[0], b[1])) * EARTH_RADIUS_KM;
}

/** Closest point on the minor great-circle arc AB to P; returns [angle, point]. */
export function arcClosest(p: V3, a: V3, b: V3): [number, V3] {
  const n = cross(a, b), nn = norm(n);
  if (nn < 1e-15) { const d = angle(p, a); return [d, a]; }
  const u: V3 = [n[0] / nn, n[1] / nn, n[2] / nn];
  const pd = dot(p, u);
  const c: V3 = [p[0] - pd * u[0], p[1] - pd * u[1], p[2] - pd * u[2]];
  const cn = norm(c);
  if (cn > 1e-15) {
    const ch: V3 = [c[0] / cn, c[1] / cn, c[2] / cn];
    // ch lies on the arc iff it is "between" a and b along the circle
    if (dot(cross(a, ch), u) >= 0 && dot(cross(ch, b), u) >= 0) {
      return [Math.atan2(Math.abs(pd), cn), ch];
    }
  }
  const da = angle(p, a), db = angle(p, b);
  return da <= db ? [da, a] : [db, b];
}

export interface Nearest { km: number; point: LonLat; inside: boolean }

/** Pre-converted polygon edges for fast repeated queries. */
export interface PreparedGeom { geom: MultiPolygon; rings: V3[][] }
export function prepare(geom: MultiPolygon): PreparedGeom {
  const rings: V3[][] = [];
  for (const poly of geom.coordinates) for (const ring of poly) rings.push(ring.map(([x, y]) => toV(x, y)));
  return { geom, rings };
}

export function containsPoint(g: PreparedGeom, p: LonLat): boolean {
  return geoContains({ type: "Feature", properties: {}, geometry: g.geom } as any, p);
}

/**
 * Distance from P to the territory (0 if inside). Every polygon edge is tested,
 * including edges created by Natural Earth's antimeridian cut: those edges lie
 * inside the territory, so including them can never under-estimate distance.
 */
export function nearestToTerritory(g: PreparedGeom, p: LonLat): Nearest {
  if (containsPoint(g, p)) return { km: 0, point: p, inside: true };
  const pv = toV(p[0], p[1]);
  let best = Infinity, bestV: V3 = pv;
  for (const r of g.rings) {
    for (let i = 0; i < r.length - 1; i++) {
      const [d, c] = arcClosest(pv, r[i], r[i + 1]);
      if (d < best) { best = d; bestV = c; }
    }
  }
  return { km: best * EARTH_RADIUS_KM, point: toLL(bestV), inside: false };
}
