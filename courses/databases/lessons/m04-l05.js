/* Lesson IV.5 (m04-l05): Zero-downtime schema migrations.
 * Widgets: what does this ALTER do (ddl), an index build under write traffic (ix), rename a column under traffic (ec),
 * backfill 10 million rows while the application writes (bf), how long will the backfill take (est),
 * int to bigint while the application writes, MySQL (ost).
 * Recorded on 2026-12-20 with PostgreSQL 18.7 (docker postgres:18) and MySQL 8.4.13 (docker mysql:8.4), default settings,
 * one 4 vCPU VM. Data: orders, 10,000,000 rows, id int primary key (PostgreSQL 616 MB + 214 MB pkey; InnoDB 479 MB).
 * ddl: PostgreSQL statements run in a transaction and rolled back; lock = pg_locks for the session; rewrite = relfilenode
 *      changed; scan = pg_stat_get_xact_numscans / tuples_returned; best of two runs. MySQL: ALGORITHM=INSTANT, then
 *      INPLACE LOCK=NONE, INPLACE LOCK=SHARED, COPY; the first accepted; each change undone afterwards.
 * ix:  pgbench -c 8 -j 4 -T 45 (UPDATE orders SET status = 'paid' WHERE id = random), --aggregate-interval=1,
 *      index built from second 10. Per second: [committed updates, slowest update in ms].
 * bf:  pgbench -c 4 -j 4 -R 2000 (same update), backfill UPDATE orders SET amount_cents = (total*100)::bigint from second 5,
 *      by id ranges with a commit per batch. Latency counted from the scheduled start (pgbench -R).
 * ost: 4 Python threads x 250 updates/s (pymysql), MODIFY id bigint NOT NULL from second 10; pt-online-schema-change 3.7
 *      (docker percona/percona-toolkit:3.7) with default options. Delay counted from the scheduled time.
 * est: computed from the bf medians; ec: a model, error texts from PostgreSQL 18 (lab Part E). */
