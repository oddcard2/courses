# Experimentation Interview Course: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-005 · Offer the "Σ Notation" drawer to shared/
Status: todo · Owner: agent · From: decision 2026-11-29
What: a floating button that opens a drawer listing every symbol in the lesson, grouped. Other math-heavy courses could use it. Rebuild it as a shared component in `shared/engine`, documented in `shared/COMPONENTS.md`, without the off-screen overflow bug (T-004), and without changing this course. Low priority: do it when another course asks for it.
Done when: documented shared component, no sideways scroll at 390 px, `tools/screens.py` shows no change in the CV course.

## T-006 · Review lesson 7.1
Status: todo · Lesson: 7.1 · Owner: you · From: T-003
What: read lesson 7.1 (network effects and cluster randomization), try its widgets on a phone, and check the rendered equations.
Done when: 7.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-007 · One letter, two meanings: k in lessons 2.1 and 2.2
Status: todo · Lessons: 2.1, 2.2 · Owner: agent · From: T-003
What: 2.1 uses k for cluster size (design effect 1+(k−1)ρ_ICC); 2.2 uses k for the number of treatment arms. The course rule is one meaning per letter. 7.1 avoided both and uses k̄ for average cluster size. Propose which lesson changes its symbol, and change it everywhere in that lesson, its notation drawer and the `PLAN.md` notes.
Done when: each meaning has its own symbol, drawers match, no other lesson's notation is affected.

## T-008 · Qualify the LinkedIn "2.6 times" figure in lesson 1.1
Status: todo · Lesson: 1.1 · Owner: agent · From: T-003
What: 1.1 (§ on SUTVA, "Positive spillover") says that in a LinkedIn experiment the cluster-randomized estimate was about 2.6 times the user-randomized one, with no mention of significance. In Saveski et al. (2017), Table 4, the post-treatment comparisons were not significant (p = 0.15 and 0.26); only a change-from-previous-period outcome was. Check which comparison 2.6× is and say whether it was significant, as 7.1 §1 now does.
Done when: 1.1's sentence matches the paper and links its source.

## T-009 · Review lesson 7.2
Status: todo · Lesson: 7.2 · Owner: you · From: chat request 2026-12-25 ("create missing lessons")
What: read lesson 7.2 (marketplaces: switchbacks, budget-split and two-sided designs), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #78 (7.1), so merge #78 first.
Done when: 7.2 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-011 · Review lesson 8.1
Status: todo · Lesson: 8.1 · Owner: you · From: T-010
What: read lesson 8.1 (long-term effects, surrogates and holdouts), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #152 (7.2), which sits on PR #78 (7.1): merge #78, then #152, then 8.1.
Done when: 8.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-012 · Link earlier lessons' plain-text mentions of Lesson 8.1
Status: todo · Lessons: 1.1, 2.1, 2.2, 3.2, 7.2 · Owner: agent · From: T-010
What: those lessons mention "Lesson 8.1" as plain text (long-term holdouts, proxy metrics). Now that 8.1 is published, turn the mentions into relative links to `8-1.html`. 7.2's footer already links it.
Done when: every mention of Lesson 8.1 in earlier lessons is a link, and the overflow check still passes.

## T-013 · Review lesson 8.2
Status: todo · Lesson: 8.2 · Owner: you · From: T-010
What: read lesson 8.2 (interleaving and multi-armed bandits), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #153 (8.1), which sits on #152 (7.2) and #78 (7.1): merge #78, #152, #153, then 8.2.
Done when: 8.2 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-014 · Link earlier lessons' plain-text mentions of Lesson 8.2
Status: todo · Lessons: 2.1, 2.2, 5.1, 6.2, 7.2 · Owner: agent · From: T-010
What: those lessons mention "Lesson 8.2" as plain text (bandits, interleaving). Now that 8.2 is published, turn the mentions into relative links to `8-2.html`. 8.1's footer already links it.
Done when: every mention of Lesson 8.2 in earlier lessons is a link, and the overflow check still passes.

## T-015 · Review lesson 8.3
Status: todo · Lesson: 8.3 · Owner: you · From: T-010
What: read lesson 8.3 (Bayesian A/B testing), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #154 (8.2), which sits on #153, #152 and #78: merge #78, #152, #153, #154, then 8.3.
Done when: 8.3 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-016 · Link earlier lessons' plain-text mentions of Lesson 8.3
Status: todo · Lessons: 0.1, 1.1, 2.2, 5.1, 5.2, 6.1, 6.2, 8.1, 8.2 · Owner: agent · From: T-010
What: those lessons mention "Lesson 8.3" as plain text (Bayesian testing, priors, shrinkage). Now that 8.3 is published, turn the mentions into relative links to `8-3.html`. 8.2's footer already links it.
Done when: every mention of Lesson 8.3 in earlier lessons is a link, and the overflow check still passes.

