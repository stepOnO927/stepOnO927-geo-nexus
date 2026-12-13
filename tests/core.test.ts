import { test, expect } from "bun:test";
import { readFileSync } from "fs";
import { precisionScoreTenths, precisionScore, kmToTenths, speedScoreTenths, chainScore } from "../src/core/score";
import { distanceKm, prepare, nearestToTerritory, containsPoint } from "../src/core/geo";
import { countryIndex, parseAnswers, normalize, matchesCapital } from "../src/core/parse";
import { rate } from "../src/core/rating";

const meta = JSON.parse(readFileSync("public/data/countries.json", "utf8"));
const geo = (id: string) => prepare(JSON.parse(readFileSync(`public/data/geo/${id}.json`, "utf8")).g);

test("precision curve anchors from spec", () => {
  const s = (km: number) => precisionScoreTenths(km * 10) / 10;
  expect(s(0)).toBe(1000); expect(s(50)).toBe(950); expect(s(100)).toBe(900);
  expect(s(250)).toBe(750); expect(s(500)).toBe(500); expect(s(1000)).toBe(250);
  expect(s(2500)).toBe(100); expect(s(9000)).toBe(40); expect(s(20040)).toBe(20); expect(s(30000)).toBe(20);
  expect(precisionScoreTenths(123, true)).toBe(10000);
});
test("955 km and 956 km score differently (0.1 precision)", () => {
  expect(precisionScoreTenths(9550)).toBe(2725);
  expect(precisionScoreTenths(9560)).toBe(2720);
  expect(precisionScoreTenths(9990)).not.toBe(precisionScoreTenths(9980));
});
test("every whole km below 2500 is strictly better than the next", () => {
  for (let km = 0; km < 2500; km++) {
    expect(precisionScoreTenths(km * 10)).toBeGreaterThan(precisionScoreTenths((km + 1) * 10));
  }
});
test("monotone non-increasing at 0.1 km resolution", () => {
  let prev = Infinity;
  for (let t = 0; t <= 210000; t += 7) { const s = precisionScoreTenths(t); expect(s).toBeLessThanOrEqual(prev); expect(s).toBeGreaterThan(0); prev = s; }
});
test("distance rounding to 0.1 km", () => {
  expect(kmToTenths(955.04)).toBe(9550); expect(kmToTenths(955.05)).toBe(9551);
  expect(precisionScore(955.04).scoreTenths).toBe(2725);
});
test("great-circle distance sanity", () => {
  // Paris–London ≈ 343.5 km on the mean sphere
  const d = distanceKm([2.3522, 48.8566], [-0.1276, 51.5072]);
  expect(d).toBeGreaterThan(340); expect(d).toBeLessThan(347);
  expect(distanceKm([0, 0], [180, 0])).toBeCloseTo(Math.PI * 6371.0088, 3);
});
test("inside a country scores full", () => {
  const hun = geo("HUN");
  expect(containsPoint(hun, [19.04, 47.5])).toBe(true); // Budapest
  expect(nearestToTerritory(hun, [19.04, 47.5]).inside).toBe(true);
});
test("microstates & enclaves", () => {
  expect(containsPoint(geo("VAT"), [12.4534, 41.9029])).toBe(true);   // St Peter's
  expect(containsPoint(geo("ITA"), [12.4534, 41.9029])).toBe(false);  // Vatican is a hole in Italy
  expect(containsPoint(geo("SMR"), [12.4473, 43.9356])).toBe(true);
  expect(containsPoint(geo("ITA"), [12.4473, 43.9356])).toBe(false);
  expect(containsPoint(geo("LSO"), [27.48, -29.31])).toBe(true);      // Maseru
  expect(containsPoint(geo("ZAF"), [27.8, -29.6])).toBe(false);       // Lesotho is a hole in South Africa
  expect(containsPoint(geo("RUS"), [20.5, 54.7])).toBe(true);         // Kaliningrad exclave
  expect(containsPoint(geo("AZE"), [45.4, 39.2])).toBe(true);         // Nakhchivan
  expect(containsPoint(geo("AGO"), [12.2, -5.55])).toBe(true);        // Cabinda
  expect(containsPoint(geo("KAZ"), [63.3, 45.9])).toBe(true);         // Baikonur lease merged
  expect(containsPoint(geo("CHN"), [121.56, 25.04])).toBe(true);      // Taipei counts as China
  expect(containsPoint(geo("CHN"), [120.3, 22.6])).toBe(true);        // Kaohsiung
});
test("antimeridian countries", () => {
  expect(containsPoint(geo("FJI"), [179.0, -16.6])).toBe(true);       // Vanua Levu (E)
  expect(containsPoint(geo("RUS"), [-173.5, 66.0])).toBe(true);       // Chukotka west of 180
  expect(containsPoint(geo("KIR"), [-157.4, 1.87])).toBe(true);       // Kiritimati
  const far = nearestToTerritory(geo("FJI"), [-179.0, -17.0]);
  expect(far.km).toBeLessThan(200);                                   // measured across 180°, not around the globe
});
test("distance to border is measured to the nearest boundary point", () => {
  // Point in the Adriatic: nearest to Croatia coast, a few tens of km
  const r = nearestToTerritory(geo("HRV"), [15.0, 43.5]);
  expect(r.inside).toBe(false); expect(r.km).toBeGreaterThan(1); expect(r.km).toBeLessThan(60);
  // Vienna is ~ 50-60 km from the Hungarian border
  const v = nearestToTerritory(geo("HUN"), [16.3738, 48.2082]);
  expect(v.km).toBeGreaterThan(40); expect(v.km).toBeLessThan(70);
});
test("multi-answer parsing", () => {
  const idx = countryIndex(meta.countries);
  const p = (s: string) => parseAnswers(s, idx);
  expect(p("United States United Kingdom").ids).toEqual(["USA", "GBR"]);
  expect(p("france germany italy").ids).toEqual(["FRA", "DEU", "ITA"]);
  expect(p("中国、日本，韩国; 美国").ids).toEqual(["CHN", "JPN", "KOR", "USA"]);
  expect(p("中国日本韩国").ids).toEqual(["CHN", "JPN", "KOR"]);
  expect(p("South Sudan Sudan").ids).toEqual(["SSD", "SDN"]);
  expect(p("Guinea Bissau Guinea Equatorial Guinea Papua New Guinea").ids).toEqual(["GNB", "GIN", "GNQ", "PNG"]);
  expect(p("Niger Nigeria").ids).toEqual(["NER", "NGA"]);
  expect(p("Dominica Dominican Republic").ids).toEqual(["DMA", "DOM"]);
  expect(p("Bosnia and Herzegovina Trinidad and Tobago").ids).toEqual(["BIH", "TTO"]);
  expect(p("France Atlantis Spain").ids).toEqual(["FRA", "ESP"]);
  expect(p("France Atlantis Spain").unknown).toEqual(["atlantis"]);
  expect(p("Côte d'Ivoire, Cote d Ivoire, ivory coast").ids).toEqual(["CIV", "CIV", "CIV"]);
  expect(p("St Lucia, Saint Kitts and Nevis").ids).toEqual(["LCA", "KNA"]);
  expect(p("多米尼克 多米尼加").ids).toEqual(["DMA", "DOM"]);
  expect(p("刚果（金） 刚果（布）").ids).toEqual(["COD", "COG"]);
  expect(p("USA UK UAE DRC").ids).toEqual(["USA", "GBR", "ARE", "COD"]);
  expect(p("and can per").ids).toEqual([]);
});
test("all 195 primary names in one submission resolve to 195 distinct ids", () => {
  const idx = countryIndex(meta.countries);
  const en = meta.countries.map((c: any) => c.en).join(" ");
  const r = parseAnswers(en, idx);
  expect(new Set(r.ids).size).toBe(195); expect(r.unknown).toEqual([]);
  const zh = meta.countries.map((c: any) => c.zh).join("");
  const z = parseAnswers(zh, idx);
  expect(new Set(z.ids).size).toBe(195); expect(z.unknown).toEqual([]);
  const mixed = meta.countries.map((c: any, i: number) => (i % 2 ? c.en : c.zh)).join(" ");
  expect(new Set(parseAnswers(mixed, idx).ids).size).toBe(195);
});
test("capital rules", () => {
  const by: any = Object.fromEntries(meta.countries.map((c: any) => [c.id, c]));
  expect(matchesCapital(by.BOL, "La Paz")).toBe(true);
  expect(matchesCapital(by.BOL, "苏克雷")).toBe(true);
  expect(matchesCapital(by.ZAF, "Cape Town")).toBe(true);
  expect(matchesCapital(by.NLD, "海牙")).toBe(true);
  expect(matchesCapital(by.AUS, "Sydney")).toBe(false);
  expect(matchesCapital(by.USA, "washington dc")).toBe(true);
});
test("ratings and misc scores", () => {
  expect(rate(1).grade).toBe("S+"); expect(rate(0.95).grade).toBe("S"); expect(rate(0.949).grade).toBe("A");
  expect(rate(0.2).grade).toBe("F");
  expect(speedScoreTenths(true, 0)).toBe(10000); expect(speedScoreTenths(true, 10000)).toBe(5000);
  expect(speedScoreTenths(false, 0)).toBe(0);
  expect(chainScore(4, 4, 0, 10)).toBe(1000); expect(chainScore(5, 4, 1, 40)).toBe(780);
});
test("normalize", () => {
  expect(normalize("  The Gambia ")).toBe("gambia");
  expect(normalize("São Tomé and Príncipe")).toBe("sao tome and principe");
});

