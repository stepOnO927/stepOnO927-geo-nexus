import React, { useEffect, useMemo, useRef, useState } from "react";
import { geoAzimuthalEqualArea, geoPath, geoCentroid, geoArea } from "d3-geo";
import { TopBar, useLang, useCombo, ComboBanner, Results, Seg, Choices, type ResultData, NextButton } from "../ui/common";
import { META, BY_ID, loadHiRes } from "../core/data";
import { makeRng, shuffle } from "../core/rng";
import { countryIndex, parseAnswers } from "../core/parse";
import { speedScoreTenths, fmt1 } from "../core/score";
import { distanceKm } from "../core/geo";
import { sfx } from "../core/sound";
import { recordItem } from "../core/store";
import { brief } from "./quiz";

type Diff = 1 | 2 | 3 | 4 | 5;
const DIFFS: Record<Diff, [string, string]> = { 1: ["简单", "EASY"], 2: ["普通", "NORMAL"], 3: ["困难", "HARD"], 4: ["专家", "EXPERT"], 5: ["大师", "MASTER"] };
const MAX_KM = 2500; // parts farther than this from the main landmass are not drawn (see rules)

/**
 * Silhouette geometry: true shape from 1:10m data in an equal-area azimuthal
 * projection centred on the country (no Mercator distortion). Islands and
 * exclaves within 2500 km of the main polygon are kept; very remote overseas
 * parts (e.g. French Guiana for France) are omitted so the shape stays legible.
 */
async function silhouette(id: string, stripHoles: boolean) {
  const g = await loadHiRes(id);
  const polys = g.geom.coordinates.map(p => ({ p, a: geoArea({ type: "Polygon", coordinates: p } as any) }));
  polys.sort((x, y) => y.a - x.a);
  const main = geoCentroid({ type: "Polygon", coordinates: polys[0].p } as any) as [number, number];
  const keep = polys.filter(x => distanceKm(main, geoCentroid({ type: "Polygon", coordinates: x.p } as any) as [number, number]) <= MAX_KM)
    .map(x => (stripHoles ? [x.p[0]] : x.p));
  return { type: "MultiPolygon", coordinates: keep, center: geoCentroid({ type: "MultiPolygon", coordinates: keep } as any) };
}

export default function Silhouette() {
  const { L } = useLang();
  const [diff, setDiff] = useState<Diff>(1);
  const [run, setRun] = useState(0);
  if (!run) return (
    <div className="screen"><TopBar code="07" title="SILHOUETTE" />
      <div className="setup">
        <p className="lead">{L("只显示国家的真实轮廓（1:10m 精度、等积方位投影、保留岛屿与飞地）。10 题。", "Only the country's true outline (1:10m, equal-area azimuthal projection, islands and exclaves kept). 10 rounds.")}</p>
        <Seg label={L("难度", "DIFFICULTY")} value={diff} onChange={setDiff} options={([1, 2, 3, 4, 5] as Diff[]).map(d => [d, L(...DIFFS[d])] as [Diff, string])} />
        <p className="fine">{[L("简单：知名国家，正常方向，四选一", "Easy: well-known, upright, 4 choices"), L("普通：较少见国家，四选一", "Normal: less common, 4 choices"), L("困难：选项为同一地区面积相近的国家", "Hard: options are similar-sized neighbours"), L("专家：随机旋转", "Expert: random rotation"), L("大师：随机旋转 + 去除内部细节 + 自由输入", "Master: rotation + no inner detail + free typing")][diff - 1]}</p>
        <button className="btn primary big" onClick={() => setRun(1)}>{L("开始", "START")} ▸</button>
      </div>
    </div>
  );
  return <Game key={run} diff={diff} onRetry={() => setRun(r => r + 1)} />;
}

interface Ans { id: string; ok: boolean; pts: number; ms: number; picked?: string }

