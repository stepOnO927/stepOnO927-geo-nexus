// GDP WARS game state + systems (pure functions over a Save; UI calls these).
import { CITY_CHARS, CIVS, FORMATIONS, BOSS_PHASES, type CityCharDef, type CivDef } from "./content2";
import { TECH_BY, EVENTS, EVENT_PERIOD_MS, HIDDEN, ERA, SETS } from "./metadata";
import { LIMITED } from "./content6";
import { SPECIALS, RANK_ONLY } from "./content7";
import { DEFAULT_TACTICS, type Tactics } from "./war";
import { CFG, RARITIES, stageScale, type Rarity } from "./config";
import { HEROES, LANDMARKS, WEAPONS, MONSTERS, BOSSES, GACHA_WEAPON_IDS, CAT_SLOT, SUB_POOL, SUB_RANGE, type HeroDef, type GearDef, type Econ, type Slot, type BossDef } from "./content";
import { Battle, fighter, finalize, type Fighter, type ModMap, type Final } from "./combat";
import { mulberry32, type Rng } from "../core/rng";
import { cleanAssets, assetRates, addAsset } from "./assets";
import { parseBody, makeCandidate, drawingShape, judge, type Pt, type Shape, type Verdict } from "./talisman";

// ---------------- save model ----------------
export type District = "res" | "com" | "ind" | "fin" | "tour" | "trans" | "sci" | "pub";
export const DISTRICTS: District[] = ["res", "com", "ind", "fin", "tour", "trans", "sci", "pub"];
export interface GearInst { uid: string; id: string; lvl: number; subs: [string, number][] }
export interface HeroInst { id: string; level: number; stars: number; shards: number }
export interface CityState { en: string; zh: string; ll: [number, number]; kind: string; d: Record<District, number> }
export interface Loadout { core?: string; weapon?: string; defense?: string; plaza: string[]; special?: string; acc1?: string; acc2?: string }
export interface PullRec { pool: Pool; id: string; rarity: Rarity; at: number }
export type Pool = "hero" | "landmark" | "weapon" | "city" | "civ";
export interface Save {
  v: 1 | 2; seed: number; rng: number; created: number; lastSeen: number; playSeconds: number;
  country: string; leader: string;
  res: { gdp: number; treasury: number; gold: number; kp: number; mats: number; gems: number };
  gemDay?: string; gemsEarned?: number;
  /** backpack: consumable items by id (e.g. talisman = 鬼画符) */
  items: Record<string, number>;
  /** CLASSIC II: unlimited commercial asset library (BigInt counts as decimal strings) */
  assets: Record<string, string>; assetBrand?: "orig" | "real"; assetSeen?: Record<string, number>;
  /** CLASSIC II: classic-rank rewards already claimed (reward ids) — first-time only */
  rankClaimed?: Record<string, number>; cosmetics?: Record<string, number>;
  heroes: Record<string, HeroInst>; gear: GearInst[]; equip: Record<string, Loadout>; uidSeq: number;
  stage: number; wave: number; maxStage: number; autoPush: boolean; retreatUntil: number;
  cities: CityState[]; routes: [number, number][];
  bosses: Record<string, { charges: number; next: number; level: number; wins: number }>;
  pity: Record<Pool, { sinceTop: number; total: number; sinceSSR: number }>; history: PullRec[];
  worldHours: number; overtaken: string[]; titles: string[]; trophies: string[];
  kpSynced: number; linked: string[]; cosmetics: { owned: string[]; worn?: string };
  rate: { t: number; g: number }; // rolling treasury/gdp per second (for offline gains)
  stats: { kills: number; elites: number; bossWins: number; races: number; raceWins: number; pulls: number };
  // ---- UPDATE II (save v2) ----
  team: TeamCfg; presets: { name: string; team: TeamCfg }[]; skillRoute: Record<string, string>;
  civs: Record<string, { shards: number; awakened: boolean }>; cityShards: Record<string, number>; tactics: Tactics;
  // ---- WORLD STAGES ----
  scenes: Record<string, { wins: number; best: number; train?: number }>; eggs: string[]; chapterSeen: number;
  gfx: { quality: "high" | "med" | "low"; shake: boolean; destruction: boolean; music: boolean };
  // ---- long-term systems (meta.ts) ----
  tech: string[]; expeditions: { hero: string; place: string; start: number; end: number }[]; placesDone: Record<string, number>;
  artifacts: string[]; news: { t: number; key: string; a: (string | number)[] }[]; hidden: string[]; tutorial: number; era: number; locked: string[];
}

export interface TeamCfg { slots: (string | null)[]; formation: string; civ: string | null }
export const SAVE_KEY = "geonexus.gdp.v1"; // key kept so v1 saves are found and migrated in place
export const CITY_SHARDS_TO_RECRUIT = 30;
// bosses added with phases only: give the legacy single-phase fighter its moves from phase 1
for (const b of BOSSES) if (!b.moves.length) b.moves = (BOSS_PHASES[b.id]?.[0].moves || []).map(m => ({ type: m.type === "volley" ? "barrage" : m.type === "lanes" ? "slam" : m.type, name: m.name, mult: m.mult, hits: m.hits })) as any;
/** City characters are registered as heroes so levels, stars, gear and the skill tree work for them unchanged. */
export const CITY = Object.fromEntries(CITY_CHARS.map(c => [c.id, c])) as Record<string, CityCharDef>;
export const CIV = Object.fromEntries(CIVS.map(c => [c.id, c])) as Record<string, CivDef>;
export function cityHeroDef(c: CityCharDef): HeroDef {
  return { id: c.id, rarity: c.rarity, title: c.title, build: c.build, base: { atk: 12, hp: c.hp, def: c.def, spd: 1, crit: 0.05, critDmg: 1.5, acc: 1, ...c.extra }, grade: c.grade,
    normal: { name: ["城市旗弹", "City shot"], mult: 1 }, passive: { name: c.passive.name, desc: c.passive.desc, mods: c.passive.mods },
    active: { name: c.active.name, desc: c.active.desc, cd: c.active.cd, fx: c.active.fx as any }, ult: { name: c.ult.name, desc: c.ult.desc, fx: c.ult.fx as any },
    weak: ["城市角色：数据为城市人口与所属国家/地区人均 GDP（口径见数据说明）。", "City character: city population + national/territory GDP per capita (see data notes)."], anim: c.anim };
}
export const STARTERS = HEROES.filter(h => h.starter).map(h => h.id);
export const HERO = Object.fromEntries([...HEROES, ...CITY_CHARS.map(cityHeroDef), ...HIDDEN.map(h => h.hero), ...LIMITED.map(l => l.hero), ...SPECIALS.map(x => x.hero)].map(h => [h.id, h])) as Record<string, HeroDef>;
export const GEAR = Object.fromEntries([...LANDMARKS, ...WEAPONS].map(g => [g.id, g])) as Record<string, GearDef>;
export const BOSS = Object.fromEntries(BOSSES.map(b => [b.id, b])) as Record<string, BossDef>;

export interface WorldData { countries: Record<string, { gdp: number; gdpYear: number; cities: { en: string; zh: string; pop: number; ll: [number, number]; kind: string }[] }>; bodies: Record<string, string>; bosses: Record<string, string>; faces: Record<string, [number, number, number]> }

