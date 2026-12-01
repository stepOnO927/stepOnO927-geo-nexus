// CLASSIC II §04–09: 18 major ranks × 5 divisions = 90 divisions, Classic Rank Points (CRP),
// promotion protection, major-rank floors, promotion exams, and 90 first-time rewards.
// Pure module — the UI stores ClassicState in the main profile; rewards are applied to the
// GDP WARS save by applyRankReward (engine side) exactly once per reward id.
import type { QType } from "./questions";

export type Tx = [string, string];
export interface Major {
  id: string; name: Tx; kind: "fictional" | "modern" | "historical" | "original"; color: string; color2: string; motif: string;
  theme: string; // promotion-scene background key
  thr: number;   // CRP needed per division in this major
  exam?: { name: Tx; types: QType[]; diff: number; pass: number };
  boss: { id: string; name: Tx; phases: QType[][]; hp: number; diff: number };
}
const M = (id: string, zh: string, en: string, kind: Major["kind"], color: string, color2: string, motif: string, theme: string, thr: number, boss: Major["boss"], exam?: Major["exam"]): Major => ({ id, name: [zh, en], kind, color, color2, motif, theme, thr, boss, exam });
export const MAJORS: Major[] = [
  M("penguin", "企鹅王国", "Penguin Kingdom", "fictional", "#7fc8f8", "#e8f7ff", "🐧", "ice", 100, { id: "X_PENGK", name: ["企鹅国王", "Penguin King"], phases: [["flag"], ["capital", "flag"]], hp: 300, diff: 1 }),
  M("polar", "北极熊共和国", "Polar Bear Republic", "fictional", "#cfe8ff", "#ffffff", "🐻‍❄️", "arctic", 150, { id: "X_POLAR", name: ["北极熊总统", "President Polar Bear"], phases: [["flag", "shape"], ["mapName", "capital"]], hp: 400, diff: 1 }),
  M("malta", "马耳他", "Malta", "modern", "#cf142b", "#f5f5f5", "✠", "harbour", 200, { id: "MLT", name: ["马耳他骑士", "Knight of Malta"], phases: [["flag", "capital"], ["mapName", "shape"]], hp: 500, diff: 2 },
    { name: ["欧洲与地中海", "Europe & the Mediterranean"], types: ["mapName", "capital", "flag", "shape"], diff: 2, pass: 0.7 }),
  M("yugo", "南斯拉夫", "Yugoslavia", "historical", "#2a4fa0", "#d6283a", "★", "balkans", 260, { id: "X_YUGO", name: ["联邦委员会", "Federal Council"], phases: [["hist", "flag"], ["border", "mapName"]], hp: 600, diff: 2 },
    { name: ["巴尔干与历史地图", "The Balkans & historical maps"], types: ["hist", "border", "mapName", "flag"], diff: 2, pass: 0.7 }),
  M("albania", "阿尔巴尼亚", "Albania", "modern", "#e41e20", "#1b1b1b", "🦅", "mountain", 330, { id: "ALB", name: ["山鹰守卫", "Eagle Warden"], phases: [["mapName", "border"], ["capital", "shape"]], hp: 700, diff: 2 }),
  M("morocco", "摩洛哥", "Morocco", "modern", "#c1272d", "#006233", "✪", "desert", 410, { id: "MAR", name: ["商队首领", "Caravan Chief"], phases: [["mapName", "flag"], ["common", "coords"]], hp: 800, diff: 3 },
    { name: ["非洲国家与自然地理", "African countries & physical geography"], types: ["mapName", "flag", "common", "coords", "capital"], diff: 3, pass: 0.7 }),
  M("kazakh", "哈萨克斯坦", "Kazakhstan", "modern", "#00afca", "#fec50c", "☀", "steppe", 500, { id: "KAZ", name: ["草原雄鹰", "Steppe Eagle"], phases: [["coords", "mapName"], ["coordsRev", "route"]], hp: 900, diff: 3 },
    { name: ["中亚国家与世界坐标", "Central Asia & world coordinates"], types: ["coords", "coordsRev", "mapName", "route"], diff: 3, pass: 0.65 }),
  M("austria", "奥地利", "Austria", "modern", "#ed2939", "#ffffff", "♪", "vienna", 600, { id: "C_VIE", name: ["维也纳指挥家", "Viennese Conductor"], phases: [["sort", "capital"], ["admin1", "mapName"]], hp: 1000, diff: 3 }),
  M("swiss", "瑞士", "Switzerland", "modern", "#d52b1e", "#ffffff", "✚", "alps", 710, { id: "CHE", name: ["钟表银行家", "Watch Banker"], phases: [["capital", "sort"], ["common", "admin1"]], hp: 1100, diff: 3 },
    { name: ["欧洲行政区、经济地理与山脉", "European regions, economic geography & mountains"], types: ["admin1", "sort", "common", "capital"], diff: 3, pass: 0.7 }),
  M("singapore", "新加坡", "Singapore", "modern", "#ef3340", "#ffffff", "🦁", "marina", 830, { id: "SGP", name: ["狮城港务长", "Lion City Harbourmaster"], phases: [["sort", "coords"], ["memory", "border"]], hp: 1200, diff: 4 }),
  M("japan", "日本", "Japan", "modern", "#bc002d", "#ffffff", "●", "tokyo", 960, { id: "JPN", name: ["新干线司令", "Shinkansen Commander"], phases: [["admin1", "flag"], ["mapName", "coords"]], hp: 1300, diff: 4 },
    { name: ["亚洲行政区、世界国旗与城市定位", "Asian regions, world flags & city location"], types: ["admin1", "flag", "flagSpot", "coordsRev", "capital"], diff: 4, pass: 0.7 }),
  M("geremp", "德意志帝国", "German Empire", "historical", "#3d3d3d", "#d4a017", "✠", "industrial", 1100, { id: "X_GEREMP", name: ["工业大臣", "Minister of Industry"], phases: [["hist", "era"], ["admin1", "border"]], hp: 1400, diff: 4 }),
  M("britemp", "大英帝国", "British Empire", "historical", "#012169", "#c8102e", "♔", "harbour", 1250, { id: "X_BRIT", name: ["海运总督", "Admiral of Trade"], phases: [["hist", "coords"], ["route", "flagSpot"]], hp: 1500, diff: 4 }),
  M("rome", "罗马帝国", "Roman Empire", "historical", "#8b1a1a", "#e2b33c", "🦅", "forum", 1410, { id: "ROM", name: ["罗马执政官", "Roman Consul"], phases: [["hist", "era"], ["coords", "border"], ["hist", "mapName"]], hp: 1700, diff: 5 },
    { name: ["古代历史地图与地中海地理", "Ancient maps & Mediterranean geography"], types: ["hist", "era", "mapName", "border"], diff: 5, pass: 0.7 }),
  M("han", "大汉帝国", "Han Empire", "historical", "#a3201c", "#111111", "龍", "silkroad", 1580, { id: "HAN", name: ["丝路都护", "Protector of the Silk Road"], phases: [["hist", "route"], ["coords", "admin1"], ["era", "sort"]], hp: 1900, diff: 5 }),
  M("union", "世界联合体", "World Union", "original", "#2f8fd8", "#ffffff", "🕊", "assembly", 1760, { id: "X_UN", name: ["世界联合体秘书长", "Secretary of the World Union"], phases: [["common", "flagSpot"], ["sort", "border"], ["sweep", "describe"]], hp: 2100, diff: 5 }),
  M("earth", "地球管理员", "Earth Administrator", "original", "#1fa36b", "#2b6cd6", "🌍", "graticule", 1950, { id: "X_EARTH", name: ["地球本人", "Earth Itself"], phases: [["flag", "capital", "shape"], ["coords", "hist", "admin1"], ["route", "sweep", "common"]], hp: 2400, diff: 5 },
    { name: ["全球政治、自然与历史地理综合", "Global political, physical & historical geography"], types: ["mapName", "hist", "coords", "common", "admin1", "border", "sort"], diff: 5, pass: 0.75 }),
  M("galaxy", "银河制图师", "Galactic Cartographer", "original", "#2a1a5e", "#b48cff", "✦", "space", 2150, { id: "X_ISS", name: ["国际空间站", "International Space Station"], phases: [["coordsRev", "flagSpot", "admin1"], ["hist", "route", "sweep"], ["memory", "border", "longName"]], hp: 2800, diff: 5 },
    { name: ["最高难度综合挑战", "The ultimate mixed challenge"], types: ["coordsRev", "flagSpot", "admin1", "hist", "route", "sweep", "border", "memory", "longName"], diff: 5, pass: 0.75 }),
];
export const ROMAN = ["V", "IV", "III", "II", "I"];
export const DIVS = MAJORS.length * 5; // 90
export const majorOf = (div: number) => MAJORS[Math.floor(div / 5)];
export const subOf = (div: number) => ROMAN[div % 5];
export const divName = (div: number, lang: "zh" | "en") => `${majorOf(div).name[lang === "zh" ? 0 : 1]} ${subOf(div)}`;
export const thrOf = (div: number) => majorOf(div).thr;
/** Expected performance at a division: rises from 0.40 (Penguin V) to 0.90 (Galactic I). */
export const expected = (div: number) => 0.4 + 0.5 * (div / (DIVS - 1));
export const CRP = { K: 0.65, lossRate: 0.5, protectMatches: 2, minGainOnWin: 3 };

