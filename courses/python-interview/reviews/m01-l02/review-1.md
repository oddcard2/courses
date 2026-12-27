# m01-l02 · Two pointers and k-sum · 2026-12-27

Agent B · Independent draft assessment · Round 1  
Lesson commit `2b5a25f43e721d1003144ef90384e6459d0b7798` · [Rubric](../../REVIEW.md) at `d5df055` · [Topic questions](topic-questions.md)

I reviewed the isolated export for experienced Python users who have completed Hash tables and counting. I began with Theory and folded help, then inspected the lab, Python tricks, six assignments, exit and both clock interviews. All 58 items apply. No prior reviews or author explanations were consulted.

**94.30/100 editorial score. Return to A for a correction.** The optional gap rewrite needs an integer input contract. The cap trace, the six practice solutions and both mixed models passed the checks below.

## Findings for revision

- **B1 · Correctness · Exit, Optional rewrite.** The task constrains lo and hi to integers but only says readings are nondecreasing. With the repaired helper and displayed rewrite, `gap_range([1, 4.5], 3, 3)` returns **1**. The sole difference is 3.5, so **0** pairs qualify. Gaps strictly between hi and hi + 1 escape cancellation. Specify nondecreasing **integer readings** in the exit and restate the assumption when subtracting. Test a gap exactly hi and another exactly hi + 1. If fractional readings are intended, subtract a count strictly above hi instead. Part 5 already teaches the corresponding distinction for sums.
- **B2 · Method choices.** On “Longest contiguous stretch of nonnegative costs within budget”, selecting “Two forward indices” gives “Try again.” A variable window also uses two forward indices. A learner can reason correctly about motion and miss the intended distinction. Label the options by the state, e.g. “Count eligible earlier endpoints” and “Maintain the sum of a contiguous window”. Explain why only the latter counts interior costs.
- **B3 · Duplicate decisions.** Part 6 shows every successful suffix pair and a deduplicated output. It omits failed comparisons and both pointer jumps. At target 6, after anchor 0, ask which comparison rejects the second 1, then show how one hit on 2 and 3 covers four index choices. At 4 ask why the second 1 must remain. A short stepped table would connect the inspection widget to the optimized generator. Extend the exercise to a fourth position by asking learners to write a suffix call and restore the path after it returns.
- **B4 · Cost and task selection.** Part 7 derives a cubic output family, but the 4Sum opener specifies value magnitude without an array length or time budget. Give two hypothetical lengths and ask learners to estimate prefix counts and choose between listing answers and an existence query under a memory limit. Require one explicit explanation of why storing pair sums can help only after the requested output changes in that comparison.
- **B5 · Discovery before the reveal.** Part 8 prints the sensor answer below the closed “Show reasoning” disclosure. Move that worked solution into a disclosure. Ask for the best fixed-left partner and the pair lost by moving right before showing either. For an independent practice check, change the sensor score to use the right endpoint and ask for the reversed proof. Some core practice tasks closely mirror Parts 5–7. Add an unaided variant requiring an index count with repeats, e.g. exact triple count on four equal numbers followed by a mixed-run case.
- **B6 · Evidence of help.** In Clock agreement I opened all three hints during the proof stage. The algorithm remained onscreen during coding, yet the coding rating still offered “Independent”. The proof was flagged and the overall attempt correctly counted as prompted. Someone comparing stages could overstate independent implementation. Flag coding as prompted when the complete algorithm cue remains visible, or explicitly distinguish independent translation from independent discovery in the rating instructions. Check that starting fresh clears that flag and retains attempt history.

## Item evidence

Sections refer to Theory unless otherwise noted. A remedy reference points to the finding above with the likely learner error and proposed exercise or correction.

