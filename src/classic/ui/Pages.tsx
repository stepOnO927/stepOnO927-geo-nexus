import React, { useMemo, useState } from "react";
import { TopBar, useLang, Loading, Results, Seg, type ResultData } from "../../ui/common";
import { navigate } from "../../router";
import { flagUrl } from "../../core/data";
import { hashSeed, todayKey, mulberry32, shuffle } from "../../core/rng";
import { normalize } from "../../core/parse";
import { useProfile, getProfile } from "../../core/store";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { MapView } from "../../ui/MapView";
import type { LonLat } from "../../core/geo";
import { Runner, useBank, hitCountry, buildQuestions, type Answered, type RunSpec } from "./Runner";
import { TYPE_INFO, makeQ, type Q, type QType, type Tx, type Cat } from "../questions";
import { getClassic, updateClassic, deliver, submitBoard, masteryLevel, LEVELS, MASTERY_CATS } from "../store";
import { performance, divName } from "../rank";
import { Badge } from "./Badge";
import type { Bank } from "../bank";
import * as E from "../../gdp/engine";

const T = (lang: string, t: Tx) => (lang === "zh" ? t[0] : t[1]);
const CONT: Record<string, Tx> = { AS: ["亚洲", "Asia"], EU: ["欧洲", "Europe"], AF: ["非洲", "Africa"], NA: ["北美洲", "North America"], SA: ["南美洲", "South America"], OC: ["大洋洲", "Oceania"] };
/** Restrict the question bank to a subset of countries (region weeks, workshop scope). */
export function subBank(b: Bank, f: (c: any) => boolean): Bank { return { ...b, meta: { ...b.meta, countries: b.meta.countries.filter(f) } }; }

// ---------------- mode catalogue ----------------
export interface ModeDef { id: string; zh: string; en: string; desc: Tx; types: QType[]; icon: string; admin?: boolean; special?: "bingo" | "puzzle" | "escape" }
export const CLASSIC_MODES: ModeDef[] = [
  { id: "callout", zh: "地图点名", en: "Map Callout", desc: ["点亮国家或 21 国的一级行政区，输入名称", "Lit countries or first-level divisions of 21 countries"], types: ["mapName", "admin1"], icon: "📍", admin: true },
  { id: "coords", zh: "坐标大师", en: "Coordinate Master", desc: ["由经纬度判断国家/海域，或反向写出经纬度", "Read coordinates, or write them yourself"], types: ["coords", "coordsRev"], icon: "🧭" },
  { id: "timemachine", zh: "时间机器", en: "Time Machine", desc: ["古代到冷战的历史地图：认政权、判年代", "Historical maps from antiquity to the Cold War"], types: ["hist", "era"], icon: "⏳" },
  { id: "trip", zh: "环球旅行", en: "World Trip", desc: ["只经过陆地邻国，规划最短路线", "Overland routes through neighbours"], types: ["route"], icon: "🧳" },
  { id: "common", zh: "寻找共同点", en: "Common Ground", desc: ["这些国家有什么共同的地理特征？", "What do these countries share?"], types: ["common"], icon: "🔗" },
  { id: "chain", zh: "国家接龙", en: "Name Chain", desc: ["按字母或中文首字规则说出国家", "Countries by first letter / first character"], types: ["chain"], icon: "🔤" },
  { id: "flagspot", zh: "国旗找茬", en: "Spot the Flag", desc: ["从相似旗帜中找出正确的一面", "Pick the right flag among look-alikes"], types: ["flagSpot"], icon: "🚩" },
  { id: "border", zh: "边界侦探", en: "Border Detective", desc: ["只看一段边界线，判断是哪两国", "Only the shared border is shown"], types: ["border"], icon: "〰️" },
  { id: "slice", zh: "国土切片", en: "Shape Slice", desc: ["只露出一部分国土，逐步揭开", "A slice of the outline, revealed step by step"], types: ["slice"], icon: "🔍" },
  { id: "vanished", zh: "消失的国家", en: "Vanished States", desc: ["已经解体或不复存在的国家与政权", "States and empires that no longer exist"], types: ["hist"], icon: "👻" },
  { id: "sort", zh: "地理排序", en: "Geo Ranking", desc: ["按人口、面积、纬度、人均 GDP 排序", "Order by population, area, latitude, GDP per capita"], types: ["sort"], icon: "📊" },
  { id: "sweeper", zh: "地图排雷", en: "Map Sweeper", desc: ["限定失误内找出所有符合条件的国家", "Find every match within a few mistakes"], types: ["sweep"], icon: "💣" },
  { id: "memory", zh: "全球记忆", en: "Global Memory", desc: ["短暂观察地图，然后凭记忆作答", "Glance at the map, then answer from memory"], types: ["memory"], icon: "🧠" },
  { id: "longname", zh: "极限长名称", en: "Long Names", desc: ["输入国家的完整正式名称", "Type full official names"], types: ["longName"], icon: "📜" },
  { id: "profile", zh: "国家描述", en: "Country Profile", desc: ["根据地区、人口、面积等描述猜国家", "Guess from a factual profile"], types: ["describe"], icon: "🗂️" },
  { id: "exam", zh: "世界地理混合考试", en: "World Geography Exam", desc: ["综合全部题型", "Every question type mixed"], types: ["flag", "capital", "shape", "mapName", "admin1", "coords", "coordsRev", "hist", "era", "common", "sort", "border", "sweep", "memory", "route", "flagSpot", "slice", "describe"], icon: "🎓", admin: true },
  { id: "bingo", zh: "地理宾果", en: "Geo Bingo", desc: ["完成随机生成的 3×3 地理任务卡", "Complete a random 3×3 task card"], types: [], icon: "🎱", special: "bingo", admin: true },
  { id: "puzzle", zh: "世界拼图", en: "World Puzzle", desc: ["把打乱的国家轮廓拖回原位（旋转、吸附、误差评分）", "Drag outlines home (rotate, snap, error score)"], types: [], icon: "🧩", special: "puzzle" },
  { id: "escape", zh: "地理密室", en: "Geo Escape Room", desc: ["沿着线索一步步找出你被困的地点", "Follow clues to find where you are trapped"], types: [], icon: "🗝️", special: "escape" },
];

