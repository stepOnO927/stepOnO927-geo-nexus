import React, { useMemo, useRef, useState, useEffect } from "react";
import { MapView, type MapCtx } from "../ui/MapView";
import { TopBar, useLang, Results, Seg, Loading, useTimer, clock, type ResultData, NextButton } from "../ui/common";
import { useWorld } from "../ui/useData";
import { META, BY_ID, type WorldFeature } from "../core/data";
import { makeRng, shuffle, pick, type Rng } from "../core/rng";
import { countryIndex, parseAnswers } from "../core/parse";
import { chainScore } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { bump } from "../core/store";
import { checkCounters } from "../core/achievements";

type Kind = "std" | "forbid" | "via" | "limit";
export interface Puzzle { kind: Kind; start: string; end: string; forbid?: string; via?: string; limit?: number; shortest: number; solution: string[] }

const graph = () => Object.fromEntries(META!.countries.map(c => [c.id, c.borders]));

/** BFS shortest path avoiding `banned`. Returns node list or null. */
export function bfs(g: Record<string, string[]>, s: string, e: string, banned = new Set<string>()): string[] | null {
  if (banned.has(s) || banned.has(e)) return null;
  const prev = new Map<string, string | null>([[s, null]]);
  const q = [s];
  while (q.length) {
    const u = q.shift()!;
    if (u === e) break;
    for (const v of g[u] || []) if (!prev.has(v) && !banned.has(v)) { prev.set(v, u); q.push(v); }
  }
  if (!prev.has(e)) return null;
  const path = [e]; let cur = e;
  while (prev.get(cur)) { cur = prev.get(cur)!; path.unshift(cur); }
  return path;
}

/** Generates a puzzle and verifies a legal solution exists before returning it. */
export function makePuzzle(kind: Kind, rng: Rng): Puzzle {
  const g = graph();
  const nodes = Object.keys(g).filter(k => g[k].length);
  for (let tries = 0; tries < 500; tries++) {
    const s = pick(nodes, rng), e = pick(nodes, rng);
    const p = bfs(g, s, e);
    if (!p || p.length < 4 || p.length > 7) continue;
    const hops = p.length - 1;
    if (kind === "std") return { kind, start: s, end: e, shortest: hops, solution: p };
    if (kind === "limit") return { kind, start: s, end: e, limit: hops + 1, shortest: hops, solution: p };
    if (kind === "forbid") {
      const f = pick(p.slice(1, -1), rng);
      const p2 = bfs(g, s, e, new Set([f]));
      if (!p2 || p2.length - 1 > hops + 3) continue;
      return { kind, start: s, end: e, forbid: f, shortest: p2.length - 1, solution: p2 };
    }
    if (kind === "via") {
      const cands = nodes.filter(v => v !== s && v !== e && !p.includes(v));
      for (const v of shuffle(cands, rng).slice(0, 40)) {
        const a = bfs(g, s, v, new Set([e])), b = a && bfs(g, v, e, new Set(a.slice(0, -1)));
        if (a && b && a.length - 1 + b.length - 1 <= hops + 2) {
          const sol = [...a, ...b.slice(1)];
          return { kind, start: s, end: e, via: v, shortest: sol.length - 1, solution: sol };
        }
      }
    }
  }
  return makePuzzle("std", rng);
}

export default function Chains() {
  const data = useWorld();
  const { L } = useLang();
  const [kind, setKind] = useState<Kind>("std");
  const [run, setRun] = useState(0);
  if (!data) return <><TopBar code="06" title="BORDER CHAINS" /><Loading /></>;
  if (!run) return (
    <div className="screen"><TopBar code="06" title="BORDER CHAINS" />
      <div className="setup">
        <p className="lead">{L("从起点国家出发，逐个输入陆地相邻的国家，直到抵达终点。最短路线得满分。共 5 题。", "From the start country, enter land neighbours one by one until you reach the destination. Shortest route scores full marks. 5 puzzles.")}</p>
        <Seg label={L("挑战", "CHALLENGE")} value={kind} onChange={setKind} options={[["std", L("寻找最短路线", "Shortest route")], ["forbid", L("禁止经过", "Forbidden country")], ["via", L("必须经过", "Must pass")], ["limit", L("限定步数", "Step limit")]]} />
        <button className="btn primary big" onClick={() => setRun(1)}>{L("开始", "START")} ▸</button>
        <p className="fine">{L("邻国数据：mledoze/countries（陆地边界）。每道题在出题前都用广度优先搜索验证存在合法解。", "Borders: mledoze/countries (land borders). Every puzzle is verified solvable with breadth-first search before it is shown.")}</p>
      </div>
    </div>
  );
  return <Game key={run} kind={kind} world={data.world} onRetry={() => setRun(r => r + 1)} />;
}

