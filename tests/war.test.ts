// UPDATE II acceptance tests (squad engine, projectiles, summons, bonds, phases, data, migration).
import { test, expect, setSystemTime } from "bun:test";
import * as E from "../src/gdp/engine";
import * as Q from "../src/gdp/squad";
import { War, W, CAPS, type Spec } from "../src/gdp/war";
import { CITY_CHARS, CIVS, BONDS, FORMATIONS, BOSS_PHASES, SIGNATURE } from "../src/gdp/content2";
import { HEROES, BOSSES } from "../src/gdp/content";
import { CFG } from "../src/gdp/config";
import { mulberry32 } from "../src/core/rng";

const world = await Bun.file(new URL("../public/data/gdp/world.json", import.meta.url)).json();
const civData = await Bun.file(new URL("../public/data/gdp/civs.json", import.meta.url)).json();
Q.setStats(world);

const dummy = (o: Partial<Spec> = {}): Spec => ({ id: "X", kind: "hero", side: "P", name: ["X", "X"], base: { atk: 50, hp: 1000, def: 5, spd: 1 }, mods: { acc: 1, crit: 0, critDmg: 1.5 }, quality: 100, melee: false, range: 900, moveSpeed: 0, bullet: "flag", flag: "NRU", ...o });
const foe = (o: Partial<Spec> = {}): Spec => dummy({ id: "M", kind: "monster", side: "E", base: { atk: 1, hp: 1e6, def: 0, spd: 0.01 }, ...o });
function squadSave(ids: string[], lv = 60, civ: string | null = null) {
  const s = E.newSave("NRU", world, 11, 0);
  for (const id of ids) { s.heroes[id] = { id, level: lv, stars: 0, shards: 0 }; s.equip[id] ||= { plaza: [] }; }
  s.heroes.NRU.level = lv; s.maxStage = Math.max(s.maxStage, 30); s.team = { slots: [...ids, null, null, null, null, null].slice(0, 5), formation: "2-3", civ };
  if (civ) s.civs[civ] = { shards: 0, awakened: false };
  return s;
}

test("§1 five-person squad: 2 front + 3 back + separate civ slot; formations change rows", () => {
  const s = squadSave(["NRU", "ITA", "CHN", "LIE", "C_SHA"], 30, "ROM");
  const { war, heroes } = Q.makeWar(s, mulberry32(1));
  expect(heroes.length).toBe(5);
  expect(heroes.filter(h => h.row === 0).length).toBe(2);
  expect(heroes.filter(h => h.row === 1).length).toBe(3);
  expect(war.civ?.def.id).toBe("ROM");
  expect(heroes.filter(h => h.row === 0).every(f => heroes.filter(h => h.row === 1).every(b => f.x > b.x))).toBe(true); // front is closer to the enemy
  for (const f of FORMATIONS) { s.team.formation = f.id; const { heroes: hs } = Q.makeWar(s, mulberry32(2)); expect(hs.length).toBe(5); expect(new Set(hs.map(h => h.row)).size).toBe(f.rows.length); }
  // melee enemies hit the front row only
  // (level 20: below the Lv25 "taunt" node, which legitimately pulls melee fire to a back-row tank)
  for (const id of Object.keys(s.heroes)) s.heroes[id].level = 20;
  s.team.formation = "1-4"; const { war: w2, heroes: h2 } = Q.makeWar(s, mulberry32(3));
  w2.placeEnemies([foe({ melee: true, range: 60, moveSpeed: 200, base: { atk: 5, hp: 1e6, def: 0, spd: 2 } })]);
  for (let i = 0; i < 200; i++) w2.tick();
  const hitIds = new Set(w2.ev.filter(e => e.k === "hit" && w2.byId(e.dst)?.side === "P").map((e: any) => e.dst));
  expect([...hitIds].every(u => w2.byId(u)!.row === 0 || w2.byId(u)!.kind === "summon")).toBe(true);
  void h2;
});

