// WORLD STAGES (§16) and long-term systems: unit / simulation tests.
import { test, expect } from "bun:test";
import * as E from "../src/gdp/engine";
import * as Q from "../src/gdp/squad";
import * as M from "../src/gdp/meta";
import { War, W, type Spec } from "../src/gdp/war";
import { Env } from "../src/gdp/env";
import { SCENES, SCENE, CHAPTERS, MECHS, sceneForStage, weatherFor, chapterOf, BOSS_SCENE, DEFAULT_PARALLAX } from "../src/gdp/stages";
import { TECH, PLACES, ARTIFACTS, HIDDEN, SETS, TUTORIAL, EVENTS } from "../src/gdp/metadata";
import { BOSSES } from "../src/gdp/content";
import { BOSS_PHASES } from "../src/gdp/content2";
import { mulberry32 } from "../src/core/rng";

const world = await Bun.file(new URL("../public/data/gdp/world.json", import.meta.url)).json();
Q.setStats(world);
const hero = (o: Partial<Spec> = {}): Spec => ({ id: "X", kind: "hero", side: "P", name: ["X", "X"], base: { atk: 50, hp: 5000, def: 5, spd: 1 }, mods: { acc: 1 }, quality: 100, melee: false, range: 900, moveSpeed: 0, bullet: "flag", flag: "NRU", ...o });
const foe = (o: Partial<Spec> = {}): Spec => hero({ id: "M", kind: "monster", side: "E", base: { atk: 5, hp: 1e6, def: 0, spd: 0.5 }, ...o });
function arena(sceneId: string, weather: any = "clear", opts: { civ?: string; melee?: boolean } = {}) {
  const war = new War(mulberry32(3), { env: new Env(sceneId, weather), civ: opts.civ ? { def: E.CIV[opts.civ], awakened: false, energy: 0, timers: {} } : null });
  const h = war.add(hero(), 250, 210); const e = war.add(foe(opts.melee ? { melee: true, range: 60, moveSpeed: 100 } : {}), 800, 210);
  return { war, h, e };
}
const run = (war: War, secs: number) => { for (let t = 0; t < secs; t += W.dt) war.tick(); };
const envEvents = (war: War) => war.ev.filter(e => e.k === "env").map((e: any) => e.what);

test("§16.1 thirteen chapters; changing chapter changes the scene; scenes rotate inside a chapter", () => {
  expect(CHAPTERS.length).toBe(13);
  const first = CHAPTERS.map(c => sceneForStage(c.stages[0]).id);
  expect(new Set(first).size).toBe(13);
  for (const c of CHAPTERS) { expect(c.scenes.length).toBeGreaterThanOrEqual(5); expect(new Set(Array.from({ length: 12 }, (_, i) => sceneForStage(c.stages[0] + i).id)).size).toBe(c.scenes.length); expect(E.BOSS[c.midBoss] && E.BOSS[c.finalBoss]).toBeTruthy(); }
  expect(chapterOf(1).n).toBe(1); expect(chapterOf(500).n).toBe(13);
  expect(SCENES.length).toBeGreaterThanOrEqual(80);
  for (const b of BOSSES) expect(SCENE[BOSS_SCENE[b.id]]).toBeTruthy();
});

test("§16.2/3 every scene declares moving objects, a mechanic, weather, music and six parallax layers", () => {
  expect(DEFAULT_PARALLAX.length).toBe(6);
  for (const s of SCENES) {
    expect(s.props.length).toBeGreaterThanOrEqual(1); expect(MECHS[s.mech]).toBeTruthy(); expect(s.weather.length).toBeGreaterThanOrEqual(1); expect(s.music).toBeTruthy();
    if (s.cat === "history") expect(s.era?.[0]).toMatch(/艺术化复原/);
    if (s.cat === "civic") expect(s.geo[0] + s.name[0]).toMatch(/卡通|虚构|非写实/);
  }
});

test("§16.4 weather (incl. night) rotates deterministically and differs across waves", () => {
  const s = SCENE.countryroad; const ws = new Set(Array.from({ length: 10 }, (_, w) => weatherFor(s, 3, w + 1)));
  expect(ws.size).toBeGreaterThan(1); expect(weatherFor(s, 3, 4)).toBe(weatherFor(s, 3, 4));
  expect(SCENES.some(x => x.weather.includes("night"))).toBe(true); expect(SCENES.some(x => x.weather.includes("aurora"))).toBe(true);
});

