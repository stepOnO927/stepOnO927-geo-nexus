# GEO//NEXUS

**未来科技风网页地理竞技游戏 · A futuristic web geography battle game**

🌐 **官网 / Play:** https://stepono927.github.io/stepOnO927-geo-nexus/

点亮地图、识别旗帜、在无边界地图上精确落点（计分精确到 0.1 分），并和朋友同屏对决。全部地理数据来自 Natural Earth、mledoze/countries、世界银行等可核查来源，不依赖任何 AI 接口。

Light up the map, identify flags, pin countries on a borderless map (scored to 0.1 point), and duel a friend on the same device. All geographic data comes from verifiable open sources; no AI API is used at runtime.

## 已上线功能 / What ships today

| # | 模式 / Mode | 内容 |
|---|---|---|
| 01 | GLOBAL DOMINATION 全球征服 | 195国 / 六大洲 / 世界首都；批量输入、中英混输、限时、无边界专家模式、**一刀切 ONE SWEEP**；**暂停**（Esc，停表并隐藏地图）与**求助**（标出一个未找到的目标 + 国旗/区域/首字母/首都/邻国/人口提示，可揭晓名称；求助成绩单独记榜） |
| 02 | FLAG INTELLIGENCE 国旗情报 | 7 级难度（L07 需解锁）+ 世界 / 地区与领地 / 相似旗帜题库；10/20/50/无限 |
| 03 | UNKNOWN NATION 这是哪个国家？ | 12 秒自动解锁情报，1000→200 分，猜错 −100 |
| 04 | PRECISION STRIKE 精确定位 | 1:10m 真实国界判定，球面最近边界距离，**0.1 分精度** |
| 05 | CAPITAL STRIKE 首都定位 | 无边界地图上点出首都位置；GeoGuessr 世界地图指数模型，单题 **5000 分**、五题 **25000 分** |
| 06 | BORDER CHAINS 边境连锁 | 最短路线 / 禁止经过 / 必须经过 / 限定步数，出题前 BFS 验证有解 |
| 07 | SILHOUETTE 国家剪影 | 等积方位投影真实轮廓，5 级难度（旋转、统一尺寸、去内部细节） |
| 08 | CAPITAL PROTOCOL 首都协议 | 国家⇄首都、手动输入、60 秒连击、易混首都专项；多首都规则 |
| 09 | HIGHER OR LOWER 地理对决 | 面积、人口（世界银行 2025）、密度、邻国数 |
| VS | 同屏双人 Local duel | 闪电对决 / 综合竞技、领土争夺、定位对决、生存挑战 |
| — | 系统 | 结算评级 S+…F、连击 COMBO→BEYOND HUMAN、10 个成就、本地档案与掌握地图、智能复习、每日挑战（全球同种子）、中英文切换、音量/静音/礼花/减少动效 |

