import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { CFG, stageScale } from "../config";
import * as E from "../engine";
import { Battle, type Fighter, type Ev } from "../combat";
import { HEROES, MONSTERS, RIVAL_LINES } from "../content";
import { asset, loadMeta, BY_ID, type Meta } from "../../core/data";
import { getProfile } from "../../core/store";
import { useLang } from "../../ui/common";
import { navigate } from "../../router";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { CountryChar, Monster, FlagFace, type Pose } from "./Char";
import { RosterPanel, GearPanel, CitiesPanel, RankPanel, MorePanel } from "./Panels";
import { GachaPanel } from "./Gacha";
import { BossPanel } from "./BossUI";
import { RacePanel } from "./RaceUI";

// ---------------- live game context ----------------
export interface Live {
  b: Battle; elite: boolean; monIds: string[]; spawnAt: number; evIdx: number;
  last: Record<string, { hit?: number; atk?: number; dodge?: number; skill?: number; skillName?: string }>;
  pops: { id: number; x: string; text: string; cls: string; at: number }[]; popId: number;
  earnedT: number; earnedG: number; rateClock: number; saveClock: number; rankClock: number; bossClock: number;
  victoryUntil: number; paused: boolean; lootLog: string[];
}
interface Ctx { s: E.Save; world: E.WorldData; meta: Meta; live: React.MutableRefObject<Live | null>; frame: number; bump: () => void; save: () => void; setPaused: (p: boolean) => void; banner: (b: BannerT) => void }
const GameCtx = createContext<Ctx | null>(null);
export const useGame = () => useContext(GameCtx)!;
export type BannerT = { kind: "overtake" | "info" | "unlock"; id?: string; text: string; sub?: string };