| ID | Rating /4 | Evidence available to the learner | Likely error and next change |
|---|---|---|---|
| Q1 | 4 | Part 1 asks for position pairs with repeated participation on a signed bill. Part 2 prices the 100,000-entry case. The lab makes the saved work visible. | — |
| Q2 | 4 | The first reveal pairs −2 with 7. Part 2 lets the learner read across and down before Part 3 names pointers or Part 4 formalizes an invariant. | — |
| Q3 | 3 | The sum matrix and anchor audit explain indices, residual targets and duplicate choices. The latter displays hits without the optimized moves that produced the same result. | B3. A learner could enumerate all suffix pairs and claim linear suffix work. |
| Q4 | 3 | Part 4 covers initialization, preservation, disjoint removals and exhaustion. Part 7 proves completeness by suffix containment. The exit rewrite drops a necessary assumption. | B1. Integer bounds alone do not make every difference integral. |
| Q5 | 4 | Parts 2, 4, 6 and 7 derive triangular tests, shrinking width, the sum of suffix lengths, fixed-k branching, stack, sort and output costs. Python tricks prices copies. | — |
| Q6 | 4 | Parts 3–4 break unsorted corner reasoning, directed differences and a refund window. The exit asks the learner to break monotonicity with a negative factor. | — |
| Q7 | 4 | Parts 5–8 change witness, distinct values, multiplicity, number of choices and objective. The duplicate widget and closest check require changing the update. | — |
| Q8 | 4 | Part 2 explains a binary probe locally. Part 4 distinguishes interior costs, links adjacent material and explains directed lookup. Tricks supplies runnable Python. | — |
| Q9 | 4 | The learner lists pairs, proposes two methods, sees repeated row searches, then reuses column failures. The increasing-end exit asks for a fresh boundary. | — |
| Q10 | 4 | Part 2 sums row lengths to 4,999,950,000 tests, exposes the all-fit worst case for early stopping and supplies slow_cap for comparison. | — |
| Q11 | 4 | Exact complements miss smaller partners for −2. Binary search works but restarts. Dropping both endpoints fails on three entries. The lab revisits that input. | — |
| Q12 | 4 | Part 3 puts a required answer in the discarded group and explains why two entries cannot expose the bug. The oversized case and product test repeat the tactic. | — |
| Q13 | 3 | The bill limit rejects quadratic search. The chooser specifies one-row latency and online updates. The 4Sum prompt offers only a magnitude limit. | B4. Confusing arithmetic range with feasible search size leaves the cubic choice untested. |
| Q14 | 4 | Part 3 asks what one comparison certifies. Part 8 replaces sorted sums with a positional bound. Clock agreement tests this signal without the lesson name. | — |
| Q15 | 3 | The five selectors distinguish sorted batch, row query, stream, contiguous costs and increasing ends. The forward-index option also describes a window. | B2. Ask about maintained state to separate overlapping names. |
| Q16 | 4 | Part 4 changes symmetric sum to ordered rise. Part 5 changes the output at equality. Clock agreement changes absolute proximity to a directed minimum gap. | — |
| Q17 | 4 | Part 3 suggests drawing discarded cells and forcing a lost answer. Python tricks injects the move-both bug and checks the first invalid state. | — |
| Q18 | 4 | The signed cap trace, exact bill, anchored triples, four-value duplicate trace and closest-pair scores cover distinct worked decisions. The exit adds forward counting. | — |
| Q19 | 4 | Parts 1–4 settle whole groups before repeats, fixed prefixes, induction and optimization. Practice builds from forced text partners to four positions. | — |
| Q20 | 3 | The bill and duplicate examples derive updates from rejected choices. Part 8 gives the sensor bound and winner in visible text before the learner needs to commit. | B5. Fold the answer and request the discarded witness first. |
| Q21 | 4 | Parts 2–4 compare pair enumeration, binary search and a shared boundary on the same bill. Part 5 offers two linear exact-count strategies with different output capabilities. | — |
| Q22 | 4 | The oversize counterexample preserves 1 + 2. The exit shows why −4 times −2 disappears under sum-style movement. Part 8 tests sorting fixed positions. | — |
| Q23 | 3 | Cap counts and the gap exit differ from the assignments. The exact witness, anchor trace and four-position duplicate example rehearse much of 167, 15 and 18. | B5. Use a changed multiplicity goal to test independent derivation. |
| Q24 | 4 | The triangular matrix separates decided cells from the live corner. The anchor audit separates indices from values. The exit compares three rules at the same end. | — |
| Q25 | 3 | The lab separates crediting a row from moving its pointer. The anchor audit shows hits and emissions, leaving failed suffix probes and jumps implicit. | B3. Show a short trace for one selected anchor. |
| Q26 | 4 | I edited sorted signed inputs, empty and singleton lists and ties, and checked rejection of descending values. The anchor target and gap preset also change outcomes. | — |
| Q27 | 4 | At exit index 3 the three rules display 1, 2 and 3 additions against eligible indices 0, 1, 2. At target 4 the anchor comparison loses the only value triple after early deletion. | — |
| Q28 | 4 | Default step 4 highlights line 5 at left 0 and total 4. Step 5 moves left. Step 8 rejects three cells while retaining the earlier hit. Python matched all 64 observed states. | — |
| Q29 | 4 | The cold count and anchor predictions precede disclosure. The corner screen asks row or column before showing its inequality. The exit requests an argument before comparison. | — |
| Q30 | 4 | Notes specify labeling both 1s, loading [1, 2, 3] at 5, changing the anchor target to 4 and pausing at end 2 to predict the next additions. | — |
| Q31 | 4 | Part 4 translates the invariant into bounds, guard, old width and update. Part 6 reuses under with a starting index. The lab separates the two writes. | — |
| Q32 | 3 | under, partners and value_pairs are reusable. Part 7 explains a shared path in prose. The full deeper searches in practice use explicit loops. | B3. Try a suffix call with path restoration to prevent shared mutable results in a generalization. |
| Q33 | 4 | Tricks explains tuple ordering, sorted versus list.sort, bisect_right and positional combinations. Examples verify retained indices and equal boundary values. | — |
| Q34 | 4 | Tricks counts suffix copies, warns about shifting the front and merge buffers. Parts 6–7 account for streaming counts and copying each output path. | — |
| Q35 | 4 | Part 7 supplies the bad i > 0 condition. The exit lets learners execute the single-step and strict-gap alternatives, inspect their Python and repair them. | — |
| Q36 | 4 | checked_cap compares the counted and live totals with a positional oracle after each move. Deliberate mutations and the seven gap presets distinguish lost groups from equality bugs. | — |
| Q37 | 3 | All six planned tasks are present. They cover skipping, witness, area, unique triples, closest and unique quadruples. Exact index multiplicity gets a prediction but no full implementation assignment. | B5. Add a no-credit count variant to 15 to catch deduplication of distinct index choices. |
| Q38 | 4 | 125 forces comparisons, 167 changes index conventions, 11 needs a width bound, 15 adds duplicates, 16 ranks misses and 18 adds a second anchor. | — |
| Q39 | 4 | Before solutions, Part 8 covers text obligations, positional bounds and tie ordering. Parts 5–7 plus value_pairs cover the sum tasks. The previous dictionary lesson supports 18’s alternative. | — |
| Q40 | 4 | I opened all 18 hints. For 11 the tallest-lines failure leads to a fixed shorter end and finally the move. For 18 the overlap question precedes a prefix, then exact guards. | — |
| Q41 | 4 | The folded explanations prove forced comparisons in 125, exclusions in 167, width dominance in 11, complete enumeration in 15 and 18 and scoring before removal in 16. Runnable code follows each. | — |
| Q42 | 4 | 125 prices a normalized copy. 167 compares hashing and binary search. 15 mentions per-anchor sets and 18 develops a disjoint-pair existence table. | — |
| Q43 | 4 | Examples include punctuation, equal witnesses, zero height, repeated anchors, an overshoot and a short suffix. Follow-ups cover deletion, index order, spacing, pruning, ties and existence. | — |
| Q44 | 4 | The exit repairs signed products with a set. Part 7 links 4Sum II. Problem 18’s follow-up restricts stored pairs by end index. Clock drift recovers offset frequencies. | — |
| Q45 | 4 | The four checks ask for an eliminated group, a surviving witness, two different multiplicities and the order of scoring a miss. Feedback explains the traps. | — |
| Q46 | 4 | The single-step gap bug first loses two partners at index 3. Changing to a strict loop still loses the equality partner. Part 7 separately tests a depth error. | — |
| Q47 | 4 | The archive challenge requests baseline, failed shortcut, invariant, cost and test aloud. Mixed stages commit proposals and a defense before the model. These are opportunities, with no observed learner yet. | — |
| Q48 | 3 | Both clock tasks change a constraint after code. The exit rewrite invites transfer to an inclusive range but overgeneralizes discrete subtraction. | B1. Ask which quantities must be integral and supply the fractional counterexample. |
| Q49 | 4 | The folded recap follows unaided recall and covers group selection, strict index guard, width, score order, suffixes, duplicates, tests and cost. | — |
| Q50 | 3 | Current and first quiz results, assisted practice, fresh attempts and next dates persisted. Coding still allowed an independent rating with the algorithm cue visible. | B6. Distinguish assisted code from unaided implementation in the stage history. |
| P1 | 3 | Parts 2–4 compare complement lookup, a row search, a shared boundary and contiguous costs. The exit includes all four. | B2. Two forward indices also maintain a window. |
| P2 | 4 | Part 3 draws the candidate triangle and forces a lost pair. At lab step 8 only the outstanding part of column 4 is rejected. The product exercise breaks the ordering. | — |
| P3 | 4 | Part 5 gives a witness, two value pairs and five position pairs on the same bill. The widget changes targets. The four-equal check tests the distinction again. | — |
| P4 | 4 | Part 4 covers signed order and the false rise in [4, 1]. Tricks carries original indices for two 7s. Empty and singleton lab runs both returned zero without indexing. | — |
| P5 | 3 | The suffix-containment induction and i > s counterexample precede practice. The anchor widget exposes sibling choices. Independent implementation beyond two explicit anchors is untested. | B3. Ask for one deeper call and a trace of restoration and duplicate handling. |
| P6 | 3 | Part 8 scores 11, 14 and 12 and derives a fixed-order sensor bound. Problem 11 asks for a new bound but the earlier sensor reasoning is already displayed. | B5. Hide that derivation and ask learners to reverse the scoring endpoint. |
| P7 | 4 | Width reductions, triangular suffix lengths, fixed-k recurrence bound, cubic output family and Python copies are taught before practice and priced again in 15–18. | — |
| P8 | 3 | The exit and injected bugs exercise debugging. Both mixed variations request a new proof. The interval rewrite leaves fractional readings unaddressed. | B1. Test a changed input domain before reusing the integer helper. |

