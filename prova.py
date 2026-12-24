import requests,xlrd,re
r=requests.get("https://geoportalgasolineras.es/geoportal/resources/files/preciosEESS_es.xls",timeout=120); print("ZZ",r.status_code,r.headers.get('Last-Modified'))
s=xlrd.open_workbook(file_contents=r.content).sheet_by_index(0); print("ZZ",s.nrows,s.ncols)
for i in range(5): print("ZZ",i,s.row_values(i))
n=0
for i in range(5,s.nrows):
    v=s.row_values(i)
    if v[0]=='GIRONA' and re.search('BISBAL|CORÇ|CORC|JUI|PERA|MONT-RAS',str(v[1])): print("ZZ",v,[s.cell_type(i,4),s.cell_type(i,8)])
