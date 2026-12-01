# 测试报告 / Test report

运行日期：2026-12-01 · 环境：Chromium（Playwright，无头）· 构建：`bash scripts/build.sh`

## 1. 单元测试 — `bun test tests/core.test.ts`

**15 / 15 通过，28 581 条断言。** 覆盖：

| 测试 | 内容 |
|---|---|
| precision curve anchors | 0→1000、50→950、100→900、250→750、500→500、1000→250、2500→0、9000→0、领土内→1000 |
| 955 km vs 956 km | 272.5 vs 272.0；998 vs 999 不同 |
| strictly better per km | 0–2499 km 之间每个整数公里都严格高于下一公里（2500 次比较） |
| monotone at 0.1 km | 0–2600 km 每 0.1 km 单调不增（26 001 次比较） |
| rounding | 955.04 km→955.0（272.5 分）、955.05 km→955.1 |
| great-circle | 巴黎—伦敦 ≈ 343 km；对跖点 = πR |
| inside | 布达佩斯在匈牙利内 |
| microstates & enclaves | 梵蒂冈在梵蒂冈内且不在意大利内；圣马力诺同理；莱索托是南非的“洞”；加里宁格勒、纳希切万、卡宾达；拜科努尔并入哈萨克斯坦；台北、高雄计入中国 |
| antimeridian | 斐济瓦努阿岛、楚科奇（西经）、基里巴斯圣诞岛；跨 180° 测距 < 200 km（不会绕地球一圈） |
| nearest boundary | 亚得里亚海点到克罗地亚 1–60 km；维也纳到匈牙利 40–70 km |
| multi-answer parsing | United States United Kingdom、中文顿号逗号分号、无空格中文连写、South Sudan Sudan、几内亚四兄弟、Niger/Nigeria、Dominica/Dominican Republic、带 and 的国名、错误词识别、Côte d'Ivoire 变体、St/Saint、多米尼克/多米尼加、刚果（金）/（布）、USA UK UAE DRC、“and can per”不误识别 |
| all 195 at once | 195 个英文名 / 中文无分隔连写 / 中英交替各自解析为 195 个不同国家 |
| capital rules | 拉巴斯、苏克雷、开普敦、海牙均算对；悉尼不算；washington dc |
| ratings & misc | 评级边界（95.0% = S，94.9% = A）、速度分、边境连锁分 |

## 2. 浏览器验收测试 — `node tests/e2e.mjs`

**44 / 44 通过，浏览器控制台零错误。**

| | 测试 | 结果 |
|---|---|---|
| ✅ | ONE SWEEP triggers on single full submission | overlay after 908 ms (≈0.4 s hold expected) |
| ✅ | ONE SWEEP achievement unlocked |  |
| ✅ | Sweep result shows 195/195 | 195 / 195 |
| ✅ | Profile persists after refresh | games=1 |
| ✅ | Multi-word batch "United States United Kingdom" → 2 | 2 |
| ✅ | Mixed zh/en + delimiters → 7 total | 7 |
| ✅ | Duplicates do not score | 已经答过了（不扣分，不断连击） |
| ✅ | Wrong answer → red feedback + shake | 无法识别：atlantis |
| ✅ | Completing after earlier answers is not a sweep |  |
| ✅ | All 226 flag images load |  |
| ✅ | Flag difficulty pools are disjoint and non-empty | 28/38/78/51 |
| ✅ | Flag quiz (10) completes to results | 2928.0 分 |
| ✅ | Unknown Nation clue auto-unlocks at 12 s | 1 → 2 |
| ✅ | Inside MCO (microstate) → 1000.0 | 精准命中 |
| ✅ | Inside LIE (microstate) → 1000.0 | 精准命中 |
| ✅ | Miss distance → score follows formula exactly | 52.5 km → 947.5 |
| ✅ | Inside SMR (microstate) → 1000.0 | 精准命中 |
| ✅ | Inside VAT (microstate) → 1000.0 | 精准命中 |
| ✅ | Daily challenge: identical target for different players | 新加坡 |
| ✅ | Territory War: no double occupation | P1=2 P2=1 · +1 · 已被占领：法国 |
| ✅ | Route /domination renders | started |
| ✅ | Route /flags renders | started |
| ✅ | Route /unknown renders | started |
| ✅ | Route /precision renders | started |
| ✅ | Route /chains renders | started |
| ✅ | Route /silhouette renders | started |
| ✅ | Route /capitals renders | started |
| ✅ | Route /higher renders | started |
| ✅ | Route /duel renders | started |
| ✅ | Route /review renders | page |
| ✅ | Route /profile renders | page |
| ✅ | Route /about renders | page |
| ✅ | Route /settings renders | page |
| ✅ | Mobile: no horizontal overflow |  |
| ✅ | Enter that submits an answer does not also skip the result card |  |
| ✅ | Border Chains: BFS-shortest answers score as optimal (5/5) | 5000 / 5000 |
| ✅ | Capitals typed: every legal capital (incl. seats of government) accepted | 10/10
正确 |
| ✅ | Silhouette renders true outline and accepts an answer |  |
| ✅ | Flash Duel: 10 rounds → result + rematch button | P1 获胜 |
| ✅ | Rematch restarts the duel |  |
| ✅ | Survival ends with a winner (lives system) | P1 获胜 |
| ✅ | Precision Duel: hidden pins, simultaneous reveal, P1 (closer) wins | P15000.0
:
4179.2P2 |
| ✅ | Achievements from real events (UNTOUCHABLE etc.) recorded | COMEBACK,UNTOUCHABLE |
| ✅ | No browser console errors |  |

