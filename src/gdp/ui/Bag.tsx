import React, { useEffect, useMemo, useRef, useState } from "react";
import { type Rarity } from "../config";
import * as E from "../engine";
import { parseBody, STRICT, type Pt } from "../talisman";
import { useLang } from "../../ui/common";
import { sfx } from "../../core/sound";
import { fx } from "../../core/fx";
import { useGame, hname } from "./GdpApp";
import { SummonShow } from "./Gacha";
import { Hero } from "./War";

export const ITEMS: Record<string, { icon: string; name: [string, string]; rarity: Rarity; desc: [string, string]; how: [string, string] }> = {
  talisman: {
    icon: "📜", name: ["鬼画符", "Ghost Talisman"], rarity: "LR",
    desc: ["在符纸上画出一个国家或城市的边界，符咒会判定最像的那一个并把它召唤给你。大小和比例都没关系，可以多笔画群岛。UR / LR 判定特别严格：画得不够像就会落到下一个最像的角色。EX 角色不会出现在鬼画符里。☭ 绝版角色「苏联」不在任何召唤池中，只能在这里画出 1960 年的苏联疆域获得。已拥有则转为双倍碎片。",
      "Draw the border of a country or city on the talisman; it summons whichever outline matches best. Size and proportions don't matter, and several strokes make an archipelago. UR / LR are judged strictly — if the drawing isn't close enough you get the next-best match. EX characters never come from a talisman. ☭ The out-of-print Soviet Union is in no summon pool — draw its 1960 borders here to get it. Duplicates give double shards."],
    how: ["极稀有：新玩家赠送 1 张；每通关 100 关得 1 张；击败 Boss 有 1% 概率掉落。", "Very rare: 1 for every new player; 1 per 100 stages cleared; 1% drop from boss wins."],
  },
};

export function BagPanel() {
  const { s } = useGame();
  const { L, lang } = useLang();
  const [use, setUse] = useState<string | null>(null);
  const items = Object.entries(s.items || {}).filter(([, n]) => n > 0);
  return (
    <div className="panel bag">
      <h3>🎒 {L("背包", "Backpack")}</h3>
      {items.length === 0 && <p className="dim">{L("背包是空的。", "Your backpack is empty.")}</p>}
      <div className="bag-grid">{items.map(([id, n]) => { const it = ITEMS[id]; if (!it) return null; return (
        <div key={id} className={`bag-item r-${it.rarity}`} data-item={id}>
          <div className="bag-icon">{it.icon}<em>×{n}</em></div>
          <div className="bag-txt"><b>{L(it.name[0], it.name[1])} <i className={`rar r-${it.rarity}`}>{it.rarity}</i></b><p>{lang === "zh" ? it.desc[0] : it.desc[1]}</p><small className="dim">{lang === "zh" ? it.how[0] : it.how[1]}</small></div>
          <button className="gbtn primary" onClick={() => { sfx.click(); setUse(id); }}>{L("使用", "Use")}</button>
        </div>); })}</div>
      {use === "talisman" && <TalismanDraw onClose={() => setUse(null)} />}
    </div>
  );
}

type Phase = "draw" | "scan" | "lock" | "burn" | "show" | "done";

