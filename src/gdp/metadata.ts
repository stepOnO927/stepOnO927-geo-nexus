// Data for the long-term systems (pure data, no imports of game logic):
// tech tree, exploration, artifacts, world events, gear sets, hidden entities,
// tutorial, team-slot unlocks and economic eras. Logic lives in meta.ts.
import type { HeroDef, Mods } from "./content";

type Tx = [string, string];

// ---------------- tech tree (7 branches; tier 3 is a choice between two) ----------------
export interface TechNode { id: string; branch: string; tier: 1 | 2 | 3 | 4; name: Tx; desc: Tx; cost: number; mods?: Mods; econ?: Record<string, number>; flag?: string; excl?: string }
export const BRANCHES: Record<string, Tx> = { industry: ["工业", "Industry"], finance: ["金融", "Finance"], transport: ["交通", "Transport"], urban: ["城市建设", "Urban"], combat: ["战斗", "Combat"], civ: ["文明研究", "Civilisation"], geo: ["地理科技", "Geo-tech"] };
const N = (id: string, branch: string, tier: TechNode["tier"], zh: string, en: string, dzh: string, den: string, cost: number, o: Partial<TechNode> = {}): TechNode => ({ id, branch, tier, name: [zh, en], desc: [dzh, den], cost, ...o });
export const TECH: TechNode[] = [
  N("mech", "industry", 1, "机械化", "Mechanisation", "全队攻击 +4%。", "Team +4% attack.", 2e4, { mods: { atkPct: 0.04 } }),
  N("automation", "industry", 2, "自动化工厂", "Automated Factory", "普通刷怪中每 20 秒出现一个机械助手（8 秒）。", "In normal waves a robot helper joins every 20 s (8 s).", 1.5e5, { flag: "techAutomation" }),
  N("heavy", "industry", 3, "重工业", "Heavy Industry", "召唤物生命 +40%。（与“精密制造”二选一）", "Summons +40% HP. (Exclusive with Precision)", 1e6, { flag: "techHeavy", excl: "precision" }),
  N("precision", "industry", 3, "精密制造", "Precision Manufacturing", "召唤物攻速 +30%。（与“重工业”二选一）", "Summons +30% attack speed. (Exclusive with Heavy Industry)", 1e6, { flag: "summonSpeed", excl: "heavy" }),
  N("robotics", "industry", 4, "机器人技术", "Robotics", "装备材料掉落 +30%。", "+30% material drops.", 6e6, { econ: { drop: 0.3 } }),
  N("banking", "finance", 1, "现代银行", "Modern Banking", "国库收益 +8%。", "+8% treasury.", 2e4, { econ: { treasury: 0.08 } }),
  N("dispatch", "finance", 2, "金融调度", "Finance Dispatch", "战斗中每 10 秒把能量最高队友的 10 点能量转给能量最低的队友。", "Every 10 s in battle, 10 energy moves from the fullest ally to the emptiest.", 1.5e5, { flag: "techDispatch" }),
  N("bonds", "finance", 3, "国债", "Government Bonds", "GDP 增长 +15%。（与“风险投资”二选一）", "+15% GDP growth. (Exclusive with Venture Capital)", 1e6, { econ: { gdp: 0.15 }, excl: "venture" }),
  N("venture", "finance", 3, "风险投资", "Venture Capital", "暴击伤害 +15%。（与“国债”二选一）", "+15% crit damage. (Exclusive with Bonds)", 1e6, { mods: { critDmg: 0.15 }, excl: "bonds" }),
  N("fintech", "finance", 4, "金融科技", "Fintech", "国库收益 +15%，金币掉落 +20%。", "+15% treasury, +20% gold.", 6e6, { econ: { treasury: 0.15, gold: 0.2 } }),
  N("roads", "transport", 1, "公路网", "Road Network", "全队攻速 +3%。", "Team +3% speed.", 2e4, { mods: { spdPct: 0.03 } }),
  N("hsrnet", "transport", 2, "高铁网络", "High-Speed Rail Network", "城市贸易路线收益 +20%。", "+20% trade-route income.", 1.5e5, { econ: { trade: 0.2 } }),
  N("ports", "transport", 3, "深水港", "Deep-Water Ports", "贸易路线上限 +1。（与“航空枢纽”二选一）", "+1 trade route. (Exclusive with Air Hub)", 1e6, { flag: "techPorts", excl: "airhub" }),
  N("airhub", "transport", 3, "航空枢纽", "Air Hub", "闪避 +4%。（与“深水港”二选一）", "+4% dodge. (Exclusive with Ports)", 1e6, { mods: { dodge: 0.04 }, excl: "ports" }),
  N("logistics", "transport", 4, "智能物流", "Smart Logistics", "城市收入 +20%，离线收益效率 +10%。", "+20% city income, +10% offline efficiency.", 6e6, { econ: { city: 0.2 }, flag: "techLogistics" }),
  N("zoning", "urban", 1, "城市规划", "Zoning", "城市建设费用 −8%。", "City upgrades −8% cost.", 2e4, { flag: "techZoning" }),
  N("popplan", "urban", 2, "人口规划", "Population Planning", "住宅区每级收益额外 +3%。", "Residential districts +3% per level.", 1.5e5, { flag: "techPop" }),
  N("parks", "urban", 3, "绿色城市", "Green City", "全队生命 +8%。（与“摩天楼”二选一）", "Team +8% HP. (Exclusive with Skyscrapers)", 1e6, { mods: { hpPct: 0.08 }, excl: "towers" }),
  N("towers", "urban", 3, "摩天楼", "Skyscrapers", "全队攻击 +6%。（与“绿色城市”二选一）", "Team +6% attack. (Exclusive with Green City)", 1e6, { mods: { atkPct: 0.06 }, excl: "parks" }),
  N("advarch", "urban", 4, "先进建筑", "Advanced Architecture", "解锁特殊设施槽。", "Unlocks the special-facility slot.", 6e6, { flag: "techSpecialSlot" }),
  N("drill", "combat", 1, "军事训练", "Drills", "命中 +5%。", "+5% accuracy.", 2e4, { mods: { acc: 0.05 } }),
  N("satnav", "combat", 2, "卫星导航", "Satellite Navigation", "追踪类子弹伤害 +20%，全队命中 +5%。", "+20% homing-bullet damage, +5% accuracy.", 1.5e5, { mods: { acc: 0.05 }, flag: "techSatnav" }),
  N("armor", "combat", 3, "复合装甲", "Composite Armour", "伤害减免 +5%。（与“精确打击”二选一）", "+5% damage reduction. (Exclusive with Precision Strike)", 1e6, { mods: { dr: 0.05 }, excl: "strike" }),
  N("strike", "combat", 3, "精确打击", "Precision Strike", "暴击 +5%。（与“复合装甲”二选一）", "+5% crit. (Exclusive with Composite Armour)", 1e6, { mods: { crit: 0.05 }, excl: "armor" }),
  N("doctrine", "combat", 4, "联合作战", "Joint Doctrine", "能量恢复 +15%。", "+15% energy regeneration.", 6e6, { flag: "teamEnergy" }),
  N("archaeo", "civ", 1, "考古研究", "Archaeology", "解锁遗址类探索地点。", "Unlocks ruin expeditions.", 2e4, { flag: "techArchaeo" }),
  N("museumtech", "civ", 2, "博物馆学", "Museology", "文明能量恢复 +20%。", "+20% civ energy regeneration.", 1.5e5, { flag: "civRegen:0.2" }),
  N("epigraphy", "civ", 3, "碑铭学", "Epigraphy", "考古池重复文明碎片 +50%。（与“实验考古”二选一）", "+50% shards from duplicate civilisations. (Exclusive with Experimental)", 1e6, { flag: "techEpigraphy", excl: "experimental" }),
  N("experimental", "civ", 3, "实验考古", "Experimental Archaeology", "文明技能消耗 −10。（与“碑铭学”二选一）", "Civ skills cost 10 less. (Exclusive with Epigraphy)", 1e6, { flag: "techCivCost", excl: "epigraphy" }),
  N("heritage", "civ", 4, "世界遗产", "World Heritage", "历史场景中全队攻击 +10%。", "Team +10% attack in historical scenes.", 6e6, { flag: "techHeritage" }),
  N("maps", "geo", 1, "制图学", "Cartography", "知识点获取 +20%。", "+20% knowledge points.", 2e4, { flag: "techMaps" }),
  N("gis", "geo", 2, "地理信息系统", "GIS", "探索时间 −20%。", "Expeditions take 20% less time.", 1.5e5, { flag: "techGIS" }),
  N("remote", "geo", 3, "遥感", "Remote Sensing", "探索稀有奖励概率 +25%。（与“极地科考”二选一）", "+25% rare expedition rewards. (Exclusive with Polar Science)", 1e6, { flag: "techRemote", excl: "polar" }),
  N("polar", "geo", 3, "极地科考", "Polar Science", "解锁南极探索地点。（与“遥感”二选一）", "Unlocks Antarctic expeditions. (Exclusive with Remote Sensing)", 1e6, { flag: "techPolar", excl: "remote" }),
  N("space", "geo", 4, "航天技术", "Space Technology", "解锁太空探索地点。", "Unlocks space expeditions.", 6e6, { flag: "techSpace" }),
];
export const TECH_BY = Object.fromEntries(TECH.map(t => [t.id, t])) as Record<string, TechNode>;

