// UPDATE: 18 capital cities (special-city pool + Ghost Talisman) and one 绝版 (out-of-print)
// character, the Soviet Union (1922–1991), obtainable ONLY by drawing it on a Ghost Talisman.
// Only effect vocabulary that war.ts executes; passive bonuses are plain stat mods.
import type { HeroDef, Mods } from "./content";

type Tx = [string, string];
const C = (id: string, rarity: "SSR" | "UR" | "LR", title: Tx, role: Tx, build: string, color: string, glyph: string, hp: number, def: number, extra: Mods, grade: string,
  passive: { name: Tx; desc: Tx; mods?: Mods }, active: { name: Tx; desc: Tx; cd: number; fx: any[] }, ult: { name: Tx; desc: Tx; fx: any[] }, anim: string) => {
  const [a, h, d, s] = grade.split(" ");
  return { id, rarity, title, role, build, emblem: "original", color, glyph, hp, def, extra, grade: { atk: a, hp: h, def: d, spd: s }, passive, active, ult, anim, capital: true };
};

export const CITY_Y: any[] = [
  C("C_WAS", "UR", ["国会山之城", "City of Capitol Hill"], ["立法护盾与全队增益", "Legislative shields & team buffs"], "support", "#2b4a9b", "DC", 165, 9, {}, "B S A B",
    { name: ["三权分立", "Separation of Powers"], desc: ["伤害减免 +6%，攻击 +6%。", "+6% DR, +6% attack."], mods: { dr: 0.06, atkPct: 0.06 } },
    { name: ["否决权", "Veto"], desc: ["全队 18% 护盾并清除负面。", "Team 18% shield and cleanse."], cd: 14, fx: [{ k: "teamShield", pct: 0.18, dur: 8 }, { k: "cleanse" }] },
    { name: ["国情咨文", "State of the Union"], desc: ["全队攻击 +25%、攻速 +15% 8 秒。", "Team +25% attack and +15% speed for 8 s."], fx: [{ k: "teamBuff", stat: "atkPct", add: 0.25, dur: 8 }, { k: "teamBuff", stat: "spdPct", add: 0.15, dur: 8 }] }, "sway"),
  C("C_MOW", "UR", ["红场之城", "City of Red Square"], ["冰雪防御与反击", "Winter defence & counters"], "tank", "#c8102e", "МСК", 185, 11, { stunRes: 0.15 }, "B SS S C",
    { name: ["环城公路", "Ring Roads"], desc: ["控制抗性 +15%，反击 +8%。", "+15% stun resist, +8% counter."], mods: { counter: 0.08 } },
    { name: ["地铁宫殿", "Metro Palaces"], desc: ["6 秒必定反击并获得 20% 护盾。", "Counter everything for 6 s with a 20% shield."], cd: 14, fx: [{ k: "guardCounter", dur: 6 }, { k: "shield", pct: 0.2, dur: 6 }] },
    { name: ["冬将军", "General Winter"], desc: ["全体敌人冻伤 8 秒并 50% 概率眩晕 1.5 秒。", "Frostbite all enemies 8 s, 50% stun 1.5 s."], fx: [{ k: "dot", pct: 0.7, dur: 8 }, { k: "dmg", mult: 1.2, aoe: true, stunChance: 0.5, stunDur: 1.5 }] }, "stomp"),
  C("C_AMS", "SSR", ["运河之城", "City of Canals"], ["贸易与机动", "Trade & mobility"], "economy", "#e8572a", "AMS", 145, 7, {}, "B B C A",
    { name: ["东印度公司", "VOC"], desc: ["攻速 +8%。", "+8% speed."], mods: { spdPct: 0.08 } },
    { name: ["自行车大军", "Bike Swarm"], desc: ["召唤 3 辆自行车（5 秒）。", "Summon 3 bicycles (5 s)."], cd: 12, fx: [{ k: "summonUnit", unit: "car", n: 3, dur: 5 }] },
    { name: ["郁金香泡沫", "Tulip Mania"], desc: ["10 秒击杀资金 ×2.5，全体敌人 130% 伤害。", "Loot ×2.5 for 10 s; 130% to all enemies."], fx: [{ k: "loot", treasuryMult: 2.5 }, { k: "dmg", mult: 1.3, aoe: true }] }, "hop"),
  C("C_BER", "UR", ["勃兰登堡之城", "City of the Brandenburg Gate"], ["工程与稳定输出", "Engineering & steady damage"], "summoner", "#202020", "BER", 160, 9, { cdr: 0.08 }, "A A B B",
    { name: ["精密工程", "Precision Engineering"], desc: ["技能冷却 −8%，攻击 +6%。", "−8% cooldowns, +6% attack."], mods: { atkPct: 0.06 } },
    { name: ["柏林墙倒塌", "The Wall Comes Down"], desc: ["一记 380% 并破除敌人护盾（眩晕 1 秒）。", "A 380% hit that staggers (1 s stun)."], cd: 12, fx: [{ k: "dmg", mult: 3.8, stunChance: 1, stunDur: 1 }] },
    { name: ["电子乐之夜", "Techno Night"], desc: ["召唤 3 台机械助手（10 秒），全队攻速 +20%。", "Summon 3 robots (10 s); team +20% speed."], fx: [{ k: "summonUnit", unit: "robot", n: 3, dur: 10 }, { k: "teamBuff", stat: "spdPct", add: 0.2, dur: 8 }] }, "stomp"),
  C("C_VIE", "SSR", ["音乐之都", "City of Music"], ["治疗与节拍增益", "Healing & rhythm buffs"], "support", "#d4243b", "WIEN", 150, 7, {}, "B A C B",
    { name: ["咖啡馆文化", "Café Culture"], desc: ["吸血 +4%，攻速 +5%。", "+4% lifesteal, +5% speed."], mods: { lifesteal: 0.04, spdPct: 0.05 } },
    { name: ["华尔兹", "Waltz"], desc: ["全队回复 12%。", "Team heals 12%."], cd: 12, fx: [{ k: "teamHeal", pct: 0.12 }] },
    { name: ["新年音乐会", "New Year's Concert"], desc: ["全队回复 20%，攻击 +20% 8 秒。", "Team heals 20%; +20% attack for 8 s."], fx: [{ k: "teamHeal", pct: 0.2 }, { k: "teamBuff", stat: "atkPct", add: 0.2, dur: 8 }] }, "sway"),
  C("C_BRU", "SSR", ["欧洲首都", "Capital of Europe"], ["谈判护盾", "Negotiation shields"], "tank", "#1d3c8f", "BXL", 170, 9, {}, "C A A C",
    { name: ["欧盟总部", "EU Headquarters"], desc: ["伤害减免 +8%。", "+8% DR."], mods: { dr: 0.08 } },
    { name: ["通宵谈判", "All-Night Summit"], desc: ["全队 20% 护盾。", "Team 20% shield."], cd: 14, fx: [{ k: "teamShield", pct: 0.2, dur: 8 }] },
    { name: ["撒尿小童", "Manneken Pis"], desc: ["全体敌人 2×110% 伤害，自身嘲讽 4 秒。", "2×110% to all enemies; taunt 4 s."], fx: [{ k: "dmg", mult: 1.1, hits: 2, aoe: true }, { k: "guardCounter", dur: 4 }] }, "wiggle"),
  C("C_PRG", "SSR", ["百塔之城", "City of a Hundred Spires"], ["暴击与连击", "Crits & combos"], "crit", "#7a3fb0", "PRG", 145, 7, { crit: 0.1 }, "A B C B",
    { name: ["天文钟", "Astronomical Clock"], desc: ["暴击 +10%，连击 +6%。", "+10% crit, +6% combo."], mods: { combo: 0.06 } },
    { name: ["查理大桥", "Charles Bridge"], desc: ["6 次 90% 伤害。", "Six 90% hits."], cd: 11, fx: [{ k: "dmg", mult: 0.9, hits: 6 }] },
    { name: ["百塔齐鸣", "Hundred Bells"], desc: ["8 秒暴击 +35%，3 道 280% 光束。", "+35% crit 8 s; three 280% beams."], fx: [{ k: "buff", stat: "crit", add: 0.35, dur: 8 }, { k: "volley", n: 3, mult: 2.8 }] }, "spin"),
  C("C_BUE", "SSR", ["南美巴黎", "Paris of South America"], ["探戈闪避", "Tango dodges"], "dodge", "#6cace4", "BA", 145, 7, { dodge: 0.1 }, "B B C A",
    { name: ["探戈", "Tango"], desc: ["闪避 +10%。", "+10% dodge."], mods: { dodge: 0 } },
    { name: ["七九大道", "Avenida 9 de Julio"], desc: ["7 秒闪避 +20%，攻击 +15%。", "+20% dodge and +15% attack for 7 s."], cd: 13, fx: [{ k: "buff", stat: "dodge", add: 0.2, dur: 7 }, { k: "buff", stat: "atkPct", add: 0.15, dur: 7 }] },
    { name: ["博卡青年", "La Bombonera"], desc: ["5 次 160% 射门。", "Five 160% shots."], fx: [{ k: "dmg", mult: 1.6, hits: 5 }] }, "kick"),
  C("C_MEX", "SSR", ["湖上之城", "City on the Lake"], ["持续伤害与召唤", "DoT & summons"], "summoner", "#006847", "CDMX", 150, 7, {}, "B B C B",
    { name: ["墨西哥卷饼", "Taco Fuel"], desc: ["攻击 +6%，吸血 +3%。", "+6% attack, +3% lifesteal."], mods: { atkPct: 0.06, lifesteal: 0.03 } },
    { name: ["辣椒酱", "Salsa Picante"], desc: ["全体敌人灼烧 6 秒。", "Burn all enemies for 6 s."], cd: 12, fx: [{ k: "dot", pct: 0.5, dur: 6 }] },
    { name: ["亡灵节", "Día de Muertos"], desc: ["召唤 3 名骑兵（6 秒），全体敌人 150% 伤害。", "Summon 3 cavalry (6 s); 150% to all enemies."], fx: [{ k: "summonUnit", unit: "cavalry", n: 3, dur: 6 }, { k: "dmg", mult: 1.5, aoe: true }] }, "sway"),
  C("C_CBR", "SSR", ["规划之城", "Planned City"], ["折中的防御", "Compromise defence"], "tank", "#00843d", "CBR", 165, 9, {}, "C A A C",
    { name: ["悉尼和墨尔本吵架", "Sydney vs Melbourne"], desc: ["伤害减免 +6%，生命 +8%。", "+6% DR, +8% HP."], mods: { dr: 0.06, hpPct: 0.08 } },
    { name: ["格里芬湖", "Lake Burley Griffin"], desc: ["自身 25% 护盾，嘲讽 4 秒。", "25% shield; taunt 4 s."], cd: 13, fx: [{ k: "shield", pct: 0.25, dur: 8 }, { k: "guardCounter", dur: 4 }] },
    { name: ["袋鼠议会", "Kangaroo Parliament"], desc: ["召唤 3 只袋鼠（8 秒），全队 15% 护盾。", "Summon 3 kangaroos (8 s); team 15% shield."], fx: [{ k: "summonUnit", unit: "kangaroo", n: 3, dur: 8 }, { k: "teamShield", pct: 0.15, dur: 8 }] }, "hop"),
  C("C_BOG", "SSR", ["高原之城", "City in the Clouds"], ["高原耐力", "Altitude stamina"], "sustain", "#fcd116", "BOG", 155, 8, { lifesteal: 0.05 }, "B A B C",
    { name: ["海拔 2640 米", "2,640 m Up"], desc: ["吸血 +5%，控制抗性 +10%。", "+5% lifesteal, +10% stun resist."], mods: { stunRes: 0.1 } },
    { name: ["黄金博物馆", "Gold Museum"], desc: ["自身回复 18%，击杀资金 ×1.8（8 秒）。", "Heal 18%; loot ×1.8 for 8 s."], cd: 13, fx: [{ k: "heal", pct: 0.18 }, { k: "loot", treasuryMult: 1.8 }] },
    { name: ["蒙塞拉特山", "Monserrate"], desc: ["全体敌人 180% 伤害。", "180% to all enemies."], fx: [{ k: "dmg", mult: 1.8, aoe: true }] }, "float"),
  C("C_DEL", "UR", ["千年都城", "City of Millennia"], ["人海与持续输出", "Crowds & sustained damage"], "summoner", "#ff9933", "DEL", 160, 8, {}, "A A B B",
    { name: ["老德里", "Old Delhi"], desc: ["攻击 +8%，连击 +6%。", "+8% attack, +6% combo."], mods: { atkPct: 0.08, combo: 0.06 } },
    { name: ["嘟嘟车车队", "Tuk-tuk Convoy"], desc: ["召唤 3 辆嘟嘟车（6 秒）。", "Summon 3 tuk-tuks (6 s)."], cd: 12, fx: [{ k: "summonUnit", unit: "car", n: 3, dur: 6 }] },
    { name: ["红堡", "Red Fort"], desc: ["全队 22% 护盾，全体敌人 3×100% 伤害。", "Team 22% shield; 3×100% to all enemies."], fx: [{ k: "teamShield", pct: 0.22, dur: 8 }, { k: "dmg", mult: 1, hits: 3, aoe: true }] }, "dash"),
  C("C_BKK", "SSR", ["天使之城", "City of Angels"], ["速度与连击", "Speed & combos"], "speed", "#a51931", "BKK", 140, 6, { spdPct: 0.12 }, "B C C S",
    { name: ["堵车与摩的", "Traffic & Moto-taxis"], desc: ["攻速 +12%。", "+12% speed."], mods: { spdPct: 0 } },
    { name: ["水上市场", "Floating Market"], desc: ["召唤 2 艘船（7 秒），回复 8%。", "Summon 2 boats (7 s); heal 8%."], cd: 12, fx: [{ k: "summonUnit", unit: "ship", n: 2, dur: 7 }, { k: "heal", pct: 0.08 }] },
    { name: ["泼水节", "Songkran"], desc: ["全体敌人 4×80% 伤害，全队清除负面。", "4×80% to all enemies; team cleanse."], fx: [{ k: "dmg", mult: 0.8, hits: 4, aoe: true }, { k: "cleanse" }] }, "dash"),
  C("C_MAD", "SSR", ["不夜之都", "City That Never Sleeps (Europe)"], ["夜生活与暴击", "Nightlife & crits"], "crit", "#c60b1e", "MAD", 145, 7, { crit: 0.08 }, "A B C B",
    { name: ["深夜晚餐", "Dinner at Midnight"], desc: ["暴击 +8%，暴击伤害 +10%。", "+8% crit, +10% crit damage."], mods: { critDmg: 0.1 } },
    { name: ["斗牛场", "Las Ventas"], desc: ["一记 340% 冲撞，50% 概率眩晕 1.5 秒。", "A 340% charge, 50% stun 1.5 s."], cd: 12, fx: [{ k: "dmg", mult: 3.4, stunChance: 0.5, stunDur: 1.5 }] },
    { name: ["国家德比", "El Clásico"], desc: ["6 次 140% 射门。", "Six 140% shots."], fx: [{ k: "dmg", mult: 1.4, hits: 6 }] }, "kick"),
  C("C_LON", "LR", ["雾都", "The Big Smoke"], ["金融护盾与全能", "Finance shields & all-rounder"], "support", "#012169", "LDN", 175, 10, { crit: 0.08 }, "A S A B",
    { name: ["伦敦金融城", "The City"], desc: ["攻击 +10%，伤害减免 +6%，暴击 +8%。", "+10% attack, +6% DR, +8% crit."], mods: { atkPct: 0.1, dr: 0.06 } },
    { name: ["双层巴士", "Double-Decker"], desc: ["召唤 2 辆双层巴士（8 秒），全队 15% 护盾。", "Summon 2 double-deckers (8 s); team 15% shield."], cd: 13, fx: [{ k: "summonUnit", unit: "car", n: 2, dur: 8 }, { k: "teamShield", pct: 0.15, dur: 8 }] },
    { name: ["大本钟敲响", "Big Ben Strikes"], desc: ["全体敌人 4×130% 伤害并 60% 概率眩晕 1.5 秒，全队攻击 +25% 8 秒。", "4×130% to all enemies, 60% stun 1.5 s; team +25% attack 8 s."], fx: [{ k: "dmg", mult: 1.3, hits: 4, aoe: true, stunChance: 0.6, stunDur: 1.5 }, { k: "teamBuff", stat: "atkPct", add: 0.25, dur: 8 }] }, "sway"),
  C("C_BUD", "SSR", ["多瑙河明珠", "Pearl of the Danube"], ["温泉治疗", "Spa healing"], "sustain", "#477050", "BUD", 155, 8, {}, "B A B C",
    { name: ["温泉浴场", "Thermal Baths"], desc: ["吸血 +3%。", "+3% lifesteal."], mods: { lifesteal: 0.03 } },
    { name: ["链子桥", "Chain Bridge"], desc: ["全队回复 10%，自身 15% 护盾。", "Team heals 10%; 15% shield."], cd: 13, fx: [{ k: "teamHeal", pct: 0.1 }, { k: "shield", pct: 0.15, dur: 6 }] },
    { name: ["布达与佩斯", "Buda + Pest"], desc: ["2 次 250% 伤害。", "Two 250% hits."], fx: [{ k: "dmg", mult: 2.5, hits: 2 }] }, "float"),
  C("C_JKT", "SSR", ["千岛之门", "Gateway of a Thousand Islands"], ["人潮召唤", "Crowd summons"], "summoner", "#ce1126", "JKT", 150, 7, {}, "B B C B",
    { name: ["印尼千岛", "Archipelago Hub"], desc: ["攻击 +6%。", "+6% attack."], mods: { atkPct: 0.06 } },
    { name: ["岛屿炮台", "Island Battery"], desc: ["召唤 2 座岛屿炮台（8 秒）。", "Summon 2 island turrets (8 s)."], cd: 13, fx: [{ k: "summonUnit", unit: "islet", n: 2, dur: 8 }] },
    { name: ["迁都努山塔拉", "Moving to Nusantara"], desc: ["全体敌人 3×110% 伤害，全队 15% 护盾。", "3×110% to all enemies; team 15% shield."], fx: [{ k: "dmg", mult: 1.1, hits: 3, aoe: true }, { k: "teamShield", pct: 0.15, dur: 8 }] }, "hop"),
  C("C_OSL", "SSR", ["峡湾之都", "Fjord Capital"], ["冰雪耐久", "Cold endurance"], "tank", "#ba0c2f", "OSL", 170, 9, { stunRes: 0.1 }, "C A A C",
    { name: ["诺贝尔和平奖", "Nobel Peace Prize"], desc: ["伤害减免 +6%，控制抗性 +10%。", "+6% DR, +10% stun resist."], mods: { dr: 0.06 } },
    { name: ["维京长船", "Longship"], desc: ["召唤 2 艘长船（8 秒）。", "Summon 2 longships (8 s)."], cd: 13, fx: [{ k: "summonUnit", unit: "ship", n: 2, dur: 8 }] },
    { name: ["极光", "Northern Lights"], desc: ["全队 20% 护盾，全体敌人冻伤 6 秒。", "Team 20% shield; frostbite all enemies 6 s."], fx: [{ k: "teamShield", pct: 0.2, dur: 8 }, { k: "dot", pct: 0.5, dur: 6 }] }, "stomp"),
];

