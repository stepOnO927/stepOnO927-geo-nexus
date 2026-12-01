import React, { useEffect, useMemo, useRef, useState } from "react";
import { CFG, stageScale } from "../config";
import * as E from "../engine";
import { buildWords, aiSchedule, aiScoreAt, wordGain, isCorrect, ELITES, type RaceLang, type Word, type Elite } from "../race";
import { mulberry32 } from "../../core/rng";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { FlagFace } from "./Char";
import { useGame, fmtNum, fmtMoney } from "./GdpApp";

interface RunResult { score: number; correct: number; wrong: number; maxCombo: number; words: number }

export function RacePanel() {
  const { s, meta, bump, setPaused, save } = useGame();
  const { L, lang } = useLang();
  const [rl, setRl] = useState<RaceLang>(lang);
  const [elite, setElite] = useState(ELITES[0].id);
  const [mode, setMode] = useState<"ai" | "2p">("ai");
  const [phase, setPhase] = useState<"setup" | "p1" | "hand" | "p2" | "done">("setup");
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<{ p1?: RunResult; p2?: RunResult; ai?: number; reward?: string[] }>({});
  const lvlKey = (id: string) => `race:${id}`;
  const level = (id: string) => 1 + s.trophies.filter(t => t.startsWith(lvlKey(id))).length;
  const e = ELITES.find(x => x.id === elite)!;
  const words = useMemo(() => buildWords(meta, rl, mulberry32(seed)), [seed, rl]);
  const sched = useMemo(() => aiSchedule(e, words, level(elite), rl, mulberry32(seed + 7)), [seed, rl, elite, phase === "setup"]);
  useEffect(() => { setPaused(phase === "p1" || phase === "p2"); return () => setPaused(false); }, [phase]);

  function start() { setSeed(Math.floor(Math.random() * 1e9)); setRes({}); setPhase("p1"); }
  function finishP1(r: RunResult) {
    if (mode === "2p") { setRes({ p1: r }); setPhase("hand"); return; }
    const ai = aiScoreAt(sched, CFG.race.seconds * 1000);
    const win = r.score >= ai; const sc = stageScale(s.maxStage);
    const gdp = r.score * sc * 0.6, tr = r.score * sc * 3;
    s.res.gdp += gdp; s.res.treasury += tr; s.stats.races++;
    const reward = [`📈 +${fmtMoney(gdp, lang)}`, `💰 +${fmtNum(tr)}`];
    if (win) {
      s.stats.raceWins++; s.trophies.push(`${lvlKey(elite)}#${level(elite)}`);
      const rng = E.rngOf(s);
      const pool = E.poolItems(Math.random() < 0.5 ? "landmark" : "weapon").filter(x => ["SSR", "UR"].includes(x.rarity));
      const g = E.addGear(s, pool[Math.floor(rng() * pool.length)].id, rng);
      s.res.gold += 5; E.grantGems(s, CFG.gems.raceWin);
      reward.push(`💎 +${CFG.gems.raceWin}`, `🏆 ${e.name[lang === "zh" ? 0 : 1]} ${L("奖杯", "trophy")}`, `🎁 ${E.GEAR[g.id].rarity} ${E.GEAR[g.id].name[lang === "zh" ? 0 : 1]}`, "🥇 +5");
      sfx.victory(); fx.victory();
    } else sfx.wrong();
    setRes({ p1: r, ai, reward }); setPhase("done"); bump(); save();
  }
  if (phase === "p1" || phase === "p2") return <Run key={phase + seed} words={words} lang={rl} level={level(elite)} elite={mode === "ai" ? e : null} sched={mode === "ai" ? sched : null} who={mode === "2p" ? (phase === "p1" ? "P1" : "P2") : null}
    onDone={r => phase === "p1" ? finishP1(r) : (setRes(x => ({ ...x, p2: r })), setPhase("done"))} />;
  return (
    <div className="panel race">
      {phase === "setup" && <>
        <h3>GDP RACE — {L("地理打字竞赛", "Geography typing race")}</h3>
        <p className="dim small">{L(`${CFG.race.seconds} 秒内输入屏幕上的国家、首都、地理术语和地标名称。只有完全正确的输入才计分；收益取决于速度、连对、词语难度与关卡等级，不按字符数计算。中文与英文独立计分，按各自语言的标准耗时归一化，不直接比较原始速度。`, `Type the countries, capitals, terms and landmarks shown for ${CFG.race.seconds} s. Only exact answers count; gains depend on speed, streak, difficulty and level — not raw character count. Chinese and English are scored separately against each language's own expected time.`)}</p>
        <div className="row"><b>{L("语言", "Language")}</b><button className={`gbtn small ${rl === "zh" ? "on" : ""}`} onClick={() => setRl("zh")}>中文</button><button className={`gbtn small ${rl === "en" ? "on" : ""}`} onClick={() => setRl("en")}>English</button></div>
        <div className="row"><b>{L("模式", "Mode")}</b><button className={`gbtn small ${mode === "ai" ? "on" : ""}`} onClick={() => setMode("ai")}>{L("挑战 AI 精英", "vs AI elite")}</button><button className={`gbtn small ${mode === "2p" ? "on" : ""}`} onClick={() => setMode("2p")}>{L("真人双人（轮流，同一题目）", "2 players (same words, take turns)")}</button></div>
        {mode === "ai" && <div className="elites">{ELITES.map(x => <button key={x.id} className={`elite ${elite === x.id ? "on" : ""}`} onClick={() => setElite(x.id)}><FlagFace id={x.id} size={54} expr="smug" /><b>{x.name[lang === "zh" ? 0 : 1]}</b><small>{x.style[lang === "zh" ? 0 : 1]}</small><em>Lv{level(x.id)}</em></button>)}</div>}
        {mode === "ai" && <p className="dim small">{L("AI 的整场表现在开赛前就由种子完全计算好，比赛中不会根据你的分数调整。", "The AI's entire run is computed from a seed before the race; it never reacts to your score.")}</p>}
        <button className="gbtn primary big" onClick={start}>{L("开始", "START")} ▸</button>
      </>}
      {phase === "hand" && <div className="handoff2"><h2>P2</h2><p>{L(`P1 得分 ${res.p1!.score.toFixed(1)}。轮到 P2，题目完全相同。`, `P1 scored ${res.p1!.score.toFixed(1)}. P2's turn — identical words.`)}</p><button className="gbtn primary big" onClick={() => setPhase("p2")}>{L("P2 开始", "P2 START")}</button></div>}
      {phase === "done" && <div className="race-done">
        {mode === "ai" ? <>
          <h2>{res.p1!.score >= res.ai! ? L("你赢了！", "You win!") : L("精英胜出", "The elite wins")}</h2>
          <p>{L("你", "You")} <b>{res.p1!.score.toFixed(1)}</b> vs {e.name[lang === "zh" ? 0 : 1]} <b>{res.ai!.toFixed(1)}</b></p>
          <p className="dim">{L("正确", "Correct")} {res.p1!.correct} · {L("错误", "Wrong")} {res.p1!.wrong} · {L("最长连对", "Best streak")} {res.p1!.maxCombo}</p>
          <p>{res.reward?.join("  ")}</p>
        </> : <>
          <h2>{res.p1!.score === res.p2!.score ? L("平局", "Draw") : res.p1!.score > res.p2!.score ? "P1 " + L("获胜", "wins") : "P2 " + L("获胜", "wins")}</h2>
          <p>P1 <b>{res.p1!.score.toFixed(1)}</b> ({res.p1!.correct}✔ {res.p1!.wrong}✘) · P2 <b>{res.p2!.score.toFixed(1)}</b> ({res.p2!.correct}✔ {res.p2!.wrong}✘)</p>
        </>}
        <button className="gbtn primary" onClick={() => setPhase("setup")}>{L("再来", "Again")}</button>
      </div>}
    </div>
  );
}

