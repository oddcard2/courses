/* Lesson 3.1 · VGG: depth with small kernels */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));

/* ================= kernel stack comparator ================= */
const KS = (function () {
  let K = 7;
  function coeffs(n) { // coefficients of (1 + x + x^2)^n
    let c = [1];
    for (let i = 0; i < n; i++) { const d = new Array(c.length + 2).fill(0); c.forEach((v, k) => { d[k] += v; d[k + 1] += v; d[k + 2] += v; }); c = d; }
    return c;
  }
  function grid(svg, title, val, maxv, showNum) {
    svg.innerHTML = "";
    const t = svgEl("text", { x: 115, y: 16, "text-anchor": "middle", class: "ks-t" }, svg); t.textContent = title;
    const size = 200, cs = size / K, x0 = 15, y0 = 30;
    const acc = css("--accent"), sunk = css("--sunk");
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      const v = val(i, j), f = v / maxv;
      svgEl("rect", { x: x0 + j * cs, y: y0 + i * cs, width: cs - 1, height: cs - 1, rx: 2, fill: acc, "fill-opacity": 0.08 + 0.85 * f, stroke: sunk, "stroke-width": 0.5 }, svg);
      if (showNum) { const n = svgEl("text", { x: x0 + j * cs + cs / 2, y: y0 + i * cs + cs / 2 + 4, "text-anchor": "middle", class: f > 0.55 ? "ks-n on" : "ks-n" }, svg); n.textContent = v; }
    }
  }
  function render() {
    const n = (K - 1) / 2, C = +$("#ksC").value, H = +$("#ksH").value;
    $("#ksCOut").textContent = C; $("#ksHOut").textContent = H;
    const c = coeffs(n), mx = c[n] * c[n];
    grid($("#svgKsBig"), `1 layer, ${K}×${K}`, () => 1, 1, K <= 7);
    grid($("#svgKsStack"), `${n} layers of 3×3`, (i, j) => c[i] * c[j], mx, K <= 7);
    const pBig = K * K * C * C, pStack = 9 * n * C * C;
    $("#ksRes").innerHTML = [
      [`One ${K}×${K} layer`, big(pBig) + " weights", `${big(pBig * H * H)} MACs at ${H}×${H} · 1 ReLU`],
      [`${n} × 3×3 layers`, big(pStack) + " weights", `${big(pStack * H * H)} MACs · ${n} ReLUs · big kernel costs ${(pBig / pStack).toFixed(2)}×`],
      ["Center vs corner influence", comma(mx) + " : 1", "paths from the center pixel vs a corner pixel in the stack"],
      ["Extra activation memory", big((n - 1) * H * H * C) + " values", `${n - 1} intermediate map${n > 2 ? "s" : ""} stored for backprop`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() {
    segInit("ksK", K, v => { K = v; render(); });
    $("#ksC").addEventListener("input", render); $("#ksH").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= VGG explorer ================= */
const Vgg = (function () {
  const CFG = [[1, 1, 2, 2, 2], [2, 2, 2, 2, 2], [2, 2, 3, 3, 3], [2, 2, 4, 4, 4]];
  const NAMES = ["VGG-11", "VGG-13", "VGG-16", "VGG-19"], CH = [64, 128, 256, 512, 512];
  let cfg = 2;
  function rows() {
    const gap = $("#vgGap").checked, out = [];
    let H = 224, cin = 3;
    CFG[cfg].forEach((k, s) => {
      let P = 0, M = 0, A = 0; const co = CH[s];
      for (let i = 0; i < k; i++) { P += 9 * cin * co + co; M += H * H * 9 * cin * co; A += H * H * co; cin = co; }
      const res = H; H /= 2; A += H * H * co;
      out.push({ name: `stage ${s + 1}`, sub: `${k}× conv ${co}, ${res}²`, P, M, A });
    });
    if (gap) out.push({ name: "head", sub: "GAP + 512→1000", P: 512 * 1000 + 1000, M: 512 * 1000, A: 512 + 1000 });
    else [["fc6", 25088, 4096], ["fc7", 4096, 4096], ["fc8", 4096, 1000]].forEach(([n, a, b]) => out.push({ name: n, sub: `${comma(a)}→${comma(b)}`, P: a * b + b, M: a * b, A: b }));
    return out;
  }
  function render() {
    const R = rows(), svg = $("#svgVgg"); svg.innerHTML = "";
    const tot = k => R.reduce((a, r) => a + r[k], 0), T = { P: tot("P"), M: tot("M"), A: tot("A") };
    const cols = [["P", "parameters", 150], ["M", "compute (MACs)", 350], ["A", "activation memory", 550]];
    const rh = 32, y0 = 44;
    cols.forEach(([k, lab, x]) => { const t = svgEl("text", { x, y: 22, class: "ks-t" }, svg); t.textContent = lab; svgEl("line", { x1: x, y1: y0 - 8, x2: x, y2: y0 + rh * R.length - 8, stroke: css("--line") }, svg); });
    R.forEach((r, i) => {
      const y = y0 + i * rh, conv = r.name.startsWith("stage");
      const n = svgEl("text", { x: 6, y: y + 10, class: "ks-t" }, svg); n.textContent = r.name;
      const s = svgEl("text", { x: 6, y: y + 22 }, svg); s.textContent = r.sub;
      cols.forEach(([k, , x]) => {
        const f = r[k] / T[k], w = Math.max(1.5, f * 125 / 0.8);
        svgEl("rect", { x, y: y - 2, width: Math.min(w, 140), height: 16, rx: 3, fill: conv ? css("--accent") : css("--hot"), "fill-opacity": 0.85 }, svg);
        const v = svgEl("text", { x: x + Math.min(w, 140) + 5, y: y + 10 }, svg); v.textContent = (100 * f).toFixed(f < 0.01 ? 2 : 1) + "%";
      });
    });
    const head = R.filter(r => !r.name.startsWith("stage")).reduce((a, r) => a + r.P, 0);
    $("#vgRes").innerHTML = [
      [NAMES[cfg] + " parameters", big(T.P), comma(T.P)],
      ["Compute per 224² image", big(T.M) + " MACs", `≈ ${(2 * T.M / 1e9).toFixed(1)} GFLOPs`],
      ["Activations per image", (4 * T.A / 1e6).toFixed(0) + " MB", `${(T.A / 1e6).toFixed(1)} M values, float32`],
      ["Weights + grads + momentum", (12 * T.P / 1e9).toFixed(2) + " GB", `fixed training cost · head holds ${(100 * head / T.P).toFixed(0)}% of params`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() {
    segInit("vgCfg", cfg, v => { cfg = v; render(); });
    $("#vgGap").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["VGG design rules", "Only 3×3 convs (stride 1, pad 1) and 2×2 max pools (stride 2). Channels 64→128→256→512→512. Three dense layers. ReLU everywhere."],
  ["VGG-16 in numbers", "13 conv + 3 dense layers, 138 M params, ≈ 15.5 G MACs per 224² image, ≈ 15 M activation values (60 MB) per image."],
  ["Three 3×3 vs one 7×7", "Same receptive field. 27C² vs 49C² weights (7×7 costs 81% more). Three ReLUs instead of one."],
  ["Stack receptive field", "n stride-1 3×3 layers: 2n + 1. Influence is concentrated in the center (path counts)."],
  ["Constant compute per stage", "Halving H and W while doubling channels keeps H·W·Cin·Cout, and so MACs per layer, constant."],
  ["Where the budgets go", "Params: dense head (fc6 ≈ 103 M). Compute: spread over conv stages. Memory: first stages (largest maps)."],
  ["ILSVRC 2014", "2nd in classification (7.3% top-5, 7 nets; 6.8% post-deadline, 2 nets), 1st in localization. GoogLeNet won classification."],
  ["Configurations", "A = VGG-11, B = 13, C = 16 with 1×1s, D = VGG-16, E = VGG-19. Gains saturate at 16–19 layers."],
  ["Two ablations", "LRN gave nothing (29.7% vs 29.6%). 1×1 convs (C) beat B but lost to 3×3 in the same places (D)."],
  ["Training", "Batch 256, momentum 0.9, wd 5e-4, dropout 0.5, lr 1e-2 ÷10 ×3, 74 epochs. Deep nets initialized from net A."],
  ["Scale jittering and dense testing", "Train with shorter side S ∈ [256, 512]. Test fully convolutionally (fc6 → 7×7 conv) at several scales."],
  ["VGG today", "Perceptual and style losses, LPIPS-style metrics, simple encoders. Too heavy for mobile; replaced as a backbone by ResNet."]
];

/* ================= questions ================= */
const QS = [
  { id: "p3", type: "numeric", diff: 1,
    stem: "<p>Three stacked 3×3 convolutions each map 256 channels to 256 channels. How many weights do they have in total (no biases)?</p>",
    answer: 1769472, tol: 0, unit: "weights",
    mistakes: { 589824: "That is one layer. There are three.", 3211264: "That is a single 7×7 layer (49 · 256²), the alternative being compared.", 6912: "Each layer connects all 256 input channels to all 256 outputs: 9 · 256 · 256." },
    explain: "3 · 9 · 256² = 27 · 65,536 = 1,769,472, vs 3,211,264 for one 7×7 layer." },
  { id: "rf4", type: "numeric", diff: 1,
    stem: "<p>What is the receptive field (one side) of four stacked stride-1 3×3 convolutions?</p>",
    answer: 9, tol: 0, unit: "pixels",
    mistakes: { 12: "Each layer adds k − 1 = 2, not 3. Start from 1: 1 + 4 · 2.", 8: "Start from a receptive field of 1: 1 + 4 · 2 = 9.", 81: "Receptive fields add with stride 1; they do not multiply." },
    explain: "1 + 4 · (3 − 1) = 9." },
  { id: "why", type: "single", diff: 1,
    stem: "<p>Which statement best captures why VGG replaced large kernels with stacks of 3×3 convolutions?</p>",
    options: [
      ["Stacks have a larger receptive field than the single kernel.", "Three 3×3 layers have exactly a 7×7 receptive field, the same as one 7×7 layer."],
      ["Same receptive field with fewer parameters and more nonlinearities.", "Correct."],
      ["3×3 kernels need no padding.", "VGG uses padding 1 to keep the size."],
      ["Stacks use less activation memory.", "The opposite: every intermediate map must be stored."]
    ], correct: [1],
    explain: "27C² vs 49C² weights for 7×7, and three ReLUs instead of one." },
  { id: "macs", type: "numeric", diff: 2,
    stem: "<p>A VGG conv layer maps 256 to 256 channels with 3×3 kernels on a 56×56 map (stride 1, same padding). How many multiply-accumulates does it need, in billions? Two decimals.</p>",
    answer: 1.85, tol: 0.02, unit: "G MACs",
    mistakes: { 0.59: "That is the number of weights in millions (9 · 256²); multiply by the 56 · 56 output positions.", 3.7: "That counts FLOPs (2 per MAC). The question asks for MACs.", 0.21: "Each output position needs 9 · 256 MACs for each of 256 output channels." },
    explain: "56² · 9 · 256 · 256 ≈ 1.85 × 10⁹. The same as conv1_2 at 224² with 64 channels." },
  { id: "fc6", type: "numeric", diff: 2,
    stem: "<p>VGG-16's fc6 maps the 7×7×512 pool5 output to 4,096 units. How many parameters does it have, in millions (including biases)? One decimal.</p>",
    answer: 102.8, tol: 0.05, unit: "M parameters",
    mistakes: { 2.1: "The input is 7 · 7 · 512 = 25,088 values, not 512.", 16.8: "That is fc7 (4,096 → 4,096).", 205.5: "4,096 · 25,088 ≈ 102.8 M; you may have doubled it." },
    explain: "4,096 · (25,088 + 1) ≈ 102.8 M, about three quarters of VGG-16's 138 M parameters." },
  { id: "mem", type: "single", diff: 2,
    stem: "<p>Which part of VGG-16 dominates the activation memory needed for training?</p>",
    options: [
      ["The dense layers", "Their outputs are a few thousand values."],
      ["The first two stages, which work at 224×224 and 112×112", "Correct. Activation size halves at every stage."],
      ["Stage 5, which has the most channels", "512 channels at 14×14 is only about 100 K values per layer."],
      ["Memory is spread evenly over all layers", "Compute is roughly even across stages 2–4; memory is not."]
    ], correct: [1],
    explain: "conv1_1 and conv1_2 each output 224 · 224 · 64 ≈ 3.2 M values, about 40% of the total between them." },
  { id: "budgets", type: "multi", diff: 2,
    stem: "<p>In VGG-16, which statements are true? Select all that apply.</p>",
    options: [
      ["Most 3×3 conv layers in stages 1–4 cost roughly the same number of MACs.", "True: at each stage H·W ÷ 4 while Cin·Cout × 4. The first conv of each stage costs half (only its outputs double)."],
      ["Each conv layer has roughly the same number of parameters.", "False. Parameters grow 4× with each channel doubling."],
      ["Activation memory per layer roughly halves from one stage to the next.", "True: H·W ÷ 4, channels × 2."],
      ["The dense layers dominate the compute.", "False: about 0.12 G of 15.5 G MACs."],
      ["Each stage-5 conv costs about a quarter of the MACs of a stage-4 conv.", "True: same channels (512), a quarter of the positions."]
    ], correct: [0, 2, 4],
    explain: "Parameters, compute and memory peak in different places: head, middle stages, early stages." },
  { id: "cvsd", type: "single", diff: 2,
    stem: "<p>Configuration C uses 1×1 convolutions where configuration D uses 3×3. What did the comparison show?</p>",
    options: [
      ["C and D performed identically.", "D was better (27.0% vs 28.1% top-1 at single scale)."],
      ["C beat B, so extra nonlinearity helps, but D beat C, so spatial context matters more.", "Correct."],
      ["1×1 convolutions hurt accuracy compared with no extra layer.", "C beat B, which lacks those layers."],
      ["C was much faster to train, so it was preferred.", "D became the standard VGG-16."]
    ], correct: [1],
    explain: "A clean ablation: same depth and positions, only the kernel size changes." },
  { id: "dense", type: "single", diff: 2,
    stem: "<p>For dense evaluation, VGG converts its dense layers to convolutions. What does fc6 become?</p>",
    options: [
      ["A 1×1 convolution with 4,096 filters", "That is what fc7 becomes. fc6 sees the full 7×7×512 pool5 output."],
      ["A 7×7 convolution with 512 input channels and 4,096 filters", "Correct. Same weights, reshaped."],
      ["A global average pooling layer", "That would change the model."],
      ["A 3×3 convolution with 4,096 filters", "The kernel must cover the 7×7 grid fc6 was trained on."]
    ], correct: [1],
    explain: "With this reshaping the network runs on any input size ≥ 224 and outputs a spatial map of class scores." },
  { id: "map", type: "numeric", diff: 2,
    stem: "<p>The fully convolutional VGG-16 receives a 448×448 image. What is the side length of its class-score map?</p>",
    answer: 8, tol: 0, unit: "positions",
    mistakes: { 14: "That is pool5's size (448/32). fc6 as a 7×7 conv then reduces it by 6.", 7: "448/32 = 14, and 14 − 7 + 1 = 8.", 2: "The input is 448 = 2 × 224, but the score map is not 2×2: 14 − 6 = 8." },
    explain: "pool5 is 448/32 = 14 wide; a 7×7 convolution without padding gives 14 − 7 + 1 = 8." },
  { id: "jitter", type: "single", diff: 1,
    stem: "<p>What is scale jittering in VGG's training?</p>",
    options: [
      ["Randomly changing the learning rate", "Unrelated."],
      ["Rescaling each training image so its shorter side is random in [256, 512] before cropping 224×224", "Correct. Objects appear at many sizes."],
      ["Adding noise to the weights", "Unrelated."],
      ["Averaging predictions over scales at test time", "That is multi-scale testing, a separate step."]
    ], correct: [1],
    explain: "A scale augmentation; it improved results even when testing at one scale." },
  { id: "init", type: "single", diff: 2,
    stem: "<p>How did the VGG authors get their deeper configurations to train in 2014?</p>",
    options: [
      ["With batch normalization", "BatchNorm was published in 2015."],
      ["By initializing their first four conv layers and last three dense layers from the trained 11-layer network A", "Correct. They later noted Glorot initialization also works."],
      ["With residual connections", "Those came in ResNet, 2015."],
      ["By training with Adam", "They used SGD with momentum."]
    ], correct: [1],
    explain: "Random Gaussian initialization with a fixed small variance made deep plain networks stall; better initialization schemes fixed this (lesson 3.3)." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This VGG-16 implementation fails with a shape error at the first dense layer for 224×224 inputs. Why?</p><pre>def stage(cin, cout, n):\n    layers = []\n    for i in range(n):\n        layers += [nn.Conv2d(cin if i == 0 else cout, cout, 3), nn.ReLU()]\n    layers.append(nn.MaxPool2d(2))\n    return nn.Sequential(*layers)\n\nfeatures = nn.Sequential(stage(3, 64, 2), stage(64, 128, 2), stage(128, 256, 3),\n                         stage(256, 512, 3), stage(512, 512, 3))\nhead = nn.Linear(512 * 7 * 7, 4096)</pre>",
    options: [
      ["MaxPool2d(2) has stride 1 by default.", "Its default stride equals the kernel size, 2."],
      ["The convolutions have no padding, so each shrinks the map by 2 pixels and the final map is not 7×7.", "Correct. Use nn.Conv2d(..., 3, padding=1)."],
      ["ReLU must come before each convolution.", "Order does not affect shapes."],
      ["The first stage should have 3 output channels.", "It maps 3 input channels to 64."]
    ], correct: [1],
    explain: "VGG keeps the size inside each stage with padding 1; only pooling halves it. Without padding, 224 shrinks to 3×3 by the end (and even smaller with odd sizes)." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["AlexNet wins ILSVRC", "OverFeat: dense evaluation of a CNN", "VGG takes 2nd place in ILSVRC classification", "ResNet wins ILSVRC", "Perceptual losses with VGG-16 features"],
    start: [2, 4, 0, 3, 1],
    explain: "2012 → 2013 → 2014 → 2015 → 2016." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why3", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why did VGG use only 3×3 convolutions? What are the downsides of that choice?",
    model: `<p><b>Why:</b></p>
<ul>
<li>A stack of \\(n\\) 3×3 layers has the receptive field of one \\((2n+1)\\times(2n+1)\\) layer: two give 5×5, three give 7×7.</li>
<li>It uses fewer parameters and MACs: \\(27C^2\\) vs \\(49C^2\\) for 7×7, and the savings grow with the receptive field.</li>
<li>It adds nonlinearities (one ReLU per layer), so the same receptive field computes a more expressive function; the factorization also acts as a regularizer.</li>
<li>The design is uniform, which made experiments clean and implementations simple; 3×3 kernels later got very fast implementations (Winograd).</li>
</ul>
<p><b>Downsides:</b></p>
<ul>
<li>More layers means more activation memory for training and more sequential steps (latency).</li>
<li>Deeper plain stacks are harder to optimize: VGG needed shallow-network initialization, and plain nets beyond ~20 layers degrade until ResNet.</li>
<li>The effective receptive field is concentrated in the center; truly large context needs many layers or other tools (dilation, pooling, attention).</li>
<li>VGG as a whole is expensive (15.5 G MACs, 138 M parameters) because of its width and dense head, not because of the 3×3 choice.</li>
</ul>`,
    must: ["Receptive field equivalence", "Parameter/compute saving with numbers or formula", "Extra nonlinearities"],
    nice: ["Activation memory cost", "Optimization difficulty of deep plain nets"],
    senior: ["Effective vs theoretical receptive field", "Separates the 3×3 choice from VGG's overall cost (width, dense head)"],
    flags: ["Claims stacks have a larger receptive field than the equivalent kernel", "Claims 3×3 stacks use less memory"],
    follow: ["When would you still use a large kernel?", "How does a depthwise separable 3×3 change the cost?", "Why do ConvNeXt-style models use 7×7 depthwise kernels?"] },
  { id: "budget", code: "M", label: "Derivation", diff: 2,
    prompt: "On a whiteboard, estimate VGG-16's parameter count, compute per image and training memory for a batch of 32 at 224×224. Show your reasoning.",
    model: `<p><b>Parameters.</b> The dense head dominates: fc6 is \\(25{,}088 \\times 4{,}096 \\approx 103\\) M, fc7 \\(4{,}096^2 \\approx 17\\) M, fc8 \\(4\\) M, so about 124 M. Conv layers: a 512→512 3×3 layer has \\(9 \\cdot 512^2 \\approx 2.4\\) M; stage 5 has three, stage 4 has 2½ equivalents, and stages 1–3 add about 1.7 M, so roughly 15 M. Total ≈ 138 M.</p>
<p><b>Compute.</b> A conv layer costs \\(H W \\cdot 9 C_{in} C_{out}\\). At 224² with 64 channels: \\(224^2 \\cdot 9 \\cdot 64^2 \\approx 1.85\\) G. Halving size and doubling channels keeps that per layer, so most of the 13 layers cost ≈ 1.85 G, except conv1_1 (3 input channels, cheap) and stage 5 (a quarter each). The first conv of each stage costs half a unit (only its outputs double), so roughly \\(1 + 1.5 + 2.5 + 2.5 + 0.75 \\approx 8.3\\) "units" of 1.85 G ≈ 15.5 G MACs, or 31 GFLOPs.</p>
<p><b>Activations.</b> Stage 1: two layers of \\(224^2 \\cdot 64 \\approx 3.2\\) M values each; every later stage halves. Summing conv and pool outputs gives about 15 M values ≈ 60 MB per image in float32; with ReLU masks and backward buffers, budget roughly 2× that, so ≈ 120 MB per image × 32 ≈ 4 GB.</p>
<p><b>Fixed part.</b> Weights + gradients + momentum: \\(3 \\times 138\\text{ M} \\times 4\\) bytes ≈ 1.7 GB. Total ≈ 5–6 GB plus framework workspace, which matches experience: VGG-16 at batch 32 fits on a 12–16 GB GPU, and mixed precision roughly halves the activation part.</p>`,
    must: ["fc6 dominates parameters, ≈ 138 M total", "Correct conv MAC formula and ≈ 15 G MACs", "Activations × batch for training memory"],
    nice: ["Constant compute per stage argument", "Weights + grads + optimizer state"],
    senior: ["Framework overhead factor / ReLU masks", "Mentions mixed precision or checkpointing as levers"],
    flags: ["Forgets the H·W factor in conv compute", "Ignores activation memory"],
    follow: ["How does memory change at 512×512 input?", "What does activation checkpointing trade?", "How would the numbers change with Adam?"] },
  { id: "stall", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You re-create VGG-19 exactly as in 2014: Gaussian initialization with standard deviation 0.01, no BatchNorm, SGD. The training loss stays at about 6.9 for thousands of steps. What is happening and how do you fix it?",
    model: `<p><b>Diagnosis.</b> 6.9 ≈ ln 1000: the network predicts a uniform distribution, so it is learning nothing. With std 0.01 and fan-in of a few thousand, each layer multiplies the activation scale by roughly \\(\\sqrt{n \\cdot 0.01^2 / 2}\\), far below 1 (for \\(n = 9 \\cdot 256\\): ≈ 0.34). After 16 conv layers the signal has shrunk by many orders of magnitude, the logits are near zero and the backward gradients vanish in the same way.</p>
<p><b>Check:</b> log per-layer activation and gradient standard deviations at initialization; they should stay roughly constant across depth, and here they decay geometrically.</p>
<p><b>Fixes, in order of preference:</b></p>
<ol>
<li>He (Kaiming) initialization, std \\(\\sqrt{2/\\text{fan-in}}\\) for ReLU, which keeps activation variance constant (lesson 3.3).</li>
<li>Add BatchNorm after each convolution (lesson 3.4); then initialization matters much less and higher learning rates work.</li>
<li>If staying historical: initialize from a trained shallower network, as the authors did, or use a learning rate warmup.</li>
</ol>
<p>Also rule out data problems (labels shuffled, wrong normalization) by overfitting a tiny subset first; a correctly initialized network should drive the loss on 100 images to near zero.</p>`,
    must: ["Recognizes ln(1000) = uniform prediction", "Vanishing activations/gradients from too-small init", "He init and/or BatchNorm as fix"],
    nice: ["Per-layer statistics as diagnostic", "Overfit a tiny batch as a sanity check"],
    senior: ["Quantifies per-layer gain", "Mentions the historical shallow-init workaround"],
    flags: ["Suggests training longer or raising LR without diagnosis", "Blames overfitting"],
    follow: ["Why √(2/fan-in) and not √(1/fan-in)?", "Would Adam fix this on its own?", "What happens with He init but 100 layers?"] },
  { id: "choose", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A colleague suggests VGG-16 for two jobs: (a) the feature network of a perceptual loss for a super-resolution model, and (b) the backbone of an on-device classifier. Evaluate both choices.",
    model: `<p><b>(a) Perceptual loss: reasonable.</b> The loss network is frozen and runs only during training, so its cost matters less. VGG's plain conv stages give feature maps at several resolutions without shortcut connections or normalization layers mixing information, and its features correlate well with perceived similarity; perceptual losses and LPIPS-style metrics were developed and tuned with VGG. Typical practice: compare relu2_2/relu3_3/relu4_3 features, normalize inputs as in ImageNet training, weight layers, and watch for checkerboard or texture artifacts, which can come from emphasizing deep layers. Alternatives (ResNet or self-supervised features) exist but have less tuning history.</p>
<p><b>(b) On-device classifier: poor choice.</b> 138 M parameters (≈ 550 MB in float32, ≈ 140 MB in int8) and 15.5 G MACs per 224² image are far beyond typical mobile budgets of a few hundred M MACs and tens of MB. Better: MobileNetV3, EfficientNet-Lite or a small ResNet/RegNet, which reach higher accuracy at 1–5% of the compute. If VGG must be used, at least replace the dense head with global average pooling (−124 M parameters) and quantize, but compute remains the problem.</p>
<p><b>General point:</b> evaluate a model against the actual constraint of each job (training-only cost vs inference latency, memory and energy).</p>`,
    must: ["(a) acceptable because frozen and training-only", "(b) rejected with cost numbers", "Names a suitable mobile alternative"],
    nice: ["Which VGG layers are used for perceptual losses", "GAP head saves most parameters"],
    senior: ["Distinguishes training-time from inference-time cost", "Notes artifacts/tuning of perceptual losses"],
    flags: ["Rejects (a) only because VGG is old", "Accepts (b) without cost analysis"],
    follow: ["Why does a perceptual loss help compared with L2 on pixels?", "How would you measure on-device latency?", "What does int8 quantization change for VGG?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l01",
  setup() {
    KS.init(); Vgg.init();
    Course.onTheme(() => { KS.render(); Vgg.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
