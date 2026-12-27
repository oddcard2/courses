# m01-l02 · Two pointers and k-sum

## Author response to [review 1](review-1.md)

The draft was `2b5a25f`. The first revision is `06d232961d03196dab9db8b07037484aa54379bd`. The [topic questions](topic-questions.md), weights and six credited assignments are unchanged.

| Finding and source | Change | Commit | Retest evidence | Remaining issue and owner |
|---|---|---|---|---|
| B1 · Q4, Q48, P8 | Specified integer readings, asked what changes for fractions and subtracted the count strictly above the high bound. The integer shortcut now states its assumptions. | `5b6e786` | Reproduced 1 instead of 0 on [1, 4.5] at [3, 3]. The revised function returns 0. The course suite checks integer and half-integer gaps, including exact upper bounds and the next integer. The coordinator also checked 30,030 cases. | Resolved. |
| B2 · Q15, P1 | Replaced ambiguous motion labels with the contiguous sum and the count of eligible earlier endpoints. Added an example where ignoring the interior loses a cost of 9. | `5b6e786` | Exercised all five menus in Chrome. Choosing the contiguous window sum for the budget prompt now explains why the interior matters. | Resolved. |
| B3 · Q3, Q25, Q32, P5 | Added a folded suffix trace for each retained anchor. Each comparison gives the old and new indices, decision and index multiplicity. Added a path restoration exercise and runnable recursive search. | `06d2329` | At target 6 the bounds change from (1, 5) to (2, 5) to (4, 4), accounting for four index hits. Tested target 4, equal entries and editable inputs. Compared emitted pairs and k = 2 through 5 results against enumeration. | Resolved. |
| B4 · Q13 | Added the length limit for 4Sum and a separate sizing exercise comparing listing and existence under operation and storage budgets. | `06d2329` | Checked the two prefix counts and worst-case bounds by summation. The 200-entry scan permits 1,293,699 comparisons and the 2,000-entry scan permits 1,329,336,999. Opened the folded answer in Chrome. | Resolved. The exercise uses operation counts, without predicting wall time. |
| B5 · Q20, Q23, Q37, P6 | Folded the sensor proof, requested the lost witness and added a reversed score. Added an uncredited exact triple index-count problem with a tested implementation. | `06d2329` | Confirmed the initial sensor answer stays hidden. The count variant gives 4 on four zeros and 13 on mixed runs. Checked against explicit triples in the suite and 3,003 coordinator comparisons. | Resolved. Independent learner performance still needs observation. |
| B6 · Q50 | Explain how a visible final cue affects the next stage and restrict the coding rating when that cue remains visible. Fresh retries start without the restriction. | `5b6e786`, `06d2329` | First browser retest exposed that the menu still used the old rule. Connected it and tested the rendered options. Chrome then excluded Independent for proof and coding after three hints without opening the model. A retry restored it and kept the earlier prompted rating. Coordinator checked all 13 interviews. | Resolved for new and resumed attempts. Historical ratings remain as recorded. |

At the first revision, `python3 test_course.py` passed 39,025 solution checks across 32 problems plus trace, repair, assessment and variant checks. The Chrome run exercised the revised Theory, lab controls and edits, tricks, all practice details, review, both mixed interviews and a fresh retry at 390 and 1280 px in light and dark modes. No page exceptions, console errors or document overflow appeared. `git diff --check origin/main` passed.

These are implementation checks. A human reviewer and learner observer still need to assess conceptual understanding and delayed independent transfer.

## Author response to [review 2](review-2.md)

Agent C reviewed `06d2329`. The second revision is `78e483a085a15482fd44384cb15b80ddab6ec4f3`. The assessment questions, weights and credited assignments are unchanged.