## T-017 · Review lesson 9.1
Status: todo · Lesson: 9.1 · Owner: you · From: T-010
What: read lesson 9.1 (propensity scores, matching and IPW), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #155 (8.3), which sits on #154, #153, #152 and #78: merge #78, #152, #153, #154, #155, then 9.1.
Done when: 9.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-018 · Link earlier lessons' "Module 9" mentions to Lesson 9.1
Status: todo · Lessons: 1.1, 1.2, 4.1, 6.2 · Owner: agent · From: T-010
What: those lessons point to "Module 9" as plain text (matching, weighting, estimated propensity scores, unconfoundedness). Now that 9.1 is published, link the mentions that are about propensity scores, matching or weighting to `9-1.html`; leave mentions of doubly robust estimation or sensitivity analysis for 9.2.
Done when: those mentions are links, and the overflow check still passes.

## T-019 · Review lesson 9.2
Status: todo · Lesson: 9.2 · Owner: you · From: T-010
What: read lesson 9.2 (doubly robust estimation, overlap and sensitivity analysis), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #156 (9.1), which sits on #155, #154, #153, #152 and #78: merge #78, #152, #153, #154, #155, #156, then 9.2.
Done when: 9.2 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-020 · Link earlier mentions of Lesson 9.2
Status: todo · Lessons: 1.2, 9.1 (and the "Module 9" mentions in 1.1, 4.1, 6.2 left by T-018) · Owner: agent · From: T-010
What: 1.2 and 9.1 mention "Lesson 9.2" as plain text (doubly robust estimation, sensitivity analysis, Rosenbaum bounds, E-values); 9.1's footer already links it. Turn those mentions into relative links to `9-2.html`, and link any "Module 9" mention about doubly robust estimation or sensitivity analysis the same way.
Done when: those mentions are links, and the overflow check still passes.

## T-021 · Review lesson 10.1
Status: todo · Lesson: 10.1 · Owner: you · From: T-010
What: read lesson 10.1 (difference-in-differences and staggered adoption), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #157 (9.2), which sits on #156, #155, #154, #153, #152 and #78: merge #78, #152, #153, #154, #155, #156, #157, then 10.1.
Done when: 10.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-022 · Link earlier mentions of Lesson 10.1
Status: todo · Lessons: 3.2, 8.1, 9.1, 9.2 · Owner: agent · From: T-010
What: these lessons mention "Lesson 10.1" (difference-in-differences) as plain text; 9.2's footer already links it. Turn those mentions into relative links to `10-1.html`.
Done when: those mentions are links, and the overflow check still passes.

## T-023 · Review lesson 10.2
Status: todo · Lesson: 10.2 · Owner: you · From: T-010
What: read lesson 10.2 (synthetic control, interrupted time series and geo experiments), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #158 (10.1), which sits on #157, #156, #155, #154, #153, #152 and #78: merge #78, #152, #153, #154, #155, #156, #157, #158, then 10.2.
Done when: 10.2 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-024 · Link earlier mentions of Lesson 10.2
Status: todo · Lessons: 2.1, 7.1, 7.2, 10.1 · Owner: agent · From: T-010
What: these lessons mention "Lesson 10.2" (synthetic control, geo experiments) as plain text; 10.1's footer already links it. Turn those mentions into relative links to `10-2.html` (7.2's note in `PLAN.md` asks for the switchback and geo fallback link).
Done when: those mentions are links, and the overflow check still passes.

