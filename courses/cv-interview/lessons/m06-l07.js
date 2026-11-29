/* Lesson 6.7 · Focal loss and RetinaNet */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
const softplus = x => x > 30 ? x : Math.log1p(Math.exp(x));
const fmtSig = (v) => v === 0 ? "0" : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : Math.abs(v) >= 0.001 ? v.toPrecision(2) : v.toExponential(1);
const pct = v => v >= 0.995 ? (100 * v).toFixed(0) + "%" : v >= 0.1 ? (100 * v).toFixed(0) + "%" : v >= 0.001 ? (100 * v).toFixed(1) + "%" : "<0.1%";

/* ================= loss share over 100k anchors ================= */
const Sh = (function () {
  const GROUPS = [
    { key: "easy", name: "Easy negatives", n: 98880, mu: -5, sd: 1.0, pos: false, color: "--muted" },
    { key: "hard", name: "Hard negatives", n: 1000, mu: -2, sd: 1.2, pos: false, color: "--hot" },
    { key: "pos", name: "Positives", n: 120, mu: 1, sd: 1.5, pos: true, color: "--accent" }
  ];
  const NPOS = 120, GAMMAS = [0, 0.5, 1, 2, 5];
  let state = 1, gi = 3, logits = null;
  function sample() {
    const g = gaussFrom(mulberry32(707));
    logits = GROUPS.map(G => { const a = new Float64Array(G.n); for (let i = 0; i < G.n; i++) a[i] = G.mu + G.sd * g(); return a; });
  }
  function pi() { return 0.001 * Math.pow(500, +$("#shPi").value / 100); }
  function totals(gamma, alpha, useAlpha) {
    return GROUPS.map((G, k) => {
      const at = useAlpha ? (G.pos ? alpha : 1 - alpha) : 1;
      if (state === 0) {
        const p = pi(), ce = G.pos ? -Math.log(p) : -Math.log1p(-p), pt = Math.exp(-ce);
        return G.n * at * Math.pow(1 - pt, gamma) * ce;
      }
      let s = 0; const a = logits[k];
      for (let i = 0; i < a.length; i++) { const ce = G.pos ? softplus(-a[i]) : softplus(a[i]); const pt = Math.exp(-ce); s += Math.pow(1 - pt, gamma) * ce; }
      return at * s;
    });
  }
  function bar(svg, y, label, sub, vals) {
    const tot = vals.reduce((a, b) => a + b, 0), x0 = 150, W = 500;
    txt(svg, { x: 8, y: y + 16, class: "ks-t" }, label);
    txt(svg, { x: 8, y: y + 34 }, sub);
    let x = x0;
    vals.forEach((v, k) => {
      const w = tot > 0 ? v / tot * W : 0;
      if (w > 0.3) svgEl("rect", { x, y, width: w, height: 30, fill: css(GROUPS[k].color), "fill-opacity": 0.85 }, svg);
      if (w > 44) { const t = txt(svg, { x: x + w / 2, y: y + 20, "text-anchor": "middle" }, pct(v / tot)); t.style.fill = "#fff"; }
      x += w;
    });
    svgEl("rect", { x: x0, y, width: W, height: 30, fill: "none", stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: y + 48 }, `total ÷ positives = ${fmtSig(tot / NPOS)}`);
  }
  function render() {
    const gamma = GAMMAS[gi], alpha = +$("#shA").value, p = pi();
    $("#shAOut").textContent = alpha.toFixed(2);
    $("#shPiOut").textContent = p < 0.1 ? p.toPrecision(2) : p.toFixed(2);
    $("#shPi").disabled = state === 1;
    const ce = totals(0, 0, false), fl = totals(gamma, alpha, true);
    const svg = $("#svgSh"); svg.innerHTML = "";
    bar(svg, 14, "Cross-entropy", "γ = 0, no α", ce);
    bar(svg, 104, "Focal loss", `γ = ${gamma}, α = ${alpha.toFixed(2)}`, fl);
    let lx = 150;
    GROUPS.forEach(G => {
      svgEl("rect", { x: lx, y: 196, width: 12, height: 12, fill: css(G.color), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: lx + 18, y: 207 }, `${G.name} (${G.n.toLocaleString("en-US")})`);
      lx += G.key === "easy" ? 200 : 175;
    });
    const sum = a => a.reduce((x, y) => x + y, 0), cT = sum(ce), fT = sum(fl);
    $("#shRes").innerHTML = resCells([
      ["CE per positive", fmtSig(cT / NPOS), state === 0 ? `every anchor starts at p = ${p < 0.1 ? p.toPrecision(2) : p.toFixed(2)}` : "trained toy model"],
      ["FL per positive", fmtSig(fT / NPOS), `${fmtSig(cT / Math.max(fT, 1e-12))}× smaller total`],
      ["Easy-negative share", `${pct(ce[0] / cT)} → ${pct(fl[0] / fT)}`, "cross-entropy → focal loss"],
      ["Positives' share", `${pct(ce[2] / cT)} → ${pct(fl[2] / fT)}`, state === 0 ? "a large share at init means a stable start" : "where the gradient should go"]
    ]);
  }
  function init() {
    sample();
    segInit("shS", state, v => { state = v; render(); });
    segInit("shG", gi, v => { gi = v; render(); });
    $("#shPi").addEventListener("input", render); $("#shA").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= focal loss explorer ================= */
const Fl = (function () {
  const REF = [0, 0.5, 1, 2, 5];
  let mode = 0;
  const loss = (pt, g) => Math.pow(1 - pt, g) * -Math.log(pt);
  const grad = (pt, g) => Math.pow(1 - pt, g) * (1 - pt - g * pt * Math.log(pt));
  function render() {
    const g = +$("#flG").value, a = +$("#flA").value, pt = +$("#flP").value;
    $("#flGOut").textContent = g.toFixed(1).replace(/\.0$/, "");
    $("#flAOut").textContent = a.toFixed(2);
    $("#flPOut").textContent = pt.toFixed(2);
    const svg = $("#svgFl"); svg.innerHTML = "";
    const X0 = 60, X1 = 640, Y0 = 260, Y1 = 20, ymax = mode === 0 ? 4 : 1, f = mode === 0 ? loss : grad;
    const sx = v => X0 + v * (X1 - X0), sy = v => Y0 - Math.min(v, ymax) / ymax * (Y0 - Y1);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "flClip" }, defs);
    svgEl("rect", { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1 }, cp);
    for (let i = 0; i <= 5; i++) {
      const v = i / 5, x = sx(v);
      svgEl("line", { x1: x, y1: Y0, x2: x, y2: Y0 + 4, stroke: css("--muted") }, svg);
      txt(svg, { x, y: Y0 + 18, "text-anchor": "middle" }, v.toFixed(1));
    }
    const yt = mode === 0 ? [0, 1, 2, 3, 4] : [0, 0.25, 0.5, 0.75, 1];
    yt.forEach(v => { const y = sy(v); svgEl("line", { x1: X0, y1: y, x2: X1, y2: y, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 8, y: y + 4, "text-anchor": "end" }, String(v)); });
    svgEl("line", { x1: X0, y1: Y0, x2: X1, y2: Y0, stroke: css("--muted") }, svg);
    svgEl("line", { x1: X0, y1: Y0, x2: X0, y2: Y1, stroke: css("--muted") }, svg);
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 36, "text-anchor": "middle" }, "probability of the ground-truth class, pₜ");
    txt(svg, { x: X0 - 8, y: Y1 - 6 }, mode === 0 ? "loss" : "|∂loss / ∂logit|");
    const path = (gg) => { let d = ""; for (let i = 1; i <= 200; i++) { const p = i / 201; d += (i === 1 ? "M" : "L") + sx(p).toFixed(1) + "," + sy(f(p, gg)).toFixed(1); } return d; };
    svgEl("line", { x1: sx(pt), y1: Y0, x2: sx(pt), y2: Y1, stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg);
    REF.forEach(gg => {
      svgEl("path", { d: path(gg), fill: "none", stroke: css(gg === 0 ? "--ink" : "--muted"), "stroke-width": gg === 0 ? 1.4 : 1, "clip-path": "url(#flClip)", "stroke-dasharray": gg === 0 ? "" : "3 3" }, svg);
    });
    const LX = 440;
    svgEl("rect", { x: LX - 8, y: 24, width: 196, height: 66, rx: 6, fill: css("--surface"), "fill-opacity": 0.92, stroke: css("--line") }, svg);
    [["CE (γ = 0)", "--ink", "", 1.4], ["γ = 0.5, 1, 2, 5", "--muted", "3 3", 1], ["chosen γ", "--accent", "", 3]].forEach(([l, c, da, w], i) => {
      const y = 40 + i * 20;
      svgEl("line", { x1: LX, y1: y - 4, x2: LX + 26, y2: y - 4, stroke: css(c), "stroke-width": w, "stroke-dasharray": da }, svg);
      txt(svg, { x: LX + 34, y }, l);
    });
    svgEl("path", { d: path(g), fill: "none", stroke: css("--accent"), "stroke-width": 3, "clip-path": "url(#flClip)" }, svg);
    [[0, "--ink"], [g, "--accent"]].forEach(([gg, c]) => svgEl("circle", { cx: sx(pt), cy: sy(f(pt, gg)), r: 4.5, fill: css(c) }, svg));
    const ce = loss(pt, 0), fl = loss(pt, g), r = 1 / Math.pow(1 - pt, g);
    $("#flRes").innerHTML = resCells([
      ["Cross-entropy", ce.toFixed(3), `gradient ${grad(pt, 0).toFixed(3)}`],
      [`Focal loss, γ = ${$("#flGOut").textContent}`, fmtSig(fl), `gradient ${fmtSig(grad(pt, g))}`],
      ["Down-weighting", `${fmtSig(r)}×`, "CE ÷ FL = 1 / (1 − pₜ)^γ"],
      ["FL × α, positive", fmtSig(a * fl), `as a negative: × ${(1 - a).toFixed(2)} = ${fmtSig((1 - a) * fl)}`]
    ]);
  }
  function init() {
    segInit("flM", mode, v => { mode = v; render(); });
    ["#flG", "#flA", "#flP"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["The imbalance", "~100k anchors per image, a few hundred positive. Many tiny losses from easy negatives dominate the total."],
  ["How two-stage detectors cope", "RPN discards most background; RoIs sampled 1:3 foreground:background."],
  ["Focal loss", "FL = −α_t (1 − p_t)^γ log p_t; γ = 2, α = 0.25 by default."],
  ["Down-weighting", "CE/FL = (1 − p_t)^−γ: p_t = 0.9 → 100×, p_t ≈ 0.968 → 1000× (γ = 2)."],
  ["Gradient", "∂FL/∂x = (1 − p_t)^γ (γ p_t log p_t + p_t − 1); vanishes like (1 − p_t)^(γ+1)."],
  ["α versus γ", "α rescales classes by a constant; γ reweights by difficulty. Best α: 0.75 at γ = 0, 0.25 at γ = 2."],
  ["Prior initialization", "Bias b = −log((1 − π)/π), π = 0.01 → b ≈ −4.6. Without it, CE training diverged."],
  ["Normalization", "Sum FL over all anchors, divide by the number of positive anchors."],
  ["RetinaNet", "ResNet-FPN P3–P7, A = 9 anchors, separate 4-conv class and box subnets shared across levels, K sigmoids."],
  ["Assignment", "IoU ≥ 0.5 positive, &lt; 0.4 background, between ignored."],
  ["Results", "39.1 AP (R101, test-dev), 40.8 with ResNeXt-101; FL 36.0 vs best OHEM 32.8."],
  ["Inference", "Top 1,000 per level above 0.05, decode, NMS at 0.5."]
];

/* ================= questions ================= */
const QS = [
  { id: "why", type: "single", diff: 1,
    stem: "<p>According to the RetinaNet paper, what was the main reason one-stage detectors were less accurate than two-stage detectors?</p>",
    options: [
      ["One-stage detectors use weaker backbones.", "Backbones were comparable; RetinaNet used the same ResNet-FPN."],
      ["The extreme imbalance between foreground and background anchors: the many easy negatives dominate the loss and the gradient.", "Correct."],
      ["One-stage detectors cannot use FPN.", "RetinaNet does."],
      ["Lack of RoI pooling makes box regression impossible.", "Dense box regression works well."]
    ], correct: [1],
    explain: "Two-stage detectors filter and sample; one-stage detectors needed a loss that handles all anchors." },
  { id: "down", type: "numeric", diff: 1,
    stem: "<p>With γ = 2, how many times smaller is the focal loss than cross-entropy for an example with p<sub>t</sub> = 0.9 (ignore α)?</p>",
    answer: 100, tol: 0.5, unit: "×",
    mistakes: { 10: "That is (1 − p_t)^−1, i.e. γ = 1. Square it for γ = 2.", 81: "0.81 is the factor kept by a hard example at p_t = 0.1." },
    explain: "1 / (1 − 0.9)² = 1 / 0.01 = 100." },
  { id: "bias", type: "numeric", diff: 2,
    stem: "<p>RetinaNet initializes the classification bias so that every anchor starts with foreground probability π = 0.01. What is the bias value? Three decimals.</p>",
    answer: -4.595, tol: 0.01, unit: "",
    mistakes: { "4.595": "Sign: σ(b) = 0.01 needs a negative logit.", "-1.996": "That uses log base 10; the sigmoid needs the natural log.", "-0.01": "The bias is a logit, not a probability." },
    explain: "b = −ln((1 − π)/π) = −ln 99 ≈ −4.595." },
  { id: "init", type: "numeric", diff: 2,
    stem: "<p>With zero bias every one of 100,000 anchors predicts p = 0.5. If 100 are positive and the cross-entropy is normalized by the number of positives, what is the initial loss? One decimal.</p>",
    answer: 693.1, tol: 1, unit: "",
    mistakes: { 0.7: "That is the loss of one anchor; sum over all 100,000 and divide by 100.", 69314.7: "Normalize by the 100 positives." },
    explain: "100,000 × ln 2 / 100 ≈ 693.1, almost all from background: the reason for the prior initialization." },
  { id: "g0", type: "single", diff: 1,
    stem: "<p>What does the focal loss reduce to when γ = 0?</p>",
    options: [
      ["Zero", "No."],
      ["α-balanced cross-entropy", "Correct: the modulating factor becomes 1."],
      ["Mean squared error", "No."],
      ["Hinge loss", "No."]
    ], correct: [1],
    explain: "In the paper's ablation, α-balanced cross-entropy peaked at 31.1 AP with α = 0.75, versus 34.0 for γ = 2." },
  { id: "alpha", type: "single", diff: 3,
    stem: "<p>Positives are rare, yet with γ = 2 the best α (the weight on positives) was 0.25, not above 0.5. Why?</p>",
    options: [
      ["It is a typo in the paper.", "No; α and γ interact."],
      ["The modulating factor already removes most of the easy negatives' loss, so the negatives that remain are hard and informative; giving positives less weight balances what is left.", "Correct."],
      ["Positives have larger box losses.", "α only affects classification."],
      ["α = 0.25 makes the loss convex.", "Unrelated."]
    ], correct: [1],
    explain: "At γ = 0, the best α was 0.75 (more weight on positives); as γ grew, the best α fell." },
  { id: "parts", type: "multi", diff: 2,
    stem: "<p>Which are part of RetinaNet? Select all that apply.</p>",
    options: [
      ["FPN levels P3–P7", "Correct."],
      ["9 anchors per position (3 ratios × 3 scales)", "Correct."],
      ["Separate classification and box subnets, each with four 3 × 3 convolutions, shared across levels", "Correct."],
      ["A softmax over K + 1 classes including background", "RetinaNet uses K independent sigmoids."],
      ["RoI pooling of proposals", "It is a one-stage detector."]
    ], correct: [0, 1, 2],
    explain: "The box subnet is class-agnostic (4·A outputs)." },
  { id: "assign", type: "single", diff: 2,
    stem: "<p>How does RetinaNet label anchors?</p>",
    options: [
      ["IoU ≥ 0.7 positive, &lt; 0.3 negative", "Those are the RPN's thresholds."],
      ["IoU ≥ 0.5 positive, &lt; 0.4 background, in between ignored", "Correct."],
      ["The single best anchor per object is positive, all others negative", "That is closer to YOLOv3's assignment."],
      ["Anchors whose center lies inside a box are positive", "That resembles FCOS's anchor-free rule."]
    ], correct: [1],
    explain: "Each anchor is assigned to at most one ground-truth box (its highest IoU)." },
  { id: "ohem", type: "single", diff: 2,
    stem: "<p>How did the focal loss compare with online hard example mining (OHEM) in the same one-stage detector?</p>",
    options: [
      ["OHEM was better by about 1 AP.", "No."],
      ["Focal loss: 36.0 AP; best OHEM setting: 32.8 AP. OHEM discards easy examples entirely, while the focal loss keeps all of them with smoothly reduced weight.", "Correct."],
      ["They were identical.", "No."],
      ["OHEM could not be applied to one-stage detectors.", "The paper applied it."]
    ], correct: [1],
    explain: "ResNet-101-FPN at 600 pixels on COCO minival." },
  { id: "p1000", type: "numeric", diff: 2,
    stem: "<p>With γ = 2, at what p<sub>t</sub> is the focal loss 1,000× smaller than cross-entropy? Three decimals.</p>",
    answer: 0.968, tol: 0.002, unit: "",
    mistakes: { 0.999: "That would be (1 − p_t) = 0.001; with γ = 2 take the square root.", 0.9: "That gives 100×." },
    explain: "(1 − p_t)² = 0.001 → 1 − p_t ≈ 0.0316 → p_t ≈ 0.968." },
  { id: "norm", type: "single", diff: 2,
    stem: "<p>Why is RetinaNet's classification loss divided by the number of positive anchors rather than by the number of all anchors?</p>",
    options: [
      ["To make the loss larger for images with many objects.", "It does the opposite of amplifying by counts."],
      ["With the focal loss, easy negatives contribute almost nothing, so the total scales with the positives; dividing by ~100,000 anchors would make the loss tiny and dependent on image size.", "Correct."],
      ["Because negatives are not used.", "All anchors are used."],
      ["It is required by the sigmoid.", "Unrelated."]
    ], correct: [1],
    explain: "Implementations clamp N_pos to at least 1 and average it across GPUs." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>This focal loss gives NaN losses after some iterations, when the logits become large. What is wrong, and what is the fix?</p><pre>p = torch.sigmoid(logits)\np_t = torch.where(y == 1, p, 1 - p)\nalpha_t = torch.where(y == 1, alpha, 1 - alpha)\nloss = -alpha_t * (1 - p_t) ** gamma * torch.log(p_t)\nloss = loss.sum() / num_pos</pre>",
    options: [
      ["gamma must be an integer.", "Fractional γ works."],
      ["For large |logit|, sigmoid saturates to exactly 0 or 1 in floating point, so log(p_t) = log(0) = −inf, and inf × 0 gives NaN. Compute ce = F.binary_cross_entropy_with_logits(logits, y, reduction='none'), p_t = exp(−ce), loss = alpha_t · (1 − p_t)^γ · ce.", "Correct: the log-sum-exp form is stable."],
      ["num_pos must be computed with float64.", "Not the cause."],
      ["torch.where does not support gradients.", "It does."]
    ], correct: [1],
    explain: "torchvision.ops.sigmoid_focal_loss uses exactly this stable formulation. Also clamp num_pos to at least 1." },
  { id: "gamma5", type: "single", diff: 2,
    stem: "<p>In the paper's ablation, accuracy rose from γ = 0 to γ = 2 and fell at γ = 5. What is the most likely explanation?</p>",
    options: [
      ["γ = 5 makes the loss non-differentiable.", "It is smooth."],
      ["With γ = 5 even moderately hard examples are strongly down-weighted, so too little signal remains; the best γ balances suppressing easy examples against keeping useful ones.", "Correct."],
      ["γ = 5 diverges numerically.", "Not the reported issue."],
      ["γ = 5 changes the anchor assignment.", "Unrelated."]
    ], correct: [1],
    explain: "AP: 31.1 (γ = 0), 33.7 (γ = 1), 34.0 (γ = 2), 32.2 (γ = 5) with ResNet-50 at 600 pixels." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these approaches to the object–background imbalance in chronological order, earliest first.</p>",
    items: ["Viola–Jones boosted cascade", "Bootstrapped hard-negative mining in DPM", "Online hard example mining (OHEM)", "Focal loss (RetinaNet)", "Quality focal loss (Generalized Focal Loss)"],
    start: [3, 1, 4, 0, 2],
    explain: "2001 → ~2008–2010 → 2016 → 2017 → 2020." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the focal loss: what problem it addresses in dense detectors, how it works, and how it differs from class weighting and hard-example mining.",
    model: `<p><b>Problem:</b> a dense detector scores ~100k anchors per image; a few hundred are positive. Easy negatives each contribute a small cross-entropy (≈0.01), but their number makes them dominate the loss and the gradient, so training is inefficient and can collapse to predicting background. Two-stage detectors avoid this through proposals and 1:3 sampling.</p>
<p><b>Mechanism:</b> FL = −α_t (1 − p_t)^γ log p_t. The modulating factor is ≈1 for misclassified examples and → 0 for well-classified ones: with γ = 2, p_t = 0.9 → 100× less loss, 0.968 → 1000×, while p_t = 0.1 keeps 81%. Its gradient on the logit vanishes like (1 − p_t)^(γ+1) instead of (1 − p_t). All anchors are used; loss is normalized by the number of positives.</p>
<p><b>vs class weighting (α):</b> α scales whole classes by a constant; it fixes counts but cannot separate easy from hard negatives (best α-CE: 31.1 AP vs FL 34.0).</p>
<p><b>vs OHEM:</b> OHEM keeps only the highest-loss examples and discards the rest, a hard, noisy selection that needs batch-size and NMS tuning; FL keeps every example with smoothly reduced weight (36.0 vs 32.8 AP).</p>
<p><b>Supporting pieces:</b> prior bias initialization (π = 0.01) for stability, α = 0.25 because γ already suppresses easy negatives.</p>`,
    must: ["Imbalance argument with numbers", "Formula and the role of γ", "Difference from α weighting and OHEM"],
    nice: ["Down-weighting examples (100×, 1000×)", "Normalization by positives"],
    senior: ["Interaction of α and γ", "Prior initialization as a separate necessary fix"],
    flags: ["Says focal loss fixes long-tailed class imbalance among foreground classes", "Confuses γ and α"],
    follow: ["Why is the best α 0.25?", "What happens without the prior initialization?", "Would focal loss help a two-stage detector's second stage?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradient of the focal loss with respect to the logit for a positive example, show how it behaves for easy and hard examples, and derive the prior-probability bias initialization.",
    model: `<p><b>Gradient:</b> p = σ(x), y = 1, p_t = p, FL = −(1 − p)^γ log p (ignoring α).</p>
<ul>
<li>∂FL/∂p = γ(1 − p)^(γ−1) log p − (1 − p)^γ / p.</li>
<li>∂p/∂x = p(1 − p).</li>
<li>∂FL/∂x = γ p (1 − p)^γ log p − (1 − p)^(γ+1) = (1 − p)^γ (γ p log p + p − 1).</li>
</ul>
<p>Check: γ = 0 gives p − 1, the cross-entropy gradient.</p>
<p><b>Easy (p → 1):</b> log p ≈ −(1 − p), so the bracket ≈ −(1 + γ)(1 − p) and the gradient ≈ −(1 + γ)(1 − p)^(γ+1): it vanishes much faster than CE's (1 − p).</p>
<p><b>Hard (p → 0):</b> (1 − p)^γ → 1 and γ p log p → 0, so the gradient → −1, the same as CE.</p>
<p><b>Prior initialization:</b> we want σ(b) = π at the start (weights near zero): 1/(1 + e^(−b)) = π → e^(−b) = (1 − π)/π → b = −log((1 − π)/π). For π = 0.01, b ≈ −4.6. Then initial background loss per anchor ≈ −log(0.99) ≈ 0.01 instead of log 2 ≈ 0.69, so 100k background anchors contribute ~1,000 instead of ~69,000 (unnormalized) with CE, and almost nothing with FL.</p>`,
    must: ["Correct chain rule result", "Asymptotics for easy and hard examples", "Bias formula from σ(b) = π"],
    nice: ["Sanity check at γ = 0", "Initial loss numbers"],
    senior: ["Why the weights should start near zero for the bias to set the prior", "Connection to normalization"],
    flags: ["Forgets the derivative of the modulating factor", "Bias with the wrong sign"],
    follow: ["What is the gradient for a negative example?", "Why does CE with the prior init already reach 30 AP?", "How would you choose π for a detector with 10× more anchors?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You train a RetinaNet-style detector on a new dataset. The classification loss spikes in the first iterations, then the model outputs almost no detections (all scores below 0.05). What do you check?",
    model: `<ul>
<li><b>Prior bias initialization:</b> is the final classification bias set to −log((1 − π)/π)? A custom head or re-initialization often drops it, giving huge initial background loss and a collapse to background.</li>
<li><b>Loss implementation:</b> numerically stable (from BCE-with-logits), α applied to the right class (α to positives), sum over anchors divided by number of positives (clamped ≥ 1), not mean over anchors.</li>
<li><b>Assignment:</b> are there positives at all? Check anchor sizes vs object sizes and the IoU thresholds; count positives per image. Coordinate format bugs (xywh vs xyxy, normalized vs pixels) yield zero positives.</li>
<li><b>Learning rate:</b> use warmup; with a large batch the initial LR may be too high.</li>
<li><b>Labels:</b> class indices off by one (background as class 0 in a sigmoid head), ignored classes.</li>
<li><b>Thresholds:</b> after fixing, the score distribution of focal-loss models is lower; tune the inference threshold.</li>
</ul>`,
    must: ["Bias initialization", "Positive anchor count / assignment check", "Loss normalization and stability"],
    nice: ["LR warmup", "Label format checks"],
    senior: ["Systematic logging of per-image positive counts and loss components", "Score threshold re-tuning"],
    flags: ["Immediately increases γ", "Removes background anchors from the loss"],
    follow: ["How would you visualize anchor assignment?", "What loss value do you expect at iteration 0?", "Why might all-background predictions be a stable local minimum?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare ways of handling the object–background imbalance: two-stage proposals with fixed-ratio sampling, SSD-style hard-negative mining, OHEM, focal loss and quality-aware focal variants.",
    model: `<ul>
<li><b>Proposals + 1:3 sampling (Faster R-CNN):</b> RPN removes most background; the second stage sees a balanced minibatch. Robust, but adds a stage and loses information from discarded samples.</li>
<li><b>Hard-negative mining (SSD, 3:1):</b> sort negatives by loss, keep the hardest three per positive. Simple; hard cutoff, sensitive to label noise and ratio.</li>
<li><b>OHEM:</b> select the highest-loss examples online per batch, with NMS to avoid duplicates. Works for two-stage RoIs; extra forward cost, ignores easy examples entirely; worse than FL in RetinaNet (32.8 vs 36.0).</li>
<li><b>Focal loss:</b> soft, continuous reweighting of all examples by difficulty; no sampling hyperparameters except γ, α; needs prior init and normalization by positives.</li>
<li><b>Quality focal / varifocal:</b> replace binary targets with IoU-valued targets so scores reflect localization quality, improving ranking for NMS and AP at high IoU.</li>
</ul>
<p><b>Choice:</b> FL (or a quality-aware variant) is the default for dense one-stage and anchor-free detectors; sampling remains in two-stage detectors' RPN and second stage. Label noise argues for softer schemes than strict hardest-k mining.</p>`,
    must: ["Mechanism of each", "Soft vs hard selection", "Where each is used today"],
    nice: ["OHEM vs FL numbers", "IoU-aware targets"],
    senior: ["Noise sensitivity of hard mining", "Interaction with assignment strategy"],
    flags: ["Claims FL removes the need for any assignment strategy", "Thinks SSD uses focal loss"],
    follow: ["Why does hard mining amplify label noise?", "How does quality focal loss define its target?", "Would you use focal loss for image classification with 1% positives?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l07",
  setup() {
    Sh.init(); Fl.init();
    Course.onTheme(() => { Sh.render(); Fl.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
