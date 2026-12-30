// Estimación de 25(OH)D en sangre desde sesiones de sol. Basado en Diffey 2013 (Br J Nutr, S0007114512005466).
// Unidad interna nmol/L (ng/mL = nmol/L / 2,496). El modelo se hizo para adultos blancos británicos.
// Uso: vitDSangre({hoy, analitica:{dia,valor}|null, sesiones:[{dia, sed, area, med}], suplementoUI, dietaUg})
//   dia = número de día (entero, p. ej. Date/864e5); sed = SED de la sesión; area = fracción de piel (0-1); med = dosis que enrojece, en J/m².
const VD={A:.18,S:.023,f:.15,b:25,g:250,a:.6,ao:1.5};
const vdPool=(t,b,up)=>t<0?0:(1-VD.f)*2**(-t/b)+VD.f*2**(-t/VD.g)-2**(-t/up);
// Una analítica se reparte entre reserva corta y larga como en el equilibrio del modelo.
const vdBase=(t,b)=>{const c=(1-VD.f)*b,l=VD.f*VD.g;return(c*2**(-t/b)+l*2**(-t/VD.g))/(c+l)};
function vdRun(o,c0,d0,k,b){
  const dosis=[],n=o.hoy-d0;let C=c0;
  const calc=(T)=>{let v=c0*vdBase(T,b);for(const x of dosis)if(T>=x.t)v+=x.uv*vdPool(T-x.t+.5,b,VD.a)+x.or*vdPool(T-x.t+.5,b,VD.ao);return v};
  for(let T=0;T<=n;T++){
    const F=Math.exp(-.01*C);let sp=0;
    for(const s of o.sesiones)if(s.dia===d0+T){
      const m=s.med/100,ef=Math.min(s.sed,m)*2.5/m; // tope en 1 MED; se escala a piel tipo II (supuesto propio)
      sp+=ef*Math.min(100,s.area*100)*(k>1&&s.area<.15?2:1); // con poca piel el modelo subestima (Bogh 2011): se abre el máximo
    }
    dosis.push({t:T,uv:VD.A*k*sp*F,or:VD.S*((o.suplementoUI||0)/40+(o.dietaUg??4))*F});
    C=calc(T);
  }
  return C;
}
function vitDSangre(o){
  const L=o.analitica,ses=o.sesiones,d1=ses.length?Math.min(...ses.map(s=>s.dia)):o.hoy;
  const d0=L?L.dia:d1,dias=o.hoy-d0;
  // k: incertidumbre del efecto del UV; b: vida media corta (15 a 25 días según el estudio)
  const v0=L?[L.valor*.9,L.valor,L.valor*1.1]:(o.inicio||[25,50,90]); // sin analítica: punto de partida supuesto
  const r=[[v0[0],.35,15],[v0[1],1,25],[v0[2],2,25]].map(([c,k,b])=>vdRun(o,c,d0,k,b));
  return{nmol:{min:r[0],medio:r[1],max:r[2]},ng:{min:r[0]/2.496,medio:r[1]/2.496,max:r[2]/2.496},dias,conAnalitica:!!L,listo:L?true:dias>=30};
}
if(typeof module!=='undefined')module.exports={vitDSangre,vdRun,VD};
