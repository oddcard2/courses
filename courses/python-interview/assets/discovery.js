// Only trusted lesson data is passed to these renderers.
function reveal(label, answer, detail = "") {
  return `<details class="reason"><summary>${label} ${icon("down")}</summary><p>${answer}</p>${detail}</details>`
}

function matrix(rows) {
  return `<div class="matrix" tabindex="0"><table>${rows.map((row, r) =>
    "<tr>" + row.map((x, c) => r === 0 ? '<th scope="col">'+x+'</th>' :
      c === 0 ? '<th scope="row">'+x+'</th>' : '<td>'+x+'</td>').join("") + "</tr>"
  ).join("")}</table></div>`
}

function theory() {
  const guide = l.guide
  const chapters = guide.sections.map(s => s.title).concat("Exit exercise", "Check your reasoning", "Interview challenge")
  const questions = [l.quiz, ...guide.checks]
  $("body").innerHTML = `<div class="guide">
    <div class="jump between">
      <label for="chapter">${icon("list")} Sections</label>
      <select id="chapter"><option value="">Jump to a section</option>${chapters.map((s,i) =>
        `<option value="part-${i}">${i+1}. ${s}</option>`).join("")}</select>
    </div>
    ${guide.sections.map((s,i) => `<article class="card reading" id="part-${i}">
      <div class="eyebrow">Part ${i+1} of ${guide.sections.length}</div>
      <h2>${s.title}</h2>
      ${i===0 && li===1? `<div class="decision"><b>Start without a map</b><p>Open a four-wheel lock from 0000. One turn changes one digit by ±1 with wraparound. Forbidden codes cannot be visited. Reach 0009 in the fewest turns. Now forbid 0009 and aim for 0008. Define one state, generate its successors and bound the work before naming an algorithm.</p>
      ${reveal("Compare models","0009 takes one turn. When forbidden, go 0000 → 1000 → 1009 → 1008 → 0008. Two turns require the blocked code and three cannot work because every turn flips digit-sum parity. Enumerating turn sequences repeats codes, even 0000 after a turn and its inverse. Merge equal codes because their legal futures coincide. Generate two turns per wheel as needed. This implicit graph has at most 10,000 states and 80,000 candidate moves. Explore in increasing turns, skipping forbidden and already discovered codes.")}</div>`:""}
      <p>${s.text[0]}</p>
      ${i===0 && li!==1?'<div id="trial"></div>':""}
      ${s.text.slice(1).map(p=>"<p>"+p+"</p>").join("")}
      ${s.diagram ? matrix(s.diagram) : ""}
      ${s.code ? '<p><b>Try it in Python.</b> Write the function from the argument above. Test a boundary case before comparing.</p>'+reveal("Compare your Python implementation",s.compare,snippet(s.code)) : ""}
      <div class="decision"><div class="eyebrow row">${icon("bulb")} Your turn</div>
        <p>${s.ask}</p>
        ${s.bug ? snippet(s.bug) : ""}
        ${s.widget ? '<div id="workbench"></div>' : ""}
        ${reveal("Show reasoning",s.answer,s.answerDiagram?matrix(s.answerDiagram):"")}
      </div>
      <p>${s.after}</p>
      ${s.extra ? reveal("See the reconstruction code","The tie rule skips an item whenever the row above already explains the best value.",snippet(s.extra)) : ""}
      ${s.extensionPrompt?"<h3>Try a variation</h3><p>"+s.extensionPrompt+"</p>":""}
      ${s.deeper ? reveal(...s.deeper) : ""}
      ${s.lab ? `<div class="experiment"><p>${s.lab}</p><a class="border" href="${link(li,0)}">${icon("lab")} Try in the lab</a></div>` : ""}
    </article>`).join("")}
    <section class="card reading" id="part-${chapters.length-3}">${exitMarkup()}${chooser()}</section>
    <section class="card reading" id="part-${chapters.length-2}">
      <div class="between"><h2>Check your reasoning</h2><span id="result" role="status"></span></div>
      ${questions.map(([prompt,answers],q)=>`<div class="check">
        <h3>${prompt}</h3><div class="choices row">${answers.map((x,j)=>
          `<button class="border" data-question="${q}" data-option="${j}">${x}</button>`).join("")}</div>
        <p id="feedback-${q}" aria-live="polite"></p></div>`).join("")}
      <p id="firstScore"></p><button class="border" id="resetQuiz">Retry checks</button>
    </section>
    <section class="card reading" id="part-${chapters.length-1}">
      <div class="eyebrow">Interview challenge</div><h2>Try a fresh problem aloud</h2>
      <p>${guide.challenge}</p>
      <p>First describe a baseline, its bottleneck and a tempting shortcut that might fail. Give your invariant, cost and a test case. Write your answer in My notes before comparing.</p>
      ${reveal("Compare your approach",guide.solution)}
      <h3>Recall before looking</h3><p>Without notes, say the signal, the state, the update order and a tiny failing test.</p>
      ${reveal("Check your summary",guide.recap)}
      <p><a href="#mix">Try a mixed interview without lesson labels →</a></p>
      <p>If you needed the explanation, revisit the section where your argument broke. Try again tomorrow with a changed input. You are ready to move on when you can explain why the change does or does not affect your proof.</p>
      <div class="foot"><a class="border" href="${link(li,0)}">Interactive lab</a>
      <a class="primary" href="${link(li,2)}">Python tricks</a></div>
    </section></div>`
  wireExit()
  wireChoices()
  if (li===3) pairAttempt()
  else if (li===4) capAttempt()
  else if ($("trial")) firstAttempt(li===0)
  $("chapter").onchange = e => {
    const target = $(e.target.value)
    if (target) {
      target.tabIndex = -1
      target.focus({preventScroll:true})
      target.scrollIntoView()
      e.target.value = ""
    }
  }
  const key = "checks-v2-" + li
  const selected = db[key] ||= {}
  const history=db["quizLog"+li] ||= []
  function mark() {
    const first=questions.map((_,i)=>history.find(h=>h.q===i))
    $("firstScore").textContent="First recorded answers · "+first.filter((h,i)=>h?.choice===questions[i][2]).length+" correct of "+first.filter(Boolean).length+" attempted. "+history.length+" selections recorded. Retry clears current answers only."
    let total = 0
    questions.forEach(([,options,correct,why],i) => {
      const choice = selected[i], ok = choice === correct
      if (ok) total++
      document.querySelectorAll('[data-question="'+i+'"]').forEach((b,j)=>{
        b.setAttribute("aria-pressed",choice === j)
        b.classList.toggle("miss",choice === j && !ok)
      })
      $("feedback-"+i).textContent = choice === undefined ? "" :
        ok ? "Correct. "+why : "Reconsider “"+options[choice]+"”. "+why
    })
    $("result").textContent = total+" / "+questions.length+" correct"
  }
  document.querySelectorAll("[data-question]").forEach(b => b.onclick = () => {
    history.push({q:+b.dataset.question,choice:+b.dataset.option,time:Date.now()})
    selected[b.dataset.question] = Number(b.dataset.option)
    persist()
    mark()
  })
  $("resetQuiz").onclick = () => {
    for (const q in selected) delete selected[q]
    persist()
    mark()
  }
  mark()
  const widgets = {windows: windowDemo, routes: routeDemo, table: tableDemo, keys: keyDemo, anchors: anchorDemo}
  widgets[guide.sections.find(s=>s.widget).widget]()
}