### CLASSIC II — ATLAS UNLIMITED（`#/classic`）
- **90 级经典段位**（`#/rank`）：18 个大段位 × V–I。从企鹅王国、北极熊共和国一直到地球管理员、银河制图师。每个大段位都有独立的徽章轮廓、配色、徽记和晋升场景。排位积分 CRP 与 GDP WARS 战斗力完全分开，晋级门槛按大段位配置（100 / 150 / 200 / …）。
- **CRP 规则**：只有排位赛、官方特殊挑战（段位 Boss，每天首胜一次）会改变 CRP；练习、每日挑战、自制挑战都不计。表现分综合正确率、难度、速度和连续正确；高于期望才加分，失利按一半扣，最少 3 分的胜场保底。另有 2 场晋级保护和大段位保底，没有每日衰减。
- **晋级考试**：第 3、4、6、7、9、11、14、17、18 个大段位要考试才能进入（即企鹅王国 V 之后第 2、3、5、6、8、10、13、16、17 次大段位晋升）。考试失败不扣 CRP，可以随时练习。
- **90 份段位奖励**：全部提前可见，每个小段位首次达到时领取一次，降级不会重复发放。奖励会直接写入 GDP WARS 存档；还没有存档时先排队，开始游戏时一次性到账。小段位分档：V 是宝石、金币和材料，IV 是商业设施和材料，III 是装备，II 是稀有物品或碎片，I 是角色、文明或限定装备。每个大段位的专属角色（企鹅王国、北极熊共和国、马耳他、南斯拉夫、德意志帝国、大英帝国、世界联合体、地球……）都用现有 ID 发放。
- **晋升仪式**：小段位用简短动画，大段位有完整的主题场景转场和新角色登场，可以跳过，并支持“减少动态效果”。
- **段位 Boss**：伤害只来自答题，装备不影响伤害。答对造成伤害，连击加成，精准作答暴击；Boss 血量低于 25% 时触发“一刀切”超级攻击（一次输入一组国家），题型随阶段切换。首次击败的奖励发放到 GDP WARS。
- **旗帜 L05 / L06**：L05 大师的题库扩大为相似旗帜、最难一档国家、全部领地及其他易混国旗（177 面），三个干扰项都是按颜色布局（含镜像）算出的最相似旗帜，速度奖励改为 8 秒内递减。L06「不可能」有 634 面民族 / 部落旗、冷门一级行政区旗和历史政权旗，六选一，干扰项来自同类的相似旗帜，经验值 ×4。L07「深渊」有 115 面非洲族群、历史政权、城堡卫队及要塞旗帜，同类六选一，答题前隐藏年代与地区提示。完成 L06 50 题单局且至少答对 38 题即可永久解锁到本地档案。
- **卫星侦察 / 国徽档案**：NASA 公有领域卫星图（含夜间灯光）和 193 国国徽（Wikimedia Commons，逐图标注作者与许可）。
- **在线**：全球排行榜（自愿开启）和在线对战（`#/online`，快速匹配或房间码），后端为 Supabase。
- **新玩法**（`#/c/<id>`）：地图点名（含 21 国一级行政区，可选有无国界、缩放和全球视图）、坐标大师（含反向写经纬度，按真实误差计分）、时间机器、环球旅行、寻找共同点、国家接龙、国旗找茬、边界侦探、国土切片、消失的国家、地理排序、地图排雷、全球记忆、极限长名称、国家描述、世界地理混合考试、地理宾果（4×4 国家宾果 + 题型宾果）、世界拼图（自由拖拽旋转）、地理密室（12 个案件）。每个玩法都有独立计分、难度、题库和结算页。
- **每日官方挑战**（`#/daily`）：全球同一种子，每周轮换主题，可回顾往期，没有连续登录惩罚。**掌握度图鉴**（`#/mastery`）：按题型类别记录掌握情况，地图分 5 级上色，国家和洲级各有奖励。**错题研究所**（`#/lab`）：记录易混国家对，提供对比和针对性训练，不扣 CRP。**地理工坊**（`#/workshop`）：自定义挑战，含 7 个预设，可用挑战码分享，不计排位。**本地排行榜**（`#/boards`）：只显示本设备纪录，明确标注为本地，不用虚构玩家。**经典成就**（`#/achievements2`）：奖励发放到 GDP WARS。
- **无限商业设施**（GDP WARS → 🏬 总部）：每种设施数量无上限，用 BigInt 精确累加，没有衰减；概率类属性用饱和函数换算，永远不会到 100%。数量里程碑从 10 到 1,000,000，100 / 1000 / 10000 台设施会解锁特殊战斗效果。大数显示支持 K…Qi、万/亿/万亿和科学计数法，永远不会显示 Infinity。默认使用原创名称，可切换为参考品牌名。

### GDP WARS — WORLD STAGES（全球场景与章节）

