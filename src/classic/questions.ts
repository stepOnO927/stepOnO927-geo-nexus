// CLASSIC II question engine. Pure: (bank, rng, difficulty) → question; (question, response) → grade.
// Every question carries the source key of the data it was built from (see data/classic/sources.json).
import type { Country } from "../core/data";
import { shuffle, type Rng } from "../core/rng";
import { distanceKm, type LonLat } from "../core/geo";
import { countryIndex, capitalIndex, NameIndex, normalize } from "../core/parse";
import type { Bank } from "./bank";
import { geoBounds } from "d3-geo";

export type QType = "flag" | "flagSpot" | "capital" | "shape" | "slice" | "mapName" | "admin1" | "coords" | "coordsRev" | "hist" | "era"
  | "common" | "sort" | "border" | "sweep" | "memory" | "longName" | "chain" | "route" | "describe" | "coa" | "sat";
export type Cat = "name" | "flag" | "capital" | "locate" | "describe" | "nature" | "history" | "admin" | "econ";
export type Tx = [string, string];
export interface Opt { id: string; label: Tx; flag?: string }
export type Visual =
  | { k: "flag"; flag: string } | { k: "shape"; id: string } | { k: "slice"; id: string; seed: number }
  | { k: "map"; ids: string[]; zoom?: string[]; labels?: boolean } | { k: "admin"; country: string; id: string }
  | { k: "coords"; ll: LonLat } | { k: "hist"; polity: string } | { k: "border"; a: string; b: string } | { k: "text" } | { k: "flags"; opts: string[] }
  | { k: "img"; url: string; alt: Tx; credit: Tx; link: string; ratio: number; night?: boolean };
export type Kind = "pick" | "type" | "pin" | "order" | "sweep" | "route" | "latlon";
export interface Q {
  type: QType; kind: Kind; diff: number; cat: Cat; prompt: Tx; visual: Visual; explain: Tx; src: string;
  mastery?: { id: string; cat: Cat }[];
  options?: Opt[]; answer?: string;
  valid?: string[]; index?: "country" | "capital" | "admin1"; admin?: string; used?: string[];
  pinLL?: LonLat; tol?: [number, number];
  order?: { ids: string[]; values: number[]; unit: Tx; desc: boolean; labels: Tx[] };
  sweep?: { valid: string[]; lives: number; scope: string[] };
  route?: { from: string; to: string; shortest: number; avoid?: string };
  memory?: { show: string[]; ms: number };
}
export interface Resp { pick?: string; text?: string; ll?: LonLat; order?: string[]; found?: string[]; errors?: number; path?: string[]; timeMs?: number; hints?: number }
export interface Grade { ok: boolean; score: number; note?: Tx }

export const TYPE_INFO: Record<QType, { zh: string; en: string; cat: Cat }> = {
  flag: { zh: "国旗识别", en: "Flag", cat: "flag" }, flagSpot: { zh: "国旗找茬", en: "Spot the flag", cat: "flag" }, capital: { zh: "首都", en: "Capital", cat: "capital" },
  shape: { zh: "国家轮廓", en: "Silhouette", cat: "name" }, slice: { zh: "国土切片", en: "Shape slice", cat: "name" }, mapName: { zh: "地图点名", en: "Map callout", cat: "locate" },
  admin1: { zh: "行政区点名", en: "Admin-1 callout", cat: "admin" }, coords: { zh: "坐标大师", en: "Coordinates", cat: "nature" }, coordsRev: { zh: "反向坐标", en: "Reverse coordinates", cat: "locate" },
  hist: { zh: "消失的国家", en: "Vanished states", cat: "history" }, era: { zh: "时间机器", en: "Time machine", cat: "history" }, common: { zh: "寻找共同点", en: "Common ground", cat: "nature" },
  sort: { zh: "地理排序", en: "Ranking", cat: "econ" }, border: { zh: "边界侦探", en: "Border detective", cat: "locate" }, sweep: { zh: "地图排雷", en: "Map sweeper", cat: "locate" },
  memory: { zh: "全球记忆", en: "Global memory", cat: "locate" }, longName: { zh: "极限长名称", en: "Long names", cat: "name" }, chain: { zh: "国家接龙", en: "Name chain", cat: "name" },
  route: { zh: "环球旅行", en: "World trip", cat: "locate" }, describe: { zh: "国家描述", en: "Country profile", cat: "describe" },
  coa: { zh: "国徽档案", en: "Coat-of-arms archive", cat: "flag" }, sat: { zh: "卫星侦察", en: "Satellite recon", cat: "locate" },
};

