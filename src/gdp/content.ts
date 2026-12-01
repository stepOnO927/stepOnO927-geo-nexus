// GDP WARS content. Every skill/item is composed from the effect vocabulary the
// engine implements (engine/combat.ts), so nothing here is decorative.
import { HEROES_X, LANDMARKS_X, WEAPONS_X, MONSTERS_X, BOSSES_X } from "./content3";
import { HEROES_Y } from "./content4";
import { HEROES_Z } from "./content5";
import { RANK_HEROES } from "./content7";
import type { Rarity, Grade } from "./config";

export type Mods = Partial<Record<string, number>>; // atk/hp/def flat (characters), atkPct/hpPct/defPct/spdPct, chance stats, critDmg, gdp, treasury
export type Effect =
  | { k: "dmg"; mult: number; hits?: number; aoe?: boolean; stunChance?: number; stunDur?: number }
  | { k: "buff"; stat: string; add: number; dur: number }
  | { k: "shield"; pct: number; dur: number }
  | { k: "heal"; pct: number }
  | { k: "cleanse" }
  | { k: "summon"; pct: number; aps: number; dur: number; name: string }
  | { k: "dot"; pct: number; dur: number }
  | { k: "guardCounter"; dur: number }
  | { k: "resetCd" }
  | { k: "stack"; id: string; max: number; stat: string; add: number }
  | { k: "consumeStacks"; id: string; multPerStack: number }
  | { k: "loot"; treasuryMult: number };
export type TriggerOn = "dodge" | "attack" | "hurt" | "crit" | "kill" | "battleStart" | "lowHp";
export interface Trigger { on: TriggerOn; chance?: number; icd?: number; fx: Effect[] }
export interface Econ { treasury?: number; gdp?: number; city?: number; enhance?: number; early?: number; plaza?: number; drop?: number; gold?: number; trade?: number }
export interface Passive {
  name: [string, string]; desc: [string, string]; mods?: Mods; triggers?: Trigger[]; econ?: Econ;
  surviveOnce?: number;              // survive the first lethal hit with this HP fraction
  firstLethalReduce?: number;         // reduce the first lethal hit by this fraction
  unlock?: { gdpAtLeast: number; name: [string, string]; desc: [string, string]; mods?: Mods; econ?: Econ }; // growth trait
}
export interface Skill { name: [string, string]; desc: [string, string]; cd?: number; fx: Effect[] }
export type AnimStyle = "kick" | "wiggle" | "hop" | "spin" | "stomp" | "float" | "dash" | "sway";
export interface HeroDef {
  id: string; rarity: Rarity; title: [string, string]; build: string;
  base: Mods; grade: { atk: Grade; hp: Grade; def: Grade; spd: Grade };
  normal: { name: [string, string]; mult: number; hits?: number };
  passive: Passive; active: Skill; ult: Skill;
  weak: [string, string]; anim: AnimStyle; starter?: boolean;
}

const B = (atk: number, hp: number, def: number, spd: number, extra: Mods = {}): Mods => ({ atk, hp, def, spd, crit: 0.05, critDmg: 1.5, acc: 1, ...extra });

