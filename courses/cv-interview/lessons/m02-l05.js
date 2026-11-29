/* Lesson 2.5 · What CNNs learn */
(function () {
"use strict";
const { $, css, segInit } = Course.util;

function hexRGB(h) {
  h = h.trim();
  if (h.startsWith("rgb")) return h.match(/\d+/g).slice(0, 3).map(Number);
  if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
}

/* ================= Gabor figure ================= */
function drawGabors() {
  const cv = $("#gbFig"), g = cv.getContext("2d"), P = 48, pad = 4;
  const img = g.createImageData(cv.width, cv.height);
  g.clearRect(0, 0, cv.width, cv.height);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) {
    const idx = r * 8 + c, colorBlob = idx % 5 === 3, theta = (idx * 0.39 + rnd() * 0.3) % Math.PI;
    const freq = [0.09, 0.14, 0.2, 0.28][(idx + r) % 4], phase = rnd() * Math.PI * 2, sig = colorBlob ? 9 : 7 + rnd() * 3;
    const opp = [[1, -0.6, -0.4], [-0.5, 0.9, -0.4], [-0.3, -0.3, 1]][idx % 3];
    for (let y = 0; y < P - pad; y++) for (let x = 0; x < P - pad; x++) {
      const dx = x - (P - pad) / 2, dy = y - (P - pad) / 2;
      const env = Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig));
      const Y = 2 + r * 52 + y, XX = c * 52 + 2 + x;
      const o = 4 * (Y * cv.width + XX);
      let rgb;
      if (colorBlob) { const v = env * Math.cos(Math.sqrt(dx * dx + dy * dy) * 0.12); rgb = opp.map(k => 128 + 120 * k * v); }
      else { const xr = dx * Math.cos(theta) + dy * Math.sin(theta); const v = env * Math.cos(2 * Math.PI * freq * xr + phase); rgb = [128 + 120 * v, 128 + 120 * v, 128 + 120 * v]; }
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/* ================= receptive field explorer ================= */
const RF = (function () {
  // name, k, stride, pad
  const NETS = [
    [["conv1", 11, 4, 0], ["pool1", 3, 2, 0], ["conv2", 5, 1, 2], ["pool2", 3, 2, 0], ["conv3", 3, 1, 1], ["conv4", 3, 1, 1], ["conv5", 3, 1, 1], ["pool5", 3, 2, 0]],
    [["conv1", 7, 2, 0], ["pool1", 3, 2, 0], ["conv2", 5, 2, 1], ["pool2", 3, 2, 0], ["conv3", 3, 1, 1], ["conv4", 3, 1, 1], ["conv5", 3, 1, 1], ["pool5", 3, 2, 0]]
  ];
  const IN = 227, S = 2;
  let net = 0, layer = 6, ux = 113, uy = 113, scene = null;
  function walk(n) {
    let r = 1, j = 1, c = 0, size = IN; const out = [];
    NETS[n].forEach(([name, k, s, p]) => {
      r = r + (k - 1) * j; c = c + ((k - 1) / 2 - p) * j; j = j * s;
      size = Math.floor((size + 2 * p - k) / s) + 1;
      out.push({ name, k, s, p, r, j, c, size });
    });
    return out;
  }
  function drawScene() {
    const cv = document.createElement("canvas"); cv.width = cv.height = IN * S;
    const g = cv.getContext("2d"); g.scale(S * IN / 256, S * IN / 256);
    let gr = g.createLinearGradient(0, 0, 0, 170); gr.addColorStop(0, "#5d8fd6"); gr.addColorStop(1, "#bcd5ef");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 170);
    g.fillStyle = "#f5d36b"; g.beginPath(); g.arc(52, 48, 22, 0, 7); g.fill();
    g.fillStyle = "#fff"; [[150, 40, 16], [168, 34, 20], [188, 42, 15]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    gr = g.createLinearGradient(0, 160, 0, 256); gr.addColorStop(0, "#6aa84f"); gr.addColorStop(1, "#3f7a32");
    g.fillStyle = gr; g.fillRect(0, 160, 256, 96);
    g.fillStyle = "#b03a2e"; g.fillRect(118, 112, 84, 66);
    g.fillStyle = "#6e2a22"; g.beginPath(); g.moveTo(110, 114); g.lineTo(160, 76); g.lineTo(210, 114); g.closePath(); g.fill();
    g.fillStyle = "#f4efe6"; g.fillRect(150, 140, 20, 38); g.fillRect(128, 124, 14, 12); g.fillRect(178, 124, 14, 12);
    g.fillStyle = "#6b4a2b"; g.fillRect(58, 130, 10, 46);
    g.fillStyle = "#2f6b2a"; g.beginPath(); g.arc(63, 118, 26, 0, 7); g.fill();
    g.fillStyle = "#e8c547"; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(20 + i * 13, 216 + 10 * Math.sin(i * 1.7), 3, 0, 7); g.fill(); }
    return cv;
  }
  function snap(L, px) {
    const i = Math.max(0, Math.min(L.size - 1, Math.round((px - L.c) / L.j)));
    return { i, center: L.c + i * L.j };
  }
  function render() {
    if (!scene) scene = drawScene();
    const W = walk(net), L = W[layer];
    const sx = snap(L, ux), sy = snap(L, uy);
    const g = $("#rfCv").getContext("2d");
    g.clearRect(0, 0, IN * S, IN * S);
    g.drawImage(scene, 0, 0);
    g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, 0, IN * S, IN * S);
    const x0 = (sx.center - (L.r - 1) / 2) * S, y0 = (sy.center - (L.r - 1) / 2) * S, w = L.r * S;
    g.save(); g.beginPath(); g.rect(x0, y0, w, w); g.clip(); g.drawImage(scene, 0, 0); g.restore();
    if ($("#rfErf").checked) {
      const cx = (sx.center + 0.5) * S, cy = (sy.center + 0.5) * S, rad = w * 0.32;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, "rgba(255,196,64,0.65)"); gr.addColorStop(0.6, "rgba(255,196,64,0.25)"); gr.addColorStop(1, "rgba(255,196,64,0)");
      g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, 2 * rad, 2 * rad);
    }
    if (L.j >= 8) {
      g.fillStyle = "rgba(255,255,255,0.8)";
      for (let a = 0; a < L.size; a++) for (let b = 0; b < L.size; b++) {
        const px = (L.c + a * L.j + 0.5) * S, py = (L.c + b * L.j + 0.5) * S;
        if (px >= 0 && py >= 0 && px <= IN * S && py <= IN * S) { g.beginPath(); g.arc(px, py, 1.6, 0, 7); g.fill(); }
      }
    }
    g.lineWidth = 3; g.strokeStyle = "#ffffff"; g.strokeRect(x0, y0, w, w);
    g.lineWidth = 1.5; g.strokeStyle = "#1a1a1a"; g.strokeRect(x0 + 2, y0 + 2, w - 4, w - 4);
    g.fillStyle = "#ffcc33"; g.strokeStyle = "#1a1a1a"; g.lineWidth = 1.5;
    g.beginPath(); g.arc((sx.center + 0.5) * S, (sy.center + 0.5) * S, 5, 0, 7); g.fill(); g.stroke();
    // table
    $("#rfTable").innerHTML = `<thead><tr><th>Layer</th><th class="num">k / s</th><th class="num">Size</th><th class="num">RF</th><th class="num">Jump</th></tr></thead><tbody>` +
      W.map((l, i) => `<tr data-i="${i}" class="${i === layer ? "hl" : ""}"><td>${l.name}</td><td class="num">${l.k} / ${l.s}</td><td class="num">${l.size}×${l.size}</td><td class="num">${l.r}</td><td class="num">${l.j}</td></tr>`).join("") + `</tbody>`;
    $("#rfTable").querySelectorAll("tr[data-i]").forEach(tr => tr.addEventListener("click", () => { layer = +tr.dataset.i; setLayer(layer); render(); }));
    const lo = v => Math.max(0, v), hi = v => Math.min(IN - 1, v);
    const xa = sx.center - (L.r - 1) / 2, ya = sy.center - (L.r - 1) / 2;
    const vis = (hi(xa + L.r - 1) - lo(xa) + 1) * (hi(ya + L.r - 1) - lo(ya) + 1);
    $("#rfInfo").innerHTML = `${["AlexNet", "ZFNet"][net]} ${L.name}: receptive field <b>${L.r}×${L.r}</b> px, jump <b>${L.j}</b> px, ${L.size}×${L.size} units · unit (${sx.i}, ${sy.i}) centered at pixel (${sx.center}, ${sy.center}) · <b>${(100 * vis / (L.r * L.r)).toFixed(0)}%</b> of its field lies inside the image, covering ${(100 * vis / (IN * IN)).toFixed(0)}% of the image`;
  }
  let setLayer = () => {};
  function init() {
    segInit("rfNet", 0, v => { net = v; render(); });
    setLayer = segInit("rfLayer", layer, v => { layer = v; render(); });
    $("#rfErf").addEventListener("change", render);
    const cv = $("#rfCv");
    cv.addEventListener("click", e => {
      const b = cv.getBoundingClientRect();
      ux = (e.clientX - b.left) / b.width * IN; uy = (e.clientY - b.top) / b.height * IN; render();
    });
    render();
  }
  return { init };
})();

