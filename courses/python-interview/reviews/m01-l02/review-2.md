# m01-l02 · Two pointers and k-sum · 2026-12-27

Agent C reviewed the first revision, commit `06d232961d03196dab9db8b07037484aa54379bd`, in an isolated export. This is independent review 2. I used [REVIEW.md](../../REVIEW.md) at `d5df055`, the [lesson guide](../../LESSON-GUIDE.md) and [P1–P8](topic-questions.md). All 58 questions apply. The audience is experienced Python programmers who have completed Hash tables and counting. I had no prior review or author account of changes.

**96.3/100 overall. Topic mean 3.88/4.** The lesson gives a strong basis for deriving a safe move. The most useful correction is to keep the optional practice comparisons from giving unrecorded help. The lesson remains in review pending learner evidence and human approval.

## Independent scores

Part numbers refer to Theory. A practice solution or follow-up counts as reinforcement once opened. I distinguish that from what a learner sees before requesting help.

| ID | Rating /4 | Evidence available to learner | Likely error and next change |
|---|---|---|---|
| Q1 | 4 | Part 1 requests positions under a cap. Part 2 counts almost five billion comparisons and Part 3 settles many at once. The lab counts seven without listing pairs in Python. | — |
| Q2 | 4 | The cold count, largest affordable partner question and table of sums precede the pointer definition. Part 4 asks for code after the proof. | — |
| Q3 | 3 | The two-dimensional table and Part 6 suffix trace make pair and anchor choices visible. Part 7 describes restoring a shared path in text and code. | A learner can confuse sibling skips with legal equal values one level deeper. Add a short call table for the two 1s with start, need, path before descent and path after return. |
| Q4 | 4 | Part 4 states the live triangle and count outside, establishes both at entry and proves preservation and exhaustion. Part 7 extends the proof by induction. The debug exercise checks the count after each move. | — |
| Q5 | 4 | Parts 4, 6 and 7 count width reductions, sum suffix lengths and bound the number of anchor prefixes. They separate sorting, stack, path and output costs. The 4Sum budget comparison puts numbers on the bound. | — |
| Q6 | 3 | The unsorted corner, directed difference, negative product and fractional gap examples expose failed assumptions. The fractional rewrite handles 4.5 but leaves numeric precision unspecified. | A learner expecting exact decimal measurements can lose a boundary pair. Specify exact arithmetic for decimal inputs and show the 1.1 and 4.1 test below with scaled integers or Decimal constructed from strings. |
| Q7 | 4 | Parts 5–8 change witness, multiplicity, distinct values, depth and closest score. The exit requires a growing prefix instead of opposite ends. #15 and #16 exercise the difference. | — |
| Q8 | 4 | Part 2 explains how probing halves a row before referring to future binary search. Python tricks demonstrates bisect_right and the pair generator needed for Part 7. Part 4 gives a window counterexample and links the neighboring lessons. | — |
| Q9 | 4 | From a hand count, Part 2 asks why one complement fails and which failed column a new row can reuse. The exit asks the learner to discover the analogous shared boundary for differences. | — |
| Q10 | 4 | Part 2 counts the two loops by pairing forward and reversed row lengths, shows why stopping early can still be quadratic and supplies slow_cap as a test oracle. | — |
| Q11 | 4 | A dictionary misses smaller partners for −2. Binary search trades repeated searches for simpler isolated queries. Moving both ends loses a required pair in Part 3. Practice #167 revisits these choices under a space limit. | — |
| Q12 | 4 | Part 3 puts a needed answer in a discarded cell and explains why two elements cannot expose the error. The oversized example reverses the attack, and Python tricks asks for a failing assertion. | — |
| Q13 | 4 | The 100,000-entry bill, one-row query and online feed force different costs. The optional #18 exercise asks for explicit prefix and operation counts at 200 and 2,000 entries. | — |
| Q14 | 4 | The repeated question is what one comparison settles. Part 8 applies that test to position-dependent scores and forced character matches. The method selector and neutral clock tasks test recognition. | — |
| Q15 | 4 | Part 4 separates sorted, directed and contiguous contracts. The exit asks for five choices, including an isolated binary search and a hash lookup on a live feed, each with a reason. | — |
| Q16 | 4 | Changing equality output in Part 5 changes when to stop, multiply or skip runs. Changing the required timestamp ordering in Clock agreement changes which side advances. | — |
| Q17 | 4 | Part 3 gives a recovery procedure using a discarded cell and the inequality preventing a counterexample. Python tricks checks the first lost pair against explicit combinations. | — |
| Q18 | 4 | The bill, exact duplicate runs, anchored cap, four-value recursion and closest or positional scores cover counting, enumeration and optimization. The exit adds a different scan direction. | — |
| Q19 | 4 | The same table supports the first comparison and the loop proof. A changed match contract precedes one anchor, then recursion. The final example removes the sorted-value assumption. | — |
| Q20 | 3 | Part 8 derives and prices the left-quality score. The reversed score gives the winning pair and proof but leaves its boundary and cost implicit. | A learner may reverse the loop yet include a self-pair. Ask which j is last legal, why j = 0 is excluded, and how many constant-time scores occur for n ≥ 1. |
| Q21 | 4 | The same bill is solved by enumeration, row searches and a single scan. Part 5 compares counting runs with subtracting two cap counts, including the fractional limitation. | — |
| Q22 | 4 | Part 3 counts an invalid pair on [1, 9, 2]. Part 8 shows sorting can turn 18 into 2. The product exercise loses −4 × −2 when a sum rule is reused. | — |
| Q23 | 3 | The main cap example differs substantially from practice, as do the two mixed tasks. The generic unique_sums routine and four-choice trace already solve much of #15 and #18. | Reusing a sorted wrapper can look like discovery. Before the #18 comparison, require a short no-template argument for a disjoint-pair existence check, with a witness of overlap. Leave the full generic routine available for later comparison. |
| Q24 | 4 | The lab distinguishes the live triangle from the cells already classified. Part 6 separates index hits from emitted tuples. The exit isolates a one-step update and a strict comparison as different errors. | — |
| Q25 | 3 | The cap lab separates counting and advancing. The suffix table shows before and after bounds but combines all equal-run moves into one row. | It is easy to miss which guard stops a run. Offer an expanded hit showing (2,5) → (3,5) → (4,5) → (4,4) for the default anchor, with the failed guard. |
| Q26 | 4 | The lab accepts an empty list, singleton, repeats, signed values and a cap. It rejected my descending edit. Changing Part 6 from 6 to 4 changed the required copy of 1. The exit supplies seven presets. | — |
| Q27 | 4 | At right index 3 the three gap rules add 1, 2 and 3 beside the true indices. Part 6 shows the valid triples lost by deleting repeated inputs. | — |
| Q28 | 4 | Default lab step 4 shows line 5 with total 4 and left still 0. Step 8 rejects only the live portion of column 4. All 17 displayed snapshots matched the Python execution below. | — |
| Q29 | 4 | The lab asks for a row or column before classifying it and asks the width before addition. The suffix comparisons are folded. The exit requires a written prediction before showing the three rules. | — |
| Q30 | 4 | The cold note distinguishes the two 1s. The lab asks which cell remains on [1, 2, 3]. The anchor note asks for the first miss and four witnesses. The exit directs attention from index 2 to 3. | — |
| Q31 | 4 | Part 4 maps the invariant to bounds, strict guard and old width. Part 6 reuses the suffix parameter and Part 7 turns a prefix choice into push, call and pop. | — |
| Q32 | 4 | under, partners, value_pairs and unique_sums cover cap, isolated row, unique equality and recursion. Part 5 and the #15 variant explain why output changes the hit branch. | — |
| Q33 | 4 | Python tricks demonstrates tuple ordering with saved positions, the strict upper boundary returned by bisect_right and positional semantics of combinations. Each has a concrete test. | — |
| Q34 | 4 | Tricks counts n(n − 1)/2 copied references from repeated slices and covers front deletion and sort buffers. Part 7 accounts for copying each emitted path. | — |
| Q35 | 4 | Part 7 displays the incorrect global duplicate guard on the required second 1. The exit runs two incorrect Python replacements against the same reference before the repair. | — |
| Q36 | 4 | checked_cap rebuilds valid live cells and asserts the count after every move. The reader injects two bugs and runs short signed combinations with repeats. The exit adds a second oracle. | — |
| Q37 | 4 | #125, #167, #11, #15, #16 and #18 cover forced matches, witness, dominance, unique triples, closest score and two anchors. The #15 extension adds index multiplicity and the exit covers threshold counts. | — |
| Q38 | 4 | Each successive slot changes the proof obligation, from characters to ordered sums to original widths, then deduplication, ranking misses and a second duplicate scope. | — |
| Q39 | 4 | Before practice, Parts 5–7 supply the equality and induction arguments, and Part 8 gives separate endpoint bounds and a text example. A learner must still combine the two bounds for #11. | — |
| Q40 | 3 | All 18 hints progress from a question to a property and then an update. But the optional #15 comparison sits above hint 1 and reveals a complete anchored scan. | A learner can bypass graduated help. Move the optional comparison behind the main solution or unlock it after recording the first attempt. Keep the optional prompt available. |
| Q41 | 4 | The six folded solutions connect an alternative or bottleneck to a proof and Python. #11 derives the shorter-end inequality, #16 explains a real starting sum, and #18 explains the inner duplicate scope. | — |
| Q42 | 4 | #125 offers a normalized reference, #167 compares dictionary and binary search, #15 discusses seen sets, #16 rejects complement-only ranking and #18 gives a quadratic existence alternative. | — |
| Q43 | 4 | Edge cases include punctuation, equal positions by value, zero height, repeated zeros, an overshoot and insufficient length. Each follow-up has an answer, including deletion, lexicographic positions and unequal spacing. | — |
| Q44 | 4 | Part 7 compares one array with 4Sum II. #18 needs an earlier-pair set for existence. The signed product extension and Clock drift reuse lookup before insertion. | — |
| Q45 | 4 | The checks ask for a live column, a safe miss, two kinds of multiplicity and the order of scoring. The archive challenge then changes the output after a range query. | — |
| Q46 | 4 | The depth bug requires naming the first wrongly skipped index. The exit lets the reader distinguish failing to loop from losing equality by changing one line and retesting. | — |
| Q47 | 4 | The archive prompt asks for an oral baseline, failed shortcut, invariant, cost and test. Both clock interviews preserve the proposed approach and proof before displaying the model. | — |
| Q48 | 4 | Clock agreement needs a cross-list bound and a revised minimum delay. Clock drift keeps alignment and changes equality to a three-key tolerance. These tasks have neutral labels and require separate adaptations. | — |
| Q49 | 4 | Recall precedes the folded summary of the decisive group, strict guard, equality versus cap, scoring before moving, suffix scope and costs. It includes repeats, singleton and ordering tests. | — |
| Q50 | 3 | First quiz choices survive retries and the mixed view identifies the first weak stage. Opening just the comparison on #15 or #18 still produced an Independent record in Chrome. | This can extend the review interval after help. Record comparison access before completion as help, preserve its history across reload, and clear the current flag on a fresh retry. Test the clean and prompted paths separately. |