export const HEROES: HeroDef[] = [
  // ---------------- starters ----------------
  { id: "NRU", rarity: "N", starter: true, title: ["资源大亨", "Phosphate Tycoon"], build: "economy",
    base: B(11, 120, 5, 1.0), grade: { atk: "C", hp: "C", def: "D", spd: "C" },
    normal: { name: ["磷矿拳", "Phosphate punch"], mult: 1 },
    passive: { name: ["资源开采", "Mining Rights"], desc: ["前30关国库收益+60%，GDP+20%。", "+60% treasury and +20% GDP on stages 1–30."], econ: { early: 0.6, gdp: 0.2 },
      unlock: { gdpAtLeast: 1000, name: ["资源转型", "Economic Transition"], desc: ["GDP 达到 10 亿美元后解锁：GDP 增长+35%，攻击+15%，不再依赖早期加成。", "Unlocks at $1B GDP: +35% GDP growth, +15% attack."], mods: { atkPct: 0.15 }, econ: { gdp: 0.35 } } },
    active: { name: ["磷矿爆发", "Phosphate Boom"], desc: ["8秒内攻击+60%。", "+60% attack for 8 s."], cd: 14, fx: [{ k: "buff", stat: "atkPct", add: 0.6, dur: 8 }] },
    ult: { name: ["矿山开闸", "Open the Mine"], desc: ["造成 3×120% 伤害，击杀额外掉落国库资金。", "3×120% damage; kills drop extra treasury."], fx: [{ k: "dmg", mult: 1.2, hits: 3 }, { k: "loot", treasuryMult: 2 }] },
    weak: ["后期战斗属性一般，依赖转型。", "Average late-game combat until transition."], anim: "stomp" },
  { id: "TUV", rarity: "N", starter: true, title: [".tv 域名之王", "Lord of .tv"], build: "economy",
    base: B(10.5, 140, 6, 1.05, { dodge: 0.08 }), grade: { atk: "C", hp: "B", def: "C", spd: "C" },
    normal: { name: ["浪花拍击", "Wave slap"], mult: 1 },
    passive: { name: [".tv 域名", ".tv Domain"], desc: ["商业广场效果+60%，额外解锁一个商业广场槽位，国库收益+15%。闪避+8%。", "+60% commerce-plaza effects, one extra plaza slot, +15% treasury. +8% dodge."], econ: { plaza: 0.6, treasury: 0.15 } },
    active: { name: ["潮汐护盾", "Tide Shield"], desc: ["获得最大生命值30%的护盾，持续8秒。", "Shield for 30% max HP, 8 s."], cd: 12, fx: [{ k: "shield", pct: 0.3, dur: 8 }] },
    ult: { name: ["环礁漩涡", "Atoll Whirlpool"], desc: ["对全体造成 2×150% 伤害并回复15%生命。", "2×150% to all enemies, heal 15%."], fx: [{ k: "dmg", mult: 1.5, hits: 2, aoe: true }, { k: "heal", pct: 0.15 }] },
    weak: ["输出偏低。", "Low damage."], anim: "sway" },
  { id: "DMA", rarity: "R", starter: true, title: ["沸腾湖守护者", "Keeper of the Boiling Lake"], build: "sustain",
    base: B(12, 135, 6, 1.0, { lifesteal: 0.05 }), grade: { atk: "C", hp: "B", def: "C", spd: "D" },
    normal: { name: ["火山岩投掷", "Volcanic toss"], mult: 1 },
    passive: { name: ["自然之岛", "Nature Isle"], desc: ["吸血+5%，生命低于40%时每秒回复2%（10秒冷却）。", "+5% lifesteal; below 40% HP regenerate (10 s cooldown)."], triggers: [{ on: "lowHp", icd: 10, fx: [{ k: "heal", pct: 0.2 }] }] },
    active: { name: ["沸腾湖", "Boiling Lake"], desc: ["对全体施加持续灼烧：6秒内每秒 40% 攻击力。", "Burn all enemies: 40% attack per second for 6 s."], cd: 13, fx: [{ k: "dot", pct: 0.4, dur: 6 }] },
    ult: { name: ["雨林复苏", "Rainforest Revival"], desc: ["回复35%生命并净化负面状态，8秒内吸血+15%。", "Heal 35%, cleanse, +15% lifesteal for 8 s."], fx: [{ k: "heal", pct: 0.35 }, { k: "cleanse" }, { k: "buff", stat: "lifesteal", add: 0.15, dur: 8 }] },
    weak: ["爆发低。", "Low burst."], anim: "hop" },
  { id: "KIR", rarity: "R", starter: true, title: ["最先迎来明天的国家", "First to See Tomorrow"], build: "skill",
    base: B(10, 115, 5, 1.2, { cdr: 0.1 }), grade: { atk: "C", hp: "D", def: "D", spd: "A" },
    normal: { name: ["日出光束", "Sunrise beam"], mult: 1 },
    passive: { name: ["UTC+14", "UTC+14"], desc: ["技能冷却缩减+10%，攻速成长 A 级。", "+10% cooldown reduction; A-grade speed growth."] },
    active: { name: ["新年第一缕阳光", "First Sunrise"], desc: ["造成 4×80% 伤害。", "4×80% damage."], cd: 9, fx: [{ k: "dmg", mult: 0.8, hits: 4 }] },
    ult: { name: ["日界线跳跃", "Date-Line Jump"], desc: ["立即重置主动技能冷却，6秒内攻速+50%。", "Reset active cooldown, +50% speed for 6 s."], fx: [{ k: "resetCd" }, { k: "buff", stat: "spdPct", add: 0.5, dur: 6 }] },
    weak: ["生命值低。", "Low HP."], anim: "dash" },
  // ---------------- N / R ----------------
  { id: "MDV", rarity: "N", title: ["珊瑚度假村", "Coral Resort"], build: "economy",
    base: B(9, 125, 6, 1.0), grade: { atk: "D", hp: "C", def: "C", spd: "C" },
    normal: { name: ["椰子投掷", "Coconut throw"], mult: 1 },
    passive: { name: ["旅游胜地", "Paradise Tourism"], desc: ["掉落率+30%，旅游区效果+30%。", "+30% drop rate, +30% tourism districts."], econ: { drop: 0.3 } },
    active: { name: ["珊瑚礁", "Coral Reef"], desc: ["获得25%护盾并反伤（6秒内必定反击）。", "25% shield and guaranteed counters for 6 s."], cd: 14, fx: [{ k: "shield", pct: 0.25, dur: 6 }, { k: "guardCounter", dur: 6 }] },
    ult: { name: ["潜水派对", "Dive Party"], desc: ["全体 3×110%，击杀额外掉落。", "3×110% to all, extra loot on kill."], fx: [{ k: "dmg", mult: 1.1, hits: 3, aoe: true }, { k: "loot", treasuryMult: 1.5 }] },
    weak: ["个人战力弱。", "Weak solo combat."], anim: "float" },
  { id: "NOR", rarity: "R", title: ["峡湾主权基金", "Fjord Fund"], build: "counter",
    base: B(12, 150, 8, 0.95, { counter: 0.12 }), grade: { atk: "C", hp: "B", def: "B", spd: "D" },
    normal: { name: ["峡湾拍击", "Fjord slap"], mult: 1 },
    passive: { name: ["主权财富基金", "Sovereign Fund"], desc: ["反击+12%，精英与Boss额外掉落黄金+1。", "+12% counter; +1 gold from elites and bosses."], econ: { gold: 1 } },
    active: { name: ["极光", "Aurora"], desc: ["7秒内闪避+20%。", "+20% dodge for 7 s."], cd: 14, fx: [{ k: "buff", stat: "dodge", add: 0.2, dur: 7 }] },
    ult: { name: ["维京长船", "Longship Charge"], desc: ["造成 260% 伤害，40% 概率眩晕1.5秒。", "260% damage, 40% stun 1.5 s."], fx: [{ k: "dmg", mult: 2.6, stunChance: 0.4, stunDur: 1.5 }] },
    weak: ["攻速慢。", "Slow attacks."], anim: "sway" },
  { id: "MNG", rarity: "R", title: ["草原疾驰者", "Steppe Rider"], build: "combo",
    base: B(13, 120, 5, 1.15, { combo: 0.12 }), grade: { atk: "B", hp: "C", def: "D", spd: "B" },
    normal: { name: ["马头琴冲击", "Horse-fiddle hit"], mult: 1 },
    passive: { name: ["游牧", "Nomad"], desc: ["连击+12%。", "+12% combo."] },
    active: { name: ["那达慕", "Naadam"], desc: ["8秒内连击+25%。", "+25% combo for 8 s."], cd: 13, fx: [{ k: "buff", stat: "combo", add: 0.25, dur: 8 }] },
    ult: { name: ["万马奔腾", "Thousand Horses"], desc: ["造成 6×70% 伤害。", "6×70% damage."], fx: [{ k: "dmg", mult: 0.7, hits: 6 }] },
    weak: ["防御低。", "Low defense."], anim: "dash" },
  // ---------------- SR ----------------
  { id: "CHL", rarity: "SR", title: ["世界最长面条", "World's Longest Noodle"], build: "dodge",
    base: B(14, 125, 6, 1.1, { dodge: 0.1 }), grade: { atk: "B", hp: "C", def: "D", spd: "B" },
    normal: { name: ["面条抽打", "Noodle lash"], mult: 1 },
    passive: { name: ["狭长国土", "Long and Thin"], desc: ["闪避+10%。", "+10% dodge."] },
    active: { name: ["面条抽击", "Noodle Whip"], desc: ["3×110% 伤害，每段 15% 眩晕0.8秒。", "3×110%, 15% stun each hit."], cd: 11, fx: [{ k: "dmg", mult: 1.1, hits: 3, stunChance: 0.15, stunDur: 0.8 }] },
    ult: { name: ["安第斯山脉", "The Andes"], desc: ["全体 200% 并眩晕2秒，施加灼烧 5秒。", "200% to all, stun 2 s, burn 5 s."], fx: [{ k: "dmg", mult: 2, aoe: true, stunChance: 1, stunDur: 2 }, { k: "dot", pct: 0.3, dur: 5 }] },
    weak: ["生命值一般。", "Average HP."], anim: "wiggle" },
  { id: "NLD", rarity: "SR", title: ["堤坝工程师", "Dike Engineer"], build: "tank",
    base: B(12, 165, 9, 0.95, { dr: 0.08 }), grade: { atk: "C", hp: "A", def: "A", spd: "D" },
    normal: { name: ["风车拍", "Windmill swat"], mult: 1 },
    passive: { name: ["低地", "Low Lands"], desc: ["伤害减免+8%。", "+8% damage reduction."] },
    active: { name: ["三角洲工程", "Delta Works"], desc: ["获得40%护盾，持续10秒。", "40% shield for 10 s."], cd: 15, fx: [{ k: "shield", pct: 0.4, dur: 10 }] },
    ult: { name: ["围海造田", "Polder"], desc: ["回复25%生命，8秒内伤害减免+20%。", "Heal 25%, +20% DR for 8 s."], fx: [{ k: "heal", pct: 0.25 }, { k: "buff", stat: "dr", add: 0.2, dur: 8 }] },
    weak: ["输出低。", "Low damage."], anim: "spin" },
  { id: "CAN", rarity: "SR", title: ["冰球冷冻者", "Hockey Freezer"], build: "control",
    base: B(13, 150, 7, 1.0, { stun: 0.08, stunRes: 0.2 }), grade: { atk: "B", hp: "B", def: "C", spd: "C" },
    normal: { name: ["枫叶飞镖", "Maple dart"], mult: 1 },
    passive: { name: ["北方寒冷", "True North"], desc: ["眩晕+8%，眩晕抗性+20%。", "+8% stun, +20% stun resistance."] },
    active: { name: ["冰球击打", "Slapshot"], desc: ["220% 伤害，60% 眩晕1.5秒。", "220%, 60% stun 1.5 s."], cd: 12, fx: [{ k: "dmg", mult: 2.2, stunChance: 0.6, stunDur: 1.5 }] },
    ult: { name: ["枫糖封印", "Maple Syrup Seal"], desc: ["全体 160% 并必定眩晕2.5秒。", "160% to all, guaranteed 2.5 s stun."], fx: [{ k: "dmg", mult: 1.6, aoe: true, stunChance: 1, stunDur: 2.5 }] },
    weak: ["暴击低。", "Low crit."], anim: "stomp" },
  // ---------------- SSR ----------------
  { id: "ITA", rarity: "SSR", title: ["地中海飞踢王", "Mediterranean Kick King"], build: "combo",
    base: B(16, 140, 7, 1.15, { combo: 0.15 }), grade: { atk: "A", hp: "C", def: "C", spd: "B" },
    normal: { name: ["靴子踢", "Boot kick"], mult: 1 },
    passive: { name: ["靴子连击", "Boot Combo"], desc: ["连击+15%。", "+15% combo."] },
    active: { name: ["意式飞踢", "Italian Flying Kick"], desc: ["5×75% 伤害。", "5×75% damage."], cd: 10, fx: [{ k: "dmg", mult: 0.75, hits: 5 }] },
    ult: { name: ["披萨风暴", "Pizza Storm"], desc: ["全体 4×100% 伤害。", "4×100% to all enemies."], fx: [{ k: "dmg", mult: 1, hits: 4, aoe: true }] },
    weak: ["防御一般。", "Average defense."], anim: "kick" },
  { id: "CHE", rarity: "SSR", title: ["绝对中立", "Absolute Neutrality"], build: "counter",
    base: B(14, 160, 9, 1.0, { counter: 0.15, stunRes: 0.15 }), grade: { atk: "B", hp: "A", def: "A", spd: "C" },
    normal: { name: ["瑞士刀", "Pocket knife"], mult: 1 },
    passive: { name: ["安全储备", "Safe Reserve"], desc: ["反击+15%，眩晕抗性+15%，国库收益+10%。", "+15% counter, +15% stun res, +10% treasury."], econ: { treasury: 0.1 } },
    active: { name: ["银行保险柜", "Bank Vault"], desc: ["获得50%护盾，持续8秒。", "50% shield for 8 s."], cd: 15, fx: [{ k: "shield", pct: 0.5, dur: 8 }] },
    ult: { name: ["精准钟表", "Precision Watch"], desc: ["8秒内受到攻击必定反击。", "Guaranteed counters for 8 s."], fx: [{ k: "guardCounter", dur: 8 }, { k: "buff", stat: "critDmg", add: 0.5, dur: 8 }] },
    weak: ["主动输出依赖反击。", "Damage relies on counters."], anim: "sway" },
  { id: "ISL", rarity: "SSR", title: ["冰与火", "Fire and Ice"], build: "skill",
    base: B(16, 140, 7, 1.0, { cdr: 0.08 }), grade: { atk: "A", hp: "B", def: "C", spd: "C" },
    normal: { name: ["间歇泉喷射", "Geyser jet"], mult: 1 },
    passive: { name: ["地热", "Geothermal"], desc: ["每次攻击 15% 概率施加灼烧（4秒，30%）。冷却缩减+8%。", "15% chance per attack to burn (4 s). +8% CDR."], triggers: [{ on: "attack", chance: 0.15, fx: [{ k: "dot", pct: 0.3, dur: 4 }] }] },
    active: { name: ["火山喷发", "Eruption"], desc: ["全体 180% 伤害并灼烧。", "180% to all and burn."], cd: 12, fx: [{ k: "dmg", mult: 1.8, aoe: true }, { k: "dot", pct: 0.35, dur: 5 }] },
    ult: { name: ["冰川崩塌", "Glacier Collapse"], desc: ["350% 伤害，必定眩晕1.5秒。", "350%, guaranteed 1.5 s stun."], fx: [{ k: "dmg", mult: 3.5, stunChance: 1, stunDur: 1.5 }] },
    weak: ["攻速慢。", "Slow attacks."], anim: "stomp" },
  { id: "BRA", rarity: "SSR", title: ["桑巴前锋", "Samba Striker"], build: "crit",
    base: B(17, 135, 6, 1.2, { crit: 0.12, critDmg: 1.7 }), grade: { atk: "A", hp: "C", def: "D", spd: "A" },
    normal: { name: ["香蕉球", "Banana kick"], mult: 1 },
    passive: { name: ["桑巴", "Samba"], desc: ["暴击+12%，暴击伤害+20%。暴击后 20% 概率连踢一次。", "+12% crit, +20% crit damage; crits may chain."], triggers: [{ on: "crit", chance: 0.2, fx: [{ k: "dmg", mult: 0.8 }] }] },
    active: { name: ["倒挂金钩", "Bicycle Kick"], desc: ["2×170% 伤害。", "2×170% damage."], cd: 10, fx: [{ k: "dmg", mult: 1.7, hits: 2 }] },
    ult: { name: ["狂欢节", "Carnaval"], desc: ["8秒内暴击+30%，攻速+30%。", "+30% crit and speed for 8 s."], fx: [{ k: "buff", stat: "crit", add: 0.3, dur: 8 }, { k: "buff", stat: "spdPct", add: 0.3, dur: 8 }] },
    weak: ["防御低。", "Low defense."], anim: "kick" },
  // ---------------- UR ----------------
  { id: "JPN", rarity: "UR", title: ["工业连击大师", "Industrial Combo Master"], build: "speed",
    base: B(18, 150, 8, 1.3, { combo: 0.1, acc: 1.1 }), grade: { atk: "A", hp: "B", def: "B", spd: "S" },
    normal: { name: ["新干线冲撞", "Bullet-train tackle"], mult: 1 },
    passive: { name: ["精密制造", "Precision Manufacturing"], desc: ["装备强化效果+25%，命中+10%。", "+25% enhancement effect, +10% accuracy."], econ: { enhance: 0.25 } },
    active: { name: ["高速列车冲击", "Shinkansen Rush"], desc: ["6×65% 伤害。", "6×65% damage."], cd: 9, fx: [{ k: "dmg", mult: 0.65, hits: 6 }] },
    ult: { name: ["自动化工厂", "Automated Factory"], desc: ["召唤机械臂 10秒，每秒 2 次 45% 攻击。", "Summon robot arms: 2 hits/s at 45% for 10 s."], fx: [{ k: "summon", pct: 0.45, aps: 2, dur: 10, name: "robot" }] },
    weak: ["单次伤害不高。", "Low per-hit damage."], anim: "dash" },
  { id: "USA", rarity: "UR", title: ["超级经济体", "Superpower Economy"], build: "economy",
    base: B(19, 170, 8, 1.0, { critDmg: 1.7 }), grade: { atk: "S", hp: "A", def: "B", spd: "C" },
    normal: { name: ["美元拳", "Dollar punch"], mult: 1 },
    passive: { name: ["资本市场", "Capital Markets"], desc: ["战斗国库收益+30%，GDP 增长+15%。", "+30% battle treasury, +15% GDP."], econ: { treasury: 0.3, gdp: 0.15 } },
    active: { name: ["华尔街冲击", "Wall Street Crash"], desc: ["420% 伤害（冷却较长）。", "420% damage (long cooldown)."], cd: 18, fx: [{ k: "dmg", mult: 4.2 }] },
    ult: { name: ["经济刺激计划", "Stimulus Package"], desc: ["35%护盾，10秒内攻击+40%、国库收益翻倍。", "35% shield, +40% attack and double loot for 10 s."], fx: [{ k: "shield", pct: 0.35, dur: 10 }, { k: "buff", stat: "atkPct", add: 0.4, dur: 10 }, { k: "buff", stat: "treasury", add: 1, dur: 10 }] },
    weak: ["技能冷却长。", "Long cooldowns."], anim: "stomp" },
  { id: "CHN", rarity: "UR", title: ["基建狂魔", "Infrastructure Maniac"], build: "tank",
    base: B(18, 180, 9, 1.0, { dr: 0.06 }), grade: { atk: "A", hp: "S", def: "A", spd: "C" },
    normal: { name: ["钢筋挥击", "Rebar swing"], mult: 1 },
    passive: { name: ["基础设施", "Infrastructure"], desc: ["城市升级效果+30%，费用-15%。", "+30% city effects, −15% upgrade cost."], econ: { city: 0.3 } },
    active: { name: ["工程建设", "Construction"], desc: ["获得45%护盾，并造成 150% 伤害。", "45% shield and 150% damage."], cd: 13, fx: [{ k: "shield", pct: 0.45, dur: 8 }, { k: "dmg", mult: 1.5 }] },
    ult: { name: ["超级工程", "Mega Project"], desc: ["召唤巨型盾构机 8秒，每秒 1.5 次 90% 攻击。", "Summon a tunnel-boring machine: 1.5 hits/s at 90% for 8 s."], fx: [{ k: "summon", pct: 0.9, aps: 1.5, dur: 8, name: "tbm" }] },
    weak: ["攻速一般。", "Average speed."], anim: "stomp" },
  { id: "LUX", rarity: "UR", title: ["隐藏金融家", "Hidden Financier"], build: "scaling",
    base: B(15, 140, 7, 1.05), grade: { atk: "SS", hp: "B", def: "C", spd: "C" },
    normal: { name: ["信托一击", "Trust strike"], mult: 1 },
    passive: { name: ["金融中心", "Financial Hub"], desc: ["GDP 增长+25%，攻击成长 SS 级（越练越强）。", "+25% GDP; SS attack growth."], econ: { gdp: 0.25 } },
    active: { name: ["基金复利", "Compound Interest"], desc: ["叠加一层复利（最多5层，每层攻击+12%）。", "Add a compound stack (max 5, +12% atk each)."], cd: 8, fx: [{ k: "stack", id: "compound", max: 5, stat: "atkPct", add: 0.12 }, { k: "dmg", mult: 1 }] },
    ult: { name: ["隐藏金库", "Hidden Vault"], desc: ["消耗全部复利层，每层额外 +80% 伤害。", "Consume all stacks: +80% damage each."], fx: [{ k: "consumeStacks", id: "compound", multPerStack: 0.8 }, { k: "dmg", mult: 2 }] },
    weak: ["开局慢热。", "Slow start."], anim: "float" },
  // ---------------- LR ----------------
  { id: "VAT", rarity: "LR", title: ["神圣辅助", "Holy Support"], build: "sustain",
    base: B(11, 190, 10, 1.0), grade: { atk: "D", hp: "SS", def: "S", spd: "C" },
    normal: { name: ["钥匙敲击", "Key tap"], mult: 1 },
    passive: { name: ["神圣庇护", "Divine Shelter"], desc: ["首次受到致命伤害时减免 70%。", "The first lethal hit is reduced by 70%."], firstLethalReduce: 0.7 },
    active: { name: ["圣光", "Holy Light"], desc: ["回复30%生命。", "Heal 30%."], cd: 10, fx: [{ k: "heal", pct: 0.3 }] },
    ult: { name: ["奇迹时刻", "Miracle"], desc: ["净化负面状态，获得60%护盾 6秒。", "Cleanse and 60% shield for 6 s."], fx: [{ k: "cleanse" }, { k: "shield", pct: 0.6, dur: 6 }] },
    weak: ["基础攻击较低。", "Low base attack."], anim: "float" },
  { id: "SGP", rarity: "LR", title: ["港口巨人", "Port Giant"], build: "economy",
    base: B(17, 160, 8, 1.15, { cdr: 0.1 }), grade: { atk: "S", hp: "A", def: "B", spd: "A" },
    normal: { name: ["集装箱投掷", "Container toss"], mult: 1 },
    passive: { name: ["全球贸易", "Global Trade"], desc: ["城市贸易路线收益+50%，国库收益+15%。", "+50% trade-route bonus, +15% treasury."], econ: { trade: 0.5, treasury: 0.15 } },
    active: { name: ["集装箱轰炸", "Container Barrage"], desc: ["全体 5×60% 伤害。", "5×60% to all enemies."], cd: 11, fx: [{ k: "dmg", mult: 0.6, hits: 5, aoe: true }] },
    ult: { name: ["自由港", "Free Port"], desc: ["10秒内冷却缩减+30%、国库收益+100%。", "+30% CDR and +100% treasury for 10 s."], fx: [{ k: "buff", stat: "cdr", add: 0.3, dur: 10 }, { k: "buff", stat: "treasury", add: 1, dur: 10 }, { k: "resetCd" }] },
    weak: ["无控制。", "No crowd control."], anim: "spin" },
  // ---------------- EX ----------------
  { id: "LIE", rarity: "EX", title: ["阿尔卑斯山的隐藏富豪", "Hidden Alpine Billionaire"], build: "dodge",
    base: B(17, 105, 6, 1.35, { dodge: 0.22, counter: 0.1 }), grade: { atk: "S", hp: "E", def: "D", spd: "SS" },
    normal: { name: ["袖珍拳", "Pocket punch"], mult: 1 },
    passive: { name: ["隐形经济", "Invisible Economy"], desc: ["闪避+22%，国库收益+25%。", "+22% dodge, +25% treasury."], econ: { treasury: 0.25 } },
    active: { name: ["微型国境", "Micro Border"], desc: ["6秒内闪避+35%（受软上限约束）。", "+35% dodge for 6 s (soft-capped)."], cd: 12, fx: [{ k: "buff", stat: "dodge", add: 0.35, dur: 6 }] },
    ult: { name: ["袖珍奇迹", "Pocket Miracle"], desc: ["8秒内每次闪避后立刻反击，并暴击+40%。", "For 8 s, every dodge triggers a counter; +40% crit."], fx: [{ k: "buff", stat: "dodgeCounter", add: 1, dur: 8 }, { k: "buff", stat: "crit", add: 0.4, dur: 8 }] },
    weak: ["生命值很低，惧怕持续伤害（灼烧无法闪避）。", "Very low HP; damage-over-time can't be dodged."], anim: "dash" },
  ...HEROES_X,
  ...HEROES_Y,
  ...HEROES_Z,
  ...RANK_HEROES,
];

