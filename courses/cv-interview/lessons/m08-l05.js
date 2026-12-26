/* Lesson 8.5 · Image retrieval at scale */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v, d) => (100 * v).toFixed(d || 0) + "%";
/* bytes → "3.1 TB"; decimal units, as in the text */
const bytes = (b) => { const U = ["B", "kB", "MB", "GB", "TB", "PB"]; let i = 0; while (b >= 1000 && i < 5) { b /= 1000; i++; } return (b >= 100 || i === 0 ? Math.round(b) : b >= 10 ? b.toFixed(0) : b.toFixed(1)) + " " + U[i]; };
const lastT = {}; /* run a slow redraw once per frame, so that dragging a slider stays smooth */
const later = (key, fn) => { cancelAnimationFrame(lastT[key]); lastT[key] = requestAnimationFrame(fn); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }

/* ================= 2-D search: IVF and HNSW, the real algorithms ================= */
const Ann = (function () {
  const K = 5;
  const d2 = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1]; return x * x + y * y; };
  function points(N, seed) {
    const r = mulberry32(seed), g = gaussFrom(r), C = Array.from({ length: 9 }, () => [0.12 + 0.76 * r(), 0.12 + 0.76 * r(), 0.05 + 0.05 * r()]), P = [];
    while (P.length < N) { const u = r(); let p; if (u < 0.2) p = [r(), r()]; else { const c = C[Math.floor(r() * 9)]; p = [c[0] + c[2] * g(), c[1] + c[2] * g()]; } if (p[0] > 0.015 && p[0] < 0.985 && p[1] > 0.015 && p[1] < 0.985) P.push(p); }
    return P;
  }
  const exact = (P, q, k) => P.map((p, i) => [d2(p, q), i]).sort((a, b) => a[0] - b[0]).slice(0, k).map(e => e[1]);
  function ivf(P, nlist, seed) {
    const r = mulberry32(seed), N = P.length, used = new Set(); while (used.size < nlist) used.add(Math.floor(r() * N));
    let C = [...used].map(i => P[i].slice()); const a = new Int32Array(N);
    const assign = () => { for (let i = 0; i < N; i++) { let b = 0, bd = Infinity; for (let c = 0; c < nlist; c++) { const s = d2(P[i], C[c]); if (s < bd) { bd = s; b = c; } } a[i] = b; } };
    for (let t = 0; t < 15; t++) { assign(); const S = C.map(() => [0, 0, 0]); for (let i = 0; i < N; i++) { const s = S[a[i]]; s[0] += P[i][0]; s[1] += P[i][1]; s[2]++; } C = C.map((c, j) => S[j][2] ? [S[j][0] / S[j][2], S[j][1] / S[j][2]] : c); }
    assign(); const lists = C.map(() => []); for (let i = 0; i < N; i++) lists[a[i]].push(i);
    return { C, lists, a };
  }
  /* returns found ids and the number of distances after opening 1, 2, … cells */
  function ivfSearch(P, ix, q, nprobe, k) {
    const order = ix.C.map((c, j) => [d2(c, q), j]).sort((a, b) => a[0] - b[0]).map(e => e[1]);
    let cand = [], nd = ix.C.length; const steps = [];
    for (let t = 0; t < nprobe; t++) { const L = ix.lists[order[t]]; nd += L.length; cand = cand.concat(L.map(i => [d2(P[i], q), i])).sort((a, b) => a[0] - b[0]).slice(0, k); steps.push({ cell: order[t], nd, found: cand.map(e => e[1]) }); }
    return { order, steps, found: cand.map(e => e[1]), nd };
  }
  /* HNSW, algorithms 1, 2, 4 and 5 of Malkov and Yashunin */
  function hnsw(P, M, efC, seed, simple) {
    const r = mulberry32(seed), mL = 1 / Math.log(M), N = P.length, lev = new Int32Array(N), links = []; let ep = 0, top = 0;
    const G = { P, M, lev, links, get ep() { return ep; }, get top() { return top; } };
    const select = (base, W, m) => { if (simple) return W.slice(0, m).map(e => e[1]); const R = []; for (const [de, e] of W) { if (R.length >= m) break; if (R.every(s => d2(P[e], P[s]) >= de)) R.push(e); } return R; };
    for (let i = 0; i < N; i++) {
      const l = Math.floor(-Math.log(1 - r()) * mL); lev[i] = l; links.push(Array.from({ length: l + 1 }, () => []));
      if (i === 0) { top = l; continue; }
      let e = [[d2(P[i], P[ep]), ep]];
      for (let c = top; c > l; c--) e = searchLayer(G, P[i], e, 1, c, null).W;
      for (let c = Math.min(top, l); c >= 0; c--) {
        const W = searchLayer(G, P[i], e, efC, c, null).W, nb = select(i, W, M); links[i][c] = nb;
        const cap = c === 0 ? 2 * M : M;
        for (const j of nb) { const L = links[j][c]; L.push(i); if (L.length > cap) links[j][c] = select(j, L.map(x => [d2(P[j], P[x]), x]).sort((a, b) => a[0] - b[0]), cap); }
        e = W;
      }
      if (l > top) { top = l; ep = i; }
    }
    return G;
  }
  function searchLayer(G, q, entry, ef, c, trace) {
    const { P, links } = G, seen = new Set(entry.map(e => e[1])); let cand = entry.slice().sort((a, b) => a[0] - b[0]), W = cand.slice(), nd = 0;
    while (cand.length) {
      const cur = cand.shift(); if (cur[0] > W[W.length - 1][0] && W.length >= ef) break;
      const fresh = [];
      for (const e of links[cur[1]][c]) { if (seen.has(e)) continue; seen.add(e); nd++; fresh.push(e); const de = d2(P[e], q);
        if (W.length < ef || de < W[W.length - 1][0]) { ins(cand, [de, e]); ins(W, [de, e]); if (W.length > ef) W.pop(); } }
      if (trace) trace.push({ layer: c, at: cur[1], fresh, W: W.map(e => e[1]), nd });
    }
    return { W, nd };
  }
  function ins(A, e) { let lo = 0, hi = A.length; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m][0] <= e[0]) lo = m + 1; else hi = m; } A.splice(lo, 0, e); }
  function hnswSearch(G, q, ef, k, trace) {
    let e = [[d2(G.P[G.ep], q), G.ep]], nd = 1;
    if (trace) trace.push({ layer: G.top, at: G.ep, fresh: [G.ep], W: [G.ep], nd: 1, start: true });
    for (let c = G.top; c >= 0; c--) { const t0 = trace ? trace.length : 0, r = searchLayer(G, q, e, c ? 1 : Math.max(ef, k), c, trace); if (trace) for (let i = t0; i < trace.length; i++) trace[i].nd += nd; nd += r.nd; e = r.W; }
    return { found: e.slice(0, k).map(x => x[1]), nd };
  }
  const hit = (a, b) => { const s = new Set(b); return a.filter(x => s.has(x)).length; };
  return { searchLayer, K, d2, points, exact, ivf, ivfSearch, hnsw, hnswSearch, hit };
})();

