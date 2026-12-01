// GDP RACE: geography typing race vs computable AI elites.
import { CFG } from "./config";
import type { Rng } from "../core/rng";
import { shuffle } from "../core/rng";
import { normalize } from "../core/parse";
import { LANDMARKS } from "./content";

export type RaceLang = "zh" | "en";
export interface Word { text: string; accept: string[]; diff: number; kind: string }

const TERMS: [string, string, number][] = [
  ["赤道", "equator", 1], ["经度", "longitude", 2], ["纬度", "latitude", 2], ["半岛", "peninsula", 2], ["海峡", "strait", 2],
  ["群岛", "archipelago", 3], ["高原", "plateau", 2], ["盆地", "basin", 1], ["三角洲", "delta", 2], ["峡湾", "fjord", 3],
  ["火山", "volcano", 1], ["冰川", "glacier", 2], ["季风", "monsoon", 2], ["回归线", "tropic", 3], ["内陆国", "landlocked", 3],
  ["时区", "time zone", 2], ["大陆架", "continental shelf", 4], ["环礁", "atoll", 3], ["地峡", "isthmus", 4], ["飞地", "exclave", 4],
];

/** Builds a deterministic word list for a seed (same list for both players in a 2P race). */
export function buildWords(meta: any, lang: RaceLang, rng: Rng, n = 120): Word[] {
  const words: Word[] = [];
  for (const c of meta.countries) {
    const d = c.tier; // 1–4
    words.push(lang === "zh" ? { text: c.zh, accept: [c.zh, ...c.zhAlt], diff: d, kind: "country" } : { text: c.en, accept: [c.en, ...c.enAlt], diff: d + (c.en.length > 12 ? 1 : 0), kind: "country" });
    const cap = c.capitals[0];
    words.push(lang === "zh" ? { text: cap.zh, accept: [cap.zh], diff: d + 1, kind: "capital" } : { text: cap.en, accept: [cap.en, ...cap.alt], diff: d + 1, kind: "capital" });
  }
  for (const [zh, en, d] of TERMS) words.push(lang === "zh" ? { text: zh, accept: [zh], diff: d, kind: "term" } : { text: en, accept: [en], diff: d, kind: "term" });
  for (const g of LANDMARKS) words.push(lang === "zh" ? { text: g.name[0], accept: [g.name[0]], diff: 3, kind: "landmark" } : { text: g.name[1], accept: [g.name[1]], diff: 3 + (g.name[1].length > 14 ? 1 : 0), kind: "landmark" });
  return shuffle(words, rng).slice(0, n);
}
export const unitsOf = (w: string, lang: RaceLang) => (lang === "zh" ? Array.from(w.replace(/\s/g, "")).length : w.length);
/** Expected time for a word in its own language — languages are never compared on raw speed. */
export const expectedMs = (w: Word, lang: RaceLang) => { const e = CFG.race.expected[lang]; return (e.overhead + e.perChar * unitsOf(w.text, lang)) * 1000; };
export function isCorrect(w: Word, typed: string) { const t = normalize(typed); return t.length > 0 && w.accept.some(a => normalize(a) === t); }

/** GDP gained for one correct word. Depends on speed, streak, difficulty and level — not on character count alone. */
export function wordGain(w: Word, ms: number, combo: number, level: number, lang: RaceLang) {
  const r = CFG.race;
  const speed = Math.max(r.speedFactor[0], Math.min(r.speedFactor[1], expectedMs(w, lang) / Math.max(200, ms)));
  return r.base * (0.6 + 0.4 * w.diff) * (1 + Math.min(combo, r.comboMax) * r.comboStep) * speed * Math.pow(r.levelGrowth, level - 1);
}

export interface Elite { id: string; name: [string, string]; style: [string, string]; speed: number; accuracy: number; curve: (p: number) => number }
// speed = fraction of the expected per-word time the AI needs (lower is faster); curve multiplies speed over race progress p∈[0,1]
export const ELITES: Elite[] = [
  { id: "CHE", name: ["瑞士金融精英", "Swiss Finance Elite"], style: ["稳定输出，很少出错", "Steady, rarely wrong"], speed: 1.0, accuracy: 0.97, curve: () => 1 },
  { id: "JPN", name: ["日本工业精英", "Japanese Industry Elite"], style: ["高速度，持续连击", "Fast, long streaks"], speed: 0.82, accuracy: 0.92, curve: () => 1 },
  { id: "DEU", name: ["德国制造精英", "German Engineering Elite"], style: ["高准确率", "Very accurate"], speed: 0.95, accuracy: 0.99, curve: () => 1 },
  { id: "SGP", name: ["新加坡贸易精英", "Singapore Trade Elite"], style: ["后半段加速", "Accelerates late"], speed: 1.05, accuracy: 0.95, curve: p => (p < 0.5 ? 1.1 : 0.75) },
  { id: "USA", name: ["美国资本精英", "US Capital Elite"], style: ["周期性爆发增长", "Periodic bursts"], speed: 1.0, accuracy: 0.93, curve: p => (Math.floor(p * 6) % 2 === 1 ? 0.65 : 1.2) },
  { id: "LUX", name: ["卢森堡隐藏精英", "Luxembourg Hidden Elite"], style: ["初期缓慢，后期反超", "Slow start, late surge"], speed: 1.0, accuracy: 0.96, curve: p => 1.5 - p * 1.0 },
];

export interface AiEvent { t: number; gain: number; ok: boolean; idx: number }
/**
 * Precomputes the whole AI race from a seed BEFORE the race starts. The schedule is
 * fixed: nothing reacts to the player's score, so the AI can't "rubber-band".
 */
export function aiSchedule(e: Elite, words: Word[], level: number, lang: RaceLang, rng: Rng, seconds = CFG.race.seconds): AiEvent[] {
  const out: AiEvent[] = []; let t = 0, combo = 0, i = 0;
  const lvl = Math.pow(0.97, level - 1); // higher levels: faster AI
  while (i < words.length) {
    const w = words[i]; const p = t / (seconds * 1000);
    const ms = expectedMs(w, lang) * e.speed * e.curve(p) * lvl * (0.85 + rng() * 0.3);
    t += ms; if (t > seconds * 1000) break;
    const ok = rng() < e.accuracy;
    if (ok) { out.push({ t, gain: wordGain(w, ms, combo, level, lang), ok, idx: i }); combo++; i++; }
    else { out.push({ t, gain: 0, ok, idx: i }); combo = 0; t += 500; i++; }
  }
  return out;
}
export const aiScoreAt = (sched: AiEvent[], ms: number) => sched.reduce((a, e) => (e.t <= ms ? a + e.gain : a), 0);
