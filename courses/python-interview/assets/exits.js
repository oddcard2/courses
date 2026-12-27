const exits=[
  {
    title:"Can the right answer hide a broken rule?",
    ask:"For [1, 1, 4] and budget 3, predict the last interval after one removal. What is the longest affordable length? How many nonempty intervals are affordable? Explain whether the same update can answer both questions.",
    proof:"One removal leaves [1, 4] costing 5. The best length remains 2. There are only three affordable intervals, both ones and the pair. Adding width after each step gives 1 + 2 + 2 = 5 with one removal.",
    code:`def count_runs(xs, budget):
    left = total = answer = 0
    for right, x in enumerate(xs):
        total += x
        @ total > budget:
            total -= xs[left]
            left += 1
        assert total <= budget
        answer += right - left + 1
    return answer`,
    options:["if","while"],
    test:i=>{
      const a=budgetAudit(i===0)
      return `${a.cases} inputs · ${a.invalid} failed assertions · ${a.wrongMax} wrong maxima · ${a.wrongCount} wrong counts. `+
        (a.first?"Try "+a.first+". Which starts would you overcount?":"Every remaining suffix is affordable. Removing its first elements cannot increase the sum.")
    },
    notice:"Run the broken line first. We compare both objectives with all start/end pairs for lengths 0–5, values 0–3 and budgets 0–4, and check the assertion separately. Change the line until both tests pass.",
    extra:`<h3>Defend the weaker invariant</h3><p>Suppose the previous record is w. The one-removal method holds a width of w, possibly invalid. The only way to beat the record at the next endpoint is a valid suffix of length w + 1. A longer one would already have beaten w before the new element arrived. Test that one candidate. On failure, discard its start forever because future nonnegative costs cannot help it. On success, grow the record. This proves the length only. Save indices when the record grows if you need a valid witness.</p>
    <p>Now change the budget to one letter replacement. On AABAB the historical count of A reaches 3 at AABA. The final ABAB has only two of each letter, yet the best length 4 has a real witness. When the historical count first rises, the old width was at most the old count plus the budget. The new width therefore fits the new count plus budget and contains that many copies. Until the next rise, that witness can extend right to any newly accepted record length. A stale count can keep a bad interval alive but cannot invent a record.</p>
    <h3>Price each operation</h3><p>For 100,000 items, even a constant-time sum query leaves 5,000,050,000 nonempty intervals. Moving two boundaries makes at most 200,000 insertions and removals. A Python set looks up a hash and checks equality on candidate entries. Membership averages constant time for small keys. Rebuilding a 500-character slice as a key at 99,501 positions copies 49,750,500 characters before hashing. Keep counts of individual characters instead, deleting zero counts when dictionary size means distinct values.</p>`
  },
  {
    title:"Return through the junction",
    ask:"Walk S–J–D–G. A side passage J–K leads to a permanent key. D requires it. All edges work both ways and cost one. Mark each location once. Which needed move gets rejected? Draw the two histories, define a better state, then give an actual shortest path.",
    proof:"S → J and S → J → K → J end at the same place. Only the second history can enter D. From K, the location rule rejects the return to J. Keep a key bit and reconstruct S → J → K → J → D → G in five moves.",
    code:`from collections import deque

def moves(graph):
    q = deque([("S", False, 0)])
    seen = set()
    while q:
        p, key, d = q.popleft()
        state = @
        if state in seen:
            continue
        seen.add(state)
        if p == "G":
            return d
        for n in graph[p]:
            if n != "D" or key:
                q.append((n, key or n == "K", d+1))
    return -1`,
    options:["p","(p, key)"],
    test:i=>{
      const runs=[corridor,{...corridor,S:["J","G"]},{...corridor,J:["S","D"]}]
      return runs.map((graph,j)=>{
        const result=simulateMoves(graph,!!i)
        return ["Corridor","Direct shortcut","No key access"][j]+" · "+result+" expected "+pathOracle(graph)
      }).join(" / ")+(i?". Distinct futures survive. Now move the check to enqueue time to prevent duplicate entries.":". The direct path masks a lost history. Compare the two arrivals at J.")
    },
    notice:"Run all three maps. A separate exhaustive search enumerates paths without repeating a full state. Compare the distance when the key is essential and when a shortcut bypasses it. Here the pop check deliberately permits duplicates in the queue.",
    extra:`<h3>Build a counterexample from a failed model</h3>
    <p>Start with all move sequences. Even with four options per step, depth 20 admits up to 4²⁰ candidate sequences. Instead of listing them, ask which endings can share a future. If stuck, draw two arrivals that your rule merges. Give exactly one of them a new legal move. Put the goal beyond that move, then remove every unrelated branch. That is how the key corridor was built.</p>
    <p>At equal cost the earlier arrival with the same state dominates a later one. For a wall budget a shorter arrival with fewer breaks left might lose. Try a one-step shortcut that spends your last break and a three-step detour that saves it. Put one final wall before the goal. Which arrival must survive?</p>
    <p>With R × C cells and k breaks, there are at most RC(k + 1) states. Each is enqueued once with a discovery check, then tests at most four edges. That gives linear work in the number of states and the same space bound. Copying a path of length d on every enqueue costs another d references each time. Store one parent per state. A deque removes at the front without shifting the remaining entries as list.pop(0) does.</p>`
  },
  {
    title:"Recover a schedule by index",
    ask:"Three single-use jobs have (minutes, reward) pairs [(2, 5), (2, 5), (3, 9)]. You have four minutes. Give the indices of an optimal schedule, then explain what a one-row score loses. With one minute, what changes between exact fill and at most?",
    proof:"At four minutes the last job gives 9. Skipping it leaves 10. Look up the row above at the same capacity. If its score is smaller, take this job, subtract its time and move up. The two equal jobs have different indices. At one minute the empty schedule wins under an upper bound, while exact fill is impossible.",
    code:`def possible(items, target):
    dp = [True] + [False] * target
    for x in items:
        for t in @:
            dp[t] |= dp[t-x]
    return dp[target]`,
    options:["range(x, target+1)","range(target, x, -1)","range(target, x-1, -1)"],
    test:i=>[[[3],6],[[3,3],6],[[2],2],[[],0]].map(([items,t])=>{
      const row=Array(t+1).fill(false)
      row[0]=true
      for(const x of items)for(let j=x;j<=t;j++){
        const k=i?t-j+x:j
        if(i!==1||k>x)row[k]||=row[k-x]
      }
      const sums=items.reduce((a,x)=>a.concat(a.map(v=>v+x)),[0])
      return `[${items}] → ${t} gives ${row[t]}, expected ${sums.includes(t)}`
    }).join(" / ")+". "+["Can one 3 pay 6? Inspect the row used at 3.","Which iteration reads the empty subset?","Descending keeps each source in the previous row and includes x."][i],
    notice:"Each result is checked against explicit subset sums. Look for illegal reuse and a missed boundary. Then make vouchers reusable. Which previously failing line becomes correct?",
    extra:`<h3>How much history is enough?</h3>
    <p>Deleting the item count merges F(0, 2) = 0 with F(1, 2) = 4 for the equipment below. Deleting capacity merges F(1, 1) = 0 with F(1, 2) = 4. Two budgets need two coordinates. A job costing (0 CPU, 1 GB) and paying 5 updates (2, 2) from old (2, 1). Scanning GB upward would read a new 5 and manufacture 10. Scan both budgets down for single use.</p>
    <p>With 100 items and capacity 10,000, a dense table has 1,010,101 cells. One row uses 10,001, but overwrites the previous choices. Keep decision bits or recompute prefixes to recover a witness. A cached recursion pays for tuple keys, hashing and stack frames even when many states are never reached. In Python, copying a row takes linear time and multiplying a nested list shares rows.</p>
    <p>At capacity 10⁹ with 30 items, even a byte per capacity exceeds 256 MiB. Split into two groups of 15, enumerate 32,768 subsets per side, sort one side by weight and keep prefix-best rewards. Binary search each compatible remainder. For reachability a bitset packs states, but a Python integer shift touches multiple machine words. Its cost grows with the bit length.</p>`
  }
]

