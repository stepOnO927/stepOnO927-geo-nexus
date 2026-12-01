// UPDATE II content: city characters, ancient civilisations, bonds, skill trees,
// summon units and multi-phase bosses. Every entry is executed by war.ts.
import { CITY_X, CITY_NAME_X } from "./content3";
import { CITY_Y, CITY_NAME_Y } from "./content6";
import type { Rarity, Grade } from "./config";
import type { Effect, Mods, AnimStyle } from "./content";

// ---------------- extra effect kinds (war.ts) ----------------
export type Fx = Effect
  | { k: "summonUnit"; unit: string; n: number; dur: number }
  | { k: "teamShield"; pct: number; dur: number; front?: boolean }
  | { k: "teamHeal"; pct: number }
  | { k: "teamBuff"; stat: string; add: number; dur: number; front?: boolean }
  | { k: "zone"; kind: "heal" | "burn"; r: number; dur: number; pct: number; energy?: number }
  | { k: "redirect"; n: number; dur: number }
  | { k: "dash"; hits: number; mult: number }
  | { k: "markBack"; dur: number }
  | { k: "invuln"; dur: number; lowest?: boolean }
  | { k: "supply" }
  | { k: "volley"; n: number; mult: number }
  | { k: "relocate"; dur: number }
  | { k: "reform" } | { k: "gadget" } | { k: "salvage"; n: number } | { k: "civEnergy"; n: number } | { k: "civEcho"; scale: number } | { k: "resetAlly" } | { k: "resetTeam" }
  | { k: "randomPick" }                                             // Las Vegas: one of 4 guaranteed-value effects
  | { k: "allyBuff"; buffs: [string, number][]; dur: number }       // one random ally
  | { k: "allyShield"; pct: number; dur: number };                  // the lowest-HP ally

// ---------------- summon units ----------------
export interface UnitDef { id: string; name: [string, string]; body: "owner" | "nauru" | "robot" | "tbm" | "tower" | "drone" | "legion" | "elephant" | "cavalry" | "ship" | "caravan" | "building" | "crab" | "train";
  hpPct: number; atkPct: number; spd: number; melee: boolean; moveSpeed: number; range: number; behaviour?: "charge" | "static" | "pass"; stun?: number; heal?: number }
export const UNITS: Record<string, UnitDef> = {
  miniNauru: { id: "miniNauru", name: ["迷你瑙鲁", "Mini Nauru"], body: "nauru", hpPct: 0.22, atkPct: 0.32, spd: 1.2, melee: false, moveSpeed: 120, range: 900 },
  islandFort: { id: "islandFort", name: ["移动岛屿堡垒", "Mobile Island Fortress"], body: "nauru", hpPct: 1.2, atkPct: 0.8, spd: 0.8, melee: false, moveSpeed: 40, range: 900 },
  robot: { id: "robot", name: ["机械臂", "Robot arm"], body: "robot", hpPct: 0.3, atkPct: 0.45, spd: 2, melee: false, moveSpeed: 90, range: 900 },
  tbm: { id: "tbm", name: ["盾构机", "Tunnel borer"], body: "tbm", hpPct: 0.6, atkPct: 0.9, spd: 1.5, melee: true, moveSpeed: 110, range: 70 },
  tower: { id: "tower", name: ["临时防御塔", "Pop-up tower"], body: "tower", hpPct: 0.5, atkPct: 0.5, spd: 1.2, melee: false, moveSpeed: 0, range: 900, behaviour: "static" },
  drone: { id: "drone", name: ["集装箱无人机", "Container drone"], body: "drone", hpPct: 0.25, atkPct: 0.5, spd: 1.1, melee: false, moveSpeed: 150, range: 900 },
  legion: { id: "legion", name: ["罗马军团兵", "Legionary"], body: "legion", hpPct: 0.5, atkPct: 0.5, spd: 1, melee: true, moveSpeed: 100, range: 70 },
  elephant: { id: "elephant", name: ["卡通战象", "War elephant"], body: "elephant", hpPct: 2, atkPct: 1.6, spd: 0, melee: true, moveSpeed: 260, range: 60, behaviour: "pass", stun: 1.2 },
  cavalry: { id: "cavalry", name: ["骑兵", "Cavalry"], body: "cavalry", hpPct: 0.6, atkPct: 0.9, spd: 0, melee: true, moveSpeed: 300, range: 60, behaviour: "charge" },
  heavyCav: { id: "heavyCav", name: ["重装骑兵", "Heavy cavalry"], body: "cavalry", hpPct: 1, atkPct: 1.6, spd: 0, melee: true, moveSpeed: 220, range: 60, behaviour: "charge", stun: 0.8 },
  ship: { id: "ship", name: ["宝船", "Treasure ship"], body: "ship", hpPct: 1.5, atkPct: 0.6, spd: 0.8, melee: false, moveSpeed: 30, range: 900, heal: 0.02 },
  caravan: { id: "caravan", name: ["商队", "Caravan"], body: "caravan", hpPct: 0.8, atkPct: 0, spd: 0, melee: false, moveSpeed: 120, range: 0, behaviour: "pass" },
  building: { id: "building", name: ["防御摩天楼", "Guard tower"], body: "building", hpPct: 0.12, atkPct: 0.2, spd: 0.6, melee: false, moveSpeed: 0, range: 900, behaviour: "static" },
  crab: { id: "crab", name: ["蓝蟹", "Blue crab"], body: "crab", hpPct: 0.06, atkPct: 0.35, spd: 1, melee: true, moveSpeed: 90, range: 60 },
  train: { id: "train", name: ["卡通列车", "Cartoon train"], body: "train", hpPct: 1, atkPct: 1.2, spd: 0, melee: true, moveSpeed: 520, range: 40, behaviour: "pass" },
  kangaroo: { id: "kangaroo", name: ["袋鼠助手", "Kangaroo helper"], body: "kangaroo" as any, hpPct: 0.4, atkPct: 0.8, spd: 1.2, melee: true, moveSpeed: 180, range: 60 },
  islet: { id: "islet", name: ["小岛助手", "Islet helper"], body: "nauru", hpPct: 0.3, atkPct: 0.35, spd: 1.2, melee: false, moveSpeed: 100, range: 900 },
  penguin: { id: "penguin", name: ["企鹅助手", "Penguin helper"], body: "penguin" as any, hpPct: 0.3, atkPct: 0.5, spd: 1.3, melee: true, moveSpeed: 160, range: 60 },
  crabAlly: { id: "crabAlly", name: ["蓝蟹助手", "Blue-crab helper"], body: "crab", hpPct: 0.2, atkPct: 0.45, spd: 1.2, melee: true, moveSpeed: 120, range: 60 },
  car: { id: "car", name: ["卡通汽车", "Cartoon car"], body: "train", hpPct: 0.4, atkPct: 0.7, spd: 0, melee: true, moveSpeed: 340, range: 40, behaviour: "pass" },
};

// ---------------- skill trees ----------------
// A node grants a mechanic flag (read by war.ts) and/or extra stats/effects.
export interface TreeNode { lv: 10 | 25 | 50 | 75 | 100; name: [string, string]; desc: [string, string]; flag?: string; mods?: Mods; addFx?: { on: "active" | "ult" | "start" | "kill" | "dodge" | "every"; fx: Fx[]; every?: number } }
export interface Route { id: string; name: [string, string]; nodes: TreeNode[] }
const N = (lv: TreeNode["lv"], zh: string, en: string, dzh: string, den: string, o: Partial<TreeNode> = {}): TreeNode => ({ lv, name: [zh, en], desc: [dzh, den], ...o });

