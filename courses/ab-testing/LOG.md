# Experimentation Interview Course: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-12-25 · Claude · branch ab-testing/lesson-7-2 · PR #PRNUM
Done: lesson 7.2 (marketplaces: switchbacks, budget-split and two-sided designs), all 16 sections, 7 widgets, 14 quiz and 14 interview questions, 12 cards, 3 exercises. Hub entry live, site front page now says 15 of 28 (it still said 13; 7.1 never updated it); 7.1's footer now links to 7.2. Also merged main into PR #78 (7.1) to clear its conflict with PR #84's approvals; #78 is mergeable again. This branch starts from #78, so merge #78 first.
Review: an independent reviewer recomputed all 15 exercise answers, all 14 quiz keys and every widget number in Node; fixed what it found real: the claim that two-sided randomization beats both one-sided designs in between (Johari et al. only say "relatively low bias"; the lesson's own model shows it doesn't), LinkedIn's overstatement figure (its blog says 30–70%), author order of Li, Zhao, Johari, Weintraub, symbol clashes with earlier lessons (θ, g, h, k, q renamed), missing drawer entries, one sorter item with two defensible answers, and a few roundings.
Checks: offline render at 390/1280 px, both themes, no console errors or page overflow; `tools/check_ab_overflow.py` passes on all 15 lessons (MathJax and fonts served from npm copies); every widget button, select and slider extreme clicked, progress meter reaches 100%, no NaN in the page; the numpy reference in §8 runs and matches the pasted output.
Added: T-009 (your review of 7.2), T-010 (the remaining 13 lessons).
Next: 8.1 (long-term effects, surrogates and holdouts). Yours: T-006, T-009.
Open questions: not verified against the full text: the KDD budget-split paper's power numbers and Hu and Wager's burn-in constant; the reviewer could not reach the full texts to re-check them.

## 2026-12-13 · Claude · branch repo/owner-approvals · PR #84
Done: recorded your approval of the 13 published lessons (0.1 … 6.2): all `done` in `PLAN.md`; T-001 done.
Next: merge PR #78 (lesson 7.1), then review it (T-006 in that PR).

## 2026-12-10 · Claude · branch ab-testing/lesson-7-1 · PR #78
Done: T-003. Lesson 7.1 (network effects and cluster randomization) built by a builder agent, checked by an independent reviewer, real findings fixed (blocker: §6 note contradicted its widget; Monte Carlo A/A first view, exposure slider cap, explorer SEs, notation, source wording, phone table). Published: hub live, 6.2 footer links to it, `PLAN.md` notes. Status `review`.
Checks: offline render at 390/1280 px, both themes, no errors or overflow; `tools/check_ab_overflow.py` passes on all 14 lessons with MathJax and fonts served from npm copies (no CDN in the sandbox).
Added: T-006 (your review of 7.1), T-007 (k means two things in 2.1 and 2.2), T-008 (1.1's LinkedIn 2.6× wording).
Next: 7.2 (marketplaces, switchbacks, budget-split) has no task yet; yours: T-001, T-006.
Open questions: the repo rule to bump `assets/catalog.js` doesn't apply to this course (no catalog file).

## 2026-12-01 · Claude · branch ab-testing/verify-overflow · PR #24
Done: T-004 closed. The PR #12 fix holds: `tools/check_ab_overflow.py` passes all 52 runs (13 lessons, 390/1280 px, light/dark), and a stricter 390 px pass (whole page scrolled, all flashcards flipped) shows no sideways scroll and no console errors. No lesson files changed.
Found: without network the script failed 11 lessons at 390 px, but only because unrendered TeX is wider than MathJax output. The script now waits for MathJax and refuses to report when it is missing. In a sandbox without CDN access, serve MathJax 3.2.2 and the fonts from npm copies (how: PR #24).
Next: T-003 (lesson 7.1). Yours: T-001.

## 2026-11-29 · ChatGPT · branch ab-testing/fix-mobile-overflow
Done: patched all 13 notation drawers and lesson 2.1 flashcards; added a checklist item and a browser regression script. No lesson content or approval status changed.
Checks: isolated Chromium reproduction passed at 390/1280 px, 2x density, both themes; full repository pages could not be loaded in the test environment.
Next: run `python3 tools/check_ab_overflow.py` with a local server, inspect the actual lessons, and close T-004 only after passing. Then T-003.

## 2026-11-29 · Claude · branch repo/engine-decisions · PR #10
Decided with you: the course stays on its own engine. T-002 closed; T-005 added (offer the notation drawer to `shared/`, low priority).
Next: T-001 (your approvals), T-004 (phone overflow), then T-003 (lesson 7.1).

## 2026-11-29 · Claude · branch ab-testing/import
Done: imported the hub and the 13 published lessons from separate Claude pages into one folder; rewrote the 167 links between them (and back to the hub) to relative paths, nothing else changed. Added `AGENTS.md` (template, standards, checklist from the brief), `PLAN.md` (28 lessons and condensed per-lesson notes), `TASKS.md`, `FEEDBACK.md`.
Next: T-001 (your approvals), then T-003 (lesson 7.1).
Open questions: T-002 approach (full conversion or shared hub only).
