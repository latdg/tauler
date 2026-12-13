# =============================================================================
# TELÈFONS D'INTERÈS: DADES OFICIALS — La TdG · 12.12.2026
# Llegeix de les dades obertes de la Generalitat els telèfons que es poden
# mantenir sols i els desa a dades/telefons-oficials.json:
#   * Ajuntaments: «Dades generals dels ens locals de Catalunya» (Municat, 6nei-4b44)
#   * Escoles, instituts i llars d'infants: «Directori de centres docents»
#     (es busca al catàleg el conjunt més recent, perquè canvia cada curs)
# La resta de telèfons (dades/telefons.json) s'editen a mà a telefons/ amb la clau.
# Al registre (telefons/registre.txt) hi queden els camps llegits, per revisar-ho.
# =============================================================================
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import requests

ARREL = Path(__file__).resolve().parent.parent
SORTIDA = ARREL / "dades" / "telefons-oficials.json"
BASE = "https://analisi.transparenciacatalunya.cat"
CAP = {"User-Agent": "LaTdG-tauler (https://latdg.github.io/tauler/)"}
MUNICIPIS = {   # ordre de La TdG
    "17022": "la Bisbal d'Empordà", "17902": "Forallac", "17057": "Corçà",
    "17901": "Cruïlles, Monells i Sant Sadurní de l'Heura", "17205": "Ullastret",
}
NOMS_PLA = {}   # nom sense accents -> codi


def pla(t):
    t = "".join(c for c in unicodedata.normalize("NFD", str(t or "").lower()) if unicodedata.category(c) != "Mn")
    t = t.replace("’", "'")
    t = re.sub(r"^(.*), (la|el|les|els|l')$", lambda m: m.group(2) + ("" if m.group(2) == "l'" else " ") + m.group(1), t.strip())
    return re.sub(r"\s+", " ", t).strip()


for c, n in MUNICIPIS.items():
    NOMS_PLA[pla(n)] = c
NOMS_PLA["bisbal d'emporda"] = "17022"


def codi_de(fila):
    """Codi de municipi d'una fila: per un camp de codi INE/Idescat o pel nom del municipi."""
    for k, v in fila.items():
        if not isinstance(v, str):
            continue
        kl = k.lower()
        if any(x in kl for x in ("ine", "idescat", "codi_municipi", "codimunicipi", "codi_mun")):
            dig = re.sub(r"\D", "", v)
            for c in MUNICIPIS:
                if dig.startswith(c) or dig.startswith(c[:5]):
                    return c
    for k, v in fila.items():
        if isinstance(v, str) and ("municipi" in k.lower() or "localitat" in k.lower() or "poblaci" in k.lower()):
            c = NOMS_PLA.get(pla(v))
            if c:
                return c
    return None


def camp(fila, *claus, excepte=()):
    for cl in claus:
        for k, v in fila.items():
            if cl in k.lower() and not any(e in k.lower() for e in excepte) and isinstance(v, (str, int, float)) and str(v).strip():
                return str(v).strip()
    return ""


def telefons(t):
    out = []
    for n in re.findall(r"(?:\+34\s*)?(?:\d[\s.\-]?){9}", str(t or "")):
        d = re.sub(r"\D", "", n)[-9:]
        if len(d) == 9 and d[0] in "6789" and d not in out:
            out.append(d)
    return out


def web(u):
    u = str(u or "").strip()
    if isinstance(u, str) and u.startswith("{"):
        m = re.search(r"https?://[^'\"]+", u)
        u = m.group(0) if m else ""
    if not u:
        return ""
    return u if re.match(r"https?://", u) else "https://" + u


def soda(dataset, params, pas=50000):
    files = []
    while True:
        p = dict(params, **{"$limit": pas, "$offset": len(files)})
        r = requests.get(f"{BASE}/resource/{dataset}.json", params=p, headers=CAP, timeout=180)
        r.raise_for_status()
        lot = r.json()
        files += lot
        if len(lot) < pas:
            return files


REGISTRE = []
def log(*a):
    s = " ".join(str(x) for x in a)
    print(s)
    REGISTRE.append(s)


