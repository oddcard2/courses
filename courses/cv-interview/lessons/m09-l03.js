/* Lesson 9.3 · Shortcut learning and texture bias */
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
const div = t => { const a = Math.min(1, Math.abs(t)); return t >= 0 ? [255, Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.85)), 255] : [Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.6)), 255, 255]; };

/* ================= a watermark shortcut ================= */
const Wm = (function () {
  const S = 12, N = S * S, NTR = 1000, NTE = 2000;
  const hbar = i => { const r = Math.floor(i / S), c = i % S; return r >= 5 && r <= 6 && c >= 3 && c <= 8; };
  const vbar = i => { const r = Math.floor(i / S), c = i % S; return c >= 5 && c <= 6 && r >= 3 && r <= 8; };
  const corner = i => { const r = Math.floor(i / S), c = i % S; return r >= 10 && c >= 10; };
  let mode = 0; const cache = {};
  function make(n, seed, q, where) { /* where: 0 = watermark on class A with prob q; 1 = none; 2 = on class B with prob q */
    const r = mulberry32(seed), g = gaussFrom(r), X = [], Y = [];
    for (let k = 0; k < n; k++) { const y = k % 2, x = new Float64Array(N), wm = where !== 1 && (where === 0 ? y === 1 : y === 0) && r() < q;
      for (let i = 0; i < N; i++) { let v = 0.3 + 0.35 * g(); if (y === 1 ? hbar(i) : vbar(i)) v += 0.2; if (wm && corner(i)) v += 0.8; x[i] = v; }
      X.push(x); Y.push(y); }
    return { X, Y };
  }
  function train(D, maskCorner) {
    const w = new Float64Array(N); let b = 0; const n = D.X.length;
    for (let it = 0; it < 300; it++) { const gw = new Float64Array(N); let gb = 0;
      for (let k = 0; k < n; k++) { const x = D.X[k]; let z = b; for (let i = 0; i < N; i++) if (!(maskCorner && corner(i))) z += w[i] * x[i];
        const s = 1 / (1 + Math.exp(-z)) - D.Y[k]; gb += s / n; for (let i = 0; i < N; i++) if (!(maskCorner && corner(i))) gw[i] += s * x[i] / n; }
      for (let i = 0; i < N; i++) w[i] -= 0.5 * (gw[i] + 1e-3 * w[i]); b -= 0.5 * gb; }
    return { w, b };
  }
  const acc = (M, D) => { let c = 0; D.X.forEach((x, k) => { let z = M.b; for (let i = 0; i < N; i++) z += M.w[i] * x[i]; if ((z > 0 ? 1 : 0) === D.Y[k]) c++; }); return c / D.X.length; };
  function compute(q, m) {
    const key = q.toFixed(2) + "-" + m; if (cache[key]) return cache[key];
    const tr = make(NTR, 11, q, 0), M = train(tr, m === 1);
    const same = acc(M, make(NTE, 12, q, 0)), clean = acc(M, make(NTE, 13, q, 1)), swap = acc(M, make(NTE, 14, q, 2));
    let cm = 0, tm = 0; for (let i = 0; i < N; i++) { tm += Math.abs(M.w[i]); if (corner(i)) cm += Math.abs(M.w[i]); }
    const ex = make(2, 15, 1, 0);
    return (cache[key] = { M, same, clean, swap, cornerShare: cm / tm, ex: ex.X[1] });
  }
  function render() {
    const q = +$("#wmQ").value; $("#wmQOut").textContent = Math.round(100 * q) + "%";
    const R = compute(q, mode);
    const svg = $("#svgWm"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const P = 15, Y0 = 32;
    const gray = v => { const g = Math.round(255 * Math.max(0, Math.min(1, v))); return [g, g, g, 255]; };
    svgEl("image", { x: 14, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => gray(R.ex[r * S + c])), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const mx = Math.max(1e-9, ...Array.from(R.M.w, Math.abs));
    svgEl("image", { x: 230, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => div(R.M.w[r * S + c] / mx)), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    [14, 230].forEach(x => { svgEl("rect", { x, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg); svgEl("rect", { x: x + 10 * P, y: Y0 + 10 * P, width: 2 * P, height: 2 * P, fill: "none", stroke: PAL[3], "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg); });
    txt(svg, { x: 14, y: 22, "font-size": 11, fill: mu }, "class H image, watermarked");
    txt(svg, { x: 230, y: 22, "font-size": 11, fill: mu }, "weights (red: H, blue: V)");
    const BX = 455, BW = 150;
    txt(svg, { x: BX, y: 22, "font-size": 11, fill: mu }, "test accuracy");
    [["same as training", R.same], ["no watermarks", R.clean], ["watermark on V", R.swap]].forEach(([lab, a], k) => { const y = 42 + 46 * k;
      txt(svg, { x: BX, y: y + 2, "font-size": 11, fill: ink }, lab);
      svgEl("rect", { x: BX, y: y + 8, width: BW, height: 14, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y: y + 8, width: BW * a, height: 14, fill: k === 0 ? PAL[0] : k === 1 ? PAL[2] : PAL[3], opacity: 0.85 }, svg);
      txt(svg, { x: BX + BW + 5, y: y + 19, "font-size": 11, fill: ink }, (100 * a).toFixed(1) + "%"); });
    txt(svg, { x: BX, y: 196, "font-size": 10, fill: mu }, "dashed box: watermark corner");
    $("#wmRes").innerHTML = resCells([
      ["Weight mass on the corner", (100 * R.cornerShare).toFixed(0) + "%", "4 of 144 pixels (2.8%)"],
      ["Accuracy, same distribution", (100 * R.same).toFixed(1) + "%", "what a random test split reports"],
      ["Accuracy without watermarks", (100 * R.clean).toFixed(1) + "%", "shape only"],
      ["Watermark moved to class V", (100 * R.swap).toFixed(1) + "%", "the shortcut now misleads"]
    ]);
    return R;
  }
  function init() { segInit("wmT", mode, v => { mode = v; render(); }); $("#wmQ").addEventListener("change", render); $("#wmQ").addEventListener("input", () => { $("#wmQOut").textContent = Math.round(100 * +$("#wmQ").value) + "%"; }); render(); }
  return { init, render, compute };
})();

/* ================= spurious correlation and group robustness ================= */
const Sp = (function () {
  const MC = 1, SCO = 1, MS = 1, SS = 0.3, NTR = 2000, NTE = 8000;
  let method = 0; const cache = {};
  function data(n, p, seed) { const r = mulberry32(seed), g = gaussFrom(r), D = [];
    for (let i = 0; i < n; i++) { const y = r() < 0.5 ? 1 : -1, a = r() < p ? 1 : -1; D.push({ x: [y * MC + SCO * g(), a * y * MS + SS * g()], y, gi: (y > 0 ? 0 : 1) + (a > 0 ? 0 : 2) }); } return D; }
  function train(D, m) { const w = [0, 0]; let b = 0; const cnt = [0, 0, 0, 0]; D.forEach(d => cnt[d.gi]++); let q = [0.25, 0.25, 0.25, 0.25];
    for (let it = 0; it < 800; it++) { const gl = [0, 0, 0, 0], gw = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      D.forEach(d => { const z = w[0] * d.x[0] + w[1] * d.x[1] + b, mm = d.y * z, s = -d.y / (1 + Math.exp(mm)), c = cnt[d.gi];
        gl[d.gi] += Math.log1p(Math.exp(-mm)) / c; gw[d.gi][0] += s * d.x[0] / c; gw[d.gi][1] += s * d.x[1] / c; gw[d.gi][2] += s / c; });
      let wt; if (m === 0) wt = cnt.map(c => c / D.length); else if (m === 1) wt = cnt.map(c => c ? 0.25 : 0);
      else { q = q.map((v, k) => cnt[k] ? v * Math.exp(0.05 * gl[k]) : 0); const s = q.reduce((a, c) => a + c); q = q.map(v => v / s); wt = q; }
      const g0 = wt.reduce((s, v, k) => s + v * gw[k][0], 0) + 1e-3 * w[0], g1 = wt.reduce((s, v, k) => s + v * gw[k][1], 0) + 1e-3 * w[1], g2 = wt.reduce((s, v, k) => s + v * gw[k][2], 0);
      w[0] -= 0.5 * g0; w[1] -= 0.5 * g1; b -= 0.5 * g2; }
    return { w, b, q }; }
  function groupAcc(M, D) { const c = [0, 0, 0, 0], n = [0, 0, 0, 0]; D.forEach(d => { n[d.gi]++; if (Math.sign(M.w[0] * d.x[0] + M.w[1] * d.x[1] + M.b) === d.y) c[d.gi]++; }); return c.map((v, k) => n[k] ? v / n[k] : 0); }
  function compute(p, m) {
    const key = p.toFixed(3) + "-" + m; if (cache[key]) return cache[key];
    const tr = data(NTR, p, 1), te = data(NTE, 0.5, 2), M = train(tr, m), ga = groupAcc(M, te);
    const cnt = [0, 0, 0, 0]; tr.forEach(d => cnt[d.gi]++);
    const idAcc = p * (ga[0] + ga[1]) / 2 + (1 - p) * (ga[2] + ga[3]) / 2;
    return (cache[key] = { tr, M, ga, cnt, idAcc, avg: ga.reduce((s, v) => s + v) / 4, worst: Math.min(...ga) });
  }
  function render() {
    const p = +$("#spP").value; $("#spPOut").textContent = Math.round(100 * p) + "%";
    const R = compute(p, method);
    const svg = $("#svgSp"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 40, X1 = 330, Y0 = 26, Y1 = 236, lo = -3.5, hi = 3.5, ylo = -2.2, yhi = 2.2;
    const sx = v => X0 + (X1 - X0) * (v - lo) / (hi - lo), sy = v => Y1 - (Y1 - Y0) * (v - ylo) / (yhi - ylo);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "spClip" }, defs); svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0 }, cp);
    const g = svgEl("g", { "clip-path": "url(#spClip)" }, svg);
    R.tr.forEach((d, i) => { if (i % 4 && d.gi < 2) return; const col = d.y > 0 ? PAL[0] : PAL[1], x = sx(d.x[0]), y = sy(d.x[1]);
      if (d.gi >= 2) svgEl("path", { d: `M${x - 3.5},${y - 3.5}L${x + 3.5},${y + 3.5}M${x - 3.5},${y + 3.5}L${x + 3.5},${y - 3.5}`, stroke: col, "stroke-width": 2 }, g);
      else svgEl("circle", { cx: x, cy: y, r: 2.4, fill: col, opacity: 0.55 }, g); });
    const { w, b } = R.M; /* w0 x + w1 y + b = 0 */
    if (Math.abs(w[1]) > 1e-6) { const yA = -(w[0] * lo + b) / w[1], yB = -(w[0] * hi + b) / w[1]; svgEl("line", { x1: sx(lo), y1: sy(yA), x2: sx(hi), y2: sy(yB), stroke: ink, "stroke-width": 2 }, g); }
    else { const xv = -b / w[0]; svgEl("line", { x1: sx(xv), y1: Y0, x2: sx(xv), y2: Y1, stroke: ink, "stroke-width": 2 }, g); }
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, "core feature (shape): weak, noisy");
    const yl = txt(svg, { x: 14, y: (Y0 + Y1) / 2, "text-anchor": "middle", "font-size": 11, fill: mu, transform: `rotate(-90 14 ${(Y0 + Y1) / 2})` }, "spurious (background)");
    txt(svg, { x: X0, y: 16, "font-size": 11, fill: mu }, "training data (crosses: minority groups; ¼ of majority shown)");
    /* group table */
    const TX = 370, NAMES = ["water bird on water", "land bird on land", "water bird on land", "land bird on water"];
    const lab = ["water bird · water bg", "land bird · land bg", "water bird · land bg", "land bird · water bg"];
    txt(svg, { x: TX, y: 40, "font-size": 11, fill: mu }, "group");
    txt(svg, { x: TX + 175, y: 40, "font-size": 11, fill: mu, "text-anchor": "end" }, "train n");
    txt(svg, { x: TX + 240, y: 40, "font-size": 11, fill: mu, "text-anchor": "end" }, "test acc");
    const worstK = R.ga.indexOf(R.worst);
    lab.forEach((l, k) => { const y = 64 + 26 * k;
      txt(svg, { x: TX, y, "font-size": 11, fill: k >= 2 ? PAL[3] : ink }, l);
      txt(svg, { x: TX + 175, y, "font-size": 11, fill: ink, "text-anchor": "end" }, String(R.cnt[k]));
      txt(svg, { x: TX + 240, y, "font-size": 11, fill: k === worstK ? PAL[3] : ink, "font-weight": k === worstK ? 700 : 400, "text-anchor": "end" }, (100 * R.ga[k]).toFixed(1) + "%"); });
    txt(svg, { x: TX, y: 186, "font-size": 11, fill: mu }, `weights: core ${w[0].toFixed(2)}, spurious ${w[1].toFixed(2)}`);
    txt(svg, { x: TX, y: 206, "font-size": 10, fill: mu }, "blue: water bird, orange: land bird");
    $("#spRes").innerHTML = resCells([
      ["In-distribution accuracy", (100 * R.idAcc).toFixed(1) + "%", `test groups in training proportions (${Math.round(100 * p)}% aligned)`],
      ["Average group accuracy", (100 * R.avg).toFixed(1) + "%", "balanced test set"],
      ["Worst-group accuracy", (100 * R.worst).toFixed(1) + "%", NAMES[worstK]],
      ["Needs group labels?", method ? "yes, for training" : "no", method === 2 ? "Group DRO upweights the worst group online" : method === 1 ? "each group weighted equally" : "plain average loss"]
    ]);
    return R;
  }
  function init() { segInit("spM", method, v => { method = v; render(); }); $("#spP").addEventListener("input", render); render(); }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Shortcut learning", "Decision rules that work on the training distribution but not the intended task: the easiest predictive cue wins."],
  ["Texture bias", "Cue-conflict images: ImageNet ResNet-50 22% shape decisions, humans 96%. Stylized-ImageNet training: 81%."],
  ["Clever Hans", "Horse class from a copyright watermark; pneumonia from hospital tokens; skin cancer from rulers."],
  ["Spurious correlation", "Feature correlated with the label in training but not causally; breaks when the correlation changes."],
  ["Groups", "(label, attribute) cells. Report worst-group accuracy, not only the average."],
  ["Waterbirds", "Birds pasted on water/land backgrounds; 4,795 training images, 56 in the smallest group. ERM: 97.3% avg, 60.0% worst."],
  ["Reweighting", "Weight each group equally (or upsample minorities): needs group labels; with deep nets, needs strong regularization."],
  ["Group DRO", "min_θ max_g E_g[L]; online: q_g ∝ q_g e^{ηL_g}. Strong ℓ2 / early stopping needed for deep nets."],
  ["No group labels", "JTT: upweight training errors of an ERM model. DFR: retrain last layer on a small balanced set."],
  ["IRM", "Learn features whose optimal classifier is the same across environments; often no better than ERM in practice."],
  ["Detecting shortcuts", "Slice-based error analysis, attributions aggregated per class, counterfactual edits (swap backgrounds), stress tests."],
  ["Fixes in data", "Collect counterexamples, balance attributes, augment (background swap, crop), remove artifacts at the source."]
];

/* ================= questions ================= */
const QS = [
  { id: "shape", type: "numeric", diff: 1,
    stem: "<p>On 1,280 cue-conflict images (cat shape with elephant texture, etc.), a model's decision matched the shape class 320 times and the texture class 960 times; the remaining decisions matched neither. What is its shape bias, in percent?</p>",
    answer: 25, tol: 0.5, unit: "%",
    mistakes: { 33.3: "Divide by shape + texture decisions (1,280), not by texture decisions only.", 75: "That is the texture bias." },
    explain: "Shape bias = shape / (shape + texture) = 320 / 1,280 = 25%, close to ResNet-50's 22% in Geirhos et al.; humans are near 96%." },
  { id: "def", type: "single", diff: 1,
    stem: "<p>Which best describes shortcut learning?</p>",
    options: [
      ["Using fewer layers than needed", "Unrelated."],
      ["Learning a decision rule that performs well on the training (and i.i.d. test) distribution but relies on cues that do not hold under the intended deployment conditions", "Correct."],
      ["Training with a large learning rate", "Unrelated."],
      ["Overfitting to label noise", "Related but different: shortcuts generalize in-distribution."]
    ], correct: [1],
    explain: "Geirhos et al. (2020): shortcuts are revealed by out-of-distribution tests, not by i.i.d. test sets." },
  { id: "why", type: "single", diff: 2,
    stem: "<p>Why does standard training (ERM) tend to rely on a spurious background feature in Waterbirds-like data?</p>",
    options: [
      ["The background is causal.", "It is not."],
      ["The background is easier to learn and predicts the label on the large majority of training examples, so the average loss is minimized fastest by using it; the few minority examples barely affect the average", "Correct."],
      ["Because of the softmax temperature.", "Unrelated."],
      ["Because test sets are balanced.", "Test composition does not affect training."]
    ], correct: [1],
    explain: "The minority groups are a small fraction of the average loss; deep nets can even memorize them while keeping the shortcut." },
  { id: "worst", type: "numeric", diff: 1,
    stem: "<p>Group test accuracies are 99%, 98%, 62% and 70%. What is the worst-group accuracy, and what is the average accuracy on a balanced test set? Enter the worst-group accuracy in percent.</p>",
    answer: 62, tol: 0.1, unit: "%",
    mistakes: { 82.25: "That is the balanced average; the question asks for the worst group.", 99: "That is the best group." },
    explain: "Worst group 62%; balanced average 82.25%. In-distribution accuracy can still be above 95% when minorities are rare." },
  { id: "idacc", type: "numeric", diff: 2,
    stem: "<p>In training, 95% of examples are in majority groups (accuracy 99%) and 5% in minority groups (accuracy 40%). If the test split has the same proportions, what accuracy does it report?</p>",
    answer: 96.05, tol: 0.05, unit: "%",
    mistakes: { 69.5: "That is the balanced average; weight by the 95/5 proportions.", 40: "That is the minority-group accuracy." },
    explain: "0.95 × 99 + 0.05 × 40 = 96.05%: an i.i.d. test split hides the failure." },
  { id: "dro", type: "single", diff: 2,
    stem: "<p>What does Group DRO optimize, and what did Sagawa et al. find necessary for it to work with deep networks?</p>",
    options: [
      ["The average loss with dropout", "No."],
      ["The worst expected loss over predefined groups; with overparameterized networks that fit all training groups perfectly, it only helps with strong regularization (large ℓ2 penalty) or early stopping", "Correct."],
      ["The loss on the majority group only", "The opposite."],
      ["The loss on augmented images", "Not the method."]
    ], correct: [1],
    explain: "Once every training group is fit perfectly, all group losses are near zero and reweighting has nothing to act on." },
  { id: "nolabels", type: "multi", diff: 2,
    stem: "<p>Which methods improve worst-group accuracy without needing group labels for the whole training set? Select all that apply.</p>",
    options: [
      ["JTT: train ERM briefly, then upweight its misclassified training examples and retrain", "Correct."],
      ["DFR: retrain only the last layer on a small group-balanced validation set", "Correct: needs group labels only for that small set."],
      ["Group DRO", "Needs group labels for all training examples."],
      ["Training longer with plain ERM", "Usually makes the minority problem worse or no better."]
    ], correct: [0, 1],
    explain: "Group labels on a validation set are still needed to tune hyperparameters and to measure worst-group accuracy." },
  { id: "aug", type: "single", diff: 2,
    stem: "<p>Hermann et al. (2020) studied where ImageNet CNNs' texture bias comes from. Which factor most increased shape bias?</p>",
    options: [
      ["Using larger learning rates", "Not the main factor."],
      ["Data augmentation, especially naturalistic augmentations such as color distortion, noise and blur, rather than the architecture alone", "Correct."],
      ["Removing batch normalization", "Not the finding."],
      ["Training for fewer epochs", "Not the finding."]
    ], correct: [1],
    explain: "Training on Stylized-ImageNet also raises shape bias (ResNet-50 to 81%); ViTs and models trained on more data tend to be more shape-biased." },
  { id: "med", type: "single", diff: 2,
    stem: "<p>A chest X-ray model trained on data from two hospitals generalizes poorly to a third. Earlier studies of such models found which kind of shortcut?</p>",
    options: [
      ["The model memorized patient names.", "Not the finding."],
      ["The model could identify the source hospital or scanner (from markers, text and acquisition differences), and disease prevalence differed between hospitals, so hospital identity became a proxy for the label", "Correct (Zech et al., 2018; DeGrave et al., 2021)."],
      ["The model used lung texture correctly.", "Then it would generalize."],
      ["The labels were random.", "No."]
    ], correct: [1],
    explain: "Mitigations: multi-site training with balanced prevalence, removing burned-in text, external validation sites." },
  { id: "irm", type: "single", diff: 3,
    stem: "<p>Invariant Risk Minimization (IRM) requires training data from several environments. What does it try to learn?</p>",
    options: [
      ["A separate classifier per environment", "The opposite."],
      ["A representation on which the same classifier is simultaneously optimal for every environment, so features whose relation to the label changes across environments are discarded", "Correct."],
      ["The environment label", "No."],
      ["A model with minimal average loss over environments", "That is ERM on pooled data."]
    ], correct: [1],
    explain: "In practice IRM and many domain-generalization methods were not clearly better than well-tuned ERM (Gulrajani & Lopez-Paz, 2020)." },
  { id: "detect", type: "multi", diff: 2,
    stem: "<p>Which are effective ways to detect a suspected background shortcut in a deployed classifier? Select all that apply.</p>",
    options: [
      ["Counterfactual tests: paste objects onto swapped or neutral backgrounds and measure the accuracy change", "Correct."],
      ["Slice the evaluation set by background or site and compare accuracies", "Correct."],
      ["Aggregate Grad-CAM over many images per class and inspect where mass falls", "Correct, as a hypothesis generator."],
      ["Report a higher i.i.d. test accuracy", "Shortcuts do not show up there."],
      ["Check training loss convergence", "Unrelated."]
    ], correct: [0, 1, 2],
    explain: "Background-swap benchmarks (e.g. ImageNet-9 backgrounds) quantify reliance on backgrounds." },
  { id: "ldm", type: "numeric", diff: 3,
    stem: "<p>A linear classifier scores w<sub>c</sub>·x<sub>c</sub> + w<sub>s</sub>·x<sub>s</sub>. For the positive class in a minority group, x<sub>c</sub> ~ N(1, 1) and x<sub>s</sub> ~ N(−1, 0.3²) (the spurious feature points the wrong way). With w<sub>c</sub> = 1.8 and w<sub>s</sub> = 2.6, what fraction of these examples is classified correctly (score &gt; 0)? Give a percentage.</p>",
    answer: 34.2, tol: 1, unit: "%",
    mistakes: { 84.1: "That ignores the spurious term: Φ(1).", 65.8: "That is the error rate; the mean score is negative, so most are wrong." },
    explain: "Score mean = 1.8 − 2.6 = −0.8; std = √(1.8² + (2.6 × 0.3)²) = √3.848 ≈ 1.96. P(score > 0) = Φ(−0.8 / 1.96) = Φ(−0.41) ≈ 34%. The same classifier is right on about 99% of the majority group." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A team reports worst-group accuracy for a model trained with group reweighting. What is wrong with this evaluation?</p><pre>model = train(train_set, group_weights=inv_freq(train_set.groups))\nbest = None\nfor ckpt in checkpoints:\n    wga = worst_group_acc(ckpt, test_set)\n    if best is None or wga &gt; best[0]:\n        best = (wga, ckpt)\nprint(\"worst-group accuracy:\", best[0])</pre>",
    options: [
      ["Reweighting should use group frequencies, not inverse frequencies.", "Inverse frequency is correct for balancing."],
      ["The checkpoint is selected on the test set, so the reported worst-group accuracy is optimistically biased; select on a validation set (with group labels) and report test once", "Correct."],
      ["Worst-group accuracy should be averaged over groups.", "That would be average accuracy."],
      ["Checkpoints should not be compared.", "Model selection is fine on validation data."]
    ], correct: [1],
    explain: "Worst-group results are very sensitive to early stopping and hyperparameters, which makes test-set selection especially misleading." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Recognition in Terra Incognita (camera traps)", "ImageNet-trained CNNs are biased towards texture", "Group DRO (Waterbirds)", "Shortcut learning in deep neural networks (perspective)", "Last-layer retraining (DFR)"],
    start: [3, 0, 4, 2, 1],
    explain: "2018 → 2019 → 2019 (arXiv; ICLR 2020) → 2020 → 2022." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mech", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain shortcut learning with two real examples, why gradient-based training finds shortcuts, and why i.i.d. test sets do not reveal them.",
    model: `<ul>
<li><b>Examples:</b> ImageNet CNNs classifying by texture (cue-conflict: ResNet-50 22% shape vs humans 96%); Waterbirds background reliance; pneumonia models detecting hospital/scanner; skin-lesion models using rulers; horse class via copyright watermark (Clever Hans); camera-trap models failing at new locations.</li>
<li><b>Why found:</b> ERM minimizes average loss; the easiest feature that predicts most examples reduces loss fastest (simplicity bias); minority counterexamples are few and can be memorized; no objective term asks for the intended feature.</li>
<li><b>Why hidden:</b> the i.i.d. test split shares the same correlations, so accuracy is high; only distribution shifts that break the correlation (new sites, counterfactual edits, balanced groups) expose it.</li>
<li><b>Consequences:</b> evaluation must include stress tests and worst-group metrics; data design matters as much as architecture.</li>
</ul>`,
    must: ["Two concrete examples", "Why ERM prefers shortcuts", "Why i.i.d. evaluation misses them"],
    nice: ["Simplicity bias", "Memorization of minorities"],
    senior: ["Evaluation design", "Data-collection fixes"],
    flags: ["Calls it overfitting only", "Claims more epochs fix it"],
    follow: ["How would you find an unknown shortcut?", "Do ViTs have less texture bias?", "How do augmentations change shortcuts?"] },
  { id: "lin", code: "M", label: "Derivation", diff: 3,
    prompt: "With class-conditional Gaussian features x_c ~ N(yμ_c, σ_c²) and x_s ~ N(a·yμ_s, σ_s²), where a = +1 in majority groups and −1 in minority groups, derive the accuracy of a linear classifier w_c x_c + w_s x_s on each group, and explain why ERM puts large weight on x_s when σ_s is small and minorities are rare.",
    model: `<ul>
<li><b>Score for y = +1:</b> mean w_cμ_c + a·w_sμ_s, variance w_c²σ_c² + w_s²σ_s².</li>
<li><b>Group accuracy:</b> Φ((w_cμ_c + a·w_sμ_s)/√(w_c²σ_c² + w_s²σ_s²)); majority (a = +1) benefits from w_s, minority (a = −1) is hurt and falls below 50% once w_sμ_s > w_cμ_c.</li>
<li><b>ERM:</b> if minorities are rare, the pooled class-conditional mean of x_s is (2p − 1)yμ_s with small variance; the near-optimal (LDA-like) weight on x_s is proportional to its signal-to-noise (2p − 1)μ_s/σ_s², large when σ_s is small, so the spurious feature dominates.</li>
<li><b>Group-balanced objective:</b> with equal group weights, x_s carries zero net signal (its mean averages to 0 across a = ±1), so its optimal weight goes to about 0 and the core feature is used: worst-group accuracy rises to about Φ(μ_c/σ_c), at the cost of majority accuracy.</li>
</ul>`,
    must: ["Score distribution per group", "Accuracy formula", "Why ERM weights the spurious feature"],
    nice: ["Balanced objective analysis", "Trade-off between groups"],
    senior: ["Connection to deep nets (memorization)", "Group label requirement"],
    flags: ["Algebra errors in the variance", "Claims spurious weight is always zero"],
    follow: ["What happens with label noise in minorities?", "How does regularization interact?", "What does JTT approximate?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A wildlife camera-trap classifier is 95% accurate on held-out images but only 60% accurate at newly installed camera sites. Investigate and fix.",
    model: `<ul>
<li><b>Split check:</b> the held-out set likely shares camera locations with training, so the model can use background (location) as a shortcut; re-split by location.</li>
<li><b>Diagnose:</b> per-location accuracy; background-only images (empty frames) still predicting species; Grad-CAM aggregates on backgrounds; counterfactual crops of animals onto other backgrounds.</li>
<li><b>Fix:</b> location-held-out validation for model selection; more diverse locations; detect-then-classify pipeline (crop animals first, e.g. with a detector); background augmentation; group-robust or domain-generalization methods with location as group; test-time adaptation per site.</li>
<li><b>Process:</b> active learning at new sites, monitoring per-site metrics.</li>
</ul>`,
    must: ["Location leakage in the split", "Diagnostic slicing", "Data/pipeline fix"],
    nice: ["Detector crops", "Counterfactual tests"],
    senior: ["Evaluation protocol change", "Monitoring per site"],
    flags: ["Only adds augmentation", "Retrains on the same split"],
    follow: ["How would you select hyperparameters?", "What if the detector also has a shortcut?", "How much data from a new site is needed?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design an evaluation and mitigation process to find and prevent shortcuts before deploying a model that grades product defects across five factories.",
    model: `<ul>
<li><b>Metadata:</b> record factory, line, camera, lighting, product variant, date; define groups.</li>
<li><b>Splits:</b> hold out entire factories/lines/time periods; report per-group and worst-group metrics, not only average.</li>
<li><b>Stress tests:</b> counterfactual edits (swap backgrounds, change lighting, remove stamps/labels), synthetic defects on clean parts, checks on known nuisance artifacts (fixture marks, part IDs).</li>
<li><b>Analysis:</b> slice discovery on embeddings (cluster errors), aggregated attributions, label-defect correlation with metadata (e.g. one factory has most defects).</li>
<li><b>Mitigation:</b> balanced sampling across factories, augmentation for nuisance factors, group-robust training or last-layer retraining on balanced data, collect counterexamples; crop to region of interest.</li>
<li><b>Release gate and monitoring:</b> minimum worst-group performance; per-factory monitoring after deployment; feedback loop for new factories.</li>
</ul>`,
    must: ["Group metadata and held-out groups", "Worst-group metrics", "Stress tests and mitigations"],
    nice: ["Slice discovery", "Release gate"],
    senior: ["Prevalence differences across sites", "Ongoing monitoring"],
    flags: ["Random split only", "No metadata"],
    follow: ["How do you handle a factory with few defects?", "Which metric gates release?", "How do you detect a new shortcut after deployment?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l03",
  setup() {
    Wm.init(); Sp.init();
    Course.onTheme(() => { Wm.render(); Sp.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
