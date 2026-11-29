# Experimentation Interview Course: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-001 · Approve the published lessons
Status: todo · Lessons: 0.1 … 6.2 · Owner: you · From: —
What: 13 lessons were published before the move. Mark the ones you're happy with (tell an agent, or edit `PLAN.md`), and put anything to change in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.

## T-002 · Move the course onto the shared engine
Status: todo · Owner: agent · From: —
What: the lessons are large single pages (150–340 KB) with many custom widgets and their own design system. Decide with the people whether to convert them to the shared lesson format, or to adopt only the shared hub and theme. Agree the approach before converting anything.
Done when: the decision is in `PLAN.md` and, if converting, the course runs on the shared engine with every widget intact.

## T-003 · Build lesson 7.1: Network effects and cluster randomization
Status: todo · Lesson: 7.1 · Owner: agent · From: —
What: next lesson in order, following `AGENTS.md` and the reference lesson 4.1, reading the notes in `PLAN.md` first (1.1 and 2.1 point here).
Done when: published per `AGENTS.md`, 6.2's footer links to it, `PLAN.md` notes added, status `review`.

## T-004 · Fix sideways scrolling on phones (notation drawer)
Status: todo · Lessons: 0.2, 1.2, 2.1, 2.2, 3.1, 3.2, 5.1, 5.2, 6.1, 6.2 · Owner: agent · From: —
What: found by the import check at 390 px. The closed "Σ Notation" drawer sits off the right edge of the screen and widens the page, so it can be panned sideways; 2.1's flashcard faces are also 4 px too wide. Lessons 0.1, 1.1 and 4.1 don't have the problem: compare their drawer CSS. Fix the shared cause in each lesson, then add "no horizontal overflow with the drawer closed" to the checklist in `AGENTS.md`.
Done when: no sideways page scroll at 390 px in any lesson, drawer still opens and closes, light and dark mode.

## Done
