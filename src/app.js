const $=i=>document.getElementById(i),n1=(x,d=1)=>x.toLocaleString('es-AR',{minimumFractionDigits:d,maximumFractionDigits:d});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=(i,a,b,d)=>{const v=parseFloat($(i).value);return Number.isFinite(v)?clamp(v,a,b):d};
const hm=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(Math.floor(m%60)).padStart(2,'0');
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const offs=(ms,tz)=>{const p={};for(const q of new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}).formatToParts(ms))p[q.type]=+q.value;return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-Math.floor(ms/6e4)*6e4};
const localDay=tz=>{const d=new Date(Date.now()+offs(Date.now(),tz));return{date:d.toISOString().slice(0,10),min:d.getUTCHours()*60+d.getUTCMinutes()}}; // ya corrido a hora local
const doyOf=date=>{const[y,m,d]=date.split('-').map(Number);return(Date.UTC(y,m-1,d)-Date.UTC(y,0,1))/864e5+1};

// ---- Un día calculado cada 5 minutos
function measure(S,H){return{S,ir:band(S,780,1400)/10,uv:band(S,300,400)/10,uvb:band(S,300,315)/10,uva:band(S,315,400)/10,red:band(S,600,700)/10,blue:band(S,400,500)/10,ery:1.23*band(S,300,400,eryth),uvi:1.23*40*band(H,300,400,eryth)}}
const ZERO={S:null,ir:0,uv:0,uvb:0,uva:0,red:0,blue:0,ery:0,uvi:0};
function buildDay(p){ // p:{lat,lon,alt,tz,date,ozone,water(t),aod(t),cloud(t),facing}
  const mid=Date.parse(p.date+'T00:00Z'),o=offs(mid+432e5,p.tz),doy=doyOf(p.date),D=[];
  for(let t=0;t<1440;t+=5){
    const e=sunPos(mid+t*6e4-o,p.lat,p.lon),r={t,e,...ZERO,c:ZERO};
    if(e>0){const a={alt:p.alt,ozone:p.ozone,water:p.water(t),aod:p.aod(t),doy},c=p.cloud(t);
      const H=spectrum(e,{...a,facing:false}),S=p.facing?spectrum(e,{...a,facing:p.facing}):H;
      r.c=measure(S,H);Object.assign(r,c.f>0?measure(cloudy(S,H,e,c,p.facing),cloudy(H,H,e,c,false)):r.c)}
    D.push(r)}
  return D;
}

// ---- Clima
const uvClear=(e,ozone,aod,alt,doy)=>1.23*40*band(spectrum(e,{alt,ozone,water:1.5,aod,doy,facing:false}),300,400,eryth);
// Transmisión UV de las nubes (pronóstico UV real / despejado) -> fracción tapada f y luz visible cf
function cloudFromUV(r){
  if(!(r<.97))return{f:0,cf:1};
  const f=r<.6?1:(1-r)/.4,T=r<.6?Math.max(r,.02):.6; // T = cf*(1.4224-.4224*cf), ver cloudT a 380 nm
  return{f,cf:(1.4224-Math.sqrt(1.4224**2-4*.4224*T))/(2*.4224)};
}
// Agua precipitable (cm) desde temperatura y humedad: Gueymard (1994)
function pw(T,rh){const K=T+273.15,th=K/273.15;return Math.max(.1,.1*(.4976+1.5265*th+Math.exp(13.6897*th-14.9188*th**3))*(216.7*rh/(100*K)*Math.exp(22.330-49.140*100/K-10.922*(100/K)**2-.39015*K/100)))}
async function getJSON(u){const c=new AbortController(),k=setTimeout(()=>c.abort(),9000);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(k)}}
let snap=null;
// Respaldo si Open-Meteo no responde: MET Norway (CC BY 4.0). Solo da desde la hora actual en adelante
async function metNo(P,date){
  const j=await getJSON(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${P.lat.toFixed(2)}&lon=${P.lon.toFixed(2)}`),d0=Date.parse(date+'T00:00Z'),o={temp:Array(25).fill(null),rh:Array(25).fill(null),cc:Array(25).fill(null)};
  for(const x of j.properties.timeseries){const ms=Date.parse(x.time),i=Math.round((ms+offs(ms,P.tz)-d0)/36e5),q=x.data.instant.details;if(i>=0&&i<25){o.temp[i]=q.air_temperature??null;o.rh[i]=q.relative_humidity??null;o.cc[i]=q.cloud_area_fraction??null}}
  return o.temp.some(v=>v!=null)?o:null;
}
async function weather(P,date){ // -> {uv,uvc,aod,(temp,rh,cc,ghi,dni)} del día, 24 horas, o null
  const ll=`latitude=${P.lat}&longitude=${P.lon}&timezone=auto&${date<localDay(P.tz).date?`start_date=${date}&end_date=${dayAdd(date,1)}`:'forecast_days=2'}`,out={live:false};
  const day=(h,k)=>{const i=h.time.indexOf(date+'T00:00');return i<0||!h[k]?null:h[k].slice(i,i+25)};
  const[a,w]=await Promise.allSettled([getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${ll}&hourly=uv_index,uv_index_clear_sky,aerosol_optical_depth`),getJSON(`https://api.open-meteo.com/v1/forecast?${ll}&hourly=temperature_2m,relative_humidity_2m,cloud_cover,shortwave_radiation,direct_normal_irradiance`)]);
  if(a.value?.hourly){const h=a.value.hourly;Object.assign(out,{live:true,uv:day(h,'uv_index'),uvc:day(h,'uv_index_clear_sky'),aod:day(h,'aerosol_optical_depth')})}
  if(w.value?.hourly){const h=w.value.hourly;Object.assign(out,{live:true,temp:day(h,'temperature_2m'),rh:day(h,'relative_humidity_2m'),cc:day(h,'cloud_cover'),ghi:day(h,'shortwave_radiation'),dni:day(h,'direct_normal_irradiance')})}
  if(!out.temp&&!window.claude&&date>=localDay(P.tz).date){try{const m=await metNo(P,date);if(m)Object.assign(out,m,{met:true,live:true})}catch{}}
  if(!out.uv){ // copia guardada junto a la página
    try{snap??=await getJSON('clima.json')}catch{snap=[]}
    const q=snap.find(x=>x.ciudad===P.name);
    if(q){const i=Math.round((Date.parse(date+'T00:00Z')-Date.parse(q.desde+'Z'))/36e5),g=k=>{const s=q[k].slice(i,i+25);return i>=0&&s.length>=24&&s.slice(8,18).every(v=>v!=null)?s:null};
      if(g('uv'))Object.assign(out,{uv:g('uv'),uvc:g('uvc'),aod:g('aod'),emitido:snap[0].emitido})}}
  return out.uv||out.ghi?out:null;
}
const lerp=(pts,t,k)=>{if(t<=pts[0].t)return pts[0][k];for(let i=1;i<pts.length;i++)if(t<=pts[i].t){const a=pts[i-1],b=pts[i];return a[k]+(b[k]-a[k])*(t-a.t)/(b.t-a.t)}return pts.at(-1)[k]};
const hourly=(A,t,d)=>{if(!A)return d;const i=clamp(t/60,0,A.length-1),a=A[Math.floor(i)],b=A[Math.ceil(i)];return a==null||b==null?d:a+(b-a)*(i%1)};
function conditions(P,date,w){ // arma los parámetros del modelo desde el clima
  const mid=Date.parse(date+'T00:00Z'),o=offs(mid+432e5,P.tz),doy=doyOf(date),el=t=>sunPos(mid+t*6e4-o,P.lat,P.lon);
  const aod=t=>clamp(hourly(w?.aod,t,.09)*1.115,.02,1.5);
  const water=t=>{const T=hourly(w?.temp,t,null),h=hourly(w?.rh,t,null);return T!=null&&h!=null?pw(T,h):1.5*Math.exp(-P.alt/2200)};
  let oz=ozone(P.lat,P.lon,doy),ozd=false,top=-1;
  if(w?.uvc){for(let i=0;i<24;i++)if(w.uvc[i]!=null&&(top<0||w.uvc[i]>w.uvc[top]))top=i;
    if(top>=0&&w.uvc[top]>=1){let a=.12,b=.55;const e=el(top*60);for(let k=0;k<22;k++){const m=(a+b)/2;uvClear(e,m,aod(top*60),P.alt,doy)>w.uvc[top]?a=m:b=m}oz=clamp((a+b)/2,.18,.48);ozd=true}}
  const pts=[];
  for(let i=1;i<24;i++){let t=i*60,c=null;
    if(w?.ghi?.[i]!=null&&w?.dni?.[i]!=null){t-=30;const e=el(t);if(e<10)continue; // promedio de la hora anterior
      const a={alt:P.alt,ozone:oz,water:water(t),aod:aod(t),doy},H=band(spectrum(e,{...a,facing:false}),300,4000);
      // haz directo despejado: de la diferencia entre mirar al sol y horizontal no sale limpio, se calcula sin difusa
      const B=beam(e,a),f=clamp(1-w.dni[i]/B,0,1),g=clamp(w.ghi[i]/H,.02,1);
      c=f<.05||g>.97?{f:0,cf:1}:{f,cf:clamp((g-(1-f))/f/.94,.05,1)};
    }else if(w?.uv?.[i]!=null&&w.uvc?.[i]>0){if(el(t)<10)continue;c=cloudFromUV(w.uv[i]/w.uvc[i])}
    if(c)pts.push({t,...c})}
  const cloud=t=>pts.length?{f:lerp(pts,t,'f'),cf:lerp(pts,t,'cf')}:{f:0,cf:1};
  return{...P,date,ozone:oz,ozd,water,aod,cloud};
}
function beam(e,a){ // irradiancia directa normal despejada, W/m²: (frente - horizontal) despejado con albedo 0 y dos incógnitas
  const F=spectrum(e,{...a,facing:true,albedo:0}),H=spectrum(e,{...a,facing:false,albedo:0}),c=sind(e),v=(1+c)/2;
  // F = Id + Is*(Ai/c+(1-Ai)*v), H = Id*c + Is ; se resuelve Id por longitud de onda (iterando Ai=Id/E)
  const b=2*Math.PI*(a.doy-1)/365,D=1+.034*Math.cos(b);
  return band(F.map((f,i)=>{let x=f*.8;for(let k=0;k<12;k++){const Ai=clamp(x/(ET[i]*D),0,1),m=Ai/c+(1-Ai)*v,den=1-c*m;x=Math.abs(den)<1e-3?x:clamp((f-H[i]*m)/den,0,f)}return x}),300,4000);
}

