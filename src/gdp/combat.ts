// Deterministic combat simulation shared by auto-battle, boss fights and tests.
import { CFG, softcap } from "./config";
import type { Effect, Trigger, HeroDef, MonTrait } from "./content";
import type { Rng } from "../core/rng";

export interface Final {
  atk: number; hp: number; def: number; spd: number; acc: number; crit: number; critDmg: number; dodge: number;
  counter: number; combo: number; lifesteal: number; stun: number; stunRes: number; dr: number; cdr: number;
  gdp: number; treasury: number; drop: number;
}
export type ModMap = Record<string, number>;

/** Apply caps. `raw` holds base flats (atk/hp/def/spd) and summed modifiers. */
export function finalize(base: { atk: number; hp: number; def: number; spd: number }, m: ModMap): Final {
  const g = (k: string) => m[k] || 0;
  const sc = CFG.softCap;
  return {
    atk: base.atk * (1 + g("atkPct")),
    hp: base.hp * (1 + g("hpPct")),
    def: base.def * (1 + g("defPct")),
    spd: Math.min(CFG.hardMax.spd, Math.max(CFG.hardMin.spd, base.spd * (1 + g("spdPct")))),
    acc: Math.max(CFG.hardMin.acc, g("acc") || 1),
    crit: softcap(g("crit"), sc.crit!),
    critDmg: Math.max(CFG.hardMin.critDmg, g("critDmg") || 1.5),
    dodge: softcap(g("dodge"), sc.dodge!),
    counter: softcap(g("counter"), sc.counter!),
    combo: softcap(g("combo"), sc.combo!),
    lifesteal: softcap(g("lifesteal"), sc.lifesteal!),
    stun: softcap(g("stun"), sc.stun!),
    stunRes: Math.min(CFG.hardMax.stunRes, g("stunRes")),
    dr: softcap(g("dr"), sc.dr!),
    cdr: softcap(g("cdr"), sc.cdr!),
    gdp: Math.min(CFG.hardMax.gdp, g("gdp")),
    treasury: Math.min(CFG.hardMax.treasury, g("treasury")),
    drop: Math.min(3, g("drop")),
  };
}

export interface Buff { stat: string; add: number; until: number }
export interface Fighter {
  id: string; name: [string, string]; side: "P" | "E"; base: { atk: number; hp: number; def: number; spd: number }; mods: ModMap;
  maxHp: number; hp: number; shield: number; shieldUntil: number; buffs: Buff[];
  energy: number; activeReady: number; nextAttack: number; stunUntil: number; stunLog: number[]; immuneUntil: number;
  dots: { dps: number; until: number }[]; summons: { dmg: number; period: number; next: number; until: number; name: string }[];
  stacks: Record<string, number>; triggers: Trigger[]; icd: Record<number, number>;
  surviveOnce: number; firstLethalReduce: number; usedSurvive: boolean; usedReduce: boolean; guardUntil: number;
  lsWindowStart: number; lsHealed: number; dead: boolean; trait?: MonTrait; hero?: HeroDef; bossBonus?: number; comboBonus?: number;
  vulnerableUntil?: number; random?: boolean; random404?: boolean;
}

export type Ev =
  | { t: number; k: "hit"; src: string; dst: string; dmg: number; crit: boolean; combo: boolean; counter: boolean }
  | { t: number; k: "dodge"; src: string; dst: string }
  | { t: number; k: "stun"; dst: string; dur: number }
  | { t: number; k: "heal"; dst: string; amt: number }
  | { t: number; k: "shield"; dst: string; amt: number }
  | { t: number; k: "skill"; src: string; which: "active" | "ult" | "trigger"; name?: string }
  | { t: number; k: "dot"; dst: string; dmg: number }
  | { t: number; k: "summon"; src: string; dst: string; dmg: number; name: string }
  | { t: number; k: "death"; dst: string }
  | { t: number; k: "loot"; mult: number };

export class Battle {
  t = 0; ev: Ev[] = []; lootMult = 1;
  constructor(public rng: Rng, public player: Fighter, public enemies: Fighter[], public auto = true) {}

  stat(f: Fighter): Final {
    const m: ModMap = { ...f.mods };
    for (const b of f.buffs) if (b.until > this.t) m[b.stat] = (m[b.stat] || 0) + b.add;
    for (const [id, n] of Object.entries(f.stacks)) if (id === "compound") m.atkPct = (m.atkPct || 0) + 0.12 * n;
    return finalize(f.base, m);
  }
  alive(list = this.enemies) { return list.filter(e => !e.dead); }
  target(f: Fighter) { return f.side === "P" ? this.alive()[0] : this.player.dead ? undefined : this.player; }
  stunned(f: Fighter) { return this.t < f.stunUntil; }
  buffActive(f: Fighter, stat: string) { return f.buffs.some(b => b.stat === stat && b.until > this.t); }