export function newSave(starter: string, world: WorldData, seed = Date.now() % 2147483647, now = Date.now()): Save {
  const cities = world.countries[starter].cities.slice(0, 4).map(c => ({ en: c.en, zh: c.zh, ll: c.ll, kind: c.kind, d: Object.fromEntries(DISTRICTS.map(k => [k, 0])) as Record<District, number> }));
  const s: Save = {
    v: 2, seed, rng: seed, created: now, lastSeen: now, playSeconds: 0, country: starter, leader: starter,
    res: { gdp: Math.max(40, world.countries[starter].gdp), treasury: 200, gold: 10, kp: 0, mats: 0, gems: CFG.gems.start }, items: { talisman: 1 }, assets: {}, assetBrand: "orig", assetSeen: {}, rankClaimed: {},
    heroes: { [starter]: { id: starter, level: 1, stars: 0, shards: 0 } }, gear: [], equip: { [starter]: { plaza: [] } }, uidSeq: 1,
    stage: 1, wave: 1, maxStage: 1, autoPush: true, retreatUntil: 0, cities, routes: [],
    bosses: Object.fromEntries(BOSSES.map(b => [b.id, { charges: 1, next: now + CFG.boss.refresh[b.kind] * 1000, level: 0, wins: 0 }])),
    pity: { hero: { sinceTop: 0, total: 0, sinceSSR: 0 }, landmark: { sinceTop: 0, total: 0, sinceSSR: 0 }, weapon: { sinceTop: 0, total: 0, sinceSSR: 0 }, city: { sinceTop: 0, total: 0, sinceSSR: 0 }, civ: { sinceTop: 0, total: 0, sinceSSR: 0 } }, history: [],
    worldHours: 0, overtaken: [], titles: [], trophies: [], kpSynced: -1, linked: [], cosmetics: { owned: [] },
    rate: { t: 0, g: 0 }, stats: { kills: 0, elites: 0, bossWins: 0, races: 0, raceWins: 0, pulls: 0 },
    team: { slots: [starter, null, null, null, null], formation: "2-3", civ: null }, presets: [], skillRoute: {}, civs: {}, cityShards: {}, tactics: { ...DEFAULT_TACTICS },
    scenes: {}, eggs: [], chapterSeen: 1, gfx: { quality: "high", shake: true, destruction: true, music: true },
    tech: [], expeditions: [], placesDone: {}, artifacts: [], news: [], hidden: [], tutorial: 0, era: 0, locked: [],
  };
  s.pity.city = { sinceTop: 0, total: 0, sinceSSR: 0 }; s.pity.civ = { sinceTop: 0, total: 0, sinceSSR: 0 };
  // starter kit: a convenience store + a ruler so every system is visible from minute one
  addGear(s, "konbini", mulberry32(seed)); addGear(s, "ruler", mulberry32(seed + 1));
  s.equip[starter] = { plaza: [s.gear[0].uid], weapon: s.gear[1].uid };
  return s;
}

/** Validates a parsed save; returns null if unusable (caller falls back to a new game). */
export function validate(x: any): Save | null {
  if (!x || (x.v !== 1 && x.v !== 2) || typeof x.country !== "string" || !HERO[x.leader] || !x.res || !isFinite(x.res.gdp)) return null;
  for (const k of ["gdp", "treasury", "gold", "kp", "mats"]) if (!isFinite(x.res[k]) || x.res[k] < 0) x.res[k] = 0;
  x.gear = (x.gear || []).filter((g: GearInst) => GEAR[g.id]);
  for (const b of BOSSES) if (!x.bosses?.[b.id]) (x.bosses ||= {})[b.id] = { charges: 1, next: Date.now(), level: 0, wins: 0 };
  return migrate(x);
}
/** v1 → v2: the single leader becomes slot 1 of a 5-person team; everything else is kept. */
export function migrate(x: any): Save {
  for (const id of Object.keys(x.heroes || {})) if (!HERO[id]) delete x.heroes[id];
  if (!x.heroes[x.leader]) x.leader = Object.keys(x.heroes)[0] || x.country;
  if (x.v === 1 || !x.team) x.team = { slots: [x.leader, null, null, null, null], formation: "2-3", civ: null };
  x.team.slots = Array.from({ length: 5 }, (_, i) => { const id = x.team.slots?.[i]; return id && x.heroes[id] ? id : null; });
  if (!x.team.slots.some(Boolean)) x.team.slots[0] = x.leader;
  if (!FORMATIONS.some(f => f.id === x.team.formation)) x.team.formation = "2-3";
  x.presets ||= []; x.skillRoute ||= {}; x.civs ||= {}; x.cityShards ||= {}; x.tactics ||= { ...DEFAULT_TACTICS };
  for (const id of Object.keys(x.civs)) if (!CIV[id]) delete x.civs[id];
  if (x.team.civ && !x.civs[x.team.civ]) x.team.civ = null;
  x.pity.city ||= { sinceTop: 0, total: 0, sinceSSR: 0 }; x.pity.civ ||= { sinceTop: 0, total: 0, sinceSSR: 0 };
  for (const k of Object.keys(x.pity)) x.pity[k].sinceSSR ??= 0;
  if (typeof x.res.gems !== "number") x.res.gems = CFG.gems.start; // gem currency introduced: one-time starting grant
  if (!x.items || typeof x.items !== "object") x.items = { talisman: 1 }; // backpack introduced: everyone gets one 鬼画符
  cleanAssets(x); x.rankClaimed ||= {};
  x.tech ||= []; x.expeditions ||= []; x.placesDone ||= {}; x.artifacts ||= []; x.news ||= []; x.hidden ||= []; x.tutorial ??= 99; x.era ||= 0; x.locked ||= [];
  for (const id of x.hidden) if (HERO[id] && !x.heroes[id]) { x.heroes[id] = { id, level: 1, stars: 0, shards: 0 }; x.equip[id] ||= { plaza: [] }; }
  x.scenes ||= {}; x.eggs ||= []; x.chapterSeen ||= Math.max(1, Math.ceil((x.maxStage || 1) / 12));
  x.gfx = { quality: "high", shake: true, destruction: true, music: true, ...(x.gfx || {}) };
  if (!["high", "med", "low"].includes(x.gfx.quality)) x.gfx.quality = "high";
  x.v = 2;
  return x as Save;
}
export const rngOf = (s: Save): Rng => { const r = mulberry32(s.rng); return () => { const v = r(); s.rng = (s.rng + 0x6d2b79f5) >>> 0; return v; }; };

