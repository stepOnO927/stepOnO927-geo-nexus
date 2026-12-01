#!/usr/bin/env python3
"""GEO//NEXUS data pipeline.

Inputs (cloned from GitHub into SRC, see DATA_SOURCES.md):
  ne/geojson/ne_50m_admin_0_countries.geojson   Natural Earth 5.x (public domain)
  ne/geojson/ne_10m_admin_0_countries.geojson
  ne/geojson/ne_50m_land.geojson
  countries/countries.json                      mledoze/countries (ODbL)
  country-flags/svg/*.svg                       hampusborgos/country-flags (public domain)
  population/data/population.csv                datasets/population (World Bank, PDDL)
Outputs into public/data and public/flags. Pure stdlib, deterministic.
"""
import csv, json, os, shutil, sys, math
sys.path.insert(0, os.path.dirname(__file__))
from curated import *

SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/src-data"
OUT = os.path.join(os.path.dirname(__file__), "..", "public")
D = os.path.join(OUT, "data")
os.makedirs(os.path.join(D, "geo"), exist_ok=True)
os.makedirs(os.path.join(OUT, "flags"), exist_ok=True)

def load(p): return json.load(open(os.path.join(SRC, p), encoding="utf-8"))

mled = load("countries/countries.json")
ne50 = load("ne/geojson/ne_50m_admin_0_countries.geojson")["features"]
ne10 = load("ne/geojson/ne_10m_admin_0_countries.geojson")["features"]
land = load("ne/geojson/ne_50m_land.geojson")["features"]

# ---- the 195: 193 UN members + 2 observer states (Holy See, Palestine) ----
# mledoze wrongly flags VAT as unMember, so build the set explicitly.
UN = {k["cca3"] for k in mled if k.get("unMember")} - {"VAT"}
assert len(UN) == 193, len(UN)
OBSERVERS = {"VAT", "PSE"}
TARGETS = UN | OBSERVERS
NE_CODE = {"PSE": "PSX", "SSD": "SDS"}             # mledoze cca3 -> NE ADM0_A3
MERGE_10M = {"KAZ": ["KAB"], "CUB": ["USG"], "CHN": ["TWN"]}  # leased areas -> sovereign; Taiwan -> China (game rule)
MERGE_50M = {"TWN": "CHN"}                         # display features re-labelled to their target
# Neutral (scores for no target): disputed or limited-recognition areas.
# Upstream mledoze lists a Sri Lanka–India land border; there is none (Palk Strait).
BORDER_REMOVE = {("LKA", "IND")}
DISPUTED = {"KOS", "SAH", "SOL", "CYN", "CNM", "KAS", "SPI", "BRT", "BRI", "PGA", "SCR", "BJN", "SER"}

# ---- population: World Bank SP.POP.TOTL, latest year per ISO3 ----
pop = {}
with open(os.path.join(SRC, "population/data/population.csv"), encoding="utf-8") as f:
    for r in csv.DictReader(f):
        y = int(r["Year"]); c = r["Country Code"]
        if c not in pop or y > pop[c][1]:
            pop[c] = (int(float(r["Value"])), y)

# ---- geometry helpers ----
def ring_area(r):
    a = 0.0
    for i in range(len(r) - 1):
        a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
    return a / 2

def rnd(r, nd):
    out = []
    for x, y in r:
        p = [round(x, nd), round(y, nd)]
        if not out or out[-1] != p:
            out.append(p)
    if out[0] != out[-1]:
        out.append(out[0])
    return out

def d3_polys(geom, nd):
    """Return MultiPolygon coordinates wound for d3-geo (exterior clockwise)."""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    out = []
    for poly in polys:
        rings = []
        for i, r in enumerate(poly):
            r = rnd(r, nd)
            if len(r) < 4:
                continue
            a = ring_area(r)
            if (i == 0 and a > 0) or (i > 0 and a < 0):
                r = r[::-1]
            rings.append(r)
        if rings:
            out.append(rings)
    return out

def mp(polys):
    return {"type": "MultiPolygon", "coordinates": polys}

by50 = {f["properties"]["ADM0_A3"]: f for f in ne50}
by10 = {f["properties"]["ADM0_A3"]: f for f in ne10}

# ---- countries ----
CONT = {"Asia": "AS", "Europe": "EU", "Africa": "AF", "Oceania": "OC"}
def continent(k):
    if k["region"] == "Americas":
        return "SA" if k["subregion"] == "South America" else "NA"
    return CONT[k["region"]]