  // ---------------- damage ----------------
  applyDamage(src: Fighter | null, dst: Fighter, raw: number, kind: "hit" | "dot" | "summon"): number {
    const s = this.stat(dst);
    let dmg = raw * (1 - s.dr);
    if (dst.vulnerableUntil && dst.vulnerableUntil > this.t) dmg *= 1.3;
    if (dst.shield > 0 && dst.shieldUntil > this.t) {
      const ab = Math.min(dst.shield, dmg); dst.shield -= ab; dmg -= ab;
    }
    if (dmg >= dst.hp) {
      if (dst.firstLethalReduce && !dst.usedReduce) { dst.usedReduce = true; dmg *= 1 - dst.firstLethalReduce; }
      if (dmg >= dst.hp && dst.surviveOnce && !dst.usedSurvive) { dst.usedSurvive = true; dst.hp = dst.maxHp * dst.surviveOnce; this.ev.push({ t: this.t, k: "shield", dst: dst.id, amt: 0 }); return 0; }
    }
    dst.hp -= dmg;
    if (dst.hp <= 0 && !dst.dead) {
      dst.hp = 0; dst.dead = true; this.ev.push({ t: this.t, k: "death", dst: dst.id });
      if (src) this.fire(src, "kill", dst);
    }
    return dmg;
  }

  heal(f: Fighter, amt: number) {
    if (f.dead || amt <= 0) return;
    const before = f.hp; f.hp = Math.min(f.maxHp, f.hp + amt);
    if (f.hp > before) this.ev.push({ t: this.t, k: "heal", dst: f.id, amt: f.hp - before });
  }

  applyStun(dst: Fighter, dur: number) {
    if (dst.dead || this.t < dst.immuneUntil) return;
    const c = CFG.combat.stunDR;
    dst.stunLog = dst.stunLog.filter(x => this.t - x < c.window);
    const n = dst.stunLog.length;
    const d = dur * Math.pow(c.mult, n);          // diminishing returns
    dst.stunLog.push(this.t);
    dst.stunUntil = Math.max(dst.stunUntil, this.t + d);
    if (n + 1 >= c.immuneAfter) { dst.immuneUntil = dst.stunUntil + c.immuneTime; dst.stunLog = []; }
    this.ev.push({ t: this.t, k: "stun", dst: dst.id, dur: d });
  }

  /** One attack. Counters never trigger counters; combo chains are capped. */
  attack(a: Fighter, d: Fighter, o: { mult?: number; counter?: boolean; depth?: number; skill?: boolean; stunChance?: number; stunDur?: number } = {}) {
    if (a.dead || d.dead) return;
    const sa = this.stat(a), sd = this.stat(d);
    const mult = o.mult ?? 1, depth = o.depth ?? 0;
    const hitChance = Math.max(CFG.combat.minHitChance, 1 - sd.dodge / sa.acc);
    if (this.rng() > hitChance) {
      this.ev.push({ t: this.t, k: "dodge", src: a.id, dst: d.id });
      this.fire(d, "dodge", a);
      if (!o.counter && (this.buffActive(d, "dodgeCounter") || this.rng() < sd.counter)) this.attack(d, a, { counter: true });
      return;
    }
    const crit = this.rng() < sa.crit;
    let dmg = sa.atk * mult * (CFG.combat.defK / (CFG.combat.defK + sd.def)) * (crit ? sa.critDmg : 1);
    if (depth > 0 && a.comboBonus) dmg *= 1 + a.comboBonus;
    if (d.side === "E" && d.id.startsWith("boss") && a.bossBonus) dmg *= 1 + a.bossBonus;
    const dealt = this.applyDamage(a, d, dmg, "hit");
    this.ev.push({ t: this.t, k: "hit", src: a.id, dst: d.id, dmg: dealt, crit, combo: depth > 0, counter: !!o.counter });
    // lifesteal, capped per second
    if (sa.lifesteal > 0) {
      if (this.t - a.lsWindowStart >= 1) { a.lsWindowStart = this.t; a.lsHealed = 0; }
      const room = CFG.combat.lifestealPerSecondCap * a.maxHp - a.lsHealed;
      const h = Math.min(room, dealt * sa.lifesteal);
      if (h > 0) { a.lsHealed += h; this.heal(a, h); }
    }
    // stun
    const sc = (o.stunChance ?? (o.counter ? 0 : sa.stun)) * (1 - sd.stunRes);
    if (sc > 0 && this.rng() < sc) this.applyStun(d, o.stunDur ?? 1);
    a.energy = Math.min(CFG.combat.ultEnergyMax, a.energy + CFG.combat.energyOnAttack);
    d.energy = Math.min(CFG.combat.ultEnergyMax, d.energy + CFG.combat.energyOnHurt);
    if (!o.skill && !o.counter) this.fire(a, "attack", d);
    if (crit) this.fire(a, "crit", d);
    this.fire(d, "hurt", a);
    if (!d.dead && d.hp < d.maxHp * 0.4) this.fire(d, "lowHp", a);
    if (d.trait === "thorns" && !o.counter) this.applyDamage(d, a, dealt * 0.15, "hit");
    // combo chain (normal attacks only)
    if (!o.counter && !o.skill && depth < CFG.combat.maxExtraHits && !d.dead && this.rng() < sa.combo * Math.pow(CFG.combat.comboDecay, depth)) {
      this.attack(a, d, { mult, depth: depth + 1 });
    }
    // counter (from the defender), never chained
    if (!o.counter && !d.dead && (d.guardUntil > this.t || this.rng() < sd.counter)) this.attack(d, a, { counter: true });
  }

