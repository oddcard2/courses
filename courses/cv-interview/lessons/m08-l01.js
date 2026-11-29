/* Lesson 8.1 · Siamese networks and the contrastive loss */
(function () {
"use strict";
const { $, css, svgEl } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];

/* ================= contrastive training toy ================= */
const Ce = (function () {
  const N = 32, LR = 1;
  let P0 = [], Y = [], pairs = [];
  function setup() {
    const r = mulberry32(5);
    for (let c = 0; c < 4; c++) for (let i = 0; i < 8; i++) { P0.push([r() * 3 - 1.5, r() * 3 - 1.5]); Y.push(c); }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) pairs.push([i, j, Y[i] === Y[j]]);
  }
  function train(T, m, useNeg) {
    const P = P0.map(p => p.slice()), np = pairs.filter(p => p[2]).length, nn = pairs.length - np, hist = [];
    const lossOf = () => { let L = 0; for (const [i, j, s] of pairs) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (s) L += 0.5 * d * d / np; else if (d < m) L += 0.5 * (m - d) ** 2 / nn; } return L; };
    hist.push(lossOf());
    for (let t = 0; t < T; t++) {
      const G = P.map(() => [0, 0]);
      for (const [i, j, s] of pairs) {
        const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = Math.hypot(dx, dy) + 1e-9; let g;
        if (s) g = d / np; else { if (!useNeg || d >= m) continue; g = -(m - d) / nn; }
        G[i][0] += g * dx / d; G[i][1] += g * dy / d; G[j][0] -= g * dx / d; G[j][1] -= g * dy / d;
      }
      for (let i = 0; i < N; i++) { P[i][0] -= LR * G[i][0]; P[i][1] -= LR * G[i][1]; }
      hist.push(lossOf());
    }
    return { P, hist };
  }
  function render() {
    const T = +$("#ceT").value, m = +$("#ceM").value, useNeg = $("#ceN").checked;
    $("#ceTOut").textContent = T; $("#ceMOut").textContent = m.toFixed(1);
    const { P, hist } = train(T, m, useNeg), svg = $("#svgCe"); svg.innerHTML = "";
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), m * 2.2, 0.5) * 1.15;
    const S = 260 / span, X = x => 140 + (x - cx) * S, Yp = y => 145 + (y - cy) * S;
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "ceClip" }, defs); svgEl("rect", { x: 10, y: 15, width: 260, height: 260 }, cp);
    svgEl("rect", { x: 10, y: 15, width: 260, height: 260, fill: css("--sunk") }, svg);
    svgEl("circle", { cx: X(P[0][0]), cy: Yp(P[0][1]), r: m * S, fill: "none", stroke: css("--muted"), "stroke-dasharray": "4 3", "clip-path": "url(#ceClip)" }, svg);
    P.forEach((p, i) => svgEl("circle", { cx: X(p[0]), cy: Yp(p[1]), r: 5, fill: PAL[Y[i]], "fill-opacity": 0.85, stroke: css("--surface") }, svg));
    txt(svg, { x: 10, y: 10 }, `scale: margin circle radius m = ${m.toFixed(1)}`).style.fontSize = "10px";
    /* loss curve */
    const LX = 320, LW = 340, LY = 30, LH = 220, mx = Math.max(...hist, 1e-6), steps = Math.max(1, hist.length - 1);
    svgEl("rect", { x: LX, y: LY, width: LW, height: LH, fill: "none", stroke: css("--line") }, svg);
    let d = ""; hist.forEach((v, t) => { d += (t ? "L" : "M") + (LX + t / Math.max(400, steps) * LW).toFixed(1) + "," + (LY + LH - v / mx * LH).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    txt(svg, { x: LX, y: LY - 8 }, "loss over steps (0–400)");
    txt(svg, { x: LX + LW, y: LY + LH + 16, "text-anchor": "end" }, "400");
    /* metrics */
    let intra = 0, inter = 0, ni = 0, ne = 0, beyond = 0; const D = [];
    for (const [i, j, s] of pairs) { const dd = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); D.push([dd, s]); if (s) { intra += dd; ni++; } else { inter += dd; ne++; if (dd >= m) beyond++; } }
    D.sort((a, b) => a[0] - b[0]);
    let best = 0, tp = 0, fp = 0; const totP = ni, totN = ne;
    for (let k = 0; k <= D.length; k++) { const acc = (tp + (totN - fp)) / (totP + totN); if (acc > best) best = acc; if (k < D.length) { if (D[k][1]) tp++; else fp++; } }
    $("#ceRes").innerHTML = resCells([
      ["Mean distance, same class", (intra / ni).toFixed(3), `${ni} positive pairs`],
      ["Mean distance, different", (inter / ne).toFixed(3), `${ne} negative pairs`],
      ["Negatives beyond m", (100 * beyond / ne).toFixed(0) + "%", useNeg ? "these no longer contribute" : "no negative term: nothing pushes apart"],
      ["Verification accuracy", (100 * best).toFixed(1) + "%", "best single threshold over all pairs"]
    ]);
  }
  function init() { setup(); ["#ceT", "#ceM"].forEach(s => $(s).addEventListener("input", render)); $("#ceN").addEventListener("change", render); render(); }
  return { init, render };
})();