// ---------------- hub ----------------
export function ClassicHub() {
  const { L, lang } = useLang(); useProfile(); const c = getClassic();
  const go = (p: string) => { sfx.click(); navigate(p); };
  checkAchievements();
  return <div className="screen"><TopBar code="C2" title={L("经典 II · 地理竞技中心", "CLASSIC II · GEO ARENA")} />
    <div className="cl-hub">
      <button className="cl-rank-card" onClick={() => go("/rank")}><Badge div={c.rank.div} size={84} /><div><b>{L("经典段位", "Classic Rank")}</b><h2>{divName(c.rank.div, lang)}</h2><span>{c.rank.crp} CRP · {L("最高", "peak")} {divName(c.rank.peak, lang)}</span></div><em>▸</em></button>
      <div className="cl-quick">
        <button className="card" onClick={() => go("/daily")}><b>📅 {L("每日官方挑战", "Daily challenge")}</b><span>{weekTheme(todayKey(), lang)}</span></button>
        <button className="card" onClick={() => go("/mastery")}><b>🗺️ {L("国家掌握度图鉴", "Mastery atlas")}</b><span>{Object.keys(c.mastery).length} {L("项记录", "records")}</span></button>
        <button className="card" onClick={() => go("/lab")}><b>🧪 {L("错题研究所", "Mistake lab")}</b><span>{Object.keys(c.confusion).length} {L("组易混", "confusions")}</span></button>
        <button className="card" onClick={() => go("/workshop")}><b>🛠️ {L("地理工坊 · 自定义挑战", "Workshop · custom")}</b><span>{L("不计入正式排位", "never ranked")}</span></button>
        <button className="card" onClick={() => go("/boards")}><b>🏆 {L("本地排行榜", "Local leaderboards")}</b><span>{L("本设备纪录", "this device")}</span></button>
        <button className="card" onClick={() => go("/achievements2")}><b>🎖️ {L("经典成就", "Classic achievements")}</b><span>{Object.keys(c.ach).length}/{CL_ACH.length}</span></button>
      </div>
      <h3>{L("经典玩法", "Classic modes")}</h3>
      <div className="cl-modes">{CLASSIC_MODES.map(m => <button key={m.id} className="cl-mode" data-mode={m.id} onClick={() => go(`/c/${m.id}`)}><span className="i">{m.icon}</span><b>{lang === "zh" ? m.zh : m.en}</b><small>{T(lang, m.desc)}</small>
        {c.boards[`mode:${m.id}`]?.[0] && <em>★ {(c.boards[`mode:${m.id}`][0].v / 10).toFixed(1)}%</em>}</button>)}
        {[["🛰️", "卫星侦察", "Satellite Recon"], ["🛡️", "国徽档案", "Coat-of-Arms Archive"]].map(([i, zh, en]) => <div key={zh} className="cl-mode locked"><span className="i">{i}</span><b>{lang === "zh" ? zh : en}</b><small>{L("需要逐张核验授权的卫星图与国徽素材，素材准备好之前不开放", "Needs individually licence-checked imagery; not open until it exists")}</small></div>)}
      </div>
      <p className="dim small">{L("题库来源：", "Bank sources: ")}<a onClick={() => go("/about")}>{L("规则与数据", "Rules & data")}</a></p>
    </div></div>;
}

// ---------------- generic mode screen ----------------
export function ClassicMode({ id }: { id: string }) {
  const m = CLASSIC_MODES.find(x => x.id === id);
  const { L, lang } = useLang();
  const bank = useBank(!!m?.admin);
  const [cfg, setCfg] = useState<RunSpec | null>(null); const [run, setRun] = useState(0); const [res, setRes] = useState<Answered[] | null>(null);
  const [diff, setDiff] = useState(2); const [count, setCount] = useState(10); const [scope, setScope] = useState<string>("all");
  if (!m) return <div className="page">404</div>;
  if (!bank) return <><TopBar code="C2" title={m.en.toUpperCase()} /><Loading /></>;
  if (m.special === "bingo") return <Bingo bank={bank} />;
  if (m.special === "puzzle") return <Puzzle bank={bank} />;
  if (m.special === "escape") return <Escape bank={bank} />;
  const b = scope === "all" ? bank : subBank(bank, c => c.cont === scope);
  if (res) return <div className="screen"><TopBar code="C2" title={m.en.toUpperCase()} /><Results data={resultData(m.id, lang === "zh" ? m.zh : m.en, res, L)} onRetry={() => { setRes(null); setRun(r => r + 1); }} /></div>;
  if (!cfg) return <div className="screen"><TopBar code="C2" title={m.en.toUpperCase()} right={<button className="btn ghost" onClick={() => navigate("/classic")}>{L("经典中心", "HUB")}</button>} />
    <div className="setup"><h1>{m.icon} {lang === "zh" ? m.zh : m.en}</h1><p className="lead">{T(lang, m.desc)}</p>
      <Seg label={L("难度", "DIFFICULTY")} value={diff} onChange={setDiff} options={[[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]]} />
      <Seg label={L("题量", "QUESTIONS")} value={count} onChange={setCount} options={[[5, "5"], [10, "10"], [20, "20"]]} />
      {!["admin1"].every(t => m.types.includes(t as QType)) && <Seg label={L("范围", "SCOPE")} value={scope} onChange={setScope} options={[["all", L("全球", "World")], ...Object.entries(CONT).map(([k, v]) => [k, T(lang, v)] as [string, string])]} />}
      <p className="dim small">{L("练习模式：记录掌握度与错题，不改变排位积分。", "Practice: mastery and mistakes are recorded; rank points are not affected.")}</p>
      <button className="btn primary big" data-act="start" onClick={() => setCfg({ types: m.types, diff, count })}>{L("开始", "START")} ▸</button></div></div>;
  return <div className="screen"><TopBar code="C2" title={m.en.toUpperCase()} /><div className="cl-wrap">
    <Runner key={run} bank={b} spec={cfg} onDone={a => { submitBoard(`mode:${m.id}`, Math.round(score01(a) * 1000), `D${cfg.diff} · ${a.length}`); checkAchievements(); setRes(a); }} /></div></div>;
}
const score01 = (a: Answered[]) => (a.length ? a.reduce((s, x) => s + x.g.score, 0) / a.length : 0);
function resultData(mode: string, label: string, a: Answered[], L: (z: string, e: string) => string): ResultData {
  const s = score01(a); const ok = a.filter(x => x.g.ok).length;
  return { mode: `classic:${mode}`, modeLabel: label, norm: s, score: `${ok}/${a.length}`, xp: 10 + ok * 6, bestKey: `classic:${mode}`, bestVal: s,
    stats: [[L("正确", "Correct"), `${ok}/${a.length}`], [L("得分率", "Score"), `${(s * 100).toFixed(1)}%`], [L("表现指数", "Performance"), `${(performance(a.map(x => ({ score: x.g.score, diff: x.q.diff, ms: x.ms, limitMs: x.limitMs }))) * 100).toFixed(1)}`], [L("平均用时", "Avg time"), `${(a.reduce((t, x) => t + x.ms, 0) / Math.max(1, a.length) / 1000).toFixed(1)}s`]],
    review: <ol className="cl-review">{a.map((x, k) => <li key={k} className={x.g.ok ? "ok" : "bad"}>{TYPE_INFO[x.q.type].zh} · {x.q.prompt[0]} — <span className="dim">{x.q.explain[0]}</span></li>)}</ol> };
}

