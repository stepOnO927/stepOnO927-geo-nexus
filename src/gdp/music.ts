// Procedural background music (WebAudio). Every track is generated from a short
// original pattern at run time — no recorded or licensed audio is used.
import { getSettings } from "../core/store";
import type { Music } from "./stages";

type Track = Music | "boss" | "victory";
interface Pat { bpm: number; scale: number[]; root: number; lead: OscillatorType; bass: OscillatorType; drums: "soft" | "four" | "break" | "metal" | "none" | "shaker"; prog: number[]; melody: number[]; pad?: boolean }
const P: Record<Track, Pat> = {
  tropical: { bpm: 104, scale: [0, 2, 4, 7, 9], root: 62, lead: "triangle", bass: "sine", drums: "shaker", prog: [0, 3, 4, 3], melody: [0, 2, 4, 2, 3, 4, 2, 0] },
  explore: { bpm: 88, scale: [0, 2, 4, 5, 7, 9, 11], root: 60, lead: "sine", bass: "triangle", drums: "soft", prog: [0, 5, 3, 4], melody: [4, 2, 0, 2, 4, 4, 5, 4], pad: true },
  electro: { bpm: 124, scale: [0, 3, 5, 7, 10], root: 57, lead: "square", bass: "sawtooth", drums: "four", prog: [0, 0, 3, 4], melody: [0, 0, 2, 3, 4, 3, 2, 1] },
  industrial: { bpm: 112, scale: [0, 1, 3, 5, 7, 8, 10], root: 50, lead: "sawtooth", bass: "square", drums: "metal", prog: [0, 0, 5, 6], melody: [0, 1, 0, 3, 0, 1, 4, 3] },
  finance: { bpm: 132, scale: [0, 2, 3, 5, 7, 8, 10], root: 59, lead: "square", bass: "sawtooth", drums: "four", prog: [0, 5, 3, 6], melody: [0, 2, 4, 2, 5, 4, 2, 4] },
  ancient: { bpm: 80, scale: [0, 2, 5, 7, 9], root: 57, lead: "triangle", bass: "sine", drums: "soft", prog: [0, 3, 0, 4], melody: [4, 3, 2, 0, 1, 2, 3, 2], pad: true },
  desert: { bpm: 96, scale: [0, 1, 4, 5, 7, 8, 11], root: 55, lead: "triangle", bass: "sine", drums: "break", prog: [0, 1, 0, 5], melody: [0, 1, 2, 1, 3, 2, 1, 0] },
  space: { bpm: 72, scale: [0, 2, 4, 6, 7, 9, 11], root: 52, lead: "sine", bass: "sine", drums: "none", prog: [0, 3, 1, 4], melody: [6, 4, 2, 4, 6, 7, 6, 4], pad: true },
  frost: { bpm: 84, scale: [0, 2, 3, 7, 9], root: 59, lead: "sine", bass: "triangle", drums: "soft", prog: [0, 3, 1, 4], melody: [4, 3, 2, 3, 4, 2, 1, 0], pad: true },
  civic: { bpm: 100, scale: [0, 2, 4, 5, 7, 9, 11], root: 60, lead: "triangle", bass: "triangle", drums: "soft", prog: [0, 3, 4, 0], melody: [0, 4, 2, 4, 5, 4, 2, 1] },
  boss: { bpm: 150, scale: [0, 1, 3, 5, 6, 8, 10], root: 52, lead: "sawtooth", bass: "square", drums: "break", prog: [0, 0, 1, 5], melody: [0, 3, 1, 3, 4, 3, 1, 0] },
  victory: { bpm: 140, scale: [0, 2, 4, 5, 7, 9, 11], root: 64, lead: "square", bass: "triangle", drums: "four", prog: [0, 3, 4, 0], melody: [0, 2, 4, 7, 4, 5, 7, 9] },
};
export const MUSIC_STYLES = Object.keys(P) as Track[];