## Scoring and criteria

| Category | Weight | Applicable count | Sum / maximum | Mean /4 | Points |
|---|---:|---:|---:|---:|---:|
| Theory Q1–Q8 | 25% | 8 | 30/32 | 15/4 | 375/16 |
| Teaching how to think Q9–Q17 | 25% | 9 | 34/36 | 34/9 | 425/18 |
| Worked examples Q18–Q23 | 15% | 6 | 22/24 | 11/3 | 55/4 |
| Visualizations Q24–Q30 | 10% | 7 | 27/28 | 27/7 | 135/14 |
| Python Q31–Q36 | 10% | 6 | 23/24 | 23/6 | 115/12 |
| Practice Q37–Q44 | 10% | 8 | 31/32 | 31/8 | 155/16 |
| Assessment Q45–Q50 | 5% | 6 | 22/24 | 11/3 | 55/12 |

The weighted total is **47525/504 = 94.2956349206… out of 100**. Topic diagnostics contribute no points. Their sum is **28/32** and mean **3.5/4**.

| Criterion | Unrounded result | Status |
|---|---|---|
| Overall ≥ 90 | 47525/504 | met |
| Theory ≥ 3.5 | 15/4 | met |
| Teaching how to think ≥ 3.5 | 34/9 | met |
| Worked examples ≥ 3 | 11/3 | met |
| Visualizations ≥ 3 | 27/7 | met |
| Python ≥ 3 | 23/6 | met |
| Practice ≥ 3 | 31/8 | met |
| Assessment ≥ 3 | 11/3 | met |
| Every Q and P ≥ 2 | Minimum 3 across 58 | met |
| Zero unresolved critical correctness issues | One wrong answer for an allowed reading domain in the optional rewrite, B1 | missed |

