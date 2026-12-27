function windowSteps(input){
  const steps=[], seen=new Set()
  let left=0, right=-1, best=0
  function save(title,msg,line,conflict=false){
    steps.push({left,right,best,title,msg,line,conflict,values:[...seen]})
  }
  save("Start with an empty window","Both boundaries start at the beginning. The set has no characters yet.",3)
  for(const ch of input){
    right++
    if(seen.has(ch)){
      save("Duplicate found", "The incoming “"+ch+"” is already in the window. Move the left edge until the old copy is gone.",5,true)
      while(seen.has(ch)){
        const old=input[left++]
        seen.delete(old)
        save("Shrink from the left","Remove “"+old+"”. "+(seen.has(ch)?"The old “"+ch+"” is still inside. Shrink once more.":"Now the new “"+ch+"” can enter the set."),7,true)
      }
    }
    seen.add(ch)
    const size=right-left+1, improved=size>best
    best=Math.max(size,best)
    save("Expand the window","Add “"+ch+"” at index "+right+". All "+size+" characters in the window are unique. "+(improved?"Update the best length to "+best+".":"The best length stays at "+best+"."),improved?9:8)
  }
  save("Scan complete","Every character has been processed. The longest valid substring has length "+best+".",10)
  return steps
}
function gridSteps(board){
  const d=board.map(row=>Array(row.length).fill(-1)), steps=[]
  let q=[],depth=0,visited=0
  board.forEach((row,r)=>[...row].forEach((cell,c)=>{
    if(cell==="S"){q.push([r,c]);d[r][c]=0}
  }))
  function save(title,msg,line){
    steps.push({d:d.map(r=>r.slice()),depth,visited,q:q.slice(),title,msg,line})
  }
  visited=q.length
  save("Seed the queue","Start all "+q.length+" sources at distance 0. They share one queue.",11)
  while(q.length){
    const layer=q
    q=[]
    for(const [r,c] of layer){
      for(const [a,b] of [[r+1,c],[r-1,c],[r,c+1],[r,c-1]]){
        if(d[a]?.[b]===-1&&board[a][b]!=="#"){
          d[a][b]=depth+1
          q.push([a,b])
        }
      }
    }
    if(q.length){
      depth++
      visited+=q.length
      save("Explore layer "+depth,"Process "+layer.length+" cells from the previous layer. Mark "+q.length+" new cells at distance "+depth+" before adding them to the queue.",19)
    }
  }
  const missing=d.flat().filter(v=>v<0).length-board.join("").split("#").length+1
  save("Queue empty",missing?missing+" open cells cannot be reached. They keep distance −1.":"Every open cell now has its shortest distance to a source.",21)
  return steps
}
function dpSteps(input){
  const values=input.split(",").map(Number)
  const a=[true,...Array(6).fill(false)],b=a.slice(),steps=[]
  let prev=a.slice()
  function save(i,t,u,title,msg,line,update=null){
    steps.push({a:a.slice(),b:b.slice(),i,t,u,x:values[i],title,msg,line,prev:prev.slice(),update})
  }
  save(0,null,null,"The empty selection","Only 0 can be paid without using any vouchers.",2)
  values.forEach((x,i)=>{
    prev=a.slice()
    const start=b.slice()
    for(let t=6;t>=x;t--){
      const u=6-t+x, from=u-x
      // Both rows model Python |=, which reads its right operand even on a hit.
      const destination=b[u], source=b[from]
      a[t]=a[t]||a[t-x]
      b[u]=destination||source
      const valid=prev[u]||prev[from]
      const kind=destination?"carry":!source?"miss":prev[from]?"take":start[from]?"propagated":"reuse"
      const desc=prev[t]?" keeps a previous yes":a[t]?" becomes reachable from "+(t-x):" stays unreachable"
      const asc={
        carry:" was already yes before this item. No new write was needed.",
        miss:" stays no because "+from+" is unreachable.",
        take:" becomes yes from "+from+", available before this item.",
        propagated:" becomes yes from "+from+", already a false positive before this pass.",
        reuse:" becomes yes from "+from+", made reachable earlier in this pass. That spends this item again."
      }
      save(i,t,u,["reuse","propagated"].includes(kind)?"Trace the false positive":destination?"An existing total":"Check total "+t,
        "Descending "+t+desc+". Ascending "+u+asc[kind]+(destination&&!valid?" It is still a false positive.":destination&&!prev[u]?" This item now provides a valid witness via "+from+".":""),5,
        {kind,destination,source,valid,start:start.slice()})
    }
  })
  save(values.length-1,null,null,"Compare the answers","Single-use result: "+(a[6]?"yes":"no")+". "+(a[6]===b[6]?"Both results agree here. Test one voucher worth 3 to expose reuse.":"Ascending allows reuse and gives a false positive."),6)
  return steps
}
function budgetTrace(values,budget,once) {
  let left=0,total=0,best=0,count=0
  return values.map((x,right)=>{
    total+=x
    const removed=[]
    while(total>budget){
      removed.push(values[left])
      total-=values[left++]
      if(once)break
    }
    const width=right-left+1
    count+=width
    best=Math.max(best,width)
    return {removed,left,right,total,width,best,count,valid:total<=budget}
  })
}

