# =============================================================================
# ZONES INUNDABLES DEL DARÓ — La TdG · 24.12.2026
# Mapes de perillositat i risc d'inundació de l'ACA (3r cicle), tram de risc
# ES100100_110: el Daró de la Bisbal d'Empordà al Ter. L'ACA els publica en PDF
# (QGIS) amb coordenades; d'aquí en surten:
#   inundacio/t10.png, t100.png, t500.png  fondària per a cada període de retorn
#                                          (Web Mercator, fons transparent)
#   dades/inundacio.json                   límits, punts sensibles i encreuament
#                                          amb els edificis del Cadastre
# Es llança A MÀ i només quan l'ACA canvia els mapes (p. ex. en aprovar-los):
#   pip install pikepdf pillow numpy pyproj shapely
#   python inundacio/inundacio.py Perillositat_risc_ES100100_110.pdf
# El PDF (250 MB) no es puja al repositori.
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
# la Bisbal, Corçà, Forallac i Ullastret, 24.12.2026): es corregeix aquí.
CORRECCIO_NORD, CORRECCIO_PUNTS = 7.0, 4.5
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

    def a_pixel(self, x, y):
        X = (np.asarray(x) - self.x0) / self.mx / ESCALA
        Y = (np.asarray(y) - CORRECCIO_NORD - self.y0) / self.my / ESCALA
        return (Y - self.oy) / self.s, (X - self.ox) / self.s

    def a_utm(self, fila, col):
        return (self.x0 + self.mx * (self.ox + self.s * col) * ESCALA,
                self.y0 + self.my * (self.oy + self.s * fila) * ESCALA + CORRECCIO_NORD)

    def fondaria(self, t):
        o = capes_grans(self.pdf.pages[PAG_FONDARIA[t]], "/Mask")[-1]
        rgb = np.array(PdfImage(o).as_pil_image().convert("RGB")).astype(int)
        aigua = np.array(PdfImage(o.Mask).as_pil_image().convert("L")) < 128
        classe = ((rgb[..., None, :] - COLORS) ** 2).sum(-1).argmin(-1) + 1
        return np.where(aigua, classe, 0).astype("uint8")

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
                Y = self.y0 + self.my * y * ESCALA + CORRECCIO_PUNTS
                res.setdefault((tipus[im], round(X), round(Y)), []).append(t)
        surt = []
        for (k, X, Y), ts in sorted(res.items()):
            lon, lat = A_GEO.transform(X, Y)
            surt.append({"tipus": k, "lat": round(lat, 5), "lon": round(lon, 5), "periodes": ts})
        return surt


def png_mercator(mapa, classes, fitxer):
    h, w = classes.shape
    xs, ys = zip(*[UTM_MERC.transform(*mapa.a_utm(f, c)) for f, c in ((0, 0), (0, w), (h, 0), (h, w))])
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    pas = 8.0                                     # uns 6 m sobre el terreny
    ample, alt = int((x1 - x0) / pas), int((y1 - y0) / pas)
    X, Y = np.meshgrid(x0 + (np.arange(ample) + .5) * pas, y1 - (np.arange(alt) + .5) * pas)
    f, c = mapa.a_pixel(*MERC_UTM.transform(X, Y))
    f, c = np.floor(f).astype(int), np.floor(c).astype(int)
    dins = (f >= 0) & (f < h) & (c >= 0) & (c < w)
    out = np.zeros((alt, ample), "uint8")
    out[dins] = classes[f[dins], c[dins]]
    im = Image.fromarray(out, "P")
    im.putpalette([0, 0, 0] + COLORS.flatten().tolist())
    im.save(fitxer, transparency=0, optimize=True)
    geo = Transformer.from_crs(3857, 4326, always_xy=True)
    lo0, la0 = geo.transform(x0, y1 - alt * pas)
    lo1, la1 = geo.transform(x0 + ample * pas, y1)
    return [[round(la0, 6), round(lo0, 6)], [round(la1, 6), round(lo1, 6)]]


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


