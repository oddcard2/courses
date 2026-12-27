const problems = {};
function problem(id, title, slug, prompt, h1, h2, h3, reasoning, code, cost, test, follow) {
  problems[id] = {id, title, slug, prompt, hints:[h1,h2,h3], reasoning, code, cost, test, follow};
}

problem(219,"Contains Duplicate II","contains-duplicate-ii",
"Do two equal values occur at different indices at most k positions apart?",
"Checking every pair repeats work. Which earlier copy is closest to you?",
"Keep the most recent index of each value. Older copies are always farther away.",
"Check i − last[x] before assigning last[x] = i.",
"A set of everything seen loses the distance information. Store the latest position instead. If the most recent match is too far away, every earlier match is too far away too. Check before writing to avoid matching an element with itself.",
`class Solution:
    def containsNearbyDuplicate(self, nums: list[int], k: int) -> bool:
        last = {}
        for i, x in enumerate(nums):
            if x in last and i - last[x] <= k:
                return True
            last[x] = i
        return False`,
"O(n) expected time · O(u) space for u distinct values",
"[4, 1, 4], k = 2 gives True. With k = 0 even adjacent copies fail.",
"How could expiring old values bound memory by k?")

problem(3,"Longest Substring Without Repeating Characters","longest-substring-without-repeating-characters",
"Find the maximum length of a contiguous string with distinct characters.",
"After a duplicate arrives, how much of the current substring can you keep?",
"Only a previous occurrence inside the active window forces the left edge to move.",
"Jump to max(left, last[ch] + 1). Measure the window after the jump.",
"Trying every start repeats the same scans. The lab removes characters one at a time. A dictionary lets us skip straight past the conflicting occurrence. Never move left backward. After each jump the window is the longest valid suffix ending here, so its largest length is optimal.",
`class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        left = best = 0
        last = {}
        for right, ch in enumerate(s):
            left = max(left, last.get(ch, -1) + 1)
            last[ch] = right
            best = max(best, right - left + 1)
        return best`,
"O(n) expected time · O(u) space for u distinct characters",
"On 'abba', the final a has an old index of 0. Keep left at 2. The answer is 2.",
"Which two indices would you save to return the actual substring?")

problem(209,"Minimum Size Subarray Sum","minimum-size-subarray-sum",
"Given positive integers, find the shortest contiguous block whose sum reaches a target. Return 0 if none qualifies.",
"What does deleting a positive value do to the total?",
"For each end, keep shrinking for as long as the sum qualifies.",
"Record the length before subtracting nums[left]. Use n + 1 for no answer yet.",
"Scanning all starts costs quadratic time. A qualifying start can be discarded after recording it because any later end only makes that block longer. Once the sum drops below target, further removals cannot help because all values are positive.",
`class Solution:
    def minSubArrayLen(self, target: int, nums: list[int]) -> int:
        left = total = 0
        best = len(nums) + 1
        for right, x in enumerate(nums):
            total += x
            while total >= target:
                best = min(best, right - left + 1)
                total -= nums[left]
                left += 1
        return best if best <= len(nums) else 0`,
"O(n) time · O(1) auxiliary space",
"[2, 1, 5, 2], target 7 gives 2. [2, 1] gives 0.",
"Break this proof with a negative value. Which removal could increase the sum?")

problem(1004,"Max Consecutive Ones III","max-consecutive-ones-iii",
"Find the longest binary interval you can turn into all ones with at most k flips.",
"What is the exact cost of fixing one interval?",
"Count zeroes. A window qualifies precisely when that count is at most k.",
"Add one on entry of a zero. Remove left values until the zero count is back within budget.",
"Enumerating choices of flips is unnecessary. Every zero inside a candidate must be flipped and ones need no work. Extending an invalid window cannot reduce its zero count, so we can permanently discard invalid starts. The earliest feasible start gives the best length for each end.",
`class Solution:
    def longestOnes(self, nums: list[int], k: int) -> int:
        left = zeros = best = 0
        for right, x in enumerate(nums):
            zeros += x == 0
            while zeros > k:
                zeros -= nums[left] == 0
                left += 1
            best = max(best, right - left + 1)
        return best`,
"O(n) time · O(1) auxiliary space",
"[0, 1, 1, 0, 1] with one flip gives 4. All zeroes with k = 0 gives 0.",
"Suppose flipping each zero has a different nonnegative cost. What replaces the counter?")

function distinct(id,title,slug,string) {
problem(id,title,slug,
string?"Find the longest contiguous substring that uses at most two distinct characters.":"Starting at any tree, collect a contiguous run of fruit using two baskets, each dedicated to one type.",
"Which property of the interval determines whether it fits?",
"Track frequencies so you know when a type disappears completely.",
"While the map contains more than two keys, remove one item from the left. Delete its key at zero.",
"A set alone cannot tell whether the outgoing type still occurs elsewhere in the window. Counts solve that problem. Once a third type appears, extending the interval cannot remove it. Shrinking to the earliest feasible start therefore gives the longest valid interval ending here.",
`class Solution:
    def ${string?"lengthOfLongestSubstringTwoDistinct(self, s: str)":"totalFruit(self, fruits: list[int])"} -> int:
        counts = {}
        left = best = 0
        for right, x in enumerate(${string?"s":"fruits"}):
            counts[x] = counts.get(x, 0) + 1
            while len(counts) > 2:
                old = ${string?"s":"fruits"}[left]
                counts[old] -= 1
                if counts[old] == 0:
                    del counts[old]
                left += 1
            best = max(best, right - left + 1)
        return best`,
"O(n) expected time · O(1) space for at most three active keys",
string?"'abaccc' gives 4 from 'accc'. A single letter gives 1.":"[1, 2, 1, 3, 3, 3] gives 4. The second 1 survives the first removal.",
"How would you count all valid intervals instead of finding the longest?")
}
distinct(904,"Fruit Into Baskets","fruit-into-baskets",false)
distinct(159,"Longest Substring with At Most Two Distinct Characters","longest-substring-with-at-most-two-distinct-characters",true)

problem(424,"Longest Repeating Character Replacement","longest-repeating-character-replacement",
"Use at most k edits to make the longest possible contiguous block of uppercase characters identical.",
"Which target character would require the fewest edits?",
"Keep the most frequent letter. The cost is window length minus its frequency.",
"Recompute the maximum frequency while shrinking. The alphabet has only 26 letters.",
"Testing every possible edited string explodes. For a fixed window, keeping its most frequent letter minimizes edits. Adding one letter raises the maximum frequency by at most one, so the edit cost never decreases on expansion. Discard an invalid start safely. Recomputing the maximum keeps the invariant exact.",
`class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        counts = {}
        best = left = 0
        for right, ch in enumerate(s):
            counts[ch] = counts.get(ch, 0) + 1
            while right - left + 1 - max(counts.values()) > k:
                counts[s[left]] -= 1
                left += 1
            best = max(best, right - left + 1)
        return best`,
"O(26n) time · O(26) space, both with a fixed uppercase alphabet",
"'AABABBA', k = 1 gives 4. With no edits, 'ABBA' gives 2.",
"Can a historical maximum give the right length even when the current window is invalid?")

