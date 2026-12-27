"""Run with python3 test_course.py from this directory. Requires Node."""
from itertools import product, combinations, combinations_with_replacement
from functools import reduce
from operator import xor
from collections import Counter
from copy import deepcopy
import subprocess, json, random

js = """
const fs=require('fs')
const source = ['assets/problems','lessons/lessons','assets/traces','assets/discovery','assets/exits','assets/interviews','assets/attempts',
                'lessons/m01-l01','lessons/m01-l02','lessons/m01-l05','lessons/m04-l03','lessons/m06-l04']
eval(source.map(n=>fs.readFileSync(n+'.js','utf8')).join('\\n')+String.raw`
const assert=require('assert/strict')
for (const [i,l] of lessons.entries()) {
  assert.equal(l.ids.length,6)
  assert.equal(l.guide.checks.length,3)
  assert.equal(l.guide.sections.filter(s=>s.widget).length,1)
  assert(l.guide.sections.every(s=>s.ask && s.answer))
  for(const [prompt,options,choice,why] of [l.quiz,...l.guide.checks]){
    assert(prompt && options[choice] && why)
  }
  for(const n of [...l.ids,...(l.swap||[])]){
    const p=problems[n]
    assert.equal(p.hints.length,3)
    assert(interviews[n].length===2 && interviews[n].every(Boolean))
    assert(p.code && p.reasoning && p.test && p.cost && p.follow)
  }
  for(const step of [windowSteps,gridSteps,dpSteps,pairSteps,capSteps][i](l.input))assert(step.line<=l.code.split("\\n").length)
}
const catalog=JSON.parse(fs.readFileSync("assets/catalog.js","utf8").split("=")[1].split(";")[0])
assert.equal(catalog.storeKey,"patternlab.course.v1")
for(const [i,id] of ["m01-l05","m04-l03","m06-l04","m01-l01","m01-l02"].entries()){
  assert.deepEqual(catalog.ready[id],{pilot:i+1,q:4})
}
assert.deepEqual(lessons[3].ids,[217,1,49,36,128,454])
assert.deepEqual(pairSteps("ABAA").filter(s=>s.line===6).map(s=>s.add),[0,0,1,2])
const first=pairSteps("A")
assert.equal(first[2].counts.A,undefined)
assert.equal(first[2].early.A,1)
assert.equal(first[2].wrong,0)
assert.equal(first[3].wrong,1)
assert.equal(first[3].total,0)
for(let n=0;n<=6;n++)for(let k=0;k<3**n;k++){
  const labels=n?k.toString(3).padStart(n,"0"):""
  const trace=pairSteps(labels)
  assert.equal(trace.length,3*n+2)
  assert.equal(trace[0].line,4)
  assert.equal(trace.at(-1).line,8)
  for(const [t,s] of trace.entries()){
    const before=s.j??(t?n:0)
    const length=before+Number(s.line===7)
    const other=before+Number(s.line===6||s.line===7)
    const histogram=end=>Object.fromEntries([...new Set(labels.slice(0,end))].map(x=>[x,[...labels.slice(0,end)].filter(y=>x===y).length]))
    assert.deepEqual(s.counts,histogram(length))
    assert.deepEqual(s.early,histogram(other))
    const total=end=>Object.values(histogram(end)).reduce((a,v)=>a+v*(v-1)/2,0)
    assert.equal(s.total,total(other))
    assert.equal(s.wrong,total(length)+length)
    if(s.j!==null){
      assert.equal(s.line,5+(t-1)%3)
      const old=histogram(before)[labels[before]]??0
      assert.equal(s.old,old)
      assert.equal(s.add,s.line===5?null:old)
      assert.equal(s.extra,s.line===7?old+1:null)
      if(s.line===7)assert(s.msg.includes("("+before+", "+before+")"))
    }
  }
}
assert.deepEqual(lessons[4].ids,[125,167,11,15,16,18])
for(const input of lessons[4].presets)assert(readCapInput(input))
for(const bad of ["1,0|0","4,2,3","10|0","|19","0|",",|0","|0|0","1,".repeat(7)+"1|0"])assert.equal(readCapInput(bad),null)
const probes=suffixTrace([1,1,2,2,3,3],1,5)
assert.deepEqual(probes[1].moves,[[3,5,"Skip left 2"],[4,5,"Skip left 2"],[4,5,"Left stops · 3 ≠ 2"],[4,4,"Skip right 3"],[4,4,"Right stops · L = R"]])
assert.deepEqual(probes.map(r=>[r.from,r.hit,r.to]),[[[1,5],false,[2,5]],[[2,5],true,[4,4]]])
assert.deepEqual(suffixTrace([1,1,2,2,3,3],1,3).map(r=>r.to),[[1,4],[1,3],[2,2]])
const gapRuns=exits[4].options.map((_,i)=>gapTests.map(([a,d])=>gapSteps(a,d,i)))
assert.deepEqual(gapRuns.map(run=>run[0][3].total),[1,2,3])
assert.deepEqual(gapRuns[2].map(r=>r.at(-1).total),[6,1,3,2,0,0,0])
assert.equal(capSteps("1,2,3 | 5").at(-1).total,3)
assert.deepEqual(capSteps(lessons[4].input).slice(1,8).map(s=>s.line),[3,4,5,6,3,4,8])
for(let n=0;n<=7;n++)for(let k=0;k<3**n;k++){
  const a=n?[...k.toString(3).padStart(n,"0")].map(x=>Number(x)-1):[]
  if(a.some((x,i)=>i && a[i-1]>x))continue
  for(let cap=-3;cap<=3;cap++){
    const trace=capSteps(a.join(",")+"|"+cap)
    const triples=[]
    let exact=0
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let h=j+1;h<n;h++){
      if(a[i]+a[j]+a[h]===cap){
        exact++
        triples.push([a[i],a[j],a[h]].join(", "))
      }
    }
    const rows=anchorAudit(a,cap)
    assert.deepEqual(rows.flatMap(r=>r.keep),[...new Set(triples)])
    assert.equal(rows.flatMap(r=>r.hits).length,exact)
    for(const row of rows.filter(r=>!r.repeated)){
      const probes=suffixTrace(a,row.i+1,row.need)
      assert.deepEqual(probes.filter(s=>s.hit).map(s=>[a[row.i],s.x,s.y].join(", ")),row.keep)
      assert(probes.every(s=>s.from[1]-s.from[0]>s.to[1]-s.to[0]))
      assert.equal(probes.at(-1).to[0],probes.at(-1).to[1])
      for(const probe of probes.filter(p=>p.hit)){
        const [l,r]=probe.to
        assert.deepEqual(probe.moves.at(-1).slice(0,2),[l,r])
        assert(l===r || (a[l]!==probe.x && a[r]!==probe.y))
        assert.equal(probe.moves.length,2+(l-probe.from[0])+(probe.from[1]-r))
      }
    }
    assert.equal(trace[0].line,2)
    assert.equal(trace.at(-1).line,9)
    for(const [t,s] of trace.entries()){
      const {left,right,line,total}=s
      const prior=trace[t-1]
      let subtotal=0
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
        if(a[i]+a[j]<=cap && (i<left || j>right || (line===5 && i===left)))subtotal++
      }
      assert.equal(total,subtotal)
      if(line===3 || line===4){
        assert(left<right)
        assert.equal(left,prior.left)
        assert.equal(right,prior.right)
        if(line===4){
          const fits=a[left]+a[right]<=cap
          assert.equal(trace[t+1].line,fits?5:8)
          assert(s.title.includes(fits?"row fits":"column fails"))
        }
      }
      if(line===5){
        assert.equal(total-prior.total,right-left)
        assert.equal(trace[t+1].line,6)
      }
      if(line===6)assert.equal(left,prior.left+1)
      if(line===8)assert.equal(right,prior.right-1)
      if(line===9)assert(left>=right)
    }
  }
}
const patchResults=exits[3].options.map((_,i)=>parcelTests.map(xs=>parcelSteps(xs,i).at(-1).total))
assert.deepEqual(patchResults[2],[3,1,0,0,0,3,3])
assert.deepEqual(parcelSteps(parcelTests[0],1).slice(1).map(s=>s.add),[0,0,1,0,1])
assert.deepEqual(parcelSteps(parcelTests[0],2).slice(1).map(s=>s.add),[0,0,2,0,1])
const hiddenError=parcelTests.at(-1)
assert.deepEqual(hiddenError,[1,6,4,1])
for(const [i,expected] of [[0,[0,1,0,2]],[1,[0,0,1,1]],[2,[0,0,2,1]]]){
  const run=parcelSteps(hiddenError,i)
  assert.deepEqual(run.slice(1).map(s=>s.add),expected)
  assert.equal(run.at(-1).total,i===1?2:3)
}
for(const xs of parcelTests){
  const steps=parcelSteps(xs,2)
  for(const [j,x] of xs.entries()){
    const prior=xs.slice(0,j)
    assert.equal(steps[j+1].add,prior.filter(y=>(x+y)%5===0).length)
    assert.equal(steps[j+1].counts.reduce((a,[,v])=>a+v,0),j+1)
  }
}
for(let x=1;x<=6;x++)for(let y=1;y<=6;y++){
 const steps=dpSteps(x+","+y)
 for(const [i,s] of steps.entries()){
  if(!s.update)continue
  const old=steps[i-1].b, r=s.u-s.x, m=s.update
  assert.equal(m.destination,old[s.u])
  assert.equal(m.source,old[r])
  assert.equal(m.valid,s.prev[s.u]||s.prev[r])
  assert.equal(m.kind==="carry",old[s.u])
  assert.equal(["reuse","propagated","take"].includes(m.kind),!old[s.u]&&old[r])
  if(m.kind==="reuse")assert(!m.start[r]&&!s.prev[r])
  if(m.kind==="propagated")assert(m.start[r]&&!s.prev[r])
 }
}
assert.equal(dpSteps("2,3")[7].update.kind,"carry")
assert.equal(dpSteps("3").at(-1).a[6],false)
assert.equal(dpSteps("3").at(-2).update.kind,"reuse")
assert.equal(dpSteps("3,3").at(-1).a[6],true)
const strings=Array.from({length:729},(_,i)=>i.toString(3).padStart(6,"0"))
const windows=strings.map(s=>[s,windowSteps(s).at(-1).best])
const bags=strings.map(s=>{
 const v=[...s].map(x=>Number(x)+1)
 const {a,b}=dpSteps(v.join(",")).at(-1)
 return [v,a,b]
})
const grids=[lessons[1].input,["S#.","..#"],["S.S","..."],["S#S","###"]].map(g=>[g,gridSteps(g).at(-1).d])
assert.deepEqual(robotSearch(true).at(-1),[0,4,8,9,10,11,7,3])
assert.deepEqual(robotSearch(false).at(-1),[0,1,2,3])
assert.deepEqual([true,false].map(x=>{
 const {cases,invalid,wrongMax,wrongCount}=budgetAudit(x)
 return [cases,invalid,wrongMax,wrongCount]
}),[[6825,4226,0,4226],[6825,0,0,0]])
assert.equal(keyRoute(false)[3].q.length,0)
assert.deepEqual(keyRoute(true).at(-1).path,["S0","J0","K1","J1","D1","G1"])
assert.equal(pathOracle(corridor),5)
for(let c=0;c<=6;c++){
 const tree=packCalls(c)
 assert.equal(tree.root.value,equipment(false)[3][c])
 if(c===6)assert.equal(tree.byKey.get("1,3").length,2)
}
for(const x of exits)x.options.forEach((_,i)=>assert(x.test(i)))
const hintsOnly={help:[false,false,true],cues:3}
assert(prompted(hintsOnly,cases[11],2))
assert(prompted(hintsOnly,cases[11],3))
assert(!prompted(hintsOnly,cases[11],4))
assert(!prompted({...hintsOnly,cues:2},cases[11],3))
function snippet(src){return src}
const ratingsFor=m=>comparison({...m,answers:Array(5).fill("yes")},cases[11])
   .split('data-rating="3">')[1].split("</select>")[0]
assert(!ratingsFor(hintsOnly).includes("Independent"))
const db={}
const $=()=>({open:false})
const hints=id=>db["hint"+id]||0, solved=id=>!!db["solved"+id]
function detail(){}
function notice(){}
const window={scrollTo(){}}
for(const id of [15,18]){
  assert(problems[id].variant.plan)
}
let pid=15
db.plan15="preserve every index"
db.comparison15=true
savePractice(true)
const assisted=records(15)[0]
assert(!assisted.independent && assisted.comparison && !assisted.solution && !assisted.hints)
assert.equal(assisted.due-assisted.time,day)
assert.equal(practiceLabel(assisted),"Comparison opened")
freshPractice()
assert(solved(pid) && !db.comparison15 && !db.plan15)
assert.equal(assisted.plan,"preserve every index")
savePractice(true)
assert.equal(records(15).length,2)
assert.equal(records(15)[1].due-records(15)[1].time,3*day)
assert(records(15)[1].independent && !records(15)[0].independent)
pid=18
db.plan18="earlier pairs"
savePractice(true)
assert(records(18)[0].independent)
freshPractice()
db.comparison18=true
freshPractice()
assert(!records(18)[1].completed && records(18)[1].comparison)
assert.equal(records(18)[1].due-records(18)[1].time,day)
assert(!db.comparison18 && solved(pid))
record("m11",{independent:false})
startMock(11,false)
assert(!prompted(db.mock,cases[11],3))
assert(ratingsFor(db.mock).includes("Independent"))
assert.equal(records("m11").length,1)
delete db.attempts.m11
function persist(){}
for(const [independent,days] of [[false,1],[true,3],[true,7],[true,14],[true,14],[false,1]]){
 record(3,{independent})
 const a=records(3).at(-1)
 assert.equal(a.due-a.time,days*day)
}
assert.equal(records(3).length,6)
assert(!records(3)[0].independent && records(3)[1].independent)
for(let i=0;i<cases.length-1;i++)record("m"+i,{independent:true})
assert.equal(pickCase(),cases.length-1)
const tables=[equipment(false),equipment(true)]
console.log(JSON.stringify({gapRuns,gapTests,parcelTests,patchResults,extensions,cases,exits,corridor,problems,lessons,windows,bags,grids,tables}))
`)
"""
data=json.loads(subprocess.check_output(['node','-e',js]))
assert len(data["cases"])==13
for ext in data["extensions"]:
    exec(ext.get("code",""),{})