export const CITY_NAME_Y: Record<string, [string, string]> = {
  C_WAS: ["华盛顿", "Washington, D.C."], C_MOW: ["莫斯科", "Moscow"], C_AMS: ["阿姆斯特丹", "Amsterdam"], C_BER: ["柏林", "Berlin"], C_VIE: ["维也纳", "Vienna"], C_BRU: ["布鲁塞尔", "Brussels"],
  C_PRG: ["布拉格", "Prague"], C_BUE: ["布宜诺斯艾利斯", "Buenos Aires"], C_MEX: ["墨西哥城", "Mexico City"], C_CBR: ["堪培拉", "Canberra"], C_BOG: ["波哥大", "Bogotá"], C_DEL: ["德里", "Delhi"],
  C_BKK: ["曼谷", "Bangkok"], C_MAD: ["马德里", "Madrid"], C_LON: ["伦敦", "London"], C_BUD: ["布达佩斯", "Budapest"], C_JKT: ["雅加达", "Jakarta"], C_OSL: ["奥斯陆", "Oslo"],
};

// ---------------- 绝版 / out-of-print ----------------
export interface LimitedDef { id: string; name: Tx; years: string; color: string; glyph: string; how: Tx; hero: HeroDef }
const B = (atk: number, hp: number, def: number, spd: number, extra: Mods = {}): Mods => ({ atk, hp, def, spd, crit: 0.05, critDmg: 1.5, acc: 1, ...extra });
export const LIMITED: LimitedDef[] = [
  { id: "X_USSR", name: ["苏联", "Soviet Union"], years: "1922–1991", color: "#cc0000", glyph: "☭",
    how: ["绝版角色：不在任何召唤池中，只能用鬼画符画出 1960 年的苏联疆域获得（按 LR 严格判定）。", "Out of print: in no summon pool; only obtainable by drawing the 1960 Soviet borders on a Ghost Talisman (strict LR check)."],
    hero: { id: "X_USSR", rarity: "LR", title: ["红色巨人", "The Red Giant"], build: "tank", base: B(17, 250, 12, 0.95, { stunRes: 0.2, dr: 0.06 }), grade: { atk: "A", hp: "SS", def: "S", spd: "C" },
      normal: { name: ["镰刀锤子", "Hammer & sickle"], mult: 1 },
      passive: { name: ["十五个加盟共和国", "Fifteen Republics"], desc: ["控制抗性 +20%，伤害减免 +6%；每 15 秒全队获得 12% 护盾。", "+20% stun resist, +6% DR; team 12% shield every 15 s."], mods: { stunRes: 0.2, dr: 0.06 }, triggers: [{ on: "attack", icd: 15, fx: [{ k: "teamShield", pct: 0.12, dur: 6 } as any] }] },
      active: { name: ["五年计划", "Five-Year Plan"], desc: ["召唤 2 列火车与 2 台机械助手（8 秒）。", "Summon 2 trains and 2 robots (8 s)."], cd: 14, fx: [{ k: "summonUnit", unit: "train", n: 2, dur: 8 } as any, { k: "summonUnit", unit: "robot", n: 2, dur: 8 } as any] },
      ult: { name: ["东方号升空", "Vostok Launch"], desc: ["全体敌人 4×140% 伤害并 60% 概率眩晕 2 秒，全队攻击 +25% 8 秒。", "4×140% to all enemies, 60% stun 2 s; team +25% attack for 8 s."], fx: [{ k: "dmg", mult: 1.4, hits: 4, aoe: true, stunChance: 0.6, stunDur: 2 }, { k: "teamBuff", stat: "atkPct", add: 0.25, dur: 8 } as any] },
      weak: ["转身很慢。", "Slow to turn around."], anim: "stomp" } },
];