// ---------------- exploration ----------------
export interface Place { id: string; name: Tx; kind: "city" | "mountain" | "desert" | "island" | "ruin" | "port" | "station" | "special" | "polar" | "space"; ll: [number, number]; minutes: number; need?: string; loot: ("civ" | "blueprint" | "mats" | "cityShard" | "kp" | "artifact" | "quest")[]; civ?: string; artifacts?: string[] }
const PL = (id: string, zh: string, en: string, kind: Place["kind"], ll: [number, number], minutes: number, loot: Place["loot"], o: Partial<Place> = {}): Place => ({ id, name: [zh, en], kind, ll, minutes, loot, ...o });
export const PLACES: Place[] = [
  PL("andes", "安第斯山脉", "The Andes", "mountain", [-70, -15], 20, ["mats", "kp"]),
  PL("sahara", "撒哈拉沙漠", "Sahara", "desert", [5, 23], 30, ["mats", "blueprint"]),
  PL("pacific", "太平洋群岛", "Pacific Islands", "island", [170, -8], 15, ["mats", "kp", "quest"]),
  PL("alps", "阿尔卑斯山", "The Alps", "mountain", [10, 46.5], 25, ["kp", "blueprint"]),
  PL("rotterdamport", "鹿特丹港", "Port of Rotterdam", "port", [4.3, 51.9], 40, ["cityShard", "mats"]),
  PL("shanghaiport", "洋山港", "Yangshan Port", "port", [122, 30.6], 40, ["cityShard", "mats"]),
  PL("romeruins", "古罗马遗址", "Roman Ruins", "ruin", [12.5, 41.9], 45, ["civ", "artifact"], { need: "techArchaeo", civ: "ROM", artifacts: ["denarius", "mosaic"] }),
  PL("carthageruins", "迦太基遗址", "Carthage Ruins", "ruin", [10.3, 36.85], 45, ["civ", "artifact"], { need: "techArchaeo", civ: "CAR", artifacts: ["amphora"] }),
  PL("xian", "西安古城", "Xi'an", "ruin", [108.9, 34.3], 60, ["civ", "artifact"], { need: "techArchaeo", civ: "HAN", artifacts: ["hanbronze", "tangsancai"] }),
  PL("giza", "吉萨高原", "Giza Plateau", "ruin", [31.1, 30], 60, ["civ", "artifact"], { need: "techArchaeo", civ: "EGY", artifacts: ["scarab"] }),
  PL("istanbulwalls", "君士坦丁堡城墙", "Walls of Constantinople", "ruin", [28.9, 41], 60, ["civ", "artifact"], { need: "techArchaeo", civ: "BYZ", artifacts: ["byzmosaic"] }),
  PL("samarkand", "丝路绿洲", "Silk Road Oasis", "ruin", [60.6, 41.4], 75, ["civ", "artifact"], { need: "techArchaeo", civ: "KHW", artifacts: ["silk", "ledgercoin"] }),
  PL("cusco", "库斯科", "Cusco", "ruin", [-72, -13.5], 75, ["civ", "artifact"], { need: "techArchaeo", civ: "INC", artifacts: ["quipu"] }),
  PL("teotihuacan", "墨西哥谷地", "Valley of Mexico", "ruin", [-98.8, 19.7], 75, ["civ", "artifact"], { need: "techArchaeo", civ: "AZT", artifacts: ["sunstone"] }),
  PL("persepolis", "波斯高原", "Persian Plateau", "ruin", [52.9, 29.9], 75, ["civ", "artifact"], { need: "techArchaeo", civ: "SAS", artifacts: ["silverplate"] }),
  PL("karakorum", "蒙古草原", "Mongolian Steppe", "ruin", [102.8, 47.2], 90, ["civ", "artifact"], { need: "techArchaeo", civ: "MON", artifacts: ["paiza"] }),
  PL("nanjing", "明代南京", "Ming Nanjing", "ruin", [118.8, 32.1], 90, ["civ", "artifact"], { need: "techArchaeo", civ: "MING", artifacts: ["porcelain", "shipmodel"] }),
  PL("dali", "大理", "Dali", "ruin", [100.2, 25.6], 90, ["civ", "artifact"], { need: "techArchaeo", civ: "DAL", artifacts: ["dalipagoda"] }),
  PL("pella", "马其顿故地", "Ancient Macedon", "ruin", [22.5, 40.75], 90, ["civ", "artifact"], { need: "techArchaeo", civ: "MAC", artifacts: ["tetradrachm"] }),
  PL("baghdad", "巴格达", "Baghdad", "ruin", [44.4, 33.3], 90, ["civ", "artifact"], { need: "techArchaeo", civ: "ABB", artifacts: ["astrolabe"] }),
  PL("yinchuan", "贺兰山", "Helan Mountains", "ruin", [105.9, 38.8], 90, ["civ", "artifact"], { need: "techArchaeo", civ: "XIA", artifacts: ["xiascript"] }),
  PL("tokyolab", "筑波科学城", "Tsukuba Science City", "city", [140.1, 36.1], 50, ["blueprint", "kp"]),
  PL("svalbard", "斯瓦尔巴种子库", "Svalbard Seed Vault", "station", [15.5, 78.2], 120, ["kp", "quest"]),
  PL("antarctic1", "罗斯冰架", "Ross Ice Shelf", "polar", [175, -81], 120, ["kp", "quest"], { need: "techPolar" }),
  PL("antarctic2", "南极点科考站", "South Pole Station", "polar", [0, -90], 180, ["kp", "quest", "blueprint"], { need: "techPolar" }),
  PL("antarctic3", "企鹅聚居地", "Penguin Colony", "polar", [-60, -64], 120, ["quest", "mats"], { need: "techPolar" }),
  PL("orbit", "近地轨道", "Low Earth Orbit", "space", [0, 0], 240, ["quest", "blueprint"], { need: "techSpace" }),
  PL("moon", "月球", "The Moon", "space", [0, 0], 300, ["quest", "kp"], { need: "techSpace" }),
];