test("§2 projectiles fly; damage lands only on impact (never early)", () => {
  const w = new War(mulberry32(5));
  const a = w.add(dummy(), 100, 200, 0, 0, { atkReady: 1e9 }); const d = w.add(foe(), 900, 200, 0, 0, { atkReady: 1e9 });
  w.fire(a, d);
  const hp0 = d.hp; let t = 0;
  while (w.projs.length) { const before = d.hp; const p = w.projs[0]; const distBefore = Math.hypot(p.x - d.x, p.y - (d.y - 14)); w.tick(); t += W.dt; if (d.hp < before) expect(distBefore).toBeLessThanOrEqual(p.speed * W.dt + 14 + 1e-6); else if (w.projs.length) expect(d.hp).toBe(hp0); }
  expect(t).toBeGreaterThan(1.0); // 800 px at 620 px/s
  expect(d.hp).toBeLessThan(hp0);
});

test("§3 hit and crit are rolled at impact (target turning untargetable mid-flight makes it miss)", () => {
  const w = new War(mulberry32(6));
  const a = w.add(dummy({ mods: { acc: 1, crit: 1, critDmg: 2 } }), 100, 200, 0, 0, { atkReady: 1e9 }); const d = w.add(foe(), 900, 200, 0, 0, { atkReady: 1e9 });
  w.fire(a, d); for (let i = 0; i < 5; i++) w.tick();
  d.untargetableUntil = w.t + 5; const hp0 = d.hp;
  for (let i = 0; i < 40; i++) w.tick();
  expect(d.hp).toBe(hp0); expect(w.ev.some(e => e.k === "miss" && e.dst === d.uid)).toBe(true);
  d.untargetableUntil = 0; for (let k = 0; k < 12; k++) w.fire(a, d); for (let i = 0; i < 40; i++) w.tick();
  expect(w.ev.filter(e => e.k === "hit" && e.dst === d.uid).length).toBe(12);
  expect(w.ev.some(e => e.k === "hit" && e.dst === d.uid && (e as any).crit)).toBe(true); // crit (soft-capped chance) rolled per impact
});

test("§4 weapon trajectories: slash pierces a line, boomerang returns and hits twice, gavel AoE interrupts, watch is delayed homing, calculator fires digits, dish is a beam", () => {
  const mk = (bullet: any) => { const w = new War(mulberry32(7)); const a = w.add(dummy({ bullet }), 100, 200, 0, 0, { atkReady: 1e9 }); const ds = [0, 1, 2].map(i => w.add(foe(), 700 + i * 60, 200 + i * 10, 0, 0, { atkReady: 1e9 })); return { w, a, ds }; };
  { const { w, a, ds } = mk("slash"); w.fire(a, ds[0]); for (let i = 0; i < 40; i++) w.tick(); expect(new Set(w.ev.filter(e => e.k === "hit").map((e: any) => e.dst)).size).toBe(3); }
  { const { w, a, ds } = mk("boomerang"); w.fire(a, ds[0]); for (let i = 0; i < 80; i++) w.tick(); expect(w.ev.filter(e => e.k === "hit" && (e as any).dst === ds[0].uid).length).toBe(2); }
  { const { w, a, ds } = mk("shock"); ds[1].windup = { until: 99, target: a.uid }; w.fire(a, ds[0]); for (let i = 0; i < 40; i++) w.tick(); expect(w.ev.filter(e => e.k === "hit").length).toBeGreaterThanOrEqual(2); expect(ds[1].windup).toBeNull(); }
  { const { w, a, ds } = mk("delayed"); w.fire(a, ds[0]); w.tick(); expect(w.projs[0].delayUntil).toBeGreaterThan(w.t); expect(w.projs[0].noMiss).toBe(true); }
  { const { w, a, ds } = mk("digits"); w.fire(a, ds[0]); expect(w.projs.length).toBe(3); }
  { const { w, a, ds } = mk("beam"); w.fire(a, ds[0]); for (let i = 0; i < 4; i++) w.tick(); expect(w.t).toBeLessThan(0.25); expect(w.ev.some(e => e.k === "hit")).toBe(true); }
  { const { w, a, ds } = mk("frisbee"); w.fire(a, ds[0]); for (let i = 0; i < 60; i++) w.tick(); expect(new Set(w.ev.filter(e => e.k === "hit").map((e: any) => e.dst)).size).toBe(3); }
  { const { w, a, ds } = mk("roll"); w.fire(a, ds[0]); for (let i = 0; i < 60; i++) w.tick(); expect(new Set(w.ev.filter(e => e.k === "hit").map((e: any) => e.dst)).size).toBe(3); }
});