84 个场景、13 个章节、地平线构图（建筑立在地平线上，战斗在透视地面上，角色按远近缩放并带脚下阴影）、六层视差、37 种动态背景物体、10 种天气与昼夜、25 种会真正影响战斗的环境机制（均有预警）、历史场景文明联动演出、Boss 登场与阶段场景变化、彩蛋、场景图鉴/训练/欣赏模式、程序生成原创音乐、三档画质。另补上了科技树、世界探索、文物博物馆、世界事件、新闻台、隐藏角色、装备套装/锁定/重铸/继承/额外槽位、经济纪元、新手教程、好友切磋码，以及 83 国家 / 43 城市（含 18 个新首都）/ 1 个绝版角色 / 100 地标 / 30 武器 / 25 怪物 / 20 Boss / 12 羁绊的内容量。

### GDP WARS — UPDATE II「文明觉醒」

五人小队（2 前排 + 3 后排）+ 远古文明助阵位、5 种阵型与拖拽编队、预设与一键推荐；子弹真实飞行、命中才结算的新战斗引擎（9 种武器弹道，canvas 批量绘制）；人口决定攻击频率、人均 GDP 决定攻击质量（世界银行 2023）；每名角色两条以上技能路线（Lv10/25/50/75/100）；瑙鲁“小岛奇兵！！！”；12 个特殊城市角色、16 个远古文明与文明馆、8 个机制羁绊、多阶段 Boss 与 Boss 战角色切换。详见 [KNOWN_ISSUES.md](KNOWN_ISSUES.md) 的 UPDATE II 部分。

### GDP WARS — 国家拟人养成 RPG（`#/gdp`，第一阶段）

独立模块，卡通画风，不影响主游戏任何计分。

- **角色**：21 个国家角色（N 到 EX 共七档），身体就是该国真实国土轮廓（Natural Earth 1:10m），用本国国旗填充，有眼睛、嘴巴、四肢、表情，以及待机、行走、攻击、闪避、受击、死亡、胜利、跳舞、技能动画；每人都有普攻、被动、主动、终极技能和独立成长曲线。4 个初始小国（瑙鲁、图瓦卢、多米尼克、基里巴斯）各有成长路线。
- **经济**：GDP、国库资金、黄金、地理知识点四种资源，GDP 与国库分离；自动战斗、精英波次、重复刷关、离线收益（上限 8 小时、50% 效率）。194 个 AI 国家以真实 GDP 为起点、按五种策略增长，超越时有动画和对手的搞笑台词。
- **装备**：50 件世界地标 + 20 件搞笑武器，随机副属性（按装备类别的词条池），强化、分解、三合一合成；商业广场可叠加，同名效果按 0.6^(n−1) 衰减。
- **战斗公式**：17 项属性；闪避、吸血、眩晕、冷却缩减、反击、连击、减伤都有软上限；反击不会触发反击；连击最多 3 次额外攻击；眩晕有递减和免疫；吸血每秒有上限。
- **首都**：华盛顿、莫斯科、阿姆斯特丹、柏林、维也纳、布鲁塞尔、布拉格、布宜诺斯艾利斯、墨西哥城、堪培拉、波哥大、德里、曼谷、马德里、伦敦、布达佩斯、雅加达、奥斯陆加入特殊城市池和鬼画符池（北京原已在池中），轮廓为真实行政边界。
- **绝版角色 · 苏联（LR，1922–1991）**：不在任何召唤池，只能用鬼画符画出 1960 年的苏联疆域获得（LR 严格判定 ≥ 86%）；画俄罗斯不会得到苏联。
- **背包 · 鬼画符（LR 级稀有道具）**：在符纸上画出国家或城市的边界，符咒按形状判定最像的角色并召唤给你（126 个可判定轮廓：82 个国家 + 全部 43 个城市 + 绝版苏联；EX 角色不在符咒池里）。判定把画和轮廓都缩放到各自的外框，所以画大画小没关系，比例只占 10% 权重；55% 看填充重合度（IoU），35% 看边界贴合度（双向倒角距离）。群岛国家也认“只画主岛”。UR ≥ 78%、LR ≥ 86% 才算通过，没过就落到下一个最像的角色。演出：红墨发光笔迹与火星、候选轮廓逐个扫描、锁定金光与相似度计数、符纸燃烧、SSR 以上播放召唤演出。新玩家（含旧存档首次进入）各送 1 张；之后每通关 100 关 1 张，Boss 胜利 1% 掉落。重复角色给双倍碎片。
- **抽奖**：国家、地标、武器、城市、考古五个奖池，全部只用 💎 宝石（单抽 160 / 十连 1600，地标与武器 100，城市 240，考古 200）。宝石来源：首次通关每关 +12（每 10 关额外 +60）、Boss 胜利 +25/40、GDP RACE 胜利 +15、每日补给 +60、黄金 3:1 兑换。国家池 SSR+ 基础概率合计 4.8%（SSR 3.8% · UR 0.8% · LR 0.17% · EX 0.03%）；**每 10 抽保底 1 个 SSR**（单抽同样累计，按卡池分别计数），90 抽硬保底 UR+（第 75 抽起逐抽提升）。召唤演出：法阵充能 → 按最高稀有度变色的光球（SR 蓝 · SSR 紫 · UR 金 · LR 红 · EX 彩虹，SSR+ 带流星）→ UR+ 专属演出 → 卡牌落下逐张翻开，SSR+ 停顿发光爆闪；随时点击跳过。不含任何真实货币。
- **城市**：真实城市（微型国家用真实行政区），八个发展方向，村庄到未来超级都市五档外观；有专业化、贸易路线协同，以及单城继续升级越来越贵的机制。
- **Boss**：10 个城市 / 省份 Boss（上海、东京、纽约、香港、迪拜、西伯利亚、得克萨斯、海南、马里兰、巴伐利亚），身体用真实行政区轮廓，手动操作：攻击、技能、闪避、格挡（含完美格挡反击）、终极、药水；技能有预警，读条可被眩晕打断。
- **GDP RACE**：地理打字竞赛，中英文分别计分，6 种 AI 精英的整场表现开赛前就由种子算好；另有同屏双人模式。
- **联动**：主游戏答对的题会转为知识点（单向流入），一刀切成就会解锁"一刀切"武器。
- **测试**：带种子的自动战斗模拟、经济膨胀模拟（24 小时）、抽奖概率（20 万次）、Boss 可击败性、存档恢复。

