# Databases for Backend Interviews: plan

## Goal
Prepare a backend engineer for database rounds up to Senior level. Rules and lesson structure: `AGENTS.md`. The original plan doc (with the typical interview questions for every lesson and the sources they came from) is the Claude doc "Databases for Senior Backend Interviews — Course Plan": https://claude.ai/artifact/J73MgzT5fYVjQSz1zj7hjZ

## Status
Lesson ids on the shared engine: Part I–VII = module 1–7, so I.1 is `m01-l01` and III.2 is `m03-l02`.

Statuses: `planned` → `draft` → `review` → `done`; `rework` = published but must be rewritten.

**Totals:** 42 lessons in 7 parts. 5 published and approved (`done`), 13 waiting for review (`review`), 24 planned.

Suggested pace: 3–4 lessons a week, about 3 months. For a short runway: Parts II, III and VI first, then the NoSQL module for the engine named in the job description.

### Part I. Foundations

How one database stores and protects data, and how to pick a data model on purpose.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| I.1 | How a database stores and protects data | done | `m01-l01`; migrated to shared lesson files in T-007; browser-verified 2026-12-13 |
| I.2 | B-tree vs LSM-tree storage engines | done | `m01-l02`; first lesson built on the shared engine from the start; numbers recorded on PostgreSQL 16.16, MySQL 8.4.13 and Cassandra 5.0.9 (2026-12-19); browser-checked at 390 and 1280 px, light and dark; approved by Dmitrii in chat 2026-12-19 (T-011) |
| I.3 | Data modeling for backend systems | done | `m01-l03`; numbers recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-19); four-part Docker lab run as written; browser-checked at 390 and 1280 px, light and dark; approved by Dmitrii in chat 2026-12-19 (T-012) |
| I.4 | SQL vs NoSQL: choosing on purpose | review | `m01-l04`; numbers recorded on PostgreSQL 18.7, MongoDB 8.0.40, Cassandra 5.0.9 and Redis 8.12.2 (2026-12-19); four-part Docker lab run as written; browser-checked at 390 and 1280 px, light and dark |

### Part II. Indexes and query performance

Index structures, the planner, and a repeatable way to fix slow queries.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| II.1 | Index structures | review | `m02-l01`; numbers recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-19); seven-part Docker lab run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| II.2 | Designing indexes | review | `m02-l02`; numbers recorded on PostgreSQL 18.7 (17.12 for the skip-scan comparison) and MySQL 8.4.13 (2026-12-19); seven-part Docker lab run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| II.3 | How the planner chooses a plan | review | `m02-l03`; numbers recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-19); nine-part Docker lab run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| II.4 | Query performance troubleshooting playbook | review | `m02-l04`; numbers recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-19), from pgbench workloads, a Python client for N+1 and wait-event sampling; nine-part Docker lab run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |

### Part III. Transactions and concurrency

ACID with mechanisms, isolation levels, MVCC, locks and the races they prevent.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| III.1 | ACID, letter by letter | done | `m03-l01`; numbers and transcripts recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-20); five-part Docker lab run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark; approved by Dmitrii in chat 2026-12-20 (T-021) |
| III.2 | Isolation levels and anomalies | done | `m03-l02`; migrated to shared lesson files in T-008; browser-verified 2026-12-13 |
| III.3 | MVCC in PostgreSQL and InnoDB | review | `m03-l03`; numbers recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-20), including a transaction-id wraparound stop reproduced with `pg_resetwal`; five-part Docker lab run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| III.4 | Locks and deadlocks | review | `m03-l04`; behaviour and numbers recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-20); five-part Docker lab (49 steps) run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| III.5 | Concurrency bugs in application code | review | `m03-l05`; numbers and transcripts recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-20); five-part Docker lab (55 steps) run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |

### Part IV. Running and scaling relational databases

