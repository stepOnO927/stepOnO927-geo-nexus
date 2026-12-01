// UPDATE II glue: turns a Save into a five-person squad for war.ts — economic
// attributes, skill-tree routes, bonds, formations, auto-recommend, waves, bosses
// and a headless simulation used by tests and balance runs.
import { CFG, stageScale } from "./config";
import { finalize, type ModMap } from "./combat";
import { HERO, CITY, CIV, GEAR, BOSS, heroMods, playerFighter, monsterFor, bossFighter, killReward, grant, advanceWave, cityIncome, autoInvest, rngOf, power, type Save, type TeamCfg, type WorldData } from "./engine";
import { MONSTERS } from "./content";
import { SIGNATURE, TEMPLATES, BUILD_TEMPLATES, FORMATIONS, BOSS_PHASES, MICROSTATES, MEDITERRANEAN, SILK_ROAD, INDUSTRIAL, FINANCE, ISLANDS, PACIFIC, RAIL, REVIVAL, type Route, type TreeNode, type Fx } from "./content2";
import { WEAPON_BULLET_X, CONTINENT_X } from "./content3";
import { SCENE, sceneForStage, weatherFor, BOSS_SCENE, type Weather } from "./stages";
import { Env } from "./env";
import { TECH_BY } from "./metadata";
import { slotsOpen, busyHeroes, setsOf } from "./meta";
import { combatBonus, activeUnlocks, unlockFx } from "./assets";
import { currentEvent } from "./engine";
import { War, W, laneOf, type Spec, type Bullet, type CivRt, type Unit } from "./war";
import type { Rng } from "../core/rng";

// ---------------- economic attributes ----------------
export interface EconStat { pop: number; gdppc: number; year: number; src: string; uniform: boolean; fallback?: boolean }
let STATS: Record<string, EconStat> = {};
let STATS_YEAR = 2023;
let MEDIAN_GDPPC = 6000;
export function setStats(world: WorldData & { stats?: Record<string, any>; statsYear?: number; cityChars?: Record<string, any> }) {
  const raw = world.stats || {};
  const vals = Object.values(raw).map((x: any) => x.gdppc).filter((v: any) => v > 0).sort((a: number, b: number) => a - b);
  if (vals.length) MEDIAN_GDPPC = vals[Math.floor(vals.length / 2)];
  STATS = {};
  for (const [k, v] of Object.entries<any>(raw)) STATS[k] = { pop: v.pop || 1000, gdppc: v.gdppc > 0 ? v.gdppc : MEDIAN_GDPPC, year: v.year, src: v.src, uniform: !!v.uniform, fallback: !(v.gdppc > 0) };
  for (const [k, v] of Object.entries<any>(world.cityChars || {})) STATS[k] = { pop: v.pop, gdppc: v.gdppc > 0 ? v.gdppc : MEDIAN_GDPPC, year: v.gdppcYear, src: `${v.popSrc}; ${v.gdppcSrc}`, uniform: v.gdppcYear === (world.statsYear || 2023), fallback: !(v.gdppc > 0) };
  STATS_YEAR = world.statsYear || 2023;
}
export const statsYear = () => STATS_YEAR;
export const econOf = (id: string): EconStat => STATS[id] || { pop: 1e6, gdppc: MEDIAN_GDPPC, year: STATS_YEAR, src: "fallback (median)", uniform: false, fallback: true };
/** Population → attack frequency F; GDP per capita → attack quality Q (formulas from the UPDATE II spec). */
export function freqOf(pop: number) { const e = CFG.econ; return e.freqA + e.freqB * Math.log10(1 + pop / e.freqDiv); }
export function qualOf(gdppc: number) { const e = CFG.econ; return e.qualA + e.qualB * Math.log10(1 + gdppc / e.qualDiv); }
export function econAttrs(id: string) {
  const s = econOf(id); const F = freqOf(s.pop), Q = qualOf(s.gdppc);
  const e = CFG.econ;
  return { F, Q, spd: e.spdBase + e.spdPerF * F, atkMult: Math.pow(Q / e.atkQualRef, e.atkQualExp), pen: Math.max(0, Math.min(0.45, (Q - 40) / 450)), critBonus: Math.max(0, (Q - 100) / 500), stat: s };
}

