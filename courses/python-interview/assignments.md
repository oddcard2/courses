# Python interview assignments

## Lesson catalogue

### Arrays, strings and counting

#### 01 · Hash tables and counting

**Which facts about the past can replace a second scan?** Group words by a key, then break a key that forgets multiplicity.

**Python tip.** Use a tuple of counts for a fixed alphabet. Include the cost of building the key.

- **Easy** · [217. Contains Duplicate](https://leetcode.com/problems/contains-duplicate/) · [1. Two Sum](https://leetcode.com/problems/two-sum/)
- **Medium** · [49. Group Anagrams](https://leetcode.com/problems/group-anagrams/) · [36. Valid Sudoku](https://leetcode.com/problems/valid-sudoku/) · [128. Longest Consecutive Sequence](https://leetcode.com/problems/longest-consecutive-sequence/) · [454. 4Sum II](https://leetcode.com/problems/4sum-ii/)

#### 02 · Two pointers and k-sum

**Which pairs can you rule out after one comparison?** Cross out a row or column of candidate pairs, then introduce duplicates.

**Python tip.** Sort a copy when original indices matter. Skip duplicate anchors separately from duplicate pairs.

- **Easy** · [125. Valid Palindrome](https://leetcode.com/problems/valid-palindrome/)
- **Medium** · [167. Two Sum II - Input Array Is Sorted](https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/) · [11. Container With Most Water](https://leetcode.com/problems/container-with-most-water/) · [15. 3Sum](https://leetcode.com/problems/3sum/) · [16. 3Sum Closest](https://leetcode.com/problems/3sum-closest/) · [18. 4Sum](https://leetcode.com/problems/4sum/)

#### 03 · Prefix sums and differences

**Do you need the first occurrence of a sum or its frequency?** Switch between counting matches and maximizing length on [2, −2, 2].

**Python tip.** Seed the empty prefix. Query before inserting when the target can be zero.

- **Easy** · [724. Find Pivot Index](https://leetcode.com/problems/find-pivot-index/)
- **Medium** · [238. Product of Array Except Self](https://leetcode.com/problems/product-of-array-except-self/) · [560. Subarray Sum Equals K](https://leetcode.com/problems/subarray-sum-equals-k/) · [525. Contiguous Array](https://leetcode.com/problems/contiguous-array/) · [974. Subarray Sums Divisible by K](https://leetcode.com/problems/subarray-sums-divisible-by-k/) · [930. Binary Subarrays With Sum](https://leetcode.com/problems/binary-subarrays-with-sum/)
- **Premium option** · [325. Maximum Size Subarray Sum Equals k](https://leetcode.com/problems/maximum-size-subarray-sum-equals-k/) ↔ **Free** · [525. Contiguous Array](https://leetcode.com/problems/contiguous-array/)

#### 04 · Fixed windows and fingerprints

**What changes when the window slides one place?** Compare recomputing a histogram with updating only the incoming and outgoing entries.

**Python tip.** Remove zero counts when len(counts) represents the number of distinct keys.

- **Easy** · [643. Maximum Average Subarray I](https://leetcode.com/problems/maximum-average-subarray-i/)
- **Medium** · [1456. Maximum Number of Vowels in a Substring of Given Length](https://leetcode.com/problems/maximum-number-of-vowels-in-a-substring-of-given-length/) · [438. Find All Anagrams in a String](https://leetcode.com/problems/find-all-anagrams-in-a-string/) · [567. Permutation in String](https://leetcode.com/problems/permutation-in-string/) · [2461. Maximum Sum of Distinct Subarrays With Length K](https://leetcode.com/problems/maximum-sum-of-distinct-subarrays-with-length-k/) · [187. Repeated DNA Sequences](https://leetcode.com/problems/repeated-dna-sequences/)

#### 05 · Variable windows

**Under what condition can the left edge move permanently?** Break the positive-sum rule with [1, −1, 4] and target 4. Compare with prefix sums.

**Python tip.** Use a while loop to restore validity. Explain any optimization that tolerates an invalid window.

- **Easy** · [219. Contains Duplicate II](https://leetcode.com/problems/contains-duplicate-ii/)
- **Medium** · [3. Longest Substring Without Repeating Characters](https://leetcode.com/problems/longest-substring-without-repeating-characters/) · [209. Minimum Size Subarray Sum](https://leetcode.com/problems/minimum-size-subarray-sum/) · [1004. Max Consecutive Ones III](https://leetcode.com/problems/max-consecutive-ones-iii/) · [904. Fruit Into Baskets](https://leetcode.com/problems/fruit-into-baskets/) · [424. Longest Repeating Character Replacement](https://leetcode.com/problems/longest-repeating-character-replacement/)
- **Premium option** · [159. Longest Substring with At Most Two Distinct Characters](https://leetcode.com/problems/longest-substring-with-at-most-two-distinct-characters/) ↔ **Free** · [904. Fruit Into Baskets](https://leetcode.com/problems/fruit-into-baskets/)

### Search, sorting and intervals

#### 06 · Binary search on positions

**When the target is missing, what should the returned index mean?** Mark excluded positions on a strip containing duplicate values and an insertion gap.

**Python tip.** Use a half-open interval. Reconstruct bisect_left by hand and test an empty range.

- **Easy** · [704. Binary Search](https://leetcode.com/problems/binary-search/)
- **Medium** · [34. Find First and Last Position of Element in Sorted Array](https://leetcode.com/problems/find-first-and-last-position-of-element-in-sorted-array/) · [74. Search a 2D Matrix](https://leetcode.com/problems/search-a-2d-matrix/) · [33. Search in Rotated Sorted Array](https://leetcode.com/problems/search-in-rotated-sorted-array/) · [153. Find Minimum in Rotated Sorted Array](https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/) · [162. Find Peak Element](https://leetcode.com/problems/find-peak-element/)

#### 07 · Binary search on answers

**Can a cheap feasibility check replace direct optimization?** Drag a shipping capacity and predict the first feasible point on a Boolean number line.

**Python tip.** Derive bounds from the input. Use (x + k - 1) // k for positive integer ceilings.

- **Easy** · [69. Sqrt(x)](https://leetcode.com/problems/sqrtx/)
- **Medium** · [875. Koko Eating Bananas](https://leetcode.com/problems/koko-eating-bananas/) · [1011. Capacity To Ship Packages Within D Days](https://leetcode.com/problems/capacity-to-ship-packages-within-d-days/) · [1482. Minimum Number of Days to Make m Bouquets](https://leetcode.com/problems/minimum-number-of-days-to-make-m-bouquets/) · [1552. Magnetic Force Between Two Balls](https://leetcode.com/problems/magnetic-force-between-two-balls/) · [1870. Minimum Speed to Arrive on Time](https://leetcode.com/problems/minimum-speed-to-arrive-on-time/)

#### 08 · Sorting and intervals

**Should the next decision depend on the earliest start or earliest finish?** Drag interval endpoints until a merge rule fails for scheduling.

**Python tip.** Sort with a key. Decide explicitly whether touching endpoints conflict.

- **Easy** · [228. Summary Ranges](https://leetcode.com/problems/summary-ranges/)
- **Medium** · [56. Merge Intervals](https://leetcode.com/problems/merge-intervals/) · [57. Insert Interval](https://leetcode.com/problems/insert-interval/) · [986. Interval List Intersections](https://leetcode.com/problems/interval-list-intersections/) · [435. Non-overlapping Intervals](https://leetcode.com/problems/non-overlapping-intervals/) · [452. Minimum Number of Arrows to Burst Balloons](https://leetcode.com/problems/minimum-number-of-arrows-to-burst-balloons/)
- **Premium option** · [253. Meeting Rooms II](https://leetcode.com/problems/meeting-rooms-ii/) ↔ **Free** · [435. Non-overlapping Intervals](https://leetcode.com/problems/non-overlapping-intervals/)

### Stacks, pointers, heaps and representation

#### 09 · Stacks and parsing

**What work must be postponed until a matching token appears?** Pause a nested expression and reconstruct each suspended operation.

**Python tip.** Pop the right operand first. Check Python floor division against truncation toward zero.

- **Easy** · [20. Valid Parentheses](https://leetcode.com/problems/valid-parentheses/)
- **Medium** · [150. Evaluate Reverse Polish Notation](https://leetcode.com/problems/evaluate-reverse-polish-notation/) · [394. Decode String](https://leetcode.com/problems/decode-string/) · [71. Simplify Path](https://leetcode.com/problems/simplify-path/) · [155. Min Stack](https://leetcode.com/problems/min-stack/) · [735. Asteroid Collision](https://leetcode.com/problems/asteroid-collision/)

#### 10 · Monotonic stacks

**What evidence makes a pending candidate obsolete?** Replay equal temperatures with strict and non-strict comparisons. Count pushes and pops.

**Python tip.** Store indices for distance queries. Prove linear time by charging each pop to a push.

- **Easy** · [496. Next Greater Element I](https://leetcode.com/problems/next-greater-element-i/)
- **Medium** · [739. Daily Temperatures](https://leetcode.com/problems/daily-temperatures/) · [901. Online Stock Span](https://leetcode.com/problems/online-stock-span/) · [503. Next Greater Element II](https://leetcode.com/problems/next-greater-element-ii/) · [853. Car Fleet](https://leetcode.com/problems/car-fleet/) · [402. Remove K Digits](https://leetcode.com/problems/remove-k-digits/)

#### 11 · Linked lists and cycles

**What reference could be lost by the next assignment?** Step through a segment reversal, then predict where two runners meet in a cycle.

**Python tip.** Use a dummy head and save the untouched suffix before rewiring.

- **Easy** · [206. Reverse Linked List](https://leetcode.com/problems/reverse-linked-list/) · [141. Linked List Cycle](https://leetcode.com/problems/linked-list-cycle/)
- **Medium** · [19. Remove Nth Node From End of List](https://leetcode.com/problems/remove-nth-node-from-end-of-list/) · [92. Reverse Linked List II](https://leetcode.com/problems/reverse-linked-list-ii/) · [143. Reorder List](https://leetcode.com/problems/reorder-list/) · [142. Linked List Cycle II](https://leetcode.com/problems/linked-list-cycle-ii/)

#### 12 · Heaps and selection

**When can you avoid a full sort?** Stream items through a size-k heap. Compare the number retained with a partition around a pivot.

**Python tip.** Use heapq and define a tie-breaker before comparing records. Contrast quickselect with streaming.

- **Easy** · [703. Kth Largest Element in a Stream](https://leetcode.com/problems/kth-largest-element-in-a-stream/)
- **Medium** · [215. Kth Largest Element in an Array](https://leetcode.com/problems/kth-largest-element-in-an-array/) · [347. Top K Frequent Elements](https://leetcode.com/problems/top-k-frequent-elements/) · [973. K Closest Points to Origin](https://leetcode.com/problems/k-closest-points-to-origin/) · [692. Top K Frequent Words](https://leetcode.com/problems/top-k-frequent-words/) · [621. Task Scheduler](https://leetcode.com/problems/task-scheduler/)

#### 13 · Matrix simulation

**Which reads still depend on the previous board?** Toggle between simultaneous updates and writing directly into the board.

**Python tip.** Create independent rows with a comprehension. Try two bits per cell for old and new states.

- **Easy** · [867. Transpose Matrix](https://leetcode.com/problems/transpose-matrix/)
- **Medium** · [54. Spiral Matrix](https://leetcode.com/problems/spiral-matrix/) · [48. Rotate Image](https://leetcode.com/problems/rotate-image/) · [73. Set Matrix Zeroes](https://leetcode.com/problems/set-matrix-zeroes/) · [289. Game of Life](https://leetcode.com/problems/game-of-life/) · [59. Spiral Matrix II](https://leetcode.com/problems/spiral-matrix-ii/)

#### 14 · Bit manipulation

**Which information survives XOR, AND or a bit mask?** Group values by a separating bit and cancel pairs in each group.

**Python tip.** Use x & -x to isolate the lowest set bit. Specify a width for negative-number operations.

- **Easy** · [136. Single Number](https://leetcode.com/problems/single-number/) · [191. Number of 1 Bits](https://leetcode.com/problems/number-of-1-bits/)
- **Medium** · [137. Single Number II](https://leetcode.com/problems/single-number-ii/) · [260. Single Number III](https://leetcode.com/problems/single-number-iii/) · [201. Bitwise AND of Numbers Range](https://leetcode.com/problems/bitwise-and-of-numbers-range/) · [318. Maximum Product of Word Lengths](https://leetcode.com/problems/maximum-product-of-word-lengths/)

### Trees and graphs

#### 15 · Tree DFS and recursion

**What travels down the path and what must return to the parent?** Inspect the call stack and the return value separately. Leak a path count into a sibling.

**Python tip.** Undo path-local counts on exit. Use an explicit stack for deep chains.

- **Easy** · [104. Maximum Depth of Binary Tree](https://leetcode.com/problems/maximum-depth-of-binary-tree/) · [543. Diameter of Binary Tree](https://leetcode.com/problems/diameter-of-binary-tree/)
- **Medium** · [98. Validate Binary Search Tree](https://leetcode.com/problems/validate-binary-search-tree/) · [236. Lowest Common Ancestor of a Binary Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/) · [1448. Count Good Nodes in Binary Tree](https://leetcode.com/problems/count-good-nodes-in-binary-tree/) · [437. Path Sum III](https://leetcode.com/problems/path-sum-iii/)
- **Premium option** · [250. Count Univalue Subtrees](https://leetcode.com/problems/count-univalue-subtrees/) ↔ **Free** · [236. Lowest Common Ancestor of a Binary Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/)

#### 16 · Tree levels and BST order

**Which traversal exposes the answer soonest?** Switch between a breadth-first frontier and a lazy inorder iterator on the same tree.

**Python tip.** Freeze the current level size before appending children to a deque.

- **Easy** · [700. Search in a Binary Search Tree](https://leetcode.com/problems/search-in-a-binary-search-tree/)
- **Medium** · [102. Binary Tree Level Order Traversal](https://leetcode.com/problems/binary-tree-level-order-traversal/) · [199. Binary Tree Right Side View](https://leetcode.com/problems/binary-tree-right-side-view/) · [230. Kth Smallest Element in a BST](https://leetcode.com/problems/kth-smallest-element-in-a-bst/) · [173. Binary Search Tree Iterator](https://leetcode.com/problems/binary-search-tree-iterator/) · [450. Delete Node in a BST](https://leetcode.com/problems/delete-node-in-a-bst/)
- **Premium option** · [314. Binary Tree Vertical Order Traversal](https://leetcode.com/problems/binary-tree-vertical-order-traversal/) ↔ **Free** · [199. Binary Tree Right Side View](https://leetcode.com/problems/binary-tree-right-side-view/)

#### 17 · Grid search and multi-source BFS

**Why start from every destination at once?** Start waves from one source, then all sources. Predict when the waves meet.

**Python tip.** Mark cells when enqueued. Separate the meaning of blocked, unseen and distance zero.

- **Easy** · [733. Flood Fill](https://leetcode.com/problems/flood-fill/)
- **Medium** · [200. Number of Islands](https://leetcode.com/problems/number-of-islands/) · [695. Max Area of Island](https://leetcode.com/problems/max-area-of-island/) · [994. Rotting Oranges](https://leetcode.com/problems/rotting-oranges/) · [542. 01 Matrix](https://leetcode.com/problems/01-matrix/) · [1091. Shortest Path in Binary Matrix](https://leetcode.com/problems/shortest-path-in-binary-matrix/)
- **Premium option** · [286. Walls and Gates](https://leetcode.com/problems/walls-and-gates/) ↔ **Free** · [542. 01 Matrix](https://leetcode.com/problems/01-matrix/)

#### 18 · Graph modeling and reachability

**What exactly does a vertex represent, and can an edge be reversed?** Reverse all flow arrows and compare the number of searches needed to reach two coasts.

**Python tip.** Keep a global visited set for reachability and a path-local set when enumerating simple paths.

- **Easy** · [1971. Find if Path Exists in Graph](https://leetcode.com/problems/find-if-path-exists-in-graph/)
- **Medium** · [841. Keys and Rooms](https://leetcode.com/problems/keys-and-rooms/) · [133. Clone Graph](https://leetcode.com/problems/clone-graph/) · [785. Is Graph Bipartite?](https://leetcode.com/problems/is-graph-bipartite/) · [797. All Paths From Source to Target](https://leetcode.com/problems/all-paths-from-source-to-target/) · [417. Pacific Atlantic Water Flow](https://leetcode.com/problems/pacific-atlantic-water-flow/)

#### 19 · Dependencies and cycles

**What remains when no task is ready?** Release prerequisites one at a time, add a cycle and distinguish blocked nodes from cycle members.

**Python tip.** Use a deque of zero-indegree nodes. Count processed vertices to detect incomplete schedules.

- **Easy** · [997. Find the Town Judge](https://leetcode.com/problems/find-the-town-judge/)
- **Medium** · [207. Course Schedule](https://leetcode.com/problems/course-schedule/) · [210. Course Schedule II](https://leetcode.com/problems/course-schedule-ii/) · [802. Find Eventual Safe States](https://leetcode.com/problems/find-eventual-safe-states/) · [1462. Course Schedule IV](https://leetcode.com/problems/course-schedule-iv/) · [2115. Find All Possible Recipes from Given Supplies](https://leetcode.com/problems/find-all-possible-recipes-from-given-supplies/)

#### 20 · Connectivity and spanning trees

**Do you need actual paths or only component membership?** Add edges in weight order and predict which would close a cycle.

**Python tip.** Combine path compression with union by size. Decrease the component count only after a successful union.

- **Easy** · [1791. Find Center of Star Graph](https://leetcode.com/problems/find-center-of-star-graph/)
- **Medium** · [547. Number of Provinces](https://leetcode.com/problems/number-of-provinces/) · [684. Redundant Connection](https://leetcode.com/problems/redundant-connection/) · [721. Accounts Merge](https://leetcode.com/problems/accounts-merge/) · [1584. Min Cost to Connect All Points](https://leetcode.com/problems/min-cost-to-connect-all-points/) · [1319. Number of Operations to Make Network Connected](https://leetcode.com/problems/number-of-operations-to-make-network-connected/)
- **Premium option** · [323. Number of Connected Components in an Undirected Graph](https://leetcode.com/problems/number-of-connected-components-in-an-undirected-graph/) ↔ **Free** · [547. Number of Provinces](https://leetcode.com/problems/number-of-provinces/)

#### 21 · Weighted paths

**When is the cheapest arrival at a vertex insufficient?** Compare a FIFO queue with a priority queue. Add a stop budget that changes the best route.

**Python tip.** Skip stale heap entries. Track remaining stops when they affect future choices.

- **Easy** · [1046. Last Stone Weight](https://leetcode.com/problems/last-stone-weight/)
- **Medium** · [743. Network Delay Time](https://leetcode.com/problems/network-delay-time/) · [1631. Path With Minimum Effort](https://leetcode.com/problems/path-with-minimum-effort/) · [1514. Path with Maximum Probability](https://leetcode.com/problems/path-with-maximum-probability/) · [787. Cheapest Flights Within K Stops](https://leetcode.com/problems/cheapest-flights-within-k-stops/) · [1976. Number of Ways to Arrive at Destination](https://leetcode.com/problems/number-of-ways-to-arrive-at-destination/)

### Enumerating choices and proving greedy rules

#### 22 · Backtracking and enumeration

**How do you produce each choice exactly once?** Switch between a start index and a used mask to turn combinations into permutations.

**Python tip.** Append path.copy() to results. Keep output size in the complexity analysis.

- **Easy** · [401. Binary Watch](https://leetcode.com/problems/binary-watch/)
- **Medium** · [78. Subsets](https://leetcode.com/problems/subsets/) · [77. Combinations](https://leetcode.com/problems/combinations/) · [46. Permutations](https://leetcode.com/problems/permutations/) · [39. Combination Sum](https://leetcode.com/problems/combination-sum/) · [90. Subsets II](https://leetcode.com/problems/subsets-ii/)

#### 23 · Backtracking with constraints

**When can a whole branch be abandoned safely?** Turn pruning rules on separately and compare leaf sets with exhaustive search.

**Python tip.** Skip equal siblings at the same depth. Restore board cells on return.

- **Easy** · [257. Binary Tree Paths](https://leetcode.com/problems/binary-tree-paths/)
- **Medium** · [22. Generate Parentheses](https://leetcode.com/problems/generate-parentheses/) · [79. Word Search](https://leetcode.com/problems/word-search/) · [131. Palindrome Partitioning](https://leetcode.com/problems/palindrome-partitioning/) · [40. Combination Sum II](https://leetcode.com/problems/combination-sum-ii/) · [47. Permutations II](https://leetcode.com/problems/permutations-ii/)

#### 24 · Greedy reasoning

**Can you exchange a choice in an optimal answer without making it worse?** Try jumping the farthest distance immediately on [2, 3, 0, 1, 4]. Compare with tracking reach.

**Python tip.** Keep the end of the current jump layer separate from the farthest position seen.

- **Easy** · [455. Assign Cookies](https://leetcode.com/problems/assign-cookies/) · [860. Lemonade Change](https://leetcode.com/problems/lemonade-change/)
- **Medium** · [55. Jump Game](https://leetcode.com/problems/jump-game/) · [45. Jump Game II](https://leetcode.com/problems/jump-game-ii/) · [134. Gas Station](https://leetcode.com/problems/gas-station/) · [763. Partition Labels](https://leetcode.com/problems/partition-labels/)

### Dynamic programming

#### 25 · DP 1 · From recursion to a recurrence

**What minimal description makes two future decisions identical?** Collapse repeated calls into a dependency graph, then into two rolling variables.

**Python tip.** Start with functools.cache on immutable arguments. Identify states and work per state before compressing.

- **Easy** · [70. Climbing Stairs](https://leetcode.com/problems/climbing-stairs/) · [746. Min Cost Climbing Stairs](https://leetcode.com/problems/min-cost-climbing-stairs/)
- **Medium** · [198. House Robber](https://leetcode.com/problems/house-robber/) · [213. House Robber II](https://leetcode.com/problems/house-robber-ii/) · [740. Delete and Earn](https://leetcode.com/problems/delete-and-earn/) · [53. Maximum Subarray](https://leetcode.com/problems/maximum-subarray/)

#### 26 · DP 2 · Grids and layered paths

**Which predecessors are legal, and what does an unreachable cell contain?** Block a cell and predict exactly which descendants must change.

**Python tip.** Use a fresh row when two previous-row neighbors are needed. Separate unreachable cost from zero ways.

- **Easy** · [118. Pascal's Triangle](https://leetcode.com/problems/pascals-triangle/)
- **Medium** · [62. Unique Paths](https://leetcode.com/problems/unique-paths/) · [63. Unique Paths II](https://leetcode.com/problems/unique-paths-ii/) · [64. Minimum Path Sum](https://leetcode.com/problems/minimum-path-sum/) · [120. Triangle](https://leetcode.com/problems/triangle/) · [931. Minimum Falling Path Sum](https://leetcode.com/problems/minimum-falling-path-sum/)
- **Premium option** · [256. Paint House](https://leetcode.com/problems/paint-house/) ↔ **Free** · [931. Minimum Falling Path Sum](https://leetcode.com/problems/minimum-falling-path-sum/)

#### 27 · DP 3 · Subsequences and alignment

**Does a state describe a prefix or a solution ending at one element?** Select two matching characters and trace competing skip, replace and match edges.

**Python tip.** Give the empty prefix its own row and column. Try a tails array for length-only LIS.

- **Easy** · [392. Is Subsequence](https://leetcode.com/problems/is-subsequence/)
- **Medium** · [300. Longest Increasing Subsequence](https://leetcode.com/problems/longest-increasing-subsequence/) · [1143. Longest Common Subsequence](https://leetcode.com/problems/longest-common-subsequence/) · [1035. Uncrossed Lines](https://leetcode.com/problems/uncrossed-lines/) · [583. Delete Operation for Two Strings](https://leetcode.com/problems/delete-operation-for-two-strings/) · [72. Edit Distance](https://leetcode.com/problems/edit-distance/)

#### 28 · DP 4 · Single-use choices

**Can the current item contribute more than once?** Change iteration direction while processing a single 3 with target 6. Identify the first invalid read.

**Python tip.** Descend through capacities after compressing a 0/1 table. Keep the two-row version as an oracle.

- **Easy** · [1863. Sum of All Subset XOR Totals](https://leetcode.com/problems/sum-of-all-subset-xor-totals/)
- **Medium** · [416. Partition Equal Subset Sum](https://leetcode.com/problems/partition-equal-subset-sum/) · [494. Target Sum](https://leetcode.com/problems/target-sum/) · [1049. Last Stone Weight II](https://leetcode.com/problems/last-stone-weight-ii/) · [474. Ones and Zeroes](https://leetcode.com/problems/ones-and-zeroes/) · [2915. Length of the Longest Subsequence That Sums to Target](https://leetcode.com/problems/length-of-the-longest-subsequence-that-sums-to-target/)

#### 29 · DP 5 · Reuse, order and cost

**Do different orders describe the same answer?** Swap the loops for coins [1, 2] and amount 3. List exactly which sequences are counted.

**Python tip.** Initialize the empty construction with one way for counting and zero cost for minimization.

- **Easy** · [509. Fibonacci Number](https://leetcode.com/problems/fibonacci-number/)
- **Medium** · [322. Coin Change](https://leetcode.com/problems/coin-change/) · [518. Coin Change 2](https://leetcode.com/problems/coin-change-2/) · [279. Perfect Squares](https://leetcode.com/problems/perfect-squares/) · [377. Combination Sum IV](https://leetcode.com/problems/combination-sum-iv/) · [983. Minimum Cost For Tickets](https://leetcode.com/problems/minimum-cost-for-tickets/)

#### 30 · DP 6 · Splitting strings

**Where can the last valid piece begin?** Draw cut points between characters. Remove a dictionary word and trace lost paths.

**Python tip.** Cache by index. Account for the cost of creating and hashing substrings.

- **Easy** · [1137. N-th Tribonacci Number](https://leetcode.com/problems/n-th-tribonacci-number/)
- **Medium** · [139. Word Break](https://leetcode.com/problems/word-break/) · [91. Decode Ways](https://leetcode.com/problems/decode-ways/) · [2466. Count Ways To Build Good Strings](https://leetcode.com/problems/count-ways-to-build-good-strings/) · [2707. Extra Characters in a String](https://leetcode.com/problems/extra-characters-in-a-string/) · [647. Palindromic Substrings](https://leetcode.com/problems/palindromic-substrings/)

#### 31 · DP 7 · State transitions

**Which past action changes what is allowed next?** Add a fee or cooldown to a trading diagram. Transfer take-or-skip decisions to a tree.

**Python tip.** Compute new states from an explicit snapshot of the previous states.

- **Easy** · [121. Best Time to Buy and Sell Stock](https://leetcode.com/problems/best-time-to-buy-and-sell-stock/)
- **Medium** · [122. Best Time to Buy and Sell Stock II](https://leetcode.com/problems/best-time-to-buy-and-sell-stock-ii/) · [309. Best Time to Buy and Sell Stock with Cooldown](https://leetcode.com/problems/best-time-to-buy-and-sell-stock-with-cooldown/) · [714. Best Time to Buy and Sell Stock with Transaction Fee](https://leetcode.com/problems/best-time-to-buy-and-sell-stock-with-transaction-fee/) · [337. House Robber III](https://leetcode.com/problems/house-robber-iii/) · [1911. Maximum Alternating Subsequence Sum](https://leetcode.com/problems/maximum-alternating-subsequence-sum/)

#### 32 · DP 8 · Intervals and games

**Is it easier to choose the first move or the final split?** Fill diagonals by interval length and highlight the two subintervals of each candidate split.

**Python tip.** Use a score difference for alternating play. State whether endpoints are included.

- **Easy** · [409. Longest Palindrome](https://leetcode.com/problems/longest-palindrome/)
- **Medium** · [516. Longest Palindromic Subsequence](https://leetcode.com/problems/longest-palindromic-subsequence/) · [5. Longest Palindromic Substring](https://leetcode.com/problems/longest-palindromic-substring/) · [1039. Minimum Score Triangulation of Polygon](https://leetcode.com/problems/minimum-score-triangulation-of-polygon/) · [486. Predict the Winner](https://leetcode.com/problems/predict-the-winner/) · [375. Guess Number Higher or Lower II](https://leetcode.com/problems/guess-number-higher-or-lower-ii/)

### Design and mixed interviews

#### 33 · Data structure design

**What must stay synchronized after every operation?** Replay evictions, middle deletions and timestamp queries. Inspect each internal index.

**Python tip.** Update the moved element’s index on swap-and-pop. Explain a doubly linked list before using OrderedDict.

- **Easy** · [225. Implement Stack using Queues](https://leetcode.com/problems/implement-stack-using-queues/) · [232. Implement Queue using Stacks](https://leetcode.com/problems/implement-queue-using-stacks/)
- **Medium** · [380. Insert Delete GetRandom O(1)](https://leetcode.com/problems/insert-delete-getrandom-o1/) · [146. LRU Cache](https://leetcode.com/problems/lru-cache/) · [622. Design Circular Queue](https://leetcode.com/problems/design-circular-queue/) · [981. Time Based Key-Value Store](https://leetcode.com/problems/time-based-key-value-store/)
- **Premium option** · [362. Design Hit Counter](https://leetcode.com/problems/design-hit-counter/) ↔ **Free** · [622. Design Circular Queue](https://leetcode.com/problems/design-circular-queue/)

#### 34 · Tries and prefix search

**When do repeated prefix queries justify another data structure?** Compare a trie with sorted strings and binary search. Reveal wildcard branches one at a time.

**Python tip.** Give complete words a terminal marker independent of their children.

- **Easy** · [14. Longest Common Prefix](https://leetcode.com/problems/longest-common-prefix/)
- **Medium** · [208. Implement Trie (Prefix Tree)](https://leetcode.com/problems/implement-trie-prefix-tree/) · [211. Design Add and Search Words Data Structure](https://leetcode.com/problems/design-add-and-search-words-data-structure/) · [648. Replace Words](https://leetcode.com/problems/replace-words/) · [677. Map Sum Pairs](https://leetcode.com/problems/map-sum-pairs/) · [1268. Search Suggestions System](https://leetcode.com/problems/search-suggestions-system/)

#### 35 · Blind interviews I · Choosing a strategy

**What do the constraints eliminate before coding?** Hide tags. Record two plausible methods and reveal the smallest failing example for one after the attempt.

**Python tip.** Estimate the cost of copies, membership and nested scans aloud.

- **Easy** · [169. Majority Element](https://leetcode.com/problems/majority-element/)
- **Medium** · [75. Sort Colors](https://leetcode.com/problems/sort-colors/) · [152. Maximum Product Subarray](https://leetcode.com/problems/maximum-product-subarray/) · [227. Basic Calculator II](https://leetcode.com/problems/basic-calculator-ii/) · [2364. Count Number of Bad Pairs](https://leetcode.com/problems/count-number-of-bad-pairs/) · [399. Evaluate Division](https://leetcode.com/problems/evaluate-division/)

#### 36 · Blind interviews II · Adapting a solution

**What breaks when the interviewer changes one constraint?** Replay the submitted algorithm with a changed input rule and identify the first broken assumption.

**Python tip.** Write a small exhaustive oracle and compare it with the optimized version on short inputs.

- **Easy** · [283. Move Zeroes](https://leetcode.com/problems/move-zeroes/)
- **Medium** · [189. Rotate Array](https://leetcode.com/problems/rotate-array/) · [1249. Minimum Remove to Make Valid Parentheses](https://leetcode.com/problems/minimum-remove-to-make-valid-parentheses/) · [1438. Longest Continuous Subarray With Absolute Diff Less Than or Equal to Limit](https://leetcode.com/problems/longest-continuous-subarray-with-absolute-diff-less-than-or-equal-to-limit/) · [752. Open the Lock](https://leetcode.com/problems/open-the-lock/) · [790. Domino and Tromino Tiling](https://leetcode.com/problems/domino-and-tromino-tiling/)

### Optional advanced modules

#### 37 · Divide and conquer

**What summary lets two halves combine cheaply?** Split a list and compare merging with repeated slicing. Toggle memoization for overlapping splits.

**Python tip.** Pass index ranges when copying subarrays would dominate the work.

- **Easy** · [88. Merge Sorted Array](https://leetcode.com/problems/merge-sorted-array/)
- **Medium** · [912. Sort an Array](https://leetcode.com/problems/sort-an-array/) · [148. Sort List](https://leetcode.com/problems/sort-list/) · [50. Pow(x, n)](https://leetcode.com/problems/powx-n/) · [427. Construct Quad Tree](https://leetcode.com/problems/construct-quad-tree/) · [241. Different Ways to Add Parentheses](https://leetcode.com/problems/different-ways-to-add-parentheses/)

#### 38 · Range queries and updates

**How does the mix of reads and writes change the best structure?** Replay one update against a prefix array, difference array, Fenwick tree and segment tree.

**Python tip.** Use a single indexing convention at the public interface. Trace the first and last index.

- **Easy** · [303. Range Sum Query - Immutable](https://leetcode.com/problems/range-sum-query-immutable/)
- **Medium** · [304. Range Sum Query 2D - Immutable](https://leetcode.com/problems/range-sum-query-2d-immutable/) · [1094. Car Pooling](https://leetcode.com/problems/car-pooling/) · [729. My Calendar I](https://leetcode.com/problems/my-calendar-i/) · [731. My Calendar II](https://leetcode.com/problems/my-calendar-ii/) · [307. Range Sum Query - Mutable](https://leetcode.com/problems/range-sum-query-mutable/)
- **Premium option** · [370. Range Addition](https://leetcode.com/problems/range-addition/) ↔ **Free** · [1094. Car Pooling](https://leetcode.com/problems/car-pooling/)

#### 39 · Arithmetic and number theory

**What repeating state or factorization bounds the search?** Trace decimal remainders until a cycle appears. Compare with detecting cycles in a sequence.

**Python tip.** Use math.isqrt for divisor bounds and divmod for exact quotient and remainder.

- **Easy** · [202. Happy Number](https://leetcode.com/problems/happy-number/)
- **Medium** · [1492. The kth Factor of n](https://leetcode.com/problems/the-kth-factor-of-n/) · [204. Count Primes](https://leetcode.com/problems/count-primes/) · [172. Factorial Trailing Zeroes](https://leetcode.com/problems/factorial-trailing-zeroes/) · [43. Multiply Strings](https://leetcode.com/problems/multiply-strings/) · [166. Fraction to Recurring Decimal](https://leetcode.com/problems/fraction-to-recurring-decimal/)

#### 40 · Bitmask DP and minimax

**Which different decision histories lead to the same remaining game?** Merge equivalent search nodes by mask and then test a rule where the mask loses information.

**Python tip.** Derive the next position with int.bit_count() when the mask alone determines it.

- **Easy** · [338. Counting Bits](https://leetcode.com/problems/counting-bits/)
- **Medium** · [526. Beautiful Arrangement](https://leetcode.com/problems/beautiful-arrangement/) · [473. Matchsticks to Square](https://leetcode.com/problems/matchsticks-to-square/) · [698. Partition to K Equal Sum Subsets](https://leetcode.com/problems/partition-to-k-equal-sum-subsets/) · [2305. Fair Distribution of Cookies](https://leetcode.com/problems/fair-distribution-of-cookies/) · [464. Can I Win](https://leetcode.com/problems/can-i-win/)

## Editorial references

Use [LeetCode 75](https://leetcode.com/studyplan/leetcode-75/) and [Top Interview 150](https://leetcode.com/studyplan/top-interview-150/) for topic and difficulty cross-checks. The linked LeetCode pages are the source of the actual exercises. Use [LeetCode Help](https://leetcodehelp.github.io/) for readable implementation comparisons, [kamyu104’s index](https://github.com/kamyu104/LeetCode-Solutions) for candidate problems and alternate techniques, and [Doocs](https://github.com/doocs/leetcode/tree/main/solution) to double-check Premium metadata. Write original explanations and examples. Recheck access and labels before publication because the catalog can change.
