# Experimentation Interview Course: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-12-26 · Claude · branch ab-testing/lesson-9-2 · PR (pending)
Done: lesson 9.2 (doubly robust estimation, overlap and sensitivity analysis), all 16 sections, 13 math steps, 7 widgets (two models, two chances: population limits as the U-shape and effect sliders move; twelve-user toy with right/flat/wrong models; overlap explorer with trimming, Crump and overlap weights over 150 samples; step-through from regression to AIPW one correction at a time; seven estimators on 400 datasets in eight worlds; same data, eight estimators; sensitivity report with partial R², E-value and Rosenbaum modes in two worlds), 14 quiz and 14 interview questions, 13 cards, 10 sorter items, 3 exercises, numpy reference in §8. Hub entry live, site front page 20 of 28, 9.1's footer links to 9.2. Branch starts from PR #156 (9.1, on #155, #154, #153, #152, #78): merge #78, #152, #153, #154, #155, #156, then this one.
Review: an independent reviewer recomputed all 15 exercise keys, the 14 quiz keys, the sorter, the flashcards, the step algebra and about 60 prose and widget numbers against the engine; all keys were right. Fixed what was real: RV_α (the robustness value for significance) had its two branches swapped (now matches sensemakr; Cinelli–Hazlett's Darfur example gives 7.6% as published), so step 11 says 4.8%, not 0.55%; a sorter scenario's E-value now matches its ratio (1.43 for 1.10); step 12's bias-factor wording (U "as common among adopters"); exercise 3c names step 10's equation. Earlier fixes from my own pass: W1/W5 labels, W3 tie caption and labels, W4 points beyond ±3 SD, a long formula in exercise 2's solution at 390 px.
Checks: offline render at 390/1280 px, both themes, every card flipped and every details open, no console errors, no overflow, no NaN; a script clicked every widget control (all select options, slider ends and middle, every button, step-through to the end, quiz, exercises, sorter: 152 actions per width) with no errors; `tools/check_ab_overflow.py` logic run on all 20 lessons (80/80) with local Chromium (npm `@sparticuz/chromium`) and MathJax from npm `mathjax@3.2.2` (cdnjs blocked in the sandbox).
Added: T-019 (your review of 9.2), T-020 (link earlier plain-text mentions of 9.2 in 1.2 and 9.1). T-010 now lists 8 lessons left.
Next: 10.1 (difference-in-differences and staggered adoption). Yours: T-006, T-009, T-011, T-013, T-015, T-017, T-019.
Open questions: the simulated app (9.1's app plus a U-shape and a hidden-intent world) is a teaching model; the lesson's TMLE uses a weighted fluctuation (the unweighted log-linear one blew up with small scores); sources marked "also cited" in the list were taken from the opened papers' descriptions, not read directly; no check on a real phone.

## 2026-12-26 · Claude · branch ab-testing/lesson-9-1 · PR #156
Done: lesson 9.1 (propensity scores, matching and IPW), all 16 sections, 13 math steps, 7 widgets (what the adopters' gap is made of; twelve-user toy; overlap/model/hidden-confounder explorer; greedy matching step-through; eight estimators on 400 datasets in five worlds; same data, three estimands; love plot), 14 quiz and 14 interview questions, 13 cards, 10 sorter items, 3 exercises, numpy reference in §8. Hub entry live, site front page 19 of 28, 8.3's footer links to 9.1. Branch starts from PR #155 (8.3, on #154, #153, #152, #78): merge #78, #152, #153, #154, #155, then this one.
Review: an independent reviewer recomputed all 15 exercise keys, the 14 quiz keys, the sorter and every prose and callout number against the engine; all keys were right. Fixed what was real: the step-through callout had the matching order backwards (high-score adopters go first and get the far matches), a love-plot variance ratio, "sandwich SE is conservative" now says only with good overlap, step 11's formula labeled as the efficiency bound, matching-bias attribution, a reversed analogy sentence, drawer gaps and an `s` clash (spreads now var_T, var_C), several roundings.
Checks: offline render at 390/1280 px, both themes, no console errors, no overflow, no NaN, MathJax renders (Chromium from npm `@sparticuz/chromium`, MathJax served from npm `mathjax@3.2.2`; cdnjs blocked in the sandbox); `tools/check_ab_overflow.py` logic run on all 19 lessons with the same setup.
Added: T-017 (your review of 9.1), T-018 (link "Module 9" mentions in 1.1, 1.2, 4.1, 6.2). T-010 now lists 9 lessons left.
Next: 9.2 (doubly robust estimation, overlap and sensitivity analysis). Yours: T-006, T-009, T-011, T-013, T-015, T-017.
Open questions: the simulated app is a teaching model; sources marked "also cited" in the list (Horvitz–Thompson 1952, Cochran 1968, Rosenbaum–Rubin 1984/1985, LaLonde 1986, Abadie–Imbens 2006, Hahn 1998, Robins et al. 2000) were taken from the opened papers' descriptions, not read directly; Rosenbaum–Rubin 1983 was checked only for its citation details.

## 2026-12-26 · Claude · branch ab-testing/lesson-8-3 · PR #155
Done: lesson 8.3 (Bayesian A/B testing), all 16 sections, 13 math steps, 7 widgets (one test, three readings; ten-visitor toy; prior × likelihood explorer with a Student-t option; 14-day step-through with four stopping rules; five-rule Monte Carlo on 6,000 tests; same data, five analyses; fitting a prior from 150 past experiments), 14 quiz and 14 interview questions, 13 cards, 10 sorter items, 3 exercises, numpy reference in §8. Hub entry live, site front page 18 of 28, 8.2's footer links to 8.3. Branch starts from PR #154 (8.2, on #153, #152, #78): merge #78, #152, #153, #154, then this one.
Review: an independent reviewer recomputed all 16 exercise keys, the quiz keys, prose numbers and widget outputs; keys were right. Fixed what was real: the "small test" preset ran at +30% because the slider stopped at 30, quiz 10 and card 10 said a prior fitted on winners is too wide (it collapses), a §1 callout sentence on expected loss at zero lift, quiz 11's mixed share/lift, the Eppo paraphrase, notation clashes (μ̃, k, c, r, ℓ, q, a/b renamed or written out) and drawer gaps, step 05 and 09 rounding.
Checks: offline render at 390/1280 px, both themes, no console errors, no overflow, no NaN; widget numbers read back by script and matched to the text; `tools/check_ab_overflow.py` logic passes on all 18 lessons (72/72) with local Chromium and MathJax served from npm (cdnjs blocked in the sandbox).
Added: T-015 (your review of 8.3), T-016 (link earlier plain-text mentions of 8.3). T-010 now lists 10 lessons left.
Next: 9.1 (propensity scores, matching and IPW). Yours: T-006, T-009, T-011, T-013, T-015.
Open questions: the checkout prior (σ_τ = 3%) is a teaching value, not a published figure; the W5 Monte Carlo uses normal approximations of the posteriors; Kohavi et al.'s and Deng's quotes were read from the PDFs, other sources from their pages.

## 2026-12-26 · Claude · branch ab-testing/lesson-8-2 · PR #154
Done: lesson 8.2 (interleaving and multi-armed bandits), all 16 sections, 13 math steps, 7 widgets (test-then-launch calculator, team-draft vs balanced toy, interleaving sample-size explorer, interleaving Monte Carlo, bandit step-through, bandit-inference Monte Carlo, earning-vs-learning frontier), 14 quiz and 14 interview questions, 13 cards, 10 sorter items, 3 exercises, numpy reference in §8. Hub entry live, site front page 17 of 28, 8.1's footer links to 8.2. Branch starts from PR #153 (8.1, on #152, on #78): merge #78, #152, #153, then this one.
Review: an independent reviewer recomputed all 15 exercise keys, the 14 quiz keys, prose numbers and widget outputs with the page's own engines; all keys were right. Fixed what was real: the explorer's gamma grid dropped never-clicking users at high activity spread (cv 3 now 269×, not 345×), quiz 12's 75/25 explanation, a §5 callout that contradicted step 12 on the winner's bias, rounding (2.2%, 0.01235, 16,354), the evening multiplier wording, Exercise 3a's input format.
Checks: offline render at 390/1280 px, both themes, no console errors, no overflow, no NaN; every widget's states driven by a script and their numbers matched to the text; theory and simulation agree in the interleaving Monte Carlo (82% vs 82%); `tools/check_ab_overflow.py` logic passes on all 17 lessons (68/68) with local Chromium and MathJax served from npm (8.1 needs the whole MathJax tree, not just tex-svg.js, because \boldsymbol loads an extension).
Added: T-013 (your review of 8.2), T-014 (link earlier plain-text mentions of 8.2 in 2.1, 2.2, 5.1, 6.2, 7.2). T-010 now lists 11 lessons left.
Next: 8.3 (Bayesian A/B testing). Yours: T-006, T-009, T-011, T-013.
Open questions: the interleaving sample-size model is a teaching model (stated in its fine print); company figures (Netflix >100×, Airbnb ≈50×, DoorDash 34–109×, Etsy 10–50× from DoorDash's table) are as reported, not re-derived. Δ_AB keeps Chapelle et al.'s name although Δ_j is a gap; the drawer says so. Bandit numbers come from the widgets' normal-approximation Thompson sampling; the numpy reference uses exact Beta draws and prints slightly different values.

## 2026-12-25 · Claude · branch ab-testing/lesson-8-1 · PR #153
Done: lesson 8.1 (long-term effects, surrogates and holdouts), all 16 sections, 7 widgets, 14 quiz and 14 interview questions, 12 cards, 10 sorter items, 3 exercises, numpy reference in §8. Hub entry live, site front page 16 of 28, 7.2's footer links to 8.1. Branch starts from PR #152 (7.2, itself on #78): merge #78, #152, then this one.
Review: an independent reviewer recomputed all exercise keys, quiz keys, prose numbers and widget outputs; fixed what was real: the step-through lost index C (sample data overwrote its result), callout numbers vs the first sample (seed now 84), holdout noise vs quarter-to-quarter variation in §6, step 11's wording on what the holdout includes, a W1 caption branch, notation clashes (V → σ²_{U|X}, calibration a/b → int/slope, truncation point → cut) and drawer gaps, coverage ranges, Netflix author order, mupirocin numbers, Lesson 1.1 step reference.
Checks: offline render at 390/1280 px, both themes, no console errors or overflow (Chromium from npm `@sparticuz/chromium`, MathJax from the npm `mathjax@3.2.2` copy, cdnjs blocked in the sandbox); every slider extreme, select, toggle and step clicked with no NaN; progress meter reaches 100%; all exercise keys accepted; `tools/check_ab_overflow.py` logic passes on all 16 lessons (64/64) with the same local Chromium and MathJax.
Added: T-011 (your review of 8.1), T-012 (link earlier plain-text mentions of 8.1). T-010 now lists 12 lessons left.
Next: 8.2 (interleaving and multi-armed bandits). Yours: T-006, T-009, T-011.
Open questions: not verified against full texts: Chen–Geng–Jia and Prentice page numbers (from catalogs), whether LinkedIn's R² = 0.69 is between t-statistics (the paper's figure suggests so), Tripuraneni et al.'s results beyond the abstract. The running model is a teaching model (normal, so active weeks can stray outside 0–26).

## 2026-12-25 · Claude · branch ab-testing/lesson-7-2 · PR #152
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
