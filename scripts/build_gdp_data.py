#!/usr/bin/env python3
"""GDP WARS data pipeline (stdlib only).

Outputs public/data/gdp/world.json:
  countries: {id: {gdp, gdpYear, cities:[{en, zh, pop, ll, kind}]}}
  bodies:    {id: "M..Z"}   simplified real outline, normalised to a 100x100 box (character bodies)
  bosses:    {key: "M..Z"}  admin-1 / admin-0 outlines for province & city bosses
Sources: Natural Earth 10m admin-0 (via public/data/geo), admin-1, populated places; GDP_MD from NE admin-0.
"""
import json, math, os, sys

SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/src-data"
ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "public", "data", "gdp")
os.makedirs(OUT, exist_ok=True)
load = lambda p: json.load(open(p, encoding="utf-8"))

meta = load(os.path.join(ROOT, "public/data/countries.json"))
ids = [c["id"] for c in meta["countries"]]
NE_CODE = {"PSE": "PSX", "SSD": "SDS"}
ne0 = {f["properties"]["ADM0_A3"]: f["properties"] for f in load(f"{SRC}/ne/geojson/ne_50m_admin_0_countries.geojson")["features"]}
adm1 = load(f"{SRC}/ne/geojson/ne_10m_admin_1_states_provinces.geojson")["features"]
places = load(f"{SRC}/ne/geojson/ne_10m_populated_places.geojson")["features"]

# ---------- projection + simplification ----------
R = math.pi / 180
def laea(lon, lat, lon0, lat0):
    l, p, l0, p0 = lon * R, lat * R, lon0 * R, lat0 * R
    dl = (l - l0 + math.pi) % (2 * math.pi) - math.pi
    k = math.sqrt(2 / max(1e-12, 1 + math.sin(p0) * math.sin(p) + math.cos(p0) * math.cos(p) * math.cos(dl)))
    return k * math.cos(p) * math.sin(dl), -(k * (math.cos(p0) * math.sin(p) - math.sin(p0) * math.cos(p) * math.cos(dl)))

def dp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy) or 1e-12
    best, idx = -1, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / n
        if d > best: best, idx = d, i
    if best <= eps: return [a, b]
    return dp(pts[:idx + 1], eps)[:-1] + dp(pts[idx:], eps)

def ring_area(r):
    return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2

def outline(polys, keep_km=1500, min_frac=0.004, holes=False, eps=0.55):
    """polys: MultiPolygon coords (lon/lat). Returns an SVG path in a 100x100 box."""
    parts = []
    for poly in polys:
        ring = poly[0]
        lon = sum(p[0] for p in ring) / len(ring); lat = sum(p[1] for p in ring) / len(ring)
        parts.append((poly, lon, lat))
    # main part by planar area in degrees (good enough for selection)
    main = max(parts, key=lambda t: ring_area(t[0][0]) * math.cos(t[2] * R))
    lon0, lat0 = main[1], main[2]
    main_area = ring_area(main[0][0]) * math.cos(lat0 * R)
    kept = []
    for poly, lon, lat in parts:
        d = 6371 * math.acos(max(-1, min(1, math.sin(lat * R) * math.sin(lat0 * R) + math.cos(lat * R) * math.cos(lat0 * R) * math.cos((lon - lon0) * R))))
        a = ring_area(poly[0]) * math.cos(lat * R)
        if d <= keep_km and (a >= main_area * min_frac or len(parts) <= 12):
            kept.append(poly if holes else [poly[0]])
    proj = [[[laea(x, y, lon0, lat0) for x, y in ring] for ring in poly] for poly in kept]
    xs = [p[0] for poly in proj for ring in poly for p in ring]; ys = [p[1] for poly in proj for ring in poly for p in ring]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    s = 100 / max(x1 - x0, y1 - y0, 1e-9)
    ox, oy = (100 - (x1 - x0) * s) / 2, (100 - (y1 - y0) * s) / 2
    out = []
    for poly in proj:
        for ring in poly:
            pts = [((x - x0) * s + ox, (y - y0) * s + oy) for x, y in ring]
            h = len(pts) // 2  # closed ring: simplify two open halves
            pts = dp(pts[:h + 1], eps)[:-1] + dp(pts[h:], eps)
            if len(pts) < 3:
                continue
            out.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z")
    return "".join(out)

def geo_of(id_):
    return load(os.path.join(ROOT, f"public/data/geo/{id_}.json"))["g"]["coordinates"]

def a1(pred):
    polys = []
    for f in adm1:
        if pred(f["properties"]):
            g = f["geometry"]
            polys += g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    assert polys
    return polys

# ---------- countries: GDP + cities ----------
countries = {}
by_country = {}
for f in places:
    p = f["properties"]
    by_country.setdefault(p["ADM0_A3"], []).append(p)
for cid in ids:
    ne = ne0[NE_CODE.get(cid, cid)]
    a3 = NE_CODE.get(cid, cid)
    pl = sorted(by_country.get(a3, []) + (by_country.get("TWN", []) if cid == "CHN" else []), key=lambda p: -p["POP_MAX"])
    cities, seen = [], set()
    for p in pl:
        if p["NAME"] in seen: continue
        seen.add(p["NAME"])
        cities.append({"en": p["NAME"], "zh": p.get("NAME_ZH") or p["NAME"], "pop": int(p["POP_MAX"]), "ll": [round(p["LONGITUDE"], 3), round(p["LATITUDE"], 3)], "kind": "city"})
        if len(cities) >= 6: break
    if len(cities) < 3:  # microstates: real municipalities / districts / islands
        for f in sorted((f for f in adm1 if f["properties"]["adm0_a3"] == a3), key=lambda f: f["properties"]["name"] or ""):
            q = f["properties"]
            if q["name"] in seen or not q["name"]: continue
            seen.add(q["name"])
            cities.append({"en": q["name"], "zh": q.get("name_zh") or q["name"], "pop": 0, "ll": [round(q["longitude"], 3), round(q["latitude"], 3)], "kind": "district"})
            if len(cities) >= 4: break
    countries[cid] = {"gdp": int(ne["GDP_MD"]), "gdpYear": int(ne["GDP_YEAR"]), "cities": cities}