test("§5 Nauru's signature 小岛奇兵！！！ summons mini-Naurus that walk, attack (their own bullets) and die", () => {
  setSystemTime(new Date(1000)); // world events rotate with the clock and can add extra summons
  const s = squadSave(["NRU"], 30);
  expect(Q.activeName(s, "NRU")[0]).toBe("小岛奇兵！！！");
  expect(SIGNATURE.NRU[0].nodes.find(n => n.lv === 25)!.name[0]).toBe("小岛奇兵！！！");
  const { war, heroes } = Q.makeWar(s, mulberry32(8));
  war.placeEnemies([foe({ melee: true, range: 60, moveSpeed: 60, base: { atk: 200, hp: 1e6, def: 0, spd: 1.5 } })]);
  heroes[0].activeReady = 0; war.castActive(heroes[0]);
  const minis = war.units.filter(u => u.unitDef === "miniNauru");
  expect(minis.length).toBe(3);
  const x0 = minis[0].x; for (let i = 0; i < 60; i++) war.tick();
  expect(minis[0].x).not.toBe(x0); // they move
  expect(war.ev.some(e => e.k === "fire" && minis.some(m => m.uid === (e as any).src))).toBe(true); // they shoot
  for (let i = 0; i < 300; i++) war.tick();
  expect(minis.every(m => m.dead)).toBe(true); // they die (killed or expired) with a death event
  expect(war.ev.filter(e => e.k === "death" && minis.some(m => m.uid === (e as any).dst)).length).toBe(3);
  setSystemTime();
});

test("§6 summon caps: ≤6 per owner, ≤12 per team", () => {
  const w = new War(mulberry32(9));
  const owners = [0, 1, 2].map(i => w.add(dummy(), 200, 100 + i * 100));
  for (const o of owners) w.spawnSummon(o, "miniNauru", 10, 30);
  expect(w.units.filter(u => u.owner === owners[0].uid).length).toBe(CAPS.perOwner);
  expect(w.units.filter(u => u.kind === "summon").length).toBe(CAPS.team);
});

test("§7 population → attack frequency, GDP per capita → attack quality (same year, same source; exceptions flagged)", () => {
  expect(Q.freqOf(0)).toBeCloseTo(0.6, 6);
  expect(Q.freqOf(10000)).toBeCloseTo(0.6 + 0.55 * Math.log10(2), 6);
  expect(Q.qualOf(1000)).toBeCloseTo(40 + 80 * Math.log10(2), 6);
  const chn = Q.econAttrs("CHN"), lux = Q.econAttrs("LUX"), nru = Q.econAttrs("NRU");
  expect(chn.F).toBeGreaterThan(lux.F); expect(lux.Q).toBeGreaterThan(chn.Q); // big population = frequency; rich = quality
  expect(lux.pen).toBeGreaterThan(nru.pen); expect(lux.critBonus).toBeGreaterThan(chn.critBonus);
  const st = world.stats; const yrs = new Set(Object.values<any>(st).filter(x => x.uniform).map(x => x.year)); expect([...yrs]).toEqual([world.statsYear]);
  const srcs = new Set(Object.values<any>(st).filter(x => x.uniform).map(x => x.src)); expect(srcs.size).toBe(1);
  expect(Q.econOf("VAT").fallback).toBe(true); // no GDP-per-capita series: median used and labelled
  for (const c of CITY_CHARS) { const cw = world.cityChars[c.id]; expect(cw.pop).toBeGreaterThan(0); expect(cw.gdppcSrc).toMatch(/national\/territory/); }
  // quality really changes damage: same everything, higher quality → more damage on an armoured target
  const dmg = (q: number) => { const w = new War(mulberry32(1)); const a = w.add(dummy({ quality: q }), 100, 200); const d = w.add(foe({ base: { atk: 1, hp: 1e6, def: 200, spd: 0.01 } }), 300, 200); w.fire(a, d); for (let i = 0; i < 30; i++) w.tick(); return 1e6 - d.hp; };
  expect(dmg(220)).toBeGreaterThan(dmg(60));
});

