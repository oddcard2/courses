# Writing a module with parallel agents

How a whole module is written by several agents at once. Used for module 4 (2026-12-03 to 05); written down so a fresh session can repeat it. The person runs one **coordinator** session; the coordinator starts **lesson agents** (one per lesson) and merges nothing itself.

## The coordinator's steps

1. **Start** as every session does (`/AGENTS.md` → "Every session"). Read the module's task (`TASKS.md`), its lessons in `PLAN.md`, and `outlines/module-04.md` as an example of an approved outline.
2. **Outlines.** Read the old lessons of the module (sections, widgets, size) and check what earlier modules already teach (grep the lessons), so each lesson links back instead of repeating. Propose outlines for all lessons of the module in **one message**, in the format of `outlines/module-04.md` (parts, sections, widgets kept and new, M1–M5, boundaries), plus at most three decisions for the person. Wait for approval.
3. **Record and prepare** in one small pull request (branch `cv-interview/module-NN-outlines`):
   - `outlines/module-NN.md` with the approved outlines and the decisions;
   - a decision in `PLAN.md`; the module task set to `doing` in `TASKS.md`; a `LOG.md` entry;
   - in `assets/cv.css`, one group comment per lesson of the module, in order, with a blank line between groups (for example `/* 6.1 Detection fundamentals */`), so each agent adds rules only under its own comment and parallel branches never touch the same lines.
   Push it. Agents branch from this outlines branch (from `main` once it is merged). Ask the person to merge it first.
4. **Run lesson agents three at a time** (seven at once used up the 5-hour usage limit twice). Write the brief below to a scratch file outside the repo, or point agents to this file, and start each agent in the background with: its lesson id and title, its branch `cv-interview/rewrite-N-M`, its worktree name, a free port (8811, 8812, …), and any lesson-specific note (which earlier lessons to read, live lab to prototype). When one finishes, start the next.
5. **Check each pull request when its agent reports:** `git diff --stat origin/main...origin/<branch>` must list only the lesson's own files (`lessons/mNN-lMM.html`, `.2.html`, `.js`) and `assets/cv.css`. Relay to the person a short summary: size, widgets, corrections to the old lesson, open questions.
6. **If an agent stops on the usage limit**, its worktree is kept: after the reset, resume it with a message (not a new agent), telling it not to re-read or re-fetch what it already checked and to commit locally after each step.
7. **Wrap-up pull request** (branch `cv-interview/module-NN-wrapup`, from `main`), after all lesson pull requests are open:
   - test first: in a scratch branch, merge all lesson branches and the wrap-up together; there must be no conflicts; `python3 tools/css_ids.py cv-interview` must report 0 shared ids; load every lesson of the module (both parts) at 1280 px light and 390 px dark with no page errors and no sideways scroll; run `tools/screens.py` on the whole course against `main` (only the module's lessons and the course map may differ, apart from the known noise in 3.4, 4.1 and 5.4);
   - the wrap-up carries everything shared: every lesson's catalog line (`min`, `q`, `html: 2`) and the catalog `version` bump; every lesson's `PLAN.md` row (`review`) and the totals line; decisions (deviations from the outlines); the module task `done`, a review task for the person listing the agents' open questions, and follow-up tasks for problems the agents found outside their lessons; corrections to the outline file; the `LOG.md` entry.
   - **Merge order** to tell the person: all lesson pull requests first (any order), the wrap-up last. The wrap-up switches lessons to two parts; merged first, it would point to second parts that do not exist yet.

## Why the split is like this

- Lesson pull requests that each edited their own `PLAN.md` row and catalog line still conflicted: neighbouring lessons' rows and lines are adjacent, and git treats adjacent edits as a conflict. So only the wrap-up touches `PLAN.md`, `TASKS.md`, `LOG.md` and `catalog.js`.
- `cv.css` groups prepared in advance, separated by blank lines, let parallel branches add CSS without conflicts.
- In module 6 the person was asked to approve many web fetches although `.claude/settings.json` allows them: the coordinator's session had started in the parent folder of the clone, so the repo's settings were not loaded. Start the coordinator session with the repo as its working folder.
- Background agents can stop on the 5-hour usage limit (three did, twice, in module 6). Their work is saved: after the reset, resume each one with a message (SendMessage) instead of starting a new agent, and ask agents to commit after every major step.
- In module 4, web fetches from background agents were refused when a site needed the person's approval and nobody answered the prompt (arxiv.org, ar5iv, GitHub, JMLR). Since then `.claude/settings.json` allows WebFetch and WebSearch without prompts. If a fetch is still refused, agents check the paper through another copy (another arXiv version, the CVF open-access page, Hugging Face paper pages, the author's site) and say so in their report.

