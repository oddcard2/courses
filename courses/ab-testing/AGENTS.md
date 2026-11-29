# Experimentation Interview Course (A/B testing and causal inference): course rules

Read the repo rules in `/AGENTS.md` first. These rules add to them and win where they differ.

## The course

- **Goal:** an advanced course on A/B testing and causal inference whose main purpose is interview preparation, up to Senior and Staff level.
- **Shape:** 28 lessons across 14 modules (0 to 13). Large modules are split so every lesson keeps the depth of the reference lesson. `PLAN.md` has the list, status and per-lesson notes.
- **What the learner wants:** many interactive parts, exercises, flip cards and quizzes, math explanations and senior-level interview questions. Brief theory is too thin: explain in depth with examples, analogies, community explanations and related methods, and explain formula notation (hidden by default).
- **Language:** American English.

## The reference lesson

**Lesson 4.1 (CUPED and its relatives), `lessons/4-1.html`, is the reference.** Copy its CSS tokens, fonts, components and script helpers rather than redesigning. One lesson per chat or branch.

## Lesson template

Every lesson follows this order. Sections marked optional can be dropped when the topic has nothing real to put there; never pad.

1. **Top bar and hero.** Sticky bar with lesson label, section links and a progress meter. Hero with the lesson name, a one-paragraph thesis, the key formula on a plate with a "What the symbols mean" panel, and counts (minutes, widgets, quiz and interview questions).
2. **The problem.** Why the topic exists, through a concrete product scenario with real-looking numbers; end with the business stake.
3. **Analogies.** Two or three everyday analogies, each mapping analogy parts to the method's symbols; at least one also shows the main way the method fails.
4. **First interactive.** A calculator or explorer that makes the stake tangible (sample size, error rate, cost of a wrong decision).
5. **Intuition first: a toy example.** A tiny dataset (6 to 12 rows) the learner manipulates before seeing any formula, with a live caption.
6. **The math, step by step.** Numbered steps, each with the formula, a collapsed "What the symbols mean" panel and an "In words" paragraph. A no-calculus route where one exists. End with origin and fine-print callouts.
7. **Parameter explorer.** How the key choice or assumption changes the result, including where it breaks.
8. **Watch it work.** A step-through animation on one realistic sample, then a Monte Carlo widget (hundreds of replications) showing bias, variance and error rates against theory. Include an A/A or null scenario.
9. **Relatives.** The closest relative compared precisely, an interactive "same data, several estimators" comparison when possible, then cards (what it is, pros, cons, when to pick it).
10. **Claims you'll hear, checked.** Five to seven claims from forums, blogs and interviews, each with a verdict chip (true, mostly true, partly true, false) and reasoning.
11. **In production.** Practical decisions as a definition list, a classification exercise, and a reference implementation in Python.
12. **Flashcards.** 10 to 14, tagged by kind (formula, intuition, edge case, relative, history).
13. **Exercises.** At least two numeric exercises with answer checking and full worked solutions, ending with what to say in an interview.
14. **Quiz.** 12 to 15 multiple-choice questions with explanations for every answer.
15. **Interview questions.** 12 to 15, filtered by Core, Senior and Staff, each with what a strong answer covers (4 to 6 bullets), likely follow-ups and red flags.
16. **Takeaways, sources, next lesson.** Five or six takeaways, a linked source list (only pages actually opened), and a footer linking the next lesson and the course hub (`../index.html`).

A floating **Σ Notation** button opens a drawer listing every symbol in the lesson, grouped (data, averages, estimates, spread, testing, regression).

## Content standards

- **Explain before formalizing.** Story, analogy and toy example come before any equation. Every equation gets an "In words" paragraph.
- **No unexplained symbol.** Every display formula has a collapsed symbol key under it, and every symbol is in the notation drawer. Never reuse a letter for two meanings across the course: check the notation notes in `PLAN.md` before choosing symbols (e.g. γ for a regression slope because β is power).
- **Community explanations.** Search Reddit (r/datascience, r/statistics, r/MachineLearning), Cross Validated, Hacker News and practitioner blogs for how people explain the topic and what they get wrong. Don't invent quotes or attribute claims to forums without a source; describe them as claims commonly made.
- **Related methods.** Place the method in its family: older names for the same idea (econometrics, clinical trials, Monte Carlo), extensions and competitors.
- **Verify numbers.** Every numeric claim is derived on the page or checked by a simulation in Node or Python before it is written. Cite company-reported figures with their source.
- **Real names and dates.** Name papers and authors with year and venue; check publication years.
- **Research sources:** original papers, platform docs (Microsoft ExP, Netflix, Airbnb, Uber, DoorDash, Meta, LinkedIn, Spotify), practitioner blogs and forums.
- **Link back instead of repeating:** each lesson "owns" topics (see `PLAN.md`); later lessons link to the owning lesson rather than re-deriving.

