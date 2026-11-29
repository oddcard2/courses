/* Lesson 8.4 · Margin-based softmax losses */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const D2R = Math.PI / 180;

/* ================= margins and decision boundaries ================= */
const Mg = (function () {
  let loss = 3;
  const NAMES = ["Softmax", "SphereFace", "CosFace", "ArcFace"];
  const mSphere = m => Math.round(1 + 3 * m);
  function f(kind, th, m) {
    if (kind === 0) return Math.cos(th);
    if (kind === 1) { const ms = mSphere(m), k = Math.floor(ms * th / Math.PI); return (k % 2 ? -1 : 1) * Math.cos(ms * th) - 2 * k; }
    if (kind === 2) return Math.cos(th) - m;
    return th + m <= Math.PI ? Math.cos(th + m) : Math.cos(th) - m * Math.sin(m);
  }
  const angDist = (a, b) => { let d = Math.abs(a - b) % 360; return (d > 180 ? 360 - d : d) * D2R; };
  function boundary(kind, m, dl) {
    /* largest theta_1 on the arc (theta_2 = dl - theta_1) where class 1 still wins */
    const g = t => f(kind, t, m) - Math.cos(dl - t);   /* decreasing in t */
    if (g(0) <= 0) return 0;
    let lo = 0, hi = dl;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (g(mid) > 0) lo = mid; else hi = mid; }
    return lo;
  }
  function render() {
    const m = +$("#mgM").value, dDeg = +$("#mgD").value, dl = dDeg * D2R;
    $("#mgMOut").textContent = m.toFixed(2); $("#mgDOut").textContent = dDeg;
    const svg = $("#svgMg"); svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line");
    /* left: target logit vs theta */
    const X0 = 46, X1 = 320, Y0 = 30, Y1 = 250, ymax = 1.1, ymin = -2.2;
    const sx = t => X0 + (X1 - X0) * t / 180, sy = v => Y0 + (Y1 - Y0) * (ymax - v) / (ymax - ymin);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "mgClip" }, defs); svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0 }, cp);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [1, 0, -1, -2].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v === 0 ? "" : "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, String(v)); });
    [0, 45, 90, 135, 180].forEach(t => txt(svg, { x: sx(t), y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, t + "°"));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 11, fill: mu }, "angle θ to own class center");
    txt(svg, { x: X0, y: 18, "font-size": 11, fill: mu }, "target logit / s");
    const order = [0, 1, 2, 3].filter(k => k !== loss).concat([loss]);
    order.forEach(k => {
      let d = "";
      for (let i = 0; i <= 360; i++) { const t = i / 2; d += (i ? "L" : "M") + sx(t).toFixed(1) + "," + sy(f(k, t * D2R, m)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: PAL[k], "stroke-width": k === loss ? 3 : 1.4, opacity: k === loss ? 1 : 0.45, "clip-path": "url(#mgClip)" }, svg);
    });
    NAMES.forEach((nm, k) => { const y = 298 + 16 * (k % 2), lx = X0 - 30 + 150 * Math.floor(k / 2); svgEl("line", { x1: lx, x2: lx + 18, y1: y - 4, y2: y - 4, stroke: PAL[k], "stroke-width": k === loss ? 3 : 1.4 }, svg); txt(svg, { x: lx + 23, y, "font-size": 11, fill: k === loss ? ink : mu, "font-weight": k === loss ? 700 : 400 }, nm + (k === 1 ? ` (m = ${mSphere(m)})` : "")); });
    /* right: two class centers and the regions they win */
    const CX = 515, CY = 145, R = 105;
    const a1 = 90 + dDeg / 2, a2 = 90 - dDeg / 2;
    const pt = (a, r) => [CX + r * Math.cos(a * D2R), CY - r * Math.sin(a * D2R)];
    const owner = phi => { const t1 = angDist(phi, a1), t2 = angDist(phi, a2);
      if (f(loss, t1, m) > Math.cos(t2) + 1e-12) return 0; if (f(loss, t2, m) > Math.cos(t1) + 1e-12) return 1; return -1; };
    const step = 0.5, runs = []; let cur = null;
    for (let phi = 0; phi < 360; phi += step) { const o = owner(phi + step / 2); if (!cur || cur.o !== o) { cur = { o, s: phi, e: phi + step }; runs.push(cur); } else cur.e = phi + step; }
    runs.forEach(rn => {
      const col = rn.o < 0 ? mu : PAL[rn.o], large = rn.e - rn.s > 180 ? 1 : 0;
      const [x1, y1] = pt(rn.s, R), [x2, y2] = pt(rn.e, R);
      svgEl("path", { d: `M${CX},${CY} L${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 ${large},0 ${x2.toFixed(1)},${y2.toFixed(1)} Z`, fill: col, opacity: rn.o < 0 ? 0.12 : 0.16 }, svg);
      svgEl("path", { d: `M${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 ${large},0 ${x2.toFixed(1)},${y2.toFixed(1)}`, fill: "none", stroke: col, "stroke-width": 8, opacity: rn.o < 0 ? 0.5 : 0.9 }, svg);
    });
    const b = boundary(loss, m, dl), bDeg = b / D2R, gap = Math.max(0, dDeg - 2 * bDeg);
    if (bDeg > 0.01) [a1 - bDeg, a2 + bDeg].forEach((a, i) => { const [x, y] = pt(a, R + 10); svgEl("line", { x1: CX, y1: CY, x2: x, y2: y, stroke: PAL[i], "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg); });
    [[a1, "W₁", 0], [a2, "W₂", 1]].forEach(([a, lab, i]) => { const [x, y] = pt(a, R), [lx, ly] = pt(a, R + 24);
      svgEl("line", { x1: CX, y1: CY, x2: x, y2: y, stroke: PAL[i], "stroke-width": 2.4 }, svg); svgEl("circle", { cx: x, cy: y, r: 5, fill: PAL[i] }, svg);
      txt(svg, { x: lx, y: ly + 4, "text-anchor": "middle", "font-size": 12, "font-weight": 700, fill: PAL[i] }, lab); });
    svgEl("circle", { cx: CX, cy: CY, r: 2.5, fill: ink }, svg);
    txt(svg, { x: CX, y: CY + R + 32, "text-anchor": "middle", "font-size": 11, fill: mu }, `blue: class 1 · orange: class 2 · gray: neither`);
    const s = 64, th = dl / 2, pen = s * (Math.cos(th) - f(loss, th, m));
    const marginNote = loss === 0 ? "no margin" : loss === 1 ? `integer m = ${mSphere(m)}` : loss === 2 ? `cos θ − ${m.toFixed(2)}` : `cos(θ + ${m.toFixed(2)}) = ${(m / D2R).toFixed(1)}°`;
    $("#mgRes").innerHTML = resCells([
      ["Loss", NAMES[loss], marginNote],
      ["Class 1 wins for", bDeg > 0.01 ? `θ₁ < ${bDeg.toFixed(1)}°` : "never on the arc", `of the ${dDeg}° between centers`],
      ["Gap between classes", gap.toFixed(1) + "°", loss === 3 && m / D2R < dDeg ? "= m in degrees" : gap >= dDeg - 0.05 ? "whole arc: margin too large" : "angle owned by neither"],
      ["Penalty at θ = Δ/2", pen.toFixed(1), "s(cos θ − target logit), s = 64"]
    ]);
    return { b: bDeg, gap };
  }
  function init() {
    segInit("mgL", loss, v => { loss = v; render(); });
    ["#mgM", "#mgD"].forEach(s => $(s).addEventListener("input", render)); render();
  }
  return { init, render, f, boundary };
})();

/* ================= scale bound and classifier memory ================= */
const Sc = (function () {
  const bound = (C, P) => (C - 1) / C * Math.log((C - 1) * P / (1 - P));
  const round2 = v => { if (v < 100) return Math.round(v); const e = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / e) * e; };
  const bytes = v => v >= 1e9 ? (v / 1e9).toFixed(2) + " GB" : (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + " MB";
  function render() {
    const C = round2(Math.pow(10, +$("#scC").value)), P = +$("#scP").value, d = +$("#scD").value;
    $("#scCOut").textContent = C.toLocaleString("en-US"); $("#scPOut").textContent = P.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""); $("#scDOut").textContent = d;
    const svg = $("#svgSc"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 56, X1 = 650, Y0 = 18, Y1 = 196, smax = 70;
    const sx = l => X0 + (X1 - X0) * (l - 1) / 6, sy = v => Y1 - (Y1 - Y0) * v / smax;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [0, 16, 32, 48, 64].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, String(v)); });
    ["10", "100", "1k", "10k", "100k", "1M", "10M"].forEach((lab, i) => txt(svg, { x: sx(i + 1), y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, lab));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 11, fill: mu }, "number of classes C (log scale)");
    txt(svg, { x: X0 + 8, y: sy(46), "font-size": 11, fill: mu }, "minimum s · gray: P = 0.9, 0.99, 0.999 (bottom to top) · blue: chosen P");
    svgEl("line", { x1: X0, x2: X1, y1: sy(64), y2: sy(64), stroke: PAL[3], "stroke-width": 1.6, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X1 - 6, y: sy(64) - 6, "text-anchor": "end", "font-size": 11, fill: PAL[3] }, "s = 64 (ArcFace, CosFace)");
    const curve = (PP, attrs) => { let dd = ""; for (let i = 0; i <= 120; i++) { const l = 1 + 6 * i / 120; dd += (i ? "L" : "M") + sx(l).toFixed(1) + "," + sy(bound(Math.pow(10, l), PP)).toFixed(1); } svgEl("path", Object.assign({ d: dd, fill: "none" }, attrs), svg); };
    [0.9, 0.99, 0.999].forEach(PP => curve(PP, { stroke: mu, "stroke-width": 1.2, opacity: 0.7 }));
    curve(P, { stroke: PAL[0], "stroke-width": 2.6 });
    const sm = bound(C, P);
    svgEl("circle", { cx: sx(Math.log10(C)), cy: sy(sm), r: 5, fill: PAL[0] }, svg);
    txt(svg, { x: sx(Math.log10(C)), y: sy(sm) - 10, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: ink }, "s ≥ " + sm.toFixed(1));
    const ceil10 = Math.exp(10) / (Math.exp(10) + (C - 1) * Math.exp(-10 / (C - 1)));
    const w = C * d * 4;
    $("#scRes").innerHTML = resCells([
      ["Minimum s", sm.toFixed(1), `C = ${C.toLocaleString("en-US")}, P = ${$("#scPOut").textContent}`],
      ["Best possible P with s = 10", ceil10 >= 0.9995 ? "> 0.999" : ceil10.toFixed(3), ceil10 < P ? "s = 10 cannot reach the target P" : "enough for this target"],
      ["Classifier weights", bytes(w), `${C.toLocaleString("en-US")} × ${d} × 4 bytes`],
      ["With gradients + momentum", bytes(3 * w), "≈ 3 × weights, before activations"]
    ]);
    return { sm, ceil10, w };
  }
  function init() { ["#scC", "#scP", "#scD"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, bound };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Why not plain softmax", "Features become separable but not compact; norms grow for easy samples; unseen identities overlap."],
  ["Normalized softmax", "‖W_j‖ = ‖x‖ = 1, logits s·cos θ_j. Training matches cosine comparison at test time."],
  ["Center loss", "λ/2 Σ‖x_i − c_y‖² added to softmax; centers updated as running means."],
  ["SphereFace", "cos(mθ_y), integer m (4); monotonic extension ψ(θ); needs annealing with softmax. 2017, LFW 99.42%."],
  ["CosFace / AM-Softmax", "cos θ_y − m, m = 0.35, s = 64. Gap 2 arcsin(m / (2 sin(Δ/2))) depends on Δ."],
  ["ArcFace", "cos(θ_y + m), m = 0.5, s = 64: constant geodesic gap m. LFW 99.83%."],
  ["Combined margin", "s(cos(m₁θ + m₂) − m₃) for the target class; other logits s·cos θ_j."],
  ["Scale bound", "s ≥ (C − 1)/C · ln((C − 1)P / (1 − P)): ≈ 13.8 for C = 10⁴, P = 0.99. Use 30–64."],
  ["θ + m > π", "cos(θ + m) not monotonic there; fall back to cos θ − m·sin m. Compute via cos θ cos m − sin θ sin m."],
  ["Test time", "No margin, no classifier: normalized embeddings compared by cosine; thresholds set at target FAR."],
  ["Millions of classes", "1M × 512 FP32 = 2 GB of weights. Model-parallel FC; Partial FC samples negative centers (positives always kept)."],
  ["Noise and quality", "Sub-center ArcFace (K centers per class), MagFace and AdaFace (feature norm as image quality → adaptive margin)."]
];

