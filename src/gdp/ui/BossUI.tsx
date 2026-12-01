import React, { useEffect, useRef, useState } from "react";
import { CFG } from "../config";
import * as E from "../engine";
import { BOSSES } from "../content";
import { BossFight, type Input } from "../boss";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { CountryChar, BossBody, type Pose } from "./Char";
import { useGame, fmtNum, hname } from "./GdpApp";
import { SquadBossFight } from "./War";
import * as Q from "../squad";
import { BOSS_PHASES } from "../content2";

export function BossPanel() {
  const { s, world, bump } = useGame();
  const { L, lang } = useLang();
  const [fight, setFight] = useState<string | null>(null);
  if (fight) return <SquadBossFight id={fight} onExit={() => { setFight(null); bump(); }} />;
  const now = Date.now();
  return (
    <div className="panel">
      <h3>{L("城市与省份 Boss", "City & province bosses")}</h3>
      <p className="dim small">{L(`城市 Boss 每 ${CFG.boss.refresh.city / 60} 分钟、地区 Boss 每 ${CFG.boss.refresh.regional / 60} 分钟获得一次挑战机会（最多储存 ${CFG.boss.maxCharges} 次）。Boss 战为多阶段小队战：你操控一名角色（可随时切换），队友自动战斗；失败不会没收任何已有装备，还会按造成的伤害给予安慰奖励。战胜 Boss 只代表完成虚构挑战，不代表现实中的占领或归属变化。`, `City bosses refresh every ${CFG.boss.refresh.city / 60} min, regional every ${CFG.boss.refresh.regional / 60} min (up to ${CFG.boss.maxCharges} stored). Boss fights are multi-phase squad fights: you control one character (switch any time) while teammates fight on their own; losing never takes your gear and pays a consolation by damage dealt. Beating a boss is a fictional challenge, not a real-world claim.`)}</p>
      <div className="boss-grid">{BOSSES.map(b => {
        const st = s.bosses[b.id]; const n = Q.teamIds(s).filter(Boolean).length; const bf = Q.bossSpec(s, b.id, n);
        const mine = Q.teamPower(s);
        const theirs = E.power({ ...E.heroFinal(s, s.leader), atk: bf.base.atk, hp: bf.base.hp, def: bf.base.def, spd: bf.base.spd, crit: bf.mods.crit || 0.05, critDmg: bf.mods.critDmg || 1.5, dodge: bf.mods.dodge || 0, counter: bf.mods.counter || 0, combo: 0, dr: bf.mods.dr || 0 }) * 1.6;
        const phases = BOSS_PHASES[b.id]; const city = E.BOSS_CITY[b.id];
        return (
          <div key={b.id} className={`boss-card ${b.kind}`}>
            <BossBody body={b.shape === "skyline" ? "" : world.bosses[b.shape]} face={world.faces[b.shape] || [50, 60, 15]} color={b.color} size={110} />
            <div>
              <b>{b.name[lang === "zh" ? 0 : 1]} <small>Lv{st.level}</small></b>
              <span className="tag">{b.kind === "city" ? L("城市级", "City") : L("地区级", "Regional")}</span>
              <p className="small">{b.traitDesc[lang === "zh" ? 0 : 1]}</p>
              <p className="small dim">{phases.map((p, i) => `${i + 1}. ${p.name[lang === "zh" ? 0 : 1]}`).join(" → ")}</p>
              {city && <p className="small">🧩 {L("掉落城市角色碎片：", "Drops city-character shards: ")}{hname(city, lang)} {s.heroes[city] ? "✓" : `${s.cityShards[city] || 0}/${E.CITY_SHARDS_TO_RECRUIT}`}</p>}
              <p className="small">{L("战力", "Power")} {fmtNum(theirs)} <span className={theirs > mine ? "warn" : "ok"}>{theirs > mine ? L("（高于你）", "(above you)") : ""}</span></p>
              <p className="small">{"⚡".repeat(st.charges)}{"·".repeat(CFG.boss.maxCharges - st.charges)} {st.charges < CFG.boss.maxCharges && <span className="dim">{L("下次", "next")} {Math.max(0, Math.ceil((st.next - now) / 1000))}s</span>}</p>
              <button className="gbtn primary" disabled={st.charges <= 0} onClick={() => { st.charges--; if (st.charges === CFG.boss.maxCharges - 1) st.next = now + CFG.boss.refresh[b.kind] * 1000; setFight(b.id); }}>{L("挑战", "Fight")}</button>
            </div>
          </div>
        );
      })}</div>
    </div>
  );
}

