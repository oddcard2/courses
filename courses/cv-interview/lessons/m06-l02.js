/* Lesson 6.2 · R-CNN */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
function iou(a, b) { const i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); const u = area(a) + area(b) - i; return u > 0 ? i / u : 0; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

/* ================= pipeline ================= */
const Pipe = (function () {
  const ST = [
    ["Proposals", "Selective search (fast mode) proposes about 2,000 class-agnostic boxes per image by hierarchically merging superpixels on color, texture, size and fill similarity. It takes about 2 s per image on a CPU and sets the recall ceiling of the whole detector."],
    ["Warp", "Each proposal is dilated so the crop includes 16 pixels of context, then warped (anisotropically, ignoring aspect ratio) to 227 × 227 pixels, the input size of AlexNet. Context padding beat the other warping variants by 3–5 mAP points."],
    ["CNN features", "The fine-tuned CNN computes a 4,096-dimensional fc7 feature for every crop: 2,000 forward passes per image. With AlexNet on a GPU, proposals plus features took about 13 s per image (53 s on a CPU), shared across all classes."],
    ["SVMs + NMS", "One linear SVM per class scores every feature vector: a 2,000 × 4,096 by 4,096 × N matrix product, cheap even for many classes. Greedy NMS is then applied per class to remove duplicates."],
    ["Box regression", "A per-class ridge regressor on pool5 features predicts (t_x, t_y, t_w, t_h) to correct each kept box. On VOC 2007 it lifted mAP from 54.2% to 58.5%, fixing many localization errors."]
  ];
  let s = 0;
  function render() {
    const svg = $("#svgPipe"); svg.innerHTML = "";
    const R = mulberry32(3), W = 116, gap = 22, y = 40, H = 120;
    ST.forEach(([name], i) => {
      const x = 8 + i * (W + gap), on = i === s;
      svgEl("rect", { x, y, width: W, height: H, rx: 8, fill: css(on ? "--accent-soft" : "--sunk"), stroke: css(on ? "--accent" : "--line"), "stroke-width": on ? 2 : 1 }, svg);
      txt(svg, { x: x + W / 2, y: y - 10, "text-anchor": "middle", class: "ks-t" }, `${i + 1}. ${name}`);
      if (i < 4) { svgEl("line", { x1: x + W + 3, y1: y + H / 2, x2: x + W + gap - 6, y2: y + H / 2, stroke: css("--ink"), "stroke-width": 1.3 }, svg); svgEl("path", { d: `M${x + W + gap - 3} ${y + H / 2}l-7 -4v8z`, fill: css("--ink") }, svg); }
      const cx = x + W / 2, cy = y + H / 2;
      if (i === 0) {
        svgEl("rect", { x: x + 12, y: y + 14, width: W - 24, height: H - 28, fill: css("--surface"), stroke: css("--muted") }, svg);
        for (let k = 0; k < 14; k++) { const w = 14 + R() * 40, h = 14 + R() * 40, px = x + 14 + R() * (W - 28 - w), py = y + 16 + R() * (H - 32 - h); svgEl("rect", { x: px, y: py, width: w, height: h, fill: "none", stroke: css("--hot"), "stroke-opacity": 0.7 }, svg); }
      } else if (i === 1) {
        svgEl("rect", { x: cx - 36, y: cy - 36, width: 72, height: 72, fill: css("--surface"), stroke: css("--hot"), "stroke-width": 2 }, svg);
        svgEl("rect", { x: cx - 28, y: cy - 28, width: 56, height: 56, fill: "none", stroke: css("--muted"), "stroke-dasharray": "3 2" }, svg);
        txt(svg, { x: cx, y: cy + 52, "text-anchor": "middle" }, "227 × 227");
      } else if (i === 2) {
        [0, 1, 2, 3].forEach(k => svgEl("rect", { x: x + 14 + k * 18, y: cy - 34 + k * 8, width: 14, height: 68 - k * 16, fill: css("--accent"), "fill-opacity": 0.3 + k * 0.15 }, svg));
        svgEl("rect", { x: x + 92, y: cy - 40, width: 10, height: 80, fill: css("--good"), "fill-opacity": 0.7 }, svg);
        txt(svg, { x: cx, y: cy + 54, "text-anchor": "middle" }, "fc7: 4,096-d");
      } else if (i === 3) {
        [0.9, 0.2, 0.1, 0.05, 0.6, 0.15].forEach((v, k) => svgEl("rect", { x: x + 14 + k * 15, y: cy + 30 - v * 60, width: 11, height: v * 60, fill: css(k === 0 ? "--hot" : "--accent"), "fill-opacity": 0.8 }, svg));
        txt(svg, { x: cx, y: cy + 48, "text-anchor": "middle" }, "scores per class");
      } else {
        svgEl("rect", { x: cx - 34, y: cy - 30, width: 60, height: 54, fill: "none", stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg);
        svgEl("rect", { x: cx - 26, y: cy - 36, width: 64, height: 66, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
        txt(svg, { x: cx, y: cy + 50, "text-anchor": "middle" }, "P → Ĝ");
      }
    });
    $("#ppInfo").innerHTML = `<b>${s + 1}. ${ST[s][0]}.</b> ${ST[s][1]}`;
  }
  function init() { segInit("ppS", s, v => { s = v; render(); }); render(); }
  return { init, render };
})();

/* ================= box regression ================= */
const Bb = (function () {
  const P0 = [180, 110, 300, 200], G0 = [230, 70, 430, 240];
  let P = P0.slice(), G = G0.slice(), drag = null;
  const toC = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]];
  const fromC = c => [c[0] - c[2] / 2, c[1] - c[3] / 2, c[0] + c[2] / 2, c[1] + c[3] / 2];
  function enc(p, g) { const a = toC(p), b = toC(g); return [(b[0] - a[0]) / a[2], (b[1] - a[1]) / a[3], Math.log(b[2] / a[2]), Math.log(b[3] / a[3])]; }
  function dec(p, d) { const a = toC(p); return fromC([a[0] + a[2] * d[0], a[1] + a[3] * d[1], a[2] * Math.exp(d[2]), a[3] * Math.exp(d[3])]); }
  function render() {
    const f = +$("#bbF").value; $("#bbFOut").textContent = f.toFixed(2);
    const svg = $("#svgBb"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: 680, height: 300, fill: css("--sunk") }, svg);
    const t = enc(P, G), cur = dec(P, t.map(v => v * f));
    const drawBox = (b, c, k, dash) => {
      const r = svgEl("rect", { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1], fill: css(c), "fill-opacity": k === null ? 0 : 0.1, stroke: css(c), "stroke-width": 2, "stroke-dasharray": dash || "", style: k === null ? "" : "cursor:move" }, svg);
      if (k === null) return;
      r.addEventListener("pointerdown", e => { const p = svgPt(svg, e); drag = { k, mode: "move", x: p.x, y: p.y, b0: (k ? G : P).slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); });
      const h = svgEl("rect", { x: b[2] - 6, y: b[3] - 6, width: 12, height: 12, rx: 2, fill: css(c), style: "cursor:nwse-resize" }, svg);
      h.addEventListener("pointerdown", e => { const p = svgPt(svg, e); drag = { k, mode: "size", x: p.x, y: p.y, b0: (k ? G : P).slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
    };
    drawBox(G, "--accent", 1); drawBox(P, "--hot", 0);
    if (f > 0) drawBox(cur, "--good", null, "6 4");
    const a = toC(P), b = toC(G);
    svgEl("circle", { cx: a[0], cy: a[1], r: 3, fill: css("--hot") }, svg); svgEl("circle", { cx: b[0], cy: b[1], r: 3, fill: css("--accent") }, svg);
    svgEl("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: P[0] + 3, y: P[1] - 5 }, "P").setAttribute("fill", css("--hot"));
    txt(svg, { x: G[0] + 3, y: G[1] - 5 }, "G").setAttribute("fill", css("--accent"));
    $("#bbRes").innerHTML = resCells([
      ["Targets (t_x, t_y)", `${t[0].toFixed(3)}, ${t[1].toFixed(3)}`, "center offset in proposal widths/heights"],
      ["Targets (t_w, t_h)", `${t[2].toFixed(3)}, ${t[3].toFixed(3)}`, "log size ratios"],
      ["Raw pixel offsets", `${(b[0] - a[0]).toFixed(0)}, ${(b[1] - a[1]).toFixed(0)}, ${(b[2] - a[2]).toFixed(0)}, ${(b[3] - a[3]).toFixed(0)}`, "Δx, Δy, Δw, Δh: change with scale"],
      ["IoU with G", `${iou(P, G).toFixed(3)} → ${iou(cur, G).toFixed(3)}`, `proposal → after ${Math.round(f * 100)}% of the correction`]
    ]);
  }
  function move(e) {
    if (!drag) return;
    const svg = $("#svgBb"), p = svgPt(svg, e), dx = p.x - drag.x, dy = p.y - drag.y, b = drag.k ? G : P, b0 = drag.b0;
    if (drag.mode === "move") { b[0] = b0[0] + dx; b[1] = b0[1] + dy; b[2] = b0[2] + dx; b[3] = b0[3] + dy; }
    else { b[2] = Math.max(b0[0] + 6, b0[2] + dx); b[3] = Math.max(b0[1] + 6, b0[3] + dy); }
    render();
  }
  function init() {
    const svg = $("#svgBb");
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", () => { drag = null; }); svg.addEventListener("pointercancel", () => { drag = null; });
    $("#bbF").addEventListener("input", render);
    $("#bbX").addEventListener("click", () => { const z = b => [340 + (b[0] - 340) * 2, 150 + (b[1] - 150) * 2, 340 + (b[2] - 340) * 2, 150 + (b[3] - 150) * 2]; P = z(P); G = z(G); render(); });
    $("#bbR").addEventListener("click", () => { P = P0.slice(); G = G0.slice(); $("#bbF").value = 0; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cost ================= */
const Rc = (function () {
  const NETS = [{ name: "AlexNet", F: 0.72e9, conv: 0.66e9, head: 0.06e9 }, { name: "VGG-16", F: 15.5e9, conv: 15.38e9, head: 0.12e9 }];
  let b = 0;
  function render() {
    const N = +$("#rcN").value; $("#rcNOut").textContent = N;
    const M = NETS[b], rc = N * M.F, sh = 12 * M.conv + N * M.head;
    const svg = $("#svgRc"); svg.innerHTML = "";
    const x0 = 150, x1 = 660, lo = 10, hi = 14, X = v => x0 + (Math.log10(v) - lo) / (hi - lo) * (x1 - x0);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: X(10 ** e), y1: 20, x2: X(10 ** e), y2: 120, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X(10 ** e), y: 136, "text-anchor": "middle" }, e >= 12 ? (10 ** (e - 12)) + " T" : (10 ** (e - 9)) + " G"); }
    [["R-CNN (per crop)", rc, "--bad"], ["Shared features", sh, "--good"]].forEach(([l, v, c], i) => {
      const y = 34 + i * 46;
      txt(svg, { x: 8, y: y + 16 }, l);
      svgEl("rect", { x: x0, y, width: Math.max(2, X(v) - x0), height: 24, rx: 3, fill: css(c), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: X(v) + 6, y: y + 16 }, (v / 1e12).toFixed(2) + " T");
    });
    txt(svg, { x: x1, y: 160, "text-anchor": "end" }, "multiply–adds per image (log scale)");
    $("#rcRes").innerHTML = resCells([
      ["R-CNN", (rc / 1e12).toFixed(2) + " T", `${N} × ${(M.F / 1e9).toFixed(2)} G multiply–adds`],
      ["Shared features", (sh / 1e12).toFixed(2) + " T", `conv once at ~12× crop area + ${N} heads`],
      ["Redundancy", (rc / sh).toFixed(0) + "×", "the factor Fast R-CNN removes (measured test speed-up with VGG-16: 146–213×)"]
    ]);
  }
  function init() { segInit("rcB", b, v => { b = v; render(); }); $("#rcN").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["R-CNN in one line", "~2,000 selective-search proposals → warp to 227² (+16 px context) → fine-tuned AlexNet fc7 → per-class SVMs → NMS → box regression."],
  ["R-CNN results", "VOC 2007: 58.5% (66.0% VGG-16) vs DPM 33.7%. VOC 2012: 53.3%. ILSVRC2013 det: 31.4% vs OverFeat 24.3%."],
  ["Speed", "≈ 13 s/image on a GPU, 53 s on a CPU: 2,000 CNN passes per image."],
  ["Fine-tuning labels", "IoU ≥ 0.5 → positive of that class; batch 128 = 32 positives + 96 background."],
  ["SVM labels", "Positives: ground-truth boxes only. Negatives: IoU < 0.3. Hard negative mining."],
  ["Why SVMs", "Softmax from fine-tuning gave 50.9% vs 54.2%: loose positives, random negatives."],
  ["Box targets", "t_x = (G_x − P_x)/P_w, t_y likewise, t_w = log(G_w/P_w), t_h = log(G_h/P_h)."],
  ["Decoding", "Ĝ_x = P_x + P_w d_x, Ĝ_w = P_w exp(d_w)."],
  ["Why that parametrization", "Invariant to translation and scale; log makes size changes symmetric and positive."],
  ["Box regressor", "Ridge regression on pool5, λ = 1000, trained on proposals with IoU > 0.6. +4.3 mAP."],
  ["Transfer learning", "ImageNet pretraining + domain fine-tuning: +8 mAP; the paper's key methodological lesson."],
  ["Proposal recall", "Detector recall ≤ proposal recall. Average recall over IoU 0.5–1 predicts AP best."]
];

/* ================= questions ================= */
const QS = [
  { id: "props", type: "single", diff: 1,
    stem: "<p>How did R-CNN decide where to look for objects?</p>",
    options: [
      ["A sliding window over all positions and scales", "That is what proposals replaced."],
      ["About 2,000 class-agnostic region proposals per image from selective search", "Correct."],
      ["Anchors predicted by a region proposal network", "That came with Faster R-CNN (lesson 6.4)."],
      ["A grid of cells, each predicting boxes", "That is YOLO (lesson 6.5)."]
    ], correct: [1],
    explain: "Proposals turn detection into classifying a few thousand crops." },
  { id: "warp", type: "single", diff: 1,
    stem: "<p>How did R-CNN feed proposals of arbitrary shape into AlexNet?</p>",
    options: [
      ["It cropped the central square of each proposal.", "It did not crop."],
      ["It dilated each box by 16 pixels of context and warped it to 227 × 227, ignoring aspect ratio.", "Correct."],
      ["It used spatial pyramid pooling.", "That is SPPnet (lesson 6.3)."],
      ["It padded every proposal to 512 × 512.", "No."]
    ], correct: [1],
    explain: "Context padding beat other warping variants by 3–5 mAP points." },
  { id: "labels", type: "multi", diff: 2,
    stem: "<p>Which statements about R-CNN's training labels are correct? Select all that apply.</p>",
    options: [
      ["Fine-tuning treats proposals with IoU ≥ 0.5 to a ground-truth box as positives.", "Correct."],
      ["The SVMs use only ground-truth boxes as positives and proposals with IoU &lt; 0.3 as negatives.", "Correct."],
      ["Box regressors are trained on proposals with IoU &gt; 0.6 to a ground-truth box.", "Correct."],
      ["All three stages use the same IoU threshold of 0.5.", "Each stage used its own rule, a source of complexity."]
    ], correct: [0, 1, 2],
    explain: "Different labeling rules per stage were tuned separately; Fast R-CNN unified training." },
  { id: "svm", type: "single", diff: 2,
    stem: "<p>Why did R-CNN train SVMs on CNN features instead of using the fine-tuned network's softmax?</p>",
    options: [
      ["SVMs are faster at test time.", "Speed was not the reason."],
      ["The softmax gave lower mAP (50.9% vs 54.2%): fine-tuning used loose positives (IoU ≥ 0.5) that don't reward precise localization, and random rather than hard negatives.", "Correct."],
      ["Softmax cannot handle 20 classes.", "It can."],
      ["CNN features cannot be fine-tuned.", "They were fine-tuned."]
    ], correct: [1],
    explain: "Fast R-CNN later closed the gap with better sampling and joint training, dropping the SVMs." },
  { id: "tx", type: "numeric", diff: 1,
    stem: "<p>A proposal has center x = 50 and width 20; the ground truth has center x = 60 and width 40. What is t_x?</p>",
    answer: 0.5, tol: 0.005, unit: "",
    mistakes: { 10: "That is the raw pixel offset; divide by the proposal width (20).", 0.25: "Normalize by the proposal width, not the ground-truth width." },
    explain: "t_x = (60 − 50)/20 = 0.5." },
  { id: "tw", type: "numeric", diff: 1,
    stem: "<p>Same boxes: proposal width 20, ground-truth width 40. What is t_w? Three decimals.</p>",
    answer: 0.693, tol: 0.002, unit: "",
    mistakes: { 2: "That is the ratio itself; the target is its logarithm.", 1: "That is the relative difference (40 − 20)/20; R-CNN uses log(G_w/P_w).", 0.301: "That is log₁₀; the parametrization uses the natural log." },
    explain: "t_w = ln(40/20) = ln 2 ≈ 0.693." },
  { id: "inv", type: "single", diff: 2,
    stem: "<p>Why are box-regression targets normalized by the proposal size and taken in log space for width and height?</p>",
    options: [
      ["To make the network output integers.", "No."],
      ["So targets do not depend on the box's position or scale: the same correction pattern means the same target for small and large objects, and width changes are symmetric and always positive after decoding.", "Correct."],
      ["Because log is faster to compute.", "Not the reason."],
      ["To make IoU differentiable.", "That is the motivation for IoU-based losses, a different topic."]
    ], correct: [1],
    explain: "Scaling or translating both boxes leaves (t_x, t_y, t_w, t_h) unchanged." },
  { id: "pre", type: "single", diff: 1,
    stem: "<p>What did R-CNN show about pretraining?</p>",
    options: [
      ["Training from scratch on VOC worked better.", "VOC is far too small."],
      ["Supervised pretraining on ImageNet followed by fine-tuning on the small detection dataset gave large gains (about 8 mAP points from fine-tuning alone).", "Correct."],
      ["Pretraining only helped the SVMs.", "It provided the features everything else used."],
      ["Unsupervised pretraining was required.", "It used supervised ImageNet pretraining."]
    ], correct: [1],
    explain: "'Supervised pre-training on a large auxiliary dataset, followed by domain-specific fine-tuning' became standard practice." },
  { id: "cost", type: "numeric", diff: 2,
    stem: "<p>R-CNN runs AlexNet (about 0.72 G multiply–adds per crop) on 2,000 proposals per image. About how many tera multiply–adds is that per image? Two decimals.</p>",
    answer: 1.44, tol: 0.02, unit: "T",
    mistakes: { 0.72: "That is one crop in G; multiply by 2,000 and convert to T.", 1440: "That is in G; divide by 1,000 for T." },
    explain: "2,000 × 0.72 G = 1,440 G = 1.44 T multiply–adds, most of it recomputing overlapping pixels." },
  { id: "classes", type: "single", diff: 2,
    stem: "<p>Which part of R-CNN's test-time computation grows with the number of classes?</p>",
    options: [
      ["Selective search", "Class-agnostic."],
      ["The CNN feature extraction", "Shared by all classes."],
      ["The SVM scoring (a 2,000 × 4,096 by 4,096 × N matrix product) and per-class NMS and box regression, which are cheap", "Correct."],
      ["The warping", "Class-agnostic."]
    ], correct: [2],
    explain: "The paper notes that even 100k classes would take about 10 seconds of matrix multiplication on a CPU." },
  { id: "hnm", type: "single", diff: 2,
    stem: "<p>What problem does hard negative mining solve when training R-CNN's SVMs?</p>",
    options: [
      ["Too few positive examples", "Positives are the ground-truth boxes; mining targets negatives."],
      ["Millions of negative windows, almost all easy and irrelevant to the decision boundary, are too many to train on at once; mining repeatedly adds only the negatives that violate the margin.", "Correct."],
      ["Label noise in positives", "No."],
      ["Class imbalance between object classes", "It is about background vs object."]
    ], correct: [1],
    explain: "The same easy-negative problem reappears in dense detectors; focal loss (lesson 6.7) handles it differently." },
  { id: "ilsvrc", type: "single", diff: 1,
    stem: "<p>On the ILSVRC2013 detection test set (200 classes), how did R-CNN compare with OverFeat?</p>",
    options: [
      ["24.3% vs 31.4%: OverFeat was better.", "Reversed."],
      ["31.4% vs 24.3% mAP: R-CNN was clearly better.", "Correct."],
      ["They were within 1 point.", "The gap was 7 points."],
      ["R-CNN was not evaluated on ImageNet.", "It was."]
    ], correct: [1],
    explain: "OverFeat was much faster, though, applying the CNN convolutionally as a sliding window." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This decoder produces boxes with the right centers but wildly wrong sizes. What is the bug?</p><pre>def decode(P, d):            # P, d: (cx, cy, w, h) and (dx, dy, dw, dh)\n    cx = P[0] + P[2] * d[0]\n    cy = P[1] + P[3] * d[1]\n    w  = P[2] * d[2]\n    h  = P[3] * d[3]\n    return cx, cy, w, h</pre>",
    options: [
      ["The centers should be divided by the widths.", "Encoding divides; decoding multiplies."],
      ["Width and height targets are in log space: w = P_w · exp(d_w), h = P_h · exp(d_h). Multiplying by d directly gives near-zero or negative sizes.", "Correct."],
      ["cx should use P[3] and cy P[2].", "x pairs with width, y with height."],
      ["Nothing is wrong.", "A prediction d_w = 0 (no change) would give zero width here."]
    ], correct: [1],
    explain: "Many implementations also clamp d_w and d_h (e.g. at log(1000/16)) before exp to avoid overflow." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Viola–Jones face detector", "HOG pedestrian detector", "Deformable part models", "R-CNN", "OverFeat"],
    start: [2, 4, 0, 3, 1],
    explain: "2001 → 2005 → 2008 → November 2013 → December 2013." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how R-CNN works end to end, and why each design choice was made given what was available in 2013.",
    model: `<ul>
<li><b>Proposals (selective search, ~2,000/image):</b> a CNN was too expensive for exhaustive sliding windows; proposals reduce candidates by orders of magnitude while keeping high recall at IoU 0.5.</li>
<li><b>Warp to 227² with 16 px context:</b> AlexNet needs fixed-size input (because of FC layers); context helps classification.</li>
<li><b>CNN features from ImageNet-pretrained AlexNet, fine-tuned:</b> VOC is too small to train a CNN; transfer from ImageNet then fine-tuning on warped proposals (IoU ≥ 0.5 positives, 32/128 per batch) gave +8 mAP.</li>
<li><b>Per-class linear SVMs:</b> trained on fc7 features with tighter labels (GT positives, IoU &lt; 0.3 negatives) and hard negative mining; outperformed softmax (54.2 vs 50.9).</li>
<li><b>NMS per class</b> to remove duplicates.</li>
<li><b>Box regression</b> (ridge on pool5, normalized log-space targets) to fix localization: +4.3 mAP.</li>
</ul>
<p><b>Results:</b> VOC 2007 58.5% (66.0% with VGG-16) vs DPM 33.7%; VOC 2012 53.3%.</p>
<p><b>Costs:</b> 13 s/image GPU; multi-stage training with features cached on disk (hundreds of GB); three separate objectives.</p>`,
    must: ["All stages in order", "Why proposals and warping", "Pretraining + fine-tuning"],
    nice: ["SVM vs softmax reasoning", "Box regression parametrization"],
    senior: ["Quantified costs and what later work fixed", "Labeling thresholds per stage"],
    flags: ["Says R-CNN uses an RPN", "Omits box regression"],
    follow: ["Why does the warp ignore aspect ratio?", "How would you speed this up without changing accuracy?", "What limits the recall of R-CNN?"] },
  { id: "param", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the R-CNN box-regression parametrization, show it is invariant to translation and scale, and explain what would go wrong with raw pixel offsets.",
    model: `<p><b>Targets:</b> \\(t_x = (G_x - P_x)/P_w\\), \\(t_y = (G_y - P_y)/P_h\\), \\(t_w = \\log(G_w/P_w)\\), \\(t_h = \\log(G_h/P_h)\\). <b>Decode:</b> \\(\\hat G_x = P_x + P_w d_x\\), \\(\\hat G_w = P_w e^{d_w}\\).</p>
<p><b>Translation:</b> adding \\(c\\) to all x-coordinates changes \\(G_x - P_x\\) by 0 and widths not at all → targets unchanged.</p>
<p><b>Scale:</b> multiplying all coordinates by \\(s\\): \\((sG_x - sP_x)/(sP_w) = t_x\\); \\(\\log(sG_w/(sP_w)) = t_w\\) → unchanged.</p>
<p><b>Why log for size:</b> ratio 2 and 0.5 map to ±0.693 (symmetric); any real prediction decodes to a positive width; additive errors in log space are relative errors in size.</p>
<p><b>Raw pixel offsets:</b> target magnitudes scale with object size, so a 10-pixel correction is huge for a small object and negligible for a large one; regression from features (which are roughly scale-normalized after warping) would have to learn size-dependent outputs; loss would be dominated by large objects; widths could become negative.</p>
<p><b>Training detail:</b> targets are usually standardized (divided by their std, e.g. 0.1/0.2 in Faster R-CNN) to balance against the classification loss.</p>`,
    must: ["Four target formulas and decoding", "Proof of translation/scale invariance", "Problems with raw offsets"],
    nice: ["Symmetry of log ratios", "Target standardization"],
    senior: ["Interaction with warped (scale-normalized) features", "Loss balancing across object sizes"],
    flags: ["Uses log of the center offset", "Normalizes by ground-truth size"],
    follow: ["Why do Faster R-CNN implementations clamp d_w before exp?", "How do IoU-based losses relate?", "What would you regress for rotated boxes?"] },
  { id: "speed", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You inherit a crop-and-classify detection pipeline (proposals, then a CNN on each crop) that takes 8 s per image and must run in under 500 ms. How do you get there?",
    model: `<p><b>Profile first:</b> proposal generation vs CNN vs post-processing; disk/IO; CPU vs GPU usage.</p>
<ul>
<li><b>Share computation:</b> run the backbone once on the whole image and pool features per region (RoI pooling/RoIAlign, Fast R-CNN) instead of per-crop passes: removes ~100× redundant convolution.</li>
<li><b>Replace hand-crafted proposals:</b> selective search (~2 s CPU) → a learned RPN sharing the backbone (Faster R-CNN), or a one-stage detector if accuracy permits.</li>
<li><b>Fewer proposals:</b> 300 learned proposals instead of 2,000 with similar recall.</li>
<li><b>Batching:</b> if crops must stay (e.g. very high-res classifier), batch them on the GPU, use FP16/INT8 and TensorRT.</li>
<li><b>Resolution and backbone:</b> appropriate input size, efficient backbone (module 5).</li>
<li><b>Validate</b> accuracy (AP, per-class recall) after each change; keep the crop classifier only where it adds value (e.g. a second-stage verifier on few candidates).</li>
</ul>`,
    must: ["Profiling", "Shared features (RoI pooling)", "Learned proposals or one-stage"],
    nice: ["Fewer proposals with similar recall", "Precision/runtime optimizations"],
    senior: ["Keep a verifier stage only where valuable", "Accuracy validation after each change"],
    flags: ["Only buys a faster GPU", "Removes NMS to save time"],
    follow: ["What is RoIAlign and why does it matter?", "When would you keep a separate crop classifier?", "How do you measure proposal recall?"] },
  { id: "props", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare sliding windows, hand-crafted region proposals (selective search) and learned proposals (RPN) as ways to decide where a detector looks.",
    model: `<ul>
<li><b>Sliding windows:</b> exhaustive over positions, scales, aspect ratios; complete coverage but enormous numbers of windows; affordable only with cheap features or when computed convolutionally on a shared feature map (OverFeat; this idea returns as dense one-stage detection).</li>
<li><b>Selective search / EdgeBoxes:</b> bottom-up grouping or edge-based scoring; ~2,000 boxes with high recall at IoU 0.5; class-agnostic, no training; but slow on CPU (~2 s), not tuned to the dataset, recall drops at higher IoU, separate from the network.</li>
<li><b>RPN:</b> a small conv head on shared backbone features predicts objectness and box offsets for anchors at every position; nearly free (~10 ms); trained on the data, high recall with ~300 proposals; can be biased toward training categories.</li>
</ul>
<p><b>Trend:</b> from exhaustive → hand-crafted sparse → learned sparse → learned dense (one-stage) → learned sparse queries (DETR). The key metrics are recall at a budget, localization quality (AR over IoUs), and cost.</p>`,
    must: ["Coverage vs number of candidates", "Speed differences", "Learned vs hand-crafted"],
    nice: ["Recall/AR as evaluation", "OverFeat's convolutional sliding window"],
    senior: ["Category bias of learned proposals for novel classes", "Trend to dense and query-based detectors"],
    flags: ["Says proposals are class-specific in R-CNN", "Ignores recall ceiling"],
    follow: ["How would proposals handle unseen classes?", "Why is AR a better predictor of AP than recall@0.5?", "Is a one-stage detector a sliding window?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l02",
  setup() {
    Pipe.init(); Bb.init(); Rc.init();
    Course.onTheme(() => { Pipe.render(); Bb.render(); Rc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