const four = "((1, 0), (-1, 0), (0, 1), (0, -1))"
const queue = "from collections import deque\n\nclass Solution:\n"
problem(733,"Flood Fill","flood-fill",
"Recolor all pixels connected to a starting pixel by horizontal or vertical steps through its original color.",
"Would recoloring every matching pixel also change disconnected patches?",
"Discover only matching neighbors of already discovered pixels. Recoloring can mark a visit.",
"Return early for equal colors. Recolor the starting pixel, then enqueue each matching neighbor just once.",
"A global color replacement crosses gaps. Starting from the seed ensures every changed cell has a valid path. Each matching neighbor is recolored before queueing, so it can never be discovered twice. Induction along a path shows every reachable pixel is found.",
queue+`    def floodFill(self, image: list[list[int]], sr: int, sc: int,
                  color: int) -> list[list[int]]:
        old = image[sr][sc]
        if old == color:
            return image
        rows, cols = len(image), len(image[0])
        q = deque([(sr, sc)])
        image[sr][sc] = color
        while q:
            r, c = q.popleft()
            for dr, dc in ${four}:
                a, b = r + dr, c + dc
                if 0 <= a < rows and 0 <= b < cols and image[a][b] == old:
                    image[a][b] = color
                    q.append((a, b))
        return image`,
"O(RC) time · O(RC) queue space in the worst case · mutates image",
"From (0, 0), recoloring [[1, 0], [0, 1]] with 7 leaves the bottom-right 1 intact.",
"What extra memory would preserve the original image?")

function component(area){
const grid=area?'list[list[int]]':'list[list[str]]', land=area?'1':'"1"', water=area?'0':'"0"'
problem(area?695:200,area?"Max Area of Island":"Number of Islands",area?"max-area-of-island":"number-of-islands",
area?"Measure the largest group of land cells joined by shared edges.":"Count the edge-connected groups of land in a grid of string digits.",
"How can you prevent a later scan from starting again inside a known island?",
area?"Count one unit per dequeue. Restart the area counter at each new island.":"Each unvisited land seed starts exactly one new island.",
"Scan row by row. Sink land on discovery and exhaust its queue before scanning further.",
"Counting individual land cells loses the component boundaries. A search from one seed reaches precisely its connected component. Marking on discovery prevents repeated work. "+(area?"Each dequeue contributes one distinct cell, so the largest completed count is the answer.":"Every island supplies one seed, even when it touches another diagonally."),
queue+`    def ${area?"maxAreaOfIsland":"numIslands"}(self, grid: ${grid}) -> int:
        rows, cols = len(grid), len(grid[0])
        answer = 0
        for i in range(rows):
            for j in range(cols):
                if grid[i][j] != ${land}:
                    continue
                ${area?"size = 0":"answer += 1"}
                grid[i][j] = ${water}
                q = deque([(i, j)])
                while q:
                    r, c = q.popleft()${area?"\n                    size += 1":""}
                    for dr, dc in ${four}:
                        a, b = r + dr, c + dc
                        if 0 <= a < rows and 0 <= b < cols and grid[a][b] == ${land}:
                            grid[a][b] = ${water}
                            q.append((a, b))${area?"\n                answer = max(answer, size)":""}
        return answer`,
"O(RC) time · O(RC) worst-case queue space · mutates grid",
area?"[[1, 1, 0], [0, 0, 1]] has maximum area 2. All water gives 0.":"Rows '110' and '001' represent two islands. Diagonals do not connect.",
area?"How could each BFS also compute the shoreline length?":"Which neighbor offsets would connect diagonal land?")
}
component(false)
component(true)

problem(994,"Rotting Oranges","rotting-oranges",
"Find the minutes until every fresh orange has been reached by rot spreading one edge per minute. Detect impossible cases.",
"Starting a separate search for each rotten orange repeats work. How can they share a clock?",
"Enqueue all initially rotten cells at time zero. Keep a count of remaining fresh cells.",
"Process exactly the current queue length per minute. Stop when no fresh fruit or no frontier remains.",
"Finishing one source before the next gives an incorrect clock. All sources act simultaneously, so freeze each frontier before discovering the next. A fresh orange changes at its earliest reachable minute. If the queue empties with fresh oranges left, no path can reach them.",
queue+`    def orangesRotting(self, grid: list[list[int]]) -> int:
        rows, cols = len(grid), len(grid[0])
        q = deque()
        minutes = fresh = 0
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] == 2:
                    q.append((r, c))
                elif grid[r][c] == 1:
                    fresh += 1
        while q and fresh:
            minutes += 1
            for _ in range(len(q)):
                r, c = q.popleft()
                for dr, dc in ${four}:
                    a, b = r + dr, c + dc
                    if 0 <= a < rows and 0 <= b < cols and grid[a][b] == 1:
                        grid[a][b] = 2
                        fresh -= 1
                        q.append((a, b))
        return minutes if fresh == 0 else -1`,
"O(RC) time · O(RC) queue space · mutates grid",
"[[2, 1, 1, 2]] needs one minute. [[2, 0, 1]] gives −1. With no fresh fruit return 0.",
"What would change if each cell took a different amount of time to infect?")

function nearest(gates){
const a=gates?'rooms':'mat'
problem(gates?286:542,gates?"Walls and Gates":"01 Matrix",gates?"walls-and-gates":"01-matrix",
gates?"Write the distance to the nearest gate in each empty room. Keep walls and unreachable rooms unchanged.":"Return each cell’s distance to its closest zero using four-directional movement.",
"Can you reverse the direction of the search?",
"Put every zero in the queue before exploring any neighbor.",
gates?"Only enter a room holding 2³¹ − 1. Write its distance before enqueueing.":"Mark ones as −1 before starting. Assign parent distance plus one at discovery.",
"Searching from every cell repeats entire paths. Distance along an undirected path is symmetric. With every zero in layer zero, the queue processes distances in increasing order. The first discovery of a cell therefore gives its distance to the nearest source. "+(gates?"The empty-room check skips walls, gates and visited rooms.":"Using a sentinel separates unseen cells from valid distances."),
queue+`    def ${gates?"wallsAndGates":"updateMatrix"}(self, ${a}: list[list[int]]) -> ${gates?"None":"list[list[int]]"}:
        rows, cols = len(${a}), len(${a}[0])
        q = deque()
        for r in range(rows):
            for c in range(cols):
                if ${a}[r][c] == 0:
                    q.append((r, c))${gates?"":"\n                else:\n                    mat[r][c] = -1"}
        while q:
            r, c = q.popleft()
            for dr, dc in ${four}:
                i, j = r + dr, c + dc
                if 0 <= i < rows and 0 <= j < cols and ${a}[i][j] == ${gates?"2**31 - 1":"-1"}:
                    ${a}[i][j] = ${a}[r][c] + 1
                    q.append((i, j))${gates?"":"\n        return mat"}`,
"O(RC) time · O(RC) queue space · updates the input in place",
gates?"[0, INF, −1, INF] becomes [0, 1, −1, INF].":"[0, 1, 1, 1, 0] becomes [0, 1, 2, 1, 0].",
"How could you also return the coordinates of a closest source?")
}
nearest(false)
nearest(true)
problem(1091,"Shortest Path in Binary Matrix","shortest-path-in-binary-matrix",
"Count cells along a shortest clear path from the top-left to the bottom-right. Diagonal moves are allowed.",
"Are you minimizing cells visited or moves made?",
"Start the first clear cell at distance one. Check all eight directions.",
"Mark a zero as visited on enqueue. Return the distance when the destination leaves the queue.",
"A depth-first search can find a long route first. BFS orders candidates by number of moves, and adding one counts the starting cell. Once the goal is dequeued, no shorter path remains. Exhausting the queue proves it is unreachable.",
queue+`    def shortestPathBinaryMatrix(self, grid: list[list[int]]) -> int:
        n = len(grid)
        if grid[0][0] or grid[-1][-1]:
            return -1
        grid[0][0] = 1
        q = deque([(0, 0, 1)])
        while q:
            r, c, length = q.popleft()
            if r == c == n - 1:
                return length
            for a in range(max(0, r - 1), min(n, r + 2)):
                for b in range(max(0, c - 1), min(n, c + 2)):
                    if grid[a][b] == 0:
                        grid[a][b] = 1
                        q.append((a, b, length + 1))
        return -1`,
"O(n²) time · O(n²) worst-case queue space · mutates grid",
"[[0]] gives 1. [[0, 1], [1, 0]] gives 2 using the diagonal.",
"How can parent pointers recover an actual shortest path?")


