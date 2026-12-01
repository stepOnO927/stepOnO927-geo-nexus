// UPDATE II UI: squad battle scene (DOM characters + one batched canvas for all
// projectiles), formation editor, skill trees, civilisation museum, squad boss fight.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CFG } from "../config";
import * as E from "../engine";
import * as Q from "../squad";
import { War, W, LANES, laneCenter, type Unit, type Pose as WPose, type WEv } from "../war";
import { CITY_CHARS, CIVS, BONDS, FORMATIONS, UNITS, CITY_NAME, BOSS_PHASES, type CivDef } from "../content2";
import { BOSSES } from "../content";
import { flagUrl, BY_ID, asset } from "../../core/data";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { CountryChar, Monster, BossBody, type Pose } from "./Char";
import { useGame, fmtNum, hname } from "./GdpApp";
import * as M from "../meta";
import { SLOT_STAGES, HIDDEN } from "../metadata";
import { LIMITED } from "../content6";
import { SPECIALS } from "../content7";
import { SceneView } from "./Scene";
import { BOSS_SCENE } from "./Stages";
import { SCENE } from "../stages";
import { playMusic } from "../music";

const T = (x: [string, string], lang: string) => x[lang === "zh" ? 0 : 1];
type CityW = { body: string; face: [number, number, number]; outline: string; pop: number; gdppc: number; gdppcYear: number; popSrc: string; gdppcSrc: string };
const cityW = (world: E.WorldData, id: string): CityW | undefined => (world as any).cityChars?.[id];

// ---------------- landmark models for cities without a usable outline ----------------
const NYC_BODY = "M5 95V60h8V40h10v-15h6v15h8V55h10V20l6-12 6 12v35h10V35h12v60h8V48h10v47z";
const LAS_BODY = "M18 92V40q0-22 32-26q32 4 32 26v52h-12V58H30v34z";
// original landmark-model bodies for cities without a usable administrative outline
const LANDMARK_BODY: Record<string, { body: string; face: [number, number, number] }> = {
  C_LAS: { body: LAS_BODY, face: [50, 40, 13] },
  C_SZX: { body: "M34 95V30l8-18h16l8 18v65z", face: [50, 55, 13] },                                    // tech tower
  C_DTW: { body: "M5 95V50l18 10V50l18 10V50l18 10V30h10v-14h8v14h16v65z", face: [55, 72, 13] },       // car plant with chimney
  C_BOM: { body: "M10 95V35q0-25 40-25t40 25v60H66V55q0-14-16-14T34 55v40z", face: [50, 28, 12] },     // gateway arch
  C_RTM: { body: "M20 95V20h10v10h55v10H40v55z", face: [32, 60, 9] },                                  // port crane
  C_ATH: { body: "M8 95V45h84v50zM4 45l46-30l46 30z", face: [50, 68, 14] },                             // temple
  C_ROM: { body: "M6 95V40q44-24 88 0v55z", face: [50, 64, 15] },                                       // amphitheatre
  C_BAL: { body: "M6 95V60h20V40l14-12l14 12v20h40v35z", face: [55, 76, 12] },                          // harbour & lighthouse
  C_SAO: { body: "M4 95V45h14V25h16v20h12V15h16v30h12V35h22v60z", face: [50, 66, 14] },                 // skyline
};
const HIDDEN_BODY: Record<string, { body: string; face: [number, number, number] }> = {
  X_WANDA: { body: "M4 95V40h92v55zM10 40V28h80v12z", face: [50, 64, 15] }, X_PENGUIN: { body: "M50 6q30 0 34 40q4 40-34 48q-38-8-34-48q4-40 34-40z", face: [50, 36, 14] },
  X_ISS: { body: "M2 40h30v20H2zM68 40h30v20H68zM32 44h36v12H32zM44 30h12v40H44z", face: [50, 50, 7] },
  X_PENGK: { body: "M50 4q26 0 30 34q6 44-30 56q-36-12-30-56q4-34 30-34zM20 52l-14 14l16-4zM80 52l14 14l-16-4z", face: [50, 34, 13] },
  X_POLAR: { body: "M24 10a10 10 0 1 1 14 6q12-4 24 0a10 10 0 1 1 14-6q14 16 10 40q-2 34-36 44q-34-10-36-44q-4-24 10-40z", face: [50, 44, 16] },
  X_UN: { body: "M50 4a44 44 0 1 1 0 88a44 44 0 1 1 0-88zM50 96l-8-6h16z", face: [50, 46, 18] },
  X_EARTH: { body: "M50 4a46 46 0 1 1 0 92a46 46 0 1 1 0-92z", face: [50, 48, 20] }, X_LOST: { body: "M6 95V55l12-10V30l10-8l10 8v15h24V25l12-12l12 12v70z", face: [55, 66, 13] },
};
export function bodyOf(world: E.WorldData, id: string): { body: string; face: [number, number, number] } {
  if (HIDDEN_BODY[id]) return HIDDEN_BODY[id];
  if (Q.isCity(id)) { const c = cityW(world, id); if (c?.body) return { body: c.body, face: c.face }; return LANDMARK_BODY[id] || { body: NYC_BODY, face: [52, 62, 14] }; }
  return { body: world.bodies[id], face: world.faces[id] };
}
const WEAPON_ICON: Record<string, string> = { calculator: "🧮", stamp: "🔖", cheese: "🧀", pizza: "🍕", watch: "⌚", briefcase: "💼", cone: "🔺", hsrsword: "🚄", boomerang: "💳", baguette: "🥖", dish: "📡", globe: "🌐", gavel: "🔨", miniscraper: "🏢", error404: "⚠️", ruler: "📏", compass: "🧭", umbrella: "☂️", piggy: "🐷", oneSweep: "🗡️" };
export function Hero({ id, pose = "idle", size = 96, flip }: { id: string; pose?: Pose; size?: number; flip?: boolean }) {
  const { s, world } = useGame();
  const { body, face } = bodyOf(world, id);
  const c = Q.isCity(id) ? E.CITY[id] : null; const hid = HIDDEN.find(h => h.id === id) || LIMITED.find(l => l.id === id) || SPECIALS.find(x => x.id === id);
  const w = s.gear.find(g => g.uid === s.equip[id]?.weapon)?.id;
  if (hid) return <CountryChar id={id} body={body} face={face} anim={E.HERO[id].anim} pose={pose} size={size} flip={flip} emblem={{ color: hid.color, glyph: hid.glyph }} weapon={w ? WEAPON_ICON[w] : undefined} />;
  return <CountryChar id={id} body={body} face={face} anim={E.HERO[id].anim} pose={pose} size={size} flip={flip}
    flag={c?.emblem === "flag" ? c.flag : undefined} emblem={c && c.emblem === "original" ? { color: c.color, glyph: c.glyph } : undefined} weapon={w ? WEAPON_ICON[w] : undefined} />;
}

