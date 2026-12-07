import React, { useEffect, useMemo, useRef, useState } from "react";
import { TopBar, useLang, useCombo, ComboBanner, Results, Seg, Choices, Stat, type ResultData } from "../ui/common";
import { META, BY_ID, flagUrl, asset } from "../core/data";
import { makeRng, shuffle } from "../core/rng";
import { speedScoreTenths, fmt1 } from "../core/score";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";
import { recordItem, getProfile, updateProfile, useProfile } from "../core/store";
import { checkCounters } from "../core/achievements";
import { distractors, brief, similarOf } from "./quiz";
import { FORTRESS_FLAGS, L07_OBSCURE, L07_QUESTIONS, L07_REQUIRED, L07_UNLOCK, hasQualifyingFlagHistory, qualifiesForL07, fortressDistractors } from "./flagL07";

type Bank = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "WORLD" | "TERR" | "IDENT" | "REVIEW";
const LEVELS: Record<string, [string, string]> = { "1": ["新兵", "RECRUIT"], "2": ["侦察员", "SCOUT"], "3": ["专家", "SPECIALIST"], "4": ["精英", "ELITE"], "5": ["大师", "MASTER"], "6": ["不可能", "IMPOSSIBLE"], "7": ["深渊", "ABYSS"], WORLD: ["世界旗帜", "WORLD FLAGS"], TERR: ["地区与领地", "TERRITORIES"], IDENT: ["相似旗帜", "IDENTICAL"], REVIEW: ["智能复习", "REVIEW"] };

interface Item { id: string; flag: string; en: string; zh: string; terr?: boolean; url?: string; ctx?: [string, string] | null; credit?: string; page?: string; look?: number[] }

/** L06 bank: obscure regional, historical and ethnic/tribal flags (Wikimedia Commons, loaded by the browser). */
interface Obscure { id: string; k: "e" | "r" | "h"; file: string; zh: string; en: string; ctx: [string, string] | null; lic: string; author: string; look: number[] }
let OBSCURE: Obscure[] | null = null; let LOOK: Record<string, string[]> | null = null;
const loadJson = (p: string) => fetch(asset(p)).then(r => r.json());
export function useFlagBanks() {
  const [ready, setReady] = useState(!!(OBSCURE && LOOK));
  useEffect(() => { if (ready) return; Promise.all([loadJson("data/flags_obscure.json"), loadJson("data/flaglook.json")]).then(([o, l]) => { OBSCURE = o.items; LOOK = l; setReady(true); }).catch(() => setReady(true)); }, []);
  return ready;
}
const commonsThumb = (file: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=330`;
function commonsItem(id: string, o: { file: string; en: string; zh: string; ctx: Item["ctx"]; lic: string; author: string; look?: number[] }): Item {
  return { id, flag: "", en: o.en, zh: o.zh, url: commonsThumb(o.file), ctx: o.ctx, look: o.look,
    credit: `${o.author ? o.author + " · " : ""}${o.lic} · Wikimedia Commons`, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(o.file.replace(/ /g, "_"))}` };
}
interface Q { item: Item; options: Item[] }
interface Ans { q: Q; picked: string; ok: boolean; ms: number; pts: number }

function itemOf(id: string): Item {
  if (/^O\d+$/.test(id) && OBSCURE) return commonsItem(id, OBSCURE[+id.slice(1)]);
  if (/^F\d+$/.test(id)) return commonsItem(id, FORTRESS_FLAGS[+id.slice(1)]);
  const c = BY_ID[id]; if (c) return { id, flag: c.flag, en: c.en, zh: c.zh };
  const t = META!.territories.find(t => t.id === id)!; return { id, flag: t.flag, en: t.en, zh: t.zh, terr: true };
}

