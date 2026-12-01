# GEO//NEXUS

**未来科技风网页地理竞技游戏 · A futuristic web geography battle game**

🌐 **官网 / Play:** https://stepono927.github.io/stepOnO927-geo-nexus/

点亮地图、识别旗帜、在无边界地图上精确落点（计分精确到 0.1 分），并和朋友同屏对决。全部地理数据来自 Natural Earth、mledoze/countries、世界银行等可核查来源，不依赖任何 AI 接口。

Light up the map, identify flags, pin countries on a borderless map (scored to 0.1 point), and duel a friend on the same device. All geographic data comes from verifiable open sources; no AI API is used at runtime.

## 已上线功能 / What ships today

| # | 模式 / Mode | 内容 |
|---|---|---|
| 01 | GLOBAL DOMINATION 全球征服 | 195国 / 六大洲 / 世界首都；批量输入、中英混输、限时、无边界专家模式、**一刀切 ONE SWEEP** |
| 02 | FLAG INTELLIGENCE 国旗情报 | 5 级难度 + 世界 / 地区与领地 / 相似旗帜题库；10/20/50/无限 |
| 03 | UNKNOWN NATION 这是哪个国家？ | 12 秒自动解锁情报，1000→200 分，猜错 −100 |
| 04 | PRECISION STRIKE 精确定位 | 1:10m 真实国界判定，球面最近边界距离，**0.1 分精度** |
| 06 | BORDER CHAINS 边境连锁 | 最短路线 / 禁止经过 / 必须经过 / 限定步数，出题前 BFS 验证有解 |
| 07 | SILHOUETTE 国家剪影 | 等积方位投影真实轮廓，5 级难度（旋转、统一尺寸、去内部细节） |
| 08 | CAPITAL PROTOCOL 首都协议 | 国家⇄首都、手动输入、60 秒连击、易混首都专项；多首都规则 |
| 09 | HIGHER OR LOWER 地理对决 | 面积、人口（世界银行 2025）、密度、邻国数 |
| VS | 同屏双人 Local duel | 闪电对决 / 综合竞技、领土争夺、定位对决、生存挑战 |
| — | 系统 | 结算评级 S+…F、连击 COMBO→BEYOND HUMAN、10 个成就、本地档案与掌握地图、智能复习、每日挑战（全球同种子）、中英文切换、音量/静音/礼花/减少动效 |

尚未上线（游戏内不提供入口）：MODE 05 世界视觉、MODE 10 历史地图、在线私人房间、省/州级地图。详见 [KNOWN_ISSUES.md](KNOWN_ISSUES.md)。

## 精确定位计分 / Precision scoring

在领土内（Natural Earth 1:10m 多边形）= **1000.0**。否则取到领土最近点的大圆距离（R = 6371.0088 km），四舍五入到 0.1 km，再按分段线性公式计分：

| 距离 d (km) | 得分 |
|---|---|
| 0 – 250 | 1000 − (d − 0) |
| 250 – 500 | 750 − (d − 250) |
| 500 – 1000 | 500 − 0.5·(d − 500) |
| 1000 – 2500 | 250 − (d − 1000)/6 |
| ≥ 2500 | 0 |

规格书锚点全部精确命中（50→950、100→900、250→750、500→500、1000→250、2500→0）。最小斜率 1/6 分/km，所以 2500 km 以内任意两个整数公里距离得分必然不同：**955 km → 272.5，956 km → 272.0；998 km → 251.0，999 km → 250.5**。所有运算在整数（0.1 单位）中完成，无浮点误差。实现见 [`src/core/score.ts`](src/core/score.ts)、[`src/core/geo.ts`](src/core/geo.ts)，测试见 [`tests/core.test.ts`](tests/core.test.ts)。

## 开发 / Development

需要 [bun](https://bun.sh) 与 Python 3。

```bash
bun install            # react, react-dom
bun test tests/core.test.ts
bash scripts/build.sh  # → dist/
python3 -m http.server 8765 -d dist
node tests/e2e.mjs http://localhost:8765/   # Playwright acceptance suite
```

重新生成数据：把 Natural Earth、mledoze/countries、hampusborgos/country-flags、datasets/population 克隆到同一目录后运行 `python3 scripts/build_data.py <该目录>`（见 [DATA_SOURCES.md](DATA_SOURCES.md)）。

## 结构 / Layout

```
src/core/     scoring, spherical geometry, answer parser, RNG, profile store, sound, particles
src/ui/       MapView (SVG, Equal Earth, pan/zoom/pinch/keyboard), shared HUD & results
src/modes/    one file per mode (+ Duel.tsx for the four local duels)
scripts/      build_data.py (data pipeline), curated.py (hand-checked data), build.sh
public/data/  generated data: countries.json, world50.json, land50.json, geo/<ISO3>.json (1:10m)
vendor/       d3-geo and the 3 d3-array functions it needs (ISC licence)
```

## 文档 / Docs

- [TEST_REPORT.md](TEST_REPORT.md) — 单元测试与浏览器验收测试结果
- [DATA_SOURCES.md](DATA_SOURCES.md) — 数据来源、授权、人工整理与分类规则
- [DEPLOY.md](DEPLOY.md) — 部署说明
- [KNOWN_ISSUES.md](KNOWN_ISSUES.md) — 已知问题与未完成功能

代码使用 MIT 许可；数据保持各自许可（见 DATA_SOURCES.md）。