function Game({ diff, onRetry }: { diff: Diff; onRetry: () => void }) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const order = useMemo(() => {
    const cs = META!.countries.filter(c => !c.tiny && (diff === 1 ? c.tier <= 2 : diff === 2 ? c.tier >= 3 : true));
    return shuffle(cs.map(c => c.id), rng).slice(0, 10);
  }, []);
  const idx = useMemo(() => countryIndex(META!.countries), []);
  const [i, setI] = useState(0);
  const [shape, setShape] = useState<{ d: string; rot: number } | null>(null);
  const [answers, setAnswers] = useState<Ans[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const combo = useCombo();
  const t0 = useRef(0);
  const id = order[i];
  const c = BY_ID[id];

  const options = useMemo(() => {
    if (!c || diff === 5) return [];
    const cs = META!.countries.filter(x => x.id !== id && !x.tiny);
    let pool = diff === 3 ? cs.filter(x => x.cont === c.cont).sort((a, b) => Math.abs(Math.log(a.area / c.area)) - Math.abs(Math.log(b.area / c.area))).slice(0, 6) : cs.filter(x => x.cont === c.cont);
    if (pool.length < 3) pool = cs;
    return shuffle([c, ...shuffle(pool, rng).slice(0, 3)], rng).map(x => ({ id: x.id, label: lang === "zh" ? x.zh : x.en }));
  }, [i, lang]);

  useEffect(() => {
    if (!c) return;
    setShape(null);
    silhouette(id, diff === 5).then(g => {
      const proj = geoAzimuthalEqualArea().rotate([-g.center[0], -g.center[1]]).fitExtent([[20, 20], [380, 380]], g as any);
      setShape({ d: geoPath(proj)(g as any) as string, rot: diff >= 4 ? Math.floor(rng() * 360) : 0 });
      t0.current = performance.now();
    });
  }, [i]);

  function answer(pid: string | undefined) {
    if (picked || !shape) return;
    const ms = performance.now() - t0.current, ok = pid === id;
    const pts = speedScoreTenths(ok, ms, 15000);
    setPicked(pid || "none");
    recordItem("country", id, ok);
    if (ok) { combo.hit(); sfx.correct(combo.combo); } else { combo.miss(); sfx.wrong(); }
    setAnswers(a => [...a, { id, ok, pts, ms, picked: pid }]);
  }
  const next = () => { setPicked(null); setInput(""); setI(x => x + 1); };

  if (i >= order.length) {
    const correct = answers.filter(a => a.ok).length, total = answers.reduce((s, a) => s + a.pts, 0);
    const rd: ResultData = {
      mode: "silhouette", modeLabel: `${L("国家剪影", "Silhouette")} · ${L(...DIFFS[diff])}`, norm: correct / answers.length, score: `${fmt1(total)} ${L("分", "pts")}`, xp: correct * 12 * diff / 2,
      bestKey: `silhouette:${diff}`, bestVal: total,
      stats: [[L("总分", "Score"), fmt1(total)], [L("正确", "Correct"), `${correct}/${answers.length}`], [L("平均用时", "Avg time"), (answers.reduce((s, a) => s + a.ms, 0) / answers.length / 1000).toFixed(2) + "s"], [L("最长连击", "Best streak"), combo.max]],
      review: <div className="chips">{answers.filter(a => !a.ok).map((a, k) => <span key={k} className="chip bad">{lang === "zh" ? BY_ID[a.id].zh : BY_ID[a.id].en}</span>)}</div>,
    };
    return <div className="screen"><TopBar code="07" title="SILHOUETTE" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  return (
    <div className="screen game quiz">
      <TopBar code="07" title="SILHOUETTE" right={<span className="tb-stat">{L(...DIFFS[diff])}</span>} />
      <div className="hud">
        <div className="hud-item"><b>{i + 1}</b>/10<small>{L("题", "Q")}</small></div>
        <div className="hud-item"><b>{fmt1(answers.reduce((s, a) => s + a.pts, 0))}</b><small>{L("分数", "SCORE")}</small></div>
        <div className="hud-item"><b>{combo.combo}</b><small>{L("连击", "STREAK")}</small></div>
      </div>
      <div className="quiz-stage">
        <ComboBanner banner={combo.banner} combo={combo.combo} />
        <div className={`sil-stage ${picked ? (picked === id ? "ok" : "bad") : ""}`}>
          <svg viewBox="0 0 400 400" role="img" aria-label={L("国家轮廓", "Country outline")}>
            {shape ? <path d={shape.d} transform={`rotate(${shape.rot} 200 200)`} className="sil" /> : <text x="200" y="200" className="sil-load">…</text>}
          </svg>
        </div>
        {picked && <div className="sil-answer">{picked === id ? "✔" : "✕"} <b>{lang === "zh" ? c.zh : c.en}</b><small>{brief(c, lang)}</small><NextButton onClick={next}>{L("下一题", "NEXT")} ▸</NextButton></div>}
        {diff < 5 ? <Choices options={options} onPick={answer} state={picked ? { picked, correct: id } : undefined} disabled={!!picked || !shape} />
          : !picked && <div className="answer-box"><input value={input} autoFocus onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && answer(parseAnswers(input, idx).ids[0])} placeholder={L("这是哪个国家？", "Which country?")} aria-label={L("国家名", "Country")} /><button className="btn primary" onClick={() => answer(parseAnswers(input, idx).ids[0])}>{L("提交", "SUBMIT")}</button><button className="btn ghost" onClick={() => answer(undefined)}>{L("跳过", "SKIP")}</button></div>}
      </div>
    </div>
  );
}