// ---------------- metadata ----------------
export const CONTINENT: Record<string, string> = { ...CONTINENT_X,
  NRU: "OC", TUV: "OC", KIR: "OC", DMA: "NA", MDV: "AS", NOR: "EU", MNG: "AS", CHL: "SA", NLD: "EU", CAN: "NA", ITA: "EU", CHE: "EU", ISL: "EU", BRA: "SA",
  JPN: "AS", USA: "NA", CHN: "AS", LUX: "EU", VAT: "EU", SGP: "AS", LIE: "EU",
  C_SHA: "AS", C_TYO: "AS", C_NYC: "NA", C_HKG: "AS", C_DXB: "AS", C_LAS: "NA", C_VCE: "EU", C_VAT: "EU", C_MFM: "AS", C_REK: "EU", C_MCO: "EU", C_IST: "EU",
};
const WEAPON_BULLET: Record<string, Bullet> = { ...(WEAPON_BULLET_X as Record<string, Bullet>), calculator: "digits", stamp: "stamp", hsrsword: "slash", watch: "delayed", boomerang: "boomerang", gavel: "shock", dish: "beam", globe: "roll", pizza: "frisbee", compass: "pierce", piggy: "giant", cheese: "stamp" };
export const isCity = (id: string) => id.startsWith("C_");
/** Image code for an emblem: real flags for countries and HK/MO/MC/VA; city emblems are original game art. */
export function flagCode(id: string): string { if (id.startsWith("X_")) return "city:" + id; if (isCity(id)) { const c = CITY[id]; return c.emblem === "flag" ? c.flag! : "city:" + id; } return id; }

// ---------------- skill trees ----------------
export function routesFor(id: string): Route[] {
  if (SIGNATURE[id]) return SIGNATURE[id];
  const b = BUILD_TEMPLATES[HERO[id]?.build] || ["barrage", "guardian"];
  return b.map(k => TEMPLATES[k]);
}
export function activeRoute(s: Save, id: string): Route { const rs = routesFor(id); return rs.find(r => r.id === s.skillRoute[id]) || rs[0]; }
export function unlockedNodes(s: Save, id: string): TreeNode[] { const lv = s.heroes[id]?.level || 1; return activeRoute(s, id).nodes.filter(n => lv >= n.lv); }
/** Switching routes is free (respec) — the level gates stay. */
export function setRoute(s: Save, id: string, route: string) { if (routesFor(id).some(r => r.id === route)) s.skillRoute[id] = route; }
/** Nauru's signature: once unlocked the active skill is renamed. */
export function activeDesc(s: Save, id: string): [string, string] { const n = unlockedNodes(s, id).filter(n => n.addFx?.on === "active" && n.addFx.fx.some(f => f.k === "summonUnit" && f.unit === "miniNauru" || f.k === "dash")); return n.length ? n[n.length - 1].desc : HERO[id].active.desc; }
export function heroFinalV2(s: Save, id: string) { const sp = heroSpec(s, id); return finalize(sp.base, sp.mods); }
export function activeName(s: Save, id: string): [string, string] { const n = unlockedNodes(s, id).find(n => n.flag === "islandTroopers"); return n ? ["小岛奇兵！！！", "Island Troopers!!!"] : HERO[id].active.name; }

