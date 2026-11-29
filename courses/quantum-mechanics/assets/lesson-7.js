"use strict";
(function(){
function math7(){
  function analyze(z){
    if(z.length!==4||z.some(v=>v.length!==2||v.some(x=>!Number.isFinite(x))))return null;
    const scale=Math.max(...z.flat().map(Math.abs));
    if(scale===0)return null;
    const w=z.map(v=>v.map(x=>x/scale)), n=Math.hypot(...w.flat());
    const m=w.map(v=>v.map(x=>x/n));
    const abs2=a=>a[0]*a[0]+a[1]*a[1];
    const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
    const conj=a=>[a[0],-a[1]];
    const ad=mul(m[0],m[3]),bc=mul(m[1],m[2]);
    const det=Math.hypot(ad[0]-bc[0],ad[1]-bc[1]);
    const x=abs2(m[0])+abs2(m[1]),y=abs2(m[2])+abs2(m[3]);
    const ac=mul(m[0],conj(m[2])),bd=mul(m[1],conj(m[3]));
    const gap=Math.hypot(x-y,2*(ac[0]+bd[0]),2*(ac[1]+bd[1]));
    const s1=Math.min(1,Math.sqrt((x+y+gap)/2));
    const s2=Math.min(s1,det/s1);
    return {m,det,s:[s1,s2],product:s2<=1e-10};
  }
  function probabilities(a,b){const e=Math.cos((a-b)*Math.PI/180);return [(1+e)/4,(1-e)/4,(1-e)/4,(1+e)/4];}
  function correlation(p){return p[0]-p[1]-p[2]+p[3];}
  function sample(p,n,rng){const c=[0,0,0,0];for(let i=0;i<n;i++){const r=rng();let k=0,t=p[0];while(k<3&&r>=t){k++;t+=p[k];}c[k]++;}return c;}
  return {analyze,probabilities,correlation,sample};
}
function init7(){
  const {analyze,probabilities,correlation,sample}=math7(), $=id=>document.getElementById(id),put=(id,v)=>{$(id).textContent=v;};
  const fmt=x=>Math.abs(x)>0&&Math.abs(x)<1e-4?x.toExponential(3):x.toFixed(5);
  const presets={product:[[1,0],[1,0],[0,0],[0,0]],bell:[[1,0],[0,0],[0,0],[1,0]],phase:[[1,0],[0,0],[0,0],[-1,0]],partial:[[3,0],[0,0],[0,0],[4,0]],complex:[[1,0],[0,1],[2,0],[0,2]],zero:[[0,0],[0,0],[0,0],[0,0]]};
  function ent(){
    const q=analyze(Array.from({length:4},(_,i)=>[$("ent-r"+i).valueAsNumber,$("ent-i"+i).valueAsNumber]));
    put("ent-status",q?(q.product?"Product (within numerical tolerance)":"Entangled"+(Math.abs(q.s[0]-q.s[1])<1e-7?" · maximal within numerical tolerance":"")):"No state: enter finite amplitudes with at least one nonzero value.");
    for(let i=0;i<4;i++)put("ent-m"+i,q?fmt(q.m[i][0])+(q.m[i][1]<0?" − ":" + ")+fmt(Math.abs(q.m[i][1]))+"i":"—");
    for(let i=0;i<2;i++){put("ent-s"+i,q?fmt(q.s[i]):"—");$("ent-bar"+i).value=q?q.s[i]:0;}
    put("ent-det",q?fmt(q.det):"—");put("ent-norm",q?fmt(q.s.reduce((a,b)=>a+b*b,0)):"—");
  }
  for(let i=0;i<4;i++)for(const part of ["r","i"])$("ent-"+part+i).addEventListener("input",ent);
  document.querySelectorAll("[data-ent-preset]").forEach(b=>b.addEventListener("click",()=>{presets[b.dataset.entPreset].forEach((v,i)=>{$("ent-r"+i).value=v[0];$("ent-i"+i).value=v[1];});ent();}));
  let counts=[0,0,0,0];
  const pNow=()=>probabilities(Number($("bell-a").value),Number($("bell-b").value)),pct=x=>(100*x).toFixed(1)+"%";
  function bell(){
    const p=pNow(),n=counts.reduce((a,b)=>a+b,0);
    put("bell-ao",$("bell-a").value+"°");put("bell-bo",$("bell-b").value+"°");
    p.forEach((x,i)=>{put("bell-p"+i,pct(x));put("bell-n"+i,counts[i]);});
    put("bell-e",correlation(p).toFixed(3));put("bell-agree",pct(p[0]+p[3]));
    put("bell-results",n?`Pairs: ${n} · observed E = ${(correlation(counts)/n).toFixed(3)} · agreement ${pct((counts[0]+counts[3])/n)} · Alice + ${pct((counts[0]+counts[1])/n)} · Bob + ${pct((counts[0]+counts[2])/n)}`:"No pairs sampled yet.");
  }
  function reset(){counts=[0,0,0,0];bell();}
  for(const id of ["bell-a","bell-b"])$(id).addEventListener("input",reset);
  document.querySelectorAll("[data-angle]").forEach(b=>b.addEventListener("click",()=>{const [a,c]=b.dataset.angle.split(",");$("bell-a").value=a;$("bell-b").value=c;reset();}));
  document.querySelectorAll("[data-shots]").forEach(b=>b.addEventListener("click",()=>{sample(pNow(),Number(b.dataset.shots),Math.random).forEach((x,i)=>counts[i]+=x);bell();}));
  $("bell-reset").addEventListener("click",reset);
  $("bell-chsh").addEventListener("click",()=>{const e=[[0,45],[0,-45],[90,45],[90,-45]].map(([a,b])=>correlation(sample(probabilities(a,b),1000,Math.random))/1000);const s=e[0]+e[1]+e[2]-e[3];put("bell-chsh-out",`1000 fresh pairs per setting: E = ${e.map(x=>x.toFixed(3)).join(", ")}. Sample S = ${s.toFixed(3)}; exact S = ${(2*Math.SQRT2).toFixed(3)}.`);});
  ent();bell();
}
document.addEventListener("DOMContentLoaded",init7);
})();
