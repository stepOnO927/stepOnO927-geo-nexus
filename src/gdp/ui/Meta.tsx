// Long-term system UI: tech tree, exploration map, museum, world events, news,
// hidden entities, economic eras, friend duel codes, tutorial bubble, and the
// visual city / trade-map views used by the Cities panel.
import React, { useEffect, useRef, useState } from "react";
import * as E from "../engine";
import * as M from "../meta";
import * as Q from "../squad";
import { BRANCHES, TECH, PLACES, ARTIFACTS, EVENTS, HIDDEN, TUTORIAL, ERA, type Place } from "../metadata";
import { W, type War } from "../war";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { useGame, fmtNum, hname } from "./GdpApp";
import { Hero, WarScene } from "./War";
import { SceneView } from "./Scene";

const T = (x: [string, string], lang: string) => x[lang === "zh" ? 0 : 1];
type Sub = "tech" | "explore" | "museum" | "events" | "news" | "hidden" | "era" | "friends";

export function DevPanel() {
  const { L } = useLang(); const [sub, setSub] = useState<Sub>("tech");
  const tabs: [Sub, string][] = [["tech", L("科技树", "Tech tree")], ["explore", L("世界探索", "Exploration")], ["museum", L("文明博物馆", "Museum")], ["events", L("世界事件", "World events")], ["news", L("新闻台", "News")], ["hidden", L("隐藏角色", "Hidden")], ["era", L("经济纪元", "Eras")], ["friends", L("好友切磋", "Friends")]];
  return <div className="panel dev"><div className="row subtabs">{tabs.map(([k, n]) => <button key={k} className={`gbtn small ${sub === k ? "on" : ""}`} onClick={() => setSub(k)}>{n}</button>)}</div>
    {sub === "tech" && <TechTree />}{sub === "explore" && <Explore />}{sub === "museum" && <Museum />}{sub === "events" && <Events />}{sub === "news" && <News />}{sub === "hidden" && <Hidden />}{sub === "era" && <Era />}{sub === "friends" && <Friends />}</div>;
}

function TechTree() {
  const { s, bump } = useGame(); const { L, lang } = useLang();
  const why: Record<string, [string, string]> = { done: ["已研究", "Researched"], prereq: ["需要前一层", "Needs previous tier"], exclusive: ["已选另一分支", "Other branch chosen"], money: ["资金不足", "Not enough treasury"] };
  return <div><p className="dim small">{L("科技不是只加百分比：许多节点解锁新功能。第三层二选一，形成不同发展路线。", "Not just percentages: many nodes unlock features. Tier 3 is a choice of two.")}</p>
    <div className="tech">{Object.entries(BRANCHES).map(([b, name]) => <div key={b} className="branch"><h4>{T(name, lang)}</h4>
      {TECH.filter(t => t.branch === b).map(t => { const r = M.canResearch(s, t.id); return <div key={t.id} className={`tnode ${s.tech.includes(t.id) ? "done" : r === "exclusive" ? "blocked" : ""}`}>
        <b>{t.tier}. {T(t.name, lang)}</b><small>{T(t.desc, lang)}</small>
        {s.tech.includes(t.id) ? <em>✓</em> : <button className="gbtn small" disabled={!!r} title={r ? T(why[r] || [r, r], lang) : ""} onClick={() => { if (M.research(s, t.id)) { sfx.correct(); bump(); } }}>💰{fmtNum(M.techCost(s, t.id))}</button>}</div>; })}</div>)}</div></div>;
}