// ---------------- specs ----------------
export function heroSpec(s: Save, id: string): Spec {
  const def = HERO[id]; const pf = playerFighter(s, id); const { mods: base } = heroMods(s, id);
  const ea = econAttrs(id);
  const mods: ModMap = { ...pf.mods };
  const flags: string[] = []; const addFx: Spec["addFx"] = [];
  for (const n of unlockedNodes(s, id)) {
    if (n.flag) flags.push(n.flag);
    if (n.mods) for (const [k, v] of Object.entries(n.mods)) mods[k] = (mods[k] || 0) + (v || 0);
    if (n.addFx) addFx.push(n.addFx);
  }
  if (n404(flags)) flags.push("critRhythmFlag");
  const cd = isCity(id) ? CITY[id] : null;
  if (cd?.passive.flag) flags.push(cd.passive.flag);
  if (pf.bossBonus) flags.push("bossBonus");
  if (cd?.passive.flag === "landmarkBoost") for (const slot of ["core", "defense"] as const) { const uid = s.equip[id]?.[slot]; const g = s.gear.find(x => x.uid === uid); if (g) for (const [k, v] of Object.entries(GEAR[g.id].main)) mods[k] = (mods[k] || 0) + (v || 0) * 0.3; }
  // gear-only mods (inherited by summons through Industrial Network)
  const gearMods: ModMap = {};
  const l = s.equip[id] || { plaza: [] };
  for (const uid of [l.core, l.weapon, l.defense, ...l.plaza]) { const g = s.gear.find(x => x.uid === uid); if (!g) continue; for (const [k, v] of Object.entries(GEAR[g.id].main)) gearMods[k] = (gearMods[k] || 0) + (v || 0); }
  const wId = s.gear.find(x => x.uid === l.weapon)?.id;
  const gearIds: string[] = [];
  for (const uid of [l.core, l.weapon, l.defense, ...l.plaza]) { const gg = s.gear.find(x => x.uid === uid); if (!gg) continue; gearIds.push(gg.id); const sp = GEAR[gg.id].special; if (sp?.flag) flags.push(sp.flag); }
  if (gearIds.includes("eiffel")) flags.push("comboBonus");
  for (const t of s.tech || []) { const f = TECH_BY[t]?.flag; if (f) flags.push(f); }
  const ev = currentEvent(); if (ev.flag) flags.push(ev.flag);
  if (ev.flag === "eventSummit" && MICROSTATES.includes(id)) mods.atkPct = (mods.atkPct || 0) + 0.2;
  flags.push(...setsOf(s, id));
  if (gearIds.includes("vegas")) flags.push("random");
  if (gearIds.includes("error404")) flags.push("random404");
  if (id === "C_DTW") mods.atkPct = (mods.atkPct || 0) + Math.min(0.3, 0.003 * s.cities.reduce((a, c) => a + Object.values(c.d).reduce((x: number, y: any) => x + (+y || 0), 0), 0));
  void base;
  // CLASSIC II commercial assets: shared by the whole squad; milestone unlocks ride on the first squad member
  const ab = combatBonus(s);
  for (const [k, v] of Object.entries(ab.mods)) mods[k] = (mods[k] || 0) + v;
  const triggers = [...pf.triggers];
  if (teamIds(s).find(Boolean) === id) for (const u of activeUnlocks(s)) triggers.push({ on: "attack", icd: unlockFx[u.key].icd, fx: unlockFx[u.key].fx } as any);
  return {
    id, kind: isCity(id) ? "city" : "hero", side: "P", name: [def.id, def.id],
    base: { atk: pf.base.atk * Math.pow(Math.max(1, ea.Q + ab.atkQ) / CFG.econ.atkQualRef, CFG.econ.atkQualExp), hp: pf.base.hp + ab.hp, def: pf.base.def + ab.def, spd: ea.spd * (pf.base.spd / Math.max(0.3, def.base.spd || 1)) },
    mods, quality: ea.Q, melee: false, range: 900, moveSpeed: 0, bullet: (wId && WEAPON_BULLET[wId]) || "flag", flag: flagCode(id),
    triggers, flags, active: { cd: def.active.cd || 12, fx: def.active.fx as Fx[] }, ult: { fx: def.ult.fx as Fx[] }, addFx,
    surviveOnce: pf.surviveOnce || undefined, firstLethalReduce: pf.firstLethalReduce || undefined, gearMods, continent: CONTINENT[id], gearIds,
  };
}
const n404 = (flags: string[]) => flags.includes("critRhythm");

/** Squad slots open gradually with stage progress (spec: start with one character, end with five). */
export function teamIds(s: Save, team: TeamCfg = s.team): (string | null)[] { const open = slotsOpen(s); const busy = busyHeroes(s); let k = 0; return team.slots.map(id => (id && s.heroes[id] && !busy.has(id) && k++ < open ? id : null)); }
export function bondsOf(ids: string[], civ: string | null, s?: Save): Set<string> {
  const has = (list: string[]) => ids.filter(i => list.includes(i)).length;
  const b = new Set<string>();
  if (has(MICROSTATES) >= 2) b.add("micro");
  if (has(MEDITERRANEAN) >= 2) b.add("med");
  if (has(SILK_ROAD) + (civ && SILK_ROAD.includes(civ) ? 1 : 0) >= 3) b.add("silk");
  if (has(INDUSTRIAL) >= 2) b.add("industry");
  if (has(FINANCE) >= 2) b.add("finance");
  if (has(ISLANDS) >= 2) b.add("island");
  if (ids.includes("ITA") && civ === "ROM") b.add("rome");
  if (ids.includes("CHN") && (civ === "HAN" || civ === "TANG")) b.add("hantang");
  if (has(PACIFIC) >= 2) b.add("pacific");
  if (has(REVIVAL) >= 2) b.add("revival");
  const gearOf = (id: string, slot: "core" | "weapon" | "defense") => s ? s.gear.find(g => g.uid === s.equip[id]?.[slot])?.id : undefined;
  const hsr = (id: string) => !!s && [s.equip[id]?.core, s.equip[id]?.defense, ...(s.equip[id]?.plaza || [])].some(u => s.gear.find(g => g.uid === u)?.id === "hsr");
  if (ids.filter(i => RAIL.includes(i) || hsr(i)).length >= 2) b.add("rail");
  if (s && new Set(ids.map(i => gearOf(i, "core")).filter(Boolean)).size >= 3) b.add("landmarks");
  return b;
}
export function civRt(s: Save, civ: string | null): CivRt | null { if (!civ || !s.civs[civ]) return null; return { def: CIV[civ], awakened: s.civs[civ].awakened, energy: 30, timers: {} }; }
export function rowsOf(formation: string) { return (FORMATIONS.find(f => f.id === formation) || FORMATIONS[0]).rows; }

