// CLASSIC II question bank: loads the sourced data files once and exposes typed lookups.
import { asset, loadMeta, loadWorld, type Meta, type WorldFeature } from "../core/data";
import type { MultiPolygon } from "../core/geo";

export interface Traits { cur: string[]; gdppc: number | null; gdppcYear: number | null; island: boolean; dlock: boolean; eq: boolean; pm: boolean; tropic: boolean; south: boolean; west: boolean; nb: number; lat: number; lon: number }
export interface Polity { id: string; zh: string; en: string; period: string; year: number; years: string; g: MultiPolygon; src: string }
export interface Admin1 { id: string; en: string; zh: string; alt: string[]; type: string; g: MultiPolygon }
export interface Sea { id: string; zh: string; en: string; ll: [number, number] }
export interface Bank {
  meta: Meta; world: WorldFeature[]; feat: Record<string, WorldFeature>;
  traits: Record<string, Traits>; curNames: Record<string, string>; traitSrc: Record<string, string>;
  hist: Polity[]; periods: Record<string, [string, string]>;
  seas: Sea[]; sources: { k: string; zh: string; src: string; year: number | string | null }[];
  admin1?: Record<string, Admin1[]>;
  coa: CoaItem[]; sat: SatLandmark[]; satSrc: string; coaSrc: string;
}
export interface CoaItem { id: string; file: string; thumb: string; w: number; h: number; page: string; lic: string; licUrl: string | null; author: string }
export interface SatLandmark { id: string; zh: string; en: string; c: string; alt?: string[]; b: [number, number, number, number]; night?: boolean; fact: [string, string] }
let P: Promise<Bank> | null = null;
const j = (p: string) => fetch(asset(p)).then(r => r.json());
export function loadBank(): Promise<Bank> {
  if (!P) P = Promise.all([loadMeta(), loadWorld(), j("data/classic/traits.json"), j("data/classic/history.json"), j("data/classic/seas.json"), j("data/classic/sources.json"), j("data/classic/coa.json"), j("data/classic/sat.json")])
    .then(([meta, world, tr, hi, se, so, coa, sat]) => ({
      meta, world, feat: Object.fromEntries(world.map(f => [f.id, f])),
      traits: tr.countries, curNames: tr.currencies, traitSrc: tr.src, hist: hi.polities, periods: hi.periods, seas: se.seas, sources: so.bank, coa: coa.items, coaSrc: coa.src, sat: sat.landmarks, satSrc: sat.src,
    }));
  return P;
}
let A1: Promise<Record<string, Admin1[]>> | null = null;
export function loadAdmin1(b: Bank) {
  if (!A1) A1 = j("data/classic/admin1.json").then(x => (b.admin1 = x.countries));
  return A1;
}
/** Build a bank synchronously from already-parsed JSON (unit tests). */
export function bankFrom(meta: Meta, world: WorldFeature[], tr: any, hi: any, se: any, so: any, a1?: any, coa?: any, sat?: any): Bank {
  return { coa: coa?.items || [], coaSrc: coa?.src || '', sat: sat?.landmarks || [], satSrc: sat?.src || '', meta, world, feat: Object.fromEntries(world.map(f => [f.id, f])), traits: tr.countries, curNames: tr.currencies, traitSrc: tr.src, hist: hi.polities, periods: hi.periods, seas: se.seas, sources: so.bank, admin1: a1?.countries };
}
