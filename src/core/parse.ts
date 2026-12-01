// Answer recognition: normalisation, alias index, and multi-answer splitting.

const CJK = /[㐀-鿿豈-﫿]/;

export function normalize(s: string): string {
  let t = s.normalize("NFKC").toLowerCase().trim();
  t = t.normalize("NFD").replace(/\p{M}+/gu, "");
  t = t.replace(/[()（）\[\]【】「」"“”]/g, "");
  t = t.replace(/&/g, " and ");
  t = t.replace(/[’'`´.·・]/g, "").replace(/[-‐–—_/]/g, " ");
  t = t.replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte");
  t = t.replace(/^the\s+/, "").replace(/\s+/g, " ").trim();
  // spaces between two CJK characters carry no meaning
  t = t.replace(/([\u3400-\u9fff\uf900-\ufaff])\s+(?=[\u3400-\u9fff\uf900-\ufaff])/g, "$1");
  return t;
}

export class NameIndex {
  private map = new Map<string, string>();
  private primary = new Set<string>();
  private ambiguous = new Set<string>();
  maxTokens = 1;
  maxChars = 1;

  /** Primary names win over aliases; an alias claimed by two ids is dropped. */
  add(id: string, names: string[], isPrimary = false) {
    const all = names.flatMap(n => (/['’]/.test(n) ? [n, n.replace(/['’]/g, " ")] : [n]));
    for (const raw of all) {
      const k = normalize(raw);
      if (!k) continue;
      const cur = this.map.get(k);
      if (cur && cur !== id) {
        if (this.primary.has(k) && !isPrimary) continue;
        if (isPrimary && !this.primary.has(k)) { this.map.set(k, id); this.primary.add(k); continue; }
        this.ambiguous.add(k); continue;
      }
      if (this.ambiguous.has(k)) continue;
      this.map.set(k, id);
      if (isPrimary) this.primary.add(k);
      this.maxTokens = Math.max(this.maxTokens, k.split(" ").length);
      if (CJK.test(k)) this.maxChars = Math.max(this.maxChars, k.length);
    }
  }
  lookup(s: string): string | undefined {
    const k = normalize(s);
    return this.ambiguous.has(k) ? undefined : this.map.get(k);
  }
  has(k: string) { return !this.ambiguous.has(k) && this.map.has(k); }
  get(k: string) { return this.ambiguous.has(k) ? undefined : this.map.get(k); }
}

export interface ParseResult { ids: string[]; unknown: string[] }

/**
 * Split one submission into answers.
 * 1. Hard delimiters: , ， ; ； 、 newline tab |
 * 2. A chunk that matches a whole name is taken as is ("United States").
 * 3. Otherwise whitespace tokens are segmented with dynamic programming,
 *    preferring full coverage with the fewest (longest) names, so
 *    "United States United Kingdom" → [USA, GBR] and is never split into
 *    "United" + "States". CJK chunks without spaces are segmented per character.
 */
export function parseAnswers(input: string, idx: NameIndex): ParseResult {
  const ids: string[] = [], unknown: string[] = [];
  for (const chunk of input.split(/[,，;；、\n\r\t|]+/)) {
    const raw = chunk.trim();
    if (!raw) continue;
    const whole = idx.lookup(raw);
    if (whole) { ids.push(whole); continue; }
    const norm = normalize(raw);
    if (!norm) continue;
    // units: each CJK character, or each Latin word
    const units: string[] = [];
    for (const tok of norm.split(" ")) {
      if (CJK.test(tok)) units.push(...Array.from(tok)); else units.push(tok);
    }
    const maxLen = Math.max(idx.maxChars, idx.maxTokens);
    const seg = segment(units, maxLen, idx);
    ids.push(...seg.ids);
    unknown.push(...seg.unknown);
  }
  return { ids, unknown };
}

const isC = (u: string) => CJK.test(u);
function joinUnits(us: string[]) {
  let out = "";
  us.forEach((u, i) => { out += i && !(isC(u) && isC(us[i - 1])) ? " " + u : u; });
  return out;
}
function segment(units: string[], maxLen: number, idx: NameIndex): ParseResult {
  const n = units.length;
  // best[i] = [matchedUnits, -segments] maximised lexicographically for prefix i
  const best: [number, number][] = Array(n + 1).fill(null).map(() => [-1, 0]);
  const back: [number, string | null][] = Array(n + 1).fill(null);
  best[0] = [0, 0];
  const better = (a: [number, number], b: [number, number]) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
  for (let i = 0; i < n; i++) {
    if (best[i][0] < 0) continue;
    // skip one unit as unknown
    const skip: [number, number] = [best[i][0], best[i][1] - 1];
    if (better(skip, best[i + 1])) { best[i + 1] = skip; back[i + 1] = [i, null]; }
    for (let L = 1; L <= maxLen && i + L <= n; L++) {
      const key = joinUnits(units.slice(i, i + L));
      const id = idx.get(key);
      if (!id) continue;
      const cand: [number, number] = [best[i][0] + L, best[i][1] - 1];
      if (better(cand, best[i + L])) { best[i + L] = cand; back[i + L] = [i, id]; }
    }
  }
  const ids: string[] = [], unknownParts: string[] = [];
  let pos = n, pending: string[] = [];
  const flush = () => { if (pending.length) { unknownParts.push(joinUnits(pending.reverse())); pending = []; } };
  while (pos > 0) {
    const [prev, id] = back[pos];
    if (id) { flush(); ids.push(id); } else pending.push(...units.slice(prev, pos).reverse());
    pos = prev;
  }
  flush();
  return { ids: ids.reverse(), unknown: unknownParts.reverse() };
}

import type { Country } from "./data";
export function countryIndex(countries: Country[]): NameIndex {
  const idx = new NameIndex();
  for (const c of countries) idx.add(c.id, [c.en, c.zh], true);
  for (const c of countries) idx.add(c.id, [...c.enAlt, ...c.zhAlt]);
  return idx;
}
export function capitalIndex(countries: Country[]): NameIndex {
  const idx = new NameIndex();
  for (const c of countries) idx.add(c.id, [c.capitals[0].en, c.capitals[0].zh], true);
  for (const c of countries) for (const cap of c.capitals) idx.add(c.id, [cap.en, cap.zh, ...cap.alt]);
  return idx;
}
/** Does `answer` name one of this country's capitals? (context-specific, avoids global ambiguity) */
export function matchesCapital(c: Country, answer: string): boolean {
  const a = normalize(answer);
  if (!a) return false;
  return c.capitals.some(cap => [cap.en, cap.zh, ...cap.alt].some(n => normalize(n) === a));
}