export function makeWar(s: Save, rng: Rng, opts: { team?: TeamCfg; manualBoss?: boolean; scene?: string | null; weather?: Weather; interactive?: boolean } = {}): { war: War; heroes: Unit[] } {
  const team = opts.team || s.team; const ids = teamIds(s, team);
  const real = ids.filter(Boolean) as string[];
  const scene = opts.scene ?? sceneForStage(s.stage).id;
  const env = scene ? new Env(scene, opts.weather ?? weatherFor(SCENE[scene], s.stage, s.wave), !!opts.interactive) : null;
  const war = new War(rng, { tactics: s.tactics, bonds: bondsOf(real, team.civ, s), civ: civRt(s, team.civ), manualBoss: opts.manualBoss, env });
  const heroes = war.placeTeam(ids.map(id => (id ? heroSpec(s, id) : null)), rowsOf(team.formation));
  for (const u of heroes) for (const f of u.addFx || []) if (f.on === "start") war.run(u, f.fx);
  for (const u of heroes) war.fireTriggers(u, "battleStart");
  for (const u of heroes) if (u.flagSet.has("random")) war.randomBuff(u);
  if (currentEvent().flag === "eventMeeting") for (const u of heroes) if (MICROSTATES.includes(u.id)) { u.activeReady = 0; war.castActive(u); }
  if (env && env.scene.cat === "history" && heroes.some(u => u.flagSet.has("techHeritage"))) for (const u of heroes) u.mods.atkPct = (u.mods.atkPct || 0) + 0.1;
  war.controlled = heroes[0]?.uid || 0;
  return { war, heroes };
}

// ---------------- enemies ----------------
const MELEE_SHAPES = new Set(["car", "cart", "building", "bear", "wall", "slime", "bubble", "machine"]);
export function monsterSpec(stage: number, idx: number, elite: boolean, rng: Rng, teamSize: number, forceId?: string): Spec {
  const r1 = rng(); const region = Math.floor((stage - 1) / 10);
  const pool = MONSTERS.slice(0, Math.min(MONSTERS.length, 5 + region * 2)); const m = (forceId && MONSTERS.find(x => x.id === forceId)) || pool[Math.floor(r1 * pool.length)];
  const f = monsterFor(stage, idx, elite, () => r1);
  const melee = MELEE_SHAPES.has(m.shape);
  const ev = currentEvent().flag;
  const hpMul = (1 + CFG.team.monsterHpPerHero * (teamSize - 1)) * (elite && ev === "eventGiants" ? 1.3 : 1);
  return { id: m.id, kind: "monster", side: "E", name: elite ? [`精英·${m.name[0]}`, `Elite ${m.name[1]}`] : m.name, base: { ...f.base, hp: f.base.hp * hpMul }, mods: f.mods, quality: 60 + stage * 0.8,
    melee, range: melee ? 60 : 900, moveSpeed: 70 * m.spd * (melee && ev === "eventJam" ? 0.7 : 1), bullet: "coin", flag: "", trait: m.trait, elite, monShape: m.shape, monColor: m.color };
}
export function waveSpecs(s: Save, rng: Rng, teamSize: number): { specs: Spec[]; elite: boolean } {
  const elite = s.wave >= CFG.stage.eliteWave;
  const base = elite ? 1 : 1 + Math.floor(rng() * Math.min(CFG.stage.maxMonstersPerWave, 1 + Math.floor(s.stage / 4)));
  const n = Math.min(6, base + Math.floor(CFG.team.extraMonstersPerHero * (teamSize - 1) * (elite ? 0 : 1)));
  const malls = currentEvent().flag === "eventMalls" && !elite && rng() < 0.35;
  return { specs: Array.from({ length: n }, (_, i) => monsterSpec(s.stage, i, elite, rng, elite ? 1 + (teamSize - 1) * 0.8 : teamSize, malls && i === 0 ? "mallmon" : undefined)), elite };
}
export function bossSpec(s: Save, id: string, teamSize: number): Spec {
  const f = bossFighter(s, id); const b = BOSS[id];
  return { id: `boss-${id}`, kind: "boss", side: "E", name: b.name, base: { ...f.base, hp: f.base.hp * CFG.team.bossHpScale * (1 + CFG.team.bossHpPerHero * (teamSize - 1)), atk: f.base.atk * (1 + CFG.team.bossAtkPerHero * (teamSize - 1)) }, mods: f.mods, quality: 100,
    melee: false, range: 900, moveSpeed: 0, bullet: "coin", flag: "", trait: b.trait, bossId: id };
}

