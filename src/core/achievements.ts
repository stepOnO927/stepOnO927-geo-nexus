import { getProfile, updateProfile } from "./store";

export interface Ach { id: string; rare?: boolean; zh: [string, string]; en: [string, string] }
export const ACHIEVEMENTS: Ach[] = [
  { id: "ONE_SWEEP", rare: true, zh: ["一刀切", "在全球征服中，一次提交完成整张地图"], en: ["ONE SWEEP", "Complete a whole Global Domination map in a single submission"] },
  { id: "WORLD_CONQUEROR", rare: true, zh: ["世界征服者", "在全球征服中列出全部195国"], en: ["WORLD CONQUEROR", "Name all 195 countries in Global Domination"] },
  { id: "FLAG_ARCHIVIST", zh: ["旗帜档案员", "累计正确识别200面不同旗帜"], en: ["FLAG ARCHIVIST", "Correctly identify 200 different flags in total"] },
  { id: "PERFECT_INTELLIGENCE", zh: ["完美情报", "在“这是哪个国家？”中全程无错误完成一局"], en: ["PERFECT INTELLIGENCE", "Finish an Unknown Nation run with zero wrong guesses"] },
  { id: "HUMAN_GPS", rare: true, zh: ["人形GPS", "精确定位中连续10次命中领土内部"], en: ["HUMAN GPS", "10 consecutive inside-territory hits in Precision Strike"] },
  { id: "BORDER_MASTER", zh: ["边境大师", "累计完成20条最短边境路线"], en: ["BORDER MASTER", "Complete 20 shortest-possible Border Chains routes"] },
  { id: "UNTOUCHABLE", zh: ["无懈可击", "双人竞技中零失误获胜"], en: ["UNTOUCHABLE", "Win a duel with zero mistakes"] },
  { id: "SPEED_DEMON", zh: ["速度恶魔", "在5分钟限时内完成全球征服任一洲级地图"], en: ["SPEED DEMON", "Complete any continent map within a 5-minute time limit"] },
  { id: "NO_BORDERS", rare: true, zh: ["无界", "完成无边界专家模式的任一地图"], en: ["NO BORDERS", "Complete any map in No-Borders expert mode"] },
  { id: "COMEBACK", zh: ["绝地反击", "双人竞技中落后后逆转获胜"], en: ["COMEBACK", "Win a duel after trailing"] },
];
// TIME TRAVELER (Historical Atlas) is not listed: that mode is not shipped yet,
// and an achievement that cannot be earned would be decorative only.

type Listener = (a: Ach) => void;
const listeners = new Set<Listener>();
export const onUnlock = (f: Listener) => { listeners.add(f); return () => listeners.delete(f); };

export function unlock(id: string) {
  if (getProfile().achievements[id]) return false;
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return false;
  updateProfile(p => { p.achievements[id] = Date.now(); });
  listeners.forEach(f => f(a));
  return true;
}
export function checkCounters() {
  const p = getProfile();
  if (Object.keys(p.flagsSeen).length >= 200) unlock("FLAG_ARCHIVIST");
  if ((p.counters.shortestRoutes || 0) >= 20) unlock("BORDER_MASTER");
}