mixed=[]
for case in data["cases"]:
    assert len(case["cues"])==3 and case["change"] and case["adapt"]
    namespace={}
    exec(case["code"]+"\n"+case["tests"],namespace)
    mixed.append(namespace["solve"])
for i,x in enumerate(data["exits"]):
    for j,option in enumerate(x["options"]):
        exec(x["code"].replace("@",option))
        if i==0:
            try:
                result=count_runs([1,1,4],3)
            except AssertionError:
                assert j==0
            else:
                assert j==1 and result==3
        elif i==1:
            assert moves(data["corridor"])==[-1,5][j]
        elif i==2:
            assert possible([3],6)==(j==0)
            assert possible([2],2)==(j!=1)
        elif i==3:
            actual=[parcels(xs) for xs in data["parcelTests"]]
            assert actual==data["patchResults"][j]
            assert (actual==[3,1,0,0,0,3,3])==(j==2)
        else:
            for (a,d),trace in zip(data["gapTests"],data["gapRuns"][j]):
                assert far_apart(a,d)==trace[-1]["total"]
                for t,step in enumerate(trace):
                    prefix=a[:t+1]
                    assert far_apart(prefix,d)==step["total"]
                    if j==2:
                        assert step["total"]==sum(y-x>=d for x,y in combinations(prefix,2))
                        assert step["left"]==sum(prefix[-1]-v>=d for v in prefix[:-1])
            assert far_apart([1,1,2,5,5],3)==[3,4,6][j]
