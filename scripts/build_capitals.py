"""Capital coordinates for CAPITAL STRIKE.
Source: Natural Earth 10m populated places (public domain).
Matches each country's primary capital (countries.json capitals[0]) to an NE place.
Output: public/data/capitals.json  {ISO3: [lon, lat, "NE name"]}
"""
import json, os, sys, unicodedata
SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/src-data"
D = os.path.join(os.path.dirname(__file__), "..", "public", "data")
meta = json.load(open(os.path.join(D, "countries.json"), encoding="utf-8"))
places = [f["properties"] for f in json.load(open(os.path.join(SRC, "ne/geojson/ne_10m_populated_places_simple.geojson"), encoding="utf-8"))["features"]]

def n(s): return "".join(ch for ch in unicodedata.normalize("NFKD", (s or "").lower()) if ch.isalnum())
# Hand overrides where NE names differ or the capital is not an NE admin-0 capital point.
MANUAL = {
  "PSE": (35.2137, 31.7683, "Jerusalem (East)"),  # State of Palestine designates East Jerusalem
  "NRU": (166.9209, -0.5477, "Yaren"),  # de facto seat of government (no official capital)
  "GNQ": (10.8167, 1.5833, "Ciudad de la Paz"),  # NE lacks the new capital; Oyala coordinates
}
out, miss = {}, []
for c in meta["countries"]:
    cid = c["id"]
    if cid in MANUAL: lon, lat, nm = MANUAL[cid]; out[cid] = [round(lon, 4), round(lat, 4), nm]; continue
    cap = c["capitals"][0]
    names = {n(cap["en"])} | {n(a) for a in cap.get("alt", [])}
    cands = [p for p in places if n(p["name"]) in names or n(p.get("nameascii")) in names or n(p.get("namealt")) in names or n(p.get("ls_name")) in names]
    same = [p for p in cands if cid in (p.get("adm0_a3"), p.get("sov_a3")) or p.get("iso_a2") == c["iso2"]]
    pool = same or []
    if not pool:
        caps0 = [p for p in places if p.get("adm0_a3") == cid and p.get("featurecla", "").startswith("Admin-0 capital") and p.get("featurecla") != "Admin-0 capital alt"]
        if len(caps0) == 1: pool = caps0
    if not pool: miss.append((cid, cap["en"])); continue
    pool.sort(key=lambda p: (-(p.get("adm0cap") or 0), -(p.get("pop_max") or 0)))
    p = pool[0]
    out[cid] = [round(p["longitude"], 4), round(p["latitude"], 4), p["name"]]
json.dump(out, open(os.path.join(D, "capitals.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "capitals;", "missing:", miss)
