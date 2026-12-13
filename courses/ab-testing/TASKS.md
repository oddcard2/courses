# Experimentation Interview Course: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-003 · Build lesson 7.1: Network effects and cluster randomization
Status: todo · Lesson: 7.1 · Owner: agent · From: —
What: next lesson in order, following `AGENTS.md` and the reference lesson 4.1, reading the notes in `PLAN.md` first (1.1 and 2.1 point here).
Done when: published per `AGENTS.md`, 6.2's footer links to it, `PLAN.md` notes added, status `review`.

## T-005 · Offer the "Σ Notation" drawer to shared/
Status: todo · Owner: agent · From: decision 2026-11-29
What: a floating button that opens a drawer listing every symbol in the lesson, grouped. Other math-heavy courses could use it. Rebuild it as a shared component in `shared/engine`, documented in `shared/COMPONENTS.md`, without the off-screen overflow bug (T-004), and without changing this course. Low priority: do it when another course asks for it.
Done when: documented shared component, no sideways scroll at 390 px, `tools/screens.py` shows no change in the CV course.

## Done

## T-001 · Approve the published lessons
Status: done (2026-12-13, PR #84) · Lessons: 0.1 … 6.2 · Owner: you · From: —
What: 13 lessons were published before the move. Mark the ones you're happy with (tell an agent, or edit `PLAN.md`), and put anything to change in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.
Result (2026-12-13): you approved all 13 lessons (0.1 … 6.2) in chat; all are `done` in `PLAN.md`.

## T-004 · Fix sideways scrolling on phones (notation drawer)
Status: done (2026-12-01, PR #24) · Lessons: 0.1 … 6.2 · Owner: agent · From: —
What: found by the import check at 390 px. The closed "Σ Notation" drawer sits off the right edge of the screen and widens the page, so it can be panned sideways; 2.1's flashcard faces are also 4 px too wide. Lessons 0.1, 1.1 and 4.1 don't have the problem: compare their drawer CSS. Fix the shared cause in each lesson, then add "no horizontal overflow with the drawer closed" to the checklist in `AGENTS.md`.
Done when: no sideways page scroll at 390 px in any lesson, drawer still opens and closes, light and dark mode.
Progress (2026-11-29): patched all 13 lessons (including reference 4.1) with a viewport-clipped drawer, closed-state inert behavior, and 2.1 flashcard sizing. Focused Chromium reproduction passed; full-page regression run pending (`python3 tools/check_ab_overflow.py` with a local server). Do not close until verified.
Result (2026-12-01): verified on the real lessons. `tools/check_ab_overflow.py` passes in all 52 runs (13 lessons × 390/1280 px × light/dark: drawer closed, opening, open, closing, Close button, Escape, focus). A stricter pass at 390 px (after MathJax finished, scrolling the whole page, every flashcard flipped) found no sideways scroll and no console errors. Without MathJax the raw TeX is wider and 11 lessons falsely fail, so the script now stops with "MathJax did not load" instead of reporting a result.

## T-002 · Move the course onto the shared engine
Status: done (2026-11-29, PR #10) · Owner: agent · From: —
What: the lessons are large single pages (150–340 KB) with many custom widgets and their own design system. Decide with the people whether to convert them to the shared lesson format, or to adopt only the shared hub and theme. Agree the approach before converting anything.
Done when: the decision is in `PLAN.md` and, if converting, the course runs on the shared engine with every widget intact.
Result: decided not to move; see Decisions in `PLAN.md`.
