/* Lesson II.4 (m02-l04): Query performance troubleshooting playbook.
 * Widgets: top queries before and after each fix (tq), wait-event profiles (wt), N+1 vs batched vs join (np),
 * OFFSET vs keyset pagination (pg), the playbook run on a data-load incident (dl). All recorded, none simulated.
 * Every number comes from PostgreSQL 18.7 (docker postgres:18, shared_preload_libraries=pg_stat_statements,auto_explain,
 * track_io_timing=on, otherwise default settings) on 2026-12-19, 4 vCPU VM, the lab's 2 million orders and 200,000
 * customers (same seed as lessons II.2 and II.3), parallel query off.
 * tq: pg_stat_statements_reset(), then pgbench -c 4 -j 4 -T 30 with lookup 70 / history 25 / queue 4 / report 1;
 *     round 2 after CREATE INDEX o_pending ON orders (created_at) WHERE status = 'pending' (240 kB), round 3 after
 *     CREATE INDEX o_created ON orders (created_at). pages = (shared_blks_hit + shared_blks_read) / calls.
 * wt: 500 samples of active client sessions in pg_stat_activity every 20 ms (procedure with pg_stat_clear_snapshot()),
 *     pgbench -c 8 -j 4 -T 16. "One transaction left open": a session updated counter row 1 and waited 30 s
 *     (pg_sleep stood in for an idle application; its own samples show as Timeout:PgSleep).
 * np: Python 3 + psycopg 3.3.10, autocommit, median of 200 page loads per case; pages of N orders by id range
 *     (WHERE id > s ORDER BY id LIMIT N), then customers: one query each (N+1), one WHERE id = ANY(...) (batched), or
 *     one join. Round trip = median SELECT 1. First RTT is a direct connection to the container; the others go
 *     through a small TCP proxy that delays each packet (0, 0.5, 1, 2 ms added round trip).
 * pg: SELECT id, created_at, total_cents FROM orders ORDER BY created_at, id LIMIT 50 with OFFSET k, or
 *     WHERE (created_at, id) > (last row of the previous page); index (created_at, id); third run of EXPLAIN
 *     (ANALYZE, BUFFERS).
 * dl: the tq workload after both fixes plus partner.sql (customer 200001, weight 5; history weight 20), then 150,000
 *     orders loaded for customer 200001; auto_explain.log_min_duration 20ms, log_analyze, log_buffers. Step 3's wait
 *     samples come from a repeat of the incident on a fresh container (pgbench -T 20). */