/** Signature routes (hand-designed for the characters named in the spec). */
export const SIGNATURE: Record<string, Route[]> = {
  NRU: [
    { id: "swarm", name: ["小岛奇兵", "Island Swarm"], nodes: [
      N(10, "海岛求生", "Island Survival", "受到致命伤害前钻入地下 2 秒（不可被选中）并回复 20% 生命，每场 1 次。", "Before a lethal hit, burrow for 2 s (untargetable) and heal 20%. Once per battle.", { flag: "burrow" }),
      N(25, "小岛奇兵！！！", "Island Troopers!!!", "主动技能改为召唤 3 个有手有脚的迷你瑙鲁，它们会走位、挥手并发射瑙鲁国旗子弹，存在 12 秒。", "Active now summons 3 mini-Naurus with arms and legs that walk, wave and fire Nauru-flag bullets for 12 s.", { flag: "islandTroopers", addFx: { on: "active", fx: [{ k: "summonUnit", unit: "miniNauru", n: 3, dur: 12 }] } }),
      N(50, "全民出动", "Everybody Out", "迷你瑙鲁获得协同攻击（本体命中时一起开火）与反击能力。", "Mini-Naurus volley when Nauru hits and can counter-attack.", { flag: "swarmSync" }),
      N(75, "太平洋小岛联盟", "Pacific Island League", "每有一名海岛国家队友，召唤数 +1（最多 +2）。", "+1 summon per island-nation teammate (max +2).", { flag: "pacificLeague" }),
      N(100, "小岛奇兵总司令", "Commander of Island Troopers", "终极技能召唤移动岛屿堡垒，并召唤一整支迷你瑙鲁小队（5 个）。", "Ultimate summons a Mobile Island Fortress plus a full squad of 5 mini-Naurus.", { addFx: { on: "ult", fx: [{ k: "summonUnit", unit: "islandFort", n: 1, dur: 15 }, { k: "summonUnit", unit: "miniNauru", n: 5, dur: 15 }] } }),
    ] },
    { id: "phosphate", name: ["资源经济", "Resource Economy"], nodes: [
      N(10, "磷矿精选", "Graded Phosphate", "击杀掉落 +25% 国库。", "+25% treasury from kills.", { mods: { treasury: 0.25 } }),
      N(25, "磷矿雨", "Phosphate Rain", "主动技能额外向全体敌人投掷 4 颗磷矿弹。", "Active also lobs 4 phosphate shells at all enemies.", { addFx: { on: "active", fx: [{ k: "volley", n: 4, mult: 0.7 }] } }),
      N(50, "主权信托", "Sovereign Trust", "GDP 增长 +30%，攻击质量 +10%。", "+30% GDP growth, +10% attack quality.", { mods: { gdp: 0.3, quality: 0.1 } }),
      N(75, "资源联盟", "Resource Pact", "全队国库收益 +10%。", "+10% treasury for the whole team.", { flag: "teamTreasury" }),
      N(100, "转型完成", "Transition Complete", "终极技能后 10 秒内全队攻击 +35%。", "After the ultimate, team attack +35% for 10 s.", { addFx: { on: "ult", fx: [{ k: "teamBuff", stat: "atkPct", add: 0.35, dur: 10 }] } }),
    ] },
    { id: "underground", name: ["地下生存", "Underground Survival"], nodes: [
      N(10, "海岛求生", "Island Survival", "受到致命伤害前钻入地下 2 秒并回复 20% 生命，每场 1 次。", "Burrow before a lethal hit (once).", { flag: "burrow" }),
      N(25, "矿道", "Mine Tunnels", "防御 +30%，伤害减免 +8%。", "+30% defense, +8% damage reduction.", { mods: { defPct: 0.3, dr: 0.08 } }),
      N(50, "二次钻地", "Second Burrow", "钻地每场可触发 2 次。", "Burrow can trigger twice per battle.", { flag: "burrow2" }),
      N(75, "地下突袭", "Tunnel Ambush", "钻地结束时对全体敌人造成 250% 伤害。", "Leaving the burrow deals 250% to all enemies.", { flag: "burrowBlast" }),
      N(100, "地心堡垒", "Core Bunker", "生命 +40%，每 20 秒获得 25% 护盾。", "+40% HP; 25% shield every 20 s.", { mods: { hpPct: 0.4 }, addFx: { on: "every", every: 20, fx: [{ k: "shield", pct: 0.25, dur: 8 }] } }),
    ] },
  ],
  ITA: [
    { id: "kicks", name: ["连续飞踢", "Kick Chain"], nodes: [
      N(10, "靴尖", "Toe Cap", "连击 +8%。", "+8% combo.", { mods: { combo: 0.08 } }),
      N(25, "飞踢冲刺", "Flying Dash", "主动技能变为冲到敌人面前连踢 5 次再跳回原位。", "Active becomes a dash: 5 kicks in the enemy's face, then hop back.", { addFx: { on: "active", fx: [{ k: "dash", hits: 5, mult: 0.8 }] } }),
      N(50, "踢不停", "Can't Stop Kicking", "飞踢击杀敌人时立即重置主动技能（每 6 秒最多一次）。", "Kills during a dash reset the active (max once per 6 s).", { flag: "kickReset" }),
      N(75, "古今罗马", "Rome Then and Now", "与罗马帝国同场时，飞踢附带军团协同打击。", "With the Roman Empire assisting, dashes trigger legion strikes.", { flag: "romeKick" }),
      N(100, "靴子风暴", "Boot Storm", "终极技能改为对每个敌人各冲踢 3 次。", "Ultimate: 3 dash-kicks on every enemy.", { addFx: { on: "ult", fx: [{ k: "dash", hits: 9, mult: 0.9 }] } }),
    ] },
    { id: "pizza", name: ["披萨弹幕", "Pizza Barrage"], nodes: [
      N(10, "热披萨", "Hot Slice", "攻速 +10%。", "+10% attack speed.", { mods: { spdPct: 0.1 } }),
      N(25, "披萨飞盘", "Pizza Frisbee", "普通攻击变为旋转披萨飞盘，可弹射命中 3 个目标。", "Basic attacks become spinning frisbees that bounce through 3 targets.", { flag: "frisbee" }),
      N(50, "加料", "Extra Toppings", "每次披萨命中有 20% 概率施加 3 秒灼烧。", "20% chance per frisbee hit to burn 3 s.", { flag: "pizzaBurn" }),
      N(75, "地中海回旋", "Mediterranean Return", "飞盘飞回时再命中一次。", "Frisbees hit again on the way back.", { flag: "boomerang" }),
      N(100, "披萨风暴 MAX", "Pizza Storm MAX", "终极技能额外发射 12 个飞盘。", "Ultimate also throws 12 frisbees.", { addFx: { on: "ult", fx: [{ k: "volley", n: 12, mult: 0.8 }] } }),
    ] },
  ],
  LIE: [
    { id: "evade", name: ["极限闪避", "Extreme Evasion"], nodes: [
      N(10, "阿尔卑斯残影", "Alpine Afterimage", "闪避 +6%。", "+6% dodge.", { mods: { dodge: 0.06 } }),
      N(25, "敌人失去目标", "Target Lost", "闪避成功后立即反击一发高质量子弹（攻击质量 ×1.5）。", "After a dodge, fire one high-quality bullet (quality ×1.5).", { flag: "dodgeShot" }),
      N(50, "隐形富豪", "Invisible Billionaire", "连续闪避 3 次后进入 2 秒隐身（不可被选中）。", "3 dodges in a row: 2 s invisibility.", { flag: "vanish" }),
      N(75, "微型国家联盟", "Microstate League", "微型国家队友闪避时，你也会协同开火。", "When a microstate ally dodges, you fire too.", { flag: "microSync" }),
      N(100, "袖珍经济巨兽", "Pocket Economic Titan", "终极期间所有闪避反击必定暴击。", "During the ultimate, dodge-counters always crit.", { flag: "titan" }),
    ] },
    { id: "sniper", name: ["精准旗帜狙击", "Flag Sniper"], nodes: [
      N(10, "瞄准镜", "Scope", "命中 +15%。", "+15% accuracy.", { mods: { acc: 0.15 } }),
      N(25, "穿甲旗", "Piercing Flag", "子弹贯穿 1 个额外敌人。", "Bullets pierce one extra enemy.", { flag: "pierce" }),
      N(50, "一击脱离", "Hit and Fade", "每第 4 发子弹造成 300% 伤害。", "Every 4th bullet deals 300%.", { flag: "fourth" }),
      N(75, "高空观测", "Overwatch", "优先攻击正在蓄力的敌人，命中可打断。", "Prioritises charging enemies; hits interrupt.", { flag: "interruptShots" }),
      N(100, "旗帜终结", "Final Flag", "终极技能追加一发 900% 的狙击旗。", "Ultimate adds a 900% sniper flag.", { addFx: { on: "ult", fx: [{ k: "dmg", mult: 9 }] } }),
    ] },
    { id: "lfin", name: ["金融辅助", "Finance Support"], nodes: [
      N(10, "信托", "Trust", "国库收益 +20%。", "+20% treasury.", { mods: { treasury: 0.2 } }),
      N(25, "袖珍金融", "Pocket Finance", "每 15 秒为生命最低的队友提供 20% 护盾。", "Every 15 s shield the lowest ally for 20%.", { addFx: { on: "every", every: 15, fx: [{ k: "allyShield", pct: 0.2, dur: 6 }] } }),
      N(50, "资本流动", "Capital Flow", "全队能量回复 +20%。", "+20% team energy regeneration.", { flag: "teamEnergy" }),
      N(75, "避险资产", "Safe Haven", "全队伤害减免 +5%。", "+5% team damage reduction.", { flag: "teamDR" }),
      N(100, "隐藏账本", "Second Ledger", "终极技能为全队提供 30% 护盾。", "Ultimate shields the team for 30%.", { addFx: { on: "ult", fx: [{ k: "teamShield", pct: 0.3, dur: 8 }] } }),
    ] },
  ],
  CHE: [
    { id: "mech", name: ["机械反击", "Clockwork Counter"], nodes: [
      N(10, "擒纵机构", "Escapement", "反击 +8%。", "+8% counter.", { mods: { counter: 0.08 } }),
      N(25, "延迟追踪", "Delayed Tracker", "反击变为延迟追踪弹（必中）。", "Counters become delayed homing shots that can't be dodged.", { flag: "homingCounter" }),
      N(50, "精准计时", "Perfect Timing", "受到攻击后 0.5 秒内反击伤害 ×2。", "Counters within 0.5 s of being hit deal ×2.", { flag: "timedCounter" }),
      N(75, "陀飞轮", "Tourbillon", "冷却缩减 +10%。", "+10% cooldown reduction.", { mods: { cdr: 0.1 } }),
      N(100, "万年历", "Perpetual Calendar", "终极技能时长内所有队友受到攻击都会触发你的反击。", "During the ultimate, any ally being hit triggers your counter.", { flag: "teamCounter" }),
    ] },
    { id: "guard", name: ["全队保护", "Team Protection"], nodes: [
      N(10, "保险柜", "Vault", "护盾强度 +20%。", "+20% shield strength.", { mods: { shieldPow: 0.2 } }),
      N(25, "共享保险柜", "Shared Vault", "主动技能的护盾也给予全队 50%。", "Active shield also applies 50% to the team.", { addFx: { on: "active", fx: [{ k: "teamShield", pct: 0.25, dur: 8 }] } }),
      N(50, "中立区", "Neutral Zone", "队友生命低于 30% 时自动为其加 20% 护盾（每 12 秒）。", "Auto-shield allies below 30% HP (every 12 s).", { flag: "guardAlly" }),
      N(75, "阿尔卑斯掩体", "Alpine Bunker", "全队伤害减免 +6%。", "+6% team damage reduction.", { flag: "teamDR" }),
      N(100, "永久中立", "Perpetual Neutrality", "终极技能使全队 2 秒无敌。", "Ultimate makes the team invulnerable for 2 s.", { addFx: { on: "ult", fx: [{ k: "invuln", dur: 2 }] } }),
    ] },
  ],
  CHL: [
    { id: "elastic", name: ["弹性身体", "Elastic Body"], nodes: [
      N(10, "伸缩", "Stretch", "闪避 +5%。", "+5% dodge.", { mods: { dodge: 0.05 } }),
      N(25, "面条弹射", "Noodle Bounce", "子弹命中后弹射到第二个敌人。", "Bullets bounce to a second enemy.", { flag: "bounce" }),
      N(50, "超长抽击", "Extra-Long Lash", "主动技能对所有敌人生效。", "Active hits every enemy.", { flag: "chileAoe" }),
      N(75, "安第斯回弹", "Andean Rebound", "闪避后 2 秒内攻速 +40%。", "+40% speed for 2 s after dodging.", { addFx: { on: "dodge", fx: [{ k: "buff", stat: "spdPct", add: 0.4, dur: 2 }] } }),
      N(100, "4300 公里", "4,300 Kilometres", "终极技能命中所有敌人 3 次。", "Ultimate hits every enemy three times.", { addFx: { on: "ult", fx: [{ k: "volley", n: 9, mult: 1 }] } }),
    ] },
    { id: "terrain", name: ["狭长地形控制", "Long-Terrain Control"], nodes: [
      N(10, "峡谷", "Canyon", "眩晕 +5%。", "+5% stun.", { mods: { stun: 0.05 } }),
      N(25, "地形推挤", "Terrain Shove", "命中会把近战敌人推后 40 像素。", "Hits push melee enemies back 40 px.", { flag: "knockback" }),
      N(50, "阿塔卡马", "Atacama", "主动技能生成灼烧区域。", "Active leaves a burning zone.", { addFx: { on: "active", fx: [{ k: "zone", kind: "burn", r: 120, dur: 6, pct: 0.3 }] } }),
      N(75, "冰川", "Glacier", "眩晕持续时间 +30%（仍受递减规则约束）。", "+30% stun duration (still subject to diminishing returns).", { flag: "longStun" }),
      N(100, "安第斯长城", "Andean Wall", "终极技能后 6 秒内敌方近战无法接近（被推回）。", "After the ultimate, melee enemies are held back for 6 s.", { flag: "holdBack" }),
    ] },
  ],
  SGP: [
    { id: "trade", name: ["贸易辅助", "Trade Support"], nodes: [
      N(10, "转口贸易", "Entrepôt", "国库收益 +15%。", "+15% treasury.", { mods: { treasury: 0.15 } }),
      N(25, "马六甲补给", "Malacca Supply", "每 12 秒为全队投放一次补给（随机：治疗/能量/护盾）。", "Every 12 s drop team supplies (heal/energy/shield).", { addFx: { on: "every", every: 12, fx: [{ k: "supply" }] } }),
      N(50, "资本流动", "Capital Flow", "全队能量回复 +20%。", "+20% team energy regeneration.", { flag: "teamEnergy" }),
      N(75, "全球金融中心", "Global Hub", "金融中心羁绊的护盾费用减半。", "Halves the Finance Hub bond's shield cost.", { flag: "cheapShield" }),
      N(100, "自由港 MAX", "Free Port MAX", "终极技能同时重置全队主动技能。", "Ultimate resets every ally's active.", { flag: "teamReset" }),
    ] },
    { id: "port", name: ["港口召唤", "Port Summons"], nodes: [
      N(10, "起重机", "Crane", "攻击 +10%。", "+10% attack.", { mods: { atkPct: 0.1 } }),
      N(25, "集装箱无人机", "Container Drones", "主动技能召唤 2 架集装箱无人机（10 秒）。", "Active summons 2 container drones (10 s).", { addFx: { on: "active", fx: [{ k: "summonUnit", unit: "drone", n: 2, dur: 10 }] } }),
      N(50, "自动化码头", "Automated Terminal", "召唤物攻速 +30%。", "+30% summon attack speed.", { flag: "summonSpeed" }),
      N(75, "工业网络", "Industrial Network", "召唤物继承你 30% 的装备属性。", "Summons inherit 30% of your gear stats.", { flag: "inheritGear" }),
      N(100, "超级港", "Megaport", "终极技能召唤 5 架无人机。", "Ultimate summons 5 drones.", { addFx: { on: "ult", fx: [{ k: "summonUnit", unit: "drone", n: 5, dur: 12 }] } }),
    ] },
  ],
  CHN: [
    { id: "build", name: ["工程召唤", "Engineering Summons"], nodes: [
      N(10, "钢筋", "Rebar", "防御 +15%。", "+15% defense.", { mods: { defPct: 0.15 } }),
      N(25, "临时防御塔", "Pop-up Towers", "主动技能额外建造 2 座临时防御塔（12 秒）。", "Active builds 2 pop-up towers (12 s).", { addFx: { on: "active", fx: [{ k: "summonUnit", unit: "tower", n: 2, dur: 12 }] } }),
      N(50, "盾构机", "Tunnel Borers", "终极技能召唤 2 台盾构机。", "Ultimate summons 2 tunnel borers.", { addFx: { on: "ult", fx: [{ k: "summonUnit", unit: "tbm", n: 2, dur: 10 }] } }),
      N(75, "汉唐盛世", "Han–Tang Heritage", "与大汉/大唐同场时召唤物获得 +30% 攻击。", "With Han/Tang assisting, summons get +30% attack.", { flag: "heritage" }),
      N(100, "超级工程 MAX", "Mega Project MAX", "防御塔可同时存在 4 座，且塔会治疗附近队友。", "Up to 4 towers; towers heal nearby allies.", { flag: "megaTower" }),
    ] },
    { id: "infra", name: ["基础设施协同", "Infrastructure Synergy"], nodes: [
      N(10, "高铁", "High-Speed Rail", "攻速 +8%。", "+8% speed.", { mods: { spdPct: 0.08 } }),
      N(25, "电网", "Power Grid", "全队能量回复 +15%。", "+15% team energy regeneration.", { flag: "teamEnergy" }),
      N(50, "物流", "Logistics", "每 15 秒全队回复 8% 生命。", "Team heals 8% every 15 s.", { addFx: { on: "every", every: 15, fx: [{ k: "teamHeal", pct: 0.08 }] } }),
      N(75, "城市群", "City Cluster", "城市建设对全队加成 +20%。", "+20% city bonuses for the team.", { mods: { cityPow: 0.2 } }),
      N(100, "基建狂魔", "Infrastructure Maniac", "终极技能为全队提供 30% 护盾与 20% 攻击。", "Ultimate: team 30% shield and +20% attack.", { addFx: { on: "ult", fx: [{ k: "teamShield", pct: 0.3, dur: 10 }, { k: "teamBuff", stat: "atkPct", add: 0.2, dur: 10 }] } }),
    ] },
  ],
};

