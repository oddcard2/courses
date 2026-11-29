/* Lesson 10.4 · Data-efficient ViTs */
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
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
function softmax(z, t) { const s = z.map(v => v / (t || 1)), m = Math.max(...s), e = s.map(v => Math.exp(v - m)), S = e.reduce((a, b) => a + b, 0); return e.map(v => v / S); }

/* ================= distillation losses ================= */
const Kd = (function () {
  const CL = ["cat", "dog", "fox", "car", "plane"], Y = 0;
  const SC = [
    { name: "Teacher agrees with the label", t: [4.0, 2.0, 1.2, -1.0, -2.0], s: [1.0, 1.5, 0.5, 0.0, 0.0] },
    { name: "Crop shows mostly the dog", t: [1.5, 4.0, 0.8, -1.0, -2.0], s: [1.0, 1.5, 0.5, 0.0, 0.0] },
    { name: "Teacher unsure (cat or fox)", t: [2.2, 0.5, 2.0, -1.0, -2.0], s: [1.0, 1.5, 0.5, 0.0, 0.0] }
  ];
  let sc = 0;
  const ce = (z, y) => -Math.log(softmax(z)[y]);
  function compute(k, tau, lam) {
    const { t, s } = SC[k], pt = softmax(t, tau), ps = softmax(s, tau), pt1 = softmax(t), ps1 = softmax(s);
    let kl = 0; for (let i = 0; i < 5; i++) kl += pt[i] * Math.log(pt[i] / ps[i]);
    const yt = pt1.indexOf(Math.max(...pt1)), L_ce = ce(s, Y), L_kd = tau * tau * kl, L_hard = ce(s, yt);
    const soft = (1 - lam) * L_ce + lam * L_kd, hard = 0.5 * L_ce + 0.5 * L_hard;
    const gCE = ps1.map((p, i) => p - (i === Y ? 1 : 0)), gKD = ps.map((p, i) => tau * (p - pt[i]));
    const gSoft = gCE.map((g, i) => (1 - lam) * g + lam * gKD[i]);
    return { pt, ps, pt1, ps1, yt, L_ce, L_kd, L_hard, soft, hard, gSoft, gCE, gKD };
  }
  function render() {
    const tau = +$("#kdT").value, lam = +$("#kdL").value; $("#kdTOut").textContent = tau.toFixed(1); $("#kdLOut").textContent = lam.toFixed(2);
    const R = compute(sc, tau, lam);
    const svg = $("#svgKd"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const panels = [["teacher, τ = " + tau.toFixed(1), R.pt, PAL[1], 0, 1], ["student, τ = " + tau.toFixed(1), R.ps, PAL[0], 0, 1], ["gradient on student logits", R.gSoft, PAL[3], -1, 1]];
    panels.forEach(([title, vals, col, lo, hi], k) => {
      const X0 = 20 + k * 222, W = 200, Y0 = 34, H = 150, y = v => Y0 + H * (hi - v) / (hi - lo), bw = W / 5;
      svgEl("rect", { x: X0, y: Y0, width: W, height: H, fill: "none", stroke: line }, svg);
      svgEl("line", { x1: X0, x2: X0 + W, y1: y(0), y2: y(0), stroke: line }, svg);
      txt(svg, { x: X0, y: 22, "font-size": 11, fill: mu }, title);
      vals.forEach((v, i) => { const top = Math.min(y(v), y(0)), h = Math.abs(y(v) - y(0));
        svgEl("rect", { x: X0 + i * bw + 5, y: top, width: bw - 10, height: Math.max(1, h), fill: col, opacity: i === Y ? 0.95 : 0.6 }, svg);
        txt(svg, { x: X0 + i * bw + bw / 2, y: Y0 + H + 14, "text-anchor": "middle", "font-size": 10, fill: i === Y ? ink : mu, "font-weight": i === Y ? 700 : 400 }, CL[i]);
        txt(svg, { x: X0 + i * bw + bw / 2, y: v >= 0 ? top - 4 : top + h + 11, "text-anchor": "middle", "font-size": 9, fill: mu }, v.toFixed(2)); });
    });
    txt(svg, { x: 20, y: 222, "font-size": 10, fill: mu }, "label: cat (bold). Negative gradient pushes the student's logit up; descent moves logits against these bars.");
    $("#kdRes").innerHTML = resCells([
      ["Teacher's top class", CL[R.yt], R.yt === Y ? "agrees with the label" : "disagrees with the label"],
      ["Cross-entropy with the label", R.L_ce.toFixed(3), "student vs ground truth"],
      ["Soft distillation", R.soft.toFixed(3), `(1 − λ)·CE + λ·τ²·KL, KL term ${R.L_kd.toFixed(3)}`],
      ["Hard distillation", R.hard.toFixed(3), `½·CE(label) + ½·CE(teacher's ${CL[R.yt]})`]
    ]);
    return R;
  }
  function init() { segInit("kdS", sc, v => { sc = v; render(); }); ["#kdT", "#kdL"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, compute };
})();

/* ================= Mixup and CutMix ================= */
const Mx = (function () {
  const S = 48;
  let mode = 1, draw = 0;
  function gamma(r, g, a) { if (a < 1) { const u = r(); return gamma(r, g, a + 1) * Math.pow(u, 1 / a); } const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) { let x, v; do { x = g(); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = r(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; } }
  function beta(r, g, a) { const x = gamma(r, g, a), y = gamma(r, g, a); return x / (x + y); }
  const A = (x, y) => { const d = Math.hypot(x - 20, y - 24); return d < 13 ? [235, 150, 60] : [200, 225, 205]; };
  const B = (x, y) => { const car = y > 22 && y < 34 && x > 8 && x < 42, wheel = (Math.hypot(x - 15, y - 35) < 5) || (Math.hypot(x - 35, y - 35) < 5);
    return wheel ? [40, 40, 40] : car ? [60, 100, 210] : [215, 215, 225]; };
  function sample(alpha, k) {
    const r = mulberry32(1000 * Math.round(alpha * 100) + k), g = gaussFrom(r), lam = beta(r, g, alpha);
    const cw = Math.round(S * Math.sqrt(1 - lam)), cx = Math.floor(r() * S), cy = Math.floor(r() * S);
    const x0 = Math.max(0, cx - (cw >> 1)), x1 = Math.min(S, cx + (cw >> 1)), y0 = Math.max(0, cy - (cw >> 1)), y1 = Math.min(S, cy + (cw >> 1));
    const area = (x1 - x0) * (y1 - y0) / (S * S);
    return { lam, box: [x0, y0, x1, y1], lamCut: 1 - area };
  }
  function hist(alpha) { const r = mulberry32(7 + Math.round(alpha * 100)), g = gaussFrom(r), H = new Array(20).fill(0); let mid = 0;
    for (let i = 0; i < 4000; i++) { const l = beta(r, g, alpha); H[Math.min(19, Math.floor(l * 20))]++; if (l > 0.2 && l < 0.8) mid++; } return { H, mid: mid / 4000 }; }
  function render() {
    const alpha = +$("#mxA").value; $("#mxAOut").textContent = alpha.toFixed(1);
    const R = sample(alpha, draw), Hs = hist(alpha), lamEff = mode ? R.lamCut : R.lam;
    const svg = $("#svgMx"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const P = 3, Y0 = 30;
    const inBox = (x, y) => x >= R.box[0] && x < R.box[2] && y >= R.box[1] && y < R.box[3];
    const mix = (x, y) => { const a = A(x, y), b = B(x, y); if (mode) return inBox(x, y) ? b : a; return a.map((v, i) => R.lam * v + (1 - R.lam) * b[i]); };
    [[A, "image A: fox", 14], [B, "image B: car", 174], [mix, mode ? "CutMix" : "Mixup", 334]].forEach(([fn, lab, x]) => {
      svgEl("image", { x, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (i, j) => { const c = fn(i, j); return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), 255]; }), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      svgEl("rect", { x, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg);
      txt(svg, { x, y: 22, "font-size": 11, fill: mu }, lab); });
    if (mode) svgEl("rect", { x: 334 + R.box[0] * P, y: Y0 + R.box[1] * P, width: (R.box[2] - R.box[0]) * P, height: (R.box[3] - R.box[1]) * P, fill: "none", stroke: ink, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: 334, y: Y0 + S * P + 16, "font-size": 11, fill: ink }, `label: ${lamEff.toFixed(2)} fox + ${(1 - lamEff).toFixed(2)} car`);
    /* histogram of lambda */
    const HX = 500, HW = 160, HY = 30, HH = 120, mx = Math.max(...Hs.H);
    svgEl("rect", { x: HX, y: HY, width: HW, height: HH, fill: "none", stroke: line }, svg);
    Hs.H.forEach((c, i) => svgEl("rect", { x: HX + i * HW / 20 + 0.5, y: HY + HH - HH * c / mx, width: HW / 20 - 1, height: HH * c / mx, fill: PAL[0], opacity: 0.75 }, svg));
    svgEl("line", { x1: HX + HW * R.lam, x2: HX + HW * R.lam, y1: HY, y2: HY + HH, stroke: PAL[3], "stroke-width": 2 }, svg);
    txt(svg, { x: HX, y: 22, "font-size": 11, fill: mu }, `λ ~ Beta(${alpha.toFixed(1)}, ${alpha.toFixed(1)})`);
    [0, 0.5, 1].forEach(v => txt(svg, { x: HX + HW * v, y: HY + HH + 13, "text-anchor": "middle", "font-size": 10, fill: mu }, String(v)));
    txt(svg, { x: HX, y: HY + HH + 30, "font-size": 10, fill: mu }, "red: this draw");
    $("#mxRes").innerHTML = resCells([
      ["λ drawn", R.lam.toFixed(3), `draw #${draw + 1}`],
      ["Label weight on A", lamEff.toFixed(3), mode ? "1 − pasted area after clipping the box" : "same as λ"],
      ["Draws with 0.2 < λ < 0.8", (100 * Hs.mid).toFixed(0) + "%", "of 4,000 samples: strongly mixed examples"],
      ["Mode", mode ? "CutMix" : "Mixup", mode ? "paste a box from B; keeps local statistics" : "blend whole images pixel by pixel"]
    ]);
    return { R, Hs, lamEff };
  }
  function init() { segInit("mxM", mode, v => { mode = v; render(); }); $("#mxA").addEventListener("input", render); $("#mxN").addEventListener("click", () => { draw++; render(); }); render(); }
  return { init, render, sample, hist };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["DeiT", "ViT trained on ImageNet-1k only: DeiT-Ti 72.2%, S 79.8%, B 81.8% (300 epochs, 224 px). DeiT-B: 53 h on one 8-GPU node."],
  ["Recipe", "AdamW (lr 5e-4 × batch/512, wd 0.05), warm-up + cosine, RandAugment, Mixup 0.8, CutMix 1.0, random erasing, label smoothing, stochastic depth, repeated augmentation."],
  ["Distillation token", "Extra learned token like [CLS]; its output is trained to match the teacher; at test time average both heads."],
  ["Soft distillation", "(1 − λ)·CE(z_s, y) + λ·τ²·KL(softmax(z_t/τ) ‖ softmax(z_s/τ))."],
  ["Hard distillation", "½·CE(cls head, y) + ½·CE(dist head, argmax teacher). Worked better than soft in DeiT."],
  ["Teacher choice", "A ConvNet teacher (RegNetY-16GF, 82.9%) beat a transformer teacher: it passes on convolutional inductive bias."],
  ["Distilled DeiT-B", "83.4% at 224 px; up to 85.2% with longer training and 384 px fine-tuning."],
  ["Mixup / CutMix", "Mix two images (blend or paste a box) and their labels with λ ~ Beta(α, α); CutMix weight = 1 − box area."],
  ["Stochastic depth", "Drop whole residual branches per sample during training, with rate increasing with depth."],
  ["AugReg", "Augmentation + regularization can be worth about 10× more pretraining data for ViTs (Steiner et al.)."],
  ["Later recipes", "CaiT (LayerScale, class-attention), DeiT III (3-Augment, BCE loss, simple random crop), token labeling."],
  ["Patient teachers", "Function matching: same augmented view to teacher and student, long schedules (Beyer et al. 2022)."]
];

/* ================= questions ================= */
const QS = [
  { id: "kdgrad", type: "numeric", diff: 2,
    stem: "<p>Soft distillation with temperature τ uses τ²·KL(p<sub>t</sub><sup>τ</sup> ‖ p<sub>s</sub><sup>τ</sup>). The gradient of this term with respect to a student logit z<sub>i</sub> is τ(p<sub>s,i</sub><sup>τ</sup> − p<sub>t,i</sub><sup>τ</sup>). For τ = 3, p<sub>s,i</sub><sup>τ</sup> = 0.30 and p<sub>t,i</sub><sup>τ</sup> = 0.45, what is it?</p>",
    answer: -0.45, tol: 0.005, unit: "",
    mistakes: { "-0.15": "Multiply by τ = 3.", "-1.35": "The gradient carries τ, not τ²: the τ² factor cancels one 1/τ from the softmax derivative.", "0.45": "Sign: p_s − p_t = −0.15, so the gradient is negative and descent raises z_i." },
    explain: "τ(0.30 − 0.45) = −0.45. The τ² factor keeps gradient magnitudes comparable across temperatures." },
  { id: "why2", type: "single", diff: 1,
    stem: "<p>Why multiply the soft distillation term by τ²?</p>",
    options: [
      ["To make the loss non-negative", "KL is already non-negative."],
      ["Softened gradients scale like 1/τ² (for logits near their mean), so τ² keeps the distillation term's gradient magnitude roughly independent of the temperature when it is mixed with cross-entropy", "Correct (Hinton et al., 2015)."],
      ["To sharpen the teacher", "Higher τ softens."],
      ["To convert nats to bits", "No."]
    ], correct: [1],
    explain: "Without it, changing τ silently changes the effective weight λ." },
  { id: "token", type: "single", diff: 1,
    stem: "<p>What is DeiT's distillation token?</p>",
    options: [
      ["A copy of the class token", "It is separately learned and ends up different."],
      ["An extra learned token appended to the sequence that interacts with patches through attention; its output feeds a separate head trained to predict the teacher's label, and at test time the two heads' predictions are averaged", "Correct."],
      ["A token containing the teacher's logits as input", "The teacher only provides targets."],
      ["A special position embedding", "No."]
    ], correct: [1],
    explain: "The class and distillation tokens converge to different representations (cosine similarity around 0.93 at the last layer in the paper)." },
  { id: "hard", type: "single", diff: 2,
    stem: "<p>Why can hard-label distillation help even when the teacher is less accurate than the ground truth?</p>",
    options: [
      ["The teacher's labels are always correct.", "No."],
      ["Aggressive augmentation (random crops, CutMix) can remove or change the object; the teacher sees the augmented image and gives a label that matches it, correcting labels that augmentation made wrong", "Correct."],
      ["It reduces training cost.", "It adds a teacher forward pass."],
      ["It removes the need for augmentation.", "No."]
    ], correct: [1],
    explain: "DeiT found hard distillation better than soft distillation with its training setup." },
  { id: "teach", type: "single", diff: 2,
    stem: "<p>DeiT reported that a ConvNet teacher (RegNetY-16GF) produced a better student than a stronger transformer teacher. The most common explanation is:</p>",
    options: [
      ["ConvNets are always more accurate.", "Not the case."],
      ["The student inherits some of the ConvNet's inductive bias (locality, translation equivariance) through the teacher's predictions on augmented images", "Correct."],
      ["Transformers cannot be teachers.", "They can."],
      ["RegNet uses the same patch size.", "No."]
    ], correct: [1],
    explain: "Distillation transfers how a model generalizes, not only its accuracy." },
  { id: "cutmix", type: "numeric", diff: 1,
    stem: "<p>CutMix pastes a 112 × 112 box from image B into a 224 × 224 image A. What label weight does image A get?</p>",
    answer: 0.75, tol: 0.001, unit: "",
    mistakes: { 0.5: "The box covers a quarter of the area, not half.", 0.25: "That is B's weight." },
    explain: "Box area 112² / 224² = 0.25, so the label is 0.75·A + 0.25·B." },
  { id: "beta", type: "single", diff: 2,
    stem: "<p>Mixup samples λ ~ Beta(α, α). What happens when α is small (e.g. 0.2) versus α = 1?</p>",
    options: [
      ["Small α gives λ near 0.5 most of the time.", "That is large α."],
      ["Small α puts most mass near 0 and 1, so most samples are close to one of the two images; α = 1 is uniform on [0, 1]", "Correct."],
      ["α only affects CutMix.", "Both use it."],
      ["α = 1 disables mixing.", "It is uniform mixing."]
    ], correct: [1],
    explain: "DeiT uses Mixup α = 0.8 and CutMix α = 1.0, switching between them per batch." },
  { id: "sd", type: "numeric", diff: 2,
    stem: "<p>Stochastic depth with a linear schedule: the drop probability rises linearly from 0 for the first block to 0.1 for the last of 12 blocks, p<sub>ℓ</sub> = 0.1·(ℓ − 1)/11. What is the expected number of active blocks per sample?</p>",
    answer: 11.4, tol: 0.01, unit: "",
    mistakes: { 10.8: "That uses 0.1 for every block.", 12: "Some blocks are dropped: subtract the sum of drop probabilities, 0.6." },
    explain: "Σ(1 − p_ℓ) = 12 − 0.1·(0 + 1 + … + 11)/11 = 12 − 0.6 = 11.4." },
  { id: "recipe", type: "multi", diff: 2,
    stem: "<p>Which belong to the DeiT training recipe? Select all that apply.</p>",
    options: [
      ["AdamW with weight decay 0.05", "Correct."],
      ["Mixup and CutMix", "Correct."],
      ["Stochastic depth", "Correct."],
      ["Batch normalization in the MLP", "ViTs use LayerNorm."],
      ["Dropout 0.5 in attention", "DeiT uses no dropout."],
      ["Repeated augmentation", "Correct."]
    ], correct: [0, 1, 2, 5],
    explain: "Removing strong augmentation or stochastic depth caused large drops in the paper's ablations." },
  { id: "aug10", type: "single", diff: 2,
    stem: "<p>\"How to Train Your ViT\" (AugReg) studied augmentation and regularization versus data size. Which conclusion did it reach?</p>",
    options: [
      ["Augmentation never helps ViTs.", "No."],
      ["The right augmentation and regularization can match a model trained on about ten times more data, but with enough data and compute pretraining on more data is still better", "Correct."],
      ["Regularization should always be maximal.", "Too much hurts on large data."],
      ["Fine-tuning is unnecessary.", "No."]
    ], correct: [1],
    explain: "Their recommendation for transfer: start from models pretrained on more data rather than heavier augmentation on less." },
  { id: "dist384", type: "single", diff: 2,
    stem: "<p>DeiT-B without distillation reaches 81.8% at 224 px. Which change gave the best reported ImageNet-1k-only result, about 85.2%?</p>",
    options: [
      ["Removing augmentation", "Hurts."],
      ["Distillation from a ConvNet teacher, longer training and fine-tuning at 384 px", "Correct."],
      ["Smaller patches only", "Not the reported change."],
      ["A larger batch size only", "No."]
    ], correct: [1],
    explain: "At 224 px and 300 epochs the distilled DeiT-B reaches 83.4%." },
  { id: "ls", type: "numeric", diff: 1,
    stem: "<p>Label smoothing ε = 0.1 with 1,000 classes. What is the target probability of the correct class? (four decimals)</p>",
    answer: 0.9001, tol: 0.00005, unit: "",
    mistakes: { 0.9: "The smoothing mass ε/K is spread over all classes, including the correct one.", 0.1: "That is ε." },
    explain: "1 − ε + ε/K = 0.9 + 0.0001 = 0.9001; every other class gets 0.0001." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This knowledge-distillation loss makes the student worse as τ increases. What is wrong?</p><pre>T = 4.0\np_t = F.softmax(t_logits / T, dim=-1)\nlog_p_s = F.log_softmax(s_logits / T, dim=-1)\nkd = F.kl_div(log_p_s, p_t, reduction='batchmean')\nloss = 0.5 * F.cross_entropy(s_logits, y) + 0.5 * kd</pre>",
    options: [
      ["kl_div arguments are reversed.", "PyTorch expects log-probabilities of the student first; this is correct."],
      ["The KD term is not multiplied by T², so its gradients shrink by about 1/T² and the effective weight of distillation drops as T grows", "Correct."],
      ["The teacher should use log_softmax.", "kl_div takes target probabilities."],
      ["Cross-entropy should also use T.", "The hard-label term uses T = 1."]
    ], correct: [1],
    explain: "kd = T * T * F.kl_div(...). Also detach the teacher logits or compute them under no_grad." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Knowledge distillation (Hinton et al.)", "Mixup", "CutMix", "DeiT", "DeiT III"],
    start: [3, 0, 4, 2, 1],
    explain: "2015 → 2017 → 2019 → 2020 → 2022." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "recipe", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how DeiT trained a ViT competitively on ImageNet-1k alone. Which ingredients mattered and why?",
    model: `<ul>
<li><b>Problem:</b> ViT's weak inductive bias overfits 1.28 M images with a plain recipe.</li>
<li><b>Augmentation:</b> RandAugment, Mixup, CutMix, random erasing, repeated augmentation: effectively more and harder data; label mixing regularizes the classifier.</li>
<li><b>Regularization:</b> stochastic depth, label smoothing, weight decay 0.05; no dropout.</li>
<li><b>Optimization:</b> AdamW, warm-up, cosine decay, lr scaled with batch size; 300 epochs.</li>
<li><b>Distillation:</b> a distillation token trained to match a ConvNet teacher's hard labels; transfers inductive bias and corrects augmentation-induced label errors; DeiT-B 81.8% → 83.4% at 224 px, up to 85.2% with 384 px and longer training.</li>
<li><b>Result:</b> ViTs trained in about 2–3 days on one 8-GPU node, opening them to everyone without JFT.</li>
</ul>`,
    must: ["Augmentation and regularization", "Optimizer recipe", "Distillation token and teacher"],
    nice: ["Hard vs soft distillation", "Numbers"],
    senior: ["Why ConvNet teacher", "Relation to AugReg findings"],
    flags: ["Says DeiT changed the architecture substantially", "Ignores augmentation"],
    follow: ["Would you use distillation today with strong pretrained weights?", "What is repeated augmentation?", "What did DeiT III change?"] },
  { id: "kd", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the gradient of the soft distillation loss with respect to the student logits and explain the τ² factor. Contrast with hard-label distillation.",
    model: `<ul>
<li>L_KD = τ² Σ_i p_t,i log(p_t,i / p_s,i) with p = softmax(z/τ).</li>
<li>∂(−Σ p_t,i log p_s,i)/∂z_s,j = (p_s,j − p_t,j)/τ (softmax derivative with 1/τ). The entropy of p_t has no student dependence. Hence ∂L_KD/∂z_s,j = τ(p_s,j − p_t,j).</li>
<li><b>τ² factor:</b> for large τ, p ≈ 1/K + (z − z̄)/(Kτ), so p_s − p_t ≈ (z_s − z_t)/(Kτ) and the gradient ≈ (z_s − z_t)/K: independent of τ, i.e. matching logits (Hinton's limit); without τ² it would scale as 1/τ².</li>
<li><b>Hard:</b> CE with ŷ_t = argmax teacher; no temperature; gradient p_s − onehot(ŷ_t); discards dark knowledge but robust to miscalibrated teachers and corrects augmentation-induced label errors.</li>
</ul>`,
    must: ["Correct gradient", "τ² reasoning", "Hard-label contrast"],
    nice: ["High-temperature logit-matching limit", "Dark knowledge"],
    senior: ["When soft vs hard works better", "Teacher calibration"],
    flags: ["Wrong sign or scale", "Forgets the 1/τ in softmax derivative"],
    follow: ["What if the teacher is miscalibrated?", "How does function matching differ?", "How do you distill detectors?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You reproduce DeiT-S and get 74% instead of 79.8%. What do you check?",
    model: `<ul>
<li><b>Recipe parity:</b> learning rate scaled with effective batch size; warm-up; weight decay excluded from norms/biases/position embeddings/tokens; 300 epochs; cosine schedule.</li>
<li><b>Augmentations:</b> RandAugment parameters, Mixup/CutMix probabilities and α, label handling with mixed targets (soft-target loss), random erasing, repeated augmentation with correct sampler.</li>
<li><b>Regularization:</b> stochastic depth rate; no dropout; label smoothing interaction with Mixup.</li>
<li><b>Data:</b> resize/crop at evaluation (resize 256 → center crop 224, or crop ratio 0.875), interpolation mode, normalization constants.</li>
<li><b>Numerics:</b> mixed-precision stability, gradient clipping, EMA if used.</li>
<li><b>Method:</b> compare against the official config line by line; run a short ablation removing one change at a time.</li>
</ul>`,
    must: ["LR scaling and schedule", "Augmentation details", "Evaluation preprocessing"],
    nice: ["Weight-decay exclusions", "Repeated augmentation sampler"],
    senior: ["Systematic diff against reference", "Ablation strategy"],
    flags: ["Blames randomness", "Changes architecture first"],
    follow: ["How sensitive is ViT to LR?", "Why exclude position embeddings from weight decay?", "How does crop ratio at test affect accuracy?"] },
  { id: "sys", code: "S", label: "System design", diff: 2,
    prompt: "You need a small ViT (≤ 25 M params) for an edge device, trained on 300k labeled images of a specialized domain, with a large ConvNet already in production. Design the training plan.",
    model: `<ul>
<li><b>Initialization:</b> start from public pretrained small ViT (ImageNet-21k or self-supervised DINOv2-S); continue self-supervised pretraining on unlabeled domain images if available.</li>
<li><b>Recipe:</b> DeiT/AugReg-style augmentation tuned to the domain (avoid augmentations that destroy labels), stochastic depth, label smoothing, AdamW, layer-wise LR decay.</li>
<li><b>Distillation:</b> use the production ConvNet as teacher (hard or soft, distillation token or logit matching), consistent views and long schedules; possibly on extra unlabeled data.</li>
<li><b>Deployment:</b> resolution and token count for latency; quantization-aware fine-tuning; benchmark on device.</li>
<li><b>Evaluation:</b> compare against the ConvNet at equal latency; per-class and robustness checks.</li>
</ul>`,
    must: ["Pretrained initialization", "Recipe", "Distillation from the ConvNet"],
    nice: ["Unlabeled data use", "Deployment constraints"],
    senior: ["Equal-latency comparison", "Augmentation suitability for domain"],
    flags: ["Trains from scratch without pretraining", "Ignores latency"],
    follow: ["Hard or soft distillation here?", "How do you pick resolution?", "What if the teacher is biased?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l04",
  setup() {
    Kd.init(); Mx.init();
    Course.onTheme(() => { Kd.render(); Mx.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
