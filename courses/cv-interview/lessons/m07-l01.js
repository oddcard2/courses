/* Lesson 7.1 · Segmentation task zoo and metrics */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

/* ================= semantic metrics ================= */
const Mt = (function () {
  const W = 20, H = 14, C = 14, NAMES = ["sky", "building", "road", "car", "person", "pole"];
  const COL = ["#8ecae6", "#9e8f7a", "#6c757d", "#2f6fdb", "#d9822b", "#c2185b"];
  let gt = [], pred = [], brush = 0, painting = false;
  function makeGT() {
    const g = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      let k = r <= 4 ? 0 : r <= 8 ? 1 : 2;
      if (c >= 3 && c <= 9 && r >= 8 && r <= 11) k = 3;
      if (c >= 13 && c <= 14 && r >= 6 && r <= 11) k = 4;
      if (c === 17 && r >= 2 && r <= 11) k = 5;
      g.push(k);
    }
    return g;
  }
  const at = (m, r, c) => (r < 0 || r >= H || c < 0 || c >= W) ? -1 : m[r * W + c];
  function preset(p) {
    const g = gt.slice();
    if (p === 1) { for (let r = 2; r <= 11; r++) g[r * W + 17] = r <= 4 ? 0 : r <= 8 ? 1 : 2; }
    else if (p === 2) {
      const rnd = mulberry32(17);
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].map(([a, b]) => at(gt, a, b)).filter(v => v >= 0 && v !== gt[r * W + c]);
        if (nb.length && rnd() < 0.4) g[r * W + c] = nb[Math.floor(rnd() * nb.length)];
      }
    } else if (p === 3) {
      for (let r = 7; r <= 12; r++) for (let c = 2; c <= 10; c++) if (gt[r * W + c] !== 4 && gt[r * W + c] !== 5) g[r * W + c] = 3;
    } else if (p === 4) {
      for (let r = 0; r < H; r++) for (let c = W - 1; c >= 0; c--) g[r * W + c] = c === 0 ? gt[r * W] : gt[r * W + c - 1];
    }
    pred = g;
  }
  function boundary(m) {
    const b = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const v = m[r * W + c];
      b.push([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(([a, d]) => { const u = at(m, a, d); return u >= 0 && u !== v; }));
    }
    return b;
  }
  function near(b, r, c) { return b[r * W + c]; }
  function render() {
    const K = 6, n = Array.from({ length: K }, () => new Array(K).fill(0));
    gt.forEach((g, i) => n[g][pred[i]]++);
    const t = n.map(r => r.reduce((a, b) => a + b, 0)), p = n[0].map((_, j) => n.reduce((a, r) => a + r[j], 0));
    const iou = n.map((r, i) => r[i] / (t[i] + p[i] - r[i] || 1)), dice = n.map((r, i) => 2 * r[i] / (t[i] + p[i] || 1));
    const acc = n.reduce((a, r, i) => a + r[i], 0) / gt.length, miou = iou.reduce((a, b) => a + b, 0) / K, mdice = dice.reduce((a, b) => a + b, 0) / K;
    const bg = boundary(gt), bp = boundary(pred);
    let tpP = 0, nP = 0, tpR = 0, nR = 0;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (bp[r * W + c]) { nP++; if (near(bg, r, c)) tpP++; }
      if (bg[r * W + c]) { nR++; if (near(bp, r, c)) tpR++; }
    }
    const P = nP ? tpP / nP : 1, R = nR ? tpR / nR : 1, bf = P + R ? 2 * P * R / (P + R) : 0;
    const svg = $("#svgMt"); svg.innerHTML = "";
    [[gt, 10, "Ground truth"], [pred, 340, "Prediction (paint here)"]].forEach(([m, x0, lab]) => {
      txt(svg, { x: x0, y: 14, class: "ks-t" }, lab);
      const g = svgEl("g", {}, svg);
      m.forEach((v, i) => svgEl("rect", { x: x0 + (i % W) * C, y: 22 + Math.floor(i / W) * C, width: C - 0.6, height: C - 0.6, fill: COL[v] }, g));
      if (m === pred) gt.forEach((v, i) => { if (v !== pred[i]) svgEl("rect", { x: x0 + (i % W) * C + 4, y: 22 + Math.floor(i / W) * C + 4, width: C - 8.6, height: C - 8.6, fill: "none", stroke: "#fff", "stroke-width": 1.4 }, g); });
    });
    const y0 = 236, bw = 96;
    NAMES.forEach((nm, k) => {
      const x = 10 + k * 104;
      svgEl("rect", { x, y: y0 + 60 - 60 * iou[k], width: bw - 20, height: Math.max(0.5, 60 * iou[k]), fill: COL[k] }, svg);
      svgEl("rect", { x, y: y0, width: bw - 20, height: 60, fill: "none", stroke: css("--line") }, svg);
      txt(svg, { x: x + (bw - 20) / 2, y: y0 + 76, "text-anchor": "middle" }, nm);
      txt(svg, { x: x + (bw - 20) / 2, y: y0 + 92, "text-anchor": "middle", class: "ks-t" }, iou[k].toFixed(2));
    });
    txt(svg, { x: 10, y: y0 - 6 }, "IoU per class (white squares on the prediction mark wrong cells)");
    $("#mtRes").innerHTML = resCells([
      ["Pixel accuracy", (100 * acc).toFixed(1) + "%", `${n.reduce((a, r, i) => a + r[i], 0)} of ${gt.length} cells`],
      ["Mean IoU", (100 * miou).toFixed(1) + "%", "average over 6 classes"],
      ["Mean Dice", (100 * mdice).toFixed(1) + "%", "always ≥ IoU per class"],
      ["Boundary F-score", (100 * bf).toFixed(1) + "%", `precision ${(100 * P).toFixed(0)}%, recall ${(100 * R).toFixed(0)}%, exact border cells`]
    ]);
  }
  function paint(e) {
    const p = svgPt($("#svgMt"), e), c = Math.floor((p.x - 340) / C), r = Math.floor((p.y - 22) / C);
    if (c >= 0 && c < W && r >= 0 && r < H && pred[r * W + c] !== brush) { pred[r * W + c] = brush; render(); }
  }
  function init() {
    gt = makeGT(); preset(0);
    segInit("mtP", 0, v => { preset(v); render(); });
    segInit("mtB", brush, v => { brush = v; });
    const svg = $("#svgMt"); svg.style.touchAction = "none";
    svg.addEventListener("pointerdown", e => { const p = svgPt(svg, e); if (p.x >= 340 && p.y >= 22 && p.y <= 22 + H * C) { painting = true; svg.setPointerCapture(e.pointerId); paint(e); } });
    svg.addEventListener("pointermove", e => { if (painting) paint(e); });
    const end = () => { painting = false; }; svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    render();
  }
  return { init, render };
})();