// ---------------- gear ----------------
export function addGear(s: Save, id: string, rng: Rng): GearInst {
  const def = GEAR[id];
  const pool = SUB_POOL[def.cat === "weapon" ? "weapon" : def.cat];
  const n = CFG.rarity.subCount[def.rarity];
  const subs: [string, number][] = [];
  const mult = Math.sqrt(CFG.rarity.gearMult[def.rarity]);
  for (let i = 0; i < n; i++) {
    const k = pool[Math.floor(rng() * pool.length)];
    const [lo, hi] = SUB_RANGE[k];
    subs.push([k, +((lo + rng() * (hi - lo)) * mult).toFixed(4)]);
  }
  const g = { uid: `g${s.uidSeq++}`, id, lvl: 0, subs };
  s.gear.push(g); return g;
}
export const slotOf = (id: string): Slot => (GEAR[id].cat === "weapon" ? "weapon" : CAT_SLOT[GEAR[id].cat as keyof typeof CAT_SLOT]);
export function plazaSlots(s: Save, heroId: string) {
  const lvl = s.heroes[heroId]?.level ?? 1;
  return CFG.gear.plazaSlotsAtLevel.filter(l => lvl >= l).length + (heroId === "TUV" ? 1 : 0);
}
const CHANCE = new Set(["crit", "dodge", "counter", "combo", "lifesteal", "stun", "stunRes", "dr", "cdr", "acc"]);
/** Main-stat value of a gear piece at its enhance level. Chance stats grow at half rate. */
export function gearMain(g: GearInst, econ: Econ = {}): ModMap {
  const def = GEAR[g.id], out: ModMap = {};
  const enh = CFG.gear.enhanceMainPct * (1 + (econ.enhance || 0));
  for (const [k, v] of Object.entries(def.main)) out[k] = (v as number) * (1 + g.lvl * enh * (CHANCE.has(k) ? 0.5 : 1));
  return out;
}
export function enhanceCost(s: Save, g: GearInst) {
  const r = RARITIES.indexOf(GEAR[g.id].rarity) + 1;
  return { treasury: Math.round(CFG.gear.enhanceCostBase * r * Math.pow(CFG.gear.enhanceCostGrowth, g.lvl) * stageScale(s.maxStage) ** 0.8), mats: Math.ceil(CFG.gear.enhanceMatBase * r * Math.pow(CFG.gear.enhanceMatGrowth, g.lvl)) };
}
export function enhance(s: Save, uid: string): boolean {
  const g = s.gear.find(x => x.uid === uid); if (!g || g.lvl >= CFG.gear.maxEnhance) return false;
  const c = enhanceCost(s, g); if (s.res.treasury < c.treasury || s.res.mats < c.mats) return false;
  s.res.treasury -= c.treasury; s.res.mats -= c.mats; g.lvl++; return true;
}
export const equippedUids = (s: Save) => new Set(Object.values(s.equip).flatMap(l => [l.core, l.weapon, l.defense, l.special, l.acc1, l.acc2, ...l.plaza].filter(Boolean) as string[]));
export function salvage(s: Save, uid: string): number {
  if (equippedUids(s).has(uid) || (s.locked || []).includes(uid)) return 0;
  const i = s.gear.findIndex(x => x.uid === uid); if (i < 0) return 0;
  const g = s.gear[i]; const m = CFG.rarity.salvageMats[GEAR[g.id].rarity] + g.lvl * 2;
  s.gear.splice(i, 1); s.res.mats += m; return m;
}
/** Fuse 3 unequipped pieces of the same rarity and family into a random piece one rarity higher. */
export function fuse(s: Save, uids: string[], rng: Rng): GearInst | null {
  if (uids.length !== CFG.gear.fuseCount || new Set(uids).size !== uids.length) return null;
  const eq = equippedUids(s); const gs = uids.map(u => s.gear.find(g => g.uid === u));
  if (gs.some(g => !g || eq.has(g.uid) || (s.locked || []).includes(g.uid))) return null;
  const rar = GEAR[gs[0]!.id].rarity, fam = GEAR[gs[0]!.id].cat === "weapon";
  if (gs.some(g => GEAR[g!.id].rarity !== rar || (GEAR[g!.id].cat === "weapon") !== fam)) return null;
  const next = RARITIES[RARITIES.indexOf(rar) + 1]; if (!next || next === "EX") return null;
  const cands = (fam ? WEAPONS.filter(w => GACHA_WEAPON_IDS.includes(w.id)) : LANDMARKS).filter(g => g.rarity === next);
  if (!cands.length) return null;
  s.gear = s.gear.filter(g => !uids.includes(g.uid));
  return addGear(s, cands[Math.floor(rng() * cands.length)].id, rng);
}
export function equip(s: Save, heroId: string, uid: string): boolean {
  const g = s.gear.find(x => x.uid === uid); if (!g || !s.heroes[heroId]) return false;
  for (const l of Object.values(s.equip)) { for (const k of ["core", "weapon", "defense", "special", "acc1", "acc2"] as const) if (l[k] === uid) delete l[k]; l.plaza = l.plaza.filter(u => u !== uid); }
  const l = (s.equip[heroId] ||= { plaza: [] }); const slot = slotOf(g.id);
  if (slot === "plaza") { if (l.plaza.length >= plazaSlots(s, heroId)) l.plaza.shift(); l.plaza.push(uid); }
  else l[slot] = uid;
  return true;
}
export function unequip(s: Save, heroId: string, uid: string) {
  const l = s.equip[heroId]; if (!l) return;
  for (const k of ["core", "weapon", "defense", "special", "acc1", "acc2"] as const) if (l[k] === uid) delete l[k];
  l.plaza = l.plaza.filter(u => u !== uid);
}

// ---------------- hero stats ----------------
export function heroLevelCost(s: Save, h: HeroInst) { return Math.round(CFG.level.costBase * Math.pow(CFG.level.costGrowth, h.level - 1)); }
export function levelUp(s: Save, id: string): boolean {
  const h = s.heroes[id]; if (!h || h.level >= CFG.level.max) return false;
  const c = heroLevelCost(s, h); if (s.res.treasury < c) return false;
  s.res.treasury -= c; h.level++; return true;
}
export function awaken(s: Save, id: string): boolean {
  const h = s.heroes[id]; if (!h || h.stars >= CFG.awaken.maxStars) return false;
  const c = CFG.awaken.shardCost[h.stars]; if (h.shards < c) return false;
  h.shards -= c; h.stars++; return true;
}
export function heroBase(def: HeroDef, h: HeroInst) {
  const gm = CFG.gradeGrowth, rm = CFG.rarity.statMult[def.rarity] * (1 + h.stars * CFG.awaken.statPerStar);
  const lv = (g: keyof typeof gm) => Math.pow(1 + CFG.level.perLevel * gm[g], h.level - 1);
  return {
    atk: (def.base.atk || 10) * lv(def.grade.atk) * rm, hp: (def.base.hp || 100) * lv(def.grade.hp) * rm,
    def: (def.base.def || 5) * lv(def.grade.def) * rm, spd: (def.base.spd || 1) * (1 + (h.level - 1) * 0.003 * gm[def.grade.spd]),
  };
}
const add = (m: ModMap, src: Record<string, number | undefined>, f = 1) => { for (const [k, v] of Object.entries(src)) if (v) m[k] = (m[k] || 0) + v * f; };

/** The active world event (rotates every 30 real minutes; deterministic so everyone sees the same rotation). */
export const EVENTS_PERIOD = EVENT_PERIOD_MS;
/** In-game news, generated only from real save events. */
export function pushNews(s: Save, key: string, ...a: (string | number)[]) { (s.news ||= []).unshift({ t: Date.now(), key, a }); if (s.news.length > 60) s.news.length = 60; }
export function currentEvent(now = Date.now()) { return EVENTS[Math.floor(now / EVENT_PERIOD_MS) % EVENTS.length]; }
export function nextEvent(now = Date.now()) { return EVENTS[(Math.floor(now / EVENT_PERIOD_MS) + 1) % EVENTS.length]; }
export const hasTech = (s: Save, f: string) => (s.tech || []).some(t => TECH_BY[t]?.flag === f);
export function heroEcon(s: Save, id: string): Econ {
  const def = HERO[id]; const e: Econ = { ...(def.passive.econ || {}) };
  if (def.passive.unlock && s.res.gdp >= def.passive.unlock.gdpAtLeast) for (const [k, v] of Object.entries(def.passive.unlock.econ || {})) (e as any)[k] = ((e as any)[k] || 0) + v;
  const addE = (o?: Record<string, number>) => { for (const [k, v] of Object.entries(o || {})) (e as any)[k] = ((e as any)[k] || 0) + v; };
  for (const t of s.tech || []) addE(TECH_BY[t]?.econ);
  addE(currentEvent().econ);
  e.gdp = (e.gdp || 0) + Math.min(ERA.maxEras, s.era || 0) * ERA.gdpPerEra;
  return e;
}
export function unlockActive(s: Save, id: string) { const u = HERO[id].passive.unlock; return !!u && s.res.gdp >= u.gdpAtLeast; }

