import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapView, type MapCtx } from "../ui/MapView";
import { TopBar, useLang, useCombo, ComboBanner, Results, Seg, Loading, clock, type ResultData } from "../ui/common";
import { useWorld } from "../ui/useData";
import { countryIndex, capitalIndex, parseAnswers } from "../core/parse";
import { CONTS, BY_ID, type Cont, type WorldFeature } from "../core/data";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { unlock } from "../core/achievements";
import { recordItem } from "../core/store";
import { helpHints } from "../core/hints";
import { flagUrl } from "../core/data";

type MapKey = "WORLD" | Cont | "CAPITALS";
const ROT: Record<string, [number, number]> = { WORLD: [-11, 0], CAPITALS: [-11, 0], AS: [-90, 0], EU: [-20, 0], AF: [-20, 0], NA: [100, 0], SA: [60, 0], OC: [-160, 0] };
export const CONT_NAMES: Record<Cont, [string, string]> = { AS: ["亚洲", "Asia"], EU: ["欧洲", "Europe"], AF: ["非洲", "Africa"], NA: ["北美洲", "North America"], SA: ["南美洲", "South America"], OC: ["大洋洲", "Oceania"] };

interface Cfg { map: MapKey; limit: number; noBorders: boolean }

export default function Domination() {
  const data = useWorld();
  const { L } = useLang();
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [runId, setRunId] = useState(0);
  if (!data) return <><TopBar code="01" title="GLOBAL DOMINATION" /><Loading /></>;
  if (!cfg) return <Setup onStart={c => { setCfg(c); setRunId(r => r + 1); }} />;
  return <Game key={runId} cfg={cfg} world={data.world} countries={data.meta.countries} onRetry={() => setRunId(r => r + 1)} onSetup={() => setCfg(null)} />;
}

function Setup({ onStart }: { onStart: (c: Cfg) => void }) {
  const { L } = useLang();
  const [map, setMap] = useState<MapKey>("WORLD");
  const [limit, setLimit] = useState(0);
  const [noBorders, setNB] = useState(false);
  const maps: [MapKey, string][] = [["WORLD", L("全世界 195国", "World · 195")], ...CONTS.map(c => [c, L(CONT_NAMES[c][0], CONT_NAMES[c][1])] as [MapKey, string]), ["CAPITALS", L("世界首都", "World capitals")]];
  return (
    <div className="screen">
      <TopBar code="01" title="GLOBAL DOMINATION" />
      <div className="setup">
        <p className="lead">{L("输入国家名称点亮地图。支持中英文、简称，以及用逗号、顿号、空格一次提交多个答案。", "Type country names to light up the map. Chinese, English and common short names work; submit many at once separated by commas or spaces.")}</p>
        <Seg label={L("地图", "MAP")} value={map} onChange={setMap} options={maps} />
        <Seg label={L("时间", "TIME")} value={limit} onChange={setLimit} options={[[0, L("无限时", "Untimed")], [5, "5 min"], [10, "10 min"], [15, "15 min"], [20, "20 min"]]} />
        <Seg label={L("专家", "EXPERT")} value={noBorders ? 1 : 0} onChange={v => setNB(!!v)} options={[[0, L("显示边界", "Borders")], [1, L("无边界模式", "No Borders")]]} />
        <button className="btn primary big" onClick={() => onStart({ map, limit, noBorders })}>{L("开始任务", "DEPLOY")} ▸</button>
        <p className="fine">{L("规则：195 = 193个联合国会员国 + 梵蒂冈、巴勒斯坦两个观察员国。台湾计入中国。科索沃、西撒哈拉等争议或有限承认地区以中性色显示，不计入题目。", "Rules: 195 = 193 UN members + 2 observer states (Holy See, Palestine). Taiwan counts as part of China. Disputed or limited-recognition areas (e.g. Kosovo, Western Sahara) are shown neutral and are not targets.")}</p>
      </div>
    </div>
  );
}

