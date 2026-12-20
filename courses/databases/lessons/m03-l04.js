/* Lesson III.4 (m03-l04): Locks and deadlocks.
 * Widgets: lock conflict matrices (lkm), DDL lock queue (ddl), InnoDB gap locks (gap), deadlock stepper (dl),
 * SKIP LOCKED queue (qu), optimistic vs pessimistic (occw). All recorded except lkm, which was verified pair by pair.
 * Every number comes from PostgreSQL 18.7 (docker postgres:18) and MySQL 8.4.13 (docker mysql:8.4) on 2026-12-20,
 * 4 vCPU VM, default settings.
 * lkm:  LOCK TABLE m IN <held> MODE in one session, LOCK TABLE m IN <requested> MODE NOWAIT in another (64 pairs);
 *       SELECT * FROM m WHERE id = 1 FOR <mode> for the 16 row pairs; statements' modes read from pg_locks.
 * ddl:  pgbench -n -c4 -j4 -T30 -P1, SELECT v FROM items WHERE id = :id (100,000 rows); idle transaction from 5 s,
 *       ALTER TABLE items ADD COLUMN note text from 10 s; second of two runs per mode.
 * gap:  t(id PK, k, note, KEY ix_k(k)) rows (1,10),(2,20),(3,30); performance_schema.data_locks after session A's
 *       statement; session B's inserts each in its own transaction, cancelled with KILL QUERY if they waited.
 * dl:   two psycopg / pymysql connections driven from one script; statement times from the client.
 * qu:   50,000 jobs, Python threads, claim with 10 ms work, 10 s per run.
 * occw: 8 threads, hot set of K rows out of 10,000, read, sleep 2 ms, write; 10 s per run; first of two runs. */
