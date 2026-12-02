# 数据来源清单 / Data sources

| 数据 | 来源 | 许可 | 用途 |
|---|---|---|---|
| 国界（1:10m、1:50m、1:110m）、陆地（1:50m） | Natural Earth v5 — github.com/nvkelso/natural-earth-vector | 公有领域 | 地图显示（50m）、领土判定与距离计分、剪影（10m）、首页地球（110m） |
| 国名（英/中）、别名、地区、语言、陆地邻国、面积、坐标 | mledoze/countries — github.com/mledoze/countries | ODbL 1.0 | 名称识别、情报、边境连锁、地理对决 |
| 国旗 SVG（195 国 + 31 个地区） | hampusborgos/country-flags — github.com/hampusborgos/country-flags（源自 Wikimedia Commons，按各国法规绘制，保持真实比例） | 公有领域 | 国旗情报、情报第 5 条、对决 |
| 人口（SP.POP.TOTL，2025 年） | 世界银行，经 github.com/datasets/population | PDDL 1.0 | 情报、地理对决 |
| 梵蒂冈人口 | Natural Earth POP_EST（世界银行无此条目） | 公有领域 | 同上，年份随数据标注 |
| d3-geo 3.1.2、d3-array（3 个函数） | github.com/d3/d3-geo, d3-array | ISC | 投影、路径、球面包含判断 |

| GDP WARS：国家背景 GDP（GDP_MD，2019 年为主） | Natural Earth admin-0 属性 | 公有领域 | AI 排行榜起点与角色背景（不决定战斗力） |
| GDP WARS：城市（名称、中文名、人口、坐标） | Natural Earth 10m populated places | 公有领域 | 玩家城市；城市点不足 3 个的微型国家用 admin-1 行政区补足 |
| GDP WARS：Boss 轮廓 | Natural Earth 10m admin-1（上海、东京都、得克萨斯、海南、马里兰、巴伐利亚、迪拜酋长国；西伯利亚 = 俄罗斯西伯利亚联邦区各主体合并）、admin-0（香港） | 公有领域 | Boss 身体；纽约用风格化天际线 |
| GDP WARS：角色身体 | 本项目 1:10m 国界（public/data/geo）经等积方位投影 + 简化 | 公有领域 | 角色身体；图瓦卢、基里巴斯、马尔代夫取主环礁（富纳富提、塔拉瓦、北马累）各小岛的包络线 |

`public/data/countries.json` 由 mledoze/countries 派生，因此该文件按 ODbL 1.0 提供。

## 人工整理（scripts/curated.py）

所有人工内容集中在一个文件中，便于审查：

1. **上游中文名纠错**：mledoze 把多米尼克（DMA）误作“多米尼加”、北马其顿为繁体等，已覆盖；刚果（金）/刚果（布）使用通行区分写法。
2. **上游邻国纠错**：mledoze 列出斯里兰卡—印度陆地边界，实际不存在（保克海峡），已移除。构建脚本会断言邻国关系双向一致。
3. **首都中文名与多首都规则**：195 国首都中文名为人工翻译（通行译名）。法定首都与政府所在地不同的国家（玻利维亚、南非、荷兰、马来西亚、科特迪瓦、贝宁、坦桑尼亚、斯里兰卡、斯威士兰、布隆迪、以色列、巴勒斯坦、赤道几内亚、基里巴斯、也门）列出多个可接受答案及角色（capital / seat / other）。
4. **别名**：常用中英文简称（USA、UK、UAE、DRC、南韩、北韩、象牙海岸……）。两字母代码（IN、NO、TO 等）不作为全局别名，避免与普通单词冲突；被两个国家同时声明的别名会被自动丢弃。
5. **国旗难度分级与相似旗帜组**：游戏设计判断（L1 28 国、L2 38、L3 78、L4 51；27 组相似旗帜）。
6. **易混首都专项中的大城市**：每国 2 个人口/知名度高的非首都城市作为干扰项。

## 分类与显示规则

