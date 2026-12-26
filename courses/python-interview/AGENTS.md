# Python Coding Interview Prep

Read the root AGENTS.md and this course’s tracking files first. Teach experienced Python programmers to derive and defend interview solutions in English. Follow the eight modules in PLAN.md.

Before drafting, extending or reviewing a lesson, read the [lesson authoring and review guide](LESSON-GUIDE.md). Use its pilot examples and lesson brief to plan the discovery sequence, practice and independent assessment. Check the [PatternLab integration steps](LESSON-GUIDE.md#build-in-patternlab) before adding a slot.

This imported course uses PatternLab’s own static renderer in assets/app.js. Keep the shared engine unchanged. assets/catalog.js maps stable IDs to pilot slots. Keep storeKey patternlab.course.v1 and existing slots stable. Update ready and version when publishing lessons.

Each entry in lessons/lessons.js supplies the interactive lab, theory, a prediction quiz, Python tricks and six practice slots. Keep traces in assets/traces.js and full solutions with three hints in assets/problems.js. No lesson has human approval yet. Run python3 test_course.py here with Node installed.

## Reviewing lessons

For each new lesson, use the [four-agent workflow](LESSON-GUIDE.md#four-agent-workflow). Start a fresh Agent A to create the lesson and make both rounds of fixes. Start a separate fresh agent for each assessment, in sequence.

1. B reviews A’s draft. A addresses the findings, tests and commits the first revision.
2. C independently reviews the first revision. A addresses the findings, tests and commits the candidate.
3. D independently scores the candidate, then verifies the fixes and completes the comparison.

Give B, C and D clean contexts and the exact commit to review. Withhold prior scores, reviews and author explanations until each reviewer has saved their own findings. Follow the [review procedure](LESSON-GUIDE.md#review-procedure). Inspect the rendered site, interact with the widgets, check Python solutions and cite evidence for every score. Use [REVIEW.md](REVIEW.md) as the authoritative question bank and keep the guide’s appendix in sync. Score Q1–Q50 with the [approved weights](LESSON-GUIDE.md#scoring) and report topic checks separately.

Apply the [quality criteria](LESSON-GUIDE.md#quality-criteria) before rounding. Target ≥ 90/100 overall, ≥ 3.5/4 each for theory and teaching how to think, ≥ 3.0/4 in every other category, ≥ 2/4 on each applicable question including topic checks, and zero unresolved critical correctness issues.

Keep [review history](LESSON-GUIDE.md#review-history) under `reviews/<catalog-id>/` in `review-1.md`, `review-2.md`, `final-review.md` and `comparison.md`. Record commits, per-question and category scores, changes, fixes, tests and unresolved gaps. Preserve the baseline before substantial rewrites. If the candidate misses a target, return it to A and record a fresh independent verification of the corrected commit without overwriting prior scores.

Record correctness, conceptual understanding and delayed independent problem solving separately. Flag missing learner evidence. Only a person can approve a lesson and move it from `review` to `done`.

Theory lives in lessons/<catalog-id>.js and loads after lessons/lessons.js. Each guide supplies a cold problem, decision prompts, worked examples, checks and an interview challenge. Keep the question visible before its explanation. When adding a guide, include it in index.html and the source list in test_course.py.