/* ================= panoptic quality ================= */
const Pq = (function () {
  const W = 48, H = 16, C = 13.5, PW = 6, PH = 9, Y0 = 5;
  const PEOPLE = [{ n: "A", x: 1 }, { n: "B", x: 10 }, { n: "C", x: 22 }, { n: "D", x: 28 }, { n: "E", x: 40 }];
  const rectCells = (x, y, w, h) => { const s = new Set(); for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (c >= 0 && c < W && r >= 0 && r < H) s.add(r * W + c); return s; };
  const iouSet = (a, b) => { let I = 0; a.forEach(v => { if (b.has(v)) I++; }); return I / (a.size + b.size - I); };
  function render() {
    const s = +$("#pqS").value, merge = $("#pqM").checked, fps = $("#pqF").checked, miss = $("#pqN").checked;
    $("#pqSOut").textContent = s;
    const gts = PEOPLE.map(p => ({ n: p.n, cells: rectCells(p.x, Y0, PW, PH), x: p.x }));
    let preds = [];
    PEOPLE.forEach((p, i) => {
      if (miss && p.n === "E") return;
      if (merge && p.n === "D") return;
      if (merge && p.n === "C") { preds.push({ n: "C+D", cells: rectCells(p.x + s, Y0, 2 * PW, PH), x: p.x + s, w: 2 * PW }); return; }
      preds.push({ n: p.n, cells: rectCells(p.x + s, Y0, PW, PH), x: p.x + s, w: PW });
    });
    if (fps) { preds.push({ n: "fp1", cells: rectCells(18, 0, 3, 3), x: 18, w: 3, y: 0, h: 3 }); preds.push({ n: "fp2", cells: rectCells(36, 1, 2, 3), x: 36, w: 2, y: 1, h: 3 }); }
    /* remove overlaps between predictions (panoptic outputs are non-overlapping): later ones lose shared cells */
    const taken = new Set(); preds.forEach(p => { p.cells = new Set([...p.cells].filter(v => !taken.has(v))); p.cells.forEach(v => taken.add(v)); });
    const tp = [], usedG = new Set();
    preds.forEach(p => { p.best = 0; gts.forEach(g => { const v = iouSet(p.cells, g.cells); if (v > p.best) p.best = v; if (v > 0.5) { tp.push(v); usedG.add(g.n); p.match = true; } }); });
    const nTP = tp.length, nFP = preds.filter(p => !p.match).length, nFN = gts.length - usedG.size;
    const sq = nTP ? tp.reduce((a, b) => a + b, 0) / nTP : 0, rq = nTP / (nTP + 0.5 * nFP + 0.5 * nFN || 1), pq = sq * rq;
    const svg = $("#svgPq"); svg.innerHTML = "";
    const ox = 16, oy = 14;
    svgEl("rect", { x: ox, y: oy, width: W * C, height: H * C, fill: css("--sunk") }, svg);
    const PAL = ["#2f6fdb", "#2a9d6f", "#8e44ad", "#d9822b", "#0097a7", "#c2185b", "#7cb342"];
    preds.forEach((p, i) => {
      const g = svgEl("g", { opacity: 0.5 }, svg);
      p.cells.forEach(v => svgEl("rect", { x: ox + (v % W) * C, y: oy + Math.floor(v / W) * C, width: C, height: C, fill: PAL[i % PAL.length] }, g));
    });
    gts.forEach(g => {
      svgEl("rect", { x: ox + g.x * C, y: oy + Y0 * C, width: PW * C, height: PH * C, fill: "none", stroke: css("--ink"), "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: ox + (g.x + PW / 2) * C, y: oy + (Y0 + PH) * C + 16, "text-anchor": "middle", class: "ks-t" }, g.n);
    });
    preds.forEach(p => {
      const cs = [...p.cells]; if (!cs.length) return;
      const minR = Math.min(...cs.map(v => Math.floor(v / W))), cx = cs.reduce((a, v) => a + v % W, 0) / cs.length;
      const t = txt(svg, { x: ox + (cx + 0.5) * C, y: oy + minR * C - 4, "text-anchor": "middle", class: "ks-t" }, p.best.toFixed(2));
      t.style.fill = css(p.match ? "--good" : "--bad");
    });
    $("#pqRes").innerHTML = resCells([
      ["TP · FP · FN", `${nTP} · ${nFP} · ${nFN}`, "match if IoU > 0.5"],
      ["SQ", sq.toFixed(3), "mean IoU of matched pairs"],
      ["RQ", rq.toFixed(3), "TP / (TP + ½FP + ½FN)"],
      ["PQ", pq.toFixed(3), "SQ × RQ"]
    ]);
  }
  function init() { $("#pqS").addEventListener("input", render); ["#pqM", "#pqF", "#pqN"].forEach(s => $(s).addEventListener("change", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Three tasks", "Semantic: class per pixel. Instance: mask per thing object. Panoptic: every pixel gets a class, things also an id; no overlaps."],
  ["Stuff vs things", "Stuff: amorphous, uncountable (sky, road). Things: countable objects (car, person). A dataset decision."],
  ["Pixel accuracy", "Correct pixels / all pixels. Dominated by large classes; can be high while small classes are missed."],
  ["IoU per class", "TP / (TP + FP + FN), from the confusion matrix accumulated over the dataset."],
  ["mIoU", "Mean of per-class IoU; every class counts equally. Standard on VOC, Cityscapes, ADE20K."],
  ["Dice", "2TP / (2TP + FP + FN) = 2J / (1 + J). IoU 0.5 ↔ Dice 0.667. Medical convention."],
  ["Mask AP", "Detection AP with mask IoU; COCO averages IoU 0.5–0.95. Stricter than box AP."],
  ["PQ", "Σ IoU of matches / (TP + ½FP + ½FN); match iff IoU > 0.5 (unique by construction)."],
  ["PQ = SQ × RQ", "SQ: mean matched IoU (mask quality). RQ: F1 of segments (recognition)."],
  ["Boundary IoU", "IoU restricted to a band of width d (2% of diagonal) inside each contour; sensitive to edges of large objects."],
  ["Aggregation", "Dataset-level confusion matrix ≠ mean of per-image IoUs. Always state which."],
  ["Annotation cost", "COCO mask ≈ 80 s per instance; Cityscapes fine ≈ 1.5 h per image. Drives weak supervision."]
];

/* ================= questions ================= */
const QS = [
  { id: "task", type: "single", diff: 1,
    stem: "<p>A robot must count apples on a tree and also know which pixels are leaves and sky. Which task fits best?</p>",
    options: [
      ["Semantic segmentation", "It would merge touching apples into one region."],
      ["Instance segmentation", "It ignores stuff such as leaves and sky."],
      ["Panoptic segmentation", "Correct: instances for things (apples), classes for stuff."],
      ["Object detection", "No pixel labels."]
    ], correct: [2],
    explain: "Panoptic segmentation covers every pixel with stuff classes or thing instances." },
  { id: "pa", type: "single", diff: 1,
    stem: "<p>A street-scene model reaches 96% pixel accuracy but 41% mIoU. What is the most likely explanation?</p>",
    options: [
      ["The metric is computed incorrectly.", "Both can be correct."],
      ["Large classes (road, sky, building) are right, while several small classes (poles, signs, riders) are mostly wrong; pixel accuracy is dominated by large classes, mIoU weights classes equally.", "Correct."],
      ["The model overfits.", "Not implied by the gap."],
      ["The image resolution is too high.", "Unrelated."]
    ], correct: [1],
    explain: "Always look at per-class IoU." },
  { id: "iou", type: "numeric", diff: 1,
    stem: "<p>For class \"car\", 800 pixels are correctly predicted, 200 car pixels are predicted as something else, and 300 non-car pixels are predicted as car. What is the car IoU? Three decimals.</p>",
    answer: 0.615, tol: 0.002, unit: "",
    mistakes: { 0.8: "That is recall, TP / (TP + FN).", 0.727: "That is precision, TP / (TP + FP).", 0.762: "That is Dice." },
    explain: "800 / (800 + 200 + 300) = 0.615." },
  { id: "dice", type: "numeric", diff: 1,
    stem: "<p>A mask has IoU 0.6 with the ground truth. What is its Dice coefficient? Three decimals.</p>",
    answer: 0.75, tol: 0.002, unit: "",
    mistakes: { 0.6: "Dice = 2J / (1 + J), not equal to IoU.", 0.429: "That is J / (2 − J) applied the wrong way round." },
    explain: "2 × 0.6 / 1.6 = 0.75." },
  { id: "agg", type: "single", diff: 2,
    stem: "<p>Team A reports mIoU from a confusion matrix accumulated over the whole validation set; team B averages the per-image mIoU. Same model, different numbers. Why?</p>",
    options: [
      ["One of them has a bug.", "Both are legitimate, but different."],
      ["Per-image averaging gives every image equal weight and handles absent or tiny classes per image (often as 0 or excluded), while dataset-level accumulation weights by pixel count; the two summaries differ and can even rank models differently.", "Correct."],
      ["IoU is not additive, so only per-image values are valid.", "Accumulating counts is the standard."],
      ["Because of floating-point error", "Far too large a difference."]
    ], correct: [1],
    explain: "Standard benchmarks use the dataset-level matrix; state your choice." },
  { id: "pq", type: "numeric", diff: 2,
    stem: "<p>For one class: 3 matched segments with IoUs 0.9, 0.8 and 0.7, 1 false positive and 2 false negatives. What is PQ? Three decimals.</p>",
    answer: 0.533, tol: 0.003, unit: "",
    mistakes: { 0.8: "That is SQ only; multiply by RQ = 3 / 4.5.", 0.667: "That is RQ only.", 0.4: "FP and FN count with weight ½ each." },
    explain: "SQ = 0.8, RQ = 3 / (3 + 0.5 + 1) = 0.667, PQ = 0.533." },
  { id: "pqm", type: "single", diff: 2,
    stem: "<p>Why does panoptic quality need no matching algorithm (unlike AP)?</p>",
    options: [
      ["Because it ignores small segments", "It doesn't."],
      ["Because panoptic segments don't overlap and a match requires IoU > 0.5, each prediction can match at most one ground truth and vice versa", "Correct."],
      ["Because predictions are sorted by score", "PQ uses no scores."],
      ["Because it uses the Hungarian algorithm", "Not needed."]
    ], correct: [1],
    explain: "Two disjoint ground truths cannot both have IoU > 0.5 with the same prediction." },
  { id: "merge", type: "single", diff: 2,
    stem: "<p>A panoptic model merges two touching, equally sized people into one segment that covers both exactly. How is this counted?</p>",
    options: [
      ["1 TP with IoU 1.0", "IoU with each person is about 0.5, not above it."],
      ["2 FN and 1 FP: the merged segment has IoU ≈ 0.5 with each person, which is not > 0.5", "Correct."],
      ["1 TP and 1 FN", "Neither pair exceeds 0.5."],
      ["It is ignored", "No."]
    ], correct: [1],
    explain: "One merge error costs both recognition terms." },
  { id: "maskap", type: "single", diff: 2,
    stem: "<p>Why is mask AP typically lower than box AP for the same instance segmentation model?</p>",
    options: [
      ["Mask AP uses fewer IoU thresholds.", "Same thresholds."],
      ["Mask IoU is stricter: small boundary errors on thin or irregular objects remove a large fraction of mask pixels, while the box can still overlap well", "Correct."],
      ["Masks are evaluated at lower resolution.", "Not inherent."],
      ["Mask AP ignores small objects.", "No."]
    ], correct: [1],
    explain: "Mask R-CNN R101-FPN: 38.2 box AP vs 35.7 mask AP on COCO test-dev." },
  { id: "biou", type: "single", diff: 2,
    stem: "<p>Two models have the same mask AP on large objects, but one has visibly better edges. Which metric would separate them?</p>",
    options: [
      ["Pixel accuracy", "Even less sensitive to edges."],
      ["Boundary IoU / Boundary AP, which measure overlap only near the contours", "Correct."],
      ["Recognition quality (RQ)", "Counts matches, not edges."],
      ["Frequency-weighted IoU", "Still dominated by interiors."]
    ], correct: [1],
    explain: "For large objects, interior pixels dominate mask IoU." },
  { id: "multi", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["Instance segmentation masks may overlap; panoptic segments may not.", "Correct."],
      ["mIoU gives every class equal weight.", "Correct."],
      ["Dice and IoU can rank two single masks differently.", "For one mask pair they are monotonically related; ranking is the same."],
      ["PQ for stuff classes uses one segment per class per image.", "Correct."],
      ["Semantic segmentation distinguishes two touching cars.", "It doesn't."]
    ], correct: [0, 1, 3],
    explain: "Averages of Dice and IoU over many masks can rank models differently, but single masks cannot." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This mIoU code reports values that are too high on Cityscapes, which uses label 255 for ignored pixels. Why?</p><pre>K = 19\nvalid = gt &lt; 255\nhist = np.bincount(K * gt[valid] + pred[valid], minlength=K * K).reshape(K, K)\niou = np.diag(hist) / (hist.sum(0) + hist.sum(1) - np.diag(hist))\nmiou = np.nanmean(iou)</pre>",
    options: [
      ["np.bincount cannot handle 2D arrays.", "Inputs are flattened by the mask indexing."],
      ["Classes absent from both ground truth and prediction give 0/0 = NaN and are skipped by nanmean, so mIoU is averaged over fewer classes. On a small subset this inflates the score; compute over the full dataset and report which classes were present.", "Correct: a classic subset-evaluation pitfall."],
      ["The ignore label should be 0.", "Cityscapes uses 255."],
      ["hist.sum(0) and hist.sum(1) are swapped.", "IoU is symmetric in those two terms."]
    ], correct: [1],
    explain: "Also check that predictions never contain 255 or values ≥ K, which would break bincount's shape." },
  { id: "hum", type: "single", diff: 2,
    stem: "<p>Human annotators re-labeling Cityscapes images agreed with the originals at PQ 69.7. What should you conclude about a model with PQ 66?</p>",
    options: [
      ["It is near the maximum possible score.", "The human number is not an upper bound."],
      ["Annotation noise limits how precisely PQ can be measured; differences of a point or two may be within label noise, and the human number is a reference, not a ceiling.", "Correct."],
      ["The dataset is badly labeled.", "Not implied."],
      ["The model is better than humans on RQ.", "Unknown from this number."]
    ], correct: [1],
    explain: "Models have since surpassed the human-consistency PQ on some datasets." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these datasets and metrics in chronological order, earliest first.</p>",
    items: ["PASCAL VOC segmentation challenge", "COCO instance masks", "Cityscapes", "Panoptic quality (PQ)", "SA-1B"],
    start: [3, 0, 4, 2, 1],
    explain: "2007 → 2014 → 2016 → 2019 → 2023." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "metrics", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain pixel accuracy, mIoU, Dice, mask AP and PQ: what each measures, its blind spots, and when you would use it.",
    model: `<ul>
<li><b>Pixel accuracy:</b> fraction of correct pixels; dominated by frequent classes; fine for balanced binary tasks, misleading for scene parsing.</li>
<li><b>mIoU:</b> per-class TP/(TP + FP + FN) from a dataset-level confusion matrix, averaged over classes; equal class weight; insensitive to instance separation and to boundary quality on large regions. Standard for semantic segmentation.</li>
<li><b>Dice:</b> 2TP/(2TP + FP + FN) = 2J/(1 + J); same ranking as IoU for one mask; medical convention; often paired with surface distances (HD95).</li>
<li><b>Mask AP:</b> detection AP with mask IoU over thresholds 0.5–0.95; requires scores and handles overlapping instances; ignores stuff; stricter than box AP.</li>
<li><b>PQ:</b> SQ × RQ with unique matching at IoU > 0.5; unified for stuff and things; no scores, so it evaluates a single operating point; a merge or split error costs heavily.</li>
<li><b>Boundary metrics:</b> boundary F, Boundary IoU when edges matter.</li>
</ul>
<p><b>Use:</b> pick according to the downstream decision; report per-class numbers, the aggregation method, ignore handling and evaluation resolution.</p>`,
    must: ["Correct definitions", "Blind spot for each", "Task-to-metric mapping"],
    nice: ["Dice–IoU relation", "PQ decomposition"],
    senior: ["Aggregation choices", "Metric tied to the product decision"],
    flags: ["Claims pixel accuracy is fine for imbalanced classes", "Confuses mask AP and mIoU"],
    follow: ["How would you evaluate a lane-marking segmenter?", "Why does PQ not need scores?", "When would you prefer HD95 to Dice?"] },
  { id: "pqderiv", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the decomposition PQ = SQ × RQ and prove that IoU > 0.5 matching is unique for non-overlapping segments. Then compute PQ for an example.",
    model: `<p><b>Decomposition:</b> PQ = Σ_TP IoU / (|TP| + ½|FP| + ½|FN|). Multiply and divide by |TP|: PQ = (Σ_TP IoU / |TP|) × (|TP| / (|TP| + ½|FP| + ½|FN|)) = SQ × RQ. SQ is the mean IoU of matched segments; RQ is the F1 score (2TP / (2TP + FP + FN)).</p>
<p><b>Uniqueness:</b> suppose prediction p has IoU > 0.5 with ground truths g₁ ≠ g₂. IoU > 0.5 implies |p ∩ g| > ½|p ∪ g| ≥ ½|p|. So |p ∩ g₁| + |p ∩ g₂| > |p|. But g₁ and g₂ are disjoint, so p ∩ g₁ and p ∩ g₂ are disjoint subsets of p: contradiction. The symmetric argument shows each g matches at most one p.</p>
<p><b>Example:</b> IoUs 0.9, 0.8, 0.8, 0.7; 1 FP; 1 FN: SQ = 3.2/4 = 0.8; RQ = 4/(4 + 0.5 + 0.5) = 0.8; PQ = 0.64.</p>`,
    must: ["Algebraic decomposition", "Uniqueness proof", "Correct example"],
    nice: ["RQ as F1", "Per-class averaging"],
    senior: ["Consequences: no score ranking, single operating point", "Merge/split penalties"],
    flags: ["Uses ≥ 0.5 for matching", "Forgets the ½ factors"],
    follow: ["What happens to PQ for stuff classes?", "How are void and crowd regions handled?", "Why might PQ disagree with mask AP?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your segmentation model's validation mIoU is 78%, but the product team says outputs look bad on thin structures (wires, poles) and object edges. Investigate.",
    model: `<ul>
<li><b>Per-class IoU:</b> thin classes may have low IoU hidden by the average of large classes; check them and their pixel counts.</li>
<li><b>Boundary metrics:</b> compute boundary F-score or Boundary IoU; mIoU barely changes with edge errors on large regions.</li>
<li><b>Evaluation resolution:</b> are labels downsampled to the output stride before evaluation? Evaluate at full resolution; output stride 8 or 16 with bilinear upsampling blurs thin structures.</li>
<li><b>Label quality:</b> are thin structures annotated consistently (or ignored)? Check annotation guidelines and ignore masks.</li>
<li><b>Model fixes:</b> lower output stride or decoder with skip connections (7.3), boundary-aware losses, class-balanced or Lovász losses, higher input resolution, test-time augmentation; point-based refinement (PointRend).</li>
<li><b>Report:</b> add per-class IoU and boundary metrics to the dashboard so regressions are visible.</li>
</ul>`,
    must: ["Per-class analysis", "Boundary metric", "Resolution of prediction and evaluation"],
    nice: ["Label consistency", "Specific model changes"],
    senior: ["Changing the reported metrics to match product needs", "Slice-based evaluation"],
    flags: ["Trains longer without diagnosis", "Only looks at mIoU"],
    follow: ["How would you weight a loss toward thin structures?", "What output stride would you use?", "How do you evaluate wires annotated as 1-pixel lines?"] },
  { id: "design", code: "S", label: "System design", diff: 2,
    prompt: "Design the evaluation plan for a surgical-video instrument segmentation model that will drive an overlay in the operating room.",
    model: `<ul>
<li><b>Task definition:</b> instance (which instrument) or semantic (instrument vs tissue)? Overlay of tool tips may need instance and part segmentation (shaft, tip, jaws).</li>
<li><b>Metrics:</b> per-class Dice/IoU for parts; instance-level recall at fixed false-positive rate; boundary F or surface distance around tips; temporal stability (frame-to-frame IoU or flicker rate).</li>
<li><b>Data splits:</b> by patient and by hospital/surgeon to measure generalization; separate rare conditions (smoke, blood, specular highlights).</li>
<li><b>Latency:</b> end-to-end per frame at video rate; evaluate quality at the deployed resolution and precision (FP16/INT8).</li>
<li><b>Label noise:</b> double-annotate a subset; report inter-annotator agreement.</li>
<li><b>Safety:</b> define failure modes (missed tip, overlay on tissue), acceptance thresholds with clinicians, and monitoring after deployment.</li>
</ul>`,
    must: ["Metric choice tied to use", "Patient/site splits", "Temporal and latency evaluation"],
    nice: ["Part-level metrics", "Hard-condition slices"],
    senior: ["Inter-annotator agreement", "Clinical acceptance criteria"],
    flags: ["Random frame-level split", "Only reports mIoU"],
    follow: ["How do you measure flicker?", "What split leaks information?", "How would you set the operating threshold?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l01",
  setup() {
    Mt.init(); Pq.init();
    Course.onTheme(() => { Mt.render(); Pq.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