/** Templates for everyone else: each grants real mechanics; every character gets two that fit its build. */
export const TEMPLATES: Record<string, Route> = {
  barrage: { id: "barrage", name: ["弹幕", "Barrage"], nodes: [
    N(10, "快手", "Quick Hands", "攻速 +8%。", "+8% speed.", { mods: { spdPct: 0.08 } }),
    N(25, "双发", "Double Tap", "普通攻击额外发射 1 发子弹（60% 伤害）。", "Basic attacks fire 1 extra bullet (60%).", { flag: "extraBullet" }),
    N(50, "技能回响", "Skill Echo", "主动技能 1 秒后以 50% 效果重复一次。", "Active repeats at 50% after 1 s.", { flag: "skillEcho" }),
    N(75, "弹幕网", "Bullet Web", "子弹贯穿 1 个额外敌人。", "Bullets pierce one extra enemy.", { flag: "pierce" }),
    N(100, "觉醒·弹幕", "Awakened Barrage", "终极技能追加 10 发子弹。", "Ultimate adds 10 bullets.", { addFx: { on: "ult", fx: [{ k: "volley", n: 10, mult: 0.8 }] } }),
  ] },
  guardian: { id: "guardian", name: ["守护", "Guardian"], nodes: [
    N(10, "厚皮", "Thick Skin", "生命 +12%。", "+12% HP.", { mods: { hpPct: 0.12 } }),
    N(25, "嘲讽", "Taunt", "主动技能使敌人 4 秒内优先攻击你。", "Active draws enemy fire for 4 s.", { flag: "taunt" }),
    N(50, "援护", "Cover", "队友生命低于 30% 时为其加护盾（每 12 秒）。", "Shield allies below 30% (every 12 s).", { flag: "guardAlly" }),
    N(75, "坚守", "Hold the Line", "全队伤害减免 +4%。", "+4% team damage reduction.", { flag: "teamDR" }),
    N(100, "觉醒·堡垒", "Awakened Bastion", "终极技能为全队提供 30% 护盾。", "Ultimate shields the team for 30%.", { addFx: { on: "ult", fx: [{ k: "teamShield", pct: 0.3, dur: 8 }] } }),
  ] },
  economy: { id: "economy", name: ["经济", "Economy"], nodes: [
    N(10, "账本", "Ledger", "国库收益 +15%。", "+15% treasury.", { mods: { treasury: 0.15 } }),
    N(25, "红利", "Dividend", "击杀时 15% 概率掉落双倍资金。", "15% chance of double loot on kills.", { flag: "dividend" }),
    N(50, "资本流动", "Capital Flow", "全队能量回复 +15%。", "+15% team energy regeneration.", { flag: "teamEnergy" }),
    N(75, "增长引擎", "Growth Engine", "GDP 增长 +25%。", "+25% GDP growth.", { mods: { gdp: 0.25 } }),
    N(100, "觉醒·繁荣", "Awakened Boom", "终极技能后 10 秒内全队攻击 +25%。", "Team +25% attack for 10 s after the ultimate.", { addFx: { on: "ult", fx: [{ k: "teamBuff", stat: "atkPct", add: 0.25, dur: 10 }] } }),
  ] },
  control: { id: "control", name: ["控制", "Control"], nodes: [
    N(10, "绊脚", "Trip", "眩晕 +5%。", "+5% stun.", { mods: { stun: 0.05 } }),
    N(25, "打断", "Interrupt", "攻击优先蓄力中的敌人，命中可打断。", "Targets charging enemies first; hits interrupt.", { flag: "interruptShots" }),
    N(50, "击退", "Knockback", "命中把近战敌人推后 40 像素。", "Hits push melee enemies back 40 px.", { flag: "knockback" }),
    N(75, "冰冻区", "Freeze Field", "主动技能留下 6 秒灼烧区域。", "Active leaves a 6 s burning field.", { addFx: { on: "active", fx: [{ k: "zone", kind: "burn", r: 110, dur: 6, pct: 0.25 }] } }),
    N(100, "觉醒·禁锢", "Awakened Lockdown", "终极技能必定眩晕所有敌人 2 秒（受递减规则约束）。", "Ultimate stuns all enemies 2 s (DR applies).", { addFx: { on: "ult", fx: [{ k: "dmg", mult: 1, aoe: true, stunChance: 1, stunDur: 2 }] } }),
  ] },
  sustain: { id: "sustain", name: ["续航", "Sustain"], nodes: [
    N(10, "回复", "Recovery", "吸血 +4%。", "+4% lifesteal.", { mods: { lifesteal: 0.04 } }),
    N(25, "治疗光环", "Healing Aura", "每 12 秒全队回复 6% 生命。", "Team heals 6% every 12 s.", { addFx: { on: "every", every: 12, fx: [{ k: "teamHeal", pct: 0.06 }] } }),
    N(50, "温泉", "Hot Spring", "主动技能生成治疗区域。", "Active creates a healing zone.", { addFx: { on: "active", fx: [{ k: "zone", kind: "heal", r: 140, dur: 6, pct: 0.03, energy: 4 }] } }),
    N(75, "净化", "Purify", "终极技能净化全队。", "Ultimate cleanses the team.", { flag: "teamCleanse" }),
    N(100, "觉醒·复苏", "Awakened Revival", "首次有队友倒下时，以 30% 生命复活（每场 1 次）。", "The first ally to fall revives at 30% (once).", { flag: "revive" }),
  ] },
  summoner: { id: "summoner", name: ["召唤", "Summoner"], nodes: [
    N(10, "号召", "Rally", "攻击 +6%。", "+6% attack.", { mods: { atkPct: 0.06 } }),
    N(25, "机械助手", "Robot Helper", "主动技能召唤 1 个机械臂（10 秒）。", "Active summons a robot arm (10 s).", { addFx: { on: "active", fx: [{ k: "summonUnit", unit: "robot", n: 1, dur: 10 }] } }),
    N(50, "工业网络", "Industrial Network", "召唤物继承你 30% 的装备属性。", "Summons inherit 30% of your gear stats.", { flag: "inheritGear" }),
    N(75, "加速生产", "Rush Order", "召唤物攻速 +30%。", "+30% summon attack speed.", { flag: "summonSpeed" }),
    N(100, "觉醒·流水线", "Awakened Assembly", "终极技能召唤 3 个机械臂。", "Ultimate summons 3 robot arms.", { addFx: { on: "ult", fx: [{ k: "summonUnit", unit: "robot", n: 3, dur: 12 }] } }),
  ] },
  evasion: { id: "evasion", name: ["闪避反击", "Evasion"], nodes: [
    N(10, "灵巧", "Nimble", "闪避 +5%。", "+5% dodge.", { mods: { dodge: 0.05 } }),
    N(25, "闪避射击", "Dodge Shot", "闪避后立即反击一发高质量子弹。", "After a dodge, fire a high-quality bullet.", { flag: "dodgeShot" }),
    N(50, "残影", "Afterimage", "闪避后 2 秒内攻速 +30%。", "+30% speed for 2 s after dodging.", { addFx: { on: "dodge", fx: [{ k: "buff", stat: "spdPct", add: 0.3, dur: 2 }] } }),
    N(75, "微型国家联盟", "Microstate League", "微型国家队友闪避时你也协同开火。", "Fire when a microstate ally dodges.", { flag: "microSync" }),
    N(100, "觉醒·无影", "Awakened Phantom", "终极技能 4 秒内闪避 +30%（受软上限约束）。", "Ultimate: +30% dodge for 4 s (soft-capped).", { addFx: { on: "ult", fx: [{ k: "buff", stat: "dodge", add: 0.3, dur: 4 }] } }),
  ] },
  crit: { id: "crit", name: ["暴击", "Precision"], nodes: [
    N(10, "瞄准", "Aim", "暴击 +5%。", "+5% crit.", { mods: { crit: 0.05 } }),
    N(25, "要害", "Weak Spot", "每第 4 发子弹造成 300% 伤害。", "Every 4th bullet deals 300%.", { flag: "fourth" }),
    N(50, "破甲", "Armour Break", "攻击质量 +15%（提高破甲与暴伤）。", "+15% attack quality (more armour pen and crit damage).", { mods: { quality: 0.15 } }),
    N(75, "致命节奏", "Lethal Rhythm", "暴击后 2 秒内暴击伤害 +40%。", "+40% crit damage for 2 s after a crit.", { flag: "critRhythm" }),
    N(100, "觉醒·一击", "Awakened Strike", "终极技能追加一发 800% 的巨型国旗弹。", "Ultimate adds a giant 800% flag bullet.", { addFx: { on: "ult", fx: [{ k: "dmg", mult: 8 }] } }),
  ] },
};
export const BUILD_TEMPLATES: Record<string, [string, string]> = {
  economy: ["economy", "summoner"], sustain: ["sustain", "guardian"], skill: ["barrage", "control"], counter: ["guardian", "evasion"], combo: ["barrage", "crit"],
  dodge: ["evasion", "crit"], tank: ["guardian", "sustain"], summoner: ["summoner", "barrage"], control: ["control", "guardian"], crit: ["crit", "barrage"], speed: ["barrage", "summoner"], scaling: ["crit", "economy"],
};

