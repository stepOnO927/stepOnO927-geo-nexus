// Arena v2: no private credentials in the static bundle. The random per-device
// capability is never returned by another player's room state.
import { ONLINE, onlineCfg, setOnline } from "./online";
import type { LonLat } from "./geo";

export type ArenaMode = "capital" | "street" | "scenic";
export type ArenaPhase = "lobby" | "playing" | "reveal" | "finished" | "cancelled";
export interface ArenaMember { id: string; name: string; country: string|null; team: 0|1; ready: boolean; host: boolean; me: boolean; forfeited: boolean; locked: boolean; total: number }
export interface ArenaPrompt { mode: ArenaMode; titleZh: string|null; titleEn: string|null; image: string|null; author: string|null; license: string|null; licenseUrl: string|null; source: string|null; target: LonLat|null }
export interface ArenaPick { id: string; name: string; team: 0|1; pick: LonLat|null; distanceKm: number|null; score: number }
export interface ArenaState { code: string; mode: ArenaMode; phase: ArenaPhase; teamSize: number; rounds: number; round: number; seconds: number; ranked: boolean; publicRoom: boolean; winnerTeam: 0|1|null; serverNow: string; deadline: string|null; revealUntil: string|null; firstLockedAt: string|null; members: ArenaMember[]; prompt: ArenaPrompt|null; scores: ArenaPick[]|null; teamScores: [number,number] }
export type ArenaCatalog = Record<ArenaMode, number>;
export interface ArenaBoardRow { country: string|null; name?: string; zh?: string; en?: string; games: number; wins: number; accuracy: number; points: number }

const TOKEN = "geonexus.arena.token.v2", ROOM = "geonexus.arena.room.v2", COUNTRY = "geonexus.arena.country.v2";
let memoryToken = "";
export function arenaToken(): string {
  if(memoryToken)return memoryToken;
  try { const v=localStorage.getItem(TOKEN); if (v && /^[a-f0-9]{64}$/.test(v)) return memoryToken=v; } catch {}
  const bytes=crypto.getRandomValues(new Uint8Array(32)); memoryToken=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  try { localStorage.setItem(TOKEN,memoryToken); } catch {}
  return memoryToken;
}
export function arenaProfile() { let country=""; try{country=localStorage.getItem(COUNTRY)||"";}catch{} return {name:onlineCfg().name,country}; }
export function storeArenaProfile(name:string,country:string) { const n=setOnline({name}).name; try{localStorage.setItem(COUNTRY,country);}catch{} return {name:n||"Player",country}; }
export function savedArenaRoom() { try{return localStorage.getItem(ROOM)||"";}catch{return "";} }
export function saveArenaRoom(code:string) { try{if(code)localStorage.setItem(ROOM,code);else localStorage.removeItem(ROOM);}catch{} }
export async function arenaAction<T>(action:string,payload:Record<string,unknown>={}):Promise<T> {
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const r=await fetch(ONLINE.url+"/rest/v1/rpc/gn_arena_action",{method:"POST",headers:{apikey:ONLINE.key,"Content-Type":"application/json"},body:JSON.stringify({p_action:action,p_token:arenaToken(),p_payload:payload}),signal:controller.signal});
    const text=await r.text();
    if(!r.ok){let msg=text;try{msg=JSON.parse(text).message||text;}catch{}throw Error(msg||"HTTP "+r.status)}
    return JSON.parse(text) as T;
  }finally{clearTimeout(timer);}
}
export const arenaModeReady=(catalog:ArenaCatalog|null,mode:ArenaMode,rounds:number)=>!!catalog&&catalog[mode]>=(mode==="scenic"?1000:mode==="street"?Math.max(rounds,50):rounds);
export const arenaTimeLeft=(deadline:string|null,serverOffset:number,now=Date.now())=>deadline?Math.max(0,Math.ceil((Date.parse(deadline)-now-serverOffset)/1000)):0;
export const arenaResult=(scores:[number,number],team:number,winner:0|1|null=null)=>winner!==null?(winner===team?"win":"loss"):scores[0]===scores[1]?"draw":scores[team]>scores[1-team]?"win":"loss";
