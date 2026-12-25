// Each section poses a decision before revealing the reasoning.
lessons[0].guide = {
  intro: "Which starting positions can you safely forget?",
  sections: [
    {
      title: "A camera with a memory limit",
      text: [
        "A camera records clips in order. Their sizes are 2, 1, 3, 2 and 1 MB. You can upload one uninterrupted run of whole clips, using at most 5 MB. Find the largest number of clips you can send. Assume sizes are nonnegative and there may be 100,000 clips.",
        "Before coding, ask what “uninterrupted” rules out. The three smallest clips would fit, but their positions need not be adjacent. Sorting destroys precisely the information we need. Try all runs ending at the second 2 by hand."
      ],
      ask: "The first three sizes total 6. If you drop the first 2, which future candidates have you ruled out? Can any of them recover?",
      answer: "Every longer run starting at index 0 still includes the 6 MB prefix. Appending nonnegative clips cannot bring it back under 5. We can retire that start permanently. The longest feasible run has two clips, for example [1, 3] or [3, 2].",
      after: "If you get stuck, draw a column for each possible end and write down all the legal starts. Look for a boundary that never has to move back."
    },
    {
      title: "Find the wasted work",
      text: [
        "A dependable first solution fixes a start, accumulates sizes and stops at the first overflow. Avoid summing a fresh slice in the inner loop. With a generous limit, even the running-total version examines n + (n − 1) + … + 1 intervals. For 100,000 clips that is 5,000,050,000 checks.",
        "A prefix sum P[j] stores the sum before index j. It prices any closed interval [i, j] in one subtraction, P[j + 1] − P[i]. That helps with arbitrary queries. But asking about every pair of endpoints still leaves a quadratic number of pairs."
      ],
      compare: "The inner loop keeps a running sum. It can stop on overflow because every later contribution is nonnegative.",
      code: `def slow(sizes, limit):
    best = 0
    for left in range(len(sizes)):
        used = 0
        for right in range(left, len(sizes)):
            used += sizes[right]
            if used > limit:
                break
            best = max(best, right - left + 1)
    return best`,
      ask: "Fix the end instead. If [2, 4] fits, which other starts ending at 4 must fit? Which one gives the longest run?",
      answer: "Removing any number of leading clips cannot increase the cost. Starts 3 and 4 also fit. The earliest feasible start is the only one we need to maximize length. If none fit, use the empty interval starting at right + 1.",
      after: "For a fixed width w there is no search for a left boundary. Add the incoming clip and subtract the clip w positions behind. For width 3 the sums are 6, 6 and 6. A variable window instead lets a condition choose the width."
    },
    {
      title: "See the boundary move",
      text: ["Use zero-based indices. Predict the earliest feasible start at end 3, then change the budget. Each row below is a candidate with the same end."],
      widget: "windows",
      ask: "At limit 5, what happens to the earliest start as the end advances from index 3 to 4?",
      answer: "At end 3, [3, 2] fits exactly. At end 4, [3, 2, 1] overflows, so discard index 2. The surviving [2, 1] begins at index 3. No earlier start can improve later.",
      after: "This is the key test for a longest-valid window. For a fixed end, deleting from the left preserves validity. Once a start is invalid, extending the end preserves invalidity. If you cannot justify these directions for your predicate, stop and look for a counterexample."
    },
    {
      title: "Turn the argument into a loop",
      text: [
        "Keep left, the first start still worth considering, and used, the cost of the current interval. Add one clip on the right. While over budget, subtract the outgoing clip and advance left. Only now measure length. The +1 counts both endpoints.",
        "After each repair, used is the exact sum and left is the earliest feasible start. This statement is our invariant, a fact restored after each iteration. It holds for the initial empty window. Every removed start has a permanent reason to fail, and the loop stops at the first start that works. Taking the best length over all ends is therefore exhaustive."
      ],
      compare: "Check that the length is measured after the repair and that both pointers only advance.",
      code: `def longest_run(sizes, limit):
    left = used = best = 0
    for right, size in enumerate(sizes):
        used += size
        while used > limit:
            used -= sizes[left]
            left += 1
        best = max(best, right - left + 1)
    return best`,
      ask: "A 9 MB clip follows 5 one-megabyte clips. The inner loop runs six times. Why is the whole algorithm still linear?",
      answer: "Charge each subtraction to the one clip it removes. No clip can leave twice. There are n additions, at most n removals and one final failed condition per end. Total time is O(n) and auxiliary space is O(1) for an indexed input. A stream would need to retain the outgoing values.",
      after: "The loop assumes a nonnegative budget. A single oversized clip leaves an empty window of length zero. A zero-size clip still increases the length. Test both cases against slow before trusting a modification."
    },
    {
      title: "Reverse the goal and the stopping rule",
      text: [
        "A rescue beacon needs at least 7 units of energy. Consecutive readings are [2, 1, 5, 2]. Find the fewest readings that suffice. Adding readings now helps. The first qualifying window totals 8, so record length 3 before dropping 2. The remaining 6 fails.",
        "Append the final 2. The total returns to 8. Drop 1 and the pair [5, 2] still qualifies. Record length 2, then drop 5. Further removals can only make the sum smaller. Each recorded start can be retired because extending it would give a longer answer."
      ],
      ask: "Where does the answer update belong if the question asks for a minimum instead of a maximum?",
      answer: "For shortest sum at least T with T positive, measure inside the loop while total ≥ T, just before deleting. For longest sum at most B, measure after repairing total > B. Both move forward, but the proof for retiring a start is different.",
      after: "Try to break the second proof step for the beacon by making a deletion increase the sum. With [1, −1, 4] and target 4 the loop records 3, removes 1 and stops at 3. Removing −1 would have exposed the one-element answer. The failed assumption is now visible.",
      deeper: ["How would you handle signed numbers?", "Write the condition as P[j] − P[i] ≥ T. Keep candidate prefix indices in a deque in increasing order of prefix value. When the front qualifies, record j − i and remove it because future ends are longer. At the back, discard an earlier index with prefix at least P[j]. The newer index gives a shorter interval and at least as much sum for every future end. Append j. On prefixes [0, 1, 0, 4], the second 0 replaces both earlier candidates, making the last distance 1. For exact sum counts, a frequency map of earlier prefixes equal to P[j] − T is enough. Revisit Prefix sums and differences for that transformation."]
    },
    {
      title: "Count all intervals without listing them",
      text: [
        "A server emits labels A, B, A, C. Count intervals with exactly two distinct labels. Exact equality is awkward. A one-label interval can become valid on extension, then invalid again. Ask two easier questions instead.",
        "At most two labels admits 1, 2, 3 and 2 nonempty starts at successive ends. That makes 8. At most one admits 1, 1, 1 and 1, making 4. Removing the second collection from the first leaves 4 intervals, namely AB, ABA, BA and AC."
      ],
      ask: "Why does right − left + 1 count answers as well as measure a length?",
      answer: "All starts from left through right form valid suffixes. Each contributes one different interval ending here. No earlier start works. Add this count rather than taking its maximum. For exactly k ≥ 1 use at_most(k) − at_most(k − 1).",
      compare: "The last line adds the number of valid starts. Changing it to a maximum would answer a different question.",
      code: `def at_most(labels, k):
    if k < 0:
        return 0
    counts = {}
    left = total = 0
    for right, x in enumerate(labels):
        counts[x] = counts.get(x, 0) + 1
        while len(counts) > k:
            y = labels[left]
            counts[y] -= 1
            if counts[y] == 0:
                del counts[y]
            left += 1
        total += right - left + 1
    return total`,
      after: "A set would forget that A occurs twice when the first A leaves. Store counts and delete zero entries. With expected constant-time dictionary operations, this takes O(n) time and at most min(n, k + 1) live keys. The precondition for subtraction is that the smaller collection is contained in the larger one."
    },
    {
      title: "Choose the smallest state that answers the question",
      text: [
        "Two pointers just means maintaining two positions. Moving inward on a sorted pair-sum search eliminates pairs by order. Our pointers move in the same direction, and the interval between them has a meaning. Ask what must be updated on entry and exit.",
        "For a numeric budget keep a running total. For unique characters keep a set and evict through the duplicate, or remember each character’s last index and jump. For a limit on distinct values keep frequencies. For replacement edits, keeping the most common letter minimizes changes, so the cost is length minus the largest frequency."
      ],
      ask: "Find the bug in this shortcut for unique characters. Choose a string where an old occurrence lies outside the current interval.",
      bug: `if ch in last:
    left = last[ch] + 1`,
      answer: "On abba the second b advances left to 2. The last a would send it back to 1 and report bba. Use max(left, last[ch] + 1). To invent this case, force a jump past a different letter and immediately repeat that discarded letter.",
      after: "A single if cannot generally restore validity. On a duplicate in abba, removing a alone leaves both b characters. Use while when later steps require a valid window. Some maximum-length optimizations keep only a record of attainable widths. Their proof is different.",
      lab: "Run abba. Before the second b enters the set, predict which old character will leave first. Watch L and compare the two removals with the direct index jump."
    }
  ],
  checks: [
    ["A run costs [1, 1, 4] with budget 3. After reading 4, how many clips must leave to restore validity?",["One","Two","Three"],2,"Even the last clip is too large. An empty interval is legal here."],
    ["Which expression counts nonempty intervals ending at right with at most k labels after repair?",["right − left + 1","The number of keys","One"],0,"Each feasible start defines one distinct interval."],
    ["Which input invalidates the proof for a shortest sum at least 5?",["[0, 5]","[1, −1, 5]","[6, 1]"],1,"After dropping 1 the sum falls below 5. Dropping −1 would make it qualify again."]
  ],
  challenge: "Find the number of contiguous test runs whose total duration is exactly 5. Durations are nonnegative whole seconds, possibly zero. Try [0, 5, 0]. Then allow negative corrections. Explain what you would change.",
  solution: "There are four runs. Count sum ≤ 5 minus sum ≤ 4 using the earliest legal start for each end. Both passes take linear time and constant extra space. With negatives, count earlier prefix sums equal to current minus 5, starting with one empty prefix of sum zero. Look up before inserting. Expected time stays linear and space can grow to O(n).",
  recap: "Name the interval and its update cost. Prove why a retired start is finished. For longest, repair then measure. For shortest, measure before shrinking. For counts, count legal starts. Test zeros, duplicates and a sign change.",
  debug: ["Check the fast scan against every small input","Run this after defining slow and longest_run. Replacing while with if can leave invalid state even if the maximum still happens to be right. Check the sum inside the loop too.",`from itertools import product
for n in range(6):
    for a in product(range(4), repeat=n):
        for budget in range(5):
            assert longest_run(a, budget) == slow(a, budget)`]
}