# ----------------------------------------------------------------- ajuntaments
def ajuntaments():
    files = []
    for c, nom in MUNICIPIS.items():
        nom_curt = re.sub(r"^(la|el|les|els) ", "", nom)
        try:
            files += soda("6nei-4b44", {"$q": nom_curt.split(",")[0]})
        except Exception as e:
            log("Municat:", nom, e)
    if files:
        log("Municat, camps:", sorted(files[0].keys()))
    out, vistos = [], set()
    for f in files:
        nom = camp(f, "nom", excepte=("comarca", "provinc", "municipi_", "alcald", "president", "tipus"))
        tipus = pla(camp(f, "tipus"))
        if not nom.lower().startswith("ajuntament") and "municipi" not in tipus:
            continue
        c = codi_de(f)
        if not c or c in vistos:
            continue
        vistos.add(c)
        adr = " ".join(x for x in (camp(f, "adre", "domicili", "via"), camp(f, "codi_postal", "cp")) if x)
        out.append({"mun": c, "cat": "ajuntament", "nom": f"Ajuntament de {MUNICIPIS[c]}".replace("de la ", "de la ").replace("de l'", "de l'"),
                    "tels": telefons(camp(f, "telef", "tel")), "correu": camp(f, "mail", "correu").lower(),
                    "web": web(camp(f, "web", "url", excepte=("municat",))), "adreca": adr,
                    "font": "Municat (Generalitat de Catalunya)"})
    for x in out:   # «Ajuntament de la Bisbal d'Empordà», «Ajuntament d'Ullastret»
        n = MUNICIPIS[x["mun"]]
        x["nom"] = "Ajuntament " + ("d'" if re.match(r"[aeiouàèéíòóúAEIOU]", n) else "de ") + n
    log("Ajuntaments trobats:", len(out), [x["nom"] + " " + ",".join(x["tels"]) for x in out])
    return out


# ----------------------------------------------------------------- centres docents
def troba_centres():
    r = requests.get(f"{BASE}/api/catalog/v1", params={"q": "directori centres docents", "only": "datasets", "limit": 40},
                     headers=CAP, timeout=60)
    r.raise_for_status()
    cands = []
    for x in r.json().get("results", []):
        res = x.get("resource", {})
        nom = pla(res.get("name"))
        if "directori" in nom and "centres docents" in nom:
            cands.append((res.get("data_updated_at") or res.get("updatedAt") or "", res.get("id"), res.get("name")))
    cands.sort(reverse=True)
    log("Directoris de centres docents al catàleg:", cands[:6])
    return cands


TIPUS_CENTRE = [("institut", "Institut"), ("escola d'art", "Escola d'art"), ("escola oficial", "Escola d'idiomes"),
                ("llar", "Llar d'infants"), ("bressol", "Llar d'infants"), ("adults", "Formació d'adults"),
                ("escola", "Escola"), ("ceip", "Escola"), ("zer", "Escola"), ("col", "Escola")]


def centres():
    for actualitzat, ds, nom in troba_centres():
        files = []
        try:
            for c, n in MUNICIPIS.items():
                files += [dict(f, _mun=c) for f in soda(ds, {"$q": re.sub(r"^(la|el) ", "", n).split(",")[0]})]
        except Exception as e:
            log("Centres docents", ds, "error:", e)
            continue
        if not files:
            continue
        log("Centres docents:", ds, nom, "files:", len(files), "camps:", sorted(files[0].keys()))
        # Només l'últim curs, si el conjunt en té diversos
        curs_k = next((k for k in files[0] if "curs" in k.lower()), None)
        if curs_k:
            darrer = max(str(f.get(curs_k, "")) for f in files)
            files = [f for f in files if str(f.get(curs_k, "")) == darrer]
            log("Curs:", darrer)
        out, vistos = [], set()
        for f in files:
            c = codi_de(f)
            if c != f["_mun"]:
                continue
            nomc = camp(f, "denominaci_completa", "denominaci", "nom_centre", "nom", excepte=("municipi", "comarca", "naturalesa", "titularitat", "delegaci", "servei", "zona", "localitat", "estudis"))
            if not nomc:
                continue
            k = (c, pla(nomc))
            if k in vistos:
                continue
            vistos.add(k)
            ens = pla(" ".join(str(v) for k2, v in f.items() if isinstance(v, str) and ("estudi" in k2.lower() or "ensenyament" in k2.lower())))
            n2 = pla(nomc)
            tipus = next((t for clau, t in TIPUS_CENTRE if clau in n2), "Escola")
            if "eso" in ens.split() or "batx" in ens:
                tipus = "Institut" if tipus == "Escola" and "institut" in n2 else tipus
            out.append({"mun": c, "cat": "ensenyament", "nom": nomc, "tipus": tipus,
                        "tels": telefons(camp(f, "telef", "tel")), "correu": camp(f, "mail", "correu").lower(),
                        "web": web(camp(f, "web", "url")), "adreca": camp(f, "adre", "domicili"),
                        "titularitat": camp(f, "nom_naturalesa", "nom_titularitat"), "font": f"Directori de centres docents (Departament d'Educació), {nom}"})
        log("Centres trobats:", len(out))
        for x in out:
            log("  ", MUNICIPIS[x["mun"]], "|", x["nom"], "|", ",".join(x["tels"]), "|", x["titularitat"])
        if out:
            return out
    return []


