// Neutral prompts are rendered separately from the discussion and follow-up.
const cases=[
  {
    name:"Meter readings",
    task:"A meter logs up to 200,000 nonnegative integer charges. Count nonempty consecutive periods costing at most B ≥ 0. [2, 0, 3] at B = 2 gives 3.",
    cues:["Which starts remain possible after one more charge?","Try listing every affordable suffix of the current period.","Keep the first affordable start. Add right − left + 1 to the answer after repairing the sum."],
    method:"Sliding window",
    reasoning:"There can be quadratically many periods. Even summing each in constant time still visits them all. One removal fails on [1, 3] at B = 1 because [3] remains too expensive. Nonnegative charges keep rejected starts impossible and every later start than the first affordable one works. Contribute the whole suffix count. Each pointer moves at most n times, giving O(n) time and O(1) extra space.",
    code:`def solve(xs, b):
    left = total = ans = 0
    for right, x in enumerate(xs):
        total += x
        while total > b:
            total -= xs[left]
            left += 1
        ans += right - left + 1
    return ans`,
    tests:"assert solve([2,0,3],2)==3 and solve([0,0],0)==3 and solve([1,3],1)==1",
    change:"Refunds are allowed. Count periods costing exactly B.",
    adapt:"[4, −2] costs 2 after an expensive prefix. Dropping 4 loses the answer. For each prefix p, count earlier prefixes p − B using a dictionary seeded with zero once, then insert p. Expected linear time and linear space."
  },{
    name:"Shared studio",
    task:"In a list of up to 100,000 artist IDs, return the longest consecutive run in which no artist appears more than twice. Empty input gives zero. ABACA gives 4.",
    cues:["What changes when you add one booking?","Which artist could violate the rule for the first time?","Increment one count, then move the left edge until that count is at most two."],
    method:"Frequency window",
    reasoning:"Enumerating starts repeats almost every frequency update. A distinct-ID set cannot distinguish AA from AAA. Before insertion every count is at most two. Only the new ID can violate that bound. Remove through its oldest occurrence if necessary. Earlier starts cannot recover by adding bookings. Each ID enters once and leaves at most once. Expected O(n) time and O(number of unique IDs) space.",
    code:`def solve(ids):
    counts = {}
    left = best = 0
    for right, x in enumerate(ids):
        counts[x] = counts.get(x, 0) + 1
        while counts[x] > 2:
            counts[ids[left]] -= 1
            left += 1
        best = max(best, right-left+1)
    return best`,
    tests:'assert solve("ABACA")==4 and solve("AAA")==2 and solve("")==0',
    change:"Require at least two different artists, each appearing twice or more. Find the shortest run.",
    adapt:"A valid run stays valid on extension. Track how many counts reach two. While at least two qualify, record the length before removing from the left. Decrement the qualifying count on a 2 → 1 transition. AABB gives 4."
  },{
    name:"Ledger audit",
    task:"Count consecutive nonempty sequences with net change T in up to 200,000 signed integer transactions. [3, −1, 2] at T = 2 gives 2.",
    cues:["Can a rejected start become useful again?","Express a segment as the difference of two running totals.","Look up prefix − T before recording the new prefix. Seed the empty prefix once."],
    method:"Prefix frequencies",
    reasoning:"Growing a segment can lower the total. Removing 3 immediately loses [3, −1]. Testing every pair costs O(n²). A previous prefix q works exactly when p − q = T. Count all matching earlier prefixes, including the initial zero. Look up before incrementing so T = 0 cannot count an empty segment. Expected O(n) time and O(n) space.",
    code:`def solve(xs, t):
    seen = {0: 1}
    p = ans = 0
    for x in xs:
        p += x
        ans += seen.get(p-t, 0)
        seen[p] = seen.get(p, 0) + 1
    return ans`,
    tests:"assert solve([3,-1,2],2)==2 and solve([0,0],0)==3",
    change:"Return the longest matching length instead.",
    adapt:"Store the earliest index for each prefix, with index −1 for zero. At each endpoint use the earliest matching start to maximize distance. Overwriting it loses the length-two answer on [0, 0]."
  },{
    name:"Control panel",
    task:"A display starts at 0. One press adds 1 or doubles the current reading, modulo m. Some readings are forbidden, including possibly 0. Return the fewest presses to reach t or −1. For m = 10, t = 6 and no bans, the answer is 4. Both m and the number of bans are at most 100,000. Assume m ≥ 1 and 0 ≤ t < m.",
    cues:["What determines all legal next presses?","How many distinct readings could be reached after any number of presses?","Queue readings by press count. Block forbidden values and mark on enqueue."],
    method:"Implicit BFS",
    reasoning:"At depth d, listing button sequences gives 2ᵈ candidates. Doubling greedily stalls at zero. A reading alone determines the future. FIFO removal visits in nondecreasing press count, so enqueue each legal reading once. Two generated moves per reading give expected O(m + bans) time and O(m) space for distinct forbidden readings.",
    code:`from collections import deque

def solve(m, t, bans):
    seen = set(bans)
    if 0 in seen:
        return -1
    seen.add(0)
    q = deque([(0, 0)])
    while q:
        x, d = q.popleft()
        if x == t:
            return d
        for y in ((x+1)%m, (2*x)%m):
            if y not in seen:
                seen.add(y)
                q.append((y, d+1))
    return -1`,
    tests:"assert solve(10,6,[])==4 and solve(10,6,[1])==-1 and solve(1,0,[])==0",
    change:"Doubling is free. Minimize total cost.",
    adapt:"The route 0 → 1 → 2 → 4 → 8 costs one, despite four presses. Replace visited flags with best costs. On improvement put a free step at the deque front and a paid one at the back."
  },{
    name:"Courier permits",
    task:"Two-way roads connect depots numbered 0 through n−1. Each road (a, b, restricted) takes one hour and uses one permit if restricted. Start with k ≤ 5 permits at 0. Find minimum hours to n−1 or −1. Up to 50,000 depots and 100,000 roads. With roads (0,1,1), (0,2,0), (2,1,0), (1,3,1) and one permit, the answer is 3.",
    cues:["Compare both arrivals at depot 1.","What information makes two arrivals interchangeable?","Queue (depot, permits left). Pay for a restricted road before checking whether you have seen the resulting state."],
    method:"BFS with remaining resources",
    reasoning:"Enumerating full paths can grow exponentially. Taking the direct road uses the last permit and then 1 → 3 fails. The longer arrival can finish. Keep each pair of depot and permits left once. Equal-hour moves make first discovery optimal for that pair. At most k + 1 copies of each adjacency list are scanned, for O((n + roads)(k + 1)) time and O(n(k + 1) + roads) space.",
    code:`from collections import deque

def solve(n, roads, k):
    adj = [[] for _ in range(n)]
    for a, b, r in roads:
        adj[a].append((b,r))
        adj[b].append((a,r))
    seen = {(0,k)}
    q = deque([(0,k,0)])
    while q:
        u, left, d = q.popleft()
        if u == n-1:
            return d
        for v, r in adj[u]:
            state = (v,left-r)
            if left >= r and state not in seen:
                seen.add(state)
                q.append((*state,d+1))
    return -1`,
    tests:"assert solve(4,[(0,1,1),(0,2,0),(2,1,0),(1,3,1)],1)==3 and solve(2,[(0,1,1)],0)==-1",
    change:"Return an actual shortest itinerary.",
    adapt:"Save the predecessor pair on first enqueue. Reverse the chain from the first destination pair back to (0,k), then discard the permit coordinates. The example gives 0, 2, 1, 3. A depot-only parent could splice incompatible arrivals."
  },{
    name:"Signal relay",
    task:"One-way links (a,b,delay) join devices 0 through n−1. Delays range from 1 to 100. Find the earliest receipt at n−1 from 0, or −1. Up to 50,000 devices and 150,000 links. (0,2,9), (0,1,2), (1,2,2) give 4.",
    cues:["Which two notions of shortest disagree?","Which pending arrival is safe to settle?","Use a min-heap of arrival times. Push a new entry when a delay improves, then ignore stale entries."],
    method:"Dijkstra",
    reasoning:"Fewest hops gives 9 on the example. Repeatedly scanning every link until stable can take O(n × links). Always remove the cheapest tentative arrival. An unseen detour cannot improve it because delays are positive. Push improvements and skip stale entries. With e links, heap entries cost O(log(e + 2)) per update. Total O(n + e log(e + 2)) time and O(n + e) space.",
    code:`from heapq import heappush, heappop

def solve(n, links):
    adj = [[] for _ in range(n)]
    for a, b, w in links:
        adj[a].append((b,w))
    best = [float("inf")] * n
    best[0] = 0
    q = [(0,0)]
    while q:
        d, u = heappop(q)
        if d != best[u]:
            continue
        if u == n-1:
            return d
        for v, w in adj[u]:
            if d+w < best[v]:
                best[v] = d+w
                heappush(q, (d+w,v))
    return -1`,
    tests:"assert solve(3,[(0,2,9),(0,1,2),(1,2,2)])==4 and solve(2,[])==-1",
    change:"Every delay is exactly 3. Several devices start transmitting at time zero.",
    adapt:"Seed one FIFO queue with all senders. All paths with d hops cost 3d. First discovery gives the fewest hops, so multiply by three. A sender that is the destination takes zero time."
  }
,{
    name:"Archive transfer",
    task:"Transfer each of up to 100 files once or skip it. File i takes a positive integer number of seconds. Use exactly T ≤ 5,000 seconds with the fewest files. Return that number or −1. [2, 2, 3] at T = 4 gives 2.",
    cues:["Which totals have an actual witness before processing any file?","If you take this file, from which earlier decision must the remaining time come?","Initialize all positive totals to infinity. Minimize file count from high totals to low."],
    method:"Exact minimum with single-use items",
    reasoning:"Choosing the longest first strands one second in the example. There are 2ⁿ subsets. For each exact total keep the smallest count using processed files. Skipping preserves it. Taking reads the remainder before this file, so scan down. Only zero is initially possible. O(nT) time and O(T) space for positive T, plus a scan of the input.",
    code:`def solve(files, t):
    inf = len(files)+1
    row = [0]+[inf]*t
    for x in files:
        for j in range(t, x-1, -1):
            row[j] = min(row[j], 1+row[j-x])
    return -1 if row[t] == inf else row[t]`,
    tests:"assert solve([2,2,3],4)==2 and solve([2],4)==-1 and solve([],0)==0",
    change:"Return actual indices, breaking ties by skipping later files.",
    adapt:"Keep each prefix row. If the score equals the previous row, skip. Otherwise record the index and subtract its duration. Move up in both cases. A single remaining 2 cannot be used twice. The sample selects 0 and 1."
  },{
    name:"Public ballot",
    task:"Up to 100 delegates each control a positive integer number of votes and may join once. Count coalitions totaling exactly T ≤ 1,000. Delegate identities matter. [1, 1, 2] at T = 2 gives 2. The empty coalition counts at zero.",
    cues:["Try labeling equal-sized delegates A and B.","Partition successful coalitions by whether the last delegate joins.","Seed one empty coalition. For each delegate add counts from smaller totals in descending order."],
    method:"Counting subsets",
    reasoning:"A set of reachable totals collapses the two ways to make 2. Enumerating every coalition costs exponential time. For each exact total the include and exclude groups are disjoint. Add their counts using the previous row, preserved by descending updates. One empty subset seeds zero. O(n(T + 1)) operations and O(T + 1) cells. Counts can require n + 1 bits.",
    code:`def solve(votes, t):
    ways = [1]+[0]*t
    for x in votes:
        for j in range(t,x-1,-1):
            ways[j] += ways[j-x]
    return ways[t]`,
    tests:"assert solve([1,1,2],2)==2 and solve([1,1],1)==2 and solve([],0)==1",
    change:"A delegate can have zero votes.",
    adapt:"Each zero doubles every count because including it and skipping it yield distinct coalitions with unchanged totals. Include the update at index zero. [0,0] at zero has four coalitions."
  },{
    name:"Paper rolls",
    task:"Choose any number of rolls of each available length. Find the minimum number needed to make exactly L ≤ 10,000 units without cutting, or −1. There are up to 50 positive integer lengths. [3, 4] at L = 6 gives 2.",
    cues:["What happens to available options after choosing the first roll?","Can a smaller exact length use the same type again?","Minimize one plus the count for the remainder. Ascending totals permit repeated lengths."],
    method:"Reusable items",
    reasoning:"Longest first strands two units. Trying all ordered sequences repeats every remainder. Any last roll x leaves an optimal solution for j − x because a better prefix improves the whole. Positive lengths give smaller dependencies. Fill totals upward, with zero as the only known base. O(L × number of types) transitions and O(L + 1) space.",
    code:`def solve(lengths, limit):
    row = [0]+[limit+1]*limit
    for x in lengths:
        for j in range(x,limit+1):
            row[j] = min(row[j],1+row[j-x])
    return row[limit] if row[limit] <= limit else -1`,
    tests:"assert solve([3,4],6)==2 and solve([4],5)==-1 and solve([],0)==0",
    change:"The warehouse has only one roll of each listed length.",
    adapt:"Scan totals downward so that each remainder comes from before this roll. [3,4] can no longer make 6, but [3,3,4] still can."
  }
]

