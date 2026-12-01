import React, { useEffect, useMemo, useRef, useState } from "react";
import { TopBar, useLang, useCombo, ComboBanner, Results, Seg, Choices, Stat, type ResultData } from "../ui/common";
import { META, BY_ID, flagUrl } from "../core/data";
import { makeRng, shuffle } from "../core/rng";
import { speedScoreTenths, fmt1 } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { recordItem, getProfile } from "../core/store";
import { checkCounters } from "../core/achievements";
import { distractors, brief, similarOf } from "./quiz";

type Bank = "1" | "2" | "3" | "4" | "5" | "WORLD" | "TERR" | "IDENT" | "REVIEW";
const LEVELS: Record<string, [string, string]> = { "1": ["新兵", "RECRUIT"], "2": ["侦察员", "SCOUT"], "3": ["专家", "SPECIALIST"], "4": ["精英", "ELITE"], "5": ["大师", "MASTER"], WORLD: ["世界旗帜", "WORLD FLAGS"], TERR: ["地区与领地", "TERRITORIES"], IDENT: ["相似旗帜", "IDENTICAL"], REVIEW: ["智能复习", "REVIEW"] };

interface Item { id: string; flag: string; en: string; zh: string; terr?: boolean }
interface Q { item: Item; options: Item[] }
interface Ans { q: Q; picked: string; ok: boolean; ms: number; pts: number }

function itemOf(id: string): Item {
  const c = BY_ID[id]; if (c) return { id, flag: c.flag, en: c.en, zh: c.zh };
  const t = META!.territories.find(t => t.id === id)!; return { id, flag: t.flag, en: t.en, zh: t.zh, terr: true };
}

function buildPool(bank: Bank, reviewIds?: string[]): string[] {
  const cs = META!.countries;
  switch (bank) {
    case "1": case "2": case "3": case "4": return cs.filter(c => c.tier === +bank).map(c => c.id);
    case "5": case "IDENT": return [...new Set(META!.similar.flat())];
    case "WORLD": return cs.map(c => c.id);
    case "TERR": return META!.territories.map(t => t.id);
    case "REVIEW": return (reviewIds || []).filter(id => BY_ID[id]);
  }
}

export default function Flags({ pool }: { pool?: string }) {
  const { L, lang } = useLang();
  const reviewIds = pool ? pool.split(",") : undefined;
  const [bank, setBank] = useState<Bank>(reviewIds ? "REVIEW" : "1");
  const [count, setCount] = useState(reviewIds ? Math.min(20, reviewIds.length) : 10);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(!!reviewIds);
  if (!playing) return (
    <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" />
      <div className="setup">
        <p className="lead">{L("识别旗帜，四选一。数字键 1–4 可快速作答。", "Identify the flag from four options. Keys 1–4 answer instantly.")}</p>
        <Seg label={L("难度", "DIFFICULTY")} value={bank} onChange={setBank} options={(["1", "2", "3", "4", "5"] as Bank[]).map(b => [b, `L0${b} ${L(...LEVELS[b])}`] as [Bank, string])} />
        <Seg label={L("专项题库", "SPECIAL BANKS")} value={bank} onChange={setBank} options={(["WORLD", "TERR", "IDENT"] as Bank[]).map(b => [b, L(...LEVELS[b])] as [Bank, string])} />
        <Seg label={L("题量", "QUESTIONS")} value={count} onChange={setCount} options={[[10, "10"], [20, "20"], [50, "50"], [0, L("无限（3次错误结束）", "Endless (3 strikes)")]]} />
        <button className="btn primary big" onClick={() => { setPlaying(true); setRun(r => r + 1); }}>{L("开始", "START")} ▸</button>
        <p className="fine">{L("题库规模：", "Pool size: ")}{buildPool(bank).length} · {L("旗帜来源：hampusborgos/country-flags（公有领域，依据各国法规绘制）。微型政体、历史旗帜、地区旗帜、国际组织题库尚未上线（需逐面核验来源）。", "Flags: hampusborgos/country-flags (public domain, drawn to national specs). Micronation, historical, regional and organisation banks are not live yet (each flag needs source verification).")}</p>
      </div>
    </div>
  );
  return <Game key={run} bank={bank} count={count} reviewIds={reviewIds} onRetry={() => setRun(r => r + 1)} />;
}