// ---- Estado
const SAVE=['cmp','lim','ft','tan','area','face','dose','ui','mg','bed','wake','sup'];
const cities=[...C.map(c=>({name:c[0],lat:c[1],lon:c[2],alt:c[3],tz:c[4]})),...store.get('solar-ciudades',[])];
let P=cities[0],W=null,cond=null,D=[],DS=[],DR=null,today=localDay(P.tz),view='hoy';
{const s=store.get('solar2',{});for(const i of SAVE)if(i in s)$(i).value=s[i];P=cities.find(c=>c.name===s.city)||P}
const save=()=>store.set('solar2',{city:P.name,...Object.fromEntries(SAVE.map(i=>[i,$(i).value]))});
const fillCities=()=>{$('city').innerHTML=cities.map((c,i)=>`<option value="${i}">${esc(c.name)}</option>`).join('');$('city').value=cities.indexOf(P)};
const facing=()=>({0:false,1:true,2:'walk'})[$('face').value];

// ---- Dibujos
const col=w=>w<400?'#7a3fd0':w<440?'#5a3de0':w<490?'#2b6df0':w<510?'#12b5c9':w<560?'#2fb84a':w<585?'#f0d21c':w<615?'#f7941d':w<700?'#e8291c':w<780?'#b3160f':'#7d1a12';
const hov={};
function drawSpec(id,note,D,t,ref,refName,mxS){
  const s=$(id),w=s.clientWidth;if(!w)return;
  const h=clamp(Math.min(w*.4,innerHeight*.38),190,360),l=30,b=h-24,top=38;s.setAttribute('height',h);
  const mx=Math.max(.1,mxS),X=v=>l+(v-300)/1100*(w-l-4),Y=v=>b-v/mx*(b-top),S=D[t/5].S||WL.map(()=>0);
  const pts=S=>WL.map((x,i)=>x<=1400?X(x).toFixed(1)+','+Y(S[i]).toFixed(1):'').filter(Boolean).join('L');
  let g='';for(const x of[300,400,430,470,500,535,570,600,650,740,800,1400])g+=`<stop offset="${(x-300)/11}%" stop-color="${col(x+(x<1400?.1:0))}"/>`;
  let o=`<defs><linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="${X(300)}" x2="${X(1400)}">${g}</linearGradient></defs>`;
  for(let k=.5;k<=mx;k+=.5)o+=`<path d="M${l} ${Y(k)}H${w}" stroke="var(--line)"/><text x="0" y="${Y(k)+4}">${n1(k)}</text>`;
  o+=`<path d="M${X(300)},${b}L${pts(S)}V${b}Z" fill="url(#g${id})"/>`;
  if(ref)o+=`<path d="M${pts(ref)}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 4"/>`;
  o+=`<path d="M${l} ${b}H${w}" stroke="var(--mut)"/>`;
  for(const[a,z,n]of[[315,400,w<700?'UV':'UVA'],[400,500,'Azul'],[600,700,'Rojo'],[780,1400,'Infrarrojo A']])o+=`<path d="M${X(a)+1} 24V20H${X(z)-2}V24" fill="none" stroke="var(--mut)"/><text x="${(X(a)+X(z))/2}" y="14" text-anchor="middle" style="fill:var(--ink)">${n}</text>`;
  o+=`<path d="M${X(315)} ${top-10}V${b}" stroke="var(--uv)" stroke-dasharray="2 3"/><text x="${X(300)-26}" y="${w<700?34:14}" style="fill:var(--ink)">UVB</text>`;
  for(const x of w<500?[300,600,900,1200]:[300,400,500,600,700,800,1000,1200,1400])o+=`<text x="${X(x)}" y="${h-6}" text-anchor="${x==1400?'end':'middle'}">${x}${x==1200?' nm':''}</text>`;
  const v=hov[id];if(v!=null)o+=`<path d="M${X(v)} ${top}V${b}" stroke="var(--ink)"/>`;
  s.innerHTML=o;s._x=px=>clamp(300+(px-l)/(w-l-4)*1100,300,1400);
  const i=v==null?-1:WL.reduce((a,x,j)=>Math.abs(x-v)<Math.abs(WL[a]-v)?j:a,0);
  $(note).textContent=i<0?(ref?`Línea punteada: ${refName}. `:'')+'Tocá o hacé clic para leer valores.':`${WL[i]} nm: ${n1(S[i],3)} W/m² por nm${ref?`, contra ${n1(ref[i],3)} con ${refName}`:''}.`;
}
const rat=(a,b)=>b>1e-6?a/b:null,ok5=(r,v)=>r.e>=5?v:null;
const CH={ir:['Infrarrojo A que llega','mW/cm²','ir',r=>r.ir,1],q:['Cociente IR/UV','','ink',r=>ok5(r,rat(r.ir,r.uv)),1],uvi:['Índice UV','','uv',r=>r.uvi,1],uva:['UVA','mW/cm²','uv',r=>r.uva,2],uvb:['UVB (300 a 315 nm)','mW/cm²','uv',r=>r.uvb,3],qb:['Cociente IR/UVB','','ink',r=>ok5(r,rat(r.ir,r.uvb)),0],rb:['Cociente rojo/azul','','rb',r=>ok5(r,rat(r.red,r.blue)),2]};
const panel=(k,p)=>`<div class="pan"><h3>${CH[k][0]}<span id="${p+k}v"></span></h3><svg id="${p+k}" height="108" role="img" aria-label="${CH[k][0]} a lo largo del día"></svg></div>`;
const ALL=['ir','q','uvi','uva','uvb','rb','qb'];
$('all').innerHTML=ALL.map(k=>panel(k,'g')).join('');
let win=[];
function drawChart(id,k){
  const[,u,c,f,dg]=CH[k],s=$(id),w=s.clientWidth;if(!w)return;
  const up=D.filter(r=>r.e>0),a=up.length?Math.max(0,up[0].t-30):0,z=up.length?Math.min(1435,up.at(-1).t+30):1435;
  const l=34,b=86,top=8,V=D.map(f),R=D.map(r=>f({...r.c,e:r.e})),mx=Math.max(1e-6,...V.concat(R).filter(v=>v!=null))*1.05,X=t=>l+(t-a)/(z-a)*(w-l-4),Y=v=>b-v/mx*(b-top);
  const line=V=>{let d='',pen=0;D.forEach((r,j)=>{if(r.t<a||r.t>z||V[j]==null){pen=0;return}d+=(pen?'L':'M')+X(r.t).toFixed(1)+','+Y(V[j]).toFixed(1);pen=1});return d};
  let o=win.map(q=>`<rect x="${X(q[0])}" y="${top}" width="${X(q[1])-X(q[0])}" height="${b-top}" fill="#ffcf24" opacity=".35"/>`).join('');
  o+=`<path d="M${l} ${b}H${w}" stroke="var(--line)"/><text x="0" y="${top+7}">${n1(mx/1.05,mx<1?2:mx<10?1:0)}</text><text x="0" y="${b}">0</text><path d="${line(R)}" fill="none" stroke="var(--mut)" stroke-width="1.5" stroke-dasharray="2 4"/><path d="${line(V)}" fill="none" stroke="var(--${c})" stroke-width="2"/>`;
  if(k==='q'&&mx>qref())o+=`<path d="M${l} ${Y(qref())}H${w}" stroke="var(--ir)" stroke-width="1.5"/>`;
  const st=w<500?240:120;for(let t=Math.ceil(a/st)*st;t<=z;t+=st)o+=`<text x="${X(t)}" y="104" text-anchor="middle">${hm(t)}</text>`;
  const t=T(),v=V[t/5];if(t>=a&&t<=z){o+=`<path d="M${X(t)} ${top}V${b}" stroke="var(--ink)"/>`;if(v!=null)o+=`<circle cx="${X(t)}" cy="${Y(v)}" r="5" fill="var(--${c})" stroke="var(--bg)" stroke-width="2"/>`}
  s.innerHTML=o;s._t=px=>Math.round(clamp(a+(px-l)/(w-l-4)*(z-a),a,z)/5)*5;
  $(id+'v').textContent=hm(t)+': '+(v==null?'sol muy bajo':n1(v,dg)+(u?' '+u:''));
}