cases.push({
  name:"Beacon calibration",
  task:"At second i a sensor logs a signed integer reading a[i]. Count pairs of seconds i &lt; j for which the reading rose by exactly the elapsed time, a[j] − a[i] = j − i. Up to 100,000 readings fit in 32 bits. [4, 5, 1, 7] gives 3.",
  cues:[
    "Check the equation at seconds 0 and 3. What arithmetic is repeated across all candidate pairs?",
    "Move everything involving j to one side and everything involving i to the other.",
    "At j, add the number of earlier occurrences of a[j] − j, then increment that entry."
  ],
  method:"Remove the clock from each reading",
  reasoning:"Trying all pairs takes nearly five billion tests at the limit. Looking only at adjacent readings misses (0, 3). A match is exactly equality of a[i] − i and a[j] − j. For the sample those quantities are 4, 4, −1, 4. Before j the table counts earlier seconds by that value. It starts empty. Every earlier match adds one pair ending at j. Recording j afterward restores the invariant and prevents self-pairs. All pairs have one later endpoint. Expect O(n) time and O(u + 1) space for u distinct adjusted readings.",
  code:`def solve(a):
    freq, total = {}, 0
    for j, x in enumerate(a):
        k = x - j
        old = freq.get(k, 0)
        total += old
        freq[k] = old + 1
    return total`,
  tests:`assert solve([4, 5, 1, 7]) == 3
assert solve([-2, 9, 0]) == 1
assert solve([]) == solve([1]) == solve([2, 2]) == 0`,
  change:"Report the longest elapsed time among qualifying pairs. Return zero if none exist.",
  adapt:"The sample gives 3, but [1, 2, 3] gives 2 instead of the count 3. Keep the earliest second per adjusted value. Its difference from j dominates every later matching start. Test before storing and never overwrite that first index. Take the maximum from zero. The expected bounds stay the same."
},{
  name:"Field calibration",
  task:"A batch contains 2 to 100,000 signed 32-bit sensor readings. For every pair of distinct positions consider the absolute difference of their readings. Return the smallest such difference. Order is irrelevant. [4, 5, 1, 7] gives 1.",
  cues:[
    "Which arrangement of the readings makes a closer competitor easy to spot?",
    "Place a third reading between the endpoints of a proposed closest pair. What does that do to the two new gaps?",
    "Sort a copy with duplicates intact. Take the minimum difference between adjacent entries."
  ],
  method:"Check adjacent readings in value order",
  reasoning:"All pairs cost quadratic time. Equal readings prove an immediate zero, but knowing membership alone does not tell us which distinct readings are closest. Trying every possible gap can cost billions of probes. After sorting, any nonadjacent gap is a sum of nonnegative adjacent gaps, each no larger. Thus the global minimum is attained by neighbors. After each comparison best is the minimum over gaps examined. Sorting costs O(n log n), followed by n − 1 gaps and O(n) space for the sorted copy and sort workspace.",
  code:`def solve(a):
    b = sorted(a)
    best = b[1] - b[0]
    for j in range(2, len(b)):
        best = min(best, b[j] - b[j-1])
    return best`,
  tests:`assert solve([4, 5, 1, 7]) == 1
assert solve([8, -2, 8]) == 0
assert solve([-7, 2]) == 9`,
  change:"You now need the smallest absolute difference between consecutive readings in acquisition order.",
  adapt:"Sorting destroys adjacency. For [0, 10, 1] the sorted minimum is 1, but the required answer is 9. Compare each original reading after the first with its immediate predecessor and retain the minimum absolute gap. Each permitted pair appears once, so O(n) time and O(1) extra space suffice."
})

