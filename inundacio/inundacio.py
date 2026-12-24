# =============================================================================
# ZONES INUNDABLES DEL BAIX EMPORDÀ — La TdG · 24.12.2026
# Mapes de perillositat i risc d'inundació de l'ACA (3r cicle). Cada tram de risc
# és un PDF (QGIS) amb coordenades; tots els que es passen s'uneixen en un sol mapa
# (els noms, a TRAMS). D'aquí en surten:
#   inundacio/t10.png, t100.png, t500.png  fondària per a cada període de retorn
#                                          (Web Mercator, fons transparent)
#   dades/inundacio.json                   límits, punts sensibles i encreuament
#                                          amb els edificis del Cadastre
# Es llança A MÀ i només quan l'ACA canvia els mapes (p. ex. en aprovar-los):
#   pip install pikepdf pillow numpy pyproj shapely
#   python inundacio/inundacio.py Perillositat_risc_ES100100_110.pdf Perillositat_risc_ES100100_120.pdf ...
# (sempre TOTS els trams: el mapa es torna a fer sencer)
# Els PDF (uns 250 MB cada un) no es pugen al repositori.
# Als PNG: 0, fora dels mapes; 1-3, fondària; 4, dins d'un mapa però sense inundar.
# Un edifici compta quan la meitat o més de la planta és dins de la zona inundable.
# =============================================================================
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pikepdf
import shapely
from pikepdf import PdfImage
from PIL import Image
from pyproj import Transformer
from shapely.geometry import shape

ARREL = Path(__file__).resolve().parent.parent
OBERTES = ARREL.parent / "redaccio" / "dades" / "obertes.json"     # escoles (opcional)
PERIODES = ["10", "100", "500"]
PAG_FONDARIA = {"10": 0, "100": 1, "500": 2}
PAG_POBLACIO = {"10": 5, "100": 6, "500": 7}
PAG_PUNTS = {"10": 11, "100": 12, "500": 13}
COLORS = np.array([[255, 242, 0], [255, 165, 0], [227, 26, 28]])   # fins a 0,40 m · 0,40-1 m · més d'1 m
MUNICIPIS = ["17022", "17902", "17057", "17901", "17205"]
# La capa de l'ACA queda uns 7 m al sud dels edificis del Cadastre (comprovat a
# la Bisbal, Corçà, Forallac i Ullastret, 24.12.2026): es corregeix aquí. És un
# desplaçament del paper: als mapes de més detall és proporcionalment més petit.
CORRECCIO_NORD, CORRECCIO_PUNTS = 7.0, 4.5      # metres als mapes 1:50.000
TRAMS = {
    "ES100100_110": "el Daró, de la Bisbal d'Empordà al Ter",
    "ES100100_120": "el Ter, de Verges al mar",
    "ES100618_010": "les rieres de l'Aubi, de Bell-lloc i de Belitrà, a Palamós i Calonge i Sant Antoni",
    "ES100618_020": "la riera dels Molins i el Rifred, a Calonge i Sant Antoni",
    "ES100618_030": "la riera de Fenals, a Platja d'Aro",
    "ES100618_035": "el Ridaura, de Santa Cristina d'Aro a Platja d'Aro",
    "ES100618_040": "les rieres de Sant Feliu de Guíxols",
}
PAS = 8.0                           # metres Web Mercator per píxel (uns 6 m sobre el terreny)
ESCALA = 0.36                       # punts de PDF per unitat de dibuix de QGIS (200 ppp)
A_UTM = Transformer.from_crs(4326, 25831, always_xy=True)
A_GEO = Transformer.from_crs(25831, 4326, always_xy=True)
MERC_UTM = Transformer.from_crs(3857, 25831, always_xy=True)
UTM_MERC = Transformer.from_crs(25831, 3857, always_xy=True)


def contingut(pag):
    c = pag.Contents
    return b"\n".join(x.read_bytes() for x in c) if isinstance(c, pikepdf.Array) else c.read_bytes()


def capes_grans(pag, clau):
    """Imatges a tot el mapa amb la seva màscara, en l'ordre del nom."""
    res = []
    for nom, o in pag.Resources.XObject.items():
        if o.get("/Subtype") == "/Image" and o.Width > 1900 and clau in o:
            res.append((int(re.sub(r"\D", "", nom)), o))
    return [o for _, o in sorted(res, key=lambda x: x[0])]


