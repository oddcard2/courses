/* Lesson IV.7 (m04-l07): PostgreSQL vs MySQL: the comparison round.
 * Widgets: what one query reads (lk), what an UPDATE writes (wc), same transcript two engines (tx), feature check (ft),
 * JSON queries and their indexes (js), pick for this workload (pk).
 * Recorded on 2026-12-20 with PostgreSQL 18.7 (docker postgres:18.7) and MySQL 8.4.13 (docker mysql:8.4.13), default settings,
 * one 4 vCPU VM with 16 GB of memory.
 * lk: orders, 1,000,000 rows (id PK, indexes on customer_id, created_at, status), customer_id = (id*7919) % 50000 + 1 (20 rows each);
 *     items, 2,000,000 rows, PK (customer_id, id), customer_id = (id*7919) % 10000 + 1 (200 rows each), inserted in id order.
 *     PostgreSQL: shared buffers from EXPLAIN (ANALYZE, BUFFERS), warm; MySQL: change in Innodb_buffer_pool_read_requests, warm.
 * wc: fresh copy of orders, CHECKPOINT, UPDATE ... WHERE id % 10 = 0 (100,000 rows). PostgreSQL bytes from pg_waldump --stats over
 *     the statement's WAL range; MySQL: change in Innodb_redo_log_current_lsn and the size of the binlog file the statement went into.
 * tx: two sessions through a Python client (psycopg 3, PyMySQL), B in autocommit, "waiting" = not returned after 1.5 s.
 * ft: statements through the same client, autocommit on. js: 200,000 documents, EXPLAIN ANALYZE execution times, warm, one run.
 * pk: reasoning aid; weights are the lesson's judgement, each trait cites the recorded fact or mechanism it rests on. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const mb = (b) => (b / 1048576).toFixed(1) + " MB";
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function fillSelect(sel, items, label, cur, on) {
    sel.innerHTML = items.map((r, i) => '<option value="' + i + '">' + esc(label(r)) + "</option>").join("");
    sel.value = String(cur);
    sel.addEventListener("change", () => on(+sel.value));
  }

  /* ---------------------------------------------------------------- lk: what one query reads */
  const LK = [
    { n: "One order by primary key", sql: "SELECT * FROM orders WHERE id = 500001;",
      pg: 4, pgs: "3 index pages + 1 heap page", my: 3, mys: "3 levels of the clustered index",
      pgPlan: "Index Scan using orders_pkey on orders (actual rows=1.00 loops=1)\n  Index Cond: (id = 500001)\n  Buffers: shared hit=4",
      myPlan: "-> Rows fetched before execution  (cost=0..0 rows=1)",
      why: "Both descend a B-tree of three levels. InnoDB's leaf is the row, so it stops there; PostgreSQL's leaf holds the address (ctid) and reads one more page from the heap. MySQL even reads this row while optimizing, which is why its plan says \"Rows fetched before execution\"." },
    { n: "200 orders by a primary key range", sql: "SELECT * FROM orders WHERE id BETWEEN 500001 AND 500200;",
      pg: 9, pgs: "3 index + 6 heap pages", my: 20, mys: "page requests over the clustered leaves",
      pgPlan: "Index Scan using orders_pkey on orders (actual rows=200.00 loops=1)\n  Index Cond: ((id >= 500001) AND (id <= 500200))\n  Buffers: shared hit=3 read=6",
      myPlan: "-> Filter: (orders.id between 500001 and 500200)\n    -> Index range scan on orders using PRIMARY over (500001 <= id <= 500200)",
      why: "Cheap in both, and for the same reason: the rows were inserted in id order, so PostgreSQL's heap happens to be in id order too (6 heap pages for 200 rows). That is luck in PostgreSQL and a guarantee in InnoDB: insert the rows in random order and the heap scatters, while the clustered index stays sorted." },
    { n: "Ids of one customer's orders (secondary index)", sql: "SELECT id FROM orders WHERE customer_id = 4242;",
      pg: 23, pgs: "3 index pages + 20 heap pages", my: 11, mys: "covering: the secondary index alone",
      pgPlan: "Bitmap Heap Scan on orders (actual rows=20.00 loops=1)\n  Heap Blocks: exact=20\n  Buffers: shared hit=23\n  ->  Bitmap Index Scan on orders_customer\n        Buffers: shared hit=3",
      myPlan: "-> Covering index lookup on orders using orders_customer (customer_id=4242)  (cost=3.03 rows=20)",
      why: "Every InnoDB secondary index entry carries the primary key, so a query that needs only customer_id and id never leaves the index. PostgreSQL's index holds addresses, not ids, so it visits a heap page for each of the 20 rows. INCLUDE (id) plus a vacuumed visibility map makes it an index-only scan (the lab does it)." },
    { n: "Whole rows of one customer's orders (secondary index)", sql: "SELECT * FROM orders WHERE customer_id = 4242;",
      pg: 23, pgs: "the same 3 + 20 pages", my: 110, mys: "20 searches of the clustered index",
      pgPlan: "Bitmap Heap Scan on orders (actual rows=20.00 loops=1)\n  Heap Blocks: exact=20\n  Buffers: shared hit=23",
      myPlan: "-> Index lookup on orders using orders_customer (customer_id=4242)  (cost=21.9 rows=20)",
      why: "Now InnoDB pays the double lookup: the secondary index gives 20 primary key values, and each one is a new search from the root of the clustered index (about 5 page requests each). PostgreSQL's cost doesn't change, because it was visiting the heap anyway." },
    { n: "A customer's 200 items, primary key (customer_id, id)", sql: "SELECT * FROM items WHERE customer_id = 777;",
      pg: 203, pgs: "3 index + 200 heap pages", my: 24, mys: "18 to 24 over runs: a few leaf pages",
      pgPlan: "Bitmap Heap Scan on items (actual rows=200.00 loops=1)\n  Heap Blocks: exact=200\n  Buffers: shared hit=203\n  ->  Bitmap Index Scan on items_pkey\n        Buffers: shared hit=3",
      myPlan: "-> Index lookup on items using PRIMARY (customer_id=777)  (cost=20.5 rows=200)",
      why: "The clustered primary key stores a customer's rows next to each other, so 200 rows sit on a few leaf pages. In PostgreSQL the same primary key is only an index: the rows are in the heap in insertion order, interleaved with 9,999 other customers, one per page. The price was paid at insert time: 19.2 s instead of 6.1 s for MySQL to load the table." },
    { n: "A customer's latest 20 items", sql: "SELECT * FROM items WHERE customer_id = 777 ORDER BY id DESC LIMIT 20;",
      pg: 23, pgs: "3 index + 20 heap pages", my: 9, mys: "a reverse scan of one leaf",
      pgPlan: "Limit (actual rows=20.00 loops=1)\n  ->  Index Scan Backward using items_pkey on items\n        Buffers: shared hit=23",
      myPlan: "-> Limit: 20 row(s)\n    -> Index lookup on items using PRIMARY (customer_id=777) (reverse)",
      why: "The typical \"latest rows of this tenant\" page. Both use the primary key order and stop after 20 rows; PostgreSQL still visits one heap page per row. On a cold cache that is 20 random reads against InnoDB's one or two." } ];
  let lkQ = 3;
  function renderLk() {
    const r = LK[lkQ];
    $("#lkSql").textContent = r.sql;
    $("#lkPgK").innerHTML = '<span class="k">shared buffers</span><span class="v">' + r.pg + '</span><span class="s">' + esc(r.pgs) + "</span>";
    $("#lkMyK").innerHTML = '<span class="k">buffer pool read requests</span><span class="v">' + r.my + '</span><span class="s">' + esc(r.mys) + "</span>";
    $("#lkPg").textContent = r.pgPlan;
    $("#lkMy").textContent = r.myPlan;
    $("#lkWhy").textContent = r.why;
  }

  /* ---------------------------------------------------------------- wc: what an UPDATE writes */
  // [engine, label, sub, recordBytes, fpiBytes]
  const WC = [
    [ ["pg", "PostgreSQL, fillfactor 100 (default)", "402,404 B-tree inserts; table grew 7.3 MB, indexes 0.6 MB; 0.85 s", 43099743, 125150600],
      ["pg", "PostgreSQL, fillfactor 90", "every update HOT: 0 index writes, no growth; 0.21 s", 7126073, 77053384],
      ["my", "MySQL redo log", "row changed in place, no index touched; 0.64 s", 9923289, 0],
      ["my", "MySQL binary log", "before and after images of each row, shipped to replicas", 7410857, 0] ],
    [ ["pg", "PostgreSQL, fillfactor 90 (HOT impossible)", "402,791 B-tree inserts: all four indexes, not only status; 0.88 s", 33776819, 127165596],
      ["my", "MySQL redo log", "only the status index: delete-mark + insert; 0.91 s", 15145075, 0],
      ["my", "MySQL binary log", "the same row images as before", 7410857, 0] ] ];
  const WC_WHY = [
    "PostgreSQL's WAL is also its replication stream, so these bytes go to every replica and the archive; MySQL's redo stays local and the binary log is what replicas receive. At fillfactor 100 the pages are full, so each new version lands on another page with a new address and needs an entry in every index. Ten percent free space lets the new version stay on its page: a HOT update, the indexes untouched.",
    "Changing an indexed column rules out HOT, and PostgreSQL then inserts a new entry into every index, including the three whose columns didn't change, because the row's address changed. InnoDB's rows keep their place, so only the status index changes. This is the case Uber's post described, and the one fillfactor can't fix." ];
  let wcU = 0, wcF = false;
  function renderWc() {
    const rows = WC[wcU];
    const tot = r => r[3] + (wcF ? r[4] : 0);
    const max = Math.max(...rows.map(tot));
    $("#wcRows").innerHTML = rows.map(r => {
      const a = r[3] / max * 100, b = wcF ? r[4] / max * 100 : 0;
      return '<div class="ap-row vs-' + r[0] + 'row"><span class="ap-name"><b>' + esc(r[1]) + '</b><span class="ap-sub">' + esc(r[2]) + '</span></span><span class="ap-bar vs-stack"><i style="width:' + Math.max(0.8, a).toFixed(1) + '%"></i>' + (b ? '<i class="vs-fpi" style="width:' + b.toFixed(1) + '%"></i>' : "") + '</span><span class="ap-num">' + mb(tot(r)) + (wcF && r[4] ? '<span class="ap-sub">' + mb(r[4]) + " images</span>" : "") + "</span></div>";
    }).join("");
    $("#wcWhy").textContent = WC_WHY[wcU] + (wcF ? " Full-page images: the first change to each page after a checkpoint logs the whole 8 kB page, PostgreSQL's protection against torn pages. InnoDB protects against the same thing with its doublewrite buffer, which writes pages twice to local disk and isn't in the redo log, so it doesn't show here." : "");
  }

  /* ---------------------------------------------------------------- tx: same transcript, two engines */
  const TX = [
    { n: "Read, then update (stock 10, another session sells 3)", pl: "PostgreSQL, Read Committed", ml: "MySQL, Repeatable Read",
      pg: "A  BEGIN\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nB  UPDATE products SET stock = stock - 3 WHERE id = 1\n   → UPDATE 1 (committed)\nA  SELECT stock FROM products WHERE id = 1\n   → 7\nA  UPDATE products SET stock = stock - 1 WHERE id = 1\n   → UPDATE 1\nA  SELECT stock FROM products WHERE id = 1\n   → 6\nA  COMMIT",
      my: "A  BEGIN\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nB  UPDATE products SET stock = stock - 3 WHERE id = 1\n   → 1 row (committed)\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nA  UPDATE products SET stock = stock - 1 WHERE id = 1\n   → 1 row\nA  SELECT stock FROM products WHERE id = 1\n   → 6\nA  COMMIT",
      why: "Both end at 6, the correct stock, because both UPDATEs are atomic on the row. What differs is what A saw: PostgreSQL's second SELECT shows the committed 7; MySQL's shows the snapshot's 10, its UPDATE then works on the latest row (7), and A's next read shows 6, not the 9 that its own reads would predict. Code that computed the new value in the application from its read (10 - 1 = 9) would lose B's sale on both engines." },
    { n: "Read, then update, PostgreSQL at Repeatable Read", pl: "PostgreSQL, Repeatable Read", ml: "MySQL, Repeatable Read",
      pg: "A  BEGIN ISOLATION LEVEL REPEATABLE READ\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nB  UPDATE products SET stock = stock - 3 WHERE id = 1\n   → UPDATE 1 (committed)\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nA  UPDATE products SET stock = stock - 1 WHERE id = 1\n   → ERROR: could not serialize access due to\n     concurrent update\nA  SELECT stock FROM products WHERE id = 1\n   → ERROR: current transaction is aborted",
      my: "A  BEGIN\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nB  UPDATE products SET stock = stock - 3 WHERE id = 1\n   → 1 row (committed)\nA  SELECT stock FROM products WHERE id = 1\n   → 10\nA  UPDATE products SET stock = stock - 1 WHERE id = 1\n   → 1 row\nA  SELECT stock FROM products WHERE id = 1\n   → 6\nA  COMMIT",
      why: "Same level name, opposite choices. PostgreSQL's Repeatable Read won't let A update a row that changed after its snapshot: it fails with SQLSTATE 40001, and the application retries the whole transaction. MySQL's Repeatable Read lets the UPDATE go ahead on the newer row and keeps the snapshot for plain reads. Neither silently loses B's change here; they differ in whether your code must retry." },
    { n: "Lock a range of rooms, then insert", pl: "PostgreSQL, Read Committed", ml: "MySQL, Repeatable Read",
      pg: "rooms 10, 20, 30; index on room\nA  BEGIN\nA  SELECT id FROM bookings\n     WHERE room BETWEEN 15 AND 25 FOR UPDATE\n   → 2\nB  INSERT ... room 22   → INSERT 0 1\nB  INSERT ... room 28   → INSERT 0 1\nB  INSERT ... room 35   → INSERT 0 1\nA  COMMIT",
      my: "rooms 10, 20, 30; index on room\nA  BEGIN\nA  SELECT id FROM bookings\n     WHERE room BETWEEN 15 AND 25 FOR UPDATE\n   → 2\nB  INSERT ... room 22   … waiting\nB  INSERT ... room 28   … waiting\nB  INSERT ... room 35   → 1 row\nA  COMMIT   → the waiting inserts finish\n(left waiting: ERROR 1205 Lock wait timeout\n exceeded after 50 s)",
      why: "PostgreSQL locks the rows a query returns and nothing else, so new rows can appear in the range (a phantom, if A re-reads). InnoDB's next-key locks cover the index gaps the scan touched, from 10 up to the next row, 30, so room 28 is blocked although it is outside the range A asked for. That stops phantoms under locking reads, and it is the usual source of surprising waits and deadlocks in MySQL applications. Each insert was run in a fresh pair of sessions." },
    { n: "Plain read vs locking read in the same transaction", pl: "PostgreSQL, Read Committed", ml: "MySQL, Repeatable Read",
      pg: "A  BEGIN\nA  SELECT count(*) FROM bookings WHERE day = 1\n   → 3\nB  INSERT INTO bookings VALUES (6, 50, 1)\nA  SELECT count(*) ... WHERE day = 1\n   → 4\nA  SELECT count(*) FROM (SELECT id ... WHERE day = 1\n     FOR UPDATE) t\n   → 4\nA  UPDATE bookings SET day = 2 WHERE day = 1\n   → UPDATE 4\nA  COMMIT",
      my: "A  BEGIN\nA  SELECT count(*) FROM bookings WHERE day = 1\n   → 3\nB  INSERT INTO bookings VALUES (6, 50, 1)\nA  SELECT count(*) ... WHERE day = 1\n   → 3\nA  SELECT count(*) FROM (SELECT id ... WHERE day = 1\n     FOR UPDATE) t\n   → 4\nA  UPDATE bookings SET day = 2 WHERE day = 1\n   → 4 rows\nA  COMMIT",
      why: "In MySQL one transaction sees two worlds: plain reads show its snapshot (3 rows), locking reads and writes show the latest committed rows (4). An UPDATE can therefore change rows its own SELECT didn't show. PostgreSQL at Read Committed shows the latest committed rows to every statement, so all three agree." },
    { n: "Two doctors go off call (default levels)", pl: "PostgreSQL, Read Committed", ml: "MySQL, Repeatable Read",
      pg: "rule: at least one doctor on call\nA  BEGIN            B  BEGIN\nA  SELECT count(*) ... WHERE on_call   → 2\nB  SELECT count(*) ... WHERE on_call   → 2\nA  UPDATE ... alice off   → UPDATE 1\nB  UPDATE ... bob off     → UPDATE 1\nA  COMMIT           B  COMMIT\nfinal: alice off, bob off   (rule broken)",
      my: "rule: at least one doctor on call\nA  BEGIN            B  BEGIN\nA  SELECT count(*) ... WHERE on_call   → 2\nB  SELECT count(*) ... WHERE on_call   → 2\nA  UPDATE ... alice off   → 1 row\nB  UPDATE ... bob off     → 1 row\nA  COMMIT           B  COMMIT\nfinal: alice off, bob off   (rule broken)",
      why: "Write skew: each transaction checks the rule, then changes a different row. Neither default level prevents it, and the snapshot difference doesn't matter because the rows don't overlap. Fixes: lock what you read (SELECT ... FOR UPDATE on the doctors), a constraint the database can check, or Serializable with retries (next scenario)." },
    { n: "Two doctors go off call at Serializable", pl: "PostgreSQL, Serializable (SSI)", ml: "MySQL, Serializable (locks)",
      pg: "A  BEGIN ISOLATION LEVEL SERIALIZABLE   (B too)\nA  SELECT count(*) ... WHERE on_call   → 2\nB  SELECT count(*) ... WHERE on_call   → 2\nA  UPDATE ... alice off   → UPDATE 1\nB  UPDATE ... bob off     → UPDATE 1\nA  COMMIT   → COMMIT\nB  COMMIT   → ERROR: could not serialize access due to\n              read/write dependencies among transactions\nfinal: alice off, bob on call",
      my: "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE (A, B)\nA  BEGIN            B  BEGIN\nA  SELECT count(*) ... WHERE on_call   → 2\nB  SELECT count(*) ... WHERE on_call   → 2\nA  UPDATE ... alice off   … waiting\nB  UPDATE ... bob off\n   → ERROR 1213: Deadlock found when trying to get lock\nA  (unblocked) → 1 row\nA  COMMIT\nfinal: alice off, bob on call",
      why: "Both protect the rule, differently. PostgreSQL's SSI let every statement run without blocking and failed B at commit when it saw the read/write cycle. MySQL's Serializable made each plain SELECT take shared locks, so A's UPDATE waited for B's lock and B's UPDATE closed a deadlock. Either way the application needs a retry loop; in MySQL it also sees waits." } ];
  let txS = 0;
  function renderTx() {
    const r = TX[txS];
    $("#txPgL").textContent = r.pl; $("#txMyL").textContent = r.ml;
    $("#txPg").textContent = r.pg; $("#txMy").textContent = r.my;
    $("#txWhy").textContent = r.why;
  }

  /* ---------------------------------------------------------------- ft: feature check */
  const FT = [
    { n: "Roll back a migration (CREATE TABLE in a transaction)", pt: ["y", "transactional"], mt: ["n", "implicit commit"],
      pg: "BEGIN\nCREATE TABLE t1 (id int PRIMARY KEY)\nINSERT INTO t1 VALUES (1)\nROLLBACK\nSELECT count(*) FROM t1\n→ ERROR: relation \"t1\" does not exist",
      my: "BEGIN\nCREATE TABLE t1 (id int PRIMARY KEY)\nINSERT INTO t1 VALUES (1)\nROLLBACK\nSELECT count(*) FROM t1\n→ 1",
      why: "In MySQL every DDL statement commits the open transaction and itself. The INSERT then ran in autocommit mode, so the ROLLBACK had nothing to undo. A migration that fails halfway in MySQL leaves the first half applied; in PostgreSQL it can be wrapped in one transaction (mind the locks it holds until commit, lesson IV.5)." },
    { n: "INSERT, then ALTER TABLE, then ROLLBACK", pt: ["y", "all undone"], mt: ["n", "insert kept"],
      pg: "CREATE TABLE t2 (id int PRIMARY KEY)\nBEGIN\nINSERT INTO t2 VALUES (1)\nALTER TABLE t2 ADD COLUMN note varchar(20)\nROLLBACK\nSELECT count(*) FROM t2\n→ 0   (and no note column)",
      my: "CREATE TABLE t2 (id int PRIMARY KEY)\nBEGIN\nINSERT INTO t2 VALUES (1)\nALTER TABLE t2 ADD COLUMN note varchar(20)\nROLLBACK\nSELECT count(*) FROM t2\n→ 1   (and the note column exists)",
      why: "The implicit commit also commits what ran before the DDL. A data fix followed by a schema change in one \"transaction\" is two separate commits in MySQL." },
    { n: "Partial index (only pending jobs)", pt: ["y", "supported"], mt: ["n", "syntax error"],
      pg: "CREATE INDEX jobs_pending ON jobs (id) WHERE status = 0\n→ CREATE INDEX",
      my: "CREATE INDEX jobs_pending ON jobs (id) WHERE status = 0\n→ ERROR 1064: You have an error in your SQL syntax;\n  ... near 'WHERE status = 0'",
      why: "A partial index covers only the rows that match its predicate: small and cheap to maintain for \"the 0.1% of jobs still pending\" (lesson II.2). In MySQL the usual workaround is a separate table for the hot subset, or a generated column that is NULL for the rows you don't want indexed." },
    { n: "INSERT ... RETURNING", pt: ["y", "supported"], mt: ["n", "syntax error"],
      pg: "INSERT INTO r VALUES (1, 10) RETURNING id, n\n→ (1, 10)",
      my: "INSERT INTO r VALUES (1, 10) RETURNING id, n\n→ ERROR 1064: You have an error in your SQL syntax;\n  ... near 'RETURNING id, n'",
      why: "RETURNING gives back generated ids, defaults and the rows an UPDATE or DELETE changed, in the same round trip. MySQL returns only LAST_INSERT_ID() (the first auto-increment value of the statement); anything else is a second query." },
    { n: "Upsert", pt: ["y", "ON CONFLICT"], mt: ["y", "ON DUPLICATE KEY"],
      pg: "INSERT INTO up VALUES (1, 1)\nINSERT INTO up VALUES (1, 5)\n  ON CONFLICT (k) DO UPDATE SET n = up.n + EXCLUDED.n\n→ INSERT 0 1   (one row affected)\nSELECT * FROM up   → (1, 6)",
      my: "INSERT INTO up VALUES (1, 1)\nINSERT INTO up VALUES (1, 5) AS new\n  ON DUPLICATE KEY UPDATE n = up.n + new.n\n→ 2 rows affected\nSELECT * FROM up   → (1, 6)",
      why: "Both upsert atomically. Differences that bite in a migration: MySQL reports 2 affected rows when the row was updated (1 for an insert, 0 if nothing changed); ON DUPLICATE KEY fires on any unique key, while ON CONFLICT names the one it handles; the older VALUES(n) form still works in MySQL 8.4 but is deprecated." },
    { n: "No overlapping bookings (exclusion constraint)", pt: ["y", "EXCLUDE"], mt: ["n", "not available"],
      pg: "CREATE EXTENSION btree_gist\nCREATE TABLE room_booking (room int, during tsrange,\n  EXCLUDE USING gist (room WITH =, during WITH &&))\nINSERT ... (1, '[10:00, 11:00)')   → INSERT 0 1\nINSERT ... (1, '[10:30, 11:30)')\n→ ERROR: conflicting key value violates exclusion\n  constraint \"room_booking_room_during_excl\"",
      my: "No range types and no exclusion constraints.\nThe usual design: lock the room row\n(SELECT ... FOR UPDATE), check for overlaps,\nthen insert, all in one transaction.",
      why: "An exclusion constraint makes the database refuse the second booking, whatever the application does, under any concurrency. In MySQL the rule lives in application code and depends on correct locking (lesson III.5)." },
    { n: "Materialized view", pt: ["y", "supported"], mt: ["n", "syntax error"],
      pg: "CREATE MATERIALIZED VIEW mv AS SELECT count(*) FROM mv_src\n→ SELECT 1\nREFRESH MATERIALIZED VIEW CONCURRENTLY ...   (with a unique index)",
      my: "CREATE MATERIALIZED VIEW mv AS SELECT count(*) FROM mv_src\n→ ERROR 1064: You have an error in your SQL syntax;\n  ... near 'MATERIALIZED VIEW mv AS ...'",
      why: "PostgreSQL stores the query's result and refreshes it on demand (not automatically). MySQL users build a summary table and refresh it with a scheduled event or triggers." },
    { n: "CHECK constraint", pt: ["y", "enforced"], mt: ["y", "enforced since 8.0.16"],
      pg: "CREATE TABLE ck (id int PRIMARY KEY, qty int CHECK (qty >= 0))\nINSERT INTO ck VALUES (1, -1)\n→ ERROR: new row for relation \"ck\" violates check\n  constraint \"ck_qty_check\"",
      my: "CREATE TABLE ck (id int PRIMARY KEY, qty int CHECK (qty >= 0))\nINSERT INTO ck VALUES (1, -1)\n→ ERROR 3819: Check constraint 'ck_chk_1' is violated.",
      why: "Equal today. Before 8.0.16 MySQL parsed CHECK and silently ignored it, which is why older MySQL schemas rely on application checks and why some interview answers still claim MySQL has no CHECK." },
    { n: "Unique email: ann@ vs Ann@", pt: ["y", "both stored"], mt: ["n", "duplicate"],
      pg: "CREATE TABLE users (id int PRIMARY KEY, email varchar(100) UNIQUE)\nINSERT ... (1, 'ann@example.com')   → INSERT 0 1\nINSERT ... (2, 'Ann@Example.com')   → INSERT 0 1\nSELECT count(*) ... WHERE email = 'ANN@EXAMPLE.COM'\n→ 0",
      my: "CREATE TABLE users (id int PRIMARY KEY, email varchar(100) UNIQUE)\nINSERT ... (1, 'ann@example.com')   → 1 row\nINSERT ... (2, 'Ann@Example.com')\n→ ERROR 1062: Duplicate entry 'Ann@Example.com'\n  for key 'users.email'\nSELECT count(*) ... WHERE email = 'ANN@EXAMPLE.COM'\n→ 1",
      why: "Not a feature gap but a default: MySQL 8's utf8mb4_0900_ai_ci collation compares without case or accents, PostgreSQL's default collation is case-sensitive. MySQL's behaviour is often what you want for emails; in PostgreSQL you get it with citext, a nondeterministic ICU collation or a unique index on lower(email). Moving data between the engines without noticing this produces duplicates or duplicate-key errors." },
    { n: "Extensions available in the stock image", pt: ["y", "46 in postgres:18.7"], mt: ["n", "plugins, components"],
      pg: "SELECT count(*) FROM pg_available_extensions\n→ 46\namong them: btree_gist citext hstore pg_stat_statements\n            pg_trgm pgcrypto postgres_fdw\nnot in the image (installed separately):\n  postgis, vector (pgvector), timescaledb, citus",
      my: "SELECT @@sql_mode\n→ ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,\n  NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,\n  NO_ENGINE_SUBSTITUTION\nSELECT @@collation_server, @@transaction_isolation,\n       @@binlog_format, @@log_bin\n→ utf8mb4_0900_ai_ci, REPEATABLE-READ, ROW, 1",
      why: "PostgreSQL extensions can add data types, operators, index methods and background workers, which is how PostGIS, pgvector and Citus exist. MySQL extends through storage engines, plugins and components, with nothing comparable for new types or index methods. The MySQL side shows the defaults this lesson keeps meeting: strict SQL mode, a case-insensitive collation, Repeatable Read, and row-based binary logging switched on." } ];
  let ftS = 0;
  const tagLab = { y: "vs-y", n: "vs-n" };
  function renderFt() {
    const r = FT[ftS];
    $("#ftPgT").className = "vs-tag " + tagLab[r.pt[0]]; $("#ftPgT").textContent = r.pt[1];
    $("#ftMyT").className = "vs-tag " + tagLab[r.mt[0]]; $("#ftMyT").textContent = r.mt[1];
    $("#ftPg").textContent = r.pg; $("#ftMy").textContent = r.my;
    $("#ftWhy").textContent = r.why;
  }

  /* ---------------------------------------------------------------- js: JSON queries and their indexes */
  // rows: [label, sub, ms, cls]
  const JS = [
    { pq: "WHERE doc @> '{\"tags\": [\"t42\"]}'", mq: "WHERE 't42' MEMBER OF (doc->'$.tags')",
      pg: [["GIN on the whole document", "Bitmap Index Scan on products_j_doc, 200 rows", 0.252, "good"]],
      my: [["multi-valued index on $.tags", "Index lookup using products_j_tags, 200 rows", 0.634, "good"]],
      why: "Both engines index array elements. PostgreSQL's GIN index wasn't built for tags in particular: it indexes every key and value path in every document. MySQL's multi-valued index was declared for the $.tags path and is used by MEMBER OF, JSON_CONTAINS and JSON_OVERLAPS on that path only." },
    { pq: "WHERE doc @> '{\"brand\": \"b42\", \"color\": \"blue\"}'", mq: "WHERE doc->>'$.brand' = 'b42'\n  AND doc->>'$.color' = 'blue'",
      pg: [["GIN on the whole document", "the same index, 400 rows", 0.563, "good"]],
      my: [["no index on brand", "Table scan on products_j, 200,000 rows read", 74.9, "bad"],
           ["generated column brand + index", "Index lookup using products_j_brand, then filter on color", 0.728, "good"],
           ["JSON_CONTAINS(doc, '{...}') instead", "Table scan, even with the brand index", 99.3, "bad"]],
      why: "The same GIN index answers containment on any combination of keys. MySQL needs a generated column (here VIRTUAL, so it costs no storage) with its own index for each scalar path it filters on, and the query has to use an expression the optimizer can match to that column: JSON_CONTAINS on the whole document still scanned 200,000 rows." },
    { pq: "WHERE doc->>'brand' = 'b42'", mq: "WHERE doc->>'$.brand' = 'b42'",
      pg: [["GIN on the whole document only", "Seq Scan, 2,667 pages: GIN doesn't serve ->> equality", 18.7, "bad"],
           ["plus an index on (doc->>'brand')", "Bitmap Index Scan on products_j_brand, 400 rows", 0.543, "good"]],
      my: [["no index on brand", "Table scan on products_j", 70.2, "bad"],
           ["generated column brand + index", "Index lookup using products_j_brand, 400 rows", 0.877, "good"]],
      why: "A GIN jsonb_path_ops index supports the containment operators, not equality on an extracted value. Written with ->>, PostgreSQL needs an expression index exactly like MySQL needs a generated column. So the real difference is that PostgreSQL can cover unknown keys with one index if the queries use @>; for a few known hot keys, both engines use one ordinary index per key." } ];
  let jsQ = 0;
  function jsRows(rows) {
    const max = 100;
    return rows.map(r => '<div class="ap-row vs-' + r[3] + 'row"><span class="ap-name"><b>' + esc(r[0]) + '</b><span class="ap-sub">' + esc(r[1]) + '</span></span><span class="ap-bar"><i style="width:' + Math.max(1, r[2] / max * 100).toFixed(1) + '%"></i></span><span class="ap-num">' + (r[2] < 10 ? r[2].toFixed(2) : r[2].toFixed(1)) + " ms</span></div>").join("");
  }
  function renderJs() {
    const r = JS[jsQ];
    $("#jsPgQ").textContent = "SELECT id FROM products_j\n" + r.pq; $("#jsMyQ").textContent = "SELECT id FROM products_j\n" + r.mq;
    $("#jsPg").innerHTML = jsRows(r.pg); $("#jsMy").innerHTML = jsRows(r.my);
    $("#jsWhy").textContent = r.why;
  }

  /* ---------------------------------------------------------------- pk: pick for this workload */
  // side: pg | my; w: weight; must: a hard requirement
  const PK = [
    { id: "ext", side: "pg", w: 3, must: true, t: "Needs PostGIS, pgvector, TimescaleDB or another PostgreSQL extension", e: "Extensions add types, operators and index methods; MySQL has no equivalent (its spatial indexes cover basic GIS only). A hard requirement unless that job can move to another system." },
    { id: "json", side: "pg", w: 1, t: "JSON documents filtered by keys not known in advance", e: "One GIN index answered any key combination in 0.25 to 0.56 ms; MySQL needs a generated column and index per path, and scanned 200,000 rows (75 ms) without one." },
    { id: "cons", side: "pg", w: 1, t: "Rules like \"no overlapping ranges\", partial unique keys or deferrable constraints", e: "EXCLUDE refused the overlapping booking in the database; MySQL has no range types, exclusion constraints or partial indexes, so the rule lives in locking code." },
    { id: "ddl", side: "pg", w: 1, t: "Migrations must be all-or-nothing", e: "PostgreSQL rolled back CREATE TABLE and ALTER TABLE with the transaction; MySQL committed them, and the rows before them, implicitly." },
    { id: "rep", side: "pg", w: 1, t: "Heavy reporting queries on the primary database (big joins and aggregates)", e: "PostgreSQL runs parallel query and has hash, merge and nested-loop joins with richer index types; MySQL executes a query on one thread. (A separate analytics store is often the better answer for both.)" },
    { id: "ser", side: "pg", w: 1, t: "Needs Serializable transactions under contention", e: "PostgreSQL's SSI ran both transactions without blocking and failed one at commit; MySQL's lock-based Serializable produced a wait and a deadlock." },
    { id: "upidx", side: "my", w: 2, t: "Frequent updates to indexed columns on tables with several indexes", e: "Non-HOT updates insert into every index: 402,791 B-tree inserts and 32.2 MB of WAL records for 100,000 status changes, against 14.4 MB of InnoDB redo plus 7.1 MB of binlog touching one index." },
    { id: "upcol", side: "my", w: 1, t: "Frequent updates to non-indexed columns (counters, timestamps)", e: "At the default fillfactor PostgreSQL wrote 41.1 MB of WAL records for 100,000 updates; fillfactor 90 made them HOT (6.8 MB), close to InnoDB's 9.5 MB redo + 7.1 MB binlog. A lean, not a verdict: tuning closes it." },
    { id: "tenant", side: "my", w: 1, t: "Most reads are \"this tenant's (or customer's) recent rows\"", e: "A clustered primary key (customer_id, id) served 200 rows from about 20 page reads, against 203 heap pages in PostgreSQL. PostgreSQL's answers: covering indexes, partitioning by tenant." },
    { id: "shard", side: "my", w: 1, t: "Expects to shard horizontally and wants the most proven layer", e: "Vitess runs large MySQL fleets (resharding, routing, online schema change); Citus does the same job for PostgreSQL (lesson IV.4)." },
    { id: "conn", side: "my", w: 1, t: "Thousands of client connections and no room for a pooler", e: "MySQL serves each connection with a thread; PostgreSQL forks a process with its own memory and needs PgBouncer above a few hundred (lesson IV.2)." },
    { id: "repl", side: "my", w: 1, t: "Replicas that differ from the primary, or upgrades through newer-version replicas", e: "MySQL replicas replay row events into their own InnoDB: extra indexes, filtered tables, newer versions. PostgreSQL standbys are physical copies of the same major version; logical replication covers some of this per table." },
    { id: "longrep", side: "my", w: 1, t: "Long-running reads on replicas next to heavy writes", e: "PostgreSQL standbys cancel queries that conflict with replay after 30 s by default, or hold back vacuum on the primary with hot_standby_feedback; MySQL replicas just lag." },
    { id: "teampg", side: "pg", w: 2, t: "The team already runs PostgreSQL in production", e: "Operating experience (upgrades, failovers, vacuum tuning, incident playbooks) is worth more than most differences above." },
    { id: "teammy", side: "my", w: 2, t: "The team already runs MySQL in production", e: "Operating experience (upgrades, failovers, replication, online schema change tooling) is worth more than most differences above." } ];
  const PK_PRE = [
    { n: "Blank: tick your own traits", on: [] },
    { n: "Multi-tenant SaaS with flexible per-tenant settings", on: ["json", "tenant", "ddl"] },
    { n: "Marketplace with search by location", on: ["ext", "json", "rep"] },
    { n: "High-write status and counter tables", on: ["upidx", "upcol"] },
    { n: "Existing MySQL shop growing past 50 TB", on: ["teammy", "shard", "repl"] } ];
  let pkP = 1; const pkOn = new Set(PK_PRE[1].on);
  function renderPk() {
    $("#pkC").innerHTML = PK.map(t => '<label class="check vs-trait vs-' + t.side + 'side"><input type="checkbox" data-id="' + t.id + '"' + (pkOn.has(t.id) ? " checked" : "") + "> " + esc(t.t) + ' <span class="vs-side">' + (t.side === "pg" ? "PostgreSQL" : "MySQL") + " +" + t.w + (t.must ? ", requirement" : "") + "</span></label>").join("");
    const on = PK.filter(t => pkOn.has(t.id));
    const pg = on.filter(t => t.side === "pg").reduce((a, t) => a + t.w, 0), my = on.filter(t => t.side === "my").reduce((a, t) => a + t.w, 0);
    const mustPg = on.some(t => t.must && t.side === "pg"), mustMy = on.some(t => t.must && t.side === "my");
    let lean, cls, why;
    if (!on.length) { lean = "nothing ticked"; cls = ""; why = "Tick the traits that describe the workload. Each one shows the fact from this lesson that it rests on."; }
    else if (mustPg && !mustMy) { lean = "PostgreSQL"; cls = "vs-pgk"; why = "A hard requirement decides before the weights do: the extension has no MySQL equivalent. The MySQL-leaning traits become costs to engineer around (fillfactor, partitioning, PgBouncer), not reasons to switch."; }
    else if (pg === my) { lean = "either"; cls = ""; why = "A tie: either engine is defensible. Say so in the interview, name the one or two traits that would tip it, and let the team's experience decide."; }
    else if (pg > my) { lean = pg - my === 1 ? "PostgreSQL, narrowly" : "PostgreSQL"; cls = "vs-pgk"; why = (pg - my === 1 ? "A narrow lean, so either engine is defensible. " : "") + "The ticked traits lean on features and behaviour PostgreSQL has and MySQL lacks or does with more effort."; }
    else { lean = my - pg === 1 ? "MySQL, narrowly" : "MySQL"; cls = "vs-myk"; why = (my - pg === 1 ? "A narrow lean, so either engine is defensible. " : "") + "The ticked traits lean on InnoDB's storage and replication model or the MySQL ecosystem."; }
    const side = lean.startsWith("PostgreSQL") ? "pg" : lean.startsWith("MySQL") ? "my" : "x";
    const flip = PK.filter(t => !pkOn.has(t.id) && t.side !== side && !t.id.startsWith("team")).sort((a, b) => b.w - a.w)[0];
    if (mustPg && !mustMy) why += " What would change it: moving the extension's job to another system (a search engine, a vector store), which turns the requirement back into a preference.";
    else if (on.length && flip && side !== "x") why += " What would change it: \"" + flip.t + "\".";
    $("#pkK").innerHTML = kpi("PostgreSQL", String(pg), "points from ticked traits", "") + kpi("MySQL", String(my), "points from ticked traits", "") + kpi("Lean", lean, mustPg ? "a requirement decided it" : "weights are judgement, not data", cls);
    $("#pkR").innerHTML = on.map(t => '<div class="ap-row vs-' + t.side + 'row vs-pkrow"><span class="ap-name"><b>' + esc(t.t) + '</b><span class="ap-sub">' + esc(t.e) + '</span></span><span class="ap-num">' + (t.side === "pg" ? "PostgreSQL" : "MySQL") + " +" + t.w + "</span></div>").join("");
    $("#pkWhy").textContent = why;
  }

  /* ---------------------------------------------------------------- cards, quiz, interview answers, wrong answers */
  const CARDS = [
    ["How does PostgreSQL store a table?", "As a heap: rows in pages in no particular order. Every index, the primary key included, is a separate B-tree whose entries hold the row's physical address (ctid)."],
    ["How does InnoDB store a table?", "Inside the primary key B-tree (the clustered index): leaf pages hold whole rows sorted by primary key. Secondary index entries hold the indexed columns plus the primary key value."],
    ["What does an InnoDB secondary index lookup cost?", "A search of the secondary index, then a search of the clustered index for each row by its primary key. SELECT * for 20 rows: 11 page reads became 110 in our run."],
    ["Why is SELECT id WHERE customer_id = ? covering in InnoDB but not in PostgreSQL?", "InnoDB secondary entries carry the primary key; PostgreSQL entries carry an address, so it visits the heap (23 buffers for 20 rows) unless the index has INCLUDE (id) and the visibility map is current."],
    ["What does a composite InnoDB primary key (tenant_id, id) buy and cost?", "A tenant's rows stored together (200 rows in about 20 page reads vs 203 heap pages in PostgreSQL); random inserts and page splits (19.2 s vs 6.1 s, 178 MB vs 110 MB) and wider secondary indexes."],
    ["Where do old row versions go in each engine?", "PostgreSQL: new version in the heap, old one stays until VACUUM. InnoDB: update in place, old values in the undo log until purge."],
    ["What is a HOT update?", "A PostgreSQL update where no indexed column changes and the new version fits on the same page: no new index entries. Fillfactor below 100 leaves room for it."],
    ["What did 100,000 non-indexed updates write?", "PostgreSQL, fillfactor 100: 41.1 MB of WAL records (402,404 index inserts). Fillfactor 90: 6.8 MB, all HOT. InnoDB: 9.5 MB redo + 7.1 MB binlog."],
    ["Why does updating one indexed column write all indexes in PostgreSQL?", "The new version has a new address, so every index needs an entry pointing at it, not only the index on the changed column. InnoDB changes only the affected index."],
    ["Default isolation in each?", "PostgreSQL: Read Committed (fresh snapshot per statement). MySQL: Repeatable Read (snapshot reads, current-row locking reads and writes, gap locks)."],
    ["What surprises people about MySQL's Repeatable Read?", "Plain SELECTs read the snapshot, but UPDATE, DELETE and locking reads use the latest row: a transaction read 10, updated -1 and then read 6."],
    ["What is a gap lock?", "An InnoDB lock on the space between index records, taken by locking reads and writes at Repeatable Read, so others can't insert there. Room 28 waited although the query asked for 15 to 25."],
    ["Serializable in each engine?", "PostgreSQL: SSI, no extra blocking, one transaction fails with 40001 at a dangerous cycle. MySQL: plain reads take shared locks, conflicts appear as waits and deadlocks."],
    ["PostgreSQL vs MySQL replication in one line each?", "PostgreSQL streams the physical WAL to a read-only copy of the same major version (plus logical replication per table). MySQL ships a logical binary log of row events to replicas that can differ and be newer."],
    ["What does DDL do inside a transaction in MySQL?", "It commits implicitly, including the statements before it. A single DDL statement is atomic since 8.0, a sequence isn't. PostgreSQL's DDL is transactional."],
    ["Which features does PostgreSQL have that MySQL lacks?", "Extensions (PostGIS, pgvector), arrays, range types, EXCLUDE constraints, partial indexes, deferrable constraints, materialized views, RETURNING, transactional DDL."],
    ["Why does a unique email behave differently?", "MySQL 8's default collation utf8mb4_0900_ai_ci ignores case and accents, so Ann@ duplicates ann@; PostgreSQL compares case-sensitively unless you use citext, an ICU collation or lower()."],
    ["How do you structure the comparison answer?", "Workload with numbers, the two or three differences that touch it with their mechanisms, the pick with the cost you accept, and what would change it."] ];
  const QS = [
    { id: "vs-q1", type: "single", diff: 2, stem: "<p>On the same table, <code>SELECT id FROM orders WHERE customer_id = 4242</code> took 11 page reads in MySQL and <code>SELECT *</code> with the same filter took 110. PostgreSQL took 23 for both. Why did MySQL's cost grow tenfold?</p>",
      options: [["The buffer pool was cold for the second query", "Wrong: both runs were warm, and PostgreSQL's numbers didn't change either."],
        ["MySQL doesn't use secondary indexes for SELECT *", "Wrong: the plan was \"Index lookup on orders using orders_customer\"."],
        ["Each of the 20 rows needs a second B-tree search in the clustered index by its primary key", "Correct. InnoDB secondary entries hold the primary key; the first query needed only that (covering), the second needs whole rows from the clustered index."],
        ["Gap locks on the customer_id range", "Wrong: a plain SELECT takes no locks in InnoDB; it reads a snapshot."]], correct: [2],
      explain: "<p>PostgreSQL visits the heap for every row either way, so its cost is the same; InnoDB pays only when it must leave the secondary index.</p>" },
    { id: "vs-q2", type: "single", diff: 2, stem: "<p>Which PostgreSQL update writes <b>no</b> new index entries?</p>",
      options: [["One that changes no indexed column and whose new version fits on the same heap page", "Correct. That is a HOT update: the indexes keep pointing at the old slot, which chains to the new version inside the page."],
        ["Any update of a non-indexed column", "Wrong: at the default fillfactor 100 our 100,000 updates of amount made 402,404 B-tree inserts, because full pages forced the new versions elsewhere."],
        ["Any update on a table with fillfactor 90", "Wrong: changing an indexed column (status) still inserted into all four indexes on the fillfactor 90 table."],
        ["An update inside a Repeatable Read transaction", "Wrong: the isolation level doesn't change how a new version is stored."]], correct: [0],
      explain: "<p>HOT needs both conditions. Lowering fillfactor makes the second one likely; only the schema and the update decide the first.</p>" },
    { id: "vs-q3", type: "single", diff: 2, stem: "<p>MySQL at its default level. Session A: <code>BEGIN; SELECT stock FROM products WHERE id = 1;</code> returns 10. Session B (autocommit) runs <code>UPDATE products SET stock = stock - 3 WHERE id = 1</code>. A then runs the same SELECT, <code>UPDATE products SET stock = stock - 1 WHERE id = 1</code>, and the SELECT again. What do A's two SELECTs return?</p>",
      options: [["7, then 6", "Wrong: that is PostgreSQL's Read Committed, where each statement sees the latest commit."],
        ["10, then an error 40001", "Wrong: that is PostgreSQL's Repeatable Read."],
        ["10, then 9", "Wrong: the UPDATE doesn't use the snapshot; it updates the latest committed row, which is 7."],
        ["10, then 6", "Correct. The plain read uses the snapshot (10); the UPDATE works on the latest row (7 → 6), and the transaction then sees its own change."]], correct: [3],
      explain: "<p>MySQL's Repeatable Read gives plain reads a snapshot and writes the current row. Both engines end at the right value here; they differ in what the transaction saw.</p>" },
    { id: "vs-q4", type: "single", diff: 2, stem: "<p>Which statement about replication is true?</p>",
      options: [["A PostgreSQL streaming standby can run a newer major version than the primary", "Wrong: physical replication needs the same major version; logical replication or pg_upgrade crosses versions."],
        ["A MySQL replica can have extra indexes and run a newer version than its source", "Correct. It replays row events into its own InnoDB, so its physical layout and version can differ."],
        ["MySQL replicas receive InnoDB's redo log", "Wrong: they receive the binary log, a separate logical log of row events."],
        ["PostgreSQL logical replication copies DDL changes automatically", "Wrong: DDL isn't replicated; schema changes are applied on the subscriber separately."]], correct: [1],
      explain: "<p>PostgreSQL ships page changes (WAL) to a physical copy; MySQL ships row events to a separate database.</p>" },
    { id: "vs-q5", type: "single", diff: 1, stem: "<p>In MySQL: <code>BEGIN; CREATE TABLE t1 (id int PRIMARY KEY); INSERT INTO t1 VALUES (1); ROLLBACK; SELECT count(*) FROM t1;</code> What happens?</p>",
      options: [["Error: table t1 doesn't exist", "Wrong: that is PostgreSQL, where DDL is transactional."],
        ["0: the table exists, the insert was rolled back", "Wrong: after the implicit commit the INSERT ran in autocommit mode and was committed at once."],
        ["1: the table and its row both remain", "Correct. CREATE TABLE committed implicitly, ending the transaction, and the INSERT committed on its own."],
        ["The ROLLBACK fails with an error", "Wrong: ROLLBACK succeeds; it just has nothing to undo."]], correct: [2],
      explain: "<p>Every DDL statement in MySQL commits implicitly. Migrations can't be all-or-nothing there.</p>" },
    { id: "vs-q6", type: "single", diff: 1, stem: "<p>A table has <code>email varchar(100) UNIQUE</code> and a row with <code>ann@example.com</code>. You insert <code>Ann@Example.com</code> on default settings. What happens?</p>",
      options: [["Both engines accept it", "Wrong: MySQL's default collation ignores case."],
        ["PostgreSQL accepts it; MySQL rejects it as a duplicate", "Correct. utf8mb4_0900_ai_ci compares case- and accent-insensitively; PostgreSQL's default comparison is case-sensitive."],
        ["PostgreSQL rejects it; MySQL accepts it", "Wrong: it is the other way round."],
        ["Both reject it", "Wrong: PostgreSQL needs citext, an ICU collation or a unique index on lower(email) for that."]], correct: [1],
      explain: "<p>Recorded: ERROR 1062 Duplicate entry in MySQL, INSERT 0 1 in PostgreSQL. Check collations before moving data between engines.</p>" },
    { id: "vs-q7", type: "single", diff: 3, stem: "<p>Rooms 10, 20 and 30 exist, with an index on <code>room</code>. In MySQL at Repeatable Read, session A runs <code>SELECT id FROM bookings WHERE room BETWEEN 15 AND 25 FOR UPDATE</code> and keeps the transaction open. Session B inserts room 28. What happens?</p>",
      options: [["B waits until A commits (or until the 50 s lock wait timeout)", "Correct. The next-key lock on the record for room 30 covers the gap from 20 to 30, so the insert of 28 waits although 28 is outside the range A asked for."],
        ["B's insert succeeds at once because 28 is outside the range", "Wrong: that is PostgreSQL, which locks only the rows returned. Room 35 did succeed at once in MySQL."],
        ["B gets a deadlock error at once", "Wrong: nothing waits for B, so there is no cycle; B simply waits."],
        ["A's transaction is aborted", "Wrong: A holds the lock; B is the one that waits."]], correct: [0],
      explain: "<p>Gap locks prevent phantoms under locking reads at the cost of blocking inserts near the range. READ COMMITTED disables them for searches.</p>" },
    { id: "vs-q8", type: "single", diff: 2, stem: "<p>100,000 updates of a non-indexed column wrote 41.1 MB of WAL records in PostgreSQL at the default fillfactor. What changed when the table was rebuilt with fillfactor 90?</p>",
      options: [["Nothing: fillfactor only affects inserts", "Wrong: it decides whether an update's new version can stay on its page."],
        ["The WAL grew, because the table had more pages", "Wrong: full-page images grew a little with the page count, but the records shrank to a sixth."],
        ["The updates became in-place updates like InnoDB's", "Wrong: PostgreSQL still writes a new version; HOT keeps it on the same page without index entries."],
        ["The updates became HOT: 6.8 MB of records and no index writes", "Correct. With 10% free per page, every new version fit on its page, so none of the four indexes needed a new entry."]], correct: [3],
      explain: "<p>InnoDB wrote 9.5 MB of redo and 7.1 MB of binlog for the same updates. Fillfactor closes most of the gap for non-indexed columns; nothing closes it for indexed ones.</p>" },
    { id: "vs-q9", type: "single", diff: 2, stem: "<p>You give an InnoDB table the primary key <code>(customer_id, id)</code> so that a customer's rows are stored together. Rows arrive in time order, interleaving all customers. What is the main cost?</p>",
      options: [["Lookups by customer become slower", "Wrong: they become faster (about 20 page reads for 200 rows instead of 203 heap pages in PostgreSQL)."],
        ["Inserts land in random places in the clustered index, splitting pages", "Correct. Loading 2 million rows took 19.2 s instead of 6.1 s, and the table came out 178 MB instead of 110 MB."],
        ["Secondary indexes can no longer be used", "Wrong: they work; they just carry the wider primary key in every entry."],
        ["The table can't have an auto-increment id", "Wrong: id can still be auto-increment as the second column of the key."]], correct: [1],
      explain: "<p>Clustering is a trade between read locality and insert locality. PostgreSQL's heap was 146 MB either way; only its primary key index paid.</p>" },
    { id: "vs-q10", type: "single", diff: 3, stem: "<p>A MySQL table has a JSON column <code>doc</code> and only a multi-valued index on <code>(CAST(doc-&gt;'$.tags' AS CHAR(20) ARRAY))</code>. Which query can use an index?</p>",
      options: [["<code>WHERE JSON_CONTAINS(doc, '{\"brand\": \"b42\"}')</code>", "Wrong: the index covers only the $.tags path; this scanned the table (99 ms)."],
        ["<code>WHERE doc-&gt;&gt;'$.brand' = 'b42'</code>", "Wrong: there is no index on brand; it needs a generated column with an index (then 0.9 ms)."],
        ["<code>WHERE 't42' MEMBER OF (doc-&gt;'$.tags')</code>", "Correct. MEMBER OF, JSON_CONTAINS and JSON_OVERLAPS on the indexed path use the multi-valued index (0.63 ms)."],
        ["<code>WHERE doc-&gt;&gt;'$.color' = 'blue'</code>", "Wrong: color isn't indexed either."]], correct: [2],
      explain: "<p>MySQL indexes JSON one path at a time. PostgreSQL's GIN index on the whole document serves containment on any path, but not ->> equality.</p>" } ];
  const OES = [
    { id: "vs-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "Postgres or MySQL for this service, and why? (The interviewer describes a multi-tenant SaaS: 2,000 writes a second, reads mostly a tenant's recent rows, per-tenant JSON settings, 2 TB in three years.)",
      model: "<p><b>Middle:</b> Either would work at this size. I'd pick PostgreSQL for the JSON settings (jsonb with a GIN index) and its features, and run it with a connection pooler and monitored autovacuum. MySQL would also be fine if the team knows it better.</p><p><b>Senior:</b> Start from the access paths. \"A tenant's recent rows\" favours InnoDB's clustered primary key (tenant_id, id): the rows sit together, so a page of 20 is a few leaf reads; in PostgreSQL the same rows are scattered over the heap, which I'd fix with a covering index or partitioning by tenant or time. Flexible settings queried by arbitrary keys favour PostgreSQL: one GIN index serves any key with @>, while MySQL needs a generated column and index per key. 2,000 writes a second is modest for both; what matters is whether the updates touch indexed columns (non-HOT updates write every index in PostgreSQL). So: PostgreSQL, with fillfactor on the hot tables, PgBouncer, autovacuum tuned per table, and partitioning by time for retention. I'd switch to MySQL if the team already runs MySQL at scale, if we know we'll shard with Vitess, or if the settings turn out to have a few fixed keys. Either way: READ COMMITTED semantics in code, idempotent writes, explicit locking for invariants.</p>",
      must: ["Start from the workload, not the engines", "Two or three differences tied to access paths", "State what would change the choice"], nice: ["Admit either engine works for most services"], senior: ["Clustered PK for tenant locality vs covering index/partitioning; GIN vs per-path indexes; HOT and fillfactor; team experience"],
      flags: ["\"Postgres is just better\" or \"MySQL is faster\" without a mechanism", "Listing every feature instead of the ones that matter"], follow: ["What if settings had only five fixed keys?", "What changes at 50,000 writes a second?"] },
    { id: "vs-oe2", code: "W", label: "Why / mechanism", diff: 1, prompt: "How do PostgreSQL and InnoDB store a table, and what does the difference change for queries?",
      model: "<p><b>Middle:</b> PostgreSQL stores rows in a heap and every index, including the primary key, points to a row's physical location. InnoDB stores rows inside the primary key's B-tree (clustered index), and secondary indexes store the primary key. So in InnoDB a primary key lookup ends at the row, while a secondary index lookup needs a second lookup by primary key.</p><p><b>Senior:</b> Consequences: InnoDB secondary indexes are covering for (indexed columns, primary key), so SELECT id WHERE customer_id = ? never leaves the index (11 page reads vs 23 buffers in PostgreSQL), but SELECT * pays a clustered-index search per row (110 vs 23). The primary key decides physical order: (tenant_id, id) clusters a tenant's rows (about 20 page reads for 200 rows vs 203 heap pages), at the cost of random inserts and page splits (19.2 s vs 6.1 s to load, 178 vs 110 MB) and wider secondary indexes; random UUIDs hurt InnoDB more for the same reason. PostgreSQL doesn't maintain order (CLUSTER is a one-time rewrite) and gets locality from index-only scans with INCLUDE, BRIN on naturally ordered data, or partitioning. Updates differ too: a new heap version means new index entries unless the update is HOT.</p>",
      must: ["Heap + indexes with addresses vs clustered PK", "Secondary index holds PK in InnoDB → double lookup"], nice: ["Covering effect of the PK in secondary indexes"], senior: ["PK choice for locality vs insert cost; random keys; how PostgreSQL gets locality"],
      flags: ["\"Both use B-trees, so they're the same\"", "\"PostgreSQL has no clustered indexes so it's slower\" with no nuance"], follow: ["How would you get the tenant locality in PostgreSQL?", "Why is a UUIDv4 primary key worse in InnoDB?"] },
    { id: "vs-oe3", code: "C", label: "Comparison", diff: 2, prompt: "Uber said PostgreSQL had write amplification and switched to MySQL. Is that still a reason today?",
      model: "<p><b>Middle:</b> PostgreSQL writes a new row version for every update, and if the update isn't HOT, every index gets a new entry. InnoDB updates in place and touches only the indexes whose columns changed. So update-heavy tables with many indexes write more in PostgreSQL, and since the WAL is also the replication stream, replicas receive it too.</p><p><b>Senior:</b> Measured on 100,000 updates with four indexes: a non-indexed column at the default fillfactor wrote 41.1 MB of WAL records (402,404 index inserts) vs 9.5 MB of InnoDB redo plus 7.1 MB of binlog; with fillfactor 90 every update was HOT and wrote 6.8 MB. An indexed column ruled out HOT: 32.2 MB and inserts into all four indexes vs 14.4 MB of redo touching one. So it's still true for indexed-column updates and for full pages; fillfactor, dropping unused indexes (each blocks HOT on its columns), B-tree deduplication (13) and bottom-up deletion (14) shrink it. Full-page images add to the WAL after each checkpoint (InnoDB's doublewrite does the same job outside the log). Uber's other points (physical replication across versions, replica MVCC conflicts, process-per-connection) also have answers now (logical replication, hot_standby_feedback with its bloat cost, PgBouncer), but they are real trade-offs. Verdict: a reason for workloads dominated by updates to indexed columns, not a general one.</p>",
      must: ["New version + index entries unless HOT", "InnoDB in place, only changed indexes"], nice: ["WAL is also the replication stream"], senior: ["Numbers, fillfactor/HOT conditions, indexed columns, FPI vs doublewrite, which of Uber's points still hold"],
      flags: ["\"PostgreSQL can't handle writes\"", "Ignoring HOT and fillfactor entirely"], follow: ["How would you find which tables suffer from it?", "What does n_tup_hot_upd tell you?"] },
    { id: "vs-oe4", code: "C", label: "Comparison", diff: 2, prompt: "Same application code on both engines: what behaves differently at the default isolation levels?",
      model: "<p><b>Middle:</b> PostgreSQL defaults to Read Committed: every statement sees the latest committed data. MySQL defaults to Repeatable Read: the transaction's plain reads see a snapshot from its first read. MySQL also takes gap locks on ranges it scans with locking reads or writes.</p><p><b>Senior:</b> In MySQL, plain SELECTs read the snapshot but UPDATE, DELETE and FOR UPDATE read and lock the latest row, so a transaction read 10, subtracted 1 and then read 6 after another session sold 3. A SELECT ... FOR UPDATE on rooms 15 to 25 blocked an insert of room 28 because the next-key lock covered the gap to room 30; that is the usual source of MySQL deadlocks on check-then-insert, and why many teams switch MySQL to READ COMMITTED. Neither default prevents lost updates from application-side read-modify-write or write skew (two doctors off call). At Serializable, PostgreSQL's SSI runs without blocking and fails one transaction with 40001 at commit; MySQL's takes shared locks on plain reads and surfaced a deadlock. PostgreSQL's Repeatable Read fails a concurrent update with 40001 instead of updating the newer row. Code moving between engines needs retries for 40001 and 1213, atomic or conditional updates, and a review of range locking.</p>",
      must: ["RC vs RR defaults", "MySQL snapshot reads vs current-row writes"], nice: ["Gap locks"], senior: ["Recorded transcripts, write skew at both defaults, SSI vs lock-based Serializable, retry codes"],
      flags: ["\"Repeatable Read is the same in both\"", "\"Higher isolation means no bugs\""], follow: ["How would you prevent the doctors bug without Serializable?", "Why do MySQL shops switch to READ COMMITTED?"] },
    { id: "vs-oe5", code: "D", label: "Design / debugging", diff: 3, prompt: "Your team is moving a service from MySQL to PostgreSQL (or the reverse). What breaks that the test suite might not catch?",
      model: "<p><b>Middle:</b> SQL dialect differences (upsert syntax, RETURNING, AUTO_INCREMENT vs identity), data types and collations, and transaction behaviour because the default isolation levels differ. You'd also need a connection pooler for PostgreSQL.</p><p><b>Senior:</b> Silent behaviour changes: MySQL's utf8mb4_0900_ai_ci makes 'Ann@' equal 'ann@', so a unique index that passed in MySQL lets duplicates in after moving to PostgreSQL (and the reverse fails the import with 1062); fix with citext or a unique index on lower(). Upsert affected-row counts differ (MySQL reports 2 for an update). MySQL DDL commits implicitly, so migration tooling that assumed rollback leaves half-applied schemas; PostgreSQL holds DDL locks until commit, so long migration transactions block traffic. Isolation: snapshot reads vs per-statement reads change what reports see mid-transaction; gap-lock waits appear or disappear; new SQLSTATEs to retry (40001 vs 1213). Operations: PostgreSQL needs PgBouncer and autovacuum tuning for hot tables, MySQL needs purge and replica lag watched. Types: MySQL zero dates and unsigned integers, PostgreSQL arrays and jsonb, sequences vs AUTO_INCREMENT gaps after rollbacks. Plan: dual-write or replicate (CDC) into the new engine, compare row counts and checksums, shadow reads, run the load test with production-like concurrency, cut over per service.</p>",
      must: ["Collation/case sensitivity", "DDL transactional vs implicit commit", "Isolation default differences"], nice: ["Upsert/RETURNING/identity differences"], senior: ["Affected-row counts, retry codes, pooler and vacuum, CDC-based migration with verification"],
      flags: ["\"It's all SQL, just change the driver\"", "No verification plan"], follow: ["How would you verify data equality during the move?", "Which of these would a unit test never catch?"] } ];
  const WRONG = [
    ["PostgreSQL is more advanced, so it's always the better choice.", "Both run huge OLTP systems. The choice depends on whether the workload leans on a difference: clustered storage, update cost, extensions, replication model. Often it's close to a tie."],
    ["MySQL is faster.", "Faster at what? InnoDB served a tenant's 200 rows in about 20 page reads vs 203, but loaded those rows three times slower with that primary key, and SELECT * through a secondary index cost it 110 reads vs PostgreSQL's 23."],
    ["Uber switched to MySQL, so PostgreSQL doesn't scale for writes.", "Non-HOT updates do write every index (402,404 inserts here), but fillfactor 90 made non-indexed updates HOT and cut the WAL to 6.8 MB. It is a real cost for indexed-column updates, not a scaling wall."],
    ["Both default to the same isolation level.", "PostgreSQL: Read Committed. MySQL: Repeatable Read with snapshot reads, current-row writes and gap locks. A transaction read 10 and then 6 in MySQL; the same code read 7 and 6 in PostgreSQL."],
    ["Repeatable Read means the same thing in both engines.", "PostgreSQL's fails a concurrent update with 40001; MySQL's updates the newer row and keeps the snapshot for plain reads."],
    ["MySQL replicas are just like PostgreSQL standbys.", "A PostgreSQL standby is a physical copy of the same major version; a MySQL replica replays row events into its own InnoDB and can have extra indexes and a newer version."],
    ["MySQL doesn't support CHECK constraints or JSON indexes.", "CHECK is enforced since 8.0.16 (ERROR 3819 here), and multi-valued and generated-column indexes serve JSON paths (0.63 ms). What MySQL lacks is a single index for any key, partial indexes and EXCLUDE."],
    ["You can just move the data across; it's all SQL.", "Collations differ (MySQL rejected Ann@ as a duplicate of ann@), DDL in MySQL commits implicitly, upserts report different row counts, and locking behaviour changes."],
    ["The team's experience shouldn't matter in a technical choice.", "Running an engine through upgrades, failovers and incidents is a large part of its cost. It's a legitimate deciding factor once the workload's needs are stated." ] ];

  Course.lesson({
    id: "m04-l07",
    setup() {
      fillSelect($("#lkQ"), LK, r => r.n, lkQ, v => { lkQ = v; renderLk(); }); renderLk();
      segInit("wcU", wcU, v => { wcU = v; renderWc(); });
      const f = $("#wcF"); f.checked = wcF; f.addEventListener("change", () => { wcF = f.checked; renderWc(); }); renderWc();
      fillSelect($("#txS"), TX, r => r.n, txS, v => { txS = v; renderTx(); }); renderTx();
      fillSelect($("#ftS"), FT, r => r.n, ftS, v => { ftS = v; renderFt(); }); renderFt();
      segInit("jsQ", jsQ, v => { jsQ = v; renderJs(); }); renderJs();
      fillSelect($("#pkP"), PK_PRE, r => r.n, pkP, v => { pkP = v; pkOn.clear(); PK_PRE[v].on.forEach(id => pkOn.add(id)); renderPk(); });
      $("#pkC").addEventListener("change", e => {
        const id = e.target && e.target.dataset ? e.target.dataset.id : null; if (!id) return;
        if (e.target.checked) pkOn.add(id); else pkOn.delete(id);
        renderPk();
      });
      renderPk();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