// ---------------- daily ----------------
const THEMES: { zh: string; en: string; types: QType[]; f?: (c: any) => boolean }[] = [
  { zh: "历史与旗帜周", en: "History & flags week", types: ["hist", "era", "flag", "flagSpot"] },
  { zh: "非洲地理周", en: "Africa week", types: ["mapName", "flag", "capital", "common", "shape"], f: c => c.cont === "AF" },
  { zh: "世界首都周", en: "World capitals week", types: ["capital", "coordsRev"] },
  { zh: "自然地理周", en: "Physical geography week", types: ["coords", "common", "sweep", "sort"] },
  { zh: "微型国家周", en: "Microstates week", types: ["flag", "mapName", "capital", "describe"], f: c => c.area < 30000 },
  { zh: "行政区周", en: "Admin regions week", types: ["admin1"] },
];
const weekIndex = (d: string) => Math.floor((Date.parse(d) / 86400000 + 3) / 7);
export function themeOf(d: string) { return THEMES[weekIndex(d) % THEMES.length]; }
export const weekTheme = (d: string, lang: string) => (lang === "zh" ? themeOf(d).zh : themeOf(d).en);
export function dailySpec(d: string): RunSpec { const th = themeOf(d); return { types: th.types, diff: 3, count: 10, seed: hashSeed("classic2:" + d), timeSec: 30 }; }
export function Daily({ date }: { date?: string }) {
  const { L, lang } = useLang(); const today = todayKey(); const d = date || today; const th = themeOf(d);
  const bank = useBank(th.types.includes("admin1")); useProfile(); const c = getClassic();
  const [go, setGo] = useState(false); const [res, setRes] = useState<Answered[] | null>(null);
  if (!bank) return <><TopBar code="D" title="DAILY" /><Loading /></>;
  const b = th.f ? subBank(bank, th.f) : bank;
  if (res) return <div className="screen"><TopBar code="D" title={L("每日官方挑战", "DAILY CHALLENGE")} /><Results data={resultData("daily", `${d} · ${lang === "zh" ? th.zh : th.en}`, res, L)} onRetry={() => { setRes(null); setGo(false); }} /></div>;
  if (go) return <div className="screen"><TopBar code="D" title={L("每日官方挑战", "DAILY CHALLENGE")} /><div className="cl-wrap"><Runner bank={b} spec={dailySpec(d)} onDone={a => {
    const s = score01(a);
    if (d === today && !c.daily[d]) { updateClassic(x => { x.daily[d] = { score: s, at: Date.now(), detail: `${a.filter(z => z.g.ok).length}/${a.length}` }; }); deliver([{ key: `daily:${d}#0`, r: { k: "asset", id: s >= 0.8 ? "outlets" : "seven", n: s >= 0.8 ? 10 : 30 } }, { key: `daily:${d}#1`, r: { k: "mats", n: 150 } }]); submitBoard("daily", Math.round(s * 1000), d); }
    setRes(a);
  }} /></div></div>;
  const days = Array.from({ length: 14 }, (_, k) => new Date(Date.parse(today) - k * 86400000).toISOString().slice(0, 10));
  return <div className="screen"><TopBar code="D" title={L("每日官方挑战", "DAILY CHALLENGE")} /><div className="setup">
    <h1>📅 {d} · {lang === "zh" ? th.zh : th.en}</h1>
    <p className="lead">{L("所有玩家当天题目种子相同。可以随时参加，没有连续登录惩罚。每日挑战不改变排位积分；当天首次完成会把商业设施和建设材料发到 GDP WARS。", "Same seed for every player today. Play any time — no streak penalties. Daily challenges never change CRP; your first run today sends assets and materials to GDP WARS.")}</p>
    {c.daily[d] && <p className="ok-msg">{L("今日成绩", "Today")}: {(c.daily[d].score * 100).toFixed(1)}% · {c.daily[d].detail}</p>}
    <button className="btn primary big" data-act="daily" onClick={() => setGo(true)}>{d === today ? L("开始今日挑战", "Play today") : L("回顾这一天", "Replay this day")} ▸</button>
    <h3>{L("往期挑战（可回顾，不再发奖）", "Archive (replay only, no rewards)")}</h3>
    <div className="daily-arch">{days.map(x => <button key={x} className={`card ${x === d ? "on" : ""}`} onClick={() => navigate(`/daily?d=${x}`)}><b>{x}</b><span>{weekTheme(x, lang)}</span><em>{c.daily[x] ? `${(c.daily[x].score * 100).toFixed(0)}%` : "—"}</em></button>)}</div>
  </div></div>;
}

// ---------------- mastery atlas ----------------
export function Mastery() {
  const { L, lang } = useLang(); const bank = useBank(); useProfile(); const c = getClassic();
  const [sel, setSel] = useState<string | null>(null);
  if (!bank) return <><TopBar code="M" title="MASTERY" /><Loading /></>;
  const lv = (id: string) => masteryLevel(c.mastery[id]);
  const byCont = Object.keys(CONT).map(k => { const ids = bank.meta.countries.filter(x => x.cont === k).map(x => x.id); const m = ids.filter(id => lv(id) >= 3).length; return { k, n: ids.length, m, done: m / ids.length >= 0.6 }; });
  const claimCountry = (id: string) => { const r = E.HERO[id] ? { k: "hero" as const, id } : { k: "gems" as const, n: 60 }; if (c.masteryClaimed[id]) return; updateClassic(x => { x.masteryClaimed[id] = Date.now(); }); deliver([{ key: `mastery:${id}`, r }]); sfx.correct(); };
  const claimCont = (k: string) => { if (c.masteryClaimed["cont:" + k]) return; updateClassic(x => { x.masteryClaimed["cont:" + k] = Date.now(); }); deliver([{ key: `mastery:cont:${k}#0`, r: { k: "asset", id: "dubaimall", n: 3 } }, { key: `mastery:cont:${k}#1`, r: { k: "talisman", n: 1 } }]); sfx.correct(); fx.pop(innerWidth / 2, innerHeight / 2, 40); };
  const s = sel ? bank.meta.countries.find(x => x.id === sel)! : null;
  return <div className="screen"><TopBar code="M" title={L("国家掌握度图鉴", "MASTERY ATLAS")} /><div className="mastery">
    <div className="m-legend">{LEVELS.map((l, k) => <span key={k} className={`lv lv${k}`}>{T(lang, l)}</span>)}</div>
    <div className="cl-map tall"><MapView fitTo={{ type: "Sphere" }} onPick={(ll: LonLat) => setSel(hitCountry(bank, ll, bank.meta.countries.map(x => x.id)))}>{ctx => <g><path d={ctx.path({ type: "Sphere" })} className="sphere" />{bank.world.map(f => <path key={f.id} d={ctx.path(f.g)} className={`cty mlv${lv(f.id)} ${sel === f.id ? "sel" : ""}`} />)}</g>}</MapView></div>
    {s && <div className="mastery-card"><img src={flagUrl(s.flag)} alt="" /><b>{lang === "zh" ? s.zh : s.en}</b> · {T(lang, LEVELS[lv(s.id)])}
      <table><tbody>{MASTERY_CATS.map(k => { const v = c.mastery[s.id]?.[k]; return <tr key={k}><td>{catName(k, lang)}</td><td>{v ? `${v[0]}/${v[1]}` : "—"}</td></tr>; })}</tbody></table>
      <p className="dim small">{L("精通要求：至少 5 类题型各答 3 次以上且正确率 ≥ 85%，总答题 ≥ 15。", "Expert: ≥3 answers at ≥85% in at least 5 categories, ≥15 answers in total.")}</p>
      {lv(s.id) >= 4 && (c.masteryClaimed[s.id] ? <em>✔ {L("已领取", "Claimed")}</em> : <button className="btn primary" onClick={() => claimCountry(s.id)}>{E.HERO[s.id] ? L("领取 GDP WARS 角色", "Claim GDP WARS hero") : L("领取兑换资源 💎60", "Claim 💎60")}</button>)}</div>}
    <div className="cont-row">{byCont.map(x => <div key={x.k} className={`cont ${x.done ? "done" : ""}`}><b>{T(lang, CONT[x.k])}</b><span>{x.m}/{x.n} {L("掌握", "mastered")}</span><div className="bar"><i style={{ width: `${(x.m / x.n) * 100}%` }} /></div>
      {x.done && (c.masteryClaimed["cont:" + x.k] ? <em>✔</em> : <button className="btn sm primary" onClick={() => claimCont(x.k)}>{L("洲级奖励", "Continent reward")}</button>)}<small className="dim">{L("60% 国家达到「掌握」", "60% of countries at Mastered")}</small></div>)}</div>
  </div></div>;
}
const catName = (k: Cat, lang: string) => ({ name: ["国名识别", "Name"], flag: ["国旗识别", "Flag"], capital: ["首都识别", "Capital"], locate: ["地图定位", "Location"], describe: ["国家描述", "Profile"], nature: ["自然地理", "Physical"], history: ["历史地理", "History"], admin: ["行政区", "Regions"], econ: ["经济数据", "Economy"] } as Record<Cat, Tx>)[k][lang === "zh" ? 0 : 1];