// ---------------- helpers ----------------
const cn = (c: Country): Tx => [c.zh, c.en];
const pick = <T,>(a: T[], rng: Rng) => a[Math.floor(rng() * a.length)];
export const TIERS = (d: number): number[] => (d <= 1 ? [1] : d === 2 ? [1, 2] : d === 3 ? [1, 2, 3] : d === 4 ? [2, 3, 4] : [3, 4]);
function pool(b: Bank, d: number, f: (c: Country) => boolean = () => true): Country[] {
  const t = TIERS(d); const p = b.meta.countries.filter(c => t.includes(c.tier) && f(c));
  return p.length >= 6 ? p : b.meta.countries.filter(f);
}
const hasGeo = (b: Bank, id: string) => !!b.feat[id];
/** Distractors: look-alikes at high difficulty, same continent otherwise. */
export function distract(b: Bank, id: string, n: number, rng: Rng, d: number, cand?: string[]): string[] {
  const me = b.meta.countries.find(c => c.id === id)!; const out: string[] = [];
  const add = (ids: string[]) => { for (const x of shuffle(ids, rng)) { if (out.length >= n) break; if (x !== id && !out.includes(x)) out.push(x); } };
  if (cand) add(cand);
  if (d >= 3) add((b.meta.similar || []).filter(g => g.includes(id)).flat());
  add(b.meta.countries.filter(c => c.cont === me.cont && (d >= 3 ? c.sub === me.sub : true)).map(c => c.id));
  add(b.meta.countries.filter(c => c.cont === me.cont).map(c => c.id));
  add(b.meta.countries.map(c => c.id));
  return out;
}
const opts = (b: Bank, ids: string[], rng: Rng, flag = false): Opt[] => shuffle(ids, rng).map(id => { const c = b.meta.countries.find(x => x.id === id)!; return { id, label: cn(c), flag: flag ? c.flag : undefined }; });
const by = (b: Bank) => Object.fromEntries(b.meta.countries.map(c => [c.id, c])) as Record<string, Country>;
const IDX = new WeakMap<Bank, { country: NameIndex; capital: NameIndex }>();
export function indexes(b: Bank) { let v = IDX.get(b); if (!v) { v = { country: countryIndex(b.meta.countries), capital: capitalIndex(b.meta.countries) }; IDX.set(b, v); } return v; }

// ---------------- generators ----------------
type Gen = (b: Bank, rng: Rng, d: number) => Q | null;
const SRC = { countries: "countries", flags: "flags", geometry: "geometry", admin1: "admin1", history: "history", gdppc: "gdppc", currency: "currency", seas: "seas", coa: "coa", sat: "sat" };

/** NASA GIBS WMS (EPSG:4326). Public-domain imagery, loaded by the player's browser. */
export function gibsUrl(b: [number, number, number, number], night = false, w = 640, h = 480): string {
  const layer = night ? "VIIRS_Black_Marble&TIME=2016-01-01" : "BlueMarble_NextGeneration";
  return `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&FORMAT=image/jpeg&WIDTH=${w}&HEIGHT=${h}&LAYERS=${layer}&BBOX=${b.map(v => v.toFixed(3)).join(",")}`;
}
/** Expand a [w,s,e,n] box to 4:3 (in degrees, latitude-corrected) with a margin. */
export function frame43(bb: [number, number, number, number], margin = 0.18): [number, number, number, number] {
  let [w, s, e, n] = bb; const k = Math.cos(((s + n) / 2) * Math.PI / 180) || 1;
  let cx = (w + e) / 2, cy = (s + n) / 2, hw = ((e - w) / 2) * (1 + margin), hh = ((n - s) / 2) * (1 + margin);
  hw = Math.max(hw, 0.6); hh = Math.max(hh, 0.45);
  if (hw * k / hh < 4 / 3) hw = (hh * 4 / 3) / k; else hh = (hw * k) * 3 / 4;
  return [Math.max(-180, cx - hw), Math.max(-90, cy - hh), Math.min(180, cx + hw), Math.min(90, cy + hh)];
}
const SAT_CREDIT: Tx = ["NASA Earth Observatory / NASA GIBS（公有领域）", "NASA Earth Observatory / NASA GIBS (public domain)"];

