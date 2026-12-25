# Pilot review · main at db79399

These are editorial judgments on the merged pilots **before** the rewrite. The [rubric](REVIEW.md) defines the scale. I reviewed the opening route, Theory, Python tricks, trace states, hint sequences, solutions and follow-ups. A correct answer available only after revealing the solution earns credit for solution quality, but cannot prepare students for their first attempt. No student outcomes are inferred.

## Scores

Each digit is one 0–4 score in question order, left to right. The weighted totals use Q1–Q50 only.

| Questions | Weight | Window | BFS | Knapsack |
|---|---:|---|---|---|
| Q1–8 · Theory and conceptual depth | 25% | `33233322` | `33233322` | `32232221` |
| Q9–17 · Teaching how to think | 25% | `221011120` | `211011130` | `222011020` |
| Q18–23 · Worked examples | 15% | `121121` | `121221` | `121222` |
| Q24–30 · Interactive visualizations | 10% | `3340333` | `3340333` | `3344333` |
| Q31–36 · Python implementation and tricks | 10% | `222202` | `222102` | `222102` |
| Q37–44 · Practice problems and solutions | 10% | `33233132` | `33233132` | `33233132` |
| Q45–50 · Knowledge assessment and interview readiness | 5% | `201100` | `201100` | `201100` |
| Total | 100% | 46.4 | 46.6 | 45.5 |

Topic diagnostics in the same order as the rubric

- W1–W10 · `1202320013`
- B1–B12 · `211330300122`
- K1–K15 · `020221132111101`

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