## 3. 规格书第 12 节验收对照

| 验收项 | 状态 | 证据 |
|---|---|---|
| 一次性输入全部国家触发一刀切 | ✅ | e2e #1（中英混输 + 重复项，0.4 s 停顿后触发，成就解锁，记录时间与提交次数） |
| 批量输入多单词国家名称 | ✅ | e2e #2、单元测试 |
| 中英文名称混合输入 | ✅ | e2e #1 #2、单元测试 |
| 重复国家不重复计分 | ✅ | e2e #2；且已有答案后再全部提交不会触发一刀切 |
| 所有旗帜图片正常加载 | ✅ | 226 面全部加载 |
| 难度之间题库具有真实区别 | ✅ | L1–L4 互不重叠（28/38/78/51），L5 为相似旗帜组 |
| 描述情报自动解锁 | ✅ | 12 s 时由 1 条变为 2 条 |
| 领土内部定位获得满分 | ✅ | 1000.0 |
| 飞地及微型国家定位正确 | ✅ | 梵蒂冈、摩纳哥、圣马力诺、列支敦士登浏览器内满分；飞地见单元测试 |
| 错误定位距离计算正确 | ✅ | 维也纳→匈牙利 52.5 km → 947.5，与公式逐位一致 |
| 双人房间同步 | ⚠️ 不适用 | 在线房间未上线（见 KNOWN_ISSUES）；同屏双人四种玩法已测试 |
| 双人竞争同一领土时不存在重复占领 | ✅ | 领土争夺：P2 输入已被 P1 占领的法国被拒绝 |
| 断线重连及重新比赛 | ⚠️ 部分 | 再战 ✅；断线重连仅适用于在线模式（未上线） |
| 存档在刷新后保留 | ✅ | 刷新后游戏次数与成就仍在 |
| 动画不会阻挡用户操作 | ✅ | 粒子画布 pointer-events:none；连续提交在动画期间正常 |
| 所有按钮均真实有效 | ✅ | 13 个路由全部进入并开始游戏；未完成功能不提供按钮 |
| 手机端及桌面端界面正常 | ✅ | 390×844 无横向溢出，截图人工检查 |
| 无严重浏览器控制台错误 | ✅ | 0 条 |
| 题库及图片具备来源记录 | ✅ | DATA_SOURCES.md 与游戏内“规则与数据”页 |

## 4. 测试中发现并修复的问题