const G: Record<QType, Gen> = {
  flag(b, rng, d) {
    const c = pick(pool(b, d), rng);
    const typed = d >= 5;
    return { type: "flag", kind: typed ? "type" : "pick", diff: d, cat: "flag", prompt: ["这是哪个国家的国旗？", "Whose flag is this?"], visual: { k: "flag", flag: c.flag },
      options: typed ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, d)], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}的国旗。`, `The flag of ${c.en}.`], src: SRC.flags, mastery: [{ id: c.id, cat: "flag" }] };
  },
  flagSpot(b, rng, d) {
    const c = pick(pool(b, Math.max(2, d), x => (b.meta.similar || []).some(g => g.includes(x.id))), rng);
    const ids = [c.id, ...distract(b, c.id, 3, rng, 5)];
    return { type: "flagSpot", kind: "pick", diff: d, cat: "flag", prompt: [`哪一面是「${c.zh}」的国旗？`, `Which one is the flag of ${c.en}?`], visual: { k: "flags", opts: [] },
      options: opts(b, ids, rng, true).map(o => ({ ...o, label: ["", ""] as Tx })), answer: c.id,
      explain: [`${c.zh}的国旗。相似旗帜：${ids.slice(1).map(i => by(b)[i].zh).join("、")}。`, `Flag of ${c.en}. Look-alikes: ${ids.slice(1).map(i => by(b)[i].en).join(", ")}.`], src: SRC.flags, mastery: [{ id: c.id, cat: "flag" }] };
  },
  capital(b, rng, d) {
    const c = pick(pool(b, d), rng); const cap = c.capitals[0];
    const typed = d >= 4;
    const ds = distract(b, c.id, 3, rng, d);
    return { type: "capital", kind: typed ? "type" : "pick", diff: d, cat: "capital", prompt: [`${c.zh}的首都是？`, `What is the capital of ${c.en}?`], visual: { k: "flag", flag: c.flag },
      options: typed ? undefined : shuffle([{ id: c.id, label: [cap.zh, cap.en] as Tx }, ...ds.map(id => { const x = by(b)[id].capitals[0]; return { id, label: [x.zh, x.en] as Tx }; })], rng),
      answer: c.id, valid: [c.id], index: "capital", explain: [`${c.zh}的首都是${c.capitals.map(x => x.zh).join(" / ")}。`, `The capital of ${c.en} is ${c.capitals.map(x => x.en).join(" / ")}.`], src: SRC.countries, mastery: [{ id: c.id, cat: "capital" }] };
  },
  shape(b, rng, d) {
    const c = pick(pool(b, d, x => hasGeo(b, x.id) && !x.tiny), rng);
    return { type: "shape", kind: d >= 5 ? "type" : "pick", diff: d, cat: "name", prompt: ["这是哪个国家的轮廓？", "Which country has this outline?"], visual: { k: "shape", id: c.id },
      options: d >= 5 ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, d)], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}（${c.sub}）。`, `${c.en} (${c.sub}).`], src: SRC.geometry, mastery: [{ id: c.id, cat: "name" }] };
  },
  slice(b, rng, d) {
    const c = pick(pool(b, d, x => hasGeo(b, x.id) && !x.tiny && x.area > 20000), rng);
    return { type: "slice", kind: "pick", diff: d, cat: "name", prompt: ["只露出一部分国土——这是哪个国家？可以继续揭开，但得分会降低。", "Only a slice of the country is shown. Reveal more if you must (costs points)."],
      visual: { k: "slice", id: c.id, seed: Math.floor(rng() * 1e9) }, options: opts(b, [c.id, ...distract(b, c.id, 3, rng, d)], rng), answer: c.id,
      explain: [`${c.zh}。`, `${c.en}.`], src: SRC.geometry, mastery: [{ id: c.id, cat: "name" }] };
  },
  mapName(b, rng, d) {
    const c = pick(pool(b, d, x => hasGeo(b, x.id)), rng); const typed = d >= 3;
    const zoom = d >= 5 ? undefined : d === 4 ? b.meta.countries.filter(x => x.sub === c.sub && hasGeo(b, x.id)).map(x => x.id) : [c.id, ...c.borders.slice(0, 4)];
    return { type: "mapName", kind: typed ? "type" : "pick", diff: d, cat: "locate", prompt: ["地图上点亮的是哪个国家？", "Which country is lit up on the map?"], visual: { k: "map", ids: [c.id], zoom },
      options: typed ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, d, c.borders)], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}，位于${c.sub}。`, `${c.en}, in ${c.sub}.`], src: SRC.geometry, mastery: [{ id: c.id, cat: "locate" }] };
  },
  admin1(b, rng, d) {
    if (!b.admin1) return null;
    const ccs = Object.keys(b.admin1).filter(k => b.admin1![k].length >= 4); const cc = pick(ccs, rng); const c = by(b)[cc]; const list = b.admin1[cc];
    const u = pick(list, rng); const typed = d >= 4;
    const others = shuffle(list.filter(x => x.id !== u.id), rng).slice(0, 3);
    return { type: "admin1", kind: typed ? "type" : "pick", diff: d, cat: "admin", prompt: [`${c.zh}：地图上点亮的是哪个一级行政区？`, `${c.en}: which first-level division is lit?`], visual: { k: "admin", country: cc, id: u.id },
      options: typed ? undefined : shuffle([u, ...others], rng).map(x => ({ id: x.id, label: [x.zh, x.en] as Tx })), answer: u.id, valid: [u.id], index: "admin1", admin: cc,
      explain: [`${u.zh}（${u.en}）。`, `${u.en}${u.zh !== u.en ? ` (${u.zh})` : ""}.`], src: SRC.admin1, mastery: [{ id: `${cc}:${u.id}`, cat: "admin" }, { id: cc, cat: "admin" }] };
  },
  coords(b, rng, d) {
    if (rng() < 0.3) { // ocean / sea
      const s = pick(b.seas, rng); const names = [...new Set(b.seas.map(x => x.en))];
      const wrong = shuffle(names.filter(n => n !== s.en), rng).slice(0, 3).map(n => b.seas.find(x => x.en === n)!);
      return { type: "coords", kind: "pick", diff: d, cat: "nature", prompt: [`坐标 ${fmtLL([s.ll[1], s.ll[0]])} 位于哪片水域？`, `Which body of water is at ${fmtLL([s.ll[1], s.ll[0]])}?`], visual: { k: "coords", ll: [s.ll[1], s.ll[0]] },
        options: shuffle([s, ...wrong], rng).map(x => ({ id: x.en, label: [x.zh, x.en] as Tx })), answer: s.en, explain: [`${s.zh}。`, `${s.en}.`], src: SRC.seas };
    }
    const c = pick(pool(b, d, x => !x.tiny || d >= 4), rng); const ll: LonLat = [c.label[0], c.label[1]];
    return { type: "coords", kind: d >= 4 ? "type" : "pick", diff: d, cat: "locate", prompt: [`坐标 ${fmtLL(ll)} 位于哪个国家？`, `Which country is at ${fmtLL(ll)}?`], visual: { k: "coords", ll },
      options: d >= 4 ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, Math.min(d + 1, 5), c.borders)], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}（国土内部的代表点）。`, `${c.en} (an interior reference point).`], src: SRC.geometry, mastery: [{ id: c.id, cat: "locate" }] };
  },
  coordsRev(b, rng, d) {
    const c = pick(pool(b, d, x => !x.tiny), rng); const ll: LonLat = [c.label[0], c.label[1]];
    return { type: "coordsRev", kind: "latlon", diff: d, cat: "locate", prompt: [`写出${c.zh}国土中部的大致经纬度。`, `Enter the approximate latitude/longitude of central ${c.en}.`], visual: { k: "text" },
      pinLL: ll, tol: [150, 2500 - d * 250], explain: [`参考点：${fmtLL(ll)}。`, `Reference point: ${fmtLL(ll)}.`], src: SRC.geometry, mastery: [{ id: c.id, cat: "locate" }] };
  },
  hist(b, rng, d) {
    const P = b.hist; const p = pick(P, rng);
    const same = shuffle(P.filter(x => x.id !== p.id && (d >= 3 ? x.period === p.period || Math.abs(x.year - p.year) < 500 : true)), rng).slice(0, 3);
    while (same.length < 3) { const x = pick(P, rng); if (x.id !== p.id && !same.includes(x)) same.push(x); }
    return { type: "hist", kind: "pick", diff: d, cat: "history", prompt: [`${b.periods[p.period][0]}（地图年份 ${yr(p.year, "zh")}）：高亮的是哪个政权？`, `${b.periods[p.period][1]} (map year ${yr(p.year, "en")}): which polity is highlighted?`],
      visual: { k: "hist", polity: p.id }, options: shuffle([p, ...same], rng).map(x => ({ id: x.id, label: [x.zh, x.en] as Tx })), answer: p.id,
      explain: [`${p.zh}（${p.years}）。`, `${p.en} (${p.years}).`], src: SRC.history, mastery: [{ id: `H:${p.id}`, cat: "history" }] };
  },
  era(b, rng, d) {
    const p = pick(b.hist, rng); const per = Object.keys(b.periods);
    const wrong = shuffle(per.filter(x => x !== p.period), rng).slice(0, 3);
    return { type: "era", kind: "pick", diff: d, cat: "history", prompt: [`这张地图上的「${p.zh}」属于哪个时期？`, `Which period does this map of ${p.en} belong to?`], visual: { k: "hist", polity: p.id },
      options: shuffle([p.period, ...wrong], rng).map(x => ({ id: x, label: b.periods[x] })), answer: p.period,
      explain: [`${b.periods[p.period][0]}：地图年份 ${yr(p.year, "zh")}，${p.zh}存在于 ${p.years}。`, `${b.periods[p.period][1]}: map year ${yr(p.year, "en")}; ${p.en} existed ${p.years}.`], src: SRC.history, mastery: [{ id: `H:${p.id}`, cat: "history" }] };
  },
  common(b, rng, d) {
    const T = traitList(b); const tr = pick(T, rng);
    const members = b.meta.countries.filter(c => tr.test(c)); if (members.length < 4) return null;
    const n = d >= 4 ? 5 : 4; const show = shuffle(members, rng).slice(0, n).map(c => c.id);
    // distractor traits must be false for at least one shown country
    const wrong = shuffle(T.filter(t => t.key !== tr.key && show.some(id => !t.test(by(b)[id]))), rng).slice(0, 3);
    return { type: "common", kind: "pick", diff: d, cat: tr.cat, prompt: [`这些国家有什么共同点？`, `What do these countries have in common?`], visual: { k: "map", ids: show, labels: true },
      options: shuffle([tr, ...wrong], rng).map(t => ({ id: t.key, label: t.label })), answer: tr.key,
      explain: [`全部${tr.label[0]}。`, `All of them: ${tr.label[1]}.`], src: tr.src, mastery: show.map(id => ({ id, cat: "nature" as Cat })) };
  },
  sort(b, rng, d) {
    const M: { key: string; unit: Tx; get: (c: Country) => number | null; label: Tx; src: string }[] = [
      { key: "pop", unit: ["人口", "population"], get: c => c.pop, label: ["人口从多到少", "population, highest first"], src: SRC.countries },
      { key: "area", unit: ["面积", "area"], get: c => c.area, label: ["面积从大到小", "area, largest first"], src: SRC.countries },
      { key: "lat", unit: ["纬度", "latitude"], get: c => c.label[1], label: ["从北到南", "north to south"], src: SRC.geometry },
      { key: "gdppc", unit: ["人均 GDP", "GDP per capita"], get: c => b.traits[c.id]?.gdppc ?? null, label: ["人均 GDP 从高到低", "GDP per capita, highest first"], src: SRC.gdppc },
      { key: "nb", unit: ["陆地邻国数", "land neighbours"], get: c => (c.borders.length ? c.borders.length : null), label: ["陆地邻国从多到少", "land neighbours, most first"], src: SRC.countries },
    ];
    const m = pick(M, rng); const n = d >= 4 ? 5 : 4;
    const cands = shuffle(pool(b, d, c => m.get(c) !== null), rng);
    const chosen: Country[] = [];
    for (const c of cands) { if (chosen.length >= n) break; const v = m.get(c)!; if (chosen.every(x => Math.abs(m.get(x)! - v) > Math.abs(v) * 0.04 + 0.01)) chosen.push(c); }
    if (chosen.length < n) return null;
    const ids = chosen.map(c => c.id); const values = chosen.map(c => m.get(c)!);
    return { type: "sort", kind: "order", diff: d, cat: "econ", prompt: [`按${m.label[0]}排序`, `Order by ${m.label[1]}`], visual: { k: "text" },
      order: { ids, values, unit: m.unit, desc: true, labels: chosen.map(cn) },
      explain: [ids.map((id, i) => [id, values[i]] as const).sort((a, z) => z[1] - a[1]).map(([id, v]) => `${by(b)[id].zh} ${fmtV(m.key, v, "zh")}`).join(" > "),
        ids.map((id, i) => [id, values[i]] as const).sort((a, z) => z[1] - a[1]).map(([id, v]) => `${by(b)[id].en} ${fmtV(m.key, v, "en")}`).join(" > ")], src: m.src,
      mastery: ids.map(id => ({ id, cat: "describe" as Cat })) };
  },
  border(b, rng, d) {
    const C = pool(b, d, c => c.borders.some(x => hasGeo(b, x)) && hasGeo(b, c.id)); const a = pick(C, rng);
    const bid = pick(a.borders.filter(x => hasGeo(b, x)), rng); const B = by(b)[bid]; if (!B) return null;
    const key = (x: string, y: string) => [x, y].sort().join("|");
    const right = key(a.id, bid); const wrong = new Set<string>();
    for (const n of shuffle([...a.borders, ...B.borders], rng)) { if (wrong.size >= 3) break; const c2 = by(b)[n]; if (!c2) continue; const p = pick(c2.borders.length ? c2.borders : [a.id], rng); const k = key(n, p); if (k !== right && by(b)[p]) wrong.add(k); }
    while (wrong.size < 3) { const x = pick(b.meta.countries, rng); if (x.borders[0] && key(x.id, x.borders[0]) !== right) wrong.add(key(x.id, x.borders[0])); }
    const lab = (k: string): Tx => { const [x, y] = k.split("|"); return [`${by(b)[x]?.zh ?? x} — ${by(b)[y]?.zh ?? y}`, `${by(b)[x]?.en ?? x} — ${by(b)[y]?.en ?? y}`]; };
    return { type: "border", kind: "pick", diff: d, cat: "locate", prompt: ["这段边界线属于哪两个国家？", "Which two countries share this border?"], visual: { k: "border", a: a.id, b: bid },
      options: shuffle([right, ...wrong], rng).map(k => ({ id: k, label: lab(k) })), answer: right,
      explain: [`${a.zh}与${B.zh}之间的陆地边界。`, `The land border between ${a.en} and ${B.en}.`], src: SRC.geometry, mastery: [{ id: a.id, cat: "locate" }, { id: bid, cat: "locate" }] };
  },
  sweep(b, rng, d) {
    const T = traitList(b).filter(t => t.sweep); const tr = pick(T, rng);
    const cont = d <= 2 ? pick(["EU", "AF", "AS", "SA", "NA"], rng) : d === 3 ? pick(["EU", "AF", "AS", "NA", "SA", "OC"], rng) : null;
    const scope = b.meta.countries.filter(c => hasGeo(b, c.id) && (!cont || c.cont === cont)).map(c => c.id);
    const valid = scope.filter(id => tr.test(by(b)[id]));
    if (valid.length < 2 || valid.length > 26) return null;
    const CN: Record<string, Tx> = { EU: ["欧洲", "Europe"], AF: ["非洲", "Africa"], AS: ["亚洲", "Asia"], NA: ["北美洲", "North America"], SA: ["南美洲", "South America"], OC: ["大洋洲", "Oceania"] };
    return { type: "sweep", kind: "sweep", diff: d, cat: tr.cat, prompt: [`在地图上找出${cont ? CN[cont][0] + "所有" : "全世界所有"}「${tr.label[0]}」的国家（共 ${valid.length} 个）`, `Find every country ${cont ? "in " + CN[cont][1] + " " : ""}that is: ${tr.label[1]} (${valid.length})`],
      visual: { k: "map", ids: [], zoom: cont ? scope : undefined }, sweep: { valid, lives: d >= 4 ? 2 : 3, scope },
      explain: [valid.map(id => by(b)[id].zh).join("、"), valid.map(id => by(b)[id].en).join(", ")], src: tr.src, mastery: valid.map(id => ({ id, cat: "locate" as Cat })) };
  },
  memory(b, rng, d) {
    const n = d <= 2 ? 3 : d <= 4 ? 4 : 5; const C = shuffle(pool(b, d, c => hasGeo(b, c.id) && !c.tiny), rng);
    const show = C.slice(0, n).map(c => c.id); const target = pick(show, rng);
    const wrong = C.slice(n, n + 3).map(c => c.id);
    return { type: "memory", kind: "pick", diff: d, cat: "locate", prompt: ["记住地图上点亮的国家！哪一个刚才被点亮了？", "Memorise the lit countries! Which one was lit?"], visual: { k: "map", ids: show, labels: d <= 2 },
      memory: { show, ms: Math.max(2500, 6000 - d * 700) }, options: opts(b, [target, ...wrong], rng), answer: target,
      explain: [`刚才点亮的是：${show.map(id => by(b)[id].zh).join("、")}。`, `Lit: ${show.map(id => by(b)[id].en).join(", ")}.`], src: SRC.geometry, mastery: [{ id: target, cat: "locate" }] };
  },
  longName(b, rng, d) {
    const C = b.meta.countries.filter(c => [...c.enAlt, ...c.zhAlt].some(x => x.length >= (/[一-鿿]/.test(x) ? 6 : 18)));
    const c = pick(C.filter(x => TIERS(d).includes(x.tier)).length ? C.filter(x => TIERS(d).includes(x.tier)) : C, rng);
    const longs = [...c.enAlt, ...c.zhAlt].filter(x => x.length >= (/[一-鿿]/.test(x) ? 6 : 18));
    return { type: "longName", kind: "type", diff: Math.max(d, 3), cat: "name", prompt: [`输入「${c.zh}」的完整正式名称（中文或英文）`, `Type the full official name of ${c.en}`], visual: { k: "flag", flag: c.flag },
      valid: longs.map(normalize), explain: [`正式名称：${longs.join(" / ")}`, `Official name: ${longs.join(" / ")}`], src: SRC.countries, mastery: [{ id: c.id, cat: "name" }] };
  },
  chain(b, rng, d) {
    const zh = rng() < 0.5;
    if (zh) {
      const first = Object.entries(groupBy(b.meta.countries, c => [...c.zh][0])).filter(([, v]) => v.length >= 2); const [ch, list] = pick(first, rng);
      return { type: "chain", kind: "type", diff: d, cat: "name", prompt: [`说出一个中文名以「${ch}」开头的国家`, `Name a country whose Chinese name starts with “${ch}”`], visual: { k: "text" },
        valid: list.map(c => c.id), index: "country", explain: [list.map(c => c.zh).join("、"), list.map(c => `${c.zh} ${c.en}`).join(", ")], src: SRC.countries };
    }
    const first = Object.entries(groupBy(b.meta.countries, c => c.en[0].toUpperCase())).filter(([, v]) => v.length >= 2); const [ch, list] = pick(first, rng);
    return { type: "chain", kind: "type", diff: d, cat: "name", prompt: [`说出一个英文名以字母「${ch}」开头的国家`, `Name a country whose English name starts with “${ch}”`], visual: { k: "text" },
      valid: list.map(c => c.id), index: "country", explain: [list.map(c => `${c.en}（${c.zh}）`).join("、"), list.map(c => c.en).join(", ")], src: SRC.countries };
  },
  route(b, rng, d) {
    const M = by(b); const land = b.meta.countries.filter(c => c.borders.length);
    for (let tries = 0; tries < 30; tries++) {
      const a = pick(pool(b, d, c => c.borders.length > 0), rng); const dist = bfs(M, a.id);
      const far = Object.entries(dist).filter(([, v]) => v >= (d <= 2 ? 2 : d <= 4 ? 3 : 4) && v <= (d <= 2 ? 3 : d <= 4 ? 5 : 7)).map(([k]) => k);
      if (!far.length) continue; const to = pick(far, rng);
      return { type: "route", kind: "route", diff: d, cat: "locate", prompt: [`陆路旅行：从${a.zh}出发，只经过相邻国家到达${M[to].zh}（最短 ${dist[to]} 步）`, `Overland: from ${a.en} to ${M[to].en} through neighbouring countries (shortest: ${dist[to]} steps)`],
        visual: { k: "map", ids: [a.id, to], labels: true }, route: { from: a.id, to, shortest: dist[to] }, index: "country",
        explain: [`一条最短路线：${path(M, a.id, to).map(i => M[i].zh).join(" → ")}`, `A shortest route: ${path(M, a.id, to).map(i => M[i].en).join(" → ")}`], src: SRC.countries,
        mastery: [{ id: a.id, cat: "locate" }, { id: to, cat: "locate" }] };
    }
    void land; return null;
  },
  describe(b, rng, d) {
    const c = pick(pool(b, d), rng); const t = b.traits[c.id];
    const facts = [`${c.sub}`, c.landlocked ? "内陆国" : t?.island ? "岛国" : "临海", `首都首字母 ${c.capitals[0].en[0]}`, `人口约 ${(c.pop / 1e6).toFixed(1)} 百万（${c.popYear}）`, `面积约 ${Math.round(c.area / 1000)} 千 km²`];
    const factsEn = [c.sub, c.landlocked ? "landlocked" : t?.island ? "island nation" : "coastal", `capital starts with ${c.capitals[0].en[0]}`, `≈${(c.pop / 1e6).toFixed(1)} M people (${c.popYear})`, `≈${Math.round(c.area / 1000)}k km²`];
    return { type: "describe", kind: d >= 4 ? "type" : "pick", diff: d, cat: "describe", prompt: [`根据描述猜国家：${facts.join(" · ")}`, `Guess the country: ${factsEn.join(" · ")}`], visual: { k: "text" },
      options: d >= 4 ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, Math.min(5, d + 1))], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}。`, `${c.en}.`], src: SRC.countries, mastery: [{ id: c.id, cat: "describe" }] };
  },
  coa(b, rng, d) {
    const have = new Set(b.coa.map(x => x.id)); if (!have.size) return null;
    const c = pick(pool(b, d, x => have.has(x.id)), rng); const a = b.coa.find(x => x.id === c.id)!; const typed = d >= 5;
    const credit: Tx = [`${a.author ? a.author + " · " : ""}${a.lic} · Wikimedia Commons`, `${a.author ? a.author + " · " : ""}${a.lic} · Wikimedia Commons`];
    return { type: "coa", kind: typed ? "type" : "pick", diff: d, cat: "flag", prompt: ["这是哪个国家的国徽 / 国家纹章？", "Whose coat of arms / national emblem is this?"],
      visual: { k: "img", url: a.thumb, alt: ["国徽", "Coat of arms"], credit, link: a.page, ratio: a.h / a.w },
      options: typed ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, d).filter(x => x !== c.id)], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}的国徽（文件：${a.file}）。`, `The arms / emblem of ${c.en} (file: ${a.file}).`], src: SRC.coa, mastery: [{ id: c.id, cat: "flag" }] };
  },
  sat(b, rng, d) {
    const useLm = b.sat.length >= 4 && (d >= 2 ? rng() < 0.55 : rng() < 0.3);
    if (useLm) {
      const L = pick(b.sat, rng); const C = by(b)[L.c]; if (!C) return null;
      const typed = d >= 4; const night = !!L.night;
      const others = shuffle(b.sat.filter(x => x.id !== L.id), rng).slice(0, 3);
      return { type: "sat", kind: typed ? "type" : "pick", diff: d, cat: "locate",
        prompt: typed ? [night ? "夜间卫星侦察：这片区域主要属于哪个国家？" : "卫星侦察：这片区域（中心）属于哪个国家？", night ? "Night recon: which country is this mostly?" : "Satellite recon: which country is at the centre of this view?"] : [night ? "夜间卫星侦察：这是哪里？" : "卫星侦察：这是哪里？", night ? "Night recon: where is this?" : "Satellite recon: where is this?"],
        visual: { k: "img", url: gibsUrl(frame43(L.b, 0.05), night), alt: ["卫星图", "Satellite image"], credit: SAT_CREDIT, link: "https://earthobservatory.nasa.gov/features/BlueMarble", ratio: 0.75, night },
        options: typed ? undefined : shuffle([L, ...others], rng).map(x => ({ id: "L:" + x.id, label: [x.zh, x.en] as Tx })), answer: typed ? L.c : "L:" + L.id, valid: [L.c, ...(L.alt || [])], index: typed ? "country" : undefined,
        explain: [`${L.zh}（${C.zh}）。${L.fact[0]}`, `${L.en} (${C.en}). ${L.fact[1]}`], src: SRC.sat, mastery: [{ id: L.c, cat: "locate" }] };
    }
    const c = pick(pool(b, d, x => !!b.feat[x.id] && x.area > (d >= 4 ? 8000 : 25000)), rng); const f = b.feat[c.id];
    const [[w, s], [e, n]] = geoBounds(f.g as any) as [[number, number], [number, number]];
    if (!(e > w) || e - w > 70 || n - s > 50) return null; // antimeridian or continent-sized: no useful frame
    const night = d >= 4 && rng() < 0.35; const typed = d >= 4;
    return { type: "sat", kind: typed ? "type" : "pick", diff: d, cat: "locate", prompt: [night ? "夜间卫星侦察（无国界）：画面中央是哪个国家？" : "卫星侦察（无国界）：画面中央是哪个国家？", night ? "Night recon (no borders): which country fills the centre?" : "Satellite recon (no borders): which country fills the centre?"],
      visual: { k: "img", url: gibsUrl(frame43([w, s, e, n], d >= 3 ? 0.1 : 0.4), night), alt: ["卫星图", "Satellite image"], credit: SAT_CREDIT, link: "https://earthobservatory.nasa.gov/features/BlueMarble", ratio: 0.75, night },
      options: typed ? undefined : opts(b, [c.id, ...distract(b, c.id, 3, rng, d, c.borders)], rng), answer: c.id, valid: [c.id], index: "country",
      explain: [`${c.zh}。`, `${c.en}.`], src: SRC.sat, mastery: [{ id: c.id, cat: "locate" }] };
  },
};

