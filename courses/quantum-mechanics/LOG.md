# Quantum Mechanics for Linear Algebra Graduates: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-12-13 · Claude · branch repo/owner-approvals · PR #84
Done: recorded your approval of lessons 1–8: all `done` in `PLAN.md`. The reference page stays `review`; T-001 now covers only it.
Next: your review of the reference page (T-001); open browser tasks.

## 2026-11-30 · ChatGPT · branch quantum-mechanics/final-review · PR #20
Done: T-012 partial audit, corrected L1 pure-state/ambient-space wording, glossary omissions and MathJax documentation; recorded AUDIT.md.
Checks: 1066 numerical assertions passed; all 40 quiz keys reviewed; navigation, duplicate IDs, JS syntax, glossary sections and static responsive/theme rules checked.
Next: browser tasks T-005/T-007/T-009/T-011/T-013, exhaustive formula/solution and glossary pass, owner review T-001 (now all lessons).
Blocker: no runnable checkout in browser environment; T-012 stays blocked. All lessons remain review; no feedback entries to resolve.

## 2026-11-30 · ChatGPT · branch quantum-mechanics/lesson-8-quantum-circuits · PR #19
Done: T-010 implemented; lesson 8, circuit editor, teleportation branches, quiz, exercises, reference and navigation.
Checks: 2,280 numerical assertions using the simulator math and shared complex operations; static self-review. Browser verification remains T-011.
Next: T-011, T-012 (course-wide final pass) and owner review; earlier browser tasks remain open.
Decisions: q0 most significant; selected measurement outcomes and explicit classical conditions; native drag and keyboard/touch insertion. Retained existing engine, MathJax and palette.

## 2026-11-29 · ChatGPT · branch quantum-mechanics/lesson-7-two-particles · PR #16
Done: implemented lesson 7, two labs, five quiz questions, five exercises, reference and navigation; T-008 implemented.
Checks: 540 numerical assertions and four structural assertions; separate static self-review pass. Real browser verification not performed; T-009 added.
Next: lesson 8 or browser verification T-005/T-007/T-009; owner review later.
Decisions: complex amplitudes, stable Gram spectral gap and determinant SVD, numerical rank tolerance 1e-10, Φ+ in x–z plane with CHSH sampling; retained existing engine and color palette.

## 2026-11-29 · ChatGPT · branch quantum-mechanics/lesson-6-infinite-dimensions · PR #13
Done: built lesson 6 with two labs, five quiz questions, five exercises, reference and navigation; T-006 implemented.
Checks: 160 numerical assertions on normalization, interference, boundaries, eigenpair residuals, orthogonality, spectra and convergence; static review. Real browser rendering not verified; T-007 added.
Next: browser checks T-005 and T-007, then lesson 7; owner review later.
Decisions: retained existing engine and palette; four real weights, dimensionless time, small symmetric Jacobi eigensolver and truncated oscillator domain.

## 2026-11-29 · ChatGPT · branch quantum-mechanics/lesson-5-time-evolution · PR #11
Done: built lesson 5 with both interactive labs, quiz, exercises, reference and navigation; T-003 implemented.
Checks: 53 numerical assertions (rotation, invariant projection, stationary state, resonant/detuned probabilities and Bloch/Rabi agreement); static review. Browser rendering not verified; T-005 added.
Next: owner will review lessons later; verify lesson 5 in a browser, then lesson 6.
Decisions: kept own engine, existing palette and MathJax implementation; Rabi lab includes detuning.
 
## 2026-11-29 · Claude · branch repo/engine-decisions · PR #10
Decided with you: the course stays on its own engine. T-002 closed; T-004 added (offer the refresher box and notation decoder to `shared/`, low priority).
Next: T-001 (your review), then T-003 (lesson 5).

## 2026-11-29 · Claude · branch quantum-mechanics/import
Done: imported the course unchanged from its Claude page (hub, lessons 1–4, reference page, assets); added `AGENTS.md`, `PLAN.md` (with the plans for lessons 5–8 from the plan doc), `TASKS.md`, `FEEDBACK.md`.
Next: T-001 (your review), then T-003 (lesson 5). T-002 (shared engine) needs a decision first.
Open questions: build lesson 5 on the current engine, or move to the shared engine first?
