/* Lesson I.4 (m01-l04): SQL vs NoSQL, choosing on purpose.
 * Widgets: one order in four models (fm), transfer outcomes (tr), schema drift (sd), requirements chooser (ch).
 * fm counts come from the formulas next to each case. tr and sd show the behavior recorded in the lab on 2026-12-19
 * (PostgreSQL 18.7, MongoDB 8.0.40, Cassandra 5.0.9, Redis 8.12.2); cases not run in the lab say which documented rule they follow.
 * ch is a transparent rule set: every point it adds or removes is printed under the result. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function big(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(n % 1e9 ? 1 : 0) + " billion";
    if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + " million";
    return n.toLocaleString("en-US");
  }
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }

  /* ---------------------------------------------------------------- one order, four models (fm) */
  const MODELS = ["Relational", "Key-value", "Document", "Wide-column"];
  /* Each case: [verdict, records(N) or null, how, note]. verdict: ok | grow | extra | no */
  const FM = [
    { q: "Show order 1001 with its customer and lines", cases: (N) => [
      ["ok", 4, "SELECT … FROM orders JOIN customer JOIN order_line WHERE orders.id = 1001", "1 order + 1 customer + 2 lines, each found by a primary-key or foreign-key index probe."],
      ["ok", 1, "GET order:1001", "One key. The value holds everything the page shows, so the customer's name is a copy inside it."],
      ["ok", 1, "db.orders.findOne({ _id: 1001 })", "One document with the items embedded and the customer's name copied in."],
      ["extra", 1, "SELECT … FROM orders_by_id WHERE order_id = 1001", "orders_by_customer is keyed by customer, so order 1001 alone cannot be found. A second table orders_by_id, written with every order, answers it."]] },
    { q: "A customer's last 10 orders", cases: (N) => [
      ["ok", 10, "… WHERE customer_id = 17 ORDER BY placed_at DESC LIMIT 10", "An index on (customer_id, placed_at) returns exactly 10 rows."],
      ["extra", 11, "LRANGE customer:17:orders 0 9, then 10 × GET", "The store cannot search values, so you keep a list of order ids per customer yourself, and update it with every order."],
      ["ok", 10, "find({ \"customer.id\": 17 }).sort({ placed_at: -1 }).limit(10)", "An index on (customer.id, placed_at) returns exactly 10 documents."],
      ["ok", 10, "… WHERE customer_id = 17 LIMIT 10", "The table was designed for this: one partition, already sorted newest first."]] },
    { q: "Rename a customer", cases: (N) => [
      ["ok", 1, "UPDATE customer SET name = … WHERE id = 17", "The name is stored once; every order reads it through the join."],
      ["extra", 11, "SET customer:17, then read, change and write 10 order blobs", "The name is copied into each of the customer's 10 order values; nothing updates the copies for you, and no single step covers all 11 keys."],
      ["extra", 11, "updateOne(customer) + updateMany({ \"customer.id\": 17 })", "1 customer + 10 orders that embed the name. Each document changes atomically, the 11 together only inside a transaction."],
      ["ok", 1, "UPDATE customer SET name = … WHERE customer_id = 17", "orders_by_customer does not copy the name, so only the customer table changes."]] },
    { q: "Revenue per product, all time", cases: (N) => [
      ["grow", 2 * N, "SELECT sku, sum(qty * unit_price) FROM order_line GROUP BY sku", "Reads every order line: grows with the data, but it is one ordinary query (run it on a replica or a warehouse at scale)."],
      ["no", null, "—", "Values are opaque: there is no query. You would have to keep a running total per product, updated with every order, from the start."],
      ["grow", N, "aggregate([{ $unwind: \"$items\" }, { $group: … }])", "Reads every order document and unwinds its items: grows with the data, still an ordinary query."],
      ["extra", null, "UPDATE revenue_by_product SET total = total + … (counter table)", "orders_by_customer has no lines, and a scan would need ALLOW FILTERING. The Cassandra answer is a counter table updated with every order, or an export to an analytics system."]] },
    { q: "All orders with status \"new\"", cases: (N) => [
      ["grow", N / 5, "… WHERE status = 'new'  (partial index on new orders)", "Reads only the matches (a fifth of orders here). A partial index keeps the index small."],
      ["no", null, "—", "No query by anything inside a value; keep a set of new order ids yourself."],
      ["grow", N / 5, "find({ status: \"new\" }) with an index on status", "Reads only the matches."],
      ["no", N, "… WHERE status = 'new' ALLOW FILTERING", "Refused by default. With ALLOW FILTERING it reads every row: in the lab, 100,003 rows for 20,001 matches. A real fix is another table keyed by status and day."]] },
    { q: "Place an order and take the stock, all or nothing", cases: (N) => [
      ["ok", 5, "BEGIN; INSERT orders; INSERT 2 lines; UPDATE 2 stock rows; COMMIT", "One transaction over 5 rows; a CHECK (stock >= 0) aborts it all if an item ran out."],
      ["extra", 3, "Lua script: check both stock keys, DECRBY, SET order", "Atomic only as one script, and in Redis Cluster only if all keys share a hash slot. MULTI/EXEC alone cannot check stock and never rolls back."],
      ["extra", 3, "session.startTransaction(); insert order; update 2 products; commit", "1 order + 2 product documents need a multi-document transaction (replica set only). Without it, only one document changes atomically."],
      ["no", 3, "BATCH … (3 partitions) + IF stock >= … per partition", "Writes to different partitions cannot be made all-or-nothing with a condition: a logged batch with IF must stay in one partition. The stock check and the order are separate steps."]] }
  ];
  const VERDICT = { ok: ["Cheap", "ok"], grow: ["Grows with data", "grow"], extra: ["Your extra work", "extra"], no: ["Refused or impossible", "no"] };
  let fmQ = 0, fmExp = 6;
  function renderFM() {
    const N = Math.pow(10, fmExp);
    $("#fmNo").textContent = big(N);
    const cases = FM[fmQ].cases(N);
    $("#fmGrid").innerHTML = cases.map((c, i) => {
      const v = VERDICT[c[0]];
      const rec = c[1] == null ? "—" : big(c[1]);
      return '<div class="fm-card fm-' + v[1] + '"><div class="fm-top"><b>' + MODELS[i] + '</b><span class="fm-badge">' + v[0] + '</span></div>' +
        '<div class="fm-rec"><span class="fm-n">' + rec + '</span><span class="muted small">' + (c[1] == null ? "no query" : "records") + "</span></div>" +
        '<code class="fm-how">' + esc(c[2]) + "</code><p class=\"small\">" + esc(c[3]) + "</p></div>";
    }).join("");
  }

  /* ---------------------------------------------------------------- transfer outcomes (tr) */
  const STORES = ["PostgreSQL transaction", "MongoDB, two updates", "MongoDB transaction", "Redis MULTI/EXEC", "Cassandra logged batch"];
  const FAILS = ["Nothing", "Balance would go negative", "Crash between the writes", "A reader looks halfway"];
  function trCase(s, f) {
    const amt = f === 1 ? 150 : 60;
    const done = [100 - amt, amt];
    switch (s * 10 + f) {
      case 0: return { steps: [["BEGIN", "ok"], ["UPDATE account 2: +60", "ok"], ["UPDATE account 1: −60", "ok"], ["COMMIT", "ok"]], acc: done, ok: true, why: "Both updates become visible together at COMMIT.", src: "Lab part D shape" };
      case 1: return { steps: [["BEGIN", "ok"], ["UPDATE account 2: +150", "ok"], ["UPDATE account 1: −150", "bad", "violates check constraint \"account_balance_check\""], ["COMMIT → ROLLBACK", "undo"]], acc: [100, 0], ok: true, why: "The CHECK fails the second update, the transaction is aborted, and COMMIT answers ROLLBACK: the first update disappears with it.", src: "Recorded in lab part D" };
      case 2: return { steps: [["BEGIN", "ok"], ["UPDATE account 2: +60", "ok"], ["Server crashes", "bad"], ["Restart: WAL replay finds no commit record", "undo"]], acc: [100, 0], ok: true, why: "An uncommitted transaction's changes are never visible after recovery (lesson I.1): the WAL has no commit record for it.", src: "WAL recovery, lesson I.1" };
      case 3: return { steps: [["BEGIN", "ok"], ["UPDATE account 2: +60", "ok"], ["Reader: SELECT sum(balance) → 100", "ok"], ["UPDATE account 1: −60; COMMIT", "ok"]], acc: done, ok: true, why: "Other sessions see only committed data: the reader sees 100 and 0 until COMMIT, then 40 and 60. The sum is always 100.", src: "Isolation, lesson III.2" };
      case 10: return { steps: [["updateOne account 2: +60", "ok"], ["updateOne account 1: −60", "ok"]], acc: done, ok: true, why: "Each update is atomic on its own document, and both succeeded.", src: "" };
      case 11: return { steps: [["updateOne account 2: +150", "ok"], ["updateOne account 1: −150", "bad", "Document failed validation"]], acc: [100, 150], ok: false, why: "The validator rejects the second update, but nothing undoes the first: there is now 250 where there was 100.", src: "Recorded in lab part D" };
      case 12: return { steps: [["updateOne account 2: +60", "ok"], ["Application crashes", "bad"], ["Second update never sent", "bad"]], acc: [100, 60], ok: false, why: "The first write is durable; the second never happens. 60 was created from nothing unless a repair job finds it.", src: "Single-document atomicity" };
      case 13: return { steps: [["updateOne account 2: +60", "ok"], ["Reader: find() → 100 and 60", "bad"], ["updateOne account 1: −60", "ok"]], acc: done, ok: false, why: "Between the two updates any reader sees 160 in total. It ends correct, but a report or a fraud check run in that gap is wrong.", src: "Single-document atomicity" };
      case 20: return { steps: [["startTransaction()", "ok"], ["updateOne account 2: +60", "ok"], ["updateOne account 1: −60", "ok"], ["commitTransaction()", "ok"]], acc: done, ok: true, why: "Both updates commit together. Needs a replica set or sharded cluster; on a standalone the lab got an error before the first update.", src: "Lab part D" };
      case 21: return { steps: [["startTransaction()", "ok"], ["updateOne account 2: +150", "ok"], ["updateOne account 1: −150", "bad", "Document failed validation"], ["abortTransaction()", "undo"]], acc: [100, 0], ok: true, why: "The validator plays the role of the CHECK, and aborting the transaction undoes the first update.", src: "Recorded in lab part D" };
      case 22: return { steps: [["startTransaction()", "ok"], ["updateOne account 2: +60", "ok"], ["Application crashes", "bad"], ["Server aborts the open transaction", "undo"]], acc: [100, 0], ok: true, why: "An uncommitted transaction is aborted (at the latest when it exceeds the 60-second lifetime limit); its writes never become visible.", src: "MongoDB transactions documentation" };
      case 23: return { steps: [["startTransaction()", "ok"], ["updateOne account 2: +60", "ok"], ["Reader outside the transaction: 100 and 0", "ok"], ["updateOne account 1: −60; commit", "ok"]], acc: done, ok: true, why: "Writes inside a transaction are not visible outside it until it commits.", src: "MongoDB transactions documentation" };
      case 30: return { steps: [["MULTI", "ok"], ["INCRBY balance:2 60 (queued)", "ok"], ["INCRBY balance:1 −60 (queued)", "ok"], ["EXEC → 60, 40", "ok"]], acc: done, ok: true, why: "The queued commands run one after another with nothing in between.", src: "" };
      case 31: return { steps: [["MULTI", "ok"], ["INCRBY balance:2 150 (queued)", "ok"], ["INCRBY balance:1 −150 (queued)", "ok"], ["EXEC → 150, −50", "bad", "no constraint"]], acc: [-50, 150], ok: false, why: "Redis has no constraints, so −50 is accepted. And a command that does fail inside EXEC (in the lab, INCRBY on a string) does not stop or undo the others. A check needs a Lua script or WATCH.", src: "Recorded in lab part D" };
      case 32: return { steps: [["MULTI … EXEC", "ok"], ["Reply sent to the client", "ok"], ["Crash before the append-only file is synced", "bad"]], acc: [100, 0], ok: "partly", why: "On restart the transaction is either all there or not there at all, but with the common appendfsync everysec setting an acknowledged transfer from the last second can be lost.", src: "Redis persistence documentation" };
      case 33: return { steps: [["MULTI", "ok"], ["INCRBY balance:2 60 (queued)", "ok"], ["INCRBY balance:1 −60 (queued)", "ok"], ["EXEC; a reader runs before or after, never between", "ok"]], acc: done, ok: true, why: "Redis runs commands one at a time, and EXEC runs the queue without letting other clients in.", src: "Redis transactions documentation" };
      case 40: return { steps: [["Client reads both balances", "ok"], ["BEGIN BATCH: account 1 = 40, account 2 = 60; APPLY BATCH", "ok"]], acc: done, ok: true, why: "Cassandra has no balance = balance − 60 for ordinary columns: the client reads, computes and writes the new values. Both writes land.", src: "" };
      case 41: return { steps: [["Client reads 100 and 0", "ok"], ["BATCH: account 1 = −50, account 2 = 150", "bad", "no constraint"]], acc: [-50, 150], ok: false, why: "There are no constraints; the client must check, and two clients checking at once both pass (a lost update). IF conditions could guard one partition, but a conditional batch must stay in one partition.", src: "CQL batch rules" };
      case 42: return { steps: [["Coordinator writes the batch log", "ok"], ["Writes account 2", "ok"], ["Coordinator crashes", "bad"], ["Batch log replayed: account 1 written", "undo"]], acc: done, ok: true, why: "A logged batch is atomic in the end: if the coordinator dies, the batch log is replayed, so both rows are written.", src: "Logged batches" };
      case 43: return { steps: [["BATCH: account 1 = 40, account 2 = 60", "ok"], ["Reader sees account 2 = 60, account 1 = 100", "bad"], ["Second partition written", "ok"]], acc: done, ok: false, why: "Logged batches across partitions are not isolated: a reader can see one row new and the other old.", src: "Logged batches" };
    }
  }
  let trS = 0, trF = 1;
  function renderTR() {
    const c = trCase(trS, trF);
    $("#trSteps").innerHTML = c.steps.map(st => '<li class="tr-' + st[1] + '"><span>' + esc(st[0]) + "</span>" + (st[2] ? '<code>' + esc(st[2]) + "</code>" : "") + "</li>").join("");
    const sum = c.acc[0] + c.acc[1];
    const okTxt = c.ok === true ? "Invariant holds" : c.ok === false ? "Invariant broken" : "Partly";
    const okCls = c.ok === true ? "good" : c.ok === false ? "bad" : "warn";
    $("#trAcc").innerHTML = '<div class="kpis">' + kpi("account 1", c.acc[0], "started at 100") + kpi("account 2", c.acc[1], "started at 0") +
      kpi("total", sum, "should be 100") + "</div>" + '<span class="tr-verdict tr-v-' + okCls + '">' + okTxt + "</span>";
    $("#trWhy").innerHTML = "<b>" + esc(STORES[trS]) + ", " + esc(FAILS[trF].toLowerCase()) + ".</b> " + esc(c.why) + (c.src ? ' <span class="muted">(' + esc(c.src) + ")</span>" : "");
  }

  /* ---------------------------------------------------------------- schema drift (sd) */
  const EVENTS = [
    { label: "insert KB-01 Keyboard, price 49.90", bad: false },
    { label: "insert MS-02 Mouse, price \"19,00\"", bad: true },
    { label: "insert MN-27 Monitor, no price", bad: true },
    { label: "insert CB-05 Cable, price −3.5", bad: true },
    { label: "insert HS-09 Headset, \"prise\" 59.90", bad: true },
    { label: "later: insert MS-03 Mouse, price \"19,00\"", bad: true },
    { label: "later: rename MS-02 to \"Wireless mouse\"", bad: false, update: true }
  ];
  const MODES = [
    { name: "PostgreSQL columns", res: [
      ["stored"], ["rejected", "invalid input syntax for type numeric: \"19,00\""], ["rejected", "null value in column \"price\" … violates not-null constraint"],
      ["rejected", "violates check constraint \"product_price_check\""], ["rejected", "column \"prise\" of relation \"product\" does not exist"],
      ["rejected", "invalid input syntax for type numeric: \"19,00\""], ["none", "UPDATE 0: MS-02 was never stored"]],
      query: ["KB-01", "Correct: only valid rows exist."] },
    { name: "PostgreSQL jsonb, no check", res: [["stored"], ["stored"], ["stored"], ["stored"], ["stored"], ["stored"], ["stored", "UPDATE 1"]],
      query: ["error", "WHERE (doc->>'price')::numeric > 10 fails: invalid input syntax for type numeric: \"19,00\". Comparing jsonb values instead silently skips strings."] },
    { name: "MongoDB, no validator", res: [["stored"], ["stored"], ["stored"], ["stored"], ["stored"], ["stored"], ["stored", "modifiedCount: 1"]],
      query: ["KB-01", "find({ price: { $gt: 10 } }) skips the string, missing and misspelled prices without an error."] },
    { name: "MongoDB validator, added later", validatorAt: 5, res: [["stored"], ["stored"], ["stored"], ["stored"], ["stored"],
      ["rejected", "Document failed validation (consideredType: 'string')"], ["rejected", "Document failed validation: under strict, an invalid document must be fixed first"]],
      query: ["KB-01", "The four documents stored before the validator are still there and still invisible to the filter."] },
    { name: "MongoDB validator, from the start", res: [["stored"], ["rejected", "Document failed validation"], ["rejected", "Document failed validation (required: price)"],
      ["rejected", "Document failed validation (minimum: 0)"], ["rejected", "Document failed validation (required: price; prise is just an extra field)"],
      ["rejected", "Document failed validation"], ["none", "matchedCount: 0: MS-02 was never stored"]],
      query: ["KB-01", "Correct: only valid documents exist."] }
  ];
  let sdE = 2, sdN = 0;
  function renderSD() {
    const m = MODES[sdE];
    let rows = "<thead><tr><th>#</th><th>Write</th><th>Result</th></tr></thead><tbody>";
    for (let i = 0; i < EVENTS.length; i++) {
      if (m.validatorAt === i) rows += '<tr class="sd-marker"><td></td><td colspan="2">collMod: validator added ({ ok: 1 }); existing documents are not checked</td></tr>';
      const r = m.res[i], shown = i < sdN;
      const cls = !shown ? "sd-pending" : r[0] === "stored" ? (EVENTS[i].bad ? "sd-badstored" : "sd-stored") : r[0] === "rejected" ? "sd-rejected" : "sd-none";
      const word = !shown ? "…" : r[0] === "stored" ? (EVENTS[i].bad ? "stored, but breaks the rule" : (EVENTS[i].update ? "updated" : "stored")) : r[0] === "rejected" ? "rejected" : "no row matched";
      rows += '<tr class="' + cls + '"><td class="num">' + (i + 1) + "</td><td>" + esc(EVENTS[i].label) + '</td><td><b>' + word + "</b>" + (shown && r[1] ? '<br><code>' + esc(r[1]) + "</code>" : "") + "</td></tr>";
    }
    $("#sdTable").innerHTML = rows + "</tbody>";
    let stored = 0, rejected = 0, badStored = 0;
    for (let i = 0; i < sdN; i++) {
      const r = m.res[i][0];
      if (EVENTS[i].update) continue;
      if (r === "stored") { stored++; if (EVENTS[i].bad) badStored++; } else if (r === "rejected") rejected++;
    }
    const done = sdN >= EVENTS.length;
    $("#sdOut").innerHTML = kpi("records stored", stored) + kpi("rejected at write", rejected) +
      kpi("bad records stored", badStored, badStored ? "every reader must cope with them" : "readers can trust the data") +
      kpi("price > 10 returns", done ? (m.query[0] === "error" ? "an error" : m.query[0]) : "…", done ? m.query[1] : "run all records first");
    $("#sdNext").disabled = done;
  }

  /* ---------------------------------------------------------------- requirements chooser (ch) */
  const REQS = [
    ["inv", "Invariants across several records (money, stock, uniqueness)"],
    ["adhoc", "New questions every month (product, analysts, support)"],
    ["agg", "Data is aggregates read and written whole (an order, a profile)"],
    ["vary", "Fields vary per record and the shape is not yours to control"],
    ["region", "Writes accepted in several regions at once"],
    ["volume", "Write volume beyond what one primary server can take"],
    ["hot", "Sub-millisecond reads of hot keys, counters or rate limits"],
    ["search", "Relevance-ranked full-text search with facets"],
    ["ops", "Small team: as few systems to run as possible"]
  ];
  const CANDS = [
    { id: "pg", name: "PostgreSQL", base: 2, baseWhy: "the default: constraints, transactions, any query",
      rules: { inv: [2, "transactions and constraints across any rows"], adhoc: [2, "add an index for a new query; joins"], agg: [1, "JSONB columns store aggregates"],
        vary: [1, "JSONB for the variable part; checks on it are yours to write"], region: [-3, "one writable primary per database"],
        volume: [-2, "sharding (Citus, application-level) is something you build and run"], hot: [-1, "milliseconds, not microseconds: add a cache"], ops: [1, "one system covers most needs"] },
      gives: "Write scale-out and multi-region writes; both need extra systems or an extension." },
    { id: "mongo", name: "MongoDB", base: 0, baseWhy: "",
      rules: { inv: [0, "transactions exist on replica sets but cost; keep each invariant inside one document"], adhoc: [1, "secondary indexes and aggregation pipelines"],
        agg: [2, "one document per aggregate: one read, one atomic write"], vary: [2, "documents of different shapes in one collection"],
        region: [-1, "one primary per shard; zones pin data to regions"], volume: [1, "built-in sharding by a shard key"], hot: [-1, "add a cache for microsecond reads"] },
      gives: "Joins across collections, and cheap multi-document invariants; copied data must be kept in sync by you." },
    { id: "cass", name: "Cassandra or DynamoDB", base: -1, baseWhy: "query-first design takes more work up front",
      rules: { inv: [-3, "atomic per partition only; Paxos conditions per partition"], adhoc: [-3, "one table per query; others refused or full scans"],
        region: [3, "any node in any region accepts writes"], volume: [3, "writes scale by adding nodes"], ops: [-1, "a cluster to run (DynamoDB: managed, but per-request cost)"] },
      gives: "Joins, cross-partition transactions, ad-hoc queries and unique constraints on non-key fields." },
    { id: "redis", name: "Redis, next to a primary", base: -3, companion: "hot", baseWhy: "not a system of record by itself",
      rules: { hot: [5, "in-memory, microsecond reads; atomic counters and expiring keys"], inv: [-2, "no constraints; MULTI never rolls back"], ops: [-1, "one more system to run"] },
      gives: "Durability guarantees of a primary database (asynchronous replicas, optional persistence) and queries by value." },
    { id: "es", name: "Elasticsearch, next to a primary", base: -3, companion: "search", baseWhy: "a search index fed from a primary, not a system of record",
      rules: { search: [5, "analyzers, relevance scoring, facets, distributed search"], inv: [-2, "no transactions; search sees writes after a refresh"], ops: [-1, "one more system to run and keep in sync"] },
      gives: "Transactions and real-time search; it must be kept in sync from the primary (outbox or change data capture)." }
  ];
  const chOn = new Set();
  function renderCH() {
    const scored = CANDS.map(c => {
      let s = c.base; const why = [];
      if (c.baseWhy) why.push([c.base, c.baseWhy]);
      REQS.forEach(r => { if (chOn.has(r[0]) && c.rules[r[0]]) { s += c.rules[r[0]][0]; why.push(c.rules[r[0]]); } });
      return { c, s, why };
    }).sort((a, b) => b.s - a.s);
    const primaries = scored.filter(x => !x.c.companion);
    const top = primaries[0];
    let head = "";
    const conflict = chOn.has("inv") && (chOn.has("region") || chOn.has("volume"));
    if (conflict) head = '<div class="nf-why"><b>No single candidate covers both.</b> Invariants across records want one transactional store; multi-region or very high write volume wants a partitioned one. Split the workload: keep the records with invariants (payments, orders, stock) in PostgreSQL and put the high-volume, per-key data (events, timelines, messages) in Cassandra or DynamoDB, connected by an outbox or change data capture.</div>';
    else head = '<div class="nf-why"><b>Primary store: ' + esc(top.c.name) + ".</b> " + (chOn.size ? "Scores add up the lines under each candidate." : "Nothing ticked asks for more than the default.") + "</div>";
    const cards = scored.map(x => {
      const isComp = !!x.c.companion, needed = isComp && chOn.has(x.c.companion);
      const cls = isComp ? (needed ? "ch-comp" : "ch-dim") : (x === top && !conflict ? "ch-top" : "");
      const tag = isComp ? (needed ? "add next to the primary" : "not needed") : (x === top && !conflict ? "best fit" : "");
      return '<div class="ch-card ' + cls + '"><div class="fm-top"><b>' + esc(x.c.name) + "</b>" + (tag ? '<span class="fm-badge">' + tag + "</span>" : "") +
        '<span class="ch-score">' + (x.s > 0 ? "+" : "") + x.s + "</span></div>" +
        '<ul class="ch-why">' + x.why.map(w => '<li><span class="' + (w[0] > 0 ? "ch-plus" : w[0] < 0 ? "ch-minus" : "ch-zero") + '">' + (w[0] > 0 ? "+" : "") + w[0] + "</span> " + esc(w[1]) + "</li>").join("") + "</ul>" +
        '<p class="small muted"><b>Gives up:</b> ' + esc(x.c.gives) + "</p></div>";
    }).join("");
    $("#chOut").innerHTML = head + '<div class="ch-grid">' + cards + "</div>";
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["What does BASE stand for, and who named it?", "Basically available, soft state, eventually consistent. Dan Pritchett (eBay), ACM Queue, 2008: give up multi-record transactions and immediate consistency so each partition keeps accepting writes."],
    ["The best single question to compare engines' guarantees?", "What is the unit of atomicity, and what happens across units? Row set (relational), document (MongoDB), partition (Cassandra), item (DynamoDB), command or script (Redis)."],
    ["Four data models, one fit each.", "Relational: related entities and invariants. Key-value: cache, sessions, counters. Document: aggregates read and written whole. Wide-column: huge write volume with known, per-key queries."],
    ["Schema-on-write vs schema-on-read in one line each.", "On write: the database rejects data that breaks the declared schema. On read: it stores anything, and every reader must cope with every shape ever written."],
    ["Five products, three of them malformed, in MongoDB without a validator: what does find({ price: { $gt: 10 } }) return?", "Only the keyboard. String, missing and misspelled prices are skipped without an error; a $type count showed double 2, missing 2, string 1."],
    ["What happens to existing documents when you add a MongoDB validator?", "Nothing: they are not checked. Under the default strict level, updates to invalid documents fail until fixed; moderate lets those updates through."],
    ["Why did ADD COLUMN ... DEFAULT 'new' take about 3 ms on 10 million rows, but DEFAULT clock_timestamp() 6.6-7.6 s?", "A constant default is stored once in the catalog (PostgreSQL 11+). A volatile default needs a value per row, so the table and indexes are rewritten under an ACCESS EXCLUSIVE lock."],
    ["Adding a field in MongoDB needs no migration. What did the lab show?", "1,000,000 old documents without the field; queries had to treat 'missing' as a value, or a backfill (updateMany, about 4.1-4.2 s for 1 million) had to run. The migration moved, it did not vanish."],
    ["Why does Cassandra refuse WHERE status = 'new' on orders_by_customer?", "status is not part of the key, so answering means reading every partition. It needs ALLOW FILTERING: 100,003 rows read for 20,001 matches in the lab."],
    ["What does INSERT do in Cassandra when the primary key exists?", "Overwrites it silently: every write is an upsert. To insert only if absent, use IF NOT EXISTS, a Paxos lightweight transaction."],
    ["What did IF NOT EXISTS cost in the lab?", "Median write latency 924 µs vs 310-372 µs for a plain write on one node: about 2.5 to 4 times. On a cluster a lightweight transaction needs four round trips."],
    ["Does MongoDB support multi-document transactions?", "Yes, on replica sets (4.0) and sharded clusters (4.2), with a default runtime limit under 60 s. Not on a standalone server. One document is always atomic."],
    ["Redis MULTI/EXEC: is it a transaction?", "Isolated and all-queued-together, but with no rollback: a command that fails at EXEC leaves the others applied. No constraints either: the balance went to −50."],
    ["What is lost when data is split across machines by key?", "Cheap joins, transactions across keys, ad-hoc queries on non-key fields, and unique constraints that do not include the key."],
    ["When would you not use Postgres? Five requirements.", "Writes in several regions at once or beyond one primary (Cassandra, DynamoDB); microsecond hot reads (Redis, next to it); relevance search (Elasticsearch, next to it); fast-changing documents with built-in sharding (MongoDB); huge analytics scans (columnar warehouse)."],
    ["Why is a second database never free?", "Another backup plan, monitoring and on-call skill, and keeping two copies consistent: dual writes lose updates, so use an outbox or change data capture."]
  ];

  const QS = [
    { id: "sn-1", type: "single", diff: 1,
      stem: "<p>What does BASE stand for, as Dan Pritchett defined it in 2008?</p>",
      options: [
        ["Basically available, soft state, eventually consistent", "Correct. It names a design that trades multi-record transactions and immediate consistency for availability of each partition."],
        ["Batch, atomic, serializable, eventual", "Invented. Atomic and serializable are ACID-side words."],
        ["Basic availability, strong consistency, eventual durability", "Strong consistency is what BASE gives up."],
        ["A synonym for NoSQL", "It is a philosophy that some NoSQL designs follow; MongoDB and DynamoDB both offer transactions today."]
      ], correct: [0],
      explain: "<p>Ask the follow-up yourself: what is this engine's unit of atomicity? That turns the acronym into an engineering answer.</p>" },
    { id: "sn-2", type: "numeric", diff: 1,
      stem: "<p>In MongoDB without a validator you insert five products: Keyboard 49.90, Mouse <code>\"19,00\"</code> (a string), Monitor with no price, Cable &minus;3.5, and Headset with the field misspelled as <code>prise: 59.90</code>. How many documents does <code>find({ price: { $gt: 10 } })</code> return?</p>",
      answer: 1, tol: 0, unit: "documents",
      mistakes: { "3": "The mouse and headset cost more than 10 in reality, but one stores a string and the other has no field named price. Comparison operators only match values of a comparable (numeric) type.", "2": "Only the keyboard has a numeric price above 10." },
      explain: "<p>Recorded in lab part A. No error is raised: the report is just wrong. A <code>$type</code> count showed double 2, missing 2, string 1.</p>" },
    { id: "sn-3", type: "single", diff: 2,
      stem: "<p>You add a <code>$jsonSchema</code> validator to an existing MongoDB collection with the default settings. Four old documents break it. What happens?</p>",
      options: [
        ["The validator is accepted; the four documents stay; new invalid writes fail, and so do updates to the four until they are fixed", "Correct. Default validationLevel is strict, and existing documents are never checked retroactively."],
        ["collMod fails until the four documents are fixed", "That is PostgreSQL's behavior when adding a CHECK (unless NOT VALID). MongoDB accepted the validator at once."],
        ["The four documents are deleted", "MongoDB never deletes data because of a validator."],
        ["The four documents are flagged and hidden from queries", "They remain fully visible; only a $nor query against the validator finds them."]
      ], correct: [0],
      explain: "<p>With <code>validationLevel: \"moderate\"</code>, updates to already-invalid documents are allowed. <code>validationAction: \"warn\"</code> logs instead of rejecting: a safe first step on old data.</p>" },
    { id: "sn-4", type: "single", diff: 2,
      stem: "<p>On 10 million rows in PostgreSQL 18, <code>ADD COLUMN status text NOT NULL DEFAULT 'new'</code> took about 3 ms, but <code>ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp()</code> took 6.6&ndash;7.6 s and changed the table's file. Why?</p>",
      options: [
        ["A constant default is stored once in the catalog; a volatile default needs a value per row, so the table and its indexes are rewritten", "Correct. Since PostgreSQL 11, non-volatile defaults avoid the rewrite; volatile ones force it."],
        ["Timestamps are wider than text", "Width has nothing to do with it; the first ALTER touched no rows at all."],
        ["The second ALTER had to rebuild statistics", "Statistics are updated by ANALYZE, not by ADD COLUMN."],
        ["The first ALTER was deferred and will run later", "Nothing runs later: old rows read the default from the catalog until they are rewritten for another reason."]
      ], correct: [0],
      explain: "<p>The rewrite holds an <code>ACCESS EXCLUSIVE</code> lock for its whole run: no reads or writes on the table for those seconds. Migrations that rewrite belong in a planned procedure (IV.5).</p>" },
    { id: "sn-5", type: "numeric", diff: 2,
      stem: "<p>In Cassandra, <code>SELECT count(*) &hellip; WHERE status = 'new' ALLOW FILTERING</code> returned 20,001 and its trace showed 100,003 rows read. How many rows were read per row returned? (One decimal.)</p>",
      answer: 5.0, tol: 0.1, unit: "rows per match",
      mistakes: { "0.2": "That is the inverse: the share of rows read that matched (20%).", "1": "Only a key lookup reads just the matches. Filtering reads every row and drops four in five." },
      explain: "<p>100,003 / 20,001 &asymp; 5.0. The cost grows with the table, not with the answer: 150&ndash;420 ms here, against 1&ndash;3 ms for one customer's 10-row partition. At 10 times the data it reads 10 times the rows for the same question.</p>" },
    { id: "sn-6", type: "single", diff: 2,
      stem: "<p>The query \"all new orders\" will run 50 times a second against Cassandra. What is the Cassandra-native design?</p>",
      options: [
        ["A second table keyed for the question, for example by (status, day) with the order id as clustering key, written alongside every order", "Correct. Query-first modeling: one table per query, kept in sync by the writer (or a logged batch)."],
        ["Keep ALLOW FILTERING and add more nodes", "Every query still reads every row; more nodes spread the waste but it grows with the data."],
        ["A storage-attached index on status", "It removes the error, but without the partition key the query still visits every node: in the lab it was even slower (0.47-1.2 s) than the filtering scan. Good inside one partition, not across all."],
        ["Make status the partition key of orders_by_customer", "Then the original query (orders of a customer) breaks, and five status values make five giant partitions."]
      ], correct: [0],
      explain: "<p>Bucket the status table by day (or hour) so no partition grows without bound. If many such questions appear, the workload wants a database that answers ad-hoc queries.</p>" },
    { id: "sn-7", type: "single", diff: 1,
      stem: "<p>In Cassandra you run an <code>INSERT</code> for a primary key that already exists. What happens?</p>",
      options: [
        ["The row is silently overwritten", "Correct. Every write is an upsert; the lab's order 1001 turned to cancelled with no error."],
        ["A duplicate key error, as in SQL", "Cassandra does not read before writing, so it cannot know the key exists. That is part of why its writes are cheap."],
        ["A second version of the row is stored and both are returned", "Versions are merged by timestamp; reads return the newest."],
        ["The insert is ignored", "That is what IF NOT EXISTS does, and it costs a Paxos round."]
      ], correct: [0],
      explain: "<p>For \"claim once\" semantics (a username, a seat) use <code>IF NOT EXISTS</code>: <code>[applied] False</code> on the second claim, at about 2.5 to 4 times the write latency on one node.</p>" },
    { id: "sn-8", type: "multi", diff: 2,
      stem: "<p>Which of these give an all-or-nothing change of two records, rolled back if one part fails? Select all that apply.</p>",
      options: [
        ["A PostgreSQL transaction", "Correct. The lab's overdraft rolled back both updates."],
        ["A MongoDB multi-document transaction on a replica set", "Correct. The lab's validator failure aborted the transaction and undid the first update."],
        ["A MongoDB transaction on a standalone server", "Not available: the lab got an error before the first update ran."],
        ["Redis MULTI/EXEC", "No rollback: the failed INCRBY left the other two commands applied."],
        ["DynamoDB TransactWriteItems", "Correct. Up to 100 actions per transaction (raised from 25 in 2022)."]
      ], correct: [0, 1, 4],
      explain: "<p>A Cassandra logged batch is all-or-nothing in the end (the batch log replays), but it does not check conditions across partitions and is not isolated, so it is not a substitute.</p>" },
    { id: "sn-9", type: "single", diff: 2,
      stem: "<p>Your team proposes MongoDB \"because schemaless is faster to develop\". Which question best tests the claim?</p>",
      options: [
        ["Who controls the shape of this data, and which rules must hold across records?", "Correct. If the shape is yours and invariants span records, a declared schema and transactions save work; if the shape is genuinely variable and aggregates are self-contained, documents fit."],
        ["Is MongoDB faster than PostgreSQL?", "Speed depends on the workload and the model, not the brand; it does not test the claim about development time."],
        ["Does MongoDB support SQL?", "Irrelevant to whether the model fits."],
        ["Can MongoDB scale horizontally?", "It can, but the claim was about development speed; and many systems never need sharding."]
      ], correct: [0],
      explain: "<p>Then ask what the readers will do with old shapes: the lab's million documents without <code>status</code> needed a 4-second backfill or special cases in every query.</p>" },
    { id: "sn-10", type: "single", diff: 3,
      stem: "<p>A messaging app stores billions of messages, written in three regions at once, and also sells paid subscriptions. Which design is best?</p>",
      options: [
        ["Messages in Cassandra or DynamoDB partitioned by conversation and time; subscriptions and payments in PostgreSQL; connected through an outbox or change data capture", "Correct. Each workload gets the store whose atomic unit and scaling path fit it."],
        ["Everything in PostgreSQL with read replicas", "Replicas scale reads, not writes, and do not accept writes in three regions."],
        ["Everything in Cassandra", "Payments need invariants across records (balance, idempotency, one charge per order); Cassandra is atomic per partition only."],
        ["Everything in Redis", "Asynchronous replication and optional persistence make it a poor system of record, and billions of messages in memory are expensive."]
      ], correct: [0],
      explain: "<p>Name the cost of the split: two systems to run, and an outbox so a subscription change reaches the message store without a dual write.</p>" }
  ];

  /* The engine shows options in the order given, so spread the correct answers over the positions. */
  [["sn-1", 2], ["sn-3", 1], ["sn-4", 3], ["sn-6", 2], ["sn-7", 3], ["sn-9", 1], ["sn-10", 2]].forEach(([id, pos]) => {
    const q = QS.find(x => x.id === id), o = q.options.splice(q.correct[0], 1)[0];
    q.options.splice(pos, 0, o); q.correct = [pos];
  });

  const OES = [
    { id: "sn-oe-1", code: "C", label: "Comparison", diff: 2,
      prompt: "What are the pros and cons of relational vs non-relational databases?",
      model: "<h4>Middle answer</h4><p>Relational databases store related tables, enforce a schema and constraints on write, support joins and transactions across any rows, and answer new queries by adding indexes. Their limit is that one primary takes all writes, so scaling writes needs sharding you build yourself. Non-relational databases are several models: key-value, document and wide-column. They store data in units (a key, a document, a partition) that they split across machines automatically, so they scale writes and data size more easily, but they give up joins, transactions across units and, for some, ad-hoc queries; the schema is checked by readers instead of the database.</p>",
      must: ["Name at least two NoSQL models and say they differ (not one 'NoSQL').", "Relational: schema and constraints on write, joins, transactions across rows, flexible queries; limit is one write primary.", "NoSQL: built-in partitioning by key; gives up joins and cross-unit transactions, and often ad-hoc queries."],
      nice: ["Schema-on-write vs schema-on-read, with the cost moving to readers and backfills."],
      senior: [
        "Frame it by unit of atomicity: rows (relational), document (MongoDB), partition (Cassandra), item (DynamoDB), command/script (Redis).",
        "Slogans are outdated: MongoDB has transactions on replica sets, DynamoDB up to 100 actions per transaction, PostgreSQL stores JSONB; the difference is the price and the default.",
        "Evidence: in Cassandra a filter on a non-key column read all 100,003 rows for 20,001 matches; a conditional insert cost about 2.5-4x a plain write.",
        "Choose from access patterns, invariants and growth, and name the operational cost of a second system (outbox/CDC instead of dual writes)."
      ],
      flags: ["'NoSQL is faster' or 'SQL does not scale' with no mechanism.", "Treats MongoDB, Redis and Cassandra as interchangeable."],
      follow: ["Is MongoDB ACID?", "How does sharding change what a relational database can do?"] },
    { id: "sn-oe-2", code: "D", label: "Design / debugging", diff: 2,
      prompt: "When would you not use Postgres?",
      model: "<h4>Middle answer</h4><p>Postgres is my default for a new service. I would not use it as the main store when writes must be accepted in several regions at once or exceed what one primary can take: Cassandra or DynamoDB scale writes by adding nodes. I would add other systems next to it for specific jobs: Redis for sub-millisecond caching and counters, Elasticsearch for relevance search. And for huge analytical scans, a columnar warehouse.</p>",
      must: ["Starts from Postgres as a sensible default and names requirements, not brands.", "Multi-region writes or write volume beyond one primary → Cassandra/DynamoDB.", "Redis and Elasticsearch as companions next to a primary, not replacements."],
      nice: ["Document workloads: MongoDB or Postgres JSONB, with a reason for picking one."],
      senior: [
        "For each alternative, say what you give up: joins, cross-partition transactions and ad-hoc queries for Cassandra; durability guarantees for Redis; transactions and real-time search for Elasticsearch.",
        "Postgres stretches far before it breaks: replicas for reads, partitioning for size, JSONB for flexible fields, extensions such as Citus for sharding; measure first.",
        "A second store adds operations and consistency work: outbox or change data capture, not dual writes.",
        "Often the answer is a split: transactional core in Postgres, high-volume per-key data elsewhere."
      ],
      flags: ["'Never, Postgres does everything.'", "'When we need to scale' with no numbers or mechanism."],
      follow: ["How would you keep Elasticsearch in sync with Postgres?", "How far can you push one Postgres primary before sharding?"] },
    { id: "sn-oe-3", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Your team wants MongoDB because \"schemaless is faster to develop\". What do you ask before agreeing?",
      model: "<h4>Middle answer</h4><p>I would ask what the main entities and queries are, and whether the data is naturally a set of self-contained documents. I would ask which rules must hold across records, like unique emails or stock that must not go negative, because MongoDB checks those per document unless you use transactions. And I would point out that the schema still exists: without a validator, bad data is stored and every reader has to handle it.</p>",
      must: ["Access patterns and whether data is aggregates read/written whole.", "Invariants across records and how they would be enforced.", "The schema still exists; without validation the readers carry it."],
      nice: ["Ask who controls the data's shape (your code vs third parties)."],
      senior: [
        "Lab evidence: five products with three malformed prices were all stored, and price > 10 returned only one; a validator added later left four invalid documents and blocked updates to them (strict).",
        "Migrations do not vanish: a new field left 1,000,000 old documents without it; the backfill took about 4.1-4.2 s; PostgreSQL's constant-default ADD COLUMN took about 3 ms on 10 million rows.",
        "Offer the middle ground: PostgreSQL with JSONB for the variable part and columns plus constraints for the rest, or MongoDB with a $jsonSchema validator from day one.",
        "Ask about operations: replica set for transactions, shard key choice if it will be sharded, who runs it."
      ],
      flags: ["Agrees or refuses on brand preference.", "Believes schemaless means no schema work."],
      follow: ["How would you validate documents in MongoDB?", "What would make MongoDB clearly the right call here?"] },
    { id: "sn-oe-4", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Is MongoDB ACID? Is Cassandra?",
      model: "<h4>Middle answer</h4><p>MongoDB: every single-document write is atomic, and since 4.0 it has multi-document ACID transactions on replica sets (4.2 for sharded clusters), with read and write concerns controlling consistency and durability. Cassandra: writes to one partition are atomic and isolated, and lightweight transactions (IF conditions) give compare-and-set per partition with Paxos, but there are no multi-partition transactions; consistency is tunable per query.</p>",
      must: ["MongoDB: single-document atomic; multi-document transactions on replica sets/sharded clusters.", "Cassandra: per-partition atomicity; LWT with Paxos for conditions; no general multi-partition transactions."],
      nice: ["Mention that a standalone MongoDB cannot run transactions."],
      senior: [
        "Costs: MongoDB transactions have a default lifetime under 60 s and abort on write conflicts; design aggregates so invariants live in one document.",
        "Cassandra LWT: four round trips on a cluster; on one node the lab measured median 924 µs vs 310-372 µs for a plain write.",
        "Cassandra logged batches: atomic eventually via the batch log, but not isolated across partitions; plain INSERT is an upsert with no existence check.",
        "Durability and consistency depend on write concern (MongoDB w: majority) and consistency level (Cassandra QUORUM)."
      ],
      flags: ["'MongoDB is not ACID' (outdated).", "Calls Cassandra batches transactions."],
      follow: ["How do you enforce a unique username in Cassandra?", "What does w: majority change?"] },
    { id: "sn-oe-5", code: "D", label: "Design / debugging", diff: 3,
      prompt: "A messaging app: billions of messages written in three regions at once, plus paid subscriptions. Choose the storage.",
      model: "<h4>Middle answer</h4><p>Two stores. Messages go in Cassandra (or DynamoDB with global tables), partitioned by conversation and time bucket, clustered by message time, so writes are accepted in every region and a conversation's recent messages are one partition read. Subscriptions and payments go in PostgreSQL, because they need transactions and constraints (one active subscription, idempotent charges). The app reads messages from Cassandra and entitlements from PostgreSQL.</p>",
      must: ["Messages in a partitioned store keyed by conversation and time bucket, multi-region writes.", "Payments/subscriptions in a transactional store with constraints.", "Justify each by access pattern and invariant."],
      nice: ["Bucket partitions by time to keep them bounded."],
      senior: [
        "Name what Cassandra gives up here (search across conversations, per-user unread counts via separate tables or counters) and what each extra table costs on writes.",
        "Connect the stores with an outbox or CDC (a subscription change revokes access) instead of dual writes; define what happens while they disagree.",
        "Consistency choices: LOCAL_QUORUM writes and reads per region; message ordering per conversation via a time-ordered id.",
        "Add Redis for presence and rate limits, Elasticsearch for message search if required, each with its own failure mode."
      ],
      flags: ["One database for everything with no trade-off discussed.", "Puts payments in an eventually consistent store without addressing invariants."],
      follow: ["How do you show a user's unread count?", "What happens when a region is cut off?"] }
  ];

  const WRONG = [
    ["NoSQL scales, SQL doesn't.", "PostgreSQL scales reads with replicas and size with partitioning; sharding is possible but built by you. NoSQL stores shard by key for free and pay with joins, cross-key transactions and ad-hoc queries."],
    ["NoSQL means no ACID.", "MongoDB has multi-document transactions on replica sets, DynamoDB up to 100 actions per transaction, Cassandra per-partition atomicity and Paxos conditions. Ask for the unit of atomicity instead."],
    ["Schemaless means no schema work.", "The schema moves into every reader: the lab's filter silently skipped three malformed prices, and a new field left a million documents needing a backfill."],
    ["Pick MongoDB for JSON.", "PostgreSQL stores and indexes JSONB too. Choose by access pattern and invariants, not by the format your API happens to speak."],
    ["Cassandra is just a faster SQL database.", "It refuses queries outside the key design without ALLOW FILTERING, overwrites on every INSERT, and has no joins or multi-partition transactions."],
    ["Redis MULTI is a transaction like in SQL.", "It runs commands together without interleaving, but never rolls back, and Redis has no constraints: the lab's balance went to −50."],
    ["Add a secondary index and any Cassandra query is fine.", "Without the partition key it still visits every node: the lab's SAI query over all partitions was slower than the filtering scan."],
    ["We'll use several databases, each for what it's best at.", "Maybe, but name the cost: more systems to run, and consistency between them, which needs an outbox or change data capture, never dual writes."],
    ["CAP says you must pick consistency or availability, so NoSQL is available and SQL is consistent.", "CAP is about behavior during a network partition, per operation and per configuration; both families can be tuned either way (lesson VI.1)."]
  ];

  Course.lesson({
    id: "m01-l04", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      /* four models */
      segInit("fmQ", fmQ, v => { fmQ = v; renderFM(); });
      $("#fmN").addEventListener("input", e => { fmExp = Number(e.target.value); renderFM(); });
      $("#fmN").value = fmExp;
      renderFM();
      /* transfer */
      segInit("trS", trS, v => { trS = v; renderTR(); });
      segInit("trF", trF, v => { trF = v; renderTR(); });
      renderTR();
      /* schema drift */
      segInit("sdE", sdE, v => { sdE = v; sdN = 0; renderSD(); });
      $("#sdNext").addEventListener("click", () => { sdN = Math.min(EVENTS.length, sdN + 1); renderSD(); });
      $("#sdAll").addEventListener("click", () => { sdN = EVENTS.length; renderSD(); });
      $("#sdReset").addEventListener("click", () => { sdN = 0; renderSD(); });
      renderSD();
      /* chooser */
      $("#chCtl").innerHTML = REQS.map(r => '<label class="check"><input type="checkbox" data-r="' + r[0] + '"> ' + esc(r[1]) + "</label>").join("");
      $("#chCtl").addEventListener("change", e => { const r = e.target.dataset.r; if (!r) return; if (e.target.checked) chOn.add(r); else chOn.delete(r); renderCH(); });
      renderCH();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
