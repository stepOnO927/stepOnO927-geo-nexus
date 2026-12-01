import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { geoEqualEarth, geoPath } from "d3-geo";
import type { LonLat } from "../core/geo";

export interface MapCtx { path: any; proj: any; k: number; key: string; w: number; h: number }
interface Props {
  fitTo: any;                        // GeoJSON object to fit
  rotate?: [number, number];
  maxZoom?: number;
  onPick?: (ll: LonLat) => void;     // click / tap / Enter
  children: (ctx: MapCtx) => React.ReactNode;
  className?: string;
  ariaLabel?: string;
  crosshair?: boolean;               // show keyboard crosshair when focused
  resetKey?: any;                    // change to reset zoom
  focus?: any;                       // GeoJSON to zoom to (animated), e.g. on reveal
  apiRef?: React.MutableRefObject<{ toScreen: (ll: LonLat) => [number, number] | null; fromScreen?: (cx: number, cy: number) => LonLat | null } | null>;
}

export function MapView({ fitTo, rotate = [-11, 0], maxZoom = 60, onPick, children, className = "", ariaLabel, crosshair, resetKey, apiRef, focus }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [t, setT] = useState({ k: 1, x: 0, y: 0 });
  const [focused, setFocused] = useState(false);
  const tRef = useRef(t); tRef.current = t;

  useEffect(() => {
    const el = wrap.current!; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight }); return () => ro.disconnect();
  }, []);
  useEffect(() => setT({ k: 1, x: 0, y: 0 }), [resetKey, fitTo]);

  const proj = useMemo(() => {
    if (!size.w || !size.h) return null;
    const p = geoEqualEarth().rotate(rotate).precision(0.3);
    const pad = Math.min(24, size.w * 0.03);
    p.fitExtent([[pad, pad], [size.w - pad, size.h - pad]], fitTo);
    return p;
  }, [size.w, size.h, fitTo, rotate[0], rotate[1]]);
  const path = useMemo(() => (proj ? geoPath(proj) : null), [proj]);

  // zoom to a focus geometry with a short eased animation
  useEffect(() => {
    if (!focus || !path || !size.w) return;
    const [[x0, y0], [x1, y1]] = path.bounds(focus);
    if (![x0, y0, x1, y1].every(isFinite)) return;
    const pad = 70, w = Math.max(x1 - x0, 4), h = Math.max(y1 - y0, 4);
    const k = Math.max(1, Math.min(maxZoom * 0.5, Math.min((size.w - pad * 2) / w, (size.h - pad * 2) / h)));
    const target = { k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k };
    const from = { ...tRef.current }, t0 = performance.now(), D = 700;
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - u, 3);
      // interpolate in log-zoom space for a natural feel
      const kk = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
      const cx = (size.w / 2 - from.x) / from.k + (((size.w / 2 - target.x) / target.k) - (size.w / 2 - from.x) / from.k) * e;
      const cy = (size.h / 2 - from.y) / from.k + (((size.h / 2 - target.y) / target.k) - (size.h / 2 - from.y) / from.k) * e;
      setT({ k: kk, x: size.w / 2 - cx * kk, y: size.h / 2 - cy * kk });
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [focus, path]);

  const clampT = useCallback((k: number, x: number, y: number) => {
    k = Math.max(1, Math.min(maxZoom, k));
    const { w, h } = size;
    // keep at least 30% of the map in view
    x = Math.min(w * 0.7, Math.max(w * 0.3 - w * k, x));
    y = Math.min(h * 0.7, Math.max(h * 0.3 - h * k, y));
    return { k, x, y };
  }, [size, maxZoom]);

  const zoomAt = useCallback((factor: number, mx: number, my: number) => {
    const { k, x, y } = tRef.current;
    const k2 = Math.max(1, Math.min(maxZoom, k * factor));
    setT(clampT(k2, mx - ((mx - x) * k2) / k, my - ((my - y) * k2) / k));
  }, [clampT, maxZoom]);

  // wheel (non-passive so we can preventDefault)
  useEffect(() => {
    const el = wrap.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ sx: number; sy: number; moved: number; t0: number; pinch?: { d: number; k: number; cx: number; cy: number; x: number; y: number } } | null>(null);

  const pick = (px: number, py: number) => {
    if (!onPick || !proj) return;
    const { k, x, y } = tRef.current;
    const ll = proj.invert([(px - x) / k, (py - y) / k]);
    if (ll && isFinite(ll[0]) && isFinite(ll[1])) onPick([((ll[0] + 540) % 360) - 180, ll[1]]);
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const r = wrap.current!.getBoundingClientRect();
    pointers.current.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    const pts = [...pointers.current.values()];
    if (pts.length === 1) gesture.current = { sx: pts[0].x, sy: pts[0].y, moved: 0, t0: performance.now() };
    else if (pts.length === 2 && gesture.current) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      gesture.current.pinch = { d, k: tRef.current.k, cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2, x: tRef.current.x, y: tRef.current.y };
      gesture.current.moved = 99;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    const r = wrap.current!.getBoundingClientRect();
    const prev = pointers.current.get(e.pointerId)!;
    const cur = { x: e.clientX - r.left, y: e.clientY - r.top };
    pointers.current.set(e.pointerId, cur);
    const g = gesture.current, pts = [...pointers.current.values()];
    if (pts.length >= 2 && g.pinch) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const k2 = Math.max(1, Math.min(maxZoom, (g.pinch.k * d) / g.pinch.d));
      const { cx, cy, x, y, k } = g.pinch;
      setT(clampT(k2, cx - ((cx - x) * k2) / k, cy - ((cy - y) * k2) / k));
      return;
    }
    g.moved = Math.max(g.moved, Math.hypot(cur.x - g.sx, cur.y - g.sy));
    if (g.moved > 5) { const { k, x, y } = tRef.current; setT(clampT(k, x + cur.x - prev.x, y + cur.y - prev.y)); }
  };
  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    const r = wrap.current!.getBoundingClientRect();
    pointers.current.delete(e.pointerId);
    if (g && pointers.current.size === 0) {
      if (g.moved <= 5 && performance.now() - g.t0 < 600) pick(e.clientX - r.left, e.clientY - r.top);
      gesture.current = null;
    }
  };
  const onKey = (e: React.KeyboardEvent) => {
    const { k, x, y } = tRef.current, s = 60;
    const cx = size.w / 2, cy = size.h / 2;
    const map: Record<string, () => void> = {
      ArrowLeft: () => setT(clampT(k, x + s, y)), ArrowRight: () => setT(clampT(k, x - s, y)),
      ArrowUp: () => setT(clampT(k, x, y + s)), ArrowDown: () => setT(clampT(k, x, y - s)),
      "+": () => zoomAt(1.5, cx, cy), "=": () => zoomAt(1.5, cx, cy), "-": () => zoomAt(1 / 1.5, cx, cy),
      "0": () => setT({ k: 1, x: 0, y: 0 }), Enter: () => pick(cx, cy), " ": () => pick(cx, cy),
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  if (apiRef) apiRef.current = {
    toScreen: (ll) => {
      if (!proj || !wrap.current) return null;
      const p = proj(ll); if (!p) return null;
      const r = wrap.current.getBoundingClientRect(), { k, x, y } = tRef.current;
      return [r.left + x + p[0] * k, r.top + y + p[1] * k];
    },
    fromScreen: (cx, cy) => {
      if (!proj || !wrap.current) return null;
      const r = wrap.current.getBoundingClientRect(); if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      const { k, x, y } = tRef.current; const ll = proj.invert([(cx - r.left - x) / k, (cy - r.top - y) / k]);
      return ll && isFinite(ll[0]) && isFinite(ll[1]) ? [((ll[0] + 540) % 360) - 180, ll[1]] : null;
    },
  };
  // e2e test hook (only when localStorage "geonexus.e2e" is set): pick by lon/lat
  useEffect(() => {
    try { if (!localStorage.getItem("geonexus.e2e")) return; } catch { return; }
    (window as any).__gnMap = { pick: (ll: LonLat) => onPick && onPick(ll) };
  });
  const ctx: MapCtx | null = proj && path ? { proj, path, k: t.k, key: `${size.w}x${size.h}:${rotate}`, w: size.w, h: size.h } : null;

  return (
    <div ref={wrap} className={`map-wrap ${className}`}>
      <svg className="map-svg" width={size.w} height={size.h} tabIndex={0} role="application"
        aria-label={ariaLabel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onKeyDown={onKey} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={{ touchAction: "none" }}>
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(34,230,255,.05)" /></pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        {ctx && <g transform={`translate(${t.x},${t.y}) scale(${t.k})`}>{children(ctx)}</g>}
        {crosshair && focused && onPick && (
          <g className="crosshair" transform={`translate(${size.w / 2},${size.h / 2})`}>
            <circle r="10" /><path d="M-18 0H-6M6 0H18M0 -18V-6M0 6V18" />
          </g>
        )}
      </svg>
      <div className="map-zoom" aria-label="zoom">
        <button onClick={() => zoomAt(1.6, size.w / 2, size.h / 2)} aria-label="Zoom in">+</button>
        <button onClick={() => zoomAt(1 / 1.6, size.w / 2, size.h / 2)} aria-label="Zoom out">−</button>
        <button onClick={() => setT({ k: 1, x: 0, y: 0 })} aria-label="Reset view">⟲</button>
      </div>
    </div>
  );
}

/** Project a lon/lat with the current map projection. */
export const projectPt = (ctx: MapCtx, ll: LonLat) => ctx.proj(ll) as [number, number] | null;
