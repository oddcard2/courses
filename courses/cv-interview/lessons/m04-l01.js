/* Lesson 4.1 · Regularization */
(function () {
"use strict";
const { $, css, svgEl } = Course.util;

function rng(seed) {
  let a = seed >>> 0, spare = null;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
  return { u, g };
}

/* ================= overfitting lab ================= */
const Lab = (function () {
  const H = 32, LR = 0.01, B1 = 0.9, B2 = 0.999, SIG = 0.3;
  const WDS = [0, 1e-5, 3e-5, 1e-4, 3e-4, 1e-3, 3e-3, 1e-2, 1e-1];
  const f = (x) => Math.sin(2.5 * x) + 0.3 * x;
  let dataSeed = 1, raf = 0, state = null;
  function makeData(n) {
    const r = rng(dataSeed * 977 + 13);
    const xs = [], ys = [];
    for (let i = 0; i < n; i++) { const x = -1.5 + 3 * r.u(); xs.push(x); ys.push(f(x) + SIG * r.g()); }
    const r2 = rng(4242), vx = [], vy = [];
    for (let i = 0; i < 200; i++) { const x = -1.5 + 3 * r2.u(); vx.push(x); vy.push(f(x) + SIG * r2.g()); }
    return { xs, ys, vx, vy };
  }
  function initNet() {
    const r = rng(7);
    const P = {
      W1: Float64Array.from({ length: H }, () => r.g() * Math.sqrt(2 / (1 + H)) * 3), b1: new Float64Array(H).map(() => r.g() * 0.5),
      W2: Float64Array.from({ length: H * H }, () => r.g() * Math.sqrt(2 / (H + H))), b2: new Float64Array(H),
      W3: Float64Array.from({ length: H }, () => r.g() * Math.sqrt(2 / (H + 1))), b3: new Float64Array(1)
    };
    const M = {}, V = {};
    for (const k in P) { M[k] = new Float64Array(P[k].length); V[k] = new Float64Array(P[k].length); }
    return { P, M, V, t: 0 };
  }
  function predict(P, x) {
    const h1 = new Float64Array(H), h2 = new Float64Array(H);
    for (let i = 0; i < H; i++) h1[i] = Math.tanh(P.W1[i] * x + P.b1[i]);
    for (let i = 0; i < H; i++) { let s = P.b2[i]; const o = i * H; for (let j = 0; j < H; j++) s += P.W2[o + j] * h1[j]; h2[i] = Math.tanh(s); }
    let y = P.b3[0]; for (let i = 0; i < H; i++) y += P.W3[i] * h2[i];
    return y;
  }
  const mse = (P, xs, ys) => { let s = 0; for (let i = 0; i < xs.length; i++) { const d = predict(P, xs[i]) - ys[i]; s += d * d; } return s / xs.length; };
  function step(S, D, wd, dp, mr) {
    const { P, M, V } = S, n = D.xs.length, pk = 1 - dp;
    const G = {}; for (const k in P) G[k] = new Float64Array(P[k].length);
    const a1 = new Float64Array(H), h1 = new Float64Array(H), a2 = new Float64Array(H), h2 = new Float64Array(H), m1 = new Float64Array(H), m2 = new Float64Array(H), dz2 = new Float64Array(H);
    for (let s = 0; s < n; s++) {
      const x = D.xs[s];
      for (let i = 0; i < H; i++) { a1[i] = Math.tanh(P.W1[i] * x + P.b1[i]); m1[i] = dp > 0 ? (mr.u() < pk ? 1 / pk : 0) : 1; h1[i] = a1[i] * m1[i]; }
      for (let i = 0; i < H; i++) { let z = P.b2[i]; const o = i * H; for (let j = 0; j < H; j++) z += P.W2[o + j] * h1[j]; a2[i] = Math.tanh(z); m2[i] = dp > 0 ? (mr.u() < pk ? 1 / pk : 0) : 1; h2[i] = a2[i] * m2[i]; }
      let y = P.b3[0]; for (let i = 0; i < H; i++) y += P.W3[i] * h2[i];
      const dy = 2 * (y - D.ys[s]) / n;
      G.b3[0] += dy;
      for (let i = 0; i < H; i++) { G.W3[i] += dy * h2[i]; dz2[i] = dy * P.W3[i] * m2[i] * (1 - a2[i] * a2[i]); G.b2[i] += dz2[i]; }
      for (let i = 0; i < H; i++) { const o = i * H, d = dz2[i]; if (d === 0) continue; for (let j = 0; j < H; j++) G.W2[o + j] += d * h1[j]; }
      for (let j = 0; j < H; j++) { let dh = 0; for (let i = 0; i < H; i++) dh += P.W2[i * H + j] * dz2[i]; const dz1 = dh * m1[j] * (1 - a1[j] * a1[j]); G.W1[j] += dz1 * x; G.b1[j] += dz1; }
    }
    S.t++;
    const c1 = 1 - Math.pow(B1, S.t), c2 = 1 - Math.pow(B2, S.t);
    for (const k in P) {
      const p = P[k], g = G[k], m = M[k], v = V[k], decay = k[0] === "W" ? wd : 0;
      for (let i = 0; i < p.length; i++) {
        m[i] = B1 * m[i] + (1 - B1) * g[i]; v[i] = B2 * v[i] + (1 - B2) * g[i] * g[i];
        p[i] -= LR * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8) + LR * decay * p[i];
      }
    }
  }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function run() {
    stop();
    const n = +$("#lbN").value, wd = WDS[+$("#lbWd").value], dp = +$("#lbDp").value, T = +$("#lbT").value;
    const D = makeData(n), S = initNet(), mr = rng(99);
    state = { D, S, T, hist: [], wd, dp };
    const chunk = Math.max(20, Math.round(60 * 16 / Math.max(8, n)));
    const tick = () => {
      for (let k = 0; k < chunk && S.t < T; k++) {
        step(S, D, wd, dp, mr);
        if (S.t % 20 === 0 || S.t === 1) state.hist.push([S.t, mse(S.P, D.xs, D.ys), mse(S.P, D.vx, D.vy)]);
      }
      render();
      if (S.t < T) raf = requestAnimationFrame(tick); else raf = 0;
    };
    raf = requestAnimationFrame(tick);
  }
  function render() {
    if (!state) return;
    const { D, S, T, hist } = state;
    // fit plot
    const svg = $("#svgFit"); svg.innerHTML = "";
    const x0 = 46, x1 = 664, y0 = 10, y1 = 236, X = x => x0 + (x + 1.6) / 3.2 * (x1 - x0), Y = y => y1 - (Math.max(-2.4, Math.min(2.4, y)) + 2.4) / 4.8 * (y1 - y0);
    [-2, -1, 0, 1, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = v; });
    let dT = "", dF = "";
    for (let i = 0; i <= 200; i++) { const x = -1.6 + 3.2 * i / 200; dT += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(f(x)).toFixed(1); dF += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(predict(S.P, x)).toFixed(1); }
    svgEl("path", { d: dT, fill: "none", stroke: css("--muted"), "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    svgEl("path", { d: dF, fill: "none", stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    D.xs.forEach((x, i) => svgEl("circle", { cx: X(x), cy: Y(D.ys[i]), r: 4, fill: css("--hot") }, svg));
    [["true function", css("--muted")], ["network fit", css("--accent")], ["training points", css("--hot")]].forEach(([l, c], k) => { svgEl("rect", { x: x0 + 10 + k * 150, y: y0 + 2, width: 14, height: 4, fill: c }, svg); const t = svgEl("text", { x: x0 + 30 + k * 150, y: y0 + 8 }, svg); t.textContent = l; });
    // loss plot
    const ls = $("#svgLoss"); ls.innerHTML = "";
    const lx0 = 46, lx1 = 664, ly0 = 10, ly1 = 140, lo = -2.3, hi = 0.7;
    const LX = t => lx0 + t / T * (lx1 - lx0), LY = v => { const l = Math.log10(Math.max(v, 1e-6)); return ly1 - (Math.max(lo, Math.min(hi, l)) - lo) / (hi - lo) * (ly1 - ly0); };
    [0.01, 0.1, 1].forEach(v => { svgEl("line", { x1: lx0, y1: LY(v), x2: lx1, y2: LY(v), stroke: css("--line"), "stroke-width": 0.5 }, ls); const t = svgEl("text", { x: lx0 - 6, y: LY(v) + 4, "text-anchor": "end" }, ls); t.textContent = v; });
    svgEl("line", { x1: lx0, y1: LY(SIG * SIG), x2: lx1, y2: LY(SIG * SIG), stroke: css("--good"), "stroke-width": 1, "stroke-dasharray": "2 3" }, ls);
    const nf = svgEl("text", { x: lx1, y: LY(SIG * SIG) - 4, "text-anchor": "end" }, ls); nf.textContent = "noise floor 0.09";
    const line = (k, col) => { let d = ""; hist.forEach((h, i) => { d += (i ? "L" : "M") + LX(h[0]).toFixed(1) + " " + LY(h[k]).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2 }, ls); };
    if (hist.length > 1) { line(1, css("--hot")); line(2, css("--accent")); }
    let best = null; hist.forEach(h => { if (!best || h[2] < best[2]) best = h; });
    if (best) svgEl("line", { x1: LX(best[0]), y1: ly0, x2: LX(best[0]), y2: ly1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "4 3" }, ls);
    const xt = svgEl("text", { x: lx1, y: ly1 + 15, "text-anchor": "end" }, ls); xt.textContent = `step (0–${T})`;
    [["training MSE", css("--hot")], ["validation MSE", css("--accent")]].forEach(([l, c], k) => { svgEl("rect", { x: lx0 + 10 + k * 150, y: ly1 + 18, width: 14, height: 4, fill: c }, ls); const t = svgEl("text", { x: lx0 + 30 + k * 150, y: ly1 + 24 }, ls); t.textContent = l; });
    const last = hist[hist.length - 1];
    let wn = 0; for (const k of ["W1", "W2", "W3"]) for (const v of S.P[k]) wn += v * v;
    if (last) $("#lbInfo").innerHTML = `step <b>${S.t}</b>/${T} · training MSE <b>${last[1].toFixed(3)}</b> · validation MSE <b>${last[2].toFixed(3)}</b> · best validation <b>${best[2].toFixed(3)}</b> at step ${best[0]} (early stopping) · gap ${(last[2] - last[1]).toFixed(3)} · weight norm ‖W‖ = ${Math.sqrt(wn).toFixed(1)}`;
  }
  function labels() {
    $("#lbNOut").textContent = $("#lbN").value; $("#lbDpOut").textContent = (+$("#lbDp").value).toFixed(1); $("#lbTOut").textContent = $("#lbT").value;
    const w = WDS[+$("#lbWd").value]; $("#lbWdOut").textContent = w === 0 ? "0" : w.toExponential(0);
  }
  function init() {
    ["lbN", "lbWd", "lbDp", "lbT"].forEach(id => { $("#" + id).addEventListener("input", labels); $("#" + id).addEventListener("change", run); });
    $("#lbRun").addEventListener("click", run);
    $("#lbSeed").addEventListener("click", () => { dataSeed++; run(); });
    Course.onCleanup(stop);
    labels(); run();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Diagnosing from curves", "Both losses high: underfit. Training falls, validation rises: overfit. Validation bad from the start: suspect leakage, shift or a split bug."],
  ["L2 = Gaussian prior", "Minimize L + (λ/2)‖w‖²: MAP with w ~ N(0, σ²I), λ ∝ 1/σ²."],
  ["Weight decay", "SGD: w ← (1 − ηλ)w − η∇L, identical to L2. Adam: not identical; use decoupled decay (AdamW)."],
  ["What L2 shrinks", "Eigen-components scaled by h_i/(h_i + λ): low-curvature directions (poorly determined by data) shrink most."],
  ["Early stopping ≈ L2", "After τ GD steps, flat directions have barely moved; like L2 with λ ≈ 1/(ητ)."],
  ["Dropout = adaptive ridge", "Linear regression with keep prob p: penalty (1 − p)/p · Σ_j (Σ_n x_nj²) w_j²."],
  ["Dropout practice", "Keep 0.5 hidden / 0.8 input in the original; today mostly in heads and transformer MLPs. After BN, not before."],
  ["Typical weight decay", "SGD on ResNets: 1e-4 to 5e-4. AdamW on ViTs/ConvNeXt: 0.05. Often excluded from BN γ, β and biases."],
  ["Random labels", "Zhang et al. 2017: CNNs reach zero training error on random labels. Capacity alone does not explain generalization."],
  ["Implicit regularization", "SGD noise, early simplicity bias, architecture priors. Small batches add noise; large batches may need explicit help."],
  ["Order of levers", "Data/augmentation and pretraining first; then weight decay, drop path, label smoothing, mixup; then architecture size."],
  ["WD with BatchNorm", "Scale-invariant weights: decay changes effective LR (∝ η/‖w‖²), not the function. Tune with the learning rate."]
];

/* ================= questions ================= */
const QS = [
  { id: "curve", type: "single", diff: 1,
    stem: "<p>Training loss keeps decreasing, while validation loss reaches a minimum at epoch 12 and rises afterwards. What is happening?</p>",
    options: [
      ["Underfitting", "The model fits the training data increasingly well."],
      ["Overfitting after epoch 12", "Correct. Stopping at the best validation checkpoint, more data or stronger regularization helps."],
      ["The learning rate is too low", "That would slow training loss too."],
      ["A data loading bug", "Possible in general, but this is the classic overfitting signature."]
    ], correct: [1],
    explain: "The gap between training and validation grows after the validation minimum." },
  { id: "gap0", type: "single", diff: 2,
    stem: "<p>From the very first epoch, validation accuracy is 20 points below training accuracy on a medical dataset. What should you check first?</p>",
    options: [
      ["Add dropout", "Premature: a gap from the first epoch suggests the validation data differs, not overfitting."],
      ["Whether the split is by patient, whether preprocessing matches, and whether the validation set comes from a different site or scanner", "Correct. Rule out leakage and shift before regularizing."],
      ["Train for more epochs", "Does not address the cause."],
      ["Lower the batch size", "Unrelated to an immediate gap."]
    ], correct: [1],
    explain: "Overfitting develops during training; an immediate gap points to a data problem." },
  { id: "decay", type: "numeric", diff: 2,
    stem: "<p>SGD with learning rate 0.1 and weight decay 10⁻⁴ multiplies each weight by (1 − ηλ) per step. If the gradient were zero, what fraction of a weight would remain after 10,000 steps? Three decimals.</p>",
    answer: 0.905, tol: 0.002, unit: "",
    mistakes: { 0.999: "Compound over 10,000 steps: (1 − 10⁻⁵)¹⁰⁰⁰⁰.", 0.368: "That would be ηλ·steps = 1. Here ηλ·steps = 0.1." },
    explain: "(1 − 10⁻⁵)¹⁰⁰⁰⁰ ≈ e^(−0.1) ≈ 0.905." },
  { id: "prior", type: "single", diff: 1,
    stem: "<p>From a Bayesian point of view, what does L2 regularization correspond to?</p>",
    options: [
      ["A uniform prior on the weights", "That adds no penalty."],
      ["MAP estimation with a zero-mean Gaussian prior on the weights", "Correct. λ is inversely proportional to the prior variance."],
      ["A Laplace prior", "That gives L1 regularization."],
      ["Maximum likelihood with noisier labels", "No."]
    ], correct: [1],
    explain: "−log of a Gaussian density is (1/2σ²)‖w‖² + const." },
  { id: "adamwd", type: "single", diff: 2,
    stem: "<p>Why is adding λ‖w‖²/2 to the loss not the same as weight decay when training with Adam?</p>",
    options: [
      ["Adam ignores the loss's regularization terms.", "It does not ignore them."],
      ["The L2 gradient λw is divided by Adam's per-parameter scale √v̂, so parameters with large gradient histories are decayed much less than intended.", "Correct. AdamW decouples the decay from the adaptive step."],
      ["Adam has no learning rate.", "It does."],
      ["They are the same for Adam too.", "Only for plain SGD."]
    ], correct: [1],
    explain: "Loshchilov & Hutter showed decoupled decay improves Adam's generalization (lesson 4.2)." },
  { id: "shrink", type: "numeric", diff: 2,
    stem: "<p>In the quadratic approximation, a direction with Hessian eigenvalue h = 0.02 is scaled by h/(h + λ) under L2 regularization with λ = 0.06. What is the scaling factor?</p>",
    answer: 0.25, tol: 0.001, unit: "",
    mistakes: { 0.75: "That is λ/(h + λ), the part removed.", 0.333: "h/λ is not the formula; use h/(h + λ)." },
    explain: "0.02 / 0.08 = 0.25: this poorly determined direction is shrunk by 75%." },
  { id: "drp", type: "numeric", diff: 2,
    stem: "<p>Dropout with keep probability p = 0.8 on the inputs of a linear regression is equivalent to a ridge penalty with factor (1 − p)/p on Σ x²w². What is that factor?</p>",
    answer: 0.25, tol: 0.001, unit: "",
    mistakes: { 0.2: "That is 1 − p. Divide by p: 0.2/0.8.", 4: "Inverted: (1 − p)/p, not p/(1 − p)." },
    explain: "0.2 / 0.8 = 0.25. At p = 0.5 the factor is 1." },
  { id: "es", type: "numeric", diff: 2,
    stem: "<p>Gradient descent runs τ = 1000 steps with learning rate η = 0.01 and is then stopped. Roughly what L2 strength λ does this resemble (λ ≈ 1/(ητ))?</p>",
    answer: 0.1, tol: 0.001, unit: "",
    mistakes: { 10: "Invert: 1/(η·τ) = 1/10.", 0.01: "η·τ = 10, so λ ≈ 0.1." },
    explain: "1/(0.01 · 1000) = 0.1. Training longer means weaker effective regularization." },
  { id: "zhang", type: "single", diff: 2,
    stem: "<p>What did Zhang et al. (2017) show by training CNNs on CIFAR-10 with randomly shuffled labels?</p>",
    options: [
      ["The networks could not fit random labels.", "They fit them perfectly, given enough training."],
      ["The networks reached zero training error, so their capacity can memorize anything; capacity alone cannot explain why they generalize on real labels.", "Correct."],
      ["Random labels act as a strong regularizer.", "Not the finding."],
      ["Dropout prevents fitting random labels.", "Explicit regularizers did not prevent it."]
    ], correct: [1],
    explain: "This motivated work on implicit regularization and new generalization theory." },
  { id: "excl", type: "multi", diff: 2,
    stem: "<p>Modern training recipes commonly exclude which parameters from weight decay? Select all that apply.</p>",
    options: [
      ["BatchNorm (and LayerNorm) scale γ and shift β", "Correct."],
      ["Bias terms", "Correct."],
      ["Convolution weights", "These are decayed."],
      ["Weights of the final classifier", "Usually decayed."]
    ], correct: [0, 1],
    explain: "Decaying γ, β and biases gives little benefit and can hurt; 'no bias decay' is one of the Bag of Tricks (lesson 4.6)." },
  { id: "code", type: "code", diff: 1,
    stem: "<p>Validation accuracy of this model changes from run to run on the same validation set, and is lower than expected. Why?</p><pre>model = nn.Sequential(backbone, nn.Dropout(0.5), nn.Linear(512, 10))\n...\nwith torch.no_grad():\n    for x, y in val_loader:\n        acc += (model(x).argmax(1) == y).float().sum()</pre>",
    options: [
      ["torch.no_grad() disables dropout.", "It only disables gradient tracking."],
      ["The model is still in training mode: dropout is active (and BatchNorm uses batch statistics). Call model.eval() before validating.", "Correct."],
      ["argmax should be over dimension 0.", "Dimension 1 is the class dimension."],
      ["Dropout should be 0.1.", "The rate is not the problem."]
    ], correct: [1],
    explain: "Remember to switch back with model.train() afterwards." },
  { id: "bnd", type: "single", diff: 2,
    stem: "<p>Where should dropout go in a CNN with BatchNorm?</p>",
    options: [
      ["Before every BatchNorm layer", "This causes a train/test variance shift: BN's running variance is estimated with dropout active."],
      ["After the last BatchNorm, typically before the classifier", "Correct."],
      ["Only on the input image", "Uncommon in vision."],
      ["It does not matter", "Placement relative to BN matters."]
    ], correct: [1],
    explain: "Li et al. (2019) analyzed the 'variance shift' between dropout and BN." },
  { id: "small", type: "single", diff: 1,
    stem: "<p>You have 600 labeled chest X-rays. Which change is most likely to reduce overfitting the most?</p>",
    options: [
      ["Doubling weight decay", "Helps a little at best."],
      ["Starting from a pretrained backbone and using appropriate augmentation", "Correct. Pretraining and data variation are the strongest regularizers."],
      ["Training longer", "Usually increases overfitting."],
      ["A deeper network from scratch", "More capacity, more overfitting."]
    ], correct: [1],
    explain: "Explicit penalties are second-order levers compared with data and priors." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Ridge regression (L2 penalties)", "Weight decay and early stopping in neural networks", "Dropout JMLR paper", "Stochastic depth", "Zhang et al.: fitting random labels"],
    start: [2, 4, 0, 3, 1],
    explain: "1970 → late 1980s → 2014 → early 2016 → late 2016 / ICLR 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "overfit", code: "D", label: "Debug scenario", diff: 1,
    prompt: "Your image classifier reaches 99% training accuracy but 78% validation accuracy. Walk through how you diagnose and fix it.",
    model: `<p><b>1. Confirm it is overfitting.</b> Look at the curves: is the gap growing during training (overfitting) or present from the start (data issue)? Check for leakage and split problems (same object, patient or product in both splits; near-duplicates), preprocessing differences between train and validation, and label noise in the validation set.</p>
<p><b>2. Data levers (largest effect):</b></p>
<ul>
<li>More labeled data, or more diverse data where errors concentrate (error analysis by class and slice).</li>
<li>Augmentation suited to the domain: random resized crops, flips, color jitter; stronger policies (RandAugment, Mixup/CutMix) for larger models.</li>
<li>Pretrained backbone if training from scratch; self-supervised pretraining on in-domain unlabeled data.</li>
</ul>
<p><b>3. Model and training levers:</b></p>
<ul>
<li>Weight decay (tuned with the LR), label smoothing, drop path for deep residual nets, dropout in the head.</li>
<li>Early stopping / best checkpoint by validation metric.</li>
<li>Smaller model or freezing early layers when data is tiny.</li>
</ul>
<p><b>4. Evaluate properly:</b> tune on validation, report on a held-out test set, use several seeds or k-fold for small data. Expect the gap to shrink but not vanish; a few points of gap is normal for large models.</p>`,
    must: ["Checks the curves and rules out leakage/split issues", "Data-side fixes (augmentation, more data, pretraining)", "Explicit regularizers with tuning"],
    nice: ["Error analysis by slice", "Early stopping/checkpoint selection"],
    senior: ["Prioritizes levers by expected effect", "Proper evaluation protocol with seeds/folds"],
    flags: ["Only says 'add dropout'", "Tunes on the test set"],
    follow: ["How would you detect near-duplicate leakage?", "What if the gap remains with augmentation and pretraining?", "How does regularization strength change as data grows?"] },
  { id: "dropridge", code: "M", label: "Derivation", diff: 2,
    prompt: "Show that dropout on the inputs of a linear regression model is equivalent, in expectation, to a form of L2 regularization. What is different from plain ridge regression?",
    model: `<p>Model with inverted dropout: \\(\\hat y = \\sum_j \\tfrac{m_j}{p} x_j w_j\\), \\(m_j \\sim\\) Bernoulli(\\(p\\)), independent.</p>
<p>Mean: \\(\\mathbb{E}[\\hat y] = \\sum_j x_j w_j = x^\\top w\\). Variance: \\(\\operatorname{Var}(\\hat y) = \\sum_j \\tfrac{x_j^2 w_j^2}{p^2}\\operatorname{Var}(m_j) = \\sum_j \\tfrac{1-p}{p} x_j^2 w_j^2\\).</p>
<p>Expected loss for one example: \\(\\mathbb{E}[(y-\\hat y)^2] = (y - \\mathbb{E}\\hat y)^2 + \\operatorname{Var}(\\hat y) = (y - x^\\top w)^2 + \\tfrac{1-p}{p}\\sum_j x_j^2 w_j^2\\).</p>
<p>Over the dataset: least squares plus \\(\\tfrac{1-p}{p}\\sum_j \\big(\\sum_n x_{nj}^2\\big) w_j^2\\), i.e. ridge with a <b>per-feature</b> strength proportional to the feature's second moment. Equivalently, ridge on standardized features: \\(w^\\top \\operatorname{diag}(X^\\top X)\\, w\\).</p>
<p><b>Differences from plain ridge:</b> (1) the penalty is data-dependent and per-feature, so rescaling a feature does not change the regularized solution's predictions (unlike plain ridge); (2) training sees noisy versions, so with SGD it also adds gradient noise; (3) in deep networks, dropout on hidden units interacts across layers and is not exactly a quadratic penalty; it also has an ensemble interpretation and discourages co-adaptation.</p>`,
    must: ["Mean and variance of the dropout prediction", "Bias–variance decomposition giving the penalty", "Per-feature, data-dependent strength"],
    nice: ["(1−p)/p factor interpretation", "Scale-invariance remark"],
    senior: ["Discusses what changes in deep nets", "Connects to standardized ridge"],
    flags: ["Forgets the 1/p rescaling", "Claims it equals plain ridge exactly"],
    follow: ["What happens with dropout on hidden layers?", "How does this relate to Gaussian dropout?", "Why does dropout slow convergence?"] },
  { id: "why", code: "W", label: "Why / mechanism", diff: 3,
    prompt: "Deep networks can memorize random labels, yet generalize well on real data. How do you explain this, and what does it imply for how you regularize in practice?",
    model: `<p><b>The observation.</b> Zhang et al. (2017): CNNs fit CIFAR-10 with random labels (and even random pixels) to zero training error. So uniform capacity-based bounds (VC dimension, parameter counts) are vacuous for these models, yet on real labels the same networks generalize.</p>
<p><b>Partial explanations:</b></p>
<ul>
<li><b>Data structure:</b> real labels are consistent with simple, smooth functions of natural images; networks learn these first (fitting real labels is much faster than random ones).</li>
<li><b>Implicit bias of SGD:</b> gradient descent from small initialization prefers low-norm/simple solutions among the many that fit; SGD noise favors flatter minima, which tend to generalize better.</li>
<li><b>Architecture priors:</b> convolution, weight sharing and pooling restrict the function class to ones suited to images.</li>
<li><b>Overparameterization helps:</b> double descent: beyond the interpolation threshold, larger models often generalize better.</li>
<li><b>Norm/margin-based and PAC-Bayes bounds</b> that depend on weights and data rather than parameter count are more informative.</li>
</ul>
<p><b>Practical implications:</b> don't shrink models just to fight overfitting; prefer larger pretrained models with data augmentation and modest explicit regularization (weight decay, drop path, label smoothing) tuned on validation; watch training dynamics (learning rate, batch size) since they shape implicit regularization; and remember that memorization of noisy labels is possible, so label quality matters (early stopping and robust losses help there).</p>`,
    must: ["States the random-label result", "At least two mechanisms (data structure, SGD bias, architecture, overparameterization)", "Practical implication for regularization"],
    nice: ["Double descent", "Flat minima / SGD noise"],
    senior: ["Label noise memorization risk", "Norm/PAC-Bayes style bounds"],
    flags: ["Claims networks cannot overfit", "Uses parameter count as the explanation"],
    follow: ["What is double descent?", "How does batch size affect generalization?", "How would you train robustly with noisy labels?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare weight decay, dropout, data augmentation and early stopping: what each does, what it costs, and when you would rely on it.",
    model: `<ul>
<li><b>Weight decay / L2:</b> shrinks weights, a Gaussian prior; removes poorly determined directions (factor \\(h/(h+\\lambda)\\)). Nearly free. Always on in CNN training; tune with the learning rate; use decoupled decay with Adam; exclude norms and biases. In BN networks it mostly controls the effective learning rate.</li>
<li><b>Dropout:</b> random masking, ensemble of thinned networks, data-dependent L2. Slows convergence (≈ 2× in AlexNet), interacts badly with BN if placed before it. Use in classifier heads, transformer MLPs and small-data settings; rarely in modern conv bodies.</li>
<li><b>Data augmentation:</b> trains on transformed copies, encoding invariances (translation, scale, color); Mixup/CutMix also regularize label space. Costs data-loading compute, needs domain judgment (no flips for some medical images, no color jitter when color is the signal). Usually the most effective regularizer in vision; always use.</li>
<li><b>Early stopping:</b> stop at the best validation point; behaves like L2 with \\(\\lambda \\approx 1/(\\eta\\tau)\\). Free, but couples regularization to the schedule; with cosine/step schedules prefer training to the end and selecting the best checkpoint, or tune epochs.</li>
</ul>
<p><b>Combination in practice:</b> augmentation + weight decay always; drop path/label smoothing/mixup for large models and long schedules; dropout in heads; checkpoint selection by validation. Tune jointly, since they interact.</p>`,
    must: ["Mechanism of each of the four", "Costs/caveats", "When to use each"],
    nice: ["Early stopping ≈ L2", "Dropout–BN interaction"],
    senior: ["Weight decay as effective-LR control with BN", "Domain-specific augmentation constraints"],
    flags: ["Treats them as interchangeable", "Ignores augmentation"],
    follow: ["How would you tune weight decay and learning rate together?", "Why is dropout rare in modern CNN bodies?", "When can augmentation hurt?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l01",
  setup() {
    Lab.init();
    Course.onTheme(Lab.render);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