1. **回车连击跳过结果**：在输入框按回车提交答案后，同一次回车会激活新出现并自动聚焦的“下一题 / 再来一局 / 准备好了”按钮，导致结果一闪而过（边境连锁、首都输入、双人交接均可复现）。修复：`NextButton` 组件在出现 450–700 ms 后才可激活并获得焦点。已加入回归测试。
2. **上游数据错误**：mledoze 把梵蒂冈标为联合国会员国、把多米尼克中文名写成“多米尼加”、列出不存在的斯里兰卡—印度陆地边界；均已在管线中修正并加断言。
3. **地区旗帜题库**：剔除 9 个官方旗帜与宗主国相同或无官方旗帜的条目（如阿什莫尔和卡捷群岛、圣巴泰勒米、南极洲）。
4. **精确定位揭晓**：世界视图下目标国家过小，新增自动缩放到“落点 + 目标领土”。

## 5. 未覆盖

- TypeScript 静态类型检查（环境无 `@types/react`，见 KNOWN_ISSUES）。
- 真实移动设备与 Safari/Firefox（仅 Chromium 模拟视口）。
- 在线多人（未上线）。

---

# GDP WARS 测试（2026-12-01）

## 单元 / 模拟测试 — `bun test tests/gdp.test.ts`：13 / 13 通过

| 测试 | 内容 |
|---|---|
| phase-1 content minimums | 角色 ≥20（21）、地标 50、武器 20、怪物 15、Boss 10；每个角色都有普攻/被动/主动/终极和真实轮廓身体；21 套技能组合两两不同 |
| soft caps | 闪避、吸血、眩晕、冷却、反击、连击、减伤叠到 5000% 也不超过上限；攻速、眩晕抗性有硬上限 |
| no infinite loops | 两个满反击、满连击、满吸血、满眩晕的极端角色对打 600 tick：单 tick 事件数有界、反击不连锁、吸血每秒不超过上限、被眩晕方仍有 >25% 时间可行动 |
| reproducible auto-battle | 同一种子两次模拟结果完全一致；4 个初始国家 20 分钟都能推进到 ≥10 关 |
| inflation | 24 小时贪心模拟：数值有限；1 小时后不在前 100，8 小时后不在前 10，24 小时后排名持续上升；最高关 <400 |
| offline cap | 离开 50 小时只计 8 小时 × 50% |
| gacha | 三个池各 20 万次抽取，各稀有度频率与公示概率的误差 <0.35 个百分点；300 次十连全部含 SR+；UR+ 间隔从未达到 80；重复角色转为碎片 |
| plaza stacking & gear ops | 4 件同名便利店的总效果 < 单件 ×2.8；强化、三合一合成（N→R）、分解 |
| cities | 发达城市升级更贵；专业化判定；不同专业城市之间的贸易路线提升倍率 |
| boss beatability | 2 小时进度存档：Boss 纸面战力至少一半高于玩家；完美反应的脚本玩家胜率 ≥60%，只会狂按攻击的脚本 ≤25% |
| save | JSON 往返后完全一致；版本错误或空存档被拒绝；负资源和未知装备被修复 |
| GDP RACE | 词表与 AI 赛程对同一种子完全一致；中英文按各自标准耗时归一化后，同等相对速度收益相同；只有完全正确才算对；卢森堡精英后半程完成的词更多 |
| knowledge link | 开始前的主游戏历史不计入；之后的答对数转为知识点；一刀切武器只发放一次 |

调优记录：初版因怪物指数成长、角色线性成长在第 10–17 关卡住，后改为复利成长；还修复了模拟中撤退计时始终为 0 导致永久停推的 bug。Boss 初版血量过厚（熟练也超时），降为 12 倍；海南的 Boss 回血从每秒 2% 降为 0.4%；地区级 Boss 的等效关卡从 +5 调到 +3；图瓦卢加强（攻击 9→10.5，广场加成 40%→60%，另加 15% 国库收益）。

## 浏览器流程测试 — `node tests/e2e-gdp.mjs`：14 / 14 通过

