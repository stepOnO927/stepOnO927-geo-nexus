// Long-term systems: tech tree, exploration, museum, world events, news, hidden
// entities, gear lock/reforge/inherit/sets/extra slots, economic eras, tutorial,
// squad-slot unlocks and friend battle codes. Data lives in metadata.ts.
import { CFG, stageScale } from "./config";
import * as E from "./engine";
import { TECH, TECH_BY, PLACES, ARTIFACTS, HIDDEN, SETS, SLOT_STAGES, TUTORIAL, ERA, type Place } from "./metadata";
import { CIV, GEAR, HERO, type Save } from "./engine";
import { SUB_POOL, SUB_RANGE, LANDMARKS } from "./content";
import type { Rng } from "../core/rng";

// ---------------- news (generated only from real save events; shown as fictional in-game news) ----------------
export const news = E.pushNews;

// ---------------- tech ----------------
export function techCost(s: Save, id: string) { return Math.round(TECH_BY[id].cost * (E.currentEvent().flag === "techSale" ? 0.75 : 1) * Math.max(1, stageScale(s.maxStage) ** 0.25)); }
export function canResearch(s: Save, id: string): string | null {
  const t = TECH_BY[id]; if (!t) return "unknown"; if (s.tech.includes(id)) return "done";
  const prev = TECH.filter(x => x.branch === t.branch && x.tier === t.tier - 1);
  if (t.tier > 1 && !prev.some(p => s.tech.includes(p.id))) return "prereq";
  if (t.excl && s.tech.includes(t.excl)) return "exclusive";
  if (s.res.treasury < techCost(s, id)) return "money";
  return null;
}
export function research(s: Save, id: string) { if (canResearch(s, id)) return false; s.res.treasury -= techCost(s, id); s.tech.push(id); news(s, "tech", id); checkHidden(s); return true; }

// ---------------- exploration ----------------
export const placeOpen = (s: Save, p: Place) => !p.need || E.hasTech(s, p.need);
export const busyHeroes = (s: Save) => new Set(s.expeditions.map(x => x.hero));
export function expMinutes(s: Save, p: Place) { return p.minutes * (E.hasTech(s, "techGIS") ? 0.8 : 1); }
export function sendExpedition(s: Save, hero: string, placeId: string, now = Date.now()) {
  const p = PLACES.find(x => x.id === placeId); if (!p || !placeOpen(s, p) || !s.heroes[hero] || busyHeroes(s).has(hero)) return false;
  if (s.expeditions.some(x => x.place === placeId)) return false;
  if (s.team.slots.filter(Boolean).length <= 1 && s.team.slots.includes(hero)) return false; // keep at least one fighter at home
  s.expeditions.push({ hero, place: placeId, start: now, end: now + expMinutes(s, p) * 60000 });
  s.team.slots = s.team.slots.map(x => (x === hero ? null : x)); if (!s.team.slots.some(Boolean)) s.team.slots[0] = Object.keys(s.heroes).find(h => h !== hero) || hero;
  return true;
}
export interface ExpReward { place: string; hero: string; items: string[] }
/** Collect finished expeditions. Times use the stored start/end; a clock moved backwards never finishes them early. */
export function collectExpeditions(s: Save, rng: Rng, now = Date.now()): ExpReward[] {
  const out: ExpReward[] = [];
  s.expeditions = s.expeditions.filter(x => {
    if (now < x.end || now < x.start) return true;
    const p = PLACES.find(q => q.id === x.place)!; const items: string[] = []; const rare = E.hasTech(s, "techRemote") ? 1.25 : 1; const sc = stageScale(s.maxStage);
    for (const l of p.loot) {
      if (l === "mats") { const n = Math.round(10 + p.minutes / 3); s.res.mats += n; items.push(`mats:${n}`); }
      if (l === "kp") { const n = Math.round(5 + p.minutes / 6); s.res.kp += n; items.push(`kp:${n}`); }
      if (l === "blueprint") { const pool = LANDMARKS.filter(g => ["SR", "SSR", "UR"].includes(g.rarity)); const g = E.addGear(s, pool[Math.floor(rng() * pool.length)].id, rng); items.push(`gear:${g.id}`); }
      if (l === "cityShard") { const ids = Object.keys(E.CITY); const id = ids[Math.floor(rng() * ids.length)]; E.addCityShards(s, id, 6); items.push(`cityShard:${id}:6`); }
      if (l === "civ" && p.civ) { const c = (s.civs[p.civ] ||= { shards: 0, awakened: false }); const n = Math.round(6 * rare); c.shards += n; items.push(`civ:${p.civ}:${n}`); }
      if (l === "artifact" && p.artifacts) { const left = p.artifacts.filter(a => !s.artifacts.includes(a)); if (left.length && rng() < 0.6 * rare) { const a = left[Math.floor(rng() * left.length)]; s.artifacts.push(a); items.push(`artifact:${a}`); completeSeries(s, a); } }
      if (l === "quest") { const g = Math.round(3 + p.minutes / 30); s.res.gold += g; items.push(`gold:${g}`); }
    }
    s.res.treasury += Math.round(CFG.stage.treasuryPerKill * sc * p.minutes); items.push("treasury");
    s.placesDone[x.place] = (s.placesDone[x.place] || 0) + 1;
    news(s, "explore", x.hero, x.place);
    out.push({ place: x.place, hero: x.hero, items });
    return false;
  });
  if (out.length) checkHidden(s);
  return out;
}
/** Finishing an artifact series awards 40 shards of that civilisation (enough for its awakening). */
function completeSeries(s: Save, id: string) {
  const series = ARTIFACTS.find(a => a.id === id)!.series; const all = ARTIFACTS.filter(a => a.series === series);
  if (all.every(a => s.artifacts.includes(a.id))) { const c = (s.civs[series] ||= { shards: 0, awakened: false }); c.shards += CFG.civ.awakenShards; news(s, "series", series); }
}

