// Local profile, settings and achievements (localStorage, versioned).
import { useSyncExternalStore } from "react";

export type Lang = "zh" | "en";
export interface Settings { lang: Lang; volume: number; muted: boolean; confetti: boolean; reducedMotion: boolean; numStyle?: "short" | "full" | "sci" }
export interface MatchRecord { mode: string; label: string; score: string; norm: number; grade: string; at: number }
export interface Profile {
  v: 1; xp: number; games: number; answers: number; correct: number;
  best: Record<string, number>;          // mode key → best normalised score ×1000 or raw best
  bestRaw: Record<string, string>;       // display string of best
  history: MatchRecord[];
  wrong: Record<"country" | "flag" | "capital" | "precision", Record<string, number>>;
  mastery: Record<string, [number, number]>; // country id → [correct, total]
  flagsSeen: Record<string, 1>;
  achievements: Record<string, number>;
  counters: Record<string, number>;
  daily: Record<string, string>;         // date → score display
}
const KEY = "geonexus.profile.v1", SKEY = "geonexus.settings.v1";

const defaultSettings = (): Settings => ({
  lang: typeof navigator !== "undefined" && !navigator.language?.startsWith("zh") ? "en" : "zh",
  volume: 0.6, muted: false, confetti: true, numStyle: "short",
  reducedMotion: typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches,
});
const defaultProfile = (): Profile => ({
  v: 1, xp: 0, games: 0, answers: 0, correct: 0, best: {}, bestRaw: {}, history: [],
  wrong: { country: {}, flag: {}, capital: {}, precision: {} }, mastery: {}, flagsSeen: {},
  achievements: {}, counters: {}, daily: {},
});

function read<T>(k: string, d: () => T): T {
  try { const s = localStorage.getItem(k); return s ? { ...d(), ...JSON.parse(s) } : d(); } catch { return d(); }
}
let settings = read(SKEY, defaultSettings);
let profile = read(KEY, defaultProfile);
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(profile)); localStorage.setItem(SKEY, JSON.stringify(settings)); } catch { /* storage full or blocked */ } };

export const getSettings = () => settings;
export const getProfile = () => profile;
export function setSettings(p: Partial<Settings>) { settings = { ...settings, ...p }; save(); emit(); }
export function updateProfile(fn: (p: Profile) => void) { const next = structuredClone(profile); fn(next); profile = next; save(); emit(); }
export function resetProfile() { profile = defaultProfile(); save(); emit(); }
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
export const useSettings = () => useSyncExternalStore(subscribe, getSettings);
export const useProfile = () => useSyncExternalStore(subscribe, getProfile);

export const levelOf = (xp: number) => {
  // level n needs 250·n·(n+1)/2 total XP
  let n = 1; while (250 * n * (n + 1) / 2 <= xp) n++;
  const prev = 250 * (n - 1) * n / 2, next = 250 * n * (n + 1) / 2;
  return { level: n, into: xp - prev, need: next - prev };
};

/** Record per-item outcome (mastery, wrong lists, flagsSeen). */
export function recordItem(kind: "country" | "flag" | "capital" | "precision", id: string, ok: boolean) {
  updateProfile(p => {
    p.answers++; if (ok) p.correct++;
    const m = p.mastery[id] || [0, 0]; m[1]++; if (ok) m[0]++; p.mastery[id] = m;
    const w = p.wrong[kind];
    if (!ok) w[id] = (w[id] || 0) + 1; else if (w[id]) { w[id]--; if (w[id] <= 0) delete w[id]; }
    if (kind === "flag" && ok) p.flagsSeen[id] = 1;
  });
}

export interface FinishInfo { mode: string; label: string; norm: number; score: string; grade: string; xp: number; bestKey?: string; bestVal?: number; higherIsBetter?: boolean }
/** Returns true if this is a new personal best. */
export function recordMatch(f: FinishInfo): boolean {
  let isBest = false;
  updateProfile(p => {
    p.games++; p.xp += Math.max(0, Math.round(f.xp));
    p.history.unshift({ mode: f.mode, label: f.label, score: f.score, norm: f.norm, grade: f.grade, at: Date.now() });
    p.history = p.history.slice(0, 30);
    const key = f.bestKey || f.mode, val = f.bestVal ?? f.norm;
    const cur = p.best[key];
    const better = cur === undefined || (f.higherIsBetter === false ? val < cur : val > cur);
    if (better) { p.best[key] = val; p.bestRaw[key] = f.score; isBest = cur !== undefined || true; }
  });
  return isBest;
}
export function bump(counter: string, by = 1) { updateProfile(p => { p.counters[counter] = (p.counters[counter] || 0) + by; }); return profile.counters[counter]; }