function simulateMoves(graph,full){
  const q=[["S",false,0]], seen=new Set()
  for(const [p,key,d] of q){
    const state=full?p+key:p
    if(seen.has(state))continue
    seen.add(state)
    if(p==="G")return d
    for(const n of graph[p])if(n!=="D"||key)q.push([n,key||n==="K",d+1])
  }
  return -1
}
function pathOracle(graph,p="S",key=false,path=[]){
  if(p==="G")return path.length
  if(path.includes(p+key))return -1
  const costs=graph[p].filter(n=>n!=="D"||key).map(n=>pathOracle(graph,n,key||n==="K",[...path,p+key])).filter(x=>x>=0)
  return costs.length?Math.min(...costs):-1
}
function auditWindow(){
  $("experimentArea").innerHTML=`<label>Budget <input type="range" id="limit" min="0" max="6" value="3"></label>
    <label>Arrivals <input type="range" id="arrivals" min="1" max="3" value="1"></label>
    <div id="paired"></div><p><b>What to notice</b> · Predict the last step, then try budget 5. Does a single removal restore validity there?</p>`
  function draw(){
    const k=+$("limit").value,n=+$("arrivals").value,xs=[1,1,4]
    $("paired").innerHTML=`<h3>After ${n} of 3 · Budget ${k}</h3><div class="twins">`+[false,true].map(once=>{
      const s=budgetTrace(xs,k,once)[n-1]
      return `<div><b>${once?"if":"while"} total &gt; budget</b><div class="tiles">${xs.map((x,j)=>`<span class="${j<s.left?"gone":j>=n?"":s.valid?"good":"bad"}">${x}</span>`).join("")}</div>
        Remove ${s.removed.join(", ")||"nothing"}<br>Sum ${s.total} · ${s.valid?"valid":"over"}<br>Best ${s.best} · Count ${s.count}</div>`
    }).join("")+"</div>"
  }
  $("limit").oninput=$("arrivals").oninput=draw
  draw()
}

