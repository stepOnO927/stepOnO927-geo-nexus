// GDP WARS — every tunable number lives here (spec §17: independently configured).
export type Rarity = "N" | "R" | "SR" | "SSR" | "UR" | "LR" | "EX";
export const RARITIES: Rarity[] = ["N", "R", "SR", "SSR", "UR", "LR", "EX"];
export type Grade = "F" | "E" | "D" | "C" | "B" | "A" | "S" | "SS" | "SSS" | "EX";
export const GRADES: Grade[] = ["F", "E", "D", "C", "B", "A", "S", "SS", "SSS", "EX"];

export type StatKey =
  | "atk" | "hp" | "def" | "spd" | "acc" | "crit" | "critDmg" | "dodge" | "counter" | "combo"
  | "lifesteal" | "stun" | "stunRes" | "dr" | "cdr" | "gdp" | "treasury";
export const STAT_KEYS: StatKey[] = ["atk", "hp", "def", "spd", "acc", "crit", "critDmg", "dodge", "counter", "combo", "lifesteal", "stun", "stunRes", "dr", "cdr", "gdp", "treasury"];

export const CFG = {
  rarity: {
    color: { N: "#9aa3ad", R: "#3fbf5f", SR: "#3a8dff", SSR: "#a55cff", UR: "#ffb400", LR: "#ff3b3b", EX: "rainbow" } as Record<Rarity, string>,
    statMult: { N: 1, R: 1.06, SR: 1.12, SSR: 1.2, UR: 1.28, LR: 1.36, EX: 1.44 } as Record<Rarity, number>,
    shardsOnDupe: { N: 5, R: 8, SR: 12, SSR: 20, UR: 30, LR: 40, EX: 50 } as Record<Rarity, number>,
    salvageMats: { N: 1, R: 3, SR: 8, SSR: 20, UR: 50, LR: 120, EX: 200 } as Record<Rarity, number>,
    subCount: { N: 0, R: 1, SR: 1, SSR: 2, UR: 3, LR: 4, EX: 4 } as Record<Rarity, number>,
    gearMult: { N: 1, R: 1.4, SR: 1.9, SSR: 2.6, UR: 3.5, LR: 4.6, EX: 5.2 } as Record<Rarity, number>,
  },
  /** growth per level multiplier for a stat with this grade */
  gradeGrowth: { F: 0.5, E: 0.6, D: 0.72, C: 0.85, B: 1, A: 1.15, S: 1.32, SS: 1.5, SSS: 1.7, EX: 1.95 } as Record<Grade, number>,
  level: { max: 200, perLevel: 0.034, costBase: 40, costGrowth: 1.075 }, // stat × (1 + perLevel·grade)^(level−1)
  awaken: { maxStars: 5, shardCost: [10, 20, 40, 80, 120], statPerStar: 0.1 },

  /** caps: hard limits, and soft caps applied as cap·(1−e^(−raw/cap)) */
  softCap: { dodge: 0.6, lifesteal: 0.3, stun: 0.45, cdr: 0.5, counter: 0.5, combo: 0.6, dr: 0.7, crit: 0.9 } as Partial<Record<StatKey, number>>,
  hardMin: { spd: 0.3, acc: 0.5, critDmg: 1.2 },
  hardMax: { spd: 6, stunRes: 0.8, gdp: 20, treasury: 20 },

  combat: {
    dt: 0.1,
    maxExtraHits: 3,          // combo chain cap
    comboDecay: 0.5,          // each further combo hit: chance × 0.5
    minHitChance: 0.35,
    defK: 100,                // damage × K / (K + def)
    ultEnergyMax: 100, energyOnAttack: 9, energyOnHurt: 5,
    stunDR: { window: 6, mult: 0.5, immuneAfter: 3, immuneTime: 4 },
    lifestealPerSecondCap: 0.12, // max heal from lifesteal per second, as fraction of max HP
    shieldCap: 0.8,             // max shield as fraction of max HP
  },

  stage: {
    wavesPerStage: 10, eliteWave: 10,
    monsterHp: 30, monsterAtk: 4.5, monsterDef: 3,
    hpGrowth: 1.08, atkGrowth: 1.065, defGrowth: 1.03,
    eliteMult: { hp: 4, atk: 1.6 },
    rewardGrowth: 1.085,
    treasuryPerKill: 6, gdpPerKill: 0.35,   // GDP in millions USD
    eliteRewardMult: 6,
    gearDropChance: 0.02, eliteGearDrop: 0.35, matDropChance: 0.25,
    retreatSeconds: 30,
    maxMonstersPerWave: 3,
  },

  economy: {
    offlineCapHours: 8, offlineEfficiency: 0.5,
    goldPerElite: 1, goldPerBoss: 8,
    knowledgeToGold: 10,   // KP per gold
  },

  gacha: {
    pools: {
      hero: { rates: { N: 38, R: 30, SR: 18, SSR: 9, UR: 3.8, LR: 1.0, EX: 0.2 } as Record<Rarity, number>, cost: 400, goldCost: 12 },
      landmark: { rates: { N: 40, R: 30, SR: 17, SSR: 9, UR: 3, LR: 1, EX: 0 } as Record<Rarity, number>, cost: 300, goldCost: 9 },
      city: { rates: { N: 0, R: 0, SR: 0, SSR: 70, UR: 24, LR: 6, EX: 0 } as Record<Rarity, number>, cost: 900, goldCost: 25 },
      civ: { rates: { N: 0, R: 0, SR: 30, SSR: 45, UR: 18, LR: 7, EX: 0 } as Record<Rarity, number>, cost: 800, goldCost: 22 },
      weapon: { rates: { N: 38, R: 30, SR: 18, SSR: 9.3, UR: 3.5, LR: 1, EX: 0.2 } as Record<Rarity, number>, cost: 300, goldCost: 9 },
    },
    tenGuaranteeMin: "SR" as Rarity,   // every 10-pull contains at least one SR+
    softPityStart: 60, softPityStep: 0.05, hardPity: 80, // UR+ guarantee
    costScalesWithStage: true,
  },

  gear: {
    maxEnhance: 15, enhanceMainPct: 0.1, enhanceCostBase: 30, enhanceCostGrowth: 1.26, enhanceMatBase: 1, enhanceMatGrowth: 1.25,
    plazaStackDecay: 0.6, plazaSlotsAtLevel: [1, 15, 35, 60],
    fuseCount: 3,
  },

  city: {
    maxDistrictLevel: 20, costBase: 80, costGrowth: 1.35, cityTotalPenalty: 0.18,
    specializationShare: 0.4, specializationBonus: 0.25,
    tradeRouteBonus: 0.06, routesPerTransport: 3, maxRoutes: 8,
    tiers: [0, 10, 30, 60, 100],
    perLevel: { res: 0.03, com: 0.6, ind: 0.012, fin: 0.015, tour: 0.01, trans: 0, sci: 0.006, pub: 0.012 },
  },

  civ: { awakenShards: 40 },
  /** UPDATE II attribute formulas (tuned by tests/sim-v2): population → attack frequency, GDP per capita → attack quality */
  econ: { freqA: 0.6, freqB: 0.55, freqDiv: 10000, qualA: 40, qualB: 80, qualDiv: 1000, spdBase: 0.66, spdPerF: 0.28, atkQualRef: 120, atkQualExp: 0.6 },
  team: { monsterHpPerHero: 0.45, extraMonstersPerHero: 0.5, bossHpPerHero: 1.0, bossHpScale: 0.55, bossAtkPerHero: 0.25, simDt: 0.1 },
  boss: {
    refresh: { city: 300, regional: 1200 }, maxCharges: 3,
    hpMult: 12, atkMult: 1.5, timeLimit: { city: 120, regional: 150 }, regenPerSec: 0.004, levelGrowth: 1.18,
    telegraph: { slam: 1.6, barrage: 1.3, channel: 2.2 },
    dodgeIFrames: 0.45, dodgeCooldown: 1.1, blockDR: 0.6, perfectBlockWindow: 0.25, playerAttackCd: 0.55,
    consolationPerDamagePct: 0.5,
  },

  race: {
    seconds: 60, base: 2.0, comboStep: 0.05, comboMax: 20,
    expected: { en: { perChar: 0.32, overhead: 0.7 }, zh: { perChar: 0.85, overhead: 0.9 } },
    speedFactor: [0.5, 2] as [number, number],
    levelGrowth: 1.25,
  },

  ai: { profiles: { steady: 0.035, burst: 0.025, late: 0.02, cyclic: 0.03, trade: 0.032 } },
};

export type Cfg = typeof CFG;
export const stageScale = (stage: number) => Math.pow(CFG.stage.rewardGrowth, Math.max(0, stage - 1));
export const softcap = (raw: number, cap: number) => (raw <= 0 ? 0 : cap * (1 - Math.exp(-raw / cap)));
