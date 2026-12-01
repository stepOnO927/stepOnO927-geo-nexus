import React, { useMemo } from "react";
import { flagUrl, BY_ID } from "../../core/data";
import type { AnimStyle } from "../content";

export type Pose = "idle" | "walk" | "attack" | "dodge" | "hit" | "dead" | "victory" | "dance" | "skill" | "taunt" | "cry" | "count" | "peek" | "flag" | "wave" | "block" | "counter" | "stun" | "run" | "raise" | "charge";
type Expr = "smile" | "open" | "ouch" | "dead" | "grin" | "angry" | "sad" | "smug";
const EXPR: Record<Pose, Expr> = { idle: "smile", walk: "smile", attack: "open", dodge: "smug", hit: "ouch", dead: "dead", victory: "grin", dance: "grin", skill: "angry", taunt: "smug", cry: "sad", count: "grin", peek: "smug", flag: "sad", wave: "grin", block: "angry", counter: "open", stun: "dead", run: "open", raise: "angry", charge: "angry" };

function bbox(path: string) {
  const nums = path.match(/-?\d+(\.\d+)?/g)?.map(Number) || [0, 0, 100, 100];
  let x0 = 100, x1 = 0, y0 = 100, y1 = 0;
  for (let i = 0; i < nums.length - 1; i += 2) { x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]); y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]); }
  return { x0, x1, y0, y1 };
}

function Face({ x, y, r, expr, angry }: { x: number; y: number; r: number; expr: Expr; angry?: boolean }) {
  const s = Math.max(5, Math.min(14, r * 0.7));
  const ex = s * 0.75, ey = -s * 0.15;
  const eye = (dx: number) => expr === "dead"
    ? <g key={dx} stroke="#111" strokeWidth={s * 0.18} strokeLinecap="round"><path d={`M${x + dx - s * 0.3} ${y + ey - s * 0.3}l${s * 0.6} ${s * 0.6}M${x + dx + s * 0.3} ${y + ey - s * 0.3}l${-s * 0.6} ${s * 0.6}`} /></g>
    : <g key={dx}><ellipse cx={x + dx} cy={y + ey} rx={s * 0.42} ry={s * (expr === "smug" ? 0.25 : 0.5)} fill="#fff" stroke="#111" strokeWidth={s * 0.1} />
      <circle className="pupil" cx={x + dx + s * 0.08} cy={y + ey + s * 0.05} r={s * 0.2} fill="#111" />
      {expr === "sad" && <path d={`M${x + dx - s * 0.1} ${y + ey + s * 0.5}q0 ${s * 0.5} ${s * 0.1} ${s * 0.6}`} stroke="#4bb8ff" strokeWidth={s * 0.18} fill="none" className="tear" />}</g>;
  const mouths: Record<Expr, string> = {
    smile: `M${x - s * 0.45} ${y + s * 0.55}q${s * 0.45} ${s * 0.45} ${s * 0.9} 0`,
    grin: `M${x - s * 0.6} ${y + s * 0.45}q${s * 0.6} ${s * 0.9} ${s * 1.2} 0z`,
    open: `M${x - s * 0.3} ${y + s * 0.5}a${s * 0.3} ${s * 0.32} 0 1 0 ${s * 0.6} 0a${s * 0.3} ${s * 0.32} 0 1 0 ${-s * 0.6} 0`,
    ouch: `M${x - s * 0.4} ${y + s * 0.75}q${s * 0.4} ${-s * 0.4} ${s * 0.8} 0`,
    dead: `M${x - s * 0.4} ${y + s * 0.65}h${s * 0.8}`,
    angry: `M${x - s * 0.45} ${y + s * 0.75}q${s * 0.45} ${-s * 0.25} ${s * 0.9} 0`,
    sad: `M${x - s * 0.4} ${y + s * 0.8}q${s * 0.4} ${-s * 0.35} ${s * 0.8} 0`,
    smug: `M${x - s * 0.45} ${y + s * 0.6}q${s * 0.6} ${s * 0.25} ${s * 0.9} ${-s * 0.15}`,
  };
  const fill = expr === "grin" || expr === "open" ? "#7a1020" : "none";
  return (
    <g className="face">
      {eye(-ex)}{eye(ex)}
      {(angry || expr === "angry") && <path d={`M${x - ex - s * 0.4} ${y + ey - s * 0.75}l${s * 0.7} ${s * 0.3}M${x + ex + s * 0.4} ${y + ey - s * 0.75}l${-s * 0.7} ${s * 0.3}`} stroke="#111" strokeWidth={s * 0.18} strokeLinecap="round" />}
      <path d={mouths[expr]} stroke="#111" strokeWidth={s * 0.16} fill={fill} strokeLinecap="round" />
    </g>
  );
}