// ---------------- special city characters ----------------
export interface CityCharDef { id: string; rarity: Rarity; title: [string, string]; role: [string, string]; build: string; emblem: "flag" | "original"; flag?: string; color: string; glyph: string;
  hp: number; def: number; extra: Mods; grade: { atk: Grade; hp: Grade; def: Grade; spd: Grade };
  passive: { name: [string, string]; desc: [string, string]; mods?: Mods; flag?: string };
  active: { name: [string, string]; desc: [string, string]; cd: number; fx: Fx[] }; ult: { name: [string, string]; desc: [string, string]; fx: Fx[] }; anim: AnimStyle; boss?: string }
export const CITY_CHARS: CityCharDef[] = [
  ...(CITY_X as CityCharDef[]),
  ...(CITY_Y as CityCharDef[]),
  { id: "C_SHA", rarity: "LR", title: ["东方金融城", "Finance City of the East"], role: ["金融护盾 · 贸易 · 摩天楼连击", "Finance shields · trade · tower combos"], build: "tank", emblem: "original", color: "#ff6b9a", glyph: "沪", boss: "shanghai",
    hp: 170, def: 9, extra: { combo: 0.1 }, grade: { atk: "A", hp: "S", def: "A", spd: "B" },
    passive: { name: ["国际金融中心", "Global Finance Centre"], desc: ["击杀收益的 5% 转化为全队护盾。", "5% of kill loot becomes team shields."], flag: "lootShield" },
    active: { name: ["陆家嘴防御阵列", "Lujiazui Defense Array"], desc: ["召唤 3 座摩天楼防御塔（10 秒）。", "Summon 3 skyscraper guard towers (10 s)."], cd: 14, fx: [{ k: "summonUnit", unit: "tower", n: 3, dur: 10 }] },
    ult: { name: ["东方明珠超级信号", "Pearl Tower Signal"], desc: ["全队攻击 +30%、连击 +15%，8 秒。", "Team +30% attack, +15% combo for 8 s."], fx: [{ k: "teamBuff", stat: "atkPct", add: 0.3, dur: 8 }, { k: "teamBuff", stat: "combo", add: 0.15, dur: 8 }] }, anim: "stomp" },
  { id: "C_TYO", rarity: "LR", title: ["轨道之城", "City of Rails"], role: ["高速轨道攻击", "High-speed rail attacks"], build: "speed", emblem: "original", color: "#ff4d4d", glyph: "東", boss: "tokyo",
    hp: 140, def: 7, extra: { combo: 0.12, acc: 1.1 }, grade: { atk: "A", hp: "B", def: "C", spd: "SS" },
    passive: { name: ["轨道网络", "Rail Network"], desc: ["攻速 +15%。", "+15% attack speed."], mods: { spdPct: 0.15 } },
    active: { name: ["山手线循环", "Yamanote Loop"], desc: ["依次攻击所有敌人 2 轮。", "Strike every enemy twice in sequence."], cd: 10, fx: [{ k: "volley", n: 8, mult: 0.7 }] },
    ult: { name: ["早高峰！！！", "RUSH HOUR!!!"], desc: ["5 列卡通列车冲过战场。", "Five cartoon trains charge through."], fx: [{ k: "summonUnit", unit: "train", n: 5, dur: 4 }] }, anim: "dash" },
  { id: "C_NYC", rarity: "LR", title: ["不夜城", "The City That Never Sleeps"], role: ["高质量暴击", "High-quality crits"], build: "crit", emblem: "original", color: "#ffd24d", glyph: "NY", boss: "newyork",
    hp: 150, def: 8, extra: { crit: 0.15, critDmg: 1.9 }, grade: { atk: "S", hp: "B", def: "C", spd: "B" },
    passive: { name: ["华尔街", "Wall Street"], desc: ["暴击 +15%，暴击伤害 +40%。", "+15% crit, +40% crit damage."] },
    active: { name: ["曼哈顿冲击", "Manhattan Impact"], desc: ["3 发 220% 摩天楼冲击。", "Three 220% skyscraper impacts."], cd: 12, fx: [{ k: "dmg", mult: 2.2, hits: 3 }] },
    ult: { name: ["纽交所开盘", "Opening Bell"], desc: ["8 秒内暴击率 +40%。", "+40% crit for 8 s."], fx: [{ k: "buff", stat: "crit", add: 0.4, dur: 8 }, { k: "buff", stat: "critDmg", add: 0.5, dur: 8 }] }, anim: "stomp" },
  { id: "C_HKG", rarity: "UR", title: ["东方之珠", "Pearl of the Orient"], role: ["闪避 · 金融辅助", "Dodge · finance support"], build: "dodge", emblem: "flag", flag: "hk", color: "#ff8f3d", glyph: "港", boss: "hongkong",
    hp: 130, def: 7, extra: { dodge: 0.15 }, grade: { atk: "A", hp: "C", def: "C", spd: "A" },
    passive: { name: ["密集都市", "Dense City"], desc: ["闪避 +15%，全队国库 +10%。", "+15% dodge, +10% team treasury."], flag: "teamTreasury" },
    active: { name: ["维多利亚港", "Victoria Harbour"], desc: ["全队闪避 +12%，6 秒。", "Team +12% dodge for 6 s."], cd: 13, fx: [{ k: "teamBuff", stat: "dodge", add: 0.12, dur: 6 }] },
    ult: { name: ["金融通道", "Finance Channel"], desc: ["全队能量 +30，护盾 15%。", "Team +30 energy and 15% shield."], fx: [{ k: "supply" }, { k: "teamShield", pct: 0.15, dur: 6 }] }, anim: "dash" },
  { id: "C_DXB", rarity: "LR", title: ["天际线大师", "Skyline Master"], role: ["地标装备强化", "Landmark empowerment"], build: "crit", emblem: "original", color: "#e8c66b", glyph: "迪", boss: "dubai",
    hp: 150, def: 8, extra: {}, grade: { atk: "S", hp: "A", def: "B", spd: "B" },
    passive: { name: ["超级工程", "Mega Engineering"], desc: ["自身装备的地标主属性 +30%。", "+30% main stats from own landmarks."], flag: "landmarkBoost" },
    active: { name: ["高空冲击", "Sky Strike"], desc: ["400% 高空冲击。", "400% sky strike."], cd: 12, fx: [{ k: "dmg", mult: 4 }] },
    ult: { name: ["天际线超载", "Skyline Overload"], desc: ["10 秒内地标特效触发率翻倍，攻击 +25%。", "Doubles landmark proc rates and +25% attack for 10 s."], fx: [{ k: "buff", stat: "procx", add: 1, dur: 10 }, { k: "buff", stat: "atkPct", add: 0.25, dur: 10 }] }, anim: "float" },
  { id: "C_LAS", rarity: "UR", title: ["幸运霓虹", "Lucky Neon"], role: ["随机技能效果", "Random effects"], build: "crit", emblem: "original", color: "#ff5fd2", glyph: "LV",
    hp: 130, def: 7, extra: { crit: 0.08 }, grade: { atk: "A", hp: "B", def: "C", spd: "A" },
    passive: { name: ["幸运转盘", "Lucky Wheel"], desc: ["每次击杀随机获得 10–25% 增益（攻击/暴击/攻速/护盾），没有负面结果。", "Each kill: random 10–25% buff; never a penalty."], flag: "random" },
    active: { name: ["三个七", "Triple Seven"], desc: ["随机：600% 一击 / 全队护盾 20% / 全队治疗 20% / 重置技能——保底至少获得其一。", "Random: 600% hit / team 20% shield / team 20% heal / reset — always one of these."], cd: 12, fx: [{ k: "randomPick" }] },
    ult: { name: ["头奖", "Jackpot"], desc: ["依次触发全部 4 种效果。", "Triggers all four effects."], fx: [{ k: "dmg", mult: 6 }, { k: "teamShield", pct: 0.2, dur: 8 }, { k: "teamHeal", pct: 0.2 }, { k: "resetCd" }] }, anim: "spin" },
  { id: "C_VCE", rarity: "SSR", title: ["水城", "City of Canals"], role: ["改变敌人攻击路线", "Redirects enemy attacks"], build: "control", emblem: "original", color: "#5ec8e3", glyph: "威",
    hp: 135, def: 7, extra: { stunRes: 0.15 }, grade: { atk: "B", hp: "B", def: "B", spd: "B" },
    passive: { name: ["水城航道", "Canal Routes"], desc: ["每 10 秒，下一发射向队伍的敌方子弹被引入运河（落空）。", "Every 10 s the next enemy projectile is diverted into a canal (misses)."], flag: "canal" },
    active: { name: ["航道改线", "Re-route"], desc: ["接下来 6 秒内最多 4 发敌方攻击改道落空。", "Divert up to 4 enemy attacks in 6 s."], cd: 14, fx: [{ k: "redirect", n: 4, dur: 6 }] },
    ult: { name: ["贡多拉舰队", "Gondola Fleet"], desc: ["全队闪避 +20%（软上限），并转移 6 发敌方攻击。", "Team +20% dodge (soft-capped) and divert 6 attacks."], fx: [{ k: "teamBuff", stat: "dodge", add: 0.2, dur: 6 }, { k: "redirect", n: 6, dur: 6 }] }, anim: "sway" },
  { id: "C_VAT", rarity: "SSR", title: ["城中之国", "City-State"], role: ["治疗与保护", "Healing & protection"], build: "sustain", emblem: "flag", flag: "va", color: "#ffe066", glyph: "梵",
    hp: 160, def: 10, extra: {}, grade: { atk: "D", hp: "SS", def: "S", spd: "C" },
    passive: { name: ["庇护所", "Sanctuary"], desc: ["每 15 秒为生命最低的队友提供 1.5 秒无敌。", "Every 15 s the lowest ally is invulnerable for 1.5 s."], flag: "sanctuary" },
    active: { name: ["祝福", "Blessing"], desc: ["全队回复 18% 生命。", "Team heals 18%."], cd: 12, fx: [{ k: "teamHeal", pct: 0.18 }] },
    ult: { name: ["和平调停", "Peace Mediation"], desc: ["净化全队，全队 25% 护盾。", "Cleanse team, team 25% shield."], fx: [{ k: "cleanse" }, { k: "teamShield", pct: 0.25, dur: 8 }] }, anim: "float" },
  { id: "C_MFM", rarity: "SSR", title: ["好运之城", "City of Good Fortune"], role: ["随机增益与奖励倍率", "Random buffs & loot"], build: "economy", emblem: "flag", flag: "mo", color: "#3ddc97", glyph: "澳",
    hp: 125, def: 7, extra: {}, grade: { atk: "B", hp: "B", def: "C", spd: "B" },
    passive: { name: ["好运事件", "Lucky Break"], desc: ["击杀有 20% 概率额外获得建设材料（不涉及任何真实货币）。", "20% chance per kill to also drop materials (no real money)."], flag: "luckyMats", mods: { treasury: 0.15 } },
    active: { name: ["好运连连", "Streak"], desc: ["随机一名队友获得 25% 攻击与 25% 攻速，8 秒。", "A random ally gains +25% attack & speed for 8 s."], cd: 12, fx: [{ k: "allyBuff", buffs: [["atkPct", 0.25], ["spdPct", 0.25]], dur: 8 }] },
    ult: { name: ["大三元", "Big Three"], desc: ["10 秒内掉落翻倍，全队攻击 +20%。", "Double loot and team +20% attack for 10 s."], fx: [{ k: "loot", treasuryMult: 2 }, { k: "teamBuff", stat: "atkPct", add: 0.2, dur: 10 }] }, anim: "spin" },
  { id: "C_REK", rarity: "SSR", title: ["地热之城", "Geothermal City"], role: ["地热能量与恢复", "Geothermal energy & healing"], build: "sustain", emblem: "original", color: "#9ad7ff", glyph: "雷",
    hp: 140, def: 8, extra: {}, grade: { atk: "C", hp: "A", def: "B", spd: "C" },
    passive: { name: ["地热", "Geothermal"], desc: ["全队能量回复 +15%。", "+15% team energy regeneration."], flag: "teamEnergy" },
    active: { name: ["地热温泉", "Hot Spring"], desc: ["生成温泉：区域内队友每秒回复 3% 生命与 4 点能量，6 秒。", "Hot spring: allies inside heal 3%/s and gain 4 energy/s for 6 s."], cd: 13, fx: [{ k: "zone", kind: "heal", r: 160, dur: 6, pct: 0.03, energy: 4 }] },
    ult: { name: ["间歇泉", "Geyser"], desc: ["全体敌人 220% 伤害并灼烧 5 秒。", "220% to all enemies and burn 5 s."], fx: [{ k: "dmg", mult: 2.2, aoe: true }, { k: "dot", pct: 0.3, dur: 5 }] }, anim: "stomp" },
  { id: "C_MCO", rarity: "UR", title: ["赛道之城", "Circuit City"], role: ["高速闪避", "High-speed dodge"], build: "dodge", emblem: "flag", flag: "mc", color: "#ff3b3b", glyph: "摩",
    hp: 110, def: 6, extra: { dodge: 0.2 }, grade: { atk: "A", hp: "D", def: "D", spd: "SS" },
    passive: { name: ["街道赛道", "Street Circuit"], desc: ["闪避 +20%；闪避后 1.5 秒内攻速 +30%。", "+20% dodge; +30% speed for 1.5 s after dodging."], flag: "dodgeSpeed" },
    active: { name: ["发车", "Lights Out"], desc: ["全队攻速 +25%，6 秒。", "Team +25% speed for 6 s."], cd: 12, fx: [{ k: "teamBuff", stat: "spdPct", add: 0.25, dur: 6 }] },
    ult: { name: ["发夹弯", "Hairpin"], desc: ["自身 4 秒内闪避 +35%（软上限），每次闪避反击。", "+35% dodge for 4 s (soft-capped); counter every dodge."], fx: [{ k: "buff", stat: "dodge", add: 0.35, dur: 4 }, { k: "buff", stat: "dodgeCounter", add: 1, dur: 4 }] }, anim: "dash" },
  { id: "C_IST", rarity: "UR", title: ["两洲之城", "City on Two Continents"], role: ["前后排跨区协同", "Front–back synergy"], build: "skill", emblem: "original", color: "#c04bff", glyph: "伊",
    hp: 145, def: 8, extra: {}, grade: { atk: "A", hp: "A", def: "B", spd: "B" },
    passive: { name: ["博斯普鲁斯海峡", "Bosphorus"], desc: ["前排队友受到的 15% 伤害转移给后排血量最高者（连接前后排）。", "15% of front-row damage is shared to the healthiest back-row ally."], flag: "bosphorus" },
    active: { name: ["海峡渡轮", "Strait Ferry"], desc: ["前后排互换增益：前排 +20% 伤害减免，后排 +20% 攻击，6 秒。", "Front +20% DR, back +20% attack for 6 s."], cd: 13, fx: [{ k: "teamBuff", stat: "dr", add: 0.2, dur: 6, front: true }, { k: "teamBuff", stat: "atkPct", add: 0.2, dur: 6 }] },
    ult: { name: ["两洲之桥", "Bridge of Two Continents"], desc: ["前排与后排同时发动一次联合齐射（每名队友 2 发 150%）。", "Front and back fire a joint volley (2×150% per ally)."], fx: [{ k: "volley", n: 10, mult: 1.5 }] }, anim: "sway" },
];