// Ask for a concrete candidate before discussing a general technique.
function firstAttempt(clips) {
  const choices = clips ? [2,1,3,2,1].map(x=>[x,1]) : [[2,4],[3,5],[3,5]]
  const unit = clips ? "MB" : "kg"
  const limit = clips ? 5 : 6
  const selected = new Set()
  $("trial").innerHTML = `<div class="eyebrow">Try a selection</div>
    <div class="row choices">${choices.map(([w,v],i)=>
      `<button class="border" aria-pressed="false" data-id="${i}">${clips?"Clip "+(i+1):"ABC"[i]} · ${w} ${unit}${clips?"":" · "+v+" pts"}</button>`).join("")}</div>
    <p id="outcome" aria-live="polite"></p>
    <p class="note"><b>What to notice.</b> ${clips?"Choose clips by tapping them. Try the smallest three. Do they form a continuous run?":"Compare starting with A against leaving it out. What does the spare capacity buy you?"}</p>`
  function update() {
    const ids = [...selected]
    const weight = ids.reduce((n,i)=>n+choices[i][0],0)
    const score = ids.reduce((n,i)=>n+choices[i][1],0)
    const gap = clips && ids.length && Math.max(...ids)-Math.min(...ids)+1!==ids.length
    const reason = gap ? "There is a gap" : weight>limit ? "Over the limit" : ids.length ? "Feasible" : "Nothing selected"
    $("outcome").textContent = weight+" / "+limit+" "+unit+" · "+score+(clips?(score===1?" clip":" clips"):" points")+" · "+reason
  }
  $("trial").querySelectorAll("button").forEach(b=>b.onclick=()=>{
    const id = Number(b.dataset.id)
    if (selected.has(id)) selected.delete(id)
    else selected.add(id)
    b.setAttribute("aria-pressed",selected.has(id))
    update()
  })
  update()
}