---

## Brief for a lesson agent

You rewrite (or write) ONE lesson of the CV Interview Prep course in the repo `oddcard2/courses`. The person approved the outline in chat; do not ask the person anything. When something is unclear, take the most reasonable reading and report it. Do not start other agents.

### Setup
- The coordinator's clone is shared by several agents: do NOT work in it directly. Make your own worktree from the outlines branch (or from `main` if the coordinator says it is merged):
  `git -C <clone> worktree add <clone-parent>/wt/<L> -b cv-interview/rewrite-<L> origin/cv-interview/module-NN-outlines`
  where `<L>` is like `6-1`. Work only inside that worktree; keep scripts and prototypes in `<clone-parent>/wt/<L>-scratch`.
- Git network operations through the proxy are limited to two at a time per repo: if a push gets HTTP 429, wait 5 s and retry once. Push with `git -c push.negotiate=true push -u origin <branch>`.
- Commit locally after each major step (part 1, part 2, script, checks), so a stop on the usage limit loses nothing.

### Read first (in your worktree)
1. `AGENTS.md` (repo rules) and `courses/cv-interview/AGENTS.md` (course rules; they win).
2. `courses/cv-interview/outlines/module-NN.md`: the common section and YOUR lesson's section. Follow it. Small deviations are fine when facts or teaching require them; report each one.
3. `shared/COMPONENTS.md`.
4. The model lesson 3.2 (`lessons/m03-l02.html`, `m03-l02.2.html`, `m03-l02.js`): match its depth and style.
5. Lesson 3.7 (`m03-l07.*`): a recent approved rewrite and a good template for the script (widget modules with `init`/`render`, `rgbOf` for canvas colours from CSS variables, a live-training lab with `requestAnimationFrame` and `Course.onCleanup`, `Course.onTheme` re-render, `Course.lesson({...})`). Module 4's lessons are further examples.
6. The old version of your lesson (the files you replace) and the earlier lessons your outline links to (only the relevant sections), so you link instead of re-teaching.

### What you may change (strict: several agents work in parallel)
- Your lesson files: `courses/cv-interview/lessons/mNN-lMM.html`, `mNN-lMM.2.html` (second part), `mNN-lMM.js`.
- `courses/cv-interview/assets/cv.css`: only inside YOUR lesson's group (the comment `/* N.M ... */`). Put new rules directly under your group's comment line; edit your existing rules in place. Never touch other groups.
- Nothing else: not `PLAN.md`, `TASKS.md`, `LOG.md`, `FEEDBACK.md`, `catalog.js`, other lessons or `shared/`. The coordinator's wrap-up does those; give it what it needs in your report.