| Finding and source | Change | Commit | Retest evidence | Remaining issue and owner |
|---|---|---|---|---|
| Q3 · Recursive paths | Added a call table behind the Part 7 question. It tracks the suffix start, remaining slots, target and path before each call and after each pop, including the skipped sibling. | `78e483a` | Opened the table in Chrome. The second 1 legally descends to (2, 2, 4) and restores [1] before the sibling 2. The recursive solver still passes k = 2 through 5 enumeration. | Resolved. |
| Q6, P8 · Decimal gaps | Made exact arithmetic an explicit condition, asked for a prediction and supplied both integer tenths and Decimal from source text. | `78e483a` | Reproduced the float difference 2.9999999999999996. Both exact representations count the boundary pair, while the half-unit regression at 3.5 remains excluded. | Resolved for the stated exact-unit contract. |
| Q20 · Reversed objective | Added the last legal endpoint, self-pair exclusion, exact step count and auxiliary space to Part 8. | `78e483a` | Compared the n − 1 scores with all legal pairs on arrays of lengths 1 through 5 over three qualities, including zero. | Resolved. |
| Q23 · Disjoint pairs | The optional #18 comparison requires a written overlap witness and an argument for when a sum may enter the table. The model explains the increasing-index split. | `9e74df9` | Confirmed the question precedes the comparison and the saved proposal survives reload. | Resolved as an opportunity to demonstrate reasoning. A human still needs to judge the argument. |
| Q25 · Duplicate runs | Added an expanded table for each matching suffix pair. Each move and each failed loop test has its own row. | `78e483a` | The default trace now shows (2, 5), (3, 5), (4, 5), a failed left equality check, (4, 4) and a failed right index guard. Tested these steps and guard counts with duplicate-heavy enumerations and opened the traces by keyboard. | Resolved. |
| Q40 · Graduated help | Kept both optional prompts available. Learners save an approach before unlocking the comparison on #15 or #18. The Python listing remains folded. | `9e74df9` | Browser checks found no comparison control initially. Submitting the proposal unlocked it. Saving an approach alone still allowed an independent solve. | Resolved. |
| Q50 · Comparison history | Store comparison access for the active attempt and its history. Preserve existing credit and reset current flags on a fresh attempt. | `9e74df9` | Opened only the comparison on both problems, reloaded, marked solved and saw assisted records due in one day. A fresh independent retry was due in three days. Opening help after completion preserved the result. An unfinished comparison survived in history after starting fresh. | Resolved. Historical attempts remain as originally recorded. |

The candidate passed `python3 test_course.py` with 39,025 solution checks over 32 problems, plus the new state and numerical regressions. `git diff --check origin/main` passed. Chrome passed at 390 and 1280 px in both themes with no page exceptions, console errors or document overflow. The run included the expanded guards, all six practice pages, editable inputs, keyboard controls, persisted notes and progress, retries and both mixed interviews. These simulations do not establish learner performance or human approval.

## Independent verification after scoring · Agent D · 2026-12-27

I saved the [candidate assessment](final-review.md) before reading the other reports and the two responses above. I then repeated the reported scenarios on `78e483a085a15482fd44384cb15b80ddab6ec4f3`. All three reviewers used [REVIEW.md](../../REVIEW.md) at `d5df055`, the same [eight diagnostics](topic-questions.md), prerequisites, assignments and weights. No question was excluded. The results measure editorial judgments made by different reviewers. A change in a rating can reflect a new concern about the same question.

| Round | Reviewed commit | Weighted /100 | Topic mean /4 | Editorial criteria |
|---|---|---|---|---|
| [B · Draft](review-1.md) | `2b5a25f43e721d1003144ef90384e6459d0b7798` | 94.3 | 3.50 | Numerical targets met. Correctness missed on B1. |
| [C · Revision](review-2.md) | `06d232961d03196dab9db8b07037484aa54379bd` | 96.3 | 3.88 | Met. Decimal assumptions and help records still needed attention. |
| [D · Candidate](final-review.md) | `78e483a085a15482fd44384cb15b80ddab6ec4f3` | 97.0 | 4.00 | Met. No unresolved critical issue found. |

### Retest of each finding

These are my checks against the candidate. The author tables above identify the implementing commits. I used the rendered lesson in Chrome, executed the displayed Python and checked saved attempt records after reload. I did not regrade earlier commits.

