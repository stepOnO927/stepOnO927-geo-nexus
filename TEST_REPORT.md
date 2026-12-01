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
