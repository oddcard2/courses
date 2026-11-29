/* Lesson 0.2 · Why dense layers fail on images */
(function () {
"use strict";
const { $, css, fmt, sci, svgEl, segInit } = Course.util;

/* ================= parameter cost (log bars) ================= */
const Cost = (function () {
  const st = { R: 224, C: 3, U: 4096, F: 64 };
  const human = (n) => n >= 1e12 ? (n / 1e12).toFixed(1) + " T" : n >= 1e9 ? (n / 1e9).toFixed(1) + " B" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
  const bytes = (n) => { const b = n * 4; return b >= 1e12 ? (b / 1e12).toFixed(1) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e3).toFixed(1) + " KB"; };
  function draw() {
    const { R, C, U, F } = st;
    const d = R * R * C;
    const rows = [
      [`Dense → ${fmt(U)} units`, d * U + U, css("--bad")],
      [`Dense → same-size map (${F} ch)`, d * (R * R * F) + R * R * F, css("--hot")],
      [`Conv 3×3, ${F} filters`, F * (C * 9 + 1), css("--accent")]
    ];
    const svg = $("#svgCost"); svg.innerHTML = "";
    const x0 = 210, x1 = 625, maxDec = 16, sx = (x1 - x0) / maxDec;
    const X = (v) => x0 + Math.max(0, Math.log10(Math.max(v, 1))) * sx;
    for (let k = 0; k <= maxDec; k += 2) {
      svgEl("line", { x1: x0 + k * sx, y1: 18, x2: x0 + k * sx, y2: 170, stroke: css("--line"), "stroke-width": 1 }, svg);
      const t = svgEl("text", { x: x0 + k * sx, y: 188, "text-anchor": "middle" }, svg);
      t.textContent = ["1", "100", "10K", "1M", "100M", "10B", "1T", "100T", "10¹⁶"][k / 2];
    }
    rows.forEach(([label, v, color], i) => {
      const y = 28 + i * 48;
      const lt = svgEl("text", { x: x0 - 10, y: y + 18, "text-anchor": "end" }, svg); lt.textContent = label;
      svgEl("rect", { x: x0, y, width: Math.max(2, X(v) - x0), height: 26, rx: 4, fill: color, "fill-opacity": 0.85 }, svg);
      const inside = X(v) - x0 > 120;
      const vt = svgEl("text", { x: inside ? X(v) - 8 : X(v) + 8, y: y + 18, "text-anchor": inside ? "end" : "start" }, svg);
      vt.textContent = human(v) + " params";
      if (inside) vt.setAttribute("style", `fill:${css("--surface")}`);
    });
    const tt = svgEl("text", { x: x0, y: 205 }, svg); tt.textContent = "parameters (log scale)";
    $("#costInfo").innerHTML = `Input vector length HWC = ${fmt(d)} · dense layer: <b>${human(rows[0][1])}</b> weights = ${bytes(rows[0][1])} in fp32 · same-size dense map: ${sci(rows[1][1])} · conv: <b>${fmt(rows[2][1])}</b> weights · ratio dense / conv ≈ ${sci(Math.round(rows[0][1] / rows[2][1]))}×`;
    $("#costROut").textContent = R;
  }
  function init() {
    $("#costR").addEventListener("input", e => { st.R = +e.target.value; draw(); });
    segInit("costC", 3, v => { st.C = v; draw(); });
    segInit("costU", 4096, v => { st.U = v; draw(); });
    segInit("costF", 64, v => { st.F = v; draw(); });
    draw();
  }
  return { init, draw };
})();

/* ================= shift test ================= */
const Shift = (function () {
  const N = 20, K = 5, P0 = 7;
  const T = [[1,1,1,1,1],[1,0,0,0,0],[1,0,1,1,0],[1,0,1,0,0],[1,0,0,0,0]];
  const m = T.flat().reduce((a, b) => a + b, 0) / (K * K);
  const w = T.map(r => r.map(v => v - m));
  const peak = w.flat().reduce((a, v, i) => a + v * T.flat()[i], 0);
  const st = { dx: 0, dy: 0, aug: false };
  const zeros = () => Array.from({ length: N }, () => new Array(N).fill(0));
  const Wd = zeros(), Wa = zeros();
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) Wd[P0 + a][P0 + b] = w[a][b];
  for (let sy = -3; sy <= 3; sy++) for (let sx = -3; sx <= 3; sx++)
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) Wa[P0 + sy + a][P0 + sx + b] += w[a][b] / 49;
  function input(dx, dy) {
    const X = zeros();
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) X[P0 + dy + a][P0 + dx + b] = T[a][b];
    return X;
  }
  const dot = (A, B) => { let s = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) s += A[i][j] * B[i][j]; return s; };
  function convMap(X) {
    const M = [];
    for (let i = 0; i <= N - K; i++) { M.push([]); for (let j = 0; j <= N - K; j++) { let s = 0; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) s += w[a][b] * X[i + a][j + b]; M[i].push(s / peak); } }
    return M;
  }
  function paint(canvas, f, opts = {}) {
    const g = canvas.getContext("2d"), s = canvas.width / N;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = css("--sunk"); g.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = f(i, j); if (v === null || v === 0) continue;
      if (opts.binary) { g.globalAlpha = 1; g.fillStyle = css("--ink"); }
      else { g.globalAlpha = Math.min(1, Math.abs(v) / (opts.scale || 1)); g.fillStyle = v > 0 ? css("--accent") : css("--bad"); }
      g.fillRect(j * s, i * s, s, s);
    }
    g.globalAlpha = 1; g.strokeStyle = css("--line"); g.lineWidth = 0.5;
    for (let k = 0; k <= N; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, N * s); g.stroke(); g.beginPath(); g.moveTo(0, k * s); g.lineTo(N * s, k * s); g.stroke(); }
    if (opts.box) { g.strokeStyle = css("--hot"); g.lineWidth = 2; g.setLineDash([4, 3]); g.strokeRect(opts.box[1] * s + 1, opts.box[0] * s + 1, K * s - 2, K * s - 2); g.setLineDash([]); }
  }
  function render() {
    const { dx, dy, aug } = st;
    $("#shDxOut").textContent = dx; $("#shDyOut").textContent = dy;
    const X = input(dx, dy), W = aug ? Wa : Wd, M = convMap(X);
    paint($("#shIn"), (i, j) => X[i][j], { binary: true, box: [P0, P0] });
    const wmax = Math.max(...W.flat().map(Math.abs));
    paint($("#shW"), (i, j) => W[i][j], { scale: wmax });
    paint($("#shConv"), (i, j) => { const a = i - 2, b = j - 2; return a >= 0 && b >= 0 && a <= N - K && b <= N - K ? M[a][b] : null; }, { scale: 1 });
    $("#shWCap").textContent = aug ? "Dense weights after training on ±3 px shifts (averaged template)" : "Dense detector weights (one per pixel, template at the training position)";
    const dense = dot(W, X) / peak;
    let best = -Infinity, bi = 0, bj = 0; M.forEach((r, i) => r.forEach((v, j) => { if (v > best) { best = v; bi = i; bj = j; } }));
    const cells = [
      ["Dense detector output", dense.toFixed(2), aug ? "averaged weights" : "1.00 only at the training position"],
      ["Conv response at the pattern", M[P0 + dy][P0 + dx].toFixed(2), "same template, slid everywhere"],
      ["Conv: strongest response", best.toFixed(2), `at x = ${bj + 2}, y = ${bi + 2} (pattern center)`]
    ];
    $("#shRes").innerHTML = cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
    chart();
  }
  function chart() {
    const svg = $("#svgShift"); svg.innerHTML = "";
    const x0 = 60, x1 = 620, y0 = 20, y1 = 160, lo = -0.4, hi = 1.1;
    const X = (dx) => x0 + (dx + 7) / 15 * (x1 - x0), Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    [-0.4, 0, 0.5, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === 0 ? 1.2 : 0.8 }, svg);
      const t = svgEl("text", { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = v.toFixed(1);
    });
    for (let dx = -7; dx <= 8; dx += 3) { const t = svgEl("text", { x: X(dx), y: y1 + 16, "text-anchor": "middle" }, svg); t.textContent = (dx > 0 ? "+" : "") + dx; }
    const tl = svgEl("text", { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle" }, svg); tl.textContent = `horizontal shift in px (vertical shift fixed at ${st.dy})`;
    const series = [
      ["Dense", css("--bad"), dx => dot(Wd, input(dx, st.dy)) / peak, ""],
      ["Dense, trained on shifts", css("--hot"), dx => dot(Wa, input(dx, st.dy)) / peak, "5 4"],
      ["Conv (max over map)", css("--accent"), dx => Math.max(...convMap(input(dx, st.dy)).flat()), ""]
    ];
    series.forEach(([name, color, f, dash], k) => {
      let d = "";
      for (let dx = -7; dx <= 8; dx++) d += (dx === -7 ? "M" : "L") + X(dx).toFixed(1) + "," + Y(f(dx)).toFixed(1);
      svgEl("path", { d, fill: "none", stroke: color, "stroke-width": 2.2, "stroke-dasharray": dash }, svg);
      const lx = x0 + [0, 110, 340][k];
      svgEl("line", { x1: lx, y1: 8, x2: lx + 24, y2: 8, stroke: color, "stroke-width": 2.5, "stroke-dasharray": dash }, svg);
      const t = svgEl("text", { x: lx + 30, y: 12 }, svg); t.textContent = name;
    });
    svgEl("line", { x1: X(st.dx), y1: y0, x2: X(st.dx), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
  }
  function setShift(dx, dy) {
    st.dx = Math.max(-7, Math.min(8, dx)); st.dy = Math.max(-7, Math.min(8, dy));
    $("#shDx").value = st.dx; $("#shDy").value = st.dy; render();
  }
  function init() {
    $("#shDx").addEventListener("input", e => setShift(+e.target.value, st.dy));
    $("#shDy").addEventListener("input", e => setShift(st.dx, +e.target.value));
    $("#shAug").addEventListener("change", e => { st.aug = e.target.checked; render(); });
    $("#shReset").addEventListener("click", () => setShift(0, 0));
    $("#shIn").addEventListener("click", e => {
      const r = e.currentTarget.getBoundingClientRect();
      const j = Math.floor((e.clientX - r.left) / r.width * N), i = Math.floor((e.clientY - r.top) / r.height * N);
      setShift(j - 2 - P0, i - 2 - P0);
    });
    render();
  }
  return { init, render };
})();

/* ================= pixel permutation ================= */
const Perm = (function () {
  const S = 28;
  let seed = 7, perm = null, digits = [];
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function makePerm() {
    const r = rng(seed), p = Array.from({ length: S * S }, (_, i) => i);
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    perm = p;
  }
  function drawDigit(ch) {
    const c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
    g.fillStyle = "#fff"; g.font = "bold 24px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(ch, S / 2, S / 2 + 1);
    const d = g.getImageData(0, 0, S, S).data, a = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) a[i] = d[4 * i];
    return a;
  }
  const permute = (a) => { const o = new Float32Array(a.length); for (let j = 0; j < a.length; j++) o[j] = a[perm[j]]; return o; };
  const unpermute = (a) => { const o = new Float32Array(a.length); for (let j = 0; j < a.length; j++) o[perm[j]] = a[j]; return o; };
  function neighborCorr(a) {
    const xs = [], ys = [];
    for (let y = 0; y < S; y++) for (let x = 0; x < S - 1; x++) { xs.push(a[y * S + x]); ys.push(a[y * S + x + 1]); }
    const mx = xs.reduce((p, q) => p + q, 0) / xs.length, my = ys.reduce((p, q) => p + q, 0) / ys.length;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < xs.length; i++) { const u = xs[i] - mx, v = ys[i] - my; sxy += u * v; sxx += u * u; syy += v * v; }
    return sxy / Math.sqrt(sxx * syy || 1);
  }
  function paint(canvas, a) {
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = S;
    const tg = tmp.getContext("2d"), img = tg.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = a[i]; img.data[4 * i + 3] = 255; }
    tg.putImageData(img, 0, 0);
    const g = canvas.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(tmp, 0, 0, canvas.width, canvas.height);
  }
  function render() {
    const undo = $("#pmUndo").checked;
    const grid = $("#pmGrid");
    if (!grid.children.length) {
      grid.innerHTML = digits.map((_, k) => `<figure><canvas id="pmO${k}" width="168" height="168" aria-label="Original digit"></canvas><figcaption class="figcap">Digit ${k + 1}, original</figcaption></figure><figure><canvas id="pmP${k}" width="168" height="168" aria-label="Permuted digit"></canvas><figcaption class="figcap" id="pmC${k}"></figcaption></figure>`).join("");
    }
    const stats = [];
    digits.forEach((a, k) => {
      const p = permute(a), shown = undo ? unpermute(p) : p;
      paint($("#pmO" + k), a); paint($("#pmP" + k), shown);
      $("#pmC" + k).textContent = undo ? `Digit ${k + 1}, permuted then restored` : `Digit ${k + 1}, same permutation`;
      const exact = unpermute(p).every((v, i) => v === a[i]);
      stats.push(`digit ${k + 1}: neighbor correlation ${neighborCorr(a).toFixed(2)} → ${neighborCorr(shown).toFixed(2)}${exact ? " · restorable exactly" : ""}`);
    });
    $("#pmInfo").innerHTML = `Permutation #${seed - 6} · ` + stats.join(" · ") + ` · correlation between each pixel and its right-hand neighbor`;
  }
  function init() {
    digits = [drawDigit("3"), drawDigit("7")];
    makePerm();
    $("#pmNew").addEventListener("click", () => { seed++; makePerm(); render(); });
    $("#pmUndo").addEventListener("change", render);
    render();
  }
  return { init };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Dense layer cost on an image", "HWC · U weights (+U biases). 224×224×3 → 4,096 units ≈ 617 M weights ≈ 2.5 GB fp32."],
  ["Equivariant vs invariant", "Equivariant: f(Tx) = T f(x), the output moves with the input. Invariant: f(Tx) = f(x)."],
  ["Three priors of convolution", "Locality, weight sharing (stationarity), and the translation equivariance that follows from them."],
  ["Linear + shift-equivariant ⇒ ?", "A (circular) convolution. Column k of W is the impulse response shifted by k: a circulant matrix."],
  ["Fixed pixel permutation experiment", "MLP accuracy unchanged (permutation is absorbed into W₁). CNN accuracy drops: locality is destroyed."],
  ["Locally connected layer", "Local like a conv but no weight sharing. Used by DeepFace on aligned faces where each region differs."],
  ["Dense head as a conv", "Dense on 7×7×512 = 7×7 conv, valid padding. On a 14×14 input it outputs an 8×8 map of predictions."],
  ["VGG-16 parameters", "≈138 M total, ≈124 M in the three dense layers (≈103 M in the first). Global average pooling removed most of them."],
  ["Why ViT and MLP-Mixer can win", "Weaker priors raise the ceiling but need much more data (ViT: JFT-300M pretraining)."],
  ["Patch embedding", "A strided conv with kernel = stride = patch size. ViT still has a locality prior at its input."],
  ["Flatten + dense breaks when…", "…the input size changes. Use global pooling or a fully convolutional head."]
];

