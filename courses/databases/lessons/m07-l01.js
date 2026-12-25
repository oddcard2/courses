/* Lesson VII.1 (m07-l01): Rapid-fire fundamentals round.
 * Widgets: the round (rf: 60 timed questions with Middle and Senior answers, a check, self-grading and a coverage map saved in this browser),
 * the rubric grader (rb: tick what three candidate answers cover, then compare).
 * The 60 questions are drawn from the question banks of lessons I.1 to VI.5 (their cards, quizzes and interview answers), tagged by part,
 * source lesson, engine and the level at which they are usually asked. Numbers quoted in answers are the earlier lessons' recordings,
 * named by lesson. Defaults were read on 2026-12-23 from postgres:18.7, redis:8.12.2, mongo:9.0.9 and cassandra:5.0.9 (see LOG.md). */
(function () {
  const { $, escapeHTML, makeStore } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const PARTS = { 1: "I · Foundations", 2: "II · Indexes", 3: "III · Transactions", 4: "IV · Running and scaling", 5: "V · NoSQL engines", 6: "VI · Distributed design" };
  const ROMAN = { 1: "I", 2: "II", 3: "III", 4: "IV", 5: "V", 6: "VI" };
  const ENG = { pg: "PostgreSQL", my: "MySQL", redis: "Redis", mongo: "MongoDB", cass: "Cassandra", ddb: "DynamoDB", es: "Elasticsearch", any: "Any engine" };
  const LVL = { M: "Middle and up", S: "Senior and up" };

  /* id, p: part, l: source lesson, e: engines, lv: level at which it is usually asked, q: question,
     m: Middle answer (mechanism and trade-off), s: what a Senior adds (production signal, numbers, edge cases), v: how to verify */
  const Q = [
    /* ---------- Part I: foundations ---------- */
    { id: "f1", p: 1, l: "m01-l01", e: ["pg", "my"], lv: "M", q: "What does COMMIT actually wait for?",
      m: "For the transaction's commit record, and all log before it, to be flushed to durable storage. Not the data pages: those are written later by checkpoints and background writers, and after a crash the log is replayed (redo).",
      s: "Group commit lets one flush cover many concurrent commits, so throughput isn't capped at one commit per fsync. The knobs that weaken it: <code>synchronous_commit = off</code> can lose the last few hundred ms of commits (at most 3 × <code>wal_writer_delay</code>, 600 ms by default) but never corrupts; <code>innodb_flush_log_at_trx_commit = 2</code> flushes about once a second. With a synchronous standby, COMMIT also waits for the standby's flush. Signal: commit latency tracks fsync latency, and sessions wait on <code>IO:WalSync</code>.",
      v: "Run the same pgbench write script with <code>synchronous_commit</code> on and off and compare tps; sample <code>wait_event</code> in <code>pg_stat_activity</code> for <code>IO:WalSync</code> / <code>LWLock:WALWrite</code>." },
    { id: "f2", p: 1, l: "m01-l01", e: ["pg", "my"], lv: "M", q: "Why write a log first instead of writing the changed pages at commit?",
      m: "Appending small log records sequentially is far cheaper than writing whole pages to random places, and the log alone is enough to redo committed changes after a crash. The write-ahead rule: a change's log record must be durable before the changed page reaches disk.",
      s: "Checkpoint frequency trades recovery time against write volume: after each checkpoint PostgreSQL logs a full-page image on a page's first change (torn-page protection; InnoDB uses the doublewrite buffer instead), so frequent checkpoints inflate WAL. Signal: the log line &lsquo;checkpoints are occurring too frequently&rsquo; and <code>num_requested</code> growing faster than <code>num_timed</code>; fix by raising <code>max_wal_size</code>.",
      v: "<code>SELECT num_timed, num_requested FROM pg_stat_checkpointer</code> (PostgreSQL 17+), and <code>log_checkpoints</code> for each checkpoint's duration and WAL distance." },
    { id: "f3", p: 1, l: "m01-l02", e: ["pg", "my", "cass"], lv: "M", q: "B-tree or LSM-tree: what does each make cheap, and what does it cost?",
      m: "A B+tree updates pages in place: reads are predictable (a few page reads per lookup), writes are random page writes. An LSM-tree appends to a log and a sorted in-memory table, flushes immutable SSTables and merges them in the background: writes are cheap and sequential, but a read may check several files, with bloom filters to skip most.",
      s: "Name the three amplifications: write (bytes rewritten by compaction), read (files touched per query) and space (old versions and tombstones). LSM read latency creeps up when compaction falls behind or tombstones pile up; the compaction strategy moves the cost (size-tiered: cheap writes, more files per read; leveled: few files per read, about 10× rewrite per level). In I.2 four overwrites without compaction left 20 SSTables and 3.9× the space.",
      v: "Cassandra: <code>nodetool tablehistograms</code> (SSTables per read), <code>nodetool compactionstats</code> (pending compactions)." },
    { id: "f4", p: 1, l: "m01-l03", e: ["pg", "my"], lv: "M", q: "Why can random UUID primary keys hurt, and what would you use instead?",
      m: "UUIDv4 values land anywhere in the primary-key B-tree, so inserts split pages all over the index, leaves end up about 70% full and the hot part of the index is the whole index. Use a <code>bigint</code> identity, or UUIDv7, whose leading 48 bits are a millisecond timestamp, so new keys go to the right edge.",
      s: "In I.3, 10 million UUIDv4 inserts took 61 to 64 s against 15 to 16 s for bigint and wrote 3.1 GB of WAL against 1.4 GB, with over 200,000 full-page images. In InnoDB a wide primary key is also copied into every secondary index. PostgreSQL 18 has <code>uuidv7()</code> built in. Signal: WAL volume and full-page-image counts far above the row volume.",
      v: "<code>wal_fpi</code> and <code>wal_bytes</code> in <code>pg_stat_wal</code> before and after a test load; leaf density with <code>pgstatindex()</code>." },
    { id: "f5", p: 1, l: "m01-l04", e: ["mongo", "cass", "redis", "ddb"], lv: "M", q: "Is MongoDB ACID? Is Cassandra?",
      m: "Ask what the unit of atomicity is. MongoDB: one document is always atomic, and multi-document transactions exist since 4.0 on replica sets and 4.2 on sharded clusters. Cassandra: writes to one partition are atomic and isolated; a logged batch makes several partitions eventually all-or-nothing without isolation; lightweight transactions give compare-and-set on one partition.",
      s: "Durability depends on settings: MongoDB's default write concern is <code>majority</code> (since 5.0, except some sets with arbiters), Cassandra acknowledges before its commit log fsync by default (<code>commitlog_sync: periodic</code>, every 10 s). MongoDB transactions abort on conflict instead of waiting (WriteConflict), have a 60 s default lifetime, and cost more across shards (8 to 11 ms against 2.3 to 2.6 ms on one shard in V.8).",
      v: "MongoDB: <code>db.adminCommand({getDefaultRWConcern: 1})</code>, <code>serverStatus().transactions</code>; Cassandra: the <code>[applied]</code> column of a lightweight transaction." },
    { id: "f6", p: 1, l: "m01-l04", e: ["any"], lv: "S", q: "When would you not use PostgreSQL as the primary store?",
      m: "When the requirements exceed one primary or need a different access method: writes in several regions at once (Cassandra, DynamoDB), write volume beyond one primary with simple key access, huge analytics scans (a columnar warehouse). Microsecond hot reads and relevance search usually go next to it (Redis, Elasticsearch), not instead of it.",
      s: "Put numbers on it first: in VI.5 one two-core node did 13,000 to 26,000 key lookups and single-row writes a second. Then name the price of every extra store: a pipeline (outbox or CDC), lag, backfills, monitoring and on-call. &lsquo;We might need scale&rsquo; isn't a requirement; a measured peak is.",
      v: "A back-of-the-envelope estimate (peak writes, peak reads, bytes per row, growth) checked against pgbench on a copy of the real hot query." },

    /* ---------- Part II: indexes and query performance ---------- */
    { id: "i1", p: 2, l: "m02-l01", e: ["pg", "my"], lv: "M", q: "Clustered vs heap table: what does a secondary-index lookup cost in InnoDB and in PostgreSQL?",
      m: "InnoDB stores the table inside the primary-key B+tree; a secondary entry holds the primary key, so a lookup descends the secondary index and then the clustered index. PostgreSQL stores rows in an unordered heap; every index, the primary key included, holds a tuple address, so a lookup is one index descent plus a heap page.",
      s: "Consequences: a wide InnoDB primary key bloats every secondary index (1,078 leaf pages with bigint vs 2,866 with char(36) in II.1); InnoDB secondaries are covering for the primary key for free, PostgreSQL needs <code>INCLUDE</code> and an up-to-date visibility map; in PostgreSQL an update that changes any indexed column adds entries to every index, in InnoDB only to the affected ones.",
      v: "<code>EXPLAIN (ANALYZE, BUFFERS)</code> for buffers per row in PostgreSQL; InnoDB page requests from <code>Innodb_buffer_pool_read_requests</code> around the query." },
    { id: "i2", p: 2, l: "m02-l01", e: ["pg"], lv: "M", q: "EXPLAIN shows an Index Only Scan, but it's slow and Heap Fetches is high. Why?",
      m: "PostgreSQL index entries carry no visibility information. The heap is skipped only for pages the visibility map marks all-visible, and only VACUUM sets those bits. Pages changed since the last vacuum must be checked in the heap.",
      s: "In II.1, updating 1% of rows cleared all-visible on 68% of pages: heap fetches went from 0 to 34,742 and the query from 7 ms to about half a second until the next vacuum. Fix the vacuum cadence on that table (a lower <code>autovacuum_vacuum_scale_factor</code>, or <code>autovacuum_vacuum_insert_scale_factor</code> for insert-only tables), not the index.",
      v: "Heap Fetches in <code>EXPLAIN (ANALYZE, BUFFERS)</code> before and after <code>VACUUM</code>; <code>relallvisible</code> vs <code>relpages</code> in <code>pg_class</code>." },
    { id: "i3", p: 2, l: "m02-l02", e: ["pg", "my", "mongo"], lv: "M", q: "Which index for WHERE status = ? AND created_at > ? ORDER BY created_at LIMIT 50?",
      m: "<code>(status, created_at)</code>: equality column first, then the column you sort and range on. One seek lands at the first matching entry, rows come out already in order, and the scan stops after 50.",
      s: "The general rule is equality, sort, range (MongoDB calls it ESR): a range column before the sort column breaks the order and forces a sort of every match. In II.2 the right order read 46 buffers against 110 for <code>(created_at, status)</code>, and a single-column date index read 26,356 buffers for one status. &lsquo;Most selective column first&rsquo; is a myth for equality columns.",
      v: "The plan has no Sort node and the Limit stops early; buffers stay near the number of rows returned." },
    { id: "i4", p: 2, l: "m02-l02", e: ["pg", "my"], lv: "S", q: "You have an index on (a, b). Can WHERE b = ? use it?",
      m: "Usually not: entries are sorted by a first, so equal b values are scattered across the whole index (the leftmost-prefix rule).",
      s: "Skip scan changes that when a has few distinct values: PostgreSQL 18 and MySQL 8.0.13+ search the index once per distinct a. In II.2, PostgreSQL 18 answered with 11 index searches and 47 buffers where PostgreSQL 17 scanned the table (26,667 buffers). It doesn't pay when a has many values; then you need an index that starts with b.",
      v: "PostgreSQL 18 prints <code>Index Searches: N</code> under the index node of <code>EXPLAIN ANALYZE</code>." },
    { id: "i5", p: 2, l: "m02-l02", e: ["pg", "my"], lv: "M", q: "When does adding an index make things worse?",
      m: "Every insert, delete and indexed update must maintain it, it takes disk and cache, and the planner may choose it for a query it serves badly.",
      s: "In PostgreSQL an index on a frequently updated column stops HOT updates: in II.2, an index on <code>last_seen</code> took HOT updates from 100% to 0% and WAL from 8.5 to 15 MB. 500,000 inserts took 0.76 s with only a primary key and 6.4 to 6.8 s with nine indexes. Before dropping one, check that nothing uses it; MySQL can make it invisible first.",
      v: "<code>n_tup_hot_upd / n_tup_upd</code> in <code>pg_stat_user_tables</code>; <code>idx_scan</code> in <code>pg_stat_user_indexes</code>; MySQL <code>ALTER INDEX … INVISIBLE</code>." },
    { id: "i6", p: 2, l: "m02-l02", e: ["pg", "my"], lv: "M", q: "Why doesn't WHERE created_at::date = '2026-12-01' use the index on created_at?",
      m: "An index can only search a bare column compared with a value (a sargable predicate). A function or cast of the column hides it from the index. Rewrite it as a half-open range: <code>created_at &gt;= '2026-12-01' AND created_at &lt; '2026-12-02'</code>.",
      s: "In II.2 the cast scanned the table in 61 ms and the range used the index in 0.9 ms. An expression index is the other fix, but its expression must be IMMUTABLE: the date of a <code>timestamptz</code> depends on the session's TimeZone, so use <code>(created_at AT TIME ZONE 'UTC')::date</code>. The same trap prevents partition pruning.",
      v: "The condition appears as <code>Index Cond</code> (searched) rather than <code>Filter</code> (checked row by row)." },
    { id: "i7", p: 2, l: "m02-l03", e: ["pg"], lv: "M", q: "Why does PostgreSQL sometimes ignore an index?",
      m: "Four reasons: too many rows match, so a sequential scan really is cheaper; the index can't serve the condition (a cast, a function, a different collation); the row estimate is wrong (stale or correlated statistics); or the cost settings misprice the machine.",
      s: "Compare estimated with actual rows from the bottom of the plan up; the first big gap is the cause. Fix estimates with <code>ANALYZE</code> or <code>CREATE STATISTICS</code> for correlated columns. Test the alternative with <code>enable_seqscan = off</code> in your session only. Lowering <code>random_page_cost</code> blindly can backfire: in II.3, 1.1 chose an index scan over half a table and took 2.24 s instead of 0.24 s.",
      v: "<code>EXPLAIN (ANALYZE, BUFFERS)</code> of both plans, the second with the other plan types turned off for the session." },
    { id: "i8", p: 2, l: "m02-l03", e: ["pg"], lv: "M", q: "How do you read EXPLAIN ANALYZE?",
      m: "It's a tree read from the bottom up. Each node shows the estimate (cost, rows) and the reality (time, rows, loops). Actual rows and time are per loop, so multiply by loops. Buffers show pages found in cache (hit) and read from the OS (read).",
      s: "Look for the first node where estimated and actual rows differ by an order of magnitude: everything above it was planned on a wrong number. EXPLAIN ANALYZE runs the query, writes included, so wrap a data-changing one in <code>BEGIN … ROLLBACK</code>. In PostgreSQL 18 it shows buffers by default.",
      v: "Run it twice: the second run shows the warm-cache behaviour; compare <code>read</code> with <code>hit</code>." },
    { id: "i9", p: 2, l: "m02-l04", e: ["pg"], lv: "M", q: "A query got slow right after a big data load. What do you suspect first?",
      m: "Stale statistics: the planner still estimates from the last ANALYZE, which saw the old data. Run ANALYZE as the last step of every load.",
      s: "Autovacuum analyzes only after 50 + 10% of the rows have changed; a load just below that never triggers it (150,000 changes on 2 million rows in II.4, under the 200,050 threshold). The plan showed 12 estimated rows against 150,000 actual and chose a nested loop.",
      v: "<code>n_mod_since_analyze</code> and <code>last_analyze</code> / <code>last_autoanalyze</code> in <code>pg_stat_user_tables</code>; estimated vs actual rows in the plan." },
    { id: "i10", p: 2, l: "m02-l04", e: ["pg", "my"], lv: "M", q: "How do you find which queries to optimize?",
      m: "Rank normalized query shapes by total time (calls × mean) in <code>pg_stat_statements</code> (MySQL: the statement digest summary in performance_schema), not by mean: total time is what each shape costs the server.",
      s: "In II.4 the queue poll was 4% of calls and 75% of the time while the slowest report had 24%. High <code>max_exec_time</code> or <code>stddev_exec_time</code> next to a low mean points to one bad parameter value. Then ask where the time goes: sample wait events in <code>pg_stat_activity</code> (CPU, IO, Lock, client), and capture plans with <code>auto_explain</code>. N+1 never appears here: each query is fast, the round trips are the cost.",
      v: "<code>SELECT query, calls, total_exec_time, mean_exec_time FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10</code>." },
    { id: "i11", p: 2, l: "m02-l04", e: ["pg", "my", "mongo", "es"], lv: "M", q: "Why is OFFSET pagination slow on deep pages, and what do you use instead?",
      m: "The database must walk and throw away every skipped row, so page 20,000 reads a million rows to return 50. Keyset (seek) pagination continues from the last row seen: <code>WHERE (created_at, id) &lt; ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 50</code> with a matching index.",
      s: "In II.4 OFFSET 1,000,000 read about 17,200 pages (170 to 178 ms); keyset read 4 pages in under 0.1 ms. Keyset needs a unique tie-breaker and an opaque cursor, and can't jump to page N. The same holds elsewhere: Elasticsearch caps from + size at 10,000 by default and pages with <code>search_after</code> and a point in time.",
      v: "<code>EXPLAIN (ANALYZE, BUFFERS)</code> at a deep offset: rows read by the scan vs rows returned." },

    /* ---------- Part III: transactions and concurrency ---------- */
    { id: "t1", p: 3, l: "m03-l01", e: ["pg", "my"], lv: "M", q: "ACID in one line per letter. Which letter is partly the application's job?",
      m: "Atomicity: all of a transaction's changes or none. Consistency: only valid states, by the declared rules. Isolation: concurrent transactions don't see each other's unfinished work. Durability: a committed transaction survives a crash. C is partly the application's: the database enforces only the constraints you declare.",
      s: "Mechanisms differ: PostgreSQL marks the transaction aborted and its versions become invisible (rolling back a 1-million-row update took 0.22 ms in III.1), InnoDB writes every old value back from undo (2.44 s). Atomicity isn't isolation: a perfectly atomic transfer can still be read half-done under Read Committed (read skew). And COMMIT itself can fail: deferred constraints, serialization failures.",
      v: "Time a <code>ROLLBACK</code> of a large update in each engine; list declared rules in <code>pg_constraint</code>." },
    { id: "t2", p: 3, l: "m03-l01", e: ["pg", "my", "mongo", "cass"], lv: "S", q: "The connection drops while COMMIT is in flight. Did it commit?",
      m: "Unknown. It committed if the commit record became durable before the failure. Don't blindly retry a non-idempotent change.",
      s: "Make the operation idempotent with a client-generated idempotency key stored with the result, or record <code>pg_current_xact_id()</code> before COMMIT and ask <code>pg_xact_status(xid)</code> after reconnecting. Every engine has this case: a Cassandra write timeout, MongoDB's UnknownTransactionCommitResult, a client timeout on any write.",
      v: "<code>SELECT pg_xact_status('&lt;xid&gt;')</code> returns committed, aborted or in progress." },
    { id: "t3", p: 3, l: "m03-l02", e: ["pg", "my"], lv: "M", q: "What are the default isolation levels, and what do they prevent?",
      m: "PostgreSQL: Read Committed, a fresh snapshot for each statement. MySQL InnoDB: Repeatable Read. Neither is serializable, and both allow write skew.",
      s: "PostgreSQL's Repeatable Read is snapshot isolation: no phantoms, and the second writer of a row fails with 40001 (first updater wins); Serializable adds SSI, which aborts one transaction of a dangerous cycle. MySQL's Repeatable Read reads plain SELECTs from a snapshot but runs UPDATE and locking reads on the latest row, with next-key locks against phantoms; that's why a SELECT and an UPDATE in one transaction can disagree (III.5).",
      v: "<code>SHOW default_transaction_isolation</code>; MySQL <code>SELECT @@transaction_isolation</code>." },
    { id: "t4", p: 3, l: "m03-l02", e: ["pg", "my"], lv: "S", q: "What is write skew? Give an example and a fix.",
      m: "Two transactions read the same condition, each writes a different row, and together they break the rule. Two doctors are on call; each checks &lsquo;at least one other is on call&rsquo; and takes themselves off. Snapshot isolation allows it because no row is written twice.",
      s: "Fixes: Serializable in PostgreSQL (SSI aborts one with 40001; retry it), lock the rows the check reads (<code>SELECT … FOR UPDATE</code> on the doctors of that shift), materialize the conflict as one row to lock, or move the rule into a constraint. Every fix that can abort needs a retry loop around the whole transaction.",
      v: "Reproduce with two sessions at Repeatable Read (both commit), then at Serializable (one fails with 40001)." },
    { id: "t5", p: 3, l: "m03-l05", e: ["pg", "my"], lv: "M", q: "What is a lost update, and how do you prevent it?",
      m: "Two read-modify-write cycles on one value: both read 41, both write 42, one increment is gone. Prevent it with an atomic statement (<code>SET n = n + 1</code>), a row lock (<code>SELECT … FOR UPDATE</code>), or an optimistic version check (<code>UPDATE … WHERE version = $v</code>, retry if 0 rows).",
      s: "ORMs cause it: <code>post.views += 1; save()</code> sends a constant computed from an old read; in III.5 it lost 86% of increments with 8 clients. PostgreSQL Repeatable Read detects it (40001). Under heavy contention the atomic update is capped by one row's commit rate, so spread a counter over slot rows and sum on read.",
      v: "Run N concurrent increments and compare the final value with N." },
    { id: "t6", p: 3, l: "m03-l03", e: ["pg", "my"], lv: "M", q: "How does MVCC work in PostgreSQL and in InnoDB?",
      m: "Writers create new versions; each reader uses a snapshot to pick the version committed when the snapshot was taken, so readers and writers don't block each other. PostgreSQL writes the new version into the heap next to the old one (xmin and xmax mark who created and replaced it) and VACUUM removes dead ones later. InnoDB updates in place and keeps old values in the undo log, from which readers rebuild older versions; purge cleans the undo.",
      s: "Consequences: PostgreSQL rolls back instantly but bloats until vacuum and benefits from HOT updates; InnoDB's history list grows when purge is held back, and old readers get slower rebuilding versions. In both, one long transaction holds back cleanup for everyone.",
      v: "PostgreSQL: <code>ctid</code> and <code>xmin</code> change after an UPDATE. InnoDB: History list length in <code>SHOW ENGINE INNODB STATUS</code>." },
    { id: "t7", p: 3, l: "m03-l03", e: ["pg", "my"], lv: "M", q: "Why is a long-running transaction dangerous?",
      m: "In PostgreSQL its snapshot or transaction id holds the xmin horizon: VACUUM can't remove any version that died after it started, in any table of the cluster, so tables and indexes bloat. In InnoDB its read view stops purge and the history list grows.",
      s: "In III.3 a one-minute transaction cut a hot counter from about 9,000 to 1,800 updates a second and a one-row lookup read 959 pages. Other things hold the horizon too: lagging replication slots, <code>hot_standby_feedback</code>, prepared transactions. Guard rails: <code>idle_in_transaction_session_timeout</code>, <code>transaction_timeout</code> (PostgreSQL 17+), alerts on transaction age.",
      v: "<code>pg_stat_activity</code> ordered by <code>xact_start</code> with <code>age(backend_xmin)</code>; <code>VACUUM VERBOSE</code> reports &lsquo;dead but not yet removable&rsquo;." },
    { id: "t8", p: 3, l: "m03-l03", e: ["pg"], lv: "S", q: "What is transaction ID wraparound in PostgreSQL?",
      m: "Transaction ids are 32-bit and compared modulo 2<sup>32</sup>, so only about 2.1 billion ids are in the past. VACUUM must freeze old rows (mark them visible to everyone) before their ids could appear to be in the future, or PostgreSQL stops accepting writes to protect the data.",
      s: "Forced anti-wraparound autovacuum starts at an age of 200 million (<code>autovacuum_freeze_max_age</code>), the failsafe at 1.6 billion (<code>vacuum_failsafe_age</code>); warnings start 40 million ids before the limit and writes are refused 3 million before it. What blocks freezing is what blocks vacuum: long transactions, abandoned slots, forgotten prepared transactions.",
      v: "<code>SELECT datname, age(datfrozenxid) FROM pg_database</code>; per table <code>age(relfrozenxid)</code>." },
    { id: "t9", p: 3, l: "m03-l04", e: ["pg", "my"], lv: "M", q: "How do PostgreSQL and InnoDB handle deadlocks?",
      m: "A deadlock is a cycle of lock waits. PostgreSQL lets a waiter sleep <code>deadlock_timeout</code> (1 s), then checks the wait-for graph and aborts its own transaction with 40P01. InnoDB checks at once when a transaction has to wait and rolls back the one with fewer rows changed (error 1213).",
      s: "Prevent rather than detect: lock in a consistent order (<code>ORDER BY id FOR UPDATE</code>), keep transactions short, lock less (in InnoDB an UPDATE without a usable index locks every row it scans). Retry the whole transaction on 40P01 or 1213, never just the statement.",
      v: "<code>deadlocks</code> in <code>pg_stat_database</code> and the detail in the server log; MySQL LATEST DETECTED DEADLOCK in <code>SHOW ENGINE INNODB STATUS</code>." },
    { id: "t10", p: 3, l: "m03-l04", e: ["pg", "my"], lv: "M", q: "Optimistic or pessimistic locking: when each?",
      m: "Pessimistic (<code>SELECT … FOR UPDATE</code>) for hot rows and short work between read and write. Optimistic (a version column checked on update) when conflicts are rare or the edit spans requests, such as a form a user keeps open. When the logic fits in one statement, an atomic conditional UPDATE beats both.",
      s: "Optimistic under heavy contention turns into retry storms; pessimistic across user think time holds locks and connections. For work queues, <code>FOR UPDATE SKIP LOCKED</code> lets each worker take a different row: in VI.5 it sold seats 2.2 to 2.6 times as fast as plain FOR UPDATE.",
      v: "Count version conflicts and retries per second; for locks, waits in <code>pg_locks WHERE NOT granted</code>." },
    { id: "t11", p: 3, l: "m03-l04", e: ["my"], lv: "S", q: "What are gap and next-key locks in InnoDB?",
      m: "At Repeatable Read, locking reads and writes lock the index record plus the gap before it (a next-key lock), so no one can insert into the scanned range. That's how InnoDB prevents phantoms for locking reads.",
      s: "Surprises: an insert into a range you didn't think you touched waits; an UPDATE whose WHERE column has no index locks every row it scans (10,021 record locks for 100 matching rows in III.4). Read Committed drops most gap locking, which is one reason teams switch to it.",
      v: "<code>performance_schema.data_locks</code>: <code>LOCK_MODE</code> shows <code>X</code> (next-key), <code>X,GAP</code> or <code>X,REC_NOT_GAP</code>." },
    { id: "t12", p: 3, l: "m03-l05", e: ["pg", "my"], lv: "M", q: "How do you stop overselling the last item?",
      m: "One conditional statement: <code>UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock &gt; 0</code>, and sell only if it changed a row. Add <code>CHECK (stock &gt;= 0)</code> as a safety net. Read-then-check-then-write in the application oversells.",
      s: "Under PostgreSQL Read Committed a waiting UPDATE re-checks its WHERE on the new version, so it sees stock 0 and changes nothing; at Repeatable Read it fails with 40001. For a flash sale, don't hold a lock through payment: hold the item with an expiry. In VI.5 a lock held through a 100 ms payment stretched a 5,000-seat sale from about 10 s to 42 or 43 s.",
      v: "Fire many concurrent buyers at a stock of N and check that exactly N sold." },

    /* ---------- Part IV: running and scaling relational databases ---------- */
    { id: "r1", p: 4, l: "m04-l01", e: ["pg", "my"], lv: "M", q: "Asynchronous vs synchronous replication: what does each lose?",
      m: "Asynchronous: the primary acknowledges before a standby has the commit, so a failover loses the last acknowledged transactions (20 of 120 orders in IV.1). Synchronous: the commit waits for a standby, so a failover loses nothing, but every commit pays a round trip and stalls if the synchronous standby is gone.",
      s: "In PostgreSQL <code>synchronous_commit = on</code> waits for the standby's flush, not its replay, so a read on that standby right after can still be stale; <code>remote_apply</code> waits for replay. Use <code>ANY 1 (s1, s2)</code> so one slow standby doesn't stop writes. MySQL semi-sync silently falls back to asynchronous after its timeout (10 s by default).",
      v: "<code>pg_stat_replication</code>: <code>sync_state</code> and <code>sent_lsn</code>, <code>write_lsn</code>, <code>flush_lsn</code>, <code>replay_lsn</code> per standby." },
    { id: "r2", p: 4, l: "m04-l01", e: ["pg"], lv: "M", q: "How do you measure replication lag correctly?",
      m: "In bytes, per standby: <code>pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn)</code> from <code>pg_stat_replication</code>, or its <code>replay_lag</code> column; or a heartbeat row written every second and read on the standby.",
      s: "<code>now() - pg_last_xact_replay_timestamp()</code> is a trap: it grows on an idle primary while the standby is fully caught up. Common causes of real lag: long standby queries delaying replay (<code>max_standby_streaming_delay</code>, 30 s by default), the network, one replay process for a heavy write burst. An abandoned replication slot keeps WAL until the disk fills; cap it with <code>max_slot_wal_keep_size</code>.",
      v: "Byte lag per standby, and <code>pg_replication_slots</code> for inactive slots and their retained WAL." },
    { id: "r3", p: 4, l: "m04-l01", e: ["pg", "my", "mongo"], lv: "M", q: "Users don't see their own update when reads go to replicas. What are the options?",
      m: "Read from the primary for that user for a while after a write; or remember the write's position (LSN or GTID) and read only from a replica that has replayed past it; or make those writes wait for replay (<code>remote_apply</code>).",
      s: "A fixed time window fails when lag exceeds it (in VI.2 a 50 ms window with a 100 ms laggard gave about 780 misses and 590 reads that went back in time). A token is exact: take <code>pg_current_wal_lsn()</code> after the write and wait for <code>pg_last_wal_replay_lsn()</code> to pass it, falling back to the primary on timeout. A sticky replica gives monotonic reads, not read-your-writes. MongoDB's causally consistent sessions do the token for you with majority reads and writes.",
      v: "Add an artificial replay delay to one standby and count reads that miss the client's own write." },
    { id: "r4", p: 4, l: "m04-l02", e: ["pg"], lv: "M", q: "Why put PgBouncer in front of PostgreSQL, and what breaks in transaction mode?",
      m: "Each PostgreSQL connection is a process: about 1.3 MB of private memory when idle and about 4 ms to open with SCRAM (IV.2), and only about as many queries as there are cores run at once. Transaction mode lends a server connection to a client only for each transaction, so thousands of clients share a few dozen connections.",
      s: "What breaks is session state: plain <code>SET</code> (use <code>SET LOCAL</code>), SQL <code>PREPARE</code>, session advisory locks, <code>LISTEN</code>, temp tables that outlive a transaction, <code>WITH HOLD</code> cursors. Protocol-level prepared statements work since PgBouncer 1.21 with <code>max_prepared_statements</code>. These bugs hide in development because one client keeps getting the same server connection.",
      v: "<code>SHOW POOLS</code> in PgBouncer (<code>cl_waiting</code>, <code>sv_active</code>), and <code>pg_stat_activity</code> counted by state." },
    { id: "r5", p: 4, l: "m04-l02", e: ["pg", "my"], lv: "M", q: "200 pods each open a pool of 20 connections. What's wrong?",
      m: "4,000 connections for a few dozen busy ones. By Little's law, busy connections = request rate × hold time: 10,000 requests a second holding 3 ms each keep 30 busy. 4,000 exceed <code>max_connections</code> (100 by default in PostgreSQL), or if allowed, become 4,000 processes that collapse under a burst.",
      s: "Shrink per-pod pools to a few, put PgBouncer in transaction mode in front with a server pool of a small multiple of the cores. Never hold a connection across an HTTP call: in IV.2 a 50 ms call inside a handler capped 8 connections at 154 requests a second instead of 1,928.",
      v: "Busy (<code>active</code>) vs total connections in <code>pg_stat_activity</code>; the pool's wait time per request in the application metrics." },
    { id: "r6", p: 4, l: "m04-l03", e: ["pg", "my"], lv: "M", q: "When does partitioning a table help, and what are the gotchas?",
      m: "When queries and retention follow the partition key, usually time: pruning skips partitions a query can't need, and dropping an old partition replaces a mass DELETE (13 ms against 0.28 s plus vacuum work for one day in IV.3).",
      s: "No global indexes: a unique key must include the partition key, and a lookup by id without it probes every partition (122 probes, 1.3 ms against 0.006 ms). A function of the key doesn't prune. DDL on partitions takes locks on the parent (use <code>DETACH … CONCURRENTLY</code> and ATTACH). Thousands of partitions raise planning time for queries that don't prune. Partitioning adds no capacity: that's sharding.",
      v: "EXPLAIN shows which partitions are scanned, and &lsquo;Subplans Removed&rsquo; for pruning at execution start." },
    { id: "r7", p: 4, l: "m04-l04", e: ["pg", "mongo", "cass", "redis"], lv: "M", q: "How do you choose a shard key?",
      m: "Most hot queries must carry it, rows read or changed together must share it, and it needs many values without heavy skew. With range sharding it must not grow monotonically, or every insert hits the last shard.",
      s: "A whale tenant makes a hot shard that hashing can't split (one customer made its shard 78 MB against about 9 MB in IV.4). Queries without the key scatter to every shard (3.87 ms across 32 shards against 1.02 ms on one). Colocate related tables on the same key, and use many fixed logical shards (Citus 32 per table, Redis 16,384 slots) so growth moves whole shards. Try a bigger box, replicas, caching and partitioning first.",
      v: "Per-shard size and request distribution, and the share of queries that hit a single shard." },
    { id: "r8", p: 4, l: "m04-l05", e: ["pg", "my"], lv: "M", q: "Why can a 1 ms ALTER TABLE take the site down?",
      m: "It needs an ACCESS EXCLUSIVE lock (MySQL: an exclusive metadata lock). If any open transaction holds a lock on the table, the ALTER waits, and every new query on the table queues behind the waiting ALTER.",
      s: "In III.4 the table served zero queries for 10 s behind a 2 ms ALTER. Run DDL with <code>SET lock_timeout = '2s'</code> and retry with backoff, and kill or avoid long transactions first. In MySQL the guard is <code>lock_wait_timeout</code>, whose default is a year.",
      v: "<code>pg_locks WHERE NOT granted</code> and <code>pg_blocking_pids(pid)</code> in <code>pg_stat_activity</code>." },
    { id: "r9", p: 4, l: "m04-l05", e: ["pg"], lv: "M", q: "How do you build an index on a busy table?",
      m: "<code>CREATE INDEX CONCURRENTLY</code>: it doesn't block writes, at the cost of two table scans and about twice the time (8.1 s against 4.1 s in IV.5). A plain CREATE INDEX blocks writes for the whole build.",
      s: "If it fails it leaves an INVALID index that writes may still maintain: find it, drop it concurrently, build again. It waits for every transaction with an older snapshot, so a long transaction stalls it. For a unique key or primary key, build the unique index concurrently, then <code>ADD CONSTRAINT … USING INDEX</code>. Constraints go on as <code>NOT VALID</code>, then <code>VALIDATE</code>.",
      v: "<code>pg_stat_progress_create_index</code> while it runs; <code>pg_index.indisvalid</code> afterwards." },
    { id: "r10", p: 4, l: "m04-l06", e: ["pg", "my"], lv: "M", q: "Is a replica a backup? What are RPO and RTO?",
      m: "No: a replica copies every change within milliseconds, including a bad DELETE. It protects against losing a server, not against a bad write. RPO is how much recent data you may lose; RTO is how long you may be down while recovering.",
      s: "For bad writes you need point-in-time recovery: a base backup plus archived WAL, restored beside production to just before the bad transaction (an xid or LSN target with <code>recovery_target_inclusive = off</code>), then copy the rows back. Time targets compare commit times and can cut off or include the wrong work. A delayed replica is the fast fix for mistakes noticed within its delay.",
      v: "<code>failed_count</code> and <code>last_archived_time</code> in <code>pg_stat_archiver</code>, <code>pg_verifybackup</code>, and a scheduled restore drill whose duration is your real RTO." },

    /* ---------- Part V: NoSQL engines ---------- */
    { id: "n1", p: 5, l: "m05-l01", e: ["redis"], lv: "M", q: "Redis is single-threaded. What does that mean, and why is it still fast?",
      m: "One main thread executes every command, one at a time, so each command is atomic with no locks. Data is in memory in simple structures, and most of the server's CPU goes to network handling, not to the commands (2% of the CPU of a plain GET in V.1).",
      s: "I/O threads can read and write sockets, but execution stays on one thread, so one slow command blocks every client: <code>KEYS *</code> on a million keys held everyone for 163 to 177 ms, deleting a million-member set with DEL for about 95 ms. Use SCAN, UNLINK and pipelining. Scale out with Cluster; a single hot key still lives on one thread.",
      v: "<code>SLOWLOG GET</code>, <code>LATENCY DOCTOR</code>, <code>INFO commandstats</code>." },
    { id: "n2", p: 5, l: "m05-l02", e: ["redis", "pg"], lv: "M", q: "Cache-aside: in what order do you update the database and the cache?",
      m: "Reads: try the cache; on a miss read the database and SET with a TTL. Writes: update the database, commit, then delete the cache key. Delete rather than update it, so two writers can't leave the older value in the cache.",
      s: "Deleting first leaves a window where a reader refills the old value (30 to 36 of 100 keys stale under load in V.2); deleting after commit closes most of it, and the TTL bounds what's left. Also plan for the stampede on a hot key (one rebuild: a lock, singleflight or stale-while-revalidate) and the avalanche when many keys expire together (jitter the TTLs).",
      v: "Hit ratio from <code>keyspace_hits</code> / <code>keyspace_misses</code> in <code>INFO stats</code>, plus a probe that compares cached values with the database." },
    { id: "n3", p: 5, l: "m05-l02", e: ["redis"], lv: "M", q: "What happens when Redis reaches maxmemory?",
      m: "It depends on <code>maxmemory-policy</code>. The default, <code>noeviction</code>, rejects writes with an OOM error. The <code>allkeys-*</code> policies evict any key; the <code>volatile-*</code> policies only keys with a TTL. LRU and LFU are approximations that sample a few keys (5 by default).",
      s: "<code>volatile-lru</code> with keys that have no TTL behaves like <code>noeviction</code> (1.7 million failed writes in a V.2 run). LFU keeps steadily popular keys and resists scans; LRU adapts faster when popularity shifts. Signals: <code>evicted_keys</code> rising, error replies, <code>used_memory</code> at <code>maxmemory</code>.",
      v: "<code>CONFIG GET maxmemory-policy</code>; <code>INFO stats</code> and <code>INFO memory</code>; fill a test instance past a small <code>maxmemory</code>." },
    { id: "n4", p: 5, l: "m05-l03", e: ["redis"], lv: "M", q: "RDB or AOF: what does each lose on a crash?",
      m: "RDB writes periodic snapshots from a forked child, so a crash loses everything since the last one. AOF logs every write: with <code>appendfsync everysec</code> (the default) a machine crash loses about a second, with <code>always</code> close to nothing, with <code>no</code> whatever the kernel hasn't flushed. AOF is off by default.",
      s: "The fork pauses the main thread while page tables are copied (8 to 93 ms for 0.9 to 3.6 GB in V.3), and copy-on-write can need 58 to 70% extra memory under random writes; set <code>vm.overcommit_memory = 1</code>. Restart time is part of recovery: 27 s for an AOF that was never rewritten against about 8 s with the RDB preamble. Replication is asynchronous; WAIT returns a count, not a guarantee.",
      v: "<code>INFO persistence</code>: <code>rdb_last_bgsave_status</code>, <code>aof_last_write_status</code>, <code>latest_fork_usec</code>." },
    { id: "n5", p: 5, l: "m05-l04", e: ["redis"], lv: "M", q: "MULTI/EXEC or a Lua script: what is atomic, and what rolls back?",
      m: "MULTI/EXEC runs the queued commands with no other client in between, but it can't read a value and decide inside, and a command that fails at run time doesn't undo the others. A script or function also runs with no one in between and can read, decide and write. Neither rolls back.",
      s: "Read-then-decide with MULTI needs WATCH, which degrades under contention (1,200 to 1,300 successes against 18,000 aborts a second in V.4, where a script did about 60,000). A long script blocks every client and becomes unkillable once it has written. In Cluster every key of a transaction or script must hash to one slot (hash tags).",
      v: "Queue an INCR on a string between two SETs: EXEC returns an error for it, and the SETs stay applied." },
    { id: "n6", p: 5, l: "m05-l04", e: ["redis"], lv: "S", q: "How do you build a lock with Redis, and what are its limits?",
      m: "Acquire with <code>SET key random-token NX PX ttl</code>; release only if the value is still your token (a compare-and-delete script, or <code>DELEX key IFEQ token</code> since Redis 8.4). A plain DEL can delete someone else's lock after yours expired.",
      s: "A lease can't protect against a holder that pauses past the TTL (GC, VM, slow call): in V.4, 53 to 58 of 200 updates were lost with a correct lock. The protected resource must reject stale holders with a fencing token that grows with each acquisition. Redlock's critique (Kleppmann) is about exactly that: timing assumptions and no token. If the resource is a database, its own row lock or constraint is better.",
      v: "Two clients with different tokens: <code>DELEX</code> with the wrong token returns 0 and leaves the lock in place." },
    { id: "n7", p: 5, l: "m05-l05", e: ["mongo"], lv: "M", q: "In MongoDB, when do you embed and when do you reference?",
      m: "Data accessed together is stored together. Embed children that are few, read with the parent and not shared or queried alone. Reference when they are many or unbounded, shared by several parents, or queried on their own.",
      s: "A document is the unit of reads, atomicity and rewrites, capped at 16 MiB. An unbounded array makes every change rewrite a big document: a $push into a 15 MB document took 10 to 13 ms instead of under 1 ms in V.5. Patterns that keep both: subset (embed the newest 10, keep all elsewhere), bucket, computed, extended reference. A <code>$lookup</code> needs an index on the foreign field.",
      v: "<code>Object.bsonsize(doc)</code> or <code>$bsonSize</code>; <code>explain('executionStats')</code> for the join." },
    { id: "n8", p: 5, l: "m05-l07", e: ["mongo"], lv: "M", q: "MongoDB w:1 vs w:\"majority\": what happens to w:1 writes on failover?",
      m: "w:1 is acknowledged when the primary has applied the write; w:\"majority\" when a majority of data-bearing voters have it, journaled. A w:1 write the new primary never received is rolled back when the old primary rejoins. The default is majority since 5.0, except some sets with arbiters, such as primary-secondary-arbiter.",
      s: "In V.7 a 10 s partition rolled back 34,048 and 37,958 w:1 inserts, saved to rollback files that nothing reapplies; with majority, none. A failover with defaults stops writes for about 10.5 s (<code>electionTimeoutMillis</code> 10,000). Majority reads don't guarantee the latest value; linearizable reads do, at a majority round trip per read.",
      v: "<code>db.adminCommand({getDefaultRWConcern: 1})</code>; <code>rs.status()</code> for member optimes." },
    { id: "n9", p: 5, l: "m05-l08", e: ["mongo"], lv: "M", q: "What makes a bad MongoDB shard key?",
      m: "Low cardinality (chunks that can't split), a monotonically increasing ranged key (every insert goes to the last chunk, on one shard), or a key missing from the common queries (every query is scatter-gather).",
      s: "In V.8 a timestamp key sent all 360,000 inserts to one shard, and <code>{status: 1}</code> left one jumbo chunk with 80% of the orders. A hashed key spreads inserts but scatters range queries. The balancer balances data size, not load. Counts without a filter can include orphans left behind by migrations.",
      v: "<code>sh.status()</code>, <code>db.coll.getShardDistribution()</code>, and SINGLE_SHARD vs SHARD_MERGE in explain." },
    { id: "n10", p: 5, l: "m05-l10", e: ["cass"], lv: "M", q: "Cassandra's write and read paths in one breath?",
      m: "Write: append to the commit log, insert into the memtable, acknowledge; later flush to an immutable SSTable and merge SSTables by compaction. Read: merge the memtable and the SSTables that may hold the partition by timestamp; bloom filters and token ranges skip most files.",
      s: "<code>commitlog_sync: periodic</code> (every 10 s) acknowledges before the fsync, so a power loss can lose up to 10 s on that node while other replicas still have the writes. Deletes are tombstones kept for <code>gc_grace_seconds</code> (10 days); a query reading over 1,000 logs a warning and over 100,000 fails. Repair every table more often than gc_grace or deleted data comes back.",
      v: "<code>nodetool tablehistograms</code> (SSTables per read, partition sizes) and <code>nodetool tablestats</code> (tombstones per slice)." },
    { id: "n11", p: 5, l: "m05-l11", e: ["cass"], lv: "M", q: "Cassandra with RF 3: what do QUORUM writes and QUORUM reads give you?",
      m: "R + W &gt; N: 2 + 2 &gt; 3, so the replicas a read asks overlap the replicas that acknowledged the write, and a read that starts after the acknowledgement sees it. A write at ONE still goes to every replica; the level only sets how many acknowledgements the coordinator waits for.",
      s: "It isn't linearizable: a failed write isn't rolled back, concurrent writes resolve by client timestamp (a client clock 2 s behind silently loses its overwrites, V.11), and check-then-act needs a lightweight transaction (Paxos, 4 round trips in v1). Across datacenters use LOCAL_QUORUM; QUORUM with 3 + 3 replicas needs 4, so every request pays a WAN round trip. A timeout means unknown, not failed.",
      v: "<code>CONSISTENCY QUORUM</code> and <code>TRACING ON</code> in cqlsh to see which replicas answered." },
    { id: "n12", p: 5, l: "m05-l12", e: ["cass", "ddb"], lv: "M", q: "Model &lsquo;the last 50 messages in a chat room&rsquo; for Cassandra or DynamoDB.",
      m: "One table per query: <code>PRIMARY KEY ((room_id, day), message_id)</code> with <code>CLUSTERING ORDER BY (message_id DESC)</code>, where message_id is a timeuuid. Equality conditions form the partition key, order and ranges the clustering columns; the day bucket bounds partition size. Read today's bucket with LIMIT 50, then yesterday's if needed.",
      s: "A busy room is a hot partition that more nodes don't fix. Without the partition key, ALLOW FILTERING and secondary indexes fan out to the whole ring. In DynamoDB: partition key room, sort key <code>MSG#&lt;time&gt;#&lt;message id&gt;</code>; the unique suffix matters, because a put to an existing key overwrites silently (the V.12 fix). Per partition DynamoDB serves 3,000 read and 1,000 write units a second; items are at most 400 KB.",
      v: "Partition size percentiles in <code>nodetool tablehistograms</code>; DynamoDB throttling metrics per table and index." },
    { id: "n13", p: 5, l: "m05-l13", e: ["es", "pg"], lv: "M", q: "Why isn't a document found in Elasticsearch right after indexing it? Should search be your source of truth?",
      m: "Search is near real-time: a document becomes searchable after the next refresh, every second by default; GET by id sees it at once. Keep the primary database as the source of truth and feed Elasticsearch from it, so the index can always be rebuilt.",
      s: "<code>refresh=wait_for</code> makes a write wait for visibility; a shard with no searches for 30 s stops refreshing when <code>refresh_interval</code> isn't set. Feed it with an outbox or CDC, not dual writes, and check each bulk item: HTTP 200 can carry failed items (the V.13 relay fix). Rebuild by reindexing beside the old index and swapping an alias.",
      v: "<code>\"errors\": true</code> and per-item status in the bulk response; refresh and indexing stats in <code>_nodes/stats</code>." },

    /* ---------- Part VI: distributed data and system design ---------- */
    { id: "d1", p: 6, l: "m06-l01", e: ["any"], lv: "M", q: "Explain CAP correctly.",
      m: "When the network partitions, a replicated system must choose, for requests that need the other side, between refusing (consistency, meaning linearizability) and answering with possibly stale data (availability). Partitions aren't optional, so &lsquo;CA&rsquo; only describes a single node.",
      s: "C is linearizability, not ACID's C; A means every non-failing node answers, not an uptime figure. PACELC adds the everyday trade-off: else, latency or consistency (<code>remote_apply</code> cost 8.3 to 8.6 ms per commit at a 5 ms round trip in VI.1). Real systems choose per operation (Cassandra ONE, QUORUM, SERIAL), and a timed-out write is unknown, not failed.",
      v: "Cut the network between nodes (iptables or <code>docker network disconnect</code>) under load and check every acknowledged write afterwards." },
    { id: "d2", p: 6, l: "m06-l02", e: ["any"], lv: "M", q: "Linearizable, causal, read-your-writes, eventual: what's the difference?",
      m: "Linearizable: behaves like one copy in real time. Causal: everyone sees a cause before its effect; unrelated writes may appear in different orders. Read-your-writes: a client always sees its own writes (one of four session guarantees). Eventual: replicas converge if writes stop, with no promise about reads meanwhile.",
      s: "In a partition, eventual and monotonic reads stay available on any replica; read-your-writes and causal only for clients that stick to replicas with their writes; linearizable can't. Implement read-your-writes with LSN tokens on PostgreSQL or causally consistent sessions with majority reads and writes in MongoDB. R + W &gt; N isn't linearizable.",
      v: "Write, then read at once from a lagging replica, with and without the token." },
    { id: "d3", p: 6, l: "m06-l03", e: ["any"], lv: "M", q: "Why do consensus clusters have 3 or 5 members, and what does Raft guarantee?",
      m: "Decisions need a majority, and any two majorities share a member, so a committed decision is seen by the next election. N members tolerate N − (⌊N/2⌋ + 1) failures: 3 tolerate 1, 5 tolerate 2, and 4 still only 1.",
      s: "Raft: numbered terms with at most one leader each, randomized election timeouts, a vote only for candidates whose log is at least as up to date (so a winner holds every committed entry), and an entry committed once stored on a majority. Pre-vote and check-quorum stop a cut-off node from disrupting the cluster. In VI.3 an etcd failover took 1.0 to 1.7 s with a 1,000 ms election timeout. A read is linearizable only after the leader confirms it still leads.",
      v: "<code>etcdctl endpoint status -w table</code> (leader, raft term, index) on each member during a failover test." },
    { id: "d4", p: 6, l: "m06-l03", e: ["pg"], lv: "S", q: "How do you prevent split brain in a PostgreSQL HA setup?",
      m: "Let a consensus store decide who's primary (Patroni holding a leader key with a TTL in etcd) and fence the old primary: it demotes itself when it can't renew the key, and a watchdog or STONITH resets a node that can't demote.",
      s: "Patroni's timing rule, <code>loop_wait + 2 × retry_timeout ≤ ttl</code>, makes a primary demote before a replica can take the key. With asynchronous standbys a failover still loses acknowledged writes (757 to 775 per client in VI.3); <code>synchronous_mode</code> lost none. A paused primary woke up and acknowledged 9 more writes per client before demoting, which is why storage-side fencing tokens exist.",
      v: "<code>patronictl list</code>, and <code>pg_is_in_recovery()</code> on every node after a partition test: exactly one false." },
    { id: "d5", p: 6, l: "m06-l04", e: ["pg", "any"], lv: "M", q: "Your service writes to the database and then publishes to Kafka. What's wrong, and what's the fix?",
      m: "There's no shared transaction: commit-then-publish loses the event if the publish fails, publish-then-commit emits events for changes that never committed. Fix: a transactional outbox (write the event row in the same transaction, a relay publishes it) or CDC from the WAL.",
      s: "Delivery is then at least once, so consumers must be idempotent: an inbox table keyed by message id in the same transaction as the effect (VI.4: about 160 duplicates after four relay kills, zero lost, zero doubles with the inbox). The relay deletes by the ids it sent, not <code>id &lt;= max</code>, because sequences are assigned at insert, not at commit. Kafka's exactly-once doesn't cover a database side effect.",
      v: "Outbox lag (age of the oldest unsent row) and a duplicate counter on the consumer." },
    { id: "d6", p: 6, l: "m06-l04", e: ["pg", "any"], lv: "S", q: "Two-phase commit or a saga?",
      m: "2PC prepares every participant, then commits once all voted yes: atomic, but blocking, because a prepared participant that loses the coordinator holds its locks until the coordinator recovers. A saga is a chain of local transactions with a compensation for each step: no blocking, but no isolation between steps.",
      s: "An in-doubt PostgreSQL prepared transaction holds row locks and the xmin horizon and survives restarts; that's why <code>max_prepared_transactions</code> is 0 by default. A saga needs compensable steps before the pivot, retryable idempotent steps after it, countermeasures against the missing isolation (semantic locks, commutative updates), and an orchestrator that persists its log.",
      v: "<code>SELECT gid, prepared FROM pg_prepared_xacts</code>; the saga's state table for stuck instances." },
    { id: "d7", p: 6, l: "m06-l05", e: ["pg", "redis", "cass", "ddb"], lv: "M", q: "What is a hot row or hot key, and how do you fix one?",
      m: "One record that takes a large share of the writes or reads: a merchant's balance, a counter, a celebrity's timeline, a viral link. It serializes on one row lock, one Redis thread or one partition, so more hardware doesn't help.",
      s: "In VI.5 one merchant balance row capped payments at 900 to 1,500 a second against 6,400 to 8,300 without it. Fixes: split it (sub-accounts, counter slots summed on read), make writes append-only and aggregate later, buffer and flush, or cache hot reads closer to the app. A celebrity's posts are merged at read time instead of fanned out (one post was 67,000 timeline rows).",
      v: "Lock waits on one tuple (<code>Lock:transactionid</code> / <code>Lock:tuple</code>), Redis <code>--hotkeys</code> with an LFU policy, partition-level metrics in Cassandra or DynamoDB." },
    { id: "d8", p: 6, l: "m06-l05", e: ["any"], lv: "M", q: "&lsquo;Which database would you use for X?&rsquo; How do you structure the answer?",
      m: "Ask before naming: access patterns, invariants, read/write ratio and peaks, size and growth, query flexibility, what the team runs. Then name one primary store, the system of record, and add a derived store (cache, search, analytics) only for a measured need.",
      s: "Put numbers on the load and compare them with what one node does; name the cost of each extra store (pipeline, lag, backfill, on-call) and the signal that would make you change the design. A strong answer often ends at &lsquo;PostgreSQL plus one thing, for this measured reason&rsquo;.",
      v: "The back-of-the-envelope numbers checked against a load test of the real hot path." }
  ];

  /* ---------- the round ---------- */
  const store = makeStore("m07-l01");
  const GRADES = { s: "Senior", m: "Middle", p: "Partly", x: "Missed" };
  const GRADE_CLS = { s: "rf-g-s", m: "rf-g-m", p: "rf-g-p", x: "rf-g-x" };
  let grades = store.get("rf", {});            /* id -> { g, t } */
  const RF = { mode: "all", part: "0", eng: "all", lvl: "all", time: "60" };
  let deck = [], pos = 0, stage = 0, left = 60, ticking = false, timer = null, startedAt = 0, used = 0;

  function engOk(item) {
    if (RF.eng === "all") return true;
    if (RF.eng === "cass") return item.e.includes("cass") || item.e.includes("ddb");
    return item.e.includes(RF.eng);
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function buildDeck() {
    let d = Q.filter(it => (RF.part === "0" || String(it.p) === RF.part) && engOk(it) && (RF.lvl === "all" || it.lv === RF.lvl));
    if (RF.mode === "missed") d = d.filter(it => grades[it.id] && (grades[it.id].g === "x" || grades[it.id].g === "p"));
    if (RF.mode === "quick") d = shuffle(d.slice()).slice(0, 10);
    deck = d; pos = 0; resetCard();
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } ticking = false; }
  function resetCard() {
    stopTimer(); stage = 0; left = RF.time === "off" ? 0 : Number(RF.time); used = 0; renderCard();
  }
  function tick() {
    const now = Date.now();
    used += (now - startedAt) / 1000; startedAt = now;
    if (RF.time !== "off") {
      left = Math.max(0, Number(RF.time) - used);
      if (left <= 0) { stopTimer(); $("#rfLive").textContent = "Time is up."; if (stage === 0) { stage = 1; } renderCard(); return; }
    }
    renderTimer();
  }
  function startPause() {
    if (ticking) { tick(); stopTimer(); renderCard(); return; }
    if (RF.time !== "off" && left <= 0) return;
    ticking = true; startedAt = Date.now(); timer = setInterval(tick, 250); $("#rfLive").textContent = ""; renderCard();
  }
  function renderTimer() {
    const el = $("#rfTime"); if (!el) return;
    if (RF.time === "off") { el.innerHTML = '<span class="rf-clock">' + Math.round(used) + " s</span>"; return; }
    const total = Number(RF.time), frac = Math.max(0, Math.min(1, left / total));
    el.innerHTML = '<span class="rf-clock' + (left <= 10 ? " rf-low" : "") + '">' + Math.ceil(left) + ' s</span><span class="rf-bar" aria-hidden="true"><i style="width:' + (frac * 100).toFixed(1) + '%"></i></span>';
  }
  function tags(it) {
    return '<span class="rf-tag">Part ' + ROMAN[it.p] + '</span><a class="rf-tag rf-src" href="#' + it.l + '">From ' + ROMAN[it.p] + "." + Number(it.l.slice(5)) + "</a>" +
      it.e.map(e => '<span class="rf-tag rf-eng">' + ENG[e] + "</span>").join("") + '<span class="rf-tag rf-lv">' + LVL[it.lv] + "</span>";
  }
  function renderCard() {
    const box = $("#rfCard");
    if (!deck.length) {
      box.innerHTML = '<p class="rf-empty">' + (RF.mode === "missed" ? "Nothing marked missed or partly in this selection yet. Run a round first, or pick another filter." : "No questions match these filters.") + "</p>";
      $("#rfPos").textContent = "0 / 0"; renderMap(); return;
    }
    const it = deck[pos], g = grades[it.id];
    let h = '<div class="rf-head"><span class="rf-num">' + (pos + 1) + " / " + deck.length + '</span><span class="rf-tags">' + tags(it) + "</span></div>";
    h += '<p class="rf-q">' + it.q + "</p>";
    h += '<div class="rf-timer"><div id="rfTime"></div><button type="button" class="btn sm" id="rfGo">' + (ticking ? "Pause" : (used > 0 ? "Resume" : "Start the clock")) + "</button></div>";
    if (stage >= 1) h += '<div class="rf-ans rf-mid"><span class="eyebrow">Middle answer</span><p>' + it.m + "</p></div>";
    if (stage >= 2) h += '<div class="rf-ans rf-sen"><span class="eyebrow">What a Senior adds</span><p>' + it.s + "</p></div>";
    if (stage >= 3) h += '<div class="rf-ans rf-ver"><span class="eyebrow">How you would check it</span><p>' + it.v + "</p></div>";
    const nextLabel = ["Show the Middle answer", "Show the Senior layer", "Show how to check it"][stage];
    h += '<div class="rf-actions">' + (stage < 3 ? '<button type="button" class="btn sm primary" id="rfReveal">' + nextLabel + "</button>" : "") +
      '<button type="button" class="btn sm" id="rfPrev"' + (pos === 0 ? " disabled" : "") + '>Previous</button><button type="button" class="btn sm" id="rfNext"' + (pos >= deck.length - 1 ? " disabled" : "") + ">Next</button></div>";
    if (stage >= 1) {
      h += '<div class="rf-grade" role="group" aria-label="How did your answer compare?"><span class="small muted">How did your answer compare?</span>' +
        Object.keys(GRADES).map(k => '<button type="button" class="btn sm rf-gbtn ' + GRADE_CLS[k] + '" data-g="' + k + '" aria-pressed="' + String(!!(g && g.g === k)) + '">' +
          { s: "Got the Senior layer", m: "Got the Middle answer", p: "Partly", x: "Missed it" }[k] + "</button>").join("") + "</div>";
    }
    if (g) h += '<p class="small muted rf-last">Last time: ' + GRADES[g.g] + (g.t ? ", " + g.t + " s" : "") + ".</p>";
    box.innerHTML = h;
    $("#rfPos").textContent = (pos + 1) + " / " + deck.length;
    renderTimer();
    $("#rfGo").addEventListener("click", startPause);
    if ($("#rfReveal")) $("#rfReveal").addEventListener("click", () => { if (stage === 0 && ticking) { tick(); stopTimer(); } stage++; renderCard(); const r = $("#rfCard .rf-ans:last-of-type"); if (r) r.setAttribute("tabindex", "-1"); });
    $("#rfPrev").addEventListener("click", () => { if (pos > 0) { pos--; resetCard(); } });
    $("#rfNext").addEventListener("click", () => { if (pos < deck.length - 1) { pos++; resetCard(); } });
    box.querySelectorAll(".rf-gbtn").forEach(b => b.addEventListener("click", () => {
      grades[it.id] = { g: b.dataset.g, t: Math.round(used) || 0 }; store.set("rf", grades);
      $("#rfLive").textContent = "Saved: " + GRADES[b.dataset.g] + ".";
      if (pos < deck.length - 1) { pos++; resetCard(); } else { renderCard(); }
      renderMap();
    }));
    renderMap();
  }

  /* coverage map: one cell per question, a row per part */
  function renderMap() {
    const svg = $("#rfMap"); if (!svg) return;
    const rows = [1, 2, 3, 4, 5, 6], cw = 40, ch = 30, x0 = 196, y0 = 20;
    const cur = deck.length ? deck[pos].id : null, inDeck = new Set(deck.map(d => d.id));
    let h = "";
    rows.forEach((p, r) => {
      const items = Q.filter(it => it.p === p), y = y0 + r * (ch + 10);
      h += '<text x="0" y="' + (y + 19) + '" class="sv-small">' + PARTS[p] + "</text>";
      items.forEach((it, c) => {
        const g = grades[it.id], x = x0 + c * (cw + 4);
        const cls = "rf-cell" + (g ? " " + GRADE_CLS[g.g] : "") + (inDeck.has(it.id) ? "" : " rf-out") + (it.id === cur ? " rf-cur" : "");
        h += '<g class="' + cls + '" data-id="' + it.id + '" tabindex="0" role="button" aria-label="' + esc(it.q.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "'")) + (g ? ", " + GRADES[g.g] : ", not answered") + '">' +
          '<rect x="' + x + '" y="' + y + '" width="' + cw + '" height="' + ch + '" rx="5"/><text x="' + (x + cw / 2) + '" y="' + (y + 19) + '" text-anchor="middle">' + (c + 1) + "</text></g>";
      });
    });
    svg.innerHTML = h;
    svg.querySelectorAll(".rf-cell").forEach(cell => {
      const go = () => {
        const id = cell.dataset.id; let i = deck.findIndex(d => d.id === id);
        if (i < 0) { RF.mode = "all"; RF.part = "0"; RF.eng = "all"; RF.lvl = "all"; syncSegs(); buildDeck(); i = deck.findIndex(d => d.id === id); }
        pos = i; resetCard(); $("#rfCard").scrollIntoView({ block: "nearest" });
      };
      cell.addEventListener("click", go);
      cell.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    const all = Object.values(grades), n = (k) => all.filter(g => g.g === k).length;
    const timed = all.filter(g => g.t > 0), avg = timed.length ? Math.round(timed.reduce((a, g) => a + g.t, 0) / timed.length) : 0;
    $("#rfSum").innerHTML = kpi("Answered", all.length + " of " + Q.length) + kpi("Senior layer", n("s"), "", "rf-k-s") + kpi("Middle answer", n("m"), "", "rf-k-m") +
      kpi("Partly", n("p"), "", "rf-k-p") + kpi("Missed", n("x"), "", "rf-k-x") + kpi("Average time", timed.length ? avg + " s" : "&mdash;", "to reveal, for timed answers");
  }
  function kpi(k, v, s, cls) { return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>"; }

  const segSet = {};
  function seg(id, key) {
    const el = $("#" + id), btns = Array.from(el.querySelectorAll("button"));
    const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
    btns.forEach(b => b.addEventListener("click", () => { RF[key] = b.dataset.v; set(b.dataset.v); buildDeck(); }));
    set(RF[key]); segSet[key] = set;
  }
  function syncSegs() { Object.keys(segSet).forEach(k => segSet[k](RF[k])); }

  /* ---------- rubric grader ---------- */
  const RUB = ["Mechanism", "Trade-off", "Production signal", "How to verify"];
  const RB = [
    { q: "Why can an Index Only Scan in PostgreSQL still read the table?", a: [
      { t: "Because the index can be corrupted, so PostgreSQL double-checks the rows in the table.", has: [0, 0, 0, 0], verdict: "Wrong mechanism. Nothing is double-checked for corruption; the heap is read for visibility." },
      { t: "Index entries carry no visibility information, so PostgreSQL reads the heap page unless the visibility map marks it all-visible. VACUUM sets those bits, so a table with many recent updates fetches from the heap a lot and the index-only scan loses its advantage.", has: [1, 1, 0, 0], verdict: "A solid Middle answer: the mechanism and its cost, but nothing about how you'd notice or prove it." },
      { t: "Index entries carry no visibility, so the heap is skipped only for all-visible pages, which VACUUM marks; after an update burst most pages lose the bit. You'd see Heap Fetches climb in EXPLAIN ANALYZE and relallvisible fall behind relpages in pg_class. I'd confirm with EXPLAIN before and after a VACUUM, then lower that table's autovacuum scale factor.", has: [1, 1, 1, 1], verdict: "Senior: the same mechanism in fewer words, plus the signal (Heap Fetches, relallvisible) and a check (EXPLAIN around a VACUUM)." }] },
    { q: "Is a read replica a backup?", a: [
      { t: "No. A replica copies every change within milliseconds, including a bad DELETE, so it protects against losing a server but not against a bad write.", has: [1, 1, 0, 0], verdict: "Middle: the right answer and why, in two sentences." },
      { t: "Yes, as long as the replica is in another region.", has: [0, 0, 0, 0], verdict: "Wrong: distance doesn't stop a bad write from replicating." },
      { t: "No: it replays a bad DELETE a moment later. For bad writes you need point-in-time recovery, a base backup plus archived WAL restored beside production to just before the bad transaction. I watch failed_count and last_archived_time in pg_stat_archiver, and the proof is a scheduled restore drill; how long it takes is our real RTO.", has: [1, 1, 1, 1], verdict: "Senior: mechanism, the alternative and its cost, the signal it is healthy, and how you'd prove it works." }] },
    { q: "What happens when Redis reaches maxmemory?", a: [
      { t: "Redis starts evicting the least recently used keys.", has: [0, 0, 0, 0], verdict: "Wrong as a general statement: the default policy is noeviction, which rejects writes. LRU happens only if you configure it." },
      { t: "It depends on maxmemory-policy. The default, noeviction, rejects writes with an OOM error; allkeys-lru or allkeys-lfu evict any key; volatile policies evict only keys with a TTL. LFU keeps steadily popular keys, LRU adapts faster when popularity shifts.", has: [1, 1, 0, 0], verdict: "Middle: correct mechanism and the main trade-off." },
      { t: "With the default noeviction, writes fail with OOM; with an allkeys policy Redis samples keys and evicts the best candidate. volatile-lru only evicts keys with a TTL, so a cache full of keys without TTLs behaves like noeviction. I'd watch evicted_keys and error replies in INFO stats against used_memory, and check the policy with CONFIG GET on the real instance, not the docs.", has: [1, 1, 1, 1], verdict: "Senior: the trap (volatile without TTLs), the signals and a check on the live instance." }] }
  ];
  let rbQ = 0;
  const rbTicks = {};
  function renderRb() {
    const it = RB[rbQ];
    let h = '<p class="rb-q"><b>Question.</b> ' + it.q + "</p>";
    it.a.forEach((a, i) => {
      const key = rbQ + ":" + i, t = rbTicks[key] || [0, 0, 0, 0], shown = rbTicks[key + ":c"];
      h += '<div class="rb-ans"><p class="rb-t"><b>Answer ' + "ABC"[i] + ".</b> " + a.t + '</p><div class="rb-boxes" role="group" aria-label="What answer ' + "ABC"[i] + ' covers">' +
        RUB.map((r, j) => {
          const right = shown ? (a.has[j] === t[j] ? " rb-right" : " rb-wrong") : "";
          return '<label class="check' + right + '"><input type="checkbox" data-k="' + key + '" data-j="' + j + '"' + (t[j] ? " checked" : "") + "> " + r + "</label>";
        }).join("") + "</div>" +
        (shown ? '<p class="rb-verdict"><b>Covers:</b> ' + (a.has.some(Boolean) ? RUB.filter((r, j) => a.has[j]).join(", ") : "nothing usable") + ". " + a.verdict + "</p>" : "") + "</div>";
    });
    h += '<div class="sim-buttons"><button type="button" class="btn sm primary" id="rbCheck">Check my ticks</button><button type="button" class="btn sm" id="rbClear">Clear</button></div>';
    $("#rbBox").innerHTML = h;
    $("#rbBox").querySelectorAll("input[type=checkbox]").forEach(cb => cb.addEventListener("change", () => {
      const k = cb.dataset.k, arr = rbTicks[k] || [0, 0, 0, 0]; arr[Number(cb.dataset.j)] = cb.checked ? 1 : 0; rbTicks[k] = arr;
    }));
    $("#rbCheck").addEventListener("click", () => {
      let right = 0; RB[rbQ].a.forEach((a, i) => { const t = rbTicks[rbQ + ":" + i] || [0, 0, 0, 0]; rbTicks[rbQ + ":" + i + ":c"] = 1; a.has.forEach((v, j) => { if (v === t[j]) right++; }); });
      renderRb(); $("#rbOut").textContent = right + " of 12 ticks match the model grading.";
    });
    $("#rbClear").addEventListener("click", () => { RB[rbQ].a.forEach((a, i) => { delete rbTicks[rbQ + ":" + i]; delete rbTicks[rbQ + ":" + i + ":c"]; }); $("#rbOut").textContent = ""; renderRb(); });
  }

  /* ---------- practice ---------- */
  const CARDS = [
    ["Write-ahead log (WAL, redo log)", "An append-only record of every change, made durable before the changed page is. COMMIT waits for it; recovery replays it."],
    ["Checkpoint", "Writes every page dirty at its start and records a redo point, so recovery starts there and older log can be recycled."],
    ["MVCC", "Writers create new row versions; each reader picks versions from its snapshot, so readers and writers don't block each other."],
    ["xmin horizon", "The oldest snapshot or transaction id still in use in a PostgreSQL cluster. VACUUM can't remove versions that died after it."],
    ["HOT update", "A PostgreSQL update that adds no index entries: no indexed column changed and the new version fit on the same page."],
    ["Visibility map", "Two bits per heap page: all-visible and all-frozen. Index-only scans skip all-visible pages; VACUUM sets the bits."],
    ["Write skew", "Two transactions check the same condition, each writes a different row, and together they break the rule. Snapshot isolation allows it."],
    ["Phantom read", "The same condition returns a different set of rows within one transaction, because rows were inserted or deleted."],
    ["Next-key lock", "InnoDB lock on an index record plus the gap before it, taken by locking reads at Repeatable Read to stop inserts into the range."],
    ["SSI", "Serializable Snapshot Isolation (PostgreSQL Serializable): snapshots plus read/write dependency tracking; aborts one transaction of a dangerous cycle (40001)."],
    ["Replication slot", "Makes the primary keep WAL until a consumer confirms it. Protects a lagging standby; an abandoned slot fills the disk."],
    ["Point-in-time recovery", "A base backup plus archived WAL replayed to a chosen target (time, xid, LSN), usually just before a bad transaction."],
    ["PgBouncer transaction mode", "A server connection is lent to a client only for one transaction. Multiplexes many clients; breaks session state."],
    ["Listpack", "Redis's compact encoding for small hashes, sets, sorted sets and list nodes: one contiguous block, no pointers."],
    ["Fencing token", "A number that grows with each lock or leader change, checked by the resource on every write so a stale holder is rejected."],
    ["Quorum", "A majority, ⌊N/2⌋ + 1. Any two quorums share a member, so a decision made by one is seen by the next."],
    ["Tombstone", "A timestamped delete marker in an LSM store, kept for gc_grace_seconds (10 days in Cassandra) so replicas can't resurrect the data."],
    ["Bloom filter", "Answers &lsquo;definitely not here&rsquo; or &lsquo;maybe here&rsquo; for a key, so point reads skip most SSTables. No help for ranges."],
    ["Transactional outbox", "An event row written in the same transaction as the change; a relay publishes it. At least once, never lost."],
    ["Idempotency key", "A client-generated key sent with every retry of one action; the server stores it with the result and replays the result for repeats."]
  ];

  const QS = [
    { id: "senior", type: "single", diff: 2, stem: "<p>A candidate answers &lsquo;Why is a long-running transaction dangerous in PostgreSQL?&rsquo; with: &lsquo;It holds back the xmin horizon, so VACUUM can't remove dead versions and tables bloat.&rsquo; Which addition moves it from a Middle to a Senior answer?</p>",
      options: [["A definition of MVCC and its history.", "Background, not depth. The answer already has the mechanism; it lacks the signal and the check."],
        ["&lsquo;I'd sort pg_stat_activity by xact_start and look at backend_xmin; VACUUM VERBOSE would report dead but not yet removable rows, and I'd set idle_in_transaction_session_timeout.&rsquo;", "Correct. A production signal, a way to verify it, and a guard rail: the two rubric items the Middle answer lacks."],
        ["&lsquo;Long transactions are bad practice and should be avoided.&rsquo;", "An opinion with no mechanism, signal or check. It adds nothing."],
        ["&lsquo;The same thing happens in every database.&rsquo;", "Not true in that form (InnoDB holds back purge, not vacuum, and doesn't slow writers), and it's not depth."]], correct: [1],
      explain: "<p>The rubric is mechanism, trade-off, production signal, verification step. A Middle answer usually has the first two; the Senior layer is how you would see it in production and prove it.</p>" },
    { id: "iso", type: "single", diff: 1, stem: "<p>What are the default isolation levels of PostgreSQL and MySQL InnoDB?</p>",
      options: [["Both Serializable.", "Neither defaults to Serializable; both allow write skew by default."],
        ["PostgreSQL Read Committed, InnoDB Repeatable Read.", "Correct. We read <code>default_transaction_isolation = read committed</code> on PostgreSQL 18.7; InnoDB's default is REPEATABLE READ."],
        ["PostgreSQL Repeatable Read, InnoDB Read Committed.", "Swapped."],
        ["Both Read Committed.", "InnoDB defaults to Repeatable Read, which is why its SELECT and UPDATE in one transaction can see different data."]], correct: [1],
      explain: "<p>Knowing the defaults matters because most application code runs at them: neither prevents write skew, and InnoDB's Repeatable Read adds gap locks.</p>" },
    { id: "sync", type: "single", diff: 2, stem: "<p>PostgreSQL has one synchronous standby and <code>synchronous_commit = on</code>. What does COMMIT wait for?</p>",
      options: [["Only the local WAL flush.", "That's <code>local</code>. With a synchronous standby and <code>on</code>, the standby's flush is included."],
        ["The local flush and the standby's flush to disk.", "Correct. Not the standby's replay, so a read on that standby right afterwards can still miss the row."],
        ["The standby's replay, so reads there are always fresh.", "That's <code>remote_apply</code>, which pays for the replay on every commit."],
        ["Nothing: synchronous replication is asynchronous until a failover.", "No; that describes MySQL semi-sync after its timeout, not PostgreSQL."]], correct: [1],
      explain: "<p>The levels, weakest to strongest: off, local, remote_write, on, remote_apply. Only remote_apply gives read-your-writes on the standby.</p>" },
    { id: "skip", type: "single", diff: 3, stem: "<p>A table has an index on <code>(kind, user_id)</code>, and <code>kind</code> has three distinct values. On PostgreSQL 18, what can <code>WHERE user_id = 4242</code> do?</p>",
      options: [["Nothing but a sequential scan: the leftmost column has no condition.", "True before PostgreSQL 18. Version 18 adds skip scan."],
        ["Use the index with a skip scan, one search per distinct kind.", "Correct. Our check printed <code>Index Searches: 5</code> for this query on 300,000 rows: one per kind plus the boundaries between them."],
        ["Use the index only if user_id is unique.", "Uniqueness isn't the condition; few distinct values in the leading column is."],
        ["Rebuild the index with user_id first automatically.", "PostgreSQL never reorders an index's columns."]], correct: [1],
      explain: "<p>Skip scan pays only when the leading column has few distinct values. With thousands of them, an index that starts with user_id is still the answer.</p>" },
    { id: "evict", type: "single", diff: 1, stem: "<p>Redis 8.12 with default settings fills up to its <code>maxmemory</code>. What happens to new writes?</p>",
      options: [["The least recently used keys are evicted.", "Only with an allkeys-lru policy, which isn't the default."],
        ["They fail with an OOM error, because the default policy is noeviction.", "Correct. We read <code>maxmemory-policy noeviction</code> on redis:8.12.2, and with a 4 MB limit 80 of 100 writes of 100 KB failed."],
        ["Redis spills the extra keys to disk.", "Redis doesn't page keys to disk; persistence is a copy, not overflow space."],
        ["Keys with a TTL expire early.", "Expiry doesn't speed up; only a volatile-* policy evicts TTL keys first."]], correct: [1],
      explain: "<p>For a cache, set an allkeys policy (LRU or LFU) explicitly. For a store whose keys must not vanish, noeviction plus alerting is right.</p>" },
    { id: "wc", type: "single", diff: 2, stem: "<p>What is MongoDB's default write concern on a three-member replica set with no arbiters (MongoDB 5.0 and later)?</p>",
      options: [["w: 1", "That's the implicit default only for sets with arbiters where data-bearing voters don't exceed a majority (for example PSA)."],
        ["w: \"majority\"", "Correct. <code>getDefaultRWConcern</code> on mongo:9.0.9 returned <code>w: 'majority'</code>, source implicit."],
        ["w: 0", "Unacknowledged writes were never the default."],
        ["w: 3", "Waiting for all three members isn't a default and would stall when one is down."]], correct: [1],
      explain: "<p>Before 5.0 the default was w: 1, which is why older answers say otherwise. With w: 1, writes acknowledged by a primary that then loses its majority are rolled back.</p>" },
    { id: "rwn", type: "multi", diff: 2, stem: "<p>Cassandra, one datacenter, replication factor 3. Which write / read consistency pairs guarantee that a read started after an acknowledged write sees it? Choose all.</p>",
      options: [["QUORUM / QUORUM", "Correct: 2 + 2 &gt; 3."], ["ONE / ALL", "Correct: 1 + 3 &gt; 3."], ["ALL / ONE", "Correct: 3 + 1 &gt; 3, but a write then fails whenever one replica is down."], ["ONE / QUORUM", "1 + 2 = 3, not more than 3: the read can miss the one replica that has the write."]], correct: [0, 1, 2],
      explain: "<p>R + W &gt; N makes the sets overlap. It still isn't linearizable: failed writes aren't rolled back and timestamps decide concurrent writes.</p>" },
    { id: "quorum", type: "numeric", diff: 1, stem: "<p>How many member failures can a 5-member Raft or etcd cluster tolerate and still elect a leader?</p>", answer: 2, tol: 0, unit: "members",
      mistakes: { 3: "A majority of 5 is 3, so 3 must stay up: 5 − 3 = 2 can fail.", 4: "Then only one is left, which isn't a majority of 5.", 1: "That's what 3 or 4 members tolerate." },
      explain: "<p>N − (⌊N/2⌋ + 1) = 5 − 3 = 2. This is why clusters have an odd number of members: 4 tolerate no more failures than 3.</p>" },
    { id: "clock", type: "single", diff: 2, stem: "<p>You're 50 seconds into a one-minute answer and haven't said what your choice costs. What's the best move?</p>",
      options: [["Keep explaining the mechanism in more detail; depth impresses.", "Running past the minute without the trade-off is the most common failure of the format."],
        ["Give the trade-off in one sentence, then offer to go deeper on the mechanism or the production side.", "Correct. Close the rubric, then let the interviewer steer the follow-up."],
        ["Stop and ask whether you should continue.", "Better than rambling, but you leave out the trade-off the question was testing."],
        ["Mention every engine you know that does something similar.", "Breadth without the trade-off reads as reciting."]], correct: [1],
      explain: "<p>In a rapid-fire round the interviewer has a list to get through. A complete short answer plus an offer beats a long incomplete one.</p>" },
    { id: "order", type: "order", diff: 1, stem: "<p>Put the parts of a one-minute Senior answer in order.</p>",
      items: ["The answer in one sentence", "The mechanism", "The trade-off or cost", "The production signal", "How you would verify it"], start: [3, 0, 4, 2, 1],
      explain: "<p>Answer first, so the interviewer knows you know; then why; then what it costs; then how it shows up in production and how you'd prove it. A Middle answer usually stops after the trade-off, around 30 seconds.</p>" }
  ];

  const OES = [
    { id: "mvcc", code: "W", label: "Why / mechanism", diff: 2, prompt: "Explain MVCC in 15 seconds. Then explain it again in 60.",
      model: "<p><b>15 seconds:</b> writers create new row versions instead of overwriting them in place where readers can see, and each reader picks the versions committed when its snapshot was taken, so readers and writers don't block each other.</p><p><b>60 seconds:</b> add where old versions live and what that costs. PostgreSQL keeps the new version in the heap next to the old one, marked by xmin and xmax, and VACUUM removes dead versions once no snapshot needs them; the cost is bloat and vacuum work, the benefit instant rollback. InnoDB updates in place and keeps old values in the undo log, from which readers rebuild older versions; purge cleans it. In both, one long transaction holds back cleanup for everyone: in PostgreSQL you'd see &lsquo;dead but not yet removable&rsquo; in VACUUM VERBOSE and an old backend_xmin in pg_stat_activity.</p>",
      must: ["New versions instead of overwriting", "Snapshot picks the visible version; readers and writers don't block", "Where old versions live in at least one engine"],
      nice: ["The cost: bloat and VACUUM, or undo and purge"], senior: ["A production signal of a held-back horizon and how to check it"],
      flags: ["The 15-second version runs over 30 seconds", "Says MVCC means no locks at all (writers still lock rows)"],
      follow: ["Then why do writers still wait for each other?", "What does a long transaction do in InnoDB that it doesn't do in PostgreSQL?"] },
    { id: "unknown", code: "D", label: "Design / debugging", diff: 2, prompt: "You're asked a rapid-fire question you can't answer with confidence, say about a feature of an engine you've never run. What do you say?",
      model: "<p>Say so in one sentence, then reason in the open from what you do know, and say how you'd check. For example: &lsquo;I haven't run it in production. From how it's described, it's distributed SQL on a consensus protocol, so I'd expect writes to need a majority of replicas and cross-range transactions to cost extra round trips. I'd confirm in its docs and with a quick test of commit latency across regions.&rsquo; That shows mechanism-level thinking and honesty, which is what the question is probing. Never invent a number or a default: an interviewer who knows will stop trusting the rest of your answers.</p>",
      must: ["Admits the gap in one sentence", "Reasons from known mechanisms, labelled as inference", "Says how to verify"],
      nice: ["Connects to a system you do know well"], senior: ["Names the one experiment that would settle it"],
      flags: ["Bluffs a specific number or default", "Says only &lsquo;I don't know&rsquo; and stops"],
      follow: ["What would you expect its default isolation level to be, and why?", "How would you test that in 15 minutes?"] },
    { id: "sync", code: "C", label: "Comparison", diff: 2, prompt: "Should we use synchronous replication? Give a Middle answer, then the Senior version.",
      model: "<p><b>Middle:</b> synchronous replication makes COMMIT wait for a standby, so a failover loses no acknowledged transaction; the cost is a network round trip on every commit and stalled writes if the only synchronous standby disappears. Asynchronous is faster but loses the last acknowledged commits on failover.</p><p><b>Senior:</b> it depends on what losing a few seconds of commits costs. For a payments ledger, yes, with at least two candidates (<code>ANY 1 (s1, s2)</code>) so one slow standby doesn't stop writes, and standbys close enough that the round trip is a millisecond or two. Know what <code>on</code> waits for: the standby's flush, not replay, so it doesn't give read-your-writes on the standby (that's <code>remote_apply</code>). Signal: commit latency and <code>sync_state</code> in <code>pg_stat_replication</code>; verify by killing the primary under load and checking every acknowledged write on the new one. Pair it with fencing (Patroni with <code>synchronous_mode</code>) or a failover can still promote a standby that wasn't synchronous.</p>",
      must: ["No acknowledged loss on failover vs a round trip per commit", "Writes stall when the synchronous standby is gone"],
      nice: ["Quorum (ANY) or several candidates"], senior: ["on waits for flush, not replay", "A failover test that checks acknowledged writes"],
      flags: ["Says synchronous replication gives consistent reads on standbys", "No mention of what happens when the standby is down"],
      follow: ["What does MySQL semi-sync do when the replica stops answering?", "How far apart can the standby be?"] },
    { id: "pushback", code: "D", label: "Design / debugging", diff: 3, prompt: "The interviewer says: &lsquo;PostgreSQL's Repeatable Read allows phantom reads, right? The SQL standard says so.&rsquo; You believe that's wrong. Respond.",
      model: "<p>Agree with the true part, correct the rest with the mechanism, and offer a check: &lsquo;The standard allows phantoms at Repeatable Read, but PostgreSQL implements it as snapshot isolation: the whole transaction reads one snapshot, so a repeated query returns the same rows even if others insert. What it does allow is write skew, and a second writer of the same row gets a serialization failure. I could show it with two sessions: insert in one, re-run the query in the other.&rsquo; Stay calm and specific; interviewers sometimes push back on purpose to see whether you can hold a correct position with evidence.</p>",
      must: ["The standard allows phantoms at Repeatable Read", "PostgreSQL's Repeatable Read is snapshot isolation and doesn't show them"],
      nice: ["What it does allow: write skew"], senior: ["Offers a two-session experiment"],
      flags: ["Gives in to a wrong statement to please the interviewer", "Argues without a mechanism"],
      follow: ["Then what does Serializable add in PostgreSQL?", "What does MySQL's Repeatable Read do about phantoms?"] },
    { id: "chain", code: "W", label: "Why / mechanism", diff: 2, prompt: "A chain: &lsquo;What is an index?&rsquo; &rarr; &lsquo;What about a composite index?&rsquo; &rarr; &lsquo;Why isn't mine used?&rsquo; &rarr; &lsquo;How would you prove it?&rsquo; Answer each link in two sentences.",
      model: "<p><b>Index:</b> a separate sorted structure (usually a B+tree) from key values to rows, so a lookup reads a few pages instead of the table; every write must maintain it. <b>Composite:</b> sorted by the first column, then the next, so it serves equality on a prefix plus a range or sort on the next column; order columns equality, sort, range. <b>Not used:</b> too many rows match, the condition hides the column (a cast or function), the estimate is wrong, or the leading column has no condition (PostgreSQL 18 can skip-scan when it has few values). <b>Prove it:</b> <code>EXPLAIN (ANALYZE, BUFFERS)</code>, compare estimated with actual rows, then force the other plan in a session with <code>enable_seqscan = off</code> and compare buffers and time.</p>",
      must: ["Each link answered in about two sentences", "Leftmost prefix and column order"],
      nice: ["The four reasons an index is ignored"], senior: ["A concrete proof with EXPLAIN and a forced alternative"],
      flags: ["Spends the whole minute on the first link", "Says the planner is &lsquo;just wrong&rsquo; without a check"],
      follow: ["What does INCLUDE change?", "Why can a new index make updates slower?"] }
  ];

  const WRONG = [
    ["CAP means you pick two of three.", "Partitions aren't optional. CAP says what a replicated system must give up during a partition: consistency (linearizability) or availability, per request."],
    ["NoSQL databases don't have transactions.", "MongoDB has multi-document transactions; Cassandra has atomic partition writes and lightweight transactions; Redis has MULTI/EXEC and scripts. The question is the unit of atomicity."],
    ["An index always makes a query faster.", "Not when most rows match, and every write pays for it. In PostgreSQL an index on an updated column also stops HOT updates."],
    ["COMMIT means the data is in the table files.", "It means the log record is durable. Pages are written later; recovery replays the log."],
    ["Our replicas are our backup.", "Replicas copy a bad DELETE within milliseconds. Bad writes need point-in-time recovery from backups plus archived log."],
    ["Serializable runs transactions one at a time.", "It guarantees the result equals some serial order. PostgreSQL runs them concurrently and aborts one of a dangerous cycle (SSI)."],
    ["Repeatable Read prevents every anomaly.", "PostgreSQL's Repeatable Read is snapshot isolation and still allows write skew."],
    ["QUORUM reads and writes make Cassandra strongly consistent.", "They make reads see acknowledged writes. Failed writes aren't rolled back, timestamps decide concurrent writes, and check-then-act needs a lightweight transaction."],
    ["Redis is single-threaded, so it can only ever use one core.", "Command execution is single-threaded; I/O threads, background threads and the fork use other cores, and Cluster scales out across processes."],
    ["The write timed out, so it failed: retry it.", "A timeout is an unknown outcome. Retry only idempotent writes, or check first."],
    ["VACUUM gives the space back to the operating system.", "Plain VACUUM only makes space reusable (and truncates empty pages at the end). Shrinking needs a rewrite: VACUUM FULL, CLUSTER or pg_repack."],
    ["More connections give more throughput.", "Only as many queries run at once as there are cores; past that, extra connections add queueing and memory. Pool to the cores."],
    ["Reciting a definition for the whole minute.", "Definitions are the first 10 seconds. The round tests whether you know why it works, what it costs and how you'd see it in production."],
    ["Quoting a default or a number you aren't sure of.", "One wrong number makes the interviewer doubt the rest. Say &lsquo;about&rsquo;, or say how you'd check it."]
  ];

  Course.lesson({
    id: "m07-l01",
    setup() {
      seg("rfMode", "mode"); seg("rfPart", "part"); seg("rfEng", "eng"); seg("rfLvl", "lvl");
      const tset = (v) => $("#rfTimeSeg").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
      $("#rfTimeSeg").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { RF.time = b.dataset.v; tset(b.dataset.v); resetCard(); }));
      tset(RF.time);
      $("#rfShuffle").addEventListener("click", () => { shuffle(deck); pos = 0; resetCard(); });
      $("#rfReset").addEventListener("click", () => { if (!window.confirm("Clear every saved grade for this round?")) return; grades = {}; store.set("rf", grades); buildDeck(); });
      buildDeck();
      const rbSeg = $("#rbPick"), rbBtns = Array.from(rbSeg.querySelectorAll("button"));
      const rbSet = (v) => rbBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
      rbBtns.forEach(b => b.addEventListener("click", () => { rbQ = Number(b.dataset.v); rbSet(rbQ); $("#rbOut").textContent = ""; renderRb(); }));
      rbSet(0); renderRb();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + w[1] + "</div></div>").join("");
      Course.onCleanup(stopTimer);
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
