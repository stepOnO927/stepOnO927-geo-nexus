import { test, expect } from "bun:test";
import { readFileSync } from "fs";
import { CFG, RARITIES } from "../src/gdp/config";
import { HEROES, LANDMARKS, WEAPONS, MONSTERS, BOSSES } from "../src/gdp/content";
import { finalize, Battle, fighter } from "../src/gdp/combat";
import * as E from "../src/gdp/engine";
import { BossFight, botStep } from "../src/gdp/boss";
import { buildWords, aiSchedule, ELITES, wordGain, isCorrect, expectedMs } from "../src/gdp/race";
import { mulberry32 } from "../src/core/rng";

const world = JSON.parse(readFileSync("public/data/gdp/world.json", "utf8"));
const meta = JSON.parse(readFileSync("public/data/countries.json", "utf8"));

test("content targets (85 countries, 100 landmarks, 30 weapons, 25 monsters, 20 bosses)", () => {
  expect(HEROES.length).toBe(85); // 83 summonable + Malta & Albania (classic-rank rewards)
  expect(new Set(HEROES.map(h => h.id)).size).toBe(85);
  expect(LANDMARKS.length).toBe(100);
  expect(WEAPONS.length).toBe(30);
  expect(MONSTERS.length).toBe(25);
  expect(BOSSES.length).toBe(20);
  expect(new Set([...LANDMARKS, ...WEAPONS].map(g => g.id)).size).toBe(130);
  for (const h of HEROES) {
    expect(h.normal && h.passive && h.active && h.ult).toBeTruthy();
    expect(h.active.fx.length).toBeGreaterThan(0); expect(h.ult.fx.length).toBeGreaterThan(0);
    expect(world.bodies[h.id]?.length).toBeGreaterThan(20); // real outline body
  }
  // every hero's kit is distinct
  const sigs = HEROES.map(h => JSON.stringify([h.active.fx, h.ult.fx, h.passive.mods, h.passive.econ]));
  expect(new Set(sigs).size).toBe(HEROES.length);
  for (const g of [...LANDMARKS, ...WEAPONS]) expect(Object.keys(g.main).length).toBeGreaterThan(0);
  expect(new Set(LANDMARKS.map(g => g.id)).size).toBe(100);
  for (const b of BOSSES) expect(b.shape === "skyline" || world.bosses[b.shape]?.length > 20).toBe(true);
});

test("soft caps hold for absurd stacks", () => {
  const f = finalize({ atk: 10, hp: 100, def: 5, spd: 1 }, { dodge: 50, lifesteal: 50, stun: 50, cdr: 50, counter: 50, combo: 50, dr: 50, crit: 50, spdPct: 999, stunRes: 9 });
  expect(f.dodge).toBeLessThanOrEqual(CFG.softCap.dodge!); expect(f.lifesteal).toBeLessThanOrEqual(CFG.softCap.lifesteal!);
  expect(f.stun).toBeLessThanOrEqual(CFG.softCap.stun!); expect(f.cdr).toBeLessThanOrEqual(CFG.softCap.cdr!);
  expect(f.counter).toBeLessThanOrEqual(CFG.softCap.counter!); expect(f.combo).toBeLessThanOrEqual(CFG.softCap.combo!);
  expect(f.dr).toBeLessThanOrEqual(CFG.softCap.dr!); expect(f.spd).toBeLessThanOrEqual(CFG.hardMax.spd); expect(f.stunRes).toBeLessThanOrEqual(CFG.hardMax.stunRes);
  // soft cap is monotone and starts with slope ~1
  expect(finalize({ atk: 1, hp: 1, def: 0, spd: 1 }, { dodge: 0.05 }).dodge).toBeCloseTo(0.048, 2);
});

