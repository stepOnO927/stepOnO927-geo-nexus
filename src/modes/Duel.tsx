import React, { useEffect, useMemo, useRef, useState } from "react";
import { TopBar, useLang, Seg, Loading, clock } from "../ui/common";
import { NextButton } from "../ui/common";
import { MapView, type MapCtx } from "../ui/MapView";
import { useWorld, useLand } from "../ui/useData";
import { META, BY_ID, flagUrl, loadMeta, type Country, type WorldFeature } from "../core/data";
import { makeRng, shuffle, pick, type Rng } from "../core/rng";
import { countryIndex, parseAnswers } from "../core/parse";
import { speedScoreTenths, fmt1, precisionExplain } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { unlock } from "../core/achievements";
import { recordMatch } from "../core/store";
import { distractors } from "./quiz";
import { scoreStrike, StrikeLayer, type Strike } from "./Precision";
import type { LonLat, PreparedGeom } from "../core/geo";
import { navigate } from "../router";

type DMode = "flash" | "territory" | "precision" | "survival";
type Content = "mixed" | "flags" | "capitals";
const DMODES: Record<DMode, [string, string, string, string]> = {
  flash: ["闪电对决", "FLASH DUEL", "同一题目，答对且更快者得分更高。P1 用 Q W E R，P2 用 U I O P（或点击各自的按钮）。", "Same question for both; correct and faster scores more. P1: Q W E R, P2: U I O P (or tap your panel)."],
  territory: ["领土争夺", "TERRITORY WAR", "轮流回合（每回合 25 秒），输入国家占领领土；已被占领的不能再占。最终领土多者胜。", "Alternating 25-second turns: type countries to claim them; a claimed country can't be taken again. Most territory wins."],
  precision: ["定位对决", "PRECISION DUEL", "同一目标，双方依次在地图上落点（对方回避屏幕），提交前互不可见，最后统一揭晓。", "Same target; players place pins in turn (the other looks away). Pins stay hidden until both have committed, then revealed together."],
  survival: ["生存挑战", "SURVIVAL", "每人 3 条命。每轮双方各答一题，答错或超时（10 秒）失去一条命。最后存活者胜。", "3 lives each. Every round each player answers one question; a wrong answer or 10 s timeout costs a life. Last one standing wins."],
};

export default function Duel() {
  const { L } = useLang();
  const [mode, setMode] = useState<DMode>("flash");
  const [content, setContent] = useState<Content>("mixed");
  const [names, setNames] = useState<[string, string]>(["P1", "P2"]);
  const [run, setRun] = useState(0);
  if (!run) return (
    <div className="screen"><TopBar code="VS" title={L("同屏双人对决", "LOCAL DUEL")} />
      <div className="setup">
        <Seg label={L("对决模式", "DUEL MODE")} value={mode} onChange={setMode} options={(Object.keys(DMODES) as DMode[]).map(m => [m, L(DMODES[m][0], DMODES[m][1])] as [DMode, string])} />
        <p className="lead">{L(DMODES[mode][2], DMODES[mode][3])}</p>
        {(mode === "flash" || mode === "survival") && <Seg label={L("题型", "CONTENT")} value={content} onChange={setContent} options={[["mixed", L("综合竞技（国旗/首都/人口/面积）", "Mixed battle (flags/capitals/pop/area)")], ["flags", L("国旗", "Flags")], ["capitals", L("首都", "Capitals")]]} />}
        <div className="names">
          <label className="p1">P1 <input value={names[0]} maxLength={12} onChange={e => setNames([e.target.value, names[1]])} /></label>
          <label className="p2">P2 <input value={names[1]} maxLength={12} onChange={e => setNames([names[0], e.target.value])} /></label>
        </div>
        <button className="btn primary big" onClick={() => setRun(1)}>{L("开战", "FIGHT")} ▸</button>
        <p className="fine">{L("在线私人房间（房间代码邀请）尚未上线：它需要服务端判分、断线重连与防作弊，在真正完成前不会提供入口。", "Online private rooms (invite by room code) are not live yet: they need server-side scoring, reconnection and anti-cheat, and won't appear until they genuinely work.")}</p>
      </div>
    </div>
  );
  const props = { names, onRematch: () => setRun(r => r + 1), onSetup: () => setRun(0) };
  return mode === "flash" ? <Flash key={run} content={content} {...props} />
    : mode === "territory" ? <Territory key={run} {...props} />
    : mode === "precision" ? <PrecisionDuel key={run} {...props} />
    : <Survival key={run} content={content} {...props} />;
}