problem(1863,"Sum of All Subset XOR Totals","sum-of-all-subset-xor-totals",
"Add up the XOR values of all subsets. Equal values at different positions represent separate choices.",
"At one index, how many choices do you have?",
"Pass the running XOR to the next level. Sum the values at the leaves.",
"Branch into visit(i + 1, value) and visit(i + 1, value ^ nums[i]).",
"Building a list for each subset wastes space. Keep only the accumulated XOR. The two branches partition all subsets by whether index i is present. At the end each subset contributes its value exactly once, including zero for the empty set.",
`class Solution:
    def subsetXORSum(self, nums: list[int]) -> int:
        def visit(i, value):
            if i == len(nums):
                return value
            skip = visit(i + 1, value)
            take = visit(i + 1, value ^ nums[i])
            return skip + take

        return visit(0, 0)`,
"O(2ⁿ) time · O(n) stack space",
"[2, 2] contributes 0 + 2 + 2 + 0 = 4.",
"Pair subsets by toggling one index carrying a particular bit. How often is that bit set?")

problem(416,"Partition Equal Subset Sum","partition-equal-subset-sum",
"Can you split all numbers between two groups with the same total?",
"What must the sum of each group be? When is that impossible?",
"One group uniquely determines its complement. Store which sums are reachable.",
"Seed reachable[0]. For each x update totals from half down through x.",
"Enumerating partitions takes exponential time. For even total S it suffices to find any subset of sum S/2. Skipping x preserves the old Boolean. Taking x uses the previous row at s − x. Descending order preserves that source until it is read.",
`class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        total = sum(nums)
        if total % 2:
            return False
        half = total // 2
        reachable = [True] + [False] * half
        for x in nums:
            for s in range(half, x - 1, -1):
                reachable[s] |= reachable[s - x]
        return reachable[half]`,
"O(nS) time · O(S) space for total S",
"[1, 5, 11, 5] works. [2, 6] fails because 2 cannot be used twice.",
"How could you recover the actual elements in one group?")

problem(494,"Target Sum","target-sum",
"Count assignments of plus and minus signs that produce the target total.",
"Let P and N be the sums given positive and negative signs. Write two equations.",
"P + N = S and P − N = target. Count subsets summing to (S + target)/2.",
"Reject out-of-range or odd combinations. Seed ways[0] = 1 and add ways[s − x] downward.",
"Sign enumeration doubles at each element. Choosing the positive indices fixes every sign. The equations give the required sum, and the count of subsets is the sum of disjoint skip and take counts. Zero doubles each count because the two signs are still different assignments.",
`class Solution:
    def findTargetSumWays(self, nums: list[int], target: int) -> int:
        total = sum(nums)
        if abs(target) > total or (total + target) % 2:
            return 0
        goal = (total + target) // 2
        ways = [1] + [0] * goal
        for x in nums:
            for s in range(goal, x - 1, -1):
                ways[s] += ways[s - x]
        return ways[goal]`,
"O(n(S + 1)) time · O(S + 1) space for total S",
"[0, 0, 1] with target −1 gives 4. A target larger than the sum gives 0.",
"How would you count signed sums directly if negative inputs were allowed?")

problem(1049,"Last Stone Weight II","last-stone-weight-ii",
"Choose pairs to smash, keeping their absolute difference. Minimize the final weight.",
"Expand a sequence of absolute differences. Which signs can original weights acquire?",
"Each result is a difference of group sums. Seek a subset as close to half the total as possible.",
"Find the largest reachable s ≤ S/2 and return S − 2s.",
"Every smash yields a signed sum of the original weights, so the best partition difference is a lower bound. Take an optimal partition and smash across its two sides, returning the remainder to the heavier stone’s side. This preserves the difference. When one side empties, further smashes cannot increase the weight, and the lower bound prevents a smaller result. Thus the bound is attainable.",
`class Solution:
    def lastStoneWeightII(self, stones: list[int]) -> int:
        total = sum(stones)
        half = total // 2
        dp = [True] + [False] * half
        for x in stones:
            for s in range(half, x - 1, -1):
                dp[s] |= dp[s - x]
        best = max(s for s in range(half + 1) if dp[s])
        return total - 2 * best`,
"O(nS) time · O(S) space for total S",
"[2, 7, 4, 1, 8, 1] has total 23. A side of 11 leaves 1.",
"Find a counterexample to always smashing the two largest stones.")

problem(474,"Ones and Zeroes","ones-and-zeroes",
"Select as many binary strings as possible under separate zero and one budgets.",
"Can a single length tell you whether a string fits?",
"Use two remaining capacities. Each cell stores a maximum count under both limits.",
"Count z and o for the string. Decrease both budget loops and try 1 + dp[i − z][j − o].",
"Picking the shortest strings can exhaust one resource. For each pair of capacities, the optimum either skips this string or pays both costs and adds one to the previous optimum. Both loops descend so a string containing only one symbol cannot be used twice.",
`class Solution:
    def findMaxForm(self, strs: list[str], m: int, n: int) -> int:
        dp = [[0] * (n + 1) for _ in range(m + 1)]
        for word in strs:
            z = word.count("0")
            o = len(word) - z
            for i in range(m, z - 1, -1):
                for j in range(n, o - 1, -1):
                    dp[i][j] = max(dp[i][j], 1 + dp[i - z][j - o])
        return dp[m][n]`,
"O(L + k(m + 1)(n + 1)) time for k strings of total length L · O((m + 1)(n + 1)) space",
"['10', '0', '1'] with budgets (1, 1) gives 2 by selecting the two singletons.",
"Why would [[0] * (n + 1)] * (m + 1) corrupt the table?")

