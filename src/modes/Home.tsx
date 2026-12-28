import React from "react";
import { Globe } from "../ui/Globe";
import { useLang } from "../ui/common";
import { navigate } from "../router";
import { useProfile, levelOf, useSettings, setSettings } from "../core/store";
import { todayKey } from "../core/rng";
import { sfx } from "../core/sound";

export const MODES: { code: string; path: string; name: string; zh: string; desc: [string, string]; icon: string }[] = [
  { code: "01", path: "/domination", name: "GLOBAL DOMINATION", zh: "全球征服", desc: ["输入名称点亮整张地图", "Type names to light up the map"], icon: "globe" },
  { code: "02", path: "/flags", name: "FLAG INTELLIGENCE", zh: "国旗情报", desc: ["七级难度 · 相似旗帜专项", "7 tiers · look-alike flags"], icon: "flag" },
  { code: "03", path: "/unknown", name: "UNKNOWN NATION", zh: "这是哪个国家？", desc: ["逐条解锁情报，越早答越高分", "Clues unlock over time — guess early"], icon: "intel" },
  { code: "04", path: "/precision", name: "PRECISION STRIKE", zh: "精确定位", desc: ["无边界地图上精确落点", "Pin countries on a borderless map"], icon: "target" },
  { code: "05", path: "/capital-strike", name: "CAPITAL STRIKE", zh: "首都定位", desc: ["在地图上点出首都，越近分越高", "Pin the capital — closer scores more"], icon: "star" },
  { code: "06", path: "/chains", name: "BORDER CHAINS", zh: "边境连锁", desc: ["用陆地邻国连出一条路线", "Build a land route of neighbours"], icon: "chain" },
  { code: "07", path: "/silhouette", name: "SILHOUETTE", zh: "国家剪影", desc: ["只看轮廓，旋转也认得出", "Identify the outline, even rotated"], icon: "shape" },
  { code: "08", path: "/capitals", name: "CAPITAL PROTOCOL", zh: "首都协议", desc: ["国家⇄首都 · 限时连击 · 易混专项", "Country⇄capital · blitz · confusables"], icon: "star" },
  { code: "09", path: "/higher", name: "HIGHER OR LOWER", zh: "地理对决", desc: ["面积、人口、密度、邻国数", "Area, population, density, neighbours"], icon: "updown" },
];

export function Icon({ name }: { name: string }) {
  const p: Record<string, React.ReactNode> = {
    globe: <><circle cx="16" cy="16" r="11" /><path d="M5 16h22M16 5c4 4 4 18 0 22M16 5c-4 4-4 18 0 22" /></>,
    flag: <><path d="M8 27V5" /><path d="M8 6h15l-3 5 3 5H8" /></>,
    intel: <><circle cx="14" cy="14" r="7" /><path d="M19 19l7 7M14 11v3l2 2" /></>,
    target: <><circle cx="16" cy="16" r="10" /><circle cx="16" cy="16" r="4" /><path d="M16 2v6M16 24v6M2 16h6M24 16h6" /></>,
    chain: <><rect x="4" y="12" width="10" height="8" rx="4" /><rect x="18" y="12" width="10" height="8" rx="4" /><path d="M12 16h8" /></>,
    shape: <path d="M9 7l8 2 6-3 3 7-4 4 2 7-8-1-5 4-3-7-4-3 4-5z" />,
    star: <><path d="M16 4l3.5 7.5L27 12l-5.5 5 1.5 8-7-4-7 4 1.5-8L5 12l7.5-.5z" /></>,
    updown: <><path d="M10 26V8M5 13l5-5 5 5M22 6v18M17 19l5 5 5-5" /></>,
    duel: <><path d="M6 26L20 12M20 12l3-6 3 3-6 3M26 26L12 12M12 12L9 6 6 9l6 3" /></>,
    daily: <><rect x="5" y="7" width="22" height="20" rx="2" /><path d="M5 13h22M11 4v6M21 4v6" /></>,
    review: <><path d="M6 16a10 10 0 1 0 3-7" /><path d="M6 5v5h5" /></>,
  };
  return <svg className="icon" viewBox="0 0 32 32" aria-hidden="true">{p[name]}</svg>;
}

