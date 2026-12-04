# Rules for every course in this repo

This repo holds interactive courses that run as static web pages. Two people work on it, each with several AI tools (Claude, ChatGPT/Codex) across many separate chats. No chat remembers the previous one: **the repo is the only memory.** Everything a later session needs must be written down here.

These rules apply to every course. Each course also has its own `courses/<course>/AGENTS.md`; **where they conflict, the course file wins.**

## Layout

```
AGENTS.md                 these rules (CLAUDE.md just imports this file)
.claude/settings.json     lets Claude Code read web pages and search without asking each time
index.html                hub page listing all courses
shared/engine/            theme.css, course.css, course.js: the engine every course uses
shared/COMPONENTS.md      how to build lessons with the shared components
shared/templates/course/  starter files for a new course
tools/screens.py          screenshot every page, to compare before and after a change
tools/css_ids.py          list ids a course stylesheet targets that more than one lesson uses
courses/<course>/
  AGENTS.md  CLAUDE.md    course rules (CLAUDE.md imports AGENTS.md)
  PLAN.md                 goal, audience, lessons and their status, decisions
  TASKS.md                work to do, each task with a finish line
  FEEDBACK.md             comments from the people, sorted by the agent
  LOG.md                  one entry per session: the handoff to the next chat
  index.html  assets/catalog.js  assets/<course>.css  lessons/
```

## Every session

**Start**, before changing anything:
1. Read `courses/<course>/AGENTS.md`, then `PLAN.md`.
2. Read the open tasks in `TASKS.md`, every `new` entry in `FEEDBACK.md`, and the latest entry in `LOG.md`.
3. If the request is unclear, or conflicts with the plan or the rules, ask before building.

**Work**:
- Work on a branch, never directly on `main`: `<course>/<short-topic>`, for example `cv-interview/rewrite-3-1`. Repo-wide work: `repo/<topic>`.
- One topic per branch. Commit in small steps with clear messages.
- Open a pull request into `main`. A person merges it.

**Finish**, in the same branch, before the pull request:
1. `PLAN.md`: update the status of every lesson you touched, and add any decision taken under "Decisions".
2. `TASKS.md`: update statuses, add tasks you discovered.
3. `FEEDBACK.md`: update the status of every entry you handled.
4. `LOG.md`: add one entry at the top (format below).

If a session ends early, still write the log entry, saying what is half-done.

## Tracking file formats

IDs are per course and never reused. Lessons use the catalog IDs (`m03-l02` is lesson 3.2). If two branches add the same task or feedback ID, renumber the later one when merging and fix references.

**PLAN.md**: lesson table with one status per lesson:
`planned` → `draft` → `review` → `done`; `rework` = published but must be rewritten.
A lesson is `done` only when a person approved it.

**TASKS.md**:
```
## T-007 · B-tree insert animation
Status: todo · Lesson: m02-l03 · Owner: — · From: F-003
What: animate a page split step by step.
Done when: works at 390 px wide, linked from the lesson, quiz updated.
```
Status: `todo` | `doing` | `blocked (why)` | `done (date, PR #)`. Owner: `you`, `friend`, `agent` or `—`. Move done tasks to the "Done" section at the bottom.

**FEEDBACK.md**: written by the people. Agents never edit the text of an entry, only its Status and Resolution lines:
```
## F-003 · 2026-11-29 · you · m02-l03
Page splits go too fast, need a picture.
Status: new
Resolution:
```
Status: `new` → `accepted (T-xxx)` | `declined (why)` | `question (what you need to know)` | `done (PR #)`. Agents may add an entry only to record feedback a person gave in chat, quoting their words and naming them as author.

**LOG.md**: newest first, 3 to 8 lines:
```
## 2026-11-29 · Claude · branch cv-interview/rewrite-3-1 · PR #4
Done: rewrote 3.1 in the 3.2 style; T-002 done.
Next: T-003.
Open questions: should 3.1 keep the VGG-19 calculator?
```

## Building pages

- **Static only.** HTML, CSS and plain JavaScript. No build step, no npm packages, no backend, no frameworks. The only external files are MathJax (loaded by the engine) and Google Fonts (imported by `theme.css`). Ask before adding another.
- **Relative paths only**, so the site works on GitHub Pages and on a local server alike. Courses load the engine as `../../shared/engine/...`.
- **Preview** from the repo root: `python3 -m http.server 8000`, then open `http://localhost:8000/courses/<course>/`. Opening files directly (`file://`) does not work, because lessons load with `fetch`.
- **Check every page you change** at 390 px wide (phone) and about 1280 px, in light and dark mode, with no errors in the browser console.
- **Catalog:** after adding or changing lessons, bump `version` in the course's `assets/catalog.js` so browsers fetch the new files. Publish a lesson by adding it to `ready`.
- **`storeKey` must be unique per course.** All courses share one site, so two courses with one key would mix readers' saved progress. Never change a course's `storeKey` once it is published: readers would lose their progress.
- **Accessibility:** real buttons for actions, labels on inputs, `alt` text on images, `role="img"` and `aria-label` on SVG diagrams, and nothing that only works with a mouse.
- **Images:** draw diagrams as inline SVG or canvas where possible. Image files go in `courses/<course>/images/`, compressed, under 300 KB each. Never use images copied from the web without a license that allows it.

## The shared engine

- **Not every course uses it.** CV Interview Prep runs on it; Databases and Kubernetes are moving onto it (plans in their `TASKS.md`); Quantum Mechanics and A/B testing stay on their own engines by decision. A course's `AGENTS.md` says which applies and describes its engine.
- Read `shared/COMPONENTS.md` before writing a lesson. Use the shared components rather than building new versions of them.
- A widget used by one course stays in that course (`lessons/<id>.js` plus `assets/<course>.css`). Move it to `shared/` only when a second course needs it.
- **Changes to `shared/` must not break any course.** Before and after the change, run `tools/screens.py` on every course and compare (see the script's header). Explain any difference in the pull request.
- Course-specific text never goes in `shared/`; it goes in the course's catalog or files.

## Content

- **Accuracy first.** Do not state a number, date, result or quote you have not checked. Work out numbers in code, not in your head. Link the original source (paper, official docs) for key claims.
- **Explain why, not only what.** Every claim gets its reason; give concrete examples with real numbers.
- Plain, direct English. Short sentences. Define a term the first time it appears.
- Every interactive widget needs a "What to notice" note telling the reader what to try and what they should see.

## Working together

- Never delete or rewrite another person's work, feedback or decisions without being asked. Propose the change instead.
- If you notice a problem outside your task, add it to `TASKS.md` instead of fixing it in the same branch.
- When unsure, write the question into the `LOG.md` entry and the pull request description.
