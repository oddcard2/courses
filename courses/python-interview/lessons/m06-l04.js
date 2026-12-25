lessons[2].guide = {
  intro: "Which decisions can share an answer, and when does a table overwrite evidence you still need?",
  sections: [
    {
      title: "Choose the equipment before choosing an algorithm",
      text: [
        "You have 6 kg of carrying capacity. Sensor A weighs 2 kg and is worth 4 points. B and C each weigh 3 kg and are worth 5 points. Each item is indivisible and available once. Maximize total points. This is 0/1 knapsack. A zero means skip an item and a one means pack it.",
        "The lightest item also has the best value per kilogram. Pack A first and you can add B or C for a total of 9. But B and C together fit exactly and score 10. The spare kilogram after taking A has no value. With divisible items that gap could be filled using a fraction."
      ],
      ask: "How would you invent another counterexample to the ratio rule? What slow solution would you trust?",
      answer: "Pick two identical items that exactly fill the bag. Add a slightly lighter item with higher density but lower individual value. It blocks the pair. For example, capacity 8 with items (4, 7), (4, 7), (3, 6) gives 14 versus 13. For a reference answer, try both take and skip at every index and reject overweight choices.",
      after: "With 40 items, a full binary decision tree can have 2⁴⁰ leaves. Before searching for clever pruning, ask whether different decisions lead to exactly the same remaining problem."
    },
    {
      title: "Find the two calls that ask the same question",
      text: [
        "Decide from the end of the list. F(i, c) is the largest additional value obtainable from the first i items with at most c capacity left. Do not include the value already earned. Once i and c are known, earlier choices cannot change which items still fit.",
        "Draw two branches from F(3, 6). Skipping C asks for F(2, 6). Taking C earns 5 and asks for F(2, 3). Expand the decision about B on both branches. Follow the two paths below."
      ],
      diagram: [
        ["Choices so far","After C","After B","Future options"],
        ["Skip C, take B","F(2, 6)","F(1, 3)","A or nothing"],
        ["Take C, skip B","F(2, 3)","F(1, 3)","A or nothing"],
        ["Take both","F(2, 3)","F(1, 0)","Nothing fits"]
      ],
      ask: "Why can the first two paths share F(1, 3)? What would go wrong with a cache keyed only by capacity?",
      answer: "Both have only A left and 3 kg free. Even if B and C had different values, the future would still be worth 4. Capacity alone confuses F(1, 3) = 4 with F(2, 3) = 5. The available prefix matters.",
      after: "If you get stuck choosing a state, complete the sentence “Two calls may share an answer when …”. Then try removing each proposed variable and finding two inputs it would wrongly merge. This is how repeated subproblems become dynamic programming."
    },
    {
      title: "Write the recurrence as a choice",
      text: [
        "With no items, F(0, c) = 0 because unused space is allowed. For item i with weight w and value v, every feasible packing falls into one of two groups. Skip it and the best score is F(i − 1, c). Take it when w ≤ c and the score is v + F(i − 1, c − w). Choose the larger legal score.",
        "Why is the smaller problem optimal? If a chosen branch used an inferior remainder, replace that remainder with a better packing of the same prefix under the same budget. This improves the whole answer. Decreasing i on both branches prevents reuse."
      ],
      compare: "Compare your function arguments with the information required by the next decision.",
      code: `from functools import cache

def pack(items, capacity):
    @cache
    def best(i, c):
        if i == 0:
            return 0
        w, v = items[i - 1]
        skip = best(i - 1, c)
        if w > c:
            return skip
        take = v + best(i - 1, c - w)
        return max(skip, take)
    return best(len(items), capacity)`,
      ask: "Remove @cache mentally. Which calls change their answer? Which calls change their cost?",
      answer: "No answer changes. Without memoization, both paths recompute F(1, 3) and all its descendants. With caching, only the first visit expands each (i, c). The second is a lookup. The integer arguments are hashable, and a fresh nested cache belongs to this invocation of pack.",
      after: "For n items and integral capacity C there are at most (n + 1)(C + 1) states. Each compares at most two options, for O(n(C + 1)) time and space for positive n, plus a recursion stack of depth O(n). A large n can hit Python’s recursion limit. A table gives us control over the evaluation order."
    },
    {
      title: "Read the dependencies and reconstruct a choice",
      text: [
        "Place capacities along the top and prefixes down the side. The first row answers every empty-prefix question. Each new row reads only the previous row, so fill it left to right. Predict the answer for capacity 6 before adding C. Then inspect the two places the last cell reads.",
        "Try asking for exactly the selected weight instead. An empty bag can weigh only zero. For an impossible weight use a separate unreachable marker. A zero here would falsely claim there was a feasible packing worth zero."
      ],
      widget: "table",
      compare: "Look at the empty row and at the check for an impossible predecessor.",
      code: `def pack_table(items, capacity, exact=False):
    empty = [0] + [None if exact else 0] * capacity
    rows = [empty]
    for w, v in items:
        prev = rows[-1]
        row = prev.copy()
        for c in range(w, capacity + 1):
            if prev[c - w] is not None:
                take = prev[c - w] + v
                if row[c] is None or take > row[c]:
                    row[c] = take
        rows.append(row)
    return rows`,
      ask: "At capacity 6 the last cell is 10. Without saving a list inside every cell, how do we know which items were used?",
      answer: "Compare 10 with the 9 directly above. Skipping C cannot explain 10, so take C and move to the previous row at capacity 3. There 5 beats A’s 4, so take B and move to capacity 0. In a tie, skipping is safe when you need only one optimum.",
      after: "Recover the choices by tracing those moves upward. A full table costs O(n(C + 1)) memory, but retains that history. A single final row usually cannot tell you which item made an earlier state.",
      extra: `def chosen_indices(items, rows, c):
    if rows[-1][c] is None:
        return None
    chosen = []
    for i in range(len(items), 0, -1):
        if rows[i][c] != rows[i - 1][c]:
            chosen.append(i - 1)
            c -= items[i - 1][0]
    return chosen[::-1]`
    },
    {
      title: "Compress memory without spending an item twice",
      text: [
        "If you only need the optimal score, keep one row. The danger is that dp[c − w] could already include this item. For positive w, c − w is smaller than c. Visit high capacities first. When updating c, every smaller position still means “before this item”.",
        "With a single 3 kg sensor worth 5, ascending order writes 5 at capacity 3 and reads that new 5 at capacity 6, producing 10 from one sensor. Descending order checks 6 while capacity 3 is still worth zero. The result is 5. With unlimited copies, the ascending dependency is exactly the one we want."
      ],
      compare: "The range includes the item’s own weight, where the take branch reads capacity zero.",
      code: `def pack_value(items, capacity):
    dp = [0] * (capacity + 1)
    for w, v in items:
        for c in range(capacity, w - 1, -1):
            dp[c] = max(dp[c], v + dp[c - w])
    return dp[capacity]`,
      ask: "Why was an ascending loop correct in pack_table? If we kept only one row, could we fix the loop by copying the source row first?",
      answer: "pack_table reads a separate immutable previous row during each pass. Copying the source before every item also works in either direction, at the cost of a full row copy per item. Descending updates avoid that extra copy. The time bound stays O(n(C + 1)) and working memory becomes O(C + 1).",
      after: "Now remove the values. Each voucher is worth its printed amount and the bill must be paid exactly. The question becomes reachability. Start with only dp[0] true and combine skip and take with OR. The direction proof survives unchanged.",
      lab: "Compare [3] and [3, 3] for target 6. Identify the first invalid ascending read even when both final answers agree. See DP 5 for unlimited reuse."
    },
    {
      title: "Change the question before changing the loops",
      text: ["For exact totals, decide what empty and impossible mean before you initialize a row. Each take branch below reads the previous row at s − x and is legal only when that total is reachable."],
      diagram: [
        ["Question","At zero initially","Impossible","Combine skip and take"],
        ["Reachable?","True","False","OR"],
        ["How many subsets?","1","0","Add counts"],
        ["Fewest items?","0","Infinity","Min of skip and 1 + prior"],
        ["Longest subset?","0","−1","Max of skip and 1 + reachable prior"]
      ],
      ask: "With vouchers [2, 2, 4] and exact target 4, give all four answers. What breaks in the following initialization?",
      bug: `length = [0] * (target + 1)
for x in values:
    for s in range(target, x - 1, -1):
        length[s] = max(length[s], 1 + length[s - x])`,
      answer: "Yes, two subsets, minimum one item, maximum two items. The code treats an impossible predecessor as a real empty solution. A single 2 would claim it could make 4. Initialize only length[0] to zero. Use −1 elsewhere and guard the take branch against −1.",
      after: "Counts deserve special care. There is one way to select nothing. With a zero-valued item, taking it and skipping it are different choices at the same total, so each count doubles. A Boolean OR hides that difference. For example [0, 2, 2] reaches 2 in four ways."
    },
    {
      title: "Find the hidden subset",
      text: [
        "A tug-of-war organizer divides strengths [2, 3, 4] between two teams. Minimize the imbalance. If one side totals p, the other totals 9 − p. The difference is |9 − 2p|. Choose the largest reachable p at most 4. Strength 4 alone leaves 5 on the other side, a difference of 1.",
        "Now ask how many assignments give a signed score of +1. Writing positive and negative totals P and N gives P + N = 9 and P − N = 1. Adding eliminates N, giving P = 5. Only indices holding 2 and 3 can form 5. An odd combined total or a target outside [−9, 9] is impossible."
      ],
      ask: "A lab accepts projects under two limits, 2 CPU units and 2 memory units. Projects cost (2, 2), (2, 0) and (0, 2). Maximize the number accepted. Is a combined budget of 4 enough information?",
      answer: "No. Remaining budgets (2, 0) and (0, 2) have the same total but permit different projects. Store dp[cpu][mem]. Taking (a, b) adds 1 to the old dp[cpu − a][mem − b]. The last two projects together score 2. Descend both axes so an item with one zero cost cannot be reused.",
      after: "The two-budget version costs O(n(A + 1)(B + 1)) time and O((A + 1)(B + 1)) space. Always inspect the numeric limits. A table indexed by a billion is costly even if the number fits in 30 bits. This dependence on the value rather than its digit count is called pseudo-polynomial time.",
      deeper: ["What if there are only 30 items?", "For exact subset sum, split 30 items into two groups of 15. Enumerate at most 32,768 subset sums on each side. Store one side in a set and test whether target minus each sum from the other side is present. Every subset splits uniquely across the two halves. This meet-in-the-middle approach trades dependence on the target for exponential dependence on half the item count."]
    }
  ],
  checks: [
    ["Which state distinguishes two calls with the same remaining budget but different items still available?",["Remaining budget","Prefix length and remaining budget","Score already earned"],1,"The remaining choices depend on the prefix and the budget. Earned points can be added outside the call."],
    ["A single 4 kg item is worth 7. What is the maximum value for exactly 5 kg?",["Unreachable","7","0"],0,"Unused space is forbidden. Neither taking nor skipping reaches 5."],
    ["One item costs (0, 1). Which loop prevents reuse in a compressed two-budget table?",["First axis descending only","Both ascending","Second axis descending"],2,"Only the second coordinate changes for this item. Descend both axes to cover every item type."]
  ],
  challenge: "A deployment must fill exactly 7 minutes using distinct jobs. Each (duration, reward) pair can be scheduled once. Try [(3, 5), (4, 6), (6, 20)]. Return the best reward and the chosen jobs. What if the deadline is only an upper bound?",
  solution: "Use the exact table with only weight zero initially reachable. At 7 choose the first two jobs for 11. The 6-minute job would require an unreachable 1. Backtrack through the rows to recover job identities. If time may be unused, initialize the entire empty row to zero. Now the 6-minute job alone wins with 20.",
  recap: "Define one state in words. Partition answers into skip and take. Choose the empty and impossible states from the objective. Read only the previous item row for single use. Check loop direction with one item, then two equal items. Keep the table if you need a witness.",
  debug: ["Use exhaustive subsets as a reference","Run after defining pack_value. Enumerate by index so identical items stay distinct. Try the empty input, one item and repeated weights.",`from itertools import combinations
items = [(2, 4), (3, 5), (3, 5)]
for cap in range(8):
    feasible = [sum(v for w, v in group)
                for k in range(len(items) + 1)
                for group in combinations(items, k)
                if sum(w for w, v in group) <= cap]
    assert pack_value(items, cap) == max(feasible)`]
}
