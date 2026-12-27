const $=id=>document.getElementById(id)
const escapeHTML=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
const paths={
 pointers:"M2 12h8m-4-4 4 4-4 4M22 12h-8m4-4-4 4 4 4",
 hash:"M5 9h16M3 15h16M10 3 6 21M18 3l-4 18",
 window:"M3 6h18v12H3z M8 6v12 M16 6v12",
 grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 bag:"M5 20a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2z M7 20v-7h10v7 M10 8h4",
 book:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
 note:"M5 3h14a1 1 0 0 1 1 1v12l-5 5H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1 M14 21v-6h6 M8 8h8 M8 12h4",
 moon:"M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14z",
 sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l1 1 M19 19l1 1 M4 20l1-1 M19 5l1-1",
 code:"m7 7-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16",
 lab:"M3 4h18v13H3z M8 21h8 M12 17v4 M10 8l4 2.5-4 2.5z",
 list:"M10 5h11 M10 12h11 M10 19h11 M2 5l2 2 3-4 M2 12l2 2 3-4 M2 19l2 2 3-4",
 edit:"M15 5l4 4 M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z",
 reset:"M3 5v6h6 M3 11a9 9 0 1 1 2 7",
 prev:"M6 5v14 M18 5 8 12l10 7z",next:"M18 5v14 M6 5l10 7-10 7z",
 play:"M6 4l13 8-13 8z",pause:"M7 5h3v14H7z M14 5h3v14h-3z",
 check:"m4 12 5 5L20 6",down:"m6 9 6 6 6-6",right:"m9 6 6 6-6 6",
 bulb:"M9 17c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9z M10 21h4",
 menu:"M3 5h18M3 12h18M3 19h18",close:"M5 5l14 14M19 5 5 19",
 copy:"M8 8h12v13H8z M15 5V3H4v13h1",
 mark:"M6 3h12v18l-6-4-6 4z",
 layers:"m2 7 10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
 clock:"M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0 M12 7v5l3 2"
}
function icon(i,size=18,fill=false){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="${fill?'currentColor':'none'}"><path d="${paths[i]}"/></svg>`}
const btn=(act,label,name,cls="")=>`<button class="${cls}" data-act="${act}" title="${label}" aria-label="${label}">${icon(name,18,['prev','next','play','pause'].includes(name))}</button>`
const tabs=["Interactive lab","Theory","Python tricks","Practice"]
let db={}
try{db=JSON.parse(localStorage.getItem(COURSE.storeKey))||{}}catch{}
let toastTime
function notice(s){$("notice").textContent=s;clearTimeout(toastTime);toastTime=setTimeout(()=>$("notice").textContent="",2600)}
function persist(){try{localStorage.setItem(COURSE.storeKey,JSON.stringify(db))}catch{notice("Browser storage is unavailable. Changes are temporary.")}}
const solved=id=>!!db["solved"+id], hints=id=>db["hint"+id]||0
function credited(l,id){return solved(id)||(l.swap?.[0]===id&&solved(l.swap[1]))}
const score=l=>l.ids.filter(id=>credited(l,id)).length
const inputs=lessons.map(l=>l.input),positions=lessons.map(()=>0),speeds=lessons.map(()=>1)
// Slot indices identify saved attempts, notes and bookmarks. Sort only for display.
const order=Object.keys(COURSE.ready).sort().map(id=>COURSE.ready[id].pilot-1)
const slots=lessons.reduce((n,x)=>n+x.ids.length,0)
let li=0,tab=0,pid=0,l,steps=[],timer,code="",saved=false
function route(){
  stop()
  clearInterval(tick)
  const [id,b,c]=(location.hash.slice(1)||db.route||link(order[0]).slice(1)).split("/")
  .map((part,index)=>index===0?part:Number(part))
  document.body.classList.toggle("blind",id==="mix")
  document.body.classList.toggle("dark",!!db.dark)
  document.body.classList.remove("open")
  if(id==="mix"){
    saved=true
    mixHeader()
    interview(b-1)
    window.scrollTo(0,0)
    return
  }
  const a=COURSE.ready[id]?.pilot || Number(id)
  li=lessons[a-1]?a-1:0;l=lessons[li]
  tab=tabs[b]?b:1;pid=tab===3&&(l.ids.includes(c)||l.swap?.[1]===c)?c:0
  saved=b===4
  db.route=[li+1,b??1,pid].join("/");persist()
  document.title=(pid?problems[pid].title:saved?"Review queue":l.title)+" · PatternLab"
  chromeUI()
  if(saved)review()
  else if(pid)detail()
  else if(tab===3)practice()
  else if(tab===1)theory()
  else if(tab===2)tricks()
  else lab()
  window.scrollTo(0,0)
}
const link=(i,b=1,id=0)=>"#"+Object.keys(COURSE.ready).find(id=>COURSE.ready[id].pilot===i+1)+"/"+b+(id?"/"+id:"")
function chromeUI(){
  if(document.body.classList.contains("blind"))return mixHeader()
  const total=lessons.reduce((s,x)=>s+score(x),0)
  $("rail").innerHTML=`<a class="brand" href="../../" title="All courses"><img src="images/logo.svg" width="36" alt="">PatternLab</a>
  <div class="progress"><div class="between"><b>Course progress</b><span>${Math.round(total/slots*100)}%</span></div><div class="track"><i style="width:${total/slots*100}%"></i></div><span>${total} of ${slots} problems solved</span></div>
  <div class="outline"><a href="#mix" class="lesson mixlink">${icon("layers")}Mixed interviews ${icon("right",16)}</a><div class="eyebrow">Course lessons</div>
  ${order.map(i=>{const x=lessons[i];return `<a class="lesson ${i===li&&!saved?'chosen':''}" href="${link(i)}">${icon(x.icon,20)}${x.title}${icon(i===li&&!saved?'down':'right',16)}</a>
  ${i===li&&!saved?`<div class="children">${x.ids.map(id=>`<a class="child ${pid===id?'current':''}" title="${problems[id].title}" href="${link(i,3,id)}"><span class="circle ${credited(x,id)?'done':''}">${credited(x,id)?icon("check",12):""}</span><span>${problems[id].title}</span></a>`).join('')}</div>`:""}`}).join("")}</div>
  <a href="${link(li,4)}" class="review lesson ${saved?'chosen':''}">${icon("mark")}Review queue <small>${reviewIds().length}</small></a>`
  $("top").innerHTML=`<div class="row"><button class="mobile" data-act="menu" aria-label="Course menu">${icon("menu")} Lessons</button><span class="row crumb">${icon("book")}Python Interview Prep ${icon("right",14)}</span><strong>${saved?'Review queue':'Lesson '+String(order.indexOf(li)+1).padStart(2,'0')}</strong></div><div class="row"><button data-act="notes">${icon("note")} My notes</button><i></i>${btn("theme",db.dark?"Light mode":"Dark mode",db.dark?"sun":"moon")}</div>`
  $("head").innerHTML=saved?"":`<h1>${l.title}</h1><p class="sub">${tab===1?l.guide.intro:l.intro}</p><nav>${[1,0,2,3].map(i=>`<a class="${tab===i?'active':''}" href="${link(li,i)}">${icon(["lab","book","code","list"][i])}${tabs[i]}${i===3?'<small>6</small>':''}</a>`).join("")}</nav>`
}
function highlight(src){
 const tokens=/("[^"]*"|#[^\n]*|\b(?:for|def|class|if|elif|else|in|not|while|from|import|return|continue|and|or|True|False|None|int|str|bool|list|set|enumerate|len|range|min|max|sum|deque|abs)\b|\b\d+\b)/g
 return src.split("\n").map((s,i)=>`<span class="line"><i>${i+1}</i>${s.split(tokens).map((x,j)=>j%2?`<b class="${/^[#"]/.test(x)?"green":/^\d/.test(x)?"orange":/^(range|len|enumerate|set|max|min|sum|deque)$/.test(x)?"blue":"purple"}">${escapeHTML(x)}</b>`:escapeHTML(x)).join("")}</span>`).join("")
}
function snippet(src,lab=false){return `<div class="snippet"><div class="between"><span class="row">${icon("code")} Python 3</span>${btn("copy","Copy code","copy")}</div><pre ${lab?'id="livecode"':''}>${highlight(src)}</pre></div>`}
function lab(){
  steps=[windowSteps,gridSteps,dpSteps,pairSteps,capSteps][li](inputs[li])
  code=l.code
  $("body").innerHTML=`<section class="lab card"><div class="labtitle between"><div><h2>${l.lab}</h2><p>${l.aim}</p></div>
  <button class="border" data-act="edit">${icon(li===1?"reset":"edit",16)}${li===1?"Reset grid":"Edit input"}</button></div>
  <div id="scene"></div><div class="controls row">${btn("reset","Restart","reset")}${btn("prev","Previous step","prev")}${btn("play","Play","play","primary")}${btn("next","Next step","next")}
  <input aria-label="Trace step" id="seek" type="range" min="0" max="${steps.length-1}"><span id="stepcount"></span><button id="speed" data-act="speed">${speeds[li]}×</button></div></section>
  <div class="explain"><div class="card" aria-live="polite" id="why"></div>${snippet(code,true)}</div>
  <section class="card reading"><h2>What to notice</h2><p>${[
   "Change the input to “abba”. Before the second b enters, predict how many times left must move. Step through the removals and notice how the old b survives the first removal.",
   "Load a grid with just one green source, then restart the search. Which distance changes the most? Cells near the former source now require more steps. Block a cell and predict which distances change.",
   "Run one voucher worth 3, then two vouchers worth 3 each. Watch the read at total 6. The ascending pass can spend one voucher twice.",
   "Load A. Before stepping, predict which differs first, the two tables or the totals. Pause after each operation. At which step do the tables agree again? Then try AAA and account for every extra pair.",
   "Load [1, 2, 3] at cap 5. Predict what moving both ends after counting the first row would lose. Step to the end. Cell (1, 2) still earns a third pair. Then use Edit input to try three 2s at cap 4. Can equal values occupy three different cells?"
 ][li]}</p><button class="border" id="experiment" data-act="experiment">${icon("lab")} Load example</button></section>
  <div class="foot"><a class="border" href="${link(li,1)}">Read theory</a><a class="primary" href="${link(li,3)}">Practice problems</a></div>`
  $("seek").oninput=e=>{stop();positions[li]=+e.target.value;paint()}
  paint()
}
function stats(pairs){return '<div class="stats">'+pairs.map(([name,value])=>`<div>${name} <b>${value}</b></div>`).join("")+'</div>'}
function windowScene(s){
  const r=s.right, left=s.left, n=inputs[0].length, end=r-(s.conflict?1:0)
  return `<div class="stage"><div class="array" style="--n:${n}">${[...inputs[0]].map((ch,i)=>
   `<div class="slot ${i>=left&&i<=end?"inside":""} ${i===r&&s.conflict?"clash":""}"><span>${i}</span><b>${ch}</b>
    ${(i===left||i===r)&&r>=0?`<em>${i===left&&i===r?"L,R":i===left?"L":"R"}</em>`:""}</div>`).join("")}
    ${end>=left?`<div class="rangebox" style="left:calc(${left*100/n}% - 1px);width:calc(${(end-left+1)*100/n}% + 2px)"></div>`:""}</div></div>`+
    stats([["Left",left],["Right",r<0?"–":r],["Window size",end-left+1],["Best length",s.best]])
}
function gridScene(s){
 return `<div class="stage gridstage"><div class="board">${inputs[1].map((row,r)=>[...row].map((x,c)=>{
 const d=s.d[r][c],label=x==="#"?"Wall":x==="S"?"Source":d<0?"Unvisited":"Distance "+d
 return `<button data-cell="${r},${c}" aria-label="Row ${r+1} column ${c+1}, ${label}" class="${x==="#"?"wall":x==="S"?"source":d===s.depth&&s.q.length?"front":d>=0?"visited":""}">${x==="#"?"":x==="S"?"S":d<0?"·":d}</button>`
 }).join("")).join("")}</div><div class="legend">${["Source","Frontier","Visited","Wall"].map(x=>'<span><i class="'+x.toLowerCase()+'"></i>'+x+'</span>').join("")}</div></div>`+stats([["Distance",s.depth],["Queue",s.q.length],["Discovered",s.visited]])
}
function dpScene(s){
 return `<div class="stage dpstage">${[s.a,s.b].map((a,j)=>{
  const t=j?s.u:s.t
  const held=t!==null&&(j?s.update.destination:s.prev[t])
  return `<div class="dprow"><b>${j?"Ascending":"Descending"}</b>${a.map((v,k)=>`<div class="${t===k?'write':t!==null&&k===t-s.x?'read':''} ${v?'yes':''} ${j&&v&&(t===null?!s.a[k]:t===k&&!s.update.valid)?'invalid':''}"><small>${k}</small>${v?"Yes":"No"}<span>${t===k?(held?"kept":v?"new":"no"):t!==null&&k===t-s.x?"read":""}</span></div>`).join("")}</div>`
 }).join("")}</div>`+stats([["Vouchers",escapeHTML(inputs[2])],["Item",s.i+1],["Value",s.x]])
}
function paint(){
 const i=positions[li],s=steps[i]
 $("scene").innerHTML=[windowScene,gridScene,dpScene,pairScene,capScene][li](s)
 $("seek").value=i;$("seek").style.setProperty("--pc",100*i/(steps.length-1)+"%")
 $("stepcount").textContent="Step "+(i+1)+" / "+steps.length
 document.querySelector('[data-act="prev"]').disabled=!i
 document.querySelector('[data-act="next"]').disabled=i===steps.length-1
 $("why").innerHTML=`<div class="eyebrow row">${icon("layers")}Step ${i+1}</div><h2>${s.title}</h2><p>${s.msg}</p><div class="values">${li===0?"seen = {"+s.values.map(x=>"'"+x+"'").join(", ")+"}":li===1?"queue = ["+s.q.map(pair=>"("+pair.join(", ")+")").join(", ")+"]":li===4?"a = ["+s.a.join(", ")+"] · cap = "+s.cap:li===3?"counts = "+escapeHTML(JSON.stringify(s.counts)):"dp = ["+s.a.map(v=>v?"1":"0").join(", ")+"]"}</div>`
 const pre=$("livecode")
 pre.querySelector(".hot")?.classList.remove("hot")
 const active=pre.children[s.line-1]
 active.classList.add("hot")
 pre.scrollTop=active.offsetTop-pre.offsetTop-pre.clientHeight/2
}
function playButton(){
 const b=document.querySelector('[data-act="play"]')
 if(b){b.innerHTML=icon(timer?"pause":"play",18,true);b.title=timer?"Pause":"Play";b.setAttribute("aria-label",b.title)}
}
function stop(){clearInterval(timer);timer=null;playButton()}
function play(){
 if(positions[li]===steps.length-1){positions[li]=0;paint()}
 timer=setInterval(()=>{positions[li]++;paint();if(positions[li]===steps.length-1)stop()},1500/speeds[li]);playButton()
}

function tricks(){
 $("body").innerHTML=[...l.tricks,l.guide.debug].map(([title,msg,src])=>`<section class="card reading"><h2>${title}</h2><p>${msg}</p>${snippet(src)}</section>`).join("")+`<div class="foot"><a class="primary" href="${link(li,3)}">Practice problems</a></div>`
}
function reviewIds(){
 return Object.keys(problems).map(Number).filter(id=>db["mark"+id]||due(id))
}
function level(id){return [217,1,125,219,733,1863].includes(id)?'Easy':'Medium'}
function taskRow(id,i,alt=false){
 const p=problems[id]
 return `<a class="task" href="${link(i,3,id)}"><span class="circle ${solved(id)?'done':''}">${solved(id)?icon("check",14):""}</span>
 <div><b>${id}. ${p.title}</b><span>${alt?"Premium alternative · ":""}${solved(id)?db["solved"+id]:hints(id)?hints(id)+" of 3 hints used":db["view"+id]?"Solution viewed":db["comparison"+id]?"Comparison opened":"Ready to solve"}</span></div>
 <small class="${level(id)}">${level(id)}</small>${icon("right",16)}</a>`
}
function practice(){
 $("body").innerHTML=`<section class="card exercises"><p><a class="border" href="#mix">Try a mixed interview →</a></p><div class="between"><h2>Practice problems</h2><span>${score(l)} / 6 solved</span></div>
 ${l.ids.map(id=>taskRow(id,li)).join("")}</section>`+(l.swap?`<section class="card exercises"><h2>Premium alternative</h2><p>Choose this problem or #${l.swap[0]}. Either counts toward the same practice slot.</p>${taskRow(l.swap[1],li,true)}</section>`:"")
}
function review(){
 $("body").innerHTML=`<h1>Review queue</h1><p class="sub">Use Start fresh on a saved or due problem to record a new attempt. Hints stay folded when you return.</p>${schedule()}<section class="card exercises">${reviewIds().map(id=>{
 const i=lessons.findIndex(x=>x.ids.includes(id)||x.swap?.[1]===id)
 return taskRow(id,i,lessons[i].swap?.[1]===id)
 }).join("")||'<h2>No problems saved yet</h2><p>Use “Save for review” on any problem to keep it here.</p><a class="primary" href="'+link(li,3)+'">Browse practice</a>'}</section>`
}
function detail(){
 const p=problems[pid],pair=l.swap?.includes(pid)?l.swap.find(x=>x!==pid):null
 const index=l.ids.indexOf(pid===l.swap?.[1]?pair:pid)
 const problemId=pid, nextLesson=order[order.indexOf(li)+1]
 $("body").innerHTML=`<section class="card reading"><div class="between"><div class="row"><a href="${link(li,3)}">Practice</a> / ${index+1} of 6 <small class="${level(pid)}">${level(pid)}</small></div><button data-act="mark" id="mark"></button></div>
 <h2>${pid}. ${p.title}</h2><p>${p.prompt}</p>
 <div class="decision"><div class="eyebrow">Before opening a hint</div><p>${interviews[pid][0]}</p></div>
 <div class="row actions"><a class="primary" href="https://leetcode.com/problems/${p.slug}/" target="_blank" rel="noopener noreferrer">Solve on LeetCode</a>
 <button class="border" id="solved" data-act="complete"></button></div>
 <div id="past"></div><button class="border" data-act="retry" id="retry">Start fresh</button>
 ${pair?`<p class="pair"><a href="${link(li,3,pair)}">${pair===l.swap[0]?"Free":"Premium"} alternative · ${problems[pair].title}</a></p>`:""}</section>
 ${p.variant?`<section class="card reading" id="variant"><h2>Optional challenge · No extra credit</h2><p>${p.variant.prompt}</p>${p.variant.plan?'<div class="work" id="variantAttempt"></div>':reveal(p.variant.label,p.variant.check)}</section>`:""}
 <section class="card reading" id="hints"><h2>Progressive hints</h2><div id="reveals"></div><button class="border" data-act="hint" id="more">${icon("bulb")} Reveal hint 1 of 3</button></section>
 <details class="card reading" id="solution"><summary>Full Python solution ${icon("down")}</summary><h3>Why it works</h3><p>${p.reasoning}</p>${snippet(p.code)}<h3>Complexity</h3><p>${p.cost}</p><h3>Test your reasoning</h3><p>${p.test}</p><h3>Interview follow-up</h3><p>${p.follow}</p>${reveal("Discuss the follow-up",interviews[pid][1])}</details>
 <div class="foot"><a class="border" href="${link(li,3)}">All problems</a>${index<5?'<a class="primary" href="'+link(li,3,l.ids[index+1])+'">Next problem</a>':nextLesson!==undefined?'<a class="primary" href="'+link(nextLesson)+'">Next lesson</a>':''}</div>`
 if(p.variant?.plan)variantAttempt(p.variant)
 $("solution").ontoggle=()=>{if($("solution")?.open){db["view"+problemId]=true;persist();if(pid===problemId)practiceHistory()}}
 statusButtons()
}
function statusButtons(){
 practiceHistory()
 $("mark").innerHTML=icon("mark",17,db["mark"+pid])+(db["mark"+pid]?"Saved for review":"Save for review")
 $("solved").innerHTML=icon("check")+(db["retry"+pid]?"Record retry":solved(pid)?db["solved"+pid]+" · Undo":"Mark solved")
}
function modal(title,inner){
 stop()
 $("dialog").innerHTML=`<div class="between"><h2>${title}</h2>${btn("close","Close","close")}</div>${inner}`
 $("dialog").showModal()
}
function edit(){
 modal("Edit input",`<form><label>${l.label}<input id="entry" value="${escapeHTML(inputs[li])}" autocomplete="off" ${li===3?"":"required"} maxlength="${li===4?64:30}"></label><p>${l.hint}</p><div class="row choices">${l.presets.map(x=>`<button type="button" data-example="${x}" class="border">${x}</button>`).join("")}</div><div class="foot"><button class="primary">Apply input</button></div></form>`)
 $("entry").select()
 $("entry").oninput=()=>$("entry").setCustomValidity("")
 $("dialog").querySelector("form").onsubmit=e=>{
  e.preventDefault()
  const x=$("entry").value.trim()
  if(li===4?!readCapInput(x):!(li===3?/^[A-Z]{0,12}$/:li===0?/^[a-z]{3,12}$/:/^[1-6](?:\s*,\s*[1-6]){0,5}$/).test(x)){$("entry").setCustomValidity(l.hint);$("entry").reportValidity();return}
  inputs[li]=li===2?x.split(",").map(Number).join(", "):x;positions[li]=0;$("dialog").close();lab()
 }
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("button,a,#veil");if(!b)return
 const a=b.dataset.act, k=b.dataset
 if(b.tagName==="A"||b.id==="veil")document.body.classList.remove("open")
 if(b.tagName==="A"&&b.hash===location.hash&&!b.target){e.preventDefault();route();return}
 if(a==="menu")document.body.classList.toggle("open")
 if(a==="theme"){db.dark=!db.dark;document.body.classList.toggle("dark",db.dark);persist();chromeUI()}
 if(a==="experiment"){
  stop()
  inputs[li]=["abba",["S.....",".##...","...#..",".#..#.","......"],"3, 3","A","1,2,3 | 5"][li]
  positions[li]=0;lab();document.querySelector(".lab").scrollIntoView({block:"start"})
 }
 if(a==="edit"){
  if(li===1){stop();inputs[1]=l.input;positions[li]=0;lab()}
  else edit()
 }
 if(k.example){$("entry").value=k.example;$("entry").setCustomValidity("")}
 if(k.cell){
  stop();const [r,c]=k.cell.split(",").map(Number),board=inputs[1].slice(),row=[...board[r]]
  row[c]={".":"#","#":"S","S":"."}[row[c]]
  board[r]=row.join("")
  if(!board.join("").includes("S")){notice("Keep at least one source on the grid.");return}
  inputs[1]=board;positions[li]=0;lab();document.querySelector('[data-cell="'+k.cell+'"]').focus({preventScroll:true})
 }
 if(a==="play"){timer?stop():play()}
 if(["reset","prev","next"].includes(a)){stop();positions[li]=a==="reset"?0:positions[li]+(a==="prev"?-1:1);paint()}
 if(a==="speed"){speeds[li]=({1:1.5,1.5:2,2:0.5,0.5:1})[speeds[li]];b.textContent=speeds[li]+"×";if(timer){stop();play()}}
 if(a==="copy"){
 const src=[...b.closest(".snippet").querySelectorAll(".line")].map(x=>x.textContent.slice(x.firstChild.textContent.length)).join("\n")
 try{await navigator.clipboard.writeText(src);notice("Code copied")}catch{modal("Copy code",'<textarea id="manual" readonly>'+escapeHTML(src)+'</textarea>');$("manual").select()}
 }
 if(a==="close")$("dialog").close()
 if(a==="notes"){
  modal("My notes · "+l.title,'<textarea id="notes" aria-label="Lesson notes" placeholder="What assumption did I miss? Which input exposed it?"></textarea><p>Saved automatically in this browser.</p>')
  $("notes").value=db["notes"+li]||"";$("notes").oninput=()=>{db["notes"+li]=$("notes").value;persist()};$("notes").focus()
 }
 if(a==="retry")freshPractice()
 if(a==="hint"){
 const i=$("reveals").childElementCount
 $("reveals").insertAdjacentHTML("beforeend",`<p><b>${["Direction","Key idea","Algorithm"][i]}</b> · ${problems[pid].hints[i]}</p>`)
 db["hint"+pid]=Math.max(i+1,hints(pid));persist();practiceHistory()
 if(i===2)b.remove();else b.innerHTML=icon("bulb")+" Reveal hint "+(i+2)+" of 3"
 }
 if(a==="mark"||a==="complete"){
 if(a==="mark")db["mark"+pid]=!db["mark"+pid]
 else if(solved(pid)&&!db["retry"+pid])undoPractice()
 else savePractice(true)
 persist();chromeUI();statusButtons()
 }
})
addEventListener("keydown",e=>{
 if(e.key==="Escape")document.body.classList.remove("open")
 if(saved||tab!==0||$("dialog").open||document.body.classList.contains("open")||e.target.closest("input,textarea")||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
   e.preventDefault()
   stop()
   positions[li]=Math.max(0,Math.min(steps.length-1,positions[li]+(e.key==="ArrowLeft"?-1:1)))
   paint()
 }
})
addEventListener("hashchange",()=>{$("dialog").close();route()})
route()

