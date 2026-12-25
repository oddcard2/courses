# Pilot review · main at db79399

These are editorial judgments on the merged pilots **before** the rewrite. The [rubric](REVIEW.md) defines the scale. I reviewed the opening route, Theory, Python tricks, trace states, hint sequences, solutions and follow-ups. A correct answer available only after revealing the solution earns credit for solution quality, but cannot prepare students for their first attempt. No student outcomes are inferred.

## Scores

Each category shows the average rating out of four. The weighted totals out of 100 use Q1–Q50 only. Expand the tables below to inspect individual scores.

| Questions | Weight | Window | BFS | Knapsack |
|---|---:|---|---|---|
| Q1–8 · Theory and conceptual depth | 25% | 2.62 | 2.62 | 2.12 |
| Q9–17 · Teaching how to think | 25% | 1.11 | 1.11 | 1.11 |
| Q18–23 · Worked examples | 15% | 1.33 | 1.50 | 1.67 |
| Q24–30 · Interactive visualizations | 10% | 2.71 | 2.71 | 3.29 |
| Q31–36 · Python implementation and tricks | 10% | 1.67 | 1.50 | 1.50 |
| Q37–44 · Practice problems and solutions | 10% | 2.50 | 2.50 | 2.50 |
| Q45–50 · Knowledge assessment and interview readiness | 5% | 0.67 | 0.67 | 0.67 |
| Total | 100% | 46.4 | 46.6 | 45.5 |

<details>
<summary>Scores for the 50 general questions</summary>

| ID | Question | Window | BFS | Knapsack |
|---|---|---:|---:|---:|
| Q1 | Does the lesson explain what problem the algorithm solves and why we need it? | 3 | 3 | 3 |
| Q2 | Does it explain the fundamental idea intuitively before introducing formal definitions and code? | 3 | 3 | 2 |
| Q3 | Are all important concepts introduced with sufficient background, concrete examples and visual explanations? | 2 | 2 | 2 |
| Q4 | Does it explain why the algorithm works, including its invariants, assumptions and correctness? | 3 | 3 | 3 |
| Q5 | Does it derive time and space complexity step by step? | 3 | 3 | 2 |
| Q6 | Does it explain the limitations of the algorithm and demonstrate situations where it fails? | 3 | 3 | 2 |
| Q7 | Does it explain the important variations of the algorithm and the relationships between them? | 2 | 2 | 2 |
| Q8 | Can a student understand the lesson without searching for additional explanations elsewhere? | 2 | 2 | 1 |
| Q9 | Does the lesson demonstrate how someone could discover the algorithm independently? | 2 | 2 | 2 |
| Q10 | Does it start with a straightforward brute-force solution and identify its bottlenecks? | 2 | 1 | 2 |
| Q11 | Does it demonstrate several plausible approaches, including unsuccessful ones? | 1 | 1 | 2 |
| Q12 | Does it explain how to construct counterexamples to incorrect ideas? | 0 | 0 | 0 |
| Q13 | Does it teach students to use input constraints to narrow down possible algorithms? | 1 | 1 | 1 |
| Q14 | Does it explain how to recognize the underlying pattern from a problem statement? | 1 | 1 | 1 |
| Q15 | Does it teach how to distinguish similar patterns and choose between competing algorithms? | 1 | 1 | 0 |
| Q16 | Does it demonstrate how changing one constraint can completely change the solution? | 2 | 3 | 2 |
| Q17 | Does it explain what a student should try when they are stuck? | 0 | 0 | 0 |
| Q18 | Does the lesson contain enough fully worked examples to demonstrate its major variations? | 1 | 1 | 1 |
| Q19 | Do examples progress from straightforward applications to less obvious ones? | 2 | 2 | 2 |
| Q20 | Does each example demonstrate the complete reasoning process, including how the key insight was discovered? | 1 | 1 | 1 |
| Q21 | Does the lesson compare different solutions to the same problem and explain their trade-offs? | 1 | 2 | 2 |
| Q22 | Does it include examples where the most obvious application of the algorithm is incorrect? | 2 | 2 | 2 |
| Q23 | Are worked examples sufficiently different from the practice assignments to preserve independent problem-solving? | 1 | 1 | 2 |
| Q24 | Does each visualization help explain a genuinely difficult concept? | 3 | 3 | 3 |
| Q25 | Can students inspect every important algorithmic state and understand why it changes? | 3 | 3 | 3 |
| Q26 | Can students modify inputs and experiment with edge cases? | 4 | 4 | 4 |
| Q27 | Can students compare correct and incorrect approaches visually? | 0 | 0 | 4 |
| Q28 | Are visualizations synchronized with Python code and textual explanations? | 3 | 3 | 3 |
| Q29 | Does the lesson ask students to predict what will happen before revealing the next step? | 3 | 3 | 3 |
| Q30 | Does every visualization explain what students should experiment with and what they should notice? | 3 | 3 | 3 |
| Q31 | Does the lesson explain how to translate the conceptual algorithm into Python code incrementally? | 2 | 2 | 2 |
| Q32 | Does it provide reusable implementation templates and explain when to modify them? | 2 | 2 | 2 |
| Q33 | Does it introduce relevant Python standard-library tools and explain their internal behavior where useful? | 2 | 2 | 2 |
| Q34 | Does it explain hidden performance costs, such as slicing, copying, hashing and list operations? | 2 | 1 | 1 |
| Q35 | Does it demonstrate common implementation mistakes using actual incorrect code? | 0 | 0 | 0 |
| Q36 | Does it teach debugging strategies, boundary testing and how to verify an optimized implementation against brute force? | 2 | 2 | 2 |
| Q37 | Does the practice set cover all important techniques introduced in the lesson? | 3 | 3 | 3 |
| Q38 | Does each successive problem introduce a meaningful new challenge? | 3 | 3 | 3 |
| Q39 | Can students solve the assigned problems using the theory taught in this and preceding lessons? | 2 | 2 | 2 |
| Q40 | Do progressive hints help students discover the solution without revealing it prematurely? | 3 | 3 | 3 |
| Q41 | Does every solution explain how to arrive at the algorithm, why it works and how to implement it? | 3 | 3 | 3 |
| Q42 | Are alternative solutions discussed when they provide additional educational value? | 1 | 1 | 1 |
| Q43 | Does every problem include interesting edge cases and interview follow-up questions? | 3 | 3 | 3 |
| Q44 | Are there opportunities to combine the current technique with previously learned algorithms? | 2 | 2 | 2 |
| Q45 | Does the lesson contain questions that test understanding beyond memorizing algorithm templates? | 2 | 2 | 2 |
| Q46 | Can students identify errors in deliberately incorrect implementations? | 0 | 0 | 0 |
| Q47 | Can students explain the algorithm and its correctness aloud to an interviewer? | 1 | 1 | 1 |
| Q48 | Can students adapt the algorithm to an unfamiliar problem with different constraints? | 1 | 1 | 1 |
| Q49 | Does the lesson finish with a concise summary of recognition signals, key ideas, templates and common mistakes? | 0 | 0 | 0 |
| Q50 | Can students assess whether they have mastered the topic and identify what they need to revisit? | 0 | 0 | 0 |