// Franja del día: alto = infrarrojo que llega; rojo = IR/UV sobre el promedio, más intenso cuanto mayor
// Promedio anual despejado en Buenos Aires según la posición de la piel
const qref=()=>({0:6,1:8.3,2:6.3})[$('face').value]??8.3,ratio=r=>r.e>=5?rat(r.ir,r.uv)??0:0,green=q=>clamp(.35+.65*Math.log(q/qref())/Math.log(3),.35,1);
function strip(){
  const s=$('st'),w=s.clientWidth;if(!w)return;
  const X=t=>8+t/1435*(w-16),mx=Math.max(1,...D.map(r=>r.ir)),bw=(w-16)/144;let o='';
  for(const r of D)if(r.t%10===0&&r.ir>0){const q=ratio(r),h=Math.max(2,r.ir/mx*28);o+=`<rect x="${X(r.t)}" y="${30-h}" width="${Math.max(1,bw-1)}" height="${h}" fill="var(--${q>qref()?'ir':'line'})"${q>qref()?` opacity="${green(q).toFixed(2)}"`:''}/>`}
  for(const t of[D.sun.up,D.sun.top,D.sun.dn])if(t!=null)o+=`<path d="M${X(t)} 2V31" stroke="var(--mut)" stroke-dasharray="1 3"/>`;
  for(let t=0;t<1440;t+=w<500?360:180)o+=`<text x="${X(t)}" y="44" text-anchor="${t?'middle':'start'}">${hm(t)}</text>`;
  s.innerHTML=o;s._t=px=>Math.round(clamp((px-8)/(w-16)*1435,0,1435)/5)*5;
  const R=[];let c=null;for(const r of D){if(ratio(r)>qref())c?c[1]=r.t:R.push(c=[r.t,r.t]);else c=null}
  const L=R.filter(x=>x[1]-x[0]>=10).map(x=>hm(x[0])+' a '+hm(x[1]));
  $('stn').textContent=(L.length?`En rojo, de ${L.join(' y de ')}: el IR/UV está alto o muy alto. `:'Hoy el IR/UV no llega a alto en ningún momento, por eso no hay barras rojas. ')+'Cuanto más alta la barra, más infrarrojo.';
}

// Amanecer, atardecer (borde superior del sol) y mediodía solar, en minutos locales
function sunTimes(){
  const mid=Date.parse(today.date+'T00:00Z'),o=offs(mid+432e5,P.tz),el=t=>sunPos(mid+t*6e4-o,P.lat,P.lon);let up=null,dn=null,top=0,m=-99,q=el(0);
  for(let t=1;t<1440;t++){const e=el(t);if(q<-.27&&e>=-.27)up=t;if(q>=-.27&&e<-.27)dn=t;if(e>m){m=e;top=t}q=e}
  return{up,top,dn};
}
// Franjas de 15 minutos o más que cumplen una condición, en minutos
function runs(ok){const R=[];let c=null;for(const r of D){if(ok(r))c?c[1]=r.t:R.push(c=[r.t,r.t]);else c=null}return R.filter(x=>x[1]-x[0]>=15)}
// Franja alrededor del máximo de k donde se mantiene en 85 % o más
function peak(k,ok=()=>true){const L=D.filter(ok);if(!L.length)return null;const m=L.reduce((a,r)=>r[k]>a[k]?r:a),good=t=>D[t/5]&&ok(D[t/5])&&D[t/5][k]>=.85*m[k];let a=m.t,b=m.t;if(m[k]<=0)return null;while(good(a-5))a-=5;while(good(b+5))b+=5;return[a,b]}
// Key moments: una fila por momento, con su franja en el día
function moments(){
  const g=num('mg',5,180,30),m=Math.round(morning(today.date)),now=localDay(P.tz).min,s=D.sun,L=num('lim',1,99,99),de=R=>R.map(x=>`${hm(x[0])}\u00a0a\u00a0${hm(x[1])}`).join(' y '),K=[];
  const mu=Math.max(...D.map(r=>r.uvi)),no='Hoy no hay buen momento',up=s.up??0;
  K.push(['Luz de mañana','c3',s.up!=null&&up<600?[[up,600]]:[],m>=g?`✓ ${m} minutos`:`${m} de ${g} minutos`,m>=g?'Meta cumplida.':`Salí antes de las 10:00, aunque esté nublado.${now>=600?' Mañana tenés otra oportunidad.':''}`]);
  const ir=peak('ir',r=>r.e>=5&&r.uvi<=L);
  K.push(['Más infrarrojo','ir',ir?[ir]:[],ir?de([ir]):no,ir?`Es cuando más IR-A llega a la piel${L<99?', sin pasar el UV máximo que elegiste':''}.`:'El sol casi no sale.']);
  const q=runs(r=>ratio(r)>qref());
  K.push(['IR/UV alto','ir',q,q.length?de(q):no,q.length?'Mucho infrarrojo por cada unidad de UV. Son las barras rojas de Hoy.':'El ratio no llega a alto: las nubes o el sol alto lo bajan.']);
  const b=mu<1?null:peak('uvb');
  if(b){const u=num('ui',100,50000,8000),k=minsTo(D,b[0],u,uiMin);
    K.push(['Vitamina D','uv',[b],de([b]),`Es cuando más UVB llega. ${k?`Saliendo a las ${hm(b[0])}, unos ${k} minutos para ${n1(u,0)} UI.`:`Hoy no se llega a ${n1(u,0)} UI.`}`]);
    const v=D.reduce((a,r)=>r.uva+r.uvb>a.uva+a.uvb?r:a),G=runs(r=>r.uvi>=3&&r.uvi<=5);
    K.push(['Bronceado','c1',G.length?G:[[v.t-10,v.t+10]],G.length?de(G):`Más intenso: ${hm(v.t)}`,G.length?`Gradual, con índice UV de 3 a 5. Lo más intenso es a las ${hm(v.t)}, cuando más UVA y UVB llegan juntos.`:mu<3?'El índice UV no llega a 3, así que el color va a ser poco.':'Hoy no hay una franja gradual larga.'])}
  else for(const n of['Vitamina D','Bronceado'])K.push([n,'uv',[],no,`El índice UV llega apenas a ${n1(mu)}.`]);
  const o=runs(r=>r.e>=-4&&r.e<=6);
  K.push(['Golden hour','c3',o,o.length?de(o):no,'Sol bajo: la luz más rojiza del día y casi nada de UVB.']);
  const bed=tm('bed','23:30'),dim=mod(bed-180),on=mod(now-dim)<180;
  K.push(['Bajar las luces','c0',dim<bed?[[dim,bed]]:[[dim,1440],[0,bed]],on?'Ahora':`Desde las ${hm(dim)}`,`Son 3 horas antes de dormirte, a las ${hm(bed)}. La hora se cambia en Reloj.`]);
  const act=R=>R.some(x=>now>=x[0]&&now<=x[1]);
  $('km').innerHTML=K.map(([n,c,R,big,txt])=>`<li><div><h2>${n}${act(R)?' <em>ahora</em>':''}</h2><b>${big}</b></div><div class="tk" aria-hidden="true">${R.map(x=>`<i style="left:${x[0]/14.4}%;width:${Math.max(.8,(x[1]-x[0])/14.4)}%;background:var(--${c})"></i>`).join('')}<s style="left:${now/14.4}%"></s></div><p class="s">${txt}</p></li>`).join('');
}

