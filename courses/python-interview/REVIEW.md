# Python interview lesson review

> After studying this lesson, could a student discover, implement and defend a solution to a previously unseen problem without knowing its algorithm tag?

Apply Q1–Q50 and the relevant topic questions to the full learner journey. Give credit for explanations available before opening a solution when assessing independent problem solving. Aim for three to five worked examples, adjusted to the topic. Check whether different ideas warrant separate visualizations. When a neighboring lesson owns a technique, look for enough intuition and a specific cross-reference.

| Score | Evidence |
|---|---|
| 0 | Missing |
| 1 | Mentioned briefly |
| 2 | Explained but insufficient for independent application |
| 3 | Well explained with examples |
| 4 | Thoroughly explained, demonstrated and reinforced through practice |

For each weakness, record the evidence, why it matters, what students may struggle with and the specific explanation, example, visualization or exercise to add. Compute the average applicable question score per category, divide by four and multiply by the category weight. Sum the results. Topic questions diagnose gaps separately to avoid double counting.

**Mandatory checks.** Regardless of the score, verify correctness, conceptual understanding and independent problem solving. Ask a learner to solve an unfamiliar variant and defend it before granting final approval. Document missing evidence.

[Review of the original pilots](PILOT-REVIEW.md)

## Theory and conceptual depth · 25%

- **Q1.** Does the lesson explain what problem the algorithm solves and why we need it?
- **Q2.** Does it explain the fundamental idea intuitively before introducing formal definitions and code?
- **Q3.** Are all important concepts introduced with sufficient background, concrete examples and visual explanations?
- **Q4.** Does it explain why the algorithm works, including its invariants, assumptions and correctness?
- **Q5.** Does it derive time and space complexity step by step?
- **Q6.** Does it explain the limitations of the algorithm and demonstrate situations where it fails?
- **Q7.** Does it explain the important variations of the algorithm and the relationships between them?
- **Q8.** Can a student understand the lesson without searching for additional explanations elsewhere?

## Teaching how to think · 25%

- **Q9.** Does the lesson demonstrate how someone could discover the algorithm independently?
- **Q10.** Does it start with a straightforward brute-force solution and identify its bottlenecks?
- **Q11.** Does it demonstrate several plausible approaches, including unsuccessful ones?
- **Q12.** Does it explain how to construct counterexamples to incorrect ideas?
- **Q13.** Does it teach students to use input constraints to narrow down possible algorithms?
- **Q14.** Does it explain how to recognize the underlying pattern from a problem statement?
- **Q15.** Does it teach how to distinguish similar patterns and choose between competing algorithms?
- **Q16.** Does it demonstrate how changing one constraint can completely change the solution?
- **Q17.** Does it explain what a student should try when they are stuck?

## Worked examples · 15%

- **Q18.** Does the lesson contain enough fully worked examples to demonstrate its major variations?
- **Q19.** Do examples progress from straightforward applications to less obvious ones?
- **Q20.** Does each example demonstrate the complete reasoning process, including how the key insight was discovered?
- **Q21.** Does the lesson compare different solutions to the same problem and explain their trade-offs?
- **Q22.** Does it include examples where the most obvious application of the algorithm is incorrect?
- **Q23.** Are worked examples sufficiently different from the practice assignments to preserve independent problem-solving?

## Interactive visualizations · 10%

- **Q24.** Does each visualization help explain a genuinely difficult concept?
- **Q25.** Can students inspect every important algorithmic state and understand why it changes?
- **Q26.** Can students modify inputs and experiment with edge cases?
- **Q27.** Can students compare correct and incorrect approaches visually?
- **Q28.** Are visualizations synchronized with Python code and textual explanations?
- **Q29.** Does the lesson ask students to predict what will happen before revealing the next step?
- **Q30.** Does every visualization explain what students should experiment with and what they should notice?

## Python implementation and tricks · 10%

- **Q31.** Does the lesson explain how to translate the conceptual algorithm into Python code incrementally?
- **Q32.** Does it provide reusable implementation templates and explain when to modify them?
- **Q33.** Does it introduce relevant Python standard-library tools and explain their internal behavior where useful?
- **Q34.** Does it explain hidden performance costs, such as slicing, copying, hashing and list operations?
- **Q35.** Does it demonstrate common implementation mistakes using actual incorrect code?
- **Q36.** Does it teach debugging strategies, boundary testing and how to verify an optimized implementation against brute force?

