/* Lesson 7.4 · Context and receptive field */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");

/* ================= dilated coverage ================= */
const Dl = (function () {
  const PRESETS = [[1, 1, 1], [2, 2, 2], [1, 2, 4], [1, 2, 5], [3, 3, 3]];
  let pi = 1, shade = 0;
  function counts(rates) {
    let c = new Map([[0, 1]]);
    rates.forEach(r => { const n = new Map(); c.forEach((v, d) => [-r, 0, r].forEach(k => n.set(d + k, (n.get(d + k) || 0) + v))); c = n; });
    return c;
  }
  function render() {
    const rates = PRESETS[pi], c1 = counts(rates), R = rates.reduce((a, b) => a + b, 0), size = 2 * R + 1;
    const svg = $("#svgDl"); svg.innerHTML = "";
    const CS = Math.min(14, 270 / size), x0 = 10, y0 = 20;
    let mx = 0; c1.forEach(v => { mx = Math.max(mx, v); });
    let reached = 0;
    const g = svgEl("g", {}, svg);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const v = (c1.get(i) || 0) * (c1.get(j) || 0); if (v) reached++;
      const op = v ? (shade ? 0.12 + 0.88 * v / (mx * mx) : 0.75) : 0;
      svgEl("rect", { x: x0 + (j + R) * CS, y: y0 + (i + R) * CS, width: CS - 0.5, height: CS - 0.5, fill: v ? css("--accent") : css("--sunk"), "fill-opacity": v ? op.toFixed(3) : 1 }, g);
    }
    svgEl("rect", { x: x0 + R * CS, y: y0 + R * CS, width: CS - 0.5, height: CS - 0.5, fill: "none", stroke: css("--hot"), "stroke-width": 2 }, svg);
    txt(svg, { x: x0, y: 12 }, `receptive field ${size} × ${size}`);
    const px = 330, pw = 300, ph = 200, py = 40, bw = pw / size;
    txt(svg, { x: px, y: 28 }, "middle row: paths from each input");
    svgEl("rect", { x: px, y: py, width: pw, height: ph, fill: "none", stroke: css("--line") }, svg);
    for (let j = -R; j <= R; j++) { const v = (c1.get(j) || 0) * (c1.get(0) || 0); svgEl("rect", { x: px + (j + R) * bw, y: py + ph - ph * v / (mx * mx), width: Math.max(0.6, bw - 1), height: ph * v / (mx * mx), fill: css("--accent"), "fill-opacity": 0.8 }, svg); }
    txt(svg, { x: px, y: py + ph + 16 }, `−${R}`); txt(svg, { x: px + pw, y: py + ph + 16, "text-anchor": "end" }, `+${R}`);
    const cov = reached / (size * size);
    $("#dlRes").innerHTML = resCells([
      ["Rates", rates.join(", "), "three 3 × 3 layers, stride 1"],
      ["Receptive field", `${size} × ${size}`, "1 + 2 Σ r"],
      ["Coverage", (100 * cov).toFixed(0) + "%", cov < 1 ? "gaps: gridding" : "every pixel in the window is reached"],
      ["Center weight", `${(100 * (c1.get(0) || 0) ** 2 / [...c1.values()].reduce((a, b) => a + b, 0) ** 2).toFixed(2)}%`, "share of all paths that start at the central input"]
    ]);
  }
  function init() { segInit("dlP", pi, v => { pi = v; render(); }); segInit("dlS", shade, v => { shade = v; render(); }); render(); }
  return { init, render };
})();