  fire(f: Fighter, on: Trigger["on"], other?: Fighter) {
    if (f.dead) return;
    if (on === "kill" && f.random) this.randomBuff(f);
    if (on === "attack" && f.random404 && this.rng() < 0.1) this.random404(f, other);
    f.triggers.forEach((tr, i) => {
      if (tr.on !== on) return;
      if (tr.icd && (f.icd[i] ?? -1e9) > this.t) return;
      if (tr.chance !== undefined && this.rng() >= tr.chance) return;
      if (tr.icd) f.icd[i] = this.t + tr.icd;
      this.ev.push({ t: this.t, k: "skill", src: f.id, which: "trigger" });
      this.run(f, tr.fx, true);
    });
  }
  randomBuff(f: Fighter) {
    const opts = ["atkPct", "crit", "spdPct", "shield"]; const pick = opts[Math.floor(this.rng() * opts.length)];
    const v = 0.1 + this.rng() * 0.15;   // bounded 10–25%
    if (pick === "shield") this.run(f, [{ k: "shield", pct: v, dur: 8 }], true); else f.buffs.push({ stat: pick, add: v, until: this.t + 8 });
  }
  random404(f: Fighter, other?: Fighter) {
    const r = Math.floor(this.rng() * 4);
    const fx: Effect[] = [[{ k: "dmg", mult: 2.5 }], [{ k: "shield", pct: 0.3, dur: 6 }], [{ k: "resetCd" }], [{ k: "heal", pct: 0.25 }]][r] as Effect[];
    this.run(f, fx, true);
  }

