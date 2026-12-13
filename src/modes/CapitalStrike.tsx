import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapView, type MapCtx } from "../ui/MapView";
import { TopBar, useLang, Results, Seg, Loading, type ResultData, NextButton } from "../ui/common";
import { useLand } from "../ui/useData";
import { META, BY_ID, loadCapitals } from "../core/data";
import { makeRng, shuffle } from "../core/rng";
import { distanceKm, type LonLat } from "../core/geo";
import { capitalScore, capitalExplain, capitalDistanceLabel, CAPITAL_MAX_SCORE } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { recordItem } from "../core/store";

interface Shot { id: string; click: LonLat; cap: LonLat; distKm: number; score: number }
type Pool = "std" | "all" | "hard";
type Cfg = { rounds: number; pool: Pool; showCountry: boolean };

export default function CapitalStrike() {
  const data = useLand();
  const { L } = useLang();
  const [caps, setCaps] = useState<Record<string, [number, number, string]> | null>(null);
  useEffect(() => { loadCapitals().then(setCaps); }, []);
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [rounds, setRounds] = useState(5);
  const [pl, setPl] = useState<Pool>("std");
  const [sc, setSc] = useState(1);
  const [run, setRun] = useState(1);
  if (!data || !caps) return <><TopBar code="05" title="CAPITAL STRIKE" /><Loading /></>;
  if (!cfg) return (
    <div className="screen"><TopBar code="05" title="CAPITAL STRIKE" />
      <div className="setup">
        <p className="lead">{L("在无边界地图上点出首都的位置。采用 GeoGuessr 世界地图的指数距离计分模型，每回合最高 5000 分，5 回合满分 25000；离首都越近得分越高，距离过远可能得 0 分。", "Pin the capital city on a borderless map. Scoring follows the GeoGuessr world-map exponential model: up to 5000 points per round, 25000 over five rounds. Closer guesses earn more; very distant guesses may earn zero.")}</p>
        <Seg label={L("回合", "ROUNDS")} value={rounds} onChange={setRounds} options={[[5, "5"], [10, "10"], [20, "20"]]} />
        <Seg label={L("目标", "TARGETS")} value={pl} onChange={setPl} options={[["std", L("标准", "Standard")], ["all", L("全部195国", "All 195")], ["hard", L("冷门首都", "Obscure")]]} />
        <Seg label={L("提示", "PROMPT")} value={sc} onChange={setSc} options={[[1, L("首都 + 国家", "Capital + country")], [0, L("只给首都名", "Capital only")]]} />
        <button className="btn primary big" onClick={() => setCfg({ rounds, pool: pl, showCountry: !!sc })}>{L("开始", "START")} ▸</button>
        <p className="fine">{L("计分：约 149 米以内满分；其余按 5000 × e^(−10d / 14916.862) 四舍五入到整数，d 为真实球面距离（km）。首都坐标来自 Natural Earth。", "Scoring: full points within about 149 m; otherwise 5000 × e^(−10d / 14916.862), rounded to a whole point, where d is great-circle distance in km. Capital coordinates: Natural Earth.")}</p>
      </div>
    </div>
  );
  return <Game key={run} land={data.land} caps={caps} cfg={cfg} onRetry={() => setRun(r => r + 1)} />;
}