export function fmtMoney(m: number, lang: "zh" | "en") {
  // GDP in millions of USD
  const v = m * 1e6;
  if (lang === "zh") { if (v >= 1e12) return `${(v / 1e12).toFixed(2)} 万亿`; if (v >= 1e8) return `${(v / 1e8).toFixed(2)} 亿`; if (v >= 1e4) return `${(v / 1e4).toFixed(1)} 万`; return v.toFixed(0); }
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`; if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`; if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`; return `$${(v / 1e3).toFixed(0)}K`;
}
export function fmtNum(n: number) {
  if (n < 1e4) return Math.floor(n).toLocaleString();
  const u = ["K", "M", "B", "T", "Qa", "Qi", "Sx"]; let i = -1; while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return `${n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0)}${u[i]}`;
}
export const hname = (id: string, lang: "zh" | "en") => (BY_ID[id] ? (lang === "zh" ? BY_ID[id].zh : BY_ID[id].en) : id);

function loadSave(): E.Save | null {
  try { const x = localStorage.getItem(E.SAVE_KEY); return x ? E.validate(JSON.parse(x)) : null; } catch { return null; }
}

type Tab = "battle" | "heroes" | "gear" | "gacha" | "cities" | "boss" | "race" | "rank" | "more";

export default function GdpApp() {
  const { L, lang } = useLang();
  const [world, setWorld] = useState<E.WorldData | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [s, setS] = useState<E.Save | null>(() => loadSave());
  const [frame, setFrame] = useState(0);
  const [tab, setTab] = useState<Tab>("battle");
  const [offline, setOffline] = useState<ReturnType<typeof E.applyOffline>>(null);
  const [banners, setBanners] = useState<(BannerT & { k: number })[]>([]);
  const live = useRef<Live | null>(null);
  const sRef = useRef(s); sRef.current = s;

  useEffect(() => { fetch(asset("data/gdp/world.json")).then(r => r.json()).then(setWorld); loadMeta().then(setMeta); }, []);
  const save = useCallback(() => { const x = sRef.current; if (!x) return; x.lastSeen = Date.now(); try { localStorage.setItem(E.SAVE_KEY, JSON.stringify(x)); } catch { } }, []);
  const banner = useCallback((b: BannerT) => { const k = Math.random(); setBanners(l => [...l.slice(-2), { ...b, k }]); setTimeout(() => setBanners(l => l.filter(x => x.k !== k)), 4200); }, []);

  // offline gains + knowledge link on load
  useEffect(() => {
    if (!s || !world) return;
    const g = E.applyOffline(s); if (g) setOffline(g);
    const p = getProfile(); const rng = E.rngOf(s);
    const k = E.syncKnowledge(s, p.correct, p.achievements, rng);
    if (k.granted.includes("oneSweep")) banner({ kind: "unlock", text: L("一刀切武器已解锁", "One Sweep weapon unlocked"), sub: L("来自主游戏的“一刀切”成就", "From your ONE SWEEP achievement") });
    E.refreshBosses(s); save();
  }, [!!s, !!world]);

  // ---------------- the idle loop (runs while GDP WARS is open) ----------------
  useEffect(() => {
    if (!s || !world) return;
    const spawn = (L0?: Live): Live => {
      const rng = E.rngOf(s); const w = E.waveFor(s, rng);
      const b = new Battle(rng, E.playerFighter(s), w.enemies);
      if (L0 && !L0.b.player.dead) { b.player.hp = Math.min(b.player.maxHp, Math.max(b.player.maxHp * 0.15, L0.b.player.hp + b.player.maxHp * 0.15)); }
      return { b, elite: w.elite, monIds: w.monIds, spawnAt: 0, evIdx: 0, last: {}, pops: L0?.pops || [], popId: L0?.popId || 0, earnedT: L0?.earnedT || 0, earnedG: L0?.earnedG || 0, rateClock: L0?.rateClock || 0, saveClock: L0?.saveClock || 0, rankClock: L0?.rankClock || 0, bossClock: L0?.bossClock || 0, victoryUntil: 0, paused: L0?.paused || false, lootLog: L0?.lootLog || [] };
    };
    live.current = spawn();
    const dt = CFG.combat.dt;
    const id = setInterval(() => {
      const lv = live.current!; const now = performance.now();
      if (!lv.paused) {
        s.playSeconds += dt; s.worldHours += dt / 3600;
        const { econ } = E.heroMods(s, s.leader);
        const inc = E.cityIncome(s, econ) * dt; s.res.treasury += inc; lv.earnedT += inc;
        if (lv.spawnAt) { if (now >= lv.spawnAt) live.current = spawn(lv); }
        else {
          lv.b.tick(dt);
          for (; lv.evIdx < lv.b.ev.length; lv.evIdx++) {
            const e = lv.b.ev[lv.evIdx] as Ev; const T = lv.b.t;
            if (e.k === "hit") { (lv.last[e.src] ||= {}).atk = T; (lv.last[e.dst] ||= {}).hit = T; pop(lv, e.dst, `${e.crit ? "💥" : ""}${fmtNum(e.dmg)}${e.counter ? "↩" : e.combo ? "+" : ""}`, e.dst === "P" ? "dmg-me" : e.crit ? "dmg-crit" : e.counter ? "dmg-counter" : "dmg"); }
            else if (e.k === "dodge") { (lv.last[e.dst] ||= {}).dodge = T; pop(lv, e.dst, "MISS", "miss"); }
            else if (e.k === "skill" && e.which !== "trigger") { lv.last[e.src] = { ...(lv.last[e.src] || {}), skill: T, skillName: e.name }; }
            else if (e.k === "heal" && e.amt > 1) pop(lv, e.dst, `+${fmtNum(e.amt)}`, "heal");
            else if (e.k === "stun") pop(lv, e.dst, "★STUN", "stun");
            else if (e.k === "summon") pop(lv, e.dst, fmtNum(e.dmg), "dmg-summon");
          }
          const o = lv.b.over();
          if (o) {
            const fin = E.heroFinal(s, s.leader); const rng = E.rngOf(s);
            if (o === "win") {
              let tT = 0, tG = 0;
              for (let i = 0; i < lv.b.enemies.length; i++) {
                const r = E.killReward(s, econ, fin, lv.elite, lv.b.lootMult, rng); E.grant(s, r); tT += r.treasury; tG += r.gdp;
                if (r.gear) { lv.lootLog.unshift(`${E.GEAR[r.gear.id].rarity} ${E.GEAR[r.gear.id].name[lang === "zh" ? 0 : 1]}`); sfx.unlock(); }
              }
              lv.earnedT += tT; lv.earnedG += tG;
              pop(lv, "P", `+${fmtNum(tT)} 💰`, "loot");
              if (lv.elite) { s.stats.elites++; lv.victoryUntil = now + 1200; sfx.victory(); }
              E.advanceWave(s, true, Date.now());
              const hsr = Object.values(s.equip[s.leader] || {}).flat().some(u => s.gear.find(g => g.uid === u)?.id === "hsr");
              lv.spawnAt = now + (lv.elite ? 1200 : hsr ? 250 : 450);
            } else {
              E.advanceWave(s, false, Date.now()); lv.spawnAt = now + 1500; sfx.wrong();
              lv.lootLog.unshift(L("战败撤退 —— 30 秒后恢复推进", "Defeated — retreating, push resumes in 30 s"));
            }
            lv.lootLog = lv.lootLog.slice(0, 6);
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
      lv.bossClock += dt; if (lv.bossClock >= 1) { lv.bossClock = 0; E.refreshBosses(s); }
      lv.saveClock += dt; if (lv.saveClock >= 5) { lv.saveClock = 0; save(); }
      lv.pops = lv.pops.filter(p => now - p.at < 900);
      setFrame(f => f + 1);
    }, dt * 1000);
    const onHide = () => save();
    addEventListener("beforeunload", onHide); document.addEventListener("visibilitychange", onHide);
    return () => { clearInterval(id); removeEventListener("beforeunload", onHide); document.removeEventListener("visibilitychange", onHide); save(); };
  }, [s, world]);

  function pop(lv: Live, who: string, text: string, cls: string) { if (lv.pops.length > 24) lv.pops.shift(); lv.pops.push({ id: lv.popId++, x: who, text, cls, at: performance.now() }); }

  const ctx = useMemo(() => s && world && meta ? { s, world, meta, live, frame, bump: () => { setFrame(f => f + 1); save(); }, save, setPaused: (p: boolean) => { if (live.current) live.current.paused = p; }, banner } : null, [s, world, meta, frame]);

  if (!world || !meta) return <div className="gdp"><div className="gdp-loading">{L("正在印钞……", "Printing money…")}</div></div>;
  if (!s) return <StarterPick world={world} onPick={id => { const ns = E.newSave(id, world); setS(ns); localStorage.setItem(E.SAVE_KEY, JSON.stringify(ns)); }} />;

  const tabs: [Tab, string, string][] = [["battle", "⚔️", L("战斗", "Battle")], ["heroes", "🧍", L("角色", "Heroes")], ["gear", "🏛️", L("装备", "Gear")], ["gacha", "🎰", L("召唤", "Summon")], ["cities", "🏙️", L("城市", "Cities")], ["boss", "👹", L("Boss", "Bosses")], ["race", "⌨️", "GDP RACE"], ["rank", "🏆", L("排行", "Ranking")], ["more", "☰", L("更多", "More")]];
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
            <span title={L("黄金储备", "Gold")}>🥇 {fmtNum(s.res.gold)}</span>
            <span title={L("地理知识点", "Knowledge")}>🧠 {fmtNum(s.res.kp)}</span>
            <span title={L("装备材料", "Materials")}>🔩 {fmtNum(s.res.mats)}</span>
            <span className="rank" title={L("世界 GDP 排名", "World GDP rank")}>🌍 #{rank}</span>
          </div>
        </header>
        <main className="gdp-main">
          {tab === "battle" && <BattleView />}
          {tab === "heroes" && <RosterPanel />}
          {tab === "gear" && <GearPanel />}
          {tab === "gacha" && <GachaPanel />}
          {tab === "cities" && <CitiesPanel />}
          {tab === "boss" && <BossPanel />}
          {tab === "race" && <RacePanel />}
          {tab === "rank" && <RankPanel />}
          {tab === "more" && <MorePanel onReset={() => { localStorage.removeItem(E.SAVE_KEY); setS(null); }} />}
        </main>
        <nav className="gdp-tabs">{tabs.map(([k, ic, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => { sfx.click(); setTab(k); }}><i>{ic}</i><span>{l}</span>{k === "boss" && bossReady > 0 && <em>{bossReady}</em>}</button>)}</nav>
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

// ---------------- battle view ----------------
function BattleView() {
  const { s, world, live, bump } = useGame();
  const { L, lang } = useLang();
  const lv = live.current; if (!lv) return null;
  const b = lv.b, T = b.t, now = performance.now();
  const recent = (x?: number, w = 0.25) => x !== undefined && T - x < w;
  const me = lv.last.P || {};
  const pose: Pose = b.player.dead ? "dead" : now < lv.victoryUntil ? "victory" : recent(me.skill, 0.5) ? "skill" : recent(me.dodge, 0.35) ? "dodge" : recent(me.hit, 0.2) ? "hit" : recent(me.atk, 0.2) ? "attack" : lv.spawnAt ? "walk" : "idle";
  const h = E.HERO[s.leader];
  const fin = E.heroFinal(s, s.leader);
  const pct = (f: Fighter) => Math.max(0, (f.hp / f.maxHp) * 100);
  const cd = Math.max(0, b.player.activeReady - T);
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
      <div className={`arena region-${Math.min(4, Math.floor((s.stage - 1) / 10) % 5)}`}>
        <div className="side me">
          <div className="hpbar"><i style={{ width: pct(b.player) + "%" }} />{b.player.shield > 0 && b.player.shieldUntil > T && <s style={{ width: Math.min(100, b.player.shield / b.player.maxHp * 100) + "%" }} />}</div>
          <CountryChar id={s.leader} body={world.bodies[s.leader]} face={world.faces[s.leader]} anim={h.anim} pose={pose} size={220} hat={s.cosmetics.worn} />
          {recent(me.skill, 1) && me.skillName && <div className="skill-call">{me.skillName}</div>}
          {lv.pops.filter(p => p.x === "P").map(p => <span key={p.id} className={`pop ${p.cls}`}>{p.text}</span>)}
        </div>
        <div className="side foes">
          {b.enemies.map((e, i) => {
            const m = MONSTERS.find(x => x.id === lv.monIds[i])!; const le = lv.last[e.id] || {};
            const mp: Pose = e.dead ? "dead" : recent(le.hit, 0.2) ? "hit" : recent(le.atk, 0.2) ? "attack" : "idle";
            return (
              <div key={e.id + lv.monIds[i]} className={`foe ${e.dead ? "gone" : ""}`}>
                <div className="hpbar small"><i style={{ width: pct(e) + "%" }} /></div>
                <Monster shape={m.shape} color={m.color} pose={mp} size={lv.elite ? 160 : 104} elite={lv.elite} />
                <small>{e.name[lang === "zh" ? 0 : 1]}{b.stunned(e) ? " 💫" : ""}</small>
                {lv.pops.filter(p => p.x === e.id).map(p => <span key={p.id} className={`pop ${p.cls}`}>{p.text}</span>)}
              </div>
            );
          })}
        </div>
      </div>
      <div className="battle-hud">
        <div className="skills">
          <div className="sk"><b>{h.active.name[lang === "zh" ? 0 : 1]}</b><div className="cdbar"><i style={{ width: `${100 - Math.min(100, cd / ((h.active.cd || 10) * (1 - fin.cdr)) * 100)}%` }} /></div></div>
          <div className="sk ult"><b>{h.ult.name[lang === "zh" ? 0 : 1]}</b><div className="cdbar"><i style={{ width: `${b.player.energy}%` }} /></div></div>
          <small>{L("自动战斗中：技能就绪时自动释放。", "Auto battle: skills fire when ready.")}</small>
        </div>
        <div className="income">
          <span>{L("每秒国库", "Treasury/s")} ≈ {fmtNum(s.rate.t)}</span>
          <span>{L("每秒 GDP", "GDP/s")} ≈ {fmtMoney(s.rate.g, lang)}</span>
          <span>{L("城市收入/秒", "City income/s")} {fmtNum(E.cityIncome(s, E.heroMods(s, s.leader).econ))}</span>
        </div>
        <ul className="loot">{lv.lootLog.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    </div>
  );
}
