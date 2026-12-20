# Rutes de La Palanca — La TdG · 12.12.2026
# Traça una ruta pels camins d'OpenStreetMap (rutes/eines/osm.json) passant pels punts de pas
# que es donen, i desa rutes/dades/ruta-N.json amb el traçat, la distància i els punts.
import json, math, heapq, sys
OSM = json.load(open("rutes/eines/osm.json"))
PES = {"motorway": None, "trunk": 12, "primary": 8, "secondary": 3, "tertiary": 1.4, "unclassified": 1.1,
       "residential": 1, "living_street": 1, "pedestrian": 1, "service": 1.1, "track": 1, "path": 1,
       "footway": 1, "bridleway": 1, "steps": 1.5, "cycleway": 1.2,
       "trunk_link": 12, "primary_link": 8, "secondary_link": 3, "tertiary_link": 1.4, "road": 1.2}
def dist(a, b):
    R = 6371000; la1, la2 = math.radians(a[0]), math.radians(b[0])
    dl = la2 - la1; dg = math.radians(b[1] - a[1])
    h = math.sin(dl/2)**2 + math.cos(la1)*math.cos(la2)*math.sin(dg/2)**2
    return 2*R*math.asin(math.sqrt(h))
G = {}; NODES = {}
for e in OSM["elements"]:
    t = e.get("tags", {}); hw = t.get("highway")
    if e["type"] != "way" or hw not in PES or PES[hw] is None or t.get("access") == "private" and hw not in ("track", "path"):
        continue
    f = PES[hw]
    g = e["geometry"]; ns = e["nodes"]
    for i in range(len(ns)-1):
        a, b = ns[i], ns[i+1]; pa, pb = (g[i]["lat"], g[i]["lon"]), (g[i+1]["lat"], g[i+1]["lon"])
        NODES[a] = pa; NODES[b] = pb; d = dist(pa, pb)
        G.setdefault(a, []).append((b, d*f, d)); G.setdefault(b, []).append((a, d*f, d))
def proper(p, evita=()):
    return min((n for n in NODES if n not in evita), key=lambda n: dist(p, NODES[n]))
def cami(a, b):
    q = [(0, a)]; prev = {a: None}; best = {a: 0}
    while q:
        c, u = heapq.heappop(q)
        if u == b: break
        if c > best[u]: continue
        for v, w, _ in G.get(u, []):
            if c + w < best.get(v, 1e18):
                best[v] = c + w; prev[v] = u; heapq.heappush(q, (c + w, v))
    out = []; u = b
    while u is not None: out.append(u); u = prev[u]
    return out[::-1]
def traca(pas):
    linia = []
    nodes = [proper(p) for p in pas]
    for a, b in zip(nodes, nodes[1:]):
        seg = cami(a, b)
        linia += seg if not linia else seg[1:]
    coords = [NODES[n] for n in linia]
    km = sum(dist(a, b) for a, b in zip(coords, coords[1:])) / 1000
    return coords, km
def gpx(cfg):
    from xml.sax.saxutils import escape as e
    w = "".join(f'<wpt lat="{p["lat"]}" lon="{p["lon"]}"><name>{p["n"]}. {e(p["nom"])}</name></wpt>\n' for p in cfg["punts"])
    t = "".join(f'<trkpt lat="{a}" lon="{b}"/>' for a, b in cfg["traçat"])
    nom = e(f'Les rutes de La Palanca ({cfg["n"]}) - {cfg["titol"]}')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="La TdG" xmlns="http://www.topografix.com/GPX/1/1">\n'
            f'<metadata><name>{nom}</name><desc>Font: Les rutes de La Palanca, butlletí de l\'Ajuntament de Cruïlles, Monells i Sant Sadurní de l\'Heura. Traçat: La TdG sobre OpenStreetMap.</desc></metadata>\n'
            f'{w}<trk><name>{nom}</name><trkseg>{t}</trkseg></trk>\n</gpx>\n')
if __name__ == "__main__":
    # Ús: python rutes/eines/traca.py N  → llegeix rutes/eines/ruta-N.font.json i desa rutes/dades/ruta-N.json i els .gpx
    # 20.12.2026: una ruta pot tenir "variants" (p. ex. a peu / amb vehicle), cadascuna amb els seus punts de pas.
    n = sys.argv[1]
    cfg = json.load(open(f"rutes/eines/ruta-{n}.font.json"))
    variants = cfg.get("variants") or [{"id": "", "pas": cfg.pop("pas")}]
    tots = []
    for v in variants:
        coords, km = traca([tuple(p) for p in v.pop("pas")])
        v["traçat"] = [[round(a, 6), round(b, 6)] for a, b in coords]; v["km"] = round(km, 1)
        v["gpx"] = f"ruta-{n}{'-' + v['id'] if v['id'] else ''}.gpx"
        tots += coords
    for p in cfg["punts"]:
        if not p["exacte"]:  # els punts aproximats es posen damunt del traçat
            a = min(tots, key=lambda c: dist(c, (p["lat"], p["lon"])))
            p["lat"], p["lon"] = round(a[0], 6), round(a[1], 6)
        p["foto"] = f"fotos/{n}/{p['n']:02d}.jpg"
    if cfg.get("variants"):
        cfg["variants"] = variants
    else:
        cfg["traçat"], cfg["km"], cfg["gpx"] = variants[0]["traçat"], variants[0]["km"], variants[0]["gpx"]
    json.dump(cfg, open(f"rutes/dades/ruta-{n}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    for v in variants:
        c = dict(cfg, traçat=v["traçat"], titol=cfg["titol"] + (f" ({v['nom']})" if v.get("nom") else ""))
        open(f"rutes/dades/{v['gpx']}", "w").write(gpx(c))
    lluny = [(p["n"], round(min(dist(c, (p["lat"], p["lon"])) for c in tots))) for p in cfg["punts"]]
    print(f"ruta {n}:", [v["km"] for v in variants], "km; distància dels punts al traçat (m):", lluny)