// These additions apply only to Flag Intelligence. Country tiers are shared by other modes.
const FLAG_ADDITIONS = {
  "1": "AUT BEL CUB CZE FIN IDN IRL ISL MYS NPL NZL PAK PHL POL PRT SGP THA UKR VNM CHL KEN MAR".split(" "),
  "2": "AFG ALB ARM BGR BOL CRI CYP DZA ECU EST GEO GHA HRV JOR KHM KWT LTU MNG PAN ROU SRB TUN TZA ZWE".split(" "),
  "3": "ATG BHR BTN CPV ERI GAB GIN GMB GUY KGZ LBR LCA MDV MLI MUS MWI NER PSE SLB SSD TCD TJK TKM TLS WSM".split(" "),
  "4": "AND BHS BIH BLR BLZ BRB BRN BWA CIV CMR DJI GTM HND LIE LSO LVA MCO MDA MKD MMR MNE MOZ NAM OMN SDN SMR SUR".split(" "),
  "5": "AFG AGO BEN BRN BWA CRI CZE DJI GTM KHM LBY LSO MLT MMR MNE NAM OMN PAN PNG PRK RWA SGP SOM SUR UZB VAT ZWE".split(" "),
};

function buildPool(bank: Bank, reviewIds?: string[]): string[] {
  const cs = META!.countries;
  switch (bank) {
    case "1": case "2": case "3": case "4": return [...cs.filter(c => c.tier === +bank).map(c => c.id), ...FLAG_ADDITIONS[bank]];
    case "5": // MASTER: look-alike groups + the hardest country tier + territories, with visually nearest options
      return [...new Set([...META!.similar.flat(), ...cs.filter(c => c.tier === 4).map(c => c.id), ...META!.territories.map(t => t.id), ...FLAG_ADDITIONS[bank]])];
    case "6": return (OBSCURE || []).map((_, i) => "O" + i);
    case "7": return (OBSCURE || []).flatMap((item, i) => L07_OBSCURE.has(item.id) ? ["O" + i] : [])
      .concat(FORTRESS_FLAGS.map((_, i) => "F" + i));
    case "IDENT": return [...new Set(META!.similar.flat())];
    case "WORLD": return cs.map(c => c.id);
    case "TERR": return META!.territories.map(t => t.id);
    case "REVIEW": return (reviewIds || []).filter(id => BY_ID[id]);
  }
}

