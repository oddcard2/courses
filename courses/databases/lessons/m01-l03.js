/* Lesson I.3 (m01-l03): Data modeling for backend systems.
 * Widgets: normalization stepper (nf), key-order simulator (ks), tree layout explorer (tx), tenant layout calculator (mt).
 * Widget numbers are computed from the rows and models next to each widget. The recorded numbers in the lesson body
 * come from PostgreSQL 18.7 and MySQL 8.4.13 runs on 2026-12-19 (see the lab); mt uses per-object sizes from that run. */
(function () {
  const { $, css, fmt, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  /* Small deterministic random generator, so "random" runs are repeatable. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function bytes(n) {
    if (n >= 1024 * 1024 * 1024) return (n / 1024 / 1024 / 1024).toFixed(1) + " GB";
    if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  }
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }

  /* ---------------------------------------------------------------- normalization stepper (nf) */
  const ANA = "Ana Ruiz", BEN_EMAIL = "ben@shop.test";
  const PRODUCTS = [["KB-01", "Keyboard", "49.00"], ["MS-02", "Mouse", "19.00"], ["MN-27", "Monitor", "229.00"]];
  const LINES = [ // order_id, sku, qty, unit_price
    [1001, "KB-01", 1, "49.00"], [1001, "MS-02", 2, "19.00"], [1002, "MS-02", 1, "19.00"],
    [1003, "MN-27", 1, "229.00"], [1003, "MS-02", 1, "17.50"]];
  const ORDERS = [[1001, "2026-11-02", 17], [1002, "2026-11-03", 18], [1003, "2026-11-05", 17]];
  const CUSTOMERS = [[17, "ana@shop.test", ANA], [18, BEN_EMAIL, "Ben Ode"]];
  const cust = (id) => CUSTOMERS.find(c => c[0] === id);
  const prod = (sku) => PRODUCTS.find(p => p[0] === sku);
  const ord = (id) => ORDERS.find(o => o[0] === id);

  const NF = [
    { label: "Order sheet",
      why: "<b>Not in 1NF.</b> The <code>items</code> cell holds a list. The database cannot index, constrain or join one item, and changing one item means rewriting the text. Next step: one row per order line.",
      tables: () => [{ name: "order_sheet", key: ["order_id"],
        cols: ["order_id", "placed_at", "customer_email", "customer_name", "items"],
        rows: ORDERS.map(o => { const c = cust(o[2]); return [o[0], o[1], c[1], c[2],
          LINES.filter(l => l[0] === o[0]).map(l => l[1] + " " + prod(l[1])[1] + " \u00d7" + l[2] + " @ " + l[3]).join("; ")]; }) }] },
    { label: "1NF",
      why: "<b>1NF, not 2NF.</b> The key is <code>(order_id, sku)</code>. But <code>placed_at</code>, <code>customer_email</code> and <code>customer_name</code> depend on <code>order_id</code> alone, and <code>product_name</code> on <code>sku</code> alone. Each partial dependency stores a fact once per line instead of once.",
      tables: () => [{ name: "order_line_flat", key: ["order_id", "sku"],
        cols: ["order_id", "sku", "qty", "unit_price", "placed_at", "customer_email", "customer_name", "product_name"],
        rows: LINES.map(l => { const o = ord(l[0]), c = cust(o[2]); return [l[0], l[1], l[2], l[3], o[1], c[1], c[2], prod(l[1])[1]]; }) }] },
    { label: "2NF",
      why: "<b>2NF, not 3NF.</b> Order facts moved to <code>orders</code> and product facts to <code>product</code>. But <code>order_id &rarr; customer_email &rarr; customer_name</code>: the name depends on a non-key column, so it is stored once per order instead of once per customer.",
      tables: () => [
        { name: "orders", key: ["order_id"], cols: ["order_id", "placed_at", "customer_email", "customer_name"],
          rows: ORDERS.map(o => { const c = cust(o[2]); return [o[0], o[1], c[1], c[2]]; }) },
        { name: "order_line", key: ["order_id", "sku"], cols: ["order_id", "sku", "qty", "unit_price"], rows: LINES.map(l => l.slice()) },
        { name: "product", key: ["sku"], cols: ["sku", "name", "list_price"], rows: PRODUCTS.map(p => p.slice()) }] },
    { label: "3NF",
      why: "<b>3NF, and here also BCNF.</b> The customer has its own table and orders refer to it. In every table, each column depends on the key, the whole key and nothing but the key. These are the four tables of the diagram above.",
      tables: () => [
        { name: "customer", key: ["customer_id"], cols: ["customer_id", "email", "name"], rows: CUSTOMERS.map(c => c.slice()) },
        { name: "orders", key: ["order_id"], cols: ["order_id", "customer_id", "placed_at"], rows: ORDERS.map(o => [o[0], o[2], o[1]]) },
        { name: "order_line", key: ["order_id", "sku"], cols: ["order_id", "sku", "qty", "unit_price"], rows: LINES.map(l => l.slice()) },
        { name: "product", key: ["sku"], cols: ["sku", "name", "list_price"], rows: PRODUCTS.map(p => p.slice()) }] },
    { label: "BCNF",
      why: "<b>A different table: 3NF but not BCNF.</b> <code>(customer_id, product_line) &rarr; manager</code> and <code>manager &rarr; product_line</code>. <code>manager</code> determines a column but is not a key. The BCNF split (right) stores each manager's product line once, but the rule &ldquo;one manager per customer per product line&rdquo; now spans two tables.",
      tables: () => [
        { name: "key_account (before)", key: ["customer_id", "product_line"], cols: ["customer_id", "product_line", "manager"],
          rows: [[17, "Peripherals", "Kim"], [17, "Displays", "Lee"], [18, "Peripherals", "Kim"], [19, "Peripherals", "Kim"], [19, "Displays", "Lee"]] },
        { name: "manager (after)", key: ["manager"], cols: ["manager", "product_line"], rows: [["Kim", "Peripherals"], ["Lee", "Displays"]] },
        { name: "account_manager (after)", key: ["customer_id", "manager"], cols: ["customer_id", "manager"],
          rows: [[17, "Kim"], [17, "Lee"], [18, "Kim"], [19, "Kim"], [19, "Lee"]] }] }
  ];
  let nfStage = 0;
  function renderNF() {
    const st = NF[nfStage];
    const tables = st.tables();
    $("#nfWhy").innerHTML = st.why;
    const hlVal = nfStage === 4 ? "Kim" : ANA;
    $("#nfTables").innerHTML = tables.map(t =>
      '<div class="nf-t"><div class="nf-name">' + esc(t.name) + '</div><div class="scroll-x"><table class="nf-table"><thead><tr>' +
      t.cols.map(c => '<th' + (t.key.includes(c) ? ' class="pk" title="part of the key"' : "") + ">" + esc(c) + "</th>").join("") +
      "</tr></thead><tbody>" + t.rows.map(r => "<tr>" + r.map(v => '<td' + (v === hlVal ? ' class="hl"' : "") + ">" + esc(v) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></div></div>").join("");
    if (nfStage === 4) {
      const before = tables[0].rows.filter(r => r[2] === "Kim").length;
      const after = tables[1].rows.filter(r => r[0] === "Kim").length;
      $("#nfOut").innerHTML =
        kpi("Kim moves to Displays: rows to update", before + " &rarr; " + after, "before the split &rarr; after it") +
        kpi("Record a new manager with no customers", "impossible &rarr; 1 row", "the key needs a customer_id") +
        kpi("Enforce one manager per customer per line", "primary key &rarr; trigger", "the rule now spans two tables");
      return;
    }
    let nameRows = 0;
    tables.forEach(t => t.rows.forEach(r => { if (r.includes(ANA)) nameRows++; }));
    const productAlone = tables.some(t => t.key.length === 1 && t.key[0] === "sku");
    /* delete order 1002: remove rows whose order_id is 1002, then look for Ben's email anywhere */
    let benKept = false;
    tables.forEach(t => {
      const oi = t.cols.indexOf("order_id");
      t.rows.forEach(r => { if ((oi < 0 || r[oi] !== 1002) && r.includes(BEN_EMAIL)) benKept = true; });
    });
    $("#nfOut").innerHTML =
      kpi("Ana changes her name: rows to update", nameRows, nameRows > 1 ? "miss one and the copies disagree (update anomaly)" : "one fact, one row") +
      kpi("Add a product nobody ordered yet", productAlone ? "1 row" : "impossible", productAlone ? "product has its own table" : "no order, no row to put it in (insert anomaly)") +
      kpi("Delete order 1002, Ben's only order", benKept ? "Ben is kept" : "Ben is lost", benKept ? "the customer row stays" : "his email disappears with the order (delete anomaly)");
  }

  /* ---------------------------------------------------------------- key-order simulator (ks) */
  const KS = { key: 0, cache: 32, ckpt: 1000, total: 6500, cap: 40, fill: 36 };
  function ksReset() {
    const r = rng(11);
    KS.gen = (i) => KS.key === 0 ? i : KS.key === 1 ? Math.floor(i / 16) + r() * 0.999 : r();
    KS.leaves = [{ id: 0, keys: [] }]; KS.nextId = 1; KS.n = 0;
    KS.lru = new Map(); KS.lru.set(0, true);
    KS.dirty = new Set([0]); KS.fpi = 0; KS.fpiInt = 0; KS.lastIntFpi = null; KS.splits = 0;
    KS.missLog = []; KS.newPages = new Set([0]);
    renderKS();
  }
  function ksTouch(leaf, isNew) {
    if (KS.lru.has(leaf.id)) { KS.lru.delete(leaf.id); KS.lru.set(leaf.id, true); KS.missLog.push(0); }
    else {
      KS.lru.set(leaf.id, true);
      KS.missLog.push(isNew ? 0 : 1);
      while (KS.lru.size > KS.cache) KS.lru.delete(KS.lru.keys().next().value);
    }
    if (!KS.dirty.has(leaf.id)) {
      KS.dirty.add(leaf.id);
      if (!isNew) { KS.fpi++; KS.fpiInt++; }
    }
  }
  function ksInsertOne() {
    const k = KS.gen(KS.n + 1);
    const L = KS.leaves;
    let lo = 0, hi = L.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (L[mid].keys.length && L[mid].keys[0] <= k) lo = mid; else hi = mid - 1; }
    const leaf = L[lo];
    let p = 0; while (p < leaf.keys.length && leaf.keys[p] < k) p++;
    leaf.keys.splice(p, 0, k);
    ksTouch(leaf, false);
    KS.missLog.length = Math.min(KS.missLog.length, 100000);
    if (leaf.keys.length > KS.cap) {
      const rightmost = lo === L.length - 1;
      const cut = rightmost ? KS.fill : Math.floor(leaf.keys.length / 2);
      const nl = { id: KS.nextId++, keys: leaf.keys.slice(cut) };
      leaf.keys = leaf.keys.slice(0, cut);
      L.splice(lo + 1, 0, nl);
      KS.splits++;
      ksTouch(nl, true);
      KS.missLog.pop(); // allocating a new page is not a cache miss
    }
    KS.n++;
    if (KS.n % KS.ckpt === 0) { KS.lastIntFpi = KS.fpiInt; KS.fpiInt = 0; KS.dirty = new Set(); }
  }
  function ksStep(n) { for (let i = 0; i < n && KS.n < KS.total; i++) ksInsertOne(); renderKS(); }
  function renderKS() {
    $("#ksCacheO").textContent = KS.cache + " pages";
    $("#ksCkptO").textContent = fmt(KS.ckpt) + " rows";
    const svg = $("#ksSvg"); svg.replaceChildren();
    const W = 720, H = 180, base = 166;
    const n = KS.leaves.length, bw = Math.max(1.5, Math.min(24, W / Math.max(n, 1)));
    const acc = css("--accent"), accSoft = css("--accent-soft"), hot = css("--hot"), line = css("--line"), sunk = css("--sunk"), muted = css("--muted");
    svgEl("line", { x1: 0, y1: base + 0.5, x2: W, y2: base + 0.5, stroke: line }, svg);
    KS.leaves.forEach((lf, i) => {
      const h = Math.max(2, 140 * lf.keys.length / KS.cap);
      const dirty = KS.dirty.has(lf.id), cached = KS.lru.has(lf.id);
      const fill = dirty ? hot : cached ? accSoft : sunk;
      const stroke = dirty ? hot : cached ? acc : line;
      svgEl("rect", { x: i * bw + 0.3, y: base - h, width: Math.max(1, bw - 0.6), height: h, fill, stroke, "stroke-width": bw > 4 ? 1 : 0.4 }, svg);
    });
    svgEl("text", { x: 0, y: 12, style: "fill:" + muted + ";font-size:11px" }, svg).textContent = fmt(n) + " leaf pages, left to right in key order; bar height = how full the page is";
    const recent = KS.missLog.slice(-500);
    const missRate = recent.length ? Math.round(1000 * recent.reduce((a, x) => a + x, 0) / recent.length) : 0;
    const totalKeys = KS.leaves.reduce((a, l) => a + l.keys.length, 0);
    const avgFill = n ? 100 * totalKeys / (n * KS.cap) : 0;
    $("#ksOut").innerHTML =
      kpi("Rows inserted", fmt(KS.n) + " / " + fmt(KS.total), fmt(KS.splits) + " page splits") +
      kpi("Average leaf fill", avgFill.toFixed(0) + "%", "PostgreSQL measured 90% (ordered) vs about 70% (UUIDv4)") +
      kpi("Cache misses per 1,000 rows", fmt(missRate), "over the last " + fmt(recent.length) + " rows") +
      kpi("Full-page images", fmt(KS.fpi), KS.lastIntFpi === null ? "none completed yet: per-interval count after the first checkpoint" : fmt(KS.lastIntFpi) + " in the last full checkpoint interval");
  }

  /* ---------------------------------------------------------------- tree layout explorer (tx) */
  const PARENT = { 1: null, 2: 1, 3: 1, 12: 1, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 6, 10: 6, 11: 7 };
  const NODES = Object.keys(PARENT).map(Number).sort((a, b) => a - b);
  const kids = (n) => NODES.filter(m => PARENT[m] === n);
  const depth = (n) => { let d = 0; while (PARENT[n] !== null) { n = PARENT[n]; d++; } return d; };
  const ancestors = (n) => { const a = []; while (PARENT[n] !== null) { n = PARENT[n]; a.push(n); } return a; }; // nearest first
  const subtree = (n) => { const s = [n]; for (let i = 0; i < s.length; i++) s.push(...kids(s[i])); return s; };
  const pathOf = (n) => "/" + ancestors(n).reverse().concat([n]).join("/") + "/";
  const levelsBelow = (n) => Math.max(...subtree(n).map(m => depth(m))) - depth(n);
  const CLOSURE = [];
  NODES.forEach(d => { [d].concat(ancestors(d)).forEach(a => CLOSURE.push([a, d, depth(d) - depth(a)])); });
  CLOSURE.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const TX = { model: 0, op: "sub", x: 3, y: 12 };

  function txCompute() {
    const X = TX.x, S = subtree(X), inS = new Set(S), A = ancestors(X), dX = depth(X);
    const r = { read: new Set(), write: new Set(), del: new Set(), ins: [], steps: "", rowsRead: 0, rowsWritten: 0, sql: "", nodesRead: new Set(), note: "" };
    const key = (...a) => a.join(":");
    const m = TX.model, op = TX.op;
    if (op === "move") {
      if (!TX.yOk) { r.note = "Comment " + X + " is the top of the thread: there is no comment outside its subtree to move it under."; return r; }
    }
    const Y = TX.y;
    if (m === 0) { // adjacency
      if (op === "sub") { S.forEach(n => { r.read.add(key("a", n)); r.nodesRead.add(n); }); r.rowsRead = S.length; r.steps = (levelsBelow(X) + 1) + " recursive steps, " + S.length + " index probes";
        r.sql = "WITH RECURSIVE sub AS (\n  SELECT id FROM comment WHERE id = " + X + "\n  UNION ALL\n  SELECT c.id FROM comment c JOIN sub ON c.parent_id = sub.id)\nSELECT * FROM sub;"; }
      if (op === "anc") { [X].concat(A).forEach(n => { r.read.add(key("a", n)); r.nodesRead.add(n); }); r.rowsRead = dX + 1; r.steps = (dX + 1) + " recursive steps (one per level up)";
        r.sql = "WITH RECURSIVE up AS (\n  SELECT id, parent_id FROM comment WHERE id = " + X + "\n  UNION ALL\n  SELECT c.id, c.parent_id FROM comment c JOIN up ON c.id = up.parent_id)\nSELECT * FROM up;"; }
      if (op === "add") { r.ins.push("13 \u2192 " + X); r.rowsWritten = 1; r.steps = "1 insert";
        r.sql = "INSERT INTO comment (id, parent_id, body) VALUES (13, " + X + ", '...');"; }
      if (op === "move") { r.write.add(key("a", X)); r.rowsWritten = 1; r.steps = "1 update";
        r.sql = "UPDATE comment SET parent_id = " + Y + " WHERE id = " + X + ";"; }
      if (op === "del") { S.forEach(n => { r.del.add(key("a", n)); r.read.add(key("a", n)); r.nodesRead.add(n); }); r.rowsRead = S.length; r.rowsWritten = S.length; r.steps = (levelsBelow(X) + 1) + " recursive steps to find the subtree, then delete";
        r.sql = "-- with ON DELETE CASCADE on parent_id, one statement;\n-- the database still walks the subtree level by level\nDELETE FROM comment WHERE id = " + X + ";"; }
    } else if (m === 1) { // path
      const px = pathOf(X);
      if (op === "sub") { S.forEach(n => { r.read.add(key("p", n)); r.nodesRead.add(n); }); r.rowsRead = S.length; r.steps = "1 index range scan";
        r.sql = "SELECT * FROM comment WHERE path LIKE '" + px + "%'\nORDER BY path;   -- depth-first display order"; }
      if (op === "anc") { r.read.add(key("p", X)); r.nodesRead.add(X); r.rowsRead = 1; r.steps = "1 row: the ancestors are in its path (" + A.length + (A.length === 1 ? " more row" : " more rows") + " to fetch their text)";
        r.sql = "SELECT path FROM comment WHERE id = " + X + ";   -- " + px; }
      if (op === "add") { r.read.add(key("p", X)); r.rowsRead = 1; r.ins.push("13 " + px + "13/"); r.rowsWritten = 1; r.steps = "read the parent's path, 1 insert";
        r.sql = "INSERT INTO comment (id, parent_id, path, body)\nSELECT 13, id, path || '13/', '...' FROM comment WHERE id = " + X + ";"; }
      if (op === "move") { const py = pathOf(Y); S.forEach(n => r.write.add(key("p", n))); r.rowsWritten = S.length; r.steps = "1 range scan, " + S.length + " paths rewritten";
        r.sql = "UPDATE comment\nSET path = '" + py + X + "/' || substr(path, length('" + px + "') + 1)\nWHERE path LIKE '" + px + "%';"; }
      if (op === "del") { S.forEach(n => r.del.add(key("p", n))); r.rowsWritten = S.length; r.steps = "1 range scan, " + S.length + " rows deleted";
        r.sql = "DELETE FROM comment WHERE path LIKE '" + px + "%';"; }
    } else { // closure
      if (op === "sub") { CLOSURE.filter(c => c[0] === X).forEach(c => r.read.add(key("c", c[0], c[1]))); S.forEach(n => r.nodesRead.add(n)); r.rowsRead = S.length; r.steps = "1 index lookup (then join to comment)";
        r.sql = "SELECT c.* FROM comment_closure t\nJOIN comment c ON c.id = t.descendant\nWHERE t.ancestor = " + X + ";"; }
      if (op === "anc") { CLOSURE.filter(c => c[1] === X).forEach(c => { r.read.add(key("c", c[0], c[1])); r.nodesRead.add(c[0]); }); r.rowsRead = dX + 1; r.steps = "1 index lookup";
        r.sql = "SELECT ancestor, depth FROM comment_closure\nWHERE descendant = " + X + " ORDER BY depth;"; }
      if (op === "add") { CLOSURE.filter(c => c[1] === X).forEach(c => { r.read.add(key("c", c[0], c[1])); r.ins.push(c[0] + "\u219213 \u00b7" + (c[2] + 1)); }); r.ins.push("13\u219213 \u00b70");
        r.rowsRead = dX + 1; r.rowsWritten = 1 + dX + 2; r.steps = "1 comment insert + " + (dX + 2) + " closure inserts";
        r.sql = "INSERT INTO comment (id, parent_id, body) VALUES (13, " + X + ", '...');\nINSERT INTO comment_closure (ancestor, descendant, depth)\nSELECT ancestor, 13, depth + 1 FROM comment_closure WHERE descendant = " + X + "\nUNION ALL SELECT 13, 13, 0;"; }
      if (op === "move") { const aSet = new Set(A), AY = [Y].concat(ancestors(Y));
        CLOSURE.filter(c => inS.has(c[1]) && aSet.has(c[0])).forEach(c => r.del.add(key("c", c[0], c[1])));
        AY.forEach(a => S.forEach(d => r.ins.push(a + "\u2192" + d + " \u00b7" + (depth(Y) - depth(a) + 1 + depth(d) - dX))));
        r.rowsWritten = r.del.size + r.ins.length; r.steps = r.del.size + " closure rows deleted, " + r.ins.length + " inserted, plus the parent_id update";
        r.sql = "DELETE FROM comment_closure\nWHERE descendant IN (SELECT descendant FROM comment_closure WHERE ancestor = " + X + ")\n  AND ancestor IN (SELECT ancestor FROM comment_closure WHERE descendant = " + X + " AND ancestor <> " + X + ");\nINSERT INTO comment_closure (ancestor, descendant, depth)\nSELECT a.ancestor, s.descendant, a.depth + s.depth + 1\nFROM comment_closure a, comment_closure s\nWHERE a.descendant = " + Y + " AND s.ancestor = " + X + ";\nUPDATE comment SET parent_id = " + Y + " WHERE id = " + X + ";"; }
      if (op === "del") { CLOSURE.filter(c => inS.has(c[1])).forEach(c => r.del.add(key("c", c[0], c[1])));
        r.rowsWritten = r.del.size + S.length; r.steps = S.length + " comments + " + r.del.size + " closure rows deleted";
        r.sql = "DELETE FROM comment_closure\nWHERE descendant IN (SELECT descendant FROM comment_closure WHERE ancestor = " + X + ");\nDELETE FROM comment WHERE id IN (...the same " + S.length + " ids...);"; }
    }
    return r;
  }
  function txLayout() {
    /* leaves get consecutive x slots, parents sit above the middle of their children */
    const pos = {}; let slot = 0;
    (function place(n) { const k = kids(n); if (!k.length) { pos[n] = { x: slot++, y: depth(n) }; return; } k.forEach(place); pos[n] = { x: (pos[k[0]].x + pos[k[k.length - 1]].x) / 2, y: depth(n) }; })(1);
    return { pos, slots: slot };
  }
  function renderTX() {
    const S = subtree(TX.x), inS = new Set(S);
    /* Y choices: comments outside X's subtree */
    const yOpts = NODES.filter(n => !inS.has(n));
    TX.yOk = yOpts.length > 0;
    if (!yOpts.includes(TX.y)) TX.y = yOpts.length ? yOpts[yOpts.length - 1] : TX.y;
    const ySel = $("#txY");
    ySel.innerHTML = yOpts.map(n => '<option value="' + n + '"' + (n === TX.y ? " selected" : "") + ">comment " + n + "</option>").join("");
    ySel.disabled = !TX.yOk;
    $("#txYwrap").hidden = TX.op !== "move";
    const r = txCompute();
    /* drawing */
    const svg = $("#txSvg"); svg.replaceChildren();
    const { pos, slots } = txLayout();
    const W = 420, sx = (W - 40) / Math.max(1, slots - 1), X0 = 20, Y0 = 26, DY = 54;
    const ink = css("--ink"), line = css("--line"), acc = css("--accent"), accSoft = css("--accent-soft"), hot = css("--hot"), hotSoft = css("--hot-soft"), surf = css("--surface");
    NODES.forEach(n => { if (PARENT[n] !== null) { const a = pos[PARENT[n]], b = pos[n];
      svgEl("line", { x1: X0 + a.x * sx, y1: Y0 + a.y * DY, x2: X0 + b.x * sx, y2: Y0 + b.y * DY, stroke: line, "stroke-width": 1.5 }, svg); } });
    NODES.forEach(n => {
      const p = pos[n], cx = X0 + p.x * sx, cy = Y0 + p.y * DY;
      const isX = n === TX.x, isY = TX.op === "move" && TX.yOk && n === TX.y, read = r.nodesRead.has(n);
      svgEl("circle", { cx, cy, r: 14, fill: isX ? hotSoft : read ? accSoft : surf, stroke: isX ? hot : isY ? hot : read ? acc : line, "stroke-width": isX || isY ? 2.5 : 1.5, "stroke-dasharray": isY ? "4 3" : "none" }, svg);
      svgEl("text", { x: cx, y: cy + 4, "text-anchor": "middle", style: "fill:" + ink + ";font:600 12px var(--font-mono)" }, svg).textContent = n;
    });
    svg.setAttribute("viewBox", "0 0 " + W + " " + (Y0 + 3 * DY + 22));
    /* rows */
    const chip = (k, label) => { const cls = r.del.has(k) ? "del" : r.write.has(k) ? "upd" : r.read.has(k) ? "read" : ""; return '<span class="row-chip ' + cls + '">' + esc(label) + "</span>"; };
    let html = "";
    if (TX.model === 0) html = '<div class="tx-h">comment (id &rarr; parent_id): ' + NODES.length + " rows</div>" + NODES.map(n => chip("a:" + n, n + " \u2192 " + (PARENT[n] === null ? "NULL" : PARENT[n]))).join("");
    else if (TX.model === 1) html = '<div class="tx-h">comment (id, path): ' + NODES.length + " rows</div>" + NODES.map(n => chip("p:" + n, n + "  " + pathOf(n))).join("");
    else html = '<div class="tx-h">comment_closure (ancestor &rarr; descendant &middot; depth): ' + CLOSURE.length + " rows</div>" + CLOSURE.map(c => chip("c:" + c[0] + ":" + c[1], c[0] + "\u2192" + c[1] + " \u00b7" + c[2])).join("");
    if (r.ins.length) html += '<div class="tx-h">inserted</div>' + r.ins.map(t => '<span class="row-chip ins">' + esc(t) + "</span>").join("");
    $("#txRows").innerHTML = html;
    if (r.note) { $("#txOut").innerHTML = kpi("Not possible", "&mdash;", esc(r.note)); $("#txSql").textContent = ""; return; }
    $("#txOut").innerHTML =
      kpi("Rows read", fmt(r.rowsRead), r.rowsRead ? "tinted in the list" : "") +
      kpi("Rows written", fmt(r.rowsWritten), r.rowsWritten ? "orange: changed, red: deleted, green: inserted" : "read only") +
      kpi("Work", esc(r.steps), "");
    $("#txSql").textContent = r.sql;
  }

  /* ---------------------------------------------------------------- tenant layout calculator (mt) */
  /* Per-object sizes from the 2026-12-19 run (1,000 schemas x 10 tables, 60,000 relations):
     every empty index and sequence is one 8 KB page; catalogs grew about 2,000 bytes per relation;
     an empty database is 7.8 MB (7,838 kB). A table with an identity key, a text column and I extra indexes
     makes 5 + I relations: table, TOAST table, TOAST index, sequence, primary key, extra indexes. */
  const MT = { nExp: 3, T: 40, I: 2, P: 40 };
  function renderMT() {
    const N = Math.round(Math.pow(10, MT.nExp));
    $("#mtNo").textContent = fmt(N);
    $("#mtTo").textContent = MT.T; $("#mtIo").textContent = MT.I; $("#mtPo").textContent = MT.P + " connections";
    const relPerTable = 5 + MT.I;
    const bytesPerTable = (3 + MT.I) * 8192 + relPerTable * 2000;
    const relSet = MT.T * relPerTable, bytesSet = MT.T * bytesPerTable, emptyDb = 7838 * 1024;
    const over = (c) => c > 100 ? ' <span class="mt-warn">above the default 100</span>' : "";
    const rows = [
      ["Relations in the catalog", fmt(relSet), fmt(N * relSet), fmt(N * relSet) + " in " + fmt(N) + " catalogs"],
      ["Size before any data", bytes(bytesSet), bytes(N * bytesSet), bytes(N * (bytesSet + emptyDb))],
      ["Runs per schema change", "1", fmt(N), fmt(N)],
      ["Server connections (each pool per database)", fmt(MT.P) + over(MT.P), fmt(MT.P) + over(MT.P), fmt(MT.P * N) + over(MT.P * N)],
      ["Restore or export one tenant", "filter every table by tenant_id", "pg_dump --schema", "restore one database"],
      ["One tenant's heavy load", "shares tables, indexes and cache", "shares the server and cache", "own database; can move to its own server"],
      ["Query across all tenants", "one query", fmt(N) + " schemas: UNION or a loop", fmt(N) + " databases: needs a pipeline"]
    ];
    $("#mtTable").innerHTML = '<thead><tr><th>' + fmt(N) + " tenants</th><th>Shared tables</th><th>Schema per tenant</th><th>Database per tenant</th></tr></thead><tbody>" +
      rows.map(r => "<tr><th>" + r[0] + "</th>" + r.slice(1).map((v, i) => '<td class="' + (i < 3 && /^[\d.,]+( [KMG]?B)?/.test(v) ? "num" : "") + '">' + v + "</td>").join("") + "</tr>").join("") + "</tbody>";
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["What does the functional dependency A &rarr; B mean, and what is a candidate key?", "Knowing A fixes B (an order id fixes the order date). A candidate key is a minimal set of columns that fixes every other column of the table."],
    ["State 1NF, 2NF and 3NF in one line each.", "1NF: one value per column, no repeating groups, rows identified by a key. 2NF: no non-key column depends on part of a composite key. 3NF: no non-key column depends on another non-key column."],
    ["What does BCNF add to 3NF, and what can it cost?", "Every determinant must be a key. The split can move a rule across two tables (one manager per customer per product line), so a plain UNIQUE can no longer enforce it."],
    ["Name the three anomalies normalization prevents.", "Update (a fact changed in one copy, not another), insert (a fact cannot be recorded until an unrelated one exists), delete (deleting one fact destroys another)."],
    ["Is unit_price on an order line a denormalized copy of the product price?", "No. It is a different fact: the price this order was charged. A snapshot of history must not change when the list price changes."],
    ["What three things must a denormalization proposal name?", "The query it makes cheaper, how the copy stays correct (same transaction, trigger, refresh, CDC), and how you detect drift (a reconciliation query)."],
    ["Why bigint rather than int for an identity key?", "int runs out at 2,147,483,647; changing a primary key's type on a big table is a long, locking rewrite. bigint costs 4 more bytes."],
    ["UUIDv4 vs UUIDv7 in one line each.", "v4: 122 random bits, lands anywhere in the index. v7 (RFC 9562): 48-bit millisecond timestamp first, so new values sort last and inserts hit the right edge like a bigint."],
    ["What did 10 million UUIDv4 inserts cost on PostgreSQL 18, vs bigint?", "About 61-64 s vs 15-16 s, about 3.1 GB vs 1.4 GB of WAL, over 200,000 full-page images vs dozens, and leaves about 70% full vs 90%."],
    ["Why can't 'SELECT, then INSERT if absent' guarantee uniqueness?", "Two sessions can both see no row before either inserts; a plain SELECT takes no lock that blocks the other insert. A UNIQUE constraint makes the second insert wait, then fail."],
    ["How do you forbid overlapping bookings of one room in PostgreSQL?", "An exclusion constraint: EXCLUDE USING gist (room_id WITH =, during WITH &&), with btree_gist for the equality part."],
    ["Why index the referencing column of a foreign key?", "Deleting or re-keying a parent looks for children. Without an index, PostgreSQL scans the child table once per parent row: 100 deletes took 6.7 s vs 1.4 ms with the index."],
    ["Adjacency list, materialized path, closure table: one trade-off each.", "Adjacency: one row per move, recursive reads. Path: prefix-scan subtrees, a move rewrites the subtree. Closure: one-lookup reads, d+1 rows per node and many rows per move."],
    ["Why is a family tree not a tree?", "Each person has two parents, so it is a directed acyclic graph: person plus a parent_child link table, recursive queries, and a trigger or app check against cycles."],
    ["How do you keep email unique with soft delete in PostgreSQL?", "A partial unique index: CREATE UNIQUE INDEX ... ON account (lower(email)) WHERE deleted_at IS NULL. In MySQL, a unique index on a generated column that is NULL for deleted rows."],
    ["Three ways to make a shared-table tenant layout safe.", "tenant_id first in every key and index; composite foreign keys including tenant_id; row-level security as a safety net, with the app not connecting as the table owner."],
    ["What did 1,000 schemas of 10 empty tables cost?", "60,000 relations and about 430-450 MB before any data; in one transaction it failed with 'out of shared memory' (max_locks_per_transaction) at about tenant 178."]
  ];

  const QS = [
    { id: "dm-1", type: "single", diff: 1,
      stem: "<p>A table <code>order_line_flat(order_id, sku, qty, placed_at, product_name)</code> has the key <code>(order_id, sku)</code>. Which normal form does it break first, and why?</p>",
      options: [
        ["2NF: placed_at depends on order_id alone and product_name on sku alone, both parts of the key", "Correct. Partial dependencies on a composite key are exactly what 2NF forbids; they store a fact once per line instead of once."],
        ["1NF: it has more than one column in its key", "A composite key is allowed in every normal form. 1NF is about one value per column and no repeating groups."],
        ["3NF: qty depends on product_name", "qty depends on the whole key (this order, this product), not on the product's name."],
        ["None: every column is atomic, so it is fully normalized", "Atomic values give 1NF only. The higher forms are about dependencies between columns."]
      ], correct: [0],
      explain: "<p>Split it into <code>orders(order_id, placed_at, &hellip;)</code>, <code>product(sku, name, &hellip;)</code> and <code>order_line(order_id, sku, qty, unit_price)</code>.</p>" },
    { id: "dm-2", type: "numeric", diff: 2,
      stem: "<p>On PostgreSQL 18, the primary-key index of 10 million rows took 214 MB with <code>bigint</code> keys and 301 MB with UUIDv7 keys. Both are 90% full. By about what percentage is the UUIDv7 index larger?</p>",
      answer: 41, tol: 3, unit: "%",
      mistakes: { "100": "The key is twice as wide, but each index entry also carries an 8-byte tuple header and a 4-byte line pointer: about 20 bytes per entry for bigint, 28 for uuid, which is 40% more.", "50": "Close in spirit, but work it out: 301 / 214 = 1.41." },
      explain: "<p>301 / 214 &asymp; 1.41. Entry size explains it: 8 (header) + 8 (bigint) + 4 (line pointer) = 20 bytes vs 8 + 16 + 4 = 28 bytes, a ratio of 1.4. Width is UUIDv7's only extra cost; its insert pattern matches bigint's.</p>" },
    { id: "dm-3", type: "single", diff: 2,
      stem: "<p>Inserting 10 million rows with UUIDv4 keys produced over 200,000 full-page images in the WAL; bigint and UUIDv7 produced a few dozen. What causes the difference?</p>",
      options: [
        ["The first change to a page after a checkpoint logs the whole page; random keys change nearly every leaf between checkpoints, ordered keys change only the rightmost one", "Correct. Full-page images scale with the number of distinct pages changed per checkpoint interval. Ordered keys keep that number near one."],
        ["UUIDs are 16 bytes, so each WAL record is twice as large", "UUIDv7 is also 16 bytes and produced 11-44 full-page images. Width is not the cause."],
        ["UUIDv4 values must be checked for collisions, which writes extra WAL", "PostgreSQL does no collision check beyond the unique index lookup every primary key does."],
        ["Random inserts disable the WAL's compression", "Full-page images are about which pages change after a checkpoint, not about compression."]
      ], correct: [0],
      explain: "<p>That is also why the UUIDv4 run wrote about 3.1 GB of WAL instead of 1.4&ndash;1.6 GB. A bigger buffer cache reduced the cache misses (42.8 s instead of about 62) but still left about 130,000 full-page images.</p>" },
    { id: "dm-4", type: "multi", diff: 2,
      stem: "<p>Which are good reasons to choose UUIDv7 over a <code>bigint</code> identity for a new table? Select all that apply.</p>",
      options: [
        ["Mobile clients create records offline and sync them later", "Correct. IDs can be generated without asking the database, and they still sort by time."],
        ["Rows from several regional databases will be merged into one table", "Correct. Independently generated UUIDs do not collide, unlike separate sequences."],
        ["The id must not reveal when the record was created", "UUIDv7 starts with a millisecond timestamp, so it reveals exactly that. Use UUIDv4 (or a separate public id) for this."],
        ["It makes the primary-key index smaller", "It makes it larger: 301 MB vs 214 MB for 10 million rows."],
        ["With unguessable ids, per-request authorization checks are no longer needed", "Never: authorization must be checked whatever the id looks like. Unguessable ids are a privacy measure, not access control."]
      ], correct: [0, 1],
      explain: "<p>Inside one database with no external id generation, bigint stays the default: smallest and fastest.</p>" },
    { id: "dm-5", type: "single", diff: 2,
      stem: "<p>Two signup requests for the same email arrive at the same moment. Each checks <code>SELECT count(*) ... WHERE email = ?</code> and inserts if it sees 0. What reliably prevents a duplicate?</p>",
      options: [
        ["A UNIQUE constraint on email, with the application handling the duplicate-key error", "Correct. The unique index makes the second insert wait for the first transaction and then fail (or succeed if the first rolled back)."],
        ["Running the SELECT and INSERT in one transaction", "That is what the lab did. Both transactions saw 0 rows and both inserted: a plain SELECT locks nothing that stops the other insert."],
        ["Switching to Repeatable Read", "Each transaction still sees a snapshot without the other's row; both inserts are new rows and nothing conflicts."],
        ["A lock (mutex) in the application around the check", "Works only within one process. With two app instances, both hold their own lock and the race remains."]
      ], correct: [0],
      explain: "<p>In PostgreSQL the error is SQLSTATE 23505; <code>INSERT ... ON CONFLICT DO NOTHING</code> is the race-free alternative when a duplicate is not an error.</p>" },
    { id: "dm-6", type: "numeric", diff: 2,
      stem: "<p>Without an index on <code>line_item.order_id</code>, <code>DELETE FROM orders WHERE id &gt; 19900</code> removed 100 childless orders in 6.7 s; <code>line_item</code> has 2 million rows. How many full scans of <code>line_item</code> did the foreign-key checks perform?</p>",
      answer: 100, tol: 0, unit: "scans",
      mistakes: { "1": "PostgreSQL's foreign-key check runs once per deleted parent row, not once per statement, so the scan repeats for each order.", "0": "The orders have no lines, but the database cannot know that without looking: with no index, looking means scanning." },
      explain: "<p>One sequential scan per deleted order, about 67 ms each. With the index, each check is one probe and the whole delete took 1.4 ms.</p>" },
    { id: "dm-7", type: "single", diff: 2,
      stem: "<p>Reading the 1,103-comment subtree of comment 57 cost 3,875 buffers with the adjacency list, but 13 with a materialized path and 9 with a closure table. Why so many for the adjacency list?</p>",
      options: [
        ["The recursive query probes the parent_id index once for every comment in the subtree, and each probe reads a few index and table pages", "Correct. 1,103 probes (Index Searches: 1103) over 18 recursive steps; the other layouts read one contiguous index range."],
        ["The adjacency list scans the whole comment table at every level", "It uses the parent_id index; the plan shows Index Scan, not a sequential scan."],
        ["Recursive queries cannot use indexes", "They can and do. The cost is the number of probes, not a lack of indexes."],
        ["The adjacency list stores each comment several times", "It stores each comment once. The closure table is the one with about 11.8 rows per comment."]
      ], correct: [0],
      explain: "<p>Still, 3,875 cached buffers took 2&ndash;3 ms: fine for a comment page. The closure table's speed costs 115&ndash;116 MB of extra rows and 5,515 row changes to move that subtree.</p>" },
    { id: "dm-8", type: "single", diff: 2,
      stem: "<p>An interviewer asks you to store a family tree. Which design is right?</p>",
      options: [
        ["person plus parent_child(parent_id, child_id) with a composite primary key; ancestors via a recursive query; cycles prevented by a trigger or application check", "Correct. Two parents per person make it a directed acyclic graph, not a tree."],
        ["person with a parent_id column", "That allows one parent per person. Everyone has two biological parents, so a single column cannot hold the facts."],
        ["person with mother_id and father_id, and a closure table", "Closer, but it fixes the shape (adoption, unknown or same-sex parents break it), and a closure table on a graph is no longer one row per ancestor path."],
        ["A JSON document per family", "Families overlap: one person belongs to their parents' family and their own. Documents would duplicate people and drift."]
      ], correct: [0],
      explain: "<p>Partnerships are a separate relationship table with their own dates. For deep traversals over millions of people, a graph database is a fair one-sentence alternative.</p>" },
    { id: "dm-9", type: "single", diff: 2,
      stem: "<p>Accounts are soft-deleted with <code>deleted_at</code>. A user deletes their account and tries to sign up again with the same email, but <code>UNIQUE (email)</code> rejects it. What is the PostgreSQL fix?</p>",
      options: [
        ["Replace it with a unique index over live rows: CREATE UNIQUE INDEX ... (lower(email)) WHERE deleted_at IS NULL", "Correct. Uniqueness then applies only among live rows; the lab showed the re-signup succeed after the soft delete."],
        ["Drop the unique constraint and check in the application", "That brings back the check-then-insert race."],
        ["Change the email of deleted rows to a random value", "It works but destroys the data soft delete was meant to keep, and every reader must know the trick."],
        ["Make email nullable", "Live rows still collide; NULL only helps if deleted rows set email to NULL, which loses it."]
      ], correct: [0],
      explain: "<p>A partial index is also smaller: 8 MB over 200,000 live rows vs 39 MB over all 1,000,000 in our measurement. MySQL has no partial indexes; use a generated column that is NULL for deleted rows.</p>" },
    { id: "dm-10", type: "single", diff: 3,
      stem: "<p>A migration creates 1,000 tenant schemas of 10 tables each inside one transaction and fails at tenant 178 with <code>out of shared memory</code>, hint: increase <code>max_locks_per_transaction</code>. What is happening?</p>",
      options: [
        ["The transaction holds a lock on every relation it creates until it ends, and the shared lock table (about 64 locks per connection slot by default) fills up", "Correct. Committing after each tenant keeps the number of held locks small; the same loop then finished in 8.6 s."],
        ["The server ran out of RAM", "The message is about the fixed-size shared lock table, not about memory in general."],
        ["PostgreSQL allows at most 178 schemas per database", "There is no such limit; committing per tenant created all 1,000."],
        ["The DO block's variables grew too large", "PL/pgSQL variables are tiny here; the hint names the lock setting."]
      ], correct: [0],
      explain: "<p>Each table here is 6 relations (table, TOAST table and index, sequence, two indexes), so by tenant 178 the transaction had created, and still held locks on, over 10,000 relations.</p>" }
  ];

  /* The engine shows options in the order given, so spread the correct answers over the positions (T-014).
   * Each entry lists the original option indexes in their new order. The id gets "-r" because saved answers
   * are option indexes: the engine drops answers to unknown ids, so an answer given under the old order is
   * cleared instead of being shown against a different option. */
  const REORDER = { "dm-1": [1, 0, 2, 3], "dm-3": [1, 2, 3, 0], "dm-4": [2, 0, 3, 1, 4], "dm-5": [1, 2, 0, 3], "dm-8": [1, 2, 3, 0], "dm-9": [1, 0, 2, 3], "dm-10": [1, 2, 0, 3] };
  QS.forEach(q => {
    const ord = REORDER[q.id]; if (!ord) return;
    q.options = ord.map(i => q.options[i]);
    q.correct = q.correct.map(c => ord.indexOf(c)).sort((a, b) => a - b);
    q.id += "-r";
  });

  const OES = [
    { id: "dm-oe-1", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Why can random UUID primary keys hurt insert performance?",
      model: "<h4>Middle answer</h4><p>A primary key is a B+tree. A random UUID (v4) lands at a random leaf, so inserts touch pages all over the index. Once the index is larger than memory, many inserts must first read their leaf from disk, and random inserts split pages in the middle, leaving them about 70% full instead of about 90%, so the index is bigger. Sequential keys (bigint, or time-ordered UUIDv7) always insert at the right edge, so only the last page is hot.</p>",
      must: ["Inserts with random keys touch random leaves; the whole index becomes the working set.", "Random inserts split pages 50/50 and leave them emptier, so the index is larger; ordered keys fill pages to about 90%."],
      nice: ["UUIDv7 keeps the UUID benefits (generated anywhere) with an ascending insert pattern."],
      senior: [
        "Numbers: 10 million rows on PostgreSQL 18 took about 62 s with UUIDv4 vs 16 s with bigint and 20 s with UUIDv7; WAL about 3.1 GB vs 1.4-1.6 GB.",
        "WAL mechanism: the first change to a page after a checkpoint writes a full-page image; random keys touch nearly every leaf per checkpoint interval (over 200,000 full-page images vs a few dozen). A 1 GB cache cut the time to about 43 s but still left about 130,000.",
        "InnoDB is worse because the table is the clustered primary-key tree: random 16-byte keys took 129 s vs 15 s for 5 million rows, and every secondary index also stores the 16-byte key.",
        "Width is a separate, smaller cost: 16 vs 8 bytes made the UUIDv7 index 41% larger than bigint (entry 28 vs 20 bytes)."
      ],
      flags: ["Says UUIDs are slow because comparing 16 bytes is slow.", "Claims random keys cause more page splits per page as the main reason, without mentioning the working set or emptier pages."],
      follow: ["How would you confirm this on a live system?", "When would you still choose UUIDv4?"] },
    { id: "dm-oe-2", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Design tables for posts with nested comments.",
      model: "<h4>Middle answer</h4><p><code>post(id, author_id, title, body, created_at)</code> and <code>comment(id, post_id, parent_id, author_id, body, created_at)</code>, where <code>parent_id</code> references <code>comment</code> and is NULL for top-level comments. Index <code>(post_id, created_at)</code> to load a post's comments and <code>parent_id</code> to load replies (it also serves the foreign key). Read a thread with a recursive query, or top-level comments first and replies on demand.</p>",
      must: ["Adjacency list: comment.parent_id referencing comment, NULL for top level, plus post_id on every comment.", "Indexes on (post_id, created_at) and parent_id, and a recursive query or on-demand loading for replies."],
      nice: ["Bound the depth or page size of a fetch (replies to depth 3, then 'show more')."],
      senior: [
        "Name the alternatives and pick by access path: materialized path for whole-thread display order (ORDER BY path), closure table for frequent subtree/ancestor queries on rarely moved trees.",
        "Quantify: on 100,000 comments a 1,103-comment subtree cost 3,875 buffers and 2-3 ms with the adjacency list, 9-13 buffers with path or closure; moving it changed 1 row vs 1,103 vs 5,515.",
        "Denormalize deliberately: post.comment_count serializes concurrent comments on one row; say how it stays correct (same transaction or trigger) and how drift is detected.",
        "Integrity: a reply's post_id should match its parent's (composite foreign key on (post_id, parent_id) referencing (post_id, id), or a trigger); soft-deleted comments keep their replies visible as '[deleted]'."
      ],
      flags: ["Loads replies level by level from the application with one query per comment.", "Stores replies as a JSON array inside the post row."],
      follow: ["How do you paginate a thread with 50,000 comments?", "What changes if comments can be moved between threads?"] },
    { id: "dm-oe-3", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Store a family tree.",
      model: "<h4>Middle answer</h4><p>A family tree is not really a tree: every person has two parents, so it is a graph. <code>person(id, name, born_on, died_on)</code> and <code>parent_child(parent_id, child_id, kind)</code> with primary key (parent_id, child_id), both columns referencing person, and <code>CHECK (parent_id &lt;&gt; child_id)</code>. Ancestors and descendants are recursive queries over parent_child.</p>",
      must: ["Recognize it is a directed acyclic graph, not a tree: a link table, not a parent_id column.", "Recursive queries for ancestors and descendants."],
      nice: ["Partnerships/marriages as their own table with start and end dates."],
      senior: [
        "Cycles: no declarative constraint forbids a person becoming their own ancestor; enforce with a trigger that runs the recursive check, and use PostgreSQL's CYCLE clause in queries as a guard.",
        "kind (biological, adoptive, step) and uncertainty (sources, confidence) are attributes of the relationship, which is why it is a table.",
        "Index both directions: (parent_id, child_id) as the key and (child_id) for upward traversals.",
        "Scale call: for deep traversals across millions of people a graph database fits; for one family's tree, recursive SQL is fast."
      ],
      flags: ["Adds parent_id to person.", "Uses mother_id and father_id columns without discussing adoption, unknown parents or other family shapes."],
      follow: ["How do you find the common ancestors of two people?", "How do you stop bad data from creating a cycle?"] },
    { id: "dm-oe-4", code: "C", label: "Comparison", diff: 2,
      prompt: "When would you denormalize, and how do you keep the copy correct?",
      model: "<h4>Middle answer</h4><p>Start normalized, to at least 3NF, so each fact is stored once. Denormalize only for a specific, frequent read that is too slow otherwise, for example a comment count shown in every list, or a report that aggregates millions of rows. Keep the copy correct by updating it in the same transaction as the original (or with a trigger), or by refreshing it on a schedule when staleness is acceptable.</p>",
      must: ["Normalize first; denormalize for a named query with a measured need.", "Say how the copy is kept in sync (same transaction or trigger; scheduled refresh; CDC) and accept the cost on writes."],
      nice: ["Distinguish snapshots of history (price on an order line) from denormalization."],
      senior: [
        "Name the costs: write amplification, hot rows (a counter row serializes concurrent writers), and drift when any write path forgets.",
        "Detection: a reconciliation query (stored value vs recomputed) that should return zero rows, run on a schedule and alerted on.",
        "Prefer database-owned mechanisms over app code: materialized views (REFRESH CONCURRENTLY needs a unique index), generated columns, triggers; for other stores, an outbox or CDC so the copy cannot miss an event.",
        "Often the better first step is an index or a covering index; denormalize when the read needs data from many rows or tables."
      ],
      flags: ["Denormalizes by default 'for performance' without a query in mind.", "Has no plan for keeping the copy consistent."],
      follow: ["How would you maintain post.comment_count under heavy concurrent commenting?", "When is a materialized view the wrong tool?"] },
    { id: "dm-oe-5", code: "D", label: "Design / debugging", diff: 3,
      prompt: "A SaaS product has 5,000 small tenants and 3 large enterprise customers that demand isolation. Which multi-tenant layout do you choose?",
      model: "<h4>Middle answer</h4><p>Shared tables with a tenant_id column for the 5,000 small tenants: one schema, one migration, cheap. tenant_id goes first in every primary key and index, and every query filters by it. The three enterprise customers get their own databases, because they need isolation, separate backups and maybe their own region. The application routes each tenant to its database.</p>",
      must: ["Shared tables with tenant_id for the long tail; dedicated databases for tenants that need isolation (hybrid).", "tenant_id as the leading column of keys and indexes, filtered in every query."],
      nice: ["Mention row-level security as a safety net against a forgotten WHERE."],
      senior: [
        "Correctness by construction: composite foreign keys (tenant_id, id) so a row cannot reference another tenant's row; RLS with a per-transaction setting (SET LOCAL behind a pooler); the app role must not own the tables.",
        "Why not schema per tenant for 5,000: 5,000 runs per migration and catalog growth; we measured 60,000 relations and about 430-450 MB for just 1,000 tenants of 10 empty tables, and a one-transaction migration hit max_locks_per_transaction.",
        "Database per tenant multiplies connection pools (a connection belongs to one database) and migrations; fine for 3, not for 5,000.",
        "Growth path: because every key starts with tenant_id, the shared tables can later be sharded by tenant, and a growing tenant can be moved to its own database."
      ],
      flags: ["Chooses schema or database per tenant for everyone without discussing migration and catalog cost.", "Relies only on application WHERE clauses with no second line of defense."],
      follow: ["How do you move a tenant from the shared tables to its own database without downtime?", "How do you stop one tenant's heavy report from slowing everyone?"] }
  ];

  const WRONG = [
    ["UUIDs are slow because they are 16 bytes.", "Width costs about 40% more index space. The 3-4x slowdown comes from randomness: UUIDv7 is also 16 bytes and inserted nearly as fast as bigint."],
    ["Use the email as the primary key; it is unique anyway.", "Emails change, and a primary key is copied into every referencing row and every InnoDB secondary index. Use a surrogate key and a UNIQUE constraint on email."],
    ["We check for duplicates in the application, so we do not need a unique constraint.", "Two requests can both pass the check; the lab showed two identical rows. Only the unique index serializes the inserts."],
    ["Foreign keys are slow, so we enforce relationships in code.", "A foreign key costs one index lookup per write and prevents orphans. The slowness people meet is a missing index on the referencing column: 6.7 s vs 1.4 ms for 100 deletes."],
    ["Storing the price on the order line is denormalization.", "It is a different fact, the price charged on that order, and must not change with the list price. Snapshots of history are normal modeling."],
    ["A family tree is a tree, so add parent_id to person.", "Each person has two parents: it is a graph. Use a parent_child link table."],
    ["Soft delete is just a deleted flag.", "Every query must filter, unique constraints need to become partial, foreign keys no longer mean 'exists', tables keep growing, and erasure still needs a hard delete."],
    ["Schema per tenant gives isolation for free.", "Every migration runs once per tenant, the catalog grows with tenants x tables (60,000 relations and about 430-450 MB for 1,000 small tenants), and one big transaction can exhaust the lock table."],
    ["Normalize everything to the highest normal form.", "Normalize until each fact is stored once (3NF/BCNF), then denormalize deliberately where a measured query needs it. BCNF can even move a rule out of reach of a plain constraint."]
  ];

  Course.lesson({
    id: "m01-l03", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      /* normalization */
      segInit("nfStage", nfStage, v => { nfStage = v; renderNF(); });
      renderNF();
      /* keys */
      segInit("ksKey", KS.key, v => { KS.key = v; ksReset(); });
      $("#ksCache").addEventListener("input", e => { KS.cache = Number(e.target.value); ksReset(); });
      $("#ksCkpt").addEventListener("input", e => { KS.ckpt = Number(e.target.value); ksReset(); });
      $("#ksOne").addEventListener("click", () => ksStep(500));
      $("#ksAll").addEventListener("click", () => ksStep(KS.total));
      $("#ksReset").addEventListener("click", ksReset);
      ksReset();
      /* trees */
      segInit("txModel", TX.model, v => { TX.model = v; renderTX(); });
      $("#txX").innerHTML = NODES.map(n => '<option value="' + n + '"' + (n === TX.x ? " selected" : "") + ">comment " + n + "</option>").join("");
      $("#txOp").addEventListener("change", e => { TX.op = e.target.value; renderTX(); });
      $("#txX").addEventListener("change", e => { TX.x = Number(e.target.value); renderTX(); });
      $("#txY").addEventListener("change", e => { TX.y = Number(e.target.value); renderTX(); });
      renderTX();
      /* tenants */
      $("#mtN").addEventListener("input", e => { MT.nExp = Number(e.target.value); renderMT(); });
      $("#mtT").addEventListener("input", e => { MT.T = Number(e.target.value); renderMT(); });
      $("#mtI").addEventListener("input", e => { MT.I = Number(e.target.value); renderMT(); });
      $("#mtP").addEventListener("input", e => { MT.P = Number(e.target.value); renderMT(); });
      renderMT();
      Course.onTheme(() => { renderKS(); renderTX(); });
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
