/* Lesson 7.6 · MaskFormer and Mask2Former */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function rgb(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}

/* ================= queries to segmentation ================= */
const Qi = (function () {
  const W = 48, H = 32, CLS = ["sky", "road", "car", "person"], COL = ["#8ecae6", "#6c757d", "#2f6fdb", "#d9822b"];
  const INST = ["#8ecae6", "#6c757d", "#2f6fdb", "#7cb342", "#d9822b", "#8e44ad", "#c2185b"];
  const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const carA = rect(4, 17, 17, 25), carB = rect(22, 18, 35, 26), person = rect(40, 8, 43, 27);
  let gtSem = null, gtSeg = null, Q = null, mode = 0;
  function blur(f, r) {
    const a = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const u = x + dx, v = y + dy; if (u >= 0 && u < W && v >= 0 && v < H) { s += f(u, v) ? 1 : 0; n++; } }
      a[y * W + x] = Math.min(0.97, 0.03 + 0.94 * s / n);
    }
    return a;
  }
  function build() {
    gtSem = new Uint8Array(W * H); gtSeg = new Int8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let c = y <= 15 ? 0 : 1, s = c;
      if (carA(x, y)) { c = 2; s = 2; } else if (carB(x, y)) { c = 2; s = 3; } else if (person(x, y)) { c = 3; s = 4; }
      gtSem[i] = c; gtSeg[i] = s;
    }
    const sky = (x, y) => gtSeg[y * W + x] === 0, road = (x, y) => gtSeg[y * W + x] === 1;
    Q = [
      { p: [0.92, 0.02, 0.01, 0.01, 0.04], m: blur(sky, 1) },
      { p: [0.02, 0.90, 0.03, 0.01, 0.04], m: blur(road, 1) },
      { p: [0.01, 0.04, 0.85, 0.02, 0.08], m: blur(carA, 1) },
      { p: [0.01, 0.05, 0.75, 0.02, 0.17], m: blur(carB, 1) },
      { p: [0.05, 0.02, 0.03, 0.60, 0.30], m: blur(person, 1) },
      { p: [0.01, 0.04, 0.48, 0.02, 0.45], m: blur(rect(6, 16, 19, 24), 2), dup: true },
      { p: [0.03, 0.03, 0.03, 0.01, 0.90], m: blur((x, y) => (x - 24) ** 2 + (y - 8) ** 2 < 30, 2) }
    ];
  }
  function render() {
    const thr = +$("#qiT").value, dup = $("#qiD").checked; $("#qiTOut").textContent = thr.toFixed(2);
    const qs = Q.filter(q => dup || !q.dup);
    const svg = $("#svgQi"); svg.innerHTML = "";
    const ac = rgb(css("--accent").trim());
    qs.forEach((q, k) => {
      const x0 = 8 + k * 95, top = q.p.indexOf(Math.max(...q.p));
      const url = imgFrom(W, H, (x, y) => [ac[0], ac[1], ac[2], Math.round(255 * q.m[y * W + x])]);
      svgEl("rect", { x: x0, y: 18, width: 86, height: 57, fill: css("--surface"), stroke: css("--line") }, svg);
      svgEl("image", { x: x0, y: 18, width: 86, height: 57, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      txt(svg, { x: x0, y: 12 }, `q${k} ${top === 4 ? "∅" : CLS[top]} ${q.p[top].toFixed(2).replace(/^0/, "")}`).style.fontSize = "10px";
    });
    let out = new Int8Array(W * H).fill(-1), keep = [], colors = [];
    if (mode === 0) {
      for (let i = 0; i < W * H; i++) { let best = -1, bv = -1; for (let c = 0; c < 4; c++) { let s = 0; qs.forEach(q => { s += q.p[c] * q.m[i]; }); if (s > bv) { bv = s; best = c; } } out[i] = best; }
      colors = COL;
    } else {
      keep = qs.map((q, k) => ({ q, k, c: q.p.slice(0, 4).indexOf(Math.max(...q.p.slice(0, 4))) })).filter(o => o.q.p.indexOf(Math.max(...o.q.p)) !== 4 && Math.max(...o.q.p.slice(0, 4)) > thr);
      for (let i = 0; i < W * H; i++) { let best = -1, bv = 0; keep.forEach((o, j) => { const v = o.q.p[o.c] * o.q.m[i]; if (v > bv && o.q.m[i] > 0.5) { bv = v; best = j; } }); out[i] = best; }
      keep.forEach((o, j) => { let own = 0, got = 0; for (let i = 0; i < W * H; i++) { if (o.q.m[i] > 0.5) own++; if (out[i] === j) got++; } o.area = got; o.drop = own === 0 || got / own < 0.8; });
      for (let i = 0; i < W * H; i++) if (out[i] >= 0 && keep[out[i]].drop) out[i] = -1;
      colors = keep.map(o => INST[o.k % INST.length]);
    }
    const C = 5, X0 = 8, Y0 = 108;
    const sunk = rgb(css("--sunk").trim());
    const url = imgFrom(W, H, (x, y) => { const v = out[y * W + x]; if (v < 0) return [sunk[0], sunk[1], sunk[2], 255]; const c = rgb(colors[v]); return [c[0], c[1], c[2], 255]; });
    txt(svg, { x: X0, y: Y0 - 6 }, mode === 0 ? "semantic output" : "panoptic output (blank: unassigned)");
    svgEl("image", { x: X0, y: Y0, width: W * C, height: H * C, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const gurl = imgFrom(W, H, (x, y) => { const c = rgb(mode === 0 ? COL[gtSem[y * W + x]] : INST[[0, 1, 2, 3, 4][gtSeg[y * W + x]]]); return [c[0], c[1], c[2], 255]; });
    txt(svg, { x: 300, y: Y0 - 6 }, "ground truth");
    svgEl("image", { x: 300, y: Y0, width: W * C, height: H * C, href: gurl, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    /* metrics */
    let res;
    if (mode === 0) {
      const iou = [0, 1, 2, 3].map(c => { let I = 0, U = 0; for (let i = 0; i < W * H; i++) { const a = gtSem[i] === c, b = out[i] === c; if (a && b) I++; if (a || b) U++; } return I / U; });
      res = [["Mean IoU", (100 * iou.reduce((a, b) => a + b, 0) / 4).toFixed(1) + "%", "4 classes"], ["Per class", iou.map(v => v.toFixed(2)).join(" · "), CLS.join(" · ")], ["Instances", "not separated", "both cars are one \"car\" region"], ["Queries used", String(qs.length), "all contribute, weighted by class probability"]];
    } else {
      const gts = [0, 1, 2, 3, 4].map(s => ({ s, c: [0, 1, 2, 2, 3][s], cells: [] }));
      for (let i = 0; i < W * H; i++) gts[gtSeg[i]].cells.push(i);
      const preds = keep.map((o, j) => ({ c: o.c, cells: [], drop: o.drop })).map((p, j) => { for (let i = 0; i < W * H; i++) if (out[i] === j) p.cells.push(i); return p; }).filter(p => !p.drop && p.cells.length);
      const perClass = [0, 1, 2, 3].map(c => {
        const G = gts.filter(g => g.c === c), P = preds.filter(p => p.c === c); let tp = 0, sum = 0; const used = new Set();
        P.forEach(p => { const ps = new Set(p.cells); G.forEach((g, gi) => { let I = 0; g.cells.forEach(v => { if (ps.has(v)) I++; }); const u = I / (g.cells.length + p.cells.length - I); if (u > 0.5) { tp++; sum += u; used.add(gi); p.m = true; } }); });
        const fp = P.filter(p => !p.m).length, fn = G.length - used.size;
        return { pq: tp ? sum / (tp + 0.5 * fp + 0.5 * fn) : 0, tp, fp, fn };
      });
      const pq = perClass.reduce((a, b) => a + b.pq, 0) / 4;
      res = [["PQ", pq.toFixed(3), "averaged over sky, road, car, person"], ["Segments kept", String(preds.length), `${keep.length} queries above ${thr.toFixed(2)}, ${keep.filter(o => o.drop).length} dropped by the 80% rule`], ["TP · FP · FN", `${perClass.reduce((a, b) => a + b.tp, 0)} · ${perClass.reduce((a, b) => a + b.fp, 0)} · ${perClass.reduce((a, b) => a + b.fn, 0)}`, "IoU > 0.5 matching"], ["Per-class PQ", perClass.map(v => v.pq.toFixed(2)).join(" · "), CLS.join(" · ")]];
    }
    $("#qiRes").innerHTML = resCells(res);
  }
  function init() { build(); segInit("qiM", mode, v => { mode = v; render(); }); $("#qiT").addEventListener("input", render); $("#qiD").addEventListener("change", render); render(); }
  return { init, render };
})();

/* ================= masked attention share ================= */
const Ma = (function () {
  const L = 4096;
  function render() {
    const a = 0.001 * Math.pow(500, +$("#maA").value / 100), D = +$("#maG").value, r = +$("#maR").value, pr = +$("#maP").value;
    $("#maAOut").textContent = a < 0.01 ? (100 * a).toFixed(2) + "%" : (100 * a).toFixed(1) + "%";
    $("#maGOut").textContent = D.toFixed(1); $("#maROut").textContent = Math.round(100 * r) + "%"; $("#maPOut").textContent = Math.round(100 * pr) + "%";
    const e = Math.exp(D), sFull = a * e / (a * e + 1 - a), sMask = pr * e / (pr * e + 1 - pr), need = Math.log(9 * (1 - a) / a);
    const svg = $("#svgMa"); svg.innerHTML = "";
    const rows = [["Standard cross-attention", sFull, "--muted"], ["Masked attention", sMask, "--accent"]];
    rows.forEach(([l, v, c], i) => {
      const y = 20 + i * 60;
      txt(svg, { x: 10, y: y + 14 }, l);
      svgEl("rect", { x: 220, y, width: 380, height: 24, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: 220, y, width: Math.max(1, 380 * v), height: 24, fill: css(c), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: 606, y: y + 17 }, (100 * v).toFixed(0) + "%");
      txt(svg, { x: 220, y: y + 40 }, i === 0 ? `normalized over all ${L.toLocaleString("en-US")} positions; object = ${Math.round(a * L)} of them` : `normalized over the predicted mask; it covers ${(100 * r).toFixed(0)}% of the object`).style.fontSize = "11px";
    });
    svgEl("line", { x1: 220 + 0.9 * 380, y1: 12, x2: 220 + 0.9 * 380, y2: 140, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: 220 + 0.9 * 380, y: 154, "text-anchor": "middle" }, "90%");
    txt(svg, { x: 10, y: 190 }, `logit advantage needed for 90% under standard attention: ln(9(1 − a)/a) = ${need.toFixed(1)}`);
    $("#maRes").innerHTML = resCells([
      ["Share on object, standard", (100 * sFull).toFixed(1) + "%", `Δ = ${D.toFixed(1)}, area ${(100 * a).toFixed(2)}%`],
      ["Share on object, masked", (100 * sMask).toFixed(1) + "%", `precision ${(100 * pr).toFixed(0)}% inside the mask`],
      ["Δ needed for 90%", need.toFixed(1), "standard attention; grows as the object shrinks"],
      ["Object pixels seen", `${(100 * r).toFixed(0)}%`, "masked attention cannot see what the previous mask missed"]
    ]);
  }
  function init() { ["#maA", "#maG", "#maR", "#maP"].forEach(s => $(s).addEventListener("input", render)); $("#maA").value = 37; render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Mask classification", "Predict N (class over K + 1, binary mask) pairs. Covers semantic, instance and panoptic with one model."],
  ["MaskFormer architecture", "Backbone → pixel decoder (per-pixel embeddings) + transformer decoder (N = 100 queries) → class + mask embedding; mask = σ(eᵢᵀ E_pixel)."],
  ["Matching", "Bipartite, cost −p̂(c) + L_mask; no boxes. MaskFormer: focal 20 + Dice 1; no-object weight 0.1."],
  ["Semantic inference", "argmax_c Σᵢ pᵢ(c) mᵢ[h, w] (marginalize over queries)."],
  ["Panoptic inference", "Keep confident non-∅ queries; pixel → argmaxᵢ pᵢ(cᵢ) mᵢ; drop segments that keep too little of their mask."],
  ["When it helps", "Many classes: +3.5 mIoU on ADE20K-Full (847 classes); no gain on Cityscapes (19)."],
  ["MaskFormer results", "55.6 mIoU ADE20K, 52.7 PQ COCO (Swin-L)."],
  ["Masked attention", "Cross-attention only inside the previous layer's mask (σ > 0.5); −∞ elsewhere. Ablation: PQ 51.9 vs 47.1."],
  ["Round robin", "Decoder layers cycle 1/32, 1/16, 1/8 features; 3 × 3 = 9 layers; masks at 1/4."],
  ["Point-sampled loss", "12,544 points per mask (importance sampled); memory 18 GB → 6 GB per image."],
  ["Mask2Former results", "57.8 PQ, 50.1 AP, 57.7 mIoU (Swin-L), 50 epochs vs 300."],
  ["Attention share", "Full softmax: s = a e^Δ / (a e^Δ + 1 − a); 90% needs Δ ≥ ln(9(1 − a)/a): 6.8 at a = 1%."]
];

/* ================= questions ================= */
const QS = [
  { id: "idea", type: "single", diff: 1,
    stem: "<p>What is the core idea of MaskFormer?</p>",
    options: [
      ["Classify every pixel with a transformer", "That is still per-pixel classification."],
      ["Predict a set of binary masks, each with one class label (including \"no object\"), so semantic, instance and panoptic segmentation share one model and loss", "Correct."],
      ["Detect boxes, then segment inside them", "That is Mask R-CNN."],
      ["Use CRFs on transformer features", "No."]
    ], correct: [1],
    explain: "Per-pixel classification is a special case: one mask per class." },
  { id: "mask", type: "single", diff: 2,
    stem: "<p>How does MaskFormer compute the mask of query i?</p>",
    options: [
      ["A separate decoder per query", "Too expensive."],
      ["σ of the dot product between the query's mask embedding and the per-pixel embeddings from the pixel decoder", "Correct."],
      ["RoIAlign on the query's box", "There are no boxes."],
      ["Thresholding the attention map", "Masks come from the mask embedding."]
    ], correct: [1],
    explain: "All masks come from one matrix product." },
  { id: "sem", type: "single", diff: 2,
    stem: "<p>How does MaskFormer produce a semantic segmentation from its N query outputs?</p>",
    options: [
      ["Takes the single most confident query per image", "No."],
      ["For each pixel, chooses the class c maximizing Σᵢ p̂ᵢ(c) mᵢ[h, w], marginalizing over queries", "Correct."],
      ["Runs NMS on masks", "Not needed."],
      ["Uses only queries with IoU > 0.5", "No ground truth at inference."]
    ], correct: [1],
    explain: "This soft assignment outperformed hard assignment in the paper." },
  { id: "classes", type: "single", diff: 2,
    stem: "<p>On which dataset did MaskFormer show the largest gain over an equivalent per-pixel baseline?</p>",
    options: [
      ["Cityscapes (19 classes)", "No gain there."],
      ["ADE20K-Full (847 classes)", "Correct: +3.5 mIoU; gains grow with the number of classes."],
      ["PASCAL VOC (21 classes)", "Not the highlighted result."],
      ["MNIST", "No."]
    ], correct: [1],
    explain: "Classifying whole segments helps disambiguate fine-grained classes." },
  { id: "masked", type: "single", diff: 2,
    stem: "<p>What is Mask2Former's masked attention?</p>",
    options: [
      ["Self-attention between queries masked by class", "It is in cross-attention."],
      ["Each query's cross-attention is restricted to pixels inside its mask predicted by the previous layer (mask probability > 0.5); logits elsewhere get −∞", "Correct."],
      ["Randomly masking image patches during training", "That is MAE."],
      ["Attention with a causal mask", "No."]
    ], correct: [1],
    explain: "Removing it cost 4.8 PQ, 5.9 AP and 1.7 mIoU in the ablation." },
  { id: "share", type: "numeric", diff: 3,
    stem: "<p>Under standard softmax cross-attention, an object covers 1% of the positions and its logits exceed the background's by Δ. What Δ is needed for 90% of the attention to land on the object? One decimal.</p>",
    answer: 6.8, tol: 0.06, unit: "",
    mistakes: { 4.6: "That is ln(99); the 90% target adds a factor 9: ln(9 × 99).", 2.2: "That is ln 9, ignoring the object's small area." },
    explain: "s = a e^Δ / (a e^Δ + 1 − a) ≥ 0.9 → e^Δ ≥ 9(1 − a)/a = 891 → Δ ≥ 6.8." },
  { id: "points", type: "single", diff: 2,
    stem: "<p>Why does Mask2Former compute mask losses on 12,544 sampled points instead of full masks?</p>",
    options: [
      ["To regularize the model", "Not the main reason."],
      ["Matching and loss involve every query–target pair at mask resolution; sampling points cut training memory from 18 GB to 6 GB per image without hurting accuracy", "Correct."],
      ["Because full masks cannot be compared with Dice", "They can."],
      ["To ignore boundaries", "Importance sampling focuses on uncertain regions, often boundaries."]
    ], correct: [1],
    explain: "Uniform sampling for matching; importance sampling for the final loss." },
  { id: "rr", type: "single", diff: 2,
    stem: "<p>How does Mask2Former use multi-scale features in its decoder?</p>",
    options: [
      ["Every layer attends to the concatenation of all scales", "Too costly at high resolution."],
      ["Successive layers attend to the 1/32, 1/16 and 1/8 features in turn (round robin), repeated 3 times for 9 layers; masks are predicted at 1/4", "Correct."],
      ["Only the 1/32 features are used", "That was a limitation of earlier designs."],
      ["It uses an image pyramid", "Feature pyramid, not image pyramid."]
    ], correct: [1],
    explain: "High-resolution detail with manageable cost." },
  { id: "epochs", type: "numeric", diff: 1,
    stem: "<p>MaskFormer trained for 300 epochs; Mask2Former for 50. How many times faster is Mask2Former's convergence by this measure?</p>",
    answer: 6, tol: 0.05, unit: "×",
    mistakes: { 250: "Ratio, not difference.", 0.17: "Invert: 300 / 50." },
    explain: "300 / 50 = 6×, attributed mainly to masked attention." },
  { id: "pan", type: "multi", diff: 2,
    stem: "<p>Which steps belong to query-based panoptic inference? Select all that apply.</p>",
    options: [
      ["Discard queries predicting \"no object\" or with low confidence", "Correct."],
      ["Assign each pixel to the query with the highest p̂ᵢ(cᵢ) · mᵢ", "Correct."],
      ["Remove segments that keep too little of their own mask", "Correct."],
      ["Box NMS across queries", "No boxes are involved."],
      ["Argmax over classes at each pixel, then connected components", "That is a semantic-to-instance heuristic, not this method."]
    ], correct: [0, 1, 2],
    explain: "Thresholds remain hyperparameters to tune." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>A masked-attention implementation produces NaNs for some queries early in training. Why, and what is the fix?</p><pre>attn_mask = (mask_prob.sigmoid() &lt; 0.5)      # True = block\nlogits = q @ k.transpose(-1, -2)\nlogits = logits.masked_fill(attn_mask, float(\"-inf\"))\nattn = logits.softmax(-1)</pre>",
    options: [
      ["Use 0.9 as the threshold.", "Doesn't fix empty masks."],
      ["Queries whose predicted mask is empty have all logits at −inf, and softmax of all −inf is NaN. Unblock all positions for such queries (Mask2Former sets the row to False when the whole row is masked).", "Correct."],
      ["Use log_softmax.", "Same issue."],
      ["mask_prob should be resized with nearest interpolation.", "Resizing method doesn't create empty masks."]
    ], correct: [1],
    explain: "attn_mask[attn_mask.all(-1)] = False before the softmax." },
  { id: "cmp", type: "single", diff: 2,
    stem: "<p>Compared with Mask R-CNN, what is a structural advantage of query-based instance segmentation?</p>",
    options: [
      ["It always runs faster.", "Not necessarily."],
      ["Masks are predicted at the pixel-decoder resolution for the whole image rather than 28 × 28 per box, and duplicates are handled by set prediction instead of box NMS", "Correct."],
      ["It needs no training data.", "No."],
      ["It requires no backbone.", "It does."]
    ], correct: [1],
    explain: "Mask2Former reached 50.1 AP on COCO instances, above contemporary top-down models." },
  { id: "noobj", type: "single", diff: 1,
    stem: "<p>Why does the class head have K + 1 outputs?</p>",
    options: [
      ["For an extra background stuff class", "Background stuff classes are among the K."],
      ["The extra \"no object\" class lets unmatched queries predict that they correspond to nothing", "Correct."],
      ["For an ignore label", "Ignore is handled in the loss."],
      ["For bounding boxes", "No boxes."]
    ], correct: [1],
    explain: "Its loss is down-weighted by 0.1 because most queries are unmatched." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["FCN (per-pixel classification)", "DETR", "MaskFormer", "Mask2Former", "OneFormer"],
    start: [3, 0, 4, 2, 1],
    explain: "2015 → 2020 → 2021 → 2022 → 2023." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mf", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain mask classification and the MaskFormer/Mask2Former architecture. Why can one model handle semantic, instance and panoptic segmentation?",
    model: `<ul>
<li><b>Formulation:</b> predict N (class distribution over K + ∅, binary mask) pairs. Semantic = one mask per class region; instance = one mask per object; panoptic = non-overlapping masks for stuff and things. Only labels and post-processing differ.</li>
<li><b>Architecture:</b> backbone → pixel decoder (multi-scale, per-pixel embeddings at 1/4) + transformer decoder with N learned queries attending to image features → per-query class logits and mask embedding; mask = σ(eᵀE_pixel).</li>
<li><b>Training:</b> Hungarian matching with cost −p(c) + mask loss (focal/BCE + Dice); class CE with ∅ weight 0.1; deep supervision per decoder layer.</li>
<li><b>Inference:</b> semantic by marginalization Σ p(c)m; panoptic/instance by confidence filtering and per-pixel argmax of p·m with overlap filtering.</li>
<li><b>Mask2Former:</b> masked attention (attend only within the previous mask), multi-scale round robin features, point-sampled losses; 50 vs 300 epochs; SOTA on all three tasks.</li>
</ul>`,
    must: ["Set of (class, mask) pairs", "Pixel decoder + queries + dot-product masks", "Task-specific inference"],
    nice: ["Matching cost and losses", "Mask2Former's changes with numbers"],
    senior: ["When mask classification helps (many classes)", "Remaining thresholds and query limits"],
    flags: ["Says MaskFormer uses boxes", "Claims no post-processing at all"],
    follow: ["How does semantic inference handle two queries of the same class?", "Why does masked attention help small objects?", "How would you make it open-vocabulary?"] },
  { id: "attn", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the share of cross-attention a query puts on an object of area fraction a with logit advantage Δ, and use it to argue why masked attention speeds up training.",
    model: `<p>With L positions, aL object positions with logit ℓ + Δ, (1 − a)L background with ℓ: object share s = aLe^{ℓ+Δ} / (aLe^{ℓ+Δ} + (1 − a)Le^{ℓ}) = ae^Δ / (ae^Δ + 1 − a).</p>
<p>For s ≥ 0.9: e^Δ ≥ 9(1 − a)/a → Δ ≥ ln(9(1 − a)/a): 4.4 (a = 10%), 6.8 (1%), 9.1 (0.1%). Early in training Δ is small, so the query's update reads mostly background, and small objects need large, precisely learned logit gaps: slow and noisy learning.</p>
<p>Masked attention normalizes over the previous mask only. If the mask's precision is π, the object fraction inside is π, independent of a: s = πe^Δ/(πe^Δ + 1 − π); with π = 0.7, s = 0.7 even at Δ = 0. Queries immediately aggregate object features; the mask is refined layer by layer, and errors in recall are corrected because masks are re-predicted at each layer (and the empty-mask fallback restores full attention).</p>`,
    must: ["Correct share formula", "Required Δ and dependence on a", "Masked version independent of a"],
    nice: ["Numerical examples", "Recall caveat"],
    senior: ["Link to convergence (300 → 50 epochs)", "Empty-mask fallback"],
    flags: ["Claims masked attention reduces FLOPs as its main benefit", "Wrong formula"],
    follow: ["What happens if the first mask is badly wrong?", "Does masked attention save compute?", "How does deformable attention compare?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A Mask2Former panoptic model fine-tuned on your factory dataset misses small parts (screws) entirely and sometimes outputs two segments for one large conveyor belt. What do you check?",
    model: `<ul>
<li><b>Small parts:</b> input resolution and the finest features (1/8 for attention, 1/4 for masks); a screw of 10 px is ~1 cell at 1/8. Increase input size or tile; check that matching cost (Dice/BCE on sampled points) gives them enough weight; check the number of queries if many screws per image.</li>
<li><b>Thresholds:</b> panoptic confidence and overlap thresholds may drop low-confidence small segments; tune on validation per class.</li>
<li><b>Labels:</b> are screws labeled consistently as things (instances) and not merged? Stuff/thing split correct?</li>
<li><b>Duplicate belt segments:</b> belt labeled as a thing with several instances in some images vs stuff in others; make it stuff. Also two queries splitting a large region: check overlap filtering and training length (matching instability).</li>
<li><b>Training budget:</b> fine-tune from COCO panoptic weights, enough iterations; monitor per-class PQ (PQ^Th, PQ^St).</li>
</ul>`,
    must: ["Resolution/feature-scale analysis for small parts", "Inference thresholds", "Stuff/thing label consistency"],
    nice: ["Query count", "Per-class PQ monitoring"],
    senior: ["Matching cost effects on small objects", "Systematic slicing by size"],
    flags: ["Adds box NMS", "Only increases epochs"],
    follow: ["How many queries would you use for 300 screws?", "Would tiling break panoptic consistency?", "How do you decide stuff vs thing?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare per-pixel models (DeepLabv3+), top-down instance models (Mask R-CNN) and query-based mask classification (Mask2Former) across tasks, accuracy, speed and deployment.",
    model: `<ul>
<li><b>DeepLabv3+:</b> semantic only; simple, fast, easy to deploy (standard convs, dilations); no instances; strong baseline with few classes.</li>
<li><b>Mask R-CNN:</b> instances (things) with boxes, keypoint extension; 28 × 28 masks limit detail; NMS; panoptic needs an extra semantic branch and heuristics; mature tooling.</li>
<li><b>Mask2Former:</b> all three tasks with one architecture; best accuracy; full-resolution-ish masks; no NMS; heavier (pixel decoder with deformable attention, transformer decoder); export needs custom ops; thresholds for panoptic.</li>
</ul>
<p><b>Choice:</b> real-time semantic on edge → DeepLab-style or lightweight per-pixel; instance with boxes and keypoints or limited hardware support → Mask R-CNN / YOLO-seg; accuracy across tasks or many classes → Mask2Former-style; open-vocabulary → query models with text embeddings.</p>`,
    must: ["Task coverage", "Accuracy/speed trade-offs", "Deployment considerations"],
    nice: ["Many-class advantage", "Panoptic handling"],
    senior: ["Operator support and export", "Matching the model to product constraints"],
    flags: ["Says Mask2Former needs NMS", "Says DeepLab separates instances"],
    follow: ["What would you ship on a phone?", "How would you add a new class later?", "How do you evaluate a universal model fairly?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l06",
  setup() {
    Qi.init(); Ma.init();
    Course.onTheme(() => { Qi.render(); Ma.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
