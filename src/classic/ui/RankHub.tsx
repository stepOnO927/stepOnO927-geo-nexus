import React, { useEffect, useMemo, useState } from "react";
import { TopBar, useLang, Loading } from "../../ui/common";
import { navigate } from "../../router";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { useProfile, useSettings } from "../../core/store";
import { MAJORS, DIVS, ROMAN, divName, thrOf, expected, rankedSpec, performance, applyResult, applyExam, rewardsFor, rewardId, type Reward, type Outcome, type Tx } from "../rank";
import { submitGlobal } from "../../core/online";
import { getClassic, updateClassic, claimDivision, deliver, submitBoard } from "../store";
import { Runner, useBank, QuestionView, type Answered } from "./Runner";
import { Badge } from "./Badge";
import { Portrait } from "./Portrait";
import { makeQ, grade, type Q } from "../questions";
import { parseAnswers, countryIndex } from "../../core/parse";
import { mulberry32 } from "../../core/rng";
import * as E from "../../gdp/engine";
import { ASSET } from "../../gdp/assets";

const T = (lang: string, t: Tx) => (lang === "zh" ? t[0] : t[1]);
export function rewardText(r: Reward, lang: string): string {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const hn = (id: string) => { const h = E.HERO[id]; if (!h) return id; const c = E.CITY[id]; return c ? id.replace("C_", "") : id; };
  switch (r.k) {
    case "gems": return `💎 ×${r.n}`; case "gold": return `🥇 ×${r.n}`; case "mats": return `🔩 ×${r.n}`; case "talisman": return `📜 ${L("鬼画符", "Ghost Talisman")} ×${r.n}`;
    case "asset": return `${ASSET[r.id]?.icon || "🏪"} ${T(lang, ASSET[r.id]?.orig || [r.id, r.id])} ×${r.n}`;
    case "gear": return `🗼 ${E.GEAR[r.id] ? T(lang, E.GEAR[r.id].name as Tx) : r.id}`;
    case "shards": return `🧩 ${hn(r.id)} ${L("碎片", "shards")} ×${r.n}`;
    case "hero": return `⭐ ${L("角色", "Hero")}：${heroName(r.id, lang)}`;
    case "civ": return `🏺 ${L("文明", "Civ")}：${E.CIV[r.id] ? T(lang, E.CIV[r.id].name) : r.id}`;
    case "civShards": return `🏺 ${E.CIV[r.id] ? T(lang, E.CIV[r.id].name) : r.id} ${L("碎片", "shards")} ×${r.n}`;
    case "cosmetic": return `🎖 ${T(lang, r.name)}`;
  }
}
const NAMES: Record<string, Tx> = { X_PENGK: ["企鹅王国", "Penguin Kingdom"], X_POLAR: ["北极熊共和国", "Polar Bear Republic"], MLT: ["马耳他", "Malta"], X_YUGO: ["南斯拉夫", "Yugoslavia"], ALB: ["阿尔巴尼亚", "Albania"], MAR: ["摩洛哥", "Morocco"], KAZ: ["哈萨克斯坦", "Kazakhstan"], C_VIE: ["维也纳", "Vienna"], CHE: ["瑞士", "Switzerland"], SGP: ["新加坡", "Singapore"], JPN: ["日本", "Japan"], C_TYO: ["东京", "Tokyo"], X_GEREMP: ["德意志帝国", "German Empire"], X_BRIT: ["大英帝国", "British Empire"], X_UN: ["世界联合体", "World Union"], X_EARTH: ["地球", "Earth"], X_ISS: ["国际空间站", "International Space Station"], ROM: ["罗马帝国", "Roman Empire"], HAN: ["大汉", "Han"] };
export const heroName = (id: string, lang: string) => T(lang, NAMES[id] || [id, id]);

type View = { k: "hub" } | { k: "ranked" } | { k: "exam"; major: number; practice: boolean } | { k: "boss"; major: number };