cases.push({
  name:"Clock agreement",
  task:"Two stations each send up to 100,000 signed 32-bit timestamps in nondecreasing order. Pick one timestamp from each station and return the smallest absolute difference. Return None if either report is empty. For [−2, 4, 8] and [1, 7], the answer is 1. Use constant extra space.",
  cues:[
    "What would a separate search for each timestamp repeat?",
    "If the two earliest remaining times differ, could a later partner improve the difference for the earlier time?",
    "Score the current pair, advance only the earlier station and stop at equality or exhaustion."
  ],
  method:"Consume the earlier report entry",
  reasoning:"All combinations can take ten billion checks. Binary search per timestamp repeats work. Matching equal ranks misses 8 with 7 in the example. Initially every pair is still available. At a[i] &lt; b[j] the gap b[j] − a[i] is the smallest possible for a[i] among the remaining entries. Score it and advance i. The reverse argument advances j. Zero is globally optimal. After each step best covers every removed pair, and exhausting one station leaves no possible pair. The two indices move at most m + n times, giving O(m + n) time and O(1) extra space.",
  code:`def solve(a, b):
    i = j = 0
    best = None
    while i < len(a) and j < len(b):
        gap = abs(a[i] - b[j])
        if best is None or gap < best:
            best = gap
        if a[i] == b[j]:
            return 0
        if a[i] < b[j]:
            i += 1
        else:
            j += 1
    return best`,
  tests:`assert solve([-2, 4, 8], [1, 7]) == 1
assert solve([3], [3, 3]) == 0
assert solve([], [4]) is None
assert solve([-5], [-3]) == 2`,
  change:"The second timestamp must be at least five ticks later than the first. Keep the empty or impossible result None.",
  adapt:"For [1, 4] and [5, 8] the unconstrained best is 1 but the required gap is 7. If b[j] − a[i] &lt; 5, no later a can rescue b[j], so advance j. Otherwise score this smallest legal gap for a[i] and advance i. Never stop at equality of timestamps. A gap of five is optimal. The bounds stay the same."
},{
  name:"Clock drift",
  task:"Two stations report signed 32-bit timestamps for the same n events in event ID order, with n ≤ 100,000. Times may be out of order. Count event pairs i &lt; j for which both stations report the same elapsed time, a[j] − a[i] = b[j] − b[i]. For [4, 1, 7, 5] and [6, 3, 4, 7], the answer is 3.",
  cues:[
    "Compare events 0 and 1, then 0 and 3. Which subtractions repeat when you check every pair?",
    "Group terms by event ID. What quantity computed at just one event has to match?",
    "Add the earlier frequency of b[j] − a[j] before recording that difference."
  ],
  method:"Count events by clock offset",
  reasoning:"Comparing elapsed times directly takes n(n − 1)/2 tests. Sorting each report independently breaks the alignment. On [2, 1] and [1, 2] it invents a match. Rearranging the equation gives b[j] − a[j] = b[i] − a[i]. The sample offsets are 2, 2, −3, 2. Before event j, store frequencies for earlier offsets. Each equal earlier offset creates one new pair ending at j. Updating afterward excludes self-pairs. Every pair has one later event. Expect O(n) time and O(u + 1) extra space for u distinct offsets.",
  code:`def solve(a, b):
    freq = {}
    total = 0
    for x, y in zip(a, b):
        offset = y - x
        old = freq.get(offset, 0)
        total += old
        freq[offset] = old + 1
    return total`,
  tests:`assert solve([4, 1, 7, 5], [6, 3, 4, 7]) == 3
assert solve([2, 1], [1, 2]) == 0
assert solve([], []) == solve([0], [0]) == 0`,
  change:"Count pairs where the two elapsed times differ by at most one tick in absolute value.",
  adapt:"For [1, 2] and [1, 3], exact matching gives zero and tolerance gives one. If the current offset is d, add the old frequencies for d − 1, d and d + 1 before recording d. These disjoint groups contain exactly the legal partners. Three lookups per event preserve the expected bounds."
})