function auditRoute(){
  const runs=[keyRoute(false),keyRoute(true)]
  $("experimentArea").innerHTML=`<label>Queue pops <input type="range" id="pops" min="0" max="${runs[1].length-1}" value="0"></label>
    <div id="paired"></div><p><b>What to notice</b> · 0 means no key, 1 means carrying it. Predict pop 3, then compare parents. The first queue stops when empty. Each child points back to its parent.</p>
    <h3>Will it fit?</h3><p>Try 1,000 × 1,000 cells with 30 breaks. Would a byte per state fit 16 MiB? What about five bytes including a parent? Exclude the frontier for now.</p>
    <label>Breaks <input type="range" id="breaks" min="0" max="30" value="30"></label><p id="memory"></p>`
  function draw(){
    const k=+$("pops").value, b=+$("breaks").value, m=1e6*(b+1)/2**20
    $("memory").textContent=`${b} breaks · ${b+1} million states. Flags ${m.toFixed(1)} MiB · With parents ${(5*m).toFixed(1)} MiB. Python tuple sets cost more. Find the highest budget that fits each packed representation.`
    $("paired").innerHTML=`<h3>After ${k} pops</h3><div class="twins">`+runs.map((run,i)=>{
      const s=run[Math.min(k,run.length-1)]
      return `<div><b>${i?"Location + key":"Location only"}</b><div class="tiles">${s.q.map(v=>"<span class='good'>"+v+"</span>").join("")||"Queue empty"}</div>
        ${s.event}<p>${Object.entries(s.parent).slice(1).map(([c,p])=>c+" ← "+p).join(" · ")}</p>
        <b>${s.path.join(" → ")||(!s.q.length?"No route":"")}</b></div>`
    }).join("")+"</div>"
  }
  $("pops").oninput=$("breaks").oninput=draw
  draw()
}

function auditPack(){
  $("experimentArea").innerHTML=`<h3>From calls to cells</h3><p>Return to equipment (2, 4), (3, 5), (3, 5). Predict the repeated call when capacity is 6. F(i, c) uses the first i items and at most c capacity.</p>
    <label>Capacity <input type="range" id="cap" min="0" max="6" value="6"></label>
    <label>View <select id="phase"><option>1 · Recursive calls</option><option>2 · Repetitions</option><option>3 · Cached graph</option><option>4 · Table</option></select></label>
    <div id="paired"></div><p><b>What to notice</b> · Follow both paths to F(1,3). On a cache hit the whole subtree disappears. Change capacity to 2. Which table cells does recursion actually visit?</p>`
  function draw(){
    const c=+$("cap").value,stage=$("phase").selectedIndex
    const {root,nodes,unique,byKey,hits}=packCalls(c)
    const tag=n=>`<span class="${stage&&byKey.get(n.key).length>1?"good":""}">F(${n.key}) = ${n.value}</span>`
    const tree=n=>tag(n)+(n.edges.length?"<ul>"+n.edges.map(([k,v])=>"<li>"+k+" → "+tree(v)+"</li>").join("")+"</ul>":"")
    const title=`<h3>Capacity ${c} · Reward ${root.value}</h3>`
    const view=stage<2?'<div class="branches">'+tree(root)+'</div>':stage===2?
      matrix([["Computed once","Dependencies"],...unique.map(n=>[tag(n),n.edges.map(([k,v])=>k+" → F("+v.key+")").join(" · ")||"base"])]) :
      matrix([["i / c",...Array.from({length:c+1},(_,j)=>j)],...equipment(false).map((row,i)=>[i,...row.slice(0,c+1).map((v,j)=>byKey.has(i+","+j)?"<strong>"+v+"</strong>":v)])])
    $("paired").innerHTML=title+view+`<p>${["Every edge calls the function again. The call stack holds at most four frames.","Green marks repeated arguments, including leaves.","Each row is one cache entry. Follow the arrows to smaller item counts.","Green cells are reached from the requested state. Fill rows from top to bottom."][stage]}</p>
      <p>${nodes.length} plain calls · ${unique.length} cached states including base cases · ${hits} cache hits · ${4*(c+1)} table cells · ${c+1} cells compressed</p>`
  }
  $("cap").oninput=$("phase").onchange=draw
  draw()
}

