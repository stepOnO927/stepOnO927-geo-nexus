import React, { useEffect, useState } from "react";
import { asset, BY_ID } from "../../core/data";
import { CountryChar } from "../../gdp/ui/Char";
import { bodyOf } from "../../gdp/ui/War";
import * as E from "../../gdp/engine";
import { SPECIALS } from "../../gdp/content7";
import { HIDDEN } from "../../gdp/metadata";
import type { Pose } from "../../gdp/ui/Char";

let W: Promise<{ world: E.WorldData; civs: any }> | null = null;
const loadW = () => (W ||= Promise.all([fetch(asset("data/gdp/world.json")).then(r => r.json()), fetch(asset("data/gdp/civs.json")).then(r => r.json())]).then(([world, civs]) => ({ world, civs: civs.civs })));

/** A GDP WARS character drawn outside the GDP app (rank ceremonies, classic bosses). */
export function Portrait({ id, size = 120, pose = "idle" }: { id: string; size?: number; pose?: Pose }) {
  const [d, setD] = useState<{ world: E.WorldData; civs: any } | null>(null);
  useEffect(() => { loadW().then(setD); }, []);
  if (!d) return <div style={{ width: size, height: size }} />;
  const civ = E.CIV[id];
  if (civ) { const c = d.civs[id]; return c?.body ? <CountryChar id={id} body={c.body} face={c.face} pose={pose} size={size} anim="stomp" emblem={{ color: civ.color, glyph: civ.emblem }} /> : <div className="portrait-emoji" style={{ fontSize: size / 2 }}>{civ.emblem}</div>; }
  const sp = SPECIALS.find(x => x.id === id) || HIDDEN.find(x => x.id === id);
  let bf: { body: string; face: [number, number, number] } | null = null;
  try { bf = bodyOf(d.world, id); } catch { bf = null; }
  if (!bf?.body) return <div className="portrait-emoji" style={{ fontSize: size / 2 }}>{(sp as any)?.glyph || "🌐"}</div>;
  const city = E.CITY[id];
  return <CountryChar id={id} body={bf.body} face={bf.face} pose={pose} size={size} anim={E.HERO[id]?.anim || "sway"}
    emblem={sp ? { color: (sp as any).color, glyph: (sp as any).glyph } : city && city.emblem === "original" ? { color: city.color, glyph: city.glyph } : undefined}
    flag={city?.emblem === "flag" ? city.flag : BY_ID[id]?.flag} />;
}
