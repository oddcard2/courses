/* Lesson 9.4 · Distribution shift and label noise */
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
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const sig = z => 1 / (1 + Math.exp(-z));
const pct = v => (Math.round(1000 * v) / 10).toFixed(1);
const npdf = (x, m) => Math.exp(-0.5 * (x - m) * (x - m)) / Math.sqrt(2 * Math.PI);
function Phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }

/* ================= label shift ================= */
const Ls = (function () {
  const N = 2000, TPR = Phi(1), FPR = 1 - Phi(1);
  let method = 0;
  function sample(pi) { const r = mulberry32(Math.round(pi * 1000) + 7), g = gaussFrom(r), X = [], Y = [];
    for (let i = 0; i < N; i++) { const y = r() < pi ? 1 : 0; X.push((y ? 1 : -1) + g()); Y.push(y); } return { X, Y }; }
  const adj = (p, pi) => { const a = p * pi / 0.5, b = (1 - p) * (1 - pi) / 0.5; return a / (a + b); };
  function em(X) { let pi = 0.5; for (let it = 0; it < 200; it++) { let s = 0; for (const x of X) s += adj(sig(2 * x), pi); const nw = s / X.length; if (Math.abs(nw - pi) < 1e-7) { pi = nw; break; } pi = nw; } return pi; }
  function bbse(X) { const q = X.filter(x => x > 0).length / X.length; return Math.min(0.999, Math.max(0.001, (q - FPR) / (TPR - FPR))); }
  function compute(pi, m) {
    const D = sample(pi), piEM = em(D.X), piBB = bbse(D.X), use = [0.5, piEM, piBB, pi][m];
    let c = 0, mp = 0; D.X.forEach((x, i) => { const p = adj(sig(2 * x), use); mp += p / N; if ((p > 0.5 ? 1 : 0) === D.Y[i]) c++; });
    let c0 = 0; D.X.forEach((x, i) => { if ((x > 0 ? 1 : 0) === D.Y[i]) c0++; });
    const thr = 0.5 * Math.log((1 - use) / use), frac = D.Y.reduce((s, v) => s + v, 0) / N;
    const bayesT = 0.5 * Math.log((1 - pi) / pi), bayes = pi * (1 - Phi(bayesT - 1)) + (1 - pi) * Phi(bayesT + 1);
    return { D, piEM, piBB, use, acc: c / N, acc0: c0 / N, meanP: mp, frac, thr, bayes };
  }
  function render() {
    const pi = +$("#lsP").value; $("#lsPOut").textContent = pi.toFixed(2);
    const R = compute(pi, method);
    const svg = $("#svgLs"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 40, X1 = 640, Y0 = 24, Y1 = 200, lo = -4, hi = 4;
    const sx = x => X0 + (X1 - X0) * (x - lo) / (hi - lo);
    const ymax = Math.max(pi, 1 - pi) * npdf(0, 0) * 1.1, sy = v => Y1 - (Y1 - Y0) * v / ymax;
    svgEl("line", { x1: X0, x2: X1, y1: Y1, y2: Y1, stroke: line }, svg);
    for (let x = -4; x <= 4; x++) txt(svg, { x: sx(x), y: Y1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, String(x));
    [[0, 1 - pi, -1], [1, pi, 1]].forEach(([k, w, m]) => { let d = `M${sx(lo)},${Y1}`; for (let i = 0; i <= 160; i++) { const x = lo + (hi - lo) * i / 160; d += `L${sx(x).toFixed(1)},${sy(w * npdf(x, m)).toFixed(1)}`; } d += `L${sx(hi)},${Y1}Z`;
      svgEl("path", { d, fill: PAL[k], opacity: 0.25, stroke: PAL[k], "stroke-width": 1.5 }, svg); });
    /* posterior curves on a 0..1 axis */
    const py = p => Y1 - (Y1 - Y0) * p;
    let d0 = "", d1 = ""; for (let i = 0; i <= 160; i++) { const x = lo + (hi - lo) * i / 160; d0 += (i ? "L" : "M") + sx(x).toFixed(1) + "," + py(sig(2 * x)).toFixed(1); d1 += (i ? "L" : "M") + sx(x).toFixed(1) + "," + py(adj(sig(2 * x), R.use)).toFixed(1); }
    svgEl("path", { d: d0, fill: "none", stroke: mu, "stroke-width": 1.4, "stroke-dasharray": "5 4" }, svg);
    if (method) svgEl("path", { d: d1, fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    svgEl("line", { x1: sx(0), x2: sx(0), y1: Y0, y2: Y1, stroke: mu, "stroke-dasharray": "2 3" }, svg);
    if (method && Math.abs(R.thr) < 4) svgEl("line", { x1: sx(R.thr), x2: sx(R.thr), y1: Y0, y2: Y1, stroke: PAL[3], "stroke-width": 2 }, svg);
    txt(svg, { x: X0, y: 14, "font-size": 11, fill: mu }, "class densities × priors (blue 0, orange 1) · dashed: trained P(y=1|x) · solid: corrected");
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "feature x");
    const NAMES = ["none (training prior 0.5)", "EM estimate", "BBSE estimate", "true prior (oracle)"];
    $("#lsRes").innerHTML = resCells([
      ["Prior used", R.use.toFixed(3), NAMES[method]],
      ["Estimates of the test prior", `EM ${R.piEM.toFixed(3)} · BBSE ${R.piBB.toFixed(3)}`, `true ${pi.toFixed(2)}, sample ${R.frac.toFixed(3)}`],
      ["Accuracy", pct(R.acc) + "%", `uncorrected ${pct(R.acc0)}% · Bayes ${pct(R.bayes)}%`],
      ["Mean predicted P(y = 1)", R.meanP.toFixed(3), `actual share ${R.frac.toFixed(3)}`]
    ]);
    return R;
  }
  function init() { segInit("lsM", method, v => { method = v; render(); }); $("#lsP").addEventListener("input", render); render(); }
  return { init, render, compute };
})();

/* ================= calibration under shift ================= */
const Ca = (function () {
  const K = 10, N = 1500, S = 4, MU = [2.2, 1.9, 1.6, 1.3, 1.0, 0.7], BINS = 15;
  let sev = 0, tmode = 0; const cache = {};
  function logits(mu, seed) { const r = mulberry32(seed), g = gaussFrom(r), Z = [], Y = [];
    for (let i = 0; i < N; i++) { const y = Math.floor(r() * K), z = new Float64Array(K); for (let k = 0; k < K; k++) z[k] = S * ((k === y ? mu : 0) + g()); Z.push(z); Y.push(y); } return { Z, Y }; }
  function probs(z, T) { let m = -Infinity; for (const v of z) m = Math.max(m, v / T); let s = 0; const p = Array.from(z, v => { const e = Math.exp(v / T - m); s += e; return e; }); return p.map(v => v / s); }
  function nll(D, T) { let s = 0; D.Z.forEach((z, i) => { s -= Math.log(Math.max(1e-12, probs(z, T)[D.Y[i]])); }); return s / D.Z.length; }
  function fitT(D) { let a = 0.3, b = 6; const gr = (Math.sqrt(5) - 1) / 2; let c = b - gr * (b - a), d = a + gr * (b - a);
    for (let i = 0; i < 24; i++) { if (nll(D, c) < nll(D, d)) b = d; else a = c; c = b - gr * (b - a); d = a + gr * (b - a); } return (a + b) / 2; }
  function stats(D, T) { const bc = new Array(BINS).fill(0), ba = new Array(BINS).fill(0), bn = new Array(BINS).fill(0); let acc = 0, conf = 0;
    D.Z.forEach((z, i) => { const p = probs(z, T); let k = 0; for (let j = 1; j < K; j++) if (p[j] > p[k]) k = j; const c = p[k], ok = k === D.Y[i] ? 1 : 0, b = Math.min(BINS - 1, Math.floor(c * BINS));
      bn[b]++; bc[b] += c; ba[b] += ok; acc += ok; conf += c; });
    let ece = 0; for (let b = 0; b < BINS; b++) if (bn[b]) ece += (bn[b] / D.Z.length) * Math.abs(ba[b] / bn[b] - bc[b] / bn[b]);
    return { acc: acc / D.Z.length, conf: conf / D.Z.length, ece, bn, bc, ba, nll: nll(D, T) }; }
  let val, Tval;
  function data(s) { if (!cache[s]) { const D = logits(MU[s], 100 + s); cache[s] = { D, Topt: fitT(D) }; } return cache[s]; }
  const scache = {};
  function compute(s, tm) { if (!val) { val = logits(MU[0], 99); Tval = fitT(val); }
    const key = s + "-" + tm; if (scache[key]) return scache[key];
    const { D, Topt } = data(s), T = [1, Tval, Topt][tm]; return (scache[key] = Object.assign(stats(D, T), { T, Tval, Topt })); }
  function render() {
    const R = compute(sev, tmode);
    const svg = $("#svgCa"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 50, X1 = 290, Y0 = 26, Y1 = 236, sx = v => X0 + (X1 - X0) * v, sy = v => Y1 - (Y1 - Y0) * v;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    svgEl("line", { x1: sx(0), y1: sy(0), x2: sx(1), y2: sy(1), stroke: mu, "stroke-dasharray": "4 3" }, svg);
    for (let b = 0; b < BINS; b++) { if (!R.bn[b]) continue; const a = R.ba[b] / R.bn[b], c = R.bc[b] / R.bn[b], x = sx(b / BINS), w = (X1 - X0) / BINS;
      svgEl("rect", { x: x + 1, y: sy(a), width: w - 2, height: Y1 - sy(a), fill: PAL[0], opacity: 0.75 }, svg);
      if (c > a) svgEl("rect", { x: x + 1, y: sy(c), width: w - 2, height: sy(a) - sy(c), fill: PAL[3], opacity: 0.35 }, svg); }
    [0, 0.5, 1].forEach(v => { txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, v.toFixed(1)); txt(svg, { x: sx(v), y: Y1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, v.toFixed(1)); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "confidence");
    txt(svg, { x: X0, y: 16, "font-size": 11, fill: mu }, "reliability (red: overconfidence)");
    /* ECE across severities for the three temperature choices */
    const CX0 = 370, CX1 = 650, CY0 = 26, CY1 = 236, emax = 0.5, cx = s => CX0 + (CX1 - CX0) * s / 5, cy = e => CY1 - (CY1 - CY0) * Math.min(e, emax) / emax;
    svgEl("rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CY1 - CY0, fill: "none", stroke: line }, svg);
    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(e => { svgEl("line", { x1: CX0, x2: CX1, y1: cy(e), y2: cy(e), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: CX0 - 5, y: cy(e) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, e.toFixed(1)); });
    for (let s = 0; s <= 5; s++) txt(svg, { x: cx(s), y: CY1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, s ? String(s) : "clean");
    txt(svg, { x: (CX0 + CX1) / 2, y: CY1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "shift severity");
    txt(svg, { x: CX0, y: 16, "font-size": 11, fill: mu }, "expected calibration error");
    const COLS = [PAL[3], PAL[0], PAL[2]], LAB = ["T = 1", "T from clean validation", "T refit on each shift"];
    [0, 1, 2].forEach(tm => { const pts = [0, 1, 2, 3, 4, 5].map(s => [cx(s), cy(compute(s, tm).ece)]);
      svgEl("path", { d: pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(""), fill: "none", stroke: COLS[tm], "stroke-width": tm === tmode ? 2.6 : 1.4, opacity: tm === tmode ? 1 : 0.6 }, svg);
      txt(svg, { x: CX0 + 8, y: CY0 + 16 + 15 * tm, "font-size": 10, fill: COLS[tm], "font-weight": tm === tmode ? 700 : 400 }, LAB[tm]); });
    svgEl("circle", { cx: cx(sev), cy: cy(R.ece), r: 5, fill: COLS[tmode] }, svg);
    $("#caRes").innerHTML = resCells([
      ["Accuracy", (100 * R.acc).toFixed(1) + "%", sev ? `severity ${sev}` : "clean test set"],
      ["Mean confidence", (100 * R.conf).toFixed(1) + "%", R.conf > R.acc + 0.01 ? "overconfident" : R.conf < R.acc - 0.01 ? "underconfident" : "matches accuracy"],
      ["ECE (15 bins)", R.ece.toFixed(3), `NLL ${R.nll.toFixed(3)}`],
      ["Temperature", R.T.toFixed(2), `clean-fitted ${R.Tval.toFixed(2)} · best for this shift ${R.Topt.toFixed(2)}`]
    ]);
    return R;
  }
  function init() { segInit("caS", sev, v => { sev = v; render(); }); segInit("caT", tmode, v => { tmode = v; render(); }); render(); }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Shift types", "Covariate p(x) changes; label/prior p(y) changes; concept p(y|x) changes; subpopulation/group shift; new classes (open set)."],
  ["Natural shift benchmarks", "ImageNet-v2 (11–14% drop), ImageNet-C (15 corruptions × 5 severities, mCE), ImageNet-R/-Sketch/-A, ObjectNet, WILDS."],
  ["Accuracy on the line", "OOD accuracy is roughly linear in ID accuracy (probit scale); effective robustness = gain above that line."],
  ["Label-shift correction", "p′(y|x) ∝ p(y|x)·π′(y)/π(y). Estimate π′ by EM (Saerens) or BBSE: π′ = C⁻¹ μ̂ from the confusion matrix."],
  ["Domain adaptation", "DANN (gradient reversal), feature alignment (MMD, CORAL), self-training with pseudo-labels on the target."],
  ["Test-time adaptation", "Re-estimate BN statistics on target batches; TENT: minimize prediction entropy over BN affine parameters."],
  ["Calibration", "ECE = Σ_b (n_b/n)|acc_b − conf_b|. Temperature scaling on validation NLL; degrades under shift; ensembles help."],
  ["OOD detection", "MSP baseline, ODIN (temperature + input perturbation), energy −T·log Σ e^{z/T}, Mahalanobis, outlier exposure. AUROC, FPR@95%TPR."],
  ["Label noise is common", "≥ 3.3% errors averaged over 10 test sets; ≥ 6% in ImageNet val (Northcutt et al. 2021)."],
  ["Memorization", "Networks fit random labels (Zhang et al. 2017) but learn clean patterns first; early stopping and small-loss selection exploit this."],
  ["Noise-robust training", "Forward correction with a transition matrix T; co-teaching (small-loss exchange); GCE/symmetric CE; DivideMix; label smoothing."],
  ["Confident learning", "Joint distribution of noisy vs true labels from out-of-sample predicted probabilities; flag and fix likely errors."]
];

/* ================= questions ================= */
const QS = [
  { id: "types", type: "single", diff: 1,
    stem: "<p>A defect classifier is deployed at a new factory where the cameras and lighting differ, but what counts as a defect is unchanged and the defect rate is the same. What kind of shift is this, mainly?</p>",
    options: [
      ["Label (prior) shift", "The defect rate is unchanged."],
      ["Covariate shift: p(x) changes while p(y | x) stays the same", "Correct."],
      ["Concept shift", "The definition of a defect is unchanged."],
      ["No shift", "The images look different."]
    ], correct: [1],
    explain: "Concept shift would be a change in the labeling rule, e.g. a stricter quality standard." },
  { id: "prior", type: "numeric", diff: 2,
    stem: "<p>A classifier trained with balanced classes outputs P(disease | x) = 0.6 for a patient. At the deployment hospital the disease prevalence is 10%. What is the prior-corrected probability? (three decimals)</p>",
    answer: 0.143, tol: 0.002, unit: "",
    mistakes: { 0.06: "That multiplies 0.6 by 0.1 without renormalizing.", 0.6: "That ignores the prior change.", 0.25: "Weight the negative class by 0.9/0.5 as well." },
    explain: "Odds become 0.6/0.4 × (0.1/0.9)/(0.5/0.5) = 1.5 × 0.111 = 0.1667; probability = 0.1667/1.1667 ≈ 0.143." },
  { id: "bbse", type: "numeric", diff: 2,
    stem: "<p>A binary classifier has TPR = 0.9 and FPR = 0.1 on validation data. On unlabeled target data it predicts positive for 26% of examples. Under label shift, what is the estimated positive rate on the target?</p>",
    answer: 0.2, tol: 0.002, unit: "",
    mistakes: { 0.26: "That is the predicted rate; it includes false positives.", 0.289: "Subtract the false-positive rate before dividing: (0.26 − 0.1)/(0.9 − 0.1)." },
    explain: "q = π·TPR + (1 − π)·FPR ⇒ π = (q − FPR)/(TPR − FPR) = 0.16/0.8 = 0.20 (black-box shift estimation for two classes)." },
  { id: "ece", type: "numeric", diff: 1,
    stem: "<p>Two confidence bins: 600 predictions with mean confidence 0.95 and accuracy 0.85; 400 predictions with mean confidence 0.65 and accuracy 0.60. What is the ECE?</p>",
    answer: 0.08, tol: 0.001, unit: "",
    mistakes: { 0.075: "That is the unweighted mean of the two gaps; weight by bin size.", 0.15: "Add gaps weighted by n_b/n, not raw." },
    explain: "0.6 × 0.10 + 0.4 × 0.05 = 0.06 + 0.02 = 0.08." },
  { id: "temp", type: "single", diff: 2,
    stem: "<p>Temperature scaling was fit on clean validation data. What usually happens to calibration on corrupted (shifted) test data?</p>",
    options: [
      ["It stays calibrated, since T is a property of the model", "T fits the validation distribution only."],
      ["Accuracy drops faster than confidence, so the model becomes overconfident again; ECE grows with shift severity (Ovadia et al., 2019)", "Correct."],
      ["It becomes underconfident", "The typical finding is overconfidence."],
      ["Accuracy improves", "No."]
    ], correct: [1],
    explain: "Ensembles and some Bayesian methods degrade more gracefully, but none is calibrated under arbitrary shift." },
  { id: "line", type: "single", diff: 2,
    stem: "<p>Across hundreds of ImageNet models, accuracy on ImageNet-v2 is close to a linear function of ImageNet accuracy (dropping 11–14 points). What does \"effective robustness\" measure?</p>",
    options: [
      ["The accuracy on ImageNet-v2", "That includes the ID trend."],
      ["How far a model's OOD accuracy lies above the trend line predicted from its in-distribution accuracy", "Correct."],
      ["Adversarial accuracy", "Different notion."],
      ["Accuracy on the hardest class", "No."]
    ], correct: [1],
    explain: "Most interventions move models along the line; training on much more diverse data (e.g. CLIP) moved models above it." },
  { id: "tta", type: "single", diff: 2,
    stem: "<p>What does TENT do at test time?</p>",
    options: [
      ["Retrains the whole network on labeled target data", "No labels are used."],
      ["Updates only batch-norm affine parameters (with batch statistics re-estimated on target batches) to minimize the entropy of the model's predictions", "Correct."],
      ["Fits a temperature on the target data", "That needs labels."],
      ["Ensembles several models", "No."]
    ], correct: [1],
    explain: "Simply re-estimating BN statistics on target data already helps under corruptions; entropy minimization adds more but can collapse under severe or non-stationary shift." },
  { id: "ood", type: "multi", diff: 2,
    stem: "<p>Which are common post-hoc OOD scores for a trained classifier? Select all that apply.</p>",
    options: [
      ["Maximum softmax probability", "Correct: the baseline (Hendrycks & Gimpel, 2017)."],
      ["Energy score −T·log Σ exp(z_k / T)", "Correct."],
      ["Mahalanobis distance to class-conditional Gaussians of features", "Correct."],
      ["Training loss of the sample", "Requires the label; not available at test time."],
      ["Max logit", "Correct: a strong baseline for large label spaces."]
    ], correct: [0, 1, 2, 4],
    explain: "Report AUROC and FPR at 95% TPR, and test with near-OOD data, which is much harder than far-OOD." },
  { id: "noise", type: "numeric", diff: 2,
    stem: "<p>A test set has 10% label errors. A model is truly correct on 90% of examples. On the mislabeled examples where the model is wrong, its prediction happens to match the wrong given label half of the time. Assuming the model's correctness is independent of which labels are wrong, what accuracy is measured against the given labels? (percent)</p>",
    answer: 81.5, tol: 0.1, unit: "%",
    mistakes: { 90: "That ignores label errors.", 81: "Add the wrong predictions that match a wrong label: 0.1 × 0.1 × 0.5 = 0.5%." },
    explain: "Correct and correctly labeled: 0.9 × 0.9 = 81%. Mislabeled examples where the model is wrong but matches the wrong label: 0.1 × 0.1 × 0.5 = 0.5%. Measured: 81.5%, versus 90% true accuracy." },
  { id: "memo", type: "single", diff: 2,
    stem: "<p>Why do methods such as co-teaching select small-loss examples for training under label noise?</p>",
    options: [
      ["Small-loss examples are rare.", "No."],
      ["Networks learn clean, consistent patterns before memorizing noisy labels, so early in training mislabeled examples tend to have larger loss; training on small-loss examples (selected by a peer network) filters many of them out", "Correct."],
      ["Small-loss examples have larger gradients.", "The opposite."],
      ["It reduces computation.", "Not the purpose."]
    ], correct: [1],
    explain: "Memorization of random labels is possible (Zhang et al., 2017) but happens later (Arpit et al., 2017)." },
  { id: "fwd", type: "single", diff: 3,
    stem: "<p>Forward loss correction with a noise transition matrix T, where T<sub>ij</sub> = P(noisy label j | true label i). What does it do?</p>",
    options: [
      ["Removes examples with noisy labels", "No."],
      ["Multiplies the model's clean-label probabilities by T to get predicted noisy-label probabilities, and applies cross-entropy against the noisy labels; the clean model is used at test time", "Correct."],
      ["Divides the loss by T", "Not the formulation."],
      ["Requires clean labels for all training data", "T can be estimated from anchor points or a small clean set."]
    ], correct: [1],
    explain: "loss = CE(Tᵀ p(·|x), ỹ). With a correct T, the minimizer recovers the clean posterior." },
  { id: "testerr", type: "single", diff: 2,
    stem: "<p>Northcutt et al. (2021) estimated label errors in widely used test sets. What was the practical consequence for benchmarks?</p>",
    options: [
      ["None: errors average out", "They do not average out between models."],
      ["Model rankings can change on corrected test sets; e.g. with modestly more noise, smaller models could outperform larger ones, since larger models fit the systematic errors present in both training and test labels", "Correct."],
      ["All models' accuracies increase equally", "Not equally."],
      ["Benchmarks became invalid", "Overstated."]
    ], correct: [1],
    explain: "They estimated at least 6% errors in the ImageNet validation set and 3.3% on average across 10 datasets." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This code fits a temperature for calibration, but the calibrated model performs badly in deployment. What is the main problem?</p><pre>logits, labels = predict(model, train_loader)\nT = torch.ones(1, requires_grad=True)\nopt = torch.optim.LBFGS([T], lr=0.01, max_iter=100)\ndef closure():\n    opt.zero_grad()\n    loss = F.cross_entropy(logits / T, labels)\n    loss.backward(); return loss\nopt.step(closure)</pre>",
    options: [
      ["LBFGS cannot optimize a scalar.", "It can."],
      ["The temperature is fit on the training set, where the network is overconfident because it memorized the labels; fit it on a held-out validation set representative of deployment", "Correct."],
      ["Temperature should multiply, not divide, the logits.", "Either convention works if consistent."],
      ["cross_entropy should be replaced by accuracy.", "NLL is the standard objective."]
    ], correct: [1],
    explain: "Training-set logits give T ≈ 1 or smaller; validation logits reveal the overconfidence." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Prior adjustment by EM (Saerens et al.)", "Domain-adversarial training (DANN)", "Temperature scaling (On calibration of modern neural networks)", "ImageNet-C corruptions benchmark", "WILDS benchmark"],
    start: [4, 2, 0, 3, 1],
    explain: "2002 → 2015 → 2017 → 2019 → 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "shift", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Describe the main types of distribution shift with a vision example of each, and say which tools address each type.",
    model: `<ul>
<li><b>Covariate shift</b> (p(x) changes, p(y|x) fixed): new camera, weather, corruptions. Tools: augmentation, diverse data, domain adaptation (DANN, feature alignment, self-training), test-time adaptation (BN re-estimation, TENT), importance weighting when supports overlap.</li>
<li><b>Label/prior shift</b> (p(y) changes, p(x|y) fixed): disease prevalence differs by hospital; seasonal species frequency. Tools: prior correction p′(y|x) ∝ p(y|x)π′/π with π′ estimated by EM or BBSE; recalibrate thresholds.</li>
<li><b>Concept shift</b> (p(y|x) changes): new labeling guideline, changed product definition. Tools: relabeling, monitoring with fresh labels, retraining; no unsupervised fix.</li>
<li><b>Subpopulation/group shift:</b> minority groups more frequent at test (lesson 9.3). Tools: worst-group evaluation, reweighting, Group DRO.</li>
<li><b>Open-set / new classes:</b> unseen objects. Tools: OOD detection, rejection, open-vocabulary models.</li>
<li><b>Monitoring:</b> input statistics, prediction distributions, confidence, and periodic labeled audits.</li>
</ul>`,
    must: ["Covariate, label, concept shift with examples", "Matching tools", "Monitoring"],
    nice: ["Group and open-set shift", "Test-time adaptation"],
    senior: ["What can be fixed without labels", "Detection vs adaptation"],
    flags: ["Treats all shifts the same", "Claims calibration solves shift"],
    follow: ["How do you detect label shift without labels?", "When does importance weighting fail?", "How would you monitor concept drift?"] },
  { id: "em", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the prior-correction formula for label shift and the EM algorithm of Saerens et al. for estimating the new priors from unlabeled data. Then derive the BBSE estimator.",
    model: `<ul>
<li><b>Correction:</b> p(x|y) fixed. p′(y|x) = p(x|y)π′(y)/p′(x) ∝ p(y|x) p(x) π′(y)/π(y) ∝ p(y|x)·π′(y)/π(y); normalize over y.</li>
<li><b>EM:</b> initialize π′⁽⁰⁾ = π. E-step: for each unlabeled x_i, compute p′⁽ᵏ⁾(y|x_i) ∝ p(y|x_i)π′⁽ᵏ⁾(y)/π(y). M-step: π′⁽ᵏ⁺¹⁾(y) = (1/n) Σ_i p′⁽ᵏ⁾(y|x_i). Iterate to convergence (maximizes the likelihood of the unlabeled data over priors). Requires calibrated p(y|x).</li>
<li><b>BBSE:</b> for any fixed classifier ŷ, under label shift P′(ŷ = i) = Σ_j P(ŷ = i | y = j) π′(j), i.e. μ̂ = C π′, where C is estimated on labeled source validation data. Solve π′ = C⁻¹μ̂ (clip and renormalize). Binary: π′ = (q − FPR)/(TPR − FPR). Works with uncalibrated classifiers if C is invertible.</li>
</ul>`,
    must: ["Correct Bayes-rule derivation", "EM steps", "BBSE linear system"],
    nice: ["Calibration requirement for EM", "Invertibility condition"],
    senior: ["Sample-size and variance considerations", "Combining with threshold choice"],
    flags: ["Forgets normalization", "Applies under covariate shift"],
    follow: ["What if p(x|y) also changes?", "How many target samples are needed?", "How does this interact with temperature scaling?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A content-moderation image classifier's precision dropped from 95% to 80% over three months, while its average confidence stayed the same. Investigate.",
    model: `<ul>
<li><b>Separate causes:</b> label/prior shift (more benign content of a type that resembles violations), covariate shift (new filters, formats, devices, memes), concept shift (policy changes), adversarial evasion, pipeline changes (resize, compression).</li>
<li><b>Data:</b> sample recent predictions for fresh labeling; slice by source, format, region, content type; compare embedding distributions (drift detectors, MMD) to training; check preprocessing logs.</li>
<li><b>Confidence unchanged:</b> confirms miscalibration under shift: confidence is not a reliable drift signal; monitor label-based metrics on audits.</li>
<li><b>Fix:</b> threshold adjustment or prior correction if label shift; retrain/fine-tune with new data for covariate/concept shift; update policy labels; add OOD/novelty detection to route to human review.</li>
<li><b>Process:</b> continuous labeling budget, dashboards per slice, alerting on embedding drift.</li>
</ul>`,
    must: ["Enumerate shift types", "Fresh labeled audit and slicing", "Fix by shift type"],
    nice: ["Embedding drift detection", "Pipeline checks"],
    senior: ["Monitoring design", "Confidence is not a drift signal"],
    flags: ["Retrains immediately without diagnosis", "Trusts confidence"],
    follow: ["Which drift detector would you use?", "How large an audit sample?", "How would you prioritize labeling?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a pipeline for training a large image classifier on 50 million web images with noisy labels, and for evaluating it reliably.",
    model: `<ul>
<li><b>Estimate noise:</b> audit a stratified sample with expert labels to estimate per-class noise rates and the confusion structure.</li>
<li><b>Clean at scale:</b> confident learning or cross-validated out-of-sample probabilities to flag likely errors; deduplicate; filter with a pretrained model or image–text similarity; relabel high-impact classes.</li>
<li><b>Robust training:</b> large pretrained backbone; label smoothing; noise-robust losses (GCE) or small-loss selection (co-teaching, DivideMix) for heavy noise; forward correction with an estimated T for structured noise; early stopping on a clean validation set.</li>
<li><b>Evaluation:</b> a carefully relabeled test set (multiple annotators, adjudication); report agreement, confidence intervals; check rankings on clean vs noisy test labels; per-class metrics.</li>
<li><b>Shift readiness:</b> calibration on held-out data, OOD scores, monitoring and periodic audits.</li>
</ul>`,
    must: ["Noise estimation via audits", "Cleaning or robust training methods", "Clean test set"],
    nice: ["Confident learning", "Pretrained backbones and label smoothing"],
    senior: ["Annotation process and adjudication", "Cost-aware relabeling"],
    flags: ["Ignores test-set noise", "Assumes noise is uniform"],
    follow: ["How do you choose which labels to fix first?", "How do you estimate T?", "When is noise symmetric vs class-dependent?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l04",
  setup() {
    Ls.init(); Ca.init();
    Course.onTheme(() => { Ls.render(); Ca.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