methods={}
for pid, p in data['problems'].items():
    ns={}
    exec(p['code'], ns)
    instance=ns['Solution']()
    methods[int(pid)]=getattr(instance,next(k for k in vars(type(instance)) if not k.startswith('_')))
for lesson in data['lessons']:
    exec(lesson['code'])
    for section in lesson['guide']['sections']:
        for part in ('code','extra'):
            if part in section:
                exec(section[part])
    exec(lesson['guide']['debug'][2])
for _,_,code in data["lessons"][3]["tricks"]:
    exec(code)
# Change the exact statements the learner edits, in the displayed implementation.
debug_code=data["lessons"][3]["guide"]["debug"][2]
updates="        total += counts[x]\n        counts[x] += 1"
assert debug_code.count(updates)==1
broken=debug_code.replace(updates,"\n".join(updates.splitlines()[::-1]))
try:
    exec(broken,{"reference":reference})
except AssertionError as err:
    assert str(err)=="j=0 old=0 added=1 total=1 expected=0"
else:
    raise AssertionError("Debug snippet missed the first bad prefix")
exec(data["exits"][3]["rewrite"]["code"])
assert [direct_parcels(xs) for xs in data["parcelTests"]]==data["patchResults"][2]
assert len(methods)==32
checks=Counter()
def check(n, expected, *args):
    args=deepcopy(args)
    result=methods[n](*args)
    if n==286:
        result=args[0]
    assert result==expected,(n,args,result,expected)
    checks[n]+=1

