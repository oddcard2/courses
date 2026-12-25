const lessons=[
{title:"Sliding Window",intro:"Maintain a contiguous range as you scan a sequence in linear time.",icon:"window",
ids:[219,3,209,1004,904,424],swap:[904,159],lab:"Longest substring without repeats",aim:"Find the longest stretch of characters with no duplicates.",
input:"abbcadbec",label:"String",hint:"Use 3–12 lowercase letters.",presets:["abbcadbec","abba","pwwkew","aaaaa"],
code:`def longest_unique(s):
    seen = set()
    left = best = 0
    for right, ch in enumerate(s):
        while ch in seen:
            seen.remove(s[left])
            left += 1
        seen.add(ch)
        best = max(best, right - left + 1)
    return best`,
theory:[
["Start with the slow solution","Try every start and extend until a character repeats. Restarting the set each time can revisit the same stretch over and over. For a long string of distinct characters, this costs quadratic time. What could you keep when you move the start by one?"],
["What makes a window safe to shrink?","Before reading the next character, the set contains exactly one copy of every character from left through the previous right. A duplicate invalidates every start up to and including its previous occurrence. Any longer interval with that start would still contain both copies. Those starts can be discarded permanently."],
["Walk through “abba”","After “ab”, the next b conflicts. Removing a alone leaves the old b. Remove that b too, then add the incoming b. The final a extends the window to “ba”. The best length stays 2. A single if would fail to restore the invariant."],
["Why the nested loop is linear","The right boundary visits n characters. The left boundary can advance at most n times across the entire run. With expected constant-time set operations, total time is O(n), and space is O(u) for u distinct characters."],
["Find the limit of the pattern","For a shortest sum of at least 4, try [1, −1, 4]. Once the total hits 4, removing 1 drops it to 3. A positive-only loop stops and misses [4]. Removing a negative can increase a sum. For signed inputs, compare prefix sums with a monotonic deque."]],
tricks:[["Jump past the last duplicate","Save the latest index when removal is the only reason to scan backward. The max prevents an old occurrence from moving left backward.",`left = max(left, last.get(ch, -1) + 1)
last[ch] = right`],["Remove empty buckets","Distinct counts are accurate only if you delete keys that reach zero.",`counts[old] -= 1
if counts[old] == 0:
    del counts[old]`],["Avoid hidden copies","Keep indices during the scan. Slicing on every improvement can turn linear work into quadratic work.",`if right - left + 1 > best:
    start, best = left, right - left + 1
# Slice once after the scan
return s[start:start + best]`]],
quiz:["In “abba”, where should left be just after processing the second b? Indices start at zero.",["Index 0","Index 1","Index 2"],2,"The older b is at index 1. Discard both a and b before inserting the new b."]},
{title:"Grid BFS",intro:"Explore a grid in layers to find the nearest source in every direction.",icon:"grid",
ids:[733,200,695,994,542,1091],swap:[542,286],lab:"Distance to the nearest source",aim:"Follow the wave from each source. Select a cell to cycle through wall, source and open space.",
input:["S.....",".##...","...#..",".#..#.",".....S"],
code:`from collections import deque

def distances(board):
    R, C = len(board), len(board[0])
    q = deque()
    d = [[-1] * C for _ in range(R)]
    for r in range(R):
        for c in range(C):
            if board[r][c] == "S":
                d[r][c] = 0
                q.append((r, c))
    while q:
        for _ in range(len(q)):
            r, c = q.popleft()
            for a, b in ((r+1,c), (r-1,c),
                         (r,c+1), (r,c-1)):
                if 0 <= a < R and 0 <= b < C:
                    if board[a][b] != "#" and d[a][b] == -1:
                        d[a][b] = d[r][c] + 1
                        q.append((a, b))
    return d`,
theory:[["Turn the board into a graph","Treat each open cell as a vertex. Draw an edge to every open neighbor above, below, left and right. Each move costs one. A depth-first walk may reach the destination by a long detour before seeing a direct path."],["Reverse the question","Running a fresh search from every empty cell repeats work. Distance along these paths is symmetric. Start with every source in one queue at distance zero. On the row S . . . S the distances become 0, 1, 2, 1, 0."],["Prove the first visit wins","Assume all distances through d have been found. Every cell at distance d + 1 has a predecessor in layer d. Processing that layer finds all such cells. A shorter path would have discovered them earlier. Mark them immediately so a second parent cannot enqueue them again."],["Choose the right traversal","Each of R × C cells enters the queue at most once and has at most four neighbors. Time and auxiliary space are O(RC). A stack also finds connected components. Use a queue to get shortest paths with equal costs."],["Challenge the assumption","One route takes two steps costing 9 each. Another takes three steps costing 1 each. BFS picks the first even though it costs 18. For nonnegative unequal costs use Dijkstra’s algorithm. For costs 0 and 1, consider a deque with zero-cost moves pushed to the front."]],
tricks:[["Freeze one layer","range evaluates the queue length once. Newly enqueued neighbors wait until the next round.",`from collections import deque
q = deque(sources)
for _ in range(len(q)):
    r, c = q.popleft()`],["Make independent rows","Repeating a nested list shares references. Build every row separately.",`dist = [[-1] * cols for _ in range(rows)]
dist[0][0] = 0`],["Check bounds before indexing","Negative Python indices wrap around. Mark at discovery, especially where two waves meet.",`if 0 <= r < rows and 0 <= c < cols:
    if dist[r][c] == -1 and board[r][c] != "#":
        dist[r][c] = depth + 1
        q.append((r, c))`]],
quiz:["Two cells at distance 3 share an unseen neighbor. When do you mark that neighbor?",["First enqueue","First dequeue","End of search"],0,"Marking on enqueue gives it distance 4 and keeps the second parent from adding it again."]},
{title:"0/1 Knapsack",intro:"Use each item at most once by choosing the right order for state updates.",icon:"bag",
ids:[1863,416,494,1049,474,2915],lab:"Can you make exactly 6?",aim:"Compare two ways to update the same table. Each voucher can be spent only once.",
input:"3",label:"Voucher values",hint:"Enter 1–6 values from 1 to 6, separated by commas.",presets:["3","3, 3","4, 3, 3","2, 5"],
code:`def can_pay(values, target=6):
    dp = [True] + [False] * target
    for x in values:
        for s in range(target, x - 1, -1):
            dp[s] |= dp[s - x]
    return dp[target]`,
theory:[["Break a tempting shortcut","Pay exactly 6 using [4, 3, 3]. The largest voucher leaves 2, which cannot be paid. Taking both 3s works. A local choice needs a proof before you can trust it."],["Branch, then merge","For each voucher either take it or skip it. A full search has 2ⁿ leaves. Two paths that reach the same next index and remaining bill have identical futures. Cache that pair, or organize those states as a table."],["Describe one cell","R(i, s) means a subset of the first i items pays exactly s. Start with only R(0, 0) true. For a value x, keep R(i − 1, s) or take x if s ≥ x and R(i − 1, s − x) is true. These are the only two ways to form a solution."],["Why direction matters","With only one 3, an ascending pass marks 3 from 0, then marks 6 from the newly written 3. A descending pass checks 6 first. Its source still describes the previous row. Reversing the loop changes whether reuse is permitted."],["Count states and test the limit","For n items and positive target T, the table needs O(nT) time and the compressed row uses O(T) space. This is pseudo-polynomial. With 30 items and a huge target, try listing subset sums for each half and searching for complementary pairs."]],
tricks:[["Include the lower endpoint","The stop value in range is excluded. You need the update at s = x to read dp[0].",`for s in range(target, x - 1, -1):
    dp[s] |= dp[s - x]`],["Keep a two-row oracle","Use a copy to check your compressed implementation. Reading only the old row makes either iteration direction safe.",`previous = dp.copy()
for s in range(x, target + 1):
    dp[s] = previous[s] or previous[s - x]`],["Try a bitset","Bit s indicates whether total s is reachable. The shift uses the previous integer. Mask out totals above the target.",`bits = 1
mask = (1 << (target + 1)) - 1
for x in values:
    bits = (bits | (bits << x)) & mask
return bool(bits & (1 << target))`]],
quiz:["One voucher worth 3, target 6. Which pass incorrectly marks 6 as reachable?",["Descending","Ascending","Both passes"],1,"Ascending reads the 3 it just wrote. With two separate 3s the answers agree, but the reuse bug remains."]}
]