| Finding | Candidate observation | Disposition |
|---|---|---|
| B1 · Gap domain | On [1, 4.5] with [3, 3], subtracting the helper at 4 still reproduces the old erroneous 1. The rendered rewrite subtracts gaps strictly above 3 and returns 0. [1, 4] returns 1 and [1, 5] returns 0. | Fixed. The stated integer shortcut and exact comparison have different domains. |
| B2 · Method names | The old ambiguous option is absent. Selecting the window for the budget explains why [2, 9, 2] costs 13. Selecting eligible earlier endpoints for gaps explains why interior values are irrelevant. All five intended selections passed. | Fixed. |
| B3 · Suffixes and recursion | At target 6 the first miss rejects the second 1 and the next hit covers four suffix pairs. At 4 the first two probes drop 3s and both 1s survive. The generator and recursive template are executable. The course suite compares k = 2 through 5 to enumeration. | Fixed. See also C Q3 and Q25. |
| B4 · Budget | I independently summed possible prefixes and comparison bounds for #18. At 200 the counts are 19,503 and 1,293,699. At 2,000 they are 1,995,003 and 1,329,336,999. Two table passes of at most 1,995,003 operations each fit the stated existence budget. | Fixed under the stated operation model. |
| B5 · Premature reveal and multiplicity | Both sensor derivations were hidden on first load. The question asks which pair moving right loses. I ran the optional #15 implementation from the opened comparison and got 4 on four zeros and 13 on the mixed input. | Fixed. D's distinct concerns about other examples and practice remain below. |
| B6 · Algorithm hint | In Clock agreement I requested all three cues at proof, resumed during coding and saw the algorithm. Neither proof nor coding offered Independent. The next unaided run restored both options. History showed Revisit followed by Independent. | Fixed for the tested new and resumed attempts. |
| C Q3 · Call path | I opened the Part 7 table. The second 1 leads to (2, 2, 4) with [1, 1], returns to [1], and the next call uses [1, 2]. The redundant root sibling is marked separately. | Fixed. D Q3 concerns the sensor example. |
| C Q6 and P8 · Exact decimals | In the rendered rewrite 4.1 − 1.1 produced 2.9999999999999996 and the float count was 0. Integer tenths with scaled bounds and Decimal values from text each gave 1. The learner is asked to predict this before opening the explanation. | Fixed for the specified representations. |
| C Q20 · Reverse objective | The folded answer ends at j = 1 and excludes j = 0. I compared the n − 1 scores against all legal pairs for every list of lengths 1–6 over qualities 0–3, including the no-pair case. | Fixed. D Q20 concerns the closest-sum setup. |
| C Q23 · Disjointness | #18 asks for an overlap witness and a rule for admission before the budget comparison. I entered the reused 1 + 2 pair and the requirement that both stored positions precede k. The saved response survived reload. | Fixed as a prompt. The application accepts free text. A human must evaluate the argument. |
| C Q25 · Run guards | Expanding the default hit showed (2, 5), (3, 5), (4, 5), a stop at 3 ≠ 2, (4, 4) and a stop at L = R. At target 4 the two guards stopped at (2, 3) and (2, 2). | Fixed. |
| C Q40 · Help sequence | In clean sessions for #15 and #18 the optional question was present and its comparison control absent. A saved proposal unlocked the control with the solution still folded. Saving only the proposal allowed independent completion. | Fixed. |
| C Q50 · Comparison history | On both pages I saved a proposal and opened only the comparison. After reload and completion, history recorded comparison help and a one-day interval. Fresh completion retained that entry and added an independent record due in three days. Starting over before completing kept the unfinished assisted record. Opening a comparison after a clean completion preserved that result. | Fixed for the tested flows. Previously recorded judgments remain historical. |

### Category and overall changes

The item tables determine the sums. I divided each sum by its question count for the mean, then multiplied by the category weight divided by four for points. I used exact fractions for differences and thresholds. Means, contributions and their changes are shown to two decimal places. Overall scores and changes use one decimal place. The separate topic mean has no weight.

| Measure | Draft B | Revision C | Candidate D | C − B | D − C | D − B |
|---|---:|---:|---:|---:|---:|---:|
| Theory · Q1–8 · sum /32 | 30 | 30 | 31 | 0 | +1 | +1 |
| Theory · mean /4 | 3.75 | 3.75 | 3.88 | 0.00 | +0.13 | +0.13 |
| Theory · points /25 | 23.44 | 23.44 | 24.22 | 0.00 | +0.78 | +0.78 |
| Teaching how to think · Q9–17 · sum /36 | 34 | 36 | 36 | +2 | 0 | +2 |
| Teaching how to think · mean /4 | 3.78 | 4.00 | 4.00 | +0.22 | 0.00 | +0.22 |
| Teaching how to think · points /25 | 23.61 | 25.00 | 25.00 | +1.39 | 0.00 | +1.39 |
| Worked examples · Q18–23 · sum /24 | 22 | 22 | 22 | 0 | 0 | 0 |
| Worked examples · mean /4 | 3.67 | 3.67 | 3.67 | 0.00 | 0.00 | 0.00 |
| Worked examples · points /15 | 13.75 | 13.75 | 13.75 | 0.00 | 0.00 | 0.00 |
| Visualizations · Q24–30 · sum /28 | 27 | 27 | 27 | 0 | 0 | 0 |
| Visualizations · mean /4 | 3.86 | 3.86 | 3.86 | 0.00 | 0.00 | 0.00 |
| Visualizations · points /10 | 9.64 | 9.64 | 9.64 | 0.00 | 0.00 | 0.00 |
| Python · Q31–36 · sum /24 | 23 | 24 | 24 | +1 | 0 | +1 |
| Python · mean /4 | 3.83 | 4.00 | 4.00 | +0.17 | 0.00 | +0.17 |
| Python · points /10 | 9.58 | 10.00 | 10.00 | +0.42 | 0.00 | +0.42 |
| Practice · Q37–44 · sum /32 | 31 | 31 | 30 | 0 | -1 | -1 |
| Practice · mean /4 | 3.88 | 3.88 | 3.75 | 0.00 | -0.13 | -0.13 |
| Practice · points /10 | 9.69 | 9.69 | 9.38 | 0.00 | -0.31 | -0.31 |
| Assessment · Q45–50 · sum /24 | 22 | 23 | 24 | +1 | +1 | +2 |
| Assessment · mean /4 | 3.67 | 3.83 | 4.00 | +0.17 | +0.17 | +0.33 |
| Assessment · points /5 | 4.58 | 4.79 | 5.00 | +0.21 | +0.21 | +0.42 |
| Overall /100 | 94.3 | 96.3 | 97.0 | +2.0 | +0.7 | +2.7 |
| Topic sum /32 | 28 | 31 | 32 | +3 | +1 | +4 |
| Topic mean /4 | 3.50 | 3.88 | 4.00 | +0.38 | +0.13 | +0.50 |

