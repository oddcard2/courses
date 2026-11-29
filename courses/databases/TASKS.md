# Databases for Backend Interviews: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-001 · Move the course onto the shared engine
Status: todo · Owner: agent · From: —
What: rebuild the hub on `shared/engine` (catalog.js from `assets/course-data.js`, `storeKey: "dbprep"`) and convert lessons I.1 and III.2 to the shared lesson format (`shared/COMPONENTS.md`), keeping their content and widgets. Lesson widgets go in `lessons/<id>.js` and `assets/databases.css`.
Done when: the course runs on the shared engine, both lessons keep every section and widget, checked at 390 px and 1280 px in light and dark mode, and this file's rules in `AGENTS.md` are updated.

## T-002 · Copy the per-lesson plan details into the repo
Status: todo · Owner: agent · From: —
What: the Claude plan doc lists, for every lesson, what it covers and the typical interview questions ("Asked as"), plus the question sources. People without access to that doc can't see them. Copy them into `PLAN.md` (a short "Covers / Asked as" note per lesson, or a `plan-details.md` file) and keep the sources list.
Done when: every lesson in `PLAN.md` has its covers and asked-as questions in the repo.

## T-003 · Review lessons I.1 and III.2
Status: todo · Lessons: I.1, III.2 · Owner: you · From: —
What: both were published before the move. Approve them or add feedback in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.

## T-004 · Fix sideways scrolling in lesson III.2 on phones
Status: todo · Lesson: III.2 · Owner: agent · From: —
What: at 390 px wide the page is wider than the screen (found by the import check). Find the element that overflows and make it wrap or scroll inside its own box.
Done when: no sideways page scroll at 390 px, light and dark mode.

## Done