尚未上线（游戏内不提供入口）：MODE 05 世界视觉、MODE 10 历史地图、在线私人房间、省/州级地图。详见 [KNOWN_ISSUES.md](KNOWN_ISSUES.md)。

## 精确定位计分 / Precision scoring

在领土内（Natural Earth 1:10m 多边形）= **1000.0**。否则取到领土最近点的大圆距离（R = 6371.0088 km），四舍五入到 0.1 km，再按分段线性公式计分：

| 距离 d (km) | 得分 |
|---|---|
| 0 – 250 | 1000 − (d − 0) |
| 250 – 500 | 750 − (d − 250) |
| 500 – 1000 | 500 − 0.5·(d − 500) |
| 1000 – 2500 | 250 − (d − 1000)/10 |
| 2500 – 5000 | 100 − 40·(d − 2500)/2500 |
| 5000 – 10000 | 60 − 25·(d − 5000)/5000 |
| 10000 – 20040 | 35 − 15·(d − 10000)/10040 |
| ≥ 20040 | 20（保底，永远不是 0） |

近距离锚点不变（50→950、100→900、250→750、500→500、1000→250）。远距离不再归零：2500 km 100 分，地球另一面也有 20 分。2500 km 以内斜率至少 0.1 分/km，所以任意两个整数公里距离得分必然不同：**955 km → 272.5，956 km → 272.0；998 km → 251.0，999 km → 250.5**。所有运算在整数（0.1 单位）中完成，无浮点误差。实现见 [`src/core/score.ts`](src/core/score.ts)、[`src/core/geo.ts`](src/core/geo.ts)，测试见 [`tests/core.test.ts`](tests/core.test.ts)。

## 首都定位计分 / Capital Strike scoring

首都是一个点：取点击位置到首都坐标（Natural Earth 10m populated places，`scripts/build_capitals.py` → `public/data/capitals.json`）的真实大圆距离 d（km），不预先四舍五入距离。