// ---------------- mistake lab ----------------
const FAMOUS: [string, string][] = [["TCD", "ROU"], ["SVK", "SVN"], ["NER", "NGA"], ["COG", "COD"], ["AUT", "AUS"], ["IDN", "MCO"], ["IRL", "CIV"], ["GIN", "GNB"], ["DMA", "DOM"], ["NZL", "AUS"], ["LUX", "NLD"], ["SWE", "CHE"]];
export function Lab() {
  const { L, lang } = useLang(); const bank = useBank(); useProfile(); const c = getClassic();
  const [pair, setPair] = useState<[string, string] | null>(null); const [train, setTrain] = useState<Q[] | null>(null); const [res, setRes] = useState<Answered[] | null>(null);
  if (!bank) return <><TopBar code="L" title="LAB" /><Loading /></>;
  const B = (id: string) => bank.meta.countries.find(x => x.id === id)!;
  const mine = Object.entries(c.confusion).sort((a, b) => b[1] - a[1]).map(([k, n]) => [...k.split("|"), n] as [string, string, number]).filter(([a, b]) => B(a) && B(b) && !(masteryLevel(c.mastery[a]) >= 3 && masteryLevel(c.mastery[b]) >= 3));
  const plan = c.reviewPlan || "auto";
  if (res) return <div className="screen"><TopBar code="L" title={L("错题研究所", "MISTAKE LAB")} /><Results data={resultData("lab", L("针对性训练", "Targeted training"), res, L)} onRetry={() => { setRes(null); setTrain(null); }} /></div>;
  if (train) return <div className="screen"><TopBar code="L" title={L("针对性训练", "TARGETED TRAINING")} /><div className="cl-wrap"><Runner bank={bank} spec={{ types: [], diff: 3, count: train.length, fixed: train }} onDone={setRes} /></div></div>;
  const pairs: [string, string][] = [...mine.map(([a, b]) => [a, b] as [string, string]), ...FAMOUS.filter(([a, b]) => !mine.some(([x, y]) => (x === a && y === b) || (x === b && y === a)))];
  const startTrain = (ps: [string, string][]) => { const n = plan === "light" ? 1 : plan === "intense" ? 3 : 2; setTrain(ps.slice(0, plan === "light" ? 4 : 8).flatMap(([a, b]) => pairQs(bank, a, b).slice(0, n))); };
  return <div className="screen"><TopBar code="L" title={L("错题研究所", "MISTAKE LAB")} /><div className="page lab">
    <p className="lead">{L("自动记录你把哪个国家答成了哪个国家。答对一次，该组出现频率就降低；两国都达到「掌握」后不再出现。训练不扣排位积分。", "Every 'answered B when it was A' is logged. Correct answers lower the frequency; once both countries are Mastered the pair retires. Training never costs CRP.")}</p>
    <Seg label={L("复习计划", "PLAN")} value={plan} onChange={v => updateClassic(x => { x.reviewPlan = v as any; })} options={[["light", L("轻量", "Light")], ["auto", L("标准", "Standard")], ["intense", L("强化", "Intense")]]} />
    <button className="btn primary" data-act="train" onClick={() => startTrain(pairs)}>{L("开始针对性训练", "Start targeted training")} ▸</button>
    <div className="lab-pairs">{pairs.slice(0, 24).map(([a, b]) => { const n = c.confusion[`${a}|${b}`] || 0; return <button key={a + b} className={`lab-pair ${pair && pair[0] === a && pair[1] === b ? "on" : ""}`} onClick={() => setPair([a, b])}>
      <img src={flagUrl(B(a).flag)} alt="" /><span>{lang === "zh" ? B(a).zh : B(a).en} ↔ {lang === "zh" ? B(b).zh : B(b).en}</span><img src={flagUrl(B(b).flag)} alt="" />{n ? <em>×{n}</em> : <em className="dim">{L("常见", "common")}</em>}</button>; })}</div>
    {pair && <Compare bank={bank} a={pair[0]} b={pair[1]} onTrain={() => startTrain([pair])} />}
  </div></div>;
}
function pairQs(b: Bank, a: string, c: string): Q[] {
  const A = b.meta.countries.find(x => x.id === a)!, C = b.meta.countries.find(x => x.id === c)!;
  const o = (ids: string[]) => ids.map(id => { const x = b.meta.countries.find(y => y.id === id)!; return { id, label: [x.zh, x.en] as Tx }; });
  const mk = (t: QType, target: typeof A, other: typeof A, visual: Q["visual"], prompt: Tx, cat: Cat): Q => ({ type: t, kind: "pick", diff: 3, cat, prompt, visual, options: shuffle(o([target.id, other.id]), mulberry32(hashSeed(target.id + t))), answer: target.id, explain: [`${target.zh}，不是${other.zh}。`, `${target.en}, not ${other.en}.`], src: "countries", mastery: [{ id: target.id, cat }] });
  return [mk("flag", A, C, { k: "flag", flag: A.flag }, ["这是哪国国旗？", "Whose flag?"], "flag"), mk("mapName", C, A, { k: "map", ids: [C.id], zoom: [A.id, C.id] }, ["点亮的是哪个国家？", "Which country is lit?"], "locate"),
    mk("flag", C, A, { k: "flag", flag: C.flag }, ["这是哪国国旗？", "Whose flag?"], "flag")];
}
function Compare({ bank, a, b, onTrain }: { bank: Bank; a: string; b: string; onTrain: () => void }) {
  const { L, lang } = useLang(); const A = bank.meta.countries.find(x => x.id === a)!, B = bank.meta.countries.find(x => x.id === b)!;
  const row = (k: string, f: (x: typeof A) => React.ReactNode) => <tr><th>{k}</th><td>{f(A)}</td><td>{f(B)}</td></tr>;
  return <div className="compare">
    <table><thead><tr><th></th><th><img src={flagUrl(A.flag)} alt="" /><br />{lang === "zh" ? A.zh : A.en}</th><th><img src={flagUrl(B.flag)} alt="" /><br />{lang === "zh" ? B.zh : B.en}</th></tr></thead><tbody>
      {row(L("大洲 / 地区", "Region"), x => `${T(lang, CONT[x.cont])} · ${x.sub}`)}{row(L("首都", "Capital"), x => (lang === "zh" ? x.capitals[0].zh : x.capitals[0].en))}
      {row(L("人口", "Population"), x => `${(x.pop / 1e6).toFixed(1)}M (${x.popYear})`)}{row(L("面积", "Area"), x => `${x.area.toLocaleString()} km²`)}{row(L("内陆", "Landlocked"), x => (x.landlocked ? "✔" : "—"))}
      {row(L("语言", "Languages"), x => x.langs.slice(0, 3).join(", "))}</tbody></table>
    <div className="cl-map"><MapView fitTo={{ type: "FeatureCollection", features: [a, b].filter(id => bank.feat[id]).map(id => ({ type: "Feature", geometry: bank.feat[id].g, properties: {} })) }}>{ctx => <g><path d={ctx.path({ type: "Sphere" })} className="sphere" />{bank.world.map(f => <path key={f.id} d={ctx.path(f.g)} className={`cty ${f.id === a ? "lit" : f.id === b ? "lit alt" : "dark"}`} />)}</g>}</MapView></div>
    <p className="dim small">{L("旗帜差异请对照上方两面旗帜；地图中两国分别以不同颜色高亮。", "Compare the two flags above; the map highlights both countries.")}</p>
    <button className="btn primary" onClick={onTrain}>{L("只练这一组", "Train this pair")}</button>
  </div>;
}

