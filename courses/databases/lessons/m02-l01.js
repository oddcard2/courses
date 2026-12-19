/* Lesson II.1 (m02-l01): Index structures.
 * Widgets: heap vs clustered lookup stepper (lk), access paths (ap), visibility map (vm), index chooser (ic), write cost per index (wc).
 * Every number comes from PostgreSQL 18.7 and MySQL 8.4.13 runs on 2026-12-19 (Docker, 4 vCPU VM, default settings).
 * ap: SELECT sum(customer_id) FROM orders WHERE <filter>, each path forced with enable_* settings, fastest of three runs,
 *     recorded after lab part B (1% of rows updated, then vacuumed; 73,754 pages). vm: the four index-only runs of lab part B;
 *     its slider is computed (1 - (1 - p)^68, 68 rows per page) and says so. wc: 500,000 inserts into an empty table with the
 *     primary key plus one index, two runs each (not part of the lab); the all-indexes and 5M-row totals are recorded too. */
(function () {
  const { $, css, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function ms(t) { return t >= 1000 ? (t / 1000).toFixed(2) + " s" : (t >= 10 ? Math.round(t) : t) + " ms"; }

  /* ---------------------------------------------------------------- heap vs clustered lookup (lk) */
  /* Each step: [text, detail, highlighted node ids]. Nodes: A0 A1 A2 (index on the left), B0 B1 B2 (clustered index, InnoDB),
     H0..H7 (heap pages, PostgreSQL), VM (visibility map). total = recorded page reads. */
  const LK = [
    [ /* PostgreSQL */
      { title: ["orders_pkey (B-tree)", "heap"], total: 4, unit: "buffers", src: "Lab part A: EXPLAIN (ANALYZE, BUFFERS), repeat run", steps: [
        ["Read the root page of orders_pkey", "id 4242424 lies in one child's key range", ["A0"]],
        ["Read an internal page", "three levels hold 5 million keys (lesson I.2)", ["A1"]],
        ["Read the leaf", "entry: id 4242424 → TID (61972, 40)", ["A2"]],
        ["Read heap page 61972, slot 40", "the row itself; 4 buffers in all", ["H3"]]] },
      { title: ["index on customer_id (B-tree)", "heap"], total: 11, unit: "buffers", src: "Recorded with the B-tree only; the lab's planner picked the hash index: 2 index + 8 heap pages = 10", steps: [
        ["Read the root page", "customer 123456", ["A0"]],
        ["Read an internal page", "", ["A1"]],
        ["Read the leaf", "deduplicated entry: 123456 → 8 TIDs", ["A2"]],
        ["Read 8 heap pages, one per row", "pages 11836, 22133, 41883 … 64235: scattered, because rows were stored in arrival order", ["H0", "H1", "H2", "H3", "H4", "H5", "H6", "H7"]]] },
      { title: ["index on customer_id (B-tree)", "heap (skipped)"], total: 5, unit: "buffers", src: "Recorded: SELECT count(*) … WHERE customer_id = 123456, Index Only Scan, Heap Fetches: 0", steps: [
        ["Read the root page", "", ["A0"]],
        ["Read an internal page", "", ["A1"]],
        ["Read the leaf", "8 TIDs; the query needs only the count", ["A2"]],
        ["Check the visibility map", "all 8 pages are all-visible, so no heap page is read", ["VM"]]] }
    ],
    [ /* InnoDB */
      { title: ["", "clustered index = the table"], total: 3, unit: "page requests", src: "Lab part G: Innodb_buffer_pool_read_requests before and after", steps: [
        ["Read the root of the clustered index", "id 424242", ["B0"]],
        ["Read an internal page", "6,290 leaf pages under it, three levels", ["B1"]],
        ["Read the leaf", "the leaf holds the whole row: done", ["B2"]]] },
      { title: ["idx_customer (secondary)", "clustered index = the table"], total: 50, unit: "page requests", src: "Lab part G: about 5 requests per row for 10 rows", steps: [
        ["Descend idx_customer to its leaf", "customer 4242: 10 entries, each holding a primary key: 76639, 176639 … 976639", ["A0", "A1", "A2"]],
        ["For id 76639: descend the clustered index", "root, internal page, leaf, then the row", ["A2", "B0", "B1", "B2"]],
        ["Repeat the descent for the other 9 ids", "10 rows × (1 secondary + 3–4 clustered) ≈ 50 requests", ["A2", "B0", "B1", "B2"]]] },
      { title: ["idx_customer (secondary)", "clustered index (skipped)"], total: 10, unit: "page requests", src: "Lab part G: EXPLAIN shows Using index", steps: [
        ["Descend idx_customer to its leaf", "10 entries of (4242, id): the query asks only for the id, so the index covers it", ["A0", "A1", "A2"]],
        ["Done", "InnoDB counts one request per entry read: 10", ["A2"]]] }
    ]
  ];
  let lkE = 0, lkQ = 0, lkN = 0;
  function lkCase() { return LK[lkE][lkQ]; }
  function renderLK() {
    const c = lkCase(), on = new Set();
    c.steps.slice(0, lkN).forEach(s => s[2].forEach(id => on.add(id)));
    const cur = lkN > 0 ? new Set(c.steps[lkN - 1][2]) : new Set();
    const svg = $("#lkSvg"); svg.replaceChildren();
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), surf = css("--surface"), acc = css("--accent"), accSoft = css("--accent-soft"), hot = css("--hot"), hotSoft = css("--hot-soft");
    const box = (id, x, y, w, h, label) => {
      const lit = on.has(id), now = cur.has(id);
      svgEl("rect", { x, y, width: w, height: h, rx: 4, fill: now ? hotSoft : (lit ? accSoft : surf), stroke: now ? hot : (lit ? acc : line), "stroke-width": now ? 2 : 1.2 }, svg);
      const t = svgEl("text", { x: x + w / 2, y: y + h / 2 + 4, "text-anchor": "middle", style: "font:11px var(--font-mono);fill:" + ink }, svg); t.textContent = label;
    };
    const head = (x, y, txt) => { const t = svgEl("text", { x, y, style: "font:600 12px var(--font-body);fill:" + ink }, svg); t.textContent = txt; };
    const edge = (x1, y1, x2, y2) => svgEl("line", { x1, y1, x2, y2, stroke: line, "stroke-width": 1.2 }, svg);
    const tree = (pfx, x0, title, leafLabel) => {
      head(x0, 16, title);
      edge(x0 + 110, 46, x0 + 40, 80); edge(x0 + 110, 46, x0 + 110, 80); edge(x0 + 110, 46, x0 + 180, 80);
      edge(x0 + 110, 102, x0 + 110, 140);
      box(pfx + "0", x0 + 75, 24, 70, 22, "root");
      box("x" + pfx, x0 + 10, 80, 60, 22, "…"); box(pfx + "1", x0 + 80, 80, 60, 22, "internal"); box("y" + pfx, x0 + 150, 80, 60, 22, "…");
      box(pfx + "2", x0 + 55, 140, 110, 24, leafLabel);
    };
    if (c.title[0]) tree("A", 4, c.title[0], lkE === 0 ? "leaf: key → TID" : "leaf: key → id");
    if (lkE === 0) {
      head(250, 16, c.title[1]);
      for (let i = 0; i < 8; i++) box("H" + i, 250 + (i % 4) * 66, 40 + Math.floor(i / 4) * 40, 58, 30, "page");
      box("VM", 250, 140, 258, 24, "visibility map (3 pages)");
      if (c.title[0]) svgEl("path", { d: "M170,152 C210,152 220,90 248,70", stroke: muted, fill: "none", "stroke-dasharray": "4 4" }, svg);
    } else {
      tree("B", lkQ === 0 ? 150 : 280, c.title[1], "leaf: whole rows");
      if (c.title[0]) svgEl("path", { d: "M170,152 C230,152 330,60 352,40", stroke: muted, fill: "none", "stroke-dasharray": "4 4" }, svg);
    }
    const t = svgEl("text", { x: 4, y: 196, style: "font:11px var(--font-body);fill:" + muted }, svg);
    t.textContent = lkN === 0 ? "Press Next step." : "Highlighted: pages read so far; the current step is outlined.";
    svgEl("title", {}, svg).textContent = "Pages read: " + [...on].join(", ");
    $("#lkSteps").innerHTML = c.steps.map((s, i) => '<li class="' + (i < lkN ? "lk-done" : "lk-todo") + '">' + esc(s[0]) + (s[1] && i < lkN ? "<code>" + esc(s[1]) + "</code>" : "") + "</li>").join("");
    $("#lkOut").innerHTML = kpi("Recorded", lkN >= c.steps.length ? nf(c.total) + " " + c.unit : "…", esc(c.src)) +
      kpi("Steps shown", lkN + " of " + c.steps.length, lkE === 0 ? "PostgreSQL 18.7, 5 million orders" : "MySQL 8.4.13, 1 million orders");
  }

  /* ---------------------------------------------------------------- access paths (ap) */
  const FRACS = ["0.001%", "0.01%", "0.1%", "1%", "5%", "10%", "25%", "50%", "100%"];
  const AP = [
    [
      { rows: 48, seq: [73754, 269.9], index: [51, 0.16], bitmap: [51, 0.17], pick: "bitmap" },
      { rows: 511, seq: [73754, 270.3], index: [514, 1.0], bitmap: [511, 1.0], pick: "bitmap" },
      { rows: 4963, seq: [73754, 308.8], index: [4973, 8.0], bitmap: [4821, 9.4], pick: "bitmap" },
      { rows: 50195, seq: [73754, 351.8], index: [50269, 221.9], bitmap: [36519, 233.0], pick: "bitmap" },
      { rows: 250270, seq: [73754, 325.0], index: [250621, 907.3], bitmap: [71826, 354.2], pick: "bitmap" },
      { rows: 500887, seq: [73754, 277.6], index: [501592, 1767.4], bitmap: [74421, 387.4], pick: "bitmap" },
      { rows: 1251032, seq: [73754, 346.7], index: [1252787, 4628.2], bitmap: [75551, 536.0], pick: "bitmap" },
      { rows: 2500244, seq: [73754, 427.6], index: [2503746, 7687.4], bitmap: [77343, 653.4], pick: "seq" },
      { rows: 5000000, seq: [73754, 598.6], index: [5006996, 16726.5], bitmap: [80929, 895.5], pick: "seq" }
    ],
    [
      { rows: 50, seq: [73754, 222.7], index: [4, 0.05], bitmap: [4, 0.06], pick: "index" },
      { rows: 500, seq: [73754, 241.3], index: [21, 0.14], bitmap: [13, 0.14], pick: "index" },
      { rows: 5000, seq: [73754, 226.0], index: [188, 0.77], bitmap: [90, 0.77], pick: "index" },
      { rows: 50000, seq: [73754, 219.9], index: [1830, 7.3], bitmap: [877, 7.2], pick: "index" },
      { rows: 250000, seq: [73754, 232.5], index: [9133, 36.0], bitmap: [4374, 53.0], pick: "index" },
      { rows: 500000, seq: [73754, 268.0], index: [18297, 71.9], bitmap: [8745, 91.8], pick: "index" },
      { rows: 1250000, seq: [73754, 394.9], index: [45780, 251.8], bitmap: [21857, 235.6], pick: "index" },
      { rows: 2500000, seq: [73754, 416.3], index: [91580, 512.7], bitmap: [43711, 427.5], pick: "index" },
      { rows: 5000000, seq: [73754, 576.9], index: [183129, 1040.6], bitmap: [87418, 873.9], pick: "seq" }
    ]
  ];
  const APNAME = { seq: "Seq Scan", index: "Index Scan", bitmap: "Bitmap Heap Scan" };
  let apC = 0, apF = 3;
  function renderAP() {
    const r = AP[apC][apF], max = Math.log10(6e6);
    $("#apRows").innerHTML = ["seq", "index", "bitmap"].map(k => {
      const [b, t] = r[k], w = Math.max(2, Math.log10(Math.max(b, 1) + 1) / max * 100);
      return '<div class="ap-row' + (r.pick === k ? " ap-pick" : "") + '"><div class="ap-name"><b>' + APNAME[k] + "</b>" + (r.pick === k ? '<span class="fm-badge">planner\'s choice</span>' : "") + '</div>' +
        '<div class="ap-bar"><i style="width:' + w.toFixed(1) + '%"></i></div><div class="ap-num"><span>' + nf(b) + ' buffers</span><span class="muted">' + ms(t) + "</span></div></div>";
    }).join("");
    const pages = 73754, b = r.bitmap[0];
    $("#apOut").textContent = nf(r.rows) + " rows match (" + FRACS[apF] + "). Bitmap scan touched " + (b >= pages ? "every page" : Math.round(b / pages * 100) + "% of the table's " + nf(pages) + " pages") + ".";
  }

  /* ---------------------------------------------------------------- visibility map (vm) */
  const VM = [
    { vis: 0, pages: 73040, hf: 50195, buf: 50269, t: "150–210 ms", s: "autovacuum is off on the table, and nothing has vacuumed it" },
    { vis: 73040, pages: 73040, hf: 0, buf: 20956, t: "7–8 ms", s: "about 21,000 hits on the 3 visibility-map pages, none on the heap" },
    { vis: 23040, pages: 73754, hf: 34742, buf: 56019, t: "440–590 ms", s: "every 100th row updated: 50,000 pages changed, plus 714 new pages at the end" },
    { vis: 73754, pages: 73754, hf: 0, buf: 21220, t: "7 ms", s: "vacuum set the bits again" }
  ];
  /* a fixed pseudo-random order of the 100 squares, so the cleared ones look spread out */
  const ORDER = Array.from({ length: 100 }, (_, i) => i).sort((a, b) => ((a * 37 + 11) % 101) - ((b * 37 + 11) % 101));
  let vmS = 0, vmP = 2;
  function renderVM() {
    const r = VM[vmS], filled = Math.round(r.vis / r.pages * 100), on = new Set(ORDER.slice(0, filled));
    $("#vmGrid").innerHTML = Array.from({ length: 100 }, (_, i) => '<i class="' + (on.has(i) ? "vm-on" : "") + '"></i>').join("");
    $("#vmGrid").setAttribute("aria-label", filled + " of 100 squares all-visible");
    $("#vmOut").innerHTML = kpi("All-visible pages", nf(r.vis) + " of " + nf(r.pages), Math.round(r.vis / r.pages * 100) + "%") +
      kpi("Heap Fetches", nf(r.hf), "of 50,195 rows") + kpi("Buffers", nf(r.buf), r.s) + kpi("Time", r.t, "Index Only Scan, 1% of rows");
    const p = vmP * 0.25 / 100, lost = 1 - Math.pow(1 - p, 68);
    $("#vmPo").textContent = (vmP * 0.25).toFixed(2) + "%";
    $("#vmCalc").innerHTML = "<b>Computed, not recorded.</b> Updating " + (vmP * 0.25).toFixed(2) + "% of rows at random clears the bit on about <b>" + Math.round(lost * 100) +
      "%</b> of pages (1 − (1 − " + p.toFixed(4) + ")<sup>68</sup>, 68 rows per page). The 1% index-only query would then need about <b>" + nf(50195 * lost) + "</b> heap fetches until the next vacuum.";
  }

  /* ---------------------------------------------------------------- index chooser (ic) */
  const TYPES = ["B-tree", "Hash", "GIN", "GiST", "BRIN"];
  const V = { best: ["Best fit", "ok"], ok: ["Works", "grow"], poor: ["Works badly here", "extra"], no: ["Cannot answer", "no"] };
  const IC = [
    { q: "customer_id = 123456", cells: [
      ["best", "Equality; also serves ranges and ORDER BY. 44 MB after deduplication."],
      ["ok", "Equality only. 134 MB here: no deduplication, and keys are short."],
      ["no", "No operator class for plain int equality (btree_gin adds one; rarely worth it)."],
      ["no", "Only with the btree_gist extension, mainly for exclusion constraints."],
      ["poor", "customer_id is random across pages, so every range matches."]],
      why: "Lab: B-tree index-only scan 5 buffers; the planner picked the hash index for all columns, 10 buffers (2 index pages + 8 heap pages)." },
    { q: "total_cents BETWEEN … or ORDER BY total_cents LIMIT 10", cells: [
      ["best", "Sorted keys: a range is one descent and a walk along linked leaves; the order comes free."],
      ["no", "Hashes have no order."],
      ["no", "No ordering operators."],
      ["no", "Not for plain scalars in core."],
      ["poor", "total_cents is random: the BRIN read all 73,754 pages and rechecked 4,949,805 rows."]],
      why: "Lab: 1% of rows through the B-tree, bitmap scan 36,519 buffers; BRIN on the same column 0.38–0.47 s, slower than a sequential scan." },
    { q: "attrs @> '{\"country\": \"IS\"}' (JSONB containment)", cells: [
      ["no", "Compares whole values; cannot look inside a document."],
      ["no", "Same: equality of whole values only."],
      ["best", "jsonb_path_ops: 13 MB, 9,351 buffers, 16 ms. Default jsonb_ops: 29 MB, 31 ms."],
      ["no", "No jsonb operator class in core."],
      ["no", "No jsonb operator class."]],
      why: "Lab: sequential scan without a GIN index, 0.85 s; with jsonb_path_ops 16 ms." },
    { q: "attrs ? 'coupon' (key exists)", cells: [
      ["no", ""], ["no", ""],
      ["best", "Default jsonb_ops only: it indexes keys as their own entries. 2 buffers, 0.06 ms."],
      ["no", ""], ["no", ""]],
      why: "Lab: with only jsonb_path_ops, the same query fell back to a sequential scan, 0.56 s." },
    { q: "attrs->>'country' = 'IS' (one extracted key)", cells: [
      ["best", "An expression index on (attrs->>'country'): 33 MB, 9,356 buffers, 9–13 ms; also serves ranges and sorting on that key."],
      ["ok", "A hash expression index serves the equality too."],
      ["no", "->> = is not a GIN operator: with both GIN indexes present, the lab got a sequential scan."],
      ["no", ""], ["no", ""]],
      why: "Lab: without the expression index, 0.67 s sequential scan although two GIN indexes on attrs existed. Write @> or ->> to match the index you have." },
    { q: "tags && ARRAY['gift', 'b2b'] (array column overlap)", cells: [
      ["no", "Would compare whole arrays."], ["no", ""],
      ["best", "array_ops: one entry per element; serves &&, @>, <@."],
      ["no", "Not for text[] in core (the intarray extension adds GiST for int[])."], ["no", ""]],
      why: "From the PostgreSQL docs; not measured in the lab (orders.attrs keeps tags inside JSONB, where @> '{\"tags\": [\"b2b\"]}' used GIN: 25,086 rows)." },
    { q: "name LIKE '%phone%' (substring)", cells: [
      ["no", "Only prefixes ('phone%'), and only with C collation or text_pattern_ops."], ["no", ""],
      ["best", "With pg_trgm: indexes three-letter pieces of the text."],
      ["ok", "With pg_trgm (gist_trgm_ops): lossy, so more rows are rechecked; GIN is the usual choice."], ["no", ""]],
      why: "From the PostgreSQL docs (pg_trgm); not measured in the lab." },
    { q: "during && '[2026-12-21, 2026-12-23)' or no overlapping bookings", cells: [
      ["no", "Ranges have no single sort order that keeps overlaps together."], ["no", ""], ["no", ""],
      ["best", "range_ops serves && and @>; EXCLUDE USING gist (room WITH =, during WITH &&) enforces no overlaps."],
      ["poor", "range_inclusion_ops exists, but only helps when ranges follow the physical order."]],
      why: "Lab part E: the overlapping booking failed with \"conflicting key value violates exclusion constraint\"; room 102 and a back-to-back stay were accepted." },
    { q: "placed_at in one day, on an append-only table", cells: [
      ["best", "107 MB; 529 buffers, 2.9 ms for one day's 14,400 rows."], ["no", "No ranges."], ["no", ""],
      ["no", "Only via btree_gist; no reason to."],
      ["ok", "32 kB, 3,400 times smaller; 384 pages on a pristine table (666 after the lab's update), about 5 ms."]],
      why: "BRIN is the trade: almost no size or write cost, a little more reading, as long as the rows stay in time order." },
    { q: "nearest 10 stores to a point (ORDER BY location <-> point LIMIT 10)", cells: [
      ["no", ""], ["no", ""], ["no", ""],
      ["best", "GiST supports nearest-neighbor ordering: it walks the tree by distance and stops after 10."],
      ["no", ""]],
      why: "From the PostgreSQL docs; PostGIS uses GiST the same way. Not measured in the lab." }
  ];
  let icQ = 0;
  function renderIC() {
    const c = IC[icQ];
    $("#icGrid").innerHTML = c.cells.map((x, i) => {
      const v = V[x[0]];
      return '<div class="fm-card fm-' + v[1] + '"><div class="fm-top"><b>' + TYPES[i] + '</b><span class="fm-badge">' + v[0] + "</span></div>" + (x[1] ? '<p class="small">' + esc(x[1]) + "</p>" : "") + "</div>";
    }).join("");
    $("#icWhy").textContent = c.why;
  }

  /* ---------------------------------------------------------------- write cost (wc) */
  const BASE = 0.786;
  const WC = [
    ["total", "B-tree on total_cents (random)", 1.584],
    ["cust", "B-tree on customer_id (random)", 1.644],
    ["hash", "Hash on customer_id", 1.177],
    ["placed", "B-tree on placed_at (grows with time)", 0.964],
    ["brin", "BRIN on placed_at", 0.729],
    ["gin", "GIN on attrs (jsonb_ops)", 1.518],
    ["path", "GIN on attrs (jsonb_path_ops)", 1.207],
    ["expr", "B-tree on attrs->>'country'", 1.247],
    ["nofast", "GIN on attrs with fastupdate = off (not in the lab)", 4.975]
  ];
  const wcOn = new Set();
  function renderWC() {
    const rows = WC.filter(w => wcOn.has(w[0]));
    let sum = BASE;
    $("#wcBars").innerHTML = '<div class="wc-row"><span>Primary key only</span><div class="ap-bar"><i style="width:' + (BASE / 5 * 100).toFixed(1) + '%"></i></div><span class="wc-v">' + BASE.toFixed(2) + " s</span></div>" +
      rows.map(w => { const x = Math.max(0, w[2] - BASE); sum += x; return '<div class="wc-row"><span>+ ' + esc(w[1]) + '</span><div class="ap-bar"><i class="wc-x" style="width:' + Math.max(1, x / 5 * 100).toFixed(1) + '%"></i></div><span class="wc-v">+' + x.toFixed(2) + " s</span></div>"; }).join("");
    const eight = WC.slice(0, 8).every(w => wcOn.has(w[0])) && !wcOn.has("nofast");
    $("#wcOut").innerHTML = kpi("Sum of single-index costs", sum.toFixed(1) + " s", "each measured alone, primary key plus that index") +
      kpi("Recorded, all eight together", "6.4–6.8 s", eight ? "you ticked exactly these: more than the sum" : "tick the first eight to compare") +
      kpi("Same insert into the 5-million-row table", "14.6–16.4 s", "lab part F: the random-key indexes no longer fit in 128 MB of shared buffers");
  }

  /* ---------------------------------------------------------------- cards, quiz, interview answers */
  const CARDS = [
    ["What does a PostgreSQL index entry point to?", "A TID: (heap page, slot). Every PostgreSQL index, the primary key included, is a separate structure pointing into the heap."],
    ["What does an InnoDB secondary index entry hold?", "The secondary key plus the row's primary key. Finding the row needs a second descent, of the clustered index."],
    ["Clustered index in one sentence?", "The table stored as a B+tree in primary-key order, whole rows in the leaves (InnoDB, SQL Server; Oracle calls it an index-organized table)."],
    ["Page reads for one row by primary key, in the lab?", "PostgreSQL 4 buffers (3 index levels + 1 heap page); InnoDB 3 page requests (the row is in the clustered leaf)."],
    ["Why does a wide primary key hurt in InnoDB?", "It is copied into every secondary index entry: idx_customer had 1,078 leaf pages with a bigint key, 2,866 with a char(36) UUID."],
    ["Bitmap heap scan: what does it fix, what does it lose?", "It visits each heap page once, in page order, instead of once per row. It loses the index order and can go lossy past work_mem."],
    ["Two numbers that decide index scan vs seq scan?", "Selectivity (share of rows matching) and correlation (how well the column follows the physical row order)."],
    ["Why can an index-only scan still read the table in PostgreSQL?", "Index entries carry no visibility; the heap is skipped only for pages the visibility map marks all-visible, which VACUUM sets."],
    ["What did updating 1% of rows do to index-only scans in the lab?", "Cleared all-visible on 68% of pages; heap fetches went 0 → 34,742 and time 7 ms → about half a second until the next VACUUM."],
    ["Hash vs B-tree in PostgreSQL?", "Hash: equality only, one column, no unique. Smaller only for long keys (URLs: 32 vs 127 MB); on customer_id it was 134 MB vs 44 MB."],
    ["jsonb_ops vs jsonb_path_ops?", "path_ops: hashed path+value entries, about half the size and faster for @>, but no key-exists (?). jsonb_ops serves both."],
    ["Does a GIN index on attrs serve attrs->>'country' = 'IS'?", "No. ->> = is not a GIN operator. Use @> or a B-tree expression index on (attrs->>'country')."],
    ["What is BRIN good for?", "Huge append-only tables queried by ranges of a column that follows insertion order: 32 kB vs 107 MB for the B-tree on placed_at."],
    ["What enforces 'no two bookings of a room overlap'?", "An exclusion constraint on a GiST index: EXCLUDE USING gist (room WITH =, during WITH &&), with btree_gist for the equality."],
    ["Write cost of indexes, in the lab?", "500,000 inserts: 0.76 s with only a primary key, 6.4–6.8 s into an empty table with nine indexes, 16.4 s into the 5-million-row table."],
    ["What is a HOT update?", "An update that adds no index entries: no indexed column changes and the new version fits on the same heap page. Needs free space (fillfactor)."]
  ];

  const QS = [
    { id: "ix-1", type: "single", diff: 1,
      stem: "<p>In PostgreSQL, what does the leaf entry of <code>orders_pkey</code> hold for order 4242424?</p>",
      options: [
        ["The key and the heap address (TID) of the row, here (61972, 40)", "Correct. All PostgreSQL indexes point to heap tuples by TID; the row lives in the heap."],
        ["The whole row, because the primary key is clustered", "That is InnoDB. PostgreSQL has no clustered primary key; CLUSTER only reorders the heap once."],
        ["The key and the primary key of the row", "That is an InnoDB secondary index entry."],
        ["The key and a hash of the row", "No index stores a row hash; a hash index stores a hash of the key."]
      ], correct: [0],
      explain: "<p>That is why a primary-key lookup cost 4 buffers in the lab: three index levels and one heap page.</p>" },
    { id: "ix-2", type: "single", diff: 2,
      stem: "<p>In the lab, fetching all columns of one customer's 10 orders through <code>idx_customer</code> took 50 InnoDB page requests, but only 10 when the query needed just the id. Why?</p>",
      options: [
        ["The index has more levels when more columns are requested", "The index is the same in both queries."],
        ["For all columns, each of the 10 rows needs a descent of the clustered index; the id is already in the secondary entry", "Correct. The secondary entry holds the primary key, so a covering query stops there (EXPLAIN: Using index)."],
        ["The second query was served from the adaptive hash index", "The adaptive hash index is off by default in 8.4, and the counts were stable across runs."],
        ["MySQL caches the result of the first query", "MySQL 8 has no query cache; the second count is lower because less work was done."]
      ], correct: [1],
      explain: "<p>About 5 requests per row: one in the secondary leaf plus a 3–4 page descent of the clustered index.</p>" },
    { id: "ix-3", type: "single", diff: 2,
      stem: "<p>The same secondary index on <code>customer_id</code> had 1,078 leaf pages in a table keyed by <code>bigint</code> and 2,866 in one keyed by <code>char(36)</code> UUIDs, both rebuilt. What explains the difference?</p>",
      options: [
        ["UUID keys arrive in random order and split pages", "Both tables were rebuilt with ALTER TABLE … FORCE, which removes the effect of insert order."],
        ["InnoDB compresses bigint keys", "No compression was enabled."],
        ["Each secondary entry carries the primary key: 36 bytes instead of 8", "Correct. The primary key's width is paid in every secondary index of an InnoDB table."],
        ["The UUID table has more rows", "Both hold the same 1,000,000 rows."]
      ], correct: [2],
      explain: "<p>Random-order splits are a second, separate cost of random keys (lesson I.3); the rebuild isolates the width.</p>" },
    { id: "ix-4", type: "single", diff: 2,
      stem: "<p>For 1% of rows on the random <code>total_cents</code> column, a plain index scan touched 50,269 buffers and a bitmap scan 36,519. Why fewer for the bitmap scan?</p>",
      options: [
        ["The bitmap index is smaller than the B-tree", "There is no separate bitmap index; the bitmap is built in memory from the same B-tree."],
        ["The bitmap scan skips rows that are not visible", "Both scans return the same 50,195 rows."],
        ["The bitmap scan reads pages in parallel", "Parallel workers were disabled for these runs."],
        ["It sorts the TIDs by page and reads each heap page once; the index scan revisits pages that hold several matches", "Correct. 50,195 matches sit on 36,352 distinct pages; the index scan fetched pages in key order, again and again."]
      ], correct: [3],
      explain: "<p>The price is the index order: a bitmap scan cannot return rows sorted by the key.</p>" },
    { id: "ix-5", type: "single", diff: 2,
      stem: "<p>The planner chose an index scan for half of the table filtered on <code>placed_at</code>, but a sequential scan for half filtered on <code>total_cents</code>. What makes the difference?</p>",
      options: [
        ["placed_at has a B-tree and total_cents does not", "Both columns have B-tree indexes."],
        ["Correlation: placed_at follows the physical row order (1.0), so matching rows are packed into few pages", "Correct. Half the table through the placed_at index was about 43,450 buffers, less than the 73,040-page sequential scan."],
        ["Timestamps compare faster than integers", "Comparison cost is negligible next to page reads."],
        ["The placed_at index is unique", "Uniqueness does not change how many pages the matches occupy."]
      ], correct: [1],
      explain: "<p>On total_cents, half the rows are spread over every page: a forced index scan touched 2.5 million buffers and took 7.7 s against 0.43 s for the sequential scan.</p>" },
    { id: "ix-6", type: "single", diff: 3,
      stem: "<p>An index-only scan ran in 7 ms after <code>VACUUM</code>. After an <code>UPDATE</code> touched every 100th row, the same query took about half a second with no plan change. What happened?</p>",
      options: [
        ["The index became bloated with dead entries", "Some entries were added, but the plan output shows the cause directly: Heap Fetches."],
        ["Statistics went stale", "The plan did not change; only its cost at run time did."],
        ["The update cleared the all-visible bit on 68% of pages, so 34,742 index entries needed a heap check", "Correct. Each page holds about 68 rows, so 1% of rows spread out touched most pages."],
        ["Index-only scans need a REINDEX after updates", "A VACUUM restores them: after it, the lab measured 7 ms again."]
      ], correct: [2],
      explain: "<p>Watch Heap Fetches in EXPLAIN ANALYZE, and vacuum tables that rely on index-only scans more often.</p>" },
    { id: "ix-7", type: "single", diff: 2,
      stem: "<p>Queries filter <code>attrs @&gt; '{\"country\": \"IS\", \"channel\": \"app\"}'</code> and never test whether a key exists. Which index fits best?</p>",
      options: [
        ["A B-tree on attrs", "A B-tree compares whole jsonb values; it cannot answer containment."],
        ["A GIN index with the default jsonb_ops", "Works (5,437 buffers, 38 ms in the lab), but larger and slower than the alternative for @> only."],
        ["A hash index on attrs", "Equality of whole documents only."],
        ["A GIN index with jsonb_path_ops", "Correct. Hashed path+value entries: 13 MB instead of 29 MB, and 2,781 buffers, 9 ms for this query."]
      ], correct: [3],
      explain: "<p>Choose jsonb_ops only when key-existence operators (?, ?|, ?&amp;) are also needed.</p>" },
    { id: "ix-8", type: "single", diff: 2,
      stem: "<p>Two GIN indexes exist on <code>attrs</code>. Why did <code>WHERE attrs-&gt;&gt;'country' = 'IS'</code> run as a sequential scan once the expression index was dropped?</p>",
      options: [
        ["The planner thought 9,978 rows were too many", "With the expression index it chose a bitmap scan for the same rows."],
        ["-&gt;&gt; followed by = is not an operator of either GIN operator class, so neither index applies", "Correct. Rewrite as @&gt; '{\"country\": \"IS\"}' or keep a B-tree on the expression."],
        ["GIN indexes are disabled inside transactions", "They are not; the drop was in a transaction only so it could be rolled back."],
        ["The GIN indexes needed a VACUUM first", "Vacuum affects the pending list and visibility, not which operators an index serves."]
      ], correct: [1],
      explain: "<p>An index is used only for the operators its operator class declares. Same meaning to a person, different operator to the planner.</p>" },
    { id: "ix-9", type: "single", diff: 2,
      stem: "<p>A BRIN index on the random <code>total_cents</code> column is 32 kB. What happens to a filter for 1% of the rows?</p>",
      options: [
        ["It reads every page: each 128-page range spans almost all values, so all ranges match", "Correct. Lossy blocks 73,754, rows rechecked 4,949,805, slower than a sequential scan."],
        ["It finds the rows in a few milliseconds, like on placed_at", "BRIN works on placed_at only because values follow the physical order."],
        ["PostgreSQL refuses to create BRIN on a non-correlated column", "It creates it; the planner simply avoids using it."],
        ["It falls back to the B-tree automatically", "It is a separate index; the planner chooses between them by cost."]
      ], correct: [0],
      explain: "<p>Check pg_stats.correlation before choosing BRIN.</p>" },
    { id: "ix-10", type: "single", diff: 3,
      stem: "<p>500,000 inserts took 0.8 s with only a primary key, about 6.6 s into an empty table with nine indexes, and 16.4 s into the 5-million-row table with the same nine. What explains the last jump?</p>",
      options: [
        ["The big table needed more WAL per row", "WAL per index entry is about the same; the difference is reads."],
        ["Index builds were triggered by the insert", "Inserts maintain existing indexes; nothing is rebuilt."],
        ["Lock contention with autovacuum", "Autovacuum was off for orders in the lab."],
        ["The random-key indexes no longer fit in 128 MB of shared buffers, so most inserts read and write a random leaf page", "Correct. Keys that grow with time hit the rightmost leaf, which stays cached; random keys do not."]
      ], correct: [3],
      explain: "<p>Insert latency that grows with table size, at the same traffic, is a sign of indexes outgrowing memory.</p>" }
  ];

  const OES = [
    { id: "ix-oe-1", code: "C", label: "Comparison", diff: 2,
      prompt: "Clustered vs non-clustered index: explain the difference and its consequences.",
      model: "<h4>Middle answer</h4><p>A clustered index stores the table itself in index order: in InnoDB the primary-key B+tree holds whole rows in its leaves, so there is one per table. A non-clustered (secondary) index is a separate structure with the key and a pointer to the row. In InnoDB that pointer is the primary key, so a lookup by a secondary key descends two trees. PostgreSQL has no clustered index: every index, the primary key included, points to the heap by physical address (TID).</p>",
      must: ["Clustered = rows stored in the index's leaves, one per table.", "InnoDB secondary entries hold the primary key; lookup = two descents.", "PostgreSQL: heap + indexes with TIDs; all indexes are secondary."],
      nice: ["Covering queries skip the second descent (Using index)."],
      senior: [
        "Numbers: PK lookup 3 InnoDB page requests vs 4 PostgreSQL buffers; 10 rows via secondary 50 requests, 10 when covering.",
        "Wide primary keys widen every InnoDB secondary index (1,078 vs 2,866 leaf pages for bigint vs char(36)); random keys split the table itself.",
        "Updates: InnoDB touches only indexes on changed columns; PostgreSQL writes every index unless HOT, which needs free space on the page (only 1,078 of 50,000 updates were HOT at fillfactor 100).",
        "Range scans by primary key are contiguous in InnoDB; PostgreSQL's CLUSTER is a one-time reorder."
      ],
      flags: ["Says PostgreSQL clusters by primary key.", "Thinks a table can have several clustered indexes."],
      follow: ["Why might you avoid a UUIDv4 primary key in MySQL?", "What is a HOT update?"] },
    { id: "ix-oe-2", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Which index would you create for a JSONB containment filter like attrs @> '{\"country\": \"IS\"}'?",
      model: "<h4>Middle answer</h4><p>A GIN index on the column. If the queries only use @&gt;, the jsonb_path_ops operator class: it stores one hashed entry per path and value, so it is smaller and faster than the default. If they also test whether keys exist (?), the default jsonb_ops. If the filter is on one known key by equality or range, a B-tree expression index on (attrs-&gt;&gt;'country') is smaller and also serves sorting; then the query must use that same expression.</p>",
      must: ["GIN for containment.", "jsonb_path_ops vs jsonb_ops by operators used.", "Expression B-tree for one extracted key; query must match."],
      nice: ["GIN never serves ORDER BY."],
      senior: [
        "Numbers: path_ops 13 MB vs jsonb_ops 29 MB; two-key containment 2,781 vs 5,437 buffers (9 vs 38 ms); without an index, 0.85 s.",
        "Operator mismatch: -&gt;&gt; = cannot use GIN; the lab got a sequential scan with two GIN indexes present.",
        "Write cost: one GIN entry per key and value; fastupdate pending list trades insert cost for search cost and occasional merge spikes.",
        "If one key is filtered constantly, promote it to a real (or generated) column with a B-tree and statistics the planner understands."
      ],
      flags: ["Suggests a B-tree on the whole jsonb column.", "Does not mention which operators the queries use."],
      follow: ["How would you index a substring search on a name?", "Why can't GIN return rows in order?"] },
    { id: "ix-oe-3", code: "W", label: "Why / mechanism", diff: 3,
      prompt: "EXPLAIN shows an Index Only Scan, but the query is slow and Heap Fetches is high. Explain and fix it.",
      model: "<h4>Middle answer</h4><p>PostgreSQL index entries do not record whether a row version is visible, so an index-only scan must check the heap for every page that is not marked all-visible in the visibility map. VACUUM sets those bits; any change to a page clears its bit. High Heap Fetches means many pages changed since the last vacuum. Fix: vacuum the table, and make autovacuum run more often on it.</p>",
      must: ["Index entries carry no visibility.", "Visibility map, all-visible bits, set by VACUUM, cleared by changes.", "Fix with VACUUM / per-table autovacuum settings."],
      nice: ["Check pg_class.relallvisible against relpages."],
      senior: [
        "Lab: 0 heap fetches and 7 ms after VACUUM; updating every 100th row cleared 68% of pages: 34,742 heap fetches, about half a second.",
        "Spread-out changes hurt most: 1% of rows at random clears about half of the pages with 68 rows per page.",
        "Default autovacuum triggers at 20% changed (capped at 100 million in PostgreSQL 18), plus insert-based triggers since 13: lower scale factors on large tables.",
        "InnoDB has an equivalent: covering reads fall back to the clustered row when the secondary page was changed by a too-recent transaction."
      ],
      flags: ["Suggests REINDEX.", "Blames the planner's statistics."],
      follow: ["Why does an append-only table also need vacuum?", "What else does the visibility map enable?"] },
    { id: "ix-oe-4", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Why does PostgreSQL sometimes ignore an index and scan the whole table?",
      model: "<h4>Middle answer</h4><p>Because it estimates the sequential scan is cheaper. When many rows match, an index scan fetches heap pages in random order, often the same page many times, while a sequential scan reads every page once in order. The break-even depends on selectivity and on correlation: for a column in the same order as the rows, the index stays cheap for a large share; for a random column, a few percent.</p>",
      must: ["Cost-based choice, not a bug.", "Selectivity: share of rows.", "Correlation with physical order."],
      nice: ["Bitmap scans sit between: each page once, in page order."],
      senior: [
        "Lab: random column at 50%: forced index scan 2.5 million buffers, 7.7 s vs 0.43 s sequential; correlated placed_at at 50%: index scan 43,450 buffers, chosen.",
        "Bitmap scans at 5% already touched 97% of pages; sequential scans were faster from there.",
        "Other reasons: the predicate doesn't match the index's operators or expression (attrs->>'country' vs GIN), a function wraps the column, type mismatch, stale statistics (II.3).",
        "Verify with EXPLAIN (ANALYZE, BUFFERS) and compare buffers, not just time; force alternatives with enable_* settings only to test."
      ],
      flags: ["Says the planner is wrong whenever it skips an index.", "Recommends forcing indexes in production."],
      follow: ["What is correlation in pg_stats?", "When is a bitmap scan chosen?"] },
    { id: "ix-oe-5", code: "D", label: "Design / debugging", diff: 3,
      prompt: "An events table gets 50 million rows a day and is queried by time range and by user. Which indexes, and why?",
      model: "<h4>Middle answer</h4><p>For time ranges, rows arrive in time order, so a BRIN index on the timestamp is tiny and cheap to maintain, and fits range queries well; a B-tree also works but is large and costs more on every insert. For per-user queries, a B-tree on (user_id, created_at) serves 'this user's recent events'. Keep the number of indexes small, because every insert pays for each one.</p>",
      must: ["BRIN (or B-tree) on the time column, justified by insertion order.", "B-tree on user (with time) for per-user queries.", "Mention write cost per index."],
      nice: ["Partition by time so old partitions can be dropped instead of deleted."],
      senior: [
        "Numbers from the lab: BRIN 32 kB vs B-tree 107 MB on 5 million rows; one day: B-tree 529 buffers, BRIN 384 pages on a pristine table.",
        "Write cost: a random-key B-tree added about 0.8 s per 500,000 inserts in memory, and far more once the index outgrows cache; the time-ordered one 0.18 s; BRIN nothing measurable.",
        "Updates and deletes that leave free space erode BRIN (666 pages after a 1% update); keep the table append-only or partitioned.",
        "Per-user index keys are random: watch insert latency as it grows; partitioning by time keeps each active index small."
      ],
      flags: ["Indexes every column 'just in case'.", "Picks BRIN without checking physical order."],
      follow: ["What breaks BRIN?", "How do you drop a day of data quickly?"] }
  ];

  const WRONG = [
    ["An index always makes a query faster.", "For a large share of rows on a random column, an index scan is far slower: 7.7 s vs 0.43 s at 50% in the lab. The planner skips it on purpose."],
    ["The primary key is the clustered index in every database.", "In InnoDB, yes. PostgreSQL stores rows in a heap and every index, the primary key included, points to it by TID."],
    ["An index-only scan never touches the table.", "In PostgreSQL it checks the heap for every page not marked all-visible: 34,742 heap fetches after a 1% update."],
    ["Hash indexes are faster for equality, so use them for IDs.", "In PostgreSQL a B-tree with deduplication was 44 MB vs 134 MB for hash on customer_id, and it also serves ranges, sorting and uniqueness."],
    ["A GIN index on a JSONB column covers every JSONB query.", "Only its operators: @> and ? (jsonb_ops). attrs->>'country' = 'IS' ignored two GIN indexes."],
    ["BRIN is a smaller B-tree.", "It stores one min/max summary per 128 pages and helps only when values follow the physical order; on a random column it read every page."],
    ["Indexes are free to add; only writes to the table cost.", "Every index is written on every insert: 0.76 s with one index vs 16.4 s with nine on a 5-million-row table."],
    ["UUID primary keys are fine everywhere because they are unique.", "In InnoDB the key is copied into every secondary index (2.7 times larger idx_customer) and random keys split the table itself."],
    ["VACUUM is only about disk space.", "It also sets the visibility map that makes index-only scans skip the heap."]
  ];

  Course.lesson({
    id: "m02-l01", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      /* lookup stepper */
      const lkReset = () => { lkN = 0; renderLK(); };
      segInit("lkE", lkE, v => { lkE = v; lkReset(); });
      segInit("lkQ", lkQ, v => { lkQ = v; lkReset(); });
      $("#lkNext").addEventListener("click", () => { lkN = Math.min(lkCase().steps.length, lkN + 1); renderLK(); });
      $("#lkAll").addEventListener("click", () => { lkN = lkCase().steps.length; renderLK(); });
      $("#lkReset").addEventListener("click", lkReset);
      renderLK();
      /* access paths */
      segInit("apC", apC, v => { apC = v; renderAP(); });
      segInit("apF", apF, v => { apF = v; renderAP(); });
      renderAP();
      /* visibility map */
      segInit("vmS", vmS, v => { vmS = v; renderVM(); });
      $("#vmP").value = vmP;
      $("#vmP").addEventListener("input", e => { vmP = Number(e.target.value); renderVM(); });
      renderVM();
      /* index chooser */
      $("#icQ").innerHTML = IC.map((c, i) => '<button type="button" data-v="' + i + '">' + esc(c.q) + "</button>").join("");
      segInit("icQ", icQ, v => { icQ = v; renderIC(); });
      renderIC();
      /* write cost */
      $("#wcCtl").innerHTML = WC.map(w => '<label class="check"><input type="checkbox" data-w="' + w[0] + '"> ' + esc(w[1]) + "</label>").join("");
      $("#wcCtl").addEventListener("change", e => { const w = e.target.dataset.w; if (!w) return; if (e.target.checked) wcOn.add(w); else wcOn.delete(w); renderWC(); });
      renderWC();
      Course.onTheme(() => renderLK());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