/* ================= ROC and thresholds ================= */
const Rc = (function () {
  const NG = 20000, NI = 200000, MG = 0.5, SD = 0.18;
  let zg = null, zi = null;
  function setup() { const g = gaussFrom(mulberry32(81)); zg = new Float64Array(NG).map(() => g()); zi = new Float64Array(NI).map(() => g()); }
  function render() {
    const dp = +$("#rcS").value, tau = +$("#rcT").value; $("#rcSOut").textContent = dp.toFixed(1); $("#rcTOut").textContent = tau.toFixed(2);
    const mi = MG + dp * SD;
    const G = Array.from(zg, z => MG + SD * z).sort((a, b) => a - b), I = Array.from(zi, z => mi + SD * z).sort((a, b) => a - b);
    const below = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < t) lo = mid + 1; else hi = mid; } return lo; };
    const tar = below(G, tau) / NG, far = below(I, tau) / NI;
    /* EER */
    let eer = 1, lo = 0, hi = 2.5; for (let k = 0; k < 40; k++) { const t = (lo + hi) / 2, a = below(I, t) / NI, r = 1 - below(G, t) / NG; eer = (a + r) / 2; if (a > r) hi = t; else lo = t; }
    const tAt = I[Math.floor(1e-4 * NI)], tarAt = below(G, tAt) / NG;
    const svg = $("#svgRc"); svg.innerHTML = "";
    /* histograms */
    const HX = 10, HW = 300, HY = 20, HH = 200, B = 60, h0 = 0, h1 = 2.2, bw = (h1 - h0) / B;
    const hg = new Array(B).fill(0), hi2 = new Array(B).fill(0);
    G.forEach(v => { const k = Math.floor((v - h0) / bw); if (k >= 0 && k < B) hg[k]++; });
    I.forEach(v => { const k = Math.floor((v - h0) / bw); if (k >= 0 && k < B) hi2[k]++; });
    const mg = Math.max(...hg) / NG, mi2 = Math.max(...hi2) / NI, mm = Math.max(mg, mi2);
    const sx = v => HX + (v - h0) / (h1 - h0) * HW;
    [[hg, NG, "--good"], [hi2, NI, "--bad"]].forEach(([h, n, c]) => { let d = `M${HX},${HY + HH}`; h.forEach((v, k) => { const y = HY + HH - (v / n) / mm * HH; d += `L${sx(h0 + k * bw).toFixed(1)},${y.toFixed(1)}L${sx(h0 + (k + 1) * bw).toFixed(1)},${y.toFixed(1)}`; }); d += `L${HX + HW},${HY + HH}Z`; svgEl("path", { d, fill: css(c), "fill-opacity": 0.35, stroke: css(c) }, svg); });
    svgEl("line", { x1: sx(tau), y1: HY - 4, x2: sx(tau), y2: HY + HH, stroke: css("--ink"), "stroke-width": 2 }, svg);
    txt(svg, { x: HX, y: HY + HH + 16 }, "0"); txt(svg, { x: HX + HW, y: HY + HH + 16, "text-anchor": "end" }, "2.2");
    txt(svg, { x: HX + HW / 2, y: HY + HH + 32, "text-anchor": "middle" }, "distance (green: genuine, red: impostor)");
    /* ROC */
    const RX = 380, RW = 280, RY = 20, RH = 200, lx = f => RX + (Math.log10(Math.max(f, 1e-5)) + 5) / 5 * RW, ly = t => RY + RH - t * RH;
    svgEl("rect", { x: RX, y: RY, width: RW, height: RH, fill: "none", stroke: css("--line") }, svg);
    for (let e = -5; e <= 0; e++) { svgEl("line", { x1: lx(10 ** e), y1: RY, x2: lx(10 ** e), y2: RY + RH, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: lx(10 ** e), y: RY + RH + 16, "text-anchor": "middle" }, e === 0 ? "1" : `1e${e}`).style.fontSize = "10px"; }
    let d = ""; for (let k = 0; k <= 120; k++) { const f = Math.pow(10, -5 + 5 * k / 120), idx = Math.min(NI - 1, Math.floor(f * NI)), t = I[idx], tr = below(G, t) / NG; d += (k ? "L" : "M") + lx(f).toFixed(1) + "," + ly(tr).toFixed(1); }
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    svgEl("circle", { cx: lx(far), cy: ly(tar), r: 5, fill: css("--hot") }, svg);
    txt(svg, { x: RX + RW / 2, y: RY + RH + 32, "text-anchor": "middle" }, "FAR (log)"); txt(svg, { x: RX - 4, y: RY + 6, "text-anchor": "end" }, "TAR 1"); txt(svg, { x: RX - 4, y: RY + RH, "text-anchor": "end" }, "0");
    $("#rcRes").innerHTML = resCells([
      ["At τ = " + tau.toFixed(2), `TAR ${(100 * tar).toFixed(1)}%`, `FAR ${far === 0 ? "< 5e-6" : far.toExponential(1)}`],
      ["Equal error rate", (100 * eer).toFixed(2) + "%", `theory Φ(−d′/2) = ${(100 * 0.5 * erfc(dp / 2 / Math.SQRT2)).toFixed(2)}%`],
      ["TAR @ FAR = 1e-4", (100 * tarAt).toFixed(1) + "%", "security operating point"],
      ["Impostor pairs", NI.toLocaleString("en-US"), "one false accept = FAR 5e-6"]
    ]);
  }
  function erfc(x) { const t = 1 / (1 + 0.5 * Math.abs(x)); const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? y : 2 - y; }
  function init() { setup(); ["#rcS", "#rcT"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Verification vs identification", "1:1 same/different vs 1:N who-is-it (closed set: must be in gallery; open set: may be nobody). Retrieval ranks a database."],
  ["Why embeddings", "Open set: new identities without retraining; few examples per class; same/different questions."],
  ["Siamese network", "One network, shared weights, applied to both inputs; loss on the distance between outputs."],
  ["Contrastive loss", "y·½d² + (1 − y)·½ max(0, m − d)²: pull positives, push negatives until margin m."],
  ["Why negatives", "Without them the constant map gives zero loss: collapse."],
  ["Mahalanobis", "d_M(x, y) = ‖Lx − Ly‖ with M = LᵀL: metric learning = learning a linear embedding."],
  ["Cosine vs Euclidean", "Unit vectors: ‖a − b‖² = 2 − 2cos θ; same ranking."],
  ["FAR / FRR / TAR", "FAR: impostors accepted; FRR: genuines rejected; TAR = 1 − FRR."],
  ["EER", "FAR = FRR. Gaussian scores: EER = Φ(−d′/2); d′ = 3 → 6.7%."],
  ["TAR @ FAR", "Fix FAR (1e-4 to 1e-6), report TAR. Gaussian d′ = 3 at FAR 1e-4 → TAR ≈ 24%."],
  ["Measuring low FAR", "Needs ≫ 1/FAR impostor pairs; tails are heavier than Gaussian."],
  ["History", "Siamese signatures (1993) → CNN face verification (2005) → DrLIM contrastive loss (2006)."]
];

/* ================= questions ================= */
const QS = [
  { id: "task", type: "single", diff: 1,
    stem: "<p>An office door camera must decide whether the person in front of it is one of 200 employees or an unknown visitor. Which task is this?</p>",
    options: [
      ["1:1 verification", "There is no claimed identity to verify."],
      ["Closed-set identification", "Unknown visitors must be rejected."],
      ["Open-set identification (1:N with rejection)", "Correct."],
      ["Image classification with 200 classes", "A classifier would force every visitor into an employee class."]
    ], correct: [2],
    explain: "Open-set identification compares the probe with every enrolled template and rejects if no score passes the threshold." },
  { id: "why", type: "single", diff: 1,
    stem: "<p>Why use a learned embedding rather than a softmax classifier for face recognition in a company whose staff changes every week?</p>",
    options: [
      ["Embeddings are always more accurate.", "Not the reason."],
      ["New people can be enrolled by embedding a photo, with no retraining; a classifier's output layer is tied to the training identities", "Correct."],
      ["Classifiers cannot be trained on faces.", "They can; their features are often used as embeddings."],
      ["Embeddings need no training data.", "They need plenty."]
    ], correct: [1],
    explain: "Classification training can still produce good embeddings (lesson 8.4); what matters is how they are used at test time." },
  { id: "shared", type: "single", diff: 1,
    stem: "<p>What does \"Siamese\" mean in a Siamese network?</p>",
    options: [
      ["Two different networks trained jointly", "The two branches are the same network."],
      ["The same network (shared weights) applied to both inputs, so their embeddings live in the same space", "Correct."],
      ["A network with two output heads", "No."],
      ["A network trained on twins", "No."]
    ], correct: [1],
    explain: "Shared weights make the comparison symmetric and consistent." },
  { id: "loss", type: "numeric", diff: 1,
    stem: "<p>Contrastive loss with margin m = 1: what is the loss of a negative pair at distance d = 0.6? (L = ½ max(0, m − d)²)</p>",
    answer: 0.08, tol: 0.001, unit: "",
    mistakes: { 0.18: "That is ½d², the positive-pair formula.", 0.16: "Don't forget the factor ½.", 0.4: "Square the hinge: (1 − 0.6)² = 0.16, times ½." },
    explain: "½ × (1 − 0.6)² = 0.08." },
  { id: "zero", type: "numeric", diff: 1,
    stem: "<p>Same margin m = 1. What is the loss of a negative pair at distance d = 1.3?</p>",
    answer: 0, tol: 0.0001, unit: "",
    mistakes: { 0.045: "The hinge is zero beyond the margin.", 0.845: "That is ½d² (positive-pair formula)." },
    explain: "max(0, 1 − 1.3) = 0: pairs beyond the margin contribute no loss and no gradient." },
  { id: "collapse", type: "single", diff: 2,
    stem: "<p>A team trains an embedding with only positive pairs, minimizing ½d². What happens?</p>",
    options: [
      ["It learns a good embedding more efficiently.", "No."],
      ["It collapses: mapping every input to the same vector gives zero loss", "Correct."],
      ["It diverges to infinity.", "Nothing pushes points apart."],
      ["It becomes equivalent to a classifier.", "No."]
    ], correct: [1],
    explain: "Negatives (or another mechanism such as a predictor/stop-gradient in self-supervised methods) prevent collapse." },
  { id: "cos", type: "numeric", diff: 2,
    stem: "<p>Two L2-normalized embeddings have cosine similarity 0.6. What is their Euclidean distance? Three decimals.</p>",
    answer: 0.894, tol: 0.002, unit: "",
    mistakes: { 0.8: "That is ‖a − b‖² = 2 − 2 × 0.6; take the square root.", 0.4: "That is 1 − cos." },
    explain: "√(2 − 2 × 0.6) = √0.8 ≈ 0.894." },
  { id: "maha", type: "single", diff: 2,
    stem: "<p>How is learning a Mahalanobis distance d(x, y)² = (x − y)ᵀM(x − y) related to learning an embedding?</p>",
    options: [
      ["It is unrelated.", "It is a special case."],
      ["With M = LᵀL, the distance equals ‖Lx − Ly‖: learning M is learning the linear embedding f(x) = Lx", "Correct."],
      ["M must be the identity.", "Then it's plain Euclidean."],
      ["It requires a neural network.", "Classic methods learn M directly."]
    ], correct: [1],
    explain: "Deep metric learning replaces L with a CNN." },
  { id: "far", type: "single", diff: 1,
    stem: "<p>A phone unlock system is tuned so that 1 in 50,000 impostor attempts succeeds. Which number is that?</p>",
    options: [
      ["FRR = 2 × 10⁻⁵", "FRR concerns genuine users."],
      ["FAR = 2 × 10⁻⁵", "Correct."],
      ["TAR = 2 × 10⁻⁵", "TAR concerns genuine users."],
      ["EER = 2 × 10⁻⁵", "EER is where FAR = FRR."]
    ], correct: [1],
    explain: "The TAR at that FAR then tells you how often owners are rejected." },
  { id: "eer", type: "numeric", diff: 2,
    stem: "<p>Genuine and impostor distances are Gaussian with equal standard deviation and separation d′ = 4. What is the equal error rate, Φ(−d′/2)? Percent, one decimal.</p>",
    answer: 2.3, tol: 0.06, unit: "%",
    mistakes: { 0.0: "Φ(−2) is small but not zero: about 2.3%.", 6.7: "That is for d′ = 3." },
    explain: "Φ(−2) ≈ 0.0228." },
  { id: "pairs", type: "numeric", diff: 2,
    stem: "<p>To estimate a FAR of 10⁻⁶ with at least 100 expected false accepts (for a reasonably tight estimate), how many impostor pairs do you need? Answer in millions.</p>",
    answer: 100, tol: 0.5, unit: "M",
    mistakes: { 1: "That gives only one expected false accept.", 10: "That gives 10 expected false accepts." },
    explain: "100 / 10⁻⁶ = 10⁸ pairs. Benchmarks like IJB-C use template pairs and still struggle at 10⁻⁶." },
  { id: "acc", type: "single", diff: 2,
    stem: "<p>Model A reaches 99.6% accuracy on LFW's balanced 6,000 pairs; model B 99.5%. What should you conclude for a deployment at FAR 10⁻⁵?</p>",
    options: [
      ["A is better.", "Balanced pair accuracy says little about the far tail."],
      ["Nothing reliable: evaluate TAR at FAR 10⁻⁵ on a large, deployment-like set of impostor pairs", "Correct."],
      ["B is better because it is more conservative.", "Unsupported."],
      ["Both are perfect.", "No."]
    ], correct: [1],
    explain: "With 3,000 impostor pairs, LFW cannot even measure FAR below about 3 × 10⁻⁴." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>With this contrastive loss, negative pairs that are already far apart get pulled back until they sit at almost exactly distance = margin, and dissimilar classes end up crowded at that distance. What is wrong?</p><pre>d = (e1 - e2).norm(dim=1)\nloss = y * d.pow(2) + (1 - y) * (margin - d).pow(2)</pre>",
    options: [
      ["The positive term should be d, not d².", "d² is standard."],
      ["The negative term is missing the hinge: (margin − d)² grows again when d > margin, so far-apart negatives are pulled back toward the margin. Use torch.clamp(margin − d, min=0).pow(2)", "Correct: without the hinge the loss targets d = margin exactly instead of d ≥ margin."],
      ["norm should be squared.", "Not the bug."],
      ["y should be inverted.", "Convention only."]
    ], correct: [1],
    explain: "Negatives beyond the margin must contribute nothing. Also add a small epsilon inside the norm's gradient path if pairs can coincide." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Siamese network for signature verification", "Large-margin nearest neighbors (LMNN)", "DrLIM contrastive loss", "FaceNet triplet loss", "CLIP's contrastive image–text training"],
    start: [3, 0, 4, 2, 1],
    explain: "1993 → 2005 → 2006 → 2015 → 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "metric", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain metric learning with Siamese networks and the contrastive loss: what problem it solves, how training works, and what can go wrong.",
    model: `<ul>
<li><b>Problem:</b> open-set tasks (verification, identification with changing galleries, retrieval) where classes are unknown at training time or have few examples; we need a distance where small means "same".</li>
<li><b>Siamese training:</b> one embedding network f applied to both elements of a pair; pair label same/different; loss on d = ‖f(x₁) − f(x₂)‖.</li>
<li><b>Contrastive loss:</b> y·½d² + (1 − y)·½max(0, m − d)²: positives pulled together, negatives pushed until margin m, after which they stop contributing (prevents blow-up and focuses on violations).</li>
<li><b>Inference:</b> embed once, compare by distance/cosine, threshold set for a target FAR.</li>
<li><b>Pitfalls:</b> collapse without negatives; most random negatives easy → slow learning (need mining); margin/scale coupling (normalize embeddings); absolute margin is the same for all classes regardless of their variability (triplets and angular margins address this); class imbalance in pair sampling; threshold transfer across domains.</li>
</ul>`,
    must: ["Open-set motivation", "Loss with margin and its gradient behavior", "Collapse and sampling issues"],
    nice: ["Normalization and cosine", "Threshold/FAR use at inference"],
    senior: ["Pair definition from product needs", "Embedding versioning"],
    flags: ["Says Siamese branches have different weights", "Omits negatives"],
    follow: ["Why might triplets work better?", "How do you set the threshold?", "What changes with L2-normalized embeddings?"] },
  { id: "roc", code: "M", label: "Derivation", diff: 2,
    prompt: "Assuming Gaussian genuine and impostor distance distributions with equal variance, derive the EER and the TAR at a fixed FAR as functions of d′. Then discuss why real systems must measure the tail.",
    model: `<p>Genuine ~ N(μ_g, σ²), impostor ~ N(μ_i, σ²), μ_i > μ_g; accept if d < τ.</p>
<ul>
<li>FAR(τ) = P(impostor < τ) = Φ((τ − μ_i)/σ); FRR(τ) = P(genuine > τ) = 1 − Φ((τ − μ_g)/σ) = Φ((μ_g − τ)/σ).</li>
<li><b>EER:</b> FAR = FRR ⇒ τ − μ_i = μ_g − τ ⇒ τ* = (μ_g + μ_i)/2; EER = Φ((μ_g − μ_i)/(2σ)) = Φ(−d′/2), d′ = (μ_i − μ_g)/σ. d′ = 3 → 6.7%, 4 → 2.3%.</li>
<li><b>TAR @ FAR = α:</b> τ = μ_i + σΦ⁻¹(α); TAR = Φ((τ − μ_g)/σ) = Φ(d′ + Φ⁻¹(α)). α = 10⁻⁴: Φ⁻¹ ≈ −3.72 ⇒ TAR = Φ(d′ − 3.72): 24% at d′ = 3, 61% at 4, 92% at 5.</li>
</ul>
<p><b>Tails:</b> real impostor scores have heavy tails (look-alikes, twins, poor-quality images, demographic effects), so low-FAR performance is worse than the Gaussian prediction; measuring FAR α needs ≫ 1/α impostor comparisons, and evaluation must use deployment-like populations.</p>`,
    must: ["FAR/FRR expressions", "EER = Φ(−d′/2)", "TAR at fixed FAR formula"],
    nice: ["Numerical examples", "Threshold at the midpoint"],
    senior: ["Heavy tails and demographic slices", "Sample-size requirements"],
    flags: ["Confuses FAR and FRR", "Claims EER is the operating point used in security"],
    follow: ["How many impostor pairs to measure FAR 1e-6?", "What if variances differ?", "How do you calibrate scores across cameras?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your product-matching Siamese model has 98% pair accuracy on validation, but in production users complain that 'similar items' are often only the same color. What do you investigate?",
    model: `<ul>
<li><b>Pair definition and sampling:</b> validation pairs are random negatives (easy: different categories), so accuracy is inflated; production queries need fine-grained distinctions. Evaluate with hard negatives (same category, different item) and retrieval metrics (recall@k, mAP).</li>
<li><b>Shortcut features:</b> the model may rely on color because random negatives differ in color; add hard negatives with the same color, color augmentation (jitter/grayscale) to remove the shortcut, and positives under different lighting.</li>
<li><b>Label definition:</b> what does "similar" mean for the business (same SKU, style, category)? Collect pairs/triplets that encode it, possibly from user behavior (co-clicks, purchases) with noise handling.</li>
<li><b>Loss/architecture:</b> move to triplet or classification-margin losses with mining; higher-capacity backbone; normalize embeddings.</li>
<li><b>Monitoring:</b> human judgments on sampled results; slice by category.</li>
</ul>`,
    must: ["Easy-negative evaluation bias", "Color shortcut and fixes", "Define similarity with the business"],
    nice: ["Retrieval metrics", "Behavioral signals as labels"],
    senior: ["Evaluation that mirrors production queries", "Human relevance judgments"],
    flags: ["Only retrains longer", "Trusts pair accuracy"],
    follow: ["How would you mine hard negatives?", "Which retrieval metric would you report?", "How do you handle noisy click labels?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare solving face verification with (a) a softmax classifier over training identities, (b) a Siamese network with contrastive loss, and (c) Mahalanobis metric learning on fixed features.",
    model: `<ul>
<li><b>(a) Classifier:</b> efficient training with all classes at once; at test time discard the output layer and use penultimate features as an embedding; plain softmax features are separable but not compact (large intra-class spread), so margins (lesson 8.4) are needed; scales to many identities with care.</li>
<li><b>(b) Siamese/contrastive:</b> directly optimizes distances; works for any number of identities, including those with few images; sampling-dependent and slow (pairs are mostly easy); absolute margin.</li>
<li><b>(c) Mahalanobis on fixed features:</b> cheap, convex (ITML, LMNN variants), interpretable; limited by the features' quality; linear only.</li>
</ul>
<p>Modern practice: (a) with angular margins for large labeled datasets; pair/triplet losses or proxies when labels are pairwise or classes are huge and sparse; (c) as a quick adaptation layer.</p>`,
    must: ["Training signal of each", "Open-set suitability", "Main weakness of each"],
    nice: ["Margin-based classification as modern default"],
    senior: ["Data regime decides", "Adaptation layers"],
    flags: ["Says classifiers can't produce embeddings", "Says Mahalanobis learning is non-linear"],
    follow: ["Why do softmax features have large intra-class spread?", "When would you prefer pairs?", "How to adapt a face model to a new camera cheaply?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l01",
  setup() {
    Ce.init(); Rc.init();
    Course.onTheme(() => { Ce.render(); Rc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