// ---------------- workshop (custom challenges — never ranked) ----------------
interface Custom { name: string; types: QType[]; diff: number; count: number; timeSec: number; lives: number; borders: boolean; hints: boolean; scope: string; mirror: boolean; leak: boolean }
const PRESETS: { id: string; zh: string; en: string; c: Partial<Custom> }[] = [
  { id: "merciless", zh: "毫不留情", en: "Merciless", c: { lives: 1, diff: 5 } }, { id: "blackout", zh: "全球断电", en: "Global blackout", c: { borders: false, types: ["mapName", "shape", "sweep"] } },
  { id: "blitz", zh: "闪电战", en: "Blitz", c: { timeSec: 8, count: 20 } }, { id: "mirror", zh: "镜像世界", en: "Mirror world", c: { mirror: true, types: ["mapName", "shape", "border"] } },
  { id: "leak", zh: "记忆泄漏", en: "Memory leak", c: { leak: true, types: ["flag", "shape", "mapName", "memory"] } }, { id: "marathon", zh: "千题马拉松", en: "Thousand marathon", c: { count: 1000, timeSec: 0 } },
  { id: "impossible", zh: "不可能模式", en: "Impossible", c: { diff: 5, timeSec: 6, lives: 1, hints: false } },
];
const DEF: Custom = { name: "", types: ["flag", "capital", "mapName"], diff: 3, count: 10, timeSec: 20, lives: 0, borders: true, hints: true, scope: "all", mirror: false, leak: false };
export const encodeCustom = (c: Custom) => btoa(unescape(encodeURIComponent(JSON.stringify(c))));
export function decodeCustom(s: string): Custom | null { try { const x = JSON.parse(decodeURIComponent(escape(atob(s.trim())))); return { ...DEF, ...x, types: (x.types || []).filter((t: string) => t in TYPE_INFO), count: Math.max(1, Math.min(1000, +x.count || 10)) }; } catch { return null; } }
export function Workshop() {
  const { L, lang } = useLang(); useProfile(); const c = getClassic();
  const [cfg, setCfg] = useState<Custom>(DEF); const [run, setRun] = useState<Custom | null>(null); const [res, setRes] = useState<Answered[] | null>(null); const [imp, setImp] = useState(""); const [msg, setMsg] = useState("");
  const bank = useBank(true);
  if (!bank) return <><TopBar code="W" title="WORKSHOP" /><Loading /></>;
  const code = encodeCustom(cfg);
  if (res && run) return <div className="screen"><TopBar code="W" title={L("地理工坊", "WORKSHOP")} /><Results data={{ ...resultData("custom", `${run.name || L("自定义挑战", "Custom")} · ${L("不计排位", "unranked")}`, res, L), bestKey: `custom:${hashSeed(encodeCustom(run))}` }} onRetry={() => setRes(null)} /></div>;
  if (run) { const b = run.scope === "all" ? bank : run.scope === "micro" ? subBank(bank, x => x.area < 30000) : subBank(bank, x => x.cont === run.scope);
    return <div className={`screen ${run.mirror ? "mirror-world" : ""} ${run.leak ? "memory-leak" : ""}`}><TopBar code="W" title={`${run.name || L("自定义挑战", "CUSTOM")} · ${L("不计排位", "UNRANKED")}`} /><div className="cl-wrap">
      <Runner bank={b} spec={{ types: run.types.length ? run.types : ["flag"], diff: run.diff, count: run.count, timeSec: run.timeSec || undefined, lives: run.lives || undefined, borders: run.borders, hints: run.hints }} onDone={a => { submitBoard(`custom:${hashSeed(encodeCustom(run))}`, Math.round(score01(a) * 1000), run.name || "custom"); setRes(a); }} /></div></div>; }
  const tog = (t: QType) => setCfg({ ...cfg, types: cfg.types.includes(t) ? cfg.types.filter(x => x !== t) : [...cfg.types, t] });
  return <div className="screen"><TopBar code="W" title={L("地理工坊 · 自定义挑战", "WORKSHOP · CUSTOM")} /><div className="page workshop">
    <p className="lead">{L("自由组合题库、难度、时间与规则，保存并用挑战码分享。自制挑战与官方排位完全隔离：不产生 CRP，只进入本地纪录。", "Combine question types, difficulty, timing and rules; save and share a challenge code. Custom challenges are isolated from ranked play: no CRP, local records only.")}</p>
    <div className="row wrap">{PRESETS.map(p => <button key={p.id} className="btn" onClick={() => setCfg({ ...DEF, ...p.c, name: lang === "zh" ? p.zh : p.en })}>{lang === "zh" ? p.zh : p.en}</button>)}</div>
    <label>{L("名称", "Name")} <input value={cfg.name} onChange={e => setCfg({ ...cfg, name: e.target.value })} /></label>
    <div className="ws-types">{(Object.keys(TYPE_INFO) as QType[]).map(t => <label key={t} className={cfg.types.includes(t) ? "on" : ""}><input type="checkbox" checked={cfg.types.includes(t)} onChange={() => tog(t)} />{lang === "zh" ? TYPE_INFO[t].zh : TYPE_INFO[t].en}</label>)}</div>
    <Seg label={L("难度", "DIFFICULTY")} value={cfg.diff} onChange={v => setCfg({ ...cfg, diff: v })} options={[[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]]} />
    <Seg label={L("题量", "COUNT")} value={cfg.count} onChange={v => setCfg({ ...cfg, count: v })} options={[[5, "5"], [10, "10"], [20, "20"], [50, "50"], [1000, "1000"]]} />
    <Seg label={L("每题时间", "TIME/Q")} value={cfg.timeSec} onChange={v => setCfg({ ...cfg, timeSec: v })} options={[[0, "∞"], [6, "6s"], [8, "8s"], [15, "15s"], [20, "20s"], [30, "30s"]]} />
    <Seg label={L("生命", "LIVES")} value={cfg.lives} onChange={v => setCfg({ ...cfg, lives: v })} options={[[0, "∞"], [1, "1"], [3, "3"], [5, "5"]]} />
    <Seg label={L("范围", "SCOPE")} value={cfg.scope} onChange={v => setCfg({ ...cfg, scope: v })} options={[["all", L("全球", "World")], ["micro", L("微型国家", "Micro")], ...Object.entries(CONT).map(([k, v]) => [k, T(lang, v)] as [string, string])]} />
    <div className="row wrap"><label><input type="checkbox" checked={cfg.borders} onChange={e => setCfg({ ...cfg, borders: e.target.checked })} /> {L("显示国界", "Borders")}</label>
      <label><input type="checkbox" checked={cfg.hints} onChange={e => setCfg({ ...cfg, hints: e.target.checked })} /> {L("允许提示", "Hints")}</label>
      <label><input type="checkbox" checked={cfg.mirror} onChange={e => setCfg({ ...cfg, mirror: e.target.checked })} /> {L("镜像地图", "Mirror map")}</label>
      <label><input type="checkbox" checked={cfg.leak} onChange={e => setCfg({ ...cfg, leak: e.target.checked })} /> {L("图像 3 秒后消失", "Images vanish after 3 s")}</label></div>
    <div className="row"><button className="btn primary big" data-act="ws-start" disabled={!cfg.types.length} onClick={() => setRun(cfg)}>{L("开始", "START")} ▸</button>
      <button className="btn" onClick={() => { updateClassic(x => { x.custom.unshift({ id: String(Date.now()), name: cfg.name || L("未命名挑战", "Untitled"), code, at: Date.now() }); x.custom = x.custom.slice(0, 30); }); setMsg(L("已保存", "Saved")); }}>{L("保存", "Save")}</button></div>
    <label>{L("挑战码（复制分享）", "Challenge code (copy to share)")}<textarea readOnly value={code} rows={2} onFocus={e => e.target.select()} /></label>
    <form className="row" onSubmit={e => { e.preventDefault(); const x = decodeCustom(imp); if (x) { setCfg(x); setMsg(L("已导入", "Imported")); } else setMsg(L("挑战码无效", "Invalid code")); }}><input value={imp} onChange={e => setImp(e.target.value)} placeholder={L("粘贴挑战码导入", "Paste a code to import")} /><button className="btn">{L("导入", "Import")}</button></form>
    {msg && <p className="ok-msg">{msg}</p>}
    <h3>{L("已保存的挑战", "Saved challenges")}</h3>
    <ul>{c.custom.map(x => <li key={x.id}><button className="linklike" onClick={() => { const d = decodeCustom(x.code); if (d) setCfg(d); }}>{x.name}</button> <small className="dim">{new Date(x.at).toLocaleDateString()}</small></li>)}</ul>
  </div></div>;
}