// ---------------- hidden entities ----------------
export function hiddenMet(s: Save, id: string): boolean {
  if (id === "X_WANDA") return new Set(s.gear.filter(g => GEAR[g.id]?.cat === "plaza").map(g => g.id)).size >= 10;
  if (id === "X_PENGUIN") return ["antarctic1", "antarctic2", "antarctic3"].every(p => s.placesDone[p]);
  if (id === "X_ISS") return s.tech.includes("space") && ["orbit", "moon"].filter(p => s.placesDone[p]).length >= 2;
  if (id === "X_LOST") return ARTIFACTS.every(a => s.artifacts.includes(a.id));
  return false;
}
export function checkHidden(s: Save): string[] {
  const got: string[] = [];
  for (const h of HIDDEN) if (!s.hidden.includes(h.id) && hiddenMet(s, h.id)) { s.hidden.push(h.id); s.heroes[h.id] = { id: h.id, level: 1, stars: 0, shards: 0 }; s.equip[h.id] ||= { plaza: [] }; got.push(h.id); news(s, "hidden", h.id); }
  return got;
}

// ---------------- gear: lock, reforge, inherit, sets, extra slots ----------------
export function toggleLock(s: Save, uid: string) { const i = s.locked.indexOf(uid); if (i >= 0) s.locked.splice(i, 1); else s.locked.push(uid); }
export const reforgeCost = (s: Save, uid: string, keep: number | null) => { const g = s.gear.find(x => x.uid === uid)!; const r = ["N", "R", "SR", "SSR", "UR", "LR", "EX"].indexOf(GEAR[g.id].rarity); return { mats: 8 + r * 6 + (keep !== null ? 10 : 0), treasury: Math.round(200 * stageScale(s.maxStage) * (1 + r)) }; };
/** Re-roll every sub-stat except the one at index `keep` (locked by paying extra). */
export function reforge(s: Save, uid: string, keep: number | null, rng: Rng) {
  const g = s.gear.find(x => x.uid === uid); if (!g) return false; const c = reforgeCost(s, uid, keep);
  if (s.res.mats < c.mats || s.res.treasury < c.treasury) return false;
  s.res.mats -= c.mats; s.res.treasury -= c.treasury;
  const fam = GEAR[g.id].cat === "weapon" ? "weapon" : GEAR[g.id].cat; const pool = (SUB_POOL as any)[fam] || (SUB_POOL as any).core || Object.keys(SUB_RANGE);
  g.subs = g.subs.map((sub, i) => { if (i === keep) return sub; const k = pool[Math.floor(rng() * pool.length)] as string; const [lo, hi] = (SUB_RANGE as any)[k] || [0.01, 0.03]; return [k, +(lo + rng() * (hi - lo)).toFixed(4)] as [string, number]; });
  return true;
}
/** Move the enhancement level of one piece onto another of the same slot (the source drops to +0). */
export function inherit(s: Save, fromUid: string, toUid: string) {
  const a = s.gear.find(x => x.uid === fromUid), b = s.gear.find(x => x.uid === toUid); if (!a || !b || a === b) return false;
  if (E.slotOf(a.id) !== E.slotOf(b.id) || a.lvl <= b.lvl) return false;
  const cost = Math.round(100 * a.lvl * stageScale(s.maxStage) ** 0.5); if (s.res.treasury < cost) return false;
  s.res.treasury -= cost; b.lvl = a.lvl; a.lvl = 0; return true;
}
export function setsOf(s: Save, heroId: string): string[] {
  const l = s.equip[heroId]; if (!l) return [];
  const ids = [l.core, l.weapon, l.defense, l.special, l.acc1, l.acc2, ...l.plaza].map(u => s.gear.find(g => g.uid === u)?.id).filter(Boolean) as string[];
  return SETS.filter(st => new Set(ids.filter(i => st.members.includes(i))).size >= 3 || ids.filter(i => st.members.includes(i)).length >= 3).map(st => st.flag);
}
export const accSlotsOpen = (s: Save, heroId: string) => (s.heroes[heroId]?.level || 0) >= 100 ? 2 : (s.heroes[heroId]?.level || 0) >= 50 ? 1 : 0;
export const specialSlotOpen = (s: Save) => E.hasTech(s, "techSpecialSlot");
export function equipTo(s: Save, heroId: string, uid: string, slot: "special" | "acc1" | "acc2") {
  const g = s.gear.find(x => x.uid === uid); if (!g || !s.heroes[heroId] || GEAR[g.id].cat === "weapon") return false;
  if (slot === "special" && (!specialSlotOpen(s) || GEAR[g.id].cat !== "special")) return false;
  if (slot === "acc1" && accSlotsOpen(s, heroId) < 1) return false; if (slot === "acc2" && accSlotsOpen(s, heroId) < 2) return false;
  for (const l of Object.values(s.equip)) { for (const k of ["core", "weapon", "defense", "special", "acc1", "acc2"] as const) if (l[k] === uid) delete l[k]; l.plaza = l.plaza.filter(u => u !== uid); }
  (s.equip[heroId] ||= { plaza: [] })[slot] = uid; return true;
}