function TalismanDraw({ onClose }: { onClose: () => void }) {
  const { s, world, bump } = useGame();
  const { L, lang } = useLang();
  const cv = useRef<HTMLCanvasElement>(null), fxc = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const cur = useRef<Pt[] | null>(null);
  const parts = useRef<{ x: number; y: number; vx: number; vy: number; life: number; hue: number }[]>([]);
  const [phase, setPhase] = useState<Phase>("draw");
  const [msg, setMsg] = useState("");
  const [res, setRes] = useState<E.TalismanResult | null>(null);
  const [scanI, setScanI] = useState(0);
  const [pct, setPct] = useState(0);
  const W = 520, H = 520;

  // ink rendering
  const redraw = (list: Pt[][]) => {
    const c = cv.current; if (!c) return; const g = c.getContext("2d")!;
    g.clearRect(0, 0, W, H);
    g.lineCap = "round"; g.lineJoin = "round";
    for (const st of list) {
      if (st.length < 2) continue;
      for (const [w, col, blur] of [[9, "rgba(200,16,46,.25)", 16], [4.5, "#b3001b", 6], [1.6, "#ff6a5c", 0]] as const) {
        g.strokeStyle = col; g.lineWidth = w; g.shadowColor = "#ff2a2a"; g.shadowBlur = blur;
        g.beginPath(); g.moveTo(st[0][0], st[0][1]); for (const [x, y] of st.slice(1)) g.lineTo(x, y);
        if (st !== cur.current) g.closePath(); g.stroke();
      }
    }
    g.shadowBlur = 0;
  };
  useEffect(() => { redraw(strokes); }, [strokes]);
  // spark particles
  useEffect(() => {
    let raf = 0; const c = fxc.current!; const g = c.getContext("2d")!;
    const tick = () => {
      g.clearRect(0, 0, W, H);
      parts.current = parts.current.filter(p => (p.life -= 0.025) > 0);
      for (const p of parts.current) { p.x += p.vx; p.y += p.vy; p.vy -= 0.04; g.fillStyle = `hsla(${p.hue},100%,${55 + p.life * 30}%,${p.life})`; g.beginPath(); g.arc(p.x, p.y, 1 + p.life * 2.4, 0, 6.283); g.fill(); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, []);
  const spark = (x: number, y: number, n = 3, hue = 18) => { for (let i = 0; i < n; i++) parts.current.push({ x, y, vx: (Math.random() - .5) * 2.2, vy: (Math.random() - .5) * 2.2, life: 1, hue: hue + Math.random() * 30 }); };
  const pos = (e: React.PointerEvent): Pt => { const b = cv.current!.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]; };
  const down = (e: React.PointerEvent) => { if (phase !== "draw") return; (e.target as Element).setPointerCapture?.(e.pointerId); cur.current = [pos(e)]; setMsg(""); };
  const move = (e: React.PointerEvent) => {
    if (!cur.current) return; const p = pos(e), l = cur.current[cur.current.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 3) return;
    cur.current.push(p); spark(p[0], p[1]); redraw([...strokes, cur.current]);
  };
  const up = () => { if (!cur.current) return; const st = cur.current; cur.current = null; if (st.length >= 3) { setStrokes(x => [...x, st]); sfx.click(); } else redraw(strokes); };

  const bb = useMemo(() => { const all = strokes.flat(); if (!all.length) return null; const xs = all.map(p => p[0]), ys = all.map(p => p[1]); const x0 = Math.min(...xs), y0 = Math.min(...ys); return { x0, y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }; }, [strokes]);
  const bodyOf = (id: string) => (id.startsWith("C_") ? ((world as any).cityChars?.[id]?.body || (world as any).cityChars?.[id]?.border) : world.bodies[id]) as string;
  /** silhouette path stretched onto the drawing's bounding box */
  const fitPath = (id: string) => {
    if (!bb) return ""; const polys = parseBody(bodyOf(id) || ""); const all = polys.flat(); if (!all.length) return "";
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]); const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1;
    return polys.map(p => "M" + p.map(([x, y]) => `${(bb.x0 + ((x - x0) / w) * bb.w).toFixed(1)},${(bb.y0 + ((y - y0) / h) * bb.h).toFixed(1)}`).join("L") + "Z").join("");
  };

  function judgeNow() {
    (window as any).__fuStrokes = strokes; // exposed for automated tests
    const r = E.useTalisman(s, world, strokes);
    if (r === "tooSmall") { sfx.wrong(); setMsg(L("画得太少了——请画出一个完整的封闭边界。", "Too little ink — draw a full closed border.")); return; }
    if (r === "empty") { onClose(); return; }
    bump(); setRes(r); setPhase("scan"); sfx.reveal();
  }
  // scan: flicker through the closest outlines, then lock on the verdict
  useEffect(() => {
    if (phase !== "scan" || !res) return;
    let i = 0; const seq = [...res.ranking, ...res.ranking.slice(0, 4)];
    const t = setInterval(() => {
      i++; setScanI(i); sfx.dup();
      if (bb) spark(bb.x0 + Math.random() * bb.w, bb.y0 + Math.random() * bb.h, 6, 190);
      if (i >= seq.length) { clearInterval(t); setPhase("lock"); sfx.combo(3); }
    }, 150);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    if (phase !== "lock" || !res) return;
    const target = Math.round(res.score * 1000) / 10; let v = 0;
    const t = setInterval(() => { v = Math.min(target, v + target / 22); setPct(v); if (v >= target) { clearInterval(t); setTimeout(() => setPhase("burn"), 1400); } }, 40);
    if (bb) { const b = cv.current!.getBoundingClientRect(); fx.pop(b.left + ((bb.x0 + bb.w / 2) / W) * b.width, b.top + ((bb.y0 + bb.h / 2) / H) * b.height, 50); }
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    if (phase !== "burn") return;
    for (let i = 0; i < 80; i++) spark(Math.random() * W, H - Math.random() * 40, 1, 25);
    const t = setTimeout(() => setPhase(["SSR", "UR", "LR", "EX"].includes(res!.rarity) ? "show" : "done"), 1500);
    return () => clearTimeout(t);
  }, [phase]);

  const seq = res ? [...res.ranking, ...res.ranking.slice(0, 4)] : [];
  const scanId = phase === "scan" && seq.length ? seq[Math.min(scanI, seq.length - 1)].id : null;
  const nm = (id: string) => hname(id, lang);
  return (
    <div className={`fu-wrap ph-${phase}`} role="dialog" aria-label={L("鬼画符", "Ghost Talisman")}>
      {phase !== "show" && phase !== "done" && <div className="fu-paper">
        <div className="fu-head"><span>敕</span><b>{L("鬼画符", "GHOST TALISMAN")}</b><span>令</span></div>
        <div className="fu-board">
          <canvas ref={cv} width={W} height={H} className="fu-ink" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} style={{ touchAction: "none" }} />
          <svg className="fu-overlay" viewBox={`0 0 ${W} ${H}`}>
            {scanId && <path d={fitPath(scanId)} className="fu-scan" />}
            {(phase === "lock" || phase === "burn") && res && <path d={fitPath(res.id)} className={`fu-lock r-${res.rarity}`} />}
          </svg>
          <canvas ref={fxc} width={W} height={H} className="fu-fx" />
          {phase === "draw" && !strokes.length && <div className="fu-tip">{L("在这里画出边界", "Draw a border here")}</div>}
          {scanId && <div className="fu-scan-label">{nm(scanId)} · {(seq[Math.min(scanI, seq.length - 1)].score * 100).toFixed(1)}%</div>}
          {(phase === "lock" || phase === "burn") && res && <div className={`fu-verdict r-${res.rarity}`}>
            <i className={`rar r-${res.rarity}`}>{res.rarity}</i> <b>{nm(res.id)}</b> <span className="fu-pct">{pct.toFixed(1)}%</span>
            {res.skipped.length > 0 && <ul className="fu-skip">{res.skipped.slice(0, 3).map(k => <li key={k.id}>{k.rarity} {nm(k.id)} {(k.score * 100).toFixed(1)}% &lt; {(k.need * 100).toFixed(0)}% {L("未通过严格判定", "failed the strict check")}</li>)}</ul>}
          </div>}
          {phase === "burn" && <div className="fu-burn" />}
        </div>
        {phase === "draw" && <>
          <p className="fu-hint">{L("大小、比例都没关系；可以多笔画群岛。UR / LR 需要画得非常像。", "Size and proportions don't matter; several strokes make islands. UR / LR must be very close.")}
            <br /><small>{L(`严格线：UR ≥ ${(STRICT.UR! * 100).toFixed(0)}% · LR ≥ ${(STRICT.LR! * 100).toFixed(0)}% · 不含 EX`, `Strict lines: UR ≥ ${(STRICT.UR! * 100).toFixed(0)}% · LR ≥ ${(STRICT.LR! * 100).toFixed(0)}% · no EX`)}</small></p>
          {msg && <p className="fu-msg">{msg}</p>}
          <div className="row center">
            <button className="gbtn" onClick={onClose}>{L("收起", "Close")}</button>
            <button className="gbtn" disabled={!strokes.length} onClick={() => setStrokes(x => x.slice(0, -1))}>{L("撤销", "Undo")}</button>
            <button className="gbtn" disabled={!strokes.length} onClick={() => setStrokes([])}>{L("清空", "Clear")}</button>
            <button className="gbtn primary big" data-act="judge" disabled={!strokes.length} onClick={judgeNow}>{L("判定", "Judge")} ✦</button>
          </div>
          <p className="dim small">{L("点“判定”才会消耗符纸。", "The talisman is only used when you press Judge.")}</p>
        </>}
      </div>}
      {phase === "show" && res && <SummonShow rarity={res.rarity} hero={res.id} onDone={() => setPhase("done")} />}
      {phase === "done" && res && <div className="fu-result">
        <Hero id={res.id} pose="victory" size={130} />
        <h2><i className={`rar r-${res.rarity}`}>{res.rarity}</i> {nm(res.id)}{res.id.startsWith("X_") && <span className="limited-tag">{L("绝版", "OUT OF PRINT")}</span>}</h2>
        <p>{L("相似度", "Similarity")} {(res.score * 100).toFixed(1)}%</p>
        <p>{res.dupe ? L(`已拥有 → 碎片 +${res.shards}`, `Already owned → shards +${res.shards}`) : L("新角色加入！", "New character joined!")}</p>
        <button className="gbtn primary big" onClick={onClose}>{L("完成", "Done")}</button>
      </div>}
    </div>
  );
}
