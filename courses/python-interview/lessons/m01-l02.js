lessons[4].guide = {
  intro:"Which pairs can you settle after one comparison? How would you convince an interviewer that you missed none?",
  sections:[
    {
      title:"Two adjustments on one bill",
      text:[
        "A bill lists up to 100,000 whole-dollar adjustments in nondecreasing order. A refund is negative. Count pairs of positions i &lt; j whose sum is at most 5. A position may appear in several pairs. Return just the count. On <b>[−2, 1, 1, 4, 7]</b>, list the qualifying pairs by hand. Before checking, name a boundary case and propose two ways to handle the full bill."
      ],
      ask:"If you can only ask one question about an adjustment, which partner would tell you the most? What if there are fewer than two entries?",
      answer:"With zero or one entry there is no pair. Otherwise we could test each pair, or for each entry look for the largest partner it can afford. Pair −2 with the largest possible value, 7. Even this sum fits. What does that tell you about all the smaller partners?",
      after:"Check the contract before optimizing. Two positions can be far apart. No intervening charge is included. The fact that the input is ordered will matter more than the signs."
    },
    {
      title:"Find the repeated search",
      text:[
        "Write a row for each first index i. Try partners j from i + 1 to n − 1. The rows have n − 1, n − 2, …, 0 entries. Add those lengths to their reverse and divide by two to get n(n − 1)/2 tests. At the limit that is <b>4,999,950,000</b>. A running counter uses constant extra space. Stopping each row on its first failure still checks every pair when all fit.",
        "Here are the pair sums, with dots where i ≥ j. Look along a row, then down a column. Can a sum ever decrease in either direction?"
      ],
      diagram:[["i ↓ / j →","0","1","2","3","4"],[0,"·","−1","−1",2,5],[1,"·","·",2,5,8],[2,"·","·","·",5,8],[3,"·","·","·","·",11],[4,"·","·","·","·","·"]],
      code:`def slow_cap(a, cap):
    total = 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            if a[i] + a[j] <= cap:
                total += 1
    return total`,
      compare:"This is the reference for short tests. Neither sorting nor a table is necessary for the double loop.",
      ask:"The previous lesson found an exact complement by hashing. Try looking up only 5 − a[i] here. What would that miss? Can you improve on a full scan of each row without storing the table?",
      answer:"For −2 the key 7 misses 1, 1 and 4. We need a whole range. Since a[j] never decreases as j advances, affordable partners form the initial part of each row. Use binary search to locate the first partner above 5 − a[i]. A probe that fits removes everything up to it from the search for that first failure. A failure keeps that position as a possible boundary and excludes everything later. Halving the search interval gives O(log n) probes per row, O(n log n) time and constant working space using indices. See bisect_right in Python tricks and Binary search on positions, lesson 2.1.",
      after:"Binary search still starts afresh in every row. As the first value grows, the budget left for its partner can only fall. Once column 4 fails at row 1, can any later row need to test it?"
    },
    {
      title:"Keep just the undecided triangle",
      text:[
        "A pointer here is an integer index. Put L at the first position and R at the last. Their sum is the largest in the remaining row L and the smallest in the remaining column R. A corner comparison therefore settles one entire group.",
        "If a[L] + a[R] ≤ cap, then for every L &lt; j ≤ R we have a[L] + a[j] ≤ a[L] + a[R]. Count R − L positions and advance L. If the sum exceeds cap, then for every L ≤ i &lt; R we have a[i] + a[R] ≥ a[L] + a[R]. Discard column R by decreasing R. Equality counts. Sorting supplies both inequalities, even with refunds."
      ],
      diagram:[["L, R","Sum","Decision","Total"],["0, 4",5,"Add 4 in row 0",4],["1, 4",8,"Reject rest of column 4",4],["1, 3",5,"Add 2 in row 1",6],["2, 3",5,"Add 1 in row 2",7]],
      ask:"A partner suggests moving both ends whenever a row fits. That feels efficient because we just used both entries. Build the shortest sorted input where this loses a pair. Explain what remains undecided.",
      answer:"Make the moving right endpoint necessary in another row. Two entries leave no other row, so add a third. Make even the largest pair fit. On [1, 2, 3] at cap 5, counting two pairs for 1 and moving both ends strands the legal pair (2, 3). We may use each position repeatedly. Only row 0 has been settled.",
      after:"When stuck, draw the discarded cells and put a required answer in one of them. If the ordering prevents that construction, write the inequality that stopped you. Try the same attack against dropping the left endpoint on an oversized sum.",
      deeper:["Check the oversized case","On [1, 2, 9] at cap 3, 1 + 9 fails, but 1 + 2 passes. Keeping 9 and dropping 1 destroys the only answer. To force a failure without sorting, put a smaller value where the proof assumes the largest. On [1, 9, 2] the corner fits and the scan counts the invalid 1 + 9 too."],
      lab:"Before advancing, predict the next group and the total. Try three equal values, then a singleton. Watch the strict index guard."
    },
    {
      title:"Make the proof executable",
      text:[
        "Before every loop test the undecided pairs are exactly L ≤ i &lt; j ≤ R. The counter holds the number of qualifying pairs outside this triangle. This invariant starts true with all pairs undecided and total zero. Each move classifies exactly the removed row or column by the inequalities above. No previously settled cell is included. When L ≥ R there are no cells left. Thus the total is exact.",
        "Translate that sentence. Start at 0 and len(a) − 1, guard with left &lt; right, add the old width before moving and return after the loop. Allow an optional start index to count just a suffix. Treat that suffix as the whole input to the proof."
      ],
      code:lessons[4].code,
      compare:"Under the nondecreasing input contract, under(a, cap, left) counts pairs with first index at least left. Use 0 ≤ left ≤ len(a). The empty list starts with right = −1 and never indexes it.",
      ask:"Price the loop and the table separately. If adjustments arrive unsorted, can you sort them? What if the interviewer now wants i &lt; j and a[j] − a[i] = 3 in the original order?",
      answer:"Starting at 0, R − L drops by exactly one per iteration. For n ≥ 1 there are n − 1 constant-time comparisons and updates. With bounded integers, O(n) time and O(1) working space suffice. The illustrated table would need quadratic space. For an unsorted batch and a symmetric sum, sorting permutes the positions but preserves a one-to-one mapping of unordered pairs, even equal-valued ones. Pay O(n log n) time and O(n) extra space for a sorted copy. For witnesses, carry original indices. For a directed difference, sorting [4, 1] manufactures a rise of 3. Scan the original order and add the earlier frequency at x − 3 before recording x, expected O(n) time and O(n) space.",
      after:"For exact keys see <a href='#m01-l01/1'>Hash tables and counting</a>. For a contiguous run include every item between the ends. A refund can make an over-budget run affordable again. On [6, −2] with cap 5, dropping 6 immediately loses the length-two run. See <a href='#m01-l05/1'>Variable windows</a>."
    },
    {
      title:"Change the contract at equality",
      text:[
        "A second bill is [1, 1, 3, 3, 5, 5]. Require exactly 6. The left row is impossible when the corner is too small. The right column is impossible when it is too large. A hit needs a new decision. Predict the answers for any witness, all distinct value pairs, and a count of index pairs.",
        "Try adding just one and moving both ends after a hit. Which question, if any, does that answer on this bill?"
      ],
      ask:"List all partners for the first two 1s. Then deal with the two 3s. How would you count a thousand equal entries without visiting all the pairs?",
      answer:"For one witness, return indices (0, 5) immediately. Moving both ends one step repeatedly sees (1, 5) twice and (3, 3) once. Three is the number of disjoint matches found here. For unique values, emit (1, 5) once and skip both runs, then emit (3, 3). This is safe because the sum fixes the partner value uniquely. For index counts the two 1s each work with both 5s. Add 2 × 2 = 4. The equal endpoints 3 and 3 mean the entire remaining range is equal. Add 2 × 1 / 2 = 1 and stop. Total 5. A thousand equal entries matching the target contribute 499,500.",
      after:"For distinct endpoints with run lengths p and q add pq. For m equal entries add m(m − 1)/2. Every skipped index moves a bound once, so counting is still O(n) time and O(1) space. Emitting P index pairs instead needs O(n + P) time and O(P) result space if collected. Try the value_pairs generator in Python tricks.",
      extensionPrompt:"For integer sums alone, can you reuse the cap counter twice to count exact matches? Test the bill above.",
      deeper:["Compare the two counts","Exactly 6 means at most 6 minus at most 5. The counts are 10 and 5. Each lower sum cancels. This is still linear but it only gives a count. For fractional sums, subtracting 1 can include values like 5.5. Compare strictly below 6 in the second pass instead."]
    },
    {
      title:"Turn three choices into two",
      text:[
        "Choose three adjustments at distinct positions. Count index triples with sum at most 7 on [1, 2, 2, 4]. A triple loop repeats a pair search. Hold the first index i fixed as an <b>anchor</b>. What cap is left and where can the other two positions start?",
        "With i = 0 the pair cap is 6. The suffix [2, 2, 4] contributes three pairs. With i = 1 the cap is 5, and 2 + 4 fails. Two positions remain after that, too few for another triple. Every triple belongs to exactly one first position. Even an equal first value at a different index deserves a turn for index counts."
      ],
      code:`def triples_under(a, cap):
    return sum(under(a, cap - a[i], i + 1)
               for i in range(len(a) - 2))`,
      compare:"Copy under from part 4 first. The generator feeds sum one count at a time. There are n − 2 possible anchors for n ≥ 3. The scans take n − 2, n − 3, …, 1 steps. That sums to (n − 2)(n − 1)/2, quadratic time with constant extra space on sorted input.",
      ask:"Now require an exact total and unique value triples. On [1, 1, 2, 2, 3, 3] at 6, predict both the index count and the distinct results. Fix index 0. Which comparison can reject the second 1? Then repeat at 4. Why must the second 1 now remain?",
      widget:"anchors",
      answer:"At 6 there are 2 × 2 × 2 = 8 index choices but just (1, 2, 3). With the first 1 fixed, the needed sum is 5. Even 1 + 3 falls short. Advance left from 1 to 2. Now 2 + 3 matches and covers four index pairs. Skip both 2s, then retreat the right index until the pointers meet. The second 1 can be skipped as an alternative anchor. At 4 the suffix needs 3. Now 1 + 3 is too large, so drop a 3. The answer (1, 1, 2) needs both 1s. Only the first 1 acts as anchor. The second 1 is the first legal suffix value. Removing repeated inputs in advance loses both index witnesses for that result.",
      after:"The widget enumerates every suffix pair for inspection. In the optimized version, skip repeated anchors at the same depth and skip matched pair runs separately. A depth is one position in the output. Never skip the first legal choice just because it equals the previous depth’s choice."
    },
    {
      title:"Prove the step from k to k − 1",
      text:[
        "In k-sum, select k distinct positions totaling a target T. For unique value results, sort once and represent each answer in nondecreasing order. A search on a suffix starting at s needs r more values. Choose index i from s through n − r inclusive to leave room. Recurse from i + 1 for r − 1 values totaling T − a[i]. At r = 2, use the unique-pair scan.",
        "Which branches have the same first value? Keep the earliest. Its suffix contains every later branch’s suffix. By induction, if the smaller search emits every distinct completion once, so does this branch. Different first values yield disjoint outputs. The pair proof supplies the base. Increasing indices exclude reuse, and r falls on every recursive call.</p><p>Try four choices on [1, 1, 2, 2, 3] at target 6. Write the next suffix call after choosing the first 1. Push each choice onto a shared list called path. What must path contain when you return from the second 1 and try the 2 instead?"
      ],
      ask:"Trace [1, 1, 2, 2, 3] for four values totaling 6. Mark the first wrong decision in this loop. Then price a general search for fixed k ≥ 2.",
      bug:`# Broken duplicate test inside a search starting at s
for i in range(s, len(a) - r + 1):
    if i > 0 and a[i] == a[i - 1]:
        continue`,
      answer:"After choosing index 0 the target is 5. At depth two, s = 1. The shown condition skips index 1 even though no sibling has used the value 1 yet. Test i &gt; s. Taking the second 1 leaves target 4 on [2, 2, 3]. Reject 2 + 3, then accept 2 + 2. The only result is (1, 1, 2, 2). Three positions cannot supply four values, so a short suffix contributes nothing. Read the calls down the table. Indented rows run inside the first call before its final pop.",
      answerDiagram:[
        ["Choice","Call (start, slots, need)","Path before call","After return and pop"],
        ["First 1 · i = 0","(1, 3, 5)","[1]","[]"],
        ["↳ Second 1 · i = 1","(2, 2, 4)","[1, 1]","[1]"],
        ["↳ Try 2 · i = 2","(3, 2, 3)","[1, 2]","[1]"],
        ["Next 1 at root · i = 1","Skip sibling","[]","[]"]
      ],
      after:"At most n choices per anchor and k − 2 anchor levels give at most n^(k−2) pair scans. Each costs O(n), so budget O(n^(k−1)) search time for fixed k, plus O(n log n) sorting and O(kP) to copy P answers. Sorting a copy uses O(n) space. Pass indices and append to a shared path, undoing each append on return. Then the path and call stack use O(k), collected answers O(kP). Copy the path on emission or all results can change together.",
      code:`def unique_sums(a, k, target):
    # Sorted input and k >= 2
    out, path = [], []

    def visit(s, r, need):
        if r == 2:
            for x, y in value_pairs(a, s, need):
                out.append(path + [x, y])
            return
        for i in range(s, len(a) - r + 1):
            if i > s and a[i] == a[i - 1]:
                continue
            path.append(a[i])
            visit(i + 1, r - 1, need - a[i])
            path.pop()

    visit(0, k, target)
    return out`,
      compare:"Copy value_pairs from Python tricks first. With [1, 1, 2, 2, 3] and target 6, visit(1, 3, 5) starts with path [1]. The next call visit(2, 2, 4) sees [1, 1] and emits a fresh [1, 1, 2, 2]. On return pop the second 1 to restore [1] before trying 2. Omitting pop contaminates sibling branches.",
      extensionPrompt:"Can every exact four-value problem use a quadratic pair-sum table? Compare the output here with <a href='#m01-l01/3/454'>4Sum II</a>. Could a full list of answers itself be too large?",
      deeper:["Test the split","Four independent arrays allow any matching left and right pairs. In one array those pairs may share a position. For existence, store only pairs ending strictly before the first index of the queried pair. For full output, take values from −3m to 3m and target zero. Any three distinct positive choices from 1 through m determine a negative fourth in range. This alone gives m(m − 1)(m − 2)/6 distinct answers, cubic in the array length 6m + 1. A quadratic time guarantee cannot include printing them."]
    },
    {
      title:"Find a bound when values are unordered",
      text:[
        "What if the interviewer asks for the closest pair sum on sorted data? You can no longer reject a miss just because it misses. On [1, 4, 8, 10] at 13, predict whether 11, 14 or 12 deserves to survive. Break ties toward the smaller sum."
      ],
      ask:"Prove which pairs each score dominates, meaning it is at least as good as those pairs. Then try a different score on fixed positions. A pair of sensors earns (j − i) × quality[i]. Qualities are nonnegative. On [2, 9, 1], for a fixed left index which partner maximizes the score? Which pair would you lose by moving the right index first?",
      answer:"11 is below target but is already the largest sum in row 0. No smaller sum can improve it. Score 11 before dropping the row. Next, 14 is above target and the smallest remaining sum in its column. Score it and drop the column. Finally 12 ties 14 in distance and wins. Keep the smallest (absolute error, sum) seen. Discarded pairs are worse or have the same sum. A single input has no pair. This is a linear scan with constant state.</p><p>For sensors, holding i fixed makes the farthest j best because the multiplier is fixed and nonnegative. Keep the right endpoint. Score 2 × 2 = 4, then 1 × 9 = 9. Moving right first loses the winner. The last index has no later partner. This linear scan uses constant state. Sorting would change the scores. Try [9, 1, 2]. The original best is 18. Sorting gives 2.",
      after:"Change the score to (j − i) × quality[j]. Before opening the next comparison, give a reversed proof and the winning pair on [2, 9, 1]. Which j is the last legal endpoint? Explain why j = 0 is excluded. How many scores do you compute for n ≥ 1?",
      extensionPrompt:"On a different task, compare a text with its reverse while ignoring spaces. How could two pointers help without any numeric bound? Try “a ba” and a string of only spaces.",
      deeper:["Compare the reversed bound and text obligations","For fixed j the leftmost partner 0 is optimal. Score the right endpoint, then decrease j. At j = 2 score 2 × 1 = 2. At j = 1 score 1 × 9 = 9, so (0, 1) wins. Dropping 0 after the first comparison would miss it. Decrease j from n − 1 through 1. At j = 0 there is no earlier i. Exactly n − 1 constant-time scores give linear time and constant extra space for n ≥ 1. Fewer than two entries give no pair.</p><p>The next retained characters at the two ends are forced partners. Skip spaces individually. Compare a with a, then leave b as the center. Spaces alone leave no obligations. A mismatch cannot be repaired unless the task allows deletion. Every step consumes a position. This uses linear time and constant space, while building a reversed copy takes linear space."]
    }
  ],
  checks:[
    ["Find a pair with exact sum 3 in [1, 2, 9]. The first sum is 10. Which move preserves every solution?",["Drop 1","Drop 9","Drop both"],1,"9 already fails with the smallest value, so its entire column fails. Dropping 1, alone or with 9, loses the only pair 1 + 2."],
    ["For four equal 2s at target 6, how many index triples and unique value triples exist?",["4 and 1","1 and 1","4 and 0"],0,"Choose the omitted index in four ways. All give (2, 2, 2). Skipping repeated choices across depths can erase the valid result. Skipping them within a depth is only for unique values."],
    ["For the closest sorted pair sum, a corner overshoots. What must you do before dropping its column?",["Wait for an exact hit","Sort by absolute value","Score the corner"],2,"It is the smallest remaining sum in the column and could be the best miss. [2, 3] at 4 has no hit. Sorting by magnitude can break numeric order, for example [1, −2, 4]."]
  ],
  challenge:"An archive pairs any two distinct signed integer adjustments. Count index pairs whose sum lies between low and high inclusive, with low ≤ high. Up to 100,000 values arrive in arbitrary order. On [4, −1, 2, 2] with [3, 4], name the witnesses. Then the archive asks for the number of distinct value pairs instead. How would you keep the same asymptotic time?",
  solution:"Indices (0, 1) and (2, 3) give 3 and 4. Trying all pairs is quadratic. An exact-key lookup for 3 misses 4. Sort once. Each sum contributes once to under(high) and cancels in under(low − 1) exactly when too small. Subtract the counts. For unique values, [2, 2, 2] already separates the two tasks. Compress equal runs to sorted distinct values and frequencies. Run the same subtraction on distinct entries to count unequal value pairs. For each value x with at least two copies, add one if low ≤ 2x ≤ high. These cases are disjoint and exhaustive. Both versions take O(n log n) time for sorting followed by linear work, using O(n) space. An empty input gives zero.",
  recap:"Look for a whole row or column you can settle. For sorted sums, compare the outer pair while L &lt; R. Low rules out the row for equality. High rules out the column. Under a cap, add R − L for a fitting row. For closest, score before moving. For k-sum, fix a prefix and restart on its suffix. Skip equal alternatives only at the same depth for unique results. Test a singleton, repeats and an unsorted input. Charge for sorting and output.",
  debug:["Stop at the first lost pair",
    "Run this small-input check. Then insert right -= 1 just after left += 1 to reproduce the move-both bug. Which assertion fails on [1, 2, 3]? Remove the extra line and test a strict cap by changing only &lt;= to &lt; in the fast loop. The slow check uses <a href='https://docs.python.org/3/library/itertools.html#itertools.combinations'>combinations</a> to choose positions, so equal values remain distinct. Rebuilding the undecided set at each step deliberately costs cubic time.",
    `from itertools import combinations, combinations_with_replacement

def checked_cap(a, cap):
    assert list(a) == sorted(a)
    good = {(i, j) for i, j in combinations(range(len(a)), 2)
            if a[i] + a[j] <= cap}
    left, right, total = 0, len(a) - 1, 0
    while left < right:
        if a[left] + a[right] <= cap:
            total += right - left
            left += 1
        else:
            right -= 1
        live = {(i, j) for i, j in good if left <= i < j <= right}
        assert total + len(live) == len(good), (a, left, right, total)
    assert total == len(good)

checked_cap([1, 2, 3], 5)
for n in range(6):
    for a in combinations_with_replacement(range(-2, 3), n):
        for cap in range(-5, 6):
            checked_cap(a, cap)`]
}