interface DuelProps { names: [string, string]; onRematch: () => void; onSetup: () => void }
interface Outcome { scores: [string, string]; winner: 0 | 1 | -1; mistakes: [number, number]; trailed: [boolean, boolean]; label: string; stats?: [string, string, string][] }

function DuelResult({ o, names, onRematch, onSetup }: { o: Outcome } & DuelProps) {
  const { L } = useLang();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return; done.current = true;
    if (o.winner >= 0) {
      sfx.victory(); fx.victory();
      if (o.mistakes[o.winner] === 0) unlock("UNTOUCHABLE");
      if (o.trailed[o.winner]) unlock("COMEBACK");
    }
    recordMatch({ mode: "duel", label: `${L("双人", "Duel")} · ${o.label}`, norm: 0.5, score: `${names[0]} ${o.scores[0]} : ${o.scores[1]} ${names[1]}`, grade: o.winner < 0 ? "=" : `P${o.winner + 1}`, xp: 40, bestKey: "duel:none", bestVal: 0 });
  }, []);
  return (
    <div className="results duel-res">
      <div className={`duel-winner ${o.winner === 0 ? "p1" : o.winner === 1 ? "p2" : ""}`}>{o.winner < 0 ? L("平局", "DRAW") : `${names[o.winner]} ${L("获胜", "WINS")}`}</div>
      <div className="duel-score"><span className="p1">{names[0]}<b>{o.scores[0]}</b></span><span className="colon">:</span><span className="p2"><b>{o.scores[1]}</b>{names[1]}</span></div>
      {o.stats && <table className="strike-table"><tbody>{o.stats.map(([l, a, b]) => <tr key={l}><td className="p1">{a}</td><td>{l}</td><td className="p2">{b}</td></tr>)}</tbody></table>}
      <div className="res-actions">
        <NextButton className="btn primary" delay={700} onClick={onRematch}>{L("再战", "REMATCH")}</NextButton>
        <button className="btn" onClick={onSetup}>{L("更换模式", "CHANGE MODE")}</button>
        <button className="btn ghost" onClick={() => navigate("/")}>{L("返回基地", "BASE")}</button>
      </div>
    </div>
  );
}

// ---------- question factory shared by Flash Duel and Survival ----------
interface DQ { kind: string; prompt: React.ReactNode; options: { id: string; label: string }[]; correct: string; answerText: string }
function makeDQ(content: Content, rng: Rng, lang: "zh" | "en", L: (a: string, b: string) => string): DQ {
  const cs = META!.countries.filter(c => c.tier <= 3);
  const nm = (c: Country) => (lang === "zh" ? c.zh : c.en);
  const capOf = (c: Country) => (lang === "zh" ? c.capitals[0].zh : c.capitals[0].en);
  const kinds = content === "flags" ? ["flag"] : content === "capitals" ? ["c2cap", "cap2c"] : ["flag", "c2cap", "cap2c", "pop", "area"];
  const kind = pick(kinds, rng);
  const c = pick(cs, rng);
  const four = () => shuffle([c.id, ...distractors(c.id, 3, rng)], rng).map(id => BY_ID[id]);
  if (kind === "flag") return { kind, prompt: <img className="duel-flag" src={flagUrl(c.flag)} alt="" />, options: four().map(x => ({ id: x.id, label: nm(x) })), correct: c.id, answerText: nm(c) };
  if (kind === "c2cap") return { kind, prompt: <div className="duel-prompt">{nm(c)} · {L("首都？", "capital?")}</div>, options: four().map(x => ({ id: x.id, label: capOf(x) })), correct: c.id, answerText: capOf(c) };
  if (kind === "cap2c") return { kind, prompt: <div className="duel-prompt">{capOf(c)} · {L("是哪国首都？", "is the capital of?")}</div>, options: four().map(x => ({ id: x.id, label: nm(x) })), correct: c.id, answerText: nm(c) };
  const set = shuffle(cs, rng).slice(0, 4);
  const key = kind === "pop" ? (x: Country) => x.pop : (x: Country) => x.area;
  const best = set.reduce((a, b) => (key(b) > key(a) ? b : a));
  return { kind, prompt: <div className="duel-prompt">{kind === "pop" ? L("哪国人口最多？", "Most populous?") : L("哪国面积最大？", "Largest area?")}</div>, options: set.map(x => ({ id: x.id, label: nm(x) })), correct: best.id, answerText: nm(best) };
}

