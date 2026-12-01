import { LIMITED } from "../content6";
import React, { useMemo, useState } from "react";
import { CFG, GRADES, RARITIES, type Grade } from "../config";
import * as E from "../engine";
import { HEROES, COSMETICS, type GearDef } from "../content";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { CountryChar, FlagFace } from "./Char";
import { useGame, fmtNum, fmtMoney, hname } from "./GdpApp";
import { Hero, TreeSection } from "./War";
import * as M from "../meta";
import { CityView, TradeMap } from "./Meta";
import { SETS } from "../metadata";
import * as Q from "../squad";
import { CITY_CHARS } from "../content2";

const T = (x: [string, string], lang: string) => x[lang === "zh" ? 0 : 1];
export const STAT_LABEL: Record<string, [string, string]> = {
  atk: ["攻击力", "Attack"], hp: ["生命值", "HP"], def: ["防御力", "Defense"], spd: ["攻击速度", "Attack speed"], acc: ["命中率", "Accuracy"],
  crit: ["暴击率", "Crit rate"], critDmg: ["暴击伤害", "Crit damage"], dodge: ["闪避率", "Dodge"], counter: ["反击率", "Counter"], combo: ["连击率", "Combo"],
  lifesteal: ["吸血率", "Lifesteal"], stun: ["眩晕率", "Stun"], stunRes: ["眩晕抗性", "Stun resist"], dr: ["伤害减免", "Damage reduction"], cdr: ["技能冷却缩减", "Cooldown reduction"],
  gdp: ["GDP增长", "GDP growth"], treasury: ["国库收益", "Treasury bonus"], atkPct: ["攻击%", "Attack %"], hpPct: ["生命%", "HP %"], defPct: ["防御%", "Defense %"], spdPct: ["攻速%", "Speed %"], drop: ["掉落率", "Drop rate"],
};
const PCT = new Set(["crit", "dodge", "counter", "combo", "lifesteal", "stun", "stunRes", "dr", "cdr", "gdp", "treasury", "atkPct", "hpPct", "defPct", "spdPct", "drop"]);
export const fmtStat = (k: string, v: number) => (PCT.has(k) ? `${(v * 100).toFixed(1)}%` : k === "critDmg" ? `×${v.toFixed(2)}` : k === "spd" || k === "acc" ? v.toFixed(2) : fmtNum(v));
function gradeOf(k: string, v: number, def?: E.HeroInst & { grade?: any }): Grade {
  const cap = (CFG.softCap as any)[k] ?? (k === "critDmg" ? 3 : k === "acc" ? 1.5 : 1);
  const idx = Math.max(0, Math.min(9, Math.floor((v / cap) * 10)));
  return GRADES[idx];
}
function StatBar({ k, v, grade }: { k: string; v: number; grade: Grade }) {
  const { lang } = useLang();
  const gi = GRADES.indexOf(grade);
  return <div className={`statbar g${gi}`}><span>{T(STAT_LABEL[k], lang)}</span><div><i style={{ width: `${(gi + 1) * 10}%` }} /></div><b>{grade}</b><em>{fmtStat(k, v)}</em></div>;
}