/* data and drawing shared by the two search panels */
const Sr = (function () {
  const N = 500, SZ = 360, K = Ann.K;
  let P, Q, GT; const ivfC = {}, hC = {};
  function data() { if (P) return; P = Ann.points(N, 13); Q = Ann.points(300, 112); GT = Q.map(q => Ann.exact(P, q, K)); }
  /* average recall and distances over the 300 queries */
  function ivfIndex(nl) { if (ivfC[nl]) return ivfC[nl]; const ix = Ann.ivf(P, nl, 3), cur = [];
    for (let np = 1; np <= 8; np++) { let h = 0, n = 0; Q.forEach((q, i) => { const r = Ann.ivfSearch(P, ix, q, np, K); h += Ann.hit(r.found, GT[i]); n += r.nd; }); cur.push([n / Q.length, h / Q.length / K, np]); }
    return (ivfC[nl] = { ix, cur, cells: voronoi(ix.C) }); }
  function graph(M, naive) { const key = M + "-" + naive; if (hC[key]) return hC[key]; const G = Ann.hnsw(P, M, 40, 5, naive), cur = [];
    for (const ef of [5, 10, 20, 40]) { let h = 0, n = 0; Q.forEach((q, i) => { const r = Ann.hnswSearch(G, q, ef, K); h += Ann.hit(r.found, GT[i]); n += r.nd; }); cur.push([n / Q.length, h / Q.length / K, ef]); }
    const seen = new Set([G.ep]), st = [G.ep]; while (st.length) for (const v of G.links[st.pop()][0]) if (!seen.has(v)) { seen.add(v); st.push(v); }
    return (hC[key] = { G, cur, reach: seen.size }); }
  /* cells by clipping the square with the bisectors */
  function voronoi(C) {
    return C.map((c, i) => { let poly = [[0, 0], [1, 0], [1, 1], [0, 1]];
      C.forEach((o, j) => { if (j === i || !poly.length) return; const nx = o[0] - c[0], ny = o[1] - c[1], m = (o[0] * o[0] + o[1] * o[1] - c[0] * c[0] - c[1] * c[1]) / 2, f = p => p[0] * nx + p[1] * ny - m, out = [];
        for (let a = 0; a < poly.length; a++) { const p = poly[a], q = poly[(a + 1) % poly.length], fp = f(p), fq = f(q); if (fp <= 0) out.push(p); if (fp * fq < 0) { const t = fp / (fp - fq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); } }
        poly = out; });
      return poly; });
  }
  const X = v => (v * SZ).toFixed(1);
  const dot = (svg, p, r, fill, op) => svgEl("circle", { cx: X(p[0]), cy: X(p[1]), r, fill, opacity: op == null ? 1 : op }, svg);
  const ring = (svg, p, r, col, w) => svgEl("circle", { cx: X(p[0]), cy: X(p[1]), r, fill: "none", stroke: col, "stroke-width": w || 1.5 }, svg);
  function cross(svg, q) { const x = q[0] * SZ, y = q[1] * SZ; svgEl("path", { d: `M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z`, fill: css("--hot"), stroke: css("--surface"), "stroke-width": 1.5 }, svg); }
  function onClick(svg, fn) { svg.addEventListener("click", e => { const r = svg.getBoundingClientRect(); fn([Math.min(0.99, Math.max(0.01, (e.clientX - r.left) / r.width)), Math.min(0.99, Math.max(0.01, (e.clientY - r.top) / r.height))]); }); }
  function curve(sel, series, cur, xmax, ymin) {
    const svg = $(sel); svg.innerHTML = ""; const mu = css("--muted"), line = css("--line"), X0 = 40, X1 = 350, Y0 = 14, Y1 = 176, sx = v => X0 + (X1 - X0) * Math.min(1, v / xmax), sy = v => Y1 - (Y1 - Y0) * Math.max(0, (v - ymin) / (1 - ymin));
    for (let i = 0; i <= 5; i++) { const v = ymin + (1 - ymin) * i / 5; svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": i ? "2 3" : "0" }, svg); txt(svg, { x: X0 - 5, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, pct(v)); }
    for (let i = 0; i <= 5; i++) txt(svg, { x: sx(xmax * i / 5), y: Y1 + 16, "text-anchor": i === 5 ? "end" : "middle", "font-size": 11, fill: mu }, String(Math.round(xmax * i / 5)));
    txt(svg, { x: X0, y: Y1 + 32, "font-size": 11, fill: mu }, "recall@5 against distances per query");
    let lx = X0;
    for (const s of series) { const col = css(s.col), pts = s.pts.filter(p => p[0] <= xmax);
      svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": s.dash || "0" }, svg);
      pts.forEach(p => svgEl("circle", { cx: sx(p[0]), cy: sy(p[1]), r: 3, fill: col }, svg));
      txt(svg, { x: lx, y: Y1 + 48, "font-size": 11, fill: col, "font-weight": 600 }, (s.dash ? "- - " : "— ") + s.name); lx += s.w || 150; }
    if (cur) { svgEl("circle", { cx: sx(cur[0]), cy: sy(cur[1]), r: 6.5, fill: "none", stroke: css("--hot"), "stroke-width": 2.5 }, svg); }
  }
  const query = i => Q[i % Q.length];
  return { data, get P() { return P; }, ivfIndex, graph, dot, ring, cross, onClick, curve, query, X, K, N, SZ };
})();

/* ================= panel: inverted file ================= */
const Iv = (function () {
  let nl = 16, open = 0, qi = 4, q, slider;
  function render() {
    const I = Sr.ivfIndex(nl), P = Sr.P, ix = I.ix, gt = Ann.exact(P, q, Sr.K), R = Ann.ivfSearch(P, ix, q, Math.max(1, open), Sr.K), found = open ? R.found : [], nd = open ? R.nd : nl;
    slider.value = open; $("#s85ivPo").textContent = open; $("#s85ivStep").disabled = open >= 8;
    const svg = $("#s85ivMap"); svg.innerHTML = ""; const line = css("--line"), mu = css("--muted"), acc = css("--accent"), good = css("--good"), ink = css("--ink");
    svgEl("rect", { x: 0, y: 0, width: 360, height: 360, fill: css("--sunk") }, svg);
    const opened = new Map(R.order.slice(0, open).map((c, i) => [c, i + 1]));
    I.cells.forEach((poly, c) => { if (poly.length) svgEl("path", { d: "M" + poly.map(p => Sr.X(p[0]) + " " + Sr.X(p[1])).join("L") + "Z", fill: opened.has(c) ? css("--accent-soft") : "none", stroke: mu, "stroke-width": 0.7, "stroke-opacity": 0.6 }, svg); });
    const F = new Set(found);
    P.forEach((p, i) => { const s = opened.has(ix.a[i]); Sr.dot(svg, p, F.has(i) ? 4 : 2.3, F.has(i) ? good : s ? acc : mu, s ? 1 : 0.55); });
    ix.C.forEach((c, j) => { const x = c[0] * 360, y = c[1] * 360; svgEl("path", { d: `M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`, stroke: ink, "stroke-width": 1.6 }, svg); if (opened.has(j)) txt(svg, { x: x + 5, y: y - 4, "font-size": 12, "font-weight": 700, fill: acc }, String(opened.get(j))); });
    gt.forEach(i => Sr.ring(svg, P[i], 7, ink, 1.4)); Sr.cross(svg, q);
    Sr.curve("#s85ivCur", [{ name: `IVF, ${nl} cells`, col: "--accent", pts: I.cur }], open ? I.cur[open - 1] : null, 250, 0.5);
    const hit = Ann.hit(found, gt), avg = open ? I.cur[open - 1] : null;
    $("#s85ivRes").innerHTML = resCells([
      ["This query", open ? `${hit} of 5 found` : "0 of 5 found", open ? `${open} cell${open > 1 ? "s" : ""} opened` : "only the centroids compared so far"],
      ["Distances", String(nd), `${nl} centroids + ${nd - nl} points; exact search: ${Sr.N}`],
      ["Points scanned", pct((nd - nl) / Sr.N), open ? `an equal split would give ${pct(open / nl)}` : "no cell opened yet"],
      ["Average recall@5", avg ? pct(avg[1], 1) : "–", avg ? `with ${Math.round(avg[0])} distances, over 300 queries` : "open a cell"]
    ]);
  }
  function init() {
    Sr.data(); q = Sr.query(qi); slider = $("#s85ivP");
    segInit("s85ivL", nl, v => { nl = +v; open = 0; render(); });
    slider.addEventListener("input", () => { open = +slider.value; render(); });
    $("#s85ivStep").addEventListener("click", () => { open = Math.min(8, open + 1); render(); });
    $("#s85ivQ").addEventListener("click", () => { q = Sr.query(++qi); open = 0; render(); });
    Sr.onClick($("#s85ivMap"), p => { q = p; open = 0; render(); });
    render();
  }
  return { init, render };
})();

/* ================= panel: HNSW ================= */
const Hn = (function () {
  let M = 4, ef = 10, naive = false, qi = 4, q, tr = [], at = 0, res;
  function search() { tr = []; res = Ann.hnswSearch(Sr.graph(M, naive).G, q, ef, Sr.K, tr); at = 0; }
  function render() {
    const H = Sr.graph(M, naive), G = H.G, P = Sr.P, gt = Ann.exact(P, q, Sr.K), ev = tr[at], c = ev.layer, end = at === tr.length - 1;
    const svg = $("#s85hnMap"); svg.innerHTML = ""; const line = css("--line"), mu = css("--muted"), acc = css("--accent"), good = css("--good"), ink = css("--ink"), hot = css("--hot");
    svgEl("rect", { x: 0, y: 0, width: 360, height: 360, fill: css("--sunk") }, svg);
    let d = ""; for (let i = 0; i < P.length; i++) if (G.lev[i] >= c) for (const j of G.links[i][c]) d += `M${Sr.X(P[i][0])} ${Sr.X(P[i][1])}L${Sr.X(P[j][0])} ${Sr.X(P[j][1])}`;
    svgEl("path", { d, fill: "none", stroke: mu, "stroke-width": 0.7, "stroke-opacity": c ? 0.7 : 0.45 }, svg);
    P.forEach((p, i) => { const on = G.lev[i] >= c; Sr.dot(svg, p, on ? (c ? 3 : 2.2) : 1.3, mu, on ? 0.8 : 0.3); });
    const seen = new Set(), path = []; for (let t = 0; t <= at; t++) { if (tr[t].layer === c) tr[t].fresh.forEach(v => seen.add(v)); if (path[path.length - 1] !== tr[t].at) path.push(tr[t].at); }
    /* the walk: the point expanded at each step while the search descends, then the best point of the bottom layer */
    const up = []; for (let t = 0; t <= at; t++) if (tr[t].layer > 0 || t === 0) { const b = tr[t].W[0]; if (up[up.length - 1] !== b) up.push(b); }
    svgEl("path", { d: up.map((v, i) => (i ? "L" : "M") + Sr.X(P[v][0]) + " " + Sr.X(P[v][1])).join(""), fill: "none", stroke: hot, "stroke-width": 2, "stroke-linejoin": "round", opacity: 0.8 }, svg);
    seen.forEach(v => Sr.dot(svg, P[v], 3.2, acc)); const best = c === 0 && end ? res.found : ev.W; best.forEach(v => Sr.dot(svg, P[v], 4, good));
    Sr.ring(svg, P[ev.at], 9, hot, 2); gt.forEach(i => Sr.ring(svg, P[i], 7, ink, 1.4)); Sr.cross(svg, q);
    const cnt = G.lev.filter(l => l >= c).length; txt(svg, { x: 8, y: 18, "font-size": 13, "font-weight": 700, fill: ink }, `layer ${c}: ${cnt} point${cnt === 1 ? "" : "s"}`);
    const cur = H.cur.find(p => p[2] === ef);
    Sr.curve("#s85hnCur", [{ name: `HNSW, M = ${M}`, col: "--good", pts: H.cur, w: 130 }, { name: "IVF, 16 cells", col: "--accent", pts: Sr.ivfIndex(16).cur, dash: "5 3" }], cur, 250, naive || M === 2 ? 0 : 0.5);
    const say = ev.start ? `Start at the entry point in layer ${c}, the top of ${G.top + 1} layers.` :
      end ? `Done: no point in the list can improve it. ${res.nd} distances in ${tr.length} steps.` :
      `Layer ${c}: expand the ringed point, compare ${ev.fresh.length} new neighbour${ev.fresh.length === 1 ? "" : "s"}. ` + (tr[at + 1].layer < c ? "Nothing closer here: go down one layer." : c ? "Move to the closest point." : `Best list holds ${ev.W.length} of ${ef}.`);
    $("#s85hnSay").textContent = say;
    const hit = Ann.hit(c === 0 ? ev.W.slice(0, Sr.K) : [], gt);
    $("#s85hnRes").innerHTML = resCells([
      ["This query", `${hit} of 5 found`, `step ${at + 1} of ${tr.length}`],
      ["Distances", String(ev.nd), `exact search: ${Sr.N}`],
      ["Average recall@5", pct(cur[1], 1), `with ${Math.round(cur[0])} distances, over 300 queries`],
      ["Reachable", `${H.reach} of ${Sr.N}`, "points, from the entry through layer 0"]
    ]);
    $("#s85hnStep").disabled = $("#s85hnEnd").disabled = $("#s85hnLay").disabled = end;
  }
  const again = () => { search(); render(); };
  function init() {
    Sr.data(); q = Sr.query(qi);
    segInit("s85hnM", M, v => { M = +v; again(); }); segInit("s85hnE", ef, v => { ef = +v; again(); });
    $("#s85hnN").addEventListener("change", e => { naive = e.target.checked; again(); });
    $("#s85hnStep").addEventListener("click", () => { at = Math.min(tr.length - 1, at + 1); render(); });
    $("#s85hnLay").addEventListener("click", () => { const c = tr[at].layer; while (at < tr.length - 1 && tr[at].layer === c) at++; render(); });
    $("#s85hnEnd").addEventListener("click", () => { at = tr.length - 1; render(); });
    $("#s85hnRe").addEventListener("click", () => { at = 0; render(); });
    $("#s85hnQ").addEventListener("click", () => { q = Sr.query(++qi); again(); });
    Sr.onClick($("#s85hnMap"), p => { q = p; again(); });
    again();
  }
  return { init, render };
})();

/* ================= product quantization ================= */
const PQ = (function () {
  const D = 32, N = 2000, Q = 200, NC = 40;
  const sets = []; let mSel = 8, bSel = 8, vSel = 0; const cache = {};
  const dist = (a, b) => { let s = 0; for (let i = 0; i < D; i++) { const t = a[i] - b[i]; s += t * t; } return s; };
  function data(kind) {
    if (sets[kind]) return sets[kind];
    const r = mulberry32(85), g = gaussFrom(r);
    const C = Array.from({ length: NC }, () => Float64Array.from({ length: D }, () => g()));
    let X = Array.from({ length: N }, () => { const c = C[Math.floor(r() * NC)]; return Float64Array.from({ length: D }, (_, i) => c[i] + 0.6 * g()); });
    let Qv = Array.from({ length: Q }, () => { const x = X[Math.floor(r() * N)]; return Float64Array.from({ length: D }, (_, i) => x[i] + 0.7 * g()); });
    if (kind) { let s = 0; for (let i = 0; i < D; i++) s += Math.pow(0.81, i); const f = Math.sqrt(D / s); for (const A of [X, Qv]) for (const v of A) for (let i = 0; i < D; i++) v[i] *= f * Math.pow(0.9, i); }
    if (kind === 2) { const R = rotation(3), rot = v => Float64Array.from(R, u => { let s = 0; for (let j = 0; j < D; j++) s += u[j] * v[j]; return s; }); X = X.map(rot); Qv = Qv.map(rot); }
    const gt = Qv.map(q => { let b = -1, bd = Infinity; for (let n = 0; n < N; n++) { const s = dist(q, X[n]); if (s < bd) { bd = s; b = n; } } return b; });
    return (sets[kind] = { X, Qv, gt });
  }
  /* random rotation: Gaussian rows made orthonormal (Gram–Schmidt) */
  function rotation(seed) { const g = gaussFrom(mulberry32(seed)), R = []; for (let i = 0; i < D; i++) { const v = Float64Array.from({ length: D }, () => g()); for (const u of R) { let d = 0; for (let j = 0; j < D; j++) d += u[j] * v[j]; for (let j = 0; j < D; j++) v[j] -= d * u[j]; } const n = Math.sqrt(v.reduce((a, x) => a + x * x, 0)); R.push(v.map(x => x / n)); } return R; }
  function run(m, bits, kind) {
    const key = m + "-" + bits + "-" + kind; if (cache[key]) return cache[key];
    const { X, Qv, gt } = data(kind), k = 1 << bits, ds = D / m, r = mulberry32(7 + m * 31 + bits);
    const books = [], codes = Array.from({ length: N }, () => new Uint16Array(m)); let mse = 0;
    for (let j = 0; j < m; j++) {
      const o = j * ds, cent = [], asg = new Int32Array(N);
      const perm = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const t = Math.floor(r() * (i + 1)); [perm[i], perm[t]] = [perm[t], perm[i]]; }
      for (let c = 0; c < k; c++) cent.push(Float64Array.from({ length: ds }, (_, i) => X[perm[c]][o + i]));
      const assign = () => { let e = 0; for (let n = 0; n < N; n++) { let b = 0, bd = Infinity; const x = X[n]; for (let c = 0; c < k; c++) { let s = 0; const ce = cent[c]; for (let i = 0; i < ds; i++) { const t = x[o + i] - ce[i]; s += t * t; } if (s < bd) { bd = s; b = c; } } asg[n] = b; e += bd; } return e / N; };
      for (let it = 0; it < 8; it++) {
        assign(); const sum = Array.from({ length: k }, () => new Float64Array(ds)), cnt = new Int32Array(k);
        for (let n = 0; n < N; n++) { const a = asg[n]; cnt[a]++; for (let i = 0; i < ds; i++) sum[a][i] += X[n][o + i]; }
        for (let c = 0; c < k; c++) if (cnt[c]) for (let i = 0; i < ds; i++) cent[c][i] = sum[c][i] / cnt[c];
      }
      mse += assign(); for (let n = 0; n < N; n++) codes[n][j] = asg[n]; books.push(cent);
    }
    let r1 = 0, r10 = 0, r100 = 0, rr = 0; const est = new Float64Array(N);
    Qv.forEach((q, qi) => {
      const T = books.map((B, j) => Float64Array.from(B, ce => { let s = 0; for (let i = 0; i < ds; i++) { const t = q[j * ds + i] - ce[i]; s += t * t; } return s; }));
      for (let n = 0; n < N; n++) { let s = 0; for (let j = 0; j < m; j++) s += T[j][codes[n][j]]; est[n] = s; }
      const idx = Array.from({ length: N }, (_, i) => i).sort((a, b) => est[a] - est[b]), pos = idx.indexOf(gt[qi]);
      if (pos < 1) r1++; if (pos < 10) r10++; if (pos < 100) { r100++; rr++; } /* the exact neighbour wins the exact re-ranking whenever it is in the shortlist */
    });
    return (cache[key] = { r1: r1 / Q, r10: r10 / Q, r100: r100 / Q, rr: rr / Q, bytes: m * bits / 8, mse: mse / 41.7 });
  }
  function render() {
    const R = run(mSel, bSel, vSel), full = D * 4, svg = $("#svgPq"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), X0 = 40, X1 = 354, Y0 = 20, Y1 = 166, sy = v => Y1 - (Y1 - Y0) * v;
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v ? "2 3" : "0" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 12, fill: mu }, pct(v)); });
    const bars = [["R = 1", R.r1, "--accent"], ["R = 10", R.r10, "--accent"], ["R = 100", R.r100, "--accent"], ["re-ranked", R.rr, "--good"]], bw = (X1 - X0) / bars.length;
    bars.forEach(([lab, v, col], i) => { const x = X0 + i * bw + bw * 0.18, w = bw * 0.64;
      svgEl("rect", { x, y: sy(v), width: w, height: Y1 - sy(v), fill: css(col), opacity: 0.85, rx: 3 }, svg);
      txt(svg, { x: x + w / 2, y: sy(v) - 5, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: ink }, pct(v));
      txt(svg, { x: x + w / 2, y: Y1 + 18, "text-anchor": "middle", "font-size": 12, fill: mu }, lab); });
    txt(svg, { x: X0 - 34, y: Y1 + 40, "font-size": 11, fill: mu }, `${mSel} pieces of ${D / mSel} numbers, ${1 << bSel} centroids each: ${R.bytes} byte${R.bytes === 1 ? "" : "s"}`);
    $("#pqRes").innerHTML = resCells([
      ["Code size", R.bytes + (R.bytes === 1 ? " byte" : " bytes"), `vs ${full} in FP32: ${(full / R.bytes).toFixed(full / R.bytes < 10 ? 1 : 0)}× smaller`],
      ["Lost variance", pct(R.mse, R.mse < 0.1 ? 1 : 0), "quantization error / variance of the data"],
      ["Recall@1", pct(R.r1), `${pct(R.rr)} after re-ranking 100`],
      ["1 billion codes", bytes(R.bytes * 1e9), `${bytes(full * 1e9)} uncompressed`]
    ]);
  }
  function init() {
    segInit("pqM", mSel, v => { mSel = +v; render(); }); segInit("pqB", bSel, v => { bSel = +v; render(); }); segInit("s85pqV", vSel, v => { vSel = +v; render(); });
    render();
  }
  return { init, render, run };
})();

