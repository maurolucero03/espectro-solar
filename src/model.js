// Modelo de cielo despejado SPECTRL2 (Bird y Riordan, 1984, NREL TR-215-2436).
// Portado de pvlib-python (BSD-3) y validado contra esa implementación.
const WL=[300,305,310,315,320,325,330,335,340,345,350,360,370,380,390,400,410,420,430,440,450,460,470,480,490,500,510,520,530,540,550,570,593,610,630,656,667.6,690,710,718,724.4,740,752.5,757.5,762.5,767.5,780,800,816,823.7,831.5,840,860,880,905,915,925,930,937,948,965,980,993.5,1040,1070,1100,1120,1130,1145,1161,1170,1200,1240,1270,1290,1320,1350,1395,1442.5,1462.5,1477,1497,1520,1539,1558,1578,1592,1610,1630,1646,1678,1740,1800,1860,1920,1960,1985,2005,2035,2065,2100,2148,2198,2270,2360,2450,2500,2600,2700,2800,2900,3000,3100,3200,3300,3400,3500,3600,3700,3800,3900,4000];
const ET=[0.5359,0.5583,0.622,0.6927,0.7151,0.8329,0.9619,0.9319,0.9006,0.9113,0.9755,0.9759,1.1199,1.1038,1.0338,1.4791,1.7013,1.7404,1.5872,1.837,2.005,2.043,1.987,2.027,1.896,1.909,1.927,1.831,1.891,1.898,1.892,1.84,1.768,1.728,1.658,1.524,1.531,1.42,1.399,1.374,1.373,1.298,1.269,1.245,1.223,1.205,1.183,1.148,1.091,1.062,1.038,1.022,0.9987,0.9472,0.8932,0.8682,0.8297,0.8303,0.814,0.7869,0.7683,0.767,0.7576,0.6881,0.6407,0.6062,0.5859,0.5702,0.5641,0.5442,0.5334,0.5016,0.4775,0.4427,0.44,0.4168,0.3914,0.3589,0.3275,0.3175,0.3073,0.3004,0.2928,0.2755,0.2721,0.2593,0.2469,0.244,0.2435,0.2348,0.2205,0.1908,0.1711,0.1445,0.1357,0.123,0.1238,0.113,0.1085,0.0975,0.0924,0.0824,0.0746,0.0683,0.0638,0.0495,0.0485,0.0386,0.0366,0.032,0.0281,0.0248,0.0221,0.0196,0.0175,0.0157,0.0141,0.0127,0.0115,0.0104,0.0095,0.0086];
const KW=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.075,0,0,0,0,0.016,0.0125,1.8,2.5,0.061,0.0008,0.0001,1e-05,1e-05,0.0006,0.036,1.6,2.5,0.5,0.155,1e-05,0.0026,7,5,5,27,55,45,4,1.48,0.1,1e-05,0.001,3.2,115,70,75,10,5,2,0.002,0.002,0.1,4,200,1000,185,80,80,12,0.16,0.002,0.0005,0.0001,1e-05,0.0001,0.001,0.01,0.036,1.1,130,1000,500,100,4,2.9,1,0.4,0.22,0.25,0.33,0.5,4,80,310,15000,22000,8000,650,240,230,100,120,19.5,3.6,3.1,2.5,1.4,0.17,0.0045];
const KO=[10,4.8,2.7,1.35,0.8,0.38,0.16,0.075,0.04,0.019,0.007,0,0,0,0,0,0,0,0,0,0.003,0.006,0.009,0.014,0.021,0.03,0.04,0.048,0.063,0.075,0.085,0.12,0.119,0.12,0.09,0.065,0.051,0.028,0.018,0.015,0.012,0.01,0.008,0.007,0.006,0.005,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
const KM=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.15,0,0,0,0,0,0,4,0.35,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.05,0.3,0.02,0.0002,0.00011,1e-05,0.05,0.011,0.005,0.0006,0,0.005,0.13,0.04,0.06,0.13,0.001,0.0014,0.0001,1e-05,1e-05,0.0001,0.001,4.3,0.2,21,0.13,1,0.08,0.001,0.00038,0.001,0.0005,0.00015,0.00014,0.00066,100,150,0.13,0.0095,0.001,0.8,1.9,1.3,0.075,0.01,0.00195,0.004,0.29,0.025];

