# Baja el pronóstico de UV y aerosoles (CAMS, vía Open-Meteo) de las ciudades de la lista -> clima.json
import json,re,pathlib,urllib.request,datetime
d=pathlib.Path(__file__).parent
c=re.findall(r"\['([^']+)',(-?[\d.]+),(-?[\d.]+),",(d/'ciudades.js').read_text())
u='https://air-quality-api.open-meteo.com/v1/air-quality?latitude=%s&longitude=%s&hourly=uv_index,uv_index_clear_sky,aerosol_optical_depth&timezone=auto&forecast_days=5'%(','.join(x[1] for x in c),','.join(x[2] for x in c))
r=json.load(urllib.request.urlopen(u,timeout=60))
rows=[]
for x,q in zip(c,r):
    h=q['hourly'];rows.append({'ciudad':x[0],'desde':h['time'][0],'uv':h['uv_index'],'uvc':h['uv_index_clear_sky'],'aod':h['aerosol_optical_depth']})
rows[0]['emitido']=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='minutes')
(d/'clima.json').write_text('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in rows)+'\n]')
print(len(rows),rows[0]['desde'],max(rows[0]['uv'][:24]))