(function () {
  const { $, segInit, escapeHTML, css, svgEl } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }

  /* ---------------------------------------------------------------- lock conflict matrices (lkm), verified */
  const TM = ["ACCESS SHARE", "ROW SHARE", "ROW EXCLUSIVE", "SHARE UPDATE EXCLUSIVE", "SHARE", "SHARE ROW EXCLUSIVE", "EXCLUSIVE", "ACCESS EXCLUSIVE"];
  const TX = [ // held (row) x requested (column), 1 = conflict, as recorded
    [0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0, 1, 1], [0, 0, 0, 0, 1, 1, 1, 1], [0, 0, 0, 1, 1, 1, 1, 1],
    [0, 0, 1, 1, 0, 1, 1, 1], [0, 0, 1, 1, 1, 1, 1, 1], [0, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1]];
  const TBY = [
    "<code>SELECT</code> (any plain read)",
    "<code>SELECT ... FOR UPDATE</code> / <code>FOR SHARE</code>",
    "<code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>, <code>MERGE</code>",
    "<code>VACUUM</code>, <code>ANALYZE</code>, <code>CREATE INDEX CONCURRENTLY</code>, <code>ALTER TABLE ... VALIDATE CONSTRAINT</code>",
    "<code>CREATE INDEX</code> (without CONCURRENTLY)",
    "<code>CREATE TRIGGER</code>, adding a foreign key (on both tables)",
    "<code>REFRESH MATERIALIZED VIEW CONCURRENTLY</code>",
    "most <code>ALTER TABLE</code> forms (add or drop a column, change a type, add a CHECK constraint, even <code>NOT VALID</code>), <code>DROP</code>, <code>TRUNCATE</code>, <code>VACUUM FULL</code>, <code>CLUSTER</code>, <code>LOCK TABLE</code> (its default mode); also <code>DROP INDEX</code>"];
  const RM = ["FOR KEY SHARE", "FOR SHARE", "FOR NO KEY UPDATE", "FOR UPDATE"];
  const RX = [[0, 0, 0, 1], [0, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1]];
  const RBY = [
    "foreign key checks on the parent row (inserting or updating a child), <code>SELECT ... FOR KEY SHARE</code>",
    "<code>SELECT ... FOR SHARE</code>",
    "<code>UPDATE</code> that changes no column of a unique index, <code>SELECT ... FOR NO KEY UPDATE</code>",
    "<code>DELETE</code>, <code>UPDATE</code> of a key column, <code>SELECT ... FOR UPDATE</code>"];
  let lkmL = 0, lkmH = 7, lkmR = 0;
  function renderLkm() {
    const M = lkmL ? RM : TM, X = lkmL ? RX : TX, BY = lkmL ? RBY : TBY;
    if (lkmH >= M.length) lkmH = M.length - 1;
    if (lkmR >= M.length) lkmR = 0;
    let h = '<table class="lk-mx"><thead><tr><th scope="col">held &#8595; / asked &#8594;</th>';
    M.forEach((m, j) => { h += '<th scope="col"' + (j === lkmR ? ' class="lk-hl"' : "") + ">" + m + "</th>"; });
    h += "</tr></thead><tbody>";
    M.forEach((m, i) => {
      h += "<tr" + (i === lkmH ? ' class="lk-hl"' : "") + '><th scope="row">' + m + "</th>";
      M.forEach((n, j) => {
        const c = X[i][j], sel = i === lkmH && j === lkmR;
        h += '<td class="' + (c ? "lk-x" : "lk-o") + (sel ? " lk-sel" : "") + '"><button type="button" data-i="' + i + '" data-j="' + j + '" aria-label="' + m + " held, " + n + " asked: " + (c ? "waits" : "compatible") + '" aria-pressed="' + sel + '">' + (c ? "X" : "&middot;") + "</button></td>";
      });
      h += "</tr>";
    });
    h += "</tbody></table>";
    $("#lkmT").innerHTML = h;
    $("#lkmT").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { lkmH = +b.dataset.i; lkmR = +b.dataset.j; renderLkm(); }));
    const c = X[lkmH][lkmR];
    let w = "<b>" + M[lkmH] + "</b> held, <b>" + M[lkmR] + "</b> asked: " + (c ? "<b>the second session waits</b>." : "<b>compatible</b>, both hold their locks at once.");
    w += "<br>" + M[lkmH] + " is taken by " + BY[lkmH] + "." + (lkmH !== lkmR ? "<br>" + M[lkmR] + " is taken by " + BY[lkmR] + "." : "");
    if (!lkmL && lkmH === 0 && lkmR === 7) w += "<br>This is the pair behind the DDL lock queue below: a long read blocks an ALTER, and then the ALTER blocks every new read.";
    if (!lkmL && lkmH === 2 && lkmR === 4) w += "<br>So a plain <code>CREATE INDEX</code> waits for running writes, and once it has its lock, writes wait for the whole build. <code>CONCURRENTLY</code> avoids this at the cost of two table scans.";
    if (!lkmL && lkmH === 3 && lkmR === 3) w += "<br>SHARE UPDATE EXCLUSIVE conflicts with itself: two VACUUMs (or a VACUUM and a <code>CREATE INDEX CONCURRENTLY</code>) on one table never run at once.";
    if (lkmL && lkmH === 0 && lkmR === 2) w += "<br>Recorded: with an order inserted for account 1 and not committed, <code>UPDATE accounts SET balance = 0 WHERE id = 1</code> went through at once.";
    if (lkmL && lkmH === 0 && lkmR === 3) w += "<br>Recorded: with the same order open, <code>UPDATE accounts SET id = 10 WHERE id = 1</code> waited until the order's transaction ended.";
    if (lkmL && lkmH === 1 && lkmR === 1) w += "<br>Two holders of one row: <code>xmax</code> becomes a multixact id that lists both transactions (recorded: <code>xmax = 2</code>).";
    $("#lkmWhy").innerHTML = w;
  }

  /* ---------------------------------------------------------------- DDL lock queue (ddl), recorded */
  const DDL = [
    { q: [169454, 185296, 192492, 198946, 179521, 172386, 193059, 178333, 170190, 139833, 0, 0, 0, 0, 0, 0, 0, 0, 0, 13659, 183340, 203120, 199108, 202746, 211210, 216876, 217111, 210350, 212078, 187425],
      ev: [["5 s", "Session H: <code>BEGIN; SELECT count(*) FROM items WHERE id &lt; 10;</code> then idle. Throughput unchanged: ACCESS SHARE conflicts with no other read."],
           ["10 s", "Session D: <code>ALTER TABLE items ADD COLUMN note text;</code> waits for ACCESS EXCLUSIVE. Every pgbench query now queues behind it."],
           ["20 s", "H commits. D gets its lock, finishes at once (it had waited 10.0 s), and the queued queries run."]],
      why: "Nothing was slow: the ALTER is a catalog change and the reads take 0.02 ms. Ten seconds of zero throughput came only from the order of the queue." },
    { q: [178679, 198520, 194794, 202337, 174693, 174296, 186756, 182140, 192306, 155285, 5673, 147679, 156442, 148859, 5245, 79539, 185125, 171008, 5699, 132664, 177556, 179826, 185125, 168684, 184739, 183792, 191031, 178503, 186494, 182278],
      ev: [["5 s", "Session H opens the same idle transaction."],
           ["10, 14, 18 s", "Session D, with <code>SET lock_timeout = '1s'</code>, tries the ALTER; each attempt fails after 1 s with <code>canceling statement due to lock timeout</code> and D sleeps 3 s."],
           ["22 s", "H commits; D's next attempt gets the lock at once and finishes."]],
      why: "Each failed attempt still queued traffic for its one second (the dips to about 5,500 queries a second), but the table was never blocked for longer, and the migration finished as soon as the holder was gone." }
  ];
  let ddlM = 0;
  function renderDdl() {
    const d = DDL[ddlM], max = 220000;
    $("#ddlBars").innerHTML = d.q.map((v, i) => {
      const cls = v === 0 ? "lk-zero" : (v < 60000 ? "lk-dip" : "");
      return '<i class="' + cls + '" style="height:' + Math.max(1, v / max * 100).toFixed(1) + '%" title="' + (i + 1) + " s: " + nf(v) + ' queries/s"></i>';
    }).join("");
    $("#ddlBars").setAttribute("aria-label", "Queries per second, one bar per second: " + d.q.map(nf).join(", "));
    $("#ddlEv").innerHTML = d.ev.map(e => "<div><b>" + e[0] + ".</b> " + e[1] + "</div>").join("") + '<div class="muted">' + d.why + "</div>";
    const tot = d.q.reduce((a, b) => a + b, 0), normal = d.q.slice(0, 10).reduce((a, b) => a + b, 0) / 10;
    const low = d.q.filter(v => v < normal * 0.1).length;
    $("#ddlK").innerHTML = kpi("normal rate (first 10 s)", nf(normal), "queries per second") +
      kpi("seconds below 10% of normal", String(low), ddlM ? "one per failed attempt" : "while the ALTER waited", low > 3 ? "lk-bad" : "lk-warn") +
      kpi("queries served in 30 s", nf(tot), "of about " + nf(normal * 30) + " at the normal rate");
  }

  /* ---------------------------------------------------------------- InnoDB gap locks (gap), recorded */
  const GSTMT = [
    ["pk_eq", "id = 2", "SELECT * FROM t WHERE id = 2 FOR UPDATE"],
    ["k_eq", "k = 20", "SELECT * FROM t WHERE k = 20 FOR UPDATE"],
    ["k_missing", "k = 25 (no row)", "SELECT * FROM t WHERE k = 25 FOR UPDATE"],
    ["k_range", "k 15..25", "SELECT * FROM t WHERE k BETWEEN 15 AND 25 FOR UPDATE"],
    ["k_gt", "k > 25", "SELECT * FROM t WHERE k > 25 FOR UPDATE"],
    ["noindex", "note = 'b' (no index)", "SELECT * FROM t WHERE note = 'b' FOR UPDATE"],
    ["upd_k", "UPDATE k = 20", "UPDATE t SET note = 'x' WHERE k = 20"]];
  const GAP = {
    "RR|pk_eq": { l: [["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "ooooo" },
    "RR|k_eq": { l: [["ix_k", "X", "20, 2"], ["ix_k", "X,GAP", "30, 3"], ["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "obbbo" },
    "RR|k_missing": { l: [["ix_k", "X,GAP", "30, 3"]], i: "oobbo" },
    "RR|k_range": { l: [["ix_k", "X", "20, 2"], ["ix_k", "X", "30, 3"], ["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "obbbo" },
    "RR|k_gt": { l: [["ix_k", "X", "30, 3"], ["ix_k", "X", "supremum pseudo-record"], ["PRIMARY", "X,REC_NOT_GAP", "3"]], i: "oobbb" },
    "RR|noindex": { l: [["PRIMARY", "X", "1"], ["PRIMARY", "X", "2"], ["PRIMARY", "X", "3"], ["PRIMARY", "X", "supremum pseudo-record"]], i: "bbbbb" },
    "RR|upd_k": { l: [["ix_k", "X", "20, 2"], ["ix_k", "X,GAP", "30, 3"], ["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "obbbo" },
    "RC|pk_eq": { l: [["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "ooooo" },
    "RC|k_eq": { l: [["ix_k", "X,REC_NOT_GAP", "20, 2"], ["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "ooooo" },
    "RC|k_missing": { l: [], i: "ooooo" },
    "RC|k_range": { l: [["ix_k", "X,REC_NOT_GAP", "20, 2"], ["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "ooooo" },
    "RC|k_gt": { l: [["ix_k", "X,REC_NOT_GAP", "30, 3"], ["PRIMARY", "X,REC_NOT_GAP", "3"]], i: "ooooo" },
    "RC|noindex": { l: [["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "ooooo" },
    "RC|upd_k": { l: [["ix_k", "X,REC_NOT_GAP", "20, 2"], ["PRIMARY", "X,REC_NOT_GAP", "2"]], i: "ooooo" }
  };
  const GINS = ["(10, 5)", "(11, 15)", "(12, 20)", "(13, 25)", "(14, 35)"];
  const GWHY = {
    pk_eq: "A unique lookup that finds its row locks only that record: no second row with id 2 can ever be inserted, so no gap needs protecting.",
    k_eq: "<code>ix_k</code> is not unique, so another k = 20 could appear on either side of (20, 2). InnoDB takes a next-key lock on (20, 2) (the record and the gap below it) and a gap lock up to the next record, (30, 3). The primary key record of the matching row is locked too, because the row is changed through it.",
    k_missing: "Nothing matched, yet a gap lock was taken: the scan stopped at (30, 3), and the gap before it is where a k = 25 would go. It also catches (12, 20): a new k = 20 row with a higher id sorts after (20, 2), inside the locked gap. Under Read Committed nothing at all is locked.",
    k_range: "A range scan takes next-key locks on every record it reads, including the first one past the range, (30, 3). So the locked span is 10 to 30, wider than 15 to 25. Note that (30, 3) itself is locked though k = 30 is outside the range.",
    k_gt: "The scan reads (30, 3) and then the supremum, the pseudo-record that ends every index page's last gap. The next-key lock on the supremum locks 'everything above 30', so even k = 35 waits.",
    noindex: "With no index on <code>note</code>, the statement scans the primary key and locks every record and the supremum. All five inserts get new ids above 3, which fall in the gap before the supremum, so every insert waits: the table is locked. Read Committed releases the locks on the rows that didn't match.",
    upd_k: "An UPDATE locks exactly like <code>SELECT ... FOR UPDATE</code> with the same WHERE clause. That is why a range or no-index UPDATE or DELETE causes insert waits in other sessions."
  };
  let gapS = 1, gapI = 0;
  function gapState(locks, idx) {
    // cells: g0 r0 g1 r1 g2 r2 g3 ; records ordered
    const recs = idx === "ix_k" ? ["10, 1", "20, 2", "30, 3"] : ["1", "2", "3"];
    const st = { rec: [0, 0, 0], gap: [0, 0, 0, 0] };
    locks.filter(l => l[0] === idx).forEach(l => {
      const m = l[1], d = l[2], r = d === "supremum pseudo-record" ? 3 : recs.indexOf(d);
      if (m === "X" || m === "X,GAP") st.gap[r] = 1;
      if ((m === "X" || m === "X,REC_NOT_GAP") && r < 3) st.rec[r] = 1;
    });
    return { st, recs };
  }
  function strip(idx, label, locks) {
    const { st, recs } = gapState(locks, idx);
    const gl = idx === "ix_k" ? ["below 10", "10 to 20", "20 to 30", "above 30"] : ["below 1", "1 to 2", "2 to 3", "above 3"];
    let h = '<div class="lk-cell lk-gapc" style="grid-column:span 1"><b>' + label + "</b></div>";
    for (let g = 0; g < 4; g++) {
      h += '<div class="lk-cell lk-gapc' + (st.gap[g] ? " lk-gl" : "") + '">gap<small>' + gl[g] + (st.gap[g] ? ", locked" : "") + "</small></div>";
      if (g < 3) h += '<div class="lk-cell' + (st.rec[g] ? " lk-rec" : "") + '">(' + recs[g] + ")<small>" + (st.rec[g] ? "locked" : "free") + "</small></div>";
    }
    return h;
  }
  function renderGap() {
    const key = (gapI ? "RC|" : "RR|") + GSTMT[gapS][0], d = GAP[key];
    $("#gapSql").innerHTML = "Session A: <code>BEGIN; " + esc(GSTMT[gapS][2]) + ";</code>" + (gapI ? " (Read Committed)" : " (Repeatable Read)");
    $("#gapStrip").innerHTML = '<div style="display:grid;gap:6px">' +
      '<div class="lk-strip">' + strip("ix_k", "ix_k (k, id)", d.l) + "</div>" +
      '<div class="lk-strip">' + strip("PRIMARY", "PRIMARY (id)", d.l) + "</div></div>";
    $("#gapIns").innerHTML = GINS.map((g, i) => '<span class="lk-pill ' + (d.i[i] === "b" ? "lk-wait" : "lk-ok") + '">' + g + ": " + (d.i[i] === "b" ? "waits" : "inserted") + "</span>").join("");
    $("#gapLocks").textContent = "index_name | lock_mode     | lock_data\n" + (d.l.length ? d.l.map(l => (l[0] + "     ").slice(0, 7) + "    | " + (l[1] + "              ").slice(0, 13) + " | " + l[2]).join("\n") : "(no record locks)");
    let w = GWHY[GSTMT[gapS][0]];
    if (gapI && GSTMT[gapS][0] !== "pk_eq") w = "At Read Committed InnoDB takes no gap locks here (it keeps them only for foreign key and duplicate-key checks), and releases the locks on rows that didn't match. Only the matching records stay locked, and every insert goes through. At Repeatable Read, by contrast, " + GWHY[GSTMT[gapS][0]].charAt(0).toLowerCase() + GWHY[GSTMT[gapS][0]].slice(1);
    $("#gapWhy").innerHTML = w;
  }

  /* ---------------------------------------------------------------- deadlock stepper (dl), recorded */
  // Each step: [who: "A"|"B"|"AB", text, result, kind ("ok"|"wait"|"err"), graph edges after step]
  const DL = [
    { name: "PostgreSQL 18, transfers in opposite order",
      steps: [
        ["A", "BEGIN; UPDATE accounts SET balance = balance - 100 WHERE id = 1;", "UPDATE 1", "ok", []],
        ["B", "BEGIN; UPDATE accounts SET balance = balance - 30 WHERE id = 2;", "UPDATE 1", "ok", []],
        ["A", "UPDATE accounts SET balance = balance + 100 WHERE id = 2;", "waits for B's transaction", "wait", ["AB"]],
        ["B", "UPDATE accounts SET balance = balance + 30 WHERE id = 1;", "waits for A's transaction: a cycle", "wait", ["AB", "BA"]],
        ["A", "(A's deadlock_timeout expires, 1,001 ms after it began waiting)", "ERROR: deadlock detected\nDETAIL: Process 155 waits for ShareLock on transaction 847; blocked by process 156.\nProcess 156 waits for ShareLock on transaction 846; blocked by process 155.", "err", []],
        ["B", "(B's update was waiting)", "UPDATE 1, 501 ms after B sent it", "ok", []],
        ["AB", "A: COMMIT;   B: COMMIT;", "A: ROLLBACK (it was aborted)   B: COMMIT\nalice 1030, bob 970: only B's transfer happened", "ok", []]],
      why: "A started waiting first, so its single check ran first, 1 s later, after B had closed the cycle. It found the cycle and aborted itself. In a second recording B closed the cycle 2 s after A began waiting: A's check had already found nothing, and B was aborted 1,001 ms after its own statement." },
    { name: "PostgreSQL 18, both lock id 1 first",
      steps: [
        ["A", "BEGIN; UPDATE accounts SET balance = balance - 100 WHERE id = 1;", "UPDATE 1", "ok", []],
        ["B", "BEGIN; UPDATE accounts SET balance = balance + 30 WHERE id = 1;", "waits for A's transaction", "wait", ["BA"]],
        ["A", "UPDATE accounts SET balance = balance + 100 WHERE id = 2;", "UPDATE 1: nobody holds row 2", "ok", ["BA"]],
        ["A", "COMMIT;", "COMMIT", "ok", []],
        ["B", "(B's update was waiting)", "UPDATE 1, 602 ms after B sent it", "ok", []],
        ["B", "UPDATE accounts SET balance = balance - 30 WHERE id = 2; COMMIT;", "UPDATE 1, COMMIT\nalice 930, bob 1070: both transfers applied", "ok", []]],
      why: "The same two transfers, but each locks the lower id first. B waits while holding nothing, so no cycle can form; the only cost is B's wait." },
    { name: "MySQL 8.4, transfers in opposite order",
      steps: [
        ["A", "BEGIN; UPDATE accounts SET balance = balance - 100 WHERE id = 1;", "Query OK, 1 row affected", "ok", []],
        ["B", "BEGIN; UPDATE accounts SET balance = balance - 30 WHERE id = 2;", "Query OK, 1 row affected", "ok", []],
        ["A", "UPDATE accounts SET balance = balance + 100 WHERE id = 2;", "waits for B's record lock", "wait", ["AB"]],
        ["B", "UPDATE accounts SET balance = balance + 30 WHERE id = 1;", "ERROR 1213 (40001): Deadlock found when trying to get lock; try restarting transaction (after 3 ms)", "err", []],
        ["A", "(A's update was waiting)", "Query OK, 1 row affected", "ok", []],
        ["AB", "A: COMMIT;   B: SELECT @@autocommit, (open transactions of this session)", "A: COMMIT   B: autocommit 1, no open transaction: B's earlier update is gone\nalice 900, bob 1100: only A's transfer happened", "ok", []]],
      why: "InnoDB checks for a cycle the moment B has to wait, so the error is immediate. Both transactions had changed one row, and B's request closed the cycle, so B was rolled back. SHOW ENGINE INNODB STATUS then showed both holding 'lock_mode X locks rec but not gap' and 'WE ROLL BACK TRANSACTION (2)'." },
    { name: "MySQL 8.4, check that a slot is free, then book it",
      steps: [
        ["A", "BEGIN; SELECT * FROM slots WHERE room = 1 AND day = '2027-01-15' FOR UPDATE;", "Empty set. A holds X,GAP before (1, 2027-01-20)", "ok", []],
        ["B", "BEGIN; SELECT * FROM slots WHERE room = 1 AND day = '2027-01-15' FOR UPDATE;", "Empty set at once. B holds the same X,GAP: gap locks don't conflict", "ok", []],
        ["A", "INSERT INTO slots (room, day, booked_by) VALUES (1, '2027-01-15', 'ann');", "waits: its insert intention lock conflicts with B's gap lock", "wait", ["AB"]],
        ["B", "INSERT INTO slots (room, day, booked_by) VALUES (1, '2027-01-15', 'ben');", "ERROR 1213 (40001): Deadlock found when trying to get lock (after 2 ms)", "err", []],
        ["A", "(A's insert was waiting)", "Query OK, 1 row affected", "ok", []],
        ["AB", "A: COMMIT;   B: ROLLBACK;", "the slot is booked by ann", "ok", []]],
      why: "The 'check, then insert' pattern deadlocks in MySQL at Repeatable Read even though the two sessions never touched the same row: each holds a gap lock that the other's insert needs. Use a plain INSERT and catch the duplicate-key error, INSERT ... ON DUPLICATE KEY UPDATE, or Read Committed." },
    { name: "PostgreSQL 18, check that a slot is free, then book it",
      steps: [
        ["A", "BEGIN; SELECT * FROM slots WHERE room = 1 AND day = '2027-01-15' FOR UPDATE;", "0 rows. Nothing is locked: there is no row", "ok", []],
        ["B", "BEGIN; SELECT * FROM slots WHERE room = 1 AND day = '2027-01-15' FOR UPDATE;", "0 rows", "ok", []],
        ["A", "INSERT INTO slots (room, day, booked_by) VALUES (1, '2027-01-15', 'ann');", "INSERT 0 1", "ok", []],
        ["B", "INSERT INTO slots (room, day, booked_by) VALUES (1, '2027-01-15', 'ben');", "waits: the unique index has A's uncommitted key", "wait", ["BA"]],
        ["A", "COMMIT;", "COMMIT", "ok", []],
        ["B", "(B's insert was waiting)", "ERROR: duplicate key value violates unique constraint \"slots_room_day_key\"", "err", []]],
      why: "No deadlock, but the SELECT FOR UPDATE protected nothing: it locks only rows that exist. The unique constraint did the work. With INSERT ... ON CONFLICT (room, day) DO NOTHING, B waited the same way and then inserted nothing, without an error." }
  ];
  let dlC = 0, dlP = 1;
  function drawGraph(edges, err) {
    const g = $("#dlG"); g.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line"), bad = css("--bad");
    const node = (x, label, isErr) => {
      g.appendChild(svgEl("circle", { cx: x, cy: 60, r: 26, fill: "none", stroke: isErr ? bad : ink, "stroke-width": isErr ? 2.5 : 1.5 }));
      const t = svgEl("text", { x: x, y: 65, "text-anchor": "middle", fill: ink, "font-size": 15, "font-weight": 700 }); t.textContent = label; g.appendChild(t);
    };
    const defs = svgEl("defs", {});
    const mk = svgEl("marker", { id: "lkArr", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" });
    mk.appendChild(svgEl("path", { d: "M0,0 L10,5 L0,10 z", fill: hot })); defs.appendChild(mk); g.appendChild(defs);
    node(110, "A", err === "A"); node(290, "B", err === "B");
    const cyc = edges.length === 2;
    if (edges.indexOf("AB") >= 0) g.appendChild(svgEl("path", { d: cyc ? "M134,48 C180,18 220,18 266,48" : "M136,60 L262,60", stroke: hot, "stroke-width": 2, fill: "none", "marker-end": "url(#lkArr)" }));
    if (edges.indexOf("BA") >= 0) g.appendChild(svgEl("path", { d: cyc ? "M266,72 C220,102 180,102 134,72" : "M264,60 L138,60", stroke: hot, "stroke-width": 2, fill: "none", "marker-end": "url(#lkArr)" }));
    const cap = svgEl("text", { x: 200, y: 115, "text-anchor": "middle", fill: cyc ? bad : css("--muted"), "font-size": 12 });
    cap.textContent = cyc ? "cycle: A waits for B, B waits for A" : (edges.length ? (edges[0] === "AB" ? "A waits for B" : "B waits for A") : "nobody waits");
    g.appendChild(cap);
    g.setAttribute("aria-label", "Wait-for graph: " + cap.textContent);
    void line; void acc;
  }
  function renderDl() {
    const c = DL[dlC], n = c.steps.length;
    if (dlP > n) dlP = n; if (dlP < 1) dlP = 1;
    let colA = '<div class="lk-col"><div class="lk-hd">Session A</div>', colB = '<div class="lk-col"><div class="lk-hd">Session B</div>';
    let lastErr = null;
    c.steps.forEach((s, i) => {
      const shown = i < dlP, now = i === dlP - 1;
      const cls = "lk-st" + (!shown ? " lk-future" : "") + (now ? " lk-now" : "") + (shown && s[3] === "wait" ? " lk-waiting" : "") + (shown && s[3] === "err" ? " lk-error" : "");
      const body = esc(s[1]) + (shown ? '<span class="lk-r">&#8594; ' + esc(s[2]).replace(/\n/g, "<br>") + "</span>" : "");
      const cell = '<div class="' + cls + '">' + body + "</div>", blank = '<div class="lk-st lk-blank"></div>';
      if (s[0] === "A") { colA += cell; colB += blank; }
      else if (s[0] === "B") { colB += cell; colA += blank; }
      else { colA += cell; colB += blank; }
      if (shown && s[3] === "err") lastErr = s[0];
    });
    $("#dlTx").innerHTML = colA + "</div>" + colB + "</div>";
    const st = c.steps[dlP - 1];
    drawGraph(st[4], st[3] === "err" ? st[0] : null);
    $("#dlPos").textContent = "Step " + dlP + " of " + n;
    $("#dlWhy").innerHTML = dlP === n ? "<b>" + c.name + ".</b> " + esc(c.why) : "<b>" + c.name + ".</b> Press Next step.";
    $("#dlBack").disabled = dlP <= 1; $("#dlNext").disabled = dlP >= n;
    void lastErr;
  }

  /* ---------------------------------------------------------------- SKIP LOCKED queue (qu), recorded */
  const QU = [
    { wait: [87.2, 88.2, 88.5, 88.4], skip: [85.3, 173.9, 334.2, 672.0] },
    { wait: [84.3, 86.2, 86.9, 87.5], skip: [82.8, 169.0, 326.9, 662.1] }];
  const QW = [1, 2, 4, 8];
  let quE = 0;
  function renderQu() {
    const d = QU[quE], max = 700;
    let h = "";
    QW.forEach((w, i) => {
      [["wait", "FOR UPDATE"], ["skip", "FOR UPDATE SKIP LOCKED"]].forEach(([k, lab]) => {
        const v = d[k][i];
        h += '<div class="ap-row ' + (k === "skip" ? "lk-goodrow" : "lk-badrow") + '"><div class="ap-name"><b>' + w + " worker" + (w > 1 ? "s" : "") + '</b><span class="ap-sub"><code>' + lab + '</code></span></div><div class="ap-bar"><i style="width:' + (v / max * 100).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + nf(v) + ' jobs/s</span><span class="ap-sub">' + (v / d[k][0]).toFixed(1) + "&#215; one worker</span></div></div>";
      });
    });
    $("#quRows").innerHTML = h;
    $("#quWhy").innerHTML = "Each job needs about 11.5 ms (10 ms of work plus the round trips), so one worker manages about " + nf(d.wait[0]) + " a second. With plain <code>FOR UPDATE</code> all workers ask for the same first pending row; one gets it and the others wait for its transaction, then move to the next row together. With <code>SKIP LOCKED</code>, eight workers did " + nf(d.skip[3]) + " jobs a second, " + (d.skip[3] / d.skip[0]).toFixed(1) + " times one worker, and no claim ever came back empty.";
  }

  /* ---------------------------------------------------------------- optimistic vs pessimistic (occw), recorded */
  const OCC = [ // K = 1, 4, 64, 10000; run b
    { naive: [2258.3, 0, 3.26, 5.5, 3088, 22583], pess: [339.0, 0, 23.76, 31.59, 3390, 3390], opt: [291.1, 6.33, 4.5, 119.0, 2911, 2911] },
    { naive: [1748.3, 0, 4.37, 6.93, 7120, 17483], pess: [1056.1, 0, 6.27, 16.33, 10561, 10561], opt: [863.8, 1.63, 5.85, 27.98, 8638, 8638] },
    { naive: [2325.6, 0, 3.2, 5.2, 21282, 23256], pess: [1436.9, 0, 5.41, 8.18, 14369, 14369], opt: [2042.5, 0.09, 3.51, 6.77, 20425, 20425] },
    { naive: [2292.9, 0, 3.28, 5.15, 22917, 22929], pess: [1530.4, 0, 5.1, 7.45, 15304, 15304], opt: [2250.3, 0, 3.36, 5.19, 22503, 22503] }];
  const OK_ = ["1 row", "4 rows", "64 rows", "10,000 rows"];
  let occK = 0;
  function renderOcc() {
    const d = OCC[occK], max = 2400;
    const rows = [["naive", "Naive read-modify-write", "no lock, no check"], ["pess", "Pessimistic", "SELECT ... FOR UPDATE"], ["opt", "Optimistic", "WHERE version = $v, retry"]];
    $("#occRows").innerHTML = rows.map(([k, lab, sub]) => {
      const v = d[k], lost = v[5] - v[4], bad = k === "naive" && lost > 0;
      return '<div class="ap-row ' + (bad ? "lk-badrow" : "lk-goodrow") + '"><div class="ap-name"><b>' + lab + '</b><span class="ap-sub">' + sub + '</span></div><div class="ap-bar"><i style="width:' + (v[0] / max * 100).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + nf(v[0]) + ' writes/s</span><span class="ap-sub">' + (bad ? nf(lost) + " lost (" + (lost / v[5] < 0.01 ? "under 1" : Math.round(lost / v[5] * 100)) + "%)" : "p95 " + v[3].toFixed(1) + " ms") + "</span></div></div>";
    }).join("");
    const p = d.pess, o = d.opt, n = d.naive;
    $("#occKp").innerHTML = kpi("naive: counted vs applied", nf(n[5]) + " / " + nf(n[4]), (n[5] - n[4]) ? "updates silently overwritten" : "no conflicts at this size", (n[5] - n[4]) > 100 ? "lk-bad" : "lk-ok") +
      kpi("optimistic retries per success", o[1].toFixed(2), "p50 " + o[2].toFixed(1) + " ms, p95 " + o[3].toFixed(1) + " ms", o[1] > 1 ? "lk-warn" : "lk-ok") +
      kpi("pessimistic latency", "p50 " + p[2].toFixed(1) + " ms", "p95 " + p[3].toFixed(1) + " ms, every write applied") +
      kpi("optimistic / pessimistic", (o[0] / p[0]).toFixed(2) + "&#215;", "successful writes per second");
    const why = [
      "All eight clients want the same row. Pessimistic runs them strictly one at a time: about 2.9 ms each including the think time, so " + nf(p[0]) + " writes a second, p50 " + p[2].toFixed(1) + " ms because each client waits for up to seven others. Optimistic clients collide almost every time, retry " + o[1].toFixed(1) + " times per success, and do less useful work in total with a long tail. Naive is fastest and loses 86% of the updates.",
      "Still heavy contention: optimistic retries 1.6 times per success and its p95 is about twice pessimistic's. Pessimistic wins.",
      "Collisions are now rare (one retry per eleven successes). Optimistic needs two statements per write in autocommit, while pessimistic needs four (BEGIN, SELECT FOR UPDATE, UPDATE, COMMIT) and holds a lock during the 2 ms think time, so optimistic is about 40% faster.",
      "No contention at all: optimistic and naive do the same work (a few updates were still lost by naive), and pessimistic pays only for its extra round trips."][occK];
    $("#occWhy").innerHTML = "<b>" + OK_[occK] + ".</b> " + why;
  }

  /* ---------------------------------------------------------------- cards, quiz, interview, wrong answers */
  const CARDS = [
    ["Why do writers lock rows when the database has MVCC?", "A writer must change the newest version of a row. If another transaction changed it and hasn't committed, nobody knows yet whether that change stays, so the second writer waits for the first to commit or roll back."],
    ["How long is a row lock held?", "Until the transaction ends (two-phase locking), in both engines. A slow or idle transaction keeps every lock it took."],
    ["Where does PostgreSQL store a row lock?", "In the row header: the locker's transaction id goes in xmax (or a multixact id for several shared holders). A waiter waits on the holder's transaction id lock. No row locks in pg_locks, no limit on how many rows."],
    ["What does SELECT ... FOR UPDATE on a million rows cost in PostgreSQL?", "Every row header is rewritten: 84 MB of WAL for a 35 MB table in our run (54 MB without full-page images), and nothing added to pg_locks."],
    ["The four PostgreSQL row lock modes, weakest first?", "FOR KEY SHARE (foreign key checks), FOR SHARE, FOR NO KEY UPDATE (ordinary UPDATE), FOR UPDATE (DELETE, key change, SELECT FOR UPDATE)."],
    ["Why doesn't inserting an order block an update of the customer's balance?", "The foreign key check takes FOR KEY SHARE on the customer row, and an UPDATE that changes no key takes FOR NO KEY UPDATE. They don't conflict (since PostgreSQL 9.3)."],
    ["Which table lock blocks a plain SELECT in PostgreSQL?", "Only ACCESS EXCLUSIVE: most ALTER TABLE forms, DROP, TRUNCATE, VACUUM FULL, CLUSTER, LOCK TABLE."],
    ["Why can a 2 ms ALTER TABLE take a site down?", "It waits for ACCESS EXCLUSIVE behind a long transaction, and every new query on the table queues behind the waiting ALTER. Recorded: zero queries for 10 s. Fix: lock_timeout plus retries."],
    ["MySQL's equivalent of the DDL lock queue?", "Metadata locks: 'Waiting for table metadata lock'. Even ALGORITHM=INSTANT needs an exclusive MDL. Limit with lock_wait_timeout (default one year)."],
    ["Record, gap and next-key locks?", "Record: one index record. Gap: the interval before a record, blocks inserts only, compatible with other gap locks. Next-key: record plus the gap before it, the default for locking reads at Repeatable Read."],
    ["Why did an insert of k = 15 wait after SELECT ... WHERE k = 20 FOR UPDATE in MySQL?", "At Repeatable Read the read took a next-key lock on (20, 2), which covers the gap 10 to 20, and a gap lock up to 30. Inserts into either gap wait."],
    ["What happens to an InnoDB UPDATE whose WHERE column has no index?", "It locks every row it scans: 10,021 record locks for 100 matching rows at Repeatable Read. Read Committed releases the non-matching ones; an index fixes it."],
    ["How does PostgreSQL detect a deadlock?", "A waiting backend sleeps deadlock_timeout (1 s), then checks the wait-for graph once; if it finds a cycle it aborts its own transaction with SQLSTATE 40P01."],
    ["How does InnoDB detect a deadlock?", "Immediately, when a transaction has to wait (innodb_deadlock_detect). It rolls back the transaction with fewer rows changed, with error 1213; the whole transaction is rolled back."],
    ["Three ways to prevent deadlocks?", "Lock in a consistent order (ORDER BY id FOR UPDATE), keep transactions short, and lock less (indexes, atomic statements, Read Committed in MySQL). Plus retry the whole transaction on 40P01 / 1213."],
    ["When optimistic, when pessimistic locking?", "Pessimistic for hot rows and short work between read and write. Optimistic when conflicts are rare or the edit spans requests (version column sent with the form). An atomic UPDATE beats both when the logic fits in SQL."],
    ["Advisory locks: session or transaction level?", "pg_advisory_xact_lock is released at commit and is safe behind a transaction pooler. pg_advisory_lock survives commits until unlock or disconnect, which breaks with PgBouncer in transaction mode."]
  ];

  const QS = [
    { id: "lk-1", type: "single", diff: 1,
      stem: "<p>Session A updates row 1 and does not commit. Session B runs a plain <code>SELECT</code> of row 1 in PostgreSQL. What happens?</p>",
      options: [
        ["B waits until A commits.", "That is how a lock-based database without MVCC behaves. PostgreSQL readers never wait for row locks."],
        ["B gets an error.", "No error: readers and writers don't conflict."],
        ["B reads the old, committed version at once.", "Correct. B's snapshot doesn't count A's transaction as committed, so it reads the previous version; it takes only ACCESS SHARE on the table."],
        ["B reads A's uncommitted value.", "PostgreSQL never shows uncommitted data, even at Read Uncommitted."]
      ], correct: [2],
      explain: "<p>Only writers wait for writers. B waiting would require <code>FOR UPDATE</code>, <code>FOR SHARE</code>, or an <code>UPDATE</code> of its own.</p>" },
    { id: "lk-2", type: "single", diff: 2,
      stem: "<p>While B waits to update a row that A has updated, which of these does <code>pg_locks</code> show for B?</p>",
      options: [
        ["A row lock on the tuple, not granted.", "PostgreSQL doesn't keep row locks in pg_locks. B holds a tuple lock, but granted: it only marks B's place in line."],
        ["A ShareLock on A's transaction id, not granted.", "Correct. Recorded: transactionid 767 ShareLock granted = f for B, plus a granted tuple lock. The row lock itself is A's xid in the row's xmax."],
        ["An ACCESS EXCLUSIVE lock on the table, not granted.", "Both sessions hold ROW EXCLUSIVE on the table, granted; table locks are not the issue."],
        ["Nothing: waits on rows are not visible.", "They are visible as transactionid waits, and pg_blocking_pids(B) returns A's pid."]
      ], correct: [1],
      explain: "<p>That is why the wait event is <code>Lock:transactionid</code>, and why a row lock disappears exactly when the holder's transaction ends.</p>" },
    { id: "lk-3", type: "single", diff: 2,
      stem: "<p>A migration runs <code>ALTER TABLE orders ADD COLUMN note text</code> (a catalog-only change) while a report has been reading <code>orders</code> in an open transaction for ten minutes. What happens to new <code>SELECT</code>s on <code>orders</code>?</p>",
      options: [
        ["Nothing: SELECT and the report's lock are compatible.", "They are compatible with the report, but not with the ACCESS EXCLUSIVE request the ALTER has queued, and they wait behind it."],
        ["They wait behind the ALTER until the report ends and the ALTER finishes.", "Correct. Recorded: throughput went from about 180,000 queries a second to zero for the 10 s the ALTER waited."],
        ["The ALTER cancels the report.", "PostgreSQL never cancels a lock holder to let DDL through."],
        ["They read the table without the new column.", "They don't get to read anything until the queue moves."]
      ], correct: [1],
      explain: "<p>Set <code>lock_timeout</code> for migrations so the ALTER gives up after a second and retries, and limit idle transactions with <code>idle_in_transaction_session_timeout</code>.</p>" },
    { id: "lk-4", type: "multi", diff: 2,
      stem: "<p>Which statements take a table lock that blocks concurrent <code>INSERT</code>/<code>UPDATE</code>/<code>DELETE</code> on the table in PostgreSQL? Select all that apply.</p>",
      options: [
        ["<code>CREATE INDEX</code>", "Correct. SHARE conflicts with ROW EXCLUSIVE: writes wait for the whole build."],
        ["<code>CREATE INDEX CONCURRENTLY</code>", "SHARE UPDATE EXCLUSIVE lets writes continue; that is its purpose."],
        ["<code>VACUUM</code>", "SHARE UPDATE EXCLUSIVE too: reads and writes continue."],
        ["<code>ALTER TABLE ... ADD COLUMN</code>", "Correct. ACCESS EXCLUSIVE blocks everything, if only for a moment when no rewrite is needed."],
        ["<code>SELECT ... FOR UPDATE</code>", "ROW SHARE at table level, compatible with ROW EXCLUSIVE. It locks only the rows it reads."]
      ], correct: [0, 3],
      explain: "<p>Recorded in <code>pg_locks</code>: CREATE INDEX took ShareLock, ALTER TABLE ADD COLUMN AccessExclusiveLock, SELECT FOR UPDATE RowShareLock.</p>" },
    { id: "lk-5", type: "single", diff: 2,
      stem: "<p>In MySQL at Repeatable Read, table <code>t</code> has an index on <code>k</code> and rows with k = 10, 20, 30. Session A runs <code>SELECT * FROM t WHERE k = 25 FOR UPDATE</code> (no row matches). Which insert from session B waits?</p>",
      options: [
        ["None: no row matched, so nothing is locked.", "That is true at Read Committed. At Repeatable Read the scan stopped at (30, 3) and locked the gap before it."],
        ["Only an insert with k = 25.", "Any insert into the gap from 20 to 30 waits, including a new k = 20 row whose id sorts after (20, 2)."],
        ["Any insert with k from 10 to 30.", "The gap from 10 to 20 is not locked; k = 15 went in."],
        ["Inserts with k = 25, and also a new row with k = 20 and a higher id.", "Correct. Recorded: the only lock was X,GAP on (30, 3); (13, 25) and (12, 20) waited, (11, 15) and (14, 35) went in."]
      ], correct: [3],
      explain: "<p>Gap locks are on positions in the index, which is ordered by (k, id), so the boundary between gaps falls between index entries, not between values of k.</p>" },
    { id: "lk-6", type: "single", diff: 3,
      stem: "<p>Two MySQL sessions each run <code>SELECT ... WHERE room = 1 AND day = '2027-01-15' FOR UPDATE</code> (no such booking yet, unique key on room and day), then each inserts that booking. What happens at Repeatable Read?</p>",
      options: [
        ["Deadlock: both hold gap locks, and each insert waits for the other's gap lock.", "Correct. Recorded: the second session's SELECT didn't wait, the first insert waited, and the second insert got error 1213 at once; the first then succeeded."],
        ["The second SELECT waits until the first transaction commits, so it sees the booking.", "Gap locks don't conflict with each other, so both SELECTs return at once."],
        ["The second insert gets a duplicate-key error.", "That is what PostgreSQL does (no gap lock, the unique index makes it wait). MySQL deadlocks first."],
        ["Both inserts succeed, creating a double booking.", "The unique key makes that impossible."]
      ], correct: [0],
      explain: "<p>Replace check-then-insert with one atomic statement, catch the duplicate-key error, or use Read Committed, where this gap lock isn't taken.</p>" },
    { id: "lk-7", type: "single", diff: 2,
      stem: "<p>In PostgreSQL, A starts waiting for B, and 0.5 s later B starts waiting for A. With default settings, what happens?</p>",
      options: [
        ["Both wait forever, because lock_timeout is 0.", "lock_timeout only limits waits; deadlock detection is separate and always on."],
        ["About 1 s after A began waiting, A's check finds the cycle and A's transaction is aborted.", "Correct. Recorded: A's error arrived 1,001 ms after its statement, and B continued. Had B closed the cycle later than that second, B would have been the victim."],
        ["B gets an error immediately, because its wait closed the cycle.", "That is InnoDB's behaviour. PostgreSQL waits deadlock_timeout before checking."],
        ["The transaction with fewer changed rows is aborted.", "That is InnoDB's victim rule. PostgreSQL aborts the backend that finds the cycle."]
      ], correct: [1],
      explain: "<p>Either way, the victim's whole transaction is rolled back and the application must retry from BEGIN on SQLSTATE 40P01.</p>" },
    { id: "lk-8", type: "single", diff: 2,
      stem: "<p>Eight workers claim jobs with <code>SELECT id FROM jobs WHERE status = 'pending' ORDER BY id LIMIT 1 FOR UPDATE</code>, each spending 10 ms per job inside the transaction. Roughly how many jobs per second did eight workers manage, compared with one?</p>",
      options: [
        ["About 8 times as many.", "That is what SKIP LOCKED achieved (672 vs 85 jobs a second)."],
        ["About 4 times as many, limited by CPU.", "The workers weren't busy; they were waiting."],
        ["About the same: 88 vs 87 jobs a second.", "Correct. Every worker asks for the same first row, so they run one at a time."],
        ["Fewer, because of deadlocks.", "No deadlocks: each worker waits for one row and holds nothing else."]
      ], correct: [2],
      explain: "<p>Adding <code>SKIP LOCKED</code> lets each worker take the next unlocked row; the same results held in MySQL 8.4 (88 vs 662 jobs a second for eight workers).</p>" },
    { id: "lk-9", type: "single", diff: 2,
      stem: "<p>Eight clients do read, 2 ms of work, write on a set of hot rows. When was optimistic locking (version check and retry) clearly better than <code>SELECT ... FOR UPDATE</code> in our runs?</p>",
      options: [
        ["Always: it never blocks.", "On one hot row it retried 6.3 times per success and did fewer writes (291 vs 339 a second) with a 119 ms p95."],
        ["Only on a single hot row, where locks queue up.", "That is where it was worst."],
        ["Never: retries always cost more than waiting.", "From 64 rows up, conflicts were rare and optimistic did about 40% more writes a second."],
        ["When the clients spread over 64 rows or more, so conflicts were rare.", "Correct. 2,043 vs 1,437 writes a second at 64 rows and 2,250 vs 1,530 at 10,000, with 0.09 and 0 retries per success."]
      ], correct: [3],
      explain: "<p>Optimistic locking wins when collisions are rare and when a lock can't be held, such as an edit that spans two HTTP requests. Under heavy contention, waiting is cheaper than retrying.</p>" },
    { id: "lk-10", type: "single", diff: 3,
      stem: "<p>A service behind PgBouncer in transaction mode uses <code>SELECT pg_advisory_lock(42)</code> to make sure a cron job runs once, and <code>pg_advisory_unlock(42)</code> at the end. Sometimes two copies run, and sometimes the lock is never released. Why?</p>",
      options: [
        ["Advisory locks are released at every commit.", "That is the _xact_ form. The session form survives commits, which is exactly the trouble here."],
        ["The session-level lock belongs to whichever server connection ran that statement, and later statements of the same client can run on other connections.", "Correct. Use pg_advisory_xact_lock inside one transaction (or a session pooler) so the lock and its release happen on one connection."],
        ["Advisory locks don't work across databases.", "They are per database, but that doesn't explain double runs from one database."],
        ["The key 42 collides with a row lock on id 42.", "Advisory locks live in their own namespace and never conflict with row locks."]
      ], correct: [1],
      explain: "<p>The unlock may reach a connection that doesn't hold the lock (it returns false with a warning), while the connection that does hold it goes back to the pool still holding it.</p>" }
  ];

  const OES = [
    { id: "lk-oe-1", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "What causes a deadlock, and how do you avoid it?",
      model: "<h4>Middle answer</h4><p>A deadlock is a cycle of waits: transaction A holds a lock B needs while B holds a lock A needs. The usual cause is two transactions locking the same rows in opposite order, like two transfers between the same accounts in opposite directions. The database detects the cycle and rolls one transaction back with an error. To avoid it, lock rows in a consistent order (for example by primary key), keep transactions short, and retry the whole transaction when you get a deadlock error.</p><h4>Senior points</h4><p>Detection differs: PostgreSQL waits deadlock_timeout (1 s) before a waiting backend checks the wait-for graph, then aborts its own transaction with 40P01, so the victim is whoever checks first after the cycle forms; InnoDB checks immediately when a transaction must wait and rolls back the one with fewer changed rows (1213). Prevention in practice: SELECT ... WHERE id IN (...) ORDER BY id FOR UPDATE before changing several rows; sort batch updates; no network calls inside transactions. MySQL adds deadlocks without shared rows: at Repeatable Read two sessions that check a free slot with SELECT ... FOR UPDATE both get the same gap lock, and their inserts deadlock (recorded); fix it with an atomic insert or Read Committed, and index the columns in locking WHERE clauses so they don't lock whole ranges. Retry from BEGIN, not the failed statement, because the whole transaction was rolled back; in MySQL the session is back in autocommit. Monitor: PostgreSQL logs both statements; MySQL needs innodb_print_all_deadlocks.</p>",
      must: ["Cycle of waits, opposite lock order as the classic cause.", "The database detects it and rolls back one transaction.", "Consistent lock order and retries."],
      nice: ["Short transactions; no external calls inside them."],
      senior: ["Detection and victim choice in each engine.", "Gap-lock deadlocks in MySQL and how to remove them."],
      flags: ["Says a lock timeout is how deadlocks are resolved.", "Retries only the failed statement."],
      follow: ["How would you find which code paths deadlock?", "Why does the same booking code deadlock in MySQL and not in PostgreSQL?"] },
    { id: "lk-oe-2", code: "C", label: "Comparison", diff: 2,
      prompt: "Optimistic vs pessimistic locking: what are they, and when do you use each?",
      model: "<h4>Middle answer</h4><p>Pessimistic locking locks the row when you read it, with SELECT ... FOR UPDATE, so nobody else can change it until you commit. Optimistic locking reads without a lock and checks at write time that nobody changed the row, usually with a version column: UPDATE ... SET version = version + 1 WHERE id = ? AND version = ?; if no row is updated, you retry or report a conflict. Pessimistic suits high contention; optimistic suits low contention.</p><h4>Senior points</h4><p>Recorded with 8 clients doing read, 2 ms of work, write: on one hot row pessimistic did 339 writes a second with every write applied, optimistic 291 with 6.3 retries per success and a 119 ms p95, and the naive version lost 86% of its updates. Over 64 rows or more optimistic did about 40% more writes, since it holds no lock while the client works and needs no BEGIN and COMMIT round trips. Optimistic is the only option when the read and the write are in different requests (an edit form), and ORMs implement it (@Version, lock_version). If the change fits one statement (balance = balance - 1) use that: atomic, no version, row lock held only for the statement. Under Repeatable Read in PostgreSQL even FOR UPDATE can fail with a serialization error, so a retry loop is needed anyway. Retries need a cap and backoff; under heavy contention optimistic can starve some clients.</p>",
      must: ["Both definitions with SQL.", "Contention decides: high favours pessimistic, low favours optimistic."],
      nice: ["Atomic UPDATE as the third option."],
      senior: ["Multi-request edits need optimistic.", "Numbers or reasoning on retries vs waiting; lock held during app work."],
      flags: ["Thinks optimistic locking needs no retry handling.", "Holds a pessimistic lock across user think time."],
      follow: ["How would you implement optimistic locking without a version column?", "What happens under Repeatable Read?"] },
    { id: "lk-oe-3", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Design a job queue on PostgreSQL that several workers can consume in parallel.",
      model: "<h4>Middle answer</h4><p>A jobs table with a status column. Each worker claims a job with SELECT ... WHERE status = 'pending' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED inside a transaction, processes it, marks it done and commits. SKIP LOCKED makes each worker skip jobs that others hold, so they don't wait for each other; without it they all queue on the same first row.</p><h4>Senior points</h4><p>Recorded: with 10 ms jobs, 8 workers did 88 jobs a second with plain FOR UPDATE and 672 with SKIP LOCKED (MySQL 8.4: 88 and 662). For long jobs don't hold the transaction open: claim with UPDATE ... SET status = 'running', locked_until = now() + interval ... WHERE id = (SELECT ... FOR UPDATE SKIP LOCKED) RETURNING, commit, process, then mark done; a sweeper returns jobs past locked_until, so a dead worker's job comes back. Use a partial index on pending jobs, claim in batches for small jobs, and delete or archive finished jobs because every state change creates a dead version that autovacuum must clean (a held horizon hurts queue tables first). LISTEN/NOTIFY can wake workers instead of polling. Exactly-once is not possible: a worker can finish the work and crash before marking it done, so jobs must be idempotent. Past a few thousand jobs a second or for fan-out, use a broker; the database queue's advantage is that the job is enqueued in the same transaction as the business change.</p>",
      must: ["FOR UPDATE SKIP LOCKED and why.", "Mark done in the same transaction or with a lease."],
      nice: ["Partial index; batch claims."],
      senior: ["Long jobs: short claim transactions with a lease and a sweeper.", "Idempotency, bloat and when to use a broker."],
      flags: ["Polls with plain SELECT and then UPDATE, so two workers take the same job.", "Holds a transaction open for minutes per job without mentioning the cost."],
      follow: ["How do you avoid two workers processing the same job after a crash?", "What does SKIP LOCKED do to a report on the same table?"] },
    { id: "lk-oe-4", code: "D", label: "Design / debugging", diff: 3,
      prompt: "During a deploy, a migration added a nullable column, which should be instant, and the API timed out on that table for about ten seconds. Explain and prevent it.",
      model: "<h4>Middle answer</h4><p>ALTER TABLE needs an ACCESS EXCLUSIVE lock, which conflicts with every query. Some long transaction held a lock on the table, so the ALTER waited, and new queries queued behind the waiting ALTER. When the long transaction ended, the ALTER ran in milliseconds and everything resumed. Prevent it by setting lock_timeout for migrations and retrying.</p><h4>Senior points</h4><p>Recorded on PostgreSQL 18: pgbench lookups fell from about 180,000 a second to zero for the 10 s the ALTER waited behind an idle transaction, and with lock_timeout = '1s' and retries each failed attempt cost one second of queueing instead. Find the holder with pg_stat_activity and pg_blocking_pids (wait_event relation, the holder often 'idle in transaction'). Prevent: lock_timeout of a few hundred ms to a few seconds plus retries in the migration tool, idle_in_transaction_session_timeout and statement_timeout for application roles, long reports and pg_dump on a replica, and checking which DDL forms need ACCESS EXCLUSIVE and whether they rewrite the table (adding a column with a constant default doesn't since PostgreSQL 11; changing a type does). Use CREATE INDEX CONCURRENTLY and NOT VALID plus VALIDATE CONSTRAINT to keep the strong lock short. MySQL has the same queue in metadata locks ('Waiting for table metadata lock', even for ALGORITHM=INSTANT), limited by lock_wait_timeout, whose default is a year.</p>",
      must: ["ACCESS EXCLUSIVE and the queue behind a waiting lock.", "A long or idle transaction as the cause.", "lock_timeout and retry."],
      nice: ["How to find the holder."],
      senior: ["Timeouts for idle transactions; which DDL forms need the lock or a rewrite.", "The MySQL MDL equivalent."],
      flags: ["Blames the ALTER's own duration.", "Suggests running migrations at night as the only fix."],
      follow: ["Which other DDL takes ACCESS EXCLUSIVE?", "How does CREATE INDEX CONCURRENTLY avoid blocking writes?"] },
    { id: "lk-oe-5", code: "W", label: "Why / mechanism", diff: 3,
      prompt: "What are gap locks in InnoDB, why do they exist, and when do they cause trouble?",
      model: "<h4>Middle answer</h4><p>A gap lock locks the space between index records, so no other transaction can insert into it. InnoDB uses gap and next-key locks (record plus the gap before it) for locking reads at Repeatable Read, so a range read with FOR UPDATE can't see new rows appear if it runs again. Gap locks only block inserts, and gap locks from different transactions don't conflict.</p><h4>Senior points</h4><p>They cause trouble because they lock more than the rows you meant. Recorded on rows k = 10, 20, 30: SELECT ... WHERE k = 20 FOR UPDATE blocked inserts of 15 and 25; WHERE k = 25, which matched nothing, still locked the gap from 20 to 30; WHERE k > 25 locked up to the supremum, blocking 35. A unique lookup that finds its row locks only the record. A locking statement locks every record it examines, so an UPDATE whose WHERE column has no index took 10,021 locks on a 10,000-row table and blocked updates of unrelated rows. Two sessions holding the same gap lock deadlock when both insert into it, the classic check-then-insert deadlock. Remedies: index the predicates of locking statements, use unique lookups, replace check-then-insert with an atomic insert, or run at Read Committed, where gap locks are used only for foreign key and duplicate checks and non-matching rows are unlocked; that requires row-based binary logging and gives up phantom protection for locking reads. PostgreSQL has no gap locks: it prevents phantoms only at Serializable, with predicate locks that never block.</p>",
      must: ["Locks the interval between index records; blocks inserts only.", "Exists for Repeatable Read locking reads (phantoms)."],
      nice: ["Next-key lock as record plus gap; gap locks compatible with each other."],
      senior: ["Concrete surprises: empty-range locks, no-index UPDATE locking everything, check-then-insert deadlock.", "Read Committed as a remedy and its cost; PostgreSQL's different approach."],
      flags: ["Thinks gap locks exist in PostgreSQL.", "Says gap locks block reads."],
      follow: ["What does data_locks show for a next-key lock?", "Why might a team switch MySQL to Read Committed?"] }
  ];

  const WRONG = [
    ["With MVCC there are no locks.", "Readers take no row locks; writers still lock every row they change, until commit, and DDL takes table locks that can block reads."],
    ["A row lock is released when the statement finishes.", "Both engines hold row locks until the transaction ends. An idle transaction keeps all its locks."],
    ["ALTER TABLE ADD COLUMN is instant, so it is safe at any time.", "It is instant once it has its ACCESS EXCLUSIVE lock. While it waits for one, every new query queues behind it: zero queries for 10 s in our run."],
    ["Deadlocks are resolved by the lock wait timeout.", "Both engines detect deadlocks and roll back a victim: InnoDB immediately, PostgreSQL after deadlock_timeout (1 s). The timeouts are for ordinary long waits."],
    ["After a deadlock error, retry the statement that failed.", "The victim's whole transaction was rolled back. Retry from BEGIN; in MySQL the session is even back in autocommit."],
    ["If two transactions never touch the same row, they can't deadlock.", "In MySQL two sessions that checked the same free slot held the same gap lock, and their inserts deadlocked without any shared row."],
    ["SELECT ... FOR UPDATE on a row that doesn't exist reserves it.", "PostgreSQL locks nothing when no row matches. InnoDB locks a gap, which other sessions can lock too. Only a unique constraint stops the duplicate."],
    ["Optimistic locking is always faster because it never waits.", "On one hot row it retried 6.3 times per success and did fewer writes than FOR UPDATE, with a 119 ms p95. It wins only when conflicts are rare."],
    ["Locking rows is free in PostgreSQL because there is no lock table.", "There is no memory limit, but each locked row's header is rewritten: FOR UPDATE on a million rows wrote 84 MB of WAL."]
  ];

  Course.lesson({
    id: "m03-l04", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("lkmL", lkmL, v => { lkmL = v; lkmH = v ? 0 : 7; lkmR = v ? 3 : 0; renderLkm(); });
      renderLkm();
      segInit("ddlM", ddlM, v => { ddlM = v; renderDdl(); });
      renderDdl();
      $("#gapS").innerHTML = GSTMT.map((s, i) => '<button type="button" data-v="' + i + '">' + esc(s[1]) + "</button>").join("");
      segInit("gapS", gapS, v => { gapS = v; renderGap(); });
      segInit("gapI", gapI, v => { gapI = v; renderGap(); });
      renderGap();
      segInit("dlC", dlC, v => { dlC = v; dlP = 1; renderDl(); });
      $("#dlNext").addEventListener("click", () => { dlP++; renderDl(); });
      $("#dlBack").addEventListener("click", () => { dlP--; renderDl(); });
      $("#dlAll").addEventListener("click", () => { dlP = DL[dlC].steps.length; renderDl(); });
      renderDl();
      Course.onTheme(() => renderDl());
      segInit("quE", quE, v => { quE = v; renderQu(); });
      renderQu();
      segInit("occK", occK, v => { occK = v; renderOcc(); });
      renderOcc();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
