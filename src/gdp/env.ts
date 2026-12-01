// Stage environment: scene mechanics and weather executed inside the battle
// simulation. Every timed event emits a warning event first (WEv "env" with
// warn=true) so the UI can show it before it lands — nothing punishes silently.
import { SCENE, MECHS, BILLS, SHOP_ITEMS, type SceneDef, type Weather, type Bill } from "./stages";
import type { War, Unit, Proj } from "./war";
import { W, LANES, laneOf, laneCenter } from "./war";

const STRAIGHT = new Set(["flag", "fast", "slash", "beam", "pierce", "giant", "emblem", "arrow"]);
const ELECTRIC = new Set(["beam", "digits", "shock"]);
/** stacked-platform floor (0–2) of a y position */
export const floorOf = (y: number) => Math.min(2, Math.floor((y / W.height) * 3));
export const MACHINE_SHAPES = new Set(["car", "machine", "building", "box", "server", "cart"]);

export class Env {
  scene: SceneDef; weather: Weather;
  next: Record<string, number> = {}; until: Record<string, number> = {}; warned: Record<string, number> = {};
  windDir = 1; market: "bull" | "bear" | null = null; hype = 0; coins = 0;
  bills: Bill[] | null = null; billsUntil = 0; activeBill: { id: string; until: number } | null = null;
  shopOpen = false; machineReady = false; trainLane = -1; trainAt = 0; level: Record<number, number> = {};
  civPerformed = false; lastLightning = 0; boughtLog: string[] = [];
  /** interactive=false → auto battle: abstain from bills, auto-buy the cheapest shop item, auto-use machines */
  constructor(sceneId: string, weather: Weather, public interactive = false) { this.scene = SCENE[sceneId]; this.weather = weather; }
  get mech() { return this.scene.mech; }
  cfg() { return MECHS[this.mech]; }

  private emit(war: War, what: string, warn = false, until = 0, data?: any) { war.emit({ t: war.t, k: "env", what, warn, until, data } as any); }
  /** fire a periodic event: warn `warn` seconds before, then run `fn` */
  private cycle(war: War, key: string, every: number, warn: number, first: number, fn: () => void) {
    const t = war.t; if (this.next[key] === undefined) this.next[key] = first;
    if (warn > 0 && this.warned[key] !== this.next[key] && t >= this.next[key] - warn) { this.warned[key] = this.next[key]; this.emit(war, key, true, this.next[key]); }
    if (t >= this.next[key]) { this.next[key] = t + every; fn(); }
  }

  setup(war: War) {
    // stacked platforms: every unit stands on a floor 0..2 (by lane) — straight shots across floors may miss
    if (this.mech === "platforms") for (const u of war.units) this.level[u.uid] = Math.min(2, Math.floor(laneOf(u.y) * 3 / LANES));
  }

