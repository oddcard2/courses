# Databases for Backend Interviews: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2026-12-19 · Claude · branch databases/m02-l02-designing-indexes · PR #103
Done: lesson II.2 "Designing indexes" (`m02-l02`), the third of the five lessons you asked for (one fresh agent each): a composite index as one sorted list, the leftmost-prefix rule, column order by equality, sort, range, the hook query answered with five indexes, selectivity vs "most selective first", skip scan (PostgreSQL 18 vs 17, MySQL), covering with `INCLUDE` vs key columns, partial indexes and the generic-plan pitfall, expression indexes and sargable filters, four ways a new index makes things worse (the LIMIT trap), HOT updates and fillfactor, designing a set of indexes, MySQL differences, production signals, a seven-part Docker lab (23 steps), 18 cards, 10 quiz questions, 5 interview answers, 9 wrong answers. Six widgets: leftmost prefix, hook query with five indexes, covering indexes, LIMIT trap, HOT meter, index design review. Three diagrams. Catalog version 9; hub and README count 7 of 42. T-016 (your review) and T-017 (a wrong cell in II.1 about HOT) added. Branched from II.1's branch because PRs #101 and #102 are not merged yet: this PR contains their commits and should be merged after them, in order.
Checked: every recorded number comes from runs on 2026-12-19 (PostgreSQL 18.7 and MySQL 8.4.13 in Docker, 4 vCPU VM, default settings; PostgreSQL 17.12 once for the skip-scan comparison); the whole lab was then run twice exactly as written, extracted from the lesson file, on fresh containers, and the "we saw" values cover the runs. Widget data recorded outside the lab is labelled so. Headless Chromium at 390 and 1280 px, light and dark: no script errors (only the blocked MathJax), no sideways scroll, every widget control, 18 cards, 10 questions, 5 model answers, 24 Copy buttons.
Next: lesson II.3 "How the planner chooses a plan" (`m02-l03`), then II.4. Your reviews: T-013, T-015, T-016. Agents: T-014, T-017.
Notes for the next lesson agent: II.2 left these to II.3: why the planner assumed pending orders were spread evenly (LIMIT costing, per-column statistics, extended statistics), reading estimated vs actual rows, join algorithms; II.2's queue query (`status = 'pending' ORDER BY created_at LIMIT 20` with only an index on `created_at`: estimated cost 160, 31,813 buffers, 241 ms) is a ready example. Plan doc for II.3: "Covers: cost-based optimization; statistics and ANALYZE; reading EXPLAIN (ANALYZE, BUFFERS): estimated vs actual rows, loops; join algorithms (nested loop, hash, merge); why an index is ignored. Asked as: Why does Postgres do a seq scan when an index exists? Does EXPLAIN ANALYZE run the query?" Docker: `sudo dockerd &`. Browser checks: `pip install playwright==1.57.0` and copy `/ms-playwright` out of `mcr.microsoft.com/playwright/python:v1.57.0-noble` (set PLAYWRIGHT_BROWSERS_PATH). When scripting the mysql client through a pipe, pass `-n` (unbuffered). WAL numbers after a `CHECKPOINT` include full-page images; measure without one, as the lab does.
Open questions: none.