## Topic diagnostics

| ID | Rating /4 | Evidence before practice solutions and reinforcement | Likely error and next change |
|---|---|---|---|
| P1 | 4 | Parts 2–4 separate ordered groups from key lookup, a row probe and a contiguous sum. Five exit decisions and the two clock cases require choosing from the contract. | — |
| P2 | 4 | Part 3 gives both inequalities, a matrix and the smallest move-both failure. The lab and #167 make the learner choose the group that can vanish. | — |
| P3 | 4 | Part 5 obtains a witness, two value pairs and five index pairs on one bill. Part 6 contrasts eight witnesses with one triple. #15 changes the requested output again. | — |
| P4 | 4 | Refunds preserve order, [4, 1] defeats sorting a directed difference and tricks carries original indices. The lab tests empty and singleton bounds and #167 tests repeated entries. | — |
| P5 | 4 | Parts 6–7 show residual targets, earliest equal siblings, suffix containment and the invalid global guard. #18 requires distinct first and second duplicate tests. | — |
| P6 | 4 | Part 8 scores the closest miss and derives each asymmetric sensor bound before practice. #11 combines those bounds with fixed widths and #16 ranks missed triples. | — |
| P7 | 4 | Parts 4, 6, 7 and tricks derive the scan and suffix sums, fixed-k power, sort workspace and copied output. The #18 budget question makes the learner price two contracts. | — |
| P8 | 3 | The exit provides a genuine broken transition and an unguided range rewrite. The changed clock prompts ask for a revised proof. The fractional rewrite only tests exactly representable halves. | Have the reader run the decimal threshold test in Q6 and state the representation before defending equality. |

