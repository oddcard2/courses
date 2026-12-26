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
