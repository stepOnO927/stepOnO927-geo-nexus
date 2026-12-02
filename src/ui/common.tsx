import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSettings, useProfile, recordMatch, getProfile } from "../core/store";
import { rate, comboTriggered, comboTier } from "../core/rating";
import { sfx } from "../core/sound";
import { navigate } from "../router";

export function useLang() {
  const s = useSettings();
  const L = useCallback((zh: string, en: string) => (s.lang === "zh" ? zh : en), [s.lang]);
  return { L, lang: s.lang };
}

export function TopBar({ code, title, right }: { code: string; title: string; right?: React.ReactNode }) {
  const { L } = useLang();
  return (
    <header className="topbar">
      <button className="btn ghost" onClick={() => navigate("/")} aria-label={L("返回首页", "Back to home")}>‹ {L("基地", "BASE")}</button>
      <div className="tb-title"><span className="code">{code}</span> {title}</div>
      <div className="tb-right">{right}</div>
    </header>
  );
}

export function Stat({ label, value, accent }: { label: string; value: React.ReactNode; accent?: string }) {
  return <div className={`stat ${accent || ""}`}><div className="stat-v">{value}</div><div className="stat-l">{label}</div></div>;
}

/** Combo counter with exact-threshold banners. Duplicates don't call either fn. */
export function useCombo() {
  const [combo, setCombo] = useState(0);
  const [max, setMax] = useState(0);
  const [banner, setBanner] = useState<{ text: string; cls: string; n: number; key: number } | null>(null);
  const comboRef = useRef(0);
  const hit = useCallback((n = 1) => {
    const prev = comboRef.current, next = prev + n;
    comboRef.current = next; setCombo(next); setMax(m => Math.max(m, next));
    const tr = comboTriggered(prev, next);
    if (tr) { setBanner({ text: tr[1], cls: tr[2], n: tr[0], key: Date.now() }); sfx.combo([3, 5, 10, 20, 50, 100].indexOf(tr[0])); }
    return next;
  }, []);
  const miss = useCallback(() => { comboRef.current = 0; setCombo(0); }, []);
  const reset = useCallback(() => { comboRef.current = 0; setCombo(0); setMax(0); setBanner(null); }, []);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), 1600); return () => clearTimeout(t); }, [banner]);
  return { combo, max, hit, miss, reset, banner };
}

export function ComboBanner({ banner, combo }: { banner: ReturnType<typeof useCombo>["banner"]; combo: number }) {
  const tier = comboTier(combo);
  return (
    <div className="combo-zone" aria-live="polite">
      {combo >= 2 && <div className={`combo-count ${tier ? tier[2] : ""}`}>×{combo}</div>}
      {banner && <div key={banner.key} className={`combo-banner ${banner.cls}`}><span>{banner.text}</span><small>{banner.n} COMBO</small></div>}
    </div>
  );
}

