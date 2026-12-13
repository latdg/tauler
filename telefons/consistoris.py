# =============================================================================
# CONSISTORIS: QUÈ DIUEN LES WEBS DELS AJUNTAMENTS — La TdG · 13.12.2026
# Llegeix cada dia la pàgina de la composició del ple de cada ajuntament (i les
# fitxes de cada regidor, on n'hi ha) i desa a dades/consistoris-webs.json:
#   * correus: les adreces que hi surten (mailto i text, també les protegides
#     de Cloudflare)
#   * noms: els noms que s'hi poden llegir amb seguretat (títol de cada fitxa,
#     «Sr./Sra. …»)
#   * paraules: totes les paraules de la pàgina, per saber si un nom hi surt
# No toca mai dades/consistoris.json (el que s'edita a mà a telefons/): l'editor
# compara les dues coses i avisa de les diferències perquè l'Ignasi decideixi.
# Si una web no respon, es manté el que se n'havia llegit l'última vegada.
# =============================================================================
import html
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests

ARREL = Path(__file__).resolve().parent.parent
SORTIDA = ARREL / "dades" / "consistoris-webs.json"
CAP = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 LaTdG-tauler",
       "Accept-Language": "ca,es;q=0.8"}
WEBS = {
    "17022": {"url": "https://labisbal.cat/ajuntament/regidors/",
              "fitxes": r"^https?://(?:www\.)?labisbal\.cat/regidor/[a-z0-9\-]+/?$"},
    "17902": {"url": "https://forallac.cat/organigrama/"},
    "17057": {"url": "https://corca.cat/ajuntament/consistori-municipal/",
              "fitxes": r"^https?://(?:www\.)?corca\.cat/ajuntament/consistori-municipal/[a-z0-9\-]+/?$"},
    "17901": {"url": "https://www.cmss.cat/ca/ajuntament/el-ple/"},
    "17205": {"url": "https://ullastret.cat/882-2/grups-municipals/"},
}
# Adreces generals de l'ajuntament, que no són de cap regidor
GENERALS = {"info", "ajuntament", "registre", "secretaria", "dpd", "rgpd", "webmaster", "web", "protecciodades", "lopd"}


