# Actes fixos de l'agenda — La TdG ampliada · 29.11.2026
# Llegeix dades/agenda-fixos.json i afegeix a dades/agenda.json cada acte
# setmanal dels pròxims 8 dies, si encara no s'hi ha posat mai (camp
# «generats»): així, si se n'esborra un dia concret, no torna a sortir.
import json, datetime, sys
from zoneinfo import ZoneInfo

AG, FX = "dades/agenda.json", "dades/agenda-fixos.json"
ag = json.load(open(AG, encoding="utf-8"))
fx = json.load(open(FX, encoding="utf-8"))
fets = set(fx.get("generats", []))
avui = datetime.datetime.now(ZoneInfo("Europe/Madrid")).date()
nous = 0
for f in fx.get("fixos", []):
    for i in range(9):
        d = avui + datetime.timedelta(days=i)
        if (d.weekday() + 1) % 7 != f["dia"] or d.isoformat() < f.get("des_de", ""):
            continue
        if f.get("fins_a") and d.isoformat() > f["fins_a"]:
            continue
        idf = "fix-" + f["clau"] + "-" + d.isoformat()
        if idf in fets:
            continue
        fets.add(idf)
        if any(a.get("id") == idf for a in ag["actes"]):
            continue
        ag["actes"].append({"id": idf, "data": d.isoformat(), "hora": f["hora"],
                            "municipi": f["municipi"], "text": f["text"]})
        nous += 1
fx["generats"] = sorted(x for x in fets if x[-10:] >= (avui - datetime.timedelta(days=60)).isoformat())
if nous:
    ag["actes"].sort(key=lambda a: a["data"] + (a.get("hora") or "99"))
    ag["actualitzat"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    open(AG, "w", encoding="utf-8").write(json.dumps(ag, ensure_ascii=False, indent=1) + "\n")
json.dump(fx, open(FX, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
open(FX, "a").write("\n")
print("Actes fixos afegits:", nous)
