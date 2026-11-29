/* Lesson 10.5 · Hierarchical transformers */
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
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const fmt = v => v >= 1e12 ? (v / 1e12).toFixed(2) + " T" : v >= 1e9 ? (v / 1e9).toFixed(2) + " G" : (v / 1e6).toFixed(1) + " M";

/* ================= windows and shifted windows ================= */
const Win = (function () {
  let G = 8, M = 4, sel = [2, 3];
  const fdiv = (a, b) => Math.floor(a / b);
  const W = (r, c) => [fdiv(r, M), fdiv(c, M)];                       /* regular window index */
  const SW = (r, c) => { const s = M / 2; return [fdiv(r - s, M), fdiv(c - s, M)]; }; /* shifted (masked) window index */
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  function compute(G_, M_, rc) {
    G = G_; M = M_;
    const [r, c] = rc, w = W(r, c), sw = SW(r, c);
    const inW = [], inSW = [], rf = new Set();
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      if (same(W(i, j), w)) inW.push([i, j]);
      if (same(SW(i, j), sw)) inSW.push([i, j]);
    }
    inSW.forEach(([i, j]) => { const wk = W(i, j); for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) if (same(W(a, b), wk)) rf.add(a * G + b); });
    const nW = (G / M) ** 2, nPad = (G / M + 1) ** 2, masked = 2 * (G / M) - 1;
    return { inW, inSW, rf, nW, nPad, masked };
  }
  function render() {
    const R = compute(G, M, sel);
    const svg = $("#svgWin"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const S = 192, cs = S / G, Y0 = 30, PX = [14, 236, 458];
    const titles = [`layer ℓ: ${M}×${M} windows`, `layer ℓ+1: shifted by ${M / 2}`, "after both layers"];
    PX.forEach((ox, k) => {
      txt(svg, { x: ox, y: 20, "font-size": 11, fill: mu }, titles[k]);
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
        let fill = "none";
        if (k === 0 && R.inW.some(p => p[0] === i && p[1] === j)) fill = PAL[0];
        if (k === 1 && R.inSW.some(p => p[0] === i && p[1] === j)) fill = PAL[1];
        if (k === 2 && R.rf.has(i * G + j)) fill = PAL[2];
        svgEl("rect", { x: ox + j * cs, y: Y0 + i * cs, width: cs, height: cs, fill: fill === "none" ? css("--surface") : fill, opacity: fill === "none" ? 1 : 0.45, stroke: line, "stroke-width": 0.6 }, svg);
      }
      /* window boundaries */
      const off = k === 1 ? M / 2 : 0;
      for (let t = off; t <= G; t += M) { if (t === 0 || t === G) continue; svgEl("line", { x1: ox + t * cs, x2: ox + t * cs, y1: Y0, y2: Y0 + S, stroke: ink, "stroke-width": 2 }, svg); svgEl("line", { x1: ox, x2: ox + S, y1: Y0 + t * cs, y2: Y0 + t * cs, stroke: ink, "stroke-width": 2 }, svg); }
      svgEl("rect", { x: ox, y: Y0, width: S, height: S, fill: "none", stroke: ink, "stroke-width": 2 }, svg);
      svgEl("rect", { x: ox + sel[1] * cs + 1.5, y: Y0 + sel[0] * cs + 1.5, width: cs - 3, height: cs - 3, fill: "none", stroke: PAL[3], "stroke-width": 2.5 }, svg);
    });
    txt(svg, { x: 14, y: Y0 + S + 18, "font-size": 10, fill: mu }, "click a token; thick lines are window borders; red outline = selected token");
    $("#winRes").innerHTML = resCells([
      ["Tokens attended in layer ℓ", String(R.inW.length), `its ${M}×${M} window`],
      ["Tokens attended in layer ℓ+1", String(R.inSW.length), R.inSW.length < M * M ? "a border window: smaller (masked)" : "a full shifted window"],
      ["Receptive field after two layers", String(R.rf.size), `of ${G * G} tokens; a single window covers ${M * M}`],
      ["Windows per layer", `${R.nW} regular`, `shifted: ${R.nPad} with padding, or ${R.nW} batched via cyclic shift (${R.masked} need masks)`]
    ]);
    return R;
  }
  function init() {
    segInit("winG", G, v => { G = v; sel = [Math.min(sel[0], G - 1), Math.min(sel[1], G - 1)]; render(); });
    segInit("winM", M, v => { M = v; render(); });
    const svg = $("#svgWin");
    svg.addEventListener("click", e => { const p = svgPt(svg, e), cs = 192 / G;
      for (const ox of [14, 236, 458]) { const c = Math.floor((p.x - ox) / cs), r = Math.floor((p.y - 30) / cs); if (c >= 0 && c < G && r >= 0 && r < G) { sel = [r, c]; render(); return; } } });
    render();
  }
  return { init, render, compute };
})();