/** Ranked match difficulty and question mix grow with the division. */
export function rankedSpec(div: number): { diff: number; count: number; types: QType[] } {
  const m = Math.floor(div / 5);
  const diff = m <= 1 ? 1 : m <= 4 ? 2 : m <= 8 ? 3 : m <= 12 ? 4 : 5;
  const base: QType[] = ["flag", "capital", "shape", "mapName"];
  const mid: QType[] = ["coords", "sort", "common", "border", "hist", "flagSpot", "describe", "slice"];
  const high: QType[] = ["admin1", "era", "route", "sweep", "coordsRev", "memory", "chain"];
  const types = m <= 1 ? base : m <= 5 ? [...base, ...mid.slice(0, 4)] : m <= 9 ? [...base, ...mid] : [...base, ...mid, ...high];
  return { diff, count: m <= 4 ? 10 : m <= 12 ? 12 : 15, types };
}

// ---------------- state ----------------
export interface ClassicState {
  div: number; crp: number; peak: number; protect: number; matches: number; wins: number;
  examPending?: number;                 // index of the major whose exam unlocks promotion
  exams: Record<string, number>;        // major id → passed timestamp
  bosses: Record<string, number>;       // major id → defeated count
  claimed: Record<string, number>;      // reward id → timestamp (first-time only, never reset by demotion)
  log: { at: number; delta: number; div: number; p: number; src: string }[];
}
export const newClassic = (): ClassicState => ({ div: 0, crp: 0, peak: 0, protect: 0, matches: 0, wins: 0, exams: {}, bosses: {}, claimed: {}, log: [] });