def blocks(a):
    return [a[i:j] for i in range(len(a)) for j in range(i+1,len(a)+1)]
def subsets(a):
    return [[v for i,v in enumerate(a) if mask>>i&1] for mask in range(1<<len(a))]
# Compare interview models against exhaustive enumeration and repeated relaxation.
rng=random.Random(151)
for _ in range(100):
    xs=[rng.randrange(1,5) for _ in range(rng.randrange(8))]
    t=rng.randrange(9)
    signed=[x-2 for x in xs]
    assert mixed[0](xs,t)==sum(sum(a)<=t for a in blocks(xs))
    assert mixed[1](xs)==max([len(a) for a in blocks(xs) if max(Counter(a).values())<=2]+[0])
    assert mixed[2](signed,t)==sum(sum(a)==t for a in blocks(signed))
    groups=[len(g) for g in subsets(xs) if sum(g)==t]
    assert mixed[6](xs,t)==min(groups,default=-1)
    assert mixed[7](xs,t)==len(groups)
    totals={0}
    for n in range(t+1):
        if t in totals:
            break
        totals={v+x for v in totals for x in xs}
    assert mixed[8](xs,t)==(n if t in totals else -1)
    size=rng.randrange(1,7)
    bans={x for x in range(size) if rng.random()<0.2}
    costs={} if 0 in bans else {0:0}
    for _step in range(size):
        for a,d in list(costs.items()):
            for b in [(a+1)%size,2*a%size]:
                if b not in bans:
                    costs[b]=min(costs.get(b,999),d+1)
    assert mixed[3](size,size-1,bans)==costs.get(size-1,-1)
    roads=[(a,b,rng.randrange(2)) for a in range(size) for b in range(a) if rng.random()<0.5]
    links=[(a,b,rng.randrange(1,10)) for a in range(size) for b in range(size) if rng.random()<0.3]
    permits={(0,1):0}
    dist={0:0}
    for _step in range(size):
        for a,b,r in roads:
            for u,v in ((a,b),(b,a)):
                for left in range(r,2):
                    if (u,left) in permits:
                        permits[v,left-r]=min(permits.get((v,left-r),999),permits[u,left]+1)
        for u,v,w in links:
            if u in dist:
                dist[v]=min(dist.get(v,999),dist[u]+w)
    assert mixed[4](size,roads,1)==min((d for (v,k),d in permits.items() if v==size-1),default=-1)
    assert mixed[5](size,links)==dist.get(size-1,-1)
