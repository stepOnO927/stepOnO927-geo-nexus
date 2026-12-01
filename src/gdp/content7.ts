// CLASSIC II §07 / §23: characters awarded by classic ranks. Malta and Albania are modern
// countries (real outlines); Yugoslavia, the German Empire and the British Empire are historical
// (outlines from historical-basemaps, years noted); the Penguin Kingdom and the Polar Bear
// Republic are fictional; the World Union and Earth are original game entities. Fictional and
// original entities have no invented GDP or population — they use fixed stats only.
import type { HeroDef, Mods } from "./content";

type Tx = [string, string];
const B = (atk: number, hp: number, def: number, spd: number, extra: Mods = {}): Mods => ({ atk, hp, def, spd, crit: 0.05, critDmg: 1.5, acc: 1, ...extra });
const g = (s: string) => { const [a, h, d, p] = s.split(" ") as any; return { atk: a, hp: h, def: d, spd: p }; };

export const RANK_HEROES: HeroDef[] = [
  { id: "MLT", rarity: "SR", title: ["地中海岛堡", "Mediterranean Island Fort"], build: "tank", base: B(11.5, 170, 9, 0.95), grade: g("B A A C"), normal: { name: ["骑士剑", "Knight's sword"], mult: 1 },
    passive: { name: ["瓦莱塔城墙", "Walls of Valletta"], desc: ["伤害减免 +6%；每 15 秒港口补给：全队回复 5%。", "+6% DR; harbour supplies every 15 s: team heals 5%."], mods: { dr: 0.06 }, triggers: [{ on: "attack", icd: 15, fx: [{ k: "teamHeal", pct: 0.05 } as any] }] },
    active: { name: ["大围攻", "The Great Siege"], desc: ["6 秒必定反击并获得 20% 护盾。", "Counter everything for 6 s with a 20% shield."], cd: 14, fx: [{ k: "guardCounter", dur: 6 }, { k: "shield", pct: 0.2, dur: 6 }] },
    ult: { name: ["港口补给舰队", "Supply Fleet"], desc: ["召唤 2 艘补给船（8 秒），全队 18% 护盾。", "Summon 2 supply ships (8 s); team 18% shield."], fx: [{ k: "summonUnit", unit: "ship", n: 2, dur: 8 } as any, { k: "teamShield", pct: 0.18, dur: 8 } as any] },
    weak: ["输出偏低。", "Low damage."], anim: "stomp" },
  { id: "ALB", rarity: "SR", title: ["山鹰之国", "Land of Eagles"], build: "counter", base: B(12, 165, 9, 1, { counter: 0.1 }), grade: g("B A A C"), normal: { name: ["山鹰俯冲", "Eagle dive"], mult: 1 },
    passive: { name: ["十七万座地堡", "170,000 Bunkers"], desc: ["反击 +10%，伤害减免 +5%。", "+10% counter, +5% DR."], mods: { counter: 0.1, dr: 0.05 } },
    active: { name: ["山地防线", "Mountain Line"], desc: ["7 秒必定反击，攻击 +15%。", "Counter everything and +15% attack for 7 s."], cd: 13, fx: [{ k: "guardCounter", dur: 7 }, { k: "buff", stat: "atkPct", add: 0.15, dur: 7 }] },
    ult: { name: ["双头鹰", "Double-Headed Eagle"], desc: ["2 次 260% 俯冲，60% 概率眩晕 1.5 秒。", "Two 260% dives, 60% stun 1.5 s."], fx: [{ k: "dmg", mult: 2.6, hits: 2, stunChance: 0.6, stunDur: 1.5 }] },
    weak: ["范围伤害一般。", "Average area damage."], anim: "kick" },
];
/** Hero-pool exclusions: these are earned through ranks, not summoned. */
export const RANK_ONLY = new Set(["MLT", "ALB"]);

