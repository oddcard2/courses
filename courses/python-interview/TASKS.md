# Tasks

## T-001 · Review the pilot lessons
Status: todo · Lesson: m01-l05, m04-l03, m06-l04 · Owner: you
What: Review each trace, practice sequence and hint progression.
Done when: A person approves each lesson or records feedback.

## T-003 · Review the rewritten theory with learners
Status: todo · Lesson: m01-l05, m04-l03, m06-l04 · Owner: you · From: F-001
What: Try the three interview challenges before expanding the comparisons. Ask a learner to defend a new variant without its topic label.
Done when: Record the learner’s proof, counterexample and complexity explanation for each challenge, then approve or identify remaining gaps.

## T-005 · Observe delayed transfer
Status: todo · Lesson: m01-l01, m01-l02, m01-l05, m04-l03, m06-l04 · Owner: you
What: Use Mixed interviews after a delay. Have an observer independently assess a learner’s first approach, rejected alternative, proof, tested code and changed constraint.
Done when: Compare independent, prompted and missing steps against the learner’s ratings on a fresh case for each topic. Use the first disagreement to inform T-003 for the pilots, T-009 for m01-l01 or T-011 for m01-l02.

## T-009 · Review hash tables and counting with a learner
Status: todo · Lesson: m01-l01 · Owner: you
What: Ask a learner to defend the prefix invariant and construct two histories that defeat a proposed summary. After a delay, use a fresh, unlabeled task under T-005.
See the [five remaining editorial suggestions](reviews/m01-l01/final-review.md) when deciding which examples to try.
Done when: A person compares the first attempt with the observer's ratings, records any gaps and approves the lesson or requests changes.

## T-011 · Review two pointers and k-sum with a learner
Status: todo · Lesson: m01-l02 · Owner: you
What: Ask a learner to justify a discarded row or column, construct a counterexample to moving both pointers and adapt the duplicate rule to count index triples. Use the [final assessment](reviews/m01-l02/final-review.md) to choose a follow-up. After a delay, run an unfamiliar, unlabeled task under T-005.
Done when: A person records the learner's argument, compares the first independent attempt with observer ratings, and approves the lesson or requests changes.

## Done

## T-010 · Build and review Two pointers and k-sum
Status: done (2026-12-27, PR pending) · Lesson: m01-l02 · Owner: agent
What: Publish the next lesson with six practice slots and two mixed interviews.
Done when: The author completes both revisions, three independent reviewers record scores and evidence, and tests cover solutions, traces, repairs and saved progress.

## T-004 · Implement and rescore the review recommendations
Status: done (2026-12-25, PR #151) · Lesson: m01-l05, m04-l03, m06-l04 · Owner: agent · From: F-002
What: Correct the voucher trace and add exit exercises, mixed interviews and independent retries.
Done when: The course tests and browser checks pass and PILOT-REVIEW-V3.md compares all 187 judgments across three rounds.

## T-006 · Document the lesson and review process
Status: done (2026-12-26, PR #164) · Lesson: course-wide · Owner: agent
What: Make the three pilots reusable as examples for future lessons and link the procedure from the course instructions.
Done when: The guide reproduces the approved questions, explains scoring and matches all nine published pilot scores.

## T-007 · Define independent lesson reviews
Status: done (2026-12-26, PR #164) · Lesson: course-wide · Owner: agent
What: Document one author, two independent review-and-fix rounds and a fresh final verifier.
Done when: Both the guide and course instructions specify reviewer independence, scoring targets and revision-linked reports.

## T-008 · Save the reusable lesson prompt
Status: done (2026-12-26, PR #165) · Lesson: course-wide · Owner: agent
What: Save the full prompt and a short instruction for launching a new agent without naming a lesson.
Done when: NEW-LESSON-PROMPT.md matches the four-agent workflow and PLAN.md links to it.

## T-002 · Extend the course
Status: done (2026-12-27, PR #176) · Lesson: m01-l01 · Owner: agent
What: Add the hash tables lesson after pilot review.
Done when: The lab, theory, quiz, tricks and six practice problems pass review and tests.

Verification note for the separate [A/B testing phone review, T-027](../ab-testing/TASKS.md) · The repository overflow test measured a 405 px document in a 390 px viewport on lesson 10.4 in both themes at main `74b1d61`. The Python changes leave that course untouched.
