import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapView, type MapCtx } from "../ui/MapView";
import { TopBar, useLang, Results, Seg, Loading, type ResultData, NextButton } from "../ui/common";
import { useLand } from "../ui/useData";
import { META, BY_ID, loadHiRes } from "../core/data";
import { makeRng, shuffle, todayKey } from "../core/rng";
import { nearestToTerritory, type LonLat, type PreparedGeom } from "../core/geo";
import { precisionScore, precisionExplain, fmt1 } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { unlock } from "../core/achievements";
import { recordItem, updateProfile, getProfile, bump } from "../core/store";

export interface Strike { id: string; click: LonLat; nearest: LonLat; inside: boolean; distTenths: number; scoreTenths: number }

/** Score one placement against the real 1:10m territory. Shared with Precision Duel. */
export async function scoreStrike(id: string, click: LonLat): Promise<Strike & { geom: PreparedGeom }> {
  const geom = await loadHiRes(id);
  const n = nearestToTerritory(geom, click);
  const s = precisionScore(n.km, n.inside);
  return { id, click, nearest: n.point, inside: n.inside, distTenths: s.distTenths, scoreTenths: s.scoreTenths, geom };
}

type Pool = "std" | "all" | "tiny";
export default function Precision({ daily, pool }: { daily?: boolean; pool?: string }) {
  const data = useLand();
  const { L } = useLang();
  const reviewIds = pool ? pool.split(",") : null;
  const [cfg, setCfg] = useState<{ rounds: number; pool: Pool } | null>(daily || reviewIds ? { rounds: daily ? 5 : Math.min(10, reviewIds!.length), pool: "all" } : null);
  const [rounds, setRounds] = useState(5);
  const [pl, setPl] = useState<Pool>("std");
  const [run, setRun] = useState(1);
  if (!data) return <><TopBar code="04" title="PRECISION STRIKE" /><Loading /></>;
  if (!cfg) return (
    <div className="screen"><TopBar code="04" title="PRECISION STRIKE" />
      <div className="setup">
        <p className="lead">{L("地图上没有国界和文字。点击放置定位标记，再点“确认打击”。落在领土内得 1000 分，否则按到边境最近点的真实距离计分，精确到 0.1 分。", "No borders, no labels. Click to place your marker, then confirm. Inside the territory = 1000; otherwise points fall with the true distance to the nearest border point, to 0.1.")}</p>
        <Seg label={L("回合", "ROUNDS")} value={rounds} onChange={setRounds} options={[[5, "5"], [10, "10"], [20, "20"]]} />
        <Seg label={L("目标", "TARGETS")} value={pl} onChange={setPl} options={[["std", L("标准", "Standard")], ["all", L("全部195国", "All 195")], ["tiny", L("微型国家", "Microstates")]]} />
        <button className="btn primary big" onClick={() => setCfg({ rounds, pool: pl })}>{L("开始", "START")} ▸</button>
        <p className="fine">{L("操作：滚轮/双指缩放，拖动平移；键盘：方向键平移、+/− 缩放、回车在准星处放置标记。完整公式见“规则与数据”。", "Controls: wheel/pinch to zoom, drag to pan; keyboard: arrows pan, +/− zoom, Enter drops the marker at the crosshair. Full formula in Rules & Data.")}</p>
      </div>
    </div>
  );
  return <Game key={run} land={data.land} rounds={cfg.rounds} pool={cfg.pool} daily={!!daily} reviewIds={reviewIds} onRetry={() => setRun(r => r + 1)} />;
}