/* ================= occlusion vs gradient ================= */
const Occ = (function () {
  const N = 32, K = 7, Z = 6;
  const PAT = [
    "0000000",
    "0100010",
    "0100010",
    "0000000",
    "1000001",
    "0111110",
    "0000000"];
  const T = PAT.map(r => r.split("").map(Number));
  const mean = T.flat().reduce((a, v) => a + v, 0) / (K * K);
  const Wt = T.map(r => r.map(v => v - mean));
  const BG = 0.15, FG = 0.9;
  const PERFECT = Wt.flat().reduce((a, w, i) => a + w * (T.flat()[i] ? FG : BG), 0);
  const BIAS = -0.35 * PERFECT, NORM = PERFECT + BIAS;
  let scene = 0, size = 5, valIdx = 0, imgs = null;
  function makeImages() {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const base = () => Array.from({ length: N }, () => Array.from({ length: N }, () => BG + (rnd() - 0.5) * 0.08));
    const put = (im, r0, c0) => { for (let r = 0; r < K; r++) for (let c = 0; c < K; c++) if (T[r][c]) im[r0 + r][c0 + c] = FG + (rnd() - 0.5) * 0.06; };
    const a = base(); put(a, 12, 13);
    const b = base(); put(b, 5, 4); put(b, 19, 21);
    const c = base(); put(c, 13, 6);
    for (let r = 3; r < 29; r++) c[r][24] = FG;                  // vertical bar
    for (let k = 0; k < 9; k++) c[4 + k][14 + k] = FG;          // diagonal
    for (let k = 0; k < 4; k++) { c[25][16 + k] = FG; c[26][16 + k] = FG; } // blob
    c[5][27] = FG; c[5][29] = FG;                                 // two dots, like eyes without a mouth
    return [a, b, c];
  }
  function score(im) {
    let best = -Infinity, br = 0, bc = 0;
    for (let r = 0; r <= N - K; r++) for (let c = 0; c <= N - K; c++) {
      let s = BIAS;
      for (let i = 0; i < K; i++) { const row = im[r + i], w = Wt[i]; for (let j = 0; j < K; j++) s += w[j] * row[c + j]; }
      if (s > best) { best = s; br = r; bc = c; }
    }
    return { s: Math.max(0, best) / NORM, raw: best, r: br, c: bc };
  }
  const sat = () => $("#ocSat").checked;
  const out = (sn) => sat() ? 1 / (1 + Math.exp(-10 * (sn - 0.3))) : sn;
  function render() {
    if (!imgs) imgs = makeImages();
    const im = imgs[scene], v = [BG, 0.5, 1.0][valIdx];
    const sc = score(im), y0 = out(sc.s);
    // occlusion map
    const occ = Array.from({ length: N }, () => new Float32Array(N));
    const h = Math.floor(size / 2), copy = im.map(r => r.slice());
    let maxDrop = 0, minDrop = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      for (let i = r - h; i <= r + h; i++) if (i >= 0 && i < N) for (let j = c - h; j <= c + h; j++) if (j >= 0 && j < N) copy[i][j] = v;
      const d = y0 - out(score(copy).s);
      occ[r][c] = d; maxDrop = Math.max(maxDrop, d); minDrop = Math.min(minDrop, d);
      for (let i = r - h; i <= r + h; i++) if (i >= 0 && i < N) for (let j = c - h; j <= c + h; j++) if (j >= 0 && j < N) copy[i][j] = im[i][j];
    }
    // gradient map: dy/dx = dy/ds_n * (1/PERFECT) * w at the argmax window (if ReLU active)
    const grad = Array.from({ length: N }, () => new Float32Array(N));
    let gmax = 0;
    if (sc.raw > 0) {
      const yy = out(sc.s), dyds = sat() ? 10 * yy * (1 - yy) : 1;
      for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const gv = dyds * Wt[i][j] / NORM; grad[sc.r + i][sc.c + j] = gv; gmax = Math.max(gmax, Math.abs(gv)); }
    }
    const gScale = Math.max(...Wt.flat().map(Math.abs)) / NORM;
    const pos = hexRGB(css("--accent")), neg = hexRGB(css("--hot"));
    paint("#ocIn", (r, c) => { const g = Math.round(255 * Math.min(1, im[r][c])); return [g, g, g]; });
    const tint = (r, c, val, scale) => {
      const g = 255 * (0.25 + 0.3 * im[r][c]), t = Math.min(1, Math.abs(val) / scale), col = val >= 0 ? pos : neg;
      return [0, 1, 2].map(k => g + (col[k] - g) * t);
    };
    paint("#ocOcc", (r, c) => tint(r, c, occ[r][c], 1));
    paint("#ocGrad", (r, c) => tint(r, c, grad[r][c], gScale));
    // box on input
    const cv = $("#ocIn"), g = cv.getContext("2d");
    if (sc.raw > 0) { g.strokeStyle = "#ffcc33"; g.lineWidth = 2; g.strokeRect(sc.c * Z + 1, sc.r * Z + 1, K * Z - 2, K * Z - 2); }
    const notes = [
      "One face: occlusion and gradient agree on where the evidence is.",
      "Two identical faces: max pooling keeps whichever matches best. Covering either face leaves the other, so the score hardly drops anywhere; the gradient flows only to the winning copy.",
      "Clutter: the bar, the diagonal and the two lone dots partly match the template but lose the max, so neither method credits them."
    ][scene];
    $("#ocInfo").innerHTML = `output y = <b>${y0.toFixed(3)}</b>${sat() ? " (sigmoid)" : " (1 ≈ perfect match)"} · largest occlusion drop <b>${maxDrop.toFixed(3)}</b>${minDrop < -0.005 ? `, largest increase <b>${(-minDrop).toFixed(3)}</b>` : ""} · largest |gradient| <b>${gmax.toExponential(1)}</b> (${(100 * gmax / gScale).toFixed(0)}% of the non-saturated maximum) · ${notes}`;
  }
  function paint(sel, f) {
    const g = $(sel).getContext("2d");
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = f(r, c); g.fillStyle = `rgb(${p[0] | 0},${p[1] | 0},${p[2] | 0})`; g.fillRect(c * Z, r * Z, Z, Z); }
  }
  function init() {
    segInit("ocScene", 0, v => { scene = v; render(); });
    segInit("ocSize", 5, v => { size = v; render(); });
    segInit("ocVal", 0, v => { valIdx = v; render(); });
    $("#ocSat").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Receptive field recursion", "r_l = r_{l−1} + (k_l − 1)·j_{l−1}; j_l = j_{l−1}·s_l. Start r = j = 1."],
  ["AlexNet receptive fields", "conv1 11, pool1 19, conv2 51, pool2 67, conv3 99, conv4 131, conv5 163, pool5 195. Jump after pool5: 32."],
  ["Effective receptive field", "Gradient influence is roughly Gaussian, concentrated in the center. Grows like √n while the theoretical field grows like n."],
  ["Feature hierarchy", "Edges and color blobs → corners and textures → patterns → object parts → whole objects. More invariance higher up."],
  ["ZFNet fix", "conv1 11×11 stride 4 → 7×7 stride 2 (and stride 2 in conv2): fewer dead filters, less aliasing. 14.8% top-5 test (ensemble)."],
  ["Deconvnet", "Backward through transposed filters, unpooling with recorded max switches, ReLU on the backward signal."],
  ["Gradient saliency", "|∂y_c/∂x|, max over color channels. One backward pass. Noisy; blind where the output saturates."],
  ["ReLU backward rules", "Backprop: [f > 0]·R. Deconvnet: [R > 0]·R. Guided backprop: [f > 0]·[R > 0]·R."],
  ["Occlusion", "Score drop when a patch is replaced by v. One forward pass per position; depends on patch size and v; misses redundant evidence."],
  ["Activation maximization", "argmax_x S(x) − λR(x). Use the unnormalized score. Needs priors (blur, jitter, frequency) or it finds adversarial noise."],
  ["Network Dissection", "Threshold at the top 0.5% of activations, IoU with pixel-labeled concepts; detector if IoU > 0.04."],
  ["Sanity checks", "Randomize weights or labels: a faithful map must change. Gradients and Grad-CAM pass; guided backprop fails."]
];