def consistoris():
    """13.12.2026: compara la composició de dades/consistoris.json (feta a mà, de la web de cada
    ajuntament) amb la de Municat (nm3n-3vbj) i n'apunta les diferències al registre. No canvia res."""
    fitxer = ARREL / "dades" / "consistoris.json"
    if not fitxer.exists():
        return
    meus = json.loads(fitxer.read_text(encoding="utf-8")).get("municipis", {})
    paraules = lambda n: {w for w in re.sub(r"\(.*?\)", " ", pla(n)).replace("'", " ").split() if len(w) > 2}
    def mateix(a, b):
        pa, pb = paraules(a), paraules(b)
        return len(pa & pb) >= min(2, len(pa), len(pb))
    log("")
    log("CONSISTORIS (Municat, comparat amb dades/consistoris.json)")
    for c, n in MUNICIPIS.items():
        clau = re.sub(r"^(la|el) ", "", n).split(",")[0].split(" d'")[0]
        files = [f for f in soda("nm3n-3vbj", {"$q": clau})
                 if f.get("tipus_ens") == "Municipis" and pla(f.get("nom_ens", "")).endswith(pla(n))]
        files.sort(key=lambda f: int(f.get("ordre") or 0))
        if not files:
            log(" ", n, ": Municat no hi dona ningú")
            continue
        noms = [f.get("nom", "") for f in files]
        tinc = [m["nom"] for m in meus.get(c, {}).get("membres", [])]
        falten = [x for x in noms if not any(mateix(x, y) for y in tinc)]
        sobren = [y for y in tinc if not any(mateix(x, y) for x in noms)]
        log(" ", n, ":", len(noms), "a Municat,", len(tinc), "a La TdG")
        for x in falten:
            log("    · a Municat i no a La TdG:", x)
        for y in sobren:
            log("    · a La TdG i no a Municat:", y)


def main():
    anterior = {}
    if SORTIDA.exists():
        try:
            anterior = json.loads(SORTIDA.read_text(encoding="utf-8"))
        except Exception:
            pass
    aj, ce = [], []
    try:
        aj = ajuntaments()
    except Exception as e:
        log("Ajuntaments: error", e)
    try:
        ce = centres()
    except Exception as e:
        log("Centres docents: error", e)
    # Si una font falla, es manté el que ja hi havia d'aquella font
    if not aj:
        aj = [x for x in anterior.get("entrades", []) if x.get("cat") == "ajuntament"]
    if not ce:
        ce = [x for x in anterior.get("entrades", []) if x.get("cat") == "ensenyament"]
    if not aj and not ce:
        (ARREL / "telefons" / "registre.txt").write_text("\n".join(REGISTRE) + "\n", encoding="utf-8")
        sys.exit("Cap dada oficial: no es toca res.")
    try:
        consistoris()
    except Exception as e:
        log("Consistoris: error", e)
    dades = {"generat": datetime.now(timezone.utc).isoformat(timespec="seconds"), "entrades": aj + ce}
    SORTIDA.write_text(json.dumps(dades, ensure_ascii=False, indent=1), encoding="utf-8")
    (ARREL / "telefons" / "registre.txt").write_text("\n".join(REGISTRE) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
