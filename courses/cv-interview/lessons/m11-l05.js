/* Lesson 11.5 · General-purpose features at scale */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t));

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= curation simulator ================= */
const Cur = (function () {
  const D = 6, K = 40, NPOOL = 4000, SEEDC = [0, 2, 3, 5, 8, 11, 14, 18, 22, 27, 31, 36];
  const NAMES = ["Random", "Retrieval", "k-means, k = 40", "k-means, k = 200", "Hierarchical 200 → 40"];
  let method = 0, seed = 1, skew = 1.2, budget = 400, pool = null, results = null, timer = 0;

  function makePool() {
    const u = rngU(seed), g = gauss(u);
    const w = []; for (let k = 0; k < K; k++) w.push(Math.pow(k + 1, -skew));
    const W = w.reduce((a, b) => a + b, 0);
    const n = w.map(v => Math.max(3, Math.round(NPOOL * v / W)));
    const order = []; for (let i = 0; i < K; i++) order.push(i);
    for (let i = K - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const C = [];
    for (let k = 0; k < K; k++) {
      const cell = order[k], cx = (cell % 8) / 7 * 2 - 1, cy = Math.floor(cell / 8) / 4 * 2 - 1;
      const c = [cx * 0.9 + (u() - 0.5) * 0.12, cy * 0.9 + (u() - 0.5) * 0.12];
      for (let d = 2; d < D; d++) c.push(u() * 2 - 1);
      C.push(c);
    }
    const X = [], lab = [];
    for (let k = 0; k < K; k++) {
      const sd = 0.05 * (1 + 2.0 * Math.pow(n[k] / n[0], 0.5));
      for (let i = 0; i < n[k]; i++) { X.push(C[k].map(c => c + sd * g())); lab.push(k); }
    }
    return { X, lab, n, C };
  }
  function d2(a, b) { let s = 0; for (let i = 0; i < a.length; i++) { const t = a[i] - b[i]; s += t * t; } return s; }
  function kmeans(P, k, u, it) {
    const n = P.length, cent = [P[Math.floor(u() * n)].slice()], dist = new Float64Array(n).fill(Infinity);
    while (cent.length < k) {
      let tot = 0; const c = cent[cent.length - 1];
      for (let i = 0; i < n; i++) { const v = d2(P[i], c); if (v < dist[i]) dist[i] = v; tot += dist[i]; }
      let r = u() * tot, i = 0; for (; i < n - 1; i++) { r -= dist[i]; if (r <= 0) break; }
      cent.push(P[i].slice());
    }
    const as = new Int32Array(n);
    for (let t = 0; t < it; t++) {
      for (let i = 0; i < n; i++) { let b = 0, bv = Infinity; for (let j = 0; j < k; j++) { const v = d2(P[i], cent[j]); if (v < bv) { bv = v; b = j; } } as[i] = b; }
      const S = cent.map(c => c.map(() => 0)), cnt = new Int32Array(k);
      for (let i = 0; i < n; i++) { cnt[as[i]]++; const s = S[as[i]]; for (let d = 0; d < s.length; d++) s[d] += P[i][d]; }
      for (let j = 0; j < k; j++) if (cnt[j]) cent[j] = S[j].map(v => v / cnt[j]);
    }
    return { cent, as };
  }
  /* equal share per group, leftover budget passed on to groups that still have items */
  function balanced(groups, M) {
    const alloc = groups.map(() => 0); let left = M, open = groups.map((g, i) => i).filter(i => groups[i].length > 0);
    while (left > 0 && open.length) {
      const share = Math.max(1, Math.floor(left / open.length)), next = [];
      for (const i of open) { if (left <= 0) break; const take = Math.min(share, groups[i].length - alloc[i], left); alloc[i] += take; left -= take; if (alloc[i] < groups[i].length) next.push(i); }
      open = next;
    }
    return alloc;
  }
  function pick(list, m, u) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, m); }
  function run(m) {
    const u = rngU(seed * 7 + 13), { X, lab } = pool, n = X.length; let sel = [], queries = [];
    if (m === 0) sel = pick([...Array(n).keys()], budget, u);
    if (m === 1) {
      const Q = Math.ceil(budget / 4), g = gauss(u);
      for (let q = 0; q < Q; q++) { const k = SEEDC[Math.floor(u() * SEEDC.length)]; queries.push(pool.C[k].map(v => v + 0.08 * g())); }
      const S = new Set();
      for (const q of queries) {
        const best = [];
        for (let i = 0; i < n; i++) { const v = d2(q, X[i]); if (best.length < 4 || v < best[3][0]) { best.push([v, i]); best.sort((a, b) => a[0] - b[0]); if (best.length > 4) best.pop(); } }
        for (const b of best) S.add(b[1]);
      }
      sel = [...S];
    }
    if (m === 2 || m === 3) {
      const KF = m === 2 ? 40 : 200, km = kmeans(X, KF, u, 25), G = Array.from({ length: KF }, () => []);
      km.as.forEach((a, i) => G[a].push(i));
      const al = balanced(G, budget); G.forEach((gr, j) => sel.push(...pick(gr, al[j], u)));
    }
    if (m === 4) {
      const k1 = 200, k2 = 40, km1 = kmeans(X, k1, u, 25), km2 = kmeans(km1.cent, k2, u, 25);
      const G1 = Array.from({ length: k1 }, () => []); km1.as.forEach((a, i) => G1[a].push(i));
      const top = Array.from({ length: k2 }, () => []); km2.as.forEach((a, j) => top[a].push(j));
      const al = balanced(top.map(ch => [].concat(...ch.map(j => G1[j]))), budget);
      top.forEach((ch, t) => { const sub = ch.map(j => G1[j]); const al2 = balanced(sub, al[t]); sub.forEach((gr, q) => sel.push(...pick(gr, al2[q], u))); });
    }
    const cnt = new Array(K).fill(0); sel.forEach(i => cnt[lab[i]]++);
    const tot = sel.length, covered = cnt.filter(c => c > 0).length;
    const H = -cnt.filter(c => c > 0).reduce((s, c) => s + (c / tot) * Math.log(c / tot), 0);
    return { sel, cnt, tot, covered, eff: Math.exp(H), head: (cnt[0] + cnt[1] + cnt[2] + cnt[3]) / tot, tail: cnt.slice(20).filter(c => c > 0).length, queries };
  }
  function compute() {
    pool = makePool();
    results = [0, 1, 2, 3, 4].map(run);
    render();
  }
  function schedule() { clearTimeout(timer); $("#gp5CurRes").innerHTML = resHTML([["Status", "computing…", "k-means runs in your browser"]]); timer = setTimeout(compute, 30); }
  function drawScatter() {
    const cv = $("#gp5CurCv"), g = cv.getContext("2d"), W = cv.width, H = cv.height;
    const bg = rgbOf("--surface"), dim = rgbOf("--muted"), acc = rgbOf("--accent"), hot = rgbOf("--hot"), ink = rgbOf("--ink");
    g.fillStyle = rgba(bg, 1); g.fillRect(0, 0, W, H);
    const sx = (v) => (v + 1.35) / 2.7 * W, sy = (v) => H - (v + 1.35) / 2.7 * H;
    g.fillStyle = rgba(dim, 0.28);
    for (const p of pool.X) g.fillRect(sx(p[0]) - 1, sy(p[1]) - 1, 2, 2);
    const r = results[method];
    g.fillStyle = rgba(acc, 0.95);
    for (const i of r.sel) { const p = pool.X[i]; g.beginPath(); g.arc(sx(p[0]), sy(p[1]), 2.6, 0, 7); g.fill(); }
    if (method === 1) {
      g.strokeStyle = rgba(hot, 1); g.lineWidth = 1.5;
      for (const k of SEEDC) { const c = pool.C[k], x = sx(c[0]), y = sy(c[1]); g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); }
    }
    g.fillStyle = rgba(ink, 0.85); g.font = "12px system-ui, sans-serif";
    g.fillText(method === 1 ? "× seed concepts   ● kept   · pool" : "● kept   · pool (first 2 of 6 dimensions)", 8, 16);
  }
  function drawBars() {
    const svg = $("#gp5CurBars"); svg.innerHTML = "";
    const r = results[method], tot = pool.X.length;
    const ps = pool.n.map(v => v / tot), ss = r.cnt.map(v => v / r.tot);
    const top = Math.max(0.3, Math.max(...ps), Math.max(...ss));
    const x0 = 46, y0 = 250, w = 360, h = 215, bw = w / K;
    svgEl("line", { x1: x0, y1: y0, x2: x0 + w, y2: y0, stroke: "var(--line)" }, svg);
    for (let t = 0; t <= top + 1e-9; t += 0.1) {
      const y = y0 - t / top * h;
      svgEl("line", { x1: x0 - 4, y1: y, x2: x0 + w, y2: y, stroke: "var(--line)", "stroke-dasharray": "2 3" }, svg);
      txt(svg, { x: x0 - 7, y: y + 4, "text-anchor": "end", "font-size": 12 }, Math.round(t * 100) + "%", "fill: var(--muted)");
    }
    for (let k = 0; k < K; k++) {
      const x = x0 + k * bw;
      svgEl("rect", { x: x + 1, y: y0 - ps[k] / top * h, width: bw - 2, height: ps[k] / top * h, fill: "var(--line)" }, svg);
      svgEl("rect", { x: x + 2.5, y: y0 - ss[k] / top * h, width: bw - 5, height: ss[k] / top * h, fill: r.cnt[k] ? "var(--accent)" : "none" }, svg);
      if (!r.cnt[k]) svgEl("circle", { cx: x + bw / 2, cy: y0 - 4, r: 2, fill: "var(--bad)" }, svg);
    }
    txt(svg, { x: x0 + w / 2, y: 274, "text-anchor": "middle", "font-size": 13 }, "40 concepts, most → least frequent in the pool", "fill: var(--muted)");
    svgEl("rect", { x: x0 + 6, y: 16, width: 12, height: 12, fill: "var(--line)" }, svg);
    txt(svg, { x: x0 + 22, y: 26, "font-size": 13 }, "share of pool", "fill: var(--ink)");
    svgEl("rect", { x: x0 + 132, y: 16, width: 12, height: 12, fill: "var(--accent)" }, svg);
    txt(svg, { x: x0 + 148, y: 26, "font-size": 13 }, "share of curated sample", "fill: var(--ink)");
    svgEl("circle", { cx: x0 + 313, cy: 22, r: 3, fill: "var(--bad)" }, svg);
    txt(svg, { x: x0 + 320, y: 26, "font-size": 13 }, "missed", "fill: var(--ink)");
  }
  function render() {
    if (!results) return;
    const r = results[method], poolHead = (pool.n[0] + pool.n[1] + pool.n[2] + pool.n[3]) / pool.X.length;
    $("#gp5CurRes").innerHTML = resHTML([
      ["Images kept", comma(r.tot), method === 1 ? `of ${budget} slots: collisions` : `budget ${budget}`],
      ["Concepts covered", `${r.covered} / 40`, `tail (20 rarest): ${r.tail} / 20`],
      ["Effective concepts", r.eff.toFixed(1), "e^H of the sample's concept shares"],
      ["Head share", (100 * r.head).toFixed(0) + "%", `4 largest concepts; pool: ${(100 * poolHead).toFixed(0)}%`]
    ]);
    const rows = results.map((q, i) => `<tr${i === method ? ' class="gp5-sel"' : ""}><td>${NAMES[i]}</td><td class="num">${q.tot}</td><td class="num">${q.covered}</td><td class="num">${q.eff.toFixed(1)}</td><td class="num">${(100 * q.head).toFixed(0)}%</td></tr>`).join("");
    $("#gp5CurTab").innerHTML = `<thead><tr><th>All methods, this pool</th><th class="num">Kept</th><th class="num">Covered</th><th class="num">Effective</th><th class="num">Head share</th></tr></thead><tbody>${rows}</tbody>`;
    drawScatter(); drawBars();
  }
  function init() {
    segInit("gp5CurM", method, v => { method = v; render(); });
    $("#gp5CurS").addEventListener("input", e => { skew = +e.target.value; $("#gp5CurSo").textContent = skew.toFixed(1); schedule(); });
    $("#gp5CurB").addEventListener("input", e => { budget = +e.target.value; $("#gp5CurBo").textContent = budget; schedule(); });
    $("#gp5CurNew").addEventListener("click", () => { seed = seed % 5 + 1; $("#gp5CurSeed").textContent = "seed " + seed; schedule(); });
    schedule();
  }
  return { init, render };
})();