let ctx: AudioContext | null = null, gain: GainNode | null = null, timer = 0, cur: Track | null = null, step = 0, nextT = 0;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
function ensure() {
  if (!ctx) { const C = (window as any).AudioContext || (window as any).webkitAudioContext; if (!C) return null; ctx = new C(); gain = ctx!.createGain(); gain.connect(ctx!.destination); }
  if (ctx!.state === "suspended") ctx!.resume();
  return ctx;
}
function vol() { const s = getSettings(); return s.muted ? 0 : s.volume * 0.18; }
function note(c: AudioContext, f: number, t: number, d: number, type: OscillatorType, v: number) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(gain!); o.start(t); o.stop(t + d + 0.05);
}
function hit(c: AudioContext, t: number, kind: "kick" | "snare" | "hat" | "clank", v: number) {
  if (kind === "kick") { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(g); g.connect(gain!); o.start(t); o.stop(t + 0.2); return; }
  const len = kind === "hat" ? 0.04 : kind === "clank" ? 0.09 : 0.12;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = kind === "clank" ? "bandpass" : "highpass"; f.frequency.value = kind === "hat" ? 7000 : kind === "clank" ? 2500 : 1500; g.gain.value = v;
  s.buffer = b; s.connect(f); f.connect(g); g.connect(gain!); s.start(t);
}
function schedule() {
  const c = ctx; if (!c || !cur || !gain) return; gain.gain.value = vol();
  const p = P[cur]; const spb = 60 / p.bpm / 2; // eighth notes
  while (nextT < c.currentTime + 0.25) {
    const bar = Math.floor(step / 8) % p.prog.length; const deg = p.prog[bar]; const i8 = step % 8;
    const sc = (d: number, oct = 0) => p.root + p.scale[((d % p.scale.length) + p.scale.length) % p.scale.length] + 12 * (Math.floor(d / p.scale.length) + oct);
    if (i8 % 2 === 0) note(c, midi(sc(deg, -2)), nextT, spb * 1.8, p.bass, 0.5);
    if (p.melody[i8] !== undefined && (step >> 3) % 2 === 1 || i8 % 2 === 0) note(c, midi(sc(p.melody[i8] + deg)), nextT, spb * 0.9, p.lead, 0.22);
    if (p.pad && i8 === 0) for (const k of [0, 2, 4]) note(c, midi(sc(deg + k, -1)), nextT, spb * 7.5, "sine", 0.08);
    const dr = p.drums;
    if (dr === "four") { if (i8 % 2 === 0) hit(c, nextT, "kick", 0.7); if (i8 % 4 === 2) hit(c, nextT, "snare", 0.25); hit(c, nextT, "hat", 0.08); }
    else if (dr === "break") { if (i8 === 0 || i8 === 3 || i8 === 5) hit(c, nextT, "kick", 0.7); if (i8 === 2 || i8 === 6) hit(c, nextT, "snare", 0.3); if (i8 % 2) hit(c, nextT, "hat", 0.07); }
    else if (dr === "metal") { if (i8 % 2 === 0) hit(c, nextT, "kick", 0.6); if (i8 % 4 === 2) hit(c, nextT, "clank", 0.3); }
    else if (dr === "soft") { if (i8 === 0) hit(c, nextT, "kick", 0.4); if (i8 === 4) hit(c, nextT, "hat", 0.06); }
    else if (dr === "shaker") { hit(c, nextT, "hat", i8 % 2 ? 0.05 : 0.09); if (i8 === 0 || i8 === 5) hit(c, nextT, "kick", 0.35); }
    nextT += spb; step++;
  }
}
/** Start (or switch to) a track. Call stopMusic() to silence. Safe to call repeatedly with the same track. */
export function playMusic(track: Track) {
  if (cur === track) return; const c = ensure(); if (!c) return;
  cur = track; step = 0; nextT = c.currentTime + 0.05;
  if (!timer) timer = window.setInterval(schedule, 100) as unknown as number;
}
export function stopMusic() { cur = null; if (timer) { clearInterval(timer); timer = 0; } }
export const currentTrack = () => cur;