const proj = (ll: [number, number]): [number, number] => [((ll[0] + 180) / 360) * 1000, ((90 - ll[1]) / 180) * 500];
function Explore() {
  const { s, bump } = useGame(); const { L, lang } = useLang();
  const [place, setPlace] = useState<string | null>(null); const [hero, setHero] = useState<string>("");
  const [got, setGot] = useState<M.ExpReward[]>([]); const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => { const r = M.collectExpeditions(s, E.rngOf(s)); if (r.length) { setGot(g => [...r, ...g].slice(0, 6)); sfx.victory(); bump(); } else tick(x => x + 1); }, 1000); return () => clearInterval(t); }, []);
  const busy = M.busyHeroes(s); const p = PLACES.find(x => x.id === place);
  const home = proj(s.cities[0]?.ll || [0, 0]); const now = Date.now();
  return <div className="explore">
    <svg viewBox="0 0 1000 500" className="worldmap"><rect width="1000" height="500" fill="#123a5c" />
      {Array.from({ length: 11 }, (_, i) => <path key={"g" + i} d={`M${i * 100} 0V500M0 ${i * 50}H1000`} stroke="#ffffff14" />)}
      {PLACES.filter(x => x.kind !== "space").map(x => { const [px, py] = proj(x.ll); const open = M.placeOpen(s, x); return <g key={x.id} className={`pin ${place === x.id ? "on" : ""} ${open ? "" : "locked"}`} onClick={() => setPlace(x.id)}><circle cx={px} cy={py} r={place === x.id ? 9 : 6} /><text x={px + 8} y={py - 6}>{T(x.name, lang)}</text></g>; })}
      {s.expeditions.map(e => { const pl = PLACES.find(x => x.id === e.place)!; const [tx, ty] = pl.kind === "space" ? [home[0], 20] : proj(pl.ll); const f = Math.min(1, (now - e.start) / (e.end - e.start));
        return <g key={e.hero}><path d={`M${home[0]} ${home[1]}Q${(home[0] + tx) / 2} ${Math.min(home[1], ty) - 60} ${tx} ${ty}`} stroke="#ffd23f" strokeDasharray="6 6" fill="none" className="route" />
          <circle cx={home[0] + (tx - home[0]) * f} cy={home[1] + (ty - home[1]) * f - Math.sin(f * Math.PI) * 50} r="7" fill="#ff6b9a" stroke="#fff" strokeWidth="2" className="traveller" /></g>; })}
      <circle cx={home[0]} cy={home[1]} r="8" fill="#5dff9a" stroke="#fff" />
    </svg>
    <div className="row">{PLACES.filter(x => x.kind === "space").map(x => <button key={x.id} className={`gbtn small ${place === x.id ? "on" : ""}`} disabled={!M.placeOpen(s, x)} onClick={() => setPlace(x.id)}>🚀 {T(x.name, lang)}</button>)}</div>
    {p && <div className="place"><h4>{T(p.name, lang)} <small className="dim">{Math.round(M.expMinutes(s, p))} {L("分钟", "min")} · {p.loot.join(" / ")}</small></h4>
      {!M.placeOpen(s, p) ? <p className="dim">{L("需要科技：", "Needs tech: ")}{T(TECH.find(t => t.flag === p.need)!.name, lang)}</p> : s.expeditions.some(e => e.place === p.id) ? <p>{L("探索中…", "In progress…")}</p> :
        <div className="row"><select value={hero} onChange={e => setHero(e.target.value)}><option value="">{L("选择派遣角色", "Pick a character")}</option>{Object.keys(s.heroes).filter(h => !busy.has(h)).map(h => <option key={h} value={h}>{hname(h, lang)}</option>)}</select>
          <button className="gbtn primary" disabled={!hero} onClick={() => { if (M.sendExpedition(s, hero, p.id)) { sfx.click(); setHero(""); bump(); } else sfx.wrong(); }}>{L("出发", "Depart")}</button></div>}
      <p className="dim small">{L("派遣中的角色不会出战。探索不代表占领任何现实地区。", "Characters on expedition don't fight. Exploring never means claiming real territory.")}</p></div>}
    <h4>{L("进行中", "In progress")}</h4>{s.expeditions.length ? s.expeditions.map(e => <div key={e.hero} className="exp"><Hero id={e.hero} size={40} pose="walk" /><b>{hname(e.hero, lang)}</b> → {T(PLACES.find(x => x.id === e.place)!.name, lang)} · {Math.max(0, Math.ceil((e.end - now) / 60000))} {L("分钟", "min")}</div>) : <p className="dim">—</p>}
    {got.length > 0 && <><h4>{L("最近收获", "Recent finds")}</h4>{got.map((r, i) => <p key={i} className="tag">{hname(r.hero, lang)} @ {T(PLACES.find(x => x.id === r.place)!.name, lang)}：{r.items.map(it => it.startsWith("artifact:") ? "🏺" + T(ARTIFACTS.find(a => a.id === it.slice(9))!.name, lang) : it.startsWith("civ:") ? `🧩${hname(it.split(":")[1], lang)}+${it.split(":")[2]}` : it.startsWith("gear:") ? "🎁" + T(E.GEAR[it.slice(5)].name, lang) : it).join("、")}</p>)}</>}
  </div>;
}