const RAD=Math.PI/180,sind=x=>Math.sin(x*RAD),cosd=x=>Math.cos(x*RAD);

// Posición del sol (algoritmo NOAA). ms = instante UTC.
function sunPos(ms,lat,lon){
  const T=(ms/86400000+2440587.5-2451545)/36525;
  const L=(280.46646+T*(36000.76983+T*.0003032))%360,M=357.52911+T*(35999.05029-.0001537*T);
  const e=.016708634-T*(.000042037+.0000001267*T);
  const C=sind(M)*(1.914602-T*(.004817+.000014*T))+sind(2*M)*(.019993-.000101*T)+sind(3*M)*.000289;
  const om=125.04-1934.136*T,lam=L+C-.00569-.00478*sind(om);
  const ob=23+(26+(21.448-T*(46.815+T*(.00059-T*.001813)))/60)/60+.00256*cosd(om);
  const dec=Math.asin(sind(ob)*sind(lam))/RAD,y=Math.tan(ob/2*RAD)**2;
  const eot=4/RAD*(y*sind(2*L)-2*e*sind(M)+4*e*y*sind(M)*cosd(2*L)-.5*y*y*sind(4*L)-1.25*e*e*sind(2*M));
  const min=(ms/60000)%1440,ha=(((min+eot+4*lon)/4-180)%360+540)%360-180;
  const h=Math.asin(sind(lat)*sind(dec)+cosd(lat)*cosd(dec)*cosd(ha))/RAD;
  let r=0;if(h>-1)r=1.02/Math.tan((h+10.3/(h+5.11))*RAD)/60; // refracción
  return h+r;
}

// Ozono climatológico por latitud y fecha (Van Heuklon, 1979), en atm-cm.
function ozone(lat,lon,doy){
  const n=lat>=0,[A,B,C,F,H,I]=n?[150,1.28,40,-30,3,lon>0?20:0]:[100,1.5,30,152.625,2,-75];
  return (235+(A+C*sind(.9865*(doy+F))+20*sind(H*(lon+I)))*sind(B*lat)**2)/1000;
}

// Espectro en W/m²/nm sobre una superficie. elev = altura aparente del sol (°).
// o: {alt, ozone, water, aod, doy, facing (true: de frente al sol; false: horizontal), albedo}
function spectrum(elev,o){
  if(elev<=0)return WL.map(()=>0);
  const z=90-elev,cz=cosd(z),P=o.pressure??101325*Math.exp(-o.alt/8434);
  const am=1/(cz+.50572*(96.07995-z)**-1.6364),b=2*Math.PI*(o.doy-1)/365;
  const D=1.00011+.034221*Math.cos(b)+.00128*Math.sin(b)+.000719*Math.cos(2*b)+.000077*Math.sin(2*b);
  const g=o.albedo??.2,h0=22/6370,Mo=(1+h0)/Math.sqrt(cz*cz+2*h0);
  const AL=Math.log(.35),BF=AL*(.0783+AL*(-.3824-AL*.5874)),AF=AL*(1.459+AL*(.1595+AL*.4129));
  const Fs=1-.5*Math.exp((AF+BF*cz)*cz),Fp=1-.5*Math.exp((AF+BF/1.8)/1.8);
  return WL.map((w,i)=>{
    const u=w/1000,tau=o.aod*(w/500)**-1.14,om=.945*Math.exp(-.095*Math.log(w/400)**2);
    const tr=m=>{
      const a=m*P/101300,W=KW[i]*o.water*m,G=KM[i]*a;
      return[Math.exp(-a/(u**4*(115.6406-1.3366/u**2))),Math.exp(-tau*m),Math.exp(-.2385*W/(1+20.07*W)**.45),
        Math.exp(-KO[i]*o.ozone*Mo),Math.exp(-1.41*G/(1+118.3*G)**.45),Math.exp(-om*tau*m),Math.exp(-(1-om)*tau*m)];
    };
    const[Tr,Ta,Tw,To,Tu,Ts,Tb]=tr(am),[r,,w1,,u1,s1,b1]=tr(1.8);
    const E=ET[i]*D,Id=E*Tr*Ta*Tw*To*Tu,cs=w<=450?(u+.55)**1.8:1;
    const rs=u1*w1*b1*(.5*(1-r)+(1-Fp)*r*(1-s1)),k=E*cz*To*Tu*Tw*Tb;
    const Ir=k*(1-Tr**.95)*.5,Ia=k*Tr**1.5*(1-Ts)*Fs;
    const Is=(Ir+Ia+(Id*cz+Ir+Ia)*rs*g/(1-rs*g))*cs,gh=Id*cz+Is;
    if(!o.facing)return gh;
    if(o.facing==='shade')return Is; // sombra abierta: solo la difusa del cielo
    if(o.facing==='walk')return Id*Math.sqrt(1-cz*cz)/Math.PI+(Is+gh*g)/2; // piel vertical, promedio girando
    const Ai=Id/E,Rb=1/Math.max(cz,.01745),v=(1+cz)/2; // Hay-Davies
    return Id+Is*(Ai*Rb+(1-Ai)*v)+gh*g*(1-cz)/2;
  });
}

