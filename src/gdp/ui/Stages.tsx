// WORLD STAGES UI: chapter map, scene codex, training battles in unlocked scenes,
// a UI-free viewing mode, graphics/music settings and the chapter-unlock show.
import React, { useEffect, useRef, useState } from "react";
import * as E from "../engine";
import * as Q from "../squad";
import { CHAPTERS, SCENE, SCENES, MECHS, WEATHER, chapterOf, weatherFor, BOSS_SCENE, type Weather } from "../stages";
export { BOSS_SCENE };
import { W, type War } from "../war";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { playMusic, stopMusic } from "../music";
import { SceneView, SceneThumb, type Quality } from "./Scene";
import { WarScene } from "./War";
import { useGame, hname, fmtMoney } from "./GdpApp";

const T = (x: [string, string], lang: string) => x[lang === "zh" ? 0 : 1];
export const sceneUnlocked = (s: E.Save, id: string) => !!s.scenes[id] || SCENE[id].chapter < chapterOf(s.maxStage).n || (SCENE[id].chapter === chapterOf(s.maxStage).n && CHAPTERS[SCENE[id].chapter - 1].scenes.indexOf(id) <= (s.maxStage - CHAPTERS[SCENE[id].chapter - 1].stages[0]));
export function sceneInfo(s: E.Save, world: E.WorldData, lang: "zh" | "en") {
  const rank = E.leaderboard(s, world).findIndex(r => r.player) + 1;
  return { gdp: fmtMoney(s.res.gdp, lang), rank, name: hname(s.country, lang) };
}

