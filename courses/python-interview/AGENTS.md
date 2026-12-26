# Python Coding Interview Prep

Read the root AGENTS.md and this course’s tracking files first. Teach experienced Python programmers to derive and defend interview solutions in English. Follow the eight modules in PLAN.md.

Before drafting, extending or reviewing a lesson, read the [lesson authoring and review guide](LESSON-GUIDE.md). Use its pilot examples and lesson brief to plan the discovery sequence, practice and independent assessment. Check the [PatternLab integration steps](LESSON-GUIDE.md#build-in-patternlab) before adding a slot.

This imported course uses PatternLab’s own static renderer in assets/app.js. Keep the shared engine unchanged. assets/catalog.js maps stable IDs to pilot slots. Keep storeKey patternlab.course.v1 and existing slots stable. Update ready and version when publishing lessons.

Each entry in lessons/lessons.js supplies the interactive lab, theory, a prediction quiz, Python tricks and six practice slots. Keep traces in assets/traces.js and full solutions with three hints in assets/problems.js. No lesson has human approval yet. Run python3 test_course.py here with Node installed.

## Reviewing lessons

Follow the [review procedure](LESSON-GUIDE.md#review-procedure) and [scoring example](LESSON-GUIDE.md#scoring). Use [REVIEW.md](REVIEW.md) as the authoritative question bank. Keep the guide’s question appendix in sync with it. Score Q1–Q50 and report applicable topic checks separately. Review the baseline before a substantial rewrite and rescore the changed lesson before requesting approval. Preserve the evidence for each revision, following the [three-round scorecard](PILOT-REVIEW-V3.md) and [original review](PILOT-REVIEW.md).

Record correctness, conceptual understanding and delayed independent problem solving separately. Identify missing learner evidence and keep the lesson in review until human approval.

Theory lives in lessons/<catalog-id>.js and loads after lessons/lessons.js. Each guide supplies a cold problem, decision prompts, worked examples, checks and an interview challenge. Keep the question visible before its explanation. When adding a guide, include it in index.html and the source list in test_course.py.
