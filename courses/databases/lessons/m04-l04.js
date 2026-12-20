/* Lesson IV.4 (m04-l04): Sharding.
 * Widgets: do you need to shard yet (nd), pick a shard key (sk), add a node: how many keys move (ch),
 * where does this query go (rq), one transaction, two shards (tp), add a worker while writes keep coming (rb).
 * Recorded on 2026-12-20 with Citus 15.0.0 on PostgreSQL 18.7 (docker citusdata/citus:15.0) and plain PostgreSQL 18.7
 * (docker postgres:18), one 4 vCPU VM; every container shares the same 4 cores.
 * Data: 100,000 customers, 2,000,000 orders (customer = 1 + (g * 7919) % 100000), 4,000,000 order items,
 * colocated by customer_id in 32 shards; products as a reference table; payments distributed by payment_id.
 * sk: shard index = the 32 equal ranges of hashint8 (bigint) / hashtext (text), the hash Citus uses, computed on
 *     the same 2.6M orders (2M + one customer with 600,000); month = range shards by calendar month.
 * rq: EXPLAIN (COSTS OFF) on the coordinator; latency = median of 200 (key lookups) or 7 (scans) runs from psycopg,
 *     max_parallel_workers_per_gather = 0, Citus vs one plain PostgreSQL server with the same data.
 * tp: worker statement logs (log_statement = all), pg_prepared_xacts, psql output. The in-doubt state:
 *     synchronous_standby_names = 'nobody' on the coordinator, then SIGKILL of the committing backend.
 * rb: pgbench -c 8 -j 4 -T 200 --aggregate-interval=1 (insert + single-customer count), rebalance at 20-40 s.
 * ch: computed in the page (100,000 keys, 32-bit integer hash); nd: a checklist. */
