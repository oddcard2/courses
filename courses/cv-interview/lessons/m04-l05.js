/* Lesson 4.5 · Transfer learning and fine-tuning */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const big = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(0) + " K" : String(n);

/* ================= planner ================= */
const Plan = (function () {
  const STRATS = [
    { name: "Frozen features: kNN or linear probe", col: "--good" },
    { name: "Train the head, then fine-tune the top stages", col: "--accent" },
    { name: "Full fine-tuning with layer-wise LR decay", col: "--hot" },
    { name: "Full fine-tuning; pretraining mostly speeds convergence", col: "--muted" },
    { name: "In-domain pretraining (or from scratch), then fine-tune", col: "--bad" }
  ];
  function strat(D, G, U) {
    if (D < 1.3) return G < 0.65 ? 0 : (U ? 4 : 0);
    if (D < 2.5) return G < 0.6 ? 1 : (U ? 4 : 2);
    if (D < 3.5) return G > 0.75 && U ? 4 : 2;
    return G < 0.5 ? 3 : 4;
  }
  function render() {
    const D = +$("#plD").value, G = +$("#plG").value, U = $("#plU").checked, R = $("#plR").checked;
    const n = Math.round(Math.pow(10, D));
    $("#plDOut").textContent = n.toLocaleString("en-US");
    $("#plGOut").textContent = G < 0.25 ? "small (natural photos)" : G < 0.55 ? "moderate" : G < 0.8 ? "large" : "very large (non-photographic)";
    const svg = $("#svgPlan"); svg.innerHTML = "";
    const x0 = 40, x1 = 320, y0 = 10, y1 = 220, cols = 56, rows = 40;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const d = 4 * (i + 0.5) / cols, g = 1 - (j + 0.5) / rows, s = strat(d, g, U);
      svgEl("rect", { x: x0 + i * (x1 - x0) / cols, y: y0 + j * (y1 - y0) / rows, width: (x1 - x0) / cols + 0.5, height: (y1 - y0) / rows + 0.5, fill: css(STRATS[s].col), "fill-opacity": 0.28, "shape-rendering": "crispEdges" }, svg);
    }
    [0, 1, 2, 3, 4].forEach(k => { const t = svgEl("text", { x: x0 + k / 4 * (x1 - x0), y: y1 + 14, "text-anchor": "middle" }, svg); t.textContent = ["1", "10", "100", "1K", "10K"][k]; });
    const xl = svgEl("text", { x: x1, y: y1 + 30, "text-anchor": "end" }, svg); xl.textContent = "labeled images per class";
    const yl = svgEl("text", { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, svg); yl.textContent = "domain gap →";
    const mx = x0 + D / 4 * (x1 - x0), my = y0 + (1 - G) * (y1 - y0);
    svgEl("circle", { cx: mx, cy: my, r: 7, fill: css("--ink") }, svg);
    svgEl("circle", { cx: mx, cy: my, r: 3, fill: css("--surface") }, svg);
    const s = strat(D, G, U);
    const lr = s === 0 ? "train only the probe (logistic regression on cached features), tune its L2 strength" : s === 1 ? "head at ~10× the backbone rate; backbone 1e-4 to 1e-5 (AdamW) or 1e-3 (SGD); unfreeze the last stage after the head converges" : s === 2 ? "AdamW 1e-4 to 5e-5 with layer-wise decay 0.65–0.8, short warmup, cosine; early stopping on validation" : s === 3 ? "standard fine-tuning rates; training from scratch would match with a longer schedule, so pretraining mainly saves compute" : "self-supervised pretraining (DINO/MAE-style) on the unlabeled in-domain images, or from scratch with a long schedule if labels are plentiful; then fine-tune";
    const freeze = s === 0 ? "everything frozen" : s === 1 ? "freeze stem and early stages" : "nothing frozen; lower rates for early layers";
    const bn = n < 50 ? "freeze BatchNorm statistics (batches are small and data is scarce)" : G > 0.5 ? "let BatchNorm statistics adapt (the domain differs); recalibrate before evaluation" : "BN statistics can adapt if batches are ≥ 16; otherwise freeze";
    const aug = n < 100 ? "strong but label-preserving augmentation; few epochs" : "standard augmentation; RandAugment/Mixup for long fine-tuning runs";
    $("#plRec").innerHTML = `<div class="pl-title"><span class="pl-dot" style="background:var(${STRATS[s].col})"></span>${STRATS[s].name}</div>
      <ul class="pl-list">
        <li><b>Freezing:</b> ${freeze}.</li>
        <li><b>Learning rates:</b> ${lr}.</li>
        <li><b>BatchNorm:</b> ${bn}.</li>
        <li><b>Augmentation:</b> ${aug}.</li>
        ${R ? "<li><b>Robustness:</b> linear-probe first, then fine-tune (LP-FT); consider averaging pretrained and fine-tuned weights (WiSE-FT).</li>" : ""}
        ${U && s !== 4 ? "<li><b>Unlabeled data:</b> try semi-supervised learning (pseudo-labels) or in-domain self-supervised pretraining if the gap grows.</li>" : ""}
        <li><b>Baseline:</b> always compare with a linear probe of the same backbone.</li>
      </ul>`;
  }
  function init() { ["plD", "plG"].forEach(id => $("#" + id).addEventListener("input", render)); ["plU", "plR"].forEach(id => $("#" + id).addEventListener("change", render)); render(); }
  return { init, render };
})();

