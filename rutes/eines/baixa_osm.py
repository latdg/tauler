# Rutes de La Palanca — La TdG · 12.12.2026
# Baixa d'OpenStreetMap els camins i els llocs amb nom de la zona de Cruïlles, Monells i
# Sant Sadurní de l'Heura per traçar les rutes. Desa rutes/eines/osm.json (dada de treball).
import json, time, urllib.request, urllib.parse
BBOX = "41.925,2.945,41.995,3.065"
Q = f"""[out:json][timeout:180];
(
  way["highway"]({BBOX});
  nwr["name"]({BBOX});
  nwr["historic"]({BBOX});
  nwr["man_made"]({BBOX});
  nwr["natural"="spring"]({BBOX});
  nwr["building"]({BBOX});
);
out geom;"""
for url in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
    for i in range(3):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, data=urllib.parse.urlencode({"data": Q}).encode(),
                headers={"User-Agent": "latdg.github.io/tauler rutes"}), timeout=200).read()
            j = json.loads(d)
            json.dump(j, open("rutes/eines/osm.json", "w"), ensure_ascii=False, separators=(",", ":"))
            print(len(j["elements"]), "elements"); raise SystemExit(0)
        except SystemExit: raise
        except Exception as e:
            print(url, e); time.sleep(20)
raise SystemExit(1)