// ---------------- auto-recommend ----------------
const ehp = (s: Save, id: string) => { const sp = heroSpec(s, id); const f = finalize(sp.base, sp.mods); return f.hp * (1 + f.def / 100) / ((1 - f.dr) * (1 - f.dodge * 0.6)); };
const dps = (s: Save, id: string) => { const sp = heroSpec(s, id); const f = finalize(sp.base, sp.mods); return f.atk * f.spd * (1 + f.crit * (f.critDmg - 1)) * (1 + sp.quality / 300); };
export function recommend(s: Save, mode: "balanced" | "boss" | "farm" = "balanced"): TeamCfg {
  const owned = Object.keys(s.heroes);
  const score = (id: string) => Math.sqrt(ehp(s, id) * dps(s, id)) * (mode === "boss" ? 1 + (dps(s, id) / ehp(s, id)) * 2 : 1) * (mode === "farm" && HERO[id].build === "economy" ? 1.3 : 1);
  const picked: string[] = [];
  const civ = s.team.civ && s.civs[s.team.civ] ? s.team.civ : bestCiv(s);
  while (picked.length < Math.min(5, owned.length)) {
    let best = "", bv = -1;
    for (const id of owned) if (!picked.includes(id)) { const bonds = bondsOf([...picked, id], civ).size - bondsOf(picked, civ).size; const v = score(id) * (1 + 0.12 * bonds); if (v > bv) { bv = v; best = id; } }
    picked.push(best);
  }
  // tanks to the front, sustain/support to the safest slot
  const byTank = picked.slice().sort((a, b) => ehp(s, b) - ehp(s, a));
  const e0 = ehp(s, byTank[0] || ""), e1 = byTank[1] ? ehp(s, byTank[1]) : 0;
  const healer = picked.find(id => ["sustain"].includes(HERO[id].build) && id !== byTank[0]);
  const formation = picked.length <= 2 ? "2-3" : e0 > e1 * 1.6 ? "1-4" : healer && picked.length >= 5 ? "1-3-1" : "2-3";
  const rows = rowsOf(formation); const order: string[] = [];
  const front = byTank.slice(0, rows[0]); order.push(...front);
  const rest = byTank.filter(id => !front.includes(id) && id !== healer);
  if (formation === "1-3-1") { order.push(...rest.slice(0, 3)); if (healer) order.push(healer); }
  else { order.push(...rest); if (healer) order.push(healer); }
  const slots: (string | null)[] = Array.from({ length: 5 }, (_, i) => order[i] || null);
  return { slots, formation, civ };
}
function bestCiv(s: Save): string | null { const ids = Object.keys(s.civs); if (!ids.length) return null; const R = ["N", "R", "SR", "SSR", "UR", "LR", "EX"]; return ids.sort((a, b) => R.indexOf(CIV[b].rarity) - R.indexOf(CIV[a].rarity))[0]; }
export function teamPower(s: Save, team: TeamCfg = s.team) { return (teamIds(s, team).filter(Boolean) as string[]).reduce((a, id) => a + power(finalize(heroSpec(s, id).base, heroSpec(s, id).mods)), 0); }