### Individual scores and changes

| Question | Draft B | Revision C | Candidate D | C − B | D − C | D − B |
|---|---:|---:|---:|---:|---:|---:|
| Q1 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q2 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q3 | 3 | 3 | 3 | 0 | 0 | 0 |
| Q4 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q5 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q6 | 4 | 3 | 4 | -1 | +1 | 0 |
| Q7 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q8 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q9 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q10 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q11 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q12 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q13 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q14 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q15 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q16 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q17 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q18 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q19 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q20 | 3 | 3 | 3 | 0 | 0 | 0 |
| Q21 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q22 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q23 | 3 | 3 | 3 | 0 | 0 | 0 |
| Q24 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q25 | 3 | 3 | 4 | 0 | +1 | +1 |
| Q26 | 4 | 4 | 3 | 0 | -1 | -1 |
| Q27 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q28 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q29 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q30 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q31 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q32 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q33 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q34 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q35 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q36 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q37 | 3 | 4 | 3 | +1 | -1 | 0 |
| Q38 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q39 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q40 | 4 | 3 | 4 | -1 | +1 | 0 |
| Q41 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q42 | 4 | 4 | 3 | 0 | -1 | -1 |
| Q43 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q44 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q45 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q46 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q47 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q48 | 3 | 4 | 4 | +1 | 0 | +1 |
| Q49 | 4 | 4 | 4 | 0 | 0 | 0 |
| Q50 | 3 | 3 | 4 | 0 | +1 | +1 |
| P1 | 3 | 4 | 4 | +1 | 0 | +1 |
| P2 | 4 | 4 | 4 | 0 | 0 | 0 |
| P3 | 4 | 4 | 4 | 0 | 0 | 0 |
| P4 | 4 | 4 | 4 | 0 | 0 | 0 |
| P5 | 3 | 4 | 4 | +1 | 0 | +1 |
| P6 | 3 | 4 | 4 | +1 | 0 | +1 |
| P7 | 4 | 4 | 4 | 0 | 0 | 0 |
| P8 | 3 | 3 | 4 | 0 | +1 | +1 |

### Interpreting changes and remaining work

The exact weighted totals are 47525/504, 4045/42 and 21725/224. All category means and all individual scores stayed above the numerical floors in every round. The draft failed the separate correctness requirement. The revised exact-domain demonstration and boundary tests close that issue. The final total is 2.7 points above the draft.

- **B to C.** Q4, Q13, Q15, Q32, Q37 and Q48 rose with the range correction, budget comparison, method labels, recursive search and multiplicity task. P1, P5 and P6 rose as well. Q6 fell when C identified binary float rounding in the new domain. Q40 fell because the optional comparison could bypass the intended hints. Both recovered in D.
- **C to D.** The expanded guard trace raised Q25. Q50 rose after comparison history was corrected. P8 rose with the exact decimal demonstration. Q26 fell because the exit still accepts only presets. Q37 fell because there is no practice implementation of a cap range count. The added triple variant works. Q42 fell because #15 mentions a hash alternative without showing duplicate handling. These lower ratings identify limits of coverage. The earlier reported failures did not recur.
- **Author follow-up.** The [candidate report](final-review.md) gives six optional teaching changes. Besides Q26, Q37 and Q42 above, Q3 would benefit from a sensor score diagram, Q20 from asking learners to choose the first closest-sum candidate, and Q23 from a new spacing constraint before the generic template. Those three scores stayed at 3 throughout, even as the specific supporting evidence changed.

**Human review remains open.** The automated suite, additional enumeration, browser runs and targeted retests support implementation correctness. No learner defense or delayed independent interview was observed. A person should ask for a proof and a new counterexample, then observe an unfamiliar unlabeled problem after a delay. Compare the observer's independent, prompted or missing rating at each stage with the learner's first self-rating and record the first disagreement. Keep retries separate. The lesson remains in review until a person approves it.
