// WORLD STAGES: every battle scene, chapter, weather and environment mechanic is
// declared here as data. The renderer (ui/Scene.tsx), the battle engine (war.ts →
// Env) and the music player (music.ts) all read these configs — nothing about a
// scene is hard-coded in the battle page. All art is original procedural vector art.

export type Cat = "nature" | "town" | "city" | "civic" | "history" | "special";
export type Weather = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "sand" | "sunset" | "night" | "aurora";
export type Mech = "wind" | "fountain" | "shop" | "machine" | "containers" | "bills" | "supply" | "civlink" | "arena" | "rails" | "platforms" | "water" | "market" | "landmark" | "ice" | "lowgrav" | "geothermal" | "snowdrift" | "sandstorm" | "tide" | "jungle" | "altitude" | "crowd" | "traffic" | "darkness";
export type Music = "tropical" | "explore" | "electro" | "industrial" | "finance" | "ancient" | "desert" | "space" | "frost" | "civic";
export type Far = "sea" | "hills" | "mountains" | "alps" | "dunes" | "ice" | "volcano" | "jungle" | "skyline" | "megaskyline" | "pyramids" | "earth" | "stars" | "planet" | "steppe" | "savanna" | "andes" | "underwater";
export type Mid = "palms" | "huts" | "houses" | "shops" | "towers" | "factory" | "station" | "airport" | "port" | "trees" | "acacia" | "pines" | "cacti" | "igloos" | "capitol" | "dome" | "parliament" | "un" | "colonnade" | "colosseum" | "palace" | "pagoda" | "walls" | "temple" | "terraces" | "mosque" | "canal" | "bund" | "pearl" | "shibuya" | "neon" | "burj" | "eiffel" | "marina" | "mall" | "school" | "lab" | "garage" | "tunnel" | "domes" | "rockets" | "museum" | "blackhole" | "acropolis" | "lab-ice";
export type Prop = "cars" | "walkers" | "birds" | "sheep" | "windmill" | "waves" | "crabs" | "boats" | "train" | "fountain" | "pigeons" | "billboard" | "caravan" | "banners" | "penguins" | "drones" | "lanterns" | "zebras" | "camels" | "cranes" | "planes" | "screens" | "trafficlight" | "trash" | "carts" | "gondolas" | "racecars" | "fish" | "satellites" | "balloons" | "crowd" | "llamas" | "fireflies" | "geysers" | "steam" | "robots";

export interface Egg { id: string; name: [string, string]; desc: [string, string] }
export interface SceneDef {
  id: string; name: [string, string]; cat: Cat; chapter: number;
  sky: [string, string]; ground: string; far: Far; mid: Mid; props: Prop[];
  weather: Weather[]; mech: Mech; music: Music; geo: [string, string];
  era?: [string, string];          // reference period for historical scenes (artistic reconstruction)
  civLinks?: string[];             // civilisations that trigger this scene's special performance
  eggs: Egg[];
  parallax?: number[];             // per-layer speed (0 = static) — defaults below
}
export const DEFAULT_PARALLAX = [0.02, 0.06, 0.14, 0.3, 0, 0.6];

