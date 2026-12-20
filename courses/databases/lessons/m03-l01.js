/* Lesson III.1 (m03-l01): ACID, letter by letter.
 * Widgets: rollback cost by size (rb), one failure in two engines (fo), who enforces a rule (inv),
 * where the commit was when it failed (cm). rb and fo are recorded; inv quotes recorded errors; cm is the
 * documented commit path, with the waiting-standby case recorded.
 * Every number comes from PostgreSQL 18.7 (docker postgres:18) and MySQL 8.4 (docker mysql:8.4) on 2026-12-20,
 * 4 vCPU VM, default settings.
 * rb: CREATE TABLE big (id bigint PRIMARY KEY, n int NOT NULL, note text/varchar(100)), 80-character note, loaded,
 *     VACUUM ANALYZE (PostgreSQL) / ANALYZE TABLE (MySQL); BEGIN; UPDATE big SET n = n + 1; ROLLBACK; then the same
 *     with COMMIT. One run per size; psql \timing and mysql's own times. WAL = pg_current_wal_lsn() difference.
 * fo: psql -e / mysql -vvv transcripts; accounts (1 alice 400, 2 bob 600), transfers (42). Lock timeout: a second
 *     session held Bob's row; deadlock: a second session moved 100 Alice -> Bob locking Alice first. Cancel: 5,000,000
 *     rows, pg_cancel_backend / KILL QUERY after 8 s; MySQL trx_rows_modified polled every 0.5 s. */