function exitMarkup(){
  const x=exits[li]
  return `<div class="work"><div class="eyebrow">Exit exercise · Make a prediction</div>
    <h2>${x.title}</h2><p>${x.ask}</p>
    <form id="prediction"><label>Your argument<textarea required id="argument"></textarea></label>
    ${li===2?'<label>Job indices, separated by commas<input id="jobs" required placeholder="e.g. 0, 2"></label>':""}
    <button class="primary">Check your prediction</button></form>
    <p role="status" id="response"></p>
    <div id="debrief" hidden>${li>=3?"":"<p>"+x.proof+"</p>"}<div class="decision" id="experimentArea"></div>
    ${li>=3?reveal("Compare your prediction",x.proof):""}${x.extra}
    <h3>Repair the Python</h3><p>${x.notice}</p>
    <div id="broken"></div><label>Replacement <select id="repair">${x.options.map(op=>"<option>"+escapeHTML(op)+"</option>").join("")}</select></label>
    <button class="primary" id="testPatch">Run checks</button><p id="verdict" role="status"></p>
    <p>These checks simulate the selected lines in JavaScript. Copy the snippet to run it in Python.</p>
    ${x.rewrite?`<h3>Optional rewrite · No extra credit</h3><p>${x.rewrite.ask}</p>
      ${reveal("Compare your rewrite",x.rewrite.answer,snippet(x.rewrite.code))}`:""}</div></div>`
}

function wireExit(){
  const x=exits[li]
  $("prediction").onsubmit=e=>{
    e.preventDefault()
    if(!$("argument").value.trim())return
    if(li===2){
      const ids=$("jobs").value.split(",").map(s=>s.trim())
      const msg=ids.some(v=>!/^\d$/.test(v)||+v>2)?"Use indices 0 through 2.":
        new Set(ids).size<ids.length?"A job can only be taken once. Equal rewards need separate indices.":
        ids.reduce((a,j)=>a+[2,2,3][j],0)>4?"Over four minutes. Remove a job.":
        ids.join("")!=="01"&&ids.join("")!=="10"?"Feasible. Can two shorter jobs beat it?":"Optimal distinct indices."
      $("response").textContent=msg
      if(!msg.startsWith("Optimal"))return
    }
    $("debrief").hidden=false
    const refresh=[auditWindow,auditRoute,auditPack,auditParcels,auditGaps][li]()
    $("repair").onchange=()=>{
      $("broken").innerHTML=snippet(x.code.replace("@",$("repair").value))
      $("verdict").textContent=""
      if(refresh)refresh()
    }
    $("repair").onchange()
    $("testPatch").onclick=()=>{$("verdict").textContent=x.test($("repair").selectedIndex)}
    $("debrief").scrollIntoView({block:"nearest"})
  }
}
const decisions=[
  [
    ["Longest affordable stretch, nonnegative costs","Moving boundary","Each discarded start remains unaffordable."],
    ["Count exact sums with refunds","Prefix frequencies","Count earlier totals equal to current total minus target. Seed zero once."],
    ["Shortest sum ≥ target with refunds","Increasing prefix deque","A later, smaller prefix beats an earlier, larger one for every future end. Drop dominated backs. Pop successful fronts because waiting would lengthen the answer."],
    ["Maximum in every fixed-width block","Decreasing index deque","Keep indices in decreasing order of value. Expire old fronts. A later larger value survives longer and dominates smaller backs."]
  ],[
    ["Only need some path through open cells","DFS or BFS","A stack suffices. Distance order adds no guarantee you need."],
    ["Fewest unit moves from one entrance","FIFO from one source","Every new layer adds exactly one."],
    ["Time until nearest leak arrives","FIFO from all leaks","All leaks start at time zero. Initializing them together computes the minimum."],
    ["Edges take zero or one minute","0–1 BFS","Relax better distances. Push zero to the front and one to the back."],
    ["Edges take one or seven minutes","Dijkstra","Use a min-heap. Settle on cheapest removal because later nonnegative paths cannot improve that cost."],
    ["Unit moves with two wall breaks","FIFO with extra state","The same coordinate has three possible remaining allowances. Keep them separate."]
  ],[
    ["30 jobs, capacity 10⁹, 256 MiB","Split and combine","Enumerate 2¹⁵ subsets per half. One byte per capacity already exceeds memory."],
    ["100 single-use jobs, capacity 500, best score only","Descending row","An upward scan can take the same job twice."],
    ["Unlimited two-minute jobs worth 5, four minutes","Ascending row","The second copy must be allowed to read the first. Expect 10."],
    ["Single-use jobs, CPU and memory limits","Two descending budgets","One residual budget cannot determine feasibility. Keep and protect both."]
  ]
]
function chooser(){
  const list=decisions[li],options=list.map(x=>x[1]).sort()
  const ext=extensions[li]
  return `<div class="work"><h3>Choose a method</h3><p>Predict the property that makes each choice safe. Try changing one condition until it fails.</p>${list.map(([ask],i)=>`<label>${ask}<select data-pick="${i}"><option value="">Choose…</option>${options.map(o=>"<option>"+o+"</option>").join("")}</select></label><p role="status"></p>`).join("")}
    <h3>Test the boundary</h3><p>${ext.ask}</p>
    ${reveal("Compare your argument",ext.answer,ext.code?snippet(ext.code):"")}</div>`
}
function wireChoices(){
  document.querySelectorAll("[data-pick]").forEach(el=>el.onchange=()=>{
    const [,answer,why,alternatives]=decisions[li][el.dataset.pick]
    const feedback=alternatives?.[el.value]??((el.value===answer?"Correct. ":"Try again. ")+why)
    el.parentElement.nextElementSibling.textContent=el.value?feedback:""
  })
}
const extensions=[
  {
    ask:"Now every upload must contain exactly three clips. Find the cheapest upload in [2, 1, 3, 2, 1]. What makes one removal sufficient? Then count the nonempty intervals in AAB with exactly one distinct label and with exactly zero.",
    answer:"The three sums are 6, 6 and 6. The outgoing index is fixed by length, even with negative corrections. Each arrival after filling the first block evicts exactly one item. For AAB there are four one-label intervals (each single and AA), and zero with no labels. Subtract at_most(−1) = 0 at the boundary. Test both with the earlier at_most function.",
    code:`def cheapest(xs, width):
    if not 1 <= width <= len(xs):
        return None
    cost = sum(xs[i] for i in range(width))
    best = cost
    for i in range(width, len(xs)):
        cost += xs[i] - xs[i-width]
        best = min(best, cost)
    return best

assert cheapest([2,1,3,2,1], 3) == 6
assert cheapest([4,-3,1], 2) == -2`
  },{
    ask:"On a two-by-two board with only the lower-right corner blocked, label the open cells A, B, C in reading order. Write an adjacency list and a neighbor generator. Can the same search use both? Compare storage on a larger open board.",
    answer:"A connects to B and C. Both connect back only to A. A stored list pays for each vertex and each directed neighbor entry. The generator stores just offsets beyond the board. Each expansion tries four directions. Either representation works because a queue only needs a way to iterate legal successors. Replace next_cells(p) with adj[p] to swap.",
    code:`a, b, c = (0,0), (0,1), (1,0)
adj = {a: [b,c], b: [a], c: [a]}
board = ["..", ".#"]

def next_cells(p):
    r, col = p
    for dr, dc in [(0,1),(1,0),(0,-1),(-1,0)]:
        i, j = r+dr, col+dc
        if 0 <= i < 2 and 0 <= j < 2 and board[i][j] != "#":
            yield i, j

for p in adj:
    assert set(adj[p]) == set(next_cells(p))`
  },{
    ask:"Two weights collide and leave their absolute difference. Can the best split into two teams always be realized by collisions? Try [8, 3, 4]. A lower bound alone is only half a proof.",
    answer:"Every collision expands into a signed sum of disjoint original weights. Its absolute final value is at least the minimum partition difference. Start from an optimal split and collide across the two sides. Put the remainder on the heavier stone’s side. Each side loses the same amount. If a side empties with two or more positive stones on the other, moving any one across in this reduced split strictly improves the difference. Flipping that entire stone’s original group would improve the original split, a contradiction. Thus at most one stone remains. For 8 against 3 and 4, first leave 5, then 1. Try the equal case [4, 2, 2] and explain the empty result."
  }
]

