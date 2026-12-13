# =============================================================================
# CONSISTORIS: FOTOS DELS REGIDORS — La TdG · 13.12.2026
# Busca la foto de cada membre de dades/consistoris.json a la web del seu
# ajuntament (la fitxa de cada regidor, on n'hi ha, o la pàgina del ple) i:
#   * en desa una còpia petita a fotos/consistoris/<municipi>/<nom>.jpg
#   * si la web no deixa baixar-la des de GitHub, apunta l'adreça original
#     (el navegador de qui mira la pàgina sí que la pot carregar)
# El resultat va a dades/consistoris-fotos.json, que La TdG ampliada aparella
# amb cada nom. No toca mai dades/consistoris.json.
# Ullastret i Cruïlles, Monells i Sant Sadurní de l'Heura no publiquen fotos:
# es miren igualment i, si algun dia n'hi posen, sortiran soles.
# Si una web no respon, es mantenen les fotos que ja hi havia.
# =============================================================================
import html
import io
import json
import re
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests
from PIL import Image

import consistoris as C   # mateixa carpeta: baixa(), WEBS, titol_de()

ARREL = Path(__file__).resolve().parent.parent
CONS = ARREL / "dades" / "consistoris.json"
SORTIDA = ARREL / "dades" / "consistoris-fotos.json"
CARPETA = ARREL / "fotos" / "consistoris"
# Imatges que no són retrats
NO_RETRAT = re.compile(r"logo|escut|icon|favicon|banner|header|footer|capcalera|placeholder|default|avatar-|sprite|\.svg|\.gif|\.webp\?", re.I)