## Correctness and implementation evidence

- Running `python3 test_course.py` in the course passed 39,025 solution checks across 32 problems plus the lab comparisons. I independently ran another 20,202 comparisons on the six practice methods using small unsorted signed tuples, sorted witness inputs, nonnegative heights and mixed-case ASCII. I compared against explicit combinations, normalized text and optimum distances, including tied optima and duplicate outputs.
- I served the export on an ephemeral loopback port and used Chrome via Playwright. I exercised Theory including disclosures, lab, tricks, practice list, six detail pages, review queue and both mixed interviews at 390 and 1280 px in light and dark themes. No document overflow, page exceptions or console errors appeared. I checked chapter navigation, keyboard submission and stepping, playback, speed, previous, restart, input validation, edits, notes and reload. Numeric slots 1–5 opened the expected lessons. The next lesson after 18 opened Variable windows.
- I extracted the rendered lab Python, recorded bounds, cap and count under Python tracing, and compared with rendered counters and checked cells throughout 64 states. The default, all-fit, equal, empty, singleton and seven-value signed inputs returned 7, 3, 3, 0, 0 and 9 respectively. The last input was [−9, −9, −9, −2, 1, 5, 9] at −6. All 17 default line highlights agreed with the narration. The anchor comparison showed 8 index hits at 6 and 2 at 4 with one value result each. Seven zeros at 0 gave 35 and 1.
- All seven gap presets were available. On the first preset, the three rendered Python choices returned 3, 4 and 6, matching the simulator. The supplied tests compare each preset prefix with each Python choice. B1 reproduces in the rendered code and directly from the exported data. I also selected all five expected methods and reproduced B2.
- I opened every practice hint, solution and follow-up. I recorded assisted and fresh practice attempts on 125. After reload the first quiz score was 1/4 and the current score 4/4. I submitted five-stage drafts, tested sample code, inspected the models and tried all three hints, a prompted save and a fresh retry in the clock interviews. The prompted and fresh records remained separate. These were reviewer simulations.
- I did not verify live LeetCode access or submissions, time a full mock, wait for actual scheduled reviews, test assistive technologies or run other browsers. The export has no Git history for a diff against main. No lesson files were changed.

## Understanding and delayed transfer

**Conceptual evidence remains unverified with learners.** The argument to listen for is that every undecided pair lies inside the current triangle. A fitting corner bounds its entire row from above. A failing corner bounds its column from below. Once a group is classified, the width falls by one and no cell is counted twice. Ask why moving both ends fails. At cap 5 on [1, 2, 3], the first row counts two pairs and the missing positional pair (1, 2) still fits. Ask the learner to produce a different failure independently.

**Delayed independent performance remains unverified.** No learner, observer ratings, learner self-ratings, elapsed delay or first missing learner step were available. After a delay, give a fresh unlabeled variant such as finding the smallest nonnegative slack above a required separation between two sorted feeds. Ask for a changed separation rule after tested code. Record the first attempt, hints and retries separately. Have an observer mark clarification, alternatives, proof, tested implementation and adaptation independent, prompted or missing, then compare the earliest disagreement with the learner’s ratings.

Agent A owns the revisions and retests, beginning with B1. A fresh reviewer should assess the next commit independently. Learner observation and human approval remain pending.
