# CV Interview Prep: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-11-29 · Claude · branch cv-interview/split-t-003
Done: split T-003 (rewrite 3.5 to 3.7) into one task per lesson: T-003 (3.5 ResNet), T-009 (3.6 ResNet descendants), T-010 (3.7 attention). Each starts with an outline for your approval.
Next: T-003, starting with the 3.5 outline.
Open questions: T-005 looks out of date (GitHub Pages is already live), but the root README still has no site link.

## 2026-11-29 · Claude · branch cv-interview/rewrite-3-1 · PR #4
Done: rewrote 3.1 (VGG) in the 3.2 style from the outline you approved: two parts, 17 Why blocks, 2 new widgets (receptive-field tracker, dense evaluation), RepVGG included; T-002 done, lesson now `review`.
Checked: numbers in code, facts against the papers, 390/1280 px light and dark, `tools/screens.py` on the whole course.
Next: you review 3.1 (T-008); then T-003 (3.5 to 3.7).
Found: T-006 (3.2 part split mid-section), T-007 (widget text too small on phones in older lessons).

## 2026-11-29 · Claude · branch cv-interview/approve-3-3-3-4 · PR #3
Done: you approved lessons 3.3 and 3.4; both marked `done` in `PLAN.md`, decision recorded, T-001 closed.
Next: T-002 (rewrite 3.1 VGG), then T-003.
Open questions: rewrite order (T-004).

## 2026-11-29 · Claude · branch step3-rules-and-tracking
Done: repo rules (`/AGENTS.md`), `shared/COMPONENTS.md`, templates for new courses, and this course's `AGENTS.md`, `PLAN.md`, `TASKS.md`, `FEEDBACK.md` and `LOG.md`.
Status set from the course's history: 3.2 approved (`done`), 3.3 and 3.4 rewritten but not yet approved (`review`), the other 58 published lessons in the old style (`rework`), 54 not written (`planned`).
Next: T-001 (review 3.3 and 3.4), then T-002.
Open questions: rewrite order (T-004) and how to publish (T-005).

## 2026-11-29 · Claude · PR #1 (merged) and the initial commit
Done: imported the course unchanged from its Claude page (61 published lessons), then moved its engine to `shared/engine/`. Screenshots of every page before and after were identical.