function pairScene(s) {
  const labels=inputs[li], x=labels[s.j]
  const cells=[...labels].map((ch,i)=>`<div class="slot ${i===s.j?"clash":i<s.j&&ch===x?"inside":""}"><span>${i}</span><b>${ch}</b>${i===s.j?"<em>j</em>":""}</div>`).join("")
  const lane=(title,counts,add,total,action)=>`<div><b>${title}</b> · ${action}
    <div class="tiles">${Object.entries(counts).map(([k,v])=>`<span class="${k===x?"good":""}">${k} × ${v}</span>`).join("")||"Empty table"}</div>
    Added ${add??"–"} · Total <b>${total}</b></div>`
  const phase=s.line===6?"Read":s.line===7?"Write":s.line===8?"Return":"Ready"
  return `<div class="stage pair-stage work">
    ${cells?`<div class="array" style="--n:${labels.length}">${cells}</div>`:"Empty stream"}
    <div class="twins">
      ${lane("Python",s.counts,s.add,s.total,phase)}
      ${lane("Reversed",s.early,s.extra,s.wrong,s.line===6?"Write":s.line===7?"Read":phase)}
    </div></div>`+stats([["Index",s.j??"–"],["Old count",s.old??"–"],["Added",s.add??"–"],["Pairs",s.total]])
}

function capScene(s){
  const {a,cap,left,right,total,line}=s
  const rows=[["i ↓ j →",...a.map((x,j)=>`${j}<br>${x}`)]]
  for(const [i,x] of a.entries()){
    rows.push([`${i} · ${x}`,...a.map((y,j)=>{
      if(i>=j)return "·"
      const fixed=i<left || j>right || (line===5 && i===left)
      const corner=i===left && j===right && (line===3 || line===4)
      const mark=fixed?(x+y<=cap?"✓":"×"):""
      const cls=fixed?(x+y<=cap?"good":"bad"):corner?"target":""
      return `<span class="${cls}">${mark}${x+y}</span>`
    })])
  }
  return `<div class="stage work cap-stage">
    <b>[${a.join(", ")}] · Cap ${cap}</b>
    ${a.length?matrix(rows):"Empty list"}
    <p>Headers show index then value. ✓ counted · × rejected · dot excluded</p>
    <p>${s.title} · ${s.msg}</p></div>`+
    stats([["Left",left],["Right",right],["Cap",cap],["Pairs",total]])
}
