# Quantum Mechanics for Linear Algebra Graduates: course rules

Read the repo rules in `/AGENTS.md` first. These rules add to them and win where they differ.

## The course

- **Goal:** teach the core of quantum mechanics as applied linear algebra. By the end a learner can: describe a state as a unit vector and compute measurement probabilities; find possible results as eigenvalues of Hermitian matrices; evolve a state with a unitary matrix exponential; build two-particle states with tensor products and tell entangled from product states; simulate a small quantum circuit by hand and in the browser.
- **Audience:** beginners who passed a university linear algebra course but may be rusty. No physics beyond high school.
- **Approach:** start with the simplest system, a qubit (2-dimensional complex vectors), and only later move to wavefunctions in infinite dimensions. Every new physics idea is paired with the linear algebra it uses.
- **Shape:** 8 lessons, about 8 hours, roughly 1 hour each. Lesson 8 is the quantum circuits capstone. `PLAN.md` has the list.
- **Language:** English.

## Lesson structure

Every lesson page uses the same template, in this order:
1. Header: lesson number, title, time estimate, prerequisites.
2. Learning goals: 3 to 4 bullets.
3. Motivating hook: a physical experiment or puzzle, with an image.
4. Theory sections, each opened by a collapsible **Linear algebra refresher** box (definition, a 2×2 numeric example, one line on why it matters here), placed just before the concept that needs it.
5. Worked example, revealed step by step.
6. Interactive lab: the lesson's main simulation.
7. Notation decoder: tap any symbol in a formula to see what it means (hidden by default).
8. Quiz: 5 multiple-choice questions with instant feedback.
9. Exercises: 3 to 5 pen-and-paper problems with hidden hints and solutions.
10. Summary card, plus links to the previous lesson, the next lesson and the hub.

The hub links every lesson (unbuilt ones show "Coming soon"); `reference.html` is the linear algebra cheat sheet and notation glossary, and every refresher from every lesson also goes there.

## Visual rules

- All images are inline SVG: apparatus diagrams, geometry (projections, change of basis, phasors, labeled Bloch sphere), plots, and circuit diagrams in standard notation.
- One colour code across the course: blue for state vectors, orange for basis vectors, green for measurement results. Light and dark theme.
- Formulas render with MathJax (SVG output); use the existing formula-level `data-decoder` markup and symbol glossary so the notation decoder can explain them.
- Check every formula and simulation against a hand calculation.

## How this course is built (its own engine, by decision)

This course came from a Claude page and still uses its own engine:
- Pages sit at the course root: `index.html` (hub), `lesson-1.html` … `lesson-8.html`, `reference.html`.
- `assets/course.js` holds the shared page widgets (refresher, step reveal, quiz, flip cards, notation decoder); its header documents the markup. `assets/quantum-widgets.js` holds the simulations (Bloch sphere, amplitude editor, shot simulator, matrix explorer and the rest); `assets/course.css` the styles.
- MathJax 3.2.2 loads from cdn.jsdelivr.net; the course keeps its own page engine.
- Saved state uses the prefix `qmla:` (quiz scores, theme). Never change it.
- Reuse the planned shared widgets (Bloch sphere, amplitude editor, shot simulator, matrix explorer, time-evolution animator, function plotter, refresher box, quiz and flip cards, step reveal) instead of building new ones.
- **This course stays on its own engine** (decision 2026-11-29, see `PLAN.md`). Build lessons 5–8 with the pattern above.

## How lessons are built

The owner wants each lesson built by a separate agent with a clean context and then checked by another separate agent, with the main session coordinating. In a single-chat tool, at least do a separate review pass before the pull request.
