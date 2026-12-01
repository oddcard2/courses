# Databases for Backend Interviews: course rules

Read the repo rules in `/AGENTS.md` first. These rules add to them and win where they differ.

## The course

- **Goal:** prepare a backend engineer for database interview rounds up to Senior level: explain *why* databases behave as they do, connect it to production behavior, and argue a design under constraints.
- **Audience:** backend engineers who already write SQL and use at least one NoSQL store.
- **Shape:** 42 lessons in 7 parts, ordered from one node to many: storage → indexes → transactions → running and scaling relational DBs → NoSQL engines → distributed data and system design → interview practice. Parts II, III and VI carry the most weight in Senior loops. `PLAN.md` has the full list.
- **In scope:** PostgreSQL (primary engine), MySQL/InnoDB (comparison point), Redis, MongoDB, Cassandra (with a DynamoDB comparison inside that module), Elasticsearch (search next to a primary database), plus transactions, replication, sharding, consistency, caching and distributed transactions.
- **Out of scope:** query syntax lessons (queries appear only as illustrations, without explanation); niche engines (graph, time-series, vector, columnar warehouses, NewSQL) get at most one sentence where they are the right answer; DBA-only work such as OS tuning and hardware sizing.
- **Language:** English.

## Depth tiers

Every lesson serves three interview levels, and says which is which:
- **Middle:** define the mechanism and its main trade-off.
- **Senior:** connect it to production behavior (latency, locks, failover, bloat) and pick a solution under constraints.
- **Senior+ (stretch):** edge cases, failure modes, and how to verify the claim on a live system.

## Lesson structure

Every lesson follows the same skeleton:
1. **Interview hook:** 2–3 real questions the lesson answers.
2. **Theory in depth:** mechanism, diagrams, analogies, related or alternative approaches.
3. **"Under the hood" lab:** a small experiment the student can run in Docker (two sessions, `EXPLAIN`, a failover) to see the behavior. Build it with the shared lab steps (`shared/COMPONENTS.md` → "Lab"): one step per place, with "where" and "You should see".
4. **Trade-offs and production signals:** what breaks, how you notice it, how you fix it.
5. **Interview drill:** flip cards, a quiz, and 3–5 open questions with model answers at Middle and Senior depth.
6. **Common wrong answers:** what weak candidates say and why it fails.

Lessons must include images (inline SVG diagrams) and interactive parts. Each lesson also adds its questions to the shared question bank (Part VII), tagged by part, engine and level.

## How this course is built (moving onto the shared engine)

The hub is on the shared engine (T-005 done); the two published lessons are still old pages until T-007 and T-008 convert them.
- `index.html` is the shared shell (see `/shared/COMPONENTS.md`). `assets/catalog.js` is the single list of modules and lessons: Parts I–VII are modules 1–7, lesson ids are `m01-l01` style (III.2 → `m03-l02`). `storeKey: "dbcourse"` (never change it), `markComplete: true`.
- `assets/databases.css` holds this course's styles on top of the engine; new lesson widgets go there. `index.html` also loads the shared lab component (`lab.css`, `lab.js`).
- New lessons are two files, `lessons/<id>.html` + `lessons/<id>.js`, in the shared format. Don't build new lessons until T-006 to T-008 are done.
- **Old pages still in use:** `lessons/01-01-storage-and-wal.html` (m01-l01) and `lessons/03-02-isolation-levels.html` (m03-l02). The catalog links them with `href`. They load `assets/course-data.js`, `assets/course.js` and `assets/course.css`, the old engine (I.1 also loads the shared `lab.css` and `lab.js` for its lab); keep those files until both lessons are converted, then delete them (and drop `href` from the catalog).
- **Saved progress:** the old engine saved everything under `dbcourse.progress.v1` (`{ "I.1": { completed, quizBest } }`). `assets/migrate.js` copies it once per browser into the shared store (`dbcourse-m01-l01:done`, `…:quizBest`) and leaves the old key alone. Until the old pages go, `assets/course.js` mirrors their "Mark complete" and best score into the shared store, so the map stays in step.
