# Quantum Mechanics for Linear Algebra Graduates: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-001 · Owner review of all lessons and reference page
Status: todo · Lessons: 1–8, reference · Owner: you · From: —
What: review the complete published course; approve individual lessons or add feedback in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.
Progress (2026-12-13): you approved lessons 1–8 in chat; they are `done` in `PLAN.md` (PR #84). Only the reference page is left.

## T-004 · Offer the refresher box and notation decoder to shared/
Status: todo · Owner: agent · From: decision 2026-11-29
What: other courses could use these two components (a collapsible "refresher" before a concept, and tap-a-symbol explanations in formulas). Rebuild them as shared components in `shared/engine`, documented in `shared/COMPONENTS.md`, without changing this course (it keeps its own copies). Low priority: do it when another course asks for one.
Done when: both are documented shared components and `tools/screens.py` shows no change in the CV course.

## T-005 · Verify lesson 5 in browsers
Status: todo · Lesson: 5 · Owner: agent · From: T-003
What: run the lesson, hub, lesson 4 navigation and reference in a real browser at 390 px and 1280 px in light and dark mode, exercise the labs and quiz, check the console. Connector-only authoring cannot perform this check.
Done when: all checks pass or defects are fixed.

## T-007 · Verify lesson 6 in browsers
Status: todo · Lesson: 6 · Owner: agent · From: T-006
What: run lesson 6, hub, lesson 5 navigation and reference at 390 px and 1280 px in both themes; exercise both labs (including zero weights, animation, all grid sizes and potentials), quiz, progress, decoder and console.
Done when: all checks pass or defects are fixed.

## T-009 · Verify lesson 7 in browsers
Status: todo · Lesson: 7 · Owner: agent · From: T-008
What: verify lesson 7, hub, lesson 6 navigation and reference at 390 px and 1280 px in both themes; test both labs including zero/invalid/complex input, presets, angle changes, CHSH sampling, quiz, decoder, progress and console.
Done when: all checks pass or defects are fixed.

## T-011 · Verify lesson 8 in browsers
Status: todo · Lesson: 8 · Owner: agent · From: T-010
What: check lesson 8, lesson 7 navigation, hub and reference at 390 px and 1280 px in both themes; test palette click, drag, touch/keyboard insertion, ordering, step display, impossible measurement, all teleportation branches, quiz, decoder, progress and console.
Done when: all checks pass or defects are fixed.

## T-012 · Final course-wide review
Status: blocked (real-browser checks and remaining exhaustive content review) · Lessons: 1–8, reference · Owner: agent · From: PLAN.md final pass
What: audit formulas, simulations, glossary consistency, navigation, both themes and mobile/desktop layout across the course; coordinate with browser checks T-005/T-007/T-009/T-011 and owner review T-001.
Done when: checks are recorded, defects fixed or tracked, and owner review is requested for all lessons.
Result so far: static audit, 1066 passing numerical assertions and 40 quiz keys reviewed; corrections made; see `AUDIT.md`. Complete T-005/T-007/T-009/T-011/T-013 and remaining line-by-line formula/solution and glossary review before closing. Owner review requested in T-001.

## T-013 · Verify lessons 1–4 and hub/reference in browsers
Status: todo · Lessons: 1–4, hub, reference · Owner: agent · From: T-012
What: run the original lessons and reference/hub at 390px and 1280px in light and dark themes; check all labs, equation rendering, quiz, decoder, step reveals, navigation, progress, keyboard/touch, overflow and console. Use the checklist in AUDIT.md.
Done when: the browser matrix is recorded and defects fixed or tracked.

## Done

## T-010 · Build lesson 8: Quantum circuits
Status: done (2026-11-30, PR #19) · Lesson: 8 · Owner: agent · From: PLAN.md
What: gates, controlled gates, circuit products, Bell pair and teleportation; drag-and-drop simulator for up to three qubits, quiz, exercises, reference and navigation.
Done when: linked on the hub and lesson 7, plan set to review.
Result: implementation and numerical tests complete; browser verification T-011 and course-wide final pass T-012 remain open.

## T-008 · Build lesson 7: Two particles
Status: done (2026-11-29, PR #16) · Lesson: 7 · Owner: agent · From: PLAN.md
What: implement tensor products, pure-state entanglement, Bell states and correlations, both labs, reference and navigation.
Done when: available on hub, linked from lesson 6, PLAN.md set to review.
Result: implementation and numerical checks complete; browser verification remains T-009.

## T-006 · Build lesson 6: Infinite dimensions
Status: done (2026-11-29, PR #13) · Lesson: 6 · Owner: agent · From: PLAN.md
What: implement the lesson on the existing engine, including wavefunctions, box, oscillator, discretized Hamiltonian, both labs, reference and navigation.
Done when: published on the hub, linked from lesson 5, PLAN.md set to review.
Result: implementation and numerical checks complete; browser verification remains T-007.

## T-003 · Build lesson 5: Time evolution
Status: done (2026-11-29, PR #11) · Lesson: 5 · Owner: agent · From: —
What: as planned in `PLAN.md`, following the template in `AGENTS.md`, reusing the existing widgets.
Done when: published on the hub, linked from lesson 4, `PLAN.md` set to `review`.
Result: lesson 5, reference, navigation, and labs implemented; browser viewport verification remains open (T-005).


## T-002 · Move the course onto the shared engine
Status: done (2026-11-29, PR #10) · Owner: agent · From: —
What: decide how this course's own components (refresher box, notation decoder, quiz, flip cards, step reveal) and its simulations map onto `shared/engine`, then convert. Keep `qmla` as the saved-progress key. Its components (refresher, notation decoder) may be worth adding to `shared/` for other courses.
Done when: the course runs on the shared engine with every lesson's content and labs intact, checked at 390 px and 1280 px in light and dark mode. Discuss the approach with the people before converting.
Result: decided not to move; see Decisions in `PLAN.md`.