class Mapa:
    def __init__(self, pdf):
        self.pdf = pdf
        p = pdf.pages[0]
        g = [float(v) for v in p.VP[0].Measure.GPTS]
        dalt = np.array(A_UTM.transform(g[1], g[0]))
        baix = np.array(A_UTM.transform(g[3], g[2]))
        dreta = np.array(A_UTM.transform(g[7], g[6]))
        caixa = [float(v) for v in p.VP[0].BBox]
        self.x0, self.y0 = dalt
        self.mx = (dreta[0] - dalt[0]) / caixa[2]
        self.my = (baix[1] - dalt[1]) / caixa[3]
        # Posició del marc del mapa: la de la capa de població, que porta la translació escrita
        b = contingut(pdf.pages[PAG_POBLACIO["100"]])
        s, _, _, _, ox, oy = [float(v) for v in re.search(rb"(1\.000\d+) (0) (0) (1\.000\d+) (15\d\.\d+) (6\d\.\d+)\s+cm", b).groups()]
        self.s, self.ox, self.oy = s, ox, oy
        self.escala = round(self.mx / 0.0254 * 72 / 100) * 100      # 1:50.000, 1:25.000, 1:10.000, 1:5.000
        self.nord, self.nord_punts = CORRECCIO_NORD * self.escala / 50000, CORRECCIO_PUNTS * self.escala / 50000

    def a_pixel(self, x, y):
        X = (np.asarray(x) - self.x0) / self.mx / ESCALA
        Y = (np.asarray(y) - self.nord - self.y0) / self.my / ESCALA
        return (Y - self.oy) / self.s, (X - self.ox) / self.s

    def a_utm(self, fila, col):
        return (self.x0 + self.mx * (self.ox + self.s * col) * ESCALA,
                self.y0 + self.my * (self.oy + self.s * fila) * ESCALA + self.nord)

    def fondaria(self, t):
        # Pot haver-hi més d'una capa; només compten les que tenen els colors de la llegenda.
        res = 0
        for o in capes_grans(self.pdf.pages[PAG_FONDARIA[t]], "/Mask"):
            rgb = np.array(PdfImage(o).as_pil_image().convert("RGB")).astype(int)
            aigua = np.array(PdfImage(o.Mask).as_pil_image().convert("L")) < 128
            d = ((rgb[..., None, :] - COLORS) ** 2).sum(-1)
            propi = aigua.any() and float((d.min(-1)[aigua] < 5000).mean()) > .5
            print("  capa de fondària", t, int(aigua.sum()), "píxels", "" if propi else "· DESCARTADA (altres colors)")
            if propi:
                res = np.maximum(res, np.where(aigua, d.argmin(-1) + 1, 0))
        return res.astype("uint8")

    def zona(self, t):
        """Zona inundable sencera (la de la capa de població, que també pinta els edificis)."""
        o = capes_grans(self.pdf.pages[PAG_POBLACIO[t]], "/SMask")[-1]
        return np.array(PdfImage(o.SMask).as_pil_image().convert("L")) > 127

    def punts(self):
        """Punts d'especial importància. El tipus el diu la icona, en l'ordre de la llegenda."""
        res = {}
        for t in PERIODES:
            pag = self.pdf.pages[PAG_PUNTS[t]]
            b, icones, llegenda = contingut(pag), [], {}
            for m in re.finditer(rb"/(Im\d+)\s+Do\b", b):
                if pag.Resources.XObject["/" + m[1].decode()].Width != 31:
                    continue
                q = re.findall(rb"1\.000\d+ 0 0 1\.000\d+ ([\d.]+) ([\d.]+)\s+cm", b[max(0, m.start() - 600):m.start()])
                if not q:
                    continue
                x, y = float(q[-1][0]), float(q[-1][1])
                if x > 2450:
                    llegenda[m[1]] = y
                else:
                    icones.append((m[1], x, y))
            tipus = dict(zip(sorted(llegenda, key=llegenda.get), ["emissions", "edar", "patrimoni", "proteccio"]))
            for im, x, y in icones:
                X = self.x0 + self.mx * x * ESCALA
                Y = self.y0 + self.my * y * ESCALA + self.nord_punts
                res.setdefault((tipus[im], round(X), round(Y)), []).append(t)
        surt = []
        for (k, X, Y), ts in sorted(res.items()):
            lon, lat = A_GEO.transform(X, Y)
            surt.append({"tipus": k, "lat": round(lat, 5), "lon": round(lon, 5), "periodes": ts})
        return surt


def caixa_mercator(mapes, forma):
    h, w = forma
    q = [UTM_MERC.transform(*m.a_utm(f, c)) for m in mapes for f, c in ((0, 0), (0, w), (h, 0), (h, w))]
    x0, y1 = min(p[0] for p in q), max(p[1] for p in q)
    return x0, y1, int((max(p[0] for p in q) - x0) / PAS), int((y1 - min(p[1] for p in q)) / PAS)


