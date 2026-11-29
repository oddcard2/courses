/* Lesson 7.2 · Fully convolutional networks */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");

/* ================= output stride ================= */
const Os = (function () {
  const W = 384, H = 224;
  const CAR = [[60, 180], [60, 135], [95, 128], [115, 95], [175, 95], [200, 128], [220, 135], [220, 180]];
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const OBJ = [
    { n: "car", c: "#2f6fdb", f: (x, y) => inPoly(x, y, CAR) },
    { n: "person", c: "#d9822b", f: (x, y) => ((x - 300) ** 2 + (y - 72) ** 2 <= 144) || (x >= 288 && x < 312 && y >= 84 && y < 150) || (x >= 290 && x < 299 && y >= 150 && y < 196) || (x >= 302 && x < 311 && y >= 150 && y < 196) },
    { n: "pole", c: "#c2185b", f: (x, y) => x >= 341 && x < 347 && y >= 30 && y < 200 }
  ];
  let masks = null, stride = 32, mode = 1;
  function build() { masks = OBJ.map(o => { const m = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = o.f(x + 0.5, y + 0.5) ? 1 : 0; return m; }); }
  function predict(m, S) {
    const gw = W / S, gh = H / S, f = new Float32Array(gw * gh);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f[Math.floor(y / S) * gw + Math.floor(x / S)] += m[y * W + x];
    for (let i = 0; i < f.length; i++) f[i] /= S * S;
    const out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v;
      if (mode === 0) v = f[Math.floor(y / S) * gw + Math.floor(x / S)];
      else {
        const u = Math.min(Math.max((x + 0.5) / S - 0.5, 0), gw - 1), w = Math.min(Math.max((y + 0.5) / S - 0.5, 0), gh - 1);
        const x0 = Math.floor(u), y0 = Math.floor(w), x1 = Math.min(x0 + 1, gw - 1), y1 = Math.min(y0 + 1, gh - 1), a = u - x0, b = w - y0;
        v = (1 - a) * (1 - b) * f[y0 * gw + x0] + a * (1 - b) * f[y0 * gw + x1] + (1 - a) * b * f[y1 * gw + x0] + a * b * f[y1 * gw + x1];
      }
      out[y * W + x] = v > 0.5 ? 1 : 0;
    }
    return out;
  }
  function runs(svg, m, x0, y0, color, op) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H);
    const hex = color.replace("#", ""), r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    for (let i = 0; i < W * H; i++) if (m[i]) { img.data[4 * i] = r; img.data[4 * i + 1] = g; img.data[4 * i + 2] = b; img.data[4 * i + 3] = Math.round(255 * op); }
    ctx.putImageData(img, 0, 0);
    svgEl("image", { x: x0, y: y0, width: W, height: H, href: cv.toDataURL(), style: "image-rendering:pixelated" }, svg);
  }
  function outline(svg, m, x0, y0, color) {
    let d = "";
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!m[y * W + x]) continue;
      if (y === 0 || !m[(y - 1) * W + x]) d += `M${x0 + x},${y0 + y}h1`;
      if (y === H - 1 || !m[(y + 1) * W + x]) d += `M${x0 + x},${y0 + y + 1}h1`;
      if (x === 0 || !m[y * W + x - 1]) d += `M${x0 + x},${y0 + y}v1`;
      if (x === W - 1 || !m[y * W + x + 1]) d += `M${x0 + x + 1},${y0 + y}v1`;
    }
    svgEl("path", { d, stroke: color, "stroke-width": 1.2, fill: "none" }, svg);
  }
  function render() {
    const svg = $("#svgOs"); svg.innerHTML = "";
    const X0 = 8, Y0 = 18;
    svgEl("rect", { x: X0, y: Y0, width: W, height: H, fill: css("--sunk") }, svg);
    const g = svgEl("g", { opacity: 0.35 }, svg);
    for (let x = stride; x < W; x += stride) svgEl("line", { x1: X0 + x, y1: Y0, x2: X0 + x, y2: Y0 + H, stroke: css("--muted"), "stroke-width": 0.6 }, g);
    for (let y = stride; y < H; y += stride) svgEl("line", { x1: X0, y1: Y0 + y, x2: X0 + W, y2: Y0 + y, stroke: css("--muted"), "stroke-width": 0.6 }, g);
    txt(svg, { x: X0, y: 12 }, `output grid: ${W / stride} × ${H / stride} cells of ${stride} px`);
    const ious = OBJ.map((o, k) => {
      const p = predict(masks[k], stride);
      runs(svg, p, X0, Y0, o.c, 0.55);
      outline(svg, masks[k], X0, Y0, o.c);
      let I = 0, U = 0; for (let i = 0; i < p.length; i++) { const a = masks[k][i], b = p[i]; if (a && b) I++; if (a || b) U++; }
      return I / U;
    });
    const bx = 420, by = 40;
    txt(svg, { x: bx, y: by - 14, class: "ks-t" }, "IoU with ground truth");
    OBJ.forEach((o, k) => {
      const y = by + k * 62;
      txt(svg, { x: bx, y: y + 14 }, o.n);
      svgEl("rect", { x: bx, y: y + 22, width: 160, height: 18, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: bx, y: y + 22, width: Math.max(0.5, 160 * ious[k]), height: 18, fill: o.c }, svg);
      txt(svg, { x: bx + 166, y: y + 36 }, ious[k].toFixed(2));
    });
    $("#osRes").innerHTML = resCells([
      ["Output stride", String(stride), `${W / stride} × ${H / stride} score map`],
      ["Car IoU", ious[0].toFixed(3), "large, compact object"],
      ["Person IoU", ious[1].toFixed(3), "24 px wide body, thin legs"],
      ["Pole IoU", ious[2].toFixed(3), ious[2] < 0.05 ? "lost: the 6 px pole never covers half a cell" : "6 px wide"]
    ]);
  }
  function init() { build(); segInit("osS", stride, v => { stride = v; render(); }); segInit("osU", mode, v => { mode = v; render(); }); render(); }
  return { init, render };
})();