/** Performance 0..~1.15 from graded answers: difficulty-weighted accuracy, speed bonus, streak bonus. */
export function performance(items: { score: number; diff: number; ms?: number; limitMs?: number }[]): number {
  if (!items.length) return 0;
  let w = 0, s = 0, streak = 0, best = 0;
  for (const it of items) {
    const wt = 0.6 + 0.2 * it.diff; w += wt;
    const speed = it.score > 0 && it.ms !== undefined && it.limitMs ? Math.max(0, 1 - it.ms / it.limitMs) * 0.1 : 0;
    s += wt * it.score * (0.9 + 0.04 * it.diff + speed); // harder questions are worth more than their weight alone
    streak = it.score >= 0.99 ? streak + 1 : 0; best = Math.max(best, streak);
  }
  return Math.min(1.15, s / w + Math.min(0.05, best * 0.005));
}
/** Opponent adjustment for duels: beating a stronger opponent counts for more. */
export const duelPerformance = (won: boolean, myAcc: number, oppRating: number, myRating: number) => Math.max(0, Math.min(1.15, myAcc * 0.8 + (won ? 0.2 : 0) + (oppRating - myRating) / 4000));

export type Source = "ranked" | "duel" | "exam" | "special" | "practice" | "custom" | "daily";
/** Only official sources can move CRP; practice, custom and daily never do. */
export const COUNTS_FOR_RANK: Record<Source, boolean> = { ranked: true, duel: true, exam: false, special: true, practice: false, custom: false, daily: false };

