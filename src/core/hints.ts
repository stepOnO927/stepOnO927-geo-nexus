// Hints for the HELP button in Global Domination. Pure functions (unit-tested):
// no hint may contain the answer itself.
import type { Country, Cont } from "./data";

export interface Hint { k: string; zh: string; en: string }

const CONT_ZH: Record<Cont, [string, string]> = { AS: ["亚洲", "Asia"], EU: ["欧洲", "Europe"], AF: ["非洲", "Africa"], NA: ["北美洲", "North America"], SA: ["南美洲", "South America"], OC: ["大洋洲", "Oceania"] };
const SUB_ZH: Record<string, string> = {
  "Australia and New Zealand": "澳新地区", Caribbean: "加勒比", "Central America": "中美洲", "Central Asia": "中亚", "Central Europe": "中欧",
  "Eastern Africa": "东非", "Eastern Asia": "东亚", "Eastern Europe": "东欧", Melanesia: "美拉尼西亚", Micronesia: "密克罗尼西亚",
  "Middle Africa": "中非", "North America": "北美", "Northern Africa": "北非", "Northern Europe": "北欧", Polynesia: "波利尼西亚",
  "South America": "南美", "South-Eastern Asia": "东南亚", "Southeast Europe": "东南欧", "Southern Africa": "南部非洲", "Southern Asia": "南亚",
  "Southern Europe": "南欧", "Western Africa": "西非", "Western Asia": "西亚", "Western Europe": "西欧",
};

const fmtPop = (p: number): [string, string] =>
  p >= 1e8 ? [`约 ${(p / 1e8).toFixed(1)} 亿`, `≈ ${(p / 1e6).toFixed(0)} million`]
  : p >= 1e4 ? [`约 ${Math.round(p / 1e4).toLocaleString()} 万`, p >= 1e6 ? `≈ ${(p / 1e6).toFixed(1)} million` : `≈ ${Math.round(p / 1e3)} thousand`]
  : [`约 ${p.toLocaleString()}`, `≈ ${p.toLocaleString()}`];
const fmtArea = (a: number): [string, string] =>
  a >= 1e4 ? [`约 ${Math.round(a / 1e4).toLocaleString()} 万 km²`, `≈ ${Math.round(a / 1e3).toLocaleString()},000 km²`] : [`约 ${Math.round(a).toLocaleString()} km²`, `≈ ${Math.round(a).toLocaleString()} km²`];

/** Hide any occurrence of the answer inside a hint string (e.g. "Kuwait City" for Kuwait). */
function mask(s: string, words: string[]) {
  let out = s;
  for (const w of words) if (w && w.length > 1) out = out.split(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")).join("▢".repeat(Math.min(4, w.length)));
  return out;
}

/**
 * Hints for one target. `capitalMode`: the player must type the capital, so the hints describe
 * the capital (country name allowed, capital name hidden). Otherwise the country name is hidden.
 */
export function helpHints(c: Country, all: Country[], capitalMode: boolean): Hint[] {
  const by = Object.fromEntries(all.map(x => [x.id, x]));
  const cap = c.capitals[0];
  const answer = capitalMode ? [cap.en, cap.zh, ...cap.alt] : [c.en, c.zh, ...c.enAlt, ...c.zhAlt];
  const ansEn = capitalMode ? cap.en : c.en, ansZh = capitalMode ? cap.zh : c.zh;
  const h: Hint[] = [];
  h.push({ k: "region", zh: `位于${CONT_ZH[c.cont][0]} · ${SUB_ZH[c.sub] || c.sub}`, en: `${CONT_ZH[c.cont][1]} · ${c.sub}` });
  const letters = ansEn.replace(/[^A-Za-z]/g, "").length;
  h.push({ k: "letters", zh: `中文名 ${[...ansZh].length} 个字 · 英文首字母 ${ansEn[0].toUpperCase()}`, en: `Starts with “${ansEn[0].toUpperCase()}” · ${letters} letters` });
  if (capitalMode) {
    h.push({ k: "country", zh: `它是 ${c.zh} 的首都`, en: `Capital of ${c.en}` });
  } else {
    h.push({ k: "capital", zh: mask(`首都：${cap.zh}`, answer), en: mask(`Capital: ${cap.en}`, answer) });
    const nb = c.borders.map(b => by[b]).filter(Boolean).slice(0, 5);
    h.push(nb.length
      ? { k: "borders", zh: `与 ${nb.map(x => x.zh).join("、")}${c.borders.length > 5 ? " 等" : ""} 接壤`, en: `Borders ${nb.map(x => x.en).join(", ")}${c.borders.length > 5 ? "…" : ""}` }
      : { k: "borders", zh: "没有陆地邻国（岛国或飞地）", en: "No land neighbours" });
    h.push({ k: "landlocked", zh: c.landlocked ? "内陆国，不临海" : "临海", en: c.landlocked ? "Landlocked" : "Has a coastline" });
  }
  const [pz, pe] = fmtPop(c.pop), [az, ae] = fmtArea(c.area);
  h.push({ k: "size", zh: `人口 ${pz} · 面积 ${az}`, en: `Population ${pe} · area ${ae}` });
  return h.map(x => ({ ...x, zh: mask(x.zh, answer), en: mask(x.en, answer) }));
}
