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

lessons.push({
  title:"Hash tables and counting",
  intro:"Choose what to remember about each key and what you can safely forget.",
  icon:"hash", ids:[217,1,49,36,128,454],
  lab:"Count matching pairs",
  aim:"Count i &lt; j with equal labels. On the ABAA preset, predict how many pairs the last A adds. Try an empty stream as a boundary test. Compare the highlighted Python with the same two statements reversed.",
  input:"ABAA",label:"Labels",hint:"Use up to 12 uppercase letters A–Z without separators. Clear the field for an empty stream.",
  presets:["ABAA","A","AAA","ABCD"],
  code:`from collections import Counter

def pairs(labels):
    counts, total = Counter(), 0
    for x in labels:
        total += counts[x]
        counts[x] += 1
    return total`,
  tricks:[
    ["Turn one question into one lookup",
     "Use a set for membership, a dict for a position, or a <a href='https://docs.python.org/3/library/collections.html#collections.Counter'>Counter</a> for frequency. Missing subscripts on a Counter read as zero without inserting a key. A count of zero still occupies a slot after assignment. Delete it if len must count active keys.",
     `from collections import Counter
seen, first, last, freq = set(), {}, {}, Counter()
for j, x in enumerate("ABAA"):
    seen.add(x)
    first.setdefault(x, j)  # keep the earliest
    last[x] = j            # replace the latest
    freq[x] += 1
assert ("A" in seen, first["A"], last["A"], freq["A"]) == (True, 0, 3, 3)
assert freq["Z"] == 0 and "Z" not in freq
freq["B"] -= 1
assert len(freq) == 2
del freq["B"]
assert len(freq) == 1`],
    ["Keep a witness only when asked",
     "A first index of 0 is valid. Testing its truth value drops it. Use membership or compare with None. For every witness use defaultdict(list). A missing subscript creates and stores a fresh list for that key. Each append costs amortized O(1). A concatenation like old + [j] copies the old list, costing quadratic work for one repeated label.",
     `from collections import defaultdict

def matching_positions(labels):
    positions = defaultdict(list)
    for j, x in enumerate(labels):
        for i in positions[x]:
            yield i, j
        positions[x].append(j)

assert list(matching_positions("ABA")) == [(0, 2)]`],
    ["Freeze a small histogram",
     "For lowercase English letters, ord(ch) − ord('a') selects one of 26 counters. Check the input contract first. Uppercase Z would index from the end in Python. tuple copies the references into a hashable snapshot. Budget 26 slots even for an empty string. A fresh key also needs a hash and possibly a full equality check.",
     `def signature(word):
    counts = [0] * 26
    for ch in word:
        if not "a" <= ch <= "z":
            raise ValueError("expected lowercase a-z")
        counts[ord(ch) - ord("a")] += 1
    return tuple(counts)

assert signature("aba") == signature("baa")
assert signature("aba") != signature("abb")`]
  ],
  quiz:["Pause just before the final A of ABAA. How many pairs does this step add, and what is the total afterward?",
    ["1 new, 2 total","2 new, 3 total","3 new, 4 total"],1,
    "A at indices 0 and 2 gives two new pairs plus one old pair. A yes/no check adds only one. Reading after the final increment adds the self-pair (3, 3) to an otherwise correct prefix."]
})

lessons.push({
  title:"Two pointers and k-sum",
  intro:"Prove which pairs you can settle in one comparison. Then decide what to do with repeats.",
  icon:"pointers", ids:[125,167,11,15,16,18],
  lab:"Count pairs under a cap",
  aim:"Count i &lt; j with a[i] + a[j] ≤ cap in sorted data. Before each move, predict a whole row or column. Read each cell as a pair sum. The table illustrates the proof. Python stores only the bounds and count.",
  input:"-2,1,1,4,7 | 5",label:"Sorted values | cap",
  hint:"Enter up to 7 values from −9 to 9 in nondecreasing order, separated by commas. Add | and a cap from −18 to 18. For an empty list use | 0.",
  presets:["-2,1,1,4,7 | 5","1,2,3 | 5","2,2,2 | 4","3 | 6","| 0"],
  code:`def under(a, cap, left=0):
    right, total = len(a) - 1, 0
    while left < right:
        if a[left] + a[right] <= cap:
            total += right - left
            left += 1
        else:
            right -= 1
    return total`,
  tricks:[
    ["Carry the original index",
     "For [7, 2, 7] at target 14, sorting just the numbers puts the two 7s at 1 and 2. Calling index(7) twice gives 0 twice. Save each original position with its value. Python compares tuples from left to right, breaking value ties by index. This <a href='https://docs.python.org/3/howto/sorting.html'>sorted</a> copy costs O(n) space and O(n log n) time. list.sort() changes the receiver and returns None. Even in place, <a href='https://github.com/python/cpython/blob/main/Objects/listsort.txt'>CPython can allocate a linear merge buffer</a>.",
     `values = [7, 2, 7]
records = sorted((x, i) for i, x in enumerate(values))
assert records == [(2, 1), (7, 0), (7, 2)]
assert (records[1][1], records[2][1]) == (0, 2)
assert values == [7, 2, 7]`],
    ["Search a suffix without copying it",
     "For an occasional row query use <a href='https://docs.python.org/3/library/bisect.html'>bisect_right</a>. It halves the remaining search range until it finds the first value strictly above the limit, or returns len(a). Pass the starting index. Searching a[i+1:] first copies the suffix. Repeating that for every i copies n(n − 1)/2 references, swamping O(n log n) comparisons. Repeated pop(0) also shifts the tail each time.",
     `from bisect import bisect_right

def partners(a, i, cap):
    stop = bisect_right(a, cap - a[i], i + 1)
    return stop - (i + 1)

assert partners([1, 1, 4, 4], 0, 5) == 3
assert partners([1, 1, 4, 4], 2, 5) == 0`],
    ["Build the unique-pair base case",
     "Use this on a sorted suffix for distinct value results. Save the matching values before moving. Short-circuit guards prevent looking past the live interval. Every pass consumes at least one index, even on all-equal input. For index counts, keep the lengths of equal runs instead. For a single witness, return immediately with the two positions.",
     `def value_pairs(a, start, target):
    left, right = start, len(a) - 1
    while left < right:
        x, y = a[left], a[right]
        if x + y < target:
            left += 1
        elif x + y > target:
            right -= 1
        else:
            yield x, y
            while left < right and a[left] == x:
                left += 1
            while left < right and a[right] == y:
                right -= 1

assert list(value_pairs([1, 1, 2, 2, 3, 3], 0, 4)) == [(1, 3), (2, 2)]`]
  ],
  quiz:["On [−2, 1, 1, 4, 7] at cap 5, the lab has counted row 0. What happens on the next comparison?",
    ["Count row 1","Reject column 4","Reject row 1"],1,
    "1 + 7 exceeds 5. Every remaining partner for 7 is at least 1, so discard column 4 among the undecided cells. Row 1 still contains 1 + 1 and 1 + 4, but counting it now would also accept 1 + 7."]
})
