/* Lesson 4.2 · Optimizers and schedules */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

function rng(seed) {
  let a = seed >>> 0, spare = null;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
}

/* ================= optimizer race ================= */
const Race = (function () {
  const TH = 0.5, CT = Math.cos(TH), ST = Math.sin(TH);
  const FUNCS = [
    { name: "narrow valley", dom: [-3, 3, -2, 2], start: [-2.5, 1.6], min: 0,
      f: (x, y) => { const u = x * CT + y * ST, v = -x * ST + y * CT; return 0.5 * (u * u + 30 * v * v); },
      g: (x, y) => { const u = x * CT + y * ST, v = -x * ST + y * CT, gu = u, gv = 30 * v; return [gu * CT - gv * ST, gu * ST + gv * CT]; } },
    { name: "Rosenbrock", dom: [-2, 2, -1, 3], start: [-1.5, 2.2], min: 0,
      f: (x, y) => (1 - x) ** 2 + 20 * (y - x * x) ** 2,
      g: (x, y) => [-2 * (1 - x) - 80 * x * (y - x * x), 40 * (y - x * x)] },
    { name: "badly scaled", dom: [-3, 3, -2, 2], start: [-2.5, 1.6], min: 0,
      f: (x, y) => 0.5 * x * x + 50 * y * y,
      g: (x, y) => [x, 100 * y] }
  ];
  const OPTS = [["SGD", "--muted", true], ["Momentum", "--accent", true], ["Nesterov", "--good", false], ["RMSProp", "--hot", true], ["Adam", "--bad", true]];
  let fi = 0, start = null, heat = null, heatKey = "";
  function runOpt(k, F, lr, la, noise) {
    const r = rng(1234 + k), N = 200, path = [];
    let [x, y] = start; let vx = 0, vy = 0, sx = 0, sy = 0, mx = 0, my = 0, t = 0, div = false;
    const grad = (a, b) => { const g = F.g(a, b); return [g[0] + noise * r(), g[1] + noise * r()]; };
    path.push([x, y]);
    for (let i = 0; i < N; i++) {
      if (k === 0) { const [gx, gy] = grad(x, y); x -= lr * gx; y -= lr * gy; }
      else if (k === 1) { const [gx, gy] = grad(x, y); vx = 0.9 * vx + gx; vy = 0.9 * vy + gy; x -= lr * vx; y -= lr * vy; }
      else if (k === 2) { const [gx, gy] = grad(x - lr * 0.9 * vx, y - lr * 0.9 * vy); vx = 0.9 * vx + gx; vy = 0.9 * vy + gy; x -= lr * vx; y -= lr * vy; }
      else if (k === 3) { const [gx, gy] = grad(x, y); sx = 0.9 * sx + 0.1 * gx * gx; sy = 0.9 * sy + 0.1 * gy * gy; x -= la * gx / (Math.sqrt(sx) + 1e-8); y -= la * gy / (Math.sqrt(sy) + 1e-8); }
      else { const [gx, gy] = grad(x, y); t++; mx = 0.9 * mx + 0.1 * gx; my = 0.9 * my + 0.1 * gy; sx = 0.999 * sx + 0.001 * gx * gx; sy = 0.999 * sy + 0.001 * gy * gy; const c1 = 1 - Math.pow(0.9, t), c2 = 1 - Math.pow(0.999, t); x -= la * (mx / c1) / (Math.sqrt(sx / c2) + 1e-8); y -= la * (my / c1) / (Math.sqrt(sy / c2) + 1e-8); }
      if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 1e4 || Math.abs(y) > 1e4) { div = true; break; }
      path.push([x, y]);
    }
    return { path, div };
  }
  function drawHeat(cv, F) {
    const key = fi + "|" + css("--sunk") + css("--accent");
    if (key === heatKey && heat) { cv.getContext("2d").putImageData(heat, 0, 0); return; }
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, img = g.createImageData(W, H);
    const [a, b, c, d] = F.dom, base = hex(css("--sunk")), acc = hex(css("--accent"));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = a + (b - a) * i / W, y = d - (d - c) * j / H, v = Math.log10(F.f(x, y) - F.min + 1e-3);
      const lv = (v + 3) / 6, band = Math.abs((v * 2) % 1);
      const t = Math.max(0, Math.min(1, lv)) * 0.55 + (band < 0.06 ? 0.25 : 0);
      const o = 4 * (j * W + i);
      for (let q = 0; q < 3; q++) img.data[o + q] = base[q] + (acc[q] - base[q]) * t;
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0); heat = img; heatKey = key;
  }
  function hex(h) { h = h.trim(); if (h.startsWith("rgb")) return h.match(/\d+/g).slice(0, 3).map(Number); if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
  function render() {
    const F = FUNCS[fi]; if (!start) start = F.start.slice();
    const lr = Math.pow(10, +$("#orLr").value), la = Math.pow(10, +$("#orLa").value), noise = +$("#orNoise").value;
    $("#orLrOut").textContent = lr.toFixed(lr < 0.01 ? 4 : 3); $("#orLaOut").textContent = la.toFixed(la < 0.01 ? 4 : 3); $("#orNoiseOut").textContent = noise.toFixed(1);
    const cv = $("#orCv"), g = cv.getContext("2d"), W = cv.width, H = cv.height, [a, b, c, d] = F.dom;
    drawHeat(cv, F);
    const X = x => (x - a) / (b - a) * W, Y = y => (d - y) / (d - c) * H;
    const res = [];
    OPTS.forEach(([name, col], k) => {
      if (!$("#or_" + k).checked) return;
      const { path, div } = runOpt(k, F, lr, la, noise);
      g.strokeStyle = css(col); g.lineWidth = 2; g.beginPath();
      path.forEach(([x, y], i) => { const px = X(x), py = Y(y); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.stroke();
      const [ex, ey] = path[path.length - 1];
      g.fillStyle = css(col); g.beginPath(); g.arc(X(ex), Y(ey), 4.5, 0, 7); g.fill();
      let reach = -1; for (let i = 0; i < path.length; i++) if (F.f(path[i][0], path[i][1]) - F.min < 1e-3) { reach = i; break; }
      res.push(`<span style="color:${css(col)}">●</span> ${name}: ${div ? "<b>diverged</b>" : `loss <b>${(F.f(ex, ey) - F.min).toExponential(1)}</b>` + (reach >= 0 ? `, below 10⁻³ at step ${reach}` : "")}`);
    });
    g.fillStyle = css("--ink"); g.beginPath(); g.arc(X(start[0]), Y(start[1]), 5, 0, 7); g.fill();
    const mn = fi === 1 ? [1, 1] : [0, 0];
    g.strokeStyle = css("--ink"); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(mn[0]) - 6, Y(mn[1])); g.lineTo(X(mn[0]) + 6, Y(mn[1])); g.moveTo(X(mn[0]), Y(mn[1]) - 6); g.lineTo(X(mn[0]), Y(mn[1]) + 6); g.stroke();
    $("#orInfo").innerHTML = res.join(" · ") || "Select at least one optimizer.";
  }
  function init() {
    $("#orOpts").innerHTML = OPTS.map(([n, col, on], k) => `<label class="check"><input type="checkbox" id="or_${k}" ${on ? "checked" : ""}> <span style="color:var(${col})">●</span> ${n}</label>`).join("");
    OPTS.forEach((_, k) => $("#or_" + k).addEventListener("change", render));
    segInit("orF", fi, v => { fi = v; start = null; heat = null; render(); });
    ["orLr", "orLa", "orNoise"].forEach(id => $("#" + id).addEventListener("input", render));
    const cv = $("#orCv");
    cv.addEventListener("click", e => { const r = cv.getBoundingClientRect(), [a, b, c, d] = FUNCS[fi].dom; start = [a + (b - a) * (e.clientX - r.left) / r.width, d - (d - c) * (e.clientY - r.top) / r.height]; render(); });
    render();
  }
  return { init, render: () => { heat = null; render(); } };
})();