/* ================= layer-wise LR ================= */
const Lld = (function () {
  const NETS = [
    { layers: [["stem", 9536], ["stage 1", 215808], ["stage 2", 1219584], ["stage 3", 7098368], ["stage 4", 14964736], ["head", 2049000]] },
    { layers: [["patch embed", 742656]].concat(Array.from({ length: 12 }, (_, i) => [`block ${i + 1}`, 7087872])).concat([["head", 769000]]) }
  ];
  let net = 0;
  function render() {
    const L = NETS[net].layers, nL = L.length;
    const fs = $("#llF"); fs.max = nL - 1; if (+fs.value > nL - 1) fs.value = nL - 1;
    const base = Math.pow(10, +$("#llLr").value), d = +$("#llD").value, F = +fs.value;
    $("#llLrOut").textContent = base.toExponential(0); $("#llDOut").textContent = d.toFixed(2); $("#llFOut").textContent = F;
    const svg = $("#svgLld"); svg.innerHTML = "";
    const x0 = 56, x1 = 664, y0 = 14, y1 = 190, lo = -9, hi = -1;
    const bw = (x1 - x0) / nL, Y = v => y1 - (Math.max(lo, Math.min(hi, Math.log10(v))) - lo) / (hi - lo) * (y1 - y0);
    for (let e = lo; e <= hi; e += 2) { svgEl("line", { x1: x0, y1: Y(10 ** e), x2: x1, y2: Y(10 ** e), stroke: css("--line"), "stroke-width": 0.5 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(10 ** e) + 4, "text-anchor": "end" }, svg); t.textContent = `1e${e}`; }
    let trainable = 0, total = 0;
    L.forEach(([name, p], i) => {
      const frozen = i < F && i < nL - 1, lr = frozen ? 0 : base * Math.pow(d, nL - 1 - i);
      total += p; if (!frozen) trainable += p;
      const x = x0 + i * bw + bw * 0.15, w = bw * 0.7;
      if (frozen) { svgEl("rect", { x, y: y1 - 14, width: w, height: 14, rx: 2, fill: css("--sunk"), stroke: css("--line") }, svg); }
      else svgEl("rect", { x, y: Y(lr), width: w, height: y1 - Y(lr), rx: 2, fill: i === nL - 1 ? css("--hot") : css("--accent"), "fill-opacity": 0.85 }, svg);
      const t = svgEl("text", { x: x + w / 2, y: y1 + 14, "text-anchor": "middle", transform: nL > 8 ? `rotate(-35 ${x + w / 2} ${y1 + 14})` : "" }, svg); t.textContent = nL > 8 ? name.replace("block ", "b") : name;
      if (!frozen && nL <= 8) { const v = svgEl("text", { x: x + w / 2, y: Y(lr) - 4, "text-anchor": "middle" }, svg); v.textContent = lr.toExponential(1); }
    });
    const first = L.findIndex((_, i) => !(i < F && i < nL - 1));
    const ratio = Math.pow(d, nL - 1 - first);
    $("#llInfo").innerHTML = `trainable parameters <b>${big(trainable)}</b> of ${big(total)} (${(100 * trainable / total).toFixed(0)}%) · lowest trained layer (${L[first][0]}) learns at <b>${ratio.toExponential(1)}</b> × the head's rate` + (F > 0 ? ` · frozen layers need no gradients or optimizer state` : "");
  }
  function init() {
    segInit("llB", net, v => { net = v; render(); });
    ["llLr", "llD", "llF"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["General → specific", "Early layers (edges, textures) transfer almost anywhere; late layers are task-specific. Fine-tune more layers as the domain gap grows."],
  ["Yosinski et al. 2014", "Split ImageNet into halves A/B. Frozen transplanted middle layers hurt (co-adaptation); fine-tuned transfer (AnB⁺) beat training on B alone."],
  ["Kornblith et al. 2019", "16 networks, 12 datasets: ImageNet accuracy vs transfer r = 0.99 (fixed features), 0.96 (fine-tuning). Some regularizers hurt fixed-feature transfer."],
  ["He et al. 2019", "With full COCO and long schedules, from-scratch detectors match pretrained ones; pretraining speeds convergence and matters with small data."],
  ["Linear probe", "Logistic regression on frozen features: convex, fast, cacheable. Standard representation benchmark and baseline."],
  ["Fine-tuning learning rates", "10–100× lower than from scratch; head faster than backbone; short warmup; few epochs."],
  ["Layer-wise LR decay", "η_ℓ = η·d^(L−ℓ), d ≈ 0.65–0.75 for ViTs. Early layers change least."],
  ["BatchNorm in fine-tuning", "Small batches: freeze stats (and γ, β). Different domain + enough batch: let stats adapt, recalibrate."],
  ["Input mismatch", "Grayscale: replicate channels or sum RGB filters. Extra bands: init from mean RGB filter, rescaled."],
  ["L2-SP", "Penalize ‖w − w⁰‖² instead of ‖w‖²: a prior centered on the pretrained weights."],
  ["LP-FT", "Random heads distort features during full fine-tuning; linear-probe first, then fine-tune, for better OOD robustness."],
  ["When pretraining helps less", "Large in-domain data, distant domains (some medical tasks), fine-grained tasks with long schedules. Compare with baselines."]
];

/* ================= questions ================= */
const QS = [
  { id: "gen", type: "single", diff: 1,
    stem: "<p>Which layers of an ImageNet CNN transfer best to a new natural-image task without changes?</p>",
    options: [
      ["The last layers, because they are most semantic", "They are the most specific to ImageNet's classes."],
      ["The early layers, which detect edges, colors and textures", "Correct."],
      ["Only the classifier", "The classifier is replaced."],
      ["All layers transfer equally", "Specificity increases with depth."]
    ], correct: [1],
    explain: "Features go from general to specific with depth (Yosinski et al., 2014)." },
  { id: "bnb", type: "single", diff: 3,
    stem: "<p>In Yosinski et al.'s BnB experiment, the first n layers of a network trained on B were copied, frozen, and the rest retrained on B. Performance dropped for n in the middle (3–5). Why?</p>",
    options: [
      ["The middle layers are task-specific.", "B is the same task; specificity cannot explain it."],
      ["Neighboring layers had co-adapted; retraining the upper layers from scratch could not recover the interactions with frozen middle layers.", "Correct: 'fragile co-adaptation'."],
      ["The learning rate was too high.", "Not the explanation in the paper."],
      ["Middle layers contain no information.", "No."]
    ], correct: [1],
    explain: "With fine-tuning (BnB⁺) the drop disappeared." },
  { id: "boost", type: "single", diff: 2,
    stem: "<p>What did the AnB⁺ condition (transfer from A, then fine-tune all layers on B) show?</p>",
    options: [
      ["It performed worse than training on B from scratch.", "The opposite."],
      ["It generalized better than a network trained on B alone, and the boost persisted after extensive fine-tuning.", "Correct."],
      ["It matched exactly.", "It was better."],
      ["It only worked for the first layer.", "Transfer of many layers helped."]
    ], correct: [1],
    explain: "Pretraining acts as a strong prior even when the target dataset is sizable." },
  { id: "kor", type: "numeric", diff: 1,
    stem: "<p>Kornblith et al. reported a correlation between ImageNet accuracy and transfer accuracy across 16 networks. What was the correlation coefficient for fine-tuning? Two decimals.</p>",
    answer: 0.96, tol: 0.005, unit: "",
    mistakes: { 0.99: "That is the value for fixed features (logistic regression on frozen features)." },
    explain: "r = 0.99 with fixed features, 0.96 with fine-tuning." },
  { id: "small", type: "single", diff: 1,
    stem: "<p>You have 15 labeled images per class of a task similar to ImageNet. What is the best first approach?</p>",
    options: [
      ["Train a ResNet-50 from scratch", "Hopeless with this little data."],
      ["A linear probe (or kNN) on frozen features from a strong pretrained backbone", "Correct: robust, fast, hard to overfit."],
      ["Full fine-tuning with learning rate 0.1", "Destroys pretrained features and overfits."],
      ["Fine-tune only the first layer", "The wrong layers to adapt."]
    ], correct: [1],
    explain: "Then try fine-tuning the top layers and compare." },
  { id: "lr", type: "single", diff: 2,
    stem: "<p>Why should fine-tuning use a much lower learning rate than training from scratch, and why should the new head use a higher one?</p>",
    options: [
      ["Because pretrained weights are frozen anyway", "They are being updated."],
      ["Pretrained weights are already good and large steps (driven by the random head's large early errors) would destroy them; the head starts random and needs to learn quickly.", "Correct."],
      ["Lower learning rates always generalize better.", "Not in general."],
      ["To save memory", "Learning rate does not affect memory."]
    ], correct: [1],
    explain: "Alternatively, train the head alone first (linear probe), then unfreeze." },
  { id: "llrd", type: "numeric", diff: 2,
    stem: "<p>A ViT with 12 blocks plus patch embedding is fine-tuned with layer-wise decay d = 0.75 (the head gets the base rate; the patch embedding is 13 layers below it). What fraction of the base rate does the patch embedding get? Three decimals.</p>",
    answer: 0.024, tol: 0.001, unit: "",
    mistakes: { 0.032: "That is 0.75¹², one layer too few: the patch embedding is 13 layers below the head.", 0.75: "The decay compounds per layer: 0.75¹³." },
    explain: "0.75¹³ ≈ 0.024, about 1/42 of the head's rate." },
  { id: "bn", type: "single", diff: 2,
    stem: "<p>Fine-tuning a pretrained ResNet on 300 medical images with batch size 4. What should you usually do with BatchNorm?</p>",
    options: [
      ["Leave it in training mode so it adapts", "Statistics from batches of 4 are too noisy."],
      ["Freeze BN statistics (eval mode) and usually γ, β, keeping pretrained values", "Correct; or replace with GroupNorm if training longer."],
      ["Remove BN layers", "Breaks the pretrained network."],
      ["Increase BN momentum to 0.9", "Noisier statistics."]
    ], correct: [1],
    explain: "With larger batches and a big domain shift, letting statistics adapt (and recalibrating) can be better." },
  { id: "gray", type: "single", diff: 2,
    stem: "<p>How can you use an RGB-pretrained backbone for single-channel X-ray images?</p>",
    options: [
      ["It is impossible; retrain from scratch.", "Simple adaptations work well."],
      ["Replicate the gray channel three times, or sum the first convolution's weights over the RGB channels to make a 1-channel filter.", "Correct. Both preserve the pretrained response to gray inputs."],
      ["Use only the red channel's weights", "Throws away two thirds of the filter."],
      ["Randomly initialize the first convolution and freeze it", "Loses the pretrained first layer."]
    ], correct: [1],
    explain: "Also normalize inputs consistently with the pretraining statistics." },
  { id: "l2sp", type: "single", diff: 3,
    stem: "<p>What does L2-SP regularization change compared with ordinary weight decay during fine-tuning?</p>",
    options: [
      ["It uses an L1 penalty instead.", "No."],
      ["It penalizes the distance from the pretrained weights rather than from zero, keeping the solution near the pretrained one.", "Correct."],
      ["It freezes all layers.", "It regularizes, not freezes."],
      ["It increases the learning rate for early layers.", "No."]
    ], correct: [1],
    explain: "A Gaussian prior centered on w⁰ instead of 0." },
  { id: "rethink", type: "single", diff: 2,
    stem: "<p>What was the main conclusion of He, Girshick and Dollár's 'Rethinking ImageNet Pre-training'?</p>",
    options: [
      ["Pretraining is always necessary for detection.", "They showed it is not, with enough data and time."],
      ["With full COCO, appropriate normalization and longer schedules, from-scratch detectors match pretrained ones; pretraining mainly speeds convergence and helps with little data.", "Correct."],
      ["Pretraining hurts detection accuracy.", "It did not hurt."],
      ["ImageNet features are useless for COCO.", "No."]
    ], correct: [1],
    explain: "With 10% of COCO, training from scratch overfit while pretrained models did well." },
  { id: "lpft", type: "single", diff: 3,
    stem: "<p>Why can full fine-tuning hurt out-of-distribution accuracy compared with a linear probe, according to Kumar et al. (2022)?</p>",
    options: [
      ["Fine-tuning always overfits.", "In-distribution accuracy is usually higher."],
      ["Gradients from a randomly initialized head change features for in-distribution inputs but not for unseen directions, so OOD inputs keep old features that no longer match the new head.", "Correct. Linear-probe first (LP-FT) reduces the distortion."],
      ["Fine-tuning removes BatchNorm.", "No."],
      ["Linear probes use more data.", "Same data."]
    ], correct: [1],
    explain: "LP-FT: fit the head with frozen features, then fine-tune everything." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>The intent is to train only the new classifier first. The training loss does not move at all. Why?</p><pre>model = torchvision.models.resnet50(weights=\"IMAGENET1K_V2\")\nmodel.fc = nn.Linear(2048, num_classes)\nfor p in model.parameters():\n    p.requires_grad = False\nmodel.fc.requires_grad = True\nopt = torch.optim.AdamW(model.parameters(), lr=1e-3)</pre>",
    options: [
      ["AdamW cannot handle frozen parameters.", "It simply skips parameters without gradients."],
      ["model.fc.requires_grad = True only sets a Python attribute on the module; fc's weight and bias still have requires_grad=False, so no parameter is trained. Use model.fc.requires_grad_(True) (or loop over model.fc.parameters()).", "Correct."],
      ["weights='IMAGENET1K_V2' does not exist.", "It is a valid torchvision weight name."],
      ["The learning rate is too low.", "Nothing would train at any learning rate."]
    ], correct: [1],
    explain: "Also build the optimizer from trainable parameters only, and keep frozen BN layers in eval mode." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["DeCAF: off-the-shelf CNN features", "Yosinski et al.: how transferable are features?", "ULMFiT: discriminative learning rates", "Rethinking ImageNet Pre-training", "LP-FT: fine-tuning distorts features"],
    start: [2, 4, 0, 3, 1],
    explain: "2013 → 2014 → 2018 → 2019 → 2022." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "plan", code: "S", label: "System design", diff: 2,
    prompt: "You have 2,000 labeled dermoscopy images across 7 classes (heavily imbalanced) and 50,000 unlabeled ones. Plan the model development, from backbone choice to fine-tuning details.",
    model: `<p><b>1. Baselines first (hours):</b> linear probes of 2–3 candidate backbones (ImageNet-supervised ConvNeXt/ResNet, DINOv2, a medical foundation model if licensed), with patient-level splits and class-balanced metrics (balanced accuracy, per-class recall, AUROC). Pick the best backbone by probe performance.</p>
<p><b>2. Fine-tuning:</b> train the head first (or LP-FT), then full fine-tuning with AdamW, base LR ~1e-4 for the head and layer-wise decay (d ≈ 0.7) for the backbone, short warmup, cosine, 20–50 epochs, early stopping on balanced validation metric. BN: batch ≥ 32 lets statistics adapt (dermoscopy differs from ImageNet); otherwise freeze. Input resolution: higher (384–512) helps for small lesion details.</p>
<p><b>3. Augmentation:</b> flips and 90° rotations (no canonical orientation for skin lesions), random resized crops with conservative scale (keep the lesion), color jitter within realistic device variation (color matters diagnostically, so keep it mild), hair/ruler artifacts cautiously.</p>
<p><b>4. Imbalance:</b> class-balanced sampling or loss weights, possibly focal loss; tune decision thresholds per class on validation (lesson 4.6).</p>
<p><b>5. Unlabeled data:</b> self-supervised continued pretraining on the 50K images (DINO/MAE) starting from the chosen backbone, then fine-tune; or semi-supervised pseudo-labeling with confidence thresholds. Compare with the plain fine-tune.</p>
<p><b>6. Evaluation:</b> patient-level k-fold, calibration (temperature scaling), subgroup analysis (skin tone, device), external test set from another clinic if possible.</p>`,
    must: ["Linear-probe baselines to choose backbone", "Fine-tuning details (LR, head first/LLRD, BN handling)", "Uses unlabeled data (SSL or pseudo-labels)"],
    nice: ["Domain-appropriate augmentation", "Imbalance handling and per-class metrics"],
    senior: ["Patient-level splits, external validation, subgroup analysis", "Calibration"],
    flags: ["Trains from scratch", "Image-level random split with multiple images per patient"],
    follow: ["How would you decide between SSL pretraining and pseudo-labeling?", "What if the external clinic's images look different?", "How would you choose the input resolution?"] },
  { id: "lpvsft", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare linear probing, partial fine-tuning, full fine-tuning and parameter-efficient tuning. What does each cost and when would you choose it?",
    model: `<ul>
<li><b>Linear probe:</b> logistic regression on frozen features. Convex, seconds to train on cached features, no risk of destroying features, one backbone serves many tasks. Limited when the domain differs or the task needs features the backbone lacks. Choose for tiny data, many tasks, quick baselines, representation evaluation.</li>
<li><b>Partial fine-tuning</b> (head + top stages): adapts task-specific layers; less memory (no gradients for frozen layers), less overfitting than full fine-tuning on small data. Choose for hundreds to a few thousand labeled images with moderate domain gap.</li>
<li><b>Full fine-tuning:</b> best accuracy with enough data; needs careful LR (low base rate, LLRD, warmup), BN handling, more memory and compute; can distort features and reduce OOD robustness (use LP-FT/WiSE-FT). Choose for thousands+ images, or large domain gaps.</li>
<li><b>Parameter-efficient (LoRA, adapters, prompt tuning, norm-only tuning):</b> trains <1–5% of parameters; small per-task storage; memory savings for huge models; accuracy close to full fine-tuning for many tasks. Choose for foundation-model backbones, many tasks/customers, or limited GPU memory.</li>
</ul>
<p><b>Rule:</b> start with a linear probe as a baseline, move rightward only if the gain justifies the cost, and validate robustness and calibration, not only in-distribution accuracy.</p>`,
    must: ["Correct description of each", "Costs (compute/memory/storage/risk)", "When to choose each"],
    nice: ["OOD robustness and LP-FT", "Many-task serving argument"],
    senior: ["Explicit decision process with baselines", "Parameter-efficient methods for foundation models"],
    flags: ["Says full fine-tuning is always best", "Ignores BN/learning-rate concerns"],
    follow: ["How does LoRA work?", "Why can partial fine-tuning beat full fine-tuning on small data?", "How would you serve 100 tasks on one GPU?"] },
  { id: "collapse", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Fine-tuning a pretrained model on your 5,000-image dataset gives worse accuracy than a linear probe on the same backbone. What could be wrong?",
    model: `<p>Fine-tuning should at least match the probe; worse results point to an optimization or setup problem.</p>
<ul>
<li><b>Learning rate too high:</b> destroys pretrained features early (loss spikes in the first epochs, early-layer weights change a lot). Fix: 10–100× lower backbone LR, head first or higher head LR, warmup, layer-wise decay.</li>
<li><b>Preprocessing mismatch:</b> wrong normalization mean/std, color order (BGR vs RGB), resolution very different from pretraining, different resize/crop than the probe pipeline used.</li>
<li><b>BatchNorm issues:</b> small batches updating running statistics; evaluation in train mode; model.train() re-enabling frozen BN; dropout before BN.</li>
<li><b>Overfitting:</b> too many epochs, no augmentation, no weight decay; validation curve turns up early. Fix: early stopping, augmentation, fewer trainable layers, LLRD.</li>
<li><b>Bugs in freezing/optimizer setup:</b> optimizer built before unfreezing; parameters missing from the optimizer; weight decay applied to BN/bias; head initialized badly (e.g. large weights).</li>
<li><b>Label/data issues</b> that the probe tolerates better (noisy labels memorized by a fully trainable model).</li>
</ul>
<p><b>Diagnose:</b> start from LP-FT (initialize the head from the probe), check that the first fine-tuning steps don't increase validation loss, track per-layer weight change norms, compare preprocessing pipelines exactly.</p>`,
    must: ["Learning rate / head initialization issue", "Preprocessing or BN mismatch", "Overfitting check with curves"],
    nice: ["LP-FT as a fix", "Optimizer/freezing bugs"],
    senior: ["Per-layer weight-change diagnostic", "Label noise memorization"],
    flags: ["Concludes fine-tuning just doesn't work", "Only adds dropout"],
    follow: ["How do you pick the backbone learning rate quickly?", "What does it mean if early layers change most?", "How would you detect a normalization mismatch?"] },
  { id: "why", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why does transfer learning from ImageNet work for tasks like medical imaging or product recognition, and what are its limits?",
    model: `<p><b>Why it works:</b></p>
<ul>
<li><b>Feature hierarchy:</b> early layers learn generic detectors (edges, color blobs, textures) that are useful for almost any image; middle layers learn patterns and parts; only late layers are ImageNet-specific (Yosinski et al., Zeiler & Fergus).</li>
<li><b>Better initialization:</b> pretrained weights start in a well-conditioned region with good feature scales; optimization converges faster and to solutions that generalize better on small data (transfer + fine-tuning beat training on B alone in Yosinski's experiments).</li>
<li><b>Regularization:</b> the pretrained solution acts like a prior; staying near it (low LR, early stopping, L2-SP) prevents overfitting with few labels.</li>
</ul>
<p><b>Limits:</b></p>
<ul>
<li><b>Domain gap:</b> grayscale X-rays, microscopy, SAR or multispectral data differ in statistics and semantics; benefits shrink (Transfusion study: little accuracy gain with large medical datasets, mainly faster convergence).</li>
<li><b>Large target data:</b> with enough in-domain data and training time, from scratch can match (He et al.).</li>
<li><b>Fine-grained cues</b> not captured by ImageNet features; resolution differences.</li>
<li><b>Biases and licensing</b> of the pretraining data; contamination of benchmarks.</li>
</ul>
<p><b>Better options when limits bite:</b> in-domain self-supervised pretraining, domain-specific foundation models, higher-resolution fine-tuning.</p>`,
    must: ["General-to-specific feature hierarchy", "Initialization/regularization benefit", "At least two limits"],
    nice: ["Yosinski/He/Raghu evidence", "In-domain SSL as alternative"],
    senior: ["Distinguishes convergence speed from final accuracy", "Contamination/licensing awareness"],
    flags: ["Claims ImageNet classes must overlap with the target", "Says pretraining always improves final accuracy"],
    follow: ["How would you measure the domain gap?", "When would you train from scratch?", "How does CLIP pretraining change the picture?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l05",
  setup() {
    Plan.init(); Lld.init();
    Course.onTheme(() => { Plan.render(); Lld.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
