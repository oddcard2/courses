/* Lesson 5.3 · NAS and compound scaling */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ================= toy latency-aware search ================= */
const Srch = (function () {
  const BASE = [3.2, 2.8, 2.4, 2.0, 1.6], WS = [0.6, 0.8, 1.0, 1.1, 1.2];
  const RANGES = [2, 2, 4, 2];   /* kernel(3/5), expansion(3/6), layers(1-4), SE(off/on) */
  function hash(a) { let h = 2166136261; for (const v of a) { h ^= v + 1; h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
  function evalArch(a) {
    let lat = 5, cap = 0;
    for (let s = 0; s < 5; s++) {
      const k = a[4 * s], e = a[4 * s + 1], n = a[4 * s + 2] + 1, se = a[4 * s + 3];
      lat += n * BASE[s] * (e ? 2 : 1) * (k ? 1.25 : 1) * (se ? 1.08 : 1);
      cap += WS[s] * Math.pow(n, 0.8) * (e ? 1.35 : 1) * (k ? 1.15 : 1) * (se ? 1.12 : 1);
    }
    const acc = 80 - 22 * Math.exp(-cap / 6) + (hash(a) - 0.5) * 0.8;
    return { lat, acc };
  }
  function reward(m, mode, T) {
    if (mode === 0) return m.acc;
    if (mode === 1) return m.acc * Math.pow(m.lat / T, -0.07);
    return m.lat <= T ? m.acc : m.acc * (T / m.lat);
  }
  function randArch(R) { const a = []; for (let s = 0; s < 5; s++) for (let j = 0; j < 4; j++) a.push(Math.floor(R() * RANGES[j])); return a; }
  function run(method, N, mode, T, seed) {
    const R = mulberry32(seed * 1013 + (method === "evo" ? 7 : 3));
    const all = [], best = []; let b = -Infinity, bi = -1;
    const add = (a) => { const m = evalArch(a); m.a = a; m.r = reward(m, mode, T); all.push(m); if (m.r > b) { b = m.r; bi = all.length - 1; } best.push(b); return m; };
    if (method === "rand") { for (let i = 0; i < N; i++) add(randArch(R)); }
    else {
      const P = 30, S = 8, pop = [];
      for (let i = 0; i < Math.min(P, N); i++) pop.push(add(randArch(R)));
      while (all.length < N) {
        let par = null; for (let i = 0; i < S; i++) { const c = pop[Math.floor(R() * pop.length)]; if (!par || c.r > par.r) par = c; }
        const child = par.a.slice(), pos = Math.floor(R() * 20), rng = RANGES[pos % 4];
        let v = Math.floor(R() * (rng - 1)); if (v >= child[pos]) v++; child[pos] = v;
        pop.push(add(child)); pop.shift();
      }
    }
    return { all, best, top: all[bi] };
  }
  let mode = 1;
  function render() {
    const T = +$("#srT").value, N = +$("#srN").value, seed = +$("#srS").value;
    $("#srTOut").textContent = T + " ms"; $("#srNOut").textContent = N; $("#srSOut").textContent = seed;
    const rnd = run("rand", N, mode, T, seed), evo = run("evo", N, mode, T, seed);
    /* scatter */
    const svg = $("#svgSrA"); svg.innerHTML = "";
    const x0 = 44, x1 = 320, y0 = 12, y1 = 240, lx = 15, hx = 140, ly = 69, hy = 80.5;
    const X = v => x0 + (v - lx) / (hx - lx) * (x1 - x0), Y = v => y1 - (v - ly) / (hy - ly) * (y1 - y0);
    [70, 72, 74, 76, 78, 80].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v + ""); });
    [20, 40, 60, 80, 100, 120, 140].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, v + ""));
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "latency (ms) →");
    txt(svg, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "accuracy (toy %)");
    svgEl("line", { x1: X(T), y1: y0, x2: X(T), y2: y1, stroke: css("--ink"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X(T) + 4, y: y0 + 12 }, "T");
    const bestR = Math.max(rnd.top.r, evo.top.r);
    [bestR, bestR * 0.98].forEach((Rv, k) => {
      let d = ""; for (let L = lx; L <= hx; L += 1) {
        const A = mode === 0 ? Rv : mode === 1 ? Rv * Math.pow(L / T, 0.07) : (L <= T ? Rv : Rv * L / T);
        d += (L === lx ? "M" : "L") + X(L).toFixed(1) + " " + Y(Math.min(hy, Math.max(ly, A))).toFixed(1);
      }
      svgEl("path", { d, fill: "none", stroke: css("--hot"), "stroke-width": 1, "stroke-dasharray": k ? "2 3" : "6 3", "stroke-opacity": 0.8 }, svg);
    });
    rnd.all.forEach(m => svgEl("circle", { cx: X(m.lat), cy: Y(m.acc), r: 1.8, fill: css("--muted"), "fill-opacity": 0.5 }, svg));
    evo.all.forEach(m => svgEl("circle", { cx: X(m.lat), cy: Y(m.acc), r: 1.8, fill: css("--accent"), "fill-opacity": 0.55 }, svg));
    [[rnd.top, "--muted"], [evo.top, "--accent"]].forEach(([m, c]) => svgEl("circle", { cx: X(m.lat), cy: Y(m.acc), r: 6, fill: "none", stroke: css(c), "stroke-width": 2.5 }, svg));
    svgEl("circle", { cx: x0 + 4, cy: 282, r: 4, fill: css("--muted") }, svg); txt(svg, { x: x0 + 12, y: 286 }, "random");
    svgEl("circle", { cx: x0 + 84, cy: 282, r: 4, fill: css("--accent") }, svg); txt(svg, { x: x0 + 92, y: 286 }, "evolution");
    txt(svg, { x: x0 + 172, y: 286 }, "rings: best");
    /* best-so-far curves averaged over seeds */
    const s2 = $("#svgSrB"); s2.innerHTML = "";
    const avg = (method) => { const acc = new Array(N).fill(0); for (let sd = 1; sd <= 10; sd++) { const r = run(method, N, mode, T, sd); r.best.forEach((v, i) => { acc[i] += v / 10; }); } return acc; };
    const ar = avg("rand"), ae = avg("evo");
    const lo = Math.min(ar[9], ae[9]) - 0.3, hi = Math.max(ar[N - 1], ae[N - 1]) + 0.3;
    const X2 = i => x0 + i / (N - 1) * (x1 - x0), Y2 = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svgEl("line", { x1: x0, y1: Y2(v), x2: x1, y2: Y2(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y2(v) + 4, "text-anchor": "end" }, v.toFixed(1)); }
    [0, 0.5, 1].forEach(f => txt(s2, { x: X2(f * (N - 1)), y: y1 + 15, "text-anchor": "middle" }, String(Math.round(f * N))));
    txt(s2, { x: x1, y: y1 + 31, "text-anchor": "end" }, "models evaluated →");
    txt(s2, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "best reward so far (mean of 10)");
    [[ar, "--muted"], [ae, "--accent"]].forEach(([arr, c]) => { let d = ""; arr.forEach((v, i) => { if (i >= 9) d += (i === 9 ? "M" : "L") + X2(i).toFixed(1) + " " + Y2(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": 2 }, s2); });
    svgEl("line", { x1: x0, y1: 282, x2: x0 + 18, y2: 282, stroke: css("--muted"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 24, y: 286 }, "random");
    svgEl("line", { x1: x0 + 90, y1: 282, x2: x0 + 108, y2: 282, stroke: css("--accent"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 114, y: 286 }, "evolution");
    const f = m => `${m.acc.toFixed(1)}% at ${m.lat.toFixed(0)} ms`;
    $("#srRes").innerHTML = resCells([
      ["Best by random search", f(rnd.top), `reward ${rnd.top.r.toFixed(2)}${mode ? (rnd.top.lat <= T ? " · within T" : " · over T") : ""}`],
      ["Best by evolution", f(evo.top), `reward ${evo.top.r.toFixed(2)}${mode ? (evo.top.lat <= T ? " · within T" : " · over T") : ""}`],
      ["Mean best after all evaluations", `${ae[N - 1].toFixed(2)} vs ${ar[N - 1].toFixed(2)}`, "evolution vs random, 10 runs"]
    ]);
  }
  function init() {
    segInit("srR", mode, v => { mode = v; render(); });
    ["srT", "srN", "srS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= compound scaling ================= */
const Cs = (function () {
  const AL = 1.2, BE = 1.1, GA = 1.15;
  const REL = [[1.0, 1.0, 224], [1.0, 1.1, 240], [1.1, 1.2, 260], [1.2, 1.4, 300], [1.4, 1.8, 380], [1.6, 2.2, 456], [1.8, 2.6, 528], [2.0, 3.1, 600]];
  const PUB = [[77.1, 5.3, 0.39], [79.1, 7.8, 0.70], [80.1, 9.2, 1.0], [81.6, 12, 1.8], [82.9, 19, 4.2], [83.6, 30, 9.9], [84.0, 43, 19], [84.3, 66, 37]];
  const T3 = [
    { name: "MobileNetV1", rows: [["baseline", 0.6, 70.6], ["width ×2", 2.2, 74.2], ["resolution ×2", 2.2, 72.7], ["compound", 2.3, 75.6]] },
    { name: "MobileNetV2", rows: [["baseline", 0.3, 72.0], ["depth ×4", 1.2, 76.8], ["width ×2", 1.1, 76.4], ["resolution ×2", 1.2, 74.8], ["compound", 1.3, 77.4]] },
    { name: "ResNet-50", rows: [["baseline", 4.1, 76.0], ["depth ×4", 16.2, 78.1], ["width ×2", 14.7, 77.7], ["resolution ×2", 16.4, 77.5], ["compound", 16.7, 78.8]] }
  ];
  let base = 1;
  function render() {
    const phi = +$("#csP").value; $("#csPOut").textContent = phi.toFixed(1);
    const d = Math.pow(AL, phi), w = Math.pow(BE, phi), r = Math.pow(GA, phi), fl = Math.pow(AL * BE * BE * GA * GA, phi);
    const svg = $("#svgCsA"); svg.innerHTML = "";
    const x0 = 40, x1 = 320, y0 = 14, y1 = 230, lo = 1, hi = 3.7;
    const X = p => x0 + p / 7 * (x1 - x0), Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    [1, 1.5, 2, 2.5, 3, 3.5].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, "×" + v); });
    for (let p = 0; p <= 7; p++) txt(svg, { x: X(p), y: y1 + 15, "text-anchor": "middle" }, "B" + p);
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "φ →");
    const series = [["depth", AL, 1, "--accent"], ["width", BE, 0, "--good"], ["resolution", GA, 2, "--hot"]];
    series.forEach(([lab, c, idx, col], k) => {
      let dd = ""; for (let p = 0; p <= 7.001; p += 0.1) dd += (p === 0 ? "M" : "L") + X(p).toFixed(1) + " " + Y(Math.pow(c, p)).toFixed(1);
      svgEl("path", { d: dd, fill: "none", stroke: css(col), "stroke-width": 1.8 }, svg);
      REL.forEach((rr, p) => { const v = idx === 2 ? rr[2] / 224 : rr[idx]; svgEl("circle", { cx: X(p), cy: Y(v), r: 3.5, fill: css(col) }, svg); });
      svgEl("rect", { x: x0 + 6 + k * 92, y: 270, width: 10, height: 10, fill: css(col) }, svg); txt(svg, { x: x0 + 20 + k * 92, y: 279 }, lab);
    });
    svgEl("line", { x1: X(phi), y1: y0, x2: X(phi), y2: y1, stroke: css("--ink"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    /* table-3 bars */
    const s2 = $("#svgCsB"); s2.innerHTML = "";
    const B = T3[base].rows, accs = B.map(rw => rw[2]), alo = Math.floor(Math.min(...accs) - 1), ahi = Math.ceil(Math.max(...accs) + 1);
    const X0 = 40, X1 = 320, YA = v => y1 - (v - alo) / (ahi - alo) * (y1 - y0), bw = (X1 - X0) / B.length;
    for (let v = alo; v <= ahi; v++) { svgEl("line", { x1: X0, y1: YA(v), x2: X1, y2: YA(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X0 - 5, y: YA(v) + 4, "text-anchor": "end" }, v + ""); }
    B.forEach(([lab, f, a], i) => {
      const x = X0 + i * bw + bw * 0.15, ww = bw * 0.7, c = lab === "compound" ? "--hot" : lab === "baseline" ? "--muted" : "--accent";
      svgEl("rect", { x, y: YA(a), width: ww, height: y1 - YA(a), rx: 2, fill: css(c), "fill-opacity": 0.85 }, s2);
      txt(s2, { x: x + ww / 2, y: YA(a) - 5, "text-anchor": "middle", class: "il-v" }, a.toFixed(1));
      txt(s2, { x: x + ww / 2, y: y1 + 14, "text-anchor": "middle" }, { baseline: "base", resolution: "res.", compound: "comp." }[lab.split(" ")[0]] || lab.split(" ")[0]);
      txt(s2, { x: x + ww / 2, y: y1 + 27, "text-anchor": "middle" }, f + "B");
    });
    txt(s2, { x: X0, y: 279 }, `${T3[base].name} · top-1 % · axis from ${alo}%`);
    const near = Math.round(phi), P = PUB[near], RR = REL[near];
    $("#csRes").innerHTML = resCells([
      ["Formula at φ = " + phi.toFixed(1), `d ×${d.toFixed(2)} · w ×${w.toFixed(2)}`, `resolution ×${r.toFixed(2)} = ${Math.round(224 * r)} px`],
      ["FLOPs", `×${fl.toFixed(2)}`, `(αβ²γ²)^φ = 1.920^φ ≈ ${(0.39 * fl).toFixed(2)} B from B0's 0.39 B (2^φ = ${Math.pow(2, phi).toFixed(2)})`],
      [`Released B${near}`, `${P[0]}% top-1`, `${P[1]} M params · ${P[2]} B FLOPs · width ${RR[0]}, depth ${RR[1]}, ${RR[2]} px`]
    ]);
  }
  function init() {
    segInit("csB", base, v => { base = v; render(); });
    $("#csP").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["NAS = 3 choices", "Search space (what can be built), search strategy (how to explore), performance estimation (how to score cheaply)."],
  ["Zoph & Le 2016", "RNN controller + REINFORCE; reward = validation accuracy. 12,800 networks, 800 GPUs at once; 3.65% CIFAR-10 error."],
  ["NASNet 2017", "Search a cell on CIFAR-10, stack it for ImageNet (82.7% top-1). ~2,000 GPU-days."],
  ["Regularized evolution", "Tournament selection + mutation + remove the oldest. AmoebaNet: matched RL, ~3,150 GPU-days."],
  ["Weight sharing (ENAS)", "All candidates share one supernet's weights: ~1,000× cheaper, but rankings can be biased."],
  ["DARTS", "Softmax mixture of ops per edge; bilevel: α on validation, w on training; argmax at the end. 2.76% CIFAR-10 in ~4 GPU-days."],
  ["MnasNet reward", "ACC × (LAT/T)^w. Soft: w = −0.07 both sides; hard: 0 below T, −1 above. Measured phone latency."],
  ["w = −0.07 means", "2× latency must buy ≈ 5% relative accuracy for equal reward (2^0.07 ≈ 1.05)."],
  ["Compound scaling", "d = α^φ, w = β^φ, r = γ^φ, αβ²γ² ≈ 2 → FLOPs ≈ 2^φ. α = 1.2, β = 1.1, γ = 1.15."],
  ["EfficientNet numbers", "B0: 77.1%, 5.3 M, 0.39 B FLOPs. B7: 84.3%, 66 M, 37 B (8.4× smaller than GPipe)."],
  ["Why scale all three", "Higher resolution needs more depth (receptive field) and width (finer patterns); single-dimension gains saturate."],
  ["NAS pitfalls", "Strong random-search baselines; supernet ranking bias; proxy mismatch (CIFAR, few epochs, FLOPs vs latency)."]
];

/* ================= questions ================= */
const QS = [
  { id: "parts", type: "multi", diff: 1,
    stem: "<p>Which of these are the three components used to describe a NAS method? Select all that apply.</p>",
    options: [
      ["Search space", "Correct."],
      ["Search strategy", "Correct."],
      ["Performance estimation strategy", "Correct."],
      ["Choice of loss function for the final model", "The training objective is usually fixed; it is not one of the three components."]
    ], correct: [0, 1, 2],
    explain: "The classification follows Elsken, Metzen and Hutter's 2019 survey." },
  { id: "rl", type: "single", diff: 1,
    stem: "<p>How did Zoph and Le (2016) search for architectures?</p>",
    options: [
      ["Gradient descent on a continuous relaxation", "That is DARTS (2018)."],
      ["A recurrent controller sampled architectures; each was trained and its validation accuracy used as a reward to update the controller with REINFORCE.", "Correct."],
      ["Exhaustive enumeration of all networks", "The space was far too large."],
      ["Bayesian optimization with Gaussian processes", "Not in that paper."]
    ], correct: [1],
    explain: "It trained 12,800 child networks for 50 epochs each, 800 at a time." },
  { id: "cost", type: "numeric", diff: 1,
    stem: "<p>NASNet's search used about 2,000 GPU-days; second-order DARTS about 4 GPU-days. How many times cheaper was DARTS?</p>",
    answer: 500, tol: 0.5, unit: "×",
    mistakes: { 1333: "That uses first-order DARTS (1.5 GPU-days). The question asks for second order (4 GPU-days)." },
    explain: "2,000 / 4 = 500×. Weight sharing and relaxation made search affordable on one machine." },
  { id: "cell", type: "single", diff: 2,
    stem: "<p>What was the key idea that let NASNet's search transfer from CIFAR-10 to ImageNet?</p>",
    options: [
      ["Searching directly on ImageNet with many TPUs", "It searched on CIFAR-10."],
      ["Searching for a small cell (normal and reduction variants) and stacking copies of it into a network whose depth and width can be set for each dataset", "Correct."],
      ["Training a single supernet on both datasets", "Weight sharing came later (ENAS)."],
      ["Using pretrained ImageNet weights during search", "No."]
    ], correct: [1],
    explain: "A small search space made search cheaper and the result transferable." },
  { id: "share", type: "single", diff: 2,
    stem: "<p>What does weight sharing (as in ENAS and one-shot NAS) trade off?</p>",
    options: [
      ["It improves the accuracy of each candidate at higher cost.", "It reduces cost, not raises it."],
      ["It avoids training each candidate separately by reusing one supernet's weights, cutting cost by orders of magnitude, but candidates' scores become biased and may rank them differently from stand-alone training.", "Correct."],
      ["It shares weights between the controller and the child networks.", "No."],
      ["It requires more GPUs than standard NAS.", "Fewer."]
    ], correct: [1],
    explain: "The rank correlation between supernet and stand-alone accuracy is what matters; it can be low." },
  { id: "darts", type: "single", diff: 2,
    stem: "<p>How does DARTS make architecture search differentiable?</p>",
    options: [
      ["It uses REINFORCE with a baseline.", "That is policy-gradient NAS."],
      ["Each edge computes a softmax-weighted mixture of all candidate operations with learnable architecture weights α; α is optimized by gradient descent on validation loss, and the strongest operation is kept at the end.", "Correct."],
      ["It approximates the network with a Gaussian process.", "No."],
      ["It prunes a large network with L1 regularization.", "Related in spirit, but not the mechanism."]
    ], correct: [1],
    explain: "Weights w are updated on training batches and α on validation batches, approximating the bilevel problem." },
  { id: "bilevel", type: "single", diff: 3,
    stem: "<p>In DARTS's bilevel formulation, which data is used to update which parameters?</p>",
    options: [
      ["Both w and α on the training set", "Then α would overfit like any other weight."],
      ["Network weights w on the training set; architecture parameters α on the validation set", "Correct."],
      ["w on the validation set; α on the training set", "Reversed."],
      ["Both on the test set", "Never."]
    ], correct: [1],
    explain: "Optimizing α on held-out data aims at architectures that generalize, not ones that simply fit training data." },
  { id: "mnas", type: "numeric", diff: 2,
    stem: "<p>With MnasNet's soft reward ACC × (LAT/T)^(−0.07), a candidate is twice as slow as another. By what percentage (relative) must its accuracy be higher for the two to get the same reward? One decimal.</p>",
    answer: 5.0, tol: 0.1, unit: "%",
    mistakes: { 7: "That reads −0.07 as a 7% penalty. The factor is 2^0.07 ≈ 1.0497.", 4.7: "That is 1 − 2^(−0.07), the loss of reward; the required gain is 2^0.07 − 1." },
    explain: "Equal reward needs A₂/A₁ = (L₂/L₁)^0.07 = 2^0.07 ≈ 1.050: about 5.0% relative, e.g. 75% → 78.7%." },
  { id: "hard", type: "single", diff: 2,
    stem: "<p>How does MnasNet's hard latency constraint differ from the soft one?</p>",
    options: [
      ["The hard version removes latency from the reward.", "It only removes it below the target."],
      ["Hard: w = 0 below T (only accuracy counts) and w = −1 above (reward falls in proportion to the excess). Soft: w = −0.07 on both sides, trading latency against accuracy everywhere.", "Correct."],
      ["Hard constraints reject models above T before training.", "They are penalized through the reward."],
      ["The soft version uses FLOPs instead of latency.", "Both use measured latency."]
    ], correct: [1],
    explain: "The soft form yields a range of Pareto-optimal models; the hard form targets one budget." },
  { id: "flops", type: "numeric", diff: 2,
    stem: "<p>With EfficientNet's α = 1.2, β = 1.1, γ = 1.15, by what factor do FLOPs grow at φ = 3 compared with B0? One decimal.</p>",
    answer: 7.1, tol: 0.05, unit: "×",
    mistakes: { 8: "That assumes αβ²γ² = 2 exactly; the searched values give 1.920.", 1.7: "That is only the depth factor 1.2³.", 3.5: "That multiplies α·β·γ without squaring width and resolution (1.518³)." },
    explain: "αβ²γ² = 1.2 × 1.21 × 1.3225 = 1.920; 1.920³ ≈ 7.08." },
  { id: "sq", type: "single", diff: 1,
    stem: "<p>Why does EfficientNet's constraint square β and γ but not α?</p>",
    options: [
      ["Width and resolution are more important than depth.", "Importance is not the reason."],
      ["FLOPs grow linearly with depth but quadratically with width (C_in·C_out) and resolution (H·W).", "Correct."],
      ["It is an arbitrary choice from the grid search.", "It follows from how convolution cost scales."],
      ["Depth does not affect FLOPs.", "It does, linearly."]
    ], correct: [1],
    explain: "So αβ²γ² ≈ 2 makes each unit of φ roughly double FLOPs." },
  { id: "rand", type: "single", diff: 2,
    stem: "<p>Several studies (e.g. Li &amp; Talwalkar 2019, Yang et al. 2020) re-evaluated NAS methods. What did they conclude?</p>",
    options: [
      ["NAS always beats human design by a large margin.", "Gains shrank under fair comparison."],
      ["Random search in the same space, with the same training recipe, is a strong baseline; much of the reported gain comes from the search space and training tricks.", "Correct."],
      ["Weight sharing always gives correct rankings.", "Rankings can be poorly correlated."],
      ["Search spaces do not matter.", "They matter most."]
    ], correct: [1],
    explain: "DARTS's own table shows random search at 3.29% vs 2.76% error: a real but modest gap." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>EfficientNet's implementation rounds channel counts like this. What does <code>round_filters(40, 1.1)</code> return?</p><pre>def round_filters(c, width_mult, divisor=8):\n    c *= width_mult\n    new_c = max(divisor, int(c + divisor / 2) // divisor * divisor)\n    if new_c &lt; 0.9 * c:      # do not round down by more than 10%\n        new_c += divisor\n    return int(new_c)</pre>",
    options: [
      ["44", "44 is not a multiple of 8; the function rounds to the nearest multiple of the divisor."],
      ["48", "Correct: 40 × 1.1 = 44; int(44 + 4) // 8 × 8 = 48, which is not more than 10% below 44."],
      ["40", "That would be rounding down; 44 rounds to the nearest multiple of 8, which is 48."],
      ["56", "The 10% guard only adds 8 when rounding went down too far."]
    ], correct: [1],
    explain: "Channel counts divisible by 8 map better onto hardware vector units and tensor cores; depth is rounded up with ceil." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["NAS with reinforcement learning (Zoph & Le)", "NASNet: transferable cells", "DARTS: differentiable search", "MnasNet: latency-aware search", "EfficientNet: compound scaling"],
    start: [2, 4, 0, 3, 1],
    explain: "Nov 2016 → Jul 2017 → Jun 2018 → Jul 2018 → May 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare reinforcement-learning NAS, evolutionary NAS, one-shot / weight-sharing NAS, differentiable NAS (DARTS) and random search. What does each cost, and what can go wrong?",
    model: `<ul>
<li><b>RL (Zoph & Le, NASNet, MnasNet):</b> controller samples architectures, trained candidates give rewards, REINFORCE updates the controller. Flexible (any reward, including measured latency); very expensive (thousands of GPU-days without sharing); high-variance gradients.</li>
<li><b>Evolution (AmoebaNet):</b> mutate the best of a tournament, age out old members. Simple, parallel, robust; similar cost to RL; matched or beat RL at equal compute.</li>
<li><b>One-shot / weight sharing (ENAS, SPOS, Once-for-All):</b> train one supernet, evaluate sub-networks with inherited weights. Orders of magnitude cheaper; rankings may poorly correlate with stand-alone accuracy; supernet training needs care (fair sampling).</li>
<li><b>Differentiable (DARTS):</b> softmax over ops, gradient descent on α with validation loss. 1.5–4 GPU-days; memory-hungry (all ops in memory); discretization gap; collapse toward skip connections; sensitive to hyperparameters and seeds.</li>
<li><b>Random search:</b> trivial, parallel, unbiased; a strong baseline in a good space; inefficient in huge or poorly designed spaces.</li>
</ul>
<p><b>Across all:</b> the search space carries most of the prior; proxies (short training, small datasets, FLOPs) can mislead; always retrain finalists and compare against random search under the same recipe.</p>`,
    must: ["Mechanism of each", "Relative cost", "Main failure mode of each"],
    nice: ["Random search as baseline", "Supernet ranking correlation"],
    senior: ["Search space as the key prior", "When NAS is worth it at all"],
    flags: ["Claims DARTS is strictly better", "Ignores evaluation cost"],
    follow: ["How would you check whether a supernet ranks candidates correctly?", "Why does DARTS collapse to skip connections?", "How does Once-for-All support many devices?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive EfficientNet's compound scaling constraint and use it: you have B0 (0.39 B FLOPs) and a budget of about 3 B FLOPs. Which φ do you pick and how big is the network?",
    model: `<p><b>Cost model:</b> conv FLOPs ∝ (layers) × (C_in·C_out) × (H·W). Scaling depth by d, width by w, resolution by r: FLOPs ∝ d·w²·r².</p>
<p><b>Compound rule:</b> d = α^φ, w = β^φ, r = γ^φ, so FLOPs ∝ (αβ²γ²)^φ. Imposing αβ²γ² ≈ 2 means each step of φ doubles FLOPs; a small grid search at φ = 1 (with the constraint) chooses the split: α = 1.2, β = 1.1, γ = 1.15 (product 1.920).</p>
<p><b>Budget:</b> 0.39 × 1.92^φ ≤ 3 → φ ≤ ln(7.7)/ln(1.92) ≈ 3.1. Pick φ = 3: FLOPs ≈ 0.39 × 7.08 ≈ 2.8 B; depth ×1.73, width ×1.33, resolution ×1.52 → ~340 px.</p>
<p><b>Practical notes:</b> round channels to multiples of 8 and layer counts up; the released B3 (1.8 B FLOPs, 300 px) used smaller coefficients than the formula, so check actual FLOPs after rounding; measure latency on the target, since memory traffic grows with resolution; retune regularization (dropout, augmentation strength) for bigger models, as EfficientNet did (dropout 0.2 → 0.5).</p>`,
    must: ["FLOPs ∝ d·w²·r²", "Constraint αβ²γ² ≈ 2 and its meaning", "Correct φ calculation for the budget"],
    nice: ["Resulting multipliers and resolution", "Rounding effects"],
    senior: ["Latency vs FLOPs caveat", "Regularization scaling with model size"],
    flags: ["Treats FLOPs as linear in width", "Ignores resolution"],
    follow: ["Why not scale only depth?", "How would you pick α, β, γ for a detection model?", "What changes in EfficientNetV2?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Your company ships a vision model on a new custom NPU used in millions of devices. Would you run NAS? Describe how you would set it up, or what you would do instead.",
    model: `<p><b>Decide:</b> with millions of devices on fixed hardware, small latency or accuracy gains are worth a lot, so a hardware-aware search can pay off. First try the cheap path: benchmark existing families (MobileNetV3, EfficientNet-Lite, RegNet, ResNet) and their scaled variants on the NPU; that sets the baseline and reveals operator support.</p>
<p><b>Setup if searching:</b></p>
<ul>
<li><b>Space:</b> blocks the NPU runs well (check supported ops, preferred channel multiples, memory limits); choices of kernel, expansion, depth, width, SE/activation; exclude unsupported ops.</li>
<li><b>Latency:</b> build a per-op latency lookup table or predictor from on-device measurements, validate it on full networks; include quantized (INT8) execution.</li>
<li><b>Strategy:</b> weight-sharing supernet (Once-for-All style) to extract sub-networks for several latency targets, or evolution with a latency predictor; reward with soft or hard constraint per product requirement.</li>
<li><b>Estimation:</b> train the supernet on the real task data; retrain top candidates from scratch with the full recipe; compare to random search and the baselines under identical training.</li>
<li><b>Ship:</b> quantization-aware training, on-device validation of accuracy and latency (thermal state, concurrent workloads), monitoring.</li>
</ul>
<p><b>Cost control:</b> budget GPU-days explicitly; reuse supernet for future targets.</p>`,
    must: ["Baseline of existing families first", "Hardware-aware latency in the loop", "Retraining finalists / fair comparison"],
    nice: ["Operator support and channel multiples", "Quantization in the loop"],
    senior: ["Cost–benefit reasoning at deployment scale", "Supernet reuse for multiple targets"],
    flags: ["Searches on FLOPs only", "No baseline comparison"],
    follow: ["How would you build and validate a latency predictor?", "What if the NPU changes next year?", "How do you guard against overfitting the search to the validation set?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A one-shot NAS run found an architecture that scored best in the supernet, but after training it from scratch it is worse than a hand-designed baseline of the same latency. What could have gone wrong?",
    model: `<ul>
<li><b>Ranking mismatch:</b> supernet-inherited weights are a biased proxy; check rank correlation (Kendall τ) between supernet scores and stand-alone accuracy on a few sampled architectures.</li>
<li><b>Unfair supernet training:</b> some paths trained more than others (e.g. greedy sampling), favoring them; operations that converge fast in shared training look better.</li>
<li><b>Proxy mismatch:</b> searched on a smaller dataset, lower resolution, shorter schedule or FLOPs instead of latency; the stand-alone training recipe differs from the baseline's tuned recipe.</li>
<li><b>Search overfitting:</b> heavy selection on a small validation set finds noise; evaluate finalists on a separate set.</li>
<li><b>Training recipe:</b> baseline benefited from tuned augmentation/regularization; the new architecture got default settings. Give both the same tuning budget.</li>
<li><b>Discretization (DARTS-like):</b> continuous mixture differs from the chosen discrete ops; collapse to skip connections.</li>
</ul>
<p><b>Next steps:</b> retrain the top-k candidates instead of only the top-1; compare to random samples from the space; improve supernet fairness or use progressive shrinking; align search proxy with deployment conditions.</p>`,
    must: ["Supernet ranking bias", "Proxy mismatch", "Fair training comparison"],
    nice: ["Rank correlation check", "Validation overfitting of search"],
    senior: ["Retrain top-k and random baselines", "Supernet sampling fairness"],
    flags: ["Concludes NAS never works", "Only suggests a longer search"],
    follow: ["How would you measure the rank correlation cheaply?", "What is progressive shrinking?", "How many finalists would you retrain?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l03",
  setup() {
    Srch.init(); Cs.init();
    Course.onTheme(() => { Srch.render(); Cs.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
