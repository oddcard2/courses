/* Lesson V.5 (m05-l05): Document modeling.
 * Widgets: embed-or-reference helper (ed, rules), read an order three ways (rq), cost of a push as a document grows (gr),
 * elements that fit in 16 MB (lim, exact BSON arithmetic), pattern explorer (pt, static), product page with 10,000 reviews (sb),
 * one million readings in three layouts (bk), a rename across 50,000 orders (xr), validation levels and actions (va).
 * Recorded on 2026-12-20 with MongoDB 9.0.9 (docker mongo:9.0.9) as a one-node replica set, default settings,
 * one 4 vCPU VM with 16 GB; clients on the same VM (Python 3.13, PyMongo 4.20); delay proxy 2.5 ms per PING.
 * rq: [p50, p99] ms per read; one_* = one order by _id, cust_* = a customer's latest 20 orders; e = embedded, l = $lookup x2, a = app join (3 queries). 2 runs.
 * gr: per size [bytes, push p50 x2, push p99 x2, full read x2, $slice -10 read x2] ms; oplog entry 1,326-1,329 B, journal 1,536 B per push at every size.
 * sb: [p50, p99] ms x 2 runs. bk: [run1, run2] per layout. xr: [matched, modified, seconds, mixed reads, reads] per run.
 * va: transcripts from mongosh 9.0.9, shortened where marked. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  const ms = (v) => v >= 10 ? f1(v) : f2(v);
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, pct, num, cls, numSub) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><span class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</span><span class="ap-bar"><i style="width:' + Math.max(0.8, Math.min(100, pct)).toFixed(1) + '%"></i></span><span class="ap-num">' + num + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</span></div>";
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const rng = (a, f) => { const lo = Math.min(...a), hi = Math.max(...a); return f(lo) === f(hi) ? f(lo) : f(lo) + " to " + f(hi); };
  const mb = (b) => b >= 1e6 ? f1(b / 1e6) + " MB" : b >= 1e3 ? f1(b / 1e3) + " KB" : nf(b) + " B";

  /* ---------------------------------------------------------------- ed: embed or reference */
  const ED_Q = [
    ["bounded", "Bounded: one parent has a small, known maximum of these children"],
    ["together", "Read together: most reads of the parent need them"],
    ["changes", "Changes often on its own, apart from the parent"],
    ["shared", "Shared: the same child belongs to many parents"],
    ["alone", "Queried on its own, across parents"]
  ];
  const ED_EX = [
    { n: "an order's line items", a: { bounded: 1, together: 1, changes: 0, shared: 0, alone: 0 } },
    { n: "a user's addresses", a: { bounded: 1, together: 1, changes: 0, shared: 0, alone: 0 } },
    { n: "the product bought on each order line", a: { bounded: 1, together: 1, changes: 1, shared: 1, alone: 1 } },
    { n: "a product's reviews", a: { bounded: 0, together: 1, changes: 0, shared: 0, alone: 1 } },
    { n: "a sensor's readings", a: { bounded: 0, together: 0, changes: 0, shared: 0, alone: 1 } },
    { n: "an order's status history", a: { bounded: 1, together: 1, changes: 0, shared: 0, alone: 0 } }
  ];
  let edEx = 0, edA = Object.assign({}, ED_EX[0].a);
  function edVerdict(a) {
    if (!a.bounded) {
      if (a.together) return ["ref", "Subset: embed the newest few, keep all of them in their own collection",
        "There is no safe maximum, so the full set can't live in the parent: it would grow toward 16 MB and slow every write long before. The page only needs a few, so keep those few (and any summary, such as a rating) in the parent with <code>$push</code> + <code>$slice</code>, and the rest in a collection with the parent's id."];
      return ["ref", "Reference: the parent's id in each child (one-to-squillions)",
        "Unbounded and not read with the parent: each child is its own document with the parent's id and an index on it. If the children are many small, time-ordered items, group them into buckets or use a time series collection."];
    }
    if (a.shared || a.changes) {
      if (a.together) return ["ref", "Reference, plus a copy of the few fields you display (extended reference)",
        "Shared or independently changing data is referenced, so there is one source of truth. Copy only the fields every read shows, and decide how copies are updated. If the copy records history, such as the name and price at the moment of purchase, it must not follow the source at all: then it isn't a stale copy, it's the record."];
      return ["ref", "Reference",
        "Shared or changing on its own, and not needed on most reads: store the id and look it up when needed."];
    }
    if (a.alone) {
      if (a.together) return ["emb", "Embed, with a multikey index for the cross-parent queries",
        "Bounded and read with the parent, so embed. Queries across parents (\"orders containing product X\") can use an index on the embedded field. If those queries become the main workload, give the children a collection of their own instead."];
      return ["ref", "Reference: a collection of its own",
        "It is mostly read on its own, not with the parent, so embedding only makes every read of the parent carry it."];
    }
    if (a.together) return ["emb", "Embed",
      "Bounded, read with the parent, owned by it and not changing on its own: embedding saves a lookup on every read and makes parent and children one atomic write. Put the maximum in the validator (<code>maxItems</code>)."];
    return ["emb", "Embed if small, reference if large",
      "Nothing forces either. A small child costs little to carry along; a large one that most reads don't need is better referenced, because every read and every write of the parent would carry it."];
  }
  function renderEd() {
    $("#edQs").innerHTML = ED_Q.map(([k, t]) => '<div class="dc-q"><span>' + t + '</span><label class="check"><input type="checkbox" data-k="' + k + '"' + (edA[k] ? " checked" : "") + "> Yes</label></div>").join("");
    $("#edQs").querySelectorAll("input").forEach(i => i.addEventListener("change", () => { edA[i.dataset.k] = i.checked ? 1 : 0; renderEdOut(); }));
    renderEdOut();
  }
  function renderEdOut() {
    const [cls, v, why] = edVerdict(edA);
    const o = $("#edOut"); o.className = "dc-verdict" + (cls === "ref" ? " dc-ref" : ""); o.innerHTML = "For " + esc(ED_EX[edEx].n) + ": " + v;
    $("#edWhy").innerHTML = why;
  }

  /* ---------------------------------------------------------------- rq: read an order */
  const RQ = {
    local: [{ one_e: [0.222, 0.472], one_l: [0.56, 1.006], one_a: [0.818, 1.584], cust_e: [0.352, 0.763], cust_l: [1.784, 2.56], cust_a: [1.622, 3.111] },
            { one_e: [0.239, 0.5], one_l: [0.584, 1.128], one_a: [0.916, 1.764], cust_e: [0.475, 0.81], cust_l: [1.483, 2.139], cust_a: [1.359, 2.549] }],
    rtt: [{ one_e: [2.573, 3.004], one_l: [2.929, 3.418], one_a: [8.019, 9.163], cust_e: [2.662, 2.857], cust_l: [3.769, 4.449], cust_a: [8.346, 13.916] },
          { one_e: [2.56, 2.948], one_l: [2.844, 3.249], one_a: [7.807, 8.715], cust_e: [2.667, 2.937], cust_l: [3.755, 4.419], cust_a: [8.412, 13.837] }]
  };
  let rqQ = 0, rqN = 0;
  function renderRq() {
    const runs = RQ[rqN ? "rtt" : "local"], p = rqQ ? "cust_" : "one_";
    const list = [["e", "Embedded", rqQ ? "find by customer_id, sorted, limit 20" : "findOne by _id", 1],
      ["l", "Referenced, one $lookup pipeline", "orders, then $lookup items, then $lookup products", 1],
      ["a", "Referenced, joined in the application", "order(s), then items by order_id, then products by $in", 3]];
    const top = Math.max(...list.map(([k]) => mean(runs.map(r => r[p + k][0]))));
    $("#rqRows").innerHTML = list.map(([k, n, sub, rt]) => {
      const p50 = runs.map(r => r[p + k][0]), p99 = runs.map(r => r[p + k][1]);
      return row(esc(n), esc(sub) + " &middot; " + rt + " round trip" + (rt > 1 ? "s" : "") + " &middot; p99 " + rng(p99, ms) + " ms",
        mean(p50) / top * 100, rng(p50, ms) + " ms", k === "e" ? "dc-goodrow" : (k === "a" && rqN ? "dc-badrow" : ""), "median, two runs");
    }).join("");
    const e = mean(runs.map(r => r[p + "e"][0])), l = mean(runs.map(r => r[p + "l"][0])), a = mean(runs.map(r => r[p + "a"][0]));
    $("#rqWhy").innerHTML = rqN
      ? "Each round trip costs about 2.5 ms, so the network dominates. The embedded read and the <code>$lookup</code> pipeline are one request each (" + f1(e) + " and " + f1(l) + " ms); the application join is three requests in a row (" + f1(a) + " ms). The " + f1(l - e) + " ms between the first two is the join work inside the server."
      : "Without network cost, the difference is server work: the embedded read fetches " + (rqQ ? "about 10 documents through one index" : "one document") + "; the joins also look up " + (rqQ ? "about 55 line documents and their products" : "about 5 line documents and their products") + " through two more indexes. Embedded is " + f1(l / e) + " times faster than <code>$lookup</code> here.";
  }

  /* ---------------------------------------------------------------- gr: growing document */
  const GR = [
    [1034, [0.959, 0.412], [1.907, 1.701], [0.29, 0.22], [0.29, 0.2]],
    [106976, [0.983, 0.987], [1.806, 1.571], [0.35, 0.28], [0.33, 0.26]],
    [1000826, [1.954, 1.916], [2.182, 2.145], [1.21, 0.9], [0.89, 0.62]],
    [4000454, [5.013, 3.02], [8.087, 5.01], [4.99, 3.19], [2.34, 1.13]],
    [8000981, [8.792, 5.973], [11.008, 6.465], [13.97, 10.93], [5.08, 2.65]],
    [15000924, [12.977, 10.08], [22.189, 12.1], [25.06, 23.58], [5.88, 4.85]]
  ];
  const GR_OPLOG = [1326, 1327, 1328, 1328, 1328, 1329], GR_CHILD = [0.433, 0.568];
  let grS = 5;
  function renderGr() {
    const g = GR[grS];
    $("#grK").innerHTML = kpi("DOCUMENT SIZE", mb(g[0]), nf(g[0]) + " bytes") + kpi("OPLOG ENTRY PER PUSH", nf(GR_OPLOG[grS]) + " B", "a diff, not the document", "dc-ok") +
      kpi("JOURNAL PER PUSH", "1,536 B", "WiredTiger log bytes written", "dc-ok") + kpi("PUSH, 99TH PERCENTILE", rng(g[2], ms) + " ms", "two runs");
    const top = 25.06;
    const list = [["One $push of 1 KB", "updateOne with $push", g[1], g[3] && 0],
      ["Read the whole document", "findOne", g[3]],
      ["Read the last 10 elements", "findOne with {items: {$slice: -10}}", g[4]],
      ["Baseline: insert a separate 1 KB document", "insertOne into a child collection", GR_CHILD]];
    $("#grRows").innerHTML = list.map(([n, sub, v], i) => row(esc(n), sub.replace(/(\{.*\})/, "<code>$1</code>"), mean(v) / top * 100, rng(v, ms) + " ms",
      i === 3 ? "dc-goodrow" : (mean(v) > 3 ? "dc-badrow" : ""), v.map(ms).join(" and "))).join("");
    $("#grWhy").innerHTML = grS < 2
      ? "At this size the document is cheap to rebuild, so a push costs about what an insert does. Nothing here warns you about what comes later."
      : "The update path builds a complete new version of the " + mb(g[0]) + " document for every push, which is CPU and memory traffic proportional to the size, even though only 1 KB changed and only " + nf(GR_OPLOG[grS]) + " bytes go to the oplog. Reads are worse, because the whole document is loaded and, without a projection, sent to the client.";
  }

  /* ---------------------------------------------------------------- lim: how many fit */
  const LIMIT = 16777216;
  const cstr = (s) => s.length + 1;
  const strV = (len) => 4 + len + 1;
  function docV(fields) { return 4 + fields.reduce((t, [k, v]) => t + 1 + cstr(k) + v, 0) + 1; }
  const LIM_E = [
    { n: "1,000-character string", show: () => '"xxxxxxxx&hellip;"  <i>(1,000 characters)</i>', v: () => strV(1000) },
    { n: "order line", show: () => '{ product_id: 12345, name: "Product 00042 kettle", price: 39.9, qty: 2 }', v: () => docV([["product_id", 4], ["name", strV(20)], ["price", 8], ["qty", 4]]) },
    { n: "reading", show: () => "{ t: ISODate(&hellip;), v: 20.5 }", v: () => docV([["t", 8], ["v", 8]]) },
    { n: "comment", show: (L) => '{ user: "user123456", ts: ISODate(&hellip;), text: "&hellip;" }  <i>(text: ' + L + " characters)</i>", v: (L) => docV([["user", strV(10)], ["ts", 8], ["text", strV(L)]]) },
    { n: "ObjectId", show: () => "ObjectId('6b285a6f3f180cec42d189c9')", v: () => 12 }
  ];
  let limE = 0, limL = 280;
  function limTotal(v, n) {
    let s = 4 + (1 + 4 + 4) + (1 + 6) + 4 + 1 + 1, d = 1, start = 0;
    while (start < n) { const end = Math.min(n, Math.pow(10, d)); s += (end - start) * (1 + d + 1 + v); start = end; d++; }
    return s;
  }
  function limFit(v) { let lo = 0, hi = 3000000; while (lo < hi) { const m = Math.floor((lo + hi + 1) / 2); if (limTotal(v, m) <= LIMIT) lo = m; else hi = m - 1; } return lo; }
  function renderLim() {
    const e = LIM_E[limE], v = e.v(limL), n = limFit(v);
    $("#limL").closest(".ctl").hidden = limE !== 3;
    $("#limLo").textContent = limL;
    $("#limDoc").innerHTML = "{ _id: 1, items: [ " + e.show(limL) + ", &hellip; ] }";
    $("#limK").innerHTML = kpi("BYTES PER ELEMENT", nf(v + 2) + " to " + nf(v + 8), "value " + nf(v) + " B + type byte + index key") +
      kpi("ELEMENTS THAT FIT", nf(n), "the next one fails with code 10334", "dc-warn") + kpi("DOCUMENT AT THAT POINT", nf(limTotal(v, n)), "of 16,777,216 bytes") +
      kpi("1,000 ELEMENTS", mb(limTotal(v, 1000)), "a more typical size");
    $("#limWhy").innerHTML = limE === 0
      ? "Exactly what the server did: 16,589 strings, 16,776,984 bytes, then <code>Resulting document after update is larger than 16777216</code>. Each element is 1,005 bytes of string value plus 1 type byte plus its index as a key (\"16588\" and a terminating zero, 6 bytes)."
      : "Index keys matter for small elements: element 12 needs the key \"12\" (3 bytes with its terminator), element 123,456 needs 7. For a " + nf(v) + "-byte element that is " + f1(7 / (v + 8) * 100) + "% of the space at the end of a long array.";
  }

  /* ---------------------------------------------------------------- pt: patterns */
  const PT = [
    { b: "product", a: "product + reviews",
      before: '{ _id: 7, name: "Kettle", price: 39.9,\n  reviews: [ { user: "u1", rating: 5, text: "&hellip;" },\n             &hellip; 10,000 reviews, 3 MB &hellip; ] }',
      after: '{ _id: 7, name: "Kettle", price: 39.9,\n  <b>recent: [ &hellip; the 10 newest reviews &hellip; ]</b>,\n  <b>rating_sum: 41210, rating_count: 10000</b> }\n\n// reviews collection, one per review\n{ <b>product_id: 7</b>, ts: &hellip;, user: "u1", rating: 5, text: "&hellip;" }',
      use: "Use when a page shows a few of many children: the newest reviews, the top comments, the last orders.",
      cost: "Two writes per new child (insert + <code>$push</code> with <code>$slice</code>), and the subset is a copy that can briefly disagree with the collection." },
    { b: "one document per reading", a: "one document per sensor-hour",
      before: '{ sensor_id: 12, ts: ISODate("2026-12-01T10:00:00Z"), v: 20.4 }\n{ sensor_id: 12, ts: ISODate("2026-12-01T10:00:10Z"), v: 20.6 }\n&hellip; 360 documents per sensor-hour, 360 index entries',
      after: '{ sensor_id: 12, <b>start: ISODate("2026-12-01T10:00:00Z")</b>,\n  <b>n: 360, sum: 7344.1, min: 19.2, max: 21.8</b>,\n  <b>r: [ { t: &hellip;, v: 20.4 }, { t: &hellip;, v: 20.6 }, &hellip; ]</b> }',
      use: "Use for many small, time-ordered items read by range: measurements, events, page views. Prefer a time series collection, which does this inside the server.",
      cost: "Each insert becomes an update of a growing bucket (ingest took 10 times longer in our run); a bucket needs a cap (<code>n: {$lt: 360}</code> in the filter) so it stays bounded." },
    { b: "average computed on every read", a: "average maintained on every write",
      before: 'db.reviews.aggregate([\n  { $match: { product_id: 7 } },\n  { $group: { _id: null, avg: { $avg: "$rating" } } } ])\n// reads 10,000 reviews per page view',
      after: '{ _id: 7, name: "Kettle",\n  <b>rating_sum: 41210, rating_count: 10000</b> }\n\n// on each new review:\n{ $inc: { <b>rating_sum: 5, rating_count: 1</b> } }',
      use: "Use when a value is read much more often than its inputs change: totals, counts, averages, a leaderboard rank.",
      cost: "Every write that changes an input must update the result, or a job recomputes it; a missed update leaves it wrong until the next full recomputation." },
    { b: "reference only", a: "reference + copied fields",
      before: '{ _id: 1001, customer_id: 42, items: [ &hellip; ] }\n// the order list needs the customer\'s name:\n// one more lookup per order',
      after: '{ _id: 1001,\n  <b>customer: { id: 42, name: "Ana Ruiz" }</b>,\n  items: [ &hellip; ] }',
      use: "Use when every read of A shows a few fields of B: the customer's name on an order, the author's name on a post.",
      cost: "The copy must be updated when the source changes (an <code>updateMany</code> that readers see half-done) or accepted as stale. Copy fields that rarely change." },
    { b: "every book embeds its buyers", a: "the few big books overflow",
      before: '{ _id: "b1", title: "A quiet novel",\n  buyers: [ &hellip; 340 ids &hellip; ] }\n{ _id: "b2", title: "The bestseller",\n  buyers: [ &hellip; 3,000,000 ids: over 16 MB &hellip; ] }',
      after: '{ _id: "b2", title: "The bestseller",\n  buyers: [ &hellip; first 1,000 ids &hellip; ], <b>has_extras: true</b> }\n\n<b>{ book_id: "b2", page: 1, buyers: [ &hellip; 1,000 ids &hellip; ] }</b>\n<b>{ book_id: "b2", page: 2, buyers: [ &hellip; ] }</b>',
      use: "Use when almost every document fits the simple model and a few don't: popular products, celebrity accounts, very large tenants.",
      cost: "The application must check the flag and handle the overflow path, which is tested less often than the common one." },
    { b: "two shapes, no marker", a: "shapes marked with a version",
      before: '{ _id: 1, name: "Ana Ruiz", phone: "+351 &hellip;" }\n{ _id: 2, name: "Ben Ito",\n  contact: { phones: [ &hellip; ], email: &hellip; } }\n// which shape is this?',
      after: '{ _id: 1, <b>schema_version: 1</b>, name: &hellip;, phone: &hellip; }\n{ _id: 2, <b>schema_version: 2</b>, name: &hellip;,\n  contact: { phones: [ &hellip; ], email: &hellip; } }\n// validator: oneOf version 1 / version 2',
      use: "Use whenever a collection changes shape: the application reads both versions and migrates old documents on write or in a background job.",
      cost: "The code carries both shapes until the migration finishes; the validator must accept both until then." }
  ];
  let ptP = 0;
  function renderPt() {
    const p = PT[ptP];
    $("#ptBt").textContent = "Before: " + p.b; $("#ptAt").textContent = "After: " + p.a;
    $("#ptB").innerHTML = p.before; $("#ptA").innerHTML = p.after;
    $("#ptPros").innerHTML = "<p><b>When:</b> " + p.use + "</p><p><b>What it costs:</b> " + p.cost + "</p>";
  }

  /* ---------------------------------------------------------------- sb: subset and computed */
  const SB = {
    page: [["full", "All embedded: findOne", "transfers the 3.07 MB document", [[7.305, 8.908], [7.145, 14.718]]],
      ["agg", "All embedded: aggregation with $slice and $avg", "server loads 3.07 MB, returns about 4 KB", [[2.84, 3.505], [2.26, 2.876]]],
      ["sub", "Subset + computed: findOne", "3.9 KB document, average = sum / count", [[0.243, 0.538], [0.194, 0.351]]],
      ["refs", "Referenced, rating stored: 2 queries", "product, then 10 newest reviews by index", [[0.469, 1.207], [0.424, 0.87]]],
      ["ref", "Referenced, average computed on read: 3 queries", "product, 10 newest, $group over 10,000 reviews", [[5.89, 6.696], [5.172, 5.959]]]],
    add: [["full", "All embedded: $push into the 3 MB document", "1 write", [[6.007, 7.481], [4.431, 6.061]]],
      ["sub", "Subset + computed: insert, then $push + $slice + $inc", "2 writes", [[1.836, 2.729], [1.176, 3.137]]],
      ["ref", "Referenced: insert the review", "1 write; the average is computed on read", [[0.612, 1.619], [0.407, 1.649]]]]
  };
  let sbO = 0;
  function renderSb() {
    const list = SB[sbO ? "add" : "page"];
    const top = Math.max(...list.map(r => mean(r[3].map(x => x[0]))));
    $("#sbRows").innerHTML = list.map(([k, n, sub, runs]) => {
      const p50 = runs.map(r => r[0]), p99 = runs.map(r => r[1]);
      return row(esc(n).replace(/\$(\w+)/g, "<code>$$$1</code>"), esc(sub) + " &middot; p99 " + rng(p99, ms) + " ms", mean(p50) / top * 100, rng(p50, ms) + " ms",
        k === "sub" && !sbO ? "dc-goodrow" : (mean(p50) > 4 ? "dc-badrow" : ""), "median, two runs");
    }).join("");
    $("#sbWhy").innerHTML = sbO
      ? "Pushing into the 3 MB document rebuilds it for each review, so the embedded write is the slowest. The subset pays for two round trips and two writes, still four times cheaper than rewriting 3 MB. The plain insert is cheapest because it postpones the work to every read."
      : "The page needs about 4 KB. Only the subset document stores exactly that. Everything else either moves 3 MB (embedded), loads 3 MB inside the server (aggregation), or recomputes the average from 10,000 reviews on every view (referenced without a stored rating).";
  }

  /* ---------------------------------------------------------------- bk: bucket */
  const BK = {
    docs: { readings: [1000000, 1000000], buckets: [2800, 2800], tsc: [2800, 2800] },
    disk: { readings: [22343680, 22577152], buckets: [15691776, 15503360], tsc: [2912256, 3088384] },
    index: { readings: [56205312, 58548224], buckets: [315392, 286720], tsc: [5267456, 7385088] },
    ingest: { readings: [6.2, 6.5], buckets: [59.6, 60.0], tsc: [8.0, 7.6] },
    query: { readings: [[7.68, 9.01], [5.45, 8.26]], buckets: [[0.5, 0.82], [0.46, 0.76]], tsc: [[1.28, 1.54], [1.02, 1.25]] }
  };
  const BK_M = ["docs", "disk", "index", "ingest", "query"];
  let bkM = 0;
  function renderBk() {
    const m = BK_M[bkM], d = BK[m];
    const names = [["readings", "One document per reading", "index on sensor_id, ts"], ["buckets", "Hourly buckets (hand-made)", "about 360 readings per document"], ["tsc", "Time series collection", "MongoDB's own buckets, columns compressed"]];
    const val = (k) => m === "query" ? d[k].map(r => r[0]) : d[k];
    const top = Math.max(...names.map(([k]) => mean(val(k))));
    const fmt = { docs: nf, disk: mb, index: mb, ingest: (v) => f1(v) + " s", query: (v) => ms(v) + " ms" }[m];
    $("#bkRows").innerHTML = names.map(([k, n, sub]) => {
      const v = val(k);
      const extra = m === "query" ? " &middot; p99 " + rng(d[k].map(r => r[1]), ms) + " ms" : (m === "docs" && k === "tsc" ? " &middot; buckets the server created" : "");
      const best = Math.min(...names.map(([j]) => mean(val(j)))) === mean(v);
      return row(esc(n), esc(sub) + extra, mean(v) / top * 100, rng(v, fmt), best ? "dc-goodrow" : (mean(v) === top ? "dc-badrow" : ""), m === "docs" ? "" : "two runs");
    }).join("");
    $("#bkWhy").innerHTML = {
      docs: "A million tiny documents each carry their own field names, <code>_id</code> and index entries. 2,800 buckets carry them once per hour per sensor.",
      disk: "Compressed on disk, hand-made buckets save about a third; the time series collection stores each field as a compressed column inside its buckets and needs about an eighth.",
      index: "The per-reading index has a million entries on two fields. The bucket index has 2,800. The time series collection keeps its own index on the meta field and time.",
      ingest: "Inserting a document is cheap. Updating a bucket means rebuilding a document of up to about 360 readings for every new reading: ten times slower here. The time series collection appends inside the server and stays close to plain inserts.",
      query: "The 24-hour average reads 8,640 documents one per reading, 24 hand-made buckets (and uses their stored <code>sum</code> and <code>n</code>, the computed pattern), or the server's compressed buckets."
    }[m];
  }

  /* ---------------------------------------------------------------- xr: extended reference rename */
  const XR = [[50000, 50000, 0.52, 1266, 3259], [50000, 50000, 0.48, 1059, 3095], [50000, 50000, 0.48, 1076, 2887]];
  let xrR = 0;
  function renderXr() {
    const r = XR[xrR];
    $("#xrK").innerHTML = kpi("ORDERS UPDATED", nf(r[1]), "matched " + nf(r[0])) + kpi("TIME", f2(r[2]) + " s", "one updateMany") +
      kpi("READS THAT SAW A MIX", nf(r[3]), "first order renamed, last not", "dc-bad") + kpi("ALL READS", nf(r[4]), "0.5 s before, during, 0.3 s after");
    $("#xrWhy").innerHTML = "The reader made about " + nf(r[4] / (r[2] + 0.8)) + " pairs of reads a second, so roughly " + nf(r[4] / (r[2] + 0.8) * r[2]) + " fell inside the " + f2(r[2]) + " s update, and " + nf(r[3]) + " of them were mixed: in practice every read during the update saw some orders renamed and some not. Each order changed atomically; the set of orders did not.";
  }

  /* ---------------------------------------------------------------- va: validation */
  const VA = [
    { s: "val&gt; db.orders.insertOne({_id: 3, customer_id: 8, status: 'paid',\n      items: [{product_id: 5, qty: 0, price: 9.5}]})\nUncaught:\nMongoServerError: Document failed validation\nAdditional information: {\n  failingDocumentId: 3,\n  details: { operatorName: '$jsonSchema', schemaRulesNotSatisfied: [ {\n    operatorName: 'properties', propertiesNotSatisfied: [ {\n      propertyName: 'items', details: [ {\n        operatorName: 'items',\n        reason: 'At least one item did not match the sub-schema',\n        itemIndex: 0, details: [ &hellip; {\n          propertyName: 'qty', details: [ {\n            operatorName: 'minimum', specifiedAs: { minimum: 1 },\n            reason: 'comparison failed', consideredValue: 0 } ] } ] } ] } ] } ] }\n}   <i>(nesting shortened)</i>",
      k: [["STORED", "no", "dc-ok"], ["ERROR CODE", "121", ""], ["LOGGED", "no", ""]],
      why: "The default: <code>strict</code> + <code>error</code>. The error names the document, the array element (<code>itemIndex: 0</code>), the field, the rule and the value. Drivers expose it as <code>errInfo</code>." },
    { s: "val&gt; db.orders.updateOne({_id: 2}, {$set: {note: 'call customer'}})\nUncaught:\nMongoServerError: Plan executor error during update :: caused by ::\nDocument failed validation\nAdditional information: { failingDocumentId: 2, details: { &hellip;\n  propertyName: 'customer_id' &hellip; reason: 'type did not match',\n    consideredValue: '7', consideredType: 'string'\n  propertyName: 'status' &hellip; reason: 'value was not found in enum',\n    consideredValue: 'PAID'\n  propertyName: 'items' &hellip; operatorName: 'minItems',\n    numberOfItems: 0 &hellip; } }   <i>(shortened)</i>",
      k: [["UPDATED", "no", "dc-bad"], ["REASON", "old document invalid", ""], ["LEVEL", "strict", ""]],
      why: "Document 2 was stored before the validator existed. Under <code>strict</code>, every update checks the whole resulting document, so even setting an unrelated <code>note</code> fails until someone fixes the three old problems. That can break a running application the moment a validator is added." },
    { s: "val&gt; db.runCommand({collMod: 'orders', validationLevel: 'moderate'})\n{ ok: 1, &hellip; }\nval&gt; db.orders.updateOne({_id: 2}, {$set: {note: 'call customer'}})\n{\n  acknowledged: true,\n  insertedId: null,\n  matchedCount: 1,\n  modifiedCount: 1,\n  upsertedCount: 0\n}\nval&gt; db.orders.updateOne({_id: 1}, {$set: {status: 'lost'}})\nUncaught MongoServerError: Plan executor error during update :: caused by ::\nDocument failed validation",
      k: [["OLD INVALID DOC", "updated", "dc-warn"], ["VALID DOC MADE INVALID", "rejected", "dc-ok"], ["LEVEL", "moderate", ""]],
      why: "<code>moderate</code> checks inserts and updates to documents that are valid now, and leaves documents that were already invalid alone. It is the level for the migration period: new data is clean, old data can still be worked on." },
    { s: "val&gt; db.runCommand({collMod: 'orders', validationLevel: 'strict',\n                       validationAction: 'warn'})\n{ ok: 1, &hellip; }\nval&gt; db.orders.insertOne({_id: 4, customer_id: 8, status: 'paid',\n      items: [{product_id: 5, qty: 0, price: 9.5}]})\n{ acknowledged: true, insertedId: 4 }\n\n<i>mongod log:</i>\n{\"s\":\"W\", \"c\":\"STORAGE\", \"id\":20294,\n \"msg\":\"Document would fail validation\",\n \"attr\":{\"namespace\":\"val.orders\", \"document\":{\"_id\":4, &hellip;},\n         \"errInfo\":{\"failingDocumentId\":4, &hellip;}}}",
      k: [["STORED", "yes", "dc-bad"], ["CLIENT SAW AN ERROR", "no", "dc-warn"], ["LOGGED", "yes, id 20294", ""]],
      why: "<code>warn</code> accepts the document and writes a warning with the full document and the reason. Use it to measure what a new validator would reject before enforcing it, not as a permanent setting: nothing stops the bad data." },
    { s: "val&gt; db.runCommand({collMod: 'orders', validationAction: 'errorAndLog'})\n{ ok: 1, &hellip; }\nval&gt; db.orders.insertOne({_id: 5, customer_id: 8, status: 'lost',\n      items: [{product_id: 5, qty: 1, price: 9.5}]})\nUncaught:\nMongoServerError: Document failed validation &hellip;\n\n<i>mongod log:</i>\n{\"s\":\"W\", \"c\":\"STORAGE\", \"id\":7488700,\n \"msg\":\"Document failed validation\",\n \"attr\":{\"namespace\":\"val.orders\", \"document\":{\"_id\":5, &hellip;},\n         \"errInfo\":{&hellip; \"consideredValue\":\"lost\" &hellip;}}}",
      k: [["STORED", "no", "dc-ok"], ["CLIENT SAW AN ERROR", "yes", "dc-ok"], ["LOGGED", "yes, id 7488700", ""]],
      why: "<code>errorAndLog</code> (8.1+) rejects like <code>error</code> and also logs the attempt, so the operations team sees rejected writes without relying on every client to report them." },
    { s: "val&gt; db.runCommand({collMod: 'orders', prepareConstraintValidationLevel: true})\n{ ok: 1, &hellip; }\nval&gt; db.runCommand({collMod: 'orders', validationLevel: 'constraint'})\nUncaught MongoServerError[Location12370902]: Cannot upgrade validationLevel\nto 'constraint': the collection contains documents that do not satisfy the\nvalidator. First offending document _id: 2 Run db.orders.find({\"$nor\": [\n{ $jsonSchema: &hellip; }]}) to find non-compliant documents.\nval&gt; db.orders.find({$nor: [schema]}, {_id: 1})\n[ { _id: 2 }, { _id: 4 } ]",
      k: [["LEVEL CHANGED", "no", "dc-ok"], ["SCAN", "whole collection", "dc-warn"], ["NAMES", "first offender", ""]],
      why: "Switching to <code>constraint</code> (9.0) scans every document and refuses if any violates the validator. The prepare step first blocks bypassing and validator changes so no new invalid document can appear during the scan. Fix or migrate the offenders, then switch." },
    { s: "val&gt; db.runCommand({insert: 'orders', documents: [{_id: 9}],\n                       bypassDocumentValidation: true}).writeErrors\n[\n  {\n    index: 0,\n    code: 2,\n    errmsg: \"bypassDocumentValidation is not permitted with 'constraint'\n             validationLevel\"\n  }\n]\n\n<i>under strict, the same command:</i>\n{ n: 1, ok: 1, &hellip; }",
      k: [["STORED", "no", "dc-ok"], ["UNDER STRICT", "stored", "dc-bad"], ["LEVEL", "constraint", ""]],
      why: "With <code>strict</code>, any user with the <code>bypassDocumentValidation</code> privilege (and every migration or restore tool that uses it) can write invalid documents. <code>constraint</code> removes that escape hatch, which is what makes its guarantee about stored data true." },
    { s: "val&gt; db.runCommand({collMod: 'orders',\n        validator: {$jsonSchema: {required: ['customer_id']}}})\nUncaught MongoServerError[BadValue]: Failed to set validation options ::\ncaused by :: Validator cannot be changed when Validation level is 'constraint'\nval&gt; db.runCommand({collMod: 'orders', validationAction: 'warn'})\nUncaught MongoServerError[BadValue]: Failed to set validation options ::\ncaused by :: Validation action of 'warn' is not allowed when Validation level\nis 'constraint'",
      k: [["VALIDATOR CHANGED", "no", "dc-ok"], ["WARN ALLOWED", "no", "dc-ok"], ["TO CHANGE RULES", "strict, change, constraint", ""]],
      why: "A schema change under <code>constraint</code> is three steps: drop to <code>strict</code>, change the validator, switch back (which scans the collection again). Plan that scan for large collections." }
  ];
  let vaC = 0;
  function renderVa() {
    const c = VA[vaC];
    $("#vaIn").innerHTML = c.s;
    $("#vaK").innerHTML = c.k.map(([k, v, cls]) => kpi(k, v, "", cls)).join("");
    $("#vaWhy").innerHTML = c.why;
  }

  /* ---------------------------------------------------------------- cards, quiz, interview, wrong answers */
  const CARDS = [
    ["The three things a MongoDB document is the unit of", "Reading (one lookup returns it all), atomicity (one write to one document is atomic, however many fields) and writing (any change builds a new version of the whole document; max 16 MiB)."],
    ["The modeling rule in one line", "Data that is accessed together is stored together. Design from the queries and their frequencies, not from the entities."],
    ["One-to-few, one-to-many, one-to-squillions", "Few: embed the children. Many: array of child ids in the parent, or parent id in each child. Squillions: parent id in each child, never an array in the parent."],
    ["Four questions after cardinality", "Read together? Changes often on its own? Shared by many parents? Queried on its own? Yes to the first and no to the rest means embed."],
    ["Why is a product's price copied into an order line?", "It records what was sold at what price. It is history and must not follow later catalog changes, so it isn't stale denormalized data."],
    ["Embedded vs $lookup vs application join, measured", "One order: 0.22 to 0.24 ms, 0.56 to 0.58 ms, 0.82 to 0.92 ms on one machine. With a 2.5 ms round trip: 2.6, 2.8 to 2.9 and 7.8 to 8.0 ms. The round trips hurt most."],
    ["What $lookup needs", "An index on the foreignField; without it each input document scans the foreign collection. And it is still one lookup per input document per stage."],
    ["The 16 MB limit", "16,777,216 bytes per document. An update that would exceed it fails with code 10334, \"Resulting document after update is larger than 16777216\"; nothing is truncated."],
    ["What a $push into a 15 MB document cost", "10 to 13 ms instead of 0.4 to 1 ms; a full read 24 to 25 ms. The oplog entry stayed 1.3 KB and the journal 1.5 KB: the cost is rebuilding and moving the document."],
    ["Write amplification in a big document", "100 pushes (100 KB) into a 15 MB document plus a checkpoint wrote 185 to 213 MB from the cache to disk; into a small one, 3 to 17 MB."],
    ["Subset pattern", "Embed the few children the page shows (newest 10 reviews) and keep all of them in their own collection. Page: 0.19 to 0.24 ms vs 7.1 to 7.3 ms for 10,000 embedded."],
    ["Computed pattern", "Maintain the result on write ($inc rating_sum and rating_count) instead of recomputing on read. Saved 5 ms per page view against $group over 10,000 reviews."],
    ["Bucket pattern", "Group many small time-ordered items into one document per period. 1M readings became 2,800 documents; the 24 h query fell from 5.5 to 7.7 ms to 0.5 ms; ingest went from 6 s to 60 s."],
    ["Bucket vs time series collection", "A time series collection buckets inside the server: ingest 7.6 to 8.0 s, 3 MB on disk (vs 22 MB per reading), query 1.0 to 1.3 ms. Use it for measurements."],
    ["Extended reference", "Store the id plus the few fields every read shows. The copies must be updated (updateMany, readers see it half-done) or accepted as stale."],
    ["Outlier pattern", "Keep the simple embedded model for the typical document; flag the rare huge one (has_extras: true) and move its overflow into extra documents."],
    ["validationLevel values", "off; moderate (doesn't check updates to already-invalid documents); strict (default: checks every insert and update); constraint (9.0: every stored document is valid, no bypass, validator frozen)."],
    ["validationAction values", "error (default, reject), warn (accept and log id 20294), errorAndLog (8.1+: reject and log). constraint allows only error or errorAndLog."],
    ["Finding documents that break a validator", "db.coll.find({$nor: [validator]}). The 9.0 constraint upgrade refuses and names the first offender until none are left."],
    ["Schema versioning", "Mark each document's shape (schema_version), read both shapes, migrate old ones on write or in a background job, accept both in the validator with oneOf until done."]
  ];
  const QS = [
    { id: "dc-q1", type: "single", diff: 1, stem: "<p>An order has 1 to 50 line items. Every order view shows all of them, and lines are never queried without their order. How should you store them?</p>",
      options: [["A collection of line documents, each with <code>order_id</code>", "Wrong: that pays a second lookup (or a join) on every order view for data that is always needed and always bounded."],
        ["An array of line ids in the order, lines in their own collection", "Wrong: that is the one-to-many layout for children that are too big or too many to embed. These are neither."],
        ["Embedded as an array of sub-documents in the order", "Correct. Bounded, read together, owned by the order: one read, one atomic write. Put the maximum in the validator with <code>maxItems</code>."],
        ["In a separate database, so they can scale independently", "Wrong: nothing about line items needs independent scaling, and it makes every order view a cross-database join."]], correct: [2],
      explain: "<p>Embedding also makes placing an order one atomic insert, with no multi-document transaction. Recorded: reading an embedded order took 0.22 to 0.24 ms against 0.56 to 0.58 ms with <code>$lookup</code>.</p>" },
    { id: "dc-q2", type: "single", diff: 2, stem: "<p>Reading one order with its items and product names, a client 2.5 ms away from the server measured three designs. Which ranking did we record (fastest first)?</p>",
      options: [["Embedded (2.6 ms), one $lookup pipeline (2.8 to 2.9 ms), application join with three queries (7.8 to 8.0 ms)", "Correct. The embedded read and <code>$lookup</code> are one round trip each; the application join is three in a row."],
        ["Application join, then $lookup, then embedded", "Wrong: the application join pays three round trips and was the slowest by far."],
        ["$lookup, then embedded, then application join", "Wrong: <code>$lookup</code> still does the join work on the server, so it is slightly slower than the embedded read."],
        ["All three within 0.1 ms of each other", "Wrong: the application join was three times slower because of its round trips."]], correct: [0],
      explain: "<p>On one machine the ranking is the same but the gaps are server work: 0.22 to 0.24, 0.56 to 0.58 and 0.82 to 0.92 ms. Across a network, round trips dominate.</p>" },
    { id: "dc-q3", type: "single", diff: 2, stem: "<p>A blog stores comments as an array inside each post. One viral post gets a new comment every second. What happens first?</p>",
      options: [["MongoDB moves the overflow into a new document automatically", "Wrong: nothing is moved or split for you."],
        ["The oldest comments are truncated at 16 MB", "Wrong: nothing is truncated; the write fails."],
        ["Nothing until 16 MB, because MongoDB only stores the diff", "Wrong: the oplog records a diff, but the server still rebuilds the whole document on every update and every read loads it."],
        ["Every write and read of that post slows down as it grows, and at 16 MB every new comment fails with code 10334", "Correct. Recorded: a push took 10 to 13 ms at 15 MB instead of 0.4 to 1 ms, and the next push past 16,777,216 bytes failed."]], correct: [3],
      explain: "<p>Comments are one-to-many or one-to-squillions: store them in their own collection with <code>post_id</code>, and embed the newest few (subset) if the post page shows them.</p>" },
    { id: "dc-q4", type: "single", diff: 3, stem: "<p>Each push of 1 KB into a 15 MB document wrote a 1.3 KB oplog entry and 1.5 KB of journal. What did 100 such pushes plus one checkpoint write from the WiredTiger cache to disk?</p>",
      options: [["About 130 KB: 100 oplog entries", "Wrong: the oplog is small, but the data pages hold whole documents."],
        ["185 to 213 MB: the document's pages are written whole, repeatedly", "Correct. WiredTiger has no in-place update; modified documents are written out as whole values when pages are evicted or checkpointed."],
        ["About 15 MB: the document once, at the checkpoint", "Wrong: eviction wrote it several times before the checkpoint."],
        ["Nothing until the next checkpoint, then exactly 100 KB", "Wrong: the change is not written as a delta in the data file."]], correct: [1],
      explain: "<p>100 KB of new data caused about 2,000 times as much writing. The same 100 pushes into a small document wrote 3 to 17 MB, most of it background writes.</p>" },
    { id: "dc-q5", type: "single", diff: 2, stem: "<p>A product page shows the product, the 10 newest of its 10,000 reviews and the average rating. Which design served it fastest in our run?</p>",
      options: [["All reviews embedded, read with findOne", "Wrong: 7.1 to 7.3 ms to move a 3 MB document for 4 KB of content."],
        ["All reviews embedded, with an aggregation that slices and averages on the server", "Wrong: better (2.3 to 2.8 ms) but the server still loads 3 MB per view."],
        ["The 10 newest reviews and a stored rating sum and count in the product, all reviews in their own collection", "Correct. Subset plus computed: one 3.9 KB read, 0.19 to 0.24 ms."],
        ["Reviews referenced, average computed with $group on each view", "Wrong: 5.2 to 5.9 ms, because each view reads 10,000 reviews."]], correct: [2],
      explain: "<p>The price is on the write side: adding a review took two writes (1.2 to 1.8 ms) instead of one insert (0.4 to 0.6 ms).</p>" },
    { id: "dc-q6", type: "single", diff: 2, stem: "<p>You store one million sensor readings as hourly buckets written with an upsert per reading. Compared with one document per reading, what did we measure?</p>",
      options: [["Fewer documents and a smaller index, but ingest about 10 times slower", "Correct. 2,800 documents, a 0.3 MB index and a 0.5 ms query, but 60 s to load against 6 to 6.5 s."],
        ["Everything better, including ingest", "Wrong: each reading became an update of a growing bucket, which is much more work than an insert."],
        ["More disk space, because arrays are stored uncompressed", "Wrong: buckets used less disk (15.5 to 15.7 MB against 22.3 to 22.6 MB)."],
        ["Slower 24-hour queries, because arrays can't be indexed", "Wrong: the query read 24 bucket documents instead of 8,640 and was over 10 times faster."]], correct: [0],
      explain: "<p>A time series collection got most of both: 7.6 to 8.0 s ingest, 2.9 to 3.1 MB on disk and a 1.0 to 1.3 ms query.</p>" },
    { id: "dc-q7", type: "single", diff: 3, stem: "<p>A product's name is copied into 50,000 orders. You rename it with one <code>updateMany</code> that took about 0.5 s. What did a reader polling the first and the last of those orders see during the update?</p>",
      options: [["Always both old or both new: updateMany is atomic", "Wrong: only each single document is updated atomically."],
        ["Never the new name until the update finished", "Wrong: each order becomes visible as soon as it is updated."],
        ["An error while the update held a collection lock", "Wrong: reads continued normally."],
        ["The first order renamed and the last not, in about every read during the update", "Correct. 1,059 to 1,266 mixed pairs across three runs."]], correct: [3],
      explain: "<p>Copies kept for display are eventually consistent with their source. If several copies must change together for every reader, keep them in one document or use a transaction.</p>" },
    { id: "dc-q8", type: "single", diff: 2, stem: "<p>A collection has a validator at the default level. A document inserted before the validator was added is invalid. What happens when an application sets an unrelated field on it?</p>",
      options: [["It succeeds: validation only checks the fields an update touches", "Wrong: the whole resulting document is checked."],
        ["It fails with code 121, Document failed validation", "Correct. The default level is <code>strict</code>, which checks every update's result. Under <code>moderate</code> the same update succeeds."],
        ["It succeeds and writes a warning to the log", "Wrong: that is <code>validationAction: \"warn\"</code>, not the default."],
        ["The validator can't be added while invalid documents exist", "Wrong: adding a validator doesn't scan existing data (only switching to <code>constraint</code> does)."]], correct: [1],
      explain: "<p>Adding a strict validator can break updates to old documents immediately. Use <code>moderate</code> during a migration and find the offenders with <code>{$nor: [validator]}</code>.</p>" },
    { id: "dc-q9", type: "single", diff: 3, stem: "<p>What does the <code>constraint</code> validation level, new in MongoDB 9.0, guarantee that <code>strict</code> doesn't?</p>",
      options: [["That inserts are validated", "Wrong: <code>strict</code> validates inserts too."],
        ["That validation runs faster", "Wrong: it adds a full scan when you switch it on."],
        ["That every document stored in the collection satisfies the validator: it scans before enabling, forbids bypassDocumentValidation and freezes the validator", "Correct. Recorded: it refused to switch on and named document 2, then refused a bypass, a new validator and the <code>warn</code> action."],
        ["That invalid documents are moved to a quarantine collection", "Wrong: no such feature; you fix or migrate them yourself."]], correct: [2],
      explain: "<p><code>strict</code> only checks new writes; documents written before the validator or with bypass can stay. <code>constraint</code> makes the guarantee about the stored data.</p>" },
    { id: "dc-q10", type: "multi", diff: 2, stem: "<p>Which of these copies in an order document should <b>not</b> be updated when the source changes? Select all that apply.</p>",
      options: [["The product's unit price at purchase", "Correct: it records what the customer paid."],
        ["The customer's current display name on the order list", "Wrong: this is a display copy; it should follow the customer document, with whatever delay you accept."],
        ["The shipping address the parcel went to", "Correct: it records where the order was sent, even if the customer moves later."],
        ["The product's current stock level", "Wrong: stock doesn't belong in an order at all; it changes constantly and belongs to inventory."]], correct: [0, 2],
      explain: "<p>Separate history from display copies before arguing about denormalization: history is correct to copy and must be frozen; display copies need an update plan.</p>" }
  ];
  const OES = [
    { id: "dc-oe1", code: "C", label: "Comparison", diff: 2, prompt: "Embedded vs referenced documents: when do you use each?",
      model: "<p><b>Middle:</b> Embed when the child is read with the parent, belongs to it and is bounded: an order's lines, a user's addresses. Reference when the child is shared by many parents, changes on its own, is unbounded or is queried on its own: products in orders, a sensor's readings, comments on a post. By cardinality: one-to-few embed; one-to-many an array of ids or a parent id in the child; one-to-squillions always the parent id in the child.</p><p><b>Senior:</b> The document is the unit of reading, atomicity and writing, so embedding buys one-lookup reads and atomic multi-part writes, and costs you a document that is rewritten on every change and capped at 16 MB. In our runs an embedded order read was 2 to 4 times faster than <code>$lookup</code> on one machine, and the application join was three times slower across a 2.5 ms network because of round trips. A growing embedded array made each push go from under 1 ms to 10 to 13 ms at 15 MB, and failed at 16 MB. In between sit the patterns: subset (embed the few you show), extended reference (copy the few fields you display), bucket. I also separate history from denormalization: the price and name at purchase are copied on purpose and never updated.</p>",
      must: ["Embed: read together, owned, bounded", "Reference: shared, independent, unbounded"], nice: ["Uses one-to-few / many / squillions"], senior: ["Atomicity and the write cost of big documents, with numbers"], flags: ["\"Always embed, it's NoSQL\"", "Ignores growth and the 16 MB limit"], follow: ["How do you keep copied fields up to date?", "What would you do with comments on a viral post?"] },
    { id: "dc-oe2", code: "D", label: "Design", diff: 3, prompt: "Model orders with line items and products.",
      model: "<p><b>Middle:</b> An orders collection with line items embedded as an array: each line has <code>product_id</code>, the product's name and unit price at purchase, and quantity. A products collection for the catalog. A customers collection, with the customer's id and name copied into the order. Index orders on <code>customer_id, created</code>.</p><p><b>Senior:</b> I start from the access patterns: show an order (most frequent), list a customer's orders, place an order atomically, update status, edit the catalog, reports elsewhere. Lines are bounded (cap with <code>maxItems</code> in a validator), read and written with the order, so embedding makes placing an order one atomic insert with no transaction. Name and price in the line are history, never updated; the order stores its computed total. Customer is an extended reference: id plus name for lists, the shipping address copied as history. Products stay separate because they are shared and change independently; reviews use subset and computed fields, not embedding. Status history is a small embedded array; carrier tracking events, which are unbounded, get their own collection. The only multi-document concern is stock: either a transaction around the order insert and stock decrements, or conditional updates (<code>stock: {$gte: q}</code>) with compensation. I'd watch document sizes with <code>$bsonSize</code> and validation failures in the log.</p>",
      must: ["Embedded lines with a product reference", "Price and name copied at purchase"], nice: ["Customer as an extended reference; index customer_id, created"], senior: ["Bounds, atomic insert, stock handling, what goes in its own collection"], flags: ["Embeds the full product including stock", "Updates old orders when prices change"], follow: ["How do you show 'orders containing product X'?", "What changes at 100 million orders?"] },
    { id: "dc-oe3", code: "W", label: "Mechanism", diff: 2, prompt: "A document keeps growing. What breaks first, and what happens at 16 MB?",
      model: "<p><b>Middle:</b> MongoDB documents are limited to 16 MiB. An update that would make one larger fails; nothing is truncated or moved. Unbounded arrays are the usual cause, so you move them out into their own collection.</p><p><b>Senior:</b> Performance breaks long before the limit. Every update builds a new version of the whole document, and every read loads it: in our test one <code>$push</code> went from 0.4 to 1 ms at 1 KB to 10 to 13 ms at 15 MB, and a full read to 24 to 25 ms, even though the oplog entry stayed 1.3 KB and the journal 1.5 KB per push. On disk it's worse: 100 pushes plus a checkpoint wrote about 200 MB from the cache. At the limit we got error 10334, <code>Resulting document after update is larger than 16777216</code>, after 16,589 strings of 1,000 characters. The fix is a model change: parent id in the children, a subset in the parent, buckets, or the outlier pattern for the rare huge ones, and a validator with <code>maxItems</code> so it can't happen again. Multikey indexes on such arrays also grow by one entry per element.</p>",
      must: ["16 MiB limit, the write fails", "Move unbounded arrays out"], nice: ["Projections don't reduce the server's work"], senior: ["Rewrite cost, oplog diff vs disk writes, measured numbers"], flags: ["Thinks MongoDB splits documents automatically", "Thinks the diff oplog makes big documents cheap"], follow: ["How would you find the biggest documents in production?", "How do you migrate without downtime?"] },
    { id: "dc-oe4", code: "D", label: "Design", diff: 2, prompt: "Store time-series sensor data in MongoDB: one document per reading, buckets, or something else?",
      model: "<p><b>Middle:</b> One document per reading is simple but creates huge numbers of small documents and index entries. The bucket pattern groups readings per sensor per period into one document with an array and summary fields. MongoDB also has time series collections, which do the bucketing internally.</p><p><b>Senior:</b> For a million readings we measured: per-reading documents took 22 MB on disk and a 56 to 59 MB index, and a 24-hour average took 5.5 to 7.7 ms. Hand-made hourly buckets cut it to 2,800 documents, a 0.3 MB index and a 0.5 ms query (using stored sums: computed pattern), but ingest went from 6 s to 60 s because every reading rebuilt a growing bucket. A time series collection gave 7.6 to 8.0 s ingest, about 3 MB on disk thanks to columnar compression, and a 1.0 to 1.3 ms query. So I'd choose a time series collection by default, hand-made buckets only for custom per-bucket summaries, with a size cap in the upsert filter so buckets stay bounded, and a TTL or retention policy either way.</p>",
      must: ["Bucket pattern", "Time series collections"], nice: ["Cap bucket size"], senior: ["Ingest vs query trade-off with numbers"], flags: ["One growing array per sensor"], follow: ["How do you expire old data?", "How would you shard it?"] },
    { id: "dc-oe5", code: "W", label: "Mechanism", diff: 2, prompt: "MongoDB is \"schemaless\". How do you keep bad data out?",
      model: "<p><b>Middle:</b> Use schema validation: a <code>$jsonSchema</code> validator on the collection that requires fields, fixes types, restricts values with <code>enum</code> and <code>minimum</code>, and bounds arrays with <code>maxItems</code>. Invalid writes fail with code 121 and a detailed reason.</p><p><b>Senior:</b> Two settings matter. <code>validationAction</code>: <code>error</code>, <code>warn</code> (accept and log) or <code>errorAndLog</code> (8.1+). <code>validationLevel</code>: <code>moderate</code> skips documents that were already invalid; <code>strict</code>, the default, checks every update's result, so adding it can block updates to old documents (we saw an unrelated <code>$set</code> fail); <code>constraint</code> in 9.0 scans the collection, refuses while any document violates, forbids <code>bypassDocumentValidation</code> and freezes the validator, so the guarantee covers stored data. Rollout: <code>warn</code> to measure, fix writers, <code>error</code> + <code>moderate</code>, migrate offenders found with <code>{$nor: [validator]}</code>, then <code>strict</code> or <code>constraint</code>. Version documents with <code>schema_version</code> and accept both shapes with <code>oneOf</code> during migrations. Validation can't check other documents, so referential checks stay in the application, and it cost us about 12 to 23% of bulk insert throughput.</p>",
      must: ["$jsonSchema validator", "Invalid writes rejected"], nice: ["Levels and actions"], senior: ["constraint in 9.0, rollout on existing data, limits"], flags: ["\"You can't, MongoDB has no schema\""], follow: ["How do you change the schema of a large collection?", "What can't a validator check?"] }
  ];
  const WRONG = [
    ["It's NoSQL, so embed everything.", "Embedding unbounded or shared data makes documents grow and copies multiply. A $push at 15 MB took 10 to 13 ms instead of under 1 ms, and at 16 MB writes fail."],
    ["Model it like the relational schema and use $lookup.", "Joins in the application cost a round trip each: 7.8 to 8.4 ms vs 2.6 ms embedded at a 2.5 ms round trip. Design from the queries."],
    ["MongoDB will split a document that gets too big.", "Nothing is split or truncated: the update fails with code 10334 and that entity stops accepting writes that add bytes."],
    ["The oplog stores only the diff, so big documents are cheap to update.", "Replication is cheap; the server still rebuilds the whole document, and the disk wrote about 200 MB for 100 KB of pushes into a 15 MB document."],
    ["A projection makes reading a big document fast.", "It cuts the transfer, not the load: $slice of 10 elements from 15 MB still took 4.9 to 5.9 ms."],
    ["Copying the product price into the order is denormalization that will go stale.", "It is history: the order records what was paid. It must never follow catalog changes."],
    ["updateMany keeps all the copies consistent.", "Each document changes atomically, the set doesn't: readers saw half-renamed orders in practically every read during the update."],
    ["Buckets are always better than one document per reading.", "Reads and storage, yes; ingest was 10 times slower. A time series collection got the benefits without that cost."],
    ["MongoDB has no schema, so you can't enforce one.", "$jsonSchema validators reject invalid writes with code 121 and say why; 9.0's constraint level guarantees every stored document is valid."],
    ["Adding a validator is harmless for existing data.", "Under the default strict level, any update to an old invalid document fails, even of an unrelated field."],
    ["validationAction warn protects the collection.", "It accepts the bad document and writes a log line. Use it to measure, then switch to error."]
  ];

  Course.lesson({
    id: "m05-l05",
    setup() {
      segInit("edEx", edEx, v => { edEx = v; edA = Object.assign({}, ED_EX[v].a); renderEd(); }); renderEd();
      segInit("rqQ", rqQ, v => { rqQ = v; renderRq(); });
      segInit("rqN", rqN, v => { rqN = v; renderRq(); }); renderRq();
      segInit("grS", grS, v => { grS = v; renderGr(); }); renderGr();
      segInit("limE", limE, v => { limE = v; renderLim(); });
      const l = $("#limL"); l.value = limL; l.addEventListener("input", () => { limL = +l.value; renderLim(); }); renderLim();
      segInit("ptP", ptP, v => { ptP = v; renderPt(); }); renderPt();
      segInit("sbO", sbO, v => { sbO = v; renderSb(); }); renderSb();
      segInit("bkM", bkM, v => { bkM = v; renderBk(); }); renderBk();
      segInit("xrR", xrR, v => { xrR = v; renderXr(); }); renderXr();
      segInit("vaC", vaC, v => { vaC = v; renderVa(); }); renderVa();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
