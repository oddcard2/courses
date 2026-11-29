/* Lesson 2.2 · Pooling and invariance */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ================= pooling playground ================= */
const Pool = (function () {
  const N = 6, OPS = ["max", "average", "L2"];
  const st = { op: 0, k: 2, s: 2, grad: false, sel: 0, seed: 4 };
  let X = [];
  function randomize() { const r = rng(st.seed++); X = Array.from({ length: N }, () => Array.from({ length: N }, () => Math.floor(r() * 10))); }
  const M = () => Math.floor((N - st.k) / st.s) + 1;
  function windowCells(o) {
    const m = M(), oi = Math.floor(o / m), oj = o % m, cells = [];
    for (let a = 0; a < st.k; a++) for (let b = 0; b < st.k; b++) cells.push([oi * st.s + a, oj * st.s + b]);
    return cells;
  }
  function pool(cells) {
    const v = cells.map(([i, j]) => X[i][j]);
    if (st.op === 0) { const mx = Math.max(...v); return { y: mx, win: cells[v.indexOf(mx)] }; }
    if (st.op === 1) return { y: v.reduce((a, b) => a + b, 0) / v.length };
    return { y: Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length) };
  }
  function grads() {
    const G = Array.from({ length: N }, () => new Array(N).fill(0)), m = M();
    for (let o = 0; o < m * m; o++) {
      const cells = windowCells(o), r = pool(cells);
      if (st.op === 0) G[r.win[0]][r.win[1]] += 1;
      else if (st.op === 1) cells.forEach(([i, j]) => { G[i][j] += 1 / cells.length; });
      else cells.forEach(([i, j]) => { G[i][j] += r.y > 0 ? X[i][j] / (cells.length * r.y) : 0; });
    }
    return G;
  }
  const fmtv = (v) => Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, "");
  function render() {
    const m = M(); st.sel = Math.min(st.sel, m * m - 1);
    const cells = windowCells(st.sel), r = pool(cells);
    const inWin = new Set(cells.map(c => c.join(",")));
    const G = st.grad ? grads() : null;
    const gmax = G ? Math.max(...G.flat(), 1e-9) : 1;
    const inEl = $("#plIn"); inEl.style.gridTemplateColumns = `repeat(${N}, var(--cell))`; inEl.innerHTML = "";
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const b = document.createElement("button"); b.type = "button";
      const key = i + "," + j, isWin = r.win && r.win[0] === i && r.win[1] === j;
      if (G) {
        b.className = "cell" + (inWin.has(key) ? " span" : "");
        const g = G[i][j];
        b.textContent = g ? fmtv(+g.toFixed(2)) : "0";
        b.style.background = g ? `color-mix(in srgb, var(--hot) ${Math.round(15 + 70 * g / gmax)}%, var(--surface))` : "";
        b.style.color = g ? "var(--ink)" : "var(--muted)";
        b.setAttribute("aria-label", `Input ${i},${j}: value ${X[i][j]}, gradient ${g.toFixed(2)}`);
      } else {
        b.className = "cell" + (isWin ? " tap" : inWin.has(key) ? " span" : "");
        b.textContent = X[i][j];
        b.setAttribute("aria-label", `Input ${i},${j}: ${X[i][j]}. Click to increase.`);
      }
      b.addEventListener("click", () => { X[i][j] = (X[i][j] + 1) % 10; render(); });
      inEl.appendChild(b);
    }
    const outEl = $("#plOut"); outEl.style.gridTemplateColumns = `repeat(${m}, var(--cell))`; outEl.innerHTML = "";
    for (let o = 0; o < m * m; o++) {
      const b = document.createElement("button"); b.type = "button";
      b.className = "cell out" + (o === st.sel ? " cur" : "");
      b.textContent = fmtv(+pool(windowCells(o)).y.toFixed(2));
      b.setAttribute("aria-label", `Output ${Math.floor(o / m)},${o % m}`);
      b.addEventListener("click", () => { st.sel = o; render(); });
      outEl.appendChild(b);
    }
    $("#plInLbl").textContent = G ? "Input 6×6 · gradient each input receives" : "Input 6×6 · click a cell to change it";
    $("#plOutLbl").textContent = `Output ${m}×${m} · ${OPS[st.op]} ${st.k}×${st.k}, stride ${st.s}`;
    const vals = cells.map(([i, j]) => X[i][j]).join(", ");
    let info = `Selected output = ${OPS[st.op]}(${vals}) = <b>${fmtv(+r.y.toFixed(2))}</b>`;
    if (st.k > st.s) info += " · windows overlap";
    if (G) { const zero = G.flat().filter(g => g === 0).length; info += ` · inputs with zero gradient: <b>${zero} of ${N * N}</b>` + (st.op === 0 ? " (they never win a window)" : ""); }
    $("#plInfo").innerHTML = info;
  }
  function init() {
    randomize();
    segInit("plOp", 0, v => { st.op = v; render(); });
    segInit("plK", 2, v => { st.k = v; render(); });
    segInit("plS", 2, v => { st.s = v; render(); });
    $("#plGrad").addEventListener("change", e => { st.grad = e.target.checked; render(); });
    $("#plRand").addEventListener("click", () => { randomize(); render(); });
    render();
  }
  return { init };
})();

