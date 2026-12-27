const day=86400000
function records(key){return (db.attempts ||= {})[key] ||= []}
function record(key,entry){
  const list=records(key)
  const streak=entry.independent?(list.at(-1)?.streak||0)+1:0
  const time=Date.now()
  list.push({...entry,streak,time,due:time+day*[1,3,7,14][Math.min(streak,3)]})
  persist()
}
const dateText=t=>new Date(t).toLocaleDateString()
function variantAttempt(variant){
  const id=pid, host=$("variantAttempt"), plan=db["plan"+id]
  if(!plan){
    host.innerHTML=`<form><label for="variantPlan">${variant.plan}</label>
      <textarea id="variantPlan" required maxlength="2000"></textarea>
      <button class="border" id="commitVariant">Save approach</button>
      <p>This saves your answer in this browser. Opening the comparison before you finish counts as help.</p></form>`
    host.querySelector("form").onsubmit=e=>{
      e.preventDefault()
      const answer=$("variantPlan").value.trim()
      if(!answer){notice("Write your approach first.");return}
      db["plan"+id]=answer
      persist()
      variantAttempt(variant)
      practiceHistory()
      host.querySelector("summary").focus()
    }
    return
  }
  host.innerHTML=`<p>${variant.plan}</p><h3>Your approach</h3><pre class="answer">${escapeHTML(plan)}</pre>
    <p>Opening this comparison before you finish counts as help.</p>
    ${reveal(variant.label,variant.check,variant.code?snippet(variant.code):"")}
    <p id="comparisonStatus" role="status"></p>`
  const panel=host.querySelector("details")
  function markComparison(){
    if(!host.isConnected || id!==pid)return
    db["comparison"+id]=true
    persist()
    practiceHistory()
  }
  // Record native activation immediately, including an open followed by a rapid close.
  panel.querySelector("summary").onclick=()=>{if(!panel.open)markComparison()}
  panel.ontoggle=()=>{if(panel.open&&!db["comparison"+id])markComparison()}
}

function practiceLabel(a){
  if(a.independent)return "Independent"
  const help=[]
  if(a.hints)help.push(a.hints+(a.hints===1?" hint":" hints"))
  if(a.solution)help.push("Solution opened")
  if(a.comparison)help.push("Comparison opened")
  return (a.completed?"":"Unfinished · ")+(help.join(" · ")||"Approach saved")
}
function practiceHistory(){
  const list=records(pid)
  const legacy=db["legacy"+pid]
  if($("comparisonStatus") && db["comparison"+pid]){
    $("comparisonStatus").textContent=solved(pid)&&!db["retry"+pid]?
      "Comparison opened. Your saved result stands.":
      "Comparison opened. This attempt will count as assisted."
  }
  $("past").innerHTML=(legacy?"<p>Before attempt tracking · "+escapeHTML(legacy)+"</p>":"")+(list.length?`<h3>Attempt history</h3>${list.map((a,i)=>`<p>${i+1} · ${dateText(a.time)} · ${practiceLabel(a)}</p>
    ${a.plan?`<details class="reason"><summary>Saved approach · attempt ${i+1}</summary><p>${escapeHTML(a.plan)}</p></details>`:""}`).join("")}
    <p>Next review ${dateText(list.at(-1).due)}. A retry clears the current help flags and keeps earned credit.</p>`:"")
  $("retry").disabled=!!db["retry"+pid]&&!hasPracticeWork()
  $("retry").hidden=!solved(pid)&&!hasPracticeWork()
}
function hasPracticeWork(){
  return hints(pid)||db["view"+pid]||db["plan"+pid]||db["comparison"+pid]
}
function freshPractice(){
  // Keep pre-upgrade solves separate since the original date is unknown.
  if(solved(pid)&&!records(pid).length)db["legacy"+pid]=db["solved"+pid]
  if((!solved(pid)||db["retry"+pid])&&hasPracticeWork())savePractice(false)
  if(solved(pid))db["retry"+pid]=true
  delete db["hint"+pid]
  delete db["view"+pid]
  delete db["plan"+pid]
  delete db["comparison"+pid]
  persist()
  detail()
  window.scrollTo(0,0)
}
function savePractice(completed){
  const solution=!!db["view"+pid]||$("solution").open
  const plan=db["plan"+pid], comparison=!!db["comparison"+pid]
  const independent=completed&&!hints(pid)&&!solution&&!comparison
  record(pid,{completed,solution,plan,comparison,hints:hints(pid),independent,previous:db["solved"+pid]||null})
  if(completed){
    db["solved"+pid]=independent?"Solved independently":"Solved with help"
    delete db["retry"+pid]
    if(!independent){db["mark"+pid]=true;notice("Added to your review queue")}
  }
}
function undoPractice(){
  const list=records(pid)
  const last=list.at(-1)
  if(last?.completed){
    list.pop()
    if(last.previous){db["solved"+pid]=last.previous;db["retry"+pid]=true;return}
  }
  delete db["solved"+pid]
}
function due(key){return records(key).at(-1)?.due<=Date.now()}
function schedule(){
  const entries=Object.entries(db.attempts||{}).filter(([,a])=>a.length).sort((a,b)=>a[1].at(-1).due-b[1].at(-1).due)
  return `<section class="card reading work"><h2>Spaced practice</h2>
  <p>Try again tomorrow after help or an incomplete attempt. Independent results schedule the next review in 3, 7, then 14 days. Review dates and drafts live in this browser.</p>
  ${entries.map(([key,list])=>{
    const mixed=key.startsWith("m"),id=Number(mixed?key.slice(1):key),a=list.at(-1)
    const url=mixed?"#mix/"+(id+1):link(lessons.findIndex(x=>x.ids.includes(id)||x.swap?.includes(id)),3,id)
    return `<p><a href="${url}">${mixed?"Interview "+(id+1):problems[id].title}</a> · ${due(key)?"Due now":dateText(a.due)} · ${list.length} attempt(s) · ${a.independent?"Independent":"Revisit"}</p>`
  }).join("")}
  <p><a href="#mix">Start a mixed interview →</a></p></section>`
}