  tick(war: War, dt: number) {
    const t = war.t, c = this.cfg(), P = () => war.alive("P").filter(u => u.kind === "hero" || u.kind === "city");
    switch (this.mech) {
      case "wind": this.cycle(war, "wind", c.every, c.warn, 6, () => { this.windDir = -this.windDir; this.emit(war, "windShift", false, 0, this.windDir); }); break;
      case "fountain": case "geothermal": case "tide": {
        this.cycle(war, this.mech, c.every, c.warn, 5, () => {
          this.until[this.mech] = t + c.dur; this.emit(war, this.mech, false, t + c.dur);
          if (this.mech !== "tide") war.zones.push({ id: war.zoneSeq++, side: "P", x: 260, y: W.height / 2, r: 170, until: t + c.dur, kind: "heal", pct: this.mech === "fountain" ? 0.03 : 0.02, energy: this.mech === "fountain" ? 3 : 5, src: 0 });
          if (this.mech === "geothermal") war.zones.push({ id: war.zoneSeq++, side: "P", x: 760, y: W.height / 2, r: 150, until: t + c.dur, kind: "burn", pct: 0.25, energy: 0, src: P()[0]?.uid || 0 });
        });
        if (this.mech === "tide" && t < (this.until.tide || 0)) for (const e of war.alive("E")) if (e.melee && e.kind !== "boss" && e.x < 760) e.x = Math.min(W.width - 40, e.x + 80 * dt);
        break;
      }
      case "shop": this.cycle(war, "shop", c.every, c.warn, 8, () => {
        this.shopOpen = true; this.until.shop = t + c.dur; this.emit(war, "shopOpen", false, t + c.dur);
        if (!this.interactive) { const it = SHOP_ITEMS.filter(i => i.cost <= this.coins).sort((a, b) => a.cost - b.cost)[0]; if (it) this.buy(war, it.id); }
      }); if (this.shopOpen && t >= this.until.shop) this.shopOpen = false; break;
      case "machine": this.cycle(war, "machine", c.every, c.warn, 8, () => { this.machineReady = true; this.until.machine = t + c.dur; this.emit(war, "machineReady", false, t + c.dur); });
        if (this.machineReady && t >= this.until.machine) this.useMachine(war); break;
      case "containers": case "supply": this.cycle(war, this.mech, c.every, c.warn, 6, () => {
        const team = P(); if (!team.length) return;
        if (this.mech === "supply") { for (const x of team) war.giveShield(x, 0.12, 8); this.emit(war, "supplyDrop"); }
        else { const x = team[Math.floor(war.rng() * team.length)]; war.supply(x); this.emit(war, "containerDrop", false, 0, x.uid); }
      }); break;
      case "bills": this.cycle(war, "bills", c.every, 0, 10, () => {
        const pool = BILLS.slice(); const pick: Bill[] = []; while (pick.length < 3) pick.push(pool.splice(Math.floor(war.rng() * pool.length), 1)[0]);
        this.bills = pick; this.billsUntil = t + 6; this.emit(war, "bills", false, t + 6, pick.map(b => b.id));
      });
        if (this.bills && t >= this.billsUntil) { this.bills = null; this.emit(war, "billAbstain"); } // not answered (or auto battle) → abstain
        if (this.activeBill) { this.billTick(war, dt); if (t >= this.activeBill.until) { this.activeBill = null; this.emit(war, "billEnd"); } }
        break;
      case "civlink": if (war.civ && this.scene.civLinks?.includes(war.civ.def.id)) {
        war.civ.energy = Math.min(100, war.civ.energy + dt * 2); // ×2 regen (base 2/s)
        this.cycle(war, "civlink", c.every, 0, 3, () => {
          this.emit(war, "civPerformance", false, t + c.dur, war.civ!.def.id);
          const host = P()[0]; if (!host) return; const proxy = war.civProxy(host);
          war.spawnSummon(proxy, war.civ!.def.summon, 2, 8, true);
        });
      } break;
      case "rails": this.cycle(war, "rails", c.every, c.warn, 7, () => { if (this.trainLane < 0) this.trainLane = this.pendingLane(war); this.trainAt = t; this.emit(war, "train", false, 0, this.trainLane);
        for (const u of [...war.alive("P"), ...war.alive("E")]) if (u.kind !== "boss" && laneOf(u.y) === this.trainLane && u.untargetableUntil <= t) { const dmg = u.maxHp * (u.side === "P" ? 0.12 : 0.25); war.applyDamage(null, u, dmg, null); war.emit({ t, k: "hit", src: 0, dst: u.uid, dmg, crit: false, counter: false, skill: true, x: u.x, y: u.y, pen: false }); }
      });
        if (this.warned.rails === this.next.rails && this.trainLane < 0) this.trainLane = this.pendingLane(war);
        if (t - this.trainAt > 1) this.trainLane = this.warned.rails === this.next.rails ? this.trainLane : -1;
        break;
      case "water": for (const e of war.alive("E")) if (e.melee && e.moveSpeed > 0) e.moveSpeed = e.moveSpeed; // slow applied in moveMult
        this.cycle(war, "gondola", c.every, 0, 8, () => { const team = P(); if (!team.length) return; const x = team.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; x.fallbackUntil = t + c.dur; this.emit(war, "gondola", false, t + c.dur, x.uid); }); break;
      case "market": this.cycle(war, "market", c.every, c.warn, 8, () => { this.market = war.rng() < 0.5 ? "bull" : "bear"; this.until.market = t + c.dur; this.emit(war, this.market, false, t + c.dur); });
        if (this.market && t >= this.until.market) this.market = null; break;
      case "landmark": this.cycle(war, "landmark", c.every, c.warn, 8, () => { const host = P()[0]; if (host) { war.spawnSummon(host, "building", 1, c.dur); this.emit(war, "landmarkRise"); } }); break;
      case "ice": this.cycle(war, "penguin", c.every, 0, 6, () => { const host = P()[0]; if (host) { war.spawnSummon(host, "penguin", 1, c.dur); this.emit(war, "penguin"); } }); break;
      case "sandstorm": this.cycle(war, "sandstorm", c.every, c.warn, 10, () => { this.until.sandstorm = t + c.dur; this.emit(war, "sandstorm", false, t + c.dur); }); break;
      case "traffic": this.cycle(war, "traffic", c.every, c.warn, 8, () => { this.until.traffic = t + c.dur; this.emit(war, "redLight", false, t + c.dur); }); break;
      case "darkness": this.cycle(war, "darkness", c.every, c.warn, 9, () => { this.until.darkness = t + c.dur; this.emit(war, "gravity", false, t + c.dur);
        for (const e of war.alive("E")) { if (e.kind !== "boss") { e.x += (W.width * 0.62 - e.x) * 0.5; e.y += (W.height / 2 - e.y) * 0.5; } const dmg = e.maxHp * 0.05; war.applyDamage(null, e, dmg, null); war.emit({ t, k: "hit", src: 0, dst: e.uid, dmg, crit: false, counter: false, skill: true, x: e.x, y: e.y, pen: false }); }
      }); break;
    }
    // weather events
    if (this.weather === "storm") {
      if (this.next.lightning === undefined) this.next.lightning = 9;
      if (this.warned.lightning !== this.next.lightning && t >= this.next.lightning - 1) { this.warned.lightning = this.next.lightning; this.emit(war, "lightning", true, this.next.lightning); }
      if (t >= this.next.lightning) { this.next.lightning = t + 9; const foes = war.alive("E"); const team = P();
        if (foes.length && team.length) { const e = foes[Math.floor(war.rng() * foes.length)]; const atk = team.reduce((a, u) => a + war.stat(u).atk, 0) / team.length; const dmg = atk * 1.5; war.applyDamage(null, e, dmg, null); war.emit({ t, k: "hit", src: 0, dst: e.uid, dmg, crit: true, counter: false, skill: true, x: e.x, y: e.y, pen: false }); this.emit(war, "lightningStrike", false, 0, e.uid); } }
    }
  }
  private pendingLane(war: War) { const ls = war.alive("E").map(u => laneOf(u.y)); return ls.length ? ls[Math.floor(war.rng() * ls.length)] : Math.floor(war.rng() * LANES); }

