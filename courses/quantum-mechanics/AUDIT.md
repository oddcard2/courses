# T-012 · Course-wide audit (2026-11-30)

Scope: lessons 1–8, hub, reference, the shared course-specific engine and lesson-specific assets. Baseline main commit: `f654b8c40ae028383f937db4f5214d1d843946c6`. This is a technical review, not owner approval.

## Checks performed

- Source-level navigation: checked all local href/src targets and fragments in ten HTML pages against the fetched files; no missing targets or duplicate IDs found. All eight lessons have matching completion IDs, and the hub progress list contains all eight.
- JavaScript: parsed six external JS files and twelve nonempty inline scripts in the eight lessons with the JavaScript compiler; no syntax errors. The shared math engine and lesson-specific numerical functions were executed from the retrieved source, with DOM initialization suppressed (not a browser test).
- Checked the 40 multiple-choice answer keys against the mathematical questions; corrected the wording of lesson 1's final question. Each lesson has five questions, refreshers, a notation decoder and a summary. Reviewed the cheat-sheet headings and glossary sections for all eight lessons.
- Static responsive/theme inspection: shared CSS has light/dark theme selectors, mobile layout breakpoints, desktop contents rail and scroll containers for formulas/tables. Checked SVG opening tags for accessible labels or aria-hidden; none missing both. This is not a rendered accessibility or overflow check.

## Executed numerical spot checks

Assertions use the actual fetched JS routines (not a separate reimplementation); expected values use analytic identities or independent invariants. Absolute tolerances generally 1e-9, eigenpair residuals 1e-8, oscillator spectrum tolerance 20% on coarse grids. Zero failures.

| Lesson | Assertions | Coverage |
|---|---:|---|
| 1 | 114 | Fraunhofer intensity symmetry, central and dark fringes, which-path envelope, inverse CDF and screen bounds, Stern–Gerlach half-angle probability and reach fraction |
| 2 | 60 | Norm, Bloch coordinates, global-phase invariance over 20 states |
| 3 | 239 | Born probabilities in X/Y/Z, normalization, projection idempotence, repeat measurement |
| 4 | 100 | Hermiticity, eigenvalues, spectral reconstruction, Pauli expectation, Robertson bound |
| 5 | 40 | z-axis rotation sign and detuned Rabi formula |
| 6 | 112 | Both potentials at 16/32/64 interior points, first four eigenpairs, residuals, norm and orthogonality, exact discrete box spectrum, oscillator spectrum, integrated time-dependent wave norm |
| 7 | 82 | Joint probabilities and marginals, complex product states, Schmidt normalization, Bell singular values, CHSH |
| 8 | 319 | All five single-qubit gates on basis inputs for registers of 1–3 qubits, norm, X bit flip, H squared, teleportation with 10 inputs across four branches (branch probability and output fidelity), impossible measurement |
| **Total** | **1066** | **All passed** |

These checks supplement earlier lesson-specific assertions in LOG.md, not replace exhaustive validation of every formula, worked solution, simulation UI or stochastic edge case.

## Corrections in this branch

1. Lesson 1 conflated the ambient complex vector space with the set of normalized physical pure-state vectors. Nonzero superpositions can be normalized; zero cannot represent a state, and global phases represent the same physical state. Updated theory, learning goal, quiz, summary and reference.
2. Reference: added double-slit screen/geometry/sinc glossary entries; clarified Bloch azimuth at poles. All eight lesson sections exist. The glossary is a compact reference, not yet an exhaustive symbol-by-symbol equivalence audit.
3. AGENTS.md said KaTeX and tagged symbols; actual pages consistently load MathJax SVG and use formula-level decoder markup. Corrected documentation without changing the engine.

## Outstanding and owner handoff

- Browser verification remains **not run**: the isolated browser environment cannot retrieve the private repository checkout (GitHub DNS/network access failed); the GitHub connector provides text, not a runnable checkout. No claim that 390px/1280px layouts, theme switching, MathJax rendering, browser console or DOM interactions pass.
- At both widths and in both themes, open the hub, lessons 1–8 and reference; check horizontal overflow outside designated scroll containers, equation rendering, keyboard/touch actions, quiz/step/decoder/progress persistence, lab inputs and console errors. Follow T-005, T-007, T-009, T-011 and T-013. Record defects and their fixes or follow-up tasks.
- Finish a line-by-line review of worked examples, exercise solutions and decoder/reference terminology; in particular cross-check overloaded symbols in context (H, omega, a/b, P). Numerical spot checks do not prove every textual claim.
- Owner: please review all eight lessons and reference in order, add feedback in FEEDBACK.md or approve individually. Keep every lesson at `review` until owner approval. No feedback entries existed at audit time.

T-012 remains blocked on the browser matrix and remaining exhaustive review; static/numerical review and corrections are ready for review in this PR.