interface Done { p: Puzzle; path: string[]; wrong: number; secs: number; score: number; gaveUp: boolean }

function Game({ kind, world, onRetry }: { kind: Kind; world: WorldFeature[]; onRetry: () => void }) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const puzzles = useMemo(() => Array.from({ length: 5 }, () => makePuzzle(kind, rng)), []);
  const idx = useMemo(() => countryIndex(META!.countries), []);
  const [k, setK] = useState(0);
  const [path, setPath] = useState<string[]>([puzzles[0].start]);
  const [wrong, setWrong] = useState(0);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [shown, setShown] = useState<Done | null>(null);
  const [shake, setShake] = useState(0);
  const timer = useTimer(!shown && k < 5);
  const p = puzzles[k];
  const n = (id: string) => (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en);
  const fitTo = useMemo(() => {
    if (!p) return { type: "Sphere" };
    const ids = new Set([...p.solution, p.via, p.forbid].filter(Boolean) as string[]);
    return { type: "FeatureCollection", features: world.filter(f => ids.has(f.id)).map(f => ({ type: "Feature", properties: {}, geometry: f.g })) };
  }, [k]);

  function finishPuzzle(final: string[], gaveUp: boolean) {
    const hops = final.length - 1;
    const score = gaveUp ? 0 : chainScore(hops, p.shortest, wrong, timer.ms / 1000);
    const d: Done = { p, path: final, wrong, secs: timer.ms / 1000, score, gaveUp };
    setDone(x => [...x, d]); setShown(d);
    if (!gaveUp) { sfx.victory(); fx.pop(innerWidth / 2, innerHeight / 2, 40); if (hops === p.shortest) { bump("shortestRoutes"); checkCounters(); } } else sfx.wrong();
  }
  function submit() {
    if (shown || !input.trim()) return;
    const ids = parseAnswers(input, idx).ids;
    setInput("");
    if (!ids.length) { bad(L("无法识别", "Not recognised")); return; }
    let cur = [...path];
    for (const id of ids) {
      const last = cur[cur.length - 1];
      if (id === p.forbid) { bad(L(`${n(id)} 是禁区`, `${n(id)} is forbidden`)); break; }
      if (cur.includes(id)) { bad(L(`${n(id)} 已在路线中`, `${n(id)} is already on the route`)); break; }
      if (!BY_ID[last].borders.includes(id)) { bad(L(`${n(id)} 与 ${n(last)} 没有陆地边界`, `${n(id)} does not border ${n(last)}`)); break; }
      if (id === p.end && p.via && !cur.includes(p.via)) { bad(L(`必须先经过 ${n(p.via)}`, `You must pass ${n(p.via)} first`)); break; }
      cur.push(id); sfx.correct(cur.length);
      if (p.limit && cur.length - 1 > p.limit) { bad(L("超出步数限制", "Step limit exceeded")); cur.pop(); break; }
      if (id === p.end) { setPath(cur); finishPuzzle(cur, false); return; }
    }
    setPath(cur);
  }
  function bad(m: string) { setWrong(w => w + 1); setMsg(m + "  (−50)"); sfx.wrong(); setShake(s => s + 1); }
  function next() { const nk = k + 1; setK(nk); setShown(null); setWrong(0); setMsg(null); timer.reset(); if (puzzles[nk]) setPath([puzzles[nk].start]); }

  if (k >= 5) {
    const total = done.reduce((s, d) => s + d.score, 0);
    const rd: ResultData = {
      mode: "chains", modeLabel: `${L("边境连锁", "Border Chains")} · ${kind}`, norm: total / 5000, score: `${total} / 5000`, xp: total / 25,
      bestKey: `chains:${kind}`, bestVal: total,
      stats: [[L("总分", "Score"), total], [L("最短路线", "Optimal routes"), `${done.filter(d => !d.gaveUp && d.path.length - 1 === d.p.shortest).length}/5`], [L("错误输入", "Invalid entries"), done.reduce((s, d) => s + d.wrong, 0)], [L("总耗时", "Total time"), clock(done.reduce((s, d) => s + d.secs, 0) * 1000)]],
      review: <div className="routes">{done.map((d, i) => <div key={i} className="route"><b>{d.score}</b> {d.path.map(n).join(" → ")}{(d.gaveUp || d.path.length - 1 > d.p.shortest) && <small>{L("最短：", "Shortest: ")}{d.p.solution.map(n).join(" → ")}</small>}</div>)}</div>,
    };
    return <div className="screen"><TopBar code="06" title="BORDER CHAINS" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  const hops = path.length - 1;
  return (
    <div className="screen game">
      <TopBar code="06" title="BORDER CHAINS" />
      <div className="hud">
        <div className="hud-item"><b>{k + 1}</b>/5<small>{L("题", "PUZZLE")}</small></div>
        <div className="hud-item route-goal"><b><span className="c-start">{n(p.start)}</span> ⟶ <span className="c-end">{n(p.end)}</span></b>
          <small>{p.forbid && <span className="c-forbid">⛔ {n(p.forbid)} </span>}{p.via && <span className="c-via">◆ {L("经过", "via")} {n(p.via)} </span>}{p.limit && <span>≤ {p.limit} {L("步", "steps")} </span>}{L(`最短 ${p.shortest} 步`, `shortest ${p.shortest} steps`)}</small></div>
        <div className="hud-item"><b>{hops}</b><small>{L("已走步数", "STEPS")}</small></div>
        <div className="hud-item"><b>{clock(timer.ms)}</b><small>{L("耗时", "TIME")}</small></div>
      </div>
      <div className="map-area">
        <MapView fitTo={fitTo} rotate={[-11, 0]} resetKey={k}>{ctx => <ChainLayer ctx={ctx} world={world} p={p} path={shown ? shown.path : path} solution={shown && (shown.gaveUp || shown.path.length - 1 > p.shortest) ? p.solution : null} />}</MapView>
        {shown && <div className={`strike-result ${shown.gaveUp ? "" : "hit"}`}>
          <div className="hit-text">{shown.gaveUp ? L("路线已揭晓", "ROUTE REVEALED") : shown.path.length - 1 === p.shortest ? L("最短路线！", "OPTIMAL ROUTE!") : L("抵达终点", "DESTINATION REACHED")}</div>
          <div className="pts">+{shown.score}</div>
          <NextButton onClick={next}>{k < 4 ? L("下一题", "NEXT") : L("结算", "RESULTS")} ▸</NextButton>
        </div>}
      </div>
      {!shown && <div className="answer-bar">
        <div className="route-line">{path.map(n).join(" → ")} → <span className="c-end">…</span></div>
        <div className={`answer-box ${msg ? "err" : ""}`} key={shake} data-shake={shake > 0 ? "1" : "0"}>
          <input value={input} autoFocus onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} placeholder={L(`输入与 ${n(path[path.length - 1])} 接壤的国家（可一次输入多个）`, `A country bordering ${n(path[path.length - 1])} (several allowed)`)} aria-label={L("下一个国家", "Next country")} />
          <button className="btn primary" onClick={submit}>{L("前进", "GO")}</button>
          <button className="btn" onClick={() => path.length > 1 && setPath(path.slice(0, -1))} disabled={path.length <= 1}>{L("撤销", "UNDO")}</button>
          <button className="btn ghost" onClick={() => finishPuzzle(path, true)}>{L("放弃", "GIVE UP")}</button>
        </div>
        <div className="answer-msg">{msg}</div>
      </div>}
    </div>
  );
}