export default function Flags({ pool }: { pool?: string }) {
  const { L } = useLang();
  const reviewIds = pool ? pool.split(",") : undefined;
  const [bank, setBank] = useState<Bank>(reviewIds ? "REVIEW" : "1");
  const [count, setCount] = useState(reviewIds ? Math.min(20, reviewIds.length) : 10);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(!!reviewIds);
  const banks = useFlagBanks();
  const profile = useProfile();
  const savedUnlock = !!profile.counters[L07_UNLOCK];
  const legacyUnlock = !savedUnlock && hasQualifyingFlagHistory(profile.history);
  const unlocked = savedUnlock || legacyUnlock;
  const locked = bank === "7" && !unlocked;
  const canStart = banks && !locked && !!buildPool(bank).length;
  const openAbyss = () => { setBank("7"); setPlaying(false); };

  useEffect(() => {
    if (legacyUnlock) updateProfile(p => { p.counters[L07_UNLOCK] = 1; });
  }, [legacyUnlock]);

  if (!playing || locked) return (
    <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" />
      <div className="setup">
        <p className="lead">{bank === "6" || bank === "7" ? L("识别旗帜，六选一。数字键 1–6 可快速作答。", "Identify the flag from six options. Keys 1–6 answer instantly.") : L("识别旗帜，四选一。数字键 1–4 可快速作答。", "Identify the flag from four options. Keys 1–4 answer instantly.")}</p>
        <Seg label={L("难度", "DIFFICULTY")} value={bank} onChange={setBank} options={(["1", "2", "3", "4", "5", "6", "7"] as Bank[]).map(b => [b, `L0${b} ${L(...LEVELS[b])}${b === "7" && !unlocked ? L(" · 未解锁", " · LOCKED") : ""}`] as [Bank, string])} />
        <Seg label={L("专项题库", "SPECIAL BANKS")} value={bank} onChange={setBank} options={(["WORLD", "TERR", "IDENT"] as Bank[]).map(b => [b, L(...LEVELS[b])] as [Bank, string])} />
        <Seg label={L("题量", "QUESTIONS")} value={count} onChange={setCount} options={[[10, "10"], [20, "20"], [50, "50"], [0, L("无限（3次错误结束）", "Endless (3 strikes)")]]} />
        <button className="btn primary big" data-act="flags-start" disabled={!canStart} onClick={() => { if (canStart) { setPlaying(true); setRun(r => r + 1); } }}>{L("开始", "START")} ▸</button>
        {bank === "5" && <p className="fine">{L("L05 大师：相似旗帜、最难一档国家、地区与领地，以及其他易混国旗；三个干扰项是按颜色布局（含左右镜像）算出的最相似旗帜。", "L05 Master: look-alike groups, the hardest country tier, territories and more easily confused national flags; the three wrong options are the visually closest flags (colour layout, mirror-aware).")}</p>}
        {bank === "6" && <p className="fine warn-msg">{L("L06 不可能：非洲等地的民族与部落旗、冷门的一级行政区旗、早已消失的历史政权旗。六选一，干扰项来自同类的相似旗帜。图片从 Wikimedia Commons 在线加载，每面旗下方标注作者与许可。", "L06 Impossible: ethnic and tribal flags, obscure first-level regions and long-gone historical states. Six options, similar flags of the same kind. Images load from Wikimedia Commons; author and licence are shown under each flag.")}</p>}
        {locked && <p className="fine warn-msg" role="status">{L(
          `解锁 L07：完成 L06 不可能的 ${L07_QUESTIONS} 题单局挑战，正确率至少 75%（答对至少 ${L07_REQUIRED} 题）。`,
          `Unlock L07 by finishing one L06 Impossible run of ${L07_QUESTIONS} questions with at least 75% accuracy (${L07_REQUIRED} correct).`
        )} <button className="btn" onClick={() => { setBank("6"); setCount(L07_QUESTIONS); }}>{L("设置解锁挑战", "SET UP UNLOCK RUN")}</button></p>}
        {bank === "7" && <p className="fine warn-msg">{L(`非洲族群、消失的政权、城堡卫队与要塞旗帜。城堡与要塞独立题库共 ${FORTRESS_FLAGS.length} 面，优先匹配同类干扰项。六选一，答题前隐藏年代和地区提示。`, `African peoples, defunct states, castle guards and fortress flags. ${FORTRESS_FLAGS.length} independent fortress flags with curated peers. Six choices with dates and regions hidden until you answer.`)}</p>}
        <p className="fine">{L("题库规模：", "Pool size: ")}{banks ? buildPool(bank).length : "…"} · {L("国旗与领地旗：hampusborgos/country-flags（公有领域，依据各国法规绘制）。L06–L07 的冷门旗帜：图片来自 Wikimedia Commons，逐面标注作者与许可。", "National and territory flags: hampusborgos/country-flags (public domain, drawn to national specs). L06–L07 obscure flags: images from Wikimedia Commons with author and licence on every flag.")}</p>
      </div>
    </div>
  );
  return <Game key={run} bank={bank} count={count} reviewIds={reviewIds} onRetry={() => setRun(r => r + 1)} onOpenAbyss={openAbyss} />;
}