def edificis(mapa, fond, zones):
    noms = json.loads((ARREL / "dades" / "edificis.json").read_text(encoding="utf-8"))["municipis"]
    res = {}
    for codi in MUNICIPIS:
        fs = json.loads((ARREL / "dades" / "edificis" / f"{codi}.geojson").read_text(encoding="utf-8"))["features"]
        r = {"nom": noms[codi]["nom"], "edificis": len(fs), "coberts": 0, "periodes":
             {t: {"edificis": 0, "habitatges": 0, "mesUnMetre": 0, "usos": {}} for t in PERIODES}}
        for e in fs:
            g = shapely.transform(shape(e["geometry"]), lambda a: np.column_stack(A_UTM.transform(a[:, 0], a[:, 1]))).buffer(0)
            f, c = mapa.a_pixel(*mostra(g))
            r["coberts"] += bool(llegir(zones["10"], f, c)[1].any())
            x0, y0, x1, y1 = g.bounds
            f0, c0 = mapa.a_pixel(x0 - 7, y1 + 7)
            f1, c1 = mapa.a_pixel(x1 + 7, y0 - 7)
            for t in PERIODES:
                if llegir(zones[t], f, c)[0].mean() < .5:
                    continue
                q, p = r["periodes"][t], e["properties"]
                q["edificis"] += 1
                q["habitatges"] += p.get("hab", 0)
                vora = fond[t][max(0, int(f0)):max(0, int(f1) + 1), max(0, int(c0)):max(0, int(c1) + 1)]
                q["mesUnMetre"] += bool(vora.size and vora.max() == 3)
                us = p.get("us") or "Altres"
                q["usos"][us] = q["usos"].get(us, 0) + 1
        res[codi] = r
    return res


def escoles(mapa, zones):
    """Les coordenades del registre tenen 3 decimals (±50 m): «dins» només si tot el marge és dins."""
    if not OBERTES.exists():
        return []
    res = []
    for e in json.loads(OBERTES.read_text(encoding="utf-8"))["escoles"]["centres"]:
        if e["mun"] not in MUNICIPIS or not e.get("lat"):
            continue
        LO, LA = np.meshgrid(e["lon"] + np.linspace(-.0005, .0005, 9), e["lat"] + np.linspace(-.0005, .0005, 9))
        f, c = mapa.a_pixel(*A_UTM.transform(LO.ravel(), LA.ravel()))
        est = {}
        for t in PERIODES:
            part = llegir(zones[t], f, c)[0].mean()
            if part > 0:
                est[t] = "dins" if part == 1 else "vora"
        if est:
            res.append({"nom": e["nom"], "mun": e["mun"], "periodes": est})
    return res


def main():
    pdf = pikepdf.open(sys.argv[1])
    mapa = Mapa(pdf)
    fond = {t: mapa.fondaria(t) for t in PERIODES}
    zones = {t: mapa.zona(t) | (fond[t] > 0) for t in PERIODES}
    carpeta = Path(__file__).resolve().parent
    for t in PERIODES:
        limits = png_mercator(mapa, fond[t], carpeta / f"t{t}.png")
    sortida = {
        "generat": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "tram": "ES100100_110", "dataMapes": "desembre del 2026", "definitiu": False,
        "font": "Agència Catalana de l'Aigua",
        "url": "https://aca.gencat.cat/ca/laca/informacio-publica/projectes-de-disposicions-plans-i-programes/",
        "limits": limits, "imatges": {t: f"inundacio/t{t}.png" for t in PERIODES},
        "punts": mapa.punts(), "municipis": edificis(mapa, fond, zones), "escoles": escoles(mapa, zones),
    }
    (ARREL / "dades" / "inundacio.json").write_text(json.dumps(sortida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for c, m in sortida["municipis"].items():
        print(m["nom"], m["coberts"], "/", m["edificis"], {t: (q["edificis"], q["habitatges"], q["mesUnMetre"]) for t, q in m["periodes"].items()})
    print(limits, len(sortida["punts"]), "punts", sortida["escoles"])


if __name__ == "__main__":
    main()
