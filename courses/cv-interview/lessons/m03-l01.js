/* Lesson 3.1 · VGG: depth with small kernels */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");

/* shared VGG description: conv layers per stage for VGG-11, -13, -16, -19 */
const CFG = [[1, 1, 2, 2, 2], [2, 2, 2, 2, 2], [2, 2, 3, 3, 3], [2, 2, 4, 4, 4]];
const NAMES = ["VGG-11", "VGG-13", "VGG-16", "VGG-19"], CH = [64, 128, 256, 512, 512];
const HEAD = [[25088, 4096], [4096, 4096], [4096, 1000]];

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
    const c = coeffs(n), mx = c[n] * c[n], tot = Math.pow(c.reduce((a, b) => a + b, 0), 2);
    let inner = 0; for (let i = n - 1; i <= n + 1; i++) for (let j = n - 1; j <= n + 1; j++) inner += c[i] * c[j];
    grid($("#svgKsBig"), `1 layer, ${K}×${K}`, () => 1, 1, K <= 7);
    grid($("#svgKsStack"), `${n} layers of 3×3`, (i, j) => c[i] * c[j], mx, K <= 7);
    const pBig = K * K * C * C, pStack = 9 * n * C * C;
    $("#ksRes").innerHTML = resHTML([
      [`One ${K}×${K} layer`, big(pBig) + " weights", `${big(pBig * H * H)} MACs at ${H}×${H} · 1 ReLU`],
      [`${n} × 3×3 layers`, big(pStack) + " weights", `${big(pStack * H * H)} MACs · ${n} ReLUs · big kernel costs ${(pBig / pStack).toFixed(2)}×`],
      ["Center vs corner paths", comma(mx) + " : 1", `central 3×3 holds ${(100 * inner / tot).toFixed(1)}% of all ${comma(tot)} paths`],
      ["Extra activation memory", big((n - 1) * H * H * C) + " values", `${n - 1} intermediate map${n > 2 ? "s" : ""} stored for backprop`]
    ]);
  }
  function init() {
    segInit("ksK", K, v => { K = v; render(); });
    $("#ksC").addEventListener("input", render); $("#ksH").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= receptive field tracker ================= */
const RF = (function () {
  let cfg = 2, sel = 12;
  function layers() {
    const L = []; let r = 1, j = 1, m = 224;
    CFG[cfg].forEach((n, s) => {
      for (let i = 0; i < n; i++) { const add = 2 * j; r += add; L.push({ name: `conv${s + 1}_${i + 1}`, r, j, m, c: CH[s], add, jin: j }); }
      const add = j, jin = j; r += add; j *= 2; m /= 2;
      L.push({ name: `pool${s + 1}`, r, j, m, c: CH[s], add, jin });
    });
    return L;
  }
  function render() {
    const L = layers(), Ls = L[sel];
    $("#rfLOut").textContent = Ls.name;
    const acc = css("--accent"), line = css("--line"), mut = css("--muted"), hot = css("--hot");
    /* left: the input image with the receptive field box */
    let svg = $("#svgRfImg"); svg.innerHTML = "";
    const S = 0.95, ox = 38, oy = 34, side = 224 * S;
    const t = svgEl("text", { x: ox + side / 2, y: 16, "text-anchor": "middle", class: "ks-t" }, svg); t.textContent = `input 224×224 · ${Ls.name}`;
    svgEl("rect", { x: ox, y: oy, width: side, height: side, fill: css("--sunk"), stroke: line }, svg);
    const step = Ls.m > 28 ? Ls.m / 28 : 1;
    for (let a = 0; a < Ls.m; a += step) for (let b = 0; b < Ls.m; b += step)
      svgEl("circle", { cx: ox + (b + 0.5) * Ls.j * S, cy: oy + (a + 0.5) * Ls.j * S, r: 1.3, fill: mut, "fill-opacity": 0.7 }, svg);
    const u = Math.floor((Ls.m - 1) / 2), cen = (u + 0.5) * Ls.j;
    const w = Ls.r * S;
    svgEl("rect", { x: ox + (cen - Ls.r / 2) * S, y: oy + (cen - Ls.r / 2) * S, width: w, height: w, fill: acc, "fill-opacity": 0.16, stroke: acc, "stroke-width": 2 }, svg);
    svgEl("circle", { cx: ox + cen * S, cy: oy + cen * S, r: 3.2, fill: hot }, svg);
    const foot = Ls.r > 224 ? "box extends past the image (zero padding)" : step > 1 ? `dots: every ${step}th unit of ${Ls.m}×${Ls.m}` : `dots: all ${Ls.m}×${Ls.m} units`;
    const o = svgEl("text", { x: ox + side / 2, y: 284, "text-anchor": "middle", fill: Ls.r > 224 ? hot : mut }, svg); o.textContent = foot;
    /* right: bars of receptive field per layer */
    svg = $("#svgRfBars"); svg.innerHTML = "";
    const bx = 64, bw = 260, maxR = 268, rowH = Math.min(14, 256 / L.length), y0 = 26, xi = bx + 224 / maxR * bw;
    const h = svgEl("text", { x: 0, y: 16, class: "ks-t" }, svg); h.textContent = "receptive field per layer";
    svgEl("line", { x1: xi, y1: y0 - 4, x2: xi, y2: y0 + L.length * rowH, stroke: hot, "stroke-dasharray": "3 3", "stroke-opacity": 0.7 }, svg);
    const im = svgEl("text", { x: xi, y: y0 + L.length * rowH + 13, "text-anchor": "middle", fill: hot }, svg); im.textContent = "224 = image";
    L.forEach((l, i) => {
      const y = y0 + i * rowH, on = i === sel, isPool = l.name.startsWith("pool");
      const g = svgEl("g", { style: "cursor:pointer" }, svg);
      g.addEventListener("click", () => { sel = i; $("#rfL").value = i; render(); });
      const n = svgEl("text", { x: 0, y: y + rowH * 0.72, class: on ? "rf-n on" : "rf-n" }, g); n.textContent = l.name;
      svgEl("rect", { x: bx, y: y + 1.5, width: Math.max(1.5, l.r / maxR * bw), height: rowH - 3, rx: 2, fill: on ? acc : isPool ? line : mut, "fill-opacity": on ? 1 : 0.55 }, g);
      const v = svgEl("text", { x: bx + l.r / maxR * bw + 5, y: y + rowH * 0.72, class: on ? "rf-n on" : "rf-n" }, g); v.textContent = l.r;
    });
    $("#rfRes").innerHTML = resHTML([
      ["Receptive field", `${Ls.r} × ${Ls.r}`, `${(100 * Ls.r / 224).toFixed(0)}% of the image side`],
      ["Jump (output stride)", `${Ls.j} px`, `neighboring units are ${Ls.j} input pixels apart`],
      ["Map size", `${Ls.m} × ${Ls.m} × ${Ls.c}`, `224 / ${Ls.j} = ${Ls.m} units per side`],
      ["This layer adds", `+${Ls.add} px`, `(k − 1) · jump in = ${Ls.name.startsWith("pool") ? 1 : 2} · ${Ls.jin}`]
    ]);
  }
  function init() {
    segInit("rfCfg", cfg, v => {
      const old = layers()[sel].name; cfg = v;
      const L = layers(); let k = L.findIndex(l => l.name === old); if (k < 0) k = Math.min(sel, L.length - 1);
      sel = k; $("#rfL").max = L.length - 1; $("#rfL").value = sel; render();
    });
    $("#rfL").addEventListener("input", () => { sel = +$("#rfL").value; render(); });
    $("#rfL").max = layers().length - 1; $("#rfL").value = sel;
    render();
  }
  return { init, render };
})();

/* ================= VGG cost explorer ================= */
const Vgg = (function () {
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
    else HEAD.forEach(([a, b], i) => out.push({ name: `fc${6 + i}`, sub: `${comma(a)}→${comma(b)}`, P: a * b + b, M: a * b, A: b }));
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
    $("#vgRes").innerHTML = resHTML([
      [NAMES[cfg] + " parameters", big(T.P), comma(T.P)],
      ["Compute per 224² image", big(T.M) + " MACs", `≈ ${(2 * T.M / 1e9).toFixed(1)} G FLOPs (2 per MAC)`],
      ["Activations per image", (4 * T.A / 1e6).toFixed(0) + " MB", `${(T.A / 1e6).toFixed(1)} M values, float32`],
      ["Weights + grads + momentum", (12 * T.P / 1e9).toFixed(2) + " GB", `fixed training cost · head holds ${(100 * head / T.P).toFixed(0)}% of params`]
    ]);
  }
  function init() {
    segInit("vgCfg", cfg, v => { cfg = v; render(); });
    $("#vgGap").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= dense evaluation ================= */
const FCN = (function () {
  let N = 384, idx = 0;
  function convMACs(n) {
    let H = n, cin = 3, M = 0;
    CFG[2].forEach((k, s) => { for (let i = 0; i < k; i++) { M += H * H * 9 * cin * CH[s]; cin = CH[s]; } H /= 2; });
    return M;
  }
  const headMACs = HEAD.reduce((a, [x, y]) => a + x * y, 0);
  function render() {
    const g = N / 32, s = g - 6, pos = s * s;
    if (idx > pos - 1) idx = pos - 1;
    const a = Math.floor(idx / s), b = idx % s;
    $("#fcNOut").textContent = N; $("#fcI").max = pos - 1; $("#fcI").value = idx;
    $("#fcIOut").textContent = `(${a}, ${b}) of ${s}×${s}`;
    const acc = css("--accent"), line = css("--line"), sunk = css("--sunk"), hot = css("--hot");
    /* input */
    let svg = $("#svgFcIn"); svg.innerHTML = "";
    const sc = 220 / 640, ix = 12, iy = 30;
    let t = svgEl("text", { x: ix, y: 16, class: "ks-t" }, svg); t.textContent = `input ${N}×${N} →`;
    svgEl("rect", { x: ix, y: iy, width: N * sc, height: N * sc, fill: sunk, stroke: line }, svg);
    svgEl("rect", { x: ix + 32 * b * sc, y: iy + 32 * a * sc, width: 224 * sc, height: 224 * sc, fill: acc, "fill-opacity": 0.15, stroke: acc, "stroke-width": 2 }, svg);
    t = svgEl("text", { x: ix, y: iy + N * sc + 16 }, svg); t.textContent = `224 window at (${32 * a}, ${32 * b}) px`;
    /* pool5 */
    svg = $("#svgFcP5"); svg.innerHTML = "";
    const pc = 7, px = 4, py = 30;
    t = svgEl("text", { x: px, y: 16, class: "ks-t" }, svg); t.textContent = `pool5 ${g}×${g}×512 →`;
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
      const inW = i >= a && i < a + 7 && j >= b && j < b + 7;
      svgEl("rect", { x: px + j * pc, y: py + i * pc, width: pc - 1, height: pc - 1, fill: inW ? acc : sunk, "fill-opacity": inW ? 0.55 : 1 }, svg);
    }
    t = svgEl("text", { x: px, y: py + g * pc + 14 }, svg); t.textContent = "7×7 window read by fc6";
    /* score map */
    svg = $("#svgFcSc"); svg.innerHTML = "";
    const qc = 10, qx = 4, qy = 30;
    t = svgEl("text", { x: qx, y: 16, class: "ks-t" }, svg); t.textContent = `scores ${s}×${s}×1000`;
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++)
      svgEl("rect", { x: qx + j * qc, y: qy + i * qc, width: qc - 1.5, height: qc - 1.5, rx: 1.5, fill: i === a && j === b ? hot : acc, "fill-opacity": i === a && j === b ? 1 : 0.3 }, svg);
    t = svgEl("text", { x: qx, y: qy + s * qc + 14 }, svg); t.textContent = "averaged → 1 prediction";
    const dense = convMACs(N) + pos * headMACs, crops = pos * (convMACs(224) + headMACs);
    $("#fcRes").innerHTML = resHTML([
      ["Score positions", `${s} × ${s} = ${pos}`, `pool5 side ${g}, minus 6 for the 7×7 fc6`],
      ["Dense: one pass", big(dense) + " MACs", `conv ${big(convMACs(N))} + head ${big(pos * headMACs)}`],
      ["Separate 224 crops", big(crops) + " MACs", `${pos} × ${big(convMACs(224) + headMACs)}`],
      ["Saving", `${(crops / dense).toFixed(1)}×`, `neighboring windows overlap ${224 - 32} of 224 px`]
    ]);
  }
  function init() {
    $("#fcN").addEventListener("input", () => { N = +$("#fcN").value; render(); });
    $("#fcI").addEventListener("input", () => { idx = +$("#fcI").value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["VGG design rules", "Only 3×3 convs (stride 1, pad 1) and 2×2 max pools (stride 2). Channels 64→128→256→512→512. ReLU after every layer. Three dense layers (4096, 4096, 1000). Mean-RGB subtraction only."],
  ["VGG-16 in numbers", "13 conv + 3 dense layers. 138.4 M params (fc6 alone 102.8 M), 15.5 G MACs per 224² image, 15.1 M activation values (60 MB float32) per image."],
  ["Three 3×3 vs one 7×7", "Same 7×7 receptive field. 27C² vs 49C² weights (7×7 costs 81% more). Three ReLUs instead of one. Without ReLUs: a restricted 7×7 filter (a regularizer). Ablation: 5×5 instead of 3×3 pairs → +7% top-1 error."],
  ["Receptive field recursion", "r ← r + (k − 1)·j, then j ← j·s. VGG-16: conv4_3 92 px (jump 8), conv5_3 196 (jump 16), pool5 212 (jump 32). Late layers add most, because their jump is large."],
  ["Effective receptive field", "Influence is concentrated in the center: 49 paths vs 1 for 3 stacked 3×3. Roughly Gaussian, width grows ~√n while the theoretical RF grows ~n (Luo et al., 2016)."],
  ["Constant compute per stage", "Halving H and W (÷4) while doubling Cin and Cout (×4) keeps MACs per layer constant: 1.85 G for conv1_2, conv2_2, conv3_2 and conv4_2. Stage 5 keeps 512 channels, so a quarter."],
  ["Where the three budgets go", "Params: dense head (74% in fc6). Compute: conv stages 3 and 4 (30% each), head < 1%. Memory: stage 1 (48% of activations)."],
  ["Configurations and ablations", "A=VGG-11, B=13, C=16 with 1×1s, D=VGG-16, E=VGG-19. Depth helps to 16, saturates at 19. C beats B (nonlinearity) but loses to D (spatial context). LRN useless (29.7% vs 29.6%)."],
  ["Why depth stopped at 19", "Optimization, not overfitting: deeper plain nets have higher training error (ResNet's plain-34 28.5% vs plain-18 27.9% top-1, with BN). Shortcuts fixed it."],
  ["Training and testing", "Deep nets initialized from net A (later: Glorot works). Scale jittering S ∈ [256, 512]. Dense eval: fc6 → 7×7 conv, fc7/fc8 → 1×1; score map N/32 − 6. Dense + multi-crop: 24.4% top-1."],
  ["ILSVRC 2014", "2nd in classification: 7.3% top-5 (7 nets); 6.8% post-deadline (2 nets); 7.0% best single net. 1st in localization (25.3%). GoogLeNet won with 6.67%."],
  ["RepVGG (2021)", "Train: 3×3+BN, 1×1+BN and identity BN branches, summed. Deploy: fold BN, pad 1×1 and identity to 3×3, add → one 3×3 conv. Plain B0 72.4% → 75.1%; B3 80.5%. Watch int8 accuracy."]
];

/* ================= questions ================= */
const QS = [
  { id: "p3", type: "numeric", diff: 1,
    stem: "<p>Three stacked 3×3 convolutions each map 256 channels to 256 channels. How many weights do they have in total (no biases)?</p>",
    answer: 1769472, tol: 0, unit: "weights",
    mistakes: { 589824: "That is one layer (9 · 256²). There are three.", 3211264: "That is a single 7×7 layer (49 · 256²), the alternative being compared.", 6912: "Each layer connects all 256 input channels to all 256 outputs: 9 · 256 · 256, not 9 · 256 per layer." },
    explain: "<p>3 · 9 · 256² = 27 · 65,536 = 1,769,472. One 7×7 layer has 49 · 65,536 = 3,211,264, 81% more, for the same receptive field.</p>" },
  { id: "rf4", type: "numeric", diff: 1,
    stem: "<p>What is the receptive field (one side, in pixels) of four stacked stride-1 3×3 convolutions applied directly to the image?</p>",
    answer: 9, tol: 0, unit: "pixels",
    mistakes: { 12: "Each layer adds k − 1 = 2 pixels, not 3. Start from 1: 1 + 4 · 2.", 13: "Each layer adds k − 1 = 2, starting from 1, so 1 + 4 · 2 = 9.", 8: "Start from a receptive field of 1 (a single pixel): 1 + 4 · 2 = 9.", 81: "With stride 1 receptive fields add; they do not multiply." },
    explain: "<p>r = 1 + 4 · (3 − 1) = 9. With stride 1 the jump stays 1, so each layer adds exactly 2 pixels.</p>" },
  { id: "why", type: "single", diff: 1,
    stem: "<p>Which statement best captures why VGG replaced large kernels with stacks of 3×3 convolutions?</p>",
    options: [
      ["A stack has a larger receptive field than the single kernel it replaces.", "Three 3×3 layers have exactly a 7×7 receptive field, the same as one 7×7 layer. The point is to get the same receptive field more cheaply."],
      ["It gives the same receptive field with fewer parameters and more nonlinearities.", "Correct. 27C² instead of 49C² weights for 7×7, and three ReLUs instead of one."],
      ["3×3 kernels need no padding, which simplifies the network.", "VGG pads every 3×3 convolution by 1 pixel to keep the spatial size; padding is still needed."],
      ["A stack needs less activation memory during training.", "The opposite: every intermediate map must be stored for the backward pass, so a stack of three needs two extra maps."]
    ], correct: [1],
    explain: "<p>The paper's ablation backs it up: replacing each pair of 3×3 layers in network B with one 5×5 layer raised top-1 error by 7%.</p>" },
  { id: "jitter", type: "single", diff: 1,
    stem: "<p>What is scale jittering in VGG's training?</p>",
    options: [
      ["Randomly changing the learning rate between steps", "Unrelated: VGG's learning rate followed a fixed step schedule."],
      ["Rescaling each training image so its shorter side is random in [256, 512], then cropping 224×224", "Correct. The same object then appears at sizes that differ by up to 2×, which is scale augmentation."],
      ["Adding Gaussian noise to the weights", "Unrelated; that would be a weight-noise regularizer."],
      ["Averaging predictions over several image scales at test time", "That is multi-scale testing, a separate step at inference."]
    ], correct: [1],
    explain: "<p>It improved VGG-16's single-scale top-1 error from 27.0% (fixed S = 256) to 25.6% (jittered, tested at 384).</p>" },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["AlexNet wins ILSVRC", "OverFeat: dense evaluation of a CNN", "VGG takes 2nd place in ILSVRC classification", "ResNet wins ILSVRC", "Perceptual losses with frozen VGG-16 features", "RepVGG: a plain network passes 80% top-1"],
    start: [3, 5, 0, 2, 4, 1],
    explain: "<p>2012 → 2013 → 2014 → 2015 → 2016 → 2021.</p>" },
  { id: "macs", type: "numeric", diff: 2,
    stem: "<p>A VGG conv layer maps 256 to 256 channels with 3×3 kernels on a 56×56 map (stride 1, same padding). How many multiply-accumulates does it need, in billions? Two decimals.</p>",
    answer: 1.85, tol: 0.02, unit: "G MACs",
    mistakes: { 0.59: "That is the number of weights in millions (9 · 256²). Multiply by the 56 · 56 output positions.", 3.7: "That counts FLOPs (2 per MAC). The question asks for MACs.", 0.21: "Each output position needs 9 · 256 MACs for each of the 256 output channels, not just 9 · 256 in total." },
    explain: "<p>56² · 9 · 256 · 256 ≈ 1.85 × 10⁹, the same as conv1_2 (224² · 9 · 64 · 64): halving the size and doubling the channels cancel.</p>" },
  { id: "fc6", type: "numeric", diff: 2,
    stem: "<p>VGG-16's fc6 maps the 7×7×512 pool5 output to 4,096 units. How many parameters does it have, in millions (including biases)? One decimal.</p>",
    answer: 102.8, tol: 0.05, unit: "M parameters",
    mistakes: { 2.1: "The input is the flattened map: 7 · 7 · 512 = 25,088 values, not 512.", 16.8: "That is fc7 (4,096 → 4,096).", 205.5: "4,096 · 25,088 ≈ 102.8 M; you may have doubled it." },
    explain: "<p>4,096 · (25,088 + 1) ≈ 102.8 M, 74% of VGG-16's 138.4 M parameters. All 13 conv layers together have 14.7 M.</p>" },
  { id: "budgets", type: "multi", diff: 2,
    stem: "<p>In VGG-16, which statements are true? Select all that apply.</p>",
    options: [
      ["The 3×3 layers that keep their channel count in stages 1 to 4 all cost the same number of MACs.", "True: from one stage to the next H·W drops by 4 while Cin·Cout grows by 4. Each costs 1.85 G; the first conv of a stage costs half because only its outputs double."],
      ["Each conv layer has roughly the same number of parameters.", "False. Parameters grow 4× with each channel doubling: 37 K for 64→64, 2.36 M for 512→512."],
      ["Activation memory per layer roughly halves from one stage to the next.", "True: H·W drops by 4, channels double. Stage 1 holds 48% of all activations."],
      ["The dense layers dominate the compute.", "False: they cost 0.12 G of 15.5 G MACs, under 1%. They dominate the parameters."],
      ["Each stage-5 conv costs about a quarter of the MACs of a stage-4 conv that keeps 512 channels.", "True: same channels (512), a quarter of the positions (14² vs 28²)."]
    ], correct: [0, 2, 4],
    explain: "<p>Parameters, compute and memory peak in different places: the head, the middle stages and the first stage.</p>" },
  { id: "cvsd", type: "single", diff: 2,
    stem: "<p>Configuration C uses 1×1 convolutions where configuration D uses 3×3 convolutions, at the same depth and positions. What did the comparison show?</p>",
    options: [
      ["C and D performed the same, so kernel size does not matter.", "D was better: 27.0% vs 28.1% top-1 at a single scale."],
      ["C beat B, so extra nonlinearity helps, but D beat C, so spatial context matters more.", "Correct. A clean ablation: only the kernel size of those layers differs between C and D."],
      ["1×1 convolutions made the network worse than having no extra layers.", "C beat B (28.1% vs 28.7%), and B lacks those layers."],
      ["C was preferred because it was much cheaper.", "C is cheaper (about 11.8 G vs 15.5 G MACs), but D became the standard VGG-16 because it was more accurate."]
    ], correct: [1],
    explain: "<p>The paper concludes that it is \"important to capture spatial context by using conv. filters with non-trivial receptive fields\".</p>" },
  { id: "map", type: "numeric", diff: 2,
    stem: "<p>The fully convolutional VGG-16 (fc6 as a 7×7 convolution, fc7 and fc8 as 1×1) receives a 448×448 image. What is the side length of its class-score map?</p>",
    answer: 8, tol: 0, unit: "positions",
    mistakes: { 14: "That is pool5's side (448/32). fc6 as an unpadded 7×7 convolution then removes 6.", 7: "pool5 is 448/32 = 14 wide, and 14 − 7 + 1 = 8.", 2: "The input is 2 × 224, but the score map is not 2×2: 14 − 6 = 8." },
    explain: "<p>pool5 is 448/32 = 14 wide; an unpadded 7×7 convolution gives 14 − 7 + 1 = 8, so 64 score positions, each corresponding to a 224×224 window, 32 pixels apart.</p>" },
  { id: "rfc43", type: "numeric", diff: 3,
    stem: "<p>What is the receptive field (one side, in pixels) of a unit in VGG-16's conv4_3? VGG-16 has 2, 2, 3, 3, 3 conv layers per stage, 2×2 stride-2 max pooling after each stage.</p>",
    answer: 92, tol: 0, unit: "pixels",
    mistakes: { 21: "That treats every 3×3 layer as adding 2 pixels. After each pooling the jump doubles, so stage-4 layers add 2 · 8 = 16 pixels each.", 24: "You counted the poolings but not the growing jump: after pool3 neighboring units are 8 pixels apart, so each stage-4 3×3 layer adds 16.", 100: "That is pool4, one layer later.", 76: "That is conv4_2. conv4_3 adds another 16." },
    explain: "<p>Track r and the jump j: stage 1 → 5 (j = 1), pool1 → 6 (j = 2); stage 2 → 14, pool2 → 16 (j = 4); stage 3 → 40, pool3 → 44 (j = 8); stage 4 adds 16 per layer: 60, 76, <b>92</b>.</p>" },
  { id: "repcode", type: "code", diff: 3,
    stem: "<p>This function merges a RepVGG block for deployment. All batch normalizations are already folded into the kernels and biases. The merged convolution's outputs do not match the three-branch block. Why?</p><pre><code>def merge(k3, b3, k1, b1, kid, bid):\n    # k3: (C, C, 3, 3); k1 and kid: (C, C, 1, 1)\n    k1_3  = F.pad(k1,  [0, 2, 0, 2])\n    kid_3 = F.pad(kid, [0, 2, 0, 2])\n    return k3 + k1_3 + kid_3, b3 + b1 + bid</code></pre>",
    options: [
      ["The biases must not be added; only the kernels are merged.", "Each branch adds its bias to the output, and convolution is linear, so the merged bias is the sum of the three. Summing them is right."],
      ["The padding puts the 1×1 weights in the top-left corner of the 3×3 kernel instead of the center, so those branches read a pixel shifted by one row and one column.", "Correct. F.pad's list is [left, right, top, bottom]: [0, 2, 0, 2] pads only right and bottom. Use [1, 1, 1, 1]."],
      ["Batch normalization must be folded after the kernels are summed, not before.", "Each branch has its own batch normalization with its own statistics, so each must be folded into its own branch before summing."],
      ["The identity branch cannot be merged because it has no weights.", "It can: the identity is a 1×1 convolution whose kernel is the identity matrix, so it merges like the 1×1 branch."]
    ], correct: [1],
    explain: "<p>A 3×3 convolution with padding 1 centers its kernel on the output pixel. A 1×1 kernel placed at index (0, 0) instead of (1, 1) multiplies the input pixel one row up and one column left. Shapes still match, so nothing crashes; only the outputs are wrong.</p>" },
  { id: "dcomb", type: "single", diff: 3,
    stem: "<p>VGG-16 gets 24.8% top-1 with dense evaluation, 24.6% with 150-crop multi-crop evaluation, and 24.4% when both are averaged. What best explains why the combination helps?</p>",
    options: [
      ["Multi-crop uses more test scales than dense evaluation.", "Both were evaluated at the same three scales (256, 384, 512)."],
      ["The two methods handle borders differently: crops are zero-padded at their edges, dense evaluation sees the real neighboring image. Their errors are partly independent, so averaging them works like an ensemble.", "Correct. The paper attributes the gain to these different boundary conditions."],
      ["Dense evaluation uses different weights for fc6.", "The weights are the same numbers, reshaped into a 7×7 convolution."],
      ["Averaging more predictions always reduces error by the same amount, whatever they are.", "Averaging only helps to the extent that the predictions' errors are not identical; two copies of the same prediction gain nothing."]
    ], correct: [1],
    explain: "<p>Dense evaluation is cheap (one pass) and gives units real context; multi-crop samples different framings with padded borders. In production neither large ensemble of views is usually worth its cost.</p>" },
  { id: "degrade", type: "multi", diff: 3,
    stem: "<p>Plain VGG-style networks stop improving at about 20 layers. Which statements are supported by the evidence? Select all that apply.</p>",
    options: [
      ["Deeper plain networks had higher training error, not only higher test error.", "True. ResNet's plain-34 had higher training error than plain-18 throughout training."],
      ["The cause is overfitting from the larger number of parameters.", "False. Overfitting lowers training error; here training error rose. And adding conv layers barely changes VGG's parameter count."],
      ["A deeper plain network could in principle match a shallower one by learning identity mappings in its extra layers.", "True, which is why higher training error points to an optimization failure: a solution exists but SGD did not find it."],
      ["Batch normalization alone fixes the problem.", "False. ResNet's plain baselines used batch normalization and still degraded (28.5% vs 27.9% top-1 for 34 vs 18 layers)."],
      ["VGG-19 was clearly better than VGG-16.", "False. At a single scale VGG-19 was slightly worse (27.3% vs 27.0%); with jittering and multi-scale testing they tied at 24.8%."]
    ], correct: [0, 2],
    explain: "<p>This is the degradation problem. Residual connections (lesson 3.5) make the identity the default, so extra layers start harmless.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why3", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why did VGG use only 3×3 convolutions? What are the downsides of that choice?",
    model: `<p><b>Why:</b></p>
<ul>
<li>A stack of \\(n\\) stride-1 3×3 layers has the receptive field of one \\((2n+1)\\times(2n+1)\\) layer: two give 5×5, three give 7×7.</li>
<li>Fewer parameters and MACs: \\(27C^2\\) vs \\(49C^2\\) for 7×7; the ratio \\((2n+1)^2/9n\\) grows with the receptive field.</li>
<li>More nonlinearities: one ReLU per layer, so intermediate features can be thresholded before being combined. Without the ReLUs the stack would be a 7×7 filter from a restricted family, which the paper describes as a regularization.</li>
<li>Evidence: replacing each pair of 3×3 layers in network B with a single 5×5 layer raised top-1 error by 7%.</li>
<li>A uniform design made the depth experiment clean and implementations simple; 3×3 later got fast special algorithms (Winograd: 4/9 of the multiplications).</li>
</ul>
<p><b>Downsides:</b></p>
<ul>
<li>More layers means more activation memory for training and more sequential steps (latency at batch 1).</li>
<li>Deeper plain stacks are harder to optimize: VGG needed initialization from a shallower trained net, and plain nets beyond about 20 layers degrade until ResNet.</li>
<li>The effective receptive field is concentrated in the center and grows only like \\(\\sqrt{n}\\), so global context needs many layers or other tools (pooling, dilation, attention).</li>
<li>VGG's overall cost (15.5 G MACs, 138 M parameters) comes from its width and dense head, not from the 3×3 choice itself.</li>
</ul>`,
    must: ["Receptive field equivalence", "Parameter/compute saving with numbers or formula", "Extra nonlinearities"],
    nice: ["Activation memory cost", "Optimization difficulty of deep plain nets", "The 5×5 ablation"],
    senior: ["Effective vs theoretical receptive field", "Separates the 3×3 choice from VGG's overall cost (width, dense head)"],
    flags: ["Claims stacks have a larger receptive field than the equivalent kernel", "Claims 3×3 stacks use less memory"],
    follow: ["When would you still use a large kernel?", "How does a depthwise separable 3×3 change the cost?", "Why do ConvNeXt-style models use 7×7 depthwise kernels?"] },
  { id: "budget", code: "M", label: "Derivation", diff: 2,
    prompt: "On a whiteboard, estimate VGG-16's parameter count, compute per image and training memory for a batch of 32 at 224×224. Show your reasoning.",
    model: `<p><b>Parameters.</b> The dense head dominates: fc6 is \\(25{,}088 \\times 4{,}096 \\approx 103\\) M, fc7 \\(4{,}096^2 \\approx 17\\) M, fc8 \\(4\\) M, so about 124 M. Conv layers: a 512→512 3×3 layer has \\(9 \\cdot 512^2 \\approx 2.4\\) M; there are five of them plus conv4_1 (1.2 M), and stages 1–3 add about 1.7 M, so roughly 15 M. Total ≈ 138 M.</p>
<p><b>Compute.</b> A conv layer costs \\(H W \\cdot 9 C_{in} C_{out}\\). At 224² with 64 channels: \\(224^2 \\cdot 9 \\cdot 64^2 \\approx 1.85\\) G. Halving size and doubling channels keeps that per layer: six layers cost one unit, the first conv of stages 2–4 half a unit each, stage 5's three layers a quarter each, conv1_1 almost nothing: about 8.3 units ≈ 15.4 G, plus 0.12 G for the head: ≈ 15.5 G MACs, or 31 GFLOPs counting multiply and add separately.</p>
<p><b>Activations.</b> Stage 1: two layers of \\(224^2 \\cdot 64 \\approx 3.2\\) M values each plus the pooled map; every later stage roughly halves. Summing conv and pool outputs gives about 15 M values ≈ 60 MB per image in float32; with ReLU masks and backward buffers, budget roughly 2×, so ≈ 120 MB per image × 32 ≈ 4 GB.</p>
<p><b>Fixed part.</b> Weights + gradients + momentum: \\(3 \\times 138\\text{ M} \\times 4\\) bytes ≈ 1.7 GB (Adam: 2.2 GB). Total ≈ 5–6 GB plus framework workspace. Mixed precision roughly halves the activation part; activation checkpointing trades compute for memory.</p>`,
    must: ["fc6 dominates parameters, ≈ 138 M total", "Correct conv MAC formula and ≈ 15 G MACs", "Activations × batch for training memory"],
    nice: ["Constant compute per stage argument", "Weights + grads + optimizer state"],
    senior: ["Framework overhead factor / ReLU masks", "Mentions mixed precision or checkpointing as levers", "MACs vs FLOPs convention"],
    flags: ["Forgets the H·W factor in conv compute", "Ignores activation memory"],
    follow: ["How does memory change at 512×512 input?", "What does activation checkpointing trade?", "How would the numbers change with Adam?"] },
  { id: "stall", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You re-create VGG-19 as in 2014: Gaussian initialization with standard deviation 0.01 for every layer, no BatchNorm, SGD. The training loss stays at about 6.9 for thousands of steps. What is happening and how do you fix it?",
    model: `<p><b>Diagnosis.</b> 6.9 ≈ ln 1000: the network predicts a uniform distribution, so it is learning nothing. In a ReLU network a layer multiplies the activation variance by about \\(\\tfrac12 n \\sigma^2\\), with \\(n\\) the fan-in. With \\(\\sigma = 0.01\\) and \\(n = 9 \\cdot 512 = 4{,}608\\) that factor is ≈ 0.23. After 16 conv layers the signal has shrunk by many orders of magnitude, the logits are near zero, and the backward gradients vanish in the same way. (The paper's literal "variance \\(10^{-2}\\)", \\(\\sigma = 0.1\\), would make the factor ≈ 23 and the signal explode instead; lesson 3.3.)</p>
<p><b>Check:</b> log per-layer activation and gradient standard deviations at initialization; they should stay roughly constant across depth, and here they decay geometrically.</p>
<p><b>Fixes, in order of preference:</b></p>
<ol>
<li>He (Kaiming) initialization, \\(\\sigma = \\sqrt{2/\\text{fan-in}}\\) for ReLU, which keeps the variance factor at 1 (lesson 3.3).</li>
<li>Add BatchNorm after each convolution (lesson 3.4); then initialization matters much less and higher learning rates work.</li>
<li>If staying historical: initialize from a trained shallower network, as the authors did, or use Glorot initialization, which they found also works.</li>
</ol>
<p>Also rule out data problems (labels shuffled, wrong normalization) by overfitting a tiny subset first; a correctly initialized network should drive the loss on 100 images to near zero.</p>`,
    must: ["Recognizes ln(1000) = uniform prediction", "Vanishing activations/gradients from a fixed, too-small scale", "He init and/or BatchNorm as fix"],
    nice: ["Per-layer statistics as diagnostic", "Overfit a tiny batch as a sanity check"],
    senior: ["Quantifies per-layer gain from fan-in", "Mentions the historical shallow-init workaround"],
    flags: ["Suggests training longer or raising LR without diagnosis", "Blames overfitting"],
    follow: ["Why √(2/fan-in) and not √(1/fan-in)?", "Would Adam fix this on its own?", "What happens with He init but 100 layers?"] },
  { id: "choose", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A colleague suggests VGG-16 for two jobs: (a) the feature network of a perceptual loss for a super-resolution model, and (b) the backbone of an on-device classifier. Evaluate both choices.",
    model: `<p><b>(a) Perceptual loss: reasonable.</b> The loss network is frozen and runs only during training, so its inference cost does not ship. VGG's plain stages give feature maps at several resolutions, and perceptual losses and LPIPS-style metrics were developed and tuned with VGG (Johnson et al. used relu2_2 for content; LPIPS recommends its VGG variant as a training loss). Typical practice: normalize inputs as VGG was trained, choose and weight layers, and watch for texture or cross-hatch artifacts from deep layers. Other deep features also work, but have less tuning history.</p>
<p><b>(b) On-device classifier: poor choice.</b> 138 M parameters (≈ 550 MB in float32, ≈ 140 MB in int8) and 15.5 G MACs per 224² image are far beyond typical mobile budgets of a few hundred M MACs and tens of MB. Better: MobileNetV3, EfficientNet-Lite or a small ResNet/RegNet, which reach higher accuracy at a small fraction of the compute. If the target NPU favors plain 3×3 graphs, a RepVGG-style model is a reasonable middle ground, after checking its int8 accuracy. If VGG must be used, at least replace the dense head with global average pooling (−123 M parameters), but compute remains the problem.</p>
<p><b>General point:</b> evaluate a model against the actual constraint of each job: training-only cost versus inference latency, memory and energy on the device.</p>`,
    must: ["(a) acceptable because frozen and training-only", "(b) rejected with cost numbers", "Names a suitable mobile alternative"],
    nice: ["Which VGG layers are used for perceptual losses", "GAP head saves most parameters"],
    senior: ["Distinguishes training-time from inference-time cost", "Mentions RepVGG-style plain graphs and their quantization risk"],
    flags: ["Rejects (a) only because VGG is old", "Accepts (b) without cost analysis"],
    follow: ["Why does a perceptual loss help compared with L2 on pixels?", "How would you measure on-device latency?", "What does int8 quantization change for VGG?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Walk me through the VGG paper. What do its experiments show, and what can you not conclude from them?",
    model: `<p><b>Setup.</b> One family of networks: only 3×3 convolutions (stride 1, padding 1), 2×2 max pooling, channels 64 to 512, three dense layers. Five configurations of 11 to 19 weight layers, trained the same way, compared on ImageNet.</p>
<p><b>What the experiments show:</b></p>
<ul>
<li><b>Depth helps within this family, up to a point:</b> 29.6% → 27.0% top-1 from 11 to 16 layers at a single scale; 19 is no better.</li>
<li><b>Small filters beat large ones at equal receptive field:</b> replacing 3×3 pairs in B with 5×5 layers raised top-1 error by 7%.</li>
<li><b>Spatial context matters more than nonlinearity alone:</b> C (1×1 extras) beats B but loses to D (3×3 in the same places).</li>
<li><b>LRN is useless here</b> (29.7% vs 29.6%).</li>
<li><b>Scale matters:</b> scale jittering in training and multi-scale testing each help (VGG-16: 27.0% → 25.6% → 24.8%); dense and multi-crop evaluation are complementary (24.4%).</li>
</ul>
<p><b>What you cannot conclude:</b></p>
<ul>
<li><b>That depth itself is the cause, separate from compute:</b> deeper configurations also cost more (7.6 G to 19.6 G MACs).</li>
<li><b>That deeper is always better:</b> gains stop at 19 for an optimization reason the paper did not identify; ResNet later showed it is not overfitting.</li>
<li><b>That the training conditions were equal:</b> deeper nets were initialized from net A, a confound the authors later removed with Glorot initialization.</li>
<li><b>Generality:</b> one dataset, one task; the dense head and width were never varied, and GoogLeNet showed the same accuracy at a tenth of the compute.</li>
<li><b>The competition numbers</b> come from ensembles and hundreds of views per image, not from a deployable single model.</li>
</ul>`,
    must: ["States the controlled design (only depth varies)", "Depth result with saturation at 16–19", "At least one limitation (compute confound, initialization, saturation)"],
    nice: ["5×5 ablation and C vs D", "Scale jittering and dense/multi-crop results"],
    senior: ["Explains the depth–compute confound", "Connects saturation to the degradation problem and ResNet"],
    flags: ["Says VGG won ILSVRC 2014 classification", "Claims VGG proved deeper is always better"],
    follow: ["How would you design an experiment that separates depth from compute?", "Why did VGG transfer so well despite losing the competition?", "What would you change in VGG today and why?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l01",
  setup() {
    KS.init(); RF.init(); Vgg.init(); FCN.init();
    Course.onTheme(() => { KS.render(); RF.render(); Vgg.render(); FCN.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
