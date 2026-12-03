# CV Interview Prep: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats". Newest tasks at the bottom of "Open"; finished tasks move to "Done".

## Open

## T-004 · Decide the rewrite order for the other modules
Status: todo · Owner: you · From: —
What: 58 published lessons are in the old style. Choose the order to rewrite them (for example by priority: Core modules 0, 2, 4, 6, 7, 10 first) and whether to write new modules (1, 11 to 17) before, after or alongside.
Done when: the order is written under "Decisions" in `PLAN.md` and turned into tasks here.

## T-005 · Choose how to publish the course
Status: todo · Owner: you · From: —
What: the repo is private. GitHub Pages from a private repo needs a paid GitHub plan; the free alternative is publishing from here as a Claude page with a private link. Decide which, then set it up.
Done when: the course has a working link, written in the root `README.md`.

## T-006 · Keep each section inside one part in lesson 3.2
Status: todo · Lesson: m03-l02 · Owner: agent · From: —
What: `m03-l02.html` ends in the middle of the `v3` section (inside the factorization-cost widget) and `m03-l02.2.html` continues it. It works because the parts are joined as text, but `shared/COMPONENTS.md` says a section must not start in one part and end in another. Move the split to a section boundary.
Done when: both parts start and end at section boundaries, and the page looks the same before and after (`tools/screens.py`).

## T-007 · Make wide widget diagrams readable on phones
Status: todo · Owner: agent · From: —
What: many older widgets draw a wide SVG (viewBox about 680 px) inside `.scroll-x` with no minimum width, so at 390 px the whole diagram shrinks to about half size and its text becomes hard to read (for example 3.2's Inception builder). Lesson 3.1 fixes its own widgets (stacked figures, or a `min-width` so the diagram scrolls sideways). Decide on one approach for the course or for `shared/` and apply it.
Done when: every widget's text is readable at 390 px, and `tools/screens.py` shows no unintended change at 1280 px.

## T-013 · Stop lesson widget styles leaking between lessons
Status: todo · Owner: agent · From: —
What: `assets/cv.css` is loaded for every lesson, and widget rules are written against element ids (for example `#svgShat`). Ids are reused across lessons (3.6's drop-path chart was first called `svgSd`, which 6.5 already uses for its SSD diagram, so 3.6's `min-width` rule widened 6.5's diagram on phones; 2.4 already has `svgDrop`). Find existing collisions between the ids used in `cv.css` and all lessons, and pick a rule to prevent new ones (for example: prefix widget ids with the lesson id, or scope rules under the bench id).
Done when: no id in `cv.css` is used by more than one lesson, the rule is written in the course `AGENTS.md`, and `tools/screens.py` shows no unintended change.

## Done

## T-014 · Review lesson 3.7
Status: done (2026-12-02, PR #26) · Lesson: m03-l07 · Owner: you · From: T-010
What: read the rewritten lesson 3.7 (PR #25) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.7 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-010 · Rewrite lesson 3.7 (Channel and spatial attention) in the 3.2 style
Status: done (2026-12-01, PR #25) · Lesson: m03-l07 · Owner: agent · From: split from T-003
What: as T-003. Finishes module 3.
Done when: as T-002; plus a review task for you.
Result: two parts, about 115 min, 21 Why blocks, 4 widgets (2 kept and extended: SE toy map with a small-blob image, overhead calculator for SE/CBAM/ECA/Coordinate Attention with memory passes; 2 new: context-switch lab with live training, sigmoid-versus-softmax gates), 5 derivations, 14 quiz and 5 open-ended questions; catalog version 20; review task T-014.

## T-012 · Review lesson 3.6
Status: done (2026-12-01, PR #22) · Lesson: m03-l06 · Owner: you · From: T-009
What: read the rewritten lesson 3.6 (PR #21) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.6 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-011 · Review lesson 3.5
Status: done (2026-12-01, PR #22) · Lesson: m03-l05 · Owner: you · From: T-003
What: read the rewritten lesson 3.5 (PR #18) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.5 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-008 · Review lesson 3.1
Status: done (2026-12-01, PR #22) · Lesson: m03-l01 · Owner: you · From: —
What: read the rewritten lesson 3.1 (PR #4) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.1 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-009 · Rewrite lesson 3.6 (ResNet descendants) in the 3.2 style
Status: done (2026-11-30, PR #21) · Lesson: m03-l06 · Owner: agent · From: split from T-003
What: as T-003. The outline must also settle scope: which descendants (Wide ResNet, stochastic depth, ResNeXt, DenseNet, the ResNet-B/C/D tweaks, ResNet-RS) get full coverage and which only a mention. Pre-activation is already covered in 3.5 (decision of 2026-11-30); 3.5 links to 3.6 for ResNet-D and Wide ResNets.
Done when: as T-002; plus a review task for you.
Result: two parts, about 115 min, 19 Why blocks, 5 widgets (2 kept, 3 new: drop-path sampler, downsampling-block coverage grid, compute-budget allocator), 5 derivations, 14 quiz and 5 open-ended questions; catalog version 19; review task T-012.

## T-003 · Rewrite lesson 3.5 (ResNet) in the 3.2 style
Status: done (2026-11-30, PR #18) · Lesson: m03-l05 · Owner: agent · From: —
What: as T-002. First propose an outline (sections, which old widgets stay, new widgets) and get your approval, then write the lesson. One branch and pull request.
Done when: as T-002; plus a review task for you.
Result: two parts, about 115 min, 17 Why blocks, 5 widgets (3 kept, 2 new: degradation lab, residual stream at initialization), 5 derivations, 14 quiz and 5 open-ended questions; catalog version 18; review task T-011.

## T-002 · Rewrite lesson 3.1 (VGG) in the 3.2 style
Status: done (2026-11-29, PR #4) · Lesson: m03-l01 · Owner: agent · From: —
What: rewrite to match `AGENTS.md` and lesson 3.2: full section structure, `why` blocks, about 14 quiz questions, 3 to 5 open-ended questions. Keep the existing widgets if they still fit.
Done when: lesson is `review` in `PLAN.md`, catalog `min` and `q` updated, `version` bumped, checked at 390 px and 1280 px in light and dark mode.
Result: two parts, about 110 min, 17 Why blocks, 4 widgets (2 kept, 2 new), 14 quiz and 5 open-ended questions; catalog version 17; review task T-008.

## T-001 · Review lessons 3.3 and 3.4
Status: done (2026-11-29, PR #3) · Lessons: m03-l03, m03-l04 · Owner: you · From: —
What: read both rewritten lessons and approve them or write feedback in `FEEDBACK.md`.
Done when: each lesson is marked `done` in `PLAN.md`, or has feedback entries.
Result: both approved by you; marked `done` in `PLAN.md`.
