# m01-l01 · Review comparison

## First revision · Agent A · 2026-12-26

[Independent draft review](review-1.md) at e764c53. The [topic questions](topic-questions.md) and [rubric](../../REVIEW.md) stayed fixed. These rows record the author's implementation checks. Reviewer D will separately verify the fixes after scoring.

| Finding and source | Change or reason deferred | Commit | Retest evidence | Remaining issue and owner |
|---|---|---|---|---|
| B1 · Q5, Q41, H6 | Distinguished a membership request from slot probes in 217 and 128. Counted both membership and retrieval on a Two Sum hit. | 47cb3ae | [3, 3] at 6 checks and inserts 0, then checks and retrieves 0. The Python test returned [0, 1]. | Addressed |
| B2 · Q20, Q29, Q30 | Folded the shift derivation, cleared results after word edits until Compare keys, moved the folded parcel proof after the experiment and named ABAA in the lab aim. | 47cb3ae | Chrome checked hidden key results after edits, unopened proof after submission and the lab aim on empty input and BBB. | Addressed |
| B3 · Q23 | Part 8 now derives aggregate cost using disjoint locker lists. The learner chooses where to start a walk in 128. Problem 49 asks for a grouping plan preserving both copies of tea. | 47cb3ae | Read prompts before hints, checked repeated-word output against sorted spellings, tested repeated starts and compared 19,532 run cases in the independent script. | Addressed. Discovery by a learner remains unverified under T-005. |
| B4 · Q26, Q36 | Added all seven presets and synchronized the selected repair with a three-rule trace. | 47cb3ae | Chrome stepped through all seven, including empty, negatives and zeros. [1, 6, 4, 1] produced 0, 1, 0, 2 versus 0, 0, 2, 1. Automated checks confirmed the same totals in Python and JavaScript. | Addressed |
| B5 · Q37, H10 | Added an optional Two Sum variant before hints and the solution, asking for all witnesses and output storage. | 47cb3ae | Opened the separate check in Chrome. Compared all three expected index pairs for [3, 3, 3] at 6 with explicit enumeration. | Addressed |
| B6 · Q45, H6 | Specified pairwise unequal keys. Extended the collision example to compare equal but separate instances. | 47cb3ae | Executed the displayed Label code. Three objects shared one hash. The set and dict each retained two keys and the replacement affected only the equal entry. | Addressed |
| B7 · Q48 | Replaced the chooser's closest-pair prompt with reporting sorted run counts. Kept Field calibration and its saved slot unchanged. | 47cb3ae | Tried every chooser option. Reopened mixed case 11 with labels and help hidden. Checked its minimum against exhaustive pairs on short inputs. | Addressed. Delayed transfer still requires a learner. |

The revision passed 11,324 solution checks on 26 problems plus trace, repair, interview and snippet tests. The additional independent script passed 2,047 trace and witness cases, 75,791 problem checks and 39,056 mixed checks. Local Chrome passed 390 and 1280 px in light and dark themes. No external submissions or learner observations were performed.

## Second revision · Agent A · 2026-12-26

[Independent second review](review-2.md) at 47cb3ae. The same rubric and topic checks apply to the candidate. These are author retests.