// Reloj circadiano: mediodía arriba, medianoche abajo
const tm=(i,d)=>{const[h,m]=($(i).value||d).split(':').map(Number);return h*60+m},mod=t=>(t%1440+1440)%1440;
let sel=null;
const hTimes=h=>[h.a,h.p,h.b].map(([k,m])=>mod(m+(k==='w'?tm('wake','07:30'):tm('bed','23:30'))));
function clock(){
  const pt=(t,r)=>{const a=(t-720)/1440*2*Math.PI;return[200+r*Math.sin(a),200-r*Math.cos(a)].map(x=>x.toFixed(1)).join(' ')};
  const arc=(a,b,r,c,w,x='')=>{const d=mod(b-a)||1439;return`<path d="M${pt(a,r)}A${r} ${r} 0 ${d>720?1:0} 1 ${pt(a+d,r)}" fill="none" stroke="${c}" stroke-width="${w}" ${x}/>`};
  const s=D.sun,now=localDay(P.tz).min,bed=tm('bed','23:30'),wake=tm('wake','07:30');
  const day=s.up!=null&&s.dn!=null?[s.up,s.dn]:null,polar=sunPos(Date.now(),P.lat,P.lon)>0;
  let o=`<circle cx="200" cy="200" r="168" fill="none" stroke="${!day&&polar?'#ffcf24':'#1b2350'}" stroke-width="16"/>`+(day?arc(day[0],day[1],168,'#ffcf24',16):'')+arc(bed,wake,152,'var(--mut)',5);
  for(let h=0;h<24;h+=3)o+=`<text x="${pt(h*60,188).split(' ')[0]}" y="${+pt(h*60,188).split(' ')[1]+5}" text-anchor="middle">${h}</text>`;
  const st=Math.min(13,92/Math.max(1,HORM.length));
  HORM.forEach((h,i)=>{const[a,p,b]=hTimes(h),r=139-i*st,dim=sel!=null&&sel!==i?'opacity=".18"':'';o+=`<circle cx="200" cy="200" r="${r}" fill="none" stroke="var(--line)" stroke-width="1"/><g ${dim}>${[[0,.3],[.3,.45],[.6,.75]].map(([k,op])=>arc(mod(a+mod(p-a)*k),mod(b-mod(b-p)*k),r,`var(--c${i%8})`,Math.max(5,st-4),`stroke-linecap="round" opacity="${op}"`)).join('')}${`<circle cx="${pt(p,r).split(' ')[0]}" cy="${pt(p,r).split(' ')[1]}" r="${Math.max(3.5,st/2-1.5)}" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>`}</g>`});
  o+=`<path d="M${pt(now,46)}L${pt(now,176)}" stroke="var(--ink)" stroke-width="2"/><circle cx="${pt(now,168).split(' ')[0]}" cy="${pt(now,168).split(' ')[1]}" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><text x="200" y="207" text-anchor="middle" style="font-size:22px;font-weight:700;fill:var(--ink)">${hm(now)}</text>`;
  $('ck').innerHTML=o;
  $('hl').innerHTML=HORM.map((h,i)=>{const p=hTimes(h)[1];return`<li><button type="button" data-i="${i}" aria-pressed="${sel===i}"><i style="background:var(--c${i%8})"></i><strong>${esc(h.n)}</strong><b>~${hm(p)}</b><span>${esc(h.t)}</span></button>${sel===i?`<p class="s"><strong>Qué hacer:</strong> ${esc(h.q)}</p><p class="s">${esc(h.l)}</p><p class="s mut">${esc(h.d)} ${{reloj:'Sigue tu horario habitual y tarda días en correrse.',sueño:'Se corre con la hora en que dormís esa noche.',mixto:'Depende del sueño y de las comidas.'}[h.k]} Respaldo: ${h.f}. ${h.src.map((u,j)=>`<a href="${u}">Fuente ${j+1}</a>`).join(' · ')}</p>`:''}</li>`}).join('')+`<li class="s mut" style="padding:8px 6px">Anillo de afuera: amarillo, de día; azul, de noche. Línea gris: tu sueño. Círculo: el pico. Donde el color se apaga, el horario es aproximado.</li>`;
  $('ho').innerHTML=HOUT.map(x=>`<li><b>${esc(x[0])}:</b> ${esc(x[1])} ${x[2].map((u,j)=>`<a href="${u}">Fuente ${j+1}</a>`).join(' · ')}</li>`).join('');
}

// ---- Cuentas de dosis
const at=(D,t,k)=>{const i=clamp(t/5,0,287),a=Math.floor(i),b=Math.min(a+1,287);return D[a][k]+(D[b][k]-D[a][k])*(i-a)};
const med=()=>num('ft',100,2000,350)*num('tan',1,3,1);
// UI: 1/4 de la dosis eritémica mínima en 1/4 del cuerpo ≈ 1000 UI (regla de Holick); se corrige por el UVB relativo.
const uiMin=(D,t,area=num('area',.05,1,.25),mm=med())=>{const er=at(D,t,'ery'),ub=at(D,t,'uvb');if(er<=0)return 0;return er*60/mm*16000*area*clamp(ub*10/er/UREF,0,1.1)};
const UREF=(S=>band(S,300,315)/(1.23*band(S,300,400,eryth)))(spectrum(60,{alt:0,ozone:.3,water:1.5,aod:.1,doy:80,facing:false}));
function session(D,t,m){let ir=0,uv=0,ui=0;for(let j=0;j<m&&t+j<1435;j++){ir+=at(D,t+j,'ir')*.06;uv+=at(D,t+j,'ery')*60;ui+=uiMin(D,t+j)}return{ir,uv,ui}}
function minsTo(D,t,goal,f){let s=0,m=0;while(s<goal){if(t+m>=1435||at(D,t+m,'e')<=0)return null;s+=f(D,t+m);m++}return m}
const irMin=(D,t)=>at(D,t,'ir')*.06;