// ── Capital Strike ──
import { capitalScorePoints, capitalScore, capitalExplain, capitalDistanceLabel, CAPITAL_HIT_KM } from "../src/core/score";
import { helpHints } from "../src/core/hints";
test("capital world-map scoring anchors and integer points", () => {
  const pairs = [[0, 5000], [0.1, 5000], [1, 4997], [10, 4967], [50, 4835], [100, 4676], [250, 4228], [500, 3576], [1000, 2558], [2000, 1308], [5000, 175], [10000, 6], [20015, 0]];
  for (const [km, points] of pairs) expect(capitalScorePoints(km)).toBe(points);
  expect(capitalScorePoints(CAPITAL_HIT_KM)).toBe(5000);
  expect(capitalScorePoints(0.15)).toBe(4999);
  expect(capitalScore(0.15)).toEqual({ distKm: 0.15, score: 4999 });
  expect(capitalScorePoints(NaN)).toBe(0);
  expect(capitalScorePoints(-1)).toBe(0);
});
test("capital score is bounded and monotone (whole-point ties allowed)", () => {
  let prev = 5000;
  for (let t = 0; t <= 201000; t += 7) {
    const score = capitalScorePoints(t / 10);
    expect(Number.isInteger(score)).toBe(true);
    expect(score).toBeLessThanOrEqual(prev);
    expect(score).toBeGreaterThanOrEqual(0);
    prev = score;
  }
  expect(prev).toBe(0);
});
test("capital uses unrounded great-circle distance and explanations agree", () => {
  const exact = distanceKm([0, 0], [0, 0]);
  expect(capitalScore(exact).score).toBe(5000);
  const d = distanceKm([179.9, 0], [-179.9, 0]);
  expect(d).toBeLessThan(23);
  expect(capitalScore(d).score).toBe(Math.round(5000 * Math.exp(-10 * d / 14916.862)));
  expect(capitalExplain(955.5)).toContain(`≈ ${capitalScore(955.5).score}`);
  expect(capitalExplain(0.05)).toContain("5000");
  expect(capitalDistanceLabel(0.15)).toBe("150.00 m");
  expect(capitalDistanceLabel(10.04)).toBe("10.0 km");
});
test("capital coordinates exist for all 195 and sit near their country", () => {
  const caps = JSON.parse(readFileSync("public/data/capitals.json", "utf8"));
  expect(meta.countries.every((c: any) => Array.isArray(caps[c.id]))).toBe(true);
  // Beijing, Paris, Washington sanity
  expect(distanceKm(caps.CHN, [116.4, 39.9])).toBeLessThan(30);
  expect(distanceKm(caps.FRA, [2.35, 48.86])).toBeLessThan(15);
  expect(distanceKm(caps.USA, [-77.03, 38.9])).toBeLessThan(15);
  for (const c of ["DEU", "JPN", "BRA", "EGY", "AUS"]) {
    const g = geo(c); expect(nearestToTerritory(g, caps[c]).km).toBeLessThan(5);
  }
});
test("help hints never contain the answer name", () => {
  for (const c of meta.countries.slice(0, 60)) {
    const h = helpHints(c, meta.countries, false);
    expect(h.length).toBeGreaterThanOrEqual(3);
    for (const x of h) { expect(x.zh.includes(c.zh)).toBe(false); expect(x.en.toLowerCase().includes(c.en.toLowerCase())).toBe(false); }
  }
});

test("precision distance retains its nonzero floor", () => {
  for (const km of [2600, 5000, 12000, 19999, 20037, 108000]) {
    expect(precisionScore(km).scoreTenths).toBeGreaterThanOrEqual(200);
  }
  // closer is still better in the tail
  expect(precisionScore(3000).scoreTenths).toBeGreaterThan(precisionScore(8000).scoreTenths);
});