export function makeQ(type: QType, b: Bank, rng: Rng, d: number): Q {
  for (let i = 0; i < 12; i++) { const q = G[type](b, rng, Math.max(1, Math.min(5, d))); if (q) return q; }
  return G.flag(b, rng, d)!;
}
export const ALL_TYPES = Object.keys(G) as QType[];

// ---------------- traits for 寻找共同点 / 地图排雷 ----------------
export interface Trait { key: string; label: Tx; test: (c: Country) => boolean; cat: Cat; src: string; sweep?: boolean }
const TCACHE = new WeakMap<Bank, Trait[]>();
export function traitList(b: Bank): Trait[] {
  const hit = TCACHE.get(b); if (hit) return hit;
  const t = (id: string) => b.traits[id];
  const L: Trait[] = [
    { key: "landlocked", label: ["是内陆国", "landlocked"], test: c => c.landlocked, cat: "nature", src: "countries", sweep: true },
    { key: "island", label: ["是没有陆地邻国的岛国", "island nations without land borders"], test: c => !!t(c.id)?.island, cat: "nature", src: "countries", sweep: true },
    { key: "dlock", label: ["是双重内陆国", "doubly landlocked"], test: c => !!t(c.id)?.dlock, cat: "nature", src: "countries" },
    { key: "eq", label: ["领土跨越赤道", "crossed by the Equator"], test: c => !!t(c.id)?.eq, cat: "nature", src: "geometry", sweep: true },
    { key: "pm", label: ["领土跨越本初子午线", "crossed by the Prime Meridian"], test: c => !!t(c.id)?.pm, cat: "nature", src: "geometry", sweep: true },
    { key: "south", label: ["位于南半球（中心点）", "in the Southern Hemisphere (centre point)"], test: c => !!t(c.id)?.south, cat: "nature", src: "geometry" },
  ];
  const curCount: Record<string, number> = {}; for (const c of b.meta.countries) for (const k of t(c.id)?.cur || []) curCount[k] = (curCount[k] || 0) + 1;
  const CURZH: Record<string, string> = { EUR: "欧元", USD: "美元", XOF: "西非法郎", XAF: "中非法郎", XCD: "东加勒比元", AUD: "澳元", INR: "印度卢比", GBP: "英镑", CHF: "瑞士法郎", NZD: "新西兰元", ZAR: "南非兰特" };
  for (const [k, n] of Object.entries(curCount)) if (n >= 4) L.push({ key: "cur:" + k, label: [`使用${CURZH[k] || b.curNames[k] || k}（${k}）`, `use the ${b.curNames[k] || k} (${k})`], test: c => (t(c.id)?.cur || []).includes(k), cat: "econ", src: "currency", sweep: n <= 26 });
  const langCount: Record<string, number> = {}; for (const c of b.meta.countries) for (const l of c.langs) langCount[l] = (langCount[l] || 0) + 1;
  const LZH: Record<string, string> = { English: "英语", French: "法语", Spanish: "西班牙语", Arabic: "阿拉伯语", Portuguese: "葡萄牙语", German: "德语", Russian: "俄语", Swahili: "斯瓦希里语", Italian: "意大利语", Dutch: "荷兰语", Malay: "马来语", Serbian: "塞尔维亚语", Turkish: "土耳其语", Persian: "波斯语", Chinese: "汉语", Greek: "希腊语", Tamil: "泰米尔语", Hindi: "印地语", Kongo: "刚果语", Swedish: "瑞典语" };
  for (const [l, n] of Object.entries(langCount)) if (n >= 4 && LZH[l]) L.push({ key: "lang:" + l, label: [`以${LZH[l]}为官方语言之一`, `have ${l} as an official language`], test: c => c.langs.includes(l), cat: "describe", src: "countries", sweep: n <= 26 });
  TCACHE.set(b, L); return L;
}

