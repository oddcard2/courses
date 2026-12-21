/* Lesson III.5 (m03-l05): Concurrency bugs in application code.
 * Widgets: two-request stepper (rc), counter (ctr), overselling (os), upsert results (up), double clicks (idw),
 * retry policies (rt), retry-or-not error list (ec). All recorded on PostgreSQL 18.7 (docker postgres:18) and
 * MySQL 8.4.13 (docker mysql:8.4) on 2026-12-20, 4 vCPU VM, default settings.
 * rc:  two connections from one script (psycopg 3 / pymysql); "waits" = not returned after 0.6 s.
 * ctr: pgbench -T5, 1/8/32 clients; ORM style = SELECT \gset then UPDATE ... SET n = :n + 1; first of two runs.
 * os:  pgbench -c16 -j4 -t20 against stock 100, three runs per script; first run shown.
 * up:  users(id, email UNIQUE, name); each case from a fresh table; "waited" = not returned 0.5 s after the other insert.
 * idw: Python, 300 trials of two identical requests, simulated 30 ms card provider.
 * rt:  16 processes, 10 s, Serializable read-1ms-write on 4 hot rows; first of three runs.
 * ec:  error texts as returned by the servers in this lesson's runs (23514 from lesson III.1). */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }

  /* ---------------------------------------------------------------- two requests, step by step (rc), recorded */
  const SELL = "UPDATE products SET stock = stock - 1 WHERE id = 1 AND stock > 0";
  const KEY = "'5f0c1c7e-...'";
  const RC = [
    { name: "PostgreSQL 18, Read Committed, check in the application",
      steps: [
        ["A", "SELECT stock FROM products WHERE id = 1;", "stock = 1", "ok"],
        ["B", "SELECT stock FROM products WHERE id = 1;", "stock = 1", "ok"],
        ["A", "UPDATE products SET stock = 0 WHERE id = 1;\nINSERT INTO orders (product_id) VALUES (1);", "UPDATE 1\nINSERT 0 1", "ok"],
        ["B", "UPDATE products SET stock = 0 WHERE id = 1;\nINSERT INTO orders (product_id) VALUES (1);", "UPDATE 1\nINSERT 0 1 (no wait, no error)", "err"],
        ["AB", "SELECT stock, (SELECT count(*) FROM orders) ...;", "stock 0, orders 2", "err"]],
      why: "Each request read stock 1 and wrote the value it computed, 0. The second write looked exactly like the first, so nothing could notice. Two pairs sold, one existed." },
    { name: "PostgreSQL 18, Read Committed, conditional update",
      steps: [
        ["A", "BEGIN;\n" + SELL + " RETURNING stock;", "stock = 0, UPDATE 1 (A now holds the row lock)", "ok"],
        ["B", "BEGIN;\n" + SELL + " RETURNING stock;", "waits for A's transaction", "wait"],
        ["A", "INSERT INTO orders (product_id) VALUES (1);\nCOMMIT;", "INSERT 0 1\nCOMMIT", "ok"],
        ["B", "(B's UPDATE returns, 603 ms after it was sent)", "UPDATE 0, no row returned: B re-checked stock > 0 on A's new row", "ok"],
        ["B", "ROLLBACK;", "the application tells B's buyer \"sold out\"", "ok"],
        ["AB", "SELECT stock, (SELECT count(*) FROM orders) ...;", "stock 0, orders 1", "ok"]],
      why: "The decision is in the WHERE clause, and the second UPDATE evaluated it again on the newest version of the row after waiting for the lock. The row count is the answer: 1 means sold, 0 means sold out." },
    { name: "PostgreSQL 18, Repeatable Read, conditional update",
      steps: [
        ["A", "BEGIN ISOLATION LEVEL REPEATABLE READ;\n" + SELL + " RETURNING stock;", "stock = 0, UPDATE 1", "ok"],
        ["B", "BEGIN ISOLATION LEVEL REPEATABLE READ;\n" + SELL + " RETURNING stock;", "waits for A's transaction", "wait"],
        ["A", "COMMIT;", "COMMIT", "ok"],
        ["B", "(B's UPDATE returns, 604 ms after it was sent)", "ERROR: could not serialize access due to concurrent update (40001)", "err"],
        ["B", "ROLLBACK;", "ROLLBACK. A retry from BEGIN takes a new snapshot, sees stock 0 and updates nothing.", "ok"]],
      why: "At Repeatable Read the row changed after B's snapshot was taken, so PostgreSQL refuses to update it rather than re-check: B can't modify a version it isn't allowed to see. Still no oversell, but the code needs a retry loop." },
    { name: "MySQL 8.4, Repeatable Read (default), conditional update",
      steps: [
        ["A", "BEGIN;\n" + SELL + ";", "1 row affected", "ok"],
        ["B", "BEGIN;\n" + SELL + ";", "waits for A's row lock", "wait"],
        ["A", "COMMIT;", "Query OK", "ok"],
        ["B", "(B's UPDATE returns, 603 ms after it was sent)", "0 rows affected (Rows matched: 0)", "ok"],
        ["B", "SELECT stock FROM products WHERE id = 1;", "stock = 0 (B's first read, so its snapshot starts now)", "ok"]],
      why: "InnoDB's UPDATE always reads the latest committed row, at any isolation level, so it re-checks like PostgreSQL's Read Committed and never raises a serialization error. Lab Part E shows the other side: a plain SELECT earlier in the same transaction keeps showing the old stock." },
    { name: "PostgreSQL 18, an ORM that saves the whole row",
      steps: [
        ["A", "SELECT id, name, price, stock, version FROM products WHERE id = 1;", "(1, 'Trail shoe', 120, 5, 1)", "ok"],
        ["B", "SELECT id, name, price, stock, version FROM products WHERE id = 1;", "(1, 'Trail shoe', 120, 5, 1)", "ok"],
        ["A", "-- A renames the product; save() writes every column\nUPDATE products SET name = 'Trail shoe v2', price = 120, stock = 5 WHERE id = 1;", "UPDATE 1", "ok"],
        ["B", "-- B changes the price; save() writes every column\nUPDATE products SET name = 'Trail shoe', price = 99, stock = 5 WHERE id = 1;", "UPDATE 1", "err"],
        ["AB", "SELECT name, price FROM products WHERE id = 1;", "('Trail shoe', 99): A's rename is gone", "err"]],
      why: "Nobody touched the same field, and still an edit was lost, because B's save wrote back the name it had read. Saving only changed columns fixes this case; a version column fixes it and every other stale save." },
    { name: "PostgreSQL 18, version column",
      steps: [
        ["A", "SELECT id, name, price, stock, version FROM products WHERE id = 1;", "(1, 'Trail shoe', 120, 5, 1)", "ok"],
        ["B", "SELECT id, name, price, stock, version FROM products WHERE id = 1;", "(1, 'Trail shoe', 120, 5, 1)", "ok"],
        ["A", "UPDATE products SET name = 'Trail shoe v2', version = version + 1\n WHERE id = 1 AND version = 1;", "UPDATE 1", "ok"],
        ["B", "UPDATE products SET price = 99, version = version + 1\n WHERE id = 1 AND version = 1;", "UPDATE 0: B's copy is stale; the application reloads and asks again", "err"],
        ["AB", "SELECT name, price, version FROM products WHERE id = 1;", "('Trail shoe v2', 120, 2)", "ok"]],
      why: "The write carries the condition \"nobody changed this since I read it\". The conflict becomes a visible 0-row update instead of a silent overwrite. This is how JPA's @Version and Rails' lock_version work." },
    { name: "PostgreSQL 18, a double click with no key",
      steps: [
        ["A", "BEGIN;\nINSERT INTO payments (order_id, amount_cents) VALUES (42, 12000) RETURNING id;", "id = 1", "ok"],
        ["B", "BEGIN;\nINSERT INTO payments (order_id, amount_cents) VALUES (42, 12000) RETURNING id;", "id = 2 (nothing unique, so no wait)", "err"],
        ["AB", "A: COMMIT;   B: COMMIT;", "COMMIT, COMMIT", "ok"],
        ["AB", "SELECT id, order_id, amount_cents FROM payments;", "(1, 42, 12000), (2, 42, 12000)", "err"]],
      why: "Two valid requests, two payments. The database had nothing that said these were the same operation." },
    { name: "PostgreSQL 18, a double click with an idempotency key",
      steps: [
        ["A", "BEGIN;\nINSERT INTO idempotency_keys (key, request_hash, status)\nVALUES (" + KEY + ", 'sha256:9c1e', 'started')\nON CONFLICT (key) DO NOTHING RETURNING key;", "the key, INSERT 0 1: A owns the request", "ok"],
        ["B", "BEGIN;\n(the same INSERT ... ON CONFLICT DO NOTHING)", "waits for A's uncommitted key", "wait"],
        ["A", "INSERT INTO payments (order_id, amount_cents) VALUES (42, 12000) RETURNING id;", "id = 1", "ok"],
        ["A", "UPDATE idempotency_keys SET status = 'done',\n  response = '{\"payment_id\": 1, \"status\": \"succeeded\"}' WHERE key = " + KEY + ";\nCOMMIT;", "UPDATE 1\nCOMMIT", "ok"],
        ["B", "(B's INSERT returns, 605 ms after it was sent)", "INSERT 0 0, no row: someone else owns this key", "ok"],
        ["B", "SELECT status, request_hash, response FROM idempotency_keys WHERE key = " + KEY + ";", "done | sha256:9c1e | {\"payment_id\": 1, \"status\": \"succeeded\"}: B returns the saved response", "ok"],
        ["AB", "SELECT count(*) FROM payments;", "1", "ok"]],
      why: "Here the whole request is one transaction, so B waited for A and then replayed A's answer. When the request calls an outside service, claim the key in a short transaction of its own instead (the figure below): B then sees 'started' and answers 409 rather than holding a connection while the card is charged." }
  ];
  let rcC = 0, rcP = 1;
  function renderRc() {
    const c = RC[rcC], n = c.steps.length;
    if (rcP > n) rcP = n; if (rcP < 1) rcP = 1;
    let colA = '<div class="cb-col"><div class="cb-hd">Request A</div>', colB = '<div class="cb-col"><div class="cb-hd">Request B</div>';
    c.steps.forEach((s, i) => {
      const shown = i < rcP, now = i === rcP - 1;
      const cls = "cb-st" + (!shown ? " cb-future" : "") + (now ? " cb-now" : "") + (shown && s[3] === "wait" ? " cb-waiting" : "") + (shown && s[3] === "err" ? " cb-error" : "");
      const body = esc(s[1]).replace(/\n/g, "<br>") + (shown ? '<span class="cb-r">&#8594; ' + esc(s[2]).replace(/\n/g, "<br>") + "</span>" : "");
      const cell = '<div class="' + cls + '">' + body + "</div>", blank = '<div class="cb-st cb-blank"></div>';
      if (s[0] === "B") { colB += cell; colA += blank; } else { colA += cell; colB += blank; }
    });
    $("#rcTx").innerHTML = colA + "</div>" + colB + "</div>";
    $("#rcPos").textContent = "Step " + rcP + " of " + n;
    $("#rcWhy").innerHTML = "<b>" + esc(c.name) + ".</b> " + (rcP === n ? esc(c.why) : "Press Next step.");
    $("#rcBack").disabled = rcP <= 1; $("#rcNext").disabled = rcP >= n;
  }

  /* ---------------------------------------------------------------- counter (ctr), recorded */
  const CTR = [ // [writes/s, sent, counted] for orm, atomic, slots; first run of two
    { orm: [3772.0, 18853, 18853], atomic: [6502.5, 32495, 32495], slots: [6362.4, 31799, 31799] },
    { orm: [6523.3, 32602, 4603], atomic: [6794.2, 33958, 33958], slots: [18964.2, 94772, 94772] },
    { orm: [4762.0, 23800, 873], atomic: [4253.7, 21245, 21245], slots: [18414.6, 92002, 92002] }];
  const CTRN = [1, 8, 32];
  let ctrN = 1;
  function renderCtr() {
    const d = CTR[ctrN], max = 21000;
    const rows = [["orm", "ORM style", "SELECT, then SET n = :n + 1"], ["atomic", "Atomic", "SET n = n + 1"], ["slots", "16 slots", "SET n = n + 1 on a random slot"]];
    $("#ctrRows").innerHTML = rows.map(([k, lab, sub]) => {
      const v = d[k], lost = v[1] - v[2], bad = lost > 0;
      return '<div class="ap-row ' + (bad ? "cb-badrow" : "cb-goodrow") + '"><div class="ap-name"><b>' + lab + '</b><span class="ap-sub"><code>' + esc(sub) + '</code></span></div><div class="ap-bar"><i style="width:' + (v[0] / max * 100).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + nf(v[0]) + " updates/s</span><span class=\"ap-sub\">" + (bad ? '<span class="cb-badt">' + Math.round(lost / v[1] * 100) + "% lost</span>" : "all counted") + "</span></div></div>";
    }).join("");
    const o = d.orm;
    $("#ctrKp").innerHTML = kpi("ORM style: sent / counted", nf(o[1]) + " / " + nf(o[2]), o[1] - o[2] ? nf(o[1] - o[2]) + " increments silently lost" : "nothing lost with one client", o[1] - o[2] ? "cb-bad" : "cb-ok") +
      kpi("atomic: sent / counted", nf(d.atomic[1]) + " / " + nf(d.atomic[2]), "one row lock at a time", "cb-ok") +
      kpi("16 slots vs one row", (d.slots[0] / d.atomic[0]).toFixed(1) + "&#215;", "updates per second");
    $("#ctrWhy").innerHTML = "<b>" + CTRN[ctrN] + " client" + (ctrN ? "s" : "") + ".</b> " + [
      "No concurrency, no race: the ORM style is correct and only pays for its second round trip. A single-user test can't find this bug.",
      "Eight clients read the same value in the same moment and write the same result. 32,602 increments were sent and the counter moved by 4,603. The atomic update counted every one but stayed at one row lock at a time; 16 slots let the clients work in parallel.",
      "More clients, more overlap: 96% of the ORM-style increments were lost. The atomic version got slightly slower (32 clients queueing on one lock), while 16 slots kept about 18,000 a second."][ctrN];
  }

  /* ---------------------------------------------------------------- overselling (os), recorded */
  const OS = [ // per strategy: [no think, 2 ms think], each { orders, stock, lat (ms avg per attempt), retries, failed }
    [{ orders: 320, stock: 64, lat: 3.89 }, { orders: 320, stock: 77, lat: 4.25 }],
    [{ orders: 112, stock: -12, lat: 1.94 }, { orders: 114, stock: -14, lat: 4.14 }],
    [{ orders: 100, stock: 0, lat: 2.74 }, { orders: 100, stock: 0, lat: 2.11 }],
    [{ orders: 100, stock: 0, lat: 5.90 }, { orders: 100, stock: 0, lat: 44.55 }],
    [{ orders: 100, stock: 0, lat: 6.40, retries: 1054, failed: 2 }, { orders: 100, stock: 0, lat: 17.94, retries: 1478, failed: 9 }]];
  const OSR = [ // ranges over three runs, for the text
    ["orders 320 in all runs; stock left 60 to 70", "orders 320 in all runs; stock left 71 to 77"],
    ["orders 112 to 113; stock -12 to -13", "orders 113 to 114; stock -13 to -14"],
    ["orders 100, stock 0 in all runs", "orders 100, stock 0 in all runs"],
    ["orders 100, stock 0; 5.1 to 5.9 ms per attempt", "orders 100, stock 0; 42 to 45 ms per attempt"],
    ["orders 100; 850 to 1,066 retries; 1 or 2 attempts gave up after 50 tries", "orders 100; 1,447 to 1,478 retries; 8 to 11 gave up after 50 tries"]];
  const OSW = [
    "Every buyer read some stock value, subtracted one in the application and wrote the result. Concurrent buyers wrote the same value, so the stock went down far slower than the orders went up, and the check never said no.",
    "The arithmetic is atomic now, so each sale really removes one pair, but the check is still a stale read: buyers that checked while stock was 1 or 2 all went on to sell. The stock went negative.",
    "One statement makes the decision and the change together; a buyer that loses the race gets 0 rows and no order. Nothing happens between the check and the write, so extra work in the request doesn't widen any window.",
    "Correct, because each buyer holds the row lock from the check to the commit. With 2 ms of work inside the lock, the 16 buyers queue behind each other's work: about 44 ms per attempt instead of 6.",
    "Correct, because PostgreSQL aborts every transaction whose read was overtaken (40001) and pgbench retried it. The retries are wasted work, and a few attempts ran out of tries; with work in the window, almost every first attempt failed."];
  let osS = 0, osT = 0;
  function renderOs() {
    const d = OS[osS][osT], sold = Math.min(d.orders, 100), over = Math.max(0, d.orders - 100), left = Math.max(0, d.stock);
    let h = "";
    for (let i = 0; i < sold; i++) h += "<i></i>";
    for (let i = 0; i < over; i++) h += '<i class="cb-over"></i>';
    for (let i = 0; i < left; i++) h += '<i class="cb-left"></i>';
    $("#osGrid").innerHTML = h;
    $("#osGrid").setAttribute("aria-label", d.orders + " orders for 100 pairs; the table shows stock " + d.stock);
    $("#osKp").innerHTML = kpi("orders created", nf(d.orders), "for 100 pairs", over ? "cb-bad" : "cb-ok") +
      kpi("stock in the table", String(d.stock), d.stock !== 0 ? (d.stock > 0 ? "while every pair is gone" : "below zero") : "matches the orders", d.stock !== 0 ? "cb-bad" : "cb-ok") +
      kpi("average per attempt", d.lat.toFixed(1) + " ms", osT ? "with 2 ms of work" : "no extra work") +
      (d.retries ? kpi("retries", nf(d.retries), d.failed + " gave up after 50 tries", "cb-warn") : kpi("oversold", nf(over), over ? "pairs that didn't exist" : "none", over ? "cb-bad" : "cb-ok"));
    $("#osWhy").innerHTML = "<b>Three runs:</b> " + OSR[osS][osT] + ". " + OSW[osS];
  }

  /* ---------------------------------------------------------------- upserts (up), recorded */
  const UPS = [
    [["nothing", "ON CONFLICT DO NOTHING", "INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann 2')\nON CONFLICT (email) DO NOTHING RETURNING id, name;"],
     ["update", "ON CONFLICT DO UPDATE", "INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann 2')\nON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id, name;"],
     ["plain", "plain INSERT", "INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann 2') RETURNING id, name;"],
     ["merge", "MERGE", "MERGE INTO users u USING (VALUES ('ann@example.com', 'Ann 2')) v(email, name)\nON u.email = v.email\nWHEN MATCHED THEN UPDATE SET name = v.name\nWHEN NOT MATCHED THEN INSERT (email, name) VALUES (v.email, v.name)\nRETURNING u.id, u.name;"]],
    [["ignore", "INSERT IGNORE", "INSERT IGNORE INTO users (email, name) VALUES ('ann@example.com', 'Ann 2');"],
     ["odku", "ON DUPLICATE KEY UPDATE", "INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann 2')\nAS new ON DUPLICATE KEY UPDATE name = new.name;"],
     ["plain", "plain INSERT", "INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann 2');"]]];
  // [result, error?, waited?, table after]
  const UP = {
    pg: {
      nothing: [["INSERT 0 1, returns (1, 'Ann 2')", 0, 0, "(1, 'Ann 2')"], ["INSERT 0 0, returns no row", 0, 0, "(1, 'Ann')"], ["INSERT 0 0, returns no row", 0, 1, "(1, 'Ann')"], ["INSERT 0 1, returns (2, 'Ann 2')", 0, 1, "(2, 'Ann 2')"], ["ERROR 40001: could not serialize access due to concurrent update", 1, 0, "(1, 'Ann')"]],
      update: [["INSERT 0 1, returns (1, 'Ann 2')", 0, 0, "(1, 'Ann 2')"], ["INSERT 0 1, returns (1, 'Ann 2') (updated)", 0, 0, "(1, 'Ann 2')"], ["INSERT 0 1, returns (1, 'Ann 2') (updated the row the other session committed)", 0, 1, "(1, 'Ann 2')"], ["INSERT 0 1, returns (2, 'Ann 2')", 0, 1, "(2, 'Ann 2')"], ["ERROR 40001: could not serialize access due to concurrent update", 1, 0, "(1, 'Ann')"]],
      plain: [["INSERT 0 1, returns (1, 'Ann 2')", 0, 0, "(1, 'Ann 2')"], ["ERROR 23505: duplicate key value violates unique constraint \"users_email_key\"", 1, 0, "(1, 'Ann')"], ["ERROR 23505: duplicate key value violates unique constraint \"users_email_key\"", 1, 1, "(1, 'Ann')"], ["INSERT 0 1, returns (2, 'Ann 2')", 0, 1, "(2, 'Ann 2')"], ["ERROR 23505: duplicate key value violates unique constraint \"users_email_key\"", 1, 0, "(1, 'Ann')"]],
      merge: [["MERGE 1, returns (1, 'Ann 2')", 0, 0, "(1, 'Ann 2')"], ["MERGE 1, returns (1, 'Ann 2') (matched, updated)", 0, 0, "(1, 'Ann 2')"], ["ERROR 23505: duplicate key value violates unique constraint \"users_email_key\"", 1, 1, "(1, 'Ann')"], ["MERGE 1, returns (2, 'Ann 2')", 0, 1, "(2, 'Ann 2')"], ["ERROR 23505: duplicate key value violates unique constraint \"users_email_key\"", 1, 0, "(1, 'Ann')"]]
    },
    my: {
      ignore: [["1 row affected", 0, 0, "(1, 'Ann 2')"], ["0 rows affected, warning 1062 (duplicate entry)", 0, 0, "(1, 'Ann')"], ["0 rows affected, warning 1062 (duplicate entry)", 0, 1, "(1, 'Ann')"], ["1 row affected", 0, 1, "(2, 'Ann 2')"], ["0 rows affected, warning 1062; a plain SELECT for ann in the same transaction then returns nothing", 0, 0, "(1, 'Ann')"]],
      odku: [["1 row affected (inserted)", 0, 0, "(1, 'Ann 2')"], ["2 rows affected (updated)", 0, 0, "(1, 'Ann 2')"], ["2 rows affected (updated the row the other session committed)", 0, 1, "(1, 'Ann 2')"], ["1 row affected (inserted)", 0, 1, "(2, 'Ann 2')"], ["2 rows affected; a plain SELECT then returns (1, 'Ann 2'), its own change", 0, 0, "(1, 'Ann 2')"]],
      plain: [["1 row affected", 0, 0, "(1, 'Ann 2')"], ["ERROR 1062: Duplicate entry 'ann@example.com' for key 'users.email'", 1, 0, "(1, 'Ann')"], ["ERROR 1062: Duplicate entry 'ann@example.com' for key 'users.email'", 1, 1, "(1, 'Ann')"], ["1 row affected", 0, 1, "(2, 'Ann 2')"], ["ERROR 1062: Duplicate entry ...; a plain SELECT for ann in the same transaction then returns nothing", 1, 0, "(1, 'Ann')"]]
    }
  };
  const UPWHY = {
    pg: {
      nothing: ["Inserted.", "The row exists, so nothing happens and RETURNING gives nothing: get-or-create must SELECT the row next.", "It waited for the other inserter, saw it commit, and took the conflict branch: no row, no error. SELECT next.", "It waited, saw the other insert roll back, and inserted. Id 1 went to the rolled-back insert.", "The conflicting row is invisible to this snapshot, so PostgreSQL can't honestly say \"conflict, nothing to do\" and raises a serialization failure. Retry from BEGIN."],
      update: ["Inserted.", "Updated; RETURNING always gives the row, which is why some code uses DO UPDATE for get-or-create (at the cost of a new row version each time).", "It waited, then updated the newly committed row. The documentation promises one of the two outcomes even under high concurrency.", "It waited, then inserted.", "It would have to update a row this snapshot can't see, so it fails with 40001."],
      plain: ["Inserted.", "A duplicate. In a transaction, this aborts it.", "It waited for the other transaction and then failed: the check-then-insert race, caught by the unique index.", "It waited and inserted.", "The unique index sees the committed row whatever the snapshot."],
      merge: ["Inserted.", "Matched, so updated.", "Both MERGEs decided NOT MATCHED from their snapshots; the second then hit the unique index. MERGE is not an upsert under concurrency.", "It waited and inserted.", "NOT MATCHED by snapshot, duplicate by index."]
    },
    my: {
      ignore: ["Inserted.", "Skipped with a warning. IGNORE would also have hidden a truncation or a NULL in a NOT NULL column.", "It waited for the other session and skipped.", "It waited and inserted.", "The insert saw the committed row, but the transaction's snapshot (from its first read) still doesn't: \"it exists\" and \"I can't find it\" in one transaction."],
      odku: ["Inserted: 1 row affected.", "Updated: 2 rows affected. Identical values would give 0.", "It waited, then updated the committed row.", "It waited and inserted.", "ODKU works on the latest row, and after its own update the snapshot shows the row."],
      plain: ["Inserted.", "Duplicate; in MySQL only the statement rolls back, the transaction goes on.", "It waited for the other session, then failed.", "It waited and inserted.", "Detected by the index; the snapshot still can't see the row, so a fallback SELECT finds nothing. Use SELECT ... FOR SHARE or a new transaction."]
    }
  };
  let upE = 0, upS = 0, upW = 0;
  function upButtons() {
    $("#upS").innerHTML = UPS[upE].map((s, i) => '<button type="button" data-v="' + i + '">' + esc(s[1]) + "</button>").join("");
    segInit("upS", upS, v => { upS = v; renderUp(); });
  }
  function renderUp() {
    const e = upE ? "my" : "pg", st = UPS[upE][upS], r = UP[e][st[0]][upW];
    $("#upOut").innerHTML =
      '<div class="cb-line"><span>statement</span><code class="cb-big">' + esc(st[2]) + "</code></div>" +
      '<div class="cb-line"><span>waited?</span><span>' + (r[2] ? '<b>yes</b>, until the other session ended' : "no") + "</span></div>" +
      '<div class="cb-line"><span>result</span><code class="cb-big' + (r[1] ? " cb-e" : "") + '">' + esc(r[0]) + "</code></div>" +
      '<div class="cb-line"><span>table after</span><code class="cb-big">' + esc(r[3]) + "</code></div>";
    $("#upWhy").textContent = UPWHY[e][st[0]][upW];
  }

  /* ---------------------------------------------------------------- double clicks (idw), recorded */
  const ID = [ // gap 5 ms, gap 100 ms: [payments rows, provider charges, responses]
    { none: [600, 600, "201 + 201 for all 300"], uniq: [300, 600, "201 + 409 (duplicate key) for all 300"], key: [300, 300, "201 + 409 (in progress) for all 300"] },
    { none: [600, 600, "201 + 201 for all 300"], uniq: [300, 300, "201 + 200 (found the payment) for all 300"], key: [300, 300, "201 + 200 (saved response) for all 300"] }];
  let idG = 0;
  function renderId() {
    const d = ID[idG], max = 600;
    const rows = [["none", "No protection", "insert a payment per request"], ["uniq", "UNIQUE (order_id)", "check, charge, insert"], ["key", "Idempotency key", "claim key, charge, record"]];
    $("#idRows").innerHTML = rows.map(([k, lab, sub]) => {
      const v = d[k], bad = v[1] > 300;
      return '<div class="ap-row ' + (bad ? "cb-badrow" : "cb-goodrow") + '"><div class="ap-name"><b>' + lab + '</b><span class="ap-sub">' + sub + "; responses: " + v[2] + '</span></div><div class="ap-bar"><i style="width:' + (v[1] / max * 100).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + (bad ? '<span class="cb-badt">' + nf(v[1]) + " charges</span>" : nf(v[1]) + " charges") + '</span><span class="ap-sub">' + nf(v[0]) + " payment rows</span></div></div>";
    }).join("");
    $("#idWhy").innerHTML = idG === 0
      ? "<b>Second click during the charge.</b> The unique-index design checked first (no payment yet, for both requests), charged, and then let the index reject the second row. The check and the charge were the race window; the index only guarded the last step. The key design claimed the request before charging, so the second click found the key and stopped."
      : "<b>Second click after the first finished.</b> Now the unique-index design's check finds the payment and returns it, so it looks fine in testing. The race only shows when the duplicates overlap, which is exactly what a timeout and an automatic retry produce.";
  }

  /* ---------------------------------------------------------------- retry policies (rt), recorded */
  const RT = [ // ok/s, failed % of requests, attempts per success, p50, p95, p99 (first of three runs)
    [1003, 72.3, 3.61, 4.2, 6.2, 7.2], [1004, 5.3, 3.67, 10.1, 38.1, 49.4], [1159, 0.4, 2.13, 4.4, 59.2, 135.0]];
  let rtP = 0;
  function renderRt() {
    const d = RT[rtP];
    $("#rtKp").innerHTML = kpi("successful transactions", nf(d[0]) + "/s", "16 clients, 4 hot rows") +
      kpi("requests that failed", d[1].toFixed(1) + "%", rtP ? "ran out of 10 tries" : "returned the error to the user", d[1] > 10 ? "cb-bad" : d[1] > 1 ? "cb-warn" : "cb-ok") +
      kpi("attempts per success", d[2].toFixed(2), rtP === 0 ? "requests per success, counting failures" : "each attempt is a full transaction", d[2] > 3 ? "cb-warn" : "cb-ok") +
      kpi("latency p50 / p95 / p99", d[3].toFixed(1) + " / " + d[4].toFixed(0) + " / " + d[5].toFixed(0) + " ms", "successful requests only");
    $("#rtWhy").innerHTML = ["<b>No retry.</b> The database kept every balance right and aborted about three transactions in four. Without a loop, each abort is an error page.",
      "<b>Retry at once.</b> Almost everything gets through, but the losers come straight back into the same conflict: 3.7 full transactions per success, and 5% still ran out of tries.",
      "<b>Full jitter backoff.</b> Random waits spread the retries, so fewer of them collide: 2.1 attempts per success and 0.4% give-ups. The waits show up in the tail latency."][rtP];
  }

  /* ---------------------------------------------------------------- retry or not (ec) */
  const EC = [
    ["PG 40001", "could not serialize access due to concurrent update  /  ... due to read/write dependencies among transactions", "retry", "Retry from BEGIN, with backoff", "A concurrent transaction changed what you read. The transaction is rolled back; run the whole unit again, reads included."],
    ["PG 40P01", "deadlock detected", "retry", "Retry from BEGIN, with backoff", "The deadlock detector chose your transaction. Retry, and if it is frequent, fix the lock order (lesson III.4)."],
    ["MySQL 1213", "Deadlock found when trying to get lock; try restarting transaction", "retry", "Retry from BEGIN, with backoff", "InnoDB rolled back the whole transaction; the session is back in autocommit, so make sure the retry starts a new transaction."],
    ["MySQL 1205", "Lock wait timeout exceeded; try restarting transaction", "check", "Roll back first, then decide", "By default only the waiting statement was rolled back; the transaction is still open and still holds its locks. Roll back explicitly; retry the whole transaction only if waiting longer makes sense."],
    ["PG 55P03", "canceling statement due to lock timeout  /  could not obtain lock on row in relation \"t\"", "check", "Your own limit: back off or report busy", "lock_timeout or NOWAIT fired, as you asked. Migrations retry after a pause; a request usually answers \"busy, try again\". The transaction is aborted."],
    ["MySQL 3572", "Statement aborted because lock(s) could not be acquired immediately and NOWAIT is set.", "check", "Your own limit: back off or report busy", "The same idea as 55P03, from NOWAIT."],
    ["PG 23505", "duplicate key value violates unique constraint \"users_email_key\"", "no", "Don't retry: it is an answer", "The row exists. Read it, or use ON CONFLICT so the case isn't an error. Retrying the same insert fails the same way."],
    ["MySQL 1062", "Duplicate entry 'ann@example.com' for key 'users.email'", "no", "Don't retry: it is an answer", "Same as 23505. Remember that a plain SELECT afterwards may not see the row at Repeatable Read."],
    ["PG 23514", "new row for relation \"products\" violates check constraint \"products_stock_check\"", "no", "Don't retry: it is a business answer", "The safety net caught an oversell: tell the buyer it is sold out."],
    ["PG 57014", "canceling statement due to statement timeout", "no", "Don't retry blindly", "The query is too slow for its budget. Retrying the same query multiplies the load that made it slow; fix the query or return an error."],
    ["MySQL 3024", "Query execution was interrupted, maximum statement execution time exceeded", "no", "Don't retry blindly", "Same as 57014."],
    ["PG 25P02", "current transaction is aborted, commands ignored until end of transaction block", "no", "A bug in your error handling", "An earlier statement failed and the code kept going. Roll back; the real error is the one before this."],
    ["Lost connection at COMMIT", "connection to server was lost (PostgreSQL)  /  client error 2013 (MySQL)", "check", "Unknown outcome: retry only if idempotent", "The commit may or may not have happened (lesson III.1). Retry only an operation with an idempotency or natural key, or check first, for example with pg_xact_status."]];
  let ecI = 0;
  function renderEc() {
    $("#ecCodes").innerHTML = EC.map((e, i) => '<button type="button" aria-pressed="' + (i === ecI) + '" data-i="' + i + '">' + esc(e[0]) + "</button>").join("");
    const e = EC[ecI], cls = { retry: "cb-v-retry", check: "cb-v-check", no: "cb-v-no" }[e[2]];
    $("#ecOut").innerHTML = '<div class="cb-line"><span>message</span><code class="cb-big cb-e">' + esc(e[1]) + "</code></div>" +
      '<div class="cb-line"><span>verdict</span><span><span class="cb-verdict ' + cls + '">' + esc(e[3]) + "</span></span></div>" +
      '<div class="cb-line"><span>why</span><span>' + esc(e[4]) + "</span></div>";
  }

  /* ---------------------------------------------------------------- cards, quiz, interview, wrong answers */
  const CARDS = [
    ["What are the three steps of almost every application race?", "Read some state, decide in the application, write. Another request that reads inside the window between the read and the write decides on the same stale fact."],
    ["Why does post.views += 1; post.save() lose updates?", "The ORM sends a constant (views = 42) computed from an old read. Two requests that read 41 both write 42. Recorded: 86% of increments lost with 8 clients, 96% with 32."],
    ["How do you increment a counter safely?", "Let the database do the arithmetic: UPDATE ... SET n = n + 1 (Django F(), Rails update_counters, SQLAlchemy update().values(n = n + 1))."],
    ["An atomic counter tops out at a few thousand updates a second. Why, and what helps?", "Every increment waits for the previous one's row lock until commit. Spread it over N slot rows and SUM on read (16 slots: about 19,000 vs 6,800 a second), or buffer and flush."],
    ["How do you stop overselling the last item?", "One conditional statement: UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock > 0, and sell only if it changed a row. Add CHECK (stock >= 0) as a safety net."],
    ["What does a waiting conditional UPDATE do when the row changes under it?", "PostgreSQL Read Committed: re-checks WHERE on the new version (UPDATE 0 if stock is now 0). PostgreSQL Repeatable Read: 40001. MySQL: re-checks on the latest row at any level."],
    ["In a MySQL Repeatable Read transaction, why can SELECT and UPDATE disagree?", "A plain SELECT reads the snapshot from the transaction's first read; UPDATE reads the latest committed row. Recorded: SELECT said stock 1, the conditional UPDATE matched 0 rows."],
    ["What makes get-or-create correct?", "A unique constraint: it is the only thing that sees both transactions. Then INSERT ... ON CONFLICT DO NOTHING RETURNING id, and SELECT if no row came back (or ON DUPLICATE KEY UPDATE in MySQL)."],
    ["What does ON CONFLICT DO NOTHING do if another transaction inserted the key and hasn't committed?", "It waits. If the other commits, it takes the conflict branch (no row returned); if it rolls back, it inserts."],
    ["Why is MERGE not a safe upsert in PostgreSQL?", "It decides matched / not matched from a snapshot, so two concurrent MERGEs can both insert; the second fails with 23505. The docs suggest INSERT ... ON CONFLICT."],
    ["What do MySQL's affected-row counts mean for ON DUPLICATE KEY UPDATE?", "1 = inserted, 2 = updated, 0 = existing row already had those values."],
    ["Why avoid INSERT IGNORE for skipping duplicates?", "It turns other errors into warnings too. Recorded: a too-long name was stored truncated, and NULL in a NOT NULL column became an empty string."],
    ["What is an idempotency key?", "A random key the client generates once per user action and sends with every retry. The server stores it with the request hash and the final response, and replays the response for repeats."],
    ["Why isn't UNIQUE (order_id) enough for payments?", "It guards the insert, not the card charge before it. Recorded: with the second click during the charge, 300 orders got 300 payment rows and 600 charges."],
    ["Name two errors to retry from BEGIN, and two not to retry.", "Retry: serialization failure (PG 40001) and deadlock (PG 40P01, MySQL 1213). Don't: duplicate key (an answer) and statement timeout (the query is slow)."],
    ["Why must side effects stay out of a retried transaction?", "A rollback doesn't unsend an email or undo an API call, so every retry repeats it. Write an outbox row in the transaction, or act after commit with an idempotency key."],
    ["Deadlock vs serialization failure?", "Deadlock: a cycle of lock waits, found by the lock manager, any level, fixed by lock order. Serialization failure: a snapshot conflict at Repeatable Read or Serializable. Both: retry the whole transaction."]
  ];

  const QS = [
    { id: "cb-1", type: "single", diff: 1,
      stem: "<p>320 buyers ran <code>SELECT stock</code>, then, if positive, <code>UPDATE products SET stock = :stock - 1</code> and an order insert, against stock 100 (16 clients). What did we record?</p>",
      options: [
        ["100 orders and stock 0: Read Committed makes each statement see the latest data.", "Each statement saw the latest data, but the decision was made between two statements."],
        ["About 112 orders and negative stock.", "That was version 2, which writes stock = stock - 1."],
        ["320 orders, and the table still showed 60 to 77 pairs in stock.", "Correct. Every write set the stock to a stale value minus one, so the check almost never said no."],
        ["A few serialization errors, then 100 orders.", "Read Committed raises no serialization errors; nothing failed at all."]
      ], correct: [2],
      explain: "<p>Read, decide, write with a window between them. The conditional <code>UPDATE ... WHERE stock &gt; 0</code> sold exactly 100 in every run.</p>" },
    { id: "cb-2", type: "single", diff: 2,
      stem: "<p>Two PostgreSQL sessions at Read Committed run <code>UPDATE products SET stock = stock - 1 WHERE id = 1 AND stock &gt; 0</code> on stock 1. A commits first. What does B get?</p>",
      options: [
        ["<code>UPDATE 0</code>, after waiting for A's commit.", "Correct. B waited for the row lock, re-evaluated the WHERE clause on A's new version, found stock 0 and changed nothing."],
        ["<code>UPDATE 1</code>, and stock becomes -1.", "That would happen only if B used its old reading of the row, which Read Committed doesn't do for updates."],
        ["A serialization failure (40001).", "That is Repeatable Read's behaviour."],
        ["A deadlock error.", "One row, one lock, one waiter: no cycle."]
      ], correct: [0],
      explain: "<p>The row count is the business answer: 1 means sold, 0 means sold out. MySQL gives the same 0 rows at its default Repeatable Read.</p>" },
    { id: "cb-3", type: "single", diff: 2,
      stem: "<p>The same two sessions run the same statement at <code>REPEATABLE READ</code>. What happens to B in PostgreSQL, and in MySQL?</p>",
      options: [
        ["Both engines: <code>UPDATE 0</code>.", "MySQL does that; PostgreSQL doesn't at Repeatable Read."],
        ["Both engines: a serialization failure.", "MySQL has no serialization failure; its UPDATE reads the latest row."],
        ["PostgreSQL: B doesn't wait, because Repeatable Read reads a snapshot.", "Readers use snapshots; an UPDATE still needs the row lock and waits."],
        ["PostgreSQL: 40001 after A commits. MySQL: 0 rows affected.", "Correct. PostgreSQL won't update a row version newer than B's snapshot; InnoDB re-reads the latest committed row."]
      ], correct: [3],
      explain: "<p>So at Repeatable Read in PostgreSQL the conditional update still prevents overselling, but the code needs a retry loop for 40001.</p>" },
    { id: "cb-4", type: "single", diff: 1,
      stem: "<p>With 8 clients incrementing one counter for 5 s, which version lost increments, and roughly how many?</p>",
      options: [
        ["<code>UPDATE ... SET n = n + 1</code>, about 10%, from lock timeouts.", "The atomic update counted every increment; there were no timeouts."],
        ["The ORM-style <code>SELECT</code> then <code>SET n = :n + 1</code>: about 86% (32,602 sent, 4,603 counted).", "Correct. With 32 clients it lost 96%."],
        ["The 16-slot counter, because two slots can be incremented at once.", "Each slot is incremented atomically; SUM over slots counted all 94,772."],
        ["None: PostgreSQL serializes updates to one row.", "It serializes the UPDATEs, but the ORM computes the value from an earlier SELECT."]
      ], correct: [1],
      explain: "<p>The lost increments were reported as successful updates. Only comparing the final value with the increments sent shows the bug.</p>" },
    { id: "cb-5", type: "multi", diff: 2,
      stem: "<p>Which of these make a concurrent get-or-create on <code>users(email)</code> correct in PostgreSQL? Choose all that apply.</p>",
      options: [
        ["<code>SELECT</code> first; <code>INSERT</code> if nothing was found; no unique constraint.", "Recorded: both sessions found nothing and the table ended with two ann@example.com rows."],
        ["A unique constraint plus <code>INSERT ... ON CONFLICT (email) DO NOTHING RETURNING id</code>, then <code>SELECT</code> if no row came back.", "Correct. The second session waits for the first, takes the conflict branch, and reads the committed row."],
        ["A unique constraint plus <code>ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id</code>.", "Correct. Always returns the row; the cost is a new row version on every call."],
        ["<code>MERGE ... WHEN NOT MATCHED THEN INSERT</code>.", "Recorded: when the other session committed first, MERGE failed with 23505."]
      ], correct: [1, 2],
      explain: "<p>At Repeatable Read, both ON CONFLICT forms can also fail with 40001 when the other row was committed after your snapshot, so keep them in a retry loop there.</p>" },
    { id: "cb-6", type: "single", diff: 3,
      stem: "<p>MySQL 8.4, Repeatable Read. A get-or-create runs <code>SELECT ... WHERE email = 'ann@example.com'</code> (empty), then <code>INSERT</code>, which waits and fails with 1062 because another session committed ann. The code catches 1062 and runs the same <code>SELECT</code> again in the same transaction. What does it get?</p>",
      options: [
        ["Ann's row: the duplicate-key check made it visible.", "The index saw it; the snapshot didn't change."],
        ["An error: the transaction was aborted by the 1062.", "That is PostgreSQL. In MySQL only the statement is rolled back."],
        ["A deadlock, because the failed insert left a lock.", "No cycle formed; the transaction just continues."],
        ["An empty result: the snapshot was taken by the first SELECT, before ann was committed.", "Correct. A locking read (<code>SELECT ... FOR SHARE</code>) returned the row in our run."]
      ], correct: [3],
      explain: "<p>Fix it with a locking read, a new transaction, Read Committed, or <code>INSERT ... ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)</code>.</p>" },
    { id: "cb-7", type: "single", diff: 2,
      stem: "<p>A payments service checks for an existing payment for the order, calls the card provider (30 ms), then inserts the payment; <code>payments.order_id</code> is unique. A double click sends the second request 5 ms after the first. In our 300 trials, what happened?</p>",
      options: [
        ["300 payment rows and 300 charges: the unique index stopped the duplicate.", "It stopped the duplicate row, not the charge before it."],
        ["600 payment rows and 600 charges.", "That is the version with no unique index."],
        ["300 payment rows and 600 charges: every customer was charged twice.", "Correct. Both requests passed the check before either inserted, both charged, and the index rejected one row afterwards."],
        ["A deadlock in every trial.", "Two inserts of one key wait and fail with a duplicate; they don't deadlock in PostgreSQL."]
      ], correct: [2],
      explain: "<p>Claiming an idempotency key before the side effect (and passing it to the provider) gave 300 rows and 300 charges, with the second click answered 409 \"in progress\".</p>" },
    { id: "cb-8", type: "single", diff: 2,
      stem: "<p>A client retries <code>POST /payments</code> with the same idempotency key but a different amount. What should the server do?</p>",
      options: [
        ["Reject it (for example 422): the key belongs to a different request.", "Correct. Store a hash of the parameters with the key and compare. Stripe errors in this case too."],
        ["Return the saved response of the first request.", "That would report success for an amount the client never got charged."],
        ["Process it as a new payment.", "Then the key protects nothing; a buggy client can double charge."],
        ["Update the stored payment to the new amount.", "A retry must not change what already happened."]
      ], correct: [0],
      explain: "<p>Same key and same hash: replay. Same key, still running: 409. Same key, different hash: client error.</p>" },
    { id: "cb-9", type: "single", diff: 2,
      stem: "<p>A service wraps a transaction in a retry loop on 40001, and sends the confirmation email inside the loop just before <code>COMMIT</code>. Under load some customers get two or three emails. What is the fix?</p>",
      options: [
        ["Retry only the statement that failed instead of the whole transaction.", "After a serialization failure the whole transaction is rolled back; retrying one statement is wrong."],
        ["Switch to Read Committed so 40001 can't happen.", "That removes the protection the level was giving, and side effects in transactions still repeat on deadlocks."],
        ["Lower the number of retries to one.", "Even one retry repeats the email."],
        ["Write an outbox row inside the transaction (or send after a successful commit), so the email goes out once.", "Correct. A rollback can't unsend an email; only database writes roll back."]
      ], correct: [3],
      explain: "<p>Anything outside the database (email, HTTP, messages) must happen after commit, through an outbox, or with an idempotency key the receiver checks.</p>" },
    { id: "cb-10", type: "single", diff: 3,
      stem: "<p>16 clients run a Serializable read-then-write on 4 hot rows. Compared with retrying at once (up to 10 tries), what did full-jitter backoff change in our runs?</p>",
      options: [
        ["Nothing: each retry is a new transaction either way.", "The timing of retries decides whether they collide again."],
        ["Fewer attempts per success (about 2.1 vs 3.7) and fewer give-ups (0.4% vs about 5.5%), with a longer p99.", "Correct. Successful transactions per second were also slightly higher (1,089 to 1,159 vs 1,004 to 1,068)."],
        ["Lower latency at every percentile.", "Sleeping raised p95 and p99 (p99 about 140 ms vs 47 ms)."],
        ["It removed serialization failures.", "Conflicts still happened; they were just retried at better moments."]
      ], correct: [1],
      explain: "<p>Without any retry, 72 to 77% of requests failed. Retries are part of using Serializable; backoff makes them cheaper for everyone sharing the database.</p>" }
  ];

  const OES = [
    { id: "cb-oe-1", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Two users buy the last item at the same moment. How do you stop overselling?",
      model: "<h4>Middle answer</h4><p>Don't check the stock and then update it in a separate step: both requests can see one left. Make the check part of the write: UPDATE products SET stock = stock - 1 WHERE id = ? AND stock > 0, and create the order only if one row was updated, in the same transaction. Add a CHECK (stock >= 0) constraint as a safety net. Alternatively lock the row with SELECT ... FOR UPDATE before checking.</p><h4>Senior points</h4><p>Recorded with 320 buyers for 100 items: check-then-write sold 320 and left the table claiming 60 to 77 in stock; check-then-decrement sold 112 to 114 with negative stock; the conditional update, FOR UPDATE and Serializable with retries all sold exactly 100. Why the conditional update works: the second UPDATE waits for the first's row lock, then PostgreSQL at Read Committed re-evaluates the WHERE on the new version (UPDATE 0); at Repeatable Read it raises 40001 instead, so you need a retry; MySQL re-reads the latest row at any level. FOR UPDATE holds the lock during everything between check and write: with 2 ms of work in between, average latency went from about 6 to 44 ms. For real shops: reservations with expiry (a hold is the same conditional update earlier), per-warehouse stock rows, and for very hot items a queue or Redis DECR in front, with the database still the source of truth. Double booking is the same race without a counter: unique slot rows or an exclusion constraint.</p>",
      must: ["The race: two reads see one left.", "Conditional UPDATE with the row count, or a row lock.", "Constraint as a safety net."],
      nice: ["Order insert in the same transaction."],
      senior: ["What the waiting UPDATE sees in each engine and level.", "Lock cost with work in the window; reservations for real checkout flows."],
      flags: ["Checks stock in the application and trusts it.", "Proposes Serializable everywhere with no mention of retries."],
      follow: ["What does the second UPDATE return, and why?", "How do you handle holds that expire?"] },
    { id: "cb-oe-2", code: "D", label: "Design / debugging", diff: 3,
      prompt: "Design idempotent payment creation.",
      model: "<h4>Middle answer</h4><p>The client generates a unique idempotency key per payment attempt and sends it with every retry. The server stores the key in a table with a unique constraint. The first request with the key creates the payment and stores the response; a retry with the same key finds the key and returns the stored response instead of charging again.</p><h4>Senior points</h4><p>Order of operations matters. Phase 1, a short transaction: INSERT the key with status 'started', a request hash and a lease, ON CONFLICT DO NOTHING; if no row came back, read it: same hash and done means replay the saved response, started and lease valid means 409 in progress, different hash means 422. Phase 2, outside any transaction: call the provider, passing the same key, so the provider deduplicates too. Phase 3, one transaction: insert the payment and set the key to done with the response. A unique index on order_id alone protects the table but not the charge before the insert: in our simulation, double clicks 5 ms apart produced 300 payment rows and 600 charges with only the index, and 300 and 300 with the key claimed first. Also: key scoped per account, random (not personal data), retention of at least a day, deterministic failures saved too, validation errors not saved, a lease so a crashed request can be resumed, emails through an outbox. The client side: one key per user intent, kept across retries, and retries with backoff.</p>",
      must: ["Client-generated key sent with retries.", "Stored with a unique constraint; replay the saved response."],
      nice: ["Request hash to reject a reused key."],
      senior: ["Claim before the side effect; three phases; key passed downstream.", "Concurrent duplicates (409), crash recovery with a lease, retention."],
      flags: ["Generates the key on the server.", "Relies only on a unique constraint on the payments table without noticing the external charge."],
      follow: ["What happens if the server crashes after charging but before recording?", "How long do you keep keys, and how do you delete them?"] },
    { id: "cb-oe-3", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Our get-or-create sometimes throws a duplicate-key error. Why, and how do you fix it?",
      model: "<h4>Middle answer</h4><p>It is a check-then-insert race: two requests both look for the row, both find nothing, both insert. The unique constraint lets one win and rejects the other with a duplicate-key error. The fix is an atomic insert: INSERT ... ON CONFLICT DO NOTHING (then select the row if nothing was returned), or ON CONFLICT DO UPDATE ... RETURNING; in MySQL, INSERT ... ON DUPLICATE KEY UPDATE.</p><h4>Senior points</h4><p>The unique constraint is what keeps the data right; without it you get duplicates instead of errors (recorded: two rows). In PostgreSQL the error aborts the transaction, so the 'then read it' fallback fails with 25P02 unless it runs in a new transaction or after a savepoint. ON CONFLICT waits for an uncommitted inserter of the same key and then takes the conflict branch or inserts, depending on whether that one commits. At Repeatable Read both ON CONFLICT forms raise 40001 if the conflicting row was committed after the snapshot, so they belong inside a retry loop there. MERGE is not a substitute: concurrent MERGEs both took the insert branch and the second got 23505. In MySQL at Repeatable Read, after catching 1062, a plain SELECT in the same transaction finds nothing because of the snapshot; use FOR SHARE, a new transaction, or ODKU with LAST_INSERT_ID(id). Avoid INSERT IGNORE, which also hides truncation and NULL errors. Conflicting inserts consume sequence or auto-increment values, so expect gaps.</p>",
      must: ["Check-then-insert race explained.", "Unique constraint plus an atomic upsert."],
      nice: ["DO NOTHING returns no row, so a follow-up SELECT is needed."],
      senior: ["Aborted transaction in PostgreSQL; MySQL snapshot after 1062.", "Repeatable Read 40001; MERGE and INSERT IGNORE traps."],
      flags: ["Proposes removing the unique constraint to stop the errors.", "Adds a SELECT ... FOR UPDATE on the missing row as the fix."],
      follow: ["What does ON CONFLICT DO NOTHING do if the other transaction hasn't committed yet?", "Why might your fallback SELECT return nothing in MySQL?"] },
    { id: "cb-oe-4", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "How do you retry transactions that fail with serialization errors or deadlocks?",
      model: "<h4>Middle answer</h4><p>Catch the retryable errors (PostgreSQL 40001 and 40P01, MySQL 1213), roll back, and run the whole transaction again from BEGIN, including its reads, a few times with a small random delay. Don't retry other errors like duplicate keys or syntax errors.</p><h4>Senior points</h4><p>The whole transaction was rolled back, so retrying one statement is wrong (and in PostgreSQL every later statement fails with 25P02). Keep side effects out of the retried block: emails, HTTP calls and messages repeat on every attempt; use an outbox or act after commit with an idempotency key. Use exponential backoff with full jitter and a cap on attempts; recorded with 16 clients on 4 hot rows: no retry failed 72 to 77% of requests, immediate retry needed 3.7 attempts per success and gave up on 5%, jittered backoff needed 2.1 and gave up on 0.4%, at the cost of a longer tail. Treat MySQL 1205 (lock wait timeout) differently: only the statement rolled back, so roll back explicitly before deciding. A lost connection during COMMIT is not retryable unless the operation is idempotent, because it may have committed. Reduce the need for retries with shorter transactions and conditional statements; watch retry rates per endpoint, because a retry storm multiplies load exactly when the database is busiest.</p>",
      must: ["Which errors are retryable.", "Retry from BEGIN with a cap and backoff."],
      nice: ["Jitter and why it helps."],
      senior: ["Side effects inside the loop; outbox.", "1205 statement-level rollback; ambiguous commit; retry storms."],
      flags: ["Retries every error.", "Retries only the failed statement."],
      follow: ["Why do customers get two emails?", "How would you limit retries during an incident?"] },
    { id: "cb-oe-5", code: "C", label: "Comparison", diff: 2,
      prompt: "When do you use an atomic statement, a lock, optimistic concurrency, or Serializable isolation to fix a race?",
      model: "<h4>Middle answer</h4><p>Use an atomic or conditional statement when the logic fits in SQL (counters, stock). Use SELECT ... FOR UPDATE when you need to read, compute and write, and contention is high. Use a version column when contention is low or the read and write are in different requests, like an edit form. Use Serializable when the invariant is complex or spans many rows, and retry on failures.</p><h4>Senior points</h4><p>Prefer the narrowest tool that makes the decision in one place every request passes through, and back it with a constraint. Atomic statements win on both speed and correctness: no window, no retry, lock held only for the statement (the conditional update sold exactly 100 of 100 with the lowest latency of the correct versions). Locks serialize the whole window, so work inside it multiplies latency (6 ms to 44 ms with 2 ms of work), and they need consistent ordering to avoid deadlocks. Optimistic checks cost retries under contention (III.4: 6.3 retries per success on one hot row) but are the only option across requests. Serializable protects every code path, including ones written later, but costs aborted work and requires retries everywhere; with 2 ms of work it retried about 1,460 times for 100 sales. Constraints (unique, check, exclusion) are the backstop for all of them. Across services none of these apply: use idempotency keys and an outbox.</p>",
      must: ["Atomic statements when the logic fits.", "Lock vs version check by contention and request boundaries."],
      nice: ["Constraints as a safety net."],
      senior: ["Costs measured: window under lock, retries under Serializable.", "Code paths written later; cross-service limits."],
      flags: ["Picks Serializable for everything without retries.", "Holds a lock across user think time."],
      follow: ["Which would you choose for a seat map with 200 seats and a 10-minute hold?", "How do you enforce no overlapping bookings?"] }
  ];

  const WRONG = [
    ["We check the stock first, so we can't oversell.", "Recorded: the check-first code sold 320 pairs out of 100. The check and the write are two steps; the conditional UPDATE is one."],
    ["Transactions prevent race conditions.", "At Read Committed a transaction doesn't stop two requests reading the same value. Only locks, conditional writes, constraints or Serializable do."],
    ["UPDATE ... SET stock = stock - 1 is atomic, so the code is safe.", "The arithmetic is atomic; a separate check before it still races. Recorded: 112 to 114 sold and negative stock."],
    ["The ORM handles concurrency for us.", "post.views += 1; save() sends a constant. Recorded: 86% of increments lost with 8 clients, and save() overwrote another user's edit."],
    ["A unique constraint on payments makes payment creation idempotent.", "It protects the table, not the card charge before the insert: 300 rows and 600 charges in our simulation."],
    ["MERGE is the standard upsert, so it is safe under concurrency.", "Concurrent MERGEs can both insert; the second failed with 23505. Use INSERT ... ON CONFLICT."],
    ["Use INSERT IGNORE to skip duplicates.", "It also stored a truncated name and turned NULL into an empty string, with only warnings."],
    ["On a serialization error, retry the statement.", "The whole transaction was rolled back. Retry from BEGIN, reads included, with backoff."],
    ["Retries are safe because the database rolls everything back.", "Emails, HTTP calls and messages sent inside the transaction are not rolled back and repeat on every retry."]
  ];

  Course.lesson({
    id: "m03-l05", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("rcC", rcC, v => { rcC = v; rcP = 1; renderRc(); });
      $("#rcNext").addEventListener("click", () => { rcP++; renderRc(); });
      $("#rcBack").addEventListener("click", () => { rcP--; renderRc(); });
      $("#rcAll").addEventListener("click", () => { rcP = RC[rcC].steps.length; renderRc(); });
      renderRc();
      segInit("ctrN", ctrN, v => { ctrN = v; renderCtr(); });
      renderCtr();
      segInit("osS", osS, v => { osS = v; renderOs(); });
      segInit("osT", osT, v => { osT = v; renderOs(); });
      renderOs();
      segInit("upE", upE, v => { upE = v; upS = 0; upButtons(); renderUp(); });
      upButtons();
      segInit("upW", upW, v => { upW = v; renderUp(); });
      renderUp();
      segInit("idG", idG, v => { idG = v; renderId(); });
      renderId();
      segInit("rtP", rtP, v => { rtP = v; renderRt(); });
      renderRt();
      $("#ecCodes").addEventListener("click", (ev) => {
        const b = ev.target.closest("button[data-i]"); if (!b) return;
        ecI = +b.dataset.i; renderEc(); $('#ecCodes button[data-i="' + ecI + '"]').focus();
      });
      renderEc();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