function Museum() {
  const { s } = useGame(); const { L, lang } = useLang(); const [sel, setSel] = useState<string | null>(null);
  const series = [...new Set(ARTIFACTS.map(a => a.series))]; const a = ARTIFACTS.find(x => x.id === sel);
  return <div className="museum"><p className="dim small">{L("文物均为游戏内虚构收藏（描述的是有据可查的真实文物类型），不涉及任何真实文物交易。集齐一个文明的系列可获得该文明 40 碎片（足够觉醒）。", "Artifacts are fictional in-game collectibles describing documented real object types; no real artifacts are traded. Completing a civilisation's series grants 40 of its shards (enough to awaken).")}</p>
    <div className="halls">{series.map(se => { const items = ARTIFACTS.filter(x => x.series === se); const n = items.filter(x => s.artifacts.includes(x.id)).length; return <div key={se} className={`hall ${n === items.length ? "done" : ""}`}><h4>{hname(se, lang)} {n}/{items.length}</h4>
      <div className="cases">{items.map(x => <button key={x.id} className={`case ${s.artifacts.includes(x.id) ? "have" : ""}`} onClick={() => s.artifacts.includes(x.id) && setSel(x.id)}>{s.artifacts.includes(x.id) ? "🏺" : "？"}<small>{s.artifacts.includes(x.id) ? T(x.name, lang) : "???"}</small></button>)}</div></div>; })}</div>
    {a && <div className="exhibit"><h3>🏺 {T(a.name, lang)}</h3><p>{T(a.desc, lang)}</p><p className="dim small">{L("参考：", "Reference: ")}{a.ref}</p></div>}
    <p className="dim small">{L("文物来自世界探索中的遗址地点（需要“考古研究”科技）。", "Artifacts come from ruin expeditions (needs the Archaeology tech).")}</p></div>;
}

function Events() {
  const { L, lang } = useLang(); const cur = E.currentEvent(), nx = E.nextEvent(); const left = E.EVENTS_PERIOD - (Date.now() % E.EVENTS_PERIOD);
  const card = (e: typeof cur, tag: string) => <div className={`event ${e.good ? "good" : "bad"}`}><small>{tag}</small><h3>{T(e.name, lang)}</h3><p>{T(e.desc, lang)}</p><p className="dim">{L("应对：", "Counter: ")}{T(e.counter, lang)}</p></div>;
  return <div><div className="events">{card(cur, L("当前事件", "Now"))}{card(nx, L(`下一个（${Math.ceil(left / 60000)} 分钟后）`, `Next (in ${Math.ceil(left / 60000)} min)`))}</div>
    <p className="dim small">{L("事件每 30 分钟轮换一次，下一个事件始终提前公布；负面事件都有应对方法，不会摧毁长期积累。", "Events rotate every 30 minutes and the next is always shown in advance; negative events can be countered and never wipe long-term progress.")}</p>
    <h4>{L("全部事件", "All events")}</h4><div className="events small">{EVENTS.map(e => <div key={e.id} className={`event ${e.good ? "good" : "bad"}`}><b>{T(e.name, lang)}</b><small>{T(e.desc, lang)}</small></div>)}</div></div>;
}