// ---- Vistas
const T=()=>+$('t').value;
const kpis=(r,extra=[])=>[['Infrarrojo A',n1(r.ir),'mW/cm²'],['UVA',n1(r.uva,2),'mW/cm²'],['UVB',n1(r.uvb,3),'mW/cm²'],['Índice UV',n1(r.uvi),''],['IR/UV',r.e<5?'–':n1(rat(r.ir,r.uv)??0),''],['Rojo/azul',r.e<5?'–':n1(rat(r.red,r.blue)??0,2),''],...extra].map(k=>`<div><dt>${k[0]}</dt><dd>${k[1]} <small>${k[2]}</small></dd></div>`).join('');
const maxS=D=>Math.max(...D.map(r=>r.c.S?Math.max(...r.c.S.slice(0,66)):0));
function viewHoy(){
  const t=T(),r=D[t/5];$('clock').textContent=hm(t);
  if(view==='hoy'){drawSpec('sp','spn',D,t,r.c.S,'cielo despejado',D.mx);
    now();strip();goal();dayData(r,t)}
  if(view==='graficos')ALL.forEach(k=>drawChart('g'+k,k));
}
// ---- Sesiones: se guardan los datos de entrada y el resultado, para poder recalcular
const SES='solar-sesiones',VIVO='solar-en-curso',MLOG='solar-manana';
const sesiones=()=>store.get(SES,[]);
{ // pasa el registro viejo (minutos sueltos) al formato de sesiones, una sola vez
  const old=store.get('solar-registro',null);
  if(old){const S=sesiones();for(const[d,L]of Object.entries(old))for(const x of L)S.push({id:'v'+d+x.t+'-'+S.length,date:d,t:x.t,m:x.m,ir:x.ir,uv:x.uv||0,ui:x.ui,wx:'viejo'});store.set(SES,S);try{localStorage.removeItem('solar-registro')}catch{}}
}
const dayAdd=(d,n)=>new Date(Date.parse(d+'T00:00Z')+n*864e5).toISOString().slice(0,10);
const total=(d,S=sesiones())=>S.filter(x=>x.date===d).reduce((a,x)=>({ir:a.ir+x.ir,uv:a.uv+x.uv,ui:a.ui+x.ui,m:a.m+x.m,n:a.n+1}),{ir:0,uv:0,ui:0,m:0,n:0});
const morning=d=>sesiones().filter(x=>x.date===d).reduce((a,x)=>a+clamp(600-x.t,0,x.m),0)+(store.get(MLOG,{})[d]||[]).reduce((a,x)=>a+x,0);
const fecha=(d,o={weekday:'short',day:'numeric',month:'numeric'})=>new Date(d+'T00:00Z').toLocaleDateString('es-AR',{...o,timeZone:'UTC'});
const METAS=[{k:'ir',i:'dose',def:30,lo:1,hi:500,u:'J/cm²',n:'infrarrojo',c:'ir',f:(D,t)=>irMin(D,t)},{k:'ui',i:'ui',def:8000,lo:100,hi:50000,u:'UI',n:'vitamina D',c:'uv',f:(D,t)=>uiMin(D,t)}];
const metaDe=M=>num(M.i,M.lo,M.hi,M.def);
function bars(id,n,M=METAS[0]){
  const g=metaDe(M),S=sesiones(),w=$(id).clientWidth,H=+$(id).getAttribute('height'),B=H-18;if(!w)return;
  const V=[...Array(n)].map((_,i)=>{const d=dayAdd(today.date,i-n+1);return{d,v:total(d,S)[M.k]}}),mx=Math.max(g*1.15,...V.map(x=>x.v)),bw=w/n,Y=v=>B-v/mx*(B-16);
  $(id).innerHTML=V.map((x,i)=>`<g><title>${fecha(x.d)}: ${n1(x.v,M.k==='ui'?0:1)} ${M.u}</title><rect x="${i*bw}" y="0" width="${bw}" height="${H}" fill="transparent"/>${x.v?`<rect x="${i*bw+bw*.18}" y="${Y(x.v)}" width="${bw*.64}" height="${B-Y(x.v)}" rx="3" fill="var(--${M.c})" opacity="${x.v>=g?1:.5}"/>`:''}<text x="${(i+.5)*bw}" y="${H-2}" text-anchor="middle" ${i===n-1?'style="fill:var(--ink);font-weight:700"':''}>${n>7&&(n-1-i)%2?'':i===n-1?'hoy':fecha(x.d,n>7?{day:'numeric'}:{weekday:'short'})}</text></g>`).join('')+`<path d="M0 ${B}H${w}" stroke="var(--mut)"/><path d="M0 ${Y(g)}H${w}" stroke="var(--ink)" stroke-dasharray="3 4"/>`+V.map((x,i)=>x.v?`<text class="bl" x="${(i+.5)*bw}" y="${Y(x.v)-3}" text-anchor="middle">${n1(x.v,0)}</text>`:'').join('');
}
$('metas').innerHTML=METAS.map(M=>`<div class="goal"><svg class="ring" id="r-${M.k}" viewBox="0 0 118 118" role="img" aria-label="Avance del objetivo de ${M.n}"></svg><div><h2 id="gh-${M.k}"></h2><p id="gp-${M.k}" class="s"></p><p id="wk-${M.k}" class="s"></p></div><svg class="b7" id="b7-${M.k}" height="76" role="img" aria-label="${M.n} de los últimos 7 días contra tu meta"></svg></div>`).join('');
function goal(){
  const S=sesiones(),h=total(today.date,S),t=T();
  for(const M of METAS){
    const g=metaDe(M),s=h[M.k],V=d=>total(d,S)[M.k],m=s<g?minsTo(D,t,g-s,M.f):0;
    $('r-'+M.k).innerHTML=`<circle cx="59" cy="59" r="49" fill="none" stroke="var(--line)" stroke-width="13"/><circle cx="59" cy="59" r="49" fill="none" stroke="var(--${M.c})" stroke-width="13" pathLength="100" stroke-dasharray="${clamp(s/g,0,1)*100} 100" transform="rotate(-90 59 59)"/><text x="59" y="67" text-anchor="middle">${Math.round(s/g*100)} %</text>`;
    $('gh-'+M.k).textContent=`${n1(s,0)} de ${n1(g,0)} ${M.u} de ${M.n}`;
    $('gp-'+M.k).textContent=s>=g?'Objetivo cumplido.':m?`Saliendo a las ${hm(t)} te ${m==1?'falta 1 minuto':`faltan ${m} minutos`} al sol.`:`Saliendo a las ${hm(t)} no llegás antes de que se vaya el sol.`;
    const ok=[...Array(7)].filter((_,i)=>V(dayAdd(today.date,i-6))>=g).length,av=[...Array(7)].reduce((a,_,i)=>a+V(dayAdd(today.date,i-7)),0)/7;
    let st=0,d=s>=g?today.date:dayAdd(today.date,-1);while(V(d)>=g){st++;d=dayAdd(d,-1)}
    $('wk-'+M.k).textContent=`Semana: ${ok} de 5 días cumplidos${ok>=5?', lograda':''}.${st>1?` Racha: ${st} días seguidos.`:''}${av?` Hoy vas ${s>=av?'por encima':'por debajo'} de tu promedio diario de la semana anterior (${n1(av,0)} ${M.u}).`:''}`;
    bars('b7-'+M.k,7,M);
  }
}
const cache={};
async function dayFor(date,face,place){ // el día calculado con el clima de esa fecha
  const key=P.name+date;
  if(date===today.date&&W)cache[key]={w:W,c:cond};
  cache[key]??=await(async()=>{const w=await weather(P,date);return{w,c:conditions(P,date,w)}})();
  const{w,c}=cache[key];if(!w)delete cache[key];
  return{D:buildDay({...c,facing:place==='abierta'?'shade':place==='arbol'?false:{0:false,1:true,2:'walk'}[face]}),w};
}
const SCREEN=.4; // con protector: UV que llega a la piel, aproximado
function sessionOf(D,x){let ir=0,uv=0,ui=0;for(let j=0;j<x.m&&x.t+j<1439;j++){ir+=at(D,x.t+j,'ir')*.06;uv+=at(D,x.t+j,'ery')*60;ui+=uiMin(D,x.t+j,x.area,x.med)}const k=(x.fps?SCREEN:1)*(x.place==='arbol'?1/3:1);if(x.place==='arbol')ir=0;return{ir,uv:uv*k,ui:ui*k}}
// Hasta el 31/12/2026 "Caminando" se calculaba como de frente al sol: rehace las sesiones guardadas así
async function fixWalk(){
  for(const x of sesiones().filter(x=>x.face==='2'&&!x.place&&x.city===P.name)){
    const{D:Q,w}=await dayFor(x.date,'2','sol');if(!w)continue;
    const s=sessionOf(Q,x),S=sesiones(),y=S.find(z=>z.id===x.id);if(!y)continue;
    Object.assign(y,{ir:+s.ir.toFixed(2),uv:+s.uv.toFixed(1),ui:Math.round(s.ui),place:'sol'});store.set(SES,S);render();
  }
}
let draft=null,dr=0;
const formIn=()=>{const[h,m]=($('st0').value||'12:00').split(':').map(Number);return{date:$('sd').value,t:h*60+m,m:Math.round(num('sm',1,720,20)),face:$('sf').value,area:+$('sa').value,fps:$('sp0').value==='1',place:$('spl').value,ft:+$('ft').value,tan:+$('tan').value,med:med()}};
async function preview(){
  const id=++dr,x=formIn();$('sf').disabled=x.place!=='sol';draft=null;$('sok').disabled=true;
  const now=localDay(P.tz);
  if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||x.date>now.date||(x.date===now.date&&x.t+x.m>now.min+1)){$('sr').innerHTML='<p>Esa sesión todavía no terminó. Revisá la fecha, la hora o los minutos.</p>';return}
  if(x.date<dayAdd(now.date,-90)){$('sr').innerHTML='<p>Solo puedo buscar el cielo de los últimos 90 días.</p>';return}
  $('sr').innerHTML='<p>Buscando el sol y las nubes de esa hora…</p>';
  const{D:Q,w}=await dayFor(x.date,x.face,x.place);if(id!==dr)return;
  const s=sessionOf(Q,x);draft={id:Date.now().toString(36),...x,city:P.name,lat:P.lat,lon:P.lon,alt:P.alt,ir:+s.ir.toFixed(2),uv:+s.uv.toFixed(1),ui:Math.round(s.ui),wx:w?(w.live?'vivo':'guardado'):'despejado'};
  $('sr').innerHTML=dose(draft)+(w?'':'<p class="s">No conseguí el clima de ese día: está calculado con cielo despejado, así que puede dar de más.</p>');$('sok').disabled=false;
}
const dose=x=>`<dl><div><dt>Infrarrojo</dt><dd>${x.place==='arbol'?'<small>sin estimar</small>':`${n1(x.ir)} <small>J/cm²</small>`}</dd></div><div><dt>UV</dt><dd>${n1(x.uv/100,2)} <small>SED</small></dd></div><div><dt>De lo que enrojece tu piel</dt><dd>${n1(x.uv/(x.med||med())*100,0)} <small>%</small></dd></div><div><dt>Vitamina D</dt><dd>${n1(x.ui,0)} <small>UI</small></dd></div></dl>`;
function openForm(x){
  $('sform').hidden=false;$('sd').max=today.date;$('sd').min=dayAdd(today.date,-90);$('sd').value=x.date;$('st0').value=hm(x.t);$('sm').value=x.m;$('sf').value=x.face??$('face').value;{const a=x.area??+$('area').value;$('sa').value=[...$('sa').options].find(o=>+o.value===a)?.value??$('area').value}$('sp0').value=x.fps?'1':'0';$('spl').value=x.place||'sol';preview();
}
function closeForm(){$('sform').hidden=true;draft=null;dr++}
const vivo=()=>store.get(VIVO,null);
function sesView(){
  const v=vivo(),S=sesiones().slice().sort((a,b)=>b.date.localeCompare(a.date)||b.t-a.t);
  $('sask').hidden=!!v||!$('sform').hidden;$('slive').hidden=!v||!$('sform').hidden;if(v){$('lpl').value=v.place||'sol';tick(true)}
  bars('b14',14);blood();
  $('sl').innerHTML=S.slice(0,60).map(x=>`<li><b>${fecha(x.date)}, ${hm(x.t)}</b><span>${x.m} min${x.city?', '+esc(x.city):''}${x.place==='abierta'?', sombra abierta':x.place==='arbol'?', bajo un árbol':''}${x.wx==='despejado'?', sin dato de nubes':''}</span><span>${x.place==='arbol'?'IR sin estimar':n1(x.ir,0)+' J/cm² de IR'} · ${n1(x.uv/100,2)} SED · ${n1(x.ui,0)} UI</span><button type="button" data-del="${esc(x.id)}" aria-label="Borrar la sesión del ${fecha(x.date)}, ${hm(x.t)}">Borrar</button></li>`).join('')||'<li>Todavía no hay sesiones. La primera aparece acá.</li>';
}
// ---- Vitamina D en sangre (modelo en vitd-sangre.js). Usa SED, piel y MED de cada sesión, no las UI.
const ANA='solar-analiticas',dia=d=>Date.parse(d+'T00:00Z')/864e5,labs=()=>store.get(ANA,[]).sort((a,b)=>b.date.localeCompare(a.date));
function blood(){
  const A=labs(),L=A[0],S=sesiones().filter(x=>x.uv>0&&(!L||x.date>=L.date)),hoy=dia(today.date);
  $('al').innerHTML=A.map((x,i)=>`<li><b>${n1(x.ng,0)} ng/mL</b><span>${fecha(x.date,{day:'numeric',month:'numeric',year:'numeric'})}</span><button type="button" data-lab="${i}" aria-label="Borrar la analítica del ${fecha(x.date)}">Borrar</button></li>`).join('');
  if(!L&&!S.length){$('bv').textContent='Sin datos';$('bsn').textContent='Registrá sesiones durante 30 días o cargá una analítica.';return}
  const r=vitDSangre({hoy,analitica:L?{dia:dia(L.date),valor:L.ng*2.496}:null,sesiones:S.map(x=>({dia:dia(x.date),sed:x.uv/100,area:x.area||.25,med:x.med||med()})),suplementoUI:num('sup',0,10000,0)}),g=r.ng,f=v=>v>60?'más de 60':n1(v,0),R=g.min>60?'más de 60':`${n1(g.min,0)} a ${f(g.max)}`;
  if(!r.listo){const k=30-r.dias;$('bv').textContent=k===1?'Falta 1 día':`Faltan ${k} días`;$('bsn').textContent=`Hacen falta 30 días de registro y tu primera sesión es del ${fecha(S.reduce((a,x)=>x.date<a?x.date:a,today.date))}. Con una analítica te lo calculo ya.`;return}
  $('bv').textContent=(L?`${g.medio>60?'Más de 60':'Unos '+n1(g.medio,0)}`:R[0].toUpperCase()+R.slice(1))+' ng/mL';
  $('bsn').textContent=L?`Rango probable: ${R}. Parte de tu analítica del ${fecha(L.date)} y ${S.length===1?'la sesión registrada':`las ${S.length} sesiones registradas`} desde entonces: el sol que no anotes no cuenta.`:'Muy aproximado: parte de un valor inicial supuesto, que a los 30 días todavía pesa mucho. Con una analítica mejora.';
}
let ld=null;
async function tick(full){
  const v=vivo();$('run').hidden=!v;if(!v)return;
  const s=Math.max(0,Math.floor((Date.now()-v.ms)/1000)),c=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  $('run').textContent=`Sesión en curso, ${c}`;if(view!=='sesiones')return;$('lc').textContent=c;
  if(full||s%10===0){const k=v.date+v.face+v.place+(W?1:0);if(ld?.k!==k)ld={k,...await dayFor(v.date,v.face,v.place)};$('ls').innerHTML=dose({...sessionOf(ld.D,{...v,m:Math.max(1,Math.floor(s/60))}),med:v.med,place:v.place})}
}
function table(){
  const g=num('dose',1,500,30),u=num('ui',100,50000,8000),R=[];
  for(let t=0;t<1440;t+=60){if(D[t/5].e<5)continue;const m=minsTo(D,t,g,irMin);R.push({t,m,v:minsTo(D,t,u,uiMin),p:m?session(D,t,m).uv/med()*100:null})}
  const X=k=>Math.max(1,...R.map(r=>r[k]||0)),a=X('m'),b=X('v'),c=X('p'),cell=(v,M,col,suf='')=>v==null?'<td>No llega</td>':`<td>${n1(v,0)}${suf}<i style="width:${v/M*100}%;background:var(--${col})"></i></td>`;
  $('tb').innerHTML=R.map(r=>`<tr><td><b>${hm(r.t)}</b></td>${cell(r.m,a,'ir')}${cell(r.v,b,'rb')}${cell(r.p,c,'uv',' %')}</tr>`).join('')||'<tr><td colspan="4">El sol no supera los 5° hoy.</td></tr>';
  $('tn').textContent=`${P.name}, con el cielo de hoy. Tu piel se enrojece con unos ${n1(med(),0)} J/m² de UV acumulado.`;
}
function windows(){
  win=[];const L=num('lim',1,99,99);let w=null;if(L<99)for(const r of D){if(r.e>=5&&r.uvi<=L)w?w[1]=r.t:win.push(w=[r.t,r.t]);else w=null}
  return L;
}
const cloudWord=c=>{const x=c.f*(1-c.cf);return x<.06?'despejado':x<.2?'algunas nubes':x<.42?'parcialmente nublado':x<.7?'nublado':'muy nublado'};
// Lo principal: nivel de UV y de IR/UV en este momento, y qué conviene hacer
const LV=['Muy bajo','Bajo','Medio','Alto','Muy alto'],lvl=(v,c)=>c.filter(x=>v>=x).length;
const uvL=v=>lvl(v,[1,3,6,8]),qL=q=>q>qref()?q>1.8*qref()?4:3:lvl(q/qref(),[.6,.8]);
function advice(r,t){
  const g=num('dose',1,500,30),left=g-total(today.date).ir,L=num('lim',1,99,99),q=ratio(r),mg=num('mg',5,180,30),m=Math.round(morning(today.date));
  const next=D.find(x=>x.t>t&&ratio(x)>qref()&&x.uvi<=L),wait=next?` El IR/UV sube a alto a las ${hm(next.t)}.`:'';
  if(r.e<=0){const bed=tm('bed','23:30'),on=mod(t-bed+180)<180;return on?'Bajá las luces: en menos de 3 horas te dormís.':D.sun.up!=null&&t<D.sun.up?`Todavía no hay sol. Amanece a las ${hm(D.sun.up)}.`:'Ya no hay sol. Mañana hay otra oportunidad.'}
  if(r.uvi>L)return`El UV está arriba del máximo que elegiste.${wait}`;
  if(t<600&&m<mg)return`Buen momento para la luz de mañana: te faltan ${mg-m} minutos.`;
  if(left<=0)return'Ya cumpliste tu meta de infrarrojo de hoy.';
  const k=minsTo(D,t,left,irMin);
  if(q>qref())return'Buen momento para sumar infrarrojo'+(k?`: ${k} minutos al sol completan tu meta.`:', aunque hoy no llegás a completar la meta.');
  const top=Math.max(...D.map(x=>x.uvb));
  if(r.uvi>=3&&r.uvb>=.85*top){const u=num('ui',100,50000,8000),n=minsTo(D,t,u,uiMin);return`Buen momento para vitamina D${n?`: ${n} minutos para ${n1(u,0)} UI`:''}.${wait}`}
  return next?`Para infrarrojo con menos UV, esperá a las ${hm(next.t)}.`:k?`Hoy el IR/UV ya no sube a alto. Desde ahora, ${k} minutos al sol completan tu meta.`:'Hoy ya no llegás a completar tu meta de infrarrojo.';
}
function now(){
  const t=clamp(Math.floor(localDay(P.tz).min/5)*5,0,1435),r=D[t/5],q=ratio(r);
  const tile=(n,i,txt)=>`<div class="tile"><h2>${n}</h2><b>${i<0?txt:LV[i]}</b><span class="mt" aria-hidden="true">${LV.map((_,j)=>`<i class="${j===i?'on':''}"></i>`).join('')}</span><span>${i<0?'':txt}</span></div>`;
  $('nh').textContent=`Ahora, ${hm(t)}`;
  $('nt').innerHTML=tile('Nivel UV',r.e>0?uvL(r.uvi):-1,r.e>0?`Índice ${n1(r.uvi)}`:'Sin sol')+tile('Ratio IR/UV',q>0?qL(q):-1,q>0?`${n1(q)}, promedio ${n1(qref())}`:r.e>0?'Sol muy bajo':'Sin sol');
  $('nd').textContent=advice(r,t);
}
function headline(){windows();if(view==='momentos')moments()}
function dayData(r,t){
  $('kh').textContent=hm(t);$('k').innerHTML=kpis(r);
  t=localDay(P.tz).min;r=D[Math.floor(t/5)];$('kn').textContent=hm(t); // el clima es siempre el de ahora, no el de la hora elegida
  const s=D.sun,c=cond.cloud(t),h=k=>{const A=W?.[k],i=t/60,v=A&&(hourly(A,t,null)??A[Math.ceil(i)]??A[Math.floor(i)]);return v==null?null:n1(v,0)},row=L=>L.filter(x=>x[1]!=null).map(x=>`<div><dt>${x[0]}</dt><dd>${x[1]} <small>${x[2]||''}</small></dd></div>`).join('');
  $('k3').innerHTML=row([['Cielo',r.e>0?`<span class="w">${cloudWord(c)}</span>`:'<span class="w">de noche</span>'],['Temperatura',h('temp'),'°C'],['Humedad',h('rh'),'%'],['Nubes',h('cc'),'%'],['Ozono',Math.round(cond.ozone*1000),cond.ozd?'DU':'DU, promedio'],['Amanecer',s.up!=null?hm(s.up):null],['Mediodía solar',hm(s.top)],['Atardecer',s.dn!=null?hm(s.dn):null]]);
  const q=[!W&&'Sin pronóstico para hoy: calculado con cielo despejado.',window.claude?'Esta copia no puede consultar el clima. Temperatura, humedad y nubes aparecen en maurolucero03.github.io/espectro-solar.':W&&!W.temp?'No pude traer temperatura, humedad ni nubes: el servicio de clima no respondió. Probá recargar más tarde.':W?`Es un pronóstico de ${W.met?'MET Norway':'Open-Meteo'}, no una medición: puede errar algunos grados.`:''].filter(Boolean).join(' ');
  $('sub').textContent=q;$('sub').hidden=!q;
}
// Simulador
const simCloud=n=>{const x=n/100;return x<=0?{f:0,cf:1}:{f:Math.min(1,x*1.5),cf:clamp(.75-.65*x,.1,1)}}; // 0 despejado, 100 muy cubierto
function simParams(date,cloud){const c=simCloud(cloud),aod=num('aod',0,2,.1),alt=num('alt',0,6000,0),wat=pw(20,num('hm',10,100,60))*Math.exp(-alt/2200);return{...P,alt,date,ozone:num('oz',100,500,300)/1000,water:()=>wat,aod:()=>aod,cloud:()=>c,facing:facing()}}
function simCalc(){
  const n=num('cl',0,100,0),date=/^\d{4}-\d\d-\d\d$/.test($('date').value)?$('date').value:today.date,y=date.slice(0,4),m=$('cmp').value;
  DS=buildDay(simParams(date,n));DR=m==='jun'||m==='dic'?buildDay(simParams(y+(m==='jun'?'-06-21':'-12-21'),n)):null;
  $('clo').textContent=n?n+' %':'Despejado';$('hmo').textContent=num('hm',10,100,60)+' %';simDraw();
}
function simDraw(){
  if(view!=='simulador'||!DS.length)return;
  const t=+$('t2').value,r=DS[t/5],m=$('cmp').value,topr=DS.reduce((a,q)=>q.e>a.e?q:a);
  const[ref,nm]=m==='clear'?[r.c.S,'cielo despejado']:m==='top'?[topr.S,'el sol más alto del día']:[DR[t/5].S,(m==='jun'?'el 21 de junio':'el 21 de diciembre')+' a la misma hora'];
  $('clock2').textContent=hm(t);$('simc').textContent=P.name;
  drawSpec('sp2','spn2',DS,t,ref,nm,Math.max(maxS(DS),DR?maxS(DR):0));
  const a=minsTo(DS,t,num('dose',1,500,30),irMin),b=minsTo(DS,t,num('ui',100,50000,8000),uiMin);
  $('k2').innerHTML=kpis(r,[[`Para ${n1(num('dose',1,500,30),0)} J/cm² de IR`,a??'No llega',a?'min':''],[`Para ${n1(num('ui',100,50000,8000),0)} UI`,b??'No llega',b?'min':'']]);
}
function simReset(){$('date').value=today.date;$('alt').value=P.alt;$('oz').value=Math.round((cond?.ozone||.3)*1000);$('cl').value=0;$('hm').value=60;$('aod').value='.1';$('t2').value=$('t').value}
function recompute(){D=buildDay({...cond,facing:facing()});D.mx=maxS(D);D.sun=sunTimes();headline();render()}
function render(){viewHoy();if(view==='tiempos')table();if(view==='momentos')moments();if(view==='reloj')clock();if(view==='sesiones')sesView();if(view==='simulador')simDraw()}
let run=0,leido=0,elegida=false; // elegida: la persona movió la hora a mano
const ahora=()=>{const n=Math.floor(localDay(P.tz).min/5)*5;return D[n/5].e>=2?n:D.reduce((a,r)=>r.e>a.e?r:a).t};
async function load(jump=true,fondo=false){
  const id=++run;leido=Date.now();if(jump)elegida=false;today=localDay(P.tz);save();fillCities();for(const e of document.querySelectorAll('.cn'))e.textContent=P.name;
  const apply=w=>{W=w;cond=conditions(P,today.date,w);
    if(jump){D=buildDay({...cond,facing:facing()});$('t').value=ahora()}
    if(!fondo)simReset();recompute();simCalc();
    $('src').textContent=!w?'No hay pronóstico disponible para hoy en esta ciudad, así que se muestra un cielo despejado.':(w.live?(w.met?'Pronóstico en vivo de Copernicus (CAMS) vía Open-Meteo. Temperatura, humedad y nubes: MET Norway, con licencia CC BY 4.0.':'Pronóstico en vivo de Open-Meteo y Copernicus (CAMS).'):`Pronóstico de Copernicus (CAMS) guardado el ${new Date(w.emitido).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'})}. Esta vista no puede consultar internet: no trae temperatura ni humedad, y las nubes se deducen de cuánto frenan el UV.`)};
  if(!cond||cond.name!==P.name)apply(null);
  const w=await weather(P,today.date);if(id===run)apply(w);
  if(w?.live){$('otra').hidden=$('ql').hidden=false;$('gps').hidden=!(navigator.geolocation&&!window.claude)}
}
function go(){const h=location.hash.slice(1);view=['hoy','sesiones','momentos','simulador','reloj','graficos','tiempos','datos'].includes(h)?h:'hoy';
  for(const e of document.querySelectorAll('[data-v]'))e.hidden=e.dataset.v!==view;
  for(const a of $('nav').children)a.getAttribute('href')==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');if(D.length)render()}

// ---- Eventos
$('city').addEventListener('change',e=>{P=cities[e.target.value];load()});
const addCity=c=>{const i=cities.findIndex(x=>x.name===c.name);if(i>=0)cities.splice(i,1,c);else cities.push(c);store.set('solar-ciudades',cities.slice(C.length));P=c;$('res').innerHTML='';$('q').value='';load()};
let qt;$('q').addEventListener('input',e=>{clearTimeout(qt);const v=e.target.value.trim();if(v.length<3){$('res').innerHTML='';return}
  qt=setTimeout(async()=>{let r=[];try{r=(await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=5&language=es&name='+encodeURIComponent(v))).results||[]}catch{}
    if($('q').value.trim()!==v)return;$('res').innerHTML=r.map((x,i)=>`<button type="button" data-i="${i}">${esc([x.name,x.admin1,x.country].filter(Boolean).join(', '))}</button>`).join('')||'<span>Sin resultados</span>';
    $('res').onclick=e=>{const x=r[e.target.dataset?.i];if(x)addCity({name:x.name+(x.admin1&&x.admin1!==x.name?', '+x.admin1:''),lat:x.latitude,lon:x.longitude,alt:x.elevation||0,tz:x.timezone})}},350)});
$('gps').addEventListener('click',()=>navigator.geolocation.getCurrentPosition(p=>addCity({name:'Mi ubicación',lat:+p.coords.latitude.toFixed(2),lon:+p.coords.longitude.toFixed(2),alt:Math.max(0,Math.round(p.coords.altitude||0)),tz:Intl.DateTimeFormat().resolvedOptions().timeZone}),()=>{$('res').textContent='No pude obtener la ubicación. Buscá tu ciudad.'}));
$('t').addEventListener('input',()=>{elegida=true;viewHoy()});$('t2').addEventListener('input',simDraw);
for(const i of['cl','hm','date','cmp','aod','alt','oz'])$(i).addEventListener('input',()=>{simCalc();save()});
$('rs').addEventListener('click',()=>{simReset();simCalc()});
for(const i of['ft','tan','area','dose','ui','lim','mg','bed','wake','sup'])$(i).addEventListener('input',()=>{save();headline();render()});
$('face').addEventListener('change',()=>{save();recompute();simCalc()});
$('hl').addEventListener('click',e=>{const b=e.target.closest('button');if(b){const i=+b.dataset.i;sel=sel===i?null:i;clock();$('hl').querySelector(`[data-i="${i}"]`).focus()}});
const px=e=>e.clientX-e.currentTarget.getBoundingClientRect().left;
// Los gráficos responden al clic o al toque, y a arrastrar con el botón apretado; pasar el mouse no cambia nada
function press(id,f){const el=$(id);el.style.cursor='pointer';el.addEventListener('pointerdown',e=>{if(e.button)return;f(px(e));try{el.setPointerCapture(e.pointerId)}catch{}});el.addEventListener('pointermove',e=>{if(e.buttons&1)f(px(e))})}
for(const[id,f]of[['sp',viewHoy],['sp2',simDraw]])press(id,x=>{hov[id]=$(id)._x?.(x);f()});
for(const id of['st',...ALL.map(k=>'g'+k)])press(id,x=>{const t=$(id)._t?.(x);if(t!=null){elegida=true;$('t').value=t;viewHoy()}});
$('s0').addEventListener('click',()=>{const n=localDay(P.tz);store.set(VIVO,{ms:Date.now(),date:n.date,t:n.min,face:$('face').value,area:+$('area').value,med:med()});sesView()});
$('s1').addEventListener('click',()=>{const n=localDay(P.tz).min;openForm({date:today.date,t:Math.max(0,Math.floor((n-30)/5)*5),m:Math.min(20,n)});sesView()});
$('lend').addEventListener('click',()=>{const v=vivo();openForm({date:v.date,t:v.t,m:clamp(Math.round((Date.now()-v.ms)/6e4),1,720),face:v.face,area:v.area,place:v.place});sesView()});
$('lpl').addEventListener('change',()=>{const v=vivo();if(v){v.place=$('lpl').value;store.set(VIVO,v);tick(true)}});
$('lno').addEventListener('click',()=>{store.set(VIVO,null);tick();sesView()});
$('sno').addEventListener('click',()=>{closeForm();sesView()});
$('sform').addEventListener('submit',e=>{e.preventDefault();if(!draft)return;const S=sesiones();S.push(draft);store.set(SES,S);store.set(VIVO,null);closeForm();tick();sesView();$('sl').scrollIntoView({block:'nearest'})});
for(const i of['sd','st0','sm','sf','sa','sp0','spl'])$(i).addEventListener('change',preview);
let gone=null;
$('sl').addEventListener('click',e=>{const id=e.target.dataset?.del;if(!id)return;const S=sesiones(),i=S.findIndex(x=>x.id===id);if(i<0)return;gone=S.splice(i,1)[0];store.set(SES,S);sesView();$('back').hidden=false});
$('back').addEventListener('click',()=>{if(gone){const S=sesiones();S.push(gone);store.set(SES,S);gone=null}$('back').hidden=true;sesView()});
$('af').addEventListener('submit',e=>{e.preventDefault();const v=+$('av').value,ng=$('au').value==='nmol'?v/2.496:v,d=$('ad').value;
  if(!(ng>=2&&ng<=200)||!/^\d{4}-\d\d-\d\d$/.test(d)||d>today.date){$('ae').textContent='Revisá la fecha, el valor y la unidad.';return}
  $('ae').textContent='';store.set(ANA,[...labs().filter(x=>x.date!==d),{date:d,ng:+ng.toFixed(1)}]);$('av').value='';$('adet').open=false;blood()});
$('al').addEventListener('click',e=>{const i=e.target.dataset?.lab;if(i==null)return;const A=labs();A.splice(+i,1);store.set(ANA,A);blood()});
const KEYS=['solar2',SES,MLOG,'solar-ciudades','solar-analiticas'];
$('exp').addEventListener('click',()=>{const o={app:'espectro-solar',v:1};for(const k of KEYS)o[k]=store.get(k,null);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.download=`espectro-solar-${today.date}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)});
$('imp').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;let ok=false;
  try{const o=JSON.parse(await f.text());if(o.app==='espectro-solar'){const F=['ir','uv','ui','t','m'],N=(Array.isArray(o[SES])?o[SES]:[]).filter(x=>x&&/^\d{4}-\d\d-\d\d$/.test(x.date)&&F.every(k=>Number.isFinite(x[k]))),S=sesiones(),has=new Set(S.map(x=>x.id));for(const x of N)if(!has.has(x.id))S.push(x);store.set(SES,S);const la=(Array.isArray(o[ANA])?o[ANA]:[]).filter(x=>x&&/^\d{4}-\d\d-\d\d$/.test(x.date)&&Number.isFinite(x.ng)),ya=labs();store.set(ANA,[...ya,...la.filter(x=>!ya.some(y=>y.date===x.date))]);ok=true;$('imn').textContent=`Listo: ${N.length} sesiones en el respaldo, sin duplicar las que ya tenías.`}}catch{}
  if(!ok)$('imn').textContent='Ese archivo no es un respaldo de esta app.';e.target.value='';render()});
setInterval(()=>tick(),1000);
addEventListener('hashchange',()=>{go();scrollTo(0,0)});
let lw=0;const ro=new ResizeObserver(()=>{if(innerWidth!==lw){lw=innerWidth;if(D.length)render()}});ro.observe(document.body);
if(window.claude)$('bk').hidden=true;
else if(location.protocol==='https:')document.head.insertAdjacentHTML('beforeend','<link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icono-192.png">');
go();load().then(fixWalk);tick();
// Al día: cada 5 minutos, y al volver a la app, la hora avanza sola; el clima se vuelve a pedir cada media hora
function alDia(){
  if(!D.length)return;
  if(localDay(P.tz).date!==today.date)return load();
  if(Date.now()-leido>18e5)return load(!elegida,true);
  if(!elegida)$('t').value=ahora();render();
}
setInterval(alDia,3e5);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)alDia()});