function Flash({ content, ...dp }: { content: Content } & DuelProps) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const ROUNDS = 10;
  const [r, setR] = useState(0);
  const [q, setQ] = useState(() => makeDQ(content, rng, lang, L));
  const [ans, setAns] = useState<[null | { id: string; ms: number }, null | { id: string; ms: number }]>([null, null]);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [mistakes, setMistakes] = useState<[number, number]>([0, 0]);
  const [trailed, setTrailed] = useState<[boolean, boolean]>([false, false]);
  const [reveal, setReveal] = useState(false);
  const [left, setLeft] = useState(10000);
  const t0 = useRef(performance.now());
  const ansRef = useRef(ans); ansRef.current = ans;

  const answer = (p: 0 | 1, id: string) => {
    if (reveal || ansRef.current[p]) return;
    const next = [...ansRef.current] as typeof ans; next[p] = { id, ms: performance.now() - t0.current };
    setAns(next); sfx.click();
  };
  useEffect(() => {
    const keys: Record<string, [0 | 1, number]> = { q: [0, 0], w: [0, 1], e: [0, 2], r: [0, 3], u: [1, 0], i: [1, 1], o: [1, 2], p: [1, 3] };
    const h = (e: KeyboardEvent) => { const k = keys[e.key.toLowerCase()]; if (k && q.options[k[1]]) answer(k[0], q.options[k[1]].id); };
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  }, [q, reveal]);
  useEffect(() => {
    if (reveal) return;
    const id = setInterval(() => { const l = 10000 - (performance.now() - t0.current); setLeft(Math.max(0, l)); if (l <= 0) settle(); }, 100);
    return () => clearInterval(id);
  }, [r, reveal]);
  useEffect(() => { if (ans[0] && ans[1] && !reveal) settle(); }, [ans]);

  function settle() {
    if (reveal) return;
    setReveal(true);
    const a = ansRef.current;
    const pts = a.map(x => (x ? speedScoreTenths(x.id === q.correct, x.ms) : 0)) as [number, number];
    const ns: [number, number] = [scores[0] + pts[0], scores[1] + pts[1]];
    setScores(ns);
    setMistakes([mistakes[0] + (a[0]?.id !== q.correct ? 1 : 0), mistakes[1] + (a[1]?.id !== q.correct ? 1 : 0)]);
    setTrailed([trailed[0] || ns[0] < ns[1], trailed[1] || ns[1] < ns[0]]);
    pts[0] || pts[1] ? sfx.correct() : sfx.wrong();
    setTimeout(() => { setReveal(false); setAns([null, null]); setQ(makeDQ(content, rng, lang, L)); t0.current = performance.now(); setLeft(10000); setR(x => x + 1); }, 1600);
  }
  if (r >= ROUNDS) {
    const w = scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 0 : 1;
    return <div className="screen"><TopBar code="VS" title="FLASH DUEL" /><DuelResult o={{ scores: [fmt1(scores[0]), fmt1(scores[1])], winner: w as any, mistakes, trailed, label: L("闪电对决", "Flash Duel"), stats: [[L("失误", "Mistakes"), String(mistakes[0]), String(mistakes[1])]] }} {...dp} /></div>;
  }
  const panel = (p: 0 | 1) => (
    <div className={`duel-panel p${p + 1}`}>
      <div className="dp-head">{dp.names[p]} <b>{fmt1(scores[p])}</b>{ans[p] && !reveal && <em>✔ {L("已锁定", "locked")}</em>}</div>
      <div className="dp-opts">{q.options.map((o, k) => {
        const st = reveal ? (o.id === q.correct ? "ok" : ans[p]?.id === o.id ? "bad" : "") : ans[p]?.id === o.id ? "sel" : "";
        return <button key={o.id} className={`choice ${st}`} disabled={!!ans[p] || reveal} onClick={() => answer(p, o.id)}><kbd>{(p ? "UIOP" : "QWER")[k]}</kbd>{o.label}</button>;
      })}</div>
    </div>
  );
  return (
    <div className="screen game duel">
      <TopBar code="VS" title={`FLASH DUEL · ${r + 1}/${ROUNDS}`} />
      <div className="duel-center"><div className="clue-timer"><i style={{ width: `${left / 100}%` }} /></div>{q.prompt}{reveal && <div className="duel-answer">{q.answerText}</div>}</div>
      <div className="duel-panels">{panel(0)}{panel(1)}</div>
    </div>
  );
}

