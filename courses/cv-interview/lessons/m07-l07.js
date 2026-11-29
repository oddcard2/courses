/* Lesson 7.7 · Promptable segmentation foundation models */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
function rgb(h) { h = h.trim().replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}

/* ================= prompts and ambiguity ================= */
const Pr = (function () {
  const W = 64, H = 40, C = 6, X0 = 8, Y0 = 24;
  const inR = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const shirt = inR(10, 12, 22, 25), logo = inR(14, 16, 18, 19), pants = (x, y) => y >= 26 && y <= 37 && ((x >= 11 && x <= 15) || (x >= 17 && x <= 21));
  const head = (x, y) => (x - 16) ** 2 + (y - 8) ** 2 <= 16;
  const REG = [
    { n: "logo", f: logo, score: 0.80, base: "#c2185b" },
    { n: "shirt", f: shirt, score: 0.88, base: "#d9822b" },
    { n: "person", f: (x, y) => head(x, y) || shirt(x, y) || pants(x, y), score: 0.95, base: "#2f6fdb" },
    { n: "pocket", f: inR(42, 28, 50, 33), score: 0.88, base: "#7cb342" },
    { n: "bag", f: inR(38, 22, 54, 36), score: 0.95, base: "#2a9d6f" }
  ];
  let pts = [], kind = 1, outN = 3;
  REG.forEach(r => { r.area = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (r.f(x, y)) r.area++; });
  function sceneColor(x, y) {
    if (logo(x, y)) return [240, 240, 240];
    if (shirt(x, y)) return [196, 92, 70];
    if (head(x, y)) return [226, 186, 150];
    if (pants(x, y)) return [60, 72, 110];
    if (inR(42, 28, 50, 33)(x, y)) return [120, 96, 60];
    if (inR(38, 22, 54, 36)(x, y)) return [150, 122, 80];
    return y < 30 ? [214, 222, 230] : [180, 176, 166];
  }
  function render() {
    const svg = $("#svgPr"); svg.innerHTML = "";
    const pos = pts.filter(p => p.k), neg = pts.filter(p => !p.k);
    let cands = pos.length ? REG.filter(r => pos.every(p => r.f(p.x, p.y)) && !neg.some(p => r.f(p.x, p.y))) : [];
    cands.sort((a, b) => a.area - b.area);
    const best = cands.length ? cands.reduce((a, b) => b.score > a.score ? b : a) : null;
    const shown = outN === 3 ? cands.slice(0, 3) : (best ? [best] : []);
    const sel = outN === 3 ? best : best;
    const ac = rgb(css("--accent"));
    const url = imgFrom(W, H, (x, y) => { const c = sceneColor(x, y); if (sel && sel.f(x, y)) return [Math.round(0.45 * c[0] + 0.55 * ac[0]), Math.round(0.45 * c[1] + 0.55 * ac[1]), Math.round(0.45 * c[2] + 0.55 * ac[2]), 255]; return [c[0], c[1], c[2], 255]; });
    txt(svg, { x: X0, y: 16 }, pts.length ? `selected: ${sel ? sel.n : "no valid mask"}` : "click to add a point");
    svgEl("image", { x: X0, y: Y0, width: W * C, height: H * C, href: url, style: "image-rendering:pixelated;cursor:crosshair", preserveAspectRatio: "none" }, svg);
    pts.forEach(p => {
      const cx = X0 + (p.x + 0.5) * C, cy = Y0 + (p.y + 0.5) * C;
      svgEl("circle", { cx, cy, r: 6, fill: p.k ? "#2a9d6f" : "#d32f2f", stroke: "#fff", "stroke-width": 2 }, svg);
      txt(svg, { x: cx, y: cy + 4, "text-anchor": "middle" }, p.k ? "+" : "−").style.fill = "#fff";
    });
    const TX = 420;
    txt(svg, { x: TX, y: 16 }, outN === 3 ? "three outputs (predicted IoU)" : "single output");
    for (let k = 0; k < 3; k++) {
      const y = 24 + k * 88, r = shown[k];
      svgEl("rect", { x: TX, y, width: 128, height: 80, fill: css("--sunk"), stroke: r && r === sel ? css("--accent") : css("--line"), "stroke-width": r && r === sel ? 2.5 : 1 }, svg);
      if (r) {
        const u = imgFrom(W, H, (x, yy) => r.f(x, yy) ? [...rgb(r.base), 230] : [0, 0, 0, 0]);
        svgEl("image", { x: TX, y, width: 128, height: 80, href: u, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
        txt(svg, { x: TX + 136, y: y + 20, class: "ks-t" }, r.n);
        txt(svg, { x: TX + 136, y: y + 40 }, `score ${r.score.toFixed(2)}`);
        txt(svg, { x: TX + 136, y: y + 58 }, `${r.area} cells`);
      }
    }
    $("#prRes").innerHTML = resCells([
      ["Points", `${pos.length} positive · ${neg.length} negative`, "click the scene"],
      ["Valid candidates", String(cands.length), cands.map(c => c.n).join(", ") || "none"],
      ["Selected", sel ? sel.n : "—", sel ? `highest toy score ${sel.score.toFixed(2)}` : "no region satisfies all points"],
      ["Ambiguity", cands.length > 1 ? "yes" : cands.length ? "resolved" : "—", cands.length > 1 ? "several valid objects contain the prompt" : ""]
    ]);
  }
  function init() {
    const svg = $("#svgPr");
    segInit("prK", kind, v => { kind = v; });
    segInit("prO", outN, v => { outN = v; render(); });
    $("#prR").addEventListener("click", () => { pts = []; render(); });
    svg.addEventListener("click", e => {
      const p = svgPt(svg, e), x = Math.floor((p.x - X0) / C), y = Math.floor((p.y - Y0) / C);
      if (x < 0 || x >= W || y < 0 || y >= H) return;
      pts.push({ x, y, k: kind }); if (pts.length > 8) pts.shift(); render();
    });
    pts = [{ x: 16, y: 17, k: 1 }];
    render();
  }
  return { init, render };
})();

/* ================= annotation budget ================= */
const Ab = (function () {
  const fmt = v => v >= 1e6 ? (v / 1e6).toFixed(2) + " M" : v >= 1e4 ? Math.round(v / 1e3) + " k" : Math.round(v).toLocaleString("en-US");
  function render() {
    const N = Math.round(100 * Math.pow(10, +$("#abI").value / 25)), m = +$("#abM").value, cost = +$("#abC").value, vr = +$("#abV").value;
    $("#abIOut").textContent = N.toLocaleString("en-US"); $("#abMOut").textContent = m; $("#abCOut").textContent = "$" + cost; $("#abVOut").textContent = vr;
    const masks = N * m;
    const rows = [["Polygons (COCO, 79 s)", 79, "--hot"], ["SAM-assisted, early (34 s)", 34, "--muted"], ["SAM-assisted, late (14 s)", 14, "--accent"], [`Verify only (${vr} s, assumed)`, vr, "--good"]];
    const svg = $("#svgAb"); svg.innerHTML = "";
    const x0 = 220, x1 = 600, lo = 0, hi = 7, sx = h => x0 + (Math.log10(Math.max(h, 1)) - lo) / (hi - lo) * (x1 - x0);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: sx(10 ** e), y1: 8, x2: sx(10 ** e), y2: 182, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: sx(10 ** e), y: 198, "text-anchor": "middle" }, e === 0 ? "1 h" : "10" + String(e).split("").map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]).join("")); }
    rows.forEach(([l, r, c], i) => {
      const h = masks * r / 3600, y = 12 + i * 44;
      txt(svg, { x: 8, y: y + 17 }, l);
      svgEl("rect", { x: x0, y, width: Math.max(2, sx(h) - x0), height: 26, rx: 3, fill: css(c), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: Math.min(sx(h) + 6, 606), y: y + 17 }, fmt(h) + " h");
    });
    txt(svg, { x: x0, y: 214 }, "annotator-hours, log scale");
    const hp = masks * 79 / 3600, hs = masks * 14 / 3600;
    $("#abRes").innerHTML = resCells([
      ["Masks", fmt(masks), `${N.toLocaleString("en-US")} images × ${m}`],
      ["Polygon cost", "$" + fmt(hp * cost), `${fmt(hp)} annotator-hours`],
      ["SAM-assisted cost", "$" + fmt(hs * cost), `${fmt(hs)} hours at 14 s per mask (${(79 / 14).toFixed(1)}× fewer)`],
      ["SA-1B at 14 s", "4.28 M h", "1.1 billion masks: why stage 3 was automatic"]
    ]);
  }
  function init() { ["#abI", "#abM", "#abC", "#abV"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Promptable segmentation", "Any prompt (points, box, mask; later text) → a valid mask, even when the prompt is ambiguous."],
  ["SAM architecture", "MAE ViT-H/16 image encoder (1024² → 64 × 64 × 256) + prompt encoder + 2-layer two-way transformer mask decoder."],
  ["Speed split", "Encoder once per image; prompt encoder + decoder ≈ 50 ms in a browser on CPU."],
  ["Ambiguity", "3 output masks + predicted IoU each; train with min loss over the 3; one mask (4th token) for multi-point prompts."],
  ["Loss", "Focal : Dice = 20 : 1; IoU head trained with MSE; 11 simulated interaction rounds per mask."],
  ["SA-1B", "11 M images, 1.1 B masks (~100 per image), 99.1% automatic; class-agnostic."],
  ["Data engine", "Assisted-manual (4.3 M masks, 34 → 14 s per mask) → semi-automatic (+5.9 M) → fully automatic (32 × 32 point grid)."],
  ["Filtering", "Predicted IoU + stability score (IoU of masks at logit thresholds ±δ) + NMS."],
  ["Zero-shot", "Single point on 23 datasets: better than RITM on 16."],
  ["SAM 2", "Hiera encoder + memory bank (6 recent + prompted frames, object pointers) + occlusion head; 3× fewer interactions; 6× faster on images."],
  ["SA-V", "50.9 K videos, 642.6 K masklets, 35.5 M masks."],
  ["SAM 3", "Noun-phrase / exemplar prompts → all instances; DETR detector + SAM 2 tracker on Perception Encoder; presence head; LVIS zero-shot mask AP 48.8 vs 38.5."]
];

/* ================= questions ================= */
const QS = [
  { id: "task", type: "single", diff: 1,
    stem: "<p>What does SAM's \"promptable segmentation\" task require?</p>",
    options: [
      ["A mask with a class label for every object in the image", "SAM is class-agnostic and prompt-driven."],
      ["A valid mask for any prompt (points, box, mask), where valid means a plausible object even if the prompt is ambiguous", "Correct."],
      ["A semantic segmentation map", "No classes."],
      ["Bounding boxes for prompts", "Outputs are masks."]
    ], correct: [1],
    explain: "Text prompts arrived with SAM 3's concept prompts." },
  { id: "three", type: "single", diff: 2,
    stem: "<p>Why does SAM output three masks for a single point?</p>",
    options: [
      ["To ensemble them into one", "They are alternatives."],
      ["A single point is ambiguous (subpart, part, whole object); three outputs let the model cover the plausible answers, ranked by a predicted IoU", "Correct."],
      ["One per color channel", "No."],
      ["For three scales of the image encoder", "One encoder pass."]
    ], correct: [1],
    explain: "During training only the lowest-loss of the three is backpropagated." },
  { id: "minloss", type: "single", diff: 3,
    stem: "<p>Why backpropagate only the minimum loss over the three predicted masks?</p>",
    options: [
      ["To save compute", "Not the reason."],
      ["If all three were trained toward the same target, they would collapse to the same answer, or each would blur the incompatible possibilities; the min lets each output specialize in one interpretation", "Correct: a multiple-choice loss."],
      ["Because the IoU head needs it", "The IoU head has its own MSE loss."],
      ["Because the targets are noisy", "Not the main reason."]
    ], correct: [1],
    explain: "The same idea appears in multiple-hypothesis prediction." },
  { id: "split", type: "single", diff: 2,
    stem: "<p>Why is SAM split into a heavy image encoder and a light prompt encoder/decoder?</p>",
    options: [
      ["Because transformers cannot take prompts as input", "They can."],
      ["The image embedding is computed once per image; every subsequent prompt only runs the light decoder (≈ 50 ms on CPU in a browser), making interaction feel instant", "Correct."],
      ["To allow training without images", "No."],
      ["Because the decoder runs on the GPU and the encoder on the CPU", "Typically the reverse."]
    ], correct: [1],
    explain: "Cost per image: T_E + n·T_D, with T_D ≪ T_E." },
  { id: "sa1b", type: "numeric", diff: 1,
    stem: "<p>SA-1B has about 1.1 billion masks on 11 million images. About how many masks per image is that?</p>",
    answer: 100, tol: 1, unit: "",
    mistakes: { 10: "1.1 × 10⁹ / 1.1 × 10⁷ = 100.", 1000: "Check the powers of ten: 10⁹ / 10⁷ = 100." },
    explain: "About 100 masks per image, far denser than COCO's ~7 instances per image." },
  { id: "engine", type: "order", diff: 2,
    stem: "<p>Put the stages of SAM's data engine in order.</p>",
    items: ["Assisted-manual: annotators click, SAM proposes, annotators refine", "Semi-automatic: confident masks pre-filled, annotators add the rest", "Fully automatic: 32 × 32 point grid, filtered by predicted IoU and stability"],
    start: [2, 0, 1],
    explain: "4.3 M masks → +5.9 M masks → 1.1 B masks." },
  { id: "stab", type: "single", diff: 2,
    stem: "<p>What is the stability score used to filter automatically generated masks?</p>",
    options: [
      ["The variance of the mask across augmentations", "Not SAM's definition."],
      ["The IoU between the masks obtained by thresholding the logits at +δ and −δ; masks whose boundary sits on a sharp logit edge barely change", "Correct."],
      ["The predicted IoU", "That's a separate filter."],
      ["The number of points that produced the mask", "No."]
    ], correct: [1],
    explain: "The released generator's default threshold is 0.95, with predicted IoU above 0.88." },
  { id: "hours", type: "numeric", diff: 2,
    stem: "<p>At 14 seconds per mask, about how many annotator-hours would 1.1 billion masks take? Answer in millions of hours, one decimal.</p>",
    answer: 4.3, tol: 0.06, unit: "M h",
    mistakes: { 15.4: "That's seconds × 10⁹ / 10⁹; convert seconds to hours: divide by 3,600.", 0.4: "Check the power of ten: 1.54 × 10¹⁰ s / 3,600 ≈ 4.3 × 10⁶ h." },
    explain: "1.1 × 10⁹ × 14 s = 1.54 × 10¹⁰ s ≈ 4.28 × 10⁶ hours." },
  { id: "sam2", type: "multi", diff: 2,
    stem: "<p>Which are part of SAM 2? Select all that apply.</p>",
    options: [
      ["A memory bank of recent frames and prompted frames, read by memory attention", "Correct."],
      ["An occlusion head predicting whether the object is visible in the current frame", "Correct."],
      ["Optical flow computed between frames", "Not used."],
      ["Object-pointer tokens stored alongside spatial memories", "Correct."],
      ["Text prompts", "Those came with SAM 3."]
    ], correct: [0, 1, 3],
    explain: "A single image is treated as a one-frame video." },
  { id: "sam3", type: "single", diff: 2,
    stem: "<p>What does SAM 3's presence head do?</p>",
    options: [
      ["Predicts mask quality per query", "That's per-query scoring."],
      ["Predicts whether the prompted concept occurs in the image at all, so recognition (global) is decoupled from localization (per query); final scores combine both", "Correct."],
      ["Tracks objects across frames", "That is the tracker."],
      ["Encodes the text prompt", "That's the text encoder."]
    ], correct: [1],
    explain: "It reduces false positives for concepts absent from the image." },
  { id: "agn", type: "single", diff: 1,
    stem: "<p>You need masks labeled with one of 40 product categories. Can you use SAM or SAM 2 alone?</p>",
    options: [
      ["Yes: SAM outputs class labels.", "SAM and SAM 2 are class-agnostic."],
      ["Not alone: they return class-agnostic masks. Pair them with a detector or classifier (e.g. boxes from an open-vocabulary detector as prompts), or use a concept-promptable model like SAM 3, and evaluate the combination", "Correct."],
      ["Yes, by thresholding the predicted IoU.", "IoU isn't a class."],
      ["No: SAM cannot be used commercially.", "Licensing is a separate question."]
    ], correct: [1],
    explain: "This is the Grounded-SAM pattern." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>An interactive labeling tool calls SAM like this and feels slow (about 0.5 s per click on a GPU). What should change?</p><pre>def on_click(image, points, labels):\n    predictor.set_image(image)          # runs the image encoder\n    masks, scores, _ = predictor.predict(point_coords=points, point_labels=labels)\n    return masks[scores.argmax()]</pre>",
    options: [
      ["Use a larger model.", "Slower."],
      ["Call set_image once per image (when it is opened) and reuse the cached embedding; each click then only runs the prompt encoder and mask decoder", "Correct."],
      ["Lower the input resolution to 256.", "Hurts quality; the real problem is recomputation."],
      ["Return all three masks.", "Doesn't address latency."]
    ], correct: [1],
    explain: "The encoder dominates; it should run once per image." },
  { id: "fail", type: "multi", diff: 2,
    stem: "<p>Where does zero-shot SAM commonly struggle? Select all that apply.</p>",
    options: [
      ["Thin structures and fine boundaries", "Correct."],
      ["Low-contrast medical images without fine-tuning", "Correct."],
      ["Large, well-defined everyday objects with a box prompt", "These are its strength."],
      ["Camouflaged or texture-defined objects", "Correct."],
      ["Images at 1024 × 1024 resolution", "That's its native input size."]
    ], correct: [0, 1, 3],
    explain: "Measure on your data; fine-tune decoders or use domain variants (e.g. MedSAM)." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["GrabCut", "RITM", "SAM", "SAM 2", "SAM 3"],
    start: [3, 0, 4, 2, 1],
    explain: "2004 → 2022 → 2023 → 2024 → 2025." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "sam", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain SAM: the task, the architecture, how it handles ambiguity, and how SA-1B was created.",
    model: `<ul>
<li><b>Task:</b> promptable segmentation: any prompt → a valid mask; enables zero-shot use and composition with other systems.</li>
<li><b>Architecture:</b> MAE-pretrained ViT-H image encoder (1024² → 64 × 64 × 256 embedding, once per image); prompt encoder (positional encodings + type embeddings for points/boxes; conv embedding for mask prompts); mask decoder: 2-layer two-way transformer, upsampling, per-token dynamic classifier; ~50 ms per prompt on CPU.</li>
<li><b>Ambiguity:</b> 3 masks per prompt with predicted IoU; training backprops the min loss; multi-point prompts use a single output.</li>
<li><b>Training:</b> focal:Dice 20:1, IoU head MSE, simulated interactive sequences (11 rounds).</li>
<li><b>Data engine:</b> assisted-manual (4.3 M masks, 34 → 14 s/mask, model retrained 6 times) → semi-automatic (+5.9 M, diversity) → fully automatic with a 32 × 32 point grid, filtering by predicted IoU, stability and NMS → 1.1 B masks on 11 M images.</li>
<li><b>Outcome:</b> class-agnostic, strong zero-shot masks; weaknesses: fine structures, domain shift, no semantics.</li>
</ul>`,
    must: ["Promptable task", "Encoder/decoder split", "Ambiguity handling", "Data engine stages"],
    nice: ["Loss details", "Numbers"],
    senior: ["Why the split enables products", "Filtering of automatic masks"],
    flags: ["Says SAM outputs classes", "Says SA-1B was fully human-labeled"],
    follow: ["How would you adapt SAM to CT scans?", "Why min loss?", "What is the stability score?"] },
  { id: "math", code: "M", label: "Derivation", diff: 2,
    prompt: "Write SAM's ambiguity-aware loss and the stability score, and estimate the cost of interactive versus automatic use with T_E for the encoder and T_D per prompt.",
    model: `<p><b>Loss:</b> L = min_k [20·focal(m̂_k, y) + Dice(m̂_k, y)] + Σ_k (ŝ_k − IoU(m̂_k, y))². The min over k lets outputs specialize; the IoU head learns to rank them.</p>
<p><b>Stability:</b> logits z; masks M₊ = {z > δ} ⊆ M₋ = {z > −δ}; stab = |M₊| / |M₋| = IoU(M₊, M₋). High when the logit map crosses zero steeply at the boundary.</p>
<p><b>Cost:</b> one image, n prompts: T = T_E + n T_D. Interactive labeling with 5 clicks: T_E + 5 T_D ≈ T_E. Automatic generation: 32 × 32 = 1,024 point prompts (batched) × 3 masks ≈ 3,000 candidates; decoder cost becomes significant but parallel; then filtering (IoU > 0.88, stability > 0.95) and NMS. Efficient variants reduce T_E (smaller encoders), which dominates interactive latency.</p>`,
    must: ["Min-over-masks loss + IoU head", "Stability definition", "Cost formula"],
    nice: ["Automatic generation counts", "Default thresholds"],
    senior: ["Where to optimize for deployment", "Batching prompts"],
    flags: ["Sums the three mask losses", "Defines stability via augmentations"],
    follow: ["How would you choose δ?", "What dominates latency on a phone?", "How to dedupe 3,000 candidates?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team built a pipeline: an open-vocabulary detector proposes boxes for 'crack', SAM turns them into masks, and the masks train a small production segmenter. In the field, the segmenter misses thin cracks and paints over textured surfaces. Diagnose.",
    model: `<ul>
<li><b>Teacher errors:</b> SAM's box-prompted masks for thin, low-contrast cracks are often too thick, fragmented or include texture; the student learns these errors. Audit a random sample of pseudo-labels against expert labels; measure pseudo-label IoU and boundary F.</li>
<li><b>Detector stage:</b> open-vocabulary detectors may miss thin cracks or fire on textures (false positives become positive training masks). Check precision/recall of the boxes separately.</li>
<li><b>Fixes:</b> human verification/correction on a stratified subset (model-assisted labeling with QA); fine-tune SAM's decoder (or use SAM-HQ-style refinement) on a few hundred expert masks; use point prompts along cracks; add hard negatives (textured surfaces without cracks); thin-structure-aware losses and evaluation (topology, boundary metrics) for the student.</li>
<li><b>Evaluation:</b> hold out expert-labeled field data; never evaluate only against pseudo-labels.</li>
</ul>`,
    must: ["Pseudo-label quality audit", "Separate detector vs SAM errors", "Expert-labeled evaluation set"],
    nice: ["Fine-tuning SAM decoder", "Hard negatives"],
    senior: ["Teacher-student error propagation", "QA process design"],
    flags: ["Trusts SAM masks as ground truth", "Only retrains the student longer"],
    follow: ["How many expert masks do you need?", "How would you prompt SAM for cracks?", "How do you measure annotation drift?"] },
  { id: "sys", code: "S", label: "System design", diff: 2,
    prompt: "Design a labeling system that uses SAM-family models to produce 2 million instance masks for a retail product dataset in three months.",
    model: `<ul>
<li><b>Budget:</b> polygons at ~79 s/mask → ~44,000 hours: infeasible. Target model-assisted clicking (~14 s) plus automatic pre-labels with verification (a few seconds), giving a few thousand hours.</li>
<li><b>Pipeline:</b> images → precompute embeddings server-side (cached) → pre-labels: detector boxes (or SAM 3 concept prompts per product category) → SAM masks → annotators accept, correct with clicks, or reject; class labels from the detector or annotator.</li>
<li><b>Quality:</b> gold set with expert masks; per-annotator and per-category agreement; stability/IoU thresholds tuned on pilot data; sampling-based audits; track correction rates.</li>
<li><b>Iteration:</b> fine-tune the decoder and detector on corrected masks every few weeks (data engine), raising acceptance rates.</li>
<li><b>Infra:</b> GPU encoder service, browser decoder for latency, versioned datasets, label provenance (human vs model), licensing checks.</li>
<li><b>Risks:</b> systematic model biases (thin parts, reflective packaging), class confusion, drift; measure with stratified audits.</li>
</ul>`,
    must: ["Throughput/budget arithmetic", "Model-in-the-loop pipeline", "QA and gold set"],
    nice: ["Embedding caching", "Iterative fine-tuning"],
    senior: ["Provenance and licensing", "Bias auditing"],
    flags: ["No human verification", "No budget estimate"],
    follow: ["How do you decide the acceptance threshold?", "How do you detect annotator over-acceptance?", "When would you stop fine-tuning the assistant?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l07",
  setup() {
    Pr.init(); Ab.init();
    Course.onTheme(() => { Pr.render(); Ab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
