# m01-l01 · Hash tables and counting · 2026-12-26

Reviewer B, independent draft assessment of `e764c5321dd1e64f3ab7eb01200b677f76692579`. Used the isolated export, [approved rubric](../../REVIEW.md) at `779cd8a`, [guide](../../LESSON-GUIDE.md) and [H1–H10](topic-questions.md). All 50 core and ten topic items apply. The intended reader knows Python loops, functions and built-in collections. No earlier lesson is assumed. For Q44 I considered combinations with familiar Python techniques and methods taught within this lesson.

**94.81/100 weighted. Topic checks 3.8/4 separately.** No critical correctness defect found. The draft teaches the central invariant especially well. The main risk is overestimating independent discovery when a student recognizes a worked example in a later exercise.

## Results and thresholds

| Category | Weight | Count | Sum / maximum | Mean /4 | Points | Criterion |
|---|---|---|---|---|---|---|
| Theory Q1–Q8 | 25 | 8 | 31/32 | 3.875 | 24.21875 | ≥3.5 met |
| Thinking Q9–Q17 | 25 | 9 | 36/36 | 4 | 25 | ≥3.5 met |
| Worked examples Q18–Q23 | 15 | 6 | 21/24 | 3.5 | 13.125 | ≥3 met |
| Visualizations Q24–Q30 | 10 | 7 | 25/28 | 3.57143 | 8.92857 | ≥3 met |
| Python Q31–Q36 | 10 | 6 | 23/24 | 3.83333 | 9.58333 | ≥3 met |
| Practice Q37–Q44 | 10 | 8 | 30/32 | 3.75 | 9.375 | ≥3 met |
| Assessment Q45–Q50 | 5 | 6 | 22/24 | 3.66667 | 4.58333 | ≥3 met |
| Topic H1–H10 | Separate | 10 | 38/40 | 3.8 | Excluded | Minimum 3 |

Calculated with full precision before display. Overall 63715/672 ≥ 90 **met**. Minimum item across both banks 2 (Q23) ≥ 2 **met**. Zero unresolved critical correctness issues **met** for inspected material. The terminology and quiz issues below warrant revision even though the score clears the targets.

## What I tried

- Started local Chrome at `/courses/python-interview/#m01-l01/1` with all disclosures closed. I could list the three badge pairs, propose a batch sort and a prefix count and try 2. Feedback pointed me back to index 3. The visible note already helped me identify multiple partners.
- In the lab, paused at steps 2–4 and 11–13 on ABAA. At step 3 only Reversed has A × 1. At step 4 both tables agree but totals are 0 and 1. At step 12 the Python total is 3 and the reversed total still 4. At step 13 the reversed total becomes 7. The narrative and highlighted line match each snapshot.
- Submitted parcel pairs (0, 2), (1, 2), (3, 4) and a complement-count argument before opening the comparison. At three arrivals, Presence added 1 and Frequency added 2. The equal-remainder repair failed on the sample, [−1, 1] and [1, 1]. Membership failed on the sample and [0, 0, 0]. The complement count passed all six. I compared those outcomes with the displayed Python via the course tests.
- Read all six task prompts in order before requesting the first hint on each. The tasks ask for a stopping rule, a legal witness, two discriminating examples, conflicting cells, duplicate work and multiplicity respectively. Model proofs below count only toward solution quality.
- Attempted Beacon calibration at `#mix/10` without opening help. I proposed a brute-force scan and grouping by reading minus index, argued that the saved prefix excludes self-matches and ran my own Python on [], [4, 5, 1, 7] and [−1, 0, 1]. I submitted earliest position per offset for the changed objective. On [4, 5, 6, 7] six pairs give a maximum span of three. The comparison retained all five responses. This was a reviewer exercise.

## Evidence and revisions

Part numbers refer to Theory. Findings B1–B7 below group related edits for retesting.

