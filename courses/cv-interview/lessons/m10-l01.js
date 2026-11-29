/* Lesson 10.1 · Attention from scratch */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const div = t => { const a = Math.min(1, Math.abs(t)); return t >= 0 ? [255, Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.85)), 255] : [Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.6)), 255, 255]; };
function softmax(z) { let m = -Infinity; for (const v of z) m = Math.max(m, v); let s = 0; const p = z.map(v => { const e = Math.exp(v - m); s += e; return e; }); return p.map(v => v / s); }

/* ================= why divide by sqrt(d) ================= */
const At = (function () {
  const NK = 16, TRIALS = 400, DS = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
  let scaled = 1, stats = null, dIdx = 6;
  function measure(p) { let mx = 0, h = 0; for (const v of p) { mx = Math.max(mx, v); if (v > 0) h -= v * Math.log(v); }
    let j2 = 0; for (let i = 0; i < p.length; i++) for (let k = 0; k < p.length; k++) { const v = (i === k ? p[i] : 0) - p[i] * p[k]; j2 += v * v; }
    return [mx, h / Math.log(p.length), Math.sqrt(j2)]; }
  function prepare() {
    stats = DS.map((d, di) => { const g = gaussFrom(mulberry32(500 + d)); const acc = [[0, 0, 0], [0, 0, 0]]; let sd = 0;
      for (let t = 0; t < TRIALS; t++) { const q = Array.from({ length: d }, g), dots = [];
        for (let k = 0; k < NK; k++) { let s = 0; for (let i = 0; i < d; i++) s += q[i] * g(); dots.push(s); sd += s * s; }
        [0, 1].forEach(m => { const z = m ? dots.map(v => v / Math.sqrt(d)) : dots, r = measure(softmax(z)); for (let i = 0; i < 3; i++) acc[m][i] += r[i] / TRIALS; }); }
      return { d, unscaled: acc[0], scaled: acc[1], dotStd: Math.sqrt(sd / (TRIALS * NK)) }; });
  }
  function example(d) { const g = gaussFrom(mulberry32(77 + d)), q = Array.from({ length: d }, g), dots = []; for (let k = 0; k < NK; k++) { let s = 0; for (let i = 0; i < d; i++) s += q[i] * g(); dots.push(s); } return dots; }
  function render() {
    if (!stats) prepare();
    const d = DS[dIdx]; $("#atDOut").textContent = d;
    const S = stats[dIdx], dots = example(d), z = scaled ? dots.map(v => v / Math.sqrt(d)) : dots, p = softmax(z), cur = scaled ? S.scaled : S.unscaled;
    const svg = $("#svgAt"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    /* left: weights for one query */
    const X0 = 40, X1 = 300, Y0 = 30, Y1 = 220, bw = (X1 - X0) / NK;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [0, 0.5, 1].forEach(v => txt(svg, { x: X0 - 5, y: Y1 - (Y1 - Y0) * v + 4, "text-anchor": "end", "font-size": 10, fill: mu }, v.toFixed(1)));
    p.forEach((v, k) => svgEl("rect", { x: X0 + k * bw + 2, y: Y1 - (Y1 - Y0) * v, width: bw - 4, height: (Y1 - Y0) * v, fill: PAL[scaled ? 0 : 3], opacity: 0.85 }, svg));
    svgEl("line", { x1: X0, x2: X1, y1: Y1 - (Y1 - Y0) / NK, y2: Y1 - (Y1 - Y0) / NK, stroke: mu, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: X0, y: 18, "font-size": 11, fill: mu }, `one query over ${NK} keys (dashed: uniform 1/${NK})`);
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, "key index");
    /* right: max weight vs d for both modes */
    const CX0 = 380, CX1 = 650, sx = i => CX0 + (CX1 - CX0) * i / (DS.length - 1), sy = v => Y1 - (Y1 - Y0) * v;
    svgEl("rect", { x: CX0, y: Y0, width: CX1 - CX0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: CX0, x2: CX1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: CX0 - 5, y: sy(v) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, v.toFixed(2)); });
    DS.forEach((dd, i) => { if (i % 2 === 0 || i === DS.length - 1) txt(svg, { x: sx(i), y: Y1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, String(dd)); });
    txt(svg, { x: (CX0 + CX1) / 2, y: Y1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "key dimension d (log scale)");
    txt(svg, { x: CX0, y: 18, "font-size": 11, fill: mu }, "mean largest attention weight");
    [[0, PAL[3], "q·k"], [1, PAL[0], "q·k / √d"]].forEach(([m, col, lab]) => {
      const pts = stats.map((s, i) => [sx(i), sy((m ? s.scaled : s.unscaled)[0])]);
      svgEl("path", { d: pts.map((q, k) => (k ? "L" : "M") + q[0].toFixed(1) + "," + q[1].toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": m === scaled ? 2.6 : 1.4, opacity: m === scaled ? 1 : 0.6 }, svg);
      txt(svg, { x: CX0 + 8, y: Y0 + 16 + 15 * m, "font-size": 10, fill: col, "font-weight": m === scaled ? 700 : 400 }, lab); });
    svgEl("circle", { cx: sx(dIdx), cy: sy(cur[0]), r: 5, fill: scaled ? PAL[0] : PAL[3] }, svg);
    $("#atRes").innerHTML = resCells([
      ["Std of q·k", S.dotStd.toFixed(2), `≈ √d = ${Math.sqrt(d).toFixed(2)}; after scaling ≈ 1`],
      ["Mean largest weight", cur[0].toFixed(3), `uniform would be ${(1 / NK).toFixed(3)}`],
      ["Mean entropy", (100 * cur[1]).toFixed(0) + "%", "of the maximum ln 16"],
      ["Softmax Jacobian norm", cur[2].toFixed(3), "size of gradients flowing to the scores"]
    ]);
    return { S, cur };
  }
  function init() { segInit("atS", scaled, v => { scaled = v; render(); }); $("#atD").addEventListener("input", () => { dIdx = +$("#atD").value; render(); }); render(); }
  return { init, render, stats: () => { if (!stats) prepare(); return stats; } };
})();

/* ================= positional encodings ================= */
const Pe = (function () {
  const L = 64, T = 8;
  let dm = 64, usePE = 1;
  function pe(pos, d) { const v = new Float64Array(d); for (let i = 0; i < d / 2; i++) { const w = 1 / Math.pow(10000, 2 * i / d); v[2 * i] = Math.sin(pos * w); v[2 * i + 1] = Math.cos(pos * w); } return v; }
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  function attention(X, Wq, Wk, Wv) {
    const n = X.length, d = X[0].length, proj = (x, W) => W.map(row => dot(row, x));
    const Q = X.map(x => proj(x, Wq)), K = X.map(x => proj(x, Wk)), V = X.map(x => proj(x, Wv));
    return Q.map(q => { const p = softmax(K.map(k => dot(q, k) / Math.sqrt(d))); const o = new Float64Array(d); p.forEach((w, j) => { for (let i = 0; i < d; i++) o[i] += w * V[j][i]; }); return o; });
  }
  function permTest(d, withPE) {
    const g = gaussFrom(mulberry32(31 + d)), X = Array.from({ length: T }, () => Array.from({ length: d }, () => g() * 0.5));
    const W = () => Array.from({ length: d }, () => Array.from({ length: d }, () => g() / Math.sqrt(d)));
    const Wq = W(), Wk = W(), Wv = W(), perm = [3, 0, 6, 1, 7, 2, 5, 4];
    const add = (rows) => rows.map((x, i) => withPE ? x.map((v, k) => v + pe(i, d)[k]) : x);
    const A = attention(add(X), Wq, Wk, Wv), B = attention(add(perm.map(i => X[i])), Wq, Wk, Wv);
    let mx = 0, scale = 0; perm.forEach((src, i) => { for (let k = 0; k < d; k++) { mx = Math.max(mx, Math.abs(B[i][k] - A[src][k])); scale = Math.max(scale, Math.abs(A[src][k])); } });
    return { mx, scale };
  }
  function render() {
    const p = +$("#peP").value; $("#pePOut").textContent = p;
    const svg = $("#svgPe"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const PXW = Math.max(2, Math.floor(256 / dm)), W = dm * PXW, H = L * 3, X0 = 30, Y0 = 30;
    svgEl("image", { x: X0, y: Y0, width: 256, height: H, href: imgFrom(dm, L, (c, r) => div(pe(r, dm)[c])), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: X0, y: Y0, width: 256, height: H, fill: "none", stroke: line }, svg);
    svgEl("rect", { x: X0 - 2, y: Y0 + 3 * p - 1, width: 260, height: 5, fill: "none", stroke: ink, "stroke-width": 1.5 }, svg);
    txt(svg, { x: X0, y: 20, "font-size": 11, fill: mu }, `PE matrix: 64 positions × ${dm} dimensions`);
    txt(svg, { x: X0 - 4, y: Y0 + 8, "text-anchor": "end", "font-size": 10, fill: mu }, "0");
    txt(svg, { x: X0 - 4, y: Y0 + H, "text-anchor": "end", "font-size": 10, fill: mu }, "63");
    txt(svg, { x: X0 + 128, y: Y0 + H + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, "dimension (fast → slow frequencies)");
    /* similarity vs offset */
    const CX0 = 340, CX1 = 660, CY0 = 30, CY1 = 222, kmin = -63, kmax = 63, sx = k => CX0 + (CX1 - CX0) * (k - kmin) / (kmax - kmin), sy = v => CY1 - (CY1 - CY0) * (v + dm / 2 * 0.25) / (dm / 2 * 1.25);
    svgEl("rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CY1 - CY0, fill: "none", stroke: line }, svg);
    svgEl("line", { x1: CX0, x2: CX1, y1: sy(0), y2: sy(0), stroke: line }, svg);
    [-60, -30, 0, 30, 60].forEach(k => txt(svg, { x: sx(k), y: CY1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, String(k)));
    txt(svg, { x: (CX0 + CX1) / 2, y: CY1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "offset k = q − p");
    txt(svg, { x: CX0, y: 20, "font-size": 11, fill: mu }, "PE(p) · PE(q) against the offset");
    const base = pe(p, dm); let d1 = "", d0 = "";
    for (let q = 0; q < L; q++) { const k = q - p; d1 += (q ? "L" : "M") + sx(k).toFixed(1) + "," + sy(dot(base, pe(q, dm))).toFixed(1); }
    const b0 = pe(0, dm); for (let k = kmin; k <= kmax; k++) d0 += (k > kmin ? "L" : "M") + sx(k).toFixed(1) + "," + sy(dot(b0, pe(Math.abs(k), dm))).toFixed(1);
    svgEl("path", { d: d0, fill: "none", stroke: mu, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    svgEl("path", { d: d1, fill: "none", stroke: PAL[0], "stroke-width": 2.2 }, svg);
    txt(svg, { x: CX1 - 6, y: CY1 - 22, "text-anchor": "end", "font-size": 10, fill: PAL[0] }, `solid: from p = ${p}`);
    txt(svg, { x: CX1 - 6, y: CY1 - 8, "text-anchor": "end", "font-size": 10, fill: mu }, "dashed: from p = 0 (mirrored)");
    let maxDev = 0; for (let q = 0; q < L; q++) maxDev = Math.max(maxDev, Math.abs(dot(base, pe(q, dm)) - dot(b0, pe(Math.abs(q - p), dm))));
    const pt = permTest(dm, usePE);
    let nn = -1, nv = -Infinity; for (let q = 0; q < L; q++) if (q !== p) { const v = dot(base, pe(q, dm)); if (v > nv) { nv = v; nn = q; } }
    $("#peRes").innerHTML = resCells([
      ["PE(p) · PE(p)", dot(base, base).toFixed(1), `= d/2 = ${dm / 2} for every p`],
      ["Most similar other position", String(nn), `similarity ${nv.toFixed(1)}`],
      ["Dependence on p", maxDev.toExponential(1), "max difference between the two curves"],
      ["Permutation test", pt.mx < 1e-9 ? "equivariant" : "order matters", `max |Attn(PX) − P·Attn(X)| = ${pt.mx.toExponential(1)} (outputs up to ${pt.scale.toFixed(2)})`]
    ]);
    return { maxDev, pt, nn };
  }
  function init() { segInit("peD", dm, v => { dm = v; render(); }); segInit("peU", usePE, v => { usePE = v; render(); }); $("#peP").addEventListener("input", render); render(); }
  return { init, render, permTest };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Scaled dot-product attention", "softmax(QKᵀ/√d_k)·V. Each output is a weighted average of values; weights from query–key similarity."],
  ["Why √d_k", "q·k of unit-variance vectors has variance d_k; without scaling the softmax saturates and its gradients vanish."],
  ["Self vs cross", "Self: Q, K, V from the same tokens. Cross: queries from one set (decoder, object queries), keys/values from another."],
  ["Multi-head", "h heads of size d/h in parallel, concatenated, then W_O. Same cost as one full-width head; several attention patterns."],
  ["Parameters", "Q, K, V, O projections: 4d² per attention layer; MLP with ratio 4: 8d². Block ≈ 12d²."],
  ["Cost", "Projections + MLP: O(N d²). Scores and mixing: O(N² d). Attention matrix memory O(N²) per head."],
  ["Permutation equivariance", "Attn(PX) = P·Attn(X): without positional information a transformer sees a set, not a sequence or image."],
  ["Positional encodings", "Sinusoidal (fixed), learned absolute, relative position bias, RoPE (rotate q, k by position). PE(p)·PE(q) depends only on q − p."],
  ["Transformer block", "x + MHSA(LN(x)), then x + MLP(LN(x)) (pre-norm). MLP: d → 4d → d with GELU."],
  ["Masking", "Add −∞ to disallowed scores before softmax: causal decoding, padding, Swin's shifted windows."],
  ["FlashAttention", "Exact attention computed in tiles with an online softmax; never stores the N × N matrix; IO-aware, much faster."],
  ["History", "Bahdanau 2014 (additive), Show-Attend-Tell 2015, Transformer 2017, Non-local 2018, ViT 2020."]
];

/* ================= questions ================= */
const QS = [
  { id: "var", type: "numeric", diff: 1,
    stem: "<p>Query and key components are independent with mean 0 and variance 1, and d<sub>k</sub> = 64. What is the standard deviation of q·k before scaling?</p>",
    answer: 8, tol: 0.01, unit: "",
    mistakes: { 64: "That is the variance; take the square root.", 1: "That is after dividing by √d_k." },
    explain: "Var(q·k) = Σ Var(q_i k_i) = d_k = 64, so the standard deviation is 8; dividing by √d_k brings it back to 1." },
  { id: "why", type: "single", diff: 1,
    stem: "<p>Why does the Transformer divide attention scores by √d<sub>k</sub>?</p>",
    options: [
      ["To normalize the values V", "Values are not scaled."],
      ["Without it, dot products grow with d_k, the softmax becomes nearly one-hot, and its gradients become very small", "Correct."],
      ["To make attention permutation-invariant", "Unrelated."],
      ["To reduce memory", "No effect on memory."]
    ], correct: [1],
    explain: "Additive attention does not have this problem; scaled dot-product attention keeps the fast matrix-multiply form and fixes the scale." },
  { id: "params", type: "numeric", diff: 1,
    stem: "<p>How many weight parameters (ignoring biases) does a multi-head self-attention layer with model width d = 768 and 12 heads have?</p>",
    answer: 2359296, tol: 0.5, unit: "",
    mistakes: { 589824: "That is one d × d matrix; there are four (Q, K, V, output).", 1769472: "Include the output projection W_O.", 28311552: "The number of heads does not multiply the parameters: each head has width d/h." },
    explain: "4 · 768² = 2,359,296. Splitting into heads divides each projection's output, it does not add parameters." },
  { id: "flops", type: "numeric", diff: 2,
    stem: "<p>For a transformer block with width d and N tokens, projections and MLP cost about 12Nd² multiply-adds and attention scores plus mixing about 2N²d. For d = 768, at what N are the two equal?</p>",
    answer: 4608, tol: 1, unit: "tokens",
    mistakes: { 768: "Solve 12Nd² = 2N²d: N = 6d.", 9216: "That is 12d; divide by 2." },
    explain: "N = 6d = 4,608. A ViT-B/16 at 224 px has 197 tokens, so its attention matrix is a small part of the cost; at 1,024 px (4,097 tokens) it approaches half." },
  { id: "perm", type: "single", diff: 2,
    stem: "<p>A self-attention layer without positional encodings receives the tokens of an image in a shuffled order. What happens to its outputs?</p>",
    options: [
      ["They are identical to the unshuffled outputs in the original order", "They come out in the shuffled order."],
      ["They are the same vectors, shuffled in the same way: the layer is permutation-equivariant", "Correct."],
      ["They change unpredictably", "Attention has no notion of order."],
      ["They are all equal", "Only if all tokens are equal."]
    ], correct: [1],
    explain: "Attn(PX) = P·Attn(X). Pooling the outputs (mean or a class token) then gives a permutation-invariant result: a bag of patches." },
  { id: "multi", type: "single", diff: 2,
    stem: "<p>Compared with one attention head of width d, h heads of width d/h:</p>",
    options: [
      ["cost h times more", "Total width is the same, so the cost is about the same."],
      ["have about the same parameters and FLOPs, but compute h separate attention distributions, so different heads can attend to different positions and relations", "Correct."],
      ["cannot be parallelized", "They run in parallel."],
      ["remove the need for positional encodings", "No."]
    ], correct: [1],
    explain: "Each head is a low-rank (rank d/h) bilinear form between queries and keys." },
  { id: "pe", type: "single", diff: 2,
    stem: "<p>Which property of sinusoidal positional encodings makes relative positions easy to represent?</p>",
    options: [
      ["They are learned", "They are fixed."],
      ["For each frequency, PE(p + k) is a rotation of PE(p) by an angle that depends only on k, so PE(p)·PE(q) depends only on q − p", "Correct."],
      ["They are one-hot", "They are dense."],
      ["They are added only to the first token", "Added to every token."]
    ], correct: [1],
    explain: "RoPE builds on the same idea by rotating q and k directly, so q·k depends on relative position." },
  { id: "mem", type: "numeric", diff: 2,
    stem: "<p>One attention layer with 12 heads over 4,096 tokens stores its attention matrices in FP16 for the backward pass. How many megabytes is that per image? (1 MB = 10⁶ bytes)</p>",
    answer: 402.65, tol: 0.5, unit: "MB",
    mistakes: { 33.55: "Multiply by 12 heads.", 805.31: "FP16 is 2 bytes, not 4." },
    explain: "12 × 4,096² × 2 bytes = 402.65 MB for a single layer and image, which is why FlashAttention recomputes tiles instead of storing the matrix." },
  { id: "flash", type: "single", diff: 3,
    stem: "<p>What does FlashAttention change?</p>",
    options: [
      ["It approximates attention with low-rank kernels.", "That is linear attention / Performer."],
      ["It computes exact attention block by block with an online softmax, keeping tiles in on-chip memory and never writing the N × N matrix to GPU memory; FLOPs stay O(N²) but memory traffic and memory use drop", "Correct."],
      ["It restricts attention to local windows.", "That is windowed attention."],
      ["It removes the softmax.", "No."]
    ], correct: [1],
    explain: "The speed-up comes from IO, not fewer arithmetic operations; the result is exact." },
  { id: "cross", type: "multi", diff: 2,
    stem: "<p>Which of these use cross-attention (queries from one set, keys and values from another)? Select all that apply.</p>",
    options: [
      ["DETR's decoder: object queries attend to image features", "Correct."],
      ["A ViT encoder layer", "That is self-attention."],
      ["Text-to-image diffusion U-Nets attending to text embeddings", "Correct."],
      ["A Perceiver's latent array reading a large input", "Correct."],
      ["Causal self-attention in a language model", "Self-attention with a mask."]
    ], correct: [0, 2, 3],
    explain: "Cross-attention cost is O(N_q · N_kv · d), useful when one side is small." },
  { id: "norm", type: "single", diff: 2,
    stem: "<p>Most vision transformers use pre-norm blocks, x + F(LN(x)), instead of the original post-norm LN(x + F(x)). Why?</p>",
    options: [
      ["Pre-norm has fewer parameters", "Same parameters."],
      ["The residual path stays an identity, so gradients flow directly through deep stacks and training is stable without long warm-up", "Correct."],
      ["Post-norm is not differentiable", "It is."],
      ["Pre-norm removes the need for positional encodings", "No."]
    ], correct: [1],
    explain: "Post-norm can reach slightly better results when it trains, but it is harder to optimize at depth." },
  { id: "softgrad", type: "single", diff: 3,
    stem: "<p>The softmax Jacobian is diag(p) − ppᵀ. What does it become when p is nearly one-hot?</p>",
    options: [
      ["The identity", "No."],
      ["Nearly the zero matrix, so almost no gradient reaches the scores", "Correct: p_i(1 − p_i) ≈ 0 and p_i p_j ≈ 0."],
      ["A matrix of ones", "No."],
      ["Undefined", "It is defined."]
    ], correct: [1],
    explain: "Saturated attention stops learning; scaling by √d keeps scores in the range where gradients are useful." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This attention implementation trains poorly with long padded sequences. What is wrong?</p><pre>scores = q @ k.transpose(-2, -1) / math.sqrt(q.size(-1))\nattn = scores.softmax(dim=-1)\nattn = attn * key_mask[:, None, None, :]   # 1 = real token, 0 = padding\nout = attn @ v</pre>",
    options: [
      ["The scale should be d, not √d.", "√d is correct."],
      ["The mask is applied after the softmax, so the weights of real tokens no longer sum to 1 and padding still affected the normalization; add −∞ (or a large negative value) to masked scores before the softmax", "Correct."],
      ["softmax should be over dim=-2.", "Over keys (last dimension) is correct."],
      ["v must be transposed.", "Shapes are fine."]
    ], correct: [1],
    explain: "scores.masked_fill(key_mask[:, None, None, :] == 0, float('-inf')) before softmax." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Additive attention for translation (Bahdanau et al.)", "Show, Attend and Tell", "Attention Is All You Need", "Non-local neural networks", "Vision Transformer"],
    start: [2, 4, 0, 3, 1],
    explain: "2014 → 2015 → 2017 → 2018 → 2020." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain scaled dot-product self-attention to an interviewer: inputs, computation, multi-head, positional information, and what makes it different from a convolution.",
    model: `<ul>
<li><b>Computation:</b> tokens X (N × d) are projected to Q = XW_Q, K = XW_K, V = XW_V; weights A = softmax(QKᵀ/√d_k) (row-stochastic); output AV, then W_O.</li>
<li><b>Scaling:</b> q·k has variance d_k; √d_k keeps the softmax out of saturation.</li>
<li><b>Multi-head:</b> h heads of width d/h, concatenated; several relation patterns at the same cost.</li>
<li><b>Position:</b> attention is permutation-equivariant; add absolute (sinusoidal/learned) or relative encodings (bias tables, RoPE).</li>
<li><b>Vs convolution:</b> convolution uses fixed, local, content-independent weights shared across positions; attention uses content-dependent weights over all positions (global receptive field from layer one), with O(N²) cost and weaker built-in locality/translation bias, so it needs more data or priors.</li>
</ul>`,
    must: ["QKV and softmax formula", "Scaling reason", "Position information", "Contrast with convolution"],
    nice: ["Multi-head rationale", "Complexity"],
    senior: ["Inductive bias vs data trade-off", "Masking and cross-attention uses"],
    flags: ["Says attention weights are learned parameters", "Forgets permutation equivariance"],
    follow: ["When is attention cheaper than convolution?", "What is RoPE?", "How does cross-attention differ?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the variance of q·k under independence assumptions, the softmax Jacobian, and show that self-attention without positional encodings is permutation-equivariant.",
    model: `<ul>
<li><b>Variance:</b> q_i, k_i independent, mean 0, variance 1 → E[q_i k_i] = 0, Var(q_i k_i) = E[q_i²]E[k_i²] = 1; sum of d_k independent terms → variance d_k.</li>
<li><b>Jacobian:</b> p = softmax(z): ∂p_i/∂z_j = p_i(δ_ij − p_j), i.e. diag(p) − ppᵀ; when p is near one-hot, all entries → 0 (saturation).</li>
<li><b>Equivariance:</b> for permutation matrix P, (PX)W_Q = P Q, etc.; scores (PQ)(PK)ᵀ = P QKᵀ Pᵀ; row-wise softmax commutes with simultaneous row/column permutation: softmax(P S Pᵀ) = P softmax(S) Pᵀ; output P A Pᵀ P V = P A V. So Attn(PX) = P Attn(X).</li>
<li><b>Consequence:</b> any order information must come from positional encodings; a mean-pooled output is permutation-invariant.</li>
</ul>`,
    must: ["Variance d_k", "Jacobian formula", "Equivariance proof"],
    nice: ["Saturation consequence", "Role of PᵀP = I"],
    senior: ["Implications for vision (bag of patches)", "Relative encodings break equivariance in a controlled way"],
    flags: ["Wrong Jacobian", "Claims invariance instead of equivariance"],
    follow: ["How do relative position biases change this?", "What about the class token?", "Why does LayerNorm not break equivariance?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You replace PyTorch's attention with a custom implementation and training diverges with NaNs in mixed precision after a few hundred steps. What do you check?",
    model: `<ul>
<li><b>Softmax stability:</b> subtract the row max before exp; compute softmax in FP32; check scale √d applied.</li>
<li><b>Masking:</b> using −inf on fully masked rows gives NaN (all −inf); use a large negative finite value or handle empty rows.</li>
<li><b>Overflow in FP16:</b> large logits from growing q, k norms (attention logit growth); QK-normalization (LayerNorm on q and k) or logit soft-capping; lower learning rate or warm-up.</li>
<li><b>Gradient scaling:</b> loss-scaler settings; check for inf gradients; compare against the reference implementation on the same inputs (unit test with random tensors, FP32 vs FP16).</li>
<li><b>Initialization and norm placement:</b> pre-norm, LayerScale for deep models.</li>
</ul>`,
    must: ["Numerical softmax stability", "Mask handling", "FP16 overflow and logit growth"],
    nice: ["QK-norm", "Unit tests vs reference"],
    senior: ["Systematic bisection", "Monitoring attention entropy and logit scale"],
    flags: ["Only lowers learning rate", "Disables mixed precision without diagnosis"],
    follow: ["What is attention entropy collapse?", "Why do fully masked rows produce NaN?", "What does QK-norm do?"] },
  { id: "sys", code: "S", label: "System design", diff: 2,
    prompt: "You must run a transformer over 2,048 × 2,048 aerial images with 16 × 16 patches on a single GPU. Plan how to make attention feasible.",
    model: `<ul>
<li><b>Size:</b> (2048/16)² = 16,384 tokens; one 12-head attention matrix in FP16 is 12 × 16,384² × 2 B ≈ 6.4 GB per layer per image.</li>
<li><b>Exact but efficient:</b> FlashAttention (memory O(N)); still O(N²) compute.</li>
<li><b>Restrict attention:</b> windowed/hierarchical (Swin), local + global tokens, axial attention; or reduce tokens (larger patches, token merging/pruning, spatial-reduction attention as in PVT).</li>
<li><b>Hybrid:</b> CNN stem to downsample, attention only at low resolution.</li>
<li><b>Tiling:</b> process overlapping tiles with context, stitch outputs; consistent for dense prediction.</li>
<li><b>Training tricks:</b> activation checkpointing, mixed precision, gradient accumulation.</li>
</ul>`,
    must: ["Token count and memory arithmetic", "At least two strategies", "Trade-offs"],
    nice: ["FlashAttention", "Hierarchical attention"],
    senior: ["Task-dependent choice (classification vs dense)", "Tiling artifacts"],
    flags: ["Ignores N² memory", "Downsamples to 224 without discussion"],
    follow: ["How does Swin's cost scale?", "What is token merging?", "How would you validate tiling?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l01",
  setup() {
    At.init(); Pe.init();
    Course.onTheme(() => { At.render(); Pe.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