// ---------------- environment mechanics (all executed in war.ts → Env) ----------------
export const MECHS: Record<Mech, { name: [string, string]; desc: [string, string]; every: number; warn: number; dur: number }> = {
  wind: { name: ["风向变化", "Shifting wind"], desc: ["每 12 秒风向改变（提前 2 秒预警）：顺风的子弹飞得快 30%，逆风的子弹慢 30%，且直线旗弹有 8% 概率被吹偏。", "Wind flips every 12 s (2 s warning): tailwind bullets fly 30% faster, headwind 30% slower and straight flags may be blown off (8%)."], every: 12, warn: 2, dur: 12 },
  fountain: { name: ["喷泉恢复区", "Fountain zone"], desc: ["每 15 秒喷泉启动 6 秒：区域内友方每秒回复 3% 生命与 3 能量。", "Every 15 s the fountain runs for 6 s: allies inside heal 3%/s and gain 3 energy/s."], every: 15, warn: 2, dur: 6 },
  shop: { name: ["临时装备商店", "Pop-up shop"], desc: ["击杀获得战斗币；每 25 秒商店开张 8 秒，可购买临时增益（自动战斗时自动买最便宜的）。", "Kills drop battle coins; every 25 s a shop opens for 8 s selling temporary buffs (auto battle buys the cheapest)."], every: 25, warn: 1.5, dur: 8 },
  machine: { name: ["可互动机械", "Interactive machine"], desc: ["每 20 秒一台冲压机充能完成：点击（或 3 秒后自动）对全体敌人造成 300% 伤害。", "Every 20 s a press charges: tap it (auto after 3 s) to deal 300% to all enemies."], every: 20, warn: 2, dur: 3 },
  containers: { name: ["补给集装箱", "Supply containers"], desc: ["每 14 秒吊下一个集装箱：随机为一名队友提供治疗、能量或护盾。", "Every 14 s a crane drops a container: heal, energy or shield for one ally."], every: 14, warn: 1.5, dur: 1 },
  bills: { name: ["临时战斗议案", "Battle bills"], desc: ["每 30 秒提出三项虚构议案，可选一项或弃权；每项都有收益与代价，持续 15 秒。", "Every 30 s three fictional bills are tabled; pick one or abstain. Each has an upside and a cost and lasts 15 s."], every: 30, warn: 0, dur: 15 },
  supply: { name: ["卡通补给箱", "Cartoon supply crate"], desc: ["每 18 秒空投补给箱：全队 12% 护盾。", "Every 18 s a crate drops: team 12% shield."], every: 18, warn: 1.5, dur: 1 },
  civlink: { name: ["文明助阵联动", "Civilisation resonance"], desc: ["携带与场景对应的文明时：文明能量恢复 ×2，并触发专属演出与召唤。", "With the matching civilisation: civ energy regenerates ×2 and a special performance with summons plays."], every: 20, warn: 0, dur: 6 },
  arena: { name: ["竞技连击", "Arena combo"], desc: ["队伍连续命中而未受伤会累积观众热度（每层 +2% 伤害，最多 25 层）；反击 +3 层；受到伤害清零。", "Consecutive hits without taking damage build crowd hype (+2% damage per stack, max 25); counters +3; getting hit resets it."], every: 0, warn: 0, dur: 0 },
  rails: { name: ["轨道交通路径", "Rail lines"], desc: ["每 10 秒一列卡通列车沿一条轨道驶过（1.5 秒预警），撞到轨道上的所有单位（敌我都会）。", "Every 10 s a cartoon train runs along one lane (1.5 s warning), hitting every unit on it — friend or foe."], every: 10, warn: 1.5, dur: 1 },
  platforms: { name: ["多层平台", "Stacked platforms"], desc: ["角色分布在不同高度层：直线类子弹（旗弹、斩击、光束）打不同层的目标时有 25% 从上下方飞过；抛物线/追踪类不受影响。", "Units stand on different levels: straight shots (flags, slashes, beams) at another level miss 25% of the time; arcing/homing shots are unaffected."], every: 0, warn: 0, dur: 0 },
  water: { name: ["水路", "Waterways"], desc: ["敌方近战需要涉水，移动速度 −35%；每 16 秒贡多拉载一名队友躲避 2 秒。", "Enemy melee wades: −35% move speed; every 16 s a gondola ferries one ally out of reach for 2 s."], every: 16, warn: 0, dur: 2 },
  market: { name: ["周期性经济事件", "Market swings"], desc: ["每 20 秒（2 秒预警）出现牛市（全队攻击 +20%）或熊市（敌人防御 +30%），持续 8 秒。", "Every 20 s (2 s warning): bull market (team +20% attack) or bear market (enemies +30% defence) for 8 s."], every: 20, warn: 2, dur: 8 },
  landmark: { name: ["可召唤地标", "Summonable landmarks"], desc: ["每 22 秒在我方阵地升起一座临时地标塔，持续射击 10 秒。", "Every 22 s a temporary landmark tower rises on our side and shoots for 10 s."], every: 22, warn: 1, dur: 10 },
  ice: { name: ["冰面与企鹅", "Ice & penguins"], desc: ["敌方近战在冰面上会滑过头（攻击前多走一段）；每 18 秒一只企鹅助手加入 10 秒。", "Enemy melee slide past their mark on the ice; every 18 s a penguin helper joins for 10 s."], every: 18, warn: 0, dur: 10 },
  lowgrav: { name: ["低重力", "Low gravity"], desc: ["子弹速度 −20% 但会多弹射 1 个目标；所有单位闪避 +8%（软上限）。", "Bullets fly 20% slower but bounce once more; all units +8% dodge (soft-capped)."], every: 0, warn: 0, dur: 0 },
  geothermal: { name: ["地热区", "Geothermal vents"], desc: ["每 14 秒地热喷口开启 6 秒：友方在区域内每秒恢复 5 能量与 2% 生命，敌人在区域内持续受伤。", "Every 14 s vents open for 6 s: allies inside gain 5 energy and 2% HP per second, enemies take burn damage."], every: 14, warn: 1.5, dur: 6 },
  snowdrift: { name: ["积雪阻力", "Snowdrifts"], desc: ["所有近战单位移动速度 −30%；冲锋类召唤物 −20%。", "All melee units move 30% slower; charging summons 20% slower."], every: 0, warn: 0, dur: 0 },
  sandstorm: { name: ["沙尘暴", "Sandstorm"], desc: ["每 24 秒（3 秒预警）沙尘暴持续 8 秒：双方命中 −15%。", "Every 24 s (3 s warning) an 8 s sandstorm: −15% accuracy for both sides."], every: 24, warn: 3, dur: 8 },
  tide: { name: ["潮汐", "Tides"], desc: ["每 20 秒涨潮 6 秒：浪花把敌方近战推回 80 像素。", "Every 20 s the tide rises for 6 s: waves push enemy melee back 80 px."], every: 20, warn: 2, dur: 6 },
  jungle: { name: ["雨林遮蔽", "Canopy cover"], desc: ["后排友方获得 10% 闪避（藤蔓遮挡）；敌方远程首发命中率 −10%。", "Back-row allies gain 10% dodge under the canopy; enemy ranged accuracy −10%."], every: 0, warn: 0, dur: 0 },
  altitude: { name: ["高海拔", "High altitude"], desc: ["能量恢复 −15%，但子弹飞行速度 +15%（空气稀薄）。", "Energy regeneration −15%, bullets fly 15% faster in the thin air."], every: 0, warn: 0, dur: 0 },
  crowd: { name: ["围观群众", "Cheering crowd"], desc: ["每次暴击使观众欢呼：全队获得 2 能量。", "Every crit makes the crowd cheer: team +2 energy."], every: 0, warn: 0, dur: 0 },
  traffic: { name: ["交通高峰", "Rush-hour traffic"], desc: ["每 16 秒红灯 4 秒：所有正在走路的单位停下（敌我皆是）。", "Every 16 s the light turns red for 4 s: every walking unit stops (both sides)."], every: 16, warn: 1.5, dur: 4 },
  darkness: { name: ["黑洞引力", "Event horizon"], desc: ["每 18 秒黑洞把所有敌人拉向中心 1.5 秒并造成 5% 最大生命伤害；你的子弹被引力加速 +20%。", "Every 18 s the black hole drags enemies to the centre for 1.5 s and deals 5% max HP; your bullets are sped up 20%."], every: 18, warn: 2, dur: 1.5 },
};

export const WEATHER: Record<Weather, { name: [string, string]; desc: [string, string]; icon: string }> = {
  clear: { name: ["晴", "Clear"], desc: ["无影响。", "No effect."], icon: "☀️" },
  cloudy: { name: ["阴", "Cloudy"], desc: ["无影响。", "No effect."], icon: "☁️" },
  rain: { name: ["小雨", "Rain"], desc: ["电气类攻击（光束、数字弹、震荡）伤害 −15%。", "Electric attacks (beams, digits, shocks) deal 15% less."], icon: "🌧️" },
  storm: { name: ["雷暴", "Thunderstorm"], desc: ["电气类攻击 −20%；每 9 秒（1 秒预警）落雷随机击中一名敌人（150% 队伍平均攻击）。", "Electric attacks −20%; every 9 s (1 s warning) lightning strikes a random enemy (150% team average attack)."], icon: "⛈️" },
  snow: { name: ["降雪", "Snow"], desc: ["近战单位移动 −20%。", "Melee units move 20% slower."], icon: "🌨️" },
  fog: { name: ["雾", "Fog"], desc: ["远距离（> 450 像素）攻击命中 −10%。", "Long-range shots (> 450 px) −10% accuracy."], icon: "🌫️" },
  sand: { name: ["沙尘", "Dust"], desc: ["双方命中 −8%。", "Both sides −8% accuracy."], icon: "🏜️" },
  sunset: { name: ["日落", "Sunset"], desc: ["无影响，只是好看。", "No effect — just pretty."], icon: "🌇" },
  night: { name: ["夜晚", "Night"], desc: ["双方暴击 +4%。", "Both sides +4% crit."], icon: "🌙" },
  aurora: { name: ["极光", "Aurora"], desc: ["全队能量恢复 +15%。", "Team energy regeneration +15%."], icon: "🌌" },
};

// ---------------- the scenes ----------------
const E = (id: string, zh: string, en: string, dzh: string, den: string): Egg => ({ id, name: [zh, en], desc: [dzh, den] });
const S = (id: string, zh: string, en: string, cat: Cat, chapter: number, sky: [string, string], ground: string, far: Far, mid: Mid, props: Prop[], weather: Weather[], mech: Mech, music: Music, gzh: string, gen: string, eggs: Egg[] = [], extra: Partial<SceneDef> = {}): SceneDef =>
  ({ id, name: [zh, en], cat, chapter, sky, ground, far, mid, props, weather, mech, music, geo: [gzh, gen], eggs, ...extra });

