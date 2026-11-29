/* Lesson 8.3 · Triplet loss and hard mining */
(function () {
"use strict";
const { $, css, svgEl } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const big = v => v >= 1e12 ? (v / 1e12).toFixed(1) + " T" : v >= 1e9 ? (v / 1e9).toFixed(1) + " B" : v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : Math.round(v).toLocaleString("en-US");

/* ================= mining in a batch ================= */
const Tm = (function () {
  const CEN = [0, 70, 150, 240], CX = 150, CY = 150, R = 115;
  let pts = [], anchor = 0;
  function setup() {
    const r = mulberry32(31);
    for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) {
      let target = CEN[c] + (r() - 0.5) * 22;
      if (c === 2 && k === 3) target = 205;
      let start = r() * 360; while (start - target > 180) start -= 360; while (target - start > 180) start += 360;
      pts.push({ c, start, target });
    }
  }
  const pos = (p, t) => { const a = ((1 - t) * p.start + t * p.target) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };
  function render() {
    const t = +$("#tmT").value / 100, al = +$("#tmA").value; $("#tmTOut").textContent = Math.round(100 * t) + "%"; $("#tmAOut").textContent = al.toFixed(2);
    const X = pts.map(p => pos(p, t)), n = X.length;
    const D = X.map(a => X.map(b => Math.hypot(a[0] - b[0], a[1] - b[1])));
    let easy = 0, semi = 0, hard = 0, sumAct = 0, nAct = 0, bh = 0;
    for (let i = 0; i < n; i++) {
      let hp = 0, hn = Infinity;
      for (let p = 0; p < n; p++) { if (p === i || pts[p].c !== pts[i].c) continue; hp = Math.max(hp, D[i][p]);
        for (let q = 0; q < n; q++) { if (pts[q].c === pts[i].c) continue; const dp = D[i][p], dn = D[i][q], l = dp - dn + al;
          if (dn >= dp + al) easy++; else if (dn > dp) semi++; else hard++;
          if (l > 0) { sumAct += l; nAct++; } } }
      for (let q = 0; q < n; q++) if (pts[q].c !== pts[i].c) hn = Math.min(hn, D[i][q]);
      bh += Math.max(0, al + hp - hn) / n;
    }
    const svg = $("#svgTm"); svg.innerHTML = "";
    svgEl("circle", { cx: CX, cy: CY, r: R, fill: "none", stroke: css("--line") }, svg);
    const A = X[anchor];
    let hpI = -1, hnI = -1, hpD = -1, hnD = Infinity;
    for (let j = 0; j < n; j++) { if (j === anchor) continue; if (pts[j].c === pts[anchor].c) { if (D[anchor][j] > hpD) { hpD = D[anchor][j]; hpI = j; } } else if (D[anchor][j] < hnD) { hnD = D[anchor][j]; hnI = j; } }
    const ax = CX + R * A[0], ay = CY + R * A[1], r1 = hpD * R, r2 = (hpD + al) * R;
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "tmClip" }, defs); svgEl("rect", { x: 0, y: 20, width: 305, height: 280 }, cp);
    svgEl("path", { "clip-path": "url(#tmClip)", d: `M${ax + r2},${ay} a${r2},${r2} 0 1,0 ${-2 * r2},0 a${r2},${r2} 0 1,0 ${2 * r2},0 M${ax + r1},${ay} a${r1},${r1} 0 1,1 ${-2 * r1},0 a${r1},${r1} 0 1,1 ${2 * r1},0`, fill: css("--hot"), "fill-opacity": 0.12, "fill-rule": "evenodd" }, svg);
    X.forEach((p, i) => svgEl("circle", { cx: CX + R * p[0], cy: CY + R * p[1], r: i === anchor ? 8 : 6, fill: PAL[pts[i].c], stroke: i === anchor ? css("--ink") : css("--surface"), "stroke-width": i === anchor ? 2.5 : 1.5, style: "cursor:pointer" }, svg));
    if (hpI >= 0) svgEl("circle", { cx: CX + R * X[hpI][0], cy: CY + R * X[hpI][1], r: 11, fill: "none", stroke: css("--ink"), "stroke-width": 1.5 }, svg);
    if (hnI >= 0) svgEl("circle", { cx: CX + R * X[hnI][0], cy: CY + R * X[hnI][1], r: 11, fill: "none", stroke: css("--ink"), "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: 8, y: 14 }, "click a point to choose the anchor").style.fontSize = "10px";
    const bx = 330, tot = easy + semi + hard;
    [["easy", easy, "--muted"], ["semi-hard", semi, "--hot"], ["hard", hard, "--bad"]].forEach(([l, v, c], k) => {
      const y = 30 + k * 46;
      txt(svg, { x: bx, y: y + 14 }, l);
      svgEl("rect", { x: bx + 80, y, width: 230, height: 22, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: bx + 80, y, width: Math.max(1, 230 * v / tot), height: 22, fill: css(c), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: bx + 316, y: y + 16 }, String(v));
    });
    txt(svg, { x: bx, y: 190 }, `anchor: d(a, p⁺) = ${hpD.toFixed(2)}, d(a, n⁻) = ${hnD.toFixed(2)}`);
    txt(svg, { x: bx, y: 212 }, `batch-hard term: ${Math.max(0, al + hpD - hnD).toFixed(3)}`);
    $("#tmRes").innerHTML = resCells([
      ["Active triplets", `${nAct} of ${tot}`, `${(100 * nAct / tot).toFixed(0)}% have non-zero loss`],
      ["Batch-all loss", nAct ? (sumAct / nAct).toFixed(3) : "0", "mean over active triplets"],
      ["Mean over all triplets", (sumAct / tot).toFixed(3), "shrinks as most triplets become easy"],
      ["Batch-hard loss", bh.toFixed(3), "mean over 16 anchors of the hardest triplet"]
    ]);
  }
  function init() {
    setup();
    const svg = $("#svgTm");
    svg.addEventListener("click", e => {
      const p = svgPt(svg, e), t = +$("#tmT").value / 100; let best = -1, bd = 18;
      pts.forEach((q, i) => { const a = pos(q, t), d = Math.hypot(CX + R * a[0] - p.x, CY + R * a[1] - p.y); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { anchor = best; render(); }
    });
    ["#tmT", "#tmA"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= counting triplets ================= */
const Tc = (function () {
  function render() {
    const N = Math.round(Math.pow(10, +$("#tcN").value)), m = +$("#tcI").value, P = +$("#tcP").value, K = +$("#tcK").value;
    $("#tcNOut").textContent = N.toLocaleString("en-US"); $("#tcIOut").textContent = m; $("#tcPOut").textContent = P; $("#tcKOut").textContent = K;
    const C = Math.max(1, Math.floor(N / m)), Td = N * (m - 1) * (N - m), Tb = P * K * (K - 1) * (P - 1) * K;
    const okK = K <= m;
    $("#tcRes").innerHTML = resCells([
      ["Classes", C.toLocaleString("en-US"), `${m} images each`],
      ["Triplets in the dataset", big(Td), "N (m − 1)(N − m)"],
      ["Triplets per batch", big(Tb), `${P * K} images: ${P * K} × ${K - 1} × ${(P - 1) * K}`],
      ["Batch-hard terms", String(P * K), okK ? "one per anchor; distance matrix " + (P * K) + " × " + (P * K) : "K exceeds images per class: sample with replacement"]
    ]);
  }
  function init() { ["#tcN", "#tcI", "#tcP", "#tcK"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Triplet loss", "max(0, d(a, p) − d(a, n) + α): positive closer than negative by margin α. Relative, not absolute."],
  ["vs contrastive", "No fixed target distance; tolerant of classes with different spreads."],
  ["Easy / semi-hard / hard", "Easy: d_an ≥ d_ap + α. Semi-hard: d_ap < d_an < d_ap + α. Hard: d_an ≤ d_ap."],
  ["FaceNet mining", "Online semi-hard negatives from ~1,800-image batches; α = 0.2 on squared distances of 128-D unit vectors."],
  ["P × K batches", "P classes × K images; every anchor has positives and negatives in the batch. Re-ID: P = 18, K = 4."],
  ["Batch-all", "Hinge over all PK(K−1)(P−1)K triplets, averaged over the active ones."],
  ["Batch-hard", "Per anchor: farthest positive vs nearest negative. One term per anchor."],
  ["Soft margin", "ln(1 + e^(d_ap − d_an)) instead of the hinge; never exactly zero."],
  ["Collapse", "Hardest negatives early can drive f(x) → const; loss stuck at α."],
  ["Count", "Dataset: N(m − 1)(N − m) ≈ 1.9 × 10¹¹ for N = 10⁵, m = 20."],
  ["Other losses", "Lifted structure, N-pair (softmax over negatives), distance-weighted sampling, Proxy-NCA/Anchor, multi-similarity."],
  ["Reality check", "Controlled comparisons (Musgrave 2020): gains over older losses \"marginal at best\". Use Recall@1, MAP@R, fair settings."]
];

/* ================= questions ================= */
const QS = [
  { id: "loss", type: "numeric", diff: 1,
    stem: "<p>Triplet loss with margin α = 0.2: d(a, p) = 0.5 and d(a, n) = 0.6. What is the loss?</p>",
    answer: 0.1, tol: 0.001, unit: "",
    mistakes: { 0: "The negative is within the margin: 0.5 − 0.6 + 0.2 = 0.1 > 0.", 0.3: "Subtract d(a, n): 0.5 − 0.6 + 0.2.", 1.3: "That adds the distances." },
    explain: "max(0, 0.5 − 0.6 + 0.2) = 0.1: a semi-hard triplet." },
  { id: "cat", type: "single", diff: 1,
    stem: "<p>With α = 0.2, d(a, p) = 0.5: which negative distance makes the triplet semi-hard?</p>",
    options: [
      ["0.40", "Hard: the negative is closer than the positive."],
      ["0.65", "Correct: between 0.5 and 0.7."],
      ["0.80", "Easy: beyond d(a, p) + α."],
      ["0.50", "Boundary between hard and semi-hard; counted as hard in the strict definition."]
    ], correct: [1],
    explain: "Semi-hard: d(a, p) < d(a, n) < d(a, p) + α." },
  { id: "rel", type: "single", diff: 2,
    stem: "<p>Why can the triplet loss suit identities with very different intra-class variability better than the contrastive loss?</p>",
    options: [
      ["It uses more data per step.", "Not the reason."],
      ["It constrains only the ordering of distances (positive closer than negative by α), with no fixed absolute distance that every positive pair must reach", "Correct."],
      ["It has no margin.", "It has one."],
      ["It needs no negatives.", "It needs them."]
    ], correct: [1],
    explain: "A loose class can stay loose as long as other classes stay farther away." },
  { id: "semi", type: "single", diff: 2,
    stem: "<p>Why did FaceNet select semi-hard negatives instead of the hardest negatives?</p>",
    options: [
      ["Hardest negatives are too expensive to find.", "They are easy to find in a batch."],
      ["The hardest negatives early in training led to bad local minima, including collapsed models; semi-hard ones give informative but stable gradients", "Correct."],
      ["Semi-hard negatives are more frequent in the dataset.", "Not the reason."],
      ["Hard negatives violate the margin less.", "They violate it more."]
    ], correct: [1],
    explain: "The paper reports collapse with hardest negatives early on." },
  { id: "pk", type: "numeric", diff: 2,
    stem: "<p>A P × K batch with P = 18 identities and K = 4 images each. How many (anchor, positive, negative) triplets does it contain?</p>",
    answer: 14688, tol: 0.5, unit: "",
    mistakes: { 72: "That is the number of anchors (batch-hard terms).", 216: "Anchors × positives only; multiply by the 68 negatives.", 4896: "Anchors × negatives only; multiply by 3 positives." },
    explain: "72 anchors × 3 positives × 68 negatives = 14,688." },
  { id: "bh", type: "single", diff: 2,
    stem: "<p>What does batch-hard mining compute for each anchor?</p>",
    options: [
      ["The average over all positives and negatives", "That is closer to batch-all."],
      ["The hinge on its farthest positive and nearest negative within the batch", "Correct."],
      ["A random positive and random negative", "No mining."],
      ["The nearest positive and farthest negative", "That is the easiest triplet."]
    ], correct: [1],
    explain: "One demanding term per anchor; sensitive to label noise and outliers." },
  { id: "avg", type: "single", diff: 2,
    stem: "<p>Batch-all averages the hinge over active (non-zero) triplets, not over all triplets. Why?</p>",
    options: [
      ["To make the loss larger in general", "It changes the normalization for a reason."],
      ["As training progresses most triplets become easy; averaging over all of them would shrink the gradient toward zero even though informative triplets remain", "Correct."],
      ["Because easy triplets have negative loss", "Hinge losses are ≥ 0."],
      ["To reduce memory", "No effect on memory."]
    ], correct: [1],
    explain: "The widget shows the mean over all triplets falling while the active mean stays meaningful." },
  { id: "collapse", type: "single", diff: 3,
    stem: "<p>Training with the triplet loss plateaus with the loss stuck at exactly α for almost every triplet. What has likely happened?</p>",
    options: [
      ["Perfect training", "Perfect training gives loss 0."],
      ["The embedding collapsed (all inputs map to nearly the same point), so d(a, p) ≈ d(a, n) ≈ 0 and the hinge equals α with no useful gradient direction", "Correct."],
      ["The margin is too small", "Would lower the plateau, not explain it."],
      ["Labels are perfectly balanced", "Irrelevant."]
    ], correct: [1],
    explain: "Typical causes: hardest-negative mining too early, high learning rate, missing normalization, or noisy labels." },
  { id: "soft", type: "single", diff: 2,
    stem: "<p>What does the soft-margin triplet loss ln(1 + e^(d_ap − d_an)) change compared with the hinge?</p>",
    options: [
      ["It removes the need for positives.", "No."],
      ["It never becomes exactly zero, so satisfied triplets keep pulling classes tighter with a decaying gradient, and there is no margin hyperparameter", "Correct."],
      ["It makes the loss non-differentiable.", "It is smooth."],
      ["It changes distances to cosine similarities.", "Independent choice."]
    ], correct: [1],
    explain: "Hermans et al. found it slightly better than a hinge for re-ID." },
  { id: "npair", type: "single", diff: 3,
    stem: "<p>How does the N-pair loss log(1 + Σₙ exp(f_aᵀf_n − f_aᵀf_p)) handle negatives compared with a triplet loss?</p>",
    options: [
      ["It ignores negatives.", "It uses all of them."],
      ["It compares the anchor with all negatives at once; the sum acts as a smooth maximum, weighting the hardest negatives most, so mining happens softly inside the loss", "Correct."],
      ["It uses only the hardest negative.", "That would be batch-hard."],
      ["It requires proxies.", "That's Proxy-NCA."]
    ], correct: [1],
    explain: "With a temperature and normalization it becomes InfoNCE." },
  { id: "eval", type: "multi", diff: 2,
    stem: "<p>Which practices does \"A Metric Learning Reality Check\" recommend for fair comparisons? Select all that apply.</p>",
    options: [
      ["Same backbone, embedding size and augmentation across methods", "Correct."],
      ["Choose hyperparameters on a validation set, not the test set", "Correct."],
      ["Report MAP@R alongside Recall@K", "Correct: Recall@1 alone is coarse."],
      ["Compare against numbers copied from older papers with weaker backbones", "That is the flaw it criticizes."],
      ["Use test-set feedback to pick the best epoch", "Test-set leakage."]
    ], correct: [0, 1, 2],
    explain: "Under these conditions, many newer losses performed similarly to older ones." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This batch-hard implementation gives nonsense when an identity has only one image in the batch. Why?</p><pre>D = torch.cdist(emb, emb)\nsame = labels[:, None] == labels[None, :]\nhardest_pos = (D * same).max(dim=1).values\nhardest_neg = (D + 1e6 * same).min(dim=1).values\nloss = F.relu(hardest_pos - hardest_neg + margin).mean()</pre>",
    options: [
      ["cdist must be squared.", "Either works."],
      ["With K = 1 the only \"positive\" is the anchor itself (distance 0), so hardest_pos is 0 and the term is meaningless; P × K sampling must guarantee K ≥ 2 (and the diagonal should be excluded from positives explicitly)", "Correct."],
      ["The negative mask is inverted.", "Adding 1e6 to same-class entries correctly excludes them from the min."],
      ["mean should be sum.", "Normalization choice, not the bug."]
    ], correct: [1],
    explain: "Class-balanced samplers that draw K images per identity prevent this; drop anchors without positives otherwise." },
  { id: "when", type: "single", diff: 2,
    stem: "<p>You have 500,000 identities with about 50 images each and want face embeddings. Which approach is usually the strongest, simplest choice?</p>",
    options: [
      ["Triplet loss with offline hard mining over the whole dataset", "Expensive and fiddly."],
      ["A margin-based softmax (e.g. ArcFace) over all identities, with sampled or partial softmax if the classifier is too large", "Correct: lesson 8.4."],
      ["Contrastive loss on random pairs", "Mostly easy pairs."],
      ["PCA on raw pixels", "Far weaker."]
    ], correct: [1],
    explain: "Pair/triplet losses remain useful when labels are pairwise or classes have very few images." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["LMNN", "FaceNet", "In Defense of the Triplet Loss (batch-hard)", "Multi-similarity loss", "A Metric Learning Reality Check"],
    start: [2, 4, 0, 3, 1],
    explain: "2005 → 2015 → 2017 → 2019 → 2020." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mine", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the triplet loss and why mining is essential. Compare offline mining, FaceNet's semi-hard online mining, batch-all and batch-hard.",
    model: `<ul>
<li><b>Loss:</b> [d(a,p) − d(a,n) + α]₊: relative ordering with margin; no absolute distance target.</li>
<li><b>Why mining:</b> O(N³) triplets, most easy (zero gradient) after early training; random sampling wastes compute and converges slowly; the informative triplets are rare.</li>
<li><b>Offline:</b> periodically embed the dataset and pick hard triplets; expensive, stale as the model changes.</li>
<li><b>FaceNet online semi-hard:</b> within large batches (~1,800), choose negatives farther than the positive but within the margin; avoids collapse from hardest negatives.</li>
<li><b>Batch-all:</b> all valid triplets in a P × K batch, averaged over active ones; uses everything; may be dominated by many mildly active triplets.</li>
<li><b>Batch-hard:</b> per anchor, farthest positive and nearest negative; strong signal, efficient (one distance matrix); sensitive to label noise/outliers; often with soft margin.</li>
<li><b>Monitoring:</b> active-triplet fraction, distance distributions, collapse detection.</li>
</ul>`,
    must: ["Loss and relative constraint", "Why most triplets are useless", "Differences among mining schemes"],
    nice: ["P × K batches", "Soft margin"],
    senior: ["Label-noise sensitivity", "Monitoring signals"],
    flags: ["Says hardest negatives always best", "Ignores easy-triplet problem"],
    follow: ["What K would you use?", "How do you detect collapse?", "How does distance-weighted sampling work?"] },
  { id: "grad", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the gradients of the triplet loss with squared Euclidean distances, and explain what happens at the collapsed solution and why normalization matters.",
    model: `<p>L = [‖a − p‖² − ‖a − n‖² + α]₊. For an active triplet:</p>
<ul>
<li>∂L/∂p = −2(a − p) = 2(p − a): p moves toward a.</li>
<li>∂L/∂n = 2(a − n): gradient descent moves n away from a.</li>
<li>∂L/∂a = 2(a − p) − 2(a − n) = 2(n − p): a moves toward p and away from n.</li>
</ul>
<p><b>Collapse:</b> if f(x) = c for all x, every distance is 0, L = α everywhere, and the gradients 2(p − a) etc. are all zero: a stationary point with nonzero loss. Hardest-negative mining early can push the network there.</p>
<p><b>Normalization:</b> without L2 normalization the loss can be reduced by scaling embeddings up (distances grow, margin relatively shrinks); with unit vectors, squared distances lie in [0, 4], the margin has a fixed meaning, and collapse is easier to detect (all cosines → 1).</p>`,
    must: ["Correct gradients", "Collapsed stationary point", "Role of normalization"],
    nice: ["Interpretation of forces", "Distance range on the sphere"],
    senior: ["Mining schedule to avoid collapse", "Choice of squared vs non-squared distances"],
    flags: ["Wrong signs", "Claims loss is 0 at collapse"],
    follow: ["What changes with non-squared distances?", "How would you pick α?", "Why might the soft margin help?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A re-ID model trained with batch-hard triplet loss performs well on validation but its loss curve is very noisy, and a few identities dominate the hardest negatives in every batch. Investigate.",
    model: `<ul>
<li><b>Label noise:</b> inspect the anchors/negatives most often selected as hardest; duplicates with different IDs, mislabeled crops, or identical uniforms (staff) produce perpetual "hard negatives". Clean or merge identities; treat ambiguous ones as ignore.</li>
<li><b>Outliers:</b> heavily occluded or tiny crops as positives produce huge hardest-positive distances; filter low-quality crops or cap their influence.</li>
<li><b>Mining softness:</b> switch to soft margin, semi-hard or multi-similarity weighting; mix batch-hard with an ID classification loss (BNNeck-style) for stability.</li>
<li><b>Sampler:</b> verify P × K sampling and K ≥ 2; identities with few images repeated too often.</li>
<li><b>Monitoring:</b> track per-identity loss contributions; correlate noisy steps with specific IDs.</li>
</ul>`,
    must: ["Identify label noise/outliers", "Softer mining or combined losses", "Sampler checks"],
    nice: ["Per-identity diagnostics", "Quality filtering"],
    senior: ["Data cleaning as the primary fix", "Monitoring infrastructure"],
    flags: ["Lowers LR only", "Removes negatives"],
    follow: ["How would you find mislabeled identities automatically?", "Why add a classification loss?", "What is BNNeck?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare contrastive, triplet (batch-hard), N-pair/InfoNCE, proxy-based and margin-softmax losses for metric learning. When would you pick each?",
    model: `<ul>
<li><b>Contrastive:</b> pairs with absolute margin; simple; pair-labeled data; needs balanced pairs and mining; absolute scale.</li>
<li><b>Triplet (batch-hard):</b> relative constraints, P × K batches; strong for re-ID and small datasets; noise-sensitive.</li>
<li><b>N-pair/InfoNCE:</b> one positive vs many negatives with softmax; soft mining; scales with batch size or memory banks; standard in self-supervised and image–text learning.</li>
<li><b>Proxy-based (Proxy-NCA/Anchor):</b> learnable class proxies; fast convergence; no mining; needs class labels; proxies for very many classes are costly.</li>
<li><b>Margin softmax (ArcFace):</b> classification over all classes on the hypersphere with angular margin; state of the art for faces with many images per class; needs class labels and a large classifier (partial FC for millions).</li>
</ul>
<p><b>Choice:</b> class-labeled data with many examples per class → margin softmax/proxies; few examples or pairwise labels → triplet/contrastive; unlabeled → InfoNCE-style self-supervision.</p>`,
    must: ["Mechanism of each", "Data requirements", "A selection rule"],
    nice: ["Mining needs per loss", "Scalability considerations"],
    senior: ["Fair comparison caveats", "Combining losses (ID + triplet)"],
    flags: ["Claims one loss always wins", "Confuses proxies with prototypes in few-shot without explanation"],
    follow: ["How do proxies relate to classifier weights?", "Why do re-ID systems combine ID and triplet losses?", "How do memory banks help?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l03",
  setup() {
    Tm.init(); Tc.init();
    Course.onTheme(() => { Tm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