  // ---------------- hooks called by war.ts ----------------
  projSpeed(p: Proj): number {
    let m = 1;
    if (this.mech === "wind") m *= (p.side === "P" ? this.windDir : -this.windDir) > 0 ? 1.3 : 0.7;
    if (this.mech === "lowgrav") m *= 0.8;
    if (this.mech === "altitude") m *= 1.15;
    if (this.mech === "darkness" && p.side === "P") m *= 1.2;
    return m;
  }
  extraBounce() { return this.mech === "lowgrav" ? 1 : 0; }
  /** additive accuracy modifier (negative = more misses) */
  accMod(a: Unit | undefined, d: Unit, p: Proj, war: War): number {
    let m = 0; const t = war.t;
    if (this.mech === "sandstorm" && t < (this.until.sandstorm || 0)) m -= 0.15;
    if (this.weather === "sand") m -= 0.08;
    if (this.weather === "fog" && a && Math.abs(a.x - d.x) > 450) m -= 0.1;
    if (this.mech === "jungle" && p.side === "E" && d.row > 0) m -= 0.1;
    if (this.mech === "wind" && STRAIGHT.has(p.kind) && (p.side === "P" ? this.windDir : -this.windDir) < 0) m -= 0.08;
    if (this.mech === "platforms" && STRAIGHT.has(p.kind) && a && floorOf(a.y) !== floorOf(d.y)) m -= 0.25;
    return m;
  }
  dodgeAdd(u: Unit) { return this.mech === "lowgrav" ? 0.08 : 0; }
  dmgMult(a: Unit | undefined, d: Unit, p: Proj, war: War): number {
    let m = 1;
    if (ELECTRIC.has(p.kind)) m *= this.weather === "storm" ? 0.8 : this.weather === "rain" ? 0.85 : 1;
    if (p.side === "P" && this.mech === "arena") m *= 1 + 0.02 * this.hype;
    if (this.market === "bull" && p.side === "P") m *= 1.2;
    if (this.market === "bear" && d.side === "E") m *= 1 / 1.3;
    return m;
  }
  critAdd() { return this.weather === "night" ? 0.04 : 0; }
  energyMult(u: Unit) { return (this.weather === "aurora" && u.side === "P" ? 1.15 : 1) * (this.mech === "altitude" && u.side === "P" ? 0.85 : 1) * (this.activeBill?.id === "overtime" && u.side === "P" ? 0.6 : 1); }
  moveMult(u: Unit, war: War): number {
    if (this.mech === "traffic" && war.t < (this.until.traffic || 0) && u.kind !== "boss") return 0;
    let m = 1;
    if (u.melee && u.side === "E" && this.mech === "water") m *= 0.65;
    if (u.melee && this.mech === "snowdrift") m *= u.behaviour === "charge" || u.behaviour === "pass" ? 0.8 : 0.7;
    if (u.melee && this.weather === "snow") m *= 0.8;
    return m;
  }
  /** ice: enemy melee overshoot their target by 30 px before they can swing */
  reachAdd(u: Unit) { return this.mech === "ice" && u.side === "E" && u.melee ? -30 : 0; }
  onTeamHit(war: War, counter: boolean) { if (this.mech === "arena") this.hype = Math.min(25, this.hype + (counter ? 3 : 1)); }
  onTeamHurt(war: War) { if (this.mech === "arena" && this.hype) { this.hype = 0; } }
  onCrit(war: War, a: Unit) { if (this.mech === "crowd" && a.side === "P") for (const u of war.alive("P")) u.energy = Math.min(100, u.energy + 2); }
  onKill(war: War, d: Unit) { if (d.side === "E" && this.mech === "shop") this.coins++; if (d.side === "E" && this.activeBill?.id === "mallexpand") { war.lootMult = Math.max(war.lootMult, 2); war.lootUntil = war.t + 2; } }
  spdAdd(u: Unit) { if (u.side === "P" && this.activeBill?.id === "overtime") return 0.3; if (u.side === "P" && this.activeBill?.id === "mallexpand") return 0.1; if (u.side === "E" && this.activeBill?.id === "freetrade") return 0.15; return 0; }
  statAdd(u: Unit): Record<string, number> {
    const b = this.activeBill?.id; if (!b) return {};
    if (u.side === "P") return ({ microprotect: { atkPct: -0.1 }, civrevival: {}, mallexpand: { defPct: -0.2 }, infrastructure: { crit: -0.08 }, austerity: { dr: 0.2, atkPct: -0.15 }, freetrade: { lifesteal: 0.06 } } as Record<string, Record<string, number>>)[b] || {};
    return {};
  }