function Game({ bank, count, reviewIds, onRetry }: { bank: Bank; count: number; reviewIds?: string[]; onRetry: () => void }) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const order = useMemo(() => shuffle(buildPool(bank, reviewIds), rng), []);
  const endless = count === 0;
  const total = endless ? Infinity : Math.min(count, order.length * 3);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Ans[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const t0 = useRef(performance.now());
  const combo = useCombo();
  const [score, setScore] = useState(0);

  const q: Q | null = useMemo(() => {
    if (!order.length) return null;
    const id = order[i % order.length];
    const item = itemOf(id);
    let opts: string[];
    if (item.terr) opts = shuffle(META!.territories.map(t => t.id).filter(x => x !== id), rng).slice(0, 3);
    else if (bank === "5" || bank === "IDENT") opts = distractors(id, 3, rng, { lookalike: true, pool: META!.similar.flat() });
    else if (bank === "4") opts = distractors(id, 3, rng, { lookalike: true });
    else opts = distractors(id, 3, rng);
    return { item, options: shuffle([item, ...opts.map(itemOf)], rng) };
  }, [i]);
  useEffect(() => { t0.current = performance.now(); }, [i]);

  const wrongs = answers.filter(a => !a.ok).length;
  const over = !q || (endless ? wrongs >= 3 : answers.length >= total);

  function pick(id: string) {
    if (picked || !q || over) return;
    const ms = performance.now() - t0.current, ok = id === q.item.id;
    const pts = speedScoreTenths(ok, ms);
    setPicked(id);
    setScore(s => s + pts);
    if (!q.item.terr) recordItem("flag", q.item.id, ok);
    if (ok) { combo.hit(); sfx.correct(combo.combo); const el = document.querySelector(".flag-stage"); if (el) { const r = el.getBoundingClientRect(); fx.pop(r.left + r.width / 2, r.top + 10, 20); } }
    else { combo.miss(); sfx.wrong(); }
    setAnswers(a => [...a, { q, picked: id, ok, ms, pts }]);
    setTimeout(() => { setPicked(null); setI(n => n + 1); }, ok ? 650 : 1500);
  }
  useEffect(() => { if (over) checkCounters(); }, [over]);

  if (over && answers.length) {
    const correct = answers.filter(a => a.ok).length;
    const avg = answers.reduce((s, a) => s + a.ms, 0) / answers.length;
    const rd: ResultData = {
      mode: "flags", modeLabel: `${L("国旗情报", "Flag Intelligence")} · ${L(...LEVELS[bank])}${endless ? " · ∞" : ` · ${answers.length}`}`,
      norm: correct / answers.length, score: `${fmt1(score)} ${L("分", "pts")}`, xp: correct * 10 * (bank === "5" || bank === "IDENT" ? 2 : 1),
      bestKey: `flags:${bank}:${count}`, bestVal: score,
      stats: [[L("总分", "Score"), fmt1(score)], [L("正确率", "Accuracy"), ((correct / answers.length) * 100).toFixed(1) + "%"], [L("平均反应", "Avg reaction"), (avg / 1000).toFixed(2) + "s"], [L("最长连击", "Best streak"), combo.max], [L("难度", "Difficulty"), L(...LEVELS[bank])], [L("已识别旗帜", "Flags known"), Object.keys(getProfile().flagsSeen).length]],
      review: answers.some(a => !a.ok) ? <div className="flag-review">{answers.filter(a => !a.ok).map((a, k) => {
        const you = a.q.options.find(o => o.id === a.picked)!;
        const c = BY_ID[a.q.item.id];
        return <div key={k} className="fr-row">
          <figure><img src={flagUrl(a.q.item.flag)} alt="" /><figcaption className="ok">{lang === "zh" ? a.q.item.zh : a.q.item.en}</figcaption></figure>
          <span className="vs">≠</span>
          <figure><img src={flagUrl(you.flag)} alt="" /><figcaption className="bad">{L("你选了", "You picked")} {lang === "zh" ? you.zh : you.en}</figcaption></figure>
          <p>{c ? brief(c, lang) : ""}{c && similarOf(c.id).length ? <><br />{L("易混旗帜：", "Look-alikes: ")}{similarOf(c.id).map(x => lang === "zh" ? BY_ID[x].zh : BY_ID[x].en).join("、")}</> : null}</p>
        </div>;
      })}</div> : null,
    };
    return <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  if (!q) return <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" /><p className="setup">{L("题库为空。", "This pool is empty.")}</p></div>;
  return (
    <div className="screen game quiz">
      <TopBar code="02" title="FLAG INTELLIGENCE" right={<span className="tb-stat">{L(...LEVELS[bank])}</span>} />
      <div className="hud">
        <div className="hud-item"><b>{answers.length + 1}</b>{endless ? "" : `/${total}`}<small>{L("题", "Q")}</small></div>
        <div className="hud-item"><b>{fmt1(score)}</b><small>{L("分数", "SCORE")}</small></div>
        <div className="hud-item"><b>{combo.combo}</b><small>{L("连击", "STREAK")}</small></div>
        {endless && <div className="hud-item warn"><b>{"✕".repeat(wrongs)}{"·".repeat(3 - wrongs)}</b><small>{L("失误", "STRIKES")}</small></div>}
      </div>
      <div className="quiz-stage">
        <ComboBanner banner={combo.banner} combo={combo.combo} />
        <div className={`flag-stage ${picked ? (picked === q.item.id ? "ok" : "bad") : ""}`}><img key={q.item.flag + i} src={flagUrl(q.item.flag)} alt={L("待识别的旗帜", "Flag to identify")} /></div>
        <Choices options={q.options.map(o => ({ id: o.id, label: lang === "zh" ? o.zh : o.en }))} onPick={pick} state={picked ? { picked, correct: q.item.id } : undefined} disabled={!!picked} />
      </div>
    </div>
  );
}