const parcelTests=[[1,6,4,5,10],[-1,1],[5],[1,1],[],[0,0,0],[1,6,4,1]]

function parcelSteps(xs,choice) {
  const counts=new Map()
  const steps=[{counts:[],total:0}]
  let total=0
  for(const x of xs) {
    // Python's remainder with a positive divisor is nonnegative.
    const r=((x%5)+5)%5
    const key=choice===0?r:(5-r)%5
    const add=choice===1?Number(counts.has(key)):counts.get(key)??0
    total+=add
    counts.set(r,(counts.get(r)??0)+1)
    steps.push({counts:[...counts],x,key,r,add,total})
  }
  return steps
}

exits.push({
  title:"Pack two parcels",
  ask:"Each pair of distinct positions qualifies if its two weights sum to a multiple of five. For [1, 6, 4, 5, 10], predict every qualifying pair of indices i &lt; j. Find the first weight where a yes/no test for any earlier partner loses a pair. Explain how to avoid trying all pairs, including two multiples of five.",
  proof:"The pairs are (0, 2), (1, 2) and (3, 4). At index 2, both 1 and 6 work with 4. Their remainders are identical. Keep how many earlier weights have each remainder. For x, an earlier y works exactly when y % 5 equals (−x) % 5. That includes remainder zero matching itself. Query before writing to exclude self-pairs.",
  code:`def parcels(weights):
    counts, total = {}, 0
    for x in weights:
        total += @
        r = x % 5
        counts[r] = counts.get(r, 0) + 1
    return total`,
  options:["counts.get(x % 5, 0)","int((-x) % 5 in counts)","counts.get((-x) % 5, 0)"],
  test:choice=>{
    const failures=[]
    for(const xs of parcelTests) {
      const actual=parcelSteps(xs,choice).at(-1).total
      let expected=0
      for(let j=0;j<xs.length;j++)for(let i=0;i<j;i++)if((xs[i]+xs[j])%5===0)expected++
      if(actual!==expected)failures.push(`[${xs}] returned ${actual}, expected ${expected}`)
    }
    return (failures.length?failures.join(". ")+". ":"All seven passed. ")+[
      "Equal remainders make the difference divisible by five. Which remainders make the sum divisible?",
      "Membership loses the second valid partner. What quantity should each successful lookup contribute?",
      "Each pair is counted at its second position. Five possible remainders bound the space, so the scan takes linear time."
    ][choice]
  },
  notice:"Run the displayed line, then try the others. The checks compare all seven presets with explicit pairs. The trace above marks the selected line. On [1, 6, 4, 1] step through each arrival. Which incorrect line still gets the final count right?",
  extra:"",
  rewrite:{
    ask:"Replace the dictionary with a list of exactly five counters. Without looking at the model, run your version in Python on [−1, 1], [0, 0, 0] and []. Explain why every index is in bounds. Would you still choose this representation with a divisor of one billion and only a thousand parcels?",
    answer:"With a positive divisor 5, Python puts even a negative dividend’s remainder in 0 through 4. Index directly by that remainder. The same prefix invariant holds because the storage changes while the key stays the same. This takes O(n) time and constant space with no collisions. A billion slots for a thousand inputs would waste memory, so switch to a dictionary for that sparse domain.",
    code:`def direct_parcels(weights):
    counts = [0] * 5
    total = 0
    for x in weights:
        total += counts[(-x) % 5]
        counts[x % 5] += 1
    return total

assert direct_parcels([-1, 1]) == 1
assert direct_parcels([0, 0, 0]) == 3
assert direct_parcels([]) == 0`
  }
})