function brute(id: string, side: "P" | "E") {
  return fighter({ id, name: [id, id], side, base: { atk: 10, hp: 5000, def: 10, spd: 3 }, mods: { counter: 99, combo: 99, lifesteal: 99, stun: 99, dodge: 99, crit: 1, critDmg: 2, acc: 1 } });
}
test("no infinite counters, combos, healing or permanent stun", () => {
  const b = new Battle(mulberry32(7), brute("A", "P"), [brute("B", "E")], false);
  let maxEventsPerTick = 0, hpHealedPerSec: Record<number, number> = {};
  let bActionable = 0;
  for (let i = 0; i < 600 && !b.over(); i++) {
    const before = b.ev.length; b.tick();
    maxEventsPerTick = Math.max(maxEventsPerTick, b.ev.length - before);
    if (!b.stunned(b.enemies[0])) bActionable++;
    for (const e of b.ev.slice(before)) if (e.k === "heal") { const s = Math.floor(e.t); hpHealedPerSec[s] = (hpHealedPerSec[s] || 0) + e.amt; }
  }
  // one attack ≤ 1 + 3 combo hits, each with ≤ 1 counter → bounded event count
  expect(maxEventsPerTick).toBeLessThan(80);
  for (const v of Object.values(hpHealedPerSec)) expect(v).toBeLessThanOrEqual(5000 * CFG.combat.lifestealPerSecondCap * 2 + 1);
  expect(bActionable / 600).toBeGreaterThan(0.25); // stun DR + immunity: never locked down
  const counters = b.ev.filter(e => e.k === "hit" && e.counter).length;
  expect(counters).toBeGreaterThan(0);
});

test("auto-battle is reproducible with a seed and every starter progresses", () => {
  for (const st of E.STARTERS) {
    const a = E.newSave(st, world, 99, 0), b = E.newSave(st, world, 99, 0);
    E.simulate(a, 1200, { invest: true }); E.simulate(b, 1200, { invest: true });
    expect(a.res.gdp).toBe(b.res.gdp); expect(a.maxStage).toBe(b.maxStage);
    expect(a.maxStage).toBeGreaterThanOrEqual(10);
  }
});

test("economy does not inflate: 24h greedy play stays finite and gradual", () => {
  const s = E.newSave("NRU", world, 5, 0);
  const ranks: number[] = [];
  for (let h = 1; h <= 24; h++) { E.simulate(s, 3600, { invest: true }); ranks.push(E.leaderboard(s, world).findIndex(r => r.player) + 1); }
  expect(Number.isFinite(s.res.gdp) && Number.isFinite(s.res.treasury)).toBe(true);
  expect(ranks[0]).toBeGreaterThan(100);       // not top-100 after 1 hour
  expect(ranks[7]).toBeGreaterThan(10);        // not top-10 after 8 hours
  expect(ranks[23]).toBeLessThan(ranks[7]);    // but clearly progressing
  expect(s.maxStage).toBeLessThan(400);
});

test("offline earnings are capped at 8 hours", () => {
  const s = E.newSave("TUV", world, 1, 0); s.rate = { t: 10, g: 1 };
  s.lastSeen = 0;
  const g = E.offlineGains(s, 1000 * 3600 * 50);
  expect(g.hours).toBe(8); expect(g.treasury).toBeCloseTo(10 * 8 * 3600 * CFG.economy.offlineEfficiency, 3);
});

