// CLASSIC II §11–16: unlimited commercial assets.
// Assets live in their own library (not in equipment slots). Every copy counts: raw stats are
// count × per-unit value, summed exactly with BigInt — no cap, no diminishing returns, no
// "N-th building stops working". Only the *conversion* of probability-type raw values into a
// combat chance is non-linear (and bounded), so huge numbers can never mean permanent
// invulnerability, endless counters or permanent stuns.
import { big, toNum } from "../core/bignum";

export type AssetStat = "treasury" | "gdp" | "mats" | "gold" | "hp" | "def" | "atkQ" | "heal" | "regen" | "spd" | "critDmg" | "dodge" | "counter" | "skill" | "shield";
export type AssetCat = "conv" | "market" | "plaza" | "food" | "home" | "special";
export interface AssetDef {
  id: string; cat: AssetCat; icon: string; rarity: "N" | "R" | "SR" | "SSR" | "UR" | "LR";
  real: [string, string];   // real brand (unofficial reference only)
  orig: [string, string];   // original replacement name (default display)
  per: Partial<Record<AssetStat, number>>; price: number; // price in treasury per unit
}
export const ASSETS: AssetDef[] = [
  { id: "seven", cat: "conv", icon: "🏪", rarity: "N", real: ["7-Eleven", "7-Eleven"], orig: ["七点十一便利店", "Seven-Till-Eleven"], per: { treasury: 10 }, price: 2400 },
  { id: "lawson", cat: "conv", icon: "🥛", rarity: "N", real: ["罗森", "Lawson"], orig: ["蓝牛奶便利店", "Blue Milk Mart"], per: { hp: 20 }, price: 2600 },
  { id: "family", cat: "conv", icon: "🍙", rarity: "N", real: ["全家", "FamilyMart"], orig: ["全员到齐便利店", "Everyone-Home Mart"], per: { heal: 15 }, price: 2600 },
  { id: "corner", cat: "conv", icon: "🧃", rarity: "N", real: ["街角便利店", "Corner store"], orig: ["街角便利店", "Corner store"], per: { mats: 1 }, price: 3000 },
  { id: "walmart", cat: "market", icon: "🛒", rarity: "R", real: ["沃尔玛", "Walmart"], orig: ["天天低价超市", "Everyday-Low Market"], per: { gdp: 4 }, price: 9000 },
  { id: "costco", cat: "market", icon: "📦", rarity: "R", real: ["Costco", "Costco"], orig: ["大包装仓储店", "Bulk Box Warehouse"], per: { mats: 3 }, price: 9500 },
  { id: "sams", cat: "market", icon: "🧺", rarity: "R", real: ["山姆会员店", "Sam's Club"], orig: ["会员卡仓储店", "Member Card Club"], per: { gold: 1 }, price: 60000 },
  { id: "hema", cat: "market", icon: "🦛", rarity: "R", real: ["盒马鲜生", "Freshippo"], orig: ["河马鲜生", "Hippo Fresh"], per: { spd: 6 }, price: 8000 },
  { id: "wanda", cat: "plaza", icon: "🏬", rarity: "SR", real: ["万达广场", "Wanda Plaza"], orig: ["万物广场", "Everything Plaza"], per: { atkQ: 12 }, price: 30000 },
  { id: "mixc", cat: "plaza", icon: "🏢", rarity: "SR", real: ["万象城", "MixC"], orig: ["万花筒城", "Kaleido City"], per: { counter: 8 }, price: 26000 },
  { id: "taikoo", cat: "plaza", icon: "🏘️", rarity: "SR", real: ["太古里", "Taikoo Li"], orig: ["古巷里", "Old Lane Li"], per: { dodge: 8 }, price: 26000 },
  { id: "hanglung", cat: "plaza", icon: "🏙️", rarity: "SR", real: ["恒隆广场", "Hang Lung Plaza"], orig: ["恒久广场", "Evermore Plaza"], per: { skill: 6 }, price: 28000 },
  { id: "intime", cat: "plaza", icon: "🛍️", rarity: "SR", real: ["银泰百货", "Intime"], orig: ["银色时光百货", "Silver Time Dept."], per: { shield: 10 }, price: 24000 },
  { id: "outlets", cat: "plaza", icon: "🏷️", rarity: "SR", real: ["奥特莱斯", "Outlets"], orig: ["折扣小镇", "Discount Village"], per: { treasury: 40 }, price: 11000 },
  { id: "mcd", cat: "food", icon: "🍟", rarity: "N", real: ["麦当劳", "McDonald's"], orig: ["金拱门汉堡", "Golden Arch Burgers"], per: { regen: 15 }, price: 3200 },
  { id: "kfc", cat: "food", icon: "🍗", rarity: "N", real: ["肯德基", "KFC"], orig: ["上校炸鸡", "Colonel's Fried Chicken"], per: { critDmg: 10 }, price: 3200 },
  { id: "starbucks", cat: "food", icon: "☕", rarity: "N", real: ["星巴克", "Starbucks"], orig: ["海妖咖啡", "Siren Coffee"], per: { spd: 4 }, price: 3000 },
  { id: "ikea", cat: "home", icon: "🛋️", rarity: "R", real: ["宜家", "IKEA"], orig: ["自己拼家居", "Assemble-It Home"], per: { def: 3 }, price: 12000 },
  { id: "dubaimall", cat: "special", icon: "🕌", rarity: "SSR", real: ["迪拜购物中心", "The Dubai Mall"], orig: ["沙漠巨型商城", "Desert Mega Mall"], per: { atkQ: 40, hp: 200, def: 10, treasury: 200 }, price: 400000 },
  { id: "dutyfree", cat: "special", icon: "✈️", rarity: "SR", real: ["机场免税店", "Airport duty-free"], orig: ["机场免税店", "Airport duty-free"], per: { treasury: 60, gold: 1 }, price: 90000 },
  { id: "expo", cat: "special", icon: "🎪", rarity: "SR", real: ["国际会展中心", "Expo centre"], orig: ["国际会展中心", "Expo centre"], per: { gdp: 30 }, price: 70000 },
  { id: "street", cat: "special", icon: "🚶", rarity: "SR", real: ["购物街", "Shopping street"], orig: ["购物街", "Shopping street"], per: { dodge: 20, spd: 15 }, price: 60000 },
  { id: "bunker", cat: "special", icon: "🪖", rarity: "SR", real: ["混凝土地堡", "Concrete bunker"], orig: ["混凝土地堡", "Concrete bunker"], per: { def: 8, shield: 6 }, price: 15000 },
  { id: "future", cat: "special", icon: "🛸", rarity: "UR", real: ["未来商业综合体", "Future complex"], orig: ["未来商业综合体", "Future complex"], per: { skill: 30, shield: 30, atkQ: 30 }, price: 300000 },
];
export const ASSET = Object.fromEntries(ASSETS.map(a => [a.id, a])) as Record<string, AssetDef>;
export const STAT_NAME: Record<AssetStat, [string, string]> = {
  treasury: ["国库收入/秒", "Treasury/s"], gdp: ["GDP 增长/秒", "GDP growth/s"], mats: ["物资/分钟", "Materials/min"], gold: ["黄金/小时", "Gold/h"], hp: ["生命值", "HP"], def: ["防御力", "Defence"],
  atkQ: ["攻击质量", "Attack quality"], heal: ["治疗值", "Healing"], regen: ["生命恢复值", "Regeneration"], spd: ["攻击速度值", "Attack-speed value"], critDmg: ["暴击伤害值", "Crit-damage value"],
  dodge: ["闪避值", "Dodge value"], counter: ["反击值", "Counter value"], skill: ["技能强度", "Skill power"], shield: ["护盾值", "Shield value"],
};
export const CAT_NAME: Record<AssetCat, [string, string]> = { conv: ["便利店", "Convenience"], market: ["大型超市", "Hypermarkets"], plaza: ["商业广场", "Plazas"], food: ["餐饮", "Food & drink"], home: ["家居", "Home"], special: ["特殊商业", "Special"] };

