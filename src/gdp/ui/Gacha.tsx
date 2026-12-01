import React, { useEffect, useRef, useState } from "react";
import { CFG, RARITIES, type Rarity } from "../config";
import * as E from "../engine";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { CountryChar } from "./Char";
import { useGame, fmtNum, hname } from "./GdpApp";
import { GearCard } from "./Panels";
import { Hero, CivEmblem, CivEntrance } from "./War";

const POOL_NAME: Record<E.Pool, [string, string, string]> = { hero: ["国家召唤池", "Nation Summon", "🌍"], landmark: ["世界地标装备池", "Landmark Gear", "🗼"], weapon: ["奇妙武器池", "Wacky Weapons", "🗡️"], city: ["特殊城市池", "Special Cities", "🏙️"], civ: ["考古发现", "Archaeology", "🏺"] };
const top = (rs: E.PullResult[]) => rs.reduce<Rarity>((a, r) => (RARITIES.indexOf(r.rarity) > RARITIES.indexOf(a) ? r.rarity : a), "N");

const RANK = (r: Rarity) => RARITIES.indexOf(r);
const ORB: Record<Rarity, string> = { N: "#d8dee6", R: "#5be27d", SR: "#4aa3ff", SSR: "#b26bff", UR: "#ffc23a", LR: "#ff4d4d", EX: "#ffffff" };

