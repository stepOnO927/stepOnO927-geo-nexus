import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapView, type MapCtx } from "../../ui/MapView";
import { useLang, Loading } from "../../ui/common";
import { flagUrl, BY_ID } from "../../core/data";
import { prepare, containsPoint, nearestToTerritory, type LonLat, type PreparedGeom } from "../../core/geo";
import { makeRng, mulberry32, type Rng } from "../../core/rng";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { loadBank, loadAdmin1, type Bank } from "../bank";
import { makeQ, grade, indexes, TYPE_INFO, fmtLL, type Q, type QType, type Resp, type Grade, type Tx } from "../questions";
import { recordAnswer } from "../store";

export interface RunSpec { types: QType[]; diff: number; count: number; seed?: number; timeSec?: number; lives?: number; hints?: boolean; borders?: boolean; fixed?: Q[] }
export interface Answered { q: Q; g: Grade; ms: number; limitMs?: number; resp: Resp }

export function useBank(needAdmin = false) {
  const [b, setB] = useState<Bank | null>(null);
  useEffect(() => { loadBank().then(async x => { if (needAdmin) await loadAdmin1(x); setB({ ...x }); }); }, []);
  return b;
}
/** Deterministic question list from a spec (same seed → same questions for everyone). */
export function buildQuestions(b: Bank, spec: RunSpec): Q[] {
  if (spec.fixed) return spec.fixed;
  const rng: Rng = spec.seed !== undefined ? mulberry32(spec.seed) : makeRng();
  const out: Q[] = []; const seen = new Set<string>();
  for (let i = 0; out.length < spec.count && i < spec.count * 6; i++) {
    const t = spec.types[Math.floor(rng() * spec.types.length)];
    const q = makeQ(t, b, rng, spec.diff); const key = q.type + ":" + (q.answer || q.prompt[1]);
    if (seen.has(key)) continue; seen.add(key); out.push(q);
  }
  return out;
}