def finestra(m, forma, caixa):
    """El tros del mapa comú que toca a un tram i, per a 9 punts de cada píxel, d'on es llegeixen."""
    if not hasattr(m, "tros"):
        x0, y1, ample, alt = caixa
        h, w = forma
        q = [UTM_MERC.transform(*m.a_utm(f, c)) for f, c in ((0, 0), (0, w), (h, 0), (h, w))]
        c0 = max(0, int((min(p[0] for p in q) - x0) / PAS) - 1)
        c1 = min(ample, int((max(p[0] for p in q) - x0) / PAS) + 2)
        f0 = max(0, int((y1 - max(p[1] for p in q)) / PAS) - 1)
        f1 = min(alt, int((y1 - min(p[1] for p in q)) / PAS) + 2)
        llocs = []
        for dy in (1 / 6, 1 / 2, 5 / 6):
            for dx in (1 / 6, 1 / 2, 5 / 6):
                X, Y = np.meshgrid(x0 + (np.arange(c0, c1) + dx) * PAS, y1 - (np.arange(f0, f1) + dy) * PAS)
                f, c = m.a_pixel(*MERC_UTM.transform(X, Y))
                llocs.append((np.floor(f).astype("int32"), np.floor(c).astype("int32")))
        m.tros = (slice(f0, f1), slice(c0, c1)), llocs
    return m.tros


def png_mercator(mapes, fondaries, caixa, fitxer):
    """Uneix els mapes: on se n'encavalquen dos, mana el de més detall. De cada píxel
    es miren 9 punts, perquè les rieres estretes no quedin trencades."""
    _, _, ample, alt = caixa
    aigua, cobert = np.zeros((alt, ample), "uint8"), np.zeros((alt, ample), bool)
    for m, classes in sorted(zip(mapes, fondaries), key=lambda q: -q[0].escala):
        tros, llocs = finestra(m, classes.shape, caixa)
        lectures = [llegir(classes, f, c) for f, c in llocs]
        dins = np.logical_and.reduce([d for _, d in lectures])
        n = np.stack([sum((v == k).astype("uint8") for v, _ in lectures) for k in (1, 2, 3)])
        v = np.where(n.sum(0) >= 3, n.argmax(0) + 1, 0).astype("uint8")
        abans = aigua[tros]
        comuns = dins & cobert[tros] & ((abans > 0) | (v > 0))
        if comuns.any():
            print("  encaix 1:%d amb els anteriors: %.0f %% de l'aigua coincideix" % (m.escala, 100 * float(((v > 0) & (abans > 0))[comuns].mean())))
        aigua[tros] = np.where(dins, v, abans)
        cobert[tros] |= dins
    im = Image.fromarray(np.where(aigua > 0, aigua, np.where(cobert, 4, 0)).astype("uint8"), "P")
    im.putpalette([0, 0, 0] + COLORS.flatten().tolist() + [0, 0, 0])
    im.save(fitxer, transparency=bytes([0, 255, 255, 255, 0]), optimize=True)


def ajunta_punts(llistes):
    """Un punt que surt a dos mapes (a menys de 15 m i del mateix tipus) només compta un cop."""
    res = []
    for p in (p for ll in llistes for p in ll):
        x, y = A_UTM.transform(p["lon"], p["lat"])
        igual = next((q for q in res if q["tipus"] == p["tipus"] and np.hypot(q["x"] - x, q["y"] - y) < 15), None)
        if igual:
            igual["periodes"] = [t for t in PERIODES if t in igual["periodes"] or t in p["periodes"]]
        else:
            res.append({**p, "x": x, "y": y})
    return [{k: v for k, v in p.items() if k not in "xy"} for p in res]


def mostra(g):
    x0, y0, x1, y1 = g.bounds
    X, Y = np.meshgrid(np.linspace(x0, x1, max(1, int((x1 - x0) / 2)) + 2)[1:-1],
                       np.linspace(y0, y1, max(1, int((y1 - y0) / 2)) + 2)[1:-1])
    X, Y = X.ravel(), Y.ravel()
    ok = shapely.contains_xy(g, X, Y)
    if not ok.any():
        p = g.representative_point()
        return np.array([p.x]), np.array([p.y])
    return X[ok], Y[ok]


def llegir(capa, f, c):
    f, c = np.floor(f).astype(int), np.floor(c).astype(int)
    dins = (f >= 0) & (f < capa.shape[0]) & (c >= 0) & (c < capa.shape[1])
    v = np.zeros(f.shape, capa.dtype)
    v[dins] = capa[f[dins], c[dins]]
    return v, dins