## Interview prep standards

- Tag every interview question Core, Senior or Staff. Senior tests trade-offs and production judgment; Staff tests platform and organizational decisions (rollouts, stakeholder pushback, portfolio-level error rates).
- Always include an "explain it to a PM in two minutes" question, a "derive it" question, a "what breaks it" question and a "how is this different from [closest relative]" question.
- Quiz explanations say why the right answer is right and, where useful, why the tempting wrong answer is wrong.

## Visual and technical rules

| Element | Rule |
|---|---|
| Fonts | Archivo (headings, labels), Source Serif 4 (body), JetBrains Mono (numbers, code, eyebrows), from Google Fonts with fallbacks. |
| Colors | The `:root` token set from lesson 4.1, with dark-mode overrides. Control = slate, treatment = amber, adjusted/new method = teal, accent = blue. |
| Layout | 68-character reading column for prose; wider "bench" panels (controls left, visualization right) for widgets; one column under 760 px. |
| Math | MathJax 3.2.2 `tex-svg.js` from cdnjs, loaded with `defer` after the page script (an allowed exception to the repo's MathJax source). `String.raw` for any JS string holding TeX; escape `<` as `&lt;` inside math in HTML. |
| Canvas | Keep the CSS height in a `data-h` attribute and size the backing store as width × devicePixelRatio. Never read the height back from the canvas `height` attribute (it doubles on 2x screens at every redraw). |
| Redraws | Redraw canvases on resize, ResizeObserver, theme change and `document.fonts.ready`; read colors from CSS tokens at draw time. |
| Interactivity | No `alert`/`confirm`/`prompt`. Wrap clipboard calls in try/catch with a select-text fallback. Respect `prefers-reduced-motion`. |
| Random data | Seeded RNG (mulberry32 + Box–Muller), as in the reference lesson, so the first view is reproducible. |

## How this course is built (its own engine, by decision)

- `index.html` is the hub. Its script holds the `COURSE` array of parts, modules and lessons; a lesson with `status: "live"` and a `url` is clickable.
- Each lesson is one self-contained HTML page in `lessons/`, named `<module>-<lesson>.html` (`5-2.html` is lesson 5.2). Lessons link each other as `5-1.html` and the hub as `../index.html`.
- **Publishing a lesson** (replaces the old "publish an artifact and update the hub artifact" step): add the file, set its hub entry to `status: "live"` and `url: "lessons/<m>-<l>.html"`, link it from the previous lesson's footer, and add its notes to `PLAN.md`.
- Lessons save nothing in the browser yet; if one starts to, use the prefix `abtest-`.
- **This course stays on its own engine** (decision 2026-11-29, see `PLAN.md`). Build new lessons from the reference lesson 4.1, as above.

## How lessons are built

The owner wants Claude to coordinate: builder agents write the lesson, an independent review agent checks it, and a fixer agent applies only the findings judged real. In a single-chat tool, at least do a separate review pass before the pull request.

## Pre-publish checklist

- [ ] Every display formula has a symbol key; every symbol is in the notation drawer
- [ ] Every formula has an "In words" explanation
- [ ] Analogies, toy example, relatives and claims sections are filled with researched content
- [ ] Numeric claims checked by a simulation run before writing them
- [ ] Script passes `node --check`
- [ ] Headless Chromium render at 2x pixel density, 1280 px and 400 px, light and dark: no console errors, no horizontal overflow
- [ ] No horizontal overflow at 390 px with the notation drawer closed, opening, open, or closing; verify the Close button and Escape in both themes (`python3 tools/check_ab_overflow.py`).
- [ ] Every widget clicked through its states; canvas size stays fixed after animations
- [ ] MathJax renders (locally, intercept the cdnjs request and serve `mathjax@3.2.2` from npm if the CDN is blocked)
- [ ] Screenshots of each widget looked at once, issues fixed
- [ ] Quiz count, interview count and progress-meter total match the hero counts
- [ ] Footer links to the next lesson and the course hub
- [ ] Hub entry live, previous lesson links forward, `PLAN.md` notes added
