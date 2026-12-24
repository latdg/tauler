import sys,time,requests; sys.path.insert(0,'viu')
import tauler_viu as T
print("ZZ ip",requests.get('https://api.ipify.org',timeout=20).text, T.CAPCALERES)
for i in range(8):
    t=time.time()
    try:
        r=requests.get(T.CARBURANTS_XLS,headers=T.CAPCALERES,timeout=60); print("ZZ",i,r.status_code,len(r.content),r.headers.get('Last-Modified'),r.content[:60],round(time.time()-t,1))
        j=T.carburants_geoportal(); print("ZZ ok",j['Fecha'],len(j['ListaEESSPrecio']))
    except Exception as e: print("ZZ",i,type(e).__name__,str(e)[:300],round(time.time()-t,1))
    time.sleep(8)
