import React, { useMemo } from "react";
import { TopBar, useLang, Seg, Stat } from "../ui/common";
import { useSettings, setSettings, useProfile, levelOf, resetProfile } from "../core/store";
import { ACHIEVEMENTS } from "../core/achievements";
import { useWorld, useMeta } from "../ui/useData";
import { MapView } from "../ui/MapView";
import { CONTS, BY_ID } from "../core/data";
import { CONT_NAMES } from "./Domination";
import { PRECISION_CURVE, CAPITAL_CURVE, CAPITAL_HIT_KM } from "../core/score";
import { navigate } from "../router";

export function SettingsPage() {
  const { L } = useLang();
  const s = useSettings();
  return (
    <div className="screen"><TopBar code="SYS" title={L("设置", "SETTINGS")} />
      <div className="setup">
        <Seg label={L("语言", "LANGUAGE")} value={s.lang} onChange={v => setSettings({ lang: v })} options={[["zh", "简体中文"], ["en", "English"]]} />
        <div className="seg"><div className="seg-label">{L("音量", "VOLUME")} {Math.round(s.volume * 100)}%</div>
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={e => setSettings({ volume: +e.target.value })} aria-label={L("音量", "Volume")} /></div>
        <Seg label={L("声音", "SOUND")} value={s.muted ? 1 : 0} onChange={v => setSettings({ muted: !!v })} options={[[0, L("开", "On")], [1, L("静音", "Muted")]]} />
        <Seg label={L("礼花", "CONFETTI")} value={s.confetti ? 1 : 0} onChange={v => setSettings({ confetti: !!v })} options={[[1, L("开", "On")], [0, L("关", "Off")]]} />
        <Seg label={L("减少动态效果", "REDUCED MOTION")} value={s.reducedMotion ? 1 : 0} onChange={v => setSettings({ reducedMotion: !!v })} options={[[0, L("关", "Off")], [1, L("开", "On")]]} />
        <button className="btn danger" onClick={() => { if (confirmReset(L)) resetProfile(); }}>{L("清除本地档案", "Erase local profile")}</button>
      </div>
    </div>
  );
}
function confirmReset(L: (a: string, b: string) => string) {
  // Inline two-step confirm without a blocking browser dialog.
  const k = "geonexus.reset.armed";
  if (sessionStorage.getItem(k)) { sessionStorage.removeItem(k); return true; }
  sessionStorage.setItem(k, "1");
  const b = document.querySelector(".btn.danger"); if (b) b.textContent = L("再次点击确认清除", "Click again to confirm");
  return false;
}