// ---------------- landmark equipment (50) ----------------
export type Cat = "core" | "plaza" | "transport" | "heritage" | "industry" | "finance" | "special";
export type Slot = "core" | "weapon" | "defense" | "plaza";
export const CAT_SLOT: Record<Cat, Slot> = { core: "core", finance: "core", special: "core", heritage: "defense", industry: "defense", transport: "defense", plaza: "plaza" };
export interface GearDef { id: string; name: [string, string]; cat: Cat | "weapon"; rarity: Rarity; main: Mods; special?: { name: [string, string]; desc: [string, string]; triggers?: Trigger[]; surviveOnce?: number; random?: boolean; flag?: string } }

const G = (id: string, zh: string, en: string, cat: Cat, rarity: Rarity, main: Mods, special?: GearDef["special"]): GearDef => ({ id, name: [zh, en], cat, rarity, main, special });
export const LANDMARKS: GearDef[] = [
  G("burj", "哈利法塔", "Burj Khalifa", "core", "LR", { critDmg: 0.6, atkPct: 0.25 }, { name: ["高度压制", "Height Advantage"], desc: ["攻击 12% 概率召唤高空冲击（250%）。", "12% on attack: sky strike for 250%."], triggers: [{ on: "attack", chance: 0.12, fx: [{ k: "dmg", mult: 2.5 }] }] }),
  G("giza", "吉萨大金字塔", "Great Pyramid of Giza", "heritage", "LR", { hpPct: 0.4, def: 0 , defPct: 0.2 }, { name: ["古代庇护", "Ancient Shelter"], desc: ["受到致命攻击时以 30% 生命存活一次。", "Survive one lethal hit at 30% HP."], surviveOnce: 0.3 }),
  G("wall", "中国长城", "Great Wall of China", "heritage", "LR", { defPct: 0.4, dr: 0.12, stunRes: 0.25 }),
  G("colosseum", "罗马斗兽场", "Colosseum", "heritage", "UR", { counter: 0.12, hpPct: 0.15 }, { name: ["角斗场", "Arena"], desc: ["对 Boss 伤害+25%。", "+25% damage to bosses."] }),
  G("eiffel", "埃菲尔铁塔", "Eiffel Tower", "core", "SSR", { crit: 0.1, combo: 0.06 }, { name: ["铁塔连击", "Lattice Combo"], desc: ["连击时伤害额外+20%。", "+20% damage on combo hits."] }),
  G("shanghaitower", "上海中心大厦", "Shanghai Tower", "core", "UR", { spdPct: 0.18, gdp: 0.2 }),
  G("skytree", "东京晴空塔", "Tokyo Skytree", "core", "UR", { acc: 0.15, cdr: 0.12 }),
  G("vegas", "拉斯维加斯娱乐设施", "Las Vegas Strip", "special", "SSR", { treasury: 0.15 }, { name: ["幸运轮盘", "Lucky Wheel"], desc: ["战斗开始与每次击杀时随机获得一个增益（攻击/暴击/攻速/护盾，幅度 10–25%，8秒）。", "On start and each kill: random 10–25% buff for 8 s."], random: true }),
  G("konbini", "街边便利店", "Corner Convenience Store", "plaza", "N", { treasury: 0.04 }),
  G("hsr", "高速铁路", "High-Speed Rail", "transport", "SSR", { spdPct: 0.15, dodge: 0.03 }, { name: ["准点发车", "On Schedule"], desc: ["自动刷怪效率：击杀后下一只怪物更快出现。", "Monsters spawn faster after kills."] }),
  G("canal", "运河设施", "Canal Works", "transport", "UR", { treasury: 0.15, cdr: 0.06 }, { name: ["运河联通", "Canal Link"], desc: ["城市贸易路线加成+30%。", "+30% trade-route bonus."] }),
  G("wanda", "万达广场", "Wanda Plaza", "plaza", "R", { treasury: 0.08, spdPct: 0.03 }),
  G("statue", "自由女神像", "Statue of Liberty", "core", "UR", { atkPct: 0.2, hpPct: 0.15 }),
  G("tajmahal", "泰姬陵", "Taj Mahal", "heritage", "UR", { hpPct: 0.25, stunRes: 0.2 }),
  G("machu", "马丘比丘", "Machu Picchu", "heritage", "SSR", { dodge: 0.06, hpPct: 0.12 }),
  G("petra", "佩特拉古城", "Petra", "heritage", "SSR", { defPct: 0.25, counter: 0.05 }),
  G("angkor", "吴哥窟", "Angkor Wat", "heritage", "SSR", { hpPct: 0.18, lifesteal: 0.04 }),
  G("stonehenge", "巨石阵", "Stonehenge", "heritage", "SR", { defPct: 0.15, stunRes: 0.1 }),
  G("parthenon", "帕特农神庙", "Parthenon", "heritage", "SR", { hpPct: 0.12, dr: 0.04 }),
  G("chichen", "奇琴伊察", "Chichén Itzá", "heritage", "SR", { stun: 0.04, defPct: 0.1 }),
  G("pisa", "比萨斜塔", "Leaning Tower of Pisa", "special", "SR", { dodge: 0.05, crit: 0.03 }, { name: ["倾斜弹道", "Tilted Trajectory"], desc: ["飞向自己的子弹 6% 概率偏离落空。", "6% of projectiles aimed at you veer off and miss."], flag: "pisa" } as any),
  G("sagrada", "圣家堂", "Sagrada Família", "core", "SSR", { hpPct: 0.15, cdr: 0.08 }, { name: ["永不完工", "Never Finished"], desc: ["每次施放技能，护盾 8%。", "8% shield whenever a skill is cast."] }),
  G("opera", "悉尼歌剧院", "Sydney Opera House", "core", "SSR", { atkPct: 0.15, crit: 0.05 }, { name: ["节奏攻击", "Rhythm"], desc: ["每第 8 次攻击额外发射 4 发子弹。", "Every 8th attack fires 4 extra bullets."], triggers: [{ on: "attack", chance: 0.125, fx: [{ k: "volley", n: 4, mult: 0.7 } as any] }] }),
  G("bigben", "大本钟", "Big Ben", "core", "SR", { cdr: 0.07, acc: 0.05 }),
  G("kremlin", "克里姆林宫", "Moscow Kremlin", "heritage", "SSR", { defPct: 0.2, stunRes: 0.15 }),
  G("forbidden", "故宫", "Forbidden City", "heritage", "UR", { defPct: 0.2, hpPct: 0.2, dr: 0.05 }),
  G("goldengate", "金门大桥", "Golden Gate Bridge", "transport", "SSR", { spdPct: 0.1, treasury: 0.08 }),
  G("panama", "巴拿马运河", "Panama Canal", "transport", "UR", { treasury: 0.18, gdp: 0.1 }, { name: ["贸易路线", "Trade Route"], desc: ["城市贸易路线收益 +25%。", "+25% trade-route income."], flag: "trade:0.25" } as any),
  G("suez", "苏伊士运河", "Suez Canal", "transport", "UR", { treasury: 0.15, gdp: 0.12 }, { name: ["物流效率", "Logistics"], desc: ["城市贸易路线收益 +20%。", "+20% trade-route income."], flag: "trade:0.2" } as any),
  G("channeltunnel", "英吉利海峡隧道", "Channel Tunnel", "transport", "SR", { spdPct: 0.08, dodge: 0.02 }),
  G("airport", "国际机场", "International Airport", "transport", "SR", { spdPct: 0.06, gdp: 0.05 }),
  G("port", "集装箱港口", "Container Port", "industry", "SR", { treasury: 0.08, atkPct: 0.05 }),
  G("steel", "钢铁厂", "Steelworks", "industry", "R", { atkPct: 0.06, defPct: 0.04 }),
  G("refinery", "炼油厂", "Oil Refinery", "industry", "SR", { atkPct: 0.1, stun: 0.02 }),
  G("chipfab", "芯片工厂", "Chip Fab", "industry", "UR", { atkPct: 0.18, cdr: 0.06, crit: 0.05 }),
  G("windfarm", "风电场", "Wind Farm", "industry", "R", { spdPct: 0.04, hpPct: 0.04 }),
  G("dam", "三峡大坝", "Three Gorges Dam", "industry", "LR", { hpPct: 0.3, atkPct: 0.2, dr: 0.08 }),
  G("nyse", "纽约证券交易所", "New York Stock Exchange", "finance", "UR", { treasury: 0.25, critDmg: 0.3 }),
  G("lse", "伦敦金融城", "City of London", "finance", "SSR", { treasury: 0.18, gdp: 0.08 }),
  G("swissbank", "瑞士银行金库", "Swiss Bank Vault", "finance", "SSR", { defPct: 0.12, treasury: 0.12 }),
  G("centralbank", "中央银行", "Central Bank", "finance", "SR", { gdp: 0.1 }),
  G("mall", "购物中心", "Shopping Mall", "plaza", "R", { treasury: 0.07 }),
  G("market", "夜市", "Night Market", "plaza", "N", { treasury: 0.03, spdPct: 0.02 }),
  G("outlet", "奥特莱斯", "Outlet Village", "plaza", "SR", { treasury: 0.1, gdp: 0.03 }),
  G("duty", "免税店", "Duty-Free Shop", "plaza", "SSR", { treasury: 0.14 }),
  G("bazaar", "大巴扎", "Grand Bazaar", "plaza", "SSR", { treasury: 0.12, drop: 0.08 }),
  G("arcade", "商业步行街", "Pedestrian High Street", "plaza", "R", { treasury: 0.06, gdp: 0.02 }),
  G("spaceport", "航天发射场", "Spaceport", "special", "LR", { cdr: 0.15, critDmg: 0.4, atkPct: 0.15 }),
  G("cern", "大型强子对撞机", "Large Hadron Collider", "special", "UR", { cdr: 0.12, crit: 0.08 }),
  G("disney", "主题乐园", "Theme Park", "special", "SR", { drop: 0.1, treasury: 0.06 }),
  ...LANDMARKS_X,
];