problem(2915,"Length of the Longest Subsequence That Sums to Target","length-of-the-longest-subsequence-that-sums-to-target",
"Maximize how many elements you keep while reaching exactly the requested sum. Return −1 when impossible.",
"Is a Boolean enough when two subsequences reach the same sum?",
"Store the longest reachable length for each exact total. Reserve −1 for unreachable totals.",
"Set dp[0] = 0. Descend and extend a predecessor only when its length is nonnegative.",
"Every subset of indices in increasing order is a subsequence. For a fixed total and processed prefix, a longer solution dominates a shorter one because both have the same future options. Descending order prevents reuse, and the guard avoids creating fake paths from an unreachable state.",
`class Solution:
    def lengthOfLongestSubsequence(self, nums: list[int], target: int) -> int:
        dp = [0] + [-1] * target
        for x in nums:
            for s in range(target, x - 1, -1):
                if dp[s - x] >= 0:
                    dp[s] = max(dp[s], dp[s - x] + 1)
        return dp[target]`,
"O(nT) time · O(T) space for positive target T",
"[1, 2, 3, 4] and target 6 gives 3 from [1, 2, 3]. [3] and target 6 gives −1.",
"What would change if you wanted the fewest elements instead?")
// The first prompt is visible before hints. The discussion stays inside the solution.
const interviews = {
  219: ["In [8, 1, 8, 8] with k = 1, which equal pair is the first witness? Trace an approach that keeps only the first position.",
    "Keep a set of the preceding k values. Test for a match before inserting the new value, then expire the value at index i − k if i ≥ k. Returning immediately on a match guarantees the live set had no duplicates. The set holds at most k + 1 entries during an update."],
  3: ["On ‘tmmzuxt’, which earlier t is still relevant at the final index? Can you find a solution that never removes from a set?",
    "On each strict improvement store (left, right + 1). The second endpoint is exclusive so a single final slice recovers the substring. Using ≥ instead of > selects the last tied maximum."],
  209: ["Try target 6 on [2, 2, 2, 6]. How many answers become possible at the last element alone?",
    "For [1, −1, 6], target 6, dropping 1 leaves only 5. Removing −1 increases that sum to 6. The positive-only loop stops too early. A deque of candidate prefixes handles signed values."],
  1004: ["For [1, 0, 1, 0, 1] with k = 1, do you gain anything by deciding upfront which zero to flip?",
    "Treat each zero’s flip cost as its contribution to a running sum. Subtract that cost on exit. With nonnegative prices an over-budget start stays over budget on extension, so the same proof works."],
  904: ["Why might deleting the first tree in [4, 5, 4, 6] fail to free a basket?",
    "Add right − left + 1 at each repaired end. For [4, 5, 4, 6] the contributions are 1, 2, 3 and 2. Each interval has exactly one right endpoint, so the total is 8."],
  159: ["How many characters must leave ‘abac’ before the suffix uses only two distinct letters?",
    "All starts from left through right are valid. Sum right − left + 1 after repair. For ‘abac’ this gives 1 + 2 + 3 + 2 = 8."],
  424: ["If you could keep all copies of only one letter in ‘BAAAB’, how many positions must change? Can extending the window ever reduce that number?",
    "A faster length-only variant keeps a historical peak count H. After adding one letter, increment left once if width − H > k. Width never falls, so this rule tests growth by one. A stale H can leave an invalid current interval, but H never underestimates the current maximum, so a rejected start really cannot improve the record. When H first rises, the new window is valid because length and peak each grew by one. Until width reaches H + k, every extension of that witness still works. After a shrink at that limit, width cannot grow again until H rises. Thus every new record has a real witness. On AABABBA with k = 1, AABA witnesses length 4 even when the later ABAB needs two edits. Keep the exact test when you need a valid current window."],
  733: ["How does a fill behave if the new color is identical to the old one? Test a two-pixel patch.",
    "Copy each row with [row[:] for row in image] and perform the same search on the copy. A shallow copy of the outer list would still share pixel rows. Budget O(RC) additional space for the output."],
  200: ["On two diagonally touching squares, what counts as one island? What tells you it is time to start a new traversal?",
    "Add the four offsets (±1, ±1) to the four edge moves. This joins diagonally touching components. The number of neighbor checks per cell stays bounded by eight."],
  695: ["Construct a grid where the first island is smaller than the last. Which variable should restart at each new seed?",
    "For each land cell, count the four sides adjacent to water or outside the board. Keep visited land distinguishable from water, for example by marking it 2. Otherwise an internal edge can look like a coast."],
  994: ["Trace [2, 1, 1, 1, 2] one minute at a time. Can the center change in minute one?",
    "Unequal nonnegative infection delays call for a priority queue seeded with every rotten orange at time zero. Update a cell if a smaller arrival time is found. The last finite arrival among fresh cells gives the duration, unless some are unreachable."],
  542: ["For [0, 1, 1, 1, 0], which direction would you run a search to share work between cells?",
    "Initialize each source’s owner with its own coordinates. Copy the parent’s owner at first discovery. Two sources can tie, so define the initial queue order if the problem requires a deterministic winner."],
  286: ["Can a room stay empty even when a gate exists somewhere in the building? Sketch the smallest such corridor.",
    "Propagate an owner coordinate with each discovery. A wall or an isolated empty room gets no owner. If two gates tie, accept the first or order the sources to meet a stated tie-break rule."],
  1091: ["On a 2 × 2 board with only diagonal cells open, count moves and then count cells. Which quantity is requested?",
    "Record the predecessor on first enqueue. Walk backward from the goal to the start and reverse this sequence. The number of returned cells equals the answer. On a blocked board return no path."],
  1863: ["Label the two copies in [2, 2] with their positions. How many subsets have XOR 2?",
    "For a bit present in at least one number, toggle one fixed index carrying it. This pairs subsets with opposite values of that bit, so exactly half contain it in their XOR. For n ≥ 1, multiply the bitwise OR of all numbers by 2 to the power n − 1."],
  416: ["If the first group totals 8 and all items total 16, what still needs to be checked about the second group?",
    "Keep every prefix row. Start at half the total and walk upward. If the preceding row can still reach the current sum, skip the item. Otherwise take it, subtract its value and continue. Indices left out form the second group."],
  494: ["List the different sign assignments for [0, 1] with target 1. What would a set of reachable sums forget?",
    "Keep a dictionary mapping signed totals to counts, seeded with {0: 1}. For each value x, create a fresh dictionary and add the old count to both s + x and s − x. If the keys coincide, add twice. Negative values need no special indexing."],
  1049: ["Can you trace the signs of the original weights inside the expression |(8 − 3) − 4|? Which smaller problem does that suggest?",
    "For [8, 7, 6, 5, 4], smashing the largest repeatedly leaves 2. Instead smash 8 with 6 and 7 with 5, leaving 2, 2 and 4. Smash 4 with 2 and then 2 with 2 to leave zero."],
  474: ["Could (2 zeroes, 0 ones) and (0 zeroes, 2 ones) always accept the same next string?",
    "List multiplication repeats the same inner row object. Writing dp[1][1] also changes dp[0][1], inventing capacity. A comprehension creates a separate row for every budget."],
  2915: ["For [1, 2, 3] with target 3, why does the first successful subset fail to settle the question?",
    "Use infinity for unreachable totals and zero for the empty sum. Combine the old answer and one plus the predecessor with min. Still descend for single use. Convert an infinite result to −1."]
}