export function StagesPanel() {
  const { s, bump, world, setPaused } = useGame();
  const { L, lang } = useLang();
  const [ch, setCh] = useState(chapterOf(s.maxStage).n);
  const [sel, setSel] = useState<string>(CHAPTERS[ch - 1].scenes[0]);
  const [mode, setMode] = useState<"none" | "train" | "view">("none");
  const [weather, setWeather] = useState<Weather | null>(null);
  const chapter = CHAPTERS[ch - 1]; const scene = SCENE[sel];
  const rec = s.scenes[sel]; const unlocked = sceneUnlocked(s, sel);
  const w = weather || scene.weather[0];
  if (mode === "view") return <div className="view-shell"><SceneView sceneId={sel} weather={w} quality={s.gfx.quality} viewMode info={sceneInfo(s, world, lang)} /><button className="gbtn exit" onClick={() => { setMode("none"); setPaused(false); }}>✕ {L("退出欣赏", "Exit")}</button>
    <div className="view-weather">{scene.weather.map(x => <button key={x} className="gbtn small" onClick={() => setWeather(x)}>{WEATHER[x].icon}</button>)}</div></div>;
  if (mode === "train") return <Training sceneId={sel} weather={w} onExit={() => { setMode("none"); bump(); }} />;
  return (
    <div className="panel stages">
      <h3>{L("世界章节", "World chapters")} <small className="dim">{L("当前进度：第", "Progress: chapter ")}{chapterOf(s.maxStage).n}{L("章 · 第 ", " · stage ")}{s.maxStage}{L(" 关", "")}</small></h3>
      <div className="chapters">{CHAPTERS.map(c => { const lock = s.maxStage < c.stages[0]; return (
        <button key={c.n} className={`chapter ${ch === c.n ? "on" : ""} ${lock ? "locked" : ""}`} onClick={() => { setCh(c.n); setSel(c.scenes[0]); setWeather(null); }}>
          <SceneThumb sceneId={c.scenes[0]} locked={lock} /><b>{L("第", "Ch. ")}{c.n}{L("章 ", " ")}{T(c.name, lang)}</b><small className="dim">{L("关卡 ", "Stages ")}{c.stages[0]}–{c.stages[1]} · Boss {T(E.BOSS[c.midBoss].name, lang)} / {T(E.BOSS[c.finalBoss].name, lang)}</small></button>); })}</div>
      <h4>{T(chapter.name, lang)} <small className="dim">{T(chapter.blurb, lang)}</small></h4>
      <div className="codex-grid">{chapter.scenes.map(id => { const u = sceneUnlocked(s, id); return (
        <button key={id} className={`codex-card ${sel === id ? "on" : ""}`} onClick={() => { setSel(id); setWeather(null); }}><SceneThumb sceneId={id} locked={!u} /><b>{u ? T(SCENE[id].name, lang) : "???"}</b>{s.scenes[id] && <small className="dim"> ✓{s.scenes[id].wins}</small>}</button>); })}</div>
      <div className="codex-detail">
        {unlocked ? <>
          <SceneView sceneId={sel} weather={w} quality={s.gfx.quality} info={sceneInfo(s, world, lang)} />
          <h2>{T(scene.name, lang)} <small className="dim">{L("第", "Chapter ")}{scene.chapter}{L("章", "")} · {L({ nature: "自然", town: "城镇", city: "城市", civic: "公共建筑（虚构卡通）", history: "历史文明（艺术化复原）", special: "特殊" }[scene.cat], scene.cat)}</small></h2>
          {scene.era && <p className="tag">{L("参考年代：", "Reference period: ")}{T(scene.era, lang)} {L("— 艺术化复原，不代表经过完全证实的真实建筑布局。", "— artistic reconstruction, not a verified layout.")}</p>}
          <p>{T(scene.geo, lang)}</p>
          <p><b>{L("环境机制", "Mechanic")} · {T(MECHS[scene.mech].name, lang)}</b> {T(MECHS[scene.mech].desc, lang)}</p>
          <p><b>{L("天气", "Weather")}</b> {scene.weather.map(x => <button key={x} className={`gbtn small ${w === x ? "on" : ""}`} title={T(WEATHER[x].desc, lang)} onClick={() => setWeather(x)}>{WEATHER[x].icon} {T(WEATHER[x].name, lang)}</button>)}</p>
          {scene.civLinks && <p><b>{L("文明联动", "Civilisation link")}</b> {scene.civLinks.map(c => hname(c, lang)).join(" · ")}</p>}
          <p><b>{L("彩蛋", "Easter eggs")}</b> {scene.eggs.length ? scene.eggs.map(e => s.eggs.includes(e.id) ? <span key={e.id} className="tag">✓ {T(e.name, lang)}：{T(e.desc, lang)}</span> : <span key={e.id} className="tag dim">？？？</span>) : L("无", "none")}</p>
          <p><b>{L("最高成绩", "Best")}</b> {rec ? `${L("胜场", "wins")} ${rec.wins} · ${L("最高关卡", "best stage")} ${rec.best} · ${L("训练最快", "fastest training")} ${rec.train ? rec.train.toFixed(1) + "s" : "—"}` : L("尚未在此作战", "not fought here yet")}</p>
          <p className="dim small">{L("所有场景均为原创卡通矢量画面，不使用照片或受版权保护的建筑素材。", "All scenes are original cartoon vector art — no photos or copyrighted building assets.")}</p>
          <div className="row"><button className="gbtn primary" onClick={() => setMode("train")}>⚔️ {L("训练战斗", "Training battle")}</button><button className="gbtn" onClick={() => { setPaused(true); setMode("view"); }}>🖼 {L("欣赏模式", "View mode")}</button></div>
        </> : <p className="dim">{L("推进到这个场景所在的关卡后解锁。", "Reach this scene's stages to unlock it.")}</p>}
      </div>
      <GfxSettings />
    </div>
  );
}