// ---------------- weapons (20) ----------------
const W = (id: string, zh: string, en: string, rarity: Rarity, main: Mods, special?: GearDef["special"]): GearDef => ({ id, name: [zh, en], cat: "weapon", rarity, main, special });
export const WEAPONS: GearDef[] = [
  W("calculator", "巨型计算器", "Giant Calculator", "SR", { atkPct: 0.1, combo: 0.1 }),
  W("stamp", "GDP印章", "GDP Stamp", "SSR", { atkPct: 0.12, treasury: 0.12 }, { name: ["盖章生效", "Approved"], desc: ["每次命中额外获得少量国库资金。", "Each hit earns a little treasury."], flag: "treasuryOnHit" }),
  W("cheese", "阿尔卑斯奶酪锤", "Alpine Cheese Hammer", "SSR", { atkPct: 0.14, stun: 0.1 }),
  W("pizza", "意大利披萨飞盘", "Pizza Frisbee", "SR", { atkPct: 0.08, combo: 0.14 }),
  W("watch", "瑞士机械手表", "Swiss Watch", "UR", { counter: 0.12, cdr: 0.12, atkPct: 0.1 }),
  W("briefcase", "华尔街公文包", "Wall Street Briefcase", "UR", { crit: 0.1, critDmg: 0.35, treasury: 0.1 }),
  W("cone", "巨型交通锥", "Giant Traffic Cone", "R", { defPct: 0.1, counter: 0.06 }),
  W("hsrsword", "高铁巨剑", "Bullet-Train Greatsword", "UR", { atkPct: 0.18, spdPct: 0.18 }),
  W("boomerang", "信用卡回旋镖", "Credit-Card Boomerang", "SSR", { lifesteal: 0.08, combo: 0.08, atkPct: 0.08 }),
  W("baguette", "冻结的法棍面包", "Frozen Baguette", "SR", { stun: 0.07, crit: 0.06, atkPct: 0.06 }),
  W("dish", "卫星天线", "Satellite Dish", "SR", { acc: 0.2, crit: 0.05 }),
  W("globe", "巨型地球仪", "Giant Globe", "LR", { atkPct: 0.3, critDmg: 0.3 }, { name: ["环球打击", "Global Strike"], desc: ["攻击 15% 概率对全体造成 160% 伤害。", "15% on attack: 160% to all enemies."], triggers: [{ on: "attack", chance: 0.15, fx: [{ k: "dmg", mult: 1.6, aoe: true }] }] }),
  W("gavel", "联合国议事锤", "UN Gavel", "UR", { stun: 0.12, atkPct: 0.12 }, { name: ["秩序！", "Order!"], desc: ["眩晕命中会打断 Boss 正在读条的技能。", "Stuns interrupt boss channels."] }),
  W("miniscraper", "迷你摩天大楼", "Mini Skyscraper", "SSR", { atkPct: 0.22 }),
  W("error404", "404错误代码", "Error 404", "EX", { atkPct: 0.2, crit: 0.08 }, { name: ["页面不存在", "Not Found"], desc: ["攻击 10% 概率随机触发：250% 伤害 / 30% 护盾 / 重置技能 / 25% 回血。", "10% on attack: random 250% hit / shield / reset / heal."], random: true }),
  W("ruler", "比例尺", "Map Scale Ruler", "N", { atkPct: 0.04, acc: 0.05 }),
  W("compass", "指南针飞镖", "Compass Darts", "R", { crit: 0.05, acc: 0.08 }),
  W("umbrella", "季风雨伞", "Monsoon Umbrella", "R", { dodge: 0.04, defPct: 0.05 }),
  W("piggy", "储蓄罐流星锤", "Piggy-Bank Flail", "N", { treasury: 0.05, atkPct: 0.03 }),
  W("oneSweep", "一刀切", "One Sweep", "LR", { atkPct: 0.25, combo: 0.1, crit: 0.08 }, { name: ["一刀切", "One Sweep"], desc: ["主游戏“一刀切”成就纪念武器：击杀时 30% 概率清空整波怪物。", "From the main game's ONE SWEEP: 30% on kill to wipe the wave."], triggers: [{ on: "kill", chance: 0.3, fx: [{ k: "dmg", mult: 99, aoe: true }] }] }),
  ...WEAPONS_X,
];
export const GACHA_WEAPON_IDS = WEAPONS.filter(w => w.id !== "oneSweep").map(w => w.id); // One Sweep comes only from the main-game achievement

