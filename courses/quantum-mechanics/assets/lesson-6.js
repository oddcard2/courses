/* Lesson 6: spectral evolution and real symmetric finite-difference Hamiltonian. */
(function () {
"use strict";
function boxState(y,t,w) {
  const norm=Math.hypot(...w);
  if(!norm) return {re:0,im:0,density:0};
  let re=0,im=0;
  w.forEach((a,k)=>{
    const n=k+1, b=Math.SQRT2*Math.sin(n*Math.PI*y)*a/norm;
    re+=b*Math.cos(n*n*t); im-=b*Math.sin(n*n*t);
  });
  return {re,im,density:re*re+im*im};
}

function exact(mode,k,x) {
  if(mode==="box") return Math.SQRT2*Math.sin((k+1)*Math.PI*x);
  const g=Math.exp(-x*x/2)/Math.PI**0.25;
  if(k===0)return g;
  let a=g,b=Math.SQRT2*x*g;
  for(let i=1;i<k;i++) [a,b]=[b,Math.sqrt(2/(i+1))*x*b-Math.sqrt(i/(i+1))*a];
  return b;
}

function hamiltonian(mode,n) {
  const lo=mode==="box"?0:-6, hi=mode==="box"?1:6, h=(hi-lo)/(n+1), q=1/(2*h*h);
  const x=Array.from({length:n},(_,i)=>lo+(i+1)*h);
  const a=x.map((v,i)=>x.map((_,j)=>i===j?2*q+(mode==="box"?0:v*v/2):Math.abs(i-j)===1?-q:0));
  return {a,x,h,lo,hi};
}

function diagonalize(a) {
  const n=a.length, d=a.map(row=>row.slice()), v=a.map((row,i)=>row.map((_,j)=>+(i===j)));
  const tol=1e-11; let converged=false;
  for(let sweep=0;sweep<80;sweep++){
    let max=0;
    for(let p=0;p<n-1;p++)for(let q=p+1;q<n;q++){
      const b=d[p][q]; max=Math.max(max,Math.abs(b));
      if(Math.abs(b)<tol)continue;
      const theta=(d[q][q]-d[p][p])/(2*b);
      const t=(theta<0?-1:1)/(Math.abs(theta)+Math.hypot(1,theta));
      const c=1/Math.hypot(1,t),s=t*c;
      d[p][p]-=t*b; d[q][q]+=t*b; d[p][q]=d[q][p]=0;
      for(let k=0;k<n;k++){
        if(k!==p&&k!==q){
          const u=d[k][p],z=d[k][q];
          d[k][p]=d[p][k]=c*u-s*z; d[k][q]=d[q][k]=s*u+c*z;
        }
        const u=v[k][p],z=v[k][q]; v[k][p]=c*u-s*z; v[k][q]=s*u+c*z;
      }
    }
    if(max<tol){converged=true;break;}
  }
  if(!converged) throw Error("Jacobi eigensolver did not converge");
  return d.map((row,k)=>({energy:row[k],vector:v.map(z=>z[k])})).sort((a,b)=>a.energy-b.energy);
}
document.addEventListener("DOMContentLoaded", () => {
  const $=id=>document.getElementById(id), val=id=>Number($(id).value);
  const put=(id,v)=>{$(id).textContent=v;};
  const fmt=v=>Number(v).toFixed(5);
  const weights=()=>[1,2,3,4].map(n=>val("w"+n));
  const points=(xs,ys,xmin,xmax,ymin,ymax)=>xs.map((x,i)=>
    (42+302*(x-xmin)/(xmax-xmin)).toFixed(2)+","+(180-160*(ys[i]-ymin)/(ymax-ymin)).toFixed(2)).join(" ");
  let frame=null,last=null,time=0;
  function renderWave(){
    const w=weights(),norm=Math.hypot(...w);
    w.forEach((a,i)=>put("w"+(i+1)+"-out",a.toFixed(2)));
    $("wave-time").value=time;put("wave-time-out",time.toFixed(2));
    $("wave-empty").hidden=norm!==0;
    if(!norm){
      ["wave-real","wave-imag","wave-density"].forEach(id=>$(id).setAttribute("points",""));
      put("wave-norm","No state");put("wave-energy","—");return;
    }
    const x=Array.from({length:241},(_,i)=>i/240), z=x.map(y=>boxState(y,time,w));
    $("wave-real").setAttribute("points",points(x,z.map(v=>v.re),0,1,-3,3));
    $("wave-imag").setAttribute("points",points(x,z.map(v=>v.im),0,1,-3,3));
    $("wave-density").setAttribute("points",points(x,z.map(v=>v.density),0,1,0,8));
    const area=z.reduce((s,v,i)=>s+v.density*(i===0||i===240?.5:1),0)/240;
    put("wave-norm",fmt(area));put("wave-energy",fmt(w.reduce((s,a,i)=>s+(a/norm)**2*(i+1)**2,0)));
    $("wave-play").disabled=false;
  }
  function stop(){if(frame!==null)cancelAnimationFrame(frame);frame=null;last=null;put("wave-play","Play");}
  function tick(now){
    if(last!==null)time=Math.min(2*Math.PI,time+Math.min(.05,(now-last)/1000));
    last=now;renderWave();if(time>=2*Math.PI)stop();else frame=requestAnimationFrame(tick);
  }
  $("wave-play").addEventListener("click",()=>{if(frame!==null){stop();return;}if(!Math.hypot(...weights()))return;if(time>=2*Math.PI)time=0;last=null;put("wave-play","Pause");frame=requestAnimationFrame(tick);});
  $("wave-reset").addEventListener("click",()=>{stop();time=0;renderWave();});
  $("wave-time").addEventListener("input",()=>{stop();time=val("wave-time");renderWave();});
  [1,2,3,4].forEach(n=>$("w"+n).addEventListener("input",()=>{stop();renderWave();$("wave-play").disabled=!Math.hypot(...weights());}));
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  renderWave();
  let solution;
  function solve(){
    const mode=$("solver-mode").value,n=val("solver-n");
    try {
      const grid=hamiltonian(mode,n); solution={...grid,mode,n,e:diagonalize(grid.a)};
      $("solver-error").hidden=true;
      put("solver-matrix",n+" × "+n+"; Δx = "+fmt(grid.h)+"; H₁₁ = "+fmt(grid.a[0][0])+"; H₁₂ = "+fmt(grid.a[0][1])+"; H₂₂ = "+fmt(grid.a[1][1]));
      renderSolver();
    } catch(error){solution=null;$("solver-error").hidden=false;["solver-exact","solver-numeric"].forEach(id=>$(id).setAttribute("points",""));["solver-matrix","solver-energy","solver-analytic","solver-relative","solver-residual","solver-overlap"].forEach(id=>put(id,"—"));}
  }
  function renderSolver(){
    if(!solution)return;
    const {mode,n,x,h,lo,hi,a,e}=solution,k=val("solver-state"), {energy,vector}=e[k];
    const target=mode==="box"?((k+1)*Math.PI)**2/2:k+.5;
    const overlap=vector.reduce((s,v,i)=>s+v*exact(mode,k,x[i])*Math.sqrt(h),0);
    const sign=overlap<0?-1:1;
    const xx=Array.from({length:241},(_,i)=>lo+(hi-lo)*i/240), yy=xx.map(v=>exact(mode,k,v));
    const numerical=[0,...vector.map(v=>sign*v/Math.sqrt(h)),0];
    const ymax=Math.max(...yy.map(Math.abs),...numerical.map(Math.abs))*1.12;
    $("solver-exact").setAttribute("points",points(xx,yy,lo,hi,-ymax,ymax));
    $("solver-numeric").setAttribute("points",points([lo,...x,hi],numerical,lo,hi,-ymax,ymax));
    put("solver-xmin",lo);put("solver-xmax",hi);
    put("solver-ymax",ymax.toFixed(2));put("solver-ymin",(-ymax).toFixed(2));
    put("solver-energy",fmt(energy));put("solver-analytic",fmt(target));
    put("solver-relative",((energy-target)/target*100).toFixed(3)+"%");
    put("solver-overlap",fmt(Math.abs(overlap)));
    const residual=Math.hypot(...a.map((row,i)=>row.reduce((s,v,j)=>s+v*vector[j],0)-energy*vector[i]));
    put("solver-residual",residual.toExponential(2));
  }
  ["solver-mode","solver-n"].forEach(id=>$(id).addEventListener("change",solve));
  $("solver-state").addEventListener("change",renderSolver);
  solve();
});
})();