iso3_to_name = {k["cca3"]: k for k in mled}
countries = []
for k in sorted(mled, key=lambda k: k["cca3"]):
    c3 = k["cca3"]
    if c3 not in TARGETS:
        continue
    p50 = by50[NE_CODE.get(c3, c3)]["properties"]
    zh = ZH_NAME_OVERRIDE.get(c3, k["translations"]["zho"]["common"])
    zh_alts = {k["translations"]["zho"]["common"], k["translations"]["zho"]["official"], p50["NAME_ZH"]}
    zh_alts |= set(ZH_ALIASES.get(c3, []))
    if c3 == "DMA": zh_alts -= {"多米尼加"}           # upstream error, belongs to DOM
    if c3 == "MKD": zh_alts.add("北马其顿")
    zh_alts.discard(zh)
    en = k["name"]["common"]
    en_alts = {k["name"]["official"]} | set(EN_ALIASES.get(c3, []))
    en_alts |= {a for a in k.get("altSpellings", []) if len(a) > 3 and a.isascii()}
    for nat in k["name"].get("native", {}).values():
        if nat["common"].isascii(): en_alts.add(nat["common"])
    en_alts.discard(en)
    caps = CAPITALS[c3]
    if c3 in pop:
        population, py, psrc = pop[c3][0], pop[c3][1], "World Bank SP.POP.TOTL"
    else:
        population, py, psrc = int(p50["POP_EST"]), int(p50["POP_YEAR"]), "Natural Earth POP_EST"
    tier = 1 if c3 in FLAG_L1 else 2 if c3 in FLAG_L2 else 3 if c3 in FLAG_L3 else 4
    countries.append({
        "id": c3, "iso2": k["cca2"], "ccn3": k.get("ccn3"),
        "en": en, "zh": zh, "enAlt": sorted(en_alts), "zhAlt": sorted(zh_alts),
        "status": "un" if c3 in UN else "observer",
        "cont": continent(k), "sub": k["subregion"],
        "capitals": [{"en": c[0], "zh": c[1], "role": c[2] if len(c) > 2 else "capital",
                      "alt": CAPITAL_ALIASES.get(c[0], [])} for c in caps],
        "borders": sorted(b for b in k["borders"] if b in TARGETS and (c3, b) not in BORDER_REMOVE),
        "area": k["area"], "pop": population, "popYear": py, "popSrc": psrc,
        "landlocked": k["landlocked"], "langs": sorted(k.get("languages", {}).values()),
        "latlng": k["latlng"], "flag": k["cca2"].lower(), "tier": tier,
        "label": [round(p50["LABEL_X"], 3), round(p50["LABEL_Y"], 3)],
        "tiny": k["area"] < 3000,
    })
assert len(countries) == 195
ids = {c["id"] for c in countries}

# symmetric border check (upstream should be symmetric)
for c in countries:
    for b in c["borders"]:
        other = next(x for x in countries if x["id"] == b)
        assert c["id"] in other["borders"], (c["id"], b)

similar = [[x for x in g if x in ids] for g in SIMILAR_GROUPS]
similar = [g for g in similar if len(g) >= 2]

# ---- territories (flag bank) ----
flagfiles = {f[:-4] for f in os.listdir(os.path.join(SRC, "country-flags/svg"))}
territories = []
for f in ne50:
    p = f["properties"]
    if p["TYPE"] in ("Dependency", "Disputed", "Indeterminate") or p["ADM0_A3"] in ("TWN", "GRL", "FRO", "HKG", "MAC", "PRI", "NCL", "ALA", "ABW", "CUW", "SXM", "BMU", "GIB"):
        iso2 = p["ISO_A2_EH"]
        if iso2 and iso2 != "-99" and iso2.lower() in flagfiles and p["ADM0_A3"] not in ids:
            territories.append({"id": p["ADM0_A3"], "iso2": iso2, "flag": iso2.lower(),
                                "en": p["NAME_EN"], "zh": p["NAME_ZH"], "sov": p["SOV_A3"]})
# Exclude entries whose only official flag is the sovereign's (or a country's),
# or whose flag is unofficial: ATC/IOA/HMD (Australian flag), BLM/MAF/WLF/SPM
# (French tricolour is the official flag), ATA (no official flag), PSX (a country).
TERR_EXCLUDE = {"ATC", "IOA", "HMD", "BLM", "MAF", "WLF", "SPM", "ATA", "PSX", "TWN"}
TERR_ZH = {}
territories = [dict(t, zh=TERR_ZH.get(t["id"], t["zh"])) for t in territories if t["id"] not in TERR_EXCLUDE]
territories.sort(key=lambda t: t["id"])

