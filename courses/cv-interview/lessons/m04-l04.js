/* Lesson 4.4 · Data augmentation */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };

/* theme colour of a CSS variable as [r, g, b] */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgba = (name, a) => { const [r, g, b] = rgbOf(name); return `rgba(${r},${g},${b},${a})`; };

/* seeded uniform random numbers */
function urng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; };

/* two scenes, painted with theme colours (they change with light/dark mode) */
function drawHouse(S) {
  const c = mkCanvas(S), g = c.getContext("2d"); g.scale(S / 256, S / 256);
  const disc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
  g.fillStyle = css("--accent-soft"); g.fillRect(0, 0, 256, 170);
  g.fillStyle = css("--hot"); disc(52, 48, 22);
  g.fillStyle = css("--surface"); [[150, 40, 16], [168, 34, 20], [188, 42, 15]].forEach(([x, y, r]) => disc(x, y, r));
  g.fillStyle = css("--good"); g.fillRect(0, 160, 256, 96);
  g.fillStyle = rgba("--ink", 0.18); g.fillRect(0, 210, 256, 46);
  g.fillStyle = css("--bad"); g.fillRect(118, 112, 84, 66);
  g.fillStyle = css("--ink"); g.beginPath(); g.moveTo(110, 114); g.lineTo(160, 76); g.lineTo(210, 114); g.closePath(); g.fill();
  g.fillStyle = css("--surface"); g.fillRect(150, 140, 20, 38); g.fillRect(128, 124, 14, 12); g.fillRect(178, 124, 14, 12);
  g.fillStyle = css("--hot"); g.fillRect(58, 130, 10, 46);
  g.fillStyle = css("--good"); disc(63, 118, 26); g.fillStyle = rgba("--ink", 0.3); disc(63, 118, 26);
  g.fillStyle = css("--hot"); for (let i = 0; i < 18; i++) disc(20 + i * 13, 216 + 10 * Math.sin(i * 1.7), 3);
  return c;
}
function drawBoat(S) {
  const c = mkCanvas(S), g = c.getContext("2d"); g.scale(S / 256, S / 256);
  g.fillStyle = css("--hot-soft"); g.fillRect(0, 0, 256, 150);
  g.fillStyle = css("--hot"); g.beginPath(); g.arc(196, 70, 26, 0, 2 * Math.PI); g.fill();
  g.fillStyle = css("--accent"); g.fillRect(0, 150, 256, 106);
  g.strokeStyle = rgba("--surface", 0.55); g.lineWidth = 2;
  for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(10 + i * 37, 190 + (i % 3) * 18); g.lineTo(34 + i * 37, 190 + (i % 3) * 18); g.stroke(); }
  g.fillStyle = css("--ink"); g.beginPath(); g.moveTo(60, 158); g.lineTo(170, 158); g.lineTo(150, 182); g.lineTo(78, 182); g.closePath(); g.fill();
  g.fillRect(112, 70, 5, 90);
  g.fillStyle = css("--surface"); g.beginPath(); g.moveTo(118, 74); g.lineTo(118, 150); g.lineTo(168, 150); g.closePath(); g.fill();
  g.fillStyle = css("--bad"); g.beginPath(); g.moveTo(110, 82); g.lineTo(110, 150); g.lineTo(72, 150); g.closePath(); g.fill();
  return c;
}