/* ================= questions ================= */
const QS = [
  { id: "logit", type: "numeric", diff: 1,
    stem: "<p>ArcFace with s = 64 and m = 0.5: a feature is at θ = 60° from its class center. What is the target-class logit used in training?</p>",
    answer: 1.51, tol: 0.03, unit: "",
    mistakes: { 32: "That is s·cos θ with no margin.", 0: "That is CosFace with m = 0.5: cos θ − m. ArcFace adds m to the angle.", 0.024: "Multiply by s = 64." },
    explain: "θ + m = 1.047 + 0.5 = 1.547 rad (88.6°); cos = 0.0236; × 64 ≈ 1.51. Without the margin it would be 32: the margin cuts the target logit sharply, so the loss stays high until θ shrinks." },
  { id: "norm", type: "single", diff: 1,
    stem: "<p>Why do margin-based softmax losses normalize both the features and the class weights?</p>",
    options: [
      ["To reduce memory", "Normalization does not change memory."],
      ["So the logits depend only on angles: training then matches cosine comparison at test time, and the network cannot raise confidence simply by growing feature norms", "Correct."],
      ["Because cross-entropy requires inputs in [−1, 1]", "It does not; the logits are even rescaled by s."],
      ["To make the classifier weights sparse", "Unrelated."]
    ], correct: [1],
    explain: "Unnormalized softmax lets easy samples get large norms and classes fan out radially; the angle is what is compared at test time." },
  { id: "sbound", type: "numeric", diff: 2,
    stem: "<p>Using CosFace's bound s ≥ (C − 1)/C · ln((C − 1)P / (1 − P)), what is the minimum scale for C = 10,000 classes and target probability P = 0.99? (one decimal)</p>",
    answer: 13.8, tol: 0.1, unit: "",
    mistakes: { 4.6: "That is ln(P / (1 − P)) = ln 99; the (C − 1) term inside the logarithm is missing.", 9.2: "That is ln(C − 1) only; include P / (1 − P) = 99." },
    explain: "ln(9,999 × 99) = ln(989,901) ≈ 13.81, times 9,999/10,000 ≈ 13.8. s = 64 is far above the bound." },
  { id: "const", type: "single", diff: 2,
    stem: "<p>Two class centers are Δ apart on the hypersphere. Which loss produces a gap between the two decision boundaries that equals its margin parameter, whatever Δ (for Δ larger than the margin)?</p>",
    options: [
      ["SphereFace", "Its gap is Δ(m − 1)/(m + 1): it grows with Δ."],
      ["CosFace", "Its angular gap 2 arcsin(m / (2 sin(Δ/2))) depends on Δ."],
      ["ArcFace", "Correct: θ₁ + m &lt; θ₂ gives a gap of exactly m radians."],
      ["Normalized softmax", "No gap at all."]
    ], correct: [2],
    explain: "The additive angular margin corresponds to a constant geodesic distance on the sphere, one of ArcFace's main arguments." },
  { id: "cosgap", type: "numeric", diff: 3,
    stem: "<p>CosFace with m = 0.35, two class centers 90° apart. What is the angular gap between the two decision boundaries, in degrees? (Use cos a − cos b = 2 sin((a + b)/2) sin((b − a)/2).)</p>",
    answer: 28.7, tol: 0.3, unit: "°",
    mistakes: { 20.1: "That is m in degrees; CosFace's margin is on the cosine, not the angle.", 14.3: "That is half the gap: each boundary moves by arcsin(m / (2 sin 45°)) from the bisector." },
    explain: "Boundary: cos θ₁ − cos(90° − θ₁) = 0.35 ⇒ 2 sin 45° · sin(45° − θ₁) = 0.35 ⇒ 45° − θ₁ = arcsin(0.2475) = 14.33°. Both boundaries move by that much, so the gap is 28.7°." },
  { id: "sphere", type: "single", diff: 2,
    stem: "<p>Why was SphereFace hard to train compared with CosFace and ArcFace?</p>",
    options: [
      ["It did not normalize the class weights.", "It did; it did not normalize features."],
      ["The multiplicative margin cos(mθ) with integer m (e.g. 4) needs a piecewise monotonic extension and produces a very steep target logit, so training needed annealing from plain softmax", "Correct."],
      ["It required pairs of images.", "It is a classification loss."],
      ["It had no scale parameter, so logits were too large.", "The issue is the opposite kind: unnormalized features and a harsh margin."]
    ], correct: [1],
    explain: "SphereFace mixed in the softmax logit with a decaying weight λ; CosFace and ArcFace train directly." },
  { id: "pi", type: "single", diff: 3,
    stem: "<p>The reference ArcFace code replaces cos(θ + m) with cos θ − m·sin m when θ &gt; π − m. Why?</p>",
    options: [
      ["To speed up computation", "Not the reason."],
      ["Because cos(θ + m) increases again once θ + m passes π, so very wrong samples would get a larger target logit and less penalty; the fallback keeps the target logit decreasing in θ", "Correct."],
      ["Because sin θ is undefined there", "It is defined."],
      ["To make ArcFace equal to SphereFace at large angles", "It is a CosFace-like linear penalty."]
    ], correct: [1],
    explain: "The fallback threshold is written as cos θ &lt; cos(π − m). This matters early in training and for mislabeled samples." },
  { id: "test", type: "multi", diff: 2,
    stem: "<p>A face model was trained with ArcFace. What happens at test time? Select all that apply.</p>",
    options: [
      ["The margin m is not applied", "Correct: it only shapes training."],
      ["Embeddings are L2-normalized and compared by cosine similarity", "Correct."],
      ["The classifier weights are discarded for open-set identities", "Correct: test identities are not training classes."],
      ["The scale s must be applied to test similarities", "Scaling does not change rankings or thresholds in a meaningful way; it is a training device."],
      ["A softmax over training identities decides who the person is", "Only in closed-set settings, and not how verification works."]
    ], correct: [0, 1, 2],
    explain: "Verification thresholds are set on cosine similarity at the target FAR (lesson 8.1)." },
  { id: "mem", type: "numeric", diff: 1,
    stem: "<p>A margin-softmax classifier over 2 million identities with 512-D embeddings, stored in FP32. How many gigabytes do the classifier weights alone take? (1 GB = 10⁹ bytes)</p>",
    answer: 4.1, tol: 0.05, unit: "GB",
    mistakes: { 2.05: "That is FP16 (2 bytes per value) or 1 million identities.", 12.3: "That includes gradients and momentum; the question asks for weights only." },
    explain: "2 × 10⁶ × 512 × 4 bytes ≈ 4.1 GB, before gradients, optimizer state and the logits for each batch." },
  { id: "pfc", type: "single", diff: 2,
    stem: "<p>What does Partial FC do to make classification losses practical with millions of identities?</p>",
    options: [
      ["It removes the classifier and uses triplets", "No."],
      ["It computes the softmax over a random subset of the negative class centers in each step, always including the centers of the classes present in the batch, with the classifier sharded across GPUs", "Correct."],
      ["It quantizes the backbone", "Unrelated."],
      ["It trains one classifier per identity", "No."]
    ], correct: [1],
    explain: "Sampling around 10% of the centers loses little accuracy and cuts memory and compute in the classifier." },
  { id: "subc", type: "single", diff: 2,
    stem: "<p>Sub-center ArcFace learns K centers per identity. What problem does it address?</p>",
    options: [
      ["Too few identities", "No."],
      ["Label noise in web-collected data: clean images gather around a dominant sub-center while noisy or mislabeled ones attach to others, instead of being forced onto one center", "Correct."],
      ["Slow inference", "The test-time embedding is unchanged."],
      ["Gradient vanishing in deep backbones", "Unrelated."]
    ], correct: [1],
    explain: "Non-dominant sub-centers can also be used to clean the dataset afterwards." },
  { id: "ada", type: "single", diff: 3,
    stem: "<p>MagFace and AdaFace adapt the margin per sample using the feature norm. What is the idea?</p>",
    options: [
      ["The norm measures the identity's number of images.", "It is per sample."],
      ["Before normalization, the feature norm correlates with image quality; adapting the margin by quality avoids forcing unrecognizable, low-quality faces into tight clusters while still emphasizing hard but recognizable ones", "Correct."],
      ["Larger norms mean the label is wrong.", "Not in general."],
      ["The norm replaces the scale s at test time.", "No; embeddings are still normalized for comparison."]
    ], correct: [1],
    explain: "MagFace also uses the norm as a quality score at test time; AdaFace targets low-quality datasets such as IJB-S and TinyFace." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This ArcFace head trains, but verification accuracy is no better than plain normalized softmax. What is wrong?</p><pre>cos = F.linear(F.normalize(x), F.normalize(W))\ncos = cos.clamp(-1 + 1e-7, 1 - 1e-7)\ntheta = torch.acos(cos)\nlogits = s * torch.cos(theta + m)\nloss = F.cross_entropy(logits, labels)</pre>",
    options: [
      ["The clamp should be removed.", "The clamp is correct: acos has infinite gradient at ±1."],
      ["The margin is added to every class, not only the target: all logits shift together, so the target gets no relative penalty (and wrong classes are even made to look farther away); apply cos(θ + m) only at the label via a one-hot mask", "Correct."],
      ["F.linear should be a cosine-similarity function.", "On normalized inputs F.linear computes cosines."],
      ["cross_entropy needs probabilities, not logits.", "It takes logits."]
    ], correct: [1],
    explain: "logits = s · (one_hot · cos(θ + m) + (1 − one_hot) · cos θ). Also handle θ + m &gt; π." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Large-Margin Softmax", "SphereFace", "CosFace", "ArcFace", "AdaFace"],
    start: [3, 0, 4, 2, 1],
    explain: "2016 → 2017 → 2018 → 2019 → 2022." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Walk from softmax classification to ArcFace. Why does each step help face recognition, and why do margin-softmax losses beat triplet losses when there are many images per identity?",
    model: `<ul>
<li><b>Softmax:</b> trains a closed-set classifier; features are separable but not compact; logits depend on norms, easy samples grow large norms; open-set identities overlap.</li>
<li><b>Normalize weights and features:</b> logits = cos θ; optimization is about angles, matching cosine comparison at test time.</li>
<li><b>Scale s:</b> cosines in [−1, 1] cannot produce confident probabilities; s ≈ 30–64 (lower bound grows with log C).</li>
<li><b>Margin on the target:</b> forces the feature to be closer to its center than the decision boundary requires → compact classes with gaps. ArcFace's additive angular margin gives a constant geodesic gap; CosFace's cosine margin is simpler but its angular gap varies; SphereFace's multiplicative margin is unstable.</li>
<li><b>Vs triplets:</b> every sample is compared with all class centers (proxies) every step: no mining, global constraints, stable training, uses all data efficiently; triplets see a few relations per step and need careful sampling.</li>
<li><b>Limits:</b> needs class labels with enough images per class, large classifier for many identities, label noise hurts with large margins.</li>
</ul>`,
    must: ["Normalization and why", "Role of s", "Margin effect on compactness", "Comparison with triplets"],
    nice: ["Differences between the three margins", "Test-time cosine use"],
    senior: ["Classifier scale (Partial FC)", "Noise sensitivity"],
    flags: ["Says the margin is applied at test time", "Thinks s only rescales without effect"],
    follow: ["How would you choose s and m?", "What happens with very few images per identity?", "How do sub-centers help?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 3,
    prompt: "For two classes with centers Δ apart, derive the decision boundaries and the gap between them for normalized softmax, SphereFace, CosFace and ArcFace. Then derive CosFace's lower bound on s.",
    model: `<p>On the arc between the centers, θ₁ + θ₂ = Δ.</p>
<ul>
<li><b>Softmax:</b> cos θ₁ = cos θ₂ ⇒ θ₁ = Δ/2 for both classes; gap 0.</li>
<li><b>ArcFace:</b> class 1 wins if cos(θ₁ + m) &gt; cos θ₂ ⇔ θ₁ + m &lt; θ₂ ⇒ θ₁ &lt; (Δ − m)/2; symmetric for class 2; gap = m.</li>
<li><b>CosFace:</b> cos θ₁ − cos(Δ − θ₁) &gt; m ⇔ 2 sin(Δ/2) sin(Δ/2 − θ₁) &gt; m ⇒ boundary at Δ/2 − arcsin(m / (2 sin(Δ/2))); gap 2 arcsin(m / (2 sin(Δ/2))), decreasing in Δ; whole arc if m ≥ 2 sin(Δ/2).</li>
<li><b>SphereFace:</b> mθ₁ &lt; θ₂ ⇒ θ₁ &lt; Δ/(m + 1); gap Δ(m − 1)/(m + 1), vanishing for close classes.</li>
</ul>
<p><b>Scale bound:</b> assume features at their centers and other centers spread so their average cosine is −1/(C − 1). By Jensen's inequality the sum over negatives is at least (C − 1)e^{−s/(C − 1)}, so P ≤ e^s / (e^s + (C − 1)e^{−s/(C−1)}). Requiring P ≥ P_W: (C − 1)e^{−sC/(C−1)} ≤ (1 − P_W)/P_W ⇒ s ≥ (C − 1)/C · ln((C − 1)P_W/(1 − P_W)).</p>`,
    must: ["Correct boundaries for at least ArcFace and CosFace", "Gap expressions", "Scale bound derivation"],
    nice: ["SphereFace gap", "Interpretation of Δ dependence"],
    senior: ["Why constant geodesic margin is attractive", "Practical s vs bound"],
    flags: ["Confuses angle and cosine margins", "Gets the inequality direction wrong"],
    follow: ["What does the combined margin do?", "Why is s much larger than the bound in practice?", "Where does Jensen enter?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You switch a face model from softmax to ArcFace (s = 64, m = 0.5) on a new, web-scraped dataset. The training loss barely decreases for many epochs and accuracy on training identities stays near zero. Investigate.",
    model: `<ul>
<li><b>Implementation:</b> margin applied only to the target logit; one-hot correct; θ + m &gt; π fallback; clamp before acos (or use the cos/sin expansion); features and weights both normalized; no ReLU on the embedding.</li>
<li><b>Margin too hard initially:</b> large m on a randomly initialized network can stall training; warm up with softmax or a smaller margin, or use CosFace (gentler); check learning rate and weight decay on the classifier.</li>
<li><b>Data:</b> label noise or duplicate identities under different labels make the margin unattainable; long-tail identities with 1–2 images; detection/alignment failures. Inspect high-loss samples; deduplicate; consider sub-center ArcFace.</li>
<li><b>Scale of the problem:</b> very many classes with small batch: check s vs bound, batch size, classifier initialization; Partial FC sampling rate.</li>
<li><b>Diagnostics:</b> monitor mean θ to the target center and to the nearest other center over training; target θ should fall below ~ 60–70°.</li>
</ul>`,
    must: ["Check target-only margin and implementation details", "Margin/warm-up strategy", "Data noise"],
    nice: ["θ monitoring", "Sub-center option"],
    senior: ["Systematic: small clean subset sanity check", "Classifier-specific hyperparameters"],
    flags: ["Only lowers the learning rate", "Increases the margin"],
    follow: ["How would you check implementation on a toy dataset?", "What does the θ distribution look like when training works?", "When would you choose CosFace?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the training pipeline for a face-recognition model on 5 million identities and 100 million images, to be deployed for 1:1 verification at FAR 1e-6 on mobile devices.",
    model: `<ul>
<li><b>Data:</b> detection + 5-point alignment to 112 × 112; deduplicate identities (cluster with an existing model), remove near-duplicates, handle long tail (drop or treat as negatives), demographic balance audit.</li>
<li><b>Model:</b> teacher: large ResNet/ViT; student: mobile backbone (MobileFaceNet-style), 512-D or 128-D embedding, distilled from the teacher (feature or logit distillation).</li>
<li><b>Loss:</b> ArcFace or sub-center ArcFace (noise), s = 64, m ≈ 0.5; possibly AdaFace for quality variation.</li>
<li><b>Classifier at scale:</b> 5M × 512 FP32 ≈ 10 GB weights + optimizer state: model-parallel FC across GPUs, Partial FC sampling ~10%, mixed precision; large global batch.</li>
<li><b>Evaluation:</b> IJB-C-style TAR at FAR 1e-4…1e-6, internal mobile test set, per-group error rates, quality-stratified results; threshold chosen at deployment FAR with confidence intervals (needs ≫ 10⁶ impostor pairs).</li>
<li><b>Deployment:</b> quantization (INT8) with re-validation of threshold; template protection; liveness detection as a separate model; monitoring false-accept reports.</li>
</ul>`,
    must: ["Alignment and data cleaning", "Margin loss with large-scale classifier strategy", "Evaluation at target FAR"],
    nice: ["Distillation to mobile", "Quality-aware losses"],
    senior: ["Statistical validity of FAR 1e-6", "Fairness auditing", "Quantization re-calibration"],
    flags: ["Single-GPU softmax over 5M classes", "Evaluates only on LFW"],
    follow: ["How many impostor pairs do you need to estimate FAR 1e-6?", "How do you distill embeddings?", "How would you handle identity overlap between train and test?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l04",
  setup() {
    Mg.init(); Sc.init();
    Course.onTheme(() => { Mg.render(); Sc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