/* ================= Gram anchoring demo (illustrative) ================= */
const Gram = (function () {
  const G = 12, P = G * G, D = 16, QP = [[1, 6], [5, 3], [6, 9], [10, 5]];
  let t = 1, q = 1, X0, N1, glob, lab, Gt, Xd = null, Xa = null, timer = 0;
  const norm = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; return v.map(x => x / n); };
  function region(r, c) { const a = (r - 5) ** 2 / 6 + (c - 3.5) ** 2 / 4, b = (r - 6.5) ** 2 / 3 + (c - 9) ** 2 / 2.5; if (a < 1 || b < 1) return 2; return r < 6 ? 0 : 1; }
  function prepare() {
    const u = rngU(7), g = gauss(u);
    lab = []; for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) lab.push(region(r, c));
    const E = [0, 1, 2].map(() => Array.from({ length: D }, () => g()));
    const N0 = Array.from({ length: P }, () => Array.from({ length: D }, () => g()));
    N1 = Array.from({ length: P }, () => Array.from({ length: D }, () => g()));
    glob = Array.from({ length: D }, () => g());
    X0 = lab.map((l, i) => norm(E[l].map((e, d) => e + 0.35 * N0[i][d])));
    Gt = gram(X0);
  }
  function drift(tt) { return X0.map((x, i) => norm(x.map((v, d) => (1 - 0.75 * tt) * v + 0.75 * tt * 0.9 * glob[d] / Math.sqrt(D) * 4 + 0.55 * tt * N1[i][d] / Math.sqrt(D) * 2))); }
  function gram(X) { const M = new Float64Array(P * P); for (let i = 0; i < P; i++) for (let j = i; j < P; j++) { let s = 0; for (let d = 0; d < D; d++) s += X[i][d] * X[j][d]; M[i * P + j] = s; M[j * P + i] = s; } return M; }
  function gramLoss(X) { const M = gram(X); let s = 0; for (let k = 0; k < P * P; k++) s += (M[k] - Gt[k]) ** 2; return s / (P * P); }
  /* 150 gradient steps on ||XX^T - G_t||^2 / P^2 + mu ||X - X_d||^2 / P, rows renormalized after each step */
  function anchor(Xs) {
    const lr = 20, mu = 0.02; let X = Xs.map(r => r.slice());
    for (let s = 0; s < 150; s++) {
      const M = gram(X), grad = X.map(() => new Float64Array(D));
      for (let i = 0; i < P; i++) {
        const gi = grad[i];
        for (let j = 0; j < P; j++) { const e = M[i * P + j] - Gt[i * P + j]; if (e === 0) continue; const xj = X[j], f = 4 * e / (P * P); for (let d = 0; d < D; d++) gi[d] += f * xj[d]; }
        for (let d = 0; d < D; d++) gi[d] += 2 * mu * (X[i][d] - Xs[i][d]) / P;
      }
      X = X.map((r, i) => norm(r.map((v, d) => v - lr * grad[i][d])));
    }
    return X;
  }
  function probe(X) {
    const m = [0, 1, 2].map(k => { const s = new Array(D).fill(0); X.forEach((x, i) => { if (lab[i] === k) x.forEach((v, d) => s[d] += v); }); return norm(s); });
    let ok = 0;
    X.forEach((x, i) => { let b = -1, bv = -9; m.forEach((mm, k) => { let v = 0; for (let d = 0; d < D; d++) v += mm[d] * x[d]; if (v > bv) { bv = v; b = k; } }); if (b === lab[i]) ok++; });
    return ok / P;
  }
  function meanCos(X) { const c = norm(X[0].map((_, d) => X.reduce((s, x) => s + x[d], 0))); return X.reduce((s, x) => s + x.reduce((a, v, d) => a + v * c[d], 0), 0) / P; }
  function pairCos(X, Y) { let s = 0; for (let i = 0; i < P; i++) { let v = 0; for (let d = 0; d < D; d++) v += X[i][d] * Y[i][d]; s += v; } return s / P; }
  function compute() { Xd = drift(t); Xa = anchor(Xd); render(); }
  function paintMap(id, X) {
    const cv = $(id), g = cv.getContext("2d"), s = cv.width / G;
    const lo = rgbOf("--sunk"), hi = rgbOf("--accent"), ink = rgbOf("--ink");
    const qi = QP[q][0] * G + QP[q][1], xq = X[qi];
    for (let i = 0; i < P; i++) {
      let v = 0; for (let d = 0; d < D; d++) v += X[i][d] * xq[d];
      const c = mix(lo, hi, Math.max(0, Math.min(1, (v + 1) / 2)));
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect((i % G) * s, Math.floor(i / G) * s, s, s);
    }
    g.strokeStyle = rgba(ink, 1); g.lineWidth = 2; g.strokeRect(QP[q][1] * s + 1, QP[q][0] * s + 1, s - 2, s - 2);
  }
  function paintScene() {
    const cv = $("#gp5GrS"), g = cv.getContext("2d"), s = cv.width / G;
    const cols = [rgbOf("--accent-soft"), rgbOf("--good-soft"), rgbOf("--hot")], ink = rgbOf("--ink");
    for (let i = 0; i < P; i++) { const c = cols[lab[i]]; g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect((i % G) * s, Math.floor(i / G) * s, s, s); }
    g.strokeStyle = rgba(ink, 1); g.lineWidth = 2; g.strokeRect(QP[q][1] * s + 1, QP[q][0] * s + 1, s - 2, s - 2);
  }
  function render() {
    if (!Xd) return;
    paintScene(); paintMap("#gp5GrA", X0); paintMap("#gp5GrB", Xd); paintMap("#gp5GrC", Xa);
    $("#gp5GrRes").innerHTML = resHTML([
      ["Gram loss", `${gramLoss(Xd).toFixed(3)} → ${gramLoss(Xa).toFixed(3)}`, "no anchoring → anchored (per entry)"],
      ["Patch probe", `${(100 * probe(Xd)).toFixed(0)}% → ${(100 * probe(Xa)).toFixed(0)}%`, `early teacher: ${(100 * probe(X0)).toFixed(0)}%`],
      ["Patches vs their mean", `${meanCos(Xd).toFixed(2)} → ${meanCos(Xa).toFixed(2)}`, `mean cosine; early teacher: ${meanCos(X0).toFixed(2)}`],
      ["Anchored vs teacher", pairCos(Xa, X0).toFixed(2), "mean cosine of each patch to the teacher's patch"]
    ]);
  }
  function init() {
    prepare();
    segInit("gp5GrQ", q, v => { q = v; render(); });
    $("#gp5GrT").addEventListener("input", e => {
      t = +e.target.value / 100; $("#gp5GrTo").textContent = e.target.value + "%";
      clearTimeout(timer); timer = setTimeout(compute, 80);
    });
    compute();
  }
  return { init, render };
})();