/* ================= questions ================= */
const QS = [
  { id: "rf3", type: "numeric", diff: 1,
    stem: "<p>Three 3×3 convolutions with stride 1 are stacked. What is the receptive field (one side) of a unit in the third layer?</p>",
    answer: 7, tol: 0, unit: "pixels",
    mistakes: { 9: "That would be 3 × 3. Each layer adds k − 1 = 2, starting from 1: 1 + 2 + 2 + 2.", 6: "Start from r₀ = 1: 1 + 3 · 2 = 7.", 27: "Receptive fields add, they do not multiply, when strides are 1." },
    explain: "r = 1 + 3 · (3 − 1) = 7, the same as one 7×7 layer. This is VGG's argument." },
  { id: "rf5", type: "numeric", diff: 2,
    stem: "<p>AlexNet: conv1 (11×11, stride 4), max pool (3×3, stride 2), conv2 (5×5, stride 1). What is the receptive field of a conv2 unit?</p>",
    answer: 51, tol: 0, unit: "pixels",
    mistakes: { 19: "That is after the first pooling layer. Add conv2: (5 − 1) · 8.", 35: "After pooling the jump is 4 · 2 = 8, not 4: 19 + 4 · 8 = 51.", 27: "That is the spatial size of conv2's output map, not its receptive field." },
    explain: "conv1: r = 11, j = 4. pool1: r = 11 + 2·4 = 19, j = 8. conv2: r = 19 + 4·8 = 51." },
  { id: "jump", type: "numeric", diff: 1,
    stem: "<p>In AlexNet the strides are 4 (conv1), 2 (pool1), 1 (conv2), 2 (pool2), 1, 1, 1 (conv3–5) and 2 (pool5). How many input pixels apart are neighboring pool5 units?</p>",
    answer: 32, tol: 0, unit: "pixels",
    mistakes: { 16: "That is the jump before pool5.", 13: "Strides multiply: 4 · 2 · 2 · 2." },
    explain: "4 · 2 · 1 · 2 · 1 · 1 · 1 · 2 = 32. The 6×6 pool5 grid covers the image in 32-pixel steps." },
  { id: "erf", type: "single", diff: 2,
    stem: "<p>Why is a unit's effective receptive field smaller than its theoretical one?</p>",
    options: [
      ["Zero padding removes the outer pixels.", "Padding matters only at image borders."],
      ["Central pixels reach the unit through many more paths than edge pixels, so the gradient is concentrated near the center, roughly as a Gaussian.", "Correct."],
      ["Pooling layers discard the outer part of the field.", "Pooling enlarges the field."],
      ["The theoretical receptive field formula is wrong.", "It is exact as an upper bound on which pixels can have any influence."]
    ], correct: [1],
    explain: "Stacked kernels convolve with each other; by the central limit theorem the influence approaches a Gaussian whose width grows like √n." },
  { id: "zf", type: "single", diff: 1,
    stem: "<p>What did Zeiler and Fergus's visualizations reveal about AlexNet, and how did they fix it?</p>",
    options: [
      ["The dense layers were too small; they doubled them.", "Their changes were in the first layers."],
      ["The 11×11 stride-4 first layer had dead filters and lacked mid frequencies, and caused aliasing in layer 2; they used 7×7 filters with stride 2.", "Correct."],
      ["ReLUs were dying; they switched to tanh.", "Not their finding."],
      ["LRN removed useful information; they removed it.", "Not their change."]
    ], correct: [1],
    explain: "A concrete case of visualization leading to a better architecture: ZFNet beat AlexNet on ILSVRC 2012." },
  { id: "hier", type: "order", diff: 1,
    stem: "<p>Order the typical features from the lowest to the highest layer of an AlexNet-style network.</p>",
    items: ["Oriented edges and color blobs", "Corners and edge conjunctions", "Textures and repeated patterns", "Object parts such as faces and wheels", "Whole objects across poses"],
    start: [3, 0, 4, 2, 1],
    explain: "This is the hierarchy Zeiler and Fergus described from top activations in layers 1–5." },
  { id: "rules", type: "single", diff: 3,
    stem: "<p>At a ReLU, the forward input is f and the backward signal from above is R. Which rule does guided backpropagation use?</p>",
    options: [
      ["R_in = [f &gt; 0] · R", "That is ordinary backpropagation."],
      ["R_in = [R &gt; 0] · R", "That is the deconvnet rule."],
      ["R_in = [f &gt; 0] · [R &gt; 0] · R", "Correct. It keeps only positive signals through units that were active."],
      ["R_in = R", "That ignores the nonlinearity entirely."]
    ], correct: [2],
    explain: "The double masking produces sharp maps, but also discards most class information, which is why guided backprop fails the sanity checks." },
  { id: "sanity", type: "multi", diff: 3,
    stem: "<p>Adebayo et al. re-initialized a trained network's weights and recomputed saliency maps. Which methods' maps stayed nearly the same, failing the test? Select all that apply.</p>",
    options: [
      ["Plain gradient", "Its maps change when weights are randomized, as they should."],
      ["Guided backpropagation", "Correct. Its maps look like edge reconstructions of the image regardless of the weights."],
      ["Grad-CAM", "Passes: it depends on the learned weights."],
      ["Guided Grad-CAM", "Correct. Multiplying by guided backprop inherits its insensitivity."]
    ], correct: [1, 3],
    explain: "A map that does not depend on the model cannot explain the model, however good it looks." },
  { id: "unnorm", type: "single", diff: 2,
    stem: "<p>Simonyan et al. generated class images by maximizing the unnormalized class score rather than the softmax probability. Why?</p>",
    options: [
      ["The softmax is not differentiable.", "It is differentiable."],
      ["The probability can be raised by lowering the other classes' scores, which need not make the image look like the target class.", "Correct."],
      ["The unnormalized score is cheaper to compute.", "The cost difference is negligible."],
      ["Softmax probabilities are always close to 1.", "Not for arbitrary images."]
    ], correct: [1],
    explain: "Maximizing p_c = softmax(S)_c rewards suppressing competitors; maximizing S_c targets evidence for class c." },
  { id: "noreg", type: "single", diff: 2,
    stem: "<p>You maximize a unit's activation by gradient ascent on the input with no regularization. What do you usually get?</p>",
    options: [
      ["A clear picture of the unit's preferred object.", "Only with good priors."],
      ["High-frequency patterns that drive the unit strongly but look like noise, related to adversarial examples.", "Correct."],
      ["A blank gray image.", "The activation would not be maximized."],
      ["The training image that activates the unit most.", "That is the top-activating-examples method, which searches a dataset."]
    ], correct: [1],
    explain: "The network responds to patterns natural images never contain; priors such as blur, jitter and frequency penalties keep the optimization near natural images." },
  { id: "occcost", type: "numeric", diff: 2,
    stem: "<p>An occlusion map for a 224×224 image uses a 32×32 patch moved with stride 8, keeping the patch fully inside the image. How many forward passes does it need, including one for the unoccluded image?</p>",
    answer: 626, tol: 0, unit: "forward passes",
    mistakes: { 625: "Add the pass on the unoccluded image.", 784: "Positions per side are (224 − 32)/8 + 1 = 25, not 224/8 = 28.", 577: "Positions per side: (224 − 32)/8 + 1 = 25, so 25² = 625 plus one." },
    explain: "(224 − 32)/8 + 1 = 25 positions per side, 625 occluded passes, plus the baseline: 626. Batching makes this practical." },
  { id: "redund", type: "single", diff: 2,
    stem: "<p>An image contains two dogs, and the classifier is confident. The occlusion map is nearly blank. What is the most likely explanation?</p>",
    options: [
      ["The model does not use the dogs.", "Possible, but the redundancy explanation is more likely and easy to test."],
      ["Covering one dog leaves the other, so the score barely drops; occlusion misses redundant evidence.", "Correct. Occlude both dogs together to test it."],
      ["The occluder is too small to matter in any case.", "A patch covering a whole dog would still leave the other."],
      ["Occlusion only works for single-channel images.", "It works for any input."]
    ], correct: [1],
    explain: "Single-patch occlusion measures what is necessary on its own, not what is sufficient. Redundant evidence hides from it, as in the widget's two-face image." },
  { id: "satq", type: "single", diff: 2,
    stem: "<p>A model outputs 0.9999 for a class. Its gradient saliency map is almost blank, but occluding the object drops the score to 0.1. Why?</p>",
    options: [
      ["The gradient computation has a bug.", "This is expected behavior."],
      ["The output is saturated: small pixel changes barely move it, so the gradient is tiny, while removing the object is a large change that occlusion captures.", "Correct."],
      ["Occlusion is always more accurate than gradients.", "Each has failure modes; occlusion misses redundancy."],
      ["The model ignores the object.", "Occlusion shows that it does not."]
    ], correct: [1],
    explain: "Gradients are local; integrated gradients and occlusion address saturation by measuring larger changes." },
  { id: "iou", type: "numeric", diff: 2,
    stem: "<p>In Network Dissection, a unit's thresholded mask covers 1,200 pixels over the dataset, the concept \"wheel\" covers 2,000 pixels, and they overlap on 400 pixels. What is the IoU? Three decimals.</p>",
    answer: 0.143, tol: 0.001, unit: "",
    mistakes: { 0.333: "That is overlap / mask size (precision). The union is 1,200 + 2,000 − 400.", 0.2: "That is overlap / concept size (recall).", 0.125: "The union subtracts the overlap once: 1,200 + 2,000 − 400 = 2,800." },
    explain: "400 / (1,200 + 2,000 − 400) = 400 / 2,800 ≈ 0.143, above the 0.04 threshold, so this unit counts as a wheel detector if no concept scores higher." },
  { id: "chron", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Zeiler & Fergus: deconvnet visualization", "Mahendran & Vedaldi: inverting representations", "Yosinski et al.: deep visualization toolbox", "Bau et al.: Network Dissection", "Adebayo et al.: sanity checks for saliency maps"],
    start: [2, 4, 0, 3, 1],
    explain: "2013 → 2014 → 2015 → 2017 → 2018." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "unit", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "How would you find out what a particular unit in a trained CNN responds to? Describe several methods and how much you would trust each.",
    model: `<ol>
<li><b>Top activating examples</b> (most trustworthy first look): run a large, diverse dataset through the network and collect the images, or the receptive-field crops, with the highest activation for the unit. Look at many, not nine, and also at examples across the activation range.</li>
<li><b>Attribution on those examples</b>: occlusion or gradient maps showing which part of each crop drives the unit. Use methods that pass randomization checks.</li>
<li><b>Activation maximization</b>: optimize an image to maximize the unit, with strong priors (jitter, blur, decorrelated parameterization). Shows the pattern in isolation but can be misleading if regularization dominates.</li>
<li><b>Network Dissection</b>: measure IoU between the unit's thresholded maps and pixel-labeled concepts; gives a quantitative label, limited to concepts in the labeled set.</li>
<li><b>Causal tests</b>: ablate the unit (set to zero or its mean) and measure the change in accuracy for classes and inputs; or edit inputs (add or remove the hypothesized feature) and check the response.</li>
</ol>
<p><b>Trust:</b> hypotheses from visualizations are confirmed only by causal tests. Expect many units to be polysemantic, and expect features to be distributed over many units; a clean single label is the exception.</p>`,
    must: ["Top activating dataset examples", "At least one attribution or optimization method", "A causal test (ablation or controlled inputs)"],
    nice: ["Network Dissection", "Activation maximization needs priors"],
    senior: ["Polysemantic units / distributed features", "Treats visualizations as hypotheses, not proof"],
    flags: ["Relies on a single saliency map", "Claims every unit has one clear meaning"],
    follow: ["How would you check if a feature is distributed across many units?", "What does it mean if ablating a 'dog unit' barely changes dog accuracy?", "How would you do this for a vision transformer?"] },
  { id: "shortcut", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your chest X-ray classifier has AUC 0.95 on the test set. Saliency maps for positive cases often highlight a text marker in the image corner. What do you do?",
    model: `<p>This suggests a shortcut: the marker may correlate with the label (a particular hospital, scanner or portable unit used for sicker patients). Treat the map as a hypothesis and test it.</p>
<ol>
<li><b>Verify the method:</b> check the same maps with a second method (occlusion of the corner, Grad-CAM) and confirm it passes a randomization check.</li>
<li><b>Causal test:</b> mask or inpaint the corner on the test set and re-measure AUC; swap markers between positive and negative images. A large drop confirms reliance on the marker.</li>
<li><b>Data audit:</b> tabulate the label rate by source hospital, device and marker type. Train a classifier to predict the hospital from images; if it is easy, confounding is likely.</li>
<li><b>Evaluate properly:</b> report AUC within each hospital and on an external hospital not seen in training. The pooled 0.95 may fall sharply.</li>
<li><b>Fix:</b> crop or mask burned-in text during preprocessing; balance or stratify training by source; consider adversarial or group-robust training to remove source information; collect data where the confounder is decorrelated from the label.</li>
</ol>
<p>Report the findings even if the fix works: the original test set overstated performance because it shared the confounder.</p>`,
    must: ["Recognizes a likely shortcut / confounder", "Causal test by masking or swapping the marker", "Evaluation per source / on an external site"],
    nice: ["Data audit of label rates by source", "Second attribution method"],
    senior: ["Preprocessing plus group-robust or balanced training", "Communicates that the original metric was inflated"],
    flags: ["Ships because AUC is high", "Only removes the marker from the saliency visualization"],
    follow: ["How would you detect shortcuts that saliency maps do not show?", "What is the risk of masking the corner at inference only?", "How would you design the external validation?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare gradient saliency and occlusion sensitivity. When would you use each, and how can each mislead?",
    model: `<p><b>Gradient saliency</b> measures local sensitivity \\(\\partial y_c/\\partial x\\) with one backward pass. Pros: cheap, pixel resolution, needs only the model's gradients. Cons: noisy (SmoothGrad helps), measures sensitivity rather than contribution, near zero when the output is saturated, and sensitive to how gradients route through max pooling and ReLU. Variants like integrated gradients fix saturation by integrating from a baseline.</p>
<p><b>Occlusion</b> measures the score drop when a patch is replaced: one forward pass per position. Pros: model-agnostic (works on black boxes), intuitive, captures large non-linear effects. Cons: expensive; resolution limited by patch size and stride; results depend on the occluder value (gray, mean, blur, black) because the replacement can itself create features; misses redundant evidence (two objects); patches create out-of-distribution images.</p>
<p><b>Use:</b> gradients (or Grad-CAM) for quick, per-pixel exploration and during development; occlusion when you have no gradient access, need something easy to explain to non-experts, or want to confirm a gradient finding with an intervention. In both cases, check faithfulness with deletion curves and sanity checks.</p>`,
    must: ["Gradient = local sensitivity, occlusion = intervention", "Cost: one backward vs many forward passes", "At least one failure mode for each"],
    nice: ["Saturation for gradients", "Occluder value and redundancy for occlusion"],
    senior: ["Integrated gradients / baselines", "Faithfulness metrics and sanity checks"],
    flags: ["Says one method is always correct", "Cannot explain what either computes"],
    follow: ["What baseline would you use for integrated gradients on X-rays?", "How would you evaluate which map is more faithful?", "Why can a gray patch create new features?"] },
  { id: "rfdesign", code: "M", label: "Derivation", diff: 3,
    prompt: "A segmentation network must use context from a 400-pixel region to label each pixel. Its backbone is five stages, each with two 3×3 convolutions followed by a stride-2 downsampling. Is the receptive field enough, and what would you change?",
    model: `<p><b>Compute the theoretical field.</b> With the stage's downsampling as a 2×2 stride-2 layer after two 3×3 convolutions, stage \\(s\\) (starting at jump \\(j = 2^{s-1}\\)) adds \\(2 \\cdot 2 \\cdot j\\) from its convolutions and \\(1 \\cdot j\\) from the 2×2 pool:</p>
\\[ r = 1 + \\sum_{s=1}^{5} 5 \\cdot 2^{s-1} = 1 + 5 \\cdot 31 = 156. \\]
<p>(With 3×3 stride-2 pooling or convolutions instead, each stage adds \\(6 \\cdot 2^{s-1}\\), giving \\(r = 187\\).) Either way the theoretical field is below 400 pixels, and the effective field is much smaller still, perhaps a third of that.</p>
<p><b>Options:</b></p>
<ul>
<li>More downsampling stages or more convolutions in the late stages, where each adds \\(2 \\cdot 16 = 32\\) or more pixels per 3×3 layer.</li>
<li>Dilated convolutions in the last stages (DeepLab): a 3×3 conv with dilation \\(d\\) adds \\(2d \\cdot j\\) without reducing resolution.</li>
<li>Pyramid pooling or ASPP, global pooling branches, or attention layers that give every pixel global context.</li>
<li>Larger kernels in late stages (7×7 depthwise as in ConvNeXt).</li>
</ul>
<p><b>Verify</b> by measuring the effective field: backpropagate from a center output pixel on real images and look at the gradient's spread, and run an ablation where context beyond some radius is masked.</p>`,
    must: ["Correct receptive field computation (≈ 150–190 px)", "Concludes it is not enough, especially effectively", "At least two ways to enlarge it"],
    nice: ["Dilated convolutions", "Pyramid/global context modules"],
    senior: ["Measures the effective field empirically", "Notes where in the network added layers are cheapest in pixels gained"],
    flags: ["Multiplies kernel sizes", "Ignores strides"],
    follow: ["What problem does dilation cause at high rates?", "How does attention change this analysis?", "How would you measure the effective receptive field?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l05",
  setup() {
    drawGabors(); RF.init(); Occ.init();
    Course.onTheme(Occ.render);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
