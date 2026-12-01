import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { CFG, stageScale } from "../config";
import * as E from "../engine";
import { War, W } from "../war";
import * as Q from "../squad";
import { WarScene, TeamPanel, CivPanel, Hero } from "./War";
import { SceneView } from "./Scene";
import { StagesPanel, ChapterUnlock, sceneInfo } from "./Stages";
import { DevPanel, TutorialBubble } from "./Meta";
import { sceneForStage, chapterOf, SCENE } from "../stages";
import { playMusic, stopMusic } from "../music";
import { HEROES, MONSTERS, RIVAL_LINES } from "../content";
import { CITY_NAME } from "../content2";
import { HIDDEN } from "../metadata";
import { LIMITED } from "../content6";
import { SPECIALS } from "../content7";
const HIDDEN_NAME = Object.fromEntries([...HIDDEN.map(h => [h.id, h.name]), ...LIMITED.map(l => [l.id, l.name]), ...SPECIALS.map(x => [x.id, x.name])]) as Record<string, [string, string]>;
import { asset, loadMeta, BY_ID, type Meta } from "../../core/data";
import { getProfile } from "../../core/store";
import { useLang } from "../../ui/common";
import { navigate } from "../../router";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { CountryChar, Monster, FlagFace, type Pose } from "./Char";
import { RosterPanel, GearPanel, CitiesPanel, RankPanel, MorePanel } from "./Panels";
import { BagPanel } from "./Bag";
import { drainPending } from "../../classic/store";
import { AssetsPanel } from "./Assets";
import { assetRates } from "../assets";
import { fmtBig, fin } from "../../core/bignum";
import { getSettings } from "../../core/store";
import { GachaPanel } from "./Gacha";
import { BossPanel } from "./BossUI";
import { RacePanel } from "./RaceUI";

// ---------------- live game context ----------------
export interface Live {
  war: War; elite: boolean; spawnAt: number; nEnemies: number;
  earnedT: number; earnedG: number; rateClock: number; saveClock: number; rankClock: number; bossClock: number;
  victoryUntil: number; paused: boolean; lootLog: string[]; killsSeen: number;
}
interface Ctx { s: E.Save; world: E.WorldData; meta: Meta; live: React.MutableRefObject<Live | null>; frame: number; bump: () => void; save: () => void; setPaused: (p: boolean) => void; banner: (b: BannerT) => void }
const GameCtx = createContext<Ctx | null>(null);
export const useGame = () => useContext(GameCtx)!;
export type BannerT = { kind: "overtake" | "info" | "unlock"; id?: string; text: string; sub?: string };

