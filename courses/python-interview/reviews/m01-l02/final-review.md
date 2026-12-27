# m01-l02 · Two pointers and k-sum · 2026-12-27

Agent D, independent candidate assessment of `78e483a085a15482fd44384cb15b80ddab6ec4f3`. I used [REVIEW.md](../../REVIEW.md) at `d5df055`, the [lesson guide](../../LESSON-GUIDE.md) and [P1–P8](topic-questions.md). I reviewed an isolated export before seeing other assessments or the author's responses. All 58 questions apply. The intended reader knows Python and has completed Hash tables and counting.

**97.0/100.** The strongest teaching move is asking which other pairs a single comparison settles. The same question gives a count under a cap, a reason to keep a miss when optimizing, and a way to challenge sorting when positions matter. The main limit on independent discovery is the similarity between the worked exact-sum searches and several credited assignments.

## Item evidence

Part numbers refer to Theory. A folded teaching explanation can prepare a learner for a later task. A practice solution is evidence of solution quality only. The last column identifies the likely error and a specific change for each rating below four.

| ID | Rating /4 | Evidence | Risk and suggested change |
|---|---|---|---|
| Q1 | 4 | Part 1 asks for a count over 100,000 signed adjustments with reusable positions. Part 2 prices the double loop at 4,999,950,000 comparisons. The lab tests the replacement. | — |
| Q2 | 4 | The largest partner for −2 answers four questions at once. A triangle of sums comes before the formal invariant and the folded implementation. | — |
| Q3 | 3 | The triangle, suffix traces and call table make bounds and duplicate choices visible. Part 8 explains the two sensor objectives entirely in prose. | A learner could reverse the wrong bound. Show the three cells for [2, 9, 1] with one column for each score, then ask which bound is fixed. |
| Q4 | 4 | Parts 3–4 classify both sides of the inequality, initialize the count outside the triangle, preserve disjointness and terminate with no cells. The debug assertion tests conservation. | — |
| Q5 | 4 | Part 4 counts width reductions, Part 6 sums shrinking scans and Part 7 separates sorting, prefix work, stack, path and output copies. The #18 extension prices two input sizes. | — |
| Q6 | 4 | [1, 9, 2] breaks the row maximum, [4, 1] breaks directed order after sorting, and the product exercise reverses an inequality at −4. | — |
| Q7 | 4 | Parts 5–8 change equality output, arity and objective. The #15 extension reverses the duplicate policy for index counts. | — |
| Q8 | 4 | Part 2 explains first-failure search locally. Part 4 contrasts endpoints with runs and links the earlier hash lesson and later windows. Python tricks supplies the pair generator required by Part 7. | — |
| Q9 | 4 | The cold count leads to rows, the first unaffordable partner and reuse of its boundary. The exit asks for a new growing prefix. | — |
| Q10 | 4 | Part 2 derives the triangular number and explains why even early failure stopping saves nothing when all pairs fit. The folded slow_cap remains usable as an oracle. | — |
| Q11 | 4 | The complement key 7 misses 1, 1 and 4. Independent row bisection works but repeats probes. The method selector changes which of these tools wins. | — |
| Q12 | 4 | Part 3 puts a required pair in a discarded cell. Three entries suffice to break moving both bounds and two cannot. The learner then attacks the oversized case. | — |
| Q13 | 4 | The initial limit eliminates pair enumeration. #167 imposes constant extra space. #18 asks which work and storage budgets hold for 200 and 2,000 entries. | — |
| Q14 | 4 | Parts 1 and 4 ask whether intervening entries count. Part 8 finds forced partners even in text. The exit selector contrasts a window with an endpoint gap. | — |
| Q15 | 4 | Five choices distinguish a full cap scan, a single row, live exact queries, a contiguous budget and ordered gaps. Clock drift tests preservation of event identity. | — |
| Q16 | 4 | Changing the archive output to distinct values requires compressed runs and special handling of doubled values. The gap rewrite changes integer arithmetic to fractional comparisons. | — |
| Q17 | 4 | Draw the discarded cells, force a witness into one and explain the obstructing inequality. Part 3, the product challenge and the debug check each support this recovery move. | — |
| Q18 | 4 | The cap, exact multiplicities, anchored triples, four-choice recursion and closest pair all include concrete intermediate decisions. Sensors add a positional bound. | — |
| Q19 | 4 | The learner moves from a four-comparison hand trace to equality runs, nested suffixes and optimization where an unsuccessful comparison may be the winner. | — |
| Q20 | 3 | Part 8 walks through 11, 14 and 12 and explains dominance. It starts by offering precisely those candidates. | A learner may follow that path without discovering why it starts there. First ask them to select the first cell from all six pairs and disprove keeping only undershoots. |
| Q21 | 4 | Parts 2–4 compare exhaustive search, complement lookup, per-row bisection and the scan on one bill. Part 5 offers a second exact-count method using two caps. | — |
| Q22 | 4 | Moving both ends loses (2, 3). Deleting duplicates first erases (1, 1, 2) at target 4. The sensor example changes optimum from 18 to 2 after sorting. | — |
| Q23 | 3 | The gap and clock exercises require fresh decisions. Part 5 nearly solves #167, and the generator plus generic recursion already solves the cores of #15 and #18. | A direct translation can look like discovery. Before the generic code, ask for a contract where equal values are allowed but two chosen indices may never be adjacent. Have learners specify how to restrict the suffix. |
| Q24 | 4 | The grid shows why a counted cell can survive rejection of its column. The anchor view separates index matches from emitted values. The exit isolates equality from repetition. | — |
| Q25 | 4 | At line 5 the counted row remains under L. Line 6 moves L. The suffix detail shows individual skips and both guard failures. The exit slider exposes each incoming end. | — |
| Q26 | 3 | The bill and anchor widgets accept edits including empty and all-equal inputs. The exit comparison offers seven fixed inputs. | Learners cannot test their own minimal failing gap in the comparison. Add an editable sorted list and threshold alongside the presets, e.g. [0, 0, 3] at 3. |
| Q27 | 4 | The exit at right index 3 shows additions of 1, 2 and 3 on the same readings. The anchor display compares deleting repeated inputs against preserving positions. | — |
| Q28 | 4 | At step 8 the old (0, 4) remains counted and three cells are crossed out. The highlighted decrement and count 4 agree. All 21 repair/preset combinations matched executed Python. | — |
| Q29 | 4 | The cold count, lab corner prompt, folded suffix and exit argument all precede their respective results. The exit specifically asks for the first 5's contribution. | — |
| Q30 | 4 | What to notice directs the reader to label equal 1s, predict the lost pair on [1, 2, 3], inspect run stops at target 6 and pause at index 2 before the exit divergence. | — |
| Q31 | 4 | Part 4 maps initialization, guard and old width to lines of under. Part 7 traces append, recursive call and pop before trying a sibling. | — |
| Q32 | 4 | The optional start index makes under reusable in triples_under. The sorted value_pairs generator supplies the recursive base. Part 5 explains when to change match handling. | — |
| Q33 | 4 | Python tricks demonstrates lexicographic tuple sorting, suffix bounds in bisect_right and position-based combinations. The exit compares Decimal from text against binary floats. | — |
| Q34 | 4 | Tricks counts copied suffix references and mentions front shifts and merge storage. Part 7 distinguishes a shared path from fresh answer lists. | — |
| Q35 | 4 | Part 7 shows the broken i > 0 test. The exit runs an if and a strict comparison against a correct while. Debugging asks the learner to add a second decrement. | — |
| Q36 | 4 | checked_cap enumerates positions and checks the total plus remaining valid cells after every move. Its short exhaustive sweep includes duplicates, negatives and impossible caps. | — |
| Q37 | 3 | The six assignments cover forced matches, witness search, dominance, unique outputs, closest and deeper anchors. They omit a full implementation of the central cap-counting variation. | A learner could finish the slots without writing a range counter. Add an optional code-and-test extension to #167 asking for an inclusive range count with two cap searches. |
| Q38 | 4 | #125 filters, #167 returns positions, #11 proves an area bound, #15 removes duplicate results, #16 ranks misses and #18 must preserve a repeated second choice. | — |
| Q39 | 4 | Forced text partners, outer sum bounds, positional scores, prefix choices and tie handling all appear before practice. The only prior storage technique required is hashing. | — |
| Q40 | 4 | All 18 hints progress from a question to a property to an update. #11 starts with the tallest two, then limits a shorter endpoint, then states the move. | — |
| Q41 | 4 | The six solutions pair executable code with reasons. Examples include the forced elif chain in #125, impossible initial best in #16 and increasing indices in #18. | — |
| Q42 | 3 | #167 contrasts three strategies and #18 explains a disjoint pair table. #15 mentions a per-anchor seen set without demonstrating the duplicate cost. | A learner may think a set of seen inputs also deduplicates output. Trace a fixed −2 with suffix [0, 0, 2, 2], then compare storing canonical results against skipping sorted runs. |
| Q43 | 4 | Each solution has edge inputs and a further question with a folded answer. Examples include punctuation, duplicate witnesses, zero area, early breaks, tied sums and overlapping pairs. | — |
| Q44 | 4 | The signed product repair uses a set. #18 requires deciding which earlier pair sums can be stored. Clock drift recovers prior offset frequencies. | — |
| Q45 | 4 | The quiz asks about a lost witness, equal-value multiplicities and scoring an overshoot. The archive asks for a fresh output contract and proof. | — |
| Q46 | 4 | Learners identify the skipped second 1 in Part 7 and run three real Python replacements in the gap task, including the equality-only separator [0, 3]. | — |
| Q47 | 4 | The archive requests a spoken baseline, failure, invariant, cost and test before comparison. The mixed interview commits the rejected idea and proof separately. | — |
| Q48 | 4 | Clock agreement requires a new two-list elimination and then a direction constraint. Clock drift shares the setting but changes the usable state and later the tolerance. | — |
| Q49 | 4 | Recall before looking asks for the signal, state, order and a failing input. The summary includes width, scoring before moving, suffixes, repeats and costs. | — |
| Q50 | 4 | Quiz first choices survive retry. Saved assisted and independent attempts remain distinct. The mixed comparison identifies the first weak stage and schedules review. | — |