- **195 国** = 193 个联合国会员国 + 2 个观察员国（梵蒂冈、巴勒斯坦）。mledoze 错误地把梵蒂冈标为会员国，构建脚本显式修正并断言为 193。
- **目标领土** = 该国在 Natural Earth admin-0 中的要素：含飞地、全部岛屿、法国海外省等组成部分；依附领地（新喀里多尼亚、格陵兰、波多黎各等）是独立要素，不计入宗主国。
- **台湾计入中国**：显示地图（1:50m）与计分 / 剪影数据（1:10m）中，台湾要素均并入中国（CHN），点亮中国时台湾同时点亮，落点在台湾即视为在中国领土内。地区旗帜题库不含台湾。
- **租借地**并入领土主权国：拜科努尔 → 哈萨克斯坦，关塔那摩 → 古巴（仅 10m 计分数据）。
- 注意：中国的面积（mledoze）与人口（世界银行）沿用来源原始口径，这两个来源的中国数值不含台湾。
- **争议 / 有限承认地区**（科索沃、西撒哈拉、北塞浦路斯、塞浦路斯缓冲区、索马里兰、锡亚琴冰川、南巴塔哥尼亚冰原、比尔泰维勒、巴西岛、南沙群岛、黄岩岛、巴霍努埃沃、塞拉尼亚浅滩）以中性样式显示，不属于任何目标，也不是答题对象。精确定位落在这些区域时，按到目标国最近边界的距离计分。
- 这些规则以 Natural Earth 默认（事实控制）视图为基础，并在游戏“规则与数据”页面公开。

## CLASSIC II 题库（scripts/build_classic_data.py → public/data/classic/）
| 文件 | 内容 | 来源 | 年份 |
|---|---|---|---|
| traits.json | 货币、人均 GDP、岛国、双重内陆、赤道/本初子午线/回归线穿越、南北/东西半球、邻国数、中心坐标 | mledoze/countries（ODbL）；World Bank NY.GDP.MKTP.CD ÷ SP.POP.TOTL；Natural Earth 几何计算 | 2023 / v5.1 |
| history.json | 40 个历史政权的疆域，按时期分组 | aourednik/historical-basemaps（GPL-3.0），每题注明年份 | 公元前 2000 年–1994 年快照 |
| admin1.json | 21 国一级行政区（法国、意大利、西班牙合并为大区；英国为 4 个构成国） | Natural Earth 1:10m admin-1（公有领域） | v5.1 |
| seas.json | 海洋与海域的参考点 | 游戏整理的参考坐标（只用于“坐标 → 海域”题） | — |
| sources.json | 每类题目的来源与年份，在答题反馈里显示 | — | — |
| coa.json | 193 国国徽 / 国家纹章：文件名、缩略图地址、文件页、许可、作者 | Wikimedia Commons；文件由 Wikidata P94 指定，许可和作者来自 Commons API | 2026-12-01 读取 |
| sat.json | 33 个卫星侦察地标（范围框、所属国家、说明） | 游戏整理；影像来自 NASA GIBS：Blue Marble Next Generation、VIIRS Black Marble（公有领域，署名 NASA Earth Observatory） | 2004 / 2016 |

| flags_obscure.json | 旗帜 L06「不可能」：618 面民族 / 部落旗、一级行政区旗与历史政权旗（文件名、名称、所属国家或年代、许可、作者、8 个最相似同类旗帜） | Wikidata P41（Q41710 民族、Q133311 部落、Q2577883 传统王国、Q10864048 一级行政区、Q3024240 历史国家），图片来自 Wikimedia Commons，许可与作者来自 Commons API；排除与现有国旗几乎相同的旗帜、近乎相同的重复旗帜，以及西藏、台湾、维吾尔等有争议的旗帜 | 2026-12-01 读取 |
| flaglook.json | 旗帜 L05：每面国旗 / 领地旗的 8 个最相似旗帜 | 根据仓库内 SVG 渲染后计算 12×8 颜色布局距离（同时比较左右镜像） | — |

国徽、卫星图和 L06 旗帜都不存放在仓库里，而是由玩家浏览器直接从 Wikimedia 或 NASA 加载。