## Calculation and criteria

| Category | Weight | Count | Sum / maximum | Mean /4 | Points | Mean target |
|---|---:|---:|---:|---:|---:|---|
| Theory Q1–Q8 | 25 | 8 | 30/32 | 3.75 | 23.4375 | ≥ 3.5 met |
| Teaching how to think Q9–Q17 | 25 | 9 | 36/36 | 4.00 | 25 | ≥ 3.5 met |
| Worked examples Q18–Q23 | 15 | 6 | 22/24 | 3.67 | 13.75 | ≥ 3.0 met |
| Visualizations Q24–Q30 | 10 | 7 | 27/28 | 3.86 | 9.642857… | ≥ 3.0 met |
| Python Q31–Q36 | 10 | 6 | 24/24 | 4.00 | 10 | ≥ 3.0 met |
| Practice Q37–Q44 | 10 | 8 | 31/32 | 3.88 | 9.6875 | ≥ 3.0 met |
| Interview readiness Q45–Q50 | 5 | 6 | 23/24 | 3.83 | 4.791666… | ≥ 3.0 met |

Calculated from unrounded fractions. Overall ≥ 90 **met**, exact score 4045/42. All seven mean criteria **met** as shown above. Individual floor ≥ 2 including topic checks **met**, minimum 3. Topic total 31/32, mean 3.88/4, excluded from overall. Zero unresolved critical correctness issues **met** for the specified algorithms and trace. The precision assumption and attempt classification need attention before relying on the extension or the recorded evidence.