## Topic checks

| ID | Rating /4 | Evidence before solutions and reinforcement | Risk and suggested change |
|---|---|---|---|
| P1 | 4 | Parts 2 and 4 contrast ordered affordability, exact keys and contiguous runs. Exit selections and the two clock cases require choosing again. | — |
| P2 | 4 | Parts 2–3 draw the live triangle and prove both extreme sums. The lab shows the first rejection. #167 asks for a certified group of misses. | — |
| P3 | 4 | At target 6 the second bill has one immediate witness, two unique value pairs and five index pairs. The #15 challenge asks for index triples with repeated anchors. | — |
| P4 | 4 | Refunds preserve numeric order. Sorting [4, 1] changes a directed difference. Records retain distinct positions for equal 7s. The lab covers an empty list and a singleton. #167 requires distinct indices. | — |
| P5 | 4 | Parts 6–7 use earliest equal siblings, induction on remaining slots and a repeated 1 across depths. The #18 starter tests illegal pair overlap. | — |
| P6 | 4 | Part 8 scores misses before removing them and reverses the sensor bound while keeping original widths. #11 asks for an upper bound and #16 for a feasible initial score. | — |
| P7 | 4 | Parts 4, 6 and 7 count width reductions, suffix scans, prefix levels and answer copies. Tricks prices slices. The #18 variant requires explicit work and storage estimates. | — |
| P8 | 4 | The exit turns a formerly wrong strict comparison into a useful subtraction. The archive, #15 variant and changed clock constraints require new arguments before model answers. | — |