test("gacha: published rates, 10-pull guarantee, hard pity", () => {
  for (const pool of ["hero", "landmark", "weapon"] as const) {
    const rates = E.effectiveRates(pool);
    expect(Object.values(rates).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
    const rng = mulberry32(123); const counts: Record<string, number> = {};
    const N = 200000; for (let i = 0; i < N; i++) { const r = E.rollRarity(pool, 0, rng); counts[r] = (counts[r] || 0) + 1; }
    for (const r of RARITIES) expect(Math.abs((counts[r] || 0) / N * 100 - rates[r])).toBeLessThan(0.35);
  }
  const s = E.newSave("KIR", world, 3, 0); s.res.gems = 1e9;
  const rng = mulberry32(9); let since = 0, maxSince = 0, sinceSSR = 0, maxSinceSSR = 0;
  for (let k = 0; k < 300; k++) {
    const out = E.pull(s, "hero", 10, rng)!;
    expect(out.some(o => RARITIES.indexOf(o.rarity) >= RARITIES.indexOf("SSR"))).toBe(true); // every 10-pull has an SSR+
    for (const o of out) { since = ["UR", "LR", "EX"].includes(o.rarity) ? 0 : since + 1; maxSince = Math.max(maxSince, since);
      sinceSSR = RARITIES.indexOf(o.rarity) >= RARITIES.indexOf("SSR") ? 0 : sinceSSR + 1; maxSinceSSR = Math.max(maxSinceSSR, sinceSSR); }
  }
  expect(maxSince).toBeLessThan(CFG.gacha.hardPity);
  // singles share the same counter: never 10 in a row without SSR+
  for (let k = 0; k < 2000; k++) { const [o] = E.pull(s, "hero", 1, rng)!; sinceSSR = RARITIES.indexOf(o.rarity) >= RARITIES.indexOf("SSR") ? 0 : sinceSSR + 1; maxSinceSSR = Math.max(maxSinceSSR, sinceSSR); }
  expect(maxSinceSSR).toBeLessThanOrEqual(CFG.gacha.ssrPity - 1);
  // weaker top rates than before: base SSR+ ≤ 5% for the nation pool
  const hr = E.effectiveRates("hero"); expect(hr.SSR + hr.UR + hr.LR + hr.EX).toBeLessThanOrEqual(5);
  // duplicates become shards
  expect(Object.values(s.heroes).some(h => h.shards > 0)).toBe(true);
});

test("gems: cost, no other currency, earning and exchange", () => {
  const s = E.newSave("KIR", world, 3, 0);
  expect(s.res.gems).toBe(CFG.gems.start);
  const t0 = s.res.treasury, g0 = s.res.gold;
  expect(E.pull(s, "hero", 10, mulberry32(1))).toBeNull(); // 480 < 1600
  expect(E.pull(s, "hero", 1, mulberry32(1))).not.toBeNull();
  expect(s.res.gems).toBe(CFG.gems.start - CFG.gacha.pools.hero.gems);
  expect(s.res.treasury).toBe(t0); expect(s.res.gold).toBe(g0);
  // first clears pay once; every 10th stage pays the milestone bonus
  const before = s.res.gems; s.stage = 10; s.maxStage = 10; s.wave = CFG.stage.wavesPerStage;
  E.advanceWave(s, true); expect(s.res.gems - before).toBe(CFG.gems.stageFirstClear + CFG.gems.milestone);
  const mid = s.res.gems; s.stage = 5; s.wave = CFG.stage.wavesPerStage; E.advanceWave(s, true); expect(s.res.gems).toBe(mid); // replay pays nothing
  // daily gift once per day
  const d = new Date(2026, 11, 1, 9).getTime();
  expect(E.claimDailyGems(s, d)).toBe(CFG.gems.dailyGift); expect(E.claimDailyGems(s, d + 3600e3)).toBe(0); expect(E.claimDailyGems(s, d + 86400e3)).toBe(CFG.gems.dailyGift);
  // exchange 3 gold → 1 gem
  s.res.gold = 30; const gm = s.res.gems; expect(E.exchangeGoldForGems(s, 10)).toBe(true); expect(s.res.gold).toBe(0); expect(s.res.gems).toBe(gm + 10); expect(E.exchangeGoldForGems(s, 1)).toBe(false);
  // migration grants the starting gems once to old saves
  const old = JSON.parse(JSON.stringify(s)); delete old.res.gems; for (const k in old.pity) delete old.pity[k].sinceSSR;
  const m = E.migrate(old); expect(m.res.gems).toBe(CFG.gems.start); expect(m.pity.hero.sinceSSR).toBe(0);
});

test("plaza stacking decays and gear ops work", () => {
  const s = E.newSave("NRU", world, 4, 0); const rng = mulberry32(4);
  s.heroes.NRU.level = 70;
  const base = E.heroMods(s, "NRU").mods.treasury || 0;
  s.equip.NRU.plaza = [];
  const ids = [0, 1, 2, 3].map(() => E.addGear(s, "konbini", rng).uid);
  ids.forEach(u => E.equip(s, "NRU", u));
  const four = E.heroMods(s, "NRU").mods.treasury || 0;
  const single = E.gearMain(s.gear.find(g => g.uid === ids[0])!).treasury;
  expect(four).toBeLessThan(single * 4 * 0.7); // 1 + .6 + .36 + .216 = 2.18
  // enhance, salvage, fuse
  s.res.treasury = 1e9; s.res.mats = 1e6;
  expect(E.enhance(s, ids[0])).toBe(true);
  const fodder = [0, 1, 2].map(() => E.addGear(s, "ruler", rng).uid);
  const fused = E.fuse(s, fodder, rng)!; expect(fused).toBeTruthy(); expect(GEARR(fused.id)).toBe("R");
  const m = E.salvage(s, E.addGear(s, "market", rng).uid); expect(m).toBeGreaterThan(0);
});
const GEARR = (id: string) => E.GEAR[id].rarity;

test("cities: specialization, trade synergy and anti-single-city cost", () => {
  const s = E.newSave("DMA", world, 2, 0);
  expect(s.cities.length).toBeGreaterThanOrEqual(3);
  const c0 = E.cityCost(s, 0, "com");
  s.cities[0].d.com = 10; s.cities[0].d.res = 5;
  expect(E.cityCost(s, 0, "fin")).toBeGreaterThan(E.cityCost(s, 1, "fin")); // a developed city costs more to grow
  expect(E.specialization(s.cities[0])).toBe("com");
  s.cities[1].d.fin = 10; s.cities[0].d.trans = 3; s.cities[1].d.trans = 3;
  const before = E.cityMult(s, 0);
  expect(E.setRoute(s, 0, 1)).toBe(true);
  expect(E.cityMult(s, 0)).toBeGreaterThan(before);
  expect(c0).toBeGreaterThan(0);
  expect(E.cityTier(s.cities[0])).toBeGreaterThanOrEqual(1);
});

test("bosses are beatable by skill above the player's power, and not by standing still", () => {
  const s = E.newSave("DMA", world, 11, 0);
  E.simulate(s, 2 * 3600, { invest: true });
  let skilledWins = 0, afkWins = 0, fights = 0, stronger = 0;
  for (const b of BOSSES) for (const seed of [1, 2]) {
    fights++;
    const mk = () => new BossFight(b, E.playerFighter(s), E.bossFighter(s, b.id), mulberry32(seed * 97 + b.id.length));
    const f1 = mk(), f2 = mk();
    if (E.power({ ...finalize(f1.boss.base, f1.boss.mods) }) > E.power(E.heroFinal(s, s.leader))) stronger++;
    for (let i = 0; i < 1600 && !f1.result(); i++) { botStep(f1, "skilled"); f1.tick(); }
    for (let i = 0; i < 1600 && !f2.result(); i++) { botStep(f2, "afk"); f2.tick(); }
    if (f1.result() === "win") skilledWins++; if (f2.result() === "win") afkWins++;
  }
  expect(stronger).toBeGreaterThanOrEqual(fights / 2);   // bosses out-power the player on paper…
  expect(skilledWins / fights).toBeGreaterThanOrEqual(0.6); // …yet good play wins most fights
  expect(afkWins / fights).toBeLessThanOrEqual(0.25);      // and mashing attack doesn't
});

test("save round-trip and corrupted save handling", () => {
  const s = E.newSave("KIR", world, 8, 0); E.simulate(s, 300, { invest: true });
  const back = E.validate(JSON.parse(JSON.stringify(s)));
  expect(back).toEqual(JSON.parse(JSON.stringify(s)));
  expect(E.validate({ v: 2 })).toBeNull(); expect(E.validate(null)).toBeNull();
  const broken = JSON.parse(JSON.stringify(s)); broken.res.treasury = -5; broken.gear.push({ uid: "x", id: "nope", lvl: 0, subs: [] });
  const fixed = E.validate(broken)!; expect(fixed.res.treasury).toBe(0); expect(fixed.gear.some(g => g.id === "nope")).toBe(false);
});

test("GDP RACE: AI is precomputed, deterministic, and languages are normalised", () => {
  const w1 = buildWords(meta, "en", mulberry32(5)), w2 = buildWords(meta, "en", mulberry32(5));
  expect(w1.map(w => w.text)).toEqual(w2.map(w => w.text));
  for (const e of ELITES) {
    const a = aiSchedule(e, w1, 1, "en", mulberry32(1)), b = aiSchedule(e, w1, 1, "en", mulberry32(1));
    expect(a).toEqual(b);
  }
  const zh = buildWords(meta, "zh", mulberry32(5));
  // the same relative speed earns comparable GDP in either language
  const gEn = wordGain(w1[0], expectedMs(w1[0], "en"), 0, 1, "en") / (0.6 + 0.4 * w1[0].diff);
  const gZh = wordGain(zh[0], expectedMs(zh[0], "zh"), 0, 1, "zh") / (0.6 + 0.4 * zh[0].diff);
  expect(gEn).toBeCloseTo(gZh, 6);
  expect(isCorrect(w1[0], w1[0].text.toUpperCase())).toBe(true);
  expect(isCorrect(w1[0], w1[0].text.slice(0, -1))).toBe(false);
  // Luxembourg really is slow early and fast late
  const lux = aiSchedule(ELITES.find(e => e.id === "LUX")!, w1, 1, "en", mulberry32(2));
  const first = lux.filter(e => e.t < 20000).length, last = lux.filter(e => e.t > 40000).length;
  expect(last).toBeGreaterThan(first);
});

test("knowledge link is one-way and grants the One Sweep weapon once", () => {
  const s = E.newSave("NRU", world, 1, 0); const rng = mulberry32(1);
  E.syncKnowledge(s, 500, {}, rng); expect(s.res.kp).toBe(0);           // history before starting doesn't count
  E.syncKnowledge(s, 530, { ONE_SWEEP: 1 }, rng); expect(s.res.kp).toBe(30);
  E.syncKnowledge(s, 530, { ONE_SWEEP: 1 }, rng);
  expect(s.gear.filter(g => g.id === "oneSweep").length).toBe(1);
});

// ── 鬼画符 / Ghost Talisman ──
import { parseBody, drawingShape, judge, similarity, STRICT, type Pt } from "../src/gdp/talisman";
const tBody = (id: string) => (id.startsWith("C_") ? ((world as any).cityChars[id].body || (world as any).cityChars[id].border) : world.bodies[id]);
const tArea = (p: Pt[]) => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2);
function tSketch(id: string, rng: () => number, sx = 3, sy = 3, jit = 0.025, n = 40): Pt[][] {
  const main = parseBody(tBody(id)).sort((a, b) => tArea(b) - tArea(a))[0];
  return [Array.from({ length: n }, (_, i) => { const [x, y] = main[Math.floor((i * main.length) / n)]; return [x * sx + (rng() - .5) * jit * 100 * sx, y * sy + (rng() - .5) * jit * 100 * sy] as Pt; })];
}
test("talisman: every player starts with one; old saves get one", () => {
  const s = E.newSave("KIR", world, 3, 0); expect(s.items.talisman).toBe(1);
  const old = JSON.parse(JSON.stringify(s)); delete old.items; expect(E.migrate(old).items.talisman).toBe(1);
});
test("talisman: a careful sketch of the main landmass finds the right outline (≥ 90% top-1)", () => {
  const cands = E.talismanCandidates(world as any); const rng = mulberry32(4);
  // every non-EX country and all 25 cities (10 of them via imported city borders); no EX at all
  expect(cands.length).toBe(HEROES.filter(h => h.rarity !== "EX" && !["MLT", "ALB"].includes(h.id)).length + Object.keys((world as any).cityChars).length + 1); // + 绝版 USSR; rank-only heroes excluded
  expect(cands.some(c => c.rarity === "EX")).toBe(false);
  let ok = 0; for (const c of cands) { const v = judge(drawingShape(tSketch(c.id, rng))!, cands); if (v.ranking[0].id === c.id) ok++; }
  expect(ok / cands.length).toBeGreaterThanOrEqual(0.9);
});
test("talisman: size does not matter, proportions only a little", () => {
  const cands = E.talismanCandidates(world as any); const rng = mulberry32(8);
  for (const id of ["ITA", "CHL", "EGY", "C_SHA"]) {
    const a = similarity(drawingShape(tSketch(id, rng, 1, 1, 0))!, cands.find(c => c.id === id)!).score;
    const b = similarity(drawingShape(tSketch(id, rng, 9, 9, 0))!, cands.find(c => c.id === id)!).score;
    const c2 = similarity(drawingShape(tSketch(id, rng, 3, 3 * 1.3, 0))!, cands.find(c => c.id === id)!).score;
    expect(Math.abs(a - b)).toBeLessThan(0.03); expect(a - c2).toBeLessThan(0.05);
  }
});
test("talisman: UR/LR are strict, EX never appears — a circle never yields UR/LR, and failed strict matches fall through", () => {
  const cands = E.talismanCandidates(world as any);
  const circle: Pt[][] = [Array.from({ length: 36 }, (_, i) => [Math.cos(i / 36 * 6.283) * 50, Math.sin(i / 36 * 6.283) * 50] as Pt)];
  const v = judge(drawingShape(circle)!, cands);
  expect(["UR", "LR", "EX"].includes(v.rarity)).toBe(false);
  for (const k of v.skipped) expect(k.score).toBeLessThan(k.need);
  expect(STRICT.UR! < STRICT.LR!).toBe(true); expect(STRICT.EX).toBeUndefined();
  // a careful sketch of the EX outline (Liechtenstein) gives something else
  const lie = judge(drawingShape(tSketch("LIE", mulberry32(5)))!, cands); expect(lie.id).not.toBe("LIE"); expect(lie.rarity).not.toBe("EX");
  expect(drawingShape([[[0, 0], [1, 1]]])).toBeNull(); // scribble too small
});
test("talisman: using it consumes one, grants the match, duplicate gives double shards", () => {
  const s = E.newSave("KIR", world, 3, 0); const rng = mulberry32(2);
  const r = E.useTalisman(s, world as any, tSketch("ITA", rng)) as E.TalismanResult;
  expect(r.id).toBe("ITA"); expect(s.items.talisman).toBe(0); expect(s.heroes.ITA).toBeTruthy();
  expect(E.useTalisman(s, world as any, tSketch("ITA", rng))).toBe("empty");
  s.items.talisman = 1; const r2 = E.useTalisman(s, world as any, tSketch("ITA", rng)) as E.TalismanResult;
  expect(r2.dupe).toBe(true); expect(r2.shards).toBe(CFG.rarity.shardsOnDupe.SSR * 2);
  s.items.talisman = 1; expect(E.useTalisman(s, world as any, [[[0, 0], [1, 0], [0, 1]]])).toBe("tooSmall"); expect(s.items.talisman).toBe(1);
});