/* ================= complexity: global, window, spatial reduction ================= */
const Cx = (function () {
  const ST = [[4, 96, 8], [8, 192, 4], [16, 384, 2], [32, 768, 1]];   /* stride, Swin-T channels, PVT reduction ratio */
  let st = 0;
  function compute(res, s, M) {
    const [stride, C, Rr] = ST[s], h = Math.ceil(res / stride), N = h * h;
    const msa = 4 * N * C * C + 2 * N * N * C;
    const wmsa = 4 * N * C * C + 2 * M * M * N * C;
    const Nr = Math.max(1, N / (Rr * Rr)), sra = 2 * N * C * C + 2 * Nr * C * C + (Rr > 1 ? N * C * C : 0) + 2 * N * Nr * C;
    return { h, N, C, Rr, msa, wmsa, sra, memMsa: N * N * 2, memW: N * M * M * 2 };
  }
  function render() {
    const res = +$("#cxR").value, M = +$("#cxM").value; $("#cxROut").textContent = res; $("#cxMOut").textContent = M;
    const R = compute(res, st, M);
    const svg = $("#svgCx"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 70, X1 = 650, Y0 = 26, Y1 = 196, rlo = 224, rhi = 1600, elo = 7, ehi = 13;
    const sx = r => X0 + (X1 - X0) * (Math.log(r) - Math.log(rlo)) / (Math.log(rhi) - Math.log(rlo)), sy = v => Y1 - (Y1 - Y0) * (Math.log10(Math.max(v, 10 ** elo)) - elo) / (ehi - elo);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    for (let e = elo; e <= ehi; e++) { svgEl("line", { x1: X0, x2: X1, y1: sy(10 ** e), y2: sy(10 ** e), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(10 ** e) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, ["10 M", "100 M", "1 G", "10 G", "100 G", "1 T", "10 T"][e - elo]); }
    [224, 384, 512, 800, 1024, 1600].forEach(r => txt(svg, { x: sx(r), y: Y1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, String(r)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "input resolution (log scale) · multiply-adds of one attention layer at this stage");
    [["msa", PAL[3], "global MSA"], ["sra", PAL[1], `spatial reduction (R = ${R.Rr})`], ["wmsa", PAL[0], `window MSA (M = ${M})`]].forEach(([k, col, lab], j) => {
      let d = ""; for (let i = 0; i <= 60; i++) { const r = rlo * Math.pow(rhi / rlo, i / 60); d += (i ? "L" : "M") + sx(r).toFixed(1) + "," + sy(compute(r, st, M)[k]).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2.2 }, svg);
      svgEl("circle", { cx: sx(res), cy: sy(R[k]), r: 4.5, fill: col }, svg);
      txt(svg, { x: X0 + 8, y: Y0 + 15 + 14 * j, "font-size": 10, fill: col }, lab); });
    svgEl("line", { x1: sx(res), x2: sx(res), y1: Y0, y2: Y1, stroke: ink, "stroke-dasharray": "2 2" }, svg);
    $("#cxRes").innerHTML = resCells([
      [`Stage ${st + 1} tokens`, R.N.toLocaleString("en-US"), `${R.h}×${R.h} at stride ${ST[st][0]}, C = ${R.C}`],
      ["Global MSA", fmt(R.msa) + "MACs", `attention matrix ${(R.memMsa / 1e6).toFixed(R.memMsa < 1e7 ? 2 : 0)} MB per head (FP16)`],
      ["Window MSA", fmt(R.wmsa) + "MACs", `${(R.msa / R.wmsa).toFixed(1)}× cheaper; scores ${(R.memW / 1e6).toFixed(2)} MB per head`],
      ["Spatial-reduction attention", fmt(R.sra) + "MACs", `keys and values on ${Math.max(1, Math.round(R.N / R.Rr / R.Rr)).toLocaleString("en-US")} tokens`]
    ]);
    return R;
  }
  function init() { segInit("cxS", st, v => { st = v; render(); }); ["#cxR", "#cxM"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Why hierarchy", "Dense tasks need multi-scale features at strides 4–32; plain ViT gives one stride-16 map and global attention costs O(N²)."],
  ["Swin stages", "4×4 patches (C = 96 for Swin-T), then patch merging (2×2 concat → linear 4C → 2C) at strides 8, 16, 32."],
  ["Window attention", "Self-attention inside non-overlapping M×M windows (M = 7): cost linear in image size."],
  ["Shifted windows", "Alternate layers shift the partition by ⌊M/2⌋ so information crosses window borders."],
  ["Cyclic shift + mask", "Roll the map, keep the same number of windows, mask tokens that came from different regions."],
  ["Complexity", "Ω(MSA) = 4hwC² + 2(hw)²C; Ω(W-MSA) = 4hwC² + 2M²hwC."],
  ["Relative position bias", "Add B (from a (2M − 1)² table) to QKᵀ/√d inside each window; better than absolute embeddings."],
  ["Swin results", "Swin-T 81.3%, Swin-B 83.5% (IN-1k); Swin-L 87.3% (IN-22k); COCO 58.7 box AP / 51.1 mask AP; ADE20K 53.5 mIoU."],
  ["PVT", "Pyramid of plain attention with spatial-reduction attention: keys/values downsampled by R per stage."],
  ["MViT", "Multiscale ViT with pooling attention for video and images; channels grow as resolution shrinks."],
  ["Swin V2", "Scaled cosine attention, post-norm residuals, log-spaced continuous position bias; up to 3 B parameters."],
  ["ViTDet", "Plain ViT for detection: simple feature pyramid from the last map, window attention with a few global blocks."]
];

/* ================= questions ================= */
const QS = [
  { id: "cplx", type: "numeric", diff: 2,
    stem: "<p>Swin stage 1 at 224 px: a 56 × 56 map with C = 96 and windows M = 7. How many multiply-adds does the attention part (2M²hwC) of one W-MSA layer take, in millions?</p>",
    answer: 29.5, tol: 0.1, unit: "M",
    mistakes: { 1888: "That is global attention, 2(hw)²C.", 14.75: "Scores and the weighted sum each cost M²hwC: multiply by 2." },
    explain: "2 × 49 × 3,136 × 96 ≈ 29.5 M, against about 1.89 G for global attention on the same map." },
  { id: "ratio", type: "numeric", diff: 2,
    stem: "<p>For the attention terms only, how many times cheaper is window attention than global attention on a map of hw tokens with window M? Evaluate for hw = 3,136 and M = 7.</p>",
    answer: 64, tol: 0.1, unit: "×",
    mistakes: { 49: "The ratio is hw / M², not M².", 448: "That is hw / 7." },
    explain: "2(hw)²C / (2M²hwC) = hw / M² = 3,136 / 49 = 64." },
  { id: "shift", type: "single", diff: 1,
    stem: "<p>Why does Swin alternate regular and shifted window partitions?</p>",
    options: [
      ["To reduce memory", "Both partitions cost the same."],
      ["Without shifting, tokens in different windows never exchange information; shifting by half a window connects neighboring windows in the next layer", "Correct."],
      ["To implement patch merging", "Merging is separate."],
      ["To add positional information", "Positions come from the relative bias."]
    ], correct: [1],
    explain: "Stacking pairs of layers grows the receptive field across window borders, much like stacked convolutions." },
  { id: "cyclic", type: "single", diff: 2,
    stem: "<p>What problem does the cyclic shift with masking solve?</p>",
    options: [
      ["It makes attention global.", "No."],
      ["A shifted partition creates more, partly smaller windows at the borders; rolling the map lets the same number of equal-sized windows be computed as one batch, with masks preventing attention between tokens that are not adjacent in the image", "Correct."],
      ["It replaces relative position bias.", "No."],
      ["It removes the need for shifting.", "It implements the shift efficiently."]
    ], correct: [1],
    explain: "For an 8 × 8 map with M = 4: padding would need 9 windows, the cyclic shift keeps 4." },
  { id: "merge", type: "numeric", diff: 1,
    stem: "<p>Swin's patch merging concatenates each 2 × 2 group of tokens and applies a linear layer from 4C to 2C. For C = 192, how many weights does this layer have (no bias)?</p>",
    answer: 294912, tol: 0.5, unit: "",
    mistakes: { 147456: "The input is 4C = 768 and the output 2C = 384: 768 × 384.", 589824: "The output is 2C, not 4C." },
    explain: "768 × 384 = 294,912. Resolution halves in each direction and channels double, like a strided convolution stage." },
  { id: "bias", type: "numeric", diff: 2,
    stem: "<p>Swin's relative position bias for a 7 × 7 window is indexed from a learned table over all relative offsets. How many entries does the table have per head?</p>",
    answer: 169, tol: 0.1, unit: "",
    mistakes: { 49: "That is the number of tokens in a window.", 2401: "That is the full M² × M² bias matrix, which is gathered from the smaller table." },
    explain: "Offsets range from −6 to 6 in each direction: (2M − 1)² = 13² = 169." },
  { id: "pvt", type: "single", diff: 2,
    stem: "<p>How does PVT's spatial-reduction attention reduce cost?</p>",
    options: [
      ["It restricts attention to windows.", "That is Swin."],
      ["Queries stay at full resolution but keys and values are computed on a feature map downsampled by R in each direction, so the attention cost is divided by R²", "Correct."],
      ["It removes the softmax.", "No."],
      ["It uses fewer heads.", "Not the mechanism."]
    ], correct: [1],
    explain: "Each query still sees the whole image, but at coarser resolution; PVT uses R = 8, 4, 2, 1 over its four stages." },
  { id: "why", type: "multi", diff: 2,
    stem: "<p>Why did hierarchical transformers replace plain ViT as backbones for detection and segmentation in 2021? Select all that apply.</p>",
    options: [
      ["They produce feature maps at strides 4–32 that plug into FPN-style necks", "Correct."],
      ["Their attention cost grows linearly with image size", "Correct (Swin's windows)."],
      ["They have relative position biases that handle varying input sizes", "Correct."],
      ["They need no pretraining", "They are usually ImageNet-pretrained."],
      ["They use no attention", "They do."]
    ], correct: [0, 1, 2],
    explain: "ViTDet (2022) later showed a plain ViT can work well too with a simple pyramid and window attention, given strong pretraining (MAE)." },
  { id: "rf", type: "numeric", diff: 2,
    stem: "<p>On an 8 × 8 token map with M = 4, a token in the middle of the map attends to a full shifted window in layer ℓ+1. How many tokens can influence it after the regular layer ℓ and the shifted layer ℓ+1?</p>",
    answer: 64, tol: 0.1, unit: "tokens",
    mistakes: { 16: "That is one window.", 32: "The shifted window overlaps all four regular windows." },
    explain: "The central shifted window covers parts of all four regular windows, so after two layers the token depends on every token of the 8 × 8 map." },
  { id: "swin", type: "single", diff: 2,
    stem: "<p>Which numbers did Swin report?</p>",
    options: [
      ["87.3% ImageNet-1K top-1 (with ImageNet-22K pretraining), 58.7 box AP and 51.1 mask AP on COCO test-dev, 53.5 mIoU on ADE20K", "Correct."],
      ["90% ImageNet with no extra data", "No."],
      ["60 box AP on COCO with a ResNet", "No."],
      ["45 mIoU on ADE20K", "No."]
    ], correct: [0],
    explain: "The COCO and ADE20K margins over the previous best were +2.7 box AP, +2.6 mask AP and +3.2 mIoU." },
  { id: "v2", type: "single", diff: 3,
    stem: "<p>Swin V2 replaced dot-product attention with scaled cosine attention and changed the position bias. Why?</p>",
    options: [
      ["To reduce FLOPs", "Not the motivation."],
      ["Scaling to billions of parameters made attention logits of some heads grow very large and training unstable; cosine similarity bounds the logits, and a log-spaced continuous position bias transfers better across window sizes when fine-tuning at higher resolution", "Correct."],
      ["Cosine attention allows global attention", "No."],
      ["To support video", "Not the motivation."]
    ], correct: [1],
    explain: "Swin V2 also moved LayerNorm after each residual branch (res-post-norm) for stability." },
  { id: "vitdet", type: "single", diff: 2,
    stem: "<p>How does ViTDet get multi-scale features from a plain ViT?</p>",
    options: [
      ["It adds patch merging layers inside the ViT.", "That would make it hierarchical."],
      ["It builds a simple pyramid from the last stride-16 map with deconvolutions and pooling, and uses window attention with a few global attention blocks in the backbone", "Correct."],
      ["It runs the ViT at four resolutions.", "Too expensive and not the method."],
      ["It uses FPN lateral connections from intermediate ViT blocks.", "Found unnecessary."]
    ], correct: [1],
    explain: "With MAE pretraining, this competed with hierarchical backbones on COCO." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A shifted-window implementation gives worse accuracy than the paper. Inspect the shifted layer:</p><pre>x = torch.roll(x, shifts=(-s, -s), dims=(1, 2))\nwindows = window_partition(x, M)\nout = window_attention(windows, mask=None)\nx = window_reverse(out, M, H, W)\nx = torch.roll(x, shifts=(s, s), dims=(1, 2))</pre>",
    options: [
      ["The roll directions are wrong.", "Rolling by −s then +s is correct."],
      ["No attention mask is passed, so in the border windows tokens attend to tokens from the opposite side of the image that were wrapped around by the roll", "Correct."],
      ["window_reverse should be called before attention.", "No."],
      ["s should equal M.", "s = ⌊M/2⌋."]
    ], correct: [1],
    explain: "The mask adds −100 (effectively −∞) to scores between tokens from different sub-regions of each wrapped window." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["ViT", "PVT", "Swin Transformer", "Swin V2", "Hiera"],
    start: [3, 0, 4, 2, 1],
    explain: "Oct. 2020 → Feb. 2021 → Mar. 2021 → Nov. 2021 → 2023." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "swin", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the Swin Transformer: its stages, window attention, shifted windows, relative position bias and why it suited detection and segmentation better than ViT.",
    model: `<ul>
<li><b>Stages:</b> 4 × 4 patch embedding (C = 96 for Swin-T) → stage 1 at stride 4; patch merging halves resolution and doubles channels at strides 8, 16, 32; depths 2/2/6/2 (Swin-T).</li>
<li><b>Window attention:</b> MSA within non-overlapping 7 × 7 windows; cost 4hwC² + 2M²hwC, linear in the number of tokens.</li>
<li><b>Shifted windows:</b> every other block shifts the partition by ⌊M/2⌋; cyclic shift + masks keep the window count constant; information crosses windows over successive layers.</li>
<li><b>Relative position bias:</b> learned (2M − 1)² table per head added to the scores; translation-equivariant within windows.</li>
<li><b>Why for dense tasks:</b> multi-scale feature maps for FPN/UPerNet; linear cost for high-resolution inputs; strong ImageNet results (81.3% Swin-T) and COCO/ADE20K state of the art in 2021.</li>
</ul>`,
    must: ["Hierarchical stages with merging", "Window attention and cost", "Shift and mask", "Fit for dense tasks"],
    nice: ["Relative bias size", "Numbers"],
    senior: ["Trade-offs vs ViTDet and ConvNeXt", "Implementation details (masks)"],
    flags: ["Claims Swin uses global attention", "No mention of shifting"],
    follow: ["How does cyclic shift work?", "What changes in Swin V2?", "How would you use Swin in Mask R-CNN?"] },
  { id: "cost", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the complexity of global MSA and window MSA on an h × w map with C channels, and compare with spatial-reduction attention. Evaluate stage 1 of Swin-T at 224 px and at 1,024 px.",
    model: `<ul>
<li><b>MSA:</b> Q, K, V, O projections 4hwC²; scores QKᵀ: (hw)²C; weighted sum: (hw)²C → 4hwC² + 2(hw)²C.</li>
<li><b>W-MSA:</b> per window M² tokens: 4M²C² + 2M⁴C; × hw/M² windows → 4hwC² + 2M²hwC.</li>
<li><b>SRA (ratio R):</b> K, V on hw/R² tokens: projections ≈ 2hwC² + 2(hw/R²)C² + reduction ≈ hwC²; attention 2(hw)²C/R².</li>
<li><b>224 px, stage 1 (56², C = 96):</b> MSA ≈ 0.12 G + 1.89 G ≈ 2.0 G; W-MSA ≈ 0.12 G + 0.03 G ≈ 0.15 G.</li>
<li><b>1,024 px (256²):</b> MSA ≈ 2.4 G + 825 G; W-MSA ≈ 2.4 G + 0.6 G ≈ 3.0 G: the quadratic term makes global attention infeasible at high resolution.</li>
</ul>`,
    must: ["Both formulas derived", "Numerical evaluation", "SRA comparison"],
    nice: ["Memory of attention maps", "Scaling argument"],
    senior: ["Hardware efficiency of windows", "When global attention is still needed"],
    flags: ["Treats windows as overlapping", "Wrong exponent on hw"],
    follow: ["What does a global block add in ViTDet?", "How does neighborhood attention differ?", "What is the memory at 1,024 px?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You fine-tune an ImageNet-pretrained Swin-T for segmentation at 512 × 512 and 1,024 × 1,024 inputs. At 1,024 the model crashes with shape errors, and after padding fixes it, accuracy at image borders is poor. Investigate.",
    model: `<ul>
<li><b>Shapes:</b> feature maps must be divisible by M at each stage (and by 2 for merging); pad inputs to multiples of 32·M/… or pad feature maps per stage; remove padding after.</li>
<li><b>Masks:</b> padded tokens must be masked in attention, otherwise border windows attend to zeros; shifted-window masks must be recomputed for the new size.</li>
<li><b>Position bias:</b> relative bias is fine across image sizes; if window size changes, interpolate the bias table.</li>
<li><b>Border quality:</b> check padding mode, mask correctness, and data augmentation with crops that include borders; sliding-window inference with overlap.</li>
<li><b>Validation:</b> compare outputs on an image padded and unpadded; unit-test window partition/reverse round trips.</li>
</ul>`,
    must: ["Divisibility and padding", "Masking padded tokens", "Mask recomputation for new sizes"],
    nice: ["Bias interpolation", "Sliding-window inference"],
    senior: ["Unit tests for partitioning", "Systematic border analysis"],
    flags: ["Resizes everything to 224", "Ignores masks"],
    follow: ["How do you pick window size for high-res?", "What changes for video Swin?", "Would ConvNeXt avoid this?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Choose a backbone for a satellite-image building-segmentation service: 2,048 × 2,048 tiles, 0.3 m resolution, buildings from 5 to 500 pixels, GPU inference, 2 s per tile. Compare a plain ViT, Swin and a ConvNet.",
    model: `<ul>
<li><b>Tokens:</b> plain ViT/16 at 2,048 px: 16,384 tokens, global attention infeasible without windows (ViTDet-style) or tiling.</li>
<li><b>Swin:</b> multi-scale features (stride 4 for small buildings), linear cost; well supported in segmentation frameworks (UPerNet, Mask2Former); window size may be increased for context.</li>
<li><b>ConvNet (ConvNeXt):</b> similar accuracy, simpler deployment, efficient kernels; good baseline.</li>
<li><b>Pretraining:</b> remote-sensing pretrained weights (self-supervised on satellite imagery) matter as much as architecture.</li>
<li><b>Inference:</b> tile with overlap or process full tile with Swin/ConvNeXt at stride 4; TensorRT; measure latency at full size.</li>
<li><b>Decision:</b> benchmark Swin-T/ConvNeXt-T + UPerNet at equal latency; evaluate small-building IoU and boundary F-score.</li>
</ul>`,
    must: ["Token arithmetic", "Multi-scale need", "Benchmark plan"],
    nice: ["Domain pretraining", "Tiling strategy"],
    senior: ["Deployment simplicity", "Equal-latency comparison"],
    flags: ["Plain ViT with global attention at full res", "No latency analysis"],
    follow: ["How would you handle tile borders?", "What metric for buildings?", "Would a larger window help?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l05",
  setup() {
    Win.init(); Cx.init();
    Course.onTheme(() => { Win.render(); Cx.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
