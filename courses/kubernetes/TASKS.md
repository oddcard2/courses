# Kubernetes on Two VMs: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-003 · Write Module 3: Workloads
Status: doing · Lessons: m03-l01 … m03-l04 · Owner: agent · From: —
What: the next module in order, now unblocked (the move onto the shared engine is done, T-002), as planned in `PLAN.md` and the plan doc; one lesson per branch.
Done when: each lesson published (`ready:true`), `PLAN.md` set to `review`.
Progress: 3.1 published (branch `kubernetes/m03-l01`, PR #91, 2026-12-19), status `review`. 3.2 published (branch `kubernetes/m03-l02`, PR #92, 2026-12-19), status `review`. Next: 3.3 Liveness, readiness and startup probes, then 3.4 (3.4 gets Module 3's Done-when section).

## T-004 · Bring the plan doc's lab tables into the repo
Status: todo · Owner: agent · From: —
What: the DNS records table, firewall rules, topology description and memory budget live only in the Claude plan doc. Copy them into `PLAN.md` (or a `lab.md`), so people without access to the doc have them.
Done when: those tables are in the repo and `PLAN.md` links to them.

## T-009 · Old address typed into an open course page
Status: todo · Owner: agent · From: noticed in T-007
What: `assets/migrate.js` maps old addresses (`#m1-l1` → `#m01-l01`) only when the page loads. If `index.html` is already open and the address changes to an old one in the same tab (typed into the address bar, or a link inside a page), it isn't mapped and the course map shows instead of the lesson. Old bookmarks and fresh visits work. Fix: also map on `hashchange`, before the engine handles it.
Done when: with the course map open, changing the address to `#m1-l1` opens lesson 1.1.

## T-010 · Audit existing Kubernetes labs for wrong-cluster and namespace risks
Status: doing · Lessons: published lessons before m03-l02 · Owner: agent · From: lesson 3.2 safety follow-up
What: lesson 3.1 has the same unsafe namespace creation and cleanup pattern as 3.2 (`kubectl config set-context --current`, unpinned namespace deletion). Audit other earlier labs too, including optional exercises, pipelines, scripts and verification commands. Apply the new explicit-targeting rules in `AGENTS.md` with exceptions only for intentional kubeconfig teaching or context bootstrap.
Done when: earlier executable lab commands have explicit context and namespace targeting where applicable, verified preflight and safe cleanup; legitimate bootstrap exceptions are explained. Check changed lab commands and pages.
Progress: audited all 11 earlier published lessons; six revised, 101 lab steps preserved, 77 cluster-facing kubectl invocations in the revised lab steps checked statically. Implementation complete on the follow-up branch; browser checks and real-cluster execution were not performed (repository checkout unavailable in this environment).

## Done

## T-008 · Convert Module 2 (5 lessons)
Status: done (2026-12-19, PR #90) · Lessons: m02-l01 … m02-l05 · Owner: agent · From: T-002
What: as T-007, with the same tools: add the five lessons to `tools/convert_spec.py` (section ids, bench titles and notes, quiz explanations, cards; Module 2's Done-when goes in m02-l05), run `tools/convert_legacy.py`, check with `tools/check_converted.py` (add the pairs and fill in lab values before comparing commands). These are the lab-heavy cluster-build lessons: test every lab with placeholder values filled in, and confirm copied commands are byte-identical to the old ones.
Done when: as T-007, then remove the old `lessons/m*-l*.html` files (Modules 0–2), `legacy.html`, `tools/` and the one-time import in `assets/migrate.js` (keep its old-address mapping). Keep `widget-test/` (decided 2026-12-17: it stays as a gallery).
Result: `lessons/m02-l01` … `m02-l05` (`.html` + `.js`); catalog `href` removed, `q: 4`, `version: "3"`. Every widget block byte-identical to the old lesson (checked for all 38 blocks of Modules 0–2). The converter learned three Module 2 shapes: the compact lab-values form above a lab (same bench as the steps), a widget type used twice in one lesson (2.3), a section without a widget (2.5); Modules 0–1 came out byte-identical. Added: a "What to notice" note per bench (taint numbers checked by running the widget's own placement code: 7 pods on k8s-2 with the taint, up to 11 without, at most 4 on k8s-1), explanations for all 80 quiz options, 43 flashcards, Module 2's Done-when in 2.5. Checked in Chrome at 390 and 1280 px, light and dark, with lab values empty and with all six filled in: no page errors, no sideways scroll, all widgets start, no placeholder left in commands, "where" or "look" texts; the text of every lab command and what its Copy button puts on the clipboard equal the old JSON with values substituted, in the new lesson and in the old one (all 88 steps of Modules 0–2). Then removed the 10 old lesson files, `legacy.html`, `tools/` and the one-time import; re-checked all 10 lessons, the course map (no `legacy.html` links) and old addresses (`#m2-l3`, `#m0-l1`, `#overview`). Not checked: a real phone, Safari, Firefox.

## T-002 · Move the course onto the shared engine (plan)
Status: done (2026-12-19, PR #90) · Owner: agent · From: decision 2026-11-29
What: umbrella for the move, after the Databases course's shared lab component exists (Databases T-006). Steps in order, one branch and pull request each: T-005 (widget library), T-006 (hub, catalog and saved data), T-007 (Modules 0–1), T-008 (Module 2). Module 3 (T-003) waits until all four are done.
Done when: T-005 to T-008 are done, `AGENTS.md` "How this course is built" describes the shared engine, and `PLAN.md` says so.
Result: all four steps done (PRs #87, #88, #89, #90); `AGENTS.md` and `PLAN.md` describe the shared engine only, and the repo-wide `AGENTS.md` and `README.md` list Kubernetes as running on it.

## T-007 · Convert Modules 0 and 1 (5 lessons)
Status: done (2026-12-19, PR #89) · Lessons: m00-l01 … m01-l02 · Owner: agent · From: T-002
What: wrap each lesson's sections in `<section class="sec">` with slides, move its widget `cfg` blocks unchanged, and convert its quiz to the shared `QS` format, writing a short explanation for every wrong option (today each question has one explanation). Add flashcards where the lesson has none (about 8 per lesson) so the shared cheat sheet isn't empty. Keep every "Done when" check.
Note (T-005): each widget block moves as it is into `<div class="bench"><header>…</header><div class="bench-body">…</div><div class="note"><b>What to notice.</b> …</div></div>`; drop the old wrapper classes (`bench`, `lab`, `lab-env`) from the `data-widget` element, and start widgets with `setup() { K8s.start(); }`. `widget-test/lessons/m00-l01.html` shows every block converted this way.
Note (T-006): write each lesson as `lessons/<new id>.html` + `.js` (e.g. `m00-l01`), then in `assets/catalog.js` remove its `href`, set `q` to its quiz count, and bump `version`. Its old file and `legacy.html` stay until T-008.
Done when: side-by-side check against the old lessons shows nothing lost, checked at 390 px and 1280 px in light and dark mode.
Result: `lessons/m00-l01` … `m01-l02` (`.html` + `.js`), made with `tools/convert_legacy.py` from the old files; catalog `href` removed, `q: 4`, `version: "2"`. Every widget block byte-identical to the old lesson, every lab command copies exactly as before. Added: a "What to notice" note per bench (claims checked against the widgets: rebuild times 52.5 s / 14.5 s, the SIGTERM pills, the tag scenario), explanations for all 80 quiz options (60 wrong, 20 right), 43 flashcards, Done-when sections in 0.3 and 1.2. Checked in Chrome at 390 and 1280 px, light and dark (`tools/check_converted.py`): no page errors, no sideways scroll, all 17 widgets start; old lab ticks, "complete" marks and old addresses (`#m0-l1`) carry over. Not checked: a real phone, Safari, Firefox.

## T-006 · Hub, catalog and saved data
Status: done (2026-12-17, PR #88) · Owner: agent · From: T-002
What: write `assets/catalog.js` from the outline in `index.html` (modules 0–13 and 12b, lesson ids such as `m02-l03`; 12b needs an id scheme, e.g. module 12 lessons 6–11 or a module 12.5, decide and record it). Replace `index.html` with the shared shell. Pick a `storeKey` (e.g. `k8s`) and migrate once on first load: the learner's environment values (`k8s-course-env`), done lessons (`k8s-course-done`, into the shared "lesson complete" ticks added in Databases T-005) and lab progress (`k8s-course-lab-*`, `{ stepIndex: true }`, into the shared lab store `lab` → `{ "<lab id>": [step indexes] }`), so nobody has to retype their IPs and domains. Keep the plan link to `PLAN.md`.
Note (T-005): load `assets/kubernetes.css` and `assets/k8s-widgets.js` after `lab.js` (as in `widget-test/index.html`). Where things go: environment values → `Course.util.makeStore("env")` key `values` (same object as `k8s-course-env`); lab ticks `k8s-course-lab-<old id>` (`{ "3": true }`) → the lesson's store key `lab` → `{ "lab-steps": [3] }` (the lab widget's default list id).
Done when: the course map shows all 61 lessons and the capstone, old progress and environment values carry over, checked at 390 px and 1280 px in light and dark mode.
Result: `index.html` is the shared shell; `assets/catalog.js` (59 lessons: the plan's "61" was a miscount, now fixed in `PLAN.md` and the hub), `assets/migrate.js`, old shell kept as `legacy.html` for the 10 published lessons (`href` in the catalog). 12b ids: `m12b-l01` …; capstone: module 14. Checked in Chromium at 390 and 1280 px, light and dark: the map shows 16 modules and 59 lessons; a reader's old done lessons, lab ticks, values and last lesson carry over once; ticks, values and "complete" set in `legacy.html` show on the map; old addresses (`#m2-l3`, `#overview`, `#cap-l1`) land in the right place.

## T-005 · Widget library as a course asset
Status: done (2026-12-17, PR #87) · Owner: agent · From: T-002
What: move the widget code out of `index.html` into `assets/k8s-widgets.js` and `assets/kubernetes.css`, keeping the data-driven `data-widget` + JSON `cfg` pattern. Make it run inside a shared-engine lesson: start widgets from the lesson's `setup()`, read colours with `css()` and redraw on `Course.onTheme`, stop timers in `Course.onCleanup`. Drop the widgets the shared engine already has (`quiz`). The `lab` widget becomes the shared lab component from Databases T-006, which already has `{{NAME}}` placeholders (`Lab.setValues`, so the `env` widget only has to supply values and call `Lab.refresh()`) and per-step done ticks (`data-ticks`); see `shared/COMPONENTS.md` → "Lab". Convert each step's JSON (`t`, `where`, `c`, `l`) to that markup. `API` is a derived value (`api.k8s.` + `DOMAIN`): supply it from `setValues` too.
Done when: every widget type used by the 10 published lessons works inside a test lesson on the shared engine, light and dark.
Result: `assets/k8s-widgets.js` (`window.K8s`, reference in its header) and `assets/kubernetes.css` (all rules scoped to `.k8w`). All 12 widget types plus `lab` run in `widget-test/#m00-l01`, a shared-engine test page built from the lessons' own blocks, copied unchanged. Checked in Chromium at 390 and 1280 px, light and dark: no widget errors, no sideways scroll, every copied lab command identical to the old engine's (all 88 steps of the 10 lessons, with and without values filled in), ticks and values kept after reopening, the reconcile timer stopped on leaving the lesson. Not checked: a real phone, and Safari/Firefox.

## T-001 · Review the published lessons (Modules 0–2)
Status: done (2026-12-13, PR #84) · Lessons: m0-l1 … m2-l5 · Owner: you · From: —
What: 10 lessons were published before the move. Approve them or add feedback in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.
Result (2026-12-13): you approved all 10 lessons (m0-l1 … m2-l5) in chat; all are `done` in `PLAN.md`.