function ChainLayer({ ctx, world, p, path, solution }: { ctx: MapCtx; world: WorldFeature[]; p: Puzzle; path: string[]; solution: string[] | null }) {
  const paths = useMemo(() => world.map(f => ({ f, d: ctx.path(f.g) as string })), [ctx.key, world]);
  const onPath = new Set(path);
  const line = (ids: string[], cls: string) => ids.length > 1 ? <path className={cls} d={ctx.path({ type: "LineString", coordinates: ids.map(id => BY_ID[id].label) })} /> : null;
  return (
    <g>
      {paths.map(({ f, d }) => {
        let cls = f.cat === "t" ? "dark" : `ctx-${f.cat}`;
        if (f.id === p.forbid) cls = "forbid"; else if (f.id === p.via) cls = onPath.has(f.id) ? "lit via" : "via";
        else if (f.id === p.start) cls = "start"; else if (f.id === p.end) cls = onPath.has(f.id) ? "lit end" : "end"; else if (onPath.has(f.id)) cls = "lit";
        return <path key={f.id + f.en} d={d} className={`cty ${cls}`} />;
      })}
      {solution && line(solution, "route-sol")}
      {line(path, "route-path")}
      {path.map(id => { const q = ctx.proj(BY_ID[id].label); return q ? <circle key={id} cx={q[0]} cy={q[1]} r={4 / ctx.k} className="route-node" /> : null; })}
    </g>
  );
}
