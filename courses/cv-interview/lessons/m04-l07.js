/* Lesson 4.7 · Training at scale */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const GB = (b) => b / 1e9;
const fmtGB = (b) => { const g = GB(b); return g >= 100 ? g.toFixed(0) + " GB" : g >= 10 ? g.toFixed(1) + " GB" : g >= 1 ? g.toFixed(2) + " GB" : (g * 1000).toFixed(0) + " MB"; };

/* standard normal CDF (Abramowitz–Stegun 7.1.26, |error| < 1.5e-7) */
function Phi(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
function tail(x) { return x > 5 ? Math.exp(-x * x / 2) / (x * Math.sqrt(2 * Math.PI)) : 1 - Phi(x); } /* upper tail, accurate far out */

/* ================= FP16 range and loss scaling ================= */
const Fp = (function () {
  const SIG = 4;
  let fmt = 0;
  const pct = (p) => p < 1e-12 ? "≈ 0%" : p < 1e-4 ? (p * 100).toExponential(1) + "%" : p < 0.001 ? (100 * p).toFixed(3) + "%" : (100 * p).toFixed(1) + "%";
  function render() {
    const mu = +$("#fpMu").value, s = +$("#fpS").value, m = mu + s;
    $("#fpMuOut").textContent = `2^${mu} ≈ ${Math.pow(2, mu).toExponential(1)}`;
    $("#fpSOut").textContent = `2^${s} = ${Math.pow(2, s).toLocaleString("en-US")}`;
    const lims = fmt === 0 ? { zero: -24, sub: -14, over: Math.log2(65504) } : { zero: -133, sub: -126, over: Math.log2(3.39e38) };
    const pZero = Phi((lims.zero - m) / SIG), pSub = Phi((lims.sub - m) / SIG) - pZero, pOver = tail((lims.over - m) / SIG), pNorm = 1 - pZero - pSub - pOver;
    const svg = $("#svgFp"); svg.innerHTML = "";
    const lo = -50, hi = 22, x0 = 40, x1 = 664, y0 = 30, y1 = 190;
    const X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    const dens = v => Math.exp(-0.5 * ((v - m) / SIG) ** 2), Y = d => y1 - d * (y1 - y0);
    const regions = [
      [lo, lims.zero, css("--bad"), fmt === 0 ? "flushed to 0" : ""],
      [lims.zero, lims.sub, css("--hot"), fmt === 0 ? "subnormal" : ""],
      [lims.sub, lims.over, css("--good"), "normal"],
      [lims.over, hi, css("--bad"), "inf / NaN"]
    ];
    regions.forEach(([a, b, c, lab]) => {
      const A = Math.max(lo, a), B = Math.min(hi, b); if (B <= A) return;
      svgEl("rect", { x: X(A), y: y0 - 18, width: X(B) - X(A), height: y1 - y0 + 18, fill: c, "fill-opacity": 0.08 }, svg);
      let d = `M${X(A).toFixed(1)} ${y1}`;
      for (let v = A; v <= B + 1e-9; v += 0.25) d += `L${X(v).toFixed(1)} ${Y(dens(v)).toFixed(1)}`;
      d += `L${X(B).toFixed(1)} ${y1}Z`;
      svgEl("path", { d, fill: c, "fill-opacity": 0.45 }, svg);
      if (lab && X(B) - X(A) > 50) txt(svg, { x: (X(A) + X(B)) / 2, y: y0 - 6, "text-anchor": "middle" }, lab).setAttribute("fill", c);
    });
    let d = ""; for (let v = lo; v <= hi; v += 0.25) d += (v === lo ? "M" : "L") + X(v).toFixed(1) + " " + Y(dens(v)).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: css("--ink"), "stroke-width": 1.4 }, svg);
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    for (let v = -50; v <= 20; v += 10) { svgEl("line", { x1: X(v), y1: y1, x2: X(v), y2: y1 + 4, stroke: css("--muted") }, svg); txt(svg, { x: X(v), y: y1 + 17, "text-anchor": "middle" }, `2^${v}`); }
    if (fmt === 0) [[-24, "2^-24"], [-14, "2^-14"], [lims.over, "65504"]].forEach(([v, l]) => {
      svgEl("line", { x1: X(v), y1: y0 - 18, x2: X(v), y2: y1, stroke: css("--muted"), "stroke-dasharray": "3 3" }, svg);
      txt(svg, { x: X(v) + 3, y: y1 - 6 }, l);
    });
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 36, "text-anchor": "middle" }, "|gradient| × S (log scale)");
    if (s > 0) {
      const ya = y0 + 26;
      svgEl("line", { x1: X(mu), y1: ya, x2: X(m) - 6, y2: ya, stroke: css("--accent"), "stroke-width": 2 }, svg);
      svgEl("path", { d: `M${X(m)} ${ya}l-8 -5v10z`, fill: css("--accent") }, svg);
      txt(svg, { x: (X(mu) + X(m)) / 2, y: ya - 6, "text-anchor": "middle" }, `× 2^${s}`).setAttribute("fill", css("--accent"));
    }
    const N = 25.6e6, pStep = 1 - Math.exp(-N * pOver);
    $("#fpRes").innerHTML = resCells([
      ["Lost (flushed to 0)", pct(pZero), fmt === 0 ? "below 2^-24" : "below 2^-133: practically never"],
      ["Subnormal", pct(pSub), fmt === 0 ? "2^-24 to 2^-14: fewer significant bits" : "below 2^-126"],
      ["Normal", pct(pNorm), fmt === 0 ? "full 11-bit precision" : "full 8-bit precision"],
      ["Overflow", pct(pOver), fmt === 0 ? "above 65,504" : "above 3.4·10³⁸"],
      ["Step skipped?", pStep < 0.001 ? "no" : pStep > 0.999 ? "almost surely" : (100 * pStep).toFixed(0) + "% chance", "with 25.6 M gradients (ResNet-50), one overflow skips the step"]
    ]);
  }
  function init() {
    segInit("fpF", fmt, v => { fmt = v; render(); });
    ["fpMu", "fpS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= memory and communication planner ================= */
const Mem = (function () {
  const MODELS = [
    { name: "ResNet-50", P: 25.6e6, act16: 27e6 * 2, ck: 0.2 + 1 / 8 },
    { name: "ViT-B/16", P: 86.6e6, s: 197, h: 768, a: 12, L: 12 },
    { name: "ViT-L/16", P: 304e6, s: 197, h: 1024, a: 16, L: 24 },
    { name: "ViT-g/14", P: 1.01e9, s: 257, h: 1408, a: 16, L: 40 }
  ];
  MODELS.forEach(M => {
    if (M.s) {
      const per = M.s * M.h * (34 + 5 * M.a * M.s / M.h);
      M.act16 = per * M.L;
      M.ck = (2 / (34 + 5 * M.a * M.s / M.h)) + 1 / M.L;   /* keep layer inputs + one layer recomputed at a time */
    }
  });
  const GPU = [24e9, 40e9, 80e9], BW = [12.5e9, 50e9, 300e9], OVER = 1.5e9;
  const st = { m: 0, p: 1, o: 0, z: 0, g: 2, i: 1 };
  function render() {
    const M = MODELS[st.m], N = Math.pow(2, +$("#mmN").value), b = Math.pow(2, +$("#mmB").value), k = +$("#mmA").value, ck = $("#mmC").checked;
    $("#mmNOut").textContent = N; $("#mmBOut").textContent = b; $("#mmAOut").textContent = k;
    const mixed = st.p === 1, adam = st.o === 1, mom = adam ? 2 : 1;
    const wB = (mixed ? 2 : 4) * M.P, gB = (mixed ? 2 : 4) * M.P, oB = ((mixed ? 4 : 0) + 4 * mom) * M.P;
    const z = st.z;
    const W = z >= 3 ? wB / N : wB, G = z >= 2 ? gB / N : gB, O = z >= 1 ? oB / N : oB;
    const actPer = M.act16 * (mixed ? 1 : 2) * (ck ? M.ck : 1);
    const A = actPer * b;
    const total = W + G + O + A + OVER, cap = GPU[st.g];
    /* bar */
    const svg = $("#svgMem"); svg.innerHTML = "";
    const x0 = 20, x1 = 660, scale = Math.max(cap, total) * 1.04, X = v => x0 + v / scale * (x1 - x0);
    const parts = [["weights", W, css("--accent")], ["gradients", G, css("--good")], ["optimizer + master", O, css("--hot")], ["activations", A, css("--bad")], ["overhead", OVER, css("--muted")]];
    let acc = 0;
    parts.forEach(([lab, v, c]) => { if (v > 0) svgEl("rect", { x: X(acc), y: 30, width: Math.max(0.5, X(acc + v) - X(acc)), height: 34, fill: c, "fill-opacity": 0.8 }, svg); acc += v; });
    svgEl("line", { x1: X(cap), y1: 18, x2: X(cap), y2: 76, stroke: css("--ink"), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
    const capRight = X(cap) > x1 - 120;
    txt(svg, { x: X(cap) + (capRight ? -5 : 5), y: 16, "text-anchor": capRight ? "end" : "start", class: "ks-t" }, `GPU memory ${GB(cap)} GB`);
    txt(svg, { x: x0, y: 16, class: "ks-t" }, `Per GPU: ${fmtGB(total)}`);
    parts.forEach(([lab, v, c], i) => {
      const lx = x0 + (i % 3) * 215, ly = 98 + Math.floor(i / 3) * 22;
      svgEl("rect", { x: lx, y: ly - 10, width: 12, height: 12, rx: 2, fill: c, "fill-opacity": 0.8 }, svg);
      txt(svg, { x: lx + 18, y: ly }, `${lab} ${fmtGB(v)}`);
    });
    /* numbers */
    const Bg = b * k * N;
    const gradBytes = (mixed ? 2 : 4) * M.P;
    const vol = N === 1 ? 0 : z >= 3 ? (2 * k + 1) * (N - 1) / N * wB : 2 * (N - 1) / N * gradBytes;
    const tComm = vol / BW[st.i];
    const fits = total <= cap;
    let advice = "";
    if (!fits) {
      if (A > W + G + O) advice = ck ? "activations dominate: lower the micro-batch and use accumulation" : "activations dominate: turn on checkpointing or lower the micro-batch";
      else advice = z < 3 ? "model states dominate: shard them (ZeRO/FSDP) or use more GPUs" : "model states dominate even sharded: add GPUs or tensor/pipeline parallelism";
    } else advice = `${fmtGB(cap - total)} free`;
    const lrTxt = adam ? `vs a recipe tuned at B = 1,024: linear ×${(Bg / 1024).toFixed(2)}, square-root ×${Math.sqrt(Bg / 1024).toFixed(2)}` : `η = 0.1 × B/256 = ${(0.1 * Bg / 256).toFixed(Bg >= 2560 ? 1 : 3)}`;
    $("#mmRes").innerHTML = resCells([
      ["Memory per GPU", fmtGB(total), fits ? `fits in ${GB(cap)} GB · ${advice}` : `does not fit in ${GB(cap)} GB · ${advice}`],
      ["Model states", fmtGB(W + G + O), `${((wB + gB + oB) / M.P).toFixed(0)} bytes/parameter${z ? `, sharded over ${N} GPUs` : ""}`],
      ["Activations", fmtGB(A), `${fmtGB(actPer)} per image${ck ? " with checkpointing (≈ +30% compute)" : ""}`],
      ["Global batch", Bg.toLocaleString("en-US"), `${b} × ${k} accumulation × ${N} GPU${N > 1 ? "s" : ""}`],
      [adam ? "AdamW learning rate" : "SGD learning rate", adam ? "rescale" : (0.1 * Bg / 256).toPrecision(3), lrTxt + (Bg > 8192 ? " · above ~8K the linear rule broke down for ResNet-50" : " · warm up over the first epochs")],
      ["Communication per step", N === 1 ? "none" : fmtGB(vol), N === 1 ? "single GPU" : `≈ ${(tComm * 1000).toFixed(tComm < 0.01 ? 1 : 0)} ms at ${BW[st.i] / 1e9} GB/s${z >= 3 ? " (weight all-gathers every micro-batch + reduce-scatter)" : " (ring all-reduce, once per step)"}`]
    ]);
  }
  function init() {
    segInit("mmM", st.m, v => { st.m = v; render(); });
    segInit("mmP", st.p, v => { st.p = v; render(); });
    segInit("mmO", st.o, v => { st.o = v; render(); });
    segInit("mmZ", st.z, v => { st.z = v; render(); });
    segInit("mmG", st.g, v => { st.g = v; render(); });
    segInit("mmI", st.i, v => { st.i = v; render(); });
    ["mmN", "mmB", "mmA"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#mmC").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Linear scaling rule", "Batch × k → learning rate × k. Goyal et al.: η = 0.1 · B/256 for ResNet-50 with SGD."],
  ["ImageNet in 1 hour", "Batch 8,192 on 256 P100 GPUs: 23.74% vs 23.60% top-1 error at batch 256. Broke down above ~8K."],
  ["Gradual warmup", "Ramp linearly from η to kη over 5 epochs. Constant low warmup then a jump failed (25.9% error)."],
  ["Goyal pitfalls", "Normalize loss by total kn; weight decay ≠ loss scaling; momentum correction; one shuffle per epoch across workers; BN stats per GPU (n = 32)."],
  ["Critical batch size", "Beyond the gradient noise scale tr Σ/‖g‖², bigger batches give diminishing returns per sample."],
  ["LARS / LAMB", "Per-layer step ∝ ‖w‖/‖∇w‖: extends the usable batch size for SGD (LARS) and Adam (LAMB)."],
  ["FP16 limits", "Max 65,504; min normal 2⁻¹⁴; min subnormal 2⁻²⁴; 10 mantissa bits (ε = 2⁻¹⁰)."],
  ["Mixed precision recipe", "16-bit compute, FP32 master weights, loss scaling, FP32 accumulation and reductions."],
  ["Dynamic loss scaling", "On inf/NaN: skip step, halve S. After N good steps: double S. PyTorch: start 2¹⁶, interval 2,000."],
  ["BF16", "FP32's exponent range, 7 mantissa bits: no loss scaling needed, still keep FP32 master weights."],
  ["16 bytes per parameter", "Mixed-precision Adam: 2 (w) + 2 (g) + 4 (master) + 4 + 4 (moments). ZeRO-1/2/3 shard optimizer, + grads, + weights."],
  ["Ring all-reduce", "Each GPU sends 2(N − 1)/N · S bytes: nearly constant in N. Reduce-scatter + all-gather."]
];

/* ================= questions ================= */
const QS = [
  { id: "lin", type: "numeric", diff: 1,
    stem: "<p>A ResNet-50 recipe uses learning rate 0.1 for batch 256 (SGD). You train on 64 GPUs with 32 images each. What learning rate does the linear scaling rule give?</p>",
    answer: 0.8, tol: 0.001, unit: "",
    mistakes: { 0.1: "That ignores the larger batch: the global batch is 64 × 32 = 2,048, 8× larger.", 0.283: "That is the square-root rule (0.1 × √8). Goyal et al. used linear scaling for SGD.", 6.4: "That multiplies by the number of GPUs. Scale by the global batch over the reference batch: 2,048/256 = 8." },
    explain: "Global batch 2,048 = 8 × 256, so η = 0.1 × 8 = 0.8, reached after a gradual warmup." },
  { id: "warm", type: "single", diff: 2,
    stem: "<p>Why does large-batch training with the linear scaling rule need a gradual warmup?</p>",
    options: [
      ["Warmup lets BatchNorm statistics converge before training.", "Not the reason given by Goyal et al."],
      ["The rule assumes gradients change little over the k small steps one large step replaces; early in training weights change fast, so the full scaled rate overshoots and can diverge.", "Correct."],
      ["Large batches have higher gradient variance at the start.", "Large batches have lower variance."],
      ["Warmup is needed only for Adam.", "Goyal et al. used SGD with momentum."]
    ], correct: [1],
    explain: "They ramped from 0.1 to 3.2 over 5 epochs for batch 8K. A constant low rate followed by a jump caused an error spike that training never fully recovered from." },
  { id: "goyal", type: "multi", diff: 3,
    stem: "<p>Which statements match the implementation details of Goyal et al. (2017)? Select all that apply.</p>",
    options: [
      ["Scaling the cross-entropy loss is not equivalent to scaling the learning rate when weight decay is included in the loss.", "Correct."],
      ["The per-worker loss should be normalized by the total minibatch size kn, not the per-worker size n.", "Correct: the all-reduce then sums correctly averaged contributions."],
      ["BatchNorm statistics were computed over the full 8,192-image batch.", "No: each worker used its own 32 images."],
      ["When the learning rate changes, the momentum buffer may need rescaling (momentum correction).", "Correct, for the update form that absorbs η into the momentum buffer."],
      ["Each worker should shuffle its own fixed subset of the data independently.", "No: one shuffle of the whole dataset per epoch, divided among workers."]
    ], correct: [0, 1, 3],
    explain: "These details are why naive large-batch implementations often fail to reproduce results." },
  { id: "fpmax", type: "numeric", diff: 1,
    stem: "<p>What is the largest finite value representable in IEEE FP16 (half precision)?</p>",
    answer: 65504, tol: 0.5, unit: "",
    mistakes: { 65536: "That is 2¹⁶, which is not representable: the largest value is (2 − 2⁻¹⁰)·2¹⁵.", 32768: "That is 2¹⁵, the largest power of two; the mantissa adds almost another factor of 2." },
    explain: "(2 − 2⁻¹⁰) × 2¹⁵ = 65,504. Anything larger becomes inf." },
  { id: "under", type: "single", diff: 2,
    stem: "<p>An activation gradient has magnitude 1 × 10⁻⁸. What happens to it in FP16, and what does a loss scale of 1,024 do?</p>",
    options: [
      ["It is stored exactly; loss scaling is unnecessary.", "It is below FP16's smallest subnormal (≈ 6 × 10⁻⁸)."],
      ["It rounds to zero; with the loss scaled by 1,024 it becomes ≈ 1 × 10⁻⁵, a representable (subnormal) value, and is divided by 1,024 again in FP32 before the update.", "Correct."],
      ["It overflows to inf.", "Small values underflow, they do not overflow."],
      ["Loss scaling changes the optimum, so the gradient is biased.", "Scaling and unscaling by the same S leaves the gradient unchanged, apart from rounding."]
    ], correct: [1],
    explain: "1.024 × 10⁻⁵ is below 2⁻¹⁴ ≈ 6.1 × 10⁻⁵, so it is subnormal with reduced precision; a larger scale would make it normal." },
  { id: "master", type: "single", diff: 2,
    stem: "<p>Why do mixed-precision recipes keep an FP32 master copy of the weights?</p>",
    options: [
      ["FP16 weights would overflow.", "Weights are small; overflow is not the issue."],
      ["With 10 mantissa bits, an update smaller than about 2⁻¹¹ of the weight is rounded away when added in FP16; accumulating updates in FP32 preserves them.", "Correct: swamping."],
      ["Tensor cores require FP32 weights.", "Tensor cores take FP16 or BF16 inputs."],
      ["To make checkpoints smaller.", "The master copy makes the state larger."]
    ], correct: [1],
    explain: "Micikevicius et al. also note that about 5% of a speech model's weight gradients were below 2⁻²⁴ and would vanish entirely." },
  { id: "bf16", type: "single", diff: 2,
    stem: "<p>Why is loss scaling usually unnecessary with BF16?</p>",
    options: [
      ["BF16 has more mantissa bits than FP16.", "It has fewer: 7 vs 10."],
      ["BF16 has 8 exponent bits, the same range as FP32, so small gradients do not underflow.", "Correct."],
      ["BF16 computations are done in FP32 internally.", "Accumulation is often FP32, but storage range is the point."],
      ["BF16 gradients are clipped automatically.", "No."]
    ], correct: [1],
    explain: "The price is coarser precision (ε = 2⁻⁷), which is why FP32 master weights and FP32 reductions are still used." },
  { id: "mem16", type: "numeric", diff: 2,
    stem: "<p>A 1-billion-parameter model is trained with mixed precision and Adam on one GPU. How many GB do weights, gradients and optimizer states take, before activations? (1 GB = 10⁹ bytes.)</p>",
    answer: 16, tol: 0.1, unit: "GB",
    mistakes: { 2: "That is only the FP16 weights.", 4: "That is the FP32 weights alone, or FP16 weights + gradients.", 12: "That is only the optimizer states (FP32 master + two moments); add 2 + 2 bytes for FP16 weights and gradients.", 8: "Adam keeps two FP32 moments plus an FP32 master copy, plus FP16 weights and gradients: 16 bytes." },
    explain: "2 + 2 + 4 + 4 + 4 = 16 bytes per parameter → 16 GB. ZeRO-3 over 8 GPUs brings it to 2 GB each." },
  { id: "ring", type: "numeric", diff: 2,
    stem: "<p>8 GPUs all-reduce a 100 MB gradient with a ring all-reduce. How many MB does each GPU send per step?</p>",
    answer: 175, tol: 0.5, unit: "MB",
    mistakes: { 200: "That is the large-N limit 2S. With N = 8 the factor is 2·7/8 = 1.75.", 700: "That is sending the full gradient to each of the 7 others, the naive scheme.", 100: "Reduce-scatter and all-gather each send (N − 1)/N · S: twice 87.5 MB." },
    explain: "2(N − 1)/N · S = 2 × 7/8 × 100 = 175 MB, almost independent of N." },
  { id: "accum", type: "single", diff: 2,
    stem: "<p>A detection model trains with 2 images per GPU on 8 GPUs and 4 accumulation steps (effective batch 64). Compared with a true batch of 64, what differs?</p>",
    options: [
      ["Nothing; accumulation is exactly equivalent.", "Only for losses that are sums over independent samples."],
      ["BatchNorm still normalizes with statistics of 2 images per GPU, which are noisy; use SyncBN, GroupNorm or frozen BN.", "Correct."],
      ["The gradients are 4× larger.", "Each micro-batch loss is divided by 4 (or the learning rate adjusted)."],
      ["The learning rate must be divided by 4.", "The effective batch is 64; scale the rate for 64."]
    ], correct: [1],
    explain: "Accumulation reproduces the averaged gradient, not batch-coupled computations like BN statistics." },
  { id: "neg", type: "single", diff: 3,
    stem: "<p>A CLIP-style contrastive model uses 256 image–text pairs per GPU. To get more negatives you add 8 gradient-accumulation steps. Does each image now see more negatives?</p>",
    options: [
      ["Yes, 2,048 per GPU.", "Each micro-batch's loss only contains that micro-batch's pairs."],
      ["No: each loss term still contrasts only within its micro-batch. More negatives need an all-gather of features across GPUs, gradient caching, or a memory bank.", "Correct."],
      ["Yes, because gradients are averaged.", "Averaging gradients does not change which pairs are compared."],
      ["Only if BatchNorm is synchronized.", "Unrelated."]
    ], correct: [1],
    explain: "CLIP gathers embeddings from all GPUs to compute a global similarity matrix; gradient caching (Gao et al., 2021) makes large contrastive batches fit in memory." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>Training with FP16 autocast barely makes progress: the loss decreases far more slowly than in FP32. What is the bug?</p><pre>scaler = torch.cuda.amp.GradScaler()\nfor x, y in loader:\n    optimizer.zero_grad()\n    with torch.autocast(\"cuda\", dtype=torch.float16):\n        loss = criterion(model(x), y)\n    scaler.scale(loss).backward()\n    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)\n    scaler.step(optimizer)\n    scaler.update()</pre>",
    options: [
      ["The loss should be computed outside autocast.", "Autocast already runs the loss in FP32 where needed."],
      ["Gradients are clipped while still multiplied by the loss scale (around 65,536), so they are always clipped to norm 1 and then divided by the scale: the effective gradient norm becomes about 1/65,536. Call scaler.unscale_(optimizer) before clipping.", "Correct."],
      ["zero_grad must come after backward.", "It is correctly called before backward."],
      ["GradScaler cannot be combined with gradient clipping.", "It can, after unscale_."]
    ], correct: [1],
    explain: "scaler.step(optimizer) skips the internal unscaling if unscale_ was already called, and still skips steps with inf/NaN." },
  { id: "ckpt", type: "single", diff: 2,
    stem: "<p>What does activation checkpointing (gradient checkpointing) trade?</p>",
    options: [
      ["Accuracy for speed", "It is exact; results match up to floating-point nondeterminism."],
      ["Memory for compute: it stores only some activations (e.g. block inputs) and recomputes the rest during the backward pass, costing roughly one extra forward pass.", "Correct."],
      ["Communication for memory", "That describes ZeRO-3/FSDP."],
      ["Parameter memory for activation memory", "Parameters are unaffected."]
    ], correct: [1],
    explain: "Chen et al. (2016) showed O(√L) activation memory for an L-layer chain with about one extra forward pass." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["DistBelief: asynchronous training with parameter servers", "Training deep nets with sublinear memory cost", "ImageNet in 1 hour (linear scaling + warmup)", "Mixed precision training", "ZeRO: sharded optimizer states"],
    start: [2, 4, 0, 3, 1],
    explain: "2012 → 2016 → June 2017 → October 2017 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "plan", code: "S", label: "System design", diff: 3,
    prompt: "You must pretrain a ViT-L on 100 million images using 64 GPUs (8 nodes of 8, 80 GB each). Walk through how you would set up training: parallelism, precision, batch size and learning rate, memory, data pipeline and monitoring.",
    model: `<p><b>Parallelism and memory:</b> ViT-L has ~300 M parameters: 16 bytes/param with mixed-precision AdamW ≈ 4.9 GB, which fits per GPU, so DDP is enough; FSDP/ZeRO-2 is an easy win if memory is tight. Activations at 224 px are ~0.25 GB per image in 16-bit, so 64–128 images per GPU fit, more with activation checkpointing (if the resolution or token count grows).</p>
<p><b>Precision:</b> BF16 autocast (no loss scaling), FP32 master weights and reductions; fused AdamW. FP16 with dynamic loss scaling only if the hardware lacks BF16.</p>
<p><b>Batch and learning rate:</b> global batch around 4K (64 GPUs × 64), AdamW with LR tuned at a smaller scale and scaled (square-root or linear, then verified), linear warmup of ~10K steps, cosine decay, weight decay ~0.05 excluding norms/biases, gradient clipping. Check that loss curves at 1/8 scale match after rescaling before launching.</p>
<p><b>Communication:</b> NCCL all-reduce of ~0.6 GB (BF16 gradients) per step, bucketed and overlapped with backward; within-node NVLink, between nodes InfiniBand; hierarchical all-reduce. Check scaling efficiency from 8 to 64 GPUs.</p>
<p><b>Data pipeline:</b> 100 M images need sharded storage (WebDataset/tar shards), streaming from object storage, GPU-side decoding/augmentation (DALI), enough CPU workers; measure data-loader wait per step.</p>
<p><b>Reliability:</b> checkpoint often (sharded checkpoints), automatic restart on node failure, deterministic data resumption.</p>
<p><b>Monitoring:</b> loss, gradient norm, learning rate, skipped steps or loss scale, throughput (images/s/GPU), GPU utilization, validation (linear probe) every N steps.</p>`,
    must: ["Memory estimate (model states + activations)", "Precision choice with reasons", "Batch size / LR scaling with warmup"],
    nice: ["Communication and overlap", "Data pipeline at scale"],
    senior: ["Small-scale validation before launch", "Fault tolerance and monitoring"],
    flags: ["Uses tensor/pipeline parallelism for a 300 M model without reason", "Keeps LR unchanged when batch grows 64×"],
    follow: ["What changes if you train at 518 px?", "How would you detect that the data pipeline is the bottleneck?", "What if one node is 20% slower?"] },
  { id: "nan", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Mixed-precision (FP16) training of a segmentation model runs fine for a few thousand steps, then the loss becomes NaN. How do you debug it?",
    model: `<ul>
<li><b>Check the loss scaler:</b> log the loss scale and skipped steps. Dynamic scaling should skip steps with inf gradients; if the loss itself is NaN in the forward pass, scaling cannot help. A scale collapsing toward 1 signals persistent overflow.</li>
<li><b>Find where it starts:</b> enable anomaly detection or hooks that check activations and gradients for inf/NaN per layer; find the first layer producing them.</li>
<li><b>Typical FP16 culprits:</b> activations exceeding 65,504 (large logits, attention scores, unnormalized sums), log/exp of extreme values in a custom loss computed in FP16, division by small numbers (e.g. Dice loss denominator, normalization with tiny variance and a too-small epsilon in FP16), softmax not in FP32. Fix: run these ops in FP32 (autocast exclusions), increase epsilons, clamp logits.</li>
<li><b>Optimization causes that FP16 exposes:</b> learning rate too high after warmup, missing gradient clipping, clipping applied before unscaling, exploding weight norms (no weight decay on some layers).</li>
<li><b>Data:</b> a corrupted image or label (NaN in input, all-ignore masks leading to 0/0 in mean loss).</li>
<li><b>Quick test:</b> switch to BF16 or FP32 from the last good checkpoint; if it trains, the issue is range; if not, it is optimization or data.</li>
</ul>`,
    must: ["Check loss scaler / skipped steps", "Localize first inf/NaN layer", "FP16-sensitive ops (overflow, small denominators) moved to FP32"],
    nice: ["Data corruption / 0/0 losses", "Learning rate and clipping checks"],
    senior: ["BF16/FP32 A/B from checkpoint to separate causes", "Clipping-before-unscale bug"],
    flags: ["Just lowers learning rate without diagnosis", "Disables mixed precision permanently without finding cause"],
    follow: ["How does dynamic loss scaling decide the scale?", "Why is softmax kept in FP32?", "How would you handle a Dice loss in FP16?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the linear scaling rule for SGD and explain when and why it fails.",
    model: `<p>k steps of SGD with batch size n and rate \\(\\eta\\):</p>
<p>\\[ w_{t+k} = w_t - \\eta\\,\\frac1n \\sum_{j \\lt k} \\sum_{x \\in B_j} \\nabla \\ell(x, w_{t+j}). \\]</p>
<p>One step with batch \\(\\cup_j B_j\\) (size kn) and rate \\(\\hat\\eta\\):</p>
<p>\\[ \\hat w_{t+1} = w_t - \\hat\\eta\\,\\frac{1}{kn} \\sum_{j} \\sum_{x \\in B_j} \\nabla \\ell(x, w_t). \\]</p>
<p>If \\(\\nabla \\ell(x, w_{t+j}) \\approx \\nabla \\ell(x, w_t)\\) for \\(j \\lt k\\), the updates are equal when \\(\\hat\\eta = k\\eta\\).</p>
<p><b>Noise view:</b> the update's noise covariance per step is \\(\\eta^2 \\Sigma / B\\); per unit learning-rate "time" the noise temperature is \\(\\eta/B\\), so scaling both by k preserves the SDE approximation of SGD.</p>
<p><b>When it fails:</b></p>
<ul>
<li><b>Early training:</b> gradients change fast, the approximation is poor; large steps diverge → gradual warmup.</li>
<li><b>Very large k:</b> one step stands in for many, over which curvature and gradients change; also the maximum stable step size is bounded by curvature (\\(\\eta \\lt 2/\\lambda_{\\max}\\)) regardless of batch. ImageNet ResNet-50 broke beyond ~8K.</li>
<li><b>Above the critical batch size:</b> noise is no longer the bottleneck, so more samples per step stop helping.</li>
<li><b>Different layers need different rates:</b> the ratio \\(\\lVert w\\rVert/\\lVert \\nabla w\\rVert\\) varies across layers → LARS/LAMB.</li>
<li><b>Adaptive optimizers:</b> Adam normalizes gradient scale, so square-root scaling is often closer.</li>
</ul>`,
    must: ["k small steps vs one big step derivation", "Assumption: gradients nearly constant", "Failure early (warmup) and at large batch"],
    nice: ["Noise-scale / SDE argument", "Curvature stability bound"],
    senior: ["Critical batch size / diminishing returns", "LARS/LAMB and Adam square-root rule"],
    flags: ["States the rule without justification", "Claims it holds for any batch size"],
    follow: ["Why is the rule different for Adam?", "How would you choose the warmup length?", "What is the gradient noise scale and how is it estimated?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare data parallelism, ZeRO/FSDP, tensor parallelism, pipeline parallelism, gradient accumulation and activation checkpointing. What problem does each solve, and what does it cost?",
    model: `<ul>
<li><b>Data parallelism (DDP):</b> replicate model, split batch; solves throughput. Cost: one gradient all-reduce per step (2(N−1)/N · S), full model states on every GPU, large global batch requires LR scaling.</li>
<li><b>ZeRO/FSDP:</b> shard optimizer states, gradients, weights across data-parallel ranks; solves model-state memory. Cost: stages 1–2 none extra over DDP; stage 3 ~1.5× communication and more complex checkpointing; latency-sensitive with small layers.</li>
<li><b>Tensor parallelism:</b> split individual layers' matrices; solves layers too big for one GPU and reduces activation memory per GPU. Cost: communication inside every layer (all-reduce of activations), needs fast intra-node links; typically ≤ 8-way.</li>
<li><b>Pipeline parallelism:</b> split layers into stages on different GPUs, stream micro-batches; solves very deep models across nodes with less bandwidth. Cost: pipeline bubbles (idle fraction ≈ (stages−1)/(micro-batches+stages−1)), activation stashing, load balancing.</li>
<li><b>Gradient accumulation:</b> larger effective batch without memory; solves batch-size targets on few GPUs. Cost: k× more time per step; not equivalent for BN and in-batch negatives.</li>
<li><b>Activation checkpointing:</b> recompute activations; solves activation memory (high resolution, long sequences). Cost: ~30% extra compute.</li>
</ul>
<p><b>Typical vision practice:</b> DDP + mixed precision for CNNs and ViT-B/L; add checkpointing for high resolution; FSDP for billion-parameter backbones; tensor/pipeline parallelism mainly for the largest multimodal models.</p>`,
    must: ["Correct problem each solves", "Main cost of each", "Accumulation/BN or negatives caveat"],
    nice: ["Communication patterns (all-reduce vs gather vs activations)", "Pipeline bubble"],
    senior: ["Combination strategy by model size", "Interconnect constraints (intra vs inter-node)"],
    flags: ["Confuses ZeRO with model parallelism changing the math", "Says accumulation is always equivalent to a big batch"],
    follow: ["How does FSDP overlap communication?", "How big is the pipeline bubble with 4 stages and 16 micro-batches?", "When would you choose tensor over pipeline parallelism?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l07",
  setup() {
    Fp.init(); Mem.init();
    Course.onTheme(() => { Fp.render(); Mem.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