// ---------------- ancient civilisations ----------------
export interface CivDef { id: string; rarity: Rarity; name: [string, string]; era: [string, string]; emblem: string; color: string;
  passive: { name: [string, string]; desc: [string, string]; flag: string };
  skill: { name: [string, string]; desc: [string, string]; fx: Fx[]; cost: number };
  summon: string; awaken: { name: [string, string]; desc: [string, string]; flag: string };
  bond?: { with: string[]; name: [string, string]; desc: [string, string]; flag: string } }
const civ = (id: string, rarity: Rarity, zh: string, en: string, eraZh: string, eraEn: string, emblem: string, color: string, p: CivDef["passive"], s: CivDef["skill"], summon: string, aw: CivDef["awaken"], bond?: CivDef["bond"]): CivDef => ({ id, rarity, name: [zh, en], era: [eraZh, eraEn], emblem, color, passive: p, skill: s, summon, awaken: aw, bond });
export const CIVS: CivDef[] = [
  civ("ROM", "LR", "罗马帝国", "Roman Empire", "疆域图：公元 100 年", "Map: AD 100", "SPQR", "#b22222",
    { name: ["军团协同", "Legion Coordination"], desc: ["2 秒内有 3 名队友命中时，召唤 1 名军团兵协同反击。", "When 3 allies land hits within 2 s, a legionary joins the counter-attack."], flag: "legionSync" },
    { name: ["SPQR", "SPQR"], desc: ["召唤军团盾阵：前排获得 35% 护盾与 +20% 伤害减免 6 秒，并召唤 3 名军团兵。", "Shield wall: front row 35% shield and +20% DR for 6 s; 3 legionaries."], fx: [{ k: "teamShield", pct: 0.35, dur: 6, front: true }, { k: "teamBuff", stat: "dr", add: 0.2, dur: 6, front: true }, { k: "summonUnit", unit: "legion", n: 3, dur: 12 }], cost: 100 }, "legion",
    { name: ["龟甲阵", "Testudo"], desc: ["觉醒：盾阵期间前排免疫眩晕。", "Awakened: front row immune to stun during the wall."], flag: "testudo" },
    { with: ["ITA"], name: ["古今罗马", "Rome Then and Now"], desc: ["与意大利同场：每 18 秒意大利与军团发动联合冲锋（600%）。", "With Italy: joint charge every 18 s (600%)."], flag: "bondRome" }),
  civ("CAR", "UR", "迦太基", "Carthage", "疆域图：公元前 300 年", "Map: 300 BC", "♆", "#7b3fbf",
    { name: ["海上贸易", "Maritime Trade"], desc: ["国库收益 +15%。", "+15% treasury."], flag: "carTrade" },
    { name: ["汉尼拔来了！", "Hannibal Is Coming!"], desc: ["卡通战象从侧翼冲过战场，撞击所有敌人并打断技能。", "A cartoon war elephant charges in from the flank, hitting every enemy and interrupting skills."], fx: [{ k: "summonUnit", unit: "elephant", n: 1, dur: 5 }], cost: 100 }, "elephant",
    { name: ["阿尔卑斯象队", "Alpine Herd"], desc: ["觉醒：战象数量 +1。", "Awakened: +1 elephant."], flag: "twoElephants" }),
  civ("KHW", "SSR", "花剌子模", "Khwarazm", "疆域图：1200 年", "Map: 1200", "☾", "#d98b2b",
    { name: ["商队补给", "Caravan Supply"], desc: ["每 15 秒一支商队穿过战场，为生命最低的队友补给（治疗/能量/护盾）。", "Every 15 s a caravan crosses and resupplies the lowest ally."], flag: "caravan" },
    { name: ["丝路商队", "Silk Road Caravan"], desc: ["全队补给一次，并召唤商队。", "Supply the whole team and send a caravan."], fx: [{ k: "supply" }, { k: "summonUnit", unit: "caravan", n: 1, dur: 6 }], cost: 80 }, "caravan",
    { name: ["绿洲", "Oasis"], desc: ["觉醒：补给间隔缩短为 10 秒。", "Awakened: supply every 10 s."], flag: "fastCaravan" }),
  civ("HAN", "LR", "大汉", "Han Dynasty", "疆域图：公元前 1 年", "Map: 1 BC", "汉", "#c0392b",
    { name: ["标记", "Mark"], desc: ["每 10 秒标记敌方后排：被标记者受到伤害 +25%。", "Every 10 s mark the enemy back row: +25% damage taken."], flag: "markBack" },
    { name: ["汉家铁骑", "Han Iron Cavalry"], desc: ["召唤 4 名骑兵冲向敌方后排，并标记后排 8 秒。", "4 cavalry charge the enemy back row and mark it for 8 s."], fx: [{ k: "summonUnit", unit: "cavalry", n: 4, dur: 4 }, { k: "markBack", dur: 8 }], cost: 100 }, "cavalry",
    { name: ["丝路都护", "Protectorate"], desc: ["觉醒：骑兵冲锋附带眩晕。", "Awakened: cavalry charges stun."], flag: "hanStun" },
    { with: ["CHN"], name: ["汉唐盛世", "Han–Tang Heritage"], desc: ["与中国同场：每 20 秒发动历史传承齐射，并使全队控制抗性 +20%。", "With China: heritage volley every 20 s; team +20% stun resist."], flag: "bondHan" }),
  civ("TANG", "LR", "大唐", "Tang Dynasty", "疆域图：800 年", "Map: AD 800", "唐", "#e67e22",
    { name: ["万国来朝", "Myriad Nations"], desc: ["队伍中每有一个不同大洲的角色，全队获得一种加成（攻击/暴击/攻速/伤害减免/吸血/冷却）。", "Each distinct continent in the team unlocks one team bonus."], flag: "tangContinents" },
    { name: ["长安盛会", "Chang'an Festival"], desc: ["全队获得与大洲数量相同层数的 8% 攻击加成，持续 8 秒。", "Team +8% attack per distinct continent for 8 s."], fx: [{ k: "teamBuff", stat: "atkPct", add: 0.08, dur: 8 }], cost: 90 }, "cavalry",
    { name: ["丝路之盛", "Silk Road Zenith"], desc: ["觉醒：大洲加成翻倍。", "Awakened: continent bonuses doubled."], flag: "tangDouble" },
    { with: ["CHN"], name: ["汉唐盛世", "Han–Tang Heritage"], desc: ["与中国同场：每 20 秒发动历史传承齐射。", "With China: heritage volley every 20 s."], flag: "bondHan" }),
  civ("BYZ", "UR", "拜占庭帝国", "Byzantine Empire", "疆域图：1000 年", "Map: AD 1000", "☧", "#8e44ad",
    { name: ["城墙", "The Walls"], desc: ["全队总生命低于 40% 时召唤多层城墙（全队 30% 护盾），30 秒冷却。", "Below 40% team HP: layered walls (team 30% shield), 30 s cooldown."], flag: "walls" },
    { name: ["狄奥多西城墙", "Theodosian Walls"], desc: ["全队 3 层护盾（共 45%）。", "Team triple shield (45%)."], fx: [{ k: "teamShield", pct: 0.45, dur: 10 }], cost: 100 }, "legion",
    { name: ["希腊火", "Greek Fire"], desc: ["觉醒：城墙出现时对全体敌人施加灼烧。", "Awakened: walls also burn all enemies."], flag: "greekFire" }),
  civ("MAC", "UR", "马其顿帝国", "Macedonian Empire", "疆域图：公元前 323 年", "Map: 323 BC", "✹", "#f1c40f",
    { name: ["长矛方阵", "Sarissa Phalanx"], desc: ["前排伤害减免 +10%；前排所有角色集中攻击同一目标时伤害 +15%。", "Front row +10% DR; +15% damage when the front row focuses one target."], flag: "phalanx" },
    { name: ["方阵推进", "Phalanx Advance"], desc: ["前排 8 秒伤害减免 +25%、攻击 +25%。", "Front row +25% DR and +25% attack for 8 s."], fx: [{ k: "teamBuff", stat: "dr", add: 0.25, dur: 8, front: true }, { k: "teamBuff", stat: "atkPct", add: 0.25, dur: 8, front: true }], cost: 90 }, "legion",
    { name: ["伙友骑兵", "Companion Cavalry"], desc: ["觉醒：技能额外召唤 2 名骑兵。", "Awakened: skill adds 2 cavalry."], flag: "companions" }),
  civ("SAS", "SSR", "萨珊波斯", "Sasanian Empire", "疆域图：600 年", "Map: AD 600", "❂", "#16a085",
    { name: ["重骑传统", "Cataphract Tradition"], desc: ["暴击伤害 +20%。", "+20% crit damage."], flag: "sasCrit" },
    { name: ["帝国重骑", "Imperial Cataphracts"], desc: ["召唤 2 名重装骑兵冲锋并制造 4 秒破绽（敌人受到伤害 +30%）。", "2 cataphracts charge, opening a 4 s weakness (+30% damage taken)."], fx: [{ k: "summonUnit", unit: "heavyCav", n: 2, dur: 4 }], cost: 100 }, "heavyCav",
    { name: ["萨珊宝库", "Royal Treasury"], desc: ["觉醒：破绽期间全队暴击 +15%。", "Awakened: team +15% crit during the weakness."], flag: "sasAwaken" }),
  civ("EGY", "UR", "古埃及", "Ancient Egypt", "疆域图：公元前 1500 年", "Map: 1500 BC", "☥", "#e1b12c",
    { name: ["法老庇护", "Pharaoh's Shelter"], desc: ["队友生命低于 30% 时获得 30% 护盾（每人 20 秒冷却）。", "Allies below 30% get a 30% shield (20 s per ally)."], flag: "pharaoh" },
    { name: ["古代遗迹", "Ancient Monument"], desc: ["生命最低的队友 2.5 秒无敌并回复 30%。", "Lowest ally: 2.5 s invulnerable, heal 30%."], fx: [{ k: "invuln", dur: 2.5, lowest: true }], cost: 80 }, "legion",
    { name: ["尼罗河", "The Nile"], desc: ["觉醒：庇护同时治疗 15%。", "Awakened: shelter also heals 15%."], flag: "nile" }),
  civ("MON", "LR", "蒙古帝国", "Mongol Empire", "疆域图：1279 年", "Map: 1279", "☰", "#2980b9",
    { name: ["草原机动", "Steppe Mobility"], desc: ["队伍受到的范围伤害 -30%（攻击后快速变换站位）。", "Team takes 30% less area damage (repositioning after attacks)."], flag: "steppe" },
    { name: ["草原疾驰", "Steppe Gallop"], desc: ["骑射齐射 16 支箭，并使全队 4 秒内对范围技能完全闪避。", "16-arrow horse-archer volley; team dodges area attacks for 4 s."], fx: [{ k: "volley", n: 16, mult: 0.6 }, { k: "relocate", dur: 4 }], cost: 100 }, "cavalry",
    { name: ["驿站", "Yam Relays"], desc: ["觉醒：全队能量回复 +20%。", "Awakened: +20% team energy regen."], flag: "yam" }),
  civ("MING", "UR", "大明", "Ming Dynasty", "疆域图：1500 年", "Map: 1500", "明", "#c0392b",
    { name: ["朝贡贸易", "Tribute Trade"], desc: ["国库收益 +20%。", "+20% treasury."], flag: "mingTrade" },
    { name: ["郑和船队", "Zheng He's Fleet"], desc: ["召唤宝船：每秒治疗全队 2% 并开炮，12 秒。", "Treasure ship heals team 2%/s and fires cannons for 12 s."], fx: [{ k: "summonUnit", unit: "ship", n: 1, dur: 12 }], cost: 100 }, "ship",
    { name: ["七下西洋", "Seven Voyages"], desc: ["觉醒：宝船数量 +1。", "Awakened: +1 ship."], flag: "twoShips" }),
  civ("INC", "SSR", "印加帝国", "Inca Empire", "疆域图：1500 年", "Map: 1500", "☀", "#d35400",
    { name: ["安第斯道路", "Andean Roads"], desc: ["队友生命低于 25% 时退到后排安全位置 3 秒（敌人改攻他人），每人 15 秒冷却。", "Allies under 25% HP fall back for 3 s (enemies retarget), 15 s per ally."], flag: "incaRoads" },
    { name: ["信使", "Chasqui"], desc: ["全队攻速 +25%，6 秒。", "Team +25% speed for 6 s."], fx: [{ k: "teamBuff", stat: "spdPct", add: 0.25, dur: 6 }], cost: 80 }, "caravan",
    { name: ["奇普", "Quipu"], desc: ["觉醒：技能同时回复全队 15 能量。", "Awakened: skill also gives team 15 energy."], flag: "quipu" }),
  civ("AZT", "SSR", "阿兹特克", "Aztec Empire", "疆域图：1500 年", "Map: 1500", "✺", "#27ae60",
    { name: ["太阳历", "Sun Calendar"], desc: ["击杀为文明能量额外 +8。", "+8 civ energy per kill."], flag: "aztKills" },
    { name: ["太阳祭坛", "Sun Altar"], desc: ["范围能量波：对全体敌人造成 350% 伤害。", "Energy wave: 350% to every enemy."], fx: [{ k: "dmg", mult: 3.5, aoe: true }], cost: 100 }, "legion",
    { name: ["第五太阳", "Fifth Sun"], desc: ["觉醒：能量波附带 1 秒眩晕。", "Awakened: wave stuns 1 s."], flag: "fifthSun" }),
  civ("XIA", "SSR", "西夏", "Western Xia", "疆域图：1100 年", "Map: 1100", "夏", "#7f8c8d",
    { name: ["铁鹞子", "Iron Sparrowhawks"], desc: ["前排防御 +15%。", "Front row +15% defense."], flag: "xiaDef" },
    { name: ["铁骑突击", "Armoured Charge"], desc: ["召唤 2 名重装骑兵冲锋并眩晕。", "Two armoured cavalry charge and stun."], fx: [{ k: "summonUnit", unit: "heavyCav", n: 2, dur: 4 }], cost: 90 }, "heavyCav",
    { name: ["贺兰山", "Helan Mountains"], desc: ["觉醒：前排伤害减免 +8%。", "Awakened: front row +8% DR."], flag: "helan" }),
  civ("ABB", "SSR", "阿拔斯王朝", "Abbasid Caliphate", "疆域图：800 年", "Map: AD 800", "✦", "#2c3e50",
    { name: ["智慧宫", "House of Wisdom"], desc: ["敌人每重复使用同一种攻击，全队对该攻击的伤害减免 +10%（最多 30%）。", "Each repeat of the same enemy attack gives +10% DR against it (max 30%)."], flag: "wisdom" },
    { name: ["翻译运动", "Translation Movement"], desc: ["全队冷却缩减 +20%，并重置全队主动技能。", "Team +20% CDR and reset every active."], fx: [{ k: "teamBuff", stat: "cdr", add: 0.2, dur: 8 }, { k: "resetCd" }], cost: 100 }, "caravan",
    { name: ["巴格达", "Baghdad"], desc: ["觉醒：智慧宫上限 45%。", "Awakened: wisdom cap 45%."], flag: "baghdad" }),
  civ("DAL", "SR", "大理国", "Dali Kingdom", "疆域：数据集未收录", "Map: not in dataset", "理", "#1abc9c",
    { name: ["苍山洱海", "Cang Mountains & Erhai"], desc: ["全队每秒回复 0.8% 生命，控制抗性 +20%。", "Team regenerates 0.8%/s; +20% stun resistance."], flag: "daliRegen" },
    { name: ["洱海之水", "Waters of Erhai"], desc: ["生成大范围恢复区域并净化全队。", "Large healing zone and team cleanse."], fx: [{ k: "zone", kind: "heal", r: 260, dur: 8, pct: 0.025, energy: 3 }, { k: "cleanse" }], cost: 80 }, "caravan",
    { name: ["妙香佛国", "Land of Fragrance"], desc: ["觉醒：每秒回复提高到 1.2%。", "Awakened: 1.2%/s regeneration."], flag: "daliAwaken" }),
];