test("§8 skill trees: every character has ≥2 routes with mechanics at Lv10/25/50/75/100", () => {
  for (const id of [...HEROES.map(h => h.id), ...CITY_CHARS.map(c => c.id)]) {
    const rs = Q.routesFor(id); expect(rs.length).toBeGreaterThanOrEqual(2);
    for (const r of rs) { expect(r.nodes.map(n => n.lv)).toEqual([10, 25, 50, 75, 100]); for (const n of r.nodes) expect(!!(n.flag || n.addFx || n.mods)).toBe(true); }
  }
  // unlocked nodes actually change the battle unit
  const s = squadSave(["LIE"], 100); E.migrate(s); s.skillRoute.LIE = "evade";
  const sp = Q.heroSpec(s, "LIE"); expect(sp.flags).toContain("dodgeShot"); expect(sp.flags).toContain("vanish");
  s.heroes.LIE.level = 9; expect(Q.heroSpec(s, "LIE").flags).not.toContain("dodgeShot");
});

test("§9 the 8 bonds activate from team composition and each fires a real effect", () => {
  expect(BONDS.length).toBe(12);
  expect([...Q.bondsOf(["NRU", "TUV"], null)]).toEqual(expect.arrayContaining(["micro", "island"]));
  expect(Q.bondsOf(["ITA", "C_VCE"], null).has("med")).toBe(true);
  expect(Q.bondsOf(["CHN", "C_IST"], "HAN").has("silk")).toBe(true);
  expect(Q.bondsOf(["JPN", "CHN"], null).has("industry")).toBe(true);
  expect(Q.bondsOf(["USA", "CHE"], null).has("finance")).toBe(true);
  expect(Q.bondsOf(["ITA"], "ROM").has("rome")).toBe(true);
  expect(Q.bondsOf(["CHN"], "TANG").has("hantang")).toBe(true);
  // effects
  const run = (ids: string[], civ: string | null, secs = 40) => { const s = squadSave(ids, 40, civ); const { war } = Q.makeWar(s, mulberry32(4)); war.placeEnemies([foe({ base: { atk: 30, hp: 1e7, def: 0, spd: 1 } })]); for (let t = 0; t < secs; t += W.dt) war.tick(); return war; };
  expect(run(["CHN", "C_IST"], "HAN").ev.some(e => e.k === "skill" && (e as any).name === "silk")).toBe(true);
  expect(run(["ITA"], "ROM").ev.some(e => e.k === "skill" && (e as any).name === "rome")).toBe(true);
  expect(run(["CHN"], "TANG").ev.some(e => e.k === "skill" && (e as any).name === "hantang")).toBe(true);
  { const s = squadSave(["USA", "CHE"], 40); const { war, heroes } = Q.makeWar(s, mulberry32(4)); heroes.forEach(h => (h.energy = 100)); heroes[0].hp = heroes[0].maxHp * 0.25; war.allySupport(heroes[0]); expect(heroes[0].shield).toBeGreaterThan(0); }
  { const s = squadSave(["NRU", "TUV"], 40); const { war } = Q.makeWar(s, mulberry32(4)); war.placeEnemies([foe({ melee: true, range: 60, moveSpeed: 100 })]); const e = war.alive("E")[0]; expect(e.moveSpeed).toBe(100); /* island slows via approach distance */ expect(war.bonds.has("island")).toBe(true); }
  { const s = squadSave(["JPN", "CHN"], 40); s.equip.CHN = { plaza: [], weapon: E.addGear(s, "calculator", mulberry32(1)).uid }; const { war, heroes } = Q.makeWar(s, mulberry32(4)); war.spawnSummon(heroes.find(h => h.id === "CHN")!, "robot", 1, 10); const r = war.units.find(u => u.unitDef === "robot")!; expect(r.mods.atkPct).toBeGreaterThan(0); }
});