export const SCENES: SceneDef[] = [
  // Chapter 1 — 小岛创业 / Island Start-up
  S("pacific", "太平洋热带小岛", "Pacific Island", "nature", 1, ["#6fd3ff", "#d8f6ff"], "#f3d99a", "sea", "palms", ["waves", "crabs", "boats", "birds"], ["clear", "cloudy", "rain", "sunset", "storm"], "tide", "tropical", "太平洋岛国多为珊瑚礁或火山岛，海拔普遍很低。", "Pacific island nations are mostly coral atolls or volcanic islands, many only metres above sea level.", [E("shades", "瑙鲁的墨镜", "Nauru's sunglasses", "瑙鲁在海边捡到一顶墨镜。", "Nauru finds sunglasses on the beach.")]),
  S("beach", "海滩", "Beach", "nature", 1, ["#7fd6ff", "#fff1c9"], "#f6e2a8", "sea", "huts", ["waves", "crabs", "balloons"], ["clear", "sunset", "cloudy"], "tide", "tropical", "沙滩由海浪长期搬运的沙粒堆积而成。", "Beaches are built from sand carried by waves over long periods.", [E("sandcastle", "沙堡万达", "Sandcastle mall", "沙滩上有人堆了一座迷你万达广场。", "Someone built a tiny shopping mall out of sand.")]),
  S("lagoon", "环礁潟湖", "Atoll Lagoon", "nature", 1, ["#5fd0ff", "#c8fff5"], "#f0dca0", "sea", "palms", ["boats", "fish", "birds"], ["clear", "rain", "sunset"], "tide", "tropical", "环礁是围绕潟湖的环状珊瑚礁。", "An atoll is a ring of coral reef around a lagoon.", [E("turtle", "海龟巡逻", "Turtle patrol", "一只海龟慢悠悠地穿过战场。", "A turtle slowly patrols the battlefield.")]),
  S("phosphate", "磷矿高地", "Phosphate Plateau", "nature", 1, ["#88d8f0", "#f2f0d8"], "#d8c79a", "sea", "factory", ["cranes", "birds"], ["clear", "cloudy"], "machine", "tropical", "瑙鲁中部高地曾大规模开采磷酸盐。", "Nauru's central plateau was heavily mined for phosphate.", []),
  S("harbor-village", "渔港小村", "Fishing Harbour", "town", 1, ["#7cd0f7", "#e6f7ff"], "#cdb98c", "sea", "port", ["boats", "birds", "walkers"], ["clear", "fog", "rain"], "containers", "tropical", "小型渔港是许多岛国的经济中心。", "Small fishing harbours are the economic hub of many island states.", []),

  // Chapter 2 — 走出乡村 / Out of the Village
  S("countryroad", "乡村道路", "Country Road", "town", 2, ["#8ad3ff", "#eaf8e6"], "#9cc76a", "hills", "houses", ["windmill", "sheep", "birds", "cars"], ["clear", "cloudy", "rain", "sunset"], "wind", "explore", "乡间道路连接村庄与集市。", "Country roads link villages and market towns.", [E("sheep", "看戏的羊", "Spectator sheep", "一只羊偷偷观看战斗。", "A sheep secretly watches the fight.")]),
  S("grassland", "辽阔草原", "Open Grassland", "nature", 2, ["#7fc8ff", "#f0ffe0"], "#8fc45a", "steppe", "trees", ["sheep", "birds", "windmill"], ["clear", "cloudy", "storm", "sunset"], "wind", "explore", "温带草原降水较少，以草本植物为主。", "Temperate grasslands are dry and dominated by grasses.", [E("sheep2", "羊群观战团", "Sheep fan club", "草原上的羊偷偷观看 Boss 战。", "The sheep sneak a look at the boss fight.")]),
  S("savanna", "非洲稀树草原", "African Savanna", "nature", 2, ["#ffcf7a", "#fff2c2"], "#d6b65a", "savanna", "acacia", ["zebras", "birds"], ["clear", "sunset", "storm"], "wind", "explore", "稀树草原有明显的干湿季，散生金合欢树。", "Savannas have marked wet and dry seasons with scattered acacias.", []),
  S("towncenter", "小镇中心", "Town Centre", "town", 2, ["#8fd3ff", "#fdf5e6"], "#c9b48c", "hills", "shops", ["walkers", "pigeons", "trafficlight", "trash"], ["clear", "rain", "sunset", "night"], "traffic", "explore", "小镇广场通常有市政厅、商店和集市。", "Town squares usually host the town hall, shops and markets.", []),
  S("park", "城市公园", "City Park", "town", 2, ["#8edcff", "#eaffef"], "#7dc06a", "hills", "trees", ["fountain", "pigeons", "walkers"], ["clear", "cloudy", "rain"], "fountain", "explore", "城市公园是城市中的绿地与休闲空间。", "City parks are green, public leisure spaces.", [E("bread", "鸽子抢面包", "Pigeon heist", "城市公园中的鸽子抢走掉落的面包。", "Park pigeons steal dropped bread.")]),
  S("residential", "居民区", "Residential Block", "town", 2, ["#9ad7ff", "#f1f6ff"], "#b9b9b0", "skyline", "houses", ["walkers", "cars", "trash"], ["clear", "rain", "night"], "traffic", "explore", "居民区以住宅为主，配有学校与社区商店。", "Residential districts are mostly housing, with schools and corner shops.", []),
  S("school", "城市学校", "City School", "town", 2, ["#9fdcff", "#fffbe6"], "#c8b48a", "hills", "school", ["walkers", "balloons"], ["clear", "cloudy"], "crowd", "explore", "学校操场：今天的课题是 GDP。", "School grounds — today's lesson is GDP.", []),

  // Chapter 3 — 城市崛起 / Rise of the City
  S("highstreet", "商业步行街", "Shopping Street", "city", 3, ["#87cfff", "#fff0f6"], "#cfc3b4", "skyline", "shops", ["walkers", "billboard", "pigeons", "carts"], ["clear", "night", "rain"], "shop", "electro", "步行街禁止机动车通行，商铺沿街排列。", "Pedestrian streets ban cars and line up shops.", []),
  S("mall", "万达广场", "Wanda Plaza", "city", 3, ["#8ac6ff", "#ffe9f5"], "#d9cbbd", "skyline", "mall", ["walkers", "carts", "billboard"], ["clear", "night"], "shop", "electro", "大型购物中心综合了零售、餐饮与娱乐。", "Large malls combine retail, food and entertainment.", [E("mall2", "广场里的广场", "Mall-ception", "万达广场背景中出现另一座万达广场。", "Another Wanda Plaza appears in the background.")]),
  S("garage", "地下停车场", "Underground Car Park", "city", 3, ["#2a2f3d", "#4a5163"], "#5c606b", "skyline", "garage", ["cars", "carts", "trash"], ["night"], "darkness", "electro", "地下停车场：信号很差，子弹不差。", "Underground car park — bad signal, good bullets.", [], { far: "skyline" }),
  S("downtown", "现代都市", "Modern Downtown", "city", 3, ["#7cc4ff", "#e8f2ff"], "#b5b8c0", "megaskyline", "towers", ["cars", "walkers", "billboard", "trafficlight"], ["clear", "rain", "night", "sunset"], "traffic", "electro", "现代都市以高层建筑和公共交通为特征。", "Modern downtowns feature high-rises and public transit.", []),
  S("trainstation", "火车站", "Railway Station", "city", 3, ["#87c9ff", "#eef4ff"], "#a7a9b0", "skyline", "station", ["train", "walkers"], ["clear", "rain", "night"], "rails", "electro", "火车站是城市间交通的枢纽。", "Railway stations are hubs for intercity travel.", []),
  S("airport", "国际机场", "International Airport", "city", 3, ["#86d0ff", "#f0fbff"], "#9fa3a8", "hills", "airport", ["planes", "carts"], ["clear", "fog", "night"], "wind", "electro", "国际机场连接全球航线。", "International airports connect global routes.", []),
  S("harbour", "港口码头", "Container Port", "city", 3, ["#7fc8f5", "#e6f4ff"], "#8e9aa6", "sea", "port", ["cranes", "boats", "carts"], ["clear", "fog", "rain", "storm"], "containers", "industrial", "集装箱港口用桥吊装卸标准集装箱。", "Container ports use gantry cranes to move standard boxes.", []),

  // Chapter 4 — 工业革命 / Industrial Revolution
  S("industrial", "工业园区", "Industrial Park", "city", 4, ["#a7b7c9", "#e9e3d6"], "#8a8478", "hills", "factory", ["steam", "cranes", "robots"], ["cloudy", "fog", "rain"], "machine", "industrial", "工业园区集中布置工厂与仓储。", "Industrial parks cluster factories and warehouses.", []),
  S("carfactory", "汽车制造厂", "Car Factory", "city", 4, ["#9fb2c8", "#eae6dc"], "#7d7a74", "hills", "factory", ["robots", "cars", "steam"], ["cloudy", "night"], "machine", "industrial", "汽车总装线由大量焊接机器人组成。", "Car assembly lines use many welding robots.", []),
  S("techcenter", "科技研发中心", "R&D Campus", "city", 4, ["#7fc8ff", "#eaffff"], "#a9c0c9", "skyline", "lab", ["drones", "walkers", "screens"], ["clear", "rain", "night"], "landmark", "electro", "科技园区集中了研发实验室与初创公司。", "Tech campuses gather labs and start-ups.", []),
  S("detroit", "底特律汽车工厂", "Detroit Car Plant", "city", 4, ["#9eacbf", "#efe2cf"], "#7c746a", "skyline", "factory", ["cars", "steam", "robots"], ["cloudy", "snow", "night"], "machine", "industrial", "底特律以汽车工业闻名，被称为“汽车之城”。", "Detroit is famous for car making — the Motor City.", []),
  S("siberia", "西伯利亚冻土", "Siberian Permafrost", "nature", 4, ["#bcd4ea", "#f2f8ff"], "#e9eef5", "ice", "pines", ["birds", "steam"], ["snow", "cloudy", "fog", "aurora"], "snowdrift", "frost", "西伯利亚大部分地区为多年冻土。", "Much of Siberia sits on permafrost.", []),
  S("tunnel", "海底隧道", "Undersea Tunnel", "nature", 4, ["#0e3b5a", "#1f6a8a"], "#3d4a55", "underwater", "tunnel", ["fish", "train"], ["clear"], "rails", "industrial", "海底隧道在海床下方穿越海峡。", "Undersea tunnels run beneath the seabed across straits.", []),

  // Chapter 5 — 亚洲经济圈 / Asian Economic Rim
  S("bund", "上海外滩", "The Bund, Shanghai", "city", 5, ["#ffb38a", "#ffe8d6"], "#b9a28c", "megaskyline", "bund", ["boats", "walkers", "lanterns"], ["clear", "night", "rain", "fog"], "market", "finance", "外滩沿黄浦江保存着大量近代建筑。", "The Bund keeps a row of historic buildings along the Huangpu River.", []),
  S("lujiazui", "上海陆家嘴", "Lujiazui, Shanghai", "city", 5, ["#6fb8ff", "#e0f0ff"], "#a6aec0", "megaskyline", "pearl", ["screens", "boats", "drones"], ["clear", "night", "fog"], "market", "finance", "陆家嘴是上海的金融贸易区。", "Lujiazui is Shanghai's finance and trade zone.", []),
  S("shibuya", "东京涩谷", "Shibuya, Tokyo", "city", 5, ["#7cc0ff", "#ffeef8"], "#b0b0b8", "megaskyline", "shibuya", ["walkers", "screens", "trafficlight"], ["clear", "night", "rain"], "traffic", "electro", "涩谷十字路口是世界上最繁忙的人行横道之一。", "Shibuya Crossing is among the world's busiest crosswalks.", []),
  S("tokyorail", "东京轨道交通站", "Tokyo Rail Hub", "city", 5, ["#88c8ff", "#eef6ff"], "#a3a6ad", "megaskyline", "station", ["train", "walkers"], ["clear", "rain", "night"], "rails", "electro", "东京都市圈拥有极其密集的轨道交通网。", "Greater Tokyo has an extremely dense rail network.", []),
  S("victoria", "香港维多利亚港", "Victoria Harbour", "city", 5, ["#5aa8f0", "#ffe0f0"], "#8c96a8", "megaskyline", "towers", ["boats", "lanterns", "screens"], ["clear", "night", "fog", "rain"], "water", "finance", "维多利亚港位于香港岛与九龙半岛之间。", "Victoria Harbour lies between Hong Kong Island and Kowloon.", []),
  S("chongqing", "重庆山城街道", "Chongqing Hill Streets", "city", 5, ["#9fb8d0", "#f4e8e0"], "#9c8f84", "mountains", "terraces", ["walkers", "lanterns", "train"], ["fog", "cloudy", "night"], "platforms", "electro", "重庆依山而建，街道常在不同高度相连。", "Chongqing climbs its hills; streets join at different heights.", [E("floor18", "地上 18 层", "Ground floor 18", "背景中出现“你现在位于地上 18 层”的提示牌。", "A sign reads: 'You are on ground floor 18'.")]),
  S("marina", "新加坡滨海湾", "Marina Bay, Singapore", "city", 5, ["#6fc0ff", "#e8fff8"], "#9fb0b0", "megaskyline", "marina", ["boats", "drones", "screens"], ["clear", "storm", "night"], "landmark", "finance", "滨海湾是新加坡填海形成的新城区。", "Marina Bay is reclaimed land forming Singapore's new downtown.", []),

  // Chapter 6 — 欧洲之旅 / European Tour
  S("alps", "阿尔卑斯山区", "The Alps", "nature", 6, ["#8fd0ff", "#f4fbff"], "#a8d48a", "alps", "pines", ["sheep", "birds"], ["clear", "snow", "fog"], "altitude", "explore", "阿尔卑斯山是欧洲最高的山脉。", "The Alps are Europe's highest range.", []),
  S("champs", "巴黎香榭丽舍大街", "Champs-Élysées, Paris", "city", 6, ["#9fc8ff", "#fff3e6"], "#c7b9a3", "skyline", "eiffel", ["walkers", "cars", "pigeons"], ["clear", "rain", "night", "sunset"], "crowd", "civic", "香榭丽舍大街连接协和广场与凯旋门。", "The Champs-Élysées runs from Place de la Concorde to the Arc de Triomphe.", []),
  S("venice", "威尼斯水城", "Venice Canals", "city", 6, ["#9fd6ff", "#fff0dc"], "#c8b48f", "sea", "canal", ["gondolas", "pigeons", "boats"], ["clear", "fog", "sunset"], "water", "civic", "威尼斯由一百多个岛屿与运河组成。", "Venice is built on over a hundred islands and canals.", []),
  S("bosphorus", "伊斯坦布尔海峡", "Bosphorus, Istanbul", "city", 6, ["#8ac8ff", "#ffe9d0"], "#b8a58c", "sea", "mosque", ["boats", "birds"], ["clear", "fog", "sunset"], "water", "civic", "博斯普鲁斯海峡分隔欧洲与亚洲。", "The Bosphorus separates Europe and Asia.", []),
  S("montecarlo", "蒙特卡洛街道赛道", "Monte Carlo Street Circuit", "city", 6, ["#7fc8ff", "#fff4e0"], "#9a9a9a", "sea", "marina", ["racecars", "boats", "crowd"], ["clear", "sunset"], "traffic", "electro", "摩纳哥大奖赛在城市街道上举行。", "The Monaco Grand Prix runs on city streets.", []),
  S("iceland", "冰岛火山地区", "Icelandic Volcanoes", "nature", 6, ["#9fb8d8", "#e8eef8"], "#5a5f66", "volcano", "pines", ["geysers", "birds", "steam"], ["cloudy", "snow", "aurora", "night"], "geothermal", "frost", "冰岛位于大西洋中脊，火山与地热活动频繁。", "Iceland sits on the Mid-Atlantic Ridge with frequent volcanic activity.", []),
  S("brussels", "布鲁塞尔欧洲议会区", "Brussels EU Quarter", "civic", 6, ["#9fc4ff", "#eef2ff"], "#b4b6bf", "skyline", "parliament", ["walkers", "banners"], ["cloudy", "rain"], "bills", "civic", "卡通化的欧洲议会建筑区舞台（非写实）；欧洲议会在布鲁塞尔和斯特拉斯堡开会。", "A cartoon (non-realistic) EU-quarter stage; the European Parliament sits in Brussels and Strasbourg.", []),

  // Chapter 7 — 金融战争 / Finance Wars
  S("timessquare", "纽约时代广场", "Times Square, New York", "city", 7, ["#30307a", "#7a5ac8"], "#7c7c88", "megaskyline", "neon", ["screens", "walkers", "cars"], ["night", "rain", "snow"], "crowd", "finance", "时代广场以巨幅电子广告牌闻名。", "Times Square is famous for its giant digital billboards.", []),
  S("wallstreet", "华尔街", "Wall Street", "city", 7, ["#8fb4e0", "#e6edf8"], "#9a9aa3", "megaskyline", "towers", ["screens", "walkers"], ["clear", "rain", "night"], "market", "finance", "华尔街是纽约金融区的代名词。", "Wall Street is shorthand for New York's financial district.", [E("ticker", "瑙鲁超越", "Nauru overtakes", "华尔街电子屏幕显示瑙鲁 GDP 超过某个经济体。", "The ticker says Nauru just passed another economy.")]),
  S("dubai", "迪拜天际线", "Dubai Skyline", "city", 7, ["#ffd38a", "#fff6e0"], "#e2c98f", "dunes", "burj", ["drones", "cars", "camels"], ["clear", "sand", "sunset", "night"], "landmark", "finance", "迪拜的哈利法塔是世界最高建筑。", "Dubai's Burj Khalifa is the world's tallest building.", []),
  S("baltimore", "巴尔的摩内港", "Baltimore Inner Harbor", "city", 7, ["#8cc8f0", "#eef6ff"], "#9aa4ac", "skyline", "port", ["boats", "crabs", "walkers"], ["clear", "rain", "fog"], "containers", "finance", "巴尔的摩内港位于切萨皮克湾西岸。", "Baltimore's Inner Harbor lies on the Chesapeake Bay.", []),
  S("summit", "国际经济峰会大厅", "Economic Summit Hall", "civic", 7, ["#2d3a5a", "#5a6a90"], "#6a6f80", "skyline", "un", ["banners", "screens", "crowd"], ["night"], "bills", "civic", "虚构的峰会大厅：今天议程只有一项——打怪。", "A fictional summit hall: today's agenda has one item — monsters.", []),

  // Chapter 8 — 国家权力中心 / Halls of Power (fictional cartoon stages only)
  S("capitol", "国会大厦外广场", "Capitol Plaza", "civic", 8, ["#8fc6ff", "#f0f6ff"], "#b9c4a8", "hills", "capitol", ["walkers", "banners", "pigeons"], ["clear", "cloudy", "sunset"], "bills", "civic", "卡通化的国会外广场竞技舞台（非写实）。", "A cartoon plaza arena outside a capitol (non-realistic).", []),
  S("lawn", "白宫南草坪", "South Lawn", "civic", 8, ["#8fd0ff", "#f0fff0"], "#8fc86a", "hills", "dome", ["walkers", "fountain", "birds"], ["clear", "sunset"], "supply", "civic", "卡通化的草坪舞台：定期掉落补给箱（非写实）。", "A cartoon lawn stage with periodic supply crates (non-realistic).", []),
  S("westminster", "威斯敏斯特宫", "Palace of Westminster", "civic", 8, ["#a8bcd8", "#eef0f6"], "#a8a89c", "skyline", "parliament", ["boats", "walkers", "pigeons"], ["cloudy", "rain", "fog"], "bills", "civic", "卡通化的泰晤士河畔议会大楼外景（非写实）。", "A cartoon riverside view of a parliament (non-realistic).", []),
  S("reichstag", "德国国会大厦", "Reichstag", "civic", 8, ["#9fc0e8", "#eef4ff"], "#b0b3a8", "skyline", "dome", ["walkers", "banners"], ["cloudy", "clear", "rain"], "bills", "civic", "卡通化的玻璃穹顶议会外景（非写实）。", "A cartoon glass-dome parliament exterior (non-realistic).", []),
  S("unplaza", "联合国总部广场", "UN Plaza", "civic", 8, ["#8fc8ff", "#eef8ff"], "#b9bec4", "skyline", "un", ["banners", "walkers", "pigeons"], ["clear", "cloudy"], "supply", "civic", "卡通化的国际组织广场：一排旗杆（非写实）。", "A cartoon international plaza with a row of flagpoles (non-realistic).", []),
  S("chamber", "国家议事大厅（虚构）", "Grand Chamber (fictional)", "civic", 8, ["#3a2a4a", "#7a5a6a"], "#7a5a4a", "skyline", "parliament", ["crowd", "banners"], ["night"], "bills", "civic", "完全虚构的卡通议事大厅。", "A completely fictional cartoon debating chamber.", []),

  // Chapter 9 — 帝国回响 / Echoes of Empire (artistic reconstructions)
  S("forum", "古罗马广场", "Roman Forum", "history", 9, ["#ffd8a8", "#fff6e6"], "#d8c49c", "hills", "colonnade", ["banners", "walkers", "caravan"], ["clear", "sunset"], "civlink", "ancient", "古罗马的政治与商业中心。", "The political and commercial heart of ancient Rome.", [], { era: ["约公元 100 年（艺术化复原）", "c. AD 100 (artistic reconstruction)"], civLinks: ["ROM"] }),
  S("colosseum", "罗马斗兽场", "The Colosseum", "history", 9, ["#ffcf9a", "#fff0dc"], "#d9b98a", "hills", "colosseum", ["crowd", "banners"], ["clear", "sunset"], "arena", "ancient", "弗拉维圆形剧场于公元 80 年落成。", "The Flavian Amphitheatre opened in AD 80.", [E("cheerlie", "为列支敦士登欢呼", "Cheers for Liechtenstein", "斗兽场观众为列支敦士登欢呼。", "The crowd chants for Liechtenstein.")], { era: ["约公元 100 年（艺术化复原）", "c. AD 100 (artistic reconstruction)"], civLinks: ["ROM"] }),
  S("carthage", "迦太基古代港口", "Port of Carthage", "history", 9, ["#ffd9a0", "#fff4e0"], "#d8c08c", "sea", "port", ["boats", "caravan", "banners"], ["clear", "sunset"], "civlink", "ancient", "迦太基的圆形军港是古代海港工程的代表。", "Carthage's circular naval harbour was a feat of ancient engineering.", [], { era: ["约公元前 300 年（艺术化复原）", "c. 300 BC (artistic reconstruction)"], civLinks: ["CAR"] }),
  S("hanpalace", "汉代宫殿", "Han Palace", "history", 9, ["#ffd0a0", "#fff2e2"], "#c8a882", "mountains", "palace", ["banners", "lanterns", "walkers"], ["clear", "fog", "snow"], "civlink", "ancient", "汉长安城的未央宫是西汉的主要宫殿。", "Weiyang Palace in Han Chang'an was the main Western Han palace.", [], { era: ["约公元前 1 年（艺术化复原）", "c. 1 BC (artistic reconstruction)"], civLinks: ["HAN"] }),
  S("changan", "古代长安街道", "Chang'an Streets", "history", 9, ["#ffc890", "#fff0de"], "#c9a985", "mountains", "pagoda", ["lanterns", "caravan", "walkers", "camels"], ["clear", "night", "sunset"], "civlink", "ancient", "唐长安城以棋盘式坊市布局著称。", "Tang Chang'an was laid out on a grid of wards and markets.", [], { era: ["约公元 800 年（艺术化复原）", "c. AD 800 (artistic reconstruction)"], civLinks: ["TANG"] }),
  S("constantinople", "君士坦丁堡城墙", "Walls of Constantinople", "history", 9, ["#e8c8a8", "#f8eee0"], "#b8a888", "sea", "walls", ["banners", "boats"], ["clear", "fog", "storm"], "civlink", "ancient", "狄奥多西城墙建于 5 世纪，守护城市近千年。", "The 5th-century Theodosian Walls guarded the city for nearly a millennium.", [], { era: ["约公元 1000 年（艺术化复原）", "c. AD 1000 (artistic reconstruction)"], civLinks: ["BYZ"] }),
  S("forbidden", "紫禁城", "Forbidden City", "history", 9, ["#ffc8a0", "#fff0e0"], "#c8a07a", "mountains", "palace", ["banners", "lanterns", "walkers"], ["clear", "snow", "fog"], "civlink", "ancient", "紫禁城为明清两代皇宫，始建于明永乐年间。", "The Forbidden City, built under the Ming Yongle Emperor, was the Ming–Qing palace.", [], { era: ["明代，约 1500 年（艺术化复原）", "Ming, c. 1500 (artistic reconstruction)"], civLinks: ["MING", "HAN", "TANG"] }),
  S("acropolis", "雅典卫城", "Acropolis of Athens", "history", 9, ["#a8d0ff", "#fff8ea"], "#d8cba8", "hills", "acropolis", ["birds", "walkers"], ["clear", "sunset"], "civlink", "ancient", "帕特农神庙建于公元前 5 世纪。", "The Parthenon was built in the 5th century BC.", [], { era: ["约公元前 323 年（艺术化复原）", "c. 323 BC (artistic reconstruction)"], civLinks: ["MAC"] }),

  // Chapter 10 — 沙漠奇迹 / Desert Wonders
  S("sahara", "撒哈拉沙漠", "Sahara Desert", "nature", 10, ["#ffd890", "#fff4d8"], "#e8c27a", "dunes", "cacti", ["camels", "birds"], ["clear", "sand", "sunset", "night"], "sandstorm", "desert", "撒哈拉是世界最大的热带沙漠。", "The Sahara is the world's largest hot desert.", []),
  S("giza", "吉萨金字塔", "Pyramids of Giza", "history", 10, ["#ffd890", "#fff2d0"], "#e0c080", "pyramids", "temple", ["camels", "caravan"], ["clear", "sand", "sunset"], "civlink", "desert", "胡夫金字塔约建于公元前 2560 年。", "The Great Pyramid was built around 2560 BC.", [], { era: ["约公元前 1500 年（艺术化复原）", "c. 1500 BC (artistic reconstruction)"], civLinks: ["EGY"] }),
  S("khwarazm", "花剌子模商贸城市", "Khwarazmian Trade City", "history", 10, ["#ffd8a0", "#fff4e0"], "#d8b888", "dunes", "mosque", ["caravan", "camels", "banners"], ["clear", "sand", "sunset"], "civlink", "desert", "花剌子模位于阿姆河下游绿洲。", "Khwarazm lies in the oasis of the lower Amu Darya.", [], { era: ["约 1200 年（艺术化复原）", "c. 1200 (artistic reconstruction)"], civLinks: ["KHW"] }),
  S("persepolis", "波斯古代宫殿", "Persian Palace", "history", 10, ["#ffcf98", "#fff0dc"], "#d4b48c", "mountains", "colonnade", ["banners", "caravan"], ["clear", "sand", "sunset"], "civlink", "desert", "波斯波利斯的百柱厅以石柱林立闻名。", "Persepolis is famous for its forest of stone columns.", [], { era: ["约公元 600 年（萨珊时期，艺术化复原）", "c. AD 600 (Sasanian, artistic reconstruction)"], civLinks: ["SAS"] }),
  S("silkroad", "古代丝绸之路", "Ancient Silk Road", "history", 10, ["#ffd0a0", "#fff2e0"], "#d8b890", "dunes", "walls", ["caravan", "camels", "banners"], ["clear", "sand", "sunset", "night"], "civlink", "desert", "丝绸之路是连接东亚与地中海的贸易网络。", "The Silk Road linked East Asia and the Mediterranean.", [], { era: ["约公元 800 年（艺术化复原）", "c. AD 800 (artistic reconstruction)"], civLinks: ["KHW", "TANG", "HAN", "ABB"] }),
  S("dalicity", "大理古城", "Old Town of Dali", "history", 10, ["#a8d8ff", "#f4fff0"], "#b8c09a", "mountains", "pagoda", ["walkers", "lanterns", "birds"], ["clear", "fog", "rain"], "civlink", "ancient", "大理古城位于苍山与洱海之间。", "Dali Old Town lies between the Cang Mountains and Erhai Lake.", [], { era: ["大理国时期（艺术化复原；地图无可靠疆域数据）", "Dali Kingdom era (artistic reconstruction)"], civLinks: ["DAL"] }),

  // Chapter 11 — 世界尽头 / World's End
  S("rainforest", "热带雨林", "Tropical Rainforest", "nature", 11, ["#6fbf8a", "#d8ffe0"], "#4a7a3a", "jungle", "trees", ["birds", "fireflies"], ["rain", "storm", "fog"], "jungle", "explore", "热带雨林是生物多样性最丰富的陆地生态系统。", "Rainforests are the most biodiverse land ecosystems.", []),
  S("andes", "安第斯山区", "The Andes", "nature", 11, ["#8ac8ff", "#f0f8ff"], "#9a9a7a", "andes", "terraces", ["llamas", "birds"], ["clear", "snow", "fog"], "altitude", "explore", "安第斯山脉是世界最长的大陆山脉。", "The Andes are the world's longest continental range.", []),
  S("machu", "印加山地城市", "Inca Mountain City", "history", 11, ["#9fd0ff", "#f4fff4"], "#9aa880", "andes", "terraces", ["llamas", "birds"], ["clear", "fog"], "civlink", "ancient", "马丘比丘建于 15 世纪中叶。", "Machu Picchu was built in the mid-15th century.", [], { era: ["约 1500 年（艺术化复原）", "c. 1500 (artistic reconstruction)"], civLinks: ["INC"] }),
  S("tenochtitlan", "阿兹特克古城", "Aztec City", "history", 11, ["#a8e0ff", "#fff8e0"], "#b8a880", "volcano", "temple", ["boats", "walkers", "birds"], ["clear", "sunset"], "civlink", "ancient", "特诺奇蒂特兰建在特斯科科湖的岛上。", "Tenochtitlan was built on an island in Lake Texcoco.", [], { era: ["约 1500 年（艺术化复原）", "c. 1500 (artistic reconstruction)"], civLinks: ["AZT"] }),
  S("antarctica", "南极冰原", "Antarctic Ice Sheet", "nature", 11, ["#cde4ff", "#ffffff"], "#eef6ff", "ice", "igloos", ["penguins", "birds"], ["snow", "clear", "aurora"], "ice", "frost", "南极冰盖平均厚度超过 2 千米。", "The Antarctic ice sheet averages over 2 km thick.", [E("queue", "企鹅排队", "Penguin queue", "南极企鹅在背景排队观看战斗。", "Penguins queue up to watch the fight.")]),
  S("research", "南极科研站", "Antarctic Research Station", "special", 11, ["#c8dcf8", "#f8fcff"], "#e6eef6", "ice", "lab-ice", ["penguins", "drones"], ["snow", "aurora", "night"], "ice", "frost", "南极科研站开展冰川、气候与天文研究。", "Antarctic stations study ice, climate and astronomy.", []),

  // Chapter 12 — 全球巅峰 / Global Summit
  S("futurecity", "未来超级都市", "Future Megacity", "special", 12, ["#5a7aff", "#c8e8ff"], "#8a9ab8", "megaskyline", "towers", ["drones", "screens", "train"], ["clear", "night", "rain"], "landmark", "electro", "虚构的未来城市：所有屋顶都是停机坪。", "A fictional future city where every roof is a landing pad.", []),
  S("artificialisland", "海上人工岛", "Artificial Island", "special", 12, ["#6fc8ff", "#e8fff8"], "#c8c0a0", "sea", "marina", ["boats", "drones", "cranes"], ["clear", "storm", "sunset"], "tide", "tropical", "虚构的人工岛：用集装箱堆出来的。", "A fictional island made of stacked containers.", []),
  S("controlcenter", "全球经济控制中心", "Global Economy Control Centre", "special", 12, ["#14182e", "#2c3460"], "#3a4060", "earth", "museum", ["screens", "robots"], ["night"], "market", "finance", "虚构的控制中心：大屏实时显示游戏内 GDP。", "A fictional control room showing in-game GDP live.", []),
  S("landmarkmuseum", "巨型地标博物馆", "Giant Landmark Museum", "special", 12, ["#e8dccc", "#fff8f0"], "#c8b8a0", "skyline", "museum", ["walkers", "crowd"], ["clear"], "landmark", "civic", "虚构的博物馆：地标模型一比一（缩小版）。", "A fictional museum of 1:1 (scaled-down) landmarks.", []),
  S("insidemap", "世界地图内部空间", "Inside the World Map", "special", 12, ["#1a2a5a", "#3a6aaa"], "#2a4a7a", "earth", "domes", ["satellites", "birds"], ["clear", "aurora"], "lowgrav", "space", "虚构空间：经纬线就是地板。", "A fictional space where the graticule is the floor.", []),

  // Chapter 13 — 超越地球 / Beyond Earth
  S("iss", "国际空间站", "International Space Station", "special", 13, ["#05060f", "#1a1e3a"], "#4a5068", "earth", "lab", ["satellites", "robots"], ["clear"], "lowgrav", "space", "国际空间站约 90 分钟绕地球一圈。", "The ISS orbits Earth about every 90 minutes.", [E("floatmall", "漂浮的万达", "Floating mall", "国际空间站中一座微型万达广场漂过窗户。", "A tiny shopping mall floats past the window.")]),
  S("moonbase", "月球基地", "Moon Base", "special", 13, ["#000000", "#20203a"], "#b8b8c0", "planet", "domes", ["robots", "satellites"], ["clear"], "lowgrav", "space", "月球表面重力约为地球的六分之一。", "Lunar gravity is about one sixth of Earth's.", []),
  S("mars", "虚构火星城市", "Fictional Mars City", "special", 13, ["#b8583a", "#f0a070"], "#c0603a", "planet", "domes", ["robots", "drones"], ["sand", "clear"], "sandstorm", "space", "虚构的火星城市；火星表面的沙尘暴可以覆盖全球。", "A fictional Mars city; Martian dust storms can cover the whole planet.", []),
  S("blackhole", "GDP 宇宙黑洞", "GDP Black Hole", "special", 13, ["#000000", "#2a0a3a"], "#1a0a2a", "stars", "blackhole", ["satellites"], ["clear"], "darkness", "space", "完全虚构：这里吞噬的是通货膨胀。", "Entirely fictional — it swallows inflation.", []),
  S("infinitemall", "无限万达广场", "Infinite Wanda Plaza", "special", 13, ["#ff9ad0", "#ffe8f8"], "#d8c0d0", "megaskyline", "mall", ["carts", "walkers", "screens"], ["clear", "night"], "shop", "electro", "完全虚构：广场里面还是广场。", "Entirely fictional — malls all the way down.", [E("mall3", "第 404 层万达", "Floor 404", "无限万达广场的指示牌：第 404 层未找到。", "Directory sign: floor 404 not found.")]),
];
export const SCENE: Record<string, SceneDef> = Object.fromEntries(SCENES.map(s => [s.id, s]));