const prompts=[
  ["Frame the problem","Clarify inputs, output and ambiguities. Give a boundary test and estimate how much work fits."],
  ["Compare two ideas","Name your first approach and a second candidate. Compare costs. Reject one with a concrete input or size limit."],
  ["Defend the choice","What repeated work can you avoid? State what must remain true, why each update preserves it and why that proves the result."],
  ["Implement and test","Write Python. Test a boundary and your counterexample. Include time and space bounds in comments. Run locally if possible."],
  ["Adapt the solution","Which assumption changed? Give a failing input for the old method and defend a revision."]
]
const facets=["Task and limits","Two ideas and a rejection","Invariant and proof","Tested code and costs","Adaptation"]
const coaching=["Trace a minimal input and estimate the largest input by hand.","Find a pair of cases where your cheaper shortcut makes a different decision.","Write the state in one sentence. Try merging two histories and check whether their legal futures match.","Run the reference tests against your function and compare a tiny exhaustive solver.","Cross out the changed assumption in your proof and repair the first broken step."]
let tick
function mixHeader(){
  document.title="Mixed interviews · PatternLab"
  $("rail").innerHTML=$("head").innerHTML=""
  $("top").innerHTML=`<a href="${link(li)}">← Lessons</a><a href="#mix">Mixed interviews</a>${btn("theme",db.dark?"Light mode":"Dark mode",db.dark?"sun":"moon")}`
}
function pickCase(){
  const ids=cases.map((_,i)=>i)
  const pool=[ids.filter(i=>!records("m"+i).length),ids.filter(i=>due("m"+i)),ids].find(x=>x.length)
  return pool[Math.floor(Math.random()*pool.length)]
}
function reflection(a){
  return `<details><summary>${dateText(a.time)} · ${a.independent?"Independent":"Revisit"} · ${a.confidence} confidence</summary>
    <p>${a.elapsed} · ${a.cues} hints · ${a.revealed?"Model viewed before finishing":"Committed before comparison"}</p>
    ${facets.map((f,i)=>`<h3>${f} · ${a.ratings[i]}</h3><pre class="answer">${escapeHTML(a.answers[i])}</pre>`).join("")}</details>`
}
function mixHome(){
  const done=cases.map((x,i)=>records("m"+i)).filter(x=>x.length)
  $("body").innerHTML=`<div class="guide"><h1>Mixed interviews</h1>
    <p class="sub">${cases.length} problems without topic labels. Explain your choices aloud before comparing them with a worked answer.</p>
    <section class="card reading work"><h2>${db.mock?"Continue your interview":"Start a fresh problem"}</h2>
    <p>${done.length} of ${cases.length} attempted · ${done.filter(x=>x.at(-1).independent).length} last rated independent</p>
    <p>New problems come first. Use five stages, reveal hints only after proposing two ideas and score your own evidence. Python runs in your own editor. Work is saved in this browser.</p>
    <div class="foot">${db.mock?`<button class="border" id="drop">Discard draft</button><a class="primary" href="#mix/${db.mock.id+1}">Resume</a>`:
    '<button class="border" id="timed">40-minute mock</button><button class="primary" id="untimed">Untimed interview</button>'}</div></section>
    <section class="card reading work"><h2>Five levels to check</h2>
    <p>1 · Recognition — choose a method and name the condition it needs.<br>2 · Reproduction — implement it from memory.<br>3 · Application — solve a new assignment without hints.<br>4 · Discovery — compare two ideas and prove your choice without a label.<br>5 · Adaptation — revise the proof when a constraint changes.</p>
    <p>Review the earliest gap. For levels 1–2 revisit the theory checks and repair task. For level 3 retry on LeetCode. For levels 4–5 try a new interview after a delay. A self-rating is only a guide.</p>
    <p><a href="${link(li,4)}">Review schedule →</a></p></section>
    ${cases.map((x,i)=>{
      const list=records("m"+i)
      return list.length?`<section class="card reading work"><h2>Interview ${i+1} · ${x.name}</h2>${list.map(reflection).join("")}<p><a href="#mix/${i+1}">Retry from scratch →</a></p></section>`:""
    }).join("")}</div>`
  if(db.mock)$("drop").onclick=()=>{
    if(confirm("Discard the unfinished interview? Saved attempts stay in history.")){delete db.mock;persist();mixHome()}
  }
  else for(const mode of ["timed","untimed"])$(mode).onclick=()=>{
    const id=pickCase()
    startMock(id,mode==="timed")
    location.hash="mix/"+(id+1)
  }
}
function startMock(id,timed){
  db.mock={id,timed,started:Date.now(),spent:0,stage:0,cues:0,answers:prompts.map(()=>""),help:[],ratings:[]}
  persist()
}
function elapsed(m){
  return m.spent+(m.started?Date.now()-m.started:0)
}
function pauseClock(m){
  m.spent=elapsed(m)
  m.started=null
  persist()
}
function clockText(ms){
  const n=Math.ceil(Math.max(0,ms)/1000)
  return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")
}
function interview(id){
  clearInterval(tick)
  if(!cases[id]||db.mock&&db.mock.id!==id){
    mixHome()
    if(cases[id])notice("Finish or discard the open draft before starting another interview.")
    return
  }
  if(!db.mock)startMock(id,false)
  const m=db.mock,x=cases[id],i=m.stage,finished=i===5
  const prior=records("m"+id).length
  $("body").innerHTML=`<div class="guide">
    <div class="between"><div class="eyebrow">${prior?"Retry "+prior:"First attempt"} · ${finished?"Compare":"Stage "+(i+1)+" of 5"}</div>
    ${m.timed&&!finished?`<div class="row"><b id="clock"></b><button id="pause">${m.started?"Pause":"Resume"}</button><button id="restart">Reset timer</button></div>`:""}</div>
    <h1>${x.name}</h1><p class="sub">${x.task}</p>
    ${i>=4?`<div class="decision"><b>Changed constraint</b><p>${x.change}</p></div>`:""}
    <section class="card reading work">
    ${finished?comparison(m,x):`<h2>${prompts[i][0]}</h2><p>${prompts[i][1]}</p>
    <form id="stage"><label>Your response<textarea id="draft" required rows="${i===3?14:4}" spellcheck="false"></textarea></label>
    <div class="foot"><button class="border" id="skip" type="button">Mark missing</button><button class="primary">${i===4?"Compare answers":"Commit and continue"}</button></div></form>
    <p>Committed responses stay in your attempt. ${i<2?"Enter both approaches before requesting help.":"A hint marks this response as prompted. The final hint also marks coding as prompted because the algorithm stays visible."}</p>
    <div id="help"></div>${i>=2&&i<4&&m.answers[1]?'<div class="foot"><button class="border" id="clue">Hint ${Math.min(x.cues.length,m.cues+1)} of ${x.cues.length}</button><button class="border" id="show">Show model early</button></div>':""}
    ${m.revealed?model(x):""}
    ${m.timed?'<p><button id="finish">Finish mock now</button></p>':""}`}</section>
    ${i?`<section class="card reading work"><h2>Your responses</h2>${m.answers.slice(0,i).map((v,j)=>`<h3>${facets[j]}</h3><pre class="answer">${escapeHTML(v||"Missing")}</pre>`).join("")}</section>`:""}
    </div>`
  window.scrollTo(0,0)
  if(finished){wireReview(m);return}
  $("draft").value=m.answers[i]
  $("draft").oninput=()=>{m.answers[i]=$("draft").value;persist()}
  function advance(next){
    if(next===5)pauseClock(m)
    m.stage=next
    persist()
    interview(id)
  }
  $("stage").onsubmit=e=>{
    e.preventDefault()
    if(!m.answers[i].trim()){notice("Write a response or mark this step missing.");return}
    advance(i+1)
  }
  $("skip").onclick=()=>{m.answers[i]="";advance(i+1)}
  $("help").innerHTML=x.cues.slice(0,m.cues).map(h=>"<p>"+h+"</p>").join("")
  if($("clue")){
    $("clue").disabled=m.cues>=x.cues.length||m.revealed
    $("show").disabled=!!m.revealed
    $("clue").onclick=()=>{m.help[i]=true;m.cues++;advance(i)}
    $("show").onclick=()=>{m.help[i]=true;m.help[3]=true;m.revealed=true;advance(i)}
  }
  if(m.timed){
    if(!m.started){
      $("stage").hidden=true
      $("help").hidden=true
      if($("clue"))$("clue").parentElement.hidden=true
      $("stage").insertAdjacentHTML("afterend","<p>Timer paused. Resume to continue writing.</p>")
    }
    $("finish").onclick=()=>advance(5)
    $("pause").onclick=()=>{if(m.started)pauseClock(m);else m.started=Date.now();advance(i)}
    $("restart").onclick=()=>{m.reset=true;m.spent=0;m.started=Date.now();advance(i)}
    function update(){
      const left=2400000-elapsed(m)
      $("clock").textContent=clockText(left)
      if(left<=0){m.expired=true;advance(5)}
    }
    tick=setInterval(update,500)
    update()
  }
}
function model(x){
  return `<h3>${x.method}</h3><p>${x.reasoning}</p>${snippet(x.code+"\n\n"+x.tests)}`
}
function duration(m){
  return (m.timed?"Mock":"Untimed")+" · "+clockText(elapsed(m))+(m.expired?" · time expired":"")+(m.reset?" · timer reset":"")
}
// The final cue gives the algorithm and stays visible during implementation.
// Derive the restriction on render so it also covers resumed drafts.
function prompted(m,x,j){
  return m.help[j] || (j===3 && m.cues===x.cues.length)
}
function comparison(m,x){
  return `<h2>Compare your reasoning</h2><p>${duration(m)}</p>${model(x)}
    <h3>Changed constraint</h3><p>${x.adapt}</p>
    <h3>Rate the evidence</h3><p>Use your committed work below. Choose independent only for a step you defended unaided. Mark code missing until you have tested it. External help counts as prompted. Seeing the full algorithm cue during coding counts as prompted implementation.</p>
    <form id="ratings">${facets.map((f,j)=>`<label>${f}<select required data-rating="${j}">${m.answers[j].trim()?
        '<option value="">Rate…</option>'+(prompted(m,x,j)?'':'<option>Independent</option>')+'<option>Prompted</option>':""}<option>Missing</option></select></label>`).join("")}
    <label>Confidence<select required id="confidence"><option value="">Choose…</option><option>Low</option><option>Medium</option><option>High</option></select></label>
    <button class="primary">Save attempt</button></form>`
}
function wireReview(m){
  $("ratings").onsubmit=e=>{
    e.preventDefault()
    const ratings=Array.from(document.querySelectorAll("[data-rating]"),el=>el.value)
    const gap=ratings.findIndex(r=>r!=="Independent")
    const key="m"+m.id
    record(key,{ratings,independent:gap<0,answers:m.answers,confidence:$("confidence").value,cues:m.cues,revealed:!!m.revealed,elapsed:duration(m)})
    delete db.mock
    persist()
    $("body").innerHTML=`<div class="guide"><section class="card reading work"><h2>${gap<0?"All five steps rated independent":"Revisit "+facets[gap].toLowerCase()}</h2>
      <p>${gap<0?"Try a new problem after a delay and ask someone to challenge the proof.":coaching[gap]}</p>
      <p>Next review ${dateText(records(key).at(-1).due)}</p><p><a href="#mix">Interview history →</a></p></section></div>`
    history.replaceState(null,"","#mix/0")
    window.scrollTo(0,0)
  }
}
