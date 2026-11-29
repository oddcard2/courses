/* Lesson 7.3 · Encoder–decoder architectures */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const fmtB = v => v >= 1e9 ? (v / 1e9).toFixed(2) + " GB" : (v / 1e6).toFixed(0) + " MB";

/* ================= U-Net sizes ================= */
const Un = (function () {
  let pad = 0;
  function compute(n, D) {
    const enc = [], dec = []; let ok = true, why = "", mem = 0, s = n;
    for (let l = 0; l < D; l++) {
      const c = 64 << l, a = pad ? s : s - 2, b = pad ? s : s - 4;
      if (b <= 0) return { ok: false, why: "maps shrink to nothing" };
      mem += (a * a + b * b) * c;
      if (b % 2) { ok = false; why = `level ${l + 1}: size ${b} is odd before pooling`; }
      enc.push({ s: b, c });
      s = Math.floor(b / 2); mem += s * s * c;
    }
    const cb = 64 << D, a = pad ? s : s - 2, b = pad ? s : s - 4;
    if (b <= 0) return { ok: false, why: "bottleneck shrinks to nothing" };
    mem += (a * a + b * b) * cb;
    const bott = { s: b, c: cb }; s = b;
    for (let l = D - 1; l >= 0; l--) {
      const c = 64 << l, u = 2 * s; mem += u * u * c + u * u * 2 * c;
      if (enc[l].s < u) { ok = false; why = why || `level ${l + 1}: skip smaller than decoder map`; }
      const a2 = pad ? u : u - 2, b2 = pad ? u : u - 4; mem += (a2 * a2 + b2 * b2) * c;
      dec.unshift({ s: b2, c, crop: enc[l].s - u }); s = b2;
    }
    mem += s * s * 2;
    return { ok, why, enc, dec, bott, out: s, mem: mem * 4 };
  }
  function render() {
    const n = +$("#unI").value, D = +$("#unD").value; $("#unIOut").textContent = n; $("#unDOut").textContent = D;
    const r = compute(n, D), svg = $("#svgUn"); svg.innerHTML = "";
    if (!r.enc) { txt(svg, { x: 20, y: 40 }, "Invalid: " + r.why).style.fill = css("--bad"); $("#unRes").innerHTML = resCells([["Status", "invalid", r.why]]); return; }
    const rowH = 240 / (D + 1), bw = l => Math.max(26, 70 - l * 8);
    const box = (x, y, l, item, col) => {
      svgEl("rect", { x: x - bw(l) / 2, y, width: bw(l), height: rowH - 14, rx: 4, fill: css(col), "fill-opacity": 0.25, stroke: css(col) }, svg);
      txt(svg, { x, y: y + (rowH - 14) / 2 - 1, "text-anchor": "middle", class: "ks-t" }, `${item.s}²`).style.fontSize = "11px";
      txt(svg, { x, y: y + (rowH - 14) / 2 + 12, "text-anchor": "middle" }, `×${item.c}`).style.fontSize = "10px";
    };
    r.enc.forEach((e, l) => {
      box(130 + l * 40, 10 + l * rowH, l, e, "--accent");
      const d = r.dec[l]; box(550 - l * 40, 10 + l * rowH, l, d, "--good");
      const y = 10 + l * rowH + (rowH - 14) / 2;
      svgEl("line", { x1: 130 + l * 40 + bw(l) / 2, y1: y, x2: 550 - l * 40 - bw(l) / 2, y2: y, stroke: css("--muted"), "stroke-dasharray": "5 4" }, svg);
      if (!pad && d.crop > 0) txt(svg, { x: 340, y: y - 4, "text-anchor": "middle" }, `crop ${d.crop / 2} px per side`).style.fontSize = "10px";
    });
    box(340, 10 + D * rowH, D, r.bott, "--hot");
    txt(svg, { x: 10, y: 22 }, `in ${n}²`);
    txt(svg, { x: 670, y: 22, "text-anchor": "end" }, `out ${r.out}²`);
    const st = r.ok ? `${n} → ${r.out}` : "invalid";
    $("#unRes").innerHTML = resCells([
      ["Input → output", st, r.ok ? (pad ? "same padding keeps the size" : `${(n - r.out) / 2} px lost per side`) : r.why],
      ["Bottleneck", `${r.bott.s}² × ${r.bott.c}`, `${D} poolings, ${2 ** D}× downsampling`],
      ["Activation memory", fmtB(r.mem), "batch 1, FP32, forward outputs"],
      ["Top level share", `${(100 * (r.enc[0].s ** 2) * 64 * 4 * 2 / r.mem).toFixed(0)}%+`, "full-resolution encoder maps alone; decoder top level adds more"]
    ]);
  }
  function init() { segInit("unP", pad, v => { pad = v; render(); }); ["#unI", "#unD"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= losses under imbalance ================= */
const Ls = (function () {
  const NAMES = ["Cross-entropy", "Weighted CE", "Focal (γ = 2)", "Soft Dice"], COLS = ["--muted", "--hot", "--accent", "--good"];
  function vals(f, p, q) {
    const ce = -(f * Math.log(p) + (1 - f) * Math.log(1 - q));
    const wce = -(0.5 * Math.log(p) + 0.5 * Math.log(1 - q));
    const fo = -(f * (1 - p) ** 2 * Math.log(p) + (1 - f) * q * q * Math.log(1 - q));
    const I = f * p, P = f * p + (1 - f) * q, G = f, dice = 1 - 2 * I / (P + G);
    return [ce, wce, fo, dice, { I, P, G }];
  }
  function shares(f, p, q, v) {
    const ce = (f / p) / (f / p + (1 - f) / (1 - q));
    const wce = (0.5 / p) / (0.5 / p + 0.5 / (1 - q));
    const gf = Math.abs(2 * (1 - p) * Math.log(p) - (1 - p) ** 2 / p), gb = Math.abs(-2 * q * Math.log(1 - q) + q * q / (1 - q));
    const fo = f * gf / (f * gf + (1 - f) * gb);
    const { I, P, G } = v[4], df = f * 2 * (P + G - I), db = (1 - f) * 2 * I;
    return [ce, wce, fo, df / (df + db)];
  }
  function render() {
    const f = 0.001 * Math.pow(500, +$("#lsF").value / 100), p = +$("#lsP").value, q = +$("#lsQ").value;
    $("#lsFOut").textContent = f < 0.01 ? (100 * f).toFixed(2) + "%" : (100 * f).toFixed(1) + "%";
    $("#lsPOut").textContent = p.toFixed(2); $("#lsQOut").textContent = q.toFixed(3);
    const v = vals(f, p, q), v0 = vals(f, 0.5, 0.5), sh = shares(f, p, q, v);
    const norm = [0, 1, 2, 3].map(i => v[i] / v0[i]);
    const svg = $("#svgLs"); svg.innerHTML = "";
    const panel = (x0, title, arr, fmt, maxv) => {
      txt(svg, { x: x0, y: 16, class: "ks-t" }, title);
      arr.forEach((a, i) => {
        const y = 32 + i * 48, w = 200 * Math.min(a, maxv) / maxv;
        txt(svg, { x: x0, y: y + 12 }, NAMES[i]);
        svgEl("rect", { x: x0, y: y + 18, width: 200, height: 16, fill: "none", stroke: css("--line") }, svg);
        svgEl("rect", { x: x0, y: y + 18, width: Math.max(0.5, w), height: 16, fill: css(COLS[i]), "fill-opacity": 0.85 }, svg);
        txt(svg, { x: x0 + 206, y: y + 31 }, fmt(a));
      });
    };
    panel(10, "Loss ÷ loss of guessing (p = q = 0.5)", norm, a => a.toFixed(2), 1.2);
    svgEl("line", { x1: 10 + 200 / 1.2, y1: 26, x2: 10 + 200 / 1.2, y2: 226, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    panel(360, "Share of gradient from foreground", sh, a => (100 * a).toFixed(0) + "%", 1);
    const dscore = 2 * v[4].I / (v[4].P + v[4].G);
    $("#lsRes").innerHTML = resCells([
      ["Foreground pixels", Math.round(1e5 * f).toLocaleString("en-US"), `of 100,000; recall ${(100 * p).toFixed(0)}% if thresholded at 0.5: ${p > 0.5 ? "found" : "missed"}`],
      ["Cross-entropy", v[0].toFixed(4), `${(100 * norm[0]).toFixed(0)}% of the guessing loss`],
      ["Soft Dice score", dscore.toFixed(3), `loss ${v[3].toFixed(3)}`],
      ["False-positive mass", Math.round(1e5 * (1 - f) * q).toLocaleString("en-US"), "expected background pixels predicted as foreground"]
    ]);
  }
  function init() { ["#lsF", "#lsP", "#lsQ"].forEach(s => $(s).addEventListener("input", render)); $("#lsF").value = 37; render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["U-Net", "Encoder: 2 × (3 × 3 conv) + pool, channels 64 → 1024. Decoder: 2 × 2 up-conv, concat skip, 2 × (3 × 3 conv). 1 × 1 output."],
  ["Valid convolutions", "572 → 388; 92 px lost per side; skips center-cropped; overlap-tile inference with mirrored borders."],
  ["Why skips", "Encoder maps carry the spatial detail lost by pooling; the decoder combines them with upsampled semantics."],
  ["SegNet", "Stores max-pooling indices; decoder places values at those positions (sparse), then convolves. Memory-light."],
  ["Concat vs add", "Concatenation keeps sources separate (2C channels, 2× conv cost); addition (FPN, FCN) merges into C."],
  ["U-Net results", "30 EM training images; ISBI 2015 cell tracking IoU 92% vs 83% (PhC-U373), 77.5% vs 46% (DIC-HeLa)."],
  ["Border weight map", "w = w_c + w₀ exp(−(d₁ + d₂)²/2σ²), w₀ = 10, σ ≈ 5 px: up-weights gaps between touching cells."],
  ["Soft Dice loss", "1 − 2Σpg/(Σp + Σg); gradient scales with 1/(P + G): insensitive to background count, unstable for tiny masks."],
  ["Dice + CE", "nnU-Net default: Dice's imbalance robustness + CE's smooth gradients; deep supervision."],
  ["Lovász-softmax", "Convex surrogate of the Jaccard loss; directly optimizes IoU; often for fine-tuning."],
  ["nnU-Net", "Self-configuring U-Net (preprocessing, patch size, depth, training) beat most specialized pipelines on 23 datasets."],
  ["Memory", "Dominated by the full-resolution top level; halving input size ≈ 4× less activation memory."]
];

/* ================= questions ================= */
const QS = [
  { id: "skip", type: "single", diff: 1,
    stem: "<p>What do U-Net's skip connections pass from encoder to decoder?</p>",
    options: [
      ["Only the class scores of the encoder levels", "That is FCN."],
      ["Only the indices of max-pooling winners", "That is SegNet."],
      ["The full encoder feature maps at each level, concatenated with the upsampled decoder features", "Correct."],
      ["Nothing; U-Net has no skips", "Skips are its defining feature."]
    ], correct: [2],
    explain: "The decoder can learn how to combine fine detail with upsampled semantics." },
  { id: "valid", type: "numeric", diff: 2,
    stem: "<p>In the original U-Net (valid 3 × 3 convolutions, two per level, four poolings), what output size does a 572 × 572 input produce?</p>",
    answer: 388, tol: 0.1, unit: "px",
    mistakes: { 572: "Valid convolutions shrink the maps.", 392: "The last two convolutions remove 4 more pixels." },
    explain: "572 → … → 28 at the bottleneck → 52 → 100 → 196 → 388." },
  { id: "lost", type: "numeric", diff: 2,
    stem: "<p>With a 572-pixel input and a 388-pixel output, by how many pixels must neighboring tiles overlap (in total, along one axis) so that outputs tile seamlessly?</p>",
    answer: 184, tol: 0.1, unit: "px",
    mistakes: { 92: "That is the border lost on one side; tiles lose it on both sides.", 388: "That is the output size." },
    explain: "572 − 388 = 184: input tiles overlap by 184 px so the 388-px outputs abut." },
  { id: "segnet", type: "single", diff: 2,
    stem: "<p>What is the main advantage of SegNet's unpooling with max-pooling indices over U-Net's skips?</p>",
    options: [
      ["Higher accuracy on all benchmarks", "U-Net-style skips are usually more accurate."],
      ["Memory: the decoder needs only small integer indices instead of full encoder feature maps", "Correct."],
      ["It needs no decoder convolutions", "It still convolves the sparse maps."],
      ["It works only with average pooling", "It requires max pooling."]
    ], correct: [1],
    explain: "A trade-off the SegNet paper measures explicitly." },
  { id: "concat", type: "single", diff: 2,
    stem: "<p>A decoder level fuses C upsampled channels with C skip channels, followed by a 3 × 3 convolution to C channels. How does concatenation compare with addition?</p>",
    options: [
      ["Same cost", "Concatenation doubles the input channels."],
      ["Concatenation doubles the convolution's input channels (about 2× its cost) but lets it weigh the two sources separately", "Correct."],
      ["Addition is twice as expensive", "No."],
      ["Concatenation removes the need to store encoder maps", "Both store them."]
    ], correct: [1],
    explain: "FPN and FCN add; U-Net concatenates." },
  { id: "diceg", type: "single", diff: 3,
    stem: "<p>Why is the soft Dice loss insensitive to the number of background pixels?</p>",
    options: [
      ["Because it ignores background pixels entirely", "Background predictions enter P."],
      ["Its value and gradients depend on Σp, Σg and Σpg, which are dominated by the foreground and the predicted foreground; adding correctly predicted background pixels (p ≈ 0) changes none of them", "Correct."],
      ["Because it is normalized by the number of pixels", "It is not."],
      ["Because it uses a logarithm", "No log in Dice."]
    ], correct: [1],
    explain: "Cross-entropy, by contrast, averages over all pixels, so easy background dilutes the foreground signal." },
  { id: "dice", type: "numeric", diff: 2,
    stem: "<p>Ground truth has 100 foreground pixels. The model assigns p = 0.8 to each of them and p = 0.01 to 10,000 background pixels. What is the soft Dice score 2Σpg / (Σp + Σg)? Three decimals.</p>",
    answer: 0.571, tol: 0.003, unit: "",
    mistakes: { 0.889: "Include the background predictions in Σp: 10,000 × 0.01 = 100 more.", 0.8: "Dice is not the mean foreground probability.", 0.4: "Dice = 2I / (P + G), not I / (P + G − I)." },
    explain: "Σpg = 80; Σp = 80 + 100 = 180; Σg = 100; Dice = 160 / 280 ≈ 0.571. Small probabilities spread over many background pixels add up." },
  { id: "ce", type: "single", diff: 1,
    stem: "<p>With 1% foreground, a model predicting background everywhere with high confidence has a low cross-entropy. Why is this a problem?</p>",
    options: [
      ["Cross-entropy cannot be computed for imbalanced data.", "It can."],
      ["The loss looks good while every foreground pixel is missed; foreground pixels contribute little to the average and the gradient", "Correct."],
      ["The model will predict foreground everywhere instead.", "The opposite."],
      ["It causes NaN losses.", "No."]
    ], correct: [1],
    explain: "Weighting, focal, Dice or combined losses rebalance the signal." },
  { id: "weight", type: "single", diff: 2,
    stem: "<p>What does U-Net's weight map w₀ exp(−(d₁ + d₂)²/2σ²) emphasize?</p>",
    options: [
      ["Pixels far from any cell", "Those get small weights."],
      ["Background pixels in narrow gaps between touching cells, so the network learns to separate them", "Correct."],
      ["The centers of cells", "d₁ + d₂ is small near gaps, not centers."],
      ["Rare classes in general", "That is w_c."]
    ], correct: [1],
    explain: "w₀ = 10 and σ ≈ 5 pixels in the paper." },
  { id: "multi", type: "multi", diff: 2,
    stem: "<p>Which are part of nnU-Net's approach? Select all that apply.</p>",
    options: [
      ["Deriving preprocessing, patch size and network depth from dataset properties", "Correct."],
      ["Dice + cross-entropy loss with deep supervision", "Correct."],
      ["A novel transformer architecture", "It uses plain U-Nets."],
      ["Ensembling and selecting configurations (2D, 3D, cascade) by cross-validation", "Correct."],
      ["Training without data augmentation", "It uses extensive augmentation."]
    ], correct: [0, 1, 3],
    explain: "The point is that a well-configured pipeline beats architectural novelty." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This soft Dice loss returns NaN for batches whose masks are empty. Fix it.</p><pre>def dice_loss(prob, target):\n    inter = (prob * target).sum()\n    return 1 - 2 * inter / (prob.sum() + target.sum())</pre>",
    options: [
      ["Use target.mean() instead of sum.", "Still zero for empty masks."],
      ["Add a smoothing term: 1 − (2·inter + ε) / (prob.sum() + target.sum() + ε), e.g. ε = 1; it defines the loss for empty masks (≈ 0 when the model predicts nothing) and stabilizes tiny ones", "Correct."],
      ["Apply a sigmoid to target.", "Targets are labels."],
      ["Clip prob to [0, 1].", "Already in range; doesn't fix 0/0."]
    ], correct: [1],
    explain: "Also consider computing Dice over the whole batch rather than per image when many images are empty." },
  { id: "mem", type: "single", diff: 2,
    stem: "<p>A U-Net runs out of GPU memory at 1024 × 1024. Which change saves the most activation memory?</p>",
    options: [
      ["Remove the deepest level", "The deepest level is tiny."],
      ["Train on 512 × 512 patches (about 4× less), or use mixed precision / gradient checkpointing", "Correct."],
      ["Halve the bottleneck channels", "The bottleneck is small spatially."],
      ["Use a larger batch", "Increases memory."]
    ], correct: [1],
    explain: "The full-resolution top level dominates; nnU-Net picks patch size from the GPU budget." },
  { id: "where", type: "single", diff: 1,
    stem: "<p>Which of these does NOT typically use a U-Net-style architecture?</p>",
    options: [
      ["Diffusion model denoisers (Stable Diffusion's original backbone)", "They do."],
      ["Medical image segmentation (nnU-Net)", "They do."],
      ["Image-to-image translation (pix2pix)", "Its generator is a U-Net."],
      ["ImageNet classification networks such as ResNet-50", "Correct: classifiers have no decoder."]
    ], correct: [3],
    explain: "Skips help whenever input and output are aligned images." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["FCN", "U-Net", "V-Net (Dice loss)", "Lovász-softmax", "nnU-Net (Nature Methods)"],
    start: [2, 4, 1, 3, 0],
    explain: "FCN (arXiv Nov 2014) → U-Net (May 2015) → V-Net (2016) → Lovász-softmax (2018) → nnU-Net (2021)." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "unet", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain U-Net's architecture and why it works well with very little training data. How does it differ from FCN and SegNet?",
    model: `<ul>
<li><b>Architecture:</b> contracting path (2 × 3 × 3 conv + ReLU, 2 × 2 max pool, channels doubling 64 → 1024) and a symmetric expanding path (2 × 2 up-conv, concatenation with the same-level encoder map, 2 × 3 × 3 conv); 1 × 1 output; valid convolutions with cropping; overlap-tile inference with mirrored borders.</li>
<li><b>Little data:</b> fully convolutional with dense per-pixel supervision (each image provides many correlated labels), strong elastic deformation augmentation matching biological variability, skips that make the decoder's job local and easy, weighted loss for borders.</li>
<li><b>vs FCN:</b> FCN sums upsampled class scores from two earlier layers; U-Net passes full feature maps at every level into a learned decoder of comparable capacity.</li>
<li><b>vs SegNet:</b> SegNet passes only max-pooling indices (memory-light, sparse upsampling); U-Net passes features (more memory, usually more accurate detail).</li>
</ul>`,
    must: ["Encoder/decoder with skip concatenation", "Reasons for data efficiency", "Differences from FCN and SegNet"],
    nice: ["Valid convolutions and overlap-tile", "Weight map"],
    senior: ["Memory trade-offs", "Modern variants (same padding, normalization, pretrained encoders)"],
    flags: ["Says U-Net adds skips like ResNet", "Ignores augmentation"],
    follow: ["Why 572 input pixels?", "When would you use SegNet-style unpooling?", "How would you adapt U-Net for 3D CT?"] },
  { id: "dice", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradient of the soft Dice loss with respect to one pixel's prediction, and use it to explain Dice's behavior under class imbalance and on tiny or empty masks.",
    model: `<p>L = 1 − 2I/(P + G), I = Σp_i g_i, P = Σp_i, G = Σg_i. Then ∂I/∂p_i = g_i, ∂P/∂p_i = 1:</p>
<p>∂L/∂p_i = −2[g_i(P + G) − I]/(P + G)².</p>
<ul>
<li><b>Foreground pixel (g = 1):</b> −2(P + G − I)/(P + G)²: pushes p up.</li>
<li><b>Background pixel (g = 0):</b> +2I/(P + G)²: pushes p down, proportionally to current overlap.</li>
<li><b>Imbalance:</b> all terms are set by the foreground (G, I) and predicted foreground (P); correctly predicted background pixels (p ≈ 0) add nothing, so the number of background pixels does not dilute the signal, unlike CE averaged over N pixels.</li>
<li><b>Tiny masks:</b> P + G small → gradients scale as 1/(P + G) and become huge and noisy; a few pixels swing the loss. Empty masks: 0/0 undefined → add ε (e.g. 1) to numerator and denominator, or compute over the batch.</li>
<li><b>Calibration:</b> Dice rewards pushing probabilities to extremes, so outputs are poorly calibrated; combine with CE.</li>
</ul>`,
    must: ["Correct gradient", "Foreground vs background terms", "Imbalance and tiny-mask consequences"],
    nice: ["Smoothing term", "Batch Dice"],
    senior: ["Calibration effect", "Combination with CE"],
    flags: ["Wrong sign", "Claims Dice is convex in logits"],
    follow: ["What does ε = 1 do when the mask is empty?", "Batch vs per-image Dice?", "Why combine with CE?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A U-Net for retinal vessel segmentation reaches high pixel accuracy but misses thin capillaries, and predictions show seams in a grid pattern on full-resolution fundus images. What do you do?",
    model: `<ul>
<li><b>Seams:</b> tiled inference without overlap or with padding artifacts at tile borders; use overlapping tiles with Gaussian or linear blending, mirror padding, and keep train/inference normalization identical (BatchNorm in eval mode).</li>
<li><b>Thin vessels:</b> class imbalance (vessels ~10% of pixels, capillaries far less); switch to Dice + CE or clDice/topology-aware losses, weight thin structures, evaluate per-vessel-width and on connectivity.</li>
<li><b>Resolution:</b> downsampled inputs erase 1–2 px capillaries; train at native resolution on patches; check output stride/upsampling of logits.</li>
<li><b>Labels:</b> capillary annotation consistency; ignore uncertain pixels.</li>
<li><b>Metrics:</b> pixel accuracy is misleading; report Dice/sensitivity and topology metrics.</li>
</ul>`,
    must: ["Overlap tiling with blending", "Imbalance-aware loss", "Resolution check"],
    nice: ["Topology-aware metrics/losses", "BN eval mode"],
    senior: ["Per-width evaluation slices", "Label consistency"],
    flags: ["Only trains longer", "Reports pixel accuracy as success"],
    follow: ["How would you blend tile predictions?", "What is clDice?", "How do you evaluate connectivity?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare cross-entropy, weighted cross-entropy, focal, Dice, Dice + CE and Lovász losses for segmentation. Which would you start with?",
    model: `<ul>
<li><b>CE:</b> stable, calibrated, per-pixel; dominated by frequent classes; poor for tiny foregrounds.</li>
<li><b>Weighted CE:</b> rebalances classes; extreme weights cause over-segmentation and noisy training.</li>
<li><b>Focal:</b> reweights by difficulty; helps with many easy background pixels; adds γ to tune.</li>
<li><b>Dice:</b> region-level, robust to imbalance, aligned with the Dice metric; unstable for tiny/empty masks, poorly calibrated.</li>
<li><b>Dice + CE:</b> robust default (nnU-Net); combines stability and imbalance robustness.</li>
<li><b>Lovász-softmax:</b> directly optimizes an IoU surrogate; best for fine-tuning toward mIoU.</li>
<li><b>Boundary/topology losses:</b> for edges or connectivity (roads, vessels).</li>
</ul>
<p><b>Start:</b> CE for balanced multi-class scenes; Dice + CE for imbalanced or medical tasks; then tune toward the evaluation metric.</p>`,
    must: ["Properties of each", "Imbalance handling", "A justified default"],
    nice: ["Calibration differences", "Task-specific losses"],
    senior: ["Aligning loss with the metric", "Interaction with sampling/augmentation"],
    flags: ["Says Dice is always better", "Ignores calibration"],
    follow: ["How do you handle empty masks with Dice?", "When would Lovász help?", "How do you calibrate a Dice-trained model?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l03",
  setup() {
    Un.init(); Ls.init();
    Course.onTheme(() => { Un.render(); Ls.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