export default function RankHub() {
  const { L, lang } = useLang();
  const bank = useBank(true);
  useProfile();
  const st = getClassic().rank;
  const [view, setView] = useState<View>({ k: "hub" });
  const [cer, setCer] = useState<{ from: number; to: number }[]>([]);
  const [last, setLast] = useState<{ out: Outcome; p: number; e: number; correct: number; n: number } | null>(null);
  if (!bank) return <><TopBar code="R" title="CLASSIC RANK" /><Loading /></>;
  function finishRanked(a: Answered[]) {
    const p = performance(a.map(x => ({ score: x.g.score, diff: x.q.diff, ms: x.ms, limitMs: x.limitMs })));
    let out!: Outcome; const before = getClassic().rank.div; const e = expected(before);
    updateClassic(c => { out = applyResult(c.rank, p, "ranked"); });
    submitBoard("rank:accuracy", Math.round(p * 1000), divName(getClassic().rank.div, lang));
    { const r = getClassic().rank; void submitGlobal("rank:div", r.peak * 1000 + (r.peak === r.div ? Math.min(999, r.crp) : 0), divName(r.peak, "en")); }
    setLast({ out, p, e, correct: a.filter(x => x.g.ok).length, n: a.length });
    if (out.promoted.length) setCer(out.promoted.map((to, k) => ({ from: k ? out.promoted[k - 1] : before, to })));
    setView({ k: "hub" });
  }
  if (view.k === "ranked") {
    const sp = rankedSpec(st.div);
    return <div className="screen"><TopBar code="R" title={L("排位赛", "RANKED")} /><div className="cl-wrap">
      <Runner bank={bank} spec={{ types: sp.types, diff: sp.diff, count: sp.count, timeSec: 25, seed: (Math.random() * 2 ** 31) | 0 }} onDone={finishRanked}
        head={<span className="cl-chip"><Badge div={st.div} size={18} /> {divName(st.div, lang)}</span>} /></div></div>;
  }
  if (view.k === "exam") return <ExamScreen bank={bank} major={view.major} practice={view.practice} onClose={(promoted) => { setView({ k: "hub" }); if (promoted.length) setCer(promoted.map(to => ({ from: to - 1, to }))); }} />;
  if (view.k === "boss") return <BossFight bank={bank} major={view.major} onClose={(promoted) => { setView({ k: "hub" }); if (promoted.length) setCer(promoted.map(to => ({ from: to - 1, to }))); }} />;
  const mi = Math.floor(st.div / 5); const m = MAJORS[mi];
  const thr = thrOf(st.div);
  return (
    <div className={`screen rank-screen theme-${m.theme}`}>
      <TopBar code="R" title={L("经典段位", "CLASSIC RANK")} right={<button className="btn ghost" onClick={() => navigate("/classic")}>{L("经典中心", "CLASSIC HUB")}</button>} />
      <div className="rank-wrap">
        <section className="rank-head" style={{ ["--c" as any]: m.color, ["--c2" as any]: m.color2 }}>
          <Badge div={st.div} size={130} />
          <div className="rank-info">
            <div className="rank-kind">{{ fictional: L("虚构国家", "Fictional"), modern: L("现代国家", "Modern state"), historical: L("历史政权", "Historical"), original: L("游戏原创", "Original") }[m.kind]}</div>
            <h1 data-div={st.div}>{divName(st.div, lang)}</h1>
            <div className="crp-bar"><i style={{ width: `${Math.min(100, (st.crp / thr) * 100)}%` }} /><span>{st.crp} / {thr} CRP</span></div>
            <div className="rank-meta">
              <span>{L("最高", "Peak")} {divName(st.peak, lang)}</span><span>{L("场次", "Matches")} {st.matches}</span>
              {st.protect > 0 && <span className="prot">🛡 {L(`晋级保护 ${st.protect} 场`, `Protected ${st.protect}`)}</span>}
              <span>{L("期望表现", "Expected")} {(expected(st.div) * 100).toFixed(0)}%</span>
            </div>
            <div className="row">
              <button className="btn primary big" data-act="ranked" onClick={() => { sfx.click(); setView({ k: "ranked" }); }}>{L("开始排位赛", "PLAY RANKED")} ▸</button>
              {st.examPending !== undefined && <button className="btn big exam-btn" data-act="exam" onClick={() => setView({ k: "exam", major: st.examPending!, practice: false })}>📝 {L(`${MAJORS[st.examPending].name[0]}晋级考试`, `${MAJORS[st.examPending].name[1]} exam`)}</button>}
            </div>
            <p className="dim small">{L("排位积分（CRP）只来自排位赛、官方特殊挑战（段位 Boss）；练习、自制挑战和每日挑战不加减 CRP。题目难度随段位提高；表现高于期望才加分，失利只扣一半，并有晋级保护和大段位保底。CRP 与 GDP WARS 战斗力完全独立。",
              "CRP only comes from ranked matches and official special challenges (rank bosses); practice, custom and daily challenges never change it. Difficulty rises with rank; you gain when you beat the expected performance, lose only half as fast, with promotion protection and a major-rank floor. CRP never mixes with GDP WARS power.")}</p>
          </div>
        </section>
        {last && <section className={`rank-last ${last.out.delta >= 0 ? "up" : "down"}`} data-delta={last.out.delta}>
          <b>{last.out.delta >= 0 ? "+" : ""}{last.out.delta} CRP</b> · {L("表现", "Performance")} {(last.p * 100).toFixed(1)}% {L("对比期望", "vs expected")} {(last.e * 100).toFixed(0)}% · {last.correct}/{last.n}
          {last.out.protectedLoss && <span> · 🛡 {L("保护生效，未降级", "Protected — no demotion")}</span>}
          {last.out.demoted && <span> · ⬇ {L("降级", "Demoted")}</span>}
          {last.out.examGate !== undefined && <span> · 📝 {L("积分已满，需要通过晋级考试", "CRP full — pass the promotion exam")}</span>}
        </section>}
        <section className="rank-bosses">
          <h3>{L("段位 Boss（地理知识对战，装备不影响伤害）", "Rank bosses (knowledge battles — gear never affects damage)")}</h3>
          <div className="boss-row">{MAJORS.map((mm, k) => { const open = k <= Math.floor(st.peak / 5); return (
            <button key={mm.id} className={`rk-boss ${open ? "" : "locked"}`} disabled={!open} data-boss={k} onClick={() => setView({ k: "boss", major: k })}>
              <span className="bc-motif">{mm.motif}</span><b>{T(lang, mm.boss.name)}</b><small>{T(lang, mm.name)}</small>{getClassic().rank.bosses[mm.id] ? <em>✔ ×{getClassic().rank.bosses[mm.id]}</em> : null}
            </button>); })}</div>
          <h3>{L("晋级考试（可随时练习，失败不扣积分）", "Promotion exams (practise any time; failing never costs CRP)")}</h3>
          <div className="boss-row">{MAJORS.map((mm, k) => mm.exam ? <button key={mm.id} className={`rk-boss exam ${st.exams[mm.id] ? "done" : ""}`} onClick={() => setView({ k: "exam", major: k, practice: st.examPending !== k })}>
            <span className="bc-motif">📝</span><b>{T(lang, mm.name)}</b><small>{T(lang, mm.exam.name)}</small>{st.exams[mm.id] ? <em>✔ {L("已通过", "passed")}</em> : <em>{L(`及格 ${(mm.exam.pass * 100).toFixed(0)}%`, `pass ${(mm.exam.pass * 100).toFixed(0)}%`)}</em>}</button> : null)}</div>
        </section>
        <RewardTrack />
        <section className="rank-log"><h3>{L("最近记录", "Recent results")}</h3>
          <table><tbody>{st.log.slice(0, 12).map((l, k) => <tr key={k}><td className="dim small">{new Date(l.at).toLocaleString()}</td><td>{divName(l.div, lang)}</td><td className={l.delta >= 0 ? "ok" : "bad"}>{l.delta >= 0 ? "+" : ""}{l.delta}</td><td>{(l.p * 100).toFixed(1)}%</td><td className="dim">{l.src}</td></tr>)}</tbody></table>
        </section>
      </div>
      {cer.length > 0 && <Ceremony from={cer[0].from} to={cer[0].to} onClose={() => setCer(cer.slice(1))} />}
    </div>
  );
}

