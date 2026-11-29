/* Lesson 3.7 · Channel and spatial attention */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const sig = (x) => 1 / (1 + Math.exp(-x));

/* ================= SE toy ================= */
const SE = (function () {
  const N = 64, NAMES = ["horizontal edges", "vertical edges", "blobs", "diagonal edges"];
  let img = 3, imgs = null, maps = null, norms = null;
  function makeImages() {
    const mk = (f) => { const a = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = f(x, y); return a; };
    const hs = (x, y) => (Math.floor(y / 4) % 2 ? 0.9 : 0.15);
    const vs = (x, y) => (Math.floor(x / 4) % 2 ? 0.9 : 0.15);
    const dots = (x, y) => { const dx = ((x + 5) % 10) - 5, dy = ((y + 5) % 10) - 5; return dx * dx + dy * dy <= 5 ? 0.9 : 0.15; };
    const mixed = (x, y) => x < 32 ? hs(x, y) : (y >= 32 ? dots(x, y) : 0.5);
    return [mk(hs), mk(vs), mk(dots), mk(mixed)];
  }
  function conv(a, k, sz) {
    const o = new Float32Array(N * N), h = Math.floor(sz / 2);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0;
      for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) { const yy = Math.min(N - 1, Math.max(0, y + j)), xx = Math.min(N - 1, Math.max(0, x + i)); s += k[(j + h) * sz + (i + h)] * a[yy * N + xx]; }
      o[y * N + x] = s;
    }
    return o;
  }
  const SY = [-1, -2, -1, 0, 0, 0, 1, 2, 1], SX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const DOG = (() => { const k = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const r2 = i * i + j * j; k.push(Math.exp(-r2 / 1.2) - 0.45 * Math.exp(-r2 / 5)); } const m = k.reduce((a, v) => a + v, 0) / 25; return k.map(v => v - m); })();
  const DG = [2, 1, 0, 1, 0, -1, 0, -1, -2];
  function features(a) {
    return [conv(a, SY, 3).map(Math.abs), conv(a, SX, 3).map(Math.abs), conv(a, DOG, 5).map(v => Math.max(0, v)), conv(a, DG, 3).map(Math.abs)];
  }
  function prepare() {
    imgs = makeImages();
    maps = imgs.map(features);
    norms = [0, 1, 2, 3].map(c => Math.max(...maps.map(m => Math.max(...m[c]))) || 1);
  }
  function paint(cv, arr, scale, tint) {
    const g = cv.getContext("2d"), d = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, arr[i] / scale)); const o = 4 * i; d.data[o] = tint[0] * v + 18 * (1 - v); d.data[o + 1] = tint[1] * v + 20 * (1 - v); d.data[o + 2] = tint[2] * v + 26 * (1 - v); d.data[o + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  const TINTS = [[110, 160, 255], [255, 170, 80], [120, 220, 150], [225, 140, 235]];
  function render() {
    if (!maps) prepare();
    const a = +$("#seA").value; $("#seAOut").textContent = a.toFixed(1);
    const useMax = $("#seMax").checked, sp = $("#seSp").checked;
    const F = maps[img].map((m, c) => m.map(v => v / norms[c]));
    paint($("#seInput"), imgs[img], 1, [255, 255, 255]);
    const z = F.map(m => useMax ? Math.max(...m) : m.reduce((s, v) => s + v, 0) / m.length);
    const mu = z.reduce((s, v) => s + v, 0) / 4, sd = Math.sqrt(z.reduce((s, v) => s + (v - mu) ** 2, 0) / 4) + 1e-6;
    const gates = z.map(v => sig(a * (v - mu) / sd));
    const G = F.map((m, c) => m.map(v => v * gates[c]));
    let smap = null;
    if (sp) {
      const comb = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) { let s = 0, mx = 0; for (let c = 0; c < 4; c++) { s += G[c][i]; mx = Math.max(mx, G[c][i]); } comb[i] = 0.5 * (s / 4 + mx); }
      const bl = new Float32Array(N * N), h = 3;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, n = 0; for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) { const yy = y + j, xx = x + i; if (yy >= 0 && yy < N && xx >= 0 && xx < N) { s += comb[yy * N + xx]; n++; } } bl[y * N + x] = s / n; }
      const m2 = bl.reduce((s, v) => s + v, 0) / bl.length, s2 = Math.sqrt(bl.reduce((s, v) => s + (v - m2) ** 2, 0) / bl.length) + 1e-6;
      smap = bl.map(v => sig(3 * (v - m2) / s2));
      for (let c = 0; c < 4; c++) for (let i = 0; i < N * N; i++) G[c][i] *= smap[i];
    }
    for (let c = 0; c < 4; c++) { paint($("#seB" + c), F[c], 1, TINTS[c]); paint($("#seA" + c), G[c], 1, TINTS[c]); }
    const scv = $("#seSpMap"); if (sp) paint(scv, smap, 1, [255, 210, 90]); else scv.getContext("2d").clearRect(0, 0, N, N);
    $("#seSpCap").textContent = sp ? "spatial map" : "spatial map (off)";
    // bars
    const svg = $("#svgSe"); svg.innerHTML = "";
    const x0 = 20, colw = 160, y1 = 116, hmax = 76;
    const zmax = Math.max(...z, 1e-6);
    for (let c = 0; c < 4; c++) {
      const x = x0 + c * colw;
      const lab = svgEl("text", { x: x + 50, y: 140, "text-anchor": "middle" }, svg); lab.textContent = NAMES[c];
      svgEl("rect", { x: x + 10, y: y1 - z[c] / zmax * hmax, width: 34, height: z[c] / zmax * hmax, rx: 3, fill: css("--muted"), "fill-opacity": 0.7 }, svg);
      svgEl("rect", { x: x + 56, y: y1 - gates[c] * hmax, width: 34, height: gates[c] * hmax, rx: 3, fill: css("--accent") }, svg);
      const t1 = svgEl("text", { x: x + 27, y: y1 - z[c] / zmax * hmax - 4, "text-anchor": "middle" }, svg); t1.textContent = z[c].toFixed(2);
      const t2 = svgEl("text", { x: x + 73, y: y1 - gates[c] * hmax - 4, "text-anchor": "middle", class: "ks-t" }, svg); t2.textContent = gates[c].toFixed(2);
    }
    svgEl("line", { x1: x0, y1, x2: x0 + 4 * colw - 20, y2: y1, stroke: css("--line") }, svg);
    [["squeeze z (" + (useMax ? "max" : "mean") + ")", css("--muted")], ["gate s", css("--accent")]].forEach(([l, col], k) => { svgEl("rect", { x: 20 + k * 190, y: 2, width: 12, height: 12, fill: col }, svg); const t = svgEl("text", { x: 38 + k * 190, y: 12 }, svg); t.textContent = l; });
    const top = gates.indexOf(Math.max(...gates)), low = gates.indexOf(Math.min(...gates));
    $("#seInfo").innerHTML = `strongest channel for this image: <b>${NAMES[top]}</b> (gate ${gates[top].toFixed(2)}) · most suppressed: <b>${NAMES[low]}</b> (gate ${gates[low].toFixed(2)})` + (a === 0 ? " · sharpness 0: every gate is 0.5, no recalibration" : "") + ` · the same filters, different gates for each input image`;
  }
  function init() {
    const wrap = $("#seMaps");
    wrap.innerHTML = NAMES.map((n, c) => `<figure><figcaption class="figcap">${n}</figcaption><canvas id="seB${c}" width="64" height="64" aria-label="${n} before"></canvas><canvas id="seA${c}" width="64" height="64" aria-label="${n} after gating"></canvas></figure>`).join("") +
      `<figure><figcaption class="figcap" id="seSpCap">spatial map</figcaption><canvas id="seSpMap" width="64" height="64" aria-label="Spatial attention map"></canvas><span class="figcap se-rowlab">top: before · bottom: after</span></figure>`;
    segInit("seImg", img, v => { img = v; render(); });
    $("#seA").addEventListener("input", render);
    ["seMax", "seSp"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render };
})();