| Finding and source | Change or reason deferred | Commit | Retest evidence | Remaining issue and owner |
|---|---|---|---|---|
| C1 · Q3 | Added a folded table comparing value-only counts with sensor-and-value counts after each morning reading. | cf32a13 | Chrome confirmed the table starts folded and shows two candidates versus one red match. Direct enumeration found one red match. | Addressed |
| C2 · Q15 | Asked for the least information needed per ID. The chooser acknowledges that frequency lookup also works and asks which information can be dropped. | cf32a13 | Chrome selected both frequency lookup and set membership and checked each explanation. | Addressed |
| C3 · Q20 | Moved the ticket search question ahead of the four sums, lookup and cost. | cf32a13 | Chrome verified that the prompt appears before the result. Enumerating all triples gave four valid choices. | Addressed |
| C4 · Q23 | Added a pre-hint grouping variant to 49 with batch identity, a minimal counterexample and a second rule ignoring batch. | cf32a13 | Chrome opened the separate check with the main solution closed. Empty words from batches 7 and 8 produced two compound keys in Python. | Addressed |
| C5 · Q29 | The singleton note asks which state diverges first. The corresponding steps explain the result. | cf32a13 | Chrome loaded A and stepped the trace. Assertions confirmed the first table difference at step 3 and the first difference in totals at step 4. | Addressed |
| C6 · Q36 | Moved invariant assertions into the instrumented pair counter and identified the exact two lines to exchange. | cf32a13 | Reversing those updates in the displayed snippet failed with `j=0 old=0 added=1 total=1 expected=0`. The unchanged version passed all tiny inputs. | Addressed |
| C7 · Q37 | Added a separate five-counter implementation exercise and folded Python model. | cf32a13 | Ran the model on all seven presets and all 1,093 streams of length 0–6 over −1, 0 and 1 against pair enumeration. Opened the rewrite on phone and desktop. | Addressed |
| C8 · H7 | Asked learners to distinguish temporary key builds from retained groups for two contrasting workloads. | cf32a13 | Two 1,000-word workloads retained 2 versus 100,000 sorted characters and 26 versus 26,000 tuple slots. Both grouped outputs matched the reference. | Addressed |

The candidate passed 11,326 solution checks on 26 problems plus the trace, repair, interview, snippet and mutation tests. The additional independent script passed 2,047 trace and witness cases, 75,791 practice checks and 39,056 mixed checks. Local Chrome passed 390 and 1280 px in both themes. JavaScript syntax and `git diff --check origin/main` passed. No learner or observer took part. Conceptual understanding and delayed transfer remain unverified.

## Candidate verification · Agent D · 2026-12-27

I saved the [independent final review](final-review.md) before opening the earlier reports or disposition tables. I then checked each finding against the same candidate, `cf32a139afb5ecec7a2145a21fd23c210da62119`. The table combines the original candidate test evidence with targeted reruns after scoring. The requested changes in all 15 rows hold. The separate editorial reservations below remain open.

| Finding | Result | Candidate evidence |
|---|---|---|
| B1 | Verified | Read the operation counts in 217, 1 and 128. A membership request may require several probes. On [3,3] at 6 the first miss stores position 0 and the second hit retrieves it. Python returned [0,1]. |
| B2 | Verified | Before revealing part 7, no y − 3 appeared. The word table started blank, classified aba/baa, cleared on editing and exposed the false set match for aba/abb only after another click. Submitting the parcel argument left its proof closed. Both empty input and BBB retained an explicit ABAA preset reference. |
| B3 | Verified | Locker lists teach aggregate work without giving 128’s missing-predecessor test. Python returned 3 on [2,4,3,2] and 5,001 on 10,000 copies of −1 followed by 0 through 4,999. The starter for 49 asks about duplicates and both copies of tea survived alongside ate. See the remaining overlap under Q23. |
| B4 | Verified | I stepped all seven presets in the browser matrix and rechecked both selected lines on [1,6,4,1]. Equal residue added 0,1,0,2 and frequency added 0,0,2,1. The arrow followed the selected line. Both finished at 3. The numeric results agree with the Python tests. |
| B5 | Verified | Before hints or the solution, the optional task in 1 asks for a one-pass method, witnesses and separate storage costs. Enumerating [3,3,3] at 6 gave (0,1), (0,2), (1,2), matching the folded check. |
| B6 | Verified | The quiz now specifies pairwise unequal keys. Two always-equal instances hashing to 42 occupied one slot in a set. In the displayed Label exercise three instances with one hash produced two keys, with the second a updating the first. |
| B7 | Verified | The chooser now asks for ordered counts. I opened #mix/11 separately without help. It asked for a minimum difference and showed no method. The ordered-neighbor answer for [0,10,1] was 1, versus 9 under acquisition adjacency. |
| C1 | Verified | The folded part 7 table opened to two value-only candidates and one red candidate. Filtering the two morning readings by sensor and the required value independently gave one. |
| C2 | Verified | The sparse prompt asks for the least information per ID. Selecting Frequency lookup acknowledged the valid richer state and Set membership received the minimal-state explanation. |
| C3 | Verified | The question about repeated ticket searches was visible before the sums and answer. Enumerating [1,1] × [2,3] × [4,4] gave four exact triples. |
| C4 | Verified | The new batch task appears with 49’s hints and main solution closed. Empty strings from batches 7 and 8 produced two compound keys but one word-only key. |
| C5 | Verified | The singleton note asks for a forecast. On A the tables diverged at step 3 with totals 0 and 0. At step 4 the tables matched and totals became 0 and 1. |
| C6 | Verified | The course test exchanged the two marked updates inside the displayed instrumented function. The first failed prefix reported `j=0 old=0 added=1 total=1 expected=0`. The original passed its exhaustive checks. |
| C7 | Verified | The optional array task appeared before its model. The five-counter implementation matched positional enumeration on all 1,093 streams of lengths 0–6 over −1, 0 and 1 and matched the frequency patch on the seven presets. |
| C8 | Verified | I built 1,000 alternating ab/ba strings and 1,000 length-100 words with distinct histograms. The first workload built 2,000 sorted characters and 26,000 tuple slots, retaining 2 and 26. The second retained all 100,000 characters or 26,000 slots. Python grouped them into 1 and 1,000 classes. |