function budgetAudit(once) {
  let cases=0,invalid=0,wrongMax=0,wrongCount=0,first
  function visit(values){
    for(let k=0;k<=4;k++){
      const trace=budgetTrace(values,k,once)
      let count=0,best=0
      for(let i=0;i<values.length;i++){
        let sum=0
        for(let j=i;j<values.length;j++){
          sum+=values[j]
          if(sum<=k){count++;best=Math.max(best,j-i+1)}
        }
      }
      cases++
      const end=trace.at(-1)
      if(trace.some(s=>!s.valid)){
        invalid++
        first??=`[${values}] with budget ${k}`
      }
      if((end?.best||0)!==best)wrongMax++
      if((end?.count||0)!==count)wrongCount++
    }
    if(values.length<5)for(let x=0;x<=3;x++)visit([...values,x])
  }
  visit([])
  return {cases,invalid,wrongMax,wrongCount,first}
}

// A direction-independent check for the shortest legal route on this tiny map.
const corridor={S:["J"],J:["S","D","K"],D:["J","G"],K:["J"],G:["D"]}
function keyRoute(full){
  const q=["S0"], parent={S0:null}, steps=[]
  let path=[]
  function frame(event){
    steps.push({event,q:q.slice(),parent:{...parent},path:path.slice()})
  }
  frame("Start at S.")
  while(q.length){
    const cur=q.shift()
    if(cur[0]==="G"){
      for(let p=cur;p;p=parent[p])path.unshift(p)
      frame("Follow parents back, then reverse.")
      break
    }
    const events=[]
    for(const next of corridor[cur[0]]){
      if(next==="D"&&cur[1]==="0"){events.push("D is locked");continue}
      const child=next+(next==="K"?"1":cur[1])
      const old=Object.keys(parent).find(s=>full?s===child:s[0]===next)
      if(old)events.push("reject "+child+" (seen "+old+")")
      else {parent[child]=cur;q.push(child);events.push("add "+child)}
    }
    frame("Pop "+cur+" · "+events.join(" · "))
  }
  return steps
}

function packCalls(capacity){
  const items=[[2,4],[3,5],[3,5]], nodes=[], byKey=new Map()
  function visit(i,c){
    const node={key:i+","+c,i,c,edges:[],value:0}
    nodes.push(node)
    const group=byKey.get(node.key)||[]
    group.push(node)
    byKey.set(node.key,group)
    if(i){
      const [w,v]=items[i-1], skip=visit(i-1,c)
      node.value=skip.value
      node.edges.push(["skip",skip])
      if(w<=c){
        const take=visit(i-1,c-w)
        node.edges.push(["take",take])
        node.value=Math.max(node.value,v+take.value)
      }
    }
    return node
  }
  const root=visit(3,capacity)
  const unique=Array.from(byKey.values(),group=>group[0])
  const hits=1+unique.reduce((n,node)=>n+node.edges.length,0)-unique.length
  return {root,nodes,unique,byKey,hits}
}

