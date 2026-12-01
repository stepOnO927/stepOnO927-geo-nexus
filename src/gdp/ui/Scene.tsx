// WORLD STAGES renderer: six parallax layers of original procedural vector art,
// moving background life, weather particles, day/night, boss entrances & phase
// changes, cartoon (non-destructive) prop reactions, easter eggs and the
// environment HUD (warnings, bills, pop-up shop, machine). All scene data comes
// from stages.ts; the battle logic for each mechanic lives in env.ts.
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SCENE, MECHS, WEATHER, BILLS, SHOP_ITEMS, DEFAULT_PARALLAX, isDark, type SceneDef, type Weather, type Prop } from "../stages";
import { War, W, LANES, laneCenter } from "../war";
import { useLang } from "../../ui/common";

export type Quality = "high" | "med" | "low";
const T = (x: [string, string], lang: string) => x[lang === "zh" ? 0 : 1];
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function rnd(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shade = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16); const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

// ---------------- layer 2: far scenery ----------------
function Far({ s, dark }: { s: SceneDef; dark: boolean }) {
  const r = rnd(hash(s.id)); const g = s.ground; const els: React.ReactNode[] = [];
  const tile = (fn: (ox: number) => React.ReactNode) => [0, 1000].map(ox => <g key={ox}>{fn(ox)}</g>);
  const ridge = (base: number, amp: number, n: number, color: string, peaks = false, snow = false) => {
    const pts: number[] = Array.from({ length: n + 1 }, () => r()); return tile(ox => {
      let d = `M${ox} 420V${base}`; pts.forEach((p, i) => { const x = ox + (i / n) * 1000; const y = base - p * amp; d += peaks ? `L${x} ${y}` : `Q${x - 1000 / n / 2} ${y - amp * 0.3} ${x} ${y}`; }); d += `V420Z`;
      return <g><path d={d} fill={color} />{snow && pts.map((p, i) => p > 0.55 ? <path key={i} d={`M${ox + (i / n) * 1000 - 18} ${base - p * amp + 22}L${ox + (i / n) * 1000} ${base - p * amp}L${ox + (i / n) * 1000 + 18} ${base - p * amp + 22}z`} fill="#fff" opacity=".9" /> : null)}</g>;
    });
  };
  const sky = (n: number, h: [number, number], color: string, spires = false) => { const bs = Array.from({ length: n }, () => [r(), r()]); return tile(ox => bs.map(([a, b], i) => {
    const w = 1000 / n; const hh = h[0] + a * (h[1] - h[0]); const x = ox + i * w; return <g key={i}><rect x={x + 2} y={300 - hh} width={w - 4} height={hh + 120} fill={color} />{spires && b > 0.7 && <path d={`M${x + w / 2 - 3} ${300 - hh}l3 -40l3 40z`} fill={color} />}
      {dark && Array.from({ length: Math.floor(hh / 26) }, (_, k) => <rect key={k} className="win" x={x + 8 + (k % 2) * (w / 2 - 6)} y={310 - hh + k * 24} width={Math.max(3, w / 4 - 4)} height="6" />)}</g>; })); };
  switch (s.far) {
    case "sea": case "underwater": els.push(<rect key="s" x="0" y="250" width="2000" height="170" fill={s.far === "sea" ? "#3aa8e0" : "#0d5a80"} />, ...tile(ox => <path d={`M${ox} 252q60-10 125 0t125 0t125 0t125 0t125 0t125 0t125 0t125 0`} stroke="#ffffff88" strokeWidth="3" fill="none" className="wavy" />)); if (s.far === "underwater") els.push(...tile(ox => [100, 380, 640, 880].map(x => <circle key={x} className="bubble" cx={ox + x} cy={200} r={5} fill="#ffffff66" />))); break;
    case "hills": case "steppe": case "savanna": els.push(...ridge(250, s.far === "hills" ? 70 : 25, 8, shade(g, 0.85)), ...ridge(285, 40, 6, shade(g, 0.95))); break;
    case "mountains": els.push(...ridge(260, 150, 7, "#7d8aa8", true), ...ridge(290, 70, 9, shade(g, 0.8))); break;
    case "alps": case "andes": els.push(...ridge(270, 190, 6, s.far === "alps" ? "#8a9bbd" : "#a08a74", true, true), ...ridge(300, 60, 8, shade(g, 0.85))); break;
    case "dunes": els.push(...ridge(270, 50, 5, shade(g, 0.9)), ...ridge(300, 40, 4, shade(g, 1.05))); break;
    case "ice": els.push(...tile(ox => <g><rect x={ox} y="270" width="1000" height="150" fill="#e8f3ff" />{[60, 300, 620, 840].map(x => <path key={x} d={`M${ox + x} 272l30-60l40 10l25 50z`} fill="#cfe6ff" stroke="#9cc" />)}</g>)); break;
    case "volcano": els.push(...ridge(290, 50, 6, shade(g, 1.2)), ...tile(ox => <g><path d={`M${ox + 380} 300L${ox + 500} 120L${ox + 560} 120L${ox + 690} 300z`} fill="#5a4040" /><path d={`M${ox + 500} 122q30-12 60 0`} stroke="#ff6a2a" strokeWidth="6" fill="none" /><g className="smoke"><circle cx={ox + 530} cy={95} r={22} fill="#9a9aa088" /><circle cx={ox + 550} cy={60} r={30} fill="#9a9aa066" /></g></g>)); break;
    case "jungle": els.push(...tile(ox => Array.from({ length: 14 }, (_, i) => <circle key={i} cx={ox + i * 75 + 20} cy={250 - (i % 3) * 18} r={60} fill={i % 2 ? "#2f7a3a" : "#3c8a44"} />))); break;
    case "skyline": els.push(...sky(16, [60, 170], shade(s.sky[0], 0.6))); break;
    case "megaskyline": els.push(...sky(22, [90, 250], shade(s.sky[0], 0.5), true)); break;
    case "pyramids": els.push(...ridge(290, 25, 5, shade(g, 0.95)), ...tile(ox => [[250, 150], [480, 190], [700, 120]].map(([x, h]) => <g key={x}><path d={`M${ox + x - h} 300L${ox + x} ${300 - h}L${ox + x + h} 300z`} fill="#d9b46a" /><path d={`M${ox + x} ${300 - h}L${ox + x + h} 300H${ox + x}z`} fill="#b88f4a" /></g>))); break;
    case "earth": els.push(<circle key="e" cx="1000" cy="900" r="700" fill="#2a6ad0" />, <path key="l" d="M520 330q120-60 260-30t250 10q140-40 300 20" stroke="#4ac06a" strokeWidth="40" fill="none" opacity=".8" />); break;
    case "planet": els.push(<ellipse key="p" cx="1000" cy="520" rx="1400" ry="260" fill={s.id === "mars" ? "#a8482a" : "#9a9aa8"} />, ...tile(ox => [120, 420, 760].map(x => <ellipse key={x} cx={ox + x} cy={300} rx={40} ry={9} fill="#0003" />))); break;
    case "stars": break;
  }
  return <>{els}</>;
}