// ---------------- summon sprites (each has a face and moves) ----------------
function SummonSprite({ kind, pose, size = 56 }: { kind: string; pose: WPose; size?: number }) {
  const st = { stroke: "#1b1b2f", strokeWidth: 3 } as const;
  const eyes = (x: number, y: number) => <g><circle cx={x - 6} cy={y} r="3.2" fill="#fff" stroke="#111" strokeWidth="1" /><circle cx={x + 6} cy={y} r="3.2" fill="#fff" stroke="#111" strokeWidth="1" /><circle cx={x - 5} cy={y} r="1.4" fill="#111" /><circle cx={x + 7} cy={y} r="1.4" fill="#111" /><path d={`M${x - 5} ${y + 7}q5 4 10 0`} stroke="#111" strokeWidth="1.6" fill="none" /></g>;
  const body: Record<string, React.ReactNode> = {
    robot: <g><rect x="28" y="30" width="44" height="38" rx="6" fill="#b8c6d6" {...st} /><path d="M72 46l16-12l6 6" fill="none" {...st} /><rect x="38" y="14" width="24" height="16" rx="4" fill="#dfe8f2" {...st} />{eyes(50, 22)}</g>,
    tbm: <g><rect x="18" y="38" width="56" height="30" rx="8" fill="#f2b632" {...st} /><circle cx="80" cy="53" r="16" fill="#888" {...st} className="spinme" /><circle cx="30" cy="72" r="6" fill="#333" /><circle cx="60" cy="72" r="6" fill="#333" />{eyes(44, 50)}</g>,
    tower: <g><path d="M38 90V30h24v60z" fill="#c4362f" {...st} /><rect x="32" y="18" width="36" height="14" fill="#ffd23f" {...st} />{eyes(50, 50)}</g>,
    drone: <g><rect x="30" y="44" width="40" height="22" fill="#4aa3df" {...st} /><path d="M20 38h20M60 38h20" stroke="#1b1b2f" strokeWidth="4" /><path d="M40 44v-6M60 44v-6" stroke="#1b1b2f" strokeWidth="3" />{eyes(50, 54)}</g>,
    legion: <g><rect x="34" y="34" width="32" height="40" rx="6" fill="#b22222" {...st} /><path d="M34 26q16-18 32 0" fill="#d9a400" {...st} /><rect x="18" y="38" width="16" height="34" rx="4" fill="#d9a400" {...st} />{eyes(50, 46)}</g>,
    elephant: <g><ellipse cx="50" cy="52" rx="34" ry="24" fill="#9aa3ad" {...st} /><path d="M80 48q14 10 6 30" fill="none" {...st} strokeWidth="6" /><path d="M24 70v16M40 72v14M60 72v14M74 70v16" {...st} strokeWidth="6" /><circle cx="70" cy="42" r="10" fill="#c3cad1" {...st} />{eyes(70, 48)}</g>,
    cavalry: <g><ellipse cx="48" cy="58" rx="28" ry="14" fill="#8b5a2b" {...st} /><path d="M74 54l12-14l4 8" fill="#8b5a2b" {...st} /><path d="M28 70v14M64 70v14" {...st} strokeWidth="5" /><rect x="40" y="26" width="18" height="24" rx="5" fill="#c0392b" {...st} />{eyes(49, 34)}</g>,
    ship: <g><path d="M10 60h80l-12 22H22z" fill="#8e5a2a" {...st} /><path d="M50 60V14" {...st} /><path d="M52 18h26l-26 30z" fill="#e8d9a8" {...st} />{eyes(40, 70)}</g>,
    caravan: <g><ellipse cx="44" cy="56" rx="26" ry="14" fill="#d9a066" {...st} /><path d="M38 42q6-12 12 0" fill="#d9a066" {...st} /><rect x="56" y="34" width="22" height="18" fill="#5c8a3a" {...st} />{eyes(44, 56)}</g>,
    building: <g><rect x="30" y="10" width="40" height="78" fill="#9fb6d1" {...st} />{[0, 1, 2, 3].map(i => <rect key={i} x="37" y={18 + i * 14} width="26" height="6" fill="#cfe9ff" />)}{eyes(50, 74)}</g>,
    crab: <g><ellipse cx="50" cy="58" rx="28" ry="18" fill="#3b6cff" {...st} /><path d="M22 50l-10-14l12 4M78 50l10-14l-12 4" fill="#3b6cff" {...st} />{eyes(50, 54)}</g>,
    kangaroo: <g><ellipse cx="46" cy="58" rx="20" ry="16" fill="#c8864a" {...st} /><path d="M58 46q12-18 6-30l-8 12" fill="#c8864a" {...st} /><path d="M28 70q-18 8-22 22" stroke="#1b1b2f" strokeWidth="6" fill="none" /><path d="M40 72l-6 18h14M54 72l4 18h12" stroke="#1b1b2f" strokeWidth="5" fill="none" /><circle cx="70" cy="60" r="7" fill="#e33" {...st} />{eyes(60, 34)}</g>,
    penguin: <g><ellipse cx="50" cy="58" rx="22" ry="30" fill="#222" /><ellipse cx="50" cy="62" rx="14" ry="22" fill="#fff" /><path d="M44 36l6 6l6-6z" fill="#f90" />{eyes(50, 30)}</g>,
    train: <g><rect x="8" y="30" width="84" height="40" rx="14" fill="#f5f5f5" {...st} /><rect x="16" y="38" width="60" height="12" fill="#2a74c9" /><circle cx="26" cy="74" r="6" fill="#333" /><circle cx="74" cy="74" r="6" fill="#333" />{eyes(82, 50)}</g>,
  };
  return <svg className={`wsummon pose-${pose}`} viewBox="0 0 100 100" width={size} height={size}><g className="rig">{body[kind] || body.robot}</g></svg>;
}