def pla(t):
    t = "".join(c for c in unicodedata.normalize("NFD", str(t or "").lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


def mots(n):
    return [w for w in re.split(r"[^a-z0-9ç]+", pla(re.sub(r"\(.*?\)", " ", n)).replace("'", " ").replace("·", " ")) if len(w) > 2]


def mateix_nom(a, b):
    x, y = mots(a), set(mots(b))
    return len([w for w in x if w in y]) >= min(2, len(x), len(y))


def slug(n):
    return "-".join(mots(n)) or "foto"


def imatges(h, base):
    """[(url, alt)] de les <img> d'una pàgina (src, data-src o el més gran del srcset)."""
    out = []
    for tag in re.findall(r"(?is)<img\b[^>]*>", h):
        at = dict((k.lower(), html.unescape(v)) for k, _, v in re.findall(r"([\w\-:]+)\s*=\s*([\"'])(.*?)\2", tag))
        src = at.get("data-src") or at.get("data-lazy-src") or at.get("src") or ""
        ss = at.get("data-srcset") or at.get("srcset") or ""
        if ss:
            parts = [p.strip().split() for p in ss.split(",") if p.strip()]
            parts = [(p[0], int(re.sub(r"\D", "", p[1]) or 0) if len(p) > 1 else 0) for p in parts]
            if parts:
                src = max(parts, key=lambda p: p[1])[0]
        if not src or src.startswith("data:"):
            continue
        u = urljoin(base, src)
        if not NO_RETRAT.search(u):
            out.append((u, at.get("alt", "")))
    return out


def og_image(h, base):
    m = re.search(r"(?is)<meta[^>]+property=[\"']og:image[\"'][^>]*content=[\"']([^\"']+)", h) or \
        re.search(r"(?is)<meta[^>]+content=[\"']([^\"']+)[\"'][^>]*property=[\"']og:image[\"']", h)
    return urljoin(base, html.unescape(m.group(1))) if m else ""


def clau(u):
    """La mateixa imatge en mides diferents (WordPress: foto-300x300.jpg) compta com una."""
    return re.sub(r"-\d+x\d+(?=\.\w+$)", "", u.split("?")[0].lower())


def busca(mun, cfg, membres):
    """{nom del membre: (url de la foto, pàgina)} segons la web de l'ajuntament."""
    url = cfg["url"]
    principal = C.baixa(url)
    pagines = []   # (url, html) de les fitxes
    if cfg.get("fitxes"):
        vistes = []
        for href in re.findall(r"href=[\"']([^\"'#]+)[\"']", principal, re.I):
            u = urljoin(url, html.unescape(href)).rstrip("/")
            if re.match(cfg["fitxes"], u + "/") and u != url.rstrip("/") and u not in vistes:
                vistes.append(u)
        for u in vistes[:60]:
            time.sleep(2)   # algunes webs (Corçà) tallen si es demana massa de pressa (429)
            try:
                pagines.append((u + "/", C.baixa(u + "/")))
            except Exception as e:
                print("  fitxa no llegida:", u, e)
    # Les imatges que surten a més d'una fitxa són del disseny de la web (logos, peus…). La de la
    # pàgina del ple que torna a sortir a la fitxa de la persona sí que és un retrat.
    compte = {}
    for _, h in pagines:
        for k in {clau(u) for u, _ in imatges(h, url)}:
            compte[k] = compte.get(k, 0) + 1
    trobat = {}
    # 1) Fitxa de cada regidor: la imatge destacada (og:image) o la primera pròpia de la pàgina
    for pu, h in pagines:
        nom_web = C.titol_de(h)
        p = next((m for m in membres if nom_web and mateix_nom(nom_web, m)), None)
        if not p:
            print("  fitxa sense membre:", pu, repr(nom_web))
            continue
        og = og_image(h, pu)
        propies = [u for u, _ in imatges(h, pu) if compte.get(clau(u), 0) <= 1]
        foto = og if og and not NO_RETRAT.search(og) and compte.get(clau(og), 0) <= 1 else (propies[0] if propies else "")
        if foto:
            trobat[p] = (foto, pu)
        else:
            print("  fitxa sense foto:", pu)
    # 2) Pàgina del ple: una imatge és d'algú si el nom del fitxer o el text alternatiu el diu
    for u, alt in imatges(principal, url):
        if compte.get(clau(u), 0) > 1:
            continue
        text = pla(re.sub(r"[_\-.]+", " ", u.rsplit("/", 1)[-1]) + " " + alt).replace(" ", "")
        punts = []
        for m in membres:
            ws = mots(m)
            n = sum(1 for w in ws if w in text)
            # un sol cognom val si és prou llarg i només el té aquesta persona
            sol = any(w in text and len(w) >= 5 and not any(w in mots(o) for o in membres if o != m) for w in ws[1:])
            if n >= 2 or sol:
                punts.append((n, m))
        punts.sort(reverse=True)
        if punts and (len(punts) == 1 or punts[0][0] > punts[1][0]) and punts[0][1] not in trobat:
            trobat[punts[0][1]] = (u, url)
    return trobat


CAIGUTS = set()   # webs que en aquesta passada no deixen baixar res: no s'hi torna a provar


def copia_local(mun, nom, origen):
    """Baixa la foto i en desa una còpia petita. Torna el camí o '' si no s'ha pogut."""
    host = re.sub(r"^https?://([^/]+).*", r"\1", origen)
    if host in CAIGUTS:
        return ""
    try:
        time.sleep(1)
        r = requests.get(origen, headers=C.CAP, timeout=15)
        r.raise_for_status()
        im = Image.open(io.BytesIO(r.content))
        im = im.convert("RGB")
        im.thumbnail((400, 480))
        if min(im.size) < 60:
            return ""
        desti = CARPETA / mun / (slug(nom) + ".jpg")
        desti.parent.mkdir(parents=True, exist_ok=True)
        im.save(desti, "JPEG", quality=84)
        return desti.relative_to(ARREL).as_posix()
    except Exception as e:
        if isinstance(e, requests.RequestException) and not (getattr(e, "response", None) is not None and e.response.status_code == 404):
            CAIGUTS.add(host)   # la web talla o no respon (un 404 només vol dir que aquesta foto ja no hi és)
        print("  no s'ha pogut baixar", origen, "→", e, "(es farà servir l'adreça original)")
        return ""


def main():
    cons = json.loads(CONS.read_text(encoding="utf-8")).get("municipis", {})
    anterior = {}
    if SORTIDA.exists():
        try:
            anterior = json.loads(SORTIDA.read_text(encoding="utf-8")).get("municipis", {})
        except Exception:
            pass
    nou = {}
    for mun, cfg in C.WEBS.items():
        membres = [p["nom"] for p in (cons.get(mun) or {}).get("membres", []) if p.get("nom")]
        vell = anterior.get(mun, {})
        host = re.sub(r"^https?://([^/]+).*", r"\1", cfg["url"])
        try:
            if host in CAIGUTS:
                raise RuntimeError("la web no respon")
            trobat = busca(mun, cfg, membres)
            print(mun, "→", len(trobat), "fotos a la web")
        except Exception as e:
            print(mun, "ERROR:", e, "→ es mantenen les fotos que hi havia")
            CAIGUTS.add(host)
            trobat = {}
        fotos = {}
        for nom in membres:
            # el que ja hi havia (també el que s'hi hagi posat a mà) es manté si la web no diu res de nou
            ant = vell.get(nom) or next((v for k, v in vell.items() if mateix_nom(k, nom)), None)
            if nom in trobat:
                origen, pagina = trobat[nom]
            elif ant:
                origen, pagina = ant.get("origen", ""), ant.get("pagina", "")
            else:
                continue
            if not origen:
                continue
            local = ant.get("foto", "") if ant and ant.get("origen") == origen else ""
            if not (local and not local.startswith("http") and (ARREL / local).exists()):
                local = copia_local(mun, nom, origen)
            fotos[nom] = {"foto": local or origen, "origen": origen, "pagina": pagina}
        # Fotos de gent que encara no és al consistori de La TdG (p. ex. un regidor nou que la web
        # ja té): es guarden, perquè surtin tan bon punt s'afegeixi a mà.
        for k, v in vell.items():
            if k not in fotos and not any(mateix_nom(k, n) for n in membres):
                fotos[k] = v
        if fotos:
            nou[mun] = fotos
    # Fotos locals que ja no fan servir ningú
    usades = {v["foto"] for f in nou.values() for v in f.values()}
    if CARPETA.exists():
        for f in CARPETA.rglob("*.jpg"):
            if f.relative_to(ARREL).as_posix() not in usades:
                f.unlink()
    if nou == anterior:
        print("Sense canvis a les fotos.")
        return
    SORTIDA.write_text(json.dumps({"generat": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                   "nota": "Fotos dels membres de cada consistori, preses de les webs dels ajuntaments. "
                                           "«foto» és la còpia de La TdG o, si no s'ha pogut baixar, l'adreça original.",
                                   "municipis": nou}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