### Interpreting the scores

All reviewers used the same [rubric](../../REVIEW.md) at `779cd8a`, [diagnostics](topic-questions.md), prerequisites and denominators. This is a new lesson. [B](review-1.md) assessed the initial draft `e764c53`, [C](review-2.md) the first revision `47cb3ae` and [D](final-review.md) the candidate `cf32a13`. The comparisons preserve all three judgments. The figures below use exact fractions until display. H1–H10 have no weight.

- All three versions met every editorial target before rounding. Each reviewer found zero unresolved critical correctness issues. The weighted score increased by 2.4851 points from draft to candidate.
- B to C recorded decreases on Q3, Q15 and H7. C identified gaps in visualizing composite keys, accepting a valid richer state and comparing retained storage. The candidate addresses all three. D’s Q3 concern instead involves the queue in the login challenge.
- C to D recorded decreases on Q26 and Q40. D would allow a custom parcel array beyond the seven working presets and delay naming the split in 454’s first hint. The higher ratings for Q29 and Q37 offset those changes within the same two categories.
- Q20 stayed at 3 for different reasons. The shift and ticket discoveries now precede the answers. D would add a two-sided example for nearest-value search. Q23 improved over B, but 49 still follows a worked signature. The batch challenge adds a new decision. Consider trying it before showing the signature.
- **Remaining work.** The course author can consider these five refinements (Q3, Q20, Q23, Q26, Q40) after learner feedback. No editorial threshold requires another revision. A human owns approval.

### Category means, weighted points and totals

| Question or measure | Draft B | Revision C | Candidate D | C − B | D − C | D − B |
|---|---:|---:|---:|---:|---:|---:|
| Theory Q1–8 mean /4 | 3.8750 | 3.8750 | 3.8750 | 0.0000 | 0.0000 | 0.0000 |
| Theory Q1–8 points /25 | 24.2188 | 24.2188 | 24.2188 | 0.0000 | 0.0000 | 0.0000 |
| Teaching how to think Q9–17 mean /4 | 4.0000 | 3.8889 | 4.0000 | −0.1111 | +0.1111 | 0.0000 |
| Teaching how to think Q9–17 points /25 | 25.0000 | 24.3056 | 25.0000 | −0.6944 | +0.6944 | 0.0000 |
| Worked examples Q18–23 mean /4 | 3.5000 | 3.6667 | 3.6667 | +0.1667 | 0.0000 | +0.1667 |
| Worked examples Q18–23 points /15 | 13.1250 | 13.7500 | 13.7500 | +0.6250 | 0.0000 | +0.6250 |
| Visualizations Q24–30 mean /4 | 3.5714 | 3.8571 | 3.8571 | +0.2857 | 0.0000 | +0.2857 |
| Visualizations Q24–30 points /10 | 8.9286 | 9.6429 | 9.6429 | +0.7143 | 0.0000 | +0.7143 |
| Python Q31–36 mean /4 | 3.8333 | 3.8333 | 4.0000 | 0.0000 | +0.1667 | +0.1667 |
| Python Q31–36 points /10 | 9.5833 | 9.5833 | 10.0000 | 0.0000 | +0.4167 | +0.4167 |
| Practice Q37–44 mean /4 | 3.7500 | 3.8750 | 3.8750 | +0.1250 | 0.0000 | +0.1250 |
| Practice Q37–44 points /10 | 9.3750 | 9.6875 | 9.6875 | +0.3125 | 0.0000 | +0.3125 |
| Assessment Q45–50 mean /4 | 3.6667 | 4.0000 | 4.0000 | +0.3333 | 0.0000 | +0.3333 |
| Assessment Q45–50 points /5 | 4.5833 | 5.0000 | 5.0000 | +0.4167 | 0.0000 | +0.4167 |
| Topic H1–10 mean /4 | 3.8000 | 3.9000 | 4.0000 | +0.1000 | +0.1000 | +0.2000 |
| **Weighted total /100** | 94.8140 | 96.1880 | 97.2991 | +1.3740 | +1.1111 | +2.4851 |
| Lowest Q or H /4 | 2 | 3 | 3 | +1 | 0 | +1 |