// ---------------- groups / milestones ----------------
export const MILESTONES: { n: bigint; name: [string, string] }[] = [
  { n: 10n, name: ["地区连锁", "Regional chain"] }, { n: 50n, name: ["全国连锁", "National chain"] }, { n: 100n, name: ["大型商业集团", "Major group"] },
  { n: 500n, name: ["跨国商业集团", "Multinational"] }, { n: 1000n, name: ["全球商业集团", "Global group"] }, { n: 10000n, name: ["超级商业帝国", "Super empire"] },
  { n: 100000n, name: ["地表商业奇迹", "Wonder of the World"] }, { n: 1000000n, name: ["商业宇宙", "Commercial universe"] },
];
export function groupLevel(count: bigint): number { let k = -1; MILESTONES.forEach((m, i) => { if (count >= m.n) k = i; }); return k; }
/** Milestone unlocks that change battles (triggered by the real count). */
export const UNLOCKS: { asset: string; n: bigint; key: string; name: [string, string]; desc: [string, string] }[] = [
  { asset: "seven", n: 100n, key: "supplyTruck", name: ["便利店补给车", "Convenience supply truck"], desc: ["每 20 秒全队回复 5% 生命。", "Team heals 5% every 20 s."] },
  { asset: "wanda", n: 1000n, key: "plazaArray", name: ["商业建筑防御阵列", "Plaza defence array"], desc: ["每 25 秒召唤 2 座防御摩天楼（8 秒）。", "Two guard towers every 25 s (8 s)."] },
  { asset: "starbucks", n: 10000n, key: "coffeeBurst", name: ["咖啡能量爆发", "Coffee burst"], desc: ["每 30 秒全队攻速 +30%（5 秒）。", "Team +30% speed for 5 s every 30 s."] },
  { asset: "ikea", n: 1000n, key: "flatpackFort", name: ["平板包装堡垒", "Flat-pack fort"], desc: ["每 30 秒全队获得 10% 护盾。", "Team 10% shield every 30 s."] },
  { asset: "dubaimall", n: 100n, key: "megaMall", name: ["沙漠巨型商城", "Desert mega mall"], desc: ["每 30 秒全体敌人 150% 伤害。", "150% to all enemies every 30 s."] },
];
export const unlockFx: Record<string, { icd: number; fx: any[] }> = {
  supplyTruck: { icd: 20, fx: [{ k: "teamHeal", pct: 0.05 }] },
  plazaArray: { icd: 25, fx: [{ k: "summonUnit", unit: "tower", n: 2, dur: 8 }] },
  coffeeBurst: { icd: 30, fx: [{ k: "teamBuff", stat: "spdPct", add: 0.3, dur: 5 }] },
  flatpackFort: { icd: 30, fx: [{ k: "teamShield", pct: 0.1, dur: 6 }] },
  megaMall: { icd: 30, fx: [{ k: "dmg", mult: 1.5, aoe: true }] },
};