采用公开逆向测量所得的 GeoGuessr 世界地图计分模型（非官方源码）：地图尺度 D = 14916.862 km，约 149.17 m 以内保证满分 5000；其余按 `round(5000 × exp(-10 × d / 14916.862))` 取整数分，极远可得 0 分。参考：[GeoGuessr 世界地图公开测量](https://www.reddit.com/r/geoguessr/comments/1h2jaqj/curious_about_the_scoring_formula/) 与 [CVPR 2024 PIGEON 补充材料 §H.2](https://openaccess.thecvf.com/content/CVPR2024/supplemental/Haas_PIGEON_Predicting_Image_CVPR_2024_supplemental.pdf)（近似尺度 1492.7 km）。

| 距离 | 得分 |
|---|---:|
| 0 – 149 m | 5000 |
| 1 km | 4997 |
| 10 km | 4967 |
| 100 km | 4676 |
| 500 km | 3576 |
| 1000 km | 2558 |
| 2000 km | 1308 |
| 5000 km | 175 |
| 10000 km | 6 |
| 地球对跖点（约 20015 km） | 0 |

默认 5 回合满分 25000；10 / 20 回合满分分别为 50000 / 100000。新旧个人纪录按计分制分开保存；XP 仍按满分比例计算，首都定位地图支持更深缩放以便达到约 149 米的满分半径。多首都国家仍以第一首都为目标（玻利维亚 → 苏克雷）。精确定位（04）及其他模式计分不变。实现：[`src/core/score.ts`](src/core/score.ts)。

## 开发 / Development

需要 [bun](https://bun.sh) 与 Python 3。

```bash
bun install            # react, react-dom
bun test tests/core.test.ts tests/gdp.test.ts
bash scripts/build.sh  # → dist/
python3 -m http.server 8765 -d dist
node tests/e2e.mjs http://localhost:8765/       # Playwright: main game
bun test tests/war.test.ts                      # UPDATE II acceptance (squad engine)
bun test tests/stages.test.ts                   # WORLD STAGES + long-term systems
node tests/e2e-gdp.mjs http://localhost:8765/   # Playwright: GDP WARS
```

重新生成数据：把 Natural Earth、mledoze/countries、hampusborgos/country-flags、datasets/population 克隆到同一目录后运行 `python3 scripts/build_data.py <该目录>`（见 [DATA_SOURCES.md](DATA_SOURCES.md)）。

## 结构 / Layout

```
src/gdp/      GDP WARS: stages.ts (scenes/chapters/mechanics data), env.ts (scene mechanics in battle), music.ts, metadata.ts + meta.ts (tech/exploration/museum/events/eras/…), content3.ts (expansion), config.ts (all numbers), content.ts, content2.ts (cities, civs, bonds, trees, phases), war.ts (squad engine), squad.ts (save → squad), combat.ts, engine.ts, boss.ts, race.ts, ui/ (War.tsx = scene, team, trees, museum, squad boss)
src/core/     scoring, spherical geometry, answer parser, RNG, profile store, sound, particles
src/ui/       MapView (SVG, Equal Earth, pan/zoom/pinch/keyboard), shared HUD & results
src/modes/    one file per mode (+ Duel.tsx for the four local duels)
scripts/      build_data.py (data pipeline), curated.py (hand-checked data), build.sh
public/data/  generated data: countries.json, world50.json, land50.json, geo/<ISO3>.json (1:10m)
vendor/       d3-geo and the 3 d3-array functions it needs (ISC licence)
```

## 文档 / Docs

- [TEST_REPORT.md](TEST_REPORT.md) — 单元测试与浏览器验收测试结果（含 GDP WARS）
- [DATA_SOURCES.md](DATA_SOURCES.md) — 数据来源、授权、人工整理与分类规则
- [DEPLOY.md](DEPLOY.md) — 部署说明
- [KNOWN_ISSUES.md](KNOWN_ISSUES.md) — 已知问题与未完成功能

代码使用 MIT 许可；数据保持各自许可（见 DATA_SOURCES.md）。
