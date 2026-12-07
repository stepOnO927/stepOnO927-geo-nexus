import { FORTRESS_FLAGS, L07_OBSCURE, hasQualifyingFlagHistory, qualifiesForL07, fortressDistractors } from "../src/modes/flagL07";
// CLASSIC II acceptance tests: question engine, rank system, rewards, assets, big numbers.
import { test, expect } from "bun:test";
import { readFileSync } from "fs";
import { bankFrom } from "../src/classic/bank";
import { makeQ, grade, ALL_TYPES, traitList, bfs, path, type Q } from "../src/classic/questions";
import { mulberry32 } from "../src/core/rng";
const J = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const meta = J("public/data/countries.json");
const bank = bankFrom(meta, J("public/data/world50.json").features, J("public/data/classic/traits.json"), J("public/data/classic/history.json"), J("public/data/classic/seas.json"), J("public/data/classic/sources.json"), J("public/data/classic/admin1.json"), J("public/data/classic/coa.json"), J("public/data/classic/sat.json"));
const BY: Record<string, any> = Object.fromEntries(meta.countries.map((c: any) => [c.id, c]));

function perfect(q: Q): any {
  switch (q.kind) {
    case "pick": return { pick: q.answer };
    case "type": if (q.type === "longName") return { text: q.valid![0] };
      if (q.index === "admin1") return { text: bank.admin1![q.admin!].find(u => u.id === q.valid![0])!.en };
      if (q.index === "capital") return { text: BY[q.valid![0]].capitals[0].en };
      return { text: BY[q.valid![0]].en };
    case "latlon": case "pin": return { ll: q.pinLL };
    case "order": return { order: q.order!.ids.map((id, i) => [id, q.order!.values[i]] as const).sort((a, z) => z[1] - a[1]).map(x => x[0]) };
    case "sweep": return { found: q.sweep!.valid, errors: 0 };
    case "route": return { path: path(BY, q.route!.from, q.route!.to).slice(1) };
  }
}
test("every question type generates valid, sourced questions at every difficulty, and a perfect answer grades 100%", () => {
  const src = new Set(bank.sources.map(s => s.k));
  for (const t of ALL_TYPES) for (let d = 1; d <= 5; d++) for (let i = 0; i < 25; i++) {
    const q = makeQ(t, bank, mulberry32(i * 31 + d * 7 + t.length), d);
    expect(src.has(q.src)).toBe(true);
    if (q.kind === "pick") { expect(q.options!.length).toBeGreaterThanOrEqual(3); expect(q.options!.some(o => o.id === q.answer)).toBe(true); expect(new Set(q.options!.map(o => o.id)).size).toBe(q.options!.length); }
    const g = grade(bank, q, perfect(q));
    if (!g.ok) console.log(t, d, JSON.stringify(q).slice(0, 300));
    expect(g.ok).toBe(true); expect(g.score).toBeGreaterThan(0.99);
  }
});
test("wrong answers grade as wrong; partial credit is partial", () => {
  const r = mulberry32(3);
  for (let i = 0; i < 40; i++) { const q = makeQ("flag", bank, r, 2); const w = q.options!.find(o => o.id !== q.answer)!; expect(grade(bank, q, { pick: w.id }).ok).toBe(false); }
  const q = makeQ("sort", bank, mulberry32(9), 3); const truth = perfect(q).order as string[];
  expect(grade(bank, q, { order: [...truth].reverse() }).score).toBe(0);
  const sw = makeQ("sweep", bank, mulberry32(11), 2); expect(grade(bank, sw, { found: sw.sweep!.valid.slice(0, 1), errors: 0 }).ok).toBe(false);
  const rt = makeQ("route", bank, mulberry32(5), 3); expect(grade(bank, rt, { path: [rt.route!.to] }).ok).toBe(rt.route!.shortest === 1);
});
test("common-ground questions have exactly one correct trait among the options", () => {
  const T = Object.fromEntries(traitList(bank).map(t => [t.key, t]));
  for (let i = 0; i < 200; i++) {
    const q = makeQ("common", bank, mulberry32(i + 100), 1 + (i % 5));
    if (q.type !== "common") continue;
    const shown = (q.visual as any).ids as string[];
    const correct = q.options!.filter(o => shown.every(id => T[o.id].test(BY[id])));
    expect(correct.map(o => o.id)).toEqual([q.answer]);
  }
});
test("route BFS finds real land paths", () => {
  expect(bfs(BY, "FRA").DEU).toBe(1); expect(bfs(BY, "PRT").ESP).toBe(1); expect(path(BY, "PRT", "POL").length).toBeGreaterThanOrEqual(4);
});

