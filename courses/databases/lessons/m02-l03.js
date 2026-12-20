/* Lesson II.3 (m02-l03): How the planner chooses a plan.
 * Widgets: estimate builder from pg_stats (es, computed from recorded statistics and checked against EXPLAIN),
 * seq scan vs index crossover (xo, recorded), join algorithms by input size (jn, recorded), plan reader (pr, recorded),
 * why is my index ignored (ig, recorded).
 * Every number comes from PostgreSQL 18.7 (docker postgres:18, default settings) on 2026-12-19, 4 vCPU VM, the lab's
 * 2 million orders and 200,000 customers.
 * es: pg_stats from one ANALYZE run (statistics target 100); the widget recomputes each estimate with PostgreSQL's
 *     formulas and shows the EXPLAIN estimate recorded in the same run next to it.
 * xo: SELECT sum(total_cents) FROM orders WHERE <col> <= x, max_parallel_workers_per_gather = 0; estimated total cost
 *     of each path forced with enable_* settings at random_page_cost 4 and 1.1; actual time and buffers are the third
 *     run of EXPLAIN (ANALYZE, BUFFERS) with that path forced; the planner's pick with nothing forced.
 * jn: SELECT c.country, count(*), sum(o.total_cents) FROM orders o JOIN customers c ON c.id = o.customer_id
 *     WHERE o.created_at <= x GROUP BY c.country, parallel off, each join method forced with enable_*, third run.
 * pr: the lab's part F plans (stale statistics after a 200,000-row import, then after ANALYZE), one run.
 * ig: one run of each case, parallel off. */