test("capitals: Washington, Beijing, Amsterdam, Moscow … are in the city pool and the talisman pool", () => {
  const cands = E.talismanCandidates(world as any); const pool = E.poolItems("city").map(x => x.id);
  for (const id of ["C_WAS", "C_BJS", "C_AMS", "C_MOW", "C_BER", "C_LON", "C_MAD", "C_DEL", "C_MEX", "C_BUE", "C_CBR", "C_OSL"]) {
    expect(pool).toContain(id); expect(cands.some(c => c.id === id)).toBe(true);
    const cc = (world as any).cityChars[id]; expect(cc.body.length).toBeGreaterThan(50); expect(cc.pop).toBeGreaterThan(100000);
  }
  expect(Object.keys((world as any).cityChars).length).toBe(43);
});
test("绝版 USSR: talisman-only, never in a summon pool, strict LR check", () => {
  const all = (["hero", "landmark", "weapon", "city", "civ"] as const).flatMap(p => E.poolItems(p).map(x => x.id));
  expect(all).not.toContain("X_USSR");
  expect(E.HERO.X_USSR.rarity).toBe("LR");
  const cands = E.talismanCandidates(world as any); expect(cands.some(c => c.id === "X_USSR")).toBe(true);
  const s = E.newSave("KIR", world, 3, 0);
  const sk = (id: string) => { const main = parseBody(world.bodies[id]).sort((a, b) => tArea(b) - tArea(a))[0]; const L = [0]; for (let i = 1; i <= main.length; i++) L.push(L[i - 1] + Math.hypot(main[i % main.length][0] - main[i - 1][0], main[i % main.length][1] - main[i - 1][1]));
    const out: Pt[] = []; let j = 0; for (let k = 0; k < 120; k++) { const t = (k / 120) * L[main.length]; while (L[j + 1] < t) j++; const f = (t - L[j]) / ((L[j + 1] - L[j]) || 1); const a = main[j], b = main[(j + 1) % main.length]; out.push([(a[0] + (b[0] - a[0]) * f) * 4, (a[1] + (b[1] - a[1]) * f) * 4]); } return [out]; };
  const r = E.useTalisman(s, world as any, sk("X_USSR")) as E.TalismanResult; expect(r.id).toBe("X_USSR"); expect(s.heroes.X_USSR).toBeTruthy();
  s.items.talisman = 1; const r2 = E.useTalisman(s, world as any, sk("RUS")) as E.TalismanResult; expect(r2.id).not.toBe("X_USSR"); // drawing Russia is not the USSR
});
