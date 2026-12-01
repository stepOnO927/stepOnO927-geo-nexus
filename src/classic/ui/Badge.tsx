import React from "react";
import { MAJORS, majorOf, subOf } from "../rank";

/** Rank badge: the silhouette changes with the tier group (medal → shield → laurel hexagon → crowned
 *  laurel → star → galaxy), pips show the division, and the top tiers animate. */
export function Badge({ div, size = 96, major }: { div: number; size?: number; major?: number }) {
  const mi = major ?? Math.floor(div / 5); const m = MAJORS[mi]; const sub = major !== undefined ? 4 : div % 5;
  const grp = mi <= 2 ? 0 : mi <= 6 ? 1 : mi <= 10 ? 2 : mi <= 14 ? 3 : mi <= 16 ? 4 : 5;
  const id = `bg${mi}-${sub}`;
  const shape = [
    <circle key="s" cx="50" cy="52" r="34" />,
    <path key="s" d="M50 14l32 10v26c0 20-14 34-32 40c-18-6-32-20-32-40V24z" />,
    <path key="s" d="M50 14l32 18v36L50 86L18 68V32z" />,
    <path key="s" d="M50 18l30 14v30c0 16-12 26-30 32c-18-6-30-16-30-32V32z" />,
    <path key="s" d="M50 10l10 26l28 2l-22 18l8 28l-24-16l-24 16l8-28l-22-18l28-2z" />,
    <circle key="s" cx="50" cy="52" r="36" />,
  ][grp];
  return (
    <svg className={`badge g${grp} m-${m.id}`} viewBox="0 0 100 110" width={size} height={size * 1.1} aria-label={`${m.name[0]} ${subOf(div)}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={m.color2} /><stop offset="1" stopColor={m.color} /></linearGradient>
        {grp >= 4 && <radialGradient id={id + "g"}><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset="1" stopColor={m.color} stopOpacity="0" /></radialGradient>}
      </defs>
      {grp >= 4 && <circle cx="50" cy="52" r="48" fill={`url(#${id}g)`} className="badge-glow" />}
      {grp === 5 && <g className="badge-orbit"><ellipse cx="50" cy="52" rx="46" ry="14" fill="none" stroke="#b48cff" strokeWidth="2" /><circle cx="96" cy="52" r="3" fill="#fff" /></g>}
      {grp >= 2 && <g className="laurel" fill="none" stroke="#d4a017" strokeWidth="3">{[0, 1, 2, 3, 4].map(k => <g key={k}><path d={`M${22 - k} ${80 - k * 11}q-8 -4 -6 -12`} /><path d={`M${78 + k} ${80 - k * 11}q8 -4 6 -12`} /></g>)}</g>}
      <g fill={`url(#${id})`} stroke="#1b1b2f" strokeWidth="3.5">{shape}</g>
      {grp === 3 && <path d="M32 18l6-10l6 8l6-10l6 10l6-8l6 10z" fill="#ffd23f" stroke="#1b1b2f" strokeWidth="2.5" />}
      <text x="50" y="62" textAnchor="middle" fontSize={m.motif.length > 1 ? 26 : 30} className="badge-motif">{m.motif}</text>
      <g>{Array.from({ length: 5 }, (_, k) => <circle key={k} cx={30 + k * 10} cy="100" r="3.6" fill={k <= sub ? m.color : "#ddd"} stroke="#1b1b2f" strokeWidth="1.5" />)}</g>
    </svg>
  );
}
export const majorIndex = (div: number) => Math.floor(div / 5);
void majorOf;
