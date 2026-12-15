import React, { useEffect, useMemo, useState } from "react";
import { geoEqualEarth, geoPath } from "d3-geo";
import { onlineCfg, setOnline, topGlobal, duelCreate, duelJoin, duelQuick, duelRoom, duelProgress, type GlobalRow, type Room } from "../../core/online";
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
import { TYPE_INFO, makeQ, traitList, indexes, type Q, type QType, type Tx, type Cat } from "../questions";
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
  { id: "recon", zh: "卫星侦察", en: "Satellite Recon", desc: ["NASA 卫星图（含夜间灯光）：认国家、半岛、湖泊与三角洲", "NASA imagery (incl. night lights): countries, peninsulas, lakes, deltas"], types: ["sat"], icon: "🛰️" },
  { id: "coa", zh: "国徽档案", en: "Coat-of-Arms Archive", desc: ["193 个国家的国徽与国家纹章（Wikimedia Commons）", "Arms and emblems of 193 states (Wikimedia Commons)"], types: ["coa"], icon: "🛡️" },
  { id: "exam", zh: "世界地理混合考试", en: "World Geography Exam", desc: ["综合全部题型", "Every question type mixed"], types: ["flag", "capital", "shape", "mapName", "admin1", "coords", "coordsRev", "hist", "era", "common", "sort", "border", "sweep", "memory", "route", "flagSpot", "slice", "describe", "coa", "sat"], icon: "🎓", admin: true },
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
        <button className="card" onClick={() => go("/boards")}><b>🏆 {L("全球 / 本地排行榜", "Global & local leaderboards")}</b><span>{L("在线榜需自愿开启", "online is opt-in")}</span></button>
        <button className="card" data-act="online-duel" onClick={() => go("/online")}><b>⚔️ {L("联机定位竞技", "Online location arena")}</b><span>{L("1V1 / 2V2 · 房间码 / 国家榜", "1V1 / 2V2 · rooms / country ranks")}</span></button>
        <button className="card" onClick={() => go("/achievements2")}><b>🎖️ {L("经典成就", "Classic achievements")}</b><span>{Object.keys(c.ach).length}/{CL_ACH.length}</span></button>
      </div>
      <h3>{L("经典玩法", "Classic modes")}</h3>
      <div className="cl-modes">{CLASSIC_MODES.map(m => <button key={m.id} className="cl-mode" data-mode={m.id} onClick={() => go(`/c/${m.id}`)}><span className="i">{m.icon}</span><b>{lang === "zh" ? m.zh : m.en}</b><small>{T(lang, m.desc)}</small>
        {c.boards[`mode:${m.id}`]?.[0] && <em>★ {(c.boards[`mode:${m.id}`][0].v / 10).toFixed(1)}%</em>}</button>)}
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
    if (d === today && !c.daily[d]) { updateClassic(x => { x.daily[d] = { score: s, at: Date.now(), detail: `${a.filter(z => z.g.ok).length}/${a.length}` }; }); deliver([{ key: `daily:${d}#0`, r: { k: "asset", id: s >= 0.8 ? "outlets" : "seven", n: s >= 0.8 ? 10 : 30 } }, { key: `daily:${d}#1`, r: { k: "mats", n: 150 } }]); submitBoard("daily", Math.round(s * 1000), d); submitBoard(`daily:${d}`, Math.round(s * 1000), `${a.filter(z => z.g.ok).length}/${a.length}`); }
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
export function OnlineSettings({ compact }: { compact?: boolean }) {
  const { L } = useLang(); const [c, setC] = useState(onlineCfg()); const [name, setName] = useState(c.name);
  return <div className={`online-cfg ${compact ? "compact" : ""}`}>
    <label className="row"><input type="checkbox" data-act="online-toggle" checked={c.enabled} onChange={e => setC(setOnline({ enabled: e.target.checked, name }))} /> {L("把我的成绩上传到全球排行榜（公开显示昵称和分数）", "Upload my scores to the global leaderboards (nickname and score are public)")}</label>
    <form className="row" onSubmit={e => { e.preventDefault(); setC(setOnline({ name })); }}><input data-act="online-name" value={name} maxLength={20} placeholder={L("昵称（最多 20 字）", "Nickname (max 20)")} onChange={e => setName(e.target.value)} /><button className="btn">{L("保存昵称", "Save name")}</button></form>
    {c.enabled && !c.name.trim() && <p className="warn-msg">{L("先填写昵称才会上传。", "Set a nickname first — nothing is uploaded without one.")}</p>}
    {!compact && <p className="dim small">{L("只上传：昵称、随机生成的设备编号、榜单名、分数和简短说明；不上传任何其他存档内容。分数由服务器做范围和频率校验，但这是单机网页游戏，无法完全防作弊。", "Only nickname, a random device id, board, score and a short note are sent — nothing else from your save. The server checks ranges and rate, but a browser game cannot fully prevent cheating.")}</p>}
  </div>;
}
export function Boards() {
  const { L, lang } = useLang(); useProfile(); const c = getClassic(); const p = getProfile();
  const [tab, setTab] = useState<"global" | "local">("global");
  const boardsG: [string, string][] = [["rank:div", L("经典段位", "Classic rank")], [`daily:${todayKey()}`, L("今日每日挑战", "Today's daily")], ...CLASSIC_MODES.filter(m => !m.special).map(m => [`mode:${m.id}`, lang === "zh" ? m.zh : m.en] as [string, string])];
  const [gb, setGb] = useState(boardsG[0][0]); const [rows, setRows] = useState<GlobalRow[] | null>(null); const [err, setErr] = useState("");
  useEffect(() => { if (tab !== "global") return; setRows(null); setErr(""); topGlobal(gb).then(setRows).catch(e => setErr(String(e.message || e))); }, [tab, gb]);
  const me = onlineCfg().id;
  const fmt = (k: string, v: number) => k === "rank:div" ? `${divName(Math.floor(v / 1000), lang)} · ${v % 1000} CRP` : `${(v / 10).toFixed(1)}%`;
  const groups: [string, Tx, (k: string) => boolean][] = [["rank", ["经典综合（排位表现）", "Overall (ranked performance)"], k => k === "rank:accuracy"], ["daily", ["每日挑战", "Daily"], k => k === "daily"],
    ["modes", ["各玩法", "Modes"], k => k.startsWith("mode:")], ["exam", ["晋级考试", "Exams"], k => k.startsWith("exam:")], ["boss", ["段位 Boss", "Bosses"], k => k.startsWith("boss:")], ["custom", ["自制挑战（单独记录）", "Custom (separate)"], k => k.startsWith("custom:")]];
  const name = (k: string) => { const m = CLASSIC_MODES.find(x => `mode:${x.id}` === k); return m ? (lang === "zh" ? m.zh : m.en) : k.replace(/^(mode|exam|boss|custom):/, ""); };
  return <div className="screen"><TopBar code="LB" title={L("排行榜", "LEADERBOARDS")} /><div className="page boards">
    <Seg label={L("榜单", "BOARDS")} value={tab} onChange={setTab} options={[["global", L("全球（在线）", "Global (online)")], ["local", L("本设备", "This device")]]} />
    {tab === "global" ? <>
      <OnlineSettings />
      <button className="btn" onClick={()=>navigate("/arena-boards")}>{L("定位竞技 · 国家榜 / 全球榜","Location arena · country / global rankings")} ↗</button>
      <div className="row wrap">{boardsG.map(([k, n]) => <button key={k} className={`btn sm ${gb === k ? "primary" : ""}`} onClick={() => setGb(k)}>{n}</button>)}</div>
      {err ? <p className="warn-msg" data-online="error">{L("无法连接在线排行榜：", "Could not reach the online leaderboard: ")}{err}</p>
        : !rows ? <p className="dim">{L("加载中…", "Loading…")}</p>
        : rows.length === 0 ? <p className="dim" data-online="empty">{L("这个榜单还没有成绩。第一名留给你。", "No scores on this board yet.")}</p>
        : <table className="gboard" data-online="rows"><tbody>{rows.map((r, i) => <tr key={i} className={r.player === me ? "me" : ""}><td>#{i + 1}</td><td>{r.name}</td><td>{fmt(gb, r.score)}</td><td className="dim small">{r.detail}</td><td className="dim small">{new Date(r.updated_at).toLocaleDateString()}</td></tr>)}</tbody></table>}
      <p className="dim small">{L("全球榜只显示真实上传的成绩，不含任何虚构玩家。自制挑战、练习和考试不进入全球榜。", "Only real uploaded scores — no fake players. Custom challenges, practice and exams never go to global boards.")}</p>
    </> : <>
      <p className="warn-msg">{L("这里是本设备的本地纪录。", "These are local records on this device.")}</p>
      <h3>{L("经典模式原有纪录", "Original classic records")}</h3>
      <table><tbody>{Object.entries(p.bestRaw).slice(0, 30).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>
      {groups.map(([g, title, f]) => { const keys = Object.keys(c.boards).filter(f); if (!keys.length) return null; return <section key={g}><h3>{T(lang, title)}</h3>
        {keys.map(k => <div key={k} className="board"><b>{name(k)}</b><ol>{c.boards[k].map((e, i) => <li key={i}>{(e.v / 10).toFixed(1)} <small className="dim">{e.label} · {new Date(e.at).toLocaleDateString()}</small></li>)}</ol></div>)}</section>; })}
    </>}
  </div></div>;
}

// ---------------- online duel ----------------
type DuelView = { k: "lobby" } | { k: "wait"; code: string } | { k: "play"; room: Room } | { k: "end"; room: Room };
export function OnlineDuel() {
  const { L, lang } = useLang(); const bank = useBank(); const cfg = onlineCfg();
  const [v, setV] = useState<DuelView>({ k: "lobby" }); const [code, setCode] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<Room | null>(null); const [types, setTypes] = useState<QType[]>(["flag", "capital", "mapName", "shape"]);
  const myRole = (r: Room) => (r.host === cfg.id ? "host" : "guest");
  // poll the room while waiting / playing
  useEffect(() => {
    const c = v.k === "wait" ? v.code : v.k === "play" ? v.room.code : null; if (!c) return;
    let stop = false; const tick = async () => { try { const r = await duelRoom(c); if (stop || !r) return; setRoom(r);
      if (v.k === "wait" && r.status !== "waiting") setV({ k: "play", room: r });
      if (v.k === "play" && r.status === "finished") setV({ k: "end", room: r }); } catch (e: any) { setErr(String(e.message || e)); } };
    tick(); const id = setInterval(tick, 900); return () => { stop = true; clearInterval(id); };
  }, [v.k, v.k === "wait" ? v.code : v.k === "play" ? v.room.code : ""]);
  const go = async (f: () => Promise<string>) => { setErr(""); setBusy(true); try { const c = await f(); const r = await duelRoom(c); if (!r) throw new Error("room not found"); setRoom(r); setV(r.status === "waiting" ? { k: "wait", code: c } : { k: "play", room: r }); } catch (e: any) { setErr(String(e.message || e)); } setBusy(false); };
  if (!bank) return <><TopBar code="OD" title="ONLINE DUEL" /><Loading /></>;
  if (v.k === "play") {
    const r = room || v.room; const me = myRole(r) === "host" ? r.host_prog : r.guest_prog; const op = myRole(r) === "host" ? r.guest_prog : r.host_prog;
    const opName = myRole(r) === "host" ? r.guest_name : r.host_name;
    if (me.done) return <div className="screen"><TopBar code="OD" title={L("在线对战", "ONLINE DUEL")} /><div className="page center"><h2>{L("你已完成，等待对手…", "Done — waiting for your opponent…")}</h2><p>{opName}: {op.i}/{r.count} · {op.score}</p></div></div>;
    return <div className="screen"><TopBar code="OD" title={`${L("在线对战", "ONLINE DUEL")} · ${r.code}`} /><div className="cl-wrap">
      <div className="duel-bar"><span>{L("你", "You")}: {me.score}</span><span className="dim">vs</span><span data-opp>{opName || "?"}: {op.score} ({op.i}/{r.count}{op.done ? " ✔" : ""})</span></div>
      <Runner bank={bank} spec={{ types: r.types.split(",") as QType[], diff: r.diff, count: r.count, seed: r.seed, timeSec: 20 }}
        onAnswer={(_a, all) => { const sc = all.reduce((t, x) => t + Math.round(x.g.score * (700 + 300 * Math.max(0, 1 - x.ms / ((x.limitMs || 20000))))), 0); void duelProgress(r.code, { i: all.length, score: sc, done: false }); }}
        onDone={all => { const sc = all.reduce((t, x) => t + Math.round(x.g.score * (700 + 300 * Math.max(0, 1 - x.ms / ((x.limitMs || 20000))))), 0); void duelProgress(r.code, { i: all.length, score: sc, done: true }).then(() => duelRoom(r.code)).then(x => x && setRoom(x)); }} />
    </div></div>;
  }
  if (v.k === "end") {
    const r = v.room; const mine = myRole(r) === "host" ? r.host_prog : r.guest_prog; const theirs = myRole(r) === "host" ? r.guest_prog : r.host_prog;
    const res = mine.score > theirs.score ? L("胜利！", "Victory!") : mine.score < theirs.score ? L("惜败", "Defeat") : L("平局", "Draw");
    return <div className="screen"><TopBar code="OD" title={L("在线对战", "ONLINE DUEL")} /><div className="page center"><h1 data-duel-result>{res}</h1>
      <p>{r.host_name}: {r.host_prog.score} · {r.guest_name}: {r.guest_prog.score}</p><p className="dim small">{L("在线对战不改变经典段位积分。", "Online duels never change classic rank points.")}</p>
      <button className="btn primary" onClick={() => { setV({ k: "lobby" }); setRoom(null); }}>{L("再来一局", "Play again")}</button></div></div>;
  }
  if (v.k === "wait") return <div className="screen"><TopBar code="OD" title={L("在线对战", "ONLINE DUEL")} /><div className="page center">
    <h2>{L("等待对手加入…", "Waiting for an opponent…")}</h2><div className="room-code" data-room={v.code}>{v.code}</div>
    <p>{L("把房间码发给朋友，对方在“加入房间”里输入即可。", "Send this code to a friend; they enter it under Join room.")}</p>{room?.public && <p className="dim">{L("这也是公开快速匹配房间，2 分钟内其他玩家可以自动匹配进来。", "This is also a public quick-match room for 2 minutes.")}</p>}
    {err && <p className="warn-msg">{err}</p>}<button className="btn" onClick={() => setV({ k: "lobby" })}>{L("离开", "Leave")}</button></div></div>;
  const tog = (t: QType) => setTypes(types.includes(t) ? types.filter(x => x !== t) : [...types, t]);
  return <div className="screen"><TopBar code="OD" title={L("在线对战", "ONLINE DUEL")} /><div className="page online-lobby">
    <p className="lead">{L("和另一位玩家在线比赛同一套题：答得越准越快得分越高。双方题目由同一种子生成，完全相同。", "Race another player on the identical question set — accuracy and speed both score.")}</p>
    <OnlineSettings compact />
    <div className="row wrap"><button className="btn primary big" data-act="quick" disabled={busy} onClick={() => go(duelQuick)}>⚡ {L("快速匹配", "Quick match")}</button></div>
    <h3>{L("创建房间", "Create a room")}</h3>
    <div className="ws-types">{(["flag", "capital", "mapName", "shape", "coords", "coa", "sat", "hist", "border", "sort"] as QType[]).map(t => <label key={t} className={types.includes(t) ? "on" : ""}><input type="checkbox" checked={types.includes(t)} onChange={() => tog(t)} />{lang === "zh" ? TYPE_INFO[t].zh : TYPE_INFO[t].en}</label>)}</div>
    <button className="btn" data-act="create" disabled={busy || !types.length} onClick={() => go(() => duelCreate(types, 3, 10, false))}>{L("创建私人房间（10 题）", "Create private room (10 questions)")}</button>
    <h3>{L("加入房间", "Join a room")}</h3>
    <form className="row" onSubmit={e => { e.preventDefault(); if (code.trim()) go(() => duelJoin(code)); }}><input data-act="code" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC123" /><button className="btn" disabled={busy}>{L("加入", "Join")}</button></form>
    {err && <p className="warn-msg" data-online="error">{err}</p>}
    <p className="dim small">{L("原来的同屏双人竞技仍在首页“双人竞技”。", "The original same-screen duel is still on the home page.")}</p>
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
interface BCell { key: string; label: Tx; test: (c: any) => boolean }
/** 4×4 country bingo: every cell is a condition; type one country per cell (each country once). 5 misses allowed. */
export function bingoCard(bank: Bank, seed: number): BCell[] {
  const rng = mulberry32(seed); const C = bank.meta.countries;
  const conts: BCell[] = Object.entries(CONT).map(([k, v]) => ({ key: "cont:" + k, label: [`位于${v[0]}`, `in ${v[1]}`] as Tx, test: (c: any) => c.cont === k }));
  const extra: BCell[] = [
    { key: "pop100", label: ["人口超过 1 亿", "population over 100 million"], test: c => c.pop > 1e8 },
    { key: "pop1", label: ["人口少于 100 万", "population under 1 million"], test: c => c.pop < 1e6 },
    { key: "big", label: ["面积超过 100 万 km²", "area over 1 million km²"], test: c => c.area > 1e6 },
    { key: "nb5", label: ["有 5 个以上陆地邻国", "5+ land neighbours"], test: c => c.borders.length >= 5 },
    { key: "capA", label: ["首都英文名以 A 开头", "capital starts with A"], test: c => /^a/i.test(c.capitals[0]?.en || "") },
    { key: "capB", label: ["首都英文名以 B 开头", "capital starts with B"], test: c => /^b/i.test(c.capitals[0]?.en || "") },
    { key: "capS", label: ["首都英文名以 S 开头", "capital starts with S"], test: c => /^s/i.test(c.capitals[0]?.en || "") },
    { key: "nameIA", label: ["英文国名以 -ia 结尾", "English name ends in -ia"], test: c => /ia$/i.test(c.en) },
    { key: "nameStan", label: ["国名带“斯坦”", "name ends in -stan"], test: c => /stan$/i.test(c.en) },
  ];
  const all = [...conts, ...extra, ...traitList(bank).map(t => ({ key: t.key, label: t.label, test: t.test }))].filter(x => { const n = C.filter(x.test).length; return n >= 3 && n <= 80; });
  return shuffle(all, rng).slice(0, 16);
}
function Bingo({ bank }: { bank: Bank }) {
  const { L, lang } = useLang();
  const [mode, setMode] = useState<"country" | "type" | null>(null);
  const [seed, setSeed] = useState(() => (Math.random() * 1e9) | 0);
  const card = useMemo(() => bingoCard(bank, seed), [seed]);
  const [fill, setFill] = useState<(string | null)[]>(Array(16).fill(null)); const [sel, setSel] = useState<number | null>(null); const [t, setT] = useState(""); const [miss, setMiss] = useState(0); const [msg, setMsg] = useState("");
  // legacy question-type card (kept as an option)
  const [tcard] = useState<QType[]>(() => shuffle(["flag", "capital", "shape", "mapName", "coords", "common", "sort", "hist", "border", "admin1", "flagSpot", "describe"] as QType[], mulberry32((Math.random() * 1e9) | 0)).slice(0, 9));
  const [tdone, setTdone] = useState<(boolean | null)[]>(Array(9).fill(null)); const [tcell, setTcell] = useState<number | null>(null);
  if (!mode) return <div className="screen"><TopBar code="BG" title={L("地理宾果", "GEO BINGO")} /><div className="setup"><h1>🎱 {L("地理宾果", "Geo Bingo")}</h1>
    <button className="btn primary big" data-act="bingo-country" onClick={() => setMode("country")}>{L("国家宾果 4×4（每格写一个符合条件的国家）", "Country bingo 4×4 (one matching country per cell)")}</button>
    <button className="btn big" onClick={() => setMode("type")}>{L("题型宾果 3×3（每格一道指定题型的题）", "Question-type bingo 3×3")}</button></div></div>;
  if (mode === "type") {
    const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].filter(l => l.every(i => tdone[i] === true)).length;
    if (tcell !== null) return <div className="screen"><TopBar code="BG" title={L("地理宾果", "GEO BINGO")} /><div className="cl-wrap"><Runner bank={bank} spec={{ types: [tcard[tcell]], diff: 3, count: 1 }} onDone={a => { const n = [...tdone]; n[tcell] = a[0].g.ok; setTdone(n); setTcell(null); }} /></div></div>;
    return <div className="screen"><TopBar code="BG" title={L("地理宾果", "GEO BINGO")} /><div className="page center">
      <div className="bingo">{tcard.map((ty, k) => <button key={k} className={`bc ${tdone[k] === true ? "ok" : tdone[k] === false ? "bad" : ""}`} disabled={tdone[k] !== null} onClick={() => setTcell(k)}>{lang === "zh" ? TYPE_INFO[ty].zh : TYPE_INFO[ty].en}</button>)}</div>
      <h2 data-lines={lines}>{L(`${lines} 条线`, `${lines} line(s)`)}</h2></div></div>;
  }
  const lines4 = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [3, 6, 9, 12]];
  const lines = lines4.filter(l => l.every(i => fill[i])).length; const over = miss >= 5 || fill.every(Boolean);
  const name = (id: string) => { const c = bank.meta.countries.find(x => x.id === id)!; return lang === "zh" ? c.zh : c.en; };
  function submit(e: React.FormEvent) {
    e.preventDefault(); if (sel === null || over) return;
    const id = indexes(bank).country.lookup(t); const c = id && bank.meta.countries.find(x => x.id === id);
    if (!c) { setMsg(L("没认出这个国家名", "Unknown country name")); return; }
    if (fill.includes(c.id)) { setMsg(L("这个国家已经用过了", "Already used")); return; }
    if (card[sel].test(c)) { const f = [...fill]; f[sel] = c.id; setFill(f); setSel(null); setT(""); setMsg(""); sfx.correct();
      if (f.every(Boolean) || lines4.filter(l => l.every(i => f[i])).length > lines) fx.pop(innerWidth / 2, innerHeight / 3, 24); }
    else { setMiss(m => m + 1); setMsg(L(`${c.zh} 不符合“${card[sel].label[0]}”`, `${c.en} doesn't match "${card[sel].label[1]}"`)); sfx.wrong(); }
  }
  if (over && !(fill as any).__sent) { (fill as any).__sent = 1; submitBoard("mode:bingo", Math.min(1000, lines * 100 + fill.filter(Boolean).length * 25), `${lines} lines`); }
  return <div className="screen"><TopBar code="BG" title={L("国家宾果", "COUNTRY BINGO")} /><div className="page center">
    <p>{L("点一个格子，输入一个符合条件的国家。每个国家只能用一次；最多失误 5 次。横、竖、对角连成一线得分。", "Pick a cell and type a matching country. Each country once; 5 misses allowed. Complete rows, columns and diagonals.")}</p>
    <div className="bingo b4">{card.map((cell, k) => <button key={k} data-cell={k} className={`bc ${fill[k] ? "ok" : ""} ${sel === k ? "sel" : ""}`} disabled={!!fill[k] || over} onClick={() => { setSel(k); setMsg(""); }}>
      <small>{T(lang, cell.label)}</small>{fill[k] && <b>{name(fill[k]!)}</b>}</button>)}</div>
    {sel !== null && !over && <form className="cl-type" onSubmit={submit}><input autoFocus data-act="bingo-input" value={t} onChange={e => setT(e.target.value)} placeholder={T(lang, card[sel].label)} /><button className="btn primary">{L("填入", "Fill")}</button></form>}
    {msg && <p className="cl-err">{msg}</p>}
    <h2 data-lines={lines}>{L(`${lines} 条线 · 失误 ${miss}/5`, `${lines} line(s) · misses ${miss}/5`)}</h2>
    {over && <div><p>{L("这张卡结束了。", "Card over.")}</p>{card.map((c, k) => !fill[k] ? <p key={k} className="dim small">{T(lang, c.label)}：{bank.meta.countries.filter(c.test).slice(0, 3).map(x => lang === "zh" ? x.zh : x.en).join("、")}…</p> : null)}<button className="btn primary" onClick={() => { setSeed((Math.random() * 1e9) | 0); setFill(Array(16).fill(null)); setMiss(0); setSel(null); }}>{L("新卡", "New card")}</button></div>}
  </div></div>;
}

// ---------------- world puzzle ----------------
/** Drag scrambled outlines onto the map. Rotate freely (15° steps: buttons, R/E keys or the wheel while dragging);
 *  a piece snaps home when it is upright (±15°) and dropped inside the country or within 300 km of it. Click-to-place still works. */
function Puzzle({ bank }: { bank: Bank }) {
  const { L, lang } = useLang();
  const [region, setRegion] = useState<string | null>(null);
  const pieces = useMemo(() => region ? shuffle(bank.meta.countries.filter(c => c.cont === region && bank.feat[c.id] && !c.tiny && c.area > (region === "EU" ? 20000 : 150000)), mulberry32(hashSeed(region + todayKey()))).slice(0, 8) : [], [region]);
  const [placed, setPlaced] = useState<Record<string, number>>({}); const [cur, setCur] = useState(0); const [rot, setRot] = useState(0); const [err, setErr] = useState<string>("");
  const [drag, setDrag] = useState<null | { x: number; y: number }>(null);
  const api = React.useRef<any>(null);
  const start = useMemo(() => pieces.map((_, k) => [45, 90, 135, 180, 225, 270, 315, 30, 330, 60][(k * 3) % 10]), [pieces]);
  const total = ((start[cur] ?? 0) + rot + 720) % 360; const upright = total <= 15 || total >= 345;
  useEffect(() => { try { const pc = pieces[cur]; if (localStorage.getItem("geonexus.e2e") && pc) (window as any).__pzTarget = () => api.current?.toScreen(pc.label); } catch { /* ignore */ } });
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "r" || e.key === "R") setRot(r => r + 15); if (e.key === "e" || e.key === "E") setRot(r => r - 15); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  if (!region) return <div className="screen"><TopBar code="PZ" title={L("世界拼图", "WORLD PUZZLE")} /><div className="setup"><h1>🧩 {L("世界拼图", "World Puzzle")}</h1>
    <p className="lead">{L("把打乱的国家轮廓拖到地图上的正确位置。先转正（按钮、R/E 键，或拖动时滚动滚轮，每次 15°），落点在国土内或 300 km 内会吸附到位，误差计入得分。也可以直接点击地图放置。", "Drag each scrambled outline to its place. Rotate it upright first (buttons, R/E keys or the wheel while dragging, 15° steps); drops inside or within 300 km snap home and the error is scored. Clicking the map also works.")}</p>
    <div className="row wrap">{Object.entries(CONT).map(([k, v]) => <button key={k} className="btn" onClick={() => { setRegion(k); setRot(0); }}>{T(lang, v)}</button>)}</div></div></div>;
  const p = pieces[cur]; const finished = cur >= pieces.length;
  const score = Object.values(placed).reduce((a, x) => a + x, 0) / Math.max(1, pieces.length);
  if (finished && !(placed as any).__sent) { (placed as any).__sent = 1; submitBoard("mode:puzzle", Math.round(score * 1000), T(lang, CONT[region])); checkAchievements(); }
  function drop(ll: LonLat) {
    if (finished || !p) return;
    if (!upright) { setErr(L(`先把轮廓转正（当前 ${total}°）`, `Rotate it upright first (now ${total}°)`)); sfx.wrong(); return; }
    const hit = hitCountry(bank, ll, [p.id]); const km = hit ? 0 : distKm(ll, p.label);
    const s = hit ? 1 : km <= 300 ? 0.85 : Math.max(0.05, 0.05 + 0.55 * (1 - km / 3000)); // far drops still score
    setPlaced({ ...placed, [p.id]: s }); setErr(hit || km <= 300 ? L("吸附！", "Snapped!") : L(`偏差 ${km.toFixed(0)} km`, `Off by ${km.toFixed(0)} km`)); (hit || km <= 300) ? sfx.correct() : sfx.wrong(); setCur(cur + 1); setRot(0);
  }
  const onDown = (e: React.PointerEvent) => { if (finished) return; (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ x: e.clientX, y: e.clientY }); };
  const onMove = (e: React.PointerEvent) => { if (drag) setDrag({ x: e.clientX, y: e.clientY }); };
  const onUp = (e: React.PointerEvent) => { if (!drag) return; setDrag(null); const ll = api.current?.fromScreen?.(e.clientX, e.clientY); if (ll) drop(ll); };
  const onWheel = (e: React.WheelEvent) => { setRot(r => r + (e.deltaY > 0 ? 15 : -15)); };
  const fit = { type: "FeatureCollection", features: pieces.map(c => ({ type: "Feature", geometry: bank.feat[c.id].g, properties: {} })) };
  const pieceSvg = p && <Sil g={bank.feat[p.id].g} lon={p.label[0]} />;
  return <div className="screen"><TopBar code="PZ" title={L("世界拼图", "WORLD PUZZLE")} /><div className="puzzle">
    <div className="cl-map tall"><MapView fitTo={fit} onPick={drop} apiRef={api}>{ctx => <g><path d={ctx.path({ type: "Sphere" })} className="sphere" />{bank.world.map(f => <path key={f.id} d={ctx.path(f.g)} className={`cty ${placed[f.id] !== undefined ? (placed[f.id] >= 0.85 ? "lit" : "missed") : "dark"}`} />)}</g>}</MapView></div>
    <div className="pz-tray">{finished ? <div><h2 data-score={Math.round(score * 1000)}>{L("完成！", "Done!")} {(score * 100).toFixed(1)}%</h2><button className="btn" onClick={() => { setRegion(null); setPlaced({}); setCur(0); }}>{L("换一块大陆", "Another region")}</button></div> : <>
      <div className={`pz-piece ${upright ? "upright" : ""}`} data-rot={total} style={{ transform: `rotate(${total}deg)`, opacity: drag ? 0.25 : 1 }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onWheel={onWheel} title={L("拖到地图上", "Drag onto the map")}>{pieceSvg}</div>
      <b>{lang === "zh" ? p.zh : p.en}</b> <span className="dim">{cur + 1}/{pieces.length}</span>
      <div className="row center"><button className="btn" onClick={() => setRot(r => r - 15)} aria-label="rotate left">⟲ 15°</button><button className="btn" onClick={() => setRot(r => r + 15)} aria-label="rotate right">⟳ 15°</button></div>
      <small className="dim">{upright ? L("已转正，拖到地图上（或点击地图）", "Upright — drag it onto the map (or click)") : L(`当前旋转 ${total}°`, `Rotation ${total}°`)}</small></>}
      {err && <p className="cl-err">{err}</p>}</div>
    {drag && p && <div className="pz-ghost" style={{ left: drag.x, top: drag.y, transform: `translate(-50%,-50%) rotate(${total}deg)` }}>{pieceSvg}</div>}
  </div></div>;
}
/** Static outline (no pan/zoom) for draggable puzzle pieces. */
function Sil({ g, lon }: { g: any; lon: number }) {
  const d = useMemo(() => { const pr = geoEqualEarth().rotate([-lon, 0]).fitExtent([[6, 6], [194, 174]], g); return geoPath(pr)(g) || ""; }, [g, lon]);
  return <svg viewBox="0 0 200 180" width="100%" height="100%"><path d={d} className="cl-sil" /></svg>;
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
  { id: "pharaoh", title: ["法老的密码", "The Pharaoh's Cipher"], intro: ["金字塔的阴影里，一块石板刻着线索……", "In the shadow of a pyramid, a tablet holds the clues…"], steps: [
    { prompt: ["石板上画着这面旗帜。你在哪个国家？", "This flag is carved on the tablet. Which country?"], flag: "eg", accept: ["egypt", "埃及"], explain: ["埃及。", "Egypt."] },
    { prompt: ["下一站是这个国家的首都：", "Next stop is the capital:"], accept: ["cairo", "开罗"], explain: ["开罗。", "Cairo."] },
    { prompt: ["沿尼罗河向南，地图点亮的邻国是？", "Up the Nile to the south — the lit neighbour?"], map: ["EGY", "SDN"], accept: ["sudan", "苏丹"], explain: ["苏丹。", "Sudan."] },
    { prompt: ["最后的出口：连接地中海与红海、1869 年通航的运河。", "Final exit: the canal joining the Mediterranean and the Red Sea, opened in 1869."], accept: ["suez canal", "suez", "苏伊士运河", "苏伊士"], explain: ["苏伊士运河，1869 年通航。", "The Suez Canal, opened in 1869."] },
  ] },
  { id: "maple", title: ["枫叶信封", "The Maple-Leaf Envelope"], intro: ["一只盖着红色火漆的信封寄到了你手上……", "An envelope sealed with red wax arrives…"], steps: [
    { prompt: ["火漆上的旗帜：", "The flag on the seal:"], flag: "ca", accept: ["canada", "加拿大"], explain: ["加拿大。", "Canada."] },
    { prompt: ["寄件地址是首都（不是多伦多）：", "Return address: the capital (not Toronto):"], accept: ["ottawa", "渥太华"], explain: ["渥太华。", "Ottawa."] },
    { prompt: ["地图上点亮的唯一陆地邻国：", "The only land neighbour, lit on the map:"], map: ["CAN", "USA"], accept: ["united states", "usa", "us", "america", "美国"], explain: ["美国，两国陆地边界是世界最长的。", "The United States — the world's longest land border."] },
    { prompt: ["两国边境上著名的大瀑布：", "The famous falls on that border:"], accept: ["niagara falls", "niagara", "尼亚加拉瀑布", "尼亚加拉"], explain: ["尼亚加拉瀑布。", "Niagara Falls."] },
  ] },
  { id: "redcentre", title: ["红土中心", "The Red Centre"], intro: ["你在一片红色荒漠中醒来，GPS 只剩最后一格电……", "You wake in a red desert; the GPS has one bar of battery…"], steps: [
    { prompt: ["GPS 显示 25.34°S 131.04°E。哪个国家？", "The GPS reads 25.34°S 131.04°E. Which country?"], accept: ["australia", "澳大利亚", "澳洲"], explain: ["澳大利亚北领地。", "Australia's Northern Territory."] },
    { prompt: ["眼前那块巨大的红色砂岩独体山：", "The giant red sandstone monolith in front of you:"], accept: ["uluru", "ayers rock", "乌鲁鲁", "艾尔斯岩"], explain: ["乌鲁鲁（艾尔斯岩）。", "Uluru (Ayers Rock)."] },
    { prompt: ["求救信要寄往首都（不是悉尼）：", "Send the SOS to the capital (not Sydney):"], accept: ["canberra", "堪培拉"], explain: ["堪培拉。", "Canberra."] },
    { prompt: ["救援船从昆士兰外海的世界最大珊瑚礁系统出发：", "The rescue boat leaves from the world's largest coral reef system off Queensland:"], accept: ["great barrier reef", "大堡礁"], explain: ["大堡礁。", "The Great Barrier Reef."] },
  ] },
  { id: "andes", title: ["安第斯的回声", "Echoes of the Andes"], intro: ["一张探戈舞会的门票夹在旧地图里……", "A tango ticket is tucked inside an old map…"], steps: [
    { prompt: ["门票上的旗帜：", "The flag on the ticket:"], flag: "ar", accept: ["argentina", "阿根廷"], explain: ["阿根廷。", "Argentina."] },
    { prompt: ["舞会在首都举行：", "The dance is in the capital:"], accept: ["buenos aires", "布宜诺斯艾利斯"], explain: ["布宜诺斯艾利斯。", "Buenos Aires."] },
    { prompt: ["地图上圈出的是美洲最高峰：", "The map circles the highest peak in the Americas:"], accept: ["aconcagua", "阿空加瓜山", "阿空加瓜"], explain: ["阿空加瓜山（约 6,961 米）。", "Aconcagua (about 6,961 m)."] },
    { prompt: ["最后一行：南美大陆南端、以一位航海家命名的海峡。", "Last line: the strait at South America's mainland tip, named after a navigator."], accept: ["strait of magellan", "magellan", "麦哲伦海峡", "麦哲伦"], explain: ["麦哲伦海峡。", "The Strait of Magellan."] },
  ] },
  { id: "rising-sun", title: ["旭日之国的车票", "A Ticket in the Land of the Rising Sun"], intro: ["一张新干线车票上印着奇怪的线索……", "A bullet-train ticket carries strange clues…"], steps: [
    { prompt: ["车票上的旗帜：", "The flag on the ticket:"], flag: "jp", accept: ["japan", "日本"], explain: ["日本。", "Japan."] },
    { prompt: ["始发站在首都：", "It departs from the capital:"], accept: ["tokyo", "东京"], explain: ["东京。", "Tokyo."] },
    { prompt: ["窗外能看到日本最高的山：", "From the window you see Japan's highest mountain:"], accept: ["fuji", "mount fuji", "mt fuji", "富士山"], explain: ["富士山（3,776 米）。", "Mount Fuji (3,776 m)."] },
    { prompt: ["这条铁路所在的、日本最大的岛：", "The railway runs on Japan's largest island:"], accept: ["honshu", "本州", "本州岛"], explain: ["本州。", "Honshu."] },
  ] },
  { id: "steppe", title: ["草原上的蒙古包", "A Yurt on the Steppe"], intro: ["马头琴声中，你在一座蒙古包里找到一张羊皮纸……", "To the sound of a horsehead fiddle you find a parchment in a yurt…"], steps: [
    { prompt: ["羊皮纸上的旗帜：", "The flag on the parchment:"], flag: "mn", accept: ["mongolia", "蒙古", "蒙古国"], explain: ["蒙古国。", "Mongolia."] },
    { prompt: ["要去的首都：", "Head for the capital:"], accept: ["ulaanbaatar", "ulan bator", "乌兰巴托"], explain: ["乌兰巴托。", "Ulaanbaatar."] },
    { prompt: ["南部横亘着一片大沙漠：", "A great desert stretches across the south:"], accept: ["gobi", "gobi desert", "戈壁", "戈壁沙漠", "戈壁滩"], explain: ["戈壁沙漠。", "The Gobi Desert."] },
    { prompt: ["地图点亮的南方邻国：", "The southern neighbour lit on the map:"], map: ["MNG", "CHN"], accept: ["china", "中国"], explain: ["中国。蒙古国只有中国和俄罗斯两个邻国。", "China — Mongolia's only neighbours are China and Russia."] },
  ] },
  { id: "alps", title: ["阿尔卑斯钟表", "The Alpine Clock"], intro: ["一只停摆的怀表里藏着纸条……", "A stopped pocket watch hides a note…"], steps: [
    { prompt: ["表盖上的旗帜：", "The flag on the lid:"], flag: "ch", accept: ["switzerland", "瑞士"], explain: ["瑞士。", "Switzerland."] },
    { prompt: ["联邦政府所在的城市（不是苏黎世，也不是日内瓦）：", "The federal city (not Zurich, not Geneva):"], accept: ["bern", "berne", "伯尔尼"], explain: ["伯尔尼。", "Bern."] },
    { prompt: ["日内瓦湖与地图点亮的这个邻国共有：", "Lake Geneva is shared with this lit neighbour:"], map: ["CHE", "FRA"], accept: ["france", "法国"], explain: ["法国。", "France."] },
    { prompt: ["瑞士与意大利边境上那座金字塔形的名山：", "The pyramid-shaped peak on the Swiss–Italian border:"], accept: ["matterhorn", "马特洪峰", "马特宏峰", "cervino"], explain: ["马特洪峰。", "The Matterhorn."] },
  ] },
  { id: "spice", title: ["香料岛的地图", "The Spice-Island Map"], intro: ["一阵丁香的气味，一张潮湿的航海图……", "A scent of cloves and a damp sea chart…"], steps: [
    { prompt: ["航海图标着 6.16°S 39.19°E。属于哪个国家？", "The chart marks 6.16°S 39.19°E. Which country?"], accept: ["tanzania", "坦桑尼亚"], explain: ["坦桑尼亚。", "Tanzania."] },
    { prompt: ["这座以香料闻名的岛屿：", "The island famous for spices:"], accept: ["zanzibar", "桑给巴尔", "桑给巴尔岛", "unguja"], explain: ["桑给巴尔（温古贾岛）。", "Zanzibar (Unguja)."] },
    { prompt: ["回到大陆，远处是非洲最高峰：", "Back on the mainland: Africa's highest peak:"], accept: ["kilimanjaro", "mount kilimanjaro", "乞力马扎罗山", "乞力马扎罗"], explain: ["乞力马扎罗山。", "Mount Kilimanjaro."] },
    { prompt: ["这个国家的法定首都（不是达累斯萨拉姆）：", "The official capital (not Dar es Salaam):"], accept: ["dodoma", "多多马"], explain: ["多多马。", "Dodoma."] },
  ] },
  { id: "isthmus", title: ["地峡上的船闸", "Locks on the Isthmus"], intro: ["一艘货轮的航海日志停在了奇怪的一页……", "A freighter's log stops on a strange page…"], steps: [
    { prompt: ["日志上的旗帜：", "The flag in the log:"], flag: "pa", accept: ["panama", "巴拿马"], explain: ["巴拿马。", "Panama."] },
    { prompt: ["船停靠在同名首都：", "The ship docks in the capital of the same name:"], accept: ["panama city", "panama", "巴拿马城"], explain: ["巴拿马城。", "Panama City."] },
    { prompt: ["货轮要穿过连接两大洋的运河：", "The freighter must cross the canal linking two oceans:"], accept: ["panama canal", "巴拿马运河"], explain: ["巴拿马运河。", "The Panama Canal."] },
    { prompt: ["地图点亮的东南邻国：", "The south-eastern neighbour lit on the map:"], map: ["PAN", "COL"], accept: ["colombia", "哥伦比亚"], explain: ["哥伦比亚。", "Colombia."] },
  ] },
];
function Escape({ bank }: { bank: Bank }) {
  const { L, lang } = useLang(); useProfile(); const c = getClassic();
  const [cs, setCs] = useState<number | null>(null); const [step, setStep] = useState(0); const [t, setT] = useState(""); const [fb, setFb] = useState<null | boolean>(null); const [tries, setTries] = useState(0);
  if (cs === null) return <div className="screen"><TopBar code="ER" title={L("地理密室", "GEO ESCAPE ROOM")} /><div className="page"><h1>🗝️ {L("地理密室", "Geo Escape Room")}</h1>
    <p className="lead">{L(`共 ${ESCAPE.length} 个案件，每个案件有独立剧情和连续线索（国旗、地图、历史、坐标与自然地理），答案都可以查证。`, `${ESCAPE.length} cases, each with its own story and a chain of verifiable clues.`)}</p>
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
