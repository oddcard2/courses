/* Lesson 10.1 · Attention from scratch */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
/* SVG text: the engine's `svg.diag text` rule overrides a fill attribute, so colour goes into an inline style */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
const comma = (n) => Math.round(n).toLocaleString("en-US");
const bytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : b >= 1e3 ? (b / 1e3).toFixed(1) + " KB" : Math.round(b) + " B";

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

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
function softmax(z) { let m = -Infinity; for (const v of z) m = Math.max(m, v); let s = 0; const p = z.map(v => { const e = Math.exp(v - m); s += e; return e; }); return p.map(v => v / s); }
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const pathOf = (pts) => pts.map((q, k) => (k ? "L" : "M") + q[0].toFixed(1) + "," + q[1].toFixed(1)).join("");

/* ================= why divide by sqrt(d) (kept from the old lesson) ================= */
const At = (function () {
  const NK = 16, TRIALS = 400, DS = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
  let scaled = 1, stats = null, dIdx = 6;
  /* spectral norm of the symmetric PSD matrix diag(p) - pp^T by power iteration */
  function jacNorm(p) {
    const n = p.length; let v = p.map((_, i) => (i % 2 ? 1 : -1) * (1 + i / n)), lam = 0;
    for (let it = 0; it < 60; it++) {
      const pv = dot(p, v), w = v.map((x, i) => p[i] * x - p[i] * pv);
      const nw = Math.sqrt(dot(w, w)); if (nw < 1e-300) return 0;
      lam = nw / Math.sqrt(dot(v, v)); v = w.map(x => x / nw);
    }
    return lam;
  }
  function measure(p) { let mx = 0, h = 0; for (const v of p) { mx = Math.max(mx, v); if (v > 0) h -= v * Math.log(v); } return [mx, h / Math.log(p.length), jacNorm(p)]; }
  function prepare() {
    stats = DS.map((d) => { const g = gauss(rngU(500 + d)); const acc = [[0, 0, 0], [0, 0, 0]]; let sd = 0;
      for (let t = 0; t < TRIALS; t++) { const q = Array.from({ length: d }, g), dots = [];
        for (let k = 0; k < NK; k++) { let s = 0; for (let i = 0; i < d; i++) s += q[i] * g(); dots.push(s); sd += s * s; }
        [0, 1].forEach(m => { const z = m ? dots.map(v => v / Math.sqrt(d)) : dots, r = measure(softmax(z)); for (let i = 0; i < 3; i++) acc[m][i] += r[i] / TRIALS; }); }
      return { d, unscaled: acc[0], scaled: acc[1], dotStd: Math.sqrt(sd / (TRIALS * NK)) }; });
  }
  function example(d) { const g = gauss(rngU(77 + d)), q = Array.from({ length: d }, g), dots = []; for (let k = 0; k < NK; k++) { let s = 0; for (let i = 0; i < d; i++) s += q[i] * g(); dots.push(s); } return dots; }
  function render() {
    if (!stats) prepare();
    const d = DS[dIdx]; $("#a1atDOut").textContent = d;
    const S = stats[dIdx], dots = example(d), z = scaled ? dots.map(v => v / Math.sqrt(d)) : dots, p = softmax(z), cur = scaled ? S.scaled : S.unscaled;
    const svg = $("#a1atSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), colS = css("--accent"), colU = css("--hot");
    const X0 = 40, X1 = 300, Y0 = 30, Y1 = 220, bw = (X1 - X0) / NK;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [0, 0.5, 1].forEach(v => txt(svg, { x: X0 - 5, y: Y1 - (Y1 - Y0) * v + 4, "text-anchor": "end", "font-size": 10 }, v.toFixed(1)));
    p.forEach((v, k) => svgEl("rect", { x: X0 + k * bw + 2, y: Y1 - (Y1 - Y0) * v, width: bw - 4, height: (Y1 - Y0) * v, fill: scaled ? colS : colU, opacity: 0.85 }, svg));
    svgEl("line", { x1: X0, x2: X1, y1: Y1 - (Y1 - Y0) / NK, y2: Y1 - (Y1 - Y0) / NK, stroke: mu, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: X0, y: 18, "font-size": 11 }, `one query, ${NK} keys (dashed: uniform 1/${NK})`);
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 16, "text-anchor": "middle", "font-size": 11 }, "key index");
    const CX0 = 380, CX1 = 650, sx = i => CX0 + (CX1 - CX0) * i / (DS.length - 1), sy = v => Y1 - (Y1 - Y0) * v;
    svgEl("rect", { x: CX0, y: Y0, width: CX1 - CX0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: CX0, x2: CX1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: CX0 - 5, y: sy(v) + 4, "text-anchor": "end", "font-size": 10 }, v.toFixed(2)); });
    DS.forEach((dd, i) => { if (i % 2 === 0 || i === DS.length - 1) txt(svg, { x: sx(i), y: Y1 + 14, "text-anchor": "middle", "font-size": 10 }, String(dd)); });
    txt(svg, { x: (CX0 + CX1) / 2, y: Y1 + 30, "text-anchor": "middle", "font-size": 11 }, "key dimension d (log scale)");
    txt(svg, { x: CX0, y: 18, "font-size": 11 }, "mean largest attention weight");
    [[0, colU, "q·k"], [1, colS, "q·k / √d"]].forEach(([m, col, lab]) => {
      const pts = stats.map((s, i) => [sx(i), sy((m ? s.scaled : s.unscaled)[0])]);
      svgEl("path", { d: pathOf(pts), fill: "none", stroke: col, "stroke-width": m === scaled ? 2.6 : 1.4, opacity: m === scaled ? 1 : 0.6 }, svg);
      txt(svg, { x: CX0 + 8, y: Y0 + 16 + 15 * m, "font-size": 10, fill: col, "font-weight": m === scaled ? 700 : 400 }, lab); });
    svgEl("circle", { cx: sx(dIdx), cy: sy(cur[0]), r: 5, fill: scaled ? colS : colU }, svg);
    $("#a1atRes").innerHTML = resCells([
      ["Std of q·k", S.dotStd.toFixed(2), `≈ √d = ${Math.sqrt(d).toFixed(2)}; after scaling ≈ 1`],
      ["Mean largest weight", cur[0].toFixed(3), `uniform would be ${(1 / NK).toFixed(3)}`],
      ["Mean entropy", (100 * cur[1]).toFixed(0) + "%", "of the maximum, ln 16"],
      ["Softmax Jacobian ‖J‖₂", cur[2].toFixed(3), "mean; scales the gradient reaching the scores"]
    ]);
    return { S, cur };
  }
  function init() { segInit("a1atS", scaled, v => { scaled = v; render(); }); $("#a1atD").addEventListener("input", () => { dIdx = +$("#a1atD").value; render(); }); render(); }
  return { init, render, stats: () => { if (!stats) prepare(); return stats; } };
})();