# ---- display map (50m): every NE feature, categorised ----
feat_out = []
for f in ne50:
    p = f["properties"]; a3 = p["ADM0_A3"]
    inv = {v: k for k, v in NE_CODE.items()}
    cid = MERGE_50M.get(a3, inv.get(a3, a3))
    if cid in ids: cat = "t"
    elif a3 in DISPUTED: cat = "d"
    elif a3 == "ATA": cat = "a"
    else: cat = "o"
    feat_out.append({"id": cid, "cat": cat, "en": p["NAME_EN"], "zh": p["NAME_ZH"],
                     "sov": p["SOV_A3"], "g": mp(d3_polys(f["geometry"], 3))})
json.dump({"source": "Natural Earth 1:50m Admin 0 Countries v5", "features": feat_out},
          open(os.path.join(D, "world50.json"), "w"), separators=(",", ":"), ensure_ascii=False)

landpolys = []
for f in land:
    landpolys += d3_polys(f["geometry"], 3)
json.dump({"source": "Natural Earth 1:50m Land v5", "g": mp(landpolys)},
          open(os.path.join(D, "land50.json"), "w"), separators=(",", ":"))

# ---- per-target high-res (10m) geometry for scoring / silhouettes ----
total = 0
for c in countries:
    a3 = NE_CODE.get(c["id"], c["id"])
    polys = d3_polys(by10[a3]["geometry"], 5)
    for extra in MERGE_10M.get(c["id"], []):
        polys += d3_polys(by10[extra]["geometry"], 5)
    s = json.dumps({"id": c["id"], "source": "Natural Earth 1:10m Admin 0 Countries v5", "g": mp(polys)},
                   separators=(",", ":"))
    total += len(s)
    open(os.path.join(D, "geo", c["id"] + ".json"), "w").write(s)

# ---- flags ----
for c in countries:
    shutil.copy(os.path.join(SRC, "country-flags/svg", c["flag"] + ".svg"), os.path.join(OUT, "flags"))
for t in territories:
    shutil.copy(os.path.join(SRC, "country-flags/svg", t["flag"] + ".svg"), os.path.join(OUT, "flags"))
for extra in ("eu", "un", "pr"):
    if extra in flagfiles:
        shutil.copy(os.path.join(SRC, "country-flags/svg", extra + ".svg"), os.path.join(OUT, "flags"))

meta = {
    "generated": "build_data.py", "countries": countries, "similar": similar, "territories": territories,
    "sources": {
        "geometry": "Natural Earth Admin 0 Countries 1:10m & 1:50m, v5 (public domain) — github.com/nvkelso/natural-earth-vector",
        "attributes": "mledoze/countries (ODbL 1.0) — names, translations, borders, area, languages, subregions",
        "population": "World Bank SP.POP.TOTL via github.com/datasets/population (PDDL); Natural Earth POP_EST fallback",
        "flags": "hampusborgos/country-flags (public domain, from Wikimedia Commons)",
        "curated": "scripts/curated.py — Chinese corrections, capitals (zh), multi-capital rules, difficulty tiers",
    },
    "rules": {
        "targets": "193 UN member states + 2 UN observer states (Holy See, State of Palestine)",
        "disputed": sorted(DISPUTED), "merged": MERGE_10M,
    },
}
json.dump(meta, open(os.path.join(D, "countries.json"), "w"), separators=(",", ":"), ensure_ascii=False)
print("countries", len(countries), "territories", len(territories), "similar groups", len(similar))
print("hi-res geo total MB", round(total / 1e6, 2))
for fn in ("world50.json", "land50.json", "countries.json"):
    print(fn, round(os.path.getsize(os.path.join(D, fn)) / 1e6, 2), "MB")

# ---- low-res globe for the home screen (1:110m) ----
ne110 = load("ne/geojson/ne_110m_admin_0_countries.geojson")["features"]
g110 = []
for f in ne110:
    g110 += d3_polys(f["geometry"], 2)
json.dump({"source": "Natural Earth 1:110m Admin 0 Countries v5", "g": mp(g110)},
          open(os.path.join(D, "globe110.json"), "w"), separators=(",", ":"))
print("globe110.json", round(os.path.getsize(os.path.join(D, "globe110.json")) / 1e6, 2), "MB")