test("§16.5 scene mechanics really change the battle (warned in advance)", () => {
  // wind: tailwind bullets fly faster than headwind bullets
  { const { war, h, e } = arena("countryroad"); war.fire(h, e); const v1 = war.projs[0].speed; war.env!.windDir = -1; war.fire(h, e); expect(war.projs[1].speed).toBeLessThan(v1); }
  // wind shift is warned before it happens
  { const { war } = arena("countryroad"); run(war, 7); const ev = war.ev.filter(e => e.k === "env") as any[]; const warn = ev.findIndex(e => e.what === "wind" && e.warn), shift = ev.findIndex(e => e.what === "windShift"); expect(warn).toBeGreaterThanOrEqual(0); expect(shift).toBeGreaterThan(warn); }
  // fountain: a healing zone appears and heals
  { const { war, h } = arena("park"); h.hp = 1000; run(war, 8); expect(envEvents(war)).toContain("fountain"); expect(h.hp).toBeGreaterThan(1000); }
  // rails: a train hits units on its lane
  { const { war, h, e } = arena("trainstation"); h.y = e.y; run(war, 12); expect(envEvents(war)).toContain("train"); expect(war.ev.some(x => x.k === "hit" && (x as any).src === 0)).toBe(true); }
  // bills: three bills are offered; choosing one has real effects
  { const { war, h } = arena("capitol"); run(war, 11); expect(war.env!.bills?.length).toBe(3); war.env!.bills = [{ id: "overtime", name: ["", ""], pro: ["", ""], con: ["", ""] }]; war.env!.chooseBill(war, "overtime"); expect(war.stat(h).spd).toBeGreaterThan(1.2); }
  // shop: kills give coins, the shop sells real buffs
  { const { war, h } = arena("mall"); war.env!.coins = 10; war.env!.shopOpen = true; expect(war.env!.buy(war, "umbrella")).toBe(true); expect(h.shield).toBeGreaterThan(0); }
  // machine: firing it damages every enemy
  { const { war, e } = arena("industrial"); war.env!.machineReady = true; const hp = e.hp; war.env!.useMachine(war); run(war, 2); expect(e.hp).toBeLessThan(hp); }
  // market: bull market raises our damage
  { const { war, h, e } = arena("wallstreet"); const p = { ...war.meleePacket(h, e, 1), kind: "flag" as const }; const base = war.env!.dmgMult(h, e, p, war); war.env!.market = "bull"; expect(war.env!.dmgMult(h, e, p, war)).toBeGreaterThan(base); }
  // sandstorm / fog / platforms reduce accuracy
  { const { war, h, e } = arena("sahara"); war.env!.until.sandstorm = 99; expect(war.env!.accMod(h, e, war.meleePacket(h, e, 1), war)).toBeLessThan(0); }
  { const { war, h, e } = arena("chongqing"); h.y = 60; e.y = 380; expect(war.env!.accMod(h, e, { ...war.meleePacket(h, e, 1), kind: "flag" }, war)).toBeLessThan(0); }
  // traffic: red light stops walkers; water/snow slow melee; ice makes melee overshoot
  { const { war, e } = arena("towncenter", "clear", { melee: true }); war.env!.until.traffic = 99; const x = e.x; run(war, 1); expect(e.x).toBe(x); }
  { const { war, e } = arena("venice", "clear", { melee: true }); expect(war.env!.moveMult(e, war)).toBeLessThan(1); }
  { const { war, e } = arena("antarctica", "clear", { melee: true }); expect(war.env!.reachAdd(e)).toBeLessThan(0); run(war, 7); expect(war.units.some(u => u.unitDef === "penguin")).toBe(true); }
  // low gravity: extra bounce; darkness: pull + damage
  { const { war, h, e } = arena("iss"); war.fire(h, e); expect(war.projs[0].bounce).toBeGreaterThanOrEqual(1); }
  { const { war, e } = arena("blackhole"); const hp = e.hp; run(war, 10); expect(envEvents(war)).toContain("gravity"); expect(e.hp).toBeLessThan(hp); }
  // arena: hype builds on hits and resets when hurt
  { const { war, h, e } = arena("colosseum"); for (let i = 0; i < 5; i++) war.impact({ ...war.meleePacket(h, e, 1), noMiss: true }, e); expect(war.env!.hype).toBeGreaterThan(0); war.impact({ ...war.meleePacket(e, h, 1), noMiss: true }, h); expect(war.env!.hype).toBe(0); }
  // weather: storm lightning strikes after a warning; rain weakens electric attacks
  { const { war, e } = arena("countryroad", "storm"); const hp = e.hp; run(war, 10); const ev = envEvents(war); expect(ev.indexOf("lightning")).toBeLessThan(ev.indexOf("lightningStrike")); expect(e.hp).toBeLessThan(hp); }
  { const { war, h, e } = arena("countryroad", "rain"); expect(war.env!.dmgMult(h, e, { ...war.meleePacket(h, e, 1), kind: "beam" }, war)).toBeLessThan(1); }
});