// ---------------- projectile canvas (one draw call loop for every bullet) ----------------
const imgCache: Record<string, HTMLImageElement> = {};
function flagImg(code: string): HTMLImageElement | null {
  if (!code || code.startsWith("city:") || code.startsWith("civ:")) return null;
  const iso2 = BY_ID[code]?.flag || code.toLowerCase();
  if (!imgCache[iso2]) { const im = new Image(); im.src = flagUrl(iso2); imgCache[iso2] = im; }
  const im = imgCache[iso2]; return im.complete && im.naturalWidth ? im : null;
}
function drawProjectiles(ctx: CanvasRenderingContext2D, war: War, k: number) {
  ctx.clearRect(0, 0, W.width * k, W.height * k);
  ctx.save(); ctx.scale(k, k);
  for (const z of war.zones) { ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.fillStyle = z.kind === "heal" ? "rgba(80,220,160,.16)" : z.kind === "burn" ? "rgba(255,90,40,.16)" : "rgba(255,60,160,.14)"; ctx.fill(); ctx.strokeStyle = z.kind === "heal" ? "rgba(80,220,160,.6)" : "rgba(255,90,40,.6)"; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]); }
  const t = war.t;
  for (const p of war.projs) {
    if (t < p.delayUntil) continue;
    const ang = Math.atan2((war.byId(p.to)?.y ?? p.y) - p.y, (war.byId(p.to)?.x ?? p.x + 1) - p.x);
    ctx.save(); ctx.translate(p.x, p.y);
    const big = p.kind === "giant" ? 2.2 : p.merged > 1 ? 1 + Math.min(1, p.merged * 0.15) : 1;
    switch (p.kind) {
      case "slash": ctx.rotate(ang); ctx.strokeStyle = "#e8f6ff"; ctx.lineWidth = 5; ctx.shadowColor = "#6cf"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(10, 0); ctx.stroke(); break;
      case "digits": ctx.fillStyle = "#7dffb0"; ctx.font = "bold 16px monospace"; ctx.fillText(String((p.id * 7) % 10), -5, 5); break;
      case "stamp": ctx.fillStyle = "#e0303a"; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 8px sans-serif"; ctx.fillText("GDP", -8, 3); break;
      case "beam": { const o = war.byId(p.from), d = war.byId(p.to); ctx.restore(); if (o && d) { ctx.strokeStyle = "rgba(120,200,255,.85)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(o.x + 20, o.y - 18); ctx.lineTo(d.x, d.y - 14); ctx.stroke(); } continue; }
      case "roll": ctx.rotate(t * 8); ctx.fillStyle = "#3a8dff"; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fill(); ctx.strokeStyle = "#7dff9a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 12, 5, 0, 0, 7); ctx.stroke(); break;
      case "frisbee": ctx.rotate(t * 14); ctx.fillStyle = "#ffcf5c"; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill(); ctx.fillStyle = "#d33"; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(Math.cos(i * 1.6) * 5, Math.sin(i * 1.6) * 5, 2.2, 0, 7); ctx.fill(); } break;
      case "boomerang": ctx.rotate(t * 16); ctx.fillStyle = "#6bb6ff"; ctx.fillRect(-11, -7, 22, 14); ctx.fillStyle = "#1b1b2f"; ctx.fillRect(-11, -3, 22, 3); break;
      case "coin": ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = "#8a6200"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); ctx.stroke(); break;
      case "arrow": ctx.rotate(ang); ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(6, 0); ctx.stroke(); ctx.fillStyle = "#ccc"; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(4, -4); ctx.lineTo(4, 4); ctx.fill(); break;
      case "cannon": ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); break;
      case "shock": ctx.strokeStyle = "rgba(255,240,120,.9)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 10 + (t * 40) % 10, 0, 7); ctx.stroke(); ctx.fillStyle = "#8a5a2a"; ctx.fillRect(-6, -4, 12, 8); break;
      default: {
        ctx.rotate(ang * 0.25 + Math.sin(t * 12 + p.id) * 0.15);
        const w = 22 * big, h = 15 * big; const im = flagImg(p.flag);
        if (p.kind === "delayed") { ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.stroke(); }
        if (im) ctx.drawImage(im, -w / 2, -h / 2, w, h);
        else { const civ = p.flag.startsWith("civ:") ? E.CIV[p.flag.slice(4)] : null; const city = p.flag.startsWith("city:") ? (E.CITY[p.flag.slice(5)] || LIMITED.find(l => l.id === p.flag.slice(5)) || SPECIALS.find(x => x.id === p.flag.slice(5))) : null;
          ctx.fillStyle = civ?.color || city?.color || "#ddd"; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.fillStyle = "#fff"; ctx.font = `bold ${10 * big}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(civ?.emblem || city?.glyph || "★", 0, 4 * big); }
        ctx.strokeStyle = "#1b1b2f"; ctx.lineWidth = 1.5; ctx.strokeRect(-w / 2, -h / 2, w, h);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

// ---------------- the scene ----------------
interface PopT { id: number; x: number; y: number; text: string; cls: string; at: number }
export function useWarPops(war: War | null, lang: "zh" | "en") {
  const st = useRef<{ w: War | null; idx: number; pops: PopT[]; seq: number; civShow: { id: string; at: number } | null; phase: { name: string; at: number } | null; last: WEv[] }>({ w: null, idx: 0, pops: [], seq: 0, civShow: null, phase: null, last: [] });
  const r = st.current; const now = performance.now();
  if (war && r.w !== war) { r.w = war; r.idx = war.evBase; r.pops = r.pops.filter(p => now - p.at < 900); }
  if (war) {
    for (; r.idx < war.evBase + war.ev.length; r.idx++) {
      const e = war.ev[r.idx - war.evBase]; if (!e) continue;
      const add = (x: number, y: number, text: string, cls: string) => { if (r.pops.length > 40) r.pops.shift(); r.pops.push({ id: r.seq++, x, y, text, cls, at: now }); };
      if (e.k === "hit") { const d = war.byId(e.dst); add(e.x, e.y - 60, `${e.crit ? "💥" : ""}${fmtNum(e.dmg)}${e.counter ? "↩" : ""}`, d?.side === "P" ? "dmg-me" : e.crit ? "dmg-crit" : e.counter ? "dmg-counter" : e.skill ? "dmg-skill" : "dmg"); }
      else if (e.k === "miss") add(e.x, e.y - 60, e.canal ? (lang === "zh" ? "改道" : "DIVERTED") : "MISS", "miss");
      else if (e.k === "heal" && e.amt > 1) { const d = war.byId(e.dst); if (d) add(d.x, d.y - 70, `+${fmtNum(e.amt)}`, "heal"); }
      else if (e.k === "stun") { const d = war.byId(e.dst); if (d) add(d.x, d.y - 80, "★STUN", "stun"); }
      else if (e.k === "block") { const d = war.byId(e.dst); if (d) add(d.x, d.y - 80, e.perfect ? (lang === "zh" ? "完美格挡！" : "PERFECT!") : (lang === "zh" ? "格挡" : "BLOCK"), "block"); }
      else if (e.k === "burrow") { const d = war.byId(e.dst); if (d) add(d.x, d.y - 80, lang === "zh" ? "钻地！" : "BURROW!", "stun"); }
      else if (e.k === "summon") { const d = war.byId(e.src); if (d) add(d.x, d.y - 90, `${T(UNITS[e.unit].name, lang)} ×${e.n}`, "summon"); }
      else if (e.k === "skill" && e.which === "civ") r.civShow = { id: e.name, at: now };
      else if (e.k === "skill" && e.which === "bond") { const b = BONDS.find(x => x.id === e.name); const d = war.byId(e.src); if (b && d) add(d.x, d.y - 100, T(b.name, lang), "bond"); }
      else if (e.k === "phase" && e.phase > 0) r.phase = { name: T(e.name, lang), at: now };
      else if (e.k === "interrupt") { const d = war.byId(e.dst); if (d) add(d.x, d.y - 90, lang === "zh" ? "打断！" : "INTERRUPT!", "stun"); }
    }
  }
  r.pops = r.pops.filter(p => now - p.at < 900);
  return r;
}

function mapPose(p: WPose): Pose { return p === "dead" ? "dead" : (p as Pose); }
export function WarScene({ war, onPick, ctl, children }: { war: War; onPick?: (u: Unit) => void; ctl?: number; children?: React.ReactNode }) {
  const { lang } = useLang();
  const cv = useRef<HTMLCanvasElement>(null); const box = useRef<HTMLDivElement>(null);
  const warRef = useRef(war); warRef.current = war;
  useEffect(() => {
    let raf = 0;
    const loop = () => { const c = cv.current, b = box.current; if (c && b) { const k = Math.min(2, (b.clientWidth / W.width) * (devicePixelRatio || 1)); const w = Math.round(W.width * k), h = Math.round(W.height * k); if (c.width !== w) { c.width = w; c.height = h; } const ctx = c.getContext("2d", { willReadFrequently: true }); if (ctx) drawProjectiles(ctx, warRef.current, k); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);
  const pops = useWarPops(war, lang);
  const now = performance.now();
  const tl = war.tele;
  const units = war.units.filter(u => u.id !== "civ-proxy" && (!u.dead || war.t - u.deadAt < 1.2 || u.kind === "hero" || u.kind === "city" || u.kind === "boss"));
  return (
    <div className="war-scene" ref={box} style={{ aspectRatio: `${W.width} / ${W.height}` }}>
      {tl?.lanes && tl.lanes.map(l => <div key={l} className="lane-warn" style={{ top: `${((laneCenter(l) - (W.height - 60) / LANES / 2) / W.height) * 100}%`, height: `${((W.height - 60) / LANES / W.height) * 100}%`, opacity: 0.35 + 0.5 * Math.min(1, (war.t - tl.start) / (tl.impact - tl.start)) }} />)}
      {units.sort((a, b) => a.y - b.y).map(u => <UnitView key={u.uid} u={u} war={war} ctl={ctl === u.uid} onPick={onPick} />)}
      <canvas ref={cv} className="war-canvas" width={W.width} height={W.height} />
      {pops.pops.map(p => <span key={p.id} className={`wpop ${p.cls}`} style={{ left: `${(p.x / W.width) * 100}%`, top: `${(p.y / W.height) * 100}%` }}>{p.text}</span>)}
      {pops.civShow && now - pops.civShow.at < 2200 && <CivEntrance id={pops.civShow.id} />}
      {pops.phase && now - pops.phase.at < 1800 && <div className="phase-banner">{pops.phase.name}</div>}
      {war.result === "win" && <div className="war-result win">{lang === "zh" ? "胜利！全员跳舞" : "Victory! Dance party"}</div>}
      {children}
    </div>
  );
}
function UnitView({ u, war, ctl, onPick }: { u: Unit; war: War; ctl?: boolean; onPick?: (u: Unit) => void }) {
  const { lang } = useLang();
  const pose = mapPose(u.pose);
  const hpPct = Math.max(0, (u.hp / u.maxHp) * 100);
  const shield = u.shield > 0 && u.shieldUntil > war.t ? Math.min(100, (u.shield / u.maxHp) * 100) : 0;
  const size = u.kind === "boss" ? 230 : u.kind === "summon" ? (u.unitDef === "islandFort" ? 90 : u.unitDef === "train" ? 80 : 50) : u.kind === "monster" || u.kind === "add" ? (u.elite ? 120 : 76) : 92;
  let art: React.ReactNode;
  if (u.kind === "hero" || u.kind === "city") art = <Hero id={u.id} pose={pose} size={size} />;
  else if (u.kind === "summon") art = u.unitDef === "miniNauru" || u.unitDef === "islandFort" ? <MiniNauru pose={pose} size={size} fort={u.unitDef === "islandFort"} /> : <SummonSprite kind={UNITS[u.unitDef || ""]?.body || "robot"} pose={u.pose} size={size} />;
  else if (u.kind === "boss") art = <BossArt id={u.bossId!} pose={pose} />;
  else art = u.monShape && UNITS[u.unitDef || ""] ? <SummonSprite kind={u.monShape} pose={u.pose} size={size} /> : <Monster shape={u.monShape || "slime"} color={u.monColor || "#7bffb0"} pose={pose} size={size} elite={u.elite} />;
  const st: string[] = [];
  if (war.t < u.stunUntil) st.push("💫"); if (u.markedUntil > war.t) st.push("🎯"); if (u.vulnUntil > war.t) st.push("💔"); if (u.untargetableUntil > war.t || u.fallbackUntil > war.t) st.push("👻"); if (u.invulnUntil > war.t) st.push("✨"); if (u.dots.length) st.push("🔥");
  return (
    <div className={`unit k-${u.kind} side-${u.side} ${u.dead ? "dead" : ""} ${ctl ? "ctl" : ""} ${u.windup ? "winding" : ""}`} style={{ left: `${(u.x / W.width) * 100}%`, top: `${(u.y / W.height) * 100}%`, zIndex: Math.round(u.y), ["--dp" as any]: (0.8 + 0.32 * Math.max(0, Math.min(1, (u.y - 85) / 270))).toFixed(3) }}
      onClick={onPick ? () => onPick(u) : undefined} title={u.kind === "hero" || u.kind === "city" ? hname(u.id, lang) : T(u.name, lang)}>
      {u.kind !== "summon" || u.unitDef === "islandFort" ? <div className={`hpbar ${u.kind === "boss" ? "boss" : "small"}`}><i style={{ width: hpPct + "%" }} />{shield > 0 && <s style={{ width: shield + "%" }} />}</div> : null}
      {(u.kind === "hero" || u.kind === "city") && <div className="enbar"><i style={{ width: u.energy + "%" }} /></div>}
      <div className="art" style={{ transform: u.side === "E" && u.kind === "summon" ? "scaleX(-1)" : undefined }}>{art}</div>
      {st.length > 0 && <div className="status">{st.join("")}</div>}
    </div>
  );
}
function MiniNauru({ pose, size, fort }: { pose: Pose; size: number; fort?: boolean }) {
  const { world } = useGame();
  return <div className={`mini-nauru ${fort ? "fort" : ""}`}>{fort && <div className="fort-base" />}<CountryChar id="NRU" body={world.bodies.NRU} face={world.faces.NRU} anim="hop" pose={pose === "idle" ? "wave" : pose} size={size} /></div>;
}
function BossArt({ id, pose }: { id: string; pose: Pose }) {
  const { world } = useGame(); const def = E.BOSS[id];
  return <BossBody body={def.shape === "skyline" ? "" : world.bosses[def.shape]} face={world.faces[def.shape] || [50, 60, 15]} color={def.color} size={210} pose={pose === "charge" ? "idle" : pose} />;
}

// ---------------- civ art ----------------
let CIV_DATA: Record<string, { name: string; year: number; body: string; face: [number, number, number]; source: string }> | null = null;
let CIV_LICENSE = "";
export function useCivData() {
  const [d, setD] = useState(CIV_DATA);
  useEffect(() => { if (!CIV_DATA) fetch(asset("data/gdp/civs.json")).then(r => r.json()).then(j => { CIV_DATA = j.civs; CIV_LICENSE = j.license; setD(j.civs); }); }, []);
  return d;
}
export function CivEmblem({ c, size = 64 }: { c: CivDef; size?: number }) {
  return <svg viewBox="0 0 100 100" width={size} height={size} className="civ-emblem" aria-label="game emblem">
    <path d="M50 4l40 14v30q0 30-40 48q-40-18-40-48V18z" fill={c.color} stroke="#1b1b2f" strokeWidth="4" />
    <path d="M50 14l30 10v24q0 22-30 36q-30-14-30-36V24z" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" />
    <text x="50" y="62" textAnchor="middle" fontSize={c.emblem.length > 2 ? 22 : 34} fontWeight="900" fill="#fff">{c.emblem}</text>
  </svg>;
}
export function CivMap({ id, size = 120, animate }: { id: string; size?: number; animate?: boolean }) {
  const d = useCivData(); const c = d?.[id];
  if (!c) return <div className="civ-map none" style={{ width: size, height: size * 0.8 }}>{id === "DAL" ? "—" : "…"}</div>;
  return <svg viewBox="-4 -4 108 92" width={size} height={size * 0.85} className={`civ-map ${animate ? "draw" : ""}`}><path d={c.body} fill={E.CIV[id].color} fillOpacity=".55" stroke="#ffe9b0" strokeWidth="1.2" pathLength={1} /></svg>;
}
export function CivEntrance({ id }: { id: string }) {
  const { lang } = useLang(); const c = E.CIV[id]; if (!c) return null;
  return <div className="civ-entrance" style={{ ["--civ" as any]: c.color }}>
    <div className="ce-map"><CivMap id={id} size={260} animate /></div>
    <div className="ce-emblem"><CivEmblem c={c} size={96} /></div>
    <div className="ce-name"><b>{T(c.name, lang)}</b><span>{T(c.era, lang)}</span><em>{T(c.skill.name, lang)}</em></div>
  </div>;
}

// ---------------- formation / team editor ----------------
export function TeamPanel() {
  const { s, bump } = useGame();
  const { L, lang } = useLang();
  const [pick, setPick] = useState<string | null>(null);
  const owned = Object.keys(s.heroes);
  const team = s.team; const rows = Q.rowsOf(team.formation);
  const ids = Q.teamIds(s); const real = ids.filter(Boolean) as string[];
  const bonds = Q.bondsOf(real, team.civ);
  const place = (slot: number, id: string | null) => {
    const from = team.slots.indexOf(id);
    if (id && from >= 0) { team.slots[from] = team.slots[slot]; } // swap when moving between slots
    team.slots[slot] = id; if (!team.slots.some(Boolean)) team.slots[slot] = s.leader;
    const first = team.slots.find(Boolean); if (first) s.leader = first;
    sfx.click(); bump();
  };
  const drop = (slot: number) => (e: React.DragEvent) => { e.preventDefault(); const id = e.dataTransfer.getData("text/hero"); if (id) place(slot, id); };
  let k = 0;
  const rowEls = rows.map((n, r) => { const cells = []; for (let i = 0; i < n; i++, k++) { const slot = k; const id = team.slots[slot];
    const lockedSlot = slot >= M.slotsOpen(s);
    if (lockedSlot) { cells.push(<div key={slot} className="slot locked" data-slot={slot}><span>🔒 {L(`第 ${SLOT_STAGES[slot]} 关解锁`, `Stage ${SLOT_STAGES[slot]}`)}</span></div>); continue; }
    cells.push(<div key={slot} className={`slot ${id ? "filled" : ""} ${pick ? "can" : ""}`} data-slot={slot} onDragOver={e => e.preventDefault()} onDrop={drop(slot)}
      onClick={() => { if (pick) { place(slot, pick); setPick(null); } else if (id && real.length > 1) place(slot, null); }}>
      {id ? <div draggable onDragStart={e => e.dataTransfer.setData("text/hero", id)} className="slot-hero"><MiniChar id={id} /><b>{hname(id, lang)}</b><small>Lv{s.heroes[id].level}</small></div> : <span>{L("空位", "Empty")}</span>}
      <i className="slot-tag">{r === 0 ? L("前排", "Front") : r === rows.length - 1 ? L("后排", "Back") : L("中排", "Mid")}</i>
    </div>); }
    return <div key={r} className="frow">{cells}</div>; });
  return (
    <div className="panel team">
      <h3>{L("出战小队", "Squad")} <small className="dim">{L("战力", "Power")} {fmtNum(Q.teamPower(s))}</small></h3>
      <div className="row">{FORMATIONS.map(f => <button key={f.id} className={`gbtn small ${team.formation === f.id ? "on" : ""}`} title={T(f.desc, lang)} onClick={() => { team.formation = f.id; bump(); }}>{T(f.name, lang)}</button>)}</div>
      <p className="dim small">{T(FORMATIONS.find(f => f.id === team.formation)!.desc, lang)} {L("近战敌人先攻击最前排；范围技能按站位波及。", "Melee enemies hit the front-most row; area attacks hit by position.")}</p>
      <div className="formation">
        <div className="frows">{rowEls.slice().reverse()}</div>
        <div className={`slot civ-slot ${team.civ ? "filled" : ""}`}>
          {team.civ ? <><CivEmblem c={E.CIV[team.civ]} size={54} /><b>{hname(team.civ, lang)}</b><button className="gbtn small" onClick={() => { team.civ = null; bump(); }}>✕</button></> : <span>{L("远古文明助阵位", "Ancient civ slot")}</span>}
          <select value={team.civ || ""} onChange={e => { team.civ = e.target.value || null; bump(); }}><option value="">—</option>{Object.keys(s.civs).map(c => <option key={c} value={c}>{hname(c, lang)}{s.civs[c].awakened ? " ★" : ""}</option>)}</select>
        </div>
      </div>
      <div className="row">
        <button className="gbtn primary" onClick={() => { s.team = Q.recommend(s, "balanced"); s.leader = s.team.slots.find(Boolean)!; sfx.correct(); bump(); }}>✨ {L("一键推荐", "Auto-recommend")}</button>
        <button className="gbtn" onClick={() => { s.team = Q.recommend(s, "boss"); s.leader = s.team.slots.find(Boolean)!; bump(); }}>👹 {L("Boss 阵容", "Boss team")}</button>
        <button className="gbtn" onClick={() => { s.team = Q.recommend(s, "farm"); s.leader = s.team.slots.find(Boolean)!; bump(); }}>💰 {L("刷钱阵容", "Farming team")}</button>
      </div>
      <div className="presets">{[0, 1, 2].map(i => { const p = s.presets[i]; return <div key={i} className="preset">
        <b>{L("预设", "Preset")} {i + 1}</b><span className="dim small">{p ? p.team.slots.filter(Boolean).map(x => hname(x!, lang)).join(" · ") : L("（空）", "(empty)")}</span>
        <button className="gbtn small" onClick={() => { s.presets[i] = { name: `P${i + 1}`, team: JSON.parse(JSON.stringify(s.team)) }; bump(); }}>{L("保存", "Save")}</button>
        <button className="gbtn small" disabled={!p} onClick={() => { const t = JSON.parse(JSON.stringify(p!.team)); t.slots = t.slots.map((x: string | null) => (x && s.heroes[x] ? x : null)); if (t.civ && !s.civs[t.civ]) t.civ = null; if (!t.slots.some(Boolean)) t.slots[0] = s.leader; s.team = t; bump(); }}>{L("载入", "Load")}</button>
      </div>; })}</div>
      <h4>{L("羁绊", "Bonds")}</h4>
      <div className="bonds">{BONDS.map(b => <div key={b.id} className={`bond ${bonds.has(b.id) ? "on" : ""}`}><b>{T(b.name, lang)}</b><small>{T(b.need, lang)}</small><span>{T(b.desc, lang)}</span></div>)}</div>
      <p className="dim small">{L("羁绊、阵营与联盟均为虚构游戏机制，不代表现实国家或城市之间的政治关系。", "Bonds and alliances are fictional game mechanics, not real-world political relationships.")}</p>
      <h4>{L("战术", "Tactics")}</h4>
      <div className="row">
        <label>{L("目标优先", "Target")} <select value={s.tactics.target} onChange={e => { s.tactics.target = e.target.value as any; bump(); }}>
          {([["front", "最近/前排", "Nearest"], ["lowest", "残血", "Lowest HP"], ["back", "敌方后排", "Back row"], ["summon", "召唤物/小怪", "Summons/adds"], ["boss", "Boss", "Boss"], ["charging", "蓄力中的敌人", "Charging enemies"]] as const).map(([v, z, e]) => <option key={v} value={v}>{L(z, e)}</option>)}</select></label>
        <label>{L("技能", "Skills")} <select value={s.tactics.skills} onChange={e => { s.tactics.skills = e.target.value as any; bump(); }}>
          <option value="auto">{L("就绪即放", "Fire when ready")}</option><option value="smart">{L("治疗留到有人残血", "Hold heals until needed")}</option><option value="saveUlt">{L("终极留给 Boss 读条/转阶段", "Save ultimates for boss channels/phases")}</option></select></label>
      </div>
      <h4>{L("角色", "Characters")} <small className="dim">{L("拖到格子上，或先点角色再点格子", "Drag onto a slot, or tap a character then a slot")}</small></h4>
      <div className="team-roster">{owned.map(id => <div key={id} draggable onDragStart={e => e.dataTransfer.setData("text/hero", id)} className={`tr-card r-${E.HERO[id].rarity} ${pick === id ? "on" : ""} ${team.slots.includes(id) ? "in" : ""}`} onClick={() => setPick(pick === id ? null : id)}>
        <MiniChar id={id} /><b>{hname(id, lang)}</b><small>Lv{s.heroes[id].level} · {E.HERO[id].build}</small></div>)}</div>
    </div>
  );
}
function MiniChar({ id }: { id: string }) { return <Hero id={id} size={54} />; }

// ---------------- skill tree + attribute breakdown ----------------
export function TreeSection({ id }: { id: string }) {
  const { s, bump } = useGame();
  const { L, lang } = useLang();
  const routes = Q.routesFor(id); const cur = Q.activeRoute(s, id); const lv = s.heroes[id]?.level || 0;
  const ea = Q.econAttrs(id); const st = ea.stat;
  return (
    <div className="tree">
      <h4>{L("技能树", "Skill tree")} <small className="dim">{L("切换路线免费；节点按等级解锁", "Switching routes is free; nodes unlock by level")}</small></h4>
      <div className="row">{routes.map(r => <button key={r.id} className={`gbtn small ${cur.id === r.id ? "on" : ""}`} onClick={() => { Q.setRoute(s, id, r.id); bump(); }}>{T(r.name, lang)}</button>)}</div>
      <ol className="nodes">{cur.nodes.map(n => <li key={n.lv} className={lv >= n.lv ? "open" : "locked"}><i>Lv{n.lv}</i><b>{T(n.name, lang)}</b><span>{T(n.desc, lang)}</span></li>)}</ol>
      <h4>{L("经济属性（同一年份同一来源）", "Economic attributes (same year, same source)")}</h4>
      <table className="econ"><tbody>
        <tr><td>{L("人口", "Population")}</td><td>{st.pop.toLocaleString()}</td><td>→ {L("攻击频率", "Attack frequency")} F = 0.6 + 0.55·log₁₀(1 + pop/10000) = <b>{ea.F.toFixed(2)}</b> → {L("攻速", "speed")} {ea.spd.toFixed(2)}/s</td></tr>
        <tr><td>{L("人均 GDP", "GDP per capita")}</td><td>{st.fallback ? L("无数据（用中位数）", "n/a (median used)") : `$${Math.round(st.gdppc).toLocaleString()}`}</td><td>→ {L("攻击质量", "Attack quality")} Q = 40 + 80·log₁₀(1 + gdppc/1000) = <b>{ea.Q.toFixed(1)}</b> → {L("伤害", "damage")} ×{ea.atkMult.toFixed(2)} · {L("破甲", "armour pen")} {(ea.pen * 100).toFixed(0)}% · {L("暴伤", "crit dmg")} +{(ea.critBonus * 100).toFixed(0)}%</td></tr>
        <tr><td colSpan={3} className="dim small">{L("数据：", "Data: ")}{st.src} · {st.year}{st.uniform ? "" : L("（该地区缺少统一年份数据，已标注）", " (no data for the common year — flagged)")}{Q.isCity(id) ? L("。城市角色：人口为城市（城区/都会区）人口；人均 GDP 为所属国家/地区数值，未使用城市 GDP，口径统一。", ". City characters: city (urban agglomeration) population; GDP per capita is the national/territory figure — no city GDP is used, so the scope is consistent.") : ""}</td></tr>
      </tbody></table>
    </div>
  );
}

// ---------------- civilisation museum ----------------
export function CivPanel() {
  const { s, bump } = useGame();
  const { L, lang } = useLang();
  const [sel, setSel] = useState("ROM"); const [show, setShow] = useState(0);
  const d = useCivData(); const c = E.CIV[sel]; const own = s.civs[sel];
  return (
    <div className="panel two civs">
      <div className="civ-grid">{CIVS.map(x => <button key={x.id} className={`civ-card r-${x.rarity} ${sel === x.id ? "on" : ""} ${s.civs[x.id] ? "" : "locked"}`} onClick={() => setSel(x.id)}>
        <CivEmblem c={x} size={44} /><b>{T(x.name, lang)}</b><small className={`rar r-${x.rarity}`}>{x.rarity}</small>{s.civs[x.id]?.awakened && <em>★</em>}</button>)}</div>
      <div className="detail">
        <div className="civ-head" key={show}>
          <CivMap id={sel} size={220} animate />
          <div><h2><CivEmblem c={c} size={48} /> {T(c.name, lang)} <small className={`rar r-${c.rarity}`}>{c.rarity}</small></h2>
            <p className="dim small">{T(c.era, lang)} · {d?.[sel] ? `${d[sel].source}` : L("该政权不在所用历史疆域数据集中，因此不绘制疆域（不拼接其他年代）。", "Not in the historical-borders dataset used, so no outline is drawn (no splicing of other periods).")}</p>
            <p className="tag">{L("纹章为本游戏原创设计，不代表历史旗帜或官方标志。", "Emblem is an original game design — not a historical flag or official symbol.")}</p>
            <div className="row">
              <button className="gbtn small" onClick={() => setShow(x => x + 1)}>▶ {L("入场动画", "Entrance")}</button>
              {own && <button className="gbtn small" disabled={own.awakened || own.shards < CFG.civ.awakenShards} onClick={() => { if (E.awakenCiv(s, sel)) { sfx.victory(); bump(); } }}>{L("觉醒", "Awaken")} ({own.shards}/{CFG.civ.awakenShards})</button>}
              {own && <button className="gbtn small primary" onClick={() => { s.team.civ = sel; bump(); }}>{L("设为助阵", "Assist")}</button>}
              {!own && <span className="dim small">{L("在召唤页的“考古发现”池获得", "Found in the Archaeology pool")}</span>}
            </div></div>
        </div>
        {show > 0 && <div className="civ-preview" key={"p" + show}><CivEntrance id={sel} /></div>}
        <div className="skills-list">
          <p><b>{L("被动", "Passive")} · {T(c.passive.name, lang)}</b> {T(c.passive.desc, lang)}</p>
          <p><b>{L("主动（文明能量 ", "Active (civ energy ")}{c.skill.cost}{L("）", ")")} · {T(c.skill.name, lang)}</b> {T(c.skill.desc, lang)}</p>
          <p><b>{L("召唤/效果", "Summon/effect")}</b> {T(UNITS[c.summon].name, lang)}</p>
          <p className={own?.awakened ? "unlocked" : "dim"}><b>{L("觉醒", "Awakening")} · {T(c.awaken.name, lang)}</b> {T(c.awaken.desc, lang)}</p>
          {c.bond && <p><b>{L("羁绊", "Bond")} · {T(c.bond.name, lang)}</b> {T(c.bond.desc, lang)}</p>}
        </div>
        <p className="dim small">{L("疆域轮廓：historical-basemaps（GPL-3.0），每个文明只用一个年份的数据，不拼接不同时期。古代疆域本身存在不确定性，仅供游戏展示。", "Outlines: historical-basemaps (GPL-3.0); one dataset year per civilisation, never spliced. Ancient borders are uncertain; for display only.")}</p>
      </div>
    </div>
  );
}

// ---------------- squad boss fight ----------------
export function SquadBossFight({ id, onExit }: { id: string; onExit: () => void }) {
  const { s, setPaused, save } = useGame();
  const { L, lang } = useLang();
  const def = E.BOSS[id];
  const wr = useRef<War | null>(null); const [, setF] = useState(0);
  const [reward, setReward] = useState<E.BossReward | null>(null); const [result, setResult] = useState<"win" | "lose" | null>(null);
  const limit = CFG.boss.timeLimit[def.kind];
  if (!wr.current) { const rng = E.rngOf(s); const sc = BOSS_SCENE[id]; const { war, heroes } = Q.makeWar(s, rng, { manualBoss: true, scene: sc, weather: SCENE[sc].weather[0], interactive: true }); war.setBoss(Q.bossSpec(s, id, heroes.length), BOSS_PHASES[id]); wr.current = war; }
  const war = wr.current;
  useEffect(() => {
    setPaused(true); if (s.gfx.music) playMusic("boss");
    let done = false;
    const t = setInterval(() => {
      if (done) return;
      war.tick(W.dt);
      if (!war.result && war.t >= limit) war.result = "lose";
      if (war.result) {
        done = true; const won = war.result === "win"; const b = war.boss!;
        const rw = E.bossReward(s, id, won, 1 - b.hp / b.maxHp, E.rngOf(s)); E.applyBossReward(s, id, won, rw);
        setTimeout(() => { setReward(rw); setResult(won ? "win" : "lose"); }, 900); save();
        if (won) { sfx.victory(); fx.victory(); if (s.gfx.music) playMusic("victory"); } else sfx.wrong();
      }
      setF(x => x + 1);
    }, W.dt * 1000);
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return; const k = e.key.toLowerCase();
      if (k === "shift" || k === "s") { war.input("blockStart"); e.preventDefault(); }
      else if (k === " ") { war.input("dodge"); e.preventDefault(); }
      else if (k === "k") war.input("skill"); else if (k === "l") war.input("ult"); else if (k === "c") war.input("civ");
      else if (k === "arrowup" || k === "w") { war.input("up"); e.preventDefault(); } else if (k === "arrowdown") { war.input("down"); e.preventDefault(); }
      else if (/^[1-5]$/.test(k)) war.input({ switchTo: +k - 1 });
    };
    const up = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === "shift" || k === "s") war.input("blockEnd"); };
    addEventListener("keydown", down); addEventListener("keyup", up);
    return () => { clearInterval(t); removeEventListener("keydown", down); removeEventListener("keyup", up); setPaused(false); };
  }, []);
  const tl = war.tele; const u = war.ctl(); const b = war.boss!;
  const progress = tl ? Math.min(1, (war.t - tl.start) / Math.max(0.01, tl.impact - tl.start)) : 0;
  const hint = tl ? ({ slam: L("闪避！（空格）", "DODGE! (Space)"), barrage: L("按住格挡！（Shift）", "HOLD BLOCK! (Shift)"), volley: L("全体弹幕：按住格挡", "Barrage on everyone: hold block"), channel: L("打断读条！（眩晕/击退/技能）", "INTERRUPT the channel! (stun/skill)"), lanes: L("列车来了！换轨道（↑/↓）", "Train incoming! Change lane (↑/↓)"), jab: L("轻攻击 — 可格挡", "Jab — blockable") } as Record<string, string>)[tl.move.type] : "";
  const heroes = war.heroesP();
  const civ = war.civ;
  const cd = u && u.active ? Math.max(0, u.activeReady - war.t) : 0;
  const btn = (i: Parameters<War["input"]>[0], label: string, key: string, disabled = false) => <button className="gbtn act" disabled={disabled || !!result} onPointerDown={e => { e.preventDefault(); war.input(i); }}>{label}<kbd>{key}</kbd></button>;
  return (
    <div className={`bossfight squad ${tl ? "tele-" + tl.move.type : ""} ${tl && progress > 0.85 ? "imminent" : ""}`}>
      <div className="bf-top">
        <div className="bf-time">{Math.max(0, limit - war.t).toFixed(0)}s</div>
        <div className="bf-hp boss"><b>{T(def.name, lang)} Lv{s.bosses[id].level} · {L("阶段", "Phase")} {war.phase + 1}/{war.phases.length} · {T(war.phases[war.phase].name, lang)}</b>
          <div className="hpbar boss"><i style={{ width: Math.max(0, (b.hp / b.maxHp) * 100) + "%" }} />{war.phases.slice(1).map((p, i) => <em key={i} className="phase-mark" style={{ left: p.at * 100 + "%" }} />)}</div>
          {war.hitShield > 0 && war.t < war.hitShieldUntil && <small className="warn">🛡 {L("命中次数护盾", "Hit-count shield")}: {war.hitShield}</small>}
          {war.bossDRFromAdds > 0 && <small className="warn">🏢 {L("防御阵列存在：Boss 伤害减免 +50%，先拆塔！", "Guard towers up: boss +50% DR — destroy them!")}</small>}
        </div>
      </div>
      {tl && <div className={`telegraph ${tl.move.type}`}><b>{T(tl.move.name, lang)}</b><div className="tbar"><i style={{ width: progress * 100 + "%" }} /></div><span>{hint}</span></div>}
      <SceneView sceneId={war.env!.scene.id} weather={war.env!.weather} war={war} quality={s.gfx.quality} shake={s.gfx.shake} destruction={s.gfx.destruction} bossName={T(def.name, lang)}>
        <WarScene war={war} ctl={war.controlled} onPick={x => { const i = heroes.indexOf(x); if (i >= 0) war.input({ switchTo: i }); }} />
      </SceneView>
      <div className="squad-bar">{heroes.map((h, i) => <button key={h.uid} className={`sq ${h.uid === war.controlled ? "on" : ""} ${h.dead ? "dead" : ""}`} onClick={() => war.input({ switchTo: i })}>
        <kbd>{i + 1}</kbd><b>{hname(h.id, lang)}</b><div className="hpbar small"><i style={{ width: Math.max(0, (h.hp / h.maxHp) * 100) + "%" }} /></div><div className="enbar"><i style={{ width: h.energy + "%" }} /></div>{h.energy >= 100 && <em>ULT</em>}</button>)}</div>
      <div className="bf-controls">
        {btn("skill", `${u ? T(Q.activeName(s, u.id), lang) : "—"}${cd > 0 ? ` ${cd.toFixed(0)}s` : ""}`, "K", !u || cd > 0)}
        {btn("ult", `${L("终极", "Ultimate")} ${Math.floor(u?.energy || 0)}%`, "L", !u || u.energy < 100)}
        {btn("dodge", L("闪避", "Dodge"), "Space", war.t < war.dodgeReady)}
        <button className={`gbtn act ${war.blocking ? "on" : ""}`} disabled={!!result} onPointerDown={e => { e.preventDefault(); war.input("blockStart"); }} onPointerUp={() => war.input("blockEnd")} onPointerLeave={() => war.blocking && war.input("blockEnd")}>{L("格挡（按住）", "Block (hold)")}<kbd>Shift</kbd></button>
        {btn("up", "↑", "↑")}{btn("down", "↓", "↓")}
        {civ && btn("civ", `${T(civ.def.skill.name, lang)} ${Math.floor(civ.energy)}/${civ.def.skill.cost}`, "C", civ.energy < civ.def.skill.cost)}
      </div>
      <p className="dim small center">{L("你操控一名角色（1–5 切换，或点击角色），其他队友自动战斗；终极技能只在你操控时释放——切换到能量满的队友来放大招。", "You control one character (1–5 or click to switch); teammates fight on their own. Ultimates fire only when you control them — switch to a charged teammate to unleash theirs.")}</p>
      {result && reward && <div className="gdp-modal"><div className="card">
        <h2>{result === "win" ? L("挑战成功！", "Victory!") : L("挑战失败", "Defeated")}</h2>
        <p>💰 +{fmtNum(reward.treasury)} {reward.gold ? `· 🥇 +${reward.gold}` : ""}{result === "win" && reward.gems ? ` · 💎 +${reward.gems}` : ""}{reward.talisman ? L(" · 📜 鬼画符 ×1！", " · 📜 Ghost Talisman ×1!") : ""}</p>
        {reward.gear && <p>🎁 {E.GEAR[reward.gear.id].rarity} {T(E.GEAR[reward.gear.id].name, lang)}</p>}
        {reward.shards && <p>🧩 {hname(reward.shards.id, lang)} {L("碎片", "shards")} +{reward.shards.n}{Q.isCity(reward.shards.id) && !s.heroes[reward.shards.id] ? ` (${s.cityShards[reward.shards.id] || 0}/${E.CITY_SHARDS_TO_RECRUIT})` : ""}</p>}
        {reward.title && <p>🏅 {L("新称号", "New title")}: {reward.title}</p>}
        {result === "lose" && <p className="dim">{L("已获得的装备不会被没收。试试换阵型、带上治疗或打断型角色再来！", "You keep all your gear. Try another formation, a healer or an interrupter!")}</p>}
        <button className="gbtn primary" onClick={onExit}>{L("返回", "Back")}</button>
      </div></div>}
    </div>
  );
}

export { CITY_CHARS, BOSSES, CITY_NAME };
