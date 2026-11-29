/* Lesson 7.5 · Instance segmentation */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function hexRGB(h) { h = h.trim().replace("#", ""); if (h.length === 3) h = h.split("").map(c => c + c).join(""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}

/* ================= mask resolution ================= */
const Mr = (function () {
  const OX = 7, OY = 11;
  const SHAPES = [
    (u, v) => ((u - 0.5) ** 2 + (v - 0.13) ** 2 <= 0.0121) || (u >= 0.33 && u < 0.67 && v >= 0.24 && v < 0.6) || (v >= 0.26 && v < 0.55 && ((u >= 0.18 && u < 0.33) || (u >= 0.67 && u < 0.82))) || (v >= 0.6 && ((u >= 0.36 && u < 0.48) || (u >= 0.52 && u < 0.64))),
    (u, v) => { const r2 = (u - 0.5) ** 2 + (v - 0.5) ** 2; return r2 <= 0.25 && r2 >= 0.1444; }
  ];
  let m = 28, align = 0, shape = 0;
  function render() {
    const S = +$("#mrS").value; $("#mrSOut").textContent = S;
    const f = SHAPES[shape], inObj = (x, y) => { const u = (x + 0.5 - OX) / S, v = (y + 0.5 - OY) / S; return u >= 0 && u < 1 && v >= 0 && v < 1 && f(u, v); };
    /* RoI used for features */
    let R = [OX, OY, OX + S, OY + S];
    if (align) { const s = align; R = R.map(v => Math.round(v / s) * s); if (R[2] <= R[0]) R[2] = R[0] + s; if (R[3] <= R[1]) R[3] = R[1] + s; }
    const bw = (R[2] - R[0]) / m, bh = (R[3] - R[1]) / m, F = new Float32Array(m * m), N = new Float32Array(m * m);
    for (let y = Math.floor(R[1]); y < Math.ceil(R[3]); y++) for (let x = Math.floor(R[0]); x < Math.ceil(R[2]); x++) {
      const j = Math.min(m - 1, Math.floor((x + 0.5 - R[0]) / bw)), i = Math.min(m - 1, Math.floor((y + 0.5 - R[1]) / bh));
      if (i < 0 || j < 0) continue;
      N[i * m + j]++; if (inObj(x, y)) F[i * m + j]++;
    }
    for (let k = 0; k < F.length; k++) F[k] = N[k] ? F[k] / N[k] : 0;
    /* paste into the true box */
    const P = new Uint8Array(S * S), G = new Uint8Array(S * S); let I = 0, U = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = Math.min(Math.max((x + 0.5) / S * m - 0.5, 0), m - 1), w = Math.min(Math.max((y + 0.5) / S * m - 0.5, 0), m - 1);
      const x0 = Math.floor(u), y0 = Math.floor(w), x1 = Math.min(x0 + 1, m - 1), y1 = Math.min(y0 + 1, m - 1), a = u - x0, b = w - y0;
      const v = (1 - a) * (1 - b) * F[y0 * m + x0] + a * (1 - b) * F[y0 * m + x1] + (1 - a) * b * F[y1 * m + x0] + a * b * F[y1 * m + x1];
      const p = v > 0.5 ? 1 : 0, g = inObj(x + OX, y + OY) ? 1 : 0; P[y * S + x] = p; G[y * S + x] = g;
      if (p && g) I++; if (p || g) U++;
    }
    const iou = I / U;
    const svg = $("#svgMr"); svg.innerHTML = "";
    const D = 250, sc = D / (S + 40), X0 = 10, Y0 = 20;
    svgEl("rect", { x: X0, y: Y0, width: D, height: D, fill: css("--sunk") }, svg);
    const ac = hexRGB(css("--accent")), gc = hexRGB(css("--ink"));
    const url = imgFrom(S, S, (x, y) => {
      const p = P[y * S + x], g = G[y * S + x];
      const edge = g && (x === 0 || y === 0 || x === S - 1 || y === S - 1 || !G[y * S + x - 1] || !G[y * S + x + 1] || !G[(y - 1) * S + x] || !G[(y + 1) * S + x]);
      if (edge) return [gc[0], gc[1], gc[2], 255];
      return p ? [ac[0], ac[1], ac[2], 150] : [0, 0, 0, 0];
    });
    svgEl("image", { x: X0 + OX * sc, y: Y0 + OY * sc, width: S * sc, height: S * sc, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: X0 + OX * sc, y: Y0 + OY * sc, width: S * sc, height: S * sc, fill: "none", stroke: css("--good"), "stroke-width": 1.4 }, svg);
    if (align) svgEl("rect", { x: X0 + R[0] * sc, y: Y0 + R[1] * sc, width: (R[2] - R[0]) * sc, height: (R[3] - R[1]) * sc, fill: "none", stroke: css("--hot"), "stroke-width": 1.6, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: X0, y: 14 }, "outline: object · fill: mask" + (align ? " · dashed: snapped RoI" : ""));
    /* head output */
    const HX = 300, HS = 160;
    txt(svg, { x: HX, y: 14 }, `mask head output (${m} × ${m})`);
    const hu = imgFrom(m, m, (x, y) => { const v = F[y * m + x]; return [ac[0], ac[1], ac[2], Math.round(40 + 215 * v)]; });
    svgEl("rect", { x: HX, y: Y0, width: HS, height: HS, fill: css("--surface"), stroke: css("--line") }, svg);
    svgEl("image", { x: HX, y: Y0, width: HS, height: HS, href: hu, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const bx = 490;
    txt(svg, { x: bx, y: 40, class: "ks-t" }, "Mask IoU");
    svgEl("rect", { x: bx, y: 50, width: 130, height: 18, fill: "none", stroke: css("--line") }, svg);
    svgEl("rect", { x: bx, y: 50, width: 130 * iou, height: 18, fill: css("--accent") }, svg);
    txt(svg, { x: bx, y: 88 }, iou.toFixed(3));
    txt(svg, { x: bx, y: 120 }, `bin: ${(S / m).toFixed(1)} px`);
    if (align) txt(svg, { x: bx, y: 140 }, `RoI shift: ${R[0] - OX}, ${R[1] - OY} px`);
    $("#mrRes").innerHTML = resCells([
      ["Mask IoU", iou.toFixed(3), `${shape ? "ring" : "person"}, ${S} px box`],
      ["Bin size", `${(S / m).toFixed(1)} px`, `${m} × ${m} head over the box`],
      ["RoI misalignment", align ? `${R[0] - OX}, ${R[1] - OY} px` : "0 px", align ? `RoIPool snaps to the stride-${align} grid` : "RoIAlign samples exact positions"],
      ["Error pixels", (U - I).toLocaleString("en-US"), "in the prediction or the object, not both"]
    ]);
  }
  function init() {
    segInit("mrM", m, v => { m = v; render(); }); segInit("mrA", align, v => { align = v; render(); }); segInit("mrH", shape, v => { shape = v; render(); });
    $("#mrS").addEventListener("input", render); render();
  }
  return { init, render };
})();

/* ================= YOLACT prototypes ================= */
const Yp = (function () {
  const W = 64, H = 40, NAMES = ["left–right ramp", "top–bottom ramp", "person-shaped", "constant"], SHORT = ["ramp x", "ramp y", "person-like", "constant"];
  const PEOPLE = [{ cx: 16, box: [9, 5, 24, 37] }, { cx: 44, box: [37, 5, 52, 37] }];
  const inPerson = (p, x, y) => ((x - p.cx) ** 2 + (y - 9) ** 2 <= 9) || (((x - p.cx) / 6) ** 2 + ((y - 24) / 12) ** 2 <= 1);
  const PRESET = [[-4, 0, 3, -2], [5, 0, 3, -2]];
  let inst = 0, coef = PRESET[0].slice(), protos = null, setI = () => {};
  function build() {
    protos = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, xc = x + 0.5, yc = y + 0.5;
      protos[0][i] = (xc - 32) / 32; protos[1][i] = (yc - 20) / 20;
      protos[2][i] = PEOPLE.some(p => ((xc - p.cx) ** 2 + (yc - 9) ** 2 <= 12.5) || (((xc - p.cx) / 6.8) ** 2 + ((yc - 24) / 13) ** 2 <= 1)) ? 1 : -1; protos[3][i] = 1;
    }
  }
  function render() {
    const crop = $("#ypC").checked, target = inst === 2 ? 0 : inst;
    coef.forEach((c, k) => { const el = $("#ypK" + k); if (el) { el.value = c; $("#ypK" + k + "Out").textContent = c.toFixed(1); } });
    const svg = $("#svgYp"); svg.innerHTML = "";
    const ac = hexRGB(css("--accent")), hc = hexRGB(css("--hot"));
    protos.forEach((P, k) => {
      const x0 = 10 + k * 168;
      txt(svg, { x: x0, y: 12 }, `P${k + 1} ${SHORT[k]} · c = ${coef[k].toFixed(1)}`).style.fontSize = "10px";
      const url = imgFrom(W, H, (x, y) => { const v = P[y * W + x]; return v >= 0 ? [ac[0], ac[1], ac[2], Math.round(255 * Math.min(1, v))] : [hc[0], hc[1], hc[2], Math.round(255 * Math.min(1, -v))]; });
      svgEl("rect", { x: x0, y: 18, width: 128, height: 80, fill: css("--surface"), stroke: css("--line") }, svg);
      svgEl("image", { x: x0, y: 18, width: 128, height: 80, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    });
    const M = new Uint8Array(W * H), L = new Float32Array(W * H), b = PEOPLE[target].box;
    let I = 0, U = 0, leak = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let z = 0; for (let k = 0; k < 4; k++) z += coef[k] * protos[k][i];
      L[i] = 1 / (1 + Math.exp(-z));
      const inside = x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
      const on = L[i] > 0.5 && (!crop || inside); M[i] = on ? 1 : 0;
      const g = inPerson(PEOPLE[target], x + 0.5, y + 0.5);
      if (on && g) I++; if (on || g) U++;
      if (on && inPerson(PEOPLE[1 - target], x + 0.5, y + 0.5)) leak++;
    }
    const MX = 10, MY = 120, C = 3.1;
    txt(svg, { x: MX, y: MY - 4 }, "sigmoid(Σ c·P), thresholded" + (crop ? ", cropped" : ""));
    const url = imgFrom(W, H, (x, y) => { const i = y * W + x; return M[i] ? [ac[0], ac[1], ac[2], 200] : [ac[0], ac[1], ac[2], Math.round(60 * L[i])]; });
    svgEl("rect", { x: MX, y: MY, width: W * C, height: H * C, fill: css("--sunk") }, svg);
    svgEl("image", { x: MX, y: MY, width: W * C, height: H * C, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    PEOPLE.forEach((p, k) => {
      let d = ""; for (let a = 0; a <= 64; a++) { const t = a / 64 * 2 * Math.PI; d += (a ? "L" : "M") + (MX + (p.cx + 6 * Math.cos(t)) * C).toFixed(1) + "," + (MY + (24 + 12 * Math.sin(t)) * C).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: css(k === target ? "--ink" : "--muted"), "stroke-dasharray": "3 3", "stroke-width": 1.2 }, svg);
      svgEl("circle", { cx: MX + p.cx * C, cy: MY + 9 * C, r: 3 * C, fill: "none", stroke: css(k === target ? "--ink" : "--muted"), "stroke-dasharray": "3 3", "stroke-width": 1.2 }, svg);
    });
    svgEl("rect", { x: MX + b[0] * C, y: MY + b[1] * C, width: (b[2] - b[0]) * C, height: (b[3] - b[1]) * C, fill: "none", stroke: css("--good"), "stroke-width": 1.8 }, svg);
    const tx = 260;
    txt(svg, { x: tx, y: MY + 14, class: "ks-t" }, `IoU with the ${target ? "right" : "left"} person: ${(I / U).toFixed(3)}`);
    txt(svg, { x: tx, y: MY + 36 }, `pixels on the other person: ${leak}`);
    txt(svg, { x: tx, y: MY + 58 }, crop ? "cropping removes everything outside the box" : "no crop: the mask may cover other objects");
    $("#ypRes").innerHTML = resCells([
      ["Coefficients", coef.map(c => c.toFixed(1)).join(", "), "for P1–P4"],
      ["Mask IoU", (I / U).toFixed(3), `against the ${target ? "right" : "left"} person`],
      ["Leak onto the other person", `${leak} px`, leak ? "the box crop would remove it" : "none"],
      ["Cost", "one matrix product", "all instance masks: σ(P Cᵀ)"]
    ]);
  }
  function init() {
    build();
    $("#ypSl").innerHTML = [0, 1, 2, 3].map(k => `<div class="ctl"><label for="ypK${k}">c${k + 1} (${NAMES[k]}): <output id="ypK${k}Out">0</output></label><input type="range" id="ypK${k}" min="-8" max="8" step="0.5" value="0"></div>`).join("");
    [0, 1, 2, 3].forEach(k => $("#ypK" + k).addEventListener("input", e => { coef[k] = +e.target.value; inst = 2; setI(2); render(); }));
    setI = segInit("ypI", inst, v => { inst = v; if (v < 2) coef = PRESET[v].slice(); render(); });
    $("#ypC").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Mask R-CNN", "Faster R-CNN + FPN + parallel mask branch: RoIAlign 14 × 14 → 4 × conv3×3 → deconv → 28 × 28 × K masks."],
  ["Per-class sigmoid", "BCE on the GT class's mask only; classes don't compete. Softmax masks: −5.5 AP (24.8 vs 30.3)."],
  ["RoIAlign gain", "Mask AP 26.9 → 30.3 at stride 16; 23.6 → 30.9 (+7.3) at stride 32."],
  ["FCN vs MLP head", "Fully convolutional mask head +2.1 AP over fc heads: keeps spatial layout."],
  ["Mask targets", "GT mask cropped to the proposal and resized to 28 × 28; positives only (IoU ≥ 0.5)."],
  ["Inference", "Mask head on top-100 detections after NMS; resize mask to box, threshold 0.5."],
  ["Results", "ResNeXt-101-FPN: 37.1 mask AP COCO test-dev; ~5 fps (R101-FPN, 195 ms on M40)."],
  ["PointRend", "Re-predict only uncertain points at higher resolution (adaptive subdivision); sharper boundaries cheaply."],
  ["YOLACT", "k = 32 prototypes + tanh coefficients per box; M = σ(P Cᵀ), crop to box; 29.8 AP at 33.5 fps; Fast NMS."],
  ["SOLO / SOLOv2", "Object's center cell on an S × S grid owns it; dynamic kernels; Matrix NMS; 37.1 AP at 31.3 fps (light)."],
  ["CondInst", "Detector predicts weights of a tiny per-instance mask head applied to shared features; no RoIs."],
  ["Bottom-up", "Per-pixel embeddings or center offsets + clustering; good for dense touching objects (cells), slower grouping."]
];

/* ================= questions ================= */
const QS = [
  { id: "arch", type: "single", diff: 1,
    stem: "<p>What does Mask R-CNN add to Faster R-CNN?</p>",
    options: [
      ["A segmentation network that runs before detection", "Masks are predicted per detected RoI, in parallel."],
      ["A fully convolutional mask branch predicting a small binary mask per RoI in parallel with the class and box branches, plus RoIAlign", "Correct."],
      ["A CRF on the detections", "No."],
      ["A second backbone", "Same backbone."]
    ], correct: [1],
    explain: "The overhead is small: the mask head runs on at most 100 RoIs at test time." },
  { id: "sig", type: "single", diff: 2,
    stem: "<p>Why does Mask R-CNN predict K independent sigmoid masks per RoI rather than a per-pixel softmax over classes?</p>",
    options: [
      ["Sigmoids are faster to compute.", "Not the reason."],
      ["It decouples mask and class prediction: the classifier picks the class, and the mask head only has to separate the object from the rest of the box without classes competing for pixels. Softmax cost 5.5 mask AP.", "Correct."],
      ["Softmax cannot be trained with BCE.", "It would use CE; irrelevant."],
      ["To allow overlapping classes inside one RoI", "Not the stated reason."]
    ], correct: [1],
    explain: "Only the mask of the ground-truth class receives a loss." },
  { id: "align", type: "single", diff: 2,
    stem: "<p>Why did RoIAlign improve mask AP much more with stride-32 features (+7.3) than with stride-16 features (+3.4)?</p>",
    options: [
      ["Stride-32 features are more semantic.", "Both use the same RoI layer."],
      ["RoIPool's rounding errors are measured in feature cells; at stride 32 each cell is 32 pixels, so the misalignment between features and the pasted mask is twice as large", "Correct."],
      ["RoIAlign uses more bins at stride 32.", "Same bin count."],
      ["Because of FPN", "These ablations are on C4/C5 backbones."]
    ], correct: [1],
    explain: "Pixel-accurate masks need pixel-accurate features." },
  { id: "bin", type: "numeric", diff: 1,
    stem: "<p>A 420-pixel-wide object gets a 28 × 28 mask from Mask R-CNN. How many pixels wide is each mask bin when pasted back?</p>",
    answer: 15, tol: 0.05, unit: "px",
    mistakes: { 28: "Divide the box width by 28.", 14: "The mask is 28 × 28, not 14 × 14 (14 × 14 are the pooled features)." },
    explain: "420 / 28 = 15 pixels per bin: boundary detail finer than that must be interpolated." },
  { id: "target", type: "single", diff: 2,
    stem: "<p>How are the 28 × 28 mask targets created during training?</p>",
    options: [
      ["From the ground-truth box, resized to 28 × 28", "Targets use the proposal (RoI) box."],
      ["The ground-truth mask is cropped to the proposal box and resized to 28 × 28, for positive RoIs only", "Correct."],
      ["From the full-image mask downsampled to 28 × 28", "Masks are per RoI."],
      ["From the predicted mask of the previous iteration", "No."]
    ], correct: [1],
    explain: "Negatives (IoU < 0.5) get no mask loss." },
  { id: "infer", type: "single", diff: 2,
    stem: "<p>At inference, on which boxes does Mask R-CNN run its mask head?</p>",
    options: [
      ["All 1,000 RPN proposals", "That's how training-time box heads run, not the test-time mask head."],
      ["The top 100 detections after box regression and NMS", "Correct: speeds up inference and uses refined boxes."],
      ["Ground-truth boxes", "Unavailable at test time."],
      ["Only boxes above 0.9 score", "The cut is top-100."]
    ], correct: [1],
    explain: "Using the refined boxes also improves mask alignment." },
  { id: "yolact", type: "single", diff: 2,
    stem: "<p>How does YOLACT produce instance masks?</p>",
    options: [
      ["With RoIAlign and a mask head per box", "That is Mask R-CNN."],
      ["A shared set of k prototype masks for the image is linearly combined with k per-detection coefficients, passed through a sigmoid and cropped to the box", "Correct."],
      ["By clustering pixel embeddings", "That is bottom-up."],
      ["By assigning the center cell of a grid", "That is SOLO."]
    ], correct: [1],
    explain: "One matrix multiplication produces all masks: σ(P Cᵀ)." },
  { id: "crop", type: "single", diff: 2,
    stem: "<p>In YOLACT, what is the role of cropping the assembled mask to the predicted box?</p>",
    options: [
      ["Only to save memory", "It changes the output."],
      ["Prototypes are image-wide and often fire on several objects of the same class; cropping removes responses outside the box, separating instances (and making the loss focus on the box)", "Correct."],
      ["To convert the mask to a polygon", "No."],
      ["It is applied only during training.", "Also at inference."]
    ], correct: [1],
    explain: "Heavily overlapping same-class objects remain a weak spot." },
  { id: "solo", type: "single", diff: 2,
    stem: "<p>How does SOLO decide which output is responsible for an object?</p>",
    options: [
      ["The anchor with the highest IoU", "SOLO has no anchors."],
      ["The cell of an S × S grid that contains the object's center (with grids per FPN level by object size)", "Correct: \"segmenting objects by locations\"."],
      ["Bipartite matching", "That's DETR/Mask2Former."],
      ["The largest connected component", "No."]
    ], correct: [1],
    explain: "SOLOv2 replaced S² mask channels with dynamic kernels per cell." },
  { id: "mnms", type: "single", diff: 3,
    stem: "<p>What does SOLOv2's Matrix NMS do differently from standard NMS?</p>",
    options: [
      ["It uses box IoU instead of mask IoU.", "It uses mask IoU."],
      ["It decays each mask's score based on its IoU with higher-scoring masks and on how suppressed those masks are themselves, all computed in parallel from one IoU matrix", "Correct."],
      ["It removes the lowest-scoring masks first.", "No."],
      ["It requires the Hungarian algorithm.", "No."]
    ], correct: [1],
    explain: "Like soft-NMS, but in one shot on the GPU." },
  { id: "multi", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["Mask R-CNN's mask quality is bounded by its detection quality.", "Correct."],
      ["A fully convolutional mask head outperformed fully connected heads in Mask R-CNN.", "Correct (+2.1 AP)."],
      ["YOLACT is faster than Mask R-CNN mainly because it has no RoI-based mask head.", "Correct."],
      ["Bottom-up methods require a fixed maximum number of instances.", "They don't; clustering handles any number."],
      ["PointRend increases the mask head's resolution uniformly everywhere.", "It refines only uncertain points."]
    ], correct: [0, 1, 2],
    explain: "Know the reasons behind each design." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A custom Mask R-CNN training loop gives masks that are always slightly too large and blurry. The mask loss is:</p><pre>logits = mask_head(roi_feats)            # [R, K, 28, 28]\nloss = F.binary_cross_entropy_with_logits(\n    logits, targets[:, None].expand_as(logits))</pre><p>What is wrong?</p>",
    options: [
      ["BCE should be replaced by MSE.", "BCE is correct."],
      ["The loss is applied to all K class channels with the same target, so every class's mask is trained on every object; select the channel of each RoI's ground-truth class: logits[torch.arange(R), gt_classes]", "Correct."],
      ["Targets must be 14 × 14.", "Masks are 28 × 28."],
      ["The loss should include negative RoIs.", "Mask loss is for positives only."]
    ], correct: [1],
    explain: "Also ensure only positive RoIs (IoU ≥ 0.5) are included." },
  { id: "where", type: "single", diff: 2,
    stem: "<p>You must segment thousands of densely packed, touching nuclei per microscopy image. Which family is usually the best fit?</p>",
    options: [
      ["Mask R-CNN with default settings", "Many overlapping boxes, NMS and a 100-detection cap cause problems."],
      ["Bottom-up methods that predict per-pixel shape cues (star-convex distances, flows, embeddings) and group pixels", "Correct: e.g. StarDist, Cellpose."],
      ["Semantic segmentation only", "Cannot separate touching nuclei."],
      ["YOLACT", "Box crops struggle with dense overlaps."]
    ], correct: [1],
    explain: "Top-down methods can work with tuning (higher detection caps, NMS thresholds), but bottom-up is the usual choice." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["SDS", "Mask R-CNN", "YOLACT", "SOLOv2 / PointRend", "Mask2Former"],
    start: [2, 4, 0, 3, 1],
    explain: "2014 → 2017 → 2019 → 2020 → 2022." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mrcnn", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Walk through Mask R-CNN: architecture, training targets and loss, inference, and the two design choices that mattered most.",
    model: `<ul>
<li><b>Architecture:</b> ResNet-FPN backbone; RPN proposals; RoIAlign features per RoI from the assigned FPN level; box head (class + box regression) and a parallel mask head (RoIAlign 14 × 14 → four 3 × 3 convs → 2× deconv → 1 × 1 conv → K × 28 × 28).</li>
<li><b>Training:</b> L = L_cls + L_box + L_mask; mask loss = average per-pixel BCE on the mask channel of the RoI's ground-truth class, positives only; targets = GT mask cropped to the proposal and resized to 28 × 28.</li>
<li><b>Inference:</b> boxes refined and NMS'd; mask head on the top 100; masks resized to boxes and thresholded at 0.5.</li>
<li><b>Key choices:</b> (1) RoIAlign: bilinear sampling, no quantization; +3.4 AP at stride 16, +7.3 at stride 32. (2) Decoupled per-class sigmoid masks: +5.5 AP over softmax. Also FCN mask head (+2.1 over MLP).</li>
<li><b>Results:</b> 37.1 mask AP COCO test-dev (ResNeXt-101-FPN), ~5 fps; extends to keypoints.</li>
</ul>`,
    must: ["Mask branch design", "Loss with per-class sigmoid on positives", "RoIAlign rationale"],
    nice: ["Ablation numbers", "Inference details"],
    senior: ["Resolution limits and PointRend", "Detection bounds mask quality"],
    flags: ["Says masks use softmax over classes", "Mask loss on all RoIs"],
    follow: ["How are targets built?", "Why 28 × 28?", "How would you get sharper boundaries?"] },
  { id: "res", code: "M", label: "Derivation", diff: 2,
    prompt: "Estimate how mask resolution limits mask IoU for objects of different sizes and shapes, and explain how PointRend addresses it.",
    model: `<p><b>Bin size:</b> an m × m mask over an S-pixel box has bins of S/m pixels; after bilinear resizing and thresholding, the boundary is located to within a fraction of a bin, error δ ~ S/(2m).</p>
<p><b>IoU loss:</b> for perimeter p and area A, 1 − IoU ≈ pδ/A. Disc of radius R: p/A = 2/R; with S = 2R, m = 28: δ ≈ R/28 → 1 − IoU ≈ 1/14, independent of size for compact shapes. Thin structures (width w ≪ S) have p/A ≈ 2/w, so 1 − IoU ≈ 2δ/w = S/(m w): grows with object size relative to the structure width, so limbs, rings and bicycle frames suffer, especially on large objects.</p>
<p><b>PointRend:</b> start from a coarse mask, upsample 2× repeatedly, and at each step re-predict only the N most uncertain points (probability near 0.5) with a small MLP on fine-grained features (from high-resolution feature maps) and coarse predictions; reaches 224 × 224 effective resolution at a fraction of a dense head's cost; trained on points sampled with an uncertainty bias.</p>`,
    must: ["Bin size reasoning", "Perimeter/area argument", "PointRend mechanism"],
    nice: ["Thin-structure case", "Training sampling of points"],
    senior: ["When resolution matters for the product", "Alternatives (higher-res heads, matting)"],
    flags: ["Claims IoU loss grows for compact large objects", "Confuses PointRend with CRF"],
    follow: ["What resolution would you need for a 1000-px object?", "Why uncertain points?", "How does Boundary AP reflect this?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your fine-tuned Mask R-CNN on a warehouse dataset has good box AP (52) but poor mask AP (31), with masks that look blobby and sometimes include parts of neighboring boxes. Investigate.",
    model: `<ul>
<li><b>Annotations:</b> are masks consistent (polygons vs loose boxes, occluded parts included or not)? Check a sample; mask AP is capped by label quality.</li>
<li><b>Target construction:</b> masks cropped/resized correctly in your data loader (coordinate order, polygon → mask in RoI coordinates); visualize targets.</li>
<li><b>Loss:</b> using the GT-class channel only; positives only; mask loss weight.</li>
<li><b>Resolution:</b> large objects with fine structure (pallet slats, forklift masts) exceed 28 × 28 detail; try 56 × 56 heads or PointRend.</li>
<li><b>Overlaps:</b> neighboring objects inside the box confuse the head; more training on occlusion, or query-based models (Mask2Former) for heavy overlaps.</li>
<li><b>Evaluation:</b> check mask AP by size; Boundary AP; compare mask IoU of predicted masks given GT boxes to separate detection from mask errors.</li>
</ul>`,
    must: ["Label/target checks", "Per-class channel loss", "Resolution and overlap analysis"],
    nice: ["Oracle-box evaluation", "Per-size breakdown"],
    senior: ["Isolating detection vs mask errors", "Choosing a different family if overlaps dominate"],
    flags: ["Only lowers learning rate", "Ignores annotation quality"],
    follow: ["How do you compute mask IoU with oracle boxes?", "When is 56 × 56 worth it?", "How would Mask2Former change things?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare top-down (Mask R-CNN), one-stage prototype/location-based (YOLACT, SOLOv2) and bottom-up (embedding/offset clustering) instance segmentation.",
    model: `<ul>
<li><b>Top-down:</b> detect, then segment per RoI; high quality, mature, extends to keypoints; limited mask resolution, depends on boxes and NMS, struggles with heavy overlaps; slower (two stages).</li>
<li><b>YOLACT:</b> prototypes + coefficients, crop to box; real time; masks coarser at boundaries and for overlapping same-class objects.</li>
<li><b>SOLO/SOLOv2:</b> grid location owns an instance; dynamic kernels; Matrix NMS; box-free, good accuracy/speed; center collisions in crowds.</li>
<li><b>CondInst:</b> per-instance dynamic heads on shared features; high-resolution masks without RoIs.</li>
<li><b>Bottom-up:</b> per-pixel embeddings/offsets + clustering; no instance cap, natural for dense touching objects; clustering cost and errors with large or distant objects.</li>
</ul>
<p><b>Today:</b> query-based Mask2Former-style models are the accuracy default; YOLO-seg/YOLACT-style heads for real time; bottom-up for cells and crowds.</p>`,
    must: ["Mechanism of each family", "Strengths/weaknesses", "Use cases"],
    nice: ["NMS variants", "Current defaults"],
    senior: ["Matching family to data properties", "Deployment considerations"],
    flags: ["Says YOLACT uses RoIAlign", "Claims bottom-up needs boxes"],
    follow: ["Which for AR at 30 fps?", "Which for satellite building footprints?", "How would you handle 500 instances per image?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l05",
  setup() {
    Mr.init(); Yp.init();
    Course.onTheme(() => { Mr.render(); Yp.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
