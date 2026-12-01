import React, { useEffect, useRef } from "react";
import { geoOrthographic, geoPath, geoGraticule10, geoDistance } from "d3-geo";
import { asset } from "../core/data";
import { useSettings } from "../core/store";

/** Rotating satellite-view globe for the home screen (canvas, 1:110m). */
export function Globe() {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = useSettings();
  useEffect(() => {
    let raf = 0, alive = true, geo: any = null;
    const cv = ref.current!, g = cv.getContext("2d")!;
    const proj = geoOrthographic().clipAngle(90).precision(0.6);
    const path = geoPath(proj, g), grat = geoGraticule10();
    const pings = [[116.4, 39.9], [-74, 40.7], [2.35, 48.85], [139.7, 35.7], [-43.2, -22.9], [28, -26.2], [151.2, -33.9], [37.6, 55.75], [77.2, 28.6], [-99.1, 19.4]];
    let rot = -20, last = performance.now();
    const draw = (now: number) => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const r = Math.min(w, h) / 2 - 8;
      proj.translate([w / 2, h / 2]).scale(r).rotate([rot, -18]);
      const grd = g.createRadialGradient(w / 2 - r * 0.3, h / 2 - r * 0.3, r * 0.1, w / 2, h / 2, r * 1.05);
      grd.addColorStop(0, "#0d2346"); grd.addColorStop(1, "#040814");
      g.beginPath(); path({ type: "Sphere" } as any); g.fillStyle = grd; g.fill();
      g.strokeStyle = "rgba(34,230,255,.5)"; g.lineWidth = 1.2; g.stroke();
      g.beginPath(); path(grat as any); g.strokeStyle = "rgba(34,230,255,.08)"; g.lineWidth = 0.6; g.stroke();
      if (geo) { g.beginPath(); path(geo); g.fillStyle = "rgba(34,230,255,.16)"; g.fill(); g.strokeStyle = "rgba(34,230,255,.55)"; g.lineWidth = 0.5; g.stroke(); }
      const t = now / 1000;
      pings.forEach((ll, i) => {
        const p = proj(ll as any); if (!p) return;
        if (geoDistance(ll as any, [-rot, 18]) > Math.PI / 2) return;
        const ph = (t * 0.6 + i * 0.37) % 1;
        g.beginPath(); g.arc(p[0], p[1], 2, 0, 6.283); g.fillStyle = i % 3 === 0 ? "#a855ff" : "#22e6ff"; g.fill();
        g.beginPath(); g.arc(p[0], p[1], 2 + ph * 14, 0, 6.283); g.strokeStyle = `rgba(34,230,255,${0.6 * (1 - ph)})`; g.stroke();
      });
      // radar sweep
      g.save(); g.beginPath(); path({ type: "Sphere" } as any); g.clip();
      const a = (t * 0.8) % (Math.PI * 2);
      const sw = (g as any).createConicGradient ? (g as any).createConicGradient(a, w / 2, h / 2) : null;
      if (sw) { sw.addColorStop(0, "rgba(34,230,255,.18)"); sw.addColorStop(0.08, "rgba(34,230,255,0)"); sw.addColorStop(1, "rgba(34,230,255,0)"); g.fillStyle = sw; g.fillRect(0, 0, w, h); }
      g.restore();
    };
    const loop = (now: number) => {
      if (!alive) return;
      rot += ((now - last) / 1000) * 6; last = now;
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    fetch(asset("data/globe110.json")).then(r => r.json()).then(j => { geo = j.g; if (s.reducedMotion) draw(0); });
    if (s.reducedMotion) draw(0); else raf = requestAnimationFrame(loop);
    const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!s.reducedMotion) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", onVis); };
  }, [s.reducedMotion]);
  return <canvas ref={ref} className="globe" aria-hidden="true" />;
}