## 2026-12-19 · Claude · branch databases/m02-l01-index-structures · PR #102
Done: lesson II.1 "Index structures" (`m02-l01`), the second of the five lessons you asked for (one fresh agent each): what an index stores, heap vs clustered index (PostgreSQL TIDs vs InnoDB primary keys in secondary indexes), the four access paths with selectivity and correlation, index-only scans and the visibility map, B-tree, hash, GIN (jsonb_ops vs jsonb_path_ops), GiST, BRIN, SP-GiST, other engines' structures, write cost per index, production signals, a seven-part Docker lab (19 steps), 16 cards, 10 quiz questions, 5 interview answers, 9 wrong answers. Five widgets: lookup stepper, access paths, visibility map, index chooser, write cost. Four diagrams. Catalog version 8; hub and README count 6 of 42. T-015 (your review) added. Branched from I.4's branch because PR #101 is not merged yet: this PR contains I.4's commits and should be merged after #101.
Checked: every recorded number comes from runs on 2026-12-19 (PostgreSQL 18.7 and MySQL 8.4.13 in Docker, 4 vCPU VM, default settings); the whole lab was then run again exactly as written, extracted from the lesson file, on fresh containers, and the "we saw" values cover all runs. Access-path and write-cost widget data were recorded with scripts outside the lab and are labelled so. Headless Chromium at 390 and 1280 px, light and dark: no script errors (only the blocked external fonts and MathJax), no sideways scroll, every widget control, 16 cards, 10 questions, 5 model answers, 19 Copy buttons.
Next: lesson II.2 "Designing indexes" (`m02-l02`), then II.3, II.4. Your reviews: T-013, T-015. Agents: T-014.
Notes for the next lesson agent: start Docker with `sudo dockerd &`; Playwright browsers can be copied from `mcr.microsoft.com/playwright/python:v<version>-noble` (`/ms-playwright`, set PLAYWRIGHT_BROWSERS_PATH). II.1 left these to II.2: composite column order, partial indexes, `INCLUDE` covering indexes (only teased in II.1's "Things to try next"), and redundant indexes. The MySQL image starts a temporary server first: wait for `ready for connections` with `port: 3306` in `docker logs`.
Open questions: none.

## 2026-12-19 · Claude · branch databases/m01-l04-sql-vs-nosql · PR #101
Done: lesson I.4 "SQL vs NoSQL: choosing on purpose" (`m01-l04`), the first of the five lessons you asked for (one fresh agent each): four data models and their units of atomicity, ACID vs BASE per engine, schema-on-write vs schema-on-read, migrations in both, what each model gives up at scale, "when would you not use Postgres", production signals, a four-part Docker lab (PostgreSQL 18, MongoDB 8.0, Cassandra 5.0, Redis 8), 16 cards, 10 quiz questions, 5 interview answers, 9 wrong answers. Four widgets: one order in four models, transfer outcomes, schema drift, requirements chooser. Catalog version 7; hub and README count 5 of 42. Also recorded your approval of I.3: `done`, T-012 done. T-013 (your review of I.4) and T-014 (quiz answer positions in I.2 and I.3) added.
Checked: every recorded number comes from runs on 2026-12-19 (PostgreSQL 18.7, MongoDB 8.0.40, Cassandra 5.0.9, Redis 8.12.2 in Docker, 4 vCPU VM); all 24 lab steps were then run again exactly as written on fresh containers, and the "we saw" values give both runs. Headless Chromium at 390 and 1280 px, light and dark: no console errors besides the blocked external fonts and MathJax, no sideways scroll, every widget button and checkbox, 16 cards, 10 questions, 5 model answers, 24 Copy buttons.
Next: lesson II.1 "Index structures" (`m02-l01`), the next in plan order; then II.2, II.3, II.4. Your review: T-013. Agents: T-014.
Notes for the next lesson agent: the Docker daemon may need starting (`dockerd &`); Playwright's browsers can be copied from the `mcr.microsoft.com/playwright/python` image (set PLAYWRIGHT_BROWSERS_PATH). The plan doc's "Covers / Asked as" for II.1: B-tree, hash, GIN, GiST, BRIN and the workloads each fits; clustered vs secondary indexes (InnoDB secondary → primary key lookup; Postgres heap + visibility map); index-only scans. Asked as: "Which index for a JSONB containment filter?", "Clustered vs non-clustered index?"
Open questions: none.

## 2026-12-19 · Claude · branch databases/m01-l03-data-modeling · PR #95
Done: lesson I.3 "Data modeling for backend systems" (`m01-l03`): facts and access paths, 1NF to BCNF, deliberate denormalization, keys (bigint vs UUIDv4 vs UUIDv7, natural vs surrogate), constraints and the check-then-insert race, trees (adjacency list, materialized path, closure table, nested sets; posts with comments; family tree as a graph), soft delete, multi-tenant layouts, production signals, a four-part Docker lab, 17 cards, 10 quiz questions, 5 interview answers, 9 wrong answers. Four widgets: normalization stepper, key-order simulator, tree layout explorer, tenant cost table. Catalog version 6. Also recorded your approval of I.2: `done`, T-011 done. T-012 (your review of I.3) added.
Checked: every recorded number comes from runs on 2026-12-19 (PostgreSQL 18.7 and MySQL 8.4.13 in Docker, 4 vCPU VM); the four lab parts were run exactly as written on a fresh container, including both two-terminal turns. Headless Chromium at 390 and 1280 px, light and dark: no console errors, no sideways scroll, every widget control, 17 cards, 10 questions, 5 model answers, 24 Copy buttons.
Next: T-012 (your review), T-010, then lesson I.4.
Open questions: none. `tools/css_ids.py databases` still reports only `#oelist`, which is meant to be course-wide.

## 2026-12-19 · Claude · branch databases/m01-l02-btree-lsm · PR #94
Done: lesson I.2 "B-tree vs LSM-tree storage engines" (`m01-l02`): B+tree shape and why B+ not B, page splits and fill, LSM write and read paths, compaction strategies, amplification, which engine each course database uses, trade-offs, production signals, a two-part Docker lab, 14 cards, 10 quiz questions, 5 interview answers, 8 wrong answers. Four widgets: tree height calculator, page-split simulator, LSM simulator, amplification explorer. Catalog version 5; I.2 is `review`; T-011 (your review) added.
Checked: every recorded number comes from runs on 2026-12-19 (PostgreSQL 16.16, MySQL 8.4.13, Cassandra 5.0.9 in Docker); both lab parts were run exactly as written. Headless Chromium at 390 and 1280 px, light and dark: no console errors, no sideways scroll, all widgets, quiz keys, a card flip, Copy. `tools/screens.py` vs `main`: I.1 and III.2 differ only in the next/previous lesson link, the map only in the new lesson. With MathJax served locally, all 8 formulas render.
Next: T-011 (your review), T-010, then lesson I.3.
Open questions: none. `tools/css_ids.py databases` reports `#oelist` in three lessons; that rule is meant to be course-wide (it was already shared by two lessons on `main`).

## 2026-12-13 · Claude · branch databases/browser-verify · PR #86
Done: T-007, T-008, T-004 and the umbrella T-001: I.1 and III.2 verified in headless Chrome (MathJax and fonts served locally) at 390/1280 px, light/dark: every widget state, quiz option, card, model answer, Copy button and slide; saved and imported progress. No content lost against the old pages.
Fixed: `<p class="prose">` broke inline code onto separate lines (16 paragraphs); the simulators' `.verdict` style boxed the quiz's "Correct." label; empty rubric groups showed headings alone; three Senior lead-in lines in III.2 were tick boxes; wide diagrams had 5–7 px text on phones (now scroll sideways, ~11 px). Catalog version 4. Also corrected the PLAN totals line PR #84 left stale.
Not done: the Docker labs were not re-run (no Docker here; commands unchanged).
Next: your T-010 decision, then T-009 (delete the old engine). New lessons can start.

## 2026-12-13 · Claude · branch repo/owner-approvals · PR #84
Done: recorded your approval of I.1 and III.2: both `done` in `PLAN.md`; T-003 done. Browser checks of the converted lessons were not part of the approval and stay open.
Next: T-010 (your decision on old hub features) before T-009; browser verification of I.1 and III.2.

## 2026-12-08 · ChatGPT · branch databases/convert-isolation-levels · PR #77
Done: converted III.2 to shared HTML/JS; preserved recorded PostgreSQL traces, six anomaly diagrams, matrix, 12 cards, nine quiz questions, five interview answers, seven common wrong answers; rebuilt lab for both isolation levels; catalog bumped and legacy page removed.
Checked: source preservation and quiz/trace data, syntax, widget render states and event handlers in a stub DOM. Real browser viewport/theme and overflow checks remain outstanding (T-007, T-008, T-004); Docker lab not rerun.
Next: browser verification of T-007 and T-008, then T-009. Learner review T-003 remains open.

## 2026-12-03 · ChatGPT · branch databases/convert-storage-wal · PR #30
Done: converted I.1 into shared lesson HTML/JS, preserved the six-step lab and trace data, migrated 14 cards, 10 quiz questions (same order and correct-option positions), five interview answers and eight common mistakes; catalog version bumped, old page removed.
Checked: source-level lab and SVG preservation, unique IDs, script syntax, question and answer counts, per-option explanations and quiz timeline. Executed widget render functions against stub DOM: all 34 write-path states, 12 checkpoint settings and 18 matrix cells; resize/theme hooks and cleanup passed. Localized SVG arrow markers for slide mode and retargeted the legacy catalog entry. Real browser viewport/theme and interaction checks could not run in the connector environment; T-007 stays doing until verified.
Next: verify T-007 in a real browser, then T-008; T-003/T-010 still need the learner.

## 2026-12-01 · Claude · branch databases/lab-to-main · PR #23
Done: PR #17 (T-006, shared lab component) had been merged into `databases/shared-hub`, not `main`, so the lab never reached the site. Merged that branch into `main` unchanged; T-006 now records both PRs.
Checked: `tools/screens.py` on CV and Databases, `main` vs this branch, 1280 and 390 px, light and dark. CV: every difference also shows between two runs of `main` (animations, flip cards, 1 px specks). Databases: only lesson I.1 changed (the rebuilt lab); at 390 px dark it was 1165 px wide on `main` and now fits.
Next: T-007 (convert I.1), then T-008. Kubernetes T-005 can start. Yours: T-003, T-010.
Lesson for stacked PRs: after merging the base PR, check the stacked one targets `main` before merging it.

## 2026-11-29 · Claude · branch databases/shared-lab · PR #17
Done: T-006. Shared lab component in `shared/engine/lab.css` + `lab.js` (steps, where, Copy with select fallback, expected output, optional done ticks and `{{NAME}}` placeholders for Kubernetes), documented in `shared/COMPONENTS.md`. Lesson I.1's lab rebuilt with it, commands unchanged; I wrote the "You should see" lines from the lesson's own recorded run. CV screenshots unchanged. Branch is stacked on PR #15.
Next: T-007 (convert I.1), then T-008. Yours: T-003 (review I.1 and III.2, including the new lab), T-010.
Open questions: none.

## 2026-11-29 · Claude · branch databases/shared-hub · PR #15
Done: T-005. The hub is the shared shell with `assets/catalog.js` (42 lessons, modules 1–7, `storeKey: "dbcourse"`); old progress is imported once (`assets/migrate.js`). Shared engine: opt-in "Mark lesson complete" (`markComplete`), `href` for lessons that are still old pages, `quizBest` fallback on the map; documented in the engine header and `shared/COMPONENTS.md`. CV screenshots unchanged (only differences are ones `main` also shows between two runs).
Next: T-006 (shared lab component), then T-007, T-008, T-009. T-003 and T-010 are yours.
Open questions: T-010, which old hub features (search, engine filter, topics per lesson) to bring back.

## 2026-11-29 · Claude · branch repo/engine-decisions · PR #10
Decided with you: the course moves onto the shared engine before new lessons. Wrote the plan as T-001 (umbrella) with steps T-005 to T-008; the lab block becomes a shared component (T-006) that Kubernetes reuses. Fixed `AGENTS.md`: progress is saved under `dbcourse.progress.v1` (the import had said nothing is saved).
Next: T-003 (your review), then T-005.

## 2026-11-29 · Claude · branch databases/import
Done: imported the course unchanged from its Claude page (hub + lessons I.1 and III.2); added `AGENTS.md`, `PLAN.md` (42 lessons from the plan doc and the hub's catalogue), `TASKS.md`, `FEEDBACK.md`.
Next: T-003 (your review), T-002, then T-001 before building new lessons on the shared engine.
Open questions: none.