/* ================= cost calculator ================= */
const Cost = (function () {
  const C = [256, 512, 1024, 2048], NB = [3, 4, 6, 3], HW = [56, 28, 14, 7], SP = [215808, 1219584, 7098368, 14964736];
  const BASE_P = 25557032, BASE_M = 4089184256;
  let r = 16;
  function render() {
    const skip = $("#scLast").checked, cb = $("#scCbam").checked;
    let tP = 0, tM = 0;
    const rows = C.map((c, i) => {
      if (skip && i === 3) return [i, c, 0, 0];
      const pb = 2 * c * c / r + c / r + c + (cb ? 98 : 0);
      const hw = HW[i] * HW[i];
      const mb = 2 * c * c / r + 2 * c * hw + (cb ? (2 * c * c / r) + c * hw + 2 * c * hw + 98 * hw + c * hw : 0);
      tP += pb * NB[i]; tM += mb * NB[i];
      return [i, c, pb * NB[i], mb * NB[i]];
    });
    $("#scTable").innerHTML = `<thead><tr><th>Stage</th><th class="num">Channels</th><th class="num">Blocks</th><th class="num">Map</th><th class="num">Params added</th><th class="num">vs stage params</th><th class="num">MACs added</th></tr></thead><tbody>` +
      rows.map(([i, c, p, m]) => `<tr><td>stage ${i + 1}</td><td class="num">${c}</td><td class="num">${NB[i]}</td><td class="num">${HW[i]}×${HW[i]}</td><td class="num">${p ? comma(p) : "—"}</td><td class="num">${p ? "+" + (100 * p / SP[i]).toFixed(1) + "%" : "—"}</td><td class="num">${m ? big(m) : "—"}</td></tr>`).join("") +
      `<tr class="tot"><td>total</td><td></td><td></td><td></td><td class="num">${comma(tP)}</td><td class="num">+${(100 * tP / BASE_P).toFixed(1)}%</td><td class="num">${big(tM)}</td></tr></tbody>`;
    $("#scRes").innerHTML = [
      [`${cb ? "CBAM" : "SE"}-ResNet-50 parameters`, big(BASE_P + tP), `+${(100 * tP / BASE_P).toFixed(1)}% over 25.56 M`],
      ["Multiply-adds", big(BASE_M + tM), `+${(100 * tM / BASE_M).toFixed(2)}% over 4.09 G`],
      ["Stage 4's share of the overhead", skip ? "0%" : (100 * rows[3][2] / tP).toFixed(0) + "%", "C² growth puts most parameters at the end"],
      ["Reduction ratio", `r = ${r}`, "paper: r = 16 balances accuracy and size"]
    ].map(x => `<div class="res"><span class="k">${x[0]}</span><span class="v">${x[1]}</span><span class="s">${x[2]}</span></div>`).join("");
  }
  function init() {
    segInit("scR", r, v => { r = v; render(); });
    ["scLast", "scCbam"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["SE block", "Squeeze: z = global average pool. Excitation: s = σ(W₂ ReLU(W₁ z)), C → C/r → C. Scale: ũ_c = s_c·u_c."],
  ["SE placement", "On the residual branch before the addition (SE-PRE and SE-Identity also fine; SE-POST, after the add, hurt)."],
  ["SE cost", "2C²/r weights per block; ResNet-50 with r = 16: ≈ +2.5 M params (+10%), 3.86 → 3.87 GFLOPs."],
  ["SE gain", "ResNet-50 24.80% → 23.29% top-1 (re-implementation); close to ResNet-101 at half its compute. ILSVRC 2017: 2.251% top-5."],
  ["Reduction ratio", "r from 2 to 16 gives almost the same accuracy; r = 32 worse. r = 16 is the default."],
  ["Why sigmoid", "Channels are not mutually exclusive: independent gates in (0, 1). ReLU and tanh gates were worse; softmax would force competition and shrink activations."],
  ["Last-stage SE", "Gates saturate near 1 in the last stage; dropping those SE blocks cuts overhead from ~10% to ~4% for < 0.1% top-5."],
  ["CBAM channel", "M_c = σ(MLP(AvgPool) + MLP(MaxPool)), shared MLP."],
  ["CBAM spatial", "M_s = σ(conv7×7([mean_c; max_c])): 98 weights. Channel first, then spatial, in sequence, works best."],
  ["CBAM results", "ResNet-50: 24.56% → 23.14% (SE) → 22.66% (CBAM) top-1; COCO Faster R-CNN 27.0 → 28.1 mAP."],
  ["Gating vs self-attention", "Gates: one sigmoid multiplier per channel/position. Self-attention: softmax weights over all positions, O((HW)²C)."],
  ["SE in production", "MobileNetV3 (hard-sigmoid, selected blocks), EfficientNet, RegNetY. Pooling + scaling are memory-bound: watch latency."]
];

/* ================= questions ================= */
const QS = [
  { id: "squeeze", type: "single", diff: 1,
    stem: "<p>What does the squeeze step of an SE block compute?</p>",
    options: [
      ["A 1×1 convolution that reduces channels", "That is the bottleneck of the excitation MLP, applied after squeezing."],
      ["Global average pooling: one number per channel summarizing the whole feature map", "Correct."],
      ["Max pooling with stride 2", "SE pools globally, not locally."],
      ["A softmax over positions", "That is closer to self-attention."]
    ], correct: [1],
    explain: "The descriptor gives the excitation step global context about which features are present in the image." },
  { id: "par", type: "numeric", diff: 1,
    stem: "<p>How many weights does the excitation MLP of an SE block have for C = 512 channels and reduction ratio r = 16 (no biases)?</p>",
    answer: 32768, tol: 0, unit: "weights",
    mistakes: { 16384: "There are two layers: C → C/r and C/r → C.", 262144: "Divide by r: 2 · 512² / 16.", 524288: "That is 2C² without the reduction." },
    explain: "2 · 512 · 32 = 32,768." },
  { id: "tot", type: "numeric", diff: 2,
    stem: "<p>ResNet-50 adds SE blocks (r = 16) after 3, 4, 6 and 3 bottleneck blocks with 256, 512, 1024 and 2048 output channels. How many MLP weights is that in total, in millions? Two decimals.</p>",
    answer: 2.51, tol: 0.01, unit: "M",
    mistakes: { 1.57: "That is stage 4 only (3 · 2 · 2048² / 16).", 5.03: "Each block has 2C²/r weights, not 4C²/r.", 40.24: "Divide by r = 16." },
    explain: "3·8,192 + 4·32,768 + 6·131,072 + 3·524,288 ≈ 2.51 M, about 10% of ResNet-50." },
  { id: "sigm", type: "single", diff: 2,
    stem: "<p>Why does SE use a sigmoid for its gates rather than a softmax over channels?</p>",
    options: [
      ["Softmax is not differentiable.", "It is differentiable."],
      ["Several channels can be important at once; independent gates in (0, 1) allow that, while a softmax would force channels to compete and make gates average 1/C.", "Correct."],
      ["Sigmoid is faster to compute.", "Not the reason."],
      ["Softmax would require more parameters.", "Same parameters."]
    ], correct: [1],
    explain: "The paper also found ReLU and tanh gates worse than sigmoid." },
  { id: "rr", type: "single", diff: 2,
    stem: "<p>What did the SENet paper find when varying the reduction ratio r on SE-ResNet-50?</p>",
    options: [
      ["Smaller r (more parameters) always improved accuracy substantially.", "r = 2, 4, 8 and 16 gave nearly identical errors."],
      ["Accuracy was robust from r = 2 to 16 and dropped at 32; r = 16 was chosen for its balance of accuracy and size.", "Correct."],
      ["r = 1 (no bottleneck) was best.", "Not tested as best; ECA later removed the bottleneck differently."],
      ["The ratio had no effect at any value.", "r = 32 was worse."]
    ], correct: [1],
    explain: "Parameters went from 45.7 M (r = 2) to 28.1 M (r = 16) for the same accuracy." },
  { id: "over", type: "single", diff: 2,
    stem: "<p>SE-ResNet-50 has about 10% more parameters than ResNet-50. How much more compute does it need?</p>",
    options: [
      ["About 10% more", "Parameters and FLOPs scale differently here."],
      ["About 0.3% more (3.86 → 3.87 GFLOPs)", "Correct. The MLP runs once per image, not per position."],
      ["About 50% more", "No."],
      ["About twice as much", "No."]
    ], correct: [1],
    explain: "CPU latency went from 164 to 167 ms. On some hardware, pooling and scaling cost more latency than their FLOPs suggest." },
  { id: "last", type: "single", diff: 3,
    stem: "<p>What did the SENet authors observe about SE blocks in the last stage of the network?</p>",
    options: [
      ["They were the most important blocks.", "The opposite."],
      ["Their gates were mostly saturated near 1, so they acted almost as identity; removing them cut the parameter overhead to about 4% with < 0.1% top-5 loss.", "Correct."],
      ["They caused overfitting.", "Not reported."],
      ["They needed a larger r.", "Not the finding."]
    ], correct: [1],
    explain: "Early gates were class-agnostic, later ones class-specific, and the last stage's nearly constant." },
  { id: "cbam", type: "multi", diff: 2,
    stem: "<p>Which statements describe CBAM? Select all that apply.</p>",
    options: [
      ["Channel attention uses both average- and max-pooled descriptors through a shared MLP.", "True."],
      ["Spatial attention applies a 7×7 convolution to channel-wise average and max maps, then a sigmoid.", "True."],
      ["Spatial attention uses a softmax over all positions.", "False: a sigmoid per position."],
      ["Channel attention followed by spatial attention, in sequence, worked best.", "True."]
    ], correct: [0, 1, 3],
    explain: "Parallel arrangement and spatial-first were slightly worse in the ablation." },
  { id: "sp98", type: "numeric", diff: 1,
    stem: "<p>How many weights does CBAM's spatial attention convolution have (7×7 kernel, 2 input maps, 1 output, no bias)?</p>",
    answer: 98, tol: 0, unit: "weights",
    mistakes: { 49: "There are two input maps (channel average and channel max).", 7: "A 7×7 kernel has 49 weights per input map." },
    explain: "7 · 7 · 2 = 98, negligible next to the convolutions." },
  { id: "gain", type: "numeric", diff: 1,
    stem: "<p>In the SENet paper's re-implementation, ResNet-50 had 24.80% top-1 error and SE-ResNet-50 23.29%. By how many percentage points did SE reduce the error?</p>",
    answer: 1.51, tol: 0.005, unit: "points",
    mistakes: { 6.1: "That is the relative reduction (1.51/24.80). The question asks for points." },
    explain: "24.80 − 23.29 = 1.51 points." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>After inserting this SE module into a ResNet, training becomes unstable and accuracy drops below the baseline. What is wrong?</p><pre>class SE(nn.Module):\n    def __init__(self, c, r=16):\n        super().__init__()\n        self.fc = nn.Sequential(nn.Linear(c, c // r), nn.ReLU(),\n                                nn.Linear(c // r, c), nn.Softmax(dim=1))\n    def forward(self, x):\n        s = self.fc(x.mean((2, 3)))\n        return x * s[:, :, None, None]</pre>",
    options: [
      ["x.mean((2, 3)) should be x.mean(1).", "Averaging over H and W is the correct squeeze."],
      ["The gate uses a softmax over channels: gates sum to 1 and average 1/C (about 0.004 for 256 channels), shrinking the branch output and forcing channels to compete. It should be nn.Sigmoid().", "Correct."],
      ["The broadcasting s[:, :, None, None] is wrong.", "It correctly expands (N, C) to (N, C, 1, 1)."],
      ["The ReLU should be removed.", "The bottleneck MLP uses ReLU."]
    ], correct: [1],
    explain: "Independent sigmoid gates let several channels stay fully on." },
  { id: "vsatt", type: "single", diff: 3,
    stem: "<p>How does an SE block differ from a non-local (self-attention) block?</p>",
    options: [
      ["They are the same operation.", "No."],
      ["SE computes one global descriptor and a sigmoid gate per channel (cost independent of H·W for the MLP); non-local computes softmax weights between every pair of positions and mixes features across them (cost grows with (H·W)²).", "Correct."],
      ["SE mixes information between positions; non-local only reweights channels.", "The reverse."],
      ["Non-local blocks have no parameters.", "They have projection weights."]
    ], correct: [1],
    explain: "Gating decides how much of each feature to keep; attention decides where to gather information from." },
  { id: "lat", type: "single", diff: 3,
    stem: "<p>On a phone, adding SE blocks raises a model's FLOPs by 1% but its latency by 10%. What is the most likely reason?</p>",
    options: [
      ["The phone computes sigmoid very slowly.", "A minor factor; MobileNetV3 did switch to hard-sigmoid."],
      ["Global pooling must wait for the entire feature map (a synchronization point that blocks fusion and pipelining), and pooling and scaling are memory-bound element-wise passes over the whole tensor.", "Correct."],
      ["SE blocks double the number of convolutions.", "They add only two tiny dense layers."],
      ["The FLOP count is wrong.", "FLOPs are right; they just don't capture memory traffic."]
    ], correct: [1],
    explain: "MobileNetV3 used SE only in selected blocks for this reason." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Squeeze-and-Excitation networks", "Non-local neural networks", "CBAM", "ECA-Net", "Vision Transformer"],
    start: [2, 4, 0, 3, 1],
    explain: "Sep 2017 → Nov 2017 → Jul 2018 → 2019 → 2020." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how a squeeze-and-excitation block works and why it improves accuracy at such low cost.",
    model: `<p><b>Mechanism.</b> For a feature map \\(U \\in \\mathbb{R}^{C\\times H\\times W}\\): (1) squeeze with global average pooling to \\(z \\in \\mathbb{R}^C\\); (2) excite with a bottleneck MLP and sigmoid, \\(s = \\sigma(W_2\\,\\text{ReLU}(W_1 z))\\), \\(C \\to C/r \\to C\\), r = 16; (3) scale each channel, \\(\\tilde u_c = s_c u_c\\). In SE-ResNet it is applied to the residual branch output before the addition.</p>
<p><b>Why it helps.</b></p>
<ul>
<li><b>Input-dependent recalibration:</b> a convolution weights channels the same way for every image; SE lets the network emphasize the features relevant to this image and suppress others. Equivalently, it rescales the next layer's input-channel weights per image (a cheap dynamic layer).</li>
<li><b>Global context:</b> the squeeze sees the whole image, which early convolutions with small receptive fields cannot.</li>
<li><b>Models channel interdependencies</b> explicitly via the MLP.</li>
</ul>
<p><b>Why cheap.</b> The MLP runs once per image on a C-vector: \\(2C^2/r\\) MACs, versus convolutions that run at every position. For ResNet-50: +2.5 M parameters (+10%, mostly in the last stage), 3.86 → 3.87 GFLOPs, and 1.5 points lower top-1 error (24.80% → 23.29%), close to ResNet-101.</p>
<p><b>Caveat:</b> pooling and scaling are memory-bound and introduce a synchronization point, so on mobile hardware latency rises more than FLOPs.</p>`,
    must: ["Squeeze (GAP), excitation (bottleneck MLP + sigmoid), scale", "Input-dependent channel reweighting", "Cost analysis (MLP once per image)"],
    nice: ["Numbers for ResNet-50", "Placement on the residual branch"],
    senior: ["Dynamic-layer interpretation", "Latency caveat"],
    flags: ["Says SE uses softmax attention over positions", "Claims large FLOP overhead"],
    follow: ["Why a sigmoid and not a softmax?", "Where would you remove SE blocks to save parameters?", "How does ECA change the excitation?"] },
  { id: "costm", code: "M", label: "Derivation", diff: 2,
    prompt: "Compute the parameter and compute overhead of adding SE (r = 16) to every bottleneck block of ResNet-50, and explain where it concentrates and how to reduce it.",
    model: `<p><b>Per block:</b> \\(2C^2/r\\) weights (+ \\(C/r + C\\) biases); MACs \\(2C^2/r\\) for the MLP plus about \\(2CHW\\) for pooling and scaling.</p>
<p><b>Parameters</b> (r = 16): stage 1: \\(3 \\cdot 2\\cdot256^2/16 = 24{,}576\\); stage 2: \\(4\\cdot 32{,}768 = 131{,}072\\); stage 3: \\(6 \\cdot 131{,}072 = 786{,}432\\); stage 4: \\(3 \\cdot 524{,}288 = 1{,}572{,}864\\). Total ≈ 2.51 M (+10% over 25.6 M). Stage 4 holds 63% because the cost grows with \\(C^2\\).</p>
<p><b>Compute:</b> MLPs total the same 2.51 M MACs (once per image). Pooling and scaling: \\(\\sum 2CHW \\cdot\\) blocks, e.g. stage 1: \\(3 \\cdot 2 \\cdot 256 \\cdot 3136 \\approx 4.8\\) M; total ≈ 11 M. Against ≈ 4.1 G for ResNet-50, about 0.3%, matching the paper's 3.86 → 3.87 GFLOPs.</p>
<p><b>Reducing it:</b></p>
<ul>
<li>Drop SE in stage 4 (gates saturate near 1 there): overhead ≈ 0.94 M (≈ 4%) for < 0.1% top-5.</li>
<li>Increase r (r = 32 halves parameters but costs ~0.4 points in the paper).</li>
<li>Use ECA (1D conv across channels, a few weights per block).</li>
<li>For latency rather than parameters: apply SE only in selected blocks (MobileNetV3), use hard-sigmoid, and fuse scaling into the next convolution where the runtime allows.</li>
</ul>`,
    must: ["2C²/r per block", "≈ 2.5 M total with stage-4 dominance", "FLOP overhead ≈ 0.3% with reasoning"],
    nice: ["Removing last-stage SE", "ECA or larger r as alternatives"],
    senior: ["Distinguishes parameter, FLOP and latency overhead", "Hard-sigmoid / selective placement for mobile"],
    flags: ["Multiplies MLP cost by H·W", "Forgets the reduction ratio"],
    follow: ["What does r = 2 cost and gain?", "How would you fuse SE scaling at inference?", "Where is SE's latency cost highest?"] },
  { id: "family", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare SE, CBAM and non-local (self-attention) blocks: what each computes, its cost, and when you would use it.",
    model: `<p><b>SE:</b> global average pool → bottleneck MLP → sigmoid gate per channel → rescale. Cost: \\(2C^2/r\\) weights, negligible MACs. Captures "which features matter for this image". Default cheap upgrade for classification backbones; used in MobileNetV3/EfficientNet/RegNetY.</p>
<p><b>CBAM:</b> channel attention with average and max pooling through a shared MLP, then spatial attention: channel-wise mean and max maps → 7×7 conv → sigmoid map over positions. Cost: SE's weights + 98 per block, small MAC overhead but more memory passes. Adds "where to look"; useful for detection/segmentation where spatial emphasis matters (ResNet-50 COCO +1.1 mAP).</p>
<p><b>Non-local / self-attention:</b> each position's output is a softmax-weighted sum over all positions' value vectors, weights from query–key similarity. Cost \\(O((HW)^2 C)\\) time and \\(O((HW)^2)\\) memory, so used at low resolution or with windowing. Captures long-range pairwise interactions (video, relationships between objects), the basis of ViT and DETR.</p>
<p><b>Key distinctions:</b> gating (sigmoid, independent multipliers, keep/suppress) vs attention (softmax, mixing information from other positions); a single global descriptor vs pairwise interactions; near-zero vs quadratic cost.</p>
<p><b>Choice:</b> SE (or ECA) when you need a cheap accuracy gain; CBAM when spatial emphasis helps a dense task; self-attention when long-range interactions matter and compute allows (or adopt a hybrid/transformer backbone).</p>`,
    must: ["Correct description of all three", "Cost comparison (negligible vs quadratic)", "Gating vs attention distinction"],
    nice: ["Use cases per mechanism", "Numbers from the papers"],
    senior: ["Memory-bound overhead of CBAM/SE", "Connection to ViT/DETR and hybrids"],
    flags: ["Claims SE mixes positions", "Ignores the quadratic cost of non-local"],
    follow: ["How would you make self-attention affordable at high resolution?", "Is CBAM's spatial map really attention?", "Why do ViTs not need SE blocks?"] },
  { id: "mobile", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team added SE blocks to every block of a mobile classifier. FLOPs rose by 2%, accuracy improved 1 point, but on-device latency rose 18% and now misses the budget. Diagnose and propose a plan.",
    model: `<p><b>Diagnosis.</b> FLOPs don't capture what SE costs on device:</p>
<ul>
<li><b>Synchronization:</b> the global pool needs the entire feature map before the gate can be computed, which breaks operator fusion and tiling; the runtime must write the whole tensor to memory, read it back to pool, then read it again to scale.</li>
<li><b>Memory-bound ops:</b> pooling and channel-wise multiply are pure memory traffic; on mobile, memory bandwidth, not arithmetic, is often the bottleneck.</li>
<li><b>Small ops overhead:</b> two tiny dense layers and a sigmoid per block add kernel launch / scheduling overhead, especially on GPU/NPU delegates; some accelerators may fall back to CPU for unsupported ops (check for delegate fallbacks).</li>
<li>High-resolution early blocks are where the extra memory passes cost most.</li>
</ul>
<p><b>Measure:</b> per-layer profiling on the device (the vendor profiler or benchmark tool), checking SE ops' share and any CPU fallbacks.</p>
<p><b>Plan:</b></p>
<ol>
<li>Keep SE only where it pays: later, lower-resolution blocks (as MobileNetV3 does), and remove it from early high-resolution blocks; measure accuracy/latency per placement.</li>
<li>Use hard-sigmoid and make sure the ops map to the accelerator; fuse the channel scale into the following 1×1 convolution's input or as a per-channel multiply supported by the delegate.</li>
<li>Consider ECA (fewer ops) or a larger r.</li>
<li>Recover accuracy elsewhere if needed: better training recipe, distillation from a larger teacher.</li>
<li>Validate with latency measured on the target device in the CI benchmark, not FLOPs.</li>
</ol>`,
    must: ["Explains why FLOPs underestimate SE latency (pooling sync, memory-bound)", "On-device per-layer profiling", "Selective placement as main fix"],
    nice: ["Hard-sigmoid / delegate fallback", "ECA alternative"],
    senior: ["Fusion and tiling argument", "Recover accuracy via distillation/recipe; latency in CI"],
    flags: ["Trusts FLOPs", "Removes all SE without measuring"],
    follow: ["How would you decide placement automatically?", "What is a delegate fallback and how do you detect it?", "Could you fold SE at inference time?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l07",
  setup() {
    SE.init(); Cost.init();
    Course.onTheme(() => { SE.render(); Cost.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