function Survival({ content, ...dp }: { content: Content } & DuelProps) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const [lives, setLives] = useState<[number, number]>([3, 3]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [round, setRound] = useState(1);
  const [q, setQ] = useState(() => makeDQ(content, rng, lang, L));
  const [picked, setPicked] = useState<string | null>(null);
  const [left, setLeft] = useState(10000);
  const [mistakes, setMistakes] = useState<[number, number]>([0, 0]);
  const [trailed, setTrailed] = useState<[boolean, boolean]>([false, false]);
  const [result, setResult] = useState<Outcome | null>(null);
  const [ready, setReady] = useState(false);
  const t0 = useRef(performance.now());

  useEffect(() => {
    if (!ready || picked) return;
    t0.current = performance.now();
    const id = setInterval(() => { const l = 10000 - (performance.now() - t0.current); setLeft(Math.max(0, l)); if (l <= 0) choose("__timeout"); }, 100);
    return () => clearInterval(id);
  }, [ready, turn, round, picked]);

  function choose(id: string) {
    if (picked) return;
    setPicked(id);
    const ok = id === q.correct;
    const nl = [...lives] as [number, number];
    if (!ok) { nl[turn]--; setMistakes(m => { const x = [...m] as [number, number]; x[turn]++; return x; }); sfx.wrong(); } else sfx.correct();
    setLives(nl);
    setTrailed([trailed[0] || nl[0] < nl[1], trailed[1] || nl[1] < nl[0]]);
    setTimeout(() => {
      setPicked(null); setReady(false); setLeft(10000); setQ(makeDQ(content, rng, lang, L));
      if (turn === 1) {
        // end of a full round: both players have had the same number of turns
        if (nl[0] <= 0 || nl[1] <= 0) {
          if (nl[0] <= 0 && nl[1] <= 0) { setLives([1, 1]); setTurn(0); setRound(x => x + 1); return; } // sudden death
          const w = nl[0] > 0 ? 0 : 1;
          setResult({ scores: [`${Math.max(0, nl[0])}♥`, `${Math.max(0, nl[1])}♥`], winner: w, mistakes, trailed: [trailed[0] || nl[0] < nl[1], trailed[1] || nl[1] < nl[0]], label: L("生存挑战", "Survival"), stats: [[L("回合", "Rounds"), String(round), String(round)]] });
          return;
        }
        setTurn(0); setRound(x => x + 1);
      } else setTurn(1);
    }, 1300);
  }
  if (result) return <div className="screen"><TopBar code="VS" title="SURVIVAL" /><DuelResult o={result} {...dp} /></div>;
  const hearts = (n: number) => "♥".repeat(Math.max(0, n)) + "♡".repeat(Math.max(0, 3 - n));
  return (
    <div className="screen game duel">
      <TopBar code="VS" title={`SURVIVAL · ${L("第", "ROUND ")}${round}${L("轮", "")}`} />
      <div className="surv-lives"><span className={`p1 ${turn === 0 ? "active" : ""}`}>{dp.names[0]} {hearts(lives[0])}</span><span className={`p2 ${turn === 1 ? "active" : ""}`}>{hearts(lives[1])} {dp.names[1]}</span></div>
      {!ready ? <div className="handoff"><div className={`p${turn + 1}`}>{dp.names[turn]}</div><NextButton className="btn primary big" delay={700} onClick={() => setReady(true)}>{L("准备好了", "I'M READY")}</NextButton></div> : (
        <div className="quiz-stage">
          <div className="clue-timer"><i style={{ width: `${left / 100}%` }} /></div>
          <div className="duel-center">{q.prompt}</div>
          <div className="choices">{q.options.map((o, k) => <button key={o.id} className={`choice ${picked ? (o.id === q.correct ? "ok" : picked === o.id ? "bad" : "") : ""}`} disabled={!!picked} onClick={() => choose(o.id)}><kbd>{k + 1}</kbd>{o.label}</button>)}</div>
        </div>
      )}
    </div>
  );
}