def pla(t):
    t = "".join(c for c in unicodedata.normalize("NFD", str(t or "").lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


LECTOR = "https://latdg-lector.ignasicorney.workers.dev/"   # Worker de Cloudflare de La TdG (ja hi té els cinc ajuntaments)


def baixa(url):
    # Algunes webs (la Bisbal, Forallac) tallen la connexió a GitHub: llavors es llegeixen
    # a través del Worker latdg-lector, com fan els bots.
    try:
        r = requests.get(url, headers=CAP, timeout=40)
        r.raise_for_status()
    except Exception as e:
        print("  directament no:", url, e, "→ Worker latdg-lector")
        r = requests.get(LECTOR, params={"url": url}, timeout=60)
        r.raise_for_status()
    r.encoding = r.apparent_encoding if not r.encoding or r.encoding.lower() == "iso-8859-1" else r.encoding
    return r.text


def cfemail(h):
    """Adreces amagades per Cloudflare (data-cfemail / #email-protection-…)."""
    out = []
    for codi in re.findall(r'data-cfemail="([0-9a-fA-F]+)"', h) + re.findall(r"email-protection#([0-9a-fA-F]+)", h):
        try:
            k = int(codi[:2], 16)
            out.append("".join(chr(int(codi[i:i + 2], 16) ^ k) for i in range(2, len(codi), 2)))
        except ValueError:
            pass
    return out


def text_de(h):
    h = re.sub(r"(?is)<(script|style|noscript|svg)\b.*?</\1>", " ", h)
    h = re.sub(r"(?s)<!--.*?-->", " ", h)
    h = re.sub(r"(?i)<br\s*/?>|</(p|div|li|h\d|td|tr|span|a)>", "\n", h)
    return html.unescape(re.sub(r"<[^>]+>", " ", h))


def correus_de(h, domini):
    brut = re.findall(r"mailto:([^\"'?>\s]+)", h, re.I) + cfemail(h)
    brut += re.findall(r"[A-Za-z0-9._%+\-]+@" + re.escape(domini), text_de(h))
    out = []
    for c in brut:
        c = html.unescape(requests.utils.unquote(c)).strip().strip(".,;:").lower()
        if re.fullmatch(r"[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}", c) and c.split("@")[0] not in GENERALS and c not in out:
            out.append(c)
    return out


def titol_de(h):
    m = re.search(r"(?is)<h1\b[^>]*>(.*?)</h1>", h) or re.search(r"(?is)<title>(.*?)</title>", h)
    if not m:
        return ""
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", m.group(1)))).strip()
    return re.split(r"\s[–|\-]\s", t)[0].strip()


def llegeix(cfg):
    url = cfg["url"]
    domini = re.sub(r"^www\.", "", re.match(r"https?://([^/]+)", url).group(1))
    pagines = [baixa(url)]
    noms = []
    if cfg.get("fitxes"):
        vistes = []
        for href in re.findall(r"href=[\"']([^\"'#]+)[\"']", pagines[0], re.I):
            u = urljoin(url, html.unescape(href))
            if re.match(cfg["fitxes"], u) and u.rstrip("/") != url.rstrip("/") and u.rstrip("/") not in vistes:
                vistes.append(u.rstrip("/"))
        for u in vistes[:60]:
            try:
                h = baixa(u + "/")
            except Exception as e:
                print("  fitxa no llegida:", u, e)
                continue
            pagines.append(h)
            t = titol_de(h)
            if t and len(t.split()) >= 2:
                noms.append({"nom": t, "correus": correus_de(h, domini), "url": u + "/"})
    text = "\n".join(text_de(h) for h in pagines)
    for m in re.finditer(r"\bSra?\.\s+((?:[A-ZÀ-ÖØ-Þ][\w'’À-ÿ\-]+\s+){1,4}[A-ZÀ-ÖØ-Þ][\w'’À-ÿ\-]+)", text):
        n = re.sub(r"\s+", " ", m.group(1)).strip()
        if not any(pla(n) == pla(x["nom"]) for x in noms):
            noms.append({"nom": n, "correus": [], "url": url})
    correus = []
    for h in pagines:
        correus += [c for c in correus_de(h, domini) if c not in correus]
    paraules = sorted({w for w in re.findall(r"[a-z0-9'·\-]+", pla(text).replace("’", "'")) if len(w) > 2})
    return {"url": url, "ok": True, "llegit": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "correus": correus, "noms": noms, "paraules": paraules}


def main():
    anterior = {}
    if SORTIDA.exists():
        try:
            anterior = json.loads(SORTIDA.read_text(encoding="utf-8")).get("municipis", {})
        except Exception:
            pass
    municipis = {}
    for mun, cfg in WEBS.items():
        try:
            d = llegeix(cfg)
            print(mun, cfg["url"], "→", len(d["noms"]), "noms,", len(d["correus"]), "correus,", len(d["paraules"]), "paraules")
            if len(d["paraules"]) < 30:
                raise ValueError("la pàgina és gairebé buida")
            municipis[mun] = d
        except Exception as e:
            print(mun, cfg["url"], "ERROR:", e)
            vell = anterior.get(mun)
            municipis[mun] = dict(vell, ok=False, error=str(e)[:200]) if vell else {"url": cfg["url"], "ok": False, "error": str(e)[:200]}
    if not any(m.get("ok") for m in municipis.values()):
        sys.exit("Cap web no ha respost: no es toca res.")
    # Només es desa (i es fa commit) si ha canviat alguna cosa més que l'hora de lectura.
    sense_hora = lambda ms: {k: {kk: vv for kk, vv in v.items() if kk != "llegit"} for k, v in ms.items()}
    if sense_hora(municipis) == sense_hora(anterior):
        print("Sense canvis a les webs.")
        return
    SORTIDA.write_text(json.dumps({"generat": datetime.now(timezone.utc).isoformat(timespec="seconds"), "municipis": municipis},
                                  ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
