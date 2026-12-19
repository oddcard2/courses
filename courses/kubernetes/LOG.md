# Kubernetes on Two VMs: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-12-19 · ChatGPT · branch kubernetes/t010-lab-targeting-audit
Done: T-010 implementation, audited 11 lessons before 3.2. Six changed: 1.1, 1.2, 2.3, 2.4, 2.5, 3.1. Explicit context/namespace, separate kind config, verified bootstrap config, guarded kubeconfig merge, isolated fresh namespaces, scoped optional exercises and cleanup. Catalog version 7; changed lessons in review.
Checked: all 101 lab step positions preserved; JSON parsed; static audit found no unscoped cluster-facing kubectl calls in the 59 revised steps (77 invocations). Not checked: browser rendering/clipboard or live cluster, because a local repo checkout is unavailable.
Next: review and browser checks for T-010; T-003 continues with 3.3.

## 2026-12-19 · ChatGPT · branch kubernetes/rollouts-context-safety
Done: hardened lesson 3.2 after PR #92: explicit context and namespace in both terminals, the pod-deletion pipeline and optional exercise; preflight node identity check, fresh namespace requirement and cleanup guard instructions. No kubeconfig changes. Bumped catalog version; lesson stays `review`.
Checked: lab JSON parses, all 15 step IDs/order preserved, every executable kubectl call in the lab has an explicit context and all namespaced step calls have explicit namespace; commands otherwise unchanged. Not checked: browser rendering or real cluster execution.
Next: T-010 audits earlier labs (3.1 has the same unsafe pattern); T-003 continues with 3.3.

## 2026-12-19 · Claude · branch kubernetes/m03-l02 · PR #92
Done: T-003, second lesson: 3.2 Deployments, rollouts and rollbacks (`lessons/m03-l02.html` + `.js`), published, status `review`. Two new lesson widgets: a rollout simulator (replicas, strategy, maxSurge, maxUnavailable, minReadySeconds, a working or never-Ready version; pods, a chart of serving and total pods, rollout status, conditions, events) and a revision explorer (set image, scale, restart, undo, history limit). Plus the explain widget on the lab's Deployment, a 15-step lab from the laptop with a request loop watching every rollout, 10 quiz questions, 9 cards. Controller and kubectl behaviour checked against the 1.36 source.
Checked in Chrome at 390 and 1280 px, light and dark: no page errors (also across all 192 simulator settings), no sideways scroll, every lab command copies exactly as written. Not checked: a real phone, Safari, Firefox, and the lab on a real cluster (its expected output comes from the source and docs; timings are hedged).
Next: 3.3 (probes), then 3.4 with Module 3's Done-when. T-009, T-004 still open.
Open questions: the lab uses a Service (`kubectl expose`) before Module 5 explains it, to watch rollouts from the user's side; say if you'd rather keep Services out of Module 3.

## 2026-12-19 · Claude · branch kubernetes/m03-l01 · PR #91
Done: T-003, first lesson: 3.1 Pods and their lifecycle (`lessons/m03-l01.html` + `.js`), published, status `review`. Two new lesson widgets (lifecycle simulator: 5 scenarios × 3 restart policies; start-up and shutdown order with a sidecar or an ordinary container), the explain widget on the lab's pod, a 13-step lab from the laptop, 9 quiz questions, 9 cards. Restart and status behaviour checked against the Kubernetes 1.36 source.
Checked in Chrome at 390 and 1280 px, light and dark, with lab values empty and filled: no page errors, no sideways scroll, every widget starts, every lab command copies exactly as written. Not checked: a real phone, Safari, Firefox, and the lab on a real cluster (no cluster here): expected outputs come from the source and docs.
Next: you review 3.1 (approve to `done` or add feedback); then T-003 continues with 3.2. T-009, T-004 still open.
Open questions: the lab expects `ssh k8s-1.<domain>` / `ssh k8s-2.<domain>` to work from the laptop (step 10), as in Lesson 2.5. Lab step texts give expected output from the source, not from a run: please note anything that differs on your cluster.