// ---------------- local leaderboards ----------------
export function Boards() {
  const { L, lang } = useLang(); useProfile(); const c = getClassic(); const p = getProfile();
  const groups: [string, Tx, (k: string) => boolean][] = [["rank", ["经典综合（排位表现）", "Overall (ranked performance)"], k => k === "rank:accuracy"], ["daily", ["每日挑战", "Daily"], k => k === "daily"],
    ["modes", ["各玩法", "Modes"], k => k.startsWith("mode:")], ["exam", ["晋级考试", "Exams"], k => k.startsWith("exam:")], ["boss", ["段位 Boss", "Bosses"], k => k.startsWith("boss:")], ["custom", ["自制挑战（单独记录）", "Custom (separate)"], k => k.startsWith("custom:")]];
  const name = (k: string) => { const m = CLASSIC_MODES.find(x => `mode:${x.id}` === k); return m ? (lang === "zh" ? m.zh : m.en) : k.replace(/^(mode|exam|boss|custom):/, ""); };
  return <div className="screen"><TopBar code="LB" title={L("本地排行榜", "LOCAL LEADERBOARDS")} /><div className="page boards">
    <p className="warn-msg">{L("这里是本设备的本地纪录。游戏没有在线服务器，因此不显示任何“全球排名”，也不会用虚构玩家填充。", "These are local records on this device. There is no online server, so no 'global ranking' is shown and no fake players are added.")}</p>
    <h3>{L("经典模式原有纪录", "Original classic records")}</h3>
    <table><tbody>{Object.entries(p.bestRaw).slice(0, 30).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>
    {groups.map(([g, title, f]) => { const keys = Object.keys(c.boards).filter(f); if (!keys.length) return null; return <section key={g}><h3>{T(lang, title)}</h3>
      {keys.map(k => <div key={k} className="board"><b>{name(k)}</b><ol>{c.boards[k].map((e, i) => <li key={i}>{(e.v / 10).toFixed(1)} <small className="dim">{e.label} · {new Date(e.at).toLocaleDateString()}</small></li>)}</ol></div>)}</section>; })}
  </div></div>;
}

// ---------------- classic achievements (with GDP WARS rewards) ----------------
interface ClAch { id: string; name: Tx; desc: Tx; reward: import("../rank").Reward; test: (c: ReturnType<typeof getClassic>, p: ReturnType<typeof getProfile>) => boolean }
const sumCat = (c: ReturnType<typeof getClassic>, cat: Cat) => Object.values(c.mastery).reduce((a, m) => a + (m[cat]?.[0] || 0), 0);
export const CL_ACH: ClAch[] = [
  { id: "globalSweep", name: ["全球一刀切", "Global One Sweep"], desc: ["在全球征服中一刀切完成整张地图", "Get ONE SWEEP in Global Domination"], reward: { k: "gear", id: "oneSweep" }, test: (_c, p) => !!p.achievements.ONE_SWEEP },
  { id: "flagOracle", name: ["国旗全知者", "Flag Oracle"], desc: ["累计认出全部 195 面国旗", "Identify all 195 flags at least once"], reward: { k: "gear", id: "worldmap" }, test: (_c, p) => Object.keys(p.flagsSeen).length >= 195 },
  { id: "adminBoss", name: ["行政区管理员", "Regional Administrator"], desc: ["行政区题累计答对 100 次", "100 correct admin-region answers"], reward: { k: "mats", n: 3000 }, test: c => sumCat(c, "admin") >= 100 },
  { id: "pinMaster", name: ["精准定位大师", "Pinpoint Master"], desc: ["定位类题目累计答对 200 次", "200 correct location answers"], reward: { k: "gear", id: "dish" }, test: c => sumCat(c, "locate") >= 200 },
  { id: "fossil", name: ["历史活化石", "Living Fossil"], desc: ["历史地理题累计答对 50 次", "50 correct history answers"], reward: { k: "civShards", id: "ROM", n: 30 }, test: c => sumCat(c, "history") >= 50 },
  { id: "coordMonster", name: ["坐标怪物", "Coordinate Monster"], desc: ["自然地理 / 坐标题累计答对 80 次", "80 correct coordinate & physical answers"], reward: { k: "gear", id: "compass" }, test: c => sumCat(c, "nature") >= 80 },
  { id: "marathon", name: ["千题马拉松", "Thousand-Question Marathon"], desc: ["经典 II 累计作答 1000 题", "Answer 1,000 Classic II questions"], reward: { k: "gear", id: "ruler" }, test: c => Object.values(c.mastery).reduce((a, m) => a + Object.values(m).reduce((x, v) => x + (v?.[1] || 0), 0), 0) >= 1000 },
  { id: "econGeo", name: ["商业地理学家", "Commercial Geographer"], desc: ["经济数据题累计答对 50 次", "50 correct economy answers"], reward: { k: "asset", id: "dubaimall", n: 5 }, test: c => sumCat(c, "econ") >= 50 },
  { id: "puzzler", name: ["世界地图拼图大师", "World Puzzle Master"], desc: ["世界拼图得分 ≥ 90%", "Score ≥ 90% in World Puzzle"], reward: { k: "gear", id: "miniscraper" }, test: c => (c.boards["mode:puzzle"]?.[0]?.v || 0) >= 900 },
  { id: "detective", name: ["地理密室侦探", "Escape-Room Detective"], desc: ["破解全部地理密室案件", "Solve every escape-room case"], reward: { k: "gear", id: "dish" }, test: c => ESCAPE.every(e => !!c.ach["case:" + e.id]) },
  { id: "allConts", name: ["全部大洲精通", "Every Continent"], desc: ["领取全部 6 个洲级掌握奖励", "Claim all six continent mastery rewards"], reward: { k: "gear", id: "everest" }, test: c => Object.keys(CONT).every(k => !!c.masteryClaimed["cont:" + k]) },
];
export function checkAchievements() {
  const c = getClassic(), p = getProfile();
  const fresh = CL_ACH.filter(a => !c.ach[a.id] && a.test(c, p));
  if (!fresh.length) return;
  updateClassic(x => { for (const a of fresh) x.ach[a.id] = Date.now(); });
  deliver(fresh.map(a => ({ key: `ach:${a.id}`, r: a.reward })));
}
export function Achievements2() {
  const { L, lang } = useLang(); useProfile(); checkAchievements(); const c = getClassic();
  return <div className="screen"><TopBar code="A" title={L("经典成就", "CLASSIC ACHIEVEMENTS")} /><div className="page"><p className="dim">{L("奖励发放到 GDP WARS，只影响养成，不影响经典竞技的公平性。", "Rewards go to GDP WARS; they never affect classic scoring.")}</p>
    <div className="cl-ach-grid">{CL_ACH.map(a => <div key={a.id} className={`ach ${c.ach[a.id] ? "got" : ""}`}><b>{T(lang, a.name)}</b><span>{T(lang, a.desc)}</span><em>{rewardLabel(a.reward, lang)}</em>{c.ach[a.id] && <small>✔ {new Date(c.ach[a.id]).toLocaleDateString()}</small>}</div>)}</div></div></div>;
}
import { rewardText as rewardLabel } from "./RankHub";

// ---------------- bingo ----------------
function Bingo({ bank }: { bank: Bank }) {
  const { L, lang } = useLang();
  const [card] = useState<QType[]>(() => shuffle(["flag", "capital", "shape", "mapName", "coords", "common", "sort", "hist", "border", "admin1", "flagSpot", "describe"] as QType[], mulberry32((Math.random() * 1e9) | 0)).slice(0, 9));
  const [done, setDone] = useState<(boolean | null)[]>(Array(9).fill(null)); const [cell, setCell] = useState<number | null>(null);
  const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].filter(l => l.every(i => done[i] === true)).length;
  if (cell !== null) return <div className="screen"><TopBar code="BG" title={L("地理宾果", "GEO BINGO")} /><div className="cl-wrap"><Runner bank={bank} spec={{ types: [card[cell]], diff: 3, count: 1 }} onDone={a => { const n = [...done]; n[cell] = a[0].g.ok; setDone(n); setCell(null); if (a[0].g.ok) sfx.correct(); }} /></div></div>;
  const finished = done.every(x => x !== null);
  if (finished) submitBoard("mode:bingo", lines * 125, `${lines} lines`);
  return <div className="screen"><TopBar code="BG" title={L("地理宾果", "GEO BINGO")} /><div className="page center">
    <p>{L("每格是一道指定题型的题目；连成一行（横、竖、斜）得一条线。", "Each cell is one question of that type; complete rows, columns or diagonals.")}</p>
    <div className="bingo">{card.map((t, k) => <button key={k} className={`bc ${done[k] === true ? "ok" : done[k] === false ? "bad" : ""}`} disabled={done[k] !== null} onClick={() => setCell(k)}>{lang === "zh" ? TYPE_INFO[t].zh : TYPE_INFO[t].en}</button>)}</div>
    <h2 data-lines={lines}>{L(`${lines} 条线`, `${lines} line(s)`)}</h2>{finished && <p>{L("任务卡完成！", "Card complete!")}</p>}
  </div></div>;
}