// ---------------- bonds (fictional game mechanics, not real-world alliances) ----------------
export interface BondDef { id: string; name: [string, string]; desc: [string, string]; need: [string, string] }
export const MICROSTATES = ["NRU", "TUV", "LIE", "VAT", "MDV", "KIR", "DMA", "C_MCO", "C_VAT", "C_MFM", "SMR", "MCO", "PLW", "MHL", "STP"];
export const MEDITERRANEAN = ["ITA", "C_VCE", "C_MCO", "C_IST", "C_VAT", "VAT", "ESP", "FRA", "TUR", "EGY", "SMR", "C_ATH", "C_ROM", "C_CAI"];
export const SILK_ROAD = ["CHN", "C_IST", "MNG", "C_SHA", "HAN", "TANG", "KHW", "SAS", "ABB", "TUR", "C_BJS", "IND"];
export const INDUSTRIAL = ["JPN", "CHN", "USA", "C_SHA", "C_TYO", "DEU", "KOR", "C_SZX", "C_DTW", "C_SAO"];
export const FINANCE = ["USA", "CHE", "SGP", "LUX", "LIE", "C_NYC", "C_HKG", "C_SHA", "C_DXB", "GBR"];
export const ISLANDS = ["NRU", "TUV", "DMA", "KIR", "MDV", "ISL", "JPN", "SGP", "C_HKG", "C_MFM", "C_REK", "PLW", "MHL", "STP", "IDN", "GBR"];
export const PACIFIC = ["NRU", "TUV", "KIR", "PLW", "MHL", "AUS", "IDN"];
export const RAIL = ["C_TYO", "C_SHA", "CHN", "JPN", "C_BOM"];
export const REVIVAL = ["C_DTW", "DEU", "C_SAO", "USA", "C_SZX"];
export const BONDS: BondDef[] = [
  { id: "micro", name: ["微型国家联盟", "Microstate League"], need: ["2 名微型国家/城市", "2 microstates"], desc: ["任一微型角色闪避成功后，其他微型角色立即协同射击。", "When a microstate dodges, the other microstates fire a coordinated shot."] },
  { id: "med", name: ["地中海联盟", "Mediterranean League"], need: ["2 名地中海角色", "2 Mediterranean characters"], desc: ["他们 30% 的远程攻击变为回旋弹，飞回时再命中一次。", "30% of their ranged shots become boomerangs that hit again on return."] },
  { id: "silk", name: ["丝绸之路", "Silk Road"], need: ["丝路角色或文明合计 3 个", "3 Silk Road characters/civs"], desc: ["每 14 秒在战场投放补给商队（治疗/能量/护盾）。", "Every 14 s a supply caravan crosses the field."] },
  { id: "industry", name: ["工业网络", "Industrial Network"], need: ["2 名工业角色", "2 industrial characters"], desc: ["全队召唤物获得召唤者 30% 的装备属性。", "Summons gain 30% of their owner's gear stats."] },
  { id: "finance", name: ["金融中心", "Finance Hub"], need: ["2 名金融角色", "2 finance characters"], desc: ["队友生命低于 30% 时，自动消耗 40 点能量为其紧急购买 30% 护盾。", "When an ally drops below 30%, spend 40 energy to buy them a 30% shield."] },
  { id: "island", name: ["海岛联盟", "Island League"], need: ["2 名海岛角色", "2 island characters"], desc: ["敌方近战需要额外接近 40 像素才能出手，且移动速度 −15%。", "Enemy melee must close an extra 40 px to attack and moves 15% slower."] },
  { id: "rome", name: ["古今罗马", "Rome Then and Now"], need: ["意大利 + 罗马帝国", "Italy + Roman Empire"], desc: ["每 18 秒意大利与军团联合冲锋（600%）。", "Every 18 s Italy and a legion charge together (600%)."] },
  { id: "hantang", name: ["汉唐盛世", "Han–Tang Heritage"], need: ["中国 + 大汉或大唐", "China + Han or Tang"], desc: ["每 20 秒历史传承齐射（12 发），全队控制抗性 +20%。", "Every 20 s a 12-shot heritage volley; team +20% stun resist."] },
  { id: "pacific", name: ["太平洋海岛联盟", "Pacific Island League"], need: ["2 名太平洋角色", "2 Pacific characters"], desc: ["每 20 秒每名太平洋角色召唤一个迷你小岛助手（10 秒）。", "Every 20 s each Pacific character summons a mini-islet helper (10 s)."] },
  { id: "landmarks", name: ["地标联盟", "Landmark League"], need: ["3 名装备了不同核心地标的角色", "3 characters with different core landmarks"], desc: ["每 20 秒发动联合建筑技能：对全体敌人造成 400% 伤害。", "Every 20 s a joint building skill deals 400% to all enemies."] },
  { id: "rail", name: ["高速交通联盟", "High-Speed Transit League"], need: ["2 名轨道角色或装备高铁的角色", "2 rail characters or HSR-equipped characters"], desc: ["每 15 秒快速换阵：生命最低的前排与生命最高的后排互换，全队 2 秒闪避 +25%。", "Every 15 s a quick re-form: the weakest front-liner swaps with the healthiest back-liner; team +25% dodge for 2 s."] },
  { id: "revival", name: ["城市复兴", "Urban Revival"], need: ["2 名工业复兴角色", "2 industrial-revival characters"], desc: ["击败机械类敌人（汽车、机器、写字楼、集装箱、服务器）时回收为友方机械臂（8 秒）。", "Defeated machine enemies (cars, machines, buildings, containers, servers) are recycled into friendly robot arms (8 s)."] },
];

