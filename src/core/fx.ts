// Lightweight canvas particle system. The canvas has pointer-events:none, so
// particles never block input. All effects respect "confetti off" and
// "reduced motion" settings.
import { getSettings } from "./store";

interface P { x: number; y: number; vx: number; vy: number; r: number; c: string; life: number; max: number; rot: number; vr: number; shape: 0 | 1 }
const COLORS = ["#22e6ff", "#a855ff", "#ffc94d", "#ffffff", "#3dffa8", "#ff5fd2"];
let canvas: HTMLCanvasElement | null = null, g: CanvasRenderingContext2D | null = null;
const ps: P[] = [];
let raf = 0;

function ensure() {
  if (canvas) return;
  canvas = document.createElement("canvas");
  canvas.className = "fx-canvas"; canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  g = canvas.getContext("2d");
  const fit = () => { const d = Math.min(2, devicePixelRatio || 1); canvas!.width = innerWidth * d; canvas!.height = innerHeight * d; g!.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener("resize", fit);
}
function loop() {
  if (!g || !canvas) return;
  g.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.life++; p.vy += 0.12; p.vx *= 0.99; p.vy *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
    const a = 1 - p.life / p.max;
    if (a <= 0 || p.y > innerHeight + 40) { ps.splice(i, 1); continue; }
    g.globalAlpha = a; g.fillStyle = p.c;
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
    if (p.shape) g.fillRect(-p.r, -p.r * 0.4, p.r * 2, p.r * 0.8); else { g.beginPath(); g.arc(0, 0, p.r * 0.6, 0, 6.283); g.fill(); }
    g.restore();
  }
  g.globalAlpha = 1;
  raf = ps.length ? requestAnimationFrame(loop) : 0;
}
function add(n: number, x: number, y: number, speed: number, angle: number, spread: number, life = 90) {
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() - 0.5) * spread, v = speed * (0.4 + Math.random() * 0.8);
    ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + Math.random() * 4, c: COLORS[(Math.random() * COLORS.length) | 0], life: 0, max: life * (0.7 + Math.random() * 0.6), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, shape: Math.random() < 0.7 ? 1 : 0 });
  }
  if (ps.length > 1500) ps.splice(0, ps.length - 1500);
  if (!raf) raf = requestAnimationFrame(loop);
}
const allowed = () => { const s = getSettings(); return s.confetti && !s.reducedMotion; };

export const fx = {
  /** small "party popper" burst at a screen point, aimed upward */
  pop(x: number, y: number, n = 26) { if (!allowed()) return; ensure(); add(n, x, y, 7, -Math.PI / 2, 1.4, 70); },
  /** normal 100% victory */
  victory() { if (!allowed()) return; ensure(); for (let k = 0; k < 4; k++) setTimeout(() => { add(90, innerWidth * 0.2, innerHeight, 16, -Math.PI / 2 + 0.3, 0.8, 140); add(90, innerWidth * 0.8, innerHeight, 16, -Math.PI / 2 - 0.3, 0.8, 140); }, k * 250); },
  /** ONE SWEEP — the strongest celebration: all four edges, several waves */
  sweep() {
    if (!allowed()) return; ensure();
    const W = innerWidth, H = innerHeight;
    for (let k = 0; k < 7; k++) setTimeout(() => {
      for (let i = 0; i < 6; i++) {
        add(40, (W * i) / 5, H + 10, 18, -Math.PI / 2, 0.7, 160);
        add(30, (W * i) / 5, -10, 8, Math.PI / 2, 1.2, 160);
      }
      for (let i = 0; i < 4; i++) { add(40, -10, (H * i) / 3, 16, -0.4, 0.8, 160); add(40, W + 10, (H * i) / 3, 16, Math.PI + 0.4, 0.8, 160); }
      add(120, W / 2, H / 2, 20, 0, Math.PI * 2, 120);
    }, k * 220);
  },
};