/* ================= index planner ================= */
const Pl = (function () {
  let d = 768; const EF = 100, BW = 20e9;
  function plan(N, d, m, M, np, ram) {
    const nl = Math.pow(2, Math.round(Math.log2(Math.sqrt(np * N)))), cen = nl * 4 * d, share = Math.min(1, np / nl);
    const ivf = (name, b) => ({ name, b, ram: N * b + cen, read: cen + share * N * b });
    return { nl, share, rows: [
      { name: "Flat", b: 4 * d, ram: N * 4 * d, read: N * 4 * d },
      ivf("IVF-Flat", 4 * d + 8), ivf("IVF-SQ8", d + 8), ivf("IVF-RaBitQ, 1 bit", d / 8 + 16), ivf(`IVF-PQ${m}`, m + 8),
      { name: `HNSW${M}-Flat`, b: 4 * d + 8 * M, ram: N * (4 * d + 8 * M), read: Math.min(N, EF * 2 * M) * 4 * d, most: true },
      { name: "Disk graph", b: m, ram: N * m, read: Math.min(N, EF * 64) * m, most: true, ssd: N * (4 * d + 260) }
    ].map(r => Object.assign(r, { fits: r.ram <= ram })) };
  }
  const time = s => s < 1e-3 ? (s * 1e6 < 1 ? "< 1" : Math.round(s * 1e6)) + " µs" : s < 1 ? (s * 1e3).toFixed(s < 0.01 ? 1 : 0) + " ms" : s.toFixed(1) + " s";
  function render() {
    const N = Math.pow(10, +$("#s85plN").value), m = 1 << +$("#s85plC").value, M = +$("#s85plM").value, np = 1 << +$("#s85plP").value, ram = 1e9 * (1 << +$("#s85plR").value), p = plan(N, d, m, M, np, ram);
    $("#s85plNo").textContent = N < 1e6 ? comma(N / 1e3) + " k" : N < 1e9 ? (N / 1e6).toFixed(N < 1e7 ? 1 : 0) + " M" : (N / 1e9).toFixed(1) + " bn";
    $("#s85plCo").textContent = m; $("#s85plMo").textContent = M; $("#s85plPo").textContent = np; $("#s85plRo").textContent = bytes(ram);
    $("#s85plT").innerHTML = p.rows.map(r => `<tr><td>${r.name}</td><td class="num">${comma(r.b)}</td><td class="num">${bytes(r.ram)}</td><td class="${r.fits ? "s85-ok" : "s85-no"}">${r.fits ? "yes" : "no"}${r.ssd ? `, + ${bytes(r.ssd)} SSD` : ""}</td><td class="num">${r.most ? "≤ " : ""}${bytes(r.read)}</td><td class="num">${r.most ? "≤ " : ""}${time(r.read / BW)}</td></tr>`).join("");
    $("#s85plOut").textContent = `IVF rows: nlist = ${comma(p.nl)}, ${np} opened = ${p.share >= 0.01 ? pct(p.share, 1) : (100 * p.share).toPrecision(2) + "%"} of the vectors; centroids ${bytes(p.nl * 4 * d)}`;
  }
  function init() { segInit("s85plD", d, v => { d = +v; render(); }); ["N", "C", "M", "P", "R"].forEach(k => $("#s85pl" + k).addEventListener("input", render)); render(); }
  return { init, render, plan };
})();

