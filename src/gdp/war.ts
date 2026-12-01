// GDP WARS battle engine v2 — fixed-timestep spatial simulation.
// Attack logic and animation are separate but synchronised through one event
// stream: a unit winds up, fires a projectile, the projectile flies, and damage
// is applied only on impact. Nothing loses HP before something reaches it.
import { CFG, softcap } from "./config";
import { finalize, type Final, type ModMap } from "./combat";
import type { Trigger } from "./content";
import { UNITS, type Fx, type Phase, type PhaseMech, type CivDef } from "./content2";
import type { Rng } from "../core/rng";

export const W = { width: 1000, height: 420, dt: 0.05 };
export const CAPS = { perOwner: 6, team: 12, enemyAdds: 8, projectiles: 260, comboHits: CFG.combat.maxExtraHits };

export type Bullet = "flag" | "fast" | "homing" | "boomerang" | "split" | "pierce" | "giant" | "delayed" | "digits" | "stamp" | "beam" | "roll" | "frisbee" | "slash" | "shock" | "coin" | "arrow" | "cannon" | "emblem";
export type Pose = "idle" | "walk" | "run" | "raise" | "attack" | "hit" | "dodge" | "block" | "counter" | "stun" | "dead" | "dance" | "skill" | "wave" | "charge";

export interface Spec {
  id: string; kind: "hero" | "city" | "summon" | "monster" | "boss" | "add"; side: "P" | "E"; name: [string, string];
  base: { atk: number; hp: number; def: number; spd: number }; mods: ModMap; quality: number;
  melee: boolean; range: number; moveSpeed: number; bullet: Bullet; flag: string;
  triggers?: Trigger[]; flags?: string[]; active?: { cd: number; fx: Fx[] }; ult?: { fx: Fx[] };
  addFx?: { on: "active" | "ult" | "start" | "kill" | "dodge" | "every"; fx: Fx[]; every?: number }[];
  surviveOnce?: number; firstLethalReduce?: number; gearMods?: ModMap; behaviour?: "charge" | "static" | "pass";
  gearIds?: string[]; unitDef?: string; trait?: string; elite?: boolean; continent?: string; monShape?: string; monColor?: string; bossId?: string; stunOnHit?: number; healPerSec?: number;
}
export interface Unit extends Spec {
  uid: number; x: number; y: number; homeX: number; homeY: number; row: number; slot: number;
  maxHp: number; hp: number; shield: number; shieldUntil: number; buffs: { stat: string; add: number; until: number }[];
  dots: { dps: number; until: number; src: number }[]; energy: number; activeReady: number; atkReady: number;
  windup: { until: number; target: number } | null; stunUntil: number; stunLog: number[]; immuneUntil: number;
  guardUntil: number; untargetableUntil: number; invulnUntil: number; tauntUntil: number; markedUntil: number; vulnUntil: number; fallbackUntil: number;
  usedSurvive: number; usedReduce: boolean; dead: boolean; deadAt: number; owner?: number; expireAt?: number;
  pose: Pose; poseUntil: number; flagSet: Set<string>; stacks: Record<string, number>; icd: Record<string, number>;
  lsStart: number; lsHealed: number; dodgeStreak: number; shotCount: number; lastHitAt: number; dash?: { target: number; hits: number; mult: number; phase: "go" | "hit" | "back"; next: number };
  passHit?: Set<number>; lane?: number; queued: { at: number; fn: () => void }[];
}
export interface Proj {
  id: number; from: number; to: number; side: "P" | "E"; x: number; y: number; speed: number; kind: Bullet; flag: string;
  mult: number; skill: boolean; counter: boolean; stunChance?: number; stunDur?: number; interrupt?: boolean; splash?: number;
  pierce: number; bounce: number; returning: boolean; boomerang: boolean; delayUntil: number; noMiss: boolean; hit: number[];
  snap: { atk: number; crit: number; critDmg: number; quality: number; acc: number; pen: number }; merged: number; born: number; bossMove?: string; tx?: number; ty?: number; resolved?: boolean;
}
export interface Zone { id: number; side: "P" | "E"; x: number; y: number; r: number; until: number; kind: "heal" | "burn" | "bossRegen"; pct: number; energy: number; src: number; hpBreak?: number }
export interface Tele { move: Phase["moves"][number]; start: number; impact: number; target: number; lanes?: number[]; hitsLeft: number; nextHit: number }
export type WEv =
  | { t: number; k: "fire"; src: number; kind: Bullet }
  | { t: number; k: "hit"; src: number; dst: number; dmg: number; crit: boolean; counter: boolean; skill: boolean; x: number; y: number; pen: boolean }
  | { t: number; k: "miss"; src: number; dst: number; x: number; y: number; canal?: boolean }
  | { t: number; k: "heal"; dst: number; amt: number; ls?: boolean; src?: number }
  | { t: number; k: "shield"; dst: number; amt: number }
  | { t: number; k: "stun"; dst: number; dur: number }
  | { t: number; k: "death"; dst: number; side: "P" | "E"; elite?: boolean; kind: string }
  | { t: number; k: "skill"; src: number; which: "active" | "ult" | "civ" | "bond" | "node"; name: string }
  | { t: number; k: "summon"; src: number; unit: string; n: number }
  | { t: number; k: "block"; dst: number; perfect: boolean }
  | { t: number; k: "interrupt"; dst: number }
  | { t: number; k: "phase"; dst: number; phase: number; name: [string, string] }
  | { t: number; k: "tele"; src: number; move: string; type: string; impact: number }
  | { t: number; k: "dot"; dst: number; dmg: number }
  | { t: number; k: "loot"; mult: number }
  | { t: number; k: "burrow"; dst: number }
  | { t: number; k: "revive"; dst: number }
  | { t: number; k: "supply"; dst: number; what: string }
  | { t: number; k: "env"; what: string; warn: boolean; until: number; data?: any };

export interface CivRt { def: CivDef; awakened: boolean; energy: number; timers: Record<string, number> }
export interface Tactics { target: "front" | "lowest" | "back" | "summon" | "boss" | "charging"; skills: "auto" | "saveUlt" | "smart"; dodge: boolean }
export const DEFAULT_TACTICS: Tactics = { target: "front", skills: "auto", dodge: false };

// ---------------- the battle ----------------
export class War {
  t = 0; units: Unit[] = []; projs: Proj[] = []; zones: Zone[] = []; ev: WEv[] = []; evBase = 0;
  uidSeq = 1; projSeq = 1; zoneSeq = 1; lootMult = 1; lootUntil = 0;
  redirect = { n: 0, until: 0 }; relocateUntil = 0; teamAura: ModMap = {}; frontAura: ModMap = {};
  bonds = new Set<string>(); civ: CivRt | null = null; tactics: Tactics = DEFAULT_TACTICS;
  controlled = 0; iframesUntil = 0; dodgeReady = 0; blocking = false; blockStartedAt = -9;
  boss: Unit | null = null; phases: Phase[] = []; phase = 0; tele: Tele | null = null; nextMoveAt = 1.6; moveIdx = 0; hitShield = 0; hitShieldUntil = 0;
  bossDRFromAdds = 0; phaseInvulnUntil = 0; wisdom: Record<string, number> = {}; reviveUsed = false; legionHits: [number, number][] = [];
  timers: Record<string, number> = {}; manualBoss = false; env: Env | null = null; bonusTreasury = 0; teamHits = 0; activeLog: number[] = []; pulse: Record<number, { to: number; n: number }> = {}; result: "win" | "lose" | null = null; stats = { shots: 0, impacts: 0, merged: 0, maxProjs: 0, summons: 0 };
  constructor(public rng: Rng, opts: { tactics?: Tactics; bonds?: Iterable<string>; civ?: CivRt | null; manualBoss?: boolean; env?: Env | null } = {}) {
    if (opts.tactics) this.tactics = opts.tactics; if (opts.bonds) this.bonds = new Set(opts.bonds); this.env = opts.env || null;
    this.civ = opts.civ || null; this.manualBoss = !!opts.manualBoss;
  }

  // ---------------- setup ----------------
  add(spec: Spec, x: number, y: number, row = 0, slot = 0, extra: Partial<Unit> = {}): Unit {
    const fin = finalize(spec.base, spec.mods);
    const u: Unit = { ...spec, uid: this.uidSeq++, x, y, homeX: x, homeY: y, row, slot, maxHp: fin.hp, hp: fin.hp, shield: 0, shieldUntil: 0, buffs: [], dots: [],
      energy: 0, activeReady: 2 + this.rng() * 1.5, atkReady: 0.3 + this.rng() * 0.4, windup: null, stunUntil: 0, stunLog: [], immuneUntil: 0, guardUntil: 0,
      untargetableUntil: 0, invulnUntil: 0, tauntUntil: 0, markedUntil: 0, vulnUntil: 0, fallbackUntil: 0, usedSurvive: 0, usedReduce: false, dead: false, deadAt: 0,
      pose: "idle", poseUntil: 0, flagSet: new Set(spec.flags || []), stacks: {}, icd: {}, lsStart: 0, lsHealed: 0, dodgeStreak: 0, shotCount: 0, lastHitAt: -9, queued: [], ...extra };
    this.units.push(u); return u;
  }
  /** Place a team according to a formation (rows front→back). */
  placeTeam(specs: (Spec | null)[], rows: number[]) {
    const xs = rows.length === 1 ? [330] : rows.length === 2 ? [330, 180] : [350, 240, 130];
    let k = 0; const placed: Unit[] = [];
    rows.forEach((n, r) => { for (let i = 0; i < n; i++, k++) { const sp = specs[k]; if (!sp) continue; const y = 70 + ((i + 0.5) / n) * (W.height - 120); placed.push(this.add(sp, xs[r] - (r === 0 ? 0 : 0), y, r, k)); } });
    this.computeAuras(); return placed;
  }
  placeEnemies(specs: Spec[]) {
    specs.forEach((sp, i) => { const back = !sp.melee; const x = (back ? 820 : 660) + (i % 2) * 40; const y = 90 + ((i * 97) % (W.height - 160)); this.add(sp, x, y, back ? 1 : 0, i); });
  }
  setBoss(spec: Spec, phases: Phase[]) { this.boss = this.add(spec, 820, W.height / 2, 0, 0); this.phases = phases; this.phase = 0; this.emit({ t: this.t, k: "phase", dst: this.boss.uid, phase: 0, name: phases[0].name }); }

