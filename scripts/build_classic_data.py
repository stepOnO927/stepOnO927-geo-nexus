#!/usr/bin/env python3
"""CLASSIC II data pipeline (stdlib only) → public/data/classic/

  traits.json   per-country facts for 寻找共同点 / 地理排序 / 坐标大师 (with source + year per field)
  history.json  curated historical polities with simplified outlines, period and years (historical-basemaps, GPL-3.0)
  admin1.json   first-level divisions of 21 priority countries (Natural Earth 10m admin-1, public domain)
  seas.json     curated reference points for oceans and seas (coordinate questions)
  sources.json  the bank's source list (shown in-game)

Every question generator reads only these files + countries.json, so every question has a source.
"""
import json, math, os, sys

SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/src-data"
ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "public", "data", "classic"); os.makedirs(OUT, exist_ok=True)
load = lambda p: json.load(open(p, encoding="utf-8"))
dump = lambda name, obj: json.dump(obj, open(os.path.join(OUT, name), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

meta = load(os.path.join(ROOT, "public/data/countries.json"))
world = load(os.path.join(ROOT, "public/data/world50.json"))["features"]
gdp = load(os.path.join(ROOT, "public/data/gdp/world.json"))
mled = {c["cca3"]: c for c in load(f"{SRC}/countries/countries.json")}
geo = {f["id"]: f["g"] for f in world if f["cat"] == "t"}

def dp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; n = math.hypot(dx, dy) or 1e-12
    best, idx = -1, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / n
        if d > best: best, idx = d, i
    if best <= eps: return [a, b]
    return dp(pts[:idx + 1], eps)[:-1] + dp(pts[idx:], eps)

def area(r): return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2
def simplify_mp(polys, eps, min_area):
    out = []
    for poly in polys:
        ring = poly[0]
        if area(ring) < min_area: continue
        h = len(ring) // 2
        s = dp(ring[:h + 1], eps)[:-1] + dp(ring[h:], eps)
        if len(s) >= 4: out.append([[[round(x, 2), round(y, 2)] for x, y in s]])
    return out

# ---------------- traits ----------------
def bbox(mp):
    xs = [p[0] for poly in mp["coordinates"] for ring in poly for p in ring]; ys = [p[1] for poly in mp["coordinates"] for ring in poly for p in ring]
    return min(xs), min(ys), max(xs), max(ys)
traits = {}
byid = {c["id"]: c for c in meta["countries"]}
for c in meta["countries"]:
    m = mled.get(c["id"], {}); g = geo.get(c["id"])
    x0, y0, x1, y1 = bbox(g) if g else (c["label"][0],) * 2 + (c["label"][0],) * 2
    if g: x0, y0, x1, y1 = bbox(g)
    st = gdp["stats"].get(c["id"], {})
    nb = c["borders"]
    traits[c["id"]] = {
        "cur": sorted((m.get("currencies") or {}).keys()),
        "gdppc": st.get("gdppc"), "gdppcYear": st.get("year"),
        "island": not nb and not c["landlocked"],
        "dlock": c["landlocked"] and bool(nb) and all(byid[b]["landlocked"] for b in nb if b in byid),
        "eq": bool(g) and y0 < 0 < y1, "pm": bool(g) and x0 < 0 < x1 and (x1 - x0) < 180,
        "tropic": bool(g) and (y0 < 23.44 < y1 or y0 < -23.44 < y1),
        "south": c["latlng"][0] < 0, "west": c["latlng"][1] < 0,
        "nb": len(nb), "lat": c["latlng"][0], "lon": c["latlng"][1],
    }
cur_names = {}
for m in mled.values():
    for k, v in (m.get("currencies") or {}).items(): cur_names[k] = v.get("name")
dump("traits.json", {"countries": traits, "currencies": cur_names,
    "src": {"cur": "mledoze/countries (ODbL) — ISO 4217 currencies", "gdppc": "World Bank NY.GDP.PCAP via GDP WARS stats", "borders": "mledoze/countries (land borders)",
            "geom": "Natural Earth 1:50m admin-0 (equator / meridian / tropic crossings from the bounding box)", "pop": "World Bank SP.POP.TOTL", "area": "mledoze/countries"}})

# ---------------- history ----------------
HB = f"{SRC}/historical-basemaps/geojson"
PERIOD = {"ancient": ["古代", "Ancient"], "medieval": ["中世纪", "Medieval"], "earlymodern": ["近代早期", "Early modern"], "modern": ["19 世纪", "19th century"],
          "ww1": ["一战时期", "World War I era"], "ww2": ["二战时期", "World War II era"], "coldwar": ["冷战时期", "Cold War"]}
H = [  # id, file, NAME, zh, en, period, years-of-existence (display), still-a-country-today?
    ("CARTHAGE", "world_bc300", "Carthaginian Empire", "迦太基", "Carthage", "ancient", "前 814–前 146"),
    ("XIONGNU", "world_bc1", "Xiongnu", "匈奴", "Xiongnu", "ancient", "前 209–公元 91"),
    ("ROME", "world_100", "Roman Empire", "罗马帝国", "Roman Empire", "ancient", "前 27–公元 476/1453"),
    ("HAN", "world_100", "Han", "汉朝", "Han dynasty", "ancient", "前 202–公元 220"),
    ("PARTHIA", "world_100", "Parthian Empire", "安息帝国", "Parthian Empire", "ancient", "前 247–公元 224"),
    ("KUSHAN", "world_100", "Kushan Empire", "贵霜帝国", "Kushan Empire", "ancient", "30–375"),
    ("AXUM", "world_100", "Axum", "阿克苏姆", "Aksum", "ancient", "100–940"),
    ("TANG", "world_800", "Tang Empire", "唐朝", "Tang dynasty", "medieval", "618–907"),
    ("ABBASID", "world_800", "Abbasid Caliphate", "阿拔斯王朝", "Abbasid Caliphate", "medieval", "750–1258"),
    ("BYZ", "world_1200", "Byzantine Empire", "拜占庭帝国", "Byzantine Empire", "medieval", "395–1453"),
    ("SONG", "world_1200", "Song Empire", "宋朝", "Song dynasty", "medieval", "960–1279"),
    ("KHWARAZM", "world_1200", "Khwarazmian dynasty", "花剌子模", "Khwarazmian Empire", "medieval", "1077–1231"),
    ("HRE", "world_1200", "Holy Roman Empire", "神圣罗马帝国", "Holy Roman Empire", "medieval", "962–1806"),
    ("KHMER", "world_1279", "Khmer Empire", "高棉帝国", "Khmer Empire", "medieval", "802–1431"),
    ("HORDE", "world_1279", "Khanate of the Golden Horde", "金帐汗国", "Golden Horde", "medieval", "1242–1502"),
    ("ILKHAN", "world_1279", "Ilkhanate", "伊儿汗国", "Ilkhanate", "medieval", "1256–1335"),
    ("MALIEMP", "world_1279", "Mali", "马里帝国", "Mali Empire", "medieval", "1235–1670"),
    ("TIMURID", "world_1400", "Timurid Empire", "帖木儿帝国", "Timurid Empire", "medieval", "1370–1507"),
    ("AZTEC", "world_1500", "Aztec Empire", "阿兹特克帝国", "Aztec Empire", "earlymodern", "1428–1521"),
    ("INCA", "world_1500", "Inca Empire", "印加帝国", "Inca Empire", "earlymodern", "1438–1533"),
    ("MING", "world_1500", "Ming Chinese Empire", "明朝", "Ming dynasty", "earlymodern", "1368–1644"),
    ("POLLIT", "world_1500", "Poland-Lithuania", "波兰-立陶宛", "Poland–Lithuania", "earlymodern", "1386/1569–1795"),
    ("MUGHAL", "world_1715", "Mughal Empire", "莫卧儿帝国", "Mughal Empire", "earlymodern", "1526–1857"),
    ("SAFAVID", "world_1715", "Safavid Empire", "萨法维王朝", "Safavid Empire", "earlymodern", "1501–1736"),
    ("DUTCHREP", "world_1715", "Dutch Republic", "荷兰共和国", "Dutch Republic", "earlymodern", "1581–1795"),
    ("QING", "world_1815", "Manchu Empire", "清朝", "Qing dynasty", "modern", "1644–1912"),
    ("AUSTRIAN", "world_1815", "Austrian Empire", "奥地利帝国", "Austrian Empire", "modern", "1804–1867"),
    ("PRUSSIA", "world_1815", "Prussia", "普鲁士", "Prussia", "modern", "1701–1918"),
    ("SICILIES", "world_1815", "Kingdom of the Two Sicilies", "两西西里王国", "Two Sicilies", "modern", "1816–1861"),
    ("RUSEMP", "world_1914", "Russian Empire", "俄罗斯帝国", "Russian Empire", "ww1", "1721–1917"),
    ("AUSHUN", "world_1914", "Austro-Hungarian Empire", "奥匈帝国", "Austria-Hungary", "ww1", "1867–1918"),
    ("GEREMP", "world_1914", "German Empire", "德意志帝国", "German Empire", "ww1", "1871–1918"),
    ("OTTOMAN", "world_1914", "Ottoman Empire", "奥斯曼帝国", "Ottoman Empire", "ww1", "1299–1922"),
    ("CZECHO", "world_1938", "Czechoslovakia", "捷克斯洛伐克", "Czechoslovakia", "ww2", "1918–1992"),
    ("YUGO", "world_1938", "Yugoslavia", "南斯拉夫", "Yugoslavia", "ww2", "1918–1992"),
    ("SIAM", "world_1938", "Siam", "暹罗", "Siam", "ww2", "旧国名，1939 年改称泰国"),
    ("USSR", "world_1960", "USSR", "苏联", "Soviet Union", "coldwar", "1922–1991"),
    ("GDR", "world_1960", "East Germany", "东德", "East Germany", "coldwar", "1949–1990"),
    ("FRG", "world_1960", "West Germany", "西德", "West Germany", "coldwar", "1949–1990（统一后延续为德国）"),
    ("ZAIRE", "world_1960", "Zaire", "扎伊尔", "Zaire", "coldwar", "1971–1997 国名（今刚果民主共和国）"),
]
hist = []
for hid, fn, nm, zh, en, per, yrs in H:
    polys = []
    for f in load(f"{HB}/{fn}.geojson")["features"]:
        if f["properties"].get("NAME") == nm:
            g = f["geometry"]; polys += g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    assert polys, hid
    big = max(area(p[0]) for p in polys)
    mp = simplify_mp(polys, 0.12, big * 0.004)
    year = fn.replace("world_", "").replace("bc", "-")
    hist.append({"id": hid, "zh": zh, "en": en, "period": per, "year": int(year), "years": yrs, "g": {"type": "MultiPolygon", "coordinates": mp},
                 "src": f"aourednik/historical-basemaps {fn}.geojson NAME='{nm}' (GPL-3.0)"})
dump("history.json", {"periods": PERIOD, "polities": hist, "license": "GPL-3.0 (aourednik/historical-basemaps)",
     "note": "Map year = the dataset snapshot year; 'years' = approximate span of the polity."})

# ---------------- admin-1 ----------------
A1 = ["CHN", "USA", "CAN", "JPN", "KOR", "IND", "DEU", "FRA", "GBR", "ITA", "ESP", "BRA", "MEX", "RUS", "AUS", "ARG", "VNM", "THA", "EGY", "ZAF", "MAR"]
adm = load(f"{SRC}/ne/geojson/ne_10m_admin_1_states_provinces.geojson")["features"]
# Where NE's admin-1 is a lower tier than the familiar first level, group it (and dissolve the outline).
GROUP = {
    "FRA": lambda p: p.get("region"), "ITA": lambda p: p.get("region"), "ESP": lambda p: p.get("region"),
    "GBR": lambda p: p.get("geonunit"),
    "CHN": lambda p: {"TWN": "Taiwan", "HKG": "Hong Kong", "MAC": "Macau"}.get(p["adm0_a3"]),  # one unit each; mainland provinces stay as they are
}
GZH = {  # Chinese names for grouped units (Natural Earth has none for the groups themselves)
    "Occitanie": "奥克西塔尼", "Auvergne-Rhône-Alpes": "奥弗涅-罗讷-阿尔卑斯", "Nouvelle-Aquitaine": "新阿基坦", "Grand Est": "大东部", "Bourgogne-Franche-Comté": "勃艮第-弗朗什-孔泰",
    "Île-de-France": "法兰西岛", "Provence-Alpes-Côte-d'Azur": "普罗旺斯-阿尔卑斯-蓝色海岸", "Centre-Val de Loire": "中央-卢瓦尔河谷", "Hauts-de-France": "上法兰西", "Pays de la Loire": "卢瓦尔河地区",
    "Normandie": "诺曼底", "Bretagne": "布列塔尼", "Corse": "科西嘉", "Guyane française": "法属圭亚那", "Martinique": "马提尼克", "Guadeloupe": "瓜德罗普", "Réunion": "留尼汪", "Mayotte": "马约特",
    "Lombardia": "伦巴第", "Toscana": "托斯卡纳", "Emilia-Romagna": "艾米利亚-罗马涅", "Sicily": "西西里", "Piemonte": "皮埃蒙特", "Sardegna": "撒丁", "Veneto": "威尼托", "Apulia": "普利亚",
    "Marche": "马尔凯", "Calabria": "卡拉布里亚", "Campania": "坎帕尼亚", "Lazio": "拉齐奥", "Liguria": "利古里亚", "Friuli-Venezia Giulia": "弗留利-威尼斯朱利亚", "Abruzzo": "阿布鲁佐",
    "Trentino-Alto Adige": "特伦蒂诺-上阿迪杰", "Molise": "莫利塞", "Basilicata": "巴西利卡塔", "Umbria": "翁布里亚", "Valle d'Aosta": "瓦莱达奥斯塔",
    "Castilla y León": "卡斯蒂利亚-莱昂", "Andalucía": "安达卢西亚", "Castilla-La Mancha": "卡斯蒂利亚-拉曼恰", "Cataluña": "加泰罗尼亚", "Galicia": "加利西亚", "País Vasco": "巴斯克", "Aragón": "阿拉贡",
    "Valenciana": "巴伦西亚", "Extremadura": "埃斯特雷马杜拉", "Canary Is.": "加那利群岛", "Ceuta": "休达", "Melilla": "梅利利亚", "Foral de Navarra": "纳瓦拉", "Murcia": "穆尔西亚", "Asturias": "阿斯图里亚斯",
    "Cantabria": "坎塔布里亚", "Islas Baleares": "巴利阿里群岛", "La Rioja": "拉里奥哈", "Madrid": "马德里",
    "England": "英格兰", "Scotland": "苏格兰", "Wales": "威尔士", "Northern Ireland": "北爱尔兰", "Taiwan": "台湾", "Hong Kong": "香港", "Macau": "澳门",
}
GEN = {"Sicily": "Sicilia", "Apulia": "Puglia", "Valenciana": "Comunidad Valenciana", "Canary Is.": "Canarias"}
try:
    import numpy as np, cv2
except ImportError:
    np = cv2 = None
def dissolve_ll(polys, pxdeg):
    """union of lon/lat polygons via rasterisation (falls back to plain concatenation)"""
    if cv2 is None: return polys
    xs = [p[0] for poly in polys for p in poly[0]]; ys = [p[1] for poly in polys for p in poly[0]]
    x0, y0 = min(xs), min(ys); W = int((max(xs) - x0) * pxdeg) + 20; Hh = int((max(ys) - y0) * pxdeg) + 20
    img = np.zeros((Hh, W), np.uint8)
    for poly in polys: cv2.fillPoly(img, [np.array([[(x - x0) * pxdeg + 10, (y - y0) * pxdeg + 10] for x, y in poly[0]], np.int32)], 255)
    img = cv2.morphologyEx(img, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    cs, _ = cv2.findContours(img, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < 4: continue
        r = [[(x - 10) / pxdeg + x0, (y - 10) / pxdeg + y0] for x, y in c.reshape(-1, 2)]
        out.append([r + [r[0]]])
    return out
geo_of = lambda f: f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]
a1 = {}
for cc in A1:
    feats = [f for f in adm if f["properties"]["adm0_a3"] == cc or (cc == "CHN" and f["properties"]["adm0_a3"] in ("TWN", "HKG", "MAC"))]
    tot = sum(area(p[0]) for f in feats for p in geo_of(f))
    eps = max(0.02, min(0.25, math.sqrt(tot) / 220))
    units = {}  # key → (props-like dict, polys)
    DROP = {"Paracel Islands", "Lord Howe Island", "Macquarie Island", "Jervis Bay Territory",
            # Western Sahara is shown as a disputed territory elsewhere in the game, so its NE "Moroccan" regions are left out
            "Laâyoune-Boujdour-Sakia El Hamra", "Oued Ed-Dahab"}
    for f in feats:
        p = f["properties"]
        if p["name"] in DROP or (p.get("name_en") in DROP): continue
        key = GROUP[cc](p) if cc in GROUP else None
        if key:
            u = units.setdefault("G:" + key, ({"en": GEN.get(key, key), "zh": GZH.get(key, key), "alt": [key] if key in GEN else [], "type": "Region", "id": f"{cc}-G-{key}"}, []))
            u[1].extend(geo_of(f))
        else:
            en = p.get("name_en") or p["name"]; zh = p.get("name_zh") or en
            alt = [x for x in {p["name"], p.get("name_alt") or "", p.get("woe_name") or "", p.get("gn_name") or ""} if x and x != en]
            iid = p["iso_3166_2"] if p["iso_3166_2"] and not p["iso_3166_2"].endswith("~") else f"{cc}-{p['adm1_code']}"
            units[iid] = ({"en": en, "zh": zh, "alt": alt[:4], "type": p.get("type_en") or "", "id": iid}, geo_of(f))
    items = []
    for k, (pp, polys) in units.items():
        if k.startswith("G:") and len(polys) > 1: polys = dissolve_ll(polys, 60 if tot < 400 else 25) or polys
        if not polys: continue
        big = max(area(q[0]) for q in polys)
        mp = simplify_mp(polys, eps, big * 0.02) or simplify_mp(polys, eps / 10, big * 0.02) or simplify_mp(polys, 0.001, 0)
        if mp: items.append({**pp, "g": {"type": "MultiPolygon", "coordinates": mp}})
    a1[cc] = items
dump("admin1.json", {"countries": a1, "src": "Natural Earth 1:10m admin-1 states & provinces v5 (public domain); Chinese names from NE name_zh; France/Italy/Spain grouped to regions, UK to its four nations",
                     "note": "China includes Taiwan, Hong Kong and Macau as provincial-level units, matching the rest of the game."})

# ---------------- seas ----------------
SEAS = [  # id, zh, en, [lat, lon] — reference points well inside each water body
    ("PAC", "太平洋", "Pacific Ocean", [0, -150]), ("PAC2", "太平洋", "Pacific Ocean", [-30, -120]), ("PAC3", "太平洋", "Pacific Ocean", [30, 160]),
    ("ATL", "大西洋", "Atlantic Ocean", [0, -25]), ("ATL2", "大西洋", "Atlantic Ocean", [35, -40]), ("ATL3", "大西洋", "Atlantic Ocean", [-30, -15]),
    ("IND", "印度洋", "Indian Ocean", [-15, 80]), ("IND2", "印度洋", "Indian Ocean", [-35, 60]),
    ("ARC", "北冰洋", "Arctic Ocean", [85, 0]), ("SOU", "南大洋", "Southern Ocean", [-62, 100]),
    ("MED", "地中海", "Mediterranean Sea", [35, 18]), ("CAR", "加勒比海", "Caribbean Sea", [15, -75]), ("RED", "红海", "Red Sea", [20, 38.5]),
    ("BLK", "黑海", "Black Sea", [43, 34]), ("CAS", "里海", "Caspian Sea", [42, 51]), ("BAL", "波罗的海", "Baltic Sea", [58, 19.5]),
    ("NOR", "北海", "North Sea", [56, 3]), ("SCS", "南海", "South China Sea", [13, 114]), ("ECS", "东海", "East China Sea", [29, 125]),
    ("JPS", "日本海", "Sea of Japan", [40, 135]), ("ARA", "阿拉伯海", "Arabian Sea", [15, 63]), ("BEN", "孟加拉湾", "Bay of Bengal", [15, 88]),
    ("GOM", "墨西哥湾", "Gulf of Mexico", [25, -90]), ("PER", "波斯湾", "Persian Gulf", [27, 51.5]), ("TAS", "塔斯曼海", "Tasman Sea", [-38, 160]),
    ("BER", "白令海", "Bering Sea", [58, -178]), ("HUD", "哈德逊湾", "Hudson Bay", [60, -85]), ("COR", "珊瑚海", "Coral Sea", [-16, 155]),
]
dump("seas.json", {"seas": [{"id": i, "zh": z, "en": e, "ll": ll} for i, z, e, ll in SEAS], "src": "Curated reference points (well inside each named water body; checked against Natural Earth land)"})

dump("sources.json", {"bank": [
    {"k": "countries", "zh": "国家、首都、人口、面积、邻国、语言", "src": "mledoze/countries (ODbL) + World Bank SP.POP.TOTL", "year": meta["countries"][0]["popYear"]},
    {"k": "flags", "zh": "国旗", "src": "flag-icons (MIT)", "year": None},
    {"k": "geometry", "zh": "国界与轮廓", "src": "Natural Earth 1:50m / 1:10m admin-0 (public domain)", "year": "v5.1"},
    {"k": "admin1", "zh": "21 国一级行政区", "src": "Natural Earth 1:10m admin-1 (public domain)", "year": "v5.1"},
    {"k": "capitals", "zh": "首都坐标", "src": "Natural Earth populated places (public domain)", "year": "v5.1"},
    {"k": "history", "zh": "历史政权与疆域", "src": "aourednik/historical-basemaps (GPL-3.0)", "year": "每题注明数据年份"},
    {"k": "gdppc", "zh": "人均 GDP", "src": "World Bank NY.GDP.MKTP.CD ÷ SP.POP.TOTL", "year": 2023},
    {"k": "currency", "zh": "货币", "src": "mledoze/countries (ISO 4217)", "year": None},
    {"k": "seas", "zh": "海洋与海域参考点", "src": "游戏整理的参考坐标", "year": None},
    {"k": "coa", "zh": "国徽 / 国家纹章", "src": "Wikimedia Commons（Wikidata P94 选定文件，逐文件许可见题目下方链接）", "year": 2026},
    {"k": "sat", "zh": "卫星影像", "src": "NASA GIBS：Blue Marble Next Generation（2004）/ VIIRS Black Marble（2016），公有领域", "year": "2004 / 2016"},
]})
for fn in os.listdir(OUT): print(fn, round(os.path.getsize(os.path.join(OUT, fn)) / 1024), "KB")
print("admin-1:", {k: len(v) for k, v in a1.items()})