function Run({ words, lang, level, elite, sched, who, onDone }: { words: Word[]; lang: RaceLang; level: number; elite: Elite | null; sched: ReturnType<typeof aiSchedule> | null; who: string | null; onDone: (r: RunResult) => void }) {
  const { L, lang: ui } = useLang();
  const [i, setI] = useState(0); const [input, setInput] = useState(""); const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0); const [stat, setStat] = useState({ correct: 0, wrong: 0, maxCombo: 0 });
  const [now, setNow] = useState(0); const [flash, setFlash] = useState<"" | "ok" | "bad">("");
  const t0 = useRef(performance.now()); const wordStart = useRef(performance.now()); const done = useRef(false);
  const composing = useRef(false);
  const ms = now; const left = Math.max(0, CFG.race.seconds * 1000 - ms);
  useEffect(() => { const id = setInterval(() => setNow(performance.now() - t0.current), 100); return () => clearInterval(id); }, []);
  useEffect(() => { if (left <= 0 && !done.current) { done.current = true; onDone({ score, ...stat, words: i }); } }, [left]);
  const w = words[i % words.length];
  function accept() {
    const t = performance.now() - wordStart.current;
    const g = wordGain(w, t, combo, level, lang);
    setScore(x => x + g); setCombo(c => c + 1); setStat(st => ({ ...st, correct: st.correct + 1, maxCombo: Math.max(st.maxCombo, combo + 1) }));
    setI(x => x + 1); setInput(""); wordStart.current = performance.now(); setFlash("ok"); setTimeout(() => setFlash(""), 150); sfx.correct(Math.min(combo, 12));
  }
  function miss() { setCombo(0); setStat(st => ({ ...st, wrong: st.wrong + 1 })); setFlash("bad"); setTimeout(() => setFlash(""), 250); sfx.wrong(); }
  const ai = sched ? aiScoreAt(sched, ms) : 0;
  const max = Math.max(score, ai, 1);
  return (
    <div className="panel race running">
      <div className="race-top"><b>{who || L("你", "You")}</b><span className="timer">{(left / 1000).toFixed(1)}s</span><span>{L("连对", "Streak")} ×{combo}</span></div>
      <div className="race-bars">
        <div className="rbar me"><span>{who || L("你", "You")}</span><div><i style={{ width: `${(score / max) * 100}%` }} /></div><b>{score.toFixed(1)}</b></div>
        {elite && <div className="rbar ai"><span>{elite.name[ui === "zh" ? 0 : 1]}</span><div><i style={{ width: `${(ai / max) * 100}%` }} /></div><b>{ai.toFixed(1)}</b></div>}
      </div>
      <div className={`race-word ${flash}`}><small>{w.kind}</small><div className="cur">{w.text}</div><div className="next">{words[(i + 1) % words.length].text} · {words[(i + 2) % words.length].text}</div></div>
      <input className="race-input" autoFocus value={input} lang={lang === "zh" ? "zh-CN" : "en"} placeholder={L("输入上面的词，回车或输对后自动下一个；Tab 跳过", "Type the word; auto-advances when exact. Tab skips")}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={e => { composing.current = false; const v = (e.target as HTMLInputElement).value; if (isCorrect(w, v)) accept(); }}
        onChange={e => { setInput(e.target.value); if (!composing.current && isCorrect(w, e.target.value)) accept(); }}
        onKeyDown={e => {
          if (e.key === "Enter" && !composing.current) { e.preventDefault(); if (isCorrect(w, input)) accept(); else if (input.trim()) { miss(); setInput(""); } }
          if (e.key === "Tab") { e.preventDefault(); miss(); setI(x => x + 1); setInput(""); wordStart.current = performance.now(); }
        }} />
      <p className="dim small">{L("正确", "Correct")} {stat.correct} · {L("错误", "Wrong")} {stat.wrong}</p>
    </div>
  );
}