地理密室的线索都是可以查证的事实（例如利马建于 1535 年、阿塔卡马沙漠、厄勒海峡、撒马尔罕与帖木儿帝国、双重内陆国）。

## 不使用的内容

- 不调用任何语言模型生成地理事实。“这是哪个国家？”的情报全部由上述字段模板化生成。
- 未经逐张核验授权的照片（MODE 05）、未经核验的历史边界（MODE 10）均未上线。

## GDP WARS 设计内容

角色技能、装备效果、怪物与 Boss 设定都是游戏设计（scripts 以外的 `src/gdp/content.ts`），其中引用的事实性元素（.tv 域名、沸腾湖、UTC+14、主权财富基金、三角洲工程等）是可核查的常识；数值全部集中在 `src/gdp/config.ts`。现实 GDP 只作为背景与 AI 起点，不影响战斗力。梵蒂冈在 Natural Earth 中没有 GDP 数据，因此不参加 GDP 排行榜。


## GDP WARS — UPDATE II 数据

| 数据 | 来源 | 年份 / 口径 | 用途 |
|---|---|---|---|
| 国家人口、人均 GDP | World Bank WDI：SP.POP.TOTL、NY.GDP.MKTP.CD（人均 = GDP ÷ 人口） | 统一 2023 年。缺 2023 数据的：古巴 2020、厄立特里亚 2011、南苏丹 2015、叙利亚 2022、也门 2018（世界银行最近年份）；朝鲜 2016、梵蒂冈 2019（Natural Earth）。这些在属性面板标注“非统一年份”。梵蒂冈无人均 GDP，战斗中用中位数并标注 | 攻击频率 F、攻击质量 Q |
| 城市人口 | Natural Earth populated places `POP_MAX`（城市聚集区人口） | Natural Earth 10m v5 | 城市角色攻击频率 |
| 城市人均 GDP | 所属国家/地区的世界银行数值（中国内地城市用中国，香港、澳门、摩纳哥用各自的数值） | 2023 | 城市角色攻击质量。**不使用城市 GDP**，避免把都市圈经济数据和狭义市区人口混用 |
| 城市轮廓 | Natural Earth 10m admin-0 / admin-1 行政区多边形（如上海 = 上海市、东京 = 东京都主区、伊斯坦布尔 = 大都市自治市；角色卡写明）；纽约、拉斯维加斯无合适行政区多边形，使用地标模型 | v5 | 只用于角色外观，不参与属性计算 |
| 首都坐标（首都定位） | Natural Earth v5 ne_10m_populated_places — 按 `capitals[0]` 名称匹配；巴勒斯坦（东耶路撒冷）、瑙鲁（亚伦）、赤道几内亚（和平城）手动坐标 | 公有领域 | 首都定位距离计分 |
| 远古文明疆域 | [aourednik/historical-basemaps](https://github.com/aourednik/historical-basemaps)，**GPL-3.0**（由此生成的 `public/data/gdp/civs.json` 同样按 GPL-3.0 提供） | 每个文明只用一个年份：罗马 100、迦太基 前300、花剌子模 1200、大汉 前1、大唐 800、拜占庭 1000、马其顿 前323、萨珊 600、古埃及 前1500、蒙古 1279、大明 1500、印加 1500、阿兹特克 1500、西夏 1100、阿拔斯 800；大理国不在数据集中 | 文明馆、入场动画 |

公式（`src/gdp/config.ts` → `econ`）：F = 0.6 + 0.55·log₁₀(1 + 人口/10000)；攻速 = 0.66 + 0.28·F；Q = 40 + 80·log₁₀(1 + 人均GDP/1000)；伤害系数 = (Q/120)^0.6；破甲 = clamp((Q−40)/450, 0, 45%)；暴伤加成 = max(0, (Q−100)/500)。这些现实数值只用于角色基础属性，游戏内 GDP、城市人口与产值是独立的模拟数据，不会改写显示的现实统计。

文明纹章、城市原创徽记、技能与羁绊都是游戏设计，羁绊不代表现实政治关系。香港、澳门、摩纳哥、梵蒂冈城使用各自的官方旗帜纹理。


## WORLD STAGES 与扩充内容

- 场景画面、动态物体、天气粒子：全部为本项目原创的程序化矢量画（`src/gdp/ui/Scene.tsx`），不使用照片、地图服务或授权建筑素材。著名建筑只画成简化卡通轮廓，政治建筑为虚构卡通舞台，不表现安保或内部设施。
- 历史场景的“参考年代”与文明疆域使用同一年份；画面为艺术化复原，不代表经过完全证实的建筑布局。
- 场景介绍、文物介绍中的事实（建成年代、地理特征等）是可在百科中查到的常识；每件文物注明可查的参考条目（如 “Wikipedia: Denarius”）。文物是游戏内虚构收藏。
- 背景音乐：`src/gdp/music.ts` 用 WebAudio 实时合成，旋律和节奏为原创。
- 新增 19 个国家与 10 个 Boss 的轮廓：Natural Earth 10m admin-0 / admin-1（同前）；新增 13 个城市角色：北京、重庆、巴黎、开罗、首尔为 admin-1 行政区轮廓，深圳、底特律、孟买、鹿特丹、雅典、罗马、巴尔的摩、圣保罗为原创地标模型。城市人口与人均 GDP 的口径与此前相同（城区人口 + 所属国家人均 GDP）。
- 隐藏角色（超级万达广场、南极企鹅委员会、国际空间站、古代失落城市）属于“特殊实体/虚构角色”分类，不代表主权国家。

## 城市边界（鬼画符用，scripts/build_city_borders.py）

| 城市 | 来源 | 许可 / 说明 |
|---|---|---|
| 底特律、巴尔的摩、拉斯维加斯 | US Census TIGER/Line 2019 Places（经 generalpiston/geojson-us-city-boundaries 转为 GeoJSON） | 美国政府公有领域数据 |
| 纽约（五区） | codeforgermany/click_that_hood `new-york-city-boroughs.geojson` | 项目开源；原始数据 NYC Open Data |
| 雅典（雅典市） | click_that_hood `athens.geojson`（来源 geodata.gov.gr），只取 Δήμος Αθηναίων | 希腊政府开放数据 |
| 鹿特丹 | click_that_hood `rotterdam.geojson`（CBS / Kadaster 区划，22 区合并） | 荷兰政府开放数据 |
| 罗马 | click_that_hood `italy-provinces.geojson` 的 Roma（罗马首都广域市） | ISTAT 开放数据 |
| 孟买 | datameet/Municipal_Spatial_Data `Mumbai/BMC_Wards.geojson`（24 个选区合并） | DataMeet 社区数据（ODbL） |
| 圣保罗 | tbrugz/geodata-br `geojs-35-mun.json`，IBGE 3550308 | IBGE 公开数据 |
| 深圳 | lyhmyd1211/GeoMapData_CN `citys/440300.json`（9 区合并，来源阿里云 DataV） | 来源未声明明确许可，仅用于游戏内轮廓比对 |

合并方法：在本地等积投影下用 OpenCV 栅格化全部子区域，闭运算填补缝隙，提取外轮廓并简化，归一化到 100×100。

## 首都轮廓与绝版角色

| 内容 | 来源 |
|---|---|
| 华盛顿、莫斯科、柏林、维也纳、布鲁塞尔、布拉格、布宜诺斯艾利斯、墨西哥城、堪培拉（首都领地）、波哥大、德里（首都辖区）、曼谷、布达佩斯、雅加达、奥斯陆 | Natural Earth 10m admin-1（公有领域），各自为独立一级行政区 |
| 伦敦 | Natural Earth admin-1 中 region = Greater London 的 33 个自治市合并 |
| 阿姆斯特丹 | click_that_hood `amsterdam.geojson`（CBS 街区，97 个合并） |
| 马德里 | click_that_hood `madrid.geojson`（马德里市政府街区，128 个合并） |
| 人口 | Natural Earth populated places POP_MAX（城市群口径） |
| 苏联轮廓 | aourednik/historical-basemaps `world_1960.geojson`，NAME = USSR（GPL-3.0） |