// ---------------- headless simulation ----------------
export interface SimOut { waves: number; deaths: number; shots: number; impacts: number; earlyHits: number; maxProjs: number; summons: number }
/** Runs `seconds` of idle play with the squad engine (dt from CFG.team.simDt). Used by tests and balance sims. */
export function simulateWar(s: Save, seconds: number, opts: { invest?: boolean; autoTeam?: boolean } = {}): SimOut {
  const rng = rngOf(s); const out: SimOut = { waves: 0, deaths: 0, shots: 0, impacts: 0, earlyHits: 0, maxProjs: 0, summons: 0 };
  let elapsed = 0;
  while (elapsed < seconds) {
    if (opts.autoTeam) s.team = recommend(s);
    const { war, heroes } = makeWar(s, rng);
    const w = waveSpecs(s, rng, heroes.length); war.placeEnemies(w.specs);
    const dt = CFG.team.simDt; let t = 0;
    while (!war.result && t < 60) { war.tick(dt); t += dt; }
    elapsed += t + 0.6; out.shots += war.stats.shots; out.impacts += war.stats.impacts; out.maxProjs = Math.max(out.maxProjs, war.stats.maxProjs); out.summons += war.stats.summons;
    const econ = heroMods(s, s.team.slots.find(Boolean) as string).econ;
    if (war.result === "win") {
      const fin = finalize(heroes[0].base, { ...heroes[0].mods, ...war.teamAura });
      for (let i = 0; i < w.specs.length; i++) grant(s, killReward(s, econ, fin, w.elite, war.lootMult, rng));
      if (w.elite) s.stats.elites++;
      out.waves++; advanceWave(s, true, (s.playSeconds + elapsed) * 1000);
    } else { out.deaths++; advanceWave(s, false, (s.playSeconds + elapsed) * 1000); }
    s.res.treasury += cityIncome(s, econ) * (t + 0.6);
    if (opts.invest) autoInvest(s, rng);
  }
  s.playSeconds += seconds; s.worldHours += seconds / 3600; s.retreatUntil = 0;
  return out;
}
/** Boss fight with the squad. `bot` plays the controlled unit (tests); otherwise AI only. */
export function runBossWar(s: Save, id: string, rng: Rng, bot: "skilled" | "afk" | "ai" = "ai", limit = CFG.boss.timeLimit[BOSS[id].kind]) {
  const sc = BOSS_SCENE[id]; const { war, heroes } = makeWar(s, rng, { manualBoss: bot !== "ai", scene: sc, weather: SCENE[sc].weather[0] });
  war.setBoss(bossSpec(s, id, heroes.length), BOSS_PHASES[id]);
  let t = 0; const dt = CFG.team.simDt; let lastTele = -1;
  while (!war.result && t < limit) {
    if (bot === "skilled") skilledBot(war);
    war.tick(dt); t += dt;
  }
  const b = war.boss!;
  return { won: war.result === "win", dmgFrac: 1 - b.hp / b.maxHp, war, t, phase: war.phase };
}
/** A decent human: reacts to telegraphs ~0.3 s before impact, blocks multi-hit moves, interrupts channels, sidesteps rail lanes, switches when the controlled unit falls. */
export function skilledBot(war: War) {
  const u = war.ctl();
  if (!u || u.dead) { const i = war.heroesP().findIndex(x => !x.dead); if (i >= 0) war.input({ switchTo: i }); return; }
  const tl = war.tele;
  const want = (): "block" | "dodge" | "none" => {
    if (!tl) return war.projs.some(p => p.side === "E" && p.to === u.uid && Math.hypot(p.x - u.x, p.y - u.y) < 120) ? "block" : "none";
    const dtI = tl.impact - war.t;
    if (tl.move.type === "lanes") { if (tl.lanes!.includes(laneOf(u.y)) && dtI < 0.9) war.input(laneOf(u.y) >= 2 ? "up" : "down"); return "none"; }
    if (tl.move.type === "channel") { war.input("skill"); return dtI < 0.25 ? "block" : "none"; }
    if (tl.move.type === "barrage" || tl.move.type === "volley") return war.t >= tl.impact - 0.2 ? "block" : "none";
    if (dtI < 0.3 && dtI > 0) return war.t >= war.dodgeReady ? "dodge" : "block";
    return "none";
  };
  const w = want();
  if (w === "dodge") { if (war.blocking) war.input("blockEnd"); war.input("dodge"); }
  else if (w === "block") { if (!war.blocking) war.input("blockStart"); }
  else {
    if (war.blocking) war.input("blockEnd");
    const ready = war.heroesP().findIndex(x => !x.dead && x.energy >= 100);
    if (ready >= 0 && war.heroesP()[ready].uid !== u.uid) war.input({ switchTo: ready });
    war.input("skill"); war.input("ult"); war.input("civ");
  }
}
export { stageScale };