## Scoring and criteria

| Category | Weight | Count | Sum / maximum | Mean /4 | Points |
|---|---|---|---|---|---|
| Theory Q1–8 | 25 | 8 | 31/32 | 3.88 | 24.21875 |
| Teaching how to think Q9–17 | 25 | 9 | 36/36 | 4.00 | 25 |
| Worked examples Q18–23 | 15 | 6 | 22/24 | 3.67 | 13.75 |
| Visualizations Q24–30 | 10 | 7 | 27/28 | 3.86 | 135/14 |
| Python Q31–36 | 10 | 6 | 24/24 | 4.00 | 10 |
| Practice Q37–44 | 10 | 8 | 30/32 | 3.75 | 9.375 |
| Assessment Q45–50 | 5 | 6 | 24/24 | 4.00 | 5 |

Overall **97.0/100**. Topic diagnostics **32/32, mean 4.00/4** separately. I applied all thresholds before rounding.

| Criterion | Exact result | Status |
|---|---|---|
| Overall ≥ 90 | 21725/224 | Met |
| Theory ≥ 3.5 | 31/8 | Met |
| Teaching how to think ≥ 3.5 | 36/9 | Met |
| Each other mean ≥ 3 | 22/6, 27/7, 24/6, 30/8, 24/6 | Met |
| Every applicable question ≥ 2 | Minimum Q = 3 and minimum P = 4 | Met |
| Unresolved critical correctness issues = 0 | 0 found | Met |