| ID | Rating /4 | Evidence available to learner | Likely error and next change |
|---|---|---|---|
| Q1 | 4 | Parts 1–2 contrast streaming reports with nearly five billion comparisons at 100,000 scans. The lab tests that same contract. | — |
| Q2 | 4 | Listing partners and asking what one inner loop needs precedes the dictionary vocabulary and folded implementation in part 3. | — |
| Q3 | 4 | Parts 3, 4 and 6 show the prefix table, a collision between 5 and 9 and four representations of a word. The collision extension supplies runnable Python. | — |
| Q4 | 4 | Part 3 proves the empty prefix, unique later endpoint, preservation and termination, then checks the same sum by frequencies. The login challenge changes eligibility. | — |
| Q5 | 3 | Part 4 derives expected cost from probes and growth. Problem 217 later states “At most n probes” despite possible collisions. | B1. A learner could promise a worst-case probe bound. Count membership requests separately from slots examined. |
| Q6 | 4 | AAA defeats presence, ABA defeats unsorted run counting, and the method chooser separates nearest values from exact matches. | — |
| Q7 | 4 | Part 5 changes the same badge task to minimum gap, maximum gap and all matches. Tricks and Two Sum revisit which positions survive. | — |
| Q8 | 4 | The local text defines collisions, explains missing counts and demonstrates hashable snapshots. Part 7 and the chooser supply a pointer argument even with lesson 1.2 still planned. | — |
| Q9 | 4 | Part 2 moves from enumerating partners to identifying a repeated question and testing cheaper summaries. The parcel exit asks the learner to repeat this derivation. | — |
| Q10 | 4 | The actual indexed reference, triangular sum, cost of a live log and failed linear search for a tally are all in part 2. The debugger reuses the reference. | — |
| Q11 | 4 | The badge examples contrast pair enumeration, sorted runs, presence, latest position and frequency. The lab compares both update orders. | — |
| Q12 | 4 | Part 2 gives a recipe to merge histories, then append the same event. AAB/ABB demonstrates it and AABBA/ABBBA asks for another attempt. | — |
| Q13 | 4 | Part 4 contrasts 100 counters with a billion slots. The parcel extension changes the modulus. Problem 454 asks what happens without pair-table space. | — |
| Q14 | 4 | Repeated equality in part 2 develops into solving y − x = 3 in part 7 and deriving a modular complement at the exit. | — |
| Q15 | 4 | The chooser contrasts bounded indexing, sparse membership, sorting, two pointers and frequencies. Feedback identifies the condition behind each choice. | — |
| Q16 | 4 | Running versus final answers change sorting viability in part 1. The login challenge introduces delayed admission, while Beacon changes count to duration. | — |
| Q17 | 4 | Part 2 suggests indistinguishable histories, part 8 charges work to items and the debugging exercise stops at the first bad prefix. | — |
| Q18 | 4 | Badge counting, gap queries, reordered words, separate shifts and departure runs each add a different decision, with concrete results and costs. | — |
| Q19 | 4 | The sequence moves from equality on a given ID through choosing a summary and constructing keys to bounding a nested walk. The exit combines several decisions. | — |
| Q20 | 3 | Part 7 asks for three lookup questions but immediately prints y − 3 and 2 + 1 + 2 in the next visible paragraph. | B2. Students can copy the transformation. Fold the derivation after asking for each required key and contribution. |
| Q21 | 4 | Parts 4 and 6 price batch sorting versus hashing and sorted spelling versus a fixed histogram, including copy, comparison and space costs. | — |
| Q22 | 4 | A word set merges aba with abb even under perfect hashing. In part 8 starting at every departure repeats suffixes. Both mistakes recur in practice. | — |
| Q23 | 2 | Part 8 solves the essential decision of 128, including predecessor rejection, walking distinct starts and the duplicate trap. Part 6 plus signature code already supplies the main key for 49. | B3. Changing stride from ten to one can look like discovery. Teach the work bound on a different walk, or reserve the full departure solution until after a first attempt at 128. Keep grouping itself as a separate decision for 49. |
| Q24 | 4 | The two lab lanes isolate a temporary state difference, the word table separates false splits from false merges and the parcel lanes expose lost multiplicity. | — |
| Q25 | 4 | Steps 11–13 show old count, both tables and totals before and after publication. The parcel slider shows key needed, addition and post-insertion counts. | — |
| Q26 | 3 | The lab accepts empty, singleton, repeated and 12-letter inputs. The word fields accept empty strings. The exit slider only replays one sample. | B4. Negative remainders and repeated zero cannot be stepped through. Offer the existing repair cases as slider presets. |
| Q27 | 4 | At lab step 4 both tables have one A while totals differ. The third parcel shows identical needed remainders but contributions 1 and 2 side by side. | — |
| Q28 | 4 | Lab lines 6 and 7 isolate add versus publish, including the reversed lane’s pending read. Exhaustive snapshots and Python repair comparisons agreed. | — |
| Q29 | 3 | Step prompts precede updates, but part 6 asks for a prediction on aba/baa with the complete table already visible. The exit proof also gives the third contribution before the slider. | B2. A visible answer can pass for a forecast. Start with rows concealed or ask about a different unseen edit, and move the parcel proof after the experiment. |
| Q30 | 3 | The lab’s singleton experiment and word note give specific observations. The fixed lab aim asks about the last A even after clearing the input or entering BBB. | B2. A learner may hunt for a nonexistent event. Name ABAA as the preset or tailor the prompt to the edited stream, including empty input. |
| Q31 | 4 | Parts 2–3 map the inner loop to a missing-zero read, addition and publication. The lab highlights those lines and the comparison gives a plain dict equivalent. | — |
| Q32 | 4 | Tricks contrasts set insertion, setdefault, replacement, tally and per-key lists. Parts 5 and 6 and practice apply the templates to different outputs. | — |
| Q33 | 4 | Counter missing access and explicit zeros have executable assertions. The witness generator demonstrates defaultdict(list) creating a fresh list on a miss. | — |
| Q34 | 4 | Tricks prices repeated list concatenation versus append and explains tuple copying. Part 6 and problem 49 account for hashing and full equality on long keys. | — |
| Q35 | 4 | Part 3 displays the two incorrect Python statements. The exit exposes two other executable mistakes and a selectable fix, with counterexamples. | — |
| Q36 | 3 | The debug loop checks every tiny prefix against the reference. The exit notice suggests a wrong answer can accidentally match, but none of its six examples hides an intermediate discrepancy at the finish. | B4. A learner may rely only on the total. Add [1, 6, 4, 1] and compare the equal-remainder and complement traces. |
| Q37 | 3 | The six slots cover membership, positions, grouping, tagged keys, unique runs and pair products. Returning all witnesses appears as a Two Sum follow-up inside the solution. | B5. Students can skip output-sensitive work. Offer an optional all-pairs task before the solution with a duplicate-heavy expected result. |
| Q38 | 4 | From 217 to 454 the extra demands are an actual index, equivalence classes, simultaneous constraints, aggregate work and multiplicities of generated pairs. | — |
| Q39 | 4 | Parts 5–8 equip the learner for position maps, words, separated rule tags, predecessor reasoning and combining two choices. The Sudoku prompt provides the exact units. | — |
| Q40 | 4 | All six begin with open prompts and direction questions. For 454, fixing the final two choices precedes grouping sums, then the exact negated lookup appears last. | — |
| Q41 | 3 | The six folded answers give working code and proofs. The Two Sum explanation counts one lookup per position even though a hit executes membership and a retrieval. Problem 217 also conflates probes and requests. | B1. Precision matters after teaching collisions. State a bounded number of dictionary operations per position and distinguish what happens on a hit. |
| Q42 | 4 | Problem 217 weighs a full set against early exit, 49 gives sorted keys and sparse Unicode counts, and 454 trades quadratic storage for cubic time. | — |
| Q43 | 4 | Each solution supplies edge cases and a further question with a folded answer. Examples include the lone top-left Sudoku digit, tie handling in 128 and 16 all-zero choices in 454. | — |
| Q44 | 4 | The 49 follow-up combines sorting or Counter with grouping. The 454 solution combines Cartesian enumeration and frequency lookup. The chooser connects sorted inputs to pointer elimination. | — |
| Q45 | 3 | Checks change letter equivalence, hash distribution and output type. The hash item says “Distinct objects”, which permits separate instances that compare equal. | B6. A learner may conflate identity and equality. Specify pairwise unequal keys, and contrast two separate but equal objects in feedback. |
| Q46 | 4 | A single scan exposes the reversed statements. Repair results distinguish wrong congruence from a Boolean contribution on [0, 0, 0]. | — |
| Q47 | 4 | The login prompt requests an oral baseline, failing shortcut, proof, cost and test. Mixed stages preserve the argument before comparison. | — |
| Q48 | 3 | Beacon requires a genuinely new offset and a duration adaptation. Field calibration repeats the exact closest-pair prompt and method from the exit chooser. | B7. Recall can masquerade as independent method selection. Change the chooser to another ordering task or give Field a different constraint requiring a new elimination argument. |
| Q49 | 4 | The folded recap follows an unaided recall request. It covers signal, state choices, insertion order, tiny tests, key and output costs and the ordered-neighbor exception. | — |
| Q50 | 4 | Quiz retry keeps first selections. Practice records help separately from fresh attempts. Mixed ratings identify the first missing stage and the review queue gives return dates. | — |
| H1 | 4 | Part 4 and the method chooser contrast bounded IDs, sparse streams and ordered neighbors. The modulus extension changes table viability. | — |
| H2 | 4 | AAB/ABB and AABBA/ABBBA defeat presence and latest index. Part 5 uses ABBA/BAAB to separate position from count and asks for earliest, latest and all partners. | — |
| H3 | 4 | Part 3 proves uniqueness by later endpoint and derives the batch identity. Empty input and repeated labels agreed with direct enumeration. | — |
| H4 | 4 | Lab steps 3–4 isolate the early write and false self-pair. Part 7 explains why disjoint populations allow a complete index before querying. | — |
| H5 | 4 | The key table tests both ordering and multiplicity. Part 6 proves both directions via matched occurrences. The changed equivalence in the quiz makes presence sufficient. | — |
| H6 | 3 | The collision diagram, typed keys and fixed-hash Label example teach the right distinction. The ambiguous quiz and problem 217 probe claim weaken that distinction. | B1 and B6. Separate requests from slot probes and object identity from equality. Test equal and unequal fixed-hash labels. |
| H7 | 4 | Part 6 prices ordering, joining, initial hashing, comparison and σ counter slots. Problem 49 totals the work and retained slots across groups. | — |
| H8 | 4 | The shift example adds sensor identity, Sudoku distinguishes rule types and the exit requires a complementary residue. Beacon removes the time index algebraically. | — |
| H9 | 4 | Part 8 counts successful and failed tests and challenges repeated starts. Problem 454 counts both pair products and explains why duplicates still contribute. | — |
| H10 | 3 | Part 5, the witness generator and the quiz cover O(n + P) and output space. The independent adaptation to sums is hidden with the solution. | B5. Ask for all index pairs and a cost argument before showing the generator adaptation. Check duplicate values and distinct positions. |