// ---------------- reward track (all 90) ----------------
function RewardTrack() {
  const { L, lang } = useLang(); useProfile();
  const st = getClassic().rank;
  const [open, setOpen] = useState(Math.floor(st.peak / 5));
  const [msg, setMsg] = useState("");
  const claim = (d: number) => { const r = claimDivision(d); if (r) { sfx.correct(); fx.pop(innerWidth / 2, innerHeight / 2, 40); setMsg(L(`已领取 ${divName(d, "zh")} 奖励，已发放到 GDP WARS`, `Claimed ${divName(d, "en")} — sent to GDP WARS`)); } };
  const claimAll = () => { let n = 0; for (let d = 0; d <= st.peak; d++) if (!getClassic().rank.claimed[rewardId(d)] && claimDivision(d)) n++; if (n) { sfx.correct(); setMsg(L(`领取了 ${n} 个段位奖励`, `Claimed ${n} rank rewards`)); } };
  const pendingN = Array.from({ length: st.peak + 1 }, (_, d) => d).filter(d => !st.claimed[rewardId(d)]).length;
  return <section className="reward-track">
    <div className="row"><h3>{L("90 级段位奖励（首次晋升可领取一次）", "All 90 rank rewards (first promotion only)")}</h3><span className="spacer" />{pendingN > 0 && <button className="btn primary" data-act="claim-all" onClick={claimAll}>{L(`全部领取（${pendingN}）`, `Claim all (${pendingN})`)}</button>}</div>
    {msg && <p className="ok-msg">{msg}</p>}
    <div className="rt-majors">{MAJORS.map((mm, k) => <button key={mm.id} className={`rt-tab ${open === k ? "on" : ""} ${k * 5 <= st.peak ? "" : "locked"}`} style={{ ["--c" as any]: mm.color }} onClick={() => setOpen(k)}>{mm.motif}</button>)}</div>
    <div className="rt-row" style={{ ["--c" as any]: MAJORS[open].color }}>
      <h4>{T(lang, MAJORS[open].name)} · <span className="dim small">{T(lang, (rewardsTier(open)))}</span></h4>
      <div className="rt-cards">{[0, 1, 2, 3, 4].map(sub => { const d = open * 5 + sub; const got = !!st.claimed[rewardId(d)], can = !got && d <= st.peak;
        return <div key={sub} className={`rt-card ${got ? "got" : can ? "can" : "lock"}`} data-div={d}>
          <Badge div={d} size={44} /><b>{ROMAN[sub]}</b>
          <ul>{rewardsFor(d).map((r, i) => <li key={i}>{rewardText(r, lang)}</li>)}</ul>
          {got ? <em>✔ {L("已领取", "Claimed")}</em> : can ? <button className="btn primary sm" onClick={() => claim(d)}>{L("领取", "Claim")}</button> : <em className="dim">{L("未达到", "Locked")}</em>}
        </div>; })}</div>
    </div>
  </section>;
}
import { TIER_REWARDS } from "../rank";
const rewardsTier = (k: number) => TIER_REWARDS[k].exclusive;