// ---------------- chapters ----------------
export interface ChapterDef { n: number; name: [string, string]; blurb: [string, string]; scenes: string[]; midBoss: string; finalBoss: string; stages: [number, number] }
const C = (n: number, zh: string, en: string, bzh: string, ben: string, midBoss: string, finalBoss: string): ChapterDef =>
  ({ n, name: [zh, en], blurb: [bzh, ben], scenes: SCENES.filter(s => s.chapter === n).map(s => s.id), midBoss, finalBoss, stages: [(n - 1) * 12 + 1, n * 12] });
export const CHAPTERS: ChapterDef[] = [
  C(1, "小岛创业", "Island Start-up", "从一座太平洋小岛出发。", "Start out on a small Pacific island.", "hainan", "maryland"),
  C(2, "走出乡村", "Out of the Village", "离开海岸，穿过乡村与草原。", "Leave the coast for villages and grasslands.", "bavaria", "texas"),
  C(3, "城市崛起", "Rise of the City", "第一座真正的城市。", "Your first real city.", "hongkong", "shanghai"),
  C(4, "工业革命", "Industrial Revolution", "烟囱、流水线与冻土。", "Smokestacks, assembly lines and permafrost.", "shenzhen", "siberia"),
  C(5, "亚洲经济圈", "Asian Economic Rim", "外滩、涩谷、维港、山城。", "The Bund, Shibuya, Victoria Harbour, the mountain city.", "chongqing", "tokyo"),
  C(6, "欧洲之旅", "European Tour", "阿尔卑斯、巴黎、威尼斯与海峡。", "Alps, Paris, Venice and the Strait.", "paris", "istanbul"),
  C(7, "金融战争", "Finance Wars", "华尔街与天际线之巅。", "Wall Street and the top of the skyline.", "newyork", "dubai"),
  C(8, "国家权力中心", "Halls of Power", "虚构的卡通议会舞台。", "Fictional cartoon parliament stages.", "london", "paris"),
  C(9, "帝国回响", "Echoes of Empire", "历史场景，艺术化复原。", "Historical stages, artistically reconstructed.", "istanbul", "beijing"),
  C(10, "沙漠奇迹", "Desert Wonders", "金字塔、绿洲与丝路。", "Pyramids, oases and the Silk Road.", "guangdong", "cairo"),
  C(11, "世界尽头", "World's End", "雨林、安第斯与南极。", "Rainforest, Andes and Antarctica.", "hokkaido", "california"),
  C(12, "全球巅峰", "Global Summit", "未来城市与全球控制中心。", "Future cities and the control centre.", "dubai", "shanghai"),
  C(13, "超越地球", "Beyond Earth", "空间站、月球、火星与黑洞。", "Space station, Moon, Mars and the black hole.", "tokyo", "newyork"),
];
export const MAX_CHAPTER_STAGE = CHAPTERS[CHAPTERS.length - 1].stages[1];
export function chapterOf(stage: number): ChapterDef { const n = Math.min(CHAPTERS.length, Math.max(1, Math.ceil(stage / 12))); return CHAPTERS[n - 1]; }
/** Scene for a stage: every stage inside a chapter rotates through the chapter's scene variants. */
export function sceneForStage(stage: number): SceneDef { const ch = chapterOf(stage); const k = (Math.max(1, stage) - ch.stages[0]) % ch.scenes.length; return SCENE[ch.scenes[(k + ch.scenes.length) % ch.scenes.length]]; }
/** Deterministic weather for a stage/wave: rotates through the scene's weather list (day/night included). */
export function weatherFor(scene: SceneDef, stage: number, wave: number): Weather { return scene.weather[(stage * 7 + Math.floor((wave - 1) / 3)) % scene.weather.length]; }
export const isDark = (w: Weather, scene: SceneDef) => w === "night" || w === "aurora" || scene.sky[0] === "#000000" || scene.sky[0].startsWith("#0") || scene.sky[0].startsWith("#1") || scene.sky[0].startsWith("#2");