const NEWS_T: Record<string, (a: any[], L: (z: string, e: string) => string, lang: "zh" | "en") => string> = {
  tech: (a, L, lang) => L(`《突破！研究院宣布完成“${T(TECH.find(t => t.id === a[0])!.name, "zh")}”》`, `"Breakthrough: institute completes ${T(TECH.find(t => t.id === a[0])!.name, "en")}"`),
  explore: (a, L, lang) => L(`《${hname(a[0], "zh")}结束${T(PLACES.find(p => p.id === a[1])!.name, "zh")}考察，带回一堆纪念品》`, `"${hname(a[0], "en")} returns from ${T(PLACES.find(p => p.id === a[1])!.name, "en")} with a bag of souvenirs"`),
  series: (a, L) => L(`《博物馆集齐${hname(a[0], "zh")}系列文物，馆长激动到把眼镜戴反》`, `"Museum completes the ${hname(a[0], "en")} collection; curator puts glasses on upside down"`),
  hidden: (a, L) => L(`《神秘角色“${hname(a[0], "zh")}”现身》`, `"Mysterious figure '${hname(a[0], "en")}' appears"`),
  era: (a, L) => L(`《第 ${a[0]} 个经济纪元开启：一切从小岛重新开始》`, `"Economic era ${a[0]} begins: back to the little island"`),
  boss: (a, L) => L(`《${hname(a[0], "zh")}小队击败${E.BOSS[a[1]]?.name[0] || a[1]} Boss，对方表示需要冷静一下》`, `"${hname(a[0], "en")}'s squad defeats the ${E.BOSS[a[1]]?.name[1] || a[1]} boss, who says it needs a moment"`),
  overtake: (a, L) => L(`《${hname(a[0], "zh")} GDP 超过 ${hname(a[1], "zh")}，后者开始疯狂翻看计算器》`, `"${hname(a[0], "en")} overtakes ${hname(a[1], "en")}, who frantically checks a calculator"`),
  pull: (a, L) => L(`《召唤中心出现 ${a[1]} 级“${hname(a[0], "zh")}”，围观群众挤爆广场》`, `"Summoning centre produces ${a[1]} '${hname(a[0], "en")}'; crowds pack the plaza"`),
  egg: (a, L) => L(`《有人在战场边发现了奇怪的东西》`, `"Someone spotted something odd at the edge of the battlefield"`),
};
function News() {
  const { s } = useGame(); const { L, lang } = useLang();
  return <div className="news"><p className="tag">{L("游戏内虚构新闻台 · 所有新闻都由你存档里真实发生的事件生成", "Fictional in-game news · every story comes from something that actually happened in your save")}</p>
    {s.news.length ? s.news.map((n, i) => <div key={i} className="story"><small className="dim">{new Date(n.t).toLocaleString()}</small><b>{(NEWS_T[n.key] || (() => n.key))(n.a, L, lang)}</b></div>) : <p className="dim">{L("还没有新闻。", "No news yet.")}</p>}</div>;
}

function Hidden() {
  const { s, bump } = useGame(); const { L, lang } = useLang();
  useEffect(() => { if (M.checkHidden(s).length) { sfx.victory(); bump(); } }, []);
  return <div><p className="dim small">{L("特殊实体与虚构角色单独分类，不代表任何现实主权国家；不进入普通召唤池，只能通过条件解锁。", "Special entities and fictional characters have their own category — not sovereign states — and never appear in normal pools.")}</p>
    <div className="hidden-grid">{HIDDEN.map(h => { const got = s.hidden.includes(h.id); return <div key={h.id} className={`hcard2 ${got ? "" : "locked"}`}>{got ? <Hero id={h.id} size={80} pose="dance" /> : <div className="silh">?</div>}<b>{got ? T(h.name, lang) : "???"}</b><small>{T(h.cond, lang)}</small>{got && <small className="tag">{L("已加入角色列表", "Added to your roster")}</small>}</div>; })}</div></div>;
}