// Integral por trapecios entre a y b nm (W/m²), con peso opcional.
function band(S,a,b,f){
  let t=0;
  for(let i=1;i<WL.length;i++){
    const x0=Math.max(a,WL[i-1]),x1=Math.min(b,WL[i]);if(x1<=x0)continue;
    const at=x=>{const k=(x-WL[i-1])/(WL[i]-WL[i-1]);return(S[i-1]+k*(S[i]-S[i-1]))*(f?f(x):1)};
    t+=(at(x0)+at(x1))/2*(x1-x0);
  }
  return t;
}
// Espectro de acción eritémico CIE
const eryth=w=>w<=298?1:w<=328?10**(.094*(298-w)):w<=400?10**(.015*(140-w)):0;

// NUBES. f = fracción del tiempo (o del cielo) con el sol tapado, cf = luz visible que pasa la nube.
// 380-700 nm: ajuste empírico de Bartlett y col. (1998). Debajo de 380 nm se deja constante (extrapolado).
// Más de 700 nm: absorción del agua líquida, nube de dos flujos con gotas de 10 µm (aproximación propia).
const KL=[[700,.006],[750,.026],[800,.02],[850,.043],[900,.068],[950,.39],[975,.45],[1000,.36],[1050,.13],[1100,.18],[1150,.88],[1200,1.04],[1250,.9],[1300,1.2],[1350,2.9],[1400,12],[1450,29],[4000,29]]; // 1/cm, aprox.
function cloudT(w,cf,kf=1){
  const v=Math.min(700,Math.max(380,w)),sce=.76+.24*cf+.24*(1-cf)*(v/490)**-4;
  if(w<=700)return cf*sce;
  const j=KL.findIndex(q=>q[0]>=w),[a,b]=[KL[j-1],KL[j]],k=kf*(a[1]+(b[1]-a[1])*(w-a[0])/(b[0]-a[0]));
  const q=.85*k*1e-3,g=.85,tau=(1/cf-1)/(Math.sqrt(3)/2*(1-g)),p=1-(1-q)*g;
  const s=Math.sqrt(q/p),r=(1-s)/(1+s),e=Math.exp(-Math.sqrt(3*q*p)*tau);
  return cf*sce*((1-r*r)*e/(1-r*r*e*e))/cf;
}
// Mezcla cielo despejado y nublado. Con el sol tapado toda la luz es difusa: orientarse casi no cambia.
function cloudy(clear,clearH,elev,c,facing,albedo=.2){
  if(!c.f||elev<=0)return clear;
  const cz=sind(elev),geo=facing==='shade'?1:facing==='walk'?(1+albedo)/2:facing?(1+cz)/2+albedo*(1-cz)/2:1;
  return clear.map((v,i)=>(1-c.f)*v+c.f*clearH[i]*cloudT(WL[i],c.cf)*geo);
}