export default function Home() {
  const { L, lang } = useLang();
  const prof = useProfile();
  const lv = levelOf(prof.xp);
  const today = todayKey();
  const reviewCount = Object.keys(prof.wrong.flag).length + Object.keys(prof.wrong.capital).length + Object.keys(prof.wrong.precision).length;
  const go = (p: string) => { sfx.click(); navigate(p); };
  return (
    <div className="home">
      <header className="home-nav">
        <div className="logo">GEO<span>//</span>NEXUS</div>
        <nav>
          <button className="btn ghost" onClick={() => go("/profile")}>{L("档案", "PROFILE")}</button>
          <button className="btn ghost" onClick={() => go("/about")}>{L("规则与数据", "RULES & DATA")}</button>
          <button className="btn ghost" onClick={() => go("/settings")} aria-label={L("设置", "Settings")}>⚙</button>
          <button className="btn ghost" onClick={() => setSettings({ lang: lang === "zh" ? "en" : "zh" })}>{lang === "zh" ? "EN" : "中文"}</button>
        </nav>
      </header>
      <section className="hero">
        <div className="hero-text">
          <div className="kicker">{L("全球地理情报中心 · 在线", "GLOBAL GEO-INTELLIGENCE CENTRE · ONLINE")}</div>
          <h1>{L("认识世界，", "Know the world.")}<br /><span>{L("然后征服它。", "Then conquer it.")}</span></h1>
          <p>{L("8 种单人模式、4 种同屏双人对决、真实地理数据与精确到 0.1 分的计分系统。", "8 solo modes, 4 same-device duels, real geographic data and scoring precise to 0.1 point.")}</p>
          <div className="hero-cta">
            <button className="btn primary big" onClick={() => go("/domination")}>{L("开始征服", "START CONQUEST")} ▸</button>
            <button className="btn big" onClick={() => go("/duel")}><Icon name="duel" /> {L("双人对决", "LOCAL DUEL")}</button>
          </div>
          <div className="pilot">
            <div className="lv">LV {lv.level}</div>
            <div className="xpbar"><i style={{ width: `${(lv.into / lv.need) * 100}%` }} /></div>
            <div className="xp">{lv.into}/{lv.need} XP · {prof.games} {L("场", "games")} · {Object.keys(prof.achievements).length} {L("成就", "achievements")}</div>
          </div>
        </div>
        <div className="hero-globe"><Globe /></div>
      </section>
      <section className="special">
        <button className="card daily" onClick={() => go("/precision?daily=1")}>
          <Icon name="daily" /><div><b>{L("每日挑战", "DAILY CHALLENGE")}</b><span>{today} · {L("全球玩家同一题目种子 · 精确定位 5 题", "same seed for every player · 5 Precision Strike targets")}</span></div>
          <em>{prof.daily[today] ? `${L("今日", "Today")}: ${prof.daily[today]}` : L("未完成", "Not played")}</em>
        </button>
        <button className="card" onClick={() => go("/review")}>
          <Icon name="review" /><div><b>{L("智能复习", "SMART REVIEW")}</b><span>{L("经常答错的旗帜、首都与定位", "Flags, capitals and pins you often miss")}</span></div>
          <em>{reviewCount} {L("项", "items")}</em>
        </button>
      </section>
      <button className="classic2-entry arena-entry" data-act="arena" onClick={() => go("/online")}>
        <div><b>GEO//ARENA · {L("联机定位竞技", "ONLINE LOCATION ARENA")}</b><br/><span>{L("1V1 / 2V2 · 首都定位、街景、绝美风景 · 15 秒锁定 · 国家榜", "1V1 / 2V2 · Capitals, streets, scenic photographs · 15-second lock · Country rankings")}</span></div>
        <b>▸</b>
      </button>
      <button className="classic2-entry" data-act="classic2" onClick={() => go("/classic")}>
        <span style={{ fontSize: 46 }}>🏅</span>
        <div><b>CLASSIC II · ATLAS UNLIMITED</b><br /><span>{L("90 级经典段位、晋级考试、知识 Boss、地图点名、坐标大师、时间机器、世界拼图、地理密室、每日挑战、掌握度图鉴、错题研究所与地理工坊。", "90-division classic ranks, promotion exams, knowledge bosses, map callout, coordinates, time machine, world puzzle, escape room, daily challenge, mastery atlas, mistake lab and workshop.")}</span></div>
      </button>
      <button className="gdp-entry" onClick={() => go("/gdp")}>
        <span style={{ fontSize: 46 }}>📈</span>
        <div><b>GDP WARS</b><br /><span>{L("国家拟人养成 RPG：从瑙鲁、图瓦卢这样的小国出发，自动战斗、抽卡、建城、打 Boss、打字竞赛，一路超越到世界 GDP 第一。", "Cartoon nation-RPG: start as a tiny country, auto-battle, summon, build cities, fight bosses and typing races, and climb to #1 in world GDP.")}</span></div>
      </button>
      <section className="modes" aria-label={L("游戏模式", "Game modes")}>
        {MODES.map(m => (
          <button key={m.code} className="mode-card" onClick={() => go(m.path)}>
            <span className="mc-code">MODE {m.code}</span>
            <Icon name={m.icon} />
            <span className="mc-name">{m.name}</span>
            <span className="mc-zh">{m.zh}</span>
            <span className="mc-desc">{L(...m.desc)}</span>
            {prof.bestRaw[m.path.slice(1)] && <span className="mc-best">★ {prof.bestRaw[m.path.slice(1)]}</span>}
          </button>
        ))}
      </section>
      <section className="roadmap">
        <h2>{L("开发中（尚不可玩）", "IN DEVELOPMENT (not playable yet)")}</h2>
        <p>{L("MODE 05 世界视觉（需要逐张核验授权的实拍照片）· MODE 10 历史地图（需要经过核验的历史边界数据）· 在线私人房间（需要服务端判分）· 省/州级地图。在这些功能真正完成前，游戏中不会出现它们的入口。", "MODE 05 World Sight (needs individually licence-checked real photos) · MODE 10 Historical Atlas (needs verified historical boundaries) · Online private rooms (needs server-side validation) · Province/state maps. They will not appear in-game until they genuinely work.")}</p>
      </section>
      <footer className="foot">
        <span>GEO//NEXUS · {L("开源网页地理游戏", "open-source web geography game")}</span>
        <a href="https://github.com/stepOnO927/stepOnO927-geo-nexus" target="_blank" rel="noreferrer">GitHub</a>
        <button className="linklike" onClick={() => go("/about")}>{L("数据来源", "Data sources")}</button>
      </footer>
    </div>
  );
}
