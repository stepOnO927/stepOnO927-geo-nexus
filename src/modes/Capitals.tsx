import React, { useEffect, useMemo, useRef, useState } from "react";
import { TopBar, useLang, useCombo, ComboBanner, Results, Seg, Choices, clock, type ResultData } from "../ui/common";
import { META, BY_ID, flagUrl, type Country } from "../core/data";
import { makeRng, shuffle, type Rng } from "../core/rng";
import { matchesCapital, countryIndex, parseAnswers } from "../core/parse";
import { speedScoreTenths, fmt1 } from "../core/score";
import { sfx } from "../core/sound";
import { recordItem } from "../core/store";
import { distractors, BIG_CITIES, CONFUSABLE } from "./quiz";

type Form = "c2cap" | "cap2c" | "type" | "blitz" | "confuse";
const FORMS: Record<Form, [string, string]> = { c2cap: ["国家 → 首都", "Country → capital"], cap2c: ["首都 → 国家", "Capital → country"], type: ["手动输入首都", "Type the capital"], blitz: ["60秒限时连击", "60-second blitz"], confuse: ["易混首都专项", "Confusable capitals"] };

export default function Capitals({ pool }: { pool?: string }) {
  const { L } = useLang();
  const reviewIds = pool ? pool.split(",").filter(id => BY_ID[id]) : null;
  const [form, setForm] = useState<Form>(reviewIds ? "c2cap" : "c2cap");
  const [scope, setScope] = useState<"std" | "all">("std");
  const [run, setRun] = useState(reviewIds ? 1 : 0);
  if (!run) return (
    <div className="screen"><TopBar code="08" title="CAPITAL PROTOCOL" />
      <div className="setup">
        <Seg label={L("形式", "FORMAT")} value={form} onChange={setForm} options={(Object.keys(FORMS) as Form[]).map(f => [f, L(...FORMS[f])] as [Form, string])} />
        {form !== "confuse" && <Seg label={L("范围", "SCOPE")} value={scope} onChange={setScope} options={[["std", L("较知名国家", "Better-known")], ["all", L("全部 195 国", "All 195")]]} />}
        <button className="btn primary big" onClick={() => setRun(1)}>{L("开始", "START")} ▸</button>
        <p className="fine">{L("多首都规则：玻利维亚（苏克雷/拉巴斯）、南非（比勒陀利亚/开普敦/布隆方丹）、荷兰（阿姆斯特丹/海牙）、马来西亚（吉隆坡/布城）、科特迪瓦、贝宁、坦桑尼亚、斯里兰卡、斯威士兰等国的法定首都与政府所在地均算正确；选择题中只出现其中一个。", "Multi-capital rule: for Bolivia, South Africa, Netherlands, Malaysia, Côte d'Ivoire, Benin, Tanzania, Sri Lanka, Eswatini etc., both the legal capital and the seat of government are accepted; multiple-choice shows only one of them.")}</p>
        <p className="fine">{L("“在地图上标记首都”玩法尚未上线：需要先建立经过核验的首都坐标数据。", "\"Mark the capital on the map\" is not live yet: it needs a verified capital-coordinate dataset first.")}</p>
      </div>
    </div>
  );
  return <Game key={run} form={form} scope={scope} reviewIds={reviewIds} onRetry={() => setRun(r => r + 1)} />;
}

interface Q { c: Country; options?: { id: string; label: string }[]; correctId?: string }
interface Ans { c: Country; ok: boolean; pts: number; given: string }

function makeQ(c: Country, form: Form, rng: Rng, lang: "zh" | "en"): Q {
  const cap = (x: Country) => (lang === "zh" ? x.capitals[0].zh : x.capitals[0].en);
  if (form === "c2cap") return { c, correctId: c.id, options: shuffle([c.id, ...distractors(c.id, 3, rng)], rng).map(id => ({ id, label: cap(BY_ID[id]) })) };
  if (form === "cap2c") return { c, correctId: c.id, options: shuffle([c.id, ...distractors(c.id, 3, rng)], rng).map(id => ({ id, label: lang === "zh" ? BY_ID[id].zh : BY_ID[id].en })) };
  if (form === "confuse") {
    const cities = BIG_CITIES[c.id].map(([en, zh], k) => ({ id: `city${k}`, label: lang === "zh" ? zh : en }));
    const other = distractors(c.id, 1, rng)[0];
    return { c, correctId: c.id, options: shuffle([{ id: c.id, label: cap(c) }, ...cities, { id: other, label: cap(BY_ID[other]) }], rng) };
  }
  return { c };
}

