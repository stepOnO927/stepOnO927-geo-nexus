#!/usr/bin/env python3
"""City borders for the 10 special cities that had no admin outline (used by 鬼画符 / Ghost Talisman).

Neighbourhood / ward / district polygons are dissolved into one city outline by rasterising
them in a local equal-area projection (OpenCV), closing hairline gaps, and tracing the outer
contour. Result: world.json cityChars[id].border = "M..Z" path in a 100x100 box (character art
is unchanged: these cities keep their landmark models).

Sources (cloned read-only; see DATA_SOURCES.md):
  codeforgermany/click_that_hood   athens (Δήμος Αθηναίων only), rotterdam, new-york-city-boroughs,
                                   italy-provinces (Roma)
  generalpiston/geojson-us-city-boundaries  US Census TIGER 2019 places: Detroit, Baltimore, Las Vegas
  datameet/Municipal_Spatial_Data  Mumbai/BMC_Wards.geojson (Greater Mumbai, 24 wards)
  tbrugz/geodata-br                geojson/geojs-35-mun.json (município de São Paulo, IBGE 3550308)
  lyhmyd1211/GeoMapData_CN         citys/440300.json (深圳市, 9 districts, DataV)
"""
import json, math, os, sys
import numpy as np, cv2

H = "/home/claude"
ROOT = os.path.join(os.path.dirname(__file__), "..")
W = os.path.join(ROOT, "public", "data", "gdp", "world.json")
CTH = f"{H}/codeforgermany/click_that_hood/public/data"
TIG = f"{H}/ext/generalpiston/geojson-us-city-boundaries/cities"
load = lambda p: json.load(open(p, encoding="utf-8"))
R = math.pi / 180

def laea(lon, lat, lon0, lat0):
    l, p, l0, p0 = lon * R, lat * R, lon0 * R, lat0 * R
    dl = (l - l0 + math.pi) % (2 * math.pi) - math.pi
    k = math.sqrt(2 / max(1e-12, 1 + math.sin(p0) * math.sin(p) + math.cos(p0) * math.cos(p) * math.cos(dl)))
    return k * math.cos(p) * math.sin(dl), -(k * (math.cos(p0) * math.sin(p) - math.sin(p0) * math.cos(p) * math.cos(dl)))

def rings(feats):
    out = []
    for f in feats:
        g = f["geometry"]
        if not g: continue
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]] if g["type"] == "Polygon" else []
        for poly in polys: out.append(poly[0])  # outer rings only: holes are dissolved anyway
    return out

