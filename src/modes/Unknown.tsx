import React, { useEffect, useMemo, useRef, useState } from "react";
import { TopBar, useLang, useCombo, ComboBanner, Results, Seg, type ResultData, NextButton } from "../ui/common";
import { META, BY_ID, flagUrl, type Country } from "../core/data";
import { makeRng, shuffle } from "../core/rng";
import { countryIndex, parseAnswers } from "../core/parse";
import { unknownScore, UNKNOWN_STAGE_POINTS } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { unlock } from "../core/achievements";
import { recordItem } from "../core/store";
import { subName, langName } from "./i18nGeo";
import { CONT_NAMES } from "./Domination";

const STAGE_MS = 12000;

/** All clues are generated from sourced data fields only — no free-text facts. */
function clues(c: Country, lang: "zh" | "en", L: (a: string, b: string) => string): React.ReactNode[] {
  const n = (id: string) => (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en);
  const all = META!.countries;
  const areaRank = all.filter(x => x.area > c.area).length + 1;
  const popRank = all.filter(x => x.pop > c.pop).length + 1;
  const popStr = lang === "zh" ? `${(c.pop / 1e4).toLocaleString("zh-CN", { maximumFractionDigits: 0 })} 万` : `${(c.pop / 1e6).toLocaleString("en", { maximumFractionDigits: 2 })} million`;
  return [
    L(`面积 ${c.area.toLocaleString()} km²（195国中第 ${areaRank} 位），人口约 ${popStr}（${c.popYear}，第 ${popRank} 位）。${c.landlocked ? "这是一个内陆国。" : "这个国家有海岸线。"}`,
      `Area ${c.area.toLocaleString()} km² (#${areaRank} of 195); population about ${popStr} (${c.popYear}, #${popRank}). ${c.landlocked ? "It is landlocked." : "It has a coastline."}`),
    L(`位于${CONT_NAMES[c.cont][0]}的${subName(c.sub, "zh")}，${c.borders.length ? `与 ${c.borders.length} 个国家接壤。` : "没有陆地邻国。"}`,
      `Located in ${subName(c.sub, "en")} (${CONT_NAMES[c.cont][1]}); ${c.borders.length ? `it borders ${c.borders.length} countr${c.borders.length > 1 ? "ies" : "y"}.` : "it has no land neighbours."}`),
    L(`官方/主要语言：${c.langs.map(x => langName(x, "zh")).join("、") || "—"}。${c.borders.length ? `邻国：${c.borders.map(n).join("、")}。` : ""}`,
      `Official/main languages: ${c.langs.join(", ") || "—"}. ${c.borders.length ? `Neighbours: ${c.borders.map(n).join(", ")}.` : ""}`),
    L(`首都：${c.capitals.map(x => x.zh).join(" / ")}。`, `Capital: ${c.capitals.map(x => x.en).join(" / ")}.`),
    <img className="clue-flag" src={flagUrl(c.flag)} alt={L("国旗", "Flag")} />,
  ];
}

export default function Unknown() {
  const { L } = useLang();
  const [diff, setDiff] = useState<"std" | "hard">("std");
  const [rounds, setRounds] = useState(5);
  const [run, setRun] = useState(0);
  if (!run) return (
    <div className="screen"><TopBar code="03" title="UNKNOWN NATION" />
      <div className="setup">
        <p className="lead">{L("情报每 12 秒自动解锁一条，也可以主动请求。越早答对分越高：1000 / 800 / 600 / 400 / 200，猜错一次 −100。", "A new clue unlocks every 12 s, or request one. Earlier is better: 1000 / 800 / 600 / 400 / 200; −100 per wrong guess.")}</p>
        <Seg label={L("题库", "POOL")} value={diff} onChange={setDiff} options={[["std", L("标准（较知名国家）", "Standard (better-known)")], ["hard", L("全部 195 国", "All 195")]]} />
        <Seg label={L("回合", "ROUNDS")} value={rounds} onChange={setRounds} options={[[5, "5"], [10, "10"]]} />
        <button className="btn primary big" onClick={() => setRun(1)}>{L("开始", "START")} ▸</button>
        <p className="fine">{L("所有情报均由数据字段自动生成（面积、人口、地区、语言、邻国、首都、国旗），不含任何人工编写的未核实描述。", "Every clue is generated from data fields (area, population, region, languages, neighbours, capital, flag) — no unverified free-text facts.")}</p>
      </div>
    </div>
  );
  return <Game key={run} diff={diff} rounds={rounds} onRetry={() => setRun(r => r + 1)} />;
}

