/* Lesson 6.4 · Faster R-CNN */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
function iou(a, b) { const i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); const u = area(a) + area(b) - i; return u > 0 ? i / u : 0; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

/* ================= anchors ================= */
const Anc = (function () {
  const IW = 640, IH = 384, S = 16, OX = 20, OY = 8, FW = IW / S, FH = IH / S, RATIOS = [0.5, 1, 2];
  const SCALES = [[128, 256, 512], [32, 64, 128, 256, 512]];
  const GT = [[60, 250, 96, 300], [180, 60, 300, 150], [400, 80, 465, 290], [90, 170, 430, 370]];
  const NAMES = ["small (36 × 50)", "medium (120 × 90)", "tall (65 × 210)", "large (340 × 200)"];
  let sc = 0, sel = [15, 6];
  function anchorsAt(i, j, scales) {
    const cx = (i + 0.5) * S, cy = (j + 0.5) * S, out = [];
    scales.forEach(s => RATIOS.forEach(r => { const w = s / Math.sqrt(r), h = s * Math.sqrt(r); out.push([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]); }));
    return out;
  }
  function render() {
    const pT = +$("#anP").value, nT = +$("#anN").value, best = $("#anB").checked;
    $("#anPOut").textContent = pT.toFixed(2); $("#anNOut").textContent = nT.toFixed(2);
    const scales = SCALES[sc], A = [];
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) anchorsAt(i, j, scales).forEach(b => A.push(b));
    const inside = A.map(b => b[0] >= 0 && b[1] >= 0 && b[2] <= IW && b[3] <= IH);
    const ious = A.map((b, k) => inside[k] ? GT.map(g => iou(b, g)) : null);
    const gtBest = GT.map((_, g) => { let m = 0; ious.forEach(v => { if (v && v[g] > m) m = v[g]; }); return m; });
    let pos = 0, neg = 0, ign = 0; const posIdx = [];
    A.forEach((b, k) => {
      if (!inside[k]) return;
      const v = ious[k], mx = Math.max(...v);
      let isPos = mx > pT;
      if (best && !isPos) isPos = v.some((x, g) => x > 0 && Math.abs(x - gtBest[g]) < 1e-9);
      if (isPos) { pos++; posIdx.push(k); } else if (mx < nT) neg++; else ign++;
    });
    const svg = $("#svgAnc"); svg.innerHTML = "";
    const bg = svgEl("rect", { x: OX, y: OY, width: IW, height: IH, fill: css("--sunk"), stroke: css("--line"), style: "cursor:crosshair" }, svg);
    bg.addEventListener("pointerdown", e => { const p = svgPt(svg, e); sel = [Math.max(0, Math.min(FW - 1, Math.floor((p.x - OX) / S))), Math.max(0, Math.min(FH - 1, Math.floor((p.y - OY) / S)))]; render(); });
    const clip = svgEl("clipPath", { id: "ancClip" }, svg); svgEl("rect", { x: OX, y: OY, width: IW, height: IH }, clip);
    const g = svgEl("g", { "clip-path": "url(#ancClip)", "pointer-events": "none" }, svg);
    anchorsAt(sel[0], sel[1], scales).forEach(b => svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--muted"), "stroke-width": 1 }, g));
    posIdx.forEach(k => { const b = A[k]; svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--good"), "stroke-width": 1.4, "stroke-opacity": 0.75 }, g); });
    GT.forEach((b, i) => {
      svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--accent"), "stroke-width": 2.5, "stroke-dasharray": "7 4", "pointer-events": "none" }, svg);
      txt(svg, { x: OX + b[0] + 3, y: OY + b[1] + 13, class: "ks-t", "pointer-events": "none" }, String(i + 1)).setAttribute("fill", css("--accent"));
    });
    svgEl("circle", { cx: OX + (sel[0] + 0.5) * S, cy: OY + (sel[1] + 0.5) * S, r: 4, fill: css("--hot"), "pointer-events": "none" }, svg);
    const npos = Math.min(pos, 128);
    $("#ancRes").innerHTML = resCells([
      ["Anchors", A.length.toLocaleString("en-US"), `${FW} × ${FH} positions × ${scales.length * 3} · ${inside.filter(x => x).length.toLocaleString("en-US")} inside the image`],
      ["Positive / negative / ignored", `${pos} / ${neg.toLocaleString("en-US")} / ${ign}`, "among anchors inside the image"],
      ["Sampled per image", `${npos} + ${256 - npos}`, "positives + negatives (256 total, ≤ 128 positive)"]
    ].concat(GT.map((_, i) => [`Object ${i + 1}: ${NAMES[i]}`, gtBest[i].toFixed(2), gtBest[i] > pT ? "best anchor IoU: above the positive threshold" : (best ? "below threshold: positive only via best-match rule" : "below threshold: no positive anchor")])));
  }
  function init() {
    segInit("anS", sc, v => { sc = v; render(); });
    ["anP", "anN"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#anB").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cascade toy ================= */
const Cas = (function () {
  const N = 2000;
  const BASE = (function () {
    const R = mulberry32(21), g = gaussFrom(R), out = [];
    for (let i = 0; i < N; i++) out.push(R() < 0.3 ? 0.02 + 0.3 * R() : Math.max(0.05, Math.min(0.96, 0.5 + 0.17 * g())));
    return out;
  })();
  function refine(v, k) {
    const R = mulberry32(100 + k), g = gaussFrom(R);
    return v.map(x => x < 0.35 ? x : Math.max(0.05, Math.min(0.99, x + (1 - x) * 0.4 + 0.035 * g())));
  }
  const STAGES = [BASE]; for (let k = 1; k <= 3; k++) STAGES.push(refine(STAGES[k - 1], k));
  let s = 0;
  function render() {
    const V = STAGES[s], svg = $("#svgCas"); svg.innerHTML = "";
    const x0 = 50, x1 = 660, y0 = 14, y1 = 190, bins = 20, h = new Array(bins).fill(0);
    V.forEach(v => { h[Math.min(bins - 1, Math.floor(v * bins))]++; });
    const mx = 420, X = v => x0 + v * (x1 - x0), Y = c => y1 - c / mx * (y1 - y0);
    [0, 100, 200, 300, 400].forEach(c => { svgEl("line", { x1: x0, y1: Y(c), x2: x1, y2: Y(c), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(c) + 4, "text-anchor": "end" }, String(c)); });
    h.forEach((c, k) => svgEl("rect", { x: X(k / bins) + 1, y: Y(Math.min(mx, c)), width: (x1 - x0) / bins - 2, height: y1 - Y(Math.min(mx, c)), fill: css(k / bins >= 0.5 ? "--accent" : "--muted"), "fill-opacity": 0.75 }, svg));
    [0.5, 0.6, 0.7].forEach(t => { svgEl("line", { x1: X(t), y1: y0, x2: X(t), y2: y1, stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg); txt(svg, { x: X(t) + 3, y: y0 + 10 }, t.toFixed(1)).setAttribute("fill", css("--hot")); });
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, v.toFixed(1)));
    txt(svg, { x: x1, y: y1 + 32, "text-anchor": "end" }, "IoU with the nearest ground-truth box →");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "boxes");
    const share = t => V.filter(v => v >= t).length / N;
    $("#casRes").innerHTML = resCells([["IoU ≥ 0.5", (100 * share(0.5)).toFixed(0) + "%", "positives for a 0.5-trained head"], ["IoU ≥ 0.6", (100 * share(0.6)).toFixed(0) + "%", "positives at 0.6"], ["IoU ≥ 0.7", (100 * share(0.7)).toFixed(0) + "%", "positives at 0.7"]]);
  }
  function init() { segInit("csS", s, v => { s = v; render(); }); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["RPN head", "3 × 3 conv (512) on the shared map → 1 × 1 convs for 2k objectness scores and 4k offsets per position."],
  ["Anchors", "k = 9 per position: areas 128², 256², 512² × ratios 1:1, 1:2, 2:1, stride 16. ~20,000 per 1000 × 600 image."],
  ["Anchor shape", "Scale S, ratio r = h/w: w = S/√r, h = S√r (area S²)."],
  ["Anchor labels", "Positive: IoU > 0.7 or best anchor for a GT. Negative: IoU < 0.3 with all GTs. Else ignored; border-crossing ignored."],
  ["RPN sampling", "256 anchors per image, ≤ 128 positive; negatives fill the rest."],
  ["RPN loss", "(1/N_cls) Σ L_cls + λ (1/N_reg) Σ p* L_reg; N_cls = 256, N_reg ≈ 2,400, λ = 10."],
  ["Test-time proposals", "Decode, NMS at 0.7, keep top 300 → Fast R-CNN head."],
  ["Faster R-CNN results", "VGG-16: VOC 2007 73.2% (07+12), ~5 fps (198 ms), RPN ≈ 10 ms. COCO test-dev 21.9 AP."],
  ["Translation invariance", "Same anchors everywhere: output layer 2.8 × 10⁴ params vs MultiBox 6.1 × 10⁶."],
  ["Training", "4-step alternating, or approximate joint training (ignore ∂loss/∂proposal coords), 25–50% faster."],
  ["R-FCN", "k²(C + 1) position-sensitive score maps; per-RoI work = pooling and averaging only."],
  ["Cascade R-CNN", "Heads trained at IoU 0.5 → 0.6 → 0.7, each refining the last: +2–4 AP, mostly at high IoU."]
];

/* ================= questions ================= */
const QS = [
  { id: "count", type: "numeric", diff: 1,
    stem: "<p>An 800 × 608 image is processed with feature stride 16 and 9 anchors per position. How many anchors are there in total?</p>",
    answer: 17100, tol: 0.5, unit: "",
    mistakes: { 1900: "That is the number of positions (50 × 38); multiply by 9 anchors.", 4275: "Check the stride: 800/16 = 50 and 608/16 = 38." },
    explain: "(800/16) × (608/16) × 9 = 50 × 38 × 9 = 17,100." },
  { id: "labels", type: "multi", diff: 2,
    stem: "<p>Which of these follow Faster R-CNN's RPN labeling rules? Select all that apply.</p>",
    options: [
      ["An anchor with IoU 0.75 to some ground-truth box is positive.", "Correct: above 0.7."],
      ["An anchor with IoU 0.2 to every ground-truth box is negative.", "Correct: below 0.3."],
      ["An anchor with best IoU 0.5 is ignored, unless it is the top anchor for some object.", "Correct."],
      ["Anchors crossing the image border are labeled negative.", "They are ignored during training."]
    ], correct: [0, 1, 2],
    explain: "Ignored anchors contribute no loss." },
  { id: "best", type: "single", diff: 2,
    stem: "<p>Why does the RPN also mark as positive the anchor with the highest IoU for each ground-truth box, even if that IoU is below 0.7?</p>",
    options: [
      ["To increase the number of positives for speed.", "Not the purpose."],
      ["Some objects (small or unusually shaped) have no anchor above 0.7; without this rule they would get no positive anchor and never be learned.", "Correct."],
      ["To break ties between overlapping objects.", "No."],
      ["To make the loss symmetric.", "No."]
    ], correct: [1],
    explain: "Scale and shape mismatch between anchors and objects is common, especially for small objects." },
  { id: "samp", type: "numeric", diff: 1,
    stem: "<p>An image has 40 positive anchors. With Faster R-CNN's sampling of 256 anchors per image, how many negatives are used?</p>",
    answer: 216, tol: 0.5, unit: "",
    mistakes: { 128: "Negatives fill the batch when there are fewer than 128 positives: 256 − 40.", 88: "That is 128 − 40; the batch size is 256." },
    explain: "Up to 128 positives; here only 40, so 256 − 40 = 216 negatives." },
  { id: "params", type: "numeric", diff: 2,
    stem: "<p>For VGG-16 (512-channel RPN features) and 9 anchors, how many weights does the RPN's output layer (2 scores + 4 offsets per anchor, 1 × 1 convolutions) have, ignoring biases?</p>",
    answer: 27648, tol: 0.5, unit: "",
    mistakes: { 2359296: "That is the 3 × 3 × 512 × 512 intermediate convolution.", 18432: "Each anchor has 2 scores and 4 offsets: 512 × 6 × 9." },
    explain: "512 × (2 + 4) × 9 = 27,648 ≈ 2.8 × 10⁴, versus MultiBox's ≈ 6.1 × 10⁶." },
  { id: "trans", type: "single", diff: 2,
    stem: "<p>What does it mean that Faster R-CNN's anchors are translation-invariant, and why does it matter?</p>",
    options: [
      ["Anchors move with the camera.", "No."],
      ["The same anchors and the same convolutional prediction function are used at every position, so a shifted object produces the same proposal shifted; this needs far fewer parameters and generalizes better than position-specific priors like MultiBox's.", "Correct."],
      ["Anchors cannot predict boxes larger than the receptive field.", "Unrelated."],
      ["Anchors are invariant to scale.", "Different scales are separate anchors."]
    ], correct: [1],
    explain: "Convolution gives translation equivariance; MultiBox's k-means priors were tied to absolute image positions." },
  { id: "test", type: "single", diff: 1,
    stem: "<p>At test time, what happens to the RPN's output before the second stage?</p>",
    options: [
      ["All 20,000 anchors are passed to the head.", "Far too many."],
      ["Anchors are decoded into boxes, NMS at IoU 0.7 removes duplicates, and the top 300 proposals go to the Fast R-CNN head.", "Correct."],
      ["Only anchors with IoU > 0.7 are kept.", "IoU with ground truth is unknown at test time."],
      ["Proposals are replaced by selective search.", "The RPN replaces selective search."]
    ], correct: [1],
    explain: "Implementations also keep the top-k scores before NMS (e.g. 6,000)." },
  { id: "lam", type: "single", diff: 2,
    stem: "<p>In the RPN loss, the classification term is normalized by 256 and the regression term by about 2,400 anchor positions. Why λ = 10?</p>",
    options: [
      ["To emphasize regression ten times over classification.", "It balances them, it doesn't emphasize."],
      ["So that the two terms are roughly equally weighted after their different normalizations (256 vs ~2,400); the paper found results insensitive to λ in a wide range.", "Correct."],
      ["Because there are 10 classes.", "The RPN is class-agnostic."],
      ["To match the learning rate.", "No."]
    ], correct: [1],
    explain: "Many later implementations simply normalize both by the mini-batch size with λ = 1." },
  { id: "joint", type: "single", diff: 3,
    stem: "<p>What does 'approximate joint training' ignore?</p>",
    options: [
      ["The classification loss of the RPN.", "Both RPN losses are used."],
      ["The gradient of the detector's loss with respect to the proposal box coordinates, treating proposals as constants in each step, while both losses still update the shared backbone.", "Correct."],
      ["The shared backbone's gradients.", "The backbone is updated by both."],
      ["Negative anchors.", "They are used."]
    ], correct: [1],
    explain: "It trains about 25–50% faster than the 4-step alternating scheme with similar accuracy." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This anchor generator should keep each anchor's area equal to scale² for every aspect ratio r = h/w. What is wrong?</p><pre>def make_anchor(cx, cy, scale, r):\n    w = scale / r\n    h = scale * r\n    return (cx - w/2, cy - h/2, cx + w/2, cy + h/2)</pre>",
    options: [
      ["It should return (cx, cy, w, h).", "Corner format is fine."],
      ["The area is scale² only for r = 1: w·h = scale² holds, but the aspect ratio becomes h/w = r², not r. Use w = scale/√r and h = scale·√r.", "Correct."],
      ["The center should be the top-left corner.", "Anchors are centered on positions."],
      ["w and h are swapped.", "Swapping gives ratio 1/r², still wrong."]
    ], correct: [1],
    explain: "With w = S/√r and h = S√r, w·h = S² and h/w = r." },
  { id: "twovs1", type: "multi", diff: 2,
    stem: "<p>Which statements about two-stage vs one-stage detectors are generally true? Select all that apply.</p>",
    options: [
      ["Two-stage detectors re-pool features per proposal and classify a balanced, filtered set of candidates.", "Correct."],
      ["One-stage detectors predict classes and boxes directly at every position of the feature maps.", "Correct."],
      ["Two-stage detectors are always more accurate.", "RetinaNet and later one-stage detectors matched or beat them."],
      ["One-stage detectors are usually faster and simpler to deploy.", "Correct."]
    ], correct: [0, 1, 3],
    explain: "The accuracy gap was mainly due to class imbalance, solved by focal loss (lesson 6.7)." },
  { id: "cascade", type: "single", diff: 3,
    stem: "<p>Why not simply train a Faster R-CNN head with an IoU threshold of 0.7 for positives to get better high-IoU detections?</p>",
    options: [
      ["Because 0.7 is not allowed by the loss.", "No."],
      ["Few proposals reach IoU 0.7, so positives become scarce (the head overfits), and a head is best only for input boxes of the quality it was trained on. Cascade R-CNN instead chains heads trained at 0.5, 0.6, 0.7, each improving the boxes for the next.", "Correct."],
      ["Because higher thresholds slow down NMS.", "Unrelated."],
      ["It works perfectly; Cascade R-CNN is unnecessary.", "The paper shows it degrades."]
    ], correct: [1],
    explain: "Each refinement shifts the IoU distribution upward, so later stages get enough high-quality positives." },
  { id: "speedq", type: "single", diff: 1,
    stem: "<p>How fast was Faster R-CNN with VGG-16, and how much of that was the RPN?</p>",
    options: [
      ["About 45 fps, RPN 1 ms", "That is closer to YOLO's speed."],
      ["About 5 fps (198 ms per image, all steps); the RPN added only about 10 ms", "Correct."],
      ["About 0.5 fps, dominated by the RPN", "The RPN is cheap."],
      ["About 2 s per image, like selective search", "Selective search was replaced."]
    ], correct: [1],
    explain: "Shared features made proposals nearly free." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["MultiBox", "Faster R-CNN", "R-FCN", "Mask R-CNN", "Cascade R-CNN"],
    start: [2, 4, 0, 3, 1],
    explain: "2014 → June 2015 → May 2016 → March 2017 → December 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "rpn", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how the region proposal network works, including anchors, labels, loss and how it is used at test time.",
    model: `<ul>
<li><b>Input:</b> shared backbone feature map (stride 16).</li>
<li><b>Head:</b> 3×3 conv (512) + ReLU, then two 1×1 convs: 2k objectness logits and 4k box offsets for k anchors per position.</li>
<li><b>Anchors:</b> k = 9 boxes per position (3 areas × 3 aspect ratios) centered at the position; offsets use R-CNN's normalized, log-space parametrization relative to the anchor. Translation-invariant.</li>
<li><b>Labels:</b> positive if IoU &gt; 0.7 with any GT or best anchor for a GT; negative if IoU &lt; 0.3 with all GTs; else ignored; border-crossing anchors ignored.</li>
<li><b>Sampling and loss:</b> 256 anchors/image, ≤ 50% positive; log loss for objectness on all sampled anchors + smooth L1 regression on positives; normalized and balanced (λ).</li>
<li><b>Test:</b> decode all anchors, take top-scoring (e.g. 6,000), NMS at 0.7, keep 300 → RoI pooling → Fast R-CNN head classifies (K+1) and regresses again.</li>
<li><b>Why it works:</b> learns dataset-specific objectness, shares features (≈10 ms), high recall with few proposals.</li>
</ul>`,
    must: ["Head structure and outputs", "Anchor definition and labeling rules", "Test-time NMS and top-N proposals"],
    nice: ["Sampling and loss details", "Translation invariance"],
    senior: ["Best-match rule rationale", "Shared features and cost"],
    flags: ["Says RPN predicts final classes", "Confuses anchors with proposals"],
    follow: ["What happens to small objects with these anchors?", "Why NMS at 0.7 in the RPN but 0.5 later?", "How would you tune anchors for a new dataset?"] },
  { id: "calc", code: "M", label: "Derivation", diff: 2,
    prompt: "For a 1333 × 800 image, a single feature map at stride 16, scales {128, 256, 512} and ratios {0.5, 1, 2}: how many anchors are there, what are their sizes, and roughly how many positives might a 50 × 50 object get?",
    model: `<p><b>Count:</b> ⌈1333/16⌉ × ⌈800/16⌉ = 84 × 50 = 4,200 positions × 9 = 37,800 anchors.</p>
<p><b>Sizes</b> (w = S/√r, h = S√r with r = h/w): S = 128: (181×91), (128×128), (91×181); S = 256: (362×181), (256×256), (181×362); S = 512: (724×362), (512×512), (362×724).</p>
<p><b>Small object 50×50:</b> best possible IoU with a 128×128 anchor centered exactly on it is 2500/16384 ≈ 0.15 (the object lies inside the anchor). No anchor reaches 0.7; it gets a positive only through the best-match rule (one or a few anchors), so recall and localization for such objects are poor.</p>
<p><b>Fixes:</b> add smaller scales (32, 64), lower stride / FPN levels (P2 at stride 4 with 32×32 anchors), or anchor-free assignment; upsample images.</p>`,
    must: ["Correct position and anchor count", "Anchor size formula with area preserved", "Small-object IoU ≈ 0.15 reasoning"],
    nice: ["Listing all nine sizes", "Best-match rule consequence"],
    senior: ["FPN/smaller strides as fix", "Assignment alternatives (ATSS)"],
    flags: ["Ignores stride in counting", "Assumes aspect ratio changes area"],
    follow: ["How many anchors with FPN P2–P6?", "What IoU would a 32×32 anchor give?", "What is the effect on the negative-to-positive ratio?"] },
  { id: "small", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A Faster R-CNN trained on your drone dataset detects cars well but misses most pedestrians, which are 10–30 pixels tall. How do you diagnose and fix this?",
    model: `<p><b>Diagnose:</b></p>
<ul>
<li>Compute best-anchor IoU for each GT pedestrian: likely far below 0.7 → few positive anchors.</li>
<li>Measure RPN recall for small objects at the proposal budget; check whether misses happen at the proposal or head stage.</li>
<li>Check feature stride: at stride 16, a 15-pixel person covers about one cell; RoI pooling/RoIAlign has little signal.</li>
<li>Check input resizing: images downscaled to fit (e.g. 800 px) shrink pedestrians further.</li>
</ul>
<p><b>Fixes:</b></p>
<ul>
<li>FPN with P2 (stride 4) and small anchors (16–32 px), ratios matching pedestrians (tall).</li>
<li>Higher input resolution or tiling (slicing-aided inference) for large drone images.</li>
<li>Adjust assignment: ATSS or lower IoU thresholds for small objects; increase proposals.</li>
<li>Data: oversample images with small pedestrians, copy-paste augmentation; verify labels are accurate at that scale.</li>
<li>Evaluate AP_S and recall by size bins, not only overall mAP.</li>
</ul>`,
    must: ["Anchor coverage / best-anchor IoU analysis", "Stride and resolution issue", "FPN/small anchors/tiling fixes"],
    nice: ["Stage-wise recall analysis", "Assignment changes"],
    senior: ["Size-binned evaluation", "Label quality at small scales"],
    flags: ["Only trains longer", "Lowers score threshold as the main fix"],
    follow: ["How does tiling interact with NMS at tile borders?", "What anchor ratios would you pick for pedestrians?", "How would you validate the fix?"] },
  { id: "choose", code: "S", label: "System design", diff: 2,
    prompt: "You must choose a detector for (a) offline analysis of medical slides where accuracy matters most, and (b) a 30 fps edge camera counting people. Would you choose two-stage or one-stage for each, and why?",
    model: `<p><b>(a) Medical slides, offline:</b> latency is not critical; objects are small and numerous, high-IoU localization and precision matter. A two-stage detector (Faster/Cascade R-CNN with FPN, or Mask R-CNN if masks help) with high-resolution tiles, careful anchor/assignment tuning, and possibly a third-stage classifier for false-positive reduction. Modern one-stage or DETR-style detectors are also competitive; choose by validation AP and recall at the clinical operating point.</p>
<p><b>(b) Edge people counting at 30 fps:</b> one-stage detector (YOLO-family or similar) with an efficient backbone, INT8 quantization, input resolution tuned to person size; crowd handling via NMS tuning or NMS-free heads; tracking to stabilize counts. Two-stage per-RoI cost and complexity rarely fit edge budgets.</p>
<p><b>Common:</b> evaluate on target data, measure latency on target hardware, consider annotation budget and maintainability (framework support, export to TensorRT/TFLite).</p>`,
    must: ["Two-stage for accuracy-critical offline case with reasons", "One-stage for real-time edge with reasons", "Decision based on validation and latency measurement"],
    nice: ["Cascade/high-IoU and FP-reduction stage", "Quantization and tracking for edge"],
    senior: ["Acknowledges modern one-stage/DETR competitiveness", "Operational concerns (export, maintenance)"],
    flags: ["Claims two-stage always more accurate", "Ignores hardware constraints"],
    follow: ["How would you count reliably in dense crowds?", "What would make you switch (a) to a one-stage detector?", "How do you measure latency end to end?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l04",
  setup() {
    Anc.init(); Cas.init();
    Course.onTheme(() => { Anc.render(); Cas.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