function Territory(dp: DuelProps) {
  const data = useWorld();
  const { L, lang } = useLang();
  const TURN_MS = 25000, TURNS = 12;
  const idx = useMemo(() => (META ? countryIndex(META.countries) : null), []);
  const [owner, setOwner] = useState<Record<string, 0 | 1>>({});
  const [turn, setTurn] = useState(0);
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(TURN_MS);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState<[number, number]>([0, 0]);
  const [trailed, setTrailed] = useState<[boolean, boolean]>([false, false]);
  const t0 = useRef(0);
  const p = (turn % 2) as 0 | 1;
  const sphere = useMemo(() => ({ type: "Sphere" }), []);
  useEffect(() => {
    if (!running) return;
    t0.current = performance.now();
    const id = setInterval(() => { const l = TURN_MS - (performance.now() - t0.current); setLeft(Math.max(0, l)); if (l <= 0) endTurn(); }, 100);
    return () => clearInterval(id);
  }, [running, turn]);
  const counts: [number, number] = [Object.values(owner).filter(v => v === 0).length, Object.values(owner).filter(v => v === 1).length];
  function endTurn() {
    setRunning(false); setInput(""); setMsg(null); setLeft(TURN_MS);
    setTrailed(t => [t[0] || counts[0] < counts[1], t[1] || counts[1] < counts[0]]);
    setTurn(x => x + 1);
  }
  function submit() {
    if (!running || !idx || !input.trim()) return;
    const { ids, unknown } = parseAnswers(input, idx);
    const next = { ...owner }; const taken: string[] = []; let gained = 0;
    for (const id of ids) { if (next[id] !== undefined) { taken.push(id); continue; } next[id] = p; gained++; }
    if (gained) { setOwner(next); sfx.correct(gained); }
    if (unknown.length) { setMistakes(m => { const x = [...m] as [number, number]; x[p] += unknown.length; return x; }); sfx.wrong(); }
    setMsg([gained ? `+${gained}` : "", taken.length ? L("已被占领：", "Already claimed: ") + taken.map(id => (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en)).join(", ") : "", unknown.length ? L("无法识别：", "Not recognised: ") + unknown.join(", ") : ""].filter(Boolean).join("  ·  "));
    setInput("");
    if (Object.keys(next).length >= 195) { setRunning(false); setTurn(TURNS); }
  }
  if (!data) return <Loading />;
  if (turn >= TURNS) {
    const w = counts[0] === counts[1] ? -1 : counts[0] > counts[1] ? 0 : 1;
    return <div className="screen"><TopBar code="VS" title="TERRITORY WAR" /><DuelResult o={{ scores: [String(counts[0]), String(counts[1])], winner: w as any, mistakes, trailed, label: L("领土争夺", "Territory War"), stats: [[L("无效输入", "Invalid entries"), String(mistakes[0]), String(mistakes[1])]] }} {...dp} /></div>;
  }
  return (
    <div className="screen game">
      <TopBar code="VS" title={`TERRITORY WAR · ${L("回合", "TURN")} ${turn + 1}/${TURNS}`} />
      <div className="hud">
        <div className="hud-item p1"><b>{counts[0]}</b><small>{dp.names[0]}</small></div>
        <div className={`hud-item ${left < 5000 ? "warn" : ""}`}><b>{running ? (left / 1000).toFixed(1) : "—"}</b><small>{dp.names[p]}</small></div>
        <div className="hud-item p2"><b>{counts[1]}</b><small>{dp.names[1]}</small></div>
        <div className="hud-item"><b>{195 - counts[0] - counts[1]}</b><small>{L("未占领", "FREE")}</small></div>
      </div>
      <div className="map-area">
        <MapView fitTo={sphere}>{ctx => <TerrLayer ctx={ctx} world={data.world} owner={owner} />}</MapView>
        {!running && <div className="handoff overlay"><div className={`p${p + 1}`}>{dp.names[p]}</div><span>{L("轮到你了，25 秒", "Your turn — 25 seconds")}</span><NextButton className="btn primary big" delay={700} onClick={() => setRunning(true)}>{L("开始回合", "START TURN")}</NextButton></div>}
      </div>
      <div className="answer-bar">
        <div className={`answer-box p${p + 1}-box`}>
          <input value={input} disabled={!running} ref={el => { if (el && running) el.focus(); }} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} placeholder={L("输入国家名称占领领土（可一次多个）", "Type countries to claim (several at once)")} aria-label={L("国家", "Countries")} />
          <button className="btn primary" disabled={!running} onClick={submit}>{L("占领", "CLAIM")}</button>
          <button className="btn ghost" disabled={!running} onClick={endTurn}>{L("结束回合", "END TURN")}</button>
        </div>
        <div className="answer-msg">{msg}</div>
      </div>
    </div>
  );
}
function TerrLayer({ ctx, world, owner }: { ctx: MapCtx; world: WorldFeature[]; owner: Record<string, 0 | 1> }) {
  const paths = useMemo(() => world.map(f => ({ f, d: ctx.path(f.g) as string })), [ctx.key, world]);
  return <g>{paths.map(({ f, d }) => <path key={f.id + f.en} d={d} className={`cty ${f.cat !== "t" ? "ctx-" + f.cat : owner[f.id] === 0 ? "own1" : owner[f.id] === 1 ? "own2" : "dark"}`} />)}
    {paths.filter(({ f }) => f.cat === "t" && BY_ID[f.id]?.tiny && owner[f.id] !== undefined).map(({ f }) => { const q = ctx.proj(BY_ID[f.id].label); return q ? <circle key={f.id} cx={q[0]} cy={q[1]} r={3 / ctx.k} className={`tiny own${owner[f.id] + 1}`} /> : null; })}</g>;
}

