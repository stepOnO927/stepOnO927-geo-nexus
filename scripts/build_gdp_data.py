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
         "JPN", "USA", "CHN", "LUX", "VAT", "SGP", "LIE",
         # WORLD STAGES content expansion (40 countries)
         "IND", "AUS", "SMR", "PLW", "MHL", "STP", "RUS", "GBR", "FRA", "DEU", "KOR", "EGY", "MEX", "NGA", "TUR", "IDN", "ESP", "ARG", "ZAF",
         # roster expansion (63 countries)
         "FJI", "JAM", "CUB", "KEN", "ETH", "IRL", "FIN", "GRC", "PRT", "PER", "COL", "MAR", "PHL", "PAK", "NZL",
         "SWE", "POL", "VNM", "THA", "MYS", "QAT", "SAU", "ARE",
         # roster expansion II (83 countries)
         "BTN", "URY", "TUN", "GHA", "BOL", "ECU", "KHM", "NPL", "BGD", "OMN", "LKA", "UZB", "TZA", "HUN", "CZE", "DNK", "BEL", "KAZ", "MDG", "AUT",
         # CLASSIC II rank rewards
         "MLT", "ALB"]
bodies = {}
ATOLLS = {"TUV": 15, "KIR": 30, "MDV": 30, "MHL": 30}  # Funafuti, Tarawa, North Malé, Majuro atolls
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
    # WORLD STAGES: 10 more bosses (20 total)
    "beijing": outline(a1(lambda q: q["iso_3166_2"] == "CN-BJ")),
    "chongqing": outline(a1(lambda q: q["iso_3166_2"] == "CN-CQ")),
    "guangdong": outline(a1(lambda q: q["iso_3166_2"] == "CN-GD"), keep_km=300),
    "paris": outline(a1(lambda q: q["iso_3166_2"] == "FR-75"), keep_km=50),
    "london": outline(a1(lambda q: q["adm0_a3"] == "GBR" and q.get("region") == "Greater London"), keep_km=80),
    "cairo": outline(a1(lambda q: q["iso_3166_2"] == "EG-C"), keep_km=200),
    "istanbul": outline(a1(lambda q: q["adm0_a3"] == "TUR" and q["name"] == "Istanbul"), keep_km=120),
    "california": outline(a1(lambda q: q["iso_3166_2"] == "US-CA"), keep_km=400),
    "hokkaido": outline(a1(lambda q: q["iso_3166_2"] == "JP-01"), keep_km=300),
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

# =====================================================================
# UPDATE II data: population / GDP-per-capita (World Bank, uniform year),
# special city characters, ancient-civilisation outlines (single year each).
# =====================================================================
import csv
YEAR = 2023
wb_gdp, wb_pop = {}, {}
for r in csv.DictReader(open(f"{SRC}/gdp/data/gdp.csv", encoding="utf-8")): wb_gdp[(r["Country Code"], int(r["Year"]))] = float(r["Value"])
for r in csv.DictReader(open(f"{SRC}/population/data/population.csv", encoding="utf-8")): wb_pop[(r["Country Code"], int(float(r["Year"])))] = float(r["Value"])
stats = {}
for cid in ids:
    if (cid, YEAR) in wb_gdp and (cid, YEAR) in wb_pop:
        y = YEAR
    else:  # same source, latest year where both exist
        ys = [y for y in range(YEAR, 1990, -1) if (cid, y) in wb_gdp and (cid, y) in wb_pop]
        y = ys[0] if ys else None
    if y:
        p, g = wb_pop[(cid, y)], wb_gdp[(cid, y)]
        stats[cid] = {"pop": int(p), "gdppc": round(g / p, 1), "year": y, "src": "World Bank SP.POP.TOTL & NY.GDP.MKTP.CD (current US$)", "uniform": y == YEAR}
    else:
        ne = ne0[NE_CODE.get(cid, cid)]
        p = max(1, int(ne["POP_EST"])); g = ne["GDP_MD"] * 1e6
        stats[cid] = {"pop": p, "gdppc": round(g / p, 1) if g > 0 else None, "year": int(ne["GDP_YEAR"]), "src": "Natural Earth POP_EST & GDP_MD (no World Bank series)", "uniform": False}