for s, best in data['windows']:
    assert longest_unique(s)==best==max(len(x) for x in blocks(s) if len(set(x))==len(x))
for v, a, b in data['bags']:
    possible=set(map(sum,subsets(v)))
    assert can_pay(v)==a[6]
    for t in range(7):
        assert a[t]==(t in possible)
        assert b[t]==any(sum(x)==t for k in range(t+1) for x in product(set(v), repeat=k))
for g, d in data['grids']:
    assert distances(g)==d

assert longest_run([2, 1, 3, 2, 1], 5) == 2
assert at_most("AAB",1)-at_most("AAB",0)==4
assert at_most("AAB",0)-at_most("AAB",-1)==0
assert at_most('ABAC', 2) - at_most('ABAC', 1) == 4
for labels, _ in data['windows']:
    for k in range(4):
        assert at_most(labels,k) == sum(len(set(part)) <= k for part in blocks(labels))
warehouse = ["S..G",".##.","...."]
assert route(warehouse,(0,0),(0,3)) == [(0,i) for i in range(4)]
assert route(["S#G"],(0,0),(0,2)) == []
equipment = [(2,4),(3,5),(3,5)]
for exact in [False, True]:
    assert pack_table(equipment,6,exact) == data['tables'][int(exact)]
jobs = [(3,5),(4,6),(6,20)]
assert chosen_indices(jobs,pack_table(jobs,7,True),7) == [0,1]
assert chosen_indices(jobs,pack_table(jobs,7),7) == [2]
random.seed(17)
for _ in range(100):
    items = [(random.randint(1,5), random.randint(1,8)) for _ in range(5)]
    for exact in [False,True]:
        rows = pack_table(items,10,exact)
        for cap in range(11):
            expected = max((sum(v for w,v in group) for group in subsets(items)
                            if (sum(w for w,v in group)==cap if exact else
                                sum(w for w,v in group)<=cap)),default=None)
            assert rows[-1][cap] == expected
            chosen = chosen_indices(items,rows,cap)
            if expected is None:
                assert chosen is None
                continue
            assert chosen == sorted(set(chosen))
            assert sum(items[i][1] for i in chosen) == expected
            weight = sum(items[i][0] for i in chosen)
            assert weight == cap if exact else weight <= cap
            if not exact:
                assert pack(items,cap) == pack_value(items,cap) == expected