(function () {
  const { $, css, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  const dur = (ms) => ms < 1 ? "&lt; 1 ms" : ms < 1000 ? (ms < 10 ? ms.toFixed(1) : nf(ms)) + " ms" : ms < 60000 ? (ms / 1000).toFixed(ms < 10000 ? 2 : 1) + " s" : (ms / 60000).toFixed(1) + " min";

  /* ------------------------------------------------ shared chart: bars = per-second throughput, line = slowest (log) */
  function chart(el, series, opt) {
    const W = 680, H = 250, L = 56, R = 56, T = 18, B = 34, n = series.length;
    const svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "diag", role: "img", "aria-label": opt.aria });
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot"), hotSoft = css("--hot-soft");
    const bw = (W - L - R) / n, x = (i) => L + i * bw;
    const ymax = opt.ymax, y = (v) => T + (1 - Math.min(v, ymax) / ymax) * (H - T - B);
    const lmin = 1, lmax = 100000, ly = (v) => T + (1 - (Math.log10(Math.max(lmin, Math.min(v, lmax))) - 0) / 5) * (H - T - B);
    svg.appendChild(svgEl("rect", { x: x(opt.w0), y: T, width: Math.max(2, (opt.w1 - opt.w0) * bw), height: H - T - B, fill: hotSoft }));
    const lab = svgEl("text", { x: x(opt.w0) + 4, y: T + 12, fill: ink, "font-size": 11 }); lab.textContent = opt.wlabel; svg.appendChild(lab);
    opt.ticks.forEach(t => {
      svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: line, "stroke-width": 1 }));
      const tx = svgEl("text", { x: L - 6, y: y(t) + 4, "text-anchor": "end", fill: muted, "font-size": 11 }); tx.textContent = nf(t); svg.appendChild(tx);
    });
    [[1, "1 ms"], [10, "10 ms"], [100, "100 ms"], [1000, "1 s"], [10000, "10 s"], [100000, "100 s"]].forEach(([v, t]) => {
      const tx = svgEl("text", { x: W - R + 6, y: ly(v) + 4, fill: hot, "font-size": 10.5 }); tx.textContent = t; svg.appendChild(tx);
    });
    series.forEach((p, i) => {
      if (p[0] > 0) svg.appendChild(svgEl("rect", { x: x(i) + 0.6, y: y(p[0]), width: Math.max(1, bw - 1.2), height: H - B - y(p[0]), fill: acc, opacity: 0.85 }));
      else svg.appendChild(svgEl("rect", { x: x(i) + 0.6, y: H - B - 3, width: Math.max(1, bw - 1.2), height: 3, fill: css("--bad") }));
    });
    let d = ""; series.forEach((p, i) => { if (p[1] > 0) d += (d ? "L" : "M") + (x(i) + bw / 2).toFixed(1) + " " + ly(p[1]).toFixed(1); });
    svg.appendChild(svgEl("path", { d, fill: "none", stroke: hot, "stroke-width": 1.8 }));
    for (let t = 0; t <= n; t += opt.xstep) {
      const tx = svgEl("text", { x: x(t), y: H - B + 16, "text-anchor": "middle", fill: muted, "font-size": 11 }); tx.textContent = t + " s"; svg.appendChild(tx);
    }
    const c1 = svgEl("text", { x: L, y: H - 3, fill: muted, "font-size": 11 }); c1.textContent = opt.ylabel; svg.appendChild(c1);
    const c2 = svgEl("text", { x: W - R, y: H - 3, fill: hot, "font-size": 11, "text-anchor": "end" }); c2.textContent = "slowest in the second (log)"; svg.appendChild(c2);
    el.innerHTML = ""; el.appendChild(svg);
  }

  /* ---------------------------------------------------------------- what does this ALTER do (ddl), recorded */
  const LOCKS = {
    AE: ["ACCESS EXCLUSIVE", "reads and writes", "zd-bad"],
    S: ["SHARE", "writes (reads go on)", "zd-warn"],
    SRE: ["SHARE ROW EXCLUSIVE on orders and customers", "writes on both tables", "zd-warn"],
    SUE: ["SHARE UPDATE EXCLUSIVE", "only other DDL and VACUUM", "zd-ok"] };
  const WORK = { c: "catalog only", s: "scans every row", r: "rewrites the table and every index" };
  const PG = [
    ["Add a nullable column", "ALTER TABLE orders ADD COLUMN discount numeric;", "AE", "c", 0.3, "Only the catalog changes; existing rows simply don't have the column and read as NULL. Safe, as long as the lock is granted at once: run it with a lock timeout."],
    ["Add a column with a constant default", "ALTER TABLE orders ADD COLUMN source text NOT NULL DEFAULT 'web';", "AE", "c", 0.5, "Since PostgreSQL 11 the default is stored once in the catalog and returned for old rows, so even NOT NULL DEFAULT is instant. Before version 11 this rewrote the table."],
    ["Add a column with a volatile default", "ALTER TABLE orders ADD COLUMN token uuid DEFAULT gen_random_uuid();", "AE", "r", 17582.7, "Each row needs its own value, so every row is rewritten under ACCESS EXCLUSIVE. Instead: add the column with no default, set the default for new rows (catalog only), backfill old rows in batches."],
    ["Add a STORED generated column", "ALTER TABLE orders ADD COLUMN total_cents bigint\n  GENERATED ALWAYS AS ((total * 100)::bigint) STORED;", "AE", "r", 11607.1, "A stored generated column is computed and written for every existing row: a full rewrite."],
    ["Add a VIRTUAL generated column (PostgreSQL 18)", "ALTER TABLE orders ADD COLUMN total_cents bigint\n  GENERATED ALWAYS AS ((total * 100)::bigint) VIRTUAL;", "AE", "c", 1.0, "PostgreSQL 18 computes virtual generated columns when read (and makes VIRTUAL the default), so adding one touches only the catalog."],
    ["Drop a column", "ALTER TABLE orders DROP COLUMN note;", "AE", "c", 0.4, "The column is marked dropped in the catalog; its bytes stay in the rows until each row is updated or the table is rewritten. Instant, but it breaks every query that still names the column: drop only after the code stopped using it."],
    ["Rename a column", "ALTER TABLE orders RENAME COLUMN note TO comment;", "AE", "c", 0.5, "Instant for the database, breaking for the application: old code fails the moment it commits. Use expand and contract unless you can stop the application."],
    ["Set a default for new rows", "ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'new';", "AE", "c", 1.0, "Catalog only. Existing rows are not touched."],
    ["int to bigint", "ALTER TABLE orders ALTER COLUMN id TYPE bigint;", "AE", "r", 9444.7, "Every stored value changes size, so the table and all its indexes are rewritten while reads and writes wait. Instead: a new bigint column filled by a trigger and batches, a unique index built concurrently, and a short swap."],
    ["Widen a varchar", "ALTER TABLE orders ALTER COLUMN note TYPE varchar(200);", "AE", "c", 0.4, "Every value that fit in 50 characters fits in 200, and the storage format is the same: catalog only."],
    ["varchar to text", "ALTER TABLE orders ALTER COLUMN note TYPE text;", "AE", "c", 0.4, "varchar and text store values the same way: catalog only."],
    ["Narrow a varchar", "ALTER TABLE orders ALTER COLUMN note TYPE varchar(10);", "AE", "r", 10351.6, "Every value has to be checked against the new limit, and PostgreSQL rewrites the table to do it. Safer: a CHECK (length(note) <= 10) NOT VALID, VALIDATE, and change the type only if you must."],
    ["text to varchar(20)", "ALTER TABLE orders ALTER COLUMN status TYPE varchar(20);", "AE", "r", 9519.7, "Same as narrowing: the length limit is new, so the table is rewritten."],
    ["numeric(10,2) to numeric(12,2)", "ALTER TABLE orders ALTER COLUMN total TYPE numeric(12,2);", "AE", "c", 0.5, "More digits before the point, same scale: every stored value is still valid as it is. Catalog only."],
    ["numeric(10,2) to numeric(12,3)", "ALTER TABLE orders ALTER COLUMN total TYPE numeric(12,3);", "AE", "r", 11250.9, "A new scale changes every stored value (12.50 becomes 12.500), so the table is rewritten."],
    ["timestamptz to timestamp, session in UTC", "SET TimeZone = 'UTC';\nALTER TABLE orders ALTER COLUMN created_at TYPE timestamp;", "AE", "c", 0.5, "In UTC the stored microseconds mean the same in both types, so PostgreSQL 12 and later skip the rewrite."],
    ["timestamptz to timestamp, session in Asia/Yerevan", "SET TimeZone = 'Asia/Yerevan';\nALTER TABLE orders ALTER COLUMN created_at TYPE timestamp;", "AE", "r", 10214.4, "In any other time zone each value is converted to local time, so the same statement rewrites the table. The session setting of whoever runs the migration decides."],
    ["SET NOT NULL", "ALTER TABLE orders ALTER COLUMN customer_id SET NOT NULL;", "AE", "s", 777.8, "Reads all 10 million rows to prove there is no NULL, holding ACCESS EXCLUSIVE for the scan. Instead: a NOT NULL ... NOT VALID constraint and VALIDATE (PostgreSQL 18), or a valid CHECK first."],
    ["SET NOT NULL with a valid CHECK (col IS NOT NULL)", "ALTER TABLE orders ADD CONSTRAINT cust_nn\n  CHECK (customer_id IS NOT NULL) NOT VALID;\nALTER TABLE orders VALIDATE CONSTRAINT cust_nn;\n-- then:\nALTER TABLE orders ALTER COLUMN customer_id SET NOT NULL;", "AE", "c", 0.8, "PostgreSQL 12 and later use a validated CHECK constraint as proof and skip the scan. The time shown is the final SET NOT NULL; the VALIDATE before it scanned under a weak lock."],
    ["NOT NULL ... NOT VALID (PostgreSQL 18)", "ALTER TABLE orders ADD CONSTRAINT cust_nn2\n  NOT NULL customer_id NOT VALID;", "AE", "c", 0.9, "New in PostgreSQL 18: the constraint is enforced for new rows at once, without checking old ones."],
    ["VALIDATE a NOT NULL constraint (PostgreSQL 18)", "ALTER TABLE orders VALIDATE CONSTRAINT cust_nn2;", "SUE", "s", 734.0, "The same scan as SET NOT NULL, under a lock that lets reads and writes continue."],
    ["Add a CHECK constraint", "ALTER TABLE orders ADD CONSTRAINT total_nonneg CHECK (total >= 0);", "AE", "s", 1019.8, "Scans every row under ACCESS EXCLUSIVE. Split it: NOT VALID, then VALIDATE."],
    ["Add a CHECK ... NOT VALID", "ALTER TABLE orders ADD CONSTRAINT total_nonneg\n  CHECK (total >= 0) NOT VALID;", "AE", "c", 0.9, "Recorded and enforced for new and updated rows, old rows not checked."],
    ["VALIDATE a CHECK constraint", "ALTER TABLE orders VALIDATE CONSTRAINT total_nonneg;", "SUE", "s", 966.7, "The scan, under SHARE UPDATE EXCLUSIVE: the application keeps reading and writing."],
    ["Add a foreign key", "ALTER TABLE orders ADD CONSTRAINT orders_cust_fk\n  FOREIGN KEY (customer_id) REFERENCES customers (id);", "SRE", "s", 2600.6, "Checks every row against customers and blocks writes on both tables while it does."],
    ["Add a foreign key NOT VALID", "ALTER TABLE orders ADD CONSTRAINT orders_cust_fk\n  FOREIGN KEY (customer_id) REFERENCES customers (id) NOT VALID;", "SRE", "c", 0.5, "Takes the same locks, but only for half a millisecond; new rows are checked from now on."],
    ["VALIDATE a foreign key", "ALTER TABLE orders VALIDATE CONSTRAINT orders_cust_fk;", "SUE", "s", 2205.1, "The check of old rows runs under SHARE UPDATE EXCLUSIVE on orders and ROW SHARE on customers: neither table stops."],
    ["CREATE INDEX", "CREATE INDEX orders_created_idx ON orders (created_at);", "S", "s", 2863.0, "SHARE lets reads go on but blocks every write for the whole build. Use CREATE INDEX CONCURRENTLY (next section)."],
    ["DROP INDEX", "DROP INDEX orders_created_idx;", "AE", "c", 0.3, "Quick, but ACCESS EXCLUSIVE on the table, so it can queue. DROP INDEX CONCURRENTLY takes a weaker lock."] ];
  const MY = [
    ["Add a nullable column", "ALTER TABLE orders ADD COLUMN discount decimal(10,2);", "INSTANT", 10, "Data dictionary only. Each instant ADD or DROP COLUMN counts toward the limit of 64 row versions per table."],
    ["Add a column with a default", "ALTER TABLE orders ADD COLUMN source varchar(10) NOT NULL DEFAULT 'web';", "INSTANT", 10, "Instant, like PostgreSQL 11+."],
    ["Add a column in the middle", "ALTER TABLE orders ADD COLUMN region char(2) AFTER customer_id;", "INSTANT", 10, "Instant in any position since MySQL 8.0.29 (only at the end in 8.0.12 to 8.0.28)."],
    ["Drop a column", "ALTER TABLE orders DROP COLUMN note;", "INSTANT", 10, "Instant since 8.0.29; also counts as a row version."],
    ["Rename a column", "ALTER TABLE orders RENAME COLUMN note TO comment;", "INSTANT", 10, "Instant for the database, breaking for the application, exactly as in PostgreSQL."],
    ["Set a default", "ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'new';", "INSTANT", 0, "Dictionary only."],
    ["varchar(50) to varchar(60)", "ALTER TABLE orders MODIFY note varchar(60);", "INPLACE", 10, "In utf8mb4 a character takes up to 4 bytes, so varchar(60) needs at most 240 bytes: the length still fits in one byte and nothing is rebuilt. INSTANT is refused, INPLACE with LOCK=NONE accepted."],
    ["varchar(50) to varchar(200)", "ALTER TABLE orders MODIFY note varchar(200);", "COPY", 31410, "200 characters can need 800 bytes, so every row's length prefix grows from one byte to two: COPY only, writes blocked. INPLACE was refused with \"Cannot change column type INPLACE\"."],
    ["int to bigint", "ALTER TABLE orders MODIFY id bigint NOT NULL;", "COPY", 32450, "INSTANT refused (\"Need to rebuild the table to change column type\"), INPLACE refused: a full copy that blocks writes. On a big table use gh-ost or pt-online-schema-change."],
    ["MODIFY ... NOT NULL", "ALTER TABLE orders MODIFY customer_id int NOT NULL;", "INPLACE", 9700, "INPLACE with concurrent reads and writes, but InnoDB rebuilds the table to do it: 9.7 s of work, and the same again on every replica."],
    ["ADD INDEX", "ALTER TABLE orders ADD INDEX created_idx (created_at);", "INPLACE", 10150, "Online: writes during the build go to a log (innodb_online_alter_log_max_size) and are applied at the end. Brief exclusive metadata lock at the start and the end."],
    ["DROP INDEX", "ALTER TABLE orders DROP INDEX created_idx;", "INPLACE", 10, "Dictionary change, no copy."] ];
  const MYALG = {
    INSTANT: ["INSTANT", "nothing (a brief exclusive metadata lock)", "zd-ok", "data dictionary only"],
    INPLACE: ["INPLACE, LOCK=NONE", "nothing (brief metadata locks at start and end)", "zd-ok", "inside InnoDB"],
    COPY: ["COPY", "writes (reads go on)", "zd-bad", "copies every row into a new table"] };
  let ddlE = 0;
  function fillDdl() {
    const list = ddlE === 0 ? PG : MY;
    $("#ddlS").innerHTML = list.map((r, i) => '<option value="' + i + '">' + esc(r[0]) + "</option>").join("");
    $("#ddlS").value = ddlE === 0 ? "8" : "8";
    renderDdl();
  }
  function renderDdl() {
    const i = +$("#ddlS").value;
    if (ddlE === 0) {
      const r = PG[i], L = LOCKS[r[2]];
      $("#ddlSql").textContent = r[1];
      $("#ddlKpi").innerHTML = kpi("lock", L[0], "", L[2]) + kpi("blocks", L[1], "", L[2]) + kpi("work", WORK[r[3]], "", r[3] === "r" ? "zd-bad" : r[3] === "s" ? "zd-warn" : "zd-ok") + kpi("time on 10M rows", dur(r[4]), r[3] === "c" ? "lock held this long, once granted" : "lock held for all of it", r[4] > 5000 && r[2] === "AE" ? "zd-bad" : "");
      $("#ddlWhy").innerHTML = esc(r[5]);
    } else {
      const r = MY[i], A = MYALG[r[2]];
      $("#ddlSql").textContent = r[1];
      $("#ddlKpi").innerHTML = kpi("algorithm accepted", A[0], A[3], A[2]) + kpi("blocks", A[1], "", A[2]) + kpi("time on 10M rows", dur(r[3]), r[2] === "COPY" ? "10,000,000 rows affected" : "0 rows affected", r[2] === "COPY" ? "zd-bad" : "");
      $("#ddlWhy").innerHTML = esc(r[4]);
    }
  }

  /* ---------------------------------------------------------------- an index build under write traffic (ix), recorded */
  const IX = [
    { s: [[3873,16],[6951,5],[9713,4],[11118,6],[10937,9],[13299,5],[9072,6],[9168,7],[13054,6],[11896,5],[3851,5],[0,0],[0,0],[0,0],[6898,4126],[11314,6],[9682,109],[15616,15],[17260,7],[15064,6],[13022,7],[6004,16],[11338,7],[14071,4],[16918,5],[15422,13],[11401,11],[9799,17],[16211,4],[16433,4],[17058,4],[13299,43],[8919,26],[13893,35],[14757,23],[18311,4],[16535,6],[12702,15],[8189,16],[11610,5],[9797,5],[14400,4],[14075,5],[13725,6],[11980,8]], t: 4123, label: "CREATE INDEX" },
    { s: [[1693,7],[12266,4],[9690,5],[12129,5],[9572,5],[9112,22],[9003,18],[13344,7],[9894,5],[9158,6],[8351,7],[6477,8],[6162,12],[2473,121],[6760,7],[9254,7],[10301,9],[2189,139],[6089,33],[10394,12],[8397,25],[9830,6],[10782,4],[8123,15],[6004,25],[10132,6],[8490,6],[9956,5],[9798,5],[9455,11],[10541,6],[5282,21],[6871,30],[8301,10],[9216,6],[9290,9],[8193,8],[8281,7],[8720,7],[10541,8],[4964,17],[10017,17],[8455,29],[10195,6],[12110,4]], t: 8104, label: "CREATE INDEX CONCURRENTLY" } ];
  let ixM = 0;
  function renderIx() {
    const X = IX[ixM], w1 = 10 + X.t / 1000, inW = X.s.slice(10, Math.ceil(w1) + 1);
    chart($("#ixChart"), X.s, { aria: "Updates per second and the slowest update per second during " + X.label, ymax: 20000, ticks: [0, 5000, 10000, 15000, 20000], w0: 10, w1, wlabel: X.label, xstep: 5, ylabel: "updates per second (8 clients)" });
    const zero = X.s.filter(p => p[0] === 0).length, worst = Math.max(...X.s.map(p => p[1]));
    const before = X.s.slice(1, 10).reduce((a, p) => a + p[0], 0) / 9, during = inW.reduce((a, p) => a + p[0], 0) / inW.length;
    $("#ixKpi").innerHTML = kpi("build time", dur(X.t), "second run: " + (ixM ? "7.7 s" : "4.5 s"), "") +
      kpi("seconds with no update", zero + "", zero ? "every writer waited" : "writes never stopped", zero ? "zd-bad" : "zd-ok") +
      kpi("slowest update", dur(worst), "", worst > 1000 ? "zd-bad" : "zd-warn") +
      kpi("updates per second during the build", nf(during), "about " + nf(before) + " before", "");
  }

  /* ---------------------------------------------------------------- backfill 10M rows (bf), recorded */
  const BF = [
    { s: [[1669,3],[2013,3],[1923,49],[2115,44],[2085,4],[828,6],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[496,43682],[7438,43566],[6141,40990],[9426,38917],[9652,35140],[8019,31351],[3886,28708],[7644,27479],[9661,24728],[10477,21080],[4259,16834],[7174,15829]], dur: 43.9, n: 1, med: 43866, max: 43866, wal: 3314, size: 1312, label: "One UPDATE",
      why: "One transaction locks rows as it goes and keeps every lock until it commits. About a second in, all four writers were waiting on rows it had already updated, and they stayed stuck until it committed 43.9 s later. The queued updates then came through at up to 10,000 a second, the first of them 43.7 s late. The table doubled, because no old row version could be reused before the end." },
    { s: [[1359,4],[2071,5],[2027,7],[1993,8],[2001,4],[2023,13],[1944,12],[2002,6],[2067,6],[1967,7],[2023,6],[2050,7],[1950,7],[2031,6],[2046,5],[2059,25],[1583,475],[2318,225],[2047,80],[2002,7],[2040,6],[2071,6],[1842,78],[2285,281],[1970,4],[2001,6],[1961,8],[1955,6],[1816,86],[2124,366],[1932,5],[1958,5],[1932,10],[1988,5],[1988,6],[2007,342],[2017,6],[1987,7],[1945,7],[2060,8],[1982,9],[1561,213],[2304,434],[1959,7],[1992,6],[2045,15],[1963,5],[2010,4],[1986,305],[2027,8],[1986,28],[1960,57],[2007,45],[1941,113],[1556,271],[2472,304],[2007,4],[2124,5],[2011,9],[1968,7],[1451,295],[2632,382],[1984,5],[1971,5],[2070,4],[1986,7],[1941,5],[2018,4],[2000,3],[2002,6],[2038,6],[1394,312],[2561,502],[2008,5],[1981,7]], dur: 56.7, n: 10000, med: 5.1, max: 114.7, wal: 4653, size: 1293, label: "Batches of 1,000",
      why: "Each batch holds its rows for about 5 ms. Writers never wait long; the spikes of 300 to 480 ms appear every few seconds in every batched run, so they come from the server's background work while gigabytes of WAL are written (most likely checkpoints), not from the batches' own 5 ms locks. 10,000 round trips and commits make it the slowest variant, and it still doubles the table: autovacuum didn't keep up." },
    { s: [[1485,6],[1985,5],[2006,5],[1945,18],[1968,38],[2105,117],[2074,5],[2063,34],[1944,5],[2011,5],[1933,38],[2043,47],[2048,10],[1953,32],[2016,481],[2152,43],[2087,47],[2030,37],[2025,13],[2014,262],[1917,20],[1993,19],[2012,5],[2028,21],[1928,263],[2066,18],[1945,13],[1975,22],[2013,15],[1959,320],[1973,25],[2074,31],[2008,5],[1997,36],[1481,229],[2559,257],[1975,5],[2005,12],[2000,31],[1432,277],[2432,464],[1972,72],[2001,31],[2020,5],[2006,25],[1951,328],[2009,6],[1960,5],[2018,19],[2052,39],[1999,14],[2050,22],[1928,7],[1953,371],[2050,6],[1989,4],[1965,7],[2074,4],[1918,3],[1938,4],[2032,5],[2024,4],[2056,5],[2026,5],[2041,5],[1994,3],[1961,10],[2057,4],[1991,4],[1355,361],[2683,449],[2033,11],[2016,10],[1952,17],[2016,12]], dur: 43.7, n: 1000, med: 41.7, max: 137.9, wal: 4430, size: 1312, label: "Batches of 10,000",
      why: "As fast as one big UPDATE (43.7 s against 43.9 s) without ever stopping the writers. Each batch holds its rows for about 42 ms. This is the usual starting point; tune from there by watching replica lag and p99 latency." },
    { s: [[1626,7],[1935,5],[1980,7],[2092,8],[1881,6],[1924,300],[2069,436],[1853,292],[1535,569],[2497,676],[1685,382],[2025,647],[2005,348],[1806,964],[1605,730],[2526,752],[2019,710],[2062,596],[2056,337],[1278,434],[2430,558],[2300,593],[1882,317],[2039,394],[1881,574],[2044,319],[2094,561],[2028,525],[2154,468],[1823,239],[2158,414],[2034,326],[1958,204],[2136,307],[1609,479],[2318,355],[2011,335],[1597,393],[2351,341],[2013,627],[1899,299],[2141,278],[2059,404],[1931,254],[2022,365],[1511,564],[2248,698],[2350,445],[1968,81],[1940,6],[2019,6],[2005,4],[1614,178],[2315,308],[2079,3],[2024,5],[1961,3],[2017,3],[1984,3],[1974,4],[1945,5],[1968,4],[1946,4],[2051,4],[2095,3],[2003,4],[1971,3],[1217,399],[2740,477],[2030,5],[1987,9],[1985,9],[1957,4],[1994,5],[1924,5]], dur: 42.3, n: 100, med: 414, max: 713, wal: 4379, size: 1313, label: "Batches of 100,000",
      why: "Each batch holds 100,000 row locks for about 0.4 s, so a writer that hits one of them waits that long: the slowest update in most seconds is 300 to 960 ms. Fewer commits buy almost nothing (42.3 s)." },
    { s: [[145,3],[1961,6],[1940,10],[1957,7],[2029,7],[2061,8],[2031,7],[2032,8],[1981,8],[1985,13],[2074,21],[2012,21],[2017,19],[1954,284],[2019,28],[2048,12],[1976,3],[1989,4],[1861,279],[2114,121],[2002,37],[2022,9],[2063,9],[2038,11],[1947,272],[2047,29],[1979,11],[2014,8],[2033,15],[2051,11],[1703,356],[2186,147],[2059,67],[2030,46],[2051,21],[1885,4],[1971,346],[2069,27],[2045,41],[1984,26],[2038,7],[1995,8],[1645,218],[2365,301],[1966,17],[1971,5],[2046,6],[1978,15],[1947,8],[1726,170],[2282,405],[1919,9],[2019,21],[2000,6],[2032,8],[1996,10],[1954,398],[1977,9],[1909,10],[1911,15],[1952,9],[2006,6],[2005,25],[1965,305],[1991,18],[1964,57],[2028,91],[1978,19],[1988,5],[2066,393],[2021,5],[1993,5],[2017,4],[1999,3],[2013,3]], dur: 64.7, n: 1000, med: 44.4, max: 138.1, wal: 5645, size: 757, label: "10,000 + VACUUM every 1M rows",
      why: "A VACUUM after every million rows marks the old row versions as free space, and later batches reuse it: the table ends at 757 MB instead of about 1.3 GB. The ten vacuums cost 21 s and 1.2 GB more WAL. On a real system, tuned autovacuum on the table does the same job in the background." } ];
  let bfM = 0;
  function renderBf() {
    const X = BF[bfM];
    chart($("#bfChart"), X.s, { aria: "Updates per second and slowest update per second during the backfill: " + X.label, ymax: 10000, ticks: [0, 2000, 4000, 6000, 8000, 10000], w0: 5, w1: 5 + X.dur, wlabel: "backfill", xstep: 10, ylabel: "application updates per second (target 2,000)" });
    const win = X.s.slice(5, Math.ceil(5 + X.dur)), zero = win.filter(p => p[0] === 0).length, worst = Math.max(...X.s.map(p => p[1]));
    $("#bfKpi").innerHTML = kpi("backfill time", X.dur.toFixed(1) + " s", X.n === 1 ? "one statement" : nf(X.n) + " batches, median " + dur(X.med), "") +
      kpi("longest a row stayed locked", dur(X.max), X.n === 1 ? "until the commit" : "the slowest batch", X.max > 10000 ? "zd-bad" : X.max > 300 ? "zd-warn" : "zd-ok") +
      kpi("seconds with no application write", zero + "", "", zero ? "zd-bad" : "zd-ok") +
      kpi("slowest application update", dur(worst), "from when it was due", worst > 5000 ? "zd-bad" : "zd-warn") +
      kpi("WAL written", nf(X.wal) + " MB", "", "") +
      kpi("table size after", nf(X.size) + " MB", "616 MB before", X.size > 1000 ? "zd-warn" : "zd-ok");
    $("#bfWhy").innerHTML = X.why;
  }

  /* ---------------------------------------------------------------- int to bigint, MySQL (ost), recorded */
  const OST = [
    { s: [[1000,26],[1000,30],[1000,7],[1000,11],[1000,12],[1000,12],[1000,17],[997,26],[1001,26],[1002,21],[116,6],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[1752,38919],[1661,38170],[1824,37517],[1787,36695],[2217,35933],[1634,34657],[1706,34058],[1853,33342],[2177,32505],[2444,31329],[1936,29908],[4,29015]], t: 39.1, label: "ALGORITHM=COPY" },
    { s: [[1000,25],[1000,6],[1000,5],[1000,6],[1000,7],[1000,8],[1000,6],[1000,6],[1000,4],[1000,4],[1000,14],[728,636],[1120,616],[1072,583],[1080,327],[940,282],[899,189],[984,517],[1110,429],[1012,242],[991,350],[970,465],[1011,310],[774,994],[1006,983],[1119,569],[1009,376],[969,434],[1086,381],[1026,305],[768,604],[1084,673],[1054,586],[1101,462],[1022,318],[924,499],[972,500],[1003,345],[1081,252],[841,389],[1042,465],[1103,478],[1060,289],[785,931],[986,922],[977,1048],[845,695],[1019,877],[886,1204],[943,1315],[937,1296],[1039,1322],[1106,1313],[1009,1300],[860,1543],[915,1835],[962,1667],[1031,1755],[1017,1709],[948,1466],[1063,1418],[1136,1297],[1231,961],[1016,812],[1120,742],[991,711],[1203,622],[965,58],[1001,430],[953,257],[955,499],[877,605],[1132,667],[1007,533],[1041,321],[1001,239],[992,340],[918,341],[813,605],[931,768],[1139,571],[893,477],[1006,752],[973,843],[878,946],[1170,1005],[1184,817],[1132,477],[1025,261],[1025,113],[1003,24],[1000,26],[1000,26],[1000,22],[1000,32],[1000,31],[1000,42],[997,27],[1000,32],[1002,48]], t: 79.0, label: "pt-online-schema-change" } ];
  let ostM = 0;
  function renderOst() {
    const X = OST[ostM];
    chart($("#ostChart"), X.s, { aria: "Updates per second and slowest update during " + X.label, ymax: 2500, ticks: [0, 500, 1000, 1500, 2000, 2500], w0: 10, w1: 10 + X.t, wlabel: X.label, xstep: 10, ylabel: "application updates per second (target 1,000)" });
    const win = X.s.slice(10, Math.ceil(10 + X.t)), zero = win.filter(p => p[0] === 0).length, worst = Math.max(...X.s.map(p => p[1]));
    const minW = Math.min(...win.slice(1, -1).map(p => p[0]));
    $("#ostKpi").innerHTML = kpi("time for the change", X.t.toFixed(1) + " s", ostM ? "copy in chunks, then RENAME" : "one statement", "") +
      kpi("seconds with no update", zero + "", "", zero ? "zd-bad" : "zd-ok") +
      kpi("lowest updates in a second", nf(minW), "target 1,000", minW < 500 ? "zd-bad" : "zd-warn") +
      kpi("slowest update", dur(worst), "from when it was due", worst > 5000 ? "zd-bad" : "zd-warn");
  }

  /* ---------------------------------------------------------------- rename a column under traffic (ec), a model */
  // Each step: what happens, the schema, the code versions running, and for each version ok / stale / error.
  const ERR_COL = 'ERROR:  column "note" does not exist';
  const ERR_NEW = 'ERROR:  column "gift_message" does not exist';
  const EC = [
    [ // expand and contract
      { d: "Start", schema: "note", apps: [["v1", "ok", "reads and writes note"]] },
      { d: "Add gift_message (catalog only, lock timeout)", schema: "note, gift_message (empty)", apps: [["v1", "ok", "doesn't know the new column"]] },
      { d: "Add the sync trigger", schema: "note, gift_message, trigger", apps: [["v1", "ok", "its writes now fill gift_message too"]] },
      { d: "Backfill in batches, check differ = 0", schema: "note, gift_message (complete), trigger", apps: [["v1", "ok", "unaffected; each row locked for one batch"]] },
      { d: "Rolling deploy of v2: reads gift_message, writes both", schema: "note, gift_message, trigger", apps: [["v1", "ok", "draining pods; trigger copies its writes"], ["v2", "ok", "reads the new column, complete for every row"]] },
      { d: "Rolling deploy of v3: uses only gift_message", schema: "note, gift_message, trigger", apps: [["v2", "ok", "rollback target, still works"], ["v3", "ok", "trigger keeps note filled for v2"]] },
      { d: "Contract: drop the trigger and note", schema: "gift_message", apps: [["v3", "ok", "the only version left"]] } ],
    [ // rename in one step
      { d: "Start", schema: "note", apps: [["v1", "ok", "reads and writes note"]] },
      { d: "Rolling deploy of v2 (uses gift_message) starts", schema: "note", apps: [["v1", "ok", ""], ["v2", "error", ERR_NEW]] },
      { d: "RENAME COLUMN note TO gift_message (0.5 ms)", schema: "gift_message", apps: [["v1", "error", ERR_COL], ["v2", "ok", ""]] },
      { d: "Deploy finishes", schema: "gift_message", apps: [["v2", "ok", "fine now, after a window where one version failed on every query"]] } ],
    [ // no trigger
      { d: "Start", schema: "note", apps: [["v1", "ok", "reads and writes note"]] },
      { d: "Add gift_message", schema: "note, gift_message (empty)", apps: [["v1", "ok", ""]] },
      { d: "Backfill in batches (no trigger)", schema: "note, gift_message", apps: [["v1", "ok", "keeps writing note only"]] },
      { d: "Rolling deploy of v2: reads gift_message", schema: "note, gift_message", apps: [["v1", "stale", "orders it wrote after its batch passed have note but no gift_message"], ["v2", "stale", "shows those orders without a message: no error, wrong data"]] },
      { d: "Contract", schema: "gift_message", apps: [["v3", "stale", "the missing messages are gone for good once note is dropped"]] } ],
    [ // drop early
      { d: "Start", schema: "note", apps: [["v1", "ok", ""]] },
      { d: "Add gift_message, trigger, backfill", schema: "note, gift_message, trigger", apps: [["v1", "ok", ""]] },
      { d: "Rolling deploy of v2 starts", schema: "note, gift_message, trigger", apps: [["v1", "ok", ""], ["v2", "ok", ""]] },
      { d: "Drop note while v1 pods are still draining", schema: "gift_message", apps: [["v1", "error", ERR_COL], ["v2", "ok", "but a rollback to v1 is now impossible"]] } ] ];
  const EC_WHY = [
    "Every database step is catalog-only or batched, and every code step overlaps with the previous version without breaking it. The cost is calendar time: several deploys, and the backfill may run for days on a big table.",
    "The rename itself takes half a millisecond. The problem is that no moment exists at which every running copy of the application agrees with the schema: before the rename v2 fails, after it v1 fails, until the deploy completes.",
    "Without something that copies new writes, the backfill copies a moving target: rows written by v1 after their batch was processed never reach gift_message. Nothing raises an error. Always verify with a count of rows that differ, after the trigger is in place.",
    "Old code doesn't disappear when the deploy starts. Pods drain, jobs and cron tasks run old builds, and a rollback brings v1 back. Drop the old column only after every consumer has moved, and usually a few days later." ];
  let ecP = 0, ecS = 0;
  function renderEc() {
    const plan = EC[ecP], st = plan[ecS];
    $("#ecPos").textContent = "Step " + (ecS + 1) + " of " + plan.length;
    $("#ecPrev").disabled = ecS === 0; $("#ecNext").disabled = ecS === plan.length - 1;
    $("#ecSteps").innerHTML = plan.map((s, i) => '<div class="zd-step' + (i === ecS ? " zd-cur" : i < ecS ? " zd-past" : "") + '"><span class="zd-n">' + (i + 1) + "</span><span>" + esc(s.d) + "</span></div>").join("");
    $("#ecApps").innerHTML = '<div class="zd-schema"><span class="k">columns</span><code>' + esc(st.schema) + "</code></div>" + st.apps.map(a =>
      '<div class="zd-app zd-' + a[1] + '"><b>' + a[0] + '</b><span class="zd-st">' + (a[1] === "ok" ? "works" : a[1] === "stale" ? "wrong data" : "fails") + "</span><span>" + (a[1] === "error" ? "<code>" + esc(a[2]) + "</code>" : esc(a[2])) + "</span></div>").join("");
    $("#ecWhy").innerHTML = esc(EC_WHY[ecP]);
  }

  /* ---------------------------------------------------------------- how long will the backfill take (est), computed */
  const EST_ROWS = [1e7, 1e8, 1e9, 5e9], EST_B = [[1000, 5.1, 488], [10000, 41.7, 465], [100000, 414, 459]], EST_P = [0, 50, 200, 1000];
  let estR = 3, estB = 1, estP = 0;
  function hms(s) { return s < 120 ? Math.round(s) + " s" : s < 7200 ? Math.round(s / 60) + " min" : s < 172800 ? (s / 3600).toFixed(1) + " h" : (s / 86400).toFixed(1) + " days"; }
  function renderEst() {
    const rows = EST_ROWS[estR], [b, ms, walRow] = EST_B[estB], p = EST_P[estP];
    const batches = rows / b, secs = batches * (ms + p) / 1000, wal = rows * walRow, rate = wal / secs;
    const tb = (x) => x >= 1e12 ? (x / 1e12).toFixed(1) + " TB" : x >= 1e9 ? (x / 1e9).toFixed(1) + " GB" : nf(x / 1e6) + " MB";
    $("#estKpi").innerHTML = kpi("batches", nf(batches), nf(b) + " rows each", "") + kpi("total time", hms(secs), p ? "of which pauses " + hms(batches * p / 1000) : "no pauses", secs > 86400 ? "zd-warn" : "") +
      kpi("WAL written", tb(wal), "about " + walRow + " bytes a row", "") + kpi("WAL rate", nf(rate / 1e6) + " MB/s", "what replicas and archiving must keep up with", rate > 50e6 ? "zd-bad" : rate > 20e6 ? "zd-warn" : "zd-ok") +
      kpi("longest a row stays locked", dur(ms), "one batch", ms > 300 ? "zd-warn" : "zd-ok");
    $("#estWhy").innerHTML = rate > 50e6 ? "At this rate many replicas, WAL archives and backup links fall behind. Add a pause, or throttle on measured replica lag." :
      secs > 86400 ? "Days of runtime are normal for a big backfill. It must be restartable from the last id, and the application must work while it is half done." :
      "A rate most systems absorb. Watch replica lag and p99 latency anyway, and keep the job restartable.";
  }

  /* ---------------------------------------------------------------- drill */
  const CARDS = [
    ["Why can a 1 ms ALTER take a site down?", "It needs ACCESS EXCLUSIVE (MySQL: an exclusive metadata lock). If a long transaction holds any lock on the table, the ALTER waits, and every new query on the table queues behind the waiting ALTER. Fix: lock_timeout / lock_wait_timeout plus retries."],
    ["Three kinds of ALTER by cost", "Catalog only (add nullable column, rename, drop: under 1 ms), scan (SET NOT NULL, CHECK, FK: 0.8 to 2.6 s per 10M rows), rewrite (int to bigint, volatile default: 9 to 18 s per 10M rows). The lock is held for all of it."],
    ["Adding a column with a default in PostgreSQL 11+", "Instant if the default is a constant: stored once in the catalog and returned for old rows. A volatile default (gen_random_uuid(), clock_timestamp()) rewrites the table."],
    ["NOT VALID + VALIDATE", "ADD CONSTRAINT ... NOT VALID records the rule and enforces it for new rows in a millisecond. VALIDATE CONSTRAINT scans old rows under SHARE UPDATE EXCLUSIVE, which allows reads and writes. Works for CHECK, FOREIGN KEY and, in PostgreSQL 18, NOT NULL."],
    ["NOT NULL on a big table before PostgreSQL 18", "CHECK (col IS NOT NULL) NOT VALID, VALIDATE it, then SET NOT NULL: PostgreSQL 12+ uses the valid check as proof and skips the scan. Then drop the check."],
    ["CREATE INDEX vs CREATE INDEX CONCURRENTLY", "Plain: SHARE lock, writes blocked for the whole build (4.1 s here, 0 updates committed). Concurrent: SHARE UPDATE EXCLUSIVE, two scans and three waits, about twice as long (8.1 s), writes continue."],
    ["What does a failed CREATE INDEX CONCURRENTLY leave?", "An INVALID index. Queries ignore it, but if it was already marked ready, writes still maintain it. Find it with pg_index.indisvalid = false, DROP INDEX CONCURRENTLY, build again."],
    ["Why does CREATE INDEX CONCURRENTLY hang?", "It waits for transactions with older snapshots (phase \"waiting for old snapshots\", wait event virtualxid). An idle or long transaction stops it. A lock_timeout in the session also cancels it there, leaving an invalid index."],
    ["Unique key or primary key without a long lock", "CREATE UNIQUE INDEX CONCURRENTLY, then ALTER TABLE ... ADD CONSTRAINT ... UNIQUE (or PRIMARY KEY) USING INDEX, which only touches the catalog."],
    ["Expand and contract, in six steps", "Add the new column; sync writes (trigger or dual write); backfill in batches and verify; deploy code that reads the new column and writes both; deploy code that uses only the new one; drop the old column and the trigger."],
    ["Why not just RENAME COLUMN?", "Instant for the database, but during a rolling deploy two code versions run: before the rename the new one fails, after it the old one fails (column \"note\" does not exist)."],
    ["Why backfill in batches?", "One UPDATE locks every row it touched until it commits (writes stopped for 43.9 s here), doubles the table, sends gigabytes of WAL in one transaction and holds back vacuum. Batches of about 10,000 by primary-key range, committed each, took the same 44 s without stopping writes."],
    ["Backfill rules", "Walk the primary key in ranges (no OFFSET, no IS NULL LIMIT rescans), idempotent and restartable, throttle on replica lag and latency, vacuum as you go, keep new writes correct with a trigger or dual write."],
    ["int to bigint primary key, online", "New bigint column + trigger, batched backfill, NOT NULL via NOT VALID/VALIDATE, unique index concurrently, then a short transaction: drop old PK, ADD PRIMARY KEY USING INDEX, rename, move the sequence; then the foreign keys."],
    ["MySQL INSTANT, INPLACE, COPY", "INSTANT: dictionary only (add/drop/rename column). INPLACE: inside InnoDB, often with LOCK=NONE (add index, NOT NULL with rebuild). COPY: new table row by row, writes blocked (int to bigint, varchar crossing 255 bytes)."],
    ["Why write ALGORITHM= in a MySQL migration?", "As an assertion. Without it MySQL silently picks the cheapest possible algorithm, which may be COPY. With it, an unsupported change fails at once instead of copying the table."],
    ["MySQL's 64 row versions", "Each instant ADD or DROP COLUMN adds a row version; at 64 the next instant change fails with error 4092. Without an ALGORITHM clause the ALTER then rebuilds the table silently."],
    ["pt-online-schema-change vs gh-ost", "Both copy into a new table in chunks and swap with RENAME. pt-osc keeps the copy in sync with triggers (every write is done twice); gh-ost reads the binary log, no triggers, can pause and postpone the cut-over."],
    ["Why does a long online ALTER on a MySQL source cause replica lag?", "The binlog records the ALTER only after it finishes on the source; the replica then runs it for about as long, and later transactions wait behind it."] ];
  const QS = [
    { id: "zd-q1", type: "single", diff: 1, stem: "<p>An <code>ALTER TABLE orders ADD COLUMN discount numeric</code> took 0.3 ms in testing. In production it hung for 40 seconds and every query on <code>orders</code> hung with it. What is the most likely cause?</p>",
      options: [["The production table is much bigger, so the column took longer to add", "Adding a nullable column is catalog-only at any size; the table's size doesn't matter."],
        ["Adding a column rewrites the table in production because of replication", "Physical replicas replay the same catalog change; nothing is rewritten."],
        ["A long-running or idle-in-transaction session held a lock on orders, the ALTER waited for ACCESS EXCLUSIVE, and new queries queued behind it", "Correct. The ALTER needs the strongest lock, waits for the holder, and the lock queue makes every later query wait behind the ALTER, even plain SELECTs that don't conflict with the holder."],
        ["PostgreSQL ran autovacuum on the table, which blocks all DDL for its duration", "Autovacuum takes SHARE UPDATE EXCLUSIVE and cancels itself when it blocks DDL (unless it is an anti-wraparound vacuum). It isn't the usual cause."]], correct: [2],
      explain: "<p>The fix is <code>SET lock_timeout = '2s'</code> (MySQL: <code>lock_wait_timeout</code>) in the migration session plus a retry loop, and finding the long transaction with <code>pg_blocking_pids()</code>. Lesson III.4 recorded throughput falling to zero for the ten seconds such an ALTER waited.</p>" },
    { id: "zd-q2", type: "single", diff: 2, stem: "<p>Which of these PostgreSQL 18 statements rewrote the 10-million-row table in this lesson's runs?</p>",
      options: [["<code>ALTER COLUMN total TYPE numeric(12,3)</code> (was numeric(10,2))", "Correct. A new scale changes every stored value (12.50 to 12.500): 11.3 s, the table file changed."],
        ["<code>ALTER COLUMN note TYPE varchar(200)</code> (was varchar(50))", "Widening a varchar is catalog-only: 0.4 ms."],
        ["<code>ADD COLUMN source text NOT NULL DEFAULT 'web'</code>", "A constant default is stored once in the catalog since PostgreSQL 11: 0.5 ms."],
        ["<code>ALTER COLUMN total TYPE numeric(12,2)</code> (was numeric(10,2))", "Same scale, more digits: every old value is still valid as stored. Catalog only, 0.5 ms."]], correct: [0],
      explain: "<p>A type change skips the rewrite only when old values are valid, byte for byte, in the new type and need no check. Narrowing, changing a scale or changing representation rewrites.</p>" },
    { id: "zd-q3", type: "single", diff: 2, stem: "<p>You need a foreign key from <code>orders.customer_id</code> to <code>customers.id</code> on a busy 500 GB table. What do you run?</p>",
      options: [["<code>ADD CONSTRAINT ... FOREIGN KEY ...</code> at night, because it only reads", "It reads under SHARE ROW EXCLUSIVE on both tables: writes to orders and customers stop for the whole check (2.6 s per 10 million rows here, hours at 500 GB)."],
        ["Create the constraint in the application layer only; databases can't add foreign keys online", "PostgreSQL can, in two steps."],
        ["<code>SET foreign_key_checks = 0</code>, add it, turn checks back on", "That is MySQL, and it skips checking existing rows altogether: fast and unsafe."],
        ["<code>ADD CONSTRAINT ... NOT VALID</code>, then <code>VALIDATE CONSTRAINT</code>", "Correct. NOT VALID takes its locks for half a millisecond and enforces the key for new rows; VALIDATE scans under SHARE UPDATE EXCLUSIVE on orders and ROW SHARE on customers, so both tables keep working."]], correct: [3],
      explain: "<p>Run both with a lock timeout. Validation may take hours on a big table, but nothing waits for it except other DDL and VACUUM on that table.</p>" },
    { id: "zd-q4", type: "single", diff: 2, stem: "<p>During a plain <code>CREATE INDEX</code> on 10 million rows (4.1 s), what happened to the 8 clients updating random orders?</p>",
      options: [["They slowed down by about half while the build used CPU", "That describes the concurrent build. The plain one blocked them."],
        ["No update committed for the length of the build; the first update afterwards took 4,126 ms", "Correct. CREATE INDEX takes a SHARE lock, which allows reads but conflicts with every INSERT, UPDATE and DELETE."],
        ["They failed with a lock timeout error", "pgbench had no lock_timeout; the updates waited."],
        ["Nothing: CREATE INDEX only reads the table", "It only reads, but it locks out writers so the index matches the table at the end."]], correct: [1],
      explain: "<p><code>CREATE INDEX CONCURRENTLY</code> took 8.1 s on the same table and the updates never stopped; the slowest took 139 ms, during the build's waits between phases.</p>" },
    { id: "zd-q5", type: "single", diff: 3, stem: "<p>Your migration runner sets <code>lock_timeout = '3s'</code> for every statement. A <code>CREATE INDEX CONCURRENTLY</code> on a busy table failed with <code>canceling statement due to lock timeout</code> after 12 seconds. What state is the table in?</p>",
      options: [["The index was rolled back; just run it again", "A concurrent build can't roll back: the index entry existed before the build started."],
        ["The table is locked until someone runs ROLLBACK", "There was no explicit transaction; the statement simply failed."],
        ["An INVALID index exists. Because it got far enough to be marked ready, every write updates it, but no query uses it", "Correct. In this lesson's run it was 67 MB, indisready = true, indisvalid = false. Drop it with DROP INDEX CONCURRENTLY and rebuild, after ending the old transaction it waited for."],
        ["The index is valid but its statistics are missing", "It isn't valid: the build stopped in its last wait for old snapshots."]], correct: [2],
      explain: "<p>The build's waits for older transactions are lock waits on their virtual transaction ids, so <code>lock_timeout</code> applies to them. <code>CREATE INDEX CONCURRENTLY IF NOT EXISTS</code> would skip the broken index, so check <code>pg_index.indisvalid</code> after failures.</p>" },
    { id: "zd-q6", type: "multi", diff: 2, stem: "<p>Which steps belong in renaming <code>note</code> to <code>gift_message</code> on a table under traffic with rolling deploys? Select all that apply.</p>",
      options: [["Add <code>gift_message</code> as a nullable column with a lock timeout", "Correct. Catalog only."],
        ["Keep both columns in sync for new writes (trigger or dual write) before backfilling", "Correct. Otherwise rows written during the backfill are missed, silently."],
        ["<code>RENAME COLUMN</code> during the deploy, when half the pods run the new code", "Wrong. Then half the pods fail on every query, whichever half you rename for."],
        ["Backfill in batches and verify that no row differs", "Correct."],
        ["Drop <code>note</code> right after the deploy of the code that reads <code>gift_message</code> starts", "Wrong. Old pods are still draining, and a rollback brings the old code back."]], correct: [0, 1, 3],
      explain: "<p>Then deploy code that reads the new column and writes both, then code that uses only the new one, and drop the old column and trigger when nothing uses it.</p>" },
    { id: "zd-q7", type: "single", diff: 2, stem: "<p>A backfill of 10 million rows ran as one <code>UPDATE</code> (43.9 s) and as batches of 10,000 committed separately (43.7 s), both while the application sent 2,000 updates a second. What was the main difference?</p>",
      options: [["The single UPDATE stopped every application write for its whole length; the batches never stopped them", "Correct. One transaction keeps every row lock until it commits, so the application's writers soon all wait. Batches hold each row for about 42 ms."],
        ["The single UPDATE was twice as fast", "They took almost exactly the same time."],
        ["The batches kept the table small", "Both ended at about 1.3 GB; only the variant with a VACUUM every million rows stayed at 757 MB."],
        ["The single UPDATE wrote more WAL", "It wrote less (3.3 GB against 4.4 GB); batching costs some WAL. The difference is locking, not volume."]], correct: [0],
      explain: "<p>Batching is about how long any row and any transaction lasts, not about speed. Add vacuum (or tuned autovacuum), a pause and throttling on replica lag for real tables.</p>" },
    { id: "zd-q8", type: "single", diff: 2, stem: "<p>In MySQL 8.4, which change needs <code>ALGORITHM=COPY</code> (and blocks writes) on a utf8mb4 table?</p>",
      options: [["Adding a column after <code>customer_id</code>", "INSTANT since 8.0.29, in any position."],
        ["Renaming a column", "INSTANT."],
        ["Adding a secondary index", "INPLACE with LOCK=NONE: writes continue."],
        ["<code>varchar(50)</code> to <code>varchar(200)</code>", "Correct. 200 characters can need 800 bytes, so each row's length prefix grows from one byte to two and the table is copied (31.4 s on 10 million rows)."]], correct: [3],
      explain: "<p><code>varchar(50)</code> to <code>varchar(60)</code> stays within 255 bytes and was INPLACE in 0.01 s. Writing <code>ALGORITHM=INPLACE, LOCK=NONE</code> in the migration makes the COPY case fail at once instead of copying.</p>" },
    { id: "zd-q9", type: "single", diff: 3, stem: "<p>A team ran an instant <code>ADD COLUMN</code> and <code>DROP COLUMN</code> on a MySQL table many times in tests. Now <code>ALTER TABLE t ADD COLUMN x int, ALGORITHM=INSTANT</code> fails with error 4092. What happens if they rerun it without the ALGORITHM clause?</p>",
      options: [["It fails the same way", "Without the clause MySQL is free to choose another algorithm."],
        ["It rebuilds the whole table (and resets the row version count), with no warning", "Correct. The table reached 64 row versions. In this lesson's test the plain ALTER succeeded, reported 0 rows affected and reset total_row_versions to 0, which means a rebuild: harmless on a tiny table, long on a big one."],
        ["It succeeds instantly by reusing a dropped column's slot", "Row versions aren't reused; the limit is 64."],
        ["MySQL asks for confirmation", "MySQL never asks."]], correct: [1],
      explain: "<p>Watch <code>information_schema.innodb_tables.total_row_versions</code>, and plan a rebuild with an online tool before a table hits the limit.</p>" },
    { id: "zd-q10", type: "single", diff: 2, stem: "<p>pt-online-schema-change changed <code>int</code> to <code>bigint</code> on 10 million rows in 79 s while writes continued; <code>ALGORITHM=COPY</code> took 39 s and stopped writes. Why did pt-online-schema-change make updates slower during its run (the slowest reached 1.8 s)?</p>",
      options: [["It blocks writes during each chunk", "It doesn't; the chunks only lock the rows being copied, briefly."],
        ["Its triggers repeat every write on the new table, and the copy competes with the application for the buffer pool and disk", "Correct. With a 128 MB buffer pool and a 479 MB table, the copy and the application fight for memory and I/O. Throttle with --max-load and --chunk-time."],
        ["It uses ALGORITHM=COPY internally", "It creates a new table and copies with INSERT ... SELECT in chunks; no long ALTER runs on the original."],
        ["It waits for replica lag on every chunk", "There were no replicas in this run."]], correct: [1],
      explain: "<p>Online tools trade a short outage for a longer period of degraded service. gh-ost avoids the trigger cost by reading the binary log, but the copy's I/O remains.</p>" } ];
  const OES = [
    { id: "zd-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "Rename a column on a 1 TB table under live traffic.",
      model: "<p><b>Middle:</b> Don't use <code>RENAME COLUMN</code> while the application runs, because old and new code run at the same time during a deploy and one of them will fail. Add the new column, copy the data in batches, switch the code to the new column, then drop the old one.</p><p><b>Senior:</b> Expand and contract. (1) <code>ADD COLUMN gift_message</code>, nullable, catalog only, with <code>lock_timeout</code> and retries. (2) Keep new writes in sync with a trigger (or dual writes in the code) before backfilling, or rows written during the backfill are missed. (3) Backfill by primary-key ranges of about 10,000 rows, each batch committed, idempotent, restartable from the last id, throttled on replica lag and p99, with vacuum keeping up; at 1 TB this runs for hours to days and writes terabytes of WAL. Verify with a count of rows that differ. (4) Deploy code that reads the new column and still writes both, so a rollback is safe. (5) Deploy code that uses only the new column. (6) Once nothing reads the old column, including jobs, reports and CDC consumers, drop the trigger and the column, again with a lock timeout. Each database step holds a heavy lock for milliseconds; the price is several deploys.</p>",
      must: ["Says a plain RENAME breaks old or new code during a rolling deploy", "Add new column, sync writes, batched backfill, switch reads, drop old"], nice: ["Lock timeout and retries on each DDL step"], senior: ["Sync before backfill, verify differ = 0, keep old column for rollback, consider jobs and CDC consumers"],
      flags: ["\"Just run RENAME at night\"", "Backfill as one UPDATE"], follow: ["How do you backfill without stopping writes?", "What if the column is also in an index or a view?"] },
    { id: "zd-oe2", code: "W", label: "Why / mechanism", diff: 2, prompt: "Why did a quick ALTER TABLE take the site down?",
      model: "<p><b>Middle:</b> DDL needs an exclusive lock on the table. If a long transaction is using the table, the ALTER waits, and new queries line up behind it, so the table stops even though the ALTER itself would take a millisecond.</p><p><b>Senior:</b> In PostgreSQL the ALTER requests ACCESS EXCLUSIVE, which conflicts with the ACCESS SHARE held by any open transaction that touched the table, even an idle one. Lock requests are granted in order, so every later SELECT and UPDATE queues behind the waiting ALTER; in lesson III.4 throughput fell from about 180,000 queries a second to zero for ten seconds behind a 2 ms ALTER. MySQL does the same with metadata locks: in this lesson an instant ADD COLUMN waited in <code>Waiting for table metadata lock</code> and a SELECT behind it waited too. Fixes: <code>lock_timeout</code> (MySQL <code>lock_wait_timeout</code>) of a second or two with retries, <code>idle_in_transaction_session_timeout</code>, checking for long transactions before migrating, and keeping heavy DDL out of long migration transactions. The other way a 'quick' ALTER hurts is when it isn't quick: a type change or a volatile default rewrites the table under the same lock.</p>",
      must: ["Exclusive lock needed by DDL", "Lock queue: new queries wait behind the waiting ALTER"], nice: ["Names the holder: long or idle transaction"], senior: ["lock_timeout with retries, MySQL metadata locks, rewrite case"],
      flags: ["\"The table was too big\" for a catalog-only change"], follow: ["How would you find the blocking session?", "What timeout value would you use and why?"] },
    { id: "zd-oe3", code: "D", label: "Design / debugging", diff: 2, prompt: "How do you add an index, a NOT NULL constraint and a foreign key to a large busy PostgreSQL table?",
      model: "<p><b>Middle:</b> Use <code>CREATE INDEX CONCURRENTLY</code> so writes aren't blocked, and add constraints as <code>NOT VALID</code> first and validate them afterwards.</p><p><b>Senior:</b> Index: <code>CREATE INDEX CONCURRENTLY</code> (SHARE UPDATE EXCLUSIVE, two scans, about twice as long: 8.1 s against 4.1 s here, writes never stopped). It can't run in a transaction, waits for old snapshots, and on failure leaves an INVALID index to drop concurrently; don't set a short lock_timeout for it. Foreign key: <code>ADD CONSTRAINT ... NOT VALID</code> (milliseconds, enforced for new rows), then <code>VALIDATE CONSTRAINT</code> (scan under SHARE UPDATE EXCLUSIVE on the table, ROW SHARE on the referenced one). NOT NULL: in PostgreSQL 18 <code>ADD CONSTRAINT ... NOT NULL col NOT VALID</code> and VALIDATE; before 18 a <code>CHECK (col IS NOT NULL) NOT VALID</code>, VALIDATE, then <code>SET NOT NULL</code>, which skips its scan. Unique and primary keys: unique index concurrently, then <code>ADD CONSTRAINT ... USING INDEX</code>. Every DDL statement with a lock timeout.</p>",
      must: ["CREATE INDEX CONCURRENTLY", "NOT VALID then VALIDATE"], nice: ["Lock modes: SHARE vs SHARE UPDATE EXCLUSIVE"], senior: ["Invalid index after failure, NOT NULL via CHECK or PG18 NOT VALID, USING INDEX for unique/PK"],
      flags: ["Plain CREATE INDEX \"at a quiet time\" on a busy table"], follow: ["What happens if the concurrent build fails?", "Why can VALIDATE run while the app writes?"] },
    { id: "zd-oe4", code: "C", label: "Comparison", diff: 2, prompt: "How does online schema change work in MySQL compared with PostgreSQL? When would you use gh-ost or pt-online-schema-change?",
      model: "<p><b>Middle:</b> MySQL has INSTANT and INPLACE ALTERs that don't block writes for many changes; for changes that need a full copy, tools like gh-ost or pt-online-schema-change copy the table in the background and swap it in. PostgreSQL has transactional DDL, catalog-only changes, CONCURRENTLY and NOT VALID.</p><p><b>Senior:</b> InnoDB picks INSTANT (dictionary only: add, drop, rename columns, up to 64 row versions per table), INPLACE (often LOCK=NONE: add index, NOT NULL with a rebuild) or COPY (writes blocked: int to bigint, a varchar whose length prefix grows). Writing ALGORITHM= turns a silent COPY into an error. Metadata locks give the same queue problem as PostgreSQL, so set lock_wait_timeout. A long native ALTER is replayed on replicas after it finishes on the source, so it becomes replica lag. Tools: pt-osc syncs with triggers (simple; double writes), gh-ost reads the binlog (no triggers, throttling, pause, postponed cut-over); both copy in chunks and swap with RENAME. In this lesson's run, COPY stopped writes for 38 s; pt-osc took 79 s and writes continued but slowed (worst 1.8 s). PostgreSQL has no in-core equivalent for rewrites; you use expand and contract, pg_repack or logical replication into a new table.</p>",
      must: ["INSTANT / INPLACE / COPY", "Tools copy and swap"], nice: ["Triggers vs binlog"], senior: ["ALGORITHM as assertion, metadata locks, replica lag, 64 row versions"],
      flags: ["\"MySQL ALTERs always lock the table\""], follow: ["What does gh-ost's cut-over look like?", "What can break with foreign keys?"] },
    { id: "zd-oe5", code: "D", label: "Design / debugging", diff: 3, prompt: "Your int primary key will run out in three months on a 2-billion-row table. Plan the change.",
      model: "<p><b>Middle:</b> Changing the type in place rewrites the whole table under an exclusive lock, which is an outage. Add a bigint column, fill it, and switch over.</p><p><b>Senior:</b> PostgreSQL: add <code>id_new bigint</code>; a trigger sets it on insert/update; backfill in batches by id range with throttling (days at this size); NOT NULL via <code>NOT VALID</code> + VALIDATE; <code>CREATE UNIQUE INDEX CONCURRENTLY</code>; then one short transaction with a lock timeout: drop the old PK constraint, <code>ADD CONSTRAINT ... PRIMARY KEY USING INDEX</code>, swap column names, attach the sequence/identity to the new column, drop the trigger. Foreign key columns in other tables need the same treatment and their constraints re-added NOT VALID then validated. Rehearse on a production copy, monitor the sequence, and as an emergency stopgap some teams restart the sequence at negative values. MySQL: gh-ost or pt-osc copy with the new type and swap (replica lag and FK handling to plan). Prevention: bigint keys from the start.</p>",
      must: ["In-place type change is a rewrite under lock", "New column, backfill, swap"], nice: ["Unique index concurrently + USING INDEX"], senior: ["Foreign keys, sequence, rehearsal, MySQL tools"],
      flags: ["\"ALTER TYPE bigint during a maintenance window\" for 2 billion rows without estimating the time"], follow: ["How long will the backfill take and how do you throttle it?", "What about the referencing tables?"] } ];
  const WRONG = [
    ["Adding a column locks the table for a long time.", "Adding a nullable column or one with a constant default is catalog-only in PostgreSQL 11+ and INSTANT in MySQL 8: under 1 ms on 10 million rows. The danger is waiting for the lock, not the work."],
    ["It only takes a millisecond, so it's safe to run any time.", "A 1 ms ALTER behind an idle transaction waits for ACCESS EXCLUSIVE and every query queues behind it. Without a lock timeout, that's an outage."],
    ["We'll run the migration at night when traffic is low.", "Low traffic doesn't help a 10-minute rewrite under ACCESS EXCLUSIVE, nightly jobs often hold long transactions, and a 1 TB rewrite doesn't fit in a night."],
    ["CREATE INDEX only reads the table, so it doesn't block anything.", "It takes a SHARE lock that blocks every write for the whole build: 4.1 s with zero updates committed here. Use CONCURRENTLY."],
    ["If CREATE INDEX CONCURRENTLY fails, nothing changes.", "It leaves an INVALID index that queries ignore and, if it was marked ready, writes still maintain."],
    ["Just rename the column and deploy the new code right after.", "During the rolling deploy one of the two code versions fails on every query (column \"note\" does not exist). Use expand and contract."],
    ["Backfill with one UPDATE; it's faster.", "It took the same 44 s as batches of 10,000 and stopped every application write for all of it, while doubling the table."],
    ["MySQL online DDL means no locks.", "Even INSTANT DDL needs the exclusive metadata lock and queues behind open transactions; COPY changes like int to bigint block writes for the whole copy."],
    ["pt-online-schema-change is free: no locks, no impact.", "It copies the whole table and its triggers double every write; in our run updates slowed to as much as 1.8 s, and the swap still needs a brief lock."] ];

  Course.lesson({
    id: "m04-l05",
    setup() {
      segInit("ddlE", ddlE, v => { ddlE = v; fillDdl(); });
      $("#ddlS").addEventListener("change", renderDdl);
      fillDdl();
      segInit("ixM", ixM, v => { ixM = v; renderIx(); }); renderIx();
      segInit("ecP", ecP, v => { ecP = v; ecS = 0; renderEc(); });
      $("#ecPrev").addEventListener("click", () => { if (ecS > 0) { ecS--; renderEc(); } });
      $("#ecNext").addEventListener("click", () => { if (ecS < EC[ecP].length - 1) { ecS++; renderEc(); } });
      renderEc();
      segInit("bfM", bfM, v => { bfM = v; renderBf(); }); renderBf();
      segInit("estR", estR, v => { estR = v; renderEst(); });
      segInit("estB", estB, v => { estB = v; renderEst(); });
      segInit("estP", estP, v => { estP = v; renderEst(); }); renderEst();
      segInit("ostM", ostM, v => { ostM = v; renderOst(); }); renderOst();
      Course.onTheme(() => { renderIx(); renderBf(); renderOst(); });
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