(function () {
  const { $, css, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function ms(t) { return t >= 1000 ? (t / 1000).toFixed(2) + " s" : (t >= 10 ? (Math.round(t * 10) / 10) : t) + " ms"; }
  function logPct(v, max) { return Math.max(2, Math.min(100, 100 * Math.log10(1 + v) / Math.log10(1 + max))); }
  function ratio(est, act) {
    const e = Math.max(est, 1), a = Math.max(act, 1);
    return e >= a ? (e / a) : (a / e);
  }
  function offBy(est, act) {
    const r = ratio(est, act);
    if (r < 1.15) return "close";
    return (r >= 100 ? nf(r) : r.toFixed(1)) + "× " + (est > act ? "too high" : "too low");
  }

  /* ---------------------------------------------------------------- estimate builder (es), computed */
  const ROWS = 2000000, CROWS = 200000;
  const ST = {
    status: { mcv: ["delivered", "shipped", "cancelled", "pending", "refunded", "paid"], mcf: [0.7909333, 0.098066665, 0.0957, 0.0052, 0.0052, 0.0049] },
    customer: { nd: 186455 },
    /* created_at histogram_bounds (101 values, equal-count buckets), as Unix seconds */
    created: [1767226170, 1767534075, 1767835485, 1768158540, 1768466910, 1768777845, 1769060865, 1769368995, 1769693655, 1769971245, 1770266190, 1770567000, 1770875310, 1771191060, 1771484025, 1771811430, 1772131920, 1772452500, 1772762610, 1773049305, 1773313605, 1773604590, 1773914235, 1774216995, 1774497615, 1774814070, 1775096925, 1775393295, 1775705940, 1776044070, 1776310125, 1776620505, 1776932595, 1777221150, 1777502325, 1777793625, 1778089830, 1778404935, 1778726730, 1779019725, 1779354525, 1779646815, 1779932805, 1780224615, 1780504575, 1780808520, 1781065695, 1781339010, 1781633640, 1781938950, 1782232560, 1782537090, 1782830670, 1783134660, 1783418100, 1783688655, 1783983555, 1784297895, 1784598330, 1784910750, 1785214500, 1785511500, 1785780120, 1786079745, 1786379985, 1786671900, 1786998900, 1787324310, 1787614485, 1787902020, 1788202020, 1788481035, 1788783705, 1789099965, 1789418730, 1789693980, 1789993845, 1790307375, 1790629530, 1790907525, 1791208725, 1791507795, 1791795870, 1792081005, 1792386540, 1792686720, 1792999200, 1793335365, 1793638290, 1793957400, 1794235740, 1794566580, 1794886725, 1795206180, 1795512165, 1795800045, 1796087490, 1796356890, 1796637675, 1796927115, 1797224430],
    germany: 0.1008, berlin: 0.009933333
  };
  const MAR1 = 1772323200, DEC1 = 1796083200; /* 2026-03-01, 2026-12-01 UTC */
  function histLt(v) {
    const b = ST.created, n = b.length - 1;
    if (v <= b[0]) return { sel: 0, i: 0, f: 0 };
    if (v >= b[n]) return { sel: 1, i: n, f: 0 };
    let i = 0;
    while (!(b[i] <= v && v < b[i + 1])) i++;
    const f = (v - b[i]) / (b[i + 1] - b[i]);
    return { sel: (i + f) / n, i, f };
  }
  const mcvSum = ST.status.mcf.reduce((a, b) => a + b, 0);
  const fx = (x, d) => x.toFixed(d === undefined ? 4 : d);
  /* Each case: compute() -> { steps: [html], sel, rows (estimate), explain (recorded), actual (recorded), viz } */
  const ES = [
    { label: "status = 'refunded'", sql: "WHERE status = 'refunded'", explain: 10400, actual: 10010,
      compute() {
        const f = ST.status.mcf[4];
        return { viz: ["mcv", 4], sel: f, rows: f * ROWS, steps: [
          "'refunded' is in the most-common-values list (<code>most_common_vals</code>), with frequency " + fx(f) + " (<code>most_common_freqs</code>).",
          "Selectivity = that frequency = " + fx(f) + ".",
          "Rows = " + fx(f) + " × " + nf(ROWS) + " = " + nf(f * ROWS) + "."] };
      },
      why: "Close. The frequency comes from 30,000 sampled rows, so it is off by a few percent: 156 refunded orders in the sample, 0.52% instead of the true 0.50%." },
    { label: "status = 'archived'", sql: "WHERE status = 'archived'", explain: 1, actual: 0,
      compute() {
        return { viz: ["mcv", -1], sel: 0, rows: 1, steps: [
          "'archived' is not in the list. The listed values already cover " + fx(mcvSum, 7) + " of the rows, so the share left for all other values is " + fx(Math.max(0, 1 - mcvSum), 7) + ".",
          "<code>n_distinct</code> is 6 and all 6 values are listed, so no other value is expected at all.",
          "Selectivity ≈ 0. The planner never estimates fewer than 1 row for a scan, so the estimate is 1."] };
      },
      why: "Correct today. Remember this case for part F of the lab: a value that appeared after the last ANALYZE is also estimated at 1 row, however many rows it really has." },
    { label: "customer_id = 4242", sql: "WHERE customer_id = 4242", explain: 11, actual: 8,
      compute() {
        const sel = 1 / ST.customer.nd;
        return { viz: ["nd"], sel, rows: sel * ROWS, steps: [
          "<code>customer_id</code> has no most-common-values list: no value is frequent enough to be worth listing.",
          "So every value is assumed equally frequent: selectivity = (1 − null_frac) / n_distinct = 1 / " + nf(ST.customer.nd) + ".",
          "Rows = " + nf(ROWS) + " / " + nf(ST.customer.nd) + " = " + (ROWS / ST.customer.nd).toFixed(2) + ", rounded to " + Math.round(ROWS / ST.customer.nd) + "."] };
      },
      why: "Good enough: 11 against 8. n_distinct is itself an estimate from the sample (186,455; the real number is about 200,000), which is why it says 11 and not 10." },
    { label: "customer_id = 4242.0", sql: "WHERE customer_id = 4242.0", explain: 10000, actual: 8,
      compute() {
        return { viz: ["def"], sel: 0.005, rows: 0.005 * ROWS, steps: [
          "4242.0 is a <code>numeric</code> literal, so PostgreSQL compares <code>customer_id::numeric = 4242.0</code>. The expression <code>customer_id::numeric</code> has no statistics.",
          "With no statistics, an equality gets the built-in default selectivity of 0.005 (0.5%).",
          "Rows = 0.005 × " + nf(ROWS) + " = 10,000."] };
      },
      why: "1,250 times too high, and worse: the cast also hides the index, so this runs as a full table scan. The section on ignored indexes comes back to it." },
    { label: "created_at < '2026-03-01'", sql: "WHERE created_at < '2026-03-01'", explain: 331932, actual: 339839,
      compute() {
        const h = histLt(MAR1);
        return { viz: ["hist", MAR1], sel: h.sel, rows: h.sel * ROWS, steps: [
          "<code>created_at</code> is unique, so it has no most-common values but a histogram: 101 boundaries that split the sample into 100 buckets of equal row count.",
          "March 1 falls in bucket " + (h.i + 1) + ", " + Math.round(h.f * 100) + "% of the way from its lower to its upper boundary (linear interpolation).",
          "Selectivity = (" + h.i + " full buckets + " + fx(h.f, 2) + ") / 100 = " + fx(h.sel, 5) + ".",
          "Rows = " + fx(h.sel, 5) + " × " + nf(ROWS) + " = " + nf(h.sel * ROWS) + "."] };
      },
      why: "Within 2.3%. Histograms are what make range estimates good, as long as the data has not changed much since ANALYZE." },
    { label: "status = 'pending' AND created_at < '2026-12-01'", sql: "WHERE status = 'pending' AND created_at < '2026-12-01'", explain: 9982, actual: 0,
      compute() {
        const a = ST.status.mcf[3], h = histLt(DEC1);
        return { viz: ["and", DEC1], sel: a * h.sel, rows: a * h.sel * ROWS, steps: [
          "status = 'pending': frequency " + fx(a) + " from the list.",
          "created_at &lt; December 1: " + fx(h.sel, 5) + " from the histogram.",
          "The planner assumes the two conditions are <b>independent</b> and multiplies: " + fx(a) + " × " + fx(h.sel, 5) + " = " + fx(a * h.sel, 6) + ".",
          "Rows = " + nf(a * h.sel * ROWS) + "."] };
      },
      why: "Every pending order was created after December 10, so the true answer is 0. Per-column statistics cannot see that two columns move together. This is the mistake behind lesson II.2's LIMIT trap." },
    { label: "status = 'shipped' OR status = 'refunded'", sql: "WHERE status = 'shipped' OR status = 'refunded'", explain: 205513, actual: 208999,
      compute() {
        const a = ST.status.mcf[1], b = ST.status.mcf[4], s = a + b - a * b;
        return { viz: ["mcv2", 1, 4], sel: s, rows: s * ROWS, steps: [
          "shipped: " + fx(a) + ", refunded: " + fx(b) + ".",
          "For OR the planner uses s1 + s2 − s1 × s2, again as if the two were independent events: " + fx(s, 5) + ".",
          "Rows = " + nf(s * ROWS) + "."] };
      },
      why: "Close. The two values cannot both be true for one row, so the exact answer is s1 + s2 (0.1033, 206,533 rows); the independence formula subtracts a tiny overlap that cannot exist." },
    { label: "country = 'Germany' AND city = 'Berlin'", sql: "customers WHERE country = 'Germany' AND city = 'Berlin'", explain: 200, actual: 1965, crows: true,
      compute() {
        const s = ST.germany * ST.berlin;
        return { viz: ["geo"], sel: s, rows: s * CROWS, steps: [
          "Table <code>customers</code>, 200,000 rows. country = 'Germany': " + fx(ST.germany) + ". city = 'Berlin': " + fx(ST.berlin, 5) + ".",
          "Independence again: " + fx(ST.germany) + " × " + fx(ST.berlin, 5) + " = " + fx(s, 6) + ".",
          "Rows = " + fx(s, 6) + " × 200,000 = " + nf(s * CROWS) + ".",
          "Every Berlin customer is in Germany, so the city alone decides. After <code>CREATE STATISTICS … (dependencies, ndistinct, mcv) ON country, city</code> and ANALYZE, the planner reads the pair's own frequency from the multi-column list: 1,640, 1,913 and 1,953 in three runs, for 1,965 real."] };
      },
      why: "10 times too low. Extended statistics fix it, and part E of the lab shows the surprise: with the correct estimate the planner picked a slower join." }
  ];
  let esC = 0;
  function renderES() {
    const c = ES[esC], r = c.compute();
    $("#esSql").innerHTML = "<code>SELECT * FROM " + esc(c.crows ? c.sql : "orders " + c.sql) + "</code>";
    $("#esSteps").innerHTML = "<ol>" + r.steps.map(s => "<li>" + s + "</li>").join("") + "</ol>";
    const est = Math.max(1, Math.round(r.rows));
    $("#esOut").innerHTML = kpi("Computed here", nf(est), "rows") + kpi("EXPLAIN said", nf(c.explain), "rows, same ANALYZE run") +
      kpi("Actual", nf(c.actual), "rows") + kpi("Estimate is", offBy(c.explain, c.actual));
    $("#esWhy").innerHTML = "<b>Verdict.</b> " + esc(c.why);
    drawES(r.viz);
  }
  function drawES(viz) {
    const svg = $("#esSvg"); svg.innerHTML = "";
    const W = 680, ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), hot = css("--hot"), sunk = css("--sunk") || css("--line");
    const t = (x, y, s, o) => { const e = svgEl("text", Object.assign({ x, y, fill: muted, "font-size": 11, "font-family": "var(--font-mono)" }, o || {})); e.textContent = s; svg.appendChild(e); return e; };
    const kind = viz[0];
    if (kind === "mcv" || kind === "mcv2" || kind === "and") {
      t(10, 18, kind === "and" ? "status: most-common values (left) and created_at histogram (right)" : "status: most_common_vals and most_common_freqs", { fill: ink, "font-family": "var(--font-body)", "font-weight": 600, "font-size": 12 });
      const pick = kind === "mcv" ? [viz[1]] : kind === "mcv2" ? [viz[1], viz[2]] : [3];
      const x0 = 10, w = kind === "and" ? 300 : 640;
      ST.status.mcv.forEach((v, i) => {
        const y = 32 + i * 22, bw = Math.max(2, ST.status.mcf[i] * w / 0.8);
        svg.appendChild(svgEl("rect", { x: x0 + 92, y, width: bw, height: 14, rx: 3, fill: pick.includes(i) ? acc : sunk }));
        t(x0, y + 11, v, { fill: pick.includes(i) ? ink : muted });
        t(x0 + 98 + bw, y + 11, ST.status.mcf[i].toFixed(4));
      });
      if (kind === "mcv" && viz[1] < 0) t(x0 + 92, 32 + 6 * 22 + 6, "'archived': not listed, and no share is left for unlisted values", { fill: hot });
      if (kind === "and") drawHist(380, 32, 290, 120, viz[1]);
    } else if (kind === "hist") {
      t(10, 18, "created_at histogram: 100 buckets with equal row counts (bar width = time span of the bucket)", { fill: ink, "font-family": "var(--font-body)", "font-weight": 600, "font-size": 12 });
      drawHist(10, 32, 660, 120, viz[1]);
    } else if (kind === "nd" || kind === "def") {
      t(10, 18, kind === "nd" ? "customer_id: no common values, n_distinct = 186,455 (each value gets the same share)" : "customer_id::numeric: no statistics for this expression, default 0.5%", { fill: ink, "font-family": "var(--font-body)", "font-weight": 600, "font-size": 12 });
      svg.appendChild(svgEl("rect", { x: 10, y: 60, width: 660, height: 30, rx: 4, fill: sunk }));
      const w = kind === "nd" ? 2 : 0.005 * 660;
      svg.appendChild(svgEl("rect", { x: 10, y: 60, width: Math.max(2, w), height: 30, rx: 2, fill: kind === "nd" ? acc : hot }));
      t(10, 112, kind === "nd" ? "the slice for one customer: 1 / 186,455 of the table (drawn wider than scale)" : "0.5% of the table: 10,000 rows, whatever the value");
      t(10, 132, "all " + nf(ROWS) + " rows");
    } else if (kind === "geo") {
      t(10, 18, "customers: what the planner multiplies vs what is true", { fill: ink, "font-family": "var(--font-body)", "font-weight": 600, "font-size": 12 });
      const bar = (y, w, lab, col) => { svg.appendChild(svgEl("rect", { x: 160, y, width: Math.max(2, w), height: 18, rx: 3, fill: col })); t(10, y + 13, lab, { fill: ink }); };
      bar(36, 0.1008 * 500, "Germany 10.1%", sunk); bar(62, 0.0099 * 500, "Berlin 0.99%", sunk);
      bar(96, 0.001 * 500, "assumed: 0.10%", hot); t(170 + 0.5, 109, "        200 rows");
      bar(122, 0.0098 * 500, "true: 0.98%", acc); t(170 + 5, 135, "      1,965 rows");
      t(10, 162, "Bars are drawn on a scale where the full table would be 500 units wide.");
    }
    function drawHist(x, y, w, h, cut) {
      const b = ST.created, n = b.length - 1, span = b[n] - b[0];
      for (let i = 0; i < n; i++) {
        const bx = x + (b[i] - b[0]) / span * w, bw = Math.max(0.6, (b[i + 1] - b[i]) / span * w - 0.6);
        let fill = sunk;
        if (b[i + 1] <= cut) fill = acc;
        else if (b[i] < cut) {
          const f = (cut - b[i]) / (b[i + 1] - b[i]);
          svg.appendChild(svgEl("rect", { x: bx, y, width: bw, height: h, fill: sunk }));
          svg.appendChild(svgEl("rect", { x: bx, y, width: bw * f, height: h, fill: hot }));
          continue;
        }
        svg.appendChild(svgEl("rect", { x: bx, y, width: bw, height: h, fill }));
      }
      const cx = x + (cut - b[0]) / span * w;
      svg.appendChild(svgEl("line", { x1: cx, y1: y - 6, x2: cx, y2: y + h + 6, stroke: ink, "stroke-width": 1.5 }));
      t(x, y + h + 20, "Jan 1"); t(x + w - 36, y + h + 20, "Dec 14");
      t(Math.min(cx + 4, x + w - 120), y + h + 34, "cut: " + (cut === MAR1 ? "Mar 1" : "Dec 1") + " (red = part of a bucket)", { fill: ink });
    }
  }

  /* ---------------------------------------------------------------- crossover (xo), recorded */
  /* [fraction, est rows, actual rows, cost at rpc 4 [seq, bitmap, index], cost at rpc 1.1, ms [seq, bitmap, index], buffers, pick rpc 4, pick rpc 1.1] */
  const XO = {
    customer_id: [[0.0001, 197, 211, [51668, 746, 796], [51668, 221, 222], [145.6, 0.109, 0.087], [26667, 214, 214], "bitmap", "index"], [0.001, 1962, 1914, [51672, 6116, 7624], [51672, 2080, 2125], [148.1, 1.8, 0.96], [26667, 1848, 1919], "bitmap", "bitmap"], [0.01, 19608, 19984, [51716, 26350, 57837], [51716, 15192, 16190], [150.8, 15.6, 14.6], [26667, 14124, 20004], "bitmap", "bitmap"], [0.05, 96846, 100176, [51909, 29311, 109045], [51909, 28992, 31392], [161.9, 72.9, 221.2], [26667, 26219, 100280], "bitmap", "bitmap"], [0.1, 197303, 200126, [52160, 32052, 111510], [52160, 31402, 33527], [184.1, 93.8, 452.4], [26667, 26887, 200328], "bitmap", "bitmap"], [0.2, 400516, 400475, [52668, 37599, 116499], [52668, 36280, 37845], [200.6, 129.2, 918.6], [26667, 27122, 400873], "bitmap", "bitmap"], [0.5, 994362, 999493, [54153, 53805, 131072], [54153, 50531, 50463], [242.3, 207.4, 2243.5], [26667, 27798, 1000465], "seq", "index"], [1.0, 2000000, 2000000, [56667, 81243, 155744], [56667, 74663, 71830], [295.2, 348.9, 4306.2], [26667, 28928, 2001906], "seq", "seq"]],
    created_at: [[0.0001, 199, 200, [51668, 753, 14], [51668, 223, 9], [163.6, 0.084, 0.034], [26667, 6, 6], "index", "index"], [0.001, 1992, 2000, [51672, 6207, 94], [51672, 2114, 74], [161.7, 0.279, 0.293], [26667, 35, 35], "index", "index"], [0.01, 19923, 20000, [51717, 26601, 888], [51717, 15400, 726], [162.0, 2.84, 2.74], [26667, 324, 324], "index", "index"], [0.05, 104563, 100000, [51928, 30194, 4638], [51928, 29362, 3802], [163.7, 15.1, 14.0], [26667, 1610, 1610], "index", "index"], [0.1, 200561, 200000, [52168, 33434, 8894], [52168, 31836, 7293], [166.6, 29.5, 27.5], [26667, 3216, 3216], "index", "index"], [0.2, 401861, 400000, [52672, 40222, 17812], [52672, 37023, 14610], [172.3, 58.2, 55.5], [26667, 6429, 6429], "index", "index"], [0.5, 996128, 1000000, [54157, 60261, 44140], [54157, 52336, 36211], [196.4, 139.2, 135.1], [26667, 16069, 16069], "index", "index"], [1.0, 2000000, 2000000, [56667, 94115, 88618], [56667, 78203, 72703], [225.9, 330.7, 366.8], [26667, 32134, 32134], "seq", "seq"]]
  };
  const XO_NAMES = ["Seq Scan", "Bitmap Heap Scan", "Index Scan"], XO_KEYS = ["seq", "bitmap", "index"];
  let xoCol = 0, xoRpc = 0, xoF = 4;
  function renderXO() {
    const col = xoCol ? "created_at" : "customer_id", d = XO[col][xoF], costs = xoRpc ? d[4] : d[3], pick = xoRpc ? d[8] : d[7];
    const pi = XO_KEYS.indexOf(pick), best = d[5].indexOf(Math.min(...d[5])), maxMs = 4306.2;
    $("#xoFo").textContent = (d[0] * 100) + "% of rows";
    $("#xoSql").innerHTML = "<code>SELECT sum(total_cents) FROM orders WHERE " + col + " &lt;= " + (xoCol ? "'" + ["2026-01-01 00:50", "2026-01-01 08:20", "2026-01-04 11:20", "2026-01-18 08:40", "2026-02-04 17:20", "2026-03-11 10:40", "2026-06-23 14:40", "2026-12-14 05:20"][xoF] + "'" : String(d[0] * 200000)) + "</code> &middot; estimated " + nf(d[1]) + " rows, actual " + nf(d[2]);
    $("#xoRows").innerHTML = [0, 1, 2].map(i => {
      const isPick = i === pi, isBest = i === best;
      const cls = isPick && isBest ? " pl-best" : isPick ? " pl-trap" : (isBest ? " pl-fast" : "");
      const badges = (isPick ? '<span class="fm-badge">planner\'s pick</span>' : "") + (isBest ? '<span class="fm-badge">fastest</span>' : "");
      return '<div class="ap-row' + cls + '"><div class="ap-name"><b>' + XO_NAMES[i] + "</b>" + badges + '<span class="ap-sub">estimated cost ' + nf(costs[i]) + '</span></div><div class="ap-bar"><i' + (isPick && !isBest ? ' class="wc-x"' : "") + ' style="width:' + logPct(d[5][i], maxMs).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + ms(d[5][i]) + "</span><span>" + nf(d[6][i]) + " buf</span></div></div>";
    }).join("");
    const slow = d[5][pi] / d[5][best];
    $("#xoOut").innerHTML = kpi("Planner picks", XO_NAMES[pi], "lowest estimated cost") + kpi("Its time", ms(d[5][pi])) +
      kpi("Fastest path", XO_NAMES[best], ms(d[5][best])) + kpi("Pick vs fastest", slow < 1.15 ? "about the same" : slow.toFixed(1) + "× slower");
    let why;
    if (xoCol === 0 && xoF === 6 && xoRpc === 1) why = "With random_page_cost 1.1 the index scan's estimate (50,463) drops below the table scan (54,153) and, by a hair, the bitmap scan (50,531). The real index scan made 1,000,465 buffer visits and took 2.24 s, nine times the table scan. The cost model counts each table page once, assuming repeat visits hit the cache, and charges nothing for the visit itself.";
    else if (xoCol === 0 && xoF === 6) why = "At half the table the bitmap estimate (53,805) is within 1% of the table scan (54,153). PostgreSQL treats costs within 1% as a tie and keeps the plan with the cheaper startup, the table scan. Both take about 0.2 s; either choice is fine.";
    else if (xoCol === 0) why = "customer_id is in random order (correlation about 0). An index scan visits a random table page for almost every row, so its cost climbs fast; the bitmap scan sorts the row addresses first and reads each page once. The planner picks the bitmap scan from 0.01% to 20%.";
    else why = "created_at follows the insert order (correlation 1), so the matching rows sit on consecutive pages. The index scan reads those pages in order, which the cost model prices close to sequential reads. It stays the cheapest choice up to 50% of the table; only for the whole table does the table scan win.";
    $("#xoWhy").innerHTML = "<b>Why.</b> " + esc(why);
  }

  /* ---------------------------------------------------------------- joins (jn), recorded */
  /* [orders joined, planner pick, cost [nl, hash, merge], ms [nl, hash, merge], hash batches, estimated rows] */
  const JN = [[10, "nl", [93, 6280, 6988], [0.043, 17.7, 23.1], 1, 10], [100, "nl", [815, 6539, 6999], [0.194, 18.5, 26.0], 1, 100], [1000, "nl", [5502, 6650, 7149], [2.43, 21.0, 27.0], 1, 996], [10000, "hash", [12144, 7243, 8287], [17.9, 24.8, 33.1], 1, 9962], [100000, "hash", [49903, 14034, 22425], [240.4, 107.7, 96.4], 1, 104563], [1000000, "hash", [265986, 67245, 177642], [4274.4, 697.7, 4046.7], 2, 996128], [2000000, "hash", [285515, 95268, 197720], [5182.6, 1277.8, 4960.0], 2, 2000000]];
  const JN_NAMES = ["Nested Loop", "Hash Join", "Merge Join"], JN_KEYS = ["nl", "hash", "merge"];
  const JN_HOW = [
    "one index lookup in customers for each order: cost grows with the number of orders",
    "read all 200,000 customers once, hash the smaller input, probe it once per row",
    "both sides in customer_id order: customers by its primary key, orders sorted first"
  ];
  const JN_WHY = [
    "Ten lookups of 4 buffers each beat reading 200,000 customers. A hash or merge join must read the whole customers table before it can return anything.",
    "Still a clear nested loop: 100 index lookups cost less than one pass over customers.",
    "1,000 orders: 4,000 buffer visits for the loop against about 1,300 for the hash join, but the loop's visits are cheap cached lookups. Nested loop, 9 times faster.",
    "The planner switches to a hash join here (estimated 7,243 against 12,144), but the nested loop was faster in our runs (17.9 vs 24.8 ms). Near the crossover the cost model is a few milliseconds off, which is normal; the choice only matters at the extremes.",
    "100,000 lookups are now far more work than one pass over customers. Hash join and merge join are close; the merge join needed a sort of 100,000 rows on disk (work_mem is 4 MB) and still kept up.",
    "A million orders: the nested loop takes 4.3 s. The hash join needs 2 batches because the hash table no longer fits in work_mem, and finishes in 0.7 s. The merge join's sort spills heavily.",
    "The whole table. Hash join, 1.3 s; the other two take about 5 s."
  ];
  let jnN = 2;
  function renderJN() {
    const d = JN[jnN], pi = JN_KEYS.indexOf(d[1]), best = d[3].indexOf(Math.min(...d[3])), maxMs = 5182.6;
    $("#jnNo").textContent = nf(d[0]) + " orders";
    $("#jnRows").innerHTML = [0, 1, 2].map(i => {
      const isPick = i === pi, isBest = i === best;
      const cls = isPick && isBest ? " pl-best" : isPick ? " pl-trap" : (isBest ? " pl-fast" : "");
      const badges = (isPick ? '<span class="fm-badge">planner\'s pick</span>' : "") + (isBest ? '<span class="fm-badge">fastest</span>' : "");
      return '<div class="ap-row' + cls + '"><div class="ap-name"><b>' + JN_NAMES[i] + "</b>" + badges + '<span class="ap-sub">estimated cost ' + nf(d[2][i]) + " &middot; " + JN_HOW[i] + '</span></div><div class="ap-bar"><i' + (isPick && !isBest ? ' class="wc-x"' : "") + ' style="width:' + logPct(d[3][i], maxMs).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + ms(d[3][i]) + "</span></div></div>";
    }).join("");
    $("#jnOut").innerHTML = kpi("Rows estimated", nf(d[5]), "orders before the join") + kpi("Planner picks", JN_NAMES[pi]) +
      kpi("Fastest", JN_NAMES[best], ms(d[3][best])) + kpi("Hash batches", d[4], d[4] > 1 ? "larger than the hash memory limit" : "fits in memory");
    $("#jnWhy").innerHTML = "<b>Why.</b> " + esc(JN_WHY[jnN]);
  }

  /* ---------------------------------------------------------------- plan reader (pr), recorded */
  /* node: [indent, text, est rows, actual rows per loop, loops, total ms, buffers, note] */
  const PR = [
    { title: "Right after the import, before ANALYZE", exec: 632.7,
      nodes: [
        [0, "GroupAggregate  (cost=56842.72..56842.75 rows=1 width=23) (actual time=608.068..632.335 rows=10.00 loops=1)", 1, 10, 1, 632.3, "hit=810817 read=18517, temp read=559 written=561",
          "The top node: one output row per country. It expected 1 group because its input was expected to be 1 row, so it chose a sorted aggregate rather than a hash table."],
        [1, "Sort  (cost=56842.72..56842.73 rows=1 width=11) (actual time=605.379..619.231 rows=200000.00 loops=1)", 1, 200000, 1, 619.2, "temp read=559 written=561",
          "Sort Method: external merge, Disk: 4472kB. A sort planned for 1 row received 200,000 and spilled to disk."],
        [2, "Nested Loop  (cost=0.42..56842.71 rows=1 width=11) (actual time=153.737..564.137 rows=200000.00 loops=1)", 1, 200000, 1, 564.1, "hit=810817 read=18517",
          "With 1 order expected, a nested loop with one index lookup is the obvious join. It is the right plan for 1 row and the wrong one for 200,000: the inner side runs once per outer row."],
        [3, "Seq Scan on orders o  (cost=0.00..56834.28 rows=1 width=8) (actual time=153.578..178.141 rows=200000.00 loops=1)", 1, 200000, 1, 178.1, "hit=11351 read=17983",
          "The root cause, at the bottom of the tree. Filter: status = 'imported', Rows Removed by Filter: 2000000. 'imported' did not exist at the last ANALYZE, so it is estimated at 1 row. Read the tree from the deepest node up: the first big gap between rows= and actual rows= is where the plan went wrong."],
        [4, "Index Scan using customers_pkey on customers c  (cost=0.42..8.44 rows=1 width=11) (actual time=0.002..0.002 rows=1.00 loops=200000)", 1, 1, 200000, 400, "hit=799466 read=534",
          "Per loop, this node is perfect: 1 row estimated, 1 found, 0.002 ms. But loops=200000. Actual time and rows are averages per loop, so the node really took about 0.002 × 200,000 = 400 ms and touched 800,000 buffers (4 per lookup: three index levels and the table page)."]
      ] },
    { title: "After ANALYZE orders", exec: 327.6,
      nodes: [
        [0, "HashAggregate  (cost=68202.99..68203.09 rows=10 width=23) (actual time=327.569..327.576 rows=10.00 loops=1)", 10, 10, 1, 327.6, "hit=12159 read=18446, temp read=741 written=741",
          "10 countries expected, 10 produced. A hash table of 10 groups needs 32 kB."],
        [1, "Hash Join  (cost=6748.00..66680.04 rows=203060 width=11) (actual time=189.588..303.282 rows=200000.00 loops=1)", 203060, 200000, 1, 303.3, "hit=12159 read=18446, temp read=741 written=741",
          "With 203,060 orders expected, the planner hashes customers once instead of looking them up 200,000 times. Note the startup time, 189.6 ms: a hash join returns nothing until its hash table is built."],
        [2, "Seq Scan on orders o  (cost=0.00..56834.00 rows=203060 width=8) (actual time=146.054..168.167 rows=200000.00 loops=1)", 203060, 200000, 1, 168.2, "hit=10888 read=18446",
          "The same scan as before, now with a good estimate: 'imported' is in the most-common-values list with frequency 0.0923."],
        [3, "Hash  (cost=3271.00..3271.00 rows=200000 width=11) (actual time=43.217..43.219 rows=200000.00 loops=1)", 200000, 200000, 1, 43.2, "hit=1271, temp written=399",
          "Buckets: 262144, Batches: 2, Memory Usage: 6436kB. The hash table for 200,000 customers was larger than the hash memory limit (work_mem 4 MB × hash_mem_multiplier 2), so the join ran in 2 batches with temporary files. More work_mem for this query removes the temp I/O."],
        [4, "Seq Scan on customers c  (cost=0.00..3271.00 rows=200000 width=11) (actual time=0.027..11.499 rows=200000.00 loops=1)", 200000, 200000, 1, 11.5, "hit=1271",
          "All 200,000 customers, 1,271 pages, read once."]
      ] }
  ];
  let prP = 0, prN = 3;
  function renderPR() {
    const p = PR[prP];
    if (prN >= p.nodes.length) prN = 0;
    $("#prPlan").innerHTML = p.nodes.map((n, i) => {
      const r = ratio(n[2], n[3] * n[4] > 0 ? n[3] : 0), bad = r >= 10;
      return '<button type="button" class="pr-line' + (i === prN ? " on" : "") + (bad ? " pr-bad" : "") + '" data-i="' + i + '" style="padding-left:' + (8 + n[0] * 18) + 'px">' + (n[0] ? "-&gt; " : "") + esc(n[1]) + "</button>";
    }).join("") + '<div class="pr-foot">Execution Time: ' + p.exec + " ms</div>";
    const n = p.nodes[prN], tot = n[3] * n[4];
    $("#prOut").innerHTML = kpi("Rows estimated", nf(n[2]), "per loop") + kpi("Rows actual", nf(n[3]), "per loop × " + nf(n[4]) + " loops = " + nf(tot)) +
      kpi("Estimate is", offBy(n[2], n[3])) + kpi("Time in this node and below", ms(n[5]), n[4] > 1 ? "per-loop time × loops" : "actual total time");
    $("#prNote").innerHTML = "<b>Buffers:</b> <code>" + esc(n[6]) + "</code><br>" + esc(n[7]);
  }

  /* ---------------------------------------------------------------- why is my index ignored (ig), recorded */
  const IG = [
    { label: "Half the table matches", sql: "SELECT sum(total_cents) FROM orders WHERE customer_id <= 100000;", verdict: "Planner is right", vcls: "fm-ok",
      chose: ["Seq Scan", "cost 54,171", "175 ms, 26,667 buffers"], forced: ["Index Scan on o_cust (enable_seqscan, enable_bitmapscan off)", "cost 131,241", "2.25 s, 1,000,465 buffers"],
      fix: ["Nothing to fix", "999,493 rows match. Reading half of a randomly ordered table through an index visits a page per row; one pass over the table is cheaper.", ""] },
    { label: "Numeric literal", sql: "SELECT * FROM orders WHERE customer_id = 4242.0;", verdict: "Index cannot be used", vcls: "fm-no",
      chose: ["Seq Scan, Filter: ((customer_id)::numeric = 4242.0)", "cost 56,667, estimated 10,000 rows", "241 ms for 8 rows"], forced: ["Still Seq Scan: the column is cast, so no index matches", "–", "–"],
      fix: ["Compare an integer with an integer: customer_id = 4242", "Bitmap Index Scan on o_cust, cost 48", "0.011 ms"] },
    { label: "LIKE prefix, en_US collation", sql: "SELECT * FROM customers WHERE city LIKE 'Ber%';", verdict: "Index cannot be used", vcls: "fm-no",
      chose: ["Seq Scan with an index on city present", "cost 3,771", "8 ms, 1,271 buffers"], forced: ["Still Seq Scan: a B-tree in a linguistic collation cannot answer LIKE", "–", "–"],
      fix: ["CREATE INDEX ON customers (city text_pattern_ops)", "Bitmap Index Scan, Index Cond: city ~>=~ 'Ber' AND city ~<~ 'Bes'", "0.94 ms"] },
    { label: "Tiny table", sql: "SELECT * FROM countries WHERE code = 'DE';", verdict: "Planner is right", vcls: "fm-ok",
      chose: ["Seq Scan on a 5-row table", "cost 1.06", "0.005 ms, 1 buffer"], forced: ["Index Scan using countries_pkey", "cost 8.15", "0.005 ms, 2 buffers"],
      fix: ["Nothing to fix", "The whole table is one page. The index lookup reads the index page and then that same table page.", ""] },
    { label: "Right estimate, wrong cost constants", sql: "SELECT sum(o.total_cents) FROM customers c JOIN orders o ON o.customer_id = c.id\nWHERE c.country = 'Germany' AND c.city = 'Berlin';  -- with extended statistics", verdict: "Cost model does not fit the machine", vcls: "fm-extra",
      chose: ["Hash Join, Seq Scan on orders (o_cust not used)", "cost 56,261", "252 ms"], forced: ["Nested Loop with Index Scan on o_cust (enable_hashjoin, enable_mergejoin off)", "cost 72,470", "93 ms"],
      fix: ["SET random_page_cost = 1.1 (the data is in memory)", "Nested Loop with o_cust, cost 24,095", "46 ms"] }
  ];
  let igC = 0;
  function renderIG() {
    const c = IG[igC];
    $("#igSql").innerHTML = "<pre><code>" + esc(c.sql) + "</code></pre>";
    const card = (cls, badge, title, a) => '<div class="fm-card ' + cls + '"><div class="fm-top"><b>' + title + '</b><span class="fm-badge">' + badge + "</span></div><p>" + esc(a[0]) + "</p>" + (a[1] ? '<p class="ap-sub">' + esc(a[1]) + "</p>" : "") + (a[2] ? "<p><b>" + esc(a[2]) + "</b></p>" : "") + "</div>";
    $("#igCards").innerHTML = card("fm-grow", "default settings", "Planner chose", c.chose) + card(c.forced[1] === "–" ? "fm-no" : "fm-grow", "diagnosis only", "Index forced", c.forced) + card(c.vcls, c.verdict, "Verdict and fix", c.fix);
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["What does the PostgreSQL planner minimize?", "Estimated cost: an abstract number built from page reads and per-row CPU work, priced with seq_page_cost 1, random_page_cost 4, cpu_tuple_cost 0.01, cpu_index_tuple_cost 0.005, cpu_operator_cost 0.0025. Not time."],
    ["Seq scan cost of a table with 26,667 pages and 2 million rows?", "26,667 × 1 + 2,000,000 × 0.01 = 46,667. Add 2,000,000 × 0.0025 = 5,000 per WHERE condition: 51,667."],
    ["What does ANALYZE collect, and from how many rows?", "A random sample of 300 × default_statistics_target rows (30,000 by default): null_frac, n_distinct, most-common values and frequencies, a histogram of the rest, and correlation with physical order."],
    ["When does autovacuum run ANALYZE on a table?", "After more than autovacuum_analyze_threshold + autovacuum_analyze_scale_factor × rows have changed: 50 + 10% by default. For 2 million rows, 200,050 changes."],
    ["Estimate for a value missing from the most-common-values list?", "The share not covered by the list, divided by the number of other distinct values. If the list covers everything, it is about 0 and the estimate is clamped to 1 row."],
    ["Why are AND conditions often underestimated?", "The planner multiplies selectivities as if the columns were independent. Correlated columns (city and country, status and date) break that. Fix: CREATE STATISTICS (dependencies, ndistinct, mcv)."],
    ["Default selectivity when there are no statistics?", "0.5% for an equality, one third for a range. Typical for expressions such as a cast or a function call on a column."],
    ["Does EXPLAIN ANALYZE run the query?", "Yes, fully, including writes. EXPLAIN alone only plans it. Wrap a data-changing EXPLAIN ANALYZE in BEGIN … ROLLBACK."],
    ["How do you read rows= and loops= in EXPLAIN ANALYZE?", "Actual rows and time are per loop. Multiply by loops for the node's total. Compare estimated rows= with actual rows= from the bottom of the tree up; the first big gap is the cause."],
    ["What does Buffers: shared hit=… read=… mean?", "Pages found in PostgreSQL's shared buffers (hit) and pages requested from the operating system (read, possibly from its cache). In PostgreSQL 18, EXPLAIN ANALYZE shows it by default."],
    ["When does each join algorithm win?", "Nested loop: few outer rows and an index on the inner side. Hash join: large unsorted inputs and an equality condition. Merge join: both inputs already sorted on the join key, or very large inputs."],
    ["What does Memoize do in a nested loop?", "Caches inner-side results by key (PostgreSQL 14+), so repeated outer keys skip the lookup. In the lab: 21,164 hits and 78,836 misses for 100,000 orders."],
    ["Why can lowering random_page_cost backfire?", "It lowers every index plan's cost. At 1.1 the planner chose an index scan over half of a random-ordered table: 2.24 s instead of 0.24 s."],
    ["Four reasons an index is ignored", "Too many rows match (planner right), the index cannot serve the condition (cast, function, collation), the estimate is wrong (stale or correlated statistics), or the cost constants misprice the machine."],
    ["How do you test whether the planner was right to skip an index?", "Turn the other plan types off for the session (enable_seqscan = off) and compare EXPLAIN (ANALYZE, BUFFERS). Never leave enable_* off in production."],
    ["MySQL's statistics for a column without an index?", "None, unless you build a histogram (ANALYZE TABLE … UPDATE HISTOGRAM ON col). Without one, an equality on it is guessed at 10%."]
  ];

  const QS = [
    { id: "pl-1", type: "single", diff: 1,
      stem: "<p>Which statement about <code>EXPLAIN ANALYZE</code> in PostgreSQL is true?</p>",
      options: [
        ["It plans the query and estimates the times without running it.", "That is plain EXPLAIN. With ANALYZE the query runs: EXPLAIN ANALYZE SELECT pg_sleep(2) took 2 seconds."],
        ["It runs a SELECT but skips the writes of INSERT, UPDATE and DELETE.", "It runs them too: in the lab EXPLAIN ANALYZE DELETE removed 200,000 rows, visible inside the transaction until ROLLBACK."],
        ["It runs the query, including any writes, and reports actual rows and times next to the estimates.", "Correct. Wrap data-changing statements in BEGIN … ROLLBACK."],
        ["It runs the query on a copy of the table.", "There is no copy. It executes against the real table."]
      ], correct: [2],
      explain: "<p>Plain <code>EXPLAIN</code> only plans. <code>ANALYZE</code> executes and measures, with some overhead for timing: 251 ms instead of 119 ms for a count in the lab, 142 ms with <code>TIMING OFF</code>.</p>" },
    { id: "pl-2", type: "single", diff: 1,
      stem: "<p>A table has 26,667 pages and 2,000,000 rows. What is the estimated cost of <code>SELECT * FROM t WHERE x &lt; 1000</code> as a sequential scan, with default settings?</p>",
      options: [
        ["26,667", "That counts only the page reads and ignores the per-row CPU costs."],
        ["46,667", "That is the scan without a WHERE clause: pages × 1 + rows × 0.01."],
        ["126,668", "That prices every page as a random read (× 4). Sequential pages cost 1."],
        ["51,667", "Correct. 26,667 × 1 + 2,000,000 × 0.01 + 2,000,000 × 0.0025 for the condition."]
      ], correct: [3],
      explain: "<p>seq_page_cost 1 per page, cpu_tuple_cost 0.01 per row, cpu_operator_cost 0.0025 per operator evaluated per row. EXPLAIN showed exactly <code>cost=0.00..51667.00</code>.</p>" },
    { id: "pl-3", type: "single", diff: 2,
      stem: "<p>Right after ANALYZE, <code>status</code> has six values and all six are in <code>most_common_vals</code>. Then a job inserts 200,000 rows with <code>status = 'imported'</code> into the 2-million-row table. What does the planner estimate for <code>WHERE status = 'imported'</code> before the next ANALYZE?</p>",
      options: [
        ["1 row", "Correct. The value is not in the list and the list covers all rows, so the selectivity is about 0, clamped to 1 row."],
        ["200,000 rows, because the planner counts the new rows", "The planner notices the table grew (it scales by the current page count) but has no idea what the new rows contain."],
        ["11,000 rows, the default 0.5%", "The default applies when there are no statistics at all. Here the column has statistics; they are just out of date."],
        ["About 33,000 rows, one sixth of the new rows", "There is no such rule."]
      ], correct: [0],
      explain: "<p>200,000 changes stay below the autovacuum analyze threshold of 50 + 10% × 2,000,000 = 200,050, so nothing refreshed the statistics. In the lab the 1-row estimate produced a nested loop with 200,000 index lookups (633 ms); after ANALYZE, a hash join (328 ms).</p>" },
    { id: "pl-4", type: "code", diff: 2,
      stem: "<p>Part of a plan:</p><pre><code>Nested Loop  (cost=0.42..56842.71 rows=1) (actual time=153.7..564.1 rows=200000.00 loops=1)\n  -&gt; Seq Scan on orders o  (cost=0.00..56834.28 rows=1) (actual time=153.6..178.1 rows=200000.00 loops=1)\n  -&gt; Index Scan using customers_pkey on customers c  (cost=0.42..8.44 rows=1)\n        (actual time=0.002..0.002 rows=1.00 loops=200000)</code></pre><p>Where did the plan go wrong?</p>",
      options: [
        ["At the index scan: it is slow and should be replaced by a sequential scan.", "Per loop it is perfect: 1 row expected, 1 found, 0.002 ms. It is just run 200,000 times."],
        ["At the scan of orders: 1 row expected, 200,000 found. The nested loop was chosen because of it.", "Correct. The deepest large gap between estimated and actual rows is the cause; everything above it inherits the error."],
        ["At the nested loop: the planner's join costs are wrong.", "The join costs are fine for the rows it was told to expect. The input estimate was wrong."],
        ["Nowhere: 564 ms is normal for 200,000 rows.", "After ANALYZE the same query took about half the time with a hash join."]
      ], correct: [1],
      explain: "<p>Read from the bottom up and look for the first node where <code>rows=</code> and <code>actual rows=</code> differ by an order of magnitude. Remember that actual rows and time are per loop.</p>" },
    { id: "pl-5", type: "numeric", diff: 2,
      stem: "<p>In the plan above, the inner <code>Index Scan</code> reports <code>actual time=0.002..0.002</code> and <code>loops=200000</code>. About how many milliseconds did that node take in total?</p>",
      answer: 400, tol: 60, unit: "ms",
      mistakes: { "0.002": "That is the time per loop. Multiply by loops.", "564": "That is the whole nested loop, which also includes the 178 ms scan of orders below it." },
      explain: "<p>0.002 ms × 200,000 = 400 ms, most of the nested loop's 564 ms. The node also touched 799,466 + 534 buffers, 4 per lookup.</p>" },
    { id: "pl-6", type: "single", diff: 2,
      stem: "<p><code>WHERE country = 'Germany' AND city = 'Berlin'</code> on 200,000 customers: Germany is 10%, Berlin is 1%, and every Berlin customer is in Germany. What does the planner estimate with only per-column statistics?</p>",
      options: [
        ["About 20,000 rows", "That is Germany alone."],
        ["About 2,000 rows", "That is the true answer. The planner gets there only with extended statistics on (country, city)."],
        ["About 1,000 rows", "No rule takes the smaller condition and halves it."],
        ["About 200 rows", "Correct. 0.10 × 0.01 × 200,000: independence assumed. The lab showed 187 to 200 depending on the sample."]
      ], correct: [3],
      explain: "<p><code>CREATE STATISTICS … (dependencies, ndistinct, mcv) ON country, city</code>, then ANALYZE, moved the estimate to 1,640 to 1,953 in three runs, for 1,965 real. Extended statistics are never collected automatically: someone has to create them.</p>" },
    { id: "pl-7", type: "single", diff: 3,
      stem: "<p>After extended statistics fixed the Berlin estimate, the join of Berlin customers with their orders changed from a nested loop using <code>o_cust</code> (61 ms) to a hash join with a sequential scan of orders (316 ms). Why?</p>",
      options: [
        ["Extended statistics are known to make estimates worse.", "The estimate improved: 1,913 against 1,965 actual in that run."],
        ["The correct estimate made the nested loop's cost higher. With random_page_cost 4, the planner prices about 20,000 index lookups as if each might read from disk, but the data was cached.", "Correct. With random_page_cost = 1.1 the planner chose the nested loop again: 57 ms."],
        ["The hash join was faster but the timing was distorted by EXPLAIN ANALYZE.", "Timing overhead does not turn 60 ms into 300 ms; the same ranking shows with TIMING OFF."],
        ["o_cust became invalid after ANALYZE.", "ANALYZE never invalidates indexes."]
      ], correct: [1],
      explain: "<p>A plan is estimates times cost constants. Fixing one half can expose an error in the other. The default random_page_cost 4 assumes a disk with most random reads cached; PostgreSQL's documentation suggests lowering it when the database fits in memory or sits on SSDs, and measuring.</p>" },
    { id: "pl-8", type: "single", diff: 2,
      stem: "<p>Which join algorithm should the planner choose to join 10 orders to 200,000 customers on the customers' primary key?</p>",
      options: [
        ["Hash join, because it is the fastest general-purpose join", "It must read all 200,000 customers to build or probe: 17.7 ms against 0.04 ms."],
        ["Merge join, because customers are already sorted by their primary key", "It still walks the customer index from the start: 23 ms."],
        ["Nested loop with an index scan on customers_pkey", "Correct. 10 lookups of 4 buffers: 0.04 ms in the lab."],
        ["Any of them: with 10 rows the difference is negligible", "It is 400 to 500 times: 0.04 ms against 17.7 and 23 ms, on every execution."]
      ], correct: [2],
      explain: "<p>Nested loops win for small outer inputs with an index on the inner side. The planner switched to a hash join at about 10,000 orders.</p>" },
    { id: "pl-9", type: "multi", diff: 2,
      stem: "<p>Which of these can make PostgreSQL ignore an index on <code>customers(city)</code> for <code>WHERE city LIKE 'Ber%'</code>? Select all that apply.</p>",
      options: [
        ["The database collation is en_US.utf8 and the index uses the default operator class.", "Correct. A B-tree in a linguistic collation cannot answer LIKE; use text_pattern_ops or the C collation."],
        ["The table has 5 rows.", "Correct. A one-page table is cheaper to scan than to probe."],
        ["Most cities start with 'Ber'.", "Correct. If the condition matches most rows, a table scan is cheaper."],
        ["The index was created after the last ANALYZE.", "An index on a plain column uses the column's statistics, which already exist. New statistics are needed only for expression indexes."]
      ], correct: [0, 1, 2],
      explain: "<p>Three different reasons: the index cannot serve the condition, the table is tiny, or the condition is not selective. Only the first needs fixing.</p>" },
    { id: "pl-10", type: "single", diff: 3,
      stem: "<p>The queue query <code>WHERE status = 'pending' ORDER BY created_at LIMIT 20</code> was planned as <code>Limit (cost=0.43..159.20)</code> over <code>Index Scan using o_created (cost=0.43..83618.43 rows=10533)</code>. Where does 159.20 come from?</p>",
      options: [
        ["0.43 + (83,618.43 − 0.43) × 20 / 10,533: the planner expects to stop after 20 of the 10,533 matching rows, evenly spread.", "Correct. LIMIT costing assumes matches are spread evenly through the scan; pending orders were all at the end, so the real scan read almost the whole index."],
        ["It is the cost of reading 20 index pages.", "20 pages × 4 would be 80; the number comes from a fraction of the index scan's total cost."],
        ["It is the startup cost of the index scan multiplied by 20 rows.", "Startup cost is 0.43. Multiplying gives 8.6."],
        ["It is a fixed cost for LIMIT queries.", "There is no fixed cost; it is proportional to the share of rows the LIMIT needs."]
      ], correct: [0],
      explain: "<p>This is lesson II.2's LIMIT trap, explained by the cost model: two assumptions multiplied, independence and even spread. The sort-based alternative cost 52,397, so 159 won.</p>" }
  ];

  const OES = [
    { id: "pl-oe-1", code: "W", label: "Why / mechanism", diff: 1,
      prompt: "Why does PostgreSQL do a sequential scan when an index exists?",
      model: "<h4>Middle answer</h4><p>The planner is cost-based: it estimates how many rows match, prices every possible plan in page reads and CPU work, and picks the cheapest. If many rows match, an index scan visits a table page for almost every row in random order, which costs more than reading the whole table once in order. So a sequential scan can be the right choice. It can also be the wrong one: the index may not be usable (a cast or a function on the column), or the estimate may be off because statistics are stale.</p><h4>Senior points</h4><p>I'd check which case it is: run EXPLAIN (ANALYZE, BUFFERS) and compare estimated with actual rows; if they agree, force the index for the session with enable_seqscan = off and compare. In the lab, half of a randomly ordered table took 175 ms by table scan and 2.25 s by index. Correlation matters: by created_at (correlation 1) the index scan stayed cheaper up to half the table. Then the fixes: ANALYZE, extended statistics for correlated columns, rewriting a non-sargable condition, or correcting random_page_cost if the data is cached.</p>",
      must: ["The planner picks the lowest estimated cost; a table scan can be cheaper when many rows match.", "Index scan = random table page per row; table scan = sequential pages.", "Also name the cases where the planner is wrong or cannot use the index."],
      nice: ["Correlation of the column with the table order changes the crossover point."],
      senior: ["Verify with EXPLAIN (ANALYZE, BUFFERS) and enable_seqscan = off, with numbers.", "Fixes per cause: ANALYZE, CREATE STATISTICS, sargable rewrite, random_page_cost."],
      flags: ["Says the planner is broken or that indexes are always faster.", "Suggests leaving enable_seqscan off in production."],
      follow: ["How would you prove the sequential scan is faster?", "What changes if the column is correlated with insert order?"] },
    { id: "pl-oe-2", code: "W", label: "Why / mechanism", diff: 1,
      prompt: "Does EXPLAIN ANALYZE run the query? What do you watch out for?",
      model: "<h4>Middle answer</h4><p>Yes. EXPLAIN only plans and shows estimates; EXPLAIN ANALYZE executes the query and adds actual times, rows and loops to every node. For INSERT, UPDATE or DELETE it really changes the data, so I wrap it in BEGIN and ROLLBACK. It also takes as long as the query itself.</p><h4>Senior points</h4><p>Timing every node adds overhead: a count over 2.2 million rows took 119 ms plainly, 251 ms under EXPLAIN ANALYZE and 142 ms with TIMING OFF, so use TIMING OFF when only row counts matter. Actual rows and times are per loop. BUFFERS shows pages hit and read; PostgreSQL 18 adds it automatically. Side effects beyond the table also happen: triggers fire, sequences advance and are not rolled back. For production, auto_explain logs plans of slow queries without rerunning them. In MySQL 8.0.18+ EXPLAIN ANALYZE also executes SELECTs and multi-table UPDATE or DELETE; for a single-table DELETE MySQL 8.4 printed 'not executable by iterator executor' and deleted nothing.</p>",
      must: ["Yes, it runs the query fully.", "Writes happen: use BEGIN … ROLLBACK.", "Plain EXPLAIN does not run anything."],
      nice: ["Timing overhead and TIMING OFF."],
      senior: ["Per-loop semantics of actual rows and time; BUFFERS (default in PG 18).", "Side effects that rollback does not undo (sequences); auto_explain for production."],
      flags: ["Says EXPLAIN ANALYZE is safe for DELETE on production without a transaction."],
      follow: ["How would you get the plan of a slow query that only happens in production?"] },
    { id: "pl-oe-3", code: "D", label: "Design / debugging", diff: 2,
      prompt: "A query that took 100 ms yesterday takes 600 ms today. Nothing was deployed. EXPLAIN ANALYZE shows a nested loop with rows=1 estimated and 200,000 actual at the bottom. What happened and what do you do?",
      model: "<h4>Middle answer</h4><p>The estimate at the bottom of the plan is wrong by 200,000 times, so the planner picked a plan that suits 1 row: a nested loop that runs the inner index lookup 200,000 times. The usual cause is stale statistics: new data arrived, for example a bulk import with a value that did not exist at the last ANALYZE. I run ANALYZE on the table and check that the plan changes to a hash join.</p><h4>Senior points</h4><p>Autovacuum analyzes a table only after 50 + 10% of its rows changed: for 2 million rows, 200,050 changes, so a 200,000-row import never triggered it. In the lab the stale plan took 633 ms and the fresh one 328 ms. For the long term: run ANALYZE as the last step of any bulk load, lower autovacuum_analyze_scale_factor for big tables that receive batches, and watch n_mod_since_analyze in pg_stat_user_tables. If ANALYZE does not fix the estimate, look for correlated columns (CREATE STATISTICS) or skew beyond the most-common-values list (raise the column's statistics target).</p>",
      must: ["The bottom estimate is wrong; the nested loop follows from it.", "Stale statistics after a data change; run ANALYZE.", "Verify the new plan with EXPLAIN ANALYZE."],
      nice: ["Explains loops=200000 at the inner node."],
      senior: ["Autovacuum threshold arithmetic (50 + 10%), n_mod_since_analyze.", "Prevention: ANALYZE after bulk loads, per-table scale factor; next suspects if ANALYZE does not help."],
      flags: ["Suggests adding an index first, without looking at the estimate.", "Suggests disabling nested loops globally."],
      follow: ["What if ANALYZE does not change the estimate?", "How do you stop this from recurring after nightly imports?"] },
    { id: "pl-oe-4", code: "C", label: "Comparison", diff: 2,
      prompt: "Compare nested loop, hash join and merge join. When does each win?",
      model: "<h4>Middle answer</h4><p>Nested loop: for each row of the outer input, look up matching rows in the inner input, ideally through an index. Best when the outer input is small. Hash join: build a hash table on the smaller input, then probe it once per row of the other; needs an equality condition and memory (work_mem), best for large unsorted inputs. Merge join: walk two inputs sorted on the join key side by side; best when both are already sorted, for example by indexes, or when the inputs are very large.</p><h4>Senior points</h4><p>Measured on orders joined to 200,000 customers: 10 orders, nested loop 0.04 ms vs hash 17.7 ms; 100,000 orders, hash 108 ms and merge 96 ms vs nested loop 240 ms; 2 million, hash 1.3 s vs about 5 s for the others. The planner switched at about 10,000 orders and was slightly off there (17.9 ms loop vs 24.8 ms hash), which is normal near a crossover. The choice depends on the row estimate, which is why misestimates usually show up as a wrong join. Hash tables spill to batches past work_mem (2 batches at a million rows). PostgreSQL 14+ can put Memoize between a loop and its inner side. MySQL has nested loop and, since 8.0.18, hash join, but no merge join.</p>",
      must: ["Nested loop: small outer, index on inner.", "Hash: large inputs, equality only, memory.", "Merge: sorted inputs."],
      nice: ["The choice comes from estimated rows, so bad estimates produce bad joins."],
      senior: ["Recorded crossovers and costs; work_mem batches; Memoize.", "MySQL: no merge join, hash join since 8.0.18."],
      flags: ["Says hash join is always best.", "Thinks merge join needs no sorted input."],
      follow: ["What does a hash join do when the hash table exceeds work_mem?"] },
    { id: "pl-oe-5", code: "D", label: "Design / debugging", diff: 3,
      prompt: "The planner underestimates WHERE country = ? AND city = ? by 10 times. How do you fix it, and could the fix make anything slower?",
      model: "<h4>Middle answer</h4><p>The planner multiplies the two selectivities as if country and city were independent, but the city determines the country. CREATE STATISTICS with dependencies (and mcv) on (country, city), then ANALYZE, lets it see the combination; the estimate went from about 190 to between 1,640 and 1,953 (three runs) for 1,965 real rows.</p><h4>Senior points</h4><p>Yes, a better estimate can produce a slower plan. In the lab the join of Berlin customers with their orders went from a nested loop (61 ms) to a hash join with a full scan of orders (316 ms), because the higher row count made 20,000 index lookups look expensive at random_page_cost 4 while the data was in memory. With random_page_cost 1.1 the planner picked the nested loop again (57 ms). So after fixing an estimate I recheck the plans of the queries that use it, and I treat the cost constants as part of the model: if the working set fits in RAM or sits on SSD, lower random_page_cost, measure, and set effective_cache_size to the real cache size. Extended statistics have to be created by hand and cost a little ANALYZE time.</p>",
      must: ["Independence assumption; correlated columns.", "CREATE STATISTICS (dependencies, mcv) + ANALYZE.", "Check the plan after the fix."],
      nice: ["Mentions ndistinct statistics for GROUP BY estimates on both columns."],
      senior: ["A correct estimate exposed wrong cost constants: 61 → 316 ms, then 57 ms with random_page_cost 1.1.", "Plan = estimates × cost constants; recheck dependent queries."],
      flags: ["Suggests hints or enable_* in production as the fix."],
      follow: ["Which kind of extended statistics helps GROUP BY country, city?"] }
  ];

  const WRONG = [
    ["The planner ignores my index, so the planner is broken.", "Often it is right: half of a random-ordered table took 175 ms by table scan and 2.25 s by index."],
    ["EXPLAIN ANALYZE only estimates, it doesn't run anything.", "It executes the query, writes included; EXPLAIN alone only plans."],
    ["Cost is in milliseconds.", "Cost is an abstract unit: one sequential page read = 1. A table scan of cost 51,667 took 103 ms in the lab; the number only ranks plans against each other."],
    ["Statistics update after every insert.", "Only ANALYZE updates them; autovacuum runs it after 50 + 10% of rows change. A 200,000-row import into 2 million rows did not trigger it."],
    ["If the estimate is correct, the plan is the best one.", "With a correct Berlin estimate the planner chose a 316 ms hash join over a 61 ms nested loop, because random_page_cost did not match cached data."],
    ["Hash join is always the fastest join.", "For 10 orders it was 17.7 ms against 0.04 ms for a nested loop."],
    ["Actual time in EXPLAIN ANALYZE is the node's total time.", "It is per loop: 0.002 ms × 200,000 loops is 400 ms."],
    ["Set random_page_cost = 1.1 everywhere, it's an SSD setting.", "It is right for cached or SSD data, but measure: at 1.1 the planner chose a 2.24 s index scan over a 0.24 s table scan."],
    ["The planner knows that city determines country.", "Not without CREATE STATISTICS: it multiplied 10% × 1% and expected 200 Berlin customers instead of 1,965."]
  ];

  Course.lesson({
    id: "m02-l03", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("esC", esC, v => { esC = v; renderES(); });
      renderES();
      segInit("xoCol", xoCol, v => { xoCol = v; renderXO(); });
      segInit("xoRpc", xoRpc, v => { xoRpc = v; renderXO(); });
      const xf = $("#xoF"); xf.value = xoF; xf.addEventListener("input", () => { xoF = +xf.value; renderXO(); });
      renderXO();
      const jn = $("#jnN"); jn.value = jnN; jn.addEventListener("input", () => { jnN = +jn.value; renderJN(); });
      renderJN();
      segInit("prP", prP, v => { prP = v; prN = v ? 1 : 3; renderPR(); });
      $("#prPlan").addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (!b) return; prN = +b.dataset.i; renderPR(); });
      renderPR();
      segInit("igC", igC, v => { igC = v; renderIG(); });
      renderIG();
      Course.onTheme(() => renderES());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