function Game({ cfg, world, countries, onRetry, onSetup }: { cfg: Cfg; world: WorldFeature[]; countries: any[]; onRetry: () => void; onSetup: () => void }) {
  const { L, lang } = useLang();
  const isCap = cfg.map === "CAPITALS";
  const targets = useMemo(() => countries.filter(c => cfg.map === "WORLD" || isCap || c.cont === cfg.map).map(c => c.id as string), [cfg.map]);
  const targetSet = useMemo(() => new Set(targets), [targets]);
  const idx = useMemo(() => (isCap ? capitalIndex(countries) : countryIndex(countries)), [isCap]);
  const fitTo = useMemo(() => {
    const feats = world.filter(f => targetSet.has(f.id) && !(cfg.map === "EU" && f.id === "RUS"));
    if (cfg.map === "EU") feats.push({ g: { type: "MultiPolygon", coordinates: [[[[-25, 35], [-25, 71], [45, 71], [45, 35], [-25, 35]]]] } } as any);
    return { type: "FeatureCollection", features: feats.map(f => ({ type: "Feature", properties: {}, geometry: f.g })) };
  }, [cfg.map]);

  const [found, setFound] = useState<string[]>([]);
  const foundSet = useMemo(() => new Set(found), [found]);
  const [recent, setRecent] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [subs, setSubs] = useState(0);
  const [done, setDone] = useState<null | { sweep: boolean; complete: boolean; ms: number }>(null);
  const [overlay, setOverlay] = useState<null | "sweep" | "win" | string>(null);
  const [startAt] = useState(() => performance.now());
  const [now, setNow] = useState(performance.now());
  const [showResults, setShowResults] = useState(false);
  const combo = useCombo();
  const api = useRef<any>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const contDone = useRef(new Set<string>());
  const locked = useRef(false);
  // ── PAUSE: the clock stops, the map and input are hidden ──
  const [paused, setPaused] = useState(false);
  const pausedMs = useRef(0), pauseAt = useRef(0);
  const runMs = () => (paused ? pauseAt.current : performance.now()) - startAt - pausedMs.current;
  function togglePause() {
    if (done) return;
    if (!paused) { pauseAt.current = performance.now(); setPaused(true); setHelp(null); }
    else { pausedMs.current += performance.now() - pauseAt.current; setPaused(false); setTimeout(() => inputRef.current?.focus(), 0); }
  }
  // ── HELP: points at one target you have not found yet, with hints ──
  const [help, setHelp] = useState<null | { id: string; reveal: boolean }>(null);
  const [helps, setHelps] = useState(0);
  const [reveals, setReveals] = useState(0);
  function askHelp(skip?: string) {
    if (done || paused) return;
    const left = targets.filter(t => !foundSet.has(t) && t !== skip);
    if (!left.length) return;
    // favour bigger / better-known countries first so a hint is actually useful
    const pool = left.slice().sort((a, b) => BY_ID[a].tier - BY_ID[b].tier);
    const tierMin = BY_ID[pool[0]].tier;
    const best = pool.filter(t => BY_ID[t].tier <= tierMin + 1);
    const id = best[Math.floor(Math.random() * best.length)];
    setHelp({ id, reveal: false }); setHelps(h => h + 1); sfx.reveal();
    const c = BY_ID[id]; const p = api.current?.toScreen(c.label); if (p) fx.pop(p[0], p[1], 14);
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); togglePause(); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });

  const elapsed = (done ? done.ms : runMs());
  const remaining = cfg.limit ? Math.max(0, cfg.limit * 60000 - elapsed) : null;
  useEffect(() => { if (done) return; const id = setInterval(() => setNow(performance.now()), 200); return () => clearInterval(id); }, [done]);
  useEffect(() => { if (remaining === 0 && !done) finish(false, false); }, [remaining]);

  function finish(complete: boolean, sweep: boolean, finalFound = found) {
    if (locked.current) return; locked.current = true;
    const ms = runMs();
    setDone({ complete, sweep, ms });
    if (!complete) {
      targets.filter(t => !finalFound.includes(t)).forEach(t => recordItem("country", t, false));
      setTimeout(() => setShowResults(true), 900);
    }
  }

  function submit() {
    if (done || paused || !input.trim()) return;
    const subNo = subs + 1; setSubs(subNo);
    const { ids, unknown } = parseAnswers(input, idx);
    const fresh: string[] = [], seen = new Set(found);
    const outside: string[] = [];
    let dup = 0;
    for (const id of ids) {
      if (!targetSet.has(id)) { outside.push(id); continue; }
      if (seen.has(id)) { dup++; continue; }
      seen.add(id); fresh.push(id);
    }
    const wrongCount = unknown.length + outside.length;
    const isSweep = found.length === 0 && fresh.length === targets.length;
    if (fresh.length) {
      const next = [...found, ...fresh];
      fresh.forEach(id => recordItem("country", id, true));
      combo.hit(fresh.length);
      if (isSweep) {
        // ONE SWEEP: hold ~0.4 s, then light the whole map at once
        locked.current = true;
        setInput(""); setErr(null);
        setTimeout(() => {
          setFound(next); setOverlay("sweep"); sfx.sweep(); fx.sweep();
          unlock("ONE_SWEEP"); if (cfg.map === "WORLD") unlock("WORLD_CONQUEROR");
          if (cfg.noBorders) unlock("NO_BORDERS");
          if (cfg.limit === 5 && cfg.map !== "WORLD") unlock("SPEED_DEMON");
          const ms = runMs();
          setDone({ complete: true, sweep: true, ms });
          setTimeout(() => setShowResults(true), 3800);
        }, 400);
        return;
      }
      setFound(next);
      setRecent(fresh.slice(-6));
      if (help && fresh.includes(help.id)) setHelp(null);
      sfx.correct(combo.combo);
      fresh.slice(0, 5).forEach((id, i) => {
        const c = BY_ID[id]; const p = api.current?.toScreen(c.label);
        if (p) setTimeout(() => fx.pop(p[0], p[1], fresh.length > 3 ? 12 : 26), i * 60);
      });
      // continent lit-up inside the world map
      if (cfg.map === "WORLD") for (const ct of CONTS) {
        if (contDone.current.has(ct)) continue;
        const all = countries.filter(c => c.cont === ct);
        if (all.every(c => next.includes(c.id))) { contDone.current.add(ct); setOverlay(`cont:${ct}`); setTimeout(() => setOverlay(o => (o === `cont:${ct}` ? null : o)), 2200); }
      }
      if (next.length === targets.length) {
        if (cfg.map === "WORLD") unlock("WORLD_CONQUEROR");
        if (cfg.noBorders) unlock("NO_BORDERS");
        if (cfg.limit === 5 && cfg.map !== "WORLD") unlock("SPEED_DEMON");
        setOverlay("win"); sfx.victory(); fx.victory();
        finish(true, false, next);
        setTimeout(() => setShowResults(true), 2600);
      }
    } else if (dup && !wrongCount) sfx.dup();
    if (wrongCount) {
      combo.miss(); sfx.wrong(); setShake(s => s + 1);
      const outsideNames = outside.map(id => (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en));
      setErr([
        unknown.length ? L("无法识别：", "Not recognised: ") + unknown.join(", ") : "",
        outside.length ? L("不在此地图：", "Not on this map: ") + outsideNames.join(", ") : "",
      ].filter(Boolean).join("  ·  "));
      setInput(unknown.join(", "));
    } else {
      setErr(dup && !fresh.length ? L("已经答过了（不扣分，不断连击）", "Already found (no penalty, combo kept)") : null);
      setInput("");
    }
  }

  const missed = done && !done.complete ? targets.filter(t => !foundSet.has(t)) : [];
  const missedSet = new Set(missed);
  const pct = (found.length / targets.length) * 100;

  if (showResults && done) {
    const label = cfg.map === "WORLD" ? L("全球征服 · 全世界", "Domination · World") : isCap ? L("全球征服 · 首都", "Domination · Capitals") : `${L("全球征服", "Domination")} · ${L(CONT_NAMES[cfg.map as Cont][0], CONT_NAMES[cfg.map as Cont][1])}`;
    const rd: ResultData = {
      mode: "domination", modeLabel: label + (cfg.noBorders ? " · NO BORDERS" : "") + (cfg.limit ? ` · ${cfg.limit}min` : "") + (helps ? L(" · 使用求助", " · assisted") : ""),
      norm: found.length / targets.length, score: `${found.length} / ${targets.length}`, xp: found.length * 4 + (done.complete ? 100 : 0) + (done.sweep ? 300 : 0),
      bestKey: `domination:${cfg.map}:${cfg.noBorders ? "nb" : "b"}${helps ? ":help" : ""}`, bestVal: found.length * 1e7 - Math.round(done.ms),
      stats: [[L("完成", "Found"), `${found.length}/${targets.length}`], [L("完成率", "Complete"), pct.toFixed(1) + "%"], [L("耗时", "Time"), clock(done.ms)], [L("最长连击", "Best combo"), combo.max], [L("提交次数", "Submissions"), subs], [L("求助", "Help used"), helps ? `${helps} (${L("揭晓", "revealed")} ${reveals})` : "0"], ...(done.sweep ? [[L("一刀切", "ONE SWEEP"), "✔"] as [string, string]] : [])],
      review: missed.length ? <div className="chips">{missed.map(id => <span key={id} className="chip bad">{lang === "zh" ? BY_ID[id].zh : BY_ID[id].en}{isCap ? ` — ${lang === "zh" ? BY_ID[id].capitals[0].zh : BY_ID[id].capitals[0].en}` : ""}</span>)}</div> : null,
    };
    return <div className="screen"><TopBar code="01" title="GLOBAL DOMINATION" /><Results data={rd} onRetry={onRetry} /></div>;
  }

  return (
    <div className={`screen game ${overlay === "win" ? "lit-wave" : ""}`}>
      <TopBar code="01" title="GLOBAL DOMINATION" right={<>
        {!done && <button className="btn ghost" data-act="pause" onClick={togglePause} title="Esc">{paused ? L("▶ 继续", "▶ RESUME") : L("❚❚ 暂停", "❚❚ PAUSE")}</button>}
        {!done && <button className="btn ghost" data-act="help" onClick={() => askHelp(help?.id)} disabled={paused || found.length === targets.length}>{help ? L("换一个", "ANOTHER") : L("? 求助", "? HELP")}</button>}
        <button className="btn ghost" onClick={onSetup}>{L("设置", "SETUP")}</button></>} />
      <div className="hud">
        <div className="hud-item"><b>{found.length}</b>/{targets.length}<small>{L("完成", "FOUND")}</small></div>
        <div className="hud-item"><b>{pct.toFixed(1)}%</b><small>{L("进度", "PROGRESS")}</small></div>
        <div className="hud-item"><b>{targets.length - found.length}</b><small>{L("剩余", "LEFT")}</small></div>
        <div className={`hud-item ${remaining !== null && remaining < 30000 ? "warn" : ""}`}><b>{clock(remaining ?? elapsed)}</b><small>{remaining !== null ? L("剩余时间", "TIME LEFT") : L("耗时", "ELAPSED")}</small></div>
        <div className="hud-item"><b>{combo.combo}</b><small>{L("连击", "COMBO")}</small></div>
        <div className="progress"><i style={{ width: pct + "%" }} /></div>
      </div>
      <div className="map-area">
        <MapView fitTo={fitTo} rotate={ROT[cfg.map]} apiRef={api} ariaLabel={L("地图", "Map")}>
          {ctx => <DomLayer ctx={ctx} world={world} targetSet={targetSet} found={foundSet} recent={recent} missed={missedSet} noBorders={cfg.noBorders} hint={help?.id} />}
        </MapView>
        <ComboBanner banner={combo.banner} combo={combo.combo} />
        {paused && <div className="pause-overlay" role="dialog" aria-label={L("已暂停", "Paused")}>
          <div className="pause-title">{L("已暂停", "PAUSED")}</div>
          <div className="pause-sub">{found.length}/{targets.length} · {clock(remaining ?? elapsed)}</div>
          <button className="btn primary big" onClick={togglePause}>{L("继续", "RESUME")} ▸</button>
          <div className="fine">{L("计时已停止，地图暂时隐藏。按 Esc 继续。", "The clock is stopped and the map is hidden. Press Esc to resume.")}</div>
        </div>}
        {help && !paused && (() => {
          const c = BY_ID[help.id];
          const hs = helpHints(c, countries, isCap);
          const ans = isCap ? (lang === "zh" ? c.capitals[0].zh : c.capitals[0].en) : (lang === "zh" ? c.zh : c.en);
          return <div className="help-panel" role="dialog" aria-label={L("求助", "Help")}>
            <div className="help-head"><b>{L("求助 · 还没找到的目标", "HELP · ONE YOU HAVEN'T FOUND")}</b><button className="btn ghost sm" aria-label="close" onClick={() => setHelp(null)}>✕</button></div>
            <div className="help-body">
              <img className="help-flag" src={flagUrl(c.flag)} alt="" />
              <ul>{hs.map(h => <li key={h.k}>{lang === "zh" ? h.zh : h.en}</li>)}</ul>
            </div>
            <div className="help-foot">
              <span className="fine">{L("地图上闪烁的位置就是它。", "It's the blinking spot on the map.")}</span>
              {help.reveal ? <b className="help-ans" data-ans={help.id}>{ans}</b>
                : <button className="btn ghost sm" data-act="reveal" onClick={() => { setHelp({ ...help, reveal: true }); setReveals(r => r + 1); }}>{L("直接告诉我", "Tell me")}</button>}
            </div>
          </div>;
        })()}
        {overlay === "sweep" && <div className="sweep-overlay" role="alert"><div className="sweep-text">{L("一刀切！！", "ONE SWEEP!!")}</div><div className="sweep-sub">{clock(done?.ms || 0)} · {subs} {L("次提交", subs === 1 ? "submission" : "submissions")}</div></div>}
        {overlay === "win" && <div className="win-overlay" role="alert"><div className="win-text">{cfg.map === "WORLD" ? L("全球已征服", "WORLD CONQUERED") : L("全境点亮", "MAP SECURED")}</div></div>}
        {overlay?.startsWith("cont:") && <div className="cont-overlay">{L(CONT_NAMES[overlay.slice(5) as Cont][0] + " 已点亮", CONT_NAMES[overlay.slice(5) as Cont][1].toUpperCase() + " SECURED")}</div>}
        {cfg.map === "WORLD" && <div className="cont-progress">{CONTS.map(ct => { const all = countries.filter(c => c.cont === ct); const n = all.filter(c => foundSet.has(c.id)).length; return <div key={ct} className={n === all.length ? "done" : ""}><span>{L(CONT_NAMES[ct][0], CONT_NAMES[ct][1])}</span><b>{n}/{all.length}</b></div>; })}</div>}
      </div>
      <div className="answer-bar">
        <div className={`answer-box ${err ? "err" : ""}`} key={shake} data-shake={shake > 0 ? "1" : "0"}>
          <textarea ref={inputRef} value={input} rows={1} autoFocus disabled={!!done || paused} aria-label={isCap ? L("输入首都", "Type capitals") : L("输入国家", "Type countries")}
            placeholder={isCap ? L("输入首都名称，如：北京, Paris, 东京…  回车提交", "Type capitals, e.g. Beijing, Paris, Tokyo…  Enter to submit") : L("输入国家名称，如：中国, United States, 日本…  回车提交", "Type countries, e.g. China, United States, Japan…  Enter to submit")}
            onChange={e => { setInput(e.target.value); if (err) setErr(null); }}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
          <button className="btn primary" onClick={submit} disabled={!!done || paused}>{L("提交", "SUBMIT")}</button>
          {!done && <button className="btn ghost" onClick={() => finish(false, false)}>{L("放弃", "GIVE UP")}</button>}
        </div>
        <div className="answer-msg" aria-live="polite">{err || (recent.length ? "✔ " + recent.map(id => (isCap ? (lang === "zh" ? BY_ID[id].capitals[0].zh : BY_ID[id].capitals[0].en) + " → " : "") + (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en)).join("  ") : L("提示：Shift+Enter 换行，可粘贴整份名单。", "Tip: Shift+Enter for a new line; paste a whole list at once."))}</div>
      </div>
    </div>
  );
}