problem(217,"Contains Duplicate","contains-duplicate",
"Return True if any integer appears at least twice. Otherwise return False.",
"In a scan of all earlier positions, which question do you ask repeatedly?",
"Only whether a value has appeared matters. Its positions and multiplicity are unnecessary.",
"Test x in seen before seen.add(x). Return immediately on the first hit.",
"A scan of every pair can compare each value with all its predecessors. Keep exactly the distinct values in the processed prefix instead. Initially that set is empty. A hit proves that a different position already holds x. On a miss, inserting x restores the invariant. If we reach the end without a hit there is no duplicate. Comparing len(nums) with len(set(nums)) also works, but builds the entire set even if the first two numbers agree.",
`class Solution:
    def containsDuplicate(self, nums: list[int]) -> bool:
        seen = set()
        for x in nums:
            if x in seen:
                return True
            seen.add(x)
        return False`,
"At most n membership checks and n insertions. A single check or insertion can probe several slots when keys collide. Expected O(n) time and O(u) space for u distinct integers. Sorting a copy takes O(n log n) time and O(n) additional space, then equal neighbors expose duplicates.",
"[−4] is False. [−4, 0, −4] is True. Which test catches inserting before probing?",
"If duplicates must be at most k positions apart, which fact does this set lose?")

problem(1,"Two Sum","two-sum",
"Return the original indices of two distinct entries whose sum is target, in either order. Exactly one solution exists.",
"For a fixed right endpoint, what question does the inner loop keep asking?",
"Solve x + y = target for the missing value. The output needs a position, so membership alone falls short.",
"Look up target − x among earlier values. Return its saved index with j on a hit. Otherwise assign last[x] = j.",
"Try each position as the later partner. Before j, last stores a real previous index for each value seen so far. A hit certifies both the sum and distinctness. Every solution has a later index where its earlier value is present. Overwriting older indices is safe when any witness suffices. Use membership because index 0 is a valid answer but false in a truth test. Sorting (value, index) pairs and moving two pointers preserves indices at a sorting cost.",
`class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        last = {}
        for j, x in enumerate(nums):
            need = target - x
            if need in last:
                return [last[need], j]
            last[x] = j
        return []`,
"One membership check per position, then one retrieval on a hit or one assignment on a miss. For [3, 3] at 6, first check and store index 0, then check and retrieve 0. Each operation can probe several slots. Expected O(n) time and O(u) extra space for u distinct values. The fallback handles a missing solution outside the stated contract.",
"[3, 3] at 6 returns [0, 1]. [3, 2, 4] at 6 must skip a tempting self-match at 0 and return [1, 2].",
"What if several solutions exist and you need all index pairs?")

problem(49,"Group Anagrams","group-anagrams",
"Partition lowercase English words into groups of rearrangements. Keep duplicate occurrences. Group order and order within a group are unrestricted.",
"Comparing a new word with one representative of every group repeats what work?",
"Give each word a key that preserves every letter count and ignores letter order.",
"Zero 26 counts per word, increment by character offset and use tuple(counts) as a key. Append the original word to its list.",
"Put each word directly in the group identified by its counts. A permutation changes no count. Conversely, equal vectors provide exactly enough copies of every letter to rearrange one word into the other. Thus no group splits or merges incorrectly. defaultdict(list) creates a separate list on the first missing subscript. Append once per occurrence. The simpler key ''.join(sorted(word)) avoids a fixed alphabet and costs O(k log k) sorting work for length k ≥ 2.",
`from collections import defaultdict

class Solution:
    def groupAnagrams(self, strs: list[str]) -> list[list[str]]:
        groups = defaultdict(list)
        for word in strs:
            counts = [0] * 26
            for ch in word:
                counts[ord(ch) - ord("a")] += 1
            groups[tuple(counts)].append(word)
        return list(groups.values())`,
"For n words with L total characters and alphabet size σ = 26, expect O(L + nσ) time. Zeroing, freezing, hashing and comparing a key each cost up to O(σ). Retain O(gσ) key slots for g groups, plus O(n) references for the grouped output and one temporary vector.",
"Try [“”, “aab”, “aba”, “abb”, “”]. Expect three groups, including both empty strings together. A set of letters merges two different groups.",
"How would you group arbitrary Unicode strings by exact code point counts without a huge vector?")

problem(36,"Valid Sudoku","valid-sudoku",
"Check only the filled cells of a 9 × 9 board. A digit 1–9 may occur at most once per row, column and aligned 3 × 3 box. Dots are empty. You need not find a completion.",
"Which three scans would each new digit trigger in a direct validator?",
"A conflict repeats a fact about a digit in a particular unit. Separate the kinds of units.",
"Skip dots. Form tagged tuples for row r, column c and box (r // 3, c // 3), each including the digit. Reject a repeated tuple.",
"Save exactly the constraints claimed by earlier cells. Integer division by 3 maps rows 0–2 to band 0, 3–5 to band 1 and 6–8 to band 2. The same rule gives the column band. Two distinct cells violate a rule exactly when they claim the same tagged tuple. Whichever comes second detects it. Tags prevent a row number from colliding logically with a column number. Separate sets per unit work too.",
`class Solution:
    def isValidSudoku(self, board: list[list[str]]) -> bool:
        seen = set()
        for r, row in enumerate(board):
            for c, digit in enumerate(row):
                if digit == ".":
                    continue
                for key in (("row", r, digit),
                            ("col", c, digit),
                            ("box", r // 3, c // 3, digit)):
                    if key in seen:
                        return False
                    seen.add(key)
        return True`,
"Visit 81 cells and store at most three keys per cell. Both bounds are constant on this fixed board. For a generalized side length s with square boxes, expected O(s²) time and O(s²) space for small symbols.",
"On an otherwise empty board, 7 at (0, 0) and (1, 1) violates only a box. Move the second 7 to (3, 3) and the board passes. A lone digit at (0, 0) tests whether you forgot the tags.",
"Can you trade some arithmetic for less storage when the digit range is fixed?")