### All individual ratings

| Question or measure | Draft B | Revision C | Candidate D | C − B | D − C | D − B |
|---|---:|---:|---:|---:|---:|---:|
| Q1 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q2 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q3 | 4 | 3 | 3 | −1 | 0 | −1 |
| Q4 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q5 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q6 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q7 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q8 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q9 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q10 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q11 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q12 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q13 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q14 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q15 | 4 | 3 | 4 | −1 | +1 | 0 |
| Q16 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q17 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q18 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q19 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q20 | 3 | 3 | 3 | 0 | 0 | 0 |
| Q21 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q22 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q23 | 2 | 3 | 3 | +1 | 0 | +1 |
| Q24 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q25 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q26 | 3 | 4 | 3 | +1 | −1 | 0 |
| Q27 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q28 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q29 | 3 | 3 | 4 | 0 | +1 | +1 |
| Q30 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q31 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q32 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q33 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q34 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q35 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q36 | 3 | 3 | 4 | 0 | +1 | +1 |
| Q37 | 3 | 3 | 4 | 0 | +1 | +1 |
| Q38 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q39 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q40 | 4 | 4 | 3 | 0 | −1 | −1 |
| Q41 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q42 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q43 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q44 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q45 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q46 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q47 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q48 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q49 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q50 | 4 | 4 | 4 | 0 | 0 | 0 |
| H1 | 4 | 4 | 4 | 0 | 0 | 0 |
| H2 | 4 | 4 | 4 | 0 | 0 | 0 |
| H3 | 4 | 4 | 4 | 0 | 0 | 0 |
| H4 | 4 | 4 | 4 | 0 | 0 | 0 |
| H5 | 4 | 4 | 4 | 0 | 0 | 0 |
| H6 | 3 | 4 | 4 | +1 | 0 | +1 |
| H7 | 4 | 3 | 4 | −1 | +1 | 0 |
| H8 | 4 | 4 | 4 | 0 | 0 | 0 |
| H9 | 4 | 4 | 4 | 0 | 0 | 0 |
| H10 | 3 | 4 | 4 | +1 | 0 | +1 |

### Verification scope and learning evidence

**Correctness.** The candidate run passed 11,326 course checks across 26 problems, plus the trace and repair comparisons. A separate oracle checked 2,047 traces and witness lists, 75,791 practice cases and 39,056 mixed cases. I also translated the login queue rule into Python and compared it with enumeration on 27,884 stream and gap combinations. All agreed. Chrome passed both themes at 390 and 1280 px with loopback-only requests, including legacy routes, retained progress, keyboard controls, help, retries and mixed drafts. The branch changes through the candidate passed `git diff --check origin/main...cf32a13`. Live submissions, external sites, other browsers and assistive technology were outside this run.

**Conceptual understanding.** Unverified with a learner. Ask for the prefix proof, a counterexample to a weaker state and a prediction of the first bad update. Record what the learner supplies before any cue.

**Delayed independent problem solving.** Unverified. A reviewer’s same-session attempt cannot establish delayed transfer. After a delay, give a learner an unfamiliar unlabelled task. An observer should record task framing, comparison, proof, tested code with costs and adaptation as independent, prompted or missing. Compare these observations with self-ratings, record the earliest disagreement and retain first attempts separately from retries. Keep the lesson in review until human approval.