export function useTimer(running: boolean) {
  const [ms, setMs] = useState(0);
  const start = useRef(0), acc = useRef(0);
  useEffect(() => {
    if (!running) { acc.current = ms; return; }
    start.current = performance.now();
    const id = setInterval(() => setMs(acc.current + performance.now() - start.current), 100);
    return () => clearInterval(id);
  }, [running]);
  const reset = () => { acc.current = 0; setMs(0); start.current = performance.now(); };
  return { ms, reset };
}
export const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export interface ResultData {
  mode: string; modeLabel: string; norm: number; score: string; xp: number;
  stats: [string, React.ReactNode][]; bestKey?: string; bestVal?: number; higherIsBetter?: boolean;
  review?: React.ReactNode; extra?: React.ReactNode;
}
/** Shared results screen. Records the match exactly once. */
export function Results({ data, onRetry }: { data: ResultData; onRetry: () => void }) {
  const { L } = useLang();
  const r = rate(data.norm);
  const recorded = useRef(false);
  const [isBest, setIsBest] = useState(false);
  const [prevBest] = useState(() => getProfile().bestRaw[data.bestKey || data.mode]);
  useEffect(() => {
    if (recorded.current) return; recorded.current = true;
    const b = recordMatch({ mode: data.mode, label: data.modeLabel, norm: data.norm, score: data.score, grade: r.grade, xp: data.xp, bestKey: data.bestKey, bestVal: data.bestVal, higherIsBetter: data.higherIsBetter });
    setIsBest(b && prevBest !== undefined);
    if (data.norm >= 0.5) sfx.victory();
  }, []);
  return (
    <div className="results">
      <div className="res-head">
        <div className={`grade ${r.cls}`}><span>{r.grade}</span></div>
        <div>
          <div className="res-title">{r.title}</div>
          <div className="res-mode">{data.modeLabel}</div>
          <div className="res-score">{data.score}</div>
          <div className="res-norm">{L("标准化成绩", "Normalised")} {(Math.round(data.norm * 1000) / 10).toFixed(1)}% · +{Math.round(data.xp)} XP</div>
          {isBest && <div className="res-best">★ {L("新个人纪录", "NEW PERSONAL BEST")}</div>}
          {!isBest && prevBest && <div className="res-prev">{L("个人纪录", "Personal best")}: {prevBest}</div>}
        </div>
      </div>
      <div className="stats-grid">{data.stats.map(([l, v]) => <Stat key={l} label={l} value={v} />)}</div>
      {data.extra}
      <div className="res-actions">
        <NextButton onClick={onRetry} delay={700}>{L("再来一局", "PLAY AGAIN")}</NextButton>
        <button className="btn" onClick={() => navigate("/")}>{L("返回基地", "BACK TO BASE")}</button>
      </div>
      {data.review && <section className="review"><h3>{L("回顾", "REVIEW")}</h3>{data.review}</section>}
    </div>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      <div className="seg-label">{label}</div>
      <div className="seg-opts">
        {options.map(([v, l]) => (
          <button key={String(v)} role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => { sfx.click(); onChange(v); }}>{l}</button>
        ))}
      </div>
    </div>
  );
}

/** Four-choice answer grid with 1–4 keyboard shortcuts. */
export function Choices({ options, onPick, state, disabled }: { options: { id: string; label: React.ReactNode }[]; onPick: (id: string) => void; state?: { picked?: string; correct?: string }; disabled?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (disabled || (e.target as HTMLElement)?.tagName === "INPUT") return;
      const i = ["1", "2", "3", "4", "5", "6"].indexOf(e.key);
      if (i >= 0 && options[i]) onPick(options[i].id);
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [options, onPick, disabled]);
  return (
    <div className={`choices ${options.length > 4 ? "six" : ""}`}>
      {options.map((o, i) => {
        const cls = state?.correct === o.id ? "ok" : state?.picked === o.id ? "bad" : "";
        return <button key={o.id} className={`choice ${cls}`} disabled={disabled} onClick={() => onPick(o.id)}><kbd>{i + 1}</kbd>{o.label}</button>;
      })}
    </div>
  );
}

export function Loading() { const { L } = useLang(); return <div className="loading"><div className="radar-sm" />{L("正在建立卫星链路…", "Establishing satellite uplink…")}</div>; }

export const ProfileBadge = () => { const p = useProfile(); return <span>{p.xp}</span>; };

/**
 * "Next" button that ignores activation for a short moment after it appears and
 * only then takes focus. Prevents the Enter key that submitted an answer from
 * also activating this button and skipping the result.
 */
export function NextButton({ onClick, children, className = "btn primary", delay = 450 }: { onClick: () => void; children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [armed, setArmed] = useState(false);
  useEffect(() => { const t = setTimeout(() => { setArmed(true); ref.current?.focus(); }, delay); return () => clearTimeout(t); }, []);
  return <button ref={ref} className={className} aria-disabled={!armed} onClick={() => armed && onClick()}>{children}</button>;
}