ne0_10 = {f["properties"]["ADM0_A3"]: f for f in load(f"{SRC}/ne/geojson/ne_10m_admin_0_countries.geojson")["features"]}
def a0(code):
    g = ne0_10[code]["geometry"]; return g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
def place(name, a3):
    c = [f["properties"] for f in places if f["properties"]["NAME"] == name and f["properties"]["ADM0_A3"] == a3]
    return max(c, key=lambda p: p["POP_MAX"])
CITIES = {
    # id: (place name, country, outline source label, polys or None for landmark model)
    "C_SHA": ("Shanghai", "CHN", "admin-1 CN-SH", a1(lambda q: q["iso_3166_2"] == "CN-SH")),
    "C_TYO": ("Tokyo", "JPN", "admin-1 JP-13 (main area)", a1(lambda q: q["iso_3166_2"] == "JP-13")),
    "C_NYC": ("New York", "USA", "landmark model (skyline)", None),
    "C_HKG": ("Hong Kong", "HKG", "admin-0 HKG", a0("HKG")),
    "C_DXB": ("Dubai", "ARE", "admin-1 Dubai emirate", a1(lambda q: q["adm0_a3"] == "ARE" and q["name"] == "Dubay")),
    "C_LAS": ("Las Vegas", "USA", "landmark model (neon sign)", None),
    "C_VCE": ("Venice", "ITA", "admin-1 Venezia (metropolitan city)", a1(lambda q: q["adm0_a3"] == "ITA" and q["name"] == "Venezia")),
    "C_VAT": ("Vatican City", "VAT", "admin-0 VAT", a0("VAT")),
    "C_MFM": ("Macau", "MAC", "admin-0 MAC", a0("MAC")),
    "C_REK": ("Reykjavík", "ISL", "admin-1 Reykjavík", a1(lambda q: q["adm0_a3"] == "ISL" and q["name"] == "Reykjavík")),
    "C_MCO": ("Monaco", "MCO", "admin-0 MCO", a0("MCO")),
    "C_IST": ("Istanbul", "TUR", "admin-1 Istanbul (metropolitan municipality)", a1(lambda q: q["adm0_a3"] == "TUR" and q["name"] == "Istanbul")),
    # WORLD STAGES: 13 more special cities (25 total)
    "C_BJS": ("Beijing", "CHN", "admin-1 CN-BJ", a1(lambda q: q["iso_3166_2"] == "CN-BJ")),
    "C_SZX": ("Shenzhen", "CHN", "landmark model (tech tower)", None),
    "C_CKG": ("Chongqing", "CHN", "admin-1 CN-CQ", a1(lambda q: q["iso_3166_2"] == "CN-CQ")),
    "C_DTW": ("Detroit", "USA", "landmark model (car factory)", None),
    "C_BOM": ("Mumbai", "IND", "landmark model (gateway arch)", None),
    "C_RTM": ("Rotterdam", "NLD", "landmark model (port crane)", None),
    "C_ATH": ("Athens", "GRC", "landmark model (temple)", None),
    "C_ROM": ("Rome", "ITA", "landmark model (amphitheatre)", None),
    "C_BAL": ("Baltimore", "USA", "landmark model (harbour)", None),
    "C_SAO": ("São Paulo", "BRA", "landmark model (skyline)", None),
    "C_PAR": ("Paris", "FRA", "admin-1 FR-75 (Paris)", a1(lambda q: q["iso_3166_2"] == "FR-75")),
    "C_CAI": ("Cairo", "EGY", "admin-1 EG-C (Cairo governorate)", a1(lambda q: q["iso_3166_2"] == "EG-C")),
    "C_SEL": ("Seoul", "KOR", "admin-1 KR-11", a1(lambda q: q["iso_3166_2"] == "KR-11")),
    # CAPITALS update: 18 capitals (outline = admin-1 where the capital is its own unit; Amsterdam,
    # Madrid and London are dissolved from sub-units by scripts/build_city_borders.py)
    "C_WAS": ("Washington,  D.C.", "USA", "admin-1 US-DC", a1(lambda q: q["iso_3166_2"] == "US-DC")),
    "C_MOW": ("Moscow", "RUS", "admin-1 Moskva (federal city)", a1(lambda q: q["adm0_a3"] == "RUS" and q["name"] == "Moskva")),
    "C_AMS": ("Amsterdam", "NLD", "CBS neighbourhoods (dissolved, build_city_borders.py)", None),
    "C_BER": ("Berlin", "DEU", "admin-1 DE-BE", a1(lambda q: q["iso_3166_2"] == "DE-BE")),
    "C_VIE": ("Vienna", "AUT", "admin-1 AT-9 (Wien)", a1(lambda q: q["iso_3166_2"] == "AT-9")),
    "C_BRU": ("Brussels", "BEL", "admin-1 BE-BRU", a1(lambda q: q["iso_3166_2"] == "BE-BRU")),
    "C_PRG": ("Prague", "CZE", "admin-1 Prague", a1(lambda q: q["adm0_a3"] == "CZE" and q["name"] == "Prague")),
    "C_BUE": ("Buenos Aires", "ARG", "admin-1 AR-C (Ciudad Autónoma)", a1(lambda q: q["iso_3166_2"] == "AR-C")),
    "C_MEX": ("Mexico City", "MEX", "admin-1 Distrito Federal (CDMX)", a1(lambda q: q["iso_3166_2"] == "MX-DIF")),
    "C_CBR": ("Canberra", "AUS", "admin-1 AU-ACT (Australian Capital Territory)", a1(lambda q: q["iso_3166_2"] == "AU-ACT")),
    "C_BOG": ("Bogota", "COL", "admin-1 Bogotá D.C.", a1(lambda q: q["adm0_a3"] == "COL" and q["name"] == "Bogota")),
    "C_DEL": ("Delhi", "IND", "admin-1 IN-DL (NCT of Delhi)", a1(lambda q: q["iso_3166_2"] == "IN-DL")),
    "C_BKK": ("Bangkok", "THA", "admin-1 TH-10 (Bangkok Metropolis)", a1(lambda q: q["iso_3166_2"] == "TH-10")),
    "C_MAD": ("Madrid", "ESP", "Ayuntamiento de Madrid barrios (dissolved, build_city_borders.py)", None),
    "C_LON": ("London", "GBR", "admin-1 Greater London boroughs (dissolved, build_city_borders.py)", None),
    "C_BUD": ("Budapest", "HUN", "admin-1 HU-BU", a1(lambda q: q["iso_3166_2"] == "HU-BU")),
    "C_JKT": ("Jakarta", "IDN", "admin-1 ID-JK (Jakarta Raya)", a1(lambda q: q["iso_3166_2"] == "ID-JK")),
    "C_OSL": ("Oslo", "NOR", "admin-1 NO-03", a1(lambda q: q["iso_3166_2"] == "NO-03")),
}
NATIONAL = {"HKG": "CHN", "MAC": "CHN"}  # GDP per capita proxy for SARs uses their own WB series below
city_out = {}
for cid, (nm, a3, label, polys) in CITIES.items():
    p = place(nm, a3)
    natl = a3
    gpc = None; gy = None
    for y in range(YEAR, 2000, -1):
        if (natl, y) in wb_gdp and (natl, y) in wb_pop: gpc = wb_gdp[(natl, y)] / wb_pop[(natl, y)]; gy = y; break
    if gpc is None: gpc = stats.get(a3, {}).get("gdppc"); gy = stats.get(a3, {}).get("year")
    body = outline(polys, keep_km=80, min_frac=0.02) if polys else ""
    city_out[cid] = {"en": nm, "zh": p.get("NAME_ZH") or nm, "country": a3, "pop": int(p["POP_MAX"]), "popSrc": "Natural Earth populated places POP_MAX (urban agglomeration)",
                     "gdppc": round(gpc, 1) if gpc else None, "gdppcYear": gy, "gdppcSrc": f"World Bank, {a3} national/territory GDP per capita (city GDP not used)", "outline": label, "body": body,
                     "face": face(body) if body else [50, 62, 15]}