/* ================= valid weights ================= */
const Vw = (function () {
  const frac = (N, r) => ((1 + 2 * Math.max(0, N - r) / N) / 3) ** 2;
  function render() {
    const N = +$("#vwN").value, r = +$("#vwR").value; $("#vwNOut").textContent = N; $("#vwROut").textContent = r;
    const svg = $("#svgVw"); svg.innerHTML = "";
    const X0 = 50, X1 = 330, Y0 = 230, Y1 = 20, RM = 80, sx = v => X0 + v / RM * (X1 - X0), sy = v => Y0 - v * (Y0 - Y1);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: X0, y1: sy(v), x2: X1, y2: sy(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end" }, v.toFixed(2)); });
    [0, 20, 40, 60, 80].forEach(v => txt(svg, { x: sx(v), y: Y0 + 16, "text-anchor": "middle" }, String(v)));
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 34, "text-anchor": "middle" }, "atrous rate");
    txt(svg, { x: X0 - 6, y: 12 }, "valid fraction");
    svgEl("line", { x1: X0, y1: sy(1 / 9), x2: X1, y2: sy(1 / 9), stroke: css("--muted"), "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X0 + 4, y: sy(1 / 9) + 14 }, "1/9: only the center tap");
    let d = ""; for (let k = 1; k <= RM; k++) d += (k === 1 ? "M" : "L") + sx(k).toFixed(1) + "," + sy(frac(N, k)).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2.4 }, svg);
    [6, 12, 18, 24, 36].forEach(k => svgEl("circle", { cx: sx(k), cy: sy(frac(N, k)), r: 3.5, fill: css("--hot") }, svg));
    svgEl("circle", { cx: sx(r), cy: sy(frac(N, r)), r: 6, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    /* map view */
    const M0x = 440, M0y = 24, MS = 220, sc = MS / N;
    svgEl("rect", { x: M0x, y: M0y, width: MS, height: MS, fill: css("--sunk"), stroke: css("--line") }, svg);
    const drawK = (cx, cy, col) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const x = cx + a * r, y = cy + b * r, ins = x >= 0 && x < N && y >= 0 && y < N;
        const X = M0x + (x + 0.5) * sc, Y = M0y + (y + 0.5) * sc;
        if (X < M0x - 26 || X > 676 || Y < 4 || Y > 266) continue;
        svgEl("circle", { cx: X, cy: Y, r: 4.5, fill: ins ? css(col) : "none", stroke: css(col), "stroke-width": 1.6 }, svg);
      }
    };
    drawK(Math.floor(N / 2), Math.floor(N / 2), "--accent");
    drawK(2, 2, "--hot");
    const corner = [-1, 0, 1].map(a => (2 + a * r >= 0 && 2 + a * r < N) ? 1 : 0).reduce((s, v) => s + v, 0) ** 2;
    const center = [-1, 0, 1].map(a => (Math.floor(N / 2) + a * r >= 0 && Math.floor(N / 2) + a * r < N) ? 1 : 0).reduce((s, v) => s + v, 0) ** 2;
    $("#vwRes").innerHTML = resCells([
      ["Average valid weights", (100 * frac(N, r)).toFixed(0) + "%", `rate ${r} on ${N} × ${N}`],
      ["At the center", `${center} of 9`, "blue taps"],
      ["Near the corner", `${corner} of 9`, "orange taps (position 2, 2)"],
      ["Kernel span", `${2 * r + 1} px`, 2 * r + 1 > N ? "wider than the map" : `${(100 * (2 * r + 1) / N).toFixed(0)}% of the map width`]
    ]);
  }
  function init() { ["#vwN", "#vwR"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Atrous convolution", "Kernel taps spaced r apart: y[i] = Σ x[i + rk] w[k]. Same weights and cost, span 2r + 1 for 3 × 3."],
  ["Keeping resolution", "Remove a stage's stride and double its dilation; pretrained filters still fit. OS 16: last stage r = 2; OS 8: r = 2, 4."],
  ["Receptive field", "Stride-1 stack: R = 1 + (K − 1) Σ r_l; rates 1, 2, 4, … grow it exponentially."],
  ["Gridding", "Rates with a common factor g reach only 1/g² of the window; use HDC rates like 1, 2, 5."],
  ["ASPP (v3)", "1 × 1 + three 3 × 3 at rates 6, 12, 18 (OS 16) + image pooling; 256 ch + BN; concat + 1 × 1."],
  ["Why image pooling", "Large rates on small maps put taps in padding; at r ≥ N a 3 × 3 kernel degenerates to 1 × 1."],
  ["PSPNet", "Average-pool to 1, 2, 3, 6 bins, 1 × 1 conv to C/4, upsample, concat. Global + regional context; 85.4 VOC."],
  ["DeepLabv3+", "ASPP + decoder: 4× up, concat stride-4 features (48 ch), two 3 × 3 convs, 4× up. 89.0 VOC (JFT), 82.1 Cityscapes."],
  ["DeepLab lineage", "v1 (atrous + CRF, 71.6) → v2 (ASPP, 79.7) → v3 (ASPP + image pooling, no CRF, 85.7) → v3+ (decoder)."],
  ["OS cost", "ResNet-101: OS 8 ≈ 3.5× the backbone cost of OS 16 (conv4 ×4, conv5 ×16 vs ×4)."],
  ["Effective RF", "Roughly Gaussian, much smaller than the theoretical receptive field (Luo et al. 2016)."],
  ["Learned context", "Non-local/OCR attention, HRNet (parallel high-res streams), SegFormer (transformer + MLP decoder)."]
];

/* ================= questions ================= */
const QS = [
  { id: "def", type: "single", diff: 1,
    stem: "<p>What does a 3 × 3 convolution with dilation rate 4 do?</p>",
    options: [
      ["It uses a 9 × 9 kernel with 81 weights.", "Still 9 weights."],
      ["It applies the same 9 weights to inputs spaced 4 pixels apart, spanning 9 × 9 pixels at the cost of a 3 × 3 convolution", "Correct."],
      ["It downsamples the input by 4.", "Stride is unchanged."],
      ["It repeats the convolution 4 times.", "No."]
    ], correct: [1],
    explain: "Span = r(K − 1) + 1 = 9." },
  { id: "rf", type: "numeric", diff: 1,
    stem: "<p>Three stride-1 3 × 3 convolutions with rates 1, 2 and 4. What is the receptive field (pixels, one side)?</p>",
    answer: 15, tol: 0.1, unit: "px",
    mistakes: { 7: "That is without dilation: 1 + 2 + 2 + 2.", 9: "Sum the spans: 1 + 2(1 + 2 + 4) = 15." },
    explain: "R = 1 + 2 × (1 + 2 + 4) = 15." },
  { id: "grid", type: "single", diff: 2,
    stem: "<p>A network stacks several 3 × 3 convolutions, all with rate 2, and produces checkerboard-like artifacts. Why?</p>",
    options: [
      ["Dilated convolutions always cause artifacts.", "Only with poorly chosen rates."],
      ["All reachable input offsets are even, so neighboring output pixels depend on disjoint sets of inputs (gridding); use rates without a common factor, e.g. 1, 2, 5", "Correct."],
      ["The rate is too small.", "Increasing a common rate keeps the problem."],
      ["Batch norm is missing.", "Unrelated."]
    ], correct: [1],
    explain: "Coverage of the receptive field window drops to about 1/g² for a common factor g." },
  { id: "os", type: "single", diff: 2,
    stem: "<p>How do you convert a ResNet with output stride 32 to output stride 16 while reusing its pretrained weights?</p>",
    options: [
      ["Remove the last stage entirely.", "Loses capacity and pretrained features."],
      ["Set the stride of the last stage's first block to 1 and use dilation 2 in that stage's convolutions", "Correct."],
      ["Upsample the input 2×.", "Doubles the cost of every stage."],
      ["Add a transposed convolution at the end.", "That upsamples outputs but doesn't change the feature resolution."]
    ], correct: [1],
    explain: "torchvision: replace_stride_with_dilation=[False, False, True]." },
  { id: "img", type: "single", diff: 2,
    stem: "<p>Why does DeepLabv3's ASPP include an image-level (global average pooling) branch?</p>",
    options: [
      ["To normalize the features", "It's a context branch, not normalization."],
      ["With large rates on small feature maps most 3 × 3 taps fall outside the map, so the branch degenerates toward a 1 × 1 convolution; global pooling provides the long-range context directly", "Correct."],
      ["To reduce memory", "It adds a small branch."],
      ["To replace the CRF", "Removing the CRF was a separate decision."]
    ], correct: [1],
    explain: "DeepLabv3 shows the valid-weight count falling with rate on a 65 × 65 map." },
  { id: "valid", type: "numeric", diff: 3,
    stem: "<p>A 3 × 3 kernel with rate r ≥ N is applied with zero padding on an N × N map. What fraction of its 9 weights is valid, on average? Three decimals.</p>",
    answer: 0.111, tol: 0.002, unit: "",
    mistakes: { 0: "The center tap always lands inside.", 0.333: "That is the 1D fraction; in 2D it's (1/3)² = 1/9." },
    explain: "Only the center tap is ever inside: 1/9." },
  { id: "psp", type: "single", diff: 2,
    stem: "<p>Which bin sizes does PSPNet's pyramid pooling module use?</p>",
    options: [
      ["1, 2, 4, 8", "Not the PSPNet choice."],
      ["1 × 1, 2 × 2, 3 × 3 and 6 × 6", "Correct."],
      ["Rates 6, 12, 18", "Those are ASPP's atrous rates."],
      ["Only global pooling", "That's ParseNet."]
    ], correct: [1],
    explain: "Each level is reduced to 1/4 of the channels, upsampled and concatenated with the features." },
  { id: "rates", type: "single", diff: 2,
    stem: "<p>DeepLabv3 uses ASPP rates 6, 12, 18 at output stride 16. Which rates does it use at output stride 8, and why?</p>",
    options: [
      ["The same rates, since rates are in pixels", "Rates are in feature-map units."],
      ["12, 24, 36: each feature-map step covers half as many input pixels, so doubling the rates keeps the same field of view", "Correct."],
      ["3, 6, 9", "That would shrink the field of view."],
      ["No ASPP at output stride 8", "ASPP is still used."]
    ], correct: [1],
    explain: "Rate × stride is the spacing in input pixels: 6 × 16 = 12 × 8 = 96." },
  { id: "cost", type: "single", diff: 2,
    stem: "<p>Why did DeepLabv3 train at output stride 16 and evaluate at 8?</p>",
    options: [
      ["Output stride 8 cannot be trained.", "It can, at higher cost."],
      ["Output stride 8 multiplies the cost and memory of the dilated stages (ResNet-101 backbone ≈ 3.5× OS 16), so training at 16 is several times faster; evaluating at 8 recovers some accuracy", "Correct."],
      ["Batch norm requires stride 16.", "Not a constraint."],
      ["Because the CRF needed stride 8", "DeepLabv3 has no CRF."]
    ], correct: [1],
    explain: "DeepLabv3+ instead stays at 16 and recovers boundaries with a decoder." },
  { id: "dlv3p", type: "multi", diff: 2,
    stem: "<p>Which are part of DeepLabv3+? Select all that apply.</p>",
    options: [
      ["ASPP with image-level features", "Correct."],
      ["A decoder that concatenates upsampled ASPP output with stride-4 backbone features reduced to 48 channels", "Correct."],
      ["Atrous depthwise separable convolutions (with an Xception backbone)", "Correct."],
      ["A dense CRF post-processing step", "Dropped since v3."],
      ["Pyramid pooling with bins 1, 2, 3, 6", "That is PSPNet."]
    ], correct: [0, 1, 2],
    explain: "89.0 mIoU on VOC 2012 test with JFT pretraining; 82.1 on Cityscapes test." },
  { id: "erf", type: "single", diff: 2,
    stem: "<p>A model's theoretical receptive field covers the whole image, yet it still confuses road and sidewalk that differ only by distant context. What is a likely reason?</p>",
    options: [
      ["The theoretical receptive field is too small.", "It covers the image."],
      ["The effective receptive field is much smaller and center-weighted; distant pixels have little influence unless the architecture provides explicit global paths (pooling, attention)", "Correct."],
      ["The model uses too much context.", "The opposite."],
      ["Batch size", "Unrelated."]
    ], correct: [1],
    explain: "Luo et al. found effective receptive fields roughly Gaussian and occupying a fraction of the theoretical one." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>An ASPP branch is defined as below. On a 33 × 33 feature map, the output size of this branch differs from the 1 × 1 branch and concatenation fails. Fix it.</p><pre>branch = nn.Conv2d(2048, 256, kernel_size=3, dilation=12, padding=1)</pre>",
    options: [
      ["Use dilation=1.", "That removes the atrous effect."],
      ["Padding must equal the dilation (padding=12) to keep the spatial size for a 3 × 3 kernel; with padding=1 the output shrinks by 22 pixels", "Correct: output size = n + 2p − 2r."],
      ["Use stride=12.", "That downsamples."],
      ["Use kernel_size=1.", "Changes the branch into a 1 × 1."]
    ], correct: [1],
    explain: "For K = 3: n_out = n + 2p − r(K − 1) = n + 2p − 2r; p = r keeps n." },
  { id: "crf", type: "single", diff: 2,
    stem: "<p>Why did DeepLab v1/v2 use a fully connected CRF, and why was it dropped later?</p>",
    options: [
      ["To speed up inference; dropped because it was slow", "It added cost."],
      ["To sharpen coarse, blob-like outputs along image edges using color and position affinities; later backbones, ASPP and decoders produced sharp enough boundaries, and the CRF was slow and hard to train end to end", "Correct."],
      ["To handle class imbalance", "Not its purpose."],
      ["To compute ASPP", "Unrelated."]
    ], correct: [1],
    explain: "DeepLabv3 reported 85.7 on VOC without any CRF." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Dense CRF with efficient inference", "DeepLab v1 (atrous + CRF)", "PSPNet / DeepLabv3", "DeepLabv3+", "SegFormer"],
    start: [4, 2, 0, 3, 1],
    explain: "2011 → 2014 → 2017 → 2018 → 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "ctx", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why does semantic segmentation need large context, and how do atrous convolution, ASPP and pyramid pooling provide it? What are their pitfalls?",
    model: `<ul>
<li><b>Need:</b> local appearance is ambiguous (road vs sidewalk, water vs shadow, boat vs car); labels depend on surroundings and scene type. Downsampling enlarges the receptive field but loses resolution.</li>
<li><b>Atrous convolution:</b> spaced taps enlarge the receptive field without downsampling or extra parameters; lets a pretrained backbone run at OS 16/8. Pitfalls: cost of high-resolution late stages (≈3.5× at OS 8 for ResNet-101), gridding with common rates, operator speed on some hardware.</li>
<li><b>ASPP:</b> parallel atrous branches (rates 6/12/18 at OS 16) capture multiple scales; image pooling adds global context because large rates degenerate on small maps (taps fall into padding).</li>
<li><b>Pyramid pooling:</b> average pooling into 1/2/3/6 bins gives global and regional descriptors to every pixel; fixes scene-inconsistent labels.</li>
<li><b>Also:</b> effective receptive fields are much smaller than theoretical; explicit global paths (pooling, attention) matter. Decoders (v3+) restore boundaries lost at OS 16.</li>
</ul>`,
    must: ["Resolution vs context tension", "Atrous mechanism", "ASPP/PSP with their roles"],
    nice: ["Gridding", "Degenerate large rates"],
    senior: ["Cost of output stride", "Effective vs theoretical RF"],
    flags: ["Says dilation adds parameters", "Confuses ASPP rates with pooling bins"],
    follow: ["How would you pick rates for a 1024-pixel input?", "When would attention beat ASPP?", "Why did CRFs disappear?"] },
  { id: "rfmath", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the receptive field of a stack of dilated convolutions, the condition for gridding, and the fraction of valid weights of a 3 × 3 atrous kernel on an N × N map.",
    model: `<p><b>RF:</b> a 3-tap kernel with rate r reaches offsets {−r, 0, r}. Composing stride-1 layers adds offsets: reachable set = {Σ r_l k_l, k_l ∈ {−1, 0, 1}}, max offset Σ r_l, so R = 1 + 2Σ r_l (general K: 1 + (K − 1)Σ r_l). With strides, multiply each layer's term by the product of earlier strides.</p>
<p><b>Gridding:</b> if g = gcd(r_l) > 1, all reachable offsets are multiples of g; in 2D only 1/g² of the window's pixels (approximately) contribute and adjacent outputs see disjoint input lattices. Choose rates with gcd 1 and gradual growth (1, 2, 5) to cover all offsets.</p>
<p><b>Valid weights:</b> in 1D, a tap at offset d is inside for N − |d| of N positions (0 if |d| ≥ N). Average valid taps v₁ = 1 + 2(N − r)₊/N. In 2D the kernel is separable in validity, so the valid fraction is (v₁/3)². N = 65, r = 36 → 0.40; r ≥ N → 1/9 (center only).</p>`,
    must: ["RF formula", "gcd condition", "Valid-weight formula"],
    nice: ["Numerical examples", "Strided generalization"],
    senior: ["Consequences for ASPP design", "Rate doubling with OS"],
    flags: ["Says gridding depends on kernel size only", "Forgets padding effects"],
    follow: ["What rates would you use at OS 4?", "Does gridding happen with 1, 3, 9?", "How does image pooling compare to a very large rate?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You fine-tuned DeepLabv3 at 512 × 512 crops on aerial images. On full 4096 × 4096 tiles at inference, large lakes are often labeled as shadow or asphalt, while the crops looked fine. Diagnose.",
    model: `<ul>
<li><b>Train/test mismatch of context:</b> the image-pooling branch averages over the whole input; on 4096 tiles the global vector differs from training crops (different class mix), shifting predictions. Use sliding-window inference with crop size matching training, or train with larger crops/multi-scale.</li>
<li><b>Receptive field vs object size:</b> a lake larger than the effective receptive field has a featureless interior; local evidence looks like shadow. Downsample the input for context (multi-scale inference) and fuse with full-resolution predictions.</li>
<li><b>BatchNorm statistics:</b> ensure eval mode; per-tile normalization differences.</li>
<li><b>Data:</b> are large water bodies represented in training crops (a 512 crop inside a lake is all water with no shoreline)? Sample crops to include context.</li>
<li><b>Verify:</b> compare predictions with sliding windows vs whole-tile; ablate the image-pooling branch.</li>
</ul>`,
    must: ["Image-pooling/global context mismatch", "Sliding-window or matched inference", "Receptive field vs object size"],
    nice: ["Multi-scale inference", "Crop sampling"],
    senior: ["Systematic ablation", "Train-test consistency as a principle"],
    flags: ["Only retrains longer", "Ignores the inference-size change"],
    follow: ["How would you fuse multi-scale predictions?", "What overlap for sliding windows?", "Would a transformer backbone behave differently?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare four ways of getting high-resolution, context-aware features: encoder–decoder with skips (U-Net), dilated backbone + ASPP (DeepLabv3), ASPP + light decoder (DeepLabv3+), and high-resolution networks (HRNet).",
    model: `<ul>
<li><b>U-Net:</b> downsample deeply for context, recover detail via skips; cheap encoder, decoder cost at high resolution; strong boundaries; context limited unless deep.</li>
<li><b>Dilated + ASPP:</b> keep OS 8/16 throughout late stages; multi-scale context in one module; expensive at OS 8; boundaries limited by stride; gridding/degenerate-rate pitfalls.</li>
<li><b>DeepLabv3+:</b> OS 16 + ASPP + light stride-4 decoder; good balance of cost, context and boundaries; standard baseline.</li>
<li><b>HRNet:</b> maintain parallel streams at multiple resolutions with repeated exchange; strong for boundaries and pose; more memory; less compatible with standard pretrained backbones.</li>
</ul>
<p>Choice depends on resolution needs, compute and pretrained availability; today transformer backbones with simple decoders (SegFormer, Mask2Former) are common alternatives.</p>`,
    must: ["How each gets context", "How each keeps resolution", "Cost trade-offs"],
    nice: ["Typical use cases", "Modern alternatives"],
    senior: ["Pretraining compatibility", "Hardware considerations"],
    flags: ["Says U-Net uses atrous convs", "Ignores compute"],
    follow: ["Which for real-time on mobile?", "Which for medical 3D?", "How does SegFormer's decoder work?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l04",
  setup() {
    Dl.init(); Vw.init();
    Course.onTheme(() => { Dl.render(); Vw.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