problem(128,"Longest Consecutive Sequence","longest-consecutive-sequence",
"Return the largest number of consecutive integer values present, regardless of input order. Duplicates add no length. Aim for linear time.",
"On a long consecutive run, how much work repeats when you start from every member?",
"A maximal run has a unique smallest value. Look for an absent neighbor to identify it.",
"Iterate a set of the values. Skip x when x − 1 is present. Otherwise advance y from x until absent and measure y − x.",
"Sorting and skipping duplicates groups neighbors but costs O(n log n). A set can test neighbors directly. Every value lies in exactly one maximal chain of integers. Only the first lacks a predecessor, so we walk each chain exactly once. At the first missing y, all values from x through y − 1 were present and the length is y − x. Iterating the original list could repeat a long walk once per copy of its minimum.",
`class Solution:
    def longestConsecutive(self, nums: list[int]) -> int:
        values = set(nums)
        best = 0
        for x in values:
            if x - 1 in values:
                continue
            y = x
            while y in values:
                y += 1
            best = max(best, y - x)
        return best`,
"n insertions, u predecessor checks, u successful walk membership checks and at most u failed ones for u distinct values. Expected O(n) time and O(u) space.",
"[] gives 0. [−1, −1, 0, 1, 4] gives 3. Repeat −1 many times and extend the run to stress a loop over the wrong collection.",
"Return the endpoints as well, choosing the smallest start on ties. What do you save?")

problem(454,"4Sum II","4sum-ii",
"Four integer arrays of equal length n ≤ 200 represent independent choices. Count index quadruples, one index per array, whose four values sum to zero.",
"Fix one choice from each of the last two arrays. What costly search do you repeat?",
"Group choices from the first two arrays by sum. Distinct index pairs can produce the same sum.",
"Count every a + b in a Counter. For each c, d add the stored count at −(c + d).",
"At n = 200 a direct enumeration visits 1,600,000,000 quadruples. Split one quadruple into two pairs. Each right pair needs exactly one left sum. Every stored left occurrence contributes a distinct valid quadruple on a match. Every valid quadruple has exactly one such decomposition, so none are missed or counted twice. The arrays are independent, which allows us to build the entire left table before querying. A generator feeds Counter without first allocating a list of sums.",
`from collections import Counter

class Solution:
    def fourSumCount(self, nums1: list[int], nums2: list[int],
                     nums3: list[int], nums4: list[int]) -> int:
        freq = Counter(a + b for a in nums1 for b in nums2)
        return sum(freq[-(c + d)] for c in nums3 for d in nums4)`,
"n² left updates and n² right lookups give expected O(n²) time. Retain O(u) distinct left sums, at most n². A missing Counter subscript returns zero without adding a key. Sorting both pair-sum lists and merging equal runs would cost O(n² log n) time and O(n²) space.",
"Four copies of [0, 0] as the four arrays give 16 choices. A set of left sums would count only four. Four arrays [1] give zero.",
"What if you cannot afford a table of pair sums?")

problems[49].variant={
  prompt:"Every label now comes from a numbered batch. Rearrangements belong together only within the same batch. Give the smallest pair that the original word key would wrongly merge, then design a replacement. What if batch IDs are for display only?",
  label:"Check your grouping rule",
  check:"Even (7, empty word) and (8, empty word) must separate under the new rule. Use (batch, word_key) so equality enforces both conditions. If batches are only metadata, exclude them from the key and append the original records to preserve them."
}

problems[1].variant={
  label:"Check the index pairs",
  prompt:"Now drop the unique-solution promise. For [3, 3, 3] at target 6, list every valid index pair i &lt; j. Design a one-pass solution for arbitrary integers. Price the work and separate working memory from the cost of collecting the results.",
  check:"Expect (0, 1), (0, 2) and (1, 2). One saved index per value would miss (0, 2) or (1, 2). Check your bounds against the interview follow-up after solving."
}

Object.assign(interviews,{
  217:["When is the earliest moment you can stop? What would you have to see to certify a negative answer?",
    "You need the nearest previous position. Save last[x], compare j − last[x] with k before updating and replace it with j. If that copy is too far away, every older one is too. See <a href='#m01-l05/3/219'>Contains Duplicate II</a>."],
  1:["Trace a single 3 with target 6 before the rest of the input arrives. What would count as evidence for a legal answer?",
    "Keep a list of prior positions per value. Emit (i, j) for each i under target − x before appending j under x. Expect O(n + P) time and O(n) working space plus O(P) if collecting P pairs. For counts alone keep frequencies."],
  49:["For [“tea”, “ate”, “tea”, “tat”], draw the groups. How will you turn pairwise equivalence into a grouping operation that keeps both copies of “tea”? Give a pair that uses the same letters yet belongs in different groups.",
    "Use ''.join(sorted(word)) as a code point key. Alternatively use frozenset(Counter(word).items()) to preserve counts without imposing order. For k characters and d distinct points, expect O(k + d) work and O(d) space for the sparse key. Agree on normalization first if different spellings of the same visible text should match."],
  36:["Can two equal digits in different rows and different columns still conflict? Sketch two examples with opposite answers.",
    "Give each unit a nine-bit integer. For digit d, test mask &amp; (1 &lt;&lt; (d − 1)) and reject a set bit. Then set it with bitwise OR. This stores 27 small masks instead of many tuple objects."],
  128:["What is the answer for [2, 4, 3, 2]? If you can test for either neighbor, which values warrant a full walk? Which repeated work might still give the right answer but exceed the time limit?",
    "When a walk of length y − x sets a record, store (x, y − 1). Also replace on an equal length with smaller x because set iteration is unordered. Return None for an empty input. This takes constant additional space."],
  454:["How many answers come from four arrays of two zeros each? Which choices must stay distinguishable?",
    "Count the fourth array by value. For every triple from the first three arrays add the frequency of the negated sum. This raises expected time to O(n³) and lowers extra space to O(n). For unequal lengths compare the products of the array sizes before choosing a split."]
})

problem(125,"Valid Palindrome","valid-palindrome",
"Ignore non-alphanumeric characters and case. Does the remaining sequence read the same in both directions? Input is printable ASCII. Try it without allocating a cleaned copy.",
"Which comparisons would survive if you erased punctuation first?",
"The first and last remaining letters or digits must correspond. Look for each from its own end.",
"While left &lt; right, skip one ignored character if present. Otherwise reject unequal lowercase endpoints or move both inward.",
"Building a normalized string and comparing it with its reverse is a good reference. Simulate those comparisons on the source. Outside [left, right] every retained character already has an equal partner. Skipping punctuation changes no required pair. A mismatch is final because neither retained character can be skipped. A match leaves the same question on the interior. At most one character survives and needs no partner. The elif chain takes one safe action per iteration, even on punctuation alone.",
`class Solution:
    def isPalindrome(self, s: str) -> bool:
        left, right = 0, len(s) - 1
        while left < right:
            if not s[left].isalnum():
                left += 1
            elif not s[right].isalnum():
                right -= 1
            elif s[left].lower() != s[right].lower():
                return False
            else:
                left += 1
                right -= 1
        return True`,
"At least one index moves per successful iteration. O(n) time and O(1) extra space for single ASCII characters. Cleaning and reversing allocate O(n) space.",
"“ . ” passes with no retained characters. “A!a” passes. “0P” fails because the digit counts.",
"What if you may also delete one alphanumeric character?")

