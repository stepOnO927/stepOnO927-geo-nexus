// CLASSIC II local state: rank, mastery by question category, confusion pairs, daily archive,
// custom challenges, local leaderboards. Lives inside the main profile (localStorage).
// Rewards are written straight into the GDP WARS save when it exists, otherwise queued and
// delivered the next time GDP WARS loads — each reward id only once.
import { submitGlobal, isGlobalBoard } from "../core/online";
import { getProfile, updateProfile } from "../core/store";
import { newClassic, rewardsFor, rewardId, markClaimed, type ClassicState, type Reward } from "./rank";
import type { Cat, Q } from "./questions";
import * as E from "../gdp/engine";

export interface ClassicProfile {
  rank: ClassicState;
  mastery: Record<string, Partial<Record<Cat, [number, number]>>>; // id → category → [correct, total]
  confusion: Record<string, number>;   // "A|B" (asked A, answered B) → count
  pending: { key: string; r: Reward }[]; // rewards waiting for a GDP WARS save
  daily: Record<string, { score: number; at: number; detail: string }>;
  custom: { id: string; name: string; code: string; at: number }[];
  boards: Record<string, { v: number; label: string; at: number }[]>; // local leaderboards (top 10 per key)
  ach: Record<string, number>; reviewPlan?: "auto" | "light" | "intense";
  masteryClaimed: Record<string, number>;
}
export const newClassicProfile = (): ClassicProfile => ({ rank: newClassic(), mastery: {}, confusion: {}, pending: [], daily: {}, custom: [], boards: {}, ach: {}, masteryClaimed: {} });
export function getClassic(): ClassicProfile {
  const p = getProfile() as any; const c = p.classic as ClassicProfile | undefined;
  return c ? { ...newClassicProfile(), ...c, rank: { ...newClassic(), ...c.rank } } : newClassicProfile();
}
export function updateClassic(fn: (c: ClassicProfile) => void) {
  updateProfile(p => { const c = getClassicFrom(p); fn(c); (p as any).classic = c; });
}
function getClassicFrom(p: any): ClassicProfile { const c = p.classic; return c ? { ...newClassicProfile(), ...c, rank: { ...newClassic(), ...c.rank } } : newClassicProfile(); }

// ---------------- mastery & mistakes ----------------
export function recordAnswer(q: Q, ok: boolean, picked?: string) {
  updateClassic(c => {
    for (const m of q.mastery || []) { const e = (c.mastery[m.id] ||= {}); const v = e[m.cat] || [0, 0]; v[1]++; if (ok) v[0]++; e[m.cat] = v; }
    if (!ok && picked && q.answer && picked !== q.answer && /^[A-Z]{3}$/.test(q.answer) && /^[A-Z]{3}$/.test(picked)) { const k = `${q.answer}|${picked}`; c.confusion[k] = (c.confusion[k] || 0) + 1; }
    if (ok && q.answer) for (const k of Object.keys(c.confusion)) if (k.startsWith(q.answer + "|")) { c.confusion[k]--; if (c.confusion[k] <= 0) delete c.confusion[k]; }
  });
}
export const LEVELS: [string, string][] = [["未探索", "Unexplored"], ["初步认识", "Acquainted"], ["熟悉", "Familiar"], ["掌握", "Mastered"], ["精通", "Expert"]];
export const MASTERY_CATS: Cat[] = ["name", "flag", "capital", "locate", "describe", "nature", "history"];
/** Mastery level 0–4 from real answers across several question categories (one lucky flag answer is never "mastered"). */
export function masteryLevel(m: Partial<Record<Cat, [number, number]>> | undefined): number {
  if (!m) return 0;
  const cats = Object.entries(m).filter(([, v]) => v && v[1] > 0) as [Cat, [number, number]][];
  if (!cats.length) return 0;
  const good = cats.filter(([, [ok, tot]]) => tot >= 2 && ok / tot >= 0.7).length;
  const solid = cats.filter(([, [ok, tot]]) => tot >= 3 && ok / tot >= 0.85).length;
  const total = cats.reduce((a, [, [, t]]) => a + t, 0);
  if (solid >= 5 && total >= 15) return 4;
  if (good >= 4 && total >= 10) return 3;
  if (good >= 2 && total >= 5) return 2;
  return 1;
}

// ---------------- local leaderboards ----------------
export function submitBoard(key: string, v: number, label: string) {
  updateClassic(c => { const b = (c.boards[key] ||= []); b.push({ v, label, at: Date.now() }); b.sort((x, y) => y.v - x.v); c.boards[key] = b.slice(0, 10); });
  if (isGlobalBoard(key)) void submitGlobal(key, v, label); // only when the player opted in (see core/online)
}

// ---------------- reward delivery ----------------
/** Deliver rewards into the GDP WARS save (or queue them). Returns how many were applied right now. */
export function deliver(items: { key: string; r: Reward }[]): number {
  let raw: string | null = null; try { raw = localStorage.getItem(E.SAVE_KEY); } catch { /* storage blocked */ }
  const s = raw ? E.validate(JSON.parse(raw)) : null;
  if (!s) { updateClassic(c => { for (const it of items) if (!c.pending.some(p => p.key === it.key)) c.pending.push(it); }); return 0; }
  let n = 0; for (const it of items) if (E.grantClassicReward(s, it.r, it.key)) n++;
  try { localStorage.setItem(E.SAVE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  return n;
}
/** Called by GDP WARS on load: apply everything that was queued while no save existed. */
export function drainPending(s: E.Save): number {
  const c = getClassic(); if (!c.pending.length) return 0;
  let n = 0; for (const it of c.pending) if (E.grantClassicReward(s, it.r, it.key)) n++;
  updateClassic(x => { x.pending = []; });
  return n;
}
/** Claim the first-time reward of a division (only once, ever). */
export function claimDivision(div: number): Reward[] | null {
  let ok = false; updateClassic(c => { ok = markClaimed(c.rank, div); });
  if (!ok) return null;
  const rs = rewardsFor(div); deliver(rs.map((r, i) => ({ key: `${rewardId(div)}#${i}`, r }))); return rs;
}