function PrecisionDuel(dp: DuelProps) {
  const data = useLand();
  const { L, lang } = useLang();
  const ROUNDS = 5;
  const targets = useMemo(() => shuffle(META!.countries.filter(c => c.tier <= 3).map(c => c.id), makeRng()).slice(0, ROUNDS), []);
  const [r, setR] = useState(0);
  const [phase, setPhase] = useState<"p1" | "hand" | "p2" | "scan" | "reveal">("p1");
  const [marks, setMarks] = useState<[LonLat | null, LonLat | null]>([null, null]);
  const [res, setRes] = useState<[Strike & { geom: PreparedGeom }, Strike & { geom: PreparedGeom }][]>([]);
  const sphere = useMemo(() => ({ type: "Sphere" }), []);
  const t = BY_ID[targets[r]];
  async function commit() {
    if (phase === "p1" && marks[0]) setPhase("hand");
    else if (phase === "p2" && marks[1]) {
      setPhase("scan"); sfx.reveal();
      const [a, b] = await Promise.all([scoreStrike(t.id, marks[0]!), scoreStrike(t.id, marks[1]!), new Promise(ok => setTimeout(ok, 900))]) as any;
      setRes(x => [...x, [a, b]]); setPhase("reveal"); if (a.inside || b.inside) sfx.hit();
    }
  }
  const tot = (p: 0 | 1) => res.reduce((s, x) => s + x[p].scoreTenths, 0);
  const lastR = phase === "reveal" ? res[res.length - 1] : null;
  const focus = useMemo(() => (lastR ? { type: "GeometryCollection", geometries: [lastR[0].geom.geom, { type: "MultiPoint", coordinates: [lastR[0].click, lastR[1].click] }] } : null), [lastR]);
  if (!data) return <Loading />;
  if (r >= ROUNDS) {
    const s = [tot(0), tot(1)];
    let lead: [boolean, boolean] = [false, false], acc = [0, 0];
    res.forEach(x => { acc[0] += x[0].scoreTenths; acc[1] += x[1].scoreTenths; lead = [lead[0] || acc[0] < acc[1], lead[1] || acc[1] < acc[0]]; });
    const w = s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1;
    return <div className="screen"><TopBar code="VS" title="PRECISION DUEL" /><DuelResult o={{ scores: [fmt1(s[0]), fmt1(s[1])], winner: w as any, mistakes: [res.filter(x => !x[0].inside).length, res.filter(x => !x[1].inside).length], trailed: lead, label: L("定位对决", "Precision Duel"), stats: res.map((x, k) => [lang === "zh" ? BY_ID[x[0].id].zh : BY_ID[x[0].id].en, `${fmt1(x[0].scoreTenths)} (${x[0].inside ? "✔" : fmt1(x[0].distTenths) + " km"})`, `${fmt1(x[1].scoreTenths)} (${x[1].inside ? "✔" : fmt1(x[1].distTenths) + " km"})`] as [string, string, string]) }} {...dp} /></div>;
  }
  const last = phase === "reveal" ? res[res.length - 1] : null;
  const active = phase === "p1" ? 0 : phase === "p2" ? 1 : null;
  return (
    <div className="screen game">
      <TopBar code="VS" title={`PRECISION DUEL · ${r + 1}/${ROUNDS}`} />
      <div className="hud">
        <div className="hud-item p1"><b>{fmt1(tot(0))}</b><small>{dp.names[0]}</small></div>
        <div className="hud-item target-name"><b>{lang === "zh" ? t.zh : t.en}</b><small>{active !== null ? `${dp.names[active]} ${L("落点中", "aiming")}` : L("目标", "TARGET")}</small></div>
        <div className="hud-item p2"><b>{fmt1(tot(1))}</b><small>{dp.names[1]}</small></div>
      </div>
      <div className="map-area">
        <MapView fitTo={sphere} maxZoom={120} focus={focus} resetKey={`${r}-${phase === "p2"}`} crosshair onPick={ll => { if (active !== null) { const m = [...marks] as typeof marks; m[active] = ll; setMarks(m); } }}>
          {ctx => <StrikeLayer ctx={ctx} land={data.land} mark={active !== null ? marks[active] : null} last={last ? last[0] : null} scanning={phase === "scan"}
            marks={last ? [{ ll: last[0].click, cls: "p1pin" }, { ll: last[1].click, cls: "p2pin" }] : []} />}
        </MapView>
        {phase === "hand" && <div className="handoff overlay"><div className="p2">{dp.names[1]}</div><span>{L(`${dp.names[0]} 已锁定落点（已隐藏）。请交给对手。`, `${dp.names[0]}'s pin is locked and hidden. Hand over.`)}</span><NextButton className="btn primary big" delay={700} onClick={() => setPhase("p2")}>{L("我准备好了", "I'M READY")}</NextButton></div>}
        {last && <div className="strike-result duel-reveal">
          <div className="p1">{dp.names[0]}: <b>{fmt1(last[0].scoreTenths)}</b> <small>{last[0].inside ? L("领土内", "inside") : fmt1(last[0].distTenths) + " km"}</small></div>
          <div className="p2">{dp.names[1]}: <b>{fmt1(last[1].scoreTenths)}</b> <small>{last[1].inside ? L("领土内", "inside") : fmt1(last[1].distTenths) + " km"}</small></div>
          <NextButton onClick={() => { setMarks([null, null]); setPhase("p1"); setR(x => x + 1); }}>{L("下一目标", "NEXT")} ▸</NextButton>
        </div>}
      </div>
      {(phase === "p1" || phase === "p2") && <div className="answer-bar center"><button className={`btn primary big ${phase}`} disabled={!marks[active!]} onClick={commit}>{L(`${dp.names[active!]} 锁定落点`, `${dp.names[active!]}: LOCK PIN`)}</button></div>}
    </div>
  );
}