# ---- ancient civilisations: one year per civilisation (historical-basemaps, GPL-3.0) ----
HB = f"{SRC}/historical-basemaps/geojson"
CIVS = {
    "ROM": ("world_100", "Roman Empire", 100), "CAR": ("world_bc300", "Carthaginian Empire", -300), "KHW": ("world_1200", "Khwarazmian dynasty", 1200),
    "HAN": ("world_bc1", "Han", -1), "TANG": ("world_800", "Tang Empire", 800), "BYZ": ("world_1000", "Byzantine Empire", 1000),
    "MAC": ("world_bc323", "Empire of Alexander", -323), "SAS": ("world_600", "Sasanian Empire", 600), "EGY": ("world_bc1500", "Egypt", -1500),
    "MON": ("world_1279", "Mongol Empire", 1279), "MING": ("world_1500", "Ming Chinese Empire", 1500), "INC": ("world_1500", "Inca Empire", 1500),
    "AZT": ("world_1500", "Aztec Empire", 1500), "XIA": ("world_1100", "Xixia", 1100), "ABB": ("world_800", "Abbasid Caliphate", 800),
    "DAL": (None, "Dali Kingdom", None),
}
civ_out = {}
for cid, (fn, nm, year) in CIVS.items():
    if not fn:
        civ_out[cid] = {"name": nm, "year": None, "body": "", "face": [50, 55, 18], "precision": None, "source": "not in historical-basemaps — no outline shown"}
        continue
    g = load(f"{HB}/{fn}.geojson")["features"]
    polys, prec = [], set()
    for f in g:
        pr = f["properties"]
        if pr.get("NAME") == nm or pr.get("SUBJECTO") == nm:
            gg = f["geometry"]; polys += gg["coordinates"] if gg["type"] == "MultiPolygon" else [gg["coordinates"]]
            prec.add(pr.get("BORDERPRECISION"))
    assert polys, cid
    body = outline(polys, keep_km=6000, min_frac=0.01, eps=0.7)
    civ_out[cid] = {"name": nm, "year": year, "body": body, "face": face(body), "precision": sorted(p for p in prec if p is not None),
                    "source": f"aourednik/historical-basemaps {fn}.geojson (GPL-3.0); features with NAME or SUBJECTO = '{nm}'"}

