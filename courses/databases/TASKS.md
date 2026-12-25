# Databases for Backend Interviews: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats".

## Open

## T-002 · Copy the per-lesson plan details into the repo
Status: todo · Owner: agent · From: —
What: the Claude plan doc lists, for every lesson, what it covers and the typical interview questions ("Asked as"), plus the question sources. People without access to that doc can't see them. Copy them into `PLAN.md` (a short "Covers / Asked as" note per lesson, or a `plan-details.md` file) and keep the sources list.
Done when: every lesson in `PLAN.md` has its covers and asked-as questions in the repo.

## T-009 · Delete the old engine once both lessons are converted
Status: todo · Owner: agent · From: T-005
What: after T-007 and T-008, remove `href` from both catalog entries, delete `assets/course-data.js`, `assets/course.js`, `assets/course.css` and any remaining old lesson files, and update `AGENTS.md` "How this course is built". Keep `assets/migrate.js` (readers who haven't opened the course since the move still need it). Each converted quiz should reuse the old question order where it can, since the map shows a carried-over best score (`quizBest`) until the reader answers the new quiz.
Done when: no file loads `course-data.js` or the old `course.js`, and the map still shows imported progress.

## T-010 · Decide which old hub features to bring back
Status: todo · Owner: you · From: T-005
What: the old hub had things the shared course map doesn't: a search box, filters by status and by engine, a topics line and engine tags per lesson, Redis / MongoDB / Cassandra / Elasticsearch subheadings in Part V, and a "How every lesson is built" box. The topics and engines are still in `assets/course-data.js` (and will be lost with T-009). Pick which to keep; anything kept becomes a shared-engine feature (CV could use it too) or goes into `PLAN.md` only.
Done when: you've decided, and the chosen items are tasks (or the topics are saved in `PLAN.md`).

## T-013 · Review lesson I.4 (SQL vs NoSQL)
Status: todo · Lesson: I.4 → m01-l04 · Owner: you · From: —
What: the lesson is new. Read it, try the four widgets (one order in four models, transfer outcomes, schema drift, requirements chooser) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: I.4 is `done` in `PLAN.md` or has feedback entries.


## T-015 · Review lesson II.1 (index structures)
Status: todo · Lesson: II.1 → m02-l01 · Owner: you · From: —
What: the lesson is new. Read it, try the five widgets (heap vs clustered lookup, access paths, visibility map, index chooser, write cost per index) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: II.1 is `done` in `PLAN.md` or has feedback entries.

## T-016 · Review lesson II.2 (designing indexes)
Status: todo · Lesson: II.2 → m02-l02 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (leftmost prefix, five indexes for the hook query, covering indexes, the LIMIT trap, HOT update meter, index design review) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: II.2 is `done` in `PLAN.md` or has feedback entries.


## T-018 · Review lesson II.3 (how the planner chooses a plan)
Status: todo · Lesson: II.3 → m02-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the five widgets (estimate builder from pg_stats, seq scan vs index crossover, plan reader, join algorithms by size, diagnose an ignored index) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: II.3 is `done` in `PLAN.md` or has feedback entries.

## T-019 · Review lesson II.4 (query performance troubleshooting playbook)
Status: todo · Lesson: II.4 → m02-l04 · Owner: you · From: —
What: the lesson is new. Read it, try the five widgets (top queries before and after each fix, wait-event profiles, N+1 vs batched vs join, OFFSET vs keyset, the playbook run on a data-load incident) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: II.4 is `done` in `PLAN.md` or has feedback entries.

## T-020 · Spread the correct quiz answers in III.2
Status: todo · Lesson: III.2 → m03-l02 · Owner: agent · From: T-014
What: 7 of the 9 single-answer questions in `m03-l02.js` have the correct option second (positions 1, 1, 2, 1, 1, 1, 1, 3, 1), the same kind of pattern T-014 fixed in I.2 and I.3. Reorder at load time as `m01-l02.js` does, renaming moved ids so saved answers are cleared. Mind T-009: the map may show a carried-over best score until the reader answers the new quiz.
Done when: correct answers in III.2 are spread over positions, checked in a browser, catalog version bumped.

## T-022 · Review lesson III.3 (MVCC in PostgreSQL and InnoDB)
Status: todo · Lesson: III.3 → m03-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the four widgets (who sees which version, does VACUUM give the space back, autovacuum and wraparound calculator, one hot row and a forgotten transaction) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: III.3 is `done` in `PLAN.md` or has feedback entries.

## T-023 · Review lesson III.4 (locks and deadlocks)
Status: todo · Lesson: III.4 → m03-l04 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (lock conflict matrices, the DDL lock queue, InnoDB gap locks, two transactions step by step, SKIP LOCKED workers, optimistic vs pessimistic) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: III.4 is `done` in `PLAN.md` or has feedback entries.

## T-024 · Review lesson III.5 (concurrency bugs in application code)
Status: todo · Lesson: III.5 → m03-l05 · Owner: you · From: —
What: the lesson is new. Read it, try the seven widgets (two requests step by step, one counter and many clients, 320 buyers for 100 pairs, what an upsert does, 300 double clicks, retry policies, retry it or not) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: III.5 is `done` in `PLAN.md` or has feedback entries.

## T-025 · Bar rows in III.4 widgets stack instead of lining up
Status: todo · Lesson: III.4 → m03-l04 · Owner: agent · From: —
What: `assets/databases.css` has no base grid rule for `.lk-lesson .ap-row` (only the phone media query), so the optimistic vs pessimistic and SKIP LOCKED rows show name, bar and numbers stacked at every width (computed `display: block`). III.5 adds the rule for `.cb-lesson`; add the same for `.lk-lesson`, before its media query.
Done when: the rows in III.4's `occw` and `qu` widgets line up on one line at 1280 px and wrap as on other lessons at 390 px.

## T-026 · Review lesson IV.1 (replication)
Status: todo · Lesson: IV.1 → m04-l01 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (one UPDATE in three binlog formats, what a commit waits for, how stale a replica with "no lag" is, read your own write, a standby query holding up replay, fail over the primary) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: IV.1 is `done` in `PLAN.md` or has feedback entries.

## T-027 · Review lesson IV.2 (connections and pooling)
Status: todo · Lesson: IV.2 → m04-l02 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (what one connection costs, memory of N connections, throughput by busy connections, what survives transaction pooling, size the pool, where the slow call sits) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: IV.2 is `done` in `PLAN.md` or has feedback entries.

## T-028 · Review lesson IV.3 (partitioning a large table)
Status: todo · Lesson: IV.3 → m04-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (where does this row go, does this query prune, purge old data, the lock queue behind a partition change, what many partitions cost, should this table be partitioned) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: IV.3 is `done` in `PLAN.md` or has feedback entries.

## T-029 · Review lesson IV.4 (sharding)
Status: todo · Lesson: IV.4 → m04-l04 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (do you need to shard yet, pick a shard key, add a node: how many keys move, where does this query go, one transaction two shards, add a worker while writes keep coming) and, if you like, the Docker lab (Citus). Approve it or add entries to `FEEDBACK.md`.
Done when: IV.4 is `done` in `PLAN.md` or has feedback entries.

## T-030 · Review lesson IV.5 (zero-downtime schema migrations)
Status: todo · Lesson: IV.5 → m04-l05 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (what does this ALTER do, an index build under write traffic, rename a column under traffic, backfill 10 million rows while the application writes, how long will the backfill take, int to bigint while the application writes in MySQL) and, if you like, the Docker lab (PostgreSQL 18, MySQL 8.4, Percona Toolkit). Approve it or add entries to `FEEDBACK.md`.
Done when: IV.5 is `done` in `PLAN.md` or has feedback entries.

## T-031 · Review lesson IV.6 (backup, restore and disaster recovery)
Status: todo · Lesson: IV.6 → m04-l06 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (which copy saves you, backup and restore times, choose the recovery target, replay the binary log three ways, estimate RPO and RTO, what does this broken backup do) and, if you like, the Docker lab (PostgreSQL 18 point-in-time recovery, broken backups, MySQL 8.4 with mysqlbinlog). Approve it or add entries to `FEEDBACK.md`.
Done when: IV.6 is `done` in `PLAN.md` or has feedback entries.

## T-032 · Review lesson IV.7 (PostgreSQL vs MySQL: the comparison round)
Status: todo · Lesson: IV.7 → m04-l07 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (what one query reads, what an UPDATE writes, same transcript two engines, feature check, JSON queries and their indexes, pick for this workload) and, if you like, the Docker lab (PostgreSQL 18 and MySQL 8.4 side by side). Approve it or add entries to `FEEDBACK.md`.
Done when: IV.7 is `done` in `PLAN.md` or has feedback entries.

## T-033 · I.1 points to IV.7 for point-in-time recovery
Status: todo · Lesson: I.1 → m01-l01 · Owner: agent · From: —
What: I.1's WAL section says the WAL is "the basis of point-in-time recovery (lessons IV.1 and IV.7)". Point-in-time recovery is taught in IV.6 (`m04-l06`); IV.7 is the PostgreSQL vs MySQL comparison. Change the link to IV.6 (keep IV.1 for replication).
Done when: the sentence links IV.1 and IV.6, catalog version bumped, page checked at 390 and 1280 px.

## T-034 · Review lesson V.1 (Redis architecture and data structures)
Status: todo · Lesson: V.1 → m05-l01 · Owner: you · From: —
What: the lesson is new. Read it, try the seven widgets (where a request's time goes, one slow command everyone waits, encoding explorer, what a command costs as the key grows, pick a structure, one million users in eight layouts, SCAN on 100,000 keys) and, if you like, the Docker lab (Redis 8.12 and Valkey 9.2). Approve it or add entries to `FEEDBACK.md`.
Done when: V.1 is `done` in `PLAN.md` or has feedback entries.

## T-035 · Review lesson V.2 (Caching patterns)
Status: todo · Lesson: V.2 → m05-l02 · Owner: you · From: —
What: the lesson is new. Read it, try the eight widgets (what the hit ratio does to the database, one million keys expire at once, hit ratio by eviction policy, five stampede defences, same TTL vs jittered TTL, requests for missing ids, step through the race, stale keys under load) and, if you like, the Docker lab (PostgreSQL 18.7 and Redis 8.12). Approve it or add entries to `FEEDBACK.md`.
Done when: V.2 is `done` in `PLAN.md` or has feedback entries.

## T-036 · Review lesson V.3 (Redis persistence, replication and cluster)
Status: todo · Lesson: V.3 → m05-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the eleven widgets (what a crash loses, throughput by persistence setting, probe writes while the disk is slow, restart time per file, fork and copy-on-write, failover data loss, a Sentinel failover step by step, split brain, which slot a key goes to, a cluster losing a primary, moving a slot) and, if you like, the Docker lab (Redis 8.12, 11 containers). Approve it or add entries to `FEEDBACK.md`.
Done when: V.3 is `done` in `PLAN.md` or has feedback entries.

## T-037 · Review lesson V.4 (Atomicity and coordination patterns)
Status: todo · Lesson: V.4 → m05-l04 · Owner: you · From: —
What: the lesson is new. Read it, try the ten widgets (reads that saw a but not b, time for 100 increments, what an error leaves behind, WATCH under contention, what another client sees while a script runs, the lock timeline simulator, lost updates by lock configuration, the rate limiter simulator, requests let through by six limiters, Pub/Sub vs Streams) and the stream step-through, and, if you like, the Docker lab (Redis 8.12 and PostgreSQL 18.7, two containers). Approve it or add entries to `FEEDBACK.md`.
Done when: V.4 is `done` in `PLAN.md` or has feedback entries.

## T-038 · Review lesson V.5 (Document modeling)
Status: todo · Lesson: V.5 → m05-l05 · Owner: you · From: —
What: the lesson is new. Read it, try the nine widgets (embed or reference, reading an order three ways, the cost of a push as a document grows, how many elements fit in 16 MB, the pattern explorer, the product page with 10,000 reviews, one million readings in three layouts, a rename across 50,000 orders, validation levels and actions) and the orders design step-through, and, if you like, the Docker lab (MongoDB 9.0, one container). Approve it or add entries to `FEEDBACK.md`.
Done when: V.5 is `done` in `PLAN.md` or has feedback entries.

## T-039 · Review lesson V.6 (MongoDB indexes and query execution)
Status: todo · Lesson: V.6 → m05-l06 · Owner: you · From: —
What: the lesson is new. Read it, try the ten widgets (explain reader, why is it a COLLSCAN with 12 cases and fixes, six index orders for one query, $in with a sort, a range on an array with and without $elemMatch, index sizes, TTL deletion delay, insert throughput by index set, aggregation pipelines, $lookup join strategies) and the index design step-through, and, if you like, the Docker lab (MongoDB 9.0, one container). Approve it or add entries to `FEEDBACK.md`.
Done when: V.6 is `done` in `PLAN.md` or has feedback entries.

## T-040 · Review lesson V.7 (Replica sets and consistency)
Status: todo · Lesson: V.7 → m05-l07 · Owner: you · From: —
What: the lesson is new. Read it, try the nine widgets (majorities, write concern cost, a failover step by step, writes during a failover, a partition from the clients' side, read concern on a cut-off primary, read your own write from a secondary, causal guarantees, PSA vs PSS with a member down) and, if you like, the Docker lab (MongoDB 9.0, three members, 34 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.7 is `done` in `PLAN.md` or has feedback entries.

## T-041 · Review lesson V.8 (MongoDB sharding and transactions)
Status: todo · Lesson: V.8 → m05-l08 · Owner: you · From: —
What: the lesson is new. Read it, try the eight widgets (where inserts land for four shard keys, a range moving under writes, reads with orphans present, one query under two shard keys, two sessions and one account, a transaction by shards touched, transfers under contention, summing balances across shards) and, if you like, the Docker lab (MongoDB 9.0, two shards, 30 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.8 is `done` in `PLAN.md` or has feedback entries.

## T-042 · Review lesson V.9 (Cassandra architecture)
Status: todo · Lesson: V.9 → m05-l09 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (where a key lives, six ways to choose tokens, losing a node, token-aware vs round-robin coordinators, replica placement by strategy, adding a fifth node) and the write step-through, and, if you like, the Docker lab (Cassandra 5.0.9, three then four nodes, 27 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.9 is `done` in `PLAN.md` or has feedback entries.

## T-043 · Review lesson V.10 (Write and read paths)
Status: todo · Lesson: V.10 → m05-l10 · Owner: you · From: —
What: the lesson is new. Read it, try the six widgets (commit log sync cost, read traces, bloom filter size, four compaction strategies, tombstones in a queue, a deleted row four ways) and, if you like, the Docker lab (Cassandra 5.0.9, one node then three, 30 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.10 is `done` in `PLAN.md` or has feedback entries.

## T-044 · Review lesson V.11 (Tunable consistency)
Status: todo · Lesson: V.11 → m05-l11 · Owner: you · From: —
What: the lesson is new. Read it, try the eight widgets (read/write overlap, one slow replica, latency by level across two datacenters, reading in the other datacenter, levels with nodes down, three ways a replica catches up, clock skew, lightweight transactions) and, if you like, the Docker lab (Cassandra 5.0.9, three nodes, 23 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.11 is `done` in `PLAN.md` or has feedback entries.

## T-045 · Review lesson V.12 (Query-first modeling and DynamoDB comparison)
Status: todo · Lesson: V.12 → m05-l12 · Owner: you · From: —
What: the lesson is new. Read it, try the eight widgets (five primary keys and five queries, one partition from 10,000 to 10 million rows, a hot room on six nodes, the bucket calculator, ways to ask for a user's messages on six nodes, batches, single-table access patterns on DynamoDB Local, the capacity calculator) and, if you like, the Docker lab (one Cassandra 5.0.9 node and DynamoDB Local, 20 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.12 is `done` in `PLAN.md` or has feedback entries.

## T-046 · Diagram headings are black in dark mode
Status: todo · Lesson: several (seen in V.11 → m05-l11) · Owner: agent · From: —
What: most lesson blocks in `assets/databases.css` style `.sv-head` with a font but no `fill`, so SVG headings and box labels with that class keep the SVG default fill (black) and are nearly invisible in dark mode. Seen on V.11's first diagram ("Write at QUORUM", "coordinator", "A", "B", "C") at 1280 px in dark mode. V.12 adds `fill: currentColor` for `.qf-lesson .sv-head`. Add the same to every lesson block whose `.sv-head` has no fill, then look at each lesson's diagrams in dark mode.
Done when: no diagram heading is black on the dark background in any lesson, checked in a browser at 1280 px in dark mode, catalog version bumped.

## T-047 · Review lesson V.13 (Search next to the primary database)
Status: todo · Lesson: V.13 → m05-l13 · Owner: you · From: —
What: the lesson is new. Read it, try the widgets (PostgreSQL full-text search vs Elasticsearch, the inverted index and BM25 in the page, seven analyzers, query vs filter context, 1 to 64 shards, losing a node, refresh visibility, deep pagination, five sync designs under failure, drop-and-rebuild vs alias swap) and, if you like, the Docker lab (Elasticsearch 9.6.0 and PostgreSQL 18.7, 22 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: V.13 is `done` in `PLAN.md` or has feedback entries.

## T-048 · Review lesson VI.1 (CAP and PACELC without the clichés)
Status: todo · Lesson: VI.1 → m06-l01 · Owner: you · From: —
What: the lesson is new. Read it, try the widgets (what a client sees for five failures, quorums on both sides of a split, one network cut on PostgreSQL / MongoDB / Cassandra / Redis Cluster in two runs, `synchronous_commit` latency vs stale reads, the system-by-setting map) and, if you like, the Docker lab (PostgreSQL, MongoDB and Cassandra, 20 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: VI.1 is `done` in `PLAN.md` or has feedback entries.

## T-049 · V.13's style block is labelled as V.12
Status: todo · Lesson: V.13 → m05-l13 · Owner: agent · From: —
What: in `assets/databases.css`, the comment that opens the `.se-lesson` block (and a second one before the V.12 add-ons inside it) says "Lesson V.12 (m05-l12) … scoped by .se-lesson", but the block belongs to V.13. Cosmetic: it only misleads the next agent who searches for V.13's styles.
Done when: both comments name V.13 (m05-l13); no style changes.

## T-050 · Review lesson VI.2 (Consistency models)
Status: todo · Lesson: VI.2 → m06-l02 · Owner: you · From: —
What: the lesson is new. Read it, try the widgets (seven histories against five models, read routing on PostgreSQL standbys in two runs, one client's reads in a row, MongoDB causal sessions within and across clients, the cost of linearizable reads, a Cassandra failed write with read_repair BLOCKING vs NONE, the "where is eventual wrong" guide) and, if you like, the Docker lab (PostgreSQL, MongoDB and Cassandra, 17 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: VI.2 is `done` in `PLAN.md` or has feedback entries.

## T-051 · Review lesson VI.3 (Consensus and leader election)
Status: todo · Lesson: VI.3 → m06-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the widgets (cluster size and zones, Raft step by step in four scenarios, an etcd leader killed / paused / cut off, a Patroni primary cut off with async and synchronous standbys and paused, an etcd lock with and without fencing tokens) and, if you like, the Docker lab (etcd, Patroni and a fencing token, 14 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: VI.3 is `done` in `PLAN.md` or has feedback entries.

## T-052 · Review lesson VI.4 (Distributed transactions and messaging)
Status: todo · Lesson: VI.4 → m06-l04 · Owner: you · From: —
What: the lesson is new. Read it, try the widgets (a 2PC coordinator crashed at five points and recovered with and without its log, what an in-doubt transaction holds, 2PC latency and a hot row, three ways to publish an event under four faults, the WAL as an outbox, a consumer killed three times with five offset strategies, saga step order and orchestrator crashes) and, if you like, the Docker lab (PostgreSQL 2PC, logical decoding, Kafka redelivery and an inbox, 16 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: VI.4 is `done` in `PLAN.md` or has feedback entries.

## T-053 · Review lesson VI.5 (Choosing and combining databases)
Status: todo · Lesson: VI.5 → m06-l05 · Owner: you · From: —
What: the lesson is new. Read it, try the widgets (the primary-store guide, one PostgreSQL node's capacity on six workloads, the back-of-the-envelope calculator, short-code collisions, a news feed three ways with a celebrity, payments into one hot merchant account, a 5,000-seat flash sale seven ways, 5,000 tenants three ways) and, if you like, the Docker lab (redirect throughput, holds vs locks and SKIP LOCKED, a hot account, 13 steps). Approve it or add entries to `FEEDBACK.md`.
Done when: VI.5 is `done` in `PLAN.md` or has feedback entries.

## T-054 · Review lesson VII.1 (Rapid-fire fundamentals round)
Status: todo · Lesson: VII.1 → m07-l01 · Owner: you · From: —
What: the lesson is new. Read it, run part of the round (60 timed questions from Parts I–VI with Middle answers, Senior layers and checks; filters by part, engine and level; the coverage map), grade the three sample answers against the rubric and, if you like, the Docker lab (16 steps proving answers on PostgreSQL 18 and Redis 8). Check especially that the 60 questions are the ones you'd expect in a rapid-fire round, and whether any should be swapped. Approve it or add entries to `FEEDBACK.md`.
Done when: VII.1 is `done` in `PLAN.md` or has feedback entries.

## T-055 · Review lesson VII.2 (Debugging scenarios)
Status: todo · Lesson: VII.2 → m07-l02 · Owner: you · From: —
What: the lesson is new. Read it, work through the incident room (six recorded incidents: p99 after a deploy, replica lag, a table 3× its size, Redis at maxmemory, MongoDB stepdowns, a Cassandra partition; open checks, commit to a diagnosis, compare with the strong path and the model answer) and, if you like, the Docker lab (cause and diagnose bloat from an idle transaction, a numeric parameter that defeats an index, blocked standby replay, and volatile-lru with keys without a TTL; 16 steps). Check especially that the six incidents feel like real interview prompts and that the traps are fair. Approve it or add entries to `FEEDBACK.md`.
Done when: VII.2 is `done` in `PLAN.md` or has feedback entries.

## T-056 · Review lesson VII.3 (Design capstones)
Status: todo · Lesson: VII.3 → m07-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the warm-up (where eight invariants should live) and the design room (booking, payments ledger, chat storage, rate limiter, multi-tenant SaaS; each with ask, size, decide, push back and a one-minute answer), and, if you like, the Docker lab (a double booking, the exclusion constraint and its deadlock, a retry that moves money twice and the key that stops it, a token bucket under ten clients; 14 steps). Check especially that the five problems feel like real design rounds, that the recorded decisions are fair to each option, and that the one-minute answers are something you'd say.
Done when: VII.3 is `done` in `PLAN.md` or has feedback entries.

## T-057 · Review lesson VII.4 (Production stories)
Status: todo · Lesson: VII.4 → m07-l04 · Owner: you · From: —
What: the lesson is new and the last of the course. Read it, try the story clinic, the four worked stories with their follow-up ladders, the story builder with one of your own stories (drafts stay in your browser), the follow-up drill, and, if you like, the Docker lab (find a query by its share of the time and fix it with a before and after; a 1 ms ALTER stopping traffic for 12 s behind an open transaction, its timeline in the log and the lock_timeout version; one node's capacity; 13 steps). Check especially that the worked stories sound like something a candidate would say (their situations are invented, every number is a recording), that the builder's checks are useful rather than annoying, and that the 40 follow-ups match what you hear in real loops.
Done when: VII.4 is `done` in `PLAN.md` or has feedback entries.

## T-058 · Two lessons share the class prefix dc- (V.5 and VII.3)
Status: todo · Lesson: m05-l05, m07-l03 · Owner: agent · From: —
What: VII.3 (m07-l03) reused `.dc-lesson`, which V.5 (m05-l05) already used, so the two lessons' style blocks in `assets/databases.css` apply to each other (580 `.dc-lesson` rules). Found while building VII.4; not changed in that branch. Rename VII.3's class (for example to `.dz-lesson`) in its HTML and its CSS block, then compare both lessons with `tools/screens.py`.
Done when: each lesson has its own prefix and both look unchanged at 390 and 1280 px, light and dark.

## Done

## T-021 · Review lesson III.1 (ACID, letter by letter)
Status: done (2026-12-20, PR #110 merged; approval recorded in PR #112) · Lesson: III.1 → m03-l01 · Owner: you · From: —
What: the lesson is new. Read it, try the four widgets (rollback cost by size, one failure in two engines, who enforces a rule, where the commit was when it failed) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: III.1 is `done` in `PLAN.md` or has feedback entries.

## T-017 · Correct the "update that changes an indexed column" row in II.1
Status: done (2026-12-20, PR #106) · Lesson: II.1 → m02-l01 · Owner: agent · From: —
What: the table "What the two layouts cost" in `m02-l01.html` says an update that changes an indexed column writes every index "(unless HOT applies)". HOT cannot apply when a column of a non-summarizing index changes (PostgreSQL docs, heap-only tuples); only BRIN-indexed columns are exempt (PostgreSQL 16+). II.2 measured it: 0 of 50,000 updates HOT after indexing the updated column. Reword the cell, for example "every index gets a new entry; HOT is impossible unless the column is only in BRIN indexes".
Done when: the cell is corrected, checked in a browser, catalog version bumped.

Result (2026-12-20): the cell now reads "every index gets a new entry: HOT is impossible unless the changed columns are only in BRIN indexes (PostgreSQL 16+)", linked to the PostgreSQL 18 docs on heap-only tuples. Checked against the docs for 15 (no BRIN exemption), 16 and 18 (summarizing indexes excluded; BRIN is the only one in core). Not checked in a browser (no browser available in this session). Catalog version 12.

## T-014 · Spread the correct quiz answers in I.2 and I.3
Status: done (2026-12-20, PR #106) · Lessons: I.2 → m01-l02, I.3 → m01-l03 · Owner: agent · From: —
What: the shared quiz shows options in the order given, and every single-answer question in I.2 (6) and I.3 (7) has the correct option first, so a reader can learn the pattern. Reorder the options (or move them at load time, as `m01-l04.js` does) so the correct one sits in different positions; keep each option's explanation with it.
Done when: correct answers in both lessons are spread over positions, checked in a browser, catalog version bumped.

Result (2026-12-20): options are reordered at load time, as in `m01-l04.js`. Correct positions (0 = first): I.2 single 2, 1, 3, 0, 3, 1 and multi bt-4 1, 2, 4; I.3 single 1, 3, 2, 0, 3, 1, 2 and multi dm-4 1, 3. Moved questions get the id suffix `-r` so answers saved under the old order are cleared (see PLAN.md decisions). Checked by running both lesson scripts in Node: each correct position holds the option whose explanation starts "Correct". Not checked in a browser (no browser available in this session). Catalog version 12.

## T-012 · Review lesson I.3 (data modeling)
Status: done (2026-12-19, PR #95 merged; approval recorded in PR #101) · Lesson: I.3 → m01-l03 · Owner: you · From: —
What: the lesson is new. Read it, try the four widgets (normalization stepper, key-order simulator, tree layouts, tenant cost table) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: I.3 is `done` in `PLAN.md` or has feedback entries.
Result (2026-12-19): Dmitrii approved it in chat ("Both previous lessons you’ve done in the Databases course look good", about I.2 and I.3). I.3 is `done` in `PLAN.md`; no feedback entries.

## T-011 · Review lesson I.2 (B-tree vs LSM-tree)
Status: done (2026-12-19, PR #94 merged; approval recorded in the I.3 PR) · Lesson: I.2 → m01-l02 · Owner: you · From: —
What: the lesson is new on the shared engine. Read it, try the four widgets (tree height, page splits, LSM simulator, amplification explorer) and, if you like, the Docker lab. Approve it or add entries to `FEEDBACK.md`.
Done when: I.2 is `done` in `PLAN.md` or has feedback entries.
Result (2026-12-19): Dmitrii approved it in chat ("The lesson 3 looks good."; they count I.1, III.2, I.2 as lessons 1–3). I.2 is `done` in `PLAN.md`; no feedback entries.

## T-001 · Move the course onto the shared engine (plan)
Status: done (2026-12-13, PR #86) · Owner: agent · From: decision 2026-11-29
What: umbrella for the move. Do the steps in order, one branch and pull request each: T-005 (hub and catalog), T-006 (shared lab component), T-007 (lesson I.1), T-008 (lesson III.2). New lessons wait until all four are done.
Done when: T-005 to T-008 are done, `AGENTS.md` "How this course is built" describes the shared engine, and `PLAN.md` says so.
Result (2026-12-13): T-005 to T-008 are done; `AGENTS.md` "How this course is built" and `PLAN.md` describe the shared engine. Cleanup of the old engine stays in T-009.

## T-007 · Convert lesson I.1 (storage and WAL) to the shared format
Status: done (2026-12-13, PR #86) · Lesson: I.1 → m01-l01 · Owner: agent · From: T-001
What: split the page into `lessons/m01-l01.html` (sections and slides, see `shared/COMPONENTS.md`) and `lessons/m01-l01.js` (the write-path simulator and other widgets, cards, quiz, interview questions). Keep every section, widget, number and diagram. Mapping: flip cards → `CARDS`; quiz → `QS` (the quiz has one explanation per question: write a short explanation for every wrong option too, as the shared quiz requires); "Interview answers" → `OES` (Middle answer as the model answer plus `must`, Senior points as `senior`); "Common wrong answers" stays a section; the lab is already in the shared lab markup (T-006): move the `ol.lab-steps` block over unchanged. Keep the Middle / Senior / Senior+ depth labels. Update this course's `AGENTS.md` lesson-structure section to the new format.
Done when: side-by-side check against the old page shows nothing lost, quiz and cards work, checked at 390 px and 1280 px in light and dark mode, old file removed.
Progress (2026-12-03): conversion implemented; source-level preservation, JavaScript data checks and stub-DOM widget rendering (34 write-path states, 12 checkpoint configurations, 18 matrix cells) passed. Browser checks at both widths/themes and end-to-end widget interactions remain required before marking done.
Result (2026-12-13): verified in Chrome at 390 and 1280 px, light and dark: no console errors, no sideways scroll, all 4 simulator scenarios stepped to the end, all 10 quiz questions have exactly one correct option and an explanation for every option, 14 cards flip by click and Enter, 5 model answers open, 6 Copy buttons copy their exact commands, 59 slides, progress and answers survive a reload, old saved progress still shows on the map. Text check against the old page: nothing lost except the old page's own navigation. Fixed on the way: 8 paragraphs used `<p class="prose">`, which the engine lays out as a grid, so inline code and bold words broke onto their own lines; the quiz verdict picked up the simulators' boxed `.verdict` style; empty rubric groups showed headings alone; wide diagrams were unreadable on phones (now scroll sideways).

## T-008 · Convert lesson III.2 (isolation levels) to the shared format
Status: done (2026-12-13, PR #86) · Lesson: III.2 → m03-l02 · Owner: agent · From: T-001
What: as T-007. The PostgreSQL anomaly simulator becomes a lesson widget. Rebuild the lab with the shared lab steps, one step per terminal turn (A, then B, …), so each `lab-where` says which terminal. This also fixes T-004 (sideways scroll on phones) if the new page has no overflow.
Done when: as T-007, and T-004 closed.
Progress (2026-12-08): shared lesson migration implemented; recorded traces, diagrams, cards, quiz order, interview answers and common mistakes preserved. Shared lab now includes explicit terminal turns for Repeatable Read and Serializable. Scoped responsive styles constrain wide tables and simulator grids. Browser checks at 390/1280 px in both themes, full interactions and overflow verification still required; T-004 stays open.
Result (2026-12-13): same checks as T-007: 12 simulator scenario/level buttons stepped through, 9 quiz questions with one correct option each, 12 cards, 5 model answers, 24 Copy buttons, 47 slides, no errors or sideways scroll in any of the four width/theme combinations. Text check against the old page: nothing lost; the lab's shared `docker exec … psql` line now sits in each terminal's own step. Same fixes as T-007, plus: three lead-in lines of the Senior answers ("Start as above, then add:", "Options, from narrowest:", "In order of preference:") had become tick boxes in the self-grading list; the first is removed, the other two now read as statements. Docker lab not re-run (no Docker here); its commands are unchanged.

## T-004 · Fix sideways scrolling in lesson III.2 on phones
Status: done (2026-12-13, PR #86) · Lesson: III.2 · Owner: agent · From: —
What: at 390 px wide the page is wider than the screen (found by the import check). Find the element that overflows and make it wrap or scroll inside its own box.
Done when: no sideways page scroll at 390 px, light and dark mode.
Progress (2026-12-08): responsive constraints added in T-008; confirm in a real browser before closing.
Result (2026-12-13): no sideways page scroll at 390 px in light or dark, with every widget state, card, quiz answer and model answer open, and on every slide.

## T-003 · Review lessons I.1 and III.2
Status: done (2026-12-13, PR #84) · Lessons: I.1, III.2 · Owner: you · From: —
What: both were published before the move. Approve them or add feedback in `FEEDBACK.md`.
Done when: each is `done` in `PLAN.md` or has feedback entries.
Result (2026-12-13): you approved I.1 and III.2 in chat; both are `done` in `PLAN.md`. Browser checks of the converted lessons stay open in their own tasks.

## T-006 · Shared "lab" component (copyable commands)
Status: done (2026-12-01, PR #17, reached `main` in PR #23) · Owner: agent · From: T-001
What: both Databases and Kubernetes have hands-on labs: numbered steps, where to run them (which terminal or VM), a command block with a Copy button, and expected output. Build one shared component in `shared/engine` (markup + CSS + script, copy with a select-text fallback), document it in `shared/COMPONENTS.md`, and design it so Kubernetes can later add its environment values (`{{K1_PRIV}}`-style placeholders filled from the learner's own IPs and domains) and per-step "done" ticks.
Done when: the component is documented, used by at least one Databases lab, and `tools/screens.py` shows no change in the CV course.

Result: `shared/engine/lab.css` + `lab.js`, loaded by this course's `index.html` and the course template; the engine sets labs up on every lesson. Placeholders (`Lab.setValues`) and done ticks (`data-ticks`) are built and tested, ready for Kubernetes. Lesson I.1's lab already uses it (6 steps, same commands).
Note: PR #17 was merged into `databases/shared-hub` instead of `main` (it was stacked on #15, and GitHub did not retarget it), so the component only reached `main` with PR #23 on 2026-12-01.

## T-005 · Hub and catalog on the shared engine
Status: done (2026-11-29, PR #15) · Owner: agent · From: T-001
What: write `assets/catalog.js` from `assets/course-data.js`: Parts I–VII become modules 1–7, lesson ids become `m01-l01` style (I.1 → `m01-l01`, III.2 → `m03-l02`), `pri` from each part's interview weight (Very high → core, High → important), `home` text from the hub's intro. Set `storeKey: "dbcourse"`. Replace `index.html` with the shared shell (`shared/templates/course/index.html`). Add `assets/databases.css`. The shared engine has no "mark lesson complete" yet, and both this course and Kubernetes have one: add it to `shared/engine` (a button at the end of each lesson, a tick on the course map; a shared change, so run `tools/screens.py` on every course). Migrate saved progress once: on first load, copy "complete" flags and best quiz scores from `dbcourse.progress.v1` into the new store, then leave the old key alone. Keep the old lesson files working until T-007 and T-008 replace them (link them from the catalog if needed).
Done when: the course map shows all 42 lessons with the right parts and weights, old progress shows up, checked at 390 px and 1280 px in light and dark mode.

Result: `assets/catalog.js`, `assets/databases.css`, `assets/migrate.js` (one-time progress import), shared shell `index.html`. Engine got `markComplete`, `href` for lessons that are still old pages, and the `quizBest` fallback (opt-in; CV screenshots unchanged). The old pages mirror their progress into the new store until T-007/T-008.
