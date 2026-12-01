// Online services (Supabase project "geo-nexus"): global leaderboards and online duels.
// Only the publishable key is shipped; every write goes through validating SECURITY DEFINER functions.
// Nothing is uploaded unless the player turns on "online" and picks a nickname.
export const ONLINE = { url: "https://yzrxwygsqnnyfnszbjnp.supabase.co", key: "sb_publishable_0e8zTXncws2IdH0tpijHRg_Y_SMVZrV" };
const PKEY = "geonexus.online.v1";

export interface OnlineCfg { id: string; name: string; enabled: boolean }
function uuid(): string {
  if (typeof crypto !== "undefined" && (crypto as any).randomUUID) return (crypto as any).randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); });
}
export function onlineCfg(): OnlineCfg {
  try { const v = JSON.parse(localStorage.getItem(PKEY) || "null"); if (v && v.id) return v; } catch { /* ignore */ }
  const v = { id: uuid(), name: "", enabled: false }; try { localStorage.setItem(PKEY, JSON.stringify(v)); } catch { /* ignore */ } return v;
}
export function setOnline(p: Partial<OnlineCfg>) { const v = { ...onlineCfg(), ...p }; v.name = (v.name || "").replace(/[<>\u0000-\u001f]/g, "").slice(0, 20); try { localStorage.setItem(PKEY, JSON.stringify(v)); } catch { /* ignore */ } return v; }
export const onlineReady = () => { const c = onlineCfg(); return c.enabled && !!c.name.trim(); };

const H = () => ({ apikey: ONLINE.key, "Content-Type": "application/json" });
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${ONLINE.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: H(), body: JSON.stringify(args) });
  const t = await r.text(); if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch { /* keep */ } throw new Error(m); }
  return (t ? JSON.parse(t) : null) as T;
}
async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${ONLINE.url}/rest/v1/${path}`, { headers: H() }); if (!r.ok) throw new Error(await r.text()); return r.json();
}

// ---------------- leaderboards ----------------
export interface GlobalRow { name: string; score: number; detail: string | null; updated_at: string; player: string }
/** Boards that may go online: ranked division, daily challenge, classic modes (scores are 0–1000, rank is div·1000+CRP). */
export const isGlobalBoard = (k: string) => /^(rank:div|daily:\d{4}-\d{2}-\d{2}|mode:[a-z0-9]+)$/.test(k);
export async function submitGlobal(board: string, score: number, detail?: string): Promise<number | null> {
  if (!onlineReady() || !isGlobalBoard(board)) return null;
  const c = onlineCfg();
  try { return await rpc<number>("submit_score", { p_board: board, p_player: c.id, p_name: c.name, p_score: Math.max(0, Math.round(score)), p_detail: (detail || "").slice(0, 60) }); }
  catch { return null; }
}
export const topGlobal = (board: string, n = 50) =>
  get<GlobalRow[]>(`scores?board=eq.${encodeURIComponent(board)}&select=name,score,detail,updated_at,player&order=score.desc,updated_at.asc&limit=${n}`);

// ---------------- duels ----------------
export interface Prog { i: number; score: number; done: boolean }
export interface Room { code: string; seed: number; types: string; diff: number; count: number; host: string; host_name: string; guest: string | null; guest_name: string | null; host_prog: Prog; guest_prog: Prog; status: "waiting" | "playing" | "finished"; public: boolean; created_at: string }
export const duelCreate = (types: string[], diff: number, count: number, pub: boolean) => { const c = onlineCfg(); return rpc<string>("duel_create", { p_player: c.id, p_name: c.name || "Host", p_types: types.join(","), p_diff: diff, p_count: count, p_public: pub }); };
export const duelJoin = (code: string) => { const c = onlineCfg(); return rpc<string>("duel_join", { p_code: code.trim().toUpperCase(), p_player: c.id, p_name: c.name || "Guest" }); };
export const duelQuick = () => { const c = onlineCfg(); return rpc<string>("duel_quick", { p_player: c.id, p_name: c.name || "Player" }); };
export const duelProgress = (code: string, p: Prog) => rpc<null>("duel_progress", { p_code: code, p_player: onlineCfg().id, p_i: p.i, p_score: Math.round(p.score), p_done: p.done });
export const duelRoom = async (code: string) => (await get<Room[]>(`duel_rooms?code=eq.${encodeURIComponent(code.toUpperCase())}&select=*`))[0] || null;
