/* Lesson 10.6 · CNNs strike back, and beyond attention */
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
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];

/* ================= the ConvNeXt roadmap (reported numbers) ================= */
const Rm = (function () {
  const STEPS = [
    ["ResNet-50, original recipe", 76.1, "start", "torchvision ResNet-50"],
    ["Modern training recipe", 78.8, "recipe", "300 epochs, AdamW, Mixup/CutMix, RandAugment, stochastic depth, label smoothing, EMA"],
    ["Stage ratio 3:3:9:3", 79.4, "macro", "more compute in stage 3, as in Swin-T"],
    ["Patchify stem (4×4, stride 4)", 79.5, "macro", "replaces the 7×7 conv + max-pool stem"],
    ["Depthwise conv, width 96", 80.5, "ResNeXt-ify", "depthwise 3×3 as a per-channel spatial mixer; widen to Swin's 96 channels"],
    ["Inverted bottleneck", 80.6, "block", "MLP-like 4× expansion as in transformers"],
    ["Move depthwise conv up", 79.9, "block", "temporary drop: prepares for large kernels at lower width"],
    ["7×7 kernel", 80.6, "block", "same receptive field per layer as Swin's 7×7 windows"],
    ["ReLU → GELU", 80.6, "micro", "no change on its own"],
    ["One activation per block", 81.3, "micro", "only between the two 1×1 layers, like a transformer MLP"],
    ["One normalization per block", 81.4, "micro", "fewer norms"],
    ["BatchNorm → LayerNorm", 81.5, "micro", "fine once the other changes are in place"],
    ["Separate downsampling layers", 82.0, "macro", "2×2 stride-2 convs with LayerNorm between stages"]
  ];
  let k = STEPS.length - 1;
  function render() {
    k = +$("#rmK").value; $("#rmKOut").textContent = k;
    const svg = $("#svgRm"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 50, X1 = 660, Y0 = 20, Y1 = 190, lo = 75.5, hi = 82.5, sx = i => X0 + (X1 - X0) * i / (STEPS.length - 1), sy = v => Y1 - (Y1 - Y0) * (v - lo) / (hi - lo);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [76, 78, 80, 82].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, v + "%"); });
    svgEl("line", { x1: X0, x2: X1, y1: sy(81.3), y2: sy(81.3), stroke: PAL[1], "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X0 + 6, y: sy(81.3) - 5, "font-size": 10, fill: PAL[1] }, "Swin-T 81.3%");
    const COL = { start: mu, recipe: PAL[3], macro: PAL[0], "ResNeXt-ify": PAL[2], block: PAL[2], micro: PAL[0] };
    svgEl("path", { d: STEPS.slice(0, k + 1).map((s, i) => (i ? "L" : "M") + sx(i).toFixed(1) + "," + sy(s[1]).toFixed(1)).join(""), fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    STEPS.forEach((s, i) => { svgEl("circle", { cx: sx(i), cy: sy(s[1]), r: i === k ? 6 : 4, fill: i <= k ? COL[s[2]] : css("--surface"), stroke: COL[s[2]], "stroke-width": 1.5 }, svg);
      txt(svg, { x: sx(i), y: Y1 + 14, "text-anchor": "middle", "font-size": 10, fill: i === k ? ink : mu }, String(i)); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "step (red: training recipe; blue: macro/micro design; green: block design)");
    const s = STEPS[k], prev = k ? STEPS[k - 1][1] : s[1];
    $("#rmRes").innerHTML = resCells([
      ["Step " + k, s[0], s[3]],
      ["ImageNet-1k top-1", s[1].toFixed(1) + "%", k ? `${(s[1] - prev >= 0 ? "+" : "")}${(s[1] - prev).toFixed(1)} from the previous step` : "baseline"],
      ["Gain from the recipe alone", "+2.7", "76.1% → 78.8%, no architecture change"],
      ["Gain from design changes", k >= 1 ? `+${(s[1] - 78.8).toFixed(1)}` : "–", "from 78.8% to this step"]
    ]);
    return s;
  }
  function init() { $("#rmK").addEventListener("input", render); render(); }
  return { init, render, STEPS };
})();

/* ================= token mixers compared ================= */
const Tm = (function () {
  const ST = [[4, 96], [8, 192], [16, 384], [32, 768]];
  let st = 2;
  function compute(res, s) {
    const [stride, C] = ST[s], h = Math.ceil(res / stride), N = h * h, M = 7, k = 7, dh = 32, Ds = 2 * N, state = 16;
    const rows = [
      { name: "Global self-attention", macs: 4 * N * C * C + 2 * N * N * C, params: 4 * C * C, global: "yes", adaptive: "yes", size: "any (resize PE)" },
      { name: "Window attention 7×7", macs: 4 * N * C * C + 2 * M * M * N * C, params: 4 * C * C, global: "no (grows with depth)", adaptive: "yes", size: "multiple of window" },
      { name: "Linear attention", macs: 4 * N * C * C + 2 * N * C * dh, params: 4 * C * C, global: "yes", adaptive: "yes (kernelized)", size: "any" },
      { name: "Selective SSM (Mamba)", macs: 2 * N * C * 2 * C + N * 2 * C * 4 + 3 * N * 2 * C * state + N * 2 * C * C, params: 4 * C * C + 2 * C * C + 2 * C * (4 + 2 * state), global: "yes (scan order)", adaptive: "yes", size: "any" },
      { name: "Token MLP (Mixer)", macs: 2 * N * Ds * C, params: 2 * N * Ds, global: "yes", adaptive: "no", size: "fixed N only" },
      { name: "Depthwise 7×7 (ConvNeXt)", macs: N * C * k * k, params: C * k * k, global: "no (grows with depth)", adaptive: "no", size: "any" },
      { name: "Pooling 3×3 (PoolFormer)", macs: N * C * 9, params: 0, global: "no (grows with depth)", adaptive: "no", size: "any" }
    ];
    return { h, N, C, rows };
  }
  const fmt = v => v >= 1e12 ? (v / 1e12).toFixed(2) + " T" : v >= 1e9 ? (v / 1e9).toFixed(2) + " G" : v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : v >= 1e3 ? (v / 1e3).toFixed(1) + " K" : String(Math.round(v));
  function render() {
    const res = +$("#tmR").value; $("#tmROut").textContent = res;
    const R = compute(res, st);
    const svg = $("#svgTm"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 200, BW = 220, Y0 = 34, RH = 26, lo = 5, hi = 13;
    const sxv = v => BW * Math.max(0, (Math.log10(Math.max(v, 1)) - lo) / (hi - lo));
    txt(svg, { x: 14, y: 18, "font-size": 11, fill: mu }, "token mixer");
    txt(svg, { x: X0, y: 18, "font-size": 11, fill: mu }, "multiply-adds (log scale)");
    txt(svg, { x: X0 + BW + 70, y: 18, "font-size": 11, fill: mu }, "params");
    txt(svg, { x: X0 + BW + 140, y: 18, "font-size": 11, fill: mu }, "reach · size");
    R.rows.forEach((r, i) => { const y = Y0 + i * RH, col = [PAL[3], PAL[0], PAL[0], PAL[1], PAL[1], PAL[2], PAL[2]][i];
      txt(svg, { x: 14, y: y + 12, "font-size": 11, fill: ink }, r.name);
      svgEl("rect", { x: X0, y, width: BW, height: 15, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: X0, y, width: sxv(r.macs), height: 15, fill: col, opacity: 0.8 }, svg);
      txt(svg, { x: X0 + BW + 5, y: y + 12, "font-size": 10, fill: ink }, fmt(r.macs));
      txt(svg, { x: X0 + BW + 70, y: y + 12, "font-size": 10, fill: ink }, fmt(r.params));
      txt(svg, { x: X0 + BW + 140, y: y + 12, "font-size": 10, fill: mu }, (r.global.startsWith("yes") ? "global" : "local") + " · " + (r.size === "fixed N only" ? "fixed N" : "any")); });
    const att = R.rows[0].macs, dw = R.rows[5].macs;
    $("#tmRes").innerHTML = resCells([
      ["Feature map", `${R.h} × ${R.h}`, `${R.N.toLocaleString("en-US")} tokens, C = ${R.C}`],
      ["Global attention vs depthwise 7×7", (att / dw).toFixed(0) + "×", "more multiply-adds for the mixing layer alone"],
      ["Mixer's token MLP", fmt(R.rows[4].params) + " params", "grows with N²: weights tied to one input size"],
      ["Pooling", "0 params", "the MetaFormer baseline: no learned mixing at all"]
    ]);
    return R;
  }
  function init() { segInit("tmS", st, v => { st = v; render(); }); $("#tmR").addEventListener("input", render); render(); }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["ResNet strikes back", "Same ResNet-50, modern recipe (longer training, LAMB/AdamW, strong augmentation, BCE): 80.4% top-1 at 224 px."],
  ["ConvNeXt", "ResNet-50 modernized step by step toward Swin-T's design: ConvNeXt-T 82.1% vs Swin-T 81.3%; XL 87.8% with ImageNet-22k."],
  ["ConvNeXt block", "7×7 depthwise conv → LayerNorm → 1×1 (4× expansion) → GELU → 1×1, residual; LayerScale; stochastic depth."],
  ["Macro design", "Patchify 4×4 stem, stage ratio 3:3:9:3, separate 2×2 downsampling layers with LayerNorm."],
  ["Lesson", "Much of ViT's advantage over ResNets came from training recipes and design details, not attention itself."],
  ["MLP-Mixer", "Alternate token-mixing MLPs (across patches) and channel-mixing MLPs: no convolution, no attention; needs large data or strong regularization."],
  ["MetaFormer", "Abstract block: norm → token mixer → residual → norm → channel MLP → residual. PoolFormer: pooling as mixer, 82.1%."],
  ["Large kernels", "RepLKNet (31×31 with re-parameterization), SLaK: large effective receptive fields in ConvNets."],
  ["ConvNeXt V2", "Fully convolutional masked autoencoder pretraining + global response normalization."],
  ["Linear attention", "Replace softmax(QKᵀ)V with φ(Q)(φ(K)ᵀV): O(N) cost, usually some accuracy loss."],
  ["State-space models", "Mamba: input-dependent (selective) linear recurrence, O(N); Vision Mamba/VMamba scan 2D grids in several orders."],
  ["At scale", "NFNet ConvNets pretrained on JFT-4B reach 90.4% ImageNet: compute and data matter more than the mixer."]
];

/* ================= questions ================= */
const QS = [
  { id: "recipe", type: "numeric", diff: 1,
    stem: "<p>In the ConvNeXt roadmap, ResNet-50 goes from 76.1% with its original recipe to 78.8% with a modern training recipe and then to 82.0% after all design changes. What fraction of the total gain came from the recipe alone? (percent)</p>",
    answer: 45.8, tol: 0.3, unit: "%",
    mistakes: { 2.7: "That is the gain in points; divide by the total gain of 5.9.", 54.2: "That is the share of the design changes." },
    explain: "Recipe 2.7 points of 5.9 total ≈ 46%: almost half of the improvement needed no architecture change." },
  { id: "block", type: "single", diff: 1,
    stem: "<p>Which is the ConvNeXt block?</p>",
    options: [
      ["1×1 → 3×3 → 1×1 with BatchNorm and ReLU after each", "That is the ResNet bottleneck."],
      ["7×7 depthwise conv → LayerNorm → 1×1 expanding 4× → GELU → 1×1 projecting back, with a residual connection", "Correct."],
      ["Multi-head attention → MLP", "That is a transformer block."],
      ["Pooling → MLP", "That is PoolFormer."]
    ], correct: [1],
    explain: "The structure mirrors a transformer block: a spatial mixer (depthwise conv instead of attention) followed by an inverted-bottleneck MLP." },
  { id: "dw", type: "numeric", diff: 2,
    stem: "<p>A 7 × 7 depthwise convolution on a 14 × 14 map with 384 channels. How many multiply-adds?</p>",
    answer: 3687936, tol: 0.5, unit: "",
    mistakes: { 1416167424: "That is a dense 7 × 7 convolution (× C input channels); depthwise has one filter per channel.", 75264: "Multiply by the 49 kernel taps." },
    explain: "196 × 384 × 49 = 3,687,936, versus about 1.4 G for a dense 7 × 7 convolution with 384 input and output channels." },
  { id: "mixer", type: "single", diff: 2,
    stem: "<p>Why can MLP-Mixer not process images of a different resolution without changes, unlike ConvNeXt?</p>",
    options: [
      ["It uses batch normalization.", "Not the reason."],
      ["Its token-mixing MLP has weights over the token dimension, so the number of patches is baked into the weight shapes", "Correct."],
      ["It has no position information.", "The token MLP is position-specific."],
      ["It requires a class token.", "It uses global average pooling."]
    ], correct: [1],
    explain: "Convolutions and attention share weights across positions; the token MLP does not." },
  { id: "meta", type: "single", diff: 2,
    stem: "<p>What did PoolFormer show about the MetaFormer hypothesis?</p>",
    options: [
      ["Attention is required for competitive accuracy.", "The opposite."],
      ["Replacing attention with parameter-free 3 × 3 average pooling in a transformer-style block still reached 82.1% on ImageNet, suggesting the overall block structure matters more than the specific token mixer", "Correct."],
      ["Pooling layers must be global.", "Local pooling was used."],
      ["MLPs are unnecessary.", "The channel MLP remains."]
    ], correct: [1],
    explain: "PoolFormer beat DeiT-B by 0.3 points with 35% fewer parameters and 50% fewer MACs." },
  { id: "lin", type: "single", diff: 3,
    stem: "<p>How does linear attention avoid the N² cost?</p>",
    options: [
      ["It restricts attention to windows.", "That is window attention."],
      ["It replaces the softmax kernel with a feature map φ so that attention becomes φ(Q)(φ(K)ᵀV), and the d × d product φ(K)ᵀV is computed once in O(Nd²)", "Correct."],
      ["It samples keys at random.", "No."],
      ["It uses smaller heads.", "No."]
    ], correct: [1],
    explain: "Associativity of matrix products changes the order of computation; the price is a different, often weaker, attention kernel." },
  { id: "ssm", type: "single", diff: 3,
    stem: "<p>Applying a Mamba-style selective state-space model to images requires a choice that attention does not. Which?</p>",
    options: [
      ["The number of heads", "Attention also has heads."],
      ["An order in which to scan the 2D grid as a 1D sequence (and often several scans in different directions), since the recurrence is causal along the sequence", "Correct."],
      ["The image normalization", "Unrelated."],
      ["The patch size", "Both need one."]
    ], correct: [1],
    explain: "Vision Mamba scans forward and backward; VMamba scans in four directions. MambaOut later found the SSM unnecessary for ImageNet classification." },
  { id: "rsb", type: "single", diff: 2,
    stem: "<p>\"ResNet strikes back\" trained a standard ResNet-50 to 80.4% top-1. What did it change?</p>",
    options: [
      ["The architecture, adding attention", "No architecture change."],
      ["Only the training procedure: longer schedules, modern optimizers, strong augmentation and regularization, binary cross-entropy loss", "Correct."],
      ["The test resolution to 448", "Evaluated at 224."],
      ["Extra data from JFT", "ImageNet-1k only."]
    ], correct: [1],
    explain: "Comparisons between architectures are only fair with comparable training recipes." },
  { id: "fair", type: "multi", diff: 2,
    stem: "<p>You must decide between a ConvNeXt-T and a Swin-T for a production detector. Which comparisons are fair? Select all that apply.</p>",
    options: [
      ["Same pretraining data and recipe", "Correct."],
      ["Same detector head, neck and schedule", "Correct."],
      ["Measured latency and memory on the target hardware", "Correct."],
      ["Paper numbers from different detector frameworks", "Different setups confound the comparison."],
      ["FLOPs only", "FLOPs do not determine latency."]
    ], correct: [0, 1, 2],
    explain: "In the ConvNeXt paper both were compared in the same Mask R-CNN / Cascade and UPerNet settings." },
  { id: "erf", type: "numeric", diff: 2,
    stem: "<p>ConvNeXt-T has 3, 3, 9, 3 blocks at strides 4, 8, 16, 32, each with a 7 × 7 depthwise conv (stride 1 within a stage). Ignoring downsampling layers, by how many feature-map cells does one stage-3 block extend the receptive field on each side?</p>",
    answer: 3, tol: 0.1, unit: "cells",
    mistakes: { 7: "A 7 × 7 kernel reaches 3 cells to each side.", 48: "That is in pixels at stride 16 (3 × 16)." },
    explain: "A 7 × 7 kernel adds 3 cells per side, i.e. 48 pixels at stride 16; nine blocks add 27 cells per side." },
  { id: "scale", type: "single", diff: 2,
    stem: "<p>Smith et al. (2023) pretrained NFNet ConvNets on JFT-4B with up to 110k TPU-v4 core hours. What did they conclude?</p>",
    options: [
      ["ConvNets saturate far below ViTs.", "No."],
      ["With comparable compute and data, ConvNets reach performance similar to ViTs (90.4% top-1 after fine-tuning); compute and data are the dominant factors", "Correct."],
      ["Only attention scales.", "No."],
      ["JFT is unnecessary.", "Large data was central."]
    ], correct: [1],
    explain: "A useful counterweight to architecture claims made at small scale." },
  { id: "why", type: "single", diff: 2,
    stem: "<p>Why might a team pick ConvNeXt over a ViT for a new edge-deployed segmentation model, other things being similar?</p>",
    options: [
      ["ConvNeXt has no normalization layers.", "It has LayerNorm."],
      ["Convolutions are well supported and efficient in mobile and embedded runtimes, handle arbitrary input sizes without position-embedding changes, and produce multi-scale features naturally", "Correct."],
      ["ViTs cannot do segmentation.", "They can."],
      ["ConvNeXt is always more accurate.", "Not always."]
    ], correct: [1],
    explain: "Depthwise 7 × 7 convolutions are less efficient than 3 × 3 on some accelerators; check latency on the target." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This ConvNeXt block implementation trains poorly. What is wrong?</p><pre>def forward(self, x):            # x: B×C×H×W\n    y = self.dwconv(x)            # 7×7 depthwise\n    y = y.permute(0, 2, 3, 1)     # B×H×W×C\n    y = self.norm(y)              # LayerNorm(C)\n    y = self.pw1(y)               # Linear(C, 4C)\n    y = self.act(y)\n    y = self.pw2(y)               # Linear(4C, C)\n    y = y.permute(0, 3, 1, 2)\n    return y                      # missing?</pre>",
    options: [
      ["The permutes are in the wrong order.", "They are correct for channels-last LayerNorm."],
      ["The residual connection is missing: the block should return x + drop_path(gamma * y) (with LayerScale)", "Correct."],
      ["LayerNorm should be BatchNorm.", "LayerNorm is the ConvNeXt choice."],
      ["The expansion should be 2×.", "4× is standard."]
    ], correct: [1],
    explain: "Without the identity path, deep stacks lose the easy optimization of residual networks." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["MLP-Mixer", "ResNet strikes back", "ConvNeXt", "Mamba", "MambaOut"],
    start: [2, 4, 0, 3, 1],
    explain: "May 2021 → Oct. 2021 → Jan. 2022 → Dec. 2023 → May 2024." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "convnext", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how ConvNeXt was derived from ResNet-50 and what its results imply about why ViTs had looked better than ConvNets.",
    model: `<ul>
<li><b>Recipe:</b> modern training (AdamW, 300 epochs, Mixup/CutMix, RandAugment, stochastic depth, label smoothing) lifted ResNet-50 from 76.1% to 78.8%.</li>
<li><b>Macro design:</b> stage ratio 3:3:9:3, patchify stem (4 × 4, stride 4), separate downsampling layers.</li>
<li><b>Block design:</b> depthwise convolutions (width 96), inverted bottleneck, depthwise conv moved first, 7 × 7 kernels.</li>
<li><b>Micro design:</b> GELU, one activation and one norm per block, LayerNorm instead of BatchNorm, LayerScale.</li>
<li><b>Result:</b> ConvNeXt-T 82.1% vs Swin-T 81.3%, and better on COCO and ADE20K at similar FLOPs; ConvNeXt-XL 87.8% with ImageNet-22k.</li>
<li><b>Implication:</b> much of the ViT advantage came from training recipes and design choices (large receptive fields, MLP-like blocks), not attention per se; at scale both families converge.</li>
</ul>`,
    must: ["Recipe vs design contributions", "Key design changes", "Implication"],
    nice: ["Numbers", "Dense-task results"],
    senior: ["Fair comparison principles", "Deployment considerations"],
    flags: ["Claims ConvNeXt uses attention", "Ignores the recipe"],
    follow: ["Why did the depthwise move cause a temporary drop?", "Why LayerNorm instead of BatchNorm?", "What is ConvNeXt V2?"] },
  { id: "mixers", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare token mixers: global attention, window attention, depthwise convolution, pooling, token-mixing MLP, linear attention and selective state-space models. Cover cost, receptive field, content adaptivity and practical constraints.",
    model: `<ul>
<li><b>Global attention:</b> O(N²C) mixing, global, content-adaptive; flexible input size; expensive at high resolution.</li>
<li><b>Window attention:</b> O(NM²C), local per layer, content-adaptive, needs shifting or global blocks for long range.</li>
<li><b>Depthwise conv:</b> O(Nk²C), static local filters, translation-equivariant, any input size, very efficient on most hardware.</li>
<li><b>Pooling:</b> no parameters, local; PoolFormer shows the block structure carries much of the performance.</li>
<li><b>Token MLP (Mixer):</b> global, static weights per position; parameters ∝ N², fixed input size.</li>
<li><b>Linear attention:</b> O(NC d) via kernel trick; global and adaptive but approximates softmax; accuracy often lower.</li>
<li><b>Selective SSM (Mamba):</b> O(N) recurrent scan, input-dependent; needs a scan order for 2D; strongest case is long sequences (video, high-res).</li>
<li><b>Practical:</b> choose by resolution, hardware support, input-size variability and data scale.</li>
</ul>`,
    must: ["Cost of each", "Receptive field and adaptivity", "Constraints"],
    nice: ["MetaFormer view", "Hardware notes"],
    senior: ["Decision criteria for a product", "Evidence at scale"],
    flags: ["Claims one mixer always wins", "Ignores input-size constraints"],
    follow: ["When is linear attention worth it?", "How do SSMs handle 2D?", "Which mixer for 4K video?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team ports a ConvNeXt-T classifier to a mobile NPU. FLOPs are similar to a MobileNet-V3 large model, but latency is 5× higher. Investigate.",
    model: `<ul>
<li><b>Op support:</b> 7 × 7 depthwise convs, LayerNorm over channels, GELU may fall back to CPU or slow kernels on the NPU; check the runtime's op coverage and profiles.</li>
<li><b>Memory layout:</b> channels-last LayerNorm with permutes adds transposes; depthwise convs are memory-bound.</li>
<li><b>Model size:</b> ConvNeXt-T is ~4.5 GFLOPs vs MobileNet-V3-L ~0.22 GFLOPs: check the comparison is really equal FLOPs.</li>
<li><b>Fixes:</b> replace LN with BN where possible (fused), GELU with hard-swish/ReLU, smaller kernels or re-parameterized blocks, quantization (INT8) with calibration, export-friendly variants (e.g. mobile-oriented ConvNeXt-like designs); re-benchmark.</li>
<li><b>Process:</b> profile per layer on device, not FLOPs in Python.</li>
</ul>`,
    must: ["Op support/fallback", "Memory-bound ops and layout", "Measured profiling"],
    nice: ["Specific substitutions", "Quantization"],
    senior: ["Design for target hardware from the start", "Accuracy re-validation after substitutions"],
    flags: ["Trusts FLOPs", "Blames the NPU without profiling"],
    follow: ["How do you fuse LayerNorm?", "What is structural re-parameterization?", "How would you choose a mobile backbone?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "You are choosing a backbone family for a company-wide vision platform (classification, detection, segmentation, retrieval) for the next three years. ConvNets, ViTs, hierarchical transformers or newer mixers: how do you decide?",
    model: `<ul>
<li><b>Requirements:</b> tasks, resolutions, latency targets (cloud vs edge), data volume, labeling budget, need for foundation-model features (zero-shot, retrieval).</li>
<li><b>Pretrained ecosystem:</b> availability of strong pretrained weights (CLIP, DINOv2, MAE for ViTs; ConvNeXt V2; Swin), licenses, tooling.</li>
<li><b>Benchmarks:</b> internal evaluation on representative tasks at equal latency per deployment target; robustness and calibration.</li>
<li><b>Deployment:</b> runtime support (TensorRT, CoreML, NPUs), quantization behavior, memory at high resolution.</li>
<li><b>Likely outcome:</b> ViT family for cloud and foundation features (with windowed attention or adapters for dense tasks); ConvNeXt/efficient ConvNets for edge; keep an abstraction so backbones can be swapped; monitor SSM/hybrid progress.</li>
</ul>`,
    must: ["Requirements-driven criteria", "Pretrained ecosystem", "Equal-latency benchmarks"],
    nice: ["Split by deployment target", "Swappable abstraction"],
    senior: ["Three-year view and risk", "Cost of migration"],
    flags: ["Chooses by ImageNet accuracy alone", "Ignores deployment"],
    follow: ["How would you run the internal benchmark?", "What would make you revisit the choice?", "How do you handle licensing of pretrained weights?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l06",
  setup() {
    Rm.init(); Tm.init();
    Course.onTheme(() => { Rm.render(); Tm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