/** All modifiers for a hero: base extras, passive, gear (with plaza stacking decay), cities. */
export function heroMods(s: Save, id: string): { mods: ModMap; econ: Econ; base: ReturnType<typeof heroBase> } {
  const def = HERO[id], h = s.heroes[id];
  const mods: ModMap = {}; const econ = heroEcon(s, id);
  const { atk: _a, hp: _h, def: _d, spd: _s, ...extra } = def.base as any;
  add(mods, extra);
  add(mods, def.passive.mods || {});
  if (unlockActive(s, id)) add(mods, def.passive.unlock!.mods || {});
  const l = s.equip[id] || { plaza: [] };
  for (const uid of [l.core, l.weapon, l.defense, l.special]) {
    const g = s.gear.find(x => x.uid === uid); if (!g) continue;
    add(mods, gearMain(g, econ)); for (const [k, v] of g.subs) mods[k] = (mods[k] || 0) + v;
  }
  for (const uid of [l.acc1, l.acc2]) { const g = s.gear.find(x => x.uid === uid); if (!g) continue; add(mods, gearMain(g, econ), 0.5); for (const [k, v] of g.subs) mods[k] = (mods[k] || 0) + v * 0.5; } // accessories at 50%
  for (const t of s.tech || []) add(mods, TECH_BY[t]?.mods || {});
  const seen: Record<string, number> = {};
  for (const uid of l.plaza.slice(0, plazaSlots(s, id))) {
    const g = s.gear.find(x => x.uid === uid); if (!g) continue;
    const n = (seen[g.id] = (seen[g.id] || 0) + 1);
    const f = Math.pow(CFG.gear.plazaStackDecay, n - 1) * (1 + (econ.plaza || 0)); // same-name copies decay
    add(mods, gearMain(g, econ), f); for (const [k, v] of g.subs) mods[k] = (mods[k] || 0) + v * f;
  }
  for (const uid of [l.core, l.weapon, l.defense, ...l.plaza]) { const g = s.gear.find(x => x.uid === uid); const f = g && GEAR[g.id].special?.flag; if (f?.startsWith("trade:")) econ.trade = (econ.trade || 0) + +f.slice(6); }
  const c = cityEffects(s, econ);
  add(mods, c.mods);
  econ.drop = (econ.drop || 0) + c.drop;
  if (mods.drop) { econ.drop += mods.drop; delete mods.drop; }
  return { mods, econ, base: heroBase(def, h) };
}
export function heroFinal(s: Save, id: string): Final { const { mods, base } = heroMods(s, id); return finalize(base, mods); }
export function power(f: Final) {
  const ehp = f.hp / (1 - f.dr) / (1 - f.dodge * 0.8) * (1 + f.def / 100);
  const dps = f.atk * f.spd * (1 + f.crit * (f.critDmg - 1)) * (1 + f.combo * 0.8) * (1 + f.counter * 0.5);
  return Math.round(Math.sqrt(ehp * dps) * 10);
}

export function playerFighter(s: Save, id = s.leader): Fighter {
  const def = HERO[id]; const { mods, base } = heroMods(s, id);
  const triggers = [...(def.passive.triggers || [])];
  let surviveOnce = 0, bossBonus = 0, comboBonus = 0, random = false, random404 = false;
  const l = s.equip[id] || { plaza: [] };
  for (const uid of [l.core, l.weapon, l.defense, ...l.plaza]) {
    const g = s.gear.find(x => x.uid === uid); if (!g) continue;
    const sp = GEAR[g.id].special; if (!sp) continue;
    if (sp.triggers) triggers.push(...sp.triggers);
    if (sp.surviveOnce) surviveOnce = Math.max(surviveOnce, sp.surviveOnce);
    if (g.id === "colosseum") bossBonus += 0.25;
    if (g.id === "eiffel") comboBonus += 0.2;
    if (g.id === "vegas") random = true;
    if (g.id === "error404") random404 = true;
  }
  if (def.passive.surviveOnce) surviveOnce = Math.max(surviveOnce, def.passive.surviveOnce);
  return fighter({ id: "P", name: [def.id, def.id], side: "P", base, mods, hero: def, triggers, surviveOnce, firstLethalReduce: def.passive.firstLethalReduce || 0, bossBonus, comboBonus, random, random404 });
}

// ---------------- monsters / auto battle ----------------
export function monsterFor(stage: number, idx: number, elite: boolean, rng: Rng): Fighter {
  const st = CFG.stage;
  const region = Math.floor((stage - 1) / 10);
  const pool = MONSTERS.slice(0, Math.min(MONSTERS.length, 5 + region * 2));
  const m = pool[Math.floor(rng() * pool.length)];
  const hp = st.monsterHp * Math.pow(st.hpGrowth, stage - 1) * m.hp * (elite ? st.eliteMult.hp : 1);
  const atk = st.monsterAtk * Math.pow(st.atkGrowth, stage - 1) * m.atk * (elite ? st.eliteMult.atk : 1);
  const def = st.monsterDef * Math.pow(st.defGrowth, stage - 1) * m.def;
  const mods: ModMap = { acc: 1, critDmg: 1.5, crit: 0.05 };
  if (m.trait === "dodge") mods.dodge = 0.18;
  if (m.trait === "armor") mods.dr = 0.15;
  if (m.trait === "shield") mods.dr = 0.25;
  return fighter({ id: `m${idx}`, name: m.name, side: "E", base: { atk, hp, def, spd: 0.7 * m.spd }, mods, trait: m.trait, ...(elite ? { name: [`精英·${m.name[0]}`, `Elite ${m.name[1]}`] as [string, string] } : {}), } as any) as Fighter & { mon?: string };
}
export function waveFor(s: Save, rng: Rng): { enemies: Fighter[]; elite: boolean; monIds: string[] } {
  const elite = s.wave >= CFG.stage.eliteWave;
  const n = elite ? 1 : 1 + Math.floor(rng() * Math.min(CFG.stage.maxMonstersPerWave, 1 + Math.floor(s.stage / 4)));
  const enemies: Fighter[] = [], monIds: string[] = [];
  const region = Math.floor((s.stage - 1) / 10);
  const pool = MONSTERS.slice(0, Math.min(MONSTERS.length, 5 + region * 2));
  for (let i = 0; i < n; i++) {
    const r1 = rng(); const m = pool[Math.floor(r1 * pool.length)];
    const f = monsterFor(s.stage, i, elite, () => r1);
    monIds.push(m.id); enemies.push(f);
  }
  return { enemies, elite, monIds };
}

export interface KillReward { treasury: number; gdp: number; gold: number; mats: number; gear?: GearInst }
export function killReward(s: Save, econ: Econ, f: Final, elite: boolean, lootMult: number, rng: Rng): KillReward {
  const st = CFG.stage, sc = stageScale(s.stage) * (elite ? st.eliteRewardMult : 1);
  const early = s.stage <= 30 ? econ.early || 0 : 0;
  const treasury = st.treasuryPerKill * sc * (1 + f.treasury + (econ.treasury || 0) + early) * lootMult;
  const gdp = st.gdpPerKill * sc * (1 + f.gdp + (econ.gdp || 0) + early * 0.3);
  const gold = elite ? CFG.economy.goldPerElite + (econ.gold || 0) : 0;
  const drop = 1 + (econ.drop || 0);
  const mats = rng() < st.matDropChance * drop ? 1 + Math.floor(s.stage / 15) : 0;
  let gear: GearInst | undefined;
  if (rng() < (elite ? st.eliteGearDrop : st.gearDropChance) * drop) gear = addGear(s, rollGearId(s.stage, rng), rng);
  return { treasury, gdp, gold, mats, gear };
}
function rollGearId(stage: number, rng: Rng): string {
  // drops skew low; higher stages unlock better rarities
  const maxR = Math.min(5, 1 + Math.floor(stage / 15));
  const r = Math.min(maxR, Math.floor(-Math.log(1 - rng() * 0.999) * 0.9));
  const rar = RARITIES[r];
  const pool = [...LANDMARKS, ...WEAPONS.filter(w => GACHA_WEAPON_IDS.includes(w.id))].filter(g => g.rarity === rar);
  return (pool.length ? pool : LANDMARKS)[Math.floor(rng() * (pool.length || LANDMARKS.length))].id;
}
export function grant(s: Save, r: KillReward) {
  s.res.treasury += r.treasury; s.res.gdp += r.gdp; s.res.gold += r.gold; s.res.mats += r.mats;
  s.stats.kills++;
}