/* ================= quiz ================= */
const QS = [
  { id: "params", type: "numeric", diff: 1,
    stem: "<p>A dense layer maps a flattened 32×32×3 image to 1,000 hidden units, with biases. How many parameters does it have?</p>",
    answer: 3073000, tol: 0, unit: "parameters",
    mistakes: { 3072000: "Close: add the 1,000 biases.", 1025000: "You forgot the 3 channels: the input vector has 32·32·3 = 3,072 values.", 1024000: "You forgot the channels and the biases." },
    explain: "3,072 · 1,000 + 1,000 = 3,073,000. A 3×3 conv with 64 filters on the same input has 64 · (27 + 1) = 1,792." },
  { id: "memory", type: "numeric", diff: 2,
    stem: "<p>How much memory do the weights of a dense layer from a 224×224×3 image to 4,096 units take in float32? Answer in GB (10⁹ bytes), two decimals.</p>",
    answer: 2.47, tol: 0.03, unit: "GB",
    mistakes: { 0.62: "That is the number of weights in billions (≈ 0.617 × 10⁹). Each float32 takes 4 bytes.", 2.3: "That is GiB (2³⁰ bytes). The question asks for GB.", 1.23: "That is float16 (2 bytes per weight)." },
    explain: "150,528 · 4,096 ≈ 6.17 × 10⁸ weights · 4 bytes ≈ 2.47 × 10⁹ bytes, before gradients and optimizer state, which roughly triple it during training with Adam." },
  { id: "perm", type: "single", diff: 2,
    stem: "<p>Every image in MNIST is shuffled with the same fixed pixel permutation. You train an MLP and a CNN from scratch on the shuffled data. What happens compared with the original data?</p>",
    options: [
      ["Both lose accuracy, because the images look like noise.", "To the MLP they are not noise: the permutation can be absorbed into its first-layer weights."],
      ["MLP accuracy is unchanged in expectation; CNN accuracy drops noticeably.", "Correct. The MLP's hypothesis class is closed under permutations; the CNN's locality prior no longer matches the data."],
      ["Both are unchanged, because no information is lost.", "No information is lost, but the CNN can no longer exploit local correlations, so it generalizes worse."],
      ["The CNN is unchanged and the MLP drops.", "It is the other way round."]
    ], correct: [1],
    explain: "See M3. The experiment shows that an MLP does not use spatial structure at all, which is exactly the information that makes images learnable from limited data." },
  { id: "equiv", type: "single", diff: 1,
    stem: "<p>Which equation defines translation <em>equivariance</em> of a feature extractor \\(f\\) with respect to a shift \\(T\\)?</p>",
    options: [
      ["\\(f(Tx) = f(x)\\)", "That is invariance: the output does not change at all."],
      ["\\(f(Tx) = T f(x)\\)", "Correct. Shifting the input shifts the output by the same amount."],
      ["\\(T f(x) = f(x)\\)", "That says the output itself is shift-invariant, which is a property of the output, not of f."],
      ["\\(f(Tx) = T^{-1} f(x)\\)", "The output moves in the same direction as the input, not the opposite one."]
    ], correct: [1],
    explain: "Convolutions are equivariant; global pooling on top makes the result invariant." },
  { id: "priors", type: "multi", diff: 2,
    stem: "<p>Which properties does a standard convolution layer build in that a dense layer does not? Select all that apply.</p>",
    options: [
      ["Locality: each output depends on a small neighborhood.", "True."],
      ["Weight sharing across positions.", "True."],
      ["Translation equivariance.", "True; it follows from weight sharing (see M2)."],
      ["Rotation equivariance.", "False. A rotated input gives a differently rotated response; rotation needs group convolutions or augmentation."],
      ["Invariance to the order of the pixels.", "False. That is the MLP's property, and the reason it ignores structure."]
    ], correct: [0, 1, 2],
    explain: "Each prior removes parameters and helps when the data obeys it." },
  { id: "theorem", type: "single", diff: 3,
    stem: "<p>A linear layer \\(y = Wx\\) on length-\\(n\\) signals commutes with the circular shift: \\(WT = TW\\). What must \\(W\\) be?</p>",
    options: [
      ["A diagonal matrix", "Diagonal matrices commute with shifts only when all diagonal entries are equal (a scaled identity)."],
      ["A circulant matrix, i.e. a circular convolution", "Correct. Each column is the impulse response h = We₀ shifted by its index."],
      ["An orthogonal matrix", "Most orthogonal matrices do not commute with T."],
      ["Any matrix; linearity is enough", "A general dense matrix has n² free entries and does not commute with T."]
    ], correct: [1],
    explain: "Equivariance alone forces weight sharing. Locality then restricts h to a small kernel." },
  { id: "vgg", type: "single", diff: 2,
    stem: "<p>Roughly what share of VGG-16's ≈138 M parameters sit in its three dense layers?</p>",
    options: [
      ["About 10%", "The dense layers dominate, not the convolutions."],
      ["About 50%", "Higher than that: the first dense layer alone has ≈103 M weights."],
      ["About 90%", "Correct: ≈124 M of ≈138 M."],
      ["Over 99%", "The 13 conv layers still hold ≈15 M parameters."]
    ], correct: [2],
    explain: "This is why global average pooling (Network in Network, GoogLeNet, ResNet) was such a large saving." },
  { id: "fcconv", type: "numeric", diff: 2,
    stem: "<p>A dense layer on a 7×7×512 feature map is rewritten as an equivalent 7×7 convolution (stride 1, no padding). You now feed a 14×14×512 map. What is the output's spatial size (one side)?</p>",
    answer: 8, tol: 0, unit: "positions per side",
    mistakes: { 2: "That would be stride 7. The rewritten conv has stride 1.", 14: "That needs “same” padding; the rewritten conv has none.", 1: "The 1×1 output only happens for a 7×7 input." },
    explain: "14 − 7 + 1 = 8, so an 8×8 grid of classifier outputs, computed in one pass. This is the idea behind OverFeat and FCN." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>A trained MLP computes <code>h = relu(x.reshape(B, -1) @ W1 + b1)</code> with <code>W1</code> of shape (3072, 512). Inputs are shuffled with <code>x_s = x.reshape(B, -1)[:, perm]</code>. Which first-layer weights give identical outputs on <code>x_s</code>?</p><pre>perm = np.random.permutation(3072)\nx_s  = x.reshape(B, -1)[:, perm]\nW1_s = ???</pre>",
    options: [
      ["<code>W1[perm, :]</code>", "Correct. x_s @ W1[perm] = Σⱼ x[perm[j]] · W1[perm[j]] = x @ W1."],
      ["<code>W1[np.argsort(perm), :]</code>", "That applies the inverse permutation to the rows, which pairs each input with the wrong weights."],
      ["<code>W1[:, perm]</code>", "The columns index the 512 hidden units; perm has 3,072 entries, so this does not even have the right shape."],
      ["None: shuffling destroys information the MLP needs.", "No information is lost; the permutation is invertible and absorbed by the weights."]
    ], correct: [0],
    explain: "Row j of the new weights must belong to the input that now sits at position j, which is input perm[j]." },
  { id: "deepface", type: "single", diff: 2,
    stem: "<p>DeepFace (2014) used <em>locally connected</em> layers (local receptive fields, but no weight sharing) in its upper layers. Why was that a reasonable choice?</p>",
    options: [
      ["Locally connected layers have fewer parameters than convolutions.", "They have many more: a separate kernel at every position."],
      ["Faces were aligned, so each region has different statistics, and 4 M training images could support the extra parameters.", "Correct. Position-specific features help when position carries meaning and data is plentiful."],
      ["They are translation equivariant, which faces need.", "Without weight sharing they are not equivariant."],
      ["Convolutions cannot be trained on faces.", "They can; later face models are fully convolutional."]
    ], correct: [1],
    explain: "A good example of dropping a prior on purpose when the data violates it and there is enough data to pay for it." },
  { id: "vit", type: "single", diff: 2,
    stem: "<p>ViT and MLP-Mixer have weaker image priors than CNNs. What does the evidence from those papers say?</p>",
    options: [
      ["They beat CNNs at every dataset size.", "On ImageNet-1k alone, without tricks, they trail CNNs."],
      ["They match or beat CNNs only with very large pretraining datasets; with less data, CNNs win.", "Correct. Weak priors need more data to learn what convolution assumes."],
      ["They never reach CNN accuracy.", "With JFT-300M or similar pretraining they do."],
      ["Their advantage comes from having more parameters per layer only.", "Model size matters, but the key interaction is with data scale."]
    ], correct: [1],
    explain: "DeiT later closed much of the gap on ImageNet-1k with augmentation and distillation, but the trade-off between priors and data remains." },
  { id: "history", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Rosenblatt's perceptron", "Minsky &amp; Papert's <em>Perceptrons</em>", "Backpropagation popularized (Rumelhart, Hinton &amp; Williams)", "LeCun compares fully connected and weight-shared networks on digits", "Network in Network replaces dense heads with global average pooling", "MLP-Mixer"],
    start: [3, 0, 5, 2, 1, 4],
    explain: "1958 → 1969 → 1986 → 1989 → 2013 → 2021." },
  { id: "problems", type: "multi", diff: 2,
    stem: "<p>Which are real problems with flatten + dense layers on images? Select all that apply.</p>",
    options: [
      ["Parameters grow with H·W·C times the number of units.", "True."],
      ["The model only accepts one input size.", "True: the weight matrix is tied to the flattened length."],
      ["A pattern learned at one position is not reused at others.", "True: no weight sharing."],
      ["A dense layer cannot represent a convolution.", "False. A convolution is a special (sparse, tied) dense matrix; the dense layer just has to learn it."],
      ["Dense layers cannot be trained with backpropagation on images.", "False. They train fine; they generalize poorly."]
    ], correct: [0, 1, 2],
    explain: "The issue is not expressiveness but sample efficiency, memory and flexibility." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "junior", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A junior engineer proposes a 3-layer MLP on 512×512 RGB images for a 20-class problem with 10,000 labeled images. Explain why that is a poor choice, with numbers, and what you would do instead.",
    model: `<p>Three problems, in order of severity.</p>
<ol>
<li><b>Parameters and memory.</b> The flattened input has 512·512·3 ≈ 786 K values. Even 1,024 hidden units means ≈ 805 M weights in the first layer, 3.2 GB in float32, about 10 GB with Adam state, for a model that sees 10,000 images. That is 80,000 parameters per training example.</li>
<li><b>No reuse across positions.</b> Each weight is tied to one pixel, so a feature learned for an object in one place does not transfer to another. The model needs examples at every position, or heavy shift augmentation, which it still has to fit with separate weights.</li>
<li><b>No use of spatial structure.</b> An MLP performs identically on images whose pixels are shuffled by a fixed permutation, which shows it ignores neighborhood relationships, the main regularity in images.</li>
</ol>
<p>Instead: a CNN (ResNet or EfficientNet) or a small ViT, <b>pretrained</b> on ImageNet and fine-tuned, with augmentation. The conv layers share weights (a 3×3, 64-filter layer has 1,792 parameters regardless of image size), are equivariant, and global pooling gives invariance. With 10,000 images, pretraining matters more than the architecture choice. I would also check whether 512×512 is needed or whether 224–384 preserves the relevant detail, since compute grows with the area.</p>`,
    must: ["Quantifies first-layer parameters or memory", "Explains lack of weight sharing / equivariance", "Recommends a convolutional (or pretrained) model"],
    nice: ["Mentions the permutation argument / no use of spatial structure", "Relates parameters to dataset size (overfitting)", "Mentions global pooling for invariance"],
    senior: ["Says pretraining matters most at 10K images", "Questions the input resolution and its compute cost"],
    flags: ["Says MLPs “cannot learn” images", "Only argues about compute speed", "No numbers at all"],
    follow: ["Could the MLP work if you had 100 M images? What would change?", "Where do dense layers still appear in your proposed model?", "How would you decide between 224 and 512 input resolution?"] },
  { id: "proof", code: "M", label: "Derivation", diff: 3,
    prompt: "Prove that a linear map on length-n signals that commutes with the circular shift is a circular convolution. What changes if you also require locality?",
    model: `<p>Let \\(T\\) be the circular shift, \\((Tx)_i = x_{i-1 \\bmod n}\\), and let \\(W\\) satisfy \\(WT = TW\\). Define the impulse response \\(h = We_0\\). Since \\(e_k = T^k e_0\\):</p>
<p>\\(We_k = WT^k e_0 = T^k We_0 = T^k h\\), using \\(WT^k = T^k W\\) (by induction from \\(WT = TW\\)).</p>
<p>So the \\(k\\)-th column of \\(W\\) is \\(h\\) circularly shifted by \\(k\\): \\(W_{ik} = h_{(i-k) \\bmod n}\\). For any \\(x = \\sum_k x_k e_k\\), \\((Wx)_i = \\sum_k h_{(i-k) \\bmod n}\\, x_k = (h \\circledast x)_i\\), a circular convolution. The converse holds too: every circular convolution commutes with \\(T\\). Equivariance reduces \\(n^2\\) free parameters to \\(n\\).</p>
<p><b>Locality</b> adds \\(h_j = 0\\) unless \\(|j| \\le r\\), so the kernel has \\(2r+1\\) parameters: the small-kernel convolution used in CNNs. Equivariance gives weight sharing; locality gives the small kernel. On finite images with zero padding, the circular assumption fails at the borders, which is exactly where real CNNs lose exact equivariance. In the Fourier basis, circulant matrices are diagonal, which is the convolution theorem from the other side.</p>`,
    must: ["Defines the impulse response h = We₀", "Shows column k equals T^k h (uses WT^k = T^kW)", "Concludes circular convolution / circulant"],
    nice: ["States the converse", "Explains what locality adds (small kernel)", "Notes n² → n parameters"],
    senior: ["Connects to the Fourier diagonalization / convolution theorem", "Notes borders and zero padding break the circular assumption", "Mentions group convolutions as the generalization"],
    flags: ["Assumes the answer (starts from a convolution)", "Confuses equivariance with invariance"],
    follow: ["What does a linear map that commutes with rotations by 90° look like?", "Why do strided convolutions break this result?", "Is a ReLU network built from such layers still equivariant?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare a dense layer, a locally connected layer, a convolution and self-attention in terms of inductive bias. Give one situation where you would deliberately choose each of the two less common ones.",
    model: `<ul>
<li><b>Dense:</b> no spatial prior. Every output sees every input with its own weight; permutation-agnostic; parameters ∝ input size × outputs.</li>
<li><b>Locally connected:</b> locality but no weight sharing. Each position has its own kernel, so it is not equivariant; parameters ∝ positions × kernel size × channels.</li>
<li><b>Convolution:</b> locality + sharing ⇒ translation equivariance; parameters independent of image size. The strongest prior and the most data-efficient when images are stationary.</li>
<li><b>Self-attention:</b> global, content-dependent mixing with shared projections; permutation-equivariant without positional encodings, so position is supplied by learned or relative encodings. Weak locality prior; quadratic cost in tokens; needs more data or distillation.</li>
</ul>
<p><b>Locally connected</b>: aligned inputs where each region has different statistics and data is plentiful. DeepFace used it on 4 M aligned faces; it also fits fixed-camera scenes or standardized document templates, where "top-left" means something.</p>
<p><b>Self-attention</b>: when long-range relationships matter and data is large, e.g. relating distant parts of a scene or a document, multi-modal fusion with text tokens, or as the global stage on top of a convolutional stem (hybrid models). With limited data I would start convolutional or hybrid.</p>
<p>The senior point is the trade: each prior removes parameters and data needs when the data obeys it, and caps performance when it does not.</p>`,
    must: ["Correct locality/sharing/equivariance status for all four", "A sensible use case for locally connected layers", "A sensible use case for self-attention"],
    nice: ["Parameter scaling for each", "Mentions positional encodings for attention", "Mentions quadratic cost"],
    senior: ["Frames everything as a data vs prior trade-off", "Mentions hybrids (conv stem + attention)"],
    flags: ["Claims attention is translation equivariant regardless of positional encoding", "Says locally connected = convolution"],
    follow: ["How many parameters does a locally connected 3×3 layer on a 56×56×64 map with 64 outputs have?", "Why does ViT need so much data?", "How would you add a little position information to a CNN?"] },
  { id: "sizes", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your model is a CNN backbone followed by flatten and two dense layers. It was trained on 640×480 frames. A new camera produces 1920×1080 frames, and the model crashes with a shape error. A colleague proposes resizing all frames to 640×480. Discuss the problem and better options.",
    model: `<p><b>Why it crashes:</b> flatten makes the dense weight matrix depend on the backbone's output size, which depends on the input size. A different input produces a different flattened length.</p>
<p><b>Resizing works but has costs:</b> 1920×1080 is 16:9 and 640×480 is 4:3, so a plain resize distorts shapes, and downscaling by 3× loses small objects. Letterboxing keeps the aspect ratio but wastes pixels. It is a reasonable first fix if objects are large.</p>
<p><b>Better architectural fix:</b> replace flatten + dense with global average pooling + dense (classification), or convert the dense layers to convolutions (dense prediction). The model then accepts any size. Caveats: objects now appear at a different scale relative to the receptive field, and statistics shift, so evaluate on new-camera data and fine-tune with mixed resolutions. If small objects matter, tile the high-resolution frame instead of shrinking it.</p>
<p><b>Also check:</b> camera differences beyond size (color, lens distortion, compression), and latency: 1920×1080 has 6.75× the pixels, so conv compute grows by the same factor.</p>`,
    must: ["Explains flatten ties dense weights to input size", "Names global average pooling or a fully convolutional head", "Mentions aspect-ratio distortion or small-object loss when resizing"],
    nice: ["Letterboxing / tiling options", "Scale mismatch relative to receptive field", "Fine-tuning on the new camera"],
    senior: ["Mentions compute growth (≈6.75× pixels)", "Treats the new camera as a domain shift beyond size"],
    flags: ["Only proposes resizing", "Suggests retraining from scratch without diagnosing the cause"],
    follow: ["After switching to global pooling, accuracy on 1920×1080 drops. Why?", "How would you handle objects that are 20 px tall in the 1080p frame?", "What is the latency impact and how would you reduce it?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l02",
  setup() {
    Cost.init(); Shift.init(); Perm.init();
    Course.onTheme(() => { Cost.draw(); Shift.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