/* ================= schedules ================= */
const Sch = (function () {
  const NAMES = ["step", "cosine", "warmup + cosine", "one-cycle", "SGDR", "linear"];
  let sel = 2;
  function lrAt(k, t, E, Wu) {
    switch (k) {
      case 0: return t < E / 3 ? 1 : t < 2 * E / 3 ? 0.1 : t < 8 * E / 9 ? 0.01 : 0.001;
      case 1: return 0.5 * (1 + Math.cos(Math.PI * t / E));
      case 2: return t < Wu ? t / Math.max(Wu, 1e-9) : 0.5 * (1 + Math.cos(Math.PI * (t - Wu) / Math.max(E - Wu, 1e-9)));
      case 3: { const pk = 0.3 * E, lo = 1 / 25, fin = lo / 1e4; if (t < pk) return lo + (1 - lo) * 0.5 * (1 - Math.cos(Math.PI * t / pk)); return fin + (1 - fin) * 0.5 * (1 + Math.cos(Math.PI * (t - pk) / (E - pk))); }
      case 4: { let T = 10, s = 0; while (t >= s + T) { s += T; T *= 2; } return 0.5 * (1 + Math.cos(Math.PI * (t - s) / T)); }
      default: return 1 - t / E;
    }
  }
  function render() {
    const E = +$("#scE").value, Wu = Math.min(+$("#scW").value, E - 1);
    $("#scEOut").textContent = E; $("#scWOut").textContent = Wu;
    const svg = $("#svgSch"); svg.innerHTML = "";
    const x0 = 46, x1 = 664, y0 = 12, y1 = 210, X = t => x0 + t / E * (x1 - x0), Y = v => y1 - v * (y1 - y0);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = v; });
    for (let e = 0; e <= E; e += E <= 100 ? 10 : 50) { const t = svgEl("text", { x: X(e), y: y1 + 15, "text-anchor": "middle" }, svg); t.textContent = e; }
    const xl = svgEl("text", { x: x1, y: y1 + 32, "text-anchor": "end" }, svg); xl.textContent = "epoch";
    const cols = ["--muted", "--accent", "--hot", "--good", "--bad", "--ink"];
    const N = 600, stats = {};
    NAMES.forEach((n, k) => {
      let d = "", area = 0;
      for (let i = 0; i <= N; i++) { const t = i / N * E, v = lrAt(k, t, E, Wu); area += v; d += (i ? "L" : "M") + X(t).toFixed(1) + " " + Y(v).toFixed(1); }
      stats[k] = { area: area / (N + 1), mid: lrAt(k, E / 2, E, Wu), fin: lrAt(k, E * 0.999, E, Wu) };
      svgEl("path", { d, fill: "none", stroke: css(cols[k]), "stroke-width": k === sel ? 3 : 1.2, "stroke-opacity": k === sel ? 1 : 0.35 }, svg);
    });
    NAMES.forEach((n, k) => { const x = x0 + 8 + (k % 3) * 200, y = y1 + 32 + 0; if (k < 3) { svgEl("rect", { x, y: y - 8, width: 12, height: 4, fill: css(cols[k]) }, svg); const t = svgEl("text", { x: x + 16, y: y - 4, class: k === sel ? "ks-t" : "" }, svg); t.textContent = n; } });
    NAMES.forEach((n, k) => { if (k >= 3) { const x = x0 + 8 + (k % 3) * 200, y = y1 + 46; svgEl("rect", { x, y: y - 8, width: 12, height: 4, fill: css(cols[k]) }, svg); const t = svgEl("text", { x: x + 16, y: y - 4, class: k === sel ? "ks-t" : "" }, svg); t.textContent = n; } });
    const s = stats[sel];
    $("#scInfo").innerHTML = `<b>${NAMES[sel]}</b>: average learning rate <b>${s.area.toFixed(3)}</b> × peak · at mid-training <b>${s.mid.toFixed(3)}</b> · at the end <b>${s.fin.toExponential(1)}</b>` + (sel === 4 ? " · restarts at epochs 10, 30, 70, 150, …" : "") + (sel === 2 ? ` · ${Wu} warmup epochs` : "");
  }
  function init() {
    segInit("scS", sel, v => { sel = v; render(); });
    ["scE", "scW"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Momentum", "v ← μv + g; w ← w − ηv. μ = 0.9 gives effective step η/(1 − μ) = 10η along consistent directions."],
  ["Nesterov", "Evaluate the gradient at the look-ahead point w − ημv; corrects overshoot. Small but consistent gain."],
  ["Momentum on quadratics", "Convergence factor (κ−1)/(κ+1) for GD vs (√κ−1)/(√κ+1) with heavy ball: κ → √κ."],
  ["RMSProp", "s ← ρs + (1−ρ)g²; w ← w − ηg/(√s + ε). Per-parameter step sizes."],
  ["Adam", "m, v EMAs of g and g² (β₁ = 0.9, β₂ = 0.999); bias-correct by 1 − βᵗ; w ← w − η m̂/(√v̂ + ε). Default lr 10⁻³."],
  ["Bias correction", "E[m_t] = (1 − β₁ᵗ)E[g] because m₀ = 0. Matters most for v (1 − 0.999ᵗ is tiny early)."],
  ["AdamW", "Adam step plus separate w ← w − ηλw. With L2 in the loss, Adam divides the decay by √v̂ and under-regularizes active weights."],
  ["Typical recipes", "ResNet: SGD 0.9, lr 0.1 per 256 images, wd 1e-4, step or cosine. ViT/ConvNeXt: AdamW, lr ~1e-3 scaled, wd 0.05, warmup + cosine."],
  ["Cosine annealing", "η = η_min + ½(η_max − η_min)(1 + cos(πt/T)). Average LR = midpoint. SGDR restarts with T_mult."],
  ["Warmup", "Linear ramp over the first ~1–5% of training. High early curvature, large-batch scaling, noisy Adam v̂."],
  ["One-cycle", "Ramp up to a high peak (~30% of training), anneal far below the start; fast convergence in short budgets."],
  ["SGD vs Adam in vision", "Tuned SGD + momentum is strong for BN ResNets; AdamW is the default for transformers and many modern CNNs."]
];

/* ================= questions ================= */
const QS = [
  { id: "eff", type: "numeric", diff: 1,
    stem: "<p>With momentum μ = 0.9 and a gradient that stays constant, the steady-state step is how many times the plain SGD step with the same learning rate?</p>",
    answer: 10, tol: 0.01, unit: "×",
    mistakes: { 0.9: "That is μ itself. The velocity sums a geometric series: 1/(1 − μ).", 9: "1/(1 − 0.9) = 10, not 9." },
    explain: "v converges to g/(1 − μ) = 10g." },
  { id: "kappa", type: "single", diff: 2,
    stem: "<p>On a quadratic with condition number κ, how does the number of iterations to reach a given accuracy scale for gradient descent and for optimally tuned heavy-ball momentum?</p>",
    options: [
      ["Both scale with κ.", "Momentum improves the dependence."],
      ["Gradient descent with κ, momentum with √κ", "Correct."],
      ["Gradient descent with √κ, momentum with log κ", "No."],
      ["Neither depends on κ.", "Conditioning is the main factor for first-order methods."]
    ], correct: [1],
    explain: "Rates (κ − 1)/(κ + 1) vs (√κ − 1)/(√κ + 1)." },
  { id: "bias", type: "numeric", diff: 2,
    stem: "<p>Adam with β₂ = 0.999: without bias correction, the second-moment estimate after the first step is v₁ = 0.001·g₁². By what factor must it be divided to correct it?</p>",
    answer: 0.001, tol: 0.00001, unit: "",
    mistakes: { 0.999: "The correction divides by 1 − β₂ᵗ = 1 − 0.999 = 0.001.", 1000: "You divide v by 0.001, which multiplies it by 1000. The question asks for the divisor." },
    explain: "1 − β₂¹ = 0.001, so v̂₁ = v₁ / 0.001 = g₁²." },
  { id: "first", type: "single", diff: 2,
    stem: "<p>What is the size of Adam's very first update for a parameter (with bias correction, ε negligible)?</p>",
    options: [
      ["η times the gradient", "That is SGD."],
      ["η in magnitude, in the direction of −sign(g₁)", "Correct: m̂₁/√v̂₁ = g₁/|g₁|."],
      ["Zero, because m₀ = 0", "Bias correction removes this."],
      ["η/(1 − β₁)", "No."]
    ], correct: [1],
    explain: "Every coordinate moves by η at first, regardless of gradient scale, which is one reason for warmup." },
  { id: "adamw", type: "single", diff: 2,
    stem: "<p>With torch.optim.Adam(params, weight_decay=λ), how is weight decay applied, and why is that a problem?</p>",
    options: [
      ["It is decoupled; there is no problem.", "That is AdamW."],
      ["λw is added to the gradient before Adam's scaling, so it is divided by √v̂: weights with large gradients are barely decayed.", "Correct. Use AdamW for decoupled decay."],
      ["It is ignored by Adam.", "It is applied, just distorted."],
      ["It multiplies the learning rate by λ.", "No."]
    ], correct: [1],
    explain: "For SGD, L2 in the gradient and decoupled decay are equivalent; for Adam they are not." },
  { id: "cos", type: "numeric", diff: 1,
    stem: "<p>Cosine annealing from η_max = 0.1 to η_min = 0 over T = 100 epochs. What is the learning rate at epoch 25? Four decimals.</p>",
    answer: 0.0854, tol: 0.0005, unit: "",
    mistakes: { 0.075: "That is linear decay. Use ½·0.1·(1 + cos(π/4)).", 0.05: "That is the value at epoch 50.", 0.0146: "That is the value at epoch 75." },
    explain: "½ · 0.1 · (1 + cos(π · 25/100)) = 0.05 · (1 + 0.7071) ≈ 0.0854." },
  { id: "avg", type: "single", diff: 2,
    stem: "<p>What is the average learning rate over a full cosine schedule from η_max to 0?</p>",
    options: [
      ["η_max", "No."],
      ["η_max / 2, the same as linear decay", "Correct: the cosine term averages to zero."],
      ["η_max / π", "No."],
      ["η_max / 4", "No."]
    ], correct: [1],
    explain: "Cosine spends more time near the peak and near the end than linear decay, but the average is the same." },
  { id: "warm", type: "multi", diff: 2,
    stem: "<p>Which are valid reasons to use a learning-rate warmup? Select all that apply.</p>",
    options: [
      ["Loss curvature is often high at initialization, so large steps are unstable at first.", "Correct."],
      ["The linear scaling rule for large batches breaks down in the first iterations.", "Correct."],
      ["Adam's second-moment estimate is based on very few gradients early on.", "Correct."],
      ["Warmup reduces the total number of training steps needed by half.", "Not a general effect."]
    ], correct: [0, 1, 2],
    explain: "Warmup is cheap insurance against early divergence." },
  { id: "sgdr", type: "numeric", diff: 2,
    stem: "<p>SGDR with T₀ = 10 epochs and T_mult = 2. At which epoch does the third restart happen (the start of the fourth cycle)?</p>",
    answer: 70, tol: 0, unit: "epoch",
    mistakes: { 30: "That is the second restart (10 + 20).", 40: "The fourth cycle starts after cycles of 10, 20 and 40 epochs: 70.", 80: "Cycles are 10, 20, 40: cumulative 70." },
    explain: "Cycles of 10, 20, 40 → restarts at 10, 30, 70." },
  { id: "rec", type: "single", diff: 2,
    stem: "<p>Which optimizer setup is the most standard choice for training a Vision Transformer on ImageNet from scratch?</p>",
    options: [
      ["SGD without momentum, constant learning rate", "Far from standard."],
      ["AdamW with linear warmup, cosine decay and weight decay around 0.05", "Correct."],
      ["Adam with L2 regularization and step decay", "Possible but outdated."],
      ["RMSProp with no weight decay", "Not standard."]
    ], correct: [1],
    explain: "DeiT, Swin and ConvNeXt recipes all use AdamW with warmup and cosine decay." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>Training diverges in the first hundred iterations with this setup for a large-batch ResNet. What is the most likely fix?</p><pre>opt = torch.optim.SGD(model.parameters(), lr=3.2, momentum=0.9,\n                      weight_decay=1e-4)\nsched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=90 * steps_per_epoch)</pre>",
    options: [
      ["Use a smaller momentum.", "Not the main issue."],
      ["Add a linear warmup (e.g. 5 epochs from ~0.1 to 3.2) before the cosine decay.", "Correct. A learning rate scaled for batch 8K is unstable at the start."],
      ["Switch to Adam with lr=3.2.", "Adam with such a learning rate would be far worse."],
      ["Remove weight decay.", "Not the cause of early divergence."]
    ], correct: [1],
    explain: "Goyal et al. (2017): linear scaling needs a gradual warmup (lesson 4.7)." },
  { id: "noise", type: "single", diff: 2,
    stem: "<p>Why does momentum help with noisy mini-batch gradients?</p>",
    options: [
      ["It removes the noise completely.", "It reduces, not removes, it."],
      ["The velocity averages gradients over roughly 1/(1 − μ) steps, so random components partially cancel while the consistent direction accumulates.", "Correct."],
      ["It increases the batch size.", "No."],
      ["It makes the learning rate adaptive per parameter.", "That is RMSProp/Adam."]
    ], correct: [1],
    explain: "An exponential moving average with effective window ~10 steps at μ = 0.9." },
  { id: "gan", type: "single", diff: 3,
    stem: "<p>Many GAN implementations use Adam with β₁ = 0.5 instead of 0.9. What is the reasoning?</p>",
    options: [
      ["It speeds up convergence of the discriminator only.", "Applied to both players."],
      ["Less momentum reduces oscillation in the two-player game, where each player's optimum keeps moving.", "Correct."],
      ["β₁ = 0.5 disables bias correction.", "No."],
      ["It halves memory use.", "No."]
    ], correct: [1],
    explain: "Momentum assumes a fixed objective; in adversarial games it can amplify cycling." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Polyak's heavy-ball momentum", "Nesterov's accelerated gradient", "AdaGrad", "Adam", "AdamW (decoupled weight decay)"],
    start: [2, 4, 0, 3, 1],
    explain: "1964 → 1983 → 2011 → 2014 → 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "adam", code: "M", label: "Derivation", diff: 2,
    prompt: "Write Adam's update rule, derive why bias correction is needed, and explain how AdamW differs from Adam with L2 regularization.",
    model: `<p><b>Adam:</b> \\(m_t = \\beta_1 m_{t-1} + (1-\\beta_1)g_t\\), \\(v_t = \\beta_2 v_{t-1} + (1-\\beta_2)g_t^2\\), \\(\\hat m_t = m_t/(1-\\beta_1^t)\\), \\(\\hat v_t = v_t/(1-\\beta_2^t)\\), \\(w_t = w_{t-1} - \\eta\\,\\hat m_t/(\\sqrt{\\hat v_t}+\\epsilon)\\). Defaults \\(\\eta = 10^{-3}\\), \\(\\beta_1 = 0.9\\), \\(\\beta_2 = 0.999\\), \\(\\epsilon = 10^{-8}\\).</p>
<p><b>Bias correction:</b> with \\(m_0 = 0\\), \\(m_t = (1-\\beta_1)\\sum_{i\\le t}\\beta_1^{t-i}g_i\\), so for stationary gradients \\(\\mathbb{E}[m_t] = (1-\\beta_1^t)\\mathbb{E}[g]\\). The same holds for \\(v_t\\) with \\(\\beta_2\\). Without correction, early \\(v\\) is tiny (\\(1-0.999^{t}\\) ≈ 0.001 at \\(t = 1\\)), so steps would be huge; dividing by \\(1-\\beta^t\\) makes the estimates unbiased. First step: \\(\\eta\\,\\text{sign}(g_1)\\).</p>
<p><b>Adam + L2:</b> gradient \\(g + \\lambda w\\) enters \\(m\\) and \\(v\\), and the decay term is divided by \\(\\sqrt{\\hat v}\\): parameters with large gradient variance are barely regularized, those with small gradients strongly. <b>AdamW:</b> \\(w \\leftarrow w - \\eta(\\hat m/(\\sqrt{\\hat v}+\\epsilon) + \\lambda w)\\): uniform multiplicative shrinkage, as an L2 prior intends (and as SGD's weight decay does). Empirically, AdamW generalizes better and its best λ depends less on η.</p>`,
    must: ["Correct Adam equations", "E[m_t] = (1 − β^t)E[g] derivation", "AdamW decouples decay from adaptive scaling"],
    nice: ["First step = η·sign(g)", "Defaults"],
    senior: ["Why v's correction matters most", "Notes the generalization/tuning benefit of AdamW"],
    flags: ["Says bias correction handles exploding gradients", "Claims L2 and weight decay are always equivalent"],
    follow: ["What does ε do and when does its value matter?", "Why might β₂ = 0.95 be used for large transformers?", "How does Adam's memory cost compare to SGD's?"] },
  { id: "diverge", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A ViT trained from scratch with AdamW has occasional loss spikes and sometimes diverges after a few thousand steps. What do you check and change?",
    model: `<p><b>Check first:</b></p>
<ul>
<li>Learning rate and warmup: is the peak LR scaled correctly for the batch size, and is warmup long enough (thousands of steps for ViTs)?</li>
<li>Gradient norms over time: spikes in global gradient norm before loss spikes; which layers (often the patch embedding, attention logits, or the last layers).</li>
<li>Mixed precision: overflow/underflow; loss scaler skipping steps; attention logits overflowing in FP16 (prefer BF16).</li>
<li>Data: corrupted or extreme batches (log the batch indices when spikes happen).</li>
</ul>
<p><b>Changes (typical order):</b></p>
<ol>
<li>Longer warmup and/or lower peak LR.</li>
<li>Gradient clipping by global norm (e.g. 1.0).</li>
<li>Lower β₂ (0.999 → 0.98/0.95) so \\(\\hat v\\) adapts faster when gradient scale changes, avoiding huge steps after a quiet period.</li>
<li>BF16 instead of FP16; keep softmax/LayerNorm in FP32.</li>
<li>Architecture stabilizers: pre-norm, QK-normalization, layer scale, lower init scale of residual branches.</li>
<li>Increase weight decay exclusion correctness (don't decay norms/embeddings incorrectly), and use EMA of weights.</li>
<li>Operationally: checkpoint frequently and restart from before the spike with a lower LR, skipping offending batches.</li>
</ol>`,
    must: ["Warmup / peak LR check", "Gradient norm monitoring and clipping", "At least one more (β₂, precision, data)"],
    nice: ["Lower β₂ reasoning", "BF16 vs FP16"],
    senior: ["Architectural stabilizers (QK-norm, layer scale)", "Operational restart strategy"],
    flags: ["Switches to SGD without diagnosis", "Only reduces batch size"],
    follow: ["Why does a low β₂ help with spikes?", "How do you choose the clipping threshold?", "What is QK-normalization?"] },
  { id: "sgdadam", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "SGD with momentum or AdamW for a new CNN project? Compare them and give a recommendation for (a) a ResNet-50 on ImageNet, (b) fine-tuning a pretrained ConvNeXt on 20K product images.",
    model: `<p><b>SGD + momentum:</b> one global step size; memory: 1 extra copy (velocity); needs careful LR tuning and schedule; for BN ResNets it tends to reach excellent accuracy and is the classic recipe (lr 0.1×B/256, wd 1e-4, cosine/step, 90 epochs). Sensitive to badly scaled gradients across layers.</p>
<p><b>AdamW:</b> per-parameter step sizes from gradient statistics; memory: 2 extra copies; robust to scaling differences across layers and to sparse/rare gradients; less LR tuning; with decoupled decay, generalization is competitive with SGD; the default for transformers and modern CNNs (ConvNeXt recipe: AdamW, lr 4e-3 at batch 4096, wd 0.05, warmup 20 epochs, cosine).</p>
<p><b>(a) ResNet-50 on ImageNet:</b> SGD + momentum (Nesterov optional), linear-scaled LR with 5-epoch warmup, cosine, wd 1e-4 (not on BN/bias), label smoothing. AdamW also works with tuning, but SGD is proven and cheaper in memory.</p>
<p><b>(b) Fine-tuning ConvNeXt:</b> AdamW, as in its pretraining recipe: small LR (e.g. 1e-4 to 5e-5 for the backbone, larger for the new head, or layer-wise LR decay), short warmup, cosine, wd 0.05, drop path ~0.1, early stopping by validation. Matching the optimizer the model was pretrained with usually works best.</p>
<p>Either way: run a small LR sweep, and compare under the same budget and augmentation.</p>`,
    must: ["Mechanistic difference (global vs per-parameter step)", "Recommendation (a): SGD recipe", "Recommendation (b): AdamW with small LR"],
    nice: ["Memory cost difference", "Layer-wise LR for fine-tuning"],
    senior: ["Match the pretraining optimizer", "Fair comparison via LR sweeps"],
    flags: ["Claims Adam always generalizes worse", "Same LR for both optimizers"],
    follow: ["What is layer-wise learning rate decay?", "Why does SGD struggle with badly scaled layers?", "When would you choose LAMB or LARS?"] },
  { id: "sched", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why do we decay the learning rate during training, and why has cosine decay with warmup replaced step decay as a default?",
    model: `<p><b>Why decay.</b> With noisy (mini-batch) gradients, SGD with a constant step does not converge to a point; it bounces around a minimum in a region whose size grows with \\(\\eta\\) (stationary noise ∝ η·gradient variance/curvature). Large η early makes fast progress and adds exploration noise that helps find wide basins; small η late reduces the noise and settles into the basin. Each LR drop in step decay produces the familiar jump in accuracy as the iterate descends deeper.</p>
<p><b>Why cosine + warmup:</b></p>
<ul>
<li>Fewer hyperparameters: no drop epochs to tune; only total length (and η_min), and it adapts to any training length.</li>
<li>Smooth: spends long at high LR (exploration), then decays gradually; empirically as good or better than tuned step schedules (SGDR, Bag of Tricks: +~0.3–0.7%).</li>
<li>Warmup protects the high initial LR from early instability (high curvature, large-batch scaling, Adam's noisy \\(\\hat v\\)).</li>
<li>Works well with large-batch and transformer recipes, and with restarts for snapshot ensembles.</li>
</ul>
<p><b>Caveats:</b> cosine requires knowing the total budget in advance (bad for "train until good"); alternatives for open-ended training: constant LR with a final decay phase ("warmup-stable-decay"/trapezoidal schedules), which lets you branch off checkpoints at any time.</p>`,
    must: ["Noise/stationary distribution argument for decay", "Advantages of cosine (fewer hyperparameters, smooth)", "Role of warmup"],
    nice: ["Accuracy jumps at step drops", "Budget must be known for cosine"],
    senior: ["Warmup-stable-decay alternative", "Exploration vs settling trade-off"],
    flags: ["Says decay prevents overfitting only", "Claims LR should increase over training"],
    follow: ["What happens if you train with a constant LR to the end?", "How would you schedule when the budget is unknown?", "How do restarts relate to ensembles?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l02",
  setup() {
    Race.init(); Sch.init();
    Course.onTheme(() => { Race.render(); Sch.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