/** Headless auto-battle for simulations/tests: runs `seconds` of game time. */
export function simulate(s: Save, seconds: number, opts: { invest?: boolean } = {}) {
  const rng = rngOf(s);
  let elapsed = 0, waves = 0, deaths = 0;
  while (elapsed < seconds) {
    const p = playerFighter(s); const { econ } = heroMods(s, s.leader); const fin = heroFinal(s, s.leader);
    const w = waveFor(s, rng); const b = new Battle(rng, p, w.enemies);
    let t = 0; while (!b.over() && t < 60) { b.tick(); t += CFG.combat.dt; }
    elapsed += t + 0.6;
    if (b.over() === "win") {
      for (let i = 0; i < w.enemies.length; i++) grant(s, killReward(s, econ, fin, w.elite, b.lootMult, rng));
      if (w.elite) s.stats.elites++;
      waves++; advanceWave(s, true, (s.playSeconds + elapsed) * 1000);
    } else { deaths++; advanceWave(s, false, (s.playSeconds + elapsed) * 1000); }
    s.res.treasury += cityIncome(s, econ) * (t + 0.6);
    if (opts.invest) autoInvest(s, rng);
  }
  s.playSeconds += seconds; s.worldHours += seconds / 3600;
  s.retreatUntil = 0;
  return { waves, deaths };
}
export function advanceWave(s: Save, won: boolean, now = 0) {
  if (won) {
    if (s.wave >= CFG.stage.wavesPerStage) {
      if (s.stage + 1 > s.maxStage) { grantGems(s, CFG.gems.stageFirstClear + (s.stage % CFG.gems.milestoneEvery === 0 ? CFG.gems.milestone : 0)); if (s.stage % TALISMAN.everyStages === 0) addItem(s, "talisman"); }
      s.maxStage = Math.max(s.maxStage, s.stage + 1);
      if (s.autoPush && now >= s.retreatUntil) s.stage++;
      s.wave = 1;
    } else s.wave++;
  } else {
    s.stage = Math.max(1, s.stage - 1); s.wave = 1; s.retreatUntil = now + CFG.stage.retreatSeconds * 1000;
  }
}
// ---------------- backpack / 鬼画符 ----------------
export const TALISMAN = { bossChance: 0.01, everyStages: 100 }; // very rare: 1% per boss win, one per 100 stages cleared
export function addItem(s: Save, id: string, n = 1) { s.items ||= {}; s.items[id] = (s.items[id] || 0) + n; }
let CANDS: Shape[] | null = null;
export function talismanCandidates(world: WorldData): Shape[] {
  if (CANDS) return CANDS;
  const out: Shape[] = [];
  // EX characters can never come out of a talisman
  for (const h of HEROES) if (h.rarity !== "EX" && !RANK_ONLY.has(h.id) && world.bodies[h.id]) out.push(makeCandidate(h.id, h.rarity, parseBody(world.bodies[h.id])));
  for (const c of CITY_CHARS) { const cc = (world as any).cityChars?.[c.id]; const b = cc?.body || cc?.border; if (b && c.rarity !== "EX") out.push(makeCandidate(c.id, c.rarity, parseBody(b))); }
  // 绝版 characters: talisman-only
  for (const l of LIMITED) if (world.bodies[l.id]) out.push(makeCandidate(l.id, l.hero.rarity, parseBody(world.bodies[l.id])));
  return (CANDS = out);
}
export interface TalismanResult extends Verdict { dupe?: boolean; shards?: number }
/** Use one 鬼画符: judge the drawing, grant the matching country/city (duplicate → shards). */
export function useTalisman(s: Save, world: WorldData, strokes: Pt[][], now = Date.now()): TalismanResult | "empty" | "tooSmall" {
  if (!(s.items?.talisman > 0)) return "empty";
  const d = drawingShape(strokes); if (!d) return "tooSmall";
  const v: TalismanResult = judge(d, talismanCandidates(world));
  s.items.talisman--;
  if (s.heroes[v.id]) { const sh = CFG.rarity.shardsOnDupe[v.rarity] * 2; s.heroes[v.id].shards += sh; v.dupe = true; v.shards = sh; }
  else { s.heroes[v.id] = { id: v.id, level: 1, stars: 0, shards: 0 }; s.equip[v.id] ||= { plaza: [] }; }
  s.history.unshift({ pool: v.id.startsWith("C_") ? "city" : "hero", id: v.id, rarity: v.rarity, at: now }); s.history = s.history.slice(0, 200);
  if (["UR", "LR", "EX"].includes(v.rarity)) pushNews(s, "pull", v.id, v.rarity);
  return v;
}