// ---------------- squad slots & tutorial ----------------
export const slotsOpen = (s: Save) => SLOT_STAGES.filter(st => s.maxStage >= st).length;
export function tutorialCheck(s: Save): number {
  const done: Record<string, () => boolean> = {
    pick: () => true, city: () => true, weapon: () => Object.values(s.equip).some(l => !!l.weapon) || s.stats.kills > 30, kill: () => s.stats.kills > 0, auto: () => s.autoPush,
    pull: () => s.history.some(h => h.pool === "landmark"), cityup: () => s.cities.some(c => Object.values(c.d).some(v => v > 0)), boss: () => Object.values(s.bosses).some(b => b.wins > 0 || b.level > 0) || s.stats.bossWins > 0,
    slot2: () => slotsOpen(s) >= 2, squad: () => slotsOpen(s) >= 5,
  };
  while (s.tutorial < TUTORIAL.length && done[TUTORIAL[s.tutorial].id]()) s.tutorial++;
  return s.tutorial;
}

// ---------------- economic eras ----------------
export function canNewEra(s: Save, world: E.WorldData) { return (s.era || 0) < ERA.maxEras && E.leaderboard(s, world).findIndex(r => r.player) + 1 <= ERA.needRank; }
/** Start a new economic era: economy and stage progress reset; heroes, gear, civilisations, artifacts, scenes and achievements are kept. */
export function newEra(s: Save, world: E.WorldData) {
  if (!canNewEra(s, world)) return false;
  const fresh = E.newSave(s.country, world, s.seed + 1 + s.era, Date.now());
  s.era = (s.era || 0) + 1;
  s.res = { ...fresh.res, gold: s.res.gold, kp: s.res.kp, mats: s.res.mats, gems: s.res.gems }; s.cities = fresh.cities; s.routes = [];
  s.stage = 1; s.wave = 1; s.maxStage = 1; s.worldHours = 0; s.overtaken = []; s.chapterSeen = 1; s.rate = { t: 0, g: 0 };
  for (const b of Object.values(s.bosses)) b.level = 0;
  news(s, "era", s.era); return true;
}

// ---------------- friend battle codes (asynchronous; no fake online players) ----------------
export interface FriendTeam { v: 1; name: string; country: string; heroes: { id: string; route: string }[]; formation: string; civ: string | null }
export function exportTeam(s: Save, name: string): string {
  const t: FriendTeam = { v: 1, name: name.slice(0, 24), country: s.country, heroes: (s.team.slots.filter(Boolean) as string[]).map(id => ({ id, route: s.skillRoute[id] || "" })), formation: s.team.formation, civ: s.team.civ };
  return "GDPW1." + btoa(unescape(encodeURIComponent(JSON.stringify(t))));
}
export function importTeam(code: string): FriendTeam | null {
  try {
    if (!code.startsWith("GDPW1.")) return null; const t = JSON.parse(decodeURIComponent(escape(atob(code.slice(6)))));
    if (t.v !== 1 || !Array.isArray(t.heroes) || t.heroes.length < 1 || t.heroes.length > 5) return null;
    t.heroes = t.heroes.filter((h: any) => h && HERO[h.id]).map((h: any) => ({ id: String(h.id), route: String(h.route || "") }));
    if (!t.heroes.length) return null; if (t.civ && !CIV[t.civ]) t.civ = null; t.name = String(t.name || "?").slice(0, 24);
    return t;
  } catch { return null; }
}
/** Fair standardised save for friendly duels: everyone at level 100, no gear, no city bonuses. */
export function standardSave(world: E.WorldData, t: FriendTeam): Save {
  const s = E.newSave("NRU", world, 4242, 0);
  for (const h of t.heroes) { s.heroes[h.id] = { id: h.id, level: 100, stars: 0, shards: 0 }; s.equip[h.id] = { plaza: [] }; if (h.route) s.skillRoute[h.id] = h.route; }
  s.team = { slots: [...t.heroes.map(h => h.id), null, null, null, null, null].slice(0, 5), formation: t.formation, civ: t.civ };
  if (t.civ) s.civs[t.civ] = { shards: 0, awakened: true }; s.maxStage = 100; s.stage = 100;
  return s;
}
export { TECH, PLACES, ARTIFACTS, HIDDEN, SETS, TUTORIAL };