function auditParcels() {
  $("experimentArea").innerHTML=`<label>Weights <select id="parcelCase">${parcelTests.map((xs,i)=>`<option value="${i}">[${xs.join(", ")}]</option>`).join("")}</select></label>
    <label>Parcels processed <input id="arrivals" type="range" min="0"></label>
    <div id="paired" aria-live="polite"></div>
    <p><b>What to notice.</b> On the first preset pause before 4. Predict how much each rule will add. On [1, 6, 4, 1] compare the second and final totals. Can a false match and a missed match cancel out?</p>`
  const slider=$("arrivals")
  function draw() {
    const xs=parcelTests[+$("parcelCase").value]
    const n=+slider.value
    const names=["Equal residue","Presence","Frequency"]
    const rows=names.map((name,i)=>{
      const s=parcelSteps(xs,i)[n]
      const mark=i===$("repair").selectedIndex?" ←":""
      return [name+mark,s.key??"–",s.add??"–",s.total]
    })
    const current=parcelSteps(xs,2)[n]
    const counts=current.counts.map(([r,v])=>`<span class="good">${r} × ${v}</span>`).join("")
    $("paired").innerHTML=`<h3>After ${n} of ${xs.length} · [${xs.slice(0,n).join(", ")}]</h3>
      <p>${n?`Read ${current.x} · Remainder ${current.r}`:"No arrivals"}</p>`+
      matrix([["Rule","Key","+","Total"],...rows])+
      `<p>← marks the selected Python line below. Each rule queries the old table, then inserts the weight’s remainder.</p>
      <div class="tiles">${counts||"Empty table"}</div>Remainder × count after ${n} arrivals`
  }
  function reset() {
    slider.max=parcelTests[+$("parcelCase").value].length
    slider.value=0
    slider.disabled=slider.max==="0"
    draw()
  }
  slider.oninput=draw
  $("parcelCase").onchange=reset
  reset()
  return draw
}

decisions.push([
  ["Count by badge number 0 to 99 with worst-case constant lookup","Direct array","Index 100 counters directly. No collision can lengthen a lookup."],
  ["Do any IDs repeat in a sparse stream? Keep the least information per ID in one pass.","Set membership","Only the fact that a key has appeared matters. A huge direct array wastes memory.",
    {"Frequency lookup":"Counts also work, but a yes/no answer only needs presence. Which method lets you discard the multiplicity?"}],
  ["For unordered IDs, report each ID and its count in increasing ID order without hashing","Sort and scan runs","Sorting brings equal IDs together in the requested order. Count each run, including the final one. A frequency table alone needs another step to order the keys."],
  ["Sorted numbers, target sum, constant extra space","Two pointers","Start at both ends. A sum below target rules out this left value with every remaining right value. A sum above target rules out the right one."],
  ["Report the running pair count after every scan of sparse IDs, storing only observed keys","Frequency lookup","One successful hit may represent many legal earlier choices."]
])