/* ================= 1D aliasing ================= */
const Alias = (function () {
  const N = 32, st = { pat: 0, shift: 0 };
  const METHODS = [
    ["Subsample only (stride 2)", "--bad"],
    ["Max pool 2, stride 2", "--hot"],
    ["Average pool 2, stride 2", "--good"],
    ["Max (stride 1) → blur → subsample", "--accent"]
  ];
  function input(shift) {
    const x = new Array(N).fill(0);
    for (let i = 0; i < N; i++) {
      const t = i - shift;
      if (st.pat === 0) x[i] = t === 12 ? 1 : 0;
      else if (st.pat === 1) x[i] = ((t % 2) + 2) % 2 === 0 ? 1 : 0;
      else if (st.pat === 2) x[i] = ((t % 4) + 4) % 4 < 2 ? 1 : 0;
      else x[i] = t >= 11 && t <= 13 ? 1 : 0;
    }
    return x;
  }
  const at = (x, i) => x[Math.max(0, Math.min(x.length - 1, i))];
  function outputs(x) {
    const sub = [], mx = [], avg = [], dense = [], blur = [];
    for (let i = 0; i < N; i++) dense.push(Math.max(x[i], i + 1 < N ? x[i + 1] : x[i]));
    for (let i = 0; i < N; i++) blur.push((at(dense, i - 1) + 2 * dense[i] + at(dense, i + 1)) / 4);
    for (let n = 0; n < N / 2; n++) { sub.push(x[2 * n]); mx.push(Math.max(x[2 * n], x[2 * n + 1])); avg.push((x[2 * n] + x[2 * n + 1]) / 2); }
    return [sub, mx, avg, blur.filter((_, i) => i % 2 === 0)];
  }
  const strip = (vals, wide) => `<div class="al-strip${wide ? " wide" : ""}">` + vals.map(v => `<span class="al-c" style="background:color-mix(in srgb, var(--accent) ${Math.round(v * 100)}%, var(--sunk))" title="${v.toFixed(2)}">${v ? (Number.isInteger(v) ? v : v.toFixed(2).replace(/^0/, "")) : ""}</span>`).join("") + `</div>`;
  function render() {
    $("#alShiftOut").textContent = st.shift;
    const x = input(st.shift), outs = outputs(x);
    $("#alRows").innerHTML = `<div class="al-row"><span class="al-lab">Input (32)</span>${strip(x, false)}</div>` +
      METHODS.map(([name], k) => `<div class="al-row"><span class="al-lab">${name}<b> · total ${outs[k].reduce((a, b) => a + b, 0).toFixed(2)}</b></span>${strip(outs[k], true)}</div>`).join("");
    chart();
  }
  function chart() {
    const svg = $("#svgAlias"); svg.innerHTML = "";
    const sums = METHODS.map((_, k) => Array.from({ length: 8 }, (_, s) => outputs(input(s))[k].reduce((a, b) => a + b, 0)));
    const mxv = Math.max(1, ...sums.flat()); const hi = [1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20].find(v => v >= mxv * 1.1) || mxv * 1.2;
    const x0 = 60, x1 = 620, y0 = 30, y1 = 160, X = s => x0 + s / 7 * (x1 - x0), Y = v => y1 - v / hi * (y1 - y0);
    [0, hi / 2, hi].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.8 }, svg); const t = svgEl("text", { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ""); });
    for (let s = 0; s <= 7; s++) { const t = svgEl("text", { x: X(s), y: y1 + 16, "text-anchor": "middle" }, svg); t.textContent = s + " px"; }
    const tl = svgEl("text", { x: (x0 + x1) / 2, y: y1 + 34, "text-anchor": "middle" }, svg); tl.textContent = "input shift → total output (flat = shift-invariant summary)";
    sums.forEach((ys, k) => {
      const c = css(METHODS[k][1]), off = (k - 1.5) * 1.2;
      let d = ""; ys.forEach((v, s) => { d += (s ? "L" : "M") + X(s).toFixed(1) + "," + (Y(v) + off).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: c, "stroke-width": 2.2 }, svg);
      ys.forEach((v, s) => svgEl("circle", { cx: X(s), cy: Y(v) + off, r: 2.6, fill: c }, svg));
      const lx = x0 + [0, 140, 290, 450][k];
      svgEl("line", { x1: lx, y1: 12, x2: lx + 18, y2: 12, stroke: c, "stroke-width": 3 }, svg);
      const t = svgEl("text", { x: lx + 24, y: 16 }, svg); t.textContent = ["subsample", "max pool", "average pool", "blur pool"][k];
    });
    svgEl("line", { x1: X(st.shift), y1: y0 - 6, x2: X(st.shift), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
  }
  function init() {
    segInit("alPat", 0, v => { st.pat = v; render(); });
    $("#alShift").addEventListener("input", e => { st.shift = +e.target.value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= image aliasing ================= */
const Moire = (function () {
  const S = 256;
  let src = null, F = 4;
  function makeSource() {
    src = new Float32Array(S * S);
    const k = Math.PI / (2 * 182); // finest rings (corners) stay below the original Nyquist limit
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = x - S / 2 + 0.5, dy = y - S / 2 + 0.5; src[y * S + x] = 0.5 + 0.5 * Math.cos(k * (dx * dx + dy * dy)); }
  }
  function show(id, arr, n) {
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = n;
    const tg = tmp.getContext("2d"), img = tg.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = Math.round(Math.max(0, Math.min(1, arr[i])) * 255); img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = v; img.data[4 * i + 3] = 255; }
    tg.putImageData(img, 0, 0);
    const g = $(id).getContext("2d"); g.imageSmoothingEnabled = false; g.clearRect(0, 0, S, S); g.drawImage(tmp, 0, 0, S, S);
  }
  function blur(arr, sigma) {
    const r = Math.ceil(3 * sigma), k = []; let ks = 0;
    for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); ks += v; }
    const tmp = new Float32Array(S * S), out = new Float32Array(S * S), cl = (v) => Math.max(0, Math.min(S - 1, v));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * arr[y * S + cl(x + i)]; tmp[y * S + x] = s / ks; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * tmp[cl(y + i) * S + x]; out[y * S + x] = s / ks; }
    return out;
  }
  function render() {
    const n = S / F, sub = new Float32Array(n * n), avg = new Float32Array(n * n), bl = new Float32Array(n * n), b = blur(src, F / 2);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      sub[y * n + x] = src[(y * F) * S + x * F];
      let s = 0; for (let a = 0; a < F; a++) for (let c = 0; c < F; c++) s += src[(y * F + a) * S + x * F + c];
      avg[y * n + x] = s / (F * F);
      bl[y * n + x] = b[(y * F + F / 2) * S + x * F + F / 2];
    }
    show("#mrSrc", src, S); show("#mrSub", sub, n); show("#mrAvg", avg, n); show("#mrBlur", bl, n);
  }
  function init() { makeSource(); segInit("mrF", 4, v => { F = v; render(); }); render(); }
  return { init };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["What pooling does", "Reduces resolution, grows later receptive fields, adds local tolerance, discards exact position. No parameters, per channel."],
  ["Max pool gradient", "Routed entirely to the argmax of each window (a subgradient); others get 0. Overlapping windows accumulate."],
  ["Average pool gradient", "1/|R| to every input in the window. Average pooling = fixed conv with weights 1/k², then subsample."],
  ["GeM pooling", "(mean xᵖ)^(1/p): p = 1 average, p → ∞ max. Learned p ≈ 3 is standard for retrieval embeddings."],
  ["Global average pooling", "One number per channel. Replaces dense heads (NiN), accepts any input size, enables CAM."],
  ["Is a CNN translation invariant?", "Only approximately. Pooling gives local tolerance; strides break exact equivariance; aliasing makes outputs shift-dependent."],
  ["Equivariance with stride s", "Exact only for input shifts that are multiples of s (of the total stride, e.g. 32, across a network)."],
  ["Aliasing", "Subsampling folds frequencies above the new Nyquist limit onto low ones: Y(ω) = ½[X(ω/2) + X(ω/2 − π)]."],
  ["BlurPool", "MaxPool(stride 1) → blur (e.g. [1, 2, 1]/4) → subsample. Improves shift consistency and often accuracy."],
  ["Max vs average (Boureau et al.)", "Max separates classes better for sparse features and moderate regions; saturates for large regions."],
  ["Pooling vs strided conv", "Strided convs learn the downsampling (All-conv net) and are the modern default; pooling is free and kept in stems."]
];