function Game({ land, rounds, pool, daily, reviewIds, onRetry }: { land: any; rounds: number; pool: Pool; daily: boolean; reviewIds: string[] | null; onRetry: () => void }) {
  const { L, lang } = useLang();
  const targets = useMemo(() => {
    if (reviewIds) return shuffle(reviewIds.filter(id => BY_ID[id]), makeRng()).slice(0, rounds);
    const rng = makeRng(daily ? `daily:${todayKey()}` : undefined);
    const cs = META!.countries.filter(c => daily || pool === "all" ? true : pool === "tiny" ? c.tiny : c.tier <= 3);
    return shuffle(cs.map(c => c.id).sort(), rng).slice(0, rounds);
  }, []);
  const [r, setR] = useState(0);
  const [mark, setMark] = useState<LonLat | null>(null);
  const [phase, setPhase] = useState<"aim" | "scan" | "reveal">("aim");
  const [res, setRes] = useState<(Strike & { geom: PreparedGeom })[]>([]);
  const target = BY_ID[targets[r]];
  const sphere = useMemo(() => ({ type: "Sphere" }), []);
  const api = useRef<any>(null);

  useEffect(() => { if (target) loadHiRes(target.id); }, [r]); // prefetch the scoring geometry
  useEffect(() => { if (targets[r + 1]) setTimeout(() => loadHiRes(targets[r + 1]), 1500); }, [r]);

  async function fire() {
    if (!mark || phase !== "aim") return;
    setPhase("scan"); sfx.reveal();
    const [s] = await Promise.all([scoreStrike(target.id, mark), new Promise(ok => setTimeout(ok, 900))]);
    setRes(x => [...x, s]); setPhase("reveal");
    recordItem("precision", target.id, s.scoreTenths >= 5000);
    const streak = s.inside ? bump("precisionStreak") : (updateProfile(p => { p.counters.precisionStreak = 0; }), 0);
    if (streak >= 10) unlock("HUMAN_GPS");
    if (s.inside) { sfx.hit(); const p = api.current?.toScreen(mark); if (p) fx.pop(p[0], p[1], 40); }
  }
  function next() { setMark(null); setPhase("aim"); setR(x => x + 1); }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (phase === "reveal" && (e.key === "Enter" || e.key === "n")) { e.preventDefault(); next(); }
      else if (phase === "aim" && e.key === "f" && mark) fire();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });

  const total = res.reduce((s, x) => s + x.scoreTenths, 0);
  const finished = r >= targets.length;
  useEffect(() => {
    if (finished && daily) updateProfile(p => { const cur = p.daily[todayKey()]; if (!cur || parseFloat(cur) < total / 10) p.daily[todayKey()] = fmt1(total); });
  }, [finished]);
  const last = phase === "reveal" ? res[res.length - 1] : null;
  const focus = useMemo(() => (last ? { type: "GeometryCollection", geometries: [last.geom.geom, { type: "Point", coordinates: last.click }] } : null), [last]);
  if (finished) {
    const hits = res.filter(x => x.inside).length;
    const avgD = res.reduce((s, x) => s + x.distTenths, 0) / res.length;
    const rd: ResultData = {
      mode: "precision", modeLabel: daily ? `${L("每日挑战", "Daily")} ${todayKey()}` : `${L("精确定位", "Precision Strike")} · ${rounds}`,
      norm: total / (10000 * rounds), score: `${fmt1(total)} / ${rounds * 1000}`, xp: total / 100,
      bestKey: daily ? `daily:${todayKey()}` : `precision:${pool}:${rounds}`, bestVal: total,
      stats: [[L("总分", "Score"), fmt1(total)], [L("精准命中", "Inside hits"), `${hits}/${rounds}`], [L("平均距离", "Avg distance"), `${(avgD / 10).toFixed(1)} km`], [L("最佳单次", "Best strike"), fmt1(Math.max(...res.map(x => x.scoreTenths)))], [L("连续命中", "Hit streak"), getProfile().counters.precisionStreak || 0]],
      review: <table className="strike-table"><thead><tr><th>#</th><th>{L("目标", "Target")}</th><th>{L("距离", "Distance")}</th><th>{L("计算", "Calculation")}</th><th>{L("得分", "Score")}</th></tr></thead>
        <tbody>{res.map((x, k) => <tr key={k} className={x.inside ? "ok" : ""}><td>{k + 1}</td><td>{lang === "zh" ? BY_ID[x.id].zh : BY_ID[x.id].en}</td><td>{x.inside ? L("领土内", "inside") : `${fmt1(x.distTenths)} km`}</td><td className="mono">{precisionExplain(x.distTenths, x.inside)}</td><td><b>{fmt1(x.scoreTenths)}</b></td></tr>)}</tbody></table>,
    };
    return <div className="screen"><TopBar code="04" title="PRECISION STRIKE" /><Results data={rd} onRetry={onRetry} /></div>;
  }

  return (
    <div className="screen game">
      <TopBar code="04" title={daily ? `DAILY · ${todayKey()}` : "PRECISION STRIKE"} />
      <div className="hud">
        <div className="hud-item"><b>{r + 1}</b>/{targets.length}<small>{L("回合", "ROUND")}</small></div>
        <div className="hud-item target-name"><b>{lang === "zh" ? target.zh : target.en}</b><small>{L("目标", "TARGET")} · {lang === "zh" ? target.en : target.zh}</small></div>
        <div className="hud-item"><b>{fmt1(total)}</b><small>{L("总分", "TOTAL")}</small></div>
      </div>
      <div className="map-area">
        <MapView fitTo={sphere} rotate={[-11, 0]} maxZoom={120} onPick={ll => phase === "aim" && setMark(ll)} crosshair apiRef={api} resetKey={r} focus={focus} ariaLabel={L("无边界世界地图，点击放置标记", "Borderless world map; click to place marker")}>
          {ctx => <StrikeLayer ctx={ctx} land={land} mark={mark} last={last} scanning={phase === "scan"} />}
        </MapView>
        {phase === "scan" && <div className="scan-overlay"><div className="radar" /><span>{L("卫星扫描中…", "SATELLITE SCAN…")}</span></div>}
        {last && <div className={`strike-result ${last.inside ? "hit" : ""}`}>
          {last.inside ? <div className="hit-text">{L("精准命中", "PRECISE HIT")}</div> : <div className="dist">{fmt1(last.distTenths)} km</div>}
          <div className="pts">+{fmt1(last.scoreTenths)}</div>
          <div className="mono small">{precisionExplain(last.distTenths, last.inside)}</div>
          <NextButton onClick={next}>{r + 1 < targets.length ? L("下一个目标", "NEXT") : L("结算", "RESULTS")} ▸</NextButton>
        </div>}
      </div>
      {phase === "aim" && <div className="answer-bar center">
        <button className="btn primary big" disabled={!mark} onClick={fire}>{mark ? L("确认打击", "CONFIRM STRIKE") : L("点击地图放置标记", "Click the map to place a marker")}</button>
        <span className="answer-msg">{mark ? `${Math.abs(mark[1]).toFixed(2)}°${mark[1] >= 0 ? "N" : "S"} ${Math.abs(mark[0]).toFixed(2)}°${mark[0] >= 0 ? "E" : "W"}` : ""}</span>
      </div>}
    </div>
  );
}