extensions.push({
  ask:"A colleague adds hash(word) to a set to save space when detecting duplicate labels. Can a collision change the answer? Run the code below after predicting the number of entries. How would you handle an unhashable list of integer readings as a label?",
  answer:"All three labels deliberately return the same hash. A set of hash codes therefore has size one. The labels named a and b compare unequal and occupy separate entries. Another instance named a compares equal to the first and shares its entry. A tuple of integers captures list order and remains hashable. Charge linear time to copy and first hash the readings and allow linear work for an equality comparison.",
  code:`from dataclasses import dataclass

@dataclass(frozen=True)
class Label:
    name: str

    def __hash__(self):
        return 7

a, b, again = Label("a"), Label("b"), Label("a")
assert a is not again and a == again
assert len({hash(a), hash(b), hash(again)}) == 1
assert len({a, b, again}) == 2
counts = {a: 1, b: 2}
counts[again] = 3
assert len(counts) == 2 and counts[a] == 3`
})

const gapTests=[
  [[1,1,2,5,5],3], [[0,3],3], [[0,0,0],0], [[-3,0,4],4],
  [[1,2,3],9], [[2],0], [[],1]
]

function gapSteps(a,d,choice) {
  let left=0,total=0
  const steps=[{left,total,add:0}]
  for(let right=1;right<a.length;right++){
    while(left<right && (choice===1?a[right]-a[left]>d:a[right]-a[left]>=d)){
      left++
      if(choice===0)break
    }
    total+=left
    steps.push({left,total,add:left})
  }
  return steps
}

exits.push({
  title:"How far apart are the readings?",
  ask:"Integer readings [1, 1, 2, 5, 5] are in nondecreasing order. Count index pairs i &lt; j with a[j] − a[i] ≥ 3. List the partners of each 5 and predict how many new pairs the first 5 adds. Can you scan from left to right in linear time? Explain why a boundary can advance without retreating.",
  proof:"Each 5 works with indices 0, 1 and 2. The first adds three, the next adds the same three, for six pairs. Fix right. If index i works, every earlier left index works too because its reading is no larger. Those indices stay valid at later ends. Maintain the left index L as the length of the qualifying prefix. It starts at zero. Test the next candidate while it qualifies and lies strictly before right. On stopping, every later partner is too large or illegal. Add L for this right index R. Both indices advance at most n times. This costs O(n) time and O(1) extra space, even if one arrival moves the boundary many times.",
  code:`def far_apart(a, d):
    L = total = 0
    for R in range(1, len(a)):
        @:
            L += 1
        total += L
    return total`,
  options:["if L < R and a[R] - a[L] >= d",
           "while L < R and a[R] - a[L] > d",
           "while L < R and a[R] - a[L] >= d"],
  test:choice=>{
    const errors=[]
    for(const [a,d] of gapTests){
      const got=gapSteps(a,d,choice).at(-1).total
      let expected=0
      for(let j=1;j<a.length;j++)for(let i=0;i<j;i++)if(a[j]-a[i]>=d)expected++
      if(got!==expected)errors.push(`[${a}] at ${d} returned ${got}, expected ${expected}`)
    }
    return (errors.length?errors.join(". ")+". ":"All seven passed. ")+[
      "Can a single new reading make several earlier positions qualify at once?",
      "Which qualifying pairs sit exactly on the threshold?",
      "The strict index guard excludes self-pairs even at gap zero. Each earlier index qualifies once per eligible end."
    ][choice]
  },
  notice:"Run each replacement. The simulation compares seven presets with explicit pairs. Watch the marked row above after each change. Try [0, 3] to isolate the equality test. Predict whether the first line happens to pass.",
  extra:"",
  rewrite:{
    ask:"On nondecreasing integer readings, count gaps in [lo, hi] for integers 0 ≤ lo ≤ hi. Use the repaired function. Prove the subtraction and test repeats and both boundaries. Then allow fractional readings. What happens on [1, 4.5] with lo = hi = 3? If readings are exact tenths, predict the count on [1.1, 4.1] with those same bounds. Compare the result in Python using floats and exact units.",
    answer:"Start with gaps at least lo. Cancel exactly those strictly above hi. Integer readings give integer gaps, so far_apart(a, hi + 1) would work for integer bounds. With fractional readings, 3.5 lies above 3 but below 4. Subtracting gaps at least 4 leaves one spurious pair. Instead reuse the strict comparison from the second repair choice for the subtraction. It now has exactly the job it does correctly. Each scan takes linear time and constant extra space. Copy the repaired far_apart first.</p><p>The proof assumes exact subtraction and comparisons. <a href='https://docs.python.org/3/tutorial/floatingpoint.html'>Binary floats</a> approximate many decimal fractions. On a typical Python build, 4.1 − 1.1 gives 2.9999999999999996 and drops a boundary pair. Parse the source decimals into integer tenths, scaling both bounds too, or construct Decimal values directly from text with enough arithmetic precision.",
    code:`def gap_range(a, lo, hi):
    above = left = 0
    for right in range(1, len(a)):
        while left < right and a[right] - a[left] > hi:
            left += 1
        above += left
    return far_apart(a, lo) - above

assert gap_range([1, 4, 5], 3, 3) == 1
assert gap_range([1, 4.5], 3, 3) == 0

# Compare this output with exact tenths.
approx = 4.1 - 1.1, gap_range([1.1, 4.1], 3, 3)
# Try print(approx) on your machine.
assert gap_range([11, 41], 30, 30) == 1

from decimal import Decimal
exact = [Decimal("1.1"), Decimal("4.1")]
assert gap_range(exact, 3, 3) == 1

assert gap_range([1, 1, 2, 5, 5], 3, 3) == 2
assert gap_range([1, 1, 2, 5, 5], 0, 0) == 2`
  }
})