export const SUB_POOL: Record<string, string[]> = {
  core: ["atkPct", "critDmg", "hpPct", "crit"], finance: ["treasury", "gdp", "crit"], special: ["atkPct", "hpPct", "cdr", "crit", "dodge", "treasury"],
  plaza: ["treasury", "spdPct", "gdp"], transport: ["spdPct", "dodge", "cdr"], heritage: ["hpPct", "defPct", "dr", "stunRes"],
  industry: ["atkPct", "defPct", "stun"], weapon: ["atkPct", "crit", "critDmg", "combo", "lifesteal", "stun", "acc"],
};
export const SUB_RANGE: Record<string, [number, number]> = {
  atkPct: [0.02, 0.05], hpPct: [0.02, 0.05], defPct: [0.02, 0.05], spdPct: [0.015, 0.04], crit: [0.01, 0.03], critDmg: [0.03, 0.08],
  dodge: [0.008, 0.02], cdr: [0.01, 0.025], dr: [0.008, 0.02], stunRes: [0.02, 0.05], treasury: [0.03, 0.07], gdp: [0.02, 0.05],
  combo: [0.01, 0.025], lifesteal: [0.006, 0.015], stun: [0.008, 0.02], acc: [0.02, 0.05], counter: [0.01, 0.025],
};