/** Runs a list of questions; calls onDone with every graded answer. Optional lives and per-question timer. */
export function Runner({ bank, spec, onDone, head, onAnswer }: { bank: Bank; spec: RunSpec; onDone: (a: Answered[]) => void; head?: React.ReactNode; onAnswer?: (a: Answered, all: Answered[]) => void }) {
  const { L, lang } = useLang();
  const [qs, setQs] = useState<Q[]>(() => buildQuestions(bank, spec));
  /** An online image (coat of arms, satellite) failed to load: swap in a question that needs no network. */
  const broken = () => { if (last) return; const pool = spec.types.filter(t => t !== "coa" && t !== "sat"); const t = pool.length ? pool[Math.floor(Math.random() * pool.length)] : "flag"; const n = makeQ(t, bank, makeRng(), q.diff); setQs(x => x.map((y, k) => (k === i ? n : y))); };
  const [i, setI] = useState(0);
  const [done, setDone] = useState<Answered[]>([]);
  const [last, setLast] = useState<Answered | null>(null);
  const [lives, setLives] = useState(spec.lives ?? Infinity);
  const t0 = useRef(performance.now());
  const [now, setNow] = useState(0);
  const q = qs[i];
  useEffect(() => { t0.current = performance.now(); }, [i]);
  useEffect(() => { if (!spec.timeSec || last) return; const id = setInterval(() => setNow(performance.now()), 200); return () => clearInterval(id); }, [i, last]);
  const left = spec.timeSec ? Math.max(0, spec.timeSec * 1000 - (now - t0.current)) : Infinity;
  useEffect(() => { if (spec.timeSec && left <= 0 && !last && q) submit({}); }, [left]);
  function submit(r: Resp) {
    if (last || !q) return;
    const ms = performance.now() - t0.current; const g = grade(bank, q, { ...r, timeMs: ms });
    const a: Answered = { q, g, ms, limitMs: (spec.timeSec || 20) * 1000, resp: r };
    recordAnswer(q, g.ok, r.pick || (r.text ? indexes(bank).country.lookup(r.text) : undefined));
    g.ok ? sfx.correct() : sfx.wrong();
    if (g.ok && g.score >= 0.99) { const el = document.querySelector(".cl-q"); if (el) { const b = el.getBoundingClientRect(); fx.pop(b.left + b.width / 2, b.top + 40, 14); } }
    const all = [...done, a]; setDone(all); setLast(a); onAnswer?.(a, all);
    if (!g.ok && Number.isFinite(lives)) setLives(l => l - 1);
  }
  function next() {
    const all = done; const out = !Number.isFinite(lives) ? false : lives <= 0;
    if (i + 1 >= qs.length || out) { onDone(all); return; }
    setLast(null); setI(i + 1);
  }
  useEffect(() => { const k = (e: KeyboardEvent) => { if (last && e.key === "Enter") { e.preventDefault(); next(); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  if (!q) return <Loading />;
  const T = (t: Tx) => (lang === "zh" ? t[0] : t[1]);
  return (
    <div className="cl-run">
      <div className="cl-hud">
        {head}
        <span className="cl-chip">{i + 1}/{qs.length}</span>
        <span className="cl-chip type">{lang === "zh" ? TYPE_INFO[q.type].zh : TYPE_INFO[q.type].en} · D{q.diff}</span>
        {Number.isFinite(lives) && <span className="cl-chip">{"♥".repeat(Math.max(0, lives as number))}<span className="dim">{"♡".repeat(Math.max(0, (spec.lives || 0) - (lives as number)))}</span></span>}
        {spec.timeSec ? <span className={`cl-chip ${left < 5000 ? "warn" : ""}`}>⏱ {(left / 1000).toFixed(0)}s</span> : null}
        <span className="cl-chip">✔ {done.filter(a => a.g.ok).length}</span>
      </div>
      <div className="cl-q" key={i}>
        <h2 className="cl-prompt">{T(q.prompt)}</h2>
        <QuestionView key={i + ":" + q.type + q.answer} bank={bank} q={q} onBroken={broken} borders={spec.borders !== false} hints={spec.hints !== false} locked={!!last} onSubmit={submit} result={last} />
        {last && <div className={`cl-feedback ${last.g.ok ? "ok" : "bad"}`}>
          <b>{last.g.ok ? (last.g.score >= 0.99 ? L("正确！", "Correct!") : L(`部分正确 ${(last.g.score * 100).toFixed(0)}%`, `Partly right ${(last.g.score * 100).toFixed(0)}%`)) : L("不对", "Not quite")}</b>
          {last.g.note && <span> · {T(last.g.note)}</span>}
          <p>{T(q.explain)}</p>
          <small className="dim">{L("来源：", "Source: ")}{bank.sources.find(s => s.k === q.src)?.src}{bank.sources.find(s => s.k === q.src)?.year ? ` · ${bank.sources.find(s => s.k === q.src)?.year}` : ""}</small>
          <div><button className="btn primary" onClick={next} autoFocus>{i + 1 >= qs.length || (Number.isFinite(lives) && lives <= 0) ? L("结算", "Finish") : L("下一题", "Next")} ▸</button></div>
        </div>}
      </div>
    </div>
  );
}

// ---------------- question views ----------------
export function QuestionView({ bank, q, borders, hints, locked, onSubmit, result, onBroken }: { bank: Bank; q: Q; borders: boolean; hints: boolean; locked: boolean; onSubmit: (r: Resp) => void; result: Answered | null; onBroken?: () => void }) {
  const [reveal, setReveal] = useState(0);
  const [memo, setMemo] = useState(!!q.memory);
  useEffect(() => { if (!q.memory) return; const t = setTimeout(() => setMemo(false), q.memory.ms); return () => clearTimeout(t); }, []);
  const vis = memo ? q.visual : q.memory ? { k: "text" as const } : q.visual;
  return <>
    {q.kind !== "sweep" && q.kind !== "route" && vis.k !== "text" && <div className="cl-visual"><Visual bank={bank} v={vis} borders={borders} reveal={reveal} answer={locked ? q.answer : undefined} onBroken={onBroken} /></div>}
    {q.type === "slice" && !locked && hints && <button className="btn ghost" onClick={() => setReveal(r => Math.min(3, r + 1))} disabled={reveal >= 3}>🔍 {reveal >= 3 ? "MAX" : `+1 (${reveal}/3)`}</button>}
    {memo && <MemoCountdown ms={q.memory!.ms} />}
    {!memo && <>
      {q.kind === "pick" && <PickView q={q} locked={locked} onPick={id => onSubmit({ pick: id, hints: reveal })} result={result} />}
      {q.kind === "type" && <TypeView bank={bank} q={q} locked={locked} onText={t => onSubmit({ text: t })} />}
      {q.kind === "latlon" && <LatLonView q={q} locked={locked} onLL={ll => onSubmit({ ll })} />}
      {q.kind === "order" && <OrderView q={q} locked={locked} onOrder={o => onSubmit({ order: o })} />}
      {q.kind === "sweep" && <SweepView bank={bank} q={q} borders={borders} locked={locked} onDone={(found, errors) => onSubmit({ found, errors })} />}
      {q.kind === "route" && <RouteView bank={bank} q={q} locked={locked} onDone={path => onSubmit({ path })} />}
    </>}
  </>;
}
function MemoCountdown({ ms }: { ms: number }) {
  const [t, setT] = useState(ms); useEffect(() => { const s = performance.now(); const id = setInterval(() => setT(Math.max(0, ms - (performance.now() - s))), 100); return () => clearInterval(id); }, []);
  return <div className="cl-memo"><div className="bar"><i style={{ width: `${(t / ms) * 100}%` }} /></div></div>;
}
function PickView({ q, locked, onPick, result }: { q: Q; locked: boolean; onPick: (id: string) => void; result: Answered | null }) {
  const { lang } = useLang();
  useEffect(() => { const k = (e: KeyboardEvent) => { if (locked) return; const n = +e.key; if (n >= 1 && n <= (q.options?.length || 0)) onPick(q.options![n - 1].id); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  return <div className={`cl-opts ${q.options?.some(o => o.flag) ? "flags" : ""}`}>{q.options!.map((o, k) => {
    const st = locked ? (o.id === q.answer ? "right" : o.id === result?.resp.pick ? "wrong" : "") : "";
    return <button key={o.id} className={`cl-opt ${st}`} disabled={locked} onClick={() => onPick(o.id)} data-opt={o.id}>
      <kbd>{k + 1}</kbd>{o.flag && <img src={flagUrl(o.flag)} alt="" />}{(o.label[0] || o.label[1]) && <span>{lang === "zh" ? o.label[0] : o.label[1]}</span>}</button>;
  })}</div>;
}
function TypeView({ bank, q, locked, onText }: { bank: Bank; q: Q; locked: boolean; onText: (t: string) => void }) {
  const { L } = useLang(); const [t, setT] = useState(""); void bank;
  return <form className="cl-type" onSubmit={e => { e.preventDefault(); if (!locked && t.trim()) onText(t); }}>
    <input autoFocus value={t} onChange={e => setT(e.target.value)} disabled={locked} placeholder={L("输入名称（中文或英文）", "Type the name (Chinese or English)")} aria-label="answer" />
    <button className="btn primary" disabled={locked || !t.trim()}>{L("提交", "Submit")}</button>
  </form>;
}
function LatLonView({ q, locked, onLL }: { q: Q; locked: boolean; onLL: (ll: LonLat) => void }) {
  const { L } = useLang(); const [lat, setLat] = useState(""); const [lon, setLon] = useState(""); const [ns, setNs] = useState<"N" | "S">("N"); const [ew, setEw] = useState<"E" | "W">("E");
  const ok = lat !== "" && lon !== "" && isFinite(+lat) && isFinite(+lon) && Math.abs(+lat) <= 90 && Math.abs(+lon) <= 180;
  void q;
  return <form className="cl-latlon" onSubmit={e => { e.preventDefault(); if (ok && !locked) onLL([(ew === "W" ? -1 : 1) * Math.abs(+lon), (ns === "S" ? -1 : 1) * Math.abs(+lat)]); }}>
    <label>{L("纬度", "Latitude")} <input inputMode="decimal" value={lat} onChange={e => setLat(e.target.value)} disabled={locked} aria-label="latitude" />°</label>
    <button type="button" className="btn ghost" onClick={() => setNs(ns === "N" ? "S" : "N")}>{ns}</button>
    <label>{L("经度", "Longitude")} <input inputMode="decimal" value={lon} onChange={e => setLon(e.target.value)} disabled={locked} aria-label="longitude" />°</label>
    <button type="button" className="btn ghost" onClick={() => setEw(ew === "E" ? "W" : "E")}>{ew}</button>
    <button className="btn primary" disabled={!ok || locked}>{L("提交", "Submit")}</button>
  </form>;
}
function OrderView({ q, locked, onOrder }: { q: Q; locked: boolean; onOrder: (o: string[]) => void }) {
  const { L, lang } = useLang(); const o = q.order!;
  const [list, setList] = useState(o.ids);
  const mv = (k: number, d: number) => { const n = [...list]; const j = k + d; if (j < 0 || j >= n.length) return; [n[k], n[j]] = [n[j], n[k]]; setList(n); };
  return <div className="cl-order">
    <ol>{list.map((id, k) => { const ix = o.ids.indexOf(id); return <li key={id} data-id={id}><span>{lang === "zh" ? o.labels[ix][0] : o.labels[ix][1]}</span>
      {locked ? <b className="dim">{fmtVal(o.unit[1], o.values[ix])}</b> : <><button className="btn ghost sm" onClick={() => mv(k, -1)} aria-label="up">▲</button><button className="btn ghost sm" onClick={() => mv(k, 1)} aria-label="down">▼</button></>}</li>; })}</ol>
    <button className="btn primary" disabled={locked} onClick={() => onOrder(list)}>{L("确认顺序", "Confirm order")}</button>
  </div>;
}
const fmtVal = (u: string, v: number) => (u === "population" ? `${(v / 1e6).toFixed(1)}M` : u === "area" ? `${Math.round(v).toLocaleString()} km²` : u === "GDP per capita" ? `$${Math.round(v).toLocaleString()}` : u === "latitude" ? `${v.toFixed(1)}°` : String(v));

// ---------------- map helpers ----------------
const PREP = new Map<string, PreparedGeom>();
function prep(b: Bank, id: string) { let p = PREP.get(id); if (!p && b.feat[id]) { p = prepare(b.feat[id].g); PREP.set(id, p); } return p; }
export function hitCountry(b: Bank, ll: LonLat, scope: string[]): string | null {
  let best: string | null = null, bestKm = 60;
  for (const id of scope) { const p = prep(b, id); if (!p) continue; if (containsPoint(p, ll)) return id; const n = nearestToTerritory(p, ll); if (n.km < bestKm) { bestKm = n.km; best = id; } }
  return best;
}
const fc = (b: Bank, ids: string[]) => ({ type: "FeatureCollection", features: ids.filter(id => b.feat[id]).map(id => ({ type: "Feature", geometry: b.feat[id].g, properties: {} })) });
const SPHERE = { type: "Sphere" };

function WorldLayer({ ctx, b, lit, dim, borders, labels, litCls = "lit" }: { ctx: MapCtx; b: Bank; lit: string[]; dim?: string[]; borders: boolean; labels?: boolean; litCls?: string }) {
  const { lang } = useLang();
  const ds = useMemo(() => b.world.map(f => ({ id: f.id, d: ctx.path(f.g) as string })), [ctx.key]);
  return <g className={borders ? "" : "noborders"}>
    <path d={ctx.path(SPHERE)} className="sphere" />
    {ds.map(f => <path key={f.id} d={f.d} className={`cty ${lit.includes(f.id) ? litCls : dim?.includes(f.id) ? "missed" : "dark"}`} />)}
    {labels && lit.map(id => { const c = BY_ID[id] || b.meta.countries.find(x => x.id === id); const p = c && ctx.proj(c.label); return p ? <text key={id} x={p[0]} y={p[1]} className="cl-label" style={{ fontSize: 12 / ctx.k }}>{lang === "zh" ? c.zh : c.en}</text> : null; })}
  </g>;
}
function Visual({ bank: b, v, borders, reveal, answer, onBroken }: { bank: Bank; v: Q["visual"]; borders: boolean; reveal: number; answer?: string; onBroken?: () => void }) {
  switch (v.k) {
    case "img": return <OnlineImg v={v} onBroken={onBroken} showLink={answer !== undefined} />;
    case "flag": return <img className="cl-flag" src={flagUrl(v.flag)} alt="flag" />;
    case "flags": return null;
    case "coords": return <div className="cl-coords"><b>{fmtLL(v.ll)}</b><GlobeDot ll={v.ll} /></div>;
    case "shape": case "slice": { const g = b.feat[v.id]?.g; if (!g) return null; return <div className="cl-shape"><MapView fitTo={g} rotate={[-(b.meta.countries.find(c => c.id === v.id)?.label[0] || 0), 0]} maxZoom={4}>{ctx => <SliceLayer ctx={ctx} g={g} slice={v.k === "slice" ? { seed: v.seed, reveal: answer ? 9 : reveal } : null} />}</MapView></div>; }
    case "map": { const fit = v.zoom ? fc(b, v.zoom) : SPHERE; return <div className="cl-map"><MapView fitTo={fit}>{ctx => <g><WorldLayer ctx={ctx} b={b} lit={v.ids} borders={borders} labels={v.labels} />{v.ids.length === 1 && (() => { const c = b.meta.countries.find(x => x.id === v.ids[0]); const p = c && c.area < 60000 && ctx.proj(c.label); return p ? <circle cx={p[0]} cy={p[1]} r={14} className="cl-ring" /> : null; })()}</g>}</MapView></div>; }
    case "admin": { const list = b.admin1?.[v.country] || []; const fit = { type: "FeatureCollection", features: list.map(u => ({ type: "Feature", geometry: u.g, properties: {} })) };
      return <div className="cl-map"><MapView fitTo={fit} rotate={[-(b.meta.countries.find(c => c.id === v.country)?.label[0] || 0), 0]}>{ctx => <g><path d={ctx.path(SPHERE)} className="sphere" />{list.map(u => <path key={u.id} d={ctx.path(u.g)} className={`cty ${u.id === v.id ? "lit" : "dark"}`} />)}</g>}</MapView></div>; }
    case "hist": { const p = b.hist.find(x => x.id === v.polity)!; return <div className="cl-map"><MapView fitTo={p.g}>{ctx => <g><WorldLayer ctx={ctx} b={b} lit={[]} borders={false} /><path d={ctx.path(p.g)} className="cl-hist" /></g>}</MapView></div>; }
    case "border": return <div className="cl-map"><MapView fitTo={fc(b, [v.a, v.b])}>{ctx => <BorderLayer ctx={ctx} b={b} a={v.a} c={v.b} reveal={!!answer} />}</MapView></div>;
    default: return null;
  }
}
/** Remote image with loading state, credit line and a fallback when the network or the host is unavailable. */
export function OnlineImg({ v, onBroken, showLink = true }: { v: Extract<Q["visual"], { k: "img" }>; onBroken?: () => void; showLink?: boolean }) {
  const { L, lang } = useLang(); const [st, setSt] = useState<"load" | "ok" | "err">("load");
  useEffect(() => { setSt("load"); const t = setTimeout(() => setSt(s => (s === "load" ? "err" : s)), 15000); return () => clearTimeout(t); }, [v.url]);
  return <figure className={`cl-img ${v.night ? "night" : ""} ${st}`} style={{ ["--r" as any]: v.ratio }}>
    <img hidden={st === "err"} src={v.url} alt={lang === "zh" ? v.alt[0] : v.alt[1]} referrerPolicy="no-referrer" onLoad={() => setSt("ok")} onError={() => setSt("err")} />
    {st === "load" && <div className="cl-img-load">{L("正在从网络加载图像…", "Loading image…")}</div>}
    {st === "err" && <div className="cl-img-err">{L("图像没能加载（需要联网访问 Wikimedia / NASA）。", "The image could not load (needs access to Wikimedia / NASA).")}{onBroken && <button className="btn" onClick={onBroken}>{L("换一道不需要联网的题", "Swap for an offline question")}</button>}</div>}
    <figcaption>{lang === "zh" ? v.credit[0] : v.credit[1]}{showLink ? <> · <a href={v.link} target="_blank" rel="noopener noreferrer">{L("文件页 / 许可", "File page / licence")}</a></> : <span className="dim"> · {L("作答后显示文件链接", "file link shown after answering")}</span>}</figcaption>
  </figure>;
}
function GlobeDot({ ll }: { ll: LonLat }) {
  // tiny equirectangular locator with a graticule (no country shapes — the point is to read the numbers)
  const x = ((ll[0] + 180) / 360) * 200, y = ((90 - ll[1]) / 180) * 100;
  return <svg viewBox="0 0 200 100" className="cl-grat">{[-60, -30, 0, 30, 60].map(l => <line key={l} x1="0" x2="200" y1={(90 - l) / 1.8} y2={(90 - l) / 1.8} className={l === 0 ? "eq" : ""} />)}{[-120, -60, 0, 60, 120].map(l => <line key={l} y1="0" y2="100" x1={(l + 180) / 1.8} x2={(l + 180) / 1.8} className={l === 0 ? "eq" : ""} />)}<circle cx={x} cy={y} r="3" /></svg>;
}
function SliceLayer({ ctx, g, slice }: { ctx: MapCtx; g: any; slice: { seed: number; reveal: number } | null }) {
  const d = ctx.path(g) as string; const [[x0, y0], [x1, y1]] = ctx.path.bounds(g);
  const id = useMemo(() => "sl" + Math.random().toString(36).slice(2), []);
  if (!slice) return <path d={d} className="cl-sil" />;
  const r = mulberry32(slice.seed); const cx = x0 + (x1 - x0) * (0.3 + r() * 0.4), cy = y0 + (y1 - y0) * (0.3 + r() * 0.4);
  const rad = Math.max(x1 - x0, y1 - y0) * (0.18 + slice.reveal * 0.16);
  return <g><defs><clipPath id={id}><circle cx={cx} cy={cy} r={rad} /></clipPath></defs><path d={d} className="cl-sil ghost" /><path d={d} className="cl-sil" clipPath={`url(#${id})`} /><circle cx={cx} cy={cy} r={rad} className="cl-lens" /></g>;
}
/** Draw only the shared border between two neighbours (vertices both outlines have in common). */
function BorderLayer({ ctx, b, a, c, reveal }: { ctx: MapCtx; b: Bank; a: string; c: string; reveal: boolean }) {
  const segs = useMemo(() => sharedBorder(b, a, c), [a, c]);
  return <g><path d={ctx.path(SPHERE)} className="sphere" />
    {reveal && [a, c].map(id => <path key={id} d={ctx.path(b.feat[id].g)} className="cty lit" />)}
    {segs.map((s, k) => <path key={k} d={ctx.path({ type: "LineString", coordinates: s })} className="cl-border" />)}</g>;
}
export function sharedBorder(b: Bank, a: string, c: string): LonLat[][] {
  const A = b.feat[a]?.g, C = b.feat[c]?.g; if (!A || !C) return [];
  const key = (p: number[]) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const set = new Set<string>(); for (const poly of C.coordinates) for (const ring of poly) for (const p of ring) set.add(key(p));
  const out: LonLat[][] = [];
  for (const poly of A.coordinates) for (const ring of poly) { let cur: LonLat[] = []; for (const p of ring) { if (set.has(key(p))) cur.push([p[0], p[1]]); else { if (cur.length > 1) out.push(cur); cur = []; } } if (cur.length > 1) out.push(cur); }
  return out;
}

function SweepView({ bank: b, q, borders, locked, onDone }: { bank: Bank; q: Q; borders: boolean; locked: boolean; onDone: (found: string[], errors: number) => void }) {
  const { L } = useLang(); const s = q.sweep!;
  const [found, setFound] = useState<string[]>([]); const [miss, setMiss] = useState<string[]>([]);
  const fit = useMemo(() => (q.visual.k === "map" && q.visual.zoom ? fc(b, q.visual.zoom) : SPHERE), []);
  useEffect(() => { if (locked) return; if (found.length === s.valid.length || miss.length >= s.lives) onDone(found, miss.length); }, [found, miss]);
  function pick(ll: LonLat) {
    if (locked) return; const id = hitCountry(b, ll, s.scope); if (!id || found.includes(id) || miss.includes(id)) return;
    if (s.valid.includes(id)) { setFound(f => [...f, id]); sfx.correct(); } else { setMiss(m => [...m, id]); sfx.wrong(); }
  }
  return <>
    <div className="cl-map tall"><MapView fitTo={fit} onPick={pick}>{ctx => <WorldLayer ctx={ctx} b={b} lit={locked ? s.valid : found} dim={miss} borders={borders} litCls={locked ? "lit" : "lit fresh"} />}</MapView></div>
    <div className="row center"><span className="cl-chip">✔ {found.length}/{s.valid.length}</span><span className="cl-chip warn">✖ {miss.length}/{s.lives}</span>
      {!locked && <button className="btn" onClick={() => onDone(found, miss.length)}>{L("交卷", "Hand in")}</button>}</div>
  </>;
}
function RouteView({ bank: b, q, locked, onDone }: { bank: Bank; q: Q; locked: boolean; onDone: (path: string[]) => void }) {
  const { L, lang } = useLang(); const R = q.route!; const [path, setPath] = useState<string[]>([]); const [t, setT] = useState(""); const [err, setErr] = useState("");
  const cur = path.length ? path[path.length - 1] : R.from; const M = (id: string) => b.meta.countries.find(c => c.id === id)!;
  function add(e: React.FormEvent) {
    e.preventDefault(); const id = indexes(b).country.lookup(t);
    if (!id) { setErr(L("不认识这个国家", "Unknown country")); return; }
    if (!M(cur).borders.includes(id)) { setErr(L(`${M(id).zh}与${M(cur).zh}不接壤`, `${M(id).en} does not border ${M(cur).en}`)); sfx.wrong(); return; }
    const np = [...path, id]; setPath(np); setT(""); setErr(""); sfx.click();
    if (id === R.to) onDone(np);
  }
  const lit = [R.from, ...path, R.to];
  return <>
    <div className="cl-map"><MapView fitTo={fc(b, lit)}>{ctx => <WorldLayer ctx={ctx} b={b} lit={lit} borders labels />}</MapView></div>
    <div className="cl-route">{[R.from, ...path].map((id, k) => <span key={k} className="cl-chip">{lang === "zh" ? M(id).zh : M(id).en}</span>)}<span className="dim">→ … → {lang === "zh" ? M(R.to).zh : M(R.to).en}</span></div>
    {!locked && <form className="cl-type" onSubmit={add}><input autoFocus value={t} onChange={e => setT(e.target.value)} placeholder={L(`${M(cur).zh}的下一个邻国`, `next neighbour of ${M(cur).en}`)} />
      <button className="btn primary">{L("前进", "Go")}</button>{path.length > 0 && <button type="button" className="btn ghost" onClick={() => setPath(path.slice(0, -1))}>{L("退一步", "Back")}</button>}
      <button type="button" className="btn ghost" onClick={() => onDone(path)}>{L("放弃", "Give up")}</button></form>}
    {err && <p className="cl-err">{err}</p>}
  </>;
}