/* ================= augmentation playground ================= */
const Aug = (function () {
  const T = 128, K = 8, SRC = 256;
  const OPS = ["identity", "autocontrast", "equalize", "rotate", "solarize", "color", "posterize", "contrast", "brightness", "sharpness", "shear-x", "shear-y", "translate-x", "translate-y"];
  let mode = 0, raN = 2, erase = 0, seed = 1, src = null;
  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
  function pix(cv, fn) { const g = cv.getContext("2d"), d = g.getImageData(0, 0, cv.width, cv.height); fn(d.data, cv.width, cv.height); g.putImageData(d, 0, 0); return cv; }
  /* geometric op on a fresh canvas; uncovered pixels become 0 (black), torchvision's default fill */
  function geo(cv, fn) {
    const o = mkCanvas(T), g = o.getContext("2d"); g.save(); fn(g); g.drawImage(cv, 0, 0); g.restore();
    return pix(o, d => { for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] *= a; d[i + 1] *= a; d[i + 2] *= a; d[i + 3] = 255; } });
  }
  function blend(d, f, deg) { for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) d[i + q] = clamp(deg(i, q) + f * (d[i + q] - deg(i, q))); }
  const gray = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  function brightness(d, f) { blend(d, f, () => 0); }
  function contrast(d, f) { let m = 0; for (let i = 0; i < d.length; i += 4) m += gray(d, i); m /= d.length / 4; blend(d, f, () => m); }
  function color(d, f) { const gs = new Float32Array(d.length / 4); for (let i = 0; i < d.length; i += 4) gs[i / 4] = gray(d, i); blend(d, f, (i) => gs[i / 4]); }
  function sharpness(d, f, w, h) {
    const s = Float32Array.from(d);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let q = 0; q < 3; q++) {
      let v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v += (i || j ? 1 : 5) * d[((y + j) * w + x + i) * 4 + q];
      s[(y * w + x) * 4 + q] = v / 13;
    }
    blend(d, f, (i, q) => s[i + q]);
  }
  function autocontrast(d) { for (let q = 0; q < 3; q++) { let lo = 255, hi = 0; for (let i = q; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } if (hi > lo) for (let i = q; i < d.length; i += 4) d[i] = (d[i] - lo) * 255 / (hi - lo); } }
  function equalize(d) {
    for (let q = 0; q < 3; q++) {
      const hist = new Array(256).fill(0); for (let i = q; i < d.length; i += 4) hist[d[i]]++;
      const n = d.length / 4, cdf = []; let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; cdf.push(c); }
      const c0 = cdf.find(v => v > 0); if (n === c0) continue;
      for (let i = q; i < d.length; i += 4) d[i] = Math.round((cdf[d[i]] - c0) / (n - c0) * 255);
    }
  }
  function cropFlip(r, smin) {
    let w = SRC, h = SRC, x = 0, y = 0, ok = false;
    for (let k = 0; k < 10 && !ok; k++) {
      const s = smin + (1 - smin) * r(), ar = Math.exp(Math.log(3 / 4) + (Math.log(4 / 3) - Math.log(3 / 4)) * r());
      const cw = Math.round(Math.sqrt(s * ar) * SRC), ch = Math.round(Math.sqrt(s / ar) * SRC);
      if (cw > 0 && ch > 0 && cw <= SRC && ch <= SRC) { w = cw; h = ch; x = r() * (SRC - w); y = r() * (SRC - h); ok = true; }
    }
    const flip = r() < 0.5, o = mkCanvas(T), g = o.getContext("2d");
    if (flip) { g.translate(T, 0); g.scale(-1, 1); }
    g.drawImage(src, x, y, w, h, 0, 0, T, T);
    return { cv: o, area: w * h / (SRC * SRC), flip };
  }
  function applyOp(cv, op, m, sg, wide) {
    const mm = m / 30, f = 1 + sg * mm * (wide ? 0.99 : 0.9);
    switch (op) {
      case "rotate": { const deg = sg * mm * (wide ? 135 : 30); return { cv: geo(cv, g => { g.translate(T / 2, T / 2); g.rotate(deg * Math.PI / 180); g.translate(-T / 2, -T / 2); }), tag: `rotate ${Math.round(deg)}°` }; }
      case "shear-x": { const k = sg * mm * (wide ? 0.99 : 0.3); return { cv: geo(cv, g => { g.translate(T / 2, T / 2); g.transform(1, 0, k, 1, 0, 0); g.translate(-T / 2, -T / 2); }), tag: `shear-x ${k.toFixed(2)}` }; }
      case "shear-y": { const k = sg * mm * (wide ? 0.99 : 0.3); return { cv: geo(cv, g => { g.translate(T / 2, T / 2); g.transform(1, k, 0, 1, 0, 0); g.translate(-T / 2, -T / 2); }), tag: `shear-y ${k.toFixed(2)}` }; }
      case "translate-x": { const t = sg * mm * (wide ? 16 : 150 / 331 * T); return { cv: geo(cv, g => g.translate(t, 0)), tag: `translate-x ${Math.round(t)}px` }; }
      case "translate-y": { const t = sg * mm * (wide ? 16 : 150 / 331 * T); return { cv: geo(cv, g => g.translate(0, t)), tag: `translate-y ${Math.round(t)}px` }; }
      case "brightness": pix(cv, d => brightness(d, f)); return { cv, tag: `brightness ×${f.toFixed(2)}` };
      case "contrast": pix(cv, d => contrast(d, f)); return { cv, tag: `contrast ×${f.toFixed(2)}` };
      case "color": pix(cv, d => color(d, f)); return { cv, tag: `color ×${f.toFixed(2)}` };
      case "sharpness": pix(cv, (d, w, h) => sharpness(d, f, w, h)); return { cv, tag: `sharpness ×${f.toFixed(2)}` };
      case "solarize": { const th = 255 - 255 * mm; pix(cv, d => { for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) if (d[i + q] >= th) d[i + q] = 255 - d[i + q]; }); return { cv, tag: `solarize ≥${Math.round(th)}` }; }
      case "posterize": { const bits = 8 - Math.round(m / (30 / (wide ? 6 : 4))), sh = 8 - bits; pix(cv, d => { for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) d[i + q] = (d[i + q] >> sh) << sh; }); return { cv, tag: `posterize ${bits} bits` }; }
      case "autocontrast": pix(cv, autocontrast); return { cv, tag: "autocontrast" };
      case "equalize": pix(cv, equalize); return { cv, tag: "equalize" };
      default: return { cv, tag: "identity" };
    }
  }
  function sampleStd(r) {
    const smin = +$("#apgScale").value, R = +$("#apgRot").value, J = +$("#apgJit").value;
    let cf = cropFlip(r, smin), cv = cf.cv;
    const tags = [`crop ${(100 * cf.area).toFixed(0)}%`]; if (cf.flip) tags.push("flip");
    if (R > 0) { const ang = (2 * r() - 1) * R; cv = geo(cv, g => { g.translate(T / 2, T / 2); g.rotate(ang * Math.PI / 180); g.translate(-T / 2, -T / 2); }); tags.push(`rot ${ang.toFixed(0)}°`); }
    if (J > 0) { const b = 1 + (2 * r() - 1) * J, c = 1 + (2 * r() - 1) * J, s = 1 + (2 * r() - 1) * J; pix(cv, d => { brightness(d, b); contrast(d, c); color(d, s); }); tags.push(`b×${b.toFixed(2)}`); }
    if (erase === 1) {
      const cx = r() * T, cy = r() * T, hs = T / 8;
      pix(cv, d => { const m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) m[q] += d[i + q] / (d.length / 4);
        for (let y = Math.max(0, Math.round(cy - hs)); y < Math.min(T, Math.round(cy + hs)); y++) for (let x = Math.max(0, Math.round(cx - hs)); x < Math.min(T, Math.round(cx + hs)); x++) for (let q = 0; q < 3; q++) d[(y * T + x) * 4 + q] = m[q]; });
      tags.push("cutout");
    } else if (erase === 2 && r() < 0.5) {
      for (let k = 0; k < 10; k++) {
        const a = (0.02 + 0.38 * r()) * T * T, ar = Math.exp(Math.log(0.3) + (Math.log(1 / 0.3) - Math.log(0.3)) * r());
        const h = Math.round(Math.sqrt(a * ar)), w = Math.round(Math.sqrt(a / ar));
        if (w < T && h < T) { const x0 = Math.floor(r() * (T - w)), y0 = Math.floor(r() * (T - h)), rn = urng(Math.floor(r() * 1e9));
          pix(cv, d => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) for (let q = 0; q < 3; q++) d[(y * T + x) * 4 + q] = Math.floor(rn() * 256); });
          tags.push(`erase ${(100 * w * h / (T * T)).toFixed(0)}%`); break; }
      }
    }
    return { cv, tag: tags.join(" · ") };
  }
  function samplePolicy(r, ta) {
    let { cv } = cropFlip(r, 0.35);
    const used = [], n = ta ? 1 : raN;
    for (let k = 0; k < n; k++) {
      const op = OPS[Math.floor(r() * OPS.length)], sg = r() < 0.5 ? -1 : 1;
      const m = ta ? Math.floor(r() * 31) : +$("#apgM").value;
      const res = applyOp(cv, op, m, sg, ta); cv = res.cv; used.push(ta ? `${res.tag} (level ${m})` : res.tag);
    }
    return { cv, tag: used.join(" → ") };
  }
  function render() {
    src = drawHouse(SRC);
    $("#apgStd").hidden = mode !== 0; $("#apgRa").hidden = mode !== 1; $("#apgTaNote").hidden = mode !== 2;
    $("#apgScaleOut").textContent = (+$("#apgScale").value).toFixed(2); $("#apgRotOut").textContent = $("#apgRot").value + "°";
    $("#apgJitOut").textContent = (+$("#apgJit").value).toFixed(1); $("#apgMOut").textContent = $("#apgM").value;
    const r = urng(seed * 7919 + mode * 13), wrap = $("#apgTiles"); wrap.innerHTML = "";
    const add = (cv, tag, label) => { const f = document.createElement("figure"); cv.setAttribute("role", "img"); cv.setAttribute("aria-label", label); f.appendChild(cv); const fc = document.createElement("figcaption"); fc.className = "figcap"; fc.textContent = tag; f.appendChild(fc); wrap.appendChild(f); };
    const oc = mkCanvas(T); oc.getContext("2d").drawImage(src, 0, 0, T, T); add(oc, "original", "Original scene: a house, a tree and a garden");
    for (let k = 0; k < K - 1; k++) { const { cv, tag } = mode === 0 ? sampleStd(r) : samplePolicy(r, mode === 2); add(cv, tag, "Augmented sample: " + tag); }
  }
  function init() {
    segInit("apgMode", mode, v => { mode = v; render(); });
    segInit("apgN", raN, v => { raN = v; render(); });
    segInit("apgErase", erase, v => { erase = v; render(); });
    ["apgScale", "apgRot", "apgJit", "apgM"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#apgNew").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= FixRes: apparent object size ================= */
const Fix = (function () {
  const OBJ = 0.3;
  let ratio = 0.875;
  function render() {
    const Kt = +$("#fxrKt").value, s = +$("#fxrS").value, Ke = +$("#fxrKe").value;
    $("#fxrKtOut").textContent = Kt; $("#fxrSOut").textContent = s.toFixed(2); $("#fxrKeOut").textContent = Ke;
    const sm = Math.sqrt(s), F = s >= 1 ? 1 : 2 / 3 * (1 - sm ** 3) / (1 - s);
    const Kimg = Ke / ratio, c = OBJ * Kt, aMin = c, aMax = c / sm, test = OBJ * Kimg;
    const med = c / Math.sqrt((s + 1) / 2), Er = F * Kimg / Kt, match = Kt / F * ratio;
    const svg = $("#svgFxr"); svg.innerHTML = "";
    const x0 = 46, x1 = 660, y0 = 30, y1 = 200, xmax = Math.max(aMax, test) * 1.08;
    const X = (v) => x0 + v / xmax * (x1 - x0);
    const dens = (a) => 2 * c * c / ((1 - s) * a ** 3);
    const top = s >= 1 ? 1 : dens(aMin), Y = (p) => y1 - p / top * (y1 - y0);
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    const step = xmax > 400 ? 100 : xmax > 200 ? 50 : 25;
    for (let v = 0; v <= xmax; v += step) { svgEl("line", { x1: X(v), y1, x2: X(v), y2: y1 + 4, stroke: css("--line") }, svg); txt(svg, { x: X(v), y: y1 + 16, "text-anchor": "middle", class: "rs-n" }, v); }
    txt(svg, { x: x1, y: y1 + 32, "text-anchor": "end", class: "rs-n" }, "object side in pixels, as the network sees it");
    if (s < 1) {
      let d = `M${X(aMin).toFixed(1)} ${y1}`;
      for (let i = 0; i <= 120; i++) { const a = aMin + (aMax - aMin) * i / 120; d += ` L${X(a).toFixed(1)} ${Y(dens(a)).toFixed(1)}`; }
      d += ` L${X(aMax).toFixed(1)} ${y1} Z`;
      svgEl("path", { d, fill: css("--accent"), "fill-opacity": 0.25, stroke: css("--accent"), "stroke-width": 2 }, svg);
    } else svgEl("line", { x1: X(c), y1: y0, x2: X(c), y2: y1, stroke: css("--accent"), "stroke-width": 3 }, svg);
    svgEl("line", { x1: X(med), y1: y0 + 10, x2: X(med), y2: y1, stroke: css("--accent"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: X(med) + 4, y: y0 + 20, class: "rs-n" }, `train median ${Math.round(med)}`);
    svgEl("line", { x1: X(test), y1: y0 - 12, x2: X(test), y2: y1, stroke: css("--hot"), "stroke-width": 2.5 }, svg);
    txt(svg, { x: X(test) + (X(test) > 520 ? -4 : 4), y: y0 - 2, "text-anchor": X(test) > 520 ? "end" : "start", class: "rs-t" }, `test: ${Math.round(test)} px`);
    txt(svg, { x: x0, y: 14, class: "rs-t" }, "training crops (density)");
    $("#fxrRes").innerHTML = resHTML([
      ["Object at test time", `${Math.round(test)} px`, `image resized to ${Math.round(Kimg)}, centre crop ${Ke}`],
      ["Object in training crops", `median ${Math.round(med)} px`, s < 1 ? `from ${Math.round(aMin)} to ${Math.round(aMax)} px` : "no random crop: always " + Math.round(c) + " px"],
      ["E[r_test / r_train]", Er.toFixed(2), Er < 0.97 ? "objects look smaller at test time" : Er > 1.03 ? "objects look larger at test time" : "sizes match"],
      ["Test crop that matches", `${Math.round(match)} px`, `E[σ] = ${F.toFixed(3)}; resize to ${Math.round(Kt / F)}, crop ×${ratio}`]
    ]);
  }
  function init() {
    segInit("fxrR", ratio, v => { ratio = v; render(); });
    ["fxrKt", "fxrS", "fxrKe"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= Mixup / CutMix ================= */
const Mix = (function () {
  const S = 160;
  let mode = 0, cx = 0.6, cy = 0.4, sseed = 3;
  const lgam = (x) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += c[j] / ++y; return -tmp + Math.log(2.5066282746310005 * ser / x); };
  const betaPdf = (x, a) => Math.exp((a - 1) * Math.log(x) + (a - 1) * Math.log(1 - x) - (2 * lgam(a) - lgam(2 * a)));
  const simpson = (f, lo, hi, n) => { const h = (hi - lo) / n; let s = f(lo) + f(hi); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(lo + i * h); return s * h / 3; };
  function sampleBeta(a, r) {
    const gamma = (k) => { if (k < 1) return gamma(k + 1) * Math.pow(r(), 1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { let x, v; do { const u1 = r() || 1e-12, u2 = r(); x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = r(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; } };
    const x = gamma(a), y = gamma(a); return x / (x + y);
  }
  function render() {
    const A = drawHouse(S), B = drawBoat(S);
    const ga = $("#amxA0").getContext("2d"), gb = $("#amxB0").getContext("2d"); ga.clearRect(0, 0, S, S); gb.clearRect(0, 0, S, S); ga.drawImage(A, 0, 0); gb.drawImage(B, 0, 0);
    const lam = +$("#amxL").value, al = +$("#amxA").value;
    $("#amxLOut").textContent = lam.toFixed(2); $("#amxAOut").textContent = al.toFixed(1);
    const g = $("#amxOut").getContext("2d");
    let eff = lam, box = null;
    g.clearRect(0, 0, S, S); g.globalAlpha = 1; g.drawImage(A, 0, 0);
    if (mode === 0) { g.globalAlpha = 1 - lam; g.drawImage(B, 0, 0); g.globalAlpha = 1; }
    else {
      const rw = S * Math.sqrt(1 - lam);
      const x1 = Math.max(0, cx * S - rw / 2), y1 = Math.max(0, cy * S - rw / 2), x2 = Math.min(S, cx * S + rw / 2), y2 = Math.min(S, cy * S + rw / 2);
      if (x2 > x1 && y2 > y1) g.drawImage(B, x1, y1, x2 - x1, y2 - y1, x1, y1, x2 - x1, y2 - y1);
      eff = 1 - Math.max(0, x2 - x1) * Math.max(0, y2 - y1) / (S * S);
      box = [x1, y1, x2, y2];
      g.strokeStyle = css("--ink"); g.setLineDash([4, 3]); g.lineWidth = 1.5; if (x2 - x1 > 1 && y2 - y1 > 1) g.strokeRect(x1 + 0.5, y1 + 0.5, x2 - x1 - 1, y2 - y1 - 1); g.setLineDash([]);
    }
    const svg = $("#svgAmx"); svg.innerHTML = "";
    txt(svg, { x: 4, y: 12, class: "ks-t" }, "soft target");
    [["house", eff, css("--accent")], ["boat", 1 - eff, css("--hot")]].forEach(([n, v, c], k) => {
      const y = 22 + k * 28;
      txt(svg, { x: 4, y: y + 13 }, n);
      svgEl("rect", { x: 46, y, width: 136, height: 18, rx: 3, fill: css("--sunk") }, svg);
      svgEl("rect", { x: 46, y, width: 136 * v, height: 18, rx: 3, fill: c }, svg);
      txt(svg, { x: 186, y: y + 13 }, v.toFixed(2));
    });
    txt(svg, { x: 4, y: 102, class: "ks-t" }, `Beta(${al.toFixed(1)}, ${al.toFixed(1)}) density`);
    const x0 = 10, x1 = 220, y0 = 110, y1 = 188; let d = "", ymax = 0; const pts = [];
    for (let i = 1; i < 100; i++) { const x = i / 100, v = betaPdf(x, al); pts.push([x, v]); ymax = Math.max(ymax, Math.min(v, 6)); }
    pts.forEach(([x, v], i) => { d += (i ? "L" : "M") + (x0 + x * (x1 - x0)).toFixed(1) + " " + (y1 - Math.min(v, 6) / Math.max(ymax, 1.2) * (y1 - y0)).toFixed(1); });
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    svgEl("line", { x1: x0 + lam * (x1 - x0), y1: y0, x2: x0 + lam * (x1 - x0), y2: y1, stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: x0, y: y1 + 11 }, "0"); txt(svg, { x: x1, y: y1 + 11, "text-anchor": "end" }, "1");
    $("#amxInfo").innerHTML = mode === 0
      ? `Mixup: pixels = <b>${lam.toFixed(2)}</b>·A + <b>${(1 - lam).toFixed(2)}</b>·B · target: house ${lam.toFixed(2)}, boat ${(1 - lam).toFixed(2)} · loss = ${lam.toFixed(2)}·CE(house) + ${(1 - lam).toFixed(2)}·CE(boat)`
      : `CutMix: box ${Math.round(box[2] - box[0])}×${Math.round(box[3] - box[1])} px of a ${S}×${S} image (requested ${Math.round(S * Math.sqrt(1 - lam))}×${Math.round(S * Math.sqrt(1 - lam))}) · requested λ = ${lam.toFixed(2)}, area-adjusted λ = <b>${eff.toFixed(2)}</b> after clipping`;
    const mid = simpson(x => betaPdf(x, al), 0.1, 0.9, 2000), t = Math.sqrt(1 - lam), fr = (1 - t / 4) ** 2;
    $("#amxRes").innerHTML = resHTML([
      ["Mixes with 0.1 < λ < 0.9", (100 * mid).toFixed(0) + "%", `under Beta(${al.toFixed(1)}, ${al.toFixed(1)}); the rest are > 90% one image`],
      ["CutMix box actually pasted, on average", (100 * fr).toFixed(0) + "%", `of the requested ${(100 * (1 - lam)).toFixed(0)}% of the area at λ = ${lam.toFixed(2)}: B covers ${(100 * (1 - lam) * fr).toFixed(0)}%`]
    ]);
  }
  function init() {
    segInit("amxMode", mode, v => { mode = v; render(); });
    ["amxL", "amxA"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#amxS").addEventListener("click", () => { const r = urng(++sseed * 104729); $("#amxL").value = sampleBeta(+$("#amxA").value, r).toFixed(2); cx = r(); cy = r(); render(); });
    render();
  }
  return { init, render };
})();

/* ================= boxes under rotation and cropping ================= */
const Box = (function () {
  const W = 400, H = 260, OX = 10, OY = 10, CXo = 200, CYo = 140, CW = 190, RC = [W / 2, H / 2];
  const CAR = [[-80, 20], [-80, 0], [-70, -6], [-40, -10], [-22, -32], [28, -32], [48, -10], [74, -6], [80, 4], [80, 20], [56, 20], [52, 30], [38, 32], [24, 30], [20, 20], [-20, 20], [-24, 30], [-38, 32], [-52, 30], [-56, 20]].map(([x, y]) => [x + CXo, y + CYo]);
  let mode = 0;
  const bb = (P) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
  const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const iou = (a, b) => { const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = w * h; return i / (area(a) + area(b) - i); };
  const rot = (P, t) => P.map(([x, y]) => { const dx = x - RC[0], dy = y - RC[1]; return [RC[0] + dx * Math.cos(t) - dy * Math.sin(t), RC[1] + dx * Math.sin(t) + dy * Math.cos(t)]; });
  const polyArea = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length]; s += a * d - b * c; } return Math.abs(s) / 2; };
  function clipX(P, xl, xr) {
    const cut = (Q, inside, inter) => { const out = []; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], pi = inside(p), qi = inside(q); if (pi) out.push(p); if (pi !== qi) out.push(inter(p, q)); } return out; };
    const at = (x) => (p, q) => [x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])];
    return cut(cut(P, p => p[0] >= xl, at(xl)), p => p[0] <= xr, at(xr));
  }
  const pts = (P) => P.map(([x, y]) => `${(x + OX).toFixed(1)},${(y + OY).toFixed(1)}`).join(" ");
  const rect = (svg, b, col, extra) => svgEl("rect", Object.assign({ x: b[0] + OX, y: b[1] + OY, width: Math.max(0, b[2] - b[0]), height: Math.max(0, b[3] - b[1]), fill: "none", stroke: col, "stroke-width": 2 }, extra || {}), svg);
  function render() {
    $("#bxtRotCtl").hidden = mode !== 0; $("#bxtCropCtl").hidden = mode !== 1; $("#bxtVisCtl").hidden = mode !== 1;
    const svg = $("#svgBxt"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), good = css("--good"), bad = css("--bad"), acc = css("--accent");
    svgEl("rect", { x: OX, y: OY, width: W, height: H, fill: css("--sunk"), stroke: css("--line") }, svg);
    const b0 = bb(CAR);
    if (mode === 0) {
      const deg = +$("#bxtA").value, t = deg * Math.PI / 180; $("#bxtAOut").textContent = deg + "°";
      const car = rot(CAR, t), tight = bb(car);
      const corners = rot([[b0[0], b0[1]], [b0[2], b0[1]], [b0[2], b0[3]], [b0[0], b0[3]]], t), cb = bb(corners);
      const a = (b0[2] - b0[0]) / 2, b = (b0[3] - b0[1]) / 2, [ecx, ecy] = rot([[(b0[0] + b0[2]) / 2, (b0[1] + b0[3]) / 2]], t)[0];
      const ew = Math.sqrt(a * a * Math.cos(t) ** 2 + b * b * Math.sin(t) ** 2), eh = Math.sqrt(a * a * Math.sin(t) ** 2 + b * b * Math.cos(t) ** 2), eb = [ecx - ew, ecy - eh, ecx + ew, ecy + eh];
      svgEl("polygon", { points: pts(car), fill: mut, "fill-opacity": 0.45, stroke: ink, "stroke-width": 1 }, svg);
      svgEl("polygon", { points: pts(corners), fill: "none", stroke: mut, "stroke-dasharray": "4 3" }, svg);
      svgEl("ellipse", { cx: ecx + OX, cy: ecy + OY, rx: a, ry: b, transform: `rotate(${deg} ${ecx + OX} ${ecy + OY})`, fill: "none", stroke: acc, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
      rect(svg, cb, bad); rect(svg, eb, acc); rect(svg, tight, good, { "stroke-dasharray": "6 3" });
      $("#bxtLeg").innerHTML = [["corners of the old box", bad], ["ellipse estimate", acc], ["from mask (true)", good], ["rotated old box", mut]].map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
      $("#bxtRes").innerHTML = resHTML([
        ["Corner box", `×${(area(cb) / area(tight)).toFixed(2)} area`, `IoU with true box ${iou(cb, tight).toFixed(2)} · ×${(area(cb) / area(b0)).toFixed(2)} the original box`],
        ["Ellipse box", `×${(area(eb) / area(tight)).toFixed(2)} area`, `IoU with true box ${iou(eb, tight).toFixed(2)}`],
        ["True box from mask", `${Math.round(tight[2] - tight[0])}×${Math.round(tight[3] - tight[1])}`, `the original box is ${b0[2] - b0[0]}×${b0[3] - b0[1]}`]
      ]);
    } else {
      const C = +$("#bxtC").value, v = +$("#bxtV").value; $("#bxtCOut").textContent = C; $("#bxtVOut").textContent = v.toFixed(2);
      const xl = C, xr = Math.min(W, C + CW);
      svgEl("polygon", { points: pts(CAR), fill: mut, "fill-opacity": 0.45, stroke: ink, "stroke-width": 1 }, svg);
      svgEl("rect", { x: OX, y: OY, width: xl, height: H, fill: css("--bg"), "fill-opacity": 0.7 }, svg);
      if (xr < W) svgEl("rect", { x: OX + xr, y: OY, width: W - xr, height: H, fill: css("--bg"), "fill-opacity": 0.7 }, svg);
      svgEl("rect", { x: OX + xl, y: OY, width: xr - xl, height: H, fill: "none", stroke: acc, "stroke-width": 2.5 }, svg);
      txt(svg, { x: OX + xl + 4, y: OY + 14, class: "rs-n" }, "crop window");
      const cb = [Math.max(b0[0], xl), b0[1], Math.min(b0[2], xr), b0[3]], vis = area(cb) / area(b0);
      const cp = clipX(CAR, xl, xr), mvis = cp.length > 2 ? polyArea(cp) / polyArea(CAR) : 0, mb = cp.length > 2 ? bb(cp) : null;
      const keep = vis >= v && vis > 0;
      rect(svg, b0, mut, { "stroke-dasharray": "3 3", "stroke-width": 1 });
      if (vis > 0) rect(svg, cb, keep ? good : bad, keep ? {} : { "stroke-dasharray": "6 4" });
      $("#bxtLeg").innerHTML = [["box kept", good], ["box dropped", bad], ["original box", mut], ["crop window", acc]].map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
      $("#bxtRes").innerHTML = resHTML([
        ["Visible fraction of the box", vis.toFixed(2), keep ? `≥ ${v.toFixed(2)}: kept, clipped to ${Math.round(cb[2] - cb[0])}×${Math.round(cb[3] - cb[1])}` : vis > 0 ? `< ${v.toFixed(2)}: dropped, though part of the car is in the image` : "the car is outside the crop"],
        ["Visible fraction of the mask", mvis.toFixed(2), mb ? `tight box from the clipped mask: ${Math.round(mb[2] - mb[0])}×${Math.round(mb[3] - mb[1])}` : "nothing visible"]
      ]);
    }
  }
  function init() {
    segInit("bxtMode", mode, v => { mode = v; render(); });
    ["bxtA", "bxtC", "bxtV"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["RandomResizedCrop", "Area uniform in 8–100%, aspect ratio log-uniform in 3/4–4/3, 10 tries then a centre crop, resize to 224. Median crop 54% of the area. Raise the lower bound for small objects or small data."],
  ["Why augmentation works", "A prior about invariances written as data; vicinal risk minimization (Chapelle 2000). Input noise on a linear model = L2 penalty σ²‖w‖². Valid only if the label is preserved."],
  ["FixRes", "Crops magnify objects: E[r_test/r_train] = E[σ]·256/224 ≈ 0.71·1.14 ≈ 0.80. ResNet-50 train 224: test 224 77.0%, test 288 78.4%, + BN/classifier fine-tune at 384: 79.0%. Train 128, test 224: 77.1%."],
  ["Cutout / Random Erasing", "Cutout: fixed square, mean fill, centre anywhere (CIFAR-10 16×16; WRN 3.87 → 3.08%). Random Erasing: p 0.5, 2–40% area, aspect 0.3–3.3, random values. Contiguous, because neighbours are redundant."],
  ["Mixup", "x̃ = λx_A + (1−λ)x_B, same for labels, λ ~ Beta(α, α), α 0.1–0.4 on ImageNet. Loss = λ·CE(y_A) + (1−λ)·CE(y_B). ResNet-50 200 epochs 23.6 → 22.1% error; 90 epochs only 23.5 → 23.3."],
  ["CutMix", "Box sides W√(1−λ), H√(1−λ), uniform centre, λ recomputed from the clipped area; α = 1. ResNet-50 300 epochs: 23.68 baseline, 22.93 Cutout, 22.58 Mixup, 21.40 CutMix. Better localization and OOD detection."],
  ["Mixup and calibration", "Mixed labels give a finite optimum on ambiguous inputs: less overconfidence. Gain comes from label mixing. Small α helps ECE (CIFAR-100 0.049 → 0.035); α = 1 overshoots into underconfidence (0.091)."],
  ["AutoAugment", "16 ops × 10 magnitudes × 11 probabilities; 5 sub-policies of 2 ops: ≈ 2.9·10³² policies. RL controller, ~15,000 policies on reduced data, ~5,000 GPU hours (CIFAR-10). ResNet-50 76.3 → 77.6%."],
  ["RandAugment / TrivialAugment", "RA: N random ops of 14, one magnitude M (ResNet-50 N = 2, M = 9; EfficientNet-B7 M = 28), 77.6% like AA. TA: one op, random strength of 31, no settings; ResNet-50 78.07%."],
  ["Strength vs model and data", "Best magnitude grows with model size, schedule length and (RA) training-set size; small models underfit with strong aug (YOLOX-Nano weaker aug: 24.0 → 25.3 AP). Check training accuracy."],
  ["Detection augmentation", "Transform boxes, masks, keypoints with the image (swap left/right keypoints on flips). Large scale jitter 0.1–2.0. Mosaic: 4 images. Copy-Paste: +6.9 box AP at 10% of COCO. Rotated boxes inflate: 1 + (w²+h²)/(2wh)·|sin 2θ|."],
  ["Test-time augmentation", "Average over views: ResNet-50, 30 views 75.78 → 76.91%. Var = ρσ² + (1−ρ)σ²/K: correlated views saturate fast, cost is linear. Use training-distribution transforms only."]
];

/* ================= questions ================= */
const QS = [
  { id: "rrc", type: "single", diff: 1,
    stem: "<p>What does torchvision's <code>RandomResizedCrop(224)</code> sample with its default arguments?</p>",
    options: [
      ["A fixed 224×224 centre crop", "That is <code>CenterCrop</code>, the test-time transform."],
      ["A rectangle with a uniformly random 8–100% of the image area and a log-uniform aspect ratio between 3/4 and 4/3, resized to 224×224", "Correct. Up to 10 tries for a rectangle that fits, then a centre crop."],
      ["A 224×224 crop from the image resized to 256×256, as in AlexNet", "That is <code>Resize</code> plus <code>RandomCrop</code>, a weaker scale augmentation."],
      ["A random rotation and rescale between 0.5 and 2", "No rotation; the scale range is in area, 0.08 to 1."]
    ], correct: [1],
    explain: "<p>Defaults <code>scale=(0.08, 1.0)</code>, <code>ratio=(3/4, 4/3)</code>. The scheme comes from GoogLeNet's training (lesson 3.2).</p>" },
  { id: "flip", type: "multi", diff: 1,
    stem: "<p>For which tasks is a random horizontal flip, with the label unchanged, likely to hurt? Select all that apply.</p>",
    options: [
      ["Reading text in scanned documents", "Hurts: mirrored text is not text, and \"b\" becomes \"d\"."],
      ["Classifying chest X-rays where the side of a finding is part of the label", "Hurts: the heart is on the left; the flipped image shows mirrored anatomy and the finding on the wrong side."],
      ["Classifying dog breeds in photos", "Fine: a mirrored dog is the same breed, and mirrored photos are as likely as the originals."],
      ["Classifying road signs that include left/right arrows", "Hurts: \"turn left\" flipped is \"turn right\"."]
    ], correct: [0, 1, 3],
    explain: "<p>An augmentation is valid only if \\(y(T(x)) = y(x)\\). For segmentation of a lesion, flipping image and mask together is fine (equivariance), which is why nnU-Net mirrors.</p>" },
  { id: "fix", type: "numeric", diff: 2,
    stem: "<p>A network is trained at 224 with RandomResizedCrop (area 8–100%, so \\(\\mathbb{E}[\\sigma] = 0.708\\)). At test time the image is resized and centre-cropped with ratio 0.875. Which test crop size makes the expected ratio of apparent object sizes equal to 1, according to the FixRes formula? Round to whole pixels.</p>",
    answer: 277, tol: 3, unit: "px",
    mistakes: { 316: "That is the resized image size \\(224/0.708\\). The centre crop is 0.875 of it.", 256: "That is the standard test resize, which gives a ratio of about 0.81, not 1.", 288: "288 is the best resolution the paper found empirically among those it tested; the formula gives about 277.", 196: "You multiplied by 0.875 twice or used \\(224 \\cdot 0.875\\); solve \\(0.708 \\cdot K^{\\text{image}}/224 = 1\\)." },
    explain: "<p>\\(K^{\\text{image}} = 224/0.708 = 316\\); crop \\(= 0.875 \\cdot 316 \\approx 277\\). The paper's best test resolution for ResNet-50 without fine-tuning was 288 (78.4% against 77.0% at 224).</p>" },
  { id: "adj", type: "numeric", diff: 2,
    stem: "<p>CutMix on a 224×224 image requests λ = 0.75, so a 112×112 box. The box centre lands near the border and only 112×56 pixels of image B are pasted. What label weight λ does image A get after the area adjustment? Three decimals.</p>",
    answer: 0.875, tol: 0.001, unit: "",
    mistakes: { 0.75: "That is the requested λ. Recompute it from the pasted area: \\(1 - 6{,}272/50{,}176\\).", 0.125: "That is image B's share, \\(1 - \\lambda\\).", 0.5: "The box side is halved, not the whole area; the pasted area is 12.5% of the image." },
    explain: "<p>\\(1 - (112 \\cdot 56)/(224 \\cdot 224) = 1 - 0.125 = 0.875\\). Keeping 0.75 would claim 25% boat when only 12.5% is visible: label noise.</p>" },
  { id: "beta", type: "single", diff: 1,
    stem: "<p>Mixup samples \\(\\lambda \\sim\\) Beta(α, α). What happens with α = 0.2, a typical ImageNet value?</p>",
    options: [
      ["λ is almost always close to 0.5, so every image is a half-half blend.", "That is large α (for example α = 8)."],
      ["λ is usually close to 0 or 1: about two thirds of mixed images are more than 90% one image.", "Correct. The density is U-shaped; \\(P(0.1 \\lt \\lambda \\lt 0.9) \\approx 0.33\\)."],
      ["λ is uniform on [0, 1].", "That is α = 1, CutMix's default."],
      ["λ is always exactly 0 or 1, so Mixup does nothing.", "Close to, not exactly; the mild blends are what regularize."]
    ], correct: [1],
    explain: "<p>Most training inputs stay close to real images, which is why small α does not make the network underfit while larger α can.</p>" },
  { id: "cut", type: "single", diff: 2,
    stem: "<p>Why do Cutout and Random Erasing remove a contiguous rectangle instead of the same number of randomly chosen pixels?</p>",
    options: [
      ["A rectangle is cheaper to compute.", "Both are trivially cheap; that is not the reason."],
      ["Neighbouring pixels carry nearly the same information, so isolated missing pixels are filled in by the first convolution; a rectangle removes a whole part of the object and forces the network to use the other parts and the context.", "Correct. The same reason DropBlock beats dropout on feature maps (lesson 4.1)."],
      ["Random pixels would change the label.", "Scattered missing pixels hardly change anything, which is exactly the problem."],
      ["Rectangles keep BatchNorm statistics unchanged and pixels do not.", "The fill value (mean or zero after normalization) is what keeps statistics stable, for both."]
    ], correct: [1],
    explain: "<p>The Cutout authors call it dropout on the input with a spatial prior. On CIFAR-10 a 16×16 square cut a WideResNet's error from 3.87% to 3.08%.</p>" },
  { id: "mixcal", type: "multi", diff: 3,
    stem: "<p>Which statements about Mixup and calibration are supported by the evidence in this lesson? Select all that apply.</p>",
    options: [
      ["The calibration benefit comes mainly from mixing the labels; mixing only the inputs did not give it.", "True (Thulasidasan et al., 2019)."],
      ["Larger α always improves calibration further.", "False. With α = 1, ECE was worse than without Mixup (CIFAR-100 0.091 against 0.049): the model becomes underconfident."],
      ["In the CutMix paper's out-of-distribution test, a Mixup model was worse than the baseline at flagging unfamiliar images by its confidence.", "True: AUROC 49.3% against 87.3% for the baseline and 94.4% for CutMix."],
      ["Temperature scaling after training can correct over- or underconfidence without changing the argmax.", "True. Dividing all logits by one positive constant keeps their order (lesson 4.6)."]
    ], correct: [0, 2, 3],
    explain: "<p>Measure ECE after adding Mixup, and refit a temperature if needed.</p>" },
  { id: "auto", type: "single", diff: 2,
    stem: "<p>Why did RandAugment, with no search, match AutoAugment's searched policy?</p>",
    options: [
      ["RandAugment uses many more operations.", "It uses 14, fewer than AutoAugment's 16."],
      ["AutoAugment's search ran on small proxy models and data, whose best strength differs from the target's; what mattered most was the overall strength, which RandAugment tunes directly as one number M on the real model.", "Correct. The best magnitude grows with model and data size."],
      ["AutoAugment's policies were found to be label-destroying.", "They helped: ResNet-50 76.3 → 77.6%."],
      ["RandAugment trains for more epochs.", "The comparisons used the same training setups."]
    ], correct: [1],
    explain: "<p>TrivialAugment then showed that even M can be replaced by random strengths per image (ResNet-50 78.07%).</p>" },
  { id: "small", type: "single", diff: 3,
    stem: "<p>A ResNet-18 trained for 30 epochs on 8,000 images gets 92% training and 85% validation accuracy. After adding RandAugment with M = 15, it gets 84% training and 83% validation accuracy. What is the most likely reading?</p>",
    options: [
      ["The model is overfitting more; add more augmentation.", "Training accuracy fell 8 points: the model fits the data less well, the opposite of overfitting."],
      ["The augmentation is too strong for this model and schedule: it now underfits. Lower M (or N), train longer, and check that no operation destroys the label.", "Correct. Strength should scale with capacity and schedule; YOLOX made the same call for its small models."],
      ["RandAugment is incompatible with ResNets.", "ResNet-50 gains 1.3 points with it on ImageNet."],
      ["The validation set must be augmented too.", "Validation uses a fixed deterministic transform."]
    ], correct: [1],
    explain: "<p>Read both numbers: if training and validation accuracy drop together, augmentation is too strong; if the gap stays large, there is room for more.</p>" },
  { id: "rot", type: "numeric", diff: 3,
    stem: "<p>A square ground-truth box is rotated by 30° and replaced by the axis-aligned box around its rotated corners. By what factor does the box area grow? Two decimals.</p>",
    answer: 1.87, tol: 0.01, unit: "×",
    mistakes: { 2: "That is the maximum, at 45°.", 1.5: "That is 15°: \\(1 + \\sin 30°\\).", 1.37: "That is the growth of each side, \\(\\cos 30° + \\sin 30°\\); the area grows by its square.", 1: "That is the ellipse estimate for a square (a circle does not grow), not the corner method." },
    explain: "<p>\\((|\\cos\\theta| + |\\sin\\theta|)^2 = 1 + |\\sin 2\\theta| = 1 + 0.866 = 1.87\\) (M5). The object did not grow, so most of the extra area is background.</p>" },
  { id: "code", type: "code", diff: 1,
    stem: "<p>Validation accuracy changes by tenths of a point between two evaluations of the same checkpoint, and is lower than expected. What is wrong?</p><pre><code>train_tf = T.Compose([T.RandomResizedCrop(224), T.RandomHorizontalFlip(),\n                      T.ToTensor(), T.Normalize(mean, std)])\nval_ds = ImageFolder(\"val/\", transform=train_tf)</code></pre>",
    options: [
      ["<code>Normalize</code> should come before <code>ToTensor</code>.", "<code>Normalize</code> works on tensors, so the order is right."],
      ["The validation set uses the random training transform; it needs a deterministic one: <code>Resize(256)</code>, <code>CenterCrop(224)</code>, <code>ToTensor</code>, <code>Normalize</code>.", "Correct. Random 8% crops make validation noisy and pessimistic."],
      ["<code>RandomHorizontalFlip</code> needs <code>p=1</code>.", "That would flip every image, which is pointless."],
      ["<code>ImageFolder</code> cannot take a transform.", "It can."]
    ], correct: [1],
    explain: "<p>Evaluation must be deterministic, except for deliberate test-time augmentation.</p>" },
  { id: "det", type: "multi", diff: 2,
    stem: "<p>Which statements about augmenting detection and keypoint data are true? Select all that apply.</p>",
    options: [
      ["A horizontal flip must mirror box x-coordinates and swap left/right keypoint names.", "True: the left eye of a mirrored face is drawn where the right eye was."],
      ["Colour jitter leaves boxes unchanged.", "True: photometric changes do not move anything."],
      ["Rotating by 90° keeps boxes exact, while 30° inflates them.", "True: at multiples of 90° the factor \\(1 + \\tfrac{w^2+h^2}{2wh}|\\sin 2\\theta|\\) is 1."],
      ["Mosaic should stay on until the last epoch, so the model never sees easy images.", "False: YOLOX switches Mosaic and MixUp off for the last 15 epochs so training ends on images like the test images."]
    ], correct: [0, 1, 2],
    explain: "<p>Geometric augmentations must be applied to labels equivariantly; augmentations that do not look like test data are best turned off near the end.</p>" },
  { id: "tta", type: "numeric", diff: 3,
    stem: "<p>Test-time augmentation averages K views. Each view's error has variance σ², and two views' errors have correlation ρ = 0.75. With K = 4 views, what fraction of σ² is the variance of the averaged prediction? Three decimals.</p>",
    answer: 0.8125, tol: 0.002, unit: "× σ²",
    mistakes: { 0.25: "That is \\(1/K\\), which assumes independent views (ρ = 0).", 0.75: "That is the limit for infinitely many views, ρσ².", 0.1875: "That is only the second term; add ρσ²." },
    explain: "<p>\\(\\rho + (1-\\rho)/K = 0.75 + 0.0625 = 0.8125\\): four times the compute for a 19% reduction in variance, and never below 0.75.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["Elastic distortions for handwritten digits (Simard et al.)", "AlexNet's random crops and PCA colour shifts", "Mixup", "AutoAugment", "RandAugment", "TrivialAugment"],
    start: [3, 5, 0, 2, 4, 1],
    explain: "<p>2003 → 2012 → 2017 → 2018 → 2019 → 2021.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "design", code: "S", label: "System design", diff: 2,
    prompt: "Design the augmentation pipeline for a classifier that finds defects on photos of circuit boards, taken by a fixed overhead camera on a production line. Justify each choice, say what you leave out, and how you would validate the pipeline.",
    model: `<p><b>Start from deployment:</b> fixed camera and height, controlled lighting with some drift, boards in roughly the same position but possibly rotated by 180° or shifted; defects are small (scratches, missing components, solder bridges) and some classes are rare.</p>
<p><b>Include:</b></p>
<ul>
<li><b>Small translations; 180° rotations and flips</b> only where the defect classes are symmetric (a solder bridge is a bridge when mirrored). Exclude them for classes defined by orientation (polarized components). 90° rotations keep any boxes exact.</li>
<li><b>Mild scale jitter</b> (a few percent) for small camera-height differences. <b>No aggressive RandomResizedCrop:</b> an 8% crop can remove a small defect and turn a "defect" image into an unlabelled "good" one.</li>
<li><b>Photometric changes within the measured drift:</b> brightness, contrast and gamma ranges taken from real production images; slight blur and sensor noise; JPEG compression if images are compressed in production.</li>
<li><b>Copy-Paste of real defect patches</b> onto good boards to multiply rare defect types, with masks if available. It helps most when data is scarce (+6.9 box AP at 10% of COCO in the Copy-Paste paper).</li>
</ul>
<p><b>Leave out:</b> strong colour jitter if colour identifies components or defects (burn marks); large-angle rotations (the camera is fixed and they inflate boxes); Mixup (a defect at 30% opacity is not a real image or a real label); heavy erasing that can hide the defect.</p>
<p><b>Validate:</b> look at a grid of augmented images with their labels; ablate each augmentation; report per-defect recall at a fixed false-alarm rate on held-out boards from other production days and lines, not only average accuracy; re-check after a camera or lighting change.</p>`,
    must: ["Derives augmentations from deployment conditions", "Avoids transforms that remove or alter small defects (aggressive crops, heavy erasing)", "Photometric ranges taken from real variation"],
    nice: ["Copy-Paste of defects for rare classes", "Orientation-defined classes handled separately"],
    senior: ["Validation by ablation and per-class recall on data from other days or lines", "Explicitly justifies exclusions (Mixup, crops, large rotations)"],
    flags: ["Copies the ImageNet pipeline unchanged", "Uses RandomResizedCrop with scale 0.08 for small defects"],
    follow: ["How would you check that augmentation does not create label noise?", "How would you synthesize realistic defects?", "What changes if the camera is replaced by a different model?"] },
  { id: "mixwhy", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain why Mixup and CutMix work as regularizers, how they differ, and what they do to calibration.",
    model: `<p><b>Mixup:</b> \\(\\tilde x = \\lambda x_A + (1-\\lambda)x_B\\), \\(\\tilde y = \\lambda y_A + (1-\\lambda)y_B\\), \\(\\lambda \\sim\\) Beta(α, α), α 0.1–0.4 on ImageNet. <b>CutMix:</b> paste a box with area \\(1-\\lambda\\) of B into A, recompute λ from the clipped area, α = 1.</p>
<p><b>Why they regularize.</b></p>
<ul>
<li><b>Vicinal risk:</b> each training point is replaced by a distribution of neighbours built from pairs of examples, so the network is trained between examples, not only at them.</li>
<li><b>Smooth decisions (Mixup):</b> the target changes linearly along the line between two images, so the decision cannot jump abruptly between training points.</li>
<li><b>Finite optimum:</b> cross-entropy is linear in the target, so the loss is \\(\\lambda\\,\\text{CE}(y_A) + (1-\\lambda)\\,\\text{CE}(y_B)\\), minimized by predicting λ and 1 − λ: no reward for infinite logits on mixed inputs.</li>
<li><b>Partial evidence (CutMix):</b> the network must recognize each class from the region it occupies, like Cutout but with the erased area used for another labelled object.</li>
</ul>
<p><b>Differences.</b> Mixup images are unnatural double exposures; CutMix keeps every pixel real, improves localization (ResNet-50 CUB localization 49.3% with Mixup against 54.8% with CutMix) and was better on ImageNet in its paper (21.40% against 22.58% top-1 error at 300 epochs). Mixup made out-of-distribution detection by confidence much worse in the same paper; CutMix improved it. Recipes alternate them per batch (DeiT: removing both costs 6 points).</p>
<p><b>Calibration.</b> Mixed labels reduce overconfidence; the benefit comes from the label mixing (Thulasidasan et al.). Small α improved ECE (CIFAR-100 0.049 → 0.035); α = 1 made it worse (0.091) through underconfidence. Measure ECE and refit a temperature.</p>
<p><b>Costs.</b> Gains need long schedules (ResNet-50: +0.2 points at 90 epochs, +1.5 at 200). They are harmful where a blend or a collage has no meaningful label, such as counting, small-defect detection or regression.</p>`,
    must: ["Both formulas, including label mixing and how λ is sampled", "At least two mechanisms (vicinal risk, smooth decisions, finite optimum, partial evidence)", "Calibration effect with the direction of the risk"],
    nice: ["CutMix's area recomputation", "Schedule-length dependence with numbers"],
    senior: ["Underconfidence at large α, and temperature scaling as the fix", "When not to use them (counting, regression, small objects)"],
    flags: ["Mixes images but not labels", "Claims Mixup always improves calibration"],
    follow: ["Why recompute λ in CutMix?", "Why alternate Mixup and CutMix instead of applying both?", "How do they interact with label smoothing?"] },
  { id: "ripe", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After adding RandAugment (N = 2, M = 15) and colour jitter to a fruit-ripeness classifier (ResNet-18, 30 epochs, 8,000 images), validation accuracy dropped by 4 points. What is going on, and how do you fix it?",
    model: `<p><b>Two likely causes.</b></p>
<ul>
<li><b>Label-destroying operations.</b> Ripeness is mostly colour. Colour jitter and RandAugment's colour, solarize, posterize, equalize and auto-contrast operations change exactly that signal; the network is trained to ignore its most informative feature, and some augmented images carry the wrong label (a green banana made yellow).</li>
<li><b>Too strong for the model and schedule.</b> M = 15 with N = 2 is strong for a ResNet-18 trained for 30 epochs on 8,000 images. RandAugment's experiments and YOLOX's small models show that the best strength grows with capacity and schedule length.</li>
</ul>
<p><b>Diagnose.</b> Compare training accuracy before and after: if it fell too, the model now underfits. Look at a grid of augmented images with their labels: would a grader still assign the same ripeness? Ablate: remove the colour operations only, then lower M, and look at per-class accuracy (the middle ripeness classes suffer first).</p>
<p><b>Fix.</b> Remove colour-changing operations (or restrict brightness to the measured lighting range and correct white balance at train and test); keep geometric ones (crops with a high lower bound, flips, small rotations, blur); lower M to about 5–9 or use N = 1; or use TrivialAugment with a custom operation list without colour operations. Train longer if you keep strong augmentation. Re-check calibration and per-class recall.</p>`,
    must: ["Identifies colour as the label-defining property", "Considers strength against capacity and schedule (underfitting)", "Ablation-based diagnosis with a concrete fix"],
    nice: ["Visual inspection of augmented samples", "Training-accuracy check"],
    senior: ["Custom operation list, white balance, measured photometric ranges", "Per-class analysis"],
    flags: ["Adds more augmentation", "Blames the optimizer or learning rate without evidence"],
    follow: ["How would you choose M systematically?", "Which augmentations keep colour information intact?", "How do you handle different cameras' white balance?"] },
  { id: "fixres", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive why a network trained with RandomResizedCrop at 224 and tested with resize 256 + centre crop 224 sees objects at different sizes, compute the size of the effect, and say what you would change.",
    model: `<p><b>Set-up.</b> Let \\(\\sigma\\) be the crop side relative to the image side, with area \\(a = \\sigma^2 \\sim U(0.08, 1)\\). An object of relative size \\(r_1\\) appears with \\(r_\\text{train} = r_1 \\cdot 224/\\sigma\\) pixels in training (the crop is magnified by \\(1/\\sigma\\)), and with \\(r_\\text{test} = r_1 \\cdot 256\\) pixels at test time.</p>
<p><b>Ratio.</b> \\(r_\\text{test}/r_\\text{train} = \\sigma \\cdot 256/224\\). The density of \\(\\sigma\\) is \\(2\\sigma/0.92\\) on \\([0.283, 1]\\), so \\(\\mathbb{E}[\\sigma] = \\tfrac23 (1 - 0.283^3)/(1 - 0.08) = 0.708\\) and</p>
\\[ \\mathbb{E}[r_\\text{test}/r_\\text{train}] = 0.708 \\cdot 1.143 = 0.81 . \\]
<p>Objects look about 20% smaller at test time on average, and up to three times smaller than in the most magnified crops. (torchvision's retries reject large crops with extreme ratios, so the real average is a little lower, about 0.67 instead of 0.71 on square images.)</p>
<p><b>Fixes.</b></p>
<ul>
<li>Test larger: \\(K^\\text{image} = 224/0.708 = 316\\), crop \\(\\approx 277\\). FixRes measured ResNet-50 at 77.0% (test 224) and 78.4% (test 288).</li>
<li>Fine-tune BatchNorm and the classifier at the test resolution, because pooled activation statistics change with resolution: 79.0% at 384.</li>
<li>If test resolution is fixed by latency, train smaller (\\(0.708 \\cdot 256 \\approx 181\\)) or raise the crop's lower bound. Training at 128 and testing at 224 with fine-tuning gave 77.1%, matching 224/224 at lower training cost.</li>
</ul>`,
    must: ["Correct expressions for train and test apparent size", "E[σ] for uniform area and the ≈ 0.8 ratio", "Test-resolution correction with a number"],
    nice: ["Activation-statistics argument for fine-tuning", "Train-low/test-high cost argument"],
    senior: ["Notes the sampler's rejection bias or aspect ratio", "Connects to deployment resolution and latency"],
    flags: ["Says objects look larger at test time", "Ignores the 256 → 224 centre crop"],
    follow: ["What happens to the ratio if the minimum crop area is 0.35?", "Why does accuracy fall again above some test resolution without fine-tuning?", "Does this apply to ViTs with fixed position embeddings?"] },
  { id: "policies", code: "P", label: "Paper discussion", diff: 3,
    prompt: "AutoAugment searched a space of about 10³² policies with thousands of GPU hours; RandAugment matched it with two integers; TrivialAugment matched or beat both with none. What does this sequence tell us, and how would you choose an augmentation policy for a new task today?",
    model: `<p><b>The facts.</b> AutoAugment: 16 operations × 10 magnitudes × 11 probabilities, 5 sub-policies of 2 operations (≈ 2.9·10³²), a reinforcement-learning controller scoring about 15,000 policies with child models on 4,000 CIFAR images or 6,000 ImageNet images; ResNet-50 76.3 → 77.6%. RandAugment: N operations of 14 at one magnitude M; ResNet-50 77.6%, EfficientNet-B7 85.0% (AA 84.4%); M = 9 for ResNet-50 and 28 for B7. TrivialAugment: one operation at a random strength; ResNet-50 78.07 ± 0.27%; in one codebase on CIFAR-100, 84.33 ± 0.17% against RA's 83.1 ± 0.32%.</p>
<p><b>Interpretation.</b></p>
<ul>
<li>The proxy search found a policy tuned to small models and little data; the best strength depends on model and data size, so it did not transfer exactly.</li>
<li>Given a broad set of label-preserving operations, the overall strength matters more than the precise mixture; removing 4 of 14 operations barely mattered.</li>
<li>Per-image random strength is itself a good regularizer: every batch mixes nearly clean and very distorted images.</li>
<li>Many differences are a few tenths of a point, close to seed noise; only same-codebase reproductions with intervals are meaningful.</li>
</ul>
<p><b>Caveats.</b> The operation set still encodes domain knowledge (vertical flips hurt TrivialAugment on natural images; colour operations are wrong for colour-defined labels). The comparisons are classification on natural images; detection and medical imaging need their own operations.</p>
<p><b>Today.</b> Start with TrivialAugment or RandAugment(2, 9), remove operations that break the labels of the domain, add Mixup/CutMix for long classification schedules, scale strength with model size and schedule, and validate per class with several seeds.</p>`,
    must: ["States what each method searches or samples", "Explains why the search was unnecessary (proxy mismatch, strength over mixture)", "Notes the size of the differences against noise"],
    nice: ["Search-space sizes", "Randomness of strength as a regularizer"],
    senior: ["Operation set as domain knowledge; caveats for non-natural images", "A concrete default plus how to validate it"],
    flags: ["Claims AutoAugment's policy is universally optimal", "Picks a winner from differences of 0.1–0.3 points"],
    follow: ["When would a learned policy still be worth it?", "How would you tune strength for a 5 M-parameter mobile model?", "Which operations would you remove for document images?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l04",
  setup() {
    Aug.init(); Fix.init(); Mix.init(); Box.init();
    Course.onTheme(() => { Aug.render(); Fix.render(); Mix.render(); Box.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
