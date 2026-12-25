# Python Coding Interview Prep

Read the root AGENTS.md and this course’s tracking files first. Teach experienced Python programmers to derive and defend interview solutions in English. Follow the eight modules in PLAN.md.

This imported course uses PatternLab’s own static renderer in assets/app.js. Keep the shared engine unchanged. assets/catalog.js maps stable IDs to pilot slots. Keep storeKey patternlab.course.v1 and existing slots stable. Update ready and version when publishing lessons.

Each entry in lessons/lessons.js supplies the interactive lab, theory, a prediction quiz, Python tricks and six practice slots. Keep traces in assets/traces.js and full solutions with three hints in assets/problems.js. No lesson has human approval yet. Run python3 test_course.py here with Node installed.

## Reviewing lessons

Use [REVIEW.md](REVIEW.md) before substantial rewrites and before requesting approval of a new lesson. Keep the evidence from each review with its revision. The first review is in [PILOT-REVIEW.md](PILOT-REVIEW.md).

Theory lives in lessons/<catalog-id>.js and loads after lessons/lessons.js. Each guide supplies a cold problem, decision prompts, worked examples, checks and an interview challenge. Keep the question visible before its explanation. When adding a guide, include it in index.html and the source list in test_course.py.