## Practice problems and solutions · 10%

- **Q37.** Does the practice set cover all important techniques introduced in the lesson?
- **Q38.** Does each successive problem introduce a meaningful new challenge?
- **Q39.** Can students solve the assigned problems using the theory taught in this and preceding lessons?
- **Q40.** Do progressive hints help students discover the solution without revealing it prematurely?
- **Q41.** Does every solution explain how to arrive at the algorithm, why it works and how to implement it?
- **Q42.** Are alternative solutions discussed when they provide additional educational value?
- **Q43.** Does every problem include interesting edge cases and interview follow-up questions?
- **Q44.** Are there opportunities to combine the current technique with previously learned algorithms?

## Knowledge assessment and interview readiness · 5%

- **Q45.** Does the lesson contain questions that test understanding beyond memorizing algorithm templates?
- **Q46.** Can students identify errors in deliberately incorrect implementations?
- **Q47.** Can students explain the algorithm and its correctness aloud to an interviewer?
- **Q48.** Can students adapt the algorithm to an unfamiliar problem with different constraints?
- **Q49.** Does the lesson finish with a concise summary of recognition signals, key ideas, templates and common mistakes?
- **Q50.** Can students assess whether they have mastered the topic and identify what they need to revisit?

## Sliding Window

- **W1.** Does the lesson explain fixed-size and variable-size windows and how they differ?
- **W2.** Does it explain the general mathematical condition that makes shrinking a window safe?
- **W3.** Does it distinguish maximum valid window problems from minimum satisfying window problems?
- **W4.** Does it explain why some implementations use while and others use if?
- **W5.** Does it teach different ways to maintain window state, including sets, frequency dictionaries, sums and last-seen indices?
- **W6.** Does it explain how to count subarrays satisfying a condition?
- **W7.** Does it introduce the technique of calculating exactly K using at most K and at most K−1?
- **W8.** Does it compare sliding windows with prefix sums, two pointers and monotonic queues?
- **W9.** Does it explain the subtle optimization involving a historical maximum frequency in LeetCode 424?
- **W10.** Does it prove why two nested loops can still have linear complexity?

## Graph BFS

- **B1.** Does the lesson explain how to recognize and construct a graph from a real problem?
- **B2.** Does it explain explicit and implicit graphs?
- **B3.** Does it derive BFS from the idea of exploring increasing distances?
- **B4.** Does it prove why BFS finds shortest paths in unweighted graphs?
- **B5.** Does it explain when to mark a vertex as visited and what happens if we do it too late?
- **B6.** Does it compare BFS with DFS using the same example?
- **B7.** Does it explain single-source and multi-source BFS and derive the latter from the former?
- **B8.** Does it teach path reconstruction using parent pointers?
- **B9.** Does it explain situations where a state requires additional information beyond coordinates?
- **B10.** Does it explain when to switch to 0-1 BFS or Dijkstra’s algorithm?
- **B11.** Does it address four-directional and eight-directional movement, obstacles and disconnected components?
- **B12.** Does it explain both O(V + E) and O(rows × columns) complexity?

## 0/1 Knapsack

- **K1.** Does the lesson explain the original knapsack problem before introducing its variations?
- **K2.** Does it derive dynamic programming from exhaustive recursion?
- **K3.** Does it demonstrate overlapping subproblems visually?
- **K4.** Does it explain how to choose state variables and define their exact meaning?
- **K5.** Does it derive the recurrence from the available decisions?
- **K6.** Does it explain base cases and initialization in detail?
- **K7.** Does it demonstrate the progression from recursion to memoization, two-dimensional tabulation and one-dimensional optimization?
- **K8.** Does it explain why iteration order becomes important after memory optimization?
- **K9.** Does it compare 0/1 knapsack with unbounded knapsack?
- **K10.** Does it distinguish reachability, counting, minimization and maximization problems?
- **K11.** Does it explain exact-capacity versus at-most-capacity formulations?
- **K12.** Does it demonstrate how to transform apparently unrelated problems into knapsack problems?
- **K13.** Does it explain multidimensional knapsack?
- **K14.** Does it teach solution reconstruction?
- **K15.** Does it explain pseudo-polynomial complexity and when alternative approaches are preferable?
