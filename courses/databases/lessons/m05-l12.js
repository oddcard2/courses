/* Lesson V.12 (m05-l12): Query-first modeling and DynamoDB comparison.
 * Widgets: five primary keys (qk), one growing partition (bp), a hot room on six nodes (hp), bucket calculator (bs, computed),
 * query cost on six nodes (ap), batches (bt), single-table access patterns on DynamoDB Local (st), capacity calculator (cu, computed).
 * Recorded on 2026-12-22 with Apache Cassandra 5.0.9 (docker cassandra:5.0.9) and DynamoDB Local 3.3.2 on one 4 vCPU VM with 16 GB;
 * clients Python 3.13 with cassandra-driver 3.30.1 and boto3. */
(function () {
  const { $, escapeHTML } = Course.util;
  /* like Course.util.segInit, but passes the button's data-v as a string (the engine converts it to a number) */
  function segInit(id, initial, onChange) {
    const seg = document.getElementById(id), btns = Array.from(seg.querySelectorAll("button"));
    const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
    btns.forEach(b => b.addEventListener("click", () => { set(b.dataset.v); onChange(b.dataset.v); }));
    set(initial); return set;
  }
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const ms = (v) => v >= 100 ? nf(v) : f1(v);
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, p, num, cls, numSub) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><span class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</span><span class="ap-bar"><i style="width:' + Math.max(0.8, Math.min(100, p)).toFixed(1) + '%"></i></span><span class="ap-num">' + num + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</span></div>";
  }
  const rng = (a, b, fmt) => { const lo = Math.min(a, b), hi = Math.max(a, b); return fmt(lo) === fmt(hi) ? fmt(lo) : fmt(lo) + "&ndash;" + fmt(hi); };
  const logp = (v, max) => Math.log10(1 + v) / Math.log10(1 + max) * 100;
  const mb = (b) => b >= 1e9 ? f1(b / 1e9) + " GB" : b >= 1e6 ? f1(b / 1e6) + " MB" : b >= 1e3 ? f1(b / 1e3) + " KB" : nf(b) + " B";

  /* ---------- five primary keys, five queries (qk) ---------- */
  const FILT = "Cannot execute this query as it might involve data filtering and thus may have unpredictable performance. If you want to execute this query despite the performance unpredictability, use ALLOW FILTERING";
  /* per design: [query label, CQL, status, rows, ms run1, ms run2, rows read, note]; status: ok | filter (works only with ALLOW FILTERING) | err */
  const QK = {
    d1: [["Newest 50 in a room", "WHERE room_id = 'room-7' LIMIT 50 ALLOW FILTERING", "filter", 50, 19.65, 11.14, 5807, "Refused without ALLOW FILTERING. With it: 50 rows from 23 Nov to 22 Dec in no order, not the newest (the newest is 11:36:59; the newest returned is 07:47:42). Adding ORDER BY fails: \"ORDER BY is only supported when the partition key is restricted by an EQ or an IN.\""],
         ["Messages in a room in one hour", "WHERE room_id = 'room-7' AND message_id > … AND message_id < … ALLOW FILTERING", "filter", 1, 159.46, 151.37, 100000, "Read every row in the table to return one."],
         ["One message by id", "WHERE message_id = 4b5b580a-…", "ok", 1, 1.94, 1.66, 1, "The one query this key was built for."],
         ["A user's newest 50", "WHERE user_id = 'u42' LIMIT 50 ALLOW FILTERING", "filter", 50, 99.97, 100.05, 50462, "Half the table read to find 50 of u42's roughly 100 messages, in no order."],
         ["Today's count in a room", "WHERE room_id = 'room-7' AND … ALLOW FILTERING", "filter", null, null, null, null, "Same shape as the room queries above: a scan of the whole table."]],
    d2: [["Newest 50 in a room", "WHERE room_id = 'room-7' ORDER BY message_id DESC LIMIT 50", "ok", 50, 2.96, 2.22, 50, "Works: the partition is read backwards. Newest first, 11:36:59 down to 21 Dec 06:54:50."],
         ["Messages in a room in one hour", "WHERE room_id = 'room-7' AND message_id > … AND message_id < …", "ok", 1, 2.05, 1.85, 1, "A clustering range inside one partition."],
         ["One message by id", "WHERE message_id = 4b5b580a-… ALLOW FILTERING", "filter", 1, 12.7, 10.45, 1, "Refused without ALLOW FILTERING; with it, every partition is scanned (the trace counts only the matching row, so look at the time)."],
         ["A user's newest 50", "WHERE user_id = 'u42' LIMIT 50 ALLOW FILTERING", "filter", null, null, null, null, "Same as the DESC table: a scan (about 30 ms, 45,336 rows read)."],
         ["Today's count in a room", "WHERE room_id = 'room-7' AND message_id >= minTimeuuid(today)", "ok", 1, null, null, null, "A clustering range: one partition."]],
    d3: [["Newest 50 in a room", "WHERE room_id = 'room-7' LIMIT 50", "ok", 50, 3.09, 2.03, 50, "Stored newest first, so no ORDER BY is needed. Same 50 rows as the ASC table."],
         ["Messages in a room in one hour", "WHERE room_id = 'room-7' AND message_id > … AND message_id < …", "ok", 1, 2.58, 1.77, 1, "A clustering range inside one partition."],
         ["One message by id", "WHERE message_id = 4b5b580a-… ALLOW FILTERING", "filter", null, null, null, null, "Refused without ALLOW FILTERING, a scan with it (like the ASC table)."],
         ["A user's newest 50", "WHERE user_id = 'u42' LIMIT 50 ALLOW FILTERING", "filter", 50, 32.77, 29.94, 45336, "45,336 rows read for 50, in partition order, not newest first."],
         ["Today's count in a room", "SELECT count(*) … WHERE room_id = 'room-7' AND message_id >= minTimeuuid('2026-12-22')", "ok", 1, 2.01, 2.0, 24, "24 messages today, read from one partition."]],
    d4: [["Newest 50 in a room", "WHERE room_id = 'room-7' AND day = '2026-12-22' LIMIT 50, then day = '2026-12-21'", "ok", 24, 2.79, 2.09, 24, "Today's bucket has 24 rows, so the page needs a second read: 39 rows in yesterday's (1.98 to 2.75 ms). Leaving out the day is refused: the whole partition key is required."],
         ["Messages in a room in one hour", "WHERE room_id = 'room-7' AND day = '2026-12-20' AND message_id > … AND message_id < …", "ok", 1, 2.05, 1.86, 1, "The day comes from the time range."],
         ["One message by id", "WHERE message_id = 4b5b580a-… ALLOW FILTERING", "filter", 1, 18.05, 16.67, 1, "A scan of 3,100 small partitions, slower than of 100 big ones."],
         ["A user's newest 50", "WHERE user_id = 'u42' … ALLOW FILTERING", "filter", null, null, null, null, "A scan, like every design without user_id in the key."],
         ["Today's count in a room", "SELECT count(*) … WHERE room_id = 'room-7' AND day = '2026-12-22'", "ok", 1, 2.37, 1.96, 24, "Exactly one partition."]],
    d5: [["Newest 50 in a room", "WHERE room_id = 'room-7' LIMIT 50", "filter", null, null, null, null, "Refused: \"" + FILT + "\"."],
         ["Messages in a room in one hour", "WHERE room_id = … ALLOW FILTERING", "filter", null, null, null, null, "A scan: room isn't part of this key."],
         ["One message by id", "WHERE message_id = … ALLOW FILTERING", "filter", null, null, null, null, "A scan."],
         ["A user's newest 50", "WHERE user_id = 'u42' LIMIT 50", "ok", 50, 2.26, 2.05, 50, "Newest first, 22 Dec 11:31:01 down to 11 Dec: the query this table exists for."],
         ["Today's count in a room", "", "filter", null, null, null, null, "A scan."]]
  };
  let qkD = "d3";
  function renderQk() {
    const L = QK[qkD]; const max = 160;
    $("#qkRows").innerHTML = L.map(q => {
      const t = q[4] != null ? rng(q[4], q[5], ms) + " ms" : (q[2] === "ok" ? "one partition" : "scan");
      const cls = q[2] === "ok" ? "tc-good" : "tc-badrow";
      const sub = '<span class="ap-sub">' + (q[2] === "ok" ? '<span class="tc-tag tc-y">key</span> ' : '<span class="tc-tag tc-n">needs ALLOW FILTERING</span> ') + (q[1] ? "<code>" + esc(q[1]) + "</code>" : "") + "</span>" +
        '<span class="ap-sub">' + esc(q[7]) + "</span>";
      return row(q[0], sub, q[4] != null ? logp(Math.max(q[4], q[5]), max) : (q[2] === "ok" ? 4 : 60), t, cls + " qf-wide", q[6] != null ? nf(q[6]) + (q[6] === 1 ? " row read" : " rows read") : "");
    }).join("");
    const ok = L.filter(q => q[2] === "ok").length;
    $("#qkOut").innerHTML = "<b>" + ok + " of 5</b> queries name this table's partition key. Bars use a log scale up to 160 ms.";
  }

  /* ---------- one growing partition (bp) ---------- */
  const BP = {
    parts: [["10,000 rows", 10000], ["100,000 rows", 100000], ["1 million rows", 1000000], ["10 million rows", 10000000]],
    head: [[[26.06, 4.64], [8.36, 4.71], [5.34, 3.96], [3.72, 3.69]], [[2.98, 1.79], [1.64, 1.62], [1.58, 1.55], [1.99, 1.8]]],
    oldest: [[[16.79, 4.32], [3.92, 3.62], [4.93, 3.92], [4.45, 3.5]], [[4.7, 2.4], [3.88, 2.16], [2.29, 2.05], [1.94, 1.86]]],
    middle: [[[8.39, 3.43], [5.97, 3.27], [4.41, 2.76], [3.93, 2.47]], [[3.02, 1.64], [1.97, 2.04], [2.03, 2.05], [2.02, 1.85]]],
    count: [[[72.54, 19.42], [179.79, 156.18], [1406.11, 1421.93], null], [[19.48, 16.22], [177.65, 140.34], [1550.28, 1321.16], null]],
    page: [null, null, 3700, 40500]
  };
  const BPQ = { head: "SELECT * FROM big WHERE room_id = ? LIMIT 50", oldest: "… ORDER BY message_id ASC LIMIT 50", middle: "… AND message_id < (mid-June) LIMIT 50", count: "SELECT count(*) FROM big WHERE room_id = ?", page: "SELECT message_id … (paged, 5,000 rows a page)" };
  let bpO = "head", bpR = "0";
  function renderBp() {
    document.getElementById("bpR").closest(".ctl").hidden = bpO === "page";
    let rows = "", max;
    if (bpO === "page") {
      max = 40500;
      rows = BP.parts.map((p, i) => BP.page[i] == null ? row(p[0], mb(p[1] * 132.5), 0, "not timed", "", "") :
        row(p[0], mb(p[1] * 132.5), logp(BP.page[i], max), f1(BP.page[i] / 1000) + " s", i === 3 ? "tc-badrow" : "", "one run")).join("");
    } else {
      const d = BP[bpO][+bpR]; max = bpO === "count" ? 5000 : 30;
      rows = BP.parts.map((p, i) => {
        const v = d[i];
        if (!v) return row(p[0], mb(p[1] * 132.5), 100, "ReadTimeout", "tc-badrow", "after 5.0 s");
        return row(p[0], mb(p[1] * 132.5), bpO === "count" ? logp(v[1], max) : v[1] / max * 100, ms(v[1]) + " ms", bpO === "count" && i >= 2 ? "tc-badrow" : "tc-good", "first read " + ms(v[0]) + " ms");
      }).join("");
    }
    $("#bpRows").innerHTML = rows;
    $("#bpKpi").innerHTML = kpi("Query", "<code>" + esc(BPQ[bpO]) + "</code>") + kpi("10-million-row partition", "1.33 GB", "1,325,212,019 bytes, one SSTable after compaction") + kpi("Major compaction", "14.3 s", "720.9 MiB rewritten, the big partition in one piece");
    $("#bpOut").innerHTML = bpO === "count" ? "<code>count(*)</code> reads the whole partition inside one request, so it runs into <code>read_request_timeout</code> (5 s): <b>ReadTimeout … received only 0 responses</b> on the ten-million-row partition, twice." :
      bpO === "page" ? "Paging splits the read into requests of 5,000 rows, so none times out; the total still grows with the partition: 3.7 s for a million rows, 40.5 s for ten million." :
      "A slice finds its starting point through the partition index, so its cost doesn't depend on how many rows the partition holds.";
  }

  /* ---------- a hot room on six nodes (hp) ---------- */
  const HP = { "0.0": [[4011, 12.52, 75.25, [41, 42, 46, 43, 41, 42]], [4069, 12.88, 59.3, [41, 42, 44, 43, 40, 42]]],
               "0.5": [[3943, 12.67, 63.45, [59, 33, 35, 46, 32, 43]], [3056, 15.67, 84.73, [59, 33, 34, 41, 30, 40]]],
               "1.0": [[2325, 12.1, 91.12, [65, 3, 2, 39, 2, 40]], [2481, 12.1, 77.14, [64, 2, 2, 43, 2, 41]]] };
  const HOT = [0, 3, 5];
  let hpS = "1.0", hpR = "0";
  function renderHp() {
    const d = HP[hpS][+hpR], base = HP["0.0"][+hpR][0];
    $("#hpKpi").innerHTML = kpi("Writes a second", nf(d[0]), hpS === "0.0" ? "client-limited" : f1((1 - d[0] / base) * 100) + "% below the spread run", hpS === "1.0" ? "tc-bad" : "") +
      kpi("Median latency", ms(d[1]) + " ms") + kpi("99th percentile", ms(d[2]) + " ms");
    $("#hpRows").innerHTML = d[3].map((c, i) => row("n" + (i + 1), HOT.includes(i) ? "replica of room-hot" : "not a replica", c / 65 * 100, c + "% CPU", c >= 63 ? "tc-badrow" : c < 10 ? "tc-small" : "tc-good", "cap 65%")).join("");
  }

  /* ---------- bucket calculator (bs, computed) ---------- */
  const BUCKET_H = { hour: 1, day: 24, week: 168, month: 730, none: 8760 };
  const BUCKET_N = { hour: "hour", day: "day", week: "week", month: "month", none: "year" };
  let bsN = "20000", bsB = "300", bsK = "day";
  function renderBs() {
    const perRow = +bsB + 8 + 30, perHour = +bsN / 24, rows = perHour * BUCKET_H[bsK], bytes = rows * perRow;
    const quietPerBucket = 10 / 24 * BUCKET_H[bsK];
    const quietBuckets = quietPerBucket >= 50 ? 1 : Math.ceil(50 / quietPerBucket);
    const MiB = 1048576, cls = bytes > 100 * MiB ? "tc-bad" : bytes > 10 * MiB ? "tc-warn" : "tc-ok";
    $("#bsKpi").innerHTML = kpi("Busiest partition", mb(bytes), nf(rows) + " rows per " + BUCKET_N[bsK], cls) +
      kpi("Busiest room, newest 50", rows >= 50 ? "1 partition" : Math.ceil(50 / rows) + " partitions", rows >= 50 ? "a second read right after the bucket turns" : "the bucket is too fine even here") +
      kpi("Quiet room (10 a day), newest 50", nf(quietBuckets) + (quietBuckets === 1 ? " partition" : " partitions"), quietPerBucket >= 50 ? "fits in one bucket" : quietPerBucket >= 1 ? "about " + nf(quietPerBucket) + " messages in each" : "most of them empty", quietBuckets > 10 ? "tc-warn" : "tc-ok");
    $("#bsOut").innerHTML = (bytes > 100 * MiB ? "<b>Too big.</b> Over 100 MiB, the size at which Cassandra 4.1 warned by default. Use a finer bucket or add shards." :
      bytes > 10 * MiB ? "<b>Large.</b> Workable, but every compaction, repair and stream of this partition moves " + mb(bytes) + " at once; a finer bucket or shards would bound it." :
      "<b>Bounded.</b> The busiest partition stays small.") + (quietBuckets > 10 ? " The quiet room pays for it: its newest 50 messages need about " + nf(quietBuckets) + " bucket reads unless you track its latest non-empty buckets." : "");
  }

  /* ---------- query cost on six nodes (ap) ---------- */
  const AP = [
    ["table", "Table per query", "<code>by_user WHERE user_id = 'u42' LIMIT 50</code>", [12.71, 30.78, 2, 50, 50], [4.07, 6.17, 2, 50, 50]],
    ["af", "ALLOW FILTERING, LIMIT 50", "<code>by_room WHERE user_id = 'u42' LIMIT 50 ALLOW FILTERING</code>", [429.37, 696.11, 6, 278517, 50], [597.17, 1049.24, 5, 522502, 50]],
    ["af_all", "ALLOW FILTERING, every match", "no LIMIT: the whole table", [360.27, 716.13, 4, 500000, 98], [1397.76, 1833.67, 6, 1073045, 107]],
    ["2i", "Legacy secondary index, LIMIT 50", "<code>by_room_2i WHERE user_id = 'u42' LIMIT 50</code>", [95.55, 130.0, 5, 50, 50], [39.26, 79.69, 6, 55, 50]],
    ["2i_all", "Legacy index, every match", "", [95.54, 126.72, 5, 98, 98], [68.56, 111.16, 4, 96, 105]],
    ["sai", "SAI index, LIMIT 50", "<code>by_room_sai WHERE user_id = 'u42' LIMIT 50</code>", [57.38, 88.03, 5, 50, 50], [33.78, 86.21, 5, 52, 50]],
    ["sai_all", "SAI index, every match", "", [60.92, 109.81, 5, 98, 98], [84.15, 104.01, 4, 95, 103]],
    ["2i_room", "Legacy index plus the partition key", "<code>WHERE room_id = 'room-7' AND user_id = …</code>", [4.9, 7.87, 2, 0, 0], [5.69, 9.2, 3, 0, 1]],
    ["sai_room", "SAI plus the partition key", "", [3.88, 5.08, 2, 0, 0], [6.43, 8.75, 2, 2, 1]],
    ["in20", "IN with 20 rooms", "<code>WHERE room_id IN (…20…) PER PARTITION LIMIT 5</code>", [30.74, 51.38, 4, 100, 100], [41.02, 65.74, 5, 170, 100]],
    ["async20", "20 single-room queries in parallel", "same rows, token-aware driver", [20.94, 40.13, null, null, 100], [17.52, 24.99, null, null, 100]]
  ];
  let apR = "0", apM = "p50";
  function renderAp() {
    const r = +apR + 3, m = apM === "p50" ? 0 : 1, max = Math.max(...AP.map(a => a[r][m]));
    $("#apRows").innerHTML = AP.map(a => {
      const d = a[r]; const bad = /^af/.test(a[0]), mid = /^(2i|sai)(_all)?$/.test(a[0]);
      const sub = (a[2] ? '<span class="ap-sub">' + a[2] + "</span>" : "") + '<span class="ap-sub">' + (d[2] != null ? d[2] + " of 6 nodes in the trace, " : "") + (d[3] != null ? nf(d[3]) + " rows read, " : "") + nf(d[4]) + " returned</span>";
      return row(a[1], sub, logp(d[m], max), ms(d[m]) + " ms", (bad ? "tc-badrow" : mid ? "tc-lwtrow" : "tc-good") + " qf-wide", apM === "p50" ? "p90 " + ms(d[1]) : "median " + ms(d[0]));
    }).join("");
    $("#apOut").innerHTML = "Log scale. " + (apR === "0" ? "Run 1: the first queries on a freshly loaded cluster; the table-per-query median (12.7 ms) was still warming up." : "Run 2: <code>by_room</code> had grown to 1,073,045 rows, and the filtering scan grew with it.");
  }

  /* ---------- batches (bt) ---------- */
  const BTL = { multi_logged: [[8.04, 33.74], [5.32, 9.24]], multi_unlogged: [[5.45, 12.64], [4.05, 8.08]], multi_async: [[8.45, 23.9], [7.42, 10.31]],
                single_logged: [[2.35, 6.94], [1.7, 2.55]], single_unlogged: [[2.0, 2.9], [1.56, 2.02]], single_async: [[6.97, 10.28], [6.7, 8.77]] };
  const BTC = { single: [[4080, 716.5], [4252, 688.5]], unlogged: [[7858, 338.4], [10411, 282.3]], logged: [[5666, 551.7], [4388, 699.8]], single_part: [[15463, 140.6], [14121, 181.6]] };
  const BTN = { multi_logged: ["Logged batch, 20 partitions", ""], multi_unlogged: ["Unlogged batch, 20 partitions", ""], multi_async: ["20 inserts in parallel, 20 partitions", ""],
                single_logged: ["Logged batch, 1 partition", ""], single_unlogged: ["Unlogged batch, 1 partition", "one mutation"], single_async: ["20 inserts in parallel, 1 partition", ""] };
  const BTM = [
    ["20 rows, 20 partitions, 300 B each, logged", "warn", "Batch for [chat.room_no_bucket] is of size 8160, exceeding specified threshold of 5120 by 3040."],
    ["20 rows, 1 partition, 300 B each", "ok", "(no warning: single-partition batches aren't checked against the size thresholds)"],
    ["200 rows, 200 partitions, 300 B each", "err", "InvalidRequest: Error from server: code=2200 [Invalid query] message=\"Batch too large\""],
    ["200 rows, 1 partition, 300 B each", "ok", "(no warning)"],
    ["15 rows, 15 partitions, unlogged", "warn", "Unlogged batch covering 15 partitions detected against table [chat.room_no_bucket]. You should use a logged batch for atomicity, or asynchronous writes for performance."]
  ];
  let btV = "cpu", btR = "0";
  function renderBt() {
    document.getElementById("btRc").hidden = btV === "msg";
    let h = "", out = "";
    if (btV === "lat") {
      const max = 35;
      h = Object.keys(BTL).map(k => { const v = BTL[k][+btR]; return row(BTN[k][0], BTN[k][1], v[0] / max * 100, ms(v[0]) + " ms", /single_(logged|unlogged)/.test(k) ? "tc-good" : k === "multi_logged" ? "tc-badrow" : "", "p90 " + ms(v[1]) + " ms"); }).join("");
      out = "One group of 20 rows at a time. With a single Python client, 20 separate inserts pay 20 request overheads on the client side too, which is why they look slow here.";
    } else if (btV === "cpu") {
      const names = { single: "Single inserts, 160 in flight", unlogged: "Unlogged batches of 20 partitions", logged: "Logged batches of 20 partitions", single_part: "Batches of 20 rows in one partition" };
      const max = 720;
      h = Object.keys(BTC).map(k => { const v = BTC[k][+btR]; return row(names[k], nf(v[0]) + " rows a second", v[1] / max * 100, f1(v[1]) + " &micro;s", k === "single_part" ? "tc-good" : k === "logged" || k === "single" ? "tc-badrow" : "", "CPU per row"); }).join("");
      out = "Server CPU summed over six nodes, divided by rows written (60,000 rows per case).";
    } else {
      h = BTM.map(m => '<div class="ap-row tc-pkrow ' + (m[1] === "err" ? "tc-badrow" : m[1] === "warn" ? "tc-lwtrow" : "tc-good") + '"><span class="ap-name"><b>' + esc(m[0]) + '</b><span class="ap-sub"><code>' + esc(m[2]) + '</code></span></span><span class="ap-num">' + (m[1] === "err" ? "refused" : m[1] === "warn" ? "warning" : "accepted") + "</span></div>").join("");
      out = "From the lab, one Cassandra 5.0.9 node with default thresholds: warn above 5 KiB, fail above 50 KiB, warn for unlogged batches over 10 partitions.";
    }
    $("#btRows").innerHTML = h; $("#btOut").innerHTML = out;
  }

  /* ---------- single-table access patterns on DynamoDB Local (st) ---------- */
  const ST = [
    ["ap1", "Newest 50 in a room", "Query  PK = \"ROOM#r7\" AND begins_with(SK, \"MSG#\")\n       ScanIndexForward = false, Limit = 50", [50, 50, "1.5", "yes"],
     "ROOM#r7  MSG#2026-12-22T12:00:00.000Z#01MAESYTG0DKS9BXTHJZT4NBFH  u42  \"hello?\"\nROOM#r7  MSG#2026-12-22T12:00:00.000Z#01MAESYTG0DKS9BXTHJZT4NBFG  u42  \"are you there?\"\nROOM#r7  MSG#2026-12-22T06:55:22.198Z#01MAE8H12P68JTGAA2T2JDF9F1  u48\nROOM#r7  MSG#2026-12-22T04:53:19.355Z#01MAE1HHVV9F576J8NXHV56BJH  u48\n… 46 more, newest first", "One item collection read backwards. The two messages u42 sent in the same second are both there, the later one first, because the sort key ends with a ULID that grows with each message. Same 50 items as a strongly consistent read for 3.0 units."],
    ["ap1s", "Same, strongly consistent", "Query  … same key condition …\n       ConsistentRead = true", [50, 50, "3.0", "yes"], "(the same 50 items)", "Double the read units for the guarantee that the newest successful write is included."],
    ["ap2", "Room details and members", "Query  PK = \"ROOM#r7\" AND SK < \"MSG#\"", [13, 13, "0.5", "no"],
     "ROOM#r7  MEMBER#u100\nROOM#r7  MEMBER#u107\nROOM#r7  MEMBER#u125\n… 9 more members\nROOM#r7  META", "Members and META sort before MSG#, so one query returns the room and its 12 members."],
    ["ap3", "Rooms a user belongs to (GSI1)", "Query  IndexName = GSI1\n       GSI1PK = \"USER#u42\" AND begins_with(GSI1SK, \"ROOM#\")", [1, 1, "0.5", "no"], "ROOM#r18  MEMBER#u42", "The membership item is stored once in the table and regrouped by user in the index."],
    ["ap4", "A user's newest messages (GSI1)", "Query  IndexName = GSI1\n       GSI1PK = \"USER#u42\" AND begins_with(GSI1SK, \"MSG#\")\n       ScanIndexForward = false, Limit = 20", [20, 20, "1.0", "yes"],
     "ROOM#r7   MSG#2026-12-22T12:00:00.000Z#01MAESYTG0DKS9BXTHJZT4NBFH\nROOM#r7   MSG#2026-12-22T12:00:00.000Z#01MAESYTG0DKS9BXTHJZT4NBFG\nROOM#r13  MSG#2026-12-21T06:06:41.271Z#01MABKB5KQD6JS5E9RJJXTDA7M\n… 17 more", "Messages from many rooms, newest first, from one index partition. Eventually consistent: a post written a moment ago may be missing."],
    ["scan", "A user's messages without the GSI", "Scan   FilterExpression: GSI1PK = \"USER#u42\" AND type = \"msg\"\n       (4 pages, following LastEvaluatedKey)", [26, 8462, "542.5", "no"], "26 items of u42 out of 8,462 evaluated", "A Scan is charged for every item it evaluates: over 500 times the GSI query's cost for this question."],
    ["ap6", "A room's messages on one day", "Query  PK = \"ROOM#r7\" AND SK BETWEEN \"MSG#2026-12-20\" AND \"MSG#2026-12-21\"", [8, 8, "0.5", "no"],
     "ROOM#r7  MSG#2026-12-20T00:50:17.738Z#01MA8EV40AB7224EEZPD68348T\nROOM#r7  MSG#2026-12-20T03:07:39.062Z#01MA8PPM5PB1VVBSDEGGFE6TTA\n… 6 more", "ISO timestamps in the sort key make time ranges plain string ranges."],
    ["pages", "All 3,000 messages of room busy", "Query  PK = \"ROOM#busy\"\n       (repeat with ExclusiveStartKey = LastEvaluatedKey)", [3000, 3000, "402.5", "4 pages"],
     "page 1: 958 items, 128.5 units\npage 2: 958 items, 128.5 units\npage 3: 958 items, 128.5 units\npage 4: 126 items,  17.0 units", "Each call stops at 1 MB of items; the client must follow LastEvaluatedKey. 128.5 units = 1 MB / 4 KB / 2 (eventually consistent)."],
    ["oldkey", "Two same-second messages, old key", "PutItem  PK = \"ROOM#old\", SK = \"MSG#2026-12-22T10:16:00Z#u2\"  (sender in the key, no id)\n         twice, body \"first\" then \"second\", ReturnValues = ALL_OLD\nQuery    PK = \"ROOM#old\"", [1, 1, "-", "no"], "put 1: replaced nothing\nput 2: replaced the item with body \"first\"\nquery: 1 item, body \"second\"", "A put to an existing primary key is a silent overwrite. With time and sender as the sort key, the second message of the same second erases the first; the fixed key ends with the message id."],
    ["gsis", "Strongly consistent read on GSI1", "Query  IndexName = GSI1, ConsistentRead = true, GSI1PK = \"USER#u42\"", [null, null, "-", "-"], "ValidationException: Consistent reads are not supported on global secondary indexes", "GSIs are updated asynchronously; DynamoDB refuses rather than pretend."],
    ["nopk", "Query without the partition key", "Query  begins_with(SK, \"MSG#\")", [null, null, "-", "-"], "ValidationException: Query condition missed key schema element", "The DynamoDB version of \"needs ALLOW FILTERING\", except there is no flag: use a Scan or a GSI."],
    ["big", "Put a 410,000-byte item", "PutItem  body = \"xxxx…\" (410,000 characters)", [null, null, "-", "-"], "ValidationException: Item size has exceeded the maximum allowed size\n(a 399,000-byte item was accepted)", "400 KB per item, attribute names included."],
    ["cond", "Claim a unique name twice", "PutItem  PK = \"NAME#alice\", ConditionExpression: attribute_not_exists(PK)\n         (first owner u0, then u1)", [null, null, "-", "-"], "u0: ok\nu1: ConditionalCheckFailedException: The conditional request failed", "A single-item compare-and-set in one request: no Paxos round trips as in Cassandra's IF NOT EXISTS."],
    ["tx", "Post a message only if a member", "TransactWriteItems\n  ConditionCheck  ROOM#r7 / MEMBER#<user>  attribute_exists(PK)\n  Put             ROOM#r7 / MSG#2026-12-22T12:00:01.000Z#<ULID>, sender = <user>\n  Update          ROOM#r7 / META  ADD msg_count 1", [null, null, "-", "-"],
     "member u100: succeeded\nnon-member u199: TransactionCanceledException: Transaction cancelled, please refer\n  cancellation reasons for specific reasons [ConditionalCheckFailed, None, None]", "All three actions or none. In AWS each item is read or written twice (prepare and commit); DynamoDB Local reported 2.0 units, which doesn't follow that rule."]
  ];
  let stQ = "ap1";
  function renderSt() {
    const s = ST.find(x => x[0] === stQ), k = s[3];
    $("#stKpi").innerHTML = k[0] == null ? kpi("Result", "error", "", "tc-bad") :
      kpi("Count", nf(k[0]), "items returned") + kpi("ScannedCount", nf(k[1]), "items evaluated") + kpi("Read units", k[2], "as reported") + kpi("More pages", k[3]);
    $("#stReq").textContent = s[2]; $("#stRes").textContent = s[4]; $("#stOut").innerHTML = esc(s[5]);
  }

  /* ---------- capacity calculator (cu, computed) ---------- */
  let cuS = "3.5", cuR = "e", cuW = "n", cuG = "0";
  function renderCu() {
    const kb = +cuS, r4 = Math.ceil(kb / 4), w1 = Math.ceil(kb);
    const rcu = r4 * (cuR === "e" ? 0.5 : cuR === "s" ? 1 : 2), wcuT = w1 * (cuW === "t" ? 2 : 1), wcu = wcuT + w1 * (+cuG);
    $("#cuKpi").innerHTML = kpi("Read units per read", f1(rcu), r4 + " &times; 4 KB" + (cuR === "e" ? ", halved" : cuR === "t" ? ", doubled" : "")) +
      kpi("Write units per write", f1(wcu), w1 + " &times; 1 KB" + (cuW === "t" ? ", doubled" : "") + (+cuG ? " + " + (+cuG) + " GSI" : "")) +
      kpi("At 1,000 reads + 200 writes a second", nf(rcu * 1000) + " RU + " + nf(wcu * 200) + " WU") +
      kpi("Most one partition key takes", nf(3000 / rcu) + " reads/s or " + nf(1000 / wcuT) + " writes/s", "3,000 read and 1,000 write units per partition", 1000 / wcuT < 100 ? "tc-warn" : "");
    $("#cuOut").innerHTML = "Reads round up per item to 4 KB, writes to 1 KB. GSI writes are charged to the index's own capacity, so they don't count against the base table's partition limit.";
  }

  const CARDS = [
    ["Partition key vs clustering columns", "Partition key: which replicas hold the row and which rows live together (hashed to a token). Clustering columns: the order of rows inside the partition. A query gives the whole partition key by equality, then clustering columns left to right."],
    ["Query-first modeling in four steps", "List the access patterns; one table per pattern (equality conditions → partition key, order and ranges → clustering); check each partition's size and heat, add a bucket if needed; write every copy."],
    ["\"Last 50 messages in a room\"", "PRIMARY KEY ((room_id, day), message_id) WITH CLUSTERING ORDER BY (message_id DESC); read today's bucket LIMIT 50, then yesterday's if fewer. 2 ms per read in our runs."],
    ["Why timeuuid for message_id", "Sorts by time and stays unique for two messages in the same millisecond; toTimestamp() recovers the time."],
    ["ALLOW FILTERING", "Lets Cassandra scan and filter. Fine inside one partition; without the partition key it is a scan of the ring: 0.4–1.4 s on six nodes, 5,807 rows read for 50 that weren't even the newest."],
    ["Secondary index (legacy or SAI) without the partition key", "Local indexes: every node indexes its own data, so the query must ask enough nodes to cover the ring. 34–96 ms on six nodes vs 4 ms for a second table. With the partition key: 4–6 ms."],
    ["SAI vs legacy secondary index", "SAI (USING 'sai'): faster, ranges and several columns, index stored with each SSTable. Same fan-out without the partition key. Local write latency 0.11–0.13 ms vs 0.08 (legacy) vs 0.04 (none)."],
    ["Materialized views in 5.0", "Off by default (materialized_views_enabled: false) because views can drift from the base table undetectably. Maintain copies in the application."],
    ["Logged batch", "All mutations eventually apply (batchlog on two other nodes), no isolation. Use it to keep denormalized copies together, not for speed."],
    ["Batch size thresholds", "Warn above 5 KiB, fail above 50 KiB (multi-partition batches), warn for unlogged batches over 10 partitions. 20 rows in one partition in one batch: the cheapest write we measured."],
    ["Partition size limits", "Hard: 2 billion cells. Practical: Cassandra 4.1 warned at 100 MiB; 5.0's partition_size guardrails are unset by default, checked per SSTable, and \"fail\" only logs."],
    ["What a 10-million-row partition hurt", "Not slices (2–4 ms at any size). count(*) timed out at 5 s; reading every row took 40.5 s; compaction, repair and streaming handle it in one piece."],
    ["Hot partition on six nodes", "All writes to one room: its busiest replica hit its CPU cap, three nodes idled at 2–3%, throughput fell about 40%. More nodes don't help; a better key does."],
    ["Time bucket", "A coarse time column in the partition key bounds each partition. Too coarse: big partitions. Too fine: the empty-bucket problem for quiet partitions."],
    ["DynamoDB keys", "Partition key + sort key (one attribute; compose values like MSG#time#messageId and end with something unique: a put to an existing key overwrites silently). Items with one partition key form an item collection."],
    ["DynamoDB limits to remember", "400 KB per item; 1 MB per Query call; 3,000 read and 1,000 write units per partition; 10 GB per item collection only with an LSI; transactions up to 100 items, 4 MB."],
    ["Capacity units", "Read: 4 KB strongly consistent (half for eventual, double for transactional). Write: 1 KB (double for transactional). Scans pay for every item evaluated."],
    ["GSI vs LSI", "GSI: any key, added any time, own capacity, eventually consistent only. LSI: same partition key, created with the table, strong reads allowed, caps item collections at 10 GB."],
    ["Single-table design", "All entities in one table with generic PK/SK and typed prefixes, so each access pattern is one Query; a GSI with GSI1PK/GSI1SK regroups items for other patterns."],
    ["When to argue against Cassandra", "Unknown or ad-hoc queries, joins, multi-row transactions, small data, heavy updates and deletes, one dominant key, full-text search. Default to PostgreSQL there."]
  ];
  const QS = [
    { id: "qf-q1", type: "single", diff: 1, stem: "<p>For \"newest 50 messages in a room\", which primary key lets Cassandra answer from the top of one partition with no sort?</p>",
      options: [["<code>PRIMARY KEY (message_id)</code> with an index on <code>room_id</code>", "The index finds the room's rows on every node; it can't return them newest first across partitions."],
                ["<code>PRIMARY KEY ((room_id, day), message_id)</code> with <code>CLUSTERING ORDER BY (message_id DESC)</code>", "Correct. The room and day pick one bounded partition, stored newest first, so LIMIT 50 reads from the top."],
                ["<code>PRIMARY KEY (room_id, user_id)</code>", "Rows would be sorted by user, not time, and a user's second message would overwrite the first."],
                ["<code>PRIMARY KEY ((message_id, room_id))</code>", "Both columns in the partition key: every message is its own partition, so a room query is a scan."]], correct: [1],
      explain: "Equality conditions become the partition key; the order the screen needs becomes the clustering order." },
    { id: "qf-q2", type: "single", diff: 1, stem: "<p>On the entity-first table <code>(message_id PRIMARY KEY, room_id, …)</code>, <code>WHERE room_id = 'room-7' LIMIT 50 ALLOW FILTERING</code> returned 50 rows in 11 to 20 ms. What was wrong with the result?</p>",
      options: [["Nothing: it was simply slower than the room table", "It was slower, but also wrong for the question."],
                ["It returned rows from other rooms", "Filtering keeps only matching rows; the room was right."],
                ["It timed out after 5 s", "On 100,000 rows it finished; it would get slower as the table grows."],
                ["They weren't the newest 50: rows came in token order, and ORDER BY isn't allowed without the partition key", "Correct. 5,807 rows were read and the 50 returned spanned a month in no order; adding ORDER BY failed."]], correct: [3],
      explain: "Order exists only inside a partition. A scan returns rows in token order." },
    { id: "qf-q3", type: "single", diff: 2, stem: "<p>On six nodes, how did a query by <code>user_id</code> through an SAI index (no partition key) compare with the same question asked of a <code>by_user</code> table?</p>",
      options: [["The index read only the matching rows but asked four to six nodes and took 34 to 96 ms; the table took about 4 ms from one partition", "Correct. A local index removes the scan but not the fan-out over token ranges."],
                ["Both took about 4 ms: SAI is a global index", "SAI is local to each node, like the legacy index."],
                ["The index was faster because it avoids a second copy of the data", "The second table costs disk, not read latency."],
                ["The index scanned every row, like ALLOW FILTERING", "Filtering read 278,517 rows for 50; the index read about 50."]], correct: [0],
      explain: "Add the partition key to an indexed query (4 to 6 ms) or build a table for the access pattern." },
    { id: "qf-q4", type: "single", diff: 2, stem: "<p>A partition grew to ten million rows (1.33 GB). Which operation stayed as fast as on a 10,000-row partition?</p>",
      options: [["<code>SELECT count(*)</code> for the partition", "It read the whole partition in one request and timed out after 5 s."],
                ["Reading every row through the driver's paging", "40.5 s: it grows with the partition."],
                ["Reading 50 rows from the middle of the partition by a clustering range", "Correct. Slices took 2 to 4 ms at every size: the partition index jumps to the start position."],
                ["Major compaction of the table", "The big partition was rewritten in one piece: 14.3 s for 720.9 MiB."]], correct: [2],
      explain: "Big partitions hurt whole-partition work (counts, compaction, repair, streaming) and concentrate load, not slices." },
    { id: "qf-q5", type: "single", diff: 2, stem: "<p>All writes went to one room on six nodes with RF 3. What happened?</p>",
      options: [["Throughput stayed the same; Cassandra moved the partition to idle nodes", "Partitions don't move or split: the token decides the replicas."],
                ["The room's busiest replica hit its CPU cap, three non-replicas idled at 2 to 3%, and throughput fell about 40%", "Correct. 4,000 writes a second spread out, 2,300 to 2,500 into one room."],
                ["Writes failed with Unavailable", "No node was down; requests were slow, not refused."],
                ["Every node's CPU rose equally", "Only the three replicas do the work for one partition."]], correct: [1],
      explain: "A hot partition is capped by its replicas. The fix is the key: shards, a finer bucket, or caching." },
    { id: "qf-q6", type: "single", diff: 2, stem: "<p>Which batch did Cassandra 5.0.9 refuse with <code>Batch too large</code> at default settings?</p>",
      options: [["200 rows of 300 bytes in one partition", "Single-partition batches aren't checked against the size thresholds: it was accepted without a warning."],
                ["20 rows of 300 bytes across 20 partitions", "8,160 bytes: over the 5 KiB warning, under the 50 KiB failure. It got a warning."],
                ["15 small rows across 15 partitions, unlogged", "That gets the \"unlogged batch covering 15 partitions\" warning."],
                ["200 rows of 300 bytes across 200 partitions", "Correct. About 60 KB, over the 50 KiB batch_size_fail_threshold."]], correct: [3],
      explain: "The size thresholds exist because one coordinator holds and forwards the whole multi-partition batch." },
    { id: "qf-q7", type: "single", diff: 1, stem: "<p>In DynamoDB, which read is refused?</p>",
      options: [["An eventually consistent Query on a global secondary index", "That is the only kind of read a GSI supports."],
                ["A strongly consistent Query on a global secondary index", "Correct. \"Consistent reads are not supported on global secondary indexes\": GSIs are updated asynchronously."],
                ["A strongly consistent GetItem on the table", "Allowed, at double the read units."],
                ["A strongly consistent Query on a local secondary index", "LSIs allow strong reads."]], correct: [1],
      explain: "Strong reads: table and LSI only. GSIs are always eventually consistent." },
    { id: "qf-q8", type: "single", diff: 2, stem: "<p>Items are 3.5 KB. How many capacity units does one strongly consistent read and one standard write cost?</p>",
      options: [["1 read unit and 4 write units", "Correct. Reads round up to 4 KB (one unit), writes to 1 KB (four units)."],
                ["1 read unit and 1 write unit", "Writes round up per 1 KB: 3.5 KB is four units."],
                ["0.5 read units and 4 write units", "Half a unit is the eventually consistent price."],
                ["2 read units and 7 write units", "That would be transactional reads and writes of a larger item."]], correct: [0],
      explain: "Read unit: 4 KB strongly consistent. Write unit: 1 KB. Transactions double both." },
    { id: "qf-q9", type: "single", diff: 3, stem: "<p>A DynamoDB table is on-demand with plenty of spare capacity, yet writes to one key are throttled at about 1,000 writes a second of 1 KB items. Why?</p>",
      options: [["On-demand tables are limited to 1,000 writes a second", "New on-demand tables sustain up to 4,000 writes a second and grow from there."],
                ["The table needs provisioned mode to go faster", "Both modes share the per-partition limit."],
                ["One partition serves at most 1,000 write units a second, whatever the table's capacity", "Correct. Adaptive capacity can isolate a hot item but not exceed that; shard the key or change it."],
                ["The GSI is too small", "GSI back-pressure throttles all writes, not one key."]], correct: [2],
      explain: "Per-partition limits: 3,000 read and 1,000 write units a second. The hot-partition problem, with throttling instead of a saturated node." },
    { id: "qf-q10", type: "single", diff: 3, stem: "<p>Which requirement is the strongest reason to argue for PostgreSQL over Cassandra?</p>",
      options: [["Ten thousand writes a second of append-only events kept for 30 days", "That is Cassandra's sweet spot: high, steady writes into time buckets."],
                ["The system must keep accepting writes if a datacenter fails", "Multi-datacenter availability is a Cassandra strength (LOCAL_QUORUM)."],
                ["Reads are always by user id and time range", "Known access patterns with a natural partition key fit Cassandra well."],
                ["Product managers will add filters and reports every sprint, and orders must update stock and balances atomically", "Correct. Unknown queries and multi-row invariants are what Cassandra handles worst."]], correct: [3],
      explain: "Pick by fit: known patterns and high write volume favour Cassandra; changing queries, joins and transactions favour a relational database." }
  ];
  const OES = [
    { id: "qf-oe1", code: "D", label: "Design", diff: 2, prompt: "Model chat messages for \"last 50 messages in a room\".",
      model: "<p><b>Middle:</b> <code>messages_by_room (room_id, day, message_id timeuuid, user_id, body, PRIMARY KEY ((room_id, day), message_id)) WITH CLUSTERING ORDER BY (message_id DESC)</code>. Query today's partition with LIMIT 50; if it returns fewer, query the previous day for the rest. The partition key picks one bounded partition, the clustering order stores messages newest first, the timeuuid keeps same-millisecond messages apart. Older pages: <code>message_id &lt; last_seen</code>.</p><p><b>Senior:</b> Size the bucket from the busiest room: rows per day times bytes per row (body plus about 30 bytes of overhead in our measurements); at 20,000 messages a day of 300 bytes a day is about 7 MB, a month about 200 MB. If one room is hotter than its three replicas can take, add a small shard number to the key and merge on read. Quiet rooms need a bucket that isn't too fine, or a table of each room's latest buckets. Other access patterns get their own tables (by user, by id, rooms by user), written together in a logged batch if they must not diverge; deletes and edits touch every copy. Consistency: LOCAL_QUORUM writes and reads if a user must see their own message (lesson V.11). TTL or TWCS for retention.</p>",
      must: ["Partition key (room_id, day), clustering message_id DESC", "Read the previous bucket if fewer than 50"], nice: ["timeuuid", "Paging by message_id"], senior: ["Bucket sized from the busiest room", "Shards for a hot room, empty buckets for quiet ones", "Other patterns as tables, logged batch", "Consistency level and retention"], flags: ["\"messages table keyed by id plus an index on room\"", "\"ORDER BY timestamp at read time\""], follow: ["How do you show a user's messages across rooms?", "One room gets a million messages a day. What changes?"] },
    { id: "qf-oe2", code: "W", label: "Mechanism", diff: 1, prompt: "This query needs ALLOW FILTERING. What do you do?",
      model: "<p><b>Middle:</b> Don't add the flag. It means the query doesn't give the partition key, so Cassandra must scan every token range and filter. Create a table whose partition key is what the query filters on, and write the data there too.</p><p><b>Senior:</b> Measure the alternatives: on six nodes, filtering read 278,517 rows to return 50 (0.4 to 0.6 s, more as the table grew), an SAI index avoided the scan but still asked four to six nodes (34 to 96 ms), and a second table answered in about 4 ms from one partition. Filtering is fine inside a partition (partition key given, filter on a regular column), and an index is fine with the partition key too (4 to 6 ms). For rare admin queries, an index or a Spark job may be acceptable. In production, set the guardrail allow_filtering_enabled: false for application roles (it doesn't apply to superusers).</p>",
      must: ["It means no partition key: a scan", "A table per query"], nice: ["Fine within one partition"], senior: ["Numbers: filter vs SAI vs table", "When an index is acceptable", "Guardrail"], flags: ["\"Just add ALLOW FILTERING\"", "\"Add a secondary index and it's solved\""], follow: ["When is a secondary index the right answer?", "How do you backfill the new table?"] },
    { id: "qf-oe3", code: "W", label: "Mechanism", diff: 2, prompt: "How big can a partition get, and how do you keep it bounded?",
      model: "<p><b>Middle:</b> The hard limit is 2 billion cells, but trouble starts long before; Cassandra 4.1 warned at 100 MiB by default. Keep partitions bounded by adding a time bucket (day, month) or a shard to the partition key.</p><p><b>Senior:</b> Size it: rows per bucket times bytes per row. A big partition doesn't slow slices (2 to 4 ms at ten million rows in our run) but everything that handles it whole: count(*) timed out at 5 s, reading it all took 40.5 s, compaction rewrites it in one piece, repair and streaming move it as a unit, and its replicas take all its traffic. In 5.0 set partition_size_warn_threshold (unset by default); it is checked per SSTable at flush and compaction, so a partition split across SSTables can be bigger than the warning says, and the fail threshold only logs. Watch nodetool tablehistograms. Fixing it later means a new table and a migration, so decide the bucket up front.</p>",
      must: ["Bucket or shard in the partition key", "Size estimate"], nice: ["2 billion cells hard limit", "100 MiB rule of thumb"], senior: ["What big partitions hurt and what they don't", "5.0 guardrails: unset, per SSTable, fail only logs", "Migration cost"], flags: ["\"There is no limit\"", "\"Big partitions make every read slow\""], follow: ["How would you find the largest partitions in production?", "What bucket would you pick for IoT readings every second?"] },
    { id: "qf-oe4", code: "C", label: "Comparison", diff: 2, prompt: "Design the same chat in DynamoDB. What changes?",
      model: "<p><b>Middle:</b> One table with PK and SK: room items under <code>PK = ROOM#id</code> with <code>SK = META</code>, <code>MEMBER#user</code> and <code>MSG#time#messageId</code> (a ULID; the sender is an attribute, because a key of time and sender would let a second message in the same second overwrite the first). Newest messages: Query begins_with(SK, \"MSG#\") in reverse with Limit 50. A GSI on <code>GSI1PK = USER#id</code>, <code>GSI1SK = ROOM#…/MSG#…</code> serves rooms of a user and a user's messages.</p><p><b>Senior:</b> No time bucket is needed for size (no item collection limit without an LSI), but a very busy room still hits 1,000 write units a second per partition, so shard its key if needed. Items are capped at 400 KB and queries at 1 MB a page. The GSI is eventually consistent and has its own capacity, and a lagging GSI throttles table writes. Cost: 1.5 read units for the newest 50 eventually consistent, 3.0 strongly consistent; a Scan for the same \"by user\" question evaluated 8,462 items for 26 (542.5 units). Uniqueness and membership checks are conditional writes or a TransactWriteItems (up to 100 items, double cost, serializable). On-demand vs provisioned depends on how steady traffic is.</p>",
      must: ["PK/SK with typed prefixes, reverse Query", "Sort key unique per message", "GSI for the by-user patterns"], nice: ["Room and members in one query"], senior: ["Per-partition limits instead of size limits", "GSI eventual consistency and back-pressure", "Capacity numbers, Scan cost", "Conditional writes and transactions"], flags: ["\"Scan and filter by user\"", "\"Same as Cassandra, copy the tables\""], follow: ["How would you count unread messages per user?", "What changes with global tables?"] },
    { id: "qf-oe5", code: "C", label: "Comparison", diff: 3, prompt: "When would you argue against Cassandra?",
      model: "<p><b>Middle:</b> When the access patterns aren't known or keep changing, when the data is relational with joins, when you need multi-row transactions, or when the data is small. PostgreSQL is the better default there.</p><p><b>Senior:</b> Tie each objection to a mechanism. Every new query is a new table and a backfill; filtering and indexes without the partition key fan out across the cluster. Logged batches give atomicity without isolation and LWTs serialize only one partition at several round trips, so balances or inventory don't fit. Heavy updates and deletes produce tombstones and need repair within gc_grace_seconds. One dominant key caps throughput at its replicas. Small data still costs a three-node cluster, repairs and compaction tuning. Full-text search belongs in Elasticsearch. Argue for it when writes are high and steady, patterns are known, partitions stay bounded and multi-datacenter availability matters; and compare with DynamoDB on operations, limits (400 KB items, 1,000 writes a second per partition) and consistency control.</p>",
      must: ["Unknown/ad-hoc queries, joins, transactions, small data", "PostgreSQL as the default"], nice: ["Where Cassandra fits"], senior: ["Each objection tied to a mechanism", "Hot keys and tombstones", "DynamoDB as the managed alternative and its limits"], flags: ["\"Cassandra is always faster\"", "\"NoSQL doesn't scale for joins, so never use it\""], follow: ["Your team already runs Cassandra. When would you still add PostgreSQL?", "How would you migrate one access pattern out of Cassandra?"] }
  ];
  const WRONG = [
    ["Start with a messages table keyed by id, then add indexes for each query.", "That is relational thinking. Each index query without the partition key asks several nodes (34 to 96 ms on six nodes) where a table per query reads one partition in about 4 ms."],
    ["ALLOW FILTERING is fine if the result is small.", "The cost depends on how much is scanned, not returned: 5,807 rows read for 50, and every one of 100,000 rows read to return one."],
    ["Add ORDER BY created_at to get the newest messages.", "Order exists only inside a partition, as clustering order. Without the partition key, ORDER BY is refused."],
    ["Use a secondary index: Cassandra indexes are global.", "Legacy and SAI indexes are local to each node, so a query without the partition key fans out to cover the ring."],
    ["Big partitions make all reads slow.", "Slices took 2 to 4 ms at ten million rows. What suffers is whole-partition work and the load on its replicas: count(*) timed out, compaction rewrote 1.3 GB in one piece."],
    ["Add more nodes to fix a hot partition.", "A partition lives on its RF replicas; new nodes don't share its load. Change the key."],
    ["Use batches to make bulk writes faster.", "Multi-partition batches make one coordinator hold everything and are capped at 50 KiB. Batches are for atomicity across copies, or many rows of one partition."],
    ["A logged batch is a transaction.", "It guarantees all mutations eventually apply, not isolation: readers can see some of them first."],
    ["Materialized views keep the second table for me.", "They are disabled by default in 5.0 because views can drift from the base table undetectably."],
    ["DynamoDB scales automatically, so hot keys don't matter.", "One partition serves at most 3,000 read and 1,000 write units a second in any capacity mode."],
    ["Just read the GSI with ConsistentRead to be safe.", "DynamoDB refuses it: GSIs are eventually consistent only."],
    ["Put time and sender in the sort key: a user can't send two messages at once.",
     "They can, in the same second, and a put to an existing key overwrites without an error: our second message replaced the first. End the key with a unique message id."],
    ["Single-table design means every service shares one table.", "It means entities read together share a table and keys so each access pattern is one query. It is a tool with costs, not a rule."]
  ];

  Course.lesson({
    id: "m05-l12",
    setup() {
      segInit("qkD", qkD, v => { qkD = v; renderQk(); }); renderQk();
      segInit("bpO", bpO, v => { bpO = v; renderBp(); }); segInit("bpR", bpR, v => { bpR = v; renderBp(); }); renderBp();
      segInit("hpS", hpS, v => { hpS = v; renderHp(); }); segInit("hpR", hpR, v => { hpR = v; renderHp(); }); renderHp();
      segInit("bsN", bsN, v => { bsN = v; renderBs(); }); segInit("bsB", bsB, v => { bsB = v; renderBs(); }); segInit("bsK", bsK, v => { bsK = v; renderBs(); }); renderBs();
      segInit("apR", apR, v => { apR = v; renderAp(); }); segInit("apM", apM, v => { apM = v; renderAp(); }); renderAp();
      segInit("btV", btV, v => { btV = v; renderBt(); }); segInit("btR", btR, v => { btR = v; renderBt(); }); renderBt();
      $("#stQ").innerHTML = ST.map(s => '<button type="button" data-v="' + s[0] + '">' + esc(s[1]) + "</button>").join("");
      segInit("stQ", stQ, v => { stQ = v; renderSt(); }); renderSt();
      segInit("cuS", cuS, v => { cuS = v; renderCu(); }); segInit("cuR", cuR, v => { cuR = v; renderCu(); }); segInit("cuW", cuW, v => { cuW = v; renderCu(); }); segInit("cuG", cuG, v => { cuG = v; renderCu(); }); renderCu();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