/* ================= quiz ================= */
const QS = [
  { id: "size", type: "numeric", diff: 1,
    stem: "<p>AlexNet applies 3×3 max pooling with stride 2 (no padding) to a 55×55 feature map. What is the output size (one side)?</p>",
    answer: 27, tol: 0, unit: "cells",
    mistakes: { 26: "⌊(55 − 3)/2⌋ + 1 = 27: you dropped the + 1.", 28: "That would be ⌈55/2⌉, as with 'same' padding.", 53: "That is stride 1." },
    explain: "⌊(55 − 3)/2⌋ + 1 = 26 + 1 = 27. The same output-size formula as a convolution." },
  { id: "maxgrad", type: "single", diff: 1,
    stem: "<p>During backprop through a max pooling layer, where does the upstream gradient of an output go?</p>",
    options: [
      ["Split equally among all inputs in the window", "That is average pooling."],
      ["Entirely to the input that was the maximum; the others get zero", "Correct. Frameworks store the argmax indices in the forward pass."],
      ["To every input, weighted by its value", "That resembles L2 pooling's gradient, not max pooling's."],
      ["Nowhere: pooling layers have no gradient", "They have no parameters, but gradients still flow through them to earlier layers."]
    ], correct: [1],
    explain: "This sparse routing is one reason max pooling trains features to be sparse and peaky." },
  { id: "avggrad", type: "numeric", diff: 1,
    stem: "<p>A 2×2 average pooling window receives an upstream gradient of 1. How much gradient does each of its four inputs get?</p>",
    answer: 0.25, tol: 0.001, unit: "",
    mistakes: { 1: "That would be max pooling for the winner, or no averaging.", 4: "The gradient is divided, not multiplied." },
    explain: "∂y/∂xᵢ = 1/|R| = 1/4." },
  { id: "props", type: "multi", diff: 2,
    stem: "<p>Which statements about pooling layers are true? Select all that apply.</p>",
    options: [
      ["They have no learnable parameters (in the standard max/average form).", "True."],
      ["With stride greater than 1 they reduce spatial resolution.", "True."],
      ["They increase the receptive field of later layers.", "True: they multiply the jump."],
      ["They make the whole network exactly invariant to translations.", "False. Tolerance is local; striding even breaks exact equivariance."],
      ["Average pooling equals a convolution with fixed weights 1/k² followed by subsampling.", "True."]
    ], correct: [0, 1, 2, 4],
    explain: "The false statement is the one interviewers listen for." },
  { id: "gem", type: "single", diff: 2,
    stem: "<p>Generalized mean pooling is \\(\\big(\\tfrac{1}{|R|}\\sum x_i^p\\big)^{1/p}\\) for non-negative inputs. What does it become as \\(p \\to \\infty\\)?</p>",
    options: [
      ["Average pooling", "That is p = 1."],
      ["Max pooling", "Correct. The largest term dominates the sum."],
      ["L2 pooling", "That is p = 2."],
      ["Zero", "The p-th root keeps it at the scale of the inputs."]
    ], correct: [1],
    explain: "Learning p lets a retrieval model choose between average and max behavior." },
  { id: "gap", type: "single", diff: 1,
    stem: "<p>What is the main advantage of a global average pooling head over flatten + dense layers?</p>",
    options: [
      ["It improves spatial resolution.", "It removes spatial dimensions entirely."],
      ["It removes most head parameters and makes the head independent of the input's spatial size.", "Correct. It also regularizes and enables class activation maps."],
      ["It makes the network rotation invariant.", "It gives invariance only to where in the map a feature fires."],
      ["It eliminates the need for a final classifier.", "A small dense layer usually still follows (or the last conv produces one map per class)."]
    ], correct: [1],
    explain: "VGG-16's first dense layer alone has ≈103 M weights; GAP has none." },
  { id: "azulay", type: "single", diff: 2,
    stem: "<p>What did Azulay and Weiss (2018–2019) find about modern ImageNet CNNs?</p>",
    options: [
      ["They are perfectly invariant to small shifts thanks to pooling.", "The opposite."],
      ["Shifting an image by a single pixel can change the predicted class surprisingly often, because subsampling ignores the sampling theorem.", "Correct."],
      ["They are invariant to shifts but not to scaling.", "They found sensitivity to small shifts and scalings alike."],
      ["Pooling layers make them slower than ViTs.", "Not the finding."]
    ], correct: [1],
    explain: "Zhang (2019) then restored much of the consistency by blurring before subsampling." },
  { id: "blurpool", type: "single", diff: 2,
    stem: "<p>In Zhang's anti-aliased max pooling, what is the order of operations?</p>",
    options: [
      ["Blur → max pool with stride 2", "Blurring first would weaken the features before the max; the paper blurs after the dense max."],
      ["Max with stride 1 → blur → subsample with stride 2", "Correct. The dense max is computed first, then low-pass filtered before subsampling."],
      ["Max pool stride 2 → blur", "Blurring after subsampling is too late; the aliasing has already happened."],
      ["Subsample → max → blur", "Subsampling first aliases immediately."]
    ], correct: [1],
    explain: "The same recipe applies to strided convolutions: conv (stride 1) → ReLU → blur → subsample." },
  { id: "shape", type: "code", diff: 1,
    stem: "<p>What is the shape of <code>y</code>?</p><pre>x = torch.randn(8, 64, 56, 56)\ny = F.max_pool2d(x, kernel_size=2)</pre>",
    options: [
      ["(8, 64, 28, 28)", "Correct. Stride defaults to the kernel size; channels are untouched."],
      ["(8, 32, 56, 56)", "Pooling never changes the number of channels."],
      ["(8, 64, 55, 55)", "That would be stride 1."],
      ["(8, 16, 28, 28)", "Channels stay at 64."]
    ], correct: [0],
    explain: "Pooling acts on each channel independently." },
  { id: "gapcode", type: "code", diff: 2,
    stem: "<p><code>x</code> has shape (N, C, H, W). Which expression is global average pooling?</p>",
    options: [
      ["<code>x.mean(dim=(2, 3))</code>", "Correct: averages over H and W, giving (N, C)."],
      ["<code>x.mean(dim=1)</code>", "That averages over channels, giving (N, H, W)."],
      ["<code>x.view(N, -1).mean(1)</code>", "That averages everything into one number per image."],
      ["<code>F.avg_pool2d(x, 2)</code>", "That is local 2×2 pooling, giving (N, C, H/2, W/2)."]
    ], correct: [0],
    explain: "nn.AdaptiveAvgPool2d(1) does the same and keeps a (N, C, 1, 1) shape." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these pooling milestones in chronological order, earliest first.</p>",
    items: ["Neocognitron C-cells average and saturate", "LeNet trainable subsampling", "HMAX argues for MAX pooling", "AlexNet uses overlapping max pooling", "Network in Network introduces global average pooling", "Anti-aliased CNNs (BlurPool)"],
    start: [3, 5, 0, 2, 4, 1],
    explain: "1980 → 1998 → 1999 → 2012 → 2013 → 2019." },
  { id: "alias", type: "single", diff: 2,
    stem: "<p>A feature map contains stripes with a period of exactly 2 pixels. After a stride-2 subsampling, the output is either all ones or all zeros depending on a one-pixel shift. What is this effect called?</p>",
    options: [
      ["Vanishing gradients", "A training problem unrelated to sampling."],
      ["Aliasing: a frequency above the new Nyquist limit folds onto zero frequency", "Correct. Period 2 is ω = π, which maps onto a constant after subsampling."],
      ["Overfitting", "Not related to sampling."],
      ["Dead ReLUs", "Not related to sampling."]
    ], correct: [1],
    explain: "Try the 'stripes, period 2' pattern in the 1D widget." },
  { id: "overlap", type: "numeric", diff: 2,
    stem: "<p>With 3×3 max pooling and stride 2 (overlapping), what is the largest number of output windows a single interior input position can belong to?</p>",
    answer: 4, tol: 0, unit: "windows",
    mistakes: { 9: "That is the case for stride 1.", 1: "That is non-overlapping pooling (stride = window).", 2: "That is per dimension; in 2D it is 2 × 2." },
    explain: "Per dimension a position is covered by at most 2 windows (window 3, stride 2); in 2D that is 2 · 2 = 4." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "invariant", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "\"Max pooling makes CNNs translation invariant.\" Is that right? Give a precise answer.",
    model: `<p>Partly, and only approximately.</p>
<ul>
<li><b>What pooling gives:</b> local tolerance. A max over a k×k window is unchanged if the maximum stays inside the window. Stacked over several stages, plus global pooling at the end, this gives tolerance to moderate shifts for classification.</li>
<li><b>What it breaks:</b> convolutions with stride 1 are exactly equivariant; any layer with stride s is equivariant only to shifts that are multiples of s. A ResNet has total stride 32, so only shifts by multiples of 32 pixels are handled exactly. Other shifts change which phase of the dense response is sampled.</li>
<li><b>Why outputs change:</b> aliasing. Subsampling without low-pass filtering folds high-frequency content into low frequencies, so a 1-pixel shift can produce a different feature map and sometimes a different prediction (Azulay &amp; Weiss).</li>
<li><b>Other leaks:</b> zero padding gives absolute position cues; dense heads after flattening are position-specific.</li>
<li><b>What actually provides most invariance:</b> training data and augmentation covering many positions.</li>
</ul>
<p>Fixes: anti-aliased downsampling (blur before subsampling, Zhang 2019), global average pooling, augmentation, and measuring consistency under shifts. For tasks that need positions (detection, segmentation) we want equivariance, and pooling's loss of position is a cost, handled with skip connections and feature pyramids.</p>`,
    must: ["Distinguishes local tolerance from global invariance", "Explains that stride breaks equivariance except for multiples of the stride", "Mentions aliasing or the empirical 1-pixel sensitivity"],
    nice: ["Global pooling and augmentation as the main sources of invariance", "Zero padding as a position leak", "Anti-aliasing fix"],
    senior: ["Quantifies total stride (e.g. 32)", "Relates to task needs (invariance for classification vs equivariance for dense tasks)"],
    flags: ["Says yes, pooling makes CNNs invariant", "Confuses invariance and equivariance"],
    follow: ["How would you measure shift consistency of a model?", "Why do detection models need feature pyramids?", "Does data augmentation make a model invariant or only accurate on shifted data?"] },
  { id: "aliasmath", code: "M", label: "Derivation", diff: 3,
    prompt: "Explain aliasing in a stride-2 CNN layer with the downsampling formula, show what happens to a period-2 pattern, and describe the fix and its cost.",
    model: `<p>For \\(y[n] = x[2n]\\), the DTFT is \\(Y(e^{j\\omega}) = \\tfrac12\\big[X(e^{j\\omega/2}) + X(e^{j(\\omega/2-\\pi)})\\big]\\). The output spectrum combines the stretched input spectrum with a copy shifted by \\(\\pi\\). Any input energy above \\(\\pi/2\\) (periods shorter than 4 samples) lands on frequencies below the new Nyquist limit, indistinguishable from real low-frequency content.</p>
<p><b>Period-2 pattern:</b> \\(x[n] = \\tfrac12(1 + \\cos(\\pi(n - t)))\\), stripes alternating 1, 0. Subsampling gives \\(x[2n] = \\tfrac12(1 + \\cos(\\pi t))\\): a constant, 1 for even shifts \\(t\\) and 0 for odd ones. A one-pixel shift flips the whole output.</p>
<p><b>Max pooling</b> is a dense max (a nonlinearity that creates high frequencies) followed by subsampling, so it aliases too, though less for isolated peaks. <b>Strided convolution</b> aliases unless its learned kernel happens to be low-pass.</p>
<p><b>Fix:</b> low-pass filter before subsampling. Zhang's BlurPool: MaxPool(stride 1) → blur with a small binomial kernel (\\([1,2,1]/4\\) per axis, or larger) → subsample; for strided convs, Conv(stride 1) → ReLU → Blur → Subsample. <b>Cost:</b> the conv or max now runs at full resolution before subsampling (up to 4× more compute for that layer), plus a cheap fixed depthwise blur. In return, shift consistency improves substantially and ImageNet accuracy usually improves slightly; robustness to small perturbations improves too.</p>`,
    must: ["States the downsampling spectrum formula or the folding idea", "Works the period-2 example", "Blur (low-pass) before subsampling as the fix"],
    nice: ["Explains why max pooling still aliases", "Correct operation order for BlurPool"],
    senior: ["Quantifies the compute cost (dense op before subsampling)", "Mentions effect on accuracy/robustness"],
    flags: ["Blurs after subsampling", "Claims average pooling is perfectly anti-aliased"],
    follow: ["Is average pooling a good anti-aliasing filter? Why or why not?", "How big should the blur kernel be?", "Does a ViT's patchify step alias?"] },
  { id: "choose", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare max pooling, average pooling and strided convolution for downsampling inside a CNN. When would you use each?",
    model: `<ul>
<li><b>Max pooling:</b> parameter-free, keeps the strongest response, good when features are sparse ("is an edge/part present here?"). Gradient goes only to winners. Aliases. Typical today: the 3×3/2 max pool in a ResNet stem, or small classification networks.</li>
<li><b>Average pooling:</b> parameter-free, smooth, partly anti-aliasing, keeps "how much" information; dilutes sparse features. Typical: DenseNet transition layers, global average pooling heads, downsampling shortcut paths in some ResNet variants.</li>
<li><b>Strided convolution:</b> learns the downsampling jointly with feature extraction, merging two layers into one; costs parameters and compute; can alias. The modern default inside backbones (ResNet stages, ConvNeXt downsampling layers, patchify stems).</li>
</ul>
<p><b>Choosing:</b> backbone stages → strided convs (or blur + strided conv where shift consistency matters, e.g. video and medical). Stem → max pool or patchify. Classification head → global average pooling (GeM or attention pooling for retrieval and fine-grained tasks). Dense prediction → downsample less, keep skips or use dilation. On edge devices, pooling is free while strided convs cost MACs, though both reduce later compute by the same factor.</p>`,
    must: ["Correct strengths/weaknesses of each", "Strided conv as modern default inside backbones", "A concrete placement recommendation"],
    nice: ["Sparse features argument for max", "Global pooling variants", "Aliasing affects all three"],
    senior: ["Task-dependent choices (dense prediction, retrieval, video consistency)", "Compute considerations on edge hardware"],
    flags: ["Says one is always best", "Thinks pooling changes the number of channels"],
    follow: ["Why might average pooling be preferred in shortcut paths?", "How would you downsample in a segmentation encoder?", "What is the effect of removing all pooling from VGG?"] },
  { id: "retrieval", code: "S", label: "System design", diff: 3,
    prompt: "A product-matching system embeds catalog images with a ResNet-50 and global average pooling, then finds nearest neighbors. It confuses products that differ only by a small logo or label. How would you change the pooling and the system?",
    model: `<p><b>Diagnosis.</b> GAP averages over all 7×7 positions, so a logo covering one or two cells contributes little; at stride 32 a small logo may barely register at all.</p>
<p><b>Pooling changes:</b></p>
<ul>
<li><b>GeM pooling</b> with learned p (start at 3): emphasizes strong local responses without being as brittle as global max. A standard, cheap fix in retrieval.</li>
<li><b>Regional pooling</b> (R-MAC style): max-pool several regions at multiple scales, normalize and aggregate. Captures small distinctive regions.</li>
<li><b>Attention pooling</b>: learn per-position weights so distinctive regions dominate.</li>
</ul>
<p><b>Resolution:</b> run the backbone at higher input resolution (e.g. 448 instead of 224) or use features from an earlier stage with stride 16, so the logo spans more cells.</p>
<p><b>Training:</b> fine-tune with a metric-learning loss (ArcFace or contrastive, Module 8) using hard negatives that differ only by logo or label. That is where most of the gain usually comes from.</p>
<p><b>Two-stage system:</b> retrieve top-100 with the global embedding, then re-rank with local feature matching (keypoint matching or a cross-attention verifier) that compares details explicitly.</p>
<p><b>Evaluation:</b> build a test set of near-duplicate pairs; track recall@k on hard pairs separately from overall recall, and latency/memory of the index for each embedding change.</p>`,
    must: ["Explains why GAP dilutes small regions", "Proposes GeM / regional / attention pooling", "Mentions resolution or earlier features"],
    nice: ["Metric learning with hard negatives", "Re-ranking with local features"],
    senior: ["Dedicated hard-pair evaluation set", "Index size/latency trade-offs"],
    flags: ["Only proposes a bigger backbone", "Ignores evaluation"],
    follow: ["How would you pick p for GeM?", "What does re-ranking cost at query time?", "The catalog has 50 M items. What changes?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l02",
  setup() {
    Pool.init(); Alias.init(); Moire.init();
    Course.onTheme(Alias.render);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