## 2026-12-19 · Claude · branch kubernetes/convert-m2 · PR #90
Done: T-008 and with it T-002: the whole course runs on the shared engine. Lessons 2.1–2.5 are `lessons/m02-l01` … `m02-l05`; widget blocks and lab commands unchanged (copied commands checked with lab values empty and filled, against the old engine); new: bench notes, an explanation for every quiz option, 43 flashcards, Module 2's Done-when in 2.5. Removed the old lesson files, `legacy.html`, `tools/` and the one-time import in `assets/migrate.js` (old addresses still mapped).
Next: T-003 (Module 3: Workloads, starting with m03-l01), T-009, T-004.
Open questions: please read the new quiz explanations, cards, bench notes and the Done-when section (statuses kept `done`). Bookmarks to `legacy.html#m2-…` from the last two days now give a 404; add a small redirect page if you used any. Not checked on a real phone, Safari or Firefox.

## 2026-12-19 · Claude · branch kubernetes/convert-m0-m1 · PR #89
Done: T-007. Lessons 0.1–1.2 run on the shared engine (`lessons/m00-l01` … `m01-l02`); widget blocks and lab commands unchanged; new: bench notes, an explanation for every quiz option, 43 flashcards, Done-when sections in 0.3 and 1.2. Converter and browser check in `tools/` for T-008. Added T-009 (old address typed into an open page).
Next: T-008 (Module 2, same tools), then T-003.
Open questions: please read the new quiz explanations, cards and Done-when sections (statuses kept `done`). Not checked on a real phone, Safari or Firefox.

## 2026-12-17 · Claude · branch kubernetes/shared-shell · PR #88
Done: T-006. `index.html` is the shared shell with `assets/catalog.js` (storeKey `k8s`, 59 lessons; 12b → `m12b-l01`…, capstone → module 14) and `assets/migrate.js` (old addresses, one-time copy of saved data). The old shell is `legacy.html` and still runs the 10 published lessons (`href`), writing every save in the new format too. Lesson count fixed 61 → 59 in `PLAN.md` and the hub. You decided to keep `widget-test/` as a gallery.
Next: T-007 (convert Modules 0–1: new lesson files, remove `href`, set `q`).
Open questions: none. Not checked on a real phone, Safari or Firefox.

## 2026-12-17 · Claude · branch kubernetes/widget-library · PR #87
Done: T-005. Widgets moved to `assets/k8s-widgets.js` + `assets/kubernetes.css` (scoped to `.k8w`), started by `K8s.start()` in a lesson's `setup()`; the lab widget builds shared lab markup from its JSON, and the env values feed `Lab.setValues`. `widget-test/` runs every widget on the shared engine. Checked in Chromium at 390/1280 px, light/dark; all 88 lab commands copy exactly as before. The live site is unchanged.
Next: T-006 (hub, catalog, storeKey and one-time migration; where each old key goes is noted in T-006).
Open questions: keep `widget-test/` as a gallery or delete it in T-008? Not checked on a real phone, Safari or Firefox.

## 2026-12-13 · Claude · branch repo/owner-approvals · PR #84
Done: recorded your approval of the 10 published lessons (Modules 0–2): all `done` in `PLAN.md`; T-001 done.
Next: T-005 onward (move onto the shared engine) before Module 3.

## 2026-11-29 · Claude · branch repo/engine-decisions · PR #10
Decided with you: the course moves onto the shared engine before Module 3, after the Databases lab component exists. Wrote the plan as T-002 (umbrella) with steps T-005 to T-008, including migrating the learner's saved IPs, domains and progress.
Next: T-001 (your review); T-005 once Databases T-006 is done.

## 2026-11-29 · Claude · branch kubernetes/import
Done: imported the course from its Claude page (site, Modules 0–2 lessons); the plan link now points to this repo's `PLAN.md`; the earlier standalone Module 1 page is in `archive/`. Added `AGENTS.md`, `PLAN.md` (all 61 lessons, schedule, capstone), `TASKS.md`, `FEEDBACK.md`.
Next: T-001 (your review), then T-003 (Module 3).
Open questions: build Module 3 on the current engine, or move to the shared engine first (T-002)?
