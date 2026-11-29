/* Lesson 10.3 · Vision Transformer */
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
const div = t => { const a = Math.min(1, Math.abs(t)); return t >= 0 ? [255, Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.85)), 255] : [Math.round(255 * (1 - a * 0.85)), Math.round(255 * (1 - a * 0.6)), 255, 255]; };

/* ================= ViT size calculator ================= */
const Vc = (function () {
  const CFG = { Ti: [192, 12, 3], S: [384, 12, 6], B: [768, 12, 12], L: [1024, 24, 16], H: [1280, 32, 16] };
  const NAMES = ["Ti", "S", "B", "L", "H"];
  let mi = 2, P = 16;
  function compute(name, P, res) {
    const [d, L, h] = CFG[name], g = Math.floor(res / P), Np = g * g, N = Np + 1;
    const params = (3 * P * P * d + d) + d + N * d + L * (12 * d * d + 13 * d) + 2 * d + (d * 1000 + 1000);
    const embed = Np * 3 * P * P * d, perLayerLin = 12 * N * d * d, perLayerAttn = 2 * N * N * d;
    const macs = embed + L * (perLayerLin + perLayerAttn) + d * 1000;
    const attnMem = L * h * N * N * 2;
    return { d, L, h, g, N, params, macs, attnShare: L * perLayerAttn / macs, attnMem };
  }
  function render() {
    const res = +$("#vcR").value; $("#vcROut").textContent = res;
    const name = NAMES[mi], R = compute(name, P, res);
    const svg = $("#svgVc"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    /* image with patch grid */
    const S = 200, X0 = 14, Y0 = 26;
    const pix = imgFrom(64, 64, (x, y) => { const u = x / 64, v = y / 64; const sky = v < 0.55, sun = (u - 0.72) ** 2 + (v - 0.22) ** 2 < 0.012, hill = v > 0.55 + 0.12 * Math.sin(6 * u);
      return sun ? [250, 200, 70, 255] : hill ? [70 + 40 * v, 140 - 30 * v, 80, 255] : sky ? [150 + 60 * v, 190 + 30 * v, 235, 255] : [120, 160, 90, 255]; });
    svgEl("image", { x: X0, y: Y0, width: S, height: S, href: pix, preserveAspectRatio: "none" }, svg);
    const step = S / R.g; for (let k = 0; k <= R.g; k++) { const o = k * step; svgEl("line", { x1: X0 + o, x2: X0 + o, y1: Y0, y2: Y0 + S, stroke: "#fff", "stroke-width": R.g > 40 ? 0.3 : 0.8, opacity: 0.85 }, svg); svgEl("line", { x1: X0, x2: X0 + S, y1: Y0 + o, y2: Y0 + o, stroke: "#fff", "stroke-width": R.g > 40 ? 0.3 : 0.8, opacity: 0.85 }, svg); }
    txt(svg, { x: X0, y: 18, "font-size": 11, fill: mu }, `${res} px → ${R.g}×${R.g} patches of ${P}`);
    /* token sequence */
    const TX = 240, TY = 40;
    txt(svg, { x: TX, y: 18, "font-size": 11, fill: mu }, `[CLS] + ${R.g * R.g} tokens of ${3 * P * P} values → width ${R.d}`);
    const show = Math.min(14, R.g * R.g);
    svgEl("rect", { x: TX, y: TY, width: 22, height: 34, rx: 4, fill: PAL[3], opacity: 0.85 }, svg);
    txt(svg, { x: TX + 11, y: TY + 21, "text-anchor": "middle", "font-size": 9, fill: "#fff" }, "CLS");
    for (let k = 0; k < show; k++) { const x = TX + 26 + k * 26; svgEl("rect", { x, y: TY, width: 22, height: 34, rx: 4, fill: PAL[0], opacity: 0.25 + 0.6 * (k % R.g) / Math.max(1, R.g - 1) }, svg); }
    txt(svg, { x: TX + 26 + show * 26, y: TY + 22, "font-size": 12, fill: mu }, "…");
    txt(svg, { x: TX, y: TY + 52, "font-size": 10, fill: mu }, "+ position embeddings → L blocks → head on [CLS]");
    /* cost bars */
    const BX = 240, BY = 120, BW = 300;
    const rows = [["params", R.params / 1e6, 700, " M"], ["GMACs", R.macs / 1e9, 600, ""], ["attn share", 100 * R.attnShare, 100, "%"]];
    rows.forEach(([lab, v, mx, u], k) => { const y = BY + 30 * k;
      txt(svg, { x: BX, y: y + 12, "font-size": 11, fill: ink }, lab);
      svgEl("rect", { x: BX + 80, y, width: BW, height: 16, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX + 80, y, width: BW * Math.min(1, Math.log10(1 + v) / Math.log10(1 + mx)), height: 16, fill: [PAL[0], PAL[1], PAL[3]][k], opacity: 0.8 }, svg);
      txt(svg, { x: BX + 85 + BW, y: y + 12, "font-size": 11, fill: ink }, (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + u); });
    txt(svg, { x: BX, y: BY + 100, "font-size": 10, fill: mu }, "bars on a log scale; attention share = N²-terms / total MACs");
    $("#vcRes").innerHTML = resCells([
      [`ViT-${name}/${P} width/depth/heads`, `${R.d} / ${R.L} / ${R.h}`, `head width ${R.d / R.h}`],
      ["Tokens", R.N.toLocaleString("en-US"), `${R.g}² patches + CLS`],
      ["Parameters", (R.params / 1e6).toFixed(1) + " M", `position table ${(R.N * R.d / 1e3).toFixed(0)} K of them`],
      ["Compute", (R.macs / 1e9).toFixed(1) + " GMACs", `attention matrices ${(R.attnMem / 1e6).toFixed(R.attnMem < 1e8 ? 1 : 0)} MB per image (FP16, all layers)`]
    ]);
    return R;
  }
  function init() {
    segInit("vcM", mi, v => { mi = v; render(); });
    segInit("vcP", P, v => { P = v; render(); });
    $("#vcR").addEventListener("input", render); render();
  }
  return { init, render, compute };
})();

/* ================= resizing the position embeddings ================= */
const Pi = (function () {
  const G0 = 14, D = 32;
  let mode = 0, q = [4, 9], table, clean;
  function pe2(r, c) { const v = new Float64Array(D), h = D / 2; for (let i = 0; i < h / 2; i++) { const w = Math.PI / G0 * (i + 1) * 0.5; v[2 * i] = Math.sin(w * r); v[2 * i + 1] = Math.cos(w * r); v[h + 2 * i] = Math.sin(w * c); v[h + 2 * i + 1] = Math.cos(w * c); } return v; }
  function build() { const g = gaussFrom(mulberry32(14)); table = []; for (let r = 0; r < G0; r++) for (let c = 0; c < G0; c++) table.push(pe2(r, c).map(v => v + 0.12 * g())); }
  const cos = (a, b) => { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return s / Math.sqrt(na * nb); };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function resize(G1, m) {
    const out = [];
    if (m === 0) { /* 2D bilinear, half-pixel centers */
      for (let r = 0; r < G1; r++) for (let c = 0; c < G1; c++) { const y = Math.min(G0 - 1, Math.max(0, (r + 0.5) * G0 / G1 - 0.5)), x = Math.min(G0 - 1, Math.max(0, (c + 0.5) * G0 / G1 - 0.5));
        const y0 = Math.floor(y), x0 = Math.floor(x), y1 = Math.min(G0 - 1, y0 + 1), x1 = Math.min(G0 - 1, x0 + 1);
        out.push(lerp(lerp(table[y0 * G0 + x0], table[y0 * G0 + x1], x - x0), lerp(table[y1 * G0 + x0], table[y1 * G0 + x1], x - x0), y - y0)); } }
    else if (m === 1) { /* 1D interpolation of the flattened sequence */
      const n0 = G0 * G0, n1 = G1 * G1; for (let k = 0; k < n1; k++) { const t = Math.min(n0 - 1, Math.max(0, (k + 0.5) * n0 / n1 - 0.5)), a = Math.floor(t), b = Math.min(n0 - 1, a + 1); out.push(lerp(table[a], table[b], t - a)); } }
    else { /* reuse the table in raster order, repeating it when there are more tokens */
      for (let k = 0; k < G1 * G1; k++) out.push(table[k % (G0 * G0)].slice()); }
    return out;
  }
  function fidelity(T, G1) { let s = 0; for (let r = 0; r < G1; r++) for (let c = 0; c < G1; c++) { const ideal = pe2((r + 0.5) * G0 / G1 - 0.5, (c + 0.5) * G0 / G1 - 0.5); s += cos(T[r * G1 + c], ideal); } return s / (G1 * G1); }
  function compute(G1, m) { const T = resize(G1, m); return { T, fid: fidelity(T, G1) }; }
  function render() {
    const res = +$("#piR").value, G1 = Math.round(res / 16); $("#piROut").textContent = res;
    const R = compute(G1, mode);
    const svg = $("#svgPi"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const S = 210, X0 = 20, X1 = 290, Y0 = 30;
    const qv = table[q[0] * G0 + q[1]];
    svgEl("image", { x: X0, y: Y0, width: S, height: S, href: imgFrom(G0, G0, (c, r) => div(cos(qv, table[r * G0 + c]))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const q1 = [Math.min(G1 - 1, Math.floor((q[0] + 0.5) * G1 / G0)), Math.min(G1 - 1, Math.floor((q[1] + 0.5) * G1 / G0))], qv1 = R.T[q1[0] * G1 + q1[1]];
    svgEl("image", { x: X1, y: Y0, width: S, height: S, href: imgFrom(G1, G1, (c, r) => div(cos(qv1, R.T[r * G1 + c]))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    [[X0, G0, q], [X1, G1, q1]].forEach(([ox, G, qq]) => { const cs = S / G; svgEl("rect", { x: ox, y: Y0, width: S, height: S, fill: "none", stroke: line }, svg); svgEl("rect", { x: ox + qq[1] * cs, y: Y0 + qq[0] * cs, width: cs, height: cs, fill: "none", stroke: ink, "stroke-width": 2 }, svg); });
    txt(svg, { x: X0, y: 20, "font-size": 11, fill: mu }, "trained at 224, 14×14 (click a cell)");
    txt(svg, { x: X1, y: 20, "font-size": 11, fill: mu }, `resized for ${res}: ${G1}×${G1}`);
    const BX = 525, BW = 120;
    txt(svg, { x: BX, y: 44, "font-size": 11, fill: mu }, "fidelity");
    svgEl("rect", { x: BX, y: 54, width: BW, height: 14, fill: "none", stroke: line }, svg);
    svgEl("rect", { x: BX, y: 54, width: BW * Math.max(0, R.fid), height: 14, fill: R.fid > 0.8 ? PAL[2] : PAL[3], opacity: 0.85 }, svg);
    txt(svg, { x: BX, y: 88, "font-size": 12, fill: ink, "font-weight": 700 }, R.fid.toFixed(3));
    txt(svg, { x: BX, y: 108, "font-size": 10, fill: mu }, "mean cosine similarity");
    txt(svg, { x: BX, y: 122, "font-size": 10, fill: mu }, "to the true 2D encoding");
    txt(svg, { x: BX, y: 136, "font-size": 10, fill: mu }, "at each new position");
    const MODES = ["2D bilinear interpolation", "1D interpolation of the sequence", "reuse in raster order"];
    $("#piRes").innerHTML = resCells([
      ["New grid", `${G1} × ${G1}`, `${G1 * G1 + 1} tokens instead of ${G0 * G0 + 1}`],
      ["Method", MODES[mode], mode === 0 ? "what ViT and DeiT do" : "a common bug"],
      ["Fidelity", R.fid.toFixed(3), "1 = the 2D structure is preserved"],
      ["Compute change", (((G1 * G1 + 1) / (G0 * G0 + 1))).toFixed(2) + "× tokens", "attention terms grow with the square"]
    ]);
    return R;
  }
  function init() {
    build();
    segInit("piM", mode, v => { mode = v; render(); });
    $("#piR").addEventListener("input", render);
    const svg = $("#svgPi");
    svg.addEventListener("click", e => { const p = svgPt(svg, e), cs = 210 / G0, c = Math.floor((p.x - 20) / cs), r = Math.floor((p.y - 30) / cs); if (c >= 0 && c < G0 && r >= 0 && r < G0) { q = [r, c]; render(); } });
    render();
  }
  return { init, render, compute, build };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["ViT in one line", "Split the image into P×P patches, embed linearly, add position embeddings and a [CLS] token, run a Transformer encoder, classify from [CLS]."],
  ["Token count", "(H/P)·(W/P) + 1: 197 for 224 px with P = 16; 577 at 384 px."],
  ["Patch embedding", "Equivalent to a convolution with kernel P and stride P (3P² → d)."],
  ["Configs", "Ti 192/12/3, S 384/12/6, B 768/12/12, L 1024/24/16, H 1280/32/16 (width/depth/heads)."],
  ["ViT-B/16", "86.6 M params, 17.6 GMACs at 224 px."],
  ["Data hunger", "Weak inductive bias: worse than ResNets on ImageNet-1k alone; better with ImageNet-21k or JFT-300M pretraining."],
  ["Results", "ViT-H/14 on JFT-300M: 88.55% ImageNet, 94.55% CIFAR-100, 77.63% VTAB with 2.5k TPUv3-core-days (BiT-L: 9.9k)."],
  ["Fine-tuning", "Often at higher resolution: same patch size, more tokens, 2D-interpolate the position embeddings."],
  ["[CLS] vs GAP", "Either works with the right learning rate; GAP is common in later models."],
  ["Hybrid ViT", "Tokens from a ResNet feature map instead of raw patches; helps at small compute."],
  ["What it learns", "Position embeddings learn 2D structure; some heads attend globally even in the first layers; attention distance grows with depth."],
  ["Scaling", "Larger models and data keep improving; ViTs became the default backbone for foundation models (CLIP, DINOv2, SAM)."]
];

/* ================= questions ================= */
const QS = [
  { id: "tokens", type: "numeric", diff: 1,
    stem: "<p>A ViT with patch size 16 processes a 384 × 384 image. How many tokens enter the encoder, including the class token?</p>",
    answer: 577, tol: 0.1, unit: "",
    mistakes: { 576: "Add the class token.", 197: "That is for 224 × 224.", 1025: "Use patch size 16: 384 / 16 = 24 per side." },
    explain: "(384/16)² + 1 = 24² + 1 = 577, almost 3 times the 197 tokens at 224 px." },
  { id: "embed", type: "numeric", diff: 1,
    stem: "<p>How many weights (excluding bias) does the patch-embedding layer of ViT-B/16 have for RGB input?</p>",
    answer: 589824, tol: 0.5, unit: "",
    mistakes: { 196608: "Each patch has 16 × 16 × 3 = 768 values; multiply by d = 768.", 768: "That is the number of values per patch, not the weight count." },
    explain: "3 × 16 × 16 × 768 = 589,824: a convolution with 768 filters of size 16 × 16 × 3, stride 16." },
  { id: "conv", type: "single", diff: 1,
    stem: "<p>The ViT patch embedding (flatten each P × P patch and apply a shared linear map) is equivalent to:</p>",
    options: [
      ["a 1 × 1 convolution", "That would mix channels only per pixel."],
      ["a convolution with kernel size P and stride P, with d output channels", "Correct."],
      ["average pooling with stride P", "No learned weights."],
      ["a dilated convolution", "No."]
    ], correct: [1],
    explain: "Implementations use nn.Conv2d(3, d, kernel_size=P, stride=P)." },
  { id: "data", type: "single", diff: 2,
    stem: "<p>Why did the original ViT underperform comparable ResNets when trained on ImageNet-1k alone, but outperform them with JFT-300M pretraining?</p>",
    options: [
      ["ViT has too few parameters.", "It has comparable or more."],
      ["ViT lacks convolution's built-in locality and translation equivariance, so it must learn these regularities from data; with little data it overfits, with very large data its flexibility pays off", "Correct."],
      ["ViT cannot use data augmentation.", "It can (DeiT showed how much this matters)."],
      ["ImageNet images are too small.", "No."]
    ], correct: [1],
    explain: "DeiT (lesson 10.4) later closed much of the ImageNet-only gap with strong augmentation, regularization and distillation." },
  { id: "flops", type: "numeric", diff: 2,
    stem: "<p>Per encoder layer, ViT-B (d = 768) spends about 12Nd² multiply-adds on projections and MLP and 2N²d on attention. With N = 197, what fraction of the layer's compute is attention? (percent, one decimal)</p>",
    answer: 4.1, tol: 0.1, unit: "%",
    mistakes: { 50: "The two terms are far from equal at this N.", 4.3: "That divides by 12Nd² only; the total is 12Nd² + 2N²d." },
    explain: "2N / (12d + 2N) = 394 / (9,216 + 394) = 4.1%. ViT compute is dominated by the MLP and projections at 224 px." },
  { id: "interp", type: "single", diff: 2,
    stem: "<p>You fine-tune a ViT-B/16 pretrained at 224 px on 384 px images. What do you do with the learned position embeddings?</p>",
    options: [
      ["Discard them and train new ones from scratch", "Loses useful structure; worse results."],
      ["Reshape the 14 × 14 grid (excluding [CLS]) and resize it to 24 × 24 with 2D (bicubic or bilinear) interpolation; keep the [CLS] embedding", "Correct."],
      ["Reuse the first 196 embeddings and zero the rest", "Breaks the 2D layout."],
      ["Change the patch size to 26 to keep 196 tokens", "Changes the patch-embedding weights' shape."]
    ], correct: [1],
    explain: "This 2D interpolation is the only place where ViT is told the patches lie on a 2D grid." },
  { id: "cls", type: "single", diff: 2,
    stem: "<p>What is the role of the [CLS] token in ViT?</p>",
    options: [
      ["It marks the image boundary.", "No."],
      ["A learned token with no image content whose final representation, after attending to all patches, is used as the image representation for classification", "Correct."],
      ["It stores the class label during training.", "The label is not an input."],
      ["It is required for position embeddings.", "No."]
    ], correct: [1],
    explain: "Global average pooling of patch tokens works as well if the learning rate is tuned; many later models use GAP." },
  { id: "params", type: "numeric", diff: 2,
    stem: "<p>Each ViT encoder layer has about 12d² weights. How many million weights are in the 24 encoder layers of ViT-L (d = 1,024)?</p>",
    answer: 302, tol: 0.5, unit: "M",
    mistakes: { 12.6: "That is one layer; multiply by 24.", 25.2: "12d² per layer, not d² × 24." },
    explain: "24 × 12 × 1,024² ≈ 302 M; ViT-L/16 has about 304 M parameters in total." },
  { id: "attd", type: "single", diff: 2,
    stem: "<p>The ViT paper measured mean attention distance (pixels between a query and the patches it attends to) per head and layer. What did it find?</p>",
    options: [
      ["All heads are local in all layers.", "No."],
      ["Some heads attend globally already in the lowest layers while others stay local; attention distance increases with depth, a bit like a CNN's growing receptive field", "Correct."],
      ["Only the last layer attends globally.", "Global heads appear early."],
      ["Attention distance does not change with depth.", "It increases."]
    ], correct: [1],
    explain: "In hybrid models with a CNN stem, the early local heads are less needed." },
  { id: "patch", type: "single", diff: 2,
    stem: "<p>Halving the patch size from 16 to 8 at a fixed resolution has which effect on a ViT?</p>",
    options: [
      ["Halves the number of tokens", "It quadruples them."],
      ["Quadruples the number of tokens, roughly quadruples the linear compute and multiplies attention compute by about 16, usually improving accuracy, especially for dense tasks", "Correct."],
      ["Leaves compute unchanged", "No."],
      ["Reduces the number of parameters by 4", "Only the patch embedding shrinks (3P²d); the encoder is unchanged."]
    ], correct: [1],
    explain: "Token count is the main cost knob; DINO ViT-S/8 and ViT-B/8 are much more expensive than /16." },
  { id: "hybrid", type: "single", diff: 2,
    stem: "<p>What is the hybrid ViT in the original paper?</p>",
    options: [
      ["A ViT with convolutions in the MLP", "No."],
      ["A ViT whose input tokens are taken from a ResNet feature map (1 × 1 patches of a stage output) instead of raw image patches", "Correct."],
      ["A ResNet with one attention layer", "That is closer to BoTNet."],
      ["An ensemble of ViT and ResNet", "No."]
    ], correct: [1],
    explain: "Hybrids were better at small compute budgets; the gap closed for larger models." },
  { id: "reg", type: "multi", diff: 2,
    stem: "<p>Which ingredients does a ViT need to train well from scratch on ImageNet-1k? Select all that apply.</p>",
    options: [
      ["Strong augmentation (RandAugment, Mixup, CutMix)", "Correct."],
      ["Regularization such as stochastic depth and weight decay", "Correct."],
      ["AdamW with warm-up and cosine schedule", "Correct."],
      ["Batch normalization in every block", "ViTs use LayerNorm."],
      ["A very small learning rate with SGD and no warm-up", "Usually unstable or slow."]
    ], correct: [0, 1, 2],
    explain: "These are the DeiT recipe ingredients (lesson 10.4)." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This ViT fine-tuned at 384 px performs much worse than expected. What is the likely bug?</p><pre>pos = ckpt['pos_embed']                 # 1 × 197 × 768 (224 px)\nnew_n = (384 // 16) ** 2 + 1            # 577\npos = F.interpolate(pos.transpose(1, 2), size=new_n,\n                    mode='linear').transpose(1, 2)\nmodel.pos_embed.data.copy_(pos)</pre>",
    options: [
      ["The class token is missing.", "It is included, which is part of the problem."],
      ["The embeddings are interpolated as a 1D sequence (including the [CLS] entry), which scrambles the 2D grid; split off [CLS], reshape to 14 × 14, interpolate in 2D to 24 × 24, flatten and concatenate", "Correct."],
      ["Bicubic should be used instead of linear.", "Minor; the 1D layout is the real bug."],
      ["Position embeddings should be frozen.", "Unrelated."]
    ], correct: [1],
    explain: "1D interpolation mixes the end of one row with the start of the next and misaligns rows." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Transformer (Attention Is All You Need)", "iGPT (pixel transformer)", "ViT", "DeiT", "Swin Transformer"],
    start: [2, 4, 0, 3, 1],
    explain: "2017 → mid 2020 → Oct. 2020 → Dec. 2020 → Mar. 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "arch", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Walk through the Vision Transformer from pixels to class scores, with tensor shapes for ViT-B/16 at 224 px, and explain where it differs from a CNN in inductive bias.",
    model: `<ul>
<li><b>Patchify:</b> 3 × 224 × 224 → 196 patches of 16 × 16 × 3 = 768 values; linear map to d = 768 (conv 16/16) → 196 × 768.</li>
<li><b>Tokens:</b> prepend [CLS] → 197 × 768; add learned position embeddings (197 × 768).</li>
<li><b>Encoder:</b> 12 pre-norm blocks: MHSA (12 heads × 64) and MLP 768 → 3,072 → 768 with GELU, residuals; output 197 × 768.</li>
<li><b>Head:</b> LayerNorm of [CLS] → linear 768 → 1,000 (an MLP head during pretraining).</li>
<li><b>Inductive bias:</b> only patch locality and the 2D resizing of position embeddings encode image structure; no translation equivariance or locality beyond the patch; global mixing from layer one; needs more data or regularization, scales well.</li>
</ul>`,
    must: ["Correct shapes", "Class token and position embeddings", "Inductive-bias contrast"],
    nice: ["Parameter and FLOP counts", "Pretraining/fine-tuning resolution"],
    senior: ["Data scale dependence", "Patch size as compute knob"],
    flags: ["Says ViT uses convolution layers throughout", "Wrong token count"],
    follow: ["What changes at 384 px?", "Why pre-norm?", "When would you choose a hybrid?"] },
  { id: "cost", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the parameter count and multiply-adds of ViT-B/16 at 224 px, then explain how cost changes with resolution and patch size.",
    model: `<ul>
<li><b>Params:</b> patch embed 3·16²·768 + 768 ≈ 0.59 M; [CLS] + positions ≈ 0.15 M; 12 layers × (12d² + 13d) ≈ 85.05 M; head 0.77 M → ≈ 86.6 M.</li>
<li><b>MACs:</b> patch embed 196 × 768 × 768 ≈ 0.12 G; per layer 12Nd² + 2N²d = 1.394 G + 0.060 G ≈ 1.454 G; × 12 ≈ 17.4 G; total ≈ 17.6 G.</li>
<li><b>Resolution r, patch P:</b> N ≈ (r/P)²; linear terms ∝ N, attention ∝ N²; doubling resolution → 4× tokens → ~4× linear, 16× attention. At 384 px: N = 577 → ≈ 55 G MACs; attention share grows from 4% to ~11%.</li>
<li><b>Patch size:</b> P/2 → 4× tokens; similar effect; parameters barely change (only the embedding).</li>
</ul>`,
    must: ["Parameter breakdown", "MAC formula and number", "Scaling with N"],
    nice: ["384 px example", "Attention share"],
    senior: ["Memory of attention matrices for training", "Token reduction options"],
    flags: ["Treats attention as dominant at 224 px", "Forgets the MLP ratio"],
    follow: ["What is the activation memory for training?", "How do token-merging methods help?", "How does ViT-H/14 compare?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A ViT-S trained from scratch on a 100k-image industrial dataset reaches 70% accuracy, while a ResNet-50 reaches 85%. What would you try?",
    model: `<ul>
<li><b>Diagnose:</b> data scale is small for a ViT; check training curves for overfitting; check the recipe (AdamW, warm-up, weight decay, LR).</li>
<li><b>Pretraining:</b> start from ImageNet-21k or self-supervised (DINO/MAE/DINOv2) weights; this is the biggest lever.</li>
<li><b>Recipe:</b> DeiT-style augmentation (RandAugment, Mixup/CutMix, random erasing), stochastic depth, label smoothing, longer training; layer-wise LR decay for fine-tuning.</li>
<li><b>Architecture:</b> smaller patches if objects are small; hybrid or convolutional stem; hierarchical transformer (Swin) or ConvNeXt if dense structure matters.</li>
<li><b>Distillation:</b> distill from the ResNet teacher (DeiT distillation token).</li>
<li><b>Decision:</b> if constraints allow, the ResNet or ConvNeXt may simply be the right choice for this data size.</li>
</ul>`,
    must: ["Data-scale diagnosis", "Pretrained weights", "Training recipe"],
    nice: ["Distillation from CNN", "Architecture alternatives"],
    senior: ["Pragmatic model choice", "Fine-tuning practices (LLRD)"],
    flags: ["Only trains longer", "Blames the transformer without trying pretraining"],
    follow: ["Which self-supervised weights would you choose?", "What is layer-wise LR decay?", "When does ViT win on small data?"] },
  { id: "sys", code: "S", label: "System design", diff: 2,
    prompt: "Your team wants to switch the backbone of a document-image classifier (scanned pages, 1,600 × 1,200, small text matters) from a CNN to a ViT. How would you plan this?",
    model: `<ul>
<li><b>Tokens:</b> at P = 16 a 1,600 × 1,200 page has 100 × 75 = 7,500 tokens: global attention is expensive; options: downsample (risks losing text), larger patches, windowed/hierarchical transformers, or a CNN stem with attention at low resolution.</li>
<li><b>Pretraining:</b> document-specific pretrained models (e.g. DiT/LayoutLMv3-style) or self-supervised pretraining on unlabeled pages.</li>
<li><b>Resolution strategy:</b> pretrain at lower resolution, fine-tune at higher with 2D position-embedding interpolation; or crop regions of interest.</li>
<li><b>Compute:</b> FlashAttention, mixed precision, activation checkpointing; measure latency per page.</li>
<li><b>Evaluation:</b> per-class accuracy, robustness to scan quality, comparison against the CNN at equal latency.</li>
</ul>`,
    must: ["Token-count arithmetic", "Resolution strategy", "Pretraining choice"],
    nice: ["Hierarchical alternatives", "Equal-latency comparison"],
    senior: ["Migration and A/B plan", "Cost of retraining"],
    flags: ["Resizes to 224", "Ignores memory"],
    follow: ["What does Swin change here?", "How do you handle variable aspect ratios?", "Would OCR features help?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l03",
  setup() {
    Vc.init(); Pi.init();
    Course.onTheme(() => { Vc.render(); Pi.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