function Game({ land, caps, cfg, onRetry }: { land: any; caps: Record<string, [number, number, string]>; cfg: Cfg; onRetry: () => void }) {
  const { L, lang } = useLang();
  const targets = useMemo(() => {
    const cs = META!.countries.filter(c => cfg.pool === "all" ? true : cfg.pool === "hard" ? c.tier >= 3 : c.tier <= 2);
    return shuffle(cs.map(c => c.id).sort(), makeRng()).slice(0, cfg.rounds);
  }, []);
  const [r, setR] = useState(0);
  const [mark, setMark] = useState<LonLat | null>(null);
  const [res, setRes] = useState<Shot[]>([]);
  const [phase, setPhase] = useState<"aim" | "reveal">("aim");
  const target = BY_ID[targets[r]];
  const sphere = useMemo(() => ({ type: "Sphere" }), []);
  const api = useRef<any>(null);

  function fire() {
    if (!mark || phase !== "aim") return;
    const cap = caps[target.id].slice(0, 2) as LonLat;
    const s = capitalScore(distanceKm(mark, cap));
    const shot = { id: target.id, click: mark, cap, ...s };
    setRes(x => [...x, shot]); setPhase("reveal");
    // Keep the existing mastery/review distance criterion independent of the new score scale.
    recordItem("capital", target.id, s.distKm <= 100);
    if (s.score === CAPITAL_MAX_SCORE) { sfx.hit(); const p = api.current?.toScreen(mark); if (p) fx.pop(p[0], p[1], 40); } else sfx.reveal();
  }
  function next() { setMark(null); setPhase("aim"); setR(x => x + 1); }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (phase === "reveal" && (e.key === "Enter" || e.key === "n")) { e.preventDefault(); next(); }
      else if (phase === "aim" && e.key === "f" && mark) fire();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  const last = phase === "reveal" ? res[res.length - 1] : null;
  const focus = useMemo(() => (last ? { type: "MultiPoint", coordinates: [last.click, last.cap, [last.cap[0] - 2, last.cap[1] - 1.5], [last.cap[0] + 2, last.cap[1] + 1.5]] } : null), [last]);
  const total = res.reduce((s, x) => s + x.score, 0);
  const capName = (id: string) => (lang === "zh" ? BY_ID[id].capitals[0].zh : BY_ID[id].capitals[0].en);
  const ctyName = (id: string) => (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en);

  if (r >= targets.length) {
    const hits = res.filter(x => x.score === CAPITAL_MAX_SCORE).length;
    const avgD = res.reduce((s, x) => s + x.distKm, 0) / res.length;
    const rd: ResultData = {
      mode: "capital-strike", modeLabel: `${L("首都定位", "Capital Strike")} · ${cfg.rounds}${cfg.showCountry ? "" : L(" · 只给首都", " · capital only")}`,
      norm: total / (CAPITAL_MAX_SCORE * cfg.rounds), score: `${total} / ${cfg.rounds * CAPITAL_MAX_SCORE}`, xp: total / 50,
      bestKey: `capstrike:world5k:${cfg.pool}:${cfg.rounds}:${cfg.showCountry ? "c" : "n"}`, bestVal: total,
      stats: [[L("总分", "Score"), total], [L("满分命中", "Perfect scores"), `${hits}/${cfg.rounds}`], [L("平均距离", "Avg distance"), capitalDistanceLabel(avgD)], [L("最近一次", "Closest"), capitalDistanceLabel(Math.min(...res.map(x => x.distKm)))]],
      review: <table className="strike-table"><thead><tr><th>#</th><th>{L("首都", "Capital")}</th><th>{L("距离", "Distance")}</th><th>{L("计算", "Calculation")}</th><th>{L("得分", "Score")}</th></tr></thead>
        <tbody>{res.map((x, k) => <tr key={k} className={x.score === CAPITAL_MAX_SCORE ? "ok" : ""}><td>{k + 1}</td><td>{capName(x.id)} <small>({ctyName(x.id)})</small></td><td>{capitalDistanceLabel(x.distKm)}</td><td className="mono">{capitalExplain(x.distKm)}</td><td><b>{x.score}</b></td></tr>)}</tbody></table>,
    };
    return <div className="screen"><TopBar code="05" title="CAPITAL STRIKE" /><Results data={rd} onRetry={onRetry} /></div>;
  }

  return (
    <div className="screen game">
      <TopBar code="05" title="CAPITAL STRIKE" />
      <div className="hud">
        <div className="hud-item"><b>{r + 1}</b>/{targets.length}<small>{L("回合", "ROUND")}</small></div>
        <div className="hud-item target-name"><b data-target={target.id}>{capName(target.id)}</b><small>{L("首都", "CAPITAL")}{cfg.showCountry || phase === "reveal" ? ` · ${ctyName(target.id)}` : ""}</small></div>
        <div className="hud-item"><b>{total}</b><small>{L("总分", "TOTAL")}</small></div>
      </div>
      <div className="map-area">
        <MapView fitTo={sphere} rotate={[-11, 0]} maxZoom={1200} onPick={ll => phase === "aim" && setMark(ll)} crosshair apiRef={api} resetKey={r} focus={focus} ariaLabel={L("无边界世界地图，点击放置首都标记", "Borderless world map; click to place the capital marker")}>
          {ctx => <CapLayer ctx={ctx} land={land} mark={mark} last={last} />}
        </MapView>
        {last && <div className={`strike-result ${last.score === CAPITAL_MAX_SCORE ? "hit" : ""}`}>
          {last.score === CAPITAL_MAX_SCORE ? <div className="hit-text">{L("满分命中", "PERFECT SCORE")}</div> : null}
          <div className="dist">{capitalDistanceLabel(last.distKm)}</div>
          <div className="pts">+{last.score}</div>
          <div className="mono small">{capitalExplain(last.distKm)}</div>
          <NextButton onClick={next}>{r + 1 < targets.length ? L("下一个首都", "NEXT") : L("结算", "RESULTS")} ▸</NextButton>
        </div>}
      </div>
      {phase === "aim" && <div className="answer-bar center">
        <button className="btn primary big" disabled={!mark} onClick={fire}>{mark ? L("确认打击", "CONFIRM STRIKE") : L("点击地图放置标记", "Click the map to place a marker")}</button>
        <span className="answer-msg">{mark ? `${Math.abs(mark[1]).toFixed(4)}°${mark[1] >= 0 ? "N" : "S"} ${Math.abs(mark[0]).toFixed(4)}°${mark[0] >= 0 ? "E" : "W"}` : ""}</span>
      </div>}
    </div>
  );
}

function CapLayer({ ctx, land, mark, last }: { ctx: MapCtx; land: any; mark: LonLat | null; last: Shot | null }) {
  const landD = useMemo(() => ctx.path(land), [ctx.key, land]);
  const sphereD = useMemo(() => ctx.path({ type: "Sphere" }), [ctx.key]);
  const pin = (ll: LonLat, cls: string, key: string) => { const p = ctx.proj(ll); if (!p) return null; const s = 1 / ctx.k; return <g key={key} className={`pin ${cls}`} transform={`translate(${p[0]},${p[1]}) scale(${s})`}><circle r="9" className="pin-ring" /><circle r="3.5" /><path d="M0 -16V-10M0 10V16M-16 0H-10M10 0H16" /></g>; };
  const capP = last ? ctx.proj(last.cap) : null;
  const hit = last && last.score === CAPITAL_MAX_SCORE;
  return (
    <g>
      <path d={sphereD} className="sphere" />
      <path d={landD} className="land" />
      {last && !hit && <path d={ctx.path({ type: "LineString", coordinates: [last.click, last.cap] })} className="dist-line" />}
      {capP && <g className="cap-target" transform={`translate(${capP[0]},${capP[1]}) scale(${1.7 / ctx.k})`}><path d="M0 -9 L2.6 -2.8 9 -2.8 3.9 1.2 5.8 7.6 0 3.8 -5.8 7.6 -3.9 1.2 -9 -2.8 -2.6 -2.8Z" className="cap-dot" /></g>}
      {mark && pin(mark, last ? (hit ? "hit" : "miss") : "aim", "me")}
    </g>
  );
}
