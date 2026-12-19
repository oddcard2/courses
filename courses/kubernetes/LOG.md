# Kubernetes on Two VMs: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-12-19 · Claude · branch kubernetes/convert-m2 · PR #TBD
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
