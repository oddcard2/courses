# Module 4 · Training CNNs Well: approved outlines

Approved by you in chat on 2026-12-03 (T-015). Each lesson is rewritten in the style of lesson 3.2 (see the course `AGENTS.md`), one branch and pull request per lesson, and the module is reviewed as a whole when all seven are in `review`.

## Common to all seven lessons

- Two parts (`html: 2`), about 110 to 120 minutes each, in the 3.2 structure: overview, history with timeline and papers, topic sections with Why blocks, 4 or 5 derivations, 3 to 5 domain cards, senior discussion, about 12 flashcards, 14 quiz questions, 5 open-ended questions, what comes next.
- Every old widget stays, reviewed and extended where useful; one or two new widgets per lesson.
- Topics already taught in module 3 are linked, not re-taught: label smoothing and the temperature-scaling idea (3.2); BatchNorm itself, its weight-decay interaction and frozen BN (3.4); initialization, zero-γ and warmup basics (3.3, 3.5); stochastic depth, ResNet-B/C/D and the ResNet-RS recipe (3.6).
- Decisions in chat: 4.6 stays one lesson in two parts; all three live training labs are built (4.1, 4.2, 4.5); parameter-efficient fine-tuning gets a short section in 4.5, with full treatment in module 12.

## 4.1 Regularization: why deep nets generalize

- **Part 1:** Reading the curves (kept; diagnosing over- and underfitting). The generalization puzzle: Zhang et al. 2017 fit random labels, and classical capacity arguments do not explain generalization. Double descent (Belkin 2019, Nakkiran 2019). Weight decay as a Gaussian prior and as a shrinkage filter.
- **Part 2:** Dropout and its convolutional variants: inverted dropout scaling; why plain dropout fails on convolutional feature maps (neighbouring positions carry the dropped information); SpatialDropout, DropBlock. Early stopping. Implicit regularization: SGD noise, batch size, flat versus sharp minima (Keskar 2017), SAM (2020).
- **Widgets:** Overfitting lab (kept). New: a live double-descent lab (random-feature regression trained in the browser; test error peaks where the number of parameters equals the number of samples, then falls). New: dropout versus DropBlock on a feature map (shows information leaking through neighbours).
- **Math:** M1 L2 as MAP with a Gaussian prior. M2 weight decay as per-eigendirection shrinkage, λᵢ/(λᵢ+α). M3 early stopping ≈ L2 on a quadratic. M4 dropout's expectation and variance; dropout ≈ adaptive L2 in linear regression. M5 why the minimum-norm solution's error blows up at the interpolation threshold.
- **Boundaries:** augmentation is 4.4; label smoothing is 3.2; drop path is 3.6.

## 4.2 Optimizers and schedules

- **Part 1:** SGD and momentum (heavy ball, Nesterov; the condition number sets the speed). Adaptive methods: AdaGrad → RMSProp → Adam, with bias correction. AdamW: why L2 inside Adam is not weight decay. Does Adam generalize worse on CNNs? The evidence and the recipes.
- **Part 2:** Schedules: step, cosine (SGDR), one-cycle, linear decay, warmup. Why warmup (Adam's early variance, large early updates). The learning-rate range test. Weight EMA. Newer optimizers in brief (Lion, 2023); LARS and LAMB belong to 4.7.
- **Widgets:** Optimizer race and Schedule visualizer (kept). New: Adam's per-coordinate steps (bias correction in the first steps; step size against gradient scale). New: a live Adam + L2 versus AdamW lab (weights with large gradients are barely regularized under coupled L2; corrected while writing: the outline first said "rarely updated weights", but Adam's division by √v̂ decays those more, not less).
- **Math:** M1 momentum as an EMA, effective step η/(1−β). M2 gradient descent on a quadratic: optimal learning rate, κ against √κ with momentum. M3 Adam's bias correction. M4 coupled against decoupled weight decay. M5 cosine schedule with warmup, worked numbers.
- **Boundaries:** the BatchNorm and weight-decay effective-learning-rate argument stays in 3.4.

## 4.3 The normalization family

- **Part 1:** Four ways to pick the axes (kept). What each one removes (kept; invariances; why InstanceNorm removes style). GroupNorm in depth: group count, small-batch detection and segmentation. LayerNorm and RMSNorm, why transformers use them; pre-LN versus post-LN in brief (details in module 10).
- **Part 2:** Weight Standardization; BN + WS against GN + WS. Normalizer-free networks: NFNets (2021) and adaptive gradient clipping, and what BatchNorm was really providing. Choosing in practice.
- **Widgets:** Which values share statistics, and Batch dependence and invariances measured (kept). New: group-count sweep (G = 1 is LayerNorm, G = C is InstanceNorm; noise of the statistics at each). New: adaptive gradient clipping explorer (unit-wise ‖g‖/‖w‖ ratios, threshold λ).
- **Math:** M1 the formulas and their invariances. M2 noise of a batch-mean estimate, σ²/(B·HW), against a per-sample group. M3 what Weight Standardization does to the loss landscape. M4 the AGC rule and why it is unit-wise. M5 RMSNorm against LayerNorm.
- **Boundaries:** BatchNorm mechanics, frozen BN and "where BatchNorm breaks" stay in 3.4.