interface RoundRes { id: string; stage: number; wrong: number; pts: number; solved: boolean }

function Game({ diff, rounds, onRetry }: { diff: "std" | "hard"; rounds: number; onRetry: () => void }) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const order = useMemo(() => shuffle(META!.countries.filter(c => diff === "hard" || c.tier <= 3), rng).slice(0, rounds), []);
  const idx = useMemo(() => countryIndex(META!.countries), []);
  const [r, setR] = useState(0);
  const [stage, setStage] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [res, setRes] = useState<RoundRes[]>([]);
  const [reveal, setReveal] = useState<RoundRes | null>(null);
  const [left, setLeft] = useState(STAGE_MS);
  const [shake, setShake] = useState(0);
  const combo = useCombo();
  const c = order[r];
  const cl = useMemo(() => (c ? clues(c, lang, L) : []), [c, lang]);
  const stageStart = useRef(performance.now());

  useEffect(() => { stageStart.current = performance.now(); setLeft(STAGE_MS); }, [stage, r]);
  useEffect(() => {
    if (reveal || !c) return;
    const id = setInterval(() => {
      const l = STAGE_MS - (performance.now() - stageStart.current);
      if (l <= 0) { if (stage < 4) { setStage(s => s + 1); sfx.tick(); } else endRound(false); }
      else setLeft(l);
    }, 100);
    return () => clearInterval(id);
  }, [stage, r, reveal, wrong]);

  function endRound(solved: boolean) {
    const rr: RoundRes = { id: c.id, stage, wrong, pts: solved ? unknownScore(stage, wrong) : 0, solved };
    recordItem("country", c.id, solved);
    setRes(x => [...x, rr]); setReveal(rr);
    if (solved) { combo.hit(); sfx.correct(); fx.pop(innerWidth / 2, innerHeight * 0.4, 30); } else { combo.miss(); sfx.wrong(); }
  }
  function guess() {
    if (reveal || !input.trim()) return;
    const id = parseAnswers(input, idx).ids[0];
    if (!id) { setMsg(L("无法识别这个国家名", "Country not recognised")); setShake(s => s + 1); return; }
    if (id === c.id) { setInput(""); setMsg(null); endRound(true); }
    else { setWrong(w => w + 1); sfx.wrong(); setShake(s => s + 1); setMsg(`${lang === "zh" ? BY_ID[id].zh : BY_ID[id].en} ✕  (−100)`); setInput(""); }
  }
  function next() { setReveal(null); setStage(0); setWrong(0); setMsg(null); setR(x => x + 1); }

  const done = r >= order.length;
  useEffect(() => {
    if (done && res.length && res.every(x => x.solved && x.wrong === 0)) unlock("PERFECT_INTELLIGENCE");
  }, [done]);

  if (done) {
    const total = res.reduce((s, x) => s + x.pts, 0);
    const rd: ResultData = {
      mode: "unknown", modeLabel: `${L("这是哪个国家？", "Unknown Nation")} · ${rounds}`, norm: total / (1000 * rounds), score: `${total} ${L("分", "pts")}`,
      xp: total / 20, bestKey: `unknown:${diff}:${rounds}`, bestVal: total,
      stats: [[L("总分", "Score"), total], [L("答对", "Solved"), `${res.filter(x => x.solved).length}/${rounds}`], [L("平均情报数", "Avg clues"), (res.filter(x => x.solved).reduce((s, x) => s + x.stage + 1, 0) / Math.max(1, res.filter(x => x.solved).length)).toFixed(1)], [L("错误猜测", "Wrong guesses"), res.reduce((s, x) => s + x.wrong, 0)], [L("最长连击", "Best streak"), combo.max]],
      review: <div className="chips">{res.map((x, k) => <span key={k} className={`chip ${x.solved ? "" : "bad"}`}>{lang === "zh" ? BY_ID[x.id].zh : BY_ID[x.id].en} · {x.pts}</span>)}</div>,
    };
    return <div className="screen"><TopBar code="03" title="UNKNOWN NATION" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  return (
    <div className="screen game quiz">
      <TopBar code="03" title="UNKNOWN NATION" />
      <div className="hud">
        <div className="hud-item"><b>{r + 1}</b>/{order.length}<small>{L("回合", "ROUND")}</small></div>
        <div className="hud-item"><b>{reveal ? reveal.pts : unknownScore(stage, wrong)}</b><small>{L("本题可得", "AT STAKE")}</small></div>
        <div className="hud-item"><b>{res.reduce((s, x) => s + x.pts, 0)}</b><small>{L("总分", "TOTAL")}</small></div>
        <div className="hud-item"><b>{combo.combo}</b><small>{L("连击", "STREAK")}</small></div>
      </div>
      <div className="intel">
        <ComboBanner banner={combo.banner} combo={combo.combo} />
        <ol className="clues">
          {cl.map((x, k) => (
            <li key={k} className={k <= stage || reveal ? "on" : "off"}>
              <span className="cl-n">INTEL {String(k + 1).padStart(2, "0")} · {UNKNOWN_STAGE_POINTS[k]}</span>
              {k <= stage || reveal ? <div className="cl-t">{x}</div> : <div className="cl-t locked">██████ ███ ████████ ██</div>}
            </li>
          ))}
        </ol>
        {!reveal && <div className="clue-timer"><i style={{ width: `${(left / STAGE_MS) * 100}%` }} /><span>{stage < 4 ? L(`下一条情报 ${(left / 1000).toFixed(0)}s`, `Next clue in ${(left / 1000).toFixed(0)}s`) : L(`剩余 ${(left / 1000).toFixed(0)}s`, `${(left / 1000).toFixed(0)}s left`)}</span></div>}
        {reveal ? (
          <div className={`reveal-card ${reveal.solved ? "ok" : "bad"}`}>
            <img src={flagUrl(c.flag)} alt="" />
            <div><b>{lang === "zh" ? c.zh : c.en}</b><span>{reveal.solved ? L(`第 ${reveal.stage + 1} 条情报破译 · +${reveal.pts}`, `Cracked at clue ${reveal.stage + 1} · +${reveal.pts}`) : L("情报耗尽 · 0 分", "Out of intel · 0")}</span></div>
            <NextButton onClick={next}>{r + 1 < order.length ? L("下一个目标", "NEXT TARGET") : L("查看结算", "RESULTS")} ▸</NextButton>
          </div>
        ) : (
          <div className="answer-bar">
            <div className={`answer-box ${msg ? "err" : ""}`} key={shake} data-shake={shake > 0 ? "1" : "0"}>
              <input value={input} autoFocus onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && guess()} placeholder={L("输入你的判断…", "Your guess…")} aria-label={L("国家名", "Country name")} />
              <button className="btn primary" onClick={guess}>{L("提交", "SUBMIT")}</button>
              <button className="btn" onClick={() => { if (stage < 4) setStage(s => s + 1); }} disabled={stage >= 4}>{L("下一条", "NEXT CLUE")}</button>
              <button className="btn ghost" onClick={() => endRound(false)}>{L("放弃", "SKIP")}</button>
            </div>
            <div className="answer-msg">{msg}</div>
          </div>
        )}
      </div>
    </div>
  );
}