// ---------------- monsters (15) ----------------
export type MonTrait = "none" | "dodge" | "regen" | "armor" | "fast" | "enrage" | "shield" | "thorns" | "split";
export interface MonsterDef { id: string; name: [string, string]; shape: string; color: string; trait: MonTrait; hp: number; atk: number; def: number; spd: number }
const M = (id: string, zh: string, en: string, shape: string, color: string, trait: MonTrait, hp = 1, atk = 1, def = 1, spd = 1): MonsterDef => ({ id, name: [zh, en], shape, color, trait, hp, atk, def, spd });
export const MONSTERS: MonsterDef[] = [
  M("ghost", "失业率幽灵", "Unemployment Ghost", "ghost", "#cfd8ff", "dodge", 0.8, 1, 0.6),
  M("slime", "通货膨胀史莱姆", "Inflation Slime", "slime", "#7bffb0", "enrage", 1.1, 0.9),
  M("bubble", "房地产泡泡怪", "Housing Bubble", "bubble", "#ffc6f5", "split", 1.4, 0.7, 0.4),
  M("imp", "偷税漏税小鬼", "Tax-Dodge Imp", "imp", "#ff9a5c", "fast", 0.7, 1, 0.8, 1.5),
  M("jam", "堵车怪", "Traffic Jam", "car", "#ff5c6a", "armor", 1.5, 0.8, 2, 0.7),
  M("vendor", "流动摊贩怪", "Pop-up Vendor", "cart", "#ffd36b", "fast", 0.9, 0.9, 1, 1.3),
  M("card", "巨型信用卡", "Giant Credit Card", "card", "#6bb6ff", "thorns", 1, 1.1, 1.2),
  M("deficit", "预算赤字恶魔", "Budget-Deficit Demon", "imp", "#c04bff", "regen", 1.2, 1.2),
  M("office", "会走路的写字楼", "Walking Office Tower", "building", "#9fb6d1", "armor", 1.8, 0.9, 2.2, 0.8),
  M("printer", "疯狂印钞机", "Money Printer Gone Mad", "machine", "#58d68d", "enrage", 1.2, 1.1),
  M("bear", "熊市大熊", "Bear Market", "bear", "#b08458", "none", 1.6, 1.3, 1.2, 0.8),
  M("tariff", "关税砖墙", "Tariff Wall", "wall", "#c9714e", "shield", 2, 0.6, 2.5, 0.6),
  M("fx", "汇率陀螺", "Exchange-Rate Spinner", "top", "#5ee3e3", "dodge", 0.9, 1.1, 0.8, 1.2),
  M("alarm", "加班闹钟", "Overtime Alarm Clock", "clock", "#ffef5c", "fast", 0.8, 1.1, 0.8, 1.6),
  M("balloon", "物价气球", "Price Balloon", "balloon", "#ff7aa8", "regen", 1.3, 0.8, 0.6),
  ...MONSTERS_X,
];