| | 测试 | 结果 |
|---|---|---|
| ✅ | Starter screen offers 4 starters |  |
| ✅ | Auto battle runs: kills and income accumulate | kills=6 treasury=244 wave=7 |
| ✅ | Offline earnings popup capped at 8 h | 离线收益 /  |
| ✅ | 10-pull returns 10 results (cinematic skippable) | cinematic shown & skipped |
| ✅ | Pull history and pity persist | pulls=70 sinceTop=37 |
| ✅ | Level up spends treasury and raises level |  |
| ✅ | Enhance works | 卸下 / 强化 💰30 🔩1 |
| ✅ | City district upgrade |  |
| ✅ | Boss fight accepts keyboard input and deals damage | width: 86.4828%; |
| ✅ | Boss fight ends with rewards; nothing confiscated on loss | 挑战失败 |
| ✅ | GDP RACE counts only exact answers | 正确 12 · 错误 1 |
| ✅ | Save survives reload |  |
| ✅ | Main game still works alongside GDP WARS |  |
| ✅ | No console errors |  |

浏览器测试中发现并修复：抽卡、强化、升级城市只在 5 秒一次的自动存档时写入，立刻关闭页面会丢失 → 改为每次操作立即存档；开局 15 秒只能打完 1 波 → 前期怪物血量和攻击减半，出怪间隔缩短。

主游戏回归：`node tests/e2e.mjs` 44 / 44 通过。

# GDP WARS UPDATE II 测试（2026-12-01）

运行环境：bun 1.x（单元/模拟）、Playwright Chromium（浏览器）。所有模拟使用固定种子。

## 单元 / 验收测试 — `bun test tests/core.test.ts tests/gdp.test.ts tests/war.test.ts`：48 / 48 通过

`tests/war.test.ts`（20 项）对应 UPDATE II 第 10 节：

| 第 10 节要求 | 测试 |
|---|---|
| 五名角色能否独立攻击 | §10a：5 人都发射子弹，攻击计时互不相同 |
| 前后排规则是否有效 | §1：2 前 3 后、5 种阵型行数正确；近战敌人只打最前排（嘲讽节点除外） |
| 死亡角色是否停止攻击 | §10a：阵亡后不再开火，其余继续，全灭才判负 |
| 远古文明是否不占用普通位置 | §1、§10b：5 名角色 + 文明同时存在 |
| 角色是否正确释放觉醒技能 | §10b：东京终极召唤 5 列列车；瑙鲁 Lv100 召唤移动岛屿堡垒；蒙古文明技能生效 |
| 瑙鲁召唤物是否能够实际攻击 | §5：3 个迷你瑙鲁移动、开火、死亡（各有死亡事件） |
| 人口及人均 GDP 是否影响对应属性 | §7：公式数值、统一年份/来源、梵蒂冈标注；高质量对高护甲造成更多伤害 |
| 特殊城市是否可以正常加入阵容 | §10b：5 个城市组成全城市小队 |
| 攻击动画与伤害结算是否一致 | §2：子弹到达前目标血量不变；§3：命中/暴击在命中瞬间判定 |
| 敌人攻击是否拥有真实动画 | §10c：伤害前一定出现蓄力姿势；浏览器中观察到 walk/charge/attack/hit/dead |
| 反击、吸血、连击、眩晕 | §10d：反击只触发一次、吸血每秒上限、连击额外子弹有上限 |
| 无限反击 / 永久眩晕 / 无限召唤 | §10d：反击不连锁；连续 60 秒每帧施加 3 秒眩晕，目标被控时间 < 60%（修复了一个免疫期早于眩晕结束、可被永久控制的漏洞）；整场狂放技能召唤物始终 ≤ 12 |
| 大量弹幕性能 | §14：超过 260 发时合并到在途子弹（伤害保留），5v6 单帧 < 4 ms |
| 切换角色保留生命与冷却 | §10e |
| 战斗结束后保存奖励与成长 | §10e：奖励、Boss 等级、胜场、城市碎片经存档往返后保留；30 碎片招募城市角色 |

另有：§4 九种武器弹道、§6 召唤上限、§8 全部 33 名角色 ≥2 条路线且节点按 10/25/50/75/100 解锁并真正改变战斗单位、§9 八个羁绊的触发条件与实际效果、§10 上海三阶段、§11 Boss 战切换与手动终极、§12 内容与数据完整性、§13 存档 v1→v2 迁移与坏数据修复、§15 平衡。

## 平衡模拟

