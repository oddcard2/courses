/* Lesson 6.3 · Sharing computation: SPPnet and Fast R-CNN */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");

/* ================= RoI pooling vs RoIAlign ================= */
const Ra = (function () {
  const FW = 16, FH = 12, S = 16, CELL = 22, OX = 14, OY = 18;
  const F = []; let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < FH; j++) { F.push([]); for (let i = 0; i < FW; i++) { const v = Math.sin(i * 0.7) + Math.cos(j * 0.9) + 0.6 * Math.sin((i + j) * 0.45) + 0.4 * Math.cos(i * 1.7 - j * 1.1); F[j].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) F[j][i] = (F[j][i] - lo) / (hi - lo);
  const at = (j, i) => F[Math.max(0, Math.min(FH - 1, j))][Math.max(0, Math.min(FW - 1, i))];
  function bilinear(v, u) {    /* v,u in cell-center coordinates (aligned) */
    if (v < -1 || v > FH || u < -1 || u > FW) return 0;
    v = Math.max(0, Math.min(FH - 1, v)); u = Math.max(0, Math.min(FW - 1, u));
    const v0 = Math.floor(v), u0 = Math.floor(u), dv = v - v0, du = u - u0;
    return (1 - dv) * (1 - du) * at(v0, u0) + (1 - dv) * du * at(v0, u0 + 1) + dv * (1 - du) * at(v0 + 1, u0) + dv * du * at(v0 + 1, u0 + 1);
  }
  let n = 2, meth = 0;
  const heat = v => `hsl(${220 - 190 * v} 70% ${62 - 18 * v}%)`;
  function render() {
    let x1 = +$("#raX").value, y1 = +$("#raY").value, w = +$("#raW").value, h = +$("#raH").value;
    const x2 = Math.min(256, x1 + w), y2 = Math.min(192, y1 + h);
    $("#raXOut").textContent = x1; $("#raYOut").textContent = y1; $("#raWOut").textContent = x2 - x1; $("#raHOut").textContent = y2 - y1;
    const svg = $("#svgRa"); svg.innerHTML = "";
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) svgEl("rect", { x: OX + i * CELL, y: OY + j * CELL, width: CELL, height: CELL, fill: heat(F[j][i]), "fill-opacity": 0.55, stroke: css("--surface"), "stroke-width": 0.6 }, svg);
    const P = v => v / S * CELL;   /* image px -> drawing offset */
    /* RoI pooling (Caffe-style, inclusive end) */
    const sw = Math.round(x1 / S), sh = Math.round(y1 / S), ew = Math.round(x2 / S), eh = Math.round(y2 / S);
    const rw = Math.max(ew - sw + 1, 1), rh = Math.max(eh - sh + 1, 1), bw = rw / n, bh = rh / n;
    const poolOut = [], alignOut = [];
    for (let ph = 0; ph < n; ph++) {
      poolOut.push([]); alignOut.push([]);
      for (let pw = 0; pw < n; pw++) {
        const hs = Math.min(FH, Math.max(0, Math.floor(ph * bh) + sh)), he = Math.min(FH, Math.max(0, Math.ceil((ph + 1) * bh) + sh));
        const ws = Math.min(FW, Math.max(0, Math.floor(pw * bw) + sw)), we = Math.min(FW, Math.max(0, Math.ceil((pw + 1) * bw) + sw));
        let mv = 0, mi = -1, mj = -1;
        for (let j = hs; j < he; j++) for (let i = ws; i < we; i++) if (F[j][i] > mv || mi < 0) { mv = F[j][i]; mi = i; mj = j; }
        poolOut[ph].push({ v: mi < 0 ? 0 : mv, hs, he, ws, we, mi, mj });
        /* RoIAlign: aligned, 2x2 samples */
        const ax = x1 / S, ay = y1 / S, aw = Math.max((x2 - x1) / S, 1), ah = Math.max((y2 - y1) / S, 1), cbw = aw / n, cbh = ah / n, pts = [];
        let sum = 0;
        for (let iy = 0; iy < 2; iy++) for (let ix = 0; ix < 2; ix++) {
          const yy = ay + ph * cbh + (iy + 0.5) * cbh / 2, xx = ax + pw * cbw + (ix + 0.5) * cbw / 2;
          sum += bilinear(yy - 0.5, xx - 0.5); pts.push([xx, yy]);
        }
        alignOut[ph].push({ v: sum / 4, pts, bx: ax + pw * cbw, by: ay + ph * cbh, cbw, cbh });
      }
    }
    if (meth === 0) {
      svgEl("rect", { x: OX + sw * CELL, y: OY + sh * CELL, width: Math.min(FW - sw, rw) * CELL, height: Math.min(FH - sh, rh) * CELL, fill: "none", stroke: css("--accent"), "stroke-width": 2.5 }, svg);
      poolOut.forEach(row => row.forEach(b => {
        svgEl("rect", { x: OX + b.ws * CELL + 1.5, y: OY + b.hs * CELL + 1.5, width: Math.max(0, (b.we - b.ws) * CELL - 3), height: Math.max(0, (b.he - b.hs) * CELL - 3), fill: "none", stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
        if (b.mi >= 0) svgEl("rect", { x: OX + b.mi * CELL + 4, y: OY + b.mj * CELL + 4, width: CELL - 8, height: CELL - 8, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
      }));
    } else {
      alignOut.forEach(row => row.forEach(b => {
        svgEl("rect", { x: OX + b.bx * CELL, y: OY + b.by * CELL, width: b.cbw * CELL, height: b.cbh * CELL, fill: "none", stroke: css("--accent"), "stroke-width": 1.2 }, svg);
        b.pts.forEach(([xx, yy]) => svgEl("circle", { cx: OX + xx * CELL, cy: OY + yy * CELL, r: 2.6, fill: css("--ink") }, svg));
      }));
    }
    svgEl("rect", { x: OX + P(x1), y: OY + P(y1), width: P(x2 - x1), height: P(y2 - y1), fill: "none", stroke: css("--hot"), "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: OX, y: 12 }, "16 × 12 feature map (stride 16)");
    /* outputs */
    const X0 = 400, Y0 = 18, side = Math.min(120, 120);
    [["RoI pooling", poolOut], ["RoIAlign", alignOut]].forEach(([lab, out], k) => {
      const x = X0 + k * 140, c = side / n;
      txt(svg, { x, y: 12, class: "ks-t" }, lab);
      out.forEach((row, a) => row.forEach((b, bb) => {
        svgEl("rect", { x: x + bb * c, y: Y0 + a * c, width: c, height: c, fill: heat(b.v), stroke: css("--surface") }, svg);
        if (n <= 3) txt(svg, { x: x + bb * c + c / 2, y: Y0 + a * c + c / 2 + 4, "text-anchor": "middle", class: "ks-t" }, b.v.toFixed(2));
      }));
    });
    let diff = 0; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) diff += Math.abs(poolOut[a][b].v - alignOut[a][b].v) / (n * n);
    const qx1 = sw * S, qy1 = sh * S, qx2 = (ew + 1) * S, qy2 = (eh + 1) * S;
    const shift = Math.max(Math.abs(qx1 - x1), Math.abs(qy1 - y1), Math.abs(qx2 - x2), Math.abs(qy2 - y2));
    txt(svg, { x: X0, y: 170 }, `quantized RoI in pixels: (${qx1}, ${qy1}, ${qx2}, ${qy2})`);
    txt(svg, { x: X0, y: 188 }, `exact RoI in pixels:     (${x1}, ${y1}, ${x2}, ${y2})`);
    txt(svg, { x: X0, y: 214 }, `largest corner shift: ${shift} px`);
    txt(svg, { x: X0, y: 232 }, `= ${(shift / Math.min(x2 - x1, y2 - y1) * 100).toFixed(0)}% of the RoI's shorter side`);
    $("#raRes").innerHTML = resCells([
      ["Quantized corner shift", shift + " px", "RoI pooling rounds to whole cells (and uses an inclusive end cell)"],
      ["Mean |difference| of outputs", diff.toFixed(3), `${n} × ${n} grid, values in [0, 1]`],
      ["Feature length after pooling", `${n * n} × C`, n === 7 ? "7 × 7 × 512 = 25,088 for VGG-16, fc6's input" : "per channel"]
    ]);
  }
  function init() {
    segInit("raG", n, v => { n = v; render(); });
    segInit("raM", meth, v => { meth = v; render(); });
    ["raX", "raY", "raW", "raH"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= smooth L1 ================= */
const Sl = (function () {
  const sl1 = (x, b) => Math.abs(x) < b ? 0.5 * x * x / b : Math.abs(x) - 0.5 * b;
  const gsl1 = (x, b) => Math.abs(x) < b ? x / b : Math.sign(x);
  function plot(svg, fns, yr, title, xe) {
    svg.innerHTML = "";
    const x0 = 40, x1 = 320, y0 = 14, y1 = 220, X = x => x0 + (x + 3) / 6 * (x1 - x0), Y = y => y1 - (y - yr[0]) / (yr[1] - yr[0]) * (y1 - y0);
    for (let v = Math.ceil(yr[0]); v <= yr[1]; v++) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === 0 ? 1 : 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, String(v)); }
    [-3, -2, -1, 0, 1, 2, 3].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, String(v)));
    svgEl("line", { x1: X(0), y1: y0, x2: X(0), y2: y1, stroke: css("--line") }, svg);
    fns.forEach(([f, c, w]) => { let d = ""; for (let x = -3; x <= 3.0001; x += 0.02) { const y = Math.max(yr[0] - 1, Math.min(yr[1] + 1, f(x))); d += (x === -3 ? "M" : "L") + X(x).toFixed(1) + " " + Y(y).toFixed(1); } svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": w }, svg); });
    svgEl("line", { x1: X(xe), y1: y0, x2: X(xe), y2: y1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: x0, y: 252 }, title);
    svgEl("rect", { x: x0 - 30, y: 0, width: 1, height: 1, fill: "none" }, svg);
  }
  function render() {
    const b = +$("#slB").value, xe = +$("#slE").value;
    $("#slBOut").textContent = b.toFixed(2); $("#slEOut").textContent = xe.toFixed(2);
    plot($("#svgSlA"), [[x => 0.5 * x * x, "--muted", 1.5], [x => Math.abs(x), "--accent", 1.5], [x => sl1(x, b), "--hot", 2.5]], [0, 4], "L2 gray · L1 blue · smooth L1 orange", xe);
    plot($("#svgSlB"), [[x => x, "--muted", 1.5], [x => Math.sign(x), "--accent", 1.5], [x => gsl1(x, b), "--hot", 2.5]], [-3, 3], "gradient with respect to the error", xe);
    $("#slRes").innerHTML = resCells([
      ["Smooth L1 at x", sl1(xe, b).toFixed(3), `gradient ${gsl1(xe, b).toFixed(3)}`],
      ["L2 (0.5x²) at x", (0.5 * xe * xe).toFixed(3), `gradient ${xe.toFixed(3)}`],
      ["L1 at x", Math.abs(xe).toFixed(3), `gradient ${Math.sign(xe)}`]
    ]);
  }
  function init() { ["slB", "slE"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Key idea", "Run the convolutions once per image; extract a fixed-size feature per proposal from the shared map."],
  ["SPP layer", "Max-pool a region into n × n bins for n ∈ {1, 2, 3, 6}: 50 bins × C channels, any region size."],
  ["SPPnet results", "24–102× faster than R-CNN at test; VOC 2007 59.2% vs 58.5%. Could not fine-tune conv layers below SPP."],
  ["RoI pooling", "Single-level SPP, H × W bins (7 × 7 for VGG-16 → 25,088-d = fc6 input). Rounds coordinates to cells."],
  ["RoIAlign", "No rounding; bilinear samples (e.g. 2 × 2 per bin), averaged. Essential for masks and small objects."],
  ["Hierarchical sampling", "Mini-batch = 2 images × 64 RoIs: convolutions computed twice per batch, not 128 times."],
  ["RoI labels", "Foreground IoU ≥ 0.5 (~25% of RoIs); background IoU in [0.1, 0.5)."],
  ["Multi-task loss", "−log p_u + λ[u ≥ 1]·Σ smooth L1(t^u − v); λ = 1 with normalized targets."],
  ["Smooth L1", "0.5z² if |z| < 1, else |z| − 0.5. Gradient bounded at ±1: robust to outlier RoIs."],
  ["Fast R-CNN results", "VGG-16: train 9× faster than R-CNN, test 146× (213× with SVD); VOC 2007 66.9%."],
  ["Fine-tune depth", "Only FC layers: 61.4%; from conv3_1: 66.9%. Shared features must be trained end to end."],
  ["Truncated SVD", "fc6 25088×4096 with t = 1024: 102.8 M → 29.9 M params; 320 → 223 ms, −0.3 mAP."]
];

/* ================= questions ================= */
const QS = [
  { id: "spp", type: "single", diff: 1,
    stem: "<p>What problem does spatial pyramid pooling solve?</p>",
    options: [
      ["It makes convolutions faster.", "It is a pooling layer after the convolutions."],
      ["It turns a feature-map region of any size into a fixed-length vector, so fully connected layers can follow without warping the input.", "Correct."],
      ["It generates region proposals.", "Proposals still came from selective search."],
      ["It replaces the classifier.", "The classifier follows it."]
    ], correct: [1],
    explain: "Fixed-length output is what lets one convolutional pass serve every proposal." },
  { id: "bins", type: "numeric", diff: 1,
    stem: "<p>An SPP layer uses pyramid levels of 1×1, 2×2, 3×3 and 6×6 bins on a 256-channel feature map. How long is the output vector?</p>",
    answer: 12800, tol: 0.5, unit: "",
    mistakes: { 3072: "That is 256 × (1 + 2 + 3 + 6). Each level has n² bins.", 50: "That is the number of bins per channel; multiply by 256 channels." },
    explain: "1 + 4 + 9 + 36 = 50 bins × 256 channels = 12,800." },
  { id: "spplim", type: "single", diff: 2,
    stem: "<p>Why could SPPnet not fine-tune the convolutional layers below its pyramid pooling layer?</p>",
    options: [
      ["Pyramid pooling is not differentiable.", "Max pooling is differentiable (subgradient)."],
      ["Training regions came from many different images, and each region's receptive field covers almost the whole image, so backpropagation through the convolutions needed a full pass per region: too expensive.", "Correct."],
      ["The convolutional layers were frozen by design to keep ImageNet features.", "It was a cost problem, not a choice."],
      ["The SVMs required fixed features.", "The SVM stage was separate but not the reason."]
    ], correct: [1],
    explain: "Fast R-CNN's hierarchical sampling (2 images × 64 RoIs) made it cheap." },
  { id: "shift", type: "numeric", diff: 2,
    stem: "<p>A RoI's left edge is at x = 37 pixels and the feature stride is 16. RoI pooling rounds the edge to the nearest feature cell. How many pixels does the edge move?</p>",
    answer: 5, tol: 0.5, unit: "px",
    mistakes: { 2.3125: "That is 37/16 in cell units; the rounded cell is 2, i.e. pixel 32.", 11: "That would be ceil to cell 3 (pixel 48); rounding gives cell 2." },
    explain: "37/16 = 2.31 → round to 2 → pixel 32: a 5-pixel shift. The maximum is 8 pixels at stride 16." },
  { id: "align", type: "single", diff: 2,
    stem: "<p>What does RoIAlign change compared with RoI pooling?</p>",
    options: [
      ["It uses average instead of max pooling, nothing else.", "The main change is removing rounding."],
      ["It keeps the RoI and bin boundaries at exact (fractional) coordinates and computes features at sample points by bilinear interpolation, instead of rounding to whole cells.", "Correct."],
      ["It aligns RoIs to anchor boxes.", "No."],
      ["It pools at multiple pyramid levels.", "That would be SPP or FPN level assignment."]
    ], correct: [1],
    explain: "Introduced in Mask R-CNN; it matters most for masks, small objects and high-IoU metrics." },
  { id: "sl1", type: "numeric", diff: 1,
    stem: "<p>What is the smooth L1 loss (β = 1) for an error of x = 2.0?</p>",
    answer: 1.5, tol: 0.005, unit: "",
    mistakes: { 2: "That is L1. Smooth L1 subtracts 0.5 outside [−1, 1].", 4: "That is x², and L2 = 0.5x² would be 2." },
    explain: "|x| ≥ 1, so smooth L1 = |x| − 0.5 = 1.5. For x = 0.5 it would be 0.5 × 0.25 = 0.125." },
  { id: "sl1why", type: "single", diff: 1,
    stem: "<p>Why did Fast R-CNN use smooth L1 rather than L2 for box regression?</p>",
    options: [
      ["It is cheaper to compute.", "Both are cheap."],
      ["Its gradient is bounded for large errors, so RoIs far from their targets do not produce huge gradients that destabilize training; near zero it is smooth like L2.", "Correct."],
      ["L2 cannot be used with softmax.", "Unrelated."],
      ["Smooth L1 directly optimizes IoU.", "IoU-based losses do that (lesson 6.9)."]
    ], correct: [1],
    explain: "With L2, the paper notes, learning rates would need careful tuning to avoid exploding gradients." },
  { id: "bg", type: "single", diff: 2,
    stem: "<p>In Fast R-CNN's multi-task loss, why is the box-regression term multiplied by [u ≥ 1]?</p>",
    options: [
      ["To ignore small boxes.", "Box size is irrelevant to the indicator."],
      ["Background RoIs (u = 0) have no ground-truth box to regress to, so only foreground RoIs contribute regression loss.", "Correct."],
      ["To balance classes.", "Not its purpose."],
      ["Because regression is class-agnostic.", "It is class-specific: the loss uses the offsets of the true class."]
    ], correct: [1],
    explain: "Classification loss applies to all RoIs; regression only to foreground ones." },
  { id: "speed", type: "multi", diff: 2,
    stem: "<p>Which reported Fast R-CNN (VGG-16) results are correct? Select all that apply.</p>",
    options: [
      ["About 9× faster training than R-CNN", "Correct: 84 h → 9.5 h."],
      ["146× faster at test than R-CNN without truncated SVD, 213× with it", "Correct."],
      ["66.9% mAP on VOC 2007", "Correct."],
      ["Test time including selective search under 50 ms", "The network took about 0.3 s, and selective search about 2 s more."]
    ], correct: [0, 1, 2],
    explain: "Proposal time became the bottleneck, which Faster R-CNN removed." },
  { id: "ftdepth", type: "single", diff: 2,
    stem: "<p>Fast R-CNN compared fine-tuning only the fully connected layers with fine-tuning from conv3_1 upward (VGG-16, VOC 2007). What happened?</p>",
    options: [
      ["No difference.", "There was a large difference."],
      ["mAP rose from 61.4% to 66.9%: the shared convolutional features themselves must adapt to detection.", "Correct."],
      ["Fine-tuning convolutions caused overfitting and lower mAP.", "The opposite."],
      ["Only conv1 needed fine-tuning.", "Starting from conv2_1 gave 67.2% at 1.3× slower training; conv1 is generic."]
    ], correct: [1],
    explain: "This is exactly what SPPnet's training could not do." },
  { id: "svd", type: "numeric", diff: 2,
    stem: "<p>Fast R-CNN compresses fc6 (25,088 × 4,096 weights) with truncated SVD keeping t = 1,024 singular values. How many million weights remain? One decimal.</p>",
    answer: 29.9, tol: 0.1, unit: "M",
    mistakes: { 102.8: "That is the original size.", 25.7: "That counts only 25,088 × 1,024; add 1,024 × 4,096." },
    explain: "t(u + v) = 1,024 × (25,088 + 4,096) = 29.9 M, about 3.4× fewer." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>Boxes are given in image pixels and the feature map has stride 16. The pooled features look like they come from the wrong places. Why?</p><pre>feats = backbone(images)          # [N, 256, H/16, W/16]\nrois = torchvision.ops.roi_align(\n    feats, boxes, output_size=7, sampling_ratio=2)</pre>",
    options: [
      ["output_size must be 14.", "7 is standard for box heads."],
      ["spatial_scale is missing: it defaults to 1.0, so pixel coordinates are interpreted as feature-map cells (16× too large). Pass spatial_scale=1/16 (and aligned=True for exact pixel alignment).", "Correct."],
      ["sampling_ratio must be 0.", "Any positive value or 0 (adaptive) works."],
      ["roi_align requires boxes in (x, y, w, h).", "It expects (x₁, y₁, x₂, y₂), with batch indices or a list per image."]
    ], correct: [1],
    explain: "A classic silent bug: no error is raised, but most RoIs fall off the map or sample the wrong area." },
  { id: "softsvm", type: "single", diff: 2,
    stem: "<p>With end-to-end training, did Fast R-CNN still need R-CNN's per-class SVMs?</p>",
    options: [
      ["Yes, SVMs remained clearly better.", "Not with joint training."],
      ["No: the softmax classifier matched or slightly beat SVMs trained on the same features (66.9% vs 66.8% with VGG-16), so the SVM stage was dropped.", "Correct."],
      ["Yes, because softmax cannot output background.", "It has a background class."],
      ["No, because Fast R-CNN has no classifier.", "It does."]
    ], correct: [1],
    explain: "Removing the SVM and separate regressor stages made training a single stage." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["R-CNN", "SPPnet", "Fast R-CNN", "Faster R-CNN", "Mask R-CNN (RoIAlign)"],
    start: [2, 4, 0, 3, 1],
    explain: "November 2013 → June 2014 → April 2015 → June 2015 → March 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "evol", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare R-CNN, SPPnet and Fast R-CNN: what each computes per image and per region, how each is trained, and what limits each.",
    model: `<ul>
<li><b>R-CNN:</b> per region: warp crop → full CNN → fc7 features; per class: SVM + box regressor. Training: three stages (fine-tune CNN, SVMs with hard negatives, ridge regressors), features cached on disk. Limits: ~13 s/image (2,000 CNN passes), complex training.</li>
<li><b>SPPnet:</b> per image: conv layers once; per region: spatial pyramid pooling {1,2,3,6} on the shared map → FC layers; SVMs and regressors as in R-CNN. 24–102× faster at test, similar mAP. Limits: still multi-stage; fine-tuning only FC layers (backprop through SPP with RoIs from many images is expensive); still slow proposals.</li>
<li><b>Fast R-CNN:</b> per image: conv once; per region: RoI pooling 7×7 → FC → softmax (K+1) + class-specific box regressor. Single-stage training with multi-task loss (CE + smooth L1), hierarchical sampling (2 images × 64 RoIs) so convs are fine-tuned end to end. VOC07 66.9%, 9× faster training, 146–213× faster test than R-CNN. Limits: selective search (~2 s) dominates; RoI pooling quantization.</li>
</ul>`,
    must: ["Per-image vs per-region computation for each", "Training stages for each", "Remaining bottleneck for each"],
    nice: ["Reported speed/accuracy numbers", "Why SPPnet couldn't fine-tune convs"],
    senior: ["Hierarchical sampling trade-off", "RoI quantization as a remaining issue"],
    flags: ["Says Fast R-CNN learns proposals", "Confuses SPP with FPN"],
    follow: ["Why 7×7 for VGG-16?", "What changes if you use RoIAlign?", "How would you make selective search unnecessary?"] },
  { id: "roialign", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain why RoI pooling's quantization hurts, how RoIAlign fixes it, and where the difference matters most.",
    model: `<p><b>Quantization in RoI pooling:</b> (1) the RoI's real coordinates are divided by the stride and rounded to integer cells; (2) bins are formed by floor/ceil of fractional bin sizes. With stride 16, each corner can move up to 8 px, bins can overlap or skip cells, and features are taken from slightly wrong locations. Small translations of the RoI change features in jumps rather than smoothly.</p>
<p><b>RoIAlign:</b> no rounding anywhere: the RoI is mapped to continuous feature coordinates, divided into exact bins, each sampled at regular points (e.g. 2×2) using bilinear interpolation of the four neighboring cells, then averaged (or max). Gradients flow smoothly to the neighbors. The "aligned" variant also fixes the half-pixel offset between pixel and cell-center coordinates.</p>
<p><b>Where it matters:</b> masks (pixel-accurate outputs; large gains in Mask R-CNN), small objects (a few cells; an 8 px shift is a large fraction), and high-IoU metrics (AP75+). For large objects and AP50 the difference is small.</p>`,
    must: ["Two quantization steps and their effect", "Bilinear sampling without rounding", "Where it matters (masks, small objects, high IoU)"],
    nice: ["Gradient smoothness", "Aligned half-pixel offset"],
    senior: ["Connection to deformable sampling (Deformable DETR)", "Stride/resolution interplay"],
    flags: ["Says RoIAlign changes the number of bins", "Thinks the difference is max vs average only"],
    follow: ["How many sample points per bin would you choose and why?", "What is the half-pixel issue?", "How does feature stride affect this?"] },
  { id: "loss", code: "M", label: "Derivation", diff: 2,
    prompt: "Write Fast R-CNN's multi-task loss, derive the gradient of smooth L1, and explain how you would balance the two terms.",
    model: `<p>\\[ L = -\\log p_u + \\lambda [u \\ge 1] \\sum_{i \\in \\{x,y,w,h\\}} \\text{smooth}_{L1}(t^u_i - v_i), \\]</p>
<p>\\(\\text{smooth}_{L1}(z) = 0.5 z^2\\) for \\(|z| \\lt 1\\), \\(|z| - 0.5\\) otherwise. Gradient: \\(\\partial/\\partial z = z\\) for \\(|z| \\lt 1\\), \\(\\text{sign}(z)\\) otherwise: continuous, bounded by 1. (With a β parameter: \\(0.5z^2/\\beta\\) inside \\(|z| \\lt \\beta\\), gradient \\(z/\\beta\\).)</p>
<p><b>Why:</b> L2's gradient grows linearly with error, so badly placed RoIs dominate and can explode; L1's gradient is discontinuous at 0 and doesn't shrink near the optimum; smooth L1 combines both.</p>
<p><b>Balancing:</b> normalize regression targets to zero mean and unit variance (or divide by fixed stds like 0.1/0.2) so typical magnitudes are comparable to CE; set λ = 1; regression applies only to foreground RoIs (about 25% of the batch). Monitor per-term losses and gradient norms; if localization lags (low AP75), increase λ or switch to an IoU-based loss.</p>`,
    must: ["Loss with indicator and true-class offsets", "Smooth L1 gradient", "Target normalization and λ"],
    nice: ["β variant", "Comparison with L1/L2 gradients"],
    senior: ["Monitoring per-term gradients", "When to move to IoU losses"],
    flags: ["Applies regression to background", "Regresses all classes' offsets"],
    follow: ["Why class-specific regression?", "How does foreground fraction affect the balance?", "What does an IoU loss change?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You re-implemented a Fast R-CNN-style head on top of your own backbone. Classification accuracy of RoIs is fine, but box regression barely improves IoU over the proposals. What do you check?",
    model: `<ul>
<li><b>Target encoding/decoding consistency:</b> same parametrization and normalization (means/stds) in training and inference; correct (x,y,w,h) vs (x1,y1,x2,y2); log for sizes; class-specific offsets indexed by the true class.</li>
<li><b>Loss masking:</b> regression applied only to foreground RoIs, but actually applied (indicator not inverted, enough foreground samples per batch ~25%).</li>
<li><b>Loss scale:</b> regression term tiny relative to CE (targets not normalized, λ too small, β too large) → gradients negligible.</li>
<li><b>Feature alignment:</b> wrong spatial_scale or misaligned RoIAlign means features do not correspond to the box being regressed.</li>
<li><b>Training samples:</b> RoIs used for regression too far from GT (IoU threshold too low), or ground-truth boxes not added to proposals.</li>
<li><b>Inference:</b> using class-agnostic or wrong class's offsets; clamping deltas too aggressively; applying regression before/after NMS inconsistently.</li>
</ul>
<p><b>Diagnose:</b> overfit a tiny dataset; plot predicted vs target deltas; compute IoU before/after decoding on training RoIs.</p>`,
    must: ["Encode/decode consistency", "Foreground masking and loss scale", "Feature alignment (spatial scale)"],
    nice: ["Overfit-small-set test", "Class-specific offset indexing"],
    senior: ["Systematic diagnosis plan with plots", "Inference-time delta clamping"],
    flags: ["Suggests more epochs only", "Changes backbone first"],
    follow: ["What normalization stds are typical?", "How would you test decoding in isolation?", "Why add ground-truth boxes to proposals during training?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l03",
  setup() {
    Ra.init(); Sl.init();
    Course.onTheme(() => { Ra.render(); Sl.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