// ---------------- congress bills (fictional mechanics, no real-world positions) ----------------
export interface Bill { id: string; name: [string, string]; pro: [string, string]; con: [string, string] }
export const BILLS: Bill[] = [
  { id: "overtime", name: ["全民加班法案", "Universal Overtime Act"], pro: ["普通攻击频率 +30%", "+30% basic attack speed"], con: ["能量恢复 −40%", "−40% energy regeneration"] },
  { id: "microprotect", name: ["微型国家保护法案", "Microstate Protection Act"], pro: ["每 4 秒为生命最低的队友加 10% 护盾", "Shield the lowest ally for 10% every 4 s"], con: ["全队攻击 −10%", "Team −10% attack"] },
  { id: "transit", name: ["公共交通法案", "Public Transit Act"], pro: ["立即派 3 列卡通列车冲锋", "3 cartoon trains charge immediately"], con: ["本议案期间不能使用主动技能 3 秒", "Actives locked for 3 s"] },
  { id: "civrevival", name: ["文明复兴法案", "Civilisation Revival Act"], pro: ["文明能量 +60", "+60 civilisation energy"], con: ["全队生命 −8%", "Team −8% HP"] },
  { id: "mallexpand", name: ["购物中心扩建法案", "Mall Expansion Act"], pro: ["国库收益 ×2、全队攻速 +10%", "Treasury ×2, team +10% speed"], con: ["全队防御 −20%", "Team −20% defence"] },
  { id: "infrastructure", name: ["基建加速法案", "Infrastructure Acceleration Act"], pro: ["召唤 2 座临时防御塔", "Build 2 pop-up towers"], con: ["全队暴击 −8%", "Team −8% crit"] },
  { id: "austerity", name: ["紧缩预算法案", "Austerity Budget Act"], pro: ["全队伤害减免 +20%", "Team +20% damage reduction"], con: ["全队攻击 −15%", "Team −15% attack"] },
  { id: "freetrade", name: ["自由贸易法案", "Free Trade Act"], pro: ["全队吸血 +6%", "Team +6% lifesteal"], con: ["敌人攻速 +15%", "Enemies +15% attack speed"] },
];