  heroesP() { return this.units.filter(u => u.side === "P" && (u.kind === "hero" || u.kind === "city")); }
  heroesE() { return this.units.filter(u => u.side === "E" && (u.kind === "hero" || u.kind === "city")); }
  has(flag: string) { return this.heroesP().some(u => !u.dead && u.flagSet.has(flag)); }
  count(flag: string) { return this.heroesP().filter(u => u.flagSet.has(flag)).length; }
  computeAuras() {
    const a: ModMap = {}, f: ModMap = {};
    const addA = (k: string, v: number, m = a) => (m[k] = (m[k] || 0) + v);
    addA("dr", 0.04 * this.count("teamDR"));
    addA("treasury", 0.1 * this.count("teamTreasury"));
    if (this.bonds.has("hantang")) addA("stunRes", 0.2);
    const c = this.civ;
    if (c) {
      const fl = c.def.passive.flag;
      if (fl === "daliRegen") addA("stunRes", 0.2);
      if (fl === "phalanx") addA("dr", 0.1, f);
      if (fl === "xiaDef") addA("defPct", 0.15, f);
      if (fl === "sasCrit") addA("critDmg", 0.2);
      if (fl === "carTrade") addA("treasury", 0.15);
      if (fl === "mingTrade") addA("treasury", 0.2);
      if (c.awakened && c.def.awaken.flag === "helan") addA("dr", 0.08, f);
      if (fl === "tangContinents") {
        const conts = new Set(this.heroesP().map(u => u.continent).filter(Boolean));
        const mult = c.awakened ? 2 : 1;
        const list: [string, number][] = [["atkPct", 0.06], ["crit", 0.04], ["spdPct", 0.05], ["dr", 0.04], ["lifesteal", 0.02], ["cdr", 0.04]];
        list.slice(0, conts.size).forEach(([k, v]) => addA(k, v * mult));
      }
    }
    this.teamAura = a; this.frontAura = f;
  }

  // ---------------- helpers ----------------
  emit(e: WEv) { this.ev.push(e); if (this.ev.length > 6000) { this.ev.splice(0, 3000); this.evBase += 3000; } }
  byId(uid: number) { return this.units.find(u => u.uid === uid); }
  alive(side: "P" | "E") { return this.units.filter(u => u.side === side && !u.dead); }
  enemiesOf(u: Unit) { return this.alive(u.side === "P" ? "E" : "P"); }
  alliesOf(u: Unit) { return this.alive(u.side); }
  targetable(u: Unit) { return !u.dead && this.t >= u.untargetableUntil && this.t >= u.fallbackUntil; }
  setPose(u: Unit, p: Pose, dur = 0.25) { if (u.dead && p !== "dead") return; u.pose = p; u.poseUntil = this.t + dur; }
  stunned(u: Unit) { return this.t < u.stunUntil; }
  frontOf(units: Unit[]) {
    const p = units.filter(u => this.targetable(u)); if (!p.length) return [];
    const minRow = Math.min(...p.map(u => u.row));
    return p.filter(u => u.row === minRow);
  }

  stat(u: Unit): Final & { quality: number; pen: number; procx: number; shieldPow: number; dodgeCounter: number } {
    const m: ModMap = { ...u.mods };
    if (u.side === "P") { for (const [k, v] of Object.entries(this.teamAura)) m[k] = (m[k] || 0) + v; if (u.row === 0) for (const [k, v] of Object.entries(this.frontAura)) m[k] = (m[k] || 0) + v; }
    for (const b of u.buffs) if (b.until > this.t) m[b.stat] = (m[b.stat] || 0) + b.add;
    if (u.stacks.compound) m.atkPct = (m.atkPct || 0) + 0.12 * u.stacks.compound;
    if (u.bossId && this.bossDRFromAdds) m.dr = (m.dr || 0) + this.bossDRFromAdds;
    if (this.env) { m.dodge = (m.dodge || 0) + this.env.dodgeAdd(u); m.crit = (m.crit || 0) + this.env.critAdd(); m.spdPct = (m.spdPct || 0) + this.env.spdAdd(u); for (const [k, v] of Object.entries(this.env.statAdd(u))) m[k] = (m[k] || 0) + v; }
    if (u.side === "P" && u.row === 0 && this.has("axis")) m.dr = (m.dr || 0) + 0.1;
    const f = finalize(u.base, m);
    const q = u.quality * (1 + (m.quality || 0));
    return { ...f, critDmg: f.critDmg + Math.max(0, (q - 100) / 500), quality: q, pen: Math.max(0, Math.min(0.45, (q - 40) / 450)), procx: 1 + (m.procx || 0), shieldPow: 1 + (m.shieldPow || 0), dodgeCounter: m.dodgeCounter || 0 };
  }

  // ---------------- targeting ----------------
  pickTarget(u: Unit, mode?: Tactics["target"]): Unit | undefined {
    const foes = this.enemiesOf(u).filter(x => this.targetable(x));
    if (!foes.length) return undefined;
    if (u.side === "E") {
      const taunt = foes.find(x => x.tauntUntil > this.t); if (taunt) return taunt;
      const front = this.frontOf(foes).filter(x => x.kind !== "summon" || x.behaviour !== "pass");
      const pool = front.length ? front : foes;
      // summons standing in front draw melee fire
      const summ = foes.filter(x => x.kind === "summon" && x.behaviour !== "pass" && x.x > Math.max(...pool.map(p => p.x)) - 5);
      const choice = u.melee && summ.length ? summ : pool;
      return choice[Math.floor(this.rng() * choice.length)];
    }
    const m = mode ?? (u.flagSet.has("interruptShots") ? "charging" : this.tactics.target);
    const by = (f: (x: Unit) => number) => foes.slice().sort((a, b) => f(a) - f(b))[0];
    switch (m) {
      case "lowest": return by(x => x.hp / x.maxHp);
      case "back": return by(x => -x.x);
      case "summon": return foes.find(x => x.kind === "add") || by(x => x.x);
      case "boss": return foes.find(x => x.kind === "boss") || by(x => x.x);
      case "charging": return foes.find(x => x.windup) || (this.tele && this.boss && !this.boss.dead ? this.boss : undefined) || by(x => x.x);
      default: return by(x => x.x);
    }
  }

  // ---------------- firing ----------------
  bulletFor(u: Unit): Bullet { return u.flagSet.has("frisbee") ? "frisbee" : u.bullet; }
  fire(u: Unit, target: Unit, o: { mult?: number; skill?: boolean; counter?: boolean; kind?: Bullet; stunChance?: number; stunDur?: number; delay?: number; noMiss?: boolean; quality?: number } = {}) {
    const s = this.stat(u);
    const kind = o.kind ?? this.bulletFor(u);
    // batching: under heavy load, merge into an in-flight bullet from the same shooter to the same target
    if (this.projs.length >= CAPS.projectiles) {
      const same = this.projs.find(p => p.from === u.uid && p.to === target.uid && !p.returning);
      if (same) { same.mult += o.mult ?? 1; same.merged++; this.stats.merged++; return; }
    }
    const speeds: Partial<Record<Bullet, number>> = { flag: 620, fast: 1000, homing: 560, delayed: 700, boomerang: 560, frisbee: 520, slash: 1400, beam: 5000, roll: 380, digits: 700, stamp: 600, shock: 650, coin: 520, arrow: 900, cannon: 500, giant: 420, emblem: 620, pierce: 900 };
    const p: Proj = {
      id: this.projSeq++, from: u.uid, to: target.uid, side: u.side, x: u.x + (u.side === "P" ? 24 : -24), y: u.y - 18, speed: speeds[kind] ?? 620, kind, flag: u.flag,
      mult: o.mult ?? 1, skill: !!o.skill, counter: !!o.counter, stunChance: o.stunChance, stunDur: o.stunDur,
      pierce: (u.flagSet.has("pierce") ? 1 : 0) + (kind === "slash" || kind === "roll" ? 9 : 0), bounce: kind === "frisbee" ? 2 : u.flagSet.has("bounce") ? 1 : 0,
      returning: false, boomerang: kind === "boomerang" || (kind === "frisbee" && u.flagSet.has("boomerang")) || (this.bonds.has("med") && MED.has(u.id) && this.rng() < 0.3),
      delayUntil: this.t + (o.delay ?? (kind === "delayed" ? 0.35 : 0)), noMiss: !!o.noMiss || kind === "delayed" || kind === "beam",
      hit: [], snap: { atk: s.atk, crit: s.crit, critDmg: s.critDmg, quality: o.quality ?? s.quality, acc: s.acc, pen: s.pen }, merged: 1, born: this.t,
      splash: kind === "stamp" ? 70 : kind === "shock" ? 90 : kind === "cannon" ? 60 : undefined, interrupt: kind === "shock",
    };
    if (this.env) { p.speed *= this.env.projSpeed(p); p.bounce += this.env.extraBounce(); }
    if (kind === "digits") { p.mult *= 0.4; for (let i = 1; i < 3; i++) { const q = { ...p, id: this.projSeq++, y: p.y + i * 8 - 8, delayUntil: this.t + i * 0.06, hit: [] }; this.projs.push(q); } }
    this.projs.push(p); this.stats.shots++; this.stats.maxProjs = Math.max(this.stats.maxProjs, this.projs.length);
    this.emit({ t: this.t, k: "fire", src: u.uid, kind });
  }

  /** A unit's basic attack: wind-up → projectile(s) (ranged) or swing (melee). */
  startAttack(u: Unit) {
    const tg = this.pickTarget(u); if (!tg) return;
    if (u.melee) {
      const reach = u.range + (u.side === "E" && this.bonds.has("island") ? -40 : 0);
      if (Math.abs(tg.x - u.x) > reach + 4) return; // still walking
    }
    const wind = u.kind === "monster" || u.kind === "add" ? 0.35 : u.kind === "summon" ? 0.12 : 0.15;
    u.windup = { until: this.t + wind, target: tg.uid };
    this.setPose(u, u.kind === "monster" || u.kind === "add" ? "charge" : "raise", wind);
  }
  releaseAttack(u: Unit) {
    const w = u.windup!; u.windup = null;
    let tg = this.byId(w.target); if (!tg || !this.targetable(tg)) tg = this.pickTarget(u); if (!tg) return;
    const s = this.stat(u);
    u.atkReady = this.t + 1 / s.spd;
    this.setPose(u, "attack", 0.2);
    if (u.flagSet.has("setTransit")) u.buffs.push({ stat: "dodge", add: 0.15, until: this.t + 0.5 });
    u.energy = Math.min(100, u.energy + CFG.combat.energyOnAttack * this.energyMult(u));
    if (u.melee) { this.impact(this.meleePacket(u, tg, 1), tg); return; }
    let mult = 1; u.shotCount++;
    if (u.flagSet.has("fourth") && u.shotCount % 4 === 0) mult = 3;
    if (u.id === "IND" && u.side === "P") { u.stacks.ind = (u.stacks.ind || 0) + 1; if (u.stacks.ind >= 40) { u.stacks.ind = 0; this.run(u, [{ k: "volley", n: 20, mult: 0.6 }]); this.emit({ t: this.t, k: "skill", src: u.uid, which: "node", name: "IND" }); } }
    if (u.flagSet.has("random404") && this.rng() < 0.1) this.run(u, [{ k: "randomPick" }]);
    this.fire(u, tg, { mult });
    if (u.flagSet.has("extraBullet")) this.fire(u, tg, { mult: 0.6, delay: 0.06 });
    // combo chain: capped extra bullets with decaying chance
    for (let d = 0; d < CAPS.comboHits; d++) {
      if (this.rng() >= s.combo * Math.pow(CFG.combat.comboDecay, d)) break;
      this.fire(u, tg, { mult: mult * (u.flagSet.has("comboBonus") ? 1.2 : 1), delay: 0.08 * (d + 1) });
    }
    if (u.owner === undefined && u.side === "P" && u.flagSet.has("swarmSync")) for (const m of this.units) if (m.owner === u.uid && !m.dead && m.unitDef === "miniNauru") this.fire(m, tg, { delay: 0.05 });
    // gear "on attack" triggers (normal attacks only)
    this.fireTriggers(u, "attack", tg);
  }
  meleePacket(u: Unit, tg: Unit, mult: number): Proj {
    const s = this.stat(u);
    return { id: 0, from: u.uid, to: tg.uid, side: u.side, x: tg.x, y: tg.y, speed: 0, kind: "flag", flag: u.flag, mult, skill: false, counter: false, pierce: 0, bounce: 0, returning: false, boomerang: false, delayUntil: 0, noMiss: false, hit: [], snap: { atk: s.atk, crit: s.crit, critDmg: s.critDmg, quality: s.quality, acc: s.acc, pen: s.pen }, merged: 1, born: this.t, stunChance: u.stunOnHit };
  }
  energyMult(u: Unit) { return (1 + (u.side === "P" ? 0.15 * this.count("teamEnergy") + (this.civ?.awakened && this.civ.def.awaken.flag === "yam" ? 0.2 : 0) : 0)) * (this.env ? this.env.energyMult(u) : 1); }