test("§16.7 civilisation + matching historical scene → special performance with summons", () => {
  const { war } = arena("forum", "clear", { civ: "ROM" }); run(war, 4);
  expect(envEvents(war)).toContain("civPerformance"); expect(war.units.some(u => u.unitDef === "legion")).toBe(true);
  const other = arena("forum", "clear", { civ: "CAR" }); run(other.war, 4); expect(envEvents(other.war)).not.toContain("civPerformance");
});

test("§16.6 boss phase changes are battle events (the scene reads them)", () => {
  const s = E.newSave("NRU", world, 5, 0); s.maxStage = 30; const { war, heroes } = Q.makeWar(s, mulberry32(4), { manualBoss: true, scene: "lujiazui" });
  war.setBoss(Q.bossSpec(s, "shanghai", heroes.length), BOSS_PHASES.shanghai);
  war.boss!.hp = war.boss!.maxHp * 0.5; war.tick();
  expect(war.ev.some(e => e.k === "phase" && (e as any).phase === 1)).toBe(true);
});

test("§16.10 performance: 5v6 with a scene environment and a bullet storm stays fast", () => {
  const { war, h } = arena("timessquare", "rain"); for (let i = 0; i < 5; i++) war.add(foe(), 700 + i * 30, 60 + i * 70);
  for (let k = 0; k < 300; k++) war.fire(h, war.alive("E")[k % 6]);
  const t0 = performance.now(); for (let i = 0; i < 300; i++) war.tick(); expect((performance.now() - t0) / 300).toBeLessThan(4);
});

// ---------------- long-term systems ----------------
test("tech tree: prerequisites, exclusive tier-3 choices, real effects", () => {
  const s = E.newSave("NRU", world, 6, 0); s.res.treasury = 1e9;
  expect(M.canResearch(s, "automation")).toBe("prereq");
  expect(M.research(s, "mech")).toBe(true); expect(M.research(s, "automation")).toBe(true);
  expect(M.research(s, "heavy")).toBe(true); expect(M.canResearch(s, "precision")).toBe("exclusive");
  const before = E.heroFinal(s, "NRU").atk; M.research(s, "towers" as any) ; // not reachable: needs urban tier 2 first
  expect(s.tech.includes("towers")).toBe(false);
  s.maxStage = 30; s.team = { slots: ["NRU", null, null, null, null], formation: "2-3", civ: null };
  const { war } = Q.makeWar(s, mulberry32(1)); war.placeEnemies([foe()]); run(war, 22);
  expect(war.units.some(u => u.unitDef === "robot")).toBe(true); // Automated Factory helper
  void before; expect(TECH.length).toBeGreaterThanOrEqual(28);
});

test("exploration: real-time duration, rewards, artifacts → civ shards, hidden unlocks, clock-backwards safe", () => {
  const s = E.newSave("NRU", world, 7, 0); s.heroes.TUV = { id: "TUV", level: 1, stars: 0, shards: 0 }; s.equip.TUV = { plaza: [] }; s.res.treasury = 1e9;
  expect(M.sendExpedition(s, "TUV", "romeruins", 0)).toBe(false); // needs Archaeology
  M.research(s, "archaeo");
  expect(M.sendExpedition(s, "TUV", "romeruins", 1000)).toBe(true);
  expect(M.collectExpeditions(s, mulberry32(1), 1000 + 10 * 60000)).toEqual([]);   // not done yet
  expect(M.collectExpeditions(s, mulberry32(1), 0)).toEqual([]);                    // clock set backwards: still not done
  const r = M.collectExpeditions(s, mulberry32(1), 1000 + 60 * 60000);
  expect(r.length).toBe(1); expect(s.civs.ROM.shards).toBeGreaterThan(0);
  // completing a series gives 40 shards
  const sh = s.civs.ROM.shards; for (const a of ARTIFACTS.filter(a => a.series === "ROM")) if (!s.artifacts.includes(a.id)) { s.artifacts.push(a.id); }
  (M as any).collectExpeditions; // series completion is triggered on find; simulate the last find:
  s.artifacts = s.artifacts.filter(a => a !== "mosaic"); s.expeditions.push({ hero: "TUV", place: "romeruins", start: 0, end: 1 });
  let tries = 0; while (!s.artifacts.includes("mosaic") && tries++ < 30) { M.collectExpeditions(s, mulberry32(tries), 2); s.expeditions.push({ hero: "TUV", place: "romeruins", start: 0, end: 1 }); }
  expect(s.civs.ROM.shards).toBeGreaterThanOrEqual(sh + 40);
  // hidden: all artifacts → Lost City joins the roster
  s.artifacts = ARTIFACTS.map(a => a.id); M.checkHidden(s); expect(s.heroes.X_LOST).toBeTruthy();
  expect(PLACES.length).toBeGreaterThanOrEqual(20); expect(HIDDEN.length).toBe(4);
});