export function GfxSettings() {
  const { s, bump } = useGame(); const { L } = useLang();
  return <div className="gfx"><h4>{L("画面与音乐", "Graphics & music")}</h4><div className="row">
    <label>{L("画质", "Quality")} <select value={s.gfx.quality} onChange={e => { s.gfx.quality = e.target.value as Quality; bump(); }}><option value="high">{L("高", "High")}</option><option value="med">{L("中", "Medium")}</option><option value="low">{L("低（无粒子/视差/背景物体）", "Low (no particles/parallax/props)")}</option></select></label>
    <label className="toggle"><input type="checkbox" checked={s.gfx.shake} onChange={e => { s.gfx.shake = e.target.checked; bump(); }} /> {L("屏幕震动", "Screen shake")}</label>
    <label className="toggle"><input type="checkbox" checked={s.gfx.destruction} onChange={e => { s.gfx.destruction = e.target.checked; bump(); }} /> {L("场景物体反应", "Prop reactions")}</label>
    <label className="toggle"><input type="checkbox" checked={s.gfx.music} onChange={e => { s.gfx.music = e.target.checked; if (!e.target.checked) stopMusic(); bump(); }} /> {L("背景音乐（原创程序生成）", "Music (original, procedural)")}</label>
  </div></div>;
}

/** A training battle in any unlocked scene: same waves as your current stage, no rewards, best time recorded. */
function Training({ sceneId, weather, onExit }: { sceneId: string; weather: Weather; onExit: () => void }) {
  const { s, world, setPaused, save } = useGame(); const { L, lang } = useLang();
  const wr = useRef<War | null>(null); const [, setF] = useState(0); const [done, setDone] = useState<string | null>(null);
  if (!wr.current) { const rng = E.rngOf(s); const { war, heroes } = Q.makeWar(s, rng, { scene: sceneId, weather, interactive: true }); war.placeEnemies(Q.waveSpecs(s, rng, heroes.length).specs); wr.current = war; }
  const war = wr.current;
  useEffect(() => { setPaused(true); if (s.gfx.music) playMusic(SCENE[sceneId].music);
    const t = setInterval(() => { if (!war.result && war.t < 90) { war.tick(W.dt); if (war.result === "win") { const r = (s.scenes[sceneId] ||= { wins: 0, best: 0 }); r.train = Math.min(r.train || 1e9, war.t); save(); setDone(L(`训练完成：${war.t.toFixed(1)} 秒`, `Training cleared in ${war.t.toFixed(1)} s`)); } else if (war.result === "lose" || war.t >= 90) setDone(L("训练失败（不影响进度）", "Training lost (no penalty)")); } setF(x => x + 1); }, W.dt * 1000);
    return () => { clearInterval(t); setPaused(false); };
  }, []);
  return <div className="training"><SceneView sceneId={sceneId} weather={weather} war={war} quality={s.gfx.quality} shake={s.gfx.shake} destruction={s.gfx.destruction} info={sceneInfo(s, world, lang)}><WarScene war={war} /></SceneView>
    <div className="row"><b>{L("训练模式：没有奖励，不影响进度", "Training: no rewards, no progress change")}</b>{done && <span className="tag">{done}</span>}<button className="gbtn" onClick={onExit}>{L("返回", "Back")}</button></div></div>;
}

/** Full-screen show when a new chapter opens, previewing its first scene. */
export function ChapterUnlock({ n, onClose }: { n: number; onClose: () => void }) {
  const { lang, L } = useLang(); const c = CHAPTERS[n - 1];
  useEffect(() => { sfx.victory(); const t = setTimeout(onClose, 6000); return () => clearTimeout(t); }, []);
  return <div className="chapter-unlock" onClick={onClose}><small>{L("新章节解锁", "New chapter unlocked")}</small><h2>{L("第", "Chapter ")}{n}{L("章 · ", ": ")}{T(c.name, lang)}</h2><p>{T(c.blurb, lang)}</p>
    <div className="preview"><SceneView sceneId={c.scenes[0]} weather={SCENE[c.scenes[0]].weather[0]} quality="high" viewMode /></div><p className="dim">{L("点击继续", "Tap to continue")}</p></div>;
}

export { SCENES };