// ---------------- artifacts (fictional in-game collectibles describing real, documented object types) ----------------
export interface Artifact { id: string; series: string; name: Tx; desc: Tx; ref: string }
const A = (id: string, series: string, zh: string, en: string, dzh: string, den: string, ref: string): Artifact => ({ id, series, name: [zh, en], desc: [dzh, den], ref });
export const ARTIFACTS: Artifact[] = [
  A("denarius", "ROM", "罗马第纳里乌斯银币", "Roman denarius", "罗马共和国与帝国时期的标准银币，约公元前 211 年开始铸造。", "Rome's standard silver coin, first minted around 211 BC.", "Wikipedia: Denarius"),
  A("mosaic", "ROM", "罗马镶嵌画", "Roman mosaic", "用小块石子或玻璃（tesserae）拼成的地面或墙面装饰。", "Floor or wall decoration made of small stone or glass pieces (tesserae).", "Wikipedia: Roman mosaic"),
  A("amphora", "CAR", "布匿双耳瓶", "Punic amphora", "地中海贸易中盛放葡萄酒与橄榄油的陶罐。", "Clay jars that carried wine and olive oil across the Mediterranean.", "Wikipedia: Amphora"),
  A("hanbronze", "HAN", "汉代青铜器", "Han bronze vessel", "汉代墓葬中常见的青铜容器与灯具。", "Bronze vessels and lamps common in Han-dynasty tombs.", "Wikipedia: Han dynasty art"),
  A("tangsancai", "TANG", "唐三彩", "Tang sancai", "以黄、绿、白等色釉烧制的唐代低温陶器。", "Tang-dynasty lead-glazed pottery in yellow, green and white.", "Wikipedia: Sancai"),
  A("scarab", "EGY", "圣甲虫护身符", "Scarab amulet", "古埃及常见的甲虫形护身符与印章。", "Beetle-shaped amulets and seals common in ancient Egypt.", "Wikipedia: Scarab (artifact)"),
  A("byzmosaic", "BYZ", "拜占庭金底镶嵌", "Byzantine gold mosaic", "以金箔玻璃为底的拜占庭教堂镶嵌画。", "Byzantine church mosaics on gold-leaf glass grounds.", "Wikipedia: Byzantine mosaics"),
  A("silk", "KHW", "丝绸残片", "Silk fragment", "沿丝绸之路流通的丝织品。", "Silk textiles traded along the Silk Road.", "Wikipedia: Silk Road"),
  A("ledgercoin", "KHW", "花剌子模铜币", "Khwarazmian coin", "花剌子模王朝铸造的钱币。", "Coins struck by the Khwarazmian dynasty.", "Wikipedia: Khwarazmian dynasty"),
  A("quipu", "INC", "奇普结绳", "Quipu", "印加用绳结记录数字与信息的工具。", "Knotted cords the Inca used to record numbers and information.", "Wikipedia: Quipu"),
  A("sunstone", "AZT", "太阳石复制品", "Sun Stone replica", "阿兹特克太阳石是一块雕刻的巨大玄武岩圆盘（此为游戏内复制品）。", "The Aztec Sun Stone is a huge carved basalt disc (in-game replica).", "Wikipedia: Aztec calendar stone"),
  A("silverplate", "SAS", "萨珊银盘", "Sasanian silver plate", "萨珊王朝以狩猎场景装饰的银盘。", "Sasanian silver plates decorated with hunting scenes.", "Wikipedia: Sasanian art"),
  A("paiza", "MON", "牌子（通行牌）", "Paiza", "蒙古帝国官员与使者持有的通行令牌。", "Tablets carried by Mongol officials and envoys as passes.", "Wikipedia: Paiza"),
  A("porcelain", "MING", "明代青花瓷", "Ming blue-and-white porcelain", "以钴料绘制纹饰的明代瓷器。", "Ming porcelain painted with cobalt blue.", "Wikipedia: Blue and white pottery"),
  A("shipmodel", "MING", "宝船模型", "Treasure-ship model", "郑和下西洋船队的游戏内模型（实际尺寸存在学术争议）。", "In-game model of Zheng He's fleet (real dimensions are debated).", "Wikipedia: Chinese treasure ship"),
  A("dalipagoda", "DAL", "崇圣寺三塔模型", "Three Pagodas model", "大理崇圣寺三塔的游戏内模型。", "In-game model of the Three Pagodas of Dali.", "Wikipedia: Three Pagodas"),
  A("tetradrachm", "MAC", "亚历山大四德拉克马", "Alexander tetradrachm", "亚历山大大帝时期广泛流通的银币。", "Silver coins widely circulated under Alexander the Great.", "Wikipedia: Tetradrachm"),
  A("astrolabe", "ABB", "星盘", "Astrolabe", "阿拔斯时期学者改进并广泛使用的天文仪器。", "Astronomical instrument refined by scholars in the Abbasid era.", "Wikipedia: Astrolabe"),
  A("xiascript", "XIA", "西夏文刻本", "Tangut-script print", "以西夏文印刷的书页。", "Pages printed in the Tangut script.", "Wikipedia: Tangut script"),
];
export const ARTIFACT_BY = Object.fromEntries(ARTIFACTS.map(a => [a.id, a])) as Record<string, Artifact>;