w = load(os.path.join(OUT, "world.json"))
w["stats"] = stats; w["statsYear"] = YEAR; w["cityChars"] = city_out
# 绝版 character: the Soviet Union as drawn in historical-basemaps world_1960 (GPL-3.0)
_ussr = []
for f in load(f"{HB}/world_1960.geojson")["features"]:
    if f["properties"].get("NAME") == "USSR":
        gg = f["geometry"]; _ussr += gg["coordinates"] if gg["type"] == "MultiPolygon" else [gg["coordinates"]]
w["bodies"]["X_USSR"] = outline(_ussr, keep_km=9000, min_frac=0.01, eps=0.6); w["faces"]["X_USSR"] = face(w["bodies"]["X_USSR"])
# CLASSIC II historical rank characters (historical-basemaps, GPL-3.0)
for _id, _fn, _nm, _km in [("X_YUGO", "world_1960", "Yugoslavia", 1500), ("X_GEREMP", "world_1914", "German Empire", 1500), ("X_BRIT", "world_1914", "United Kingdom of Great Britain and Ireland", 1200)]:
    _p = []
    for f in load(f"{HB}/{_fn}.geojson")["features"]:
        if f["properties"].get("NAME") == _nm:
            gg = f["geometry"]; _p += gg["coordinates"] if gg["type"] == "MultiPolygon" else [gg["coordinates"]]
    assert _p, _id
    w["bodies"][_id] = outline(_p, keep_km=_km, min_frac=0.01, eps=0.6); w["faces"][_id] = face(w["bodies"][_id])
json.dump(w, open(os.path.join(OUT, "world.json"), "w"), ensure_ascii=False, separators=(",", ":"))
json.dump({"license": "GPL-3.0 (derived from aourednik/historical-basemaps)", "civs": civ_out}, open(os.path.join(OUT, "civs.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print("stats", len(stats), "non-uniform:", {k: (v["year"], v["src"][:12]) for k, v in stats.items() if not v["uniform"]})
print("cities", {k: (v["pop"], round(v["gdppc"] or 0), len(v["body"])) for k, v in city_out.items()})
print("civs", {k: (v["year"], len(v["body"])) for k, v in civ_out.items()})