// ---------------- grading ----------------
export function grade(b: Bank, q: Q, r: Resp): Grade {
  switch (q.kind) {
    case "pick": { const ok = r.pick === q.answer; const pen = q.type === "slice" ? Math.min(0.6, (r.hints || 0) * 0.2) : 0; return { ok, score: ok ? 1 - pen : 0 }; }
    case "type": {
      const t = (r.text || "").trim(); if (!t) return { ok: false, score: 0 };
      if (q.type === "longName") { const ok = q.valid!.includes(normalize(t)); return { ok, score: ok ? 1 : 0 }; }
      let id: string | undefined;
      if (q.index === "admin1") { const u = (b.admin1?.[q.admin!] || []).find(x => [x.en, x.zh, ...x.alt].filter(Boolean).some(n => normalize(n) === normalize(t) || normalize(n).replace(/(省|市|自治区|州|县|特别行政区|维吾尔|壮族|回族)$/g, "") === normalize(t).replace(/(省|市|自治区|州|县|特别行政区)$/g, ""))); id = u?.id; }
      else id = indexes(b)[q.index === "capital" ? "capital" : "country"].lookup(t);
      const ok = !!id && q.valid!.includes(id) && !(q.used || []).includes(id);
      return { ok, score: ok ? 1 : 0 };
    }
    case "latlon": case "pin": {
      if (!r.ll || !q.pinLL) return { ok: false, score: 0 };
      const km = distanceKm(r.ll, q.pinLL); const [full, zero] = q.tol || [100, 2000];
      // full marks inside `full`; 1 → 0.25 by `zero`; then a long tail down to 0.02 at the antipode — never 0.
      const score = km <= full ? 1 : km <= zero ? 1 - 0.75 * (km - full) / (zero - full) : Math.max(0.02, 0.02 + 0.23 * (20040 - km) / Math.max(1, 20040 - zero));
      return { ok: score >= 0.5, score: Math.round(score * 1000) / 1000, note: [`误差 ${km.toFixed(1)} km`, `Error ${km.toFixed(1)} km`] };
    }
    case "order": {
      const o = q.order!; const truth = o.ids.map((id, i) => [id, o.values[i]] as const).sort((a, z) => z[1] - a[1]).map(x => x[0]);
      const got = r.order || []; let conc = 0, tot = 0;
      for (let i = 0; i < truth.length; i++) for (let j = i + 1; j < truth.length; j++) { tot++; if (got.indexOf(truth[i]) < got.indexOf(truth[j])) conc++; }
      const score = tot ? conc / tot : 0; return { ok: score === 1, score: Math.round(score * 1000) / 1000 };
    }
    case "sweep": {
      const s = q.sweep!; const f = new Set((r.found || []).filter(x => s.valid.includes(x)));
      const score = f.size / s.valid.length * Math.max(0, 1 - (r.errors || 0) * 0.1);
      return { ok: f.size === s.valid.length && (r.errors || 0) < s.lives, score: Math.round(score * 1000) / 1000 };
    }
    case "route": {
      const M = by(b); const p = r.path || []; const R = q.route!;
      const full = [R.from, ...p.filter(x => x !== R.from)];
      let valid = full.length >= 2 && full[full.length - 1] === R.to;
      for (let i = 1; i < full.length && valid; i++) if (!M[full[i - 1]]?.borders.includes(full[i])) valid = false;
      if (!valid) return { ok: false, score: 0, note: ["路线不连续或没有到达终点", "Route broken or incomplete"] };
      const steps = full.length - 1; const score = Math.min(1, R.shortest / steps);
      return { ok: true, score: Math.round(score * 1000) / 1000, note: [`${steps} 步（最短 ${R.shortest}）`, `${steps} steps (shortest ${R.shortest})`] };
    }
  }
}