</details>

<details>
<summary>Topic diagnostics, scored separately</summary>

| ID | Question | Rating |
|---|---|---:|
| W1 | Does the lesson explain fixed-size and variable-size windows and how they differ? | 1 |
| W2 | Does it explain the general mathematical condition that makes shrinking a window safe? | 2 |
| W3 | Does it distinguish maximum valid window problems from minimum satisfying window problems? | 0 |
| W4 | Does it explain why some implementations use while and others use if? | 2 |
| W5 | Does it teach different ways to maintain window state, including sets, frequency dictionaries, sums and last-seen indices? | 3 |
| W6 | Does it explain how to count subarrays satisfying a condition? | 2 |
| W7 | Does it introduce the technique of calculating exactly K using at most K and at most K−1? | 0 |
| W8 | Does it compare sliding windows with prefix sums, two pointers and monotonic queues? | 0 |
| W9 | Does it explain the subtle optimization involving a historical maximum frequency in LeetCode 424? | 1 |
| W10 | Does it prove why two nested loops can still have linear complexity? | 3 |
| B1 | Does the lesson explain how to recognize and construct a graph from a real problem? | 2 |
| B2 | Does it explain explicit and implicit graphs? | 1 |
| B3 | Does it derive BFS from the idea of exploring increasing distances? | 1 |
| B4 | Does it prove why BFS finds shortest paths in unweighted graphs? | 3 |
| B5 | Does it explain when to mark a vertex as visited and what happens if we do it too late? | 3 |
| B6 | Does it compare BFS with DFS using the same example? | 0 |
| B7 | Does it explain single-source and multi-source BFS and derive the latter from the former? | 3 |
| B8 | Does it teach path reconstruction using parent pointers? | 0 |
| B9 | Does it explain situations where a state requires additional information beyond coordinates? | 0 |
| B10 | Does it explain when to switch to 0-1 BFS or Dijkstra’s algorithm? | 1 |
| B11 | Does it address four-directional and eight-directional movement, obstacles and disconnected components? | 2 |
| B12 | Does it explain both O(V + E) and O(rows × columns) complexity? | 2 |
| K1 | Does the lesson explain the original knapsack problem before introducing its variations? | 0 |
| K2 | Does it derive dynamic programming from exhaustive recursion? | 2 |
| K3 | Does it demonstrate overlapping subproblems visually? | 0 |
| K4 | Does it explain how to choose state variables and define their exact meaning? | 2 |
| K5 | Does it derive the recurrence from the available decisions? | 2 |
| K6 | Does it explain base cases and initialization in detail? | 1 |
| K7 | Does it demonstrate the progression from recursion to memoization, two-dimensional tabulation and one-dimensional optimization? | 1 |
| K8 | Does it explain why iteration order becomes important after memory optimization? | 3 |
| K9 | Does it compare 0/1 knapsack with unbounded knapsack? | 2 |
| K10 | Does it distinguish reachability, counting, minimization and maximization problems? | 1 |
| K11 | Does it explain exact-capacity versus at-most-capacity formulations? | 1 |
| K12 | Does it demonstrate how to transform apparently unrelated problems into knapsack problems? | 1 |
| K13 | Does it explain multidimensional knapsack? | 1 |
| K14 | Does it teach solution reconstruction? | 0 |
| K15 | Does it explain pseudo-polynomial complexity and when alternative approaches are preferable? | 1 |