## Verification

**Implementation correctness.** From the course directory, `python3 test_course.py` passed 39,025 solution checks across 32 problems plus lab comparisons. I inspected the six Python methods and ran an additional seeded comparison (seed 78, 1,000 arrays of length 4–14). The 5,127 solution checks included 189 unique-witness #167 inputs and 938 unique-optimum #16 inputs. For each of #125, #11, #15 and #18 I checked 1,000 cases. I compared normalized text, maximum area, original one-based positions, sums and full deduplicated result collections with independent references. I also checked both archive counts, the #15 index variant and both clock models against enumeration. No mismatches.

**Rendered behavior.** I served the isolated export on a temporary loopback port and used Playwright with Chrome at 390 and 1280 px in light and dark themes. On each configuration I tested Theory, lab, tricks, practice list and all six details, review queue, mixed home and interviews 12–13. Keyboard actions included entering counts, opening reveals, selecting methods, moving sliders, editing inputs, stepping both ways, restarting, changing speed and toggling playback. I saw no console or page errors or document overflow on the tested views.

- The trial responded differently to 5 and 7. The anchor count stayed hidden until requested. Editing cleared the output. At target 6, anchor 0's hit moved through (3, 5), (4, 5) and (4, 4). At target 4 the output retained (1, 1, 2).
- I compared highlighted lines, counts, bounds and counted cells throughout seven lab inputs with an independent sequence and executed the displayed Python. Cases included the default, seven signed entries, all equal, all failing, the move-both counterexample, a singleton and empty input. An unsorted edit was blocked.
- I entered a prediction before opening the exit. At the first 5 the if, strict while and inclusive while gave 1, 2 and 3. At the last 5 their totals were 3, 4 and 6. I ran all three rendered replacements as Python against all seven presets and checked the displayed totals.
- I opened every hint, solution, follow-up and optional comparison. A guided solve and fresh retry retained separate evidence across reloads. Quiz retries preserved first choices. In both mixed cases I submitted a proposal, tested a short implementation externally, compared the changed condition and exercised prompted and unprompted rating paths. The final algorithm cue removed independent coding credit after reload.

**Scope limits.** I did not submit to LeetCode or recheck live availability, run a timed mock to expiry, wait for due dates, test other browser engines, or test assistive technology. The isolated export has no Git history for a comparison against origin/main. The integration owner should check the final branch diff.

**Conceptual understanding.** A sufficient defense would show that the corner bounds the whole live row from above and column from below. Classify only that group. On [1, 2, 3] at 5 the rightmost 3 still participates in (2, 3) after the first row contributes two. A second test is to explain why choosing the second 1 at a deeper level differs from choosing it as a sibling. The material supports both explanations. No learner supplied a defense during this review.

**Delayed independence remains unverified.** My scripted attempts test the interface. No learner, elapsed delay, observer ratings or self-rating comparison are available. The first missing skill is unknown. A human reviewer should ask for the defense and counterexample above, then give an unseen unlabeled variant after a delay. Record clarification, alternatives and rejection, proof, tested code with bounds, and adaptation as independent, prompted or missing. Compare first attempts with self-ratings and identify the earliest disagreement before reviewing retries. The six teaching suggestions above are for the author. The lesson should remain in review pending human judgment.
