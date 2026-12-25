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

