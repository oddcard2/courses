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