const DomLayer = React.memo(function DomLayer({ ctx, world, targetSet, found, recent, missed, noBorders, hint }: { ctx: MapCtx; world: WorldFeature[]; targetSet: Set<string>; found: Set<string>; recent: string[]; missed: Set<string>; noBorders: boolean; hint?: string }) {
  const paths = useMemo(() => world.map(f => ({ f, d: ctx.path(f.g) as string })), [ctx.key, world]);
  const r = 3.2 / ctx.k;
  return (
    <g className={`dom ${noBorders ? "nb" : ""}`}>
      {paths.map(({ f, d }) => {
        const isT = targetSet.has(f.id);
        const cls = !isT ? `ctx-${f.cat}` : found.has(f.id) ? (recent.includes(f.id) ? "lit fresh" : "lit") : missed.has(f.id) ? "missed" : f.id === hint ? "dark hinted" : "dark";
        return <path key={f.id + f.en} d={d} className={`cty ${cls}`} />;
      })}
      {paths.filter(({ f }) => targetSet.has(f.id) && BY_ID[f.id]?.tiny).map(({ f }) => {
        const p = ctx.proj(BY_ID[f.id].label); if (!p) return null;
        const st = found.has(f.id) ? "lit" : missed.has(f.id) ? "missed" : "dark";
        return (noBorders && st === "dark") ? null : <circle key={"m" + f.id} cx={p[0]} cy={p[1]} r={r} className={`tiny ${st}`} />;
      })}
      {hint && BY_ID[hint] && (() => { const p = ctx.proj(BY_ID[hint].label); return p ? <g className="hint-beacon"><circle cx={p[0]} cy={p[1]} r={9 / ctx.k} /><circle cx={p[0]} cy={p[1]} r={9 / ctx.k} className="ring" /></g> : null; })()}
      {recent.map(id => { const c = BY_ID[id]; const p = c && ctx.proj(c.label); return p ? <circle key={"rip" + id + found.size} cx={p[0]} cy={p[1]} r={4 / ctx.k} className="ripple" /> : null; })}
    </g>
  );
});