// ---------------- world events (rotate every 30 real minutes; the next one is always previewed) ----------------
export interface WorldEvent { id: string; name: Tx; desc: Tx; counter: Tx; good: boolean; econ?: Record<string, number>; flag?: string }
export const EVENTS: WorldEvent[] = [
  { id: "expo", name: ["全球贸易博览会", "Global Trade Expo"], desc: ["贸易路线收益 +30%。", "+30% trade-route income."], counter: ["多建贸易路线。", "Build more trade routes."], good: true, econ: { trade: 0.3 } },
  { id: "tourism", name: ["旅游旺季", "Tourist Season"], desc: ["国库收益 +20%。", "+20% treasury."], counter: ["升级旅游区。", "Upgrade tourism districts."], good: true, econ: { treasury: 0.2 } },
  { id: "breakthrough", name: ["科技突破", "Tech Breakthrough"], desc: ["科技研究费用 −25%。", "Research costs −25%."], counter: ["趁机研究科技。", "Research now."], good: true, flag: "techSale" },
  { id: "boom", name: ["建筑狂潮", "Building Boom"], desc: ["城市建设费用 −20%。", "City upgrades −20%."], counter: ["趁机升级城市。", "Upgrade cities now."], good: true, flag: "citySale" },
  { id: "industrial", name: ["工业革命", "Industrial Revolution"], desc: ["装备材料掉落 +50%。", "+50% material drops."], counter: ["多刷怪。", "Farm more."], good: true, econ: { drop: 0.5 } },
  { id: "jam", name: ["交通大堵塞", "Gridlock"], desc: ["敌方近战移动 −30%，国库收益 −10%。", "Enemy melee −30% speed; −10% treasury."], counter: ["多用远程与召唤角色；建设交通区。", "Lean on ranged/summoners; build transport."], good: false, econ: { treasury: -0.1 }, flag: "eventJam" },
  { id: "recession", name: ["全球经济衰退", "Global Recession"], desc: ["国库收益 −15%，但 Boss 奖励 +30%。", "−15% treasury, but +30% boss rewards."], counter: ["这段时间专心打 Boss。", "Focus on bosses meanwhile."], good: false, econ: { treasury: -0.15 }, flag: "eventRecession" },
  { id: "summit", name: ["微型国家峰会", "Microstate Summit"], desc: ["微型国家角色攻击 +20%。", "Microstate characters +20% attack."], counter: ["派微型国家上场。", "Field microstates."], good: true, flag: "eventSummit" },
  { id: "expoHist", name: ["历史文明展览", "Civilisation Expo"], desc: ["文明能量恢复 +50%。", "+50% civ energy regeneration."], counter: ["带上文明助阵。", "Bring a civilisation."], good: true, flag: "civRegen:0.5" },
  { id: "malls", name: ["万达广场无限增殖", "Wanda Plaza Proliferation"], desc: ["波次中出现会走路的购物中心怪物，击败后额外掉落商业设施材料。", "Walking-mall monsters join waves; they drop extra mall materials."], counter: ["准备高质量（破甲）输出。", "Bring high-quality (armour-piercing) damage."], good: true, flag: "eventMalls" },
  { id: "meeting", name: ["史上最短会议", "The Shortest Meeting Ever"], desc: ["战斗开始时所有微型国家角色立即释放一次主动技能。", "All microstate characters fire their active at battle start."], counter: ["派微型国家上场。", "Field microstates."], good: true, flag: "eventMeeting" },
  { id: "giants", name: ["巨型建筑入侵", "Giant Building Invasion"], desc: ["精英波次的敌人生命 +30%，击败后掉落金币 ×2。", "Elite enemies +30% HP; they drop ×2 gold."], counter: ["精英波前确认阵容。", "Check your squad before elite waves."], good: false, flag: "eventGiants" },
];
export const EVENT_PERIOD_MS = 30 * 60 * 1000;