// ---------------- world puzzle ----------------
function Puzzle({ bank }: { bank: Bank }) {
  const { L, lang } = useLang();
  const [region, setRegion] = useState<string | null>(null);
  const pieces = useMemo(() => region ? shuffle(bank.meta.countries.filter(c => c.cont === region && bank.feat[c.id] && !c.tiny && c.area > (region === "EU" ? 20000 : 150000)), mulberry32(hashSeed(region + todayKey()))).slice(0, 8) : [], [region]);
  const [placed, setPlaced] = useState<Record<string, number>>({}); const [cur, setCur] = useState(0); const [rot, setRot] = useState(0); const [err, setErr] = useState<string>("");
  const rotations = useMemo(() => pieces.map((_, k) => [45, 90, 135, 180, 225, 270, 315][(k * 3) % 7]), [pieces]);
  if (!region) return <div className="screen"><TopBar code="PZ" title={L("世界拼图", "WORLD PUZZLE")} /><div className="setup"><h1>🧩 {L("世界拼图", "World Puzzle")}</h1>
    <p className="lead">{L("把打乱的国家轮廓转正（每次 45°），然后点击它在地图上的位置。落点在国土内或 300 km 内会吸附到位，误差计入得分。", "Rotate each scrambled outline upright (45° steps), then click where it belongs. Inside or within 300 km snaps into place; the error is scored.")}</p>
    <div className="row wrap">{Object.entries(CONT).map(([k, v]) => <button key={k} className="btn" onClick={() => { setRegion(k); setRot(0); }}>{T(lang, v)}</button>)}</div></div></div>;
  const p = pieces[cur]; const total = rotations[cur] !== undefined ? (rotations[cur] + rot) % 360 : 0;
  const finished = cur >= pieces.length;
  const score = Object.values(placed).reduce((a, x) => a + x, 0) / Math.max(1, pieces.length);
  if (finished) { submitBoard("mode:puzzle", Math.round(score * 1000), T(lang, CONT[region])); checkAchievements(); }
  function drop(ll: LonLat) {
    if (finished || !p) return;
    if (total % 360 !== 0) { setErr(L("先把轮廓转正", "Rotate it upright first")); sfx.wrong(); return; }
    const hit = hitCountry(bank, ll, [p.id]); const km = hit ? 0 : distKm(ll, p.label);
    const s = hit ? 1 : km <= 300 ? 0.8 : Math.max(0, 1 - km / 2000) * 0.6;
    setPlaced({ ...placed, [p.id]: s }); setErr(hit || km <= 300 ? L("吸附！", "Snapped!") : L(`偏差 ${km.toFixed(0)} km`, `Off by ${km.toFixed(0)} km`)); (hit || km <= 300) ? sfx.correct() : sfx.wrong(); setCur(cur + 1); setRot(0);
  }
  const fit = { type: "FeatureCollection", features: pieces.map(c => ({ type: "Feature", geometry: bank.feat[c.id].g, properties: {} })) };
  return <div className="screen"><TopBar code="PZ" title={L("世界拼图", "WORLD PUZZLE")} /><div className="puzzle">
    <div className="cl-map tall"><MapView fitTo={fit} onPick={drop}>{ctx => <g><path d={ctx.path({ type: "Sphere" })} className="sphere" />{bank.world.map(f => <path key={f.id} d={ctx.path(f.g)} className={`cty ${placed[f.id] !== undefined ? (placed[f.id] >= 0.8 ? "lit" : "missed") : "dark"}`} />)}</g>}</MapView></div>
    <div className="pz-tray">{finished ? <div><h2 data-score={Math.round(score * 1000)}>{L("完成！", "Done!")} {(score * 100).toFixed(1)}%</h2><button className="btn" onClick={() => { setRegion(null); setPlaced({}); setCur(0); }}>{L("换一块大陆", "Another region")}</button></div> : <>
      <div className="pz-piece" style={{ transform: `rotate(${total}deg)` }}><MapView fitTo={bank.feat[p.id].g} maxZoom={1}>{ctx => <path d={ctx.path(bank.feat[p.id].g)} className="cl-sil" />}</MapView></div>
      <b>{lang === "zh" ? p.zh : p.en}</b> <span className="dim">{cur + 1}/{pieces.length}</span>
      <div className="row center"><button className="btn" onClick={() => setRot(r => (r + 315) % 360)} aria-label="rotate left">⟲</button><button className="btn" onClick={() => setRot(r => (r + 45) % 360)} aria-label="rotate right">⟳</button></div>
      <small className="dim">{total % 360 === 0 ? L("已转正，点击地图放置", "Upright — click the map") : L(`当前旋转 ${total}°`, `Rotation ${total}°`)}</small></>}
      {err && <p className="cl-err">{err}</p>}</div>
  </div></div>;
}
function distKm(a: LonLat, b: [number, number]) { const R = Math.PI / 180, s = Math.sin, c = Math.cos; return 6371 * Math.acos(Math.min(1, s(a[1] * R) * s(b[1] * R) + c(a[1] * R) * c(b[1] * R) * c((a[0] - b[0]) * R))); }

