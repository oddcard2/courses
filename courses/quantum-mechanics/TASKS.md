# Quantum Mechanics for Linear Algebra Graduates: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-001 · Review lessons 1 to 4 and the reference page
Status: todo · Lessons: 1–4, reference · Owner: you · From: —
What: all were published before the move. Approve them or add feedback in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.

## T-004 · Offer the refresher box and notation decoder to shared/
Status: todo · Owner: agent · From: decision 2026-11-29
What: other courses could use these two components (a collapsible "refresher" before a concept, and tap-a-symbol explanations in formulas). Rebuild them as shared components in `shared/engine`, documented in `shared/COMPONENTS.md`, without changing this course (it keeps its own copies). Low priority: do it when another course asks for one.
Done when: both are documented shared components and `tools/screens.py` shows no change in the CV course.

## T-005 · Verify lesson 5 in browsers
Status: todo · Lesson: 5 · Owner: agent · From: T-003
What: run the lesson, hub, lesson 4 navigation and reference in a real browser at 390 px and 1280 px in light and dark mode, exercise the labs and quiz, check the console. Connector-only authoring cannot perform this check.
Done when: all checks pass or defects are fixed.

## Done

## T-003 · Build lesson 5: Time evolution
Status: done (2026-11-29, this PR) · Lesson: 5 · Owner: agent · From: —
What: as planned in `PLAN.md`, following the template in `AGENTS.md`, reusing the existing widgets.
Done when: published on the hub, linked from lesson 4, `PLAN.md` set to `review`.
Result: lesson 5, reference, navigation, and labs implemented; browser viewport verification remains open (T-005).


## T-002 · Move the course onto the shared engine
Status: done (2026-11-29, PR #10) · Owner: agent · From: —
What: decide how this course's own components (refresher box, notation decoder, quiz, flip cards, step reveal) and its simulations map onto `shared/engine`, then convert. Keep `qmla` as the saved-progress key. Its components (refresher, notation decoder) may be worth adding to `shared/` for other courses.
Done when: the course runs on the shared engine with every lesson's content and labs intact, checked at 390 px and 1280 px in light and dark mode. Discuss the approach with the people before converting.
Result: decided not to move; see Decisions in `PLAN.md`.
