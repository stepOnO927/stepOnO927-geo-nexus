import React, { useMemo, useState } from "react";
import * as E from "../engine";
import { ASSETS, ASSET, STAT_NAME, CAT_NAME, MILESTONES, UNLOCKS, countOf, groupLevel, buyAsset, maxAffordable, rawTotals, combatBonus, assetRates, assetName, type AssetCat, type AssetStat } from "../assets";
import { fmtBig } from "../../core/bignum";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { getSettings, setSettings, useSettings } from "../../core/store";
import { useGame, fmtNum } from "./GdpApp";

type Sort = "income" | "count" | "rarity" | "stat";
const RANK = ["N", "R", "SR", "SSR", "UR", "LR"];

/** 连锁总部 — the commercial asset library (CLASSIC II §15). */
export function AssetsPanel() {
  const { s, bump, banner } = useGame();
  const { L, lang } = useLang();
  const st = useSettings().numStyle || "short";
  const [sort, setSort] = useState<Sort>("count");
  const [cat, setCat] = useState<AssetCat | "all">("all");
  const raw = rawTotals(s); const cb = combatBonus(s); const rates = assetRates(s);
  const F = (b: bigint | number) => fmtBig(b, lang, st);
  const total = ASSETS.reduce((a, x) => a + countOf(s, x.id), 0n);
  const rows = useMemo(() => {
    const r = ASSETS.filter(a => cat === "all" || a.cat === cat).map(a => ({ a, n: countOf(s, a.id) }));
    const val = (x: typeof r[number]) => Object.values(x.a.per).reduce((p, v) => p + (v || 0), 0);
    r.sort((x, y) => sort === "count" ? (y.n > x.n ? 1 : y.n < x.n ? -1 : 0) : sort === "rarity" ? RANK.indexOf(y.a.rarity) - RANK.indexOf(x.a.rarity)
      : sort === "income" ? Number(y.n * BigInt(Math.round(val(y)))) - Number(x.n * BigInt(Math.round(val(x)))) || val(y) - val(x)
      : Object.keys(x.a.per)[0].localeCompare(Object.keys(y.a.per)[0]));
    return r;
  }, [s.assets, sort, cat]);
  function buy(id: string, n: bigint) {
    const before = groupLevel(countOf(s, id));
    if (!buyAsset(s, id, n)) { sfx.wrong(); return; }
    sfx.correct(); const after = groupLevel(countOf(s, id));
    if (after > before) {
      const m = MILESTONES[after]; banner({ kind: "unlock", text: `${ASSET[id].icon} ${assetName(s, ASSET[id], lang)} · ${L(m.name[0], m.name[1])}`, sub: L(`拥有 ${F(countOf(s, id))} 座`, `${F(countOf(s, id))} owned`) });
      fx.pop(innerWidth / 2, innerHeight / 2, 50); s.assetSeen ||= {}; s.assetSeen[id] = after;
      const u = UNLOCKS.find(x => x.asset === id && countOf(s, id) >= x.n && before < groupLevel(x.n)); if (u) banner({ kind: "unlock", text: L(`解锁：${u.name[0]}`, `Unlocked: ${u.name[1]}`), sub: L(u.desc[0], u.desc[1]) });
    }
    bump();
  }
  const skyline = ASSETS.filter(a => countOf(s, a.id) > 0n).map(a => ({ a, h: Math.min(90, 14 + 9 * Math.log10(1 + Number(countOf(s, a.id)))) }));
  return (
    <div className="panel assets">
      <div className="row"><h3>🏬 {L("连锁总部 · 商业资产库", "Chain HQ · Commercial assets")}</h3><span className="spacer" />
        <button className="gbtn small" onClick={() => { s.assetBrand = s.assetBrand === "real" ? "orig" : "real"; bump(); }}>{s.assetBrand === "real" ? L("显示：真实品牌（非官方）", "Showing: real brands (unofficial)") : L("显示：原创名称", "Showing: original names")}</button>
        <button className="gbtn small" onClick={() => setSettings({ numStyle: st === "short" ? "full" : st === "full" ? "sci" : "short" })}>{st === "short" ? L("数字：简写", "Numbers: short") : st === "full" ? L("数字：完整", "Numbers: full") : L("数字：科学计数", "Numbers: sci")}</button>
      </div>
      <p className="dim small">{L("商业资产不占角色装备槽，可以无限持有、无限叠加；每一座都按“数量 × 单座属性”完整计入全队。概率类属性（闪避、反击、攻速、吸血、冷却、减伤）只在换算成战斗概率时使用有上限的非线性公式，原始数值不封顶。",
        "Assets use no equipment slots and stack without limit; every copy counts in full (count × per-unit value) for the whole squad. Only chance-type values are converted with a bounded curve at combat time; the raw totals never stop growing.")}</p>
      <div className="asset-sky" aria-label={L("城市规模展示", "City scale view")}>{skyline.length ? skyline.map(({ a, h }) => <i key={a.id} style={{ height: `${h}%` }} title={`${assetName(s, a, lang)} ×${F(countOf(s, a.id))}`}><b>{a.icon}</b></i>) : <span className="dim">{L("还没有商业资产。用国库购买，或从段位奖励、每日挑战、成就获得。", "No assets yet — buy with treasury, or earn them from ranks, daily challenges and achievements.")}</span>}</div>
      <div className="asset-totals">
        <span>{L("资产总数", "Total assets")} <b>{F(total)}</b></span>
        <span>💰 +{fmtNum(rates.treasury)}/s</span><span>📈 +{fmtNum(rates.gdp)}/s</span><span>🔩 +{fmtNum(rates.mats * 60)}/min</span><span>🥇 +{fmtNum(rates.gold * 3600)}/h</span>
        <span>❤️ +{F(raw.hp)}</span><span>🛡 +{F(raw.def)}</span><span>⚔️ Q +{F(raw.atkQ)}</span>
        <span>💨 {L("闪避", "Dodge")} {F(raw.dodge)} → +{(cb.mods.dodge * 100).toFixed(1)}%</span><span>↩ {L("反击", "Counter")} {F(raw.counter)} → +{(cb.mods.counter * 100).toFixed(1)}%</span>
        <span>⚡ {L("攻速", "Speed")} {F(raw.spd)} → +{(cb.mods.spdPct * 100).toFixed(1)}%</span><span>💥 {L("暴伤", "Crit dmg")} {F(raw.critDmg)} → +{(cb.mods.critDmg * 100).toFixed(1)}%</span>
      </div>
      <div className="row">{(["all", "conv", "market", "plaza", "food", "home", "special"] as const).map(k => <button key={k} className={`gbtn small ${cat === k ? "on" : ""}`} onClick={() => setCat(k)}>{k === "all" ? L("全部", "All") : L(CAT_NAME[k][0], CAT_NAME[k][1])}</button>)}
        <span className="spacer" />{(["count", "income", "rarity", "stat"] as const).map(k => <button key={k} className={`gbtn small ${sort === k ? "on" : ""}`} onClick={() => setSort(k)}>{{ count: L("按数量", "Count"), income: L("按收益", "Yield"), rarity: L("按稀有度", "Rarity"), stat: L("按属性", "Stat") }[k]}</button>)}</div>
      <table className="asset-table"><thead><tr><th></th><th>{L("设施", "Asset")}</th><th>{L("数量", "Owned")}</th><th>{L("单座属性", "Per unit")}</th><th>{L("总属性", "Total")}</th><th>{L("集团等级", "Group")}</th><th>{L("下一里程碑", "Next")}</th><th>{L("购买（国库）", "Buy (treasury)")}</th></tr></thead>
        <tbody>{rows.map(({ a, n }) => {
          const lvl = groupLevel(n), next = MILESTONES[lvl + 1]; const max = maxAffordable(s.res.treasury, a.id);
          return <tr key={a.id} data-asset={a.id}>
            <td className="ai">{a.icon}</td>
            <td><b>{assetName(s, a, lang)}</b> <i className={`rar r-${a.rarity}`}>{a.rarity}</i><br /><small className="dim">{L(CAT_NAME[a.cat][0], CAT_NAME[a.cat][1])} · {L("单价", "Price")} {fmtNum(a.price)}</small></td>
            <td className="num" data-count={n.toString()}>{F(n)}</td>
            <td className="small">{Object.entries(a.per).map(([k, v]) => <div key={k}>{L(STAT_NAME[k as AssetStat][0], STAT_NAME[k as AssetStat][1])} +{v}</div>)}</td>
            <td className="small">{Object.entries(a.per).map(([k, v]) => <div key={k}>+{F(n * BigInt(v as number))}</div>)}</td>
            <td className="small">{lvl >= 0 ? L(MILESTONES[lvl].name[0], MILESTONES[lvl].name[1]) : "—"}</td>
            <td className="small">{next ? <><div className="bar"><i style={{ width: `${Math.min(100, Number((n * 1000n) / next.n) / 10)}%` }} /></div>{F(next.n)} · {L(next.name[0], next.name[1])}</> : L("已达最高称号（数量仍可继续增加）", "Top title (keep stacking)")}</td>
            <td><div className="buy">{[1n, 10n, 100n].map(k => <button key={k.toString()} className="gbtn small" disabled={max < k} onClick={() => buy(a.id, k)}>×{k.toString()}</button>)}
              <button className="gbtn small" disabled={max < 1n} onClick={() => buy(a.id, max)}>MAX{max > 0n ? ` ${F(max)}` : ""}</button></div></td>
          </tr>;
        })}</tbody></table>
      <h4>{L("集团里程碑解锁", "Group unlocks")}</h4>
      <ul className="asset-unlocks">{UNLOCKS.map(u => { const on = countOf(s, u.asset) >= u.n; return <li key={u.key} className={on ? "on" : ""}>{ASSET[u.asset].icon} <b>{L(u.name[0], u.name[1])}</b> — {L(u.desc[0], u.desc[1])} <small className="dim">({assetName(s, ASSET[u.asset], lang)} ≥ {F(u.n)}{on ? L(" · 已生效", " · active") : ""})</small></li>; })}</ul>
      <p className="dim small">{L("真实品牌名称只是非官方的游戏题材参考，与相关公司无关；默认显示原创替代名称。", "Real brand names are an unofficial reference only, not affiliated with the companies; original names are shown by default.")}</p>
    </div>
  );
}
void getSettings; void E;