problem(167,"Two Sum II - Input Array Is Sorted","two-sum-ii-input-array-is-sorted",
"One pair of distinct entries in a nondecreasing integer array sums to the target. Return their two one-based positions in increasing order using constant extra space.",
"Suppose you looked for a partner separately for each number. What repeats across those searches?",
"One corner of the candidate table is the maximum in its row and the minimum in its column.",
"Compare the outer sum with target. Advance left if low, decrease right if high, otherwise return both indices plus one.",
"A complement table spends linear space. A separate binary search per row costs O(n log n) time. Instead, keep all possible answers between the pointers. A low sum rules out the entire remaining left row because every other partner is no larger. A high sum rules out the right column by the reverse inequality. Thus each miss shrinks the search without losing a witness. A hit uses distinct positions by the guard. Translate indices only at the return. The final empty list handles inputs outside the existence promise.",
`class Solution:
    def twoSum(self, numbers: list[int], target: int) -> list[int]:
        left, right = 0, len(numbers) - 1
        while left < right:
            s = numbers[left] + numbers[right]
            if s < target:
                left += 1
            elif s > target:
                right -= 1
            else:
                return [left + 1, right + 1]
        return []`,
"Each miss decreases right − left by one. At most n − 1 sums, O(n) time and O(1) extra space.",
"[−3, −1, 2, 6] with target 1 gives [2, 3]. [3, 3] with target 6 gives [1, 2].",
"If several answers are possible, how would you return the lexicographically smallest pair of positions?")

problem(11,"Container With Most Water","container-with-most-water",
"At index i stands a vertical line of nonnegative height h[i]. Pick i &lt; j maximizing (j − i) × min(h[i], h[j]). Return the area. There are at least two lines.",
"Try the tallest two lines on [4, 5, 1, 4]. Which part of the score does this choice ignore?",
"Start with maximum width. Hold the shorter endpoint fixed. Can a narrower pair ever regain the lost area?",
"Record the current area first. Discard the shorter endpoint, or either on a tie. Continue until the pointers meet.",
"Sorting changes the widths. Begin with the widest pair instead. If h[left] ≤ h[right], every interior partner j gives area at most (j − left) × h[left], bounded by the area just scored because width shrinks and heights are nonnegative. The right endpoint has the symmetric argument when shorter. On ties either proof works. After each move every discarded pair scores at most best. None remain at termination. Moving the taller end can fail on [1, 5, 5], losing area 5 after scoring only 2.",
`class Solution:
    def maxArea(self, height: list[int]) -> int:
        left, right = 0, len(height) - 1
        best = 0
        while left < right:
            h = min(height[left], height[right])
            best = max(best, (right - left) * h)
            if height[left] <= height[right]:
                left += 1
            else:
                right -= 1
        return best`,
"Exactly n − 1 width reductions with constant work each give O(n) time. Four scalar variables suffice, O(1) extra space.",
"[4, 5, 1, 4] gives 12 at the two ends. [0, 5] gives 0. [2, 2, 2] gives 4 despite a tie.",
"Suppose the x-coordinates increase strictly but their spacing varies. Does the proof survive?")

problem(15,"3Sum","3sum",
"Return all distinct value triples summing to zero. Each triple uses three different positions in one unsorted integer array. Output order does not matter.",
"After fixing one number, what question must you repeatedly answer about the remaining two?",
"Ordering the values gives every triple a first value and places equal alternatives together. Which copy leaves the most choices?",
"Sort once. Skip repeated first values. For each first index scan the suffix from its ends. On equality emit the triple and skip both runs of matching endpoint values.",
"Checking every triple repeats the same partner search. A seen set per first index helps, but needs care to suppress repeated output. Instead, each sorted triple has a first value x. The earliest available copy leaves all possible completions, so later copies as first value are redundant. Starting left at i + 1 still permits another x in the triple. With x fixed, a negative sum eliminates the left row, a positive sum the right column. On a hit either outer value determines the other uniquely. Removing their remaining copies loses no new value pair. Every move shrinks the interval and each triple appears once.",
`class Solution:
    def threeSum(self, nums: list[int]) -> list[list[int]]:
        a = sorted(nums)
        out = []
        for i in range(len(a) - 2):
            if i and a[i] == a[i - 1]:
                continue
            left, right = i + 1, len(a) - 1
            while left < right:
                x, y = a[left], a[right]
                s = a[i] + x + y
                if s < 0:
                    left += 1
                elif s > 0:
                    right -= 1
                else:
                    out.append([a[i], x, y])
                    while left < right and a[left] == x:
                        left += 1
                    while left < right and a[right] == y:
                        right -= 1
        return out`,
"Sorting costs O(n log n). Each of at most n anchors makes at most n pointer moves, including all skips. O(n²) total time, O(n) working space for the copy and sort, plus O(p) for p output triples.",
"[−2, 0, 0, 2, 2] yields only [−2, 0, 2]. Four zeros yield one all-zero triple. [−1, −1, 2] requires both copies of −1.",
"Can you sometimes stop the entire outer loop, and when should you skip only this anchor?")

problem(16,"3Sum Closest","3sum-closest",
"Choose three distinct positions whose sum is closest to target. Return the sum. There are at least three numbers and a unique closest sum.",
"If exact equality never occurs, which observations must survive the search?",
"With one value fixed, a sum below target is the largest in the remaining row. Compare its error to every smaller sum.",
"Seed best from three real entries. After sorting, fix each first index and compare absolute errors before moving. Advance left on low, retreat right on high, stop on equality.",
"An exact complement lookup gives no ranking among misses. Sort and give every triple one first index. A low sum s is at least every other sum t in its row. Thus target − t ≥ target − s. Score s, then discard the row. For a high sum every other candidate in its column is at least as far above target. At equality zero error is unbeatable. The best real sum seen dominates every discarded triple. Seeding with zero can invent an impossible answer.",
`class Solution:
    def threeSumClosest(self, nums: list[int], target: int) -> int:
        a = sorted(nums)
        best = a[0] + a[1] + a[2]
        for i in range(len(a) - 2):
            left, right = i + 1, len(a) - 1
            while left < right:
                s = a[i] + a[left] + a[right]
                if abs(s - target) < abs(best - target):
                    best = s
                if s == target:
                    return s
                if s < target:
                    left += 1
                else:
                    right -= 1
        return best`,
"O(n log n) sorting and O(n) scans of at most n steps each give O(n²) time. O(n) working space for sorting and the new list. The scan adds constant space.",
"[2, 3, 4] with target 0 gives 9. [−4, 2, 3, 8] with target 5 gives 6. The winning sum can overshoot.",
"If two sums tie, return the smaller. Does that change the eliminations?")