**经济属性**（世界银行 2023；“DPS 系数” = 攻速 × 伤害系数，未计破甲/暴伤/技能）：

| 角色 | 人口 | 人均 GDP ($) | F | 攻速 | Q | 伤害系数 | 破甲 | DPS 系数 |
|---|---|---|---|---|---|---|---|---|
| 中国 | 1,410,710,000 | 12,951 | 3.43 | 1.62 | 132 | ×1.06 | 20% | 1.71 |
| 美国 | 336,755,052 | 82,587 | 3.09 | 1.53 | 194 | ×1.33 | 34% | 2.03 |
| 瑞士 | 8,888,822 | 104,450 | 2.22 | 1.28 | 202 | ×1.37 | 36% | 1.75 |
| 卢森堡 | 666,430 | 133,231 | 1.61 | 1.11 | 210 | ×1.40 | 38% | 1.55 |
| 列支敦士登 | 39,846 | 206,781 | 0.98 | 0.94 | 225 | ×1.46 | 41% | 1.37 |
| 瑙鲁 | 11,875 | 13,603 | 0.79 | 0.88 | 133 | ×1.06 | 21% | 0.94 |
| 图瓦卢 | 9,816 | 5,144 | 0.76 | 0.87 | 103 | ×0.91 | 14% | 0.80 |
| 摩纳哥（城市） | 36,371 | 256,800 | 0.97 | 0.93 | 233 | ×1.49 | 43% | 1.39 |

人口大国靠频率，富裕小国靠质量与破甲；小国基础 DPS 低一截，由召唤、闪避、护盾、羁绊等技能补足。调参过程：初始 `spdBase = 0.5` 时新手前期明显变慢，调到 0.66。

**挂机进度**（贪心自动投资，排名为游戏内模拟榜）：

| 初始国家 | 0.5 h | 2 h | 8 h | 24 h |
|---|---|---|---|---|
| 瑙鲁 | 第 23 关 #185 | 第 63 关 #103 | 第 102 关 #8 | 第 116 关 #2 |
| 图瓦卢 | 第 18 关 #190 | 第 36 关 #166 | 第 69 关 #65 | 第 99 关 #8 |
| 多米尼克 | 第 22 关 #183 | 第 43 关 #159 | 第 87 关 #39 | 第 104 关 #5 |
| 基里巴斯 | 第 21 关 #186 | 第 45 关 #149 | 第 80 关 #39 | 第 106 关 #4 |

**Boss 胜率**（中等进度四人队 + 推荐阵容，16 个种子；“熟练” = 脚本玩家看预警闪避/格挡/打断/换轨道，并切换到能量满的队友放终极；“挂机” = 操控角色不动，队友 AI 不放终极）：

| Boss | 熟练 | 挂机 |
|---|---|---|
| 上海 | 100% | 0% |
| 东京 | 100% | 19% |
| 纽约 | 100% | 0% |
| 香港 | 100% | 0% |
| 迪拜 | 69% | 0% |
| 西伯利亚 / 得州 / 海南 / 马里兰 / 巴伐利亚（地区级，+3 关） | 6% / 44% / 0% / 0% / 6% | 0% |

调参过程：最初挂机四人队几乎全胜，因此改为 Boss 战终极技能由玩家手动释放、Boss 血量和攻击随队伍人数增长、东京列车轨道瞄准人最多的两条轨道并上调东京数值。地区级 Boss 对这个进度偏难，属于设计（需要更高进度或更好的阵容）。

## 浏览器流程测试 — `node tests/e2e-gdp.mjs`：28 / 28 通过；`node tests/e2e.mjs`（主游戏）44 / 44 通过

新增 16 项：五人小队上场、微型国家显示宽度 ≥ 50px（摩纳哥 92px）、canvas 上确有国旗子弹、敌人姿势变化、点选放入城市角色、格子间拖拽换位、一键推荐填满 5 人、预设保存/载入、羁绊点亮、文明入场动画与年代标注、文明觉醒、技能树路线与等级节点、属性来源说明、Boss 战数字键切换角色。第一项“15 秒内击杀数”从 ≥3 放宽到 ≥2（子弹有飞行时间，节奏比第一阶段略慢）。