random.seed(17)
for _ in range(100):
    a=[random.randrange(4) for _ in range(random.randint(1,8))]
    s=''.join('ABCD'[i] for i in a)
    k=random.randint(0,4)
    target=random.randint(1,10)
    positive=[x+1 for x in a]
    binary=[x%2 for x in a]
    check(219,any(a[i]==a[j] and j-i<=k for i in range(len(a)) for j in range(i+1,len(a))),a,k)
    check(3,max(len(x) for x in blocks(s) if len(x)==len(set(x))),s)
    check(209,min((len(x) for x in blocks(positive) if sum(x)>=target),default=0),target,positive)
    check(1004,max((len(x) for x in blocks(binary) if x.count(0)<=k),default=0),binary,k)
    best=max(len(x) for x in blocks(a) if len(set(x))<=2)
    check(904,best,a)
    check(159,best,s)
    check(424,max(len(x) for x in blocks(s) if len(x)-max(Counter(x).values())<=k),s,k)
    check(1863,sum(reduce(xor,x,0) for x in subsets(positive)),positive)
    sums=[sum(x) for x in subsets(positive)]
    check(416,any(2*x==sum(positive) for x in sums),positive)
    goal=target-5
    check(494,sum(2*sum(x)-sum(a)==goal for x in subsets(a)),a,goal)
    check(1049,min(abs(2*x-sum(positive)) for x in sums),positive)
    check(2915,max((len(x) for x in subsets(positive) if sum(x)==target),default=-1),positive,target)
    words=[bin(x)[2:] for x in a]
    check(474,max(len(x) for x in subsets(words) if ''.join(x).count('0')<=2 and ''.join(x).count('1')<=3),words,2,3)

inf=2**31-1
check(733,[[7,7],[7,0]],[[1,1],[1,0]],0,0,7)
check(733,[[1]],[[1]],0,0,1)
check(200,2,[list("110"),list("001")])
check(695,2,[[1,1,0],[0,0,1]])
check(994,-1,[[2,0,1]])
check(994,1,[[2,1,1,2]])
check(994,0,[[0]])
check(542,[[0,1,2,1,0]],[[0,1,1,1,0]])
check(286,[[0,1,-1,inf]],[[0,inf,-1,inf]])
check(1091,1,[[0]])
check(1091,2,[[0,1],[1,0]])
check(1091,-1,[[1]])
for mask in range(512):
    board=[[(mask>>(3*r+c))&1 for c in range(3)] for r in range(3)]
    cells={(i,j) for i in range(3) for j in range(3)}
    land={(i,j) for i,j in cells if board[i][j]}
    def dist(a,b):
        return sum(abs(x-y) for x,y in zip(a,b))
    components=[]
    pending=land.copy()
    while pending:
        group={pending.pop()}
        while new:={p for p in pending if any(dist(p,v)==1 for v in group)}:
            group|=new
            pending-=new
        components.append(group)
    check(200,len(components),[list(map(str,r)) for r in board])
    check(695,max(map(len,components),default=0),board)
    if cells-land:
        check(542,[[min(dist((i,j),p) for p in cells-land) for j in range(3)] for i in range(3)],board)
# Hash tables. Enumerate by position, so equal values remain distinct choices.
assert 100_000*99_999//2 == 4_999_950_000
assert 200**4 == 1_600_000_000
for n in range(7):
    for xs in product(range(-1,2),repeat=n):
        ij=[(i,j) for j in range(n) for i in range(j)]
        matches=[(i,j) for i,j in ij if xs[i]==xs[j]]
        assert pairs(xs)==reference(xs)==len(matches)
        assert list(matching_positions(xs))==matches
        assert closest_repeat(xs)==min((j-i for i,j in matches),default=None)
        assert direct_parcels(xs)==parcels(xs)==sum((xs[i]+xs[j])%5==0 for i,j in ij)
        assert mixed[9](xs)==sum(xs[j]-xs[i]==j-i for i,j in ij)
        if n:
            check(217,bool(matches),xs)
        if n>=2:
            assert mixed[10](xs)==min(abs(xs[j]-xs[i]) for i,j in ij)
        for target in range(-2,3):
            witnesses=[(i,j) for i,j in ij if xs[i]+xs[j]==target]
            if len(witnesses)==1:
                result=methods[1](xs,target)
                assert tuple(sorted(result))==witnesses[0]
                checks[1]+=1
            elif not witnesses:
                check(1,[],xs,target)
        expected=max((b-a+1 for a,b in product(xs,repeat=2)
                      if a<=b and all(t in xs for t in range(a,b+1))),default=0)
        check(128,expected,xs)