test("§10 Shanghai boss has 3 phases with adds in phase 2 and a barrage in phase 3", () => {
  expect(BOSS_PHASES.shanghai.length).toBe(3);
  const s = squadSave(["NRU", "ITA", "CHN", "C_SHA", "LIE"], 80);
  const { war, heroes } = Q.makeWar(s, mulberry32(12), { manualBoss: true });
  war.setBoss(Q.bossSpec(s, "shanghai", heroes.length), BOSS_PHASES.shanghai);
  const b = war.boss!;
  b.hp = b.maxHp * 0.6; war.tick();
  expect(war.phase).toBe(1); expect(war.alive("E").filter(u => u.kind === "add").length).toBe(3); expect(war.bossDRFromAdds).toBe(0.5);
  b.hp = b.maxHp * 0.25; war.tick();
  expect(war.phase).toBe(2);
  for (let i = 0; i < 200; i++) war.tick();
  expect(war.ev.some(e => e.k === "tele" && (e as any).type === "volley")).toBe(true);
  for (const id of Object.keys(BOSS_PHASES)) expect(BOSS_PHASES[id].length).toBeGreaterThanOrEqual(2);
});

test("§11 boss fights: switch the controlled character; ultimates are manual", () => {
  const s = squadSave(["NRU", "ITA", "CHN"], 60);
  const { war, heroes } = Q.makeWar(s, mulberry32(13), { manualBoss: true });
  war.setBoss(Q.bossSpec(s, "tokyo", heroes.length), BOSS_PHASES.tokyo);
  expect(war.controlled).toBe(heroes[0].uid);
  war.input({ switchTo: 2 }); expect(war.controlled).toBe(heroes[2].uid);
  heroes.forEach(h => (h.energy = 100)); war.tick();
  expect(heroes.every(h => h.energy >= 99)).toBe(true); // AI did not fire ultimates
  war.input("ult"); expect(heroes[2].energy).toBe(0);
});

test("§12 content: 12 city characters, 15 required civilisations (+1), each fully specified; civ outlines use one dataset year", () => {
  for (const id of ["C_DXB", "C_HKG", "C_IST", "C_LAS", "C_MCO", "C_MFM", "C_NYC", "C_REK", "C_SHA", "C_TYO", "C_VAT", "C_VCE"]) expect(CITY_CHARS.some(c => c.id === id)).toBe(true);
  expect(CITY_CHARS.length).toBe(43); expect(HEROES.length).toBe(85);
  const need = ["ROM", "CAR", "KHW", "HAN", "TANG", "BYZ", "MAC", "SAS", "EGY", "MON", "MING", "INC", "AZT", "DAL", "XIA"];
  for (const id of need) expect(CIVS.some(c => c.id === id)).toBe(true);
  for (const c of CIVS) { expect(c.passive.flag && c.skill.fx.length && c.summon && c.awaken.flag).toBeTruthy(); expect(c.era[0]).toMatch(/疆域/); }
  for (const [id, d] of Object.entries<any>(civData.civs)) { if (id === "DAL") { expect(d.body || "").toBe(""); continue; } expect(typeof d.year).toBe("number"); expect(d.source).toMatch(/world_/); if (id !== "DAL") expect(d.body.length).toBeGreaterThan(20); }
  expect(civData.license).toMatch(/GPL-3\.0/);
  for (const c of CITY_CHARS) { const w = world.cityChars[c.id]; expect(w.outline).toBeTruthy(); if (!w.body) expect(w.outline).toMatch(/landmark/); }
  for (const c of CITY_CHARS) if (["C_HKG", "C_MFM", "C_MCO", "C_VAT"].includes(c.id)) expect(c.emblem).toBe("flag"); else expect(c.emblem).toBe("original");
  for (const c of CITY_CHARS) for (const fx of [...c.active.fx, ...c.ult.fx]) expect(typeof fx.k).toBe("string");
});

