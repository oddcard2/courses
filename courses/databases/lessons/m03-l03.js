/* Lesson III.3 (m03-l03): MVCC in PostgreSQL and InnoDB.
 * Widgets: who sees which version (vis), does VACUUM give the space back (vac), autovacuum and wraparound
 * calculator (av), one hot row and a forgotten transaction (lt). vis, vac and lt are recorded; av computes the
 * documented PostgreSQL 18 formulas.
 * Every number comes from PostgreSQL 18.7 (docker postgres:18) and MySQL 8.4.13 (docker mysql:8.4) on 2026-12-20,
 * 4 vCPU VM, default settings.
 * vis: table acct (id, owner, balance), no index, four psql sessions; pageinspect heap_page_items after each step;
 *      the snapshots and query results shown are the recorded ones (the "new statement" at steps 1-2 is R's own).
 * vac: CREATE TABLE s (id bigint PRIMARY KEY, payload text) WITH (autovacuum_enabled = off), 1,000,000 rows of
 *      repeat('x', 100), VACUUM ANALYZE; then the change, pgstattuple, VACUUM, pgstattuple, VACUUM FULL. Pages read:
 *      SET max_parallel_workers_per_gather = 0; EXPLAIN (ANALYZE, BUFFERS) SELECT count(payload) FROM s. 2-3 runs.
 * lt:  PostgreSQL: counters (id int PRIMARY KEY, n bigint), one row, pgbench -c4 -j4 -T60 -P10 (T30 -P5 for the
 *      Read Committed cases) of UPDATE counters SET n = n + 1 WHERE id = 1, autovacuum at defaults; a second session
 *      held the transaction described. MySQL: the same table, 4 pymysql threads in autocommit; history list from
 *      information_schema.innodb_metrics (trx_rseg_history_len); undo size = undo_001 + undo_002. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }

  /* ---------------------------------------------------------------- who sees which version (vis), recorded */
  // Each version: [lp, row text, xmin, xmax, ctid]. done: transactions finished by this step and how.
  const V_A400 = [1, "alice 400", 774], V_B = [2, "bob 600", 774], V_A300 = [3, "alice 300", 775], V_C = [4, "carol 500", 776];
  const VIS = [
    { ev: "Transaction 774 inserts alice (400) and bob (600) and commits.",
      page: [[1, "alice 400", 774, 0, "(0,1)"], [2, "bob 600", 774, 0, "(0,2)"]],
      done: { 774: "c" }, R: null, N: { snap: "775:775:", rows: "alice 400, bob 600" } },
    { ev: "Session R starts a Repeatable Read transaction and reads. Its snapshot is fixed now: <code>775:775:</code>.",
      page: [[1, "alice 400", 774, 0, "(0,1)"], [2, "bob 600", 774, 0, "(0,2)"]],
      done: { 774: "c" }, R: { snap: "775:775:", rows: "alice 400, bob 600" }, N: { snap: "775:775:", rows: "alice 400, bob 600" } },
    { ev: "Session W (transaction 775) updates alice to 300 and does not commit. Then transaction 776 inserts carol (500) and commits.",
      page: [[1, "alice 400", 774, 775, "(0,3)"], [2, "bob 600", 774, 0, "(0,2)"], [3, "alice 300", 775, 0, "(0,3)"], [4, "carol 500", 776, 0, "(0,4)"]],
      done: { 774: "c", 776: "c" }, R: { snap: "775:775:", rows: "alice 400, bob 600" }, N: { snap: "775:777:775", rows: "alice 400, bob 600, carol 500" } },
    { ev: "W commits. Then transaction 777 deletes bob and commits.",
      page: [[1, "alice 400", 774, 775, "(0,3)"], [2, "bob 600", 774, 777, "(0,2)"], [3, "alice 300", 775, 0, "(0,3)"], [4, "carol 500", 776, 0, "(0,4)"]],
      done: { 774: "c", 775: "c", 776: "c", 777: "c" }, R: { snap: "775:775:", rows: "alice 400, bob 600" }, N: { snap: "778:778:", rows: "alice 300, carol 500" } },
    { ev: "<code>VACUUM (VERBOSE) acct</code> runs while R is still open.",
      page: [[1, "alice 400", 774, 775, "(0,3)"], [2, "bob 600", 774, 777, "(0,2)"], [3, "alice 300", 775, 0, "(0,3)"], [4, "carol 500", 776, 0, "(0,4)"]],
      done: { 774: "c", 775: "c", 776: "c", 777: "c" }, R: { snap: "775:775:", rows: "alice 400, bob 600" }, N: { snap: "778:778:", rows: "alice 300, carol 500" },
      vac: "tuples: 0 removed, 4 remain, 2 are dead but not yet removable\nremovable cutoff: 775, which was 3 XIDs old when operation ended" },
    { ev: "R commits. VACUUM runs again.",
      page: [[1, "redirect to 3", null, null, ""], [2, "unused", null, null, ""], [3, "alice 300", 775, 0, "(0,3)"], [4, "carol 500", 776, 0, "(0,4)"]],
      done: { 774: "c", 775: "c", 776: "c", 777: "c" }, R: null, N: { snap: "778:778:", rows: "alice 300, carol 500" },
      vac: "tuples: 2 removed, 2 remain, 0 are dead but not yet removable\nremovable cutoff: 778, which was 0 XIDs old when operation ended" }
  ];
  function parseSnap(s) { const p = s.split(":"); return { xmin: +p[0], xmax: +p[1], xip: p[2] ? p[2].split(",").map(Number) : [] }; }
  function xidVis(x, sn, done) {
    if (x >= sn.xmax) return [false, "had not finished when the snapshot was taken (" + x + " &#8805; xmax " + sn.xmax + ")"];
    if (sn.xip.indexOf(x) >= 0) return [false, "was still running (" + x + " is in the snapshot's in-progress list)"];
    if (done[x] === "c") return [true, "committed before the snapshot"];
    return [false, "aborted"];
  }
  let visS = 0, visR = 0;
  function renderVis() {
    const st = VIS[visS], who = visR === 0 ? st.R : st.N;
    $("#visE").innerHTML = "<b>Step " + (visS + 1) + ".</b> " + st.ev;
    let html = '<thead><tr><th scope="col">lp</th><th scope="col">version</th><th scope="col">xmin</th><th scope="col">xmax</th><th scope="col">ctid</th><th scope="col">' + (visR === 0 ? "R" : "new statement") + ' sees it?</th></tr></thead><tbody>';
    const reasons = [];
    st.page.forEach(v => {
      if (v[2] === null) {
        html += '<tr class="mv-gone"><td class="num">' + v[0] + "</td><td>" + v[1] + "</td><td></td><td></td><td></td><td>no row here</td></tr>";
        return;
      }
      let seen = "", cls = "";
      if (who) {
        const sn = parseSnap(who.snap);
        const a = xidVis(v[2], sn, st.done);
        let ok = a[0], why;
        if (!ok) why = "Not visible: its creator, " + v[2] + ", " + a[1];
        else if (!v[3]) why = "Visible: created by " + v[2] + ", which " + a[1] + "; nobody replaced it";
        else {
          const b = xidVis(v[3], sn, st.done);
          if (b[0]) { ok = false; why = "Not visible: " + v[3] + " replaced or deleted it and " + b[1]; }
          else why = "Visible: created by " + v[2] + ", which " + a[1] + "; " + v[3] + ", which replaced or deleted it, " + b[1];
        }
        seen = ok ? "yes" : "no";
        cls = ok ? "mv-yes" : "mv-no";
        reasons.push("<b>lp " + v[0] + " (" + v[1] + "):</b> " + why + ".");
      } else seen = "&#8212;";
      html += '<tr class="' + cls + '"><td class="num">' + v[0] + "</td><td>" + v[1] + '</td><td class="num">' + v[2] + '</td><td class="num">' + v[3] + "</td><td><code>" + v[4] + "</code></td><td>" + seen + "</td></tr>";
    });
    $("#visT").innerHTML = html + "</tbody>";
    if (who) {
      $("#visSnap").innerHTML = "Snapshot " + who.snap + " &middot; recorded result: " + who.rows;
      $("#visWhy").innerHTML = reasons.join("<br>") + (st.vac ? '<pre class="mv-out mv-in">' + esc(st.vac) + "</pre>" : "");
    } else {
      $("#visSnap").innerHTML = visR === 0 ? (visS === 0 ? "R has not started yet." : "R has ended.") : "";
      $("#visWhy").innerHTML = st.vac ? '<pre class="mv-out mv-in">' + esc(st.vac) + "</pre>" + (visS === 5 ? "With R gone, nothing can see alice 400 or bob 600. VACUUM removed both; item 1 stays as a redirect to item 3 (alice's chain started there), item 2 is free for reuse." : "") : "Pick the other reader to compare.";
    }
  }
  void V_A400; void V_B; void V_A300; void V_C;

  /* ---------------------------------------------------------------- does VACUUM give the space back (vac), recorded */
  // pages: heap pages; cells drawn: 1 cell = 2% of 17,242 pages. kind: what fills the cells.
  const VAC = [
    { name: "Delete every second row (id % 2 = 0)",
      st: [
        { pages: 17242, heap: 134.7, idx: 21.4, live: "500,000", dead: "500,000 (47.1%)", free: "0.6%", scan: "17,242", scanT: "", op: "DELETE 0.18-0.33 s", cells: [[50, "ld"]],
          why: "The deleted versions are still on every page: their <code>xmax</code> is set, nothing has removed them. Half of each page is dead." },
        { pages: 17242, heap: 134.7, idx: 21.4, live: "500,000", dead: "0", free: "48.8%", scan: "17,242", scanT: "43-67 ms", op: "VACUUM 0.15-0.22 s", cells: [[50, "lf"]],
          why: "VACUUM removed every dead version, and the file is exactly as big as before: the free space is spread over all pages, and only empty pages at the very end could be cut off. A full scan still reads all 17,242 pages. Then 500,000 new rows were inserted: the heap stayed 134.7 MB (the holes were reused) and the index grew to 32.1 MB." },
        { pages: 8621, heap: 67.4, idx: 10.7, live: "500,000", dead: "0", free: "0.6%", scan: "8,621", scanT: "38-56 ms", op: "VACUUM FULL 0.29-0.51 s", cells: [[25, "l"]],
          why: "VACUUM FULL wrote a new, packed copy of the table and rebuilt the index: half the size. It held an ACCESS EXCLUSIVE lock for the whole run, so even reads waited." }
      ] },
    { name: "Delete the newest half (id > 500000)",
      st: [
        { pages: 17242, heap: 134.7, idx: 21.4, live: "500,000", dead: "500,000 (47.1%)", free: "0.6%", scan: "17,242", scanT: "", op: "DELETE 0.20-0.25 s", cells: [[25, "l"], [25, "d"]],
          why: "The rows were inserted in id order, so the deleted ones fill the second half of the file." },
        { pages: 8621, heap: 67.4, idx: 21.4, live: "500,000", dead: "0", free: "0.6%", scan: "8,621", scanT: "29-30 ms", op: "VACUUM 0.06-0.08 s", cells: [[25, "l"]],
          why: "The one case plain VACUUM handles: the last 8,621 pages became completely empty, so it truncated the file (<code>truncated 17242 to 8621 pages</code>). The index did not shrink: 21.4 MB." },
        { pages: 8621, heap: 67.4, idx: 10.7, live: "500,000", dead: "0", free: "0.6%", scan: "8,621", scanT: "54 ms", op: "VACUUM FULL 0.27 s", cells: [[25, "l"]],
          why: "Nothing left to gain in the heap; the rewrite only rebuilt the index (21.4 to 10.7 MB)." }
      ] },
    { name: "Update every row",
      st: [
        { pages: 34483, heap: 269.4, idx: 42.9, live: "1,000,000", dead: "1,000,000 (47.1%)", free: "0.6%", scan: "34,483", scanT: "", op: "UPDATE 2.8-3.6 s", cells: [[50, "d"], [50, "l"]],
          why: "Every page was full, so the new versions went to new pages at the end: the table doubled, and the index doubled too (a new entry per version, since the pages differ)." },
        { pages: 34483, heap: 269.4, idx: 42.9, live: "1,000,000", dead: "0 to 1,682", free: "50.0-50.1%", scan: "34,483", scanT: "90-95 ms", op: "VACUUM 0.68-0.94 s", cells: [[50, "f"], [50, "l"]],
          why: "The dead versions are gone, but their pages are at the start of the file, with live pages after them: nothing to truncate. The table is permanently twice its size, and full scans take twice as long. A second full update reused the free half and the table stayed at 269.4 MB." },
        { pages: 17242, heap: 134.7, idx: 21.4, live: "1,000,000", dead: "0", free: "0.6%", scan: "17,242", scanT: "64-84 ms", op: "VACUUM FULL 0.73-0.83 s", cells: [[50, "l"]],
          why: "Back to the original size. Until the next full update, which will double it again: for a table updated like this, the doubled size is its natural size." }
      ] },
    { name: "Delete 99% (keep every hundredth row)",
      st: [
        { pages: 17242, heap: 134.7, idx: 21.4, live: "10,000", dead: "990,000 (93.2%)", free: "0.6%", scan: "17,242", scanT: "", op: "DELETE 0.32-0.45 s", cells: [[50, "sd"]],
          why: "Every page still holds about 58 versions, one of them live." },
        { pages: 17242, heap: 134.7, idx: 21.4, live: "10,000", dead: "0", free: "97.9%", scan: "17,242", scanT: "13-17 ms", op: "VACUUM 0.13-0.15 s", cells: [[50, "sf"]],
          why: "10,000 rows spread over 17,242 pages: 97.9% of the table is free space, and every page still holds one live row, so nothing can be truncated. A full scan reads all 17,242 pages to find 10,000 rows. The index also stays 21.4 MB." },
        { pages: 173, heap: 1.35, idx: 0.23, live: "10,000", dead: "0", free: "0.9%", scan: "173", scanT: "0.6-1.0 ms", op: "VACUUM FULL 37-46 ms", cells: [[1, "l"]],
          why: "The rewrite packed 10,000 rows into 173 pages: 1.35 MB instead of 134.7 MB, and the scan is 20 times faster. This is the case where a rewrite (or pg_repack) pays off." }
      ] }
  ];
  let vacC = 0, vacT = 1;
  const CELL_LABEL = { l: "live rows", d: "dead versions", f: "free space", ld: "half live, half dead", lf: "half live, half free", sd: "1% live, rest dead", sf: "1% live, rest free" };
  function renderVac() {
    const sc = VAC[vacC], s = sc.st[vacT];
    let cells = "";
    s.cells.forEach(c => { for (let i = 0; i < c[0]; i++) cells += '<i class="mv-c mv-c-' + c[1] + '"></i>'; });
    const legend = Array.from(new Set(s.cells.map(c => c[1]))).map(k => '<span class="mv-leg"><i class="mv-c mv-c-' + k + '"></i>' + CELL_LABEL[k] + "</span>").join("");
    $("#vacP").innerHTML = '<div class="mv-cells">' + cells + '</div><div class="mv-legend">' + legend + '<span class="mv-leg muted">1 cell = 345 pages (2% of the original table)</span></div>';
    $("#vacP").setAttribute("aria-label", "Heap: " + nf(s.pages) + " pages; " + s.cells.map(c => c[0] + " cells of " + CELL_LABEL[c[1]]).join(", "));
    $("#vacK").innerHTML =
      kpi("Heap", s.heap + " MB", nf(s.pages) + " pages", s.heap < 134.7 ? "mv-ok" : (s.heap > 134.7 ? "mv-bad" : "")) +
      kpi("Primary key", s.idx + " MB", s.idx > 21.4 ? "grew" : (s.idx < 21.4 ? "rebuilt smaller" : "unchanged")) +
      kpi("Live rows", s.live, "dead: " + s.dead) +
      kpi("Free space", s.free, "pgstattuple") +
      kpi("Pages a full scan reads", s.scan, s.scanT ? s.scanT + " (17,242 pages, 49-57 ms at the start)" : "17,242 pages, 49-57 ms at the start") +
      kpi("Operation", s.op);
    $("#vacWhy").innerHTML = s.why;
  }

  /* ---------------------------------------------------------------- autovacuum and wraparound calculator (av), computed */
  const AV_ROWS = [10000, 100000, 1000000, 10000000, 50000000, 100000000, 500000000, 1000000000, 2000000000];
  const AV_RATE = [1, 10, 100, 1000, 5000, 20000, 100000];
  const AV_SF = [0.2, 0.05, 0.01];
  const AV_X = [10, 100, 500, 2000, 10000, 50000];
  let avR = 4, avRt = 3, avS = 0, avX = 3;
  function dur(sec) {
    if (sec < 1) return "under a second";
    if (sec < 120) return Math.round(sec) + " s";
    if (sec < 7200) return Math.round(sec / 60) + " min";
    if (sec < 172800) return (sec / 3600).toFixed(1) + " h";
    if (sec < 3 * 365 * 86400) return (sec / 86400).toFixed(sec < 864000 ? 1 : 0) + " days";
    return Math.round(sec / 86400 / 365) + " years";
  }
  function renderAv() {
    const rows = AV_ROWS[avR], rate = AV_RATE[avRt], sf = AV_SF[avS], x = AV_X[avX];
    $("#avRowsO").textContent = nf(rows);
    $("#avRateO").textContent = nf(rate) + "/s";
    $("#avXO").textContent = nf(x) + "/s";
    const raw = 50 + sf * rows, thr = Math.min(100000000, raw), capped = raw > 100000000;
    const every = thr / rate;
    const freeze = 200000000 / x, warn = (2147483648 - 40000000) / x, stop = (2147483648 - 3000000) / x;
    $("#avK").innerHTML =
      kpi("Dead versions before autovacuum runs", nf(thr), capped ? "capped by autovacuum_vacuum_max_threshold (new in 18)" : "50 + " + sf + " &times; rows", thr > 1000000 ? "mv-warn" : "") +
      kpi("Time between autovacuum runs", dur(every), "at " + nf(rate) + " changes a second", every > 3600 ? "mv-warn" : "mv-ok") +
      kpi("Forced anti-wraparound vacuum every", dur(freeze), "200,000,000 ids") +
      kpi("Warnings start after", dur(warn), "if nothing is ever frozen") +
      kpi("Writes stop after", dur(stop), "if nothing is ever frozen", stop < 30 * 86400 ? "mv-bad" : "");
    let w = "";
    if (thr >= 1000000 && sf > 0.01) w = "At this size the table piles up " + nf(thr) + " dead versions between runs. Lower the scale factor for this table (<code>ALTER TABLE ... SET (autovacuum_vacuum_scale_factor = 0.01)</code>) or set a fixed <code>autovacuum_vacuum_threshold</code>. ";
    else if (thr >= 1000000) w = "Even at 0.01 the table piles up " + nf(thr) + " dead versions between runs. For a table this size set a scale factor of 0 and a fixed <code>autovacuum_vacuum_threshold</code>, or partition it so each partition is vacuumed on its own. ";
    else w = "Autovacuum keeps up comfortably at this size. ";
    w += "The wraparound clock counts write transactions in the whole cluster, not changes to this table: a run that freezes old versions resets it, and only a held horizon or a failing vacuum lets it run out.";
    $("#avWhy").innerHTML = w;
  }

  /* ---------------------------------------------------------------- one hot row, one forgotten transaction (lt), recorded */
  const LT = {
    pg: [
      { iv: 10, bars: [9846.9, 9656.8, 8666.2, 8176.2, 9670.0, 10045.8], tps: 9344,
        k: [["Dead versions kept", "1,594", "autovacuum ran; pruning keeps up", "mv-ok"], ["Lookup of the row by primary key", "2 pages", "0.03-0.04 ms", "mv-ok"], ["Table file after 60 s", "4.8 MB", "VACUUM then truncated it to 117 pages"]],
        why: "With nothing holding the horizon, page pruning and autovacuum remove old versions as fast as they appear. The counter stays a 2-page lookup." },
      { iv: 10, bars: [5638.4, 3365.3, 2757.3, 2183.9, 1932.9, 1826.6], tps: 2951,
        k: [["Dead versions kept", "177,048", "VACUUM: dead but not yet removable", "mv-bad"], ["Lookup of the row by primary key", "959 pages", "2.8-3.9 ms, for every new reader", "mv-bad"], ["The old transaction's own read", "914 pages", "2.5-3.5 ms (third run)"], ["Table file after 60 s", "7.5 MB", "stays after cleanup: the live row is on the last page"]],
        why: "The idle Repeatable Read session holds a snapshot (<code>backend_xmin</code> set), so no version created after it can be removed. Every update walks a longer chain of dead versions to find the current one, and so does every reader, old or new. Throughput fell 68% over the minute; latency rose from 0.7 to 2.2 ms. After <code>COMMIT</code>, one VACUUM removed all 177,048 versions." },
      { iv: 5, bars: [10245.9, 10129.1, 9184.9, 7374.4, 8934.9, 9062.2], tps: 9157,
        k: [["Dead versions kept", "0 after VACUUM", "1,474 removed", "mv-ok"], ["Lookup of the row by primary key", "2 pages", "0.02-0.03 ms", "mv-ok"], ["Idle session in pg_stat_activity", "no backend_xmin", "and no backend_xid"]],
        why: "Between statements, a Read Committed transaction that has only read holds no snapshot and has no transaction id. It is idle in transaction, but it holds nothing back. (A long-running query in it would hold its snapshot while it runs.)" },
      { iv: 5, bars: [6399.3, 3419.4, 2706.2, 2469.0, 2088.2], tps: 3208,
        k: [["Dead versions kept", "96,237", "in 30 s; dead but not yet removable", "mv-bad"], ["Lookup of the row by primary key", "522 pages", "1.8-2.0 ms", "mv-bad"], ["Idle session in pg_stat_activity", "backend_xid set", "it inserted one row elsewhere"]],
        why: "This transaction inserted one row into a different table and went idle. Having a transaction id is enough: until it ends, it might still commit, so every snapshot must treat it as in progress, and no version newer than it can be removed, in any table." }
    ],
    my: [
      { iv: 10, bars: [2318, 2314, 2211, 2232, 2144, 2190], tps: 2235,
        k: [["History list length", "122-282", "purge keeps up", "mv-ok"], ["Fresh read of the row", "0.15-0.3 ms", "", "mv-ok"], ["Undo tablespaces", "32 MB", "unchanged"]],
        why: "Purge discards each update's undo shortly after commit. The rate (about 2,200 updates a second) is set by flushing the redo and binary logs at every commit, not by MVCC." },
      { iv: 10, bars: [2072, 2105, 2129, 2135, 2221, 2206], tps: 2144,
        k: [["History list length", "128,676", "after 60 s; about 21,000 more every 10 s", "mv-bad"], ["Fresh read of the row", "0.2-0.4 ms", "takes the current row", "mv-ok"], ["The old read view's read", "58-70 ms", "rebuilt from ~130,000 undo records", "mv-bad"], ["Undo tablespaces", "32 &#8594; 96 MB", "still 96 MB after purge"]],
        why: "Writers don't notice: they change the current row in place. Purge can't discard any undo newer than the idle read view, so the history list grows by one entry per transaction. The only reader that pays is the old transaction itself, which applies undo records one by one to get back to the value it may see. After <code>COMMIT</code>, purge emptied the list in 0.5-1.0 s." },
      { iv: 5, bars: [2222, 2190, 2168, 2110, 2221, 2185], tps: 2183,
        k: [["History list length", "13-278", "", "mv-ok"], ["That session's next read", "0.17-0.49 ms", "sees the current value", "mv-ok"]],
        why: "Under Read Committed each statement gets a new read view and drops it at the end, so an idle transaction holds none." },
      { iv: 5, bars: [2605, 2700, 2468, 2447, 2571, 2279], tps: 2512,
        k: [["History list length", "28-309", "", "mv-ok"], ["That session's next read", "0.15-0.33 ms", "sees the current value", "mv-ok"]],
        why: "Different from PostgreSQL: an open InnoDB transaction that wrote but holds no read view does not stop purge, because purge only has to keep undo that some read view could need. (It still holds its row locks.)" }
    ]
  };
  let ltE = 0, ltM = 1;
  function renderLt() {
    const d = (ltE ? LT.my : LT.pg)[ltM];
    const max = ltE ? 3000 : 11000;
    $("#ltRows").innerHTML = d.bars.map((b, i) =>
      '<div class="ap-row ' + (b < max * 0.45 ? "mv-badrow" : "") + '"><div class="ap-name"><b>' + (i * d.iv) + "-" + ((i + 1) * d.iv) + ' s</b><span class="ap-sub">updates per second</span></div>' +
      '<div class="ap-bar"><i style="width:' + Math.max(2, 100 * b / max).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + nf(b) + "</span></div></div>").join("");
    $("#ltK").innerHTML = kpi("Average over the run", nf(d.tps) + " updates/s", ltE ? "MySQL 8.4" : "PostgreSQL 18") + d.k.map(k => kpi(k[0], k[1], k[2], k[3])).join("");
    $("#ltWhy").innerHTML = d.why;
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["MVCC in one sentence?", "Writers create new row versions instead of overwriting in a way readers can see; each reader uses a snapshot to pick the version that was committed when the snapshot was taken, so readers and writers don't block each other."],
    ["Where do old versions live in PostgreSQL? In InnoDB?", "PostgreSQL: in the table (heap), next to the current version, until VACUUM removes them. InnoDB: the row is updated in place; old values go to the undo log, and readers rebuild old versions from it."],
    ["What are xmin and xmax?", "Transaction ids in every PostgreSQL tuple header: xmin created the version, xmax deleted it or replaced it with a newer one (0 if none). An UPDATE sets xmax on the old version and writes a new one with the same xid as xmin."],
    ["What is in a PostgreSQL snapshot?", "xmin (oldest transaction still running), xmax (one past the newest finished one) and xip (ids in between still running). An id is visible if it is below xmax, not in xip, and committed. pg_current_snapshot() prints xmin:xmax:xip."],
    ["When does a dead version become removable?", "When it is older than the xmin horizon: the oldest snapshot or transaction id still in use anywhere in the cluster. VACUUM VERBOSE prints it as 'removable cutoff' and counts the rest as 'dead but not yet removable'."],
    ["What does plain VACUUM do?", "Removes dead versions and their index entries, records free space in the free space map, sets visibility-map bits, freezes old versions, updates statistics, and truncates empty pages at the end of the file. It does not block reads or writes."],
    ["Does VACUUM return space to the OS?", "Only empty pages at the end of the table. Deleting half the rows of a 134.7 MB table left it at 134.7 MB (48.8% free, reused by later inserts). VACUUM FULL, CLUSTER or pg_repack rewrite the table to shrink it; VACUUM FULL blocks reads and writes."],
    ["When does autovacuum vacuum a table?", "When dead tuples exceed min(100,000,000, 50 + 0.2 x rows) in PostgreSQL 18, or inserts exceed their own threshold. Big tables wait long at the default 0.2: lower the per-table scale factor."],
    ["What is transaction ID wraparound?", "PostgreSQL xids are 32-bit and compared modulo 2^32: only about 2.1 billion ids are 'in the past'. A version that is never frozen would eventually appear to be in the future and vanish. Freezing marks old versions as visible to everyone."],
    ["What are the wraparound limits?", "Forced anti-wraparound autovacuum at age 200 million (autovacuum_freeze_max_age); failsafe at 1.6 billion; warnings 40 million ids before the limit; writes refused 3 million before it. Reads still work; a database-wide VACUUM fixes it."],
    ["What is an InnoDB read view?", "InnoDB's snapshot: the active transaction ids when it was made, the smallest of them and the next id to be assigned. A row whose DB_TRX_ID is invisible is rebuilt via DB_ROLL_PTR from undo records until a visible version is reached."],
    ["What does InnoDB purge do?", "Background threads walk the history list (committed transactions' update undo) and, for undo older than the oldest read view, remove delete-marked rows and index entries and free the undo. History list length shows how far behind it is."],
    ["Why is a long transaction dangerous in PostgreSQL?", "Its snapshot or xid holds the horizon for the whole cluster: no newer dead version can be removed. Recorded: a hot counter's updates fell from ~9,000 to ~1,800 per second in a minute and a 1-row lookup read 959 pages."],
    ["Why is a long transaction dangerous in InnoDB?", "Its read view stops purge: the history list grows (to 128,676 in a minute), undo tablespaces grow (32 to 96 MB) and the old transaction's own reads rebuild versions from undo (58-70 ms for one row). Writers are not slowed."],
    ["Does an idle Read Committed transaction hold the horizon?", "PostgreSQL: not if it has only read (no snapshot between statements); yes once it has written (its xid). InnoDB: no, under Read Committed it keeps no read view, even after writing."],
    ["What else holds PostgreSQL's horizon?", "Replication slots (logical or physical) whose consumer is behind, standbys with hot_standby_feedback = on, prepared transactions, long pg_dump runs, long queries. Look in pg_stat_activity, pg_replication_slots and pg_prepared_xacts."]
  ];

  const QS = [
    { id: "mv-1", type: "single", diff: 1,
      stem: "<p>In PostgreSQL, what does <code>UPDATE accounts SET balance = 300 WHERE id = 1</code> do to the table?</p>",
      options: [
        ["Overwrites the row in place and copies the old value to an undo log.", "That is InnoDB's design."],
        ["Locks the row so that readers wait until the transaction ends.", "Readers don't wait under MVCC; they read the old version."],
        ["Sets <code>xmax</code> on the current version and writes a new version whose <code>xmin</code> is the updating transaction.", "Correct. Recorded: alice 400 got xmax 775 and alice 300 appeared at (0,3) with xmin 775."],
        ["Deletes the old version immediately and inserts the new one.", "The old version stays until VACUUM, because older snapshots may need it."]
      ], correct: [2],
      explain: "<p>An UPDATE is a delete plus an insert of a new version. The old version stays on the page until no snapshot can see it.</p>" },
    { id: "mv-2", type: "code", diff: 2,
      stem: "<p>A snapshot reads <code>775:777:775</code>. Which transactions' changes can it see?</p><pre><code>774  committed long ago\n775  still running\n776  committed before the snapshot\n777  committed after the snapshot</code></pre>",
      options: [
        ["774 and 776.", "Correct. 775 is in the in-progress list; 777 is at or above xmax."],
        ["Only 774.", "776 is below xmax and not in the list, so its commit counts."],
        ["774, 776 and 777, because 777 has committed by now.", "777 is at or above xmax: it had not finished when the snapshot was taken, and it stays invisible to this snapshot."],
        ["774, 775 and 776.", "775 was running, so its changes are invisible."]
      ], correct: [0],
      explain: "<p>Visible means: below xmax, not in xip, committed. That snapshot saw alice 400 (775's update invisible) and carol (776).</p>" },
    { id: "mv-3", type: "single", diff: 1,
      stem: "<p>You delete every second row of a 135 MB PostgreSQL table and run plain <code>VACUUM</code>. What happens to the file size?</p>",
      options: [
        ["It drops to about 67 MB.", "Only a rewrite does that; VACUUM can only cut empty pages off the end."],
        ["It stays 135 MB; about half of it is free space that new rows will reuse.", "Correct. Recorded: 134.7 MB before and after, 48.8% free; 500,000 new rows then fit without growing it."],
        ["It grows, because VACUUM writes a new copy.", "That is VACUUM FULL, and it shrinks the table."],
        ["It stays 135 MB until the next checkpoint, then shrinks.", "Checkpoints don't change table sizes."]
      ], correct: [1],
      explain: "<p>Plain VACUUM returns space to the operating system only when pages at the end of the file are completely empty.</p>" },
    { id: "mv-4", type: "single", diff: 2,
      stem: "<p>Which of these lets PostgreSQL's plain <code>VACUUM</code> shrink the table file?</p>",
      options: [
        ["Deleting the 99% of rows that are not multiples of 100.", "Every page keeps one live row; recorded: still 134.7 MB, 97.9% free."],
        ["Updating every row once.", "That doubles the table, and VACUUM can't truncate it (the live versions are at the end)."],
        ["Running VACUUM twice in a row.", "The second run finds nothing more to do."],
        ["Deleting the newest half of the rows of a table loaded in key order.", "Correct. The last half of the pages became empty: 'truncated 17242 to 8621 pages'."]
      ], correct: [3],
      explain: "<p>Truncation needs whole empty pages at the end of the file and a brief exclusive lock.</p>" },
    { id: "mv-5", type: "single", diff: 2,
      stem: "<p>A hot counter row is updated thousands of times a second. Someone opens a Repeatable Read transaction in psql, runs one SELECT and goes to lunch. What happens in PostgreSQL?</p>",
      options: [
        ["Nothing: a read-only transaction holds no locks, so it can't affect writers.", "It holds no locks, but its snapshot holds the cleanup horizon."],
        ["Its snapshot keeps every new version from being removed; updates slow down as the version chain grows.", "Correct. Recorded: 5,638 updates/s in the first 10 s, 1,827 in the sixth; a 1-row lookup read 959 pages."],
        ["Writers block until the transaction ends.", "Writers don't wait for readers under MVCC."],
        ["PostgreSQL cancels the transaction after a minute.", "Only if you configured idle_in_transaction_session_timeout or transaction_timeout; both are off by default."]
      ], correct: [1],
      explain: "<p>The horizon is cluster-wide: the idle snapshot keeps dead versions in every table, and hot rows suffer most.</p>" },
    { id: "mv-6", type: "single", diff: 3,
      stem: "<p>The same hot counter in MySQL 8.4 (InnoDB), with an idle <code>START TRANSACTION WITH CONSISTENT SNAPSHOT</code> session. What do you observe after a minute?</p>",
      options: [
        ["Update throughput drops by two thirds, as in PostgreSQL.", "InnoDB writers change the current row in place; recorded throughput was unchanged (about 2,150/s)."],
        ["Nothing anywhere: InnoDB has no cleanup horizon.", "Purge is held back exactly like VACUUM; the history list shows it."],
        ["The history list grows past 100,000 and the idle session's own read of the row takes tens of milliseconds.", "Correct. Recorded: history list 128,676; its read took 58-70 ms while a fresh read took 0.2 ms."],
        ["The table file doubles in size.", "The table holds one version per row; the undo tablespaces grow instead (32 to 96 MB)."]
      ], correct: [2],
      explain: "<p>InnoDB moves the cost to the old reader, which rebuilds old versions from undo, and to undo space. PostgreSQL makes every reader and writer of the affected rows pay.</p>" },
    { id: "mv-7", type: "multi", diff: 3,
      stem: "<p>Which of these can stop PostgreSQL's VACUUM from removing dead versions? Select all that apply.</p>",
      options: [
        ["A logical replication slot whose consumer has been switched off.", "Correct. The slot's catalog_xmin and xmin hold the horizon (and WAL piles up)."],
        ["A standby with <code>hot_standby_feedback = on</code> running a two-hour report.", "Correct. The standby reports its oldest snapshot to the primary."],
        ["A Read Committed transaction that ran one SELECT and has been idle for an hour.", "Between statements it holds no snapshot and has no xid; recorded: no backend_xmin, no effect."],
        ["A prepared transaction that was never committed.", "Correct. It keeps its xid until COMMIT PREPARED or ROLLBACK PREPARED, across restarts."],
        ["A long pg_dump.", "Correct. It runs in one Repeatable Read transaction."]
      ], correct: [0, 1, 3, 4],
      explain: "<p>Anything that holds an old snapshot or an old transaction id holds the horizon: pg_stat_activity, pg_replication_slots and pg_prepared_xacts show them.</p>" },
    { id: "mv-8", type: "single", diff: 2,
      stem: "<p>A 50-million-row table gets 1,000 updates per second. With PostgreSQL's default <code>autovacuum_vacuum_scale_factor</code> of 0.2, roughly how often will autovacuum vacuum it?</p>",
      options: [
        ["About every 3 hours: it waits for about 10 million dead versions.", "Correct. 50 + 0.2 x 50,000,000 = 10,000,050 dead tuples; at 1,000 a second that is 2.8 hours."],
        ["Every minute, because autovacuum_naptime is 1 minute.", "The naptime is how often the launcher checks, not how often a table is vacuumed."],
        ["About every 8 minutes.", "That is the result with a scale factor of 0.01 (500,050 dead tuples)."],
        ["Never: tables over 10 million rows need manual VACUUM.", "There is no such limit; PostgreSQL 18 caps the threshold at 100 million dead tuples."]
      ], correct: [0],
      explain: "<p>Lower the scale factor per table for large, busy tables, and raise the cost limit if autovacuum is throttled.</p>" },
    { id: "mv-9", type: "single", diff: 2,
      stem: "<p>Your PostgreSQL logs say <code>ERROR: database is not accepting commands that assign new transaction IDs to avoid wraparound data loss</code>. Which statement is right?</p>",
      options: [
        ["Data has already been lost; restore from backup.", "No data is lost: the stop exists to prevent loss."],
        ["You must shut down and use single-user mode.", "Not since PostgreSQL 14: VACUUM can run normally."],
        ["Increasing autovacuum_freeze_max_age will make the error go away.", "That setting only decides when anti-wraparound vacuums start; the limit itself is fixed."],
        ["Reads still work; writes return once a database-wide VACUUM has frozen old versions, after you remove whatever holds the horizon.", "Correct. In the lab SELECT worked during the stop and autovacuum cleared it in about 80 seconds on empty databases."]
      ], correct: [3],
      explain: "<p>Find the horizon holder first (old transactions, slots, prepared transactions), or the VACUUM can't freeze anything.</p>" },
    { id: "mv-10", type: "single", diff: 1,
      stem: "<p>Why does InnoDB have no transaction ID wraparound problem?</p>",
      options: [
        ["It freezes rows during purge.", "InnoDB has no freezing at all."],
        ["Its transaction ids are 48 bits wide and never reused.", "Correct. DB_TRX_ID is 6 bytes; at a million transactions a second it would take about 9 years to use 2^48."],
        ["It restarts the counter at every server restart.", "Ids keep increasing across restarts."],
        ["Because it keeps old versions in undo instead of the table.", "Where versions live is unrelated; PostgreSQL's 32-bit ids are the cause there."]
      ], correct: [1],
      explain: "<p>PostgreSQL saves 4 bytes per id in every tuple header and pays with freezing; InnoDB spends the bytes and never wraps.</p>" }
  ];

  const OES = [
    { id: "mv-oe-1", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "How does MVCC work? Explain it for PostgreSQL and for InnoDB.",
      model: "<h4>Middle answer</h4><p>MVCC keeps several versions of a row so that readers see a consistent snapshot without blocking writers. Each version records which transaction created it, and each reader has a snapshot that says which transactions were committed when it started; the reader picks the newest version committed for its snapshot. Old versions are cleaned up later: VACUUM in PostgreSQL, purge in InnoDB.</p><h4>Senior points</h4><p>PostgreSQL stores every version in the table. Each tuple has xmin (creator) and xmax (deleter or replacer); an UPDATE sets xmax on the old version and inserts a new one. A snapshot is xmin:xmax:xip, and an id is visible if it is below xmax, not in xip, and committed according to pg_xact (cached in hint bits). VACUUM removes versions older than the oldest snapshot in the cluster, the xmin horizon.</p><p>InnoDB updates the clustered row in place and writes the old values to the undo log; each row has DB_TRX_ID and DB_ROLL_PTR. A read view lists the transactions active when it was created; a reader that finds an invisible DB_TRX_ID follows the roll pointer and applies undo records until it reaches a visible version. Purge drops undo older than the oldest read view. Consequences: PostgreSQL tables bloat and need VACUUM, but rollback is instant; InnoDB tables stay compact, but old readers pay to rebuild versions and undo grows when purge is blocked. Secondary indexes in InnoDB are not versioned; PostgreSQL's point at tuples and avoid new entries on HOT updates.</p>",
      must: ["Versions plus snapshots; readers don't block writers.", "Where old versions live in each engine (heap vs undo).", "Who cleans up: VACUUM vs purge."],
      nice: ["xmin/xmax and DB_TRX_ID/DB_ROLL_PTR by name."],
      senior: ["The horizon: the oldest snapshot limits cleanup in both engines.", "Consequences of each design (bloat, rollback cost, old readers paying)."],
      flags: ["Says MVCC means no locks at all (writers still lock rows).", "Thinks PostgreSQL uses an undo log."],
      follow: ["What does a PostgreSQL snapshot contain?", "Why is a long transaction dangerous?"] },
    { id: "mv-oe-2", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Does VACUUM return space to the operating system? What do you do if you need the space back?",
      model: "<h4>Middle answer</h4><p>Usually not. Plain VACUUM marks dead space as free so that new rows reuse it; the file only shrinks if whole pages at the end of the table are empty. To get the space back you rewrite the table with VACUUM FULL or pg_repack.</p><h4>Senior points</h4><p>Recorded on a 1,000,000-row, 134.7 MB table: deleting every second row and vacuuming left 134.7 MB with 48.8% free, and 500,000 new rows fit without growth; deleting the newest half let VACUUM truncate it to 67.4 MB, because the empty pages were at the end; updating every row doubled it to 269.4 MB permanently. Indexes didn't shrink in any case. VACUUM FULL rewrites table and indexes but takes an ACCESS EXCLUSIVE lock for the whole run and needs space for a second copy; pg_repack or pg_squeeze copy online and lock briefly; REINDEX CONCURRENTLY for indexes. Before shrinking, ask whether the space will be reused anyway: an updated table's natural size includes room for new versions. To avoid the problem, partition data you delete by age and drop partitions, and keep autovacuum and the horizon healthy so bloat doesn't accumulate.</p>",
      must: ["Only trailing empty pages are returned.", "Free space is reused inside the table.", "VACUUM FULL (or pg_repack) to shrink, with the lock trade-off."],
      nice: ["Indexes bloat too: REINDEX CONCURRENTLY."],
      senior: ["Whether shrinking is worth it (reuse, natural size).", "Partitioning to delete by dropping."],
      flags: ["Says VACUUM shrinks tables.", "Recommends VACUUM FULL on a busy table without mentioning the lock."],
      follow: ["How do you measure bloat?", "Why didn't the index shrink after deleting 99% of the rows?"] },
    { id: "mv-oe-3", code: "D", label: "Design / debugging", diff: 3,
      prompt: "A queue table in PostgreSQL gets slower every hour although its row count stays small. How do you investigate?",
      model: "<h4>Middle answer</h4><p>Probably dead row versions piling up. Check n_dead_tup and last_autovacuum in pg_stat_user_tables, run VACUUM VERBOSE and see whether it says rows are dead but not yet removable. If they are, something holds the horizon, typically a long or idle transaction: find it in pg_stat_activity and end it.</p><h4>Senior points</h4><p>VACUUM VERBOSE separates the two causes: 'N are dead but not yet removable' with a removable cutoff thousands or millions of XIDs old means the horizon is held; a large 'removed' count means autovacuum just runs too rarely (lower the scale factor, raise the cost limit). Horizon holders: sessions ordered by age(backend_xmin) and age(backend_xid) (Repeatable Read snapshots, transactions that wrote, long queries, pg_dump), pg_replication_slots (xmin and catalog_xmin of an abandoned slot), pg_prepared_xacts, and standbys with hot_standby_feedback. A Read Committed session that has only read holds nothing. Fix the holder, then VACUUM; the table may stay large but the space is reused. Prevent: idle_in_transaction_session_timeout and transaction_timeout per application role, alerts on horizon age and slot lag, short transactions around queue processing (SELECT ... FOR UPDATE SKIP LOCKED in small batches, lesson III.4). In the recorded case one idle Repeatable Read session cut a hot row's update rate by two thirds within a minute.</p>",
      must: ["Dead versions and the horizon as the suspect.", "VACUUM VERBOSE or n_dead_tup to confirm.", "Find the holder in pg_stat_activity."],
      nice: ["Distinguish 'can't remove' from 'not vacuumed often enough'."],
      senior: ["Other holders: slots, prepared transactions, hot_standby_feedback.", "Timeouts and alerts to prevent recurrence."],
      flags: ["Goes straight to adding indexes or VACUUM FULL.", "Assumes read-only transactions are harmless in every case."],
      follow: ["What would you see in MySQL for the same problem?", "Why doesn't a Read Committed reader hold the horizon?"] },
    { id: "mv-oe-4", code: "W", label: "Why / mechanism", diff: 3,
      prompt: "What is transaction ID wraparound in PostgreSQL, and how is it prevented?",
      model: "<h4>Middle answer</h4><p>Transaction ids are 32-bit and wrap around. PostgreSQL compares them so that about 2 billion ids are in the past and 2 billion in the future; an old row would eventually look like it was created in the future and disappear. VACUUM prevents this by freezing old rows, marking them visible to everyone. Autovacuum does it automatically; if it can't, PostgreSQL warns and finally stops accepting writes.</p><h4>Senior points</h4><p>Each table tracks relfrozenxid and each database datfrozenxid; age() shows how many transactions ago. At autovacuum_freeze_max_age (200 million) autovacuum runs an aggressive anti-wraparound vacuum even when disabled, and it doesn't yield to lock conflicts; at vacuum_failsafe_age (1.6 billion) VACUUM drops index cleanup and throttling to finish. 40 million ids before the limit every xid-assigning statement warns; 3 million before it new xids are refused, reads still work, and since PostgreSQL 14 a normal database-wide VACUUM recovers. The lab reproduced the warning ('must be vacuumed within 3004000 transactions'), the stop after 3,999 more writes and autovacuum's recovery in about 80 s on empty databases; on large databases it takes hours. Real incidents come from a held horizon (old transaction, abandoned slot, prepared transaction) or a vacuum that never finishes, so monitor age(datfrozenxid) and the holders. Only write transactions consume ids. InnoDB avoids the problem with 48-bit ids.</p>",
      must: ["32-bit ids, the 2-billion window.", "Freezing by VACUUM.", "Warnings and the write stop."],
      nice: ["relfrozenxid, datfrozenxid and age()."],
      senior: ["autovacuum_freeze_max_age, failsafe, and that holders cause real incidents.", "Recovery without single-user mode since 14."],
      flags: ["Thinks wraparound corrupts data silently today.", "Suggests raising limits instead of fixing the vacuum."],
      follow: ["What would you alert on?", "Why doesn't MySQL have this problem?"] },
    { id: "mv-oe-5", code: "C", label: "Comparison", diff: 3,
      prompt: "Why is a long-running transaction dangerous, and does the danger differ between PostgreSQL and MySQL?",
      model: "<h4>Middle answer</h4><p>A long transaction keeps an old snapshot, so the database must keep every row version that the snapshot might need. In PostgreSQL VACUUM can't remove dead rows, so tables bloat and queries slow down; in MySQL purge can't discard undo, so the history list and undo space grow. It also holds its locks for the whole time.</p><h4>Senior points</h4><p>Recorded on a single hot row updated by 4 clients: in PostgreSQL an idle Repeatable Read session cut updates from about 9,000 to 1,800 per second within a minute, and a one-row lookup read 959 pages instead of 2, for every reader, because each walks the chain of dead versions; 177,048 versions were 'dead but not yet removable'. In InnoDB the writers were unaffected (about 2,150 per second either way) and fresh readers took 0.2 ms, but the history list reached 128,676, undo grew from 32 to 96 MB, and the old session's own read took 58-70 ms to rebuild the version from undo. What counts as long-running differs too: in PostgreSQL any transaction with a snapshot (Repeatable Read, a running query) or an xid (it wrote) holds the horizon, and so do replication slots, prepared transactions and hot_standby_feedback; a Read Committed session that only read does not. In InnoDB only read views hold purge: a Read Committed transaction that wrote and went idle did not. Mitigations: timeouts (idle_in_transaction_session_timeout, transaction_timeout, max_execution_time), monitoring horizon age and history list length, running reports and backups on replicas.</p>",
      must: ["Old snapshot keeps old versions; cleanup blocked.", "PostgreSQL: bloat and slower queries; InnoDB: history list and undo growth."],
      nice: ["Locks held as well."],
      senior: ["Who pays in each engine, with evidence.", "What exactly holds the horizon in each (snapshot vs xid vs read view; slots)."],
      flags: ["Says read-only transactions are always harmless.", "Says it only affects the tables the transaction touched."],
      follow: ["How would you find the transaction?", "How do you protect a production system against it?"] }
  ];

  const WRONG = [
    ["MVCC means the database uses no locks.", "Readers take no row locks; writers still lock the rows they change, and two updates of one row wait for each other (lesson III.4)."],
    ["PostgreSQL keeps old versions in an undo log.", "That is InnoDB. PostgreSQL keeps them in the table itself, with xmin and xmax in each tuple header, until VACUUM removes them."],
    ["VACUUM frees the disk space.", "Only pages at the end of the file. After deleting half the rows the table stayed 134.7 MB; only VACUUM FULL (or pg_repack) made it 67.4 MB."],
    ["VACUUM FULL is just a more thorough VACUUM; run it nightly.", "It rewrites the table under an ACCESS EXCLUSIVE lock that blocks reads and writes for the whole run, and the space is often reused anyway."],
    ["A read-only transaction can't hurt anyone.", "A Repeatable Read snapshot left open cut a hot row's update rate by two thirds in a minute in PostgreSQL and pushed InnoDB's history list to 128,676."],
    ["A long transaction only slows down the tables it touched.", "The horizon is cluster-wide in PostgreSQL (the counter table was slowed by a transaction that inserted into another table), and purge is instance-wide in InnoDB."],
    ["Autovacuum runs every minute, so dead rows never pile up.", "The launcher checks every minute; a table is vacuumed only past 50 + 0.2 x rows dead tuples: 10 million for a 50-million-row table."],
    ["Wraparound corrupts data, so we'll notice it from errors.", "PostgreSQL warns from 40 million ids before the limit and stops writes 3 million before it; reads keep working. Monitor age(datfrozenxid) long before."],
    ["InnoDB has no cleanup problem because it updates in place.", "Purge has the same horizon: an old read view keeps undo, grows the history list and undo tablespaces, and makes the old reader rebuild versions (58-70 ms for one row)."]
  ];

  Course.lesson({
    id: "m03-l03", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      $("#visS").innerHTML = VIS.map((s, i) => '<button type="button" data-v="' + i + '">' + (i + 1) + "</button>").join("");
      segInit("visS", visS, v => { visS = v; renderVis(); });
      segInit("visR", visR, v => { visR = v; renderVis(); });
      renderVis();
      segInit("vacC", vacC, v => { vacC = v; renderVac(); });
      segInit("vacT", vacT, v => { vacT = v; renderVac(); });
      renderVac();
      const ar = $("#avRows"), at = $("#avRate"), ax = $("#avX");
      ar.value = avR; at.value = avRt; ax.value = avX;
      ar.addEventListener("input", () => { avR = +ar.value; renderAv(); });
      at.addEventListener("input", () => { avRt = +at.value; renderAv(); });
      ax.addEventListener("input", () => { avX = +ax.value; renderAv(); });
      segInit("avSf", avS, v => { avS = v; renderAv(); });
      renderAv();
      segInit("ltE", ltE, v => { ltE = v; renderLt(); });
      segInit("ltM", ltM, v => { ltM = v; renderLt(); });
      renderLt();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