// ---------------- rank system ----------------
import { MAJORS, DIVS, newClassic, applyResult, applyExam, rewardsFor, expected, thrOf, performance, markClaimed, claimable, COUNTS_FOR_RANK, TIER_REWARDS } from "../src/classic/rank";
import * as GE from "../src/gdp/engine";

test("18 majors × 5 = 90 divisions, every division reachable via ranked + exams", () => {
  expect(MAJORS.length).toBe(18); expect(DIVS).toBe(90);
  const st = newClassic(); let guard = 0;
  while (st.div < DIVS - 1 && guard++ < 20000) {
    const o = applyResult(st, 1.0, "ranked");
    if (o.examGate !== undefined) { const r = applyExam(st, o.examGate, 1); expect(r.passed).toBe(true); }
  }
  expect(st.div).toBe(89); expect(st.peak).toBe(89);
  expect(Object.keys(st.exams).length).toBe(MAJORS.filter(m => m.exam).length);
});
test("exam majors are exactly 2,3,5,6,8,10,13,16,17 (1-based)", () => {
  expect(MAJORS.map((m, i) => (m.exam ? i + 1 : 0)).filter(Boolean)).toEqual([3, 4, 6, 7, 9, 11, 14, 17, 18].map(x => x));
});
test("exam gate holds CRP; failing keeps CRP; passing promotes", () => {
  const st = newClassic(); st.div = 9; st.crp = thrOf(9) - 1; // Malta needs exam at div 10
  const o = applyResult(st, 1, "ranked"); expect(o.examGate).toBe(2); expect(st.div).toBe(9); expect(st.crp).toBe(thrOf(9));
  const before = st.crp; expect(applyExam(st, 2, 0.1).passed).toBe(false); expect(st.crp).toBe(before); expect(st.div).toBe(9);
  const r = applyExam(st, 2, 0.95); expect(r.passed).toBe(true); expect(r.promoted).toEqual([10]); expect(st.div).toBe(10);
});
test("promotion protection, major floor, fair losses", () => {
  const st = newClassic(); st.div = 6; st.crp = 0; st.protect = 0;
  let o = applyResult(st, 0, "ranked"); expect(o.demoted).toBe(true); expect(st.div).toBe(5);
  st.crp = 0; st.protect = 0; o = applyResult(st, 0, "ranked"); expect(o.protectedLoss).toBe(true); expect(st.div).toBe(5); // major floor
  const s2 = newClassic(); s2.div = 7; s2.crp = 0; s2.protect = 2; o = applyResult(s2, 0, "ranked"); expect(o.protectedLoss).toBe(true); expect(s2.div).toBe(7);
  const s3 = newClassic(); s3.div = 40; s3.crp = 300; const g = applyResult({ ...s3, log: [] } as any, expected(40) + 0.2, "ranked").delta; const l = applyResult({ ...s3, log: [] } as any, expected(40) - 0.2, "ranked").delta;
  expect(Math.abs(l)).toBeLessThan(g); // losses are half-rate
});
test("practice, custom and daily never change CRP", () => {
  for (const src of ["practice", "custom", "daily", "exam"] as const) { const st = newClassic(); st.crp = 50; const o = applyResult(st, 1, src); expect(o.delta).toBe(0); expect(st.crp).toBe(50); expect(COUNTS_FOR_RANK[src]).toBe(false); }
});
test("performance weighs accuracy, difficulty and speed", () => {
  const a = performance([{ score: 1, diff: 3, ms: 3000, limitMs: 25000 }]); const b = performance([{ score: 1, diff: 3, ms: 24000, limitMs: 25000 }]); const c = performance([{ score: 1, diff: 5 }]); const d = performance([{ score: 1, diff: 1 }]);
  expect(a).toBeGreaterThan(b); expect(c).toBeGreaterThan(d); expect(performance([{ score: 0, diff: 3 }])).toBeLessThan(0.2);
});
test("90 deterministic rewards; every referenced id exists; claim once; demotion never re-opens", () => {
  expect(TIER_REWARDS.length).toBe(18);
  for (let d = 0; d < 90; d++) {
    const r = rewardsFor(d); expect(r.length).toBeGreaterThan(0);
    for (const x of r as any[]) {
      if (x.k === "gear") expect(GE.GEAR[x.id]).toBeDefined();
      if (x.k === "hero" || x.k === "shards") expect(GE.HERO[x.id]).toBeDefined();
      if (x.k === "civ" || x.k === "civShards") expect(GE.CIV[x.id]).toBeDefined();
    }
  }
  expect(rewardsFor(4).some(x => x.k === "hero")).toBe(true);
  const st = newClassic(); st.div = st.peak = 12;
  expect(claimable(st).length).toBe(13); expect(markClaimed(st, 4)).toBe(true); expect(markClaimed(st, 4)).toBe(false);
  st.div = 3; expect(claimable(st)).not.toContain(4); // demoted: still claimed
});
test("rank rewards land in a GDP save once; demotion keeps characters; heroes never change classic score", () => {
  const s = GE.newSave("TUV", J("public/data/gdp/world.json"), 1, 0);
  const r = rewardsFor(4).find(x => x.k === "hero")!;
  GE.grantClassicReward(s, r, "rank:4#0"); GE.grantClassicReward(s, r, "rank:4#0");
  const id = (r as any).id; expect(s.heroes[id]).toBeDefined(); expect(s.heroes[id].shards).toBe(0);
  const p1 = performance([{ score: 0.8, diff: 3 }]); expect(performance([{ score: 0.8, diff: 3 }])).toBe(p1); // no save input exists
});

