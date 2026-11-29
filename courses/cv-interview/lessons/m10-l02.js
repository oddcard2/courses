/* Lesson 10.2 · Attention inside CNNs */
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
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const big = v => v >= 1e9 ? (v / 1e9).toFixed(2) + " G" : v >= 1e6 ? (v / 1e6).toFixed(0) + " M" : Math.round(v).toLocaleString("en-US");

/* ================= non-local attention on a feature map ================= */
const Nl = (function () {
  const S = 24, N = S * S;
  /* objects: [type, row0, col0, size]; type 0 = red, 1 = blue */
  const OBJ = [[0, 2, 2, 3], [0, 17, 19, 3], [0, 3, 18, 3], [1, 15, 3, 4], [1, 9, 11, 3]];
  let F, typ, q = 2 * S + 2 + S + 1, mode = 0;
  function build() {
    const g = gaussFrom(mulberry32(5)); F = []; typ = new Int8Array(N).fill(-1);
    OBJ.forEach(([t, r0, c0, sz]) => { for (let r = r0; r < r0 + sz; r++) for (let c = c0; c < c0 + sz; c++) typ[r * S + c] = t; });
    for (let i = 0; i < N; i++) { const t = typ[i]; F.push([(t === 0 ? 1 : 0) + 0.15 * g(), (t === 1 ? 1 : 0) + 0.15 * g(), (t < 0 ? 1 : 0) + 0.15 * g()]); }
  }
  function weights(qi, tau, m) {
    const wq = [1.2, 1.2, -0.6]; /* GCNet-style query-independent scorer: prefers object pixels */
    const z = new Float64Array(N); let mx = -Infinity;
    for (let j = 0; j < N; j++) { z[j] = m ? (F[j][0] * wq[0] + F[j][1] * wq[1] + F[j][2] * wq[2]) / tau : (F[qi][0] * F[j][0] + F[qi][1] * F[j][1] + F[qi][2] * F[j][2]) / tau; mx = Math.max(mx, z[j]); }
    let s = 0; for (let j = 0; j < N; j++) { z[j] = Math.exp(z[j] - mx); s += z[j]; } for (let j = 0; j < N; j++) z[j] /= s; return z;
  }
  function compute(qi, tau, m) {
    const w = weights(qi, tau, m), t = typ[qi]; let same = 0, far = 0;
    const qr = Math.floor(qi / S), qc = qi % S;
    for (let j = 0; j < N; j++) { if (typ[j] === t) same += w[j]; if (typ[j] === t && w[j] > 0.5 / N) far = Math.max(far, Math.max(Math.abs(Math.floor(j / S) - qr), Math.abs(j % S - qc))); }
    return { w, same, far, t };
  }
  function render() {
    const tau = +$("#nlT").value; $("#nlTOut").textContent = tau.toFixed(2);
    const R = compute(q, tau, mode);
    const svg = $("#svgNl"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const P = 9, X0 = 14, X1 = 260, Y0 = 26;
    const col = i => typ[i] === 0 ? [217, 72, 72, 255] : typ[i] === 1 ? [47, 111, 219, 255] : [205, 205, 200, 255];
    svgEl("image", { x: X0, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => col(r * S + c)), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const mx = Math.max(...R.w);
    svgEl("image", { x: X1, y: Y0, width: S * P, height: S * P, href: imgFrom(S, S, (c, r) => { const v = Math.pow(R.w[r * S + c] / mx, 0.6), g = Math.round(255 * (1 - v)); return [255, g, Math.round(g * 0.8), 255]; }), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    [X0, X1].forEach(ox => { svgEl("rect", { x: ox, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg);
      const qr = Math.floor(q / S), qc = q % S;
      svgEl("rect", { x: ox + qc * P, y: Y0 + qr * P, width: P, height: P, fill: "none", stroke: ink, "stroke-width": 2 }, svg);
      if (ox === X1) { const L = 2; svgEl("rect", { x: ox + (qc - L) * P, y: Y0 + (qr - L) * P, width: (2 * L + 1) * P, height: (2 * L + 1) * P, fill: "none", stroke: PAL[2], "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); } });
    txt(svg, { x: X0, y: 18, "font-size": 11, fill: mu }, "feature map (click a pixel)");
    txt(svg, { x: X1, y: 18, "font-size": 11, fill: mu }, mode ? "global context weights (same for every query)" : "attention weights of the query");
    txt(svg, { x: X1, y: Y0 + S * P + 14, "font-size": 10, fill: PAL[2] }, "green: receptive field of two 3×3 convs");
    const lab = R.t === 0 ? "red object" : R.t === 1 ? "blue object" : "background";
    $("#nlRes").innerHTML = resCells([
      ["Query", lab, `row ${Math.floor(q / S)}, column ${q % S}`],
      ["Weight on the same kind", (100 * R.same).toFixed(0) + "%", `pixels of type "${lab}" cover ${(100 * typ.filter(v => v === R.t).length / N).toFixed(0)}% of the map`],
      ["Farthest strongly attended match", R.far + " px", "Chebyshev distance from the query"],
      ["3×3 conv layers to reach it", String(R.far), "stride 1: receptive field grows by 2 per layer"]
    ]);
    return R;
  }
  function init() {
    build();
    segInit("nlM", mode, v => { mode = v; render(); });
    $("#nlT").addEventListener("input", render);
    const svg = $("#svgNl");
    svg.addEventListener("click", e => { const p = svgPt(svg, e), P = 9; let c, r;
      for (const ox of [14, 260]) { c = Math.floor((p.x - ox) / P); r = Math.floor((p.y - 26) / P); if (c >= 0 && c < S && r >= 0 && r < S) { q = r * S + c; render(); return; } } });
    render();
  }
  return { init, render, compute, build };
})();

/* ================= cost of global attention by stage ================= */
const Ec = (function () {
  const STAGES = [["res2", 4, 256], ["res3", 8, 512], ["res4", 16, 1024], ["res5", 32, 2048]];
  let st = 2;
  function compute(res, s, k) {
    const [name, stride, C] = STAGES[s], side = Math.ceil(res / stride), N = side * side, c = C / 2;
    const nlProj = N * C * c * 3 + N * c * C, nlAttn = 2 * N * N * c, block = N * (C * C / 4 + 9 * (C / 4) * (C / 4) + C / 4 * C);
    const local = N * C * c * 3 + N * c * C + 2 * N * k * k * c;
    return { name, side, N, C, nl: nlProj + nlAttn, nlAttn, block, local, mem: N * N * 2 };
  }
  function render() {
    const res = +$("#ecR").value, k = +$("#ecK").value; $("#ecROut").textContent = res; $("#ecKOut").textContent = k;
    const R = compute(res, st, k);
    const svg = $("#svgEc"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    /* bars: block vs non-local (proj + attention) vs local attention, per stage, log scale */
    const X0 = 70, X1 = 660, Y0 = 30, Y1 = 200, lo = 7, hi = 12;
    const sy = v => Y1 - (Y1 - Y0) * (Math.log10(Math.max(v, 1e7)) - lo) / (hi - lo);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: X0, x2: X1, y1: sy(10 ** e), y2: sy(10 ** e), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(10 ** e) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, ["10 M", "100 M", "1 G", "10 G", "100 G", "1 T"][e - lo]); }
    const gw = (X1 - X0) / 4, bw = gw / 5;
    STAGES.forEach((S, i) => { const r = compute(res, i, k), x = X0 + i * gw + bw * 0.5;
      [[r.block, PAL[2], "block"], [r.local, PAL[0], "local"], [r.nl, PAL[3], "non-local"]].forEach(([v, col], j) => {
        svgEl("rect", { x: x + j * (bw + 4), y: sy(v), width: bw, height: Y1 - sy(v), fill: col, opacity: i === st ? 0.95 : 0.45 }, svg); });
      txt(svg, { x: X0 + i * gw + gw / 2, y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: i === st ? ink : mu, "font-weight": i === st ? 700 : 400 }, `${S[0]} (${r.side}×${r.side}, C=${S[2]})`); });
    [["bottleneck block", PAL[2]], [`local ${k}×${k} attention`, PAL[0]], ["non-local block", PAL[3]]].forEach(([l, c], j) => { svgEl("rect", { x: X0 + 8 + 170 * j, y: Y0 - 18, width: 10, height: 10, fill: c }, svg); txt(svg, { x: X0 + 22 + 170 * j, y: Y0 - 9, "font-size": 10, fill: mu }, l); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 11, fill: mu }, "multiply-adds per image (log scale)");
    $("#ecRes").innerHTML = resCells([
      ["Tokens at " + R.name, R.N.toLocaleString("en-US"), `${R.side} × ${R.side}`],
      ["Non-local block", big(R.nl) + " MACs", `${(R.nl / R.block).toFixed(1)}× one bottleneck block; attention ${(100 * R.nlAttn / R.nl).toFixed(0)}% of it`],
      [`Local ${k}×${k} attention`, big(R.local) + " MACs", `${(R.local / R.block).toFixed(1)}× one bottleneck block`],
      ["Attention matrix (FP16)", (R.mem / 1e6).toFixed(R.mem < 1e7 ? 2 : 0) + " MB", "per image, one head, global attention"]
    ]);
    return R;
  }
  function init() { segInit("ecS", st, v => { st = v; render(); }); ["#ecR", "#ecK"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Non-local block", "y_i = (1/C(x)) Σ_j f(x_i, x_j) g(x_j); z = W_z y + x. Embedded Gaussian f = softmax(θᵀφ): self-attention."],
  ["Why add it to CNNs", "Convolutions need many layers to relate distant positions; one non-local block connects all positions."],
  ["Where", "Late stages (res4/res5) or video at low resolution: cost and memory grow with N² at high resolution."],
  ["SE vs non-local", "SE: channel reweighting from a global average (query-independent). Non-local: position-specific mixing."],
  ["GCNet", "Non-local attention maps were nearly the same for every query → one global context vector + SE-like transform."],
  ["SAGAN", "Self-attention in GAN generator and discriminator for long-range structure (2018)."],
  ["Attention-augmented conv", "Concatenate conv features with self-attention features (with relative positions) in each layer (2019)."],
  ["Stand-alone self-attention", "Replace 3×3 convs by local k×k attention with relative positions: ResNet-50 with 12% fewer FLOPs, 29% fewer params."],
  ["BoTNet", "Replace 3×3 convs in the last 3 bottleneck blocks by MHSA: 84.7% ImageNet; 44.4 mask AP on COCO."],
  ["Relative positions", "Score = qᵀk + qᵀr_{offset}: translation-equivariant attention, like convolution's weight sharing."],
  ["Hybrids", "CNN stem + attention at low resolution (BoTNet, CoAtNet, ViT-hybrid): locality early, global context late."],
  ["Practical cost", "Local attention has few FLOPs but poor hardware utilization compared with convolutions; wall-clock can be worse."]
];

/* ================= questions ================= */
const QS = [
  { id: "rf", type: "numeric", diff: 1,
    stem: "<p>How many stacked 3 × 3 convolutions with stride 1 (no pooling) are needed for an output position to see an input position 20 pixels away horizontally?</p>",
    answer: 20, tol: 0.1, unit: "layers",
    mistakes: { 10: "Each 3 × 3 layer extends the reach by 1 pixel in each direction, not 2.", 41: "That is the receptive-field width after 20 layers." },
    explain: "Receptive field 2L + 1 ⇒ reach L pixels per side, so L = 20. A non-local block connects them in one layer." },
  { id: "nlform", type: "single", diff: 1,
    stem: "<p>In a non-local block with the embedded Gaussian pairwise function, what is the operation?</p>",
    options: [
      ["A 1 × 1 convolution", "Only the projections are 1 × 1."],
      ["Self-attention: softmax over all positions of θ(x_i)ᵀφ(x_j), weighting g(x_j), followed by a 1 × 1 projection and a residual connection", "Correct."],
      ["Global average pooling followed by an MLP", "That is SE."],
      ["Dilated convolution", "No."]
    ], correct: [1],
    explain: "Wang et al. showed the Transformer's self-attention is a special case of their non-local operation." },
  { id: "where", type: "single", diff: 2,
    stem: "<p>Why are non-local blocks usually inserted in res4/res5 rather than res2?</p>",
    options: [
      ["Early layers need no context.", "Not the main reason."],
      ["Cost and memory scale with the square of the number of positions; at stride 4 there are 16 times more positions than at stride 16, so attention costs 256 times more", "Correct."],
      ["Non-local blocks require 2,048 channels.", "No."],
      ["Batch normalization is missing in early stages.", "No."]
    ], correct: [1],
    explain: "At 224 px, res2 has 3,136 positions and res4 196; N² goes from about 9.8 M to 38 K pairs." },
  { id: "pairs", type: "numeric", diff: 1,
    stem: "<p>A feature map of 64 × 64 positions. How many entries does one global attention matrix have?</p>",
    answer: 16777216, tol: 0.5, unit: "",
    mistakes: { 4096: "That is the number of positions N; the matrix is N × N.", 8192: "That is 2N; the matrix has N² entries." },
    explain: "N = 4,096; N² = 16,777,216 entries per head and image (32 MB in FP16)." },
  { id: "se", type: "single", diff: 2,
    stem: "<p>How does a squeeze-and-excitation block differ from a non-local block?</p>",
    options: [
      ["SE is more expensive.", "SE is cheap: global pooling and a small MLP."],
      ["SE computes one global descriptor and rescales channels identically at every position; non-local computes a different weighted sum over positions for every query position", "Correct."],
      ["SE uses softmax over positions.", "It uses sigmoid gates over channels."],
      ["They are identical.", "No."]
    ], correct: [1],
    explain: "GCNet combines the two ideas: one attention-pooled global context vector, transformed SE-style and added to every position." },
  { id: "gc", type: "single", diff: 2,
    stem: "<p>What did GCNet observe about trained non-local blocks?</p>",
    options: [
      ["Their attention maps were random.", "No."],
      ["The attention maps for different query positions were almost identical, so a single query-independent attention map gives nearly the same accuracy at a fraction of the cost", "Correct."],
      ["They only attended to the query position.", "No."],
      ["They hurt accuracy.", "They helped, but the query dependence was barely used."]
    ], correct: [1],
    explain: "Cost drops from O(N²C) to O(NC)." },
  { id: "sasa", type: "single", diff: 2,
    stem: "<p>Stand-alone self-attention replaced all spatial convolutions of a ResNet-50 with local self-attention. What did it show?</p>",
    options: [
      ["It needs JFT-300M to work.", "It was trained on ImageNet."],
      ["A fully attentional ResNet-50 matched or beat the convolutional baseline with 12% fewer FLOPs and 29% fewer parameters, though optimized convolution kernels kept it slower in practice", "Correct."],
      ["Attention cannot replace the stem.", "The stem was the part where convolution remained more effective, but the claim is broader."],
      ["Global attention is required.", "It used local windows (7 × 7)."]
    ], correct: [1],
    explain: "FLOPs are not latency: memory access patterns and kernel support matter." },
  { id: "bot", type: "single", diff: 2,
    stem: "<p>What does BoTNet change in a ResNet?</p>",
    options: [
      ["It replaces the stem with patch embedding.", "No."],
      ["It replaces the 3 × 3 convolutions in the last three bottleneck blocks with multi-head self-attention (with relative position encodings), keeping the rest convolutional", "Correct."],
      ["It removes residual connections.", "No."],
      ["It adds attention in every block.", "Only the last stage."]
    ], correct: [1],
    explain: "The final stage has the fewest positions, so global attention is affordable there; BoTNet reached 84.7% on ImageNet." },
  { id: "flopsnl", type: "numeric", diff: 3,
    stem: "<p>A non-local block at res4 for a 224 × 224 input: 14 × 14 positions, C = 1,024 input channels and C/2 = 512 embedding channels. How many multiply-adds do the attention scores and the weighted sum take (2N²·C/2)? Give millions.</p>",
    answer: 39.34, tol: 0.05, unit: "M",
    mistakes: { 78.68: "The embedding has C/2 = 512 channels.", 19.67: "Scores and the weighted sum each cost N²·C/2: multiply by 2." },
    explain: "N = 196, N² = 38,416; 2 × 38,416 × 512 = 39.3 M, small next to the 1 × 1 projections (about 411 M) at this stage." },
  { id: "rel", type: "single", diff: 2,
    stem: "<p>Why do attention layers inside CNNs (SASA, BoTNet) use relative rather than absolute position encodings?</p>",
    options: [
      ["Absolute encodings cannot be learned.", "They can."],
      ["Relative encodings make the attention depend on offsets, so the layer is translation-equivariant like a convolution and works for any input size", "Correct."],
      ["Relative encodings are cheaper than no encoding.", "They add a little cost."],
      ["To avoid softmax", "Unrelated."]
    ], correct: [1],
    explain: "Detection and segmentation use variable input sizes, where absolute tables are awkward." },
  { id: "speed", type: "multi", diff: 2,
    stem: "<p>Which are reasons local self-attention can be slower than convolution even with fewer FLOPs? Select all that apply.</p>",
    options: [
      ["Gathering a k × k neighborhood per pixel has irregular memory access and poor reuse", "Correct."],
      ["Highly optimized convolution kernels (cuDNN, Winograd, tensor cores) do not apply", "Correct."],
      ["Softmax and per-pixel weights add extra memory traffic", "Correct."],
      ["Attention has no parameters", "It has projection parameters; and this is not a reason."]
    ], correct: [0, 1, 2],
    explain: "Swin's window attention batches non-overlapping windows into dense matrix multiplies, which is much more hardware-friendly." },
  { id: "vid", type: "single", diff: 2,
    stem: "<p>Non-local networks were introduced mainly for which task, and why there?</p>",
    options: [
      ["Image classification on CIFAR", "No."],
      ["Video classification (Kinetics, Charades): relating positions across space and time is hard for local 3D convolutions, and the space–time feature maps are small enough at late stages", "Correct."],
      ["Super-resolution", "Non-local means filtering inspired the name, but the paper targeted video."],
      ["Machine translation", "No."]
    ], correct: [1],
    explain: "They also improved COCO detection and instance segmentation." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This non-local block destroys the pretrained network's accuracy when inserted, even before fine-tuning. What is the likely issue?</p><pre>class NonLocal(nn.Module):\n    def __init__(self, C):\n        super().__init__()\n        self.theta = nn.Conv2d(C, C // 2, 1)\n        self.phi = nn.Conv2d(C, C // 2, 1)\n        self.g = nn.Conv2d(C, C // 2, 1)\n        self.out = nn.Conv2d(C // 2, C, 1)   # default init\n    def forward(self, x):\n        y = attend(self.theta(x), self.phi(x), self.g(x))\n        return self.out(y) + x</pre>",
    options: [
      ["The residual connection should be removed.", "It is essential."],
      ["The output projection is randomly initialized, so the block immediately adds a large random term to pretrained features; initialize it (or a following BN's scale) to zero so the block starts as the identity", "Correct."],
      ["theta and phi must share weights.", "Not required."],
      ["C // 2 must be C.", "The bottleneck is a standard choice."]
    ], correct: [1],
    explain: "Wang et al. initialize the BN after W_z to zero; LayerScale and zero-init residual branches use the same idea." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Squeeze-and-Excitation", "Non-local neural networks", "Stand-alone self-attention / GCNet", "BoTNet", "CoAtNet"],
    start: [3, 1, 4, 0, 2],
    explain: "2017 → 2018 → 2019 → 2021 (Jan.) → 2021 (Jun.)." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare SE blocks, non-local blocks, GCNet, local self-attention (SASA) and BoTNet-style global attention in the last stage. What does each model, what does it cost, and when would you use it?",
    model: `<ul>
<li><b>SE:</b> channel gating from global pooling; O(C²/r) per image; cheap and almost always helps; no spatial mixing.</li>
<li><b>Non-local:</b> query-dependent global attention; O(N²C); long-range spatial/temporal relations; used at low-resolution stages or in video.</li>
<li><b>GCNet:</b> one attention-pooled context vector + SE-style transform; O(NC); gets most of non-local's benefit cheaply.</li>
<li><b>SASA:</b> local k × k attention replacing convs; O(Nk²C); content-adaptive local filters; fewer FLOPs but slower kernels.</li>
<li><b>BoTNet:</b> MHSA replacing 3 × 3 convs in the last stage; global reasoning where N is small; strong for detection/instance segmentation.</li>
<li><b>Choice:</b> start with SE/GC for cheap context; add global attention at low resolution when long-range relations matter; consider full transformers or hybrids when data and compute allow.</li>
</ul>`,
    must: ["What each computes", "Cost scaling", "Usage guidance"],
    nice: ["GCNet observation", "Hardware efficiency"],
    senior: ["FLOPs vs latency", "Initialization when inserting into pretrained nets"],
    flags: ["Confuses SE with spatial attention", "Ignores N² cost"],
    follow: ["How would you add attention to a detector's FPN?", "Why zero-init the output?", "What do hybrids like CoAtNet do?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 2,
    prompt: "Write the non-local operation and show that the embedded Gaussian version is self-attention. Then derive its FLOPs at a ResNet stage and compare with a bottleneck block.",
    model: `<ul>
<li>y_i = (1/C(x)) Σ_j f(x_i, x_j) g(x_j), z_i = W_z y_i + x_i.</li>
<li><b>Embedded Gaussian:</b> f = exp(θ(x_i)ᵀφ(x_j)), C(x) = Σ_j f ⇒ y_i = Σ_j softmax_j(θᵀφ) g(x_j) = softmax(QKᵀ)V with Q = θ(X), K = φ(X), V = g(X) (no √d scaling in the original).</li>
<li><b>FLOPs:</b> projections θ, φ, g: 3NC(C/2); W_z: N(C/2)C; scores + mixing: 2N²(C/2). Bottleneck block: N(C·C/4 + 9(C/4)² + (C/4)·C) ≈ 1.06NC².</li>
<li><b>Example:</b> res4 at 224 px (N = 196, C = 1,024): non-local ≈ 411 M + 39 M ≈ 450 M ≈ 2× a bottleneck block; at res2 (N = 3,136, C = 256) the N² term (≈ 2.5 G) dominates, ≈ 13× a block.</li>
</ul>`,
    must: ["Correct formula", "Equivalence to softmax attention", "FLOP terms"],
    nice: ["Numerical example", "Stage dependence"],
    senior: ["Memory of N² matrix", "Subsampling tricks (pooling keys)"],
    flags: ["Forgets normalization", "Treats cost as linear in N"],
    follow: ["How does subsampling φ and g reduce cost?", "What about dot-product f without softmax?", "How would you handle video?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You add non-local blocks to all stages of a segmentation network trained at 1,024 × 2,048. Training runs out of memory and, after reducing the batch, accuracy is worse than before. What happened and what would you do?",
    model: `<ul>
<li><b>Memory:</b> at stride 4 there are 256 × 512 = 131,072 positions; the attention matrix has 1.7 × 10¹⁰ entries: impossible. Even stride 8 is huge.</li>
<li><b>Accuracy:</b> smaller batches hurt BN statistics; random-initialized blocks perturb pretrained features; too many new parameters.</li>
<li><b>Fix:</b> only at stride 16/32 or on pooled keys/values (subsample φ, g by 2–4×); criss-cross or axial attention; GCNet-style global context; window attention; zero-init the output; use SyncBN/GN; consider FlashAttention for memory.</li>
<li><b>Validate:</b> ablate the position of the block; measure memory and latency per change.</li>
</ul>`,
    must: ["N² memory arithmetic", "Placement and cheaper variants", "Training stability fixes"],
    nice: ["Axial/criss-cross attention", "BN batch-size effect"],
    senior: ["Ablation plan", "Latency budget"],
    flags: ["Only lowers resolution", "Blames the optimizer"],
    follow: ["What is axial attention's cost?", "How does key subsampling change results?", "Would a transformer backbone be better?"] },
  { id: "sys", code: "S", label: "System design", diff: 2,
    prompt: "A retail shelf-monitoring system must detect missing products on long shelves where context across the whole image matters (e.g., planogram consistency). Propose how to add long-range reasoning to a CNN detector within a 50 ms GPU budget.",
    model: `<ul>
<li><b>Baseline:</b> CNN + FPN detector at high resolution; measure where errors come from (context vs appearance).</li>
<li><b>Long-range module:</b> global attention or GC blocks on the stride-32 features (few hundred positions); axial attention along the shelf direction; or a small transformer encoder over pooled features (DETR-like encoder).</li>
<li><b>Object-level reasoning:</b> relation module/attention between detected boxes (cheap, N_boxes small) to enforce planogram patterns.</li>
<li><b>Budget:</b> profile latency; fused attention kernels; TensorRT; keep high-resolution stages convolutional.</li>
<li><b>Evaluation:</b> per-category recall for empty slots, consistency metrics, ablation with and without the module.</li>
</ul>`,
    must: ["Place attention at low resolution or on objects", "Latency awareness", "Evaluation"],
    nice: ["Axial attention", "Relation networks between boxes"],
    senior: ["Profiling plan", "Ablation"],
    flags: ["Global attention at stride 4", "No latency estimate"],
    follow: ["How does a relation module work?", "How do you test context dependence?", "Would a ViT backbone fit the budget?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l02",
  setup() {
    Nl.init(); Ec.init();
    Course.onTheme(() => { Nl.render(); Ec.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
