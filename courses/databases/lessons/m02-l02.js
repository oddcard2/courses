/* Lesson II.2 (m02-l02): Designing indexes.
 * Widgets: leftmost prefix on a sorted index (lp, computed on 24 sample entries), five ways to answer the hook query (ho),
 * covering indexes (cv), the LIMIT trap (tr), HOT update meter (hm), index design review (dr).
 * Every number comes from PostgreSQL 18.7 and MySQL 8.4.13 runs on 2026-12-19 (Docker, 4 vCPU VM, default settings).
 * ho: hook query with exactly one index (others dropped in a rolled-back transaction), third run, default settings.
 * cv: the three customer_id indexes, one at a time, third run. tr: the queue query before and after CREATE INDEX on created_at.
 * hm: 50,000 pgbench single-row updates on fresh 200,000-row tables, no checkpoint between setup and run, two runs averaged.
 * dr: each query with each index alone, max_parallel_workers_per_gather = 0, estimated total cost from EXPLAIN plus actual
 *     buffers and time; the widget picks the lowest estimated cost among the ticked indexes, as the planner does
 *     (checked against real runs for several combinations). */
(function () {
  const { $, css, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function ms(t) { return t >= 1000 ? (t / 1000).toFixed(2) + " s" : (t >= 10 ? (Math.round(t * 10) / 10) : t) + " ms"; }
  function logPct(v, max) { return Math.max(2, Math.min(100, 100 * Math.log10(1 + v) / Math.log10(1 + max))); }

  /* ---------------------------------------------------------------- leftmost prefix (lp), computed */
  const LP_ROWS = [["delivered", 1], ["refunded", 1], ["shipped", 2], ["delivered", 2], ["delivered", 3], ["refunded", 3],
    ["shipped", 4], ["delivered", 4], ["refunded", 5], ["delivered", 5], ["shipped", 6], ["delivered", 6], ["refunded", 7],
    ["delivered", 7], ["shipped", 8], ["delivered", 8], ["refunded", 9], ["delivered", 9], ["shipped", 10], ["delivered", 10],
    ["refunded", 11], ["delivered", 11], ["shipped", 12], ["refunded", 12]].map(r => ({ status: r[0], day: r[1] }));
  /* A query: eq (column -> value), range (column -> minimum, exclusive), order (column or null). */
  const LP_Q = [
    { eq: { status: "refunded" }, range: {}, order: null },
    { eq: { status: "refunded" }, range: { day: 4 }, order: "day" },
    { eq: {}, range: { day: 8 }, order: "day" },
    { eq: { day: 6 }, range: {}, order: null }
  ];
  const LP_I = [["status", "day"], ["day", "status"]];
  let lpI = 0, lpQ = 1;
  function lpOk(q, r, c) {
    if (c in q.eq) return r[c] === q.eq[c];
    if (c in q.range) return r[c] > q.range[c];
    return true;
  }
  function lpSim() {
    const cols = LP_I[lpI], q = LP_Q[lpQ], skip = $("#lpSkip").checked;
    const rows = LP_ROWS.slice().sort((a, b) => (a[cols[0]] < b[cols[0]] ? -1 : a[cols[0]] > b[cols[0]] ? 1 : 0) || (a[cols[1]] < b[cols[1]] ? -1 : a[cols[1]] > b[cols[1]] ? 1 : 0));
    const c0 = cols[0], c1 = cols[1];
    const read = new Set(), seeks = new Set();
    let searches = 1, mode;
    const hasCond = (c) => (c in q.eq) || (c in q.range);
    const scanFrom = (pred) => { let first = true; rows.forEach((r, i) => { if (pred(r)) { read.add(i); if (first) { seeks.add(i); first = false; } } }); };
    if (c0 in q.eq) {
      /* seek on the leading equality, narrow further by the second column if it has a condition */
      scanFrom(r => r[c0] === q.eq[c0] && (c1 in q.eq ? r[c1] === q.eq[c1] : c1 in q.range ? r[c1] > q.range[c1] : true));
      mode = c1 in q.eq || c1 in q.range ? "One seek on both columns, then a contiguous run." : "One seek on the first column, then a contiguous run.";
    } else if (c0 in q.range) {
      scanFrom(r => r[c0] > q.range[c0]);
      mode = hasCond(c1) ? "One seek on the range of the first column; the second column is only checked inside that run." : "One seek on the range, then a contiguous run.";
    } else if (skip && hasCond(c1)) {
      const vals = [...new Set(rows.map(r => r[c0]))];
      searches = vals.length;
      vals.forEach(v => scanFrom(r => r[c0] === v && lpOk(q, r, c1)));
      mode = "Skip scan: no condition on the first column, so one search per distinct " + c0 + " (" + vals.length + " searches).";
    } else {
      rows.forEach((r, i) => read.add(i)); seeks.add(0);
      mode = "No condition on the first column and no skip scan: the whole index is read (or the table is scanned instead).";
    }
    const hits = [];
    rows.forEach((r, i) => { if (read.has(i) && lpOk(q, r, "status") && lpOk(q, r, "day")) hits.push(i); });
    let sorted = true;
    if (q.order) for (let k = 1; k < hits.length; k++) if (rows[hits[k]][q.order] < rows[hits[k - 1]][q.order]) sorted = false;
    return { rows, read, seeks, hits: new Set(hits), searches, mode, sorted, order: q.order };
  }
  function renderLP() {
    const s = lpSim();
    $("#lpGrid").innerHTML = s.rows.map((r, i) => {
      const cls = s.hits.has(i) ? "lp-hit" : s.read.has(i) ? "lp-read" : "";
      const first = LP_I[lpI][0] === "status" ? "<b>" + r.status + "</b>day " + r.day : "<b>day " + r.day + "</b>" + r.status;
      return '<div class="' + cls + (s.seeks.has(i) ? " lp-seek" : "") + '">' + first + (s.seeks.has(i) ? " <i>&#9654; seek</i>" : "") + "</div>";
    }).join("");
    const sortTxt = !s.order ? "not asked" : s.sorted ? "no: already in order" : "yes: rows come out grouped by status";
    $("#lpOut").innerHTML = kpi("Entries read", s.read.size + " of 24") + kpi("Rows returned", s.hits.size) +
      kpi("Index searches", s.searches) + kpi("Sort step needed", sortTxt) +
      '<div class="kpi" style="grid-column:1/-1"><span class="k">How the index is used</span><span class="s" style="font-size:.9rem;color:var(--ink)">' + esc(s.mode) + "</span></div>";
  }

  /* ---------------------------------------------------------------- hook query, five indexes (ho), recorded */
  const HO_NAMES = ["No index (table scan)", "status", "created_at", "(created_at, status)", "(status, created_at)"];
  /* [buffers, ms, plan, what happened] */
  const HO = [
    { why: "Refunded orders are 0.5% of rows, spread over the whole year. Starting from the date means walking past about 200 other orders per refunded one; starting from the status reads only refunded orders.",
      rows: [[26743, 41.2, "Parallel Seq Scan + top-N sort", "1,991,733 rows read and discarded; 8,268 kept and sorted"],
        [8409, 9.17, "Index Scan on status + top-N sort", "reads all 10,010 refunded rows, 1,742 too old, sorts 8,268 to keep 50"],
        [176, 0.91, "Index Scan on created_at, status filtered in the table", "10,676 rows fetched and discarded before 50 matched"],
        [110, 0.32, "Index Scan, status checked inside the index", "about 10,700 entries walked, the table read only for matches"],
        [46, 0.10, "Index Scan, one seek", "50 entries, all matches, already in date order"]] },
    { why: "Since December 12, half of all orders are pending, so any index that walks forward from the date finds 50 pending ones almost at once. All plans with created_at in front look excellent here.",
      rows: [[26743, 46.3, "Parallel Seq Scan + top-N sort", "1,993,632 rows read and discarded"],
        [281, 1.78, "Index Scan on status + top-N sort", "reads all 9,972 pending rows, 3,604 too old, sorts 6,368"],
        [5, 0.055, "Index Scan on created_at, status filtered in the table", "only 61 rows discarded"],
        [18, 0.093, "Index Scan, status checked inside the index", "about 110 entries walked"],
        [5, 0.065, "Index Scan, one seek", "50 entries, all matches"]] },
    { why: "Delivered is 79% of all orders. The status index alone is useless (the planner scans the table instead), but walking forward from the date finds a delivered order four times in five.",
      rows: [[26743, 105.4, "Parallel Seq Scan + top-N sort", "1,312,045 rows kept, sorted for the top 50"],
        [26743, 101.6, "Planner ignores the index: Parallel Seq Scan", "reading 79% of rows through an index would be slower"],
        [4, 0.063, "Index Scan on created_at, status filtered in the table", "10 rows discarded"],
        [16, 0.083, "Index Scan, status checked inside the index", "about 60 entries walked"],
        [5, 0.059, "Index Scan, one seek", "50 entries, all matches"]] },
    { why: "Every pending order is in the last four days. Starting from March 1 means walking past 1.6 million orders of other statuses first. The single-column created_at index is now slower than scanning the table: the same index, the same query, a different parameter.",
      rows: [[26743, 48.6, "Parallel Seq Scan + top-N sort", "1,990,029 rows read and discarded"],
        [281, 2.32, "Index Scan on status + top-N sort", "reads and sorts all 9,972 pending rows"],
        [26356, 219, "Index Scan on created_at, status filtered in the table", "1,640,204 rows fetched and discarded before the first pending order"],
        [7916, 32.4, "Index Scan, status checked inside the index", "1.6 million entries walked in the index"],
        [5, 0.058, "Index Scan, one seek", "50 entries, all matches"]] }
  ];
  let hoP = 0;
  function renderHO() {
    const c = HO[hoP], best = Math.min(...c.rows.map(r => r[0])), seqMs = c.rows[0][1];
    $("#hoRows").innerHTML = c.rows.map((r, i) => {
      const cls = r[0] === best ? " dx-best" : (i > 0 && r[1] > seqMs ? " dx-trap" : "");
      const badge = r[0] === best ? '<span class="fm-badge">best</span>' : (i > 0 && r[1] > seqMs ? '<span class="fm-badge">slower than no index</span>' : "");
      return '<div class="ap-row' + cls + '"><div class="ap-name"><b>' + esc(HO_NAMES[i]) + "</b>" + badge + '<span class="ap-sub">' + esc(r[2]) + '</span></div><div class="ap-bar"><i' + (cls === " dx-trap" ? ' class="wc-x"' : "") + ' style="width:' + logPct(r[0], 26743).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + nf(r[0]) + " buf</span><span>" + ms(r[1]) + '</span></div><div class="ap-sub" style="grid-column:1/-1">' + esc(r[3]) + "</div></div>";
    }).join("");
    $("#hoWhy").innerHTML = "<b>Why.</b> " + esc(c.why);
  }

  /* ---------------------------------------------------------------- covering indexes (cv), recorded */
  const CV_IDX = [
    { name: "customer_id", sql: "CREATE INDEX o_cust ON orders (customer_id);", size: "18 MB" },
    { name: "customer_id INCLUDE (created_at, total_cents)", sql: "CREATE INDEX o_cust_inc ON orders (customer_id) INCLUDE (created_at, total_cents);", size: "77 MB" },
    { name: "(customer_id, created_at, total_cents)", sql: "CREATE INDEX o_cust_key ON orders (customer_id, created_at, total_cents);", size: "77 MB" }
  ];
  /* per query, per index: [plan, buffers, ms, sort, table pages read] */
  const CV = [
    { sql: "SELECT created_at, total_cents FROM orders WHERE customer_id = 4242;",
      r: [["Bitmap Heap Scan", 11, 0.092, false, "8 table pages"], ["Index Only Scan", 4, 0.064, false, "Heap Fetches: 0"], ["Index Only Scan", 4, 0.065, false, "Heap Fetches: 0"]] },
    { sql: "SELECT sum(total_cents) FROM orders WHERE customer_id BETWEEN 1 AND 2000;",
      r: [["Bitmap Heap Scan", 14124, 18.5, false, "14,099 table pages"], ["Index Only Scan", 102, 2.42, false, "Heap Fetches: 0"], ["Index Only Scan", 102, 2.47, false, "Heap Fetches: 0"]] },
    { sql: "SELECT created_at, total_cents FROM orders WHERE customer_id = 4242 ORDER BY created_at DESC LIMIT 3;",
      r: [["Bitmap Heap Scan + top-N sort", 14, 0.091, true, "8 table pages, 8 rows sorted"], ["Index Only Scan + top-N sort", 4, 0.035, true, "8 entries sorted to keep 3"], ["Index Only Scan Backward", 4, 0.055, false, "reads 3 entries, already in order"]] }
  ];
  let cvQ = 0;
  function renderCV() {
    const c = CV[cvQ], best = Math.min(...c.r.map(r => r[1] + (r[3] ? 0.5 : 0)));
    $("#cvCards").innerHTML = c.r.map((r, i) => {
      const isBest = r[1] + (r[3] ? 0.5 : 0) === best;
      return '<div class="fm-card ' + (isBest ? "fm-ok" : r[1] > 1000 ? "fm-extra" : "fm-grow") + '"><div class="fm-top"><b>' + esc(CV_IDX[i].name) + '</b><span class="fm-badge">' + CV_IDX[i].size + "</span></div><p>" + esc(r[0]) + "</p><p><b>" + nf(r[1]) + "</b> buffers &middot; " + ms(r[2]) + "</p><p class=\"small muted\">" + esc(r[4]) + (r[3] ? " &middot; sort step" : " &middot; no sort") + "</p></div>";
    }).join("");
    $("#cvSql").innerHTML = "<b>Query.</b> <code>" + esc(c.sql) + "</code><br><b>Indexes.</b> " + CV_IDX.map(x => "<code>" + esc(x.sql) + "</code>").join("<br>");
  }

  /* ---------------------------------------------------------------- LIMIT trap (tr), recorded */
  const TR = [
    { k: [["Plan", "status index + sort"], ["Estimated cost", "20,300"], ["Buffers", "281"], ["Time", "2.0 ms"]],
      why: "Only the index on <code>status</code> can help. PostgreSQL reads all 9,972 pending entries (they sit together in that index), fetches their rows, sorts by <code>created_at</code> and returns the oldest 20." },
    { k: [["Estimated pending rows", "10,467"], ["Expected rows walked", "about 3,800"], ["Estimated cost", "160"], ["vs status plan", "20,300"]],
      why: "With an index on <code>created_at</code>, a new plan exists: walk the dates from the oldest and stop at the 20th pending order. The statistics say 10,467 of 2 million rows are pending (1 in 191), and nothing says when they were created, so the planner assumes they are spread evenly and expects 20 matches within about 3,800 rows. Estimated cost 160 beats 20,300, so it switches." },
    { k: [["Plan", "created_at index + filter"], ["Rows discarded", "1,980,016"], ["Buffers", "31,813"], ["Time", "241 ms"]],
      why: "All pending orders were created in the last four days, at the far end of the index. The scan fetches and discards 1,980,016 older orders before it finds the first pending one: 120 times slower than before, from an index that was added for a different query." },
    { k: [["Partial index", "240 kB, 3 buffers"], ["Its time", "0.028 ms"], ["(status, created_at)", "76 MB, 4 buffers"], ["Its time", "0.046 ms"]],
      why: "Both fixes make the cheap plan also the correct one, without relying on how the rows are spread. <code>ON orders (created_at) WHERE status = 'pending'</code> holds only the queue; <code>(status, created_at)</code> serves every status and also the hook query, but it is 300 times larger and a generic plan can use it." }
  ];
  let trS = 0;
  function renderTR() {
    const svg = $("#trSvg"); svg.replaceChildren();
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), surf = css("--sunk");
    const X0 = 40, X1 = 640, Y = 70, H = 26, xAt = (f) => X0 + (X1 - X0) * f;
    const t = (x, y, s, fill, size, anchor) => { const e = svgEl("text", { x, y, fill: fill || ink, "font-size": size || 12, "text-anchor": anchor || "start" }); e.textContent = s; svg.appendChild(e); return e; };
    t(X0, 22, trS === 0 ? "No index on created_at yet" : trS === 3 ? "Fix: an index that matches the whole query" : "Index on created_at, oldest order on the left", ink, 13);
    if (trS === 0 || trS === 3) {
      svg.appendChild(svgEl("rect", { x: X0, y: Y, width: X1 - X0, height: H, rx: 4, fill: surf, stroke: line }));
      t(X0 + 8, Y + 17, trS === 0 ? "index on status: entries grouped by status" : "partial index on created_at WHERE status = 'pending'", muted, 11);
      const px = trS === 0 ? xAt(0.62) : X0, pw = trS === 0 ? 60 : 64;
      svg.appendChild(svgEl("rect", { x: px, y: Y - 4, width: pw, height: H + 8, rx: 4, fill: trS === 0 ? "none" : good, "fill-opacity": 0.25, stroke: trS === 0 ? acc : good, "stroke-width": 2 }));
      t(px, Y + H + 22, trS === 0 ? "pending: 9,972 entries, read all, then sort" : "9,972 entries, 240 kB: read 20, already in order", trS === 0 ? acc : good, 12);
    } else {
      svg.appendChild(svgEl("rect", { x: X0, y: Y, width: X1 - X0, height: H, rx: 4, fill: surf, stroke: line }));
      ["Jan", "Mar", "May", "Jul", "Sep", "Nov"].forEach((m, i) => t(xAt(i * 2 / 11.45), Y + H + 16, m, muted, 10, "start"));
      if (trS === 1) {
        for (let i = 0; i < 48; i++) svg.appendChild(svgEl("circle", { cx: xAt((i + 0.5) / 48), cy: Y + H / 2, r: 3, fill: acc }));
        svg.appendChild(svgEl("rect", { x: X0, y: Y - 6, width: Math.max(4, (X1 - X0) * 3822 / 2e6), height: H + 12, fill: "none", stroke: good, "stroke-width": 2 }));
        t(X0, Y - 12, "planner: stop after about 3,800 rows", good, 11);
        t(X0, Y + H + 36, "what the planner assumes: pending orders spread evenly over the year", muted, 11);
      } else {
        for (let i = 0; i < 8; i++) svg.appendChild(svgEl("circle", { cx: xAt(0.991 + i * 0.0011), cy: Y + H / 2, r: 3, fill: acc }));
        const a = svgEl("path", { d: "M" + X0 + "," + (Y - 10) + " L" + (xAt(0.99) - 4) + "," + (Y - 10), stroke: hot, "stroke-width": 2.5, fill: "none", "stroke-dasharray": "6 4" }); svg.appendChild(a);
        t(X0, Y - 16, "actual walk: 1,980,016 rows discarded", hot, 11);
        t(xAt(0.99), Y + H + 36, "pending: Dec 10 to 14", acc, 11, "end");
      }
    }
    const step = TR[trS];
    $("#trOut").innerHTML = step.k.map(k => kpi(k[0], k[1])).join("");
    $("#trWhy").innerHTML = step.why;
  }

  /* ---------------------------------------------------------------- HOT meter (hm), recorded */
  /* [ff][col] -> hot updates of 50,000, WAL MB, heap pages before/after, extra index pages before/after (null = none) */
  const HM = [
    [{ hot: 46389, wal: 9.15, heap: [2667, 2717], ix: null },
     { hot: 0, wal: 15.9, heap: [2667, 2723], ix: [171, 307] },
     { hot: 46405, wal: 14.0, heap: [2667, 2716], ix: [3, 3] }],
    [{ hot: 50000, wal: 8.46, heap: [2942, 2942], ix: null },
     { hot: 0, wal: 15.4, heap: [2942, 2942], ix: [171, 307] },
     { hot: 50000, wal: 12.65, heap: [2942, 2942], ix: [3, 3] }]
  ];
  let hmF = 1, hmC = 0;
  function renderHM() {
    const d = HM[hmF][hmC], pct = 100 * d.hot / 50000, nonhot = 50000 - d.hot, nIdx = hmC === 1 ? 2 : 1;
    $("#hmOut").innerHTML = kpi("HOT updates", nf(d.hot) + " of 50,000", pct.toFixed(1) + "%") +
      kpi("WAL written", d.wal + " MB", "change in pg_current_wal_lsn()") +
      kpi("Table pages", nf(d.heap[0]) + " → " + nf(d.heap[1]), d.heap[1] > d.heap[0] ? "grew: new versions moved to other pages" : "no growth") +
      kpi(hmC === 0 ? "Index entries written" : (hmC === 1 ? "B-tree on last_seen" : "BRIN on last_seen"), hmC === 0 ? nf(nonhot * nIdx) : nf(d.ix[0]) + " → " + nf(d.ix[1]) + " pages",
        hmC === 0 ? "only for the non-HOT updates" : hmC === 1 ? "plus " + nf(nonhot * 2) + " entries over both indexes" : "summaries updated in place");
    const rows = [["HOT share", pct, 100, pct.toFixed(1) + "%", false], ["WAL, MB (max 16)", d.wal, 16, d.wal + " MB", hmC === 1], ["Index entries per update", nonhot ? nIdx * nonhot / 50000 : 0, 2, nonhot ? (nIdx * nonhot / 50000).toFixed(2) : "0", hmC === 1]];
    $("#hmBars").innerHTML = rows.map(r => '<div class="wc-row"><span>' + r[0] + '</span><span class="ap-bar"><i' + (r[4] ? ' class="wc-x"' : "") + ' style="width:' + Math.max(1, 100 * r[1] / r[2]).toFixed(1) + '%"></i></span><span class="wc-v">' + r[3] + "</span></div>").join("");
  }

  /* ---------------------------------------------------------------- design review (dr), recorded */
  const DR_IDX = [
    ["status", "status", 13], ["created", "created_at", 43], ["cs", "(created_at, status)", 75], ["sc", "(status, created_at)", 76],
    ["pending", "created_at WHERE status = 'pending'", 0.24], ["cust", "customer_id", 18],
    ["cinc", "customer_id INCLUDE (created_at, total_cents)", 77], ["ckey", "(customer_id, created_at, total_cents)", 77]
  ];
  const DR_HAS_STATUS = new Set(["status", "cs", "sc", "pending"]);
  /* per query: name, sql, plans {index: [estimated cost, buffers, ms]}; seq = table scan */
  const DR_Q = [
    { name: "Hook query, refunded since March 1", sql: "status = 'refunded' AND created_at > '2026-03-01' ORDER BY created_at LIMIT 50",
      p: { seq: [56917, 26670, 141], status: [17997, 8409, 10.3], created: [489, 176, 0.98], cs: [401, 110, 0.46], sc: [135, 46, 0.12] } },
    { name: "Order queue, oldest 20 pending", sql: "status = 'pending' ORDER BY created_at LIMIT 20",
      p: { seq: [51946, 26670, 155], status: [20300, 281, 2.19], created: [160, 31813, 251], cs: [132, 9545, 40.2], sc: [51.7, 4, 0.046], pending: [1.08, 3, 0.032] } },
    { name: "One customer's orders", sql: "SELECT created_at, total_cents … WHERE customer_id = 4242",
      p: { seq: [51667, 26667, 88], cust: [48, 11, 0.09], cinc: [4.62, 4, 0.058], ckey: [4.62, 4, 0.06] } },
    { name: "Orders in one hour", sql: "created_at >= '2026-06-01' AND created_at < '2026-06-01 01:00'",
      p: { seq: [56667, 26667, 92], created: [16.5, 8, 0.089], cs: [462, 8, 0.098], sc: [805, 55, 0.22] } }
  ];
  const drOn = new Set(["status", "created"]);
  function renderDR() {
    let total = 43;
    DR_IDX.forEach(d => { if (drOn.has(d[0])) total += d[2]; });
    $("#drRows").innerHTML = DR_Q.map(q => {
      let pick = "seq";
      Object.keys(q.p).forEach(k => { if (k !== "seq" && drOn.has(k) && q.p[k][0] < q.p[pick][0]) pick = k; });
      const avail = Object.keys(q.p).filter(k => k === "seq" || drOn.has(k));
      const minBuf = Math.min(...avail.map(k => q.p[k][1]));
      const r = q.p[pick], trap = r[1] > 5 * minBuf;
      const label = pick === "seq" ? "table scan" : DR_IDX.find(d => d[0] === pick)[1];
      const cls = trap ? " dx-trap" : r[1] <= 60 ? " dx-best" : "";
      return '<div class="ap-row' + cls + '"><div class="dr-q"><b>' + esc(q.name) + '</b><span class="ap-sub"><code>' + esc(q.sql) + "</code></span></div>" +
        '<div class="ap-bar"><i' + (trap ? ' class="wc-x"' : "") + ' style="width:' + logPct(r[1], 31813).toFixed(1) + '%"></i></div>' +
        '<div class="ap-num"><span>' + nf(r[1]) + " buf</span><span>" + ms(r[2]) + "</span></div>" +
        '<div class="ap-sub" style="grid-column:1/-1">Planner picks: <b>' + esc(label) + "</b> (estimated cost " + (r[0] < 10 ? r[0] : nf(r[0])) + ")" +
        (trap ? ". You have a better index for this query (" + nf(minBuf) + " buffers), but its estimated cost is higher." : "") + "</div></div>";
    }).join("");
    const st = DR_IDX.filter(d => drOn.has(d[0]) && DR_HAS_STATUS.has(d[0])).length;
    $("#drOut").innerHTML = kpi("Indexes written per insert", drOn.size + 1, "ticked ones plus the primary key") +
      kpi("Total index size", (Math.round(total * 10) / 10) + " MB", "table: 208 MB") +
      kpi("A status change updates", st ? st + " index" + (st > 1 ? "es" : "") + " on status" : "no index on status", st ? "and can never be HOT" : "can be HOT");
  }

  /* ---------------------------------------------------------------- practice data */
  const CARDS = [
    ["How is a composite B-tree on (status, created_at) sorted?", "By status, then by created_at among entries with the same status: one sorted list, like a phone book sorted by surname, then first name."],
    ["The leftmost-prefix rule in one sentence?", "Equality on leading columns plus a range on the next column narrow the scan; conditions on later columns are only checked inside the scanned stretch."],
    ["Column order for equality + sort + range?", "Equality first, then the sort column, then range columns (MongoDB calls it ESR). A range before the sort column breaks the order."],
    ["Index for WHERE status = ? AND created_at > ? ORDER BY created_at LIMIT 50?", "(status, created_at): one seek, 50 entries already in order. Lab: 46 buffers vs 110 for (created_at, status)."],
    ["Why can a single-column created_at index be fast for one status and slow for another?", "It walks dates and filters status. Pending since Dec 12: 5 buffers. Pending since Mar 1: 1.6 million rows discarded, 26,356 buffers, 219 ms."],
    ["Most selective column first?", "Not for equality columns: the seek uses both values either way. Order them by which other queries can use the prefix."],
    ["What is skip scan?", "Using an index without a condition on its first column by searching once per distinct value of it. PostgreSQL 18 (Index Searches in EXPLAIN), MySQL 8.0.13+. Pays only for few distinct values."],
    ["Skip scan in the lab?", "One hour of orders on (status, created_at): PostgreSQL 18 did 11 index searches, 47 buffers; PostgreSQL 17 scanned the table, 26,667 buffers."],
    ["INCLUDE vs extra key columns?", "INCLUDE: payload in leaves only, not sortable or searchable, not part of uniqueness, no deduplication. Key columns: sorted, serve ORDER BY and ranges."],
    ["When is a covering index worth it?", "When the query reads many rows and the table is mostly read and vacuumed: 2,000 customers took 14,124 buffers plain vs 102 covering. The cost: 77 MB vs 18 MB."],
    ["What must a query do to use a partial index?", "Imply the index's WHERE clause in its own text. status = 'pending' does; status = $1 in a generic plan does not."],
    ["Why did a prepared statement ignore the partial index?", "After five executions PostgreSQL may switch to a generic plan, which must work for any parameter value. Lab: 3 buffers custom, 31,813 buffers and 229 ms generic."],
    ["Sargable?", "A predicate the index can search with: the bare column compared to a value. created_at::date = X scanned the table (61 ms); a half-open range used the index (0.9 ms)."],
    ["Why does CREATE INDEX ON t ((created_at::date)) fail?", "Index expressions must be IMMUTABLE; the date of a timestamptz depends on the session's TimeZone. Use (created_at AT TIME ZONE 'UTC')::date."],
    ["Two conditions for a HOT update?", "No indexed column changes (BRIN columns excepted, PostgreSQL 16+), and the new version fits on the same page."],
    ["What did an index on last_seen do to 50,000 updates?", "HOT 100% → 0%, WAL 8.5 → 15 MB, the new index 171 → 307 pages."],
    ["Name four ways a new index can make things worse.", "The planner picks it for a query it serves badly; every write pays for it; updates of its columns stop being HOT; it takes cache from other data."],
    ["How do you test dropping an index in MySQL?", "ALTER INDEX … INVISIBLE: the optimizer ignores it but it is still maintained, so making it visible again is instant."]
  ];

  const QS = [
    { id: "dx-1", type: "single", diff: 1,
      stem: "<p>Which single index serves <code>WHERE status = ? AND created_at &gt; ? ORDER BY created_at LIMIT 50</code> best for every status?</p>",
      options: [
        ["<code>(created_at, status)</code>", "It seeks on the date only and checks the status in each entry; for pending orders since March it walked 7,916 pages."],
        ["Two indexes, <code>(status)</code> and <code>(created_at)</code>", "A bitmap combination loses the order, and in the lab the planner used one of them plus a filter instead."],
        ["<code>(status, created_at)</code>", "Correct. Equality first, then the column that is both sorted and ranged: one seek, 50 entries in order, 4 to 46 buffers for every parameter in the lab."],
        ["<code>(created_at) INCLUDE (status)</code>", "INCLUDE columns cannot narrow a seek; this behaves like the created_at index, plus avoids the table visit for status."]
      ], correct: [2],
      explain: "<p>Equality, sort, range. Here the sort and the range are the same column.</p>" },
    { id: "dx-2", type: "single", diff: 2,
      stem: "<p>An index on <code>(customer_id, status, created_at)</code>, and no skip scan. Which <code>WHERE</code> clause cannot use the index to narrow the scan at all?</p>",
      options: [
        ["<code>status = 'paid' AND created_at &gt; '2026-06-01'</code>", "Correct. Without a condition on the leading column there is no single place to start; only a full index scan or, on newer servers, skip scan."],
        ["<code>customer_id = 7</code>", "The leading column alone is a valid prefix: one seek, then that customer's entries."],
        ["<code>customer_id = 7 AND created_at &gt; '2026-06-01'</code>", "The seek uses customer_id; created_at is checked inside that customer's entries. It narrows to one customer."],
        ["<code>customer_id = 7 AND status = 'paid'</code>", "Both leading columns are equalities: the seek uses both."]
      ], correct: [0],
      explain: "<p>Equality on leading columns plus a range on the next one narrow the scan; everything else is checked inside the stretch.</p>" },
    { id: "dx-3", type: "single", diff: 2,
      stem: "<p>With only an index on <code>created_at</code>, the hook query took 0.06 ms for pending orders since December 12 but 219 ms for pending orders since March 1. Why?</p>",
      options: [
        ["The second query had stale statistics", "The statistics were the same; the plan was the same. The data between the start point and the matches was different."],
        ["The second query switched to a sequential scan", "Both used the created_at index; the slow one is slower than a table scan (48.6 ms) because it fetched 1.6 million rows."],
        ["The index is less selective for older dates", "Selectivity of the date condition is not the problem; the status condition is applied only after the rows are fetched."],
        ["It walks dates and filters status in the table; all pending orders are at the end, so from March it discards 1,640,204 rows first", "Correct. The cost depends on how many non-matching rows sit between the start and the 50th match."]
      ], correct: [3],
      explain: "<p>An index that matches only part of the filter makes the cost depend on the data and the parameter.</p>" },
    { id: "dx-4", type: "single", diff: 2,
      stem: "<p>Query: <code>WHERE status = ? AND customer_id = ?</code>, both equalities. Does it matter for this query whether the index is <code>(status, customer_id)</code> or <code>(customer_id, status)</code>?</p>",
      options: [
        ["Yes: the most selective column must come first", "That rule is about ranges and prefixes, not equalities: the B-tree seeks on both values together."],
        ["Not for this query: the seek uses both values either way; choose the order by which other queries need the prefix", "Correct. If other queries filter by customer_id alone, (customer_id, status) serves them too."],
        ["Yes: the low-cardinality column must come first to enable deduplication", "Deduplication compresses equal whole keys; it does not change how many pages this lookup reads."],
        ["Only in MySQL, because InnoDB appends the primary key", "The primary key is appended in both orders; the lookup cost is the same."]
      ], correct: [1],
      explain: "<p>For equality columns the order is about reuse by other queries, and since skip scan, also about which column is cheap to skip.</p>" },
    { id: "dx-5", type: "single", diff: 2,
      stem: "<p>Which statement about <code>INCLUDE</code> columns in PostgreSQL is true?</p>",
      options: [
        ["They can satisfy <code>ORDER BY</code> on the included column", "They are not part of the sort order: newest 3 orders with INCLUDE (created_at) still needed a sort step."],
        ["They are stored in every level of the B-tree", "Suffix truncation removes them from upper levels; they live in the leaves only."],
        ["<code>CREATE UNIQUE INDEX … (email) INCLUDE (name)</code> enforces uniqueness on email only", "Correct. Payload columns do not take part in uniqueness, which a wider key cannot do."],
        ["They make the index smaller through deduplication", "INCLUDE indexes never use deduplication: o_cust was 18 MB, o_cust_inc 77 MB."]
      ], correct: [2],
      explain: "<p>INCLUDE is for covering without changing what the index sorts or enforces.</p>" },
    { id: "dx-6", type: "single", diff: 3,
      stem: "<p>The queue query uses a partial index <code>ON orders (created_at) WHERE status = 'pending'</code> in psql, but from the application, after a few calls, it takes 229 ms. The application uses a prepared statement with <code>status = $1</code>. Why?</p>",
      options: [
        ["The prepared statement switched to a generic plan, which must work for any status, so the partial index cannot be used", "Correct. In the lab: custom plan 3 buffers, generic plan 31,813 buffers on the created_at index."],
        ["Prepared statements never use indexes", "The custom plan used the partial index; so did the generic plan with a full composite index."],
        ["The partial index was invalidated by the inserts", "Partial indexes are maintained like any other; nothing invalidates them."],
        ["The application runs in a different time zone", "Time zones matter for timestamptz expressions in indexes, not for this predicate."]
      ], correct: [0],
      explain: "<p>Fixes: the constant in the SQL, <code>plan_cache_mode = force_custom_plan</code>, or a full <code>(status, created_at)</code> index.</p>" },
    { id: "dx-7", type: "single", diff: 1,
      stem: "<p><code>WHERE created_at::date = '2026-06-01'</code> scans the table even though <code>created_at</code> has an index. Best fix?</p>",
      options: [
        ["<code>CREATE INDEX ON orders ((created_at::date))</code>", "It fails: the cast of a timestamptz depends on the session time zone, so it is not IMMUTABLE."],
        ["Rewrite as <code>created_at &gt;= '2026-06-01' AND created_at &lt; '2026-06-02'</code>", "Correct. The bare column compared with a range: index-only scan, 20 buffers, 0.9 ms instead of 61 ms."],
        ["<code>SET enable_seqscan = off</code>", "The index on created_at cannot answer a filter on the cast value; this only forces a worse plan."],
        ["Run <code>ANALYZE</code>", "Statistics do not make a non-sargable predicate sargable."]
      ], correct: [1],
      explain: "<p>Keep the column bare in the predicate, or index exactly the expression the query uses (and make it immutable).</p>" },
    { id: "dx-8", type: "single", diff: 3,
      stem: "<p>Which update can be a HOT update in PostgreSQL 18?</p>",
      options: [
        ["Changing a B-tree-indexed column on a page with free space", "Any change to a column of a non-summarizing index rules HOT out: 0 of 50,000 in the lab."],
        ["Changing an unindexed column when the page is full and nothing on it can be pruned", "The new version must fit on the same page; here it goes to another page and every index gets an entry."],
        ["Any update on a table with fillfactor 100", "Fillfactor 100 makes HOT less likely, not impossible (93% in the lab), and it still requires that no indexed column changes."],
        ["Changing a column covered only by a BRIN index, with room on the page", "Correct. BRIN is a summarizing index, excluded from the HOT check since PostgreSQL 16: 50,000 of 50,000 in the lab."]
      ], correct: [3],
      explain: "<p>Two conditions: no non-summarizing indexed column changes, and the new version fits on the page.</p>" },
    { id: "dx-9", type: "single", diff: 2,
      stem: "<p>After someone added an index on <code>created_at</code>, the queue query <code>WHERE status = 'pending' ORDER BY created_at LIMIT 20</code> went from 2 ms to 241 ms. The planner's row estimate for pending was 10,467; the true count is 9,972. What is the most reliable fix?</p>",
      options: [
        ["Run ANALYZE more often", "The estimate was already close. The planner's error is the even-spread assumption, which more ANALYZE does not change."],
        ["Drop the created_at index", "It serves another query; and the next index with created_at in front would recreate the problem."],
        ["Give the queue query an index that matches all its conditions: <code>(status, created_at)</code> or a partial index on pending orders", "Correct. Then the cheapest-looking plan is also the right one: 3 or 4 buffers."],
        ["Increase <code>work_mem</code>", "The old plan's sort was tiny (26 kB); memory is not the issue."]
      ], correct: [2],
      explain: "<p>The cost of a plan under <code>LIMIT</code> is estimated as if matching rows were spread evenly along the index, and per-column statistics cannot see that pending orders are all recent. An index that matches the whole query removes the guess.</p>" },
    { id: "dx-10", type: "single", diff: 3,
      stem: "<p>MySQL, index <code>idx_status_created (status varchar(16), created_at datetime)</code>, utf8mb4. For the hook query, <code>EXPLAIN</code> shows <code>key_len</code> 66 instead of 71. What does that tell you?</p>",
      options: [
        ["The whole index was used, and 66 is the compressed size", "key_len is the declared byte length of the key parts used, not a compressed size."],
        ["Only <code>status</code> was used for the seek; the condition on <code>created_at</code> was not, for example because it wraps the column in a function", "Correct. 16 × 4 + 2 = 66 bytes for the varchar; 71 adds the 5-byte datetime, as in the lab's composite plan."],
        ["The query used the primary key instead", "Then key would be PRIMARY with a key_len of 8."],
        ["MySQL used skip scan", "Skip scan shows as Using index for skip scan in Extra, with the full key_len."]
      ], correct: [1],
      explain: "<p>key_len is the quickest way to see how many columns of a composite index MySQL is really seeking on.</p>" }
  ];

  const OES = [
    { id: "dx-oe-1", code: "D", label: "Design / debugging", diff: 2,
      prompt: "Which index for WHERE status = ? AND created_at > ? ORDER BY created_at LIMIT 50? Why that order?",
      model: "<h4>Middle answer</h4><p>A composite B-tree on (status, created_at). Status is an equality, so it goes first; with it fixed, the entries are sorted by created_at, so the index serves both the range and the ORDER BY, and the LIMIT stops after 50 entries without a sort. The reverse order would start at the date and check status in every entry, reading all the other statuses in between.</p>",
      must: ["(status, created_at): equality first, then the sort/range column.", "No sort step: entries come out in created_at order; LIMIT stops early.", "Why not (created_at, status): it walks every status after the date."],
      nice: ["Mentions the general rule: equality, sort, range."],
      senior: [
        "Numbers: 46 buffers vs 110 (created_at, status) for refunded; for pending since March 5 vs 7,916, and 26,356 with created_at alone.",
        "The single-column created_at index is fast for some parameters and slower than a table scan for others: test rare and common values.",
        "Alternatives: a partial index if only one status is queried (240 kB vs 76 MB); INCLUDE (total_cents) for an index-only scan on read-mostly tables.",
        "Write cost: an index containing status makes every status change a non-HOT update."
      ],
      flags: ["Puts created_at first because it is 'more selective'.", "Proposes two single-column indexes and expects them to combine for free."],
      follow: ["What if the query also filters total_cents > ?", "What if it only ever asks for status = 'pending'?"] },
    { id: "dx-oe-2", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "When does adding an index make things worse?",
      model: "<h4>Middle answer</h4><p>Every index is written on every insert and on updates of its columns, so write-heavy tables slow down and the index takes disk and cache. In PostgreSQL, an index on a frequently updated column stops those updates from being HOT, so every index gets a new entry. And a new index can change the plan of an existing query for the worse, when the planner's estimate makes it look cheaper than it is.</p>",
      must: ["Write cost on every insert and on updates of indexed columns.", "Memory and disk: indexes compete with table pages for cache.", "Plan changes for other queries."],
      nice: ["Building it blocks writes unless CONCURRENTLY."],
      senior: [
        "LIMIT trap: an index on created_at made WHERE status = 'pending' ORDER BY created_at LIMIT 20 go from 2 ms to 241 ms; the planner assumed pending rows were spread evenly (estimated cost 160 vs 20,300).",
        "HOT: indexing last_seen turned 50,000 HOT updates into 0, WAL 8.5 → 15 MB, the index 171 → 307 pages.",
        "Redundant indexes ((status) next to (status, created_at)) pay the write cost twice.",
        "How to catch it: EXPLAIN (ANALYZE, BUFFERS) of the main queries with rare and common parameters before and after; HOT ratio in pg_stat_user_tables."
      ],
      flags: ["Says indexes only cost disk space.", "Thinks the planner can never choose a worse plan when more indexes exist."],
      follow: ["How would you fix the LIMIT trap without dropping the new index?", "How do you find indexes nobody uses?"] },
    { id: "dx-oe-3", code: "C", label: "Comparison", diff: 2,
      prompt: "Separate indexes on (a) and (b), or one composite index on (a, b)? And does column order matter?",
      model: "<h4>Middle answer</h4><p>A composite index is one list sorted by a, then b. It serves filters on a, on a and b, and a sort on b within one a. Separate indexes can be combined with a bitmap AND, but that reads both indexes fully for their conditions and loses the order, so a sort is needed. Column order matters for which queries can use the prefix and for ranges: equality columns first, then the sort column, then ranges.</p>",
      must: ["Composite = one sorted list; leftmost-prefix rule.", "Bitmap AND of separate indexes loses order and reads more.", "Order: equality, sort, range."],
      nice: ["'Most selective first' does not matter among equality columns."],
      senior: [
        "Skip scan (PostgreSQL 18, MySQL 8.0.13+) lets a query without the leading column use the index if that column has few values: 11 searches, 47 buffers vs a 26,667-buffer table scan on PostgreSQL 17.",
        "Choose equality-column order by reuse: (customer_id, status) also serves customer_id alone.",
        "Separate indexes win when queries filter on either column alone in many combinations.",
        "MySQL: key_len shows how many key parts the seek uses (66 vs 71 bytes in the lab)."
      ],
      flags: ["Believes the database uses one index per query, always.", "Believes column order never matters."],
      follow: ["What is skip scan and when does it pay?", "Where does a range column go?"] },
    { id: "dx-oe-4", code: "C", label: "Comparison", diff: 3,
      prompt: "What is a covering index? INCLUDE vs extra key columns: when would you use each?",
      model: "<h4>Middle answer</h4><p>An index that holds every column the query reads, so it can answer without visiting the table (index-only scan; Using index in MySQL). You can add the extra columns as key columns, which also sorts by them, or in PostgreSQL as INCLUDE payload, which is stored only in leaf pages, cannot be used to search or sort, and does not take part in uniqueness.</p>",
      must: ["Definition: index-only answer.", "INCLUDE: leaf-only payload, not sortable, not part of uniqueness.", "Key columns: also serve ORDER BY and ranges."],
      nice: ["MySQL has no INCLUDE; secondary indexes carry the primary key anyway."],
      senior: [
        "PostgreSQL still visits the heap for pages not all-visible: worth it on read-mostly, vacuumed tables.",
        "Lab: 2,000 customers 14,124 buffers plain vs 102 covering; one customer 11 vs 4: covering pays when many rows are read.",
        "Cost: 77 MB vs 18 MB (INCLUDE indexes are never deduplicated); bigger indexes compete for cache and every insert writes the extra bytes.",
        "UNIQUE (email) INCLUDE (name): uniqueness on email only, which a wider key cannot express."
      ],
      flags: ["Thinks a covering index never reads the table in PostgreSQL.", "Adds every selected column to every index."],
      follow: ["Why can an index-only scan still have heap fetches?", "What would you choose for 'newest 3 orders of a customer'?"] },
    { id: "dx-oe-5", code: "W", label: "Why / mechanism", diff: 3,
      prompt: "What is a HOT update, and how does index design affect it?",
      model: "<h4>Middle answer</h4><p>In PostgreSQL an update writes a new row version. If no indexed column changed and the new version fits on the same page, it is a heap-only tuple: it is chained from the old version inside the page, and no index gets a new entry. So indexing a column that is updated often (updated_at, a status, a counter) makes those updates non-HOT and writes every index each time. A lower fillfactor leaves room on pages for HOT.</p>",
      must: ["Conditions: no indexed column changes; fits on the same page.", "Effect: no new index entries; pruning without vacuum.", "Design: avoid indexing frequently updated columns; fillfactor for room."],
      nice: ["Check the ratio n_tup_hot_upd / n_tup_upd in pg_stat_user_tables."],
      senior: [
        "Lab: fillfactor 90, 50,000 updates: 100% HOT, 8.5 MB WAL; with a B-tree on the updated column 0% HOT, 15 MB WAL, the index 171 → 307 pages.",
        "Fillfactor 100 still gave 93% HOT because pruning between transactions frees space.",
        "BRIN columns are excluded from the check since PostgreSQL 16 (summarizing index): 100% HOT again.",
        "InnoDB has no such problem: secondary entries hold the primary key, so only indexes on changed columns are written (the Uber 2016 argument)."
      ],
      flags: ["Thinks HOT is about hot (frequently read) rows.", "Thinks fillfactor alone guarantees HOT."],
      follow: ["Why did the primary key not grow during the non-HOT updates?", "How does MySQL avoid this cost?"] }
  ];

  const WRONG = [
    ["Put the most selective column first in a composite index.", "For equality columns the seek uses all of them together; the order decides which other queries can use the prefix. For ranges, the rule is equality, sort, range."],
    ["An index on every column covers every query.", "Separate indexes lose the order and the planner may pick one that serves a query badly: an index on created_at made the queue query 120 times slower."],
    ["(created_at, status) and (status, created_at) are the same index.", "Same columns, different order: 46 vs 110 buffers for refunded orders, 5 vs 7,916 for pending since March."],
    ["A composite index cannot be used without its first column.", "Classically true; skip scan in PostgreSQL 18 and MySQL 8.0.13+ can, when the first column has few distinct values."],
    ["INCLUDE columns can be used for sorting.", "They are payload: 'newest 3 of a customer' still needed a sort with INCLUDE (created_at); the key-column version did not."],
    ["A partial index is used whenever the query asks for those rows.", "Only when the planner can prove it from the query text; a generic plan with status = $1 cannot (229 ms instead of 0.01 ms)."],
    ["Wrapping a column in a function is fine if the column is indexed.", "created_at::date = X scanned the table (61 ms); the bare-column range used the index (0.9 ms)."],
    ["Indexes only slow down inserts.", "Updates of indexed columns write every index and lose HOT: 0 of 50,000 HOT and 82% more WAL after indexing last_seen."],
    ["If the planner picked an index, it is the best plan.", "It picks the lowest estimated cost; with pending orders assumed evenly spread it estimated 160 for a plan that read 31,813 pages."]
  ];

  Course.lesson({
    id: "m02-l02", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("lpI", lpI, v => { lpI = v; renderLP(); });
      segInit("lpQ", lpQ, v => { lpQ = v; renderLP(); });
      $("#lpSkip").addEventListener("change", renderLP);
      renderLP();
      segInit("hoP", hoP, v => { hoP = v; renderHO(); });
      renderHO();
      segInit("cvQ", cvQ, v => { cvQ = v; renderCV(); });
      renderCV();
      segInit("trS", trS, v => { trS = v; renderTR(); });
      renderTR();
      segInit("hmF", hmF, v => { hmF = v; renderHM(); });
      segInit("hmC", hmC, v => { hmC = v; renderHM(); });
      renderHM();
      $("#drCtl").innerHTML = DR_IDX.map(d => '<label class="check"><input type="checkbox" data-i="' + d[0] + '"' + (drOn.has(d[0]) ? " checked" : "") + "> " + esc(d[1]) + ' <span class="muted small">(' + d[2] + " MB)</span></label>").join("");
      $("#drCtl").addEventListener("change", e => { const k = e.target.dataset.i; if (!k) return; if (e.target.checked) drOn.add(k); else drOn.delete(k); renderDR(); });
      renderDR();
      Course.onTheme(() => renderTR());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