// ---------------- formations ----------------
export interface Formation { id: string; name: [string, string]; rows: number[]; desc: [string, string] }
export const FORMATIONS: Formation[] = [
  { id: "2-3", name: ["2-3 标准", "2-3 Standard"], rows: [2, 3], desc: ["两名前排承伤，三名后排输出。", "Two front, three back."] },
  { id: "3-2", name: ["3-2 防御", "3-2 Defensive"], rows: [3, 2], desc: ["前排更厚，后排更安全但范围伤害更易波及前排。", "Thicker front; back is safer."] },
  { id: "1-4", name: ["1-4 单坦克", "1-4 Lone Tank"], rows: [1, 4], desc: ["一名坦克吸收所有近战攻击。", "One tank soaks all melee."] },
  { id: "1-3-1", name: ["1-3-1 包围", "1-3-1 Envelop"], rows: [1, 3, 1], desc: ["中排三人；最后一人最安全，适合治疗。", "Three in the middle; the last is safest."] },
  { id: "5", name: ["五人平行", "Line of Five"], rows: [5], desc: ["全员同排：每人都会被近战攻击，但范围伤害更分散。", "All in one row: everyone is exposed, but area attacks spread out."] },
];

// ---------------- boss phases ----------------
export type PhaseMech = "none" | "adds" | "hitShield" | "barrage" | "zone" | "lanes" | "random" | "crabs";
export interface Phase { at: number; name: [string, string]; mech: PhaseMech; moves: { type: "slam" | "barrage" | "channel" | "jab" | "volley" | "lanes"; name: [string, string]; mult: number; hits?: number }[] }
export const BOSS_PHASES: Record<string, Phase[]> = {
  shanghai: [
    { at: 1, name: ["摩天楼冲击", "Skyscraper Impact"], mech: "none", moves: [{ type: "jab", name: ["陆家嘴拳", "Lujiazui jab"], mult: 1 }, { type: "slam", name: ["摩天楼冲击", "Skyscraper Impact"], mult: 3 }] },
    { at: 0.65, name: ["防御阵列", "Defense Array"], mech: "adds", moves: [{ type: "jab", name: ["陆家嘴拳", "Lujiazui jab"], mult: 1 }, { type: "barrage", name: ["摩天楼连击", "Tower Combo"], mult: 0.7, hits: 4 }, { type: "slam", name: ["外滩冲击", "Bund Impact"], mult: 3.2 }] },
    { at: 0.3, name: ["金融风暴", "Financial Storm"], mech: "barrage", moves: [{ type: "volley", name: ["金融风暴弹幕", "Storm Barrage"], mult: 0.6, hits: 8 }, { type: "channel", name: ["金融风暴", "Financial Storm"], mult: 3.5 }, { type: "jab", name: ["陆家嘴拳", "Lujiazui jab"], mult: 1 }] },
  ],
  tokyo: [
    { at: 1, name: ["轨道攻击", "Rail Attack"], mech: "none", moves: [{ type: "jab", name: ["山手线", "Yamanote"], mult: 0.8 }, { type: "barrage", name: ["轨道连击", "Rail Combo"], mult: 0.6, hits: 5 }, { type: "slam", name: ["急刹车", "Emergency Brake"], mult: 2.8 }] },
    { at: 0.6, name: ["早高峰", "Rush Hour"], mech: "lanes", moves: [{ type: "lanes", name: ["列车冲击", "Train Rush"], mult: 3.4 }, { type: "jab", name: ["山手线", "Yamanote"], mult: 0.8 }, { type: "barrage", name: ["高峰期冲刺", "Peak Sprint"], mult: 0.55, hits: 6 }] },
    { at: 0.3, name: ["连续轨道冲击", "Rail Onslaught"], mech: "lanes", moves: [{ type: "lanes", name: ["新干线连发", "Shinkansen Volley"], mult: 3.8 }, { type: "lanes", name: ["列车冲击", "Train Rush"], mult: 3.4 }, { type: "slam", name: ["新干线", "Shinkansen"], mult: 2.6 }] },
  ],
  newyork: [
    { at: 1, name: ["高质量攻击", "Blue-Chip Strikes"], mech: "none", moves: [{ type: "jab", name: ["出租车", "Yellow cab"], mult: 1 }, { type: "slam", name: ["曼哈顿重击", "Manhattan Smash"], mult: 3.2 }] },
    { at: 0.6, name: ["市场波动", "Market Volatility"], mech: "random", moves: [{ type: "volley", name: ["抛售", "Sell-off"], mult: 0.7, hits: 6 }, { type: "slam", name: ["华尔街暴击", "Wall Street Crit"], mult: 3.6 }, { type: "barrage", name: ["地铁连撞", "Subway Rush"], mult: 0.8, hits: 3 }] },
    { at: 0.3, name: ["金融爆发", "Financial Blow-up"], mech: "none", moves: [{ type: "channel", name: ["开盘暴涨", "Opening Spike"], mult: 4.5 }, { type: "jab", name: ["出租车", "Yellow cab"], mult: 1 }, { type: "slam", name: ["华尔街暴击", "Wall Street Crit"], mult: 3.6 }] },
  ],
  hongkong: [
    { at: 1, name: ["叮叮车", "Ding-ding"], mech: "none", moves: [{ type: "jab", name: ["叮叮车", "Tram"], mult: 0.9 }, { type: "barrage", name: ["港口贸易", "Harbour Trade"], mult: 0.6, hits: 5 }] },
    { at: 0.5, name: ["高密度防御", "High-Density Guard"], mech: "hitShield", moves: [{ type: "channel", name: ["高密度防御", "High-Density Guard"], mult: 3.4 }, { type: "slam", name: ["维港烟花", "Harbour Fireworks"], mult: 2.8 }, { type: "jab", name: ["叮叮车", "Tram"], mult: 0.9 }] },
  ],
  dubai: [
    { at: 1, name: ["沙漠", "Desert"], mech: "none", moves: [{ type: "jab", name: ["沙丘车", "Dune buggy"], mult: 1 }, { type: "slam", name: ["棕榈岛", "Palm Island"], mult: 3 }] },
    { at: 0.5, name: ["黄金热浪", "Golden Heatwave"], mech: "hitShield", moves: [{ type: "barrage", name: ["沙尘暴", "Sandstorm"], mult: 0.6, hits: 5 }, { type: "channel", name: ["黄金热浪", "Golden Heatwave"], mult: 3.8 }, { type: "volley", name: ["金币雨", "Gold Rain"], mult: 0.6, hits: 6 }] },
  ],
  siberia: [
    { at: 1, name: ["冻土", "Permafrost"], mech: "none", moves: [{ type: "jab", name: ["冻土拳", "Permafrost jab"], mult: 1 }, { type: "barrage", name: ["暴风雪", "Blizzard"], mult: 0.6, hits: 5 }] },
    { at: 0.5, name: ["极寒风暴", "Polar Storm"], mech: "hitShield", moves: [{ type: "channel", name: ["极寒风暴", "Polar Storm"], mult: 3.6 }, { type: "volley", name: ["冰锥", "Icicles"], mult: 0.6, hits: 7 }, { type: "slam", name: ["冻土护盾", "Permafrost Shield"], mult: 2.4 }] },
  ],
  texas: [
    { at: 1, name: ["牛仔", "Cowboy"], mech: "none", moves: [{ type: "jab", name: ["套索", "Lasso"], mult: 1.1 }, { type: "slam", name: ["巨型牛仔帽", "Giant Stetson"], mult: 4 }] },
    { at: 0.5, name: ["能源爆发", "Energy Boom"], mech: "adds", moves: [{ type: "channel", name: ["能源爆发", "Energy Boom"], mult: 4.2 }, { type: "slam", name: ["长角牛冲锋", "Longhorn Charge"], mult: 3 }, { type: "jab", name: ["套索", "Lasso"], mult: 1.1 }] },
  ],
  hainan: [
    { at: 1, name: ["椰子投掷", "Coconut Toss"], mech: "none", moves: [{ type: "jab", name: ["椰子", "Coconut"], mult: 1 }, { type: "volley", name: ["椰子雨", "Coconut Rain"], mult: 0.5, hits: 7 }] },
    { at: 0.66, name: ["热带风暴", "Tropical Storm"], mech: "barrage", moves: [{ type: "channel", name: ["热带风暴", "Tropical Storm"], mult: 3.6 }, { type: "barrage", name: ["海浪", "Waves"], mult: 0.6, hits: 5 }] },
    { at: 0.33, name: ["恢复区域", "Recovery Zone"], mech: "zone", moves: [{ type: "volley", name: ["椰子雨", "Coconut Rain"], mult: 0.5, hits: 7 }, { type: "slam", name: ["火山口", "Crater"], mult: 2.5 }] },
  ],
  maryland: [
    { at: 1, name: ["蓝蟹攻击", "Blue-Crab Attack"], mech: "none", moves: [{ type: "jab", name: ["蓝蟹钳", "Pinch"], mult: 1 }, { type: "barrage", name: ["蓝蟹夹击", "Pincers"], mult: 0.75, hits: 4 }] },
    { at: 0.66, name: ["切萨皮克湾防御", "Chesapeake Defense"], mech: "hitShield", moves: [{ type: "channel", name: ["切萨皮克护盾", "Chesapeake Shield"], mult: 3 }, { type: "jab", name: ["蓝蟹钳", "Pinch"], mult: 1 }] },
    { at: 0.33, name: ["蓝蟹小队", "Crab Squad"], mech: "crabs", moves: [{ type: "slam", name: ["老湾钳击", "Old Bay Crush"], mult: 2.8 }, { type: "barrage", name: ["蓝蟹夹击", "Pincers"], mult: 0.75, hits: 4 }] },
  ],
  bavaria: [
    { at: 1, name: ["阿尔卑斯", "Alps"], mech: "none", moves: [{ type: "jab", name: ["椒盐卷饼", "Pretzel"], mult: 1 }, { type: "slam", name: ["阿尔卑斯滚石", "Rockfall"], mult: 3.2 }] },
    { at: 0.5, name: ["城堡要塞", "Castle Fortress"], mech: "adds", moves: [{ type: "barrage", name: ["工程精度", "Precision"], mult: 0.7, hits: 5 }, { type: "channel", name: ["城堡要塞", "Castle Fortress"], mult: 3.4 }, { type: "volley", name: ["啤酒桶", "Barrels"], mult: 0.6, hits: 6 }] },
  ],
};