export function ProfilePage() {
  const { L, lang } = useLang();
  const p = useProfile();
  const data = useWorld();
  const lv = levelOf(p.xp);
  const acc = p.answers ? (p.correct / p.answers) * 100 : 0;
  const worst = Object.entries(p.mastery).filter(([, [c, t]]) => t - c > 0).sort((a, b) => (b[1][1] - b[1][0]) - (a[1][1] - a[1][0])).slice(0, 12);
  const contStats = CONTS.map(ct => {
    let c = 0, t = 0;
    for (const [id, [cc, tt]] of Object.entries(p.mastery)) if (BY_ID[id]?.cont === ct) { c += cc; t += tt; }
    return [ct, c, t] as const;
  });
  const fitTo = useMemo(() => ({ type: "Sphere" }), []);
  return (
    <div className="screen"><TopBar code="ID" title={L("玩家档案", "PILOT PROFILE")} />
      <div className="page">
        <div className="stats-grid">
          <Stat label={L("等级", "LEVEL")} value={`LV ${lv.level}`} accent="cyan" />
          <Stat label="XP" value={p.xp} />
          <Stat label={L("游戏次数", "GAMES")} value={p.games} />
          <Stat label={L("总答题", "ANSWERS")} value={p.answers} />
          <Stat label={L("历史正确率", "ACCURACY")} value={acc.toFixed(1) + "%"} />
          <Stat label={L("识别旗帜", "FLAGS ID'D")} value={Object.keys(p.flagsSeen).length} />
        </div>
        <h3>{L("世界掌握地图", "WORLD MASTERY MAP")}</h3>
        <div className="mastery-map">
          {data && <MapView fitTo={fitTo}>{ctx => data.world.map(f => {
            const m = p.mastery[f.id]; const r = m ? m[0] / m[1] : -1;
            return <path key={f.id + f.en} d={ctx.path(f.g)} className="cty" style={{ fill: r < 0 ? undefined : `hsl(${Math.round(r * 180)}, 85%, ${30 + r * 20}%)` }} />;
          })}</MapView>}
          <div className="legend"><span className="l0">{L("未接触", "unseen")}</span><span className="l1">{L("常错", "weak")}</span><span className="l2">{L("掌握", "mastered")}</span></div>
        </div>
        <h3>{L("各大洲掌握程度", "CONTINENT MASTERY")}</h3>
        <div className="bars">{contStats.map(([ct, c, t]) => <div key={ct} className="bar"><span>{L(...CONT_NAMES[ct])}</span><div><i style={{ width: t ? `${(c / t) * 100}%` : 0 }} /></div><b>{t ? ((c / t) * 100).toFixed(1) + "%" : "—"}</b></div>)}</div>
        <h3>{L("最常答错", "MOST MISSED")}</h3>
        <div className="chips">{worst.length ? worst.map(([id, [c, t]]) => <span key={id} className="chip bad">{BY_ID[id] ? (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en) : id} <small>{t - c}/{t}</small></span>) : <span className="muted">{L("暂无数据", "No data yet")}</span>}</div>
        <h3>{L("成就收藏", "ACHIEVEMENTS")} {Object.keys(p.achievements).length}/{ACHIEVEMENTS.length}</h3>
        <div className="ach-grid">{ACHIEVEMENTS.map(a => {
          const got = p.achievements[a.id];
          const [n, d] = lang === "zh" ? a.zh : a.en;
          return <div key={a.id} className={`ach ${got ? "got" : ""} ${a.rare ? "rare" : ""}`}><b>{n}</b><span>{d}</span>{got && <small>{new Date(got).toLocaleDateString()}</small>}</div>;
        })}</div>
        <h3>{L("最近比赛", "RECENT MATCHES")}</h3>
        <table className="hist"><tbody>{p.history.map((h, i) => <tr key={i}><td>{new Date(h.at).toLocaleString()}</td><td>{h.label}</td><td>{h.score}</td><td className="g">{h.grade}</td></tr>)}</tbody></table>
        {!p.history.length && <p className="muted">{L("还没有比赛记录。", "No matches yet.")}</p>}
      </div>
    </div>
  );
}