function Hat({ id, x, y, r }: { id?: string; x: number; y: number; r: number }) {
  if (!id) return null;
  const s = Math.max(8, Math.min(18, r));
  const top = y - s * 1.25;
  const hats: Record<string, React.ReactNode> = {
    crown: <path d={`M${x - s} ${top}l${s * 0.3} ${-s * 0.9}l${s * 0.35} ${s * 0.5}l${s * 0.35} ${-s * 0.7}l${s * 0.35} ${s * 0.7}l${s * 0.35} ${-s * 0.5}l${s * 0.3} ${s * 0.9}z`} fill="#ffd23f" stroke="#8a6200" strokeWidth="1.2" />,
    hardhat: <g><path d={`M${x - s * 0.9} ${top}a${s * 0.9} ${s * 0.8} 0 0 1 ${s * 1.8} 0z`} fill="#ffcc00" stroke="#7a5b00" strokeWidth="1.2" /><rect x={x - s * 1.1} y={top - 1} width={s * 2.2} height={s * 0.25} fill="#e6b800" /></g>,
    cowboy: <g fill="#a0682d" stroke="#5a3510" strokeWidth="1.2"><ellipse cx={x} cy={top} rx={s * 1.4} ry={s * 0.3} /><path d={`M${x - s * 0.6} ${top}q0 ${-s} ${s * 0.6} ${-s * 0.9}q${s * 0.6} ${-s * 0.1} ${s * 0.6} ${s * 0.9}z`} /></g>,
    ski: <g><rect x={x - s} y={y - s * 0.55} width={s * 2} height={s * 0.6} rx={s * 0.3} fill="#2fd0ff" stroke="#123" strokeWidth="1.2" opacity=".85" /><path d={`M${x - s} ${y - s * 0.25}h${-s * 0.3}M${x + s} ${y - s * 0.25}h${s * 0.3}`} stroke="#123" strokeWidth="2" /></g>,
    shades: <g fill="#d4a017" stroke="#5c4300" strokeWidth="1"><rect x={x - s * 0.95} y={y - s * 0.5} width={s * 0.8} height={s * 0.45} rx={s * 0.15} /><rect x={x + s * 0.15} y={y - s * 0.5} width={s * 0.8} height={s * 0.45} rx={s * 0.15} /><path d={`M${x - s * 0.15} ${y - s * 0.35}h${s * 0.3}`} /></g>,
    astronaut: <circle cx={x} cy={y} r={s * 1.4} fill="rgba(180,230,255,.25)" stroke="#e8f6ff" strokeWidth="2" />,
    pizzahat: <path d={`M${x - s * 1.1} ${top}l${s * 1.1} ${-s * 1.6}l${s * 1.1} ${s * 1.6}z`} fill="#ffcf5c" stroke="#b5651d" strokeWidth="1.5" />,
    suit: <path d={`M${x - s * 0.25} ${y + s * 1.1}l${s * 0.25} ${s * 0.6}l${s * 0.25} ${-s * 0.6}z`} fill="#c0102b" stroke="#600" strokeWidth="1" />,
  };
  return <g className="hat">{hats[id]}</g>;
}

