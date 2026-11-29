/* Lesson 4.3 · Normalization family */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

function rng(seed) {
  let a = seed >>> 0, spare = null;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
}

/* ================= axes visualizer ================= */
const Ax = (function () {
  const C = 8;
  let G = 2, ref = [0, 2];
  const shares = (m, n, c, rn, rc) => {
    if (m === 0) return c === rc;
    if (m === 1) return n === rn;
    if (m === 2) return n === rn && c === rc;
    return n === rn && Math.floor(c * G / C) === Math.floor(rc * G / C);
  };
  function render() {
    const N = +$("#axN").value, HW = +$("#axHW").value;
    $("#axNOut").textContent = N; $("#axHWOut").textContent = `${HW}×${HW}`;
    if (ref[0] >= N) ref[0] = N - 1;
    const svg = $("#svgAx"); svg.innerHTML = "";
    const names = ["BatchNorm", "LayerNorm", "InstanceNorm", `GroupNorm (G = ${G})`];
    const counts = [N * HW * HW, C * HW * HW, HW * HW, (C / G) * HW * HW];
    const cw = 30, rh = Math.min(16, 96 / N);
    names.forEach((nm, m) => {
      const px = 20 + (m % 2) * 340, py = 24 + Math.floor(m / 2) * 140;
      const t = svgEl("text", { x: px, y: py - 8, class: "ks-t" }, svg); t.textContent = nm;
      const ct = svgEl("text", { x: px + C * cw + 8, y: py + 12 }, svg); ct.textContent = `${counts[m].toLocaleString("en-US")}`;
      const ct2 = svgEl("text", { x: px + C * cw + 8, y: py + 26 }, svg); ct2.textContent = "values/stat";
      for (let n = 0; n < N; n++) for (let c = 0; c < C; c++) {
        const on = shares(m, n, c, ref[0], ref[1]), me = n === ref[0] && c === ref[1];
        const r = svgEl("rect", { x: px + c * cw, y: py + n * rh, width: cw - 2, height: rh - 2, rx: 2, fill: me ? css("--hot") : on ? css("--accent") : css("--sunk"), "fill-opacity": me ? 1 : on ? 0.75 : 1, stroke: css("--line"), "stroke-width": 0.6, class: "ax-cell" }, svg);
        r.addEventListener("click", () => { ref = [n, c]; render(); });
      }
      const lc = svgEl("text", { x: px, y: py + N * rh + 12 }, svg); lc.textContent = "channels →";
      if (m % 2 === 0) { const ln = svgEl("text", { x: px - 6, y: py + 8, "text-anchor": "end" }, svg); ln.textContent = "N"; }
    });
    $("#axInfo").innerHTML = `reference: example <b>${ref[0] + 1}</b>, channel <b>${ref[1] + 1}</b> · values per mean/variance: BN <b>${counts[0].toLocaleString("en-US")}</b> (grows with batch), LN <b>${counts[1].toLocaleString("en-US")}</b>, IN <b>${counts[2].toLocaleString("en-US")}</b>, GN <b>${counts[3].toLocaleString("en-US")}</b>` + (N === 1 ? " · with N = 1, BatchNorm's set equals InstanceNorm's" : "");
  }
  function init() {
    segInit("axG", G, v => { G = v; render(); });
    ["axN", "axHW"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= measured properties ================= */
const Nb = (function () {
  const C = 8, P = 16;
  let N = 4, G = 2, seed = 1;
  function image(r) {
    const b = r(), k = Math.exp(0.3 * r()), off = []; for (let c = 0; c < C; c++) off.push(r());
    const x = new Float64Array(C * P);
    for (let c = 0; c < C; c++) for (let p = 0; p < P; p++) x[c * P + p] = k * (off[c] + r()) + b;
    return x;
  }
  const norm = (vals) => { const m = vals.reduce((a, v) => a + v, 0) / vals.length, v = vals.reduce((a, x) => a + (x - m) ** 2, 0) / vals.length; return [m, Math.sqrt(v + 1e-5)]; };
  function apply(method, batch, evalStats) {
    // returns normalized output of image 0
    const x0 = batch[0], out = new Float64Array(C * P);
    if (method === "bn") {
      for (let c = 0; c < C; c++) { const vals = []; batch.forEach(im => { for (let p = 0; p < P; p++) vals.push(im[c * P + p]); }); const [m, s] = norm(vals); for (let p = 0; p < P; p++) out[c * P + p] = (x0[c * P + p] - m) / s; }
    } else if (method === "bne") {
      for (let c = 0; c < C; c++) { const [m, s] = evalStats[c]; for (let p = 0; p < P; p++) out[c * P + p] = (x0[c * P + p] - m) / s; }
    } else {
      const g = method === "ln" ? 1 : method === "in" ? C : G, cpg = C / g;
      for (let gi = 0; gi < g; gi++) { const vals = []; for (let c = gi * cpg; c < (gi + 1) * cpg; c++) for (let p = 0; p < P; p++) vals.push(x0[c * P + p]); const [m, s] = norm(vals); for (let c = gi * cpg; c < (gi + 1) * cpg; c++) for (let p = 0; p < P; p++) out[c * P + p] = (x0[c * P + p] - m) / s; }
    }
    return out;
  }
  const maxDiff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
  const fmt = (d) => d < 5e-3 ? `<span class="nb-zero">0</span>` : d.toFixed(2);
  function render() {
    const r = rng(seed * 101 + N), batch = []; for (let i = 0; i < N; i++) batch.push(image(r));
    const r2 = rng(seed * 733 + 7), batch2 = [batch[0]]; for (let i = 1; i < N; i++) batch2.push(image(r2));
    const r3 = rng(555), pop = []; for (let i = 0; i < 500; i++) pop.push(image(r3));
    const evalStats = []; for (let c = 0; c < C; c++) { const vals = []; pop.forEach(im => { for (let p = 0; p < P; p++) vals.push(im[c * P + p]); }); evalStats.push(norm(vals)); }
    const glob = Float64Array.from(batch[0], v => 3 * v + 2);
    const chan = Float64Array.from(batch[0], (v, i) => i < P ? 3 * v + 2 : v);
    const rows = [["bn", "BatchNorm (training)", `${N * P}`], ["bne", "BatchNorm (eval)", "500 × 16 (fixed)"], ["ln", "LayerNorm", `${C * P}`], ["in", "InstanceNorm", `${P}`], ["gn", `GroupNorm (G = ${G})`, `${(C / G) * P}`]];
    $("#nbTable").innerHTML = `<thead><tr><th>Method</th><th class="num">Batch-mates replaced</th><th class="num">Whole image × 3 + 2</th><th class="num">Channel 1 × 3 + 2</th><th class="num">Values per stat</th></tr></thead><tbody>` +
      rows.map(([m, name, cnt]) => {
        const base = apply(m, batch, evalStats);
        const d1 = maxDiff(base, apply(m, batch2, evalStats));
        const d2 = maxDiff(base, apply(m, [glob, ...batch.slice(1)], evalStats));
        const d3 = maxDiff(base, apply(m, [chan, ...batch.slice(1)], evalStats));
        return `<tr><td>${name}</td><td class="num">${fmt(d1)}</td><td class="num">${fmt(d2)}</td><td class="num">${fmt(d3)}</td><td class="num">${cnt}</td></tr>`;
      }).join("") + `</tbody>`;
  }
  function init() {
    segInit("nbN", N, v => { N = v; render(); });
    segInit("nbG", G, v => { G = v; render(); });
    $("#nbSeed").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["BatchNorm axes", "Per channel, over N, H, W. Depends on the batch; running stats for inference; folds into conv."],
  ["LayerNorm axes", "Per example, over C, H, W (per token over features in transformers). Same in training and inference."],
  ["InstanceNorm axes", "Per example and channel, over H, W. Removes each image's per-channel mean and contrast (style)."],
  ["GroupNorm axes", "Per example, over C/G channels and H, W. G = 1 → LN, G = C → IN. Default G = 32."],
  ["GN paper numbers", "ResNet-50, 32 imgs/GPU: BN 23.6%, GN 24.1%, LN 25.3%, IN 28.4%. At 2 imgs/GPU: BN 34.7%, GN 24.1%."],
  ["Batch size 1", "BatchNorm in training mode with N = 1 normalizes over H, W only: the same set as InstanceNorm."],
  ["Invariances", "LN: per-example affine. IN: per-channel, per-example affine. GN: per-group. BN: per-channel over the batch."],
  ["Weight standardization", "Normalize each filter's weights (mean 0, std 1) before the conv. GN + WS ≈ BN at micro-batches."],
  ["RMSNorm", "x / RMS(x) · γ: LayerNorm without mean subtraction or β. Cheaper; common in large models."],
  ["AdaIN", "σ(s)·(x − μ(x))/σ(x) + μ(s): give content features the style's channel statistics."],
  ["Conditional norms", "γ, β predicted from a condition: class (cond. BN), style (StyleGAN), segmentation map (SPADE), timestep/text (adaLN)."],
  ["Choosing", "Big-batch CNNs: BN. Small-batch detection/3D: GN/IN/SyncBN/frozen BN. Style: IN/AdaIN. Transformers: LN/RMSNorm."]
];

/* ================= questions ================= */
const QS = [
  { id: "gnax", type: "single", diff: 1,
    stem: "<p>Over which elements does GroupNorm compute each mean and variance for an N×C×H×W tensor?</p>",
    options: [
      ["One channel over the whole batch", "That is BatchNorm."],
      ["One example, a group of C/G channels, all H×W positions", "Correct."],
      ["One example, one channel", "That is InstanceNorm (GN with G = C)."],
      ["All channels of all examples", "Not a standard method."]
    ], correct: [1],
    explain: "GN interpolates between LayerNorm (G = 1) and InstanceNorm (G = C)." },
  { id: "gncount", type: "numeric", diff: 1,
    stem: "<p>A GroupNorm layer has C = 256 channels, G = 32 groups and a 14×14 feature map. From how many values is each mean computed?</p>",
    answer: 1568, tol: 0, unit: "values",
    mistakes: { 196: "That is InstanceNorm's count (one channel). A group has 8 channels.", 50176: "That is LayerNorm's count (all 256 channels).", 6272: "Each group has 256/32 = 8 channels: 8 · 196." },
    explain: "(256/32) · 14 · 14 = 8 · 196 = 1,568." },
  { id: "lncount", type: "numeric", diff: 1,
    stem: "<p>LayerNorm over a convolutional feature map with C = 64 and 7×7 spatial size: how many values per mean?</p>",
    answer: 3136, tol: 0, unit: "values",
    mistakes: { 49: "That is InstanceNorm (one channel).", 64: "LN on conv maps includes the spatial positions too: 64 · 49." },
    explain: "64 · 7 · 7 = 3,136 per example." },
  { id: "special", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["GroupNorm with G = 1 equals LayerNorm (over C, H, W).", "True."],
      ["GroupNorm with G = C equals InstanceNorm.", "True."],
      ["BatchNorm in training mode with batch size 1 normalizes like InstanceNorm.", "True: the set becomes one channel of one image."],
      ["LayerNorm behaves differently at training and inference time.", "False: it uses no batch statistics."]
    ], correct: [0, 1, 2],
    explain: "The four methods are one formula with different statistic sets." },
  { id: "batchdep", type: "single", diff: 1,
    stem: "<p>Which normalization makes one example's output depend on the other examples in the mini-batch?</p>",
    options: [
      ["LayerNorm", "Per example only."],
      ["InstanceNorm", "Per example and channel."],
      ["BatchNorm in training mode", "Correct."],
      ["GroupNorm", "Per example only."]
    ], correct: [2],
    explain: "That coupling is why only BN needs running statistics and degrades at small batch sizes." },
  { id: "style", type: "single", diff: 2,
    stem: "<p>Why does InstanceNorm help fast neural style transfer?</p>",
    options: [
      ["It is faster to compute than BatchNorm.", "Not the reason."],
      ["It removes each content image's per-channel mean and contrast, which carry much of its 'style', so the network does not have to undo them.", "Correct."],
      ["It increases the receptive field.", "No."],
      ["It reduces the number of parameters.", "Same parameters as BN."]
    ], correct: [1],
    explain: "AdaIN then sets these statistics to the style image's." },
  { id: "med", type: "single", diff: 3,
    stem: "<p>A CT model must estimate tissue density, where absolute intensity (Hounsfield units) is the signal. Why might InstanceNorm throughout the network be a poor choice?</p>",
    options: [
      ["It cannot be used with 3D convolutions.", "It can."],
      ["It normalizes away each channel's mean and scale per patch, removing absolute intensity information the task needs.", "Correct. Consider GroupNorm or keep intensity information through other paths."],
      ["It requires large batches.", "It does not use the batch."],
      ["It doubles memory use.", "No."]
    ], correct: [1],
    explain: "Normalization encodes invariances; make sure they match the task." },
  { id: "infer", type: "single", diff: 2,
    stem: "<p>Why do mobile CNNs usually keep BatchNorm rather than GroupNorm?</p>",
    options: [
      ["GroupNorm is less accurate at every batch size.", "Close to BN at normal batch sizes."],
      ["BatchNorm becomes a fixed affine map at inference and folds into the preceding convolution at zero cost; GroupNorm must compute statistics on every input.", "Correct."],
      ["GroupNorm needs more parameters.", "Same: 2C."],
      ["GroupNorm cannot be quantized.", "It can, with care."]
    ], correct: [1],
    explain: "Inference cost matters as much as training behavior for deployment." },
  { id: "gap", type: "numeric", diff: 1,
    stem: "<p>In the GroupNorm paper, ResNet-50 at 2 images per GPU had 34.7% top-1 error with BatchNorm and 24.1% with GroupNorm. What is the difference in percentage points?</p>",
    answer: 10.6, tol: 0.01, unit: "points",
    mistakes: { 0.5: "That is the gap at 32 images per GPU (23.6% vs 24.1%)." },
    explain: "34.7 − 24.1 = 10.6 points." },
  { id: "code", type: "code", diff: 1,
    stem: "<p>This line raises an error when the model is built. Why?</p><pre>norm = nn.GroupNorm(num_groups=32, num_channels=48)</pre>",
    options: [
      ["GroupNorm needs a batch size argument.", "It does not."],
      ["48 channels cannot be split into 32 equal groups; num_channels must be divisible by num_groups.", "Correct. Use e.g. 16 groups of 3, or 8 of 6."],
      ["num_groups must be 1.", "Any divisor works."],
      ["GroupNorm only works on 3D inputs.", "It works on N×C×* tensors."]
    ], correct: [1],
    explain: "For narrow layers, choose groups by channels-per-group." },
  { id: "adain", type: "single", diff: 2,
    stem: "<p>What does AdaIN(x, s) do?</p>",
    options: [
      ["Adds the style features to the content features.", "No."],
      ["Normalizes each channel of the content features and rescales them to the style features' per-channel mean and standard deviation.", "Correct."],
      ["Learns γ and β by gradient descent for each style.", "AdaIN has no learned affine parameters; they come from the style input."],
      ["Normalizes over the batch.", "Per instance."]
    ], correct: [1],
    explain: "σ(s)·(x − μ(x))/σ(x) + μ(s)." },
  { id: "rms", type: "single", diff: 2,
    stem: "<p>How does RMSNorm differ from LayerNorm?</p>",
    options: [
      ["It normalizes over the batch.", "No, per token like LN."],
      ["It does not subtract the mean (and has no bias β); it divides by the root mean square.", "Correct."],
      ["It uses the median instead of the mean.", "No."],
      ["It normalizes weights instead of activations.", "That is weight normalization/standardization."]
    ], correct: [1],
    explain: "Cheaper, and in practice as good for large transformers." },
  { id: "tf", type: "single", diff: 2,
    stem: "<p>Why do transformers use LayerNorm rather than BatchNorm?</p>",
    options: [
      ["BatchNorm cannot be applied to vectors.", "It can be applied to features."],
      ["Statistics per token are independent of batch size, sequence length and padding, and identical at training and inference; batch statistics over variable-length token sequences are noisy and awkward.", "Correct."],
      ["LayerNorm has more parameters, so it is more expressive.", "Similar parameter counts."],
      ["BatchNorm prevents attention from working.", "Not literally."]
    ], correct: [1],
    explain: "The same reasons made LN the choice for RNNs in 2016." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Batch Normalization", "Layer Normalization", "AdaIN", "Group Normalization", "ConvNeXt with LayerNorm"],
    start: [2, 4, 0, 3, 1],
    explain: "2015 → 2016 → 2017 → 2018 → 2022." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "det", code: "S", label: "System design", diff: 2,
    prompt: "You are training a detector from scratch (no ImageNet weights) at 1024×1024 resolution; only 2 images fit per GPU on 8 GPUs. How do you handle normalization in the backbone, neck and heads?",
    model: `<p><b>Problem:</b> per-GPU BN would normalize over 2 images: noisy statistics, strong train/eval mismatch. Frozen BN is not an option without pretrained statistics.</p>
<p><b>Options:</b></p>
<ul>
<li><b>GroupNorm (G = 32) everywhere</b>, optionally with weight standardization in the convolutions: batch-independent, works from scratch (the GN paper trained Mask R-CNN from scratch competitively), identical training and inference.</li>
<li><b>SyncBN:</b> statistics over all 16 images across GPUs. Better than per-GPU BN, still small, adds an all-reduce per BN layer (communication cost at high resolution is acceptable since statistics are per channel).</li>
<li><b>Hybrid:</b> SyncBN in the backbone, GN in the FPN and heads (heads see different feature levels and positive/negative imbalance; GN is standard there, e.g. FCOS).</li>
</ul>
<p><b>Choice:</b> GN + WS in backbone, GN in neck and heads, trained with a longer schedule (from-scratch detectors need ~3× more iterations), warmup, and gradient clipping. If accuracy falls short, try SyncBN in the backbone.</p>
<p><b>Checks:</b> output identical for an image alone vs in a batch; training stability (loss curves per head); final inference cost: GN cannot be folded, so measure latency and consider converting to BN-fused structures if deployment is constrained.</p>`,
    must: ["Rejects per-GPU BN at batch 2", "Proposes GN (and/or SyncBN) with reasons", "Considers heads/neck separately or inference cost"],
    nice: ["Weight standardization", "Longer schedule from scratch"],
    senior: ["Inference cost of GN vs fused BN", "Check of batch-independence"],
    flags: ["Uses gradient accumulation to fix BN", "Ignores the small batch"],
    follow: ["What does SyncBN cost in communication?", "How would you deploy a GN model on an edge device?", "Why do heads benefit from GN?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 1,
    prompt: "Compare BatchNorm, LayerNorm, InstanceNorm and GroupNorm: axes, batch dependence, what they remove, and where each is used.",
    model: `<ul>
<li><b>BN:</b> per channel over (N, H, W). Batch-dependent in training, running statistics at inference (fixed affine, foldable). Removes batch-level per-channel shifts/scales; adds regularizing noise. Best for CNNs with ≥ 16 examples per device.</li>
<li><b>LN:</b> per example over (C, H, W) (per token over features in transformers). Batch-independent, same at train/test. Removes per-example global shift/scale. Default in transformers and ConvNeXt; weaker than BN in classic ResNets (25.3% vs 23.6% in GN paper).</li>
<li><b>IN:</b> per example and channel over (H, W). Removes per-channel mean and contrast of each image (style, also absolute intensity). Style transfer, image generation, nnU-Net 3D segmentation; poor for recognition (28.4%).</li>
<li><b>GN:</b> per example over channel groups and (H, W); G = 32. Batch-independent; between LN and IN. Detection/segmentation at small batches, from-scratch training; ≈ BN accuracy at normal batch (24.1%) and much better at tiny batches.</li>
</ul>
<p><b>Common points:</b> same formula, different statistic sets; all learn per-channel γ, β. Only BN couples examples and needs special care in inference, fine-tuning and distributed training; only BN is free at inference.</p>`,
    must: ["Correct axes for all four", "Batch dependence only for BN", "A typical use for each"],
    nice: ["Invariance/what is removed", "GN paper numbers"],
    senior: ["Inference cost (fold vs compute)", "G = 1/G = C special cases"],
    flags: ["Swaps LN and IN axes", "Says LN uses running statistics"],
    follow: ["What happens to BN with batch size 1?", "Why is IN bad for classification?", "How does LN in ViTs differ from LN on conv maps?"] },
  { id: "tfln", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why did transformers adopt LayerNorm instead of BatchNorm, and why could ConvNeXt switch a CNN to LayerNorm without losing accuracy?",
    model: `<p><b>Transformers:</b> inputs are sequences of tokens with variable length and padding; BN would compute statistics across tokens of different examples and positions, mixing padded positions and varying with batch composition and sequence length, and would need running statistics that don't match inference. In NLP, BN in transformers trained poorly (large fluctuations in batch statistics, as later analyzed by Shen et al. 2020). LN normalizes each token independently: no batch dependence, identical train/test behavior, natural for autoregressive inference with batch size 1. Pre-norm placement (LN inside residual branches) also keeps the residual stream clean (lesson 3.5).</p>
<p><b>ConvNeXt:</b> it modernized a ResNet step by step toward transformer design choices: patchify stem, depthwise 7×7 convs, inverted bottlenecks, GELU, fewer activations and norms, and AdamW with a ViT-style recipe (long schedule, strong augmentation, drop path, layer scale). In that context, swapping BN for LN cost nothing (it slightly improved accuracy in their ablation), because the training recipe and architecture no longer depended on BN's specific benefits (its regularizing noise and its stabilization of plain ReLU stacks are replaced by other components). LN also simplified the design: no batch dependence, same behavior at any batch size.</p>
<p><b>Lesson:</b> BN's advantage in classic ResNets is real but partly tied to the recipe; with modern architectures and training, batch-independent norms are competitive.</p>`,
    must: ["Variable-length sequences / batch statistics issues for BN in transformers", "LN per-token independence and train/test consistency", "ConvNeXt context: recipe and architecture changes"],
    nice: ["Pre-norm and residual stream", "Batch size 1 inference"],
    senior: ["BN's benefits being replaced by other components", "Cites analysis of BN instability in transformers"],
    flags: ["Claims BN is impossible for vectors", "Ignores the training recipe"],
    follow: ["What is pre-norm vs post-norm?", "Would LN work in a MobileNet for deployment?", "What is layer scale?"] },
  { id: "batch1", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A model's predictions for the same image differ depending on which other images are in the request batch at serving time. What causes this and how do you fix it?",
    model: `<p><b>Cause:</b> some layer uses statistics computed across the batch at inference. Almost always a BatchNorm layer still in training mode (model.eval() not called, or train() called again later, or some submodule re-set to training), so it normalizes with the current batch's statistics. Less common: custom layers with batch-level operations (batch-wise softmax, ranking), test-time augmentation code mixing images, or Dropout left active (randomness rather than batch dependence).</p>
<p><b>Diagnose:</b></p>
<ul>
<li>Run one image alone and inside different batches; compare outputs layer by layer to find the first divergence.</li>
<li>Check <code>module.training</code> for every module at serving time; check that the export (TorchScript/ONNX) was done in eval mode.</li>
</ul>
<p><b>Fix:</b> call <code>model.eval()</code> before serving/export, and add a unit test that asserts identical outputs for an image alone vs batched. If BN running statistics are poor (e.g. after fine-tuning with tiny batches), recalibrate them on representative data, or switch to batch-independent normalization (GN/LN). For export, fold BN into convolutions so the deployed graph has no BN at all.</p>`,
    must: ["Identifies BN in training mode (batch statistics) as the main cause", "Layer-wise comparison to diagnose", "model.eval() and a regression test"],
    nice: ["Export in eval mode / fold BN", "Recalibration of running stats"],
    senior: ["Considers other batch-level ops", "Unit test as prevention"],
    flags: ["Blames GPU nondeterminism only", "Suggests larger serving batches"],
    follow: ["How do you fold BN into a conv?", "Why could recalibration be needed after fine-tuning?", "How would you test this in CI?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l03",
  setup() {
    Ax.init(); Nb.init();
    Course.onTheme(Ax.render);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
