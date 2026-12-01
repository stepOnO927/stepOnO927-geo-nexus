import React, { useMemo, useState } from "react";
import { TopBar, useLang, Results, Seg, type ResultData } from "../ui/common";
import { META, flagUrl, type Country } from "../core/data";
import { makeRng, pick } from "../core/rng";
import { sfx } from "../core/sound";
import { fx } from "../core/fx";

type Metric = "area" | "pop" | "density" | "borders";
export const METRICS: Record<Metric, { zh: string; en: string; get: (c: Country) => number; fmt: (v: number, lang: string) => string; note: [string, string] }> = {
  area: { zh: "国土面积更大", en: "Larger area", get: c => c.area, fmt: v => `${v.toLocaleString()} km²`, note: ["面积：mledoze/countries（总面积，km²）", "Area: mledoze/countries (total area, km²)"] },
  pop: { zh: "人口更多", en: "More people", get: c => c.pop, fmt: (v, l) => (l === "zh" ? `${(v / 1e4).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 万` : `${(v / 1e6).toLocaleString("en", { maximumFractionDigits: 2 })} M`), note: ["人口：世界银行 SP.POP.TOTL 2025 年（梵蒂冈：Natural Earth 估计）", "Population: World Bank SP.POP.TOTL, 2025 (Holy See: Natural Earth estimate)"] },
  density: { zh: "人口密度更高", en: "Higher population density", get: c => c.pop / c.area, fmt: v => `${v.toLocaleString("en", { maximumFractionDigits: 1 })} /km²`, note: ["密度 = 上述人口 ÷ 上述面积（同一口径）", "Density = the population above ÷ the area above (same basis)"] },
  borders: { zh: "陆地邻国更多", en: "More land neighbours", get: c => c.borders.length, fmt: v => `${v}`, note: ["陆地邻国：mledoze/countries 边界数据（仅计 195 国）", "Land neighbours: mledoze/countries borders (among the 195)"] },
};
// Coastline length and highest point are not offered: no single, consistently
// measured open dataset is bundled yet, and mixing methods would be unfair.

export default function HigherLower() {
  const { L, lang } = useLang();
  const [metric, setMetric] = useState<Metric | "mix">("mix");
  const [run, setRun] = useState(0);
  if (!run) return (
    <div className="screen"><TopBar code="09" title="HIGHER OR LOWER" />
      <div className="setup">
        <p className="lead">{L("两个国家，选出数值更大的那个。答错即结束，挑战最高连胜。", "Two countries — pick the one with the bigger value. One miss ends the run.")}</p>
        <Seg label={L("指标", "METRIC")} value={metric} onChange={setMetric} options={[["mix", L("混合", "Mixed")], ["area", L("面积", "Area")], ["pop", L("人口", "Population")], ["density", L("人口密度", "Density")], ["borders", L("邻国数", "Neighbours")]]} />
        <button className="btn primary big" onClick={() => setRun(1)}>{L("开始", "START")} ▸</button>
        <ul className="fine">{Object.values(METRICS).map(m => <li key={m.en}>{L(...m.note)}</li>)}</ul>
      </div>
    </div>
  );
  return <Game key={run} metric={metric} onRetry={() => setRun(r => r + 1)} />;
}

function Game({ metric, onRetry }: { metric: Metric | "mix"; onRetry: () => void }) {
  const { L, lang } = useLang();
  const rng = useMemo(() => makeRng(), []);
  const newPair = () => {
    for (;;) {
      const m: Metric = metric === "mix" ? pick(Object.keys(METRICS) as Metric[], rng) : metric;
      const a = pick(META!.countries, rng), b = pick(META!.countries, rng);
      if (a.id !== b.id && METRICS[m].get(a) !== METRICS[m].get(b)) return { m, a, b };
    }
  };
  const [pair, setPair] = useState(newPair);
  const [streak, setStreak] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const M = METRICS[pair.m];
  const winner = M.get(pair.a) > M.get(pair.b) ? pair.a.id : pair.b.id;
  function choose(id: string) {
    if (shown) return;
    setShown(id);
    if (id === winner) { sfx.correct(streak); setTimeout(() => { setStreak(s => s + 1); setShown(null); setPair(newPair()); }, 1100); if ((streak + 1) % 10 === 0) fx.pop(innerWidth / 2, innerHeight / 2); }
    else { sfx.wrong(); setTimeout(() => setOver(true), 1800); }
  }
  if (over) {
    const rd: ResultData = {
      mode: "higher", modeLabel: `${L("地理对决", "Higher or Lower")} · ${metric === "mix" ? L("混合", "Mixed") : L(METRICS[metric].zh, METRICS[metric].en)}`,
      norm: Math.min(1, streak / 30), score: `${streak} ${L("连胜", "streak")}`, xp: streak * 8, bestKey: `higher:${metric}`, bestVal: streak,
      stats: [[L("连胜", "Streak"), streak], [L("标准化", "Normalised as"), L("30 连胜 = 100%", "30 = 100%")]],
      review: <p>{L("最后一题：", "Last pair: ")}{lang === "zh" ? pair.a.zh : pair.a.en} {M.fmt(M.get(pair.a), lang)} · {lang === "zh" ? pair.b.zh : pair.b.en} {M.fmt(M.get(pair.b), lang)}</p>,
    };
    return <div className="screen"><TopBar code="09" title="HIGHER OR LOWER" /><Results data={rd} onRetry={onRetry} /></div>;
  }
  const card = (c: Country) => (
    <button className={`hl-card ${shown ? (c.id === winner ? "ok" : shown === c.id ? "bad" : "") : ""}`} onClick={() => choose(c.id)}>
      <img src={flagUrl(c.flag)} alt="" /><b>{lang === "zh" ? c.zh : c.en}</b>
      <span className="hl-val">{shown ? M.fmt(M.get(c), lang) : "???"}</span>
    </button>
  );
  return (
    <div className="screen game quiz">
      <TopBar code="09" title="HIGHER OR LOWER" />
      <div className="hud"><div className="hud-item"><b>{streak}</b><small>{L("连胜", "STREAK")}</small></div></div>
      <div className="quiz-stage">
        <div className="hl-q">{L(`哪个${M.zh}？`, `${M.en}?`)}</div>
        <div className="hl-pair">{card(pair.a)}<span className="vs">VS</span>{card(pair.b)}</div>
        <p className="fine center">{L(...M.note)}</p>
      </div>
    </div>
  );
}
