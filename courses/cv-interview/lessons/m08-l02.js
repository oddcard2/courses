/* Lesson 8.2 · Deep face recognition */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
const fmtE = v => { if (v === 0) return "0"; const e = Math.floor(Math.log10(v)), m = v / 10 ** e; return Math.abs(m - 1) < 0.01 ? `1e${e}` : `${m.toFixed(1)}e${e}`; };

/* ================= five-point alignment ================= */
const Al = (function () {
  const TPL = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
  const NAMES = ["left eye", "right eye", "nose", "left mouth", "right mouth"], COL = ["#2f6fdb", "#2f6fdb", "#2a9d6f", "#d9822b", "#d9822b"];
  let noise = [], npts = 5;
  function umeyama(P, Q) {
    const n = P.length, mp = [0, 0], mq = [0, 0];
    P.forEach(p => { mp[0] += p[0] / n; mp[1] += p[1] / n; }); Q.forEach(q => { mq[0] += q[0] / n; mq[1] += q[1] / n; });
    let a = 0, b = 0, c = 0, d = 0, vp = 0;
    for (let i = 0; i < n; i++) { const px = P[i][0] - mp[0], py = P[i][1] - mp[1], qx = Q[i][0] - mq[0], qy = Q[i][1] - mq[1]; a += qx * px; b += qx * py; c += qy * px; d += qy * py; vp += px * px + py * py; }
    /* for 2D similarity: rotation angle and scale from the cross-covariance */
    const ang = Math.atan2(c - b, a + d), s = Math.hypot(a + d, c - b) / vp;
    const R = [[Math.cos(ang), -Math.sin(ang)], [Math.sin(ang), Math.cos(ang)]];
    const t = [mq[0] - s * (R[0][0] * mp[0] + R[0][1] * mp[1]), mq[1] - s * (R[1][0] * mp[0] + R[1][1] * mp[1])];
    return { s, R, t, ang };
  }
  const apply = (T, p) => [T.s * (T.R[0][0] * p[0] + T.R[0][1] * p[1]) + T.t[0], T.s * (T.R[1][0] * p[0] + T.R[1][1] * p[1]) + T.t[1]];
  function render() {
    const roll = +$("#alR").value, sc = +$("#alS").value, sg = +$("#alN").value;
    $("#alROut").textContent = roll; $("#alSOut").textContent = sc.toFixed(1); $("#alNOut").textContent = sg.toFixed(1);
    const th = roll * Math.PI / 180, C = [160, 150];
    const det = TPL.map((q, i) => { const x = q[0] - 56, y = q[1] - 56; return [C[0] + sc * (Math.cos(th) * x - Math.sin(th) * y) + sg * noise[i][0], C[1] + sc * (Math.sin(th) * x + Math.cos(th) * y) + sg * noise[i][1]]; });
    const idx = npts === 5 ? [0, 1, 2, 3, 4] : [0, 1];
    const T = umeyama(idx.map(i => det[i]), idx.map(i => TPL[i]));
    const aligned = det.map(p => apply(T, p));
    const err = aligned.map((p, i) => Math.hypot(p[0] - TPL[i][0], p[1] - TPL[i][1]));
    const rmse = Math.sqrt(err.reduce((a, e) => a + e * e, 0) / 5);
    const svg = $("#svgAl"); svg.innerHTML = "";
    svgEl("rect", { x: 10, y: 10, width: 300, height: 270, fill: css("--sunk") }, svg);
    /* crop square mapped back to the image */
    const inv = q => { const x = (q[0] - T.t[0]) / T.s, y = (q[1] - T.t[1]) / T.s; return [T.R[0][0] * x + T.R[1][0] * y, T.R[0][1] * x + T.R[1][1] * y]; };
    const corners = [[0, 0], [112, 0], [112, 112], [0, 112]].map(inv);
    svgEl("polygon", { points: corners.map(p => p.map(v => v.toFixed(1)).join(",")).join(" "), fill: css("--accent"), "fill-opacity": 0.08, stroke: css("--accent"), "stroke-width": 1.6 }, svg);
    svgEl("ellipse", { cx: C[0], cy: C[1] + 4 * sc, rx: 34 * sc, ry: 46 * sc, transform: `rotate(${roll} ${C[0]} ${C[1]})`, fill: "none", stroke: css("--muted"), "stroke-dasharray": "4 3" }, svg);
    det.forEach((p, i) => svgEl("circle", { cx: p[0], cy: p[1], r: idx.includes(i) ? 4 : 3, fill: COL[i], "fill-opacity": idx.includes(i) ? 1 : 0.45 }, svg));
    txt(svg, { x: 14, y: 26 }, "image: detected landmarks and crop region").style.fontSize = "10px";
    const X0 = 380, Y0 = 20, K = 2.3;
    svgEl("rect", { x: X0, y: Y0, width: 112 * K, height: 112 * K, fill: css("--surface"), stroke: css("--line") }, svg);
    TPL.forEach(q => svgEl("circle", { cx: X0 + q[0] * K, cy: Y0 + q[1] * K, r: 7, fill: "none", stroke: css("--muted"), "stroke-width": 1.5 }, svg));
    aligned.forEach((p, i) => { const x = X0 + p[0] * K, y = Y0 + p[1] * K; if (x > X0 - 20 && x < X0 + 280 && y > 0 && y < 290) svgEl("circle", { cx: x, cy: y, r: 4, fill: COL[i] }, svg); });
    txt(svg, { x: X0, y: 14 }, "112 × 112 template: gray = target, dots = aligned").style.fontSize = "10px";
    const rec = -T.ang * 180 / Math.PI;
    $("#alRes").innerHTML = resCells([
      ["Recovered roll", rec.toFixed(1) + "°", `true ${roll}°`],
      ["Scale to template", T.s.toFixed(3), `true ${(1 / sc).toFixed(3)}`],
      ["Residual (RMSE)", rmse.toFixed(2) + " px", "template pixels, all 5 landmarks"],
      ["Worst landmark", `${Math.max(...err).toFixed(2)} px`, NAMES[err.indexOf(Math.max(...err))]]
    ]);
  }
  function init() {
    const g = gaussFrom(mulberry32(12)); noise = TPL.map(() => [g(), g()]);
    segInit("alP", npts, v => { npts = v; render(); });
    ["#alR", "#alS", "#alN"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= 1:N false alarms ================= */
const Ns = (function () {
  function render() {
    const a = Math.pow(10, +$("#nsF").value), N = Math.round(Math.pow(10, +$("#nsN").value)), Q = Math.round(Math.pow(10, +$("#nsQ").value));
    $("#nsFOut").textContent = fmtE(a); $("#nsNOut").textContent = N.toLocaleString("en-US"); $("#nsQOut").textContent = Q.toLocaleString("en-US");
    const fp = (al, n) => -Math.expm1(n * Math.log1p(-al));
    const svg = $("#svgNs"); svg.innerHTML = "";
    const X0 = 60, X1 = 640, Y0 = 210, Y1 = 20, lx = n => X0 + Math.log10(n) / 8 * (X1 - X0), ly = p => Y0 - p * (Y0 - Y1);
    for (let e = 0; e <= 8; e++) { svgEl("line", { x1: lx(10 ** e), y1: Y1, x2: lx(10 ** e), y2: Y0, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: lx(10 ** e), y: Y0 + 16, "text-anchor": "middle" }, e === 0 ? "1" : `1e${e}`).style.fontSize = "10px"; }
    [0, 0.25, 0.5, 0.75, 1].forEach(p => txt(svg, { x: X0 - 6, y: ly(p) + 4, "text-anchor": "end" }, p.toFixed(2)));
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 34, "text-anchor": "middle" }, "gallery size N (log)");
    [[a, "--accent", 2.6, fmtE(a)], [a / 10, "--muted", 1.4, fmtE(a / 10)], [a / 100, "--muted", 1, fmtE(a / 100)]].forEach(([al, c, w, lab]) => {
      let d = ""; for (let k = 0; k <= 160; k++) { const n = Math.pow(10, 8 * k / 160); d += (k ? "L" : "M") + lx(n).toFixed(1) + "," + ly(fp(al, n)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": w }, svg);
      const nHalf = Math.log(2) / al; if (nHalf < 1e8) txt(svg, { x: lx(nHalf) + 4, y: ly(0.5) - 4 }, "FAR " + lab).style.fontSize = "10px";
    });
    svgEl("circle", { cx: lx(N), cy: ly(fp(a, N)), r: 6, fill: css("--hot") }, svg);
    const p = fp(a, N), need = -Math.log1p(-0.01) / N;
    $("#nsRes").innerHTML = resCells([
      ["False match per probe", (100 * p).toFixed(p < 0.001 ? 4 : 1) + "%", `1 − (1 − ${fmtE(a)})^${N.toLocaleString("en-US")}`],
      ["False alarms per day", (Q * p).toFixed(Q * p < 10 ? 1 : 0), `${Q.toLocaleString("en-US")} unenrolled probes`],
      ["Expected false candidates", (N * a).toPrecision(2), "impostor scores above threshold per probe"],
      ["FAR for 1% false matches", fmtE(need), `at N = ${N.toLocaleString("en-US")}`]
    ]);
  }
  function init() { ["#nsF", "#nsN", "#nsQ"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Pipeline", "Detect (+5 landmarks) → similarity-align to 112 × 112 → embed (512-D, L2-normalized) → cosine → threshold."],
  ["Alignment", "Least-squares similarity transform (Umeyama) from 5 landmarks to a fixed template; 2 points = exact, noise-sensitive."],
  ["Templates", "Normalized mean of a person's embeddings; quality weighting helps."],
  ["LFW", "13,233 images, 5,749 people, 6,000 pairs; humans ≈ 97.5% (tight crops); saturated at 99.8%."],
  ["DeepFace (2014)", "3D frontalization, 4.4 M images / 4,030 ids; 97.35% LFW."],
  ["DeepID2 (2014)", "Identification + verification (contrastive) signals; 99.15% LFW."],
  ["FaceNet (2015)", "128-D, triplet loss, semi-hard mining, 100–200 M images / 8 M ids; 99.63% LFW, 95.12% YTF."],
  ["Modern benchmarks", "IJB-B/C: TAR @ FAR 1e-4…1e-6 on templates; MegaFace: 1 M distractors; NIST FRVT."],
  ["1:N budget", "FPIR = 1 − (1 − FAR)^N ≈ N·FAR; 1% at N = 10⁶ needs FAR ≈ 1e-8."],
  ["Demographic effects", "NIST 2019: false positive rates differ by 10× to >100× across groups for many algorithms."],
  ["Presentation attacks", "Photos, replays, masks, deepfakes: need liveness / PAD, evaluated separately."],
  ["Data and law", "Biometric data is specially protected; scraped sets (MS-Celeb-1M) withdrawn; EU AI Act restricts real-time public 1:N."]
];

/* ================= questions ================= */
const QS = [
  { id: "align", type: "single", diff: 1,
    stem: "<p>Why are faces aligned with a similarity transform before embedding?</p>",
    options: [
      ["To make the image larger", "Scale is normalized, not just enlarged."],
      ["So the network always sees eyes, nose and mouth at the same positions, removing in-plane rotation, scale and translation it would otherwise have to learn", "Correct."],
      ["To remove the background completely", "Some background remains in the crop."],
      ["Because the network cannot handle color", "Unrelated."]
    ], correct: [1],
    explain: "Out-of-plane pose remains; DeepFace's 3D frontalization addressed it, but large networks and data made it unnecessary." },
  { id: "dof", type: "numeric", diff: 1,
    stem: "<p>How many parameters does a 2D similarity transform have (rotation, uniform scale, translation)?</p>",
    answer: 4, tol: 0.1, unit: "",
    mistakes: { 6: "That is an affine transform.", 3: "That is a rigid transform (no scale).", 8: "That is a homography." },
    explain: "1 rotation + 1 scale + 2 translation = 4; two point correspondences determine it exactly." },
  { id: "pts", type: "single", diff: 2,
    stem: "<p>Why use five landmarks rather than just the two eye centers for alignment?</p>",
    options: [
      ["Two points cannot define a similarity transform.", "They define it exactly."],
      ["With five points the transform is a least-squares fit, which averages landmark noise; with two, any noise in an eye goes directly into the rotation and scale", "Correct."],
      ["Five points allow a full 3D model.", "Still a 2D similarity."],
      ["Mouth corners are more accurate than eyes.", "Not the reason."]
    ], correct: [1],
    explain: "The widget shows the residual on the nose and mouth grow when only the eyes are used." },
  { id: "deepface", type: "single", diff: 1,
    stem: "<p>Which system reached 99.63% on LFW with a 128-dimensional embedding trained with a triplet loss?</p>",
    options: [
      ["DeepFace", "97.35%, classification features with 3D alignment."],
      ["DeepID2", "99.15%, identification + verification."],
      ["FaceNet", "Correct."],
      ["Eigenfaces", "No."]
    ], correct: [2],
    explain: "Trained on 100–200 million images of about 8 million identities." },
  { id: "fpir", type: "numeric", diff: 2,
    stem: "<p>A system with per-comparison FAR = 10⁻⁵ searches a gallery of 100,000 people. Assuming independence, what is the probability that an unenrolled probe falsely matches someone? Percent, nearest integer.</p>",
    answer: 63, tol: 0.6, unit: "%",
    mistakes: { 100: "Use 1 − (1 − α)^N, not N·α (which equals 1 here).", 1: "That is the 1:1 picture; N comparisons multiply the chance." },
    explain: "1 − (1 − 10⁻⁵)^100000 ≈ 1 − e⁻¹ ≈ 63%." },
  { id: "need", type: "single", diff: 2,
    stem: "<p>To keep false matches below 1% of unenrolled probes in a 1-million-person gallery, roughly what per-comparison FAR is needed?</p>",
    options: [
      ["10⁻⁴", "Gives near-certain false matches."],
      ["10⁻⁶", "Gives about 63%."],
      ["10⁻⁸", "Correct: N·α ≈ 0.01."],
      ["10⁻²", "Far too high."]
    ], correct: [2],
    explain: "α ≈ β / N = 0.01 / 10⁶." },
  { id: "lfw", type: "single", diff: 2,
    stem: "<p>Why can't LFW distinguish modern face recognition models for security use?</p>",
    options: [
      ["Its images are too small.", "Not the main reason."],
      ["It has only 3,000 impostor pairs, so it cannot measure FAR below about 10⁻³–10⁻⁴, and top models differ by a handful of pairs, some mislabeled", "Correct."],
      ["It contains only frontal faces.", "It is \"in the wild\", with varied poses."],
      ["It has no genuine pairs.", "It has 3,000."]
    ], correct: [1],
    explain: "IJB-C, MegaFace and NIST FRVT measure TAR at 10⁻⁵–10⁻⁶ and identification at scale." },
  { id: "templ", type: "single", diff: 2,
    stem: "<p>A person is enrolled with five photos. What is a simple, robust way to compare a probe against them?</p>",
    options: [
      ["Use only the first photo.", "Wastes information."],
      ["Average the five L2-normalized embeddings, renormalize, and compute cosine similarity with the probe embedding", "Correct."],
      ["Concatenate the five embeddings.", "Dimension mismatch with the probe."],
      ["Average the five images pixel-wise before embedding.", "Produces a blurry, misaligned face."]
    ], correct: [1],
    explain: "Quality-weighted averaging is a common refinement." },
  { id: "demo", type: "single", diff: 2,
    stem: "<p>What did NIST's 2019 demographic study (FRVT Part 3) find?</p>",
    options: [
      ["All algorithms performed identically across groups.", "No."],
      ["For many algorithms, false positive rates at a fixed threshold differed across demographic groups by factors of 10 to over 100, more than false negative rates did", "Correct."],
      ["Only false negatives differed.", "False positives differed more."],
      ["Demographic effects disappear at low FAR.", "No."]
    ], correct: [1],
    explain: "Thresholds set on one population can produce very different FARs on another; evaluate per group." },
  { id: "pad", type: "single", diff: 1,
    stem: "<p>A recognizer correctly matches a printed photo of the enrolled user to their template. What is missing from the system?</p>",
    options: [
      ["A bigger embedding network", "The match is correct, but the input is fake."],
      ["Presentation attack detection (liveness): deciding whether the input is a live face rather than a photo, screen replay or mask", "Correct."],
      ["A lower threshold", "Would make it accept more."],
      ["Face alignment", "Irrelevant here."]
    ], correct: [1],
    explain: "Phones use infrared/depth sensors; software-only PAD is harder and must be evaluated on attack sets." },
  { id: "multi", type: "multi", diff: 2,
    stem: "<p>Which are standard parts of a modern face recognition embedding pipeline? Select all that apply.</p>",
    options: [
      ["Five-landmark similarity alignment to a 112 × 112 crop", "Correct."],
      ["L2-normalized embeddings compared by cosine similarity", "Correct."],
      ["Explicit 3D frontalization in every system", "Dropped after DeepFace."],
      ["Flip-test augmentation (adding the embedding of the mirrored crop)", "Correct, common."],
      ["Training a new classifier for each new user", "Users are enrolled by embedding."]
    ], correct: [0, 1, 3],
    explain: "Quality assessment and PAD typically surround this core." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A verification service gives inconsistent scores: the same pair scores 0.62 one day and 0.81 after a library update that changed the crop. The code:</p><pre>e1 = model(align(img1)); e2 = model(align(img2))\nscore = (e1 * e2).sum()</pre><p>What is the first fix?</p>",
    options: [
      ["Use Euclidean distance instead.", "Doesn't address scale changes."],
      ["Normalize the embeddings (e / e.norm()) before the dot product: unnormalized dot products depend on feature norms, which vary with crop and image quality; then re-validate the threshold after any preprocessing change", "Correct."],
      ["Average the scores of several days.", "No."],
      ["Increase the embedding size.", "Unrelated."]
    ], correct: [1],
    explain: "Preprocessing (template, crop size, color order) must match training; any change requires re-calibrating thresholds." },
  { id: "privacy", type: "single", diff: 2,
    stem: "<p>Why was MS-Celeb-1M withdrawn in 2019?</p>",
    options: [
      ["It was too small.", "It had about 10 million images."],
      ["Concerns about consent and privacy: images of many people were scraped from the web without their knowledge", "Correct."],
      ["Its labels were perfect, making benchmarks too easy.", "Its labels were noisy."],
      ["It was replaced by LFW.", "LFW is older and smaller."]
    ], correct: [1],
    explain: "Provenance and consent are now part of dataset due diligence." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Eigenfaces", "LFW benchmark", "DeepFace", "FaceNet", "ArcFace"],
    start: [2, 4, 0, 3, 1],
    explain: "1991 → 2007 → 2014 → 2015 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "pipe", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Walk through a modern face verification system from camera frame to decision. What does each stage contribute, and where do errors come from?",
    model: `<ul>
<li><b>Detection + landmarks:</b> RetinaFace/MTCNN-style detector returns boxes and 5 landmarks; errors: missed small/occluded faces, landmark jitter.</li>
<li><b>Quality/PAD:</b> reject blur, extreme pose, occlusion; liveness checks against photos/replays/masks.</li>
<li><b>Alignment:</b> least-squares similarity transform to a 112 × 112 template; normalizes rotation/scale/translation; errors grow with landmark noise and small faces.</li>
<li><b>Embedding:</b> ResNet trained with margin-based softmax (ArcFace) on millions of identities; 512-D, L2-normalized; flip augmentation.</li>
<li><b>Comparison:</b> cosine similarity, templates for multiple enrollment images.</li>
<li><b>Decision:</b> threshold chosen for target FAR on a deployment-like evaluation set; for 1:N, much lower FAR or candidate lists with human review.</li>
<li><b>Error sources:</b> capture quality, pose, age gap, demographic differentials, domain shift (camera, IR vs RGB), preprocessing mismatches, spoofing.</li>
</ul>`,
    must: ["All pipeline stages", "Alignment purpose", "Threshold for target FAR"],
    nice: ["Templates", "PAD and quality gates"],
    senior: ["Demographic evaluation", "Preprocessing consistency and threshold recalibration"],
    flags: ["Classifier per user", "No mention of thresholds/FAR"],
    follow: ["How do you choose the threshold?", "What changes for 1:N?", "How do you handle model upgrades?"] },
  { id: "umeyama", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the least-squares 2D similarity transform between landmark sets, and explain how landmark noise propagates when using two versus five points.",
    model: `<p>Minimize Σ‖sRpᵢ + t − qᵢ‖². Setting the gradient w.r.t. t to zero gives t = q̄ − sRp̄; substitute centered points p'ᵢ, q'ᵢ: minimize Σ‖sRp'ᵢ − q'ᵢ‖².</p>
<p>In 2D, write R by angle φ. Expanding: Σ s²‖p'‖² − 2s Σ q'ᵢᵀRp'ᵢ + const. The cross term Σ q'ᵀRp' = cos φ·A + sin φ·B with A = Σ(q'ₓp'ₓ + q'ᵧp'ᵧ), B = Σ(q'ᵧp'ₓ − q'ₓp'ᵧ); maximized at φ = atan2(B, A), value √(A² + B²). Then s = √(A² + B²)/Σ‖p'‖². (General D: Umeyama with SVD of the cross-covariance and a reflection check.)</p>
<p><b>Noise:</b> with 2 points the system is exactly determined: a noise ε on one eye changes the inter-eye vector directly, perturbing angle by ~ε/d_eyes and scale by ~ε/d_eyes, which then moves the mouth by about (distance to mouth)×(angle error), amplifying the error. With n points, the least-squares estimate averages independent noise: errors in angle/scale shrink roughly with 1/√n and with the spread of the points; the residual on each landmark stays near the noise level. Small faces (small d_eyes in pixels) make the relative error larger.</p>`,
    must: ["Translation from centroids", "Rotation/scale from cross-covariance", "Noise propagation argument"],
    nice: ["Explicit 2D formulas", "Reflection handling in general case"],
    senior: ["Effect of face size", "Why alignment errors hurt recognition"],
    flags: ["Uses an affine fit and calls it similarity", "Ignores centering"],
    follow: ["When would you use an affine or 3D alignment?", "How does landmark jitter in video affect scores?", "How to align profile faces?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "An access-control system's false rejects double after moving cameras from the lobby to a corridor with overhead lighting and steeper viewing angles, while false accepts look unchanged. What do you do?",
    model: `<ul>
<li><b>Data:</b> collect corridor captures; inspect failures: pose (pitch from overhead mounting), shadows, motion blur, resolution of faces.</li>
<li><b>Quality gating:</b> check whether the quality model rejects poor frames; use multiple frames per pass and take the best-quality or fused template.</li>
<li><b>Alignment:</b> landmark detector accuracy at steep pitch; consider re-mounting cameras lower or adding a second camera.</li>
<li><b>Threshold:</b> re-estimate genuine/impostor score distributions on corridor data; FAR may be unchanged but genuine scores shifted down; any threshold change must be validated on impostor data to keep FAR.</li>
<li><b>Model:</b> fine-tune or use a model robust to pose/lighting (more varied training data), enroll users with additional corridor-like images.</li>
<li><b>Monitoring:</b> per-camera score distributions and FRR alerts.</li>
</ul>`,
    must: ["Root-cause via capture conditions", "Multi-frame/quality strategy", "Re-validate threshold on new impostor data"],
    nice: ["Camera placement", "Enrollment augmentation"],
    senior: ["Per-camera monitoring", "Separating FAR and FRR effects"],
    flags: ["Lowers threshold without measuring FAR", "Retrains on the corridor data only"],
    follow: ["How many frames per pass?", "How would you measure FAR on site?", "What does template update risk?"] },
  { id: "ethics", code: "S", label: "System design", diff: 2,
    prompt: "A city asks you to design a system that finds missing persons in live camera feeds. Outline the technical design and the risks you would raise.",
    model: `<ul>
<li><b>Scope and law first:</b> live remote biometric identification in public spaces is prohibited or tightly restricted in several jurisdictions (EU AI Act exceptions for targeted searches with authorization); require legal review, purpose limitation, data retention limits, audit logs.</li>
<li><b>Technical design:</b> small watchlist (missing persons with consent from families/authorities), edge detection and quality filtering, embeddings compared against the watchlist, candidate alerts reviewed by humans, never automatic action.</li>
<li><b>Error budget:</b> N cameras × faces per day × watchlist size; per-comparison FAR must be tiny to keep alerts manageable; estimate alerts/day from FPIR math.</li>
<li><b>Fairness:</b> evaluate FPIR/FNIR per demographic group on representative data; thresholds per group are legally and ethically fraught; prefer improving data/model.</li>
<li><b>Security:</b> encrypted templates, access control, deletion after case closure.</li>
<li><b>Accountability:</b> independent audits, public reporting, redress mechanisms.</li>
</ul>`,
    must: ["Legal/consent constraints", "Human-in-the-loop alerts", "Error budget arithmetic"],
    nice: ["Watchlist design", "Data retention"],
    senior: ["Fairness evaluation per group", "Audits and accountability"],
    flags: ["Ignores legal context", "Automatic enforcement on matches"],
    follow: ["How many alerts per day would you expect?", "How do you evaluate demographic effects?", "When would you refuse the project?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l02",
  setup() {
    Al.init(); Ns.init();
    Course.onTheme(() => { Al.render(); Ns.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