Tune, pool, replicate, partition, and only then shard. Plus migrations and recovery.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| IV.1 | Replication | review | `m04-l01`; numbers and transcripts recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-20), commit latency through a delaying TCP proxy at four round trips; five-part Docker lab (38 steps) run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| IV.2 | Connections and pooling | review | `m04-l02`; numbers and transcripts recorded on PostgreSQL 18.7, PgBouncer 1.26.2 and MySQL 8.4.13 (2026-12-20), database pinned to 2 cores and clients to the other 2; five-part Docker lab (21 steps) run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| IV.3 | Partitioning a large table | review | `m04-l03`; numbers and transcripts recorded on PostgreSQL 18.7 and MySQL 8.4.13 (2026-12-20), main data set 20 million events as a plain table and as 122 day partitions; six-part Docker lab (33 steps) run twice as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| IV.4 | Sharding | review | `m04-l04`; numbers and transcripts recorded on Citus 15.0.0 / PostgreSQL 18.7 and plain PostgreSQL 18.7 (2026-12-20): 100,000 customers, 2 million orders, 4 million items in 32 shards on a coordinator and two workers (a third added under load); six-part Docker lab (24 steps) run twice as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| IV.5 | Zero-downtime schema migrations | review | `m04-l05`; numbers and transcripts recorded on PostgreSQL 18.7, MySQL 8.4.13 and pt-online-schema-change 3.7 (2026-12-20): 30 ALTER forms on 10 million rows in each engine, index builds and backfills under pgbench write load, MySQL COPY vs pt-online-schema-change under 1,000 updates a second; six-part Docker lab (32 steps) run as written on fresh containers; browser-checked at 390 and 1280 px, light and dark |
| IV.6 | Backup, restore and disaster recovery | planned |  |
| IV.7 | PostgreSQL vs MySQL: the comparison round | planned |  |

### Part V. NoSQL engines

Key-value, document, wide-column and search: architecture, modeling, durability, patterns.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| V.1 | Redis architecture and data structures | planned |  |
| V.2 | Caching patterns | planned |  |
| V.3 | Redis persistence, replication and cluster | planned |  |
| V.4 | Atomicity and coordination patterns | planned |  |
| V.5 | Document modeling | planned |  |
| V.6 | MongoDB indexes and query execution | planned |  |
| V.7 | Replica sets and consistency | planned |  |
| V.8 | MongoDB sharding and transactions | planned |  |
| V.9 | Cassandra architecture | planned |  |
| V.10 | Write and read paths | planned |  |
| V.11 | Tunable consistency | planned |  |
| V.12 | Query-first modeling and DynamoDB comparison | planned |  |
| V.13 | Search next to the primary database | planned |  |

### Part VI. Distributed data and system design

Turn engine knowledge into Senior-level design arguments.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| VI.1 | CAP and PACELC without the clichés | planned |  |
| VI.2 | Consistency models | planned |  |
| VI.3 | Consensus and leader election | planned |  |
| VI.4 | Distributed transactions and messaging | planned |  |
| VI.5 | Choosing and combining databases | planned |  |

### Part VII. Interview practice

Rehearse the four formats a database topic takes in a real loop.

| Id | Lesson | Status | Notes |
|---|---|---|---|
| VII.1 | Rapid-fire fundamentals round | planned |  |
| VII.2 | Debugging scenarios | planned |  |
| VII.3 | Design capstones | planned |  |
| VII.4 | Production stories | planned |  |

## Decisions

- Course and plan in English. Only major SQL and NoSQL systems; no query-syntax lessons.
- Every lesson includes images and interactive parts; one hub page lists every lesson, with unbuilt ones shown as unavailable.
- Elasticsearch added to the scope as one lesson (V.13), focused on running it next to a primary database.
- 2026-11-29: course moved from its Claude page into this repo, unchanged.
- 2026-11-29: **the course moves onto the shared engine before any new lesson is built.** Reason: only 2 of 42 lessons exist, so the move is cheap now and every later lesson gets the shared quiz, flashcards, slides and saved progress for free. Plan: T-001 in `TASKS.md`. The lab block (copyable commands) becomes a shared component, because Kubernetes needs it too.
- 2026-11-29: hub moved onto the shared engine (T-005). Module priorities from the parts' interview weight: II, III, VI Core; I, IV, V Important; VII Practice. Planning estimate of about 1 hour per lesson (42 h). Progress saved by the old engine is imported once per browser; the old key is kept.
- 2026-11-29: labs use the shared lab component (T-006): numbered steps, where to run each, Copy button, "You should see". Lesson I.1's lab was rebuilt with it (same commands, split into 6 steps).