function Game({ bank, count, reviewIds, onRetry, onOpenAbyss }: { bank: Bank; count: number; reviewIds?: string[]; onRetry: () => void; onOpenAbyss: () => void }) {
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
  const [broken, setBroken] = useState(0);
  const [failedInRow, setFailedInRow] = useState(0);
  const [loadedQuestion, setLoadedQuestion] = useState(-1);

  const q: Q | null = useMemo(() => {
    if (!order.length) return null;
    const id = order[i % order.length];
    const item = itemOf(id);
    let opts: string[];
    if (bank === "7") {
      if (id.startsWith("F")) {
        opts = fortressDistractors(+id.slice(1), rng);
      } else {
        const current = OBSCURE![+id.slice(1)];
        const nearby = (item.look || []).map(j => "O" + j).filter(other =>
          other !== id && OBSCURE![+other.slice(1)]?.file !== current.file && order.includes(other));
        const remaining = order.filter(other => {
          if (other === id || !other.startsWith("O") || nearby.includes(other)) return false;
          const candidate = OBSCURE![+other.slice(1)];
          return candidate.k === current.k && candidate.file !== current.file;
        });
        opts = [...new Set([...shuffle(nearby.slice(0, 8), rng), ...shuffle(remaining, rng)])].slice(0, 5);
      }
    } else if (bank === "6") { // five most confusing same-kind look-alikes (random 5 of the nearest 8)
      opts = shuffle((item.look || []).map(j => "O" + j), rng).slice(0, 5);
    } else if (bank === "5" && LOOK && LOOK[id]) { // three visually nearest flags among countries + territories
      opts = LOOK[id].slice(0, 3);
    } else if (item.terr) opts = shuffle(META!.territories.map(t => t.id).filter(x => x !== id), rng).slice(0, 3);
    else if (bank === "IDENT") opts = distractors(id, 3, rng, { lookalike: true, pool: META!.similar.flat() });
    else if (bank === "4") opts = distractors(id, 3, rng, { lookalike: true });
    else opts = distractors(id, 3, rng);
    return { item, options: shuffle([item, ...opts.map(itemOf)], rng) };
  }, [i]);
  useEffect(() => { t0.current = performance.now(); }, [i]);

  const wrongs = answers.filter(a => !a.ok).length;
  const over = !q || (endless ? wrongs >= 3 : answers.length >= total);

  const waitingForFlag = !!q?.item.url && loadedQuestion !== i;

  function pick(id: string) {
    if (picked || !q || over || waitingForFlag) return;
    const ms = performance.now() - t0.current, ok = id === q.item.id;
    const pts = speedScoreTenths(ok, ms, bank === "6" || bank === "7" ? 15000 : bank === "5" ? 8000 : 10000);
    setPicked(id);
    setScore(s => s + pts);
    if (!q.item.terr && BY_ID[q.item.id]) recordItem("flag", q.item.id, ok); // national flags only (L06 items are not countries)
    if (ok) { combo.hit(); sfx.correct(combo.combo); const el = document.querySelector(".flag-stage"); if (el) { const r = el.getBoundingClientRect(); fx.pop(r.left + r.width / 2, r.top + 10, 20); } }
    else { combo.miss(); sfx.wrong(); }
    const answered = answers.length + 1;
    if (qualifiesForL07(bank, count, answered, answered - wrongs - Number(!ok)) && !getProfile().counters[L07_UNLOCK]) {
      updateProfile(p => { p.counters[L07_UNLOCK] = 1; });
    }
    setAnswers(a => [...a, { q, picked: id, ok, ms, pts }]);
    setTimeout(() => { setPicked(null); setI(n => n + 1); }, ok ? 650 : 1500);
  }
  useEffect(() => { if (over) checkCounters(); }, [over]);

  if (over && answers.length) {
    const correct = answers.filter(a => a.ok).length;
    const avg = answers.reduce((s, a) => s + a.ms, 0) / answers.length;
    const rd: ResultData = {
      mode: "flags", modeLabel: `${L("国旗情报", "Flag Intelligence")} · ${L(...LEVELS[bank])}${endless ? " · ∞" : ` · ${answers.length}`}`,
      norm: correct / answers.length, score: `${fmt1(score)} ${L("分", "pts")}`, xp: correct * 10 * (bank === "7" ? 6 : bank === "6" ? 4 : bank === "5" || bank === "IDENT" ? 2 : 1),
      bestKey: `flags:${bank}:${count}`, bestVal: score,
      stats: [[L("总分", "Score"), fmt1(score)], [L("正确率", "Accuracy"), ((correct / answers.length) * 100).toFixed(1) + "%"], [L("平均反应", "Avg reaction"), (avg / 1000).toFixed(2) + "s"], [L("最长连击", "Best streak"), combo.max], [L("难度", "Difficulty"), L(...LEVELS[bank])], [L("已识别旗帜", "Flags known"), Object.keys(getProfile().flagsSeen).length]],
      extra: qualifiesForL07(bank, count, answers.length, correct) ? <div className="res-actions" role="status">
        <button className="btn primary" onClick={onOpenAbyss}>{L("L07 深渊已解锁 · 进入", "L07 ABYSS UNLOCKED · ENTER")}</button>
      </div> : undefined,
      review: answers.some(a => !a.ok) ? <div className="flag-review">{answers.filter(a => !a.ok).map((a, k) => {
        const you = a.q.options.find(o => o.id === a.picked)!;
        const c = BY_ID[a.q.item.id];
        return <div key={k} className="fr-row">
          <figure><img src={a.q.item.url || flagUrl(a.q.item.flag)} alt="" /><figcaption className="ok">{lang === "zh" ? a.q.item.zh : a.q.item.en}{a.q.item.ctx ? ` · ${lang === "zh" ? a.q.item.ctx[0] : a.q.item.ctx[1]}` : ""}</figcaption></figure>
          <span className="vs">≠</span>
          <figure><img src={you.url || flagUrl(you.flag)} alt="" /><figcaption className="bad">{L("你选了", "You picked")} {lang === "zh" ? you.zh : you.en}</figcaption></figure>
          <p>{c ? brief(c, lang) : ""}{c && similarOf(c.id).length ? <><br />{L("易混旗帜：", "Look-alikes: ")}{similarOf(c.id).map(x => lang === "zh" ? BY_ID[x].zh : BY_ID[x].en).join("、")}</> : null}</p>
        </div>;
      })}</div> : null,
    };
    return <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  if (!q) return <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" /><p className="setup">{L("题库为空。", "This pool is empty.")}</p></div>;
  if (failedInRow >= 5) return <div className="screen"><TopBar code="02" title="FLAG INTELLIGENCE" /><div className="setup" data-flags-offline>
    <p className="warn-msg">{L("此难度的旗帜图片需要联网从 Wikimedia Commons 加载，目前连续几面都没能加载。请检查网络后再试，或先玩 L01–L05（离线可用）。", "Flags in this difficulty load from Wikimedia Commons and several in a row failed. Check your connection, or play L01–L05 (they work offline).")}</p>
    <button className="btn primary" onClick={onRetry}>{L("重试", "Retry")}</button></div></div>;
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
        <div className={`flag-stage ${picked ? (picked === q.item.id ? "ok" : "bad") : ""}`}><img key={q.item.id + i} src={q.item.url || flagUrl(q.item.flag)} alt={L("待识别的旗帜", "Flag to identify")} referrerPolicy="no-referrer"
          onLoad={() => { if (q.item.url) { t0.current = performance.now(); setLoadedQuestion(i); setFailedInRow(0); } }}
          onError={() => { if (q.item.url && !picked) { setBroken(b => b + 1); setFailedInRow(n => n + 1); setI(n => n + 1); } }} /></div>
        {q.item.credit && <p className="flag-credit">{q.item.credit}{picked && q.item.page ? <> · <a href={q.item.page} target="_blank" rel="noopener noreferrer">{L("文件页 / 许可", "File page / licence")}</a></> : null}</p>}
        {broken > 0 && <p className="fine dim">{L(`已跳过 ${broken} 面无法加载的旗帜（需要联网）`, `Skipped ${broken} flag(s) that could not load (needs network)`)}</p>}
        <Choices options={q.options.map(o => ({ id: o.id, label: <span className="opt-l">{lang === "zh" ? o.zh : o.en}{o.ctx && (bank !== "7" || picked) && <small>{lang === "zh" ? o.ctx[0] : o.ctx[1]}</small>}</span> }))} onPick={pick} state={picked ? { picked, correct: q.item.id } : undefined} disabled={!!picked || waitingForFlag} />
      </div>
    </div>
  );
}