// ---------------- gear sets (3 pieces of the set's members) ----------------
export interface GearSet { id: string; name: Tx; members: string[]; desc: Tx; flag: string }
export const SETS: GearSet[] = [
  { id: "finance", name: ["金融三件套", "Finance Trio"], members: ["nyse", "lse", "swissbank", "centralbank", "hkex", "tse", "marinabay", "ifc", "frankfurt", "stamp", "piggy", "moneyprinter"], desc: ["队友生命低于 30% 时自动为其购买 25% 护盾（每人 15 秒）。", "Allies under 30% get an emergency 25% shield (15 s per ally)."], flag: "setFinance" },
  { id: "ruins", name: ["古代遗迹套装", "Ancient Ruins Set"], members: ["giza", "colosseum", "wall", "tajmahal", "machu", "petra", "angkor", "stonehenge", "parthenon", "chichen", "moai", "alhambra", "borobudur", "potala", "teotihuacan", "terracotta", "templeofheaven", "hagiasophia"], desc: ["每 20 秒召唤一名历史守卫（军团兵，10 秒）。", "Every 20 s an honour guard (legionary) joins for 10 s."], flag: "setRuins" },
  { id: "transit", name: ["高速交通套装", "High-Speed Transit Set"], members: ["hsr", "maglev", "channeltunnel", "airport", "railhub", "hzmb", "panama", "suez", "kiel", "corinth", "hsrsword"], desc: ["普通攻击后小幅移动：每次攻击后 0.5 秒内闪避 +15%。", "Shuffle after each attack: +15% dodge for 0.5 s."], flag: "setTransit" },
  { id: "micro", name: ["微型国家套装", "Microstate Set"], members: ["konbini", "arcade", "foodcourt", "hawker", "souk", "galleria", "airportmall", "slingshot", "vegas"], desc: ["召唤物命中时，召唤者协同射击一次（每 1 秒最多一次）。", "When a summon hits, its owner fires a joint shot (max once per second)."], flag: "setMicro" },
  { id: "mall", name: ["购物中心套装", "Shopping Mall Set"], members: ["wanda", "mall", "mall2", "market", "outlet", "duty", "bazaar", "hyper", "nightmarket"], desc: ["Boss 战中每 30 秒开张 8 秒临时商店（击杀小怪与命中 Boss 获得战斗币）。", "In boss fights a pop-up shop opens every 30 s for 8 s (coins from adds and boss hits)."], flag: "setMall" },
];