(function () {
  const { $, segInit, escapeHTML, svgEl, css } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function ms(t) {
    if (t >= 1000) return (t / 1000).toFixed(2) + " s";
    if (t >= 100) return Math.round(t) + " ms";
    if (t >= 10) return t.toFixed(1) + " ms";
    if (t >= 1) return t.toFixed(2) + " ms";
    return t.toFixed(3) + " ms";
  }
  function logPct(v, max) { return Math.max(1.5, Math.min(100, 100 * Math.log10(1 + v) / Math.log10(1 + max))); }

  /* ---------------------------------------------------------------- top queries (tq), recorded */
  const TQ_Q = {
    queue: { name: "Queue poll", sql: "WHERE status = $1 ORDER BY created_at LIMIT $2" },
    report: { name: "Daily revenue report", sql: "date_trunc($1, created_at) … GROUP BY 1" },
    history: { name: "Customer's last 20 orders", sql: "WHERE customer_id = $1 ORDER BY created_at DESC LIMIT $2" },
    lookup: { name: "Order by id", sql: "WHERE id = $1" }
  };
  /* [key, calls, total_ms, mean_ms, pct, rows per call, pages per call] */
  const TQ = [
    { tps: 594, label: "As found: only the customer_id index", rows: [
      ["queue", 723, 89368, 123.608, 75.2, 20, 26581], ["report", 181, 28405, 156.935, 23.9, 31, 26615],
      ["history", 4342, 668, 0.154, 0.6, 9, 12], ["lookup", 12619, 411, 0.033, 0.3, 1, 4]] },
    { tps: 2340, label: "After CREATE INDEX o_pending ON orders (created_at) WHERE status = 'pending'", rows: [
      ["report", 702, 113820, 162.137, 97.6, 31, 26621], ["history", 17763, 2207, 0.124, 1.9, 9, 12],
      ["lookup", 49241, 573, 0.012, 0.5, 1, 4], ["queue", 2814, 32, 0.011, 0.0, 20, 3]] },
    { tps: 6881, label: "After CREATE INDEX o_created ON orders (created_at)", rows: [
      ["report", 2111, 102990, 48.787, 91.9, 31, 2801], ["history", 51543, 7822, 0.152, 7.0, 10, 13],
      ["lookup", 144826, 1223, 0.008, 1.1, 1, 4], ["queue", 8227, 76, 0.009, 0.1, 20, 3]] }
  ];
  const TQ_SORT = [
    { label: "total time", col: 2 }, { label: "mean time", col: 3 }, { label: "calls", col: 1 }, { label: "pages per call", col: 6 }
  ];
  const TQ_WHY = [
    ["<b>Total time</b> says where the server's time went: the queue poll, 4% of the calls, used 75% of it. Fix this one first.",
     "<b>Mean time</b> puts the report first, at 157 ms. It is the slowest query, but it ran 181 times; fixing it first would remove at most 24% of the load.",
     "<b>Calls</b> puts the primary-key lookup first: 71% of the calls, 0.3% of the time. Frequent is not the same as expensive.",
     "<b>Pages per call</b> shows why the top two are expensive: both read the whole table, about 26,600 pages per call, to return 20 and 31 rows."],
    ["After the 240 kB partial index the queue poll costs 0.011 ms and 3 pages. Throughput rose from 594 to 2,340 transactions per second, so every query ran about four times as often, and the report is now <b>98%</b> of the time: the next target.",
     "The report keeps the highest mean, and now it is also first by total time. The queue poll has dropped to the bottom.",
     "Calls grew for every query in the same 30 seconds: the clients spent less time waiting for the slow ones.",
     "Only the report still reads the whole table on every call."],
    ["The index on created_at lets the report read only the last month: 2,801 pages instead of 26,621, mean 49 ms instead of 162. Throughput reached 6,881 per second. The report is still 92% of the time; the next step would be a lower rung first: the expression statistics of the fix-ladder section took it to about 47 ms in the lab without any new index.",
     "The report's mean fell from 162 to 49 ms. Its remaining time is reading 174,081 rows.",
     "Throughput is now 11.6 times round 1's. The history query is second by total time only because it is called 51,543 times.",
     "The report reads 2,801 pages per call, the others 3 to 13: no query reads the whole table any more."]
  ];
  let tqR = 0, tqS = 0;
  function renderTQ() {
    const R = TQ[tqR], col = TQ_SORT[tqS].col;
    const rows = R.rows.slice().sort((a, b) => b[col] - a[col]);
    const totalAll = R.rows.reduce((s, r) => s + r[2], 0);
    const callsAll = R.rows.reduce((s, r) => s + r[1], 0);
    $("#tqK").innerHTML = kpi("throughput", nf(R.tps) + " tps", R.label) + kpi("database time in 30 s", nf(totalAll / 1000) + " s", "4 clients") + kpi("calls", nf(callsAll), "4 query shapes");
    $("#tqRows").innerHTML = rows.map((r, i) => {
      const q = TQ_Q[r[0]];
      const top = i === 0;
      return '<div class="ap-row' + (top ? (tqS === 0 ? " tp-hot" : "") : "") + '"><div class="ap-name"><b>' + esc(q.name) + '</b><span class="ap-sub"><code>' + esc(q.sql) + "</code></span></div>" +
        '<div class="ap-bar" title="share of total time"><i' + (r[4] > 50 ? ' class="wc-x"' : "") + ' style="width:' + Math.max(0.6, r[4]) + '%"></i></div>' +
        '<div class="ap-num"><span>' + r[4].toFixed(1) + "% of time</span><span>" + nf(r[1]) + " calls &middot; mean " + ms(r[3]) + "</span><span>" + r[5] + (r[5] === 1 ? " row" : " rows") + " &middot; " + nf(r[6]) + " pages per call</span></div></div>";
    }).join("");
    $("#tqWhy").innerHTML = TQ_WHY[tqR][tqS];
  }

  /* ---------------------------------------------------------------- wait profiles (wt), recorded */
  const WT_CAT = { cpu: "CPU", io: "I/O", lock: "Lock", wal: "Commit (WAL)", client: "Client", other: "Other" };
  function wcat(name) {
    if (name === "CPU") return "cpu";
    if (/^Lock:/.test(name)) return "lock";
    if (/WALWrite|WalSync|WalWrite|WALInsert/.test(name)) return "wal";
    if (/^IO:|^IPC:BufferIo/.test(name)) return "io";
    if (/^Client:/.test(name)) return "client";
    return "other";
  }
  const WT = [
    { name: "Read-heavy mix", tps: "535 tps", sql: "Round 1 of the top-queries widget (no queue or date index), with 8 clients: lookups, customer histories, the queue poll and the report.",
      s: [["CPU", 77.7], ["IO:AioIoCompletion", 10.7], ["IO:DataFileRead", 6.5], ["LWLock:BufferMapping", 2.7], ["IPC:BufferIo", 2.2], ["IO:BuffileWrite", 0.2], ["IO:BuffileRead", 0.1], ["Timeout:SpinDelay", 0.1]],
      why: "<b>Mostly CPU, some I/O.</b> The sessions are busy scanning: two query shapes read the whole table on every call. I/O waits are 17% (<code>AioIoCompletion</code> is PostgreSQL 18 waiting for an I/O worker to finish a read; <code>DataFileRead</code> a read in the session itself), because a big sequential scan does not keep its pages in PostgreSQL's cache. Next step: the plans, which the top-queries widget already found. More memory or faster disks would only shave the 17%." },
    { name: "Updates to 4 hot rows", tps: "23,000 tps", sql: "<code>UPDATE counters SET n = n + 1 WHERE id = :id</code> with id random from 1 to 4, 8 clients, autocommit.",
      s: [["Lock:transactionid", 38.1], ["LWLock:WALWrite", 19.7], ["CPU", 17.8], ["IO:WalSync", 10.1], ["Lock:tuple", 8.1], ["LWLock:LockManager", 2.4], ["Client:ClientRead", 1.7], ["IO:WalWrite", 1.0], ["LWLock:BufferContent", 0.7], ["Timeout:SpinDelay", 0.2], ["LWLock:WALInsert", 0.2]],
      why: "<b>Lock waits (46%) and commits (31%).</b> Eight clients update four rows, so most of the time one waits for another's transaction to end (<code>Lock:transactionid</code>, then <code>Lock:tuple</code> for the queue behind it). The plan is a primary-key lookup; no index can help. The fixes are in the design: spread the counter over more rows and sum them, batch increments in the application, or keep it in Redis and write it back periodically." },
    { name: "Single-row inserts", tps: "45,518 tps", sql: "<code>INSERT INTO events (payload) VALUES ('x')</code>, one row per transaction, 8 clients.",
      s: [["LWLock:WALWrite", 63.0], ["CPU", 18.2], ["IO:WalSync", 11.7], ["Client:ClientRead", 3.8], ["IO:WalWrite", 0.8], ["LWLock:BufferContent", 0.7], ["Timeout:SpinDelay", 0.6], ["LWLock:WALInsert", 0.6], ["IPC:ProcarrayGroupUpdate", 0.3], ["LWLock:ProcArray", 0.2]],
      why: "<b>Three quarters of the time is committing.</b> Every transaction waits until its write-ahead log record is on disk (<code>IO:WalSync</code>) or until another session finishes flushing (<code>LWLock:WALWrite</code>), as lesson I.1 explained. The fix is fewer commits: insert in batches or multi-row statements, or, where losing the last few transactions after a crash is acceptable, <code>synchronous_commit = off</code> for that workload." },
    { name: "One transaction left open", tps: "6 tps, then 0", sql: "The hot-row updates again, while another session has updated row 1 and does nothing. In production this session would be <code>idle in transaction</code> and not counted; here it ran <code>pg_sleep</code>, so it shows as <code>Timeout:PgSleep</code>.",
      s: [["Lock:tuple", 77.8], ["Lock:transactionid", 11.1], ["Timeout:PgSleep", 11.1]],
      why: "<b>Everything waits on one lock.</b> Within 4 seconds every client had picked row 1 and stopped: throughput 6 per second, then 0 for the rest of the run. One waiter shows <code>Lock:transactionid</code> (waiting for the holder's transaction), the other seven <code>Lock:tuple</code> (queued behind the first waiter). The CPU is idle. Find the holder with <code>pg_blocking_pids()</code>, end it, then find out why the application keeps transactions open; <code>idle_in_transaction_session_timeout</code> limits the damage next time." }
  ];
  let wtS = 0;
  function renderWT() {
    const W = WT[wtS];
    const by = {};
    W.s.forEach(x => { const c = wcat(x[0]); by[c] = (by[c] || 0) + x[1]; });
    $("#wtSql").innerHTML = W.sql;
    $("#wtK").innerHTML = kpi("throughput", esc(W.tps)) + Object.keys(WT_CAT).filter(c => by[c] >= 0.5).map(c => kpi(WT_CAT[c], by[c].toFixed(1) + "%")).join("");
    $("#wtRows").innerHTML = W.s.map(x => {
      const c = wcat(x[0]);
      return '<div class="ap-row tp-w-' + c + '"><div class="ap-name"><code>' + esc(x[0] === "CPU" ? "(no wait event): CPU" : x[0]) + '</code><span class="ap-sub">' + WT_CAT[c] + "</span></div>" +
        '<div class="ap-bar"><i style="width:' + Math.max(0.6, x[1]) + '%"></i></div><div class="ap-num"><span>' + x[1].toFixed(1) + "%</span></div></div>";
    }).join("");
    $("#wtWhy").innerHTML = W.why;
  }

  /* ---------------------------------------------------------------- N+1 (np), recorded */
  const NP_N = [10, 50, 100];
  const NP_RTT = [0.046, 0.11, 0.61, 1.12, 2.16];
  const NP_RTT_NOTE = ["direct connection, same host", "through the proxy, nothing added", "proxy adds 0.5 ms", "proxy adds 1 ms", "proxy adds 2 ms"];
  /* NP[rtt][n] = [N+1, batched, join] in ms per page */
  const NP = [
    [[0.77, 0.28, 0.54], [3.07, 0.40, 0.56], [6.04, 0.58, 0.77]],
    [[1.46, 0.38, 0.48], [6.76, 0.52, 0.66], [13.24, 0.76, 0.85]],
    [[7.02, 1.38, 0.99], [32.42, 1.72, 1.14], [64.76, 1.87, 1.61]],
    [[12.84, 2.47, 1.50], [59.40, 2.68, 1.69], [118.48, 2.94, 1.91]],
    [[24.20, 4.56, 2.52], [111.07, 4.77, 2.72], [220.18, 5.00, 2.95]]
  ];
  let npN = 1, npR = 3;
  function renderNP() {
    const n = NP_N[npN], rtt = NP_RTT[npR], d = NP[npR][npN];
    const max = Math.max(...NP[4][2]);
    const names = [["N+1", (n + 1) + " queries: the page, then one per row"], ["Batched", "2 queries: the page, then WHERE id = ANY(…)"], ["One join", "1 query"]];
    $("#npK").innerHTML = kpi("round trip", ms(rtt), NP_RTT_NOTE[npR]) + kpi("N+1 per page", ms(d[0]), (d[0] / d[2]).toFixed(1) + "× the join") +
      kpi("estimate: queries × round trip", ms((n + 1) * rtt), "for N+1, before any server work");
    $("#npRows").innerHTML = d.map((v, i) => '<div class="ap-row' + (i === 0 && v > 10 ? " tp-hot" : (i === 2 ? " tp-good" : "")) + '"><div class="ap-name"><b>' + names[i][0] + '</b><span class="ap-sub">' + names[i][1] + "</span></div>" +
      '<div class="ap-bar"><i' + (i === 0 ? ' class="wc-x"' : "") + ' style="width:' + logPct(v * 10, max * 10) + '%"></i></div><div class="ap-num"><span>' + ms(v) + "</span><span>per page</span></div></div>").join("");
    let why = "N+1 with " + n + " rows at a " + ms(rtt) + " round trip: " + ms(d[0]) + " measured, and " + n + " + 1 = " + (n + 1) + " round trips alone account for " + ms((n + 1) * rtt) + ". ";
    if (npR === 0) why += "On the same host N+1 costs little; this is why it survives development and appears in production.";
    else if (npR >= 2) why += "The batched version pays two round trips and the join one, whatever the page size: compare 10, 50 and 100 rows.";
    else why += "Even with a tenth of a millisecond per round trip, N+1 costs several times the join.";
    $("#npWhy").innerHTML = why + " Bars use a logarithmic scale.";
  }

  /* ---------------------------------------------------------------- pagination (pg), recorded */
  const PG_POS = [0, 1000, 10000, 100000, 500000, 1000000, 1999950];
  const PG_OFF = [[0.047, 4, 0], [0.257, 21, 0], [1.761, 175, 0], [15.633, 1720, 0], [68.759, 8586, 0], [177.525, 17168, 7869], [390.693, 34332, 34332]];
  const PG_KEY = [[0.044, 4], [0.088, 5], [0.051, 4], [0.061, 4], [0.064, 5], [0.057, 4], [0.082, 14]];
  let pgP = 3;
  function renderPG() {
    const svg = $("#pgSvg"); svg.innerHTML = "";
    const W = 680, x0 = 20, x1 = 660, total = 2000000;
    const X = (r) => x0 + (x1 - x0) * r / total;
    const pos = PG_POS[pgP], o = PG_OFF[pgP], k = PG_KEY[pgP];
    const ink = css("--ink"), muted = css("--muted"), hot = css("--hot"), acc = css("--accent"), line = css("--line"), sunk = css("--sunk");
    const t = (x, y, s, fill, size, anchor) => { const e = svgEl("text", { x, y, fill: fill || ink, "font-size": size || 11, "font-family": "var(--font-body)", "text-anchor": anchor || "start" }); e.textContent = s; svg.appendChild(e); return e; };
    t(x0, 18, "index on (created_at, id): 2,000,000 entries in order", muted, 11);
    svg.appendChild(svgEl("rect", { x: x0, y: 28, width: x1 - x0, height: 18, rx: 4, fill: sunk, stroke: line }));
    if (pos > 0) svg.appendChild(svgEl("rect", { x: x0, y: 28, width: Math.max(2, X(pos) - x0), height: 18, rx: 4, fill: hot, opacity: 0.55 }));
    svg.appendChild(svgEl("rect", { x: X(pos), y: 26, width: 4, height: 22, fill: acc }));
    t(x0, 66, "OFFSET " + nf(pos) + ": walks " + nf(pos + 50) + " entries and their rows, keeps 50", hot, 11);
    t(x0, 82, ms(o[0]) + ", " + nf(o[1]) + " pages" + (o[2] ? " (" + nf(o[2]) + " read from outside the cache)" : ""), muted, 11);
    const kx = X(pos) + 2;
    svg.appendChild(svgEl("path", { d: "M" + (W / 2) + ",100 L" + kx + ",50", stroke: acc, "stroke-width": 2, fill: "none" }));
    t(x0, 116, "Keyset: one descent of the B-tree to the previous page's last row, then 50 entries", acc, 11);
    t(x0, 132, ms(k[0]) + ", " + k[1] + " pages, on every page", muted, 11);
    $("#pgK").innerHTML = kpi("OFFSET time", ms(o[0]), nf(o[1]) + " pages") + kpi("keyset time", ms(k[0]), k[1] + " pages") + kpi("rows read per row shown", "OFFSET " + nf((pos + 50) / 50) + " · keyset 1", "50 rows per page");
    let why;
    if (pgP === 0) why = "On the first page both are the same plan: start of the index, 50 entries.";
    else if (pgP <= 2) why = "Shallow pages look harmless: " + ms(o[0]) + ". This is the page every developer tests.";
    else if (pgP <= 4) why = "OFFSET grows in a straight line with the position: ten times deeper, about ten times the time and pages. Keyset has not changed.";
    else why = "Deep pages no longer fit in the cache, so OFFSET starts reading from outside PostgreSQL's buffers as well. A crawler or an export that walks every page pays this on each one.";
    $("#pgWhy").innerHTML = why;
  }

  /* ---------------------------------------------------------------- data-load incident (dl), recorded */
  const DL = [
    { title: "1. Scope",
      do: "The symptom: the whole mix got slower right after a job imported 150,000 orders for a new marketplace partner, customer 200,001. No deploy. So the question is which query the load affected, not which endpoint changed.",
      out: "before the load:   tps = 7144.418608 (without initial connection time)\nafter the load:    tps = 1610.592795 (without initial connection time)",
      why: "Throughput fell by 77% at the moment of the load. A time correlation with a data change makes the statistics and the plans the first suspects; a deploy would make the code the first suspect." },
    { title: "2. Find",
      do: "Compare <code>pg_stat_statements</code> from a 30-second window before the load with one after it, sorted by total time.",
      out: "                 before the load                       after the load\nquery            calls   mean_ms  max_ms stddev  pct   calls   mean_ms  max_ms stddev  pct\nreport            2166    47.520   58.41   1.62 92.6     482    87.499   99.33   1.50 35.9\nhistory          53280     0.126   10.07   0.36  6.1   12106     6.181   41.46  11.93 63.7\nlookup          150376     0.009    1.76   0.01  1.2   33814     0.010    0.16   0.01  0.3\nqueue             8669     0.012    0.12   0.00  0.1    1954     0.013    0.14   0.01  0.0",
      why: "The history query (<code>WHERE customer_id = $1 ORDER BY created_at DESC LIMIT $2</code>) went from 6% to 64% of the time. Its mean is still only 6 ms, because most customers are small; its <b>max</b> (10 to 41 ms) and <b>stddev</b> (0.36 to 11.9) show that some parameter value became slow. The report's mean also rose, from 48 to 87 ms, but for a different reason: it aggregates the last month, which now has 150,000 more rows." },
    { title: "3. Waits",
      do: "Sample <code>pg_stat_activity</code> during the slow period: is the history query running, or waiting for something? (This is a repeat of the incident on a fresh container, sampled 500 times.)",
      out: "wait                 count   pct\nCPU:-                 1959  98.9\nIO:AioIoCompletion      16   0.8\nIO:DataFileRead          5   0.3",
      why: "99% CPU: no locks, no disk. The slow calls are doing work, so the plan is where to look. Had this shown <code>Lock:*</code>, the import's transaction would have been the suspect instead." },
    { title: "4. Plan",
      do: "Get the plan of a slow call with its real parameter value. <code>auto_explain</code> had already logged it (threshold 20 ms):",
      out: "LOG:  duration: 34.810 ms  plan:\n  Query Text: SELECT id, created_at, total_cents FROM orders WHERE customer_id = 200001 ORDER BY created_at DESC LIMIT 20;\n  Limit  (cost=52.15..52.18 rows=12 width=20) (actual time=34.792..34.796 rows=20.00 loops=1)\n    Buffers: shared hit=2122\n    ->  Sort  (cost=52.15..52.18 rows=12 width=20) (actual time=34.792..34.793 rows=20.00 loops=1)\n          Sort Key: created_at DESC\n          Sort Method: top-N heapsort  Memory: 27kB\n          ->  Bitmap Heap Scan on orders  (cost=4.52..51.94 rows=12 width=20) (actual time=2.266..18.657 rows=150000.00 loops=1)\n                Recheck Cond: (customer_id = 200001)\n                Heap Blocks: exact=2002\n                ->  Bitmap Index Scan on o_cust  (cost=0.00..4.52 rows=12 width=0) (actual time=2.034..2.035 rows=150000.00 loops=1)\n\nSELECT n_live_tup, n_mod_since_analyze, last_autoanalyze FROM pg_stat_user_tables WHERE relname = 'orders';\n n_live_tup | n_mod_since_analyze | last_autoanalyze\n    2150000 |              150000 |   (older than the load)",
      why: "Estimated 12 rows, actual 150,000: the planner thinks customer 200,001 is an average customer, so it collects all of the partner's orders and sorts them to keep 20. The statistics are stale: 150,000 changes are below the autoanalyze threshold of 50 + 10% × 2,000,000 = 200,050, so autovacuum will not refresh them on its own." },
    { title: "5. Fix",
      do: "Lowest rung of the ladder first: refresh the statistics. Then make <code>ANALYZE</code> the last step of the import job, so the next load cannot do this again.",
      out: "ANALYZE orders;\n\nLimit  (cost=0.43..12.74 rows=20 width=20) (actual time=0.005..0.009 rows=20.00 loops=1)\n  Buffers: shared hit=4\n  ->  Index Scan Backward using o_created on orders  (cost=0.43..89887.43 rows=145985 width=20) (actual time=0.005..0.007 rows=20.00 loops=1)\n        Filter: (customer_id = 200001)\nExecution Time: 0.015 ms",
      why: "With 145,985 rows estimated, the planner knows the partner's orders are all at the newest end of the date index, so it walks <code>o_created</code> backwards and stops after 20: 4 pages instead of 2,122. Note what this plan relies on: it is fast because this partner's orders happen to be the newest. A partner who stopped ordering a month ago would make it walk much further; a composite index on <code>(customer_id, created_at)</code> (lesson II.2) is the fix that does not depend on that." },
    { title: "Verify",
      do: "Same workload, same 30 seconds, after the ANALYZE. Compare with step 2.",
      out: "                 after the load                      after ANALYZE\nquery            calls   mean_ms  max_ms   pct     calls   mean_ms  max_ms   pct\nreport             482    87.499   99.33  35.9      1303    87.765  111.06  98.3\nhistory          12106     6.181   41.46  63.7     32775     0.034    5.71   1.0\nlookup           33814     0.010    0.16   0.3     90808     0.009    0.46   0.7\nqueue             1954     0.013    0.14   0.0      5235     0.012    0.08   0.1\n\ntps: 1611 after the load, 4326 after ANALYZE (7144 before the load)",
      why: "The history query is back to 0.034 ms mean and 1% of the time. Throughput is 4,326, not 7,144, and that is not a leftover of the regression: the report now aggregates 150,000 more rows (mean 88 ms, 98% of the time). That is data growth, a capacity question for the report (expression statistics, a covering index, or a pre-aggregated daily table), and a new step 2 for another day." }
  ];
  let dlS = 0, dlSet = null;
  function renderDL() {
    const D = DL[dlS];
    $("#dlDo").innerHTML = "<b>" + D.title + ".</b> " + D.do;
    $("#dlOut").textContent = D.out;
    $("#dlWhy").innerHTML = D.why;
    $("#dlPrev").disabled = dlS === 0;
    $("#dlNext").disabled = dlS === DL.length - 1;
    if (dlSet) dlSet(dlS);
  }

  /* ---------------------------------------------------------------- drill */
  const CARDS = [
    ["The five steps of the playbook?", "1. Scope the symptom (what, since when, latency or throughput). 2. Find the query that matters (pg_stat_statements by total time). 3. Find where its time goes (pg_stat_activity: CPU, I/O, lock, client). 4. Read the real plan (EXPLAIN (ANALYZE, BUFFERS), auto_explain). 5. Fix the smallest thing at the right layer, and verify with the same numbers."],
    ["Why rank queries by total time rather than by mean?", "Total = calls × mean is the server time each query shape costs. In the recorded mix the queue poll was 4% of calls and 75% of the time; the report had the highest mean but 24% of the time."],
    ["What does pg_stat_statements group together?", "Statements with the same normalized text: constants become $1, $2. WHERE id = 7 and WHERE id = 8 are one row; so are status = 'pending' and status = 'paid'."],
    ["Does pg_stat_statements' execution time include lock waits?", "Yes. It is wall-clock time in the executor: an UPDATE that waited 2.5 s behind another transaction was recorded with max_exec_time 2,513.8 ms."],
    ["Which pg_stat_statements columns reveal one bad parameter value?", "max_exec_time and stddev_exec_time far above the mean. After the data load the history query's mean was 6.2 ms but its max 41 ms and stddev 11.9."],
    ["log_min_duration_statement vs auto_explain?", "log_min_duration_statement logs the text, parameters and duration of slow statements. auto_explain also logs their plan; with log_analyze it adds actual rows and times but instruments every statement, so limit it with log_timing off or sample_rate."],
    ["What does an active session with no wait_event mean?", "It is running on a CPU (or in code that reports no wait). Mostly-CPU profiles point to plans and query volume."],
    ["Lock:transactionid vs Lock:tuple?", "transactionid: waiting for the transaction that holds the row lock to end. tuple: queued behind another waiter for the same row. With 8 clients on one held row: 1 transactionid, 7 tuple."],
    ["How do you find who blocks a session in PostgreSQL?", "pg_blocking_pids(pid) in pg_stat_activity, plus pg_locks WHERE NOT granted. The blocker is often idle in transaction, and its query column shows its last statement, not the one that took the lock."],
    ["What does LWLock:WALWrite or IO:WalSync dominating mean?", "Sessions are waiting for commits to reach disk. Fix: fewer commits (batching, multi-row inserts) or synchronous_commit = off where a small loss on crash is acceptable. Not an index problem."],
    ["Why is N+1 never in the slow query log?", "Each query is fast (0.005 ms per customer lookup in the lab). The cost is 51 round trips per page: 59 ms at a 1.1 ms round trip, against 1.7 ms for one join."],
    ["Two ORM fixes for N+1?", "A join (select_related, eager_load, JOIN FETCH) or one batched query per relation with WHERE id = ANY(...) (prefetch_related, preload, @BatchSize): 2 round trips whatever the page size."],
    ["Why is OFFSET slow on deep pages?", "The database walks and fetches every skipped row: OFFSET 1,000,000 read 1,000,050 rows and about 17,200 pages (170 to 178 ms) to return 50. Keyset: 4 pages, under 0.1 ms."],
    ["What does keyset pagination need to be correct?", "A unique sort key (add id as a tie-breaker), an index on it, a row comparison (created_at, id) > ($1, $2) or its OR form, and an opaque cursor instead of a page number."],
    ["A query slowed after a big data load: first suspect and evidence?", "Stale statistics: n_mod_since_analyze below 50 + 10% of reltuples (150,000 < 200,050 in the lab) and a node with estimated far from actual rows (12 vs 150,000). Fix: ANALYZE, as the last step of the load."],
    ["The fix ladder, lowest rung first?", "Statistics, then the query or application, then an index, then settings, then schema. In the lab, expression statistics took the report from 70.7 to 46.8 ms; 16 MB of work_mem only to 64.6 ms."]
  ];

  const QS = [
    { id: "tp-1", type: "single", diff: 1,
      stem: "<p>In <code>pg_stat_statements</code>, query A has <code>calls</code> 723 and <code>mean_exec_time</code> 124 ms; query B has calls 181 and mean 157 ms; query C has calls 12,619 and mean 0.033 ms. All three ran in the same 30 seconds. Which do you investigate first?</p>",
      options: [
        ["B, because it is the slowest query.", "Slowest per call, but 181 × 157 ms is 28 s of server time against A's 89 s."],
        ["C, because it is called most often.", "Frequent but cheap: 12,619 × 0.033 ms is 0.4 s."],
        ["A, because calls × mean is the largest: about 89 s of the 118 s total.", "Correct. Total time is what the server actually spent; this was the queue poll, 75% of the time."],
        ["None: you need EXPLAIN ANALYZE of all three before ranking them.", "Plans come in step 4. The ranking only needs the totals, and it decides which plan is worth reading."]
      ], correct: [2],
      explain: "<p>Rank by total time = calls × mean. In the recorded workload the queue poll was 4% of the calls and 75% of the time; fixing it took throughput from 594 to 2,340 transactions per second.</p>" },
    { id: "tp-2", type: "single", diff: 2,
      stem: "<p>An <code>UPDATE ... WHERE id = 42</code> appears in the slow query log with 7 seconds. You run <code>EXPLAIN (ANALYZE, BUFFERS)</code> on it inside a transaction and it takes 0.1 ms with an index scan. What is the most likely explanation?</p>",
      options: [
        ["The plan changed between the two runs because of stale statistics.", "A primary-key lookup has only one sensible plan. Stale statistics do not turn it into 7 seconds."],
        ["The first run read the row from disk and the second from the cache.", "One page from disk costs milliseconds, not seconds."],
        ["The slow query log measures the network time to the client.", "The duration is measured in the server; a single-row UPDATE returns almost nothing."],
        ["It waited for a row lock held by another transaction; the execution itself was fast.", "Correct. Execution time includes lock waits; pg_stat_activity would have shown Lock:transactionid, and pg_blocking_pids the holder."]
      ], correct: [3],
      explain: "<p>In our test the same update took 7,018 ms behind an open transaction. Plans do not show waits: find the blocker, then find out why it held the lock so long.</p>" },
    { id: "tp-3", type: "single", diff: 2,
      stem: "<p>A page shows 50 orders with their customer's city. <code>pg_stat_statements</code> lists <code>SELECT country, city FROM customers WHERE id = $1</code> with 181,400 calls and a mean of 0.005 ms, and the page query with 3,628 calls. What is going on, and what fixes it?</p>",
      options: [
        ["N+1: one customer query per order. Load the customers in the same query with a join, or in one batched WHERE id = ANY(...) query.", "Correct. 181,400 = 50 × 3,628. The server work is the same; the round trips are not: 59 ms against 1.7 ms per page at a 1.1 ms round trip."],
        ["The customers table needs an index on id.", "id is the primary key; each lookup already takes 0.005 ms."],
        ["The customer query is fast, so there is nothing to fix.", "Each call is fast; 51 round trips per page are not. On the same host it costs 2.8 ms against 0.5 ms for a join; over a network much more."],
        ["Cache the customers table in Redis.", "Every lookup would still be a round trip, to Redis instead. The fix is fewer round trips."]
      ], correct: [0],
      explain: "<p>N+1 hides in plain sight: a fast query with a call count that is an exact multiple of another query's. Count queries per request in a trace or a test.</p>" },
    { id: "tp-4", type: "numeric", diff: 2,
      stem: "<p>A page runs 1 query for 50 orders and then 1 query per order for its customer. The database is in another availability zone, with a 2 ms round trip. Ignoring server time, how many milliseconds do the round trips alone cost per page?</p>",
      answer: 102, tol: 1, unit: "ms",
      mistakes: { "100": "That is 50 round trips; the first query for the page is a round trip too: 51 × 2.", "4": "That is the batched version: 2 queries.", "2": "That is the join: 1 query." },
      explain: "<p>(1 + 50) × 2 ms = 102 ms. Measured at a 2.2 ms round trip: 111 ms per page for N+1, 4.8 ms batched, 2.7 ms with a join.</p>" },
    { id: "tp-5", type: "single", diff: 1,
      stem: "<p>Why does <code>ORDER BY created_at, id LIMIT 50 OFFSET 1000000</code> take 170 ms even with an index on <code>(created_at, id)</code>?</p>",
      options: [
        ["Because the index is not used for OFFSET queries.", "The plan was an Index Scan using o_page."],
        ["Because the index cannot jump to a position: it walks and fetches the first 1,000,050 rows and discards all but 50.", "Correct. 17,168 pages for 50 rows; keyset reached the same page in 4."],
        ["Because the planner sorts the whole table first.", "With the index there is no sort; the index already returns rows in order."],
        ["Because LIMIT is applied before ORDER BY.", "LIMIT and OFFSET apply to the ordered result."]
      ], correct: [1],
      explain: "<p>OFFSET cost grows with the position: 1.8 ms at row 10,001, 15.6 ms at 100,001, 391 ms for the last page. Keyset: 0.04 to 0.09 ms on every page.</p>" },
    { id: "tp-6", type: "multi", diff: 2,
      stem: "<p>Which are needed for correct keyset pagination over orders by creation time? Select all that apply.</p>",
      options: [
        ["A tie-breaker column, such as id, so the sort key is unique.", "Correct. Without it, rows with equal created_at on a page boundary are skipped or repeated."],
        ["An index whose columns match the sort key, such as (created_at, id).", "Correct. Then each page is one descent of the B-tree and 50 entries."],
        ["A total row count, to show the number of pages.", "Not needed, and itself a full scan. Keyset gives up page numbers."],
        ["The last row's sort values from the previous page, passed as the starting point.", "Correct. WHERE (created_at, id) > ($1, $2), usually encoded as an opaque cursor in the API."]
      ], correct: [0, 1, 3],
      explain: "<p>What keyset gives up: jumping to page 37 and the exact total. What it gains: constant cost per page and no duplicates when rows are inserted meanwhile.</p>" },
    { id: "tp-7", type: "single", diff: 2,
      stem: "<p>Sampling <code>pg_stat_activity</code> during a slowdown gives: <code>Lock:transactionid</code> 38%, <code>LWLock:WALWrite</code> 20%, CPU 18%, <code>IO:WalSync</code> 10%, <code>Lock:tuple</code> 8%. What is the best next step?</p>",
      options: [
        ["Read the plans of the slowest queries and add indexes.", "Only 18% of the samples are on a CPU. Indexes speed up work, not waiting for other transactions."],
        ["Raise shared_buffers so more data fits in memory.", "There are almost no data-file reads in this profile."],
        ["Find which rows the sessions are contending for and who holds them: the workload is mostly waiting on row locks and commits.", "Correct. This was 8 clients updating 4 counter rows: the fix is in the design (spread the counter, batch updates), not in a plan."],
        ["Increase max_connections.", "More sessions would queue on the same rows."]
      ], correct: [2],
      explain: "<p>46% lock waits plus 31% commit waits: a contention problem. Plans are worth reading when the profile is mostly CPU or data-file I/O.</p>" },
    { id: "tp-8", type: "single", diff: 3,
      stem: "<p>After loading 150,000 orders for a new customer into a 2,000,000-row table, the query for that customer takes 30 ms and the plan shows <code>rows=12</code> estimated against 150,000 actual. <code>n_mod_since_analyze</code> is 150,000. Why has autovacuum not fixed it?</p>",
      options: [
        ["Autovacuum only analyzes a table once a day.", "It checks tables every autovacuum_naptime (1 minute) and analyzes when a threshold is crossed."],
        ["The changes are below the autoanalyze threshold: 50 + 10% × 2,000,000 = 200,050.", "Correct. Plain inserts never update statistics; until 200,050 changes accumulate, the planner keeps the old picture. Run ANALYZE after the load."],
        ["Autovacuum is off by default in PostgreSQL 18.", "It is on by default."],
        ["Inserts do not count toward n_mod_since_analyze, only updates and deletes do.", "Inserts count: that is why it shows 150,000."]
      ], correct: [1],
      explain: "<p>One ANALYZE took the query from about 30 ms to 0.015 ms (and the recorded mix from 1,611 to 4,326 transactions per second). Make ANALYZE the last step of every bulk load.</p>" },
    { id: "tp-9", type: "order", diff: 1,
      stem: "<p>Put the steps of the troubleshooting playbook in order.</p>",
      items: ["Scope the symptom: what, for whom, since when", "Find the query with the most total time", "Find where its time goes: CPU, I/O, lock or client", "Read its real plan with EXPLAIN (ANALYZE, BUFFERS)", "Apply the smallest fix and verify with the same numbers"],
      start: [3, 0, 4, 2, 1],
      explain: "<p>Steps 2 and 3 decide whether a plan is worth reading at all: a query blocked by a lock, or a page made of 51 fast queries, has nothing wrong in its plan.</p>" },
    { id: "tp-10", type: "single", diff: 3,
      stem: "<p>A report sorts 174,081 rows into 31 days and spills to a 3.7 MB temporary file (70.7 ms). The plan estimates 173,684 groups. Which change is the better first fix?</p>",
      options: [
        ["Raise work_mem globally to 64 MB.", "It removes the spill, but work_mem is allocated per sort or hash node in every connection, and 16 MB only took the report to 64.6 ms."],
        ["CREATE STATISTICS on date_trunc('day', created_at) and ANALYZE, so the planner knows there are few groups.", "Correct. The estimate became 348 groups and the plan a 48 kB hash aggregate with no sort of 174,081 rows: 46.8 ms."],
        ["Add an index on total_cents.", "The report filters and groups by created_at; total_cents is only summed."],
        ["Rewrite the report with a subquery.", "The cause is the group estimate; a subquery does not give the planner statistics."]
      ], correct: [1],
      explain: "<p>The bad estimate (173,684 groups for 31) made the planner choose sort-then-group. Statistics are the lowest rung of the ladder: no write cost, no memory risk.</p>" }
  ];

  const OES = [
    { id: "tp-oe-1", code: "D", label: "Design / debugging", diff: 1,
      prompt: "How do you optimize a slow SQL query?",
      model: "<h4>Middle answer</h4><p>First I make sure it is the right query: I look at pg_stat_statements (or the slow query log in MySQL) and pick the queries with the most total time, not just the slowest one. Then I run EXPLAIN (ANALYZE, BUFFERS) with real parameter values and look at where the time and the pages go, and whether estimated rows match actual rows. Common fixes: an index that matches the filter and the order, rewriting a non-sargable condition, running ANALYZE if statistics are stale, and fixing N+1 or OFFSET pagination in the application. Afterwards I measure again.</p><h4>Senior points</h4><p>I'd follow five steps. Scope: which endpoint, since when, latency or throughput. Find: pg_stat_statements by total time, plus rows and pages per call; in a recorded workload, a queue poll that was 4% of the calls was 75% of the time and read 26,600 pages to return 20 rows. Waits: pg_stat_activity tells me if it is running or blocked; if it waits on a lock, I look for the blocker, not an index. Plan: EXPLAIN (ANALYZE, BUFFERS) or auto_explain's logged plan, the node with most time and pages, and estimate versus actual. Fix: the lowest rung that removes the cause (statistics, query, index, settings, schema), naming the index's size and write cost; a 240 kB partial index took that poll to 0.011 ms and throughput from 594 to 2,340 per second. Verify with the same numbers, then the next query is on top.</p>",
      must: ["Find the query by total time first (pg_stat_statements / slow log), not by guessing.", "Read EXPLAIN (ANALYZE, BUFFERS) with real values: time, pages, estimate vs actual.", "Name concrete fixes and measure again afterwards."],
      nice: ["Check whether the query is running or waiting (locks) before reading plans."],
      senior: ["A structured method with the fix ladder and the cost of each fix (index write cost).", "Verification with the same metric, and an example with numbers."],
      flags: ["Starts with 'add an index' or 'add caching' without evidence.", "Optimizes the slowest single query while a frequent one dominates."],
      follow: ["The query is fast when you run it by hand. Now what?", "How would you prove your fix helped?"] },
    { id: "tp-oe-2", code: "D", label: "Design / debugging", diff: 2,
      prompt: "A query slowed down after a big data load. What do you check?",
      model: "<h4>Middle answer</h4><p>Statistics first: the planner still has the old picture of the data. I compare estimated and actual rows in EXPLAIN ANALYZE and run ANALYZE on the table. Then I check whether vacuum has run (dead rows, index-only scans fetching the heap), whether the load is still running or holding locks, and whether the new data pushed the hot data out of cache.</p><h4>Senior points</h4><p>Evidence for each suspect. Stale statistics: n_mod_since_analyze against 50 + 10% of reltuples; in the lab, 150,000 orders loaded for one new customer stayed below the 200,050 threshold, the plan estimated 12 rows for 150,000 and took 30 to 35 ms instead of 0.015 ms; one ANALYZE fixed it, and I'd make ANALYZE the last step of the load job. A plan that fits the old shape: slow calls for one parameter value show as max and stddev far above the mean in pg_stat_statements; the robust fix may be an index that serves every value the same way. Generic plans for prepared statements. Visibility map and bloat: Heap Fetches, n_dead_tup, VACUUM. Cache: shared_blks_read per call up with an unchanged plan. And the load itself: locks and long transactions in pg_stat_activity. Then I verify: in the lab, throughput went from 1,611 to 4,326 per second, not back to 7,144, because the report legitimately had more rows to aggregate: growth, not regression.</p>",
      must: ["Stale statistics and ANALYZE.", "Compare estimated vs actual rows in the plan.", "Vacuum / dead rows and locks held by the load."],
      nice: ["The autoanalyze threshold (50 + 10%) and n_mod_since_analyze."],
      senior: ["Max and stddev in pg_stat_statements to find the one bad parameter value; generic plans.", "Separates regression from legitimate data growth when verifying."],
      flags: ["Restarts the database or adds hardware first.", "Adds indexes without looking at the plan."],
      follow: ["How do you stop this from happening at the next load?", "Why didn't autovacuum analyze the table?"] },
    { id: "tp-oe-3", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "The API is slow, but every query in the slow log is fast. Where do you look?",
      model: "<h4>Middle answer</h4><p>Outside the execution of individual queries: the number of queries per request (N+1 from an ORM), network round trips, waiting for a connection from the pool, and lock waits. I'd trace one request to count its queries, and look for a query shape in pg_stat_statements with a huge number of calls and a tiny mean.</p><h4>Senior points</h4><p>Measured: a page of 50 orders that loaded each customer separately cost 3 ms on the same host and 59 ms at a 1.1 ms round trip, while one join cost 1.7 ms; the server work was the same (0.28 vs 0.29 ms in the lab), so no slow log can see it. The fix is a join or one batched WHERE id = ANY(...) per relation, which are one-liners in most ORMs (select_related / prefetch_related, eager_load / preload, JOIN FETCH / @BatchSize). Other places: connection-pool wait in the application, lock waits that a fast EXPLAIN never shows (pg_stat_activity wait events), serialization in the ORM, and the database being in another availability zone. A test that asserts the number of queries per endpoint keeps N+1 from coming back.</p>",
      must: ["N+1: many fast queries per request.", "Round-trip time multiplies with the number of queries.", "Fix with a join or a batched IN / ANY query."],
      nice: ["Find it through calls in pg_stat_statements or a request trace."],
      senior: ["Numbers: queries × round trip, and why server time stays the same.", "Other places outside execution: pool wait, lock wait; prevention with query-count tests."],
      flags: ["Insists on looking only at the slowest query's plan.", "Proposes caching each single-row lookup."],
      follow: ["When would you prefer the batched query over the join?", "How would you catch N+1 in CI?"] },
    { id: "tp-oe-4", code: "C", label: "Comparison", diff: 2,
      prompt: "OFFSET vs keyset pagination: when do you use which?",
      model: "<h4>Middle answer</h4><p>OFFSET is simple and supports page numbers, but the database reads and discards all the skipped rows, so deep pages get slow, and rows inserted meanwhile shift pages so you see duplicates. Keyset pagination remembers the last row's sort key and asks for rows after it, so every page costs the same and pages stay stable. I'd use keyset for feeds, APIs, exports and infinite scroll, and OFFSET only for small result sets where users jump to a page.</p><h4>Senior points</h4><p>Numbers on 2 million rows with an index on (created_at, id): OFFSET 100,000 took 15.6 to 17.5 ms and 1,720 pages, OFFSET 1,000,000 took 170 to 178 ms and 17,168 pages, the last page 391 ms; keyset stayed at 4 to 5 pages and under 0.1 ms. Correctness needs a unique sort key (id as tie-breaker), a matching index, a row comparison (or the OR form where row comparisons are not optimized), and an opaque cursor in the API. You give up random page access and exact totals; offer 'more than N' or an estimate. Without a matching index both are bad: MySQL's OFFSET 900,000 sorted the whole table, 1,900,050 rows examined, 28 merge passes.</p>",
      must: ["OFFSET reads and discards skipped rows: cost grows with depth.", "Keyset seeks to the last seen key: constant cost.", "Keyset needs a unique, indexed sort key."],
      nice: ["OFFSET pages shift when rows are inserted."],
      senior: ["Measured growth, n² behaviour of full exports, opaque cursors.", "What keyset gives up and how to handle totals."],
      flags: ["Says OFFSET is fine because there is an index.", "Keyset on a non-unique column without a tie-breaker."],
      follow: ["How do you paginate backwards with keyset?", "How do you show the total number of results?"] },
    { id: "tp-oe-5", code: "W", label: "Why / mechanism", diff: 3,
      prompt: "How do you tell whether a slow query is CPU-bound, I/O-bound or waiting on locks?",
      model: "<h4>Middle answer</h4><p>pg_stat_activity shows each session's wait_event_type and wait_event. An active session with no wait event is on a CPU; IO events like DataFileRead mean it waits for disk; Lock events mean another transaction holds what it needs, and pg_blocking_pids shows which. In the plan, BUFFERS with track_io_timing shows how much time went into reading pages.</p><h4>Senior points</h4><p>One snapshot is a guess; sampling pg_stat_activity every 20 ms gives a profile. Recorded: a read-heavy mix was 78% CPU and 17% I/O, so the plans were the lever; 8 clients updating 4 counter rows were 46% Lock:transactionid and Lock:tuple plus 31% WAL waits, a design problem; single-row inserts were three quarters commit waits (LWLock:WALWrite, IO:WalSync), solved by batching commits; one open transaction stopped every update within 4 seconds. In PostgreSQL 18, I/O waits can show as AioIoCompletion because reads go through I/O workers. Buffers 'read' only means outside shared_buffers: a warm full scan still showed read=26,475 with 0.9 ms of I/O time, so use I/O Timings to see real disk waits. And remember that execution time in pg_stat_statements includes lock waits.</p>",
      must: ["pg_stat_activity wait_event_type / wait_event; no event = CPU.", "Lock waits and pg_blocking_pids.", "BUFFERS and track_io_timing for I/O."],
      nice: ["Sampling over time instead of one snapshot."],
      senior: ["Profiles with numbers and the fix that matches each class.", "Buffers read vs disk read; PostgreSQL 18's AioIoCompletion; execution time includes lock waits."],
      flags: ["Treats every slow query as a missing index.", "Reads one snapshot and concludes."],
      follow: ["What would you do if most samples were LWLock:WALWrite?", "How do you find the blocker if it is idle in transaction?"] }
  ];

  const WRONG = [
    ["I'd add an index on the columns in the WHERE clause.", "Without step 2 you may index the wrong query: the slowest query (the report) was 24% of the time; the queue poll, 4% of the calls, was 75%."],
    ["I'd look for the slowest query in the slow log and fix that.", "The slow log shows slow calls, not expensive query shapes. Rank by total time: calls × mean."],
    ["The query is fast when I run it, so the database is fine.", "A fast EXPLAIN ANALYZE says nothing about lock waits or N+1: an update that took 7 s behind an open transaction runs in a fraction of a millisecond by hand."],
    ["Every query takes under a millisecond, so the ORM can't be the problem.", "Fifty fast queries per page cost 59 ms at a 1.1 ms round trip; one join cost 1.7 ms with the same server work."],
    ["Pagination with OFFSET is fine because we have an index.", "The index cannot skip: OFFSET 1,000,000 walked 1,000,050 rows and 17,168 pages; keyset needed 4."],
    ["After a data load, autovacuum takes care of the statistics.", "Only above 50 + 10% of the rows changed: 150,000 rows into a 2-million-row table stayed stale, estimate 12 for 150,000, until ANALYZE."],
    ["I'd raise work_mem to fix the spilling sort.", "It helped a little (70.7 to 64.6 ms) and multiplies per sort and connection; fixing the group estimate with expression statistics did more (46.8 ms) at no memory cost."],
    ["Buffers read means it went to disk, so we need faster disks.", "read only means outside shared_buffers: a warm full scan showed read=26,475 with 0.9 ms of I/O time. Check I/O Timings, then the plan."],
    ["Throughput is still lower than before the load, so the fix didn't work.", "Verify per query: the regressed query was back to 0.034 ms; the remaining drop came from the report aggregating 150,000 more rows, which is growth, not a regression."]
  ];

  Course.lesson({
    id: "m02-l04", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("tqR", tqR, v => { tqR = v; renderTQ(); });
      segInit("tqS", tqS, v => { tqS = v; renderTQ(); });
      renderTQ();
      segInit("wtS", wtS, v => { wtS = v; renderWT(); });
      renderWT();
      segInit("npN", npN, v => { npN = v; renderNP(); });
      segInit("npR", npR, v => { npR = v; renderNP(); });
      renderNP();
      segInit("pgP", pgP, v => { pgP = v; renderPG(); });
      renderPG();
      dlSet = segInit("dlS", dlS, v => { dlS = v; renderDL(); });
      $("#dlPrev").addEventListener("click", () => { if (dlS > 0) { dlS--; renderDL(); } });
      $("#dlNext").addEventListener("click", () => { if (dlS < DL.length - 1) { dlS++; renderDL(); } });
      renderDL();
      Course.onTheme(() => renderPG());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