/** A country character: its real outline is the body, filled with its own flag. */
export function CountryChar({ id, body, face, pose = "idle", anim = "sway", size = 140, hat, flip, className = "", flag, emblem, weapon }: {
  id: string; body: string; face: [number, number, number]; pose?: Pose; anim?: AnimStyle; size?: number; hat?: string; flip?: boolean; className?: string;
  /** iso2 flag override (Hong Kong, Macau, Monaco, Vatican) */ flag?: string;
  /** original game emblem instead of a flag (cities without an official flag in this game) */ emblem?: { color: string; glyph: string };
  /** weapon icon held at the right-hand anchor */ weapon?: string;
}) {
  const bb = useMemo(() => bbox(body), [body]);
  const [fx, fy, fr] = face;
  const iso2 = flag || BY_ID[id]?.flag || id.toLowerCase();
  const pid = `fl-${id}`;
  const legY = Math.min(100, bb.y1 + 2), legX = fx;
  const armY = Math.min(bb.y1 - 6, fy + fr * 0.7);
  const lw = 3.2;
  return (
    <svg className={`cchar pose-${pose} anim-${anim} ${className}`} viewBox="-30 -40 160 175" width={size} height={size * 175 / 160} style={{ transform: flip ? "scaleX(-1)" : undefined }} aria-label={id}>
      <defs>
        <pattern id={pid} patternUnits="userSpaceOnUse" x={bb.x0} y={bb.y0} width={bb.x1 - bb.x0} height={bb.y1 - bb.y0}>
          {emblem ? <g><rect width={bb.x1 - bb.x0} height={bb.y1 - bb.y0} fill={emblem.color} /><path d={`M0 ${(bb.y1 - bb.y0) * 0.72}h${bb.x1 - bb.x0}v${(bb.y1 - bb.y0) * 0.1}H0z`} fill="rgba(255,255,255,.45)" />
            <text x={(bb.x1 - bb.x0) / 2} y={(bb.y1 - bb.y0) * 0.42} fontSize={Math.min(bb.x1 - bb.x0, bb.y1 - bb.y0) * 0.38} textAnchor="middle" fill="rgba(255,255,255,.9)" fontWeight="900">{emblem.glyph}</text></g>
            : <image href={flagUrl(iso2)} x="0" y="0" width={bb.x1 - bb.x0} height={bb.y1 - bb.y0} preserveAspectRatio="xMidYMid slice" />}
        </pattern>
        <filter id={`ol-${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="2.2" result="d" /><feFlood floodColor="#1b1b2f" /><feComposite in2="d" operator="in" result="o" />
          <feMerge><feMergeNode in="o" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <ellipse className="shadow" cx={legX} cy={legY + 22} rx="26" ry="4" fill="rgba(0,0,0,.25)" />
      <g className="rig">
        <g className="legs" stroke="#1b1b2f" strokeWidth={lw} strokeLinecap="round" fill="none">
          <path className="leg l" d={`M${legX - 7} ${legY - 4}l-4 22h-6`} />
          <path className="leg r" d={`M${legX + 7} ${legY - 4}l4 22h6`} />
        </g>
        <g className="arms" stroke="#1b1b2f" strokeWidth={lw} strokeLinecap="round" fill="none">
          <path className="arm l" d={`M${Math.max(bb.x0, fx - fr - 4)} ${armY}l-16 8l-4 -6`} />
          <path className="arm r" d={`M${Math.min(bb.x1, fx + fr + 4)} ${armY}l16 -6l4 -6`} />
          {weapon && <text className="weapon" x={Math.min(bb.x1, fx + fr + 4) + 18} y={armY - 10} fontSize="16" stroke="none">{weapon}</text>}
        </g>
        <g className="bodywrap" filter={`url(#ol-${id})`}>
          <path className="body" d={body} fill={`url(#${pid})`} fillRule="evenodd" />
        </g>
        <Face x={fx} y={fy} r={fr} expr={EXPR[pose]} />
        <Hat id={hat} x={fx} y={fy} r={fr} />
        {pose === "flag" && <g><path d={`M${fx + fr + 18} ${armY - 4}v-30`} stroke="#5a3a1a" strokeWidth="2" /><path d={`M${fx + fr + 18} ${armY - 34}h18v12h-18z`} fill="#fff" stroke="#999" /></g>}
        {pose === "stun" && <text className="stars" x={fx - 12} y={fy - fr - 6} fontSize="12">💫</text>}
        {pose === "block" && <path d={`M${Math.min(bb.x1, fx + fr + 14)} ${armY - 18}q10 18 0 36`} stroke="#9ad7ff" strokeWidth="4" fill="none" opacity=".9" />}
        {pose === "count" && <text x={fx + fr + 12} y={armY - 6} fontSize="16">💵</text>}
      </g>
    </svg>
  );
}

/** Boss: an admin-1 / city outline with an angry face; NYC gets a skyline body. */
export function BossBody({ body, face, color, size = 260, pose = "idle" }: { body: string; face: [number, number, number]; color: string; size?: number; pose?: Pose }) {
  const sky = "M5 95V60h8V40h10v-15h6v15h8V55h10V20l6-12 6 12v35h10V35h12v60h8V48h10v47z";
  const d = body || sky; const f = body ? face : [52, 62, 16] as [number, number, number];
  return (
    <svg className={`boss-body pose-${pose}`} viewBox="-10 -10 120 125" width={size} height={size * 125 / 120}>
      <defs><linearGradient id="bossg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} /><stop offset="1" stopColor="#3a1030" /></linearGradient>
        <filter id="bossol"><feMorphology in="SourceAlpha" operator="dilate" radius="2" result="d" /><feFlood floodColor="#160616" /><feComposite in2="d" operator="in" result="o" /><feMerge><feMergeNode in="o" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
      <g className="rig">
        <g filter="url(#bossol)"><path d={d} fill="url(#bossg)" fillRule="evenodd" /></g>
        <Face x={f[0]} y={f[1]} r={f[2]} expr={pose === "dead" ? "dead" : pose === "hit" ? "ouch" : "angry"} angry />
      </g>
    </svg>
  );
}

/** Cartoon monsters drawn from simple shapes; each has its own silhouette and a face. */
export function Monster({ shape, color, size = 90, pose = "idle", elite }: { shape: string; color: string; size?: number; pose?: Pose; elite?: boolean }) {
  const st = { fill: color, stroke: "#1b1b2f", strokeWidth: 3 } as const;
  const shapes: Record<string, React.ReactNode> = {
    ghost: <path d="M15 85V45a35 35 0 0 1 70 0v40l-10-8-10 8-10-8-10 8-10-8-10 8z" {...st} />,
    slime: <path d="M10 85q0-50 40-55q40 5 40 55z" {...st} />,
    bill: <g><path d="M22 85V18h56v67l-7-6-7 6-7-6-7 6-7-6-7 6-7-6z" {...st} /><path d="M32 34h36M32 46h36M32 58h22" stroke="#1b1b2f" strokeWidth="3" /><text x="64" y="70" fontSize="14" fontWeight="900">$$$</text></g>,
    papers: <g>{[0, 1, 2, 3, 4].map(i => <rect key={i} x={20 + (i % 2) * 6} y={70 - i * 12} width="56" height="12" fill={color} stroke="#1b1b2f" strokeWidth="2.5" />)}</g>,
    box: <g><rect x="10" y="35" width="80" height="50" {...st} />{[22, 38, 54, 70].map(x => <path key={x} d={`M${x} 38v44`} stroke="#1b1b2f" strokeWidth="2" opacity=".5" />)}<text x="50" y="66" textAnchor="middle" fontSize="11" fontWeight="900">EXPIRED</text></g>,
    server: <g><rect x="25" y="15" width="50" height="70" rx="4" {...st} />{[28, 44, 60].map(y => <g key={y}><rect x="31" y={y} width="38" height="10" fill="#223" /><circle cx="64" cy={y + 5} r="2.5" fill="#f33" /></g>)}</g>,
    fence: <g><path d="M10 85V30h80v55" {...st} />{[20, 35, 50, 65, 80].map(x => <path key={x} d={`M${x} 30v55`} stroke="#1b1b2f" strokeWidth="3" />)}<path d="M10 45h80M10 65h80" stroke="#e33" strokeWidth="6" /></g>,
    road: <g><path d="M5 85l20-40h50l20 40z" {...st} /><path d="M50 50v8M50 64v8M50 78v6" stroke="#ffd23f" strokeWidth="4" /><path d="M70 42l8-20 8 20z" fill="#ff8a1a" stroke="#1b1b2f" strokeWidth="2" /></g>,
    queue: <g>{[0, 1, 2, 3, 4].map(i => <g key={i}><circle cx={18 + i * 16} cy={50} r="7" {...st} /><path d={`M${18 + i * 16} 57v18`} stroke="#1b1b2f" strokeWidth="5" /></g>)}</g>,
    hole: <g><ellipse cx="50" cy="55" rx="40" ry="26" fill="#000" stroke="#c04bff" strokeWidth="5" /><ellipse cx="50" cy="55" rx="22" ry="12" fill={color} /></g>,
    bubble: <g><circle cx="50" cy="50" r="38" {...st} fillOpacity=".75" /><path d="M35 58h30v-12l-15-12-15 12z" fill="#fff" stroke="#1b1b2f" strokeWidth="2" /></g>,
    imp: <g><path d="M25 85q-5-45 25-50q30 5 25 50z" {...st} /><path d="M30 38l-6-18 14 12M70 38l6-18-14 12" {...st} /></g>,
    car: <g><path d="M8 72v-14l14-18h50l18 18v14z" {...st} /><circle cx="28" cy="76" r="9" fill="#333" /><circle cx="72" cy="76" r="9" fill="#333" /></g>,
    cart: <g><rect x="15" y="40" width="70" height="35" rx="4" {...st} /><path d="M10 40l40-22 40 22z" fill="#ff5c6a" stroke="#1b1b2f" strokeWidth="3" /><circle cx="30" cy="80" r="7" fill="#333" /><circle cx="70" cy="80" r="7" fill="#333" /></g>,
    card: <g><rect x="8" y="22" width="84" height="56" rx="8" {...st} /><rect x="8" y="34" width="84" height="10" fill="#1b1b2f" /><rect x="16" y="60" width="18" height="10" rx="2" fill="#ffd36b" /></g>,
    building: <g><rect x="25" y="8" width="50" height="72" {...st} />{[0, 1, 2, 3].map(i => <rect key={i} x="33" y={16 + i * 14} width="34" height="7" fill="#cfe9ff" />)}</g>,
    machine: <g><rect x="12" y="25" width="76" height="55" rx="6" {...st} /><rect x="30" y="12" width="40" height="16" fill="#9be7b4" stroke="#1b1b2f" strokeWidth="2" /><path d="M20 80l-6 8M80 80l6 8" stroke="#1b1b2f" strokeWidth="3" /></g>,
    bear: <g><circle cx="26" cy="24" r="10" {...st} /><circle cx="74" cy="24" r="10" {...st} /><ellipse cx="50" cy="55" rx="38" ry="32" {...st} /></g>,
    wall: <g><rect x="10" y="20" width="80" height="62" {...st} />{[0, 1, 2].map(r => <path key={r} d={`M10 ${36 + r * 15}h80`} stroke="#1b1b2f" strokeWidth="2" />)}</g>,
    top: <path d="M50 10l35 40-35 40-35-40z" {...st} />,
    clock: <g><circle cx="50" cy="52" r="34" {...st} /><circle cx="25" cy="18" r="9" {...st} /><circle cx="75" cy="18" r="9" {...st} /></g>,
    balloon: <g><ellipse cx="50" cy="42" rx="30" ry="34" {...st} /><path d="M50 76q-6 10 4 20" stroke="#1b1b2f" strokeWidth="2" fill="none" /></g>,
  };
  return (
    <svg className={`monster pose-${pose} ${elite ? "elite" : ""}`} viewBox="0 0 100 100" width={size} height={size}>
      <g className="rig">{shapes[shape] || shapes.slime}<Face x={50} y={52} r={14} expr={pose === "dead" ? "dead" : pose === "hit" ? "ouch" : "angry"} /></g>
    </svg>
  );
}

/** Any country (no custom body): its flag as a cartoon card with a face — used in rankings/overtakes. */
export function FlagFace({ id, size = 60, expr = "sad" }: { id: string; size?: number; expr?: Expr }) {
  const iso2 = BY_ID[id]?.flag || id.toLowerCase();
  return (
    <svg viewBox="0 0 100 80" width={size} height={size * 0.8} className="flagface">
      <defs><clipPath id={`ff-${id}`}><rect x="4" y="4" width="92" height="64" rx="12" /></clipPath></defs>
      <image href={flagUrl(iso2)} x="4" y="4" width="92" height="64" clipPath={`url(#ff-${id})`} preserveAspectRatio="xMidYMid slice" />
      <rect x="4" y="4" width="92" height="64" rx="12" fill="none" stroke="#1b1b2f" strokeWidth="4" />
      <Face x={50} y={36} r={16} expr={expr} />
    </svg>
  );
}