/* ================= heads and masks (new panel of the scaled dot-product widget) ================= */
const Hm = (function () {
  const N = 8, D = 16, PADS_R = [6, 7], PADS_L = [0, 1];
  let H = 1, mode = 0, bug = 0, W = null;
  function prepare() {
    const g = gauss(rngU(2024)), X = [];
    for (let i = 0; i < N; i++) X.push(Array.from({ length: D }, g));
    const mat = (sc) => Array.from({ length: D }, () => Array.from({ length: D }, () => g() * sc / Math.sqrt(D)));
    W = { X, Wq: mat(1.6), Wk: mat(1.6), Wv: mat(1), Wo: mat(1) };
  }
  const proj = (x, M) => M.map(row => dot(row, x));   /* M is D x D (rows = output dims) */
  function rank(A, tol) {   /* numeric rank by Gaussian elimination with partial pivoting */
    const M = A.map(r => r.slice()), n = M.length, m = M[0].length; let r = 0;
    for (let c = 0; c < m && r < n; c++) {
      let piv = r; for (let i = r + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[piv][c])) piv = i;
      if (Math.abs(M[piv][c]) < tol) continue;
      [M[r], M[piv]] = [M[piv], M[r]];
      for (let i = r + 1; i < n; i++) { const f = M[i][c] / M[r][c]; for (let j = c; j < m; j++) M[i][j] -= f * M[r][j]; }
      r++;
    }
    return r;
  }
  /* allowed[i][j]: may query i use key j under this mask mode */
  function allowedOf(md) {
    return Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => {
      if (md === 1) return !PADS_R.includes(j);
      if (md === 2) return j <= i;
      if (md === 3) return j <= i && !PADS_L.includes(j);
      return true;
    }));
  }
  const padsOf = (md) => md === 3 ? PADS_L : PADS_R;
  function compute(h, md, isBug) {
    if (!W) prepare();
    const pads = padsOf(md);
    /* "None" keeps the padding (zero vectors in the last two slots) but does not mask it; "Causal" has no padding */
    const Xp = W.X.map((x, i) => pads.includes(i) ? new Array(D).fill(0) : x);
    const Xu = (md === 2) ? W.X : Xp;
    const Q = Xu.map(x => proj(x, W.Wq)), K = Xu.map(x => proj(x, W.Wk)), V = Xu.map(x => proj(x, W.Wv));
    const dk = D / h, allowed = allowedOf(md), heads = [];
    for (let t = 0; t < h; t++) {
      const sl = (v) => v.slice(t * dk, (t + 1) * dk);
      const A = [];
      for (let i = 0; i < N; i++) {
        const s = []; for (let j = 0; j < N; j++) s.push(dot(sl(Q[i]), sl(K[j])) / Math.sqrt(dk));
        let row;
        if (isBug) { row = softmax(s).map((p, j) => allowed[i][j] ? p : 0); }
        else {
          const z = s.map((v, j) => allowed[i][j] ? v : -Infinity);
          let m = -Infinity; for (const v of z) m = Math.max(m, v);
          const e = z.map(v => Math.exp(v - m)); const sum = e.reduce((a, b) => a + b, 0);
          row = e.map(v => v / sum);   /* all -inf: (-inf) - (-inf) = NaN, as in a real kernel */
        }
        A.push(row);
      }
      const Ht = A.map(row => { const o = new Array(dk).fill(0); row.forEach((a, j) => { const v = sl(V[j]); for (let c = 0; c < dk; c++) o[c] += a * v[c]; }); return o; });
      /* rank of this head's W_Q^(t) W_K^(t)T  (D x D) */
      const M = Array.from({ length: D }, (_, r) => Array.from({ length: D }, (_, c) => { let s = 0; for (let k = t * dk; k < (t + 1) * dk; k++) s += W.Wq[k][r] * W.Wk[k][c]; return s; }));
      heads.push({ A, Ht, rank: rank(M, 1e-9) });
    }
    const out = Array.from({ length: N }, (_, i) => { const cat = [].concat(...heads.map(hd => hd.Ht[i])); return proj(cat, W.Wo); });
    return { heads, out, allowed, pads };
  }
  function render() {
    const R = compute(H, mode, bug), Rok = compute(H, mode, 0);
    const svg = $("#a1hmSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent"), bad = css("--bad");
    let defs = svgEl("defs", {}, svg), pat = svgEl("pattern", { id: "a1hmHatch", width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    svgEl("line", { x1: 0, y1: 0, x2: 0, y2: 5, stroke: mu, "stroke-width": 1.4 }, pat);
    const cell = H === 1 ? 24 : H === 2 ? 22 : 16, gap = H === 4 ? 26 : 50, gw = cell * N, totalW = H * gw + (H - 1) * gap, x0 = (680 - totalW) / 2, y0 = 34;
    R.heads.forEach((hd, t) => {
      const gx = x0 + t * (gw + gap);
      txt(svg, { x: gx + gw / 2, y: 16, "text-anchor": "middle", "font-size": 12, fill: ink, "font-weight": 600 }, H === 1 ? "one head, d_k = 16" : `head ${t + 1}, d_k = ${D / H}`);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const a = hd.A[i][j], x = gx + j * cell, y = y0 + i * cell;
        svgEl("rect", { x, y, width: cell, height: cell, fill: css("--surface"), stroke: line, "stroke-width": 0.5 }, svg);
        if (!R.allowed[i][j]) svgEl("rect", { x, y, width: cell, height: cell, fill: "url(#a1hmHatch)" }, svg);
        if (Number.isNaN(a)) svgEl("rect", { x: x + 1, y: y + 1, width: cell - 2, height: cell - 2, fill: bad, "fill-opacity": 0.75 }, svg);
        else if (a > 0) svgEl("rect", { x: x + 1, y: y + 1, width: cell - 2, height: cell - 2, fill: acc, "fill-opacity": Math.min(1, 0.08 + 0.92 * Math.sqrt(a)) }, svg);
        if (H === 1) txt(svg, { x: x + cell / 2, y: y + cell / 2 + 3.5, "text-anchor": "middle", "font-size": 8.5, fill: Number.isNaN(a) ? ink : a > 0.3 ? css("--accent-ink") : ink }, Number.isNaN(a) ? "NaN" : a < 0.005 && R.allowed[i][j] ? "0" : (!R.allowed[i][j] && !bug) ? "" : a.toFixed(2).replace(/^0/, ""));
      }
      for (let k = 0; k < N; k++) {
        const isPad = (mode === 3 ? PADS_L : PADS_R).includes(k) && mode !== 2;
        txt(svg, { x: gx + k * cell + cell / 2, y: y0 + gw + 12, "text-anchor": "middle", "font-size": 9, fill: isPad ? css("--hot") : mu }, isPad ? "p" : String(k));
        if (t === 0) txt(svg, { x: gx - 5, y: y0 + k * cell + cell / 2 + 3, "text-anchor": "end", "font-size": 9, fill: isPad ? css("--hot") : mu }, isPad ? "p" : String(k));
      }
      txt(svg, { x: gx + gw / 2, y: y0 + gw + 26, "text-anchor": "middle", "font-size": 10 }, "keys →");
    });
    txt(svg, { x: x0 - 18, y: y0 - 6, "text-anchor": "end", "font-size": 10 }, "queries ↓");
    /* statistics over real queries */
    const pads = mode === 3 ? PADS_L : PADS_R, real = [...Array(N).keys()].filter(i => mode === 2 || !pads.includes(i));
    let padW = 0, nq = 0, sMin = Infinity, sMax = -Infinity, nan = 0, futW = 0;
    R.heads.forEach(hd => real.forEach(i => { const row = hd.A[i]; if (row.some(Number.isNaN)) return; nq++; pads.forEach(j => padW += row[j]); for (let j = i + 1; j < N; j++) futW += row[j]; const s = row.reduce((a, b) => a + b, 0); sMin = Math.min(sMin, s); sMax = Math.max(sMax, s); }));
    R.heads.forEach(hd => hd.A.forEach(row => { if (row.some(Number.isNaN)) nan++; }));
    let err = 0, scale = 0;
    real.forEach(i => { for (let c = 0; c < D; c++) { const a = R.out[i][c], b = Rok.out[i][c]; if (isFinite(a) && isFinite(b)) { err = Math.max(err, Math.abs(a - b)); scale = Math.max(scale, Math.abs(b)); } } });
    const ranks = R.heads.map(hd => hd.rank).join(", ");
    const padLabel = mode === 2 ? ["Weight on future keys", (futW / nq).toFixed(3), "mean per real query row"] : ["Weight on padding keys", (padW / nq).toFixed(3), "mean per real query row (" + (mode === 0 || mode === 1 ? "last two" : "first two") + " tokens are padding)"];
    $("#a1hmRes").innerHTML = resCells([
      padLabel,
      ["Row sums (real queries)", nq ? (Math.abs(sMax - sMin) < 5e-4 ? sMin.toFixed(3) : sMin.toFixed(3) + "–" + sMax.toFixed(3)) : "–", bug ? "should be 1" : "every row is a convex combination"],
      ["NaN rows", String(nan), nan ? "fully masked: −∞ − (−∞) = NaN" : "no fully masked row"],
      ["Output error", bug ? (err / (scale || 1)).toFixed(2) : "0", bug ? "max difference from correct masking, relative to the largest output" : "reference"],
      ["Rank of W_Q W_Kᵀ", ranks, `per head; at most d/h = ${D / H}`]
    ]);
    return { padW: padW / nq, sMin, sMax, nan, err: err / (scale || 1), ranks };
  }
  function init() {
    segInit("a1hmH", H, v => { H = v; render(); });
    segInit("a1hmM", mode, v => { mode = v; render(); });
    segInit("a1hmA", bug, v => { bug = v; render(); });
    render();
  }
  return { init, render, set: (h, m, b) => { H = h; mode = m; bug = b; return render(); } };
})();

