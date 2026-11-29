/* Lesson 3.5 · ResNet */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));

function rng(seed) {
  let a = seed >>> 0, spare = null;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
}

/* ================= architecture explorer ================= */
const Arch = (function () {
  const CFG = { 18: ["basic", [2, 2, 2, 2]], 34: ["basic", [3, 4, 6, 3]], 50: ["bottleneck", [3, 4, 6, 3]], 101: ["bottleneck", [3, 4, 23, 3]], 152: ["bottleneck", [3, 8, 36, 3]] };
  let depth = 50;
  function build() {
    const [type, blocks] = CFG[depth], exp = type === "basic" ? 1 : 4;
    const rows = [{ name: "stem", out: "56×56×64", spec: "7×7, 64, stride 2 · 3×3 max pool", P: 9408 + 128, M: 112 * 112 * 147 * 64 }];
    let cin = 64, H = 56;
    blocks.forEach((n, si) => {
      const c = [64, 128, 256, 512][si]; let P = 0, M = 0;
      for (let b = 0; b < n; b++) {
        const s = b === 0 && si > 0 ? 2 : 1, Ho = H / s; let cout;
        if (type === "basic") { P += 9 * cin * c + 2 * c + 9 * c * c + 2 * c; M += Ho * Ho * 9 * cin * c + Ho * Ho * 9 * c * c; cout = c; }
        else { P += cin * c + 2 * c + 9 * c * c + 2 * c + c * 4 * c + 8 * c; M += H * H * cin * c + Ho * Ho * 9 * c * c + Ho * Ho * c * 4 * c; cout = 4 * c; }
        if (s !== 1 || cin !== cout) { P += cin * cout + 2 * cout; M += Ho * Ho * cin * cout; }
        cin = cout; H = Ho;
      }
      const spec = type === "basic" ? `[3×3, ${c} · 3×3, ${c}] × ${n}` : `[1×1, ${c} · 3×3, ${c} · 1×1, ${4 * c}] × ${n}`;
      rows.push({ name: `stage ${si + 1}`, out: `${H}×${H}×${c * exp}`, spec, P, M });
    });
    rows.push({ name: "head", out: "1000", spec: `global avg pool · FC ${cin}→1000`, P: cin * 1000 + 1000, M: cin * 1000 });
    const layers = 2 + blocks.reduce((a, n) => a + n, 0) * (type === "basic" ? 2 : 3);
    return { rows, type, layers, exp };
  }
  function drawBlock(type) {
    const svg = $("#svgBlock"); svg.innerHTML = "";
    const acc = css("--accent"), sunk = css("--sunk"), line = css("--line"), ink = css("--ink");
    const ops = type === "basic" ? [["3×3 conv, C", true], ["BN, ReLU", false], ["3×3 conv, C", true], ["BN", false]] : [["1×1 conv, C/4", true], ["BN, ReLU", false], ["3×3 conv, C/4", true], ["BN, ReLU", false], ["1×1 conv, C", true], ["BN", false]];
    const t = svgEl("text", { x: 130, y: 16, "text-anchor": "middle", class: "ks-t" }, svg); t.textContent = type === "basic" ? "basic block" : "bottleneck block";
    const x = 110, w = 150, top = 44, step = type === "basic" ? 46 : 32, hh = type === "basic" ? 30 : 24;
    const tx = svgEl("text", { x, y: 36, "text-anchor": "middle" }, svg); tx.textContent = "x";
    ops.forEach(([lab, conv], i) => {
      const y = top + i * step;
      svgEl("rect", { x: x - w / 2, y, width: w, height: hh, rx: 5, fill: conv ? sunk : "none", stroke: conv ? acc : line, "stroke-width": 1.3 }, svg);
      const l = svgEl("text", { x, y: y + hh / 2 + 4, "text-anchor": "middle", class: conv ? "ks-t" : "" }, svg); l.textContent = lab;
      if (i < ops.length - 1) svgEl("line", { x1: x, y1: y + hh, x2: x, y2: y + step, stroke: line }, svg);
    });
    const yEnd = top + (ops.length - 1) * step + hh, yAdd = yEnd + 22;
    svgEl("line", { x1: x, y1: yEnd, x2: x, y2: yAdd - 9, stroke: line }, svg);
    svgEl("circle", { cx: x, cy: yAdd, r: 9, fill: "none", stroke: ink, "stroke-width": 1.5 }, svg);
    const p = svgEl("text", { x, y: yAdd + 4, "text-anchor": "middle", class: "ks-t" }, svg); p.textContent = "+";
    svgEl("path", { d: `M ${x} 40 C 235 40, 235 40, 235 ${top + 10} L 235 ${yAdd - 10} C 235 ${yAdd}, 235 ${yAdd}, ${x + 9} ${yAdd}`, fill: "none", stroke: css("--hot"), "stroke-width": 2 }, svg);
    const sl = svgEl("text", { x: 244, y: (top + yAdd) / 2, "text-anchor": "middle", transform: `rotate(90 244 ${(top + yAdd) / 2})` }, svg); sl.textContent = "identity (or 1×1 projection)";
    svgEl("line", { x1: x, y1: yAdd + 9, x2: x, y2: yAdd + 26, stroke: line }, svg);
    const r = svgEl("text", { x, y: yAdd + 40, "text-anchor": "middle" }, svg); r.textContent = "ReLU → y";
  }
  function render() {
    const { rows, type, layers } = build();
    drawBlock(type);
    const P = rows.reduce((a, r) => a + r.P, 0), M = rows.reduce((a, r) => a + r.M, 0);
    $("#rsTable").innerHTML = `<thead><tr><th>Part</th><th class="num">Output</th><th>Blocks</th><th class="num">Params</th><th class="num">MACs</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td>${r.name}</td><td class="num">${r.out}</td><td>${r.spec}</td><td class="num">${big(r.P)}</td><td class="num">${big(r.M)}</td></tr>`).join("") +
      `<tr class="tot"><td>total</td><td></td><td>${layers} weight layers</td><td class="num">${big(P)}</td><td class="num">${big(M)}</td></tr></tbody>`;
    const s4 = rows[4];
    $("#rsRes").innerHTML = [
      [`ResNet-${depth} parameters`, big(P), comma(P)],
      ["Multiply-adds per image", big(M), `≈ ${(2 * M / 1e9).toFixed(1)} GFLOPs`],
      ["Stage 4's share", (100 * s4.P / P).toFixed(0) + "% of params", `${(100 * s4.M / M).toFixed(0)}% of compute`],
      ["Compared with VGG-16", (138.36e6 / P).toFixed(1) + "× fewer params", `${(15.47e9 / M).toFixed(1)}× fewer MACs`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() { segInit("rsD", depth, v => { depth = v; render(); }); render(); }
  return { init, render };
})();

/* ================= shattered gradients ================= */
const Shat = (function () {
  const W = 48, NP = 256, NMAX = 50;
  let seed = 1, scaleMode = 0, N = 24, data = null, key = "";
  function compute() {
    const k = `${seed}|${scaleMode}`;
    if (k === key) return;
    const r = rng(seed * 31337);
    const w0 = [], b0 = [];
    for (let i = 0; i < W; i++) { w0.push(r() * 1.5); b0.push(r() * 1.5); }
    const Ws = []; const sd = Math.sqrt(2 / W);
    for (let l = 0; l < NMAX; l++) { const m = new Float64Array(W * W); for (let i = 0; i < W * W; i++) m[i] = r() * sd; Ws.push(m); }
    const v = []; for (let i = 0; i < W; i++) v.push(r() / Math.sqrt(W));
    const alpha = scaleMode ? 1 / Math.sqrt(NMAX) : 1;
    const xs = []; for (let p = 0; p < NP; p++) xs.push(-2 + 4 * p / (NP - 1));
    const gPlain = [], gRes = [];
    const dotv = (t, p) => { let s = 0; const o = p * W; for (let i = 0; i < W; i++) s += v[i] * t[o + i]; return s; };
    let hP = new Float64Array(NP * W), tP = new Float64Array(NP * W);
    xs.forEach((x, p) => { for (let i = 0; i < W; i++) { const z = w0[i] * x + b0[i]; hP[p * W + i] = z > 0 ? z : 0; tP[p * W + i] = z > 0 ? w0[i] : 0; } });
    let hR = Float64Array.from(hP), tR = Float64Array.from(tP);
    const grads = (t) => { const g = new Float64Array(NP); for (let p = 0; p < NP; p++) g[p] = dotv(t, p); return g; };
    gPlain.push(grads(tP)); gRes.push(grads(tR));
    // one layer: z = BN(M h) over the NP inputs; tangent tz = (M t) / sd  (batch statistics treated as constants)
    const layer = (m, h, t) => {
      const z = new Float64Array(NP * W), tz = new Float64Array(NP * W);
      for (let p = 0; p < NP; p++) { const o = p * W; for (let i = 0; i < W; i++) { let s = 0, st = 0; const mo = i * W; for (let j = 0; j < W; j++) { s += m[mo + j] * h[o + j]; st += m[mo + j] * t[o + j]; } z[o + i] = s; tz[o + i] = st; } }
      for (let i = 0; i < W; i++) {
        let mu = 0; for (let p = 0; p < NP; p++) mu += z[p * W + i]; mu /= NP;
        let va = 0; for (let p = 0; p < NP; p++) { const d = z[p * W + i] - mu; va += d * d; } const sd = Math.sqrt(va / NP) + 1e-5;
        for (let p = 0; p < NP; p++) { z[p * W + i] = (z[p * W + i] - mu) / sd; tz[p * W + i] /= sd; }
      }
      return [z, tz];
    };
    for (let l = 0; l < NMAX; l++) {
      const m = Ws[l];
      let [z, tz] = layer(m, hP, tP);
      for (let k = 0; k < NP * W; k++) { const on = z[k] > 0; hP[k] = on ? z[k] : 0; tP[k] = on ? tz[k] : 0; }
      [z, tz] = layer(m, hR, tR);
      for (let k = 0; k < NP * W; k++) { if (z[k] > 0) { hR[k] += alpha * z[k]; tR[k] += alpha * tz[k]; } }
      gPlain.push(grads(tP)); gRes.push(grads(tR));
    }
    const corr = (g) => { let mx = 0, my = 0; const n = NP - 1; for (let i = 0; i < n; i++) { mx += g[i]; my += g[i + 1]; } mx /= n; my /= n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const a = g[i] - mx, b = g[i + 1] - my; sxy += a * b; sxx += a * a; syy += b * b; } return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0; };
    data = { xs, gPlain, gRes, cP: gPlain.map(corr), cR: gRes.map(corr) };
    key = k;
  }
  function render() {
    compute();
    const svg = $("#svgShat"); svg.innerHTML = "";
    const x0 = 50, x1 = 664;
    const panel = (g, y0, h, col, title) => {
      const mx = Math.max(1e-12, ...Array.from(g).map(Math.abs));
      const X = i => x0 + i / (NP - 1) * (x1 - x0), Y = vv => y0 + h / 2 - vv / mx * (h / 2 - 2);
      svgEl("line", { x1: x0, y1: y0 + h / 2, x2: x1, y2: y0 + h / 2, stroke: css("--line") }, svg);
      let d = ""; for (let i = 0; i < NP; i++) d += (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(g[i]).toFixed(1);
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 1.4 }, svg);
      const t = svgEl("text", { x: x0, y: y0 + 2, class: "ks-t" }, svg); t.textContent = title;
    };
    panel(data.gPlain[N], 14, 80, css("--hot"), `plain, ${N} blocks: df/dx over x ∈ [−2, 2]`);
    panel(data.gRes[N], 112, 80, css("--accent"), `residual, ${N} blocks`);
    // correlation chart
    const cy0 = 222, cy1 = 300, X = l => x0 + l / NMAX * (x1 - x0), Y = c => cy1 - Math.max(-0.2, Math.min(1, c)) / 1 * (cy1 - cy0);
    const tt = svgEl("text", { x: x0, y: cy0 - 8, class: "ks-t" }, svg); tt.textContent = "correlation of gradients at neighboring inputs, by number of blocks";
    [0, 0.5, 1].forEach(c => { svgEl("line", { x1: x0, y1: Y(c), x2: x1, y2: Y(c), stroke: css("--line"), "stroke-width": 0.6 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(c) + 4, "text-anchor": "end" }, svg); t.textContent = c; });
    [0, 10, 20, 30, 40, 50].forEach(l => { const t = svgEl("text", { x: X(l), y: cy1 + 14, "text-anchor": "middle" }, svg); t.textContent = l; });
    const path = (arr, col) => { let d = ""; arr.forEach((c, l) => { d += (l ? "L" : "M") + X(l).toFixed(1) + " " + Y(c).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2 }, svg); };
    path(data.cP, css("--hot")); path(data.cR, css("--accent"));
    svgEl("line", { x1: X(N), y1: cy0, x2: X(N), y2: cy1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    $("#shInfo").innerHTML = `after ${N} blocks: neighbor correlation plain <b>${data.cP[N].toFixed(2)}</b>, residual <b>${data.cR[N].toFixed(2)}</b>` +
      ` · white noise would give 0, a smooth function close to 1`;
  }
  function init() {
    $("#shN").addEventListener("input", e => { N = +e.target.value; $("#shNOut").textContent = N; render(); });
    segInit("shA", 0, v => { scaleMode = v; render(); });
    $("#shSeed").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= paths ================= */
const Paths = (function () {
  const lgam = (x) => { // Lanczos log-gamma
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += c[j] / ++y; return -tmp + Math.log(2.5066282746310005 * ser / x);
  };
  const lC = (n, k) => lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1);
  function render() {
    const n = +$("#paN").value, g = +$("#paG").value;
    $("#paNOut").textContent = n; $("#paGOut").textContent = g.toFixed(2);
    const cnt = [], con = [];
    for (let k = 0; k <= n; k++) { cnt.push(Math.exp(lC(n, k) - n * Math.LN2)); con.push(Math.exp(lC(n, k) + k * Math.log(g) - n * Math.log(1 + g))); }
    const svg = $("#svgPaths"); svg.innerHTML = "";
    const x0 = 46, x1 = 664, y0 = 16, y1 = 200, mx = Math.max(...cnt, ...con);
    const bw = (x1 - x0) / (n + 1), X = k => x0 + k * bw, Y = v => y1 - v / mx * (y1 - y0);
    cnt.forEach((v, k) => svgEl("rect", { x: X(k), y: Y(v), width: Math.max(1, bw * 0.48), height: y1 - Y(v), fill: css("--accent"), "fill-opacity": 0.75 }, svg));
    con.forEach((v, k) => svgEl("rect", { x: X(k) + bw * 0.5, y: Y(v), width: Math.max(1, bw * 0.48), height: y1 - Y(v), fill: css("--hot"), "fill-opacity": 0.8 }, svg));
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    const ticks = n <= 20 ? 5 : n <= 60 ? 10 : 20;
    for (let k = 0; k <= n; k += ticks) { const t = svgEl("text", { x: X(k) + bw / 2, y: y1 + 14, "text-anchor": "middle" }, svg); t.textContent = k; }
    const xl = svgEl("text", { x: x1, y: y1 + 30, "text-anchor": "end" }, svg); xl.textContent = "path length k (residual branches traversed)";
    [["share of paths", css("--accent")], ["share of gradient", css("--hot")]].forEach(([lab, c], k) => { svgEl("rect", { x: x0 + 8 + k * 150, y: y0, width: 12, height: 12, fill: c }, svg); const t = svgEl("text", { x: x0 + 26 + k * 150, y: y0 + 10 }, svg); t.textContent = lab; });
    let peak = 0; con.forEach((v, k) => { if (v > con[peak]) peak = k; });
    let cum = 0, lo = -1, hi = -1; con.forEach((v, k) => { cum += v; if (lo < 0 && cum >= 0.05) lo = k; if (hi < 0 && cum >= 0.95) hi = k; });
    $("#paInfo").innerHTML = `2<sup>${n}</sup> ≈ <b>${Math.pow(2, n).toExponential(1)}</b> paths · typical path length <b>${(n / 2).toFixed(1)}</b> ± ${(Math.sqrt(n) / 2).toFixed(1)} branches · gradient-weighted paths peak at <b>k = ${peak}</b> (formula n·g/(1+g) ≈ ${(n * g / (1 + g)).toFixed(1)}), 90% of the gradient from k = <b>${lo}–${hi}</b>`;
  }
  function init() { ["paN", "paG"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Degradation problem", "Deeper plain nets get higher training error (plain-34 28.54% vs plain-18 27.94% top-1). Not overfitting; an optimization difficulty."],
  ["Residual block", "y = ReLU(x + F(x)). Identity is F = 0: easy to reach. Shortcut with no parameters (or a 1×1 projection when shapes change)."],
  ["Basic vs bottleneck", "Basic: two 3×3 (18C²). Bottleneck: 1×1 down to C/4, 3×3, 1×1 up (17C²/16). At C = 256: 1.18 M vs 70 K weights."],
  ["ResNet layouts", "18 [2,2,2,2], 34 [3,4,6,3] basic; 50 [3,4,6,3], 101 [3,4,23,3], 152 [3,8,36,3] bottleneck. Stem 7×7/2 + pool; GAP + FC."],
  ["ResNet-50 in numbers", "25.6 M params, ≈ 4.1 G multiply-adds (3.8 G in the original v1). ResNet-152: 60 M, 11.3 G — still less than VGG-16 (15.3 G)."],
  ["ILSVRC / COCO 2015", "3.57% top-5 (ensemble). COCO detection: VGG-16 → ResNet-101 raised mAP 21.2 → 27.2 (+28% relative)."],
  ["Shortcut options", "A: zero-pad channels. B: projection only where shapes change (standard). C: projection everywhere. C ≳ B > A, all ≫ plain."],
  ["Gradient", "x_L = x_l + Σ F_i ⇒ ∂L/∂x_l = ∂L/∂x_L · (1 + ∂ΣF_i/∂x_l). The 1 passes gradient straight down."],
  ["Identity mappings (2016)", "Scaled shortcut λ ⇒ factor λ^(L−l). Pre-activation: BN-ReLU-conv inside the branch, nothing after the add. 1001 layers: 4.62% on CIFAR-10."],
  ["Ensemble view", "2^n paths; deleting one block barely hurts; most gradient from short paths (10–34 layers in a 110-layer ResNet)."],
  ["Shattered gradients", "In deep plain nets, input gradients decorrelate into white noise; residual nets keep them correlated (Balduzzi et al., 2017)."],
  ["Variance growth", "Var(x_{i+1}) = Var(x_i) + Var(F). Fixes: BN in the branch, zero-init last BN γ, branch scaling (Fixup, 1/√N)."]
];

/* ================= questions ================= */
const QS = [
  { id: "degr", type: "single", diff: 1,
    stem: "<p>What is the degradation problem that motivated ResNet?</p>",
    options: [
      ["Deeper networks overfit more", "Deeper plain networks also had higher training error, which overfitting cannot explain."],
      ["Deeper plain networks reach higher training error than shallower ones, even though they could represent the shallow solution", "Correct."],
      ["Image quality degrades in deeper layers", "Not the meaning."],
      ["Accuracy degrades when the input resolution drops", "Unrelated."]
    ], correct: [1],
    explain: "plain-34 had 28.54% top-1 error vs 27.94% for plain-18; with residual connections 34 layers gave 25.03%." },
  { id: "notvan", type: "single", diff: 2,
    stem: "<p>Why did He et al. argue the degradation problem was not caused by vanishing gradients?</p>",
    options: [
      ["Their plain networks used BatchNorm, and they verified that forward signals and backward gradients had healthy magnitudes.", "Correct. They attributed it to optimization difficulty."],
      ["They used sigmoid activations.", "They used ReLU."],
      ["They trained for only one epoch.", "No."],
      ["Their networks had no gradients.", "No."]
    ], correct: [0],
    explain: "A common wrong interview answer is that ResNets 'solve vanishing gradients'." },
  { id: "bneck", type: "numeric", diff: 2,
    stem: "<p>A bottleneck block at 256 channels has a 1×1 conv 256→64, a 3×3 conv 64→64 and a 1×1 conv 64→256. How many conv weights does it have (no biases)?</p>",
    answer: 69632, tol: 0, unit: "weights",
    mistakes: { 1179648: "That is a basic block with two 3×3 convolutions at 256 channels.", 53248: "You counted only one of the two 1×1 convs: add another 16,384.", 36864: "That is only the 3×3 conv; add the two 1×1 convs (16,384 each)." },
    explain: "256·64 + 9·64·64 + 64·256 = 16,384 + 36,864 + 16,384 = 69,632, about 17× fewer than two 3×3 convs at 256 channels." },
  { id: "proj", type: "numeric", diff: 2,
    stem: "<p>At the start of a stage, a projection shortcut maps 256 channels to 512 with a strided 1×1 convolution (no bias). How many weights does it have?</p>",
    answer: 131072, tol: 0, unit: "weights",
    mistakes: { 1179648: "A 1×1 kernel has one weight per channel pair, not nine.", 768: "Each of the 512 outputs connects to all 256 inputs: 256 · 512." },
    explain: "256 · 512 = 131,072. Option A (zero padding) would need none." },
  { id: "layers", type: "numeric", diff: 1,
    stem: "<p>A ResNet has bottleneck blocks with stage depths [3, 4, 6, 3]. Counting each block's convolutions, the stem convolution and the final dense layer (not projection shortcuts), how many weight layers does it have?</p>",
    answer: 50, tol: 0, unit: "layers",
    mistakes: { 34: "That would be basic blocks (2 convs each). Bottlenecks have 3.", 48: "Add the stem convolution and the final dense layer.", 16: "That is the number of blocks; each has 3 convolutions." },
    explain: "16 blocks × 3 + 2 = 50: ResNet-50." },
  { id: "paths", type: "numeric", diff: 1,
    stem: "<p>How many distinct input-to-output paths does a network of 10 residual blocks have, in the unraveled view?</p>",
    answer: 1024, tol: 0, unit: "paths",
    mistakes: { 20: "Each block doubles the number of paths: 2¹⁰.", 11: "That counts possible path lengths (0 to 10), not paths.", 100: "2¹⁰ = 1024." },
    explain: "Each block can be passed through or skipped: 2¹⁰ = 1024." },
  { id: "lam", type: "numeric", diff: 2,
    stem: "<p>Suppose each shortcut scales its input by λ = 0.9. By what factor is the direct gradient term attenuated across 50 blocks? Four decimals.</p>",
    answer: 0.0052, tol: 0.0002, unit: "×",
    mistakes: { 0.9: "The factor compounds: 0.9⁵⁰.", 45: "Multiply, don't add: 0.9 · 0.9 · …" },
    explain: "0.9⁵⁰ ≈ 0.0052. Only λ = 1 preserves the direct path at any depth (Identity Mappings, 2016)." },
  { id: "preact", type: "single", diff: 2,
    stem: "<p>What is the order of operations in a pre-activation residual branch?</p>",
    options: [
      ["conv → BN → ReLU → conv → BN, add, then ReLU", "That is the original (post-activation) block."],
      ["BN → ReLU → conv → BN → ReLU → conv, then add, with nothing after the addition", "Correct. The shortcut path stays a pure identity."],
      ["ReLU → conv → add → BN", "Not a standard block."],
      ["conv → add → BN → ReLU", "That normalizes the shortcut path too."]
    ], correct: [1],
    explain: "Moving BN and ReLU into the branch makes the sum x_L = x_l + ΣF exact; transformers' pre-norm is the same idea." },
  { id: "lesion", type: "single", diff: 2,
    stem: "<p>Veit et al. deleted single blocks from a trained ResNet at test time. What happened?</p>",
    options: [
      ["Accuracy collapsed, as with VGG.", "Deleting a VGG layer collapses accuracy; ResNets were robust."],
      ["Accuracy barely changed for most blocks (except downsampling ones) and degraded smoothly as more were removed, like an ensemble losing members.", "Correct."],
      ["Accuracy improved.", "Not on average."],
      ["The network failed to run.", "Shapes are unchanged when a non-downsampling block is removed."]
    ], correct: [1],
    explain: "Evidence for the view of ResNets as ensembles of many relatively shallow paths." },
  { id: "short", type: "multi", diff: 2,
    stem: "<p>Which statements about ResNet's shortcut options are true? Select all that apply.</p>",
    options: [
      ["Option A pads the extra channels with zeros and adds no parameters.", "True."],
      ["Option B uses 1×1 projections only where dimensions change.", "True. It became the standard."],
      ["Option C (projections everywhere) was much better than B.", "False: only marginally, attributed to its extra parameters."],
      ["All three were clearly better than the plain network.", "True."]
    ], correct: [0, 1, 3],
    explain: "Projections are not essential to fix degradation; identity shortcuts do the work." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This block works in stage 1 but crashes at the first block of stage 2, which uses stride 2 and 64 → 128 channels. Why?</p><pre>class Block(nn.Module):\n    def __init__(self, cin, cout, stride):\n        super().__init__()\n        self.c1 = nn.Conv2d(cin, cout, 3, stride, 1, bias=False)\n        self.b1 = nn.BatchNorm2d(cout)\n        self.c2 = nn.Conv2d(cout, cout, 3, 1, 1, bias=False)\n        self.b2 = nn.BatchNorm2d(cout)\n    def forward(self, x):\n        out = F.relu(self.b1(self.c1(x)))\n        out = self.b2(self.c2(out))\n        return F.relu(out + x)</pre>",
    options: [
      ["The second convolution needs stride 2 as well.", "Then the branch would downsample twice."],
      ["The shortcut adds x unchanged: x has 64 channels at full resolution while out has 128 channels at half resolution. A projection (strided 1×1 conv + BN) or zero-padding shortcut is needed when shapes change.", "Correct."],
      ["ReLU must not be applied after the addition.", "The original ResNet does; pre-activation moves it, but that does not cause a crash."],
      ["BatchNorm cannot follow a strided convolution.", "It can."]
    ], correct: [1],
    explain: "torchvision passes a 'downsample' module for exactly this case." },
  { id: "zero", type: "single", diff: 2,
    stem: "<p>Why is the last BatchNorm scale γ in each residual branch often initialized to zero?</p>",
    options: [
      ["To prune the block permanently", "γ is trained and grows from zero."],
      ["So every block starts as the identity: the network initially behaves like a shallower one, which stabilizes early training, especially with large batches.", "Correct (Goyal et al., 2017)."],
      ["To prevent the shortcut from carrying gradient", "The shortcut still carries gradient; the branch is what starts silent."],
      ["To save memory", "No effect on memory."]
    ], correct: [1],
    explain: "The gradient to γ is non-zero, so branches switch on during training." },
  { id: "deep", type: "single", diff: 2,
    stem: "<p>On CIFAR-10, the 1202-layer ResNet reached below 0.1% training error but 7.93% test error, worse than the 110-layer network's 6.43%. What is the best explanation?</p>",
    options: [
      ["The degradation problem returned.", "Training error was excellent, so optimization succeeded."],
      ["Overfitting: 19.4 M parameters on a small dataset without strong regularization.", "Correct, as the authors suggested."],
      ["Vanishing gradients", "Training error shows gradients flowed."],
      ["A bug in the shortcut", "No."]
    ], correct: [1],
    explain: "Residual connections fixed optimization; capacity then has to be matched to data and regularization." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["LSTM: additive cell-state updates", "Highway networks: gated shortcuts", "ResNet: identity shortcuts, 152 layers", "Identity Mappings: pre-activation, 1001 layers", "Transformer: residual connections around every sublayer"],
    start: [2, 4, 0, 3, 1],
    explain: "1997 → May 2015 → Dec 2015 → 2016 → 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain why residual connections allow much deeper networks to train. Avoid the vague answer \"they fix vanishing gradients\".",
    model: `<p><b>The problem they fix.</b> Deeper plain networks (with BN and good initialization) reached higher <i>training</i> error than shallower ones: the degradation problem. Since adding identity layers to a trained shallow network would give a deeper one with equal error, the issue is that SGD fails to find such solutions in deep plain stacks.</p>
<p><b>Mechanisms:</b></p>
<ol>
<li><b>Identity is the default.</b> A block computes \\(x + F(x)\\); the identity corresponds to \\(F = 0\\), easily reached by shrinking weights. Each block only needs to learn a correction, which is easy when the optimal mapping is close to identity.</li>
<li><b>Direct gradient path.</b> Unrolled, \\(x_L = x_l + \\sum F_i\\), so \\(\\partial L/\\partial x_l = \\partial L/\\partial x_L (1 + \\partial \\sum F_i/\\partial x_l)\\): every block receives the top gradient directly, and the Jacobians are near-identity, so products stay well-conditioned.</li>
<li><b>Structured gradients.</b> In deep plain nets gradients with respect to inputs decorrelate (shattered gradients); residual nets keep them correlated, so gradient steps are informative.</li>
<li><b>Ensemble of short paths.</b> \\(2^n\\) paths of mostly moderate length; training effectively optimizes many shallower networks jointly, which is easier.</li>
</ol>
<p>Practical evidence: plain-34 28.5% vs ResNet-34 25.0% top-1; ResNets trained to 152 layers on ImageNet and 1000+ on CIFAR.</p>`,
    must: ["Describes the degradation problem (training error)", "Identity is easy to represent (F = 0)", "Gradient decomposition with the identity term"],
    nice: ["Shattered gradients or ensemble view", "Numbers from the paper"],
    senior: ["Explicitly distinguishes from vanishing gradients (BN already present)", "Mentions near-identity Jacobian conditioning"],
    flags: ["Only says 'fixes vanishing gradients'", "Claims ResNets prevent overfitting"],
    follow: ["Why must the shortcut be an identity rather than a learned layer?", "Why does the ensemble view predict robustness to deleting blocks?", "How do transformers use the same idea?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the gradient through a stack of pre-activation residual blocks, then show what happens if every shortcut is scaled by a constant λ.",
    model: `<p><b>Identity shortcuts.</b> \\(x_{i+1} = x_i + F_i(x_i)\\). Unrolling from \\(l\\) to \\(L\\): \\(x_L = x_l + \\sum_{i=l}^{L-1} F_i(x_i)\\). Chain rule:</p>
\\[ \\frac{\\partial L}{\\partial x_l} = \\frac{\\partial L}{\\partial x_L}\\Big(1 + \\frac{\\partial}{\\partial x_l}\\sum_{i=l}^{L-1}F_i\\Big). \\]
<p>The term \\(\\partial L/\\partial x_L\\) arrives unchanged at any depth; for it to be cancelled, the second term would have to equal exactly −1 for all examples in a batch, which is unlikely. Equivalently, each block's Jacobian is \\(I + J_{F_i}\\).</p>
<p><b>Scaled shortcuts.</b> \\(x_{i+1} = \\lambda x_i + F_i(x_i)\\) gives</p>
\\[ x_L = \\lambda^{L-l} x_l + \\sum_{i=l}^{L-1}\\lambda^{L-1-i}F_i(x_i), \\]
<p>so the direct gradient becomes \\(\\lambda^{L-l}\\,\\partial L/\\partial x_L\\). For \\(\\lambda \\lt 1\\) it vanishes exponentially (0.9¹⁰⁰ ≈ 3·10⁻⁵), for \\(\\lambda > 1\\) it explodes; the gradient must then flow through the branches, as in a plain network. This is why gates, dropout or convolutions on the shortcut hurt, and why pre-activation (no ReLU after the add) is preferred: it keeps the whole shortcut path an exact identity.</p>`,
    must: ["Unrolled form x_L = x_l + ΣF", "Gradient with the additive 1 term", "λ^(L−l) factor for scaled shortcuts"],
    nice: ["Numbers for λ ≠ 1", "Link to pre-activation"],
    senior: ["Jacobian I + J_F view", "Why exact cancellation is unlikely"],
    flags: ["Multiplies Jacobians for the residual case", "Ignores the post-addition ReLU issue"],
    follow: ["What about a learnable gate (highway network)?", "How does BN on the shortcut path change things?", "Where else does λ < 1 appear naturally?"] },
  { id: "prepost", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare original (post-activation) and pre-activation residual blocks, and residual connections with highway networks' gated shortcuts. Which would you use today and why?",
    model: `<p><b>Post-activation (2015):</b> \\(y = \\text{ReLU}(x + \\text{BN}(\\text{conv}(\\text{ReLU}(\\text{BN}(\\text{conv}(x))))))\\). The ReLU after the addition makes the shortcut path nonlinear: across many blocks, the signal passes through many ReLUs, and the "clean" gradient path is not exact. Works very well up to ~150 layers; standard torchvision ResNets use it.</p>
<p><b>Pre-activation (2016):</b> branch = BN → ReLU → conv → BN → ReLU → conv; \\(y = x + \\text{branch}(x)\\). The shortcut path is an exact identity from input to output; BN also regularizes the branch input. Better at extreme depth (1001-layer CIFAR ResNet 4.62%, ResNet-200 on ImageNet) and the template for transformer pre-norm. Needs a final BN-ReLU before the head.</p>
<p><b>Highway networks:</b> \\(y = T(x)\\,H(x) + (1 - T(x))\\,x\\) with a learned sigmoid gate \\(T\\). The gate can close the shortcut, which in the λ analysis behaves like λ < 1; they did not show gains at extreme depth comparable to ResNet and add parameters. ResNet's ungated identity is simpler and always open.</p>
<p><b>Today:</b> for CNNs, ResNet-style (often post-activation in standard backbones for pretrained weights, pre-activation or ConvNeXt-style "norm inside branch" for new designs); zero-init the last BN γ or use layer scale. For transformers, pre-norm residual streams with LayerNorm. Gated shortcuts are rarely used, though gating survives inside branches (e.g. GLU MLPs, SE).</p>`,
    must: ["Correct ordering of both block types", "Pre-activation keeps the shortcut an exact identity", "Highway gate as a learned, closable shortcut"],
    nice: ["Extreme-depth results", "Connection to transformer pre-norm"],
    senior: ["Practical choice reasoning (pretrained weights, zero-init/layer scale)", "Gate as λ < 1 in the propagation analysis"],
    flags: ["Says gates are strictly better", "Puts BN on the shortcut"],
    follow: ["What is 'layer scale' in ConvNeXt/CaiT?", "Why do pre-norm transformers need a final LayerNorm?", "Is post-norm ever preferred?"] },
  { id: "bigbatch", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You scale ResNet-50 training from 256 to 8,192 images per batch on 32 GPUs. With the learning rate scaled linearly to 3.2, the loss spikes and diverges in the first epoch. What do you do?",
    model: `<p>This is the setting of Goyal et al. (2017), "ImageNet in 1 hour". Linear scaling of the learning rate (\\(\\eta = 0.1 \\times B/256\\)) is right in the long run, but at the start of training the network changes rapidly and the large step is unstable.</p>
<p><b>Fixes:</b></p>
<ol>
<li><b>Gradual warmup:</b> ramp the learning rate linearly from 0.1 to 3.2 over the first ~5 epochs.</li>
<li><b>Zero-init the last BN γ of each residual block</b>, so every block starts as the identity and the network effectively starts shallow.</li>
<li><b>BN statistics per GPU:</b> keep the per-GPU batch for BN at a sensible size (32 per GPU is fine); don't accidentally normalize over tiny per-device batches.</li>
<li><b>Implementation details:</b> apply weight decay consistently (not to BN parameters and biases is common); scale the loss correctly when averaging gradients across workers; momentum correction when changing the learning rate.</li>
<li>Beyond ~8K: layer-wise adaptive rate scaling (LARS/LAMB) keeps per-layer update/weight ratios bounded.</li>
</ol>
<p><b>Diagnose:</b> log per-layer weight and gradient norms and the update-to-weight ratio in the first hundred steps; a spike that starts in a few layers points to those layers' effective learning rate. Verify that the 8K run with warmup matches the 256 baseline's accuracy curve as a function of epochs.</p>`,
    must: ["Learning-rate warmup", "Zero-init residual γ or equivalent", "At least one implementation check (BN per-GPU batch, loss averaging, weight decay)"],
    nice: ["Linear scaling rule stated", "LARS/LAMB for larger batches"],
    senior: ["Monitors update/weight ratios per layer", "Compares curves per epoch against the baseline"],
    flags: ["Simply lowers the learning rate back to 0.1", "Blames the dataset"],
    follow: ["Why does warmup help mechanistically?", "How does SyncBN change this setup?", "What generalization differences appear at very large batch sizes?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l05",
  setup() {
    Arch.init(); Shat.init(); Paths.init();
    Course.onTheme(() => { Arch.render(); Shat.render(); Paths.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