function setupDemo(controls, note, render, buttonLabel) {
  $("workbench").innerHTML = `<div class="choices row">${controls}</div>
    <div id="output" aria-live="polite"></div>
    <p class="note"><b>What to notice.</b> ${note}</p>`
  function update() { $("output").innerHTML = render() }
  if (buttonLabel) {
    $("workbench").querySelector(".choices").insertAdjacentHTML("beforeend", `<button class="border" id="showKeys">${buttonLabel}</button>`)
    $("showKeys").onclick = update
    $("workbench").oninput = () => { $("output").textContent="" }
  } else {
    $("workbench").oninput = update
    update()
  }
}

function windowDemo() {
  const sizes = [2,1,3,2,1]
  setupDemo(`<label>End index <input type="range" min="0" max="4" value="3" id="end"></label>
    <label>Budget (MB) <input type="range" min="0" max="9" value="5" id="budget"></label>`,
    "Move the end right at a fixed budget. The first feasible start can stay put or move right. Try a budget too small for the final clip.",
    () => {
      const end = +$("end").value, limit = +$("budget").value
      const rows = [["Start", "Clip sizes (MB)", "Total", "Fits?"]]
      let count = 0
      for (let start=0; start<=end; start++) {
        const part = sizes.slice(start,end+1)
        const sum = part.reduce((a,b)=>a+b,0)
        rows.push([start,part.join(" + "),sum,sum<=limit?'<strong>Yes</strong>':"No"])
        if (sum<=limit) count++
      }
      return `<p>End ${end} · Limit ${limit} MB · ${count} feasible starts</p>` + matrix(rows)
    })
}

// Both searches examine down, right, up, left, in that order.
function robotSearch(depthFirst) {
  const board = ["S..G",".##.","...."]
  const seen = new Set(), visits = []
  function neighbors(id) {
    const r = Math.floor(id/4), c = id%4
    return [[r+1,c],[r,c+1],[r-1,c],[r,c-1]]
      .filter(([a,b])=>board[a]?.[b] && board[a][b]!=="#")
      .map(([a,b])=>a*4+b)
  }
  function dfs(id, path) {
    seen.add(id)
    visits.push(path)
    return id===3 || neighbors(id).some(n=>!seen.has(n) && dfs(n,[...path,n]))
  }
  if (depthFirst) dfs(0,[0])
  else {
    const queue = [[0]]
    seen.add(0)
    for (const path of queue) {
      const id = path.at(-1)
      visits.push(path)
      if (id===3) break
      for (const n of neighbors(id)) {
        if (!seen.has(n)) {
          seen.add(n)
          queue.push([...path,n])
        }
      }
    }
  }
  return visits
}

function routeDemo() {
  const runs = [robotSearch(true),robotSearch(false)]
  const max = Math.max(...runs.map(r=>r.length))
  setupDemo(`<label>Cells processed <input type="range" min="1" max="${max}" value="1" id="visited"></label>`,
    "Slide to the end. Numbers indicate moves from S along the highlighted route. A shaded dot marks a cell processed on a different branch. Both searches try down before right.",
    () => {
      const step = +$("visited").value
      return '<div class="routes">'+runs.map((run,j)=>{
        const k = Math.min(step,run.length)
        const path = run[k-1]
        const seen = run.slice(0,k).map(p=>p.at(-1))
        return `<div><b>${j?"BFS":"DFS"} · ${k} processed</b><div class="robot">
          ${Array.from({length:12},(_,i)=>{
            const pos = path.indexOf(i), wall=i===5||i===6
            return `<span class="${wall?'rack':pos>=0?'path':seen.includes(i)?'passed':''}">${wall?'#':i===0?'S':i===3?'G':pos>=0?pos:seen.includes(i)?'•':''}</span>`
          }).join("")}</div>${path.at(-1)===3?"Goal reached":"Current route"} · ${path.length-1} moves</div>`
      }).join("")+"</div>"
    })
}

function equipment(exact) {
  const rows = [Array.from({length:7},(_,i)=>exact && i>0 ? null : 0)]
  for (const [weight,value] of [[2,4],[3,5],[3,5]]) {
    const prev = rows.at(-1)
    rows.push(prev.map((old,c)=>{
      if (c<weight || prev[c-weight]===null) return old
      return Math.max(old??0, value+prev[c-weight])
    }))
  }
  return rows
}

