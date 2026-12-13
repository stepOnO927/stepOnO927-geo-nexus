import React, { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { useRoute, parseRoute } from "./router";
import { loadMeta } from "./core/data";
import { onUnlock, type Ach, checkCounters } from "./core/achievements";
import { useSettings, getSettings } from "./core/store";
import { sfx } from "./core/sound";
import Home from "./modes/Home";
import Domination from "./modes/Domination";
import { SettingsPage, ProfilePage, AboutPage } from "./modes/Pages";
import { Loading } from "./ui/common";
import Flags from "./modes/Flags";
import Unknown from "./modes/Unknown";
import Precision from "./modes/Precision";
import CapitalStrike from "./modes/CapitalStrike";
import Chains from "./modes/Chains";
import Silhouette from "./modes/Silhouette";
import Capitals from "./modes/Capitals";
import HigherLower from "./modes/HigherLower";
import Duel from "./modes/Duel";
import Arena, { ArenaBoards } from "./modes/Arena";
import Review from "./modes/Review";
import GdpApp from "./gdp/ui/GdpApp";
import RankHub from "./classic/ui/RankHub";
import { ClassicHub, ClassicMode, Daily, Mastery, Lab, Workshop, Boards, Achievements2, OnlineDuel } from "./classic/ui/Pages";

function Toasts() {
  const [list, setList] = useState<(Ach & { k: number })[]>([]);
  const s = useSettings();
  useEffect(() => onUnlock(a => {
    sfx.unlock();
    const k = Date.now() + Math.random();
    setList(l => [...l, { ...a, k }]);
    setTimeout(() => setList(l => l.filter(x => x.k !== k)), 4200);
  }), []);
  return <div className="toasts" aria-live="polite">{list.map(a => <div key={a.k} className={`toast ${a.rare ? "rare" : ""}`}><small>{s.lang === "zh" ? "成就解锁" : "ACHIEVEMENT UNLOCKED"}</small><b>{s.lang === "zh" ? a.zh[0] : a.en[0]}</b><span>{s.lang === "zh" ? a.zh[1] : a.en[1]}</span></div>)}</div>;
}

function App() {
  const route = useRoute();
  const s = useSettings();
  const [ready, setReady] = useState(false);
  useEffect(() => { loadMeta().then(() => { setReady(true); checkCounters(); }); }, []);
  useEffect(() => {
    document.documentElement.lang = s.lang === "zh" ? "zh-CN" : "en";
    document.documentElement.classList.toggle("reduced-motion", s.reducedMotion);
  }, [s.lang, s.reducedMotion]);
  const { parts, q } = parseRoute(route);
  let page: React.ReactNode;
  if (!ready) page = <Loading />;
  else switch (parts[0]) {
    case undefined: page = <Home />; break;
    case "domination": page = <Domination />; break;
    case "flags": page = <Flags key={route} pool={q.pool} />; break;
    case "unknown": page = <Unknown />; break;
    case "precision": page = <Precision key={route} daily={q.daily === "1"} pool={q.pool} />; break;
    case "capital-strike": page = <CapitalStrike key={route} />; break;
    case "chains": page = <Chains />; break;
    case "silhouette": page = <Silhouette />; break;
    case "capitals": page = <Capitals key={route} pool={q.pool} />; break;
    case "higher": page = <HigherLower />; break;
    case "duel": page = <Duel />; break;
    case "review": page = <Review />; break;
    case "gdp": page = <GdpApp />; break;
    case "classic": page = <ClassicHub />; break;
    case "c": page = <ClassicMode key={route} id={parts[1] || ""} />; break;
    case "rank": page = <RankHub key={route} />; break;
    case "daily": page = <Daily key={route} date={q.d} />; break;
    case "mastery": page = <Mastery />; break;
    case "lab": page = <Lab />; break;
    case "workshop": page = <Workshop />; break;
    case "boards": page = <Boards />; break;
    case "online": page = <Arena key={route} invite={q.room || ""} />; break;
    case "online-quiz": page = <OnlineDuel />; break;
    case "arena-boards": page = <ArenaBoards />; break;
    case "achievements2": page = <Achievements2 />; break;
    case "settings": page = <SettingsPage />; break;
    case "profile": page = <ProfilePage />; break;
    case "about": page = <AboutPage />; break;
    default: page = <Home />;
  }
  return <>{page}<Toasts /></>;
}

createRoot(document.getElementById("root")!).render(<App />);