</details>

## Findings and rewrite decisions

### Sliding Window · m01-l05

- **Q1–17, W1–5, W10.** “What makes a window safe to shrink?” justifies the duplicate case. A learner copying that loop into #209 can discard the first qualifying answer before measuring it. Start with an event budget, enumerate legal starts and derive the two different recording points. Count total pointer moves, including a single expensive shrink.
- **Q18–30, W6–9.** The first screen enters at step 10 and the trace essentially solves #3. A learner can imitate the set without understanding when to use counts or a sum. Start with a fresh problem. Let the learner vary the limit and see which starts survive, derive exact counts by subtraction and construct a signed counterexample. Contrast exact and historical frequency bounds after an independent #424 attempt.
- **Q31–44.** The last-index trick and zero-key deletion are useful. Neither tests a plausible wrong implementation. Compare a backward jump with brute force. Connect each assignment to the new decision it requires, including the Premium swap.
- **Q45–50.** The single “abba” check repeats the worked example. Require an explanation of why shrinking is safe, an adversarial input and a transfer problem that changes the objective.

### Grid BFS · m04-l03

- **Q1–17, B1–7.** “Turn the board into a graph” gives the representation immediately. The distance proof starts after the queue has already been chosen. Make the student choose vertices and edges, compare two routes on one map, derive the queue and then introduce simultaneous sources. Contrast finding any path with proving a shortest path.
- **Q18–30, B8–12.** The wave visualization hides the losing route and the parent constraint. #1091 also changes both connectivity and the distance convention. Add a same-board DFS/BFS comparison, parent reconstruction, a state with a key, a weighted counterexample and a cell-versus-edge check. Derive the grid bound from vertices and edges.
- **Q31–44.** The queue tips omit the cost of front deletion and the difference between sharing and copying rows. Show a failing program and a check. Move from component discovery through simultaneous infection to shortest paths. Keep #286 as a sentinel-sensitive variant of #542.
- **Q45–50.** A single enqueue quiz cannot establish that students can model a new problem. Ask for a counterexample, a modified state and a reconstruction argument.

### 0/1 Knapsack · m06-l04

- **Q1–17, K1–7.** “Describe one cell” goes straight to Boolean reachability. A learner could initialize an exact maximum with zero everywhere or cache by capacity alone. Begin with competing values, break a ratio heuristic, find repeated calls and derive the state, base cases and recurrence before coding.
- **Q18–30, K8–11.** The loop comparison is useful but starts after the first update and lacks the full table it compresses. Show the two-dimensional dependencies, recover chosen items and let the student switch between exact and at-most semantics. Use one 3 versus two 3s to isolate item identity.
- **Q31–44, K12–15.** Signed counts, two budgets and unreachable lengths first receive substantial explanation inside solutions. Derive the transformations on separate examples, trace a zero, test an ascending update against exhaustive subsets and compare target size with item count.
- **Q45–50.** A direction quiz alone can reward memorization. Require students to defend the source row, diagnose a bad initialization and adapt to a fresh optimization problem.

## Shared changes and review boundary

The six-slot sequences, individual hints and runnable Python solutions are strengths. Preserve them. Put short, answer-hidden decisions before code and a new independent challenge after each lesson. Leave the lab and solution links available to returning readers. Evaluate the challenge against the student's stated assumptions, invariant, counterexample and complexity. Check the published code against independent oracles and test the controls in both themes. A human review of transfer is still required.

## Evidence to inspect in the revision

| Pilot | Evidence in the revised lesson | Independent check |
|---|---|---|
| [Sliding Window](lessons/m01-l05.js) | Parts 1–4 derive the boundary and count the work. Parts 5–7 change objectives, break the sign assumption and test a bad index jump. The #424 follow-up explains stale maxima. | Count runs with exact duration including zeros. Switch to signed corrections and name the failed inference. |
| [Grid BFS](lessons/m04-l03.js) | Parts 1–3 compare the two searches and reconstruct the route. Parts 4–6 change the sources, state and costs. | Reverse a directed campus map, explain which parent link is a legal exit step and handle unequal times. |
| [0/1 Knapsack](lessons/m06-l04.js) | Parts 1–3 find overlapping decisions. Parts 4–5 expose the source rows before compression. Parts 6–7 change the objective and the number of resources. | Recover the jobs for an exact deadline. Explain why an upper bound changes the empty row. |

Use the checks as practice, then give an unfamiliar variant with no algorithm label. A correct quiz score alone cannot establish independent transfer. If the student can trace code but cannot justify a decision, record the first unsupported step in FEEDBACK.md.