function tableDemo() {
  setupDemo(`<label>Item <select id="item"><option value="1">A</option><option value="2">B</option><option value="3" selected>C</option></select></label>
    <label>Capacity <input id="capacity" type="range" min="0" max="6" value="6"></label>
    <label><input type="checkbox" id="exact"> Exact weight</label>`,
    "Purple marks the selected cell. Green marks the source cells in the previous row. Try capacity 4 with and without exact weight. A dash means no feasible subset.",
    () => {
      const i = +$("item").value, c = +$("capacity").value
      const rows = equipment($("exact").checked)
      const weight = i===1?2:3, value = i===1?4:5
      const cells = rows.map((row,r)=>[["None","A","A B","A B C"][r],...row.map((v,s)=>{
        const css = r===i && s===c ? "target" : r===i-1 && (s===c || s===c-weight) ? "origin" : ""
        return '<span class="'+css+'">'+(v??"–")+'</span>'
      })])
      const prior = rows[i-1][c-weight]
      const take = c<weight?"too heavy":prior===null?"unreachable":value+" + "+prior+" = "+(prior+value)
      return matrix([["Items",0,1,2,3,4,5,6],...cells])+
        `<p>F(${i}, ${c}) · Skip ${rows[i-1][c]??"unreachable"} · Take ${take} · Best ${rows[i][c]??"unreachable"}</p>`
    })
}

function pairAttempt() {
  $("trial").innerHTML=`<form><label>Pair count for ABAA <input type="number" id="pairGuess" required min="0" step="1"></label>
    <button class="border">Check count</button></form><p role="status" id="outcome"></p>
    <p class="note"><b>What to notice.</b> Cover the last A. Predict the change when you uncover it. Each earlier A supplies a different partner.</p>`
  $("pairGuess").oninput=()=>{$("outcome").textContent=""}
  $("trial").querySelector("form").onsubmit=e=>{
    e.preventDefault()
    const n=+$("pairGuess").value
    $("outcome").textContent=n===3?"Yes. (0, 2), (0, 3) and (2, 3) each count once.":
      n<3?"Look again at index 3. Can you pair it with more than one earlier index?":
      "Check both conditions. Labels must match and the first index must be strictly smaller."
  }
}

function keyDemo() {
  setupDemo(["A","B"].map((id,i)=>`<label>Word ${id}<input class="key-word" id="word${id}" maxlength="12" autocapitalize="none" spellcheck="false" value="${i?"baa":"aba"}"></label>`).join(""),
    "Use up to 12 lowercase letters a–z in each field. Compare aba with baa, then replace baa with abb and predict again. Find the key that misses the change in multiplicity. Try two empty words.",
    ()=>{
      const words=[$("wordA").value,$("wordB").value]
      if(words.some(w=>!/^[a-z]{0,12}$/.test(w)))return "<p>Use up to 12 lowercase English letters in each field.</p>"
      const letters=[...new Set(words.join(""))].sort()
      const keys=[
        ["Original",words],
        ["Letter set",words.map(w=>[...new Set(w)].sort().join(""))],
        ["Sorted",words.map(w=>[...w].sort().join(""))],
        ["Counts",words.map(w=>letters.map(ch=>[...w].filter(c=>c===ch).length).join(", "))]
      ]
      return matrix([["Key","A","B","Same?"],...keys.map(([name,[a,b]])=>[name,a||"∅",b||"∅",a===b?"Yes":"No"])])+
        `<p>Count columns in alphabetical order · ${letters.join(", ")||"none"}. Omitted letters have zero counts in both words. ∅ means empty.</p>`
    }, 'Compare keys')
}

function capAttempt(){
  $("trial").innerHTML=`<form class="choices row"><label>Pair count <input id="capGuess" type="number" required min="0"></label>
    <button class="border">Check count</button></form>
    <p id="outcome" role="status"></p>
    <p class="note"><b>What to notice.</b> Mark the two 1s with different letters. Predict whether swapping one for the other can give another pair with 4. Check both positions.</p>`
  $("capGuess").oninput=()=>{$("outcome").textContent=""}
  $("trial").querySelector("form").onsubmit=e=>{
    e.preventDefault()
    const guess=+$("capGuess").value
    $("outcome").textContent=guess===7?"Yes. Four pairs use −2. The two 1s pair with each other and each pairs with 4.":
      guess<7?"Check equality with the cap. Can both copies of 1 participate?":"Check that each pair uses two distinct positions and that you only count it once."
  }
}