(function () {
  const { $, segInit, escapeHTML, svgEl, css } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function ms(t) {
    if (t >= 1000) return (t / 1000).toFixed(2) + " s";
    if (t >= 100) return Math.round(t) + " ms";
    if (t >= 10) return t.toFixed(1) + " ms";
    if (t >= 1) return t.toFixed(2) + " ms";
    return t.toFixed(2) + " ms";
  }

  /* ---------------------------------------------------------------- rollback cost (rb), recorded */
  const RB = {
    rows: [100000, 1000000, 5000000],
    pgUpd: [286.7, 3345.0, 14848.4], pgRb: [0.272, 0.223, 0.232], pgCommit: [3.5, 16.9, 3.3],
    pgSize: [[12, 24], [120, 240], [601, 1202]], pgWal: [39, 422, 2127], pgVac: [37.7, 531.8, 5628.0],
    myUpd: [210, 2730, 13280], myRb: [170, 2440, 12130], myCommit: [30, 300, 1080]
  };
  let rbN = 1;
  function logPct(v) { const lo = Math.log10(0.1), hi = Math.log10(20000); return Math.max(2, Math.min(100, 100 * (Math.log10(v) - lo) / (hi - lo))); }
  function renderRB() {
    const i = rbN;
    const rows = [
      ["PostgreSQL", "UPDATE every row", RB.pgUpd[i], ""],
      ["PostgreSQL", "ROLLBACK", RB.pgRb[i], "ac-good"],
      ["MySQL 8.4", "UPDATE every row", RB.myUpd[i], ""],
      ["MySQL 8.4", "ROLLBACK", RB.myRb[i], "ac-bad"]
    ];
    $("#rbRows").innerHTML = rows.map(r =>
      '<div class="ap-row ' + r[3] + '"><div class="ap-name"><b>' + r[0] + '</b><span class="ap-sub">' + r[1] + '</span></div>' +
      '<div class="ap-bar"><i style="width:' + logPct(r[2]).toFixed(1) + '%"></i></div>' +
      '<div class="ap-num"><span>' + ms(r[2]) + "</span></div></div>").join("");
    const s = RB.pgSize[i];
    $("#rbK").innerHTML =
      kpi("PostgreSQL table after ROLLBACK", s[0] + " &#8594; " + s[1] + " MB", "dead row versions wait for VACUUM") +
      kpi("WAL written by the aborted UPDATE", nf(RB.pgWal[i]) + " MB", "the work is logged before anyone knows it will abort") +
      kpi("VACUUM to clean up", ms(RB.pgVac[i]), "table back to " + s[0] + " MB") +
      kpi("COMMIT of the same UPDATE", "PG " + ms(RB.pgCommit[i]) + " &middot; MySQL " + ms(RB.myCommit[i]), "MySQL writes the binary log at commit");
  }

  /* ---------------------------------------------------------------- one failure, two engines (fo), recorded */
  const DEB = "UPDATE accounts SET balance = balance - 100 WHERE id = 1;";
  const CRE = "UPDATE accounts SET balance = balance + 100 WHERE id = 2;";
  const ABORTED = "ERROR:  current transaction is aborted, commands ignored until end of transaction block";
  const FO = [
    { setup: "Transfer 42 already ran. The application retries it (say, after a timeout) and logs any error without stopping, then commits.",
      pg: { lines: [["sql", "BEGIN;"], ["ok", "BEGIN"], ["sql", DEB], ["ok", "UPDATE 1"], ["sql", CRE], ["ok", "UPDATE 1"],
          ["sql", "INSERT INTO transfers VALUES (42, 1, 2, 100);"], ["err", "ERROR:  duplicate key value violates unique constraint \"transfers_pkey\"\nDETAIL:  Key (id)=(42) already exists."],
          ["sql", "SELECT balance FROM accounts WHERE id = 1;"], ["err", ABORTED], ["sql", "COMMIT;"], ["warn", "ROLLBACK"]],
        a: 400, b: 600, outcome: "Nothing committed",
        why: "The duplicate key marked the whole transaction failed. Every later statement is refused, and <code>COMMIT</code> answers <code>ROLLBACK</code>: the retry cannot do anything twice." },
      my: { lines: [["sql", "BEGIN;"], ["ok", "Query OK, 0 rows affected"], ["sql", DEB.replace(";", "")], ["ok", "Query OK, 1 row affected"], ["sql", CRE.replace(";", "")], ["ok", "Query OK, 1 row affected"],
          ["sql", "INSERT INTO transfers VALUES (42, 1, 2, 100)"], ["err", "ERROR 1062 (23000): Duplicate entry '42' for key 'transfers.PRIMARY'"],
          ["sql", "SELECT balance FROM accounts WHERE id = 1"], ["ok", "300"], ["sql", "COMMIT"], ["ok", "Query OK, 0 rows affected"]],
        a: 300, b: 700, outcome: "Debit and credit committed",
        why: "InnoDB rolled back only the failed INSERT. The transaction stayed open with both updates, and <code>COMMIT</code> committed them: the transfer happened twice. The total is still 1,000, which is why such bugs hide until someone reconciles transfers against balances." } },
    { setup: "A second session holds a lock on Bob's row and does not commit. This session's lock timeout is 2 seconds.",
      pg: { lines: [["sql", "SET lock_timeout = '2s';"], ["ok", "SET"], ["sql", "BEGIN;"], ["ok", "BEGIN"], ["sql", DEB], ["ok", "UPDATE 1"], ["sql", CRE],
          ["err", "ERROR:  canceling statement due to lock timeout\nCONTEXT:  while updating tuple (0,8) in relation \"accounts\""],
          ["sql", "SELECT balance FROM accounts WHERE id = 1;"], ["err", ABORTED], ["sql", "COMMIT;"], ["warn", "ROLLBACK"]],
        a: 400, b: 600, outcome: "Nothing committed",
        why: "A lock timeout is an error like any other: the transaction is aborted and the debit goes with it. Retry the whole transaction." },
      my: { lines: [["sql", "SET innodb_lock_wait_timeout = 2"], ["ok", "Query OK, 0 rows affected"], ["sql", "BEGIN"], ["ok", "Query OK, 0 rows affected"], ["sql", DEB.replace(";", "")], ["ok", "Query OK, 1 row affected"], ["sql", CRE.replace(";", "")],
          ["err", "ERROR 1205 (HY000): Lock wait timeout exceeded; try restarting transaction"],
          ["sql", "SELECT balance FROM accounts WHERE id = 1"], ["ok", "300"], ["sql", "COMMIT"], ["ok", "Query OK, 0 rows affected"]],
        a: 300, b: 600, outcome: "Debit committed, credit lost",
        why: "A lock wait timeout rolls back only the statement that waited (unless the server runs with <code>innodb_rollback_on_timeout</code>, off by default). The debit stayed in the open transaction and <code>COMMIT</code> made it permanent: 100 is gone. The error text says \"try restarting transaction\", but nothing restarted it." } },
    { setup: "Another session transfers 100 from Alice to Bob (it locks Alice first). This session moves 50 from Bob to Alice (it locks Bob first), then adds a bonus of 7 to Bob. Both start at 400 / 600.",
      pg: { lines: [["sql", "BEGIN;"], ["ok", "BEGIN"], ["sql", "UPDATE accounts SET balance = balance - 50 WHERE id = 2;"], ["ok", "UPDATE 1"],
          ["sql", "UPDATE accounts SET balance = balance + 50 WHERE id = 1;"], ["err", "ERROR:  deadlock detected\nDETAIL:  Process 127 waits for ShareLock on transaction 775; blocked by process 120.\nProcess 120 waits for ShareLock on transaction 776; blocked by process 127."],
          ["sql", "UPDATE accounts SET balance = balance + 7 WHERE id = 2;"], ["err", ABORTED], ["sql", "COMMIT;"], ["warn", "ROLLBACK"]],
        a: 300, b: 700, outcome: "This transaction aborted; the other committed",
        why: "PostgreSQL picked this session as the victim after <code>deadlock_timeout</code> (1 s). Its whole transaction is aborted, including the bonus. The other session's transfer committed: 300 / 700." },
      my: { lines: [["sql", "BEGIN"], ["ok", "Query OK, 0 rows affected"], ["sql", "UPDATE accounts SET balance = balance - 50 WHERE id = 2"], ["ok", "Query OK, 1 row affected"],
          ["sql", "UPDATE accounts SET balance = balance + 50 WHERE id = 1"], ["err", "ERROR 1213 (40001): Deadlock found when trying to get lock; try restarting transaction"],
          ["sql", "UPDATE accounts SET balance = balance + 7 WHERE id = 2"], ["ok", "Query OK, 1 row affected (1.00 sec)"], ["sql", "COMMIT"], ["ok", "Query OK, 0 rows affected"]],
        a: 300, b: 707, outcome: "Rolled back; the next statement committed alone",
        why: "A deadlock is the case where InnoDB rolls back the <i>whole</i> transaction. The session is then back in autocommit, so the bonus ran as its own transaction: it waited 1 s for the other session's lock and committed immediately. The final <code>COMMIT</code> had nothing to do. Bob has 7 that no complete transaction gave him." } },
    { setup: "A migration-style transaction: change data, create a table, then change its mind.",
      pg: { lines: [["sql", "BEGIN;"], ["ok", "BEGIN"], ["sql", DEB], ["ok", "UPDATE 1"], ["sql", "CREATE TABLE audit (id int);"], ["ok", "CREATE TABLE"], ["sql", "ROLLBACK;"], ["ok", "ROLLBACK"],
          ["sql", "SELECT count(*) FROM information_schema.tables WHERE table_name = 'audit';"], ["ok", "0"]],
        a: 400, b: 600, outcome: "Everything rolled back, the table too",
        why: "DDL is transactional in PostgreSQL. A migration can create tables, add columns and move data in one transaction and fail as a whole." },
      my: { lines: [["sql", "BEGIN"], ["ok", "Query OK, 0 rows affected"], ["sql", DEB.replace(";", "")], ["ok", "Query OK, 1 row affected"], ["sql", "CREATE TABLE audit (id int)"], ["ok", "Query OK, 0 rows affected"], ["sql", "ROLLBACK"], ["ok", "Query OK, 0 rows affected"],
          ["sql", "SELECT count(*) FROM information_schema.tables WHERE table_name = 'audit'"], ["ok", "1"]],
        a: 300, b: 600, outcome: "Debit and table both committed",
        why: "<code>CREATE TABLE</code> causes an implicit commit: the debit was committed before the table was created, and <code>ROLLBACK</code> found no transaction to undo. Every statement said OK." } },
    { setup: "A batch job runs <code>UPDATE big SET n = n + 1</code> on 5,000,000 rows inside a transaction. After 8 seconds an operator cancels it.",
      pg: { lines: [["sql", "BEGIN;"], ["ok", "BEGIN"], ["sql", "UPDATE big SET n = n + 1;"], ["note", "-- pg_cancel_backend(pid) from another session after 8 s"], ["err", "ERROR:  canceling statement due to user request"], ["note", "Time: 8020.500 ms (00:08.021)"], ["sql", "ROLLBACK;"], ["warn", "ROLLBACK"], ["note", "Time: 0.559 ms"]],
        stop: "0.12 s", undo: "none", outcome: "Stopped at once",
        why: "The statement ended 0.12 s after the cancel and the rollback took 0.56 ms: there is nothing to undo, only a status to set. The cost moves to VACUUM, which must remove every row version the update had written." },
      my: { lines: [["sql", "BEGIN"], ["ok", "Query OK, 0 rows affected"], ["sql", "UPDATE big SET n = n + 1"], ["note", "-- KILL QUERY from another session after 8 s: trx_rows_modified = 3,445,576"],
          ["note", "-- trx_state = ROLLING BACK; trx_rows_modified polled every ~2 s:\n--   3,440,899  2,654,429  2,035,879  1,353,912  664,663  (gone at 9.5 s)"], ["err", "ERROR 1317 (70100): Query execution was interrupted"]],
        stop: "about 9.5 s", undo: "3,445,576 rows", outcome: "Kept working, backwards",
        why: "The killed statement had to be undone row by row from the undo log: 3,445,576 rows took about 9.5 s, longer than the 8 s it ran. In production this is the job that \"won't die\" after KILL; a restart does not help, because crash recovery rolls back the same transaction." } }
  ];
  let foS = 0, foE = 0;
  function renderFO() {
    const sc = FO[foS], r = foE ? sc.my : sc.pg;
    $("#foSetup").innerHTML = "<b>Setup.</b> " + sc.setup;
    $("#foTx").innerHTML = r.lines.map(l => {
      const t = esc(l[1]);
      if (l[0] === "sql") return '<span class="ac-sql">' + (foE ? "mysql&gt; " : "postgres=# ") + t + "</span>";
      return '<span class="ac-' + l[0] + '">' + t + "</span>";
    }).join("\n");
    if (r.a !== undefined) {
      const tot = r.a + r.b;
      $("#foK").innerHTML = kpi("Alice", nf(r.a), r.a === 400 ? "unchanged" : (r.a - 400 > 0 ? "+" : "") + (r.a - 400)) +
        kpi("Bob", nf(r.b), r.b === 600 ? "unchanged" : "+" + (r.b - 600)) +
        kpi("Total", nf(tot), tot === 1000 ? "as it should be" : "should be 1,000", tot === 1000 ? "ac-ok" : "ac-bad") +
        kpi("Outcome", r.outcome, "", (foS === 2 && !foE) ? "" : (r.a === 400 && r.b === 600 ? "ac-ok" : "ac-bad"));
    } else {
      $("#foK").innerHTML = kpi("Time to stop after the cancel", r.stop, "", foE ? "ac-bad" : "ac-ok") + kpi("Rows to undo", r.undo) + kpi("Outcome", r.outcome);
    }
    $("#foWhy").innerHTML = r.why;
  }

  /* ---------------------------------------------------------------- who enforces this rule (inv) */
  const INV_OPTS = ["CHECK or NOT NULL", "Unique index", "Foreign key", "EXCLUDE constraint", "No constraint: transaction logic or the application"];
  const INV = [
    { short: "Balance &#8805; 0", rule: "An account balance never goes below zero.", ans: 0,
      why: "<code>CHECK (balance &gt;= 0)</code> on the column. The lab's accounts table has it: an UPDATE that took Alice to -600 failed with <code>new row for relation \"accounts\" violates check constraint \"accounts_balance_check\"</code>. MySQL enforces CHECK since 8.0.16." },
    { short: "Stock &#8805; 0", rule: "Stock never goes below zero, even when two customers buy the last item at the same moment.", ans: 0,
      why: "Still a <code>CHECK (stock &gt;= 0)</code>, as long as the database does the arithmetic: <code>UPDATE products SET stock = stock - 1 WHERE id = 1</code>. With stock 1, two sessions ran it at once: the second waited for the first's row lock, re-read the row (now 0), computed -1 and failed <code>products_stock_check</code>. If the application reads the stock, subtracts in code and writes <code>stock = 0</code> back, both writes pass the check and the item is sold twice (lesson III.5)." },
    { short: "Email unique", rule: "Each email address belongs to at most one user, ignoring upper and lower case.", ans: 1,
      why: "A unique index on an expression: <code>CREATE UNIQUE INDEX ON users (lower(email))</code>. A plain <code>UNIQUE (email)</code> would let <code>Ann@x.io</code> and <code>ann@x.io</code> both in. MySQL 8.0.13 and later accept the same thing as a functional key part, <code>UNIQUE ((lower(email)))</code>." },
    { short: "One active", rule: "A user has at most one active subscription, and any number of cancelled ones.", ans: 1,
      why: "A partial unique index: <code>CREATE UNIQUE INDEX one_active_per_user ON subscriptions (user_id) WHERE status = 'active'</code>. Recorded: the cancelled row went in, a second active row failed with <code>duplicate key value violates unique constraint \"one_active_per_user\"</code>. MySQL has no partial indexes; the usual trick is a generated column that holds <code>user_id</code> only when active (NULL otherwise) with a unique index on it, since NULLs never collide." },
    { short: "Item has order", rule: "Every order item belongs to an order that exists.", ans: 2,
      why: "<code>REFERENCES orders (id)</code>. Declared <code>DEFERRABLE INITIALLY DEFERRED</code> in PostgreSQL, it is checked at COMMIT, which lets you insert items before their order inside one transaction; the lab's COMMIT failed with <code>violates foreign key constraint \"order_items_order_id_fkey\"</code> when the order never came. MySQL checks foreign keys immediately, and not at all while <code>foreign_key_checks = 0</code>." },
    { short: "No overlap", rule: "A room is never booked for two overlapping date ranges.", ans: 3,
      why: "<code>EXCLUDE USING gist (room WITH =, during WITH &amp;&amp;)</code>, with the <code>btree_gist</code> extension for the equality part. Recorded: <code>conflicting key value violates exclusion constraint \"bookings_room_during_excl\"</code>. A unique index cannot express \"overlaps\", and a check in application code races (two transactions each see no overlap). MySQL has no exclusion constraints: lock the room row with <code>SELECT ... FOR UPDATE</code>, then check and insert in the same transaction." },
    { short: "Total unchanged", rule: "A transfer never changes the total amount of money across all accounts.", ans: 4,
      why: "No constraint compares a sum before and after a transaction. Atomicity gives you the tool (both updates or neither), but only your statements make the amounts match. The lab's transfer with a typo in the credit (<code>WHERE id = 3</code>, <code>UPDATE 0</code>) committed a debit alone. Check the row count of every update, or record transfers in a ledger table and derive balances from it." },
    { short: "One on call", rule: "At least one doctor is on call at any time.", ans: 4,
      why: "A rule about a set of rows. Two transactions can each see two doctors on call, each take one off, and commit: write skew, allowed under Read Committed and Repeatable Read (lesson III.2 records it). Fix with Serializable and retries, or lock the set first (<code>SELECT ... FOR UPDATE</code> on the on-call rows)." },
    { short: "Total = sum", rule: "An order's stored total always equals the sum of its items.", ans: 4,
      why: "It spans rows in two tables. Options: don't store the total (compute it), or update it in the same transaction as the items while holding a lock on the order row. A trigger that recomputes it is only safe with that lock, because two concurrent transactions each see their own snapshot of the items." }
  ];
  let invR = 0;
  const invPick = {};
  function renderInv() {
    const it = INV[invR];
    $("#invQ").innerHTML = "<b>Rule " + (invR + 1) + " of " + INV.length + ".</b> " + it.rule;
    const p = invPick[invR];
    document.querySelectorAll("#invA button").forEach(b => {
      const v = +b.dataset.v;
      b.classList.toggle("ac-right", p !== undefined && v === it.ans);
      b.classList.toggle("ac-wrong", p !== undefined && v === p && p !== it.ans);
    });
    if (p === undefined) $("#invOut").innerHTML = "Pick the mechanism you would use.";
    else $("#invOut").innerHTML = (p === it.ans ? "<b>Right: " : "<b>Better: ") + INV_OPTS[it.ans] + ".</b> " + it.why;
    const done = Object.keys(invPick).length, right = Object.keys(invPick).filter(k => invPick[k] === INV[k].ans).length;
    $("#invScore").textContent = done ? right + " of " + done + " right on the first pick" : "";
  }

  /* ---------------------------------------------------------------- where was the commit (cm) */
  const CM_STEPS = ["Before COMMIT", "Commit record in WAL buffers", "WAL flushed", "Sync standby wait", "Reply on the wire", "Client got COMMIT"];
  function cmOutcome(p, f, off) {
    if (f === 1) {
      if (off && p === 3) return ["n/a", "", "With synchronous_commit = off, COMMIT does not wait for a standby: this step does not happen before the reply.", ""];
      if (p === 0) return ["No", "an error before COMMIT", "Retry the whole transaction. Until the server notices the dead connection, the open transaction keeps its locks (idle in transaction); TCP keepalives and idle_in_transaction_session_timeout bound that time.", "ac-ok"];
      if (p === 5) return ["Yes", "COMMIT", "Nothing to do: the client knows the transaction committed.", "ac-ok"];
      return ["Yes", "a connection error during COMMIT", "The server was alive and finished the COMMIT it was running" + (p === 3 ? "; the row becomes visible to others when the standby wait ends. Recorded: pg_xact_status said 'in progress' during the wait and 'committed' after the session was terminated." : ".") + " The client cannot tell this from a crash: reconnect and check (pg_xact_status, or look up the idempotency key) before retrying." + (off ? " synchronous_commit does not matter here: no crash, nothing lost." : ""), "ac-warn"];
    }
    if (off) {
      if (p === 0) return ["No", "an error before COMMIT", "Retry the whole transaction.", "ac-ok"];
      if (p === 3) return ["n/a", "", "With synchronous_commit = off, COMMIT waits for neither the flush nor a standby: this step does not happen before the reply.", ""];
      if (p === 2) return ["Yes", "COMMIT (the reply went out before this flush)", "The WAL writer flushed it in the background, at most 3 × wal_writer_delay (600 ms by default) after the commit. Nothing to do.", "ac-ok"];
      return ["No (if not yet flushed)", p === 1 ? "COMMIT, or a connection error if the reply had not left" : "COMMIT", "With off, the server replies right after step 2. A crash before the background flush loses a commit the client was told succeeded. The data stays consistent; the newest commits are simply missing. Use off only for data you can afford to lose.", "ac-bad"];
    }
    if (p === 0) return ["No", "an error before COMMIT", "Retry the whole transaction: nothing was committed.", "ac-ok"];
    if (p === 1) return ["No", "a connection error during COMMIT", "The commit record never reached disk, so recovery has nothing to replay. But the client cannot tell this case from the next three: check before retrying.", "ac-warn"];
    if (p === 2) return ["Yes", "a connection error during COMMIT", "Recovery replays the WAL and the transaction is committed, though the client was never told. Check (pg_xact_status, idempotency key) before retrying.", "ac-warn"];
    if (p === 3) return ["Yes, on the primary", "a connection error during COMMIT", "The documentation: waiting transactions are marked fully committed once the primary recovers, but some may not show as committed on the standby. If you fail over to the standby instead, the commit can be missing there. Check on whichever node is now the primary.", "ac-warn"];
    if (p === 4) return ["Yes", "a connection error during COMMIT", "Committed and durable; only the reply was lost. Check before retrying.", "ac-warn"];
    return ["Yes", "COMMIT", "Durable: the commit record was on disk before the reply was sent. Nothing to do.", "ac-ok"];
  }
  let cmP = 2, cmF = 0, cmS = 0;
  function renderCM() {
    const svg = $("#cmSvg"); svg.innerHTML = "";
    const W = 680, n = CM_STEPS.length, bw = 100, gap = (W - 20 - n * bw) / (n - 1);
    const acc = css("--accent"), bad = css("--bad") || css("--hot"), line = css("--line"), muted = css("--muted"), ink = css("--ink"), soft = css("--accent-soft"), sunk = css("--sunk");
    svg.appendChild(svgEl("rect", { x: 10 + (bw + gap) * 1 - 4, y: 18, width: (bw + gap) * 4 - gap + 8, height: 86, rx: 8, fill: "none", stroke: muted, "stroke-dasharray": "4 4" }));
    const t0 = svgEl("text", { x: 10 + (bw + gap) * 1, y: 12, fill: muted, "font-size": 11 }); t0.textContent = "client sees the same error at steps 2 to 5"; svg.appendChild(t0);
    for (let i = 0; i < n; i++) {
      const x = 10 + i * (bw + gap), skipped = cmS === 1 && i === 3;
      const passed = i <= cmP;
      svg.appendChild(svgEl("rect", { x: x, y: 26, width: bw, height: 70, rx: 8, fill: skipped ? "none" : (passed ? soft : sunk), stroke: skipped ? line : (passed ? acc : line), "stroke-dasharray": skipped ? "3 3" : "" }));
      const num = svgEl("text", { x: x + 8, y: 44, fill: skipped ? muted : ink, "font-size": 12, "font-weight": 700 }); num.textContent = String(i + 1); svg.appendChild(num);
      const words = CM_STEPS[i].split(" "); let lineTxt = "", ly = 62;
      const lines = [];
      words.forEach(w => { if ((lineTxt + " " + w).trim().length > 13) { lines.push(lineTxt.trim()); lineTxt = w; } else lineTxt += " " + w; });
      lines.push(lineTxt.trim());
      lines.forEach(l => { const t = svgEl("text", { x: x + 8, y: ly, fill: skipped ? muted : ink, "font-size": 11 }); t.textContent = l; svg.appendChild(t); ly += 14; });
      if (i < n - 1) svg.appendChild(svgEl("path", { d: "M" + (x + bw) + ",61 L" + (x + bw + gap) + ",61", stroke: muted, "stroke-width": 1.5, fill: "none" }));
    }
    const mx = 10 + cmP * (bw + gap) + bw / 2;
    svg.appendChild(svgEl("path", { d: "M" + (mx - 9) + ",104 L" + (mx + 9) + ",122 M" + (mx + 9) + ",104 L" + (mx - 9) + ",122", stroke: bad, "stroke-width": 3, fill: "none" }));
    const ft = svgEl("text", { x: Math.min(Math.max(mx, 60), W - 60), y: 142, fill: bad, "font-size": 12, "text-anchor": "middle", "font-weight": 600 });
    ft.textContent = cmF ? "network drops here" : "server crashes here"; svg.appendChild(ft);
    const o = cmOutcome(cmP, cmF, cmS === 1);
    $("#cmK").innerHTML = kpi("Committed after recovery?", o[0], "", o[3]) + (o[1] ? kpi("What the client saw", o[1]) : "");
    $("#cmWhy").innerHTML = o[2] + (cmS === 1 && cmF === 0 ? " <i>With off the order is 1, 2, 5, 6, and the flush (3) follows within 600 ms.</i>" : "");
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["A, C, I, D in one line each?", "Atomicity: all changes or none, whatever fails. Consistency: only valid states, by the rules declared plus the application's. Isolation: concurrent transactions don't see each other's unfinished work. Durability: a committed transaction survives a crash."],
    ["Which mechanism gives atomicity in PostgreSQL?", "Every row version carries the id of the transaction that wrote it; pg_xact holds each transaction's status (2 bits). Commit = a WAL commit record + status committed; abort = status aborted. Versions of aborted transactions are invisible and removed later by VACUUM."],
    ["Which mechanism gives atomicity in InnoDB?", "Rows are updated in place after the old values are copied to the undo log. Rollback applies the undo records, writing every old value back; crash recovery does the same for unfinished transactions after redo."],
    ["Rollback of a 1,000,000-row UPDATE: PostgreSQL vs MySQL?", "Recorded: 0.22 ms vs 2.44 s (the UPDATE took 3.3 s and 2.7 s). PostgreSQL pays later: the table doubled from 120 to 240 MB until VACUUM (0.5 s)."],
    ["A statement fails inside a PostgreSQL transaction. Then?", "The transaction is aborted: later statements get 'current transaction is aborted, commands ignored until end of transaction block' and COMMIT answers ROLLBACK. Use SAVEPOINT / ROLLBACK TO SAVEPOINT to recover from an expected error."],
    ["A statement fails inside a MySQL transaction. Then?", "Usually only that statement is rolled back (duplicate key, constraint, lock wait timeout); the transaction stays open and COMMIT commits the rest. A deadlock rolls back the whole transaction; so does a lock wait timeout with innodb_rollback_on_timeout = ON."],
    ["Does DDL roll back?", "PostgreSQL: yes, DDL is transactional (except a few such as CREATE INDEX CONCURRENTLY). MySQL: no, DDL causes an implicit commit of the open transaction; since 8.0 each DDL statement is atomic on its own."],
    ["What doesn't atomicity cover?", "Your logic (an UPDATE matching 0 rows succeeds), effects outside the database (emails, payment calls, messages: use an outbox and idempotency keys), and concurrency (that is isolation)."],
    ["Why is C 'partly the application's job'?", "The database enforces only declared rules (types, NOT NULL, CHECK, UNIQUE, FK, EXCLUDE). Rules across rows or systems (sums, 'at least one', 'charged once') hold only if every transaction is written correctly."],
    ["Why does UPDATE t SET pos = pos + 1 fail on a unique column?", "PostgreSQL checks a non-deferrable UNIQUE row by row: the first row moves onto a value another row still has. DEFERRABLE (even INITIALLY IMMEDIATE) checks at the end of the statement. MySQL: same failure; update in ORDER BY pos DESC."],
    ["What can fail at COMMIT?", "Deferred constraints (checked at COMMIT), Serializable conflicts (SQLSTATE 40001), and the connection itself. Treat COMMIT as a statement that can fail."],
    ["Atomicity vs isolation?", "Atomicity is about failure: a failed transfer leaves neither half. Isolation is about concurrency: a running transfer isn't seen half-done by others. A Read Committed report can still read one account before and one after a perfectly atomic transfer (read skew)."],
    ["Default isolation levels?", "PostgreSQL: Read Committed. MySQL InnoDB: Repeatable Read. Neither prevents write skew; neither is serializable."],
    ["What does 'committed' physically mean in PostgreSQL?", "The WAL up to the commit record is flushed to disk (fdatasync) before the reply. Table pages may still be dirty in memory; recovery replays the WAL. It does not mean the data is on a replica, unless synchronous replication is configured."],
    ["The connection drops during COMMIT. Did it commit?", "Unknown: it depends on whether the commit record reached disk before the failure. Resolve with an idempotency key, or keep pg_current_xact_id() and ask pg_xact_status(xid) after reconnecting ('committed', 'aborted', 'in progress')."],
    ["What does synchronous_commit = off trade?", "COMMIT returns before the WAL flush, so a crash can lose the last commits (at most about 3 × wal_writer_delay, 600 ms by default), but never corrupts data. It can be set per transaction: SET LOCAL synchronous_commit = off."]
  ];

  const QS = [
    { id: "ac-1", type: "code", diff: 1,
      stem: "<p>Alice has 400 and Bob 600. In PostgreSQL:</p><pre><code>BEGIN;\nUPDATE accounts SET balance = balance - 100 WHERE id = 1;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;\nINSERT INTO transfers VALUES (42, 1, 2, 100);  -- duplicate key error\nCOMMIT;</code></pre><p>What does <code>COMMIT</code> return, and what are the balances?</p>",
      options: [
        ["<code>COMMIT</code>; 300 and 700.", "That is what MySQL does with the same statements. PostgreSQL aborted the transaction at the error."],
        ["An error; the transaction stays open until you run <code>ROLLBACK</code>.", "COMMIT does end the transaction: it answers ROLLBACK."],
        ["<code>ROLLBACK</code>; 400 and 600.", "Correct. The error marked the whole transaction failed, so COMMIT rolls it back. Recorded exactly so."],
        ["<code>COMMIT</code>; 300 and 600, only the first update survives.", "PostgreSQL never commits part of a failed transaction."]
      ], correct: [2],
      explain: "<p>In PostgreSQL any error aborts the transaction; later statements are refused and COMMIT answers ROLLBACK.</p>" },
    { id: "ac-2", type: "single", diff: 2,
      stem: "<p>The same statements run on MySQL 8.4. The application catches the duplicate-key error (1062), logs it and runs <code>COMMIT</code>. What is committed?</p>",
      options: [
        ["Both updates: Alice 300, Bob 700. The retried transfer moved the money twice.", "Correct. InnoDB rolled back only the INSERT; COMMIT committed the rest. Recorded: 300 / 700."],
        ["Nothing: InnoDB rolls back the transaction on any error.", "Only a deadlock (or a timeout with innodb_rollback_on_timeout) rolls back the whole transaction."],
        ["Nothing: COMMIT fails because an error happened earlier.", "MySQL keeps no such flag; COMMIT succeeds."],
        ["Only the INSERT, because the duplicate key replaced the old row.", "A failed INSERT changes nothing; it does not replace rows unless you use REPLACE or ON DUPLICATE KEY UPDATE."]
      ], correct: [0],
      explain: "<p>MySQL rolls back the failed statement and leaves the decision to the application. Error paths must issue ROLLBACK.</p>" },
    { id: "ac-3", type: "single", diff: 2,
      stem: "<p>On MySQL with default settings, a transaction debits Alice, then its credit to Bob fails with <code>ERROR 1205: Lock wait timeout exceeded; try restarting transaction</code>. The code then runs <code>COMMIT</code>. Result?</p>",
      options: [
        ["The whole transaction was rolled back at the timeout; COMMIT does nothing.", "That happens on a deadlock, or with innodb_rollback_on_timeout = ON, which is off by default."],
        ["COMMIT fails with the same error.", "COMMIT succeeds."],
        ["MySQL retries the credit automatically and commits both.", "Nothing is retried; the message only advises you to."],
        ["The debit is committed and the credit is not: 100 disappears.", "Correct. A lock wait timeout rolls back only the waiting statement. Recorded: 300 / 600."]
      ], correct: [3],
      explain: "<p>The MySQL manual: a lock wait timeout rolls back the current statement; a deadlock rolls back the entire transaction.</p>" },
    { id: "ac-4", type: "single", diff: 2,
      stem: "<p>An <code>UPDATE</code> of all 1,000,000 rows took 3.3 s in PostgreSQL and 2.7 s in MySQL. Each transaction is then rolled back. Roughly how long does each <code>ROLLBACK</code> take?</p>",
      options: [
        ["About 3 s in both: undoing costs as much as doing.", "True for InnoDB, not for PostgreSQL."],
        ["PostgreSQL well under a millisecond; MySQL about 2.4 s.", "Correct (recorded 0.22 ms and 2.44 s). PostgreSQL only marks the transaction aborted; InnoDB writes a million old values back from the undo log."],
        ["Both under a millisecond, because nothing was committed.", "InnoDB already changed the rows in place; it must put the old values back."],
        ["MySQL under a millisecond; PostgreSQL about 3 s, because it must delete the new row versions.", "Reversed. PostgreSQL leaves the dead versions for VACUUM."]
      ], correct: [1],
      explain: "<p>PostgreSQL defers the cost: the table doubled to 240 MB until VACUUM. InnoDB pays immediately.</p>" },
    { id: "ac-5", type: "single", diff: 1,
      stem: "<p>Which statement about the C in ACID is right?</p>",
      options: [
        ["It means every replica returns the same data.", "That is consistency in the replication or CAP sense, a different idea (lesson VI.1)."],
        ["It means the database guarantees every business rule automatically.", "It can only enforce rules it was told about."],
        ["The database enforces the rules you declared; rules it doesn't know hold only if your transactions are correct.", "Correct. That is why C is called partly the application's job."],
        ["It means transactions don't see each other's uncommitted changes.", "That is isolation."]
      ], correct: [2],
      explain: "<p>Declared constraints hold on every code path; cross-row and cross-system rules depend on transaction design.</p>" },
    { id: "ac-6", type: "multi", diff: 2,
      stem: "<p>Which of these rules can PostgreSQL enforce with a constraint or a unique index alone? Select all that apply.</p>",
      options: [
        ["Stock never goes below zero, with <code>UPDATE ... SET stock = stock - 1</code>.", "Correct. CHECK (stock >= 0): the second concurrent decrement waited, re-read 0 and failed the check."],
        ["A user has at most one active subscription.", "Correct. A partial unique index WHERE status = 'active'."],
        ["At least one doctor is on call.", "A rule over a set of rows: write skew can break it under the default levels."],
        ["A room is never booked for overlapping dates.", "Correct. An EXCLUDE constraint with && on the range."],
        ["An order's stored total equals the sum of its items.", "Spans rows in two tables; needs transaction design or not storing the total."]
      ], correct: [0, 1, 3],
      explain: "<p>Single-row rules, uniqueness (also partial or on expressions) and non-overlap fit declared constraints; rules over sets of rows do not.</p>" },
    { id: "ac-7", type: "single", diff: 2,
      stem: "<p><code>UPDATE playlist SET pos = pos + 1</code> on positions 1, 2, 3 fails in PostgreSQL with <code>duplicate key value violates unique constraint</code>, <code>Key (pos)=(2) already exists</code>. Why, and what is the cleanest fix?</p>",
      options: [
        ["The unique constraint is checked row by row; declare it <code>DEFERRABLE</code> so it is checked at the end of the statement.", "Correct. Recorded: UNIQUE DEFERRABLE gave UPDATE 3. The documentation calls this the standard behavior."],
        ["The table needs a lock first: run <code>LOCK TABLE playlist</code>.", "Locking changes nothing about the order of uniqueness checks."],
        ["Positions must be updated in a separate transaction each.", "Each update would collide just the same."],
        ["It is a bug in PostgreSQL; MySQL accepts the same statement.", "MySQL failed the same way (Duplicate entry '2'); there the fix is ORDER BY pos DESC."]
      ], correct: [0],
      explain: "<p>Non-deferrable UNIQUE and primary keys are checked as each row is written. DEFERRABLE INITIALLY IMMEDIATE checks at the end of each statement; INITIALLY DEFERRED at COMMIT.</p>" },
    { id: "ac-8", type: "single", diff: 3,
      stem: "<p>Your service runs <code>COMMIT</code> for a payment and the driver raises \"connection lost\". What do you know?</p>",
      options: [
        ["It was rolled back: a transaction commits only when the client receives the reply.", "The server decides when the commit record is flushed, not when the reply arrives. In the lab the row was committed although the client saw only a lost connection."],
        ["It was committed: COMMIT had started, so durability guarantees it.", "If the failure came before the WAL flush, it is lost."],
        ["Retry it: databases ignore duplicate commits.", "A blind retry can charge twice."],
        ["Nothing yet: it may or may not have committed; check with <code>pg_xact_status</code> on the saved transaction id, or retry with the same idempotency key.", "Correct. This is the ambiguous commit; the documentation names pg_xact_status for exactly this case."]
      ], correct: [3],
      explain: "<p>Durability promises nothing about the reply. Make the operation idempotent or check its status before retrying.</p>" },
    { id: "ac-9", type: "single", diff: 2,
      stem: "<p>A report under Read Committed reads Alice's balance, then Bob's, in two statements. Between them a transfer of 100 from Alice to Bob commits, and the report shows 100 too much in total. Which property explains this?</p>",
      options: [
        ["Atomicity: the transfer was committed in two parts.", "The transfer committed as one unit; the report just looked twice."],
        ["Isolation: Read Committed takes a new snapshot per statement, so the report sees before and after (read skew).", "Correct. Under Repeatable Read both reads use one snapshot. Lesson III.2 records it."],
        ["Durability: the second read saw data that wasn't flushed yet.", "Both reads saw committed data."],
        ["Consistency: a CHECK constraint is missing.", "No single-row constraint is broken; the report saw two states."]
      ], correct: [1],
      explain: "<p>Atomicity is about failure, isolation about concurrency. An atomic transfer can still be seen half-done by a weakly isolated reader.</p>" },
    { id: "ac-10", type: "code", diff: 3,
      stem: "<p>In MySQL 8.4:</p><pre><code>BEGIN;\nUPDATE accounts SET balance = balance - 100 WHERE id = 1;\nALTER TABLE accounts ADD COLUMN note text;\nROLLBACK;</code></pre><p>What does the <code>ROLLBACK</code> undo?</p>",
      options: [
        ["Both the UPDATE and the new column.", "That is PostgreSQL's behavior, where DDL is transactional."],
        ["Only the UPDATE; the column stays.", "The UPDATE was committed before the ALTER ran."],
        ["Nothing: the ALTER committed the UPDATE first, and the ALTER cannot be rolled back.", "Correct. DDL causes an implicit commit. Recorded with CREATE TABLE: the debit stayed and the table existed."],
        ["Only the new column, because DDL runs in its own transaction.", "Each DDL statement is atomic, but it is not undone by a later ROLLBACK."]
      ], correct: [2],
      explain: "<p>MySQL's implicit commit is why a failed migration can stop halfway. Each DDL statement is atomic since 8.0, but it ends the open transaction.</p>" }
  ];

  const OES = [
    { id: "ac-oe-1", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Explain ACID. Which mechanism provides each property?",
      model: "<h4>Middle answer</h4><p>Atomicity: a transaction's changes all happen or none do; the database can undo or ignore the changes of a transaction that fails. Consistency: transactions keep the data valid according to the constraints. Isolation: concurrent transactions don't see each other's unfinished changes; implemented with MVCC and locks, at a configurable level. Durability: once committed, changes survive a crash, because the write-ahead log is flushed to disk at commit.</p><h4>Senior points</h4><p>Per letter, mechanism and limit. A: PostgreSQL stamps row versions with transaction ids and makes a transaction visible by its status in pg_xact, so a rollback is instant (0.22 ms for a million rows) and VACUUM cleans up; InnoDB keeps an undo log and writes old values back (2.4 s for the same rollback). Atomicity doesn't check logic (UPDATE 0 is a success) or cover side effects outside the database. C: the database enforces declared rules; cross-row rules are the application's job, which is why constraints should carry as many rules as possible. I: defaults are Read Committed (PostgreSQL) and Repeatable Read (MySQL), not serializable; write skew is possible under both. D: committed means the WAL is on this server's disk, not on a replica; synchronous_commit can be relaxed per transaction; and a lost reply during COMMIT leaves the outcome unknown, so idempotency keys matter.</p>",
      must: ["A correct promise for each letter.", "A concrete mechanism for each: undo or transaction status, constraints, MVCC and locks, WAL flush at commit.", "C depends partly on the application."],
      nice: ["Default isolation levels are below serializable."],
      senior: ["Engine differences (PostgreSQL abort is a status change, InnoDB applies undo) with a consequence.", "The limits: durable is not replicated; the ambiguous commit; side effects outside the database."],
      flags: ["Recites definitions with no mechanism.", "Says C is the same as consistency in CAP."],
      follow: ["What happens in PostgreSQL when a statement fails in the middle of a transaction? And in MySQL?", "Your connection dropped during COMMIT. Did it commit?"] },
    { id: "ac-oe-2", code: "C", label: "Comparison", diff: 1,
      prompt: "What is the difference between atomicity and isolation?",
      model: "<h4>Middle answer</h4><p>Atomicity is about failures: if a transaction fails partway, none of its changes remain. Isolation is about concurrency: while transactions run at the same time, each behaves as if it were alone and doesn't see the others' uncommitted changes.</p><h4>Senior points</h4><p>An example that separates them: a transfer debits Alice and credits Bob. Atomicity guarantees that a crash between the two updates leaves neither. It does not stop a Read Committed report that reads Alice in one statement and Bob in another from seeing the state before and after the transfer, and reporting 100 too much: that is read skew, an isolation anomaly. Mechanisms differ too: atomicity comes from undo (InnoDB) or transaction status (PostgreSQL) plus the commit record; isolation comes from MVCC snapshots for reads and row locks for writes, and its strength is a setting.</p>",
      must: ["Atomicity concerns failure, isolation concerns concurrency.", "An example where a transaction is atomic but not isolated from a reader."],
      nice: ["Name the anomaly (read skew) and the level that prevents it."],
      senior: ["Different mechanisms behind each."],
      flags: ["Treats them as the same thing.", "Says atomicity means other transactions see all or nothing."],
      follow: ["Which isolation level would prevent the report's mistake?"] },
    { id: "ac-oe-3", code: "D", label: "Design / debugging", diff: 3,
      prompt: "Your payment service's connection dropped while COMMIT was running. What happened to the transaction, and how should the service handle it?",
      model: "<h4>Middle answer</h4><p>We don't know: the transaction may have committed before the connection dropped or not. The service must not assume either. It should reconnect and check whether the payment exists before retrying, or use an idempotency key so a retry cannot create a second payment.</p><h4>Senior points</h4><p>The outcome was decided by whether the commit record reached disk before the failure. If the server crashed before the WAL flush, the transaction is lost; after it, the transaction is committed and recovery keeps it; if only the network dropped, the server finished the COMMIT. With synchronous replication, a commit can even be committed locally and still waiting for the standby, as the lab shows: terminating that session prints 'already committed locally' and the client sees a lost connection. Resolve it with (1) an idempotency key stored under a unique constraint, which also covers user and queue retries, or (2) pg_current_xact_id() saved before COMMIT and pg_xact_status(xid) after reconnecting. After a failover, check on the new primary, which may not have the commit.</p>",
      must: ["The outcome is unknown from the client's side.", "Don't retry blindly; check or use an idempotency key."],
      nice: ["pg_xact_status with the saved transaction id."],
      senior: ["What decides the outcome (commit record flushed or not), and the network-only case.", "Failover: the commit may be on the old primary only."],
      flags: ["'It didn't commit, so retry.'", "'Durability guarantees it committed.'"],
      follow: ["How would you design the idempotency key?", "What changes with synchronous_commit = off?"] },
    { id: "ac-oe-4", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Why do people say the C in ACID is partly the application's job? Give examples of rules the database can and can't enforce.",
      model: "<h4>Middle answer</h4><p>The database can only check rules you declared: data types, NOT NULL, CHECK, UNIQUE, primary and foreign keys. Rules that depend on several rows or on business meaning, like 'total money stays the same' or 'at least one doctor on call', are not visible to it, so correct transactions in the application have to keep them.</p><h4>Senior points</h4><p>Push rules into constraints wherever they fit, because a constraint holds on every code path: stock >= 0 as a CHECK (it even stops overselling when the decrement is done in SQL), one active subscription per user as a partial unique index, case-insensitive email uniqueness as a unique index on lower(email), non-overlapping bookings as an EXCLUDE constraint in PostgreSQL. What remains needs transaction design: atomic updates, SELECT ... FOR UPDATE, or Serializable with retries for write-skew-shaped rules; and outbox plus idempotency for rules that cross systems. Watch engine gaps: MySQL ignored CHECK before 8.0.16, truncates silently without a strict sql_mode, and has no deferrable or exclusion constraints.</p>",
      must: ["Declared rules vs rules only the application knows.", "At least two examples on each side."],
      nice: ["Partial or expression unique indexes and EXCLUDE as underused tools."],
      senior: ["Concurrency: why a check in application code races, and what fixes it.", "Engine gaps (MySQL CHECK history, sql_mode, no deferrable)."],
      flags: ["Says the database guarantees consistency on its own.", "Puts every rule in application code by default."],
      follow: ["How would you enforce 'no overlapping bookings' in MySQL?"] },
    { id: "ac-oe-5", code: "C", label: "Comparison", diff: 3,
      prompt: "How do PostgreSQL and MySQL differ when a transaction fails or is rolled back, and why does it matter in production?",
      model: "<h4>Middle answer</h4><p>In PostgreSQL an error aborts the whole transaction: later statements are refused and COMMIT rolls back. In MySQL most errors roll back only the failed statement, and COMMIT commits the rest, unless it was a deadlock, which rolls back everything. MySQL DDL also commits implicitly, while PostgreSQL DDL can be rolled back.</p><h4>Senior points</h4><p>Rollback cost differs by design: PostgreSQL marks the transaction aborted (0.22 ms for a million updated rows) and leaves dead versions for VACUUM (the table doubled to 240 MB); InnoDB applies the undo log (2.44 s), so a killed batch keeps the server busy: one killed after 8 s spent about 9.5 s rolling back 3.4 million rows, and a restart would not stop it. Production consequences: on MySQL, error paths must issue ROLLBACK, or a lock wait timeout commits a debit without its credit (consider innodb_rollback_on_timeout); after a deadlock the session is in autocommit. On PostgreSQL, 'current transaction is aborted' errors reveal swallowed exceptions, and failed batch jobs leave bloat for autovacuum. On both, chunk large changes into small transactions.</p>",
      must: ["Transaction-level vs statement-level rollback on errors.", "Deadlock rolls back everything in MySQL.", "DDL: transactional vs implicit commit."],
      nice: ["innodb_rollback_on_timeout."],
      senior: ["Rollback cost and its consequences (killed batches, bloat), with numbers.", "Operational advice: chunking, error handling."],
      flags: ["Claims both engines behave the same.", "Thinks a rollback is free everywhere."],
      follow: ["A batch update was killed an hour ago and the server is still busy. What is happening?"] }
  ];

  const WRONG = [
    ["ACID means the database keeps my data correct.", "Only by the rules you declared. A transfer with a typo (UPDATE 0) committed half a transfer, atomically."],
    ["Consistency in ACID is the same as consistency in CAP.", "ACID's C is about rules on the data; CAP's C is about replicas agreeing (linearizability). Different ideas with one word."],
    ["If a statement fails, the transaction is rolled back.", "In MySQL only the statement is: after a duplicate key or a lock wait timeout, COMMIT committed the rest (300 / 700, then 300 / 600)."],
    ["Rollback is cheap, nothing was committed.", "In InnoDB it writes back every changed row: 2.44 s for 1,000,000 rows, and 9.5 s for a batch killed after 8 s."],
    ["Atomic means other transactions see all of it or none of it.", "That is isolation. A Read Committed report can read one account before and one after an atomic transfer."],
    ["Transactions are serializable, so concurrent bugs can't happen.", "The defaults are Read Committed (PostgreSQL) and Repeatable Read (MySQL); write skew passes both."],
    ["Committed means it's safe on the replica.", "Committed means flushed to this server's WAL. Without synchronous replication, a replica may never get it."],
    ["If COMMIT throws a connection error, the transaction failed, so retry.", "In the lab the row was committed while the client saw only a lost connection. Check with pg_xact_status or an idempotency key first."],
    ["We can roll back the migration if it fails.", "Not in MySQL: each DDL statement commits the open transaction. In PostgreSQL, yes, with a few exceptions such as CREATE INDEX CONCURRENTLY."]
  ];

  Course.lesson({
    id: "m03-l01", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("rbN", rbN, v => { rbN = v; renderRB(); });
      renderRB();
      segInit("foS", foS, v => { foS = v; renderFO(); });
      segInit("foE", foE, v => { foE = v; renderFO(); });
      renderFO();
      $("#invR").innerHTML = INV.map((it, i) => '<button type="button" data-v="' + i + '">' + (i + 1) + ". " + it.short + "</button>").join("");
      segInit("invR", invR, v => { invR = v; renderInv(); });
      $("#invA").addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (invPick[invR] === undefined) invPick[invR] = +b.dataset.v;
        renderInv();
      });
      renderInv();
      segInit("cmP", cmP, v => { cmP = v; renderCM(); });
      segInit("cmF", cmF, v => { cmF = v; renderCM(); });
      segInit("cmS", cmS, v => { cmS = v; renderCM(); });
      renderCM();
      Course.onTheme(() => renderCM());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