function StrikeLayer({ ctx, land, mark, last, scanning, marks }: { ctx: MapCtx; land: any; mark: LonLat | null; last: (Strike & { geom: PreparedGeom }) | null; scanning: boolean; marks?: { ll: LonLat; cls: string }[] }) {
  const landD = useMemo(() => ctx.path(land), [ctx.key, land]);
  const graticule = useMemo(() => ctx.path({ type: "Sphere" }), [ctx.key]);
  const tgtD = useMemo(() => (last ? ctx.path(last.geom.geom) : null), [ctx.key, last]);
  const pin = (ll: LonLat, cls: string, key: string) => { const p = ctx.proj(ll); if (!p) return null; const s = 1 / ctx.k; return <g key={key} className={`pin ${cls}`} transform={`translate(${p[0]},${p[1]}) scale(${s})`}><circle r="9" className="pin-ring" /><circle r="3.5" /><path d="M0 -16V-10M0 10V16M-16 0H-10M10 0H16" /></g>; };
  return (
    <g>
      <path d={graticule} className="sphere" />
      <path d={landD} className="land" />
      {tgtD && <path d={tgtD} className={`target ${last!.inside ? "hit" : ""}`} />}
      {last && !last.inside && <path d={ctx.path({ type: "LineString", coordinates: [last.click, last.nearest] })} className="dist-line" />}
      {last && !last.inside && pin(last.nearest, "near", "near")}
      {(marks || []).map((m, i) => pin(m.ll, m.cls, "m" + i))}
      {mark && pin(mark, scanning ? "scan" : last ? (last.inside ? "hit" : "miss") : "aim", "me")}
    </g>
  );
}
export { StrikeLayer };