## 4.4 Data augmentation

- **Part 1:** The standard pipeline (kept): RandomResizedCrop, flips, colour. Train/test resolution discrepancy (FixRes, 2019). Erasing: Cutout, Random Erasing. Mixing images (kept): Mixup, CutMix, and why mixed labels help calibration.
- **Part 2:** Automated policies: AutoAugment → RandAugment → TrivialAugment. Augmentation strength against model size and data. Detection and segmentation (kept, extended): box and mask transforms, Mosaic, Copy-Paste. Test-time augmentation. When augmentation breaks labels (medical laterality, text, orientation-dependent classes).
- **Widgets:** Augmentation playground, Mixup and CutMix (kept). New: FixRes apparent-object-size calculator. New: box transforms under augmentation (rotation inflates boxes; crop clipping).
- **Math:** M1 augmentation as vicinal risk minimization. M2 Mixup's Beta(α, α) and CutMix's area-proportional labels. M3 RandomResizedCrop's scale distribution and the FixRes correction. M4 search-space sizes, AutoAugment against RandAugment. M5 area growth of a rotated box.

## 4.5 Transfer learning and fine-tuning

- **Part 1:** Why features transfer (Yosinski 2014; general against specific layers). Strategies (kept): linear probe, partial and full fine-tuning. Learning rates and BatchNorm (kept): layer-wise learning-rate decay; frozen BN links to 3.4. When pretraining helps less (kept): He et al. 2019, training from scratch catches up on COCO.
- **Part 2:** Fine-tuning distorts features: LP-FT (Kumar 2022) and out-of-distribution accuracy. Staying close to the start: L2-SP. BiT's recipe. Parameter-efficient fine-tuning (adapters, LoRA, VPT) as a short preview; full treatment in module 12. Choosing a backbone today: ImageNet against self-supervised against CLIP features, with pointers to modules 11 and 12.
- **Widgets:** Fine-tuning planner and Layer-wise learning rates (kept). New: a live LP-FT lab (a linear model where fine-tuning from a random head moves features only in the in-distribution directions, and out-of-distribution accuracy drops). New: PEFT parameter counter (full fine-tuning against LoRA rank r against adapters, for ResNet-50 and ViT-B).
- **Math:** M1 fine-tuning as initialization plus implicit L2-SP. M2 feature distortion in the linear model. M3 layer-wise learning-rate decay, ηₗ = η·ρ^(L−l). M4 LoRA parameter count. M5 BatchNorm statistics shift under domain change.

## 4.6 Tricks, imbalance and calibration

- **Part 1:** The bag of training refinements (kept as the tricks ladder): no bias decay, cosine, label smoothing (link to 3.2), Mixup. Knowledge distillation (Hinton 2015): temperature, why soft targets carry information. "ResNet strikes back" (2021): BCE loss, LAMB, long schedules.
- **Part 2:** Class imbalance: resampling and LVIS repeat-factor sampling; reweighting by the effective number of samples (Cui 2019); focal loss in brief (details in 6.7); logit adjustment (Menon 2021); decoupled classifier retraining (Kang 2020); thresholds and precision–recall metrics. Calibration: why modern networks are overconfident (Guo 2017); ECE and its pitfalls; temperature scaling; label smoothing and Mixup effects; calibration under shift.
- **Widgets:** Tricks ladder (kept); Imbalance lab (kept, extended with logit adjustment and effective-number weights); Reliability diagram and temperature scaling (kept). New: distillation temperature explorer (soft targets and gradient size at different T).
- **Math:** M1 distillation's gradient, ∝ (q − p)/T, and the T² factor. M2 effective number of samples, (1−βⁿ)/(1−β). M3 logit adjustment as the Bayes-optimal rule for balanced error. M4 ECE, and why temperature scaling keeps the argmax. M5 why cross-entropy keeps pushing logits apart.
- **Boundaries:** focal loss details belong to 6.7.

## 4.7 Training at scale

- **Part 1:** Large batches (kept): Goyal's linear scaling rule and warmup. The critical batch size: gradient noise scale (McCandlish 2018). LARS and LAMB: layer-wise trust ratios. The large-batch generalization gap and its fixes.
- **Part 2:** Mixed precision (kept): FP16 loss scaling, BF16, FP8 in brief. Memory and parallelism (kept): activations, checkpointing, ZeRO/FSDP, all-reduce cost, gradient accumulation, SyncBN, model and pipeline parallelism in brief. The input pipeline: JPEG decoding and CPU bottlenecks; measuring GPU utilization. Reproducibility and determinism.
- **Widgets:** FP16 range, and Training memory and communication planner (kept). New: critical batch size (steps against samples as B varies). New: input pipeline throughput (decode cost × CPU cores against GPU images per second).
- **Math:** M1 the linear scaling rule, step by step, and where it fails. M2 the noise scale B_noise = tr(Σ)/|G|² and the steps/epochs trade-off. M3 the LARS trust ratio. M4 ring all-reduce cost, 2(N−1)/N × size. M5 bytes per parameter for mixed-precision Adam, and activation memory.
