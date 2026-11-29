/* Lesson 3.6 · ResNet descendants */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));

/* ================= dense block ================= */
const Dn = (function () {
  let k = 32;
  function render() {
    const L = +$("#dnL").value, k0 = +$("#dnC0").value, H = +$("#dnH").value, bott = $("#dnB").checked;
    $("#dnLOut").textContent = L; $("#dnC0Out").textContent = k0; $("#dnHOut").textContent = H;
    const svg = $("#svgDn"); svg.innerHTML = "";
    const maxIn = k0 + (L - 1) * k, x0 = 70, W = 590, top = 14, rh = Math.min(16, 240 / L), gap = rh > 6 ? 2 : 1;
    const sc = W / (k0 + L * k);
    let P = 0, M = 0, naive = 0;
    for (let l = 1; l <= L; l++) {
      const cin = k0 + (l - 1) * k, y = top + (l - 1) * rh;
      svgEl("rect", { x: x0, y, width: k0 * sc, height: rh - gap, fill: css("--muted"), "fill-opacity": 0.5 }, svg);
      for (let j = 1; j < l; j++) svgEl("rect", { x: x0 + (k0 + (j - 1) * k) * sc, y, width: Math.max(0.8, k * sc - 0.5), height: rh - gap, fill: `hsl(${(j * 47) % 360} 65% 55%)` }, svg);
      svgEl("rect", { x: x0 + cin * sc + 3, y, width: Math.max(1, k * sc - 0.5), height: rh - gap, fill: "none", stroke: css("--ink"), "stroke-width": 0.8, "stroke-dasharray": "2 2" }, svg);
      if (rh >= 9 && (L <= 16 || l % 4 === 1 || l === L)) { const t = svgEl("text", { x: x0 - 6, y: y + rh - gap - 2, "text-anchor": "end" }, svg); t.textContent = `layer ${l}`; }
      if (bott) { P += 2 * cin + cin * 4 * k + 8 * k + 9 * 4 * k * k; M += H * H * (cin * 4 * k + 9 * 4 * k * k); }
      else { P += 2 * cin + 9 * cin * k; M += H * H * 9 * cin * k; }
      naive += cin;
    }
    const yb = top + L * rh + 14;
    svg.setAttribute("viewBox", `0 0 680 ${Math.ceil(yb + 10)}`);
    const lt = svgEl("text", { x: x0, y: yb, class: "ks-t" }, svg); lt.textContent = `gray: block input · colors: earlier layers (${k} each) · dashed: new output`;
    const out = k0 + L * k;
    $("#dnRes").innerHTML = [
      ["Block output", `${out} channels`, `${k0} + ${L} × ${k} · after transition (θ = 0.5): ${Math.floor(out / 2)}`],
      ["Block parameters", big(P), `${bott ? "with" : "without"} bottleneck · widest input ${maxIn}`],
      ["Multiply-adds", big(M), `at ${H}×${H}`],
      ["Concat memory, naive", (naive * H * H * 4 / 1e6).toFixed(1) + " MB", `vs ${(out * H * H * 4 / 1e6).toFixed(1)} MB with a shared buffer (${(naive / out).toFixed(1)}×)`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() {
    segInit("dnK", k, v => { k = v; render(); });
    ["dnL", "dnC0", "dnH"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#dnB").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= ResNeXt cardinality ================= */
const Rx = (function () {
  const CS = [1, 2, 4, 8, 16, 32, 64, 128], BUD = 512 * 64 + 9 * 64 * 64;
  const PAPER = [[1, 64, 23.9, 22.0], [2, 40, 23.0, 21.7], [4, 24, 22.6, 21.4], [8, 14, 22.3, 21.3], [32, 4, 22.2, 21.2]];
  const matchD = (C) => Math.max(1, Math.round((-512 * C + Math.sqrt((512 * C) ** 2 + 4 * 9 * C * BUD)) / (18 * C)));
  function render() {
    const C = CS[+$("#rxC").value], match = $("#rxMatch").checked;
    const dEl = $("#rxD");
    if (match) { dEl.value = matchD(C); dEl.disabled = true; } else dEl.disabled = false;
    const d = +dEl.value;
    $("#rxCOut").textContent = C; $("#rxDOut").textContent = d;
    const Wt = C * (512 * d + 9 * d * d), Mac = Wt * 56 * 56, width = C * d;
    const svg = $("#svgRx"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), sunk = css("--sunk"), line = css("--line");
    const box = (x, y, w, h, t1, t2, col) => { svgEl("rect", { x, y, width: w, height: h, rx: 6, fill: sunk, stroke: col, "stroke-width": 1.4 }, svg); const a = svgEl("text", { x: x + w / 2, y: y + 17, "text-anchor": "middle", class: "ks-t" }, svg); a.textContent = t1; if (t2) { const b = svgEl("text", { x: x + w / 2, y: y + 32, "text-anchor": "middle" }, svg); b.textContent = t2; } };
    box(20, 90, 120, 40, "input", "256 ch", line);
    box(165, 90, 120, 40, "1×1 conv", `256 → ${width}`, hot);
    // grouped 3x3
    const gx = 310, gw = 190, gy = 40, gh = 140;
    svgEl("rect", { x: gx, y: gy, width: gw, height: gh, rx: 8, fill: "none", stroke: acc, "stroke-width": 1.4 }, svg);
    const gt = svgEl("text", { x: gx + gw / 2, y: gy - 8, "text-anchor": "middle", class: "ks-t" }, svg); gt.textContent = `3×3 grouped conv, ${C} group${C > 1 ? "s" : ""} × ${d} ch`;
    const show = Math.min(C, 32), cols = show <= 8 ? show : 8, rows = Math.ceil(show / cols), cw = (gw - 20) / cols, ch = (gh - 20) / rows;
    for (let i = 0; i < show; i++) { const r = Math.floor(i / cols), c = i % cols; svgEl("rect", { x: gx + 10 + c * cw + 1, y: gy + 10 + r * ch + 1, width: cw - 3, height: ch - 3, rx: 2, fill: acc, "fill-opacity": 0.25 + 0.5 * Math.min(1, d / 64) }, svg); }
    if (C > 32) { const t = svgEl("text", { x: gx + gw / 2, y: gy + gh + 14, "text-anchor": "middle" }, svg); t.textContent = `(first 32 of ${C} groups shown)`; }
    box(525, 90, 135, 40, "1×1 conv", `${width} → 256`, hot);
    [[140, 165], [285, gx], [gx + gw, 525]].forEach(([a, b]) => svgEl("line", { x1: a, y1: 110, x2: b, y2: 110, stroke: line, "stroke-width": 1.4 }, svg));
    svgEl("path", { d: "M 80 130 C 80 222, 592 222, 592 132", fill: "none", stroke: css("--hot"), "stroke-width": 1.6, "stroke-dasharray": "5 3" }, svg);
    const s2 = svgEl("text", { x: 600, y: 160, "text-anchor": "start" }, svg); s2.textContent = "+ shortcut";
    $("#rxRes").innerHTML = [
      [`ResNeXt block (${C}×${d}d)`, comma(Wt) + " weights", `${(100 * Wt / BUD).toFixed(0)}% of the ResNet bottleneck (69,632)`],
      ["Middle width C·d", String(width), "channels in the grouped 3×3 (ResNet: 64)"],
      ["Multiply-adds at 56×56", big(Mac), "per block, per image"],
      ["3×3 share of weights", (100 * 9 * C * d * d / Wt).toFixed(0) + "%", "grouping keeps the 3×3 cheap as width grows"]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
    // accuracy chart
    const a = $("#svgRxAcc"); a.innerHTML = "";
    const x0 = 60, x1 = 664, y0 = 14, y1 = 130, lo = 20.5, hi = 25.2, bw = (x1 - x0) / PAPER.length;
    const Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    [21, 22, 23, 24].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.6 }, a); const t = svgEl("text", { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, a); t.textContent = v + "%"; });
    PAPER.forEach(([pc, pd, e50, e101], i) => {
      const x = x0 + i * bw + bw * 0.2, w = bw * 0.28, cur = pc === C && (!match || pd === d || match);
      [[e50, acc, 0], [e101, hot, 1]].forEach(([e, col, j]) => {
        svgEl("rect", { x: x + j * (w + 4), y: Y(e), width: w, height: y1 - Y(e), rx: 2, fill: col, "fill-opacity": cur ? 1 : 0.45 }, a);
        const t = svgEl("text", { x: x + j * (w + 4) + w / 2, y: Y(e) - 4, "text-anchor": "middle", class: cur ? "ks-t" : "" }, a); t.textContent = e.toFixed(1);
      });
      const lb = svgEl("text", { x: x + w + 2, y: y1 + 15, "text-anchor": "middle", class: cur ? "ks-t" : "" }, a); lb.textContent = `${pc}×${pd}d`;
    });
    [["ResNeXt-50", acc], ["ResNeXt-101", hot]].forEach(([lab, c], j) => { svgEl("rect", { x: x0 + 360 + j * 130, y: y0 - 2, width: 12, height: 12, fill: c }, a); const t = svgEl("text", { x: x0 + 378 + j * 130, y: y0 + 8 }, a); t.textContent = lab; });
    const yl = svgEl("text", { x: x0, y: y0 + 8 }, a); yl.textContent = "top-1 error (paper, table 3)";
  }
  function init() {
    ["rxC", "rxD"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#rxMatch").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Wide ResNet", "WRN-d-k: width × k, fewer blocks. Cost ∝ k². 16-layer wide nets beat 1000-layer thin ResNets on CIFAR and train faster. Dropout between the block's convs."],
  ["Stochastic depth / drop path", "Drop whole residual blocks in training with survival p_ℓ decaying linearly 1 → 0.5; scale by p_ℓ at test. Expected depth ≈ 3L/4, ~25% faster."],
  ["DenseNet connectivity", "x_ℓ = H_ℓ([x_0, …, x_{ℓ−1}]); L(L+1)/2 connections in an L-layer block. Concatenate, don't add."],
  ["Growth rate", "Each layer adds k channels (k = 32 on ImageNet). Layer ℓ's input: k₀ + (ℓ − 1)k. Block output: k₀ + Lk."],
  ["DenseNet-BC", "Bottleneck: BN-ReLU-1×1 (4k) then BN-ReLU-3×3 (k). Transition: 1×1 with compression θ = 0.5, then 2×2 avg pool."],
  ["DenseNet-121", "Blocks of 6, 12, 24, 16 layers; ≈ 8 M params, ≈ 2.8 G multiply-adds, 74.4% top-1 (torchvision). Memory-hungry if implemented naively."],
  ["ResNeXt block", "Sum of C identical paths (1×1 to d, 3×3, 1×1 back) = wide 1×1 + 3×3 grouped conv (C groups) + 1×1."],
  ["ResNeXt-50 32×4d", "25.0 M params, 4.2 G FLOPs, like ResNet-50; top-1 error 23.9% → 22.2% as C goes 1 → 32 at constant cost."],
  ["Cardinality vs depth/width", "At 2× ResNet-101 cost: ResNeXt-101 64×4d 20.4% vs ResNet-200 21.7% and wider ResNet-101 21.3%."],
  ["Grouped conv cost", "k²·C_in·C_out / g for g groups. g = C_in is depthwise. AlexNet's 2-GPU split was g = 2."],
  ["Complexity matching", "C·(512d + 9d²) ≈ 69,632 at 256 channels: (1, 64), (2, 40), (4, 24), (8, 14), (32, 4). Middle width C·d grows 64 → 128."],
  ["Practical speed", "FLOPs ≠ latency: DenseNet's concatenations and ResNeXt's grouped convs are memory-bound; wide nets use GPUs well."]
];

/* ================= questions ================= */
const QS = [
  { id: "conn", type: "numeric", diff: 1,
    stem: "<p>How many direct connections does a dense block with L = 12 layers have, counting the block input as a source (L(L+1)/2)?</p>",
    answer: 78, tol: 0, unit: "connections",
    mistakes: { 12: "That is a plain chain. In a dense block each layer connects to all later layers.", 66: "That is L(L−1)/2; the formula including the block input is L(L+1)/2.", 144: "That is L²." },
    explain: "12 · 13 / 2 = 78." },
  { id: "chans", type: "numeric", diff: 1,
    stem: "<p>A dense block has 256 input channels, growth rate 32 and 24 layers. How many channels does it output?</p>",
    answer: 1024, tol: 0, unit: "channels",
    mistakes: { 768: "Add the block input: 256 + 24 · 32.", 32: "That is what each layer adds. The block outputs the concatenation of everything.", 512: "After the next transition with θ = 0.5 it becomes 512; the block itself outputs 1024." },
    explain: "256 + 24 · 32 = 1024. With compression θ = 0.5 the transition reduces it to 512." },
  { id: "inl", type: "numeric", diff: 2,
    stem: "<p>In the same block (k₀ = 256, k = 32), how many input channels does layer 10 receive?</p>",
    answer: 544, tol: 0, unit: "channels",
    mistakes: { 576: "Layer ℓ receives the outputs of ℓ − 1 earlier layers: 256 + 9 · 32.", 320: "It receives all earlier layers, not just the previous one." },
    explain: "k₀ + (ℓ − 1)k = 256 + 9 · 32 = 544." },
  { id: "concat", type: "single", diff: 2,
    stem: "<p>What is the key difference between how ResNet and DenseNet combine earlier features?</p>",
    options: [
      ["ResNet concatenates, DenseNet adds.", "The reverse."],
      ["ResNet adds the block input to the output; DenseNet concatenates all earlier feature maps, so they are passed on unchanged and width grows.", "Correct."],
      ["DenseNet has no skip connections.", "It has skip connections between all pairs of layers in a block."],
      ["They are equivalent.", "Addition mixes features into shared channels; concatenation preserves them."]
    ], correct: [1],
    explain: "Concatenation enables feature reuse and narrow layers, at the price of activation memory." },
  { id: "mem", type: "single", diff: 2,
    stem: "<p>DenseNet-121 has a third of ResNet-50's parameters and fewer FLOPs, yet a naive implementation runs out of GPU memory at a smaller batch size. Why?</p>",
    options: [
      ["Its weights are stored in float64.", "No."],
      ["Each layer allocates a new concatenated input tensor, so activation memory grows quadratically with block depth, even though weights are few.", "Correct. Shared buffers with recomputation fix it."],
      ["Growth rate 32 is too large for GPUs.", "Not the cause."],
      ["DenseNet uses larger kernels.", "It uses 1×1 and 3×3."]
    ], correct: [1],
    explain: "Parameters and activations are different budgets (lesson 3.1)." },
  { id: "group", type: "numeric", diff: 1,
    stem: "<p>A 3×3 convolution maps 128 to 128 channels with 32 groups (no bias). How many weights does it have?</p>",
    answer: 4608, tol: 0, unit: "weights",
    mistakes: { 147456: "That is the ungrouped convolution. Divide by the number of groups.", 144: "Each group has 4 input and 4 output channels: 32 · 9 · 4 · 4.", 36864: "That divides by 4 instead of 32." },
    explain: "9 · 128 · 128 / 32 = 4,608." },
  { id: "rxw", type: "numeric", diff: 2,
    stem: "<p>A ResNeXt block at 256 channels uses C = 32 paths of width d = 4. How many conv weights does it have (no biases)?</p>",
    answer: 70144, tol: 0, unit: "weights",
    mistakes: { 69632: "That is the ResNet-50 bottleneck (C = 1, d = 64). Compute 32 · (256·4 + 9·16 + 4·256).", 2192: "That is one path. There are 32.", 65536: "Include the 3×3 conv: 32 · 9 · 4 · 4 = 4,608." },
    explain: "32 · (1,024 + 144 + 1,024) = 70,144, about the same as ResNet's 69,632." },
  { id: "equiv", type: "single", diff: 2,
    stem: "<p>How is a ResNeXt block with cardinality 32 and width 4 implemented efficiently?</p>",
    options: [
      ["As 32 separate small networks run in a loop", "Equivalent but slow; the paper uses form (c)."],
      ["As a 1×1 conv to 128 channels, a 3×3 grouped conv with 32 groups, and a 1×1 conv back to 256 channels", "Correct."],
      ["As a depthwise convolution", "Depthwise means groups = channels (128 here); ResNeXt uses 32 groups of 4."],
      ["As an Inception module", "Inception's branches differ; ResNeXt's are identical."]
    ], correct: [1],
    explain: "Summing paths that end in 1×1 convs equals one 1×1 conv on their concatenation." },
  { id: "scale", type: "single", diff: 2,
    stem: "<p>At about twice ResNet-101's complexity, which change gave the lowest ImageNet error in the ResNeXt paper?</p>",
    options: [
      ["Going deeper (ResNet-200)", "21.7% top-1."],
      ["Going wider (ResNet-101 with wider bottlenecks)", "21.3% top-1."],
      ["Increasing cardinality (ResNeXt-101 64×4d)", "Correct: 20.4% top-1."],
      ["Removing BatchNorm", "Not tested and not helpful."]
    ], correct: [2],
    explain: "For this block design, cardinality was the most effective dimension to grow." },
  { id: "sd", type: "numeric", diff: 2,
    stem: "<p>Stochastic depth with 54 residual blocks and survival probability decaying linearly from 1 to p_L = 0.5 (p_ℓ = 1 − (ℓ/L)·0.5). What is the expected number of active blocks per training step? One decimal.</p>",
    answer: 40.3, tol: 0.1, unit: "blocks",
    mistakes: { 40.5: "Close to 3L/4, but the exact sum is L − 0.5·(L + 1)/2 = 54 − 13.75.", 27: "That is p = 0.5 for every block. Early blocks survive almost always.", 54: "That is the full depth used at test time." },
    explain: "Σ p_ℓ = 54 − 0.5 · 55/2 = 54 − 13.75 = 40.25 ≈ 40.3, about three quarters of the depth." },
  { id: "wide", type: "single", diff: 2,
    stem: "<p>Doubling every layer's channels in a ResNet multiplies its parameters by about how much?</p>",
    options: [
      ["2×", "Each weight matrix grows in both input and output channels."],
      ["4×", "Correct: C_in · C_out grows by 2 · 2."],
      ["8×", "Only spatial 3D convolutions with a third channel-like axis would do that."],
      ["Unchanged", "No."]
    ], correct: [1],
    explain: "Parameters and MACs scale with width², activations linearly with width." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This is meant to be a ResNeXt-50 (32×4d) bottleneck for the first stage. What is wrong?</p><pre>block = nn.Sequential(\n    nn.Conv2d(256, 128, 1, bias=False), nn.BatchNorm2d(128), nn.ReLU(),\n    nn.Conv2d(128, 128, 3, padding=1, bias=False),\n    nn.BatchNorm2d(128), nn.ReLU(),\n    nn.Conv2d(128, 256, 1, bias=False), nn.BatchNorm2d(256))</pre>",
    options: [
      ["The first 1×1 should output 64 channels.", "ResNeXt-50 32×4d widens the middle to 32 · 4 = 128."],
      ["The 3×3 convolution is missing groups=32; as written it is a dense 3×3 with 32× the intended weights (147,456 instead of 4,608).", "Correct."],
      ["The last BatchNorm should be removed.", "It is standard (and is the one often zero-initialized)."],
      ["Padding should be 0.", "Padding 1 keeps the spatial size."]
    ], correct: [1],
    explain: "nn.Conv2d(128, 128, 3, padding=1, groups=32, bias=False). The shortcut addition is applied outside this Sequential." },
  { id: "true", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["Drop path (stochastic depth) is used in modern models such as ConvNeXt and ViTs.", "True."],
      ["DenseNet's transition layers reduce channels with a 1×1 conv and downsample with average pooling.", "True."],
      ["ResNeXt keeps the parameter count roughly constant while increasing cardinality.", "True: d shrinks as C grows."],
      ["Fewer FLOPs always means faster inference.", "False: memory traffic and kernel efficiency matter."]
    ], correct: [0, 1, 2],
    explain: "Compare FLOPs, parameters, memory and measured latency separately." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["ResNet", "Stochastic depth", "Wide Residual Networks", "DenseNet", "ResNeXt"],
    start: [2, 4, 0, 3, 1],
    explain: "Dec 2015 → Mar 2016 → May 2016 → Aug 2016 → Nov 2016." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "dvr", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare ResNet and DenseNet: how they combine features, their parameter and memory costs, and when you would pick each.",
    model: `<p><b>Combination.</b> ResNet: \\(y = x + F(x)\\), addition into the same channels; width stays constant within a stage. DenseNet: \\(x_\\ell = H_\\ell([x_0,\\dots,x_{\\ell-1}])\\), concatenation; each layer adds only \\(k\\) channels and sees all earlier features unchanged.</p>
<p><b>Consequences.</b></p>
<ul>
<li><b>Parameters:</b> DenseNet layers are narrow (k = 32), so DenseNet-121 has ≈ 8 M parameters vs ResNet-50's 25.6 M at somewhat lower accuracy (74.4% vs 76.1% with original recipes); DenseNet-201 (≈ 20 M) matched ResNet-101 (≈ 44.5 M).</li>
<li><b>Feature reuse:</b> later layers can use early edges and textures directly; good for small datasets and transfer (e.g. CheXNet).</li>
<li><b>Memory and speed:</b> width grows inside each block; naive implementations store each concatenated input (quadratic memory). Concatenations are memory-bound, so DenseNets run slower than their FLOPs suggest. Memory-efficient implementations need shared buffers and recomputation.</li>
<li><b>Gradient flow:</b> both have short paths from loss to every layer; DenseNet's are even more direct.</li>
</ul>
<p><b>Pick:</b> ResNet (or a modern descendant) as the default backbone: fast, well supported, great pretrained weights, works with detection/segmentation necks. DenseNet when parameter count matters more than throughput (small models, small datasets, some medical work), with a memory-efficient implementation.</p>`,
    must: ["Addition vs concatenation", "DenseNet: fewer parameters, more activation memory", "A justified choice"],
    nice: ["Numbers (8 M vs 25.6 M)", "Feature reuse / transfer use"],
    senior: ["Memory-bound concatenations vs FLOPs", "Memory-efficient implementation"],
    flags: ["Says DenseNet is strictly better because of fewer parameters", "Confuses growth rate with depth"],
    follow: ["How would you implement DenseNet memory-efficiently?", "Where do U-Nets sit on the add-vs-concat choice?", "Why is DenseNet rarely used as a detection backbone?"] },
  { id: "rxmath", code: "M", label: "Derivation", diff: 2,
    prompt: "Show that a ResNeXt block (sum of C paths of 1×1 → 3×3 → 1×1 with width d) is equivalent to a bottleneck with a grouped 3×3 convolution, and compute its parameters for C = 32, d = 4 at 256 channels.",
    model: `<p><b>Equivalence.</b> Path \\(i\\): \\(z_i = W^{(1)}_i x\\) (1×1, 256 → d), \\(u_i = \\sigma(K_i * \\sigma(z_i))\\) (3×3, d → d, with BN/ReLU), output \\(W^{(3)}_i u_i\\) (1×1, d → 256). Block: \\(y = x + \\sum_i W^{(3)}_i u_i\\).</p>
<ol>
<li>All \\(W^{(1)}_i\\) read the same \\(x\\): stacking them gives one 1×1 conv 256 → Cd whose output channels are grouped by path.</li>
<li>Each \\(K_i\\) reads only its own d channels: together, a 3×3 conv Cd → Cd with C groups (block-diagonal across channels).</li>
<li>Summing the last 1×1 layers' outputs equals one 1×1 conv Cd → 256 applied to the concatenated paths, with the paths' weight matrices placed side by side: \\(\\sum_i W_i u_i = [W_1 \\cdots W_C]\\,u\\).</li>
</ol>
<p>So the block is 1×1 (256→128) → grouped 3×3 (128→128, 32 groups) → 1×1 (128→256), plus the shortcut. (BN on the concatenated channels equals per-path BN since BN is per-channel.)</p>
<p><b>Parameters:</b> \\(256\\cdot128 + 9\\cdot128\\cdot128/32 + 128\\cdot256 = 32{,}768 + 4{,}608 + 32{,}768 = 70{,}144\\), vs ResNet's bottleneck \\(256\\cdot64 + 9\\cdot64^2 + 64\\cdot256 = 69{,}632\\). Same budget, but the middle layer is twice as wide (128 vs 64) because grouping cuts the 3×3 cost by 32.</p>`,
    must: ["Shared-input 1×1s merge into one conv", "3×3 paths form a grouped conv", "Summed 1×1s equal one 1×1 on the concatenation", "70,144 parameters"],
    nice: ["Comparison with 69,632", "BN per-channel argument"],
    senior: ["Explains why wider middle at same cost helps", "Mentions grouped conv efficiency on hardware"],
    flags: ["Treats summation as concatenation without the 1×1 argument", "Forgets to divide by groups"],
    follow: ["What happens at C = d·C (depthwise)?", "Why are grouped convs slower per FLOP on GPUs?", "How would you pick C and d for a new stage width?"] },
  { id: "scaledim", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "You have twice the compute budget for a ResNet-style backbone. Discuss going deeper, wider, or increasing cardinality, with evidence.",
    model: `<p><b>Deeper</b> (more blocks): cost grows linearly; diminishing returns once optimization is solved; more sequential layers raise latency. ResNet-200 at ≈ 2× ResNet-101 reached 21.7% top-1 error; ResNet-1202 on CIFAR overfit.</p>
<p><b>Wider</b> (more channels): cost grows with width², so 2× budget allows ≈ 1.4× width; wide layers are GPU-efficient and reduce latency per FLOP; Wide ResNets beat 1000-layer thin ones on CIFAR, and a wider ResNet-101 reached 21.3%.</p>
<p><b>Cardinality</b> (ResNeXt): more, thinner grouped paths; at 2× ResNet-101 cost, ResNeXt-101 64×4d reached 20.4%, the best of the three in the paper. Grouped convs are less hardware-efficient, so the accuracy gain costs some throughput.</p>
<p><b>Resolution</b> is a fourth option: higher input resolution helps fine-grained recognition and detection; EfficientNet showed scaling depth, width and resolution together (compound scaling) beats scaling any one.</p>
<p><b>How I'd decide:</b> start from the deployment constraint (latency on target hardware, memory), consider proven scaled families (ResNeXt, RegNet, EfficientNet, ConvNeXt) rather than ad-hoc changes, and run a small sweep measuring accuracy vs measured latency, not FLOPs.</p>`,
    must: ["Discusses all three dimensions", "Cost scaling (linear depth, quadratic width)", "Cites evidence (ResNeXt table 4 or WRN)"],
    nice: ["Latency/hardware implications", "Resolution / compound scaling"],
    senior: ["Decision driven by deployment metric", "Mentions RegNet/EfficientNet as systematic answers"],
    flags: ["Assumes deeper is always better", "Ignores hardware efficiency"],
    follow: ["Why does width scale cost quadratically but activations linearly?", "What did RegNet find about good width schedules?", "How does resolution scaling interact with receptive field?"] },
  { id: "oom", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You switch a segmentation encoder from ResNet-50 to DenseNet-121 to save parameters. Training now runs out of GPU memory at half the previous batch size, and each step is slower. Explain and fix.",
    model: `<p><b>Why.</b> Parameters are not the memory bottleneck in training; saved activations are. In a naive DenseNet implementation, every layer concatenates all previous feature maps into a new tensor and stores it (plus BN and ReLU outputs on that wide input) for backpropagation. Memory per dense block grows quadratically with its depth: for a 24-layer block with k₀ = 256, k = 32, the stored inputs sum to ~15× the block's output width. At segmentation resolutions this dominates. Concatenations and BN on wide inputs are memory-bandwidth-bound, so steps are slower despite fewer FLOPs.</p>
<p><b>Fixes:</b></p>
<ol>
<li><b>Memory-efficient DenseNet</b> (Pleiss et al.): preallocate one shared buffer per block for concatenations and recompute the cheap BN-ReLU-concat in the backward pass (torchvision's <code>memory_efficient=True</code> uses checkpointing).</li>
<li><b>Gradient checkpointing</b> per dense block in general.</li>
<li><b>Mixed precision</b> halves activation memory.</li>
<li>Reduce input crop size or growth rate if accuracy allows.</li>
<li>Or reconsider the switch: if parameters are not actually a constraint (they rarely are for training a segmentation model), ResNet-50 is usually the faster, simpler choice.</li>
</ol>
<p><b>Verify</b> with a memory profiler (peak allocated memory per layer) before and after.</p>`,
    must: ["Activations, not parameters, dominate training memory", "Quadratic growth from concatenation", "Memory-efficient implementation or checkpointing"],
    nice: ["Mixed precision", "Memory-bound concatenations explain slowness"],
    senior: ["Questions the motivation (parameters rarely the constraint)", "Profiles memory before changing things"],
    flags: ["Suggests reducing parameters further", "Blames the optimizer"],
    follow: ["How much compute does recomputation add?", "How would you estimate activation memory beforehand?", "What changes at inference time?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l06",
  setup() {
    Dn.init(); Rx.init();
    Course.onTheme(() => { Dn.render(); Rx.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