def edificis(mapes, fond, zones):
    noms = json.loads((ARREL / "dades" / "edificis.json").read_text(encoding="utf-8"))["municipis"]
    res = {}
    for codi in MUNICIPIS:
        fs = json.loads((ARREL / "dades" / "edificis" / f"{codi}.geojson").read_text(encoding="utf-8"))["features"]
        r = {"nom": noms[codi]["nom"], "edificis": len(fs), "coberts": 0, "periodes":
             {t: {"edificis": 0, "habitatges": 0, "mesUnMetre": 0, "usos": {}} for t in PERIODES}}
        for e in fs:
            g = shapely.transform(shape(e["geometry"]), lambda a: np.column_stack(A_UTM.transform(a[:, 0], a[:, 1]))).buffer(0)
            punts, p = mostra(g), e["properties"]
            x0, y0, x1, y1 = g.bounds
            cobert, part, metre = False, dict.fromkeys(PERIODES, 0.0), dict.fromkeys(PERIODES, False)
            for m, fo, zo in zip(mapes, fond, zones):
                f, c = m.a_pixel(*punts)
                if not llegir(zo["10"], f, c)[1].any():
                    continue
                cobert = True
                f0, c0 = m.a_pixel(x0 - 7, y1 + 7)
                f1, c1 = m.a_pixel(x1 + 7, y0 - 7)
                for t in PERIODES:
                    part[t] = max(part[t], float(llegir(zo[t], f, c)[0].mean()))
                    vora = fo[t][max(0, int(f0)):max(0, int(f1) + 1), max(0, int(c0)):max(0, int(c1) + 1)]
                    metre[t] |= bool(vora.size and vora.max() == 3)
            r["coberts"] += cobert
            for t in PERIODES:
                if part[t] < .5:
                    continue
                q = r["periodes"][t]
                q["edificis"] += 1
                q["habitatges"] += p.get("hab", 0)
                q["mesUnMetre"] += metre[t]
                us = p.get("us") or "Altres"
                q["usos"][us] = q["usos"].get(us, 0) + 1
        res[codi] = r
    return res


def escoles(mapes, zones):
    """Les coordenades del registre tenen 3 decimals (±50 m): «dins» només si tot el marge és dins."""
    if not OBERTES.exists():
        return []
    res = []
    for e in json.loads(OBERTES.read_text(encoding="utf-8"))["escoles"]["centres"]:
        if e["mun"] not in MUNICIPIS or not e.get("lat"):
            continue
        LO, LA = np.meshgrid(e["lon"] + np.linspace(-.0005, .0005, 9), e["lat"] + np.linspace(-.0005, .0005, 9))
        utm = A_UTM.transform(LO.ravel(), LA.ravel())
        est = {}
        for t in PERIODES:
            part = max(llegir(zo[t], *m.a_pixel(*utm))[0].mean() for m, zo in zip(mapes, zones))
            if part > 0:
                est[t] = "dins" if part == 1 else "vora"
        if est:
            res.append({"nom": e["nom"], "mun": e["mun"], "periodes": est})
    return res


def main():
    trams, mapes, fond, zones = [], [], [], []
    for fitxer in sys.argv[1:]:
        codi = re.search(r"ES\d{6}_\d{3}", Path(fitxer).name).group()
        print(codi, TRAMS[codi])
        m = Mapa(pikepdf.open(fitxer))
        trams.append({"codi": codi, "nom": TRAMS[codi]})
        mapes.append(m)
        fond.append({t: m.fondaria(t) for t in PERIODES})
        zones.append({t: m.zona(t) | (fond[-1][t] > 0) for t in PERIODES})
    carpeta = Path(__file__).resolve().parent
    caixa = caixa_mercator(mapes, fond[0]["10"].shape)
    for t in PERIODES:
        png_mercator(mapes, [f[t] for f in fond], caixa, carpeta / f"t{t}.png")
    x0, y1, ample, alt = caixa
    geo = Transformer.from_crs(3857, 4326, always_xy=True)
    lo0, la0 = geo.transform(x0, y1 - alt * PAS)
    lo1, la1 = geo.transform(x0 + ample * PAS, y1)
    sortida = {
        "generat": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "trams": trams, "dataMapes": "desembre del 2026", "definitiu": False,
        "font": "Agència Catalana de l'Aigua",
        "url": "https://aca.gencat.cat/ca/laca/informacio-publica/projectes-de-disposicions-plans-i-programes/",
        "limits": [[round(la0, 6), round(lo0, 6)], [round(la1, 6), round(lo1, 6)]],
        "imatges": {t: f"inundacio/t{t}.png" for t in PERIODES},
        "punts": ajunta_punts([m.punts() for m in mapes]),
        "municipis": edificis(mapes, fond, zones), "escoles": escoles(mapes, zones),
    }
    (ARREL / "dades" / "inundacio.json").write_text(json.dumps(sortida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for c, m in sortida["municipis"].items():
        print(m["nom"], m["coberts"], "/", m["edificis"], {t: (q["edificis"], q["habitatges"], q["mesUnMetre"]) for t, q in m["periodes"].items()})
    print(sortida["limits"], len(sortida["punts"]), "punts", sortida["escoles"])


if __name__ == "__main__":
    main()