// Enumerate by index so the display can explain why some equivalent choices disappear.
function anchorAudit(a,target){
  const rows=[]
  for(let i=0;i<a.length-2;i++){
    const hits=[]
    for(let j=i+1;j<a.length;j++)for(let k=j+1;k<a.length;k++){
      if(a[i]+a[j]+a[k]===target)hits.push([j,k])
    }
    const values=[...new Set(hits.map(([j,k])=>[a[i],a[j],a[k]].join(", ")))]
    const repeated=i>0 && a[i]===a[i-1]
    rows.push({i,need:target-a[i],hits,repeated,keep:repeated?[]:values})
  }
  return rows
}

function anchorDemo(){
  setupDemo(`<label>Values <input id="anchorInput" value="1,1,2,2,3,3"></label>
    <label>Target <input id="residual" type="number" value="6" min="-27" max="27"></label>`,
    "Use up to 7 sorted values from −9 to 9 and an integer target from −27 to 27. Try six values 1,1,2,2,3,3 at 6. Before opening the trace for anchor 0, predict the first miss. Expand the hit that accounts for four index pairs. Predict which guard stops each run and check where the indices meet. Change the target to 4. Which copy of 1 survives the first comparison?",
    ()=>{
      const parsed=readCapInput($("anchorInput").value+"|0"), target=$("residual").valueAsNumber
      if(!parsed || !Number.isInteger(target) || Math.abs(target)>27)return "<p>Check the order, ranges and separators below.</p>"
      const rows=anchorAudit(parsed.a,target)
      const unique=[...new Set(parsed.a)]
      const lost=anchorAudit(unique,target).flatMap(r=>r.keep)
      const show=values=>values.map(v=>"("+v+")").join(" · ")||"none"
      return `<p>Index triples · ${rows.reduce((s,r)=>s+r.hits.length,0)}. Unique value triples · ${rows.flatMap(r=>r.keep).length}.</p>`+
        matrix([["i · value","Need","Suffix hits (j, k)","Emit values"],...rows.map(r=>[
          r.i+" · "+parsed.a[r.i],r.need,show(r.hits),r.repeated?"Skip anchor":show(r.keep)
        ])])+`<p>After deleting repeated inputs first · ${show(lost)}. This shortcut can lose valid triples.</p>`+suffixTables(parsed.a,rows)
    },"Compare triples")
}

// Match the value_pairs generator. Keep both bounds before and after each probe.
function suffixTrace(a,start,need){
  const steps=[]
  let left=start,right=a.length-1
  while(left<right){
    const x=a[left],y=a[right],s=x+y,from=[left,right]
    let action
    const moves=[]
    if(s<need){
      left++
      action="Low · drop row"
    }else if(s>need){
      right--
      action="High · drop column"
    }else{
      while(left<right && a[left]===x){
        left++
        moves.push([left,right,"Skip left "+x])
      }
      moves.push([left,right,left===right?"Left stops · L = R":`Left stops · ${a[left]} ≠ ${x}`])
      while(left<right && a[right]===y){
        right--
        moves.push([left,right,"Skip right "+y])
      }
      moves.push([left,right,left===right?"Right stops · L = R":`Right stops · ${a[right]} ≠ ${y}`])
      action=`Emit (${x}, ${y}) · skip runs`
    }
    steps.push({from,x,y,action,moves,hit:s===need,to:[left,right]})
  }
  return steps
}

function suffixTables(a,rows){
  return rows.filter(r=>!r.repeated).map(({i,need,hits})=>{
    const steps=suffixTrace(a,i+1,need)
    const cells=steps.map(({from,x,y,action,hit,to})=>{
      const count=hit?hits.filter(([j,k])=>a[j]===x && a[k]===y).length:0
      return [from.join(", "),x+" + "+y+" = "+(x+y),action+(hit?" · "+count+" index "+(count===1?"pair":"pairs"):""),to.join(", ")]
    })
    const guards=steps.filter(step=>step.hit).map(({from,moves})=>
      reveal(`Expand the hit at (${from.join(", ")})`,
        "Each skip changes one index. Each stop shows the first failed test in the corresponding while guard.",
        matrix([["L","R","Action"],[...from,"Emit pair"],...moves]))
    ).join("")
    return reveal(`Anchor ${i} · need ${need} · trace the suffix`,
      "Follow left and right indices in value_pairs from Python tricks. Each row spans one comparison and all moves before the next comparison. Stop when the indices meet.",
      matrix([["L, R","Sum","Decision","Next L, R"],...cells])+guards)
  }).join("")
}
