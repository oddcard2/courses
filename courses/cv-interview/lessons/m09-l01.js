/* Lesson 9.1 · Visual explanations */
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
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const sig = z => 1 / (1 + Math.exp(-z));
/* diverging color: red positive, blue negative, t in [-1, 1] */
const div = t => { const a = Math.min(1, Math.abs(t)); return t >= 0 ? [255, Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.85)), 255] : [Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.6)), 255, 255]; };

/* ================= integrated gradients ================= */
const Ig = (function () {
  const S = 12, N = S * S;
  const isBar = i => { const r = Math.floor(i / S), c = i % S; return c >= 2 && c <= 3 && r >= 2 && r <= 9; };
  const isBlob = i => { const r = Math.floor(i / S), c = i % S; return r >= 6 && r <= 8 && c >= 7 && c <= 9; };
  const BAR = [], BLOB = []; for (let i = 0; i < N; i++) { if (isBar(i)) BAR.push(i); if (isBlob(i)) BLOB.push(i); }
  let method = 0, base = 0, bg;
  function bgInit() { const r = mulberry32(91); bg = Float64Array.from({ length: N }, () => 0.08 * r()); }
  function image(C) { const x = Float64Array.from(bg); BAR.forEach(i => { x[i] = C; }); BLOB.forEach(i => { x[i] = 0.9; }); return x; }
  function blur(x) { const y = new Float64Array(N); for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) { let s = 0; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = Math.min(S - 1, Math.max(0, r + dr)), cc = Math.min(S - 1, Math.max(0, c + dc)); s += x[rr * S + cc]; } y[r * S + c] = s / 25; } return y; }
  const mean = (x, idx) => idx.reduce((s, i) => s + x[i], 0) / idx.length;
  const parts = x => { const ub = mean(x, BAR), uo = mean(x, BLOB); return [3 * sig(12 * (ub - 0.35)), 1.5 * uo]; };
  const f = x => { const p = parts(x); return p[0] + p[1]; };
  function grad(x) {
    const g = new Float64Array(N), s = sig(12 * (mean(x, BAR) - 0.35)), gb = 3 * s * (1 - s) * 12 / BAR.length, go = 1.5 / BLOB.length;
    BAR.forEach(i => { g[i] = gb; }); BLOB.forEach(i => { g[i] = go; }); return g;
  }
  function attribute(x, xb, m, steps) {
    if (m === 0) return grad(x);
    if (m === 1) { const g = grad(x); return g.map((v, i) => v * x[i]); }
    if (m === 2) { const r = mulberry32(5), gs = gaussFrom(r), acc = new Float64Array(N);
      for (let k = 0; k < 50; k++) { const xn = x.map(v => v + 0.15 * gs()), g = grad(xn); for (let i = 0; i < N; i++) acc[i] += g[i] / 50; } return acc; }
    const acc = new Float64Array(N);
    for (let s = 1; s <= steps; s++) { const a = s / steps, xp = x.map((v, i) => xb[i] + a * (v - xb[i])), g = grad(xp); for (let i = 0; i < N; i++) acc[i] += g[i] * (x[i] - xb[i]) / steps; }
    return acc;
  }
  function compute(C, m, b, steps) {
    const x = image(C), xb = b ? blur(x) : new Float64Array(N), A = attribute(x, xb, m, steps);
    const sum = A.reduce((s, v) => s + v, 0), sb = BAR.reduce((s, i) => s + A[i], 0), so = BLOB.reduce((s, i) => s + A[i], 0);
    const px = parts(x), pb = parts(xb), df = f(x) - f(xb);
    return { x, xb, A, sum, sb, so, fx: f(x), fb: f(xb), df, trueBar: (px[0] - pb[0]) / df, trueBlob: (px[1] - pb[1]) / df, slope: 4 * sig(12 * (mean(x, BAR) - 0.35)) * (1 - sig(12 * (mean(x, BAR) - 0.35))) };
  }
  function render() {
    const steps = +$("#igS").value, C = +$("#igC").value;
    $("#igSOut").textContent = steps; $("#igCOut").textContent = C.toFixed(2);
    const R = compute(C, method, base, steps);
    const svg = $("#svgIg"); svg.innerHTML = "";
    const mu = css("--muted"), ink = css("--ink"), line = css("--line");
    const P = 16, X0 = 14, X1 = 236, Y0 = 32;
    const gray = v => { const g = Math.round(255 * Math.max(0, Math.min(1, v))); return [g, g, g, 255]; };
    svgEl("image", { x: X0, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => gray(R.x[r * S + c])), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const mx = Math.max(1e-12, ...R.A.map(Math.abs));
    svgEl("image", { x: X1, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => div(R.A[r * S + c] / mx)), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    [X0, X1].forEach(ox => { svgEl("rect", { x: ox, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: ox + 2 * P, y: Y0 + 2 * P, width: 2 * P, height: 8 * P, fill: "none", stroke: PAL[0], "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
      svgEl("rect", { x: ox + 7 * P, y: Y0 + 6 * P, width: 3 * P, height: 3 * P, fill: "none", stroke: PAL[1], "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg); });
    const NAMES = ["gradient", "gradient × input", "SmoothGrad", "integrated gradients"];
    txt(svg, { x: X0, y: 22, "font-size": 11, fill: mu }, "input (bar, blob)");
    txt(svg, { x: X1, y: 22, "font-size": 11, fill: mu }, NAMES[method]);
    /* share bars */
    const BX = 470, BW = 160, by = [70, 160];
    txt(svg, { x: BX, y: 22, "font-size": 11, fill: mu }, "share of total attribution");
    txt(svg, { x: BX, y: 36, "font-size": 11, fill: mu }, "vs share of f(x) − f(baseline)");
    const tot = Math.abs(R.sb) + Math.abs(R.so) || 1;
    [["bar", R.sb / tot, R.trueBar, PAL[0]], ["blob", R.so / tot, R.trueBlob, PAL[1]]].forEach(([lab, a, t, col], k) => {
      const y = by[k];
      txt(svg, { x: BX, y: y - 6, "font-size": 12, fill: col, "font-weight": 700 }, lab);
      svgEl("rect", { x: BX, y, width: BW, height: 16, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y, width: BW * Math.max(0, Math.min(1, a)), height: 16, fill: col, opacity: 0.85 }, svg);
      txt(svg, { x: BX + BW + 4, y: y + 12, "font-size": 11, fill: ink }, Math.round(100 * a) + "%");
      svgEl("rect", { x: BX, y: y + 22, width: BW, height: 10, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y: y + 22, width: BW * Math.max(0, Math.min(1, t)), height: 10, fill: mu, opacity: 0.6 }, svg);
      txt(svg, { x: BX + BW + 4, y: y + 31, "font-size": 10, fill: mu }, Math.round(100 * t) + "%");
    });
    txt(svg, { x: BX, y: 236, "font-size": 10, fill: mu }, "thick: method · thin gray: actual");
    const ig = method === 3;
    $("#igRes").innerHTML = resCells([
      ["f(x)", R.fx.toFixed(3), `bar unit slope ${(100 * R.slope).toFixed(R.slope < 0.1 ? 2 : 0)}% of its peak`],
      ["f(baseline)", R.fb.toFixed(3), base ? "blurred image" : "black image"],
      ["Sum of attributions", ig ? R.sum.toFixed(3) : "—", ig ? `completeness error ${Math.abs(R.sum - R.df).toFixed(4)}` : "completeness applies to IG only"],
      ["Share on bar", Math.round(100 * R.sb / tot) + "%", `actual share of the change: ${Math.round(100 * R.trueBar)}%`]
    ]);
    return R;
  }
  function init() {
    bgInit();
    segInit("igM", method, v => { method = v; render(); });
    segInit("igB", base, v => { base = v; render(); });
    ["#igS", "#igC"].forEach(s => $(s).addEventListener("input", render)); render();
  }
  return { init, render, compute, bgInit };
})();

/* ================= Grad-CAM vs occlusion ================= */
const Gc = (function () {
  const S = 32, F = S - 2, Pn = F / 2;
  const K = [
    { k: [1, -1, 1, -1, 1, -1, 1, -1, 1], b: -3.5 },                                            /* checker */
    { k: [-1, -1, -1, 2, 2, 2, -1, -1, -1], b: -3 },                                           /* horizontal stripe */
    { k: [1, 1, 1, 1, 1, 1, 1, 1, 1].map(v => v / 9), b: -0.42 }                                  /* brightness */
  ];
  const WT = [[1.0, -0.4, 0.3], [-0.4, 1.0, 0.3]];
  let cls = 0, meth = 0, rnd = 0, img, WR;
  const inA = (r, c) => r >= 3 && r <= 12 && c >= 3 && c <= 12, inB = (r, c) => r >= 18 && r <= 28 && c >= 17 && c <= 27;
  function build() {
    const r = mulberry32(17); img = new Float64Array(S * S);
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      let v = 0.3 + 0.15 * r();
      if (inA(i, j)) v = (i + j) % 2 ? 0.05 : 0.95;
      if (inB(i, j)) v = i % 3 === 0 ? 0.95 : 0.1;
      img[i * S + j] = v;
    }
    const g = gaussFrom(mulberry32(43)); WR = [[g(), g(), g()], [g(), g(), g()]];
  }
  function features(x) {
    return K.map(({ k, b }) => {
      const conv = new Float64Array(F * F);
      for (let i = 0; i < F; i++) for (let j = 0; j < F; j++) { let s = b; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) s += k[a * 3 + c] * x[(i + a) * S + j + c]; conv[i * F + j] = Math.max(0, s); }
      const A = new Float64Array(Pn * Pn);
      for (let u = 0; u < Pn; u++) for (let v = 0; v < Pn; v++) A[u * Pn + v] = (conv[2 * u * F + 2 * v] + conv[2 * u * F + 2 * v + 1] + conv[(2 * u + 1) * F + 2 * v] + conv[(2 * u + 1) * F + 2 * v + 1]) / 4;
      return A;
    });
  }
  const W = () => rnd ? WR : WT;
  function scores(x) { const A = features(x), g = A.map(a => a.reduce((s, v) => s + v, 0) / a.length); return W().map(w => w[0] * g[0] + w[1] * g[1] + w[2] * g[2]); }
  function gradcam(x, c) {
    const A = features(x), Z = Pn * Pn, w = W()[c], L = new Float64Array(Z);
    for (let p = 0; p < Z; p++) { let s = 0; for (let k = 0; k < 3; k++) s += (w[k] / Z) * A[k][p]; L[p] = Math.max(0, s); }
    /* upsample to image pixels: cell (u, v) covers image rows 2u+1..2u+2, cols 2v+1..2v+2 */
    const M = new Float64Array(S * S);
    for (let u = 0; u < Pn; u++) for (let v = 0; v < Pn; v++) for (let a = 1; a <= 2; a++) for (let b = 1; b <= 2; b++) M[(2 * u + a) * S + 2 * v + b] = L[u * Pn + v];
    return { M, passes: "1 forward + 1 backward" };
  }
  function occlusion(x, c, p) {
    const st = p / 2, base = scores(x)[c], M = new Float64Array(S * S), cnt = new Float64Array(S * S); let n = 0;
    for (let r0 = 0; r0 + p <= S; r0 += st) for (let c0 = 0; c0 + p <= S; c0 += st) {
      const xo = Float64Array.from(x); for (let i = r0; i < r0 + p; i++) for (let j = c0; j < c0 + p; j++) xo[i * S + j] = 0.5;
      const d = base - scores(xo)[c]; n++;
      for (let i = r0; i < r0 + p; i++) for (let j = c0; j < c0 + p; j++) { M[i * S + j] += d; cnt[i * S + j]++; }
    }
    for (let i = 0; i < S * S; i++) M[i] = cnt[i] ? M[i] / cnt[i] : 0;
    return { M, passes: (n + 1) + " forward" };
  }
  function compute(c, m, p, rz) {
    rnd = rz; const R = m ? occlusion(img, c, p) : gradcam(img, c);
    let pos = 0, inT = 0, inO = 0;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const v = Math.max(0, R.M[i * S + j]); pos += v; if (inA(i, j)) (c === 0 ? 0 : 1) === 0 ? inT += v : inO += v; if (inB(i, j)) c === 1 ? inT += v : inO += v; }
    return { M: R.M, passes: R.passes, sc: scores(img), target: pos ? inT / pos : 0, other: pos ? inO / pos : 0 };
  }
  function render() {
    const p = +$("#gcP").value; $("#gcPOut").textContent = p;
    const R = compute(cls, meth, p, rnd);
    const svg = $("#svgGc"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line");
    const P = 7, X0 = 14, X1 = 270, Y0 = 30;
    const gray = v => { const g = Math.round(255 * v); return [g, g, g, 255]; };
    svgEl("image", { x: X0, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => gray(img[r * S + c])), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const mx = Math.max(1e-12, ...R.M.map(v => Math.abs(v)));
    svgEl("image", { x: X1, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => { const t = R.M[r * S + c] / mx, g = 0.35 + 0.4 * img[r * S + c];
      if (t > 0) return [Math.round(255 * (g + (1 - g) * t)), Math.round(255 * g * (1 - 0.8 * t)), Math.round(255 * g * (1 - 0.8 * t)), 255];
      if (t < 0) return [Math.round(255 * g * (1 + 0.8 * t)), Math.round(255 * g * (1 + 0.5 * t)), Math.round(255 * (g + (1 - g) * -t)), 255];
      return gray(g); }), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    [X0, X1].forEach(ox => svgEl("rect", { x: ox, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg));
    txt(svg, { x: X0, y: 20, "font-size": 11, fill: mu }, "input");
    txt(svg, { x: X1, y: 20, "font-size": 11, fill: mu }, (meth ? "occlusion: score drop" : "Grad-CAM") + " for “" + (cls ? "Striped" : "Checkered") + "”");
    const BX = 505; const W0 = W();
    txt(svg, { x: BX, y: 44, "font-size": 11, fill: mu }, "class scores");
    R.sc.forEach((s, k) => { const y = 60 + 34 * k;
      txt(svg, { x: BX, y: y + 12, "font-size": 11, fill: k === cls ? PAL[k] : mu, "font-weight": k === cls ? 700 : 400 }, k ? "Striped" : "Checkered");
      txt(svg, { x: BX + 150, y: y + 12, "font-size": 11, fill: mu, "text-anchor": "end" }, s.toFixed(3)); });
    txt(svg, { x: BX, y: 150, "font-size": 11, fill: mu }, "classifier weights");
    W0.forEach((w, k) => txt(svg, { x: BX, y: 168 + 16 * k, "font-size": 10, fill: mu }, (k ? "S: " : "C: ") + w.map(v => v.toFixed(2)).join(", ")));
    txt(svg, { x: BX, y: 214, "font-size": 10, fill: mu }, "checker/stripe/bright");
    $("#gcRes").innerHTML = resCells([
      ["Positive mass on the class's patch", Math.round(100 * R.target) + "%", "share of the map's positive values"],
      ["On the other patch", Math.round(100 * R.other) + "%", "the rest falls on background"],
      ["Cost", R.passes, meth ? `patch ${p} px, stride ${p / 2}` : "feature maps 15 × 15, upsampled"],
      ["Weights", rnd ? "randomized" : "trained", rnd ? "a faithful map should change" : "hand-set to detect each pattern"]
    ]);
    return R;
  }
  function init() {
    build();
    segInit("gcC", cls, v => { cls = v; render(); });
    segInit("gcM", meth, v => { meth = v; render(); });
    segInit("gcR", rnd, v => { rnd = v; render(); });
    $("#gcP").addEventListener("input", render); render();
  }
  return { init, render, compute, build };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Gradient saliency", "|∂y_c/∂x|: local sensitivity, one backward pass. Noisy; zero for saturated features."],
  ["Gradient × input", "w_i x_i: exact contribution for linear models; still local otherwise."],
  ["SmoothGrad", "Average gradients over noisy copies (σ ≈ 10–20% of range). Cleaner maps, same saturation problem."],
  ["Integrated gradients", "(x − x′) ∫ ∇f(x′ + α(x − x′)) dα. Completeness: Σ IG = f(x) − f(x′). 20–300 steps."],
  ["IG axioms", "Sensitivity, implementation invariance, completeness, linearity, symmetry-preservation."],
  ["Baseline", "Black, blurred, noise, or expected over many: defines \"attribution relative to what\"."],
  ["CAM", "GAP + linear: map = Σ_k w_ck A^k. Weakly supervised localization."],
  ["Grad-CAM", "α_k = mean gradient of y_c over A^k; ReLU(Σ α_k A^k). Any CNN; coarse (7 × 7); class-discriminative."],
  ["Occlusion / RISE", "Mask and measure the score drop. Model-agnostic; many forward passes; OOD masked inputs."],
  ["LIME / SHAP", "Local linear surrogate on superpixels; Shapley values (efficiency, symmetry, dummy, additivity) by sampling."],
  ["Sanity checks", "Randomize weights or labels: maps must change. Guided backprop and guided Grad-CAM largely fail."],
  ["Faithfulness metrics", "Deletion (fast drop) and insertion (fast rise) curves; pointing game measures plausibility only."]
];

/* ================= questions ================= */
const QS = [
  { id: "sat", type: "single", diff: 1,
    stem: "<p>A unit's sigmoid is saturated because a feature is strongly present. What does the plain gradient saliency map show for that feature's pixels?</p>",
    options: [
      ["Very high attribution, since the feature drives the output", "The output depends on it, but the local slope is almost zero."],
      ["Almost zero attribution, because small changes no longer move the score", "Correct: gradients measure local sensitivity, not contribution."],
      ["Negative attribution", "The sign of the slope is still positive."],
      ["Undefined values", "The gradient exists."]
    ], correct: [1],
    explain: "This is the sensitivity failure that motivated integrated gradients." },
  { id: "compl", type: "numeric", diff: 1,
    stem: "<p>A model outputs 0.92 for an image and 0.10 for the black baseline. With integrated gradients computed exactly, what is the sum of all pixel attributions?</p>",
    answer: 0.82, tol: 0.005, unit: "",
    mistakes: { 0.92: "That is f(x); subtract f(baseline).", 1.02: "Subtract the baseline output, do not add it." },
    explain: "Completeness: Σ IG = f(x) − f(x′) = 0.92 − 0.10 = 0.82. A large mismatch means too few integration steps." },
  { id: "igcalc", type: "numeric", diff: 2,
    stem: "<p>For f(x) = x², input x = 3 and baseline x′ = 0, what is the integrated-gradients attribution of x?</p>",
    answer: 9, tol: 0.01, unit: "",
    mistakes: { 6: "That is the gradient at x = 3.", 18: "That is gradient × input.", 4.5: "Integrate 2αx over α from 0 to 1, times x: 3 · 3 = 9." },
    explain: "IG = (3 − 0) ∫₀¹ 2(3α) dα = 3 · 3 = 9 = f(3) − f(0), as completeness requires." },
  { id: "cam", type: "single", diff: 2,
    stem: "<p>For a network that ends in global average pooling followed by a linear classifier, how does Grad-CAM relate to CAM?</p>",
    options: [
      ["They are unrelated.", "Grad-CAM generalizes CAM."],
      ["Grad-CAM's weights are the classifier weights divided by the number of positions, so the map equals CAM up to a constant (and the ReLU)", "Correct."],
      ["Grad-CAM needs retraining; CAM does not.", "The reverse: CAM needs the GAP architecture, Grad-CAM works on any trained network."],
      ["CAM is higher resolution.", "Both live at feature-map resolution."]
    ], correct: [1],
    explain: "∂y_c/∂A^k_ij = w_ck / Z everywhere, so α_k = w_ck / Z." },
  { id: "res", type: "numeric", diff: 1,
    stem: "<p>Grad-CAM on the last convolutional block of a ResNet-50 with a 224 × 224 input. How many cells does the map have along each side before upsampling?</p>",
    answer: 7, tol: 0.1, unit: "",
    mistakes: { 14: "That is the stride-16 stage (conv4).", 28: "That is the stride-8 stage.", 56: "That is the first stage." },
    explain: "Total stride 32: 224 / 32 = 7. Each cell covers 32 × 32 pixels, so maps are coarse." },
  { id: "sanity", type: "single", diff: 2,
    stem: "<p>In \"Sanity Checks for Saliency Maps\", what does the model-parameter randomization test do, and what did it reveal?</p>",
    options: [
      ["Adds noise to the input; all methods failed.", "That is closer to SmoothGrad."],
      ["Re-initializes the network's weights (layer by layer from the top) and compares maps; some methods, such as guided backpropagation, produced nearly unchanged maps, so they reflect image structure more than the model", "Correct."],
      ["Shuffles pixels; gradients failed.", "No."],
      ["Retrains with a different seed; all methods passed.", "Not this test."]
    ], correct: [1],
    explain: "The companion data randomization test trains on permuted labels; a faithful map should then differ from the one for the real model." },
  { id: "base", type: "single", diff: 2,
    stem: "<p>Why can integrated gradients with a black baseline give misleading results on an image of a black object on a white background?</p>",
    options: [
      ["IG cannot handle color images.", "It can."],
      ["Attribution is proportional to (x − x′), so pixels equal to the baseline (the black object) get zero attribution regardless of their importance", "Correct: use a blurred, noise or averaged baseline as well."],
      ["The integral diverges.", "It does not."],
      ["Black baselines violate completeness.", "Completeness holds for any baseline."]
    ], correct: [1],
    explain: "The baseline defines the reference; features already 'at baseline' cannot be credited." },
  { id: "cost", type: "numeric", diff: 2,
    stem: "<p>Occlusion with a 32 × 32 patch and stride 16 on a 224 × 224 image (no padding). How many forward passes, including the unoccluded one?</p>",
    answer: 170, tol: 0.5, unit: "",
    mistakes: { 169: "Add the forward pass on the original image.", 196: "That is 14 × 14 positions; with a 32-pixel patch and stride 16, there are (224 − 32)/16 + 1 = 13 per side.", 50: "That counts non-overlapping patches with stride 32." },
    explain: "13 × 13 = 169 occluded images plus the original = 170, versus one forward and one backward pass for Grad-CAM." },
  { id: "shap", type: "multi", diff: 2,
    stem: "<p>Which properties uniquely characterize Shapley values? Select all that apply.</p>",
    options: [
      ["Efficiency: attributions sum to v(N) − v(∅)", "Correct."],
      ["Symmetry: interchangeable features get equal attribution", "Correct."],
      ["Dummy: a feature that never changes the value gets zero", "Correct."],
      ["Additivity across games (models)", "Correct."],
      ["Computable with one backward pass", "Exact computation is exponential; approximations need many evaluations."]
    ], correct: [0, 1, 2, 3],
    explain: "IG corresponds to the Aumann–Shapley value for continuous inputs." },
  { id: "deletion", type: "single", diff: 2,
    stem: "<p>In a deletion test, you remove pixels in order of decreasing attribution and track the class probability. Which result indicates the more faithful map?</p>",
    options: [
      ["The probability falls quickly (small area under the curve)", "Correct: the top-ranked pixels really drive the prediction."],
      ["The probability stays high until most pixels are removed", "That suggests the map ranks unimportant pixels first."],
      ["The probability rises", "Unexpected for deletion."],
      ["The curve matches the object mask", "That measures plausibility, not faithfulness."]
    ], correct: [0],
    explain: "Deleted pixels create out-of-distribution images, so compare methods under the same deletion scheme (blur, gray, noise)." },
  { id: "attn", type: "single", diff: 3,
    stem: "<p>Why are raw attention weights from one layer of a ViT not a reliable explanation of its prediction?</p>",
    options: [
      ["Attention weights are always uniform.", "They are not."],
      ["Information mixes across tokens through many layers, residual paths and MLPs, and attention ignores value vector norms; methods like attention rollout or gradient-weighted relevance aggregate across layers", "Correct."],
      ["ViTs have no attention at the CLS token.", "They do."],
      ["Attention is computed after the classifier.", "No."]
    ], correct: [1],
    explain: "Attention shows where information is routed in one layer, not what determines the output." },
  { id: "use", type: "multi", diff: 2,
    stem: "<p>Which are good uses of attribution maps in a production CV team? Select all that apply.</p>",
    options: [
      ["Auditing many images per class for focus on backgrounds, text or borders (shortcut detection)", "Correct."],
      ["Debugging specific false positives together with data inspection", "Correct."],
      ["Proving to a regulator that the model is correct", "Maps do not prove correctness."],
      ["Getting rough localization from image-level labels to bootstrap annotation", "Correct: CAM-style weak localization."],
      ["Replacing evaluation on a held-out test set", "Never."]
    ], correct: [0, 1, 3],
    explain: "Explanations are diagnostic tools; validate them with faithfulness tests before relying on them." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This Grad-CAM implementation produces maps that highlight regions that argue <i>against</i> the class. What is wrong?</p><pre>acts = feats[-1]                 # B×K×H×W, requires grad\nscore = logits[:, c].sum()\ngrads = torch.autograd.grad(score, acts)[0]\nalpha = grads.mean(dim=(2, 3), keepdim=True)\ncam = (alpha * acts).sum(dim=1)\ncam = cam.abs()\ncam = cam / cam.amax(dim=(1, 2), keepdim=True)</pre>",
    options: [
      ["alpha should be the maximum gradient, not the mean.", "Grad-CAM uses the mean."],
      ["Taking abs() instead of ReLU keeps strongly negative regions (evidence against class c) as highlights; Grad-CAM applies ReLU to keep only positive influence", "Correct."],
      ["The gradient should be taken with respect to the input image.", "That is plain saliency."],
      ["Normalization by the maximum is wrong.", "Display normalization is fine."]
    ], correct: [1],
    explain: "Negative regions can be shown separately as 'counterfactual' explanations, but not mixed with positive ones." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Gradient saliency maps (Simonyan et al.)", "Guided backpropagation", "CAM", "Grad-CAM", "Sanity Checks for Saliency Maps"],
    start: [3, 0, 4, 1, 2],
    explain: "2013 → 2015 (arXiv 2014) → 2016 → 2017 → 2018." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare gradient saliency, integrated gradients, Grad-CAM and occlusion/SHAP-style perturbation methods. What question does each answer, what does each cost, and when would you use which?",
    model: `<ul>
<li><b>Gradient saliency:</b> local sensitivity of the score to each pixel; one backward pass; noisy, fails on saturated features; useful for quick looks, adversarial intuition.</li>
<li><b>Integrated gradients:</b> contribution relative to a baseline, satisfies completeness and sensitivity; 20–300 passes; baseline choice matters; good when you need additive pixel-level attributions.</li>
<li><b>Grad-CAM:</b> which spatial regions of the last feature maps support class c; one backward pass; class-discriminative but coarse; default for CNN debugging and weak localization.</li>
<li><b>Occlusion / RISE / SHAP:</b> effect of removing parts; model-agnostic, intuitive; hundreds to thousands of forward passes; masked inputs are out of distribution; SHAP has game-theoretic guarantees under its value function.</li>
<li><b>Choice:</b> start with Grad-CAM for class-level debugging; IG when attributions must sum to the output; perturbation when the model is a black box or for non-differentiable pipelines; validate any method with randomization and deletion tests.</li>
</ul>`,
    must: ["Question each answers", "Cost", "Main weakness of each"],
    nice: ["Faithfulness tests", "Baseline dependence"],
    senior: ["Aggregate analysis over datasets", "Cost of online explanations"],
    flags: ["Treats heatmaps as ground truth", "Claims attention weights are explanations"],
    follow: ["How would you evaluate an explanation method?", "What baseline would you choose for X-rays?", "How do you explain detectors rather than classifiers?"] },
  { id: "ig", code: "M", label: "Derivation", diff: 2,
    prompt: "Define integrated gradients, prove completeness, and show with an example why plain gradients violate the sensitivity axiom. How do you implement IG efficiently and check it?",
    model: `<p>IG_i = (x_i − x′_i) ∫₀¹ ∂f(x′ + α(x − x′))/∂x_i dα.</p>
<ul>
<li><b>Completeness:</b> let γ(α) = x′ + α(x − x′); d f(γ(α))/dα = ∇f(γ)ᵀ(x − x′). Integrating from 0 to 1 gives f(x) − f(x′) = Σ_i IG_i.</li>
<li><b>Sensitivity failure of gradients:</b> f(x) = 1 − ReLU(1 − x). At x = 2, f = 1, baseline x′ = 0 gives f = 0, but ∂f/∂x = 0 at x = 2: gradient attribution 0 despite the change. IG: integral of the gradient (1 on [0, 1], 0 after) times 2 → 2 × 0.5 = 1 = f(x) − f(x′).</li>
<li><b>Implementation:</b> Riemann or Gauss–Legendre sum with m steps; batch the m interpolated inputs; m = 20–300; verify |Σ IG − (f(x) − f(x′))| is small, increase m otherwise; average over several baselines (expected gradients) or noise (SmoothGrad on IG).</li>
</ul>`,
    must: ["Definition", "Completeness proof", "Sensitivity counterexample"],
    nice: ["Implementation and step choice", "Baseline discussion"],
    senior: ["Implementation invariance", "Relationship to Shapley values"],
    flags: ["Confuses IG with gradient × input", "Wrong path"],
    follow: ["What if the path crosses a region where the model is undefined or OOD?", "Why straight-line paths?", "How does IG relate to Aumann–Shapley?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A skin-lesion classifier reaches 93% accuracy. Grad-CAM maps on several malignant cases highlight the image corners. What do you do?",
    model: `<ul>
<li><b>Hypothesis:</b> a shortcut such as rulers, color calibration stickers, ink markings or dermoscope borders correlated with malignancy (common in dermatology datasets).</li>
<li><b>Verify faithfulness:</b> run occlusion or deletion on the corners; crop or inpaint corners and measure the change in predictions; check maps after randomization to ensure the method is faithful.</li>
<li><b>Quantify:</b> annotate presence of the artifact on a sample; compute accuracy in groups with/without it; check correlation of the artifact with labels in training data.</li>
<li><b>Fix:</b> remove or balance the artifact (cropping, inpainting, collecting data), augment to break the correlation, group-robust training, evaluate worst-group accuracy; add a test set without the artifact.</li>
<li><b>Process:</b> involve clinicians in reviewing maps; add the artifact check to the data pipeline.</li>
</ul>`,
    must: ["Shortcut hypothesis", "Faithfulness verification by intervention", "Group-wise evaluation", "Fix in data/training"],
    nice: ["Known dermatology artifacts", "Worst-group metrics"],
    senior: ["Pipeline checks", "Clinical involvement"],
    flags: ["Trusts the heatmap without intervention", "Only retrains longer"],
    follow: ["How would you find other artifacts automatically?", "What test set would convince you?", "How does this relate to lesson 9.3?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design an explainability feature for a radiology triage product: radiologists should see why a scan was flagged. What would you build, and how would you validate it?",
    model: `<ul>
<li><b>Requirements:</b> users (radiologists), the decision they make (prioritization), latency budget, regulatory documentation, risk of automation bias.</li>
<li><b>Method:</b> Grad-CAM or detection/segmentation outputs (often better: a localization head trained with boxes or masks gives inherently interpretable outputs); IG for pixel detail if needed; show confidence and calibrated scores.</li>
<li><b>Validation:</b> faithfulness (deletion/insertion, randomization tests), localization against radiologist annotations (pointing game, IoU), and user studies measuring whether explanations improve decisions or just increase trust.</li>
<li><b>Monitoring:</b> track explanation statistics over time (e.g., mass outside lungs) as a shift signal; review cases where maps highlight devices or text.</li>
<li><b>UX and safety:</b> clearly label as model attention, not diagnosis; allow toggling; document limitations; avoid displaying when confidence is low.</li>
</ul>`,
    must: ["User and decision focus", "Method choice with rationale", "Faithfulness and user validation"],
    nice: ["Localization heads as explanations", "Monitoring via explanations"],
    senior: ["Automation bias", "Regulatory documentation"],
    flags: ["Shows raw saliency without validation", "Ignores latency/cost"],
    follow: ["How do you measure whether explanations help?", "What if the map is right but the prediction wrong?", "How do you explain negatives?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l01",
  setup() {
    Ig.init(); Gc.init();
    Course.onTheme(() => { Ig.render(); Gc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