export interface SpecialDef { id: string; name: Tx; cat: "fictional" | "historical" | "original"; years?: string; color: string; glyph: string; note: Tx; hero: HeroDef }
const S = (id: string, zh: string, en: string, cat: SpecialDef["cat"], color: string, glyph: string, note: Tx, hero: Omit<HeroDef, "id">, years?: string): SpecialDef => ({ id, name: [zh, en], cat, color, glyph, note, years, hero: { id, ...hero } });
export const SPECIALS: SpecialDef[] = [
  S("X_PENGK", "企鹅王国", "Penguin Kingdom", "fictional", "#1b2a4a", "🐧", ["虚构国家，经典段位「企鹅王国 I」奖励。", "Fictional state — Classic rank Penguin Kingdom I reward."],
    { rarity: "SSR", title: ["冰原小队", "Ice Squad"], build: "summoner", base: B(12.5, 160, 7, 1.05), grade: g("B B B B"), normal: { name: ["冰块", "Ice cube"], mult: 1 },
      passive: { name: ["企鹅小队", "Penguin Squad"], desc: ["每 12 秒一只企鹅从侧翼加入（8 秒）。", "A penguin joins from the flank every 12 s (8 s)."], triggers: [{ on: "attack", icd: 12, fx: [{ k: "summonUnit", unit: "penguin", n: 1, dur: 8 } as any] }] },
      active: { name: ["四面冰雨", "Ice From All Sides"], desc: ["召唤 3 只企鹅并投出 8 块 70% 冰块。", "Three penguins and eight 70% ice cubes."], cd: 13, fx: [{ k: "summonUnit", unit: "penguin", n: 3, dur: 8 } as any, { k: "volley", n: 8, mult: 0.7 } as any] },
      ult: { name: ["帝企鹅大游行", "Emperor Parade"], desc: ["召唤 6 只企鹅，全体敌人冻伤 6 秒。", "Six penguins; frostbite all enemies for 6 s."], fx: [{ k: "summonUnit", unit: "penguin", n: 6, dur: 10 } as any, { k: "dot", pct: 0.5, dur: 6 }] },
      weak: ["怕热。", "Dislikes heat."], anim: "hop" }),
  S("X_POLAR", "北极熊共和国", "Polar Bear Republic", "fictional", "#e9f4ff", "🐻‍❄️", ["虚构国家，经典段位「北极熊共和国 I」奖励。", "Fictional state — Classic rank Polar Bear Republic I reward."],
    { rarity: "SSR", title: ["雪原守护者", "Snowfield Guardian"], build: "tank", base: B(12, 210, 11, 0.9, { dr: 0.06 }), grade: g("B S S C"), normal: { name: ["熊掌", "Bear paw"], mult: 1 },
      passive: { name: ["雪地防御区", "Snow Defence Zone"], desc: ["受击时 15% 概率为全队生成 8% 护盾（每 6 秒一次）。", "When hit, 15% chance of an 8% team shield (every 6 s)."], mods: { dr: 0.06 }, triggers: [{ on: "hurt", chance: 0.15, icd: 6, fx: [{ k: "teamShield", pct: 0.08, dur: 6 } as any] }] },
      active: { name: ["熊抱", "Bear Hug"], desc: ["全队 18% 护盾，自身嘲讽 4 秒。", "Team 18% shield; taunt 4 s."], cd: 13, fx: [{ k: "teamShield", pct: 0.18, dur: 8 } as any, { k: "guardCounter", dur: 4 }] },
      ult: { name: ["极夜冬眠", "Polar Night"], desc: ["全队 28% 护盾并清除负面。", "Team 28% shield and cleanse."], fx: [{ k: "teamShield", pct: 0.28, dur: 10 } as any, { k: "cleanse" } as any] },
      weak: ["攻击偏低。", "Low attack."], anim: "stomp" }),
  S("X_YUGO", "南斯拉夫", "Yugoslavia", "historical", "#2a4fa0", "★", ["历史政权（1918–1992），轮廓为 1960 年疆域。", "Historical state (1918–1992); outline from 1960."],
    { rarity: "UR", title: ["联邦协同", "Federal Synergy"], build: "summoner", base: B(14, 175, 8, 1), grade: g("A A B B"), normal: { name: ["联邦之星", "Federal star"], mult: 1 },
      passive: { name: ["六个共和国", "Six Republics"], desc: ["每 14 秒派出一名联邦助手：军团兵、骑兵或列车轮流出动（8 秒）。", "Every 14 s a federal helper (legionary, cavalry or train, in turn) joins for 8 s."], triggers: [{ on: "attack", icd: 14, fx: [{ k: "summonUnit", unit: "legion", n: 1, dur: 8 } as any] }, { on: "kill", icd: 10, fx: [{ k: "summonUnit", unit: "cavalry", n: 1, dur: 6 } as any] }] },
      active: { name: ["联邦动员", "Federal Mobilisation"], desc: ["召唤军团兵、骑兵、列车各 1（8 秒）。", "Summon a legionary, a cavalry rider and a train (8 s)."], cd: 13, fx: [{ k: "summonUnit", unit: "legion", n: 1, dur: 8 } as any, { k: "summonUnit", unit: "cavalry", n: 1, dur: 8 } as any, { k: "summonUnit", unit: "train", n: 1, dur: 8 } as any] },
      ult: { name: ["不结盟", "Non-Aligned"], desc: ["召唤 6 名联邦助手，全队攻击 +20% 8 秒。", "Six federal helpers; team +20% attack for 8 s."], fx: [{ k: "summonUnit", unit: "legion", n: 3, dur: 10 } as any, { k: "summonUnit", unit: "cavalry", n: 3, dur: 10 } as any, { k: "teamBuff", stat: "atkPct", add: 0.2, dur: 8 } as any] },
      weak: ["本体较脆。", "Fragile."], anim: "sway" }, "1918–1992"),
  S("X_GEREMP", "德意志帝国", "German Empire", "historical", "#3d3d3d", "✠", ["历史政权（1871–1918），轮廓为 1914 年疆域。", "Historical state (1871–1918); outline from 1914."],
    { rarity: "UR", title: ["工业巨轮", "Industrial Engine"], build: "summoner", base: B(15, 190, 10, 0.95, { cdr: 0.08 }), grade: g("A S A C"), normal: { name: ["齿轮", "Cog"], mult: 1 },
      passive: { name: ["鲁尔工业区", "The Ruhr"], desc: ["技能冷却 −8%；每 12 秒一台机械臂（10 秒）。", "−8% cooldowns; a robot arm every 12 s (10 s)."], mods: { cdr: 0.08 }, triggers: [{ on: "attack", icd: 12, fx: [{ k: "summonUnit", unit: "robot", n: 1, dur: 10 } as any] }] },
      active: { name: ["铁路网", "Railway Network"], desc: ["召唤 2 列火车与 2 台机械臂（8 秒）。", "Two trains and two robot arms (8 s)."], cd: 14, fx: [{ k: "summonUnit", unit: "train", n: 2, dur: 8 } as any, { k: "summonUnit", unit: "robot", n: 2, dur: 8 } as any] },
      ult: { name: ["蒸汽巨锤", "Steam Hammer"], desc: ["一记 600% 并眩晕 2 秒，召唤 1 台盾构机（10 秒）。", "A 600% blow with a 2 s stun; summon a tunnel-boring machine (10 s)."], fx: [{ k: "dmg", mult: 6, stunChance: 1, stunDur: 2 }, { k: "summonUnit", unit: "tbm", n: 1, dur: 10 } as any] },
      weak: ["攻速慢。", "Slow."], anim: "stomp" }, "1871–1918"),
  S("X_BRIT", "大英帝国", "British Empire", "historical", "#012169", "♔", ["历史政权，轮廓为 1914 年的英国本土（不含殖民地）。", "Historical; outline is the 1914 United Kingdom (colonies not drawn)."],
    { rarity: "UR", title: ["海上贸易网", "Maritime Trade Network"], build: "economy", base: B(15, 180, 9, 1), grade: g("A A B B"), normal: { name: ["茶包", "Tea bag"], mult: 1 },
      passive: { name: ["日不落贸易", "Trade That Never Sets"], desc: ["国库 +30%，掉落 +15%；每 15 秒一艘商船助战（8 秒）。", "+30% treasury, +15% drops; a merchant ship every 15 s (8 s)."], econ: { treasury: 0.3, drop: 0.15 }, triggers: [{ on: "attack", icd: 15, fx: [{ k: "summonUnit", unit: "ship", n: 1, dur: 8 } as any] }] },
      active: { name: ["东印度航线", "Eastern Route"], desc: ["召唤 3 艘商船（8 秒），击杀资金 ×2（8 秒）。", "Three merchant ships (8 s); loot ×2 for 8 s."], cd: 13, fx: [{ k: "summonUnit", unit: "ship", n: 3, dur: 8 } as any, { k: "loot", treasuryMult: 2 }] },
      ult: { name: ["无敌舰队？不，是我们的", "Rule the Waves"], desc: ["全体敌人 4×120% 伤害，全队 20% 护盾。", "4×120% to all enemies; team 20% shield."], fx: [{ k: "dmg", mult: 1.2, hits: 4, aoe: true }, { k: "teamShield", pct: 0.2, dur: 8 } as any] },
      weak: ["近身防守一般。", "Average up close."], anim: "float" }),
  S("X_UN", "世界联合体", "World Union", "original", "#2f8fd8", "🕊", ["游戏原创的国际组织角色，不代表任何真实组织。", "Original game entity; not a real organisation."],
    { rarity: "UR", title: ["全球协同", "Global Synergy"], build: "support", base: B(14, 200, 10, 1), grade: g("A S A B"), normal: { name: ["议事锤", "Gavel"], mult: 1 },
      passive: { name: ["会员国", "Member States"], desc: ["每 10 秒全队攻击 +10%、伤害减免 +5%（6 秒）。", "Every 10 s team +10% attack and +5% DR for 6 s."], triggers: [{ on: "attack", icd: 10, fx: [{ k: "teamBuff", stat: "atkPct", add: 0.1, dur: 6 } as any, { k: "teamBuff", stat: "dr", add: 0.05, dur: 6 } as any] }] },
      active: { name: ["紧急会议", "Emergency Session"], desc: ["全队回复 15%、护盾 15% 并清除负面。", "Team heals 15%, 15% shield and cleanse."], cd: 13, fx: [{ k: "teamHeal", pct: 0.15 } as any, { k: "teamShield", pct: 0.15, dur: 8 } as any, { k: "cleanse" } as any] },
      ult: { name: ["全体一致通过", "Unanimous"], desc: ["全队攻击 +30%、攻速 +20% 10 秒。", "Team +30% attack and +20% speed for 10 s."], fx: [{ k: "teamBuff", stat: "atkPct", add: 0.3, dur: 10 } as any, { k: "teamBuff", stat: "spdPct", add: 0.2, dur: 10 } as any] },
      weak: ["单体输出低。", "Low single-target damage."], anim: "float" }),
  S("X_EARTH", "地球", "Earth", "original", "#1f6fd6", "🌍", ["游戏原创的特殊实体；切换四种自然环境。", "Original special entity; cycles four natural environments."],
    { rarity: "EX", title: ["地球本人", "Earth Itself"], build: "support", base: B(18, 260, 12, 1, { stunRes: 0.3 }), grade: g("S SS S B"), normal: { name: ["陨石", "Meteorite"], mult: 1 },
      passive: { name: ["四季轮转", "Turning Seasons"], desc: ["四种自然环境轮番出现：沙漠每 8 秒（全体敌人灼烧）、草原每 16 秒（全队回复）、海洋每 24 秒（全队护盾）、极地每 32 秒（全体眩晕 1 秒）。", "Four environments take turns: desert every 8 s (burn all), grassland every 16 s (team heal), ocean every 24 s (team shield), polar every 32 s (stun all 1 s)."], mods: { stunRes: 0.3 },
        triggers: [{ on: "attack", icd: 8, fx: [{ k: "dot", pct: 0.4, dur: 5 }] }, { on: "attack", icd: 16, fx: [{ k: "teamHeal", pct: 0.08 } as any] }, { on: "attack", icd: 24, fx: [{ k: "teamShield", pct: 0.12, dur: 6 } as any] }, { on: "attack", icd: 32, fx: [{ k: "dmg", mult: 0.8, aoe: true, stunChance: 1, stunDur: 1 }] }] },
      active: { name: ["板块运动", "Plate Tectonics"], desc: ["全体敌人 220% 伤害并 60% 概率眩晕 1.5 秒。", "220% to all enemies, 60% stun 1.5 s."], cd: 12, fx: [{ k: "dmg", mult: 2.2, aoe: true, stunChance: 0.6, stunDur: 1.5 }] },
      ult: { name: ["蓝色星球", "Blue Planet"], desc: ["全队回复 25%、护盾 25%，全体敌人 3×150% 伤害。", "Team heals 25% and gains 25% shields; 3×150% to all enemies."], fx: [{ k: "teamHeal", pct: 0.25 } as any, { k: "teamShield", pct: 0.25, dur: 10 } as any, { k: "dmg", mult: 1.5, hits: 3, aoe: true }] },
      weak: ["转得很慢（24 小时一圈）。", "Spins slowly (one turn a day)."], anim: "float" }),
];