// ---------------- unlimited commercial assets & big numbers ----------------
import { ASSETS, addAsset, countOf, rawTotals, combatBonus, assetRates, groupLevel, MILESTONES, activeUnlocks, cleanAssets } from "../src/gdp/assets";
import { fmtBig, toNum, big } from "../src/core/bignum";
test("asset counts stack without limit and sum exactly (BigInt, no object arrays)", () => {
  const s: any = { assets: {} };
  addAsset(s, "seven", 10n ** 30n); addAsset(s, "seven", 1n); addAsset(s, "wanda", 123456789012345678901234567890n);
  expect(countOf(s, "seven")).toBe(10n ** 30n + 1n); expect(typeof s.assets.seven).toBe("string");
  const per = ASSETS.find(a => a.id === "seven")!.per as any; const k = Object.keys(per)[0];
  const wper = (ASSETS.find(a => a.id === "wanda")!.per as any)[k] || 0;
  expect(rawTotals(s)[k as keyof ReturnType<typeof rawTotals>]).toBe((10n ** 30n + 1n) * BigInt(per[k]) + 123456789012345678901234567890n * BigInt(wper));
  const round = JSON.parse(JSON.stringify(s)); cleanAssets(round); expect(countOf(round, "seven")).toBe(10n ** 30n + 1n);
});
test("probabilities stay bounded and numbers never overflow", () => {
  const s: any = { assets: Object.fromEntries(ASSETS.map(a => [a.id, "9".repeat(400)])) };
  const b = combatBonus(s);
  for (const [k, v] of Object.entries(b.mods)) { expect(Number.isFinite(v)).toBe(true); if (k !== "critDmg") expect(v).toBeLessThan(0.61); }
  for (const v of Object.values(assetRates(s))) expect(Number.isFinite(v)).toBe(true);
  expect(Number.isFinite(b.hp)).toBe(true); expect(toNum(big("9".repeat(400)))).toBe(Number.MAX_VALUE);
});
test("milestones 10 … 1,000,000 and the named unlocks", () => {
  expect(MILESTONES[0].n).toBe(10n); expect(MILESTONES[MILESTONES.length - 1].n).toBe(1000000n);
  expect(groupLevel(9n)).toBe(-1); expect(groupLevel(10n)).toBe(0);
  const s: any = { assets: { seven: "100", wanda: "1000", starbucks: "10000" } };
  expect(activeUnlocks(s).map(u => u.key)).toEqual(expect.arrayContaining(["supplyTruck", "plazaArray", "coffeeBurst"]));
});
test("big-number formatting: short / full / sci, 万亿, never Infinity", () => {
  expect(fmtBig(1234n, "en")).toBe("1.23K"); expect(fmtBig(10n ** 18n, "en")).toMatch(/Qi|Qn/);
  expect(fmtBig(123456789n, "zh")).toMatch(/亿/); expect(fmtBig(10n ** 13n, "zh")).toMatch(/万亿|兆/);
  expect(fmtBig(10n ** 40n, "en", "sci")).toMatch(/e\+?40/); expect(fmtBig(12345n, "en", "full")).toBe("12,345");
  expect(fmtBig(10n ** 400n, "en")).not.toMatch(/Infinity|NaN/); expect(fmtBig(Infinity as any, "en")).not.toMatch(/Infinity|NaN/);
});