problem(18,"4Sum","4sum",
"Find all unique value quadruples from one integer array of up to 200 entries that sum to target. Use four distinct indices. Values and target can be as large as a billion in magnitude.",
"A table of pair sums worked with four independent arrays. What can go wrong when both pairs draw from one array?",
"Give each ordered quadruple a first and second value. Duplicates compete only within the current choice.",
"Sort once, fix i then j &gt; i. Skip j only when j &gt; i + 1 and it repeats. Start the remaining scan at j + 1. Skip both matched runs after emitting.",
"Every solution can be written in increasing index order after sorting. For each prefix choose the earliest available copy of the next value. This leaves every feasible suffix available and prevents duplicate prefixes. A later position may have the same value as a previous choice. Two fixed positions leave an exact pair search where a low sum rules out the row and a high sum the column. A matched endpoint determines its partner value, so skip those runs. Increasing indices exclude overlap. Python integers hold the complete sum even beyond signed 32-bit range.",
`class Solution:
    def fourSum(self, nums: list[int], target: int) -> list[list[int]]:
        a = sorted(nums)
        n, out = len(a), []
        for i in range(n - 3):
            if i and a[i] == a[i - 1]:
                continue
            for j in range(i + 1, n - 2):
                if j > i + 1 and a[j] == a[j - 1]:
                    continue
                left, right = j + 1, n - 1
                while left < right:
                    x, y = a[left], a[right]
                    s = a[i] + a[j] + x + y
                    if s < target:
                        left += 1
                    elif s > target:
                        right -= 1
                    else:
                        out.append([a[i], a[j], x, y])
                        while left < right and a[left] == x:
                            left += 1
                        while left < right and a[right] == y:
                            right -= 1
        return out`,
"O(n²) prefixes times O(n) moves per suffix dominates O(n log n) sorting. O(n³) time, O(n) working space including the sorted copy and sort buffers, plus O(p) storage for p results.",
"Five 2s with target 8 yield [2, 2, 2, 2] once. [−2, −1, 0, 1, 2] at 0 yields [−2, −1, 1, 2]. Three zeros cannot supply four positions.",
"If you only need a yes/no answer, how could hashing save time while preventing pair overlap?")

Object.assign(interviews,{
  125:["Choose two strings differing in just one character that expose whether digits count. Where could you stop early?",
    "At the first unequal retained pair, at least one endpoint must go. Test each deletion by a fresh two-index check on the remaining interval with no further deletions allowed. If equal endpoints were kept earlier, this is safe. If a valid deletion used one of two equal ends, the opposite end of the remaining palindrome must match the other retained end. Delete that inner matching copy instead. At most two extra scans give O(n) time and constant extra space."],
  167:["Sketch a search using last lesson’s dictionary. Which resource limit changes your choice? Can you certify a whole group of misses?",
    "The first hit has minimum left index. Only impossible left positions have been eliminated and no discarded right position could match a surviving left. While right − 1 &gt; left and the previous value equals the current right value, decrement right. This gives the earliest distinct matching partner in linear total time."],
  11:["If the line at index 0 belongs to your answer, how could you place an upper bound on its score? Which pairs attain that bound?",
    "Use x[right] − x[left] for width. Every interior partner is still closer. The height bound is unchanged, so the elimination and linear work survive. For unsorted coordinate-height records, sort the records by coordinate first."],
  15:["How many index triples and how many value triples can you get from four zeros? What rule could remove the unwanted repetition without losing a legal triple?",
    "If a[i] + a[i+1] + a[i+2] &gt; 0, even the smallest available triple overshoots and later minima cannot decrease. Break. If a[i] + a[−2] + a[−1] &lt; 0, only this first value is hopeless. Continue. On [−9, −2, 0, 2], breaking on the second test loses [−2, 0, 2]."],
  16:["Draw a path that misses the target at every comparison. When can you safely stop? How would you choose the initial answer?",
    "Compare (abs(s − target), s) tuples in Python. Inside each discarded row or column every other sum is either strictly farther or the very same sum, so no better tie disappears. [0, 0, 1, 3] at 2 should return 1."],
  18:["On [1, 2, 3, 9] with target 6, a pair sum of 3 appears useful twice. Can that certify an answer? Give the conditions two pairs must satisfy.",
    "Scan the third index k in increasing order. Before querying any fourth index l &gt; k, insert all sums ending at k − 1 with first index below k − 1. The set then contains exactly the sums of pairs entirely before k. Query target − a[k] − a[l]. This gives expected O(n²) time and O(n²) space. A sum alone cannot recover every unique value quadruple."]
})

problems[15].variant={
  plan:"Before comparing, record your predictions and your rule for equal endpoints.",
  prompt:"Count index triples instead of listing unique values. For four zeros and then [−2, −2, 0, 0, 2, 2, 0], predict each answer. Write and test a quadratic-time function with constant scan space after sorting. Explain which duplicate skips you must remove.",
  label:"Check counts and compare Python",
  check:"Four zeros give four choices of the omitted index. The mixed case gives 2 × 3 × 2 choices of (−2, 0, 2) plus one all-zero triple, so 13. Fix every first index, even a repeat. Each triple belongs to just one such index. A hit with equal endpoints covers all pairs left in that suffix. Otherwise multiply the two run sizes before skipping. The runs are disjoint, so the guarded scans can cross safely. Each anchor consumes at most n positions. Sorting a copy costs linear working space, the scans use constant space.",
  code:`def count_triples(nums):
    a = sorted(nums)
    total = 0
    for i in range(len(a) - 2):
        L, R = i + 1, len(a) - 1
        while L < R:
            x, y = a[L], a[R]
            s = a[i] + x + y
            if s < 0:
                L += 1
            elif s > 0:
                R -= 1
            elif x == y:
                m = R - L + 1
                total += m * (m - 1) // 2
                break
            else:
                first, last = L, R
                while L <= R and a[L] == x:
                    L += 1
                while L <= R and a[R] == y:
                    R -= 1
                total += (L - first) * (last - R)
    return total

assert count_triples([0] * 4) == 4
assert count_triples([-2, -2, 0, 0, 2, 2, 0]) == 13`
}

problems[18].variant={
  plan:"Without a template, give one false match caused by overlapping pairs. Explain which pair sums may enter a table before each query so every hit uses four distinct positions.",
  prompt:"Compare two hypothetical interviews. At n = 200 list all answers. At n = 2,000 answer only yes or no. Allow two million stored pair sums and ten million pair comparisons or table operations in each case, ignoring sort and output costs. How many two-index prefixes leave room for two more positions? Estimate the scan work. Which contract lets you keep just one entry per sum, and why?",
  label:"Compare the budgets",
  check:"On [1, 2, 3, 9] the sum 1 + 2 can be paired with itself to reach 6 only by reusing indices. For a query on k and l with k &lt; l, allow only sums of pairs i &lt; j &lt; k. Every quadruple has a unique split in increasing index order and every stored pair is disjoint from the queried pair.</p><p>Choose two of the first n − 2 positions. That gives (n − 2)(n − 3)/2 prefixes before duplicate skips, or 19,503 and 1,995,003. For each second index j there are j first indices and at most n − j − 2 comparisons. Summing gives (n − 1)(n − 2)(n − 3)/6, or 1,293,699 versus 1,329,336,999. Only the smaller full scan fits in the worst case. For existence, store sums of pairs strictly before the queried third index. At most 1,995,003 insertions and as many queries suffice at n = 2,000. One sum entry certifies existence but loses which values produced it. For example (1, 4) and (2, 3) both complete (6, 7) to 18. A list of all answers needs both. This budget counts operations and entries. Actual bytes and hashing costs depend on the implementation."
}