## Verification and handoff

- **Correctness.** From the course directory, `python3 test_course.py` passed 39,025 solution checks across 32 problems plus lab comparisons. An independent seed-7 run added 1,000 cases per assigned method, comparing ASCII cleanup, valid one-based witness or absence, all areas, all distinct triples and quadruples, and a realizable minimum error against enumeration. I also compared the default trace with Python line events and locals after each step. The final failed loop test is summarized on the return frame. Totals changed to 4, 6 and 7 on the three additions.
- **Rendered checks.** I used Chrome with Playwright against a loopback server rooted in the export, starting at `#m01-l02/1` with help folded. At 390 and 1280 px in light and dark I checked the theory reveals, triple traces at 6 and 4, gap presets and replacements, method choices, checks and retry, lab arrows, reset, playback controls, range and edits, tricks, practice, review queue, all hints, solutions and follow-ups. No page overflow or console exceptions appeared. I sampled numeric links, practice save and retry, and both optional comparisons. No Premium pair is assigned here.
- **First divergence.** At gap 3 on [1, 1, 2, 5, 5], the first 5 adds 1, 2 or 3 depending on the selected rule. Python and the simulator agree on final totals 3, 4 and 6. Only the inclusive loop passed all seven presets. The strict comparison becomes useful when subtracting values above an inclusive upper bound.
- **Precision clarification for A.** Running the displayed `gap_range([1.1, 4.1], 3, 3)` returned 0. With Decimal values parsed from the strings "1.1" and "4.1" it returned 1. The floating subtraction rounds below 3. This is a representation issue for exact decimal measurements. The prefix proof and the stated half-unit tests hold. Add the contract and regression in Q6.
- **Attempt history for A.** In a clean browser open #15, expand only “Check counts and compare Python”, then mark solved and reload. The row reads “Independent” with review after three days. I reproduced the same classification on #18 after “Compare the budgets”. The #15 answer in particular exposes the core loop before a proposal. Address Q40 and Q50 together. A separate normal solution-open attempt did record help and a fresh retry retained that record.
- **Mixed checks.** I used both `#mix/12` and `#mix/13` with fresh and retry drafts. I submitted example reasoning, reloaded after the proposal, checked that the model stayed folded, and tried the three cues on later runs. The final cue disabled an independent coding rating. Saved attempts returned in history. These synthetic responses test the interface only.
- **Limits.** The export contains no Git metadata for a comparison with origin/main. I did not submit to LeetCode, verify external availability, test other browsers or wait through a timed mock or a real review interval. The parent integration pass owns repository checks.
- **Conceptual understanding remains unverified for learners.** Ask a learner to prove which cells remain after a fitting row and to break the move-both shortcut. A sufficient argument bounds every partner by the rightmost sum and removes just that row. On [1, 2, 3] at cap 5 the other two values must still pair. This is a reviewer answer key. No learner gave an observed explanation.
- **Delayed independent transfer remains unverified.** After a delay a human observer should present an unseen, unlabeled task and a changed constraint. Record task framing, two ideas and rejection, proof, tested code with cost, and adaptation as independent, prompted or missing. Compare each with self-ratings, preserving the first proposal apart from retries. No learner, prompts, observer ratings or earliest disagreement were available here. Agent A owns revision and retest. A person retains the approval decision.