  // ---------------- skills ----------------
  run(f: Fighter, fx: Effect[], fromTrigger = false) {
    let stackBonus = 0;
    for (const e of fx) {
      const tgt = this.target(f);
      switch (e.k) {
        case "dmg": {
          const targets = e.aoe ? (f.side === "P" ? this.alive() : [this.player]) : tgt ? [tgt] : [];
          for (let h = 0; h < (e.hits ?? 1); h++) for (const t of targets) this.attack(f, t, { mult: e.mult + stackBonus, skill: true, stunChance: e.stunChance, stunDur: e.stunDur });
          break;
        }
        case "buff": f.buffs.push({ stat: e.stat, add: e.add, until: this.t + e.dur }); break;
        case "shield": {
          const amt = Math.min(f.maxHp * CFG.combat.shieldCap, (f.shieldUntil > this.t ? f.shield : 0) + f.maxHp * e.pct);
          f.shield = amt; f.shieldUntil = this.t + e.dur; this.ev.push({ t: this.t, k: "shield", dst: f.id, amt }); break;
        }
        case "heal": this.heal(f, f.maxHp * e.pct); break;
        case "cleanse": f.dots = []; f.stunUntil = this.t; break;
        case "summon": f.summons.push({ dmg: e.pct, period: 1 / e.aps, next: this.t, until: this.t + e.dur, name: e.name }); break;
        case "dot": {
          const targets = f.side === "P" ? this.alive() : [this.player];
          const atk = this.stat(f).atk;
          for (const t of targets) t.dots.push({ dps: atk * e.pct, until: this.t + e.dur });
          break;
        }
        case "guardCounter": f.guardUntil = this.t + e.dur; break;
        case "resetCd": f.activeReady = this.t; break;
        case "stack": f.stacks[e.id] = Math.min(e.max, (f.stacks[e.id] || 0) + 1); break;
        case "consumeStacks": stackBonus = (f.stacks[e.id] || 0) * e.multPerStack; f.stacks[e.id] = 0; break;
        case "loot": this.lootMult = Math.max(this.lootMult, e.treasuryMult); this.ev.push({ t: this.t, k: "loot", mult: e.treasuryMult }); break;
      }
    }
    if (!fromTrigger && f.random) { /* skill casts don't roll Vegas */ }
  }
  castActive(f: Fighter) {
    if (!f.hero || f.dead || this.stunned(f) || this.t < f.activeReady) return false;
    const s = this.stat(f);
    f.activeReady = this.t + (f.hero.active.cd ?? 10) * (1 - s.cdr);
    this.ev.push({ t: this.t, k: "skill", src: f.id, which: "active", name: f.hero.active.name[0] });
    this.run(f, f.hero.active.fx);
    return true;
  }
  castUlt(f: Fighter) {
    if (!f.hero || f.dead || this.stunned(f) || f.energy < CFG.combat.ultEnergyMax) return false;
    f.energy = 0;
    this.ev.push({ t: this.t, k: "skill", src: f.id, which: "ult", name: f.hero.ult.name[0] });
    this.run(f, f.hero.ult.fx);
    return true;
  }

  // ---------------- time ----------------
  tick(dt = CFG.combat.dt, autoAttackPlayer = true) {
    this.t += dt;
    const all = [this.player, ...this.enemies];
    for (const f of all) {
      if (f.dead) continue;
      f.buffs = f.buffs.filter(b => b.until > this.t);
      f.dots = f.dots.filter(d => d.until > this.t);
      for (const d of f.dots) { const dm = this.applyDamage(null, f, d.dps * dt, "dot"); if (dm > 0) this.ev.push({ t: this.t, k: "dot", dst: f.id, dmg: dm }); }
      if (f.dead) continue;
      if (f.trait === "regen") this.heal(f, f.maxHp * (f.id.startsWith("boss") ? CFG.boss.regenPerSec : 0.02) * dt);
      if (f.trait === "enrage") f.mods.atkPct = Math.min(1.5, (f.mods.atkPct || 0) + 0.03 * dt);
      f.summons = f.summons.filter(s => s.until > this.t);
      for (const s of f.summons) while (s.next <= this.t) {
        s.next += s.period; const tg = this.target(f);
        if (tg) { const dm = this.applyDamage(f, tg, this.stat(f).atk * s.dmg * (CFG.combat.defK / (CFG.combat.defK + this.stat(tg).def)), "summon"); this.ev.push({ t: this.t, k: "summon", src: f.id, dst: tg.id, dmg: dm, name: s.name }); }
      }
    }
    if (this.auto && !this.player.dead) { this.castActive(this.player); this.castUlt(this.player); }
    for (const f of all) {
      if (f.dead || this.stunned(f)) continue;
      if (f.side === "P" && !autoAttackPlayer) continue;
      if (this.t >= f.nextAttack) {
        const tg = this.target(f);
        if (tg) { this.attack(f, tg, { mult: f.hero?.normal.mult ?? 1 }); f.nextAttack = this.t + 1 / this.stat(f).spd; }
      }
    }
  }
  over() { return this.player.dead ? "lose" : this.alive().length === 0 ? "win" : null; }
}

export function fighter(p: Partial<Fighter> & Pick<Fighter, "id" | "name" | "side" | "base" | "mods">): Fighter {
  const maxHp = finalize(p.base, p.mods).hp;
  return {
    maxHp, hp: maxHp, shield: 0, shieldUntil: 0, buffs: [], energy: 0, activeReady: 1.5, nextAttack: 0.3,
    stunUntil: 0, stunLog: [], immuneUntil: 0, dots: [], summons: [], stacks: {}, triggers: [], icd: {},
    surviveOnce: 0, firstLethalReduce: 0, usedSurvive: false, usedReduce: false, guardUntil: 0,
    lsWindowStart: 0, lsHealed: 0, dead: false, ...p,
  } as Fighter;
}