/* ================= transposed-convolution overlap ================= */
const Tc = (function () {
  function oneD(n, k, s, L) {
    let a = new Array(n).fill(1);
    for (let l = 0; l < L; l++) { const out = new Array((a.length - 1) * s + k).fill(0); a.forEach((v, j) => { for (let t = 0; t < k; t++) out[j * s + t] += v; }); a = out; }
    return a;
  }
  function render() {
    const k = +$("#tcK").value, s = +$("#tcS").value, L = +$("#tcN").value;
    $("#tcKOut").textContent = k; $("#tcSOut").textContent = s; $("#tcNOut").textContent = L;
    const c = oneD(6, k, s, L), n = c.length, svg = $("#svgTc"); svg.innerHTML = "";
    const show = Math.min(n, 28), off = Math.floor((n - show) / 2), CS = Math.min(14, 200 / show);
    let mx = 0; for (let i = 0; i < show; i++) for (let j = 0; j < show; j++) mx = Math.max(mx, c[off + i] * c[off + j]);
    const g = svgEl("g", {}, svg);
    for (let i = 0; i < show; i++) for (let j = 0; j < show; j++) {
      const v = c[off + i] * c[off + j];
      svgEl("rect", { x: 10 + j * CS, y: 22 + i * CS, width: CS - 0.5, height: CS - 0.5, fill: css("--accent"), "fill-opacity": (0.08 + 0.62 * v / mx).toFixed(3) }, g);
      if (CS >= 12 && show <= 16) txt(svg, { x: 10 + j * CS + CS / 2, y: 22 + i * CS + CS / 2 + 4, "text-anchor": "middle" }, String(v)).style.fontSize = "9px";
    }
    txt(svg, { x: 10, y: 14 }, show < n ? `central ${show} × ${show} of ${n} × ${n}` : `output ${n} × ${n}`);
    const px = 250, pw = 380, ph = 200, py = 30, m1 = Math.max(...c);
    txt(svg, { x: px, y: 14 }, "middle row: copies per pixel");
    svgEl("rect", { x: px, y: py, width: pw, height: ph, fill: "none", stroke: css("--line") }, svg);
    const bw = pw / n;
    c.forEach((v, i) => svgEl("rect", { x: px + i * bw, y: py + ph - ph * v / m1, width: Math.max(0.6, bw - 0.4), height: ph * v / m1, fill: css("--accent"), "fill-opacity": 0.8 }, svg));
    txt(svg, { x: px - 4, y: py + 8, "text-anchor": "end" }, String(m1));
    txt(svg, { x: px - 4, y: py + ph, "text-anchor": "end" }, "0");
    const a = Math.floor(n * 0.3), b = Math.ceil(n * 0.7), mid = c.slice(a, b), lo = Math.min(...mid), hi = Math.max(...mid);
    txt(svg, { x: px, y: py + ph + 22 }, lo === hi ? "uniform interior: no built-in pattern" : `interior alternates between ${lo} and ${hi}`).style.fill = css(lo === hi ? "--good" : "--bad");
    $("#tcRes").innerHTML = resCells([
      ["Output size", `${n} × ${n}`, "(n − 1)s + k per layer, from 6 × 6"],
      ["Interior counts (1D)", lo === hi ? String(lo) : `${lo} – ${hi}`, lo === hi ? "even overlap" : `ratio ${(hi / lo).toFixed(2)} in 1D, ${((hi / lo) ** 2).toFixed(2)} in 2D`],
      ["k divisible by s?", k % s === 0 ? "yes" : "no", k % s === 0 ? "every pixel gets k / s copies per axis" : "⌊k/s⌋ or ⌈k/s⌉ copies: checkerboard"],
      ["Fix", "resize + conv", "or choose k as a multiple of s"]
    ]);
  }
  function init() { ["#tcK", "#tcS", "#tcN"].forEach(sel => $(sel).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Convolutionalization", "fc6 on 7 × 7 × 512 = 7 × 7 conv with 4096 filters; fc7, fc8 = 1 × 1 convs. Larger input → grid of scores."],
  ["Why it is efficient", "Equals sliding the classifier with stride 32, but overlapping windows share all convolutions."],
  ["Output stride", "Product of strides: 32 for VGG/ResNet classifiers. Bounds the finest detail the head can express."],
  ["FCN-32s/16s/8s", "Add 1 × 1 score layers on pool4, pool3 and sum with upsampled coarser scores. 59.4 → 62.4 → 62.7 mIoU (VOC11 val subset)."],
  ["FCN result", "62.2 mIoU on VOC 2012 test, 20% relative over prior best, ~175 ms per image."],
  ["Transposed conv", "C^T of a strided conv C; output size (n − 1)s − 2p + k + a."],
  ["Checkerboard", "Uneven overlap when s does not divide k; fix with resize + conv or k multiple of s."],
  ["Bilinear kernel", "k = 2f − f mod 2; f = 2 → weights 0.25, 0.75, 0.75, 0.25."],
  ["Per-pixel loss", "Softmax CE averaged over labeled pixels; ignore index (255) for void; optional class weights."],
  ["Receptive field", "R = 1 + Σ (k_l − 1) Π_{m<l} s_m; VGG-16 pool5: 212 px, with fc6: 404 px."],
  ["Whole-image training", "Patch sampling gave no faster convergence; pixels in one image are highly correlated."],
  ["Before FCN", "Patch classification (Ciresan 2012), multi-scale scene labeling (Farabet 2013), region-based SDS (2014)."]
];

/* ================= questions ================= */
const QS = [
  { id: "conv", type: "single", diff: 1,
    stem: "<p>How does FCN turn VGG-16's fc6 layer (input 7 × 7 × 512, output 4096) into a convolution?</p>",
    options: [
      ["By replacing it with a 1 × 1 convolution with 512 filters", "That would change the function."],
      ["By reshaping its weights into 4096 filters of size 7 × 7 × 512, a 7 × 7 convolution", "Correct."],
      ["By removing it and training a new layer", "The weights are reused."],
      ["By global average pooling", "Not equivalent."]
    ], correct: [1],
    explain: "On a 224 × 224 input the output is 1 × 1 × 4096, identical to the original layer." },
  { id: "eff", type: "single", diff: 1,
    stem: "<p>Why is running a convolutionalized classifier on a whole image faster than classifying a patch around each pixel?</p>",
    options: [
      ["It uses a smaller network.", "Same network."],
      ["Overlapping windows share their convolutional computations, so one forward pass yields all window scores", "Correct."],
      ["It skips the background pixels.", "It processes everything."],
      ["It uses lower precision.", "No."]
    ], correct: [1],
    explain: "Patch classifiers recompute the same features for every overlapping window." },
  { id: "size", type: "numeric", diff: 2,
    stem: "<p>A transposed convolution has kernel 4, stride 2, padding 1 and no output padding. Its input is 25 × 25. What is the output size (one side)?</p>",
    answer: 50, tol: 0.1, unit: "px",
    mistakes: { 52: "Subtract 2p = 2.", 51: "(n − 1)s = 48, + k = 52, − 2p = 50.", 48: "Add the kernel size: (25 − 1) × 2 − 2 + 4." },
    explain: "(25 − 1) × 2 − 2 × 1 + 4 = 50." },
  { id: "checker", type: "single", diff: 2,
    stem: "<p>Which transposed convolution produces a checkerboard pattern on a constant input with a constant kernel?</p>",
    options: [
      ["k = 4, s = 2", "s divides k: uniform."],
      ["k = 3, s = 2", "Correct: output pixels alternately receive 1 and 2 copies per axis."],
      ["k = 2, s = 2", "Uniform: no overlap."],
      ["k = 6, s = 3", "s divides k: uniform."]
    ], correct: [1],
    explain: "Overlap is even only when the stride divides the kernel size." },
  { id: "skip", type: "single", diff: 2,
    stem: "<p>What does FCN-8s add over FCN-32s?</p>",
    options: [
      ["A deeper backbone", "Same VGG-16."],
      ["Score predictions from pool4 (stride 16) and pool3 (stride 8), fused by summation with upsampled coarser scores, restoring finer detail", "Correct."],
      ["A CRF post-processing step", "That is DeepLab v1/v2."],
      ["Atrous convolution", "That is DeepLab."]
    ], correct: [1],
    explain: "Mean IoU rose from 59.4 to 62.7 on a VOC 2011 validation subset, with visibly sharper boundaries." },
  { id: "rf", type: "numeric", diff: 2,
    stem: "<p>A network has three layers: 3 × 3 conv stride 1, 2 × 2 pool stride 2, 3 × 3 conv stride 1. What is the receptive field of an output unit (pixels, one side)?</p>",
    answer: 8, tol: 0.1, unit: "px",
    mistakes: { 7: "R = 1 + 2·1 + 1·1 + 2·2 = 8: the last conv's (k − 1) is multiplied by the jump 2.", 6: "Multiply the last layer's (k − 1) = 2 by the accumulated stride 2." },
    explain: "R = 1 + (3 − 1)·1 + (2 − 1)·1 + (3 − 1)·2 = 8." },
  { id: "bilin", type: "single", diff: 2,
    stem: "<p>What are the 1D weights of a bilinear 2× upsampling kernel (k = 4)?</p>",
    options: [
      ["0.5, 0.5, 0.5, 0.5", "Contributions per output would sum to 1, but positions are not interpolated."],
      ["0.25, 0.75, 0.75, 0.25", "Correct: each output receives two contributions summing to 1."],
      ["1, 1, 1, 1", "Sums to 2 per output pixel."],
      ["0, 1, 1, 0", "That is nearest-neighbor."]
    ], correct: [1],
    explain: "w(i) = 1 − |i − c| / f with c = 1.5, f = 2." },
  { id: "ignore", type: "single", diff: 1,
    stem: "<p>PASCAL VOC labels object borders and difficult regions with 255. How should the training loss treat them?</p>",
    options: [
      ["As background", "That teaches wrong labels at every border."],
      ["As an extra class", "It is not a class."],
      ["Excluded from the loss and from the normalization (ignore index)", "Correct."],
      ["Weighted 10× higher", "No."]
    ], correct: [2],
    explain: "In PyTorch: CrossEntropyLoss(ignore_index=255)." },
  { id: "pole", type: "numeric", diff: 2,
    stem: "<p>A vertical pole is 6 pixels wide and fully inside one column of 16-pixel cells. An ideal stride-16 predictor outputs the fraction of each cell covered by the pole. What is that fraction (two decimals)?</p>",
    answer: 0.38, tol: 0.006, unit: "",
    mistakes: { 0.19: "That is for stride 32.", 0.75: "That is for stride 8." },
    explain: "6 / 16 = 0.375: below 0.5, so thresholding removes it unless the decoder sees finer features." },
  { id: "multi", type: "multi", diff: 2,
    stem: "<p>Which statements about FCN training are true? Select all that apply.</p>",
    options: [
      ["It was fine-tuned end to end from ImageNet classifiers.", "Correct."],
      ["Whole-image training was as effective as sampling patches and more efficient.", "Correct."],
      ["The final upsampling was fixed to bilinear interpolation.", "Correct; intermediate ones were learned."],
      ["It required region proposals.", "No: that was SDS."],
      ["It relied on shift-and-stitch in the final model.", "Explored, but not used."]
    ], correct: [0, 1, 2],
    explain: "These choices are still the defaults for dense prediction." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This skip fusion fails with a shape error for a 500 × 375 image. Why, and what is the usual fix?</p><pre>score32 = self.score_fr(fc7)                 # stride 32\nup2 = self.upscore2(score32)                 # 2x transposed conv\nscore16 = self.score_pool4(pool4) + up2      # shape mismatch</pre>",
    options: [
      ["score_pool4 must be a 3 × 3 convolution.", "Kernel size of the scorer doesn't fix spatial size."],
      ["Strided layers round sizes (e.g. 375 → 188 → 94 → 47 → 24 → 12), so 2 × 12 = 24 may not match pool4's size. Crop the upsampled map to pool4's size (as FCN does) or pad the input to a multiple of 32.", "Correct."],
      ["Transposed convolutions cannot upsample by 2.", "They can."],
      ["The addition should be concatenation.", "Concatenation also needs equal spatial sizes."]
    ], correct: [1],
    explain: "FCN's reference code used a Crop layer for exactly this." },
  { id: "deconv", type: "single", diff: 2,
    stem: "<p>Why is \"deconvolution\" a misleading name for a transposed convolution?</p>",
    options: [
      ["Because it is slower than convolution.", "Irrelevant."],
      ["Because it computes C^T y, the transpose of the strided convolution's matrix, not its inverse; it does not undo a convolution", "Correct."],
      ["Because it has no learnable weights.", "It does."],
      ["Because it only works in 1D.", "No."]
    ], correct: [1],
    explain: "It is the gradient of a strided convolution with respect to its input." },
  { id: "wt", type: "single", diff: 2,
    stem: "<p>Median-frequency balancing sets the weight of class k to median(f) / f<sub>k</sub>. What does it do?</p>",
    options: [
      ["Down-weights rare classes", "The opposite."],
      ["Up-weights classes rarer than the median and down-weights frequent ones, so small classes contribute more to the loss", "Correct."],
      ["Ignores classes below the median frequency", "No."],
      ["Normalizes logits", "Unrelated."]
    ], correct: [1],
    explain: "Used in SegNet; it trades some pixel accuracy for better per-class IoU." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Patch-wise CNN EM segmentation (Ciresan et al.)", "Multi-scale ConvNet scene labeling (Farabet et al.)", "Fully convolutional networks", "Checkerboard-artifact analysis (Distill)"],
    start: [2, 3, 0, 1],
    explain: "2012 → 2013 → 2015 → 2016." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "fcn", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how FCN turns an image classifier into a semantic segmentation network, and what limits its output quality.",
    model: `<ul>
<li><b>Convolutionalization:</b> fully connected layers reinterpreted as convolutions (fc6 → 7 × 7 conv, fc7/fc8 → 1 × 1), so the network accepts any input size and outputs a coarse grid of class scores; equivalent to a sliding-window classifier with stride 32 but sharing computation.</li>
<li><b>Upsampling:</b> transposed convolutions (initialized as bilinear) bring scores to full resolution; trained end to end with per-pixel cross-entropy on whole images, ignoring void pixels.</li>
<li><b>Skips:</b> 1 × 1 score layers on pool4 and pool3, fused by summation with upsampled coarser scores (FCN-16s, 8s) to recover detail.</li>
<li><b>Limits:</b> output stride 32 loses thin structures and boundaries; skips fuse only scores (C channels), not rich features; no explicit multi-scale context; each pixel is labeled independently (no structured output), which DeepLab addressed with CRFs, atrous convolution and ASPP, and U-Net with a full decoder.</li>
</ul>`,
    must: ["fc-as-conv and shared computation", "Learned upsampling", "Skip fusion and its motivation"],
    nice: ["Ignore label and whole-image training", "VOC results"],
    senior: ["Output stride as a resolution budget", "What later architectures fixed"],
    flags: ["Says FCN uses region proposals", "Confuses transposed conv with inverse conv"],
    follow: ["What output size does FCN produce for a 224 × 224 input?", "Why not use stride 8 everywhere?", "How would you add context?"] },
  { id: "tconv", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the output size of a transposed convolution, explain why it is the transpose of a strided convolution, and show when it produces checkerboard artifacts.",
    model: `<p><b>Transpose:</b> a strided convolution is y = Cx with C sparse (rows = output positions, each containing the kernel at offset s·i). The transposed convolution computes Cᵀỹ: each input element distributes kernel-weighted copies to positions s·j … s·j + k − 1. This is exactly the gradient of the strided convolution with respect to its input.</p>
<p><b>Size:</b> n inputs placed s apart span (n − 1)s; adding the kernel extent gives (n − 1)s + k; padding p removes p from each side: (n − 1)s + k − 2p; output padding a resolves ambiguity when several input sizes map to the same strided output.</p>
<p><b>Checkerboard:</b> output i receives contributions from inputs j with 0 ≤ i − js < k, i.e. about k/s of them; the exact count is ⌊k/s⌋ or ⌈k/s⌉ depending on i mod s, so the count is constant iff s | k. With k = 3, s = 2: counts alternate 1, 2 (2D: 1, 2, 4). The network must learn weights that cancel this; in practice artifacts remain, especially when stacked. Fix: k multiple of s, or resize (nearest/bilinear) + conv, or sub-pixel convolution.</p>`,
    must: ["Matrix-transpose view", "Output size formula", "Divisibility condition for even overlap"],
    nice: ["Gradient interpretation", "2D counts"],
    senior: ["Mitigations and their trade-offs", "Stacked artifacts"],
    flags: ["Calls it an inverse", "Wrong formula"],
    follow: ["What is output padding for?", "How does pixel shuffle avoid artifacts?", "Why does bilinear init help?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your FCN-style model's predictions show a faint grid pattern with a period of 2 pixels and blocky edges. What do you check and change?",
    model: `<ul>
<li><b>Checkerboard:</b> period-2 pattern → transposed conv with kernel not divisible by stride (e.g. k = 3, s = 2) or stacked 2× transposed convs; switch to k = 4 or resize + 3 × 3 conv; initialize as bilinear.</li>
<li><b>Blocky edges:</b> output stride too large (32 or 16) with nearest upsampling; add skips/decoder, use bilinear upsampling of logits, lower the output stride.</li>
<li><b>Alignment:</b> align_corners mismatches between training and inference, or cropping offsets in skip fusion, shift predictions by half a pixel; check consistent settings.</li>
<li><b>Evaluation:</b> visualize logits before argmax; measure boundary F-score to quantify improvements.</li>
</ul>`,
    must: ["Identify checkerboard cause", "Fix with kernel/stride or resize-conv", "Address output stride"],
    nice: ["align_corners consistency", "Visualizing logits"],
    senior: ["Boundary metric to verify", "Systematic ablation"],
    flags: ["Adds more transposed layers", "Blames the dataset"],
    follow: ["How would you verify the period?", "What is align_corners?", "Pixel shuffle vs resize-conv?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare patch-wise classification, region-based segmentation (SDS) and FCN for semantic segmentation.",
    model: `<ul>
<li><b>Patch-wise:</b> classify a window around each pixel; simple, any classifier; recomputes overlapping features (very slow), fixed context size, no end-to-end structure.</li>
<li><b>Region-based (SDS, R-CNN masks):</b> proposals → features → classify and paste masks; good object-level reasoning; depends on proposal quality and recall, multi-stage, slow; poor for stuff.</li>
<li><b>FCN:</b> one pass, shared computation, end-to-end on whole images, any input size; coarse output (stride 32) mitigated by skips; no instance separation; limited context beyond the receptive field.</li>
</ul>
<p>FCN's efficiency and end-to-end training made it the template; region-based ideas returned for instance segmentation (Mask R-CNN), and patch-wise processing survives where images are huge (pathology), now with fully convolutional models per tile.</p>`,
    must: ["Mechanism of each", "Efficiency comparison", "Limitations"],
    nice: ["Where each idea survives today"],
    senior: ["Stuff vs things suitability", "Proposal dependence"],
    flags: ["Says FCN separates instances", "Thinks patch-wise is faster"],
    follow: ["How would you segment gigapixel slides?", "Why did instance segmentation return to regions?", "What context does FCN-32s see?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l02",
  setup() {
    Os.init(); Tc.init();
    Course.onTheme(() => { Os.render(); Tc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