/* ================= spatial verification ================= */
const Rs = (function () {
  const NM = 40, NP = 12, ITS = [5, 10, 20, 50, 75, 100, 200, 500, 1000], PAIRS = 200;
  const T0 = [[0.80, 0.17, 0.02], [-0.10, 0.86, 0.13]], TP = [[0.75, 0.12, 0.00], [-0.08, 0.80, 0.10]];
  const POST = [0.60, 0.52, 0.24, 0.30]; /* the poster in photo A: x, y, width, height */
  const winA = [], winB = [], cA = [0.09, 0.11], cB = [0.075, 0.10];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) winA.push([0.09 + i * 0.18, 0.1 + j * 0.19]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) winB.push([0.12 + i * 0.2, 0.08 + j * 0.165]);
  let kind = 0, seed = 7, T = null; const cache = {};
  const ap = (T, p) => [T[0][0] * p[0] + T[0][1] * p[1] + T[0][2], T[1][0] * p[0] + T[1][1] * p[1] + T[1][2]];
  function pair(kind, wrong, seed) {
    const r = mulberry32(seed), g = gaussFrom(r), n = 0.004, M = [], good = kind === 0 ? NM - Math.round(NM * wrong) : kind === 2 ? NP : 0, any = () => [0.03 + 0.94 * r(), 0.03 + 0.94 * r()];
    for (let i = 0; i < NM; i++) {
      if (i < good) { const a = kind === 0 ? any() : [POST[0] + POST[2] * r(), POST[1] + POST[3] * r()], b = ap(kind === 0 ? T0 : TP, a); M.push([a, [b[0] + n * g(), b[1] + n * g()], true]); }
      else if (kind === 0) M.push([any(), any(), false]);
      else { const u = winA[Math.floor(r() * winA.length)], v = winB[Math.floor(r() * winB.length)], cx = r() < 0.5 ? 0 : 1, cy = r() < 0.5 ? 0 : 1; M.push([[u[0] + cx * cA[0] + n * g(), u[1] + cy * cA[1] + n * g()], [v[0] + cx * cB[0] + n * g(), v[1] + cy * cB[1] + n * g()], false]); }
    }
    return M;
  }
  function fit3(m) {
    const [a, b, c] = m.map(x => x[0]), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(det) < 0.004) return null;
    const T = []; for (let k = 0; k < 2; k++) { const u = m[0][1][k], v = m[1][1][k], w = m[2][1][k], A = ((v - u) * (c[1] - a[1]) - (w - u) * (b[1] - a[1])) / det, B = ((b[0] - a[0]) * (w - u) - (c[0] - a[0]) * (v - u)) / det; T.push([A, B, u - A * a[0] - B * a[1]]); } return T;
  }
  /* plausible: not mirrored, area factor 0.15 to 6, stretch below 2.5 */
  const sane = T => { const d = T[0][0] * T[1][1] - T[0][1] * T[1][0]; if (d < 0.15 || d > 6) return false; const q = T[0][0] ** 2 + T[0][1] ** 2 + T[1][0] ** 2 + T[1][1] ** 2, s = Math.sqrt(Math.max(0, q * q / 4 - d * d)); return (q / 2 + s) < 6.25 * (q / 2 - s); };
  const agree = (T, m, t2) => { const p = ap(T, m[0]), x = p[0] - m[1][0], y = p[1] - m[1][1]; return x * x + y * y < t2; };
  function ransac(M, iters, tol, seed) {
    const r = mulberry32(seed), n = M.length, t2 = tol * tol; let best = 0, bT = null;
    for (let t = 0; t < iters; t++) { const i = Math.floor(r() * n); let j = Math.floor(r() * (n - 1)), k; if (j >= i) j++; do k = Math.floor(r() * n); while (k === i || k === j);
      const T = fit3([M[i], M[j], M[k]]); if (!T || !sane(T)) continue; let c = 0; for (const m of M) if (agree(T, m, t2)) c++; if (c > best) { best = c; bT = T; } }
    return { best, T: bT };
  }
  function hist(kind, w, it, tol) { const key = [kind, kind ? 0 : w, it, tol].join("-"); if (cache[key]) return cache[key]; const h = new Array(NM + 1).fill(0); for (let s = 0; s < PAIRS; s++) h[ransac(pair(kind, w, 1000 + s), it, tol, 5000 + s).best]++; return (cache[key] = h); }
  function facade(g, wins, c, door) {
    const S = 164, line = css("--muted"), r = (x, y, w, h, fill) => svgEl("rect", { x: x * S, y: y * S, width: w * S, height: h * S, fill, stroke: line, "stroke-width": 0.8 }, g);
    r(0.03, 0.03, 0.94, 0.94, css("--surface")); wins.forEach(w => r(w[0], w[1], c[0], c[1], css("--accent-soft"))); r(door, 0.86, 0.12, 0.11, css("--hot-soft"));
  }
  function poster(g) { const S = 164; svgEl("rect", { x: POST[0] * S, y: POST[1] * S, width: POST[2] * S, height: POST[3] * S, fill: css("--hot-soft"), stroke: css("--hot"), "stroke-width": 1.2 }, g); svgEl("circle", { cx: (POST[0] + POST[2] / 2) * S, cy: (POST[1] + 0.11) * S, r: 11, fill: css("--hot"), opacity: 0.7 }, g); svgEl("path", { d: `M${(POST[0] + 0.04) * S} ${(POST[1] + 0.24) * S}h${0.16 * S}`, stroke: css("--hot"), "stroke-width": 3 }, g); }
  function render() {
    const w = +$("#s85rsW").value / 100, it = ITS[+$("#s85rsI").value], tol = +$("#s85rsT").value / 100;
    $("#s85rsW").disabled = kind !== 0; $("#s85rsWo").textContent = kind === 0 ? pct(w) : kind === 1 ? "all" : pct(1 - NP / NM); $("#s85rsIo").textContent = it; $("#s85rsTo").textContent = pct(tol);
    const M = pair(kind, w, seed), R = ransac(M, it, tol, seed + 1), S = 164, xa = 8, xb = 188, y0 = 24; T = R.T;
    const svg = $("#s85rsMap"); svg.innerHTML = ""; const mu = css("--muted"), good = css("--good"), ink = css("--ink");
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "s85rsClip" }, defs); svgEl("rect", { x: 0, y: 0, width: S, height: S }, cp);
    txt(svg, { x: xa, y: 15, "font-size": 12, fill: mu }, "query"); txt(svg, { x: xb, y: 15, "font-size": 12, fill: mu }, "candidate");
    const box = x => { svgEl("rect", { x, y: y0, width: S, height: S, fill: css("--sunk"), stroke: css("--line") }, svg); const g = svgEl("g", { transform: `translate(${x},${y0})`, "clip-path": "url(#s85rsClip)" }, svg); return g; };
    const mat = T => `matrix(${T[0][0]},${T[1][0]},${T[0][1]},${T[1][1]},${T[0][2] * S},${T[1][2] * S})`;
    const ga = box(xa), gb = box(xb); facade(ga, winA, cA, 0.2);
    if (kind === 0) facade(svgEl("g", { transform: mat(T0) }, gb), winA, cA, 0.2); else facade(gb, winB, cB, 0.6);
    if (kind === 2) { poster(ga); poster(svgEl("g", { transform: mat(TP) }, gb)); }
    const inl = M.map(m => !!R.T && agree(R.T, m, tol * tol));
    [false, true].forEach(on => M.forEach((m, i) => { if (inl[i] !== on) return; const a = [xa + m[0][0] * S, y0 + m[0][1] * S], b = [xb + m[1][0] * S, y0 + m[1][1] * S], col = on ? good : mu;
      svgEl("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col, "stroke-width": on ? 1.5 : 0.7, "stroke-dasharray": on ? "0" : "3 3", opacity: on ? 0.95 : 0.6 }, svg);
      [a, b].forEach(p => svgEl("circle", { cx: p[0], cy: p[1], r: on ? 2.8 : 1.8, fill: col }, svg)); }));
    if (R.T) svgEl("path", { d: "M" + [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]].map(p => ap(R.T, p)).map(p => (p[0] * S).toFixed(1) + " " + (p[1] * S).toFixed(1)).join("L") + "Z", fill: "none", stroke: good, "stroke-width": 2 }, gb);
    txt(svg, { x: 180, y: 206, "text-anchor": "middle", "font-size": 12, "font-weight": 600, fill: ink }, `${R.best} of ${NM} matches agree (solid green)`);
    /* histogram */
    const H = hist(kind, w, it, tol), L = hist(1, 0, it, tol), hs = $("#s85rsHist"); hs.innerHTML = ""; const X0 = 30, X1 = 352, Y0 = 26, Y1 = 118, mx = Math.max(...H, ...L), bw = (X1 - X0) / (NM + 1);
    svgEl("line", { x1: X0, x2: X1, y1: Y1, y2: Y1, stroke: css("--line") }, hs);
    const bars = (h, col, off) => h.forEach((v, i) => { if (v) svgEl("rect", { x: X0 + i * bw + off, y: Y1 - (Y1 - Y0) * v / mx, width: bw * 0.46, height: (Y1 - Y0) * v / mx, fill: css(col) }, hs); });
    bars(L, "--bad", 0.5); if (kind !== 1) bars(H, "--good", bw * 0.5);
    for (let i = 0; i <= NM; i += 10) txt(hs, { x: X0 + (i + 0.5) * bw, y: Y1 + 14, "text-anchor": "middle", "font-size": 11, fill: mu }, String(i));
    txt(hs, { x: X0, y: Y1 + 29, "font-size": 11, fill: mu }, `inliers of the best map, ${PAIRS} random pairs`);
    txt(hs, { x: X0, y: 14, "font-size": 12, "font-weight": 600, fill: css("--bad") }, "■ look-alike"); if (kind !== 1) txt(hs, { x: X0 + 100, y: 14, "font-size": 12, "font-weight": 600, fill: good }, kind ? "■ same poster only" : "■ same building");
    let top = 0; L.forEach((v, i) => { if (v) top = i; }); const acc = H.slice(top + 1).reduce((a, b) => a + b, 0) / PAIRS, ws = kind === 0 ? 1 - w : kind === 2 ? NP / NM : 0;
    const I = M.filter((m, i) => inl[i]).map(m => m[0]), area = I.length ? (Math.max(...I.map(p => p[0])) - Math.min(...I.map(p => p[0]))) * (Math.max(...I.map(p => p[1])) - Math.min(...I.map(p => p[1]))) : 0;
    $("#s85rsRes").innerHTML = resCells([
      ["This pair", `${R.best} inliers`, `they span ${pct(area)} of the query photo`],
      ["Needed iterations", ws ? comma(Math.ceil(Math.log(0.01) / Math.log(1 - ws ** 3))) : "–", ws ? `for 99% with ${pct(ws)} correct matches (M4)` : "no correct map exists"],
      ["Threshold", `≥ ${top + 1}`, `rejects all ${PAIRS} look-alikes`],
      ["Accepted", kind === 1 ? "0%" : pct(acc, acc > 0 && acc < 1 ? 1 : 0), kind === 0 ? "of the true pairs at that threshold" : kind === 2 ? "of the poster pairs at that threshold" : "by construction"]
    ]);
  }
  function init() { segInit("s85rsK", kind, v => { kind = +v; render(); }); ["W", "I", "T"].forEach(k => $("#s85rs" + k).addEventListener("input", () => later("rs", render))); $("#s85rsN").addEventListener("click", () => { seed += 2; render(); }); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Retrieval pipeline", "Offline: embed the gallery, build the index. Online: embed the query with the same model → index returns 100–1,000 → re-rank → top 10. Cheap and wide first, expensive and narrow last."],
  ["GeM pooling", "f = (mean of xᵖ)^(1/p). p = 1 average, p → ∞ maximum, p ≈ 3 usual, can be learned. Gradient (1/n)(x/f)^(p−1): strong positions get the credit. Then whitening and L2 normalization."],
  ["Learned whitening", "Subtract the mean, scale by C_S^(−1/2), where C_S is the scatter of differences between matching images: directions that vary within one object shrink. Often just a linear layer today."],
  ["Exact (flat) search", "Reads N·d·4 bytes per query, limited by memory bandwidth. 100 M × 768 = 307 GB. Right for up to about a million vectors, narrow filters, batches and ground truth."],
  ["Two recalls", "Index recall: share of the exact neighbours that the index returns; no labels. Task recall@K: is a relevant image in the top K; needs labels. Report both."],
  ["IVF", "k-means into nlist cells, scan the nprobe nearest. Cost nlist + nprobe·N/nlist, best nlist = √(nprobe·N). nprobe is the recall knob. Watch for unbalanced lists."],
  ["Product quantization", "m pieces × 256 centroids = m bytes. 256ᵐ code words from 256·m centroids. Asymmetric distance: table m × 256 per query, m lookups per vector. Underestimates by the quantization error."],
  ["OPQ and IVF-PQ", "OPQ: rotate first, so that the pieces are independent and equally important. IVF-PQ: encode the residual x − centroid; m + 8 bytes per vector. Re-rank the shortlist exactly."],
  ["HNSW", "Layered neighbour graph; greedy walk down, beam of width ef in layer 0; diversity rule for links. Memory 4d + 8M bytes. Highest recall per distance; no compression; deletes are hard."],
  ["RaBitQ, DiskANN, CAGRA", "RaBitQ: 1 bit per dimension after a random rotation, unbiased estimate, error ~1/√d. DiskANN: codes in RAM, graph + vectors on SSD. CAGRA: fixed-degree graph for GPUs."],
  ["Filters", "s = share that passes. Small s: scan the matches. Large s: post-filter, shortlist K leaves s·K. Between: filter-aware graph or ACORN. Always measure recall per filter."],
  ["Re-ranking", "Exact distances repair the index; local features + RANSAC repair the embedding; query expansion repairs the query. None can bring back what the shortlist missed (expansion searches again)."],
  ["RANSAC iterations", "T = ln(1 − z)/ln(1 − wˢ) ≈ 4.6/wˢ for 99%. Affine (s = 3): 35 at 50% correct matches, 574 at 20%."],
  ["Model upgrade", "Old and new vectors are not comparable. Backfill, retrain the quantizers, two indexes, shadow traffic, switch, keep the way back. Backward-compatible training lets new queries use the old index."]
];

