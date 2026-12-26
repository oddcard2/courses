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