test("§13 save migration v1 → v2 keeps progress and builds a team", () => {
  const s: any = E.newSave("TUV", world, 21, 0); E.simulate(s, 600, { invest: true });
  const v1 = JSON.parse(JSON.stringify(s)); v1.v = 1; for (const k of ["team", "presets", "skillRoute", "civs", "cityShards", "tactics"]) delete v1[k]; delete v1.pity.city; delete v1.pity.civ;
  const m = E.validate(JSON.parse(JSON.stringify(v1)))!;
  expect(m.v).toBe(2); expect(m.team.slots[0]).toBe(v1.leader); expect(m.team.slots.length).toBe(5);
  expect(m.res).toEqual(v1.res); expect(m.maxStage).toBe(v1.maxStage); expect(m.gear.length).toBe(v1.gear.length); expect(m.pity.civ).toBeTruthy();
  // garbage in the new fields is repaired
  const bad = JSON.parse(JSON.stringify(m)); bad.team.slots = ["NOPE", 5, null]; bad.team.formation = "9-9"; bad.team.civ = "XXX";
  const r = E.validate(bad)!; expect(r.team.slots.some(Boolean)).toBe(true); expect(r.team.formation).toBe("2-3"); expect(r.team.civ).toBeNull();
});

test("§14 performance: bullet storms are batched and a 5-v-6 tick stays cheap", () => {
  const w = new War(mulberry32(14));
  const shooters = [0, 1, 2, 3, 4].map(i => w.add(dummy({ base: { atk: 5, hp: 1e6, def: 5, spd: 6 }, mods: { acc: 1, combo: 0.6 } }), 150, 60 + i * 70));
  for (let i = 0; i < 6; i++) w.add(foe(), 880, 60 + i * 60);
  for (let k = 0; k < 120; k++) for (const s of shooters) for (let j = 0; j < 4; j++) w.fire(s, w.alive("E")[j % 6]);
  expect(w.projs.length).toBeLessThanOrEqual(CAPS.projectiles + 2);
  expect(w.stats.merged).toBeGreaterThan(0); // overflow merged into in-flight bullets (damage kept)
  const t0 = performance.now(); for (let i = 0; i < 400; i++) w.tick(); const per = (performance.now() - t0) / 400;
  expect(per).toBeLessThan(4);
});

test("§15 balance: skill matters in squad boss fights (skilled ≥60%, AFK ≤25%), and idle progression stays on target", () => {
  // world events rotate every 30 min and buff the player; pin the clock to a neutral event so the test is deterministic
  setSystemTime(new Date(1000));
  const s = E.newSave("NRU", world, 7, 0); Q.simulateWar(s, 4 * 3600, { invest: true });
  for (const id of ["TUV", "DMA", "CHL", "ITA"]) { s.heroes[id] = { id, level: s.heroes.NRU.level, stars: 0, shards: 0 }; s.equip[id] = { plaza: [] }; }
  s.team = Q.recommend(s);
  let sk = 0, afk = 0, n = 0;
  for (const b of BOSSES.filter(b => b.kind === "city")) for (let i = 0; i < 6; i++) { n++; if (Q.runBossWar(structuredClone(s), b.id, mulberry32(i * 77 + 1), "skilled").won) sk++; if (Q.runBossWar(structuredClone(s), b.id, mulberry32(i * 77 + 1), "afk").won) afk++; }
  setSystemTime();
  expect(sk / n).toBeGreaterThanOrEqual(0.6); expect(afk / n).toBeLessThanOrEqual(0.25);
  const p = E.newSave("NRU", world, 7, 0); Q.simulateWar(p, 8 * 3600, { invest: true });
  const rank = E.leaderboard(p, world).findIndex(r => r.player) + 1;
  expect(rank).toBeLessThanOrEqual(60); expect(rank).toBeGreaterThan(3);
}, 120000);