export const CITY_NAME: Record<string, [string, string]> = {
  ...CITY_NAME_X,
  ...CITY_NAME_Y,
  C_SHA: ["上海", "Shanghai"], C_TYO: ["东京", "Tokyo"], C_NYC: ["纽约", "New York"], C_HKG: ["香港", "Hong Kong"], C_DXB: ["迪拜", "Dubai"], C_LAS: ["拉斯维加斯", "Las Vegas"],
  C_VCE: ["威尼斯", "Venice"], C_VAT: ["梵蒂冈城", "Vatican City"], C_MFM: ["澳门", "Macau"], C_REK: ["雷克雅未克", "Reykjavík"], C_MCO: ["摩纳哥", "Monaco"], C_IST: ["伊斯坦布尔", "Istanbul"],
};
Object.assign(BOSS_PHASES, {
  beijing: [
    { at: 1, name: ["中轴线", "Central Axis"], mech: "none", moves: [{ type: "jab", name: ["胡同拳", "Hutong jab"], mult: 1 }, { type: "slam", name: ["中轴冲击", "Axis Impact"], mult: 3 }] },
    { at: 0.6, name: ["城墙防御", "City-Wall Defence"], mech: "hitShield", moves: [{ type: "channel", name: ["万里防线", "Ten-Thousand-Li Line"], mult: 3.4 }, { type: "barrage", name: ["箭楼齐射", "Archery Towers"], mult: 0.6, hits: 5 }] },
    { at: 0.3, name: ["京城风暴", "Capital Storm"], mech: "adds", moves: [{ type: "volley", name: ["琉璃瓦弹幕", "Glazed-Tile Barrage"], mult: 0.6, hits: 7 }, { type: "slam", name: ["中轴冲击", "Axis Impact"], mult: 3.2 }] },
  ],
  shenzhen: [
    { at: 1, name: ["原型机", "Prototypes"], mech: "none", moves: [{ type: "jab", name: ["无人机", "Drone"], mult: 0.9 }, { type: "barrage", name: ["流水线", "Assembly Line"], mult: 0.6, hits: 5 }] },
    { at: 0.5, name: ["全面自动化", "Full Automation"], mech: "adds", moves: [{ type: "volley", name: ["无人机群", "Drone Swarm"], mult: 0.55, hits: 8 }, { type: "channel", name: ["系统更新", "System Update"], mult: 3.6 }] },
  ],
  chongqing: [
    { at: 1, name: ["正常城市攻击", "Street Brawl"], mech: "none", moves: [{ type: "jab", name: ["火锅勺", "Hotpot ladle"], mult: 1 }, { type: "slam", name: ["轻轨穿楼", "Train Through a Building"], mult: 2.8 }] },
    { at: 0.66, name: ["多层战斗平台", "Stacked Platforms"], mech: "lanes", moves: [{ type: "lanes", name: ["楼层坍落", "Floor Drop"], mult: 3 }, { type: "jab", name: ["火锅勺", "Hotpot ladle"], mult: 1 }] },
    { at: 0.33, name: ["改变地形高度", "Terrain Shift"], mech: "random", moves: [{ type: "lanes", name: ["8D 弹道", "8D Trajectory"], mult: 3.2 }, { type: "volley", name: ["辣椒雨", "Chili Rain"], mult: 0.55, hits: 7 }, { type: "slam", name: ["山城冲击", "Mountain-City Slam"], mult: 3 }] },
  ],
  paris: [
    { at: 1, name: ["香榭丽舍", "Champs-Élysées"], mech: "none", moves: [{ type: "jab", name: ["法棍", "Baguette"], mult: 1 }, { type: "slam", name: ["铁塔光束", "Tower Beam"], mult: 3.4 }] },
    { at: 0.5, name: ["光之城", "City of Light"], mech: "barrage", moves: [{ type: "volley", name: ["灯光秀", "Light Show"], mult: 0.6, hits: 7 }, { type: "channel", name: ["凯旋门", "Arc de Triomphe"], mult: 3.8 }] },
  ],
  london: [
    { at: 1, name: ["雾都", "The Fog"], mech: "none", moves: [{ type: "jab", name: ["雨伞", "Umbrella"], mult: 1 }, { type: "barrage", name: ["双层巴士", "Double-Decker"], mult: 0.7, hits: 4 }] },
    { at: 0.5, name: ["大本钟", "Big Ben"], mech: "hitShield", moves: [{ type: "channel", name: ["整点报时", "On the Hour"], mult: 3.6 }, { type: "slam", name: ["伦敦眼", "London Eye"], mult: 3 }] },
  ],
  cairo: [
    { at: 1, name: ["沙漠", "Desert"], mech: "none", moves: [{ type: "jab", name: ["莎草纸", "Papyrus"], mult: 1 }, { type: "slam", name: ["方尖碑", "Obelisk"], mult: 3 }] },
    { at: 0.5, name: ["沙漠屏障", "Desert Barrier"], mech: "zone", moves: [{ type: "barrage", name: ["沙暴", "Sandstorm"], mult: 0.6, hits: 5 }, { type: "channel", name: ["法老之怒", "Pharaoh's Wrath"], mult: 3.8 }] },
  ],
  istanbul: [
    { at: 1, name: ["欧洲岸", "European Shore"], mech: "none", moves: [{ type: "jab", name: ["渡轮", "Ferry"], mult: 1 }, { type: "slam", name: ["加拉塔塔", "Galata Tower"], mult: 3 }] },
    { at: 0.5, name: ["亚洲岸", "Asian Shore"], mech: "lanes", moves: [{ type: "lanes", name: ["海峡急流", "Strait Current"], mult: 3 }, { type: "volley", name: ["大巴扎", "Grand Bazaar"], mult: 0.55, hits: 7 }] },
  ],
  california: [
    { at: 1, name: ["硅谷", "Silicon Valley"], mech: "none", moves: [{ type: "jab", name: ["芯片", "Chip"], mult: 1 }, { type: "barrage", name: ["好莱坞", "Hollywood"], mult: 0.7, hits: 4 }] },
    { at: 0.6, name: ["淘金热", "Gold Rush"], mech: "adds", moves: [{ type: "volley", name: ["金块雨", "Nugget Rain"], mult: 0.55, hits: 7 }, { type: "slam", name: ["冲浪", "Surf's Up"], mult: 3 }] },
    { at: 0.3, name: ["大地震", "The Big One"], mech: "random", moves: [{ type: "channel", name: ["板块运动", "Plate Shift"], mult: 4 }, { type: "lanes", name: ["断层线", "Fault Line"], mult: 3 }] },
  ],
  hokkaido: [
    { at: 1, name: ["雪原", "Snowfield"], mech: "none", moves: [{ type: "jab", name: ["雪球", "Snowball"], mult: 1 }, { type: "barrage", name: ["暴雪", "Blizzard"], mult: 0.6, hits: 5 }] },
    { at: 0.5, name: ["流冰", "Drift Ice"], mech: "hitShield", moves: [{ type: "channel", name: ["冰雕", "Ice Sculpture"], mult: 3.6 }, { type: "lanes", name: ["流冰冲击", "Drift-Ice Ram"], mult: 3 }] },
  ],
  guangdong: [
    { at: 1, name: ["世界工厂", "Workshop of the World"], mech: "none", moves: [{ type: "jab", name: ["早茶点心", "Dim sum"], mult: 1 }, { type: "barrage", name: ["流水线", "Assembly Line"], mult: 0.6, hits: 5 }] },
    { at: 0.6, name: ["珠江口", "Pearl River Delta"], mech: "adds", moves: [{ type: "volley", name: ["集装箱雨", "Container Rain"], mult: 0.55, hits: 7 }, { type: "slam", name: ["港珠澳大桥", "Bridge Slam"], mult: 3 }] },
    { at: 0.3, name: ["台风", "Typhoon"], mech: "barrage", moves: [{ type: "channel", name: ["台风眼", "Eye of the Storm"], mult: 4 }, { type: "barrage", name: ["暴雨", "Downpour"], mult: 0.6, hits: 6 }] },
  ],
});