(function () {
  const { $, css, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, pct, num, numSub, cls) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><div class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</div><div class="ap-bar"><i style="width:' + Math.max(0.6, Math.min(100, pct)).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + num + "</span>" + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</div></div>";
  }
  const ms = (x) => x >= 1000 ? (x / 1000).toFixed(2) + " s" : x >= 10 ? nf(x) + " ms" : x.toFixed(2) + " ms";

  /* ---------------------------------------------------------------- do you need to shard yet (nd) */
  const ND = [
    "Reads are most of the load",
    "Writes, data size or the working set will outgrow the biggest server you'd run, with headroom",
    "The slow part is a few queries, a missing index or an N+1 pattern",
    "One huge table, and old rows are hard to delete or vacuum",
    "A few hot keys are read thousands of times a second",
    "Most hot queries carry one key (tenant, customer, user)",
    "What must change atomically shares that key (an order and its items, a tenant's ledger)",
    "You need reports across all entities on fresh data"];
  function renderNd() {
    const c = ND.map((_, i) => $("#ndC" + i).checked), out = [];
    if (c[2]) out.push("<b>Fix the queries first.</b> An index or a rewritten N+1 often gives back more capacity than a second server (lessons <a href=\"#m02-l02\">II.2</a> and <a href=\"#m02-l04\">II.4</a>).");
    if (c[4]) out.push("<b>Cache the hot keys.</b> Sharding can't split one row; a cache in front of it can serve it thousands of times a second (lesson <a href=\"#m05-l02\">V.2</a>).");
    if (c[3] && !c[1]) out.push("<b>Partition the big table on one server.</b> Retention by dropping partitions and smaller indexes, without any of sharding's costs (lesson <a href=\"#m04-l03\">IV.3</a>).");
    if (c[0] && !c[1]) out.push("<b>Add read replicas.</b> They multiply read capacity; mind replica lag (lesson <a href=\"#m04-l01\">IV.1</a>).");
    if (c[1]) {
      out.push("<b>Sharding is justified.</b> Only sharding adds write capacity and storage beyond one server.");
      out.push(c[5] ? "Shard by the key the hot queries carry, and colocate the tables that join on it." : "<b>Warning:</b> without one key in most hot queries, they all become scatter queries to every shard. In our cluster that cut lookups from 8,500 to 380 to 650 per second. Find the key, or add lookup tables first.");
      out.push(c[6] ? "Atomic changes stay on one shard: no distributed transactions on the hot path." : "<b>Warning:</b> atomic changes across keys become two-phase commits (or sagas), with in-doubt states to handle.");
      if (c[7]) out.push("Fresh cross-entity reports will scatter to every shard. Citus runs them in parallel; otherwise feed an analytics store.");
    }
    if (!out.length) out.push("<b>Nothing here calls for sharding.</b> A bigger server is the cheapest next step when you need one.");
    $("#ndOut").innerHTML = "<ul>" + out.map(o => "<li>" + o + "</li>").join("") + "</ul>";
  }

  /* ---------------------------------------------------------------- pick a shard key (sk), recorded spread */
  const C32 = (pairs) => { const a = new Array(32).fill(0); pairs.forEach(([i, n]) => a[i] = n); return a; };
  const SK = [
    { k: "customer_id", bars: [61320,61100,61980,64960,62220,61900,62620,62560,62800,63600,63940,62580,62700,61660,62180,663860,62640,61220,60140,63340,61680,62400,64000,62900,60580,63820,63720,62140,62760,62700,61620,62360],
      hot: "23% (the big customer)", q: [1, 32, 1, 32, 32],
      why: "Every per-customer query and every insert goes to one shard, and a customer's orders, items and payments can join on that shard. The price is skew: the big customer's 600,000 orders all hash to the same value, so shard 15 holds 663,860 orders against 60,140 to 64,960 on the others. Looking up an order by id alone goes to every shard unless the id carries the customer." },
    { k: "order_id", bars: [81275,81478,81567,81440,81445,81014,80505,81080,81182,81264,81221,81366,81513,81063,81199,81491,81325,81311,81519,81211,81114,81434,81170,80990,81306,81690,81214,80823,81498,80829,81117,81346],
      hot: "3.1% (1 in 32)", q: [32, 1, 1, 32, 32],
      why: "Perfectly even: 80,505 to 81,690 orders per shard, because every order is its own key. But the application's main page, a customer's order history, now asks every shard, and a customer's orders can't be joined with their customer row on one node. Even spread is worth little if the queries don't carry the key." },
    { k: "country", bars: C32([[2, 333340], [27, 333320], [23, 933320], [19, 333340], [4, 333340], [9, 333340]]),
      hot: "36% (DE)", q: [32, 32, 1, 6, 6],
      why: "Six distinct values can fill at most six shards, however many you create: 26 of the 32 stay empty, and Germany, with the big customer, holds 933,320 orders. Low-cardinality keys cap the cluster's size. They make sense only as a placement rule on top of a real key (EU tenants on EU nodes), not as the shard key itself." },
    { k: "created_at (range by month)", bars: C32([[0, 295309], [1, 266733], [2, 295310], [3, 285785], [4, 295311], [5, 285784], [6, 284752], [7, 206031], [8, 199384], [9, 185601]]),
      hot: "100% (the current month)", q: [10, 10, 1, 1, 10],
      why: "Range by time keeps a day's orders together, so the ops dashboard reads one shard. But every new order goes to the current month's shard: one node takes 100% of the writes while the others hold only old data. That is the monotonic-key hot spot. Time is a good partition key inside a shard (lesson IV.3), rarely a good shard key." }];
  const SKQ = ["A customer's order history (customer_id = ?)", "Open one order (order_id = ?)", "Insert a new order", "Today's orders for the ops dashboard (created_at range)", "Revenue per country (report)"];
  let sk = 0;
  function renderSk() {
    const S = SK[sk], max = Math.max(...SK[0].bars), tot = S.bars.reduce((a, b) => a + b, 0), avg = tot / 32;
    const top = Math.max(...S.bars), used = S.bars.filter(b => b > 0).length;
    $("#skBars").innerHTML = '<i class="sh-even" style="bottom:' + (avg / max * 100).toFixed(1) + '%"></i>' + S.bars.map((b, i) =>
      '<span title="shard ' + i + ": " + nf(b) + ' orders" class="' + (b === top ? "sh-top" : b === 0 ? "sh-empty" : "") + '" style="height:' + Math.max(b ? 1.5 : 0.8, b / max * 100).toFixed(1) + '%"></span>').join("");
    $("#skKpi").innerHTML = kpi("biggest shard / average", (top / avg).toFixed(2) + "\u00d7", nf(top) + " vs " + nf(avg) + " orders", top / avg > 2 ? "sh-bad" : "sh-ok") +
      kpi("shards holding data", used + " of 32", used < 32 ? "the rest stay empty" : "", used < 32 ? "sh-warn" : "sh-ok") +
      kpi("new writes on the hottest shard", S.hot, "", /100|36|23/.test(S.hot) ? "sh-warn" : "sh-ok") +
      kpi("queries on one shard", S.q.filter(n => n === 1).length + " of 5", "", "");
    $("#skQ").innerHTML = SKQ.map((q, i) => row(esc(q), S.q[i] === 1 ? "single shard" : "scatter to " + S.q[i] + " shards", S.q[i] === 1 ? 100 / 32 : S.q[i] / 32 * 100, S.q[i] === 1 ? "1 shard" : S.q[i] + " shards", "", S.q[i] === 1 ? "sh-goodrow" : "sh-badrow")).join("");
    $("#skWhy").innerHTML = "<b>Why.</b> " + esc(S.why);
  }

  /* ---------------------------------------------------------------- add a node: how many keys move (ch), computed */
  const imul = Math.imul;
  function h32(x) {
    x = x >>> 0; x ^= x >>> 16; x = imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16; return x >>> 0;
  }
  const NK = 100000;
  let KEYS = null;
  function keys() {
    if (!KEYS) { KEYS = new Uint32Array(NK); for (let k = 0; k < NK; k++) KEYS[k] = h32((imul(k, 2654435761) + 1) >>> 0); }
    return KEYS;
  }
  function assignMod(n) { const K = keys(), a = new Uint8Array(NK); for (let i = 0; i < NK; i++) a[i] = K[i] % n; return a; }
  function assignRing(n, v) {
    const pts = [];
    for (let nd = 0; nd < n; nd++) for (let vi = 0; vi < v; vi++) pts.push([h32((imul(nd, 7919) + imul(vi, 104729) + 12345) >>> 0), nd]);
    pts.sort((a, b) => a[0] - b[0]);
    const hs = new Float64Array(pts.map(p => p[0])), owner = pts.map(p => p[1]), K = keys(), a = new Uint8Array(NK);
    for (let i = 0; i < NK; i++) {
      let lo = 0, hi = hs.length; const x = K[i];
      while (lo < hi) { const m = (lo + hi) >> 1; if (hs[m] < x) lo = m + 1; else hi = m; }
      a[i] = owner[lo === hs.length ? 0 : lo];
    }
    return a;
  }
  function slotOwners(n, S) {
    const own = new Uint8Array(S);
    for (let s = 0; s < S; s++) own[s] = s % n;
    return own;
  }
  function slotsGrow(own, n) {
    const S = own.length, cnt = new Array(n + 1).fill(0), next = Uint8Array.from(own);
    for (let s = 0; s < S; s++) cnt[own[s]]++;
    const take = Math.floor(S / (n + 1));
    for (let t = 0; t < take; t++) {
      let big = 0; for (let j = 1; j < n; j++) if (cnt[j] > cnt[big]) big = j;
      for (let s = S - 1; s >= 0; s--) if (next[s] === big) { next[s] = n; cnt[big]--; cnt[n]++; break; }
    }
    return next;
  }
  function assignSlots(own, S) { const K = keys(), a = new Uint8Array(NK); for (let i = 0; i < NK; i++) a[i] = own[K[i] % S]; return a; }
  let chM = 0, chV = 3, chS = 0;
  const CH_V = [1, 10, 100, 256], CH_S = [32, 256, 16384];
  function renderCh() {
    const n = +$("#chN").value; $("#chNo").textContent = n;
    $("#chVc").hidden = chM !== 1; $("#chSc").hidden = chM !== 2;
    let a, b;
    if (chM === 0) { a = assignMod(n); b = assignMod(n + 1); }
    else if (chM === 1) { a = assignRing(n, CH_V[chV]); b = assignRing(n + 1, CH_V[chV]); }
    else { const S = CH_S[chS], o1 = slotOwners(n, S), o2 = slotsGrow(o1, n); a = assignSlots(o1, S); b = assignSlots(o2, S); }
    let moved = 0; const before = new Array(n).fill(0), after = new Array(n + 1).fill(0);
    for (let i = 0; i < NK; i++) { if (a[i] !== b[i]) moved++; before[a[i]]++; after[b[i]]++; }
    const ideal = 1 / (n + 1), avg = NK / (n + 1), mx = Math.max(...after), mxb = Math.max(...before);
    $("#chKpi").innerHTML = kpi("keys that move", (moved / NK * 100).toFixed(1) + "%", nf(moved) + " of 100,000", moved / NK > 2 * ideal ? "sh-bad" : "sh-ok") +
      kpi("ideal", (ideal * 100).toFixed(1) + "%", "1 / (N + 1)", "") +
      kpi("biggest node / average, after", (mx / avg).toFixed(2) + "\u00d7", nf(mx) + " vs " + nf(avg) + " keys", mx / avg > 1.3 ? "sh-warn" : "sh-ok") +
      kpi("biggest node / average, before", (mxb / (NK / n)).toFixed(2) + "\u00d7", "", "");
    const top = Math.max(mx, mxb);
    let html = "";
    for (let j = 0; j <= n; j++) html += row("node " + (j + 1) + (j === n ? " (new)" : ""), j < n ? "before " + nf(before[j]) : "", after[j] / top * 100, nf(after[j]) + " keys", "after adding a node", j === n ? "sh-goodrow" : "");
    $("#chRows").innerHTML = html;
  }

  /* ---------------------------------------------------------------- where does this query go (rq), recorded */
  const RQ = [
    { l: "One customer's orders", sql: "SELECT * FROM orders WHERE customer_id = 42;", tasks: 1, c: 1.02, s: 0.98,
      plan: "Custom Scan (Citus Adaptive)\n  Task Count: 1\n  Tasks Shown: All\n  ->  Task\n        Node: host=w2 port=5432 dbname=postgres\n        ->  Bitmap Heap Scan on orders_102067 orders\n              Recheck Cond: (customer_id = 42)\n              ->  Bitmap Index Scan on orders_pkey_102067",
      why: "The shard key is fixed by the WHERE clause, so the coordinator computes the hash of 42, finds shard 102067 on worker 2 and forwards the query unchanged except for the table name. One extra hop, almost no extra cost on one machine. Throughput: 8,477 per second with 4 clients and 8,473 with 16 (single server: 26,157 with 16 clients on the same cores)." },
    { l: "One order by order_id (indexed)", sql: "SELECT * FROM orders WHERE order_id = 1234567;", tasks: 32, c: 3.87, s: 0.20,
      plan: "Custom Scan (Citus Adaptive)\n  Task Count: 32\n  Tasks Shown: One of 32\n  ->  Task\n        Node: host=w1 port=5432 dbname=postgres\n        ->  Index Scan using orders_order_id_idx_102040 on orders_102040 orders\n              Index Cond: (order_id = 1234567)",
      why: "order_id isn't the shard key, so any of the 32 shards could hold the row. Each shard answers with a fast index probe, but the coordinator has to send 32 queries over its connections and wait for all of them. Throughput collapsed to 653 per second with 4 clients and 382 with 16: each lookup costs the cluster 32 queries. On one server the same lookup is a single probe (65,946 per second)." },
    { l: "A customer's orders with their items (colocated join)", sql: "SELECT o.order_id, sum(i.qty * i.price) FROM orders o\nJOIN order_items i USING (customer_id, order_id)\nWHERE o.customer_id = 42 GROUP BY o.order_id;", tasks: 1, c: 2.50, s: 1.77,
      plan: "Custom Scan (Citus Adaptive)\n  Task Count: 1\n  Tasks Shown: All\n  ->  Task\n        Node: host=w2 port=5432 dbname=postgres\n        ->  GroupAggregate\n              ->  Merge Join\n                    Merge Cond: (o.order_id = i.order_id)\n                    ->  Index Only Scan using orders_pkey_102067 on orders_102067 o\n                    ->  Sort ... Bitmap Heap Scan on order_items_102099 i",
      why: "orders and order_items are colocated by customer_id: shard 102067 of orders and shard 102099 of order_items cover the same hash range and live on the same worker, so the whole join runs there. This is why customer_id is part of order_items' primary key." },
    { l: "Count orders by status (all rows)", sql: "SELECT status, count(*) FROM orders GROUP BY status;", tasks: 32, c: 157, s: 254,
      plan: "HashAggregate\n  Group Key: remote_scan.status\n  ->  Custom Scan (Citus Adaptive)\n        Task Count: 32\n        Tasks Shown: One of 32\n        ->  Task\n              Node: host=w1 port=5432 dbname=postgres\n              ->  HashAggregate\n                    Group Key: status\n                    ->  Seq Scan on orders_102040 orders",
      why: "A report that must read every row anyway gets faster: each shard counts its own rows (the inner HashAggregate) and the coordinator adds up 32 small results (the outer one). Here the gain is limited because all nodes share 4 cores; on separate machines it grows with the number of nodes." },
    { l: "Latest 10 orders (no index on created_at)", sql: "SELECT * FROM orders ORDER BY created_at DESC LIMIT 10;", tasks: 32, c: 117, s: 229,
      plan: "Limit\n  ->  Custom Scan (Citus Sorted Merge Adaptive)\n        Task Count: 32\n        Tasks Shown: One of 32\n        ->  Task\n              Node: host=w1 port=5432 dbname=postgres\n              ->  Limit\n                    ->  Sort\n                          Sort Key: created_at DESC\n                          ->  Seq Scan on orders_102040 orders",
      why: "Each shard returns its own top 10 and the coordinator merges 32 sorted lists (Sorted Merge) and keeps 10. Correct, parallel, and still a scatter query: a feed of the newest orders across all customers is a poor fit for a customer-sharded database." },
    { l: "Revenue by category (join with a reference table)", sql: "SELECT p.category, sum(i.qty) FROM order_items i\nJOIN products p USING (product_id) GROUP BY p.category;", tasks: 32, c: 565, s: 865,
      plan: "HashAggregate\n  Group Key: remote_scan.category\n  ->  Custom Scan (Citus Adaptive)\n        Task Count: 32\n        ->  Task\n              ->  HashAggregate\n                    ->  Hash Join\n                          Hash Cond: (i.product_id = p.product_id)\n                          ->  Seq Scan on order_items_102072 i\n                          ->  Hash\n                                ->  Seq Scan on products_102104 p",
      why: "products is a reference table: every worker has a full copy (products_102104), so each shard joins locally on any column. No rows move between nodes." },
    { l: "Orders joined to payments on order_id", sql: "SELECT count(*) FROM orders o JOIN payments p ON p.order_id = o.order_id\nWHERE o.customer_id = 42;", tasks: 12, c: 1592, s: 1.14,
      plan: "-- default:\nERROR:  the query contains a join that requires repartitioning\nHINT:  Set citus.enable_repartition_joins to on to enable repartitioning\n\n-- with citus.enable_repartition_joins = on:\nAggregate\n  ->  Custom Scan (Citus Adaptive)\n        Task Count: 12\n        Tasks Shown: None, not supported for re-partition queries\n        ->  MapMergeJob\n              Map Task Count: 1\n              Merge Task Count: 12\n        ->  MapMergeJob\n              Map Task Count: 32\n              Merge Task Count: 12",
      why: "payments is distributed by payment_id, so a customer's payments are on every shard. Citus refuses the join by default; allowed, it re-hashes both sides by order_id into 12 temporary buckets on the workers (MapMergeJob) and joins those: 1.6 seconds for 10 orders, against 1.1 ms on one server with an index. Distribute payments by customer_id instead and it becomes a single-shard join." }];
  let rq = 0;
  function renderRq() {
    const Q = RQ[rq];
    $("#rqSql").textContent = Q.sql;
    let strip = "";
    for (let i = 0; i < 32; i++) strip += '<i class="' + (Q.tasks === 1 ? (i === 27 ? "sh-rt" : "") : Q.tasks === 12 ? "sh-on" : "sh-ok") + '"></i>';
    $("#rqStrip").innerHTML = strip;
    $("#rqKpi").innerHTML = kpi("shards asked", Q.tasks === 12 ? "32 + 12 buckets" : Q.tasks === 1 ? "1 of 32" : "32 of 32", "", Q.tasks === 1 ? "sh-ok" : "sh-warn") +
      kpi("Citus, median", ms(Q.c), "", "") + kpi("one PostgreSQL server", ms(Q.s), "", "") +
      kpi("Citus vs one server", Q.c / Q.s >= 1 ? (Q.c / Q.s).toFixed(Q.c / Q.s >= 10 ? 0 : 2) + "\u00d7 slower" : (Q.s / Q.c).toFixed(2) + "\u00d7 faster", "", Q.c / Q.s > 2 ? "sh-bad" : Q.c / Q.s < 1 ? "sh-ok" : "");
    $("#rqPlan").textContent = Q.plan;
    $("#rqWhy").innerHTML = "<b>Why.</b> " + esc(Q.why);
  }

  /* ---------------------------------------------------------------- add a worker while writes keep coming (rb), recorded */
  const RB_TPS = [3672,3272,3397,4185,3883,3755,4128,4042,4247,3733,3418,3882,3940,3860,3315,4062,3919,3493,3192,3949,4399,4262,3750,3849,3040,1406,1835,2333,2775,2068,1920,1684,1365,1858,2356,1340,2006,2018,2698,2206,2638,3313,3455,3475,2553,2269,2745,3029,2872,3462,3482,3419,3096,3323,3173,3435,2621,3215,3644,3250,3349,3692,3704,3568,3530,2729,3322,3291,3271,2395,2981,3035,2817,2809,3519,3688,3600,3475,3083,3213,2970,2911,3308,3462,3503,3454,3055,3576,3567,3917,2950,3383,3349,3831,3832,3835,3598,3908,2980,3149,3336,3411,3439,2804,3347,3661,3387,2979,3642,3439,3855,3058,3642,3454,3389,2933,2996,3421,3823,3525,3359,3333,3733,3333,2780,3306,3342,2965,2946,3402,3596,3117,2949,3234,3702,3643,3603,4127,4193,3675,3918,4331,3961,3367,3272,3470,3797,3566,3162,2792,3194,3642,3244,2845,3691,3581,3187,2856,3164,3369,4209,3775,3749,3402,2582,1824,2097,3428,3590,2991,2825,3073,3058,3161,2899,3188,3734,3418,2972,3067,3542,3454,2934,3595,3372,3654,3417,3752,4147,4138,3567,3507,3506,3986,3656,3687,4060,4039,3856];
  const RB_MAX = [36.8,10.3,11.5,8.5,7.9,11.7,9.3,13.7,6.9,8.7,12.3,10.2,8.8,9.1,8.8,15.2,9.4,11.3,17.6,8.5,9.3,9.7,8.9,12.5,14.3,34.0,25.3,18.3,23.1,21.3,223.0,37.2,124.5,94.0,67.4,177.5,48.8,83.4,76.8,129.2,13.5,13.4,12.3,14.2,28.0,18.5,12.1,12.2,20.1,13.5,18.0,9.6,12.6,10.4,14.6,10.2,14.5,16.4,16.1,27.8,14.4,11.1,8.7,24.8,12.2,15.3,9.1,11.4,14.5,16.6,23.1,12.6,14.6,11.5,10.3,7.7,9.6,11.2,18.5,12.2,11.3,20.8,17.4,15.9,13.1,25.3,11.8,16.7,12.0,12.4,11.6,11.9,12.9,9.8,12.3,9.0,52.9,41.1,30.9,11.8,8.9,10.6,16.7,13.2,11.1,13.4,11.0,12.7,9.8,8.4,8.5,11.7,10.7,9.2,14.3,19.1,11.6,13.7,10.4,11.6,14.7,11.9,9.3,12.6,14.0,9.3,13.8,16.1,13.3,11.9,16.2,35.3,12.9,16.5,9.6,8.7,9.3,62.1,7.6,15.9,16.9,8.7,8.9,13.6,13.3,10.8,15.2,9.6,11.1,14.5,13.8,10.2,9.7,11.9,18.6,10.0,8.5,15.6,14.1,7.1,13.8,12.7,11.3,8.4,14.4,21.9,21.5,14.4,11.8,16.5,11.2,14.0,10.3,19.9,15.0,10.6,8.5,10.7,18.3,11.4,7.7,13.1,12.8,11.2,12.4,9.6,10.1,15.6,5.6,7.0,9.4,9.7,10.2,11.0,9.2,13.2,10.8,7.0,8.8];
  let rbM = 0;
  function renderRb() {
    const svg = $("#rbSvg"); svg.innerHTML = "";
    const W = 680, H = 260, L = 52, R = 14, T = 16, B = 34, data = rbM === 0 ? RB_TPS : RB_MAX, n = data.length;
    const ymax = rbM === 0 ? 4500 : 250, x = (i) => L + i / (n - 1) * (W - L - R), y = (v) => T + (1 - Math.min(v, ymax) / ymax) * (H - T - B);
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot"), hotSoft = css("--hot-soft");
    svg.appendChild(svgEl("rect", { x: x(20), y: T, width: x(40) - x(20), height: H - T - B, fill: hotSoft }));
    const lab = svgEl("text", { x: x(30), y: T + 12, "text-anchor": "middle", fill: ink, "font-size": 11 }); lab.textContent = "rebalance"; svg.appendChild(lab);
    const ticks = rbM === 0 ? [0, 1000, 2000, 3000, 4000] : [0, 50, 100, 150, 200, 250];
    ticks.forEach(t => {
      svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: line, "stroke-width": 1 }));
      const tx = svgEl("text", { x: L - 6, y: y(t) + 4, "text-anchor": "end", fill: muted, "font-size": 11 }); tx.textContent = rbM === 0 ? nf(t) : t + " ms"; svg.appendChild(tx);
    });
    [0, 20, 40, 60, 100, 150, 198].forEach(t => {
      const tx = svgEl("text", { x: x(t), y: H - B + 16, "text-anchor": "middle", fill: muted, "font-size": 11 }); tx.textContent = t + " s"; svg.appendChild(tx);
    });
    let d = ""; data.forEach((v, i) => { d += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); });
    svg.appendChild(svgEl("path", { d, fill: "none", stroke: rbM === 0 ? acc : hot, "stroke-width": 1.6 }));
    const cap = svgEl("text", { x: L, y: H - 4, fill: muted, "font-size": 11 }); cap.textContent = rbM === 0 ? "transactions per second (8 clients)" : "slowest transaction in each second"; svg.appendChild(cap);
    const pre = RB_TPS.slice(0, 20), dur = RB_TPS.slice(25, 40), post = RB_TPS.slice(45);
    const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    $("#rbKpi").innerHTML = kpi("before, seconds 0 to 20", nf(avg(pre)) + " tps", "slowest " + Math.max(...RB_MAX.slice(0, 20)) + " ms", "") +
      kpi("during, seconds 25 to 40", nf(Math.min(...dur)) + " to " + nf(Math.max(...dur)) + " tps", "slowest " + Math.max(...RB_MAX.slice(20, 41)) + " ms", "sh-warn") +
      kpi("after, seconds 45 to 198", nf(avg(post)) + " tps", "same 4 cores, now 4 servers", "") +
      kpi("failed transactions", "0", "of 660,835", "sh-ok");
  }

  /* ---------------------------------------------------------------- one transaction, two shards (tp), recorded */
  const N3 = ["Coordinator", "Worker 1", "Worker 2"];
  const TP = [
    [ { st: [["transaction open", "run"], ["idle", "idle"], ["locks customer 1's row", "run"]], log: "postgres=# BEGIN;\npostgres=*# UPDATE customers SET name = name || ' *' WHERE customer_id = 1;\nUPDATE 1\n\n-- worker 2 log:\nBEGIN TRANSACTION ISOLATION LEVEL READ COMMITTED;SELECT assign_distributed_transaction_id(0, 14, '2026-12-20 14:43:21.111389+00');\nexecute <unnamed>: UPDATE public.customers_102009 customers SET name = (name OPERATOR(pg_catalog.||) ' *'::text) WHERE (customer_id OPERATOR(pg_catalog.=) 1)",
        why: "Customer 1's shard (customers_102009) is on worker 2. The coordinator opens a transaction there and tags it with a distributed transaction id, which Citus uses for distributed deadlock detection." },
      { st: [["transaction open", "run"], ["locks customer 2's row", "run"], ["locks customer 1's row", "run"]], log: "postgres=*# UPDATE customers SET name = name || ' *' WHERE customer_id = 2;\nUPDATE 1\n\n-- worker 1 opens its own local transaction the same way",
        why: "Customer 2 lives on worker 1, so a second local transaction starts there. Each worker knows only its own part." },
      { st: [["sends PREPARE to both", "run"], ["prepared, vote yes", "wait"], ["prepared, vote yes", "wait"]], log: "postgres=*# COMMIT;\n\n-- worker 2 log:\nPREPARE TRANSACTION 'citus_0_1845_14_0'\n-- worker 1 log:\nPREPARE TRANSACTION 'citus_0_1845_14_1'",
        why: "On COMMIT the coordinator starts two-phase commit. Each worker writes its changes durably, keeps its row locks and promises to commit if asked. A prepared transaction survives a restart and shows in pg_prepared_xacts." },
      { st: [["decision recorded", "done"], ["prepared", "wait"], ["prepared", "wait"]], log: "-- coordinator: its local transaction adds one row per worker, then commits locally\nSELECT groupid, gid FROM pg_dist_transaction;\n groupid |        gid\n---------+-------------------\n       2 | citus_0_1845_14_0\n       1 | citus_0_1845_14_1",
        why: "Both voted yes, so the coordinator commits its own transaction, which includes one row per worker in pg_dist_transaction. That local commit is the moment the distributed transaction is committed." },
      { st: [["COMMIT returned", "done"], ["committed, locks released", "done"], ["committed, locks released", "done"]], log: "-- worker 2 log (1 ms after PREPARE):\nCOMMIT PREPARED 'citus_0_1845_14_0'\n-- worker 1 log:\nCOMMIT PREPARED 'citus_0_1845_14_1'\n\npostgres=# COMMIT  -- returns",
        why: "Phase two: the coordinator tells each worker to commit. In the normal case the whole protocol adds a round trip and is over within a few milliseconds. The pg_dist_transaction rows are removed later by the coordinator's recovery check." } ],
    [ { st: [["sends PREPARE to both", "run"], ["prepared", "wait"], ["prepared", "wait"]], log: "postgres=# BEGIN;\npostgres=*# UPDATE customers SET name = 'moved 100 credits' WHERE customer_id = 1;   -- worker 2\nUPDATE 1\npostgres=*# UPDATE customers SET name = 'moved 100 credits' WHERE customer_id = 2;   -- worker 1\nUPDATE 1\npostgres=*# COMMIT;\n                                  (does not return)",
        why: "The same two updates. Both workers prepare. The coordinator was set up so that its own commit waits forever after its commit record is written (synchronous_standby_names = 'nobody'), which freezes the protocol right after the decision, as a crash at that moment would." },
      { st: [["decided, COMMIT hangs", "wait"], ["prepared, in doubt", "wait"], ["prepared, in doubt", "wait"]], log: "-- session B on the coordinator:\nSELECT nodename, result FROM run_command_on_workers('SELECT string_agg(gid, '','') FROM pg_prepared_xacts');\n nodename |      result\n----------+------------------\n sh-w1    | citus_0_596_36_1\n sh-w2    | citus_0_596_36_0\n sh-w3    |\n\nSELECT customer_id, name FROM customers WHERE customer_id IN (1, 2);\n           2 | customer 2\n           1 | customer 1\n\nSET statement_timeout = '3s';\nUPDATE customers SET name = 'someone else' WHERE customer_id = 1;\nERROR:  canceling statement due to statement timeout",
        why: "The workers are in doubt: they promised to commit and must wait for the coordinator's word. Readers see the old values; a writer to the same row waits on the prepared transaction's lock. In a separate run, an UPDATE with lock_timeout = '3s' set on the coordinator was still waiting after 60 seconds (wait event Lock / transactionid on the worker): the wait is on the worker, and Citus doesn't pass SET commands on by default (citus.propagate_set_commands = none). statement_timeout works because the coordinator itself gives up and cancels the remote query." },
      { st: [["crashed, restarting", "err"], ["prepared, in doubt", "wait"], ["prepared, in doubt", "wait"]], log: "$ echo \"SELECT pid FROM pg_stat_activity WHERE wait_event = 'SyncRep'\" \\\n    | docker exec -i sh-coord psql -U postgres -At | xargs docker exec sh-coord kill -9\n\n-- workers right after: count(*) FROM pg_prepared_xacts\n sh-w1    | 1\n sh-w2    | 1\n\n-- session A:\nserver closed the connection unexpectedly\n        This probably means the server terminated abnormally\n        before or while processing the request.\nThe connection to the server was lost. Attempting reset: Failed.\n\n-- coordinator log (same test, earlier run):\nLOG:  database system was not properly shut down; automatic recovery in progress\nLOG:  database system is ready to accept connections",
        why: "A SIGKILL'ed backend makes PostgreSQL restart all its processes and replay WAL, which took milliseconds here. The coordinator's commit record was already on disk, so after recovery its transaction is committed; the workers know nothing and still hold their prepared transactions and locks. The client never learned the outcome." },
      { st: [["recovery finished the job", "done"], ["committed", "done"], ["committed", "done"]], log: "-- 5 s later:\nSELECT customer_id, name FROM customers WHERE customer_id IN (1, 2);\n           1 | moved 100 credits\n           2 | moved 100 credits\nSELECT nodename, result FROM run_command_on_workers('SELECT count(*) FROM pg_prepared_xacts');\n sh-w1    | 0\n sh-w2    | 0\n\n-- worker 1's statement log in an earlier run of the same test, 2.6 s after the restart:\nCOMMIT PREPARED 'citus_0_83_1_1'",
        why: "The coordinator's maintenance daemon found both gids in pg_dist_transaction, so the decision was commit, and sent COMMIT PREPARED. Had the coordinator crashed before its local commit, there would be no rows, and recovery would roll the workers back. If the coordinator never comes back (disk lost, no replica), the workers wait indefinitely: the coordinator needs high availability of its own." } ],
    [ { st: [["transaction open", "run"], ["locks customer 2's row", "run"], ["Worker 3 stopped", "err"]], log: "$ docker stop w3\npostgres=# BEGIN;\npostgres=*# UPDATE customers SET name = 'atomic?' WHERE customer_id = 2;\nUPDATE 1",
        why: "Customer 2 is on worker 1, which is up. Customer 3's shard is on worker 3, which was stopped for this test." },
      { st: [["statement failed", "err"], ["rolls back", "idle"], ["down", "err"]], log: "postgres=*# UPDATE customers SET name = 'atomic?' WHERE customer_id = 3;\nERROR:  connection to the remote node postgres@w3:5432 failed with the following error:\n        could not translate host name \"w3\" to address: Name or service not known\npostgres=!# COMMIT;\nROLLBACK",
        why: "The statement that needs worker 3 fails, the whole transaction is aborted, and COMMIT turns into ROLLBACK. Atomicity holds: nothing was prepared yet, so worker 1 simply rolls back." },
      { st: [["only some queries work", "err"], ["serves its shards", "done"], ["down", "err"]], log: "SELECT customer_id, name FROM customers WHERE customer_id = 2;\n-- the old name: the first UPDATE was rolled back\n\nSELECT count(*) FROM orders WHERE order_id = 5;\nERROR:  connection to the remote node postgres@w3:5432 failed ...",
        why: "Single-shard queries for customers on live workers still work; any query that needs a shard on the dead worker fails, including every scatter query. A sharded database is as available as its least available shard, so each worker needs replicas and failover of its own." } ]];
  const TPN = [N3, N3, ["Coordinator", "Worker 1", "Worker 3"]];
  let tpS = 0, tpStep = 0;
  function renderTp() {
    const S = TP[tpS], st = S[tpStep];
    $("#tpStep").textContent = "Step " + (tpStep + 1) + " of " + S.length;
    $("#tpPrev").disabled = tpStep === 0; $("#tpNext").disabled = tpStep === S.length - 1;
    $("#tpNodes").innerHTML = st.st.map((s, i) => '<div class="sh-s sh-' + s[1] + '"><span class="sh-who">' + TPN[tpS][i] + '</span><span class="sh-st">' + esc(s[0]) + "</span></div>").join("");
    $("#tpLog").textContent = st.log;
    $("#tpWhy").innerHTML = "<b>Why.</b> " + esc(st.why);
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["Partitioning vs sharding vs replication?", "Partitioning splits a table into pieces on one server; sharding splits it across servers; replication keeps full copies on several servers. Only sharding adds write capacity and storage."],
    ["What should you try before sharding?", "A bigger server, read replicas, a cache, fixing slow queries, partitioning, archiving cold data. Shard when writes, data or working set outgrow the biggest server you'd run."],
    ["What makes a good shard key?", "Most hot queries carry it, related rows share it, high cardinality, no heavy skew, and (with range sharding) not monotonic."],
    ["What is a colocated table?", "A table distributed by the same key and the same shard boundaries as another, so rows that join live on the same node: orders and order_items by customer_id."],
    ["What is a reference table?", "A small table copied to every node (products, countries), so any shard can join it locally. Writes go to every node."],
    ["Why is customer_id in the primary key of orders and order_items?", "Unique keys must include the shard key, and having it in every table colocates a customer's rows so joins stay on one shard."],
    ["What is a hot shard? Three causes.", "A shard with far more data or traffic than the rest. A whale tenant, a monotonic key with range sharding, or one hot row."],
    ["How big was the whale's shard in this lesson?", "One customer with 600,000 orders made its shard 78 MB against about 9 MB for the other 31. Hashing can't split one key."],
    ["Range vs hash vs directory routing?", "Range keeps neighbours together but hot-spots sequential keys; hash spreads evenly but loses range scans; a directory places any key anywhere but is one more service to keep up."],
    ["What happens with hash mod N when N goes from 4 to 5?", "About 80% of keys change node (79.9% of 100,000 in the widget). The ideal is 1/(N+1) = 20%."],
    ["What do virtual nodes fix in consistent hashing?", "Uneven arcs: with 1 point per node the biggest of 5 nodes held 1.89 times the average; with 256 points, 1.06."],
    ["Why do Citus and Redis Cluster use many fixed shards or slots?", "A key never changes shard; adding a node only moves whole shards (Citus 32 per table by default, Redis 16,384 slots)."],
    ["Single-shard vs scatter lookup in this lesson's cluster?", "By customer_id: 1 shard, 1.02 ms, about 8,500 per second. By order_id: 32 shards, 3.87 ms, 380 to 650 per second."],
    ["What does Citus do with a join on a non-shard-key column?", "Refuses it by default (requires repartitioning); with citus.enable_repartition_joins = on it re-hashes rows between workers: 1.6 s vs 1.1 ms on one server."],
    ["What are the two phases of 2PC?", "Prepare: each participant makes its part durable, keeps locks and votes. Commit: after the coordinator records the decision, it sends COMMIT PREPARED (or ROLLBACK PREPARED)."],
    ["What does an in-doubt prepared transaction do?", "Holds its row locks and blocks writers until the coordinator decides. Citus recovers it from pg_dist_transaction at start-up and every citus.recover_2pc_interval (1 min)."],
    ["Does 2PC give a consistent snapshot across shards?", "No. It makes the commit atomic; a concurrent read can see one shard's new value and another's old one."],
    ["What are the steps of an online shard move?", "Copy a snapshot, stream changes until caught up, verify, block writes briefly to cut over, clean up the source."],
    ["What did adding a worker cost in this lesson?", "10 shard-group moves in 20 s under writes, throughput down to 1,340 to 2,800 tps for about 15 s, slowest transaction 223 ms, 0 failed."]];

  const QS = [
    { id: "sh-q1", type: "single", diff: 1, stem: "<p>A service's database is at 85% CPU, almost all of it from read queries on product pages. Writes are 2% of the load and the data is 300 GB. What should come first?</p>",
      options: [["Shard by product_id across four servers", "Sharding adds write capacity and storage, which this system doesn't need, and costs every query that lacks product_id."],
                ["Partition the products table by category", "Partitioning splits a table on the same server; it adds no CPU."],
                ["Read replicas and a cache for the hot products", "Correct. The bottleneck is reads: replicas multiply read capacity and a cache absorbs hot keys, without changing the data model."],
                ["Move to a database with automatic sharding", "Same problem as sharding, plus a migration. The load is reads on a 300 GB data set that fits one server."]], correct: [2],
      explain: "<p>Name the bottleneck first. Reads scale with replicas and caches; only write rate, data size or working set beyond one server call for sharding.</p>" },
    { id: "sh-q2", type: "single", diff: 2, stem: "<p>A SaaS app shards its <code>invoices</code> table. Most queries are \"invoices of tenant X\" and \"invoice Y of tenant X\". Tenants range from 10 to 2 million invoices. Which shard key?</p>",
      options: [["tenant_id, with a plan to isolate the largest tenants", "Correct. Every hot query carries tenant_id, a tenant's rows join and change together on one shard, and the few whales get shards (or nodes) of their own."],
                ["invoice_id, because it spreads rows evenly", "Even spread, but every \"invoices of tenant X\" query becomes a scatter to all shards."],
                ["created_at, so recent invoices are together", "All new invoices would go to one shard, and tenant queries would scatter."],
                ["The tenant's country", "A handful of values caps the useful shards at that number, and one country would hold most of the data."]], correct: [0],
      explain: "<p>Pick the key from the queries, then handle skew. In this lesson's data, customer_id made one shard 8 times the average because of one customer, and isolating that customer took 1.1 seconds.</p>" },
    { id: "sh-q3", type: "numeric", diff: 2, stem: "<p>A cache cluster routes keys with <code>hash(key) mod N</code>. It grows from 9 to 10 nodes. Roughly what percentage of keys now map to a different node? (A key keeps its node only if its hash gives the same remainder modulo 9 and modulo 10.)</p>",
      answer: 90, tol: 3, unit: "%",
      mistakes: { "10": "That is the ideal with consistent hashing, 1/(N+1). mod N moves far more.", "11": "1/9 is close to the ideal for consistent hashing, not mod N." },
      explain: "<p>Keys keep their node only when <code>h mod 9 = h mod 10</code>, which happens for 9 of every 90 consecutive hash values, so about 90% move. In general about N/(N+1) of keys move, against the ideal 1/(N+1). The widget showed 79.9% for 4 to 5 nodes and 88.9% for 8 to 9.</p>" },
    { id: "sh-q4", type: "single", diff: 2, stem: "<p>In a Citus cluster distributed by <code>customer_id</code> (32 shards), which query runs on exactly one shard?</p>",
      options: [["<code>SELECT * FROM orders WHERE order_id = 123456</code>, with an index on order_id", "The index helps each shard, but any shard could hold the order: 32 tasks."],
                ["<code>SELECT status, count(*) FROM orders GROUP BY status</code>", "Reads every row: 32 tasks plus a final aggregate on the coordinator."],
                ["<code>SELECT * FROM orders ORDER BY created_at DESC LIMIT 10</code>", "Each shard returns its top 10, and the coordinator merges: 32 tasks."],
                ["A join of orders and order_items on (customer_id, order_id) <code>WHERE customer_id = 42</code>", "Correct. The tables are colocated, so the join runs on the one worker that holds customer 42's shard (Task Count: 1)."]], correct: [3],
      explain: "<p>Only a fixed shard key routes to one shard. Joins stay there when the tables are colocated or the other table is a reference table.</p>" },
    { id: "sh-q5", type: "single", diff: 3, stem: "<p>During a cross-shard transaction in Citus, the coordinator crashes after both workers have prepared and after it recorded the commit in <code>pg_dist_transaction</code>. What happens?</p>",
      options: [["Both workers roll back automatically after a timeout", "Prepared transactions have no timeout; they wait for a decision."],
                ["The workers keep their prepared transactions and locks until the coordinator is back; then its recovery commits both", "Correct. Recorded: the prepared transactions stayed on both workers through the crash, and the coordinator committed them within seconds of restarting."],
                ["Each worker commits on its own, since both voted yes", "A participant that has prepared may not decide alone; it doesn't know whether the other voted yes."],
                ["The coordinator replays the client's statements after restart", "It never replays statements; it resolves the prepared transactions from its own record."]], correct: [1],
      explain: "<p>The local commit of the record is the commit point. With the record, recovery commits; without it, recovery rolls back. Until then, rows touched by the transaction are locked.</p>" },
    { id: "sh-q6", type: "single", diff: 3, stem: "<p>While a Citus transaction is in doubt, you run <code>SET lock_timeout = '3s'; UPDATE customers ... WHERE customer_id = 1;</code> on the coordinator for a row it touched. What did this lesson record?</p>",
      options: [["The update failed after 3 seconds with a lock timeout", "That is what one PostgreSQL server would do, but the lock wait happens on the worker."],
                ["The update succeeded immediately, because the prepared transaction released its locks", "Prepared transactions keep their locks until COMMIT PREPARED or ROLLBACK PREPARED."],
                ["The update was still waiting after 60 seconds; statement_timeout on the coordinator did cancel it after 3", "Correct. Citus doesn't propagate SET commands by default (citus.propagate_set_commands = none), so the worker had no lock_timeout; statement_timeout is enforced by the coordinator, which cancels the remote query."],
                ["Citus detected a distributed deadlock and cancelled one side", "There is no cycle: one transaction simply waits for another that is waiting for the coordinator."]], correct: [2],
      explain: "<p>Settings and timeouts that act inside the executing server may not cross the router. Check where a wait actually happens before relying on a timeout.</p>" },
    { id: "sh-q7", type: "multi", diff: 2, stem: "<p>Which of these does a sharded database (distributed by <code>customer_id</code>) make harder? Select all that apply.</p>",
      options: [["A unique constraint on <code>email</code> across all customers", "Correct. Unique keys must include the shard key: Citus refused the constraint."],
                ["Loading one customer's orders with their items", "Colocated tables keep this on one shard."],
                ["A transaction that moves credit from one customer to another", "Correct. The customers may be on different nodes, so it becomes a two-phase commit."],
                ["A report that reads every order", "Correct, in part: it scatters to every shard. It runs in parallel, but needs every shard to be up, and it sees no single snapshot across shards."]], correct: [0, 2, 3],
      explain: "<p>Anything that spans keys spans shards: global uniqueness, transactions between entities, and reports. Anything scoped to one key stays simple.</p>" },
    { id: "sh-q8", type: "single", diff: 2, stem: "<p>You add a third worker to a Citus cluster with 32 shards per table and run the rebalancer. What moves?</p>",
      options: [["Every row is re-hashed with the new node count", "That would be mod N routing. Citus's hash ranges per shard don't change."],
                ["Whole shards, in colocated groups, chosen to even out size", "Correct. Recorded: 10 moves of shard groups (customers, orders, items and payments together) in 20 seconds; no key changed shard."],
                ["Only new rows go to the new worker", "The rebalancer moves existing shards; new rows go wherever their shard lives."],
                ["Nothing until you split shards", "Splitting is needed only when you want more shards; with 32 shards for 2 workers, moves are enough."]], correct: [1],
      explain: "<p>Many logical shards per node make growth a matter of moving shards, not rows. The limit is the shard count itself.</p>" },
    { id: "sh-q9", type: "single", diff: 3, stem: "<p>The first <code>citus_rebalance_start()</code> in this lesson failed. What was the error, and why?</p>",
      options: [["<code>logical decoding requires \"wal_level\" &gt;= \"logical\"</code>: shard moves copy and stream with logical replication", "Correct. The default wal_level is replica; every node needed wal_level = logical and a restart."],
                ["Out of disk space on the new worker", "Possible in production, but not what happened here."],
                ["The tables have no primary key", "They had one (and a replica identity is needed for logical moves of tables that take updates), but this wasn't the error."],
                ["Rebalancing isn't allowed while writes run", "Writes ran throughout the successful rebalance, with no failed transactions."]], correct: [0],
      explain: "<p>Online moves stream changes with logical replication, so the nodes must produce logical WAL. Check prerequisites before the day you need a new node.</p>" },
    { id: "sh-q10", type: "single", diff: 2, stem: "<p>Range sharding by <code>created_at</code> month, for an orders table that only receives new orders. Where do today's inserts go?</p>",
      options: [["Evenly to all shards", "That is what hashing does. Ranges keep neighbours together."],
                ["To the shards of the busiest customers", "Customers don't decide placement with this key."],
                ["To a random shard, chosen by the router", "Range routing is deterministic: each key belongs to one range."],
                ["All to the current month's shard", "Correct. A monotonic key with range sharding puts 100% of new writes on one node while the others hold only old data."]], correct: [3],
      explain: "<p>Time is a good partition key inside a shard (lesson IV.3) and a poor shard key for a write-heavy table. Hash it, or shard by something else.</p>" }];

  const OES = [
    { id: "sh-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "How would you shard this orders table, and what breaks?",
      model: "<p><b>Middle:</b> first check we need to: if the load is reads, replicas and a cache come first. If writes or data outgrow one server, shard by <code>customer_id</code>, because most queries are per customer. Put <code>customer_id</code> into <code>order_items</code> and <code>payments</code> too, so they live on the same shard, and make small tables like products reference tables. Queries without <code>customer_id</code> go to every shard.</p><p><b>Senior:</b> I'd list the hot queries and check how many carry the key; for an orders system nearly all do (history, order detail with customer in the URL, checkout). I'd use many logical shards (Citus's 32, or more) so adding nodes only moves shards. What breaks: lookups by order id alone become scatter queries, which in my test cost 3.87 ms instead of 1 ms and cut throughput from 8,500 to under 700 per second, so I'd encode the customer in the order id or keep a lookup table; joins on other keys need repartitioning (1.6 s vs 1 ms); unique constraints must include <code>customer_id</code>; transactions across two customers become two-phase commits with in-doubt states; reports scatter and see no single snapshot. Skew: big customers make hot shards (one customer made a shard 8 times the average), so plan to isolate whales. Each shard needs its own replicas, because any scatter query fails if one shard is down.</p>",
      must: ["check whether sharding is needed", "shard by the key most queries carry (customer)", "colocate related tables, reference tables for small ones"],
      nice: ["list what becomes scatter: lookups by order id, reports"],
      senior: ["unique keys, cross-shard 2PC, skew and whale isolation, many logical shards, per-shard HA, numbers"],
      flags: ["shards by order_id \"for even distribution\" without looking at queries", "no mention of what breaks"],
      follow: ["How do you look up an order by id alone?", "A customer becomes 30% of the data: what now?", "How do you add a node next year?"] },
    { id: "sh-oe2", code: "C", label: "Comparison", diff: 1, prompt: "Partitioning, sharding and replication: what is the difference, and when do you use each?",
      model: "<p><b>Middle:</b> partitioning splits a table into pieces on one server, for retention and manageability. Sharding splits data across servers, to get more write capacity and storage than one server has. Replication copies all data to several servers, for read scaling and failover.</p><p><b>Senior:</b> They solve different bottlenecks and combine. Partitioning (lesson IV.3) gives fast retention by dropping partitions and smaller indexes, but adds no CPU, disk or WAL capacity. Replication adds read capacity and availability, not write capacity, and replicas lag. Sharding is the only one that scales writes and storage, and it's the one that changes the application: queries need the shard key, unique keys must include it, cross-shard transactions need two-phase commit. A real large system uses all three: each shard is a primary with replicas, and inside a shard the big table is partitioned by time.</p>",
      must: ["one server vs many servers vs copies", "what each scales"],
      nice: ["they combine: replicated shards with partitioned tables"],
      senior: ["costs of sharding for the application; replicas lag; partitioning adds no capacity"],
      flags: ["\"they're the same thing\"", "\"replicas add write capacity\""],
      follow: ["Which one helps a write-heavy table?", "Why not shard by time?"] },
    { id: "sh-oe3", code: "W", label: "Why / mechanism", diff: 2, prompt: "What is consistent hashing, and why would you use it?",
      model: "<p><b>Middle:</b> with <code>hash mod N</code>, adding a node changes the node of most keys. Consistent hashing puts nodes and keys on a ring; a key belongs to the next node clockwise. Adding a node only moves the keys between it and its neighbour, about 1/(N+1) of them.</p><p><b>Senior:</b> going from 4 to 5 nodes, mod N moved 80% of 100,000 keys; consistent hashing moved close to the ideal 20%. With one point per node the arcs are uneven (the biggest of 5 nodes held 1.9 times the average), so each node gets many virtual points; with 256 the biggest was 1.06 times. Virtual nodes also spread the moved keys over all old nodes instead of one neighbour. Databases often take a simpler route: a fixed, large number of logical shards (Citus's 32, Redis Cluster's 16,384 slots), hashed once, with whole shards moved between nodes. Keys never change shard; the limit is that you need to split shards to go beyond their count.</p>",
      must: ["mod N moves most keys", "ring, next node clockwise, ~1/(N+1) move"],
      nice: ["virtual nodes for balance"],
      senior: ["fixed logical shards as the database alternative, numbers"],
      flags: ["\"consistent hashing means no data moves\""],
      follow: ["How many virtual nodes, and what do they cost?", "How do Cassandra or Redis Cluster do it?"] },
    { id: "sh-oe4", code: "D", label: "Design / debugging", diff: 3, prompt: "How do you add capacity to a sharded database without downtime?",
      model: "<p><b>Middle:</b> add a node and move some shards to it. Copy the shard's data while it keeps serving traffic, keep it in sync, then switch the router to the new location.</p><p><b>Senior:</b> If you have many logical shards per node, adding capacity is only moves; otherwise you split shards, which is heavier. Each move: snapshot copy, stream changes (logical replication in Citus, VReplication in Vitess) until lag is seconds, verify (VDiff), cut over with a short write block for that shard, keep the source until you're sure (Vitess keeps reverse replication for ReverseTraffic). Prerequisites bite: Citus needs wal_level = logical on every node, and my first rebalance failed without it. In my test, adding a worker meant 10 shard-group moves in 20 seconds under a write load: throughput dipped to 1,340 to 2,800 tps for about 15 seconds, the slowest transaction hit 223 ms, nothing failed. I'd run it off-peak, throttle it, and watch replication lag at cut-over, because the write pause is as long as the lag. Without a tool: dual writes or change capture, backfill, verify, move reads, move writes behind a flag.</p>",
      must: ["copy, catch up, cut over", "move shards rather than re-hash rows"],
      nice: ["verify before switching; keep a way back"],
      senior: ["prerequisites (wal_level), recorded impact, cut-over pause depends on lag, splitting vs moving"],
      flags: ["\"take a maintenance window and dump/restore\" for a big system", "doubling with mod N"],
      follow: ["What if one tenant is bigger than a shard?", "How do you reshard in the application without a tool?"] },
    { id: "sh-oe5", code: "W", label: "Why / mechanism", diff: 3, prompt: "How do transactions across shards work, and what can go wrong?",
      model: "<p><b>Middle:</b> with two-phase commit. The coordinator asks every shard to prepare; if all say yes, it commits on all of them, otherwise it rolls back on all.</p><p><b>Senior:</b> Prepare makes each participant's changes durable and keeps its locks; the coordinator then records the decision durably (in Citus a row per worker in pg_dist_transaction, committed locally), and only then sends COMMIT PREPARED. The danger is the in-doubt window: if the coordinator dies after prepare, participants hold locks and can't decide alone. I reproduced it on Citus: both workers kept prepared transactions through a coordinator crash, writers to those rows blocked (lock_timeout set on the coordinator didn't reach the workers; statement_timeout did cancel), and the coordinator's recovery committed both within seconds of restarting. So the coordinator needs HA, and monitoring should alert on old rows in pg_prepared_xacts. 2PC makes the commit atomic but gives no global snapshot: a report can see half of a transfer. And not every system uses it: Vitess's default multi-shard mode is best effort. The best design avoids cross-shard transactions on the hot path by choosing the key, and uses sagas or an outbox for the rest.</p>",
      must: ["prepare, decide, commit", "all or nothing across shards"],
      nice: ["coordinator failure leaves participants in doubt, holding locks"],
      senior: ["recovery from the decision record, no global snapshot, timeouts across the router, design to avoid; sagas"],
      flags: ["\"each shard commits on its own, it's fine\"", "\"2PC gives serializable reads across shards\""],
      follow: ["What does a prepared transaction do to VACUUM?", "When would you use a saga instead?"] }];

  const WRONG = [
    ["We'll shard as soon as the database is slow.", "Name the bottleneck first. Reads scale with replicas and caches; a missing index is cheaper than a cluster. Sharding is for writes, data size or working set beyond one server."],
    ["Shard by order_id, it spreads perfectly.", "It did spread perfectly (1.01 times the average), and turned every per-customer query into a 32-shard scatter."],
    ["Hashing the key prevents hot shards.", "Hashing spreads distinct keys; one customer's 600,000 orders still made one shard 8 times the average."],
    ["Use hash mod N, it's simple.", "Going from 4 to 5 nodes moved 80% of keys. Use many fixed logical shards or consistent hashing."],
    ["Consistent hashing means no data moves when you add a node.", "About 1/(N+1) of the keys still move, and with few virtual nodes the load is badly uneven (1.9 times the average)."],
    ["The router makes cross-shard queries transparent.", "Transparent, not free: a lookup by order_id took 3.87 ms instead of 0.20 ms and throughput fell from 8,500 to under 700 per second."],
    ["We can keep the unique constraint on email.", "Not unless it includes the shard key; Citus refused it. Scope it per tenant or use a lookup table."],
    ["Two-phase commit makes cross-shard transactions just like local ones.", "Atomic commit only: in-doubt participants hold locks when the coordinator dies, and there's no global snapshot for readers."],
    ["Adding a node means downtime to move the data.", "10 shard-group moves under writes took 20 seconds with zero failed transactions; only the brief cut-over blocks writes to the moving shard."]];

  Course.lesson({
    id: "m04-l04", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      $("#ndC").innerHTML = ND.map((t, i) => '<label><input type="checkbox" id="ndC' + i + '"' + (i === 0 ? " checked" : "") + "><span>" + esc(t) + "</span></label>").join("");
      ND.forEach((t, i) => $("#ndC" + i).addEventListener("change", renderNd));
      renderNd();
      $("#skK").innerHTML = SK.map((s, i) => '<button type="button" data-v="' + i + '">' + esc(s.k) + "</button>").join("");
      segInit("skK", sk, v => { sk = v; renderSk(); });
      renderSk();
      segInit("chM", chM, v => { chM = v; renderCh(); });
      segInit("chV", chV, v => { chV = v; renderCh(); });
      segInit("chS", chS, v => { chS = v; renderCh(); });
      $("#chN").addEventListener("input", renderCh);
      renderCh();
      $("#rqQ").innerHTML = RQ.map((q, i) => '<option value="' + i + '">' + esc(q.l) + "</option>").join("");
      $("#rqQ").addEventListener("change", e => { rq = +e.target.value; renderRq(); });
      renderRq();
      segInit("tpS", tpS, v => { tpS = v; tpStep = 0; renderTp(); });
      $("#tpPrev").addEventListener("click", () => { if (tpStep > 0) { tpStep--; renderTp(); } });
      $("#tpNext").addEventListener("click", () => { if (tpStep < TP[tpS].length - 1) { tpStep++; renderTp(); } });
      renderTp();
      segInit("rbM", rbM, v => { rbM = v; renderRb(); });
      renderRb();
      Course.onTheme(() => renderRb());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