// ---------------- small utils ----------------
export function fmtLL([lon, lat]: LonLat) { return `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`; }
const yr = (y: number, lang: "zh" | "en") => (y < 0 ? (lang === "zh" ? `公元前 ${-y} 年` : `${-y} BC`) : lang === "zh" ? `${y} 年` : `AD ${y}`);
function fmtV(k: string, v: number, lang: "zh" | "en") {
  if (k === "pop") return lang === "zh" ? `${(v / 1e4).toFixed(0)}万` : `${(v / 1e6).toFixed(1)}M`;
  if (k === "area") return `${Math.round(v).toLocaleString()} km²`;
  if (k === "lat") return `${v.toFixed(1)}°`;
  if (k === "gdppc") return `$${Math.round(v).toLocaleString()}`;
  return String(v);
}
const groupBy = <T,>(a: T[], f: (x: T) => string) => a.reduce((m, x) => { (m[f(x)] ||= []).push(x); return m; }, {} as Record<string, T[]>);
export function bfs(M: Record<string, Country>, from: string): Record<string, number> {
  const d: Record<string, number> = { [from]: 0 }; const q = [from];
  while (q.length) { const x = q.shift()!; for (const y of M[x]?.borders || []) if (M[y] && d[y] === undefined) { d[y] = d[x] + 1; q.push(y); } }
  return d;
}
export function path(M: Record<string, Country>, from: string, to: string): string[] {
  const prev: Record<string, string> = {}; const q = [from]; const seen = new Set([from]);
  while (q.length) { const x = q.shift()!; if (x === to) break; for (const y of M[x]?.borders || []) if (M[y] && !seen.has(y)) { seen.add(y); prev[y] = x; q.push(y); } }
  const out = [to]; while (out[0] !== from && prev[out[0]]) out.unshift(prev[out[0]]); return out;
}