export function fmtMoney(m: number, lang: "zh" | "en") {
  // GDP in millions of USD — very large values go through the big-number formatter (never Infinity / NaN)
  const v = fin(m) * 1e6; const st = getSettings().numStyle || "short";
  if (st !== "short" || v >= 1e15) return (lang === "en" ? "$" : "") + fmtBig(v, lang, st);
  if (lang === "zh") { if (v >= 1e12) return `${(v / 1e12).toFixed(2)} 万亿`; if (v >= 1e8) return `${(v / 1e8).toFixed(2)} 亿`; if (v >= 1e4) return `${(v / 1e4).toFixed(1)} 万`; return v.toFixed(0); }
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`; if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`; if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`; return `$${(v / 1e3).toFixed(0)}K`;
}
/** Compact number (K/M/B/T/Qa/Qi… then scientific). Follows the global number-style setting. */
export function fmtNum(n: number | bigint) {
  const st = getSettings().numStyle || "short";
  if (typeof n === "number") { n = fin(n); if (st === "short" && Math.abs(n) < 1e4) return Math.floor(n).toLocaleString(); }
  return fmtBig(n, "en", st);
}
export const hname = (id: string, lang: "zh" | "en") => (HIDDEN_NAME[id] ? HIDDEN_NAME[id][lang === "zh" ? 0 : 1] : CITY_NAME[id] ? CITY_NAME[id][lang === "zh" ? 0 : 1] : E.CIV[id] ? E.CIV[id].name[lang === "zh" ? 0 : 1] : BY_ID[id] ? (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en) : id);

function loadSave(): E.Save | null {
  try { const x = localStorage.getItem(E.SAVE_KEY); return x ? E.validate(JSON.parse(x)) : null; } catch { return null; }
}

type Tab = "battle" | "world" | "dev" | "team" | "heroes" | "civs" | "gear" | "gacha" | "bag" | "assets" | "cities" | "boss" | "race" | "rank" | "more";

export default function GdpApp() {
  const { L, lang } = useLang();
  const [world, setWorld] = useState<E.WorldData | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [s, setS] = useState<E.Save | null>(() => loadSave());
  const [frame, setFrame] = useState(0);
  const [tab, setTab] = useState<Tab>("battle");
  const [chapterShow, setChapterShow] = useState(0);
  const [offline, setOffline] = useState<ReturnType<typeof E.applyOffline>>(null);
  const [banners, setBanners] = useState<(BannerT & { k: number })[]>([]);
  const live = useRef<Live | null>(null);
  const sRef = useRef(s); sRef.current = s;

  useEffect(() => { fetch(asset("data/gdp/world.json")).then(r => r.json()).then(w => { Q.setStats(w); setWorld(w); }); loadMeta().then(setMeta); }, []);
  const save = useCallback(() => { const x = sRef.current; if (!x) return; x.lastSeen = Date.now(); try { localStorage.setItem(E.SAVE_KEY, JSON.stringify(x)); } catch { } }, []);
  const banner = useCallback((b: BannerT) => { const k = Math.random(); setBanners(l => [...l.slice(-2), { ...b, k }]); setTimeout(() => setBanners(l => l.filter(x => x.k !== k)), 4200); }, []);

  // offline gains + knowledge link on load
  useEffect(() => {
    if (!s || !world) return;
    const g = E.applyOffline(s); if (g) setOffline(g);
    const p = getProfile(); const rng = E.rngOf(s);
    const k = E.syncKnowledge(s, p.correct, p.achievements, rng);
    if (k.granted.includes("oneSweep")) banner({ kind: "unlock", text: L("一刀切武器已解锁", "One Sweep weapon unlocked"), sub: L("来自主游戏的“一刀切”成就", "From your ONE SWEEP achievement") });
    { const n = drainPending(s); if (n) banner({ kind: "unlock", text: L(`经典模式奖励已到账 ×${n}`, `Classic rewards delivered ×${n}`), sub: L("段位、每日挑战与成就奖励", "Rank, daily and achievement rewards") }); }
    const dg = E.claimDailyGems(s); if (dg) banner({ kind: "unlock", text: L(`每日补给 💎 +${dg}`, `Daily supply 💎 +${dg}`), sub: L("每天登录可领取一次宝石", "Gems once per day") });
    E.refreshBosses(s); save();
  }, [!!s, !!world]);

  // ---------------- the idle loop (runs while GDP WARS is open) ----------------
  useEffect(() => {
    if (!s || !world) return;
    const spawn = (L0?: Live): Live => {
      const rng = E.rngOf(s); const { war, heroes } = Q.makeWar(s, rng);
      // HP carries over between waves (+15% recovery, never below 15%)
      if (L0) for (const h of heroes) { const old = L0.war.heroesP().find(x => x.id === h.id); if (old) h.hp = Math.min(h.maxHp, Math.max(h.maxHp * 0.15, (old.dead ? 0 : old.hp / old.maxHp) * h.maxHp + h.maxHp * 0.15)); }
      const w = Q.waveSpecs(s, rng, heroes.length); war.placeEnemies(w.specs);
      return { war, elite: w.elite, spawnAt: 0, nEnemies: w.specs.length, earnedT: L0?.earnedT || 0, earnedG: L0?.earnedG || 0, rateClock: L0?.rateClock || 0, saveClock: L0?.saveClock || 0, rankClock: L0?.rankClock || 0, bossClock: L0?.bossClock || 0, victoryUntil: 0, paused: L0?.paused || false, lootLog: L0?.lootLog || [], killsSeen: 0 };
    };
    live.current = spawn();
    const dt = W.dt;
    const id = setInterval(() => {
      const lv = live.current!; const now = performance.now();
      if (!lv.paused) {
        s.playSeconds += dt; s.worldHours += dt / 3600;
        const lead = s.team.slots.find(Boolean) || s.leader;
        const { econ } = E.heroMods(s, lead);
        const inc = E.cityIncome(s, econ) * dt; s.res.treasury += inc; lv.earnedT += inc;
        { const ar = assetRates(s); if (ar.gdp || ar.mats || ar.gold) { s.res.gdp += ar.gdp * dt; s.res.mats += ar.mats * dt; s.res.gold += ar.gold * dt; lv.earnedG += ar.gdp * dt; } }
        if (lv.spawnAt) { if (now >= lv.spawnAt) live.current = spawn(lv); }
        else {
          lv.war.tick(dt);
          const o = lv.war.result;
          if (o) {
            const h0 = lv.war.heroesP()[0]; const fin = { ...E.heroFinal(s, lead), treasury: E.heroFinal(s, lead).treasury + (lv.war.teamAura.treasury || 0) };
            const rng = E.rngOf(s);
            if (o === "win") {
              let tT = 0, tG = 0;
              for (let i = 0; i < lv.nEnemies; i++) {
                const r = E.killReward(s, econ, fin, lv.elite, lv.war.lootMult, rng); E.grant(s, r); tT += r.treasury; tG += r.gdp;
                if (r.gear) { lv.lootLog.unshift(`${E.GEAR[r.gear.id].rarity} ${E.GEAR[r.gear.id].name[lang === "zh" ? 0 : 1]}`); sfx.unlock(); }
              }
              lv.earnedT += tT; lv.earnedG += tG;
              if (lv.elite) { s.stats.elites++; lv.victoryUntil = now + 1200; sfx.victory(); }
              const sc = lv.war.env?.scene.id; if (sc) { const r = (s.scenes[sc] ||= { wins: 0, best: 0 }); r.wins++; r.best = Math.max(r.best, s.stage); }
              E.advanceWave(s, true, Date.now());
              const hsr = Object.values(s.equip[lead] || {}).flat().some(u => s.gear.find(g => g.uid === u)?.id === "hsr");
              lv.spawnAt = now + (lv.elite ? 1600 : hsr ? 600 : 900);
            } else {
              E.advanceWave(s, false, Date.now()); lv.spawnAt = now + 1500; sfx.wrong();
              lv.lootLog.unshift(L("战败撤退 —— 30 秒后恢复推进", "Defeated — retreating, push resumes in 30 s"));
            }
            void h0; lv.lootLog = lv.lootLog.slice(0, 6);
          }
        }
        lv.rateClock += dt;
        if (lv.rateClock >= 10) { s.rate.t = s.rate.t * 0.7 + (lv.earnedT / lv.rateClock) * 0.3; s.rate.g = s.rate.g * 0.7 + (lv.earnedG / lv.rateClock) * 0.3; lv.earnedT = lv.earnedG = 0; lv.rateClock = 0; }
        lv.rankClock += dt;
        if (lv.rankClock >= 2) {
          lv.rankClock = 0;
          const fresh = E.checkOvertakes(s, world);
          if (fresh.length) { const top = fresh[0]; banner({ kind: "overtake", id: top, text: L(`超越 ${hname(top, "zh")}！`, `You passed ${hname(top, "en")}!`), sub: L(...RIVAL_LINES[Math.floor(Math.random() * RIVAL_LINES.length)]) }); sfx.combo(2); fx.pop(innerWidth / 2, 120, 40); }
        }
      }
      lv.bossClock += dt; if (lv.bossClock >= 1) { lv.bossClock = 0; E.refreshBosses(s);
        const chN = chapterOf(s.maxStage).n; if (chN > (s.chapterSeen || 1)) { s.chapterSeen = chN; setChapterShow(chN); } }
      lv.saveClock += dt; if (lv.saveClock >= 5) { lv.saveClock = 0; save(); }
      setFrame(f => f + 1);
    }, dt * 1000);
    const onHide = () => save();
    addEventListener("beforeunload", onHide); document.addEventListener("visibilitychange", onHide);
    return () => { clearInterval(id); removeEventListener("beforeunload", onHide); document.removeEventListener("visibilitychange", onHide); save(); };
  }, [s, world]);

  const ctx = useMemo(() => s && world && meta ? { s, world, meta, live, frame, bump: () => { setFrame(f => f + 1); save(); }, save, setPaused: (p: boolean) => { if (live.current) live.current.paused = p; }, banner } : null, [s, world, meta, frame]);

  if (!world || !meta) return <div className="gdp"><div className="gdp-loading">{L("正在印钞……", "Printing money…")}</div></div>;
  if (!s) return <StarterPick world={world} onPick={id => { const ns = E.newSave(id, world); setS(ns); localStorage.setItem(E.SAVE_KEY, JSON.stringify(ns)); }} />;

  const tabs: [Tab, string, string][] = [["battle", "⚔️", L("战斗", "Battle")], ["world", "🌏", L("世界", "World")], ["dev", "🧪", L("发展", "Develop")], ["team", "🛡️", L("小队", "Squad")], ["heroes", "🧍", L("角色", "Heroes")], ["civs", "🏺", L("文明", "Civs")], ["gear", "🏛️", L("装备", "Gear")], ["gacha", "🎰", L("召唤", "Summon")], ["bag", "🎒", L("背包", "Bag")], ["assets", "🏬", L("总部", "HQ")], ["cities", "🏙️", L("城市", "Cities")], ["boss", "👹", L("Boss", "Bosses")], ["race", "⌨️", "GDP RACE"], ["rank", "🏆", L("排行", "Ranking")], ["more", "☰", L("更多", "More")]];
  const rank = E.leaderboard(s, world).findIndex(r => r.player) + 1;
  const bossReady = Object.values(s.bosses).reduce((a, b) => a + b.charges, 0);
  return (
    <GameCtx.Provider value={ctx!}>
      <div className="gdp">
        <header className="gdp-top">
          <button className="gbtn small" onClick={() => { save(); navigate("/"); }}>‹ GEO//NEXUS</button>
          <div className="gdp-logo">GDP <b>WARS</b></div>
          <div className="res">
            <span title={L("GDP（经济规模）", "GDP")}>📈 {fmtMoney(s.res.gdp, lang)}</span>
            <span title={L("国库资金", "Treasury")}>💰 {fmtNum(s.res.treasury)}</span>
            <span className="gems" title={L("宝石（召唤用）", "Gems (summons)")}>💎 {fmtNum(s.res.gems)}</span>
            <span title={L("黄金储备", "Gold")}>🥇 {fmtNum(s.res.gold)}</span>
            <span title={L("地理知识点", "Knowledge")}>🧠 {fmtNum(s.res.kp)}</span>
            <span title={L("装备材料", "Materials")}>🔩 {fmtNum(s.res.mats)}</span>
            <span className="rank" title={L("世界 GDP 排名", "World GDP rank")}>🌍 #{rank}</span>
          </div>
        </header>
        <main className="gdp-main">
          {chapterShow > 0 && <ChapterUnlock n={chapterShow} onClose={() => setChapterShow(0)} />}
          <MusicDirector tab={tab} />
          {tab === "battle" && <BattleView />}
          {tab === "world" && <StagesPanel />}
          {tab === "dev" && <DevPanel />}
          <TutorialBubble />
          {tab === "team" && <TeamPanel />}
          {tab === "heroes" && <RosterPanel />}
          {tab === "civs" && <CivPanel />}
          {tab === "gear" && <GearPanel />}
          {tab === "gacha" && <GachaPanel />}
          {tab === "bag" && <BagPanel />}
          {tab === "assets" && <AssetsPanel />}
          {tab === "cities" && <CitiesPanel />}
          {tab === "boss" && <BossPanel />}
          {tab === "race" && <RacePanel />}
          {tab === "rank" && <RankPanel />}
          {tab === "more" && <MorePanel onReset={() => { localStorage.removeItem(E.SAVE_KEY); setS(null); }} />}
        </main>
        <nav className="gdp-tabs">{tabs.map(([k, ic, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => { sfx.click(); setTab(k); }}><i>{ic}</i><span>{l}</span>{k === "boss" && bossReady > 0 && <em>{bossReady}</em>}{k === "bag" && (s.items?.talisman || 0) > 0 && <em>{s.items.talisman}</em>}</button>)}</nav>
        {offline && <div className="gdp-modal" role="dialog"><div className="card"><h2>{L("离线收益", "While you were away")}</h2>
          <p>{L(`你离开了 ${(offline.secs / 3600).toFixed(1)} 小时，计入 ${offline.hours.toFixed(1)} 小时（上限 ${CFG.economy.offlineCapHours} 小时，效率 ${CFG.economy.offlineEfficiency * 100}%）。`, `Away ${(offline.secs / 3600).toFixed(1)} h; counted ${offline.hours.toFixed(1)} h (cap ${CFG.economy.offlineCapHours} h at ${CFG.economy.offlineEfficiency * 100}%).`)}</p>
          <p className="big">💰 +{fmtNum(offline.treasury)} · 📈 +{fmtMoney(offline.gdp, lang)}</p>
          <button className="gbtn primary" onClick={() => setOffline(null)}>{L("收下", "Collect")}</button></div></div>}
        <div className="gdp-banners">{banners.map(b => <div key={b.k} className={`gbanner ${b.kind}`}>{b.id && <FlagFace id={b.id} size={64} expr="sad" />}<div><b>{b.text}</b>{b.sub && <span>“{b.sub}”</span>}</div></div>)}</div>
      </div>
    </GameCtx.Provider>
  );
}

function StarterPick({ world, onPick }: { world: E.WorldData; onPick: (id: string) => void }) {
  const { L, lang } = useLang();
  const [sel, setSel] = useState(E.STARTERS[0]);
  const h = E.HERO[sel];
  return (
    <div className="gdp starter">
      <header className="gdp-top"><button className="gbtn small" onClick={() => navigate("/")}>‹ GEO//NEXUS</button><div className="gdp-logo">GDP <b>WARS</b></div><div /></header>
      <div className="starter-body">
        <h1>{L("选择你的小国家", "Pick your tiny nation")}</h1>
        <p className="sub">{L("从世界 GDP 排行榜的末尾出发，一路超越到世界第一。每个初始国家都有独立的成长路线。", "Start near the bottom of the world GDP table and climb to #1. Every starter has its own growth route.")}</p>
        <div className="starter-row">{E.STARTERS.map(id => (
          <button key={id} className={`starter-card ${sel === id ? "on" : ""}`} onClick={() => { sfx.click(); setSel(id); }}>
            <CountryChar id={id} body={world.bodies[id]} face={world.faces[id]} anim={E.HERO[id].anim} pose={sel === id ? "dance" : "idle"} size={120} />
            <b>{hname(id, lang)}</b><small className={`rar r-${E.HERO[id].rarity}`}>{E.HERO[id].rarity}</small>
            <span>{E.HERO[id].title[lang === "zh" ? 0 : 1]}</span>
            <em>{L("真实 GDP 背景：", "Real-world GDP: ")}{fmtMoney(world.countries[id].gdp, lang)} ({world.countries[id].gdpYear})</em>
          </button>))}</div>
        <div className="starter-info">
          <p><b>{h.passive.name[lang === "zh" ? 0 : 1]}</b> — {h.passive.desc[lang === "zh" ? 0 : 1]}</p>
          {h.passive.unlock && <p><b>{h.passive.unlock.name[lang === "zh" ? 0 : 1]}</b> — {h.passive.unlock.desc[lang === "zh" ? 0 : 1]}</p>}
          <p><b>{h.active.name[lang === "zh" ? 0 : 1]}</b> — {h.active.desc[lang === "zh" ? 0 : 1]}</p>
          <p><b>{h.ult.name[lang === "zh" ? 0 : 1]}</b> — {h.ult.desc[lang === "zh" ? 0 : 1]}</p>
          <p className="muted">{L("弱点：", "Weakness: ")}{h.weak[lang === "zh" ? 0 : 1]}</p>
        </div>
        <button className="gbtn primary big" onClick={() => onPick(sel)}>{L(`以 ${hname(sel, "zh")} 开局`, `Start as ${hname(sel, "en")}`)} ▸</button>
        <p className="muted small">{L("现实 GDP 只用作背景与 AI 起点，不决定战斗力。游戏不涉及真实货币。", "Real GDP is background only and never sets combat power. No real money involved.")}</p>
      </div>
    </div>
  );
}

// ---------------- music: scene style while fighting, boss track in boss fights ----------------
function MusicDirector({ tab }: { tab: string }) {
  const { s, live } = useGame();
  const lv = live.current; const scene = lv?.war.env?.scene.id;
  useEffect(() => {
    if (!s.gfx.music) { stopMusic(); return; }
    if (tab === "boss") return; // the boss fight starts its own track
    if (scene) playMusic(SCENE[scene].music);
  }, [tab, scene, s.gfx.music]);
  useEffect(() => () => stopMusic(), []);
  return null;
}
// ---------------- battle view ----------------
function BattleView() {
  const { s, live, bump, world } = useGame();
  const { L, lang } = useLang();
  const lv = live.current; if (!lv) return null;
  const war = lv.war;
  const heroes = war.heroesP();
  return (
    <div className="battle">
      <div className="stage-bar">
        <span>{L("关卡", "Stage")} <b>{s.stage}</b></span>
        <div className="waves">{Array.from({ length: CFG.stage.wavesPerStage }, (_, i) => <i key={i} className={i + 1 < s.wave ? "done" : i + 1 === s.wave ? "cur" : ""} data-elite={i + 1 === CFG.stage.eliteWave ? "1" : "0"} />)}</div>
        <span>{L("最高", "Best")} {s.maxStage}</span>
        <button className="gbtn small" disabled={s.stage <= 1} onClick={() => { s.stage--; s.wave = 1; s.autoPush = false; bump(); }}>◀</button>
        <button className="gbtn small" disabled={s.stage >= s.maxStage} onClick={() => { s.stage++; s.wave = 1; bump(); }}>▶</button>
        <label className="toggle"><input type="checkbox" checked={s.autoPush} onChange={e => { s.autoPush = e.target.checked; bump(); }} /> {L("自动推进", "Auto-push")}</label>
      </div>
      <div className="arena2 with-scene">
        <SceneView sceneId={war.env?.scene.id || sceneForStage(s.stage).id} weather={war.env?.weather || "clear"} war={war} quality={s.gfx.quality} shake={s.gfx.shake} destruction={s.gfx.destruction}
          info={sceneInfo(s, world, lang)} eggsFound={s.eggs} onEgg={id => { if (!s.eggs.includes(id)) { s.eggs.push(id); E.pushNews(s, "egg", id); sfx.unlock(); bump(); } }}>
          <WarScene war={war} />
        </SceneView>
      </div>
      <div className="battle-hud">
        <div className="squad-mini">{heroes.map(h => { const d = E.HERO[h.id]; const cd = h.active ? Math.max(0, h.activeReady - war.t) : 0; return (
          <div key={h.uid} className={`sqm ${h.dead ? "dead" : ""}`}><b>{hname(h.id, lang)}</b>
            <div className="hpbar small"><i style={{ width: Math.max(0, h.hp / h.maxHp * 100) + "%" }} /></div>
            <div className="cdbar"><i style={{ width: `${100 - Math.min(100, cd / (d.active.cd || 10) * 100)}%` }} /></div>
            <div className="enbar"><i style={{ width: h.energy + "%" }} /></div>
            <small>{Q.activeName(s, h.id)[lang === "zh" ? 0 : 1]}</small></div>); })}
          {war.civ && <div className="sqm civ"><b>{hname(war.civ.def.id, lang)}</b><div className="enbar"><i style={{ width: Math.min(100, war.civ.energy / war.civ.def.skill.cost * 100) + "%" }} /></div><small>{war.civ.def.skill.name[lang === "zh" ? 0 : 1]}</small></div>}
          <small className="dim">{L("自动战斗：技能就绪时自动释放。在“小队”页调整阵型与战术。", "Auto battle: skills fire when ready. Adjust formation & tactics in Squad.")}</small>
          {war.bonds.size > 0 && <small>{L("羁绊：", "Bonds: ")}{[...war.bonds].join(" · ")}</small>}
        </div>
        <div className="income">
          <span>{L("每秒国库", "Treasury/s")} ≈ {fmtNum(s.rate.t)}</span>
          <span>{L("每秒 GDP", "GDP/s")} ≈ {fmtMoney(s.rate.g, lang)}</span>
          <span>{L("城市收入/秒", "City income/s")} {fmtNum(E.cityIncome(s, E.heroMods(s, s.team.slots.find(Boolean) || s.leader).econ))}</span>
        </div>
        <ul className="loot">{lv.lootLog.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    </div>
  );
}
