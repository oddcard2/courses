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
3. **"Under the hood" lab:** a small experiment the student can run in Docker (two sessions, `EXPLAIN`, a failover) to see the behavior.
4. **Trade-offs and production signals:** what breaks, how you notice it, how you fix it.
5. **Interview drill:** flip cards, a quiz, and 3–5 open questions with model answers at Middle and Senior depth.
6. **Common wrong answers:** what weak candidates say and why it fails.

Lessons must include images (inline SVG diagrams) and interactive parts. Each lesson also adds its questions to the shared question bank (Part VII), tagged by part, engine and level.

## How this course is built (not yet on the shared engine)

This course came from a Claude page and still uses its own engine:
- `index.html` is the hub. `assets/course-data.js` (`window.COURSE`) is the single list of parts and lessons; `status: "available"` with an `href` makes a lesson clickable, everything else shows as coming soon.
- Each lesson is one self-contained HTML page in `lessons/`, named `<part>-<lesson>-<slug>.html` (e.g. `03-02-isolation-levels.html`), and loads `../assets/course-data.js` and `../assets/course.js` for navigation.
- `assets/course.css` holds the shared hub styles; each lesson carries its own styles. Match lesson I.1 (`01-01-storage-and-wal.html`) for look and components.
- Progress ("lesson complete" flags and best quiz scores) is saved in the browser under the key `dbcourse.progress.v1`. Never change it without migrating it (see T-005).
- **This course is moving onto the shared engine** (decision 2026-11-29, plan in `TASKS.md` T-001). Don't build new lessons until the move is done.