check(128,5,[10**9,-3,-2,-1,0,1]+[-3]*100)
check(1,[1,2],[3,2,4],6)
check(1,[0,1],[3,3],6)
# Validate the optional challenge's full set of ordered endpoints.
challenge=[3,3,3]
witnesses=[(i,j) for i in range(3) for j in range(i+1,3)
           if challenge[i]+challenge[j]==6]
assert all(str(pair) in data['problems']['1']['variant']['check'] for pair in witnesses)
assert len(witnesses)==3
assert pairs("A"*100_000)==4_999_950_000
assert mixed[9]([4,5,1,7])==3
assert mixed[10]([0,10,1])==1

def check_groups(words):
    # Independent sorted spelling oracle. Preserve all occurrences.
    oracle={}
    for word in words:
        oracle.setdefault("".join(sorted(word)),[]).append(word)
    normalize=lambda groups: sorted(sorted(group) for group in groups)
    assert normalize(methods[49](words))==normalize(oracle.values())
    checks[49]+=1

def check_board(board):
    # Evaluate every whole unit independently of the solution's tagged keys.
    units=board+list(zip(*board))
    for r,c in product(range(0,9,3),repeat=2):
        units.append([v for row in board[r:r+3] for v in row[c:c+3]])
    check(36,all(row.count(d)<=1 for row in units for d in "123456789"),board)

# Check worked examples and retained-key budgets independently of the prose.
assert sum(sensor=="red" and x+3==4 for sensor,x in [("red",1),("blue",1)])==1
assert sum(a+b==c for a,b,c in product([1,1],[2,3],[4,4]))==4
assert len({(batch,signature("")) for batch in [7,8]})==2
short=["ab","ba"]*500
long=["a"*a+"b"*b+"c"*(100-a-b) for a in range(20) for b in range(50)]
for words,chars,slots in [(short,2,26),(long,100000,26000)]:
    assert len(words)==1000
    assert sum(map(len,{"".join(sorted(w)) for w in words}))==chars
    assert sum(map(len,{signature(w) for w in words}))==slots
    check_groups(words)