function auditGaps(){
  $("experimentArea").innerHTML=`<label>Readings and minimum gap
    <select id="gapCase">${gapTests.map(([a,d])=>`<option>[${a.join(", ")}] · ${d}</option>`).join("")}</select></label>
    <label>Right index <input id="rounds" type="range" min="0"></label>
    <div id="paired" aria-live="polite"></div>
    <p><b>What to notice.</b> On the first preset pause at index 2. Predict the new partners at index 3, then compare the three rules. One stops too soon. Another misses the equality case. An arrow marks the Python choice below.</p>`
  const slider=$("rounds")
  function draw(){
    const [a,d]=gapTests[$("gapCase").selectedIndex]
    const j=+slider.value
    const rows=["if ≥","while >","while ≥"].map((label,i)=>{
      const {left,add,total}=gapSteps(a,d,i)[j]
      return [label+(i===$("repair").selectedIndex?" ←":""),left,add,total]
    })
    const ids=a.map((_,i)=>i).filter(i=>i<j && a[j]-a[i]>=d)
    $("paired").innerHTML=`<p>${a.length?"Index "+j+" · Value "+a[j]:"Empty input"} · Eligible earlier indices · ${ids.join(", ")||"none"}</p>`+
      matrix([["Rule","Left","Add","Total"],...rows])
  }
  function reset(){
    slider.max=Math.max(0,gapTests[$("gapCase").selectedIndex][0].length-1)
    slider.disabled=slider.max==="0"
    slider.value=0
    draw()
  }
  slider.oninput=draw
  $("gapCase").onchange=reset
  reset()
  return draw
}

decisions.push([
  ["Sorted values, one cap, count pairs in linear time and constant space","Opposite ends","The corner is a maximum in its row and a minimum in its column. Settle one group per comparison."],
  ["For one given row in sorted random-access data, count affordable later partners in logarithmic time","Binary search","Search for the first partner strictly above the remaining budget. A full scan could cost linear time."],
  ["Unsorted live feed, update the exact-sum pair count after each item in expected constant time","Hash frequencies","Each arrival needs one complement count from earlier entries. A later sort would delay the reports."],
  ["Longest contiguous stretch of nonnegative costs within budget","Contiguous window sum","A window includes interior costs. On [2, 9, 2] at budget 4, the endpoints fit together but the whole run costs 13. Once a run costs too much, future nonnegative costs cannot rescue its start."],
  ["Sorted readings, count pairs at least d apart in linear time by increasing end index","Count eligible earlier endpoints","Only the two readings matter. The eligible prefix grows as the end value increases. Advance until the first failure. A window sum would include unrelated interior readings."]
])

extensions.push({
  ask:"Can a sorted-product search use the same moves as exact sums? On [−4, −2, 1] try to find a product of 8. Which inequality reverses? Suggest a repair for arbitrary signed integers.",
  answer:"The first product is −4. Dropping the left value as too small loses −4 × −2 = 8. Multiplication by a negative reverses the partner order. For each nonzero x dividing target exactly, look up target // x among earlier values. If x is zero, any earlier value works precisely when the target is zero. Insert after querying. For bounded integers a set gives expected linear time and linear space.",
  code:`def has_product(a, target):
    seen = set()
    for x in a:
        if x == 0:
            if target == 0 and seen:
                return True
        elif target % x == 0 and target // x in seen:
            return True
        seen.add(x)
    return False

assert has_product([-4, -2, 1], 8)
assert not has_product([0], 0)
assert has_product([0, 2], 0) and has_product([2, 0], 0)`
})