### Quality bar
- Section structure, ids and `data-title`s exactly as in the course `AGENTS.md` table. Two parts; split only at a section boundary.
- Explain why, not only what; concrete examples with real numbers; Why blocks (`details.why`; module 4 lessons have 16–22) with the step-by-step argument, a worked example and an "In an interview" tip. The number of Why blocks is not limited: readers skip the ones they do not need. Plain, direct English, short sentences, define terms at first use.
- Math: 4–5 `deriv` blocks M1…, with steps. Break long display equations into several `\[ \]` lines so they fit a phone. Escape `<` as `&lt;` inside HTML math.
- Quiz: 14 questions, mixed types (`single`, `multi`, `numeric`, `code`, `order`), about a third each of `diff` 1, 2, 3; every option explains itself; numeric questions with `mistakes` for common wrong answers. About 12 flashcards. 5 open-ended questions mixing codes (W, M, X, D, S, P) with model answer, must/nice/senior checklists, red flags, follow-ups.
- Every widget has a "What to notice" note whose numbers match what the widget really shows (measure them).
- Accessibility: real buttons, labelled inputs, SVG with `role="img"` and `aria-label`.
- Colours only from CSS variables, never hard-coded, including canvas backgrounds and drawn scenes (use `rgbOf` from 3.7); scenes looking like night scenes in dark mode is accepted. Widgets re-render on theme change. The engine's `svg.diag text` rule overrides a `fill` attribute on SVG text: colour labels with an inline `style` instead.
- Ids and classes: lesson-unique prefixes for new ids and classes; run `python3 tools/css_ids.py cv-interview` from your worktree root (must report 0 shared ids); check a new class prefix with `grep -r` over `lessons/`.
- Phones: SVG text readable at 390 px (narrow viewBox, or a min-width inside `.scroll-x` scoped to your lesson); no sideways scrolling of the page; a `.seg` row with five or more buttons is cut off on phones (T-034), so wrap it with a rule scoped to your ids until that task is done.

### Accuracy (most important)
- Do not state a number, date, result or quote you have not checked against the original source (paper, official docs, source code). The shell cannot reach arxiv.org; use WebFetch on `https://arxiv.org/pdf/<id>` or the abs page, and ask for verbatim table values; the answer comes from a small model, so ask precise questions and cross-check anything surprising. If a site is refused, use another copy (another arXiv version, CVF open access, Hugging Face paper page, author's site) and say so in the report.
- Work out every derived number in code (Python or Node in your scratch folder). PyTorch is not installed (too large); compute counts with hand-written formulas. A measured estimate of your own (for example a decode cost) is acceptable if the lesson labels it as measured, with the setup.
- Copyright: never quote more than 14 words from one source, at most one quote per source; paraphrase.
- Where the old lesson was wrong, fix it and list the correction in your report.

### Live labs (if your outline has one)
Prototype the training in Node first (seeded RNG), run 5 seeds, and make the lesson text state the measured ranges. Keep training under about 15 s on a phone. The same code in the browser must reproduce seed 1.

### Checks before the pull request
- Serve your worktree root (`python3 -m http.server <PORT> &`, the port the coordinator gave you); open `http://localhost:<PORT>/courses/cv-interview/index.html#mNN-lMM` with Python Playwright and the system Chrome (`executable_path="/usr/bin/google-chrome"`); abort non-localhost requests (fonts, MathJax) in the route handler; record page errors and console errors (expected: none apart from the blocked external files).
- At 1280 px and 390 px, light and dark: element screenshots of every widget and of a few Why blocks and tables, and LOOK at them (Read tool); fix overlaps, clipped text, unreadable sizes. `document.documentElement.scrollWidth` must equal the viewport width. Exercise every control; run every live lab to the end.
- Run `python3 tools/css_ids.py cv-interview`. Kill your server.

### Commit, push, pull request
- End every commit message with the two attribution lines the coordinator gives you (from its system instructions).
- Open the pull request with `gh api repos/oddcard2/courses/pulls -f title='Rewrite lesson N.M (<title>) in the 3.2 style' -f head='cv-interview/rewrite-<L>' -f base='main' -F body=@<file>`.
- Body: what changed (sections, widgets kept and new, counts), checks done, corrections to the old lesson, deviations from the outline, open questions, and the note "Part of the module NN parallel rewrite: the catalog line, PLAN row and tracking files come in the module wrap-up PR; merge this before the wrap-up." End it with the attribution lines the coordinator gives you.

### Final report to the coordinator (about 250 words)
Pull request number and URL; study minutes and your catalog line (`"mNN-lMM": { q: 14, min: <min>, html: 2 }`); counts (Why blocks, widgets kept and new, derivations, quiz, open-ended, cards); measured live-lab results; deviations from the outline and why; corrections to the old lesson; open questions for the person; problems noticed outside your lesson (for `TASKS.md`); pages that were refused and how you checked them instead.
