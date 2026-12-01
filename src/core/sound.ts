// Synthesised electronic SFX (WebAudio) — no audio assets, nothing to license.
import { getSettings } from "./store";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
function ac() {
  if (!ctx) {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C(); master = ctx!.createGain(); master.connect(ctx!.destination);
  }
  if (ctx!.state === "suspended") ctx!.resume();
  const s = getSettings();
  master!.gain.value = s.muted ? 0 : s.volume * 0.5;
  return ctx;
}

function tone(freq: number, t0: number, dur: number, type: OscillatorType = "sine", vol = 0.3, slideTo?: number) {
  const c = ac(); if (!c || !master) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + t0 + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
  o.connect(g); g.connect(master); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
}
function noise(t0: number, dur: number, vol = 0.2, hp = 800) {
  const c = ac(); if (!c || !master) return;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = "highpass"; f.frequency.value = hp; g.gain.value = vol;
  s.buffer = buf; s.connect(f); f.connect(g); g.connect(master); s.start(c.currentTime + t0);
}

export const sfx = {
  correct(combo = 0) { const b = 660 * Math.pow(2, Math.min(combo, 12) / 24); tone(b, 0, 0.09, "triangle", 0.25); tone(b * 1.5, 0.06, 0.14, "triangle", 0.22); },
  wrong() { tone(160, 0, 0.18, "sawtooth", 0.12, 90); },
  dup() { tone(420, 0, 0.06, "sine", 0.1); },
  click() { tone(1200, 0, 0.03, "square", 0.05); },
  combo(level: number) { [0, 4, 7, 12, 16].slice(0, 2 + Math.min(level, 3)).forEach((s, i) => tone(523 * Math.pow(2, s / 12), i * 0.06, 0.18, "square", 0.12)); },
  reveal() { tone(220, 0, 0.6, "sine", 0.15, 880); noise(0, 0.4, 0.05, 2000); },
  hit() { tone(880, 0, 0.1, "square", 0.15); tone(1320, 0.08, 0.3, "triangle", 0.2); noise(0, 0.15, 0.08, 3000); },
  victory() { [0, 4, 7, 12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), i * 0.12, 0.5, "triangle", 0.2)); tone(784, 0.5, 0.9, "sine", 0.18); },
  sweep() {
    noise(0, 0.6, 0.25, 300); tone(55, 0, 1.2, "sawtooth", 0.25, 110);
    [0, 7, 12, 16, 19, 24].forEach((s, i) => tone(261.6 * Math.pow(2, s / 12), 0.15 + i * 0.07, 1.4, "square", 0.1));
    [0, 4, 7].forEach(s => tone(523 * Math.pow(2, s / 12), 0.7, 1.6, "triangle", 0.15));
  },
  unlock() { [0, 7, 12, 19].forEach((s, i) => tone(880 * Math.pow(2, s / 12), i * 0.05, 0.25, "sine", 0.15)); },
  tick() { tone(1500, 0, 0.02, "square", 0.04); },
};
