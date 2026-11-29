      ["It would double the number of parameters.", "One bias per channel is negligible; the reason is redundancy, not size."]
    ], correct: [1],
    explain: "conv(x) + b − mean(conv(x) + b) = conv(x) − mean(conv(x)). The bias would receive zero gradient." },
  { id: "runm", type: "numeric", diff: 2,
    stem: "<p>A PyTorch BatchNorm layer (momentum = 0.1) has running mean 2.0. The next training batch has mean 4.0. What is the new running mean?</p>",
    answer: 2.2, tol: 0.001, unit: "",
    mistakes: { 3.8: "That gives the new batch weight 0.9. PyTorch's momentum is the weight of the new batch: 0.9 · 2 + 0.1 · 4.", 3: "That is a plain average of the two.", 2.02: "That is Keras with momentum 0.99, where momentum is the weight of the old value." },
    explain: "0.9 · 2.0 + 0.1 · 4.0 = 2.2. In Keras (momentum 0.99 by default) the same update gives 0.99 · 2 + 0.01 · 4 = 2.02." },
  { id: "fold", type: "numeric", diff: 2,
    stem: "<p>A conv output channel (weight w, bias 0) is followed by BN with γ = 2, β = 1, running mean 3 and running variance 4 (ε ≈ 0). After folding BN into the convolution, what is the fused bias?</p>",
    answer: -2, tol: 0.001, unit: "",
    mistakes: { 4: "Check the sign: b' = γ(b − μ)/s + β = 2 · (0 − 3)/2 + 1.", "-0.5": "That divides by the variance 4. Use the standard deviation s = √4 = 2.", "-3": "Add β = 1 at the end: −3 + 1 = −2." },
    explain: "b' = γ(b − μ)/s + β = 2 · (−3)/2 + 1 = −2, and w' = γw/s = w. Check: input value 5 gives BN output 2 · (5 − 3)/2 + 1 = 3 and fused output 5 − 2 = 3." },
  { id: "noisy", type: "single", diff: 3,
    stem: "<p>What did Santurkar et al.'s \"noisy BN\" experiment show?</p>",
    options: [
      ["Adding noise after BN makes training diverge, confirming the covariate-shift explanation.", "The opposite: training was barely affected."],
      ["Networks with random, time-varying shifts and scales injected after every BN layer still trained almost as well as with standard BN, so reducing covariate shift is unlikely to be why BN works.", "Correct. The noise made the layer input distributions even less stable than in the network without BN, yet the benefit stayed."],
      ["BN only works with noise-free data.", "Unrelated: the noise was injected into activations, not data."],
      ["BN reduces covariate shift by a factor of 14.", "The 14× is the reduction in training steps reported by the original paper."]
    ], correct: [1],
    explain: "VGG on CIFAR-10. If stabilizing the distributions were the mechanism, destabilizing them should have removed the benefit. The authors argued instead that BN makes the loss landscape smoother." },
  { id: "scale", type: "single", diff: 3,
    stem: "<p>Weights w feed a BatchNorm layer. What happens to the gradient ∂L/∂w if w is multiplied by 2?</p>",
    options: [
      ["It doubles.", "The opposite. A larger w gives the same output, so each unit of change in w matters less."],
      ["It halves, because the loss does not depend on the scale of w.", "Correct: differentiating L(aw) = L(w) gives a·∇L(aw) = ∇L(w)."],
      ["It is unchanged.", "The loss is unchanged, but the gradient scales inversely with ‖w‖."],
      ["It becomes zero.", "Only its component along w is zero, at any scale."]
    ], correct: [1],
    explain: "Hence an effective learning rate of about η/‖w‖², steps that make ‖w‖ grow, and weight decay that raises the effective learning rate." },
  { id: "small", type: "single", diff: 2,
    stem: "<p>A 3D segmentation model trains with 2 volumes per GPU on 4 GPUs and uses per-GPU BatchNorm. Eval-mode accuracy is poor. Which change is most likely to fix it?</p>",
    options: [
      ["Increase BN's momentum to 0.9 (PyTorch convention)", "The running averages would then follow single noisy batches even more closely; training-mode statistics stay as noisy as before."],
      ["Replace BN with GroupNorm or instance normalization (or use SyncBN)", "Correct. GN/IN statistics come from one example, so they are identical in training and evaluation; SyncBN at least raises the BN batch to 8 volumes."],
      ["Add dropout before every BN layer", "That adds a train/test variance shift on top of the existing problem."],
      ["Evaluate in training mode", "Predictions would then depend on which volumes share the batch, and a single test volume would be normalized with its own statistics."]
    ], correct: [1],
    explain: "Per-GPU BN normalizes over 2 correlated volumes. nnU-Net uses instance normalization for exactly this setting." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A detector is fine-tuned with 2 images per GPU. The intent is to freeze the backbone's BatchNorm layers, but eval accuracy collapses. Why?</p><pre>for m in backbone.modules():\n    if isinstance(m, nn.BatchNorm2d):\n        m.eval()\n        m.weight.requires_grad_(False)\n        m.bias.requires_grad_(False)\n\nmodel.train()\nfor images, targets in loader:\n    ...</pre>",
    options: [
      ["requires_grad_(False) does not work on BN parameters.", "It works; γ and β are frozen."],
      ["model.train() switches every submodule, including these BN layers, back to training mode, so they normalize with 2-image statistics and overwrite the running averages.", "Correct. Re-apply m.eval() to the BN layers after every model.train() (or override train()), or replace them with a frozen module."],
      ["BN layers must be removed for fine-tuning.", "Frozen BN is a standard choice; removing BN would change the function the pretrained weights compute."],
      ["The loader should use drop_last=True.", "Not the cause; that only avoids a final batch of a different size."]
    ], correct: [1],
    explain: "requires_grad freezes γ and β but not the statistics, which are updated in every training-mode forward pass. Detection codebases use FrozenBatchNorm2d, which has no training mode at all." },
  { id: "effects", type: "multi", diff: 2,
    stem: "<p>Which statements about BatchNorm are true? Select all that apply.</p>",
    options: [
      ["It allows much higher learning rates.", "True. BN-Inception trained with 5× and 30× the original learning rate; scale invariance and a smoother loss are the usual explanations."],
      ["In training mode, an example's output depends on the other examples in its batch.", "True. The batch mean and variance include the batch-mates."],
      ["It regularizes through the noise of batch statistics.", "True. Each example is normalized with slightly different statistics at every step, which is why BN-Inception could drop dropout."],
      ["It makes the output of a layer independent of the batch size during training.", "False: the statistics get noisier, and the variance more biased, as the batch shrinks."],
      ["At inference it can be folded into the preceding convolution at no cost.", "True. With fixed statistics it is a per-channel affine map."]
    ], correct: [0, 1, 2, 4],
    explain: "The batch dependence is both a regularizer and the source of most BN problems." },
  { id: "sem", type: "numeric", diff: 2,
    stem: "<p>A channel's activations are i.i.d. with standard deviation 2. What is the standard deviation of the batch mean for a batch of 4 values?</p>",
    answer: 1, tol: 0.001, unit: "",
    mistakes: { 0.5: "σ/√m = 2/√4 = 1, not 2/4.", 2: "The batch mean is less noisy than single values: divide by √m." },
    explain: "σ/√m = 2/2 = 1: the normalization itself is noisy at this batch size. For a conv layer the values of one image are correlated, so the effective m is closer to the number of images than to N·H·W." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Batch Normalization", "Layer Normalization", "Group Normalization", "Fixup initialization", "NFNets: normalizer-free ResNets"],
    start: [3, 0, 4, 2, 1],
    explain: "2015 → 2016 → 2018 → 2019 → 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "backward", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the backward pass of BatchNorm for one feature over a batch of m values. Interpret the result.",
    model: `<p>Forward: \\(\\mu = \\tfrac1m\\sum x_j\\), \\(\\sigma^2 = \\tfrac1m\\sum (x_j-\\mu)^2\\), \\(s = \\sqrt{\\sigma^2+\\varepsilon}\\), \\(\\hat x_i = (x_i - \\mu)/s\\), \\(y_i = \\gamma\\hat x_i + \\beta\\). Upstream \\(g_i = \\partial L/\\partial y_i\\).</p>
<p><b>Parameters:</b> \\(\\partial L/\\partial\\gamma = \\sum g_i\\hat x_i\\), \\(\\partial L/\\partial\\beta = \\sum g_i\\), because every \\(y_i\\) uses the same γ and β.</p>
<p><b>Inputs.</b> Let \\(\\hat g_i = \\gamma g_i\\). Each \\(x_i\\) reaches the loss three ways: directly through \\(\\hat x_i\\), and through \\(\\mu\\) and \\(\\sigma^2\\), which every \\(\\hat x_j\\) uses. So</p>
\\[ \\frac{\\partial L}{\\partial \\sigma^2} = -\\frac{1}{2s^3}\\textstyle\\sum_j \\hat g_j (x_j - \\mu), \\]
\\[ \\frac{\\partial L}{\\partial \\mu} = -\\frac1s\\textstyle\\sum_j \\hat g_j \\]
<p>(the path from \\(\\mu\\) through \\(\\sigma^2\\) vanishes because \\(\\sum_j (x_j-\\mu) = 0\\)), and</p>
\\[ \\frac{\\partial L}{\\partial x_i} = \\frac{\\hat g_i}{s} + \\frac{\\partial L}{\\partial\\sigma^2}\\frac{2(x_i-\\mu)}{m} + \\frac{\\partial L}{\\partial\\mu}\\frac1m. \\]
<p>Substituting \\(x_j - \\mu = s\\hat x_j\\):</p>
\\[ \\frac{\\partial L}{\\partial x_i} = \\frac{1}{ms}\\Big(m\\hat g_i - \\textstyle\\sum_j \\hat g_j \\]
\\[ - \\hat x_i\\textstyle\\sum_j \\hat g_j\\hat x_j\\Big). \\]
<p><b>Interpretation:</b> remove from \\(\\hat g\\) its mean and its projection onto \\(\\hat x\\), then scale by \\(1/s\\). The forward pass ignores a common shift of all \\(x\\) (the mean is removed) and a common scaling (the variance is normalized), so the gradient has no component in those two directions: \\(\\sum_i \\partial L/\\partial x_i = 0\\) and \\(\\sum_i (\\partial L/\\partial x_i)\\hat x_i = 0\\). The factor \\(1/s\\) is the scale invariance: twice larger pre-BN activations get half the gradient. Santurkar et al.'s Theorem 4.1 is this formula read as a bound on the gradient norm: \\(\\gamma^2/\\sigma^2\\) times the squared norm with the two components removed.</p>
<p><b>Check:</b> verify against finite differences on a batch of 4 random values; a common bug is treating μ and σ as constants, which gives \\(\\hat g_i / s\\) only.</p>`,
    must: ["Correct γ, β gradients", "Accounts for the dependence of μ and σ² on every x_i", "Final formula (or an equivalent form)"],
    nice: ["Shows that the μ-path through σ² vanishes", "Projection interpretation: Σ ∂L/∂x_i = 0 and orthogonality to x̂"],
    senior: ["Connects the 1/s factor to scale invariance and the effective learning rate", "Mentions a numerical gradient check", "For conv BN, sums run over N·H·W"],
    flags: ["Treats μ and σ as constants", "Forgets γ"],
    follow: ["How does this change for conv BN?", "Why does SyncBN need an extra all-reduce in the backward pass?", "What is the backward pass in eval mode?"] },
  { id: "evalgap", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After fine-tuning a pretrained ResNet on a new medical dataset (batch size 4), training-mode accuracy on the validation set is 88% but eval-mode accuracy is 52%. Diagnose and fix.",
    model: `<p>A gap this large between modes on the <i>same</i> data points to BatchNorm: it is the main layer whose computation differs between modes (dropout is the other, and it rarely costs 36 points).</p>
<p><b>Why the two modes disagree:</b> in training mode every layer normalizes with the current batch's statistics, which always fit the batch exactly. In eval mode it uses the running averages. If those do not describe the activations the current weights produce on validation data, every layer's output is shifted and scaled wrongly, and the errors compound through the depth.</p>
<p><b>Likely causes:</b></p>
<ul>
<li><b>Tiny batches:</b> with 4 images, batch statistics are noisy and the variance is biased low (by (m−1)/m for i.i.d. values, worse for correlated pixels). The network learned to work with these per-batch statistics; the population averages differ.</li>
<li><b>Stale or wrong running statistics:</b> they may still describe ImageNet (BN layers were in eval mode or frozen for part of training), or they lag behind weights that changed quickly at a high learning rate (an exponential average remembers about 1/momentum steps).</li>
<li><b>Mode bugs:</b> model.train() re-enabling BN layers that were meant to be frozen, or the reverse.</li>
</ul>
<p><b>Diagnose:</b> on one validation batch, compare each BN layer's actual batch mean and variance with its stored running values, and find the first layer where they diverge. Log which modules are in training mode in each phase.</p>
<p><b>Fixes, in order:</b></p>
<ol>
<li><b>Recalibrate</b> ("precise BN"): with the final weights, run a few hundred batches forward in training mode without gradient steps, using a cumulative average (momentum=None in PyTorch); Wu and Johnson found 10³–10⁴ samples enough. Then evaluate.</li>
<li><b>Freeze BN</b> (eval mode, γ and β frozen) if the batch is too small to estimate statistics and the new data is not too different, or <b>replace BN with GroupNorm</b> and fine-tune.</li>
<li><b>Get a larger BN batch:</b> SyncBN across GPUs or smaller crops. Gradient accumulation does <i>not</i> help: statistics are computed per forward pass.</li>
<li>Check that dropout is not placed before BN.</li>
</ol>
<p>Report eval-mode numbers only: training-mode accuracy is not a valid metric because each prediction depends on the other images in the batch.</p>`,
    must: ["Attributes the gap to BN running statistics vs batch statistics", "Recalibration of the statistics with the final weights", "Freezing BN or switching to GN as alternatives"],
    nice: ["Per-layer comparison to find where the statistics diverge", "Gradient accumulation does not fix BN"],
    senior: ["Mentions mode-switching bugs (model.train())", "Notes that training-mode accuracy is not a valid metric", "Explains why errors compound through depth"],
    flags: ["Reports training-mode accuracy as the result", "Changes momentum without a diagnosis"],
    follow: ["How many batches do you need to recalibrate?", "Why doesn't gradient accumulation help BN?", "When would you prefer frozen BN over GroupNorm?"] },
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why does BatchNorm help training? Give the original explanation, the critique, and the alternative explanations, and say how confident we can be in each.",
    model: `<p><b>Original (Ioffe &amp; Szegedy, 2015): internal covariate shift</b>, "the change in the distribution of network activations due to the change in network parameters during training". As earlier layers learn, each layer's inputs drift, so it keeps re-adapting, and sigmoid inputs drift into saturation. Normalizing each feature's mean and variance was meant to stabilize these distributions. Their evidence: more stable sigmoid input percentiles on MNIST, and BN-Inception reaching the original accuracy in 14× fewer steps with 5–30× higher learning rates.</p>
<p><b>Critique (Santurkar et al., 2018):</b> they injected random, time-varying shifts and scales after every BN layer of a VGG on CIFAR-10, deliberately <i>creating</i> covariate shift (the distributions became less stable than without BN). Training was almost as good as with standard BN. Measuring covariate shift as the change in a layer's gradient caused by updating the earlier layers, BN networks often showed <i>more</i> of it. So reducing covariate shift is not necessary for the benefit.</p>
<p><b>Alternative explanations</b> (complementary):</p>
<ul>
<li><b>Smoother loss:</b> BN improves the Lipschitz constant of the loss and of its gradient along the training path; the gradient stays predictive over longer steps, so larger steps are safe. Supported by measurements and by bounds for a single BN layer; normalizing by ℓ1 or ℓ∞ norms worked about as well, so the exact moments do not matter.</li>
<li><b>Scale invariance:</b> BN(aWx) = BN(Wx), so the loss depends only on the direction of the weights, the gradient is orthogonal to w and ∝ 1/‖w‖, and a too-large step grows ‖w‖ and so shrinks later steps. This is exact math; it explains the tolerance to high learning rates and the interaction with weight decay (effective learning rate ≈ η/‖w‖²).</li>
<li><b>Controlled forward signal:</b> activations return to a set scale at every layer, whatever the initialization. Exact for the forward pass; it does not guarantee well-behaved gradients at initialization in very deep networks without skip connections (Yang et al., 2019).</li>
<li><b>Regularization:</b> batch statistics differ from step to step, adding noise to each example's activations; BN-Inception could drop dropout. Real but secondary for optimization.</li>
</ul>
<p>Evidence that normalization is not strictly necessary: Fixup and NFNets train deep ResNets without it, by reproducing the signal-propagation and stability effects with initialization, weight standardization and gradient clipping.</p>`,
    must: ["States the covariate-shift explanation", "Describes the noisy-BN experiment and what it shows", "At least two alternative mechanisms with their reasoning"],
    nice: ["Scale invariance and effective learning rate", "Regularization effect", "ICS measured through gradients"],
    senior: ["Distinguishes exact facts (scale invariance) from empirical ones (smoothness)", "Normalizer-free networks as evidence", "Interaction with weight decay"],
    flags: ["Only repeats covariate shift", "Claims BN prevents overfitting as its main role"],
    follow: ["How does weight decay interact with BN?", "Why does LayerNorm not have BN's regularizing noise?", "What do NFNets do to replace BN?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "You are training a 3D U-Net for organ segmentation on CT volumes. Only 2 crops of 128³ voxels fit per GPU, and you have 8 GPUs. How do you handle normalization, and what would you check?",
    model: `<p><b>Problem:</b> per-GPU BatchNorm would normalize over 2 crops. The statistics are noisy and depend on which two crops happen to be paired, the variance is biased low, and eval mode then sees different statistics than training did. The 2 million voxels per crop do not help much: voxels of one crop are strongly correlated (same patient, same scanner, same organ), so the effective sample size is closer to 2 than to millions.</p>
<p><b>Options:</b></p>
<ul>
<li><b>Instance norm or GroupNorm</b> (statistics per sample, over each channel or group of channels): no batch dependence, identical behavior in training and evaluation. Instance norm is the nnU-Net default for 3D and works well in practice; GN with 8–32 groups is a close alternative.</li>
<li><b>SyncBN</b> across the 8 GPUs: effective batch 16 crops; better statistics, but each BN layer adds an all-reduce of per-channel sums in the forward and the backward pass, and 16 correlated crops is still small. Reasonable if a pretrained BN encoder must be kept.</li>
<li><b>Frozen BN</b> from a pretrained 3D encoder, if one exists for similar data.</li>
<li>Normalization-free with careful initialization and residual scaling if needed.</li>
</ul>
<p><b>Choice:</b> instance or group normalization, with residual connections and a learning-rate warmup.</p>
<p><b>Checks:</b> difference between training-mode and eval-mode predictions on the same volumes (should be about 0 with IN/GN); sensitivity to crop composition; input intensity normalization per modality (CT Hounsfield clipping and scaling), which matters more than the choice of normalization layer; sliding-window inference with overlap, since IN statistics on small patches vary with what the patch contains; Dice per organ and on volumes from a different scanner.</p>`,
    must: ["Identifies why BN fails with 2 crops per GPU", "Proposes IN/GN (or SyncBN) with reasoning", "At least one concrete check"],
    nice: ["Mentions nnU-Net practice", "Input intensity normalization", "Correlated voxels: effective sample size"],
    senior: ["Patch-content dependence of IN in sliding-window inference", "Communication cost of SyncBN"],
    flags: ["Keeps per-GPU BN without discussion", "Uses gradient accumulation as a BN fix"],
    follow: ["When would IN hurt (for example when absolute intensity matters)?", "How do you choose GN's number of groups?", "What changes for 2D slices with batch 32?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l04",
  setup() {
    Cax.init(); BN.init(); Sci.init(); Lr.init(); Run.init();
    Course.onTheme(() => { Cax.render(); BN.render(); Sci.render(); Lr.render(); Run.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