## Handoff to A

- **B1 · Operation counts.** In 217 distinguish at most n membership operations and n insertions from probe counts. In 1 include the successful retrieval. Retest by walking [3, 3] with target 6.
- **B2 · Predictions.** Give students a chance to answer before revealing the shift transformation, first word table and parcel proof. Check the aim after editing to an empty stream and BBB.
- **B3 · Practice independence.** Preserve a genuine derivation for 128. One option is to teach aggregate work using disjoint buckets, then ask the learner to discover the predecessor rule in practice. For 49 require a grouping plan that preserves repeated input occurrences before showing the grouping code.
- **B4 · Repair trace.** A direct enumeration confirmed that [1, 6, 4, 1] gives contributions 0, 0, 2, 1 for complements and 0, 1, 0, 2 for equal residues. Both total three. Let the student locate the false match at the second arrival, including on the selected broken line. Exercise the other repair fixtures in the slider.
- **B5 · Witness transfer.** Offer an uncredited pre-solution variant of Two Sum with [3, 3, 3] and target 6. Require all three pairs and a separate memory bound for yielding versus collecting.
- **B6 · Equality.** With two distinct instances whose equality always succeeds and hashes are both 42, Python retained one entry. Specify unequal keys for the collision quiz. A comparison with two equal Label instances tests the distinction.
- **B7 · Mixed independence.** Keep a neutral ordering alternative while avoiding a verbatim method match between the exit and Field. Recheck the revised task with all help closed.

