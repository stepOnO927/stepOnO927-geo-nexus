// Real-time boss fight controller (player-driven), built on the shared Battle.
import { CFG } from "./config";
import { Battle, type Fighter } from "./combat";
import type { BossDef, BossMove } from "./content";
import type { Rng } from "../core/rng";

export type Input = "attack" | "skill" | "ult" | "dodge" | "blockStart" | "blockEnd" | "potion";
export interface Telegraph { move: BossMove; start: number; impact: number; hitsLeft: number; nextHit: number }

export class BossFight {
  b: Battle; boss: Fighter; p: Fighter;
  tele: Telegraph | null = null; nextMoveAt = 1.5; moveIdx = 0;
  iframesUntil = 0; dodgeReady = 0; blocking = false; blockStartedAt = -9; attackReady = 0;
  potions = 2; log: { t: number; text: string; cls: string }[] = []; interrupts = 0; perfectBlocks = 0; dodges = 0;
  timeLimit = 120;

  constructor(public def: BossDef, player: Fighter, boss: Fighter, public rng: Rng) {
    this.p = player; this.boss = boss;
    this.b = new Battle(rng, player, [boss], false);
    this.timeLimit = CFG.boss.timeLimit[def.kind];
  }
  get t() { return this.b.t; }
  result(): "win" | "lose" | null { if (this.boss.dead) return "win"; if (this.p.dead || this.t >= this.timeLimit) return "lose"; return null; }

  input(i: Input) {
    if (this.result()) return;
    const t = this.t, stunned = this.b.stunned(this.p);
    switch (i) {
      case "attack":
        if (stunned || t < this.attackReady || this.blocking) return;
        this.attackReady = t + CFG.boss.playerAttackCd / Math.max(0.5, this.b.stat(this.p).spd);
        this.b.attack(this.p, this.boss, { mult: 1 });
        this.checkInterrupt(); break;
      case "skill": if (!this.blocking && this.b.castActive(this.p)) this.checkInterrupt(); break;
      case "ult": if (!this.blocking && this.b.castUlt(this.p)) this.checkInterrupt(); break;
      case "dodge":
        if (stunned || t < this.dodgeReady) return;
        this.dodgeReady = t + CFG.boss.dodgeCooldown; this.iframesUntil = t + CFG.boss.dodgeIFrames; break;
      case "blockStart": if (!stunned) { this.blocking = true; this.blockStartedAt = t; } break;
      case "blockEnd": this.blocking = false; break;
      case "potion": if (this.potions > 0 && this.p.hp < this.p.maxHp) { this.potions--; this.b.heal(this.p, this.p.maxHp * 0.35); this.say("+35% HP", "heal"); } break;
    }
  }
  say(text: string, cls: string) { this.log.push({ t: this.t, text, cls }); if (this.log.length > 30) this.log.shift(); }

  /** A boss channel is interrupted if the boss is stunned while channelling. */
  checkInterrupt() {
    if (this.tele && this.tele.move.type === "channel" && this.b.stunned(this.boss) && this.t < this.tele.impact) {
      this.tele = null; this.interrupts++; this.boss.vulnerableUntil = this.t + 3;
      this.nextMoveAt = this.t + 1.5; this.say("INTERRUPTED!", "good");
    }
  }

  private incoming(mult: number, unblockableDodge = false) {
    const t = this.t;
    if (!unblockableDodge && t < this.iframesUntil) { this.dodges++; this.say("DODGE", "good"); return; }
    let m = mult;
    if (this.blocking) {
      if (t - this.blockStartedAt <= CFG.boss.perfectBlockWindow) { this.perfectBlocks++; this.say("PERFECT BLOCK", "good"); this.b.attack(this.p, this.boss, { counter: true, mult: 1.5 }); return; }
      m *= 1 - CFG.boss.blockDR;
    }
    const s = this.b.stat(this.boss);
    const dmg = s.atk * m * (CFG.combat.defK / (CFG.combat.defK + this.b.stat(this.p).def)) * (this.rng() < s.crit ? s.critDmg : 1);
    const dealt = this.b.applyDamage(this.boss, this.p, dmg, "hit");
    this.b.ev.push({ t, k: "hit", src: this.boss.id, dst: "P", dmg: dealt, crit: false, combo: false, counter: false });
  }

  tick(dt = CFG.combat.dt) {
    if (this.result()) return;
    this.b.tick(dt, false);   // DoTs, summons, regen, buffs; player does not auto-attack
    this.checkInterrupt();
    const t = this.t;
    if (this.b.stunned(this.boss)) return;
    if (this.tele) {
      const tl = this.tele;
      if (tl.move.type === "barrage") {
        if (t >= tl.impact && tl.nextHit <= t && tl.hitsLeft > 0) { this.incoming(tl.move.mult); tl.hitsLeft--; tl.nextHit = t + 0.22; }
        if (tl.hitsLeft <= 0) this.endMove();
      } else if (t >= tl.impact) {
        if (tl.move.type === "channel") { this.incoming(tl.move.mult, true); this.b.run(this.boss, [{ k: "shield", pct: 0.12, dur: 6 }]); this.say(tl.move.name[0], "bad"); }
        else this.incoming(tl.move.mult);
        this.endMove();
      }
      return;
    }
    if (t >= this.nextMoveAt) {
      const moves = this.def.moves;
      // jab between every special move; specials rotate
      const special = moves.filter(m => m.type !== "jab");
      const mv = this.moveIdx % 2 === 0 ? moves.find(m => m.type === "jab")! : special[Math.floor(this.moveIdx / 2) % special.length];
      this.moveIdx++;
      const tg = mv.type === "jab" ? 0.6 : CFG.boss.telegraph[mv.type];
      const fast = this.def.trait === "fast" ? 0.8 : 1;
      this.tele = { move: mv, start: t, impact: t + tg * fast, hitsLeft: mv.hits ?? 1, nextHit: t + tg * fast };
    }
  }
  endMove() { this.tele = null; this.nextMoveAt = this.t + (this.def.trait === "fast" ? 0.6 : 0.9); }
}

/** Scripted players used by the boss-beatability test and nothing else. */
export function botStep(f: BossFight, skill: "skilled" | "afk") {
  if (skill === "afk") { f.input("attack"); return; }
  const tl = f.tele, t = f.t;
  if (f.p.hp < f.p.maxHp * 0.3) f.input("potion");
  if (tl) {
    const until = tl.impact - t;
    if (tl.move.type === "slam" && until <= 0.2 && until > 0) { f.input("dodge"); return; }
    if (tl.move.type === "barrage" && until <= 0.15) { if (!f.blocking) f.input("blockStart"); return; }
    if (tl.move.type === "channel") {
      f.input("skill"); f.input("ult");
      if (until <= 0.2 && !f.blocking) f.input("blockStart");
      if (until > 0.2) f.input("attack");
      return;
    }
    if (tl.move.type === "jab" && until <= 0.12 && until > 0) { f.input("blockStart"); return; }
  } else if (f.blocking) f.input("blockEnd");
  if (!tl || tl.move.type !== "barrage") { if (f.blocking && (!tl || tl.move.type === "jab")) f.input("blockEnd"); f.input("skill"); f.input("ult"); f.input("attack"); }
}
