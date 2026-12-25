# Python interview pilots · Three review rounds

[Approved questions](REVIEW.md) · [Baseline scorecard](PILOT-REVIEW.md) · [PR #151](https://github.com/oddcard2/courses/pull/151)

| Lesson | Original | First rewrite | Current | Since rewrite | Since original | Topic checks /4 |
|---|---:|---:|---:|---:|---:|---:|
| Sliding Window | 46.4 | 83.2 | 89.3 | +6.2 | +42.9 | 1.40 → 3.50 → 3.90 |
| Grid BFS | 46.6 | 80.3 | 91.7 | +11.4 | +45.1 | 1.50 → 3.50 → 3.92 |
| 0/1 Knapsack | 45.5 | 86.4 | 91.4 | +5.0 | +45.9 | 1.20 → 3.53 → 3.93 |
| Mean | 46.2 | 83.3 | 90.8 | +7.5 | +44.7 | — |

The largest gain came in Grid BFS. Previously the warehouse supplied the graph. Now a student has to model the lock, identify which return a coordinate-only search rejects and budget memory for the corrected state. The mixed interviews test whether the student makes comparable decisions without a label.

These are editorial ratings by the assistant that made the changes. They describe available teaching and practice. No independent learner outcomes have been measured. The small difference between BFS and knapsack does not establish a meaningful ranking.

## Scope and scoring

Every arrow follows [original db79399](https://github.com/oddcard2/courses/tree/db79399/courses/python-interview) → [first rewrite d1dde18](https://github.com/oddcard2/courses/tree/d1dde18/courses/python-interview) → [current c4b58ad](https://github.com/oddcard2/courses/tree/c4b58ad/courses/python-interview). The two earlier sets of ratings are preserved. This review scores 50 shared questions for each lesson and 37 specialist questions, giving 187 judgments per round. The original 0–4 scale ranges from absent to thoroughly taught, demonstrated and practiced. Each category contributes its mean divided by four times its weight. Topic checks are separate. Differences and means use unrounded values.

| Category /4 | Weight | Window | BFS | Knapsack |
|---|---:|---|---|---|
| Theory and conceptual depth | 25% | 2.63 → 3.63 → 3.63 | 2.63 → 3.63 → 3.88 | 2.13 → 3.75 → 3.75 |
| Teaching how to think | 25% | 1.11 → 3.56 → 3.89 | 1.11 → 2.89 → 3.89 | 1.11 → 3.78 → 4.00 |
| Worked examples | 15% | 1.33 → 3.17 → 3.33 | 1.50 → 3.33 → 3.67 | 1.67 → 3.50 → 3.50 |
| Interactive visualizations | 10% | 2.71 → 3.14 → 3.57 | 2.71 → 3.43 → 3.57 | 3.29 → 3.00 → 3.57 |
| Python implementation | 10% | 1.67 → 3.00 → 3.50 | 1.50 → 3.00 → 3.33 | 1.50 → 3.17 → 3.50 |
| Practice and solutions | 10% | 2.50 → 3.00 → 3.13 | 2.50 → 3.00 → 3.13 | 2.50 → 3.00 → 3.13 |
| Assessment and readiness | 5% | 0.67 → 2.83 → 3.50 | 0.67 → 2.83 → 3.50 | 0.67 → 2.67 → 3.50 |

## Required checks

- **Correctness.** Run `python3 test_course.py` here with Node available. The suite covers 2,847 checks of 20 LeetCode solutions and 900 randomized comparisons of nine interview solutions. Additional checks cover Python repair options, the oracle experiments, visualization data and scheduling. The earlier voucher warning blamed an impossible read on step eight for [2, 3]. The regression checks all 36 ordered pairs from 1 through 6 and distinguishes a previously marked destination from a new error.
- **Conceptual understanding.** In Theory, select Exit exercise. Check whether the student explains a correct maximum with an invalid suffix, a return with a different key state, or a distinct optimal pair of jobs. The new [exercises](assets/exits.js) and [traces](assets/traces.js) make these decisions inspectable. The browser simulates selected repairs. The test suite separately executes Python.
- **Independent discovery.** Use [Mixed interviews](assets/interviews.js) after a delay. Ask a learner to solve an unseen problem without labels, then change one constraint. Compare their first method, rejected alternative, invariant, tested code and adaptation against the [attempt history](assets/attempts.js). Mark each observation independent, prompted or missing. The interface uses self-report and cannot verify external code or spoken answers. Human approval remains pending.

## What still deserves work

1. **Validate transfer.** Have a second reviewer score delayed attempts without seeing the self-ratings. Record the earliest point where the two disagree. Separate fresh problems from retries.
2. **Test implementation from scratch.** Six guided slots per pilot remain intact. The labs overlap #3 and #542. For stronger evidence, collect a working count function, reconstructed route and selected indices on fresh inputs before exposing any example.
3. **Make individual transitions inspectable.** Let students predict one deletion, one rejected edge or one cache hit and compare it with the highlighted Python statement. The current secondary displays group some transitions.
4. **Expand the thinnest variants.** Pair signed-prefix dominance, 0–1 BFS and two-budget DP with a worked trace and a short implementation test each.

## Question-by-question evidence

The notes explain the current rating and the next improvement where the score is below four. The scores describe the whole lesson, including its corresponding mixed cases.

### Theory and conceptual depth · 25%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q1 | Does the lesson explain what problem the algorithm solves and why we need it? | 3 → 4 → 4 | 3 → 4 → 4 | 3 → 4 → 4 | Each opening gives a goal and concrete pressure to optimize. The interviews return to the goal before choosing a method. |
| Q2 | Does it explain the fundamental idea intuitively before introducing formal definitions and code? | 3 → 4 → 4 | 3 → 4 → 4 | 2 → 4 → 4 | Trying clips, walking a board and packing equipment still precede formal notation. |
| Q3 | Are all important concepts introduced with sufficient background, concrete examples and visual explanations? | 2 → 3 → 3 | 2 → 3 → 4 | 2 → 3 → 3 | The two queues and key histories now make state expansion concrete. Signed-prefix dominance and two-resource dependencies still need a visual trace. Animate one deletion and one zero-cost axis. |
| Q4 | Does it explain why the algorithm works, including its invariants, assumptions and correctness? | 3 → 4 → 4 | 3 → 4 → 4 | 3 → 4 → 4 | Proofs now have independent tests, including the weaker record-width claim, indistinguishable graph histories and single-use reads. |
| Q5 | Does it derive time and space complexity step by step? | 3 → 4 → 4 | 3 → 3 → 4 | 2 → 4 → 4 | The new operation counts, state memory slider and dense-versus-split estimates turn derivations into predictions under limits. |
| Q6 | Does it explain the limitations of the algorithm and demonstrate situations where it fails? | 3 → 4 → 4 | 3 → 4 → 4 | 2 → 4 → 4 | Refunds, variable delay and reusable inventory invalidate specific assumptions. Learners must revise the argument. |
| Q7 | Does it explain the important variations of the algorithm and the relationships between them? | 2 → 3 → 3 | 2 → 4 → 4 | 2 → 4 → 4 | The fixed-width contrast includes code, but the bridge from sums to deque extrema is brief. Trace an expiring maximum. Graph and bag variants have working comparisons. |
| Q8 | Can a student understand the lesson without searching for additional explanations elsewhere? | 2 → 3 → 3 | 2 → 3 → 3 | 1 → 3 → 3 | All core tasks have local explanations. A learner meeting a deque or split search for the first time could still need a worked example. Link those modules when available. |

### Teaching how to think · 25%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q9 | Does the lesson demonstrate how someone could discover the algorithm independently? | 2 → 4 → 4 | 2 → 3 → 4 | 2 → 4 → 4 | The lock starts from operations, while the other lessons derive a boundary or a state from repeated work. The mixed tasks withhold the method. |
| Q10 | Does it start with a straightforward brute-force solution and identify its bottlenecks? | 2 → 4 → 4 | 1 → 2 → 3 | 2 → 4 → 4 | Enumeration and subset oracles expose the cost of brute force. BFS counts candidate sequences and has a tiny exhaustive oracle. Show repeated expansion counts at each depth for a fourth point. |
| Q11 | Does it demonstrate several plausible approaches, including unsuccessful ones? | 1 → 4 → 4 | 1 → 4 → 4 | 2 → 4 → 4 | Learners now propose two approaches and must reject one. The guided examples provide models of plausible mistakes. |
| Q12 | Does it explain how to construct counterexamples to incorrect ideas? | 0 → 4 → 4 | 0 → 2 → 4 | 0 → 4 → 4 | The corridor teaches how to split histories, give only one a legal exit and shrink the example. Windows and packing retain their own falsification recipes. |
| Q13 | Does it teach students to use input constraints to narrow down possible algorithms? | 1 → 3 → 4 | 1 → 2 → 4 | 1 → 3 → 4 | The 100,000-charge estimate, 16 MiB wall budget and 30-item split all ask which work fits. |
| Q14 | Does it explain how to recognize the underlying pattern from a problem statement? | 1 → 3 → 4 | 1 → 3 → 4 | 1 → 3 → 4 | The method chooser is followed by uncued transfer. Cases include signed transactions, modular displays and coalitions. |
| Q15 | Does it teach how to distinguish similar patterns and choose between competing algorithms? | 1 → 3 → 4 | 1 → 4 → 4 | 0 → 4 → 4 | The chooser explicitly pits nearby methods against one another. Mixed cases include genuine changes of algorithm. |
| Q16 | Does it demonstrate how changing one constraint can completely change the solution? | 2 → 4 → 4 | 3 → 4 → 4 | 2 → 4 → 4 | Every mixed case changes one condition after the implementation. A response comes before the adaptation discussion. |
| Q17 | Does it explain what a student should try when they are stuck? | 0 → 3 → 3 | 0 → 2 → 4 | 0 → 4 → 4 | Graph learners get a repeatable procedure for breaking a model. DP learners merge histories and seek a collision. Add an equally explicit rescue sequence for signed windows. |

### Worked examples · 15%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q18 | Does the lesson contain enough fully worked examples to demonstrate its major variations? | 1 → 3 → 3 | 1 → 3 → 4 | 1 → 3 → 3 | Signed ledger and schedule examples now have code. A full deque trace and a two-budget backtrack are still missing. The graph cases run through implicit, expanded and weighted search. |
| Q19 | Do examples progress from straightforward applications to less obvious ones? | 2 → 3 → 3 | 2 → 4 → 4 | 2 → 4 → 4 | The graph and DP progressions introduce one new decision at a time. Windows still jumps quickly to historical frequency. Insert a small exact-frequency trace first. |
| Q20 | Does each example demonstrate the complete reasoning process, including how the key insight was discovered? | 1 → 3 → 3 | 1 → 3 → 3 | 1 → 3 → 3 | The main derivations are strong. Some extensions, especially dominance, heap settlement and sparse DP, compress the discovery step. Ask for an intermediate failed design. |
| Q21 | Does the lesson compare different solutions to the same problem and explain their trade-offs? | 1 → 4 → 4 | 2 → 4 → 4 | 2 → 4 → 4 | Both window policies run on the same input. Competing queue keys and scan directions expose different legal futures on identical data. |
| Q22 | Does it include examples where the most obvious application of the algorithm is incorrect? | 2 → 4 → 4 | 2 → 4 → 4 | 2 → 4 → 4 | Three shortcuts fail visibly. One removal overcounts, coordinate-only memory blocks a valid return and an ascending row spends an item again. |
| Q23 | Are worked examples sufficiently different from the practice assignments to preserve independent problem-solving? | 1 → 2 → 3 | 1 → 2 → 3 | 2 → 3 → 3 | Fresh assessments avoid the lab examples. The guided labs still give away much of #3 and #542 and partitioning previews #1049. Use the fresh cases for transfer. |

### Interactive visualizations · 10%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q24 | Does each visualization help explain a genuinely difficult concept? | 3 → 4 → 4 | 3 → 4 → 4 | 3 → 4 → 4 | The new displays address failures hidden by the final number, a collapsed state and repeated calls. |
| Q25 | Can students inspect every important algorithmic state and understand why it changes? | 3 → 3 → 3 | 3 → 3 → 3 | 3 → 2 → 3 | The voucher trace now distinguishes causes. Some intermediate steps remain grouped. Add per-removal, per-edge and per-cache-hit stepping. |
| Q26 | Can students modify inputs and experiment with edge cases? | 4 → 4 → 4 | 4 → 4 → 4 | 4 → 4 → 4 | Each lab still accepts changed inputs. The secondary views vary budget, search depth, memory allowance and capacity. |
| Q27 | Can students compare correct and incorrect approaches visually? | 0 → 2 → 4 | 0 → 4 → 4 | 4 → 3 → 4 | The two shrink policies, two visit keys and opposite DP scans now give direct, causal comparisons. |
| Q28 | Are visualizations synchronized with Python code and textual explanations? | 3 → 3 → 3 | 3 → 3 → 3 | 3 → 2 → 3 | Corrected voucher labels agree with the Python update. Secondary displays do not highlight a corresponding Python line. Link each decision to its update. |
| Q29 | Does the lesson ask students to predict what will happen before revealing the next step? | 3 → 3 → 3 | 3 → 3 → 3 | 3 → 3 → 3 | Exit tasks require predictions. Ordinary lab steps can still be advanced immediately. Add a prediction at the first divergent transition. |
| Q30 | Does every visualization explain what students should experiment with and what they should notice? | 3 → 3 → 4 | 3 → 3 → 4 | 3 → 3 → 4 | Specific experiments identify what to vary and what to observe. Examples include pop three and the repeated call at capacity six. |

### Python implementation · 10%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q31 | Does the lesson explain how to translate the conceptual algorithm into Python code incrementally? | 2 → 3 → 3 | 2 → 3 → 3 | 2 → 4 → 4 | DP supports a sequence of executable implementations. Windows and graphs offer selected-line repairs. Ask learners to build a whole loop incrementally. |
| Q32 | Does it provide reusable implementation templates and explain when to modify them? | 2 → 3 → 3 | 2 → 3 → 3 | 2 → 3 → 3 | Code and repair prompts support reuse. Add a blank function with just its contract to check template recall beyond selecting a line. |
| Q33 | Does it introduce relevant Python standard-library tools and explain their internal behavior where useful? | 2 → 2 → 3 | 2 → 3 → 3 | 2 → 3 → 3 | The new slice and key count clarifies lookup costs. Include an instrumented comparison of lookup, frontier and cache operations to make these costs observable. |
| Q34 | Does it explain hidden performance costs, such as slicing, copying, hashing and list operations? | 2 → 3 → 4 | 1 → 3 → 3 | 1 → 2 → 3 | The window comparison quantifies copying before hashing. For graphs and DP measure path-copy allocations and shift work across input sizes. |
| Q35 | Does it demonstrate common implementation mistakes using actual incorrect code? | 0 → 3 → 4 | 0 → 3 → 4 | 0 → 3 → 4 | Learners can run a failing snippet, select a repair and retest. Each alternative has a concrete distinguishing case. |
| Q36 | Does it teach debugging strategies, boundary testing and how to verify an optimized implementation against brute force? | 2 → 4 → 4 | 2 → 3 → 4 | 2 → 4 → 4 | All three now use independent small-case checks. The corridor compares the queue against exhaustive legal paths. Window checks separate invariants from outputs. |

### Practice and solutions · 10%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q37 | Does the practice set cover all important techniques introduced in the lesson? | 3 → 2 → 3 | 3 → 2 → 3 | 3 → 2 → 3 | Exit tasks now test counting, path recovery and distinct witnesses. Require executable submissions for these extra objectives to check work beyond predictions. |
| Q38 | Does each successive problem introduce a meaningful new challenge? | 3 → 3 → 3 | 3 → 3 → 3 | 3 → 3 → 3 | The new pool adds difficulty through changed constraints. Some guided slots still repeat a decision. Ask the learner to name the difference from the preceding task. |
| Q39 | Can students solve the assigned problems using the theory taught in this and preceding lessons? | 2 → 3 → 3 | 2 → 3 → 3 | 2 → 3 → 3 | The historical maximum and signed partition proof are available before the solution. Add a short prerequisite check before the harder assignments. |
| Q40 | Do progressive hints help students discover the solution without revealing it prematurely? | 3 → 3 → 3 | 3 → 3 → 3 | 3 → 3 → 3 | Three hints remain available per task. Mixed hints wait for a proposal. Some guided first questions still name the needed representation. Offer a cue-free first screen there too. |
| Q41 | Does every solution explain how to arrive at the algorithm, why it works and how to implement it? | 3 → 3 → 3 | 3 → 3 → 3 | 3 → 3 → 3 | The new reference answers give reasoning, code, tests and costs. Add a trace of how a difficult intermediate representation becomes a Python loop for each advanced variant. |
| Q42 | Are alternative solutions discussed when they provide additional educational value? | 1 → 3 → 3 | 1 → 3 → 3 | 1 → 3 → 3 | Counterexamples explain the trade-offs. Run reference and alternative implementations on the same data for more assignments. |
| Q43 | Does every problem include interesting edge cases and interview follow-up questions? | 3 → 4 → 4 | 3 → 4 → 4 | 3 → 4 → 4 | The existing 20 cases retain edge tests and follow-ups. Each new case also has runnable tests and a changed condition. |
| Q44 | Are there opportunities to combine the current technique with previously learned algorithms? | 2 → 3 → 3 | 2 → 3 → 3 | 2 → 3 → 3 | The interviews combine several techniques. Add a cumulative task combining two pilot methods in one implementation. |

### Assessment and readiness · 5%

| ID | Approved question | Window | BFS | Knapsack | Current evidence and remaining gap |
|---|---|---|---|---|---|
| Q45 | Does the lesson contain questions that test understanding beyond memorizing algorithm templates? | 2 → 3 → 4 | 2 → 3 → 4 | 2 → 3 → 4 | The prediction, rejection, proof and adaptation steps elicit explanations beyond multiple choice. |
| Q46 | Can students identify errors in deliberately incorrect implementations? | 0 → 3 → 4 | 0 → 3 → 4 | 0 → 3 → 4 | Each repair requires distinguishing a defective implementation from a working one on several inputs. |
| Q47 | Can students explain the algorithm and its correctness aloud to an interviewer? | 1 → 3 → 3 | 1 → 3 → 3 | 1 → 3 → 3 | The timed format asks for an oral defense and written proof. Add a sample spoken exchange with an interviewer interrupting a faulty assumption. |
| Q48 | Can students adapt the algorithm to an unfamiliar problem with different constraints? | 1 → 3 → 4 | 1 → 3 → 4 | 1 → 2 → 4 | Changed constraints and unfamiliar problem settings now require revised approaches in every topic. This rates the exercise design, not observed performance. |
| Q49 | Does the lesson finish with a concise summary of recognition signals, key ideas, templates and common mistakes? | 0 → 3 → 3 | 0 → 3 → 3 | 0 → 3 → 3 | Retrieval precedes the summary. Add one compact from-memory implementation prompt to the recap. |
| Q50 | Can students assess whether they have mastered the topic and identify what they need to revisit? | 0 → 2 → 3 | 0 → 2 → 3 | 0 → 2 → 3 | First selections, later solves, prompts, self-ratings and dates are separate. Validate self-ratings with an independent review of delayed attempts. |

### Sliding Window

| ID | Approved question | Score | Current evidence and remaining gap |
|---|---|---|---|
| W1 | Does the lesson explain fixed-size and variable-size windows and how they differ? | 1 → 3 → 4 | A fixed-width minimum now has a runnable comparison with negative costs. The first departure is fixed by length. |
| W2 | Does it explain the general mathematical condition that makes shrinking a window safe? | 2 → 4 → 4 | Permanent discard follows from nonnegative extensions and is tested with refunds. |
| W3 | Does it distinguish maximum valid window problems from minimum satisfying window problems? | 0 → 4 → 4 | Maximum and minimum variants measure on opposite sides of repair, including the studio follow-up. |
| W4 | Does it explain why some implementations use while and others use if? | 2 → 3 → 4 | The paired replay and 6,825-case audit distinguish a valid suffix from a record width. |
| W5 | Does it teach different ways to maintain window state, including sets, frequency dictionaries, sums and last-seen indices? | 3 → 4 → 4 | Multiple implementations and the artist limit use sets, counts, sums and last positions. |
| W6 | Does it explain how to count subarrays satisfying a condition? | 2 → 4 → 4 | The interview and repair count all valid suffixes. A correct maximum cannot hide a bad count. |
| W7 | Does it introduce the technique of calculating exactly K using at most K and at most K−1? | 0 → 3 → 4 | AAB tests exactly one and exactly zero, supplementing the earlier two-label subtraction. |
| W8 | Does it compare sliding windows with prefix sums, two pointers and monotonic queues? | 0 → 3 → 4 | The chooser contrasts signed sums, threshold search and fixed extrema with moving boundaries. Ordered pair elimination has a separate example. |
| W9 | Does it explain the subtle optimization involving a historical maximum frequency in LeetCode 424? | 1 → 3 → 3 | AABAB now has a witness argument before #424. Ask for the first stale step on a different string to check independent understanding. |
| W10 | Does it prove why two nested loops can still have linear complexity? | 3 → 4 → 4 | One-way movements bound total operations even with long individual repairs. |

### Grid BFS

| ID | Approved question | Score | Current evidence and remaining gap |
|---|---|---|---|
| B1 | Does the lesson explain how to recognize and construct a graph from a real problem? | 2 → 3 → 4 | The lock and control panel require state construction from legal operations. |
| B2 | Does it explain explicit and implicit graphs? | 1 → 3 → 4 | The tiny board now asks for both representations and checks their neighbor sets in Python. |
| B3 | Does it derive BFS from the idea of exploring increasing distances? | 1 → 4 → 4 | The frontier is derived from arrivals and reused for unfamiliar moves. |
| B4 | Does it prove why BFS finds shortest paths in unweighted graphs? | 3 → 4 → 4 | The distance argument is reinforced by both route comparison and the cost change. |
| B5 | Does it explain when to mark a vertex as visited and what happens if we do it too late? | 3 → 4 → 4 | Enqueue marking is contrasted with duplicate entries in the pop-check repair. |
| B6 | Does it compare BFS with DFS using the same example? | 0 → 4 → 4 | The same map and neighbor order yield routes of lengths seven and three. |
| B7 | Does it explain single-source and multi-source BFS and derive the latter from the former? | 3 → 4 → 4 | The editable source set and nearest-leak choice test simultaneous initialization. |
| B8 | Does it teach path reconstruction using parent pointers? | 0 → 3 → 4 | The corridor requires an actual route. Both histories show parents and the courier follow-up asks for reconstruction. |
| B9 | Does it explain situations where a state requires additional information beyond coordinates? | 0 → 3 → 4 | The precise rejected return, permit problem and memory slider link state choice to legal futures. |
| B10 | Does it explain when to switch to 0-1 BFS or Dijkstra’s algorithm? | 1 → 3 → 3 | Students choose among FIFO, a deque and a heap and see a weighted implementation. Require a complete runnable 0–1 conversion too. |
| B11 | Does it address four-directional and eight-directional movement, obstacles and disconnected components? | 2 → 4 → 4 | Directional rules and disconnected cases are exercised in the board and assignments. |
| B12 | Does it explain both O(V + E) and O(rows × columns) complexity? | 2 → 3 → 4 | The state slider quantifies RC(k + 1). A four-edge bound connects the grid to general graph complexity. |

### 0/1 Knapsack

| ID | Approved question | Score | Current evidence and remaining gap |
|---|---|---|---|
| K1 | Does the lesson explain the original knapsack problem before introducing its variations? | 0 → 4 → 4 | Equipment sets up value maximization before feasibility and other objectives. |
| K2 | Does it derive dynamic programming from exhaustive recursion? | 2 → 4 → 4 | The call tree exposes the work before memoization. |
| K3 | Does it demonstrate overlapping subproblems visually? | 0 → 3 → 4 | The four views connect repeated arguments, cache hits, unique dependencies and table cells. |
| K4 | Does it explain how to choose state variables and define their exact meaning? | 2 → 4 → 4 | Removing either coordinate produces a collision. The schedule demands distinct item identities. |
| K5 | Does it derive the recurrence from the available decisions? | 2 → 4 → 4 | Skip and take partition the feasible solutions and give a replacement proof. |
| K6 | Does it explain base cases and initialization in detail? | 1 → 4 → 4 | The exact-fill toggle and one-minute schedule distinguish impossible from zero. |
| K7 | Does it demonstrate the progression from recursion to memoization, two-dimensional tabulation and one-dimensional optimization? | 1 → 4 → 4 | Executable implementations and the linked views connect recursion to compressed storage. |
| K8 | Does it explain why iteration order becomes important after memory optimization? | 3 → 3 → 4 | The repaired narration distinguishes carried and newly contaminated values and the repair checks both loop direction and endpoint. |
| K9 | Does it compare 0/1 knapsack with unbounded knapsack? | 2 → 3 → 4 | Paper rolls make reuse optimal. A changed inventory reverses the safe order. |
| K10 | Does it distinguish reachability, counting, minimization and maximization problems? | 1 → 3 → 4 | The archive, ballot, vouchers and schedule exercise different aggregation rules. |
| K11 | Does it explain exact-capacity versus at-most-capacity formulations? | 1 → 4 → 4 | The one-minute contrast complements the table toggle and deadline challenge. |
| K12 | Does it demonstrate how to transform apparently unrelated problems into knapsack problems? | 1 → 4 → 4 | Signed assignments and team imbalance now include a proof that collision schedules can realize an optimal split. |
| K13 | Does it explain multidimensional knapsack? | 1 → 3 → 3 | A zero-cost coordinate is traced and quizzed. Add a manipulable two-axis table where either loop can be reversed. |
| K14 | Does it teach solution reconstruction? | 0 → 3 → 4 | The schedule checks distinct indices and optimality before comparing a backtrack. Archive transfer adds a tie rule. |
| K15 | Does it explain pseudo-polynomial complexity and when alternative approaches are preferable? | 1 → 3 → 4 | The chooser forces a numerical decision between dense states and a half split under 256 MiB. |
