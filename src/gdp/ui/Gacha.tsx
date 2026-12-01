import React, { useEffect, useState } from "react";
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

export function GachaPanel() {
  const { s, bump, world } = useGame();
  const { L, lang } = useLang();
  const [pool, setPool] = useState<E.Pool>("hero");
  const [res, setRes] = useState<E.PullResult[] | null>(null);
  const [show, setShow] = useState<null | { rarity: Rarity; hero?: string }>(null);
  const [tab, setTab] = useState<"pull" | "rates" | "history">("pull");
  const [civShow, setCivShow] = useState<string | null>(null);
  const rates = E.effectiveRates(pool);
  const c1 = E.pullCost(s, pool, 1), c10 = E.pullCost(s, pool, 10);
  function go(n: 1 | 10, cur: "treasury" | "gold") {
    const r = E.pull(s, pool, n, cur, E.rngOf(s)); if (!r) { sfx.wrong(); return; }
    bump(); setRes(r);
    const t = top(r); const heroIdx = r.findIndex(x => x.rarity === t);
    if (pool === "civ") setCivShow(r[heroIdx].id);
    else if (RARITIES.indexOf(t) >= RARITIES.indexOf("SSR")) setShow({ rarity: t, hero: pool === "hero" || pool === "city" ? r[heroIdx].id : undefined });
    else { sfx.correct(); }
  }
  const pity = s.pity[pool];
  return (
    <div className="panel gacha">
      <div className="row">{(Object.keys(POOL_NAME) as E.Pool[]).map(p => <button key={p} className={`gbtn ${pool === p ? "on" : ""}`} onClick={() => { setPool(p); setRes(null); }}>{POOL_NAME[p][2]} {L(POOL_NAME[p][0], POOL_NAME[p][1])}</button>)}
        <span className="spacer" />{(["pull", "rates", "history"] as const).map(t => <button key={t} className={`gbtn small ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t === "pull" ? L("召唤", "Summon") : t === "rates" ? L("概率公示", "Rates") : L("抽奖记录", "History")}</button>)}</div>
      {tab === "pull" && <>
        <div className={`gacha-stage pool-${pool}`}>
          <div className="portal-idle">{POOL_NAME[pool][2]}</div>
          <p>{L(`保底：距离必出 UR 及以上还有 ${CFG.gacha.hardPity - pity.sinceTop} 抽（第 ${CFG.gacha.softPityStart} 抽起概率逐步提升）· 每次十连至少 1 个 SR+`, `Pity: UR+ guaranteed within ${CFG.gacha.hardPity - pity.sinceTop} pulls (rates rise from pull ${CFG.gacha.softPityStart}) · every 10-pull has an SR+`)}</p>
          <div className="row center">
            <button className="gbtn primary big" disabled={s.res.treasury < c1.treasury} onClick={() => go(1, "treasury")}>{L("单抽", "×1")} 💰{fmtNum(c1.treasury)}</button>
            <button className="gbtn primary big" disabled={s.res.treasury < c10.treasury} onClick={() => go(10, "treasury")}>{L("十连", "×10")} 💰{fmtNum(c10.treasury)}</button>
            <button className="gbtn big" disabled={s.res.gold < c1.gold} onClick={() => go(1, "gold")}>×1 🥇{c1.gold}</button>
            <button className="gbtn big" disabled={s.res.gold < c10.gold} onClick={() => go(10, "gold")}>×10 🥇{c10.gold}</button>
          </div>
          <p className="dim small">{L("所有抽奖资源都通过游戏获得，没有任何真实货币充值。抽奖价格随最高关卡增长，以保持与收入同步。", "All summon currency is earned in-game; there is no real-money purchase. Prices scale with your best stage to keep pace with income.")}</p>
        </div>
        {res && <div className="pull-results">{res.map((r, i) => (
          <div key={i} className={`pr r-${r.rarity}`} style={{ animationDelay: `${i * 60}ms` }}>
            {pool === "hero" || pool === "city" ? <><Hero id={r.id} pose="victory" size={70} /><b>{hname(r.id, lang)}</b>{r.dupe && <small>{L("重复 → 碎片", "Dupe → shards")} +{r.shards}</small>}</>
              : pool === "civ" ? <><CivEmblem c={E.CIV[r.id]} size={60} /><b>{hname(r.id, lang)}</b>{r.dupe && <small>{L("重复 → 碎片", "Dupe → shards")} +{r.shards}</small>}</>
              : r.gear && <GearCard g={r.gear} />}
            <i className={`rar r-${r.rarity}`}>{r.rarity}</i>
          </div>))}</div>}
      </>}
      {tab === "rates" && <table className="rates"><thead><tr><th>{L("稀有度", "Rarity")}</th><th>{L("概率", "Rate")}</th><th>{L("可获得", "Contents")}</th></tr></thead><tbody>
        {RARITIES.filter(r => rates[r] > 0).map(r => <tr key={r}><td><span className={`rar r-${r}`}>{r}</span></td><td>{rates[r].toFixed(2)}%</td><td className="small">{E.poolItems(pool).filter(x => x.rarity === r).map(x => pool === "hero" || pool === "city" || pool === "civ" ? hname(x.id, lang) : E.GEAR[x.id].name[lang === "zh" ? 0 : 1]).join("、")}</td></tr>)}
        <tr><td colSpan={3} className="dim small">{L(`同稀有度内每个物品概率相等。第 ${CFG.gacha.softPityStart + 1} 抽起 UR+ 概率每抽 +${CFG.gacha.softPityStep * 100}%，第 ${CFG.gacha.hardPity} 抽必出 UR+；十连第 10 抽若前 9 抽无 SR+ 则必为 SR。`, `Items of the same rarity are equally likely. From pull ${CFG.gacha.softPityStart + 1}, UR+ rate +${CFG.gacha.softPityStep * 100}% per pull; pull ${CFG.gacha.hardPity} is a guaranteed UR+. A 10-pull with no SR+ in the first nine makes the tenth an SR.`)}</td></tr>
      </tbody></table>}
      {tab === "history" && <table className="rates"><tbody>{s.history.slice(0, 100).map((h, i) => <tr key={i}><td className="dim small">{new Date(h.at).toLocaleString()}</td><td>{POOL_NAME[h.pool][2]}</td><td><span className={`rar r-${h.rarity}`}>{h.rarity}</span></td><td>{h.pool === "hero" || h.pool === "city" || h.pool === "civ" ? hname(h.id, lang) : E.GEAR[h.id]?.name[lang === "zh" ? 0 : 1]}</td></tr>)}</tbody></table>}
      {civShow && <div className="gdp-modal" onClick={() => setCivShow(null)}><div className="civ-pull"><CivEntrance id={civShow} /><p className="dim small">{L("点击继续", "Tap to continue")}</p></div></div>}
      {show && <SummonShow rarity={show.rarity} hero={show.hero} onDone={() => setShow(null)} />}
    </div>
  );
}

/** High-rarity summon cinematics. Always skippable. */
function SummonShow({ rarity, hero, onDone }: { rarity: Rarity; hero?: string; onDone: () => void }) {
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