  // ---------------- impacts ----------------
  impact(p: Proj, d: Unit) {
    const a = this.byId(p.from);
    if (d.dead) return;
    this.stats.impacts++;
    // Venice canals: divert an enemy projectile aimed at the team
    if (p.side === "E" && d.side === "P" && p.speed > 0) {
      if (this.redirect.n > 0 && this.t < this.redirect.until) { this.redirect.n--; this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y, canal: true }); return; }
      if (this.has("canal") && (this.timers.canal ?? 0) <= this.t) { this.timers.canal = this.t + 10; this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y, canal: true }); return; }
    }
    if (!this.targetable(d)) { this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y }); return; }
    // the player-controlled unit: dodge i-frames and blocking also work against projectiles
    if (this.manualBoss && d.uid === this.controlled && p.side === "E" && !p.resolved) {
      if (this.t < this.iframesUntil) { this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y }); this.setPose(d, "dodge", 0.3); return; }
      if (this.blocking) { p = { ...p, mult: p.mult * (1 - CFG.boss.blockDR) }; this.emit({ t: this.t, k: "block", dst: d.uid, perfect: false }); }
    }
    if (p.speed > 0 && p.side !== d.side && d.flagSet.has("pisa") && this.rng() < 0.06) { this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y }); return; }
    if (p.side === "E" && d.side === "P" && p.speed > 0 && ["flag", "fast", "slash", "beam", "pierce", "giant", "coin"].includes(p.kind)) {
      const ckg = this.heroesP().some(u => !u.dead && u.buffs.some(b => b.stat === "floors8d" && b.until > this.t)) ? 0.35 : this.has("floors") ? 0.15 : 0;
      if (ckg && this.rng() < ckg) { this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y, canal: true }); return; }
    }
    const sd = this.stat(d);
    const hitChance = p.noMiss ? 1 : Math.max(CFG.combat.minHitChance, 1 - sd.dodge / Math.max(0.5, p.snap.acc) + (this.env ? this.env.accMod(a, d, p, this) : 0));
    if (this.rng() > hitChance) { this.onDodge(d, a, p); return; }
    const crit = this.rng() < p.snap.crit;
    let critDmg = p.snap.critDmg; if (a && a.icd.critRhythm && a.icd.critRhythm > this.t) critDmg += 0.4;
    let dmg = p.snap.atk * p.mult * (CFG.combat.defK / (CFG.combat.defK + sd.def * (1 - p.snap.pen))) * (crit ? critDmg : 1);
    if (d.markedUntil > this.t) dmg *= 1.25;
    if (this.env) dmg *= this.env.dmgMult(a, d, p, this);
    if (a?.flagSet.has("techSatnav") && (p.kind === "delayed" || p.kind === "homing")) dmg *= 1.2;
    if (a && a.kind === "summon" && a.owner !== undefined) { const o = this.byId(a.owner); if (o && !o.dead && o.flagSet.has("setMicro") && (o.icd.setMicro ?? -9) <= this.t) { o.icd.setMicro = this.t + 1; this.fire(o, d, { mult: 0.8 }); } }
    if (d === this.boss && this.env && a?.side === "P" && this.heroesP().some(u => u.flagSet.has("setMall")) && ++this.env.hype % 20 === 0) this.env.coins++;
    if (a?.flagSet.has("pulse")) { const pl = (this.pulse[a.uid] ||= { to: 0, n: 0 }); if (pl.to === d.uid) pl.n = Math.min(10, pl.n + 1); else { pl.to = d.uid; pl.n = 0; } dmg *= 1 + 0.03 * pl.n; }
    if (d.vulnUntil > this.t) dmg *= 1.3;
    if (a?.flagSet.has("bossBonus") && d.kind === "boss") dmg *= 1.25;
    if (p.side === "E" && d.side === "P" && p.bossMove && this.civ?.def.passive.flag === "wisdom") {
      const cap = this.civ.awakened ? 0.45 : 0.3; dmg *= 1 - Math.min(cap, (this.wisdom[p.bossMove] || 0) * 0.1);
    }
    if (crit && a?.flagSet.has("critRhythmFlag")) a.icd.critRhythm = this.t + 2;
    const dealt = this.applyDamage(a, d, dmg, p);
    this.emit({ t: this.t, k: "hit", src: p.from, dst: d.uid, dmg: dealt, crit, counter: p.counter, skill: p.skill, x: d.x, y: d.y, pen: p.snap.pen > 0.25 });
    if (!d.dead && d.pose !== "block") this.setPose(d, "hit", 0.18);
    if (a && a.side === "P" && dealt > 0) {
      this.env?.onTeamHit(this, p.counter); if (crit) this.env?.onCrit(this, a);
      if (a.flagSet.has("treasuryOnHit")) this.bonusTreasury += Math.max(1, p.snap.atk * 0.05);
      if (a.flagSet.has("chill") && this.rng() < 0.15) d.buffs.push({ stat: "spdPct", add: -0.2, until: this.t + 3 });
      if (this.has("rhythm") && ++this.teamHits % 30 === 0) for (const u of this.heroesP()) if (!u.dead) u.buffs.push({ stat: "spdPct", add: 0.15, until: this.t + 5 });
    }
    if (d.side === "P" && dealt > 0 && d.kind !== "summon") this.env?.onTeamHurt(this);
    if (d.id === "RUS" && a && !d.dead && this.rng() < 0.15) a.buffs.push({ stat: "spdPct", add: -0.2, until: this.t + 3 });
    d.lastHitAt = this.t;
    if (a) {
      // lifesteal, capped per second
      const sa = this.stat(a);
      if (sa.lifesteal > 0 && dealt > 0) {
        if (this.t - a.lsStart >= 1) { a.lsStart = this.t; a.lsHealed = 0; }
        const room = CFG.combat.lifestealPerSecondCap * a.maxHp - a.lsHealed; const h = Math.min(room, dealt * sa.lifesteal);
        if (h > 0) { a.lsHealed += h; this.heal(a, h, true, d.uid); }
      }
      // status application scales with attack quality
      const qMul = 0.8 + Math.min(0.6, p.snap.quality / 500);
      const sc = (p.stunChance ?? (p.counter || p.skill ? 0 : sa.stun)) * qMul * (1 - sd.stunRes);
      if (sc > 0 && this.rng() < sc) this.applyStun(d, (p.stunDur ?? 1) * (a.flagSet.has("longStun") ? 1.3 : 1));
      if ((p.interrupt || a.flagSet.has("interruptShots")) && (d.windup || (d === this.boss && this.tele?.move.type === "channel"))) this.interrupt(d);
      if (a.flagSet.has("knockback") && d.melee && d.side === "E" && d.kind !== "boss") d.x = Math.min(W.width - 40, d.x + 40);
      if (a.flagSet.has("pizzaBurn") && p.kind === "frisbee" && this.rng() < 0.2) d.dots.push({ dps: p.snap.atk * 0.3, until: this.t + 3, src: a.uid });
      a.energy = Math.min(100, a.energy + (p.skill ? 0 : 1) * this.energyMult(a));
      if (crit) this.fireTriggers(a, "crit", d);
      if (a.side === "P" && this.civ) this.civ.energy = Math.min(100, this.civ.energy + 0.6);
      if (a.side === "P" && !p.counter && this.civ?.def.passive.flag === "legionSync") this.legionCheck(a);
    }
    d.energy = Math.min(100, d.energy + CFG.combat.energyOnHurt * this.energyMult(d));
    if (!d.dead) { this.fireTriggers(d, "hurt", a); if (d.hp < d.maxHp * 0.4) this.fireTriggers(d, "lowHp", a); }
    if (d.side === "P" && !d.dead) this.allySupport(d);
    if (d.trait === "thorns" && a && !p.counter) this.applyDamage(d, a, dealt * (d.kind === "boss" ? 0.03 : 0.15), null);
    // splash
    if (p.splash) for (const o of this.enemiesOfSide(p.side)) if (o !== d && Math.hypot(o.x - d.x, o.y - d.y) < p.splash) { const dd = this.applyDamage(a, o, dmg * 0.5, p); if (p.interrupt && (o.windup || (o === this.boss && this.tele?.move.type === "channel"))) this.interrupt(o); this.emit({ t: this.t, k: "hit", src: p.from, dst: o.uid, dmg: dd, crit: false, counter: false, skill: p.skill, x: o.x, y: o.y, pen: false }); }
    // counter (from the defender; never chained)
    if (!p.counter && a && !a.dead && !d.dead) {
      const swiss = d.side === "P" && this.heroesP().find(u => !u.dead && u.flagSet.has("teamCounter") && u.buffs.some(b => b.stat === "ultActive" && b.until > this.t) && u !== d);
      const bossCd = d.kind === "boss" && (d.icd.counter ?? -9) > this.t; // a boss counters at most every 0.8 s (a squad fires many bullets)
      if (!bossCd && (d.guardUntil > this.t || this.rng() < sd.counter)) { if (d.kind === "boss") d.icd.counter = this.t + 0.8; this.counter(d, a); }
      else if (swiss) this.counter(swiss, a);
    }
  }
  enemiesOfSide(side: "P" | "E") { return this.alive(side === "P" ? "E" : "P"); }
  onDodge(d: Unit, a: Unit | undefined, p: Proj) {
    this.emit({ t: this.t, k: "miss", src: p.from, dst: d.uid, x: d.x, y: d.y });
    this.setPose(d, "dodge", 0.3);
    d.dodgeStreak++;
    this.fireTriggers(d, "dodge", a);
    for (const fx of d.addFx || []) if (fx.on === "dodge") this.run(d, fx.fx);
    if (d.flagSet.has("dodgeSpeed")) d.buffs.push({ stat: "spdPct", add: 0.3, until: this.t + 1.5 });
    if (a && !a.dead && d.flagSet.has("dodgeShot")) this.fire(d, a, { quality: this.stat(d).quality * 1.5, mult: 1.2, noMiss: d.flagSet.has("titan") && d.buffs.some(b => b.stat === "ultActive" && b.until > this.t) });
    if (d.flagSet.has("vanish") && d.dodgeStreak >= 3) { d.dodgeStreak = 0; d.untargetableUntil = this.t + 2; }
    if (d.side === "P" && a && !a.dead) {
      const sync = this.bonds.has("micro") ? this.heroesP().filter(u => u !== d && !u.dead && MICRO.has(u.id)) : this.heroesP().filter(u => u !== d && !u.dead && u.flagSet.has("microSync") && MICRO.has(d.id));
      for (const u of sync) this.fire(u, a, { mult: 0.8 });
    }
    if (!p.counter && a && !a.dead && (this.stat(d).dodgeCounter > 0 || this.rng() < this.stat(d).counter)) this.counter(d, a);
  }
  counter(d: Unit, a: Unit) {
    this.setPose(d, "counter", 0.25);
    if (d.flagSet.has("crabCounter") && this.rng() < 0.2) this.spawnSummon(d, "crabAlly", 1, 8);
    const timed = d.flagSet.has("timedCounter") && this.t - d.lastHitAt < 0.5 ? 2 : 1;
    const titan = d.flagSet.has("titan") && d.buffs.some(b => b.stat === "ultActive" && b.until > this.t);
    if (d.melee && Math.abs(a.x - d.x) < d.range + 10) this.impact({ ...this.meleePacket(d, a, timed), counter: true, snap: { ...this.meleePacket(d, a, timed).snap, crit: titan ? 1 : this.stat(d).crit } }, a);
    else this.fire(d, a, { counter: true, mult: timed, kind: d.flagSet.has("homingCounter") ? "delayed" : "fast", noMiss: d.flagSet.has("homingCounter") });
  }
  applyDamage(a: Unit | null | undefined, d: Unit, raw: number, p: Proj | null): number {
    if (d.dead) return 0;
    if (d.invulnUntil > this.t || (d === this.boss && this.t < this.phaseInvulnUntil)) return 0;
    if (d === this.boss && this.hitShield > 0 && this.t < this.hitShieldUntil) { this.hitShield--; if (this.hitShield === 0) this.emit({ t: this.t, k: "interrupt", dst: d.uid }); return 0; }
    const sd = this.stat(d);
    let dmg = raw * (1 - sd.dr);
    // Mongol steppe mobility / relocation: less area damage
    if (d.side === "P" && p && p.splash) { if (this.t < this.relocateUntil) return 0; if (this.civ?.def.passive.flag === "steppe") dmg *= 0.7; }
    // Istanbul: share front-row damage to the healthiest back-row ally
    if (d.side === "P" && d.row === 0 && this.has("bosphorus")) {
      const back = this.alive("P").filter(u => u.row > 0 && (u.kind === "hero" || u.kind === "city")).sort((x, y) => y.hp / y.maxHp - x.hp / x.maxHp)[0];
      if (back && back.hp / back.maxHp > 0.4) { const share = dmg * 0.15; dmg -= share; back.hp = Math.max(1, back.hp - share); }
    }
    if (d.shield > 0 && d.shieldUntil > this.t) { const ab = Math.min(d.shield, dmg); d.shield -= ab; dmg -= ab; }
    if (dmg >= d.hp) {
      if (d.flagSet.has("burrow") && d.usedSurvive < (d.flagSet.has("burrow2") ? 2 : 1)) {
        d.usedSurvive++; d.untargetableUntil = this.t + 2; d.hp = Math.max(1, d.hp); this.heal(d, d.maxHp * 0.2); this.emit({ t: this.t, k: "burrow", dst: d.uid });
        if (d.flagSet.has("burrowBlast")) d.queued.push({ at: this.t + 2, fn: () => this.run(d, [{ k: "dmg", mult: 2.5, aoe: true }]) });
        return 0;
      }
      if (d.firstLethalReduce && !d.usedReduce) { d.usedReduce = true; dmg *= 1 - d.firstLethalReduce; }
      if (dmg >= d.hp && d.surviveOnce && d.usedSurvive === 0) { d.usedSurvive++; d.hp = Math.max(1, d.maxHp * d.surviveOnce); if (d.id === "SMR") d.buffs.push({ stat: "dr", add: 0.6, until: this.t + 4 }); return 0; }
    }
    d.hp -= dmg;
    if (d.hp <= 0) this.kill(d, a || undefined);
    return dmg;
  }
  kill(d: Unit, a?: Unit) {
    if (d.dead) return;
    // Sustain route Lv100: the first fallen hero revives once
    if (d.side === "P" && (d.kind === "hero" || d.kind === "city") && !this.reviveUsed && this.has("revive")) { this.reviveUsed = true; d.hp = d.maxHp * 0.3; this.emit({ t: this.t, k: "revive", dst: d.uid }); return; }
    d.hp = 0; d.dead = true; d.deadAt = this.t; d.windup = null; this.setPose(d, "dead", 99);
    this.emit({ t: this.t, k: "death", dst: d.uid, side: d.side, elite: d.elite, kind: d.kind });
    if (d.trait === "split" && !d.flagSet.has("child") && this.alive("E").length < CAPS.enemyAdds) {
      for (const dy of [-30, 30]) this.add({ ...d, kind: "monster", base: { ...d.base, hp: d.base.hp * 0.3 }, flags: ["child"], trait: "none", elite: false } as Spec, d.x, Math.max(60, Math.min(W.height - 40, d.y + dy)));
    }
    this.env?.onKill(this, d);
    if (d.side === "E" && MACHINES.has(d.monShape || "")) {
      const owner = this.heroesP().find(u => !u.dead && (u.flagSet.has("revival") || this.bonds.has("revival")));
      if (owner) this.spawnSummon(owner, owner.flagSet.has("revival") ? "car" : "robot", 1, 8);
    }
    if (a && !a.dead) {
      this.fireTriggers(a, "kill", d);
      for (const fx of a.addFx || []) if (fx.on === "kill") this.run(a, fx.fx);
      if (a.flagSet.has("random")) this.randomBuff(a);
      if (a.flagSet.has("kickReset") && a.dash && (a.icd.kickReset ?? -9) <= this.t) { a.icd.kickReset = this.t + 6; a.activeReady = this.t; }
      if (a.side === "P" && this.civ) this.civ.energy = Math.min(100, this.civ.energy + (this.civ.def.passive.flag === "aztKills" ? 13 : 5));
    }
    if (d === this.boss) this.tele = null;
  }
  heal(u: Unit, amt: number, ls = false, src?: number) {
    if (u.dead || amt <= 0) return; const b = u.hp; u.hp = Math.min(u.maxHp, u.hp + amt);
    if (u.hp > b) this.emit({ t: this.t, k: "heal", dst: u.uid, amt: u.hp - b, ls, src });
  }
  giveShield(u: Unit, pct: number, dur: number, src?: Unit) {
    const pow = src ? this.stat(src).shieldPow : 1;
    const amt = Math.min(u.maxHp * CFG.combat.shieldCap, (u.shieldUntil > this.t ? u.shield : 0) + u.maxHp * pct * pow);
    u.shield = amt; u.shieldUntil = this.t + dur; this.emit({ t: this.t, k: "shield", dst: u.uid, amt });
  }
  applyStun(d: Unit, dur: number) {
    if (d.dead || this.t < d.immuneUntil) return;
    if (d.side === "P" && d.row === 0 && this.civ?.awakened && this.civ.def.awaken.flag === "testudo" && d.buffs.some(b => b.stat === "wall" && b.until > this.t)) return;
    const c = CFG.combat.stunDR;
    d.stunLog = d.stunLog.filter(x => this.t - x < c.window);
    const n = d.stunLog.length, dd = Math.min(3, dur) * Math.pow(c.mult, n);
    d.stunLog.push(this.t); d.stunUntil = Math.max(d.stunUntil, this.t + dd); d.windup = null;
    if (n + 1 >= c.immuneAfter) { d.immuneUntil = d.stunUntil + c.immuneTime; d.stunLog = []; } // immunity starts when the current stun ends
    this.setPose(d, "stun", dd);
    this.emit({ t: this.t, k: "stun", dst: d.uid, dur: dd });
    if (d === this.boss && this.tele?.move.type === "channel") this.interrupt(d);
  }
  interrupt(d: Unit) {
    if (d.windup) { d.windup = null; d.atkReady = this.t + 0.6; this.emit({ t: this.t, k: "interrupt", dst: d.uid }); }
    if (d === this.boss && this.tele && this.tele.move.type === "channel" && this.t < this.tele.impact) { this.tele = null; d.vulnUntil = this.t + 3; this.nextMoveAt = this.t + 1.4; this.emit({ t: this.t, k: "interrupt", dst: d.uid }); }
  }
  fireTriggers(u: Unit, on: Trigger["on"], other?: Unit) {
    if (!u.triggers || u.dead) return;
    const px = this.stat(u).procx;
    u.triggers.forEach((tr, i) => {
      if (tr.on !== on) return;
      const key = "tr" + i;
      if (tr.icd && (u.icd[key] ?? -1e9) > this.t) return;
      if (tr.chance !== undefined && this.rng() >= tr.chance * px) return;
      if (tr.icd) u.icd[key] = this.t + tr.icd;
      this.run(u, tr.fx as Fx[]);
    });
  }
  randomBuff(u: Unit) {
    const opts = ["atkPct", "crit", "spdPct", "shield"]; const k = opts[Math.floor(this.rng() * 4)]; const v = 0.1 + this.rng() * 0.15;
    if (k === "shield") this.giveShield(u, v, 8, u); else u.buffs.push({ stat: k, add: v, until: this.t + 8 });
  }
  /** Ally-protection mechanics that react when a teammate is hurt. */
  allySupport(d: Unit) {
    const low = d.hp < d.maxHp * 0.3;
    if (low && (d.icd.guard ?? -9) <= this.t) {
      const g = this.heroesP().find(u => !u.dead && u.flagSet.has("guardAlly"));
      if (g) { d.icd.guard = this.t + 12; this.giveShield(d, 0.2, 6, g); }
    }
    if (low && this.bonds.has("finance") && (d.icd.fin ?? -9) <= this.t) {
      const cost = this.has("cheapShield") ? 20 : 40;
      const payer = this.heroesP().filter(u => !u.dead && FIN.has(u.id) && u.energy >= cost)[0];
      if (payer) { payer.energy -= cost; d.icd.fin = this.t + 10; this.giveShield(d, 0.3, 6, payer); this.emit({ t: this.t, k: "skill", src: payer.uid, which: "bond", name: "finance" }); }
    }
    if (low && (d.icd.setFin ?? -9) <= this.t && this.heroesP().some(u => !u.dead && u.flagSet.has("setFinance"))) { d.icd.setFin = this.t + 15; this.giveShield(d, 0.25, 6); }
    const c = this.civ;
    if (c && low && c.def.passive.flag === "pharaoh" && (d.icd.pharaoh ?? -9) <= this.t) { d.icd.pharaoh = this.t + 20; this.giveShield(d, 0.3, 6); if (c.awakened) this.heal(d, d.maxHp * 0.15); }
    if (c && d.hp < d.maxHp * 0.25 && c.def.passive.flag === "incaRoads" && (d.icd.inca ?? -9) <= this.t) { d.icd.inca = this.t + 15; d.fallbackUntil = this.t + 3; }
    if (this.has("sanctuary") && (this.timers.sanct ?? 0) <= this.t && low) { this.timers.sanct = this.t + 15; d.invulnUntil = this.t + 1.5; }
  }
  legionCheck(a: Unit) {
    this.legionHits = this.legionHits.filter(([, t]) => this.t - t < 2); this.legionHits.push([a.uid, this.t]);
    const distinct = new Set(this.legionHits.map(([u]) => u)).size;
    if (distinct >= 3 && (this.timers.legion ?? 0) <= this.t) { this.timers.legion = this.t + 6; this.legionHits = []; this.spawnSummon(a, "legion", 1, 8, true); }
  }

  // ---------------- effects ----------------
  run(u: Unit, fxs: Fx[], scale = 1) {
    let stackBonus = 0;
    const team = () => this.alive(u.side).filter(x => x.kind === "hero" || x.kind === "city");
    for (const e of fxs) {
      switch (e.k) {
        case "dmg": {
          const foes = this.enemiesOf(u).filter(x => this.targetable(x)); if (!foes.length) break;
          const tgs = e.aoe ? foes : [this.pickTarget(u) || foes[0]];
          for (let h = 0; h < (e.hits ?? 1); h++) for (const t of tgs) this.fire(u, t, { mult: (e.mult + stackBonus) * scale, skill: true, kind: e.mult >= 3 ? "giant" : undefined, stunChance: e.stunChance, stunDur: e.stunDur, delay: h * 0.09 });
          break;
        }
        case "volley": {
          const foes = this.enemiesOf(u).filter(x => this.targetable(x)); if (!foes.length) break;
          for (let i = 0; i < e.n; i++) this.fire(u, foes[i % foes.length], { mult: e.mult * scale, skill: true, delay: i * 0.05 });
          break;
        }
        case "buff": u.buffs.push({ stat: e.stat, add: e.add * scale, until: this.t + e.dur }); break;
        case "shield": this.giveShield(u, e.pct * scale, e.dur, u); break;
        case "heal": this.heal(u, u.maxHp * e.pct * scale); break;
        case "cleanse": for (const x of team()) { x.dots = []; if (x.stunUntil > this.t) { x.stunUntil = this.t; x.pose = "idle"; } } break;
        case "summon": this.spawnSummon(u, e.name === "tbm" ? "tbm" : "robot", 1 + Math.floor(e.aps), e.dur); break;
        case "summonUnit": {
          let n = e.n;
          if (e.unit === "miniNauru" && u.flagSet.has("pacificLeague")) n += Math.min(2, team().filter(x => x !== u && ISLANDS.has(x.id)).length);
          if (e.unit === "elephant" && this.civ?.awakened && this.civ.def.awaken.flag === "twoElephants" && u.kind === "summon") n += 1;
          this.spawnSummon(u, e.unit, n, e.dur);
          break;
        }
        case "dot": { const atk = this.stat(u).atk; for (const t of this.enemiesOf(u)) t.dots.push({ dps: atk * e.pct * scale, until: this.t + e.dur, src: u.uid }); break; }
        case "guardCounter": u.guardUntil = this.t + e.dur; break;
        case "resetCd": u.activeReady = this.t; break;
        case "stack": u.stacks[e.id] = Math.min(e.max, (u.stacks[e.id] || 0) + 1); break;
        case "consumeStacks": stackBonus = (u.stacks[e.id] || 0) * e.multPerStack; u.stacks[e.id] = 0; break;
        case "loot": this.lootMult = Math.max(this.lootMult, e.treasuryMult); this.lootUntil = this.t + 10; this.emit({ t: this.t, k: "loot", mult: e.treasuryMult }); break;
        case "teamShield": for (const x of team()) if (!e.front || x.row === 0) { this.giveShield(x, e.pct * scale, e.dur, u); if (e.front) x.buffs.push({ stat: "wall", add: 1, until: this.t + e.dur }); } break;
        case "teamHeal": for (const x of team()) this.heal(x, x.maxHp * e.pct * scale); break;
        case "teamBuff": for (const x of team()) if (!e.front || x.row === 0) x.buffs.push({ stat: e.stat, add: e.add * scale, until: this.t + e.dur }); break;
        case "zone": { const c = team(); const cx = c.reduce((s, x) => s + x.x, 0) / Math.max(1, c.length), cy = W.height / 2;
          const at = e.kind === "burn" ? this.enemiesOf(u)[0] : null;
          this.zones.push({ id: this.zoneSeq++, side: u.side, x: at ? at.x : cx, y: at ? at.y : cy, r: e.r, until: this.t + e.dur, kind: e.kind, pct: e.pct, energy: e.energy || 0, src: u.uid }); break; }
        case "redirect": this.redirect = { n: this.redirect.n + e.n, until: this.t + e.dur }; break;
        case "dash": { const tg = this.pickTarget(u); if (tg) { u.dash = { target: tg.uid, hits: e.hits, mult: e.mult, phase: "go", next: this.t }; this.setPose(u, "run", 1); } break; }
        case "markBack": { const foes = this.enemiesOf(u); const mx = Math.max(...foes.map(f => f.x)); for (const f of foes) if (f.x >= mx - 60 || f.row > 0) f.markedUntil = this.t + e.dur; break; }
        case "invuln": { const tg = e.lowest ? team().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 1) : team(); for (const x of tg) { x.invulnUntil = this.t + e.dur; if (e.lowest) this.heal(x, x.maxHp * 0.3); } break; }
        case "supply": for (const x of team()) this.supply(x); break;
        case "relocate": this.relocateUntil = this.t + e.dur; break;
        case "randomPick": { const r = Math.floor(this.rng() * 4); this.run(u, [[{ k: "dmg", mult: 6 }], [{ k: "teamShield", pct: 0.2, dur: 8 }], [{ k: "teamHeal", pct: 0.2 }], [{ k: "resetCd" }]][r] as Fx[], scale); break; }
        case "allyBuff": { const c = team(); const x = c[Math.floor(this.rng() * c.length)]; if (x) for (const [k, v] of e.buffs) x.buffs.push({ stat: k, add: v * scale, until: this.t + e.dur }); break; }
        case "reform": { // Beijing: lowest-HP front-liner swaps place with the healthiest back-liner
          const t2 = team(); const f = t2.filter(x => x.row === 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; const bk = t2.filter(x => x.row > 0).sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp)[0];
          if (f && bk && f.hp / f.maxHp < bk.hp / bk.maxHp) this.swapPlaces(f, bk); break; }
        case "gadget": { const r = Math.floor(this.rng() * 3); this.spawnSummon(u, r === 0 ? "robot" : r === 1 ? "drone" : "tower", r === 2 ? 1 : 2, 10); break; }
        case "salvage": { const dead = this.units.filter(x => x.side !== u.side && x.dead && x.kind !== "boss" && x.kind !== "summon").slice(-e.n); for (const x of dead) this.spawnSummon(u, "robot", 1, 10); break; }
        case "civEnergy": if (this.civ && u.side === "P") this.civ.energy = Math.min(100, this.civ.energy + e.n); break;
        case "civEcho": if (this.civ && u.side === "P") { const proxy = this.civProxy(u); this.run(proxy, this.civ.def.skill.fx, e.scale); this.emit({ t: this.t, k: "skill", src: proxy.uid, which: "civ", name: this.civ.def.id }); } break;
        case "resetAlly": { const xs = team().filter(x => x !== u); const x = xs[Math.floor(this.rng() * xs.length)]; if (x) x.activeReady = this.t; break; }
        case "resetTeam": for (const x of team()) x.activeReady = this.t; break;
        case "allyShield": { const x = team().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (x) this.giveShield(x, e.pct * scale, e.dur, u); break; }
      }
    }
  }
  swapPlaces(a: Unit, b: Unit) {
    [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y]; [a.homeX, b.homeX] = [b.homeX, a.homeX]; [a.homeY, b.homeY] = [b.homeY, a.homeY]; [a.row, b.row] = [b.row, a.row];
  }
  civRegenMult() { let m = 1; for (const u of this.heroesP()) for (const f of u.flagSet) if (f.startsWith("civRegen:")) m += +f.slice(9); if (this.has("polis")) m += 0.5; return m; }
  supply(x: Unit) {
    const r = Math.floor(this.rng() * 3);
    if (r === 0) this.heal(x, x.maxHp * 0.15); else if (r === 1) x.energy = Math.min(100, x.energy + 30); else this.giveShield(x, 0.15, 6);
    this.emit({ t: this.t, k: "supply", dst: x.uid, what: ["heal", "energy", "shield"][r] });
  }
  /** Summons are real units with HP, movement, attacks and death — and hard caps. */
  spawnSummon(owner: Unit, unitId: string, n: number, dur: number, fromCiv = false) {
    const def = UNITS[unitId]; if (!def) return;
    const side = owner.side;
    let made = 0;
    for (let i = 0; i < n; i++) {
      const mine = this.units.filter(u => u.owner === owner.uid && !u.dead).length;
      const teamSumm = this.units.filter(u => u.side === side && u.kind === "summon" && !u.dead).length;
      if (mine >= CAPS.perOwner || teamSumm >= CAPS.team) break;
      const so = this.stat(owner);
      let mods: ModMap = { acc: 1, crit: 0.05, critDmg: 1.5 };
      const inherit = owner.flagSet.has("inheritGear") || (this.bonds.has("industry") && side === "P");
      if (inherit && owner.gearMods) for (const [k, v] of Object.entries(owner.gearMods)) mods[k] = (mods[k] || 0) + v * 0.3;
      if (owner.flagSet.has("summonSpeed")) mods.spdPct = (mods.spdPct || 0) + 0.3;
      if (owner.flagSet.has("heritage") && this.civ && ["HAN", "TANG"].includes(this.civ.def.id)) mods.atkPct = (mods.atkPct || 0) + 0.3;
      const pass = def.behaviour === "pass" || def.behaviour === "charge";
      const y = def.body === "train" ? 60 + ((i * 83) % (W.height - 100)) : owner.y + (i - (n - 1) / 2) * 38;
      const startX = pass ? (side === "P" ? 40 : W.width - 40) : owner.x + (side === "P" ? 60 + (i % 3) * 30 : -60);
      const u = this.add({
        id: unitId, kind: "summon", side, name: def.name, base: { atk: so.atk * def.atkPct, hp: owner.maxHp * def.hpPct, def: owner.base.def * 0.5, spd: Math.max(0.3, def.spd || 1) },
        mods, quality: so.quality, melee: def.melee, range: def.range, moveSpeed: def.moveSpeed * (side === "E" && this.bonds.has("island") ? 0.85 : 1), bullet: def.body === "ship" ? "cannon" : def.body === "cavalry" ? "arrow" : "flag",
        flag: unitId === "miniNauru" || unitId === "islandFort" ? "nr" : owner.flag, behaviour: def.behaviour, unitDef: unitId, stunOnHit: def.stun ? 1 : undefined,
        healPerSec: def.heal, flags: [owner.flagSet.has("swarmSync") && unitId === "miniNauru" ? "swarmUnit" : "", fromCiv ? "civ" : ""].filter(Boolean),
      }, startX, Math.max(50, Math.min(W.height - 30, y)), -1, -1, { owner: owner.uid, expireAt: this.t + dur, passHit: new Set() });
      if (unitId === "miniNauru" && owner.flagSet.has("swarmSync")) u.mods.counter = (u.mods.counter || 0) + 0.15;
      if (owner.id === "DEU") { u.maxHp *= 1.3; u.hp = u.maxHp; }
      if (owner.flagSet.has("techHeavy")) { u.maxHp *= 1.4; u.hp = u.maxHp; }
      made++; this.stats.summons++;
    }
    if (made) this.emit({ t: this.t, k: "summon", src: owner.uid, unit: unitId, n: made });
    if (unitId === "caravan" && made) for (const x of this.alive(side).filter(x => x.kind === "hero" || x.kind === "city").sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 1)) this.supply(x);
    if (unitId === "heavyCav" && made && side === "P") for (const f of this.enemiesOf(owner)) f.vulnUntil = Math.max(f.vulnUntil, this.t + 4);
  }

  // ---------------- skills ----------------
  castActive(u: Unit, manual = false): boolean {
    if (!u.active || u.dead || this.stunned(u) || this.t < u.activeReady || u.dash) return false;
    const s = this.stat(u);
    u.activeReady = this.t + u.active.cd * (1 - s.cdr);
    this.setPose(u, "skill", 0.5);
    this.emit({ t: this.t, k: "skill", src: u.uid, which: "active", name: u.id });
    const sig = (u.addFx || []).filter(f => f.on === "active");
    const replaces = sig.some(f => f.fx.some(x => x.k === "dash" || (x.k === "summonUnit" && x.unit === "miniNauru")));
    let fx = u.active.fx;
    if (u.flagSet.has("chileAoe")) fx = fx.map(x => (x.k === "dmg" ? { ...x, aoe: true } : x));
    const eiffel = (u.id === "FRA" || u.id === "C_PAR") && u.gearIds?.includes("eiffel") ? (u.id === "FRA" ? 6 / 4.2 : 1.5) : 1;
    if (!replaces) this.run(u, fx, eiffel);
    if (u.side === "P" && this.has("techSync")) { this.activeLog = this.activeLog.filter(x => this.t - x < 10); this.activeLog.push(this.t); if (this.activeLog.length >= 3) { this.activeLog = []; for (const x of this.heroesP()) if (!x.dead) x.buffs.push({ stat: "cdr", add: 0.25, until: this.t + 6 }); this.emit({ t: this.t, k: "skill", src: u.uid, which: "node", name: "techSync" }); } }
    for (const f of sig) this.run(u, f.fx);
    if (u.flagSet.has("taunt")) u.tauntUntil = this.t + 4;
    if (u.flagSet.has("skillEcho")) u.queued.push({ at: this.t + 1, fn: () => { if (!u.dead) this.run(u, fx, 0.5); } });
    return true;
  }
  castUlt(u: Unit): boolean {
    if (!u.ult || u.dead || this.stunned(u) || u.energy < 100 || u.dash) return false;
    u.energy = 0; this.setPose(u, "skill", 0.7);
    this.emit({ t: this.t, k: "skill", src: u.uid, which: "ult", name: u.id });
    u.buffs.push({ stat: "ultActive", add: 0, until: this.t + 8 });
    this.run(u, u.ult.fx);
    for (const f of u.addFx || []) if (f.on === "ult") this.run(u, f.fx);
    if (u.flagSet.has("teamReset")) for (const x of this.alliesOf(u)) x.activeReady = this.t;
    if (u.flagSet.has("teamCleanse")) this.run(u, [{ k: "cleanse" }]);
    if (u.flagSet.has("holdBack")) for (const f of this.enemiesOf(u)) if (f.melee && f.kind !== "boss") { f.x = Math.max(f.x, 700); f.stunUntil = Math.max(f.stunUntil, this.t + 0.5); }
    if (u.id === "ITA" && this.bonds.has("rome")) this.spawnSummon(u, "legion", 2, 8);
    return true;
  }
  castCiv(): boolean {
    const c = this.civ; const cost = Math.max(20, c ? c.def.skill.cost - (this.has("polis") ? 20 : 0) - (this.has("techCivCost") ? 10 : 0) : 0); if (!c || c.energy < cost) return false;
    c.energy -= cost;
    const host = this.heroesP().find(u => !u.dead); if (!host) return false;
    const proxy = this.civProxy(host);
    this.emit({ t: this.t, k: "skill", src: proxy.uid, which: "civ", name: c.def.id });
    this.run(proxy, c.def.skill.fx);
    if (c.def.id === "TANG") { const n = new Set(this.heroesP().map(u => u.continent)).size; for (let i = 1; i < n; i++) this.run(proxy, [{ k: "teamBuff", stat: "atkPct", add: 0.08, dur: 8 }]); }
    if (c.awakened) {
      const f = c.def.awaken.flag;
      if (f === "companions") this.spawnSummon(proxy, "cavalry", 2, 4, true);
      if (f === "hanStun") for (const e of this.alive("E")) if (e.markedUntil > this.t) this.applyStun(e, 1);
      if (f === "fifthSun") for (const e of this.alive("E")) this.applyStun(e, 1);
      if (f === "quipu") for (const x of this.heroesP()) x.energy = Math.min(100, x.energy + 15);
      if (f === "twoShips") this.spawnSummon(proxy, "ship", 1, 12, true);
      if (f === "twoElephants") this.spawnSummon(proxy, "elephant", 1, 5, true);
    }
    return true;
  }
  /** Civilisations act through an invisible proxy unit that carries the team's average attack. */
  civProxy(host: Unit): Unit {
    let p = this.units.find(u => u.id === "civ-proxy");
    const team = this.heroesP().filter(u => !u.dead);
    const atk = team.reduce((s, u) => s + this.stat(u).atk, 0) / Math.max(1, team.length);
    const hp = team.reduce((s, u) => s + u.maxHp, 0) / Math.max(1, team.length);
    if (!p) p = this.add({ id: "civ-proxy", kind: "summon", side: "P", name: this.civ!.def.name, base: { atk, hp, def: 5, spd: 0.01 }, mods: {}, quality: 120, melee: false, range: 900, moveSpeed: 0, bullet: "emblem", flag: "civ:" + this.civ!.def.id, behaviour: "static" }, 60, 30, 9, 9, { untargetableUntil: 1e9 });
    p.base.atk = atk; p.maxHp = hp; p.hp = hp; p.flag = "civ:" + this.civ!.def.id; return p;
  }

  // ---------------- boss ----------------
  bossTick() {
    const b = this.boss; if (!b || b.dead) return;
    const frac = b.hp / b.maxHp;
    const next = this.phases[this.phase + 1];
    if (next && frac <= next.at) {
      this.phase++; this.tele = null; this.phaseInvulnUntil = this.t + 1.2; this.nextMoveAt = this.t + 1.5;
      this.emit({ t: this.t, k: "phase", dst: b.uid, phase: this.phase, name: next.name }); this.setPose(b, "skill", 1.2);
      this.enterMech(next.mech);
      if (this.tactics.skills === "saveUlt") for (const u of this.heroesP()) if (!u.dead && u.uid !== this.controlled) this.castUlt(u);
    }
    const mech = this.phases[this.phase]?.mech;
    this.bossDRFromAdds = this.alive("E").some(u => u.kind === "add" && u.unitDef === "building") ? 0.5 : 0;
    if (mech === "barrage" && (this.timers.autoVolley ?? 0) <= this.t) { this.timers.autoVolley = this.t + 6; this.bossVolley(b, 0.4, 1, "autoVolley"); }
    if (this.stunned(b)) return;
    if (this.tele) {
      const tl = this.tele;
      if (tl.move.type === "barrage") { if (this.t >= tl.impact && tl.nextHit <= this.t && tl.hitsLeft > 0) { this.bossHit(b, tl, tl.move.mult); tl.hitsLeft--; tl.nextHit = this.t + 0.22; } if (tl.hitsLeft <= 0) this.endMove(); }
      else if (tl.move.type === "volley") { if (this.t >= tl.impact && tl.nextHit <= this.t && tl.hitsLeft > 0) { this.bossVolley(b, tl.move.mult, 1, tl.move.name[1]); tl.hitsLeft--; tl.nextHit = this.t + 0.18; } if (tl.hitsLeft <= 0) this.endMove(); }
      else if (this.t >= tl.impact) {
        if (tl.move.type === "channel") { for (const u of this.alive("P")) this.bossDirect(b, u, tl.move.mult, true, tl.move.name[1]); this.giveShield(b, 0.12, 6); }
        else if (tl.move.type === "lanes") { for (const u of this.alive("P")) if (tl.lanes!.includes(laneOf(u.y))) this.bossDirect(b, u, tl.move.mult, false, tl.move.name[1]); }
        else if (tl.move.type === "slam") { const tg = this.byId(tl.target); if (tg) for (const u of this.alive("P")) if (u === tg || Math.hypot(u.x - tg.x, u.y - tg.y) < 90) this.bossDirect(b, u, tl.move.mult * (u === tg ? 1 : 0.6), false, tl.move.name[1]); }
        else this.bossHit(b, tl, tl.move.mult);
        this.wisdom[tl.move.name[1]] = (this.wisdom[tl.move.name[1]] || 0) + 1;
        this.endMove();
      }
      return;
    }
    if (this.t >= this.nextMoveAt) {
      const moves = this.phases[this.phase].moves;
      const mv = mech === "random" ? moves[Math.floor(this.rng() * moves.length)] : moves[this.moveIdx % moves.length];
      this.moveIdx++;
      const tg = this.pickTarget(b); if (!tg) return;
      const tgTime = mv.type === "jab" ? 0.6 : mv.type === "slam" ? 1.5 : mv.type === "channel" ? 2.2 : mv.type === "lanes" ? 1.6 : 1.2;
      const fast = b.trait === "fast" ? 0.8 : 1;
      // rail lanes: the two most crowded lanes (ties broken randomly) — standing together is punished
      const lanes = mv.type === "lanes" ? crowdedLanes(this.alive("P").filter(x => x.kind !== "summon").map(x => laneOf(x.y)), this.rng) : undefined;
      this.tele = { move: mv, start: this.t, impact: this.t + tgTime * fast, target: tg.uid, hitsLeft: mv.hits ?? 1, nextHit: this.t + tgTime * fast, lanes };
      this.setPose(b, "charge", tgTime * fast);
      this.emit({ t: this.t, k: "tele", src: b.uid, move: mv.name[1], type: mv.type, impact: this.tele.impact });
      // AI teammates react to telegraphs (not the player-controlled unit)
      if (mv.type === "lanes") for (const u of this.alive("P")) if (u.uid !== this.controlled && lanes!.includes(laneOf(u.y)) && this.rng() < (this.manualBoss ? 0.25 : this.tactics.dodge ? 0.7 : 0.4)) u.queued.push({ at: this.t + 0.5, fn: () => { u.y = laneCenter(safeLane(lanes!, laneOf(u.y))); } });
    }
  }
  endMove() { this.tele = null; this.nextMoveAt = this.t + (this.boss?.trait === "fast" ? 0.6 : 0.9); }
  enterMech(m: PhaseMech) {
    const b = this.boss!;
    if (m === "adds") for (let i = 0; i < 3; i++) this.spawnEnemyAdd("building", 640 + i * 40, 90 + i * 120);
    if (m === "crabs") for (let i = 0; i < 4; i++) this.spawnEnemyAdd("crab", 720, 70 + i * 90);
    if (m === "hitShield") { this.hitShield = 25 + Math.round(5 * (b.base.hp > 0 ? 1 : 0)); this.hitShieldUntil = this.t + 14; }
    if (m === "zone") this.zones.push({ id: this.zoneSeq++, side: "E", x: b.x, y: b.y, r: 160, until: this.t + 8, kind: "bossRegen", pct: 0.015, energy: 0, src: b.uid, hpBreak: b.maxHp * 0.08 });
  }
  spawnEnemyAdd(unitId: string, x: number, y: number) {
    if (this.alive("E").filter(u => u.kind === "add").length >= CAPS.enemyAdds) return;
    const def = UNITS[unitId], b = this.boss!;
    this.add({ id: unitId, kind: "add", side: "E", name: def.name, base: { atk: b.base.atk * def.atkPct, hp: b.maxHp * def.hpPct, def: b.base.def * 0.5, spd: def.spd || 1 }, mods: { acc: 1 }, quality: 80, melee: def.melee, range: def.range, moveSpeed: def.moveSpeed, bullet: "coin", flag: "", behaviour: def.behaviour, unitDef: unitId, monShape: unitId === "crab" ? "crab" : "building", monColor: unitId === "crab" ? "#3b6cff" : "#9fb6d1" }, x, y, 0, 0);
  }
  bossHit(b: Unit, tl: Tele, mult: number) { const tg = this.byId(tl.target); if (tg && !tg.dead) this.bossDirect(b, tg, mult, false, tl.move.name[1]); else { const n = this.pickTarget(b); if (n) this.bossDirect(b, n, mult, false, tl.move.name[1]); } }
  bossVolley(b: Unit, mult: number, n: number, name: string) {
    for (const u of this.alive("P")) for (let i = 0; i < n; i++) { this.fire(b, u, { mult, kind: "coin" }); const p = this.projs[this.projs.length - 1]; if (p && p.from === b.uid) p.bossMove = name; }
  }
  /** Direct boss attack resolution with dodge/block for the controlled unit and AI dodge chance for others. */
  bossDirect(b: Unit, u: Unit, mult: number, channel: boolean, moveName: string) {
    if (u.dead) return;
    const isCtl = u.uid === this.controlled && this.manualBoss;
    if (!channel) {
      if (isCtl && this.t < this.iframesUntil) { this.emit({ t: this.t, k: "miss", src: b.uid, dst: u.uid, x: u.x, y: u.y }); this.setPose(u, "dodge", 0.3); return; }
      if (!isCtl && u.kind !== "summon" && this.rng() < (this.tactics.dodge ? 0.45 : 0.25)) { this.emit({ t: this.t, k: "miss", src: b.uid, dst: u.uid, x: u.x, y: u.y }); this.setPose(u, "dodge", 0.3); return; }
    } else if (this.t < this.relocateUntil) { this.emit({ t: this.t, k: "miss", src: b.uid, dst: u.uid, x: u.x, y: u.y }); return; }
    let m = mult;
    if (isCtl && this.blocking) {
      if (this.t - this.blockStartedAt <= CFG.boss.perfectBlockWindow && !channel) { this.emit({ t: this.t, k: "block", dst: u.uid, perfect: true }); this.counter(u, b); return; }
      m *= 1 - CFG.boss.blockDR; this.emit({ t: this.t, k: "block", dst: u.uid, perfect: false }); this.setPose(u, "block", 0.3);
    }
    const p = this.meleePacket(b, u, m); p.bossMove = moveName; p.noMiss = true; p.splash = channel ? 1 : undefined; p.resolved = true;
    this.impact(p, u);
  }

  // ---------------- main loop ----------------
  tick(dt = W.dt) {
    if (this.result) return;
    this.t += dt;
    const t = this.t;
    for (const u of this.units) {
      if (u.dead) continue;
      if (u.queued.length) { const due = u.queued.filter(q => q.at <= t); u.queued = u.queued.filter(q => q.at > t); due.forEach(q => q.fn()); }
      u.buffs = u.buffs.filter(b => b.until > t);
      if (u.dots.length) { u.dots = u.dots.filter(d => d.until > t); for (const d of u.dots) { const dm = this.applyDamage(this.byId(d.src), u, d.dps * dt, null); if (dm > 0) this.emit({ t, k: "dot", dst: u.uid, dmg: dm }); } }
      if (u.dead) continue;
      if (u.trait === "regen") this.heal(u, u.maxHp * (u.kind === "boss" ? CFG.boss.regenPerSec : 0.02) * dt);
      if (u.trait === "enrage") u.mods.atkPct = Math.min(1.5, (u.mods.atkPct || 0) + 0.03 * dt);
      if (u.healPerSec) for (const x of this.alliesOf(u)) if (x.kind !== "summon") this.heal(x, x.maxHp * u.healPerSec * dt);
      if (u.expireAt !== undefined && t >= u.expireAt) { u.dead = true; u.deadAt = t; this.setPose(u, "dead", 99); this.emit({ t, k: "death", dst: u.uid, side: u.side, kind: u.kind }); }
      if (u.pose !== "dead" && t > u.poseUntil && !this.stunned(u)) u.pose = u.dash ? "run" : "idle";
    }
    // civilisation passive timers and energy
    const c = this.civ;
    if (c && this.heroesP().some(u => !u.dead)) {
      c.energy = Math.min(100, c.energy + dt * 2 * this.civRegenMult());
      const fl = c.def.passive.flag;
      const host = this.heroesP().find(u => !u.dead)!;
      if (fl === "caravan" && (c.timers.cv ?? 4) <= t) { c.timers.cv = t + (c.awakened ? 10 : 15); this.spawnSummon(this.civProxy(host), "caravan", 1, 6, true); }
      if (fl === "markBack" && (c.timers.mk ?? 3) <= t) { c.timers.mk = t + 10; this.run(this.civProxy(host), [{ k: "markBack", dur: 5 }]); }
      if (fl === "walls" && (c.timers.wall ?? 0) <= t) { const team = this.heroesP(); const frac = team.reduce((s, u) => s + u.hp, 0) / Math.max(1, team.reduce((s, u) => s + u.maxHp, 0)); if (frac < 0.4) { c.timers.wall = t + 30; this.run(this.civProxy(host), [{ k: "teamShield", pct: 0.3, dur: 8 }]); if (c.awakened) this.run(this.civProxy(host), [{ k: "dot", pct: 0.4, dur: 5 }]); } }
      if (fl === "daliRegen") for (const x of this.heroesP()) this.heal(x, x.maxHp * (c.awakened ? 0.012 : 0.008) * dt);
      if (this.tactics.skills !== "saveUlt" || !this.manualBoss) { if (!this.manualBoss) this.castCiv(); }
    }
    this.env?.tick(this, dt);
    // city passives on timers
    for (const u of this.heroesP()) {
      if (u.dead) continue;
      if (u.flagSet.has("rtmBox") && (u.icd.rtm ?? 6) <= t) { u.icd.rtm = t + 12; const xs = this.heroesP().filter(x => !x.dead); this.supply(xs[Math.floor(this.rng() * xs.length)]); }
      if (u.flagSet.has("echoRome") && this.civ?.def.id === "ROM" && (u.icd.echo ?? 5) <= t) { u.icd.echo = t + 15; this.spawnSummon(u, "legion", 2, 10); this.emit({ t, k: "skill", src: u.uid, which: "node", name: "echoRome" }); }
      if (u.flagSet.has("pyramidBarrier") && u.gearIds?.includes("giza") && (u.icd.pyr ?? 6) <= t) { u.icd.pyr = t + 18; for (const x of this.heroesP()) if (!x.dead) this.giveShield(x, 0.12, 8, u); }
      if (u.id === "ZAF") { const n = this.heroesP().filter(x => !x.dead).length; for (const x of this.heroesP()) this.heal(x, x.maxHp * 0.002 * n * dt); }
      if (u.flagSet.has("setRuins") && (u.icd.ruins ?? 8) <= t) { u.icd.ruins = t + 20; this.spawnSummon(u, "legion", 1, 10); }
    }
    const lead = this.heroesP().find(u => !u.dead);
    if (lead && lead.flagSet.has("techAutomation") && !this.boss && (this.timers.auto ?? 6) <= t) { this.timers.auto = t + 20; this.spawnSummon(lead, "robot", 1, 8); }
    if (lead && lead.flagSet.has("techDispatch") && (this.timers.disp ?? 10) <= t) { this.timers.disp = t + 10; const xs = this.heroesP().filter(x => !x.dead).sort((a, b) => b.energy - a.energy); if (xs.length > 1 && xs[0].energy >= 10) { xs[0].energy -= 10; xs[xs.length - 1].energy = Math.min(100, xs[xs.length - 1].energy + 10); } }
    if (this.boss && lead && lead.flagSet.has("setMall") && this.env && this.env.mech !== "shop") { // shopping-mall set: pop-up shop in boss fights
      if ((this.timers.mall ?? 15) <= t) { this.timers.mall = t + 30; this.env.shopOpen = true; this.env.until.shop = t + 8; this.emit({ t, k: "env", what: "shopOpen", warn: false, until: t + 8 }); }
      if (this.env.shopOpen && t >= (this.env.until.shop || 0)) this.env.shopOpen = false;
    }
    {
    }
    // bond timers
    const host = this.heroesP().find(u => !u.dead);
    if (host) {
      if (this.bonds.has("silk") && (this.timers.silk ?? 6) <= t) { this.timers.silk = t + 14; this.spawnSummon(host, "caravan", 1, 6); this.emit({ t, k: "skill", src: host.uid, which: "bond", name: "silk" }); }
      if (this.bonds.has("rome") && (this.timers.rome ?? 8) <= t) { const ita = this.heroesP().find(u => u.id === "ITA" && !u.dead); if (ita) { this.timers.rome = t + 18; this.run(ita, [{ k: "dmg", mult: 6 }]); this.spawnSummon(ita, "legion", 1, 6, true); this.emit({ t, k: "skill", src: ita.uid, which: "bond", name: "rome" }); } }
      if (this.bonds.has("pacific") && (this.timers.pac ?? 8) <= t) { this.timers.pac = t + 20; for (const u of this.heroesP()) if (!u.dead && PACIFIC.has(u.id)) this.spawnSummon(u, "islet", 1, 10); this.emit({ t, k: "skill", src: host.uid, which: "bond", name: "pacific" }); }
      if (this.bonds.has("landmarks") && (this.timers.lm ?? 10) <= t) { this.timers.lm = t + 20; this.run(host, [{ k: "dmg", mult: 4, aoe: true }]); this.emit({ t, k: "skill", src: host.uid, which: "bond", name: "landmarks" }); }
      if (this.bonds.has("rail") && (this.timers.rail ?? 9) <= t) { this.timers.rail = t + 15; this.run(host, [{ k: "reform" }, { k: "teamBuff", stat: "dodge", add: 0.25, dur: 2 }]); this.emit({ t, k: "skill", src: host.uid, which: "bond", name: "rail" }); }
      if (this.bonds.has("hantang") && (this.timers.ht ?? 10) <= t) { const chn = this.heroesP().find(u => u.id === "CHN" && !u.dead); if (chn) { this.timers.ht = t + 20; this.run(chn, [{ k: "volley", n: 12, mult: 0.7 }]); this.emit({ t, k: "skill", src: chn.uid, which: "bond", name: "hantang" }); } }
    }
    // periodic node effects
    for (const u of this.heroesP()) if (!u.dead) for (const [i, f] of (u.addFx || []).entries()) {
      if (f.on !== "every") continue; const key = "every" + i;
      if ((u.icd[key] ?? f.every!) <= t) { u.icd[key] = t + f.every!; this.run(u, f.fx); this.emit({ t, k: "skill", src: u.uid, which: "node", name: u.id }); }
    }
    // zones
    this.zones = this.zones.filter(z => z.until > t);
    for (const z of this.zones) {
      if (z.kind === "heal") for (const x of this.alive(z.side)) if (Math.hypot(x.x - z.x, x.y - z.y) < z.r) { this.heal(x, x.maxHp * z.pct * dt); x.energy = Math.min(100, x.energy + z.energy * dt); }
      if (z.kind === "burn") { const src = this.byId(z.src); for (const x of this.alive(z.side === "P" ? "E" : "P")) if (Math.hypot(x.x - z.x, x.y - z.y) < z.r && src) this.applyDamage(src, x, this.stat(src).atk * z.pct * dt, null); }
      if (z.kind === "bossRegen" && this.boss && !this.boss.dead) { this.heal(this.boss, this.boss.maxHp * z.pct * dt); }
    }
    // units: skills, movement, attacks
    for (const u of this.units) {
      if (u.dead || this.stunned(u) || u.id === "civ-proxy") continue;
      if (u.kind === "boss") continue;
      // skills
      if (u.kind === "hero" || u.kind === "city") { // enemy heroes (friend duels) use the same skill AI
        const ctl = this.manualBoss && u.uid === this.controlled && u.side === "P";
        if (!ctl) this.aiSkills(u);
      }
      // dash (Italy)
      if (u.dash) { this.dashTick(u, dt); continue; }
      // movement
      if (u.behaviour === "pass" || u.behaviour === "charge") { this.passTick(u, dt); continue; }
      const tg = this.pickTarget(u);
      if (!tg) continue;
      if (u.melee && u.moveSpeed > 0) {
        const dir = Math.sign(tg.x - u.x); const reach = u.range + (u.side === "E" && this.bonds.has("island") ? -40 : 0) + (this.env ? this.env.reachAdd(u) : 0);
        if (Math.abs(tg.x - u.x) > reach) { u.x += dir * u.moveSpeed * dt * (this.env ? this.env.moveMult(u, this) : 1); u.y += Math.sign(tg.y - u.y) * Math.min(Math.abs(tg.y - u.y), 40 * dt); if (!u.windup) this.setPose(u, "walk", 0.1); continue; }
      } else if (u.kind === "summon" && u.moveSpeed > 0 && u.behaviour !== "static") {
        const goal = u.homeX + 70; if (u.x < goal) { u.x = Math.min(goal, u.x + u.moveSpeed * dt); this.setPose(u, "walk", 0.1); }
      }
      if (u.windup) { if (t >= u.windup.until) this.releaseAttack(u); }
      else if (t >= u.atkReady && (u.base.spd > 0.05)) this.startAttack(u);
    }
    this.bossTick();
    // projectiles
    const keep: Proj[] = [];
    for (const p of this.projs) {
      if (t < p.delayUntil) { keep.push(p); continue; }
      const owner = this.byId(p.from);
      if (p.returning) {
        const hx = owner ? owner.x : p.x - 600, hy = owner ? owner.y - 18 : p.y; const dx = hx - p.x, dy = hy - p.y, dist = Math.hypot(dx, dy);
        if (dist < p.speed * dt + 12) continue; p.x += (dx / dist) * p.speed * dt; p.y += (dy / dist) * p.speed * dt; keep.push(p); continue;
      }
      let tg = this.byId(p.to);
      if (!tg || tg.dead) {
        const foes = this.enemiesOfSide(p.side).filter(x => this.targetable(x) && !p.hit.includes(x.uid));
        if (!foes.length) continue;                    // fizzles: nothing left to hit
        tg = foes.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; p.to = tg.uid;
      }
      const tx = tg.x, ty = tg.y - 14; const dx = tx - p.x, dy = ty - p.y, dist = Math.hypot(dx, dy);
      if (dist <= p.speed * dt + 14) {
        p.x = tx; p.y = ty; p.hit.push(tg.uid);
        this.impact(p, tg);
        if (p.boomerang && !p.counter) { const again = this.byId(p.to); if (again && !again.dead) this.impact({ ...p, mult: p.mult * 0.5 }, again); p.returning = true; keep.push(p); continue; }
        if (p.bounce > 0 || p.pierce > 0) {
          const nxt = this.enemiesOfSide(p.side).filter(x => this.targetable(x) && !p.hit.includes(x.uid)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
          if (nxt) { if (p.bounce > 0) p.bounce--; else p.pierce--; p.to = nxt.uid; p.mult *= p.kind === "slash" || p.kind === "roll" ? 1 : 0.8; keep.push(p); continue; }
        }
        continue;
      }
      p.x += (dx / dist) * p.speed * dt; p.y += (dy / dist) * p.speed * dt; keep.push(p);
    }
    this.projs = keep;
    // remove long-dead summons/enemies from the list to keep it small
    if (this.units.length > 80) this.units = this.units.filter(u => !u.dead || t - u.deadAt < 2 || u.kind === "hero" || u.kind === "city" || u.kind === "boss");
    // end conditions
    const heroesAlive = this.heroesP().some(u => !u.dead);
    if (!heroesAlive) this.result = "lose";
    else if (this.boss ? this.boss.dead : this.alive("E").length === 0) {
      this.result = "win"; for (const u of this.heroesP()) if (!u.dead) this.setPose(u, "dance", 99); // everybody dances
    }
  }
  aiSkills(u: Unit) {
    const tac = this.tactics.skills;
    const lowAlly = this.heroesP().some(x => !x.dead && x.hp < x.maxHp * 0.5);
    const isHealer = (u.active?.fx || []).some(f => f.k === "teamHeal" || f.k === "heal");
    if (tac === "smart" && isHealer && !lowAlly) { /* hold heals */ } else this.castActive(u);
    if (this.manualBoss) return;              // in boss fights ultimates are the player's call (switch to a teammate to fire theirs)
    if (tac === "saveUlt" && this.boss) { if (this.tele?.move.type === "channel") this.castUlt(u); }
    else this.castUlt(u);
  }
  dashTick(u: Unit, dt: number) {
    const d = u.dash!; const tg = this.byId(d.target);
    if (d.phase === "go") {
      if (!tg || tg.dead) { d.phase = "back"; return; }
      const gx = tg.x - (u.side === "P" ? 50 : -50); const dx = gx - u.x;
      if (Math.abs(dx) < 520 * dt + 4) { u.x = gx; d.phase = "hit"; d.next = this.t; } else { u.x += Math.sign(dx) * 520 * dt; this.setPose(u, "run", 0.1); }
    } else if (d.phase === "hit") {
      if (!tg || tg.dead || d.hits <= 0) { d.phase = "back"; return; }
      if (this.t >= d.next) { d.hits--; d.next = this.t + 0.12; this.setPose(u, "attack", 0.12); this.impact({ ...this.meleePacket(u, tg, d.mult), skill: true }, tg);
        if (u.flagSet.has("romeKick") && this.civ?.def.id === "ROM") this.impact({ ...this.meleePacket(u, tg, 0.5), skill: true }, tg); }
    } else {
      const dx = u.homeX - u.x;
      if (Math.abs(dx) < 520 * dt + 4) { u.x = u.homeX; u.dash = undefined; } else { u.x += Math.sign(dx) * 520 * dt; this.setPose(u, "run", 0.1); }
    }
  }
  /** Charging / passing summons (cavalry, elephants, trains, caravans) cross the field and hit each enemy once. */
  passTick(u: Unit, dt: number) {
    const dir = u.side === "P" ? 1 : -1;
    u.x += dir * u.moveSpeed * dt * (this.env ? this.env.moveMult(u, this) : 1); this.setPose(u, "run", 0.1);
    if (u.base.atk > 0) for (const e of this.enemiesOf(u)) {
      if (u.passHit!.has(e.uid)) continue;
      if (Math.abs(e.x - u.x) < 40 && (u.unitDef === "train" ? Math.abs(e.y - u.y) < 60 : true)) {
        u.passHit!.add(e.uid); this.impact({ ...this.meleePacket(u, e, 1), noMiss: true, stunChance: u.stunOnHit ? 1 : undefined, stunDur: 1.2, interrupt: u.unitDef === "elephant" }, e);
        if (u.behaviour === "charge" && u.passHit!.size >= 2) { u.expireAt = this.t; }
      }
    }
    if (u.x > W.width + 40 || u.x < -40) { u.expireAt = this.t; }
  }

  // ---------------- player input (boss mode) ----------------
  ctl() { return this.byId(this.controlled); }
  input(i: "skill" | "ult" | "civ" | "dodge" | "blockStart" | "blockEnd" | "up" | "down" | { switchTo: number }) {
    const u = this.ctl();
    if (typeof i === "object") { const tgt = this.heroesP()[i.switchTo]; if (tgt && !tgt.dead) { this.controlled = tgt.uid; this.blocking = false; } return; }
    if (i === "civ") { this.castCiv(); return; }
    if (!u || u.dead) return;
    const stunned = this.stunned(u);
    switch (i) {
      case "skill": if (!this.blocking) this.castActive(u, true); break;
      case "ult": if (!this.blocking) this.castUlt(u); break;
      case "dodge": if (!stunned && this.t >= this.dodgeReady) { this.dodgeReady = this.t + CFG.boss.dodgeCooldown; this.iframesUntil = this.t + CFG.boss.dodgeIFrames; this.setPose(u, "dodge", 0.35); } break;
      case "blockStart": if (!stunned) { this.blocking = true; this.blockStartedAt = this.t; this.setPose(u, "block", 9); } break;
      case "blockEnd": this.blocking = false; u.poseUntil = this.t; break;
      case "up": u.y = Math.max(50, laneCenter(laneOf(u.y) - 1)); u.homeY = u.y; break;
      case "down": u.y = Math.min(W.height - 30, laneCenter(laneOf(u.y) + 1)); u.homeY = u.y; break;
    }
  }
}