export function GachaPanel() {
  const { s, bump } = useGame();
  const { L, lang } = useLang();
  const [pool, setPool] = useState<E.Pool>("hero");
  const [res, setRes] = useState<E.PullResult[] | null>(null);
  const [seq, setSeq] = useState<{ rs: E.PullResult[]; pool: E.Pool } | null>(null);
  const [tab, setTab] = useState<"pull" | "rates" | "history">("pull");
  const rates = E.effectiveRates(pool);
  const c1 = E.pullCost(s, pool, 1), c10 = E.pullCost(s, pool, 10);
  function go(n: 1 | 10) {
    const r = E.pull(s, pool, n, E.rngOf(s)); if (!r) { sfx.wrong(); return; }
    bump(); setRes(null); setSeq({ rs: r, pool });
  }
  function exchange(n: number) { if (E.exchangeGoldForGems(s, n)) { sfx.correct(); bump(); } else sfx.wrong(); }
  const pity = s.pity[pool];
  const G = CFG.gems;
  return (
    <div className="panel gacha">
      <div className="row">{(Object.keys(POOL_NAME) as E.Pool[]).map(p => <button key={p} className={`gbtn ${pool === p ? "on" : ""}`} onClick={() => { setPool(p); setRes(null); }}>{POOL_NAME[p][2]} {L(POOL_NAME[p][0], POOL_NAME[p][1])}</button>)}
        <span className="spacer" />{(["pull", "rates", "history"] as const).map(t => <button key={t} className={`gbtn small ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t === "pull" ? L("召唤", "Summon") : t === "rates" ? L("概率公示", "Rates") : L("抽奖记录", "History")}</button>)}</div>
      {tab === "pull" && <>
        <div className={`gacha-stage pool-${pool}`}>
          <div className="gem-wallet">💎 <b>{fmtNum(s.res.gems)}</b><small>{L("宝石", "gems")}</small></div>
          <div className="altar"><div className="altar-ring" /><div className="altar-ring r2" /><div className="portal-idle">{POOL_NAME[pool][2]}</div></div>
          <div className="pity-row">
            <span className="pity-chip ssr">{L(`SSR 保底：再 ${CFG.gacha.ssrPity - pity.sinceSSR} 抽内必出`, `SSR in ≤ ${CFG.gacha.ssrPity - pity.sinceSSR} pulls`)}</span>
            <span className="pity-chip ur">{L(`UR 保底：再 ${CFG.gacha.hardPity - pity.sinceTop} 抽内必出`, `UR+ in ≤ ${CFG.gacha.hardPity - pity.sinceTop} pulls`)}</span>
          </div>
          <div className="row center">
            <button className="gbtn primary big" disabled={s.res.gems < c1.gems} onClick={() => go(1)}>{L("单抽", "×1")} 💎{c1.gems}</button>
            <button className="gbtn primary big" disabled={s.res.gems < c10.gems} onClick={() => go(10)}>{L("十连", "×10")} 💎{c10.gems}</button>
          </div>
          <div className="row center gem-ex">
            <span className="dim small">{L(`兑换：${G.goldPerGem} 🥇 → 1 💎`, `Exchange: ${G.goldPerGem} 🥇 → 1 💎`)}</span>
            <button className="gbtn small" disabled={s.res.gold < G.goldPerGem * 10} onClick={() => exchange(10)}>+10 💎</button>
            <button className="gbtn small" disabled={s.res.gold < G.goldPerGem * 100} onClick={() => exchange(100)}>+100 💎</button>
          </div>
          <p className="dim small">{L(`宝石来源：首次通关每关 +${G.stageFirstClear}（每 ${G.milestoneEvery} 关额外 +${G.milestone}）· 击败 Boss +${G.bossWin}/${G.regionalBossWin} · GDP RACE 胜利 +${G.raceWin} · 每日补给 +${G.dailyGift} · 黄金兑换。没有任何真实货币充值。`,
            `Gems: first clear +${G.stageFirstClear} per stage (+${G.milestone} every ${G.milestoneEvery}) · boss win +${G.bossWin}/${G.regionalBossWin} · GDP RACE win +${G.raceWin} · daily +${G.dailyGift} · gold exchange. No real-money purchases.`)}</p>
        </div>
        {res && <div className="pull-results">{res.map((r, i) => (
          <div key={i} className={`pr r-${r.rarity}`} style={{ animationDelay: `${i * 50}ms` }}>
            <PullFace r={r} pool={pool} />
            <i className={`rar r-${r.rarity}`}>{r.rarity}</i>
          </div>))}</div>}
      </>}
      {tab === "rates" && <table className="rates"><thead><tr><th>{L("稀有度", "Rarity")}</th><th>{L("概率", "Rate")}</th><th>{L("可获得", "Contents")}</th></tr></thead><tbody>
        {RARITIES.filter(r => rates[r] > 0).map(r => <tr key={r}><td><span className={`rar r-${r}`}>{r}</span></td><td>{rates[r].toFixed(2)}%</td><td className="small">{E.poolItems(pool).filter(x => x.rarity === r).map(x => pool === "hero" || pool === "city" || pool === "civ" ? hname(x.id, lang) : E.GEAR[x.id].name[lang === "zh" ? 0 : 1]).join("、")}</td></tr>)}
        <tr><td colSpan={3} className="dim small">{L(`同稀有度内每个物品概率相等。连续 ${CFG.gacha.ssrPity - 1} 抽没有 SSR 及以上时，第 ${CFG.gacha.ssrPity} 抽必定为 SSR（每次十连必有 SSR，单抽同样累计）。第 ${CFG.gacha.softPityStart + 1} 抽起 UR+ 概率每抽 +${(CFG.gacha.softPityStep * 100).toFixed(0)}%，第 ${CFG.gacha.hardPity} 抽必出 UR+。保底计数按卡池分别保存。`,
          `Items of the same rarity are equally likely. After ${CFG.gacha.ssrPity - 1} pulls without SSR+, pull ${CFG.gacha.ssrPity} is a guaranteed SSR (so every 10-pull has one; singles count too). From pull ${CFG.gacha.softPityStart + 1} the UR+ rate rises ${(CFG.gacha.softPityStep * 100).toFixed(0)}% per pull; pull ${CFG.gacha.hardPity} is a guaranteed UR+. Pity is tracked per pool.`)}</td></tr>
      </tbody></table>}
      {tab === "history" && <table className="rates"><tbody>{s.history.slice(0, 100).map((h, i) => <tr key={i}><td className="dim small">{new Date(h.at).toLocaleString()}</td><td>{POOL_NAME[h.pool][2]}</td><td><span className={`rar r-${h.rarity}`}>{h.rarity}</span></td><td>{h.pool === "hero" || h.pool === "city" || h.pool === "civ" ? hname(h.id, lang) : E.GEAR[h.id]?.name[lang === "zh" ? 0 : 1]}</td></tr>)}</tbody></table>}
      {seq && <PullSequence rs={seq.rs} pool={seq.pool} onDone={() => { setRes(seq.rs); setSeq(null); }} />}
    </div>
  );
}

function PullFace({ r, pool, big }: { r: E.PullResult; pool: E.Pool; big?: boolean }) {
  const { L, lang } = useLang();
  if (pool === "hero" || pool === "city") return <><Hero id={r.id} pose="victory" size={big ? 110 : 80} /><b>{hname(r.id, lang)}</b>{r.dupe && <small>{L("重复 → 碎片", "Dupe → shards")} +{r.shards}</small>}</>;
  if (pool === "civ") return <><CivEmblem c={E.CIV[r.id]} size={big ? 74 : 60} /><b>{hname(r.id, lang)}</b>{r.dupe && <small>{L("重复 → 碎片", "Dupe → shards")} +{r.shards}</small>}</>;
  return r.gear ? <GearCard g={r.gear} /> : null;
}

/**
 * Summon sequence (every pull): ① the altar charges and an orb rises in the colour of the
 * best result (blue SR · purple SSR · gold UR · red LR · rainbow EX) ② UR+ plays its cinematic
 * ③ cards fall face-down and flip one by one; SSR+ cards hold, flare and burst. Tap = skip ahead.
 */
function PullSequence({ rs, pool, onDone }: { rs: E.PullResult[]; pool: E.Pool; onDone: () => void }) {
  const { L, lang } = useLang();
  const best = top(rs); const bestIdx = rs.findIndex(x => x.rarity === best);
  const [phase, setPhase] = useState<"charge" | "orb" | "cine" | "cards" | "done">("charge");
  const [flipped, setFlipped] = useState(0);
  const timers = useRef<any[]>([]);
  const cineFor = () => pool === "civ" || RANK(best) >= RANK("UR"); // civs always get their entrance
  const later = (ms: number, f: () => void) => { timers.current.push(setTimeout(f, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    sfx.reveal();
    later(900, () => { setPhase("orb"); RANK(best) >= RANK("SSR") ? sfx.combo(3) : sfx.correct(); });
    later(RANK(best) >= RANK("SSR") ? 2300 : 1700, () => setPhase(cineFor() ? "cine" : "cards"));
  }, []);
  // auto-flip: commons fast, SSR+ hold for a beat with a flare
  useEffect(() => {
    if (phase !== "cards" || flipped >= rs.length) { if (phase === "cards" && flipped >= rs.length) later(500, () => setPhase("done")); return; }
    const next = rs[flipped]; const hi = RANK(next.rarity) >= RANK("SSR");
    const t = setTimeout(() => {
      setFlipped(f => f + 1);
      if (hi) { sfx.combo(2); const el = document.querySelector(`.pseq .pcard[data-i="${flipped}"]`) as HTMLElement | null; if (el) { const b = el.getBoundingClientRect(); fx.pop(b.left + b.width / 2, b.top + b.height / 2, RANK(next.rarity) >= RANK("UR") ? 70 : 40); } }
      else sfx.dup();
    }, flipped === 0 ? 350 : hi ? 650 : 170);
    return () => clearTimeout(t);
  }, [phase, flipped]);
  const skip = () => {
    if (phase === "charge" || phase === "orb") { timers.current.forEach(clearTimeout); setPhase(cineFor() ? "cine" : "cards"); }
    else if (phase === "cards") setFlipped(rs.length);
    else if (phase === "done") onDone();
  };
  const orbCls = best === "EX" ? "orb ex" : "orb";
  return (
    <div className={`pseq ph-${phase} best-${best}`} role="dialog" aria-label={L("召唤", "Summon")} onClick={skip}>
      {(phase === "charge" || phase === "orb") && <div className="pseq-altar">
        <div className="sigil"><i /><i /><i /></div>
        {Array.from({ length: 14 }, (_, i) => <span key={i} className="spark" style={{ ["--a" as any]: `${i * 25.7}deg`, ["--d" as any]: `${(i % 5) * 0.12}s` }} />)}
        {phase === "orb" && <div className={orbCls} style={{ ["--c" as any]: ORB[best] }}><div className="rays" /></div>}
        {phase === "orb" && RANK(best) >= RANK("SSR") && <div className="meteor" style={{ ["--c" as any]: ORB[best] }} />}
        <div className="pseq-hint">{L("点击跳过", "Tap to skip")}</div>
      </div>}
      {phase === "cine" && pool === "civ" && <div className="civ-pull" onClick={e => { e.stopPropagation(); setPhase("cards"); }}><CivEntrance id={rs[bestIdx].id} /><p className="dim small">{L("点击继续", "Tap to continue")}</p></div>}
      {phase === "cine" && pool !== "civ" && <SummonShow rarity={best} hero={pool === "hero" || pool === "city" ? rs[bestIdx].id : undefined} onDone={() => setPhase("cards")} />}
      {(phase === "cards" || phase === "done") && <div className="pseq-cards">
        <div className={`pgrid n${rs.length}`}>{rs.map((r, i) => (
          <div key={i} data-i={i} className={`pcard r-${r.rarity} ${i < flipped ? "up" : ""}`} style={{ animationDelay: `${i * 45}ms`, ["--c" as any]: ORB[r.rarity] }}>
            <div className="pc-in">
              <div className="pc-back"><span>{POOL_NAME[pool][2]}</span></div>
              <div className="pc-front"><PullFace r={r} pool={pool} big={rs.length === 1} /><i className={`rar r-${r.rarity}`}>{r.rarity}</i>{RANK(r.rarity) >= RANK("SSR") && <em className="shine" />}</div>
            </div>
          </div>))}</div>
        <div className="pseq-foot">{phase === "done"
          ? <button className="gbtn primary big" onClick={e => { e.stopPropagation(); onDone(); }}>{L("确定", "OK")}</button>
          : <button className="gbtn" onClick={e => { e.stopPropagation(); setFlipped(rs.length); }}>{L("全部翻开", "Reveal all")}</button>}</div>
      </div>}
    </div>
  );
}

/** High-rarity summon cinematics. Always skippable. */
export function SummonShow({ rarity, hero, onDone }: { rarity: Rarity; hero?: string; onDone: () => void }) {
  const { world } = useGame();
  const { L, lang } = useLang();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const seq: Record<string, number[]> = { SSR: [900], UR: [700, 1100], LR: [600, 900, 1100], EX: [1500, 700, 900, 1500] };
    const steps = seq[rarity] || [800];
    let t = 0; const ids: any[] = [];
    steps.forEach((d, i) => { t += d; ids.push(setTimeout(() => setPhase(i + 1), t)); });
    ids.push(setTimeout(onDone, t + 2400));
    if (rarity === "EX") { sfx.wrong(); ids.push(setTimeout(() => { sfx.sweep(); fx.sweep(); }, 2200)); }
    else if (rarity === "LR") { sfx.reveal(); ids.push(setTimeout(() => { sfx.victory(); fx.victory(); }, 1500)); }
    else if (rarity === "UR") { sfx.reveal(); ids.push(setTimeout(() => { sfx.victory(); fx.pop(innerWidth / 2, innerHeight / 2, 80); }, 1800)); }
    else { sfx.combo(2); ids.push(setTimeout(() => fx.pop(innerWidth / 2, innerHeight / 2, 50), 900)); }
    return () => ids.forEach(clearTimeout);
  }, []);
  const reveal = (rarity === "SSR" && phase >= 1) || (rarity === "UR" && phase >= 2) || (rarity === "LR" && phase >= 3) || (rarity === "EX" && phase >= 4);
  return (
    <div className={`summon s-${rarity} ph-${phase}`} role="dialog" aria-label={`${rarity} summon`}>
      <div className="sum-rays" /><div className="sum-dust">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ ["--x" as any]: `${(i * 41) % 100}%`, ["--d" as any]: `${(i % 7) * 0.25}s` }} />)}</div>
      {rarity === "SSR" && <div className="portal purple" />}
      {rarity === "UR" && <><div className="crack" /><div className="scan" /></>}
      {rarity === "LR" && <div className="redsky" />}
      {rarity === "EX" && phase < 2 && <div className="fakeerr"><b>⚠ SUMMON.EXE {L("已停止响应", "has stopped responding")}</b><code>ERR_GDP_OVERFLOW 0x0000EX</code><span>{L("正在尝试修复…", "Attempting recovery…")}</span></div>}
      {rarity === "EX" && phase >= 2 && phase < 4 && <div className="shatter">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ["--i" as any]: i }} />)}</div>}
      {rarity === "EX" && phase >= 3 && <div className="rainbow" />}
      {reveal && <div className="reveal">
        {hero ? <Hero id={hero} pose={rarity === "EX" ? "dance" : "victory"} size={220} /> : <div className="gear-reveal">🎁</div>}
        <b className={`rar r-${rarity}`}>{rarity}</b>
        {hero && <span>{hname(hero, lang)} — “{E.HERO[hero].title[lang === "zh" ? 0 : 1]}”</span>}
      </div>}
      <button className="gbtn skip" onClick={onDone}>{L("跳过", "Skip")} ⏭</button>
    </div>
  );
}
