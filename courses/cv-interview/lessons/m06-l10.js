/* Lesson 6.10 · DETR and set prediction */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");

/* ================= Hungarian matching demo ================= */
const Hm = (function () {
  const CLS = ["person", "car", "dog"];
  const GT = [
    { c: 0, b: [0.30, 0.55, 0.12, 0.50], n: "A" }, { c: 0, b: [0.43, 0.56, 0.12, 0.48], n: "B" },
    { c: 1, b: [0.73, 0.66, 0.30, 0.26], n: "C" }, { c: 2, b: [0.14, 0.86, 0.10, 0.10], n: "D" }
  ];
  const Q = [
    { p: [0.90, 0.02, 0.01], b: [0.345, 0.555, 0.125, 0.49] },
    { p: [0.55, 0.02, 0.01], b: [0.47, 0.60, 0.10, 0.40] },
    { p: [0.60, 0.02, 0.02], b: [0.28, 0.53, 0.11, 0.45] },
    { p: [0.03, 0.88, 0.01], b: [0.72, 0.65, 0.31, 0.27] },
    { p: [0.02, 0.55, 0.02], b: [0.76, 0.67, 0.25, 0.22] },
    { p: [0.03, 0.04, 0.72], b: [0.15, 0.85, 0.10, 0.11] },
    { p: [0.08, 0.03, 0.02], b: [0.60, 0.22, 0.18, 0.20] },
    { p: [0.30, 0.02, 0.02], b: [0.37, 0.55, 0.22, 0.50] }
  ];
  const GC = ["#2f6fdb", "#d9822b", "#2a9d6f", "#8e44ad"];
  const xyxy = b => [b[0] - b[2] / 2, b[1] - b[3] / 2, b[0] + b[2] / 2, b[1] + b[3] / 2];
  function giou(a, b) {
    a = xyxy(a); b = xyxy(b);
    const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const I = iw * ih, U = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - I;
    const C = (Math.max(a[2], b[2]) - Math.min(a[0], b[0])) * (Math.max(a[3], b[3]) - Math.min(a[1], b[1]));
    return I / U - (C - U) / C;
  }
  const PERMS = (() => { const out = []; const rec = (cur, used) => { if (cur.length === 4) { out.push(cur.slice()); return; } for (let i = 0; i < 8; i++) if (!used[i]) { used[i] = 1; cur.push(i); rec(cur, used); cur.pop(); used[i] = 0; } }; rec([], []); return out; })();
  let method = 0;
  function render() {
    const lL = +$("#hmL").value, lG = +$("#hmG").value;
    $("#hmLOut").textContent = lL; $("#hmGOut").textContent = lG;
    const M = GT.map(g => Q.map(q => -q.p[g.c] + lL * g.b.reduce((s, v, i) => s + Math.abs(v - q.b[i]), 0) + lG * (1 - giou(g.b, q.b))));
    let opt = null, oc = Infinity;
    PERMS.forEach(p => { const c = p.reduce((s, q, i) => s + M[i][q], 0); if (c < oc - 1e-12) { oc = c; opt = p; } });
    const pairs = []; M.forEach((r, i) => r.forEach((v, j) => pairs.push([v, i, j]))); pairs.sort((a, b) => a[0] - b[0]);
    const gr = [], usedG = new Set(), usedQ = new Set(); let gc = 0;
    pairs.forEach(([v, i, j]) => { if (usedG.has(i) || usedQ.has(j)) return; usedG.add(i); usedQ.add(j); gr[i] = j; gc += v; });
    const asg = method === 0 ? opt : gr;
    /* scene */
    const svg = $("#svgHm"); svg.innerHTML = "";
    const W = 400, H = 260, R = b => { const x = xyxy(b); return { x: x[0] * W, y: x[1] * H, width: (x[2] - x[0]) * W, height: (x[3] - x[1]) * H }; };
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk") }, svg);
    GT.forEach((g, i) => { svgEl("rect", Object.assign(R(g.b), { fill: GC[i], "fill-opacity": 0.1, stroke: GC[i], "stroke-width": 2.4 }), svg); });
    Q.forEach((q, j) => {
      const m = asg.indexOf(j), r = R(q.b), top = q.p.indexOf(Math.max(...q.p));
      svgEl("rect", Object.assign(r, { fill: "none", stroke: m >= 0 ? GC[m] : css("--muted"), "stroke-width": m >= 0 ? 1.6 : 1, "stroke-dasharray": "4 3" }), svg);
      const t = txt(svg, { x: r.x + r.width - 2, y: r.y + r.height - 4, "text-anchor": "end" }, `q${j}`);
      t.style.fill = m >= 0 ? GC[m] : css("--muted"); t.style.fontSize = "10px";
      if (m >= 0) {
        const g = GT[m]; svgEl("line", { x1: g.b[0] * W, y1: g.b[1] * H, x2: q.b[0] * W, y2: q.b[1] * H, stroke: GC[m], "stroke-width": 2.2 }, svg);
        svgEl("circle", { cx: q.b[0] * W, cy: q.b[1] * H, r: 3, fill: GC[m] }, svg);
      }
      void top;
    });
    GT.forEach((g, i) => { const r = R(g.b); const t = txt(svg, { x: r.x + 3, y: r.y - 4, class: "ks-t" }, `${g.n} ${CLS[g.c]}`); t.style.fill = GC[i]; t.style.fontSize = "11px"; });
    /* table */
    let h = `<table class="hm-t" style="font-family:var(--font-mono);font-size:12px;border-collapse:collapse;margin:0 auto"><thead><tr><th></th>${Q.map((q, j) => { const top = q.p.indexOf(Math.max(...q.p)); return `<th style="padding:3px 4px">q${j}<br><span class="muted" style="font-weight:400">${CLS[top].slice(0, 3)} ${q.p[top].toFixed(2)}</span></th>`; }).join("")}</tr></thead><tbody>`;
    GT.forEach((g, i) => {
      h += `<tr><th style="padding:3px 4px;color:${GC[i]}">${g.n}</th>` + M[i].map((v, j) => {
        const on = asg[i] === j, alt = method === 0 ? gr[i] === j : opt[i] === j;
        return `<td style="padding:3px 4px;text-align:right;${on ? `background:${GC[i]};color:#fff;font-weight:700;` : alt ? `outline:1.5px dashed ${GC[i]};outline-offset:-2px;` : ""}">${v.toFixed(2)}</td>`;
      }).join("") + "</tr>";
    });
    h += `</tbody></table><p class="muted small" style="margin:6px 0 0">Filled: the ${method === 0 ? "optimal" : "greedy"} assignment. Dashed outline: the ${method === 0 ? "greedy" : "optimal"} one, where it differs.</p>`;
    $("#hmTab").innerHTML = h;
    const unmatched = Q.map((_, j) => j).filter(j => !asg.includes(j));
    $("#hmRes").innerHTML = resCells([
      ["Hungarian total", oc.toFixed(3), opt.map((q, i) => `${GT[i].n}→q${q}`).join(" ")],
      ["Greedy total", gc.toFixed(3), gr.map((q, i) => `${GT[i].n}→q${q}`).join(" ")],
      ["Greedy gap", `${(gc - oc).toFixed(3)}`, gc - oc > 1e-9 ? "greedy is worse" : "the same assignment here"],
      ["Trained as ∅", unmatched.map(j => "q" + j).join(" "), `${unmatched.length} of 8 queries (in DETR, ~93 of 100)`]
    ]);
  }
  function init() {
    segInit("hmM", method, v => { method = v; render(); });
    ["#hmL", "#hmG"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= attention cost ================= */
const Ac = (function () {
  let stride = 8;
  const fmtN = v => v >= 1e12 ? (v / 1e12).toFixed(1) + " T" : v >= 1e9 ? (v / 1e9).toFixed(1) + " G" : v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : v >= 1e3 ? (v / 1e3).toFixed(1) + " k" : v.toFixed(0);
  const fmtB = v => v >= 1e9 ? (v / 1e9).toFixed(1) + " GB" : v >= 1e6 ? (v / 1e6).toFixed(1) + " MB" : (v / 1e3).toFixed(1) + " kB";
  function render() {
    const H = +$("#acH").value, W = Math.round(H * 5 / 3), d = 256, M = 8, K = 4;
    $("#acHOut").textContent = H;
    const tok = s => Math.ceil(H / s) * Math.ceil(W / s);
    const gl = [], dl = [];
    for (let s = stride; s <= 32; s *= 2) gl.push(s);
    for (let s = stride; s <= 64; s *= 2) dl.push(s);
    const Ng = gl.reduce((a, s) => a + tok(s), 0), Nd = dl.reduce((a, s) => a + tok(s), 0), L = dl.length;
    const gF = 2 * Ng * Ng * d, gM = M * Ng * Ng * 4, dF = 4 * Nd * L * K * d, dM = Nd * M * L * K * 3 * 4;
    const svg = $("#svgAc"); svg.innerHTML = "";
    const rows = [["Global: attention products", gF, "--hot", fmtN(gF) + " MACs"], ["Deformable: sampling", dF, "--accent", fmtN(dF) + " MACs"], ["Global: attention map", gM, "--hot", fmtB(gM)], ["Deformable: offsets + weights", dM, "--accent", fmtB(dM)]];
    const x0 = 210, x1 = 600, lo = 5, hi = 12, sx = v => x0 + (Math.log10(Math.max(v, 1e5)) - lo) / (hi - lo) * (x1 - x0);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: sx(10 ** e), y1: 8, x2: sx(10 ** e), y2: 186, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: sx(10 ** e), y: 202, "text-anchor": "middle" }, "10" + String(e).split("").map(ch => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+ch]).join("")); }
    rows.forEach(([l, v, c, s], i) => {
      const y = 14 + i * 44 + (i >= 2 ? 6 : 0);
      txt(svg, { x: 8, y: y + 17 }, l);
      svgEl("rect", { x: x0, y, width: Math.max(2, sx(v) - x0), height: 26, rx: 3, fill: css(c), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: Math.min(sx(v) + 6, 604), y: y + 17 }, s);
    });
    txt(svg, { x: x0, y: 216 }, "log scale; per encoder layer");
    $("#acRes").innerHTML = resCells([
      ["Tokens (global)", Ng.toLocaleString("en-US"), `strides ${gl.join(", ")} at ${H} × ${W}`],
      ["Tokens (deformable)", Nd.toLocaleString("en-US"), `strides ${dl.join(", ")}; L = ${L}, K = 4, 8 heads`],
      ["Compute ratio", `${(gF / dF).toFixed(gF / dF >= 10 ? 0 : 1)}×`, "global ÷ deformable, attention part only"],
      ["Training epochs", "500 → 50", "DETR main result vs Deformable DETR"]
    ]);
  }
  function init() { segInit("acS", stride, v => { stride = v; render(); }); $("#acH").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["DETR in one line", "CNN → transformer encoder → decoder with 100 object queries → class (K + 1) and box per query; bipartite matching loss; no anchors, no NMS."],
  ["Matching cost", "−p̂(c) + λ_L1 ‖b − b̂‖₁ + λ_GIoU (1 − GIoU), λ_L1 = 5, λ_GIoU = 2; probabilities, not log-probabilities."],
  ["Hungarian loss", "−log p̂(c) (∅ weighted 0.1) + box loss for matched slots; applied at every decoder layer."],
  ["Why no duplicates", "One-to-one matching makes extra slots ∅ targets; decoder self-attention lets slots coordinate."],
  ["DETR results", "R50: 42.0 AP = Faster R-CNN-FPN+; AP_S 20.5 vs 26.6, AP_L 61.1 vs 53.4; 86 vs 180 GFLOPs; 500 epochs."],
  ["Auxiliary losses / NMS", "AP +8.2 from first to last decoder layer; NMS helps layer 1, slightly hurts the last."],
  ["Why slow", "Uniform initial attention, sparse one-to-one supervision, unstable matching; quadratic attention limits resolution."],
  ["Deformable DETR", "Attend to K points per head and level around a reference; multi-scale; ~10× fewer epochs; better small objects."],
  ["Attention cost", "Global 2N²d; stride 8 at 800 × 1333: 16,700 tokens, ~143 G MACs and 8.9 GB of attention per layer."],
  ["Denoising (DN-DETR, DINO)", "Noised GT boxes as extra queries, reconstructed without matching; contrastive negatives predict ∅."],
  ["Query selection", "Initialize queries from top encoder tokens (two-stage Deformable DETR, DINO, RT-DETR)."],
  ["RT-DETR", "Hybrid encoder; R50 53.1 AP at 108 FPS, R101 54.3 at 74 FPS (T4); decoder depth adjustable at inference."]
];

/* ================= questions ================= */
const QS = [
  { id: "what", type: "single", diff: 1,
    stem: "<p>Which hand-designed components does DETR remove from the detection pipeline?</p>",
    options: [
      ["The backbone and the classifier", "It keeps a CNN backbone and a classifier head."],
      ["Anchors (or proposals), heuristic positive/negative assignment, and NMS", "Correct: replaced by object queries and bipartite matching."],
      ["Only NMS", "Anchors and assignment rules go too."],
      ["Positional encodings", "It adds them."]
    ], correct: [1],
    explain: "The set loss forces one prediction per object, which makes NMS unnecessary." },
  { id: "greedy", type: "numeric", diff: 2,
    stem: "<p>Matching costs for objects A, B and queries q1, q2 are: A–q1 = 1, A–q2 = 2, B–q1 = 1.5, B–q2 = 5. What is the total cost of the optimal one-to-one matching?</p>",
    answer: 3.5, tol: 0.01, unit: "",
    mistakes: { 6: "That is the greedy result (A–q1 first, then B–q2). Try A–q2 and B–q1.", 2.5: "Each query can be used only once." },
    explain: "Options: A–q1 + B–q2 = 6, or A–q2 + B–q1 = 3.5. The optimum is 3.5." },
  { id: "cost", type: "numeric", diff: 2,
    stem: "<p>For one object and one query, the predicted probability of the object's class is 0.7, the L1 distance between normalized boxes is 0.1, and the GIoU is 0.6. With DETR's weights (λ<sub>L1</sub> = 5, λ<sub>GIoU</sub> = 2, GIoU loss = 1 − GIoU), what is the matching cost? Two decimals.</p>",
    answer: 0.6, tol: 0.005, unit: "",
    mistakes: { 2: "The class term is −p̂(c), negative: −0.7.", "-0.2": "Apply the weights: 5 × 0.1 and 2 × 0.4.", 1.8: "The GIoU loss is 1 − 0.6 = 0.4, not 0.6." },
    explain: "−0.7 + 5 × 0.1 + 2 × (1 − 0.6) = −0.7 + 0.5 + 0.8 = 0.6." },
  { id: "noobj", type: "single", diff: 2,
    stem: "<p>Why does DETR down-weight the classification loss of \"no object\" targets by a factor of 10?</p>",
    options: [
      ["Because \"no object\" predictions are less accurate", "Not the reason."],
      ["Because more than 90 of the 100 slots are unmatched in a typical image, so the ∅ class would dominate the loss, the same imbalance that focal loss addresses in dense detectors", "Correct."],
      ["To speed up the Hungarian algorithm", "The loss weight doesn't affect matching speed."],
      ["Because ∅ has no box loss", "True, but not why its class loss is down-weighted."]
    ], correct: [1],
    explain: "Later DETRs often use a sigmoid focal loss for classification instead." },
  { id: "stride", type: "numeric", diff: 2,
    stem: "<p>DETR's encoder uses global self-attention. By what factor does its attention cost grow if the feature map stride goes from 32 to 8 (same image)?</p>",
    answer: 256, tol: 0.5, unit: "×",
    mistakes: { 16: "That is the growth in the number of tokens; attention cost is quadratic in tokens.", 4: "The stride changes by 4 in each dimension: tokens grow 16×, cost 256×." },
    explain: "Tokens grow (32/8)² = 16×; cost grows 16² = 256×." },
  { id: "small", type: "single", diff: 2,
    stem: "<p>Why was the original DETR weaker than Faster R-CNN-FPN on small objects (20.5 vs 26.6 AP<sub>S</sub>)?</p>",
    options: [
      ["Because it has only 100 queries", "Most COCO images have far fewer objects."],
      ["Because it used a single stride-32 feature map; the quadratic cost of global attention made high-resolution or multi-scale maps impractical", "Correct."],
      ["Because GIoU loss fails for small boxes", "GIoU is scale invariant."],
      ["Because it had no positional encodings", "It uses sine encodings."]
    ], correct: [1],
    explain: "Deformable attention made multi-scale features affordable and improved small-object AP." },
  { id: "slow", type: "multi", diff: 2,
    stem: "<p>Which factors contribute to DETR's slow convergence? Select all that apply.</p>",
    options: [
      ["Attention weights start nearly uniform over all image positions and must learn to focus", "Correct."],
      ["One-to-one matching gives few positive slots per image", "Correct."],
      ["Matches between slots and objects change from epoch to epoch early in training", "Correct: denoising queries address this."],
      ["The Hungarian algorithm is too slow to run every iteration", "It is negligible for 100 queries."],
      ["Batch normalization in the transformer", "Transformers use LayerNorm; not the cause."]
    ], correct: [0, 1, 2],
    explain: "Remedies: deformable attention, denoising, query selection, one-to-many auxiliary branches." },
  { id: "nms", type: "single", diff: 2,
    stem: "<p>In DETR's ablations, what was the effect of applying NMS to the predictions?</p>",
    options: [
      ["It always improved AP by several points.", "Not at the last layer."],
      ["It improved the output of the first decoder layer but slightly hurt the final layer, whose slots had already learned to avoid duplicates through self-attention", "Correct."],
      ["It had no effect at any layer.", "It helped early layers."],
      ["It was required for the model to work.", "DETR is designed to work without it."]
    ], correct: [1],
    explain: "AP also rose by 8.2 points from the first to the last decoder layer." },
  { id: "deform", type: "multi", diff: 2,
    stem: "<p>Which statements about Deformable DETR are true? Select all that apply.</p>",
    options: [
      ["Each query attends to a small number of sampling points per head and level around a reference point", "Correct."],
      ["It uses multi-scale feature maps", "Correct."],
      ["It converges with about 10× fewer training epochs than DETR", "Correct: 50 vs 500."],
      ["It reintroduces NMS", "It remains NMS-free."],
      ["It computes attention over all pixel pairs of the stride-8 map", "That is exactly what it avoids."]
    ], correct: [0, 1, 2],
    explain: "Sampling offsets and attention weights are predicted from the query by linear layers." },
  { id: "dn", type: "single", diff: 3,
    stem: "<p>How do denoising queries (DN-DETR, DINO) speed up training?</p>",
    options: [
      ["They remove noise from the input image.", "They add noise to ground-truth boxes."],
      ["Noised copies of ground-truth boxes and labels are fed as extra queries during training and must be reconstructed; their targets are known, so they provide stable supervision without depending on the bipartite matching", "Correct."],
      ["They replace the Hungarian matching at test time.", "They are used only in training."],
      ["They add dropout to the decoder.", "No."]
    ], correct: [1],
    explain: "An attention mask keeps matching queries from seeing denoising queries. DINO adds negative (harder) noised boxes that must predict ∅." },
  { id: "rt", type: "single", diff: 2,
    stem: "<p>Which is true of RT-DETR?</p>",
    options: [
      ["It uses anchors and NMS like YOLO.", "It is NMS-free."],
      ["It uses an efficient hybrid encoder and query selection; with ResNet-50 it reached 53.1 AP at 108 FPS on a T4, and the number of decoder layers can be reduced at inference without retraining", "Correct."],
      ["It requires 500 epochs of training.", "Its schedules are far shorter."],
      ["It only works with Swin backbones.", "ResNet and HGNet backbones are used."]
    ], correct: [1],
    explain: "Its speed comparisons include NMS time for the YOLO baselines, which matters for fairness." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A DETR reimplementation produces many duplicate boxes even after long training. Its matcher is:</p><pre>C = cost_matrix(gt, preds)          # shape [M, N]\nmatched = C.argmin(dim=1)           # best query per object\nloss = set_loss(gt, preds, matched)</pre><p>What is wrong?</p>",
    options: [
      ["argmin should be over dim=0.", "Then each query picks an object: also not one-to-one."],
      ["Each object picks its best query independently, so two objects can claim the same query and the assignment is not one-to-one; duplicates are then not consistently penalized. Use scipy.optimize.linear_sum_assignment(C) per image.", "Correct."],
      ["The cost matrix must be symmetric.", "It is M × N, not square."],
      ["Costs should be negated before argmin.", "Lower cost is better; argmin is right in sign."]
    ], correct: [1],
    explain: "One-to-one matching is what removes duplicates; without it the model learns several slots per object." },
  { id: "queries", type: "single", diff: 2,
    stem: "<p>What are DETR's object queries?</p>",
    options: [
      ["Region proposals from an RPN", "There is no RPN."],
      ["N learned embeddings, added as positional encodings to the decoder's inputs at every layer; each slot learns to specialize in certain regions and box sizes", "Correct."],
      ["The encoder's output tokens", "Those are the memory the decoder attends to."],
      ["Fixed anchor boxes on a grid", "They are learned, though later variants make them explicit boxes."]
    ], correct: [1],
    explain: "DAB-DETR and DINO later represent queries as explicit 4D anchor boxes refined layer by layer." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["DETR", "Deformable DETR", "DN-DETR", "RT-DETR", "YOLOv10 (NMS-free)"],
    start: [3, 1, 4, 0, 2],
    explain: "May 2020 → October 2020 → 2022 → 2023 → 2024." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "detr", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how DETR performs detection end to end, and why it needs neither anchors nor NMS.",
    model: `<ul>
<li><b>Pipeline:</b> ResNet features (stride 32) → 1×1 conv to d = 256 → flatten to tokens + 2D sine positional encodings → 6 encoder layers (global self-attention) → 6 decoder layers over N = 100 slots with learned object queries (self-attention among slots + cross-attention to the encoder) → MLP box head (normalized cx, cy, w, h) and K + 1-way classifier.</li>
<li><b>Training:</b> per image, Hungarian matching between the M ground truths and N predictions minimizing −p̂(c) + λ_L1 L1 + λ_GIoU (1 − GIoU); loss = −log p̂ (∅ weighted 0.1) + box losses for matched slots; auxiliary losses after each decoder layer.</li>
<li><b>No anchors:</b> queries are learned slots that predict boxes directly; assignment comes from the matching, not from IoU with predefined boxes.</li>
<li><b>No NMS:</b> one-to-one matching makes any second prediction of an object a ∅ target; decoder self-attention lets slots know what others predict; ablation: NMS slightly hurts the final layer.</li>
<li><b>Results/limits:</b> 42.0 AP = Faster R-CNN-FPN+, better on large objects (global context), worse on small (single coarse map), 500 epochs.</li>
</ul>`,
    must: ["Architecture with object queries", "Bipartite matching and set loss", "Why duplicates are suppressed without NMS"],
    nice: ["Auxiliary losses", "∅ down-weighting", "Strengths and weaknesses with numbers"],
    senior: ["Role of decoder self-attention", "Connection to NMS-free YOLOs"],
    flags: ["Says DETR uses anchors", "Claims matching is used at inference"],
    follow: ["What if an image has more than 100 objects?", "Why use probabilities rather than log-probabilities in the matching cost?", "How would you make DETR converge faster?"] },
  { id: "math", code: "M", label: "Derivation", diff: 3,
    prompt: "Write DETR's matching objective and Hungarian loss. Then compare the cost of global and deformable attention for an 800 × 1333 image at stride 8.",
    model: `<p><b>Matching:</b> σ̂ = argmin over permutations σ of Σ_i L_match(y_i, ŷ_σ(i)), with ground truths padded by ∅ to N; for c_i ≠ ∅, L_match = −p̂_σ(i)(c_i) + L_box(b_i, b̂_σ(i)); zero for ∅. Solved by the Hungarian algorithm in O(N³) (or linear_sum_assignment on the M × N matrix).</p>
<p><b>Loss:</b> L_H = Σ_i [−log p̂_σ̂(i)(c_i) + 1{c_i ≠ ∅} L_box], L_box = 2 · L_GIoU + 5 · ‖b − b̂‖₁, ∅ class term weighted 0.1, normalized by the number of objects; applied at each decoder layer.</p>
<p><b>Global attention at stride 8:</b> tokens N = 100 × 167 = 16,700; QKᵀ and AV cost 2N²d = 2 × 16,700² × 256 ≈ 143 G multiply–adds per layer; attention map 8 heads × N² × 4 bytes ≈ 8.9 GB per layer: infeasible for training.</p>
<p><b>Deformable:</b> multi-scale tokens (strides 8–64) ≈ 22,200; each attends to L·K = 16 samples per head: aggregation ≈ N · L · K · d ≈ 91 M, a few hundred M with bilinear sampling, linear in N; offsets and weights ≈ N · M · L · K · 3 values ≈ 34 MB in FP32. Roughly 1,000× less attention compute in this regime.</p>`,
    must: ["Correct matching objective", "Correct loss with weights", "Quadratic vs linear cost estimate"],
    nice: ["Memory numbers", "Normalization details"],
    senior: ["Why probabilities in matching", "Locality prior of deformable attention"],
    flags: ["Matching cost uses −log p without comment", "Treats deformable attention as quadratic"],
    follow: ["What does K control?", "Why can't we just use stride 16 global attention?", "How does the decoder use reference points?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare Faster R-CNN, a modern YOLO, and a DETR-style detector (e.g. DINO or RT-DETR) for a new product. When would you pick each?",
    model: `<ul>
<li><b>Faster R-CNN (+FPN):</b> two-stage, anchors, RoIAlign, NMS; strong localization, easy to extend (Mask R-CNN, keypoints), well understood; slower, more components to tune.</li>
<li><b>YOLO (v8/11/26):</b> one-stage, anchor-free, dynamic assignment, heavy augmentation; excellent speed–accuracy on edge GPUs, mature export tooling; NMS (except NMS-free versions), license considerations.</li>
<li><b>DETR family:</b> set prediction, no NMS, global reasoning (good for large objects, crowded overlaps after improvements), state-of-the-art accuracy (DINO, Co-DETR), RT-DETR competitive in real time; needs attention/deformable ops support on target hardware, more data or pretrained detection weights, longer training than YOLOs.</li>
</ul>
<p><b>Choice:</b> edge devices with tight latency and mature toolchains → YOLO; highest accuracy, server GPUs, or pipelines needing no NMS knobs / extension to open vocabulary → DINO-style; instance segmentation and research baselines → Mask R-CNN or Mask2Former. Always benchmark on target data and hardware.</p>`,
    must: ["Mechanism of each", "Speed/accuracy/deployment trade-offs", "A decision rule tied to requirements"],
    nice: ["Licensing and export", "Extensions (masks, open vocabulary)"],
    senior: ["Hardware operator support", "Training budget and data size effects"],
    flags: ["Declares one family universally best", "Ignores post-processing costs"],
    follow: ["Which would you use for 3D multi-camera detection?", "How do NMS-free YOLOs compare with RT-DETR?", "What data size makes DETR fine-tuning risky?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You fine-tune a DETR (ResNet-50, from COCO weights) on 3,000 images of small electronic components. After 50 epochs AP is poor, especially on small parts, and many predictions are ∅ even for clear objects. Diagnose and fix.",
    model: `<ul>
<li><b>Architecture limits:</b> original DETR uses stride 32 only; small components may be a few cells. Switch to Deformable DETR / DINO / RT-DETR with multi-scale features, or raise input resolution.</li>
<li><b>Convergence:</b> original DETR needs hundreds of epochs; 50 is short. Use a faster-converging variant (denoising, query selection) and start from its COCO weights.</li>
<li><b>Class head:</b> re-initialize for the new classes with the prior bias; check that ∅ weight (0.1) or focal loss settings are sensible; many ∅ predictions indicate the classifier hasn't learned the new classes (learning rate of head vs backbone).</li>
<li><b>Matching costs:</b> verify box normalization (cx, cy, w, h in [0, 1] relative to the padded or unpadded image consistently); a format bug gives meaningless L1/GIoU costs and unstable matches.</li>
<li><b>Number of queries:</b> boards may contain more than 100 components; increase queries (300+).</li>
<li><b>Augmentation and LR:</b> AdamW with lower backbone LR (1e-5) and gradient clipping as in DETR; avoid aggressive crops that cut small parts.</li>
<li><b>Measure:</b> AP by size, recall vs number of objects per image, matching stability across epochs.</li>
</ul>`,
    must: ["Single-scale limitation", "Convergence/schedule issue", "Box format / matching sanity checks"],
    nice: ["Number of queries", "Optimizer settings"],
    senior: ["Choosing a modern DETR variant", "Diagnosing via matching stability"],
    flags: ["Adds NMS as the fix", "Only trains longer without checking formats"],
    follow: ["How would you check that matching is stable?", "What resolution would you use?", "Would a YOLO be a better choice here?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l10",
  setup() {
    Hm.init(); Ac.init();
    Course.onTheme(() => { Hm.render(); Ac.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