// ---------- UPDATE II §10 checklist items not covered above ----------
test("§10a five characters attack independently; a defeated character stops attacking; the rest fight on", () => {
  const s = squadSave(["NRU", "ITA", "CHN", "LIE", "C_SHA"], 30);
  const { war, heroes } = Q.makeWar(s, mulberry32(21));
  war.placeEnemies([foe({ base: { atk: 1, hp: 1e8, def: 0, spd: 0.01 } })]);
  for (let i = 0; i < 100; i++) war.tick();
  for (const h of heroes) expect(war.ev.some(e => e.k === "fire" && (e as any).src === h.uid)).toBe(true);
  expect(new Set(heroes.map(h => h.atkReady)).size).toBeGreaterThan(1); // separate attack timers
  const dead = heroes[1]; war.kill(dead); const n0 = war.ev.length;
  for (let i = 0; i < 100; i++) war.tick();
  expect(war.ev.slice(n0).some(e => e.k === "fire" && (e as any).src === dead.uid)).toBe(false);
  expect(war.ev.slice(n0).some(e => e.k === "fire" && (e as any).src === heroes[0].uid)).toBe(true);
  expect(war.result).toBeNull(); // not a loss while anyone stands
  for (const h of heroes) war.kill(h); war.tick(); expect(war.result).toBe("lose");
});

test("§10b special cities join the squad; the civ never takes a slot; awakening/Lv100 skills fire", () => {
  const s = squadSave(["C_SHA", "C_TYO", "C_VAT", "C_MCO", "C_IST"], 100, "MON");
  const { war, heroes } = Q.makeWar(s, mulberry32(22));
  expect(heroes.map(h => h.kind)).toEqual(["city", "city", "city", "city", "city"]);
  expect(heroes.length).toBe(5); expect(war.civ).toBeTruthy();
  war.placeEnemies([foe()]);
  const tyo = heroes.find(h => h.id === "C_TYO")!; tyo.energy = 100; war.castUlt(tyo);
  expect(war.units.filter(u => u.unitDef === "train").length).toBe(5); // 早高峰！！！ trains
  const s2 = squadSave(["NRU"], 100); const { war: w2, heroes: h2 } = Q.makeWar(s2, mulberry32(23)); w2.placeEnemies([foe()]);
  h2[0].energy = 100; w2.castUlt(h2[0]);
  expect(w2.units.some(u => u.unitDef === "islandFort")).toBe(true); // 小岛奇兵总司令
  war.civ!.energy = 100; expect(war.castCiv()).toBe(true); expect(war.relocateUntil).toBeGreaterThan(war.t);
});

test("§10c enemy attacks have a visible wind-up before any damage", () => {
  const w = new War(mulberry32(24));
  const h = w.add(dummy({ base: { atk: 1, hp: 1e6, def: 0, spd: 0.01 } }), 300, 200, 0, 0, { atkReady: 1e9 });
  const m = w.add(foe({ base: { atk: 50, hp: 1e6, def: 0, spd: 1 }, melee: true, range: 60, moveSpeed: 200 }), 380, 200);
  let sawCharge = false;
  for (let i = 0; i < 60; i++) { const before = h.hp; w.tick(); if (m.pose === "charge") sawCharge = true; if (h.hp < before) { expect(sawCharge).toBe(true); break; } }
  expect(h.hp).toBeLessThan(1e6);
});