function Era() {
  const { s, world, bump } = useGame(); const { L } = useLang(); const ok = M.canNewEra(s, world); const [confirm, setConfirm] = useState(false);
  return <div><h3>{L("经济纪元", "Economic eras")} {s.era || 0}/{ERA.maxEras}</h3>
    <p>{L(`进入游戏内排行榜前 ${ERA.needRank} 名后可以开启新纪元：关卡、城市、国库与排行榜进度重置；角色、装备、文明、文物、场景图鉴、称号与成就全部保留。每个纪元永久 GDP 增长 +${ERA.gdpPerEra * 100}%（最多 ${ERA.maxEras} 次，共 +${ERA.gdpPerEra * ERA.maxEras * 100}%）。`, `Reach the top ${ERA.needRank} of the in-game ranking to start a new era: stages, cities, treasury and ranking reset; heroes, gear, civilisations, artifacts, scene codex, titles and achievements are kept. Each era gives a permanent +${ERA.gdpPerEra * 100}% GDP growth (max ${ERA.maxEras}).`)}</p>
    {!confirm ? <button className="gbtn primary" disabled={!ok} onClick={() => setConfirm(true)}>{L("开启新纪元", "Start a new era")}</button>
      : <div className="row"><b>{L("确定吗？经济进度会重置。", "Sure? Economic progress resets.")}</b><button className="gbtn danger" onClick={() => { if (M.newEra(s, world)) { sfx.victory(); setConfirm(false); bump(); } }}>{L("确定", "Confirm")}</button><button className="gbtn" onClick={() => setConfirm(false)}>{L("取消", "Cancel")}</button></div>}
    {!ok && <p className="dim small">{L("尚未满足条件。", "Not available yet.")}</p>}</div>;
}

/** Friend duels use shareable team codes and a standardised fair save (Lv100, no gear) — fully offline, no fake players. */
function Friends() {
  const { s, world, setPaused } = useGame(); const { L, lang } = useLang();
  const [name, setName] = useState(""); const [code, setCode] = useState(""); const [their, setTheir] = useState<M.FriendTeam | null>(null); const [err, setErr] = useState("");
  const [duel, setDuel] = useState<{ war: War; t: M.FriendTeam } | null>(null); const [, tick] = useState(0); const [result, setResult] = useState<string | null>(null);
  const mine = M.exportTeam(s, name || hname(s.country, lang));
  const start = (t: M.FriendTeam) => {
    const me = M.importTeam(mine)!; const sa = M.standardSave(world, me), sb = M.standardSave(world, t); Q.setStats(world);
    const rng = E.rngOf(sa); const { war } = Q.makeWar(sa, rng, { scene: "colosseum", weather: "clear" });
    const foe = Q.teamIds(sb).filter(Boolean).map(id => ({ ...Q.heroSpec(sb, id!), side: "E" as const }));
    foe.forEach((sp, i) => war.add({ ...sp, flag: sp.flag, melee: false, range: 900 }, 820 - (i % 2) * 80, 80 + i * 70, i % 2, i));
    setDuel({ war, t }); setResult(null); setPaused(true);
  };
  useEffect(() => { if (!duel) return; const t = setInterval(() => { if (!duel.war.result && duel.war.t < 90) { duel.war.tick(W.dt); if (duel.war.result || duel.war.t >= 90) setResult(duel.war.result === "win" ? L("你赢了！", "You win!") : duel.war.result === "lose" ? L("对方赢了！", "They win!") : L("平局", "Draw")); } tick(x => x + 1); }, W.dt * 1000); return () => { clearInterval(t); setPaused(false); }; }, [duel]);
  if (duel) return <div><SceneView sceneId="colosseum" weather="clear" war={duel.war} quality={s.gfx.quality}><WarScene war={duel.war} /></SceneView><div className="row"><b>{L("公平模式切磋：", "Fair duel vs ")}{duel.t.name}</b>{result && <span className="tag">{result}</span>}<button className="gbtn" onClick={() => setDuel(null)}>{L("返回", "Back")}</button></div></div>;
  return <div className="friends"><p className="dim small">{L("好友切磋使用“队伍码”：把你的码发给朋友，朋友导入后即可在公平属性标准化模式（全员 Lv100、无装备）下与你的阵容对战。本游戏没有服务器，不会显示虚假的在线玩家；实时联机对战需要在线服务，目前未提供。", "Friend duels use team codes: send yours to a friend; they import it and fight your squad in a fair standardised mode (everyone Lv100, no gear). There is no server, so no fake online players are shown; real-time online play would need an online service and is not provided.")}</p>
    <h4>{L("我的队伍码", "My team code")}</h4><input value={name} placeholder={L("署名", "Your name")} onChange={e => setName(e.target.value)} /><textarea readOnly value={mine} rows={3} onFocus={e => e.currentTarget.select()} />
    <h4>{L("导入好友的队伍码", "Import a friend's code")}</h4><textarea value={code} rows={3} onChange={e => setCode(e.target.value)} />
    <button className="gbtn" onClick={() => { const t = M.importTeam(code.trim()); if (t) { setTheir(t); setErr(""); } else setErr(L("队伍码无效", "Invalid code")); }}>{L("读取", "Read")}</button>{err && <span className="tag">{err}</span>}
    {their && <div className="row"><b>{their.name}</b>{their.heroes.map(h => <span key={h.id} className="chip">{hname(h.id, lang)}</span>)}<button className="gbtn primary" onClick={() => start(their)}>⚔️ {L("公平切磋", "Fair duel")}</button></div>}</div>;
}