// ---------------- promotion ceremony ----------------
const THEME_EMOJI: Record<string, string> = { ice: "❄️", arctic: "🧊", harbour: "⚓", balkans: "⛰️", mountain: "🏔️", desert: "🐪", steppe: "🐎", vienna: "🎻", alps: "🏔️", marina: "🌃", tokyo: "🚄", industrial: "🏭", forum: "🏛️", silkroad: "🐫", assembly: "🕊️", graticule: "🌐", space: "🌌" };
export function Ceremony({ from, to, onClose }: { from: number; to: number; onClose: () => void }) {
  const { L, lang } = useLang(); const rm = useSettings().reducedMotion;
  const major = Math.floor(to / 5) !== Math.floor(from / 5);
  const [phase, setPhase] = useState(rm ? 2 : 0);
  useEffect(() => { if (rm) return; sfx.combo(major ? 5 : 3); const a = setTimeout(() => setPhase(1), major ? 1400 : 600); const b = setTimeout(() => { setPhase(2); fx.victory(); }, major ? 2600 : 1100); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  const mFrom = MAJORS[Math.floor(from / 5)], mTo = MAJORS[Math.floor(to / 5)];
  const head = rewardsFor(to).find(r => r.k === "hero" || r.k === "civ") as any;
  const [claimed, setClaimed] = useState(!!getClassic().rank.claimed[rewardId(to)]);
  return <div className={`ceremony ${major ? "major" : "minor"} ph-${phase} ${rm ? "rm" : ""}`} role="dialog" aria-label={L("晋升", "Promotion")} data-to={to}>
    {major && <div className={`cer-bg from theme-${mFrom.theme}`}><span>{THEME_EMOJI[mFrom.theme]}</span></div>}
    {major && <div className={`cer-bg to theme-${mTo.theme}`}><span>{THEME_EMOJI[mTo.theme]}</span>{mTo.theme === "graticule" && <div className="cer-grat" />}{mTo.theme === "space" && <div className="cer-stars" />}{mTo.theme === "forum" && <div className="cer-legion">{"🛡️".repeat(9)}</div>}</div>}
    <div className="cer-center">
      {phase === 0 && <div className="cer-old"><Badge div={from} size={150} /></div>}
      {phase >= 1 && <div className="cer-new"><Badge div={to} size={170} /></div>}
      <h1>{phase >= 1 ? divName(to, lang) : divName(from, lang)}</h1>
      {phase >= 2 && <>
        <p>{major ? L("晋升新的大段位！", "New major rank!") : L("小段位晋升", "Division up")}</p>
        {major && head && <div className="cer-hero"><Portrait id={head.id} size={140} pose="victory" /><b>{L("新角色登场：", "New arrival: ")}{heroName(head.id, lang)}</b></div>}
        <ul className="cer-rewards">{rewardsFor(to).map((r, i) => <li key={i}>{rewardText(r, lang)}</li>)}</ul>
        <div className="row center">
          {!claimed ? <button className="btn primary big" onClick={() => { claimDivision(to); setClaimed(true); sfx.correct(); }}>{L("领取奖励", "Claim rewards")}</button> : <span className="ok-msg">✔ {L("已领取", "Claimed")}</span>}
          <button className="btn big" onClick={onClose}>{L("继续", "Continue")}</button>
        </div>
      </>}
      {phase < 2 && <button className="btn ghost skip" onClick={() => setPhase(2)}>{L("跳过", "Skip")} ▸▸</button>}
    </div>
  </div>;
}

// ---------------- promotion exams ----------------
function ExamScreen({ bank, major, practice, onClose }: { bank: any; major: number; practice: boolean; onClose: (promoted: number[]) => void }) {
  const { L, lang } = useLang(); const m = MAJORS[major]; const ex = m.exam!;
  const [res, setRes] = useState<{ score: number; passed: boolean; promoted: number[] } | null>(null);
  if (res) return <div className="screen"><TopBar code="E" title={L("晋级考试", "PROMOTION EXAM")} /><div className="page">
    <h1>{T(lang, m.name)} · {T(lang, ex.name)}</h1>
    <div className={`exam-result ${res.passed ? "ok" : "bad"}`} data-passed={res.passed ? 1 : 0}><b>{(res.score * 100).toFixed(1)}%</b> / {L("及格线", "pass mark")} {(ex.pass * 100).toFixed(0)}% — {res.passed ? L("通过！", "Passed!") : L("未通过（积分不受影响，可以再试）", "Not passed (your CRP is untouched — try again)")}</div>
    {practice && <p className="dim">{L("这是练习：不会改变段位。", "Practice run: rank unchanged.")}</p>}
    <button className="btn primary" onClick={() => onClose(res.promoted)}>{L("返回段位", "Back to rank")}</button></div></div>;
  return <div className="screen"><TopBar code="E" title={L("晋级考试", "PROMOTION EXAM")} /><div className="cl-wrap">
    <p className="center-note">{T(lang, m.name)} · {T(lang, ex.name)} · {L(`及格 ${(ex.pass * 100).toFixed(0)}%`, `pass ${(ex.pass * 100).toFixed(0)}%`)}{practice ? L(" · 练习", " · practice") : ""}</p>
    <Runner bank={bank} spec={{ types: ex.types, diff: ex.diff, count: 15, timeSec: 30 }} onDone={a => {
      const score = a.reduce((s, x) => s + x.g.score, 0) / a.length; let passed = score >= ex.pass, promoted: number[] = [];
      if (!practice) updateClassic(c => { const r = applyExam(c.rank, major, score); passed = r.passed; promoted = r.promoted; });
      submitBoard(`exam:${m.id}`, Math.round(score * 1000), T(lang, m.name)); setRes({ score, passed, promoted });
    }} /></div></div>;
}

// ---------------- classic boss fight ----------------
const ONE_SWEEP_SETS: { id: string; zh: string; en: string; ids: string[] }[] = [
  { id: "benelux", zh: "比荷卢三国", en: "the Benelux countries", ids: ["BEL", "NLD", "LUX"] },
  { id: "baltic", zh: "波罗的海三国", en: "the three Baltic states", ids: ["EST", "LVA", "LTU"] },
  { id: "nordic", zh: "北欧五国", en: "the five Nordic countries", ids: ["DNK", "FIN", "ISL", "NOR", "SWE"] },
  { id: "iberia", zh: "伊比利亚半岛上的两个主权国家与安道尔", en: "the sovereign states of the Iberian peninsula", ids: ["ESP", "PRT", "AND"] },
  { id: "horn", zh: "非洲之角四国", en: "the four Horn of Africa countries", ids: ["ETH", "ERI", "DJI", "SOM"] },
  { id: "central-asia", zh: "中亚五国", en: "the five Central Asian “-stans”", ids: ["KAZ", "KGZ", "TJK", "TKM", "UZB"] },
  { id: "caucasus", zh: "南高加索三国", en: "the three South Caucasus states", ids: ["ARM", "AZE", "GEO"] },
];
function BossFight({ bank, major, onClose }: { bank: any; major: number; onClose: (promoted: number[]) => void }) {
  const { L, lang } = useLang(); const m = MAJORS[major]; const B = m.boss;
  const rng = useMemo(() => mulberry32((Math.random() * 2 ** 31) | 0), []);
  const [hp, setHp] = useState(B.hp); const [hearts, setHearts] = useState(5); const [combo, setCombo] = useState(0);
  const phase = Math.min(B.phases.length - 1, Math.floor(((B.hp - hp) / B.hp) * B.phases.length));
  const [q, setQ] = useState<Q>(() => makeQ(B.phases[0][0], bank, rng, B.diff));
  const [n, setN] = useState(0); const [locked, setLocked] = useState<null | { ok: boolean; dmg: number; crit: boolean; text: Tx }>(null);
  const [sweep, setSweep] = useState<null | typeof ONE_SWEEP_SETS[number]>(null); const [sweepUsed, setSweepUsed] = useState(false); const [sv, setSv] = useState("");
  const [anim, setAnim] = useState<"" | "hit" | "counter" | "super">(""); const [end, setEnd] = useState<null | { won: boolean; promoted: number[]; crp?: number }>(null);
  const [answers, setAnswers] = useState<Answered[]>([]);
  function nextQ() {
    if (!sweepUsed && hp <= B.hp * 0.25 && hp > 0) { setSweep(ONE_SWEEP_SETS[Math.floor(rng() * ONE_SWEEP_SETS.length)]); setSweepUsed(true); setLocked(null); return; }
    const types = B.phases[phase]; setQ(makeQ(types[Math.floor(rng() * types.length)], bank, rng, B.diff)); setN(n + 1); setLocked(null);
  }
  function hit(ok: boolean, score: number, precise: boolean) {
    if (ok) {
      const c = combo + 1; setCombo(c); const crit = precise && score >= 0.95;
      const dmg = Math.round(40 * score * Math.min(2, 1 + c * 0.1) * (crit ? 1.5 : 1)); setHp(h => Math.max(0, h - dmg)); setAnim("hit"); sfx.correct();
      setLocked({ ok, dmg, crit, text: crit ? ["精准暴击！", "Precision crit!"] : c >= 3 ? [`${c} 连击！`, `${c}-hit combo!`] : ["地理能量弹命中！", "Geo-energy hit!"] });
    } else { setCombo(0); setHearts(x => x - 1); setAnim("counter"); sfx.wrong(); setLocked({ ok, dmg: 0, crit: false, text: ["Boss 反击！", "Boss counter-attack!"] }); }
    setTimeout(() => setAnim(""), 600);
  }
  useEffect(() => {
    if (end) return;
    if (hp <= 0) {
      const p = performance(answers.map(a => ({ score: a.g.score, diff: a.q.diff })));
      let promoted: number[] = []; let crp = 0; const today = new Date().toISOString().slice(0, 10);
      updateClassic(c => {
        const firstToday = (c.rank as any)[`boss:${m.id}:${today}`] !== 1; (c.rank as any)[`boss:${m.id}:${today}`] = 1;
        c.rank.bosses[m.id] = (c.rank.bosses[m.id] || 0) + 1;
        if (firstToday && major === Math.floor(c.rank.div / 5)) { const o = applyResult(c.rank, Math.max(p, expected(c.rank.div) + 0.12), "special"); promoted = o.promoted; crp = o.delta; }
      });
      deliver([{ key: `boss:${m.id}:first#0`, r: { k: "gems", n: 100 + 30 * major } }, { key: `boss:${m.id}:first#1`, r: { k: "asset", id: major < 6 ? "seven" : major < 12 ? "wanda" : "dubaimall", n: major < 6 ? 50 : major < 12 ? 20 : 5 } }]);
      submitBoard(`boss:${m.id}`, hearts * 1000 + Math.round(p * 100), T(lang, B.name)); fx.victory(); setEnd({ won: true, promoted, crp });
    } else if (hearts <= 0) setEnd({ won: false, promoted: [] });
  }, [hp, hearts]);
  if (end) return <div className="screen"><TopBar code="B" title={L("段位 Boss", "RANK BOSS")} /><div className="page center">
    <Portrait id={B.id} size={150} pose={end.won ? "cry" : "victory"} />
    <h1 data-won={end.won ? 1 : 0}>{end.won ? L(`击败 ${B.name[0]}！`, `${B.name[1]} defeated!`) : L(`${B.name[0]} 获胜`, `${B.name[1]} wins`)}</h1>
    {end.won && <p>{end.crp ? L(`官方特殊挑战：+${end.crp} CRP`, `Official special challenge: +${end.crp} CRP`) : L("今天已获得过这个 Boss 的 CRP，或这不是你当前大段位的 Boss。", "CRP from this boss already earned today, or it is not your current rank's boss.")} {L("首次击败奖励已发放到 GDP WARS（只发一次）。", "First-defeat rewards go to GDP WARS (once).")}</p>}
    <button className="btn primary" onClick={() => onClose(end.promoted)}>{L("返回", "Back")}</button></div></div>;
  return <div className="screen"><TopBar code="B" title={`${T(lang, B.name)} · ${T(lang, m.name)}`} />
    <div className="cl-arena">
      <div className={`cl-stage ${anim}`}>
        <div className="boss-sprite"><Portrait id={B.id} size={150} pose={anim === "counter" ? "attack" : anim === "hit" ? "hit" : "taunt"} /></div>
        <div className="boss-hp"><i style={{ width: `${(hp / B.hp) * 100}%` }} /><span>{hp} / {B.hp}</span></div>
        <div className="boss-phase">{L(`第 ${phase + 1}/${B.phases.length} 阶段`, `Phase ${phase + 1}/${B.phases.length}`)} · {"♥".repeat(Math.max(0, hearts))}<span className="dim">{"♡".repeat(5 - Math.max(0, hearts))}</span> · {L("连击", "Combo")} {combo}</div>
        {anim === "hit" && <div className="geo-bolt">⚡</div>}
        {anim === "super" && <div className="geo-super">🗡️ ONE SWEEP</div>}
      </div>
      <div className="cl-q">
        {sweep ? <div className="one-sweep">
          <h2>🗡️ {L("一刀切！", "ONE SWEEP!")} {L(`一次输入全部：${sweep.zh}`, `Type all of ${sweep.en} in one go`)}</h2>
          {!locked ? <form className="cl-type" onSubmit={e => { e.preventDefault(); const got = new Set(parseAnswers(sv, countryIndex(bank.meta.countries)).ids); const all = sweep.ids.every(id => got.has(id));
            if (all) { const dmg = Math.round(B.hp * 0.5); setHp(h => Math.max(0, h - dmg)); setAnim("super"); fx.sweep(); setLocked({ ok: true, dmg, crit: true, text: ["一刀切超级攻击！", "ONE SWEEP super attack!"] }); }
            else { setHearts(x => x - 1); setAnim("counter"); setLocked({ ok: false, dmg: 0, crit: false, text: ["没切干净！", "Not a clean sweep!"] }); }
            setTimeout(() => setAnim(""), 900); }}>
            <input autoFocus value={sv} onChange={e => setSv(e.target.value)} placeholder={L("用空格或逗号分隔", "separate with spaces or commas")} /><button className="btn primary">{L("一刀切", "Sweep")}</button></form>
            : <div className={`cl-feedback ${locked.ok ? "ok" : "bad"}`}><b>{T(lang, locked.text)}</b> {locked.dmg ? `−${locked.dmg}` : ""}<p>{sweep.ids.map(id => bank.meta.countries.find((c: any) => c.id === id)?.[lang === "zh" ? "zh" : "en"]).join("、")}</p><button className="btn primary" onClick={() => { setSweep(null); nextQ(); }}>{L("继续", "Continue")} ▸</button></div>}
        </div> : <>
          <h2 className="cl-prompt">{T(lang, q.prompt)}</h2>
          <QuestionView key={n} bank={bank} q={q} borders hints locked={!!locked} result={null} onSubmit={r => { if (locked) return; const g = grade(bank, q, r); setAnswers(a => [...a, { q, g, ms: 0, resp: r }]); hit(g.ok, g.score, ["latlon", "pin", "order", "sweep"].includes(q.kind)); }} />
          {locked && <div className={`cl-feedback ${locked.ok ? "ok" : "bad"}`}><b>{T(lang, locked.text)}</b> {locked.dmg ? `−${locked.dmg} HP` : ""}<p>{T(lang, q.explain)}</p><button className="btn primary" autoFocus onClick={nextQ}>{L("下一题", "Next")} ▸</button></div>}
        </>}
      </div>
    </div></div>;
}
void DIVS;
