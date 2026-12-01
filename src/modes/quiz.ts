// Shared question builders for flag / capital / duel quizzes.
import { META, BY_ID, type Country } from "../core/data";
import { shuffle, type Rng } from "../core/rng";

export const similarOf = (id: string) => (META?.similar || []).filter(g => g.includes(id)).flat().filter(x => x !== id);

/** Pick n distractor ids for `id`: look-alikes first (if wanted), then same tier+continent, then same continent, then anyone. */
export function distractors(id: string, n: number, rng: Rng, opts: { lookalike?: boolean; pool?: string[] } = {}): string[] {
  const all = META!.countries;
  const me = BY_ID[id];
  const out: string[] = [];
  const add = (ids: string[]) => { for (const x of shuffle(ids, rng)) { if (out.length >= n) break; if (x !== id && !out.includes(x) && BY_ID[x]) out.push(x); } };
  if (opts.lookalike) add(similarOf(id));
  if (opts.pool) add(opts.pool);
  add(all.filter(c => c.tier === me.tier && c.cont === me.cont).map(c => c.id));
  add(all.filter(c => c.cont === me.cont).map(c => c.id));
  add(all.map(c => c.id));
  return out;
}

export function brief(c: Country, lang: "zh" | "en") {
  const cap = c.capitals.map(x => (lang === "zh" ? x.zh : x.en)).join(" / ");
  const pop = lang === "zh" ? `${(c.pop / 1e4).toLocaleString("zh-CN", { maximumFractionDigits: 0 })} 万` : `${(c.pop / 1e6).toLocaleString("en", { maximumFractionDigits: 2 })} M`;
  return lang === "zh"
    ? `首都 ${cap} · 人口 ${pop}（${c.popYear}）· 面积 ${c.area.toLocaleString()} km²`
    : `Capital ${cap} · Pop. ${pop} (${c.popYear}) · Area ${c.area.toLocaleString()} km²`;
}

// Confusable-capital training: the real capital vs. the country's best-known large cities.
export const BIG_CITIES: Record<string, [string, string][]> = {
  AUS: [["Sydney", "悉尼"], ["Melbourne", "墨尔本"]], CAN: [["Toronto", "多伦多"], ["Montreal", "蒙特利尔"]],
  TUR: [["Istanbul", "伊斯坦布尔"], ["Izmir", "伊兹密尔"]], BRA: [["Rio de Janeiro", "里约热内卢"], ["São Paulo", "圣保罗"]],
  NGA: [["Lagos", "拉各斯"], ["Kano", "卡诺"]], CHE: [["Zurich", "苏黎世"], ["Geneva", "日内瓦"]],
  MAR: [["Casablanca", "卡萨布兰卡"], ["Marrakesh", "马拉喀什"]], KAZ: [["Almaty", "阿拉木图"], ["Shymkent", "奇姆肯特"]],
  MMR: [["Yangon", "仰光"], ["Mandalay", "曼德勒"]], NZL: [["Auckland", "奥克兰"], ["Christchurch", "基督城"]],
  PAK: [["Karachi", "卡拉奇"], ["Lahore", "拉合尔"]], VNM: [["Ho Chi Minh City", "胡志明市"], ["Da Nang", "岘港"]],
  USA: [["New York City", "纽约"], ["Los Angeles", "洛杉矶"]], IND: [["Mumbai", "孟买"], ["Kolkata", "加尔各答"]],
  CHN: [["Shanghai", "上海"], ["Guangzhou", "广州"]], TZA: [["Dar es Salaam", "达累斯萨拉姆"], ["Arusha", "阿鲁沙"]],
  CIV: [["Abidjan", "阿比让"], ["Bouaké", "布瓦凯"]], BOL: [["Santa Cruz de la Sierra", "圣克鲁斯"], ["Cochabamba", "科恰班巴"]],
  ECU: [["Guayaquil", "瓜亚基尔"], ["Cuenca", "昆卡"]], BLZ: [["Belize City", "伯利兹城"], ["San Ignacio", "圣伊格纳西奥"]],
  SAU: [["Jeddah", "吉达"], ["Mecca", "麦加"]], ARE: [["Dubai", "迪拜"], ["Sharjah", "沙迦"]],
  ISR: [["Haifa", "海法"], ["Eilat", "埃拉特"]], ITA: [["Milan", "米兰"], ["Naples", "那不勒斯"]],
  DEU: [["Munich", "慕尼黑"], ["Hamburg", "汉堡"]], ESP: [["Barcelona", "巴塞罗那"], ["Valencia", "瓦伦西亚"]],
  RUS: [["Saint Petersburg", "圣彼得堡"], ["Novosibirsk", "新西伯利亚"]], JPN: [["Osaka", "大阪"], ["Kyoto", "京都"]],
  KOR: [["Busan", "釜山"], ["Incheon", "仁川"]], EGY: [["Alexandria", "亚历山大"], ["Giza", "吉萨"]],
  ZAF: [["Johannesburg", "约翰内斯堡"], ["Durban", "德班"]], SYR: [["Aleppo", "阿勒颇"], ["Homs", "霍姆斯"]],
  CMR: [["Douala", "杜阿拉"], ["Garoua", "加鲁阿"]], BEN: [["Parakou", "帕拉库"], ["Abomey", "阿波美"]],
  LKA: [["Kandy", "康提"], ["Galle", "加勒"]], MLT: [["Birkirkara", "比尔基卡拉"], ["Sliema", "斯利马"]],
  MNE: [["Nikšić", "尼克希奇"], ["Budva", "布德瓦"]], GMB: [["Serekunda", "塞雷昆达"], ["Brikama", "布里卡马"]],
  PHL: [["Quezon City", "奎松城"], ["Cebu City", "宿务市"]], IDN: [["Surabaya", "泗水"], ["Bandung", "万隆"]],
  BGD: [["Chittagong", "吉大港"], ["Khulna", "库尔纳"]], COL: [["Medellín", "麦德林"], ["Cali", "卡利"]],
};
export const CONFUSABLE = Object.keys(BIG_CITIES);
