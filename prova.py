import sys,json; sys.path.insert(0,'viu')
import tauler_viu as T
j=T.carburants(); old=json.load(open('dades/darrer.json'))['blocs']['carburants']
print("ZZ",j['data'],len(j['estacions']),'abans',len(old['estacions']),[c['nom'] for c in j['carburants']])
A={(round(e['lat'],4),round(e['lon'],4)):e for e in old['estacions']}
for i,e in enumerate(j['estacions']):
    a=A.pop((round(e['lat'],4),round(e['lon'],4)),None)
    print("ZZ",e['nom'],'|',e['municipi'],'|',e['adreca'],'|',e['horari'],e['local'],[c['preus'][i] for c in j['carburants']],'' if a and (a['nom'],a['municipi'],a['local'])==(e['nom'],e['municipi'],e['local']) else ('ABANS',a and (a['nom'],a['municipi'],a['adreca'])))
print("ZZ desaparegudes",[(e['nom'],e['municipi']) for e in A.values()])