/* ================= sinusoidal encodings, RoPE and permutation equivariance (kept, extended) ================= */
const Pe = (function () {
  const L = 64, T = 8;
  let dm = 64, usePE = 1, panel = 0, content = {};
  const freq = (i, d) => 1 / Math.pow(10000, 2 * i / d);
  function pe(pos, d) { const v = new Float64Array(d); for (let i = 0; i < d / 2; i++) { const w = freq(i, d); v[2 * i] = Math.sin(pos * w); v[2 * i + 1] = Math.cos(pos * w); } return v; }
  function rot(x, pos) { const d = x.length, v = new Float64Array(d); for (let i = 0; i < d / 2; i++) { const a = pos * freq(i, d), c = Math.cos(a), s = Math.sin(a); v[2 * i] = c * x[2 * i] - s * x[2 * i + 1]; v[2 * i + 1] = s * x[2 * i] + c * x[2 * i + 1]; } return v; }
  function contentOf(d) { if (!content[d]) { const g = gauss(rngU(900 + d)); content[d] = { x: Float64Array.from({ length: d }, g), y: Float64Array.from({ length: d }, g) }; } return content[d]; }
  function score(p, q, d) {
    if (panel === 0) return dot(pe(p, d), pe(q, d));
    const { x, y } = contentOf(d);
    if (panel === 1) { const a = pe(p, d), b = pe(q, d); return dot(x.map((v, i) => v + a[i]), y.map((v, i) => v + b[i])); }
    return dot(rot(x, p), rot(y, q));
  }
  function attention(X, Wq, Wk, Wv) {
    const d = X[0].length, proj = (x, W) => W.map(row => dot(row, x));
    const Q = X.map(x => proj(x, Wq)), K = X.map(x => proj(x, Wk)), V = X.map(x => proj(x, Wv));
    return Q.map(q => { const p = softmax(K.map(k => dot(q, k) / Math.sqrt(d))); const o = new Float64Array(d); p.forEach((w, j) => { for (let i = 0; i < d; i++) o[i] += w * V[j][i]; }); return o; });
  }
  function permTest(d, withPE) {
    const g = gauss(rngU(31 + d)), X = Array.from({ length: T }, () => Array.from({ length: d }, () => g() * 0.5));
    const W = () => Array.from({ length: d }, () => Array.from({ length: d }, () => g() / Math.sqrt(d)));
    const Wq = W(), Wk = W(), Wv = W(), perm = [3, 0, 6, 1, 7, 2, 5, 4];
    const add = (rows) => rows.map((x, i) => { const e = pe(i, d); return withPE ? x.map((v, k) => v + e[k]) : x; });
    const A = attention(add(X), Wq, Wk, Wv), B = attention(add(perm.map(i => X[i])), Wq, Wk, Wv);
    let mx = 0, scale = 0; perm.forEach((src, i) => { for (let k = 0; k < d; k++) { mx = Math.max(mx, Math.abs(B[i][k] - A[src][k])); scale = Math.max(scale, Math.abs(A[src][k])); } });
    return { mx, scale };
  }
  let img = null, imgKey = "";
  function matrixImage(d) {
    const key = d + "|" + css("--accent") + css("--hot") + css("--surface");
    if (img && imgKey === key) return img;
    const pos = rgbOf("--accent"), neg = rgbOf("--hot"), bg = rgbOf("--surface");
    const cv = document.createElement("canvas"); cv.width = d; cv.height = L;
    const ctx = cv.getContext("2d"), im = ctx.createImageData(d, L);
    for (let r = 0; r < L; r++) { const v = pe(r, d); for (let c = 0; c < d; c++) { const t = Math.min(1, Math.abs(v[c])), col = v[c] >= 0 ? pos : neg, i = 4 * (r * d + c); for (let k = 0; k < 3; k++) im.data[i + k] = Math.round(bg[k] + (col[k] - bg[k]) * t); im.data[i + 3] = 255; } }
    ctx.putImageData(im, 0, 0); img = cv.toDataURL(); imgKey = key; return img;
  }
  function render() {
    const p = +$("#a1peP").value; $("#a1pePOut").textContent = p;
    const svg = $("#a1peSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent");
    const H = L * 3, X0 = 30, Y0 = 30;
    svgEl("image", { x: X0, y: Y0, width: 256, height: H, href: matrixImage(dm), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: X0, y: Y0, width: 256, height: H, fill: "none", stroke: line }, svg);
    svgEl("rect", { x: X0 - 2, y: Y0 + 3 * p - 1, width: 260, height: 5, fill: "none", stroke: ink, "stroke-width": 1.5 }, svg);
    txt(svg, { x: X0, y: 20, "font-size": 11 }, `PE matrix: 64 positions × ${dm} dimensions`);
    txt(svg, { x: X0 - 4, y: Y0 + 8, "text-anchor": "end", "font-size": 10 }, "0");
    txt(svg, { x: X0 - 4, y: Y0 + H, "text-anchor": "end", "font-size": 10 }, "63");
    txt(svg, { x: X0 + 128, y: Y0 + H + 14, "text-anchor": "middle", "font-size": 10 }, "dimension (fast → slow frequencies)");
    /* score against offset k, from p (solid, partners 0..63) and from 0 (dashed, partners -63..63) */
    const solid = [], dashed = [];
    for (let q = 0; q < L; q++) solid.push([q - p, score(p, q, dm)]);
    for (let k = -63; k <= 63; k++) dashed.push([k, score(0, k, dm)]);
    let lo = Infinity, hi = -Infinity; solid.concat(dashed).forEach(v => { lo = Math.min(lo, v[1]); hi = Math.max(hi, v[1]); });
    const padv = 0.08 * (hi - lo || 1); lo -= padv; hi += padv;
    const CX0 = 340, CX1 = 660, CY0 = 30, CY1 = 222, sx = k => CX0 + (CX1 - CX0) * (k + 63) / 126, sy = v => CY1 - (CY1 - CY0) * (v - lo) / (hi - lo);
    svgEl("rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CY1 - CY0, fill: "none", stroke: line }, svg);
    if (lo < 0 && hi > 0) svgEl("line", { x1: CX0, x2: CX1, y1: sy(0), y2: sy(0), stroke: line }, svg);
    [-60, -30, 0, 30, 60].forEach(k => txt(svg, { x: sx(k), y: CY1 + 14, "text-anchor": "middle", "font-size": 10 }, String(k)));
    [lo + padv, hi - padv].forEach(v => txt(svg, { x: CX0 - 4, y: sy(v) + 4, "text-anchor": "end", "font-size": 9 }, v.toFixed(1)));
    txt(svg, { x: (CX0 + CX1) / 2, y: CY1 + 30, "text-anchor": "middle", "font-size": 11 }, "offset k (partner position − reference)");
    txt(svg, { x: CX0, y: 20, "font-size": 11 }, ["PE(p) · PE(p + k)", "(x + PE(p)) · (y + PE(p + k))", "(R_p x) · (R_(p+k) y)"][panel]);
    svgEl("path", { d: pathOf(dashed.map(v => [sx(v[0]), sy(v[1])])), fill: "none", stroke: mu, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    svgEl("path", { d: pathOf(solid.map(v => [sx(v[0]), sy(v[1])])), fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    txt(svg, { x: CX1 - 6, y: CY0 + 14, "text-anchor": "end", "font-size": 10, fill: acc }, `solid: reference p = ${p}`);
    txt(svg, { x: CX1 - 6, y: CY0 + 28, "text-anchor": "end", "font-size": 10 }, "dashed: reference 0");
    let maxDev = 0; solid.forEach(([k, v]) => { const w = score(0, k, dm); maxDev = Math.max(maxDev, Math.abs(v - w)); });
    const pt = permTest(dm, usePE);
    const base = pe(p, dm); let nn = -1, nv = -Infinity; for (let q = 0; q < L; q++) if (q !== p) { const v = dot(base, pe(q, dm)); if (v > nv) { nv = v; nn = q; } }
    const cells = panel === 0
      ? [["PE(p) · PE(p)", dot(base, base).toFixed(1), `= d/2 = ${dm / 2} for every p`], ["Most similar other position", String(nn), `similarity ${nv.toFixed(1)}`]]
      : [["Score at k = 0", score(p, p, dm).toFixed(2), panel === 1 ? "changes with p" : "same for every p"], ["Content norms", Math.sqrt(dot(contentOf(dm).x, contentOf(dm).x)).toFixed(1) + ", " + Math.sqrt(dot(contentOf(dm).y, contentOf(dm).y)).toFixed(1), "fixed random x and y"]];
    cells.push(["Dependence on p", maxDev < 1e-9 ? maxDev.toExponential(1) : maxDev.toFixed(2), "largest gap between the two curves"]);
    cells.push(["Permutation test", pt.mx < 1e-9 ? "equivariant" : "order matters", `max |Attn(PX) − P·Attn(X)| = ${pt.mx.toExponential(1)} (outputs up to ${pt.scale.toFixed(2)})`]);
    $("#a1peRes").innerHTML = resCells(cells);
    return { maxDev, pt, nn };
  }
  function init() {
    segInit("a1peD", dm, v => { dm = v; render(); }); segInit("a1peU", usePE, v => { usePE = v; render(); }); segInit("a1peR", panel, v => { panel = v; render(); });
    $("#a1peP").addEventListener("input", render); render();
  }
  return { init, render, set: (d, p, pan, u) => { dm = d; panel = pan; usePE = u; $("#a1peP").value = p; return render(); } };
})();

/* ================= position-encoding lab: core (identical to the Node prototype used for the measured ranges) ================= */
const PL = (function () {
  const CFG = { V: 6, D: 16, LT: 12, LMAX: 48, BS: 16, STEPS: 300, LR: 0.01, BASE: 10000, NTEST: 100, TESTL: [12, 24, 48] };
  const KINDS = ["none", "learned", "sine", "rope"];
  function makeSeq(u, L) { const x = new Int32Array(L); for (let i = 0; i < L; i++) x[i] = Math.floor(u() * CFG.V); return x; }
  function sinePE(L, D) { const P = new Float64Array(L * D); for (let p = 0; p < L; p++) for (let i = 0; i < D / 2; i++) { const w = Math.pow(CFG.BASE, -2 * i / D); P[p * D + 2 * i] = Math.sin(p * w); P[p * D + 2 * i + 1] = Math.cos(p * w); } return P; }
  const FREQ = (() => { const f = []; for (let i = 0; i < CFG.D / 2; i++) f.push(Math.pow(CFG.BASE, -2 * i / CFG.D)); return f; })();
  /* rotate pairs (2i, 2i+1) of vector a (offset o) by angle pos*FREQ[i]; sign -1 = inverse */
  function rot(a, o, pos, sign) { for (let i = 0; i < CFG.D / 2; i++) { const t = sign * pos * FREQ[i], c = Math.cos(t), s = Math.sin(t), x = a[o + 2 * i], y = a[o + 2 * i + 1]; a[o + 2 * i] = c * x - s * y; a[o + 2 * i + 1] = s * x + c * y; } }
  function makeNet(kind, seed) {
    const { V, D, LMAX } = CFG, g = gauss(rngU(seed)), m = (n, k) => Float64Array.from({ length: n }, () => g() * k);
    const net = { kind, E: m(V * D, 1), Wq: m(D * D, 1 / Math.sqrt(D)), bq: new Float64Array(D), Wk: m(D * D, 1 / Math.sqrt(D)), bk: new Float64Array(D),
      Wv: m(D * D, 1 / Math.sqrt(D)), bv: new Float64Array(D), Wo: m(V * D, 1 / Math.sqrt(D)), bo: new Float64Array(V) };
    if (kind === "learned") net.P = m(LMAX * D, 0.02);
    net.keys = Object.keys(net).filter(k => net[k] instanceof Float64Array);
    net.nParams = net.keys.reduce((t, k) => t + net[k].length, 0);
    net.m = net.keys.map(k => new Float64Array(net[k].length)); net.v = net.keys.map(k => new Float64Array(net[k].length)); net.t = 0;
    return net;
  }
  const SINE = sinePE(CFG.LMAX, CFG.D);
  function fwd(net, x) {
    const L = x.length, D = CFG.D, V = CFG.V, sc = 1 / Math.sqrt(D);
    const h = new Float64Array(L * D), q = new Float64Array(L * D), k = new Float64Array(L * D), v = new Float64Array(L * D);
    for (let i = 0; i < L; i++) for (let c = 0; c < D; c++) {
      let val = net.E[x[i] * D + c];
      if (net.kind === "learned") val += net.P[i * D + c]; else if (net.kind === "sine") val += SINE[i * D + c];
      h[i * D + c] = val;
    }
    for (let i = 0; i < L; i++) for (let r = 0; r < D; r++) {
      let sq = net.bq[r], sk = net.bk[r], sv = net.bv[r];
      for (let c = 0; c < D; c++) { const hv = h[i * D + c]; sq += net.Wq[r * D + c] * hv; sk += net.Wk[r * D + c] * hv; sv += net.Wv[r * D + c] * hv; }
      q[i * D + r] = sq; k[i * D + r] = sk; v[i * D + r] = sv;
    }
    if (net.kind === "rope") for (let i = 0; i < L; i++) { rot(q, i * D, i, 1); rot(k, i * D, i, 1); }
    const A = new Float64Array(L * L), o = new Float64Array(L * D), z = new Float64Array(L * V);
    for (let i = 0; i < L; i++) {
      let mx = -Infinity;
      for (let j = 0; j < L; j++) { let s = 0; for (let c = 0; c < D; c++) s += q[i * D + c] * k[j * D + c]; s *= sc; A[i * L + j] = s; if (s > mx) mx = s; }
      let sum = 0; for (let j = 0; j < L; j++) { const e = Math.exp(A[i * L + j] - mx); A[i * L + j] = e; sum += e; }
      for (let j = 0; j < L; j++) { const a = A[i * L + j] / sum; A[i * L + j] = a; for (let c = 0; c < D; c++) o[i * D + c] += a * v[j * D + c]; }
      for (let r = 0; r < V; r++) { let s = net.bo[r]; for (let c = 0; c < D; c++) s += net.Wo[r * D + c] * o[i * D + c]; z[i * V + r] = s; }
    }
    return { L, h, q, k, v, A, o, z };
  }
  function grads(net, batch) {
    const D = CFG.D, V = CFG.V, sc = 1 / Math.sqrt(D), G = {};
    net.keys.forEach(kk => G[kk] = new Float64Array(net[kk].length));
    let n = 0; for (const x of batch) n += x.length - 1;
    let loss = 0;
    for (const x of batch) {
      const f = fwd(net, x), L = f.L;
      const dO = new Float64Array(L * D);
      for (let i = 1; i < L; i++) {
        let mx = -Infinity; for (let r = 0; r < V; r++) mx = Math.max(mx, f.z[i * V + r]);
        let s = 0; const p = new Float64Array(V); for (let r = 0; r < V; r++) { p[r] = Math.exp(f.z[i * V + r] - mx); s += p[r]; }
        loss -= Math.log(p[x[i - 1]] / s) / n;
        for (let r = 0; r < V; r++) {
          const dz = (p[r] / s - (r === x[i - 1] ? 1 : 0)) / n;
          G.bo[r] += dz;
          for (let c = 0; c < D; c++) { G.Wo[r * D + c] += dz * f.o[i * D + c]; dO[i * D + c] += dz * net.Wo[r * D + c]; }
        }
      }
      const dq = new Float64Array(L * D), dk = new Float64Array(L * D), dv = new Float64Array(L * D), da = new Float64Array(L);
      for (let i = 1; i < L; i++) {
        let dot = 0;
        for (let j = 0; j < L; j++) { let s = 0; for (let c = 0; c < D; c++) s += dO[i * D + c] * f.v[j * D + c]; da[j] = s; dot += f.A[i * L + j] * s; }
        for (let j = 0; j < L; j++) {
          const a = f.A[i * L + j], ds = a * (da[j] - dot) * sc;
          for (let c = 0; c < D; c++) { dv[j * D + c] += a * dO[i * D + c]; dq[i * D + c] += ds * f.k[j * D + c]; dk[j * D + c] += ds * f.q[i * D + c]; }
        }
      }
      if (net.kind === "rope") for (let i = 0; i < L; i++) { rot(dq, i * D, i, -1); rot(dk, i * D, i, -1); }
      for (let i = 0; i < L; i++) {
        const dh = new Float64Array(D);
        for (let r = 0; r < D; r++) {
          const gq = dq[i * D + r], gk = dk[i * D + r], gv = dv[i * D + r];
          G.bq[r] += gq; G.bk[r] += gk; G.bv[r] += gv;
          for (let c = 0; c < D; c++) { const hv = f.h[i * D + c]; G.Wq[r * D + c] += gq * hv; G.Wk[r * D + c] += gk * hv; G.Wv[r * D + c] += gv * hv; dh[c] += gq * net.Wq[r * D + c] + gk * net.Wk[r * D + c] + gv * net.Wv[r * D + c]; }
        }
        for (let c = 0; c < D; c++) { G.E[x[i] * D + c] += dh[c]; if (net.kind === "learned") G.P[i * D + c] += dh[c]; }
      }
    }
    return { G, loss };
  }
  function step(net, batch) {
    const { G, loss } = grads(net, batch);
    net.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
    net.keys.forEach((kk, ix) => { const w = net[kk], g = G[kk], m = net.m[ix], v = net.v[ix]; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= CFG.LR * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
    return loss;
  }
  /* accuracy over positions 1..L-1; also split into positions < LT and >= LT */
  function evalNet(net, seqs) {
    let ok = 0, n = 0, okN = 0, nN = 0;
    for (const x of seqs) { const f = fwd(net, x); for (let i = 1; i < x.length; i++) { let b = 0; for (let r = 1; r < CFG.V; r++) if (f.z[i * CFG.V + r] > f.z[i * CFG.V + b]) b = r; const c = b === x[i - 1] ? 1 : 0; ok += c; n++; if (i >= CFG.LT) { okN += c; nN++; } } }
    return { acc: ok / n, accNew: nN ? okN / nN : NaN };
  }
  function makeTests(seed) { const u = rngU(seed * 31 + 7); return CFG.TESTL.map(L => { const s = []; for (let i = 0; i < CFG.NTEST; i++) s.push(makeSeq(u, L)); return s; }); }
  return { CFG, KINDS, makeSeq, makeNet, fwd, grads, step, evalNet, makeTests, rngU, FREQ };
})();

/* ================= position-encoding lab: training in the browser ================= */
const Lab = (function () {
  const NAMES = ["No encoding", "Learned absolute", "Sinusoidal", "RoPE"], COLS = ["--muted", "--hot", "--good", "--accent"];
  const EVERY = 5;
  let seed = 1, nets = [], tests = null, u = null, s = 0, raf = 0, running = false, losses = [], ev = null, prof = null, show = 3;
  function reset() {
    stop();
    tests = PL.makeTests(seed);
    nets = PL.KINDS.map((k, ki) => PL.makeNet(k, seed * 101 + ki * 7 + 1));
    u = PL.rngU(seed * 17 + 3);
    s = 0; losses = nets.map(() => []); ev = null; prof = null;
    render();
  }
  function evaluate() {
    const L = 48, LT = PL.CFG.LT;
    ev = nets.map(n => tests.map(t => PL.evalNet(n, t)));
    prof = nets.map(n => {
      const W = new Float64Array(2 * L - 1), C = new Float64Array(2 * L - 1); let errs = 0, far = 0;
      for (const x of tests[2]) {
        const f = PL.fwd(n, x);
        for (let i = 1; i < L; i++) {
          let jm = 0; for (let j = 0; j < L; j++) { W[j - i + L - 1] += f.A[i * L + j]; C[j - i + L - 1]++; if (f.A[i * L + j] > f.A[i * L + jm]) jm = j; }
          let b = 0; for (let r = 1; r < PL.CFG.V; r++) if (f.z[i * PL.CFG.V + r] > f.z[i * PL.CFG.V + b]) b = r;
          if (b !== x[i - 1]) { errs++; if (Math.abs(jm - i) >= LT) far++; }
        }
      }
      return { mean: Array.from(W).map((w, k) => C[k] ? w / C[k] : 0), farShare: errs ? far / errs : NaN };
    });
  }
  function frame() {
    const t0 = performance.now();
    while (s < PL.CFG.STEPS && performance.now() - t0 < 14) {
      const batch = []; for (let b = 0; b < PL.CFG.BS; b++) batch.push(PL.makeSeq(u, PL.CFG.LT));
      nets.forEach((n, i) => { const l = PL.step(n, batch); if (s % EVERY === 0 || s === PL.CFG.STEPS - 1) losses[i].push([s + 1, l]); });
      s++;
    }
    if (s >= PL.CFG.STEPS) { evaluate(); running = false; raf = 0; $("#a1labRun").textContent = "Train again"; }
    render();
    if (s < PL.CFG.STEPS) raf = requestAnimationFrame(frame);
  }
  function run() { if (s >= PL.CFG.STEPS) reset(); running = true; $("#a1labRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#a1labRun"); if (b) b.textContent = "Train"; }
  /* run to the end synchronously (used by the checks) */
  function runSync() { reset(); while (s < PL.CFG.STEPS) { const batch = []; for (let b = 0; b < PL.CFG.BS; b++) batch.push(PL.makeSeq(u, PL.CFG.LT)); nets.forEach((n, i) => { const l = PL.step(n, batch); if (s % EVERY === 0 || s === PL.CFG.STEPS - 1) losses[i].push([s + 1, l]); }); s++; } evaluate(); render(); return { ev, prof }; }

  function render() {
    const line = css("--line"), mu = css("--muted"), cols = COLS.map(c => css(c));
    /* loss chart */
    let svg = $("#a1labLoss"); svg.innerHTML = "";
    const x0 = 40, x1 = 345, y0 = 26, y1 = 186, hi = 2;
    const X = v => x0 + v / PL.CFG.STEPS * (x1 - x0), Y = v => y1 - Math.min(hi, Math.max(0, v)) / hi * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "training loss (length 12)");
    [0, 0.5, 1, 1.5, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(1)); });
    [0, 100, 200, 300].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "step");
    losses.forEach((ls, i) => { if (ls.length > 1) svgEl("path", { d: pathOf(ls.map(p => [X(p[0]), Y(p[1])])), fill: "none", stroke: cols[i], "stroke-width": 2, "stroke-linejoin": "round" }, svg); });
    if (!s) txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n" }, "press Train");
    /* accuracy chart */
    svg = $("#a1labAcc"); svg.innerHTML = "";
    const ay = v => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "test accuracy by sequence length");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: ay(v), x2: x1, y2: ay(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: ay(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    const gw = (x1 - x0) / 3;
    PL.CFG.TESTL.forEach((L, g) => {
      txt(svg, { x: x0 + g * gw + gw / 2, y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, (g ? "" : "train ") + "L = " + L);
      if (ev) ev.forEach((e, i) => { const a = e[g].acc, bx = x0 + g * gw + 8 + i * (gw - 16) / 4; svgEl("rect", { x: bx + 1, y: ay(a), width: (gw - 16) / 4 - 2, height: y1 - ay(a), fill: cols[i] }, svg); });
    });
    svgEl("line", { x1: x0, y1: ay(1 / 6), x2: x1, y2: ay(1 / 6), stroke: css("--ink"), "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: ay(1 / 6) - 4, "text-anchor": "end", class: "rs-n" }, "chance 1/6");
    if (!ev) txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n" }, s ? "evaluated after training" : "press Train");
    /* attention profile */
    svg = $("#a1labProf"); svg.innerHTML = "";
    const L = 48, px0 = 50, px1 = 668, py0 = 28, py1 = 182;
    const PX = k => px0 + (k + L - 1) / (2 * L - 2) * (px1 - px0);
    svgEl("rect", { x: PX(-11.5), y: py0, width: PX(11.5) - PX(-11.5), height: py1 - py0, fill: css("--sunk") }, svg);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, `${NAMES[show]}: mean attention weight by key offset, length-48 test sequences`);
    const pm = prof ? prof[show].mean : null, top = pm ? Math.max(0.05, ...pm) : 1;
    const PY = v => py1 - v / top * (py1 - py0);
    [-40, -20, -11, 0, 11, 20, 40].forEach(k => txt(svg, { x: PX(k), y: py1 + 14, "text-anchor": "middle", class: "rs-n" }, (k > 0 ? "+" : "") + k));
    txt(svg, { x: px1, y: py1 + 28, "text-anchor": "end", class: "rs-n" }, "key offset (key position − query position); shaded: offsets seen in training");
    svgEl("line", { x1: px0, y1: py1, x2: px1, y2: py1, stroke: line }, svg);
    if (pm) {
      [0, top / 2, top].forEach(v => txt(svg, { x: px0 - 5, y: PY(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(2)));
      const bw = (px1 - px0) / (2 * L - 1);
      pm.forEach((v, k) => svgEl("rect", { x: PX(k - L + 1) - bw / 2 + 0.5, y: PY(v), width: Math.max(1, bw - 1), height: py1 - PY(v), fill: cols[show] }, svg));
    } else txt(svg, { x: (px0 + px1) / 2, y: (py0 + py1) / 2, "text-anchor": "middle", class: "rs-n" }, "shown after training");
    $("#a1labLeg").innerHTML = NAMES.map((n, i) => `<span class="rs-key"><i style="border-top:8px solid ${cols[i]};width:12px"></i>${n} (${nets[i] ? nets[i].nParams : "–"} params)</span>`).join("");
    const rows = NAMES.map((n, i) => {
      if (!ev) return [n, "–", s ? `step ${s} of ${PL.CFG.STEPS}` : "not trained yet"];
      const e = ev[i];
      return [n, `${pct(e[0].acc)} · ${pct(e[1].acc)} · ${pct(e[2].acc)}`, `L = 12 · 24 · 48; new positions only: ${pct(e[1].accNew)} · ${pct(e[2].accNew)}`];
    });
    if (prof) rows.push(["Errors from far offsets", pct(prof[show].farShare), `${NAMES[show]}, length 48: errors whose strongest key is ≥ 12 away`]);
    $("#a1labRes").innerHTML = resCells(rows);
  }
  function init() {
    $("#a1labRun").addEventListener("click", () => { if (!running) run(); });
    $("#a1labSeed").addEventListener("click", () => { seed++; reset(); run(); });
    segInit("a1labK", show, v => { show = v; render(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, runSync, setSeed: (k) => { seed = k; } };
})();

/* ================= FlashAttention: online softmax walkthrough and memory ================= */
const Fl = (function () {
  const S = [0.4, 1.3, -0.5, 0.9, 2.1, 0.2, 1.7, -1.0, 1.1, 0.6, -0.3, 1.9];
  const V = [0.8, -0.4, 1.2, 0.3, 0.9, -1.1, 0.5, 2.0, -0.6, 0.7, 1.5, 0.1];
  const NS = [256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536], DH = 64, M = 98304;
  let B = 4, done = 0, log = [];
  const nBlocks = () => Math.ceil(S.length / B);
  function stateAfter(nb) {
    let m = -Infinity, l = 0, o = 0; const steps = [];
    for (let b = 0; b < nb; b++) {
      const js = []; for (let j = b * B; j < Math.min(S.length, (b + 1) * B); j++) js.push(j);
      const mNew = Math.max(m, ...js.map(j => S[j])), f = m === -Infinity ? 0 : Math.exp(m - mNew);
      l = f * l; o = f * o; js.forEach(j => { const e = Math.exp(S[j] - mNew); l += e; o += e * V[j]; });
      steps.push({ b, mOld: m, m: mNew, f, l, o }); m = mNew;
    }
    return { m, l, o, steps };
  }
  function direct() { const p = softmax(S); return p.reduce((a, w, j) => a + w * V[j], 0); }
  function renderWalk() {
    const svg = $("#a1flSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    const st = stateAfter(done), cw = 46, x0 = 64, yS = 36, yV = 72, yB0 = 100, yB1 = 176;
    txt(svg, { x: x0 - 8, y: yS + 20, "text-anchor": "end", "font-size": 11 }, "s_j");
    txt(svg, { x: x0 - 8, y: yV + 16, "text-anchor": "end", "font-size": 11 }, "v_j");
    txt(svg, { x: x0 - 8, y: yB1 - 30, "text-anchor": "end", "font-size": 11 }, "e^(s−m)");
    for (let j = 0; j < S.length; j++) {
      const b = Math.floor(j / B), x = x0 + j * cw, state = b < done ? 1 : b === done ? 2 : 0;
      svgEl("rect", { x: x + 2, y: yS + 4, width: cw - 4, height: 24, rx: 4, fill: state === 1 ? acc : css("--surface"), "fill-opacity": state === 1 ? 0.22 : 1, stroke: state === 2 ? hot : line, "stroke-width": state === 2 ? 2 : 1 }, svg);
      txt(svg, { x: x + cw / 2, y: yS + 20, "text-anchor": "middle", "font-size": 11, fill: state ? ink : mu }, S[j].toFixed(1));
      txt(svg, { x: x + cw / 2, y: yV + 16, "text-anchor": "middle", "font-size": 10, fill: state ? ink : mu }, V[j].toFixed(1));
      if (b < done) { const w = Math.exp(S[j] - st.m); svgEl("rect", { x: x + 8, y: yB1 - w * (yB1 - yB0), width: cw - 16, height: w * (yB1 - yB0), fill: acc }, svg); txt(svg, { x: x + cw / 2, y: yB1 - w * (yB1 - yB0) - 3, "text-anchor": "middle", "font-size": 9 }, w.toFixed(2)); }
    }
    for (let b = 0; b < nBlocks(); b++) {
      const xa = x0 + b * B * cw + 3, xb = x0 + Math.min(S.length, (b + 1) * B) * cw - 3;
      svgEl("path", { d: `M${xa},${yS} L${xa},${yS - 6} L${xb},${yS - 6} L${xb},${yS}`, fill: "none", stroke: b === done ? hot : mu, "stroke-width": 1.2 }, svg);
      txt(svg, { x: (xa + xb) / 2, y: yS - 10, "text-anchor": "middle", "font-size": 10, fill: b === done ? hot : mu }, "block " + (b + 1));
    }
    svgEl("line", { x1: x0, y1: yB1, x2: x0 + S.length * cw, y2: yB1, stroke: line }, svg);
    const fin = done >= nBlocks();
    txt(svg, { x: x0, y: yB1 + 20, "font-size": 11, fill: ink }, done ? `m = ${st.m.toFixed(2)}   ℓ = ${st.l.toFixed(4)}   o = ${st.o.toFixed(4)}` + (fin ? `   o/ℓ = ${(st.o / st.l).toFixed(4)}` : "") : "m = −∞   ℓ = 0   o = 0   (nothing read yet)");
    txt(svg, { x: x0, y: yB1 + 38, "font-size": 10 }, fin ? `one-pass softmax: ${direct().toFixed(4)}   difference ${Math.abs(st.o / st.l - direct()).toExponential(1)}` : `next: block ${done + 1} of ${nBlocks()}`);
    $("#a1flInfo").innerHTML = st.steps.length ? st.steps.map(t => `block ${t.b + 1}: m ${t.mOld === -Infinity ? "−∞" : t.mOld.toFixed(2)} → ${t.m.toFixed(2)}, old ℓ and o × ${t.b === 0 ? "– (first block)" : t.f.toFixed(3)}; ℓ = ${t.l.toFixed(4)}, o = ${t.o.toFixed(4)}`).join("<br>") : "Press Next block to read the first block of keys.";
    return { st, direct: direct() };
  }
  function renderMem() {
    const ni = +$("#a1flN").value, N = NS[ni]; $("#a1flNOut").textContent = comma(N);
    const svg = $("#a1flMem"); svg.innerHTML = "";
    const line = css("--line"), hot = css("--hot"), acc = css("--accent");
    const x0 = 60, x1 = 660, y0 = 24, y1 = 180, lmin = 2, lmax = 10.5;   /* log10 bytes from 100 B to ~30 GB */
    const X = i => x0 + i / (NS.length - 1) * (x1 - x0), Y = b => y1 - (Math.log10(b) - lmin) / (lmax - lmin) * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "bytes per head and sequence (log scale)");
    [1e3, 1e6, 1e9].forEach(b => { svgEl("line", { x1: x0, y1: Y(b), x2: x1, y2: Y(b), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(b) + 4, "text-anchor": "end", class: "rs-n" }, bytes(b)); });
    NS.forEach((n, i) => { if (i % 2 === 0) txt(svg, { x: X(i), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, n >= 1024 ? (n / 1024) + "K" : String(n)); });
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "sequence length N (log scale)");
    const std = n => 2 * n * n, fl = n => 8 * n;
    svgEl("path", { d: pathOf(NS.map((n, i) => [X(i), Y(std(n))])), fill: "none", stroke: hot, "stroke-width": 2.2 }, svg);
    svgEl("path", { d: pathOf(NS.map((n, i) => [X(i), Y(fl(n))])), fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    txt(svg, { x: X(1), y: Y(std(NS[1])) - 8, class: "rs-n", fill: hot }, "N × N weights, FP16");
    txt(svg, { x: X(4), y: Y(fl(NS[4])) + 16, class: "rs-n", fill: acc }, "FlashAttention: m and ℓ, FP32");
    [std(N), fl(N)].forEach((b, k) => svgEl("circle", { cx: X(ni), cy: Y(b), r: 4.5, fill: k ? acc : hot }, svg));
    const ioStd = N * DH + N * N, ioFl = N * N * DH * DH / M;
    $("#a1flRes").innerHTML = resCells([
      ["N × N weights (FP16)", bytes(std(N)), "what standard attention keeps for the backward pass"],
      ["FlashAttention extra", bytes(fl(N)), "m and ℓ per query (FP32)"],
      ["Memory ratio", comma(std(N) / fl(N)) + "×", "= N/4"],
      ["HBM accesses ratio", (ioStd / ioFl).toFixed(1) + "×", "(Nd + N²) / (N²d²/M), d = 64, M = 98,304"]
    ]);
  }
  function init() {
    segInit("a1flB", B, v => { B = v; done = 0; renderWalk(); });
    $("#a1flNext").addEventListener("click", () => { if (done < nBlocks()) done++; renderWalk(); });
    $("#a1flAll").addEventListener("click", () => { done = nBlocks(); renderWalk(); });
    $("#a1flReset").addEventListener("click", () => { done = 0; renderWalk(); });
    $("#a1flN").addEventListener("input", renderMem);
    renderWalk(); renderMem();
  }
  return { init, render: () => { renderWalk(); renderMem(); }, set: (b, d) => { B = b; done = d; return renderWalk(); } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Attention as a kernel smoother", "Nadaraya–Watson: output = Σ K(q, kⱼ) vⱼ / Σ K(q, kⱼ). The Transformer's kernel is exp(q·k/√d) on learned projections; with equal key norms it is a Gaussian-kernel smoother."],
  ["Additive against dot-product scores", "Additive: vᵀtanh(Wq + Uk), a nonlinearity per pair, memory-bound. Dot-product: one matrix product QKᵀ. Similar FLOPs; scaling by √d closed the quality gap."],
  ["What one head can represent", "Scores xᵢᵀ W_Q W_Kᵀ xⱼ: a bilinear form of rank ≤ d/h. One softmax gives one convex combination of values. W_O sums the heads' contributions."],
  ["Head pruning", "Michel et al. 2019: most layers work with one head at test time; ~20% (translation) and ~40% (BERT) of heads prune greedily with no noticeable loss. Importance = E|∂L/∂ξ_head|."],
  ["Masks", "Add −∞ to disallowed logits before the softmax: padding, causal, structural (Swin shifts, Mask2Former). Zeroing after the softmax breaks normalization. All-masked rows give NaN; −1e9 overflows FP16."],
  ["Block parameters and cost", "12d² + 13d parameters (4d² attention, 8d² FFN). Multiply-adds 12Nd² + 2N²d; quadratic term wins above N = 6d (4,608 for ViT-B)."],
  ["Pre-LN against post-LN", "Post-LN: LN(x + F(x)); last-layer gradients O(d√ln d), independent of depth → needs warmup. Pre-LN: x + F(LN(x)); stream grows ~ l·d, gradients O(d√(ln d / L)). Post-LN can end slightly better when it trains."],
  ["Relative position", "Shaw 2018: learned vectors per clipped offset (k ≥ 2 enough). T5: one scalar per head and log bucket, 32 buckets up to 128, shared by layers. Swin: 2D table per window."],
  ["RoPE", "Rotate q and k pairs by mθᵢ, θᵢ = 10000^(−2i/d). (R_m q)ᵀ(R_n k) = qᵀR_(n−m)k: content plus offset only. 2D: axial (half x, half y) or mixed learned frequencies."],
  ["Length extrapolation", "Relative scores transfer to new positions, but s(Δ) is only trained for seen offsets. Lab: RoPE 83–95% at 2× length, 49–84% at 4×; learned absolute near chance on new positions. Fixes: interpolation (m → mL/L′), varied lengths, ALiBi, windows."],
  ["Numerics", "Subtract the row max. FP16 overflows for e^x with x > 11.09. Attention-logit growth → entropy collapse → Jacobian ≈ 0. QK-norm, σReparam, logit caps; monitor max logit and entropy."],
  ["FlashAttention", "Tile Q, K, V into SRAM; online softmax with running max m and sum ℓ (rescale by e^(m_old − m_new)); recompute tiles in backward. Exact, O(N) memory, HBM accesses Θ(N²d²/M) vs Θ(Nd + N²)."],
  ["Efficient attention map", "Exact IO-aware (Flash) → local windows (Swin, ViTDet) → sparse or sampled (deformable) → reduced keys (PVT, Linformer) → kernel/linear (Performer). Accuracy cost grows down the list."]
];

/* ================= questions ================= */
const QS = [
  { id: "blk", type: "numeric", diff: 1,
    stem: "<p>How many <b>weights</b> (no biases, no LayerNorm parameters) does one ViT-B transformer block have? Width d = 768, 12 heads, FFN ratio 4.</p>",
    answer: 7077888, tol: 0.5, unit: "",
    mistakes: { 2359296: "That is the attention part only (4d²); add the FFN's 8d².", 4718592: "That is the FFN only (8d²); add the attention's 4d².", 7087872: "That includes the biases and LayerNorm parameters (13d); the question asks for weights only.", 28311552: "The number of heads does not multiply the parameters: each head has width d/h." },
    explain: "<p>12d² = 12 × 768² = 7,077,888. Attention: Q, K, V and output projections, 4d². FFN: d → 4d → d, 8d². With biases and LayerNorms it is 12d² + 13d = 7,087,872.</p>" },
  { id: "maskok", type: "single", diff: 1,
    stem: "<p>A batch has sequences padded to the same length. How should the padding be masked in attention?</p>",
    options: [
      ["Multiply the attention weights of padded keys by 0 after the softmax", "The real weights then sum to less than 1, and padding still took part in the normalization."],
      ["Add −∞ (or a large negative value that fits the dtype) to the scores of padded keys before the softmax", "Correct. Masked keys get weight exactly 0 and the rest renormalize to 1."],
      ["Set the padded tokens' embeddings to zero and skip masking", "A zero key still has score 0, which gets weight e⁰ in the softmax: padding keeps receiving attention."],
      ["Mask the padded queries only", "Padded queries' outputs are ignored anyway; the problem is real queries attending to padded keys."]
    ], correct: [1],
    explain: "<p>Masks are additive biases on the logits. Zeroing after the softmax is a common bug; the lesson's heads-and-masks widget shows the row sums falling below 1.</p>" },
  { id: "bahd", type: "single", diff: 1,
    stem: "<p>What problem did Bahdanau, Cho and Bengio's attention (2014) address?</p>",
    options: [
      ["The quadratic cost of self-attention", "Self-attention came in 2017; their model was a recurrent encoder–decoder."],
      ["The encoder–decoder had to compress the whole source sentence into one fixed-length vector, and quality fell on long sentences", "Correct. Attention kept one state per source word and let each output step read all of them."],
      ["Vanishing gradients in convolutional networks", "Their model had no convolutions."],
      ["The lack of position information in transformers", "That problem arises only once recurrence is removed."]
    ], correct: [1],
    explain: "<p>On English–French, the 50-word-trained model rose from 17.82 to 26.75 BLEU, and the plain encoder–decoder's score fell sharply as sentences grew longer.</p>" },
  { id: "fp16", type: "numeric", diff: 2,
    stem: "<p>In an FP16 softmax <i>without</i> subtracting the row maximum, above what logit value does e<sup>x</sup> overflow? The largest FP16 number is 65,504. Give two decimals.</p>",
    answer: 11.09, tol: 0.02, unit: "",
    mistakes: { 65504: "That is the largest representable value; the logit is its natural logarithm.", 88.72: "That is the threshold for FP32 and BF16, which share an 8-bit exponent.", 4.82: "That is log base 10; the softmax uses e^x, so take the natural log." },
    explain: "<p>ln 65,504 ≈ 11.09. Subtracting the row maximum makes every exponent ≤ 0, so nothing overflows; kernels also keep the softmax in FP32.</p>" },
  { id: "head", type: "multi", diff: 2,
    stem: "<p>A layer has width d = 512 and h = 8 heads (d<sub>k</sub> = 64). Which statements are true? Select all that apply.</p>",
    options: [
      ["Each head's score matrix X W_Q W_Kᵀ Xᵀ has rank at most 64, whatever the number of tokens", "Correct: the product goes through a 64-dimensional space."],
      ["For one query, each head's output is a convex combination of that head's value vectors", "Correct: the softmax weights are positive and sum to 1."],
      ["Going from 8 to 16 heads at the same d doubles the attention parameters", "The projections stay d × d in total; only the split changes."],
      ["Concatenating the heads and multiplying by W_O equals summing each head's output times its own block of W_O's rows", "Correct: that is block matrix multiplication."],
      ["Many heads are needed at test time: removing any head costs accuracy", "Michel et al. found most layers work with a single head at test time."]
    ], correct: [0, 1, 3],
    explain: "<p>More heads give more independent weighted averages per token, each comparing tokens through a lower-rank view; the parameter count is unchanged.</p>" },
  { id: "ropecode", type: "code", diff: 2,
    stem: "<p>A colleague adds RoPE to a ViT like this. Why will the attention scores <i>not</i> depend only on the relative offset?</p><pre><code>x = rope(x, pos)           # rotate the token embedding by its position\nq, k, v = x @ Wq, x @ Wk, x @ Wv\nattn = softmax(q @ k.T / sqrt(dk)) @ v</code></pre>",
    options: [
      ["RoPE must be applied to the values too", "RoPE rotates queries and keys only; values carry content."],
      ["The rotation is applied before the projections. qᵀk = xᵀR_mᵀ W_q W_kᵀ R_n x′, and W_q W_kᵀ does not commute with the rotations, so R_mᵀ(·)R_n does not reduce to a function of n − m", "Correct. Rotate q and k after the projections: (R_m q)ᵀ(R_n k) = qᵀR_(n−m)k."],
      ["The scale should be √d, not √d_k", "The scale does not affect whether scores are relative."],
      ["Softmax removes the position information", "Softmax is applied per row and does not remove it."]
    ], correct: [1],
    explain: "<p>The identity R_mᵀR_n = R_(n−m) needs the two rotations to meet directly in the dot product. Applied to the embedding, they are separated by W_q W_kᵀ.</p>" },
  { id: "postln", type: "single", diff: 2,
    stem: "<p>According to Xiong et al. (2020), why does a post-LN transformer need learning-rate warmup?</p>",
    options: [
      ["LayerNorm has no gradient at initialization", "It has a well-defined gradient."],
      ["At initialization the gradients of the parameters near the output are large and do not shrink with depth, so full-size steps at the start destabilize training", "Correct. For post-LN the bound is O(d√ln d), for pre-LN O(d√(ln d / L))."],
      ["Post-LN has more parameters than pre-LN", "Same parameters, different placement."],
      ["Warmup is needed only for SGD", "They found SGD and Adam both needed it for post-LN."]
    ], correct: [1],
    explain: "<p>On IWSLT14 German–English, post-LN without warmup reached 8.45 BLEU against about 34 with a 4,000-step warmup; pre-LN without warmup matched it. Liu et al. add a second account: post-LN layers depend heavily on their branches, amplifying small parameter changes.</p>" },
  { id: "cross", type: "numeric", diff: 2,
    stem: "<p>For a ViT-L block (d = 1,024), at how many tokens N does the attention term 2N²d equal the linear term 12Nd²?</p>",
    answer: 6144, tol: 1, unit: "tokens",
    mistakes: { 4608: "That is 6d for ViT-B (d = 768).", 1024: "Solve 12Nd² = 2N²d: N = 6d.", 12288: "That is 12d; divide by 2." },
    explain: "<p>N = 6d = 6,144. A 1,024 px image in 16 px patches has 4,096 tokens, so even there the linear part (projections and FFN) is still larger for ViT-L.</p>" },
  { id: "online", type: "single", diff: 3,
    stem: "<p>In the online softmax, the running maximum is m = 1.3 and the running sum ℓ = 2.0. The next block of keys has scores 2.1 and 0.2. What is the new ℓ?</p>",
    options: [
      ["2.0 + e<sup>2.1</sup> + e<sup>0.2</sup>", "This mixes exponents relative to different maxima."],
      ["2.0 · e<sup>1.3 − 2.1</sup> + e<sup>0</sup> + e<sup>0.2 − 2.1</sup> ≈ 0.899 + 1 + 0.150 = 2.05", "Correct. The old sum is rescaled to the new maximum 2.1, then the new terms are added relative to it."],
      ["2.0 + e<sup>2.1 − 1.3</sup> + e<sup>0.2 − 1.3</sup>", "The new terms must be relative to the new maximum, and the old sum must be rescaled."],
      ["(2.0 + 2) / 2", "The online softmax is not an average of sums."]
    ], correct: [1],
    explain: "<p>ℓ_new = e^(m_old − m_new) ℓ_old + Σ e^(s_j − m_new). The output accumulator o is rescaled by the same factor, so at the end o/ℓ is exact.</p>" },
  { id: "lab", type: "multi", diff: 3,
    stem: "<p>In the lesson's lab (copy the previous token; train length 12; test lengths 24 and 48), which conclusions do the measurements support? Select all that apply.</p>",
    options: [
      ["The learned absolute table is near chance on positions beyond 11, because those rows never received a gradient", "Correct: 18 to 26% at length 24 on new positions, with chance at 17%."],
      ["RoPE extrapolates perfectly because its scores depend only on the offset", "No: 83 to 95% at length 24 and 49 to 84% at length 48."],
      ["Most of RoPE's errors at length 48 come from queries whose strongest key is at an offset never seen in training", "Correct: 87% in seed 1; the attention profile shows bumps near +18, −20 and +37."],
      ["The model without encoding reaches about 33% at length 12 because it can count symbols but not order them", "Correct: the best a bag of symbols allows is guessing the most frequent one."]
    ], correct: [0, 2, 3],
    explain: "<p>Relative encodings make the position rule shift-invariant, so they transfer to new positions, but the rule itself is only trained for the offsets seen.</p>" },
  { id: "jac", type: "single", diff: 3,
    stem: "<p>One attention row has its largest weight at 0.995. What does M2 say about the spectral norm of the softmax Jacobian diag(p) − ppᵀ?</p>",
    options: [
      ["It is at most 1 − Σpᵢ² ≤ 2(1 − 0.995) = 0.01, so the gradient reaching the scores is at most 1% of the gradient reaching the weights", "Correct. J is positive semidefinite, so its norm is at most its trace."],
      ["It equals 0.995", "A one-hot-like row has a nearly zero Jacobian, not one near 1."],
      ["It is at least 0.5", "0.5 is the maximum, reached with two weights of 0.5."],
      ["It is undefined because the matrix is singular", "Singular matrices have a well-defined norm; J always has the null vector 1."]
    ], correct: [0],
    explain: "<p>Saturated attention passes almost no gradient back to the queries and keys. That is why the √d scaling matters at initialization and why logit growth is hard to recover from.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Nadaraya–Watson kernel regression", "Additive attention for translation (Bahdanau et al.)", "Attention Is All You Need", "RoPE (RoFormer)", "FlashAttention"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>1964 → 2014 → 2017 → 2021 → 2022.</p>" },
  { id: "flash", type: "single", diff: 3,
    stem: "<p>Compared with standard attention, what does FlashAttention change?</p>",
    options: [
      ["Fewer FLOPs and an approximate result", "That describes linear or low-rank attention."],
      ["The same exact result with O(N) extra memory and far fewer HBM reads and writes; FLOPs stay O(N²d) and rise in the backward pass because tiles are recomputed", "Correct. In the paper's GPT-2 medium example: 75.2 against 66.6 GFLOPs, but 4.4 against 40.3 GB of HBM traffic and 7.3 against 41.7 ms."],
      ["It restricts attention to local tiles, so distant tokens no longer interact", "Every query still sees every key; tiling only changes the order of computation."],
      ["It removes the softmax", "The online softmax computes it exactly."]
    ], correct: [1],
    explain: "<p>Standard attention is memory-bound: it writes and reads N × N matrices. Tiling keeps them on chip.</p>" },
  { id: "mem", type: "numeric", diff: 3,
    stem: "<p>A ViT-L (16 heads) runs on a 1,024 × 1,024 image with 16 px patches, so N = 4,096. Standard attention stores each layer's weights in FP16 for the backward pass. How many megabytes per layer and image? (1 MB = 10⁶ bytes)</p>",
    answer: 536.87, tol: 0.5, unit: "MB",
    mistakes: { 33.55: "That is one head; multiply by 16.", 1073.74: "FP16 is 2 bytes per value, not 4.", 402.65: "That is 12 heads (ViT-B); ViT-L has 16." },
    explain: "<p>16 × 4,096² × 2 bytes = 536.9 MB for one layer and one image; 24 layers make 12.9 GB. FlashAttention stores 8 bytes per query and head instead.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "blockw", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Walk an interviewer through one transformer block as used in a ViT: what each part does, why it is there, where the parameters and FLOPs go, and why the LayerNorm sits where it does.",
    model: `<ul>
<li><b>Layout (pre-LN):</b> x ← x + MHA(LN(x)); x ← x + FFN(LN(x)); final LN before the head. The residual stream is a shared memory each sublayer adds to.</li>
<li><b>Attention routes:</b> per head, softmax(QKᵀ/√d_k)V, a content-dependent weighted average over all tokens; the only place tokens exchange information. Each head is a rank-d/h bilinear comparison; W_O sums the heads.</li>
<li><b>FFN computes:</b> d → 4d → d with GELU, per token; holds 8d² of the 12d² weights.</li>
<li><b>Cost:</b> 12Nd² + 2N²d multiply-adds; the quadratic part dominates only above N = 6d (4,608 for ViT-B), so at 224 px it is about 4%.</li>
<li><b>Pre-LN:</b> post-LN's output-side gradients are large at initialization and independent of depth, so it needs warmup (Xiong et al.); pre-LN keeps an unnormalized identity path and trains without it, at some cost in final quality (Liu et al.).</li>
</ul>`,
    must: ["Pre-LN layout with residuals", "Attention mixes tokens, FFN per token", "12d² parameters with the 4d²/8d² split", "Why pre-LN (warmup / gradient scale)"],
    nice: ["N = 6d crossover", "GELU definition"],
    senior: ["Residual-stream view and its consequences (stochastic depth, LayerScale)", "Post-LN quality when it trains; Admin or res-post-norm as middle ground"],
    flags: ["Says the FFN mixes tokens", "Thinks more heads add parameters", "Cannot say why warmup is needed"],
    follow: ["Where would you prune first, and why?", "What does LayerScale change?", "How does the block change for a decoder?"] },
  { id: "ropem", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive why RoPE makes the attention score depend only on the relative offset, extend it to 2D image patches, and explain what happens at offsets longer than in training.",
    model: `<ul>
<li><b>Rotation:</b> split q, k into pairs; rotate pair i at position m by mθᵢ, θᵢ = 10000^(−2i/d_k).</li>
<li><b>Identity:</b> rotations are orthogonal and compose by adding angles, so (R_m q)ᵀ(R_n k) = qᵀR_mᵀR_n k = qᵀR_(n−m) k. As complex numbers: Re(q̄ k e^{i(n−m)θ}).</li>
<li><b>Must be after the projections:</b> rotating the embedding puts W_qW_kᵀ between the rotations and breaks the identity.</li>
<li><b>2D axial:</b> half the pairs rotate with x, half with y; the score is a function of (Δx, Δy). RoPE-Mixed learns frequencies θˣ, θʸ per pair so diagonals are representable.</li>
<li><b>Extrapolation:</b> the score is a fixed sum of cosines in Δ; training shapes it only on seen offsets; beyond them the cosines can come back into phase (the lab's bumps near ±19). Position interpolation (m → mL/L′) keeps phases in range; varied training lengths, ALiBi or windows bound the problem.</li>
</ul>`,
    must: ["Rotation definition", "R_mᵀR_n = R_(n−m) step", "Applied to q and k after projection"],
    nice: ["Complex-number form", "2D axial extension"],
    senior: ["Why extrapolation still fails (unseen offsets, aliasing)", "Interpolation versus extrapolation; RoPE-Mixed for resolution changes"],
    flags: ["Claims RoPE extrapolates to any length", "Rotates values", "Confuses with adding sinusoids"],
    follow: ["Why does adding sinusoids not give a purely relative score?", "How does ALiBi differ?", "What base would you choose for 14 × 14 patches?"] },
  { id: "posx", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "You are building a ViT-based detector that is pretrained at 224 px but must run at 640 to 1,280 px. Compare learned absolute, sinusoidal, relative-bias, rotary and ALiBi position information for this setting and recommend one.",
    model: `<ul>
<li><b>Learned absolute:</b> table only for the trained grid; must be interpolated (bicubic) and fine-tuned; positions far outside the pretraining grid are guesses.</li>
<li><b>Sinusoidal:</b> defined everywhere, but content–position cross terms are fitted on the trained range; transfer is partial.</li>
<li><b>Relative bias (T5, Swin):</b> one scalar per offset bucket; transfers if offsets stay in range, which windows guarantee; a table needs resizing when the window grows (Swin V2 uses log-spaced continuous bias).</li>
<li><b>RoPE (2D, axial or mixed):</b> relative and cheap, works with fused kernels; Heo et al.: at 512 px after 224 px training, RoPE-Mixed 82.9% against 80.5% for learned absolute, and +1.8 AP in DINO-ViTDet.</li>
<li><b>ALiBi:</b> distance penalty, extrapolates well in language; in 2D it imposes a locality prior, untested at scale in detection.</li>
<li><b>Recommendation:</b> 2D RoPE (mixed) or windowed attention with relative bias; test at the deployment resolutions; consider position interpolation and a short fine-tune at the target size.</li>
</ul>`,
    must: ["What breaks with a learned table", "Relative/rotary transfer better but only for seen offsets", "A concrete recommendation"],
    nice: ["Heo et al. numbers", "Windows bound the offsets"],
    senior: ["Fine-tune at target resolution / interpolation plan", "Compatibility with fused kernels and deployment"],
    flags: ["Says relative encodings generalize to any size", "Ignores the pretraining checkpoint's encoding"],
    follow: ["How would you interpolate a learned table?", "Why can windows make relative bias exact at any size?", "What would you measure?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You replace PyTorch's attention with a custom implementation (it needs an extra additive bias), and training in mixed precision diverges with NaNs after a few hundred steps. What do you check, in what order?",
    model: `<ul>
<li><b>Reproduce small:</b> compare the custom layer with the reference on random inputs in FP32 and FP16, including masks and a fully masked row.</li>
<li><b>Softmax:</b> row max subtracted? softmax in FP32? scale 1/√d_k applied once?</li>
<li><b>Masks:</b> additive before the softmax; −1e9 overflows FP16 to −∞; all-masked rows give NaN (−∞ − (−∞)); use a dtype-aware minimum or zero those rows.</li>
<li><b>Logit growth:</b> log max |logit| and attention entropy per layer; growing logits → entropy collapse; fix with QK-norm, lower learning rate or longer warmup, logit soft-capping.</li>
<li><b>Bias term:</b> its magnitude in FP16; added in the right dtype.</li>
<li><b>Performance regression:</b> the custom path probably fell off the fused kernel; keep the bias in a form the fused kernel accepts.</li>
</ul>`,
    must: ["Stable softmax in FP32", "Mask handling and FP16 range", "Logit growth monitoring"],
    nice: ["Unit test against reference", "Fully masked rows"],
    senior: ["Systematic bisection (FP32 first, then layer by layer)", "Fused-kernel fallback and its memory cost"],
    flags: ["Disables mixed precision without diagnosis", "Only lowers the learning rate"],
    follow: ["What is attention entropy collapse?", "Why does −1e9 break in FP16?", "What does QK-norm do?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "You must segment 2,048 × 2,048 aerial images with a transformer on one GPU. Plan how to make attention feasible, with numbers.",
    model: `<ul>
<li><b>Size:</b> 16 px patches → 16,384 tokens. ViT-B block: 2N²d = 412 G multiply-adds against 116 G for the linear part (78% quadratic); the weights of 12 heads in FP16 are 6.4 GB per layer per image.</li>
<li><b>Exact first:</b> FlashAttention removes the 6.4 GB (O(N) memory) but not the 412 G multiply-adds.</li>
<li><b>Restrict the pattern:</b> window attention in most blocks with a few global ones (ViTDet), or a hierarchical backbone (Swin), or reduced keys (PVT); sampled points (deformable) in the decoder.</li>
<li><b>Fewer tokens:</b> CNN stem or larger patches with a decoder that upsamples; token merging.</li>
<li><b>Tiling the image:</b> overlapping tiles with context margins, stitched; check seams.</li>
<li><b>Positions:</b> relative or 2D RoPE so tiles and full images share the same rule; test at the deployment size.</li>
<li><b>Training:</b> mixed precision, activation checkpointing, gradient accumulation.</li>
</ul>`,
    must: ["Token count and the N² arithmetic", "At least two strategies with trade-offs", "FlashAttention as exact baseline"],
    nice: ["Windows plus global blocks", "Tiling with overlap"],
    senior: ["Task-dependent choice (dense prediction needs fine detail)", "Position encoding across tiles and resolutions"],
    flags: ["Ignores N² memory", "Downsamples to 224 without discussing small objects"],
    follow: ["How does Swin's cost scale with resolution?", "How would you validate tiling?", "Where would linear attention fit?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l01",
  setup() {
    At.init(); Hm.init(); Pe.init(); Lab.init(); Fl.init();
    Course.onTheme(() => { At.render(); Hm.render(); Pe.render(); Lab.render(); Fl.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