test("gear: lock blocks salvage/fuse, reforge keeps the locked sub, inherit moves levels, sets activate at 3", () => {
  const s = E.newSave("NRU", world, 8, 0); s.res.mats = 1e4; s.res.treasury = 1e9; const rng = mulberry32(2);
  const g = E.addGear(s, "burj", rng); M.toggleLock(s, g.uid); expect(E.salvage(s, g.uid)).toBe(0); M.toggleLock(s, g.uid); expect(E.salvage(s, g.uid)).toBeGreaterThan(0);
  const g2 = E.addGear(s, "eiffel", rng); if (!g2.subs.length) g2.subs = [["crit", 0.02], ["acc", 0.02]]; const kept = g2.subs[0]; M.reforge(s, g2.uid, 0, rng); expect(g2.subs[0]).toEqual(kept);
  const a = E.addGear(s, "skytree", rng), b = E.addGear(s, "shanghaitower", rng); a.lvl = 7; expect(M.inherit(s, a.uid, b.uid)).toBe(true); expect(b.lvl).toBe(7); expect(a.lvl).toBe(0);
  for (const id of ["giza", "colosseum", "wall"]) { const x = E.addGear(s, id, rng); s.equip.NRU.plaza.push(x.uid); }
  expect(M.setsOf(s, "NRU")).toContain("setRuins"); expect(SETS.length).toBe(5);
});

test("eras keep collections; friend codes round-trip; tutorial & squad slots progress; events rotate; news only from real events", () => {
  const s = E.newSave("NRU", world, 9, 0); s.heroes.ITA = { id: "ITA", level: 50, stars: 0, shards: 0 }; s.equip.ITA = { plaza: [] }; s.artifacts = ["denarius"]; s.maxStage = 140;
  s.res.gdp = 1e9; s.overtaken = []; const ok = M.canNewEra(s, world);
  if (ok) { M.newEra(s, world); expect(s.era).toBe(1); expect(s.heroes.ITA).toBeTruthy(); expect(s.artifacts).toEqual(["denarius"]); expect(s.maxStage).toBe(1); }
  const code = M.exportTeam(s, "Stephen"); const t = M.importTeam(code)!; expect(t.name).toBe("Stephen"); expect(M.importTeam("nope")).toBeNull(); expect(M.importTeam("GDPW1.!!!")).toBeNull();
  const std = M.standardSave(world, t); expect(Object.values(std.heroes).filter(h => h.level === 100).length).toBeGreaterThan(0);
  const f = E.newSave("NRU", world, 10, 0); f.tutorial = 0; M.tutorialCheck(f); expect(f.tutorial).toBeGreaterThanOrEqual(2); expect(TUTORIAL.length).toBe(10);
  f.maxStage = 1; expect(M.slotsOpen(f)).toBe(1); f.maxStage = 25; expect(M.slotsOpen(f)).toBe(5);
  expect(E.currentEvent(0).id).not.toBe(E.currentEvent(31 * 60000).id); expect(E.nextEvent(0).id).toBe(E.currentEvent(30 * 60000).id); expect(EVENTS.length).toBeGreaterThanOrEqual(12);
  const n = E.newSave("NRU", world, 11, 0); expect(n.news.length).toBe(0); E.applyBossReward(n, "shanghai", true, E.bossReward(n, "shanghai", true, 1, mulberry32(1))); expect(n.news[0].key).toBe("boss");
});

test("save migration fills every new field without losing progress", () => {
  const s: any = E.newSave("TUV", world, 21, 0); s.res.treasury = 12345; for (const k of ["tech", "expeditions", "placesDone", "artifacts", "news", "hidden", "tutorial", "era", "locked", "scenes", "eggs", "gfx", "chapterSeen"]) delete s[k];
  const m = E.validate(JSON.parse(JSON.stringify(s)))!; expect(m.res.treasury).toBe(12345); expect(m.tech).toEqual([]); expect(m.gfx.quality).toBe("high"); expect(m.tutorial).toBe(99);
});
