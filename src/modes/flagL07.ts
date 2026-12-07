import type { MatchRecord } from "../core/store";

export const L07_QUESTIONS = 50;
export const L07_ACCURACY = 0.75;
export const L07_REQUIRED = Math.ceil(L07_QUESTIONS * L07_ACCURACY);
export const L07_UNLOCK = "flags:l07:unlocked";

export function qualifiesForL07(bank: string, requested: number, answered: number, correct: number) {
  return bank === "6" && requested === L07_QUESTIONS && answered === L07_QUESTIONS && correct >= L07_REQUIRED;
}

export function hasQualifyingFlagHistory(history: MatchRecord[]) {
  return history.some(match => match.mode === "flags" && match.norm >= L07_ACCURACY &&
    (match.label === "国旗情报 · 不可能 · 50" || match.label === "Flag Intelligence · IMPOSSIBLE · 50"));
}

// Stable Wikimedia bank IDs. Each category is curated for L07, independent of the L06 draw.
export const L07_OBSCURE = new Set([
  // African peoples and communities
  "Q45315", "Q129962", "Q163022", "Q58843", "Q33938", "Q385799", "Q211720",
  "Q318674", "Q464237", "Q212106", "Q648255", "Q107331", "Q844538", "Q457341",
  "Q572665", "Q732317", "Q340581", "Q1124032", "Q1192069", "Q41477", "Q1478209",
  "Q1640583", "Q402515", "Q200453", "Q3049786",
  // Defunct states, sultanates, duchies and other historical polities
  "Q209857", "Q1720882", "Q538636", "Q2088141", "Q221357", "Q83444", "Q22880",
  "Q2029317", "Q564809", "Q1408641", "Q861784", "Q1493843", "Q404774", "Q272033",
  "Q2096935", "Q542165", "Q1269234", "Q373988", "Q3456410", "Q889897", "Q1557792",
  "Q338248", "Q2261321", "Q548114", "Q690821", "Q1077630", "Q1683106", "Q1071439",
  "Q6207845", "Q2670751", "Q1414395", "Q2365048", "Q14957246", "Q3177715", "Q862518",
  "Q153091", "Q3045696", "Q1131500", "Q170390", "Q1994382", "Q2029522", "Q523380",
  "Q37102", "Q1885093", "Q1117051", "Q190636", "Q2295939", "Q696241", "Q1322424",
  "Q5154037", "Q707767", "Q4148098", "Q696640", "Q1406277", "Q1343485", "Q635394",
  "Q696651", "Q1048918", "Q223793", "Q1656908", "Q836680", "Q552822", "Q693562",
  "Q6124144", "Q4224859", "Q829356", "Q1806438", "Q4118614", "Q1028095", "Q973433",
  "Q800236", "Q182279", "Q1241847", "Q671899", "Q1778994", "Q1703449", "Q637238",
  "Q2625496", "Q933592", "Q734867", "Q42199", "Q3496573", "Q729768", "Q1106424",
]);

interface FortressFlag {
  file: string; zh: string; en: string; ctx: [string, string]; lic: string; author: string;
}