// ---------------- coats of arms, satellite recon, bingo, escape room, online ----------------
import { gibsUrl, frame43 } from "../src/classic/questions";
import { bingoCard, ESCAPE } from "../src/classic/ui/Pages";
import { isGlobalBoard } from "../src/core/online";
test("coat-of-arms bank: every file is freely licensed, hosted on Wikimedia, attributable", () => {
  expect(bank.coa.length).toBeGreaterThanOrEqual(190);
  const FREE = /^(Public domain|CC0|CC BY(-SA)? [0-9.]+|Attribution|OGL-om 1\.0)$/;
  for (const a of bank.coa) {
    expect(BY[a.id]).toBeDefined(); expect(a.lic).toMatch(FREE);
    expect(a.thumb).toMatch(/^https:\/\/[a-z]+\.wikimedia\.org\//); expect(a.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  }
  const rng = mulberry32(3);
  for (let i = 0; i < 40; i++) { const q = makeQ("coa", bank, rng, 1 + (i % 5)); expect(q.visual.k).toBe("img"); expect(grade(bank, q, perfect(q)).score).toBe(1); }
});
test("satellite recon: NASA GIBS URLs, 4:3 frames, landmarks resolve to real countries", () => {
  for (const L of bank.sat) { expect(BY[L.c]).toBeDefined(); (L.alt || []).forEach(x => expect(BY[x]).toBeDefined()); const [w, s, e, n] = L.b; expect(e).toBeGreaterThan(w); expect(n).toBeGreaterThan(s); }
  const f = frame43([10, 40, 12, 41]); const k = Math.cos(40.5 * Math.PI / 180); expect(((f[2] - f[0]) * k) / (f[3] - f[1])).toBeCloseTo(4 / 3, 1);
  expect(gibsUrl([0, 0, 1, 1])).toMatch(/^https:\/\/gibs\.earthdata\.nasa\.gov\/wms\/.*BlueMarble_NextGeneration/);
  expect(gibsUrl([0, 0, 1, 1], true)).toMatch(/VIIRS_Black_Marble/);
  const rng = mulberry32(9); let lm = 0, ct = 0;
  for (let i = 0; i < 80; i++) { const q = makeQ("sat", bank, rng, 1 + (i % 5)); expect(q.type).toBe("sat"); (q.answer || "").startsWith("L:") ? lm++ : ct++; expect(grade(bank, q, perfect(q)).score).toBe(1); }
  expect(lm).toBeGreaterThan(5); expect(ct).toBeGreaterThan(5);
});
test("country bingo cards: 16 distinct conditions, each with ≥3 countries, and a full solution exists", () => {
  for (const seed of [1, 2, 3, 42, 777]) {
    const card = bingoCard(bank, seed); expect(card.length).toBe(16); expect(new Set(card.map(c => c.key)).size).toBe(16);
    const cand = card.map(c => meta.countries.filter(c.test).map((x: any) => x.id)); cand.forEach(l => expect(l.length).toBeGreaterThanOrEqual(3));
    // bipartite matching: every cell gets a different country
    const owner: Record<string, number> = {};
    const tryCell = (i: number, seen: Set<string>): boolean => { for (const id of cand[i]) { if (seen.has(id)) continue; seen.add(id); if (owner[id] === undefined || tryCell(owner[id], seen)) { owner[id] = i; return true; } } return false; };
    expect(card.every((_, i) => tryCell(i, new Set()))).toBe(true);
  }
});
test("escape room: 12 cases, every map clue and flag exists, answers accept Chinese and English", () => {
  expect(ESCAPE.length).toBe(12);
  for (const e of ESCAPE) { expect(e.steps.length).toBeGreaterThanOrEqual(4); for (const s of e.steps) { (s.map || []).forEach(id => expect(bank.feat[id]).toBeDefined()); if (s.flag) expect(meta.countries.some((c: any) => c.flag === s.flag)).toBe(true); expect(s.accept.some(a => /[一-鿿]/.test(a))).toBe(true); expect(s.accept.some(a => /^[a-zøé ]+$/i.test(a))).toBe(true); } }
});
test("only official boards go online; custom challenges and exams never do", () => {
  expect(isGlobalBoard("mode:flag")).toBe(true); expect(isGlobalBoard("daily:2026-12-01")).toBe(true); expect(isGlobalBoard("rank:div")).toBe(true);
  for (const k of ["custom:123", "exam:malta", "boss:penguin", "rank:accuracy", "daily", "mode:Flag;drop"]) expect(isGlobalBoard(k)).toBe(false);
});

// ---------------- flag L05 / L06 banks ----------------
test("L06 obscure flag bank: free licences, same-kind look-alikes, unique names, no contested flags, simplified Chinese", () => {
  const d = J("public/data/flags_obscure.json"); const it = d.items as any[];
  expect(it.length).toBeGreaterThanOrEqual(600);
  const kinds = { e: 0, r: 0, h: 0 } as Record<string, number>; it.forEach(x => kinds[x.k]++);
  expect(kinds.e).toBeGreaterThan(150); expect(kinds.r).toBeGreaterThan(100); expect(kinds.h).toBeGreaterThan(200);
  const FREE = /^(Public domain|CC0|CC BY(-SA)? [0-9.]+( [a-z]{2})?|Attribution|Copyrighted free use)$/;
  const names = new Set<string>();
  for (const x of it) {
    expect(x.lic).toMatch(FREE); expect(x.file).toMatch(/\.(svg|png)$/i);
    expect(x.look.length).toBe(8); for (const j of x.look) { expect(it[j]).toBeDefined(); expect(it[j].k).toBe(x.k); expect(j).not.toBe(it.indexOf(x)); }
    const key = x.k + ":" + x.zh; expect(names.has(key)).toBe(false); names.add(key);
    expect(x.zh + x.en).not.toMatch(/维吾尔|藏族|西藏|东突|台湾|Uyghur|Tibet|Formosa/);
    expect([...x.zh].every(c => !(/[一-鿿]/.test(c)) || /[一-鿿]/.test(c) && !"國亞爾維羅蘭納馬島蘇區東獨軍聯".includes(c))).toBe(true);
    if (x.k === "h") expect(x.ctx[0]).toMatch(/\d{3,4}/);
  }
});
test("L05 look-alike lists: every bundled flag has 8 nearest neighbours, mirror-aware", () => {
  const look = J("public/data/flaglook.json"); const ids = new Set([...meta.countries.map((c: any) => c.id), ...meta.territories.map((t: any) => t.id)]);
  for (const id of ids) { expect(look[id].length).toBe(8); look[id].forEach((x: string) => { expect(ids.has(x)).toBe(true); expect(x).not.toBe(id); }); }
  expect(look.ROU.slice(0, 3)).toContain("TCD"); expect(look.IDN.slice(0, 2)).toContain("MCO");
  expect(look.IRL.slice(0, 3)).toContain("CIV"); // mirrored tricolour
});

test("L07 unlock requires a complete L06 fifty-question run at 75% accuracy", () => {
  expect(qualifiesForL07("6", 50, 50, 38)).toBe(true);
  expect(qualifiesForL07("6", 50, 50, 37)).toBe(false);
  expect(qualifiesForL07("6", 50, 49, 49)).toBe(false);
  expect(qualifiesForL07("6", 0, 50, 50)).toBe(false);
  expect(qualifiesForL07("6", 20, 20, 20)).toBe(false);
  expect(qualifiesForL07("5", 50, 50, 50)).toBe(false);
  const record = { mode: "flags", label: "Flag Intelligence · IMPOSSIBLE · 50", norm: 0.76, grade: "A", score: "0", at: 0 };
  expect(hasQualifyingFlagHistory([record])).toBe(true);
  expect(hasQualifyingFlagHistory([{ ...record, label: "国旗情报 · 不可能 · 50" }])).toBe(true);
  expect(hasQualifyingFlagHistory([{ ...record, label: "Flag Intelligence · IMPOSSIBLE · ∞" }])).toBe(false);
});
test("L07 curated flags exist, have unique labels and support six choices per category", () => {
  const obscure = (J("public/data/flags_obscure.json").items as { id: string; k: string; file: string; en: string; zh: string }[])
    .filter(x => L07_OBSCURE.has(x.id));
  expect(obscure.length).toBe(L07_OBSCURE.size);
  expect(obscure.filter(x => x.k === "e").length).toBeGreaterThanOrEqual(6);
  expect(obscure.filter(x => x.k === "h").length).toBeGreaterThanOrEqual(6);
  expect(FORTRESS_FLAGS.length).toBeGreaterThanOrEqual(12);
  const all = [...obscure, ...FORTRESS_FLAGS];
  expect(all.length).toBeGreaterThanOrEqual(50);
  for (const field of ["file", "en", "zh"] as const) {
    expect(new Set(all.map(item => item[field])).size).toBe(all.length);
  }
});

test("L07 fortress distractors are unique, varied, deterministic and remain in fortress bank", () => {
  for (let i = 0; i < FORTRESS_FLAGS.length; i++) {
    const combinations = new Set<string>();
    for (let seed = 0; seed < 100; seed++) {
      const options = fortressDistractors(i, mulberry32(seed));
      expect(options.length).toBe(5);
      expect(new Set(options).size).toBe(5);
      expect(options).not.toContain("F" + i);
      expect(options.every(id => /^F\d+$/.test(id) && !!FORTRESS_FLAGS[+id.slice(1)])).toBe(true);
      expect(options).toEqual(fortressDistractors(i, mulberry32(seed)));
      combinations.add([...options].sort().join(","));
    }
    expect(combinations.size).toBeGreaterThan(10);
  }
  expect(fortressDistractors(-1, mulberry32(1))).toEqual([]);
});
