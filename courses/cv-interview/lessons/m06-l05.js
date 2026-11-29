/* Lesson 6.5 · One-stage detectors: YOLO and SSD */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ================= YOLO grid ================= */
const Yg = (function () {
  const IMG = 448, OX = 10, OY = 6, CLS = ["car", "person", "bicycle", "dog", "bird"], COL = ["--accent", "--hot", "--good", "--bad", "--muted"];
  const SCENES = [
    [[90, 300, 120, 70, 0], [230, 310, 140, 80, 0], [380, 290, 90, 60, 0], [160, 220, 26, 70, 1], [178, 226, 24, 66, 1], [330, 200, 28, 74, 1], [60, 180, 22, 60, 1], [270, 250, 60, 50, 2], [400, 380, 50, 40, 3], [120, 120, 18, 50, 1], [240, 150, 20, 56, 1], [215, 290, 22, 60, 1], [170, 238, 22, 62, 1]],
    (function () {
      const R = mulberry32(8), out = [];
      for (let i = 0; i < 30; i++) out.push([130 + R() * 190, 90 + R() * 140, 14 + R() * 8, 10 + R() * 6, 4]);
      out.push([90, 360, 150, 80, 0], [330, 350, 30, 80, 1]);
      return out;
    })()
  ];
  let sc = 0;
  function render() {
    const S = +$("#ygS").value, B = +$("#ygB").value, one = $("#ygK").checked;
    $("#ygSOut").textContent = S; $("#ygBOut").textContent = B;
    const O = SCENES[sc], cells = new Map(), cs = IMG / S;
    O.forEach((o, k) => { const key = Math.min(S - 1, Math.floor(o[0] / cs)) + "," + Math.min(S - 1, Math.floor(o[1] / cs)); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(k); });
    const lost = new Set();
    cells.forEach(list => {
      let keep = list.slice().sort((a, b) => O[b][2] * O[b][3] - O[a][2] * O[a][3]);
      if (one) { const c = O[keep[0]][4]; keep.filter(k => O[k][4] !== c).forEach(k => lost.add(k)); keep = keep.filter(k => O[k][4] === c); }
      keep.slice(B).forEach(k => lost.add(k));
    });
    const svg = $("#svgYg"); svg.innerHTML = "";
    svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG, fill: css("--sunk"), stroke: css("--line") }, svg);
    cells.forEach((list, key) => { const [i, j] = key.split(",").map(Number); svgEl("rect", { x: OX + i * cs, y: OY + j * cs, width: cs, height: cs, fill: css("--accent"), "fill-opacity": 0.1 }, svg); });
    for (let k = 1; k < S; k++) { svgEl("line", { x1: OX + k * cs, y1: OY, x2: OX + k * cs, y2: OY + IMG, stroke: css("--line") }, svg); svgEl("line", { x1: OX, y1: OY + k * cs, x2: OX + IMG, y2: OY + k * cs, stroke: css("--line") }, svg); }
    O.forEach((o, k) => {
      svgEl("rect", { x: OX + o[0] - o[2] / 2, y: OY + o[1] - o[3] / 2, width: o[2], height: o[3], fill: "none", stroke: css(COL[o[4]]), "stroke-opacity": 0.6 }, svg);
      svgEl("circle", { cx: OX + o[0], cy: OY + o[1], r: 3.5, fill: css(COL[o[4]]) }, svg);
      if (lost.has(k)) svgEl("circle", { cx: OX + o[0], cy: OY + o[1], r: 7, fill: "none", stroke: css("--bad"), "stroke-width": 2 }, svg);
    });
    const X0 = 478;
    txt(svg, { x: X0, y: 24, class: "ks-t" }, "Classes");
    const present = [...new Set(O.map(o => o[4]))];
    present.forEach((c, i) => { svgEl("circle", { cx: X0 + 6, cy: 44 + i * 20, r: 4, fill: css(COL[c]) }, svg); txt(svg, { x: X0 + 16, y: 48 + i * 20 }, CLS[c]); });
    svgEl("circle", { cx: X0 + 6, cy: 48 + present.length * 20, r: 6, fill: "none", stroke: css("--bad"), "stroke-width": 2 }, svg);
    txt(svg, { x: X0 + 16, y: 52 + present.length * 20 }, "cannot be detected");
    const T = S * S * (5 * B + 20);
    txt(svg, { x: X0, y: 200, class: "ks-t" }, "Output tensor");
    txt(svg, { x: X0, y: 220 }, `${S} × ${S} × (5·${B} + 20)`);
    txt(svg, { x: X0, y: 238 }, `= ${T.toLocaleString("en-US")} numbers`);
    txt(svg, { x: X0, y: 256 }, `${S * S * B} boxes per image`);
    txt(svg, { x: X0, y: 290, class: "ks-t" }, "Cell size");
    txt(svg, { x: X0, y: 310 }, `${cs.toFixed(0)} × ${cs.toFixed(0)} px`);
    const shared = [...cells.values()].filter(l => l.length > 1).length;
    $("#ygRes").innerHTML = resCells([
      ["Objects", String(O.length), `${cells.size} responsible cells · ${shared} shared by 2+ objects`],
      ["Detectable at best", String(O.length - lost.size), `${lost.size} lost to grid collisions`],
      ["Output size", T.toLocaleString("en-US"), `S × S × (5B + C), C = 20`]
    ]);
  }
  function init() {
    segInit("ygC", sc, v => { sc = v; render(); });
    ["ygS", "ygB"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#ygK").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= SSD default boxes ================= */
const Sd = (function () {
  const F = [38, 19, 10, 5, 3, 1], NB = [4, 6, 6, 6, 4, 4], IMG = 300;
  let L = 2;
  function boxes(k, s, sNext) {
    const ratios = NB[k] === 4 ? [1, 2, 0.5] : [1, 2, 3, 0.5, 1 / 3];
    const out = ratios.map(a => [s * Math.sqrt(a), s / Math.sqrt(a), a]);
    const e = Math.sqrt(s * sNext); out.push([e, e, "1′"]);
    return out;
  }
  function render() {
    const smin = +$("#sdA").value, smax = Math.max(smin + 0.05, +$("#sdZ").value);
    $("#sdAOut").textContent = smin.toFixed(2); $("#sdZOut").textContent = smax.toFixed(2);
    const m = 6, step = (smax - smin) / (m - 1), S = F.map((_, k) => smin + step * k);
    const svg = $("#svgSd"); svg.innerHTML = "";
    const OX = 14, OY = 14, f = F[L], cs = IMG / f;
    svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG, fill: css("--sunk"), stroke: css("--line") }, svg);
    if (f > 1) for (let k = 1; k < f; k++) { svgEl("line", { x1: OX + k * cs, y1: OY, x2: OX + k * cs, y2: OY + IMG, stroke: css("--line"), "stroke-width": 0.5 }, svg); svgEl("line", { x1: OX, y1: OY + k * cs, x2: OX + IMG, y2: OY + k * cs, stroke: css("--line"), "stroke-width": 0.5 }, svg); }
    const ci = Math.floor(f / 2), cx = OX + (ci + 0.5) * cs, cy = OY + (ci + 0.5) * cs;
    const clip = svgEl("clipPath", { id: "sdClip" }, svg); svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG }, clip);
    const g = svgEl("g", { "clip-path": "url(#sdClip)" }, svg);
    const bx = boxes(L, S[L], L + 1 < m ? S[L + 1] : smax + step);
    bx.forEach(([w, h], i) => svgEl("rect", { x: cx - w * IMG / 2, y: cy - h * IMG / 2, width: w * IMG, height: h * IMG, fill: "none", stroke: css(i === bx.length - 1 ? "--good" : "--hot"), "stroke-width": 1.6 }, g));
    svgEl("rect", { x: OX + ci * cs, y: OY + ci * cs, width: cs, height: cs, fill: css("--accent"), "fill-opacity": 0.35 }, svg);
    /* scale chart */
    const X0 = 380, X1 = 664, Y0 = 20, Y1 = 280, maxPx = 330, Y = px => Y1 - Math.min(maxPx, px) / maxPx * (Y1 - Y0), bw = (X1 - X0) / m;
    svgEl("rect", { x: X0, y: Y(32), width: X1 - X0, height: Y1 - Y(32), fill: css("--bad"), "fill-opacity": 0.08 }, svg);
    svgEl("rect", { x: X0, y: Y(maxPx), width: X1 - X0, height: Y(96) - Y(maxPx), fill: css("--good"), "fill-opacity": 0.08 }, svg);
    [0, 100, 200, 300].forEach(v => { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v + ""); });
    txt(svg, { x: X1, y: Y(32) - 4, "text-anchor": "end" }, "COCO small < 32 px").setAttribute("fill", css("--bad"));
    txt(svg, { x: X1, y: Y(96) - 4, "text-anchor": "end" }, "large > 96 px").setAttribute("fill", css("--good"));
    F.forEach((ff, k) => {
      const b = boxes(k, S[k], k + 1 < m ? S[k + 1] : smax + step), sides = b.flatMap(([w, h]) => [w * IMG, h * IMG]), lo = Math.min(...sides), hi = Math.max(...sides), x = X0 + k * bw + bw / 2;
      svgEl("line", { x1: x, y1: Y(lo), x2: x, y2: Y(hi), stroke: css("--muted"), "stroke-width": 1.5 }, svg);
      svgEl("rect", { x: x - 10, y: Y(S[k] * IMG) - 3, width: 20, height: 6, rx: 2, fill: css(k === L ? "--hot" : "--accent") }, svg);
      txt(svg, { x, y: Y1 + 15, "text-anchor": "middle" }, `${ff}²`);
    });
    txt(svg, { x: X0, y: 10 }, "box side in px; bar = range over ratios");
    let total = 0; F.forEach((ff, k) => { total += ff * ff * NB[k]; });
    $("#sdRes").innerHTML = resCells([
      ["Default boxes", total.toLocaleString("en-US"), "Σ f² × boxes per position"],
      [`Map ${f} × ${f}`, `s = ${S[L].toFixed(2)} (${Math.round(S[L] * IMG)} px)`, `${NB[L]} boxes per position · ${(f * f * NB[L]).toLocaleString("en-US")} in total`],
      ["Box sizes here (w × h px)", "", bx.map(([w, h]) => `${Math.round(w * IMG)}×${Math.round(h * IMG)}`).join(", ")]
    ]).replace('<span class="v"></span>', "");
  }
  function init() {
    segInit("sdL", L, v => { L = v; render(); });
    ["sdA", "sdZ"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["YOLO grid", "S × S = 7 × 7 cells; the cell containing an object's center is responsible for it."],
  ["YOLO output", "S × S × (5B + C) = 7 × 7 × 30 for B = 2, C = 20: 98 boxes per image."],
  ["YOLO confidence", "Pr(object) × IoU(pred, truth); test score = Pr(class) × IoU."],
  ["YOLO loss", "Sum-squared error; λ_coord = 5, λ_noobj = 0.5; predict √w, √h."],
  ["YOLO results", "VOC 2007: 63.4% at 45 fps; Fast YOLO 52.7% at 155 fps. Background errors 4.75% vs Fast R-CNN 13.6%."],
  ["YOLO limits", "Only B boxes and one class per cell: groups of small objects lost; coarse localization."],
  ["SSD maps", "6 maps: 38², 19², 10², 5², 3², 1²; small objects on high-res maps, large on coarse."],
  ["SSD default boxes", "Scales 0.2 → 0.9 linearly; ratios {1, 2, 3, ½, ⅓} + extra √(s_k s_k+1); 4 or 6 per position; 8,732 total."],
  ["SSD matching", "Each GT → best default box + all with IoU > 0.5."],
  ["Hard negative mining", "Keep highest-loss negatives so negatives : positives ≤ 3 : 1."],
  ["SSD results", "SSD300 74.3% at 59 fps; SSD512 76.8% at 22 fps (VOC 2007). Augmentation: +8.8 mAP."],
  ["Why one-stage lagged", "Extreme foreground/background imbalance in dense predictions; fixed by focal loss (6.7)."]
];

/* ================= questions ================= */
const QS = [
  { id: "tensor", type: "numeric", diff: 1,
    stem: "<p>YOLOv1 uses S = 7, B = 2 boxes per cell and C = 20 classes. How many numbers does the network output per image?</p>",
    answer: 1470, tol: 0.5, unit: "",
    mistakes: { 2940: "Class probabilities are predicted once per cell, not per box: 5B + C = 30 per cell.", 1225: "Each box has 5 values (x, y, w, h, confidence): 5 × 2 + 20 = 30." },
    explain: "7 × 7 × (5 × 2 + 20) = 49 × 30 = 1,470." },
  { id: "resp", type: "single", diff: 1,
    stem: "<p>In YOLOv1, which cell is responsible for detecting an object?</p>",
    options: [
      ["Every cell overlapping the object", "Only one cell is responsible."],
      ["The cell that contains the center of the object's box", "Correct."],
      ["The cell with the highest predicted confidence", "Responsibility is assigned from ground truth."],
      ["The top-left cell of the box", "No."]
    ], correct: [1],
    explain: "Within that cell, the predictor box with the highest IoU is trained for the object." },
  { id: "conf", type: "single", diff: 2,
    stem: "<p>What is YOLOv1's box confidence trained to predict?</p>",
    options: [
      ["The class probability", "That is predicted separately per cell."],
      ["Pr(object) × IoU between the predicted box and the ground truth", "Correct: zero for empty cells, the IoU for responsible boxes."],
      ["The IoU between the two predicted boxes", "No."],
      ["The probability that the cell is background", "It is closer to the opposite, and also includes localization quality."]
    ], correct: [1],
    explain: "Test-time scores multiply it with Pr(class | object)." },
  { id: "noobj", type: "single", diff: 2,
    stem: "<p>Why does YOLOv1 weight the confidence loss of boxes in cells without objects by λ_noobj = 0.5?</p>",
    options: [
      ["Empty cells are less important for the metric.", "They matter for false positives."],
      ["Most cells contain no object; their many 'push to zero' gradients would overwhelm the few object cells and destabilize training.", "Correct: an early fix for class imbalance."],
      ["To make the loss scale-invariant.", "That is what √w addresses."],
      ["Because empty cells have no class.", "True but not the reason for down-weighting confidence."]
    ], correct: [1],
    explain: "λ_coord = 5 complementarily emphasizes localization." },
  { id: "sqrt", type: "single", diff: 2,
    stem: "<p>Why does YOLOv1 predict √w and √h rather than w and h?</p>",
    options: [
      ["To keep predictions positive.", "√ alone does not ensure that."],
      ["So that the same absolute error costs more for small boxes than large ones, since small deviations matter more for small boxes' IoU.", "Correct."],
      ["To make the loss convex.", "No."],
      ["Because the grid is square.", "Unrelated."]
    ], correct: [1],
    explain: "Δ√w ≈ Δw/(2√w): squared loss ≈ Δw²/(4w)." },
  { id: "flock", type: "single", diff: 1,
    stem: "<p>Which scene is hardest for YOLOv1 by design?</p>",
    options: [
      ["A single large car", "Easy for YOLO."],
      ["A flock of small birds close together", "Correct: many objects share cells, and each cell predicts only two boxes and one class."],
      ["A person on a plain background", "Easy."],
      ["An image with no objects", "Easy."]
    ], correct: [1],
    explain: "This spatial constraint is listed in the paper's limitations." },
  { id: "bg", type: "single", diff: 2,
    stem: "<p>The YOLO paper's error analysis compared it with Fast R-CNN. What did it find?</p>",
    options: [
      ["YOLO made more background errors.", "The opposite."],
      ["YOLO made far fewer background false positives (4.75% vs 13.6% of top detections) but more localization errors.", "Correct."],
      ["Both had identical error profiles.", "No."],
      ["YOLO had no localization errors.", "Localization was its main weakness."]
    ], correct: [1],
    explain: "Seeing the whole image gives YOLO context; combining YOLO with Fast R-CNN improved Fast R-CNN by rescoring." },
  { id: "count", type: "numeric", diff: 2,
    stem: "<p>SSD300 predicts from maps of size 38, 19, 10, 5, 3 and 1 with 4, 6, 6, 6, 4 and 4 default boxes per position. How many default boxes in total?</p>",
    answer: 8732, tol: 0.5, unit: "",
    mistakes: { 1940: "That is the number of positions (Σ f²); multiply each by its boxes per position.", 9636: "The first map (38²) has 4 boxes per position, not 6." },
    explain: "5,776 + 2,166 + 600 + 150 + 36 + 4 = 8,732." },
  { id: "scale", type: "numeric", diff: 2,
    stem: "<p>With s_min = 0.2, s_max = 0.9 and m = 6 maps, what is the scale s_3 of the third map? Two decimals.</p>",
    answer: 0.48, tol: 0.005, unit: "",
    mistakes: { 0.34: "That is s_2. s_k = 0.2 + 0.14(k − 1).", 0.55: "The step is (0.9 − 0.2)/5 = 0.14." },
    explain: "s_3 = 0.2 + (0.7/5) × 2 = 0.48, i.e. 144 px for a 300-pixel input." },
  { id: "match", type: "single", diff: 2,
    stem: "<p>How does SSD match default boxes to ground-truth objects during training?</p>",
    options: [
      ["Each object is assigned to the single cell containing its center.", "That is YOLO."],
      ["Each object is matched to its best default box and to every default box with IoU above 0.5, so it can have several positives at different scales and shapes.", "Correct."],
      ["Only default boxes with IoU above 0.7 are positive.", "That is closer to the RPN's rule."],
      ["Matching is done by Hungarian assignment.", "That is DETR."]
    ], correct: [1],
    explain: "Multiple positives per object simplify learning compared with one responsible predictor." },
  { id: "hnm", type: "single", diff: 1,
    stem: "<p>What is SSD's ratio of negatives to positives after hard negative mining?</p>",
    options: [
      ["1 : 1", "Not SSD's choice."],
      ["At most 3 : 1, keeping the negatives with the highest confidence loss", "Correct."],
      ["All negatives are kept", "That made training unstable."],
      ["10 : 1", "No."]
    ], correct: [1],
    explain: "The paper reports faster optimization and more stable training." },
  { id: "multi", type: "multi", diff: 2,
    stem: "<p>Which statements about SSD are true? Select all that apply.</p>",
    options: [
      ["It predicts from several feature maps of decreasing resolution.", "Correct."],
      ["Its data augmentation (crops, expansion) improved VOC 2007 mAP from 65.5% to 74.3%.", "Correct."],
      ["SSD300 was both faster and slightly more accurate than Faster R-CNN (VGG-16) on VOC 2007.", "Correct: 74.3% at 59 fps vs 73.2% at 7 fps."],
      ["It needs a region proposal stage.", "It is single-shot."]
    ], correct: [0, 1, 2],
    explain: "Small objects remained its weakness; the high-resolution map is shallow." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This YOLO target encoder assigns nearly every object to the bottom-right cell. Why?</p><pre>S = 7\nfor (cx, cy, w, h, cls) in boxes:   # cx, cy, w, h in pixels, image 448 x 448\n    i = int(cx * S)\n    j = int(cy * S)\n    i, j = min(i, S - 1), min(j, S - 1)\n    target[j, i, ...] = encode(cx, cy, w, h, cls)</pre>",
    options: [
      ["min() should be max().", "That would make it worse."],
      ["Coordinates are in pixels but the formula assumes normalized [0, 1] coordinates: int(cx * S) is far larger than S and gets clamped to S − 1. Use i = int(cx / 448 * S).", "Correct."],
      ["i and j are swapped in target[j, i].", "Row = y, column = x is the usual convention."],
      ["S must be even.", "No."]
    ], correct: [1],
    explain: "Mixing pixel and normalized coordinates is one of the most common detection bugs; assert value ranges in data pipelines." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["OverFeat", "YOLO", "SSD", "YOLOv2 (YOLO9000)", "RetinaNet"],
    start: [2, 4, 0, 3, 1],
    explain: "December 2013 → June 2015 → December 2015 → December 2016 → August 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare YOLOv1, SSD and Faster R-CNN in how they assign training targets, where they predict from, and what errors each tends to make.",
    model: `<ul>
<li><b>Faster R-CNN:</b> RPN anchors labeled by IoU (&gt; 0.7 / &lt; 0.3 / best match), sampled 256 per image; second stage on ~300 proposals with RoI pooling, labels at IoU 0.5, 25% foreground. Predicts from one stride-16 map (pre-FPN). Strengths: accurate localization via re-pooling; weaknesses: speed, small objects without FPN.</li>
<li><b>YOLOv1:</b> one responsible cell per object (center), one predictor box per object (highest IoU), one class per cell; predicts from the final 7×7 map with FC layers (global context). Few background false positives; poor localization and small grouped objects; fixed number of boxes.</li>
<li><b>SSD:</b> default boxes on six maps; each GT matched to best + all IoU &gt; 0.5 boxes (many positives), hard negatives 3:1; convolutional heads. Fast and accurate on VOC; weaker on small objects because the high-res map (conv4_3) has weak semantics; sensitive to default box design.</li>
</ul>
<p><b>Common thread:</b> dense prediction creates class imbalance (YOLO: λ_noobj, SSD: hard negatives, RPN: sampling); assignment rules strongly shape behavior.</p>`,
    must: ["Assignment rule of each", "Feature maps used", "Typical error profile"],
    nice: ["Imbalance handling mechanism in each", "Reported speed/accuracy"],
    senior: ["Why SSD's high-res predictions are weak (semantics)", "Assignment as unifying theme"],
    flags: ["Says SSD uses an RPN", "Says YOLO has many positives per object"],
    follow: ["How would FPN help SSD?", "How did YOLOv2 change assignment?", "What is the failure case of IoU-based matching for thin objects?"] },
  { id: "yololoss", code: "M", label: "Derivation", diff: 2,
    prompt: "Write YOLOv1's loss and justify each weighting choice (λ_coord, λ_noobj, square roots).",
    model: `<p>\\[ \\lambda_{coord}\\sum_{ij} 1^{obj}_{ij}[(x-\\hat x)^2 + (y-\\hat y)^2 + (\\sqrt w - \\sqrt{\\hat w})^2 + (\\sqrt h - \\sqrt{\\hat h})^2] \\]</p>
<p>\\[ + \\sum_{ij} 1^{obj}_{ij}(C - \\hat C)^2 + \\lambda_{noobj}\\sum_{ij} 1^{noobj}_{ij}(C - \\hat C)^2 + \\sum_i 1^{obj}_i\\sum_c (p(c) - \\hat p(c))^2. \\]</p>
<ul>
<li><b>Sum-squared error:</b> easy to optimize, but weights localization and classification equally and isn't aligned with AP.</li>
<li><b>λ_noobj = 0.5:</b> most of the 98 boxes are in empty cells; their confidence gradients would dominate and cause early divergence.</li>
<li><b>λ_coord = 5:</b> increases the importance of box coordinates relative to classification and confidence.</li>
<li><b>√w, √h:</b> Δ√w ≈ Δw/(2√w), so a pixel error on a small box costs more, approximating relative error (as IoU does).</li>
<li><b>Responsible predictor:</b> only the box with highest IoU in the object's cell gets coordinate loss, encouraging specialization; class loss only for object cells.</li>
</ul>`,
    must: ["All loss terms with indicators", "Justification of λ_noobj and λ_coord", "Square-root argument"],
    nice: ["Responsible-predictor specialization", "Misalignment of SSE with AP"],
    senior: ["Link to class imbalance and later focal loss/IoU losses", "Confidence target as IoU"],
    flags: ["Puts class loss per box", "Says √ makes errors fully scale-invariant"],
    follow: ["Why did later YOLOs switch to BCE for classes?", "What does an IoU loss improve over √w?", "How does YOLOv2 parametrize box centers?"] },
  { id: "small", code: "D", label: "Debug scenario", diff: 2,
    prompt: "An SSD300 model trained on your traffic-sign dataset detects large signs well but misses most signs smaller than 20 pixels. What would you change?",
    model: `<ul>
<li><b>Default boxes:</b> check the smallest default box scale (0.1–0.2 × 300 = 30–60 px) against sign sizes; add smaller scales or an earlier, higher-resolution map (e.g. 75×75), with aspect ratios matching signs (~1:1).</li>
<li><b>Input resolution:</b> SSD512 or larger inputs; signs of 20 px at 1920 px width become ~3 px at 300 px if images are resized naively. Use crops/tiles around the road region.</li>
<li><b>Feature semantics at high resolution:</b> add a top-down path (FPN-style, e.g. DSSD/FPN-SSD) so high-res maps have strong features.</li>
<li><b>Matching:</b> small objects may only get the best-match default box; lower IoU threshold for small boxes or center-based assignment (ATSS).</li>
<li><b>Augmentation:</b> SSD's "zoom out" expansion helps small objects; also copy-paste small signs; avoid crops that cut signs.</li>
<li><b>Evaluate</b> recall by size bin and inspect missed cases.</li>
</ul>`,
    must: ["Default box scales vs object size", "Input resolution / tiling", "High-res features with semantics (FPN)"],
    nice: ["Assignment changes", "Augmentation for small objects"],
    senior: ["Size-binned evaluation", "Domain-specific ROI cropping"],
    flags: ["Only lowers the score threshold", "Increases s_max"],
    follow: ["What does SSD's expansion augmentation do exactly?", "How would you choose aspect ratios from data?", "What's the cost of adding a 75×75 map?"] },
  { id: "why", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why were early one-stage detectors faster but less accurate than two-stage detectors?",
    model: `<p><b>Faster:</b> one network pass with convolutional heads, no per-RoI computation, no proposal stage; fixed number of predictions; simple post-processing.</p>
<p><b>Less accurate:</b></p>
<ul>
<li><b>Class imbalance:</b> thousands of dense predictions per image, almost all easy background; their loss dominates training. Two-stage detectors filter to ~300 proposals and sample balanced mini-batches. (RetinaNet showed this was the main cause.)</li>
<li><b>No re-pooling/refinement:</b> two-stage heads see features aligned to each proposal and refine boxes twice; one-stage predictions come from fixed positions with coarse alignment.</li>
<li><b>Assignment constraints:</b> YOLO's one cell/one class limit; SSD's default boxes design.</li>
<li><b>Weak high-resolution features</b> for small objects (SSD conv4_3), before FPN.</li>
</ul>
<p>Later one-stage detectors (RetinaNet with focal loss and FPN, FCOS, YOLOv4+) matched or exceeded two-stage accuracy.</p>`,
    must: ["Speed reasons", "Class imbalance as key accuracy reason", "Lack of second-stage refinement"],
    nice: ["Assignment constraints", "Small-object feature weakness"],
    senior: ["Mentions RetinaNet's finding", "Modern one-stage parity"],
    flags: ["Says one-stage has fewer parameters therefore less accurate", "Ignores imbalance"],
    follow: ["How does focal loss address imbalance?", "What would a second stage add to a one-stage detector?", "Is a one-stage detector with a large backbone always slower?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l05",
  setup() {
    Yg.init(); Sd.init();
    Course.onTheme(() => { Yg.render(); Sd.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