## T-025 · Review lesson 10.3
Status: todo · Lesson: 10.3 · Owner: you · From: T-010
What: read lesson 10.3 (regression discontinuity), try its seven widgets on a phone, and check the rendered equations. PR #160. It sits on top of PR #159 (10.2), which sits on #158, #157, #156, #155, #154, #153, #152 and #78: merge #78, #152 to #159, then 10.3.
Done when: 10.3 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-026 · Link earlier mentions of Lesson 10.3
Status: todo · Lessons: 9.1, 9.2, 10.1 · Owner: agent · From: T-010
What: these lessons mention regression discontinuity "(10.3)" or "Lesson 10.3" as plain text (9.1's and 9.2's relatives sections, 10.1's step on extensions and its sorter); 10.2's footer already links it. Turn those mentions into relative links to `10-3.html`.
Done when: those mentions are links, and the overflow check still passes.

## T-027 · Review lesson 10.4
Status: todo · Lesson: 10.4 · Owner: you · From: T-010
What: read lesson 10.4 (instrumental variables), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #160 (10.3), which sits on #159, #158, #157, #156, #155, #154, #153, #152 and #78: merge #78, #152 to #160, then 10.4.
Done when: 10.4 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-028 · Link earlier mentions of Lesson 10.4
Status: todo · Lessons: 1.1, 1.2, 9.1, 9.2, 10.3 · Owner: agent · From: T-010
What: these lessons mention "Lesson 10.4" (instrumental variables) as plain text: 1.1's adopter ratio, practical note, quiz and reference code; 1.2's instrument explorer, relatives card, sorter and quiz; 9.1's and 9.2's production notes and sorters; 10.3's steps 10, relatives and fuzzy world (its footer now links 10.4). Turn those mentions into relative links to `10-4.html` (in JS strings and code comments, keep plain text if a link can't render).
Done when: those mentions are links, and the overflow check still passes.

## T-029 · Review lesson 11.1
Status: todo · Lesson: 11.1 · Owner: you · From: T-010
What: read lesson 11.1 (double machine learning and causal discovery), try its seven widgets on a phone, and check the rendered equations. It sits on top of PR #161 (10.4), which sits on #160 … #152 and #78: merge #78, #152 to #161, then 11.1.
Done when: 11.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-030 · Link earlier mentions of Lesson 11.1
Status: todo · Lessons: 1.2, 6.2, 9.1, 9.2, 10.4 · Owner: agent · From: T-010
What: these lessons mention "11.1" (double machine learning, causal discovery) as plain text in steps, production notes, relatives and sorters (10.4's footer already links 11.1). Turn those mentions into relative links to `11-1.html` (in JS strings and code comments, keep plain text if a link can't render).
Done when: those mentions are links, and the overflow check still passes.

## T-031 · Review lesson 12.1
Status: todo · Lesson: 12.1 · Owner: you · From: T-010
What: read lesson 12.1 (conflicting metrics, launch decisions and explaining uncertainty), try its seven widgets on a phone, and check the rendered equations. Two choices are worth your opinion: the running example's exchange rates ($40 per retained user, $6 per support contact) and the portfolio worlds in §5, which are teaching values. It is PR #163, on top of PR #162 (11.1), which sits on #161 … #152 and #78: merge #78, #152 to #162, then 12.1.
Done when: 12.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-032 · Review lesson 13.1
Status: todo · Lesson: 13.1 · Owner: you · From: T-010
What: read lesson 13.1 (question bank and answer framework), try its seven widgets on a phone, especially the practice mode, and check the rendered equations. Two choices are worth your opinion: the six question types and their frames (§1), and the 42-question bank (§12), which leans toward concept and Senior questions (only 2 diagnosis and 4 readout questions). It is based on main.
Done when: 13.1 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## T-033 · Review lesson 13.2
Status: todo · Lesson: 13.2 · Owner: you · From: T-010
What: read lesson 13.2 (timed mock cases and a take-home analysis), try its seven widgets on a phone, especially the case runner in §12, and check the rendered equations. Worth your opinion: the five mock cases and their time budgets, and whether the take-home dataset (downloadable from §5's step-through) is a fair exercise. It sits on top of PR #174 (13.1): merge #174 first, then 13.2.
Done when: 13.2 is `done` in `PLAN.md` or has entries in `FEEDBACK.md`.

## Done

## T-010 · Build the remaining lessons (8.2 … 13.2)
Status: done (2026-12-26, PR #174 and the 13.2 PR) · Lessons: 7.2 … 13.2 · Owner: agent · From: chat request 2026-12-25
What: one lesson per session, in plan order, each as its own unmerged PR, following `AGENTS.md` and the latest style.
Done when: all 28 lessons are published and the hub shows 28/28.
Result: 8.1 built 2026-12-25; 8.2 to 13.2 built 2026-12-26. With 13.2 merged, the hub shows 28 of 28. Reviews are T-011 … T-033.

## T-003 · Build lesson 7.1: Network effects and cluster randomization
Status: done (2026-12-10, PR #78) · Lesson: 7.1 · Owner: agent · From: —
What: next lesson in order, following `AGENTS.md` and the reference lesson 4.1, reading the notes in `PLAN.md` first (1.1 and 2.1 point here).
Done when: published per `AGENTS.md`, 6.2's footer links to it, `PLAN.md` notes added, status `review`.
Result: built by a builder agent, checked by an independent reviewer (1 blocker, 2 major, 6 minor, 5 nit), all real findings fixed; review status `review`.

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