  // ---------------- player actions ----------------
  chooseBill(war: War, id: string | null) {
    if (!this.bills) return false; const b = id ? this.bills.find(x => x.id === id) : null; this.bills = null;
    if (!b) { this.emit(war, "billAbstain"); return true; }
    this.activeBill = { id: b.id, until: war.t + MECHS.bills.dur }; this.emit(war, "billPassed", false, this.activeBill.until, b.id);
    const team = war.alive("P").filter(u => u.kind === "hero" || u.kind === "city"); const host = team[0];
    if (b.id === "transit" && host) { war.spawnSummon(host, "train", 3, 4); for (const u of team) u.activeReady = Math.max(u.activeReady, war.t + 3); }
    if (b.id === "civrevival") { if (war.civ) war.civ.energy = Math.min(100, war.civ.energy + 60); for (const u of team) war.applyDamage(null, u, u.maxHp * 0.08, null); }
    if (b.id === "infrastructure" && host) war.spawnSummon(host, "tower", 2, 12);
    return true;
  }
  private billTick(war: War, dt: number) {
    if (this.activeBill?.id === "microprotect") { if ((this.next.mp ?? 0) <= war.t) { this.next.mp = war.t + 4; const x = war.alive("P").filter(u => u.kind === "hero" || u.kind === "city").sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (x) war.giveShield(x, 0.1, 5); } }
  }
  buy(war: War, id: string) {
    const it = SHOP_ITEMS.find(i => i.id === id); if (!it || !this.shopOpen || this.coins < it.cost) return false;
    this.coins -= it.cost; const team = war.alive("P").filter(u => u.kind === "hero" || u.kind === "city"); const host = team[0];
    if (id === "coffee") for (const u of team) u.buffs.push({ stat: "spdPct", add: 0.2, until: war.t + 10 });
    if (id === "umbrella") for (const u of team) war.giveShield(u, 0.15, 8);
    if (id === "bandage") for (const u of team) war.heal(u, u.maxHp * 0.15);
    if (id === "battery") for (const u of team) u.energy = Math.min(100, u.energy + 35);
    if (id === "firework" && host) war.run(host, [{ k: "dmg", mult: 2.5, aoe: true }]);
    this.boughtLog.push(id); this.emit(war, "bought", false, 0, id); return true;
  }
  useMachine(war: War) {
    if (!this.machineReady) return false; this.machineReady = false;
    const host = war.alive("P").find(u => u.kind === "hero" || u.kind === "city"); if (host) war.run(host, [{ k: "dmg", mult: 3, aoe: true }]);
    this.emit(war, "machineFired"); return true;
  }
}
export { laneCenter };