// ---------------- hidden entities (special category — not sovereign states) ----------------
export interface HiddenDef { id: string; name: Tx; cond: Tx; hero: HeroDef; color: string; glyph: string }
const B = (atk: number, hp: number, def: number, spd: number, extra: Mods = {}): Mods => ({ atk, hp, def, spd, crit: 0.05, critDmg: 1.5, acc: 1, ...extra });
export const HIDDEN: HiddenDef[] = [
  { id: "X_WANDA", name: ["超级万达广场", "Super Wanda Plaza"], cond: ["拥有 10 种不同的商业设施装备。", "Own 10 different plaza (shopping) gear types."], color: "#e83a5a", glyph: "∞",
    hero: { id: "X_WANDA", rarity: "EX", title: ["无限扩张", "Infinite Expansion"], build: "economy", base: B(16, 200, 10, 1, { treasury: 0 } as any), grade: { atk: "A", hp: "S", def: "A", spd: "B" }, normal: { name: ["购物车", "Trolley"], mult: 1 },
      passive: { name: ["再开一家", "One More Branch"], desc: ["国库收益 +50%；商业设施槽 +2。", "+50% treasury; +2 plaza slots."], econ: { treasury: 0.5 } },
      active: { name: ["开业大促", "Grand Opening"], desc: ["召唤 2 座防御摩天楼（10 秒）并对全体敌人造成 200%。", "Two guard towers (10 s) and 200% to all enemies."], cd: 12, fx: [{ k: "summonUnit", unit: "building", n: 2, dur: 10 } as any, { k: "dmg", mult: 2, aoe: true }] },
      ult: { name: ["无限万达", "Infinite Wanda"], desc: ["10 秒内掉落 ×3，全队攻击 +30%。", "×3 loot and team +30% attack for 10 s."], fx: [{ k: "loot", treasuryMult: 3 }, { k: "teamBuff", stat: "atkPct", add: 0.3, dur: 10 } as any] },
      weak: ["占地面积太大。", "Takes up a lot of space."], anim: "stomp" } },
  { id: "X_PENGUIN", name: ["南极企鹅委员会", "Antarctic Penguin Committee"], cond: ["完成全部 3 个南极探索地点。", "Complete all 3 Antarctic expeditions."], color: "#2a3a5a", glyph: "🐧",
    hero: { id: "X_PENGUIN", rarity: "EX", title: ["冰原议事会", "Council of the Ice"], build: "summoner", base: B(14, 180, 9, 1.1), grade: { atk: "A", hp: "A", def: "A", spd: "A" }, normal: { name: ["雪球", "Snowball"], mult: 1 },
      passive: { name: ["集体投票", "Group Vote"], desc: ["每 12 秒召唤一只企鹅助手（10 秒）。", "A penguin helper every 12 s (10 s)."], triggers: [{ on: "attack", icd: 12, fx: [{ k: "summonUnit", unit: "penguin", n: 1, dur: 10 } as any] }] },
      active: { name: ["冰面滑行", "Belly Slide"], desc: ["召唤 3 只企鹅并使全体敌人 1 秒眩晕（受递减规则约束）。", "Three penguins and stun all enemies 1 s (DR applies)."], cd: 13, fx: [{ k: "summonUnit", unit: "penguin", n: 3, dur: 10 } as any, { k: "dmg", mult: 1, aoe: true, stunChance: 1, stunDur: 1 }] },
      ult: { name: ["全体通过", "Motion Carried"], desc: ["召唤 6 只企鹅，全队 25% 护盾。", "Six penguins; team 25% shield."], fx: [{ k: "summonUnit", unit: "penguin", n: 6, dur: 12 } as any, { k: "teamShield", pct: 0.25, dur: 8 } as any] },
      weak: ["怕热。", "Dislikes heat."], anim: "hop" } },
  { id: "X_ISS", name: ["国际空间站", "International Space Station"], cond: ["研究“航天技术”并完成 2 个太空探索。", "Research Space Technology and complete 2 space expeditions."], color: "#3a5aa8", glyph: "🛰",
    hero: { id: "X_ISS", rarity: "EX", title: ["轨道观测者", "Orbital Observer"], build: "crit", base: B(18, 160, 8, 1, { crit: 0.15, acc: 1.3 }), grade: { atk: "S", hp: "B", def: "B", spd: "A" }, normal: { name: ["太阳能光束", "Solar beam"], mult: 1 },
      passive: { name: ["90 分钟一圈", "Every 90 Minutes"], desc: ["命中 +30%；子弹贯穿 1 个额外敌人。", "+30% accuracy; bullets pierce one extra enemy."], mods: { acc: 0.3 } },
      active: { name: ["轨道打击", "Orbital Ping"], desc: ["3 道 300% 光束。", "Three 300% beams."], cd: 12, fx: [{ k: "volley", n: 3, mult: 3 } as any] },
      ult: { name: ["低重力舱", "Zero-G Module"], desc: ["全队 4 秒内对范围攻击完全闪避，闪避 +20%。", "Team dodges area attacks for 4 s; +20% dodge."], fx: [{ k: "relocate", dur: 4 } as any, { k: "teamBuff", stat: "dodge", add: 0.2, dur: 4 } as any] },
      weak: ["离地太远。", "Very far away."], anim: "float" } },
  { id: "X_LOST", name: ["古代失落城市", "The Lost Ancient City"], cond: ["集齐博物馆全部文物。", "Collect every artifact in the museum."], color: "#a8884a", glyph: "◈",
    hero: { id: "X_LOST", rarity: "EX", title: ["沙下之城", "City Beneath the Sand"], build: "tank", base: B(15, 240, 12, 0.9, { dr: 0.08 }), grade: { atk: "A", hp: "SS", def: "S", spd: "C" }, normal: { name: ["遗物", "Relic"], mult: 1 },
      passive: { name: ["千年城墙", "Millennial Walls"], desc: ["受到致命攻击时以 30% 生命存活一次。", "Survive one lethal hit at 30%."], surviveOnce: 0.3 },
      active: { name: ["出土", "Excavation"], desc: ["文明能量 +40，全队 20% 护盾。", "+40 civ energy; team 20% shield."], cd: 14, fx: [{ k: "civEnergy", n: 40 } as any, { k: "teamShield", pct: 0.2, dur: 8 } as any] },
      ult: { name: ["重见天日", "Rediscovered"], desc: ["以 100% 效果免费发动助阵文明技能。", "Fire the assisting civ's skill at 100% for free."], fx: [{ k: "civEcho", scale: 1 } as any] },
      weak: ["进场很慢。", "Slow to arrive."], anim: "stomp" } },
];