def dissolve(feats, px=1800, close=5, min_frac=0.01, eps=1.2):
    rs = rings(feats); assert rs, "no geometry"
    lons = [p[0] for r in rs for p in r]; lats = [p[1] for r in rs for p in r]
    lon0, lat0 = (min(lons) + max(lons)) / 2, (min(lats) + max(lats)) / 2
    pr = [[laea(x, y, lon0, lat0) for x, y in r] for r in rs]
    xs = [p[0] for r in pr for p in r]; ys = [p[1] for r in pr for p in r]
    x0, y0, s = min(xs), min(ys), (px - 20) / max(max(xs) - min(xs), max(ys) - min(ys))
    img = np.zeros((px, px), np.uint8)
    for r in pr:
        cv2.fillPoly(img, [np.array([[(x - x0) * s + 10, (y - y0) * s + 10] for x, y in r], np.int32)], 255)
    img = cv2.morphologyEx(img, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close, close)))
    cs, _ = cv2.findContours(img, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    big = max(cv2.contourArea(c) for c in cs)
    cs = [cv2.approxPolyDP(c, eps * px / 400, True) for c in cs if cv2.contourArea(c) >= big * min_frac]
    pts = np.concatenate([c.reshape(-1, 2) for c in cs]); mx, my = pts.min(0); Mx, My = pts.max(0)
    k = 100 / max(Mx - mx, My - my); ox, oy = (100 - (Mx - mx) * k) / 2, (100 - (My - my) * k) / 2
    return "".join("M" + "L".join(f"{(x - mx) * k + ox:.1f},{(y - my) * k + oy:.1f}" for x, y in c.reshape(-1, 2)) + "Z" for c in cs if len(c) >= 3)

CITY = {
    "C_ATH": ("click_that_hood athens.geojson — Δήμος Αθηναίων (Municipality of Athens)", lambda: [f for f in load(f"{CTH}/athens.geojson")["features"] if f["properties"].get("name_greek", f["properties"].get("name")) in ("Αθηναίων",) or f["properties"].get("name") == "Αθηναίων"]),
    "C_RTM": ("click_that_hood rotterdam.geojson — 22 districts dissolved", lambda: load(f"{CTH}/rotterdam.geojson")["features"]),
    "C_LAS": ("US Census TIGER 2019 place 3240000 Las Vegas city (via generalpiston/geojson-us-city-boundaries)", lambda: load(f"{TIG}/nv/las-vegas.json")["features"]),
    "C_DTW": ("US Census TIGER 2019 place 2622000 Detroit city (via generalpiston/geojson-us-city-boundaries)", lambda: load(f"{TIG}/mi/detroit.json")["features"]),
    "C_BAL": ("US Census TIGER 2019 place 2404000 Baltimore city (via generalpiston/geojson-us-city-boundaries)", lambda: load(f"{TIG}/md/baltimore.json")["features"]),
    "C_NYC": ("click_that_hood new-york-city-boroughs.geojson — 5 boroughs", lambda: load(f"{CTH}/new-york-city-boroughs.geojson")["features"]),
    "C_ROM": ("click_that_hood italy-provinces.geojson — Roma (Città metropolitana)", lambda: [f for f in load(f"{CTH}/italy-provinces.geojson")["features"] if f["properties"]["name"] == "Roma"]),
    "C_BOM": ("datameet Municipal_Spatial_Data Mumbai/BMC_Wards.geojson — 24 wards", lambda: load(f"{H}/ext/datameet/Municipal_Spatial_Data/Mumbai/BMC_Wards.geojson")["features"]),
    "C_SAO": ("tbrugz/geodata-br geojs-35-mun.json — município de São Paulo (IBGE 3550308)", lambda: [f for f in load(f"{H}/ext/tbrugz/geodata-br/geojson/geojs-35-mun.json")["features"] if f["properties"].get("id") == "3550308"]),
    "C_SZX": ("lyhmyd1211/GeoMapData_CN citys/440300.json — 深圳市 9 districts (DataV)", lambda: load(f"{H}/ext/lyhmyd1211/GeoMapData_CN/citys/440300.json")["features"]),
    # capitals that are not one admin-1 unit: dissolved outline also becomes the character body
    "C_AMS": ("click_that_hood amsterdam.geojson (CBS wijk/buurt) dissolved", lambda: load(f"{CTH}/amsterdam.geojson")["features"]),
    "C_MAD": ("click_that_hood madrid.geojson (Ayuntamiento de Madrid barrios) dissolved", lambda: load(f"{CTH}/madrid.geojson")["features"]),
    "C_LON": ("Natural Earth 10m admin-1, region = Greater London (33 boroughs) dissolved", lambda: [f for f in load(f"{H}/src-data/ne/geojson/ne_10m_admin_1_states_provinces.geojson")["features"] if f["properties"]["adm0_a3"] == "GBR" and f["properties"].get("region") == "Greater London"]),
}
AS_BODY = {"C_AMS", "C_MAD", "C_LON"}

def face_of(path):
    """eye anchor = deepest interior point (distance transform), biased slightly upward"""
    img = np.zeros((101, 101), np.uint8)
    for seg in path.split("Z"):
        pts = [tuple(map(float, p.split(","))) for p in seg.replace("M", "").split("L") if "," in p]
        if len(pts) > 2: cv2.fillPoly(img, [np.array(pts, np.int32)], 255)
    d = cv2.distanceTransform(img, cv2.DIST_L2, 5)
    yy = np.arange(101).reshape(-1, 1) * 0.03
    y, x = np.unravel_index(np.argmax(d - yy), d.shape)
    return [int(x), int(y), round(float(d[y, x]), 1)]

w = load(W)
for cid, (src, get) in CITY.items():
    feats = get(); assert feats, cid
    w["cityChars"][cid]["border"] = dissolve(feats)
    w["cityChars"][cid]["borderSrc"] = src
    if cid in AS_BODY: w["cityChars"][cid]["body"] = w["cityChars"][cid]["border"]; w["cityChars"][cid]["face"] = face_of(w["cityChars"][cid]["border"])
    print(cid, len(feats), "features →", w["cityChars"][cid]["border"].count("M"), "part(s),", len(w["cityChars"][cid]["border"]), "chars")
json.dump(w, open(W, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