def hull(points):
    pts = sorted(set(points))
    if len(pts) < 3: return pts
    def cross(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]

def atoll(polys, km):
    """Atoll nations: the main atoll's islets enclose a lagoon; use the envelope
    of the islets within `km` of the largest islet as the body outline."""
    big = max(polys, key=lambda p: ring_area(p[0]))
    lon0 = sum(p[0] for p in big[0]) / len(big[0]); lat0 = sum(p[1] for p in big[0]) / len(big[0])
    pts = [tuple(pt) for poly in polys for pt in poly[0] if 6371 * math.hypot((pt[0] - lon0) * R * math.cos(lat0 * R), (pt[1] - lat0) * R) <= km]
    h = hull(pts); h.append(h[0])
    return [[h]]

# ---------- character bodies ----------
CHARS = ["NRU", "TUV", "DMA", "KIR", "MDV", "NOR", "MNG", "CHL", "NLD", "CAN", "ITA", "CHE", "ISL", "BRA",
         "JPN", "USA", "CHN", "LUX", "VAT", "SGP", "LIE"]
bodies = {}
ATOLLS = {"TUV": 15, "KIR": 30, "MDV": 30}  # Funafuti, Tarawa, North Malé atolls
for cid in CHARS:
    if cid in ATOLLS:
        bodies[cid] = outline(atoll(geo_of(cid), ATOLLS[cid]), keep_km=100)
    else:
        bodies[cid] = outline(geo_of(cid), keep_km=1500, min_frac=0 if cid == "NRU" else 0.01)

# ---------- boss outlines ----------
_hk = next(f for f in load(f"{SRC}/ne/geojson/ne_10m_admin_0_countries.geojson")["features"] if f["properties"]["ADM0_A3"] == "HKG")["geometry"]
HK = _hk["coordinates"] if _hk["type"] == "MultiPolygon" else [_hk["coordinates"]]
bosses = {
    "shanghai": outline(a1(lambda q: q["iso_3166_2"] == "CN-SH")),
    "tokyo": outline(a1(lambda q: q["iso_3166_2"] == "JP-13"), keep_km=120),
    "hongkong": outline(HK, keep_km=100),
    "siberia": outline(a1(lambda q: q["adm0_a3"] == "RUS" and q.get("region") == "Siberian"), keep_km=4000, eps=0.8),
    "texas": outline(a1(lambda q: q["iso_3166_2"] == "US-TX")),
    "hainan": outline(a1(lambda q: q["iso_3166_2"] == "CN-HI"), keep_km=200),
    "maryland": outline(a1(lambda q: q["iso_3166_2"] == "US-MD")),
    "bavaria": outline(a1(lambda q: q["iso_3166_2"] == "DE-BY")),
    "dubai": outline(a1(lambda q: q["adm0_a3"] == "ARE" and q["name"] == "Dubay"), keep_km=100),
}
import re
def rings_of(path):
    return [[tuple(map(float, xy.split(","))) for xy in seg.split("L")] for seg in re.findall(r"M([^Z]*)Z", path)]
def inside(pt, rings):
    x, y = pt; c = False
    for r in rings:
        for i in range(len(r)):
            (x1, y1), (x2, y2) = r[i], r[(i + 1) % len(r)]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def edge_dist(pt, rings):
    best = 1e9
    for r in rings:
        for i in range(len(r)):
            (x1, y1), (x2, y2) = r[i], r[(i + 1) % len(r)]
            dx, dy = x2 - x1, y2 - y1; L = dx * dx + dy * dy or 1e-9
            t = max(0, min(1, ((pt[0] - x1) * dx + (pt[1] - y1) * dy) / L))
            best = min(best, math.hypot(pt[0] - x1 - t * dx, pt[1] - y1 - t * dy))
    return best
def face(path):
    """Pole of inaccessibility on a 1-unit grid, biased slightly upward (faces sit high)."""
    rings = rings_of(path); best = (50, 50, 0)
    for gx in range(2, 99, 2):
        for gy in range(2, 99, 2):
            if inside((gx, gy), rings):
                d = edge_dist((gx, gy), rings) - gy * 0.03
                if d > best[2]: best = (gx, gy, d)
    gx, gy = best[0], best[1]
    return [gx, gy, round(edge_dist((gx, gy), rings), 1)]
faces = {k: face(v) for k, v in {**bodies, **bosses}.items()}
json.dump({"source": "Natural Earth 10m admin-0/admin-1/populated places; GDP_MD (NE)", "countries": countries, "bodies": bodies, "bosses": bosses, "faces": faces},
          open(os.path.join(OUT, "world.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print("gdp world.json", round(os.path.getsize(os.path.join(OUT, "world.json")) / 1e3), "KB")
print({k: len(v) for k, v in bodies.items()})
print("no-gdp:", [c for c, v in countries.items() if v["gdp"] <= 0], "few cities:", {c: len(v["cities"]) for c, v in countries.items() if len(v["cities"]) < 3})