export function grantGems(s: Save, n: number) { s.res.gems += n; s.gemsEarned = (s.gemsEarned || 0) + n; }
const dayKey = (now: number) => { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** Daily 💎 gift: once per calendar day. Returns the amount granted (0 if already claimed). */
export function claimDailyGems(s: Save, now = Date.now()): number {
  const k = dayKey(now); if (s.gemDay === k) return 0; s.gemDay = k; grantGems(s, CFG.gems.dailyGift); return CFG.gems.dailyGift;
}
export function exchangeGoldForGems(s: Save, gems: number): boolean {
  const need = gems * CFG.gems.goldPerGem; if (gems <= 0 || s.res.gold < need) return false; s.res.gold -= need; s.res.gems += gems; return true;
}
/** Greedy spending policy used by simulations (level, enhance, cities). */
export function autoInvest(s: Save, rng: Rng) {
  for (let guard = 0; guard < 50; guard++) {
    const h = s.heroes[s.leader]; const lc = heroLevelCost(s, h);
    const eq = s.equip[s.leader]; const gs = [eq.weapon, eq.core, eq.defense, ...eq.plaza].map(u => s.gear.find(g => g.uid === u)).filter(Boolean) as GearInst[];
    const cheapestGear = gs.filter(g => g.lvl < CFG.gear.maxEnhance).sort((a, b) => enhanceCost(s, a).treasury - enhanceCost(s, b).treasury)[0];
    const { econ } = heroMods(s, s.leader);
    const cityOpt = s.cities.flatMap((c, i) => DISTRICTS.map(d => ({ i, d, cost: cityCost(s, i, d, econ) }))).filter(x => isFinite(x.cost)).sort((a, b) => a.cost - b.cost)[0];
    const opts: [number, () => boolean][] = [[lc, () => levelUp(s, s.leader)]];
    if (cheapestGear) opts.push([enhanceCost(s, cheapestGear).treasury, () => enhance(s, cheapestGear.uid)]);
    if (cityOpt) opts.push([cityOpt.cost * 1.2, () => upgradeCity(s, cityOpt.i, cityOpt.d, econ)]);
    opts.sort((a, b) => a[0] - b[0]);
    if (!opts.length || opts[0][0] > s.res.treasury || !opts[0][1]()) break;
  }
  // equip best unequipped items of each slot (simple heuristic: higher rarity, then level)
  const score = (g: GearInst) => RARITIES.indexOf(GEAR[g.id].rarity) * 100 + g.lvl;
  const eq = equippedUids(s);
  for (const slot of ["weapon", "core", "defense"] as const) {
    const cur = s.gear.find(g => g.uid === s.equip[s.leader][slot]);
    const best = s.gear.filter(g => !eq.has(g.uid) && slotOf(g.id) === slot).sort((a, b) => score(b) - score(a))[0];
    if (best && (!cur || score(best) > score(cur))) equip(s, s.leader, best.uid);
  }
  for (const g of s.gear.filter(g => !equippedUids(s).has(g.uid) && slotOf(g.id) === "plaza")) if (s.equip[s.leader].plaza.length < plazaSlots(s, s.leader)) equip(s, s.leader, g.uid);
  for (const g of [...s.gear]) if (!equippedUids(s).has(g.uid) && RARITIES.indexOf(GEAR[g.id].rarity) <= 1) salvage(s, g.uid);
}

// ---------------- cities ----------------
export function cityTotal(c: CityState) { return DISTRICTS.reduce((a, d) => a + c.d[d], 0); }
export const TIER_NAMES: [string, string][] = [["小村庄", "Village"], ["城镇", "Town"], ["现代大都市", "Metropolis"], ["国际金融中心", "Global Financial Hub"], ["未来超级都市", "Future Megacity"]];
export function cityTier(c: CityState) { const t = cityTotal(c); return CFG.city.tiers.filter(x => t >= x).length - 1; }
export function specialization(c: CityState): District | null {
  const t = cityTotal(c); if (t < 5) return null;
  const top = DISTRICTS.filter(d => d !== "res" && d !== "trans").sort((a, b) => c.d[b] - c.d[a])[0];
  return c.d[top] / t >= CFG.city.specializationShare ? top : null;
}
export function cityCost(s: Save, i: number, d: District, econ: Econ = {}) {
  const c = s.cities[i]; if (!c || c.d[d] >= CFG.city.maxDistrictLevel) return Infinity;
  const discount = (1 - Math.min(0.3, (econ.city || 0) * 0.5)) * (hasTech(s, "techZoning") ? 0.92 : 1) * (currentEvent().flag === "citySale" ? 0.8 : 1);
  return Math.round(CFG.city.costBase * Math.pow(CFG.city.costGrowth, c.d[d]) * (1 + CFG.city.cityTotalPenalty * cityTotal(c)) * stageScale(s.maxStage) ** 0.9 * discount);
}
export function upgradeCity(s: Save, i: number, d: District, econ: Econ = {}) {
  const cost = cityCost(s, i, d, econ); if (!isFinite(cost) || s.res.treasury < cost) return false;
  s.res.treasury -= cost; s.cities[i].d[d]++; return true;
}
export function maxRoutes(s: Save) { return Math.min(CFG.city.maxRoutes + (hasTech(s, "techPorts") ? 1 : 0), Math.floor(s.cities.reduce((a, c) => a + c.d.trans, 0) / CFG.city.routesPerTransport) + (hasTech(s, "techPorts") ? 1 : 0)); }
export function setRoute(s: Save, a: number, b: number): boolean {
  if (a === b || !s.cities[a] || !s.cities[b]) return false;
  const key = (x: [number, number]) => `${Math.min(...x)}-${Math.max(...x)}`;
  const k = key([a, b]);
  const i = s.routes.findIndex(r => key(r) === k);
  if (i >= 0) { s.routes.splice(i, 1); return true; }
  if (s.routes.length >= maxRoutes(s)) return false;
  s.routes.push([a, b]); return true;
}
/** Per-city multiplier: residential population × specialization × trade synergy (different specializations only). */
export function cityMult(s: Save, i: number, econ: Econ = {}) {
  const c = s.cities[i]; const sp = specialization(c);
  let m = (1 + (CFG.city.perLevel.res + (hasTech(s, "techPop") ? 0.03 : 0)) * c.d.res) * (sp ? 1 + CFG.city.specializationBonus : 1) * (1 + (econ.city || 0));
  for (const [a, b] of s.routes) if (a === i || b === i) {
    const o = s.cities[a === i ? b : a]; const so = specialization(o);
    if (sp && so && sp !== so) m *= 1 + CFG.city.tradeRouteBonus * (1 + (econ.trade || 0)) * (1 + c.d.trans * 0.05);
  }
  return m;
}
export function cityEffects(s: Save, econ: Econ = {}) {
  const pl = CFG.city.perLevel; const mods: ModMap = {}; let drop = 0, income = 0;
  // diminishing returns per district level: value ∝ level^0.85
  const dim = (n: number) => Math.pow(n, 0.85);
  s.cities.forEach((c, i) => {
    const m = cityMult(s, i, econ);
    income += pl.com * dim(c.d.com) * m;
    mods.atkPct = (mods.atkPct || 0) + pl.ind * dim(c.d.ind) * m;
    mods.gdp = (mods.gdp || 0) + pl.fin * dim(c.d.fin) * m;
    drop += pl.tour * dim(c.d.tour) * m * (1 + (econ.drop || 0));
    mods.cdr = (mods.cdr || 0) + pl.sci * dim(c.d.sci) * m;
    mods.hpPct = (mods.hpPct || 0) + pl.pub * dim(c.d.pub) * m; mods.defPct = (mods.defPct || 0) + pl.pub * dim(c.d.pub) * m;
  });
  return { mods, drop, income };
}
export function cityIncome(s: Save, econ: Econ = {}) { return cityEffects(s, econ).income * stageScale(s.maxStage) + assetRates(s).treasury; }

// ---------------- gacha ----------------
export const poolItems = (p: Pool): { id: string; rarity: Rarity }[] => (p === "hero" ? HEROES.filter(h => !RANK_ONLY.has(h.id)).map(h => ({ id: h.id, rarity: h.rarity })) : p === "landmark" ? LANDMARKS.map(g => ({ id: g.id, rarity: g.rarity }))
  : p === "city" ? CITY_CHARS.map(c => ({ id: c.id, rarity: c.rarity })) : p === "civ" ? CIVS.map(c => ({ id: c.id, rarity: c.rarity })) : WEAPONS.filter(w => GACHA_WEAPON_IDS.includes(w.id)).map(g => ({ id: g.id, rarity: g.rarity })));
export function effectiveRates(p: Pool): Record<Rarity, number> {
  // rarities with no items in a pool are removed and the rest renormalised (published table = these numbers)
  const rates = { ...CFG.gacha.pools[p].rates }; const items = poolItems(p);
  let tot = 0; for (const r of RARITIES) { if (!items.some(i => i.rarity === r)) rates[r] = 0; tot += rates[r]; }
  for (const r of RARITIES) rates[r] = (rates[r] / tot) * 100;
  return rates;
}
export function pullCost(_s: Save, p: Pool, n: number) {
  return { gems: CFG.gacha.pools[p].gems * n };
}
const TOP = new Set<Rarity>(["UR", "LR", "EX"]);
export function rollRarity(p: Pool, sinceTop: number, rng: Rng): Rarity {
  const rates = effectiveRates(p);
  const g = CFG.gacha;
  if (sinceTop + 1 >= g.hardPity) return rollTop(rates, rng);
  let topBoost = sinceTop + 1 > g.softPityStart ? (sinceTop + 1 - g.softPityStart) * g.softPityStep * 100 : 0;
  const topRate = RARITIES.filter(r => TOP.has(r)).reduce((a, r) => a + rates[r], 0);
  const x = rng() * 100;
  if (x < topRate + topBoost) return rollTop(rates, rng);
  // non-top rarities share the remaining probability proportionally
  const rest = RARITIES.filter(r => !TOP.has(r)); const restTot = rest.reduce((a, r) => a + rates[r], 0);
  let y = rng() * restTot;
  for (const r of rest) { if (y < rates[r]) return r; y -= rates[r]; }
  return rest[rest.length - 1];
}
function rollTop(rates: Record<Rarity, number>, rng: Rng): Rarity {
  const top = RARITIES.filter(r => TOP.has(r) && rates[r] > 0); const tot = top.reduce((a, r) => a + rates[r], 0);
  let y = rng() * tot; for (const r of top) { if (y < rates[r]) return r; y -= rates[r]; } return top[top.length - 1];
}
export interface PullResult { id: string; rarity: Rarity; dupe?: boolean; shards?: number; gear?: GearInst }
export function pull(s: Save, p: Pool, n: 1 | 10, rng: Rng, now = Date.now()): PullResult[] | null {
  const c = pullCost(s, p, n);
  if (s.res.gems < c.gems) return null;
  s.res.gems -= c.gems;
  const out: PullResult[] = []; const pity = s.pity[p];
  for (let i = 0; i < n; i++) {
    let r = rollRarity(p, pity.sinceTop, rng);
    // SSR pity: never more than ssrPity−1 pulls in a row without SSR+ (so every 10-pull has one)
    if (pity.sinceSSR + 1 >= CFG.gacha.ssrPity && RARITIES.indexOf(r) < RARITIES.indexOf("SSR")) r = "SSR";
    pity.total++; pity.sinceTop = TOP.has(r) ? 0 : pity.sinceTop + 1;
    pity.sinceSSR = RARITIES.indexOf(r) >= RARITIES.indexOf("SSR") ? 0 : pity.sinceSSR + 1;
    const items = poolItems(p).filter(x => x.rarity === r);
    const it = items[Math.floor(rng() * items.length)];
    const res: PullResult = { id: it.id, rarity: r };
    if (p === "civ") {
      if (s.civs[it.id]) { const sh = Math.round(CFG.rarity.shardsOnDupe[r] * (hasTech(s, "techEpigraphy") ? 1.5 : 1)); s.civs[it.id].shards += sh; res.dupe = true; res.shards = sh; }
      else s.civs[it.id] = { shards: 0, awakened: false };
    } else if (p === "hero" || p === "city") {
      if (s.heroes[it.id]) { const sh = CFG.rarity.shardsOnDupe[r]; s.heroes[it.id].shards += sh; res.dupe = true; res.shards = sh; }
      else { s.heroes[it.id] = { id: it.id, level: 1, stars: 0, shards: 0 }; s.equip[it.id] ||= { plaza: [] }; }
    } else res.gear = addGear(s, it.id, rng);
    s.history.unshift({ pool: p, id: it.id, rarity: r, at: now }); out.push(res);
    if ((p === "hero" || p === "city" || p === "civ") && ["UR", "LR", "EX"].includes(r)) pushNews(s, "pull", it.id, r);
  }
  s.history = s.history.slice(0, 200); s.stats.pulls += n;
  return out;
}

// ---------------- AI world economy ----------------
export type Profile = "steady" | "burst" | "late" | "cyclic" | "trade";
export const PROFILES: Profile[] = ["steady", "burst", "late", "cyclic", "trade"];
export function profileOf(id: string): Profile { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PROFILES[h % PROFILES.length]; }
/** Deterministic AI GDP after `h` world-hours. Polynomial (not exponential) so an exponential-growth player can eventually pass everyone. */
export function aiGdp(gdp0: number, id: string, h: number): number {
  const r = CFG.ai.profiles[profileOf(id)];
  switch (profileOf(id)) {
    case "steady": return gdp0 * (1 + r * h);
    case "burst": return gdp0 * (1 + r * h + 0.04 * Math.floor(h / 6));
    case "late": return gdp0 * (1 + r * h + 0.0008 * h * h);
    case "cyclic": return gdp0 * (1 + r * h + 0.03 * Math.sin(h / 3));
    case "trade": return gdp0 * (1 + r * h * (1 + 0.1 * Math.sin(h / 8)));
  }
}
export interface RankRow { id: string; gdp: number; player?: boolean; profile?: Profile }
export function leaderboard(s: Save, world: WorldData): RankRow[] {
  const rows: RankRow[] = Object.entries(world.countries).filter(([id, c]) => c.gdp > 0 && id !== s.country)
    .map(([id, c]) => ({ id, gdp: aiGdp(c.gdp, id, s.worldHours), profile: profileOf(id) }));
  rows.push({ id: s.country, gdp: s.res.gdp, player: true });
  return rows.sort((a, b) => b.gdp - a.gdp);
}
/** Returns ids newly overtaken since last call (and records them). */
export function checkOvertakes(s: Save, world: WorldData): string[] {
  const rows = leaderboard(s, world); const me = rows.findIndex(r => r.player);
  const below = rows.slice(me + 1).map(r => r.id);
  const fresh = below.filter(id => !s.overtaken.includes(id) && (world.countries[id]?.gdp ?? 0) > world.countries[s.country].gdp);
  s.overtaken.push(...fresh);
  if (fresh.length) pushNews(s, "overtake", s.country, fresh.sort((a, b) => (world.countries[b].gdp) - (world.countries[a].gdp))[0]);
  return fresh.sort((a, b) => (world.countries[b].gdp) - (world.countries[a].gdp));
}

// ---------------- offline ----------------
export function offlineGains(s: Save, now = Date.now()) {
  const secs = Math.max(0, (now - s.lastSeen) / 1000); // a clock set backwards gives 0, never negative
  const capped = Math.min(secs, CFG.economy.offlineCapHours * 3600);
  const eff = CFG.economy.offlineEfficiency + (hasTech(s, "techLogistics") ? 0.1 : 0);
  return { secs, capped, treasury: s.rate.t * capped * eff, gdp: s.rate.g * capped * eff, hours: capped / 3600 };
}
export function applyOffline(s: Save, now = Date.now()) {
  const g = offlineGains(s, now);
  if (g.secs < 60) { s.lastSeen = now; return null; }
  s.res.treasury += g.treasury; s.res.gdp += g.gdp; s.worldHours += g.hours; s.lastSeen = now;
  return g;
}

// ---------------- bosses ----------------
export function refreshBosses(s: Save, now = Date.now()) {
  for (const b of BOSSES) {
    const st = s.bosses[b.id]; const period = CFG.boss.refresh[b.kind] * 1000;
    while (st.next <= now && st.charges < CFG.boss.maxCharges) { st.charges++; st.next += period; }
    if (st.charges >= CFG.boss.maxCharges) st.next = Math.max(st.next, now + period);
  }
}
export function bossFighter(s: Save, id: string): Fighter {
  const b = BOSS[id], st = CFG.stage, lvl = s.bosses[id].level;
  const stage = s.maxStage + (b.kind === "regional" ? 3 : 0);
  const g = Math.pow(CFG.boss.levelGrowth, lvl);
  const hp = st.monsterHp * Math.pow(st.hpGrowth, stage - 1) * CFG.boss.hpMult * b.hp * g;
  const atk = st.monsterAtk * Math.pow(st.atkGrowth, stage - 1) * CFG.boss.atkMult * b.atk * g;
  const def = st.monsterDef * Math.pow(st.defGrowth, stage - 1) * b.def * 1.5;
  const mods: ModMap = { acc: 1.05, crit: b.trait === "crit" ? 0.2 : 0.05, critDmg: b.trait === "crit" ? 2.2 : 1.5, dodge: b.trait === "dodge" ? 0.2 : 0, counter: b.trait === "counter" ? 0.2 : 0, dr: b.trait === "armor" ? 0.2 : 0, stunRes: b.trait === "control" ? 0.3 : 0.15 };
  return fighter({ id: `boss-${id}`, name: b.name, side: "E", base: { atk, hp, def, spd: b.trait === "fast" ? 1.2 : 0.8 }, mods, trait: b.trait === "regen" ? "regen" : undefined });
}
export interface BossReward { treasury: number; gold: number; gems?: number; talisman?: boolean; gear?: GearInst; shards?: { id: string; n: number }; title?: string }
export function bossReward(s: Save, id: string, won: boolean, dmgFrac: number, rng: Rng): BossReward {
  const b = BOSS[id], sc = stageScale(s.maxStage);
  if (!won) return { treasury: Math.round(CFG.stage.treasuryPerKill * sc * 20 * CFG.boss.consolationPerDamagePct * dmgFrac), gold: 0 };
  const lvl = s.bosses[id].level;
  const r: BossReward = { treasury: Math.round(CFG.stage.treasuryPerKill * sc * 60 * (b.kind === "regional" ? 2 : 1) * (currentEvent().flag === "eventRecession" ? 1.3 : 1)), gold: CFG.economy.goldPerBoss + (b.kind === "regional" ? 4 : 0), gems: b.kind === "regional" ? CFG.gems.regionalBossWin : CFG.gems.bossWin };
  const minR = Math.min(5, 2 + Math.floor(lvl / 2) + (b.kind === "regional" ? 1 : 0)); // SR+ guaranteed, better with level
  const pool = [...LANDMARKS, ...WEAPONS.filter(w => GACHA_WEAPON_IDS.includes(w.id))].filter(g => RARITIES.indexOf(g.rarity) >= minR && RARITIES.indexOf(g.rarity) <= minR + 1);
  r.gear = addGear(s, pool[Math.floor(rng() * pool.length)].id, rng);
  // city bosses drop shards of their special city character (30 recruit it; later shards go to its stars)
  const cityId = BOSS_CITY[id];
  if (cityId) { r.shards = { id: cityId, n: 10 + lvl }; addCityShards(s, cityId, r.shards.n); }
  else { const owned = Object.keys(s.heroes); const hid = owned[Math.floor(rng() * owned.length)]; r.shards = { id: hid, n: 4 + lvl }; s.heroes[hid].shards += r.shards.n; }
  const title = `${b.name[0]}挑战者`;
  if (!s.titles.includes(title)) { s.titles.push(title); r.title = title; }
  return r;
}
export const BOSS_CITY: Record<string, string> = { shanghai: "C_SHA", tokyo: "C_TYO", newyork: "C_NYC", hongkong: "C_HKG", dubai: "C_DXB", beijing: "C_BJS", shenzhen: "C_SZX", chongqing: "C_CKG", paris: "C_PAR", cairo: "C_CAI", istanbul: "C_IST" };
export function addCityShards(s: Save, id: string, n: number) {
  if (s.heroes[id]) { s.heroes[id].shards += n; return; }
  s.cityShards[id] = (s.cityShards[id] || 0) + n;
  if (s.cityShards[id] >= CITY_SHARDS_TO_RECRUIT) { s.heroes[id] = { id, level: 1, stars: 0, shards: s.cityShards[id] - CITY_SHARDS_TO_RECRUIT }; s.equip[id] ||= { plaza: [] }; delete s.cityShards[id]; }
}
/** CLASSIC II: grant one classic-rank / daily / achievement reward into this save.
 *  Idempotence is enforced by the caller through `claimKey` (stored in s.rankClaimed). */
export function grantClassicReward(s: Save, r: ClassicReward, claimKey?: string, rng: Rng = rngOf(s)): boolean {
  s.rankClaimed ||= {};
  if (claimKey) { if (s.rankClaimed[claimKey]) return false; s.rankClaimed[claimKey] = Date.now(); }
  switch (r.k) {
    case "gems": grantGems(s, r.n); break;
    case "gold": s.res.gold += r.n; break;
    case "mats": s.res.mats += r.n; break;
    case "talisman": addItem(s, "talisman", r.n); break;
    case "asset": addAsset(s, r.id, BigInt(r.n)); break;
    case "gear": if (GEAR[r.id]) addGear(s, r.id, rng); break;
    case "shards": if (HERO[r.id]) addCityShards(s, r.id, r.n); break;
    case "hero": if (!HERO[r.id]) break;
      if (s.heroes[r.id]) s.heroes[r.id].shards += CFG.rarity.shardsOnDupe[HERO[r.id].rarity] * 2;
      else { s.heroes[r.id] = { id: r.id, level: 1, stars: 0, shards: s.cityShards[r.id] || 0 }; delete s.cityShards[r.id]; s.equip[r.id] ||= { plaza: [] }; if (HIDDEN.some(h => h.id === r.id) && !s.hidden.includes(r.id)) s.hidden.push(r.id); }
      break;
    case "civ": if (!CIV[r.id]) break; if (s.civs[r.id]) s.civs[r.id].shards += 20; else s.civs[r.id] = { shards: 0, awakened: false }; break;
    case "civShards": if (!CIV[r.id]) break; (s.civs[r.id] ||= { shards: 0, awakened: false }).shards += r.n; break;
    case "cosmetic": (s.cosmetics ||= {})[r.id] = Date.now(); break;
  }
  return true;
}
export type ClassicReward = import("../classic/rank").Reward;
export function awakenCiv(s: Save, id: string): boolean { const c = s.civs[id]; if (!c || c.awakened || c.shards < CFG.civ.awakenShards) return false; c.shards -= CFG.civ.awakenShards; c.awakened = true; return true; }
export function applyBossReward(s: Save, id: string, won: boolean, r: BossReward) {
  if (won) pushNews(s, "boss", s.team?.slots.find(Boolean) || s.leader, id);
  s.res.treasury += r.treasury; s.res.gold += r.gold;
  // talisman roll uses its own stream so it never shifts the save's main RNG
  if (won && mulberry32((s.seed ^ (s.bosses[id].level * 7919) ^ [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 0) ^ (s.stats.pulls * 104729)) >>> 0)() < TALISMAN.bossChance) { addItem(s, "talisman"); r.talisman = true; }
  if (won) grantGems(s, r.gems ?? (BOSS[id]?.kind === "regional" ? CFG.gems.regionalBossWin : CFG.gems.bossWin));
  if (won) { s.bosses[id].level++; s.bosses[id].wins++; s.stats.bossWins++; }
}

// ---------------- knowledge points (main-game link) ----------------
/** Knowledge points = correct answers in the main game since GDP WARS started (one-way link). */
export function syncKnowledge(s: Save, mainCorrect: number, mainAchievements: Record<string, number>, rng: Rng): { kp: number; granted: string[] } {
  const granted: string[] = [];
  if (s.kpSynced < 0) s.kpSynced = mainCorrect; // only answers after starting count
  const kp = Math.max(0, mainCorrect - s.kpSynced); s.kpSynced = mainCorrect; s.res.kp += Math.round(kp * (hasTech(s, "techMaps") ? 1.2 : 1));
  if (mainAchievements.ONE_SWEEP && !s.linked.includes("ONE_SWEEP")) { s.linked.push("ONE_SWEEP"); addGear(s, "oneSweep", rng); granted.push("oneSweep"); }
  return { kp, granted };
}
export function exchangeKp(s: Save, gold: number) { const need = gold * CFG.economy.knowledgeToGold; if (s.res.kp < need) return false; s.res.kp -= need; s.res.gold += gold; return true; }