/* ================= frozen-feature cost planner ================= */
const Cost = (function () {
  const MODELS = [
    { name: "DINOv2 ViT-S/14", d: 384, L: 12, ff: 2, h: 1536, p: 14, r: 0 },
    { name: "DINOv2 ViT-B/14", d: 768, L: 12, ff: 2, h: 3072, p: 14, r: 0 },
    { name: "DINOv2 ViT-L/14", d: 1024, L: 24, ff: 2, h: 4096, p: 14, r: 0 },
    { name: "DINOv2 ViT-g/14", d: 1536, L: 40, ff: 3, h: 4096, p: 14, r: 0 },
    { name: "DINOv3 ViT-S/16", d: 384, L: 12, ff: 2, h: 1536, p: 16, r: 4 },
    { name: "DINOv3 ViT-S+/16", d: 384, L: 12, ff: 3, h: 1536, p: 16, r: 4 },
    { name: "DINOv3 ViT-B/16", d: 768, L: 12, ff: 2, h: 3072, p: 16, r: 4 },
    { name: "DINOv3 ViT-L/16", d: 1024, L: 24, ff: 2, h: 4096, p: 16, r: 4 },
    { name: "DINOv3 ViT-H+/16", d: 1280, L: 32, ff: 3, h: 5120, p: 16, r: 4 },
    { name: "DINOv3 ViT-7B/16", d: 4096, L: 40, ff: 3, h: 8192, p: 16, r: 4 }
  ];
  const GRID = [16, 24, 32, 37, 48, 56, 64, 80, 96, 128], NIMG = [1e4, 1e5, 1e6, 1e7, 1e8], NIMGL = ["10 thousand", "100 thousand", "1 million", "10 million", "100 million"];
  let mi = 2;
  const bytes = (b) => b >= 1e12 ? (b / 1e12).toFixed(2) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : (b / 1e6).toFixed(1) + " MB";
  function render() {
    const m = MODELS[mi], g = GRID[+$("#gp5CoR").value], n = NIMG[+$("#gp5CoN").value], tf = +$("#gp5CoF").value, patches = $("#gp5CoP").checked;
    $("#gp5CoRo").textContent = `${g} × ${m.p} = ${g * m.p} px`; $("#gp5CoNo").textContent = NIMGL[+$("#gp5CoN").value]; $("#gp5CoFo").textContent = tf;
    const Np = g * g, N = Np + 1 + m.r;
    const lin = N * (4 * m.d * m.d + m.ff * m.d * m.h), att = 2 * N * N * m.d;
    const macs = m.L * (lin + att) + Np * 3 * m.p * m.p * m.d;
    const hours = n * 2 * macs / (tf * 1e12) / 3600;
    const store = (patches ? Np : 1) * m.d * 2 * n;
    $("#gp5CoRes").innerHTML = resHTML([
      ["Tokens", comma(N), `${comma(Np)} patches + [CLS]${m.r ? " + " + m.r + " registers" : ""}`],
      ["Compute per image", (macs / 1e9).toFixed(macs < 1e11 ? 1 : 0) + " GMACs", `attention ${(100 * m.L * att / macs).toFixed(0)}% of it`],
      ["GPU time", hours < 1 ? (hours * 60).toFixed(1) + " min" : hours.toFixed(1) + " h", `${NIMGL[+$("#gp5CoN").value]} images at ${tf} TFLOP/s`],
      ["Feature storage", bytes(store), patches ? `${comma(Np)} × ${m.d} numbers per image, float16` : `${m.d} numbers per image, float16`]
    ]);
  }
  function init() {
    const sel = $("#gp5CoM");
    sel.innerHTML = MODELS.map((m, i) => `<option value="${i}">${m.name}</option>`).join("");
    sel.value = String(mi);
    sel.addEventListener("change", () => { mi = +sel.value; render(); });
    ["#gp5CoR", "#gp5CoN", "#gp5CoF"].forEach(id => $(id).addEventListener("input", render));
    $("#gp5CoP").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= backbone chooser (published numbers only) ================= */
const Bb = (function () {
  const LIC = {
    v3: ["DINOv3 License", true], v2: ["Apache 2.0", true], sig: ["Apache 2.0 code, CC-BY 4.0 weights", true],
    radio: ["NVIDIA NSCL, non-commercial", false], web: ["CC-BY-NC", false], mae: ["CC-BY-NC 4.0", false],
    oclip: ["MIT tag; card: deployment out of scope", false]
  };
  /* rows: name, size label, params, [ImageNet, ADE20k, NYU], licence key */
  const SRC = [
    { cap: "DINOv3 paper, tables 3 and 7: linear heads on frozen features. Dense tasks at 1,024 patch tokens (448 px for patch 14, 512 px for patch 16); ImageNet: linear probe, validation accuracy. Sizes of AM-RADIOv2.5 and Web-DINO are their ViT classes, not exact counts.",
      imLabel: "ImageNet val",
      rows: [
        ["DINOv3 ViT-7B/16", "6.7 B", 6.7e9, [88.4, 55.9, 0.309], "v3"],
        ["AM-RADIOv2.5 ViT-g/14", "≈1 B", 1.1e9, [88.0, 53.0, 0.340], "radio"],
        ["DINOv2 ViT-g/14", "1.1 B", 1.1e9, [87.3, 49.5, 0.372], "v2"],
        ["SigLIP 2 ViT-g/16", "1 B", 1.0e9, [89.1, 42.7, 0.494], "sig"],
        ["Web-DINO ViT-7B/14", "≈7 B", 7.0e9, [85.9, 42.7, 0.466], "web"]
      ] },
    { cap: "DINOv3 paper, table 14: open models grouped by size, with the number of patch tokens matched across patch sizes. The ImageNet column is ImageNet-ReaL accuracy (relabelled validation set), not plain validation accuracy.",
      imLabel: "ImageNet-ReaL",
      rows: [
        ["DINOv2 ViT-S/14", "21 M", 21e6, [87.3, 45.5, 0.446], "v2"],
        ["DINOv3 ViT-S/16", "21 M", 21e6, [87.0, 47.0, 0.403], "v3"],
        ["DINOv3 ViT-S+/16", "29 M", 29e6, [88.0, 48.8, 0.399], "v3"],
        ["SigLIP 2 ViT-B/16", "86 M", 86e6, [89.3, 41.6, 0.512], "sig"],
        ["DINOv2 ViT-B/14", "86 M", 86e6, [89.0, 48.4, 0.416], "v2"],
        ["DINOv3 ViT-B/16", "86 M", 86e6, [89.3, 51.8, 0.373], "v3"],
        ["SigLIP 2 ViT-L/16", "303 M", 303e6, [90.1, 43.6, 0.484], "sig"],
        ["DINOv2 ViT-L/14", "300 M", 300e6, [89.7, 48.8, 0.394], "v2"],
        ["DINOv3 ViT-L/16", "300 M", 300e6, [90.2, 54.9, 0.352], "v3"],
        ["SigLIP 2 So400m/14", "400 M", 400e6, [90.3, 44.0, 0.402], "sig"],
        ["DINOv3 ViT-H+/16", "840 M", 840e6, [90.3, 54.8, 0.352], "v3"]
      ] },
    { cap: "DINOv2 paper, tables 4, 10 and 11: ImageNet linear probe (validation, 224 px), ADE20k with a linear layer on the last layer (\u201clin.\u201d), NYU depth with one linear layer (\u201clin. 1\u201d). Parameter counts computed from the configurations (OpenCLIP: vision tower).",
      imLabel: "ImageNet val",
      rows: [
        ["DINOv2 ViT-S/14", "21 M", 21e6, [81.1, 44.3, 0.449], "v2"],
        ["DINOv2 ViT-B/14", "86 M", 86e6, [84.5, 47.3, 0.399], "v2"],
        ["DINOv2 ViT-L/14", "300 M", 300e6, [86.3, 47.7, 0.384], "v2"],
        ["DINOv2 ViT-g/14", "1.1 B", 1.1e9, [86.5, 49.0, 0.344], "v2"],
        ["MAE ViT-H/14", "630 M", 630e6, [76.6, 33.3, 0.517], "mae"],
        ["OpenCLIP ViT-G/14", "1.8 B", 1.84e9, [86.2, 39.3, 0.541], "oclip"]
      ] }
  ];
  const MAXV = [30e6, 100e6, 350e6, 1.2e9, 2e9, 7e9], MAXL = ["30 M", "100 M", "350 M", "1.2 B", "2 B", "7 B"], TASK = ["ImageNet", "ADE20k", "NYU depth"];
  let src = 0, task = 1;
  function render() {
    const S = SRC[src], maxv = MAXV[+$("#gp5BbMax").value], com = $("#gp5BbCom").checked;
    $("#gp5BbMaxo").textContent = MAXL[+$("#gp5BbMax").value];
    const rows = S.rows.map(r => { const lic = LIC[r[4]]; const why = r[2] > maxv * 1.0001 ? "too large" : (com && !lic[1]) ? "licence" : ""; return { r, lic, why }; });
    rows.sort((a, b) => task === 2 ? a.r[3][2] - b.r[3][2] : b.r[3][task] - a.r[3][task]);
    const best = rows.find(x => !x.why);
    const fmtv = (v, k) => k === 2 ? v.toFixed(3) : v.toFixed(1);
    const COLS = [S.imLabel, "ADE20k mIoU", "NYU RMSE ↓"], ord = [task].concat([0, 1, 2].filter(k => k !== task));
    const head = `<thead><tr><th>Model</th>${ord.map(k => `<th class="num">${COLS[k]}</th>`).join("")}<th class="num">Size</th><th>Licence (21 Dec 2026)</th></tr></thead>`;
    const body = rows.map(x => `<tr class="${x === best ? "gp5-best" : ""}${x.why ? " gp5-out" : ""}"><td>${x.r[0]}${x.why ? ` <span class="small muted">(${x.why})</span>` : ""}</td>${ord.map(k => `<td class="num${k === task ? " gp5-key" : ""}">${fmtv(x.r[3][k], k)}</td>`).join("")}<td class="num">${x.r[1]}</td><td>${x.lic[0]}</td></tr>`).join("");
    $("#gp5BbTab").innerHTML = head + "<tbody>" + body + "</tbody>";
    $("#gp5BbOut").textContent = best
      ? `Best eligible for ${TASK[task]} in this table: ${best.r[0]} (${fmtv(best.r[3][task], task)}${task === 0 ? "%" : task === 1 ? " mIoU" : " RMSE"}; ${best.lic[0]}). Confirm with a probe on your own data.`
      : "No model in this table meets both constraints.";
    $("#gp5BbCap").textContent = S.cap;
  }
  function init() {
    segInit("gp5BbSrc", src, v => { src = v; render(); });
    segInit("gp5BbTask", task, v => { task = v; render(); });
    $("#gp5BbMax").addEventListener("input", render);
    $("#gp5BbCom").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Why were SEER's frozen features weak despite 1 B images and 1.3 B parameters?", "Random web data is long-tailed: a few concepts dominate. SSL spends capacity where the data is, and clustering losses split head concepts over many prototypes. A linear probe cannot recover distinctions the features never learned; fine-tuning hides it (SEER: 84.2% fine-tuned, while SEER 10B reached only 79.8% linear)."],
  ["How was LVD-142M built?", "1.2 B web images → copy-detection dedup (also against all benchmark test sets) → embeddings from a self-supervised ViT-H/16 → curated seed sets retrieve nearest neighbours (4 per image for ImageNet-22k, 32 for ImageNet-1k) or sample from the query's k-means cluster for small sets (capped at 1 M) → 142 M images. 20 nodes × 8 V100, under 2 days."],
  ["DINOv2's loss in one line?", "L = DINO ([CLS] self-distillation across crops) + iBOT (masked patch tokens predict the teacher's patch distributions) + 0.1 × KoLeo; untied heads; Sinkhorn-Knopp (3 iterations) instead of EMA centering on the teacher; a short 518 px phase at the end."],
  ["What is KoLeo and what does it buy?", "−(1/n) Σ log(distance to nearest neighbour in the batch), on ℓ2-normalized [CLS] features: minus the data part of the Kozachenko–Leonenko entropy estimate. It spreads features; in DINOv2 it added +8.3 mAP on Oxford retrieval and ~0.5 point on ImageNet."],
  ["Sinkhorn-Knopp vs EMA centering?", "EMA centering subtracts a running mean of teacher scores: it fixes biases that persist over many batches but lags within a batch. Sinkhorn-Knopp rescales rows and columns so every prototype gets an equal share of this batch. Same goal (no collapse onto few prototypes), different time scale."],
  ["Sequence packing in DINOv2?", "Concatenate the 2 global (257 tokens) and 8 local (50 tokens) crops into one sequence with a block-diagonal attention mask. Per-token layers are unaffected and attention cannot cross crops, so the result is identical to separate passes, but one large matrix multiplication is faster."],
  ["Why distil the small DINOv2 models?", "A frozen ViT-g gives better targets than a small model's own EMA. Distilled ViT-L/14: 86.3% vs 84.5% from scratch (teacher 86.5%); better on all 12 benchmarks. Same loss, frozen teacher, no masking, EMA of the student as the final model."],
  ["Why does flat k-means not balance a dataset?", "Centroids follow a density ∝ p^(d/(d+2)) (Zador), close to p in high dimensions: dominant concepts get most clusters, so equal sampling per cluster keeps them dominant. Hierarchical k-means clusters the centroids again, level by level, then samples top-down."],
  ["What is Gram anchoring?", "DINOv3's fix for dense features degrading in long training: L = ‖X_S X_Sᵀ − X_G X_Gᵀ‖²_F over ℓ2-normalized patch features, with an early teacher (100–200 k iterations) as Gram teacher, refreshed every 10 k iterations. Constrains patch similarities, not values. ADE20k 50.3 → 55.7 with a 2× resolution Gram teacher; ImageNet ±0.3."],
  ["DINOv3 in numbers?", "ViT-7B (6.7 B params, d = 4,096, 40 blocks, patch 16, 4 registers, RoPE) on LVD-1689M (hierarchical k-means on ~17 B images); constant schedules, 1 M iterations; distilled into ViT-S/S+/B/L/H+ and ConvNeXt-T/S/B/L with a shared teacher; a satellite 7B on SAT-493M; DINOv3 License."],
  ["What did Web-SSL show?", "Same 2 B images (MC-2B) for SSL and CLIP. At 1 B params CLIP led on VQA (52.3 vs 49.0); CLIP saturated after ~3 B; Web-DINO 7B passed it (53.9 vs 53.0). OCR gap closed by training on text-rich images. Language supervision is not required; data composition matters."],
  ["What is an agglomerative model (RADIO)?", "One student distilled from several frozen teachers at once (CLIP variants, DINOv2, SAM), with per-teacher MLP adaptor heads for summary and patch features. Needs balanced teacher scales (PHI-S) and multi-resolution training (RADIOv2.5). C-RADIO: commercial licence; RADIO: non-commercial."],
  ["When pretrain in-domain?", "Domain far from web photos (stains, X-ray, multispectral, galaxies), lots of unlabelled data, different invariances, non-RGB input, and a large linear-probe gap with a general backbone. LeJEPA on Galaxy10: 78.2% frozen vs DINOv3 ViT-S 71.4%."],
  ["Licences to remember (Dec 2026)?", "DINOv2: Apache 2.0 (was CC-BY-NC until Aug 2023). DINOv3: DINOv3 License (commercial allowed, conditions, gated). SigLIP 2: Apache 2.0 + CC-BY 4.0. C-RADIO: NVIDIA Open Model License; RADIO: non-commercial. MAE and Web-SSL: CC-BY-NC."]
];

/* ================= quiz ================= */
const QS = [
  { id: "seer", type: "single", diff: 1,
    stem: "<p>SEER trained a 1.3 B-parameter model on 1 B random Instagram images. It fine-tuned to 84.2% on ImageNet, yet its frozen features were weaker than those of much smaller models trained on ImageNet. What is the main reason?</p>",
    options: [
      ["The RegNet architecture cannot produce good frozen features.", "Architecture matters, but DINOv2's controlled comparison changes only the data and shows the same drop: uncurated data lowered ImageNet-A from 73.9 to 59.4 with the same ViT."],
      ["The web data is long-tailed, so the features specialize on a few dominant concepts, and a linear probe cannot recover distinctions the features never learned.", "Correct. Fine-tuning moves the features and hides the problem; a frozen probe exposes it."],
      ["SwAV collapses on more than 1 B images.", "It did not collapse; fine-tuning results were strong."],
      ["Instagram images are too low-resolution.", "Resolution was not the issue; the distribution of concepts was."]
    ], correct: [1],
    explain: "<p>Curation fixed the same family of objectives: DINOv2 changed the data first.</p>" },
  { id: "loss", type: "multi", diff: 2,
    stem: "<p>Which of these are part of DINOv2's pretraining objective? Select all that apply.</p>",
    options: [
      ["Cross-entropy between teacher and student [CLS] prototype distributions on different crops.", "Correct: the DINO term."],
      ["Masked patch tokens of the student predict the teacher's distributions for the same visible patches.", "Correct: the iBOT term, which trains the dense features."],
      ["Sinkhorn-Knopp normalization of the teacher's scores.", "Correct: 3 iterations, replacing EMA centering."],
      ["A nearest-neighbour entropy regularizer on [CLS] features.", "Correct: KoLeo, weight 0.1."],
      ["An InfoNCE loss with negatives from a memory queue.", "No negatives are used; collapse is prevented by the teacher, centering and SK."],
      ["Pixel reconstruction of masked patches.", "That is MAE; DINOv2 predicts teacher features, not pixels."]
    ], correct: [0, 1, 2, 3],
    explain: "<p>L = L_DINO + L_iBOT + 0.1 L_KoLeo, with untied heads and SK on the teacher.</p>" },
  { id: "tok", type: "numeric", diff: 1,
    stem: "<p>DINOv2 ViT-L/14 runs on a 518 × 518 image. How many <i>patch</i> tokens does it produce?</p>",
    answer: 1369, tol: 0, unit: "tokens",
    mistakes: { 1370: "That includes the [CLS] token; the question asks for patch tokens.", 1024: "That is a 512 px image with patch size 16 (DINOv3).", 1296: "518 / 14 = 37, not 36.", 37: "37 is the number per side; there are 37 × 37." },
    explain: "<p>518 / 14 = 37 patches per side, 37² = 1,369 patch tokens (1,370 with [CLS]).</p>" },
  { id: "koleo", type: "single", diff: 2,
    stem: "<p>In DINOv2's ablation, adding KoLeo improved Oxford retrieval by 8.3 mAP but ImageNet linear accuracy by only 0.5 points. Which explanation fits best?</p>",
    options: [
      ["KoLeo adds label information.", "It uses no labels."],
      ["KoLeo spreads features uniformly, which fixes the fine ordering of nearest-neighbour distances that retrieval depends on, while a linear classifier only needs classes on the right side of hyperplanes.", "Correct. Its gradient pushes each feature away from its nearest neighbour with strength 1/distance."],
      ["KoLeo is applied only at test time for retrieval.", "It is a training loss."],
      ["KoLeo increases resolution.", "Unrelated."]
    ], correct: [1],
    explain: "<p>KoLeo maximizes a nearest-neighbour entropy estimate of the [CLS] features within each GPU batch.</p>" },
  { id: "fsdp", type: "numeric", diff: 1,
    stem: "<p>With DINOv2's setup, model state is four float32 copies of the parameters: student, EMA teacher and AdamW's two moments. How many GB is that for a 2-billion-parameter model (1 GB = 10⁹ bytes)?</p>",
    answer: 32, tol: 0.5, unit: "GB",
    mistakes: { 8: "That is one float32 copy; there are four.", 16: "That is the paper's figure for 1 billion parameters.", 24: "Three copies: did you forget the teacher?" },
    explain: "<p>2 × 10⁹ × 4 bytes × 4 copies = 32 GB. FSDP shards this across GPUs.</p>" },
  { id: "gram", type: "single", diff: 3,
    stem: "<p>Which statement about DINOv3's Gram loss \\(\\|X_SX_S^\\top - X_GX_G^\\top\\|_F^2\\) is correct?</p>",
    options: [
      ["It forces the student's patch features to equal the Gram teacher's features.", "No: any common rotation of all features leaves it unchanged."],
      ["It is unchanged if all student patch features are multiplied by the same orthogonal matrix, so it constrains patch-to-patch similarities but not the features' values.", "Correct. If two Gram matrices are equal, the feature matrices differ by an orthogonal transform."],
      ["It acts on the [CLS] token only.", "It acts on the patch tokens of global crops."],
      ["It uses the latest EMA teacher, so it adds no new information.", "It uses an early teacher whose dense features had not degraded; a 1 M-iteration teacher was worse."]
    ], correct: [1],
    explain: "<p>That freedom lets the DINO and iBOT terms keep improving the features while the local similarity structure stays anchored.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A colleague implements a Gram loss for a batch of B images, each with P patch features of dimension d:</p><pre>def gram_loss(xs, xg):            # xs, xg: (B, P, d)\n    xs = F.normalize(xs, dim=-1).reshape(B * P, d)\n    xg = F.normalize(xg, dim=-1).reshape(B * P, d)\n    return ((xs @ xs.T - xg @ xg.T) ** 2).sum()</pre><p>How does it differ from DINOv3's loss?</p>",
    options: [
      ["It is identical.", "The reshape changes what the Gram matrix contains."],
      ["It builds one (B·P) × (B·P) Gram matrix, so it also constrains similarities between patches of different images, and its memory grows with B²; DINOv3 compares P × P matrices per image.", "Correct. Use a batched matrix product, xs @ xs.transpose(1, 2), to get B separate P × P matrices."],
      ["It forgets to normalize the features.", "It normalizes them along d."],
      ["It should use the [CLS] tokens.", "The Gram loss is defined on patch tokens."]
    ], correct: [1],
    explain: "<p>Cross-image similarities are not part of the anchor, and B·P = 64 × 256 = 16,384 would give a Gram matrix of 268 million entries.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["SEER: SwAV on 1 B random Instagram images", "DINOv2 and LVD-142M", "Vision Transformers Need Registers", "AM-RADIO: CLIP + DINOv2 + SAM in one student", "Web-SSL: SSL vs CLIP on the same 2 B images", "DINOv3 with Gram anchoring"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>March 2021 → April 2023 → September 2023 → December 2023 → April 2025 → August 2025.</p>" },
  { id: "webssl", type: "multi", diff: 3,
    stem: "<p>Which statements match Web-SSL's findings? Select all that apply.</p>",
    options: [
      ["SSL and CLIP models were trained on the same 2 B images, removing the data confound.", "Correct: MC-2B for both, with captions only for CLIP."],
      ["CLIP's VQA performance largely stopped improving beyond about 3 B parameters, while Web-DINO kept improving.", "Correct."],
      ["Training on text-rich images closed SSL's gap on OCR and chart questions.", "Correct: with a strict text filter that kept 1.3% of the images, OCR-and-chart accuracy beat CLIP's (40.4 vs 36.1)."],
      ["Web-DINO beat CLIP at every model size.", "At 1 B parameters CLIP was ahead (52.3 vs 49.0 average)."],
      ["Web-DINO used the captions as an auxiliary target.", "It used images only."]
    ], correct: [0, 1, 2],
    explain: "<p>Language supervision is not required for multimodal-grade features at scale; data composition matters.</p>" },
  { id: "hkm", type: "single", diff: 2,
    stem: "<p>You run k-means with k = 200,000 on 700 M image embeddings and take the same number of images from each cluster. The result is still dominated by a few concepts. Why?</p>",
    options: [
      ["k is too small.", "More clusters make it worse: they follow the density even more finely."],
      ["k-means places centroids with a density close to the data's in high dimensions, so dominant concepts own most clusters and equal per-cluster sampling keeps them dominant.", "Correct. Hierarchical k-means clusters the centroids again, so each concept counts closer to once."],
      ["k-means needs labels to balance.", "Clustering-based balancing uses no labels."],
      ["Cosine distance cannot be used with k-means.", "Spherical k-means is common; not the problem."]
    ], correct: [1],
    explain: "<p>Zador: centroid density ∝ p^(d/(d+2)). With d large the exponent is close to 1.</p>" },
  { id: "cov", type: "numeric", diff: 2,
    stem: "<p>A concept makes up 0.01% of a web pool (p = 0.0001). You draw a random sample of 10,000 images. What is the probability, in percent, that the concept appears at least once?</p>",
    answer: 63.2, tol: 0.5, unit: "%",
    mistakes: { 100: "M·p = 1 is the expected count, not a probability.", 36.8: "That is the probability the concept is missed: (1 − 10⁻⁴)^10,000 ≈ e⁻¹.", 1: "M·p = 1 image expected; the question asks for the probability of at least one." },
    explain: "<p>1 − (1 − 10⁻⁴)^10,000 ≈ 1 − e⁻¹ = 63.2%. A balanced sample guarantees coverage instead.</p>" },
  { id: "phis", type: "single", diff: 3,
    stem: "<p>An agglomerative student is distilled from DFN CLIP, DINOv2 and SAM with a smooth-L1 feature loss on raw teacher features. It learns SAM's features well but CLIP's poorly. What is the most likely cause, and fix?</p>",
    options: [
      ["SAM is the best teacher; drop the others.", "Then you lose language alignment and semantic features, the point of the student."],
      ["SAM's features have a much larger scale (its standard deviation was measured at about 191 times DFN CLIP's), so the loss is dominated by SAM; standardize each teacher's features (PHI-S: centre, rotate to equal variance per dimension, scale).", "Correct. RADIOv2.5 uses PHI-S so each teacher gets a balanced share of the gradient."],
      ["CLIP's patch size is incompatible; remove its patch loss.", "Resolution differences are handled by interpolation or multi-resolution training; the imbalance is about scale."],
      ["The student is too small; use a 7B student.", "Capacity is not the first suspect when one teacher dominates the loss."]
    ], correct: [1],
    explain: "<p>MSE and smooth-L1 are sensitive to variance scale; cosine losses are not, which is why summaries used cosine.</p>" },
  { id: "lic", type: "single", diff: 1,
    stem: "<p>As of December 2026, which statement about licences is correct?</p>",
    options: [
      ["DINOv2's code and weights are under Apache 2.0.", "Correct. They were relicensed from a CC-BY-NC preview on 31 August 2023."],
      ["DINOv3 is under Apache 2.0.", "DINOv3 has its own DINOv3 License: commercial use allowed, with conditions."],
      ["RADIOv2.5 allows commercial use.", "RADIO models are non-commercial; the C-RADIO models are the commercial ones."],
      ["Meta's MAE weights are under Apache 2.0.", "They are CC-BY-NC 4.0."]
    ], correct: [0],
    explain: "<p>Check the weights' licence, the model card and the version you actually download.</p>" },
  { id: "indom", type: "multi", diff: 3,
    stem: "<p>Which situations favour self-supervised pretraining on your own domain data over using a frozen general backbone? Select all that apply.</p>",
    options: [
      ["Whole-slide pathology images, with millions of unlabelled tiles and few labelled slides.", "Correct: far domain, plentiful unlabelled data, stain colour as signal."],
      ["Multispectral satellite time series with 12 bands.", "Correct: non-RGB input and temporal structure that general RGB models do not take natively."],
      ["A linear probe of DINOv3 ViT-L is 15 points below full fine-tuning on your data.", "Correct: a large probe gap suggests the frozen features lack what your domain needs."],
      ["5,000 product photos of shoes on white backgrounds.", "Close to web photos and little data: use a general backbone, possibly fine-tuned."],
      ["DINOv3 ViT-7B is too slow for your device.", "Use a distilled student (ViT-S/B, ConvNeXt); speed alone is not a reason to pretrain."]
    ], correct: [0, 1, 2],
    explain: "<p>Domain distance, unlabelled volume, input type and the probe gap decide; LeJEPA's Galaxy10 result is one data point for small, far domains.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "SEER used 1 B images and a 1.3 B-parameter model; DINOv2 used 142 M images. Yet DINOv2's frozen features are far better. Explain why, with evidence.",
    model: `<p><b>Data distribution.</b> SEER's 1 B images were random Instagram posts: long-tailed, dominated by a few concepts. Self-supervised objectives allocate capacity in proportion to what they see, and clustering objectives (SwAV) even split the head concepts over many prototypes while rare concepts share a few. DINOv2's LVD-142M was built by retrieving web images near curated seed datasets, after deduplication, which balances concepts.</p>
<p><b>Evidence.</b> DINOv2's table 2 holds the model fixed: uncurated data gave 83.3% ImageNet linear vs 85.8% for LVD-142M, and 59.4 vs 73.9 on ImageNet-A, 68.0 vs 82.3 on iNaturalist 2018. SEER 10B reached 79.8% linear, about the same as DINO ViT-S/8 on ImageNet (79.2%).</p>
<p><b>Objective and architecture.</b> DINOv2 adds iBOT's patch loss (dense features), KoLeo (retrieval), and trains a 1.1 B ViT-g; distillation then gives strong small models (ViT-L 86.3% vs 84.5% from scratch).</p>
<p><b>Why frozen in particular.</b> A linear probe cannot create distinctions the features lack; fine-tuning can, which is why SEER looked good fine-tuned (84.2%).</p>`,
    must: ["Names the long tail / balance of the data as the main cause", "Explains why frozen probes expose it while fine-tuning hides it", "Gives at least one controlled number (DINOv2 table 2)"],
    nice: ["Mentions how clustering losses split head concepts", "Mentions retrieval curation and dedup against benchmarks"],
    senior: ["Separates data, objective and architecture effects and says which comparisons control which"],
    flags: ["Says 'more data is always better'", "Credits only the ViT architecture"],
    follow: ["How would you check whether your own dataset is long-tailed without labels?", "What are the limits of retrieval-based curation?", "Would SEER's data be fine for a fine-tuning-only use case?"] },
  { id: "gramm", code: "M", label: "Derivation", diff: 3,
    prompt: "Write DINOv3's Gram loss, show what transformations of the features it ignores, derive its gradient, and explain why that makes it a good anchor during long training.",
    model: `<p>\\(\\mathcal{L} = \\|X_SX_S^\\top - X_GX_G^\\top\\|_F^2\\) with \\(X\\in\\mathbb{R}^{P\\times d}\\) ℓ2-normalized patch features of one image; \\(X_G\\) from an early teacher.</p>
<p><b>Invariance.</b> For orthogonal R: \\((XR)(XR)^\\top = XRR^\\top X^\\top = XX^\\top\\). Conversely, equal Gram matrices imply \\(Y = XR\\) for some orthogonal R (same singular values and left singular vectors). So the loss fixes features only up to a global rotation.</p>
<p><b>Gradient.</b> With symmetric \\(E = X_SX_S^\\top - X_GX_G^\\top\\): \\(\\nabla_{X_S}\\mathcal{L} = 4EX_S\\). Patch i moves along \\(\\sum_j E_{ij}x_j\\): away from patches it became too similar to (\\(E_{ij}\\gt 0\\)), towards those it drifted from.</p>
<p><b>Why a good anchor.</b> In long training, patches drift towards global content (cosine with [CLS] rises), making all \\(E_{ij}\\) between unrelated patches positive; the gradient pushes them apart. Because rotations are free, the DINO and iBOT terms can keep improving features: P(P−1)/2 = 32,640 constraints for P = 256 vs 1 M feature values at d = 4,096. Numbers: ADE20k 50.3 → 55.7, ImageNet 88.2 → 88.0.</p>`,
    must: ["Correct loss with normalized patch features and an early teacher", "Shows rotation invariance", "Correct gradient 4EX"],
    nice: ["Converse statement (equal Gram ⇒ orthogonal relation)", "Constraint counting"],
    senior: ["Connects the gradient's sign pattern to the observed drift and to why ImageNet is unaffected"],
    flags: ["Claims it matches features exactly", "Uses the latest teacher as Gram teacher"],
    follow: ["Why is a 1 M-iteration Gram teacher worse?", "Why feed the Gram teacher a 2× resolution image?", "Why do the distilled students not need Gram anchoring?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Your company has 300 M unlabelled images from its own cameras (retail shelves, warehouses, some documents) and wants one backbone for detection, segmentation, retrieval and OCR-adjacent tasks, deployable commercially on edge GPUs. Design the plan.",
    model: `<ol><li><b>Baselines first:</b> frozen DINOv3 ViT-L/16 and ViT-B/16, SigLIP 2 and a C-RADIO model; linear probes and light heads on labelled subsets of each task; record licence terms (DINOv3 License, Apache/CC-BY, NVIDIA Open Model License) with legal.</li>
<li><b>Decide on in-domain pretraining</b> from the probe gaps: documents and shelf text may favour text-rich data (Web-SSL's OCR finding).</li>
<li><b>Data:</b> deduplicate (copy detection), remove near-duplicates of eval sets, embed with a general model, hierarchical k-means with balanced sampling for coverage, plus retrieval around the images that matter (failure cases), and keep a text-rich share.</li>
<li><b>Training:</b> continue DINOv2/v3-style SSL from the general checkpoint rather than from scratch; Gram anchoring if dense quality degrades in long runs; monitor dense probes during training, not only k-NN.</li>
<li><b>Deployment:</b> distil into ViT-S/B or ConvNeXt students with a shared teacher pass; pick resolution per task (tokens and latency on the device); cache [CLS] for retrieval, avoid storing dense features at scale.</li>
<li><b>Evaluation:</b> per-task probes, shifted splits (new stores, lighting), retrieval recall@k, latency and memory on the edge GPU.</li></ol>`,
    must: ["Starts with frozen baselines and probes", "Curation plan with deduplication and balancing", "Distillation for the edge target", "Licence check"],
    nice: ["Text-rich data for OCR", "Continue-pretraining from a general checkpoint", "Monitoring dense probes during training"],
    senior: ["Cost estimates (tokens, storage) and a decision rule for when in-domain pretraining is justified"],
    flags: ["Trains a 7B model from scratch without baselines", "Ignores licence and eval contamination"],
    follow: ["How would you measure whether curation helped without labels?", "What if one camera type is 80% of the data?", "How do you keep the backbone updated as new data arrives?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You train a DINOv2-style ViT-L on your data for three times longer than planned. ImageNet-style k-NN accuracy keeps rising, but your segmentation probe gets worse after a while and similarity maps look noisy. What is happening and what do you do?",
    model: `<p><b>Diagnosis.</b> This matches the dense-feature degradation reported by DINOv3: global objectives keep improving the [CLS] token while patch tokens drift towards global content; dense probes peak early and then fall. Check: cosine between [CLS] and patch tokens rising over checkpoints; high-norm artifact tokens (use registers); per-checkpoint dense probe curve.</p>
<p><b>Fixes.</b> (1) Select checkpoints by a dense probe as well as k-NN. (2) Gram anchoring: add \\(\\|X_SX_S^\\top - X_GX_G^\\top\\|_F^2\\) with an early checkpoint (before the dense peak) as Gram teacher, refreshed periodically; optionally a 2×-resolution Gram teacher. (3) Ensure registers to remove artifact tokens. (4) Keep the iBOT weight and masking; check the schedule (a decayed learning rate is not the cause here).</p>
<p><b>Expected effect.</b> In DINOv3's ablation, ADE20k went 50.3 → 55.7 with ImageNet unchanged within 0.3.</p>`,
    must: ["Recognizes global vs dense trade-off in long training", "Proposes monitoring a dense probe per checkpoint", "Proposes Gram anchoring with an early teacher"],
    nice: ["Mentions registers / artifact tokens", "Mentions [CLS]–patch cosine as a diagnostic"],
    senior: ["Explains why a late Gram teacher would not help"],
    flags: ["Blames overfitting without evidence", "Only lowers the learning rate"],
    follow: ["How early should the Gram teacher be?", "Would a smaller model show the same effect?", "How would you detect this without segmentation labels?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare DINOv3, SigLIP 2 and a C-RADIO model as the backbone for a product that needs depth estimation, semantic segmentation and zero-shot classification by text prompts, for commercial use.",
    model: `<p><b>DINOv3:</b> best frozen dense features in the published tables (7B: 55.9 ADE20k, 0.309 NYU; ViT-L 54.9, 0.352); ImageNet competitive (88.4); no native text interface (a separate text alignment, dino.txt, exists); DINOv3 License allows commercial use with conditions, gated download.</p>
<p><b>SigLIP 2:</b> image–text model: native zero-shot text prompts, top ImageNet (g: 89.1), weaker frozen dense features (g: 42.7 ADE20k, 0.494 NYU); Apache 2.0 code and CC-BY 4.0 weights.</p>
<p><b>C-RADIO:</b> agglomerative student of SigLIP 2, DINOv2/v3 and SAM teachers: one pass gives text-aligned summaries and DINO/SAM-like patches; NVIDIA Open Model License (commercial). The published AM-RADIOv2.5 g scored 53.0 ADE20k and 0.340 NYU in DINOv3's table, but that model is non-commercial; C-RADIO numbers must be checked separately.</p>
<p><b>Choice:</b> for one backbone serving all three needs, C-RADIO is attractive; if dense quality dominates, DINOv3 plus a small text head or a separate SigLIP 2 for zero-shot. Confirm with probes on product data and latency on the target device.</p>`,
    must: ["Separates dense vs global/text strengths with numbers", "Licence for each", "A justified choice"],
    nice: ["Notes the published RADIO numbers are for a non-commercial version", "Mentions two-backbone option"],
    senior: ["Proposes a concrete validation plan (probes, latency, shifted data)"],
    flags: ["Treats numbers from different tables as comparable", "Ignores licence"],
    follow: ["What if latency allows only a ViT-B?", "How would you add text prompts to DINOv3?", "What do you lose by distilling three teachers into one?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m11-l05",
  setup() {
    Cur.init(); Gram.init(); Cost.init(); Bb.init();
    Course.onTheme(() => { Cur.render(); Gram.render(); Cost.render(); Bb.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