export const FORTRESS_FLAGS: FortressFlag[] = [
  { file: "Flag of Prague Castle Guard (1993).svg", zh: "布拉格城堡卫队旗", en: "Prague Castle Guard standard",
    ctx: ["捷克，1993 年", "Czechia, 1993"], lic: "Public domain", author: "Theodor Pištěk (design), Bombonek (vector), TFerenczy (retouch)" },
  { file: "Fort Sumter Flag.svg", zh: "萨姆特堡旗", en: "Fort Sumter flag",
    ctx: ["美国，1861 年", "United States, 1861"], lic: "Public domain", author: "Devin Cook" },
  { file: "Moultrie Flag (no text).svg", zh: "沙利文堡莫尔特里旗", en: "Fort Sullivan Moultrie flag",
    ctx: ["美国独立战争时期", "American Revolutionary War"], lic: "Public domain", author: "K. Aainsqatsi" },
  { file: "Fort McHenry's Flag (Star Spangled Banner) (1814).png", zh: "麦克亨利堡旗", en: "Fort McHenry flag",
    ctx: ["美国，1814 年", "United States, 1814"], lic: "CC0", author: "Tablelegs6" },
  { file: "Fort-mercer-flag.svg", zh: "默瑟堡驻军旗", en: "Fort Mercer garrison flag",
    ctx: ["美国，1777 年", "United States, 1777"], lic: "CC BY-SA 4.0", author: "Shorepine" },
  { file: "First flag of Fort Johnson, South Carolina (1775).svg", zh: "约翰逊堡首面旗帜", en: "First flag of Fort Johnson",
    ctx: ["南卡罗来纳，1775 年", "South Carolina, 1775"], lic: "CC BY-SA 4.0", author: "cmglee" },
  { file: "Flag of Fort Mifflin.svg", zh: "米夫林堡旗", en: "Fort Mifflin flag",
    ctx: ["美国，1777 年", "United States, 1777"], lic: "CC BY-SA 4.0", author: "Shorepine" },
  { file: "Flag of Vardøhus Festning.png", zh: "瓦尔德胡斯要塞旗", en: "Vardøhus Fortress flag",
    ctx: ["挪威", "Norway"], lic: "CC BY-SA 4.0", author: "TheSecretPower" },
  { file: "Flag of the Solovki Fortress, 1850.svg", zh: "索洛维茨基修道院要塞旗", en: "Solovki Fortress flag",
    ctx: ["俄罗斯，1850 年", "Russia, 1850"], lic: "Public domain", author: "Dictatorialkarelian" },
  { file: "Russia, fortress flag 1913.svg", zh: "俄罗斯帝国1913年制式要塞旗", en: "Russian Empire fortress flag (1913)",
    ctx: ["俄罗斯帝国，1913 年", "Russian Empire, 1913"], lic: "Public domain", author: "Orange-kun, naval jack contributors, Seryo93" },
  { file: "Russia, fortress flag (black-yellow-white).svg", zh: "俄罗斯黑黄白要塞旗", en: "Russian black-yellow-white fortress flag",
    ctx: ["俄罗斯", "Russia"], lic: "CC BY-SA 4.0", author: "RU-SFSR" },
  { file: "Russian. Jack and fortress flag 1992.svg", zh: "俄罗斯联邦1992年制式要塞旗", en: "Russian Federation jack and fortress flag (1992)",
    ctx: ["俄罗斯，1992 年", "Russia, 1992"], lic: "Public domain", author: "Permjak" },
];

// Curated context/visual clusters, indexed by stable F IDs. Keep the existing six
// IDs unchanged; append new records only. The clusters are not answer hints.
const FORTRESS_PEERS: readonly (readonly number[])[] = [
  [7, 8, 9, 10, 11], // European standards
  [3, 4, 5, 6, 2], // American garrison / striped standards
  [5, 4, 6, 1, 3],
  [1, 4, 6, 5, 2],
  [6, 1, 3, 5, 2],
  [2, 4, 6, 1, 3],
  [4, 3, 1, 5, 2],
  [0, 8, 9, 10, 11],
  [9, 10, 11, 7, 0],
  [11, 10, 8, 7, 0],
  [9, 11, 8, 7, 0],
  [9, 10, 8, 7, 0],
];

/** Three close peers plus two randomized alternatives from the independent bank. */
export function fortressDistractors(index: number, rng: () => number): string[] {
  if (!FORTRESS_FLAGS[index]) return [];
  const peers = FORTRESS_PEERS[index] || [];
  const ranked = [...new Set(peers)].filter(i => i !== index && !!FORTRESS_FLAGS[i]);
  const draw = (items: number[], count: number) => {
    const result: number[] = [];
    const pool = [...items];
    while (pool.length && result.length < count) {
      result.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
    return result;
  };
  const close = draw(ranked.slice(0, 4), 3);
  const rest = FORTRESS_FLAGS.map((_, i) => i).filter(i => i !== index && !close.includes(i));
  return [...close, ...draw(rest, 5 - close.length)].map(i => "F" + i);
}