// ---------------- team slots & tutorial ----------------
export const SLOT_STAGES = [1, 3, 8, 15, 25]; // max stage needed for slot 1..5 (spec §02: open the squad gradually)
export interface TutStep { id: string; zh: string; en: string; hint: [string, string] }
export const TUTORIAL: TutStep[] = [
  { id: "pick", zh: "就是我了！这片小岛就是我们的起点。", en: "That's me! This little island is where it all starts.", hint: ["已选择国家", "Country chosen"] },
  { id: "city", zh: "我们有一座初始城市了，虽然现在只是个渔村……", en: "We have a starting town. It's a fishing village… for now.", hint: ["查看“城市”页", "Open the City tab"] },
  { id: "weapon", zh: "这把基础武器先凑合用。", en: "This basic weapon will do for now.", hint: ["在“装备”页装备一件武器", "Equip a weapon in Gear"] },
  { id: "kill", zh: "第一只怪！看我挥手发国旗！", en: "First monster! Watch me wave and fire flags!", hint: ["击败第一只怪物", "Defeat the first monster"] },
  { id: "auto", zh: "自动战斗开着就行，我自己会打。", en: "Leave auto battle on — I can handle this.", hint: ["保持自动推进", "Keep auto-push on"] },
  { id: "pull", zh: "万达广场？岛上好像没地方放了……算了，叠起来！", en: "A Wanda Plaza? There's no room on the island… fine, stack it!", hint: ["在“召唤”页抽一次地标", "Do a landmark pull"] },
  { id: "cityup", zh: "盖楼！盖楼！", en: "Build! Build!", hint: ["升级一次城市区域", "Upgrade a city district"] },
  { id: "boss", zh: "这家伙的 GDP 怎么比我的血量还长？", en: "How is that guy's GDP longer than my health bar?", hint: ["挑战第一个城市 Boss", "Challenge your first city boss"] },
  { id: "slot2", zh: "第二个位置开了，找个队友！", en: "Slot two is open — find a teammate!", hint: ["到第 3 关解锁第二个阵容位", "Reach stage 3 for the 2nd slot"] },
  { id: "squad", zh: "五个人一起跳舞才热闹！", en: "Five of us dancing together — now that's a party!", hint: ["到第 25 关解锁完整五人阵容", "Reach stage 25 for the full squad"] },
];

// ---------------- economic eras ----------------
export const ERA = { needRank: 10, gdpPerEra: 0.05, maxEras: 5 };