// ---------------- pop-up shop ----------------
export interface ShopItem { id: string; name: [string, string]; cost: number; desc: [string, string] }
export const SHOP_ITEMS: ShopItem[] = [
  { id: "coffee", name: ["加班咖啡", "Overtime coffee"], cost: 3, desc: ["全队攻速 +20%，10 秒", "Team +20% speed for 10 s"] },
  { id: "umbrella", name: ["促销雨伞", "Promo umbrella"], cost: 4, desc: ["全队 15% 护盾", "Team 15% shield"] },
  { id: "bandage", name: ["打折创可贴", "Discount plasters"], cost: 4, desc: ["全队回复 15% 生命", "Team heals 15%"] },
  { id: "battery", name: ["充电宝", "Power bank"], cost: 5, desc: ["全队能量 +35", "Team +35 energy"] },
  { id: "firework", name: ["开业烟花", "Grand-opening fireworks"], cost: 6, desc: ["全体敌人 250% 伤害", "250% to every enemy"] },
];

/** Where each boss is fought. */
export const BOSS_SCENE: Record<string, string> = {
  shanghai: "lujiazui", tokyo: "tokyorail", newyork: "wallstreet", hongkong: "victoria", dubai: "dubai", chongqing: "chongqing", beijing: "forbidden", paris: "champs", london: "westminster",
  cairo: "giza", istanbul: "bosphorus", siberia: "siberia", texas: "grassland", hainan: "beach", maryland: "baltimore", bavaria: "alps", california: "techcenter", hokkaido: "antarctica", guangdong: "harbour", shenzhen: "techcenter",
};