/* ================= questions ================= */
const QS = [
  { id: "s85mem", type: "numeric", diff: 1,
    stem: "<p>A gallery holds 40 million images with 512-D embeddings in FP32. How many gigabytes do the raw vectors take? (1 GB = 10⁹ bytes)</p>",
    answer: 81.92, tol: 0.5, unit: "GB",
    mistakes: { "20.48": "That is one byte per number. FP32 needs four.", "40.96": "That is FP16, two bytes per number.", "655.36": "That treats FP32 as 32 bytes. It is 32 bits, 4 bytes." },
    explain: "<p>4 × 10⁷ × 512 × 4 = 8.192 × 10¹⁰ bytes ≈ 82 GB. It fits into one large server, so both exact batches and HNSW are possible.</p>" },
  { id: "s85pqsize", type: "single", diff: 1,
    stem: "<p>Product quantization with m = 8 pieces and 256 centroids per piece. What is stored per vector, and how many different vectors can the code describe?</p>",
    options: [
      ["8 bits; 256 vectors", "One piece already takes 8 bits. There are eight pieces."],
      ["8 bytes; 8 × 256 = 2,048 vectors", "2,048 is the number of centroids you store. The pieces combine freely, so the possibilities multiply instead of adding up."],
      ["8 bytes; 256⁸ = 2⁶⁴ vectors", "Correct. Each piece chooses one of 256 centroids independently. Few stored centroids, an enormous implied codebook: that is the trick."],
      ["256 bytes; 2⁶⁴ vectors", "256 is the number of table rows. The code stores only the index of the row, one byte per piece."]
    ], correct: [2], explain: "<p>m pieces cost m·log₂k bits and describe kᵐ points with only k·m stored centroids.</p>" },
  { id: "s85recall", type: "single", diff: 1,
    stem: "<p>A colleague reports \"recall@10 = 0.98\" for a new HNSW index. Users complain that relevant products are missing from the results. How do both fit together?</p>",
    options: [
      ["The number must be wrong: with 0.98 recall users would find their products", "Only if exact search would find them. The number says nothing about that."],
      ["0.98 is the agreement with exact search in the same embedding space. If the embedding places the relevant product far away, exact search misses it too", "Correct. Index recall compares with the exact neighbours, not with what users consider relevant. Next step: measure exact search on labelled queries."],
      ["HNSW returns the right products in the wrong order", "Order within the first ten does not remove a product from the results."],
      ["ef is too small and must be raised", "That could recover at most the last 2% of the exact neighbours."]
    ], correct: [1], explain: "<p>Two recalls: against exact search (the index) and against labels (the whole system). This one needs a better embedding, crops or filters, not a better index.</p>" },
  { id: "s85order", type: "order", diff: 1,
    stem: "<p>Put the online path of a visual search request into order.</p>",
    items: ["Detect the object and crop it", "Embed the crop with the same model as the gallery", "Find the nearest cells or walk the graph with compressed vectors", "Sort the shortlist by exact distances", "Verify the best candidates with local features"],
    start: [3, 1, 4, 0, 2],
    explain: "<p>Each step sees fewer images and spends more on each: millions of codes, about a thousand exact distances, perhaps a hundred geometric checks.</p>" },
  { id: "s85gem", type: "numeric", diff: 2,
    stem: "<p>One channel of a 2 × 2 feature map has the activations 1, 1, 1 and 3. What does GeM pooling with p = 3 return? Two decimals.</p>",
    answer: 1.96, tol: 0.012, unit: "",
    mistakes: { "1.5": "That is average pooling, p = 1.", "3": "That is max pooling, p → ∞.", "7.5": "You forgot the root: 7.5 is the mean of the cubes. Take its cube root.", "3.11": "That is the cube root of the sum, 30. Divide by the 4 positions first." },
    explain: "<p>Mean of the cubes: (1 + 1 + 1 + 27)/4 = 7.5. Cube root: 1.957. Between the average 1.5 and the maximum 3, closer to the average here because one position out of four is strong.</p>" },
  { id: "s85nlist", type: "numeric", diff: 2,
    stem: "<p>An IVF index over 100 million vectors is queried with nprobe = 25. Counting the distances to the centroids and to the scanned vectors equally, and assuming equal lists, which nlist minimizes the cost?</p>",
    answer: 50000, tol: 600, unit: "cells",
    mistakes: { "10000": "That is √N. The probes count too: √(nprobe · N).", "2000": "That is √(N/nprobe). The probes multiply N.", "250000": "That is nprobe · √N. Only the root of nprobe enters.", "100000": "That is the total number of distances at the optimum, 2√(nprobe · N)." },
    explain: "<p>√(25 × 10⁸) = 50,000. Then 50,000 centroid distances and 25 × 10⁸/50,000 = 50,000 vectors: both parts are equal at the optimum. In practice you would test 32,768 and 65,536.</p>" },
  { id: "s85hnsw", type: "multi", diff: 2,
    stem: "<p>Which statements about HNSW are true? Select all that apply.</p>",
    options: [
      ["Raising ef at query time increases recall and the number of distances", "Correct. ef is the width of the beam in layer 0. No rebuild is needed."],
      ["Raising M at query time increases recall", "M is the number of links created at insertion. Changing it means building a new graph."],
      ["Each vector costs about 8M bytes of links on top of its own size", "Correct. Up to 2M links of 4 bytes in layer 0; the upper layers add very little."],
      ["The diversity rule rejects a candidate that is closer to an already chosen neighbour than to the new point", "Correct. It avoids spending all links on one dense group and keeps clusters connected."],
      ["It compresses the vectors to about one byte per dimension", "HNSW is a search structure, not a codec. You can combine it with scalar or product quantization, but by itself it stores full vectors."]
    ], correct: [0, 2, 3], explain: "<p>efSearch: query time. M and efConstruction: build time. Memory: vectors + 8M bytes.</p>" },
  { id: "s85code", type: "code", diff: 2,
    stem: "<p>This function should return the 10 best results from a PQ index. Recall is no better than without the second step. Why?</p><pre><code>D, I = index.search(q, 10)            # compressed distances\nexact = ((xb[I[0]] - q) ** 2).sum(1)  # full vectors\norder = np.argsort(exact)\nreturn I[0][order]</code></pre>",
    options: [
      ["The exact distances need a square root", "The square root is monotonic and does not change the order."],
      ["argsort must sort in descending order", "Small distances are best, so ascending is right. It would be descending for inner products."],
      ["It re-ranks only the 10 results that it returns, so the set stays the same; the first search must fetch more, for example 100", "Correct. Re-ranking can only help if it may choose. A neighbour that PQ puts at rank 14 is lost here."],
      ["PQ indexes cannot be combined with full vectors", "They can, and it is the standard recipe. The full vectors may lie on an SSD."]
    ], correct: [2], explain: "<p>In the lesson's measurement, re-ranking 100 candidates lifted recall@10 from 0.655 to 0.885. Re-ranking exactly 10 leaves recall@10 as it is and changes only the order.</p>" },
  { id: "s85filter", type: "numeric", diff: 2,
    stem: "<p>A filter passes 2% of the items, independently of the query. You post-filter the results of an approximate index and want 20 results on average after filtering. How long must the shortlist be?</p>",
    answer: 1000, tol: 1, unit: "candidates",
    mistakes: { "40": "That is 20/0.5. The filter passes 2%, so divide by 0.02.", "400": "That is 20 × 20. Divide 20 by the pass rate 0.02.", "0.4": "That multiplies 20 by 0.02. You need more candidates than results, so divide." },
    explain: "<p>20/0.02 = 1,000. That is only the average: the count is roughly binomial with standard deviation √(1,000 · 0.02 · 0.98) ≈ 4.4, so about half of the queries get fewer than 20. And if the allowed items lie far from the query, far fewer.</p>" },
  { id: "s85opq", type: "single", diff: 2,
    stem: "<p>You reduce embeddings from 768 to 128 dimensions with PCA and then apply PQ with 16 pieces. Recall is much worse than for the same PQ after an additional random rotation. Why?</p>",
    options: [
      ["PCA destroys distances, and the rotation restores them", "A rotation cannot restore what PCA discarded. It changes no distance at all."],
      ["PCA sorts the dimensions by variance, so the first pieces hold most of the information, yet every piece gets the same 8 bits", "Correct. The rotation spreads the variance over all pieces. OPQ goes further and learns the best rotation."],
      ["The random rotation adds dimensions", "It maps 128 dimensions to 128 dimensions."],
      ["k-means does not converge on PCA components", "It converges as well as on any other data."]
    ], correct: [1], explain: "<p>In the widget, with variance concentrated in the first dimensions and 8 bytes per vector, one random rotation raises recall@1 from 59% to 73%.</p>" },
  { id: "s85residual", type: "single", diff: 3,
    stem: "<p>A team stores IVF-PQ codes and applies a fixed rule: \"duplicate if the PQ distance is below 0.30\". The value 0.30 was tuned on exact distances. What happens?</p>",
    options: [
      ["Fewer duplicates are reported than intended, because quantization adds noise to the distances", "The noise goes in both directions, but there is a systematic part, and it goes the other way."],
      ["More duplicates are reported than intended, because PQ distances underestimate on average by the quantization error", "Correct. The centroid is the mean of its cell, so E‖q − x‖² = ‖q − x̂‖² + E‖x − x̂‖², and the estimate leaves out the second term."],
      ["Nothing changes, because PQ preserves the order of distances", "It preserves the order only approximately, and a threshold depends on values, not on order."],
      ["The rule fails only for vectors outside the opened cells", "Those are missed, true, but that would reduce the number of reports."]
    ], correct: [1], explain: "<p>Use compressed distances to build the shortlist, load the full vectors, then apply the threshold. Adding the mean error back corrects the average but makes the ranking worse.</p>" },
  { id: "s85ransac", type: "numeric", diff: 3,
    stem: "<p>40% of the matches between two photos are correct. You fit an affine map from 3 matches with RANSAC. How many iterations give a 99% chance of at least one draw with 3 correct matches?</p>",
    answer: 70, tol: 1.5, unit: "iterations",
    mistakes: { "178": "That uses s = 4, as for a homography. An affine map needs 3 matches.", "16": "That is 1/0.4³, the expected number of draws until the first good one. For 99% you need about 4.6 times as many.", "19": "That uses 0.6, the share of <i>wrong</i> matches. The formula needs the share of correct ones.", "10": "That uses a single match, s = 1." },
    explain: "<p>0.4³ = 0.064. ln(0.01)/ln(1 − 0.064) = 4.605/0.0661 = 69.6, so 70. In practice draw more, because three correct but noisy or nearly collinear matches can still give a poor map.</p>" },
  { id: "s85qe", type: "single", diff: 3,
    stem: "<p>Query expansion with the first 50 results improves mAP on a landmark data set. The same setting lowers it on your product catalog, where each product has 2 or 3 photos. What is the best explanation?</p>",
    options: [
      ["Product embeddings are not normalized", "It would hurt with and without expansion, and it does not explain the difference between the data sets."],
      ["The index recall is lower on the catalog", "Possible, but expansion with 50 results would fail even with exact search."],
      ["With 3 positives at most, about 47 of the 50 averaged vectors show other products; the query drifts away from the object", "Correct. The number of results to average must stay below the number of positives, or the results must be verified. ILIAS shows the same: 1 result helps, 5 hurt."],
      ["Query expansion only works together with local features", "Verification makes it safer, but averaged global descriptors work well when there are many positives."]
    ], correct: [2], explain: "<p>In M5's model, expansion with 4 results helps up to 2 wrong ones and hurts with 3. Weights (αQE) soften the effect but do not remove it.</p>" },
  { id: "s85migrate", type: "single", diff: 3,
    stem: "<p>The new embedding model beats the old one offline, exact search on both sides: mAP 0.64 against 0.60. After the full backfill, the production system falls from 0.59 to 0.52. What do you check first?</p>",
    options: [
      ["Whether the new model overfitted to the offline set", "Reasonable later. But the offline gain was measured with exact search, and production adds an index. Test the difference first."],
      ["The recall of the production index against exact search on the new vectors: centroids and codebooks may still come from the old model", "Correct. Quantizers trained on the old distribution give unbalanced cells and large residuals. The check needs no labels and takes minutes."],
      ["Whether users changed their behaviour", "The numbers come from the same labelled queries, so user behaviour does not enter."],
      ["Whether ef or nprobe can be lowered to save latency", "That would lower the recall further."]
    ], correct: [1], explain: "<p>Compare three systems on the same queries: exact search, index without re-ranking, full path. The gap tells you which stage to repair.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "s85how", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how IVF, product quantization and HNSW make nearest-neighbour search fast. What does each one give up?",
    model: "<p>Exact search reads N·d numbers per query and is limited by memory bandwidth. There are two ways out: read fewer vectors, or make vectors smaller.</p><p><b>IVF</b> reads fewer. k-means makes nlist cells; the query is compared with the centroids and then with the vectors in the nprobe nearest cells. Cost nlist + nprobe·N/nlist, smallest at nlist = √(nprobe·N). It gives up neighbours that lie across a cell border; nprobe trades recall for time.</p><p><b>PQ</b> makes vectors smaller. Cut into m pieces, replace each by the index of one of 256 centroids: m bytes instead of 4d. Per query, compute a table of m × 256 distances, then each stored vector costs m lookups. It gives up precision: distances have an error and are too small on average. So I re-rank the first hundred or thousand with full vectors. In IVF-PQ the code describes the residual to the cell centroid, which has less variance.</p><p><b>HNSW</b> reads far fewer, by walking a graph from a sparse top layer to the full bottom layer with a beam of width ef. The number of distances grows about with log N. It gives up memory (full vectors plus 8M bytes of links, all in RAM), build time and easy deletes.</p><p><b>Choice:</b> flat up to a million or under narrow filters; HNSW for millions when RAM allows; IVF with codes for hundreds of millions; a disk graph for a billion on one machine.</p>",
    must: ["IVF: cells, nprobe, border misses", "PQ: pieces, table lookups, bytes per vector", "HNSW: greedy walk on a layered graph, ef, memory cost"],
    nice: ["Memory bandwidth as the real limit of exact search", "Residual coding, or the diversity rule"],
    senior: ["Gives a decision rule with numbers for N, d and RAM, and starts from exact search"],
    flags: ["Calls PQ a dimension reduction", "Believes that approximate indexes return wrong distances because of the graph or the cells"],
    follow: ["How do you choose nlist?", "Why keep the query unquantized?", "What changes for 1536-D text embeddings?"] },
  { id: "s85derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the asymmetric distance of product quantization, its cost, and show that it underestimates the true distance on average. Does that matter?",
    model: "<p>Split q and x into m pieces. The stored x̂ consists of the nearest centroid of each piece. The squared norm is a sum over coordinates, so ‖q − x̂‖² = Σⱼ‖qʲ − c_{j,iⱼ}‖². For a query, compute the table T_j[c] = ‖qʲ − c_{j,c}‖² for all j and c: k·d multiply-adds. Then each vector costs m lookups. For d = 768, k = 256, m = 64 that is 196,608 operations once, and 64 instead of 768 per vector; the break-even is about 280 vectors.</p><p><b>Bias.</b> ‖q − x‖² = ‖q − x̂‖² + ‖x̂ − x‖² + 2(q − x̂)ᵀ(x̂ − x). Average over the vectors that share the code: x̂ is their mean, so the cross term vanishes. E‖q − x‖² = ‖q − x̂‖² + E‖x − x̂‖². The estimate is too small by the mean squared quantization error.</p><p><b>Does it matter?</b> For ranking, hardly: the offset is similar for all vectors, and adding a correction per code increased the variance and made the search worse in the original paper. For a threshold, yes: a rule tuned on exact distances accepts too much. So I threshold after exact re-ranking.</p><p>Extra: the asymmetric error is bounded by the quantizer's error, d(x, x̂); the symmetric version adds d(q, q̂).</p>",
    must: ["The sum over pieces and the lookup table", "Cost k·d per query and m per vector", "The expansion with the vanishing cross term"],
    nice: ["A numeric break-even or compression factor", "Symmetric against asymmetric"],
    senior: ["Separates ranking from thresholds, and connects the same identity to residual coding"],
    flags: ["Decompresses every vector", "Claims that the errors cancel exactly"],
    follow: ["What does OPQ change in this derivation?", "How does the table depend on the cell in IVF-PQ?", "Why do 4-bit codes run faster?"] },
  { id: "s85compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "300 million product images, 768-D embeddings, one server with 256 GB of RAM and fast SSDs. Compare HNSW, IVF-PQ and a disk-based graph, and choose.",
    model: "<p><b>Sizes first.</b> 3 × 10⁸ × 768 × 4 = 922 GB raw. HNSW with M = 32 adds 256 bytes per vector: about 1 TB of RAM. It does not fit; with one byte per dimension it needs 307 GB and still does not fit. HNSW would need a projection to 256 dimensions (384 bytes with links at SQ8 and M = 16: 115 GB) or several machines.</p><p><b>IVF-PQ:</b> 64-byte codes and 8-byte identifiers: 21.6 GB. With 131,072 cells and 64 probes a query scans about 146,000 codes. The codes alone lose order, so I keep the full vectors on SSD and re-rank the first 500: 500 reads of 4 kB, a few milliseconds on a modern drive with parallel reads. Simple builds, easy adds and deletes, filters while scanning. Recall is limited by nprobe and by the shortlist.</p><p><b>Disk graph:</b> 32 to 64 bytes per vector in RAM (10 to 20 GB), graph and vectors on SSD (about 1 TB). High recall at a few milliseconds; each visited node is one read and brings the exact vector. Costs: a long build, more complex updates (merge in the background), harder filters.</p><p><b>Choice:</b> I would first test whether 256 dimensions or SQ8 lose anything, because that may make everything simpler. For a catalog with many changes and category filters: IVF-PQ with re-ranking from SSD. If the target is 98% recall at a high query rate and changes come daily in bulk, the disk graph. Either way I compare both with exact search on 10,000 real queries, by p99 and per filter.</p>",
    must: ["Computes the raw size and sees that HNSW does not fit", "IVF-PQ size and the need for exact re-ranking", "What lives in RAM and on SSD for the disk graph"],
    nice: ["Reducing the dimension or precision as an alternative", "Scanned vectors for given nlist and nprobe"],
    senior: ["Decides by update pattern and filters, not only by recall and latency; plans a measurement"],
    flags: ["Chooses HNSW without computing memory", "Quotes speeds from a paper as if they applied here"],
    follow: ["What changes at 3 billion?", "Would RaBitQ change your choice?", "The team wants 5 vectors per image. Now what?"] },
  { id: "s85debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Six months after launch, visual search \"feels worse\", although nobody changed the model. Latency p99 has doubled as well. Investigate.",
    model: "<p><b>Two symptoms, one suspect:</b> the index has aged. But I check in order.</p><ol><li><b>Index recall today.</b> Take 1,000 logged queries, run exact search on the current vectors, compare. If recall fell from, say, 0.96 to 0.85, it is the index. If not, it is the data or the queries.</li><li><b>IVF:</b> look at the list lengths. New categories were added after the centroids were trained, so their vectors crowd into a few cells: lower recall for them, long scans, a high p99. Compute the imbalance factor. Fix: retrain centroids and codebooks on current data, rebuild.</li><li><b>HNSW:</b> look at the share of tombstones and at points that cannot be reached. Deleted points still cost distances, and repairs make the graph sparser. Fix: rebuild, then rebuild on a schedule.</li><li><b>Data:</b> are the vectors of new items computed with the same preprocessing and model version? Mixed versions look exactly like this. Compare the statistics of old and new vectors.</li><li><b>Queries:</b> more filters, longer filter combinations, another camera app? Recall per filter and per client.</li><li><b>The gallery grew:</b> with more distractors, the same model gets a lower mAP. Then exact search is worse too, and the answer is a better embedding or tighter filters.</li></ol><p>Afterwards: a daily job with a fixed labelled query set, index recall, imbalance, tombstone share and p99, with alarms.</p>",
    must: ["Measures index recall against exact search first", "Distribution shift against old centroids, or graph decay from deletes", "Checks model and preprocessing versions of new vectors"],
    nice: ["Imbalance factor and its effect on p99", "Growth of the gallery as an innocent explanation"],
    senior: ["Turns the finding into monitoring and scheduled rebuilds; slices by new and old items"],
    flags: ["Raises nprobe or ef and closes the ticket", "Retrains the embedding model without a diagnosis"],
    follow: ["How do you rebuild without downtime?", "How would you detect unreachable points?", "Which of these problems does a larger ef hide?"] },
  { id: "s85design", code: "S", label: "System design", diff: 3,
    prompt: "Design visual product search: a user photographs an item, and within 300 ms sees matching products from a catalog of 50 million images that changes all day. Cover model, index, filters, evaluation and the next model upgrade.",
    model: "<p><b>Clarify.</b> Same product or similar style? Which filters (stock, country, price)? Queries per second? I assume same product first, then similar ones; 500 queries per second.</p><p><b>Query path.</b> Detect the item, let the user correct the box, crop, embed, search, filter, exact re-ranking, business rules. Budget: network and decoding 80 ms, detection and embedding 40 ms, search 15 ms, re-ranking 10 ms; the rest is reserve for the p99.</p><p><b>Embedding.</b> Baseline: frozen foundation model plus a linear layer to 256 or 512 dimensions, trained with a margin loss on product IDs. The main gap is studio photo against phone photo, so I need pairs across it: customer reviews, returns, confirmed matches. Several vectors per catalog image if it shows several items.</p><p><b>Index.</b> 50 M × 512 × 4 = 102 GB, 26 GB with one byte per dimension. HNSW over SQ8 with M = 32: 768 bytes per vector, 38 GB, in RAM on each of a few replicas. Exact re-ranking of 200 with FP16 vectors from SSD. Changes go into a small second index and are merged at night; deletes by tombstone at once.</p><p><b>Filters.</b> Predicted category as a soft filter (search the two most likely). Stock and country: filter-aware graph; below about 1% pass rate, scan the matching items.</p><p><b>Evaluation.</b> A labelled set of real phone photos with their products, all 50 million as distractors. Report recall@10 and mAP for exact search, for the index and for the full path, by category, by new and old items, by filter. Online: clicks on the first ten, purchases, share of searches without a click.</p><p><b>Upgrade.</b> Version on every vector, original images kept, a rebuild practised in advance: 50 million images are about 7 GPU-hours at 2,000 per second. Second index, shadow traffic, gradual switch, way back.</p>",
    must: ["Query path with a latency budget", "Memory arithmetic and an index that fits it", "Handling of filters and of a changing catalog", "Offline evaluation on real queries, with exact search as reference"],
    nice: ["Domain gap between studio and phone photos, and where pairs come from", "Detection and several vectors per image"],
    senior: ["Upgrade and rollback planned from the start; slices for new items and rare filters; says what to build first"],
    flags: ["Spends the whole answer on the choice of the index", "No reference to exact search or to labelled queries"],
    follow: ["Two sellers upload the same photo for different products. What do you show?", "The catalog grows to 2 billion. What breaks first?", "How do you say \"we do not have this product\"?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l05",
  setup() {
    Iv.init(); PQ.init(); Hn.init(); Pl.init(); Rs.init();
    Course.onTheme(() => { Iv.render(); PQ.render(); Hn.render(); Rs.render(); });
    Course.onCleanup(() => Object.values(lastT).forEach(cancelAnimationFrame));
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
