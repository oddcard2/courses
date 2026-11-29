/* Lesson 4.4 · Data augmentation */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

function urng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; };

function drawHouse(S) {
  const c = mkCanvas(S), g = c.getContext("2d"); g.scale(S / 256, S / 256);
  let gr = g.createLinearGradient(0, 0, 0, 170); gr.addColorStop(0, "#5d8fd6"); gr.addColorStop(1, "#bcd5ef");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 170);
  g.fillStyle = "#f5d36b"; g.beginPath(); g.arc(52, 48, 22, 0, 7); g.fill();
  g.fillStyle = "#fff"; [[150, 40, 16], [168, 34, 20], [188, 42, 15]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  gr = g.createLinearGradient(0, 160, 0, 256); gr.addColorStop(0, "#6aa84f"); gr.addColorStop(1, "#3f7a32");
  g.fillStyle = gr; g.fillRect(0, 160, 256, 96);
  g.fillStyle = "#b03a2e"; g.fillRect(118, 112, 84, 66);
  g.fillStyle = "#6e2a22"; g.beginPath(); g.moveTo(110, 114); g.lineTo(160, 76); g.lineTo(210, 114); g.closePath(); g.fill();
  g.fillStyle = "#f4efe6"; g.fillRect(150, 140, 20, 38); g.fillRect(128, 124, 14, 12); g.fillRect(178, 124, 14, 12);
  g.fillStyle = "#6b4a2b"; g.fillRect(58, 130, 10, 46);
  g.fillStyle = "#2f6b2a"; g.beginPath(); g.arc(63, 118, 26, 0, 7); g.fill();
  g.fillStyle = "#e8c547"; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(20 + i * 13, 216 + 10 * Math.sin(i * 1.7), 3, 0, 7); g.fill(); }
  return c;
}
function drawBoat(S) {
  const c = mkCanvas(S), g = c.getContext("2d"); g.scale(S / 256, S / 256);
  let gr = g.createLinearGradient(0, 0, 0, 150); gr.addColorStop(0, "#f2a65a"); gr.addColorStop(1, "#fbe3b8");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 150);
  g.fillStyle = "#fff4c2"; g.beginPath(); g.arc(196, 70, 26, 0, 7); g.fill();
  gr = g.createLinearGradient(0, 150, 0, 256); gr.addColorStop(0, "#2f6fa3"); gr.addColorStop(1, "#173d63");
  g.fillStyle = gr; g.fillRect(0, 150, 256, 106);
  g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(10 + i * 37, 190 + (i % 3) * 18); g.lineTo(34 + i * 37, 190 + (i % 3) * 18); g.stroke(); }
  g.fillStyle = "#5a3a22"; g.beginPath(); g.moveTo(60, 158); g.lineTo(170, 158); g.lineTo(150, 182); g.lineTo(78, 182); g.closePath(); g.fill();
  g.fillStyle = "#3b2a1a"; g.fillRect(112, 70, 5, 90);
  g.fillStyle = "#f7f7f2"; g.beginPath(); g.moveTo(118, 74); g.lineTo(118, 150); g.lineTo(168, 150); g.closePath(); g.fill();
  g.fillStyle = "#d94f3d"; g.beginPath(); g.moveTo(110, 82); g.lineTo(110, 150); g.lineTo(72, 150); g.closePath(); g.fill();
  return c;
}