// ---------------- bosses (10) ----------------
export type BossMove = { type: "slam" | "barrage" | "channel" | "jab"; name: [string, string]; mult: number; hits?: number };
export interface BossDef { id: string; name: [string, string]; kind: "city" | "regional"; shape: string; color: string; trait: string; traitDesc: [string, string]; hp: number; atk: number; def: number; moves: BossMove[]; country: string }
export const BOSSES: BossDef[] = [
  { id: "shanghai", name: ["上海", "Shanghai"], kind: "city", shape: "shanghai", color: "#ff6b9a", country: "CHN", trait: "shield", traitDesc: ["高额护盾与经济技能", "Big shields and money skills"], hp: 1.1, atk: 1, def: 1.1,
    moves: [{ type: "jab", name: ["陆家嘴拳", "Lujiazui jab"], mult: 1 }, { type: "slam", name: ["外滩冲击", "Bund Impact"], mult: 3.2 }, { type: "channel", name: ["金融风暴", "Financial Storm"], mult: 4.5 }, { type: "barrage", name: ["摩天楼防御", "Skyscraper Guard"], mult: 0.7, hits: 4 }] },
  { id: "tokyo", name: ["东京", "Tokyo"], kind: "city", shape: "tokyo", color: "#ff4d4d", country: "JPN", trait: "fast", traitDesc: ["攻击速度极高", "Extremely fast"], hp: 1.35, atk: 1.25, def: 0.9,
    moves: [{ type: "jab", name: ["山手线", "Yamanote jab"], mult: 0.8 }, { type: "barrage", name: ["高峰期冲刺", "Rush-Hour Sprint"], mult: 0.6, hits: 6 }, { type: "barrage", name: ["轨道连击", "Rail Combo"], mult: 0.7, hits: 5 }, { type: "slam", name: ["新干线", "Shinkansen"], mult: 2.6 }] },
  { id: "newyork", name: ["纽约", "New York City"], kind: "city", shape: "skyline", color: "#ffd24d", country: "USA", trait: "crit", traitDesc: ["高暴击伤害", "Huge crits"], hp: 1, atk: 1.15, def: 1,
    moves: [{ type: "jab", name: ["出租车", "Yellow cab"], mult: 1 }, { type: "slam", name: ["华尔街暴击", "Wall Street Crit"], mult: 4 }, { type: "slam", name: ["曼哈顿重击", "Manhattan Smash"], mult: 3.4 }, { type: "barrage", name: ["地铁连撞", "Subway Rush"], mult: 0.8, hits: 3 }] },
  { id: "hongkong", name: ["香港", "Hong Kong"], kind: "city", shape: "hongkong", color: "#ff8f3d", country: "CHN", trait: "dodge", traitDesc: ["高闪避与连续攻击", "High dodge, rapid hits"], hp: 0.95, atk: 1, def: 0.9,
    moves: [{ type: "jab", name: ["叮叮车", "Ding-ding tram"], mult: 0.9 }, { type: "barrage", name: ["港口贸易", "Harbour Trade"], mult: 0.65, hits: 5 }, { type: "channel", name: ["高密度防御", "High-Density Guard"], mult: 3.6 }, { type: "slam", name: ["维港烟花", "Harbour Fireworks"], mult: 2.8 }] },
  { id: "dubai", name: ["迪拜", "Dubai"], kind: "city", shape: "dubai", color: "#e8c66b", country: "ARE", trait: "shield", traitDesc: ["沙漠护盾与高空打击", "Desert shields, sky strikes"], hp: 1.05, atk: 1.05, def: 1,
    moves: [{ type: "jab", name: ["沙丘车", "Dune buggy"], mult: 1 }, { type: "slam", name: ["棕榈岛", "Palm Island"], mult: 3 }, { type: "barrage", name: ["沙尘暴", "Sandstorm"], mult: 0.6, hits: 5 }, { type: "channel", name: ["黄金热浪", "Golden Heatwave"], mult: 4 }] },
  { id: "siberia", name: ["西伯利亚", "Siberia"], kind: "regional", shape: "siberia", color: "#9ad7ff", country: "RUS", trait: "control", traitDesc: ["控制能力强", "Strong crowd control"], hp: 1.4, atk: 1, def: 1.2,
    moves: [{ type: "jab", name: ["冻土拳", "Permafrost jab"], mult: 1 }, { type: "channel", name: ["极寒风暴", "Polar Storm"], mult: 3.8 }, { type: "slam", name: ["冻土护盾", "Permafrost Shield"], mult: 2.4 }, { type: "barrage", name: ["暴风雪", "Blizzard"], mult: 0.6, hits: 5 }] },
  { id: "texas", name: ["得克萨斯州", "Texas"], kind: "regional", shape: "texas", color: "#ff9d5c", country: "USA", trait: "tank", traitDesc: ["高生命值与高单次伤害", "Huge HP and big single hits"], hp: 1.6, atk: 1.2, def: 1.1,
    moves: [{ type: "jab", name: ["套索", "Lasso"], mult: 1.1 }, { type: "slam", name: ["巨型牛仔帽", "Giant Stetson"], mult: 4.2 }, { type: "channel", name: ["能源爆发", "Energy Boom"], mult: 4.6 }, { type: "slam", name: ["长角牛冲锋", "Longhorn Charge"], mult: 3 }] },
  { id: "hainan", name: ["海南", "Hainan"], kind: "regional", shape: "hainan", color: "#5cffb0", country: "CHN", trait: "regen", traitDesc: ["范围攻击与持续恢复", "Area attacks and regeneration"], hp: 1.1, atk: 0.95, def: 1,
    moves: [{ type: "jab", name: ["海浪", "Wave"], mult: 1 }, { type: "barrage", name: ["椰子雨", "Coconut Rain"], mult: 0.55, hits: 7 }, { type: "channel", name: ["热带风暴", "Tropical Storm"], mult: 3.8 }, { type: "slam", name: ["火山口", "Crater"], mult: 2.5 }] },
  { id: "maryland", name: ["马里兰州", "Maryland"], kind: "regional", shape: "maryland", color: "#ff5c5c", country: "USA", trait: "counter", traitDesc: ["高反击", "Heavy counters"], hp: 1.2, atk: 1, def: 1.1,
    moves: [{ type: "jab", name: ["蓝蟹钳", "Blue-crab pinch"], mult: 1 }, { type: "barrage", name: ["蓝蟹夹击", "Blue-Crab Pincers"], mult: 0.75, hits: 4 }, { type: "channel", name: ["切萨皮克护盾", "Chesapeake Shield"], mult: 3.2 }, { type: "slam", name: ["老湾钳击", "Old Bay Crush"], mult: 2.8 }] },
  { id: "bavaria", name: ["巴伐利亚", "Bavaria"], kind: "regional", shape: "bavaria", color: "#6bb6ff", country: "DEU", trait: "armor", traitDesc: ["高防御，攻击精准", "High armour, precise hits"], hp: 1.35, atk: 1.05, def: 1.4,
    moves: [{ type: "jab", name: ["椒盐卷饼", "Pretzel jab"], mult: 1 }, { type: "slam", name: ["阿尔卑斯滚石", "Alpine Rockfall"], mult: 3.2 }, { type: "barrage", name: ["工程精度", "Engineering Precision"], mult: 0.7, hits: 5 }, { type: "channel", name: ["城堡要塞", "Castle Fortress"], mult: 3.6 }] },
  ...BOSSES_X,
];