check_groups(["tea","ate","tea","tat"])
check_groups(["","aab","aba","abb","","z"*100])
for i,j in product(range(81),repeat=2):
    if i>j:
        continue
    board=[["."]*9 for _ in range(9)]
    board[i//9][i%9]=board[j//9][j%9]="7"
    check_board(board)
check_board([["."]*9 for _ in range(9)])
check_board([[str(1+(3*r+r//3+c)%9) for c in range(9)] for r in range(9)])
rng=random.Random(1)
for _ in range(200):
    words=["".join(rng.choices("abcz",k=rng.randrange(6))) for _ in range(12)]
    check_groups(words)
    assert all((signature(a)==signature(b))==(Counter(a)==Counter(b))
               for a,b in product(words,repeat=2))
    check_board([rng.choices("123456789"+"."*35,k=9) for _ in range(9)])
    n=rng.randint(1,5)
    arrays=[rng.choices(range(-3,4),k=n) for _ in range(4)]
    check(454,sum(sum(t)==0 for t in product(*arrays)),*arrays)
check(454,200**4,*([[0]*200]*4))
# Two pointers. Use enumeration by position, including equal occurrences.
exec(data["problems"]["15"]["variant"]["code"])
for n,expected_work in [(200,(19503,1293699)),(2000,(1995003,1329336999))]:
    assert (sum(range(n-2)),sum(j*(n-j-2) for j in range(1,n-2)))==expected_work
exec(data["exits"][4]["rewrite"]["code"])
exec(data["extensions"][4]["code"])
for _,_,code in data["lessons"][4]["tricks"]:
    exec(code)
debug=data["lessons"][4]["guide"]["debug"][2]
for wrong in [debug.replace("left += 1","left += 1\n            right -= 1"),
              debug.replace("a[left] + a[right] <= cap", "a[left] + a[right] < cap")]:
    try:
        exec(wrong,{})
    except AssertionError:
        pass
    else:
        raise AssertionError("Lost pair went undetected")

def check_unique_sums(n, a, k, target):
    expected={tuple(sorted(t)) for t in combinations(a,k) if sum(t)==target}
    result=methods[n](a[:],target) if n==18 else methods[n](a[:])
    assert sorted(tuple(sorted(t)) for t in result)==sorted(expected)
    checks[n]+=1

for n in range(8):
    for a in combinations_with_replacement(range(-2,3),n):
        pairs_by_id=list(combinations(range(n),2))
        assert count_triples(a[::-1])==sum(sum(c)==0 for c in combinations(a,3))
        for k in range(2,6):
            for t in (-2,0,2):
                expected=sorted({c for c in combinations(a,k) if sum(c)==t})
                assert list(map(tuple,unique_sums(a,k,t)))==expected
        for t in range(-5,6):
            assert under(a,t)==slow_cap(a,t)
            assert triples_under(a,t)==sum(sum(c)<=t for c in combinations(a,3))
            assert list(value_pairs(a,0,t))==sorted({c for c in combinations(a,2) if sum(c)==t})
            assert sum(partners(a,i,t) for i in range(n))==under(a,t)
            assert has_product(a,t)==any(x*y==t for x,y in combinations(a,2))
            witnesses=[[i+1,j+1] for i,j in pairs_by_id if a[i]+a[j]==t]
            if len(witnesses)==1:
                check(167,witnesses[0],a,t)
            if n>=3:
                sums=set(map(sum,combinations(a,3)))
                error=min(abs(s-t) for s in sums)
                winners=[s for s in sums if abs(s-t)==error]
                if len(winners)==1:
                    check(16,winners[0],list(reversed(a)),t)
            if n:
                check_unique_sums(18,list(reversed(a)),4,t)
            if t>=0:
                assert far_apart(a,t)==sum(y-x>=t for x,y in combinations(a,2))
        if n>=3:
            check_unique_sums(15,list(reversed(a)),3,0)
for n in range(1,6):
    for text in product("aA0. ",repeat=n):
        clean="".join(c.lower() for c in text if c not in ". ")
        check(125,clean==clean[::-1],"".join(text))
for n in range(2,7):
    for h in product(range(4),repeat=n):
        check(11,max((j-i)*min(h[i],h[j]) for i,j in combinations(range(n),2)),h)
check_unique_sums(18,[-10**9,10**9]*3,4,0)
check(16,6,[-4,2,3,8],5)
for n in range(6):
    for xs in combinations_with_replacement([-1,0,0.5,2,3,4],n):
        for hi in range(6):
            for lo in range(hi+1):
                assert gap_range(xs,lo,hi)==sum(lo<=b-a<=hi for a,b in combinations(xs,2))
assert gap_range([Decimal("1.1"),Decimal("4.1")],3,3)==1
assert gap_range([11,41],30,30)==1
assert gap_range([1,4.5],3,3)==0
assert gap_range([1,4],3,3)==1
assert gap_range([1,5],3,3)==0
assert under([-2,1,1,4,7],5)==7
assert [under([1,1,3,3,5,5],t) for t in (5,6)]==[5,10]
assert triples_under([1,2,2,4],7)==3
assert 1000*999//2==499500
for n in range(1,6):
    for h in product(range(3),repeat=n):
        scores=[j*h[j] for j in range(n-1,0,-1)]
        assert len(scores)==n-1
        assert max(scores,default=None)==max(((j-i)*h[j] for i,j in combinations(range(n),2)),default=None)
assert [max((j-i)*h[i] for i,j in combinations(range(3),2))
        for h in ([2,9,1],[9,1,2],[1,2,9])]==[9,18,2]
rng=random.Random(125)
for _ in range(500):
    a,b=[rng.choices(range(-20,21),k=rng.randint(0,10)) for _ in range(2)]
    assert mixed[11](sorted(a),sorted(b))==min((abs(x-y) for x,y in product(a,b)),default=None)
    n=min(len(a),len(b))
    assert mixed[12](a[:n],b[:n])==sum(a[j]-a[i]==b[j]-b[i] for i,j in combinations(range(n),2))
assert checks.keys()==methods.keys()
print(f"{sum(checks.values())} solution checks across {len(checks)} problems plus lab comparisons passed")