/* ================= augmentation playground ================= */
const Aug = (function () {
  const T = 128, K = 8;
  let mode = 0, raN = 2, seed = 1, src = null;
  const RA_OPS = ["identity", "autocontrast", "rotate", "solarize", "color", "posterize", "contrast", "brightness", "shear-x", "shear-y", "translate-x", "translate-y"];
  function geo(cv, fn) { const o = mkCanvas(T), g = o.getContext("2d"); g.fillStyle = "#808080"; g.fillRect(0, 0, T, T); g.save(); fn(g); g.drawImage(cv, 0, 0); g.restore(); return o; }
  function pix(cv, fn) { const g = cv.getContext("2d"), d = g.getImageData(0, 0, T, T); fn(d.data); g.putImageData(d, 0, 0); return cv; }
  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
  function jitter(data, b, c, s) {
    let mean = 0; for (let i = 0; i < data.length; i += 4) mean += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; mean /= data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i] * b, gg = data[i + 1] * b, bb = data[i + 2] * b;
      r = (r - mean) * c + mean; gg = (gg - mean) * c + mean; bb = (bb - mean) * c + mean;
      const gray = 0.299 * r + 0.587 * gg + 0.114 * bb;
      data[i] = clamp(gray + (r - gray) * s); data[i + 1] = clamp(gray + (gg - gray) * s); data[i + 2] = clamp(gray + (bb - gray) * s);
    }
  }
  function cropFlip(r, smin) {
    let w = 256, h = 256, x = 0, y = 0;
    for (let k = 0; k < 10; k++) {
      const s = smin + (1 - smin) * r(), lr = Math.log(3 / 4) + (Math.log(4 / 3) - Math.log(3 / 4)) * r(), ar = Math.exp(lr);
      const cw = Math.sqrt(s * ar) * 256, ch = Math.sqrt(s / ar) * 256;
      if (cw <= 256 && ch <= 256) { w = cw; h = ch; x = r() * (256 - w); y = r() * (256 - h); break; }
    }
    const flip = r() < 0.5, o = mkCanvas(T), g = o.getContext("2d");
    if (flip) { g.translate(T, 0); g.scale(-1, 1); }
    g.drawImage(src, x, y, w, h, 0, 0, T, T);
    return { cv: o, area: w * h / 65536, flip };
  }
  function sampleStd(r) {
    const smin = +$("#agScale").value, R = +$("#agRot").value, J = +$("#agJit").value, cut = $("#agCut").checked;
    let base = src;
    let ang = 0;
    if (R > 0) { ang = (2 * r() - 1) * R; const o = mkCanvas(256), g = o.getContext("2d"); g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.rotate(ang * Math.PI / 180); g.translate(-128, -128); g.drawImage(src, 0, 0); base = o; }
    const keep = src; src = base; const cf = cropFlip(r, smin); src = keep;
    const b = 1 + (2 * r() - 1) * J, c = 1 + (2 * r() - 1) * J, s = 1 + (2 * r() - 1) * J;
    if (J > 0) pix(cf.cv, d => jitter(d, b, c, s));
    if (cut) { const g = cf.cv.getContext("2d"), cx = r() * T, cy = r() * T; g.fillStyle = "#808080"; g.fillRect(cx - 16, cy - 16, 32, 32); }
    const tags = [`crop ${(100 * cf.area).toFixed(0)}%`]; if (cf.flip) tags.push("flip"); if (R > 0) tags.push(`rot ${ang.toFixed(0)}°`); if (J > 0) tags.push(`b×${b.toFixed(2)}`);
    return { cv: cf.cv, tag: tags.join(" · ") };
  }
  function sampleRA(r) {
    const M = +$("#agM").value, m = M / 30;
    let { cv } = cropFlip(r, 0.35);
    const used = [];
    for (let k = 0; k < raN; k++) {
      const op = RA_OPS[Math.floor(r() * RA_OPS.length)], sg = r() < 0.5 ? -1 : 1; used.push(op);
      switch (op) {
        case "rotate": cv = geo(cv, g => { g.translate(T / 2, T / 2); g.rotate(sg * m * 30 * Math.PI / 180); g.translate(-T / 2, -T / 2); }); break;
        case "shear-x": cv = geo(cv, g => { g.translate(T / 2, T / 2); g.transform(1, 0, sg * m * 0.3, 1, 0, 0); g.translate(-T / 2, -T / 2); }); break;
        case "shear-y": cv = geo(cv, g => { g.translate(T / 2, T / 2); g.transform(1, sg * m * 0.3, 0, 1, 0, 0); g.translate(-T / 2, -T / 2); }); break;
        case "translate-x": cv = geo(cv, g => g.translate(sg * m * 0.45 * T, 0)); break;
        case "translate-y": cv = geo(cv, g => g.translate(0, sg * m * 0.45 * T)); break;
        case "brightness": pix(cv, d => jitter(d, 1 + sg * m * 0.9, 1, 1)); break;
        case "contrast": pix(cv, d => jitter(d, 1, 1 + sg * m * 0.9, 1)); break;
        case "color": pix(cv, d => jitter(d, 1, 1, 1 + sg * m * 0.9)); break;
        case "solarize": { const th = 256 - m * 256; pix(cv, d => { for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) if (d[i + q] >= th) d[i + q] = 255 - d[i + q]; }); break; }
        case "posterize": { const bits = Math.max(1, 8 - Math.round(m * 4)), sh = 8 - bits; pix(cv, d => { for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) d[i + q] = (d[i + q] >> sh) << sh; }); break; }
        case "autocontrast": pix(cv, d => { for (let q = 0; q < 3; q++) { let lo = 255, hi = 0; for (let i = q; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } if (hi > lo) for (let i = q; i < d.length; i += 4) d[i] = (d[i] - lo) * 255 / (hi - lo); } }); break;
        default: break;
      }
    }
    return { cv, tag: used.join(" → ") };
  }
  function render() {
    if (!src) src = drawHouse(256);
    $("#agStd").hidden = mode !== 0; $("#agRa").hidden = mode !== 1;
    $("#agScaleOut").textContent = (+$("#agScale").value).toFixed(2); $("#agRotOut").textContent = $("#agRot").value + "°"; $("#agJitOut").textContent = (+$("#agJit").value).toFixed(1); $("#agMOut").textContent = $("#agM").value;
    const r = urng(seed * 7919 + mode * 13), wrap = $("#agTiles"); wrap.innerHTML = "";
    const orig = document.createElement("figure"); const oc = mkCanvas(T); oc.getContext("2d").drawImage(src, 0, 0, T, T);
    orig.appendChild(oc); const of = document.createElement("figcaption"); of.className = "figcap"; of.textContent = "original"; orig.appendChild(of); wrap.appendChild(orig);
    for (let k = 0; k < K - 1; k++) {
      const { cv, tag } = mode === 0 ? sampleStd(r) : sampleRA(r);
      const f = document.createElement("figure"); f.appendChild(cv); const fc = document.createElement("figcaption"); fc.className = "figcap"; fc.textContent = tag; f.appendChild(fc); wrap.appendChild(f);
    }
  }
  function init() {
    segInit("agMode", mode, v => { mode = v; render(); });
    segInit("agN", raN, v => { raN = v; render(); });
    ["agScale", "agRot", "agJit", "agM"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#agCut").addEventListener("change", render);
    $("#agNew").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Mixup / CutMix ================= */
const Mix = (function () {
  const S = 160;
  let mode = 0, A = null, B = null, cx = 0.6, cy = 0.4, sseed = 3;
  const lgam = (x) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += c[j] / ++y; return -tmp + Math.log(2.5066282746310005 * ser / x); };
  const betaPdf = (x, a) => Math.exp((a - 1) * Math.log(x) + (a - 1) * Math.log(1 - x) - (2 * lgam(a) - lgam(2 * a)));
  function sampleBeta(a, r) { // via two gamma samples (Marsaglia–Tsang with boost for a < 1)
    const gamma = (k) => { if (k < 1) return gamma(k + 1) * Math.pow(r(), 1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { let x, v; do { const u1 = r() || 1e-12, u2 = r(); x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = r(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; } };
    const x = gamma(a), y = gamma(a); return x / (x + y);
  }
  function render() {
    if (!A) { A = drawHouse(S); B = drawBoat(S); $("#mxA0").getContext("2d").drawImage(A, 0, 0); $("#mxB0").getContext("2d").drawImage(B, 0, 0); }
    const lam = +$("#mxL").value, al = +$("#mxA").value;
    $("#mxLOut").textContent = lam.toFixed(2); $("#mxAOut").textContent = al.toFixed(1);
    const g = $("#mxOut").getContext("2d");
    let eff = lam, box = null;
    if (mode === 0) {
      g.clearRect(0, 0, S, S); g.globalAlpha = 1; g.drawImage(A, 0, 0); g.globalAlpha = 1 - lam; g.drawImage(B, 0, 0); g.globalAlpha = 1;
    } else {
      const rw = S * Math.sqrt(1 - lam), rh = S * Math.sqrt(1 - lam);
      const x1 = Math.max(0, cx * S - rw / 2), y1 = Math.max(0, cy * S - rh / 2), x2 = Math.min(S, cx * S + rw / 2), y2 = Math.min(S, cy * S + rh / 2);
      g.drawImage(A, 0, 0);
      if (x2 > x1 && y2 > y1) g.drawImage(B, x1, y1, x2 - x1, y2 - y1, x1, y1, x2 - x1, y2 - y1);
      eff = 1 - Math.max(0, x2 - x1) * Math.max(0, y2 - y1) / (S * S);
      box = [x1, y1, x2, y2];
      g.strokeStyle = "#ffffff"; g.setLineDash([4, 3]); g.lineWidth = 1.5; if (x2 > x1) g.strokeRect(x1 + 0.5, y1 + 0.5, x2 - x1 - 1, y2 - y1 - 1); g.setLineDash([]);
    }
    const svg = $("#svgMx"); svg.innerHTML = "";
    const t = svgEl("text", { x: 4, y: 12, class: "ks-t" }, svg); t.textContent = "soft target";
    [["house", eff, css("--accent")], ["boat", 1 - eff, css("--hot")]].forEach(([n, v, c], k) => {
      const y = 22 + k * 28;
      const l = svgEl("text", { x: 4, y: y + 13 }, svg); l.textContent = n;
      svgEl("rect", { x: 46, y, width: 136, height: 18, rx: 3, fill: css("--sunk") }, svg);
      svgEl("rect", { x: 46, y, width: 136 * v, height: 18, rx: 3, fill: c }, svg);
      const vt = svgEl("text", { x: 186, y: y + 13 }, svg); vt.textContent = v.toFixed(2);
    });
    const bt = svgEl("text", { x: 4, y: 102, class: "ks-t" }, svg); bt.textContent = `Beta(${al.toFixed(1)}, ${al.toFixed(1)}) density`;
    const x0 = 10, x1 = 220, y0 = 110, y1 = 188; let d = ""; let ymax = 0; const pts = [];
    for (let i = 1; i < 100; i++) { const x = i / 100, v = betaPdf(x, al); pts.push([x, v]); ymax = Math.max(ymax, Math.min(v, 6)); }
    pts.forEach(([x, v], i) => { d += (i ? "L" : "M") + (x0 + x * (x1 - x0)).toFixed(1) + " " + (y1 - Math.min(v, 6) / Math.max(ymax, 1.2) * (y1 - y0)).toFixed(1); });
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    svgEl("line", { x1: x0 + lam * (x1 - x0), y1: y0, x2: x0 + lam * (x1 - x0), y2: y1, stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
    const a0 = svgEl("text", { x: x0, y: y1 + 11 }, svg); a0.textContent = "0";
    const a1 = svgEl("text", { x: x1, y: y1 + 11, "text-anchor": "end" }, svg); a1.textContent = "1";
    $("#mxInfo").innerHTML = mode === 0
      ? `Mixup: pixels = <b>${lam.toFixed(2)}</b>·A + <b>${(1 - lam).toFixed(2)}</b>·B · target: house ${lam.toFixed(2)}, boat ${(1 - lam).toFixed(2)} · loss = ${lam.toFixed(2)}·CE(house) + ${(1 - lam).toFixed(2)}·CE(boat)`
      : `CutMix: box ${Math.round(box[2] - box[0])}×${Math.round(box[3] - box[1])} px of a ${S}×${S} image (requested ${Math.round(S * Math.sqrt(1 - lam))}×${Math.round(S * Math.sqrt(1 - lam))}) · requested λ = ${lam.toFixed(2)}, area-adjusted λ = <b>${eff.toFixed(2)}</b> after clipping`;
  }
  function init() {
    segInit("mxMode", mode, v => { mode = v; render(); });
    ["mxL", "mxA"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#mxS").addEventListener("click", () => { const r = urng(++sseed * 104729); const l = sampleBeta(+$("#mxA").value, r); $("#mxL").value = l.toFixed(2); cx = r(); cy = r(); render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Random resized crop", "Area 8–100%, aspect 3/4–4/3, resize to 224. Teaches scale/position invariance. Raise min scale for small data or small objects."],
  ["Label preservation", "Only use transformations that keep the label: no flips for text or laterality, no rotation for orientation classes, no color jitter for color labels."],
  ["Mixup", "x̃ = λx_A + (1−λ)x_B, ỹ likewise; λ ~ Beta(α, α), α = 0.1–0.4 on ImageNet. Loss = λ·CE(y_A) + (1−λ)·CE(y_B)."],
  ["CutMix", "Paste a box of B into A; box sides W√(1−λ), H√(1−λ); λ recomputed from the clipped area. α = 1 (uniform λ)."],
  ["CutMix vs others (ResNet-50)", "300 epochs top-1 error: baseline 23.68, Cutout 22.93, Mixup 22.58, CutMix 21.40."],
  ["Mixup on ImageNet", "ResNet-50, 200 epochs: 23.6% → 22.1% top-1 error. Little gain at 90 epochs: strong regularizers need long schedules."],
  ["AutoAugment", "RL search over policies of (op, probability, magnitude) pairs; thousands of GPU hours on a proxy task."],
  ["RandAugment", "N random ops from 14 at one magnitude M; tune 2 integers. ResNet-50 ≈ 77.6% (like AutoAugment, vs 76.3%). Best M grows with model size."],
  ["TrivialAugment", "One random op at a random magnitude, no hyperparameters; competitive with RandAugment."],
  ["Detection augmentation", "Transform boxes/masks with geometry; scale jitter; Mosaic (4 images); copy-paste of instances; turn off Mosaic at the end."],
  ["Test-time augmentation", "Average over flips/scales: +1–2 points, K× cost. Correlated views → diminishing returns."],
  ["Vicinal risk", "Augmentation replaces each training point with a neighborhood distribution (VRM, Chapelle 2000); Mixup uses neighborhoods between pairs."]
];

/* ================= questions ================= */
const QS = [
  { id: "rrc", type: "single", diff: 1,
    stem: "<p>What does torchvision's default RandomResizedCrop(224) sample?</p>",
    options: [
      ["A fixed 224×224 center crop", "That is CenterCrop."],
      ["A region covering 8–100% of the image area, with aspect ratio between 3/4 and 4/3, resized to 224×224", "Correct."],
      ["A 224×224 crop from a 256×256 image, as in AlexNet", "That is RandomCrop after a resize."],
      ["A random rotation and resize", "No rotation."]
    ], correct: [1],
    explain: "Defaults scale=(0.08, 1.0), ratio=(3/4, 4/3)." },
  { id: "flip", type: "multi", diff: 2,
    stem: "<p>For which tasks is a random horizontal flip likely to hurt? Select all that apply.</p>",
    options: [
      ["Reading text in documents", "Correct: mirrored text is not valid text."],
      ["Detecting the heart's position on chest X-rays", "Correct: laterality is part of the label."],
      ["Classifying dog breeds in photos", "Fine: a mirrored dog is the same breed."],
      ["Classifying road signs with left/right arrows", "Correct: flipping changes the meaning."]
    ], correct: [0, 1, 3],
    explain: "Augmentations must preserve the label for the task at hand." },
  { id: "box", type: "numeric", diff: 1,
    stem: "<p>CutMix on a 224×224 image with λ = 0.75. What is the side length of the pasted box (before clipping)?</p>",
    answer: 112, tol: 0, unit: "px",
    mistakes: { 168: "That is 224 · 0.75. The box side is W·√(1 − λ).", 56: "224 · (1 − 0.75) = 56 is the area fraction applied to the side; use the square root: √0.25 = 0.5." },
    explain: "224 · √(1 − 0.75) = 224 · 0.5 = 112: a quarter of the area." },
  { id: "adj", type: "numeric", diff: 2,
    stem: "<p>A 112×112 CutMix box on a 224×224 image is clipped at the border so only 112×56 pixels are pasted. What label weight λ does image A get after the area adjustment? Three decimals.</p>",
    answer: 0.875, tol: 0.001, unit: "",
    mistakes: { 0.75: "That is the requested λ. Recompute from the clipped area: 1 − 6272/50176.", 0.125: "That is the fraction from image B." },
    explain: "1 − (112 · 56)/(224 · 224) = 1 − 0.125 = 0.875." },
  { id: "beta", type: "single", diff: 2,
    stem: "<p>Mixup samples λ ~ Beta(α, α). What happens with a small α such as 0.2?</p>",
    options: [
      ["λ is almost always close to 0.5.", "That is large α."],
      ["λ is usually close to 0 or 1, so most mixed images are dominated by one of the two images.", "Correct."],
      ["λ is uniform on [0, 1].", "That is α = 1."],
      ["λ is always exactly 0 or 1.", "Close to, not exactly."]
    ], correct: [1],
    explain: "The U-shaped density keeps most training inputs close to real images." },
  { id: "mixgain", type: "numeric", diff: 1,
    stem: "<p>In the Mixup paper, ResNet-50 trained for 200 epochs had 23.6% top-1 error with standard training and 22.1% with Mixup. How many points did Mixup gain?</p>",
    answer: 1.5, tol: 0.01, unit: "points",
    mistakes: { 6.4: "That is the relative reduction (1.5/23.6)." },
    explain: "23.6 − 22.1 = 1.5 points; at 90 epochs the gain was much smaller." },
  { id: "ra", type: "single", diff: 1,
    stem: "<p>What are RandAugment's two hyperparameters?</p>",
    options: [
      ["The probability and magnitude of each of 25 sub-policies", "That is AutoAugment's search space."],
      ["N, the number of random operations applied, and M, a single magnitude shared by all operations", "Correct."],
      ["The crop scale and aspect ratio", "Those belong to random resized crop."],
      ["α of the Beta distribution", "That is Mixup/CutMix."]
    ], correct: [1],
    explain: "Two integers small enough to tune by grid search on the target task." },
  { id: "auto", type: "single", diff: 2,
    stem: "<p>Why did RandAugment replace AutoAugment's search in practice?</p>",
    options: [
      ["AutoAugment's policies hurt accuracy.", "They helped."],
      ["The search was very expensive and done on a small proxy task; RandAugment matched it with two tunable parameters and no search.", "Correct."],
      ["RandAugment uses more operations.", "Similar operations (14)."],
      ["AutoAugment cannot be used with CNNs.", "It was designed for CNNs."]
    ], correct: [1],
    explain: "The proxy task also could not adapt strength to the target model size." },
  { id: "mag", type: "single", diff: 2,
    stem: "<p>How should augmentation strength change when you move from a ResNet-18 to a much larger model trained longer?</p>",
    options: [
      ["Decrease it: larger models need cleaner data.", "The opposite was found."],
      ["Increase it: larger models and longer schedules benefit from stronger augmentation (higher RandAugment magnitude, Mixup/CutMix).", "Correct."],
      ["Keep it fixed.", "The optimum depends on capacity."],
      ["Remove augmentation entirely.", "No."]
    ], correct: [1],
    explain: "RandAugment's finding: the optimal magnitude grows with model and dataset size." },
  { id: "tta", type: "single", diff: 2,
    stem: "<p>Averaging predictions over 8 test-time augmentations improves accuracy by 1 point. What is the main cost?</p>",
    options: [
      ["Retraining the model", "TTA needs no retraining."],
      ["About 8× inference compute and latency", "Correct."],
      ["Lower calibration in all cases", "Often it improves calibration."],
      ["More training data", "No."]
    ], correct: [1],
    explain: "Views are correlated, so gains saturate after a few views while cost grows linearly." },
  { id: "code", type: "code", diff: 1,
    stem: "<p>Validation accuracy fluctuates between epochs even when the model has not changed, and is lower than expected. What is wrong?</p><pre>train_tf = T.Compose([T.RandomResizedCrop(224), T.RandomHorizontalFlip(),\n                      T.ToTensor(), T.Normalize(mean, std)])\nval_ds = ImageFolder(\"val/\", transform=train_tf)</pre>",
    options: [
      ["Normalize should come before ToTensor.", "Normalize needs a tensor."],
      ["The validation set uses the random training transform; use a deterministic one (Resize(256), CenterCrop(224), ToTensor, Normalize).", "Correct."],
      ["RandomHorizontalFlip needs p=1.", "No."],
      ["ImageFolder cannot take transforms.", "It can."]
    ], correct: [1],
    explain: "Random crops of 8% of an image make validation both noisy and pessimistic." },
  { id: "det", type: "multi", diff: 2,
    stem: "<p>Which statements about augmenting detection data are true? Select all that apply.</p>",
    options: [
      ["A horizontal flip must also mirror the box x-coordinates.", "True."],
      ["Color jitter does not change box coordinates.", "True."],
      ["Mosaic combines four training images into one.", "True."],
      ["Vertical flips are always safe for street scenes.", "False: the sky is not at the bottom of real street images."]
    ], correct: [0, 1, 2],
    explain: "Geometric augmentations transform labels too; plausibility still matters." },
  { id: "cutmix", type: "single", diff: 2,
    stem: "<p>What advantage does CutMix have over Mixup?</p>",
    options: [
      ["It needs no labels.", "It mixes labels too."],
      ["Every pixel comes from a real image, so local statistics stay natural, and the network must recognize objects from partial evidence, which also improved localization.", "Correct."],
      ["It is cheaper to compute.", "Both are cheap."],
      ["It removes the need for other augmentation.", "It is combined with others."]
    ], correct: [1],
    explain: "Mixup's blended images look like ghostly overlays; CutMix's are collages." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Elastic distortions for digit recognition", "AlexNet's random crops and PCA color", "Mixup", "AutoAugment", "RandAugment and CutMix"],
    start: [2, 4, 0, 3, 1],
    explain: "2003 → 2012 → 2017 → 2018 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "design", code: "S", label: "System design", diff: 2,
    prompt: "Design an augmentation pipeline for a classifier that detects defects on photos of circuit boards taken by a fixed overhead camera on a production line. Justify each choice and what you would leave out.",
    model: `<p><b>Start from deployment conditions:</b> fixed camera, overhead view, controlled lighting with some drift, boards in roughly fixed position but possibly rotated or shifted; defects are small (scratches, missing components, solder bridges).</p>
<p><b>Include:</b></p>
<ul>
<li><b>Small translations and 90°/180° rotations, flips</b> if board orientation varies or is symmetric for the defect classes (a solder bridge is still a bridge when mirrored). Check component-specific classes where orientation defines correctness (e.g. polarized parts): no flips there.</li>
<li><b>Mild scale jitter</b> (±10%) for camera height variation; <b>no aggressive random resized crops</b>, which can cut out small defects and create false "good" labels.</li>
<li><b>Photometric:</b> brightness/contrast/gamma within the measured range of lighting drift, slight blur and sensor noise, JPEG compression if images are compressed in production.</li>
<li><b>Defect-aware augmentation:</b> copy-paste defect patches onto good boards (or synthesize defects) to balance rare classes, with realistic blending.</li>
<li>Possibly <b>CutMix</b> carefully: the pasted region may contain or remove a defect, so labels must be recomputed per region, or avoid it for small-defect classification.</li>
</ul>
<p><b>Leave out:</b> strong color jitter if color identifies components or defects (burn marks); large rotations if the camera is fixed; perspective warps; Mixup (blending a defect at 30% opacity does not correspond to anything real).</p>
<p><b>Validate:</b> per-defect recall on a held-out set from different production days/lines; ablate each augmentation; check that augmented samples are visually plausible by inspecting a grid.</p>`,
    must: ["Derives augmentations from deployment conditions", "Avoids transformations that remove/alter small defects", "Photometric augmentation within realistic ranges"],
    nice: ["Defect copy-paste for imbalance", "Orientation-specific classes"],
    senior: ["Validation by ablation and per-class recall across days/lines", "Explicitly justifies exclusions (Mixup, strong crops)"],
    flags: ["Copies the ImageNet pipeline unchanged", "Uses aggressive random crops for small defects"],
    follow: ["How would you check that augmentation does not create label noise?", "How would you synthesize realistic defects?", "What changes if the camera is replaced?"] },
  { id: "mixwhy", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain why Mixup works as a regularizer, and when it might hurt.",
    model: `<p><b>Mechanism.</b> Mixup trains on \\(\\tilde x = \\lambda x_i + (1-\\lambda)x_j\\) with targets \\(\\lambda y_i + (1-\\lambda)y_j\\), \\(\\lambda \\sim\\) Beta(α, α). Views:</p>
<ul>
<li><b>Vicinal risk minimization:</b> replaces point masses at training examples with a distribution over segments between them, a prior that the label changes linearly along the way.</li>
<li><b>Smoother decision boundaries:</b> the network cannot switch abruptly between classes in the space between examples, which reduces overfitting and sensitivity to small perturbations (some adversarial robustness).</li>
<li><b>Less overconfidence:</b> soft targets on mixed inputs penalize extreme logits (related to label smoothing), improving calibration in many cases and robustness to label noise (memorizing a wrong label is harder when it is mixed).</li>
<li>The loss decomposes into \\(\\lambda\\,\\text{CE}(y_i) + (1-\\lambda)\\,\\text{CE}(y_j)\\), so it is cheap to implement.</li>
</ul>
<p><b>When it hurts:</b></p>
<ul>
<li>Short schedules and small models: gains appear mainly with long training (ImageNet ResNet-50: ≈ +1.5 points at 200 epochs, small at 90).</li>
<li>Tasks where blended inputs are meaningless or the label is not linear in the mix: fine-grained counting, detection of small objects (use CutMix/Mosaic/copy-paste instead), regression targets with nonlinear meaning.</li>
<li>When calibrated probabilities are needed per class with thresholds: Mixup can make models underconfident; recheck calibration.</li>
<li>Knowledge distillation teachers and retrieval embeddings may degrade, similar to label smoothing.</li>
</ul>`,
    must: ["Formula with label mixing and Beta(α, α)", "At least two mechanisms (VRM, smoother boundaries, less overconfidence)", "At least two failure cases"],
    nice: ["Long-schedule dependence with numbers", "Loss decomposition"],
    senior: ["Calibration/underconfidence caveat", "Alternatives for dense tasks"],
    flags: ["Says Mixup just adds more images", "Mixes images but not labels"],
    follow: ["How does Manifold Mixup differ?", "Why does CutMix help localization?", "How would you pick α?"] },
  { id: "hurt", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After adding RandAugment (N = 2, M = 15) and color jitter to a fruit-ripeness classifier (ResNet-18, 30 epochs, 8K images), validation accuracy dropped by 4 points. What could be going on, and how do you fix it?",
    model: `<p><b>Likely causes:</b></p>
<ul>
<li><b>Label-destroying augmentation:</b> ripeness is largely defined by color; color jitter, RandAugment's color/solarize/posterize/autocontrast operations change exactly the signal the label depends on. The model learns to ignore color, the most informative feature.</li>
<li><b>Too strong for the model and schedule:</b> M = 15 with N = 2 is strong for a ResNet-18 trained 30 epochs on 8K images; the optimal magnitude grows with capacity and training length. Underfitting shows as training accuracy also dropping.</li>
<li><b>Train/test mismatch:</b> if validation images come from the same controlled setup, heavy geometric changes may not reflect test conditions.</li>
</ul>
<p><b>Diagnose:</b> compare training accuracy before/after (underfitting?), visualize a grid of augmented samples with labels (would a human still assign the same ripeness?), ablate: remove color operations only, then lower M.</p>
<p><b>Fix:</b> exclude color-altering ops (keep geometric ones and mild brightness only within realistic lighting ranges, or do white balancing at both train and test); lower M (e.g. 5–9) or N = 1; train longer if keeping stronger augmentation; consider color-preserving augmentations (crops, flips, small rotations, blur). Re-tune per class and check calibration.</p>`,
    must: ["Identifies color-based label destruction", "Considers strength vs capacity/schedule (underfitting)", "Ablation-based diagnosis and concrete fix"],
    nice: ["Visual inspection of augmented samples", "Training accuracy check"],
    senior: ["Explains RandAugment magnitude scaling", "White balance / realistic photometric ranges"],
    flags: ["Adds even more augmentation", "Blames the optimizer"],
    follow: ["How would you choose M systematically?", "What augmentations preserve color information?", "How do you handle camera white-balance differences?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 1,
    prompt: "Compare Cutout, Mixup and CutMix: what each does to the input and the label, and their typical effects.",
    model: `<ul>
<li><b>Cutout / random erasing:</b> zero (or randomize) a random square or rectangle; label unchanged. Forces the network to use multiple parts of the object; simple occlusion robustness. Risk: erasing the whole discriminative region leaves a label without evidence (label noise).</li>
<li><b>Mixup:</b> blend two whole images, \\(\\lambda x_A + (1-\\lambda)x_B\\), labels blended the same way, \\(\\lambda \\sim\\) Beta(α, α), α small (0.1–0.4). Smooths decision boundaries, reduces overconfidence, robustness to label noise; images are unnatural overlays; gains need long training.</li>
<li><b>CutMix:</b> replace a box of A with the same box of B; labels mixed by area (λ recomputed after clipping), α = 1. Every pixel is real; regularizes like Cutout but uses the erased area for information about another class; improved localization and robustness; the best of the three in its paper (ResNet-50 top-1 error 23.68 baseline → 22.93 Cutout, 22.58 Mixup, 21.40 CutMix, 300 epochs).</li>
</ul>
<p><b>In practice:</b> modern recipes apply Mixup or CutMix per batch (randomly switching) together with RandAugment and random erasing, plus label smoothing; for detection, CutMix-like Mosaic/copy-paste are preferred over Mixup.</p>`,
    must: ["Correct input and label treatment for each", "At least one effect/benefit per method", "Numbers or ranking from CutMix paper, or practical usage"],
    nice: ["Label noise risk of Cutout", "Area-adjusted λ"],
    senior: ["How recipes combine them", "Detection alternatives"],
    flags: ["Says CutMix keeps the original label", "Confuses Mixup with averaging predictions"],
    follow: ["Why are Mixup and CutMix alternated rather than combined in one image?", "How do they interact with label smoothing?", "What about Mixup for segmentation?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l04",
  setup() {
    Aug.init(); Mix.init();
    Course.onTheme(Mix.render);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