// Keep the two runs aligned by operation number, even when their tables differ.
function pairSteps(labels) {
  const steps=[], counts={}, early={}
  let total=0, wrong=0
  function save(line,title,msg,j=null,old=null,add=null,extra=null) {
    steps.push({line,title,msg,j,old,add,extra,total,wrong,counts:{...counts},early:{...early}})
  }
  save(4,"Start with no history","Both tables are empty. A missing key reads as zero. Predict what a write before the first lookup would do.")
  for (const [j,x] of [...labels].entries()) {
    const old=counts[x]??0
    save(5,`Read ${x} at index ${j}`,`Only positions before ${j} may match. Predict both contributions before stepping.`,j,old)
    total+=old
    early[x]=old+1
    save(6,`Add ${old} to the total`,
      `The Python reads ${old} earlier copies of ${x}. The reversed loop writes ${old+1} first. Its total has not changed yet.`,j,old,old)
    counts[x]=old+1
    wrong+=early[x]
    save(7,`Publish ${x} for future matches`,
      `The tables agree again. The reversed loop just added ${old+1}, including (${j}, ${j}). It now has ${wrong-total} extra ${wrong-total===1?"pair":"pairs"}.`,j,old,old,early[x])
  }
  save(8,`Return ${total}`,labels.length?`Each pair belongs to one later index. Reversing the lines adds one self-pair per label, giving ${wrong}.`:"No arrivals, no pairs. This boundary alone cannot distinguish the loops.")
  return steps
}

function readCapInput(input) {
  const parts=input.split("|").map(s=>s.trim())
  if(parts.length!==2 || !/^-?\d{1,2}$/.test(parts[1]) || Math.abs(+parts[1])>18)return null
  if(parts[0] && !/^-?\d(?:\s*,\s*-?\d){0,6}$/.test(parts[0]))return null
  const a=parts[0]?parts[0].split(",").map(Number):[]
  return a.some((x,i)=>i && x<a[i-1])?null:{a,cap:+parts[1]}
}

function capSteps(input) {
  const {a,cap}=readCapInput(input)
  let left=0,right=a.length-1,total=0
  const trace=[]
  function save(line,title,msg) {
    trace.push({a,cap,left,right,total,line,title,msg})
  }
  save(2,"Start with every distinct pair","Only positions i &lt; j qualify as candidates. How many of these cells can you decide at once?")
  while(left<right){
    const sum=a[left]+a[right], add=right-left
    save(3,"Choose the corner",`Try (${left}, ${right}). Predict whether you can settle its row or its column.`)
    const reason=`${a[left]} + ${a[right]} = ${sum}`
    if(sum<=cap){
      save(4,"The row fits",reason+` ≤ ${cap}. Every live entry to its left in row ${left} fits too. How many pairs will you add?`)
      total+=add
      save(5,`Count row ${left}`,`Columns ${left+1} through ${right} add ${right} − ${left} = ${add}. The left index still points to the row just counted.`)
      left++
      save(6,"Advance left",`Row ${left-1} is settled. Keep column ${right} available for any remaining rows.`)
    } else {
      save(4,"The column fails",reason+` &gt; ${cap}. Even the smallest live partner is too large. Which index can move?`)
      right--
      save(8,`Reject column ${right+1}`,`Cross out its remaining cells in rows ${left} through ${right}. Add nothing. Keep any earlier counts in this column.`)
    }
  }
  save(9,"No pair remains",`The guard fails. Every pair of distinct positions has been classified. Return ${total}.`)
  return trace
}