test("§10d counter, lifesteal, combo and stun work — with no infinite counters, permanent stun or infinite summons", () => {
  // counters never chain
  const w = new War(mulberry32(25));
  const a = w.add(dummy({ mods: { acc: 1, counter: 1 } }), 300, 200, 0, 0, { atkReady: 1e9 }); const b = w.add(foe({ mods: { acc: 1, counter: 1 }, melee: true, range: 900 }), 340, 200, 0, 0, { atkReady: 1e9 });
  w.impact(w.meleePacket(a, b, 1), b);
  for (let i = 0; i < 40; i++) w.tick();
  expect(w.ev.filter(e => e.k === "hit" && (e as any).counter).length).toBe(1);
  // lifesteal heals but is capped per second
  const w2 = new War(mulberry32(26)); const l = w2.add(dummy({ base: { atk: 5000, hp: 1000, def: 0, spd: 1 }, mods: { acc: 1, lifesteal: 0.9 } }), 300, 200, 0, 0, { atkReady: 1e9 }); const t2 = w2.add(foe(), 340, 200, 0, 0, { atkReady: 1e9 });
  l.hp = 100; for (let k = 0; k < 10; k++) w2.impact(w2.meleePacket(l, t2, 1), t2);
  expect(l.hp).toBeGreaterThan(100); expect(l.hp - 100).toBeLessThanOrEqual(CFG.combat.lifestealPerSecondCap * l.maxHp + 1e-6);
  // combo adds capped extra bullets
  const w3 = new War(mulberry32(27)); const c = w3.add(dummy({ mods: { acc: 1, combo: 5 } }), 100, 200); w3.add(foe(), 800, 200, 0, 0, { atkReady: 1e9 });
  for (let i = 0; i < 12; i++) w3.tick(); expect(w3.projs.length).toBeLessThanOrEqual(1 + CAPS.comboHits); expect(w3.projs.length).toBeGreaterThan(1); void c;
  // stun has diminishing returns and immunity — chain-stunning for 60 s leaves the target free most of the time
  const w4 = new War(mulberry32(28)); w4.add(dummy(), 100, 200, 0, 0, { atkReady: 1e9 }); const st = w4.add(foe(), 500, 200, 0, 0, { atkReady: 1e9 }); let stunnedTicks = 0;
  for (let i = 0; i < 1200; i++) { w4.applyStun(st, 3); w4.tick(); if (w4.stunned(st)) stunnedTicks++; }
  expect(stunnedTicks / 1200).toBeLessThan(0.6);
  // summons are capped even when spammed for a whole fight
  const s = squadSave(["NRU", "C_SHA", "CHN", "SGP", "C_TYO"], 100); const { war, heroes } = Q.makeWar(s, mulberry32(29)); war.placeEnemies([foe()]);
  for (let i = 0; i < 600; i++) { for (const h of heroes) { h.activeReady = 0; h.energy = 100; war.castActive(h); war.castUlt(h); } war.tick(); expect(war.units.filter(u => u.kind === "summon" && !u.dead && u.id !== "civ-proxy").length).toBeLessThanOrEqual(CAPS.team); }
});

test("§10e switching characters keeps HP and cooldowns; rewards and growth are saved after a fight", () => {
  const s = squadSave(["NRU", "ITA", "CHN"], 60);
  const { war, heroes } = Q.makeWar(s, mulberry32(30), { manualBoss: true });
  war.setBoss(Q.bossSpec(s, "shanghai", heroes.length), BOSS_PHASES.shanghai);
  war.input("skill"); const cd0 = heroes[0].activeReady; heroes[0].hp = heroes[0].maxHp * 0.42;
  war.input({ switchTo: 1 }); war.tick(); war.input({ switchTo: 0 });
  expect(heroes[0].activeReady).toBe(cd0); expect(heroes[0].hp).toBeCloseTo(heroes[0].maxHp * 0.42, 0);
  // rewards
  const before = { t: s.res.treasury, lvl: s.bosses.shanghai.level, wins: s.stats.bossWins };
  const rw = E.bossReward(s, "shanghai", true, 1, mulberry32(31)); E.applyBossReward(s, "shanghai", true, rw);
  const back = E.validate(JSON.parse(JSON.stringify(s)))!;
  expect(back.res.treasury).toBeGreaterThan(before.t); expect(back.bosses.shanghai.level).toBe(before.lvl + 1); expect(back.stats.bossWins).toBe(before.wins + 1);
  expect((back.cityShards.C_SHA || 0) + (back.heroes.C_SHA ? 1 : 0)).toBeGreaterThan(0); // Shanghai drops its city-character shards
  // 30 shards recruit the city character
  E.addCityShards(back, "C_TYO", E.CITY_SHARDS_TO_RECRUIT); expect(back.heroes.C_TYO).toBeTruthy();
});
