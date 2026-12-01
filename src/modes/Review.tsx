import React from "react";
import { TopBar, useLang } from "../ui/common";
import { useProfile } from "../core/store";
import { BY_ID } from "../core/data";
import { navigate } from "../router";

export default function Review() {
  const { L, lang } = useLang();
  const p = useProfile();
  const top = (rec: Record<string, number>) => Object.entries(rec).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(id => BY_ID[id]).slice(0, 30);
  const sets: [string, string, string, string[]][] = [
    ["flag", L("旗帜复习", "Flag review"), "/flags", top(p.wrong.flag)],
    ["capital", L("首都复习", "Capital review"), "/capitals", top(p.wrong.capital)],
    ["precision", L("定位复习", "Precision review"), "/precision", top(p.wrong.precision)],
  ];
  return (
    <div className="screen"><TopBar code="RV" title={L("智能复习", "SMART REVIEW")} />
      <div className="setup">
        <p className="lead">{L("答错的题目会进入复习库；之后答对一次，错误计数减一，降到 0 即移出。", "Missed items enter the review pool; each later correct answer lowers the count, and at 0 the item leaves the pool.")}</p>
        {sets.map(([k, label, path, ids]) => (
          <div key={k} className="review-set">
            <div><b>{label}</b> <span>{ids.length} {L("项", "items")}</span></div>
            <div className="chips">{ids.slice(0, 12).map(id => <span key={id} className="chip">{lang === "zh" ? BY_ID[id].zh : BY_ID[id].en}</span>)}</div>
            <button className="btn primary" disabled={!ids.length} onClick={() => navigate(`${path}?pool=${ids.join(",")}`)}>{L("开始复习", "START REVIEW")}</button>
          </div>
        ))}
      </div>
    </div>
  );
}