// ---------------- geo escape room ----------------
interface Step { prompt: Tx; flag?: string; map?: string[]; accept: string[]; explain: Tx }
export const ESCAPE: { id: string; title: Tx; intro: Tx; steps: Step[] }[] = [
  { id: "postcard", title: ["失落的明信片", "The Lost Postcard"], intro: ["你在一间旧邮局醒来，桌上只有一张褪色的明信片……", "You wake in an old post office with a faded postcard on the desk…"], steps: [
    { prompt: ["明信片角落印着这面旗帜。你在哪个国家？", "This flag is printed in the corner. Which country are you in?"], flag: "pe", accept: ["peru", "秘鲁"], explain: ["秘鲁。", "Peru."] },
    { prompt: ["邮戳写着「诸王之城」——这个国家首都的名字？", "The postmark says 'City of Kings' — the capital's name?"], accept: ["lima", "利马"], explain: ["利马由皮萨罗于 1535 年建立，旧称“诸王之城”。", "Lima, founded in 1535, was called the City of Kings."] },
    { prompt: ["背面画着地图，向南点亮的邻国是？", "A map on the back lights the southern neighbour. Which country?"], map: ["PER", "CHL"], accept: ["chile", "智利"], explain: ["智利。", "Chile."] },
    { prompt: ["最后一行：「两国交界附近，是世界上最干旱的非极地沙漠」。沙漠名？", "Last line: 'near this border lies the driest non-polar desert'. Its name?"], accept: ["atacama", "阿塔卡马", "阿塔卡马沙漠", "atacama desert"], explain: ["阿塔卡马沙漠。", "The Atacama Desert."] },
  ] },
  { id: "aurora", title: ["极光下的电报", "Telegram Under the Aurora"], intro: ["一封电报把你送到了寒冷的北方……", "A telegram brought you to the cold north…"], steps: [
    { prompt: ["电报纸上的旗帜。这是哪个国家？", "The flag on the telegram. Which country?"], flag: "no", accept: ["norway", "挪威"], explain: ["挪威。", "Norway."] },
    { prompt: ["回电地址是这个国家的首都：", "Reply address: this country's capital:"], accept: ["oslo", "奥斯陆"], explain: ["奥斯陆。", "Oslo."] },
    { prompt: ["你要越过东边陆地边界最长的邻国：", "Cross into the eastern neighbour with the longest land border:"], map: ["NOR", "SWE"], accept: ["sweden", "瑞典"], explain: ["瑞典。", "Sweden."] },
    { prompt: ["再往南，一座大桥和隧道跨过海峡连到丹麦。海峡名？", "Further south, a bridge-tunnel crosses the strait to Denmark. The strait?"], accept: ["oresund", "øresund", "the sound", "厄勒海峡", "松德海峡"], explain: ["厄勒海峡（Øresund）。", "The Øresund."] },
  ] },
  { id: "silk", title: ["丝路驿站", "The Silk Road Inn"], intro: ["沙尘散去，你站在一座蓝色穹顶下……", "The dust settles; you stand beneath a blue dome…"], steps: [
    { prompt: ["你的定位仪显示 39.65°N 66.96°E。哪个国家？", "Your locator reads 39.65°N 66.96°E. Which country?"], accept: ["uzbekistan", "乌兹别克斯坦"], explain: ["乌兹别克斯坦。", "Uzbekistan."] },
    { prompt: ["这座以蓝色穹顶闻名的丝路古城：", "This Silk Road city famous for its blue domes:"], accept: ["samarkand", "撒马尔罕", "samarqand"], explain: ["撒马尔罕。", "Samarkand."] },
    { prompt: ["1400 年左右以这座城市为都城的帝国：", "The empire that made it its capital around 1400:"], accept: ["timurid empire", "timurid", "帖木儿帝国", "帖木儿"], explain: ["帖木儿帝国。", "The Timurid Empire."] },
    { prompt: ["这个国家是双重内陆国。世界上另一个双重内陆国是？", "This country is doubly landlocked. The world's only other one?"], accept: ["liechtenstein", "列支敦士登"], explain: ["列支敦士登。", "Liechtenstein."] },
  ] },
];
function Escape({ bank }: { bank: Bank }) {
  const { L, lang } = useLang(); useProfile(); const c = getClassic();
  const [cs, setCs] = useState<number | null>(null); const [step, setStep] = useState(0); const [t, setT] = useState(""); const [fb, setFb] = useState<null | boolean>(null); const [tries, setTries] = useState(0);
  if (cs === null) return <div className="screen"><TopBar code="ER" title={L("地理密室", "GEO ESCAPE ROOM")} /><div className="page"><h1>🗝️ {L("地理密室", "Geo Escape Room")}</h1>
    <p className="lead">{L("每个案件有独立剧情和连续线索（国旗、地图、历史、坐标与自然地理），答案都可以查证。", "Each case has its own story and a chain of verifiable clues.")}</p>
    {ESCAPE.map((e, k) => <button key={e.id} className="card" onClick={() => { setCs(k); setStep(0); setFb(null); setT(""); setTries(0); }}><b>{T(lang, e.title)}</b><span>{T(lang, e.intro)}</span><em>{c.ach["case:" + e.id] ? "✔" : ""}</em></button>)}</div></div>;
  const E2 = ESCAPE[cs]; const S = E2.steps[step]; const solved = step >= E2.steps.length;
  if (solved) return <div className="screen"><TopBar code="ER" title={T(lang, E2.title)} /><div className="page center"><h1>🔓 {L("逃出密室！", "Escaped!")}</h1><p>{L(`错误次数：${tries}`, `Mistakes: ${tries}`)}</p><button className="btn primary" onClick={() => setCs(null)}>{L("案件列表", "Cases")}</button></div></div>;
  const ok = (v: string) => S.accept.map(normalize).includes(normalize(v));
  return <div className="screen"><TopBar code="ER" title={T(lang, E2.title)} /><div className="page escape">
    <p className="dim">{T(lang, E2.intro)} · {L("线索", "Clue")} {step + 1}/{E2.steps.length}</p>
    <h2>{T(lang, S.prompt)}</h2>
    {S.flag && <img className="cl-flag" src={flagUrl(S.flag)} alt="flag" />}
    {S.map && <div className="cl-map"><MapView fitTo={{ type: "FeatureCollection", features: S.map.map(id => ({ type: "Feature", geometry: bank.feat[id].g, properties: {} })) }}>{ctx => <g><path d={ctx.path({ type: "Sphere" })} className="sphere" />{bank.world.map(f => <path key={f.id} d={ctx.path(f.g)} className={`cty ${f.id === S.map![1] ? "lit" : f.id === S.map![0] ? "missed" : "dark"}`} />)}</g>}</MapView></div>}
    {fb !== true ? <form className="cl-type" onSubmit={e => { e.preventDefault(); if (ok(t)) { setFb(true); sfx.correct(); } else { setFb(false); setTries(x => x + 1); sfx.wrong(); } }}><input autoFocus value={t} onChange={e => setT(e.target.value)} /><button className="btn primary">{L("回答", "Answer")}</button></form>
      : <div className="cl-feedback ok"><p>{T(lang, S.explain)}</p><button className="btn primary" autoFocus onClick={() => { const n = step + 1; setStep(n); setFb(null); setT(""); if (n >= E2.steps.length) { updateClassic(x => { x.ach["case:" + E2.id] = Date.now(); }); fx.victory(); checkAchievements(); } }}>{L("下一条线索", "Next clue")} ▸</button></div>}
    {fb === false && <p className="cl-err">{L("不对，再想想（可以换中文或英文）", "Not quite — try again (Chinese or English)")}</p>}
  </div></div>;
}
void makeQ; void buildQuestions;