## Verification and limits

- `cd courses/python-interview && python3 test_course.py` passed 11,322 checks across 26 problems plus lab comparisons. This included displayed Python for all three parcel options against the simulator, the collision example and the teaching snippets.
- From the export root, `python3 /private/tmp/hash_oracle.py` verified 2,047 traces and witness lists, 75,791 practice cases and 39,056 mixed cases. It covers signed inputs, duplicate indices, randomized grouping and quadruples, Sudoku cell pairs and large boundary cases. I separately translated the login queue description and compared it against enumeration in 27,884 small stream and gap combinations. All agreed.
- Ran `/private/tmp/hash_ui.py` with Playwright and local Chrome on an ephemeral loopback server. Both themes at 390 and 1280 px passed. I inspected phone and desktop screenshots and ran an additional local session for the attempts above. The matrix exercised route aliases, old progress, notes, keyboard controls, invalid lab input, stepping, resets, quiz history, all hints, solutions, practice retries, mixed help and reloads. No page overflow or console errors surfaced in the matrix.
- The isolated export has no Git baseline for a diff check. External resources were excluded from the browser run. I did not verify live LeetCode access, submissions or documentation URLs, other browser engines, assistive technology or real calendar delays. No lesson files changed.

## Learning evidence

**Correctness.** Verified the tested solutions and trace transitions. The conceptual explanation is that the old frequency counts exactly the eligible first endpoints. Every legal pair has one later endpoint. Appending A to AAB and ABB adds two versus one despite equal sets and previous pair totals. A singleton breaks write-first immediately.

**Conceptual understanding.** The argument above is reviewer evidence only. No learner was observed. Ask a learner to defend the invariant and invent a pair of indistinguishable histories before revealing the examples. Understanding remains unverified.

**Delayed independent transfer.** Unverified. No delayed learner attempt, prompts, observer ratings, self-rating comparison or first missing step is available. Under T-005, have an observer independently label each of the five stages independent, prompted or missing on a fresh unlabeled problem after a delay. Compare the learner’s ratings and record the earliest disagreement separately from retries. A owns the editorial revisions. Human review and approval remain pending.