// ---------------- library ops ----------------
export interface AssetSave { assets?: Record<string, string>; assetBrand?: "orig" | "real"; assetSeen?: Record<string, number> }
export const countOf = (s: AssetSave, id: string): bigint => big(s.assets?.[id]);
export function addAsset(s: AssetSave, id: string, n: bigint | number) {
  if (!ASSET[id]) return; const add = big(n); if (add <= 0n) return;
  s.assets ||= {}; s.assets[id] = (countOf(s, id) + add).toString(); RAW_CACHE.key = "";
}
/** Largest purchasable amount for the current treasury (no per-unit loop). */
export function maxAffordable(treasury: number, id: string): bigint { const p = ASSET[id]?.price || Infinity; return treasury > 0 ? big(Math.floor(treasury / p)) : 0n; }
export function buyAsset(s: AssetSave & { res: { treasury: number } }, id: string, n: bigint): boolean {
  const a = ASSET[id]; if (!a || n <= 0n) return false;
  const cost = toNum(n) * a.price; if (!(cost <= s.res.treasury)) return false;
  s.res.treasury -= cost; addAsset(s, id, n); return true;
}

// ---------------- stat aggregation ----------------
const RAW_CACHE: { key: string; raw: Record<AssetStat, bigint> } = { key: "", raw: {} as any };
/** Exact raw totals: Σ count × per-unit value (BigInt). O(number of asset types). */
export function rawTotals(s: AssetSave): Record<AssetStat, bigint> {
  const key = JSON.stringify(s.assets || {});
  if (RAW_CACHE.key === key) return RAW_CACHE.raw;
  const raw = Object.fromEntries(Object.keys(STAT_NAME).map(k => [k, 0n])) as Record<AssetStat, bigint>;
  for (const [id, c] of Object.entries(s.assets || {})) {
    const a = ASSET[id]; if (!a) continue; const n = big(c);
    for (const [k, v] of Object.entries(a.per)) raw[k as AssetStat] += n * BigInt(v as number);
  }
  RAW_CACHE.key = key; RAW_CACHE.raw = raw; return raw;
}
/** Bounded saturating conversion for chance-type values: cap · v / (v + half). Never reaches cap. */
export const sat = (v: number, cap: number, half: number) => (v > 0 ? cap * (1 - half / (Math.min(v, 1e300) + half)) : 0);
export const CONV = { dodge: { cap: 0.25, half: 20000 }, counter: { cap: 0.25, half: 20000 }, spd: { cap: 0.6, half: 30000 }, heal: { cap: 0.12, half: 30000 }, skill: { cap: 0.2, half: 30000 }, shield: { cap: 0.12, half: 30000 } };
/** Combat bonus for every squad member: flat base additions + bounded chance conversions. */
export function combatBonus(s: AssetSave) {
  const r = rawTotals(s); const n = (k: AssetStat) => toNum(r[k]);
  return {
    hp: n("hp"), def: n("def") * 0.05, atkQ: n("atkQ"),
    mods: {
      dodge: sat(n("dodge"), CONV.dodge.cap, CONV.dodge.half), counter: sat(n("counter"), CONV.counter.cap, CONV.counter.half),
      spdPct: sat(n("spd"), CONV.spd.cap, CONV.spd.half), lifesteal: sat(n("heal") + n("regen"), CONV.heal.cap, CONV.heal.half),
      cdr: sat(n("skill"), CONV.skill.cap, CONV.skill.half), dr: sat(n("shield"), CONV.shield.cap, CONV.shield.half),
      critDmg: 0.5 * Math.log10(1 + n("critDmg") / 1000), // unbounded but slow — damage, not invulnerability
    } as Record<string, number>,
  };
}
/** Economy per second from assets (Numbers saturate instead of overflowing). */
export function assetRates(s: AssetSave) {
  const r = rawTotals(s);
  return { treasury: toNum(r.treasury), gdp: toNum(r.gdp), mats: toNum(r.mats) / 60, gold: toNum(r.gold) / 3600 };
}
export function activeUnlocks(s: AssetSave) { return UNLOCKS.filter(u => countOf(s, u.asset) >= u.n); }
export const assetName = (s: AssetSave, a: AssetDef, lang: "zh" | "en") => (s.assetBrand === "real" ? a.real : a.orig)[lang === "zh" ? 0 : 1];
/** Validate / migrate the asset part of a save (strings of digits only). */
export function cleanAssets(s: AssetSave) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.assets || {})) if (ASSET[k]) { const b = big(v as any); if (b > 0n) out[k] = b.toString(); }
  s.assets = out; s.assetSeen ||= {}; if (s.assetBrand !== "real") s.assetBrand = "orig";
}