/** Tutorial: the starter character explains each step with a speech bubble. */
export function TutorialBubble() {
  const { s, bump } = useGame(); const { lang, L } = useLang();
  const [hide, setHide] = useState(false); const step = s.tutorial;
  useEffect(() => { const t = setInterval(() => { const before = s.tutorial; if (M.tutorialCheck(s) !== before) bump(); }, 1500); return () => clearInterval(t); }, []);
  if (hide || step >= TUTORIAL.length) return null; const st = TUTORIAL[step];
  return <div className="tutorial"><Hero id={s.country} size={70} pose={step % 2 ? "wave" : "taunt"} /><div className="bubble"><b>{lang === "zh" ? st.zh : st.en}</b><small>{L("任务：", "Task: ")}{T(st.hint, lang)} ({step + 1}/{TUTORIAL.length})</small>
    <div className="row"><button className="gbtn small" onClick={() => setHide(true)}>{L("稍后", "Later")}</button><button className="gbtn small" onClick={() => { s.tutorial = TUTORIAL.length; bump(); }}>{L("跳过教程", "Skip tutorial")}</button></div></div></div>;
}

// ---------------- visual city & trade map ----------------
const DIST_INFO: Record<string, [string, string, string]> = { res: ["🏘️", "住宅区：提高本城全部产出", "Residential: boosts all output here"], com: ["🛍️", "商业区：国库收入", "Commercial: treasury income"], ind: ["🏭", "工业区：攻击力", "Industrial: attack"], fin: ["🏦", "金融区：GDP 增长", "Financial: GDP growth"], tour: ["🏝️", "旅游区：掉落率", "Tourism: drop rate"], trans: ["🚇", "交通：贸易路线", "Transport: trade routes"], sci: ["🔬", "科研：冷却缩减", "Research: cooldowns"], pub: ["🏥", "公共设施：生命与防御", "Public: HP & defence"] };
export function CityView({ ci }: { ci: number }) {
  const { s } = useGame(); const { lang, L } = useLang(); const c = s.cities[ci]; const [pick, setPick] = useState<string | null>(null);
  const tier = E.cityTier(c); const night = tier >= 4;
  const blocks = E.DISTRICTS.flatMap(d => Array.from({ length: Math.min(6, Math.ceil(c.d[d] / 2)) }, (_, i) => ({ d, i, lvl: c.d[d] })));
  return <div className={`cityview t${tier} ${night ? "night" : ""}`}>
    <svg viewBox="0 0 800 260"><rect width="800" height="260" fill={night ? "#1a2040" : "#bfe8ff"} />
      <rect y="200" width="800" height="60" fill="#8a8a8a" /><path d="M0 230H800" stroke="#fff" strokeDasharray="20 16" strokeWidth="3" />
      {blocks.map((b, k) => { const x = 20 + k * (760 / Math.max(8, blocks.length)); const w = Math.max(18, 760 / Math.max(8, blocks.length) - 8); const h = 30 + b.lvl * (8 + tier * 4) + (b.i % 3) * 6;
        return <g key={k} className={`blk d-${b.d} ${pick === b.d ? "on" : ""}`} onClick={() => setPick(b.d)}><rect x={x} y={200 - h} width={w} height={h} rx="2" />
          {Array.from({ length: Math.floor(h / 16) }, (_, j) => <rect key={j} className="w" x={x + 4} y={204 - h + j * 16} width={w - 8} height="5" />)}<text x={x + w / 2} y={196 - h} textAnchor="middle" fontSize="12">{DIST_INFO[b.d][0]}</text></g>; })}
      {Array.from({ length: Math.min(8, 2 + tier * 2) }, (_, i) => <g key={i} className="citizen" style={{ animationDelay: `${i * 1.3}s` }}><circle cx="0" cy="214" r="5" fill={["#f6c", "#6cf", "#fc6", "#9f6"][i % 4]} /><path d="M0 219v8" stroke="#222" strokeWidth="2" /></g>)}
      {tier >= 3 && <rect className="tram" x="0" y="232" width="70" height="14" rx="6" fill="#f4f4f4" stroke="#222" />}
    </svg>
    {pick ? <p className="tag">{DIST_INFO[pick][0]} {lang === "zh" ? DIST_INFO[pick][1] : DIST_INFO[pick][2]} · Lv{c.d[pick as E.District]}</p> : <p className="dim small">{L("点击建筑查看用途与收益。城市等级越高，天际线、灯光、交通和行人越多。", "Tap a building for its purpose. Higher tiers add skyline, lights, transit and pedestrians.")}</p>}
  </div>;
}
export function TradeMap() {
  const { s } = useGame(); const { lang } = useLang();
  if (s.cities.length < 2) return null;
  const lons = s.cities.map(c => c.ll[0]), lats = s.cities.map(c => c.ll[1]);
  const [x0, x1, y0, y1] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const P = (ll: [number, number]): [number, number] => [40 + ((ll[0] - x0) / Math.max(0.01, x1 - x0)) * 520, 200 - ((ll[1] - y0) / Math.max(0.01, y1 - y0)) * 160];
  return <svg viewBox="0 0 600 240" className="trademap"><rect width="600" height="240" rx="12" fill="#0e2a44" />
    {s.routes.map(([a, b], i) => { const [ax, ay] = P(s.cities[a].ll), [bx, by] = P(s.cities[b].ll); const dist = Math.hypot(s.cities[a].ll[0] - s.cities[b].ll[0], s.cities[a].ll[1] - s.cities[b].ll[1]); const mode = dist > 8 ? "air" : dist > 3 ? "sea" : dist > 1 ? "rail" : "road";
      return <g key={i}><path id={`rt${i}`} d={`M${ax} ${ay}Q${(ax + bx) / 2} ${Math.min(ay, by) - 30} ${bx} ${by}`} stroke={mode === "air" ? "#9ad7ff" : mode === "sea" ? "#3aa0c8" : mode === "rail" ? "#ffd23f" : "#ccc"} strokeWidth="3" strokeDasharray={mode === "air" ? "4 6" : "none"} fill="none" />
        <text fontSize="16"><textPath href={`#rt${i}`} startOffset="0%">{mode === "air" ? "✈️" : mode === "sea" ? "🚢" : mode === "rail" ? "🚄" : "🚚"}<animate attributeName="startOffset" from="0%" to="100%" dur={`${4 + i}s`} repeatCount="indefinite" /></textPath></text></g>; })}
    {s.cities.map((c, i) => { const [x, y] = P(c.ll); return <g key={i}><circle cx={x} cy={y} r="7" fill="#5dff9a" stroke="#fff" strokeWidth="2" /><text x={x + 9} y={y + 4} fontSize="12" fill="#fff">{lang === "zh" ? c.zh : c.en}</text></g>; })}
  </svg>;
}