// ---------------- layer 3: main structures (original cartoon shapes) ----------------
function Mid({ s, dark, phase }: { s: SceneDef; dark: boolean; phase: number }) {
  const r = rnd(hash(s.id) + 7); const st = { stroke: "#1b1b2f", strokeWidth: 2.5 } as const; const lit = dark || phase > 0;
  const winRow = (x: number, y: number, w: number, h: number, rows: number) => Array.from({ length: rows }, (_, k) => <rect key={k} className={lit ? "win on" : "win"} x={x + 6} y={y + 8 + k * (h / rows)} width={w - 12} height={Math.max(3, h / rows - 8)} />);
  const house = (x: number, w: number, h: number, c: string, roof = "#c04b3a") => <g key={x}><rect x={x} y={330 - h} width={w} height={h} fill={c} {...st} /><path d={`M${x - 6} ${330 - h}l${w / 2 + 6} -${w / 3}l${w / 2 + 6} ${w / 3}z`} fill={roof} {...st} />{winRow(x, 330 - h, w, h, Math.max(1, Math.floor(h / 30)))}</g>;
  const tower = (x: number, w: number, h: number, c: string) => <g key={x}><rect x={x} y={330 - h} width={w} height={h} fill={c} {...st} />{winRow(x, 330 - h, w, h, Math.floor(h / 22))}</g>;
  const fillers = (n: number, kind: "house" | "tower", base: string) => Array.from({ length: n }, (_, i) => { const x = 20 + i * (960 / n); const w = 960 / n - 14; return kind === "house" ? house(x, w, 50 + r() * 40, shade(base, 0.9 + r() * 0.2)) : tower(x, w, 90 + r() * 120, shade(base, 0.85 + r() * 0.3)); });
  const tree = (x: number, c = "#3c9a4a", h = 70) => <g key={"t" + x}><rect x={x - 5} y={330 - h * 0.4} width="10" height={h * 0.4} fill="#7a5230" /><circle cx={x} cy={330 - h * 0.6} r={h * 0.35} fill={c} {...st} /></g>;
  const palm = (x: number) => <g key={"p" + x} className="sway-tree" style={{ transformOrigin: `${x}px 330px` }}><path d={`M${x} 330q8-50 -6-100`} stroke="#8a5a2a" strokeWidth="9" fill="none" /><path d={`M${x - 6} 230q-40-10-60 10M${x - 6} 230q40-14 60 6M${x - 6} 230q-20-30-50-30M${x - 6} 230q24-30 52-26`} stroke="#2e9a4a" strokeWidth="9" fill="none" strokeLinecap="round" /></g>;
  const landmark: Record<string, React.ReactNode> = {
    pearl: <g><path d="M496 330V120h8v210z" fill="#c8c8d8" {...st} /><circle cx="500" cy="250" r="34" fill="#ff5c9a" {...st} /><circle cx="500" cy="160" r="22" fill="#ff5c9a" {...st} /><circle cx="500" cy="115" r="9" fill="#ff5c9a" {...st} /><path d="M470 330l30-60l30 60" fill="none" {...st} /></g>,
    bund: <g>{[0, 1, 2, 3, 4, 5].map(i => <g key={i}><rect x={150 + i * 120} y={240} width={100} height={90} fill="#e8d8b8" {...st} /><path d={`M${150 + i * 120} 240h100l-10-16h-80z`} fill="#c8b898" {...st} />{i === 2 && <rect x={190 + i * 120 - 40} y={200} width="20" height="40" fill="#e8d8b8" {...st} />}</g>)}</g>,
    burj: <g><path d="M490 330L498 60L502 60L510 330z" fill="#d8e2ee" {...st} /><path d="M480 330L494 160H506L520 330z" fill="#c4d0e0" {...st} /><path d="M470 330L488 240H512L530 330z" fill="#b8c6d8" {...st} /></g>,
    eiffel: <g><path d="M440 330L492 120h16L560 330h-26L512 240h-24L466 330z" fill="#8a6a4a" {...st} /><path d="M472 280h56M484 200h32" {...st} /><path d="M496 120V90h8v30" fill="#8a6a4a" {...st} /></g>,
    colosseum: <g><path d="M260 330V210q240-60 480 0V330z" fill="#d8b888" {...st} />{[0, 1, 2].map(r2 => Array.from({ length: 10 }, (_, i) => <path key={r2 + "-" + i} d={`M${290 + i * 44} ${320 - r2 * 36}v-22q10-12 20 0v22z`} fill="#8a6a4a" />))}</g>,
    colonnade: <g><rect x="300" y="200" width="400" height="20" fill="#f0e6d0" {...st} /><path d="M290 200l210-50l210 50z" fill="#f0e6d0" {...st} />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={315 + i * 50} y="220" width="20" height="110" fill="#f4ecd8" {...st} />)}</g>,
    acropolis: <g><path d="M200 330q300-80 600 0z" fill="#c8b890" /><rect x="360" y="215" width="280" height="14" fill="#f0e6d0" {...st} /><path d="M350 215l150-36l150 36z" fill="#f0e6d0" {...st} />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={372 + i * 34} y="229" width="14" height="70" fill="#f4ecd8" {...st} />)}</g>,
    palace: <g><rect x="300" y="240" width="400" height="90" fill="#c8302a" {...st} /><path d="M270 240q230-60 460 0z" fill="#ffc83a" {...st} /><path d="M300 205q200-40 400 0l-30 35h-340z" fill="#ffc83a" {...st} />{[0, 1, 2, 3, 4].map(i => <rect key={i} x={330 + i * 72} y={265} width="36" height="65" fill="#8a1a1a" />)}</g>,
    pagoda: <g>{[0, 1, 2, 3, 4].map(i => <g key={i}><rect x={470 + i * 4} y={300 - i * 40} width={60 - i * 8} height="30" fill="#c84a3a" {...st} /><path d={`M${450 + i * 4} ${300 - i * 40}h${100 - i * 8}l-14-12h-${72 - i * 8}z`} fill="#3a3a4a" {...st} /></g>)}{house(160, 120, 60, "#e8d8c0", "#3a3a4a")}{house(700, 140, 60, "#e8d8c0", "#3a3a4a")}</g>,
    walls: <g><rect x="0" y="240" width="1000" height="90" fill="#b8a080" {...st} />{Array.from({ length: 25 }, (_, i) => <rect key={i} x={i * 40} y="226" width="24" height="16" fill="#b8a080" {...st} />)}{[200, 600].map(x => <g key={x}><rect x={x} y="190" width="70" height="140" fill="#a89070" {...st} /><path d={`M${x - 6} 190l41-34l41 34z`} fill="#8a3a2a" {...st} /></g>)}</g>,
    temple: <g><path d="M380 330V250h240v80z" fill="#d9b46a" {...st} /><path d="M360 250l140-60l140 60z" fill="#c09048" {...st} /><path d="M330 330l170-140l170 140" fill="none" stroke="#b88f4a" strokeWidth="4" opacity=".5" /></g>,
    terraces: <g>{[0, 1, 2, 3].map(i => <g key={i}><rect x={160 + i * 50} y={290 - i * 34} width={680 - i * 100} height="40" fill={shade(s.ground, 1 - i * 0.05)} {...st} />{house(200 + i * 160, 60, 34, "#f0e0c8", "#5a5a6a")}</g>)}</g>,
    mosque: <g><rect x="400" y="250" width="200" height="80" fill="#e8e0d0" {...st} /><path d="M420 250q80-100 160 0z" fill="#9ab0c8" {...st} />{[360, 640].map(x => <g key={x}><rect x={x - 6} y="150" width="12" height="180" fill="#e8e0d0" {...st} /><path d={`M${x - 8} 150l8-30l8 30z`} fill="#9ab0c8" {...st} /></g>)}</g>,
    capitol: <g><rect x="300" y="250" width="400" height="80" fill="#f4f4f0" {...st} /><rect x="440" y="210" width="120" height="40" fill="#f4f4f0" {...st} /><path d="M450 210q50-80 100 0z" fill="#f4f4f0" {...st} /><rect x="496" y="120" width="8" height="18" fill="#f4f4f0" {...st} />{Array.from({ length: 10 }, (_, i) => <rect key={i} x={318 + i * 38} y="262" width="10" height="60" fill="#dcdcd4" />)}</g>,
    dome: <g><rect x="320" y="250" width="360" height="80" fill="#e8e4dc" {...st} /><path d="M420 250q80-90 160 0z" fill="#b8e0f0" fillOpacity=".8" {...st} />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={338 + i * 44} y="262" width="12" height="60" fill="#d4d0c8" />)}</g>,
    parliament: <g><rect x="160" y="240" width="680" height="90" fill="#d8c8a0" {...st} /><rect x="720" y="120" width="50" height="210" fill="#d8c8a0" {...st} /><circle cx="745" cy="160" r="16" fill="#fff" {...st} /><path d="M720 120l25-40l25 40z" fill="#5a6a7a" {...st} />{Array.from({ length: 14 }, (_, i) => <rect key={i} x={180 + i * 38} y="255" width="14" height="60" fill="#b8a880" />)}</g>,
    un: <g><rect x="440" y="110" width="120" height="220" fill="#9ad0e8" {...st} />{winRow(440, 110, 120, 220, 10)}<rect x="300" y="280" width="400" height="50" fill="#e8e8e8" {...st} />{Array.from({ length: 9 }, (_, i) => <g key={i}><path d={`M${210 + i * 70} 330V240`} stroke="#666" strokeWidth="3" /><rect x={210 + i * 70} y="240" width="28" height="18" fill={["#e33", "#36c", "#fc3", "#3a3", "#fff", "#c3c", "#f80", "#0cc", "#999"][i]} className="flag-wave" /></g>)}</g>,
    canal: <g><rect x="0" y="300" width="1000" height="30" fill="#3aa0c8" />{fillers(8, "house", "#e8b48a")}</g>,
    port: <g>{[160, 520].map(x => <g key={x}><path d={`M${x} 330V120h12v210M${x - 60} 130h160`} {...st} fill="none" strokeWidth="6" /><rect x={x + 70} y="130" width="14" height="40" fill="#f2b632" /></g>)}{Array.from({ length: 6 }, (_, i) => <rect key={i} x={640 + (i % 3) * 100} y={290 - Math.floor(i / 3) * 34} width="90" height="32" fill={["#e33", "#36c", "#f80", "#3a3", "#c3c", "#0aa"][i]} {...st} />)}</g>,
    station: <g><rect x="120" y="220" width="760" height="20" fill="#5a6070" {...st} />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={140 + i * 100} y="240" width="10" height="90" fill="#7a8090" />)}<rect x="440" y="160" width="120" height="60" fill="#e8e8f0" {...st} /><circle cx="500" cy="190" r="18" fill="#fff" {...st} /></g>,
    airport: <g><rect x="120" y="250" width="760" height="80" fill="#d8e4f0" {...st} /><path d="M120 250q380-60 760 0" fill="#b8c8d8" {...st} /><rect x="800" y="140" width="30" height="110" fill="#d8e4f0" {...st} /><rect x="780" y="120" width="70" height="26" fill="#9ad0e8" {...st} /></g>,
    factory: <g>{[0, 1, 2].map(i => <g key={i}><path d={`M${150 + i * 240} 330V230l60 30v-30l60 30v-30l60 30v100z`} fill="#a8a8b0" {...st} /><rect x={170 + i * 240} y="150" width="22" height="80" fill="#8a8a92" {...st} /><g className="smoke"><circle cx={181 + i * 240} cy={135} r={14} fill="#bbb8" /><circle cx={190 + i * 240} cy={110} r={20} fill="#bbb6" /></g></g>)}</g>,
    lab: <g>{tower(300, 140, 160, "#c8e0f0")}{tower(480, 120, 120, "#d8e8f8")}<path d="M660 330v-90q60-50 120 0v90z" fill="#e8f0f8" {...st} /><circle cx="720" cy="230" r="10" fill="#4af" /></g>,
    "lab-ice": <g><rect x="380" y="260" width="240" height="70" fill="#e86a3a" {...st} /><rect x="430" y="230" width="60" height="30" fill="#e86a3a" {...st} /><path d="M640 330V200" stroke="#666" strokeWidth="4" /><circle cx="640" cy="196" r="14" fill="#ddd" {...st} /></g>,
    mall: <g><rect x="200" y="210" width="600" height="120" fill="#f8e8f0" {...st} /><rect x="200" y="200" width="600" height="20" fill="#e83a5a" {...st} /><text x="500" y="250" textAnchor="middle" fontWeight="900" fontSize="26" fill="#e83a5a">PLAZA</text>{Array.from({ length: 5 }, (_, i) => <rect key={i} x={230 + i * 112} y="270" width="80" height="60" fill="#bfe6ff" {...st} />)}</g>,
    school: <g><rect x="320" y="240" width="360" height="90" fill="#f4d8a8" {...st} /><rect x="470" y="190" width="60" height="50" fill="#f4d8a8" {...st} /><circle cx="500" cy="214" r="14" fill="#fff" {...st} />{winRow(320, 240, 360, 90, 2)}</g>,
    garage: <g>{Array.from({ length: 6 }, (_, i) => <rect key={i} x={i * 170} y="120" width="40" height="210" fill="#6a6e78" {...st} />)}<rect x="0" y="100" width="1000" height="22" fill="#50545e" /></g>,
    tunnel: <g><path d="M0 120q500-140 1000 0V100H0z" fill="#3a4a5a" /><path d="M0 120q500-140 1000 0" stroke="#9ad7ff" strokeWidth="6" fill="none" opacity=".5" /></g>,
    domes: <g>{[250, 500, 760].map((x, i) => <path key={x} d={`M${x - 80 + i * 10} 330q${80 - i * 10}-${120 - i * 20} ${160 - i * 20} 0z`} fill="#d8e8f8" fillOpacity=".85" {...st} />)}</g>,
    museum: <g><rect x="250" y="230" width="500" height="100" fill="#efe6d6" {...st} /><path d="M230 230l270-70l270 70z" fill="#efe6d6" {...st} />{Array.from({ length: 9 }, (_, i) => <rect key={i} x={270 + i * 54} y="240" width="16" height="90" fill="#e2d8c4" />)}</g>,
    blackhole: <g><circle cx="500" cy="170" r="70" fill="#000" /><ellipse cx="500" cy="170" rx="150" ry="26" fill="none" stroke="#ff9a3a" strokeWidth="8" className="spin-slow" /><text x="500" y="178" textAnchor="middle" fontSize="18" fill="#ff9a3a" fontWeight="900">GDP</text></g>,
    shibuya: <g>{fillers(8, "tower", "#c8c0d8")}<rect x="380" y="140" width="240" height="70" fill="#111" {...st} /><rect x="390" y="150" width="220" height="50" fill="#3af" className="screen" /></g>,
    neon: <g>{fillers(9, "tower", "#3a3a6a")}{[200, 520, 760].map((x, i) => <rect key={x} x={x} y={150 + i * 20} width="140" height="60" fill={["#ff3ad0", "#3affd0", "#ffd03a"][i]} className="neon" />)}</g>,
    marina: <g>{[340, 460, 580].map(x => <rect key={x} x={x} y="150" width="60" height="180" fill="#d8e4f0" {...st} />)}<path d="M320 150h300l-10-16H330z" fill="#9ad0c0" {...st} /><rect x="0" y="310" width="1000" height="20" fill="#3aa0c8" /></g>,
    towers: <g>{fillers(10, "tower", "#a8b8d0")}</g>,
    shops: <g>{fillers(7, "house", "#f4c8a8")}</g>,
    houses: <g>{fillers(7, "house", "#f0e0c8")}{tree(80)}{tree(920)}</g>,
    huts: <g>{[160, 420, 760].map(x => <g key={x}><rect x={x} y="285" width="70" height="45" fill="#d8b888" {...st} /><path d={`M${x - 14} 285l49-36l49 36z`} fill="#c8a058" {...st} /></g>)}{palm(320)}{palm(640)}</g>,
    palms: <g>{[120, 300, 520, 700, 880].map(x => palm(x))}</g>,
    trees: <g>{[80, 230, 400, 560, 730, 890].map((x, i) => tree(x, i % 2 ? "#3c9a4a" : "#4aaa5a", 60 + (i % 3) * 20))}</g>,
    acacia: <g>{[180, 520, 820].map(x => <g key={x}><path d={`M${x} 330v-70`} stroke="#6a4a2a" strokeWidth="8" /><ellipse cx={x} cy="255" rx="70" ry="16" fill="#6a9a3a" {...st} /></g>)}</g>,
    pines: <g>{[80, 200, 330, 470, 610, 760, 900].map((x, i) => <path key={x} d={`M${x} ${250 - (i % 3) * 20}l-30 80h60z`} fill={s.far === "ice" || s.weather.includes("snow") ? "#5a8a6a" : "#2f6a3a"} {...st} />)}</g>,
    cacti: <g>{[160, 420, 760].map(x => <path key={x} d={`M${x} 330v-80q0-12 12 0v80M${x} 290h-16v-20M${x + 12} 280h16v-24`} stroke="#3a8a4a" strokeWidth="10" fill="none" strokeLinecap="round" />)}</g>,
    igloos: <g>{[220, 640].map(x => <g key={x}><path d={`M${x - 60} 330q60-100 120 0z`} fill="#f4faff" {...st} /><path d={`M${x - 14} 330q14-30 28 0z`} fill="#9ab" /></g>)}</g>,
    rockets: <g><path d="M500 330V160l20-40l20 40v170z" fill="#e8e8f0" {...st} /></g>,
  };
  return <g className={`mid mid-${s.mid}`}>{landmark[s.mid] || landmark.towers}{s.id === "chongqing" && phase > 0 && <g className="extra-floor"><rect x="0" y="200" width="1000" height="14" fill="#9c8f84" {...st} /><text x="900" y="194" fontSize="14" fill="#fff">18F</text></g>}</g>;
}