function Game({ form, scope, reviewIds, onRetry }: { form: Form; scope: "std" | "all"; reviewIds: string[] | null; onRetry: () => void }) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const order = useMemo(() => {
    let ids = reviewIds || (form === "confuse" ? CONFUSABLE : META!.countries.filter(c => scope === "all" || c.tier <= 3).map(c => c.id));
    return shuffle(ids, rng).map(id => BY_ID[id]);
  }, []);
  const blitz = form === "blitz";
  const total = blitz ? order.length : Math.min(10, order.length);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Ans[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const [startAt] = useState(performance.now());
  const [now, setNow] = useState(performance.now());
  const combo = useCombo();
  const t0 = useRef(performance.now());
  const c = order[i];
  const q = useMemo(() => (c ? makeQ(c, form, rng, lang) : null), [i]);
  const blitzLeft = blitz ? Math.max(0, 60000 - (now - startAt)) : 1;
  useEffect(() => { if (!blitz) return; const id = setInterval(() => setNow(performance.now()), 100); return () => clearInterval(id); }, []);
  useEffect(() => { t0.current = performance.now(); }, [i]);
  const cap = (x: Country) => x.capitals.map(k => (lang === "zh" ? k.zh : k.en)).join(" / ");
  const cname = (x: Country) => (lang === "zh" ? x.zh : x.en);

  function settle(ok: boolean, given: string) {
    const pts = blitz ? (ok ? 1000 : 0) : speedScoreTenths(ok, performance.now() - t0.current);
    recordItem("capital", c.id, ok);
    if (ok) { combo.hit(); sfx.correct(combo.combo); } else { combo.miss(); sfx.wrong(); }
    setAnswers(a => [...a, { c, ok, pts, given }]);
  }
  function pick(id: string) {
    if (picked) return;
    setPicked(id); settle(id === q!.correctId, q!.options!.find(o => o.id === id)!.label);
    setTimeout(() => { setPicked(null); setI(x => x + 1); }, id === q!.correctId ? 600 : 1500);
  }
  const cIdx = useMemo(() => countryIndex(META!.countries), []);
  function typed(skip = false) {
    if (!c) return;
    const ok = !skip && matchesCapital(c, input);
    if (!skip && !ok && !input.trim()) return;
    settle(ok, skip ? "—" : input);
    setFlash(ok ? "ok" : "bad"); setTimeout(() => setFlash(null), 400);
    setInput(""); setI(x => x + 1);
  }
  const over = blitz ? blitzLeft <= 0 || i >= order.length : answers.length >= total;

  if (over) {
    const correct = answers.filter(a => a.ok).length, pts = answers.reduce((s, a) => s + a.pts, 0);
    const norm = blitz ? Math.min(1, correct / 30) : correct / Math.max(1, answers.length);
    const rd: ResultData = {
      mode: "capitals", modeLabel: `${L("首都协议", "Capital Protocol")} · ${L(...FORMS[form])}`, norm, score: blitz ? `${correct} ${L("个首都", "capitals")}` : `${fmt1(pts)} ${L("分", "pts")}`, xp: correct * 10,
      bestKey: `capitals:${form}:${scope}`, bestVal: blitz ? correct : pts,
      stats: [[L("正确", "Correct"), `${correct}/${answers.length}`], [L("正确率", "Accuracy"), answers.length ? ((correct / answers.length) * 100).toFixed(1) + "%" : "—"], [L("最长连击", "Best streak"), combo.max], ...(blitz ? [[L("标准化", "Normalised as"), L("30个 = 100%", "30 = 100%")] as [string, string]] : [[L("总分", "Score"), fmt1(pts)] as [string, string]])],
      review: <table className="strike-table"><tbody>{answers.filter(a => !a.ok).map((a, k) => <tr key={k}><td>{cname(a.c)}</td><td className="bad">{a.given}</td><td className="ok">{cap(a.c)}</td></tr>)}</tbody></table>,
    };
    return <div className="screen"><TopBar code="08" title="CAPITAL PROTOCOL" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  const isChoice = form === "c2cap" || form === "cap2c" || form === "confuse";
  return (
    <div className="screen game quiz">
      <TopBar code="08" title="CAPITAL PROTOCOL" right={<span className="tb-stat">{L(...FORMS[form])}</span>} />
      <div className="hud">
        <div className="hud-item"><b>{blitz ? answers.filter(a => a.ok).length : i + 1}</b>{blitz ? "" : `/${total}`}<small>{blitz ? L("答对", "CORRECT") : L("题", "Q")}</small></div>
        {blitz && <div className={`hud-item ${blitzLeft < 10000 ? "warn" : ""}`}><b>{clock(blitzLeft + 999)}</b><small>{L("剩余", "LEFT")}</small></div>}
        <div className="hud-item"><b>{combo.combo}</b><small>{L("连击", "STREAK")}</small></div>
      </div>
      <div className="quiz-stage">
        <ComboBanner banner={combo.banner} combo={combo.combo} />
        <div className={`prompt-card ${flash || ""}`}>
          <img src={flagUrl(c.flag)} alt="" className="prompt-flag" style={{ visibility: form === "cap2c" ? "hidden" : "visible" }} />
          <div className="prompt-main">{form === "cap2c" ? (lang === "zh" ? c.capitals[0].zh : c.capitals[0].en) : cname(c)}</div>
          <div className="prompt-sub">{form === "cap2c" ? L("是哪个国家的首都？", "is the capital of…?") : L("的首都是？", "— capital?")}</div>
        </div>
        {isChoice ? <Choices options={q!.options!} onPick={pick} state={picked ? { picked, correct: q!.correctId } : undefined} disabled={!!picked} />
          : <div className="answer-box"><input value={input} autoFocus onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && typed()} placeholder={L("输入首都（中英文均可）", "Type the capital")} aria-label={L("首都", "Capital")} /><button className="btn primary" onClick={() => typed()}>{L("提交", "SUBMIT")}</button><button className="btn ghost" onClick={() => typed(true)}>{L("跳过", "SKIP")}</button></div>}
        {!isChoice && answers.length > 0 && <div className="answer-msg">{answers[answers.length - 1].ok ? "✔ " : "✕ "}{cname(answers[answers.length - 1].c)}: {cap(answers[answers.length - 1].c)}</div>}
      </div>
    </div>
  );
}