// lanes for rail attacks: 4 horizontal bands
export const LANES = 4;
export const laneOf = (y: number) => Math.max(0, Math.min(LANES - 1, Math.floor(((y - 40) / (W.height - 60)) * LANES)));
export const laneCenter = (l: number) => 40 + ((Math.max(0, Math.min(LANES - 1, l)) + 0.5) * (W.height - 60)) / LANES;
function crowdedLanes(ls: number[], rng: Rng) { const c = Array.from({ length: LANES }, (_, i) => ({ i, n: ls.filter(l => l === i).length + rng() * 0.5 })); c.sort((a, b) => b.n - a.n); return [c[0].i, c[1].i]; }
export function pickLanes(rng: Rng) { const a = Math.floor(rng() * LANES); const b = (a + 1 + Math.floor(rng() * (LANES - 1))) % LANES; return rng() < 0.5 ? [a] : [a, b]; }
function safeLane(bad: number[], cur: number) { for (const d of [1, -1, 2, -2, 3]) { const l = cur + d; if (l >= 0 && l < LANES && !bad.includes(l)) return l; } return cur; }

import { MICROSTATES, MEDITERRANEAN, FINANCE as FIN_LIST, ISLANDS as ISL_LIST, PACIFIC as PAC_LIST } from "./content2";
import { MACHINE_SHAPES as MACHINES, type Env } from "./env";
const MICRO = new Set(MICROSTATES), MED = new Set(MEDITERRANEAN), FIN = new Set(FIN_LIST), ISLANDS = new Set(ISL_LIST), PACIFIC = new Set(PAC_LIST);