export function AboutPage() {
  const { L } = useLang();
  const meta = useMeta();
  return (
    <div className="screen"><TopBar code="DOC" title={L("规则与数据来源", "RULES & DATA SOURCES")} />
      <div className="page prose">
        <h2>{L("精确定位计分公式", "Precision Strike scoring")}</h2>
        <p>{L("点击位置先用真实国界（Natural Earth 1:10m 多边形）判断是否在领土内：在领土内得 1000.0 分。否则计算到该国领土最近点的大圆距离（球面精确算法，地球平均半径 R = 6371.0088 km），距离四舍五入到 0.1 km，再按下列分段线性公式计分，结果精确到 0.1 分。",
          "The click is first tested against the real territory (Natural Earth 1:10m polygons): inside = 1000.0. Otherwise we compute the great-circle distance to the nearest point of the territory (exact spherical method, mean Earth radius R = 6371.0088 km), round it to 0.1 km, and apply the piecewise-linear curve below. Scores are exact to 0.1 point.")}</p>
        <table className="curve"><thead><tr><th>{L("距离 d (km)", "Distance d (km)")}</th><th>{L("得分", "Score")}</th><th>{L("每公里", "Per km")}</th></tr></thead><tbody>
          {PRECISION_CURVE.slice(0, -1).map(([d0, s0], i) => { const [d1, s1] = PRECISION_CURVE[i + 1]; return <tr key={i}><td>{d0} – {d1}</td><td>{s0} − {s0 - s1}·(d − {d0})/{d1 - d0}</td><td>−{((s0 - s1) / (d1 - d0)).toFixed(3)}</td></tr>; })}
          <tr><td>≥ {PRECISION_CURVE[PRECISION_CURVE.length - 1][0]}</td><td>{PRECISION_CURVE[PRECISION_CURVE.length - 1][1]}</td><td>0</td></tr></tbody></table>
        <p>{L("例：955 km → 272.5 分，956 km → 272.0 分；999 km → 250.5 分，998 km → 251.0 分。2500 km 以内，任何两个相差 1 km 的距离得分都不同；再远也不会是 0 分——哪怕点到地球另一面，也至少有 20 分，而且越近分越高。计算全部在整数（0.1 单位）中进行，不存在浮点误差。", "Examples: 955 km → 272.5, 956 km → 272.0; 999 km → 250.5, 998 km → 251.0. Below 2500 km any two distances 1 km apart always score differently; farther away the score never hits 0 — even the far side of the planet earns at least 20, and closer is always better. All arithmetic is done in integer tenths, so there is no floating-point drift.")}</p>
        <h2>{L("首都定位计分公式", "Capital Strike scoring")}</h2>
        <p>{L(`首都是一个点而不是一片领土，所以计算点击位置到首都坐标（Natural Earth 1:10m 居民点）的大圆距离，四舍五入到 0.1 km。${CAPITAL_HIT_KM} km 以内（约一座城市的半径）为直接命中 1000.0 分，之后分段线性递减：`, `A capital is a point, not an area, so we measure the great-circle distance from the click to the capital's coordinates (Natural Earth 1:10m populated places), rounded to 0.1 km. Within ${CAPITAL_HIT_KM} km (roughly a city radius) is a direct hit worth 1000.0; beyond that the score falls piecewise-linearly:`)}</p>
        <table className="curve"><thead><tr><th>{L("距离 d (km)", "Distance d (km)")}</th><th>{L("得分", "Score")}</th><th>{L("每公里", "Per km")}</th></tr></thead><tbody>
          <tr><td>0 – {CAPITAL_HIT_KM}</td><td>1000</td><td>0</td></tr>
          {CAPITAL_CURVE.slice(0, -1).map(([d0, s0], i) => { const [d1, s1] = CAPITAL_CURVE[i + 1]; return <tr key={i}><td>{d0} – {d1}</td><td>{s0} − {s0 - s1}·(d − {d0})/{d1 - d0}</td><td>−{((s0 - s1) / (d1 - d0)).toFixed(3)}</td></tr>; })}
          <tr><td>≥ {CAPITAL_CURVE[CAPITAL_CURVE.length - 1][0]}</td><td>{CAPITAL_CURVE[CAPITAL_CURVE.length - 1][1]}</td><td>0</td></tr></tbody></table>
        <p>{L("例：955 km → 218.0 分，956 km → 217.6 分。10–2000 km 之间每多 1 km 至少少 0.1 分；再远也至少有 20 分。多首都国家以第一首都为目标（如玻利维亚 → 苏克雷，南非 → 比勒陀利亚）。", "Examples: 955 km → 218.0, 956 km → 217.6. Between 10 and 2000 km every extra kilometre costs at least 0.1 point; even farther you still earn at least 20. Countries with several capitals use the primary one (Bolivia → Sucre, South Africa → Pretoria).")}</p>
        <h2>{L("全球征服：暂停与求助", "Global Domination: pause & help")}</h2>
        <p>{L("暂停会停止计时并隐藏地图（Esc 快捷键）。求助会在地图上标出一个你还没找到的目标，并给出大洲区域、首字母和字数、首都、邻国、人口面积和国旗等提示；可再点“直接告诉我”看名称，但仍需自己输入。使用过求助的成绩单独记录，不和无求助成绩比较。", "Pause stops the clock and hides the map (shortcut: Esc). Help marks one target you haven't found yet and gives hints — region, first letter and length, capital, neighbours, population/area and the flag; “Tell me” reveals the name, but you still have to type it. Runs that used help are recorded separately from unassisted runs.")}</p>
        <h3>{L("领土规则", "Territory rules")}</h3>
        <ul>
          <li>{L("目标领土 = Natural Earth 中该国的本土及组成部分（含飞地、所有岛屿、法国海外省等）。依附领地（如新喀里多尼亚、格陵兰）属于独立条目，不计入宗主国。", "Target = the country's Natural Earth admin-0 territory incl. exclaves, all islands and integral overseas parts (e.g. French overseas departments). Dependencies (e.g. New Caledonia, Greenland) are separate and do not count for the sovereign.")}</li>
          <li>{L("台湾计入中国领土；租借地并入领土主权国：拜科努尔 → 哈萨克斯坦，关塔那摩 → 古巴。", "Taiwan counts as part of China; leased areas count for the territorial sovereign: Baikonur → Kazakhstan, Guantánamo → Cuba.")}</li>
          <li>{L("争议或有限承认地区（科索沃、西撒哈拉、北塞浦路斯、索马里兰、克什米尔部分地区等）不计入任何目标；落在这些区域按到目标国最近边界的距离计分。", "Disputed or limited-recognition areas (Kosovo, Western Sahara, Northern Cyprus, Somaliland, parts of Kashmir, etc.) count for no target; a pin there scores by distance to the target's nearest boundary.")}</li>
          <li>{L("跨 180° 经线的国家（斐济、俄罗斯、基里巴斯）按球面计算，不会因地图切割而误判距离。", "Countries crossing 180° (Fiji, Russia, Kiribati) are handled on the sphere; the map seam never distorts distances.")}</li>
          <li>{L("地图使用 Equal Earth 等积投影，避免高纬度面积失真。底图 1:50m 用于显示，计分一律使用 1:10m。", "The map uses the Equal Earth equal-area projection to avoid high-latitude distortion. 1:50m is used for display, scoring always uses 1:10m.")}</li>
        </ul>
        <h2>{L("其他模式计分", "Other modes")}</h2>
        <ul>
          <li>{L("国旗 / 首都 / 剪影 / 对决：答对得 500 分 + 速度奖励（10 秒内线性递减，最高 500），精确到 0.1。评级按正确率标准化。", "Flags / Capitals / Silhouette / Duels: 500 for a correct answer + speed bonus decaying linearly over 10 s (max 500), to 0.1. Grades are normalised by accuracy.")}</li>
          <li>{L("这是哪个国家？：第 1–5 条情报答对分别得 1000/800/600/400/200，每次猜错 −100，单题最低 0。", "Unknown Nation: 1000/800/600/400/200 at clue 1–5, −100 per wrong guess, floor 0 per round.")}</li>
          <li>{L("边境连锁：最短路线 1000 分；每多一步 −150，每次错误输入 −50，30 秒后每秒 −2。", "Border Chains: 1000 for a shortest route; −150 per extra hop, −50 per invalid entry, −2 per second after 30 s.")}</li>
          <li>{L("评级：S+ 100% · S ≥95% · A ≥85% · B ≥70% · C ≥50% · D ≥30% · F <30%（标准化成绩）。", "Grades: S+ 100% · S ≥95% · A ≥85% · B ≥70% · C ≥50% · D ≥30% · F <30% (normalised).")}</li>
        </ul>
        <h2>{L("数据来源", "Data sources")}</h2>
        <ul>{meta && Object.entries(meta.sources).map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}</ul>
        <p>{L("首都中文名、多首都规则、国旗难度分级为人工整理（见 scripts/curated.py），上游中文译名错误（如多米尼克/多米尼加）已修正。", "Chinese capital names, multi-capital rules and flag tiers are hand-curated (scripts/curated.py); upstream Chinese-name errors (e.g. Dominica vs Dominican Republic) are corrected.")}</p>
        <p><a href="https://github.com/stepOnO927/stepOnO927-geo-nexus" target="_blank" rel="noreferrer">github.com/stepOnO927/stepOnO927-geo-nexus</a></p>
      </div>
    </div>
  );
}
