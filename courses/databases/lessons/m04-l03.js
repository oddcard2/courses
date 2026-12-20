/* Lesson IV.3 (m04-l03): Partitioning a large table.
 * Widgets: where does this row go (rt), does this query prune (pq), purge old data (pg),
 * the lock queue behind a partition change (lq), what many partitions cost (np), should this table be partitioned (sp).
 * Recorded on PostgreSQL 18.7 (docker postgres:18) and MySQL 8.4.13 (docker mysql:8.4) on 2026-12-20, 4 vCPU VM, default settings.
 * pq: 20,000,000 rows, 100 days x 200,000 (1 Sep to 9 Dec 2026), plain table vs 122 day partitions (1 Sep to 31 Dec);
 *     EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) from a Python client, median of 5 runs after a warm-up,
 *     max_parallel_workers_per_gather = 0; two sessions for "day" and "id" (ranges below cover both).
 * pg: same tables; WAL from pg_current_wal_lsn() after a CHECKPOINT; 50M/day = per-day figures x 250 (arithmetic).
 * lq: three psycopg connections one second apart; states from pg_stat_activity, pg_blocking_pids(), pg_locks.
 * np: tables m1 (plain), m10 ... m4000, 100 rows per partition, PK (id, k) + index on v;
 *     planning: median of 10 EXPLAIN ANALYZE on each of 5 connections (new connection = the first one);
 *     memory: RssAnon of the backend from the host's /proc; inserts: pgbench -c 4 -j 2 -T 10, two runs.
 * rt: hash placement read back with tableoid::regclass for user_id 1..16, MODULUS 4.
 * sp: a checklist, not a measurement. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, pct, num, numSub, cls) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><div class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</div><div class="ap-bar"><i style="width:' + Math.max(0.6, Math.min(100, pct)).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + num + "</span>" + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</div></div>";
  }
  const ms = (x) => x >= 1000 ? (x / 1000).toFixed(x >= 10000 ? 1 : 2) + " s" : x >= 10 ? nf(x) + " ms" : x >= 1 ? x.toFixed(2) + " ms" : x.toFixed(3) + " ms";

  /* ---------------------------------------------------------------- where does this row go (rt) */
  const RT = [
    { sql: "PARTITION BY RANGE (created_at)", parts: [["events_20261206", "[Dec 6, Dec 7)"], ["events_20261207", "[Dec 7, Dec 8)"], ["events_20261208", "[Dec 8, Dec 9)"], ["events_20261209", "[Dec 9, Dec 10)"]],
      rows: [["2026-12-08 14:02", 2, "Inside [Dec 8, Dec 9): a binary search over the bounds finds the partition."],
             ["2026-12-09 00:00:00", 3, "Lower bounds are inclusive and upper bounds exclusive, so midnight belongs to the new day, not the old one."],
             ["2026-12-08 23:59:59.999", 2, "Still before the exclusive upper bound of Dec 8."],
             ["2026-12-12 09:00", -1, "No partition covers Dec 12: the job that creates partitions ahead stopped three days ago."]] },
    { sql: "PARTITION BY LIST (region)", parts: [["orders_eu", "IN ('de', 'fr', 'nl')"], ["orders_us", "IN ('us')"], ["orders_apac", "IN ('jp', 'sg')"]],
      rows: [["'fr'", 0, "Listed in orders_eu."], ["'us'", 1, "Listed in orders_us."], ["'sg'", 2, "Listed in orders_apac."],
             ["'br'", -1, "Brazil was never listed. Recorded: ERROR: no partition of relation \"l\" found for row."]] },
    { sql: "PARTITION BY HASH (user_id), MODULUS 4", parts: [["users_h0", "REMAINDER 0"], ["users_h1", "REMAINDER 1"], ["users_h2", "REMAINDER 2"], ["users_h3", "REMAINDER 3"]],
      rows: [["user_id = 1", 0, "Recorded placement. The hash, not the value, picks the partition."], ["user_id = 2", 2, "Recorded placement: next to 1 in value, far away in storage."],
             ["user_id = 7", 3, "Recorded placement."], ["user_id = 8", 1, "Recorded placement. 7 and 8 are neighbours but live in different partitions, so BETWEEN 7 AND 9 must read all four."],
             ["user_id = 12", 0, "Recorded placement: shares a partition with 1, 14 and 16."]] }];
  let rtS = 0, rtR = 0;
  function buildRtRows() {
    $("#rtR").innerHTML = RT[rtS].rows.map((r, i) => '<button type="button" data-v="' + i + '">' + esc(r[0]) + "</button>").join("");
    segInit("rtR", rtR, v => { rtR = v; renderRt(); });
  }
  function renderRt() {
    const S = RT[rtS], r = S.rows[rtR], def = $("#rtD").checked && rtS !== 2;
    $("#rtD").disabled = rtS === 2;
    $("#rtSql").textContent = S.sql + "  \u2190  INSERT ... " + r[0];
    let html = S.parts.map((p, i) => '<div class="pt-part' + (i === r[1] ? " pt-hit" : "") + '"><b>' + esc(p[0]) + '</b><span class="ap-sub">' + esc(p[1]) + "</span>" + (i === r[1] ? '<span class="ap-sub">\u2190 row goes here</span>' : "") + "</div>").join("");
    if (def) html += '<div class="pt-part pt-def' + (r[1] < 0 ? " pt-hit" : "") + '"><b>' + (rtS === 0 ? "events" : "orders") + '_default</b><span class="ap-sub">DEFAULT</span>' + (r[1] < 0 ? '<span class="ap-sub">\u2190 row goes here</span>' : "") + "</div>";
    else if (r[1] < 0) html += '<div class="pt-part pt-miss"><b>ERROR</b><span class="ap-sub">no partition of relation found for row</span></div>';
    $("#rtParts").innerHTML = html;
    let why = "<b>Why.</b> " + esc(r[2]);
    if (r[1] < 0 && def) why += " With a default partition the insert succeeds and the row hides there; creating the right partition later fails until the row is moved out.";
    if (rtS === 2) why += " A hash-partitioned table can't have a default partition: every value already has a remainder.";
    $("#rtWhy").innerHTML = why;
  }

  /* ---------------------------------------------------------------- does this query prune (pq), recorded */
  const ALL = [0, 121], DEC8 = 98;
  const PQ = [
    { l: "One day by its bounds", q: "SELECT kind, count(*) FROM events\nWHERE created_at >= '2026-12-08' AND created_at < '2026-12-09'\nGROUP BY kind;", mode: "plan", cells: [DEC8, DEC8],
      p: { n: "1 of 122", plan: "0.13 to 0.20 ms", exe: "32 to 37 ms", buf: 2062 }, f: { plan: "0.13 to 0.24 ms", exe: "114 to 180 ms", buf: 200468 },
      why: "Constants on the bare key: the planner keeps one partition and scans it sequentially (2,062 pages). The plain table needs its <code>created_at</code> index and fetches the day's pages once per row: 200,468 buffer visits for the same 2,062 pages. A bare <code>count(*)</code> is different: in the lab's smaller copy the plain table answered it from the index alone (an index-only scan) faster than a scan of the partition." },
    { l: "One user, last 7 days", q: "SELECT * FROM events\nWHERE user_id = 4242\n  AND created_at >= '2026-12-02' AND created_at < '2026-12-09';", mode: "plan", cells: [92, 98],
      p: { n: "7 of 122", plan: "0.18 ms", exe: "0.08 ms", buf: 23 }, f: { plan: "0.03 ms", exe: "0.007 ms", buf: 6 },
      why: "Pruned to 7 partitions, but each needs its own index probe: 23 buffers against 6 on the plain table's single <code>(user_id, created_at)</code> index. Both are fast; partitioning doesn't help an indexed lookup, it splits it." },
    { l: "One day written as created_at::date", q: "SELECT count(*) FROM events\nWHERE created_at::date = '2026-12-08';", mode: "none", cells: ALL,
      p: { n: "122 of 122", plan: "1.4 to 2.5 ms", exe: "2.0 to 2.5 s", buf: 206200 }, f: { plan: "0.11 ms", exe: "1.5 to 2.2 s", buf: 206186 },
      why: "The cast hides the key: the planner can't compare <code>created_at::date</code> with the bounds, so it scans all 20 million rows in 122 tables. The plain table does the same scan in one. Write <code>created_at &gt;= '2026-12-08' AND created_at &lt; '2026-12-09'</code> instead." },
    { l: "One day written with date_trunc", q: "SELECT count(*) FROM events\nWHERE date_trunc('day', created_at) = '2026-12-08';", mode: "none", cells: ALL,
      p: { n: "122 of 122", plan: "1.4 to 3.6 ms", exe: "2.3 to 3.8 s", buf: 206200 }, f: { plan: "0.08 ms", exe: "2.0 to 2.9 s", buf: 206186 },
      why: "Same as the cast: a function of the key. An expression index can make the plain table fast for this, but pruning only works on the key itself." },
    { l: "One row by id only", q: "SELECT * FROM events\nWHERE id = 12345678;", mode: "none", cells: ALL,
      p: { n: "122 of 122", plan: "1.0 to 2.1 ms", exe: "1.1 to 1.9 ms", buf: 301 }, f: { plan: "0.012 to 0.05 ms", exe: "0.006 to 0.015 ms", buf: 4 },
      why: "The primary key is <code>(id, created_at)</code>, so there is one index per partition and the planner must probe all 122: about 2 to 3 pages each. The plain table walks one 3-level index. About 200 times slower, for the most common query an API makes." },
    { l: "One row by id and its day", q: "SELECT * FROM events\nWHERE id = 12345678\n  AND created_at >= '2026-10-02' AND created_at < '2026-10-03';", mode: "plan", cells: [31, 31],
      p: { n: "1 of 122", plan: "0.05 to 0.10 ms", exe: "0.011 ms", buf: 3 }, f: { plan: "0.03 to 0.05 ms", exe: "0.012 ms", buf: 4 },
      why: "Give the lookup its time and it is as fast as the plain table: one partition, one index probe. If the API can carry the timestamp, or the id encodes it (UUIDv7), lookups stay cheap." },
    { l: "One user, all time", q: "SELECT * FROM events\nWHERE user_id = 4242;", mode: "none", cells: ALL,
      p: { n: "122 of 122", plan: "1.6 to 2.0 ms", exe: "1.7 to 1.9 ms", buf: 319 }, f: { plan: "0.02 to 0.05 ms", exe: "0.018 ms", buf: 23 },
      why: "No time bound: 122 index probes for 19 rows. Fine once; a hot path that does this thousands of times a second pays roughly 100 times more CPU." },
    { l: "Whole table, count by kind", q: "SELECT kind, count(*) FROM events\nGROUP BY kind;", mode: "none", cells: ALL,
      p: { n: "122 of 122", plan: "1.2 to 1.7 ms", exe: "4.8 to 6.0 s", buf: 206200 }, f: { plan: "0.09 to 0.15 ms", exe: "3.0 to 4.0 s", buf: 206186 },
      why: "Both read every page. Partitioning gains nothing for whole-table work; here it was slightly slower (122 scans feeding an Append). With parallel query on, both would use several workers." },
    { l: "Last 12 days via now()", q: "SELECT count(*) FROM events\nWHERE created_at > now() - interval '12 days';", mode: "start", cells: [98, 121],
      p: { n: "24 kept, 98 removed", plan: "1.7 to 3.2 ms", exe: "64 to 93 ms", buf: 2832 }, f: null,
      why: "<code>now()</code> is fixed for the statement but not at planning time, so the plan holds all 122 partitions and drops 98 when the executor starts (<code>Subplans Removed: 98</code>). The 24 kept run from 8 December to the 22 empty future days. Planning still paid for 122 partitions." },
    { l: "Prepared statement, generic plan", q: "PREPARE p(timestamptz, timestamptz) AS\n  SELECT count(*) FROM events WHERE created_at >= $1 AND created_at < $2;\nSET plan_cache_mode = force_generic_plan;\nEXECUTE p('2026-12-08', '2026-12-09');", mode: "start", cells: [DEC8, DEC8],
      p: { n: "1 kept, 121 removed", plan: "2.0 ms (one run)", exe: "40 ms (one run)", buf: 2062 }, f: null,
      why: "A generic plan doesn't know the parameters, so it holds every partition and prunes at start-up: <code>Subplans Removed: 121</code>. Pruning works, but every partition is still locked first; the cost of that grows with the partition count (next section)." },
    { l: "Lower bound from a subquery", q: "SELECT count(*) FROM events\nWHERE created_at >= (SELECT timestamptz '2026-12-08');", mode: "exec", cells: [98, 121],
      p: { n: "24 ran of 122", plan: "1.5 to 2.8 ms", exe: "67 to 98 ms", buf: 4124 }, f: null,
      why: "The value comes from an InitPlan that runs during execution, so 98 partitions appear in the plan marked <code>(never executed)</code>. Joins work the same way when the partitioned table is the inner side of a nested loop; a hash join can't prune." },
    { l: "Date OR another column", q: "SELECT count(*) FROM events\nWHERE created_at >= '2026-12-08' OR kind = 99;", mode: "none", cells: ALL,
      p: { n: "122 of 122", plan: "1.8 to 3.0 ms", exe: "1.2 to 1.3 s", buf: 206200 }, f: null,
      why: "A row with <code>kind = 99</code> could be in any partition, so none can be ruled out. Split such a query into two with <code>UNION ALL</code> if the second branch has its own index." }];
  let pq = 0;
  function renderPq() {
    const Q = PQ[pq];
    $("#pqSql").textContent = Q.q;
    let cells = "";
    for (let i = 0; i < 122; i++) {
      const on = i >= Q.cells[0] && i <= Q.cells[1];
      const cls = !on ? "" : Q.mode === "plan" ? "pt-ok" : Q.mode === "none" ? "pt-on" : "pt-rt";
      cells += "<i" + (cls ? ' class="' + cls + '"' : "") + "></i>";
    }
    $("#pqStrip").innerHTML = cells;
    const P = Q.p, F = Q.f;
    $("#pqKp").innerHTML =
      kpi("partitions", P.n, Q.mode === "plan" ? "pruned while planning" : Q.mode === "start" ? "pruned at executor start-up" : Q.mode === "exec" ? "pruned during execution" : "no pruning", Q.mode === "none" ? "pt-bad" : Q.mode === "plan" ? "pt-ok" : "pt-warn") +
      kpi("partitioned: planning / execution", P.plan + " / " + P.exe, nf(P.buf) + " buffers") +
      (F ? kpi("plain table: planning / execution", F.plan + " / " + F.exe, nf(F.buf) + " buffers") : kpi("plain table", "n/a", "the comparison is about pruning only"));
    $("#pqWhy").innerHTML = "<b>Reading it.</b> " + Q.why;
  }

  /* ---------------------------------------------------------------- purge old data (pg), recorded */
  const PG = [
    { n: "DELETE one day, plain table", sub: "200,000 rows found by the created_at index", t: 0.28, tr: "0.27 to 0.29 s", wal: 27, back: "none", lock: "row locks; VACUUM later", scale: true, cls: "pt-badrow" },
    { n: "DELETE ten days, then VACUUM", sub: "2 million rows; VACUUM visits table and 3 indexes", t: 4.65, tr: "2.7 s + 2.0 s", wal: 863, back: "none", lock: "row locks; VACUUM later", scale: true, cls: "pt-badrow" },
    { n: "DELETE all rows of one partition", sub: "the same work, just in a smaller table", t: 0.075, tr: "75 ms", wal: 27, back: "none", lock: "row locks; VACUUM later", scale: true, cls: "pt-warnrow" },
    { n: "TRUNCATE the partition", sub: "new empty files; the table stays", t: 0.0084, tr: "8 ms", wal: 0.018, back: "all", lock: "ACCESS EXCLUSIVE on the partition only", scale: false, cls: "pt-goodrow" },
    { n: "DETACH ... CONCURRENTLY, then DROP", sub: "two short steps; reads and writes go on (WAL shown for the detach)", t: 0.0154, tr: "8 ms + 8 ms", wal: 0.105, back: "all", lock: "SHARE UPDATE EXCLUSIVE on the parent", scale: false, cls: "pt-goodrow" },
    { n: "DROP TABLE the partition", sub: "files unlinked at commit", t: 0.013, tr: "13 ms", wal: 0.203, back: "all", lock: "ACCESS EXCLUSIVE on the parent", scale: false, cls: "pt-goodrow" }];
  let pgS = 0;
  const mbs = (x) => x >= 1024 ? (x / 1024).toFixed(x >= 10240 ? 0 : 1) + " GB" : x >= 1 ? nf(x) + " MB" : nf(x * 1024) + " kB";
  function renderPg() {
    const k = pgS ? 250 : 1;
    const rows = PG.map(r => ({ ...r, T: r.scale ? r.t * k : r.t, W: r.scale ? r.wal * k : r.wal }));
    const max = Math.max(...rows.map(r => r.W));
    $("#pgRows").innerHTML = rows.map(r => row(esc(r.n), esc(r.sub) + " &middot; lock: " + esc(r.lock), r.W / max * 100,
      mbs(r.W) + " WAL", (pgS && r.scale ? "about " + ms(r.T * 1000) : r.tr) + " &middot; space back: " + r.back, r.cls)).join("");
    $("#pgWhy").innerHTML = pgS
      ? "<b>Reading it.</b> At 50 million rows a day, deleting one day is about 70 s and 6.6 GB of WAL every night, plus a VACUUM of similar size, and replicas and the WAL archive receive all of it. The table never gets smaller. Dropping the partition is still about 13 ms and 0.2 MB. The bars show WAL, on a scale where the drop is invisible."
      : "<b>Reading it.</b> The three DELETE rows write about 140 bytes of WAL per row and give no space back to the operating system; the dead rows wait for VACUUM, which writes more. TRUNCATE, DETACH and DROP work on files, not rows. The lock column is the catch: DROP needs the parent exclusively (next widget).";
  }

  /* ---------------------------------------------------------------- the lock queue (lq), recorded */
  const LQ = [
    { b: "DROP TABLE events_20260906;", wait: true, bt: "3.02 s", c: "2.03 s", cwait: true, lock: "AccessExclusiveLock on events (waiting)", res: "ok",
      why: "B needs <code>ACCESS EXCLUSIVE</code> on the parent, which conflicts with A's <code>ACCESS SHARE</code>. C asks for <code>ACCESS SHARE</code>, compatible with A, but must queue behind B's pending request. Every new query on <code>events</code> now waits for A to finish." },
    { b: "ALTER TABLE events DETACH PARTITION events_20260907;", wait: true, bt: "3.02 s", c: "2.03 s", cwait: true, lock: "AccessExclusiveLock on events (waiting)", res: "ok",
      why: "A plain DETACH takes the same <code>ACCESS EXCLUSIVE</code> lock as DROP, with the same queue." },
    { b: "CREATE TABLE events_20270101 PARTITION OF events FOR VALUES FROM ('2027-01-01') TO ('2027-01-02');", wait: true, bt: "3.01 s", c: "2.02 s", cwait: true, lock: "AccessExclusiveLock on events (waiting)", res: "ok",
      why: "Adding a partition with <code>PARTITION OF</code> also locks the parent exclusively in PostgreSQL 18. A job that creates tomorrow's partition at a busy moment can stall the table." },
    { b: "ALTER TABLE events DETACH PARTITION events_20260908 CONCURRENTLY;", wait: true, bt: "3.01 s", c: "0.016 s", cwait: false, lock: "ShareUpdateExclusiveLock on events", res: "ok",
      why: "DETACH CONCURRENTLY holds only <code>SHARE UPDATE EXCLUSIVE</code>, which doesn't conflict with reads or writes. It still waits until no transaction can see the partition as part of the table, so B takes as long as A, but nobody waits behind it." },
    { b: "ALTER TABLE events ATTACH PARTITION events_20270102 FOR VALUES FROM ('2027-01-02') TO ('2027-01-03');", wait: false, bt: "0.004 s", c: "0.015 s", cwait: false, lock: "ShareUpdateExclusiveLock on events", res: "ok",
      why: "ATTACH needs only <code>SHARE UPDATE EXCLUSIVE</code> on the parent (and <code>ACCESS EXCLUSIVE</code> on the table being attached, which nobody else uses). It didn't wait for A at all. Create the table on its own, then attach it." },
    { b: "TRUNCATE events_20261001;", wait: false, bt: "0.014 s", c: "0.021 s", cwait: false, lock: "AccessExclusiveLock on events_20261001 only", res: "ok",
      why: "TRUNCATE of a partition locks that partition, not the parent. A was reading another day, so nothing conflicted. It empties the day but keeps the table." },
    { b: "SET lock_timeout = '500ms'; DROP TABLE events_20260909;", wait: true, bt: "0.50 s", c: "0.012 s", cwait: false, lock: "gave up after 500 ms", res: "err",
      why: "With <code>lock_timeout</code>, B gives up instead of holding the queue: <code>canceling statement due to lock timeout</code>. C ran after B had left the queue. The retention job retries later; a short timeout and a retry loop is the standard pattern." }];
  let lqD = 0, lqStep = 0;
  const LQSTEPS = ["A opens a transaction and reads 8 December", "B starts the partition change", "C reads 7 December, one second later", "A commits"];
  function sess(who, sql, st, cls) {
    return '<div class="pt-s ' + cls + '"><span class="pt-who">' + who + "</span><code>" + esc(sql) + '</code><span class="pt-st">' + st + "</span></div>";
  }
  function renderLq() {
    const D = LQ[lqD], s = lqStep;
    const aSql = "BEGIN; SELECT count(*) FROM events WHERE created_at >= '2026-12-08' AND created_at < '2026-12-09';";
    const cSql = "SELECT count(*) FROM events WHERE created_at >= '2026-12-07' AND created_at < '2026-12-08';";
    let h = sess("A", aSql, s < 3 ? "idle in transaction" : "committed", s < 3 ? "pt-run" : "pt-done");
    if (s < 1) h += sess("B", D.b, "not started", "pt-idle");
    else if (s < 3) h += D.res === "err" && s >= 1 ? sess("B", D.b, "ERROR after " + D.bt, "pt-err") : D.wait ? sess("B", D.b, "waiting for A", "pt-wait") : sess("B", D.b, "done in " + D.bt, "pt-done");
    else h += D.res === "err" ? sess("B", D.b, "ERROR after " + D.bt, "pt-err") : sess("B", D.b, "done after " + D.bt, "pt-done");
    if (s < 2) h += sess("C", cSql, "not started", "pt-idle");
    else if (s < 3) h += D.cwait ? sess("C", cSql, "waiting for B", "pt-wait") : sess("C", cSql, "done in " + D.c, "pt-done");
    else h += sess("C", cSql, (D.cwait ? "done after " : "done in ") + D.c, "pt-done");
    $("#lqSess").innerHTML = h;
    $("#lqStep").textContent = "Step " + (s + 1) + " of 4: " + LQSTEPS[s];
    $("#lqPrev").disabled = s === 0; $("#lqNext").disabled = s === 3;
    $("#lqWhy").innerHTML = s === 0 ? "<b>Reading it.</b> A holds <code>AccessShareLock</code> on <code>events</code> and on <code>events_20261208</code>, the one partition its query needs. Press Next step." : "<b>B's lock:</b> " + esc(D.lock) + ". " + D.why;
  }

  /* ---------------------------------------------------------------- what many partitions cost (np), recorded */
  const NPN = [1, 10, 100, 1000, 4000];
  const NP = [
    { k: "Planning, warm connection", unit: "ms", a: [0.016, 0.027, 0.0185, 0.0265, 0.03], b: [0.015, 0.079, 0.754, 22.06, 101.9], al: "pruned to one partition", bl: "not pruned (WHERE v = ...)",
      why: "A pruned query plans in about 0.02 ms whatever the count. A query that can't prune plans every partition: 22 ms at 1,000, 102 ms at 4,000, before it reads a row. Its execution, opening 1,000 or 4,000 empty-ish tables and indexes, added 15 ms and 57 ms more." },
    { k: "Planning, first query on a new connection", unit: "ms", a: [0.495, 0.654, 1.067, 6.506, 24.88], b: [0.412, 1.249, 11.21, 88.59, 429.2], al: "pruned to one partition", bl: "not pruned",
      why: "A new backend loads the catalog entries of every partition the planner looks at, even when it prunes: 6.5 ms at 1,000 partitions, 25 ms at 4,000, and 89 ms and 429 ms for the unpruned query. A pool that recycles connections often pays this again and again." },
    { k: "Locks held by one SELECT", unit: "locks", a: [4, 7, 7, 7, 7], b: [4, 34, 304, 3004, 12004], al: "pruned to one partition", bl: "not pruned",
      why: "Every partition and every index the planner opens is locked until the transaction ends: 3 per partition here (table, primary key, index on v). Only 64 fit in the backend's fast-path slots; the rest use the shared lock table, sized for 6,400 by default. At 4,000 partitions the same query with parallel workers failed with <code>out of shared memory</code>." },
    { k: "Backend private memory after one unpruned query", unit: "MB", a: [3.1, null, 3.1, 3.1, 3.1], b: [3.3, null, 6.5, 33.2, 174.1], al: "fresh connection", bl: "after touching every partition",
      why: "Each backend caches what it has opened: 33 MB at 1,000 partitions and 174 MB at 4,000, per connection, kept until the connection closes (lesson IV.2). 100 such connections at 4,000 partitions is 17 GB." },
    { k: "One-row lookup with a prepared statement", unit: "ms", a: [0.024, 0.0635, 0.065, 0.122, 0.0485], b: [0.0085, 0.017, 0.0395, 0.41, 84.86], al: "custom plan (planned per call)", bl: "generic plan (locks every partition)",
      lb: [3, 12, 102, 1002, 4002],
      why: "A generic plan prunes at executor start-up, but PostgreSQL 18 locks every partition first: 1,002 locks at 1,000 partitions, 4,002 at 4,000, where the per-call cost jumped to 85 ms against 0.05 ms for a custom plan. Watch for <code>plan_cache_mode = force_generic_plan</code> and for drivers whose prepared statements switch to a generic plan after five calls." },
    { k: "Single-row inserts per second", unit: "tps", a: [17157, 18079, 16280, 13248, 11958], a2: [17832, 14935, 16077, 16381, 13474], b: null, al: "pgbench, 4 clients, two runs",
      why: "Routing a row is a binary search over the bounds, so inserts barely notice the count: about 17,000 to 18,000 per second into a plain table, 12,000 to 13,500 into 4,000 partitions. Partitioning costs reads that can't prune, not writes." }];
  let npM = 0;
  function renderNp() {
    const M = NP[npM];
    const fmt = (v) => v == null ? "not measured" : M.unit === "ms" ? ms(v) : M.unit === "MB" ? v.toFixed(1) + " MB" : nf(v) + (M.unit === "locks" ? " locks" : "/s");
    let h = "";
    if (M.unit === "tps") {
      const max = 18079;
      h = NPN.map((n, i) => row(n === 1 ? "Plain table" : nf(n) + " partitions", esc(M.al), Math.max(M.a[i], M.a2[i]) / max * 100, nf(Math.min(M.a[i], M.a2[i])) + " to " + nf(Math.max(M.a[i], M.a2[i])) + "/s", "", "pt-goodrow")).join("");
    } else {
      const vals = M.a.concat(M.b).filter(v => v != null);
      const max = Math.max(...vals);
      h = NPN.map((n, i) => {
        const name = n === 1 ? "Plain table" : nf(n) + " partitions";
        if (M.b[i] == null) return "";
        return row(name, esc(M.al), M.a[i] / max * 100, fmt(M.a[i]), "", "pt-goodrow") +
          row(name, esc(M.bl), M.b[i] / max * 100, fmt(M.b[i]), M.lb ? nf(M.lb[i]) + " locks" : "", M.b[i] > M.a[i] * 3 ? "pt-badrow" : "pt-warnrow");
      }).join("");
    }
    $("#npRows").innerHTML = h;
    $("#npWhy").innerHTML = "<b>Reading it.</b> " + M.why;
  }

  /* ---------------------------------------------------------------- should this table be partitioned (sp) */
  const SP = [
    { t: "Old data is removed in bulk by time (retention, GDPR deadlines, archiving)", w: 3, why: "Dropping a partition replaces a DELETE that grows with the table." },
    { t: "Most queries filter on the same column, usually time, with a range", w: 2, why: "Those queries prune to a few partitions and scan them sequentially." },
    { t: "The table is past tens of millions of rows and still growing", w: 1, why: "Maintenance (VACUUM, REINDEX, freezing) per partition stays bounded." },
    { t: "Bulk loads arrive per day or per batch", w: 1, why: "Load a standalone table and ATTACH it with a matching CHECK constraint." },
    { t: "Hot queries look rows up by id or another column without the partition key", w: -3, why: "Each one probes every partition: 122 index probes instead of one in the recorded test." },
    { t: "Many queries scan the whole table or join it on non-key columns", w: -1, why: "They gain nothing and pay planning and locks for every partition." },
    { t: "id alone must be unique, or other tables reference it by id", w: -2, why: "A unique key must include the partition key; foreign keys must reference (id, created_at)." },
    { t: "The table is small (a few million rows) and nothing is deleted in bulk", w: -2, why: "An index does the job; partitioning only adds rules and planning." },
    { t: "One server can no longer keep up with the writes or the data size", w: 0, why: "Partitions share one server's CPU, memory, disk and WAL: that problem needs sharding (IV.4)." }];
  function renderSp() {
    const on = SP.map((s, i) => $("#spC" + i).checked);
    let score = 0; const fors = [], against = [];
    on.forEach((v, i) => { if (!v) return; score += SP[i].w; (SP[i].w > 0 ? fors : SP[i].w < 0 ? against : fors).push(SP[i]); });
    const shard = on[8];
    let verdict, cls, sub;
    if (shard) { verdict = "Look at sharding"; cls = "pt-warn"; sub = "partitioning won't add capacity"; }
    else if (!on.some(Boolean)) { verdict = "Tick what's true"; cls = ""; sub = "the checklist is empty"; }
    else if (score >= 3) { verdict = "Partition it"; cls = "pt-ok"; sub = on[0] ? "range by time, sized by the retention unit" : "range on the column the queries filter by"; }
    else if (score >= 1) { verdict = "Maybe; measure first"; cls = "pt-warn"; sub = "fix the reasons against, or test on a copy"; }
    else { verdict = "Don't partition"; cls = "pt-bad"; sub = "indexes and plain retention are enough"; }
    $("#spKp").innerHTML = kpi("verdict", verdict, sub, cls) + kpi("reasons for / against", fors.filter(s => s.w > 0).length + " / " + against.length, "weighted score " + score);
    const list = on.map((v, i) => v ? "<li>" + (SP[i].w > 0 ? "For: " : SP[i].w < 0 ? "Against: " : "Note: ") + esc(SP[i].why) + "</li>" : "").join("");
    $("#spWhy").innerHTML = list ? '<ul class="pt-verdict">' + list + "</ul>" : "Tick the statements that are true for your table.";
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["What is a partitioned table in PostgreSQL?", "A parent declared with <code>PARTITION BY</code> that holds no rows; each partition is an ordinary table (own heap, indexes, statistics, autovacuum). Rows are routed by the partition key."],
    ["Range vs list vs hash?", "Range: continuous intervals, for time series (queries and retention are ranges). List: known groups (region, tenant, archived flag). Hash: even spread with no natural range; prunes only on equality and can't drop old data."],
    ["Are range bounds inclusive?", "<code>FROM</code> is inclusive, <code>TO</code> exclusive, so day partitions meet with no gaps or overlaps. Midnight belongs to the new day."],
    ["What is partition pruning?", "Skipping partitions the query's conditions on the key rule out: at planning (constants), at executor start-up (parameters, <code>now()</code>: <code>Subplans Removed</code>), or during execution (subquery, nested loop: <code>(never executed)</code>)."],
    ["Why doesn't <code>WHERE created_at::date = '2026-12-08'</code> prune?", "The planner sees a function of the key, not the key, and can't compare it with the bounds. It scanned all 122 partitions (2 s). Write a range on the bare key."],
    ["Why can a lookup by id get slower after partitioning by time?", "The primary key is <code>(id, created_at)</code>, one index per partition, so <code>id = ?</code> probes every one: 122 probes, 1.3 ms vs 0.006 ms on the plain table. Add the time to the lookup."],
    ["DELETE one day vs DROP its partition?", "DELETE: work per row (27 MB WAL for 200,000 rows, 0.28 s), dead rows for VACUUM, no space returned. DROP: 13 ms, 203 kB WAL, files gone, space back at once."],
    ["Which lock does DROP TABLE on a partition take?", "<code>ACCESS EXCLUSIVE</code> on the parent too. It waits behind any open reader of the table, and every query that arrives later queues behind it."],
    ["How do you remove a partition without blocking traffic?", "<code>ALTER TABLE ... DETACH PARTITION ... CONCURRENTLY</code> (14+, <code>SHARE UPDATE EXCLUSIVE</code>), then drop the standalone table; run partition DDL with a short <code>lock_timeout</code> and retry."],
    ["How do you add a partition without blocking traffic?", "Create a standalone table and <code>ATTACH PARTITION</code> it (<code>SHARE UPDATE EXCLUSIVE</code> on the parent). <code>CREATE TABLE ... PARTITION OF</code> takes <code>ACCESS EXCLUSIVE</code>."],
    ["Why must a unique key include the partition key?", "There is no global index; each index enforces uniqueness only inside its partition. Including the key guarantees equal keys meet in one partition. MySQL has the same rule (error 1503)."],
    ["What is wrong with a default partition?", "It hides a stopped partition-creation job, and every new partition must check the default for rows in its range: a scan under lock, or an error if rows are there."],
    ["Why ANALYZE the parent manually?", "Autovacuum never processes a partitioned parent (it holds no rows), so the parent's statistics, used for queries across many partitions, exist only if you run <code>ANALYZE</code> on it."],
    ["How many partitions is too many?", "A few thousand is the documented comfortable limit when queries prune. Unpruned queries pay per partition: 22 ms planning and 3,004 locks at 1,000 partitions; 102 ms and 12,004 at 4,000."],
    ["What do generic plans do on partitioned tables?", "They prune at executor start-up but lock every partition first: 85 ms per call at 4,000 partitions vs 0.05 ms for a custom plan."],
    ["Partitioning vs sharding vs replication?", "Partitioning: one server, data split into tables by key. Sharding: data split across servers. Replication: full copies on several servers. Partitioning adds no capacity."],
    ["How do you partition an existing big table?", "New partitioned table; add a <code>NOT VALID</code> CHECK on the old table and validate it; swap names and <code>ATTACH</code> the old table as one big partition (the check skips the scan); new rows go to new partitions."],
    ["MySQL partitioning limits?", "Every unique key, PK included, must contain the partition columns; no foreign keys at all; no default partition (use MAXVALUE); 8,192 partitions max; ALTER ... DROP PARTITION needs an exclusive metadata lock."]];

  const QS = [
    { id: "pt-q1", type: "single", diff: 1, stem: "<p>A day partition has <code>FOR VALUES FROM ('2026-12-08') TO ('2026-12-09')</code>. Where does a row with <code>created_at = '2026-12-09 00:00:00'</code> go?</p>",
      options: [["Into the 8 December partition", "The upper bound is exclusive: 8 December covers times strictly before midnight of the 9th."],
        ["Into the 9 December partition", "Correct. Lower bounds are inclusive and upper bounds exclusive, so midnight starts the new day and partitions never overlap."],
        ["It is rejected as ambiguous", "Bounds can't overlap, so nothing is ambiguous; PostgreSQL would refuse to create overlapping partitions in the first place."],
        ["Into the default partition", "Only rows that fit no partition go to a default partition, if one exists."]],
      correct: [1], explain: "<p>Range bounds are [lower, upper). Day partitions written as FROM day TO day + 1 meet exactly.</p>" },
    { id: "pt-q2", type: "single", diff: 2, stem: "<p>On a table partitioned by day on <code>created_at</code>, which condition lets the planner prune to one partition while planning?</p>",
      options: [["<code>created_at::date = '2026-12-08'</code>", "The cast is a function of the key; the planner can't compare it with the bounds. All 122 partitions were scanned (2 s)."],
        ["<code>date_trunc('day', created_at) = '2026-12-08'</code>", "Also a function of the key: no pruning, every partition scanned."],
        ["<code>created_at &gt; now() - interval '1 day'</code>", "This prunes, but at executor start-up, not while planning: the plan keeps every partition and shows Subplans Removed."],
        ["<code>created_at &gt;= '2026-12-08' AND created_at &lt; '2026-12-09'</code>", "Correct. Constants compared with the bare key: the plan contains one partition (planning 0.15 ms, 2,062 buffers)."]],
      correct: [3], explain: "<p>Plan-time pruning needs constants on the key itself. Stable functions and parameters prune at start-up; values from subqueries prune during execution.</p>" },
    { id: "pt-q3", type: "single", diff: 2, stem: "<p>After the events table was partitioned by day, the API's <code>GET /events/{id}</code> became about 200 times slower. Why?</p>",
      options: [["Partitioning disables index scans", "Each partition keeps its own indexes and uses them; the problem is how many of them there are."],
        ["The lookup has no condition on <code>created_at</code>, so it probes the primary key index of every partition", "Correct. 122 index probes and 301 buffers (1.3 ms) instead of one probe and 4 buffers (0.006 ms). Passing the time, or an id that encodes it, restores one probe."],
        ["Rows are routed through the parent on reads", "Reads go straight to the partitions; the parent holds no rows."],
        ["The partitioned table needs VACUUM", "Visibility has nothing to do with the number of partitions probed."]],
      correct: [1], explain: "<p>Partitioning gives locality by the key. Queries without the key visit every partition.</p>" },
    { id: "pt-q4", type: "single", diff: 2, stem: "<p>You remove a day of 200,000 rows. Which is true of <code>DELETE</code> compared with <code>DROP TABLE</code> on its partition, as recorded?</p>",
      options: [["DELETE wrote about 27 MB of WAL and left the table the same size; DROP wrote about 0.2 MB and freed the space at once", "Correct. DELETE works per row and leaves dead rows for VACUUM; DROP unlinks files. At 50 million rows a day, the DELETE would be about 6.6 GB of WAL a night."],
        ["Both write about the same WAL; DROP is only faster", "DROP writes no per-row records: 203 kB against 27 MB."],
        ["DELETE returns the space to the operating system after VACUUM", "VACUUM makes the space reusable inside the table; the file stays 3,070 MB."],
        ["DROP must be followed by VACUUM on the parent", "There is nothing to vacuum: the files are gone and the parent holds no rows."]],
      correct: [0], explain: "<p>Retention is the strongest reason to partition time-series tables.</p>" },
    { id: "pt-q5", type: "single", diff: 3, stem: "<p>The nightly job runs <code>DROP TABLE events_20260906</code>. A reporting transaction has been reading <code>events</code> for ten minutes. What happens to a new query on yesterday's partition?</p>",
      options: [["It runs normally; it touches a different partition", "It would, if nothing were queued. The DROP's pending ACCESS EXCLUSIVE request on the parent is ahead of it."],
        ["It fails immediately with a lock error", "Queries wait for locks by default; they fail only with a lock_timeout or statement_timeout."],
        ["It waits behind the DROP, which waits behind the report", "Correct. Recorded: the reader on another day waited 2 s, until the first transaction committed. Use DETACH ... CONCURRENTLY and a lock_timeout on partition DDL."],
        ["It reads stale data from the dropped partition", "PostgreSQL never shows a partially dropped table; locks prevent it."]],
      correct: [2], explain: "<p>Lock requests are granted in order. A pending exclusive request blocks later compatible ones.</p>" },
    { id: "pt-q6", type: "multi", diff: 2, stem: "<p>Which of these take only <code>SHARE UPDATE EXCLUSIVE</code> on the partitioned parent in PostgreSQL 18, so ordinary reads and writes continue? Pick all that apply.</p>",
      options: [["<code>ALTER TABLE events ATTACH PARTITION ...</code>", "Correct. Recorded: it finished in 4 ms while a reader held the table."],
        ["<code>CREATE TABLE ... PARTITION OF events ...</code>", "It took ACCESS EXCLUSIVE on the parent and queued behind the reader."],
        ["<code>ALTER TABLE events DETACH PARTITION ... CONCURRENTLY</code>", "Correct. It waits for old transactions, but other queries don't wait for it."],
        ["<code>DROP TABLE events_20260906</code>", "DROP of a partition takes ACCESS EXCLUSIVE on the parent."]],
      correct: [0, 2], explain: "<p>To add a partition without a queue, create the table first and attach it; to remove one, detach it concurrently and then drop the standalone table.</p>" },
    { id: "pt-q7", type: "single", diff: 2, stem: "<p>Why does <code>ALTER TABLE events ADD UNIQUE (id)</code> fail on a table partitioned by <code>created_at</code>?</p>",
      options: [["Unique constraints are not supported on partitioned tables", "They are, as long as they include the partition key."],
        ["<code>id</code> needs an index first", "A unique constraint creates its own index."],
        ["Each partition's index enforces uniqueness only within that partition, so the constraint must include the partition key", "Correct. With no global index, only a key that contains created_at guarantees equal keys meet in one partition. MySQL has the same rule for every unique key, error 1503."],
        ["Because <code>id</code> is a bigint", "The type doesn't matter."]],
      correct: [2], explain: "<p>The usual answer: PRIMARY KEY (id, created_at), and ids that are unique by construction (sequence, UUIDv7).</p>" },
    { id: "pt-q8", type: "single", diff: 3, stem: "<p>A table has 4,000 partitions. A prepared statement with a generic plan looks up one row by its full key. In the recorded test, what did each execution cost?</p>",
      options: [["About 0.05 ms, the same as a custom plan", "The custom plan cost 0.05 ms. The generic plan locked every partition before pruning."],
        ["About 85 ms, because it locked all 4,000 partitions before pruning at start-up", "Correct. 4,002 locks per execution. Prefer custom plans (plan_cache_mode = force_custom_plan for such queries) or far fewer partitions."],
        ["It failed with out of shared memory", "That happened to an unpruned query with parallel workers (12,004 locks per process); this lookup held 4,002."],
        ["About 1 ms, the cost of planning", "There is no planning on each execution of a generic plan; the cost is the locking."]],
      correct: [1], explain: "<p>Generic plans prune at executor start-up, but PostgreSQL 18 locks all partitions before that pruning.</p>" },
    { id: "pt-q9", type: "single", diff: 2, stem: "<p>You add a default partition as a safety net. Months later, creating the partition for a new day fails. What is the cause?</p>",
      options: [["The default partition is full", "Partitions have no size limit."],
        ["Rows for that day already sit in the default partition, and moving them out is not automatic", "Correct. Recorded: updated partition constraint for default partition would be violated by some row. Even when it succeeds, creating a partition scans the default under lock (107 ms for 1 million rows)."],
        ["A default partition forbids adding range partitions", "You can add partitions; each addition checks the default."],
        ["The new partition needs ATTACH instead of CREATE", "ATTACH runs the same check against the default partition."]],
      correct: [1], explain: "<p>Keep a default partition empty (as an alarm) or don't have one; create partitions ahead and alert if the job stops.</p>" },
    { id: "pt-q10", type: "single", diff: 1, stem: "<p>In MySQL 8.4, what happens when you create a partitioned InnoDB table with a foreign key?</p>",
      options: [["It works like PostgreSQL", "PostgreSQL supports foreign keys on partitioned tables; MySQL doesn't."],
        ["The foreign key is created but not enforced", "MySQL refuses the statement."],
        ["MySQL converts the table to unpartitioned", "It refuses the statement."],
        ["It fails: ERROR 1506, foreign keys are not supported in conjunction with partitioning", "Correct. Recorded on MySQL 8.4.13. A partitioned InnoDB table can neither have nor be referenced by a foreign key."]],
      correct: [3], explain: "<p>MySQL also requires every unique key to contain all partitioning columns (error 1503) and has no default partition.</p>" }];

  const OES = [
    { id: "pt-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "An events table grows by 50 million rows a day. How do you keep it fast and purge old data?",
      model: "<p><b>Middle:</b> partition by range on <code>created_at</code>, one partition per day. Queries for recent days read only those partitions, and retention becomes dropping the oldest partition instead of a huge <code>DELETE</code>. Create future partitions ahead with a scheduled job.</p><p><b>Senior:</b> I'd start from the retention rule and the queries. Say 90 days are kept and most queries ask for the last hours or days by user: daily partitions give 90 tables of about 7 to 8 GB, small enough to vacuum and reindex one at a time, few enough that planning stays cheap. The primary key becomes <code>(id, created_at)</code>, because unique keys must include the partition key, and lookups by id should carry the timestamp, or they probe every partition (122 probes and 200 times slower in my test). Retention: a <code>DELETE</code> of one day at this rate is on the order of a minute and 7 GB of WAL every night, plus VACUUM, and the table never shrinks; dropping a partition is milliseconds. But <code>DROP</code> takes <code>ACCESS EXCLUSIVE</code> on the parent, so I'd <code>DETACH ... CONCURRENTLY</code> and then drop, create new partitions as standalone tables and <code>ATTACH</code> them, and run all of it with a short <code>lock_timeout</code> and retries, from one job (or pg_partman) that also runs <code>ANALYZE</code> on the parent and alerts if fewer than a few future partitions exist. No default partition, or an empty one as an alarm. And I'd check the write side: 50 million rows a day is about 580 inserts a second on average, fine for one PostgreSQL server; if it weren't, that's sharding, not partitioning.</p>",
      must: ["range partitions by time, sized from retention", "drop or detach old partitions instead of DELETE", "create partitions ahead"],
      nice: ["queries must filter on the key; PK includes created_at"],
      senior: ["ACCESS EXCLUSIVE on DROP; DETACH CONCURRENTLY, ATTACH, lock_timeout; ANALYZE the parent; partition count trade-off"],
      flags: ["\"hourly partitions to be safe\" with no reason", "\"partitioning makes all queries faster\""],
      follow: ["What breaks if the creation job stops?", "How would you handle lookups by id?", "What if one server can't take the writes?"] },
    { id: "pt-oe2", code: "W", label: "Why / mechanism", diff: 2, prompt: "We partitioned a table and a query got slower. Why might that be?",
      model: "<p><b>Middle:</b> the query doesn't filter on the partition key, so it reads every partition instead of one table, and planning has to consider every partition.</p><p><b>Senior:</b> I'd look at the plan. If it shows an <code>Append</code> over all partitions, either there's no condition on the key (a lookup by id or user), or the key is hidden in a function or cast (<code>created_at::date = ...</code>), or it's in an <code>OR</code> with another column. Each partition then needs its own index probe: in my test a lookup by id went from 0.006 ms and 4 buffers to 1.3 ms and 301 buffers across 122 partitions, plus 1 to 2 ms of planning. With thousands of partitions it gets worse: 22 ms of planning and 3,004 locks per unpruned query at 1,000 partitions, and a generic prepared plan locks every partition even when it prunes. Fixes: rewrite conditions on the bare key, pass the time with lookups, use custom plans, or choose fewer, larger partitions or a different key.</p>",
      must: ["no pruning: query lacks the key or hides it in a function", "every partition probed and planned"],
      nice: ["check EXPLAIN for Append over all partitions"],
      senior: ["planning and lock cost per partition, generic plans, partition count"],
      flags: ["\"partitioning always speeds up queries\""],
      follow: ["How do you see pruning in a plan?", "What does Subplans Removed mean?"] },
    { id: "pt-oe3", code: "C", label: "Comparison", diff: 1, prompt: "Range, list or hash partitioning: which would you use for what?",
      model: "<p><b>Middle:</b> range for time-series data like events or logs, because queries and retention work on time ranges; list for a few known groups like regions or tenants; hash to spread rows evenly when there's no natural range.</p><p><b>Senior:</b> range is the default for anything with retention, since old partitions can be dropped. List fits data that is managed by group: a region whose data must live on certain storage, a large tenant you may move or delete, or hot vs archived rows; a value not listed fails unless there's a default partition, which I'd avoid. Hash spreads writes and keeps each partition small for vacuum and indexing, but it prunes only on equality and <code>IN</code>, never on ranges, and you can't drop old data because every partition holds every age; changing the modulus rewrites the table. Sub-partitioning, say range by month then hash by tenant, multiplies table counts, so I'd use it only when both levels prune or simplify management.</p>",
      must: ["range: time series and retention", "list: known groups", "hash: even spread, equality only"],
      nice: ["sub-partitioning has a table-count cost"],
      senior: ["hash can't drop old data; default partition trade-off"],
      flags: ["\"hash partitioning is best because it's even\" for time-series data"],
      follow: ["How would you partition a multi-tenant table with one huge tenant?"] },
    { id: "pt-oe4", code: "C", label: "Comparison", diff: 1, prompt: "Partitioning, sharding, replication: what is the difference?",
      model: "<p><b>Middle:</b> partitioning splits a table into smaller tables on the same server; sharding splits the data across several servers; replication copies the whole data to several servers.</p><p><b>Senior:</b> they solve different limits. Partitioning solves manageability and locality on one machine: bulk retention by dropping partitions, queries that read only their range, maintenance per partition. It adds no CPU, memory or disk. Replication (IV.1) adds read capacity and availability, but every replica stores and applies every write. Sharding (IV.4) is the only one that splits writes and storage across machines, at the cost of cross-shard queries, transactions and resharding. They combine: a sharded system usually partitions its big tables by time inside each shard, and replicates each shard.</p>",
      must: ["partitioning: one server", "sharding: across servers", "replication: copies"],
      nice: ["they combine"],
      senior: ["what each one scales and what it costs"],
      flags: ["\"partitioning scales writes\""],
      follow: ["When would you move from partitioning to sharding?"] },
    { id: "pt-oe5", code: "D", label: "Design / debugging", diff: 3, prompt: "How would you partition an existing 2 TB table without downtime?",
      model: "<p><b>Middle:</b> create a new partitioned table and move the data, then switch the application to it.</p><p><b>Senior:</b> copying 2 TB under live traffic is slow and needs twice the space, so I'd keep the old table as the first, big partition. Create the partitioned table with partitions from today on, and make sure the primary key includes the partition key on both sides. Add <code>CHECK (created_at &lt; cutover) NOT VALID</code> to the old table and <code>VALIDATE</code> it, which scans under a lock that doesn't block reads or writes. Then, in one short transaction with a <code>lock_timeout</code>, rename the tables and <code>ATTACH</code> the old one <code>FROM (MINVALUE) TO (cutover)</code>; the valid constraint lets the attach skip its scan (3.6 ms vs 183 ms for 2 million rows in my test, and it scales). New rows land in day partitions; the old partition ages out and is dropped whole, or trimmed in batches. Rehearse it on a restored copy, and check indexes, constraints and foreign keys that reference the table.</p>",
      must: ["don't copy everything under load", "attach the old table as a partition"],
      nice: ["NOT VALID check then VALIDATE to skip the attach scan"],
      senior: ["PK must include the key; lock_timeout on the swap; rehearse on a copy"],
      flags: ["\"ALTER TABLE ... PARTITION BY\" (doesn't exist in PostgreSQL)"],
      follow: ["What if the primary key doesn't include created_at today?"] }];

  const WRONG = [
    ["Partitioning makes queries faster.", "Only queries that filter on the key. A lookup by id got about 200 times slower across 122 partitions; whole-table queries gained nothing."],
    ["Partition it so the indexes are smaller and lookups faster.", "A 20-million-row key and a 200,000-row key were both three levels deep. Partitioning gives locality and cheap retention, not faster index lookups."],
    ["Delete old rows every night; VACUUM will give the space back.", "VACUUM makes space reusable inside the table; the file stayed 3,070 MB. DELETE also wrote 27 MB of WAL per 200,000 rows. Drop partitions."],
    ["Dropping a partition doesn't affect other queries.", "It takes ACCESS EXCLUSIVE on the parent and queues behind any open reader, and all later queries queue behind it. Use DETACH ... CONCURRENTLY and lock_timeout."],
    ["Add a default partition so inserts never fail.", "It hides a stopped job, and every later partition must scan it; with rows for the new range, creating the partition fails."],
    ["Use hourly partitions, more is better.", "Every unpruned query and every generic plan pays per partition: 22 ms planning and 3,004 locks at 1,000 partitions, 174 MB of cache per connection at 4,000."],
    ["Make id unique across the table.", "Not without including the partition key; there is no global index in PostgreSQL or MySQL."],
    ["Use created_at::date in the WHERE clause, it's the same day.", "The planner can't prune through a function of the key: all 122 partitions were scanned."],
    ["Partitioning will let the database take more writes.", "All partitions share one server's CPU, disk and WAL. More capacity needs sharding."]];

  Course.lesson({
    id: "m04-l03", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("rtS", rtS, v => { rtS = v; rtR = 0; buildRtRows(); renderRt(); });
      $("#rtD").addEventListener("change", renderRt);
      buildRtRows(); renderRt();
      $("#pqQ").innerHTML = PQ.map((q, i) => '<option value="' + i + '">' + esc(q.l) + "</option>").join("");
      $("#pqQ").addEventListener("change", e => { pq = +e.target.value; renderPq(); });
      renderPq();
      segInit("pgS", pgS, v => { pgS = v; renderPg(); });
      renderPg();
      $("#lqD").innerHTML = ["DROP", "DETACH", "CREATE ... PARTITION OF", "DETACH CONCURRENTLY", "ATTACH", "TRUNCATE", "DROP with lock_timeout"].map((t, i) => '<button type="button" data-v="' + i + '">' + esc(t) + "</button>").join("");
      segInit("lqD", lqD, v => { lqD = v; renderLq(); });
      $("#lqPrev").addEventListener("click", () => { if (lqStep > 0) { lqStep--; renderLq(); } });
      $("#lqNext").addEventListener("click", () => { if (lqStep < 3) { lqStep++; renderLq(); } });
      renderLq();
      segInit("npM", npM, v => { npM = v; renderNp(); });
      renderNp();
      $("#spC").innerHTML = SP.map((s, i) => '<label><input type="checkbox" id="spC' + i + '"' + (i < 3 ? " checked" : "") + "><span>" + esc(s.t) + "</span></label>").join("");
      SP.forEach((s, i) => $("#spC" + i).addEventListener("change", renderSp));
      renderSp();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