export interface Outcome { delta: number; promoted: number[]; demoted: boolean; examGate?: number; protectedLoss?: boolean }
/** Apply one official result. Mutates state; returns what happened (promotions can chain). */
export function applyResult(st: ClassicState, p: number, src: Source, now = Date.now()): Outcome {
  const out: Outcome = { delta: 0, promoted: [], demoted: false };
  if (!COUNTS_FOR_RANK[src]) return out;
  st.matches++;
  const e = expected(st.div); const thr = thrOf(st.div);
  let delta = Math.round(thr * CRP.K * (p - e));
  if (p >= e && delta < CRP.minGainOnWin) delta = CRP.minGainOnWin;
  if (delta < 0) delta = Math.round(delta * CRP.lossRate);
  if (delta > 0) st.wins++;
  out.delta = delta;
  st.crp += delta;
  // losses: promotion protection, then the major-rank floor
  if (st.crp < 0) {
    const floor = Math.floor(st.div / 5) * 5;
    if (st.protect > 0 || st.div === floor) { out.protectedLoss = true; st.crp = 0; }
    else { st.div--; st.crp = Math.max(0, thrOf(st.div) + st.crp); out.demoted = true; }
  }
  if (st.protect > 0) st.protect--;
  // gains: promote (possibly several times), stopping at an exam gate
  while (st.div < DIVS - 1 && st.crp >= thrOf(st.div)) {
    const next = st.div + 1;
    const gate = next % 5 === 0 ? MAJORS[next / 5].exam : undefined;
    if (gate && !st.exams[MAJORS[next / 5].id]) { st.crp = thrOf(st.div); st.examPending = next / 5; out.examGate = next / 5; break; }
    st.crp -= thrOf(st.div); st.div = next; st.protect = CRP.protectMatches; out.promoted.push(next);
  }
  if (st.div === DIVS - 1) st.crp = Math.max(0, st.crp); // top rank: CRP keeps counting as prestige
  st.peak = Math.max(st.peak, st.div);
  st.log.unshift({ at: now, delta, div: st.div, p: Math.round(p * 1000) / 1000, src }); st.log = st.log.slice(0, 50);
  return out;
}
/** Promotion exam: passing opens the gate (and promotes if the CRP is already there). Failing keeps all CRP. */
export function applyExam(st: ClassicState, major: number, score: number): { passed: boolean; promoted: number[] } {
  const m = MAJORS[major]; if (!m.exam) return { passed: false, promoted: [] };
  if (score < m.exam.pass) return { passed: false, promoted: [] };
  st.exams[m.id] = Date.now(); const promoted: number[] = [];
  if (st.examPending === major) {
    st.examPending = undefined;
    if (st.div === major * 5 - 1 && st.crp >= thrOf(st.div)) { st.crp = 0; st.div = major * 5; st.protect = CRP.protectMatches; promoted.push(st.div); st.peak = Math.max(st.peak, st.div); }
  }
  return { passed: true, promoted };
}

// ---------------- rewards (90 divisions) ----------------
export type Reward =
  | { k: "gems"; n: number } | { k: "gold"; n: number } | { k: "mats"; n: number } | { k: "talisman"; n: number }
  | { k: "asset"; id: string; n: number } | { k: "gear"; id: string } | { k: "shards"; id: string; n: number } | { k: "hero"; id: string }
  | { k: "civ"; id: string } | { k: "civShards"; id: string; n: number } | { k: "cosmetic"; id: string; name: Tx };
