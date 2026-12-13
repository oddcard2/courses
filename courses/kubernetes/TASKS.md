# Kubernetes on Two VMs: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-002 · Move the course onto the shared engine (plan)
Status: todo · Owner: agent · From: decision 2026-11-29
What: umbrella for the move, after the Databases course's shared lab component exists (Databases T-006). Steps in order, one branch and pull request each: T-005 (widget library), T-006 (hub, catalog and saved data), T-007 (Modules 0–1), T-008 (Module 2). Module 3 (T-003) waits until all four are done.
Done when: T-005 to T-008 are done, `AGENTS.md` "How this course is built" describes the shared engine, and `PLAN.md` says so.

## T-003 · Write Module 3: Workloads
Status: todo · Lessons: m3-l1 … m3-l4 · Owner: agent · From: —
What: the next module in order, as planned in `PLAN.md` and the plan doc; one lesson per branch.
Done when: each lesson published (`ready:true`), `PLAN.md` set to `review`.

## T-004 · Bring the plan doc's lab tables into the repo
Status: todo · Owner: agent · From: —
What: the DNS records table, firewall rules, topology description and memory budget live only in the Claude plan doc. Copy them into `PLAN.md` (or a `lab.md`), so people without access to the doc have them.
Done when: those tables are in the repo and `PLAN.md` links to them.

## T-005 · Widget library as a course asset
Status: todo · Owner: agent · From: T-002
What: move the widget code out of `index.html` into `assets/k8s-widgets.js` and `assets/kubernetes.css`, keeping the data-driven `data-widget` + JSON `cfg` pattern. Make it run inside a shared-engine lesson: start widgets from the lesson's `setup()`, read colours with `css()` and redraw on `Course.onTheme`, stop timers in `Course.onCleanup`. Drop the widgets the shared engine already has (`quiz`). The `lab` widget becomes the shared lab component from Databases T-006, which already has `{{NAME}}` placeholders (`Lab.setValues`, so the `env` widget only has to supply values and call `Lab.refresh()`) and per-step done ticks (`data-ticks`); see `shared/COMPONENTS.md` → "Lab". Convert each step's JSON (`t`, `where`, `c`, `l`) to that markup. `API` is a derived value (`api.k8s.` + `DOMAIN`): supply it from `setValues` too.
Done when: every widget type used by the 10 published lessons works inside a test lesson on the shared engine, light and dark.

## T-006 · Hub, catalog and saved data
Status: todo · Owner: agent · From: T-002
What: write `assets/catalog.js` from the outline in `index.html` (modules 0–13 and 12b, lesson ids such as `m02-l03`; 12b needs an id scheme, e.g. module 12 lessons 6–11 or a module 12.5, decide and record it). Replace `index.html` with the shared shell. Pick a `storeKey` (e.g. `k8s`) and migrate once on first load: the learner's environment values (`k8s-course-env`), done lessons (`k8s-course-done`, into the shared "lesson complete" ticks added in Databases T-005) and lab progress (`k8s-course-lab-*`, `{ stepIndex: true }`, into the shared lab store `lab` → `{ "<lab id>": [step indexes] }`), so nobody has to retype their IPs and domains. Keep the plan link to `PLAN.md`.
Done when: the course map shows all 61 lessons and the capstone, old progress and environment values carry over, checked at 390 px and 1280 px in light and dark mode.

## T-007 · Convert Modules 0 and 1 (5 lessons)
Status: todo · Lessons: m0-l1 … m1-l2 · Owner: agent · From: T-002
What: wrap each lesson's sections in `<section class="sec">` with slides, move its widget `cfg` blocks unchanged, and convert its quiz to the shared `QS` format, writing a short explanation for every wrong option (today each question has one explanation). Add flashcards where the lesson has none (about 8 per lesson) so the shared cheat sheet isn't empty. Keep every "Done when" check.
Done when: side-by-side check against the old lessons shows nothing lost, checked at 390 px and 1280 px in light and dark mode.

## T-008 · Convert Module 2 (5 lessons)
Status: todo · Lessons: m2-l1 … m2-l5 · Owner: agent · From: T-002
What: as T-007. These are the lab-heavy cluster-build lessons: test every lab with placeholder values filled in, and confirm copied commands are byte-identical to the old ones.
Done when: as T-007, then remove the old `lessons/m*-l*.html` files and the old shell code.

## Done

## T-001 · Review the published lessons (Modules 0–2)
Status: done (2026-12-13, PR #84) · Lessons: m0-l1 … m2-l5 · Owner: you · From: —
What: 10 lessons were published before the move. Approve them or add feedback in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.
Result (2026-12-13): you approved all 10 lessons (m0-l1 … m2-l5) in chat; all are `done` in `PLAN.md`.
