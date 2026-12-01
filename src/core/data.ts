import type { MultiPolygon, PreparedGeom } from "./geo";
import { prepare } from "./geo";

export interface Capital { en: string; zh: string; role: "capital" | "seat" | "other"; alt: string[] }
export interface Country {
  id: string; iso2: string; ccn3: string; en: string; zh: string; enAlt: string[]; zhAlt: string[];
  status: "un" | "observer"; cont: Cont; sub: string; capitals: Capital[]; borders: string[];
  area: number; pop: number; popYear: number; popSrc: string; landlocked: boolean; langs: string[];
  latlng: [number, number]; flag: string; tier: 1 | 2 | 3 | 4; label: [number, number]; tiny: boolean;
}
export interface Territory { id: string; iso2: string; flag: string; en: string; zh: string; sov: string }
export type Cont = "AS" | "EU" | "AF" | "NA" | "SA" | "OC";
export const CONTS: Cont[] = ["AS", "EU", "AF", "NA", "SA", "OC"];
export interface WorldFeature { id: string; cat: "t" | "d" | "o" | "a"; en: string; zh: string; sov: string; g: MultiPolygon }
export interface Meta { countries: Country[]; similar: string[][]; territories: Territory[]; sources: Record<string, string>; rules: any }

const BASE = (import.meta as any).env?.BASE ?? "./";
export const asset = (p: string) => `${BASE}${p}`;

let metaP: Promise<Meta> | null = null;
let worldP: Promise<WorldFeature[]> | null = null;
let landP: Promise<MultiPolygon> | null = null;
const geoCache = new Map<string, Promise<PreparedGeom>>();
export let META: Meta | null = null;
export let BY_ID: Record<string, Country> = {};

export function loadMeta() {
  if (!metaP) metaP = fetch(asset("data/countries.json")).then(r => r.json()).then((m: Meta) => {
    META = m; BY_ID = Object.fromEntries(m.countries.map(c => [c.id, c])); return m;
  });
  return metaP;
}
export function loadWorld() {
  if (!worldP) worldP = fetch(asset("data/world50.json")).then(r => r.json()).then(j => j.features);
  return worldP;
}
export function loadLand() {
  if (!landP) landP = fetch(asset("data/land50.json")).then(r => r.json()).then(j => j.g);
  return landP;
}
/** High-resolution (1:10m) territory, loaded on demand and cached. */
export function loadHiRes(id: string) {
  let p = geoCache.get(id);
  if (!p) { p = fetch(asset(`data/geo/${id}.json`)).then(r => r.json()).then(j => prepare(j.g)); geoCache.set(id, p); }
  return p;
}
export const flagUrl = (code: string) => asset(`flags/${code}.svg`);
export const name = (c: { en: string; zh: string }, lang: "zh" | "en") => (lang === "zh" ? c.zh : c.en);

/** Capital coordinates [lon, lat, source name] — Natural Earth 10m populated places (scripts/build_capitals.py). */
let capP: Promise<Record<string, [number, number, string]>> | null = null;
export function loadCapitals() {
  if (!capP) capP = fetch(asset("data/capitals.json")).then(r => r.json());
  return capP;
}