// ---------------- roster ----------------
export function RosterPanel() {
  const { s, world, bump } = useGame();
  const { L, lang } = useLang();
  const [sel, setSel] = useState(s.leader);
  const def = E.HERO[sel], inst = s.heroes[sel];
  const owned = !!inst;
  const fin = owned ? Q.heroFinalV2(s, sel) : null;
  const specials = [...new Set([...Object.keys(s.heroes).filter(id => id.startsWith("X_")), ...LIMITED.map(l => l.id)])].map(id => E.HERO[id]).filter(Boolean);
  const order = [...HEROES, ...CITY_CHARS.map(c => E.HERO[c.id]), ...specials].sort((a, b) => (s.heroes[b.id] ? 1 : 0) - (s.heroes[a.id] ? 1 : 0) || RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
  return (
    <div className="panel two">
      <div className="grid-heroes">
        {order.map(h => (
          <button key={h.id} className={`hcard r-${h.rarity} ${sel === h.id ? "on" : ""} ${s.heroes[h.id] ? "" : "locked"}`} onClick={() => setSel(h.id)}>
            <Hero id={h.id} size={70} />
            <b>{hname(h.id, lang)}</b><small className={`rar r-${h.rarity}`}>{h.rarity}</small>
            {s.heroes[h.id] ? <em>Lv{s.heroes[h.id].level} {"★".repeat(s.heroes[h.id].stars)}</em> : <em>{h.id.startsWith("X_") && LIMITED.some(l => l.id === h.id) ? L("绝版 · 仅鬼画符", "Out of print · talisman only") : L("未获得", "Not owned")}</em>}
            {s.team.slots.includes(h.id) && <i className="lead">{L("出战", "In squad")}</i>}
          </button>))}
      </div>
      <div className="detail">
        <div className="detail-head">
          <Hero id={sel} pose={owned ? "dance" : "idle"} size={150} />
          <div>
            <h2>{hname(sel, lang)} <small className={`rar r-${def.rarity}`}>{def.rarity}</small></h2>
            <div className="title">“{T(def.title, lang)}”</div>
            {owned && <div className="cp">{L("战斗力（仅供参考）", "Power (reference only)")} <b>{fmtNum(E.power(fin!))}</b></div>}
            {owned && <div className="row">
              <button className="gbtn primary" disabled={s.res.treasury < E.heroLevelCost(s, inst)} onClick={() => { if (E.levelUp(s, sel)) { sfx.correct(); bump(); } }}>{L("升级", "Level up")} 💰{fmtNum(E.heroLevelCost(s, inst))}</button>
              <button className="gbtn" onClick={() => { let n = 0; while (n < 10 && E.levelUp(s, sel)) n++; if (n) { sfx.correct(); bump(); } }}>×10</button>
              <button className="gbtn" disabled={inst.stars >= CFG.awaken.maxStars || inst.shards < CFG.awaken.shardCost[inst.stars]} onClick={() => { if (E.awaken(s, sel)) { sfx.victory(); fx.pop(innerWidth * 0.7, 200, 50); bump(); } }}>{L("觉醒", "Awaken")} ★{inst.stars} ({inst.shards}/{CFG.awaken.shardCost[inst.stars] ?? "—"})</button>
              {!s.team.slots.includes(sel) && <button className="gbtn" onClick={() => { const i = s.team.slots.indexOf(null); if (i >= 0) { s.team.slots[i] = sel; bump(); } }} disabled={!s.team.slots.includes(null)}>{L("加入小队", "Add to squad")}</button>}
            </div>}
          </div>
        </div>
        <div className="skills-list">
          <p><b>{L("普攻", "Basic")} · {T(def.normal.name, lang)}</b></p>
          <p><b>{L("被动", "Passive")} · {T(def.passive.name, lang)}</b> {T(def.passive.desc, lang)}</p>
          {def.passive.unlock && <p className={owned && E.unlockActive(s, sel) ? "unlocked" : "dim"}><b>{L("成长特性", "Growth trait")} · {T(def.passive.unlock.name, lang)}</b> {T(def.passive.unlock.desc, lang)}</p>}
          <p><b>{L("主动", "Active")} · {T(owned ? Q.activeName(s, sel) : def.active.name, lang)}</b> ({def.active.cd}s) {T(owned ? Q.activeDesc(s, sel) : def.active.desc, lang)}</p>
          <p><b>{L("终极", "Ultimate")} · {T(def.ult.name, lang)}</b> {T(def.ult.desc, lang)}</p>
          <p className="dim">{L("弱点：", "Weakness: ")}{T(def.weak, lang)}</p>
          {E.CITY[sel] && <p className="dim small">{E.CITY[sel].emblem === "flag" ? L("身体纹理使用该地区的官方旗帜。", "Body texture uses the territory's official flag.") : L("城市纹章为本游戏原创设计，不代表官方市徽。", "City emblem is an original game design, not an official city symbol.")} {L("轮廓：", "Outline: ")}{(world as any).cityChars?.[sel]?.outline}</p>}
          {!owned && E.CITY[sel] && <p className="small">{L("获取：城市召唤池；部分城市可由对应城市 Boss 碎片招募", "Get it from the City pool; some cities are also recruited with shards from their city boss")} {s.cityShards[sel] ? `(${s.cityShards[sel]}/${E.CITY_SHARDS_TO_RECRUIT})` : ""}</p>}
        </div>
        {owned && <TreeSection id={sel} />}
        {fin && <div className="stats">
          <StatBar k="atk" v={fin.atk} grade={def.grade.atk} /><StatBar k="hp" v={fin.hp} grade={def.grade.hp} />
          <StatBar k="def" v={fin.def} grade={def.grade.def} /><StatBar k="spd" v={fin.spd} grade={def.grade.spd} />
          {(["crit", "critDmg", "dodge", "counter", "combo", "lifesteal", "stun", "stunRes", "dr", "cdr", "acc"] as const).map(k => <StatBar key={k} k={k} v={fin[k]} grade={gradeOf(k, fin[k])} />)}
          <p className="dim small">{L("攻击/生命/防御/攻速显示成长等级；其余属性按软上限比例评级。闪避、吸血、眩晕、冷却缩减等有软上限。", "Attack/HP/Defense/Speed show growth grades; other stats are graded against their soft caps.")}</p>
        </div>}
      </div>
    </div>
  );
}

// ---------------- gear ----------------
const SLOT_NAME: Record<string, [string, string]> = { core: ["地标核心", "Landmark core"], weapon: ["武器", "Weapon"], defense: ["防御设施", "Defense facility"], plaza: ["商业广场", "Commerce plaza"], special: ["特殊设施", "Special facility"], acc1: ["饰品 1", "Accessory 1"], acc2: ["饰品 2", "Accessory 2"] };
const CAT_NAME: Record<string, [string, string]> = { core: ["地标核心", "Landmark"], plaza: ["商业广场", "Plaza"], transport: ["交通设施", "Transport"], heritage: ["历史遗迹", "Heritage"], industry: ["工业设施", "Industry"], finance: ["金融建筑", "Finance"], special: ["特殊设施", "Special"], weapon: ["武器", "Weapon"] };
const GEAR_ICON: Record<string, string> = { core: "🗼", plaza: "🏪", transport: "🚄", heritage: "🏛️", industry: "🏭", finance: "🏦", special: "✨", weapon: "🗡️" };
export function GearCard({ g, onClick, sel, small }: { g: E.GearInst; onClick?: () => void; sel?: boolean; small?: boolean }) {
  const { lang } = useLang(); const d = E.GEAR[g.id];
  return <button className={`gcard r-${d.rarity} ${sel ? "on" : ""} ${small ? "small" : ""}`} onClick={onClick}><i>{GEAR_ICON[d.cat]}</i><b>{T(d.name, lang)}</b><small className={`rar r-${d.rarity}`}>{d.rarity}{g.lvl ? ` +${g.lvl}` : ""}</small></button>;
}
export function GearPanel() {
  const { s, bump } = useGame();
  const { L, lang } = useLang();
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [fuseSel, setFuseSel] = useState<string[]>([]);
  const [fuseMode, setFuseMode] = useState(false);
  const [who, setWho] = useState(s.team.slots.find(Boolean) || s.leader);
  const [keep, setKeep] = useState<number | null>(null); const [inh, setInh] = useState<string | null>(null);
  const eq = E.equippedUids(s); const l = s.equip[who] || { plaza: [] };
  const g = s.gear.find(x => x.uid === sel); const d = g && E.GEAR[g.id];
  const { econ } = E.heroMods(s, who);
  const list = s.gear.filter(x => filter === "all" || E.slotOf(x.id) === filter).sort((a, b) => RARITIES.indexOf(E.GEAR[b.id].rarity) - RARITIES.indexOf(E.GEAR[a.id].rarity) || b.lvl - a.lvl);
  const slots: [string, string | undefined][] = [["core", l.core], ["weapon", l.weapon], ["defense", l.defense], ...Array.from({ length: E.plazaSlots(s, who) }, (_, i) => ["plaza", l.plaza[i]] as [string, string | undefined]),
    ...(M.specialSlotOpen(s) ? [["special", l.special]] as [string, string | undefined][] : []), ...Array.from({ length: M.accSlotsOpen(s, who) }, (_, i) => [i ? "acc2" : "acc1", i ? l.acc2 : l.acc1] as [string, string | undefined])];
  const sets = M.setsOf(s, who);
  const cost = g ? E.enhanceCost(s, g) : null;
  return (
    <div className="panel two">
      <div>
        <h3>{L("角色装备", "Loadout")} — <select value={who} onChange={e => setWho(e.target.value)}>{Object.keys(s.heroes).map(id => <option key={id} value={id}>{hname(id, lang)}{s.team.slots.includes(id) ? " ★" : ""}</option>)}</select></h3>
        {sets.length > 0 && <p className="tag">{L("套装生效：", "Set bonus: ")}{SETS.filter(x => sets.includes(x.flag)).map(x => `${T(x.name, lang)}（${T(x.desc, lang)}）`).join("；")}</p>}
        <div className="slots">{slots.map(([slot, uid], i) => { const gi = s.gear.find(x => x.uid === uid); return <div key={i} className="slot"><small>{T(SLOT_NAME[slot], lang)}</small>{gi ? <GearCard g={gi} small onClick={() => setSel(gi.uid)} sel={sel === gi.uid} /> : <div className="empty">—</div>}</div>; })}</div>
        <p className="dim small">{L("特殊设施槽由科技“先进建筑”解锁；饰品槽在角色 Lv50/100 解锁，饰品按 50% 生效。套装：同一套装 3 件生效。", "Special slot: Advanced Architecture tech. Accessory slots at Lv50/100 (50% effect). Sets activate at 3 pieces.")} </p>
        <p className="dim small">{L(`商业广场可装备多件（含同名），同名第 n 件效果 ×${CFG.gear.plazaStackDecay}^(n−1)。广场槽位在 Lv${CFG.gear.plazaSlotsAtLevel.join("/")} 解锁。`, `Plazas stack (even duplicates); the n-th copy counts ×${CFG.gear.plazaStackDecay}^(n−1). Slots unlock at Lv${CFG.gear.plazaSlotsAtLevel.join("/")}.`)}</p>
        <div className="row"><h3>{L("仓库", "Inventory")} ({s.gear.length})</h3>
          {["all", "core", "weapon", "defense", "plaza"].map(f => <button key={f} className={`gbtn small ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>{f === "all" ? L("全部", "All") : T(SLOT_NAME[f], lang)}</button>)}
          <button className={`gbtn small ${fuseMode ? "on" : ""}`} onClick={() => { setFuseMode(!fuseMode); setFuseSel([]); }}>⚗️ {L("合成", "Fuse")}</button>
        </div>
        {fuseMode && <div className="fusebar">{L(`选择 ${CFG.gear.fuseCount} 件同稀有度、同类别（地标/武器）的未装备装备，合成为高一级的随机装备。`, `Pick ${CFG.gear.fuseCount} unequipped items of the same rarity and family to fuse into a random higher-rarity item.`)} ({fuseSel.length}/3)
          <button className="gbtn primary small" disabled={fuseSel.length !== 3} onClick={() => { const r = E.fuse(s, fuseSel, E.rngOf(s)); if (r) { sfx.victory(); setSel(r.uid); setFuseSel([]); bump(); } else sfx.wrong(); }}>{L("合成", "Fuse")}</button></div>}
        <div className="inv">{list.map(x => <div key={x.uid} className="invcell"><GearCard g={x} sel={fuseMode ? fuseSel.includes(x.uid) : sel === x.uid} onClick={() => fuseMode ? (!eq.has(x.uid) && setFuseSel(f => f.includes(x.uid) ? f.filter(u => u !== x.uid) : f.length < 3 ? [...f, x.uid] : f)) : setSel(x.uid)} />{eq.has(x.uid) && <i className="eqmark">E</i>}</div>)}</div>
      </div>
      <div className="detail">
        {g && d ? <>
          <h2><span>{GEAR_ICON[d.cat]}</span> {T(d.name, lang)} <small className={`rar r-${d.rarity}`}>{d.rarity} +{g.lvl}</small></h2>
          <p className="dim">{T(CAT_NAME[d.cat], lang)} · {L("槽位", "Slot")}: {T(SLOT_NAME[E.slotOf(g.id)], lang)}</p>
          <h4>{L("主属性", "Main stats")}</h4>
          <ul className="statlist">{Object.entries(E.gearMain(g, econ)).map(([k, v]) => <li key={k}>{T(STAT_LABEL[k] || [k, k], lang)} <b>+{fmtStat(k, v)}</b></li>)}</ul>
          {g.subs.length > 0 && <><h4>{L("随机副属性", "Random substats")}</h4><ul className="statlist">{g.subs.map(([k, v], i) => <li key={i}>{T(STAT_LABEL[k] || [k, k], lang)} <b>+{fmtStat(k, v)}</b></li>)}</ul></>}
          {d.special && <p className="special"><b>{T(d.special.name, lang)}</b> — {T(d.special.desc, lang)}</p>}
          <div className="row">
            {!eq.has(g.uid) ? <button className="gbtn primary" onClick={() => { E.equip(s, who, g.uid); sfx.click(); bump(); }}>{L("装备", "Equip")}</button> : <button className="gbtn" onClick={() => { for (const h of Object.keys(s.equip)) E.unequip(s, h, g.uid); bump(); }}>{L("卸下", "Unequip")}</button>}
            {!eq.has(g.uid) && d.cat === "special" && M.specialSlotOpen(s) && <button className="gbtn" onClick={() => { M.equipTo(s, who, g.uid, "special"); bump(); }}>{L("装入特殊槽", "To special slot")}</button>}
            {!eq.has(g.uid) && d.cat !== "weapon" && M.accSlotsOpen(s, who) > 0 && <button className="gbtn" onClick={() => { M.equipTo(s, who, g.uid, !l.acc1 || M.accSlotsOpen(s, who) < 2 ? "acc1" : "acc2"); bump(); }}>{L("装为饰品（50%）", "As accessory (50%)")}</button>}
            <button className={`gbtn small ${s.locked.includes(g.uid) ? "on" : ""}`} onClick={() => { M.toggleLock(s, g.uid); bump(); }}>{s.locked.includes(g.uid) ? "🔒" : "🔓"} {L("锁定", "Lock")}</button>
            <button className="gbtn" disabled={!cost || g.lvl >= CFG.gear.maxEnhance || s.res.treasury < cost.treasury || s.res.mats < cost.mats} onClick={() => { if (E.enhance(s, g.uid)) { sfx.correct(); bump(); } }}>{L("强化", "Enhance")} 💰{fmtNum(cost!.treasury)} 🔩{cost!.mats}</button>
            {!eq.has(g.uid) && !s.locked.includes(g.uid) && <button className="gbtn danger" onClick={() => { const m = E.salvage(s, g.uid); if (m) { setSel(null); bump(); } }}>{L("分解", "Salvage")} → 🔩{CFG.rarity.salvageMats[d.rarity] + g.lvl * 2}</button>}
          </div>
          {g.subs.length > 0 && <div className="reforge"><h4>{L("重铸副属性", "Reforge substats")}</h4>
            <div className="row">{g.subs.map(([k], i) => <button key={i} className={`gbtn small ${keep === i ? "on" : ""}`} onClick={() => setKeep(keep === i ? null : i)}>🔒 {T(STAT_LABEL[k] || [k, k], lang)}</button>)}</div>
            <button className="gbtn" onClick={() => { if (M.reforge(s, g.uid, keep, E.rngOf(s))) { sfx.correct(); bump(); } else sfx.wrong(); }}>{L("重铸", "Reforge")} 🔩{M.reforgeCost(s, g.uid, keep).mats} 💰{fmtNum(M.reforgeCost(s, g.uid, keep).treasury)}</button>
            <small className="dim">{L("锁定一条（额外 10 材料）后重铸其余副属性。", "Lock one (+10 materials) and re-roll the rest.")}</small></div>}
          <div className="reforge"><h4>{L("继承强化等级", "Inherit enhancement")}</h4>
            <select value={inh || ""} onChange={e => setInh(e.target.value || null)}><option value="">{L("选择来源（同槽位、等级更高）", "Source (same slot, higher level)")}</option>{s.gear.filter(x => x.uid !== g.uid && E.slotOf(x.id) === E.slotOf(g.id) && x.lvl > g.lvl).map(x => <option key={x.uid} value={x.uid}>{T(E.GEAR[x.id].name, lang)} +{x.lvl}</option>)}</select>
            <button className="gbtn small" disabled={!inh} onClick={() => { if (inh && M.inherit(s, inh, g.uid)) { setInh(null); sfx.correct(); bump(); } else sfx.wrong(); }}>{L("继承", "Inherit")}</button></div>
        </> : <p className="dim">{L("选择一件装备查看详情。低级装备可以分解为强化材料，或三合一合成。", "Select an item. Low-rarity gear can be salvaged into materials or fused 3→1.")}</p>}
      </div>
    </div>
  );
}

// ---------------- cities ----------------
const DIST: Record<E.District, [string, string, string, string, string]> = {
  res: ["住宅区", "Residential", "🏘️", "城市所有产出 +3%/级", "+3% all city output per level"],
  com: ["商业区", "Commercial", "🛍️", "国库收入", "Treasury income"], ind: ["工业区", "Industrial", "🏭", "攻击力", "Attack"],
  fin: ["金融区", "Financial", "🏦", "GDP 增长", "GDP growth"], tour: ["旅游区", "Tourism", "🏝️", "掉落率", "Drop rate"],
  trans: ["交通设施", "Transport", "🚇", "贸易路线（每 3 级 1 条）", "Trade routes (1 per 3 levels)"], sci: ["科研中心", "Research", "🔬", "技能冷却缩减", "Cooldown reduction"], pub: ["公共设施", "Public", "🏥", "生命与防御", "HP & defense"],
};
function Skyline({ tier, seed }: { tier: number; seed: number }) {
  const n = 5 + tier * 3; const rng = (i: number) => ((Math.sin(seed * 999 + i * 77.7) + 1) / 2);
  const maxH = [18, 30, 50, 70, 92][tier];
  return (
    <svg viewBox="0 0 200 100" className={`skyline t${tier}`} preserveAspectRatio="none">
      <rect width="200" height="100" className="sky" />
      {tier >= 4 && <circle cx="160" cy="20" r="10" className="moon" />}
      {Array.from({ length: n }, (_, i) => {
        const w = 200 / n, h = 8 + rng(i) * maxH, x = i * w;
        return <g key={i}><rect x={x + 1} y={100 - h} width={w - 2} height={h} className={tier <= 0 ? "hut" : "bld"} />
          {tier >= 2 && h > 30 && <rect x={x + w / 2 - 1} y={100 - h - 6} width="2" height="6" className="ant" />}
          {tier >= 1 && Array.from({ length: Math.floor(h / 10) }, (_, j) => <rect key={j} x={x + 3} y={100 - h + 4 + j * 10} width={Math.max(1, w - 6)} height="3" className="win" />)}
          {tier <= 0 && <path d={`M${x} ${100 - h}l${w / 2} -8l${w / 2} 8z`} className="roof" />}</g>;
      })}
      {tier >= 4 && <path d="M0 70 Q100 50 200 70" className="maglev" />}
    </svg>
  );
}
export function CitiesPanel() {
  const { s, bump } = useGame();
  const { L, lang } = useLang();
  const [ci, setCi] = useState(0);
  const [routeFrom, setRouteFrom] = useState<number | null>(null);
  const { econ } = E.heroMods(s, s.leader);
  const eff = E.cityEffects(s, econ);
  const c = s.cities[ci];
  return (
    <div className="panel two">
      <div>
        <h3>{L("你的城市", "Your cities")} <small className="dim">({L("来自真实地理数据", "from real geographic data")})</small></h3>
        <div className="city-list">{s.cities.map((x, i) => {
          const t = E.cityTier(x), sp = E.specialization(x);
          return <button key={i} className={`citycard ${ci === i ? "on" : ""} ${routeFrom === i ? "routing" : ""}`} onClick={() => { if (routeFrom !== null && routeFrom !== i) { if (E.setRoute(s, routeFrom, i)) sfx.correct(); else sfx.wrong(); setRouteFrom(null); bump(); } else setCi(i); }}>
            <Skyline tier={t} seed={i + 1} />
            <b>{lang === "zh" ? x.zh : x.en}</b><small>{x.kind === "district" ? L("行政区", "District") : L("城市", "City")} · {T(E.TIER_NAMES[t], lang)} · Σ{E.cityTotal(x)}</small>
            {sp && <em>{DIST[sp][2]} {L("专业化", "Specialised")}</em>}
          </button>;
        })}</div>
        <div className="routes">
          <h4>{L("贸易路线", "Trade routes")} {s.routes.length}/{E.maxRoutes(s)}</h4>
          {s.routes.map(([a, b], i) => <span key={i} className="chip">{s.cities[a][lang === "zh" ? "zh" : "en"]} ⇄ {s.cities[b][lang === "zh" ? "zh" : "en"]} <button className="x" onClick={() => { E.setRoute(s, a, b); bump(); }}>×</button></span>)}
          <button className="gbtn small" disabled={s.routes.length >= E.maxRoutes(s)} onClick={() => setRouteFrom(ci)}>{routeFrom !== null ? L("点击另一座城市…", "Click another city…") : L("从当前城市新建路线", "New route from this city")}</button>
          <p className="dim small">{L(`只有两座专业化方向不同的城市之间的路线才产生协同（每条 +${CFG.city.tradeRouteBonus * 100}%，受交通等级加成）。同一城市越发达，继续升级越贵（每级总和 +${CFG.city.cityTotalPenalty * 100}% 费用），鼓励多城市专业化。`, `Routes only synergise between cities with different specialisations (+${CFG.city.tradeRouteBonus * 100}% each, boosted by transport). Each level already in a city adds +${CFG.city.cityTotalPenalty * 100}% to its upgrade costs, so spreading and specialising beats maxing one city.`)}</p>
        </div>
        <TradeMap />
        <div className="effects">
          <h4>{L("全部城市合计效果", "Total city effects")}</h4>
          <span>💰 {fmtNum(E.cityIncome(s, econ))}/s</span><span>⚔️ +{fmtStat("atkPct", eff.mods.atkPct || 0)}</span><span>📈 +{fmtStat("gdp", eff.mods.gdp || 0)}</span>
          <span>🎁 +{fmtStat("drop", eff.drop)}</span><span>⏱️ +{fmtStat("cdr", eff.mods.cdr || 0)}</span><span>❤️ +{fmtStat("hpPct", eff.mods.hpPct || 0)}</span>
        </div>
      </div>
      <div className="detail">
        {c && <>
          <h2>{lang === "zh" ? c.zh : c.en} <small>{T(E.TIER_NAMES[E.cityTier(c)], lang)}</small></h2>
          <CityView ci={ci} />
          <p className="dim">{L("城市倍率", "City multiplier")} ×{E.cityMult(s, ci, econ).toFixed(2)} · {L("下一阶段", "Next tier at")} Σ{CFG.city.tiers[E.cityTier(c) + 1] ?? "MAX"}</p>
          <div className="districts">{E.DISTRICTS.map(d => {
            const cost = E.cityCost(s, ci, d, econ);
            return <div key={d} className="district"><span className="ic">{DIST[d][2]}</span><div><b>{T([DIST[d][0], DIST[d][1]], lang)} Lv{c.d[d]}</b><small>{T([DIST[d][3], DIST[d][4]], lang)}</small></div>
              <button className="gbtn small" disabled={!isFinite(cost) || s.res.treasury < cost} onClick={() => { if (E.upgradeCity(s, ci, d, econ)) { sfx.correct(); bump(); } }}>{isFinite(cost) ? `💰${fmtNum(cost)}` : "MAX"}</button></div>;
          })}</div>
        </>}
      </div>
    </div>
  );
}

// ---------------- ranking ----------------
export function RankPanel() {
  const { s, world } = useGame();
  const { L, lang } = useLang();
  const rows = E.leaderboard(s, world); const me = rows.findIndex(r => r.player);
  const show = new Set<number>([...Array(15).keys(), ...Array.from({ length: 11 }, (_, i) => me - 5 + i)].filter(i => i >= 0 && i < rows.length));
  const PROF: Record<string, [string, string]> = { steady: ["稳健", "Steady"], burst: ["爆发", "Bursty"], late: ["后发", "Late bloomer"], cyclic: ["周期", "Cyclical"], trade: ["贸易", "Trade-driven"] };
  let lastI = -1;
  return (
    <div className="panel">
      <h3>{L("世界 GDP 排行榜", "World GDP ranking")} — {L("你排在", "You are")} #{me + 1} / {rows.length}</h3>
      <p className="dim small">{L(`AI 国家以 Natural Earth 的真实 GDP 为起点，并按各自策略随世界时间增长（世界时间 ${s.worldHours.toFixed(1)} 小时）。梵蒂冈无 GDP 数据，未列入。`, `AI nations start from real Natural Earth GDP and grow by their own strategy over world time (${s.worldHours.toFixed(1)} h). The Holy See has no GDP data and is not listed.`)}</p>
      <table className="ranktable"><tbody>{rows.map((r, i) => {
        if (!show.has(i)) return null;
        const gap = lastI >= 0 && i - lastI > 1; lastI = i;
        return <React.Fragment key={r.id}>{gap && <tr className="gap"><td colSpan={4}>⋯</td></tr>}<tr className={r.player ? "me" : ""}><td>#{i + 1}</td><td><FlagFace id={r.id} size={34} expr={r.player ? "grin" : i < me ? "smug" : "sad"} /> {hname(r.id, lang)}{r.player && ` (${L("你", "you")})`}</td><td>{fmtMoney(r.gdp, lang)}</td><td className="dim">{r.profile ? T(PROF[r.profile], lang) : "—"}</td></tr></React.Fragment>;
      })}</tbody></table>
    </div>
  );
}

// ---------------- more: cosmetics, knowledge exchange, codex, save ----------------
export function MorePanel({ onReset }: { onReset: () => void }) {
  const { s, bump, world } = useGame();
  const { L, lang } = useLang();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="panel">
      <h3>{L("服装（纯外观，不影响数值）", "Outfits (cosmetic only, no stats)")}</h3>
      <div className="cos">{COSMETICS.map(c => {
        const own = s.cosmetics.owned.includes(c.id);
        return <div key={c.id} className={`cosc ${s.cosmetics.worn === c.id ? "on" : ""}`}>
          <CountryChar id={s.leader} body={world.bodies[s.leader]} face={world.faces[s.leader]} anim={E.HERO[s.leader].anim} hat={c.id} size={70} />
          <b>{T(c.name, lang)}</b>
          {own ? <button className="gbtn small" onClick={() => { s.cosmetics.worn = s.cosmetics.worn === c.id ? undefined : c.id; bump(); }}>{s.cosmetics.worn === c.id ? L("脱下", "Remove") : L("穿上", "Wear")}</button>
            : <button className="gbtn small" disabled={s.res.gold < c.cost} onClick={() => { s.res.gold -= c.cost; s.cosmetics.owned.push(c.id); s.cosmetics.worn = c.id; sfx.unlock(); bump(); }}>🥇{c.cost}</button>}
        </div>;
      })}</div>
      <h3>{L("地理知识点", "Knowledge points")}</h3>
      <p>{L("在主游戏答对的题目会转化为知识点（只单向流入，养成内容不会影响主游戏的任何计分）。", "Correct answers in the main game turn into knowledge points (one-way: nothing here affects main-game scoring).")} 🧠 {fmtNum(s.res.kp)}</p>
      <button className="gbtn" disabled={!E.exchangeKp(structuredClone(s), 1)} onClick={() => { if (E.exchangeKp(s, 1)) { sfx.correct(); bump(); } }}>{CFG.economy.knowledgeToGold} 🧠 → 1 🥇</button>
      <button className="gbtn" disabled={s.res.kp < CFG.economy.knowledgeToGold * 10} onClick={() => { if (E.exchangeKp(s, 10)) { sfx.correct(); bump(); } }}>{CFG.economy.knowledgeToGold * 10} 🧠 → 10 🥇</button>
      <h3>{L("统计", "Stats")}</h3>
      <p className="dim">{L("击杀", "Kills")} {s.stats.kills} · {L("精英", "Elites")} {s.stats.elites} · {L("Boss 胜利", "Boss wins")} {s.stats.bossWins} · {L("打字竞赛", "Races")} {s.stats.raceWins}/{s.stats.races} · {L("抽奖", "Pulls")} {s.stats.pulls} · {L("游戏时长", "Play time")} {(s.playSeconds / 3600).toFixed(1)}h</p>
      {s.titles.length > 0 && <p>{L("称号", "Titles")}: {s.titles.map(t => <span key={t} className="chip">{t}</span>)}</p>}
      {s.trophies.length > 0 && <p>{L("奖杯", "Trophies")}: {s.trophies.map(t => <span key={t} className="chip">🏆 {t}</span>)}</p>}
      <h3>{L("存档", "Save")}</h3>
      <p className="dim small">{L("存档保存在本机浏览器（每 5 秒自动保存）。", "Saved locally in this browser every 5 s.")}</p>
      {!confirm ? <button className="gbtn danger" onClick={() => setConfirm(true)}>{L("删除 GDP WARS 存档", "Delete GDP WARS save")}</button>
        : <span><b>{L("确定吗？此操作无法撤销。", "Sure? This cannot be undone.")}</b> <button className="gbtn danger" onClick={onReset}>{L("删除", "Delete")}</button> <button className="gbtn" onClick={() => setConfirm(false)}>{L("取消", "Cancel")}</button></span>}
    </div>
  );
}
