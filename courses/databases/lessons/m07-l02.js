/* Lesson VII.2 (m07-l02): Debugging scenarios.
 * Widget: the incident room (ir): six incidents, each reproduced and recorded twice on 2026-12-23 (postgres:18.7, redis:8.12.2,
 * mongo:9.0.9, cassandra:5.0.9). Each check reveals the recorded output (trimmed for width only) and what it tells you;
 * then the reader commits to a diagnosis and compares their path with a strong one. Results are saved in this browser.
 * Every number in the outputs is from those runs (run 1 unless a check says otherwise); see LOG.md. */
(function () {
  const { $, escapeHTML, makeStore } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  /* id, title, eng, prompt, given (what the interviewer tells you up front),
     checks: { id, label, min (minutes it would take), out (recorded output), read (what it tells you), kind: "key" | "useful" | "trap" | "rule" },
     strong: ids of a strong path, options: { t, ok, why }, model: { cause, mitigate, fix, prevent, say } */
  const INC = [
    /* ---------- 1. p99 after a deploy ---------- */
    { id: "deploy", title: "p99 latency doubled after a deploy", eng: "PostgreSQL 18.7",
      prompt: "&ldquo;Our p99 latency on the orders service more than doubled right after this afternoon's deploy. The median looks fine. What's going on?&rdquo;",
      given: "Two cores, 4 million orders, a steady 3,000 requests a second. The service runs two queries: a primary-key lookup (almost all traffic) and a customer's order history (about 1 request in 4,000).",
      checks: [
        { id: "lat", label: "Latency by percentile and endpoint, before and after", min: 2, kind: "useful",
          out: "                    p50      p95      p99      p99.9\nbefore the deploy   0.21 ms  0.33 ms  0.44 ms  2.06 ms\nafter the deploy    0.19 ms  0.34 ms  1.82 ms  4.36 ms\n\nby endpoint, after the deploy:\nprimary-key lookup  p50 0.19 ms   p99 1.78 ms   (before: p99 0.44 ms)   179,178 requests\norder history       p50 209 ms    p99 354 ms    (before: p50 0.52 ms)        56 requests\n(run 2: p99 0.46 -> 1.84 ms overall)",
          read: "The median didn't move; the tail grew four times. Order history is now 400 times slower, but it's only 56 requests a minute. The endpoint that pages is the primary-key lookup, which the deploy didn't touch: its own p99 quadrupled. Something shared (CPU, a lock, I/O, the pool) is being taken by someone." },
        { id: "pss", label: "pg_stat_statements, top by total time (after the deploy)", min: 2, kind: "key",
          out: " calls  | total_ms | mean_ms |  rows  | pct  |  blks   | query\n--------+----------+---------+--------+------+---------+-----------------------------------------\n     56 |    12227 |  218.34 |   1045 | 82.2 | 1870960 | SELECT id, status, total, created_at FROM orders\n        |          |         |        |      |         |   WHERE customer_id = $1::numeric ORDER BY created_at DESC LIMIT ...\n 179178 |     2650 |    0.01 | 179178 | 17.8 |  716712 | SELECT id, customer_id, status, total FROM orders WHERE id = $1\n\nbefore the deploy, the history query: 39 calls, mean 0.20 ms, 0.2% of total time",
          read: "There it is. 56 calls, 0.03% of all calls, take 82% of the database's time (74% in run 2), at 218 ms each and 33,400 buffers per call. Sorted by calls it would be last. And the normalized text shows <code>$1::numeric</code>: the parameter now arrives as numeric." },
        { id: "plan", label: "EXPLAIN (ANALYZE, BUFFERS): the history query with a bigint and a numeric id", min: 3, kind: "key",
          out: "-- customer_id = 4242 (bigint, as before the deploy)\nLimit (actual time=0.159..0.286 rows=18)\n  ->  Index Scan using orders_customer_created on orders\n        Index Cond: (customer_id = 4242)\n        Buffers: shared hit=23 read=1\nExecution Time: 0.311 ms\n\n-- customer_id = 4242::numeric (after the deploy)\nLimit (actual time=139.894..142.364 rows=18)\n  ->  Gather Merge   Workers Launched: 2\n        ->  Sort  Sort Key: created_at DESC\n              ->  Parallel Seq Scan on orders\n                    Filter: ((customer_id)::numeric = '4242'::numeric)\n                    Rows Removed by Filter: 1333327   (per process, 3 processes)\n                    Buffers: shared hit=33334\nExecution Time: 142.406 ms",
          read: "The cast is on the column, <code>(customer_id)::numeric</code>, so the index on <code>customer_id</code> can't serve it: PostgreSQL has no <code>bigint = numeric</code> operator in the B-tree's family and compares as numeric. The result is a parallel scan of 4 million rows using three processes on a two-core server, several times a second." },
        { id: "waits", label: "Wait events sampled every 0.2 s during the incident", min: 2, kind: "useful",
          out: "active backends, by wait event (40 s of samples)\n                      before   after\nCPU (no wait event)        5      30\nClient:ClientRead         13       9\nIPC:BgworkerShutdown       0       1\nLock:*                     0       0\nIO:*                       0       0",
          read: "No lock waits and no I/O waits; many more backends on CPU. The table is in memory, so this is CPU contention, which matches a scan burning cores. (<code>BgworkerShutdown</code> is a parallel query ending its workers.)" },
        { id: "locks", label: "Ungranted locks (pg_locks), sampled", min: 1, kind: "rule",
          out: "max waiting locks in any sample: before 0, after 0",
          read: "Rules out a migration or a lock queue. Worth one minute, because &ldquo;a deploy&rdquo; often includes a migration." },
        { id: "conns", label: "Connections (pg_stat_activity)", min: 1, kind: "rule",
          out: "client backends: 17 in every sample, before and after",
          read: "The pool didn't change size and isn't exhausted. Rules out connection storms and pool changes." },
        { id: "cpu", label: "Container CPU, same request rate", min: 1, kind: "useful",
          out: "docker stats, average of 21 samples (of 200%, two cores)\nbefore: 40%    after: 64%    after the fix: 39%\n(run 2: 42% -> 63% -> 38%)",
          read: "The same 3,000 requests a second now cost 60% more CPU. It confirms the waits: a CPU consumer arrived with the deploy. It doesn't say which; <code>pg_stat_statements</code> does." },
        { id: "index", label: "Does orders have an index on customer_id?", min: 1, kind: "trap",
          out: "Indexes:\n    \"orders_pkey\" PRIMARY KEY, btree (id)\n    \"orders_customer_created\" btree (customer_id, created_at DESC)",
          read: "It does, and the old query used it. &ldquo;Add an index&rdquo; would add a duplicate and fix nothing. The question is why the new query can't use the one it has." }
      ],
      strong: ["lat", "pss", "plan"],
      options: [
        { t: "A missing index on orders(customer_id).", ok: false, why: "The index exists and the pre-deploy query used it. The new query can't, because of the cast." },
        { t: "The deploy changed the history query's parameter to numeric. The cast on the column stops the index from being used, so each call is a parallel sequential scan, and those scans take CPU from every other query.", ok: true, why: "Correct. 0.03% of calls became 82% of database time, and the untouched primary-key lookups queued for CPU behind them." },
        { t: "A migration in the deploy is holding locks.", ok: false, why: "No ungranted locks in any sample, and no lock waits." },
        { t: "The connection pool is exhausted.", ok: false, why: "17 connections throughout, no change, and the waits show CPU, not clients queueing for connections." }
      ],
      model: { cause: "The deploy changed how the order-history query binds the customer id, from bigint to numeric. PostgreSQL compares bigint with numeric as numeric, casts the column, and can't use the index on it; each call became a 140 to 250 ms parallel sequential scan. They were rare, but each used three processes on two cores, so every other query waited for CPU and p99 quadrupled.",
        mitigate: "Roll back the deploy, or ship the one-line fix if it's faster. Rolling back costs whatever the deploy added.",
        fix: "Bind the id as bigint (or write <code>$1::bigint</code>). After the fix, p99 was 0.43 ms and 0.90 ms in the two runs. An expression index on <code>(customer_id::numeric)</code> would also work, but it's a second index to maintain for a bug.",
        prevent: "Alert on p99, not on averages. Compare <code>pg_stat_statements</code> by total time before and after every deploy. Log slow plans with <code>auto_explain</code>. Check the plans of the main queries in a test against realistic data.",
        say: "&ldquo;Median flat, tail up four times, and even the endpoint the deploy didn't touch got slower: that's contention for something shared. CPU rose at the same request rate, and there were no lock waits. <code>pg_stat_statements</code> by total time showed the history query at 82% of database time from 56 calls, with a numeric parameter, and its plan had the cast on the column and a parallel sequential scan. I'd roll back or fix the bind type, confirm p99 recovers, and add a per-deploy query comparison so it can't sneak in again.&rdquo;" } },

    /* ---------- 2. Replica lag ---------- */
    { id: "lag", title: "Replica lag keeps growing", eng: "PostgreSQL 18.7, primary and streaming standby",
      prompt: "&ldquo;The replica's lag has been growing for two minutes and it's still climbing. Dashboards that read from it are showing stale numbers. What do you check?&rdquo;",
      given: "One primary and one streaming standby on separate cores. The primary runs a steady 800 small write transactions a second. Nobody changed the network or hardware. Analysts run reports on the standby.",
      checks: [
        { id: "cols", label: "pg_stat_replication on the primary, every 5 s", min: 1, kind: "key",
          out: "  t     not replayed  write_lag   flush_lag   replay_lag\n 37 s   0 bytes       0.07 ms     0.16 ms     0.2 ms\n 71 s   55 MB         0.10 ms     0.10 ms     26.4 s\n103 s   92 MB         0.18 ms     0.33 ms     58.2 s\n163 s   129 MB        0.05 ms     0.16 ms     1 min 58 s\n(run 2: 129 MB and 1 min 58 s at the same point)",
          read: "The columns split the pipeline. WAL reaches the standby and is flushed there within a fraction of a millisecond, so the network and the standby's disk are fine. Only replay falls behind, and it falls behind one second per second: replay isn't slow, it has stopped." },
        { id: "sact", label: "On the standby: pg_stat_activity, including the startup process", min: 1, kind: "key",
          out: " pid | backend_type   | state  | wait                          | running_s | query\n  98 | client backend | active | Timeout:PgSleep               |        66 | SELECT count(*) AS report, pg_sleep(150) FROM pgbench_branches\n  20 | startup        |        | IPC:RecoveryConflictSnapshot  |           |\n  21 | walreceiver    |        | Activity:WalReceiverMain      |           |",
          read: "The startup process (the one that replays WAL) waits on <code>RecoveryConflictSnapshot</code>: the next WAL record removes row versions that a standby query's snapshot may still need. The only query is a report that has been running for 66 s and will run for 150." },
        { id: "set", label: "The standby's settings", min: 1, kind: "key",
          out: "hot_standby = on\nhot_standby_feedback = off\nmax_standby_streaming_delay = -1",
          read: "-1 means replay waits for conflicting queries for as long as they run, instead of cancelling them after the default 30 s. Someone set it so that reports are never cancelled; the price is exactly this." },
        { id: "recv", label: "On the standby: received vs replayed WAL", min: 1, kind: "useful",
          out: "received - replayed = 129 MB\nlast replayed transaction committed 118.4 s ago\nstartup process: IPC:RecoveryConflictSnapshot",
          read: "Confirms from the standby's side: the WAL is on the standby, not applied. Dashboards reading here see data from two minutes ago." },
        { id: "conf", label: "pg_stat_database_conflicts on the standby", min: 1, kind: "trap",
          out: " datname  | confl_snapshot | confl_lock | confl_bufferpin\n postgres |              0 |          0 |               0",
          read: "Zero, and that's misleading. This view counts queries <i>cancelled</i> because of conflicts. With <code>max_standby_streaming_delay = -1</code> nothing is cancelled, so a conflict that blocks replay for minutes doesn't show here." },
        { id: "res", label: "CPU and memory of primary and standby", min: 1, kind: "rule",
          out: "s2p (primary)  cpu=43.66%  mem=372.6MiB / 2GiB\ns2s (standby)  cpu=7.66%   mem=275.9MiB / 2GiB",
          read: "The standby is nearly idle. A replica that can't keep up with a heavy write load would be busy replaying. Rules out &lsquo;the replica is too small&rsquo;." },
        { id: "load", label: "Write rate on the primary", min: 1, kind: "rule",
          out: "pgbench at a fixed rate: 800 transactions a second before and during the lag\n(95,975 transactions in 120 s)",
          read: "No bulk load or burst of WAL. Rules out &lsquo;the primary suddenly writes much more&rsquo;." }
      ],
      strong: ["cols", "sact", "set"],
      options: [
        { t: "The network between primary and standby is too slow.", ok: false, why: "write_lag stays under a millisecond: WAL arrives at once." },
        { t: "The standby's hardware can't keep up with the write load.", ok: false, why: "It uses 8% of a core, and the write rate didn't change. Replay isn't slow; it has stopped." },
        { t: "A long report on the standby conflicts with replay, and max_standby_streaming_delay = -1 lets replay wait for it indefinitely.", ok: true, why: "Correct. The startup process waits on RecoveryConflictSnapshot while the report runs." },
        { t: "The primary is generating far more WAL than usual.", ok: false, why: "The write rate is a steady 800 a second, and the standby receives and flushes everything it's sent." }
      ],
      model: { cause: "VACUUM and pruning on the primary remove row versions; replaying that removal on the standby would pull them from under the report's snapshot. With <code>max_standby_streaming_delay = -1</code> replay waits for the report to end, so WAL keeps arriving and being flushed but isn't applied, and lag grows one second per second.",
        mitigate: "Cancel the report (<code>pg_cancel_backend</code>). Within 5 s the standby applied the 129 MB backlog. The report is lost; rerun it elsewhere or later.",
        fix: "Choose the trade-off on purpose: a finite <code>max_standby_streaming_delay</code> (30 s cancelled the same report and capped the lag), <code>hot_standby_feedback = on</code> (no conflict, the report finished, but the primary kept 47,980 dead versions for it: bloat moves to the primary), or a separate replica for long reports that nothing else reads and that is never a failover candidate.",
        prevent: "Alert on <code>replay_lag</code> and on the startup process waiting on a recovery conflict. Set <code>statement_timeout</code> for report users on replicas. Before a failover, check replay lag: promoting a standby with 129 MB unapplied means replaying it first.",
        say: "&ldquo;First I'd split the lag. On the primary, write and flush lag are under a millisecond and only replay lag grows, one second per second, so WAL arrives but isn't applied: replay is blocked, not slow. On the standby, the startup process waits on RecoveryConflictSnapshot, a 150-second report is running, and max_standby_streaming_delay is -1, so replay waits for it. pg_stat_database_conflicts shows zero because nothing was cancelled. I'd cancel the report to recover now, then pick between a finite delay, hot_standby_feedback with its bloat on the primary, or a dedicated reporting replica.&rdquo;" } },

    /* ---------- 3. Table 3x ---------- */
    { id: "bloat", title: "A table is three times its expected size", eng: "PostgreSQL 18.7",
      prompt: "&ldquo;The sessions table should be about 50 MB. It's 156 MB and still growing, with the same number of rows. Why, and what do you do?&rdquo;",
      given: "300,000 rows, updated about 3,000 times a second. Autovacuum is on, with default thresholds and a 10 s nap time.",
      checks: [
        { id: "size", label: "Table, index and total size over time", min: 1, kind: "useful",
          out: "                       heap     indexes  total    rows\nat the start           43 MB    8.7 MB   51 MB    300000\nafter 50 s of updates  64 MB    18 MB    82 MB    300000\nafter 100 s            85 MB    21 MB    107 MB   300000\nafter 150 s           107 MB    25 MB    131 MB   300000\nafter 200 s           128 MB    28 MB    156 MB   300000\n(run 2: identical to the megabyte)",
          read: "Steady growth, about 21 MB of heap per 150,000 updates, with a constant row count. That's old row versions accumulating, not new data." },
        { id: "stat", label: "pg_stat_user_tables for sessions", min: 1, kind: "useful",
          out: " n_live_tup | n_dead_tup | n_tup_upd | n_tup_hot_upd | last_autovacuum        | autovacuum_count\n     299614 |     600455 |    599831 |             0 | 2026-12-23 21:22:49+00 |               18",
          read: "600,000 dead versions, two per live row. And autovacuum ran 18 times, the last one seconds ago. So it isn't &ldquo;autovacuum is off&rdquo; or &ldquo;autovacuum never got to it&rdquo;: it runs and achieves nothing. (No HOT updates, because an indexed column, <code>updated_at</code>, changes on every update.)" },
        { id: "vac", label: "VACUUM (VERBOSE) sessions", min: 1, kind: "key",
          out: "INFO:  vacuuming \"postgres.public.sessions\"\npages: 0 removed, 16370 remain, 16370 scanned (100.00% of total)\ntuples: 0 removed, 899831 remain, 599831 are dead but not yet removable\nremovable cutoff: 759, which was 599853 XIDs old when operation ended\nvisibility map: 0 pages set all-visible, 0 pages set all-frozen",
          read: "The decisive line. &ldquo;Dead but not yet removable&rdquo; means something still might need those versions, and the removable cutoff is stuck at transaction 759, almost 600,000 transactions ago. The next question is who holds 759." },
        { id: "act", label: "pg_stat_activity: transactions open the longest", min: 1, kind: "key",
          out: " pid | state               | xact_age   | backend_xid | backend_xmin | last_query\n 110 | idle in transaction | 00:03:23   |         759 |              | SELECT 'waiting for export service';",
          read: "Found it: a session idle in a transaction for 3 min 23 s, holding xid 759. Its <code>backend_xmin</code> is empty (at Read Committed an idle transaction keeps no snapshot), but it wrote a row, so its own xid holds the horizon. Sorting only by <code>backend_xmin</code> would have missed it." },
        { id: "slots", label: "Replication slots and prepared transactions", min: 1, kind: "rule",
          out: " slot_name | xmin | catalog_xmin\n(0 rows)\n\n gid | prepared\n(0 rows)",
          read: "Rules out the other two common horizon holders: a slot with an <code>xmin</code> (from a standby with <code>hot_standby_feedback</code>) and a forgotten prepared transaction. Both look identical from the table's side." },
        { id: "pst", label: "pgstattuple('sessions')", min: 2, kind: "useful",
          out: " table_len | tuple_count | tuple_len | tuple_pct | dead_tuple_count | dead_tuple_len | dead_pct | free_pct\n 134103040 |      300000 |  43200000 |      32.2 |           599831 |       86375664 |     64.4 |      0.4",
          read: "An exact breakdown: 32% live data, 64% dead versions, almost no free space. Useful to size the problem; it doesn't say why the dead versions stay." },
        { id: "avlog", label: "Autovacuum's log line (log_autovacuum_min_duration = 0)", min: 1, kind: "useful",
          out: "LOG:  automatic vacuum of table \"postgres.public.sessions\": index scans: 0\n  tuples: 0 removed, 888087 remain, 588715 are dead but not yet removable\n  removable cutoff: 759, which was 589106 XIDs old when operation ended",
          read: "The same verdict as VACUUM VERBOSE, without running anything: worth turning on in production, because it shows the stuck cutoff on every run." },
        { id: "tune", label: "Autovacuum settings", min: 1, kind: "trap",
          out: "autovacuum = on\nautovacuum_naptime = 10s\nautovacuum_vacuum_scale_factor = 0.2\nautovacuum_vacuum_cost_limit = -1 (uses vacuum_cost_limit, 200)",
          read: "Ordinary settings. Tuning them is the classic wrong turn: autovacuum ran 18 times already. A more aggressive autovacuum removes nothing more while the horizon is held." }
      ],
      strong: ["stat", "vac", "act"],
      options: [
        { t: "Autovacuum can't keep up; lower the scale factor and raise the cost limit.", ok: false, why: "It ran 18 times and removed 0 rows each time. The limit isn't speed; something stops it removing anything." },
        { t: "A session idle in a transaction holds an old transaction id, so no version that died after it can be removed.", ok: true, why: "Correct. VACUUM's removable cutoff is that session's xid, 759, almost 600,000 transactions old." },
        { t: "An abandoned replication slot is holding the horizon.", ok: false, why: "Same symptom, but there are no slots, and pg_stat_activity shows the holder." },
        { t: "The table has more rows than expected, or large values went to TOAST.", ok: false, why: "300,000 rows throughout, and pgstattuple shows 64% dead versions." }
      ],
      model: { cause: "A client opened a transaction, wrote one row and then waited on a remote call that never returned. Its transaction id held the xmin horizon at 759, so VACUUM couldn't remove any of the 600,000 versions that died after it: the table tripled with the same 300,000 rows.",
        mitigate: "Terminate the session (<code>pg_terminate_backend</code>); its work rolls back. The next VACUUM removed all 599,831 dead versions.",
        fix: "The space doesn't come back by itself: the heap stayed 128 MB, but with no open transaction another 60 s of updates reused it instead of growing. To shrink it, <code>pg_repack</code> online, or <code>VACUUM FULL</code> (43 MB in half a second here, but under an ACCESS EXCLUSIVE lock). Fix the code that holds a transaction across a remote call.",
        prevent: "<code>idle_in_transaction_session_timeout</code> (for example 60 s) and <code>transaction_timeout</code> (PostgreSQL 17+); an alert on the age of the oldest transaction and of the horizon; <code>log_autovacuum_min_duration</code> so &ldquo;dead but not yet removable&rdquo; shows up in logs.",
        say: "&ldquo;Same rows, three times the size, so it's old versions. Autovacuum ran 18 times, so it isn't off or slow: VACUUM VERBOSE says 600,000 rows are dead but not yet removable, with the cutoff stuck at xid 759. pg_stat_activity shows a session idle in transaction holding that xid for over three minutes. I'd terminate it, vacuum, decide whether to repack, set an idle-in-transaction timeout, and alert on the oldest transaction's age. I'd also check slots and prepared transactions, which hold the horizon the same way.&rdquo;" } },

    /* ---------- 4. Redis maxmemory ---------- */
    { id: "redis", title: "Redis hit maxmemory", eng: "Redis 8.12.2",
      prompt: "&ldquo;Writes to our Redis started failing with OOM errors. Also, support says users are being logged out. maxmemory is 64 MB and the policy is set to evict. What happened?&rdquo;",
      given: "One instance holds login sessions (one-hour TTL) and a product cache. A deploy earlier today changed the product cache code. The policy was set to volatile-lru so that &ldquo;old entries get evicted&rdquo;.",
      checks: [
        { id: "err", label: "The error the application sees, and INFO errorstats", min: 1, kind: "useful",
          out: "OOM command not allowed when used memory > 'maxmemory'.\n\n# Errorstats\nerrorstat_OOM:count=8948     (run 2: 8950)",
          read: "Redis refuses commands that need memory. That only happens when it can't free any by eviction: either the policy is <code>noeviction</code>, or nothing it's allowed to evict is left." },
        { id: "mem", label: "INFO memory", min: 1, kind: "useful",
          out: "used_memory_human:64.01M\nused_memory_rss_human:98.14M\nmaxmemory_human:64.00M\nmaxmemory_policy:volatile-lru\nmem_fragmentation_ratio:1.53\nallocator_frag_ratio:1.01\nused_memory_dataset_perc:97.16%\nmem_clients_normal:0",
          read: "At the limit, almost all of it data. The policy is volatile-lru: it may evict only keys that have a TTL. Clients use no memory worth mentioning." },
        { id: "ks", label: "INFO keyspace", min: 1, kind: "key",
          out: "db0:keys=31053,expires=0,avg_ttl=0,subexpiry=0     (run 2: keys=31051,expires=0)",
          read: "The decisive line. 31,053 keys, none with a TTL. Under volatile-lru there's nothing left to evict, so Redis behaves like noeviction and refuses writes." },
        { id: "stats", label: "INFO stats: evictions and expirations", min: 1, kind: "key",
          out: "evicted_keys:30000\nexpired_keys:0",
          read: "30,000 keys were evicted before the errors began. They were the keys with TTLs: the sessions and the old product cache. That explains the logged-out users." },
        { id: "sample", label: "Sample keys and their TTLs, counts by prefix", min: 2, kind: "useful",
          out: "product:v2:1      TTL=-1    (no expiry)\nproduct:v2:15000  TTL=-1\nsess:1            TTL=-2    (gone)\nsess:15000        TTL=-2\n\nsessions=0  product_old=0  product_v2=31053",
          read: "Every surviving key is a <code>product:v2</code> key written by the new code without a TTL. Every session is gone." },
        { id: "timeline", label: "Key counts during the deploy, 5,000 new keys per batch", min: 3, kind: "useful",
          out: "                 sessions  old products  product:v2  evicted  OOM errors\nbefore the deploy  20000      10000             0        0      0\nafter  10,000      20000      10000         10000        0      0\nafter  20,000      10524       5512         20000    13964      0\nafter  30,000          4        915         30000    29081      0\nafter  35,000          0          0         31053    30000   3947\nafter  40,000          0          0         31053    30000   5000\n(run 2: 961 sessions left after 30,000; 3,949 errors in the 7th batch)",
          read: "The damage happened before any error: the sessions went from 20,000 to 4 while every write still succeeded. Errors started only when the last key with a TTL was gone." },
        { id: "doctor", label: "MEMORY DOCTOR", min: 1, kind: "trap",
          out: "Sam, I detected a few issues in this Redis instance memory implants:\n * High total RSS: This instance has a memory fragmentation and RSS overhead\n   greater than 1.4 ...\n * High allocator RSS overhead ...\n * High process RSS overhead ...",
          read: "A real but irrelevant finding: 98 MB resident for 64 MB of data, mostly from peak usage (the allocator's own fragmentation is 1.01). Eviction and OOM errors compare <code>used_memory</code> with <code>maxmemory</code>, not RSS, so fragmentation isn't why writes fail." },
        { id: "clients", label: "CLIENT LIST (output buffers)", min: 1, kind: "rule",
          out: "id=87 addr=127.0.0.1:56766 ... obl=0 oll=0 omem=0 ... tot-mem=38170 ... cmd=client|list",
          read: "No client with a big output buffer (a slow subscriber or MONITOR can eat memory). Ruled out." }
      ],
      strong: ["mem", "ks", "stats"],
      options: [
        { t: "Memory fragmentation: RSS is 98 MB, so Redis thinks it's full.", ok: false, why: "maxmemory compares used_memory (64 MB of real data), not RSS. MEMORY DOCTOR's warning is a distraction here." },
        { t: "New cache keys have no TTL. volatile-lru evicted every key that had one, sessions included, and then had nothing left to evict, so it refused writes.", ok: true, why: "Correct. expires=0 with 31,053 keys, 30,000 evictions before the first error, and every session gone." },
        { t: "A client's output buffer is using the memory.", ok: false, why: "omem=0 and mem_clients_normal is 0." },
        { t: "maxmemory is simply too small; double it.", ok: false, why: "That buys time, then fills again, because keys without a TTL never leave. And it doesn't bring the sessions back." }
      ],
      model: { cause: "The deploy writes <code>product:v2</code> keys with no TTL. Under volatile-lru, Redis can evict only keys with a TTL, so as memory filled it evicted the sessions and the old cache (30,000 keys, silently, with every write succeeding) and then, with nothing evictable left, refused writes with OOM.",
        mitigate: "Give the new keys a TTL: a <code>SCAN</code> plus <code>EXPIRE</code> pass, and a hotfix that writes with <code>EX</code>. After that, 5,000 new writes all succeeded. Users who lost their sessions have to log in again; they can't be recovered from Redis.",
        fix: "Separate the two kinds of data: sessions in an instance with <code>noeviction</code> and memory alerts (losing them is an incident), the cache in an instance with <code>allkeys-lru</code> or <code>allkeys-lfu</code> (losing entries is expected). Make the cache client set a TTL by construction.",
        prevent: "Alert on <code>evicted_keys</code> rising, on <code>expires</code> far below <code>keys</code> in a cache, on <code>used_memory</code> near <code>maxmemory</code>, and on <code>errorstat_OOM</code>.",
        say: "&ldquo;OOM errors mean Redis couldn't evict anything it's allowed to. The policy is volatile-lru, and INFO keyspace shows 31,000 keys with expires=0: nothing has a TTL, so nothing is evictable. evicted_keys is 30,000, so before the errors it threw away every key that did have a TTL, which were the sessions: that's the logouts. The new keys come from today's deploy. I'd add TTLs to those keys now, then split sessions and cache into separate instances with the right policies, and alert on evictions and on the expires ratio.&rdquo;" } },

    /* ---------- 5. MongoDB stepdowns ---------- */
    { id: "mongo", title: "The MongoDB primary keeps stepping down", eng: "MongoDB 9.0.9, three-member replica set",
      prompt: "&ldquo;Our MongoDB primary has changed six times in the last four minutes. Each time, writes stall. Figure out why.&rdquo;",
      given: "Three members, default election settings. m1 is configured as the preferred primary because it sits next to the application servers. A client writes ten documents a second with w: \"majority\".",
      checks: [
        { id: "timeline", label: "Who was primary, and the term, every 2 s (seen from m3)", min: 1, kind: "useful",
          out: "t=24   m1  term=1\nt=57   m3  term=2\nt=77   m1  term=3\nt=125  m3  term=4\nt=147  m1  term=5\nt=194  m3  term=6\nt=217  m1  term=7\n\nm1's network dropped at t=20, 90 and 160, for 20 s each (we caused it)",
          read: "The primary alternates between m1 and m3, and every m1 outage produces two changes: one when m1 drops out, one when it returns and takes over again." },
        { id: "writer", label: "The writing client: successful writes per second", min: 1, kind: "useful",
          out: "t=18: 10   t=19: 7   (no write completes until t=47)   t=47: 1  ...  t=51: 9\nt=88: 10   t=89: 8   (none until t=116)   t=116: 3   t=117: 10\nt=157: 10  t=158: 9  (none until t=185)   t=185: 2   t=186: 10\n(run 2: stalls of 26 s each; no gap at one-second resolution when m1 took over again)",
          read: "Each outage stalled writes for 26 to 27 s, until a few seconds after m1 came back. That's longer than an election (about 10 s): the client's in-flight write most likely sat on a connection to the cut-off node. The takebacks themselves were quick." },
        { id: "conf", label: "rs.conf(): priorities and settings", min: 1, kind: "key",
          out: "m1:27017 priority=2 votes=1\nm2:27017 priority=1 votes=1\nm3:27017 priority=1 votes=1\nelectionTimeoutMillis=10000 heartbeatIntervalMillis=2000 catchUpTakeoverDelayMillis=30000",
          read: "m1 has the highest priority. A healthy, caught-up member with higher priority than the primary calls an election to take over: that's the second election of each pair." },
        { id: "metrics", label: "serverStatus().electionMetrics on each member", min: 1, kind: "key",
          out: "== m1\npriorityTakeover called=3 successful=3\nelectionTimeout  called=1 successful=1     (the first election at startup)\n== m2\nall zero\n== m3\nelectionTimeout  called=3 successful=3\nnumStepDownsCausedByHigherTerm=3",
          read: "Elections counted by reason. m3 won three because no primary was visible for the election timeout; m1 won three by priority takeover, each one stepping m3 down." },
        { id: "logs", label: "m1's and m3's logs around one cycle", min: 2, kind: "key",
          out: "m1 21:23:16.764  Can't see a majority of the set, relinquishing primary\nm1 21:23:16.764  Stepping down from primary in response to heartbeat\nm3 21:23:17.223  Starting an election, since we've seen no PRIMARY in election timeout period\nm3 21:23:17.225  Election succeeded, assuming primary role  {\"term\": 2}\nm1 21:23:26.982  Scheduling priority takeover\nm1 21:23:38.200  Starting an election for a priority takeover\nm1 21:23:38.202  Election succeeded, assuming primary role  {\"term\": 3}\nm3 21:23:38.202  Stepping down from primary, because a new term has begun  {\"term\": 3}",
          read: "m1 says why it stepped down: it couldn't see a majority. Its network, not its load. Then the priority takeover about 11 s after it returned." },
        { id: "status", label: "rs.status() at the end", min: 1, kind: "useful",
          out: "term=7\nm1:27017 PRIMARY    health=1 uptime=52   pingMs=0\nm2:27017 SECONDARY  health=1 uptime=249  pingMs=0\nm3:27017 SECONDARY  health=1 uptime=255",
          read: "Everyone is healthy right now, which is why a single look at rs.status() misleads. The giveaway is m1's <code>uptime</code> as seen by the others: 52 s against 249 s. Their connection to m1 keeps resetting." },
        { id: "cpu", label: "CPU and memory of the members", min: 1, kind: "trap",
          out: "m1 cpu=1.16% mem=220.9MiB / 1GiB\nm2 cpu=1.06% mem=114.6MiB / 1GiB\nm3 cpu=1.20% mem=116.6MiB / 1GiB",
          read: "Idle. &ldquo;The primary is overloaded and misses heartbeats&rdquo; is a real cause in other incidents, but not this one." },
        { id: "oplog", label: "Oplog window (rs.printReplicationInfo)", min: 1, kind: "rule",
          out: "configured oplog size  2579.6 MB\nlog length start to end  248 secs",
          read: "The oplog is barely used, so a returning member never falls off it and never needs a full resync. Ruled out." }
      ],
      strong: ["metrics", "conf", "logs"],
      options: [
        { t: "The primary is overloaded and misses heartbeats.", ok: false, why: "Every member is at about 1% CPU, and m1's log says it couldn't see a majority." },
        { t: "m1's network keeps dropping. It loses the majority and steps down, and because it has the highest priority it takes the primary back each time it returns: two elections per outage.", ok: true, why: "Correct. electionMetrics: three election-timeout wins on m3, three priority takeovers on m1." },
        { t: "electionTimeoutMillis is too low; raise it.", ok: false, why: "It's the default 10 s. Raising it makes each outage longer without stopping the takebacks." },
        { t: "An oplog that's too small forces resyncs.", ok: false, why: "The oplog covers far more than the outages; no member needed a resync." }
      ],
      model: { cause: "m1's network drops for about 20 s at a time. About 10 s in, it can't see a majority and steps down; m3 wins on election timeout. When m1 returns and catches up, its priority of 2 makes it take over again. Every outage costs two elections and puts the primary back on the least reliable host.",
        mitigate: "Lower m1's priority to 1 (or keep it from being elected for a while: <code>rs.stepDown(600)</code> while it's primary, <code>rs.freeze(600)</code> while it's a secondary). With equal priorities, the same two outages of m1 caused one election and the primary stayed on m3.",
        fix: "Find out why m1's network drops: interface errors, a firewall or security group, DNS, a noisy neighbour, a flapping switch port. Restore its priority only once it's stable.",
        prevent: "Alert on the term increasing and on <code>electionMetrics</code>. Give priority only to members you trust. Give clients a socket timeout and rely on retryable writes, so a stuck connection doesn't stall writes for longer than the election itself (ours stalled 26 to 27 s for a 10 s election).",
        say: "&ldquo;rs.status() looks healthy now, so I'd look at what changed over time. The term went up six times. electionMetrics splits it: three election-timeout wins on m3 and three priority takeovers on m1, and rs.conf() gives m1 priority 2. m1's log says it stepped down because it couldn't see a majority, and CPU is idle everywhere, so it's m1's network, not load. I'd lower m1's priority so the flapping host stops winning, then fix the network, and alert on elections.&rdquo;" } },

    /* ---------- 6. Cassandra partition ---------- */
    { id: "cass", title: "Cassandra reads time out on one partition", eng: "Cassandra 5.0.9",
      prompt: "&ldquo;Reads from our job queue table started timing out, but only for the emails queue. Other queues are fine. The cluster looks healthy. Why?&rdquo;",
      given: "A table of jobs partitioned by queue name, clustered by a time-based id. Workers read the next 10 jobs of a queue, process them and delete them one by one. One node here, replication factor 1.",
      checks: [
        { id: "err", label: "The error the application gets", min: 1, kind: "useful",
          out: "ReadFailure: Error from server: code=1300 [Replica(s) failed to execute read]\nmessage=\"Operation failed - received 0 responses and 1 failures:\n  READ_TOO_MANY_TOMBSTONES from /172.18.0.2:7000\"\ninfo={'consistency': 'ONE', 'required_responses': 1, 'received_responses': 0, 'failures': 1}",
          read: "Not a timeout but a refusal, and it names the reason: the replica gave up because of tombstones. Before this point the same reads were only slow (see the timings), which a client with a tight timeout reports as timeouts." },
        { id: "time", label: "Read timings for the next 10 jobs, by queue, as work went on", min: 2, kind: "useful",
          out: "deleted from emails   emails: first 10   sms: first 10   emails: from last id\n      0                 1.9 ms             1.7 ms           -\n  1,000                 4.1 ms             1.5 ms           1.5 ms\n 10,000                23.2 ms             1.5 ms           1.4 ms\n 50,000                41.0 ms             1.3 ms           1.2 ms\n 99,000                49.3 ms             2.0 ms           1.2 ms\n101,000                failed              1.5 ms           1.3 ms\n140,000                failed              1.1 ms           0.9 ms\n(medians of 5 reads; run 2 within a few ms)",
          read: "One partition got slower in step with how many jobs had been processed; the other queue didn't move. And reading the same partition from the last processed id stayed fast. So it's not the node and not the data volume: it's what the head-of-queue read has to step over." },
        { id: "log", label: "Warnings in system.log", min: 1, kind: "key",
          out: "WARN  ReadCommand.java:644 - Read 10 live rows and 99000 tombstone cells for query\n  SELECT payload FROM q.jobs WHERE queue = 'emails' LIMIT 10 ALLOW FILTERING;\n  token 5755870324934700989 (see tombstone_warn_threshold)\nERROR StorageProxy.java:2248 - Scanned over 100001 tombstones during query\n  'SELECT payload FROM q.jobs WHERE queue = 'emails' LIMIT 10 ALLOW FILTERING'\n  (... partion key was ((emails), 30c732fe-...)); query aborted",
          read: "The diagnosis in two lines: to return 10 live rows the read stepped over 99,000 tombstones, and past 100,000 (<code>tombstone_failure_threshold</code>) Cassandra aborts the read. The log names the table and the partition. (Cassandra prints the query with ALLOW FILTERING appended; the application didn't send it.)" },
        { id: "trace", label: "TRACING ON for one read, with 20,000 rows deleted in front", min: 2, kind: "key",
          out: "SELECT ... WHERE queue = 'push' LIMIT 10                 27,097 us\n     3367  Executing single-partition query on jobs\n    23412  Merged data from memtables and 0 sstables\n    24158  Read 10 live rows and 20000 tombstone cells\n\nSELECT ... WHERE queue = 'push' AND id > <last processed> LIMIT 10    1,735 us\n     1441  Merged data from memtables and 0 sstables\n     1481  Read 10 live rows and 0 tombstone cells\n(run 2: 38,820 us and 2,606 us)",
          read: "Per request: nearly all of the 27 ms went into merging over 20,000 tombstones. Starting from the last processed id reads zero tombstones and returns the same 10 jobs in under 2 ms." },
        { id: "stats", label: "nodetool tablestats q.jobs", min: 1, kind: "useful",
          out: "SSTable count: 1\nNumber of partitions (estimate): 2\nCompacted partition minimum bytes: 454827\nCompacted partition maximum bytes: 7007506\nAverage tombstones per slice (last five minutes): 22592.55\nMaximum tombstones per slice (last five minutes): 105778\nDroppable tombstone ratio: 0.00000",
          read: "The table-level view of the same thing: some reads scan over 100,000 tombstones. Droppable ratio 0 means none of them can be purged yet: they're younger than <code>gc_grace_seconds</code> (10 days by default), so compaction must keep them." },
        { id: "status", label: "nodetool status, tpstats, compactionstats", min: 1, kind: "trap",
          out: "UN  172.18.0.2  2.95 MiB  16  100.0%  ...  rack1\nReadStage  Active 0  Pending 0  Completed 172  Blocked 0\nREAD_RSP   Dropped 0\npending tasks  0   (compaction)",
          read: "Everything healthy. The cluster isn't overloaded, nothing is dropped, compaction isn't behind. &ldquo;Add nodes&rdquo; would change nothing: the same partition with the same tombstones would just live on other replicas." },
        { id: "hist", label: "nodetool tablehistograms q jobs", min: 1, kind: "useful",
          out: "Percentile  Read Latency (us)  Partition Size (bytes)  Cell Count\n50%                     179                  545791        2299\n95%                   51012                 7007506       11864\n99%                   73457                 7007506       11864\nMax                   73457                 7007506       11864",
          read: "Read latency is bimodal: fast for most reads, 50 to 73 ms for a minority. Partition sizes differ by more than ten times. Consistent with one bad partition, but on its own it doesn't say why; the tombstone counts do." }
      ],
      strong: ["time", "log", "trace"],
      options: [
        { t: "The node is overloaded; add nodes.", ok: false, why: "status, tpstats and compaction are all healthy, and the other queue reads in 1 to 3 ms." },
        { t: "The emails partition is simply too big.", ok: false, why: "It's 7 MB, and reading it from the last processed id takes 1 to 2 ms. The size is mostly deleted rows, which is the real problem." },
        { t: "The worker deletes processed jobs, and each read of the first 10 jobs steps over every tombstone at the front of the partition; past 100,000 the read is aborted.", ok: true, why: "Correct. The log and the trace count the tombstones; reading from the last processed id skips them." },
        { t: "Compaction is behind and should be run manually.", ok: false, why: "No pending compactions, and the tombstones are younger than gc_grace_seconds, so a compaction couldn't drop them anyway." }
      ],
      model: { cause: "The table is used as a queue: workers delete each job after processing it. Every delete is a tombstone that stays for at least <code>gc_grace_seconds</code> (10 days). The read &lsquo;first 10 jobs of the emails queue&rsquo; scans the partition from the front, so it steps over every processed job: 1.9 ms with none, 40 to 49 ms with 50,000 to 99,000, and aborted past 100,000.",
        mitigate: "Change the read: start from the last processed id (<code>id &gt; last_id</code>), which read 0 tombstones and took 1 to 2 ms in our runs. The workers need to keep that position somewhere durable.",
        fix: "Bucket the queue by time (partition key queue plus hour or day) so old buckets and their tombstones are never read, and let whole buckets expire with a TTL and TimeWindowCompactionStrategy instead of deleting row by row. Better still, put queue workloads in a queue (Kafka, a Redis stream, SQS).",
        prevent: "Alert on tombstone warnings in system.log and on maximum tombstones per slice in <code>tablestats</code>. Review data models for delete-heavy patterns: queues, &lsquo;latest N&rsquo; lists, frequently overwritten collections.",
        say: "&ldquo;One partition slow and the rest fine points at that partition, not the cluster, and status, tpstats and compaction are all healthy. The system log says it: 10 live rows read over 99,000 tombstone cells for the emails queue, and above 100,000 the read is aborted. The table is used as a queue and workers delete each job, so the head-of-queue read steps over every processed job. Reading from the last processed id skips them: 0 tombstones, under 2 ms. Then I'd fix the model with time buckets and TTLs, or move it to a real queue, and alert on tombstone warnings.&rdquo;" } }
  ];

  const KIND = { key: "Decisive", useful: "Useful", trap: "Trap", rule: "Rules something out" };
  const store = makeStore("m07-l02");
  let saved = store.get("ir", {});              /* incident id -> { ok, checks, min } */
  let cur = 0;
  const state = {};                              /* incident id -> { opened: [ids], picked: index or null, committed: bool, model: bool } */
  function st(id) { return state[id] || (state[id] = { opened: [], picked: null, committed: false, model: false }); }

  function renderIr() {
    const inc = INC[cur], s = st(inc.id), box = $("#irBox");
    const mins = s.opened.reduce((a, id) => a + (inc.checks.find(c => c.id === id) || { min: 0 }).min, 0);
    let h = '<div class="ir-head"><span class="rf-tag">' + esc(inc.eng) + '</span></div>';
    h += '<p class="ir-prompt">' + inc.prompt + "</p>";
    h += '<p class="ir-given"><b>What you know.</b> ' + inc.given + "</p>";
    h += '<div class="ir-grid"><div class="ir-col"><h4 class="ir-h">Checks <span class="small muted">(' + s.opened.length + " opened, " + mins + " min)</span></h4><div class=\"ir-checks\">";
    inc.checks.forEach(c => {
      const on = s.opened.includes(c.id);
      h += '<button type="button" class="btn sm ir-check' + (on ? " ir-on" : "") + '" data-c="' + c.id + '" aria-pressed="' + on + '">' + esc(c.label) + ' <span class="ir-min">' + c.min + " min</span></button>";
    });
    h += "</div></div><div class=\"ir-col ir-log\" id=\"irLog\">";
    if (!s.opened.length) h += '<p class="muted small ir-empty">Open a check to see its recorded output here, newest first.</p>';
    s.opened.slice().reverse().forEach(id => {
      const c = inc.checks.find(x => x.id === id);
      h += '<div class="ir-ev"><div class="ir-evh"><b>' + esc(c.label) + "</b>" + (s.committed ? ' <span class="ir-kind ir-k-' + c.kind + '">' + KIND[c.kind] + "</span>" : "") + '</div><pre class="tc-out">' + esc(c.out) + '</pre><p class="ir-read">' + c.read + "</p></div>";
    });
    h += "</div></div>";
    h += '<fieldset class="ir-diag"><legend>Your diagnosis</legend>';
    inc.options.forEach((o, i) => {
      const cls = s.committed ? (o.ok ? " ir-right" : (s.picked === i ? " ir-wrong" : "")) : "";
      h += '<label class="check ir-opt' + cls + '"><input type="radio" name="irOpt" value="' + i + '"' + (s.picked === i ? " checked" : "") + (s.committed ? " disabled" : "") + "> <span>" + esc(o.t) + "</span></label>";
      if (s.committed && (o.ok || s.picked === i)) h += '<p class="ir-why">' + esc(o.why) + "</p>";
    });
    h += '<div class="sim-buttons">';
    if (!s.committed) h += '<button type="button" class="btn sm" id="irCommit"' + (s.picked === null ? " disabled" : "") + ">Commit to this diagnosis</button>";
    else h += '<button type="button" class="btn sm" id="irModel">' + (s.model ? "Hide" : "Show") + ' the model answer</button><button type="button" class="btn sm" id="irAgain">Try this incident again</button>';
    h += "</div></fieldset>";
    if (s.committed) {
      const strongLabels = inc.strong.map(id => esc(inc.checks.find(c => c.id === id).label)).join("; ");
      const strongMin = inc.strong.reduce((a, id) => a + inc.checks.find(c => c.id === id).min, 0);
      const ok = inc.options[s.picked].ok;
      h += '<div class="ir-verdict ' + (ok ? "ir-v-ok" : "ir-v-bad") + '"><p><b>' + (ok ? "Right diagnosis" : "Not this one") + "</b> after " + s.opened.length + " check" + (s.opened.length === 1 ? "" : "s") + " (" + mins + " min). A strong path: " + strongLabels + " (" + inc.strong.length + " checks, " + strongMin + " min). Labels on the opened checks now show which were decisive, useful, traps, or ruled something out.</p></div>";
      if (s.model) {
        const m = inc.model;
        h += '<div class="ir-model"><div class="rf-ans rf-mid"><p><b>Cause.</b> ' + m.cause + '</p></div><div class="rf-ans rf-ver"><p><b>Mitigate now.</b> ' + m.mitigate + '</p></div><div class="rf-ans rf-sen"><p><b>Fix the cause.</b> ' + m.fix + '</p></div><div class="rf-ans"><p><b>Prevent and verify.</b> ' + m.prevent + '</p></div><div class="rf-ans rf-mid"><p><b>How to say it in about a minute.</b> ' + m.say + "</p></div></div>";
      }
    }
    box.innerHTML = h;
    box.querySelectorAll(".ir-check").forEach(b => b.addEventListener("click", () => {
      const id = b.dataset.c; if (s.opened.includes(id)) return;
      s.opened.push(id); renderIr();
      const c = inc.checks.find(x => x.id === id); $("#irLive").textContent = "Opened: " + c.label;
      const log = $("#irLog"); if (log) log.scrollTop = 0;
    }));
    box.querySelectorAll("input[name=irOpt]").forEach(r => r.addEventListener("change", () => { s.picked = Number(r.value); const b = $("#irCommit"); if (b) b.disabled = false; }));
    const cm = $("#irCommit"); if (cm) cm.addEventListener("click", () => {
      if (s.picked === null) return; s.committed = true;
      const ok = inc.options[s.picked].ok, prev = saved[inc.id];
      if (!prev || (ok && !prev.ok) || (ok === prev.ok && s.opened.length < prev.checks)) { saved[inc.id] = { ok, checks: s.opened.length, min: mins }; store.set("ir", saved); }
      renderIr(); renderSum(); $("#irLive").textContent = ok ? "Right diagnosis." : "Not the right diagnosis.";
    });
    const md = $("#irModel"); if (md) md.addEventListener("click", () => { s.model = !s.model; renderIr(); });
    const ag = $("#irAgain"); if (ag) ag.addEventListener("click", () => { state[inc.id] = { opened: [], picked: null, committed: false, model: false }; renderIr(); });
  }
  function kpi(k, v, sub, cls) { return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (sub ? '<span class="s">' + sub + "</span>" : "") + "</div>"; }
  function renderSum() {
    const el = $("#irSum"); if (!el) return;
    el.innerHTML = INC.map(inc => { const r = saved[inc.id]; return kpi(esc(inc.title), r ? (r.ok ? "Solved" : "Missed") : "Not tried", r ? r.checks + " checks, " + r.min + " min" + (r.ok ? "" : " (best try)") : "", r ? (r.ok ? "tc-ok" : "tc-warn") : ""); }).join("");
  }

  /* ---------- practice ---------- */
  const CARDS = [
    ["pg_stat_statements by total_exec_time", "Where the database's time goes, per normalized query. Sort by total, not mean or calls, to find what to fix first."],
    ["Wait event", "What a PostgreSQL backend is waiting for right now (Lock, IO, LWLock, IPC, Client). No wait event while active means it's on CPU."],
    ["Implicit cast on a column", "A condition like (customer_id)::numeric = $1. An index on the column can't serve it, so the plan scans."],
    ["auto_explain", "A PostgreSQL module that logs the plan of every statement slower than a threshold, so you see plan changes after the fact."],
    ["Dead but not yet removable", "VACUUM's report of dead versions it must keep because some transaction or snapshot might still see them."],
    ["Removable cutoff", "The oldest transaction id VACUUM must respect (the xmin horizon). Stuck for a long time means someone holds it."],
    ["backend_xid vs backend_xmin", "The transaction id a session holds after writing, and the oldest snapshot it uses. Either one holds back VACUUM."],
    ["idle_in_transaction_session_timeout", "Ends a session that sits idle inside a transaction longer than the limit. The guard rail for held horizons."],
    ["write_lag, flush_lag, replay_lag", "Columns of pg_stat_replication: how long WAL took to be written, flushed and applied on the standby. They split network, disk and replay."],
    ["Recovery conflict", "Standby replay would remove row versions, or take locks, that a standby query still needs. Replay waits or the query is cancelled."],
    ["max_standby_streaming_delay", "How long standby replay may wait for conflicting queries before cancelling them. Default 30 s; -1 waits forever."],
    ["hot_standby_feedback", "The standby tells the primary its oldest snapshot, so the primary keeps those row versions. No conflicts, but bloat on the primary."],
    ["volatile-lru", "Evicts the least recently used keys among those with a TTL. With no TTL keys left, Redis refuses writes like noeviction."],
    ["evicted_keys", "INFO stats counter of keys removed by the eviction policy. Rising in a store that isn't a pure cache means data loss."],
    ["used_memory vs RSS", "Redis compares used_memory (its allocations) with maxmemory. RSS includes fragmentation and peak leftovers."],
    ["electionMetrics", "serverStatus section counting MongoDB elections by reason: election timeout, priority takeover, catch-up takeover, step-up command."],
    ["Priority takeover", "A higher-priority, caught-up secondary calls an election to replace a lower-priority primary."],
    ["Tombstone", "A Cassandra delete marker, kept for gc_grace_seconds (10 days by default). Reads must step over it until compaction drops it."],
    ["tombstone_failure_threshold", "Cassandra aborts a read that scans more than this many tombstones (100,000 by default); it warns at 1,000."],
    ["Mitigation vs fix", "A mitigation stops the impact now (roll back, cancel, raise a limit) and has a cost; a fix removes the cause."]
  ];

  const QS = [
    { id: "first", type: "single", diff: 1, stem: "<p>An interviewer says: &lsquo;p99 latency doubled after a deploy.&rsquo; What's the best first move?</p>",
      options: [["List every possible cause you know.", "A list shows breadth but not method, and you haven't learned anything about this incident yet."],
        ["Ask scoping questions: one endpoint or all, is the median affected, every node or one, did a migration run?", "Correct. Two or three questions often halve the search, and the interviewer has answers ready."],
        ["Suggest adding a read replica.", "A fix before a diagnosis. It may not help and costs money and complexity."],
        ["Say you'd restart the database.", "It might hide the symptom for a while and destroys the evidence (statistics, caches, sessions)."]], correct: [1],
      explain: "<p>Clarify, check the impact, ask what changed, then rank hypotheses. Asking first is how a strong candidate avoids guessing.</p>" },
    { id: "pss", type: "single", diff: 2, stem: "<p>After a deploy, which view tells you fastest whether the database got slower per query or is being asked to do more?</p>",
      options: [["pg_stat_activity", "Shows what runs now, not what changed in aggregate."],
        ["pg_stat_statements, compared before and after, sorted by total time", "Correct. A higher mean per call means each query got more expensive; more calls at the same mean means more work is being sent."],
        ["pg_stat_user_tables", "Table-level counters; useful for bloat, not for which query moved."],
        ["The PostgreSQL log at the default settings", "By default it logs neither durations nor plans."]], correct: [1],
      explain: "<p>In our deploy incident, 56 calls (0.03%) took 82% of total time. Sorted by calls they were last; sorted by total time, first.</p>" },
    { id: "cast", type: "single", diff: 2, stem: "<p>The plan shows <code>Filter: ((customer_id)::numeric = '4242'::numeric)</code> on a Parallel Seq Scan, and there's an index on <code>customer_id</code> (bigint). What happened?</p>",
      options: [["The statistics are stale, so the planner prefers a scan.", "Stale statistics change estimates, not whether the index can apply to the condition at all."],
        ["The parameter is numeric, so PostgreSQL casts the column, and an index on customer_id can't serve a condition on customer_id::numeric.", "Correct. Bind the value as bigint, or cast the parameter, not the column."],
        ["The index is corrupt.", "Then the planner would still choose it; corruption shows up as wrong results or errors."],
        ["Parallel query is enabled, which disables indexes.", "Parallel plans can use indexes; here the condition rules the index out."]], correct: [1],
      explain: "<p>There's no bigint = numeric operator in the integer B-tree family, so the comparison happens in numeric. Look for casts on the column side of a condition.</p>" },
    { id: "lagsplit", type: "single", diff: 2, stem: "<p>On the primary, <code>pg_stat_replication</code> shows <code>write_lag</code> and <code>flush_lag</code> under a millisecond, while <code>replay_lag</code> grows by about 5 s every 5 s. Where's the problem?</p>",
      options: [["The network between primary and standby.", "Then write_lag would grow too: WAL wouldn't arrive."],
        ["The standby's disk is too slow to keep the WAL.", "Then flush_lag would grow."],
        ["Replay on the standby has stopped, typically waiting for a conflicting query or a lock.", "Correct. WAL arrives and is flushed but not applied. The standby's startup process wait event says why."],
        ["The primary isn't generating WAL.", "Then the lag wouldn't grow."]], correct: [2],
      explain: "<p>The three lag columns split the pipeline: send and write (network), flush (standby disk), replay (applying). Replay lag that grows one second per second means replay isn't moving at all.</p>" },
    { id: "dead", type: "single", diff: 2, stem: "<p><code>VACUUM VERBOSE</code> reports <code>tuples: 0 removed, 899831 remain, 599831 are dead but not yet removable</code>. What does that rule out, and what does it point to?</p>",
      options: [["It points to autovacuum being too slow.", "VACUUM ran to completion and still removed nothing; speed isn't the limit."],
        ["It rules out autovacuum speed and points to something holding the xmin horizon: an old transaction, a slot with xmin, a prepared transaction, or a standby with feedback.", "Correct. Next, compare the removable cutoff with pg_stat_activity, pg_replication_slots and pg_prepared_xacts."],
        ["It means the table needs VACUUM FULL.", "VACUUM FULL can't remove those rows either while the horizon is held, and it locks the table."],
        ["It means the rows are frozen.", "Frozen rows are live and visible to everyone; this is about dead ones."]], correct: [1],
      explain: "<p>&lsquo;Dead but not yet removable&rsquo; is the one line that separates &lsquo;vacuum is behind&rsquo; from &lsquo;vacuum is blocked&rsquo;.</p>" },
    { id: "xid", type: "single", diff: 3, stem: "<p>A session is <code>idle in transaction</code> for 3 minutes at Read Committed. Its <code>backend_xmin</code> is empty, but VACUUM's removable cutoff equals its <code>backend_xid</code>. How can it hold the horizon without a snapshot?</p>",
      options: [["It can't; the cutoff must come from somewhere else.", "It can: our recording showed exactly this."],
        ["It wrote something, so it has a transaction id that's still running, and versions that died after that id might still be needed if it rolled back or reads them.", "Correct. Any running transaction's xid holds the horizon, snapshot or not."],
        ["Idle sessions always hold a snapshot.", "At Read Committed the snapshot ends with each statement; that's why backend_xmin is empty."],
        ["The cutoff is the oldest xid in the table.", "The cutoff comes from running transactions and snapshots, not from table contents."]], correct: [1],
      explain: "<p>Sort pg_stat_activity by <code>xact_start</code> and look at both <code>backend_xid</code> and <code>backend_xmin</code>. Filtering on backend_xmin alone misses writers that went idle.</p>" },
    { id: "volatile", type: "single", diff: 2, stem: "<p>Redis with <code>maxmemory-policy volatile-lru</code> refuses writes with OOM. <code>INFO keyspace</code> shows <code>keys=31053,expires=0</code>. What else has probably happened?</p>",
      options: [["Nothing; refusing writes is the only effect.", "Before nothing was left to evict, the policy evicted every key with a TTL."],
        ["Every key that had a TTL was evicted first, so whatever had TTLs (sessions, in our run) is gone.", "Correct. evicted_keys showed 30,000, and sessions fell from 20,000 to 0 while writes still succeeded."],
        ["Redis wrote the extra keys to disk.", "Redis doesn't spill keys to disk."],
        ["The keys without TTLs were evicted.", "volatile-* policies never evict keys without a TTL."]], correct: [1],
      explain: "<p>The most damaging part of this incident is silent. Alert on evicted_keys, not only on errors.</p>" },
    { id: "mongo", type: "single", diff: 2, stem: "<p>A MongoDB member with <code>priority: 2</code> has a flaky network. Each 20-second outage while it's primary causes how many elections, with default settings?</p>",
      options: [["None: priorities prevent elections.", "Priorities cause elections when a higher-priority member becomes eligible."],
        ["One: another member takes over.", "That's what happens with equal priorities."],
        ["Two: one when it loses the majority, one when it returns and takes over by priority.", "Correct. We recorded three outages and six elections, in both runs."],
        ["It depends only on electionTimeoutMillis.", "The timeout changes how long each election takes, not the priority takeover."]], correct: [2],
      explain: "<p>electionMetrics showed priorityTakeover 3 on m1 and electionTimeout 3 on m3. Lowering m1's priority cut it to one election per outage, then none while it was a secondary.</p>" },
    { id: "tomb", type: "numeric", diff: 1, stem: "<p>With default settings, how many tombstones can a single Cassandra read scan before the read is aborted? (It logs a warning at 1,000.)</p>", answer: 100000, tol: 0, unit: "tombstones",
      mistakes: { 1000: "That's the warning threshold.", 10000: "Ten times too low; the failure threshold is 100,000.", 1000000: "Ten times too high." },
      explain: "<p><code>tombstone_failure_threshold</code> is 100,000 in cassandra.yaml; above it the read fails with a tombstone overwhelming error.</p>" },
    { id: "order", type: "order", diff: 1, stem: "<p>Put the steps of a debugging answer in order.</p>",
      items: ["Clarify the symptom and its scope", "Check the impact; mitigate if a safe step is obvious", "Ask what changed", "Rank two to four hypotheses", "Run the check that separates them", "Fix the cause", "Add the alert or guard rail that would have caught it"], start: [4, 0, 6, 2, 5, 1, 3],
      explain: "<p>The loop in the diagram. Steps 4 and 5 repeat until one hypothesis is left; a mitigation can come as early as step 2 when the impact is severe.</p>" }
  ];

  const OES = [
    { id: "deploy", code: "D", label: "Design / debugging", diff: 2, prompt: "&lsquo;p99 latency doubled after a deploy. Find out why.&rsquo; Answer as if the interviewer will answer your questions.",
      model: "<p>Start by scoping: one endpoint or all, the median too or only the tail, every node or one, and did the deploy include a migration. Then separate &lsquo;slower per query&rsquo; from &lsquo;more work&rsquo;: compare <code>pg_stat_statements</code> before and after, sorted by total time. If one query moved up, take its plan with <code>EXPLAIN (ANALYZE, BUFFERS)</code> and look for a plan change: a scan instead of an index, often from a type mismatch or a function on the column, or a row estimate that's far off. Sample wait events to see whether backends wait on locks, I/O or CPU, and rule out lock queues and pool exhaustion. If nothing in the database changed, the application probably sends more work (an N+1, retries, a bigger pool).</p><p>In our recording a parameter changed from bigint to numeric: 56 calls a minute became 82% of database time as parallel sequential scans, and even untouched queries' p99 quadrupled from CPU contention. Mitigate by rolling back or fixing the bind type; prevent with p99 alerts, a per-deploy query comparison and <code>auto_explain</code>.</p>",
      must: ["Scoping questions before causes", "pg_stat_statements before and after, by total time", "The plan of the query that moved"],
      nice: ["Rules out locks and the pool explicitly"], senior: ["Explains why untouched queries got slower (shared CPU)", "A guard rail per deploy"],
      flags: ["Jumps to adding an index or hardware", "Looks only at averages"],
      follow: ["The median also doubled. What changes?", "Nothing in pg_stat_statements changed. Where next?"] },
    { id: "bloat", code: "W", label: "Why / mechanism", diff: 2, prompt: "&lsquo;A table is three times its expected size.&rsquo; Diagnose it and say what you'd do.",
      model: "<p>Same rows but more space means old versions or free space, not data. Check <code>n_dead_tup</code> and <code>last_autovacuum</code> / <code>autovacuum_count</code> in <code>pg_stat_user_tables</code>. If autovacuum isn't running, find out why (disabled on the table, thresholds too high for a huge table, workers busy elsewhere). If it runs, read its verdict in <code>VACUUM VERBOSE</code> or the autovacuum log: &lsquo;dead but not yet removable&rsquo; and a removable cutoff that's very old mean the horizon is held. Find the holder: <code>pg_stat_activity</code> by <code>xact_start</code> (both <code>backend_xid</code> and <code>backend_xmin</code>), <code>pg_replication_slots</code> (<code>xmin</code>), <code>pg_prepared_xacts</code>, and standbys with feedback.</p><p>Remove the holder, let VACUUM clean, and only then decide about shrinking: VACUUM makes space reusable but doesn't return it; <code>pg_repack</code> shrinks online, <code>VACUUM FULL</code> under an exclusive lock. Prevent with <code>idle_in_transaction_session_timeout</code>, <code>transaction_timeout</code> and an alert on the oldest transaction's age. In our run one idle transaction tripled a 51 MB table in 200 s while autovacuum ran 18 times and removed nothing.</p>",
      must: ["Dead versions vs autovacuum activity", "Dead but not yet removable means a held horizon", "Finds the holder"],
      nice: ["All four horizon holders"], senior: ["VACUUM doesn't shrink; repack vs VACUUM FULL and the lock", "Timeout and alert as guard rails"],
      flags: ["Recommends VACUUM FULL first", "Tunes autovacuum without checking what it reports"],
      follow: ["It's an index that's three times its size, not the table. What changes?", "Why doesn't VACUUM give the space back?"] },
    { id: "lag", code: "D", label: "Design / debugging", diff: 2, prompt: "&lsquo;Replica lag keeps growing.&rsquo; How do you tell a slow network, a slow replica and a blocked replica apart?",
      model: "<p>Use the three lag columns in <code>pg_stat_replication</code> on the primary, plus the byte gaps between <code>sent_lsn</code>, <code>flush_lsn</code> and <code>replay_lsn</code>. If <code>write_lag</code> grows, WAL isn't arriving: network or the WAL sender. If <code>flush_lag</code> grows, the standby can't write WAL fast enough: its disk. If only <code>replay_lag</code> grows, WAL arrives and is safe but isn't applied: replay is slow (one process replaying a heavy write load, or waiting on I/O) or blocked. Replay lag that rises one second per second means it's not moving at all, and the standby's startup process wait event names the reason, such as <code>RecoveryConflictSnapshot</code> or a lock.</p><p>Blocked replay usually means a long query on the standby plus <code>max_standby_streaming_delay = -1</code>. Cancelling the query lets replay catch up; the long-term choice is between cancelled reports (finite delay), bloat on the primary (<code>hot_standby_feedback</code>) and a separate reporting replica.</p>",
      must: ["The three lag columns and what each isolates", "Replay blocked vs slow"],
      nice: ["The startup process's wait event"], senior: ["The trade-off between delay, feedback and a separate replica"],
      flags: ["Answers only with &lsquo;scale the replica&rsquo;", "Doesn't distinguish received from replayed"],
      follow: ["pg_stat_database_conflicts shows zero. Does that rule out conflicts?", "What's the risk of failing over to this replica now?"] },
    { id: "conn", code: "D", label: "Design / debugging", diff: 2, prompt: "Not in the room: &lsquo;The app suddenly gets &ldquo;remaining connection slots are reserved&rdquo; errors from PostgreSQL.&rsquo; Diagnose it.",
      model: "<p>Clarify what changed: more app instances (autoscaling), a pool size change, a new service, or slower queries. Then look at <code>pg_stat_activity</code> grouped by <code>state</code>, <code>usename</code> and <code>application_name</code>. Many <code>idle</code> connections mean pools are oversized or multiplied (each instance's pool adds up to more than <code>max_connections</code>); many <code>idle in transaction</code> mean the app holds transactions open; many <code>active</code> waiting on locks mean a blocking chain (use <code>pg_blocking_pids()</code>), and slow queries hold connections longer, so pools grow to their maximum.</p><p>Mitigate by finding and ending the blockers or the idle-in-transaction sessions, or temporarily reducing pool sizes; don't just raise <code>max_connections</code>, which costs memory per backend and adds contention past the core count. Fix with a pooler such as PgBouncer in transaction mode, pools sized to cores, and timeouts (<code>idle_in_transaction_session_timeout</code>, a pool acquire timeout). IV.2 measured why more connections stop adding throughput.</p>",
      must: ["pg_stat_activity grouped by state and application", "Idle vs idle in transaction vs active-waiting"],
      nice: ["Pools of pools after autoscaling"], senior: ["Why raising max_connections is the wrong fix", "A pooler and timeouts"],
      flags: ["Raises max_connections as the answer", "Doesn't ask what changed"],
      follow: ["The connections are all active and waiting on Lock. Next step?", "Why can transaction pooling break some applications?"] },
    { id: "unknown", code: "D", label: "Design / debugging", diff: 3, prompt: "You've checked the obvious signals and nothing explains the symptom. The interviewer asks: &lsquo;What now?&rsquo;",
      model: "<p>Say what you've ruled out and why, so the interviewer sees the narrowing. Then widen in a structured way: go back to &lsquo;what changed&rsquo; beyond the deploy (traffic mix, data volume, a batch job, statistics, a dependency, the infrastructure: noisy neighbour, disk, network), and go one layer out from the database (the client side: pool wait time, retries, timeouts, DNS). Look at the signal that says <i>why</i> something waits rather than how busy a resource is: wait events, lock graphs, a slow-query log with plans. Compare a good period with a bad one side by side.</p><p>If you can, reproduce it in a copy with the same data and load. And mitigate in parallel if users are affected: a safe rollback or failover doesn't need the root cause. Ending with &lsquo;I'd escalate to the database vendor&rsquo; without any of this reads as giving up.</p>",
      must: ["States what's ruled out and why", "Widens to what changed and the client side"],
      nice: ["Compares a good period with a bad one"], senior: ["Signals of why something waits, not how busy it is", "Mitigates in parallel"],
      flags: ["Goes silent or guesses randomly", "Proposes more hardware without evidence"],
      follow: ["How would you reproduce it safely?", "When would you fail over without knowing the cause?"] }
  ];

  const WRONG = [
    ["Add an index.", "The deploy incident had the index already; the query couldn't use it because of a cast. Check the plan before adding anything."],
    ["The median is fine, so the database is fine.", "Our median didn't move while p99 quadrupled. Tail latency hides contention from rare expensive queries."],
    ["The slow query is fine on its own, so it can't be the cause.", "56 calls a minute took 82% of the database's time and slowed every other query. Rank by total time."],
    ["Make autovacuum more aggressive.", "Autovacuum ran 18 times and removed nothing because a transaction held the horizon. Read what VACUUM reports first."],
    ["Run VACUUM FULL to fix bloat.", "Not while the horizon is held, and it locks the table for the whole rewrite. Remove the holder, VACUUM, then repack if you need the space."],
    ["The replica is lagging, so it needs more resources.", "Our standby was nearly idle; replay was waiting for a query. Check which lag column grows."],
    ["pg_stat_database_conflicts is zero, so there are no recovery conflicts.", "It counts cancelled queries. With max_standby_streaming_delay = -1 nothing is cancelled; replay just waits."],
    ["Redis is full, so raise maxmemory.", "Keys without a TTL never leave; it fills again. And volatile-lru had already evicted the sessions."],
    ["High fragmentation is why Redis refuses writes.", "Eviction compares used_memory, not RSS. Our 1.53 fragmentation ratio was real but irrelevant."],
    ["Lower electionTimeoutMillis so failover is faster.", "With a flaky network that causes more elections. The fix was the priority of the flaky member."],
    ["Cassandra timeouts mean the cluster needs more nodes.", "One partition was slow because of the tombstones in it; more nodes don't change what a read of that partition scans."],
    ["Listing every metric you know.", "A list isn't a method. Name the check that separates two causes and what each result would mean."],
    ["Presenting the mitigation as the fix.", "Cancelling the report or raising a limit stops the impact; the cause is still there. Say both, and what each costs."],
    ["Restart it and see.", "It destroys the evidence (statistics, caches, the stuck session) and often brings the symptom back later."]
  ];

  Course.lesson({
    id: "m07-l02",
    setup() {
      const seg = $("#irPick"), btns = Array.from(seg.querySelectorAll("button"));
      const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
      btns.forEach(b => b.addEventListener("click", () => { cur = Number(b.dataset.v); set(cur); renderIr(); }));
      set(0); renderIr(); renderSum();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