- 2026-12-03: I.1 converted to the shared engine; its recorded traces, lab, quiz order and existing content are preserved. Review status unchanged; browser verification remains outstanding.

- 2026-12-08: III.2 converted to shared lesson files, including recorded simulator, matrix, practice and two-terminal lab. Review status unchanged; browser verification remains outstanding.

- 2026-12-13: I.1 and III.2 verified in a real browser (T-007, T-008, T-004): 390 and 1280 px, light and dark, every widget, quiz key, flip card, model answer, Copy button, slide and saved-progress path. The move onto the shared engine is complete; T-009 (deleting the old engine) waits on T-010.
- 2026-12-13: wide diagrams (drawn 760 units wide) keep a 680 px minimum width below 760 px screens and scroll sideways in their own box (`.diagram-scroll`), so their labels stay about 10–11 px on a phone instead of 5–7 px. Same approach as CV lesson 3.1.
- 2026-12-19: I.2 built next, in plan order (Part I before the Senior-weighted parts). Its lab uses Cassandra 5.0 as the LSM engine, since Cassandra is the course's LSM database (Part V); RocksDB-based engines get one sentence. Lesson-scoped styles use the class `lsm-lesson` in `assets/databases.css`, like `wal-lesson` and `iso-lesson`.
- 2026-12-19: I.3 built next, in plan order. Its lab uses PostgreSQL 18 (not 16, as in I.1 and I.2) because 18 generates UUIDv7 natively (`uuidv7()`); everything else in the lab behaves the same on 16. MySQL 8.4 numbers in I.3 (random vs ordered keys) were recorded but are not part of the lab. Lesson-scoped styles use the class `dm-lesson`.
- 2026-12-19: I.4 built next, in plan order, as the first of five lessons Dmitrii asked for in one go (each by a fresh agent). Its lab runs all four course engines side by side (PostgreSQL 18, MongoDB 8.0, Cassandra 5.0, Redis 8) so every claim in the comparison is shown, not asserted; Elasticsearch and DynamoDB are covered from their documentation only. Lesson-scoped styles use the class `sn-lesson`. Quiz options are given in the order shown (the engine does not shuffle), so the correct answers are spread over positions; T-014 does the same for I.2 and I.3.
- 2026-12-19: II.1 built next, in plan order, as the second of the five lessons Dmitrii asked for. It covers index structures only (heap vs clustered, access paths, index-only scans and the visibility map, B-tree, hash, GIN, GiST, BRIN, write cost); composite, partial and covering index design stays in II.2 and the planner's cost model in II.3. Its lab uses 5 million orders in PostgreSQL 18 (seeded with `setseed`, autovacuum off on that table so the visibility-map steps start from a never-vacuumed table) and 1 million rows in MySQL 8.4. Lesson-scoped styles use the class `ix-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-19: II.2 built next, in plan order, as the third of the five lessons Dmitrii asked for. It covers index design only: composite column order (equality, sort, range), the leftmost-prefix rule and PostgreSQL 18 / MySQL skip scan, selectivity vs column order, covering (`INCLUDE` vs key columns), partial and expression indexes, the LIMIT trap and generic plans, HOT updates and fillfactor. Insert cost per index stays in II.1; cost estimates and statistics in II.3. Its lab uses 2 million orders in PostgreSQL 18 where pending orders exist only in the newest 1% (so a date-first index meets them last) and 1 million in MySQL 8.4; PostgreSQL 17 was used once, outside the lab, for the skip-scan comparison. Lesson-scoped styles use the class `dx-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-19: II.3 built next, in plan order, as the fourth of the five lessons Dmitrii asked for. It covers the planner only: cost model and constants (with LIMIT costing, which explains II.2's LIMIT trap), statistics and ANALYZE (sample size, autovacuum threshold, how selectivity is computed from `pg_stats`), the causes of bad estimates (stale, correlated columns, expressions, skew, generic plans) and extended statistics, the seq-scan-vs-index crossover from the planner's side and `random_page_cost`, reading `EXPLAIN (ANALYZE, BUFFERS)` (loops, per-loop averages, PostgreSQL 18's default BUFFERS), join algorithms, why an index is ignored, and the MySQL optimizer (index dives, histograms, `EXPLAIN ANALYZE`). The step-by-step troubleshooting workflow (`pg_stat_statements`, `auto_explain` setup, locks and waits) stays in II.4. Its lab reuses II.2's 2 million orders (same seed) plus 200,000 customers whose city determines the country, and runs with parallel query off so plans stay readable. Lesson-scoped styles use the class `pl-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-19: II.4 built next, in plan order, as the last of the five lessons Dmitrii asked for. It is the workflow, not another mechanism: five steps (scope, find the query by total time, find where its time goes, read the real plan, fix the smallest thing and verify), with `pg_stat_statements`, the slow query log, `auto_explain`, `pg_stat_activity` wait events and `pg_blocking_pids`, N+1 queries, OFFSET vs keyset pagination, plan regressions after a data load and the fix ladder; MySQL's slow log, digest table and `sys.innodb_lock_waits` as the comparison. Planner mechanics stay in II.3 and lock internals in III.4 (linked, not repeated). Its lab starts PostgreSQL 18 with `pg_stat_statements` and `auto_explain` preloaded, reuses II.3's 2 million orders (same seed) and drives them with pgbench; the data-load scenario is a new customer with 150,000 orders, below the autoanalyze threshold, so it differs from II.3's imported-status example. N+1 over a network was measured with a Python client through a small delaying proxy (outside the lab; netem was not available). Lesson-scoped styles use the class `tp-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: When a published quiz is reordered, each moved question gets a new id (suffix `-r`). The shared engine saves answers as option indexes and drops answers whose question id no longer exists, so a renamed question starts unanswered instead of showing an old answer against a different option. Used for T-014 (I.2, I.3).
- 2026-12-20: III.1 built next, in plan order (III.2 was already done). It answers "Explain ACID" at Senior depth: each letter's promise, mechanism in PostgreSQL and InnoDB, and limit. Atomicity gets the most room (abort as a status change vs undo, rollback cost by size, statement- vs transaction-level error handling, savepoints, DDL); C is declared constraints vs application rules (per-row uniqueness, deferred constraints, partial and expression unique indexes, EXCLUDE, MySQL CHECK history and sql_mode); I is short and links to III.2, III.3 and III.4; D summarizes I.1 and adds the ambiguous commit (`pg_xact_status`, idempotency keys), reproduced with a synchronous standby that never answers. Its lab uses PostgreSQL 18 and MySQL 8.4 side by side. Lesson-scoped styles use the class `ac-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: III.3 built next, in plan order, as the first of the remaining lessons Dmitrii asked for (one fresh agent each). It answers the plan's three questions (how MVCC works, whether VACUUM returns space, why a long transaction is dangerous) plus wraparound: tuple versions with `xmin`/`xmax`/`ctid` read with pageinspect, snapshots as `xmin:xmax:xip`, hint bits, the xmin horizon, what VACUUM does and when it truncates, VACUUM FULL vs pg_repack, bloat, autovacuum thresholds (with PostgreSQL 18's `autovacuum_vacuum_max_threshold`), freezing and the wraparound limits, InnoDB's hidden columns, undo, read views, purge and history list, and long transactions on both engines with what holds the horizon. Isolation anomalies stay in III.2, row locks in III.4, rollback cost in III.1 (linked). Recorded finding used in the lesson: an idle Read Committed transaction that only read holds nothing back in PostgreSQL, one that wrote holds the horizon by its xid, and in InnoDB neither holds purge (only read views do). Part E of the lab moves a throwaway server's next xid near the limit with `pg_resetwal` to show the warning and the write stop. Lesson-scoped styles use the class `mv-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: III.4 built next, in plan order, as the second of the remaining lessons Dmitrii asked for (one fresh agent each). It covers the plan's list (row and table lock modes, SELECT FOR UPDATE / SKIP LOCKED job queues, gap and next-key locks, deadlock detection and prevention by lock ordering, advisory locks, optimistic vs pessimistic locking) plus the DDL lock queue (`lock_timeout`, MySQL metadata locks), PostgreSQL's four row lock modes and foreign keys, row locks stored in the tuple header (WAL cost, multixacts), the no-index UPDATE that locks a whole InnoDB table, and the check-then-insert gap-lock deadlock. Application-level races (check-then-act, double submit, idempotency) stay in III.5; finding a blocker with wait events stays in II.4 (linked). Recorded finding used in the lesson: PostgreSQL checks for a deadlock once per wait, `deadlock_timeout` after the wait began, so the victim is the first backend whose check runs after the cycle closed (the first waiter when the cycle closed within that second, the one that closed it otherwise). Lesson-scoped styles use the class `lk-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: III.5 built next, in plan order, as the third of the remaining lessons Dmitrii asked for (one fresh agent each). It covers the plan's list (lost counter updates, overselling and double booking, check-then-insert races and upserts, idempotency keys, retrying whole transactions, deadlock vs serialization failure) organised around one idea: read, decide, write, and the fix that moves the decision into the write. Database-side locking stays in III.4 and anomalies in III.2 (linked). Recorded findings used in the lesson: a waiting conditional UPDATE re-checks its WHERE at PostgreSQL Read Committed, fails with 40001 at Repeatable Read, and re-checks on the latest row in MySQL at any level; both ON CONFLICT forms raise 40001 at Repeatable Read when the conflicting row was committed after the snapshot; concurrent MERGE fails with 23505; after MySQL error 1062 a plain SELECT in the same Repeatable Read transaction returns nothing. The idempotency widget is a Python simulation with a fake 30 ms card provider and says so. Lesson-scoped styles use the class `cb-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: IV.2 built next, in plan order, as the fifth of the remaining lessons Dmitrii asked for (one fresh agent each). It covers the plan's list (process per connection vs threads, why max_connections is not a scaling knob, PgBouncer session / transaction / statement modes and what transaction mode breaks, sizing app-side pools) plus what a login costs (PostgreSQL 18's `log_connections = 'setup_durations'`), memory per connection (private memory, not RSS; page tables and huge pages), idle vs active connections (PostgreSQL 14's snapshot work), Little's law and an Erlang C calculator, holding a connection during a slow call, pool timeouts, read/write routing (`target_session_attrs`, two pools) and what a restart does behind a pooler, and MySQL's thread cache, thread pool editions and ProxySQL. Replication itself stays in IV.1, retries and idempotency in III.5 (linked). PgBouncer comes from the community image `edoburu/pgbouncer` pinned to `v1.26.2-p0` (the project publishes no image). Recorded findings used in the lesson: PgBouncer 1.26 keeps `search_path` per client on PostgreSQL 18 (the server reports it), but a plain `SET statement_timeout` leaks to the next client on that server; through PgBouncer, 7 to 11 of 20 clients lost their connection in a 0.3 s restart against 20 of 20 directly. Lesson-scoped styles use the class `cp-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: IV.3 built next, in plan order, as the sixth of the remaining lessons Dmitrii asked for (one fresh agent each). It covers the plan's list (range, list and hash partitioning; pruning; retention by dropping partitions instead of DELETE; when partitioning does not help) plus the three moments of pruning (planning, executor start-up, execution) and what defeats it, the locks of partition DDL and the queue behind them (`DETACH ... CONCURRENTLY`, create-and-`ATTACH`, `TRUNCATE`, `lock_timeout`), creating partitions ahead and the default partition trap, `ATTACH` with a matching CHECK constraint, unique keys that must include the partition key, indexes on partitioned tables, autovacuum never analyzing the parent, what many partitions cost (planning, locks, generic plans, backend memory, inserts), converting an existing table, and MySQL's rules. Sharding stays in IV.4, online DDL in general in IV.5, VACUUM and bloat in III.3 (linked). Recorded findings used in the lesson: in PostgreSQL 18, `DROP TABLE` on a partition, plain `DETACH` and `CREATE TABLE ... PARTITION OF` all take ACCESS EXCLUSIVE on the parent and queue later readers of other partitions, while `ATTACH`, `DETACH ... CONCURRENTLY` and `TRUNCATE` of the partition don't; a generic plan still locks every partition before start-up pruning (85 ms per one-row lookup at 4,000 partitions vs 0.05 ms custom); a DO block creating partitions fails with out of shared memory after 3,641 partitions on default settings. Lesson-scoped styles use the class `pt-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: IV.4 built next, in plan order, as the seventh of the remaining lessons Dmitrii asked for (one fresh agent each). It covers the plan's list (when not to shard, shard key choice and hot shards, range vs hash vs directory routing, consistent hashing, cross-shard queries, joins and transactions, resharding without downtime, Citus and Vitess as reference designs) plus colocated and reference tables, fixed logical shards vs consistent hashing, unique keys and ids, two-phase commit and its in-doubt window, no global snapshot across shards, and isolating a whale tenant. Partitioning stays in IV.3, MongoDB sharding in V.8, sagas and the outbox in VI.4 (linked). The lab and all recorded numbers use Citus (the `citusdata/citus:15.0` image, PostgreSQL 18.7) because it shows real routing, rebalancing and 2PC on PostgreSQL; Vitess is covered from its documentation only (no MySQL lab), since a Vitess cluster needs several components beyond a short lab. Recorded findings used in the lesson: shard moves need `wal_level = logical` on every node; Citus doesn't pass `lock_timeout` set on the coordinator to the workers (`citus.propagate_set_commands = none`), so an update blocked by an in-doubt prepared transaction waited more than 60 s, while `statement_timeout` cancelled it; the coordinator's recovery committed in-doubt prepared transactions within seconds of a crash restart; the non-blocking tenant isolation needed the `citus` output plugin allowed and then stopped on a replication conflict, so the lab uses `shard_transfer_mode => 'block_writes'`. Lesson-scoped styles use the class `sh-lesson`. Quiz correct answers are spread over positions in the data itself.
- 2026-12-20: IV.5 built next, in plan order, as the eighth of the remaining lessons Dmitrii asked for (one fresh agent each). It covers the plan's list (which DDL takes heavy locks, the lock queue behind a slow or waiting ALTER, expand and contract, concurrent index builds, batched backfills, MySQL metadata locks and online DDL tools) plus catalog-only vs scan vs rewrite for 30 PostgreSQL forms and 12 MySQL forms, lock timeouts with retries, NOT VALID + VALIDATE for CHECK, foreign keys and PostgreSQL 18's NOT NULL, unique and primary keys from concurrently built indexes, failed concurrent builds (invalid indexes), an online int-to-bigint primary key change, MySQL's INSTANT / INPLACE / COPY and the 64-row-version limit, replica lag from long MySQL ALTERs, and pt-online-schema-change vs gh-ost. The lock conflict matrix and the measured lock-queue outage stay in III.4 (linked, not repeated); pg_repack and VACUUM FULL in III.3. pt-online-schema-change comes from the official `percona/percona-toolkit:3.7` image; gh-ost is covered from its documentation only (its release binaries weren't reachable from the recording machine). Recorded findings used in the lesson: `timestamptz` to `timestamp` skips the rewrite only in a UTC session; a `lock_timeout` in the migration session cancels `CREATE INDEX CONCURRENTLY` in its wait for old snapshots and leaves an invalid index that is already maintained by writes; one backfill `UPDATE` stopped all application writes for 43.9 s while batches of 10,000 took the same time without stopping them; after 64 instant column changes MySQL refuses `ALGORITHM=INSTANT` (error 4092) and a plain ALTER silently rebuilds; pt-online-schema-change needs `s=1` (TLS) for a first remote login with MySQL 8.4's default password plugin. Lesson-scoped styles use the class `zd-lesson`. Quiz correct answers are spread over positions in the data itself.