interface Tier { assets: [string, number][]; iii: Reward[]; ii: Reward[]; i: Reward[]; exclusive: Tx }
const T = (assets: [string, number][], iii: Reward[], ii: Reward[], i: Reward[], exclusive: Tx): Tier => ({ assets, iii, ii, i, exclusive });
const cos = (id: string, zh: string, en: string): Reward => ({ k: "cosmetic", id, name: [zh, en] });
export const TIER_REWARDS: Tier[] = [
  T([["seven", 20], ["corner", 10]], [{ k: "gear", id: "konbini" }], [{ k: "asset", id: "seven", n: 100 }, { k: "mats", n: 200 }], [{ k: "hero", id: "X_PENGK" }, cos("penguinHelper", "企鹅助手头像", "Penguin helper avatar")], ["企鹅王国角色、企鹅助手、7-Eleven（七点十一便利店）、南极探索材料", "Penguin Kingdom hero, penguin helper, convenience stores, Antarctic materials"]),
  T([["lawson", 20], ["family", 10]], [{ k: "gear", id: "umbrella" }], [{ k: "gear", id: "antarcticbase" }], [{ k: "hero", id: "X_POLAR" }, cos("polarAvatar", "北极熊头像", "Polar bear avatar")], ["北极熊共和国角色、极地科研站、冰原装备、北极熊头像", "Polar Bear Republic hero, polar research station, ice gear, avatar"]),
  T([["outlets", 10], ["dutyfree", 2]], [{ k: "shards", id: "MLT", n: 10 }], [{ k: "gear", id: "port" }], [{ k: "hero", id: "MLT" }, { k: "asset", id: "dutyfree", n: 10 }], ["马耳他角色、地中海港口、商业资源", "Malta hero, Mediterranean port, commercial resources"]),
  T([["walmart", 10], ["mcd", 30]], [{ k: "gear", id: "customsdoc" }], [{ k: "gear", id: "parthenon" }, cos("yugoMap", "1960 年历史地图收藏", "1960 historical map")], [{ k: "hero", id: "X_YUGO" }], ["南斯拉夫历史角色、巴尔干主题装备、历史地图收藏", "Yugoslavia (historical) hero, Balkan gear, historical map"]),
  T([["bunker", 20], ["ikea", 5]], [{ k: "gear", id: "shovel" }], [{ k: "asset", id: "bunker", n: 200 }], [{ k: "hero", id: "ALB" }], ["阿尔巴尼亚角色、山地装备、特殊防御设施（可堆叠地堡）", "Albania hero, mountain gear, stackable bunkers"]),
  T([["costco", 10], ["kfc", 30]], [{ k: "gear", id: "bazaar" }], [{ k: "gear", id: "souk" }, { k: "shards", id: "MAR", n: 30 }], [{ k: "hero", id: "MAR" }, { k: "shards", id: "MAR", n: 20 }], ["摩洛哥角色、沙漠商队、马拉喀什主题碎片（以摩洛哥碎片发放）", "Morocco hero, desert caravan, Marrakesh shards (as Morocco shards)"]),
  T([["hema", 20], ["walmart", 10]], [{ k: "gear", id: "cowboyhat" }], [{ k: "gear", id: "spaceport" }], [{ k: "hero", id: "KAZ" }, { k: "mats", n: 1500 }], ["哈萨克斯坦角色、草原装备、航天设施、探索资源", "Kazakhstan hero, steppe gear, spaceport, exploration resources"]),
  T([["starbucks", 50], ["intime", 5]], [{ k: "shards", id: "C_VIE", n: 20 }], [{ k: "gear", id: "opera" }], [{ k: "hero", id: "C_VIE" }, cos("waltz", "古典音乐胜利动作「华尔兹」", "Victory action: Waltz")], ["维也纳城市角色、古典音乐主题胜利动作", "Vienna city hero, classical-music victory action"]),
  T([["sams", 10], ["hanglung", 5]], [{ k: "gear", id: "watch" }], [{ k: "gear", id: "swissbank" }], [{ k: "hero", id: "CHE" }], ["瑞士角色、机械手表、金融保险柜", "Switzerland hero, mechanical watch, bank vault"]),
  T([["taikoo", 10], ["mixc", 10]], [{ k: "gear", id: "merlion" }], [{ k: "gear", id: "port" }, { k: "asset", id: "street", n: 5 }], [{ k: "hero", id: "SGP" }, { k: "gear", id: "marinabay" }], ["新加坡角色、滨海湾金沙、超级港口设施", "Singapore hero, Marina Bay Sands, super port"]),
  T([["seven", 500], ["family", 300]], [{ k: "gear", id: "hsrsword" }], [{ k: "gear", id: "hsr" }, { k: "gear", id: "skytree" }], [{ k: "hero", id: "JPN" }, { k: "hero", id: "C_TYO" }], ["日本角色、东京城市角色、高速铁路装备", "Japan hero, Tokyo city hero, high-speed rail gear"]),
  T([["ikea", 50], ["wanda", 20]], [{ k: "gear", id: "steel" }], [{ k: "gear", id: "chipfab" }, { k: "gear", id: "tesla" }], [{ k: "hero", id: "X_GEREMP" }], ["德意志帝国历史角色、工业套装、机械召唤物", "German Empire (historical) hero, industrial set, mechanical summons"]),
  T([["dutyfree", 20], ["outlets", 50]], [{ k: "gear", id: "container" }], [{ k: "gear", id: "lse" }, { k: "gear", id: "shipyard" }], [{ k: "hero", id: "X_BRIT" }, { k: "gear", id: "britishmuseum" }], ["大英帝国历史角色、贸易网络、历史海运装备", "British Empire (historical) hero, trade network, historical shipping gear"]),
  T([["wanda", 100], ["mixc", 50]], [{ k: "gear", id: "romanshield" }], [{ k: "gear", id: "colosseum" }, { k: "civShards", id: "ROM", n: 40 }], [{ k: "civ", id: "ROM" }, cos("spqr", "SPQR 专属徽章", "SPQR insignia")], ["罗马文明助阵、罗马斗兽场、SPQR 专属装备（罗马盾牌）", "Roman civ, Colosseum, SPQR gear (Roman shield)"]),
  T([["expo", 10], ["hanglung", 50]], [{ k: "gear", id: "ledger" }], [{ k: "gear", id: "terracotta" }, { k: "civShards", id: "HAN", n: 40 }], [{ k: "civ", id: "HAN" }, { k: "civShards", id: "HAN", n: 30 }], ["大汉文明助阵、古代贸易装备、汉家铁骑技能材料", "Han civ, ancient trade gear, cavalry skill materials"]),
  T([["expo", 50], ["future", 5]], [{ k: "gear", id: "worldmap" }], [{ k: "gear", id: "gavel" }, { k: "asset", id: "expo", n: 100 }], [{ k: "hero", id: "X_UN" }], ["世界联合体特殊角色、国际会议大厅、全球协同装备", "World Union hero, assembly hall, global synergy gear"]),
  T([["dubaimall", 10], ["future", 20]], [{ k: "gear", id: "dish" }], [{ k: "gear", id: "everest" }, { k: "talisman", n: 1 }], [{ k: "hero", id: "X_EARTH" }, { k: "gear", id: "globe" }], ["EX 地球角色、地球仪终极武器、全球管理者主题", "EX Earth hero, Globe ultimate weapon, administrator theme"]),
  T([["dubaimall", 50], ["future", 100]], [{ k: "gear", id: "cern" }], [{ k: "gear", id: "spaceport" }, { k: "talisman", n: 2 }], [{ k: "hero", id: "X_ISS" }, cos("galaxyBadge", "银河制图师最高徽章 · 星际探索权限", "Galactic Cartographer badge · interstellar permit")], ["EX 国际空间站角色、宇宙地图装备、星际探索权限、最高段位徽章", "EX ISS hero, cosmic map gear, interstellar permit, top badge"]),
];
/** The full reward list for one division (V basic pack, IV assets & materials, III gear/shards, II rare items, I the headline unlock). */
export function rewardsFor(div: number): Reward[] {
  const m = Math.floor(div / 5), sub = div % 5, t = TIER_REWARDS[m];
  if (sub === 0) return [{ k: "gems", n: 80 + 40 * m }, { k: "gold", n: 30 + 15 * m }, { k: "mats", n: 100 + 60 * m }];
  if (sub === 1) return [...t.assets.map(([id, n]) => ({ k: "asset", id, n } as Reward)), { k: "mats", n: 200 + 100 * m }];
  if (sub === 2) return t.iii;
  if (sub === 3) return t.ii;
  return t.i;
}
export const rewardId = (div: number) => `rank:${div}`;
/** Divisions newly reached and not yet claimed (first-time only — demotion and re-promotion never repeat). */
export function claimable(st: ClassicState): number[] { const out: number[] = []; for (let d = 0; d <= st.peak; d++) if (!st.claimed[rewardId(d)]) out.push(d); return out; }
export function markClaimed(st: ClassicState, div: number, now = Date.now()): boolean { const id = rewardId(div); if (st.claimed[id] || div > st.peak) return false; st.claimed[id] = now; return true; }
