'use strict';
// Lesson 8: circuit math and accessible editor; uses shared Course.C.
function circuitMath(C) {
  const r=Math.SQRT1_2, gates={
    X:[[0,1],[1,0]], Z:[[1,0],[0,-1]], H:[[r,r],[r,-r]],
    S:[[1,0],[0,C.of(0,1)]], T:[[1,0],[0,C.of(r,r)]]
  };
  const complex=x=>typeof x==="number"?C.of(x):x;
  const mask=(n,q)=>1<<(n-1-q);
  const zero=n=>Array.from({length:1<<n},(_,i)=>C.of(i===0?1:0));
  const prob=v=>v.map(C.abs2);
  const norm=v=>prob(v).reduce((a,b)=>a+b,0);
  function unitary(v,n,g) {
    const m=mask(n,g.target), out=v.slice();
    if(g.type==="CX"){
      const c=mask(n,g.control);
      if(g.control===g.target) throw Error("Control and target must differ.");
      for(let i=0;i<v.length;i++) if((i&c)&&!(i&m)){out[i]=v[i|m];out[i|m]=v[i];}
    } else {
      const a=gates[g.type];
      if(!a)throw Error("Unknown unitary.");
      for(let i=0;i<v.length;i++) if(!(i&m)){
        const j=i|m;
        out[i]=C.add(C.mul(complex(a[0][0]),v[i]),C.mul(complex(a[0][1]),v[j]));
        out[j]=C.add(C.mul(complex(a[1][0]),v[i]),C.mul(complex(a[1][1]),v[j]));
      }
    }
    return out;
  }
  function measure(v,n,q,choice){
    const m=mask(n,q);
    let p=v.reduce((sum,a,i)=>sum+(((i&m)?1:0)===choice?C.abs2(a):0),0);
    if(p===0)throw Error("Selected measurement outcome is impossible (zero probability).");
    return {p,state:v.map((a,i)=>((i&m)?1:0)===choice?C.scale(a,1/Math.sqrt(p)):C.of(0))};
  }
  function run(n,ops,initial){
    let v=initial?initial.slice():zero(n), bits=Array(n).fill(null), weight=1;
    const history=[{v,bits:bits.slice(),weight,note:"Initial state"}];
    let error=null;
    for(const g of ops){
      let note="";
      try {
        if(!Number.isInteger(g.target)||g.target<0||g.target>=n)throw Error("Invalid target.");
        if(["CX","ifX","ifZ"].includes(g.type)&&(!Number.isInteger(g.control)||g.control<0||g.control>=n))throw Error("Invalid control.");
        if(g.type==="M"){
          if(g.outcome!==0&&g.outcome!==1)throw Error("Invalid outcome.");
          const m=measure(v,n,g.target,g.outcome);v=m.state;bits[g.target]=g.outcome;weight*=m.p;
          note="Measured q"+g.target+" = "+g.outcome+" (conditional probability "+m.p.toFixed(4)+")";
        } else if(g.type==="ifX"||g.type==="ifZ"){
          if(bits[g.control]===null)throw Error("Measure the classical control first.");
          if(bits[g.control]===1){v=unitary(v,n,{type:g.type.slice(2),target:g.target});note="Classical condition true: gate applied.";}
          else note="Classical condition false: gate skipped.";
        } else {v=unitary(v,n,g);note=g.type==="CX"?"CNOT: q"+g.control+" controls q"+g.target:g.type+" on q"+g.target;}
        history.push({v,bits:bits.slice(),weight,note});
      }catch(e){error="Gate "+(history.length)+": "+e.message;break;}
    }
    return {history,error};
  }
  const g=(type,target,control,outcome)=>({type,target,control,outcome});
  function teleport(a,b,prepare=true){
    return [...(prepare?[g("H",0),g("S",0)]:[]),g("H",1),g("CX",2,1),g("CX",1,0),g("H",0),g("M",0,null,a),g("M",1,null,b),g("ifX",2,1),g("ifZ",2,0)];
  }
  return {zero,prob,norm,unitary,measure,run,teleport,g};
}
function mountCircuit(root, math, C) {
  const el=id=>root.querySelector("#"+id), count=el("qc-count"), target=el("qc-target"), control=el("qc-control"), outcome=el("qc-outcome"), circuit=el("qc-circuit"), sequence=el("qc-sequence"), bars=el("qc-bars"), status=el("qc-status");
  let n=2, ops=[math.g("H",0),math.g("CX",1,0)], step=2, selected=0, result;
  const max=24, names={H:"H",X:"X",Z:"Z",S:"S",T:"T",CX:"CNOT",M:"Measure",ifX:"If X",ifZ:"If Z"};
  const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
  const button=(txt,action,label)=>{const b=node("button",txt,"btn btn-small");b.type="button";if(label)b.setAttribute("aria-label",label);b.addEventListener("click",action);return b;};
  function choices(){
    for(const s of [target,control]){
      const prev=+s.value;s.replaceChildren();
      for(let q=0;q<n;q++){const o=node("option","q"+q);o.value=q;s.append(o);}
      s.value=String(Math.min(prev,n-1));
    }
    if(control.value===target.value)control.value=String((+target.value+1)%n);
  }
  function label(g){
    if(g.type==="CX")return "CNOT q"+g.control+" → q"+g.target;
    if(g.type==="M")return "Measure q"+g.target+" = "+g.outcome;
    if(g.type.startsWith("if"))return g.type.slice(2)+" q"+g.target+" if m"+g.control+" = 1";
    return g.type+" q"+g.target;
  }
  function add(type,at){
    if(!Object.prototype.hasOwnProperty.call(names,type))return;
    if(ops.length>=max){status.textContent="Circuit limit: "+max+" gates. Remove one before adding more.";return;}
    const t=+target.value,c=+control.value;
    if(type==="CX"&&(n<2||t===c)){status.textContent="CNOT needs distinct control and target qubits.";return;}
    ops.splice(at,0,math.g(type,t,c,+outcome.value));selected=at;step=at+1;render();
  }
  function focusGate(i){
    const b=sequence.querySelector("[data-gate-index='"+i+"']");
    if(b)b.focus();
    else {const slot=sequence.querySelector("button");if(slot)slot.focus();}
  }
  function move(i,delta){
    const j=i+delta;if(j<0||j>=ops.length)return;
    [ops[i],ops[j]]=[ops[j],ops[i]];selected=j;step=j+1;render();focusGate(j);
  }
  function load(preset){
    if(preset==="bell"){n=2;ops=[math.g("H",0),math.g("CX",1,0)];}
    else if(preset==="phase"){n=1;ops=[math.g("H",0),math.g("Z",0),math.g("H",0)];}
    else if(preset==="ghz"){n=3;ops=[math.g("H",0),math.g("CX",1,0),math.g("CX",2,1)];}
    else if(preset==="teleport"){n=3;ops=math.teleport(+el("qc-m0").value,+el("qc-m1").value);}
    else ops=[];
    count.value=n;choices();selected=0;step=ops.length;render();
  }
  function draw(){
    const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg"), w=Math.max(320,64+ops.length*54), h=36+n*52;
    svg.setAttribute("viewBox","0 0 "+w+" "+h);svg.style.width=w+"px";svg.setAttribute("role","img");svg.setAttribute("aria-label","Circuit from left to right. "+(ops.map(label).join("; ")||"No gates."));
    function shape(tag,attrs,txt){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt)e.textContent=txt;svg.append(e);return e;}
    const y=q=>38+q*52;
    for(let q=0;q<n;q++){
      shape("text",{x:4,y:y(q)+5,class:"t t-basis"},"q"+q);
      shape("line",{x1:34,x2:w-6,y1:y(q),y2:y(q),stroke:"var(--line-strong)"});
    }
    ops.forEach((g,i)=>{
      const x=58+i*54, yy=y(g.target), color=i<step?"var(--amp)":"var(--muted)";
      if(i+1===step)shape("rect",{x:x-25,y:6,width:50,height:h-12,rx:4,fill:"var(--amp-soft)"});
      shape("text",{x,y:17,"text-anchor":"middle",class:"t-s"},String(i+1));
      if(g.type==="CX"){
        shape("line",{x1:x,x2:x,y1:y(g.control),y2:yy,stroke:color,"stroke-width":2});
        shape("circle",{cx:x,cy:y(g.control),r:4,fill:color});
        shape("circle",{cx:x,cy:yy,r:11,fill:"var(--surface)",stroke:color,"stroke-width":2});
        shape("path",{d:"M"+(x-8)+" "+yy+"h16 M"+x+" "+(yy-8)+"v16",stroke:color,"stroke-width":2});
      }else{
        shape("rect",{x:x-19,y:yy-15,width:38,height:30,rx:3,fill:"var(--surface)",stroke:color,"stroke-width":1.5});
        const t=g.type==="M"?"M"+g.outcome:g.type.startsWith("if")?g.type.slice(2)+"|"+g.control:g.type;
        shape("text",{x,y:yy+5,"text-anchor":"middle",fill:color,"font-size":13},t);
      }
    });
    circuit.replaceChildren(svg);
  }
  function drawSequence(){
    sequence.replaceChildren();
    for(let i=0;i<=ops.length;i++){
      const slot=node("div",null,"qc-slot");
      slot.append(button("＋",()=>{add(el("qc-insert").value,i);focusGate(i);},"Insert chosen gate at position "+(i+1)));
      slot.addEventListener("dragover",e=>{e.preventDefault();e.dataTransfer.dropEffect="copy";slot.classList.add("qc-over");});
      slot.addEventListener("dragleave",()=>slot.classList.remove("qc-over"));
      slot.addEventListener("drop",e=>{e.preventDefault();slot.classList.remove("qc-over");add(e.dataTransfer.getData("text/plain"),i);});
      sequence.append(slot);
      if(i===ops.length)break;
      const b=button((i+1)+". "+label(ops[i]),()=>{selected=i;step=i+1;render();focusGate(i);});
      b.dataset.gateIndex=i;b.setAttribute("aria-pressed",String(i===selected));sequence.append(b);
    }
  }
  function render(){
    result=math.run(n,ops);
    step=Math.max(0,Math.min(step,result.history.length-1));
    const s=result.history[step];
    el("qc-step").textContent="Step "+step+" / "+ops.length+" · "+s.note;
    el("qc-bits").textContent="Classical bits: "+s.bits.map((b,i)=>"m"+i+"="+(b===null?"—":b)).join(" · ")+"; branch probability "+s.weight.toFixed(4)+"; squared norm "+math.norm(s.v).toFixed(6);
    status.textContent=result.error||"";
    el("qc-back").disabled=step===0;el("qc-next").disabled=step===result.history.length-1;
    el("qc-earlier").disabled=!ops.length||selected===0;el("qc-later").disabled=!ops.length||selected===ops.length-1;el("qc-remove").disabled=!ops.length;
    el("qc-edit-outcome").disabled=!ops.length||ops[selected].type!=="M";
    if(ops.length&&ops[selected].type==="M")el("qc-edit-outcome").value=String(ops[selected].outcome);
    draw();drawSequence();
    bars.replaceChildren();
    const ps=math.prob(s.v);
    s.v.forEach((a,i)=>{
      const row=node("div",null,"qc-bar-row"), key=i.toString(2).padStart(n,"0");
      row.append(node("strong","|"+key+"⟩","c-basis"),node("span",C.fmt(a,4),"mono c-amp"));
      const tracks=node("div",null,"qc-tracks");
      for(const [value,kind,caption] of [[C.abs(a),"amp","|a|"],[ps[i],"prob","P"]]){
        const line=node("div",null,"qc-track-row"), track=node("div",null,"qc-track"), fill=node("span",null,"qc-fill "+kind);
        fill.style.width=100*Math.min(1,value)+"%";track.append(fill);track.setAttribute("aria-hidden","true");
        line.append(node("span",caption),track,node("span",value.toFixed(4),"mono"));tracks.append(line);
      }
      row.append(tracks);bars.append(row);
    });
  }
  root.querySelectorAll("[data-qc-gate]").forEach(b=>{
    b.addEventListener("click",()=>add(b.dataset.qcGate,ops.length));
    b.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",b.dataset.qcGate);e.dataTransfer.effectAllowed="copy";});
  });
  root.querySelectorAll("[data-qc-preset]").forEach(b=>b.addEventListener("click",()=>load(b.dataset.qcPreset)));
  count.addEventListener("change",()=>{n=+count.value;load("empty");});
  el("qc-back").addEventListener("click",()=>{step--;render();});
  el("qc-next").addEventListener("click",()=>{step++;render();});
  el("qc-first").addEventListener("click",()=>{step=0;render();});
  el("qc-end").addEventListener("click",()=>{step=result.history.length-1;render();});
  el("qc-earlier").addEventListener("click",()=>move(selected,-1));
  el("qc-later").addEventListener("click",()=>move(selected,1));
  el("qc-remove").addEventListener("click",()=>{ops.splice(selected,1);selected=Math.max(0,Math.min(selected,ops.length-1));step=Math.min(step,ops.length);render();focusGate(selected);});
  el("qc-edit-outcome").addEventListener("change",()=>{if(ops[selected]&&ops[selected].type==="M"){ops[selected].outcome=+el("qc-edit-outcome").value;step=ops.length;render();}});
  count.value=n;choices();render();
}
(function(){ function init(){const root=document.getElementById('qc-lab');if(root&&window.Course)mountCircuit(root,circuitMath(Course.C),Course.C);} if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();})();
