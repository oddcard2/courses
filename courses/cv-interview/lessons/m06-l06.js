/* Lesson 6.6 · Feature Pyramid Networks */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");

/* ================= level explorer ================= */
const Lv = (function () {
  const LEVELS = [2, 3, 4, 5, 6];
  function render() {
    const v = +$("#lvS").value, size = Math.round(8 * Math.pow(80, v / 100));
    $("#lvSOut").textContent = size;
    const k = Math.max(2, Math.min(5, Math.floor(4 + Math.log2(size / 224))));
    let ak = 2, best = Infinity; LEVELS.forEach(l => { const d = Math.abs(Math.log2(size / (32 * Math.pow(2, l - 2)))); if (d < best) { best = d; ak = l; } });
    const svg = $("#svgLv"); svg.innerHTML = "";
    /* architecture */
    const rowY = l => 270 - (l - 2) * 52, bw = l => 100 - (l - 2) * 16;
    [2, 3, 4, 5].forEach(l => {
      const y = rowY(l), w = bw(l);
      svgEl("rect", { x: 70 - w / 2, y: y - 14, width: w, height: 28, rx: 4, fill: css("--sunk"), stroke: css("--muted") }, svg);
      txt(svg, { x: 70, y: y + 4, "text-anchor": "middle" }, `C${l}`);
      if (l < 5) { svgEl("line", { x1: 70, y1: y - 14, x2: 70, y2: rowY(l + 1) + 14, stroke: css("--muted"), "stroke-width": 1.2 }, svg); }
      svgEl("line", { x1: 70 + w / 2, y1: y, x2: 230 - bw(l) / 2, y2: y, stroke: css("--accent"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    });
    txt(svg, { x: 150, y: rowY(2) + 26, "text-anchor": "middle" }, "1×1 lateral");
    LEVELS.forEach(l => {
      const y = l === 6 ? rowY(5) - 52 : rowY(l), w = l === 6 ? 40 : bw(l), on = l === k;
      svgEl("rect", { x: 230 - w / 2, y: y - 14, width: w, height: 28, rx: 4, fill: css(on ? "--hot" : "--accent-soft"), "fill-opacity": on ? 0.35 : 1, stroke: css(on ? "--hot" : "--accent"), "stroke-width": on ? 2.5 : 1 }, svg);
      txt(svg, { x: 230, y: y + 4, "text-anchor": "middle", class: "ks-t" }, `P${l}`);
      if (l < 5) svgEl("line", { x1: 230, y1: rowY(l + 1) + 14, x2: 230, y2: y - 14, stroke: css("--accent"), "stroke-width": 1.2 }, svg);
    });
    svgEl("line", { x1: 230, y1: rowY(5) - 14, x2: 230, y2: rowY(5) - 38, stroke: css("--accent"), "stroke-width": 1.2 }, svg);
    txt(svg, { x: 70, y: 316, "text-anchor": "middle" }, "bottom-up");
    txt(svg, { x: 230, y: 316, "text-anchor": "middle" }, "top-down (2× up)");
    /* per-level cells */
    const X0 = 320, CELL = 13;
    txt(svg, { x: X0, y: 20, class: "ks-t" }, "Object on each level's grid");
    LEVELS.forEach((l, i) => {
      const s = Math.pow(2, l), cells = size / s, y = 42 + i * 56;
      const tag = (l === k ? " ← RoI level" : "") + (l === ak ? " ← anchor level" : "");
      txt(svg, { x: X0, y: y }, `P${l} · stride ${s} · anchor ${32 * Math.pow(2, l - 2)}² · ${cells >= 1 ? cells.toFixed(1) : cells.toFixed(2)} cells${tag}`).setAttribute("fill", css(l === k || l === ak ? "--hot" : "--ink"));
      const n = Math.min(24, Math.max(1, Math.ceil(cells)));
      for (let c = 0; c < n; c++) svgEl("rect", { x: X0 + c * CELL, y: y + 8, width: CELL - 1, height: CELL - 1, fill: css("--sunk"), stroke: css("--line"), "stroke-width": 0.5 }, svg);
      svgEl("rect", { x: X0, y: y + 10, width: Math.min(24, cells) * CELL, height: CELL - 5, rx: 2, fill: css("--accent"), "fill-opacity": 0.7 }, svg);
      if (cells > 24) txt(svg, { x: X0 + 24 * CELL + 4, y: y + 19 }, "…");
    });
    const sk = Math.pow(2, k);
    $("#lvRes").innerHTML = resCells([
      ["RoI level", `P${k}`, `⌊4 + log₂(${size}/224)⌋ = ${Math.floor(4 + Math.log2(size / 224))}${Math.floor(4 + Math.log2(size / 224)) !== k ? `, clamped to ${k}` : ""}`],
      ["Anchor level", `P${ak}`, `anchor scale ${32 * Math.pow(2, ak - 2)} px closest to ${size} px`],
      ["Object at RoI level", `${(size / sk).toFixed(1)} cells`, `each of the 7 × 7 pooling bins spans ${(size / sk / 7).toFixed(2)} cells`]
    ]);
  }
  function init() { $("#lvS").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= cost calculator ================= */
const Pc = (function () {
  const CH = { 2: 256, 3: 512, 4: 1024, 5: 2048 };
  let py = 2;
  function render() {
    const H = +$("#pcH").value, W = Math.round(H * 5 / 3), useP2 = $("#pcP2").checked;
    $("#pcHOut").textContent = H;
    const back = 4.1e9 * H * W / (224 * 224);
    let lat = 0, out = 0; const per = [];
    [2, 3, 4, 5].forEach(l => {
      if (l === 2 && !useP2) return;
      const s = Math.pow(2, l), hw = Math.ceil(H / s) * Math.ceil(W / s), a = hw * CH[l] * 256, b = hw * 9 * 256 * 256;
      lat += a; out += b; per.push([l, a + b]);
    });
    const fpn = lat + out, sum = [1, 1.0 + 0.5625 + 1.5625, 0.25 + 0.5625 + 1 + 1.5625 + 2.25][py];
    let anchors = 0; [2, 3, 4, 5, 6].forEach(l => { if (l === 2 && !useP2) return; anchors += 3 * Math.ceil(H / Math.pow(2, l)) * Math.ceil(W / Math.pow(2, l)); });
    const p2a = useP2 ? 3 * Math.ceil(H / 4) * Math.ceil(W / 4) : 0;
    const svg = $("#svgPc"); svg.innerHTML = "";
    const rows = [["Backbone, 1 pass", back, "--muted"], ["Backbone + FPN", back + fpn, "--accent"], [`Image pyramid (${[1, 3, 5][py]} scale${py ? "s" : ""})`, back * sum, "--hot"]];
    const mx = Math.max(...rows.map(r => r[1])), x0 = 190, x1 = 600;
    rows.forEach(([l, v, c], i) => {
      const y = 20 + i * 50;
      txt(svg, { x: 8, y: y + 17 }, l);
      svgEl("rect", { x: x0, y, width: Math.max(2, v / mx * (x1 - x0)), height: 26, rx: 3, fill: css(c), "fill-opacity": 0.8 }, svg);
      if (i === 1) svgEl("rect", { x: x0 + back / mx * (x1 - x0), y, width: fpn / mx * (x1 - x0), height: 26, fill: css("--good"), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: x0 + v / mx * (x1 - x0) + 6, y: y + 17 }, (v / 1e9).toFixed(0) + " G");
    });
    txt(svg, { x: x0, y: 190 }, "green: FPN lateral + 3×3 output convolutions");
    $("#pcRes").innerHTML = resCells([
      ["Input", `${H} × ${W}`, `backbone ≈ ${(back / 1e9).toFixed(0)} G multiply–adds`],
      ["FPN overhead", `${(fpn / 1e9).toFixed(1)} G`, `${(100 * fpn / back).toFixed(0)}% of the backbone · ${per.map(([l, c]) => `P${l} ${(c / 1e9).toFixed(1)}`).join(", ")}`],
      ["Image pyramid", `${sum.toFixed(3)}×`, "Σ s² times one backbone pass"],
      ["Anchors (3 per position)", anchors.toLocaleString("en-US"), useP2 ? `${(100 * p2a / anchors).toFixed(0)}% of them on P2` : "P3–P6 only"]
    ]);
  }
  function init() { segInit("pcP", py, v => { py = v; render(); }); $("#pcH").addEventListener("input", render); $("#pcP2").addEventListener("change", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["The scale problem", "Deep maps: semantics, coarse. Shallow maps: resolution, weak semantics. FPN gives every level both."],
  ["FPN merge", "M_l = 1×1(C_l) + Up2×(M_l+1); P_l = 3×3(M_l); 256 channels; P6 = stride-2 subsample of P5."],
  ["Why 3×3 after merge", "Reduces aliasing from nearest-neighbor upsampling."],
  ["Levels and strides", "P2–P6 at strides 4, 8, 16, 32, 64; anchors 32², 64², 128², 256², 512² × 3 ratios."],
  ["RoI level rule", "k = ⌊4 + log₂(√(wh)/224)⌋, clamped to 2–5. 224 → P4, 112 → P3, 448 → P5."],
  ["Shared heads", "One RPN head and one RoI head across all levels; works because levels share semantics and channels."],
  ["FPN results", "Faster R-CNN R101-FPN: 36.2 AP COCO test-dev; RPN AR@1k +8.0 (+12.9 small); ~6 fps."],
  ["Image pyramid cost", "Σ s²: scales {0.5…1.5} in steps of 0.25 → 5.625× one pass."],
  ["P2 dominates", "800 × 1333: P2 has 200,400 of ~267,000 anchors (3 per position)."],
  ["SSD vs FPN", "SSD predicts from raw backbone layers (weak high-res semantics); FPN adds a top-down path."],
  ["PANet", "Adds a bottom-up path after FPN to shorten the route from fine features upward; adaptive pooling over levels."],
  ["BiFPN", "Bidirectional, repeated, weighted fusion: O = Σ w_i I_i / (ε + Σ w_j), w ≥ 0."]
];

/* ================= questions ================= */
const QS = [
  { id: "why", type: "single", diff: 1,
    stem: "<p>What problem does FPN's top-down pathway solve compared with SSD's use of backbone layers?</p>",
    options: [
      ["It reduces the number of parameters.", "It adds parameters."],
      ["SSD's high-resolution layers are shallow and semantically weak; the top-down path injects strong semantics from deep layers into every high-resolution level.", "Correct."],
      ["It removes the need for anchors.", "FPN still uses anchors in RPN and RetinaNet."],
      ["It makes the backbone faster.", "The backbone is unchanged."]
    ], correct: [1],
    explain: "Lateral connections keep precise localization from the bottom-up maps." },
  { id: "parts", type: "multi", diff: 2,
    stem: "<p>Which are parts of the original FPN? Select all that apply.</p>",
    options: [
      ["1×1 lateral convolutions reducing backbone channels to 256", "Correct."],
      ["2× nearest-neighbor upsampling in the top-down path", "Correct."],
      ["A 3×3 convolution after each merge", "Correct: reduces upsampling aliasing."],
      ["Concatenation of all levels into one tensor", "Levels are merged by addition and kept separate."],
      ["ReLU after every FPN convolution", "The paper used no nonlinearities in these extra layers."]
    ], correct: [0, 1, 2],
    explain: "P6 is added as a stride-2 subsampling of P5 for the RPN." },
  { id: "roi", type: "numeric", diff: 1,
    stem: "<p>Using FPN's rule k = ⌊4 + log₂(√(wh)/224)⌋, which level (the number k) does a 112 × 112 RoI go to?</p>",
    answer: 3, tol: 0.1, unit: "",
    mistakes: { 4: "That is for a 224-pixel RoI. Halving the size subtracts 1.", 5: "Smaller objects go to finer (lower-numbered) levels." },
    explain: "log₂(112/224) = −1, so k = 3: P3, at stride 8." },
  { id: "roi2", type: "numeric", diff: 2,
    stem: "<p>A RoI of 40 × 90 pixels: which level k does FPN's rule assign (after clamping to 2–5)?</p>",
    answer: 2, tol: 0.1, unit: "",
    mistakes: { 3: "√(40 × 90) = 60; log₂(60/224) ≈ −1.9; 4 − 1.9 = 2.1, floor = 2." },
    explain: "√(wh) = 60 px → k = ⌊4 + log₂(0.268)⌋ = ⌊2.10⌋ = 2." },
  { id: "anc", type: "single", diff: 2,
    stem: "<p>How are anchors distributed in FPN's RPN?</p>",
    options: [
      ["All 15 scale/ratio combinations on every level", "Each level gets one scale."],
      ["One anchor scale per level (32² on P2 up to 512² on P6) with three aspect ratios, and one head shared across levels", "Correct."],
      ["Anchors only on P2", "All levels are used."],
      ["No anchors; FPN is anchor-free", "The RPN still uses anchors."]
    ], correct: [1],
    explain: "Scale is handled by the level; ratios by the anchors." },
  { id: "ar", type: "single", diff: 2,
    stem: "<p>What did FPN do to the RPN's average recall at 1,000 proposals on COCO?</p>",
    options: [
      ["Nothing measurable", "It improved substantially."],
      ["Improved it by 8.0 points overall and 12.9 points for small objects", "Correct."],
      ["Reduced it slightly but improved precision", "No."],
      ["Improved it only for large objects", "The largest gain was for small objects."]
    ], correct: [1],
    explain: "Better proposals for small objects translate into better final AP_S." },
  { id: "p2", type: "numeric", diff: 2,
    stem: "<p>For an 800 × 1333 input, how many anchors does FPN's P2 level have with 3 anchors per position (stride 4, ceil division)?</p>",
    answer: 200400, tol: 0.5, unit: "",
    mistakes: { 66800: "That is the number of positions (200 × 334); multiply by 3.", 50100: "That is P3 (stride 8)." },
    explain: "⌈800/4⌉ × ⌈1333/4⌉ × 3 = 200 × 334 × 3 = 200,400: three quarters of all anchors." },
  { id: "pyr", type: "numeric", diff: 2,
    stem: "<p>An image pyramid runs the backbone at scales 0.5, 0.75, 1, 1.25 and 1.5. How many times the cost of a single pass at scale 1 is that? Three decimals.</p>",
    answer: 5.625, tol: 0.005, unit: "×",
    mistakes: { 5: "Cost scales with pixels: square each scale.", 4.5: "That would be with a different scale set; compute 0.25 + 0.5625 + 1 + 1.5625 + 2.25." },
    explain: "Σ s² = 0.25 + 0.5625 + 1 + 1.5625 + 2.25 = 5.625." },
  { id: "shared", type: "single", diff: 2,
    stem: "<p>Why can FPN share one head (same weights) across all pyramid levels?</p>",
    options: [
      ["Because all levels have the same resolution.", "Resolutions differ by powers of 2."],
      ["Because every level has the same number of channels and, thanks to the top-down path, similarly high-level semantics; scale is handled by which level an object is assigned to.", "Correct."],
      ["Because heads have no parameters.", "They do."],
      ["Because levels are concatenated.", "They are separate."]
    ], correct: [1],
    explain: "Using separate heads per level gave similar accuracy in the paper; sharing reduces parameters." },
  { id: "pan", type: "single", diff: 2,
    stem: "<p>What did PANet add to FPN?</p>",
    options: [
      ["A second top-down path", "It added a bottom-up path."],
      ["A bottom-up path augmentation after FPN, shortening the route for low-level localization information to reach the top levels, plus adaptive pooling of RoI features from all levels", "Correct."],
      ["Learned weights for fusion", "That is BiFPN."],
      ["Deformable convolutions", "No."]
    ], correct: [1],
    explain: "YOLOv4/v5 necks use PAN-style paths; EfficientDet's BiFPN generalizes the idea." },
  { id: "small", type: "single", diff: 1,
    stem: "<p>On which pyramid level are small objects mainly detected?</p>",
    options: [
      ["P5 or P6", "Those are for large objects."],
      ["The finest levels, P2–P3, which have small strides and small anchors", "Correct."],
      ["Whichever level has the highest score", "Assignment is by size."],
      ["All levels equally", "No."]
    ], correct: [1],
    explain: "That is also where most anchors and head compute are spent." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This FPN top-down step crashes for some input sizes (e.g. 801 × 1333) with a shape mismatch. Why, and what is the fix?</p><pre>p5 = self.lat5(c5)\np4 = self.lat4(c4) + F.interpolate(p5, scale_factor=2, mode=\"nearest\")\np3 = self.lat3(c3) + F.interpolate(p4, scale_factor=2, mode=\"nearest\")</pre>",
    options: [
      ["mode must be 'bilinear'.", "Mode doesn't fix shapes."],
      ["With odd sizes, strided convolutions round up (e.g. 51 → 26), so doubling the coarser map gives 52 instead of 51. Upsample to the lateral map's exact size: F.interpolate(p5, size=c4_lat.shape[-2:], mode='nearest'), or pad inputs to a multiple of 32.", "Correct."],
      ["The lateral convolutions should be 3×3.", "They are 1×1; unrelated."],
      ["scale_factor should be 0.5.", "That would downsample."]
    ], correct: [1],
    explain: "Detectron2 and MMDetection pad images to a multiple of 32 (size divisibility) for this reason." },
  { id: "bifpn", type: "single", diff: 2,
    stem: "<p>How does BiFPN's weighted fusion differ from FPN's merge?</p>",
    options: [
      ["It concatenates inputs.", "It still sums them."],
      ["It learns a non-negative weight per input (normalized by their sum) instead of adding inputs with equal weight, and repeats bidirectional fusion several times.", "Correct."],
      ["It uses attention between all pixels.", "No."],
      ["It removes lateral connections.", "It keeps and extends them."]
    ], correct: [1],
    explain: "Fast normalized fusion avoids the cost of a softmax over weights." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Deformable part models on image pyramids", "SSD", "FPN", "PANet", "EfficientDet (BiFPN)"],
    start: [2, 4, 0, 3, 1],
    explain: "2008 → December 2015 → December 2016 → March 2018 → November 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how FPN works and why it improves small-object detection compared with a single-scale Faster R-CNN and with SSD.",
    model: `<ul>
<li><b>Bottom-up:</b> backbone stages C2–C5 (strides 4–32) with increasing semantics and decreasing resolution.</li>
<li><b>Top-down + lateral:</b> start from C5 (1×1 → 256 ch); repeatedly upsample 2× (nearest) and add the 1×1-projected next finer backbone map; 3×3 conv on each sum to get P2–P5; P6 by subsampling.</li>
<li><b>Use:</b> RPN with one anchor scale per level and a shared head; RoIs assigned to levels by size (k = ⌊4 + log₂(√wh/224)⌋) and pooled with a shared RoI head.</li>
</ul>
<p><b>Why small objects improve:</b> vs single-scale stride 16: small objects get features from P2/P3 (stride 4/8) where they span several cells, with anchors of matching size, so RoI pooling has real spatial detail. Vs SSD: SSD's high-res maps come from shallow layers with weak semantics; FPN's P2/P3 receive deep semantics via the top-down path while keeping resolution from the laterals. Evidence: RPN AR@1k +8.0 (+12.9 small), Faster R-CNN 36.2 AP on COCO.</p>
<p><b>Cost:</b> moderate extra compute (dominated by the 3×3 conv on P2), far cheaper than image pyramids (~5.6× for 5 scales).</p>`,
    must: ["Bottom-up/top-down/lateral structure", "Level assignment for anchors and RoIs", "Why it helps small objects vs both baselines"],
    nice: ["Reported AR/AP gains", "Cost comparison with image pyramids"],
    senior: ["Shared heads rationale", "P2 cost trade-off"],
    flags: ["Says FPN concatenates all levels", "Claims FPN removes the need for anchors"],
    follow: ["Why add instead of concatenate?", "When would you drop P2?", "How does PANet extend FPN?"] },
  { id: "calc", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive FPN's RoI level-assignment rule from the analogy with image pyramids, and compute the levels for RoIs of 30, 224 and 600 pixels.",
    model: `<p><b>Analogy:</b> a single-scale detector on stride-16 features (P4) was designed for ImageNet-like objects (~224 px). In an image pyramid, an object half the size would be processed at 2× image scale, i.e. its features come from a map with half the effective stride. In a feature pyramid, the equivalent is to move one level finer per halving of object size: level = k₀ + log₂(size/224), with k₀ = 4 for 224 px. Flooring gives an integer level; clamping to available levels (2–5).</p>
<p><b>Examples:</b></p>
<ul>
<li>30 px: log₂(30/224) ≈ −2.90 → 4 − 2.90 = 1.10 → floor 1 → clamp to <b>P2</b>.</li>
<li>224 px: 4 + 0 = <b>P4</b>.</li>
<li>600 px: log₂(600/224) ≈ 1.42 → 5.42 → floor 5 → <b>P5</b> (P6 not used for RoIs).</li>
</ul>
<p><b>Consequence:</b> the 7×7 pooling grid covers roughly the same number of cells across sizes (an object between 112 and 224 px at P3 spans ~14–28 cells at stride 8), so pooled features have consistent detail. Hard boundaries create discontinuities (a 223 vs 224 px object uses different levels); PANet's adaptive pooling over all levels softens this.</p>`,
    must: ["Image-pyramid analogy", "Formula with k₀ = 4 and 224", "Correct three examples with clamping"],
    nice: ["Consistent cells per bin argument", "Boundary discontinuity"],
    senior: ["PANet adaptive pooling as remedy", "Choice of canonical size"],
    flags: ["Assigns large objects to fine levels", "Forgets clamping"],
    follow: ["What happens to a 2,000-px object?", "Would you change k₀ for a dataset of small objects?", "How do one-stage detectors assign levels?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After adding FPN to your detector, GPU memory grows by 2 GB and latency by 40%, but AP improves only slightly on your dataset of mostly large industrial parts. What do you do?",
    model: `<ul>
<li><b>Analyze sizes:</b> if most objects are large, P2 (and maybe P3) contribute little but dominate memory and compute (P2 has 4× the positions of P3; its 3×3 conv and head run on the largest map).</li>
<li><b>Drop fine levels:</b> use P3–P6 or P4–P6 (as RetinaNet does from P3), reassign anchors/RoIs accordingly; check AP by size.</li>
<li><b>Lower input resolution:</b> large objects tolerate smaller inputs; re-tune anchors.</li>
<li><b>Lighter neck:</b> fewer channels (128 instead of 256), depthwise 3×3 output convs, or a single-level detector if scale variation is small.</li>
<li><b>Measure on target hardware:</b> profile neck vs head vs backbone; consider INT8/TensorRT.</li>
<li><b>Keep FPN benefits where they matter:</b> if small defects matter, maybe keep P2 only for a defect class or use a separate high-res head.</li>
</ul>`,
    must: ["Object-size analysis", "Drop unnecessary fine levels", "Profile cost per component"],
    nice: ["Resolution and channel reduction", "Size-binned AP check"],
    senior: ["Trade-off tied to product requirements (small defects)", "Alternatives (single-level, lighter neck)"],
    flags: ["Keeps all levels by default", "Adds BiFPN to fix cost"],
    follow: ["How would you reassign anchors after dropping P2?", "What is the memory of P2 features at 1333×800?", "When is a single-level detector enough?"] },
  { id: "necks", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare image pyramids, SSD-style feature hierarchies, FPN, PANet and BiFPN as ways to handle scale.",
    model: `<ul>
<li><b>Image pyramid:</b> run the whole network on several image scales. Strong scale coverage, consistent features; cost Σ s² (≈5.6× for 5 scales); used mainly at test time (multi-scale testing) or in SNIP-style training.</li>
<li><b>SSD hierarchy:</b> predict from several backbone layers. Free; but early layers lack semantics → weak small-object detection.</li>
<li><b>FPN:</b> top-down + lateral, predictions at all levels; strong semantics at all resolutions; moderate cost; standard default.</li>
<li><b>PANet:</b> FPN + bottom-up path aggregation (short path from fine to coarse levels) + adaptive feature pooling over all levels; better localization (instance segmentation); more compute.</li>
<li><b>BiFPN:</b> repeated bidirectional cross-scale connections with learned normalized weights, scaled with the model (EfficientDet); best accuracy per FLOP but more memory traffic and less GPU-friendly.</li>
</ul>
<p><b>Choice:</b> FPN as a baseline; PAN-style for real-time YOLO necks; BiFPN for FLOP-constrained settings; image pyramids/tiling for extreme scale ranges or tiny objects.</p>`,
    must: ["Mechanism of each", "Cost/benefit of each", "When to use which"],
    nice: ["Image pyramid cost formula", "Adaptive pooling in PANet"],
    senior: ["Hardware efficiency of fusion-heavy necks", "Tiling as practical alternative"],
    flags: ["Thinks SSD has a top-down path", "Says BiFPN is always fastest"],
    follow: ["Why might BiFPN be slow on GPU despite few FLOPs?", "How does SNIP train with image pyramids?", "What neck do YOLO models use?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l06",
  setup() {
    Lv.init(); Pc.init();
    Course.onTheme(() => { Lv.render(); Pc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