// ---------------- horizon composition ----------------
// The scene is split at a horizon: scenery (far + structures) stands ON the horizon, the
// battlefield is a perspective ground plane below it, and the four battle lanes are mapped
// onto that plane so every fighter stands on the ground (see BAND / laneCenter in war.ts).
export const HZ = 0.44;                     // horizon height (fraction of scene height)
export const BAND = { t: 0.332, h: 0.708 }; // war-space y 0..420 → scene fraction t + h·y/420
export const warYToScene = (y: number) => BAND.t + BAND.h * (y / W.height);
type GroundKind = "grass" | "sand" | "paved" | "stone" | "snow" | "metal" | "regolith" | "road";
export function groundKind(s: SceneDef): GroundKind {
  if (["siberia", "antarctica", "research"].includes(s.id)) return "snow";
  if (["iss", "controlcenter", "insidemap", "blackhole", "futurecity"].includes(s.id)) return "metal";
  if (["moonbase", "mars"].includes(s.id)) return "regolith";
  if (s.id === "tunnel") return "road";
  if (["andes", "iceland", "machu"].includes(s.id)) return "stone";
  const n = parseInt(s.ground.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (g > r + 6 && g > b + 6) return "grass";
  if (s.cat === "city" || s.cat === "civic" || s.cat === "town") return s.far === "sea" && s.cat === "town" ? "sand" : "paved";
  if (s.cat === "history") return "stone";
  if (s.cat === "special") return "paved";
  return "sand";
}

function Ground({ s, w, h, uid }: { s: SceneDef; w: number; h: number; uid: string }) {
  const hz = h * HZ, G = s.ground, kind = groundKind(s), r = rnd(hash(s.id) + 99);
  const yAt = (t: number) => hz + (h - hz) * t;          // t: 0 at horizon → 1 at the front edge
  const sc = (t: number) => 0.28 + 0.95 * t;              // perspective size factor
  const vp = { x: w / 2, y: hz - (h - hz) * 1.6 };        // vanishing point (above horizon)
  const els: React.ReactNode[] = [];
  // lane bands (alternating subtle tint) — boundaries are the real war lanes
  const bounds = [130, 220, 310].map(y => warYToScene(y) * h);
  const rows = [hz, ...bounds, h];
  const laneTint = kind === "grass" ? ["rgba(255,255,255,.07)", "rgba(0,0,0,.05)"] : kind === "metal" ? ["rgba(80,200,255,.05)", "rgba(0,0,0,.12)"] : ["rgba(255,255,255,.04)", "rgba(0,0,0,.045)"];
  rows.slice(0, -1).forEach((y0, i) => els.push(<rect key={"ln" + i} x="0" y={y0} width={w} height={rows[i + 1] - y0} fill={laneTint[i % 2]} />));
  const conv = (n: number, color: string, sw = 1) => { const out: React.ReactNode[] = []; for (let i = -n; i <= n * 2; i++) { const xb = (i / n) * w; const t0 = 0; const x0 = vp.x + (xb - vp.x) * ((hz - vp.y) / (h - vp.y)); out.push(<line key={"cv" + i} x1={x0} y1={yAt(t0)} x2={xb} y2={h} stroke={color} strokeWidth={sw} />); } return out; };
  const hlines = (n: number, color: string, sw = 1) => Array.from({ length: n }, (_, i) => { const t = Math.pow((i + 1) / n, 1.7); return <line key={"hl" + i} x1="0" x2={w} y1={yAt(t)} y2={yAt(t)} stroke={color} strokeWidth={sw * sc(t)} />; });
  const scatter = (n: number, fn: (x: number, y: number, k: number, i: number) => React.ReactNode, bias = 0.75) => Array.from({ length: n }, (_, i) => { const t = Math.pow(r(), bias); return fn(r() * w, yAt(t), sc(t), i); });
  switch (kind) {
    case "grass":
      els.push(...scatter(Math.round(w / 6), (x, y, k, i) => <path key={"g" + i} d={`M${x} ${y}l${-3 * k} ${-8 * k}M${x} ${y}l0 ${-10 * k}M${x} ${y}l${3 * k} ${-8 * k}`} stroke={shade(G, 0.68)} strokeWidth={1.6 * k} strokeLinecap="round" />));
      els.push(...scatter(Math.round(w / 40), (x, y, k, i) => <circle key={"f" + i} cx={x} cy={y - 4 * k} r={2.6 * k} fill={["#fff", "#ffe14d", "#ff8fb8", "#b48cff"][i % 4]} stroke="#0002" />, 0.9));
      break;
    case "sand":
      els.push(...scatter(Math.round(w / 14), (x, y, k, i) => <path key={"rp" + i} d={`M${x - 22 * k} ${y}q${11 * k} ${-5 * k} ${22 * k} 0t${22 * k} 0`} stroke={shade(G, 0.84)} strokeWidth={1.4 * k} fill="none" strokeLinecap="round" />, 0.8));
      els.push(...scatter(Math.round(w / 60), (x, y, k, i) => <ellipse key={"pb" + i} cx={x} cy={y} rx={4 * k} ry={2.4 * k} fill={i % 3 ? shade(G, 0.78) : "#fff7ec"} />, 0.9));
      if (s.far === "sea") els.push(<rect key="wet" x="0" y={hz} width={w} height={(h - hz) * 0.07} fill={shade(G, 0.86)} />,
        <path key="foam" className="foam" d={`M0 ${hz + 3}` + Array.from({ length: Math.ceil(w / 60) + 1 }, (_, i) => `q15 ${i % 2 ? 4 : -4} 30 0t30 0`).join("")} stroke="#fff" strokeWidth="3" fill="none" opacity=".85" />);
      break;
    case "paved": {
      els.push(<rect key="walk" x="0" y={hz} width={w} height={(h - hz) * 0.085} fill={shade(G, 1.12)} />, <rect key="curb" x="0" y={hz + (h - hz) * 0.085} width={w} height={3} fill={shade(G, 0.7)} />);
      els.push(...hlines(9, "rgba(0,0,0,.09)"), ...conv(9, "rgba(0,0,0,.07)"));
      bounds.forEach((y, i) => { const t = (y - hz) / (h - hz), k = sc(t); els.push(<line key={"dash" + i} x1="0" x2={w} y1={y} y2={y} stroke={i === 1 ? "#ffd94a" : "#ffffff"} strokeOpacity=".55" strokeWidth={3 * k} strokeDasharray={`${28 * k} ${22 * k}`} />); });
      break; }
    case "road":
      els.push(<rect key="asph" x="0" y={hz} width={w} height={h - hz} fill="#2d3238" opacity=".85" />);
      bounds.forEach((y, i) => { const k = sc((y - hz) / (h - hz)); els.push(<line key={"rd" + i} x1="0" x2={w} y1={y} y2={y} stroke="#ffd94a" strokeOpacity=".7" strokeWidth={3 * k} strokeDasharray={`${30 * k} ${24 * k}`} />); });
      els.push(<rect key="glow" x="0" y={hz} width={w} height="4" fill="#9ad7ff" opacity=".6" />);
      break;
    case "stone": {
      let t = 0.02, row = 0;
      while (t < 1) { const dt = 0.035 + 0.09 * t, k = sc(t); let x = -r() * 80 * k; const y0 = yAt(t), y1 = yAt(Math.min(1.02, t + dt));
        while (x < w) { const sw = (55 + r() * 60) * k; els.push(<rect key={`st${row}-${Math.round(x)}`} x={x + 2 * k} y={y0 + 1.5 * k} width={sw - 4 * k} height={y1 - y0 - 3 * k} rx={5 * k} fill={shade(G, 0.9 + r() * 0.16)} stroke={shade(G, 0.72)} strokeWidth={k} />); x += sw; }
        t += dt; row++; }
      break; }
    case "snow":
      els.push(...scatter(Math.round(w / 70), (x, y, k, i) => <ellipse key={"dr" + i} cx={x} cy={y} rx={60 * k} ry={8 * k} fill="rgba(120,160,220,.16)" />, 0.9));
      els.push(...scatter(Math.round(w / 9), (x, y, k, i) => <circle key={"sp" + i} cx={x} cy={y} r={1.3 * k} fill="#fff" className={i % 5 ? "" : "sparkle"} />, 0.7));
      break;
    case "metal":
      els.push(...hlines(12, "rgba(90,210,255,.35)"), ...conv(12, "rgba(90,210,255,.28)"), <rect key="hzg" x="0" y={hz - 1} width={w} height="3" fill="#7fe3ff" opacity=".8" />);
      break;
    case "regolith":
      els.push(...scatter(Math.round(w / 45), (x, y, k, i) => <g key={"cr" + i}><ellipse cx={x} cy={y} rx={26 * k} ry={7 * k} fill={shade(G, 0.78)} /><path d={`M${x - 26 * k} ${y}a${26 * k} ${7 * k} 0 0 0 ${52 * k} 0`} stroke={shade(G, 1.2)} strokeWidth={1.5 * k} fill="none" /></g>, 0.85));
      els.push(...scatter(Math.round(w / 25), (x, y, k, i) => <circle key={"rk" + i} cx={x} cy={y} r={2.5 * k} fill={shade(G, 0.7)} />));
      break;
  }
  return <g className={`ground g-${kind}`}>
    <defs><linearGradient id={uid + "gg"} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={shade(G, 1.1)} /><stop offset="1" stopColor={shade(G, 0.84)} /></linearGradient>
      <linearGradient id={uid + "gh"} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
    <rect x="0" y={hz} width={w} height={h - hz} fill={`url(#${uid}gg)`} />
    {els}
    <rect x="0" y={hz} width={w} height={(h - hz) * 0.14} fill={`url(#${uid}gh)`} />
    <rect x="0" y={hz} width={w} height="3" fill="#000" opacity=".16" />
  </g>;
}

/** Far scenery + structures standing on the horizon, plus the ground plane. Sized in real pixels.
 *  Each scrolling strip is its own HTML layer animated with a composited transform (cheap). */
function Backdrop({ s, dark, phase, w, h, anim, par }: { s: SceneDef; dark: boolean; phase: number; w: number; h: number; anim: boolean; par: number[] }) {
  const uid = useId().replace(/:/g, "");
  const hz = h * HZ, k = hz / 290, ty = hz - 330 * k, tw = 1000 * k;
  const nFar = Math.ceil((w + tw) / (2000 * k)) + 1, nMid = Math.ceil((w + tw) / tw) + 1;
  const drift = (p: number, width: number): React.CSSProperties => ({ width, ...(anim && p > 0 ? { ["--tw" as any]: `${tw}px`, animationDuration: `${((40 / p) * (tw / Math.max(1, w))).toFixed(2)}s` } : { animation: "none" }) });
  const far = useMemo(() => <Far s={s} dark={dark} />, [s.id, dark]);
  const strip = (cls: string, id: string, node: React.ReactNode, n: number, step: number, p: number) => {
    const sw = Math.ceil(n * step * k);
    return <div className={`bg-strip ${cls}`} style={drift(p, sw)}><svg width={sw} height={h} viewBox={`0 0 ${sw} ${h}`}>
      <defs><g id={uid + id}>{node}</g></defs>
      <g transform={`translate(0 ${ty}) scale(${k})`}>{Array.from({ length: n }, (_, i) => <use key={i} href={`#${uid}${id}`} x={i * step} />)}</g></svg></div>;
  };
  return <div className="backdrop">
    {strip("far", "f", far, nFar, 2000, par[1])}
    {strip("midg", "m", <Mid s={s} dark={dark} phase={phase} />, nMid, 1000, par[2])}
    <svg className="ground-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`}><Ground s={s} w={w} h={h} uid={uid} /></svg>
  </div>;
}

// ---------------- layer 4/6: moving life ----------------
function Movers({ s, q, war, info, flee }: { s: SceneDef; q: Quality; war: War | null; info?: { gdp: string; rank: number; name: string }; flee: boolean }) {
  const props = q === "low" ? s.props.slice(0, 1) : q === "med" ? s.props.slice(0, 3) : s.props;
  const red = war?.env && war.env.mech === "traffic" && war.t < (war.env.until.traffic || 0);
  const hype = war?.env?.hype || 0;
  const geyser = war?.env && (war.env.mech === "geothermal" || war.env.mech === "fountain") && war.t < (war.env.until[war.env.mech] || 0);
  const el: Record<Prop, React.ReactNode> = {
    cars: <div className={`mv car ${red ? "stop" : ""}`}><svg viewBox="0 0 60 30" width="60"><rect x="4" y="8" width="52" height="14" rx="5" fill="#e33" stroke="#222" strokeWidth="2" /><circle cx="16" cy="24" r="5" fill="#222" /><circle cx="44" cy="24" r="5" fill="#222" /></svg></div>,
    walkers: <div className={`mv walkers ${flee ? "flee" : ""}`}>{[0, 1, 2].map(i => <svg key={i} viewBox="0 0 20 40" width="16" style={{ animationDelay: `${i * 0.3}s` }}><circle cx="10" cy="7" r="6" fill={["#f6c", "#6cf", "#fc6"][i]} stroke="#222" strokeWidth="1.5" /><path d="M10 13v14M10 27l-6 10M10 27l6 10M10 17l-7 6M10 17l7 6" stroke="#222" strokeWidth="2.5" /></svg>)}</div>,
    birds: <div className="mv birds">{[0, 1, 2].map(i => <svg key={i} viewBox="0 0 30 12" width="22"><path d="M0 8q8-8 15 2q7-10 15-2" stroke="#223" strokeWidth="2.5" fill="none" /></svg>)}</div>,
    sheep: <div className="mv sheep"><svg viewBox="0 0 40 30" width="38"><ellipse cx="20" cy="16" rx="15" ry="10" fill="#fff" stroke="#333" strokeWidth="2" /><circle cx="34" cy="13" r="5" fill="#333" /><path d="M10 25v4M28 25v4" stroke="#333" strokeWidth="3" /></svg></div>,
    windmill: <div className="fx windmill"><svg viewBox="0 0 60 90" width="60"><path d="M26 90l4-55l4 55z" fill="#eee" stroke="#555" /><g className="blades" style={{ transformOrigin: "30px 35px" }}>{[0, 90, 180, 270].map(a => <rect key={a} x="28" y="5" width="4" height="30" fill="#ddd" stroke="#555" transform={`rotate(${a} 30 35)`} />)}</g></svg></div>,
    waves: <div className="fx waves" />,
    crabs: <div className="mv crab"><svg viewBox="0 0 40 24" width="30"><ellipse cx="20" cy="14" rx="12" ry="7" fill="#e84a3a" stroke="#222" strokeWidth="2" /><path d="M6 10l-5-6M34 10l5-6" stroke="#e84a3a" strokeWidth="3" /></svg></div>,
    boats: <div className="mv boat"><svg viewBox="0 0 70 40" width="64"><path d="M5 28h60l-10 10H15z" fill="#8a5a2a" stroke="#222" strokeWidth="2" /><path d="M35 28V4l20 20z" fill="#fff" stroke="#222" strokeWidth="2" /></svg></div>,
    train: <div className="mv train-bg"><svg viewBox="0 0 240 30" width="240"><rect x="0" y="4" width="236" height="20" rx="8" fill="#f4f4f4" stroke="#222" strokeWidth="2" /><rect x="8" y="8" width="210" height="6" fill="#2a74c9" /></svg></div>,
    fountain: <div className={`fx fountain ${geyser ? "on" : ""}`}><svg viewBox="0 0 80 60" width="80"><ellipse cx="40" cy="52" rx="36" ry="7" fill="#9ad7ff" stroke="#357" strokeWidth="2" /><path className="jet" d="M40 50V12M40 14q-14 6-20 30M40 14q14 6 20 30" stroke="#bfe9ff" strokeWidth="4" fill="none" /></svg></div>,
    pigeons: <div className="mv pigeons">{[0, 1].map(i => <svg key={i} viewBox="0 0 24 18" width="18"><ellipse cx="12" cy="11" rx="8" ry="5" fill="#9aa" stroke="#333" /><circle cx="19" cy="7" r="3" fill="#9aa" stroke="#333" /></svg>)}</div>,
    billboard: <div className="fx billboard"><div className="bb-screen">{info ? `${info.name} GDP ${info.gdp} · #${info.rank}` : "GDP WARS"}</div></div>,
    caravan: <div className="mv caravan"><svg viewBox="0 0 80 40" width="70"><ellipse cx="30" cy="22" rx="18" ry="9" fill="#d9a066" stroke="#333" strokeWidth="2" /><path d="M26 13q4-10 8 0" fill="#d9a066" stroke="#333" /><rect x="48" y="10" width="22" height="14" fill="#5c8a3a" stroke="#333" /><path d="M18 30v8M40 30v8" stroke="#333" strokeWidth="3" /></svg></div>,
    banners: <div className="fx banners">{[0, 1, 2, 3].map(i => <i key={i} style={{ background: ["#c0392b", "#f1c40f", "#2980b9", "#27ae60"][i] }} />)}</div>,
    penguins: <div className="mv penguins">{[0, 1, 2, 3].map(i => <svg key={i} viewBox="0 0 20 30" width="16"><ellipse cx="10" cy="17" rx="8" ry="12" fill="#222" /><ellipse cx="10" cy="19" rx="5" ry="8" fill="#fff" /><path d="M8 7l2 3l2-3" fill="#f90" /></svg>)}</div>,
    drones: <div className="mv drones">{[0, 1].map(i => <svg key={i} viewBox="0 0 40 16" width="30"><rect x="12" y="6" width="16" height="7" fill="#4aa3df" stroke="#222" /><path d="M2 4h14M24 4h14" stroke="#222" strokeWidth="2" /></svg>)}</div>,
    lanterns: <div className="fx lanterns">{[0, 1, 2, 3, 4].map(i => <i key={i} />)}</div>,
    zebras: <div className="mv zebra"><svg viewBox="0 0 50 34" width="46"><ellipse cx="22" cy="16" rx="16" ry="8" fill="#fff" stroke="#222" strokeWidth="2" />{[12, 18, 24, 30].map(x => <path key={x} d={`M${x} 9v14`} stroke="#222" strokeWidth="3" />)}<path d="M36 12l8-8" stroke="#222" strokeWidth="6" /><path d="M12 24v9M30 24v9" stroke="#222" strokeWidth="3" /></svg></div>,
    camels: <div className="mv camel"><svg viewBox="0 0 60 40" width="54"><path d="M8 22q6-14 14 0q6-14 14 0h10l6-12" fill="#d8a860" stroke="#333" strokeWidth="2" /><path d="M14 22v14M40 22v14" stroke="#333" strokeWidth="3" /></svg></div>,
    cranes: <div className="fx crane"><svg viewBox="0 0 120 120" width="110"><path d="M20 120V10h6v110M10 14h100" stroke="#e8a020" strokeWidth="6" fill="none" /><g className="hook"><path d="M90 14v40" stroke="#333" strokeWidth="2" /><rect x="76" y="54" width="28" height="14" fill="#36c" stroke="#222" /></g></svg></div>,
    planes: <div className="mv plane"><svg viewBox="0 0 80 30" width="70"><path d="M5 16h64l8-6v12l-8-6M30 16l-10-12h8l16 12M30 16l-10 12h8l16-12" fill="#eef" stroke="#334" strokeWidth="2" /></svg></div>,
    screens: <div className="fx ticker"><div>{info ? `▲ ${info.name} ${info.gdp}  ·  #${info.rank}  ·  ` : ""}GDP ▲ 2.4%  ·  TARIFF ▼ 0.3%  ·  WANDA ▲ 404%  ·  {info ? `${info.name} ▲ ` : ""}</div></div>,
    trafficlight: <div className={`fx tlight ${red ? "red" : ""}`}><i /><i /><i /></div>,
    trash: <div className="fx trash" />,
    carts: <div className="mv cart"><svg viewBox="0 0 40 30" width="34"><path d="M2 4h6l6 16h20l4-12H10" stroke="#333" strokeWidth="2.5" fill="none" /><circle cx="16" cy="25" r="3" fill="#333" /><circle cx="30" cy="25" r="3" fill="#333" /></svg></div>,
    gondolas: <div className="mv gondola"><svg viewBox="0 0 80 30" width="74"><path d="M2 18q38 14 76-6q-10 16-36 16q-30 0-40-10z" fill="#222" /><path d="M58 4v14" stroke="#7a4a2a" strokeWidth="3" /></svg></div>,
    racecars: <div className="mv racecar"><svg viewBox="0 0 70 24" width="64"><path d="M4 16h60l-6-8H34l-6-6H16l-4 6H4z" fill="#e31" stroke="#222" strokeWidth="2" /><circle cx="16" cy="18" r="5" fill="#222" /><circle cx="52" cy="18" r="5" fill="#222" /></svg></div>,
    fish: <div className="mv fish">{[0, 1, 2].map(i => <svg key={i} viewBox="0 0 30 16" width="22"><path d="M2 8q10-10 20 0q-10 10-20 0zM22 8l7-6v12z" fill={["#ff9a3a", "#3ad", "#fd3"][i]} /></svg>)}</div>,
    satellites: <div className="mv sat"><svg viewBox="0 0 60 24" width="54"><rect x="24" y="8" width="12" height="8" fill="#ccc" stroke="#333" /><rect x="2" y="6" width="20" height="12" fill="#36c" stroke="#333" /><rect x="38" y="6" width="20" height="12" fill="#36c" stroke="#333" /></svg></div>,
    balloons: <div className="mv balloons">{[0, 1, 2].map(i => <svg key={i} viewBox="0 0 20 40" width="16"><ellipse cx="10" cy="10" rx="8" ry="10" fill={["#f45", "#4cf", "#fd3"][i]} /><path d="M10 20v18" stroke="#555" /></svg>)}</div>,
    crowd: <div className={`fx crowd ${hype > 8 ? "cheer" : ""}`}>{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ background: ["#f6c", "#6cf", "#fc6", "#9f6", "#f96"][i % 5], animationDelay: `${(i % 6) * 0.1}s` }} />)}</div>,
    llamas: <div className="mv llama"><svg viewBox="0 0 40 44" width="34"><path d="M8 26h20l4-20h4l-2 22v14M10 26v16M24 26v16" stroke="#7a5a3a" strokeWidth="5" fill="none" strokeLinecap="round" /></svg></div>,
    fireflies: <div className="fx fireflies">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${20 + (i * 23) % 50}%`, animationDelay: `${i * 0.3}s` }} />)}</div>,
    geysers: <div className={`fx geyser ${geyser ? "on" : ""}`}><i /></div>,
    steam: <div className="fx steam"><i /><i /></div>,
    robots: <div className="mv robot"><svg viewBox="0 0 30 40" width="26"><rect x="5" y="10" width="20" height="18" fill="#b8c6d6" stroke="#333" strokeWidth="2" /><rect x="9" y="2" width="12" height="8" fill="#dfe8f2" stroke="#333" /><path d="M10 28v10M20 28v10" stroke="#333" strokeWidth="3" /></svg></div>,
  };
  return <div className="movers">{props.map(p => <div key={p} className={`prop p-${p}`}>{el[p]}</div>)}</div>;
}

// ---------------- weather particles (one canvas) ----------------
function WeatherFX({ w, q, flashAt }: { w: Weather; q: Quality; flashAt: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (q === "low" || !["rain", "storm", "snow", "sand"].includes(w)) return;
    const c = cv.current!; const ctx = c.getContext("2d")!; const n = (w === "snow" ? 90 : w === "sand" ? 70 : 140) * (q === "med" ? 0.5 : 1);
    const ps = Array.from({ length: n }, () => ({ x: Math.random() * 1000, y: Math.random() * 420, v: 0.5 + Math.random() }));
    let raf = 0;
    const loop = () => {
      c.width = 1000; c.height = 420; ctx.clearRect(0, 0, 1000, 420);
      for (const p of ps) {
        if (w === "snow") { p.y += p.v * 1.2; p.x += Math.sin(p.y / 30) * 0.6; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x, p.y, 2 + p.v, 0, 7); ctx.fill(); }
        else if (w === "sand") { p.x += 6 * p.v; p.y += 0.6; ctx.strokeStyle = "rgba(230,190,120,.55)"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 18, p.y - 1); ctx.stroke(); }
        else { p.y += 11 * p.v; p.x -= 2; ctx.strokeStyle = "rgba(200,225,255,.6)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3, p.y - 12); ctx.stroke(); }
        if (p.y > 425) { p.y = -10; p.x = Math.random() * 1000; } if (p.x > 1010) p.x = -10; if (p.x < -10) p.x = 1000;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [w, q]);
  const flash = w === "storm" && performance.now() - flashAt < 260;
  return <>
    <canvas ref={cv} className="weather-canvas" />
    {w === "fog" && <div className="fog" />}
    {w === "aurora" && q !== "low" && <div className="aurora" />}
    {flash && <div className="lightning" />}
  </>;
}

// ---------------- the scene ----------------
export interface SceneProps { sceneId: string; weather: Weather; war?: War | null; quality: Quality; shake?: boolean; destruction?: boolean; info?: { gdp: string; rank: number; name: string }; viewMode?: boolean; onEgg?: (id: string) => void; eggsFound?: string[]; children?: React.ReactNode; bossName?: string }
export function SceneView({ sceneId, weather, war, quality, shake = true, destruction = true, info, viewMode, onEgg, eggsFound = [], children, bossName }: SceneProps) {
  const { lang } = useLang();
  const s = SCENE[sceneId] || SCENE.pacific;
  const dark = isDark(weather, s);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const upd = () => { const b = el.getBoundingClientRect(); setSize(o => (Math.abs(o.w - b.width) < 1 && Math.abs(o.h - b.height) < 1 ? o : { w: Math.round(b.width), h: Math.round(b.height) })); };
    upd(); const ro = new ResizeObserver(upd); ro.observe(el); return () => ro.disconnect();
  }, []);
  const st = useRef({ war: null as War | null, idx: 0, bumps: 0, shakeAt: 0, flashAt: 0, phase: 0, phaseAt: 0, egg: null as string | null, eggX: 0, trainAt: 0 });
  const r = st.current;
  if (war && r.war !== war) { r.war = war; r.idx = war.evBase; r.bumps = 0; r.phase = 0; r.egg = null;
    const eggs = s.eggs.filter(e => !eggsFound.includes(e.id)); if (eggs.length && Math.random() < 0.08) { r.egg = eggs[Math.floor(Math.random() * eggs.length)].id; r.eggX = 15 + Math.random() * 60; } }
  if (war) for (; r.idx < war.evBase + war.ev.length; r.idx++) {
    const e = war.ev[r.idx - war.evBase]; if (!e) continue;
    if (e.k === "hit" && (e.crit || e.skill)) { r.bumps++; if (e.dmg > 0 && (e.skill || e.crit) && Math.random() < 0.12) r.shakeAt = performance.now(); }
    if (e.k === "phase") { r.phase = e.phase; r.phaseAt = performance.now(); r.shakeAt = performance.now(); if (s.id === "tokyorail" || s.props.includes("train")) r.trainAt = performance.now(); }
    if (e.k === "env" && (e as any).what === "lightningStrike") r.flashAt = performance.now();
  }
  const now = performance.now();
  const shaking = shake && now - r.shakeAt < 260;
  const par = s.parallax || DEFAULT_PARALLAX;
  const anim = quality !== "low";

  const boss = war?.boss && !war.boss.dead ? war.boss : null;
  const intro = boss && war!.t < 2.4;
  const tilt = destruction && r.bumps > 25;
  const env = war?.env;
  return (
    <div ref={box} className={`scene s-${s.id} cat-${s.cat} w-${weather} ${dark ? "dark" : ""} q-${quality} phase-${r.phase} ${shaking ? "shaking" : ""} ${tilt ? "tilted" : ""} ${viewMode ? "view-mode" : ""} ${boss ? "boss-on" : ""}`}
      style={{ background: `linear-gradient(${s.sky[0]}, ${s.sky[1]})` }} data-scene={s.id}>
      {/* layer 1: sky */}
      <div className="layer l1 sky">
        {dark ? <><div className="moon" />{quality !== "low" && <div className="stars" />}</> : weather === "sunset" ? <div className="sun set" /> : weather !== "rain" && weather !== "storm" && weather !== "fog" && s.cat !== "special" && <div className="sun" />}
        {quality !== "low" && !["stars", "earth", "planet"].includes(s.far) && <div className="clouds" style={{ animationDuration: `${Math.round(40 / par[0])}s` }}><i /><i /><i /></div>}
      </div>
      <div className="layer l2 back">{size.w > 0 && <Backdrop s={s} dark={dark} phase={r.phase} w={size.w} h={size.h} anim={anim} par={par} />}</div>
      {/* layer 4: moving background objects (kept behind the fighters) */}
      {quality !== "low" && <div className="layer l4"><Movers s={s} q={quality} war={war || null} info={info} flee={!!boss} /></div>}
      {now - r.trainAt < 1600 && <div className="phase-train" />}
      {/* layer 5: the battle */}
      <div className="layer l5 battle-area">{children}</div>
      {/* layer 6: foreground + weather */}
      <div className="layer l6 fore"><div className="fore-strip" style={{ background: shade(s.ground, 0.7) }} /><WeatherFX w={weather} q={quality} flashAt={r.flashAt} /></div>
      {dark && <div className="night-tint" />}{weather === "sunset" && <div className="sunset-tint" />}
      {boss && <div className={`boss-lights phase-${war!.phase}`} />}
      {intro && <div className="boss-intro"><div className="siren">⚠ BOSS ⚠</div><div className="silhouette">{bossName}</div></div>}
      {r.egg && onEgg && !eggsFound.includes(r.egg) && <button className="egg" style={{ left: `${r.eggX}%` }} onClick={() => { onEgg(r.egg!); r.egg = null; }} title="?">{eggIcon(r.egg)}</button>}
      {!viewMode && env && <EnvHUD war={war!} />}
      {!viewMode && <div className="scene-tag"><b>{T(s.name, lang)}</b>{s.era && <small>{T(s.era, lang)}</small>}<span>{WEATHER[weather].icon} {T(WEATHER[weather].name, lang)}</span></div>}
    </div>
  );
}
const eggIcon = (id: string) => ({ shades: "🕶️", sandcastle: "🏰", turtle: "🐢", sheep: "🐑", sheep2: "🐑", bread: "🍞", mall2: "🏬", floor18: "🪧", ticker: "📈", cheerlie: "📣", queue: "🐧", floatmall: "🛸", mall3: "🛗" } as Record<string, string>)[id] || "✨";

// ---------------- environment HUD ----------------
const ENV_LABEL: Record<string, [string, string]> = {
  wind: ["风向即将改变", "Wind shifting"], windShift: ["风向改变", "Wind changed"], fountain: ["喷泉启动", "Fountain on"], geothermal: ["地热喷发", "Vents open"], tide: ["涨潮", "Tide rising"],
  shop: ["商店即将开张", "Shop opening"], shopOpen: ["商店开张", "Shop open"], machine: ["机械充能", "Machine charging"], machineReady: ["机械就绪！点击", "Machine ready! Tap"], machineFired: ["冲压！", "PRESS!"],
  containers: ["集装箱吊装", "Container incoming"], containerDrop: ["补给集装箱", "Container"], supply: ["补给空投", "Crate incoming"], supplyDrop: ["补给到达", "Crate"], bills: ["新议案", "New bills"], billPassed: ["议案通过", "Bill passed"], billAbstain: ["弃权", "Abstained"], billEnd: ["议案到期", "Bill expired"],
  civPerformance: ["文明演出", "Civilisation performance"], rails: ["列车接近！", "Train approaching!"], train: ["列车通过", "Train"], gondola: ["贡多拉接送", "Gondola"], market: ["市场异动", "Market moving"], bull: ["牛市", "Bull market"], bear: ["熊市", "Bear market"],
  landmark: ["地标升起", "Landmark rising"], landmarkRise: ["地标塔", "Landmark tower"], penguin: ["企鹅助手", "Penguin helper"], sandstorm: ["沙尘暴来袭", "Sandstorm"], traffic: ["红灯将亮", "Light turning red"], redLight: ["红灯：全体停下", "Red light: everyone stops"],
  darkness: ["引力增强", "Gravity rising"], gravity: ["黑洞引力", "Gravity pull"], lightning: ["落雷预警", "Lightning warning"], lightningStrike: ["落雷", "Lightning"], bought: ["购买", "Bought"],
};
function EnvHUD({ war }: { war: War }) {
  const { lang } = useLang(); const env = war.env!; const m = MECHS[env.mech]; const w = WEATHER[env.weather];
  const recent = war.ev.slice(-30).filter(e => e.k === "env" && war.t - e.t < 2.2) as any[];
  const warn = recent.filter(e => e.warn).slice(-1)[0];
  const last = recent.filter(e => !e.warn).slice(-1)[0];
  const lane = env.mech === "rails" && env.trainLane >= 0 ? env.trainLane : -1;
  return <div className="env-hud">
    <div className="env-chips">
      <span className="chip" title={T(m.desc, lang)}>🗺 {T(m.name, lang)}</span>
      {env.weather !== "clear" && env.weather !== "cloudy" && <span className="chip" title={T(w.desc, lang)}>{w.icon} {T(w.name, lang)}: {T(w.desc, lang)}</span>}
      {env.mech === "wind" && <span className="chip">{env.windDir > 0 ? "➡️" : "⬅️"} {lang === "zh" ? (env.windDir > 0 ? "顺风" : "逆风") : (env.windDir > 0 ? "Tailwind" : "Headwind")}</span>}
      {env.mech === "arena" && <span className="chip">🔥 {lang === "zh" ? "热度" : "Hype"} {env.hype}</span>}
      {env.market && <span className="chip">{env.market === "bull" ? "🐂" : "🐻"} {ENV_LABEL[env.market][lang === "zh" ? 0 : 1]}</span>}
      {env.mech === "shop" && <span className="chip">🪙 {env.coins}</span>}
      {env.activeBill && <span className="chip">📜 {T(BILLS.find(b => b.id === env.activeBill!.id)!.name, lang)} {Math.ceil(env.activeBill.until - war.t)}s</span>}
    </div>
    {warn && <div className="env-warn">⚠ {T(ENV_LABEL[warn.what] || [warn.what, warn.what], lang)} {warn.until ? `${Math.max(0, warn.until - war.t).toFixed(1)}s` : ""}</div>}
    {last && !warn && ENV_LABEL[last.what] && <div className="env-note">{T(ENV_LABEL[last.what], lang)}</div>}
    {lane >= 0 && <div className="lane-warn rail" style={{ top: `${warYToScene(laneCenter(lane) - (W.height - 60) / LANES / 2) * 100}%`, height: `${BAND.h * ((W.height - 60) / LANES / W.height) * 100}%` }} />}
    {env.machineReady && <button className="gbtn primary env-machine" onClick={() => env.useMachine(war)}>🏭 {lang === "zh" ? "启动冲压机" : "Fire the press"}</button>}
    {env.shopOpen && <div className="env-shop">{SHOP_ITEMS.map(it => <button key={it.id} className="gbtn small" disabled={env.coins < it.cost} onClick={() => env.buy(war, it.id)} title={T(it.desc, lang)}>{T(it.name, lang)} 🪙{it.cost}</button>)}</div>}
    {env.bills && <div className="env-bills"><b>{lang === "zh" ? "议案表决" : "Vote"} {Math.max(0, env.billsUntil - war.t).toFixed(0)}s</b>
      {env.bills.map(b => <button key={b.id} className="bill" onClick={() => env.chooseBill(war, b.id)}><b>{T(b.name, lang)}</b><span className="pro">＋ {T(b.pro, lang)}</span><span className="con">－ {T(b.con, lang)}</span></button>)}
      <button className="gbtn small" onClick={() => env.chooseBill(war, null)}>{lang === "zh" ? "弃权" : "Abstain"}</button>
      <small>{lang === "zh" ? "虚构议案，与现实政治无关" : "Fictional bills, no real-world politics"}</small></div>}
  </div>;
}

function ThumbArt({ s }: { s: SceneDef }) {
  const uid = useId().replace(/:/g, ""); const h = 420, hz = h * HZ, k = hz / 290, ty = hz - 330 * k;
  return <svg viewBox="0 0 1000 420" preserveAspectRatio="xMidYMid slice"><g transform={`translate(0 ${ty}) scale(${k})`}><Far s={s} dark={false} /><Mid s={s} dark={false} phase={0} /><g transform="translate(1000 0)"><Mid s={s} dark={false} phase={0} /></g></g><Ground s={s} w={1000} h={h} uid={uid} /></svg>;
}
/** Static thumbnail for the codex / chapter map. */
export function SceneThumb({ sceneId, locked }: { sceneId: string; locked?: boolean }) {
  const s = SCENE[sceneId];
  return <div className={`scene-thumb ${locked ? "locked" : ""}`} style={{ background: `linear-gradient(${s.sky[0]}, ${s.sky[1]})` }}>
    <ThumbArt s={s} />
    {locked && <span>🔒</span>}
  </div>;
}