const KEYS: Record<string, Input> = { j: "attack", k: "skill", l: "ult", " ": "dodge", "1": "potion" };

function FightView({ id, onExit }: { id: string; onExit: () => void }) {
  const { s, world, setPaused, save } = useGame();
  const { L, lang } = useLang();
  const def = E.BOSS[id];
  const fRef = useRef<BossFight | null>(null);
  const [, setF] = useState(0);
  const [reward, setReward] = useState<E.BossReward | null>(null);
  const [result, setResult] = useState<"win" | "lose" | null>(null);
  const evIdx = useRef(0); const pops = useRef<{ id: number; text: string; cls: string; at: number; who: string }[]>([]); const pid = useRef(0);
  if (!fRef.current) fRef.current = new BossFight(def, E.playerFighter(s), E.bossFighter(s, id), E.rngOf(s));
  const f = fRef.current;

  useEffect(() => {
    setPaused(true);
    const t = setInterval(() => {
      f.tick();
      for (; evIdx.current < f.b.ev.length; evIdx.current++) {
        const e = f.b.ev[evIdx.current];
        if (e.k === "hit") pops.current.push({ id: pid.current++, text: `${e.crit ? "💥" : ""}${fmtNum(e.dmg)}`, cls: e.dst === "P" ? "dmg-me" : e.counter ? "dmg-counter" : e.crit ? "dmg-crit" : "dmg", at: performance.now(), who: e.dst === "P" ? "P" : "B" });
        if (e.k === "dodge") pops.current.push({ id: pid.current++, text: "MISS", cls: "miss", at: performance.now(), who: e.dst === "P" ? "P" : "B" });
      }
      pops.current = pops.current.filter(p => performance.now() - p.at < 900).slice(-20);
      const r = f.result();
      if (r && !result) {
        clearInterval(t);
        const dmgFrac = 1 - f.boss.hp / f.boss.maxHp;
        const rw = E.bossReward(s, id, r === "win", dmgFrac, E.rngOf(s)); E.applyBossReward(s, id, r === "win", rw);
        setReward(rw); setResult(r); save();
        if (r === "win") { sfx.victory(); fx.victory(); } else sfx.wrong();
      }
      setF(x => x + 1);
    }, CFG.combat.dt * 1000);
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const k = e.key.toLowerCase();
      if (k === "shift" || k === "s") { f.input("blockStart"); e.preventDefault(); }
      else if (KEYS[k]) { f.input(KEYS[k]); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === "shift" || k === "s") f.input("blockEnd"); };
    addEventListener("keydown", down); addEventListener("keyup", up);
    return () => { clearInterval(t); removeEventListener("keydown", down); removeEventListener("keyup", up); setPaused(false); };
  }, []);

  const T = f.t, tl = f.tele;
  const hint = tl ? (tl.move.type === "slam" ? L("闪避！（空格）", "DODGE! (Space)") : tl.move.type === "barrage" ? L("按住格挡！（Shift）", "HOLD BLOCK! (Shift)") : tl.move.type === "channel" ? L("打断读条！（眩晕技能/终极）否则格挡", "INTERRUPT! (stun skill / ultimate) or block") : L("轻攻击 — 可格挡", "Jab — blockable")) : "";
  const progress = tl ? Math.min(1, (T - tl.start) / Math.max(0.01, tl.impact - tl.start)) : 0;
  const recentHit = (who: string) => pops.current.some(p => p.who === who && performance.now() - p.at < 180 && p.cls !== "miss");
  const myPose: Pose = f.p.dead ? "dead" : result === "win" ? "victory" : T < f.iframesUntil ? "dodge" : f.blocking ? "taunt" : recentHit("P") ? "hit" : "idle";
  const pct = (x: { hp: number; maxHp: number }) => Math.max(0, x.hp / x.maxHp * 100);
  const btn = (i: Input, label: string, key: string, disabled = false) => <button className="gbtn act" disabled={disabled || !!result} onPointerDown={e => { e.preventDefault(); f.input(i); }}>{label}<kbd>{key}</kbd></button>;
  const cd = Math.max(0, f.p.activeReady - T);
  return (
    <div className={`bossfight ${tl ? "tele-" + tl.move.type : ""} ${tl && progress > 0.85 ? "imminent" : ""}`}>
      <div className="bf-top">
        <div className="bf-hp me"><b>{hname(s.leader, lang)}</b><div className="hpbar"><i style={{ width: pct(f.p) + "%" }} />{f.p.shield > 0 && f.p.shieldUntil > T && <s style={{ width: Math.min(100, f.p.shield / f.p.maxHp * 100) + "%" }} />}</div></div>
        <div className="bf-time">{Math.max(0, f.timeLimit - T).toFixed(0)}s</div>
        <div className="bf-hp boss"><b>{def.name[lang === "zh" ? 0 : 1]} Lv{s.bosses[id].level}</b><div className="hpbar boss"><i style={{ width: pct(f.boss) + "%" }} /></div></div>
      </div>
      <div className="bf-arena">
        <div className="bf-me">
          <CountryChar id={s.leader} body={world.bodies[s.leader]} face={world.faces[s.leader]} anim={E.HERO[s.leader].anim} pose={myPose} size={160} hat={s.cosmetics.worn} />
          {f.blocking && <div className="shield-fx" />}
          {pops.current.filter(p => p.who === "P").map(p => <span key={p.id} className={`pop ${p.cls}`}>{p.text}</span>)}
        </div>
        <div className="bf-boss">
          {tl && <div className={`telegraph ${tl.move.type}`}><b>{tl.move.name[lang === "zh" ? 0 : 1]}</b><div className="tbar"><i style={{ width: progress * 100 + "%" }} /></div><span>{hint}</span></div>}
          <BossBody body={def.shape === "skyline" ? "" : world.bosses[def.shape]} face={world.faces[def.shape] || [50, 60, 15]} color={def.color} size={250} pose={f.boss.dead ? "dead" : recentHit("B") ? "hit" : "idle"} />
          {f.b.stunned(f.boss) && <div className="stunned">💫 {L("眩晕", "STUNNED")}</div>}
          {pops.current.filter(p => p.who === "B").map(p => <span key={p.id} className={`pop ${p.cls}`}>{p.text}</span>)}
        </div>
      </div>
      <div className="bf-log">{f.log.slice(-4).map((x, i) => <span key={i} className={x.cls}>{x.text}</span>)}</div>
      <div className="bf-controls">
        {btn("attack", L("攻击", "Attack"), "J")}
        {btn("skill", `${E.HERO[s.leader].active.name[lang === "zh" ? 0 : 1]}${cd > 0 ? ` ${cd.toFixed(0)}s` : ""}`, "K", cd > 0)}
        {btn("ult", `${L("终极", "Ultimate")} ${Math.floor(f.p.energy)}%`, "L", f.p.energy < 100)}
        {btn("dodge", L("闪避", "Dodge"), "Space", T < f.dodgeReady)}
        <button className={`gbtn act ${f.blocking ? "on" : ""}`} disabled={!!result} onPointerDown={e => { e.preventDefault(); f.input("blockStart"); }} onPointerUp={() => f.input("blockEnd")} onPointerLeave={() => f.blocking && f.input("blockEnd")}>{L("格挡（按住）", "Block (hold)")}<kbd>Shift</kbd></button>
        {btn("potion", `${L("药水", "Potion")} ×${f.potions}`, "1", f.potions <= 0)}
      </div>
      <p className="dim small center">{L("提示：巨击要闪避；连打要按住格挡（预警结束瞬间开始格挡＝完美格挡并反击）；读条要用眩晕打断，打断后 Boss 承受额外 30% 伤害。", "Tip: dodge slams; hold block for barrages (start blocking right at impact = perfect block + counter); stun to interrupt channels, which leaves the boss taking +30% damage.")}</p>
      {result && reward && <div className="gdp-modal"><div className="card">
        <h2>{result === "win" ? L("挑战成功！", "Victory!") : L("挑战失败", "Defeated")}</h2>
        <p>💰 +{fmtNum(reward.treasury)} {reward.gold ? `· 🥇 +${reward.gold}` : ""}{result === "win" && reward.gems ? ` · 💎 +${reward.gems}` : ""}{reward.talisman ? L(" · 📜 鬼画符 ×1！", " · 📜 Ghost Talisman ×1!") : ""}</p>
        {reward.gear && <p>🎁 {E.GEAR[reward.gear.id].rarity} {E.GEAR[reward.gear.id].name[lang === "zh" ? 0 : 1]}</p>}
        {reward.shards && <p>🧩 {hname(reward.shards.id, lang)} {L("碎片", "shards")} +{reward.shards.n}</p>}
        {reward.title && <p>🏅 {L("新称号", "New title")}: {reward.title}</p>}
        {result === "lose" && <p className="dim">{L("已获得的装备不会被没收。提升装备、换用克制流派（如眩晕控制）后再来！", "You keep all your gear. Try a counter-build (e.g. stun control) and come back!")}</p>}
        <button className="gbtn primary" onClick={onExit}>{L("返回", "Back")}</button>
      </div></div>}
    </div>
  );
}