export const RIVAL_LINES: [string, string][] = [
  ["等等，你从哪冒出来的？！", "Wait, where did YOU come from?!"], ["我只是去喝了杯咖啡……", "I only went for a coffee…"],
  ["这一定是统计口径的问题。", "Must be a statistical error."], ["我要重新计算一下汇率。", "Let me recalculate the exchange rate."],
  ["没关系，我们是长期投资者。", "Fine. We're long-term investors."], ["谁动了我的排名？", "Who moved my ranking?"],
  ["我要申请复核！", "I demand a recount!"], ["好吧，下季度见。", "OK. See you next quarter."],
  ["小国家，大野心！", "Small country, big ambitions!"], ["经济学家没预测到这个。", "No economist predicted this."],
];
export const COSMETICS: { id: string; name: [string, string]; cost: number }[] = [
  { id: "suit", name: ["西装", "Suit"], cost: 20 }, { id: "crown", name: ["王冠", "Crown"], cost: 60 }, { id: "hardhat", name: ["工程安全帽", "Hard hat"], cost: 15 },
  { id: "cowboy", name: ["牛仔帽", "Cowboy hat"], cost: 25 }, { id: "ski", name: ["滑雪装备", "Ski goggles"], cost: 25 }, { id: "shades", name: ["金色墨镜", "Gold shades"], cost: 40 },
  { id: "astronaut", name: ["宇航服头盔", "Astronaut helmet"], cost: 80 }, { id: "pizzahat", name: ["巨型披萨帽", "Giant pizza hat"], cost: 30 },
];
