/* Lesson 9.3 · Shortcut learning and texture bias */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
/* the engine's svg.diag text rule overrides a fill attribute, so labels are coloured with an inline style */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v, d) => isFinite(v) ? (100 * v).toFixed(d === undefined ? 1 : d) + "%" : "–";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * Math.max(0, Math.min(1, t))));
function imgURL(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}

/* seeded random numbers for the two kept widgets (unchanged, so their numbers stay as measured) */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }

/* ================= simplicity bias: a linear feature and a slab feature ================= */
/* The core below is the exact code that was run in Node for seeds 1–5. It uses only basic arithmetic,
   square roots and its own exp, so every browser computes the same numbers. */
const SbCore = (function () {
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gaussOf(u) { return () => { let s = -6; for (let i = 0; i < 12; i++) s += u(); return s; }; }
  const ex = (x) => { if (x < -30) return 0; if (x > 30) x = 30; let y = 1 + x / 1024 * (1 + x / 2048 * (1 + x / 3072)); for (let i = 0; i < 10; i++) y *= y; return y; };
  const sig = (z) => z >= 0 ? 1 / (1 + ex(-z)) : 1 - 1 / (1 + ex(z));
  const H = 32, STEPS = 1000, EVERY = 20;
  const slabLabel = (j) => j % 2 ? -1 : 1;
  /* linear feature: its sign gives the label (flipped on a share 1 − q of the examples), margin 0.1;
     slab feature: k slabs on [−1, 1] with alternating labels, 10% of each slab's width left empty on both sides */
  function point(u, k, y, q) {
    const x1 = (u() < q ? y : -y) * (0.1 + 0.9 * u());
    let j; do { j = Math.floor(u() * k); } while (slabLabel(j) !== y);
    const w = 2 / k; return [x1, -1 + w * (j + 0.1 + 0.8 * u())];
  }
  function makeSet(n, k, seed, q) { const u = rngU(seed), X = new Float64Array(2 * n), y = new Int8Array(n);
    for (let i = 0; i < n; i++) { const yy = i % 2 ? -1 : 1, p = point(u, k, yy, q); X[2 * i] = p[0]; X[2 * i + 1] = p[1]; y[i] = yy; } return { n, X, y }; }
  function net(seed) { const g = gaussOf(rngU(seed)), W = new Float64Array(2 * H), b = new Float64Array(H), v = new Float64Array(H);
    for (let i = 0; i < 2 * H; i++) W[i] = g() * 1.5; for (let i = 0; i < H; i++) { b[i] = g() * 0.5; v[i] = g() * Math.sqrt(1 / H); }
    const P = [W, b, v, new Float64Array(1)]; return { P, M: P.map(a => new Float64Array(a.length)), V: P.map(a => new Float64Array(a.length)), b1t: 1, b2t: 1 }; }
  function f(N, x1, x2, hid) { const [W, b, v, c] = N.P; let s = c[0];
    for (let h = 0; h < H; h++) { const z = W[2 * h] * x1 + W[2 * h + 1] * x2 + b[h], a = z > 0 ? z : 0; if (hid) hid[h] = a; s += v[h] * a; } return s; }
  function step(N, S, lr, mask) { const v = N.P[2], G = N.P.map(a => new Float64Array(a.length)), hid = new Float64Array(H);
    for (let i = 0; i < S.n; i++) { const x1 = mask ? 0 : S.X[2 * i], x2 = S.X[2 * i + 1], z = f(N, x1, x2, hid), y = S.y[i], d = -y * sig(-y * z) / S.n; G[3][0] += d;
      for (let h = 0; h < H; h++) { if (hid[h] <= 0) continue; G[2][h] += d * hid[h]; const dh = d * v[h]; G[1][h] += dh; G[0][2 * h] += dh * x1; G[0][2 * h + 1] += dh * x2; } }
    N.b1t *= 0.9; N.b2t *= 0.999; const c1 = 1 - N.b1t, c2 = 1 - N.b2t;
    N.P.forEach((P, k) => { const M = N.M[k], V = N.V[k], g = G[k]; for (let i = 0; i < P.length; i++) { M[i] = 0.9 * M[i] + 0.1 * g[i]; V[i] = 0.999 * V[i] + 0.001 * g[i] * g[i]; P[i] -= lr * (M[i] / c1) / (Math.sqrt(V[i] / c2) + 1e-8); } }); }
  /* accuracy: mode 0 as is, 1 with the linear feature shuffled across examples, 2 with the slab feature shuffled */
  function acc(N, S, mode, mask, seed) {
    const u = rngU(seed), perm = Array.from({ length: S.n }, (_, i) => i);
    for (let i = S.n - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    let ok = 0; for (let i = 0; i < S.n; i++) { let x1 = S.X[2 * i], x2 = S.X[2 * i + 1]; if (mode === 1) x1 = S.X[2 * perm[i]]; if (mode === 2) x2 = S.X[2 * perm[i] + 1]; if (mask) x1 = 0; if ((f(N, x1, x2) > 0 ? 1 : -1) === S.y[i]) ok++; }
    return ok / S.n; }
  function job(o) {
    const q = o.q, tr = makeSet(400, o.k, 10 + o.seed, q), te = makeSet(2000, o.k, 20 + o.seed, q), N = net(30 + o.seed);
    const J = { o, tr, te, N, s: 0, steps: STEPS, curve: [] };
    const ev = () => [J.s, acc(N, te, 0, o.mask, 1), acc(N, te, 1, o.mask, 2), acc(N, te, 2, o.mask, 3)];
    J.curve.push(ev());
    J.step = () => { step(N, tr, 0.01, o.mask); J.s++; if (J.s % EVERY === 0) J.curve.push(ev()); };
    J.res = () => ({ tr: acc(N, tr, 0, o.mask, 0), te: acc(N, te, 0, o.mask, 1), rs: acc(N, te, 1, o.mask, 2), rc: acc(N, te, 2, o.mask, 3) });
    J.f = (x1, x2) => f(N, o.mask ? 0 : x1, x2);
    return J;
  }
  return { job, makeSet, STEPS };
})();

const Sb = (function () {
  /* ranges over seeds 1–5, measured in Node with this exact code (key slabs|q|hidden):
     [min, max] of test accuracy, accuracy with the linear feature shuffled, accuracy with the slab feature shuffled */
  const BANDS = {"3|1|0":[[1.0,1.0],[0.508,0.539],[0.968,1.0]],"3|1|1":[[1.0,1.0],[1.0,1.0],[0.503,0.503]],"3|0.9|0":[[0.993,1.0],[0.965,1.0],[0.503,0.529]],"3|0.9|1":[[1.0,1.0],[1.0,1.0],[0.503,0.503]],"5|1|0":[[1.0,1.0],[0.506,0.506],[1.0,1.0]],"5|1|1":[[1.0,1.0],[1.0,1.0],[0.503,0.503]],"5|0.9|0":[[0.989,1.0],[0.946,0.989],[0.515,0.555]],"5|0.9|1":[[1.0,1.0],[1.0,1.0],[0.503,0.503]],"7|1|0":[[1.0,1.0],[0.506,0.506],[1.0,1.0]],"7|1|1":[[1.0,1.0],[1.0,1.0],[0.503,0.503]],"7|0.9|0":[[0.907,0.995],[0.587,0.949],[0.549,0.82]],"7|0.9|1":[[1.0,1.0],[1.0,1.0],[0.503,0.503]]};
  const KS = [3, 5, 7];
  let k = 5, q = 1, mask = false, seed = 1, J = null, raf = 0, last = null;
  const key = () => `${k}|${q}|${mask ? 1 : 0}`;
  function start() { stop(); J = SbCore.job({ k, q, mask, seed }); last = null; $("#v93SbRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function frame() {
    if (!J) return; const t0 = performance.now();
    do J.step(); while (J.s < J.steps && performance.now() - t0 < 24);
    if (J.s >= J.steps) { last = J; last.r = J.res(); J = null; raf = 0; $("#v93SbRun").textContent = "Train again"; render(); return; }
    render(); raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; const b = $("#v93SbRun"); if (b) b.textContent = "Train"; }
  function drawMap(R) {
    const cv = $("#v93SbMap"); if (!cv) return; const ctx = cv.getContext("2d"), W = cv.width, Hh = cv.height, n = 100;
    const bg = rgbOf("--surface"), pos = rgbOf("--accent"), neg = rgbOf("--hot"), ink = rgbOf("--ink"), line = rgbOf("--line");
    const im = ctx.createImageData(n, n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x1 = -1 + 2 * (c + 0.5) / n, x2 = 1 - 2 * (r + 0.5) / n, i = 4 * (r * n + c);
      let col = bg;
      if (R) { const z = Math.max(-30, Math.min(30, R.f(x1, x2))), p = 1 / (1 + Math.exp(-z)); col = p > 0.5 ? mix(bg, pos, 0.1 + 1.1 * (p - 0.5)) : mix(bg, neg, 0.1 + 1.1 * (0.5 - p)); }
      im.data[i] = col[0]; im.data[i + 1] = col[1]; im.data[i + 2] = col[2]; im.data[i + 3] = 255;
    }
    const off = document.createElement("canvas"); off.width = n; off.height = n; off.getContext("2d").putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(off, 0, 0, W, Hh);
    /* the training points: circles for one class, squares for the other */
    const S = R ? R.tr : SbCore.makeSet(400, k, 10 + seed, q), X = (v) => (v + 1) / 2 * W, Y = (v) => (1 - v) / 2 * Hh;
    ctx.lineWidth = 0.8; ctx.strokeStyle = `rgb(${ink})`;
    for (let i = 0; i < S.n; i++) {
      const a = X(mask ? 0 : S.X[2 * i]), b = Y(S.X[2 * i + 1]);
      ctx.fillStyle = `rgb(${S.y[i] > 0 ? pos : neg})`;
      ctx.beginPath(); if (S.y[i] > 0) ctx.arc(a, b, 3.4, 0, 2 * Math.PI); else ctx.rect(a - 3, b - 3, 6, 6); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = `rgb(${line})`; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, Hh - 1);
  }
  function curves(R) {
    const svg = $("#v93SbCur"); svg.innerHTML = ""; const mu = css("--muted"), ln = css("--line");
    const x0 = 44, x1 = 330, y0 = 26, y1 = 176, X = s => x0 + s / SbCore.STEPS * (x1 - x0), Y = v => y1 - (Math.max(0.4, Math.min(1, v)) - 0.4) / 0.6 * (y1 - y0);
    txt(svg, { x: 4, y: 14, "font-size": 12.5, fill: css("--ink") }, "test accuracy while training");
    [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: ln, "stroke-width": v === 0.5 ? 1 : 0.5, "stroke-dasharray": v === 0.5 ? "4 3" : "0" }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, Math.round(100 * v) + "%"); });
    [0, 250, 500, 750, 1000].forEach(s => txt(svg, { x: X(s), y: y1 + 15, "text-anchor": s === 1000 ? "end" : "middle", "font-size": 11, fill: mu }, s === 1000 ? "step 1,000" : String(s)));
    if (!R) { txt(svg, { x: (x0 + x1) / 2, y: 100, "text-anchor": "middle", "font-size": 12, fill: mu }, "press Train"); return; }
    [[1, "--ink", "0"], [2, "--accent", "6 3"], [3, "--hot", "2 3"]].forEach(([c, col, da]) => {
      svgEl("path", { d: R.curve.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[c]).toFixed(1)).join(""), fill: "none", stroke: css(col), "stroke-width": 2.2, "stroke-dasharray": da }, svg); });
  }
  function legend() { $("#v93SbLeg").innerHTML = [["--ink", "0", "as is"], ["--accent", "6 3", "linear feature shuffled (slabs alone)"], ["--hot", "2 3", "slabs shuffled (linear feature alone)"]].map(([c, d, l]) => `<span class="rs-key"><i style="border-top:3px ${d === "0" ? "solid" : d === "6 3" ? "dashed" : "dotted"} ${css(c)}"></i>${l}</span>`).join(""); }
  function band(i) { const b = BANDS[key()]; return b ? `seeds 1–5: ${pct(b[i][0], 1)} to ${pct(b[i][1], 1)}` : ""; }
  function render() {
    const R = J || last; drawMap(R); curves(R); legend();
    const r = last && !J ? last.r : null;
    $("#v93SbStat").textContent = J ? `Training: step ${J.s} of ${J.steps}` : r ? `Trained: ${k} slabs, linear feature right on ${Math.round(100 * q)}% of examples${mask ? ", linear feature hidden from the network" : ""}, seed ${seed}. Training accuracy ${pct(r.tr)}.` : "Not trained yet with these settings. Press Train.";
    $("#v93SbRes").innerHTML = resCells([
      ["Test accuracy", r ? pct(r.te) : "–", band(0)],
      ["Linear feature shuffled", r ? pct(r.rs) : "–", "what the slabs alone give · " + band(1)],
      ["Slab feature shuffled", r ? pct(r.rc) : "–", "what the linear feature alone gives · " + band(2)]
    ]);
  }
  function init() {
    segInit("v93SbK", 1, v => { k = KS[+v]; stop(); last = null; render(); });
    segInit("v93SbQ", 0, v => { q = +v ? 0.9 : 1; stop(); last = null; render(); });
    segInit("v93SbSeed", seed, v => { seed = +v; stop(); last = null; render(); });
    $("#v93SbMask").addEventListener("change", e => { mask = e.target.checked; stop(); last = null; render(); });
    $("#v93SbRun").addEventListener("click", start);
    Course.onCleanup(stop); render();
  }
  return { init, render, BANDS, core: SbCore };
})();

/* ================= a watermark shortcut ================= */
const Wm = (function () {
  const S = 12, N = S * S, NTR = 1000, NTE = 2000;
  const hbar = i => { const r = Math.floor(i / S), c = i % S; return r >= 5 && r <= 6 && c >= 3 && c <= 8; };
  const vbar = i => { const r = Math.floor(i / S), c = i % S; return c >= 5 && c <= 6 && r >= 3 && r <= 8; };
  const corner = i => { const r = Math.floor(i / S), c = i % S; return r >= 10 && c >= 10; };
  let mode = 0, view = 0; const cache = {};
  function make(n, seed, q, where) { /* where: 0 = watermark on class H with prob q; 1 = none; 2 = on class V with prob q */
    const r = mulberry32(seed), g = gaussFrom(r), X = [], Y = [];
    for (let k = 0; k < n; k++) { const y = k % 2, x = new Float64Array(N), wm = where !== 1 && (where === 0 ? y === 1 : y === 0) && r() < q;
      for (let i = 0; i < N; i++) { let v = 0.3 + 0.35 * g(); if (y === 1 ? hbar(i) : vbar(i)) v += 0.2; if (wm && corner(i)) v += 0.8; x[i] = v; }
      X.push(x); Y.push(y); }
    return { X, Y };
  }
  function train(D, maskCorner) {
    const w = new Float64Array(N); let b = 0; const n = D.X.length;
    for (let it = 0; it < 300; it++) { const gw = new Float64Array(N); let gb = 0;
      for (let k = 0; k < n; k++) { const x = D.X[k]; let z = b; for (let i = 0; i < N; i++) if (!(maskCorner && corner(i))) z += w[i] * x[i];
        const s = 1 / (1 + Math.exp(-z)) - D.Y[k]; gb += s / n; for (let i = 0; i < N; i++) if (!(maskCorner && corner(i))) gw[i] += s * x[i] / n; }
      for (let i = 0; i < N; i++) w[i] -= 0.5 * (gw[i] + 1e-3 * w[i]); b -= 0.5 * gb; }
    return { w, b };
  }
  const acc = (M, D) => { let c = 0; D.X.forEach((x, k) => { let z = M.b; for (let i = 0; i < N; i++) z += M.w[i] * x[i]; if ((z > 0 ? 1 : 0) === D.Y[k]) c++; }); return c / D.X.length; };
  function compute(q, m) {
    const key = q.toFixed(2) + "-" + m; if (cache[key]) return cache[key];
    const tr = make(NTR, 11, q, 0), M = train(tr, m === 1);
    const same = acc(M, make(NTE, 12, q, 0)), clean = acc(M, make(NTE, 13, q, 1)), swap = acc(M, make(NTE, 14, q, 2));
    let cm = 0, tm = 0; for (let i = 0; i < N; i++) { tm += Math.abs(M.w[i]); if (corner(i)) cm += Math.abs(M.w[i]); }
    const ex = make(2, 15, 1, 0).X[1];
    /* gradient × input on the shown image, with the plain background (0.3 everywhere) as the reference */
    const gxi = Float64Array.from(M.w, (w, i) => w * (ex[i] - 0.3));
    let cg = 0, tg = 0, z = M.b; for (let i = 0; i < N; i++) { tg += Math.abs(gxi[i]); if (corner(i)) cg += Math.abs(gxi[i]); z += M.w[i] * ex[i]; }
    return (cache[key] = { M, same, clean, swap, cornerShare: cm / tm, ex, gxi, gxiShare: cg / tg, pH: 1 / (1 + Math.exp(-z)) });
  }
  function render() {
    const q = +$("#wmQ").value; $("#wmQOut").textContent = Math.round(100 * q) + "%";
    const R = compute(q, mode);
    const svg = $("#svgWm"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const P = 15, Y0 = 32;
    const dark = rgbOf("--bg"), light = rgbOf("--ink"), base = rgbOf("--surface"), cH = rgbOf("--hot"), cV = rgbOf("--accent");
    const gray = v => mix(dark, light, v);
    const div = t => t >= 0 ? mix(base, cH, Math.min(1, t)) : mix(base, cV, Math.min(1, -t));
    svgEl("image", { x: 14, y: Y0, width: S * P, height: S * P, href: imgURL(S, S, (c, r) => gray(R.ex[r * S + c])), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const map = view ? R.gxi : R.M.w, mx = Math.max(1e-9, ...Array.from(map, Math.abs));
    svgEl("image", { x: 230, y: Y0, width: S * P, height: S * P, href: imgURL(S, S, (c, r) => div(map[r * S + c] / mx)), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    [14, 230].forEach(x => { svgEl("rect", { x, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg); svgEl("rect", { x: x + 10 * P, y: Y0 + 10 * P, width: 2 * P, height: 2 * P, fill: "none", stroke: css("--bad"), "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg); });
    txt(svg, { x: 14, y: 22, "font-size": 11, fill: mu }, "class H image, watermarked");
    txt(svg, { x: 230, y: 22, "font-size": 11, fill: mu }, view ? "gradient × input, this image" : "weights (orange: H, blue: V)");
    const BX = 455, BW = 150;
    txt(svg, { x: BX, y: 22, "font-size": 11, fill: mu }, "test accuracy");
    [["same as training", R.same, "--accent"], ["no watermarks", R.clean, "--good"], ["watermark on V", R.swap, "--bad"]].forEach(([lab, a, c], k) => { const y = 42 + 46 * k;
      txt(svg, { x: BX, y: y + 2, "font-size": 11, fill: ink }, lab);
      svgEl("rect", { x: BX, y: y + 8, width: BW, height: 14, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y: y + 8, width: BW * a, height: 14, fill: css(c), opacity: 0.85 }, svg);
      txt(svg, { x: BX + BW + 5, y: y + 19, "font-size": 11, fill: ink }, (100 * a).toFixed(1) + "%"); });
    txt(svg, { x: BX, y: 196, "font-size": 10, fill: mu }, "dashed box: watermark corner");
    $("#wmRes").innerHTML = resCells([
      [view ? "Attribution on the corner" : "Weight mass on the corner", (100 * (view ? R.gxiShare : R.cornerShare)).toFixed(0) + "%", view ? `of this image's total · P(H) = ${R.pH.toFixed(3)}` : "4 of 144 pixels (2.8%)"],
      ["Accuracy, same distribution", (100 * R.same).toFixed(1) + "%", "what a random test split reports"],
      ["Accuracy without watermarks", (100 * R.clean).toFixed(1) + "%", "shape only"],
      ["Watermark moved to class V", (100 * R.swap).toFixed(1) + "%", "the shortcut now misleads"]
    ]);
    return R;
  }
  function init() {
    segInit("wmT", mode, v => { mode = +v; render(); }); segInit("wmV", view, v => { view = +v; render(); });
    $("#wmQ").addEventListener("change", render); $("#wmQ").addEventListener("input", () => { $("#wmQOut").textContent = Math.round(100 * +$("#wmQ").value) + "%"; }); render(); }
  return { init, render, compute };
})();

/* ================= spurious correlation and group robustness (linear) ================= */
const Sp = (function () {
  const MC = 1, SCO = 1, MS = 1, SS = 0.3, NTR = 2000, NTE = 8000;
  let method = 0; const cache = {};
  function data(n, p, seed) { const r = mulberry32(seed), g = gaussFrom(r), D = [];
    for (let i = 0; i < n; i++) { const y = r() < 0.5 ? 1 : -1, a = r() < p ? 1 : -1; D.push({ x: [y * MC + SCO * g(), a * y * MS + SS * g()], y, gi: (y > 0 ? 0 : 1) + (a > 0 ? 0 : 2) }); } return D; }
  /* subsampling: keep the first m examples of every group, m = the size of the smallest group */
  function subsample(D) { const cnt = [0, 0, 0, 0]; D.forEach(d => cnt[d.gi]++); const m = Math.min(...cnt), seen = [0, 0, 0, 0]; return D.filter(d => seen[d.gi]++ < m); }
  function train(D, m) { const w = [0, 0]; let b = 0; const cnt = [0, 0, 0, 0]; D.forEach(d => cnt[d.gi]++); let q = [0.25, 0.25, 0.25, 0.25];
    for (let it = 0; it < 800; it++) { const gl = [0, 0, 0, 0], gw = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      D.forEach(d => { const z = w[0] * d.x[0] + w[1] * d.x[1] + b, mm = d.y * z, s = -d.y / (1 + Math.exp(mm)), c = cnt[d.gi];
        gl[d.gi] += Math.log1p(Math.exp(-mm)) / c; gw[d.gi][0] += s * d.x[0] / c; gw[d.gi][1] += s * d.x[1] / c; gw[d.gi][2] += s / c; });
      let wt; if (m === 0 || m === 3) wt = cnt.map(c => c / D.length); else if (m === 1) wt = cnt.map(c => c ? 0.25 : 0);
      else { q = q.map((v, k) => cnt[k] ? v * Math.exp(0.05 * gl[k]) : 0); const s = q.reduce((a, c) => a + c); q = q.map(v => v / s); wt = q; }
      const g0 = wt.reduce((s, v, k) => s + v * gw[k][0], 0) + 1e-3 * w[0], g1 = wt.reduce((s, v, k) => s + v * gw[k][1], 0) + 1e-3 * w[1], g2 = wt.reduce((s, v, k) => s + v * gw[k][2], 0);
      w[0] -= 0.5 * g0; w[1] -= 0.5 * g1; b -= 0.5 * g2; }
    return { w, b, q }; }
  function groupAcc(M, D) { const c = [0, 0, 0, 0], n = [0, 0, 0, 0]; D.forEach(d => { n[d.gi]++; if (Math.sign(M.w[0] * d.x[0] + M.w[1] * d.x[1] + M.b) === d.y) c[d.gi]++; }); return c.map((v, k) => n[k] ? v / n[k] : 0); }
  function compute(p, m) {
    const key = p.toFixed(3) + "-" + m; if (cache[key]) return cache[key];
    const tr = data(NTR, p, 1), te = data(NTE, 0.5, 2), used = m === 3 ? subsample(tr) : tr, M = train(used, m), ga = groupAcc(M, te);
    const cnt = [0, 0, 0, 0]; tr.forEach(d => cnt[d.gi]++);
    const idAcc = p * (ga[0] + ga[1]) / 2 + (1 - p) * (ga[2] + ga[3]) / 2;
    return (cache[key] = { tr, M, ga, cnt, nUsed: used.length, idAcc, avg: ga.reduce((s, v) => s + v) / 4, worst: Math.min(...ga) });
  }
  function render() {
    const p = +$("#spP").value; $("#spPOut").textContent = Math.round(100 * p) + "%";
    const R = compute(p, method);
    const svg = $("#svgSp"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), cW = css("--accent"), cL = css("--hot"), cBad = css("--bad");
    const X0 = 40, X1 = 330, Y0 = 26, Y1 = 236, lo = -3.5, hi = 3.5, ylo = -2.2, yhi = 2.2;
    const sx = v => X0 + (X1 - X0) * (v - lo) / (hi - lo), sy = v => Y1 - (Y1 - Y0) * (v - ylo) / (yhi - ylo);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "spClip" }, defs); svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0 }, cp);
    const g = svgEl("g", { "clip-path": "url(#spClip)" }, svg);
    R.tr.forEach((d, i) => { if (i % 4 && d.gi < 2) return; const col = d.y > 0 ? cW : cL, x = sx(d.x[0]), y = sy(d.x[1]);
      if (d.gi >= 2) svgEl("path", { d: `M${x - 3.5},${y - 3.5}L${x + 3.5},${y + 3.5}M${x - 3.5},${y + 3.5}L${x + 3.5},${y - 3.5}`, stroke: col, "stroke-width": 2 }, g);
      else svgEl("circle", { cx: x, cy: y, r: 2.4, fill: col, opacity: 0.55 }, g); });
    const { w, b } = R.M; /* w0 x + w1 y + b = 0 */
    if (Math.abs(w[1]) > 1e-6) { const yA = -(w[0] * lo + b) / w[1], yB = -(w[0] * hi + b) / w[1]; svgEl("line", { x1: sx(lo), y1: sy(yA), x2: sx(hi), y2: sy(yB), stroke: ink, "stroke-width": 2 }, g); }
    else { const xv = -b / w[0]; svgEl("line", { x1: sx(xv), y1: Y0, x2: sx(xv), y2: Y1, stroke: ink, "stroke-width": 2 }, g); }
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, "core feature (shape): weak, noisy");
    txt(svg, { x: 14, y: (Y0 + Y1) / 2, "text-anchor": "middle", "font-size": 11, fill: mu, transform: `rotate(-90 14 ${(Y0 + Y1) / 2})` }, "spurious (background)");
    txt(svg, { x: X0, y: 16, "font-size": 11, fill: mu }, "training data (crosses: minority groups; ¼ of majority shown)");
    const TX = 370, NAMES = ["water bird on water", "land bird on land", "water bird on land", "land bird on water"];
    const lab = ["water bird · water bg", "land bird · land bg", "water bird · land bg", "land bird · water bg"];
    txt(svg, { x: TX, y: 40, "font-size": 11, fill: mu }, "group");
    txt(svg, { x: TX + 175, y: 40, "font-size": 11, fill: mu, "text-anchor": "end" }, "train n");
    txt(svg, { x: TX + 240, y: 40, "font-size": 11, fill: mu, "text-anchor": "end" }, "test acc");
    const worstK = R.ga.indexOf(R.worst);
    lab.forEach((l, k) => { const y = 64 + 26 * k;
      txt(svg, { x: TX, y, "font-size": 11, fill: k >= 2 ? cBad : ink }, l);
      txt(svg, { x: TX + 175, y, "font-size": 11, fill: ink, "text-anchor": "end" }, String(R.cnt[k]));
      txt(svg, { x: TX + 240, y, "font-size": 11, fill: k === worstK ? cBad : ink, "font-weight": k === worstK ? 700 : 400, "text-anchor": "end" }, (100 * R.ga[k]).toFixed(1) + "%"); });
    txt(svg, { x: TX, y: 186, "font-size": 11, fill: mu }, `weights: core ${w[0].toFixed(2)}, spurious ${w[1].toFixed(2)}`);
    txt(svg, { x: TX, y: 206, "font-size": 10, fill: mu }, "blue: water bird, orange: land bird");
    if (method === 3) txt(svg, { x: TX, y: 224, "font-size": 10, fill: mu }, `subsampled: ${R.nUsed} of ${R.tr.length} examples kept`);
    const how = ["plain average loss", "each group weighted equally", "Group DRO upweights the worst group online", "every group cut to the size of the smallest"];
    $("#spRes").innerHTML = resCells([
      ["In-distribution accuracy", (100 * R.idAcc).toFixed(1) + "%", `test groups in training proportions (${Math.round(100 * p)}% aligned)`],
      ["Average group accuracy", (100 * R.avg).toFixed(1) + "%", "balanced test set"],
      ["Worst-group accuracy", (100 * R.worst).toFixed(1) + "%", NAMES[worstK]],
      ["Needs group labels?", method ? "yes, for training" : "no", how[method]]
    ]);
    return R;
  }
  function init() { segInit("spM", method, v => { method = +v; render(); }); $("#spP").addEventListener("input", render); render(); }
  return { init, render, compute };
})();

/* ================= live lab: ERM against worst-group methods ================= */
/* The core below is the exact code that was run in Node for seeds 1–5 (basic arithmetic, square roots and its own exp). */
const LabCore = (function () {
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gaussOf(u) { return () => { let s = -6; for (let i = 0; i < 12; i++) s += u(); return s; }; }
  const ex = (x) => { if (x < -30) return 0; if (x > 30) x = 30; let y = 1 + x / 1024 * (1 + x / 2048 * (1 + x / 3072)); for (let i = 0; i < 10; i++) y *= y; return y; };
  const ln = (v) => { let y = 0; for (let i = 0; i < 60; i++) { const e = ex(y), d = 2 * (v - e) / (v + e); y += d; if (d < 1e-10 && d > -1e-10) break; } return y; };
  const sig = (z) => z >= 0 ? 1 / (1 + ex(-z)) : 1 - 1 / (1 + ex(z));
  const softplus = (z) => z > 30 ? z : z < -30 ? 0 : ln(1 + ex(z));
  const DEF = { n: 600, nte: 2000, nre: 200, d: 12, H: 16, muC: 1, sdC: 1, muS: 1, sdS: 0.15, steps: 300, lr: 0.01, wd: 1e-4, eta: 0.05, jttT: 150, jttUp: 20, dfrSteps: 300, dfrL2: 1e-3 };
  /* group k: 0 water bird on water, 1 land bird on land, 2 water bird on land, 3 land bird on water */
  function makeSet(o, n, p, seed, balanced) {
    const u = rngU(seed), g = gaussOf(u), X = new Float64Array(n * o.d), y = new Int8Array(n), gr = new Int8Array(n);
    for (let i = 0; i < n; i++) {
      let yy, agree;
      if (balanced) { const k = i % 4; yy = k === 0 || k === 2 ? 1 : -1; agree = k < 2; }
      else { yy = u() < 0.5 ? 1 : -1; agree = u() < p; }
      const s = agree ? yy : -yy, r = i * o.d;
      X[r] = yy * o.muC + o.sdC * g(); X[r + 1] = s * o.muS + o.sdS * g();
      for (let j = 2; j < o.d; j++) X[r + j] = g();
      y[i] = yy; gr[i] = (agree ? 0 : 2) + (yy > 0 ? 0 : 1);
    }
    return { n, X, y, gr };
  }
  function makeNet(o, seed) {
    const g = gaussOf(rngU(seed)), W = new Float64Array(o.H * o.d), b = new Float64Array(o.H), v = new Float64Array(o.H);
    for (let i = 0; i < W.length; i++) W[i] = g() * Math.sqrt(2 / o.d);
    for (let i = 0; i < o.H; i++) v[i] = g() * Math.sqrt(1 / o.H);
    const P = [W, b, v, new Float64Array(1)];
    return { P, M: P.map(a => new Float64Array(a.length)), V: P.map(a => new Float64Array(a.length)), b1t: 1, b2t: 1 };
  }
  function hidden(o, net, S) { const [W, b] = net.P, Hm = new Float64Array(S.n * o.H);
    for (let i = 0; i < S.n; i++) { const r = i * o.d; for (let h = 0; h < o.H; h++) { let z = b[h]; const w = h * o.d; for (let j = 0; j < o.d; j++) z += W[w + j] * S.X[r + j]; Hm[i * o.H + h] = z > 0 ? z : 0; } }
    return Hm; }
  function logits(o, net, S, Hm) { Hm = Hm || hidden(o, net, S); const v = net.P[2], c = net.P[3], z = new Float64Array(S.n);
    for (let i = 0; i < S.n; i++) { let s = c[0]; for (let h = 0; h < o.H; h++) s += v[h] * Hm[i * o.H + h]; z[i] = s; } return z; }
  function adam(net, G, lr) { net.b1t *= 0.9; net.b2t *= 0.999; const c1 = 1 - net.b1t, c2 = 1 - net.b2t;
    net.P.forEach((P, k) => { const M = net.M[k], V = net.V[k], g = G[k]; for (let i = 0; i < P.length; i++) { M[i] = 0.9 * M[i] + 0.1 * g[i]; V[i] = 0.999 * V[i] + 0.001 * g[i] * g[i]; P[i] -= lr * (M[i] / c1) / (Math.sqrt(V[i] / c2) + 1e-8); } }); }
  /* one full-batch Adam step on the loss weighted by w (the weights sum to 1), plus ℓ2 on the weights */
  function step(o, net, S, w) {
    const [W, , v] = net.P, Hm = hidden(o, net, S), z = logits(o, net, S, Hm);
    const G = net.P.map(a => new Float64Array(a.length)), [gW, gb, gv, gc] = G;
    for (let i = 0; i < S.n; i++) {
      if (w[i] === 0) continue;
      const yi = S.y[i], d = -yi * sig(-yi * z[i]) * w[i];
      gc[0] += d; const hr = i * o.H, r = i * o.d;
      for (let h = 0; h < o.H; h++) { const a = Hm[hr + h]; if (a <= 0) continue; gv[h] += d * a; const dh = d * v[h]; gb[h] += dh; const ww = h * o.d; for (let j = 0; j < o.d; j++) gW[ww + j] += dh * S.X[r + j]; }
    }
    for (let i = 0; i < W.length; i++) gW[i] += o.wd * W[i];
    for (let h = 0; h < o.H; h++) gv[h] += o.wd * v[h];
    adam(net, G, o.lr);
    return z;
  }
  function groupAcc(z, S) { const c = [0, 0, 0, 0], n = [0, 0, 0, 0]; for (let i = 0; i < S.n; i++) { n[S.gr[i]]++; if ((z[i] > 0 ? 1 : -1) === S.y[i]) c[S.gr[i]]++; } return c.map((v, k) => n[k] ? v / n[k] : 0); }
  /* a job trains one method step by step, so the page can draw while it trains */
  function job(o0) {
    const o = Object.assign({}, DEF, o0), sd = o.seed;
    const tr = makeSet(o, o.n, o.p, 100 + sd, false), te = makeSet(o, o.nte, o.p, 500 + sd, true), re = makeSet(o, o.nre, o.p, 900 + sd, true);
    const cnt = [0, 0, 0, 0]; for (let i = 0; i < tr.n; i++) cnt[tr.gr[i]]++;
    const pi = cnt.map(c => c / tr.n);
    const J = { o, tr, te, re, cnt, s: 0, curve: [], idCurve: null, done: false, stage: o.method === "jtt" ? "identification model" : "training" };
    let net = makeNet(o, 40 + sd), head = null;
    const w = new Float64Array(tr.n).fill(1 / tr.n), q = [0.25, 0.25, 0.25, 0.25];
    J.total = o.method === "jtt" ? o.jttT + o.steps : o.method === "dfr" ? o.steps + 1 : o.steps;
    if (o.method === "uw") for (let i = 0; i < tr.n; i++) w[i] = 0.25 / cnt[tr.gr[i]];
    const zOf = (S) => head ? head(S) : logits(o, net, S);
    J.eval = () => { const ga = groupAcc(zOf(te), te); return { ga, worst: Math.min(...ga), avg: ga.reduce((s, v, k) => s + v * pi[k], 0) }; };
    J.trainAcc = () => groupAcc(zOf(tr), tr);
    /* DFR: freeze the hidden layer, fit a new logistic head on the small group-balanced held-out set */
    function lastLayer() {
      const Hr = hidden(o, net, re), H = o.H, v = new Float64Array(H + 1), m = new Float64Array(H + 1), V = new Float64Array(H + 1);
      let b1t = 1, b2t = 1;
      for (let t = 1; t <= o.dfrSteps; t++) { const g = new Float64Array(H + 1);
        for (let i = 0; i < re.n; i++) { let s = v[H]; for (let h = 0; h < H; h++) s += v[h] * Hr[i * H + h]; const d = -re.y[i] * sig(-re.y[i] * s) / re.n; g[H] += d; for (let h = 0; h < H; h++) g[h] += d * Hr[i * H + h]; }
        for (let h = 0; h < H; h++) g[h] += o.dfrL2 * v[h];
        b1t *= 0.9; b2t *= 0.999; const c1 = 1 - b1t, c2 = 1 - b2t;
        for (let k = 0; k <= H; k++) { m[k] = 0.9 * m[k] + 0.1 * g[k]; V[k] = 0.999 * V[k] + 0.001 * g[k] * g[k]; v[k] -= 0.05 * (m[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8); } }
      J.ermEval = J.eval();
      head = (S) => { const Hm = hidden(o, net, S), z = new Float64Array(S.n); for (let i = 0; i < S.n; i++) { let s = v[H]; for (let h = 0; h < H; h++) s += v[h] * Hm[i * H + h]; z[i] = s; } return z; };
    }
    J.step = () => {
      if (J.done) return;
      if (o.method === "jtt" && J.s === o.jttT) { /* the identification model's errors are upweighted λ_up times; a new network trains on that */
        const z = logits(o, net, tr), up = new Float64Array(tr.n); let nE = 0, nM = 0, sum = 0;
        for (let i = 0; i < tr.n; i++) { const wrong = (z[i] > 0 ? 1 : -1) !== tr.y[i]; up[i] = wrong ? o.jttUp : 1; sum += up[i]; if (wrong) { nE++; if (tr.gr[i] >= 2) nM++; } }
        for (let i = 0; i < tr.n; i++) w[i] = up[i] / sum;
        J.errSet = nE; J.errMinor = nM; J.idCurve = J.curve; J.curve = []; net = makeNet(o, 60 + sd); J.stage = "final model";
        J.curve.push([0, J.eval()]);
      }
      if (o.method === "dfr" && J.s === o.steps) { lastLayer(); J.s++; J.done = true; J.stage = "last layer retrained"; return; }
      const z = step(o, net, tr, w);
      if (o.method === "dro") { /* exponentiated-gradient step on the group weights, from this step's group losses */
        const L = [0, 0, 0, 0]; for (let i = 0; i < tr.n; i++) L[tr.gr[i]] += softplus(-tr.y[i] * z[i]) / cnt[tr.gr[i]];
        let s = 0; for (let k = 0; k < 4; k++) { q[k] = cnt[k] ? q[k] * ex(o.eta * L[k]) : 0; s += q[k]; }
        for (let k = 0; k < 4; k++) q[k] /= s;
        for (let i = 0; i < tr.n; i++) w[i] = q[tr.gr[i]] / cnt[tr.gr[i]];
        J.q = q.slice();
      }
      J.s++;
      const local = o.method === "jtt" && J.s > o.jttT ? J.s - o.jttT : J.s;
      if (local % 20 === 0) J.curve.push([local, J.eval()]);
      if (J.s >= J.total) J.done = true;
    };
    J.curve.push([0, J.eval()]);
    return J;
  }
  return { job, DEF };
})();

const Lab = (function () {
  const METHODS = ["erm", "uw", "dro", "jtt", "dfr"], PS = [0.5, 0.7, 0.8, 0.9, 0.95, 0.99], WDS = [1e-4, 0.05];
  const NAME = { erm: "ERM", uw: "upweighted groups", dro: "Group DRO", jtt: "JTT", dfr: "DFR (last layer)" };
  const COL = { erm: "--muted", uw: "--accent", dro: "--good", jtt: "--hot", dfr: "--w3" };
  const GN = ["water bird · water", "land bird · land", "water bird · land", "land bird · water"];
  /* ranges over seeds 1–5, measured in Node with this exact code (key method|p|ℓ2):
     w = worst-group accuracy, a = average accuracy, m = minority training accuracy, [min, max] */
  const BANDS = {"erm|0.5|0.0001":{"w":[0.706,0.776],"a":[0.774,0.793],"m":[0.908,0.957]},"uw|0.5|0.0001":{"w":[0.698,0.774],"a":[0.772,0.792],"m":[0.895,0.949]},"dro|0.5|0.0001":{"w":[0.696,0.764],"a":[0.758,0.791],"m":[0.882,0.942]},"jtt|0.5|0.0001":{"w":[0.652,0.698],"a":[0.68,0.745],"m":[0.809,0.906]},"dfr|0.5|0.0001":{"w":[0.726,0.766],"a":[0.786,0.799],"m":[0.803,0.893]},"erm|0.5|0.05":{"w":[0.766,0.816],"a":[0.819,0.84],"m":[0.781,0.86]},"uw|0.5|0.05":{"w":[0.764,0.822],"a":[0.818,0.841],"m":[0.781,0.873]},"dro|0.5|0.05":{"w":[0.764,0.818],"a":[0.817,0.841],"m":[0.788,0.868]},"jtt|0.5|0.05":{"w":[0.106,0.3],"a":[0.179,0.406],"m":[0.096,0.43]},"dfr|0.5|0.05":{"w":[0.75,0.814],"a":[0.812,0.838],"m":[0.801,0.83]},"erm|0.7|0.0001":{"w":[0.592,0.674],"a":[0.805,0.825],"m":[0.77,0.929]},"uw|0.7|0.0001":{"w":[0.662,0.726],"a":[0.78,0.825],"m":[0.93,0.978]},"dro|0.7|0.0001":{"w":[0.674,0.728],"a":[0.799,0.829],"m":[0.919,0.969]},"jtt|0.7|0.0001":{"w":[0.592,0.658],"a":[0.743,0.782],"m":[0.851,0.91]},"dfr|0.7|0.0001":{"w":[0.72,0.756],"a":[0.781,0.817],"m":[0.75,0.879]},"erm|0.7|0.05":{"w":[0.638,0.716],"a":[0.834,0.866],"m":[0.568,0.769]},"uw|0.7|0.05":{"w":[0.764,0.826],"a":[0.817,0.839],"m":[0.797,0.874]},"dro|0.7|0.05":{"w":[0.77,0.822],"a":[0.818,0.845],"m":[0.797,0.879]},"jtt|0.7|0.05":{"w":[0.09,0.468],"a":[0.145,0.565],"m":[0.324,0.589]},"dfr|0.7|0.05":{"w":[0.672,0.712],"a":[0.833,0.861],"m":[0.615,0.78]},"erm|0.8|0.0001":{"w":[0.496,0.616],"a":[0.832,0.856],"m":[0.786,0.921]},"uw|0.8|0.0001":{"w":[0.608,0.672],"a":[0.8,0.837],"m":[0.97,1.0]},"dro|0.8|0.0001":{"w":[0.608,0.654],"a":[0.817,0.845],"m":[0.955,1.0]},"jtt|0.8|0.0001":{"w":[0.526,0.604],"a":[0.795,0.833],"m":[0.809,0.957]},"dfr|0.8|0.0001":{"w":[0.672,0.768],"a":[0.798,0.832],"m":[0.714,0.889]},"erm|0.8|0.05":{"w":[0.488,0.614],"a":[0.866,0.891],"m":[0.429,0.672]},"uw|0.8|0.05":{"w":[0.784,0.806],"a":[0.82,0.842],"m":[0.786,0.864]},"dro|0.8|0.05":{"w":[0.774,0.81],"a":[0.823,0.843],"m":[0.8,0.864]},"jtt|0.8|0.05":{"w":[0.39,0.686],"a":[0.571,0.727],"m":[0.688,0.857]},"dfr|0.8|0.05":{"w":[0.546,0.642],"a":[0.865,0.894],"m":[0.492,0.672]},"erm|0.9|0.0001":{"w":[0.312,0.502],"a":[0.893,0.913],"m":[0.786,0.968]},"uw|0.9|0.0001":{"w":[0.432,0.612],"a":[0.863,0.903],"m":[1.0,1.0]},"dro|0.9|0.0001":{"w":[0.444,0.588],"a":[0.874,0.904],"m":[1.0,1.0]},"jtt|0.9|0.0001":{"w":[0.328,0.498],"a":[0.859,0.907],"m":[0.941,1.0]},"dfr|0.9|0.0001":{"w":[0.466,0.758],"a":[0.797,0.865],"m":[0.714,0.903]},"erm|0.9|0.05":{"w":[0.29,0.47],"a":[0.916,0.936],"m":[0.227,0.536]},"uw|0.9|0.05":{"w":[0.732,0.796],"a":[0.824,0.852],"m":[0.811,0.893]},"dro|0.9|0.05":{"w":[0.726,0.802],"a":[0.822,0.86],"m":[0.811,0.889]},"jtt|0.9|0.05":{"w":[0.54,0.75],"a":[0.769,0.859],"m":[0.857,0.943]},"dfr|0.9|0.05":{"w":[0.404,0.502],"a":[0.907,0.934],"m":[0.409,0.571]},"erm|0.95|0.0001":{"w":[0.254,0.386],"a":[0.931,0.946],"m":[0.824,1.0]},"uw|0.95|0.0001":{"w":[0.314,0.422],"a":[0.906,0.929],"m":[1.0,1.0]},"dro|0.95|0.0001":{"w":[0.332,0.454],"a":[0.908,0.936],"m":[1.0,1.0]},"jtt|0.95|0.0001":{"w":[0.258,0.358],"a":[0.911,0.934],"m":[0.9,1.0]},"dfr|0.95|0.0001":{"w":[0.556,0.728],"a":[0.802,0.865],"m":[0.667,0.846]},"erm|0.95|0.05":{"w":[0.184,0.33],"a":[0.95,0.965],"m":[0.182,0.391]},"uw|0.95|0.05":{"w":[0.698,0.766],"a":[0.829,0.87],"m":[0.824,0.941]},"dro|0.95|0.05":{"w":[0.686,0.74],"a":[0.849,0.881],"m":[0.765,0.9]},"jtt|0.95|0.05":{"w":[0.452,0.67],"a":[0.85,0.905],"m":[0.846,0.917]},"dfr|0.95|0.05":{"w":[0.308,0.488],"a":[0.915,0.96],"m":[0.333,0.478]},"erm|0.99|0.0001":{"w":[0.062,0.256],"a":[0.979,0.994],"m":[0.75,1.0]},"uw|0.99|0.0001":{"w":[0.1,0.368],"a":[0.959,0.992],"m":[1.0,1.0]},"dro|0.99|0.0001":{"w":[0.13,0.358],"a":[0.958,0.993],"m":[1.0,1.0]},"jtt|0.99|0.0001":{"w":[0.062,0.234],"a":[0.967,0.995],"m":[1.0,1.0]},"dfr|0.99|0.0001":{"w":[0.662,0.776],"a":[0.744,0.846],"m":[0.0,1.0]},"erm|0.99|0.05":{"w":[0.02,0.088],"a":[0.986,0.996],"m":[0.0,0.2]},"uw|0.99|0.05":{"w":[0.524,0.684],"a":[0.876,0.942],"m":[1.0,1.0]},"dro|0.99|0.05":{"w":[0.47,0.64],"a":[0.908,0.963],"m":[1.0,1.0]},"jtt|0.99|0.05":{"w":[0.3,0.514],"a":[0.94,0.985],"m":[0.5,1.0]},"dfr|0.99|0.05":{"w":[0.16,0.48],"a":[0.931,0.992],"m":[0.0,1.0]}};
  let method = 0, pi = 4, wdi = 0, seed = 1, J = null, raf = 0, t0 = 0, drawn = 0, queue = [];
  const runs = [];
  const cur = () => ({ m: METHODS[method], p: PS[pi], wd: WDS[wdi], seed });
  const key = (k) => `${k.m}|${k.p}|${k.wd}|${k.seed}`;
  function begin(k) { J = LabCore.job({ method: k.m, p: k.p, wd: k.wd, seed: k.seed }); J.k = k; t0 = performance.now(); }
  function start(list) { if (J) return; queue = list.slice(); begin(queue.shift()); buttons(true); render(); raf = requestAnimationFrame(frame); }
  function frame() {
    if (!J) return;
    const tf = performance.now();
    do J.step(); while (!J.done && performance.now() - tf < 30);
    if (J.done) {
      const i = runs.findIndex(r => key(r.k) === key(J.k)); if (i >= 0) runs.splice(i, 1);
      runs.push({ k: J.k, curve: J.curve, e: J.eval(), tr: J.trainAcc(), cnt: J.cnt, errSet: J.errSet, errMinor: J.errMinor, ermEval: J.ermEval, sec: (performance.now() - t0) / 1000 });
      if (runs.length > 10) runs.shift();
      if (queue.length) begin(queue.shift()); else { raf = 0; J = null; buttons(false); render(); return; }
    }
    if (performance.now() - drawn > 120) { render(); drawn = performance.now(); }
    raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; queue = []; buttons(false); }
  function buttons(busy) { const a = $("#v93Run"); if (!a) return; a.disabled = busy; $("#v93All").disabled = busy; $("#v93Stop").disabled = !busy; a.textContent = busy ? "Training…" : "Train"; }
  function band(name) { const k = cur(), b = BANDS[`${k.m}|${k.p}|${k.wd}`]; return b ? `seeds 1–5: ${pct(b[name][0], 0)} to ${pct(b[name][1], 0)}` : ""; }
  const wdName = (wd) => wd > 0.001 ? "strong ℓ2" : "standard ℓ2";
  function render() {
    const k = cur(), R = runs.find(r => key(r.k) === key(k)), st = $("#v93Stat");
    $("#v93PO").textContent = Math.round(100 * PS[pi]) + "%"; $("#v93P").setAttribute("aria-valuetext", Math.round(100 * PS[pi]) + "% aligned");
    if (J) st.textContent = `Training ${NAME[J.k.m]} (${J.stage}), ${Math.round(100 * J.k.p)}% aligned, ${wdName(J.k.wd)}, seed ${J.k.seed}: step ${J.s} of ${J.total}, ${((performance.now() - t0) / 1000).toFixed(1)} s` + (queue.length ? ` (${queue.length} more to go)` : "");
    else if (R) st.textContent = `Trained ${NAME[k.m]} in ${R.sec.toFixed(1)} s.` + (k.m === "jtt" ? ` The identification model got ${R.errSet} training examples wrong; ${R.errMinor} of them are among the ${R.cnt[2] + R.cnt[3]} minority examples.` : "") + (k.m === "dfr" ? ` Before the last layer was retrained: worst group ${pct(R.ermEval.worst)}, average ${pct(R.ermEval.avg)}.` : "");
    else st.textContent = `Not trained yet with these settings: ${NAME[k.m]}, ${Math.round(100 * k.p)}% aligned, ${wdName(k.wd)}, seed ${seed}. Press Train.`;
    const trMin = R ? Math.min(R.tr[2], R.tr[3]) : NaN;
    $("#v93Res").innerHTML = resCells([
      ["Worst-group accuracy", R ? pct(R.e.worst) : "–", "balanced test set · " + band("w")],
      ["Average accuracy", R ? pct(R.e.avg) : "–", "test groups in training proportions · " + band("a")],
      ["Minority groups, training accuracy", R ? pct(trMin) : "–", "the lower of the two · " + band("m")],
      ["Minority training examples", R ? String(R.cnt[2] + R.cnt[3]) : "–", "of 600"]
    ]);
    curves(); bars(R);
  }
  function curves() {
    const svg = $("#v93Cur"); if (!svg) return; svg.innerHTML = ""; const mu = css("--muted"), ln = css("--line");
    const x0 = 44, x1 = 316, y0 = 26, y1 = 166, X = s => x0 + s / 300 * (x1 - x0), Y = v => y1 - Math.max(0, Math.min(1, v)) * (y1 - y0);
    txt(svg, { x: 4, y: 14, "font-size": 12.5, fill: css("--ink") }, "worst-group test accuracy");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: ln, "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, pct(v, 0)); });
    [0, 100, 200, 300].forEach(s => txt(svg, { x: X(s), y: y1 + 15, "text-anchor": s === 300 ? "end" : "middle", "font-size": 11, fill: mu }, s === 300 ? "step 300" : String(s)));
    const list = runs.slice(); if (J) list.push({ k: J.k, curve: J.curve, live: true, e: null });
    if (!list.length) { txt(svg, { x: (x0 + x1) / 2, y: 100, "text-anchor": "middle", "font-size": 12, fill: mu }, "press Train"); return; }
    list.forEach(r => { const sel = r.live || (!J && key(r.k) === key(cur())), c = css(COL[r.k.m]);
      if (r.curve.length) svgEl("path", { d: r.curve.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1].worst).toFixed(1)).join(""), fill: "none", stroke: c, "stroke-width": sel ? 2.8 : 1.4, "stroke-dasharray": r.k.wd > 0.001 ? "5 3" : "0", opacity: sel ? 1 : 0.7 }, svg);
      if (r.k.m === "dfr" && r.e) { const yy = Y(r.e.worst), xx = x1 + 8; svgEl("path", { d: `M${xx - 6} ${yy}L${xx} ${yy - 6}L${xx + 6} ${yy}L${xx} ${yy + 6}Z`, fill: c, opacity: sel ? 1 : 0.7 }, svg); } });
  }
  function bars(R) {
    const svg = $("#v93Bar"); if (!svg) return; svg.innerHTML = ""; const mu = css("--muted"), ln = css("--line"), ink = css("--ink");
    const x0 = 44, x1 = 322, y0 = 34, y1 = 150, Y = v => y1 - v * (y1 - y0), bw = (x1 - x0) / 4;
    txt(svg, { x: 4, y: 14, "font-size": 12.5, fill: ink }, "accuracy by group (bar: test; line: training)");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: ln, "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, pct(v, 0)); });
    GN.forEach((g, i) => { const xc = x0 + bw * (i + 0.5), [a, b] = g.split(" · ");
      txt(svg, { x: xc, y: y1 + 15, "text-anchor": "middle", "font-size": 10.5, fill: i >= 2 ? css("--bad") : mu }, a);
      txt(svg, { x: xc, y: y1 + 28, "text-anchor": "middle", "font-size": 10.5, fill: i >= 2 ? css("--bad") : mu }, "on " + b);
      if (!R) return;
      const c = css(COL[R.k.m]), v = R.e.ga[i];
      svgEl("rect", { x: xc - bw * 0.3, y: Y(v), width: bw * 0.6, height: y1 - Y(v), fill: c, opacity: 0.85 }, svg);
      svgEl("line", { x1: xc - bw * 0.38, x2: xc + bw * 0.38, y1: Y(R.tr[i]), y2: Y(R.tr[i]), stroke: ink, "stroke-width": 2 }, svg);
      txt(svg, { x: xc, y: Math.min(Y(v), Y(R.tr[i])) - 5, "text-anchor": "middle", "font-size": 11, fill: ink }, pct(v, 0)); });
    if (!R) txt(svg, { x: (x0 + x1) / 2, y: 90, "text-anchor": "middle", "font-size": 12, fill: mu }, "train this setting to see its groups");
  }
  function legend() { $("#v93Leg").innerHTML = METHODS.map(m => `<span class="rs-key"><i style="border-top:4px solid ${css(COL[m])}"></i>${NAME[m]}</span>`).join("") + `<span class="rs-key"><i style="border-top:2px dashed ${css("--ink")}"></i>dashed: strong ℓ2</span><span class="rs-key">◆ DFR after its last layer is retrained</span>`; }
  function init() {
    segInit("v93M", method, v => { method = +v; render(); });
    segInit("v93Wd", wdi, v => { wdi = +v; render(); });
    segInit("v93Seed", seed, v => { seed = +v; render(); });
    $("#v93P").addEventListener("input", e => { pi = +e.target.value; render(); });
    $("#v93Run").addEventListener("click", () => start([cur()]));
    $("#v93All").addEventListener("click", () => start(METHODS.map(m => Object.assign(cur(), { m }))));
    $("#v93Stop").addEventListener("click", () => { stop(); render(); });
    Course.onCleanup(stop); buttons(false); legend(); render();
  }
  return { init, render: () => { legend(); render(); }, BANDS, core: LabCore };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Shortcut", "A decision rule that works on the training data and an i.i.d. test split but fails where the intended rule would not (new site, broken correlation). Shows up between validation and deployment, not between training and validation."],
  ["Why training finds shortcuts", "Simplicity bias (the simplest predictive feature is learned first and may be used alone), early features suppress later ones, and the few counterexamples can be memorized."],
  ["Simplicity bias (Shah et al. 2020)", "Linear + slab features, both perfectly predictive: networks use only the linear one. Randomize it: AUC ≈ 0.5. Randomize the slabs: AUC 1.00."],
  ["Cue-conflict test", "1,280 style-transferred images, 16 classes. Shape bias = shape / (shape + texture) decisions. People 95.9%, ResNet-50 22.1%, VGG-16 17.2%; Stylized-ImageNet ResNet-50 81%; ViT-22B 87%."],
  ["What moves shape bias", "Stylized training, naturalistic augmentation (colour, noise, blur), centre instead of random crops (19.5 → 28.4%), scale and ViTs. Architecture and objective matter less than data and augmentation."],
  ["Finding shortcuts", "Aggregated attributions, metadata slices, slice discovery (Domino), counterfactual edits with a control edit, and a probe that predicts the site (Zech: 99.95%)."],
  ["Groups and the two numbers", "Group = label × attribute. Report average accuracy (training mix) and worst-group accuracy with its size. Waterbirds ERM: 97.3% average, 60.0% worst."],
  ["Waterbirds", "CUB birds on Places backgrounds, 95% aligned. 4,795 training images: 3,498 / 184 / 56 / 1,057 (land–land, land–water, water–land, water–water). Test balanced within each bird type."],
  ["Reweighting, subsampling, Group DRO", "Equal group weights; cut groups to the smallest; minimize the worst group's loss with online weights q_g ∝ q_g e^{η R̂_g}. All need group labels and, for deep nets, strong ℓ2 or early stopping."],
  ["Why regularization", "A network can memorize the minority examples, so every group's training loss → 0 and the weights stop mattering. Waterbirds Group DRO: 76.9% worst with standard regularization, 84.6% with strong ℓ2, 86.0% with early stopping."],
  ["JTT and DFR", "JTT: upweight the errors of a briefly trained ERM model (86.7% worst on Waterbirds). DFR: refit the last layer on a small balanced held-out set (92.9%). Both still need group labels on validation to tune."],
  ["IRM", "Find features on which one classifier is optimal in every environment; IRMv1 penalizes ‖∇_w R^e(w·Φ)‖² at w = 1. Needs environments that disagree (E > d_e in the linear case); DomainBed: careful ERM is as good."]
];

/* ================= questions ================= */
const QS = [
  { id: "shape", type: "numeric", diff: 1,
    stem: "<p>On cue-conflict images, a model's top answer matched the shape class 320 times and the texture class 960 times; its other answers matched neither. What is its shape bias, in percent?</p>",
    answer: 25, tol: 0.5, unit: "%",
    mistakes: { 33.3: "That divides shape decisions by texture decisions. Divide by shape + texture decisions (1,280).", 75: "That is the texture share, not the shape share." },
    explain: "<p>Shape bias = 320 / (320 + 960) = 25%. Answers matching neither class are left out of both the numerator and the denominator. 25% is close to ResNet-50's 22.1% in Geirhos et al.; people are at 95.9%.</p>" },
  { id: "def", type: "single", diff: 1,
    stem: "<p>Which statement best separates a shortcut from overfitting?</p>",
    options: [
      ["A shortcut gives high training accuracy and low validation accuracy.", "That is overfitting: a gap between training and i.i.d. validation."],
      ["A shortcut generalizes to an i.i.d. test split and fails when the correlation it relies on breaks; overfitting already fails on the i.i.d. split.", "Correct. A shortcut sits between i.i.d. and out-of-distribution performance, so only a test that breaks the correlation reveals it."],
      ["A shortcut only happens in small networks.", "No. Large networks take shortcuts too, and can even memorize the counterexamples."],
      ["A shortcut is always fixed by stronger regularization.", "No: a regularized model prefers the simplest predictive feature, often the shortcut. In Sagawa et al., strong ℓ2 made ERM's worst group worse (60.0 → 21.3%)."]
    ], correct: [1],
    explain: "<p>Geirhos et al. (2020) place shortcuts among the rules that solve the i.i.d. test but not the out-of-distribution test.</p>" },
  { id: "worst", type: "numeric", diff: 1,
    stem: "<p>The four group test accuracies of a model are 99%, 98%, 62% and 70%. What is its worst-group accuracy, in percent?</p>",
    answer: 62, tol: 0.1, unit: "%",
    mistakes: { 82.25: "That is the balanced average of the four groups, not the worst group.", 99: "That is the best group." },
    explain: "<p>Worst group: 62%. The balanced average would be 82.25%, and an i.i.d. test split dominated by the first two groups could still report above 95%.</p>" },
  { id: "idacc", type: "numeric", diff: 2,
    stem: "<p>In training, 95% of examples are in majority groups, where the model is 99% accurate, and 5% in minority groups, where it is 40% accurate. A test split with the training proportions reports what accuracy, in percent?</p>",
    answer: 96.05, tol: 0.05, unit: "%",
    mistakes: { 69.5: "That is the balanced average (50/50). Weight by the 95/5 training proportions.", 40: "That is the minority accuracy.", 81.3: "That would be a deployment with 30% minority cases." },
    explain: "<p>0.95 × 99 + 0.05 × 40 = 96.05%. Deployed where minorities are 30% of cases, the same model scores 0.7 × 99 + 0.3 × 40 = 81.3%. Only the worst group (40%) is a bound for every mix.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of publication, earliest first.</p>",
    items: ["Name That Dataset: an unbiased look at dataset bias", "Hospital shortcuts in pneumonia models (Zech et al.)", "ImageNet-trained CNNs are biased towards texture", "Group DRO and the Waterbirds benchmark (ICLR)", "Last-layer retraining (DFR)"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>2011 → 2018 → 2019 (ICLR) → 2020 (ICLR; arXiv in late 2019) → 2022 (arXiv; ICLR 2023).</p>" },
  { id: "sbias", type: "single", diff: 2,
    stem: "<p>A network is trained on data where a linear feature and a slab feature each predict the label perfectly. On test data, shuffling the linear feature across examples gives 50.6% accuracy; shuffling the slab feature gives 100%. Trained with the linear feature hidden, the same network reaches 100% from the slabs. What does this show?</p>",
    options: [
      ["The network is too small to learn the slab feature.", "No: with the linear feature hidden it learns the slabs to 100%."],
      ["The network relies only on the linear feature, although it could learn the slabs: once the simple feature drives the loss to zero, nothing pushes it to learn the complex one.", "Correct. This is the extreme simplicity bias of Shah et al. If the linear feature were a background, the model would be at chance once the background is randomized."],
      ["The slab feature is noisier than the linear feature.", "No: both are perfectly predictive in this setting."],
      ["Shuffling a feature is not a valid test of reliance.", "Shuffling keeps a feature's distribution and destroys its information about the label, which is exactly what a reliance test needs."]
    ], correct: [1],
    explain: "<p>The widget in section 2 shows this for 3, 5 and 7 slabs and all five seeds. With a linear feature that is right on only 90% of examples, the network starts with it and later moves onto the slabs.</p>" },
  { id: "memo", type: "single", diff: 2,
    stem: "<p>A network trained with group-balanced weights on a Waterbirds-like dataset reaches 100% training accuracy on both minority groups but only 35% test accuracy on the worst one. What is the most likely explanation, and the fix?</p>",
    options: [
      ["The group weights were too small; multiply them by 10.", "If every group's training loss is near zero, any weights give nearly the same objective. Larger weights do not change that."],
      ["The network memorized the few minority training examples, so all group losses went to zero and reweighting had nothing to act on. Use strong ℓ2 or early stopping chosen on worst-group validation accuracy, or subsample the groups.", "Correct. This is Sagawa et al.'s finding: Group DRO's worst group went from 76.9% to 84.6–86.0% with strong regularization. The lab reproduces it."],
      ["The test set is mislabelled.", "Possible in principle, but 100% training against 35% test on one group is the signature of memorization."],
      ["Group weighting cannot work for neural networks.", "It works with regularization: 88.0% worst-group for reweighting on Waterbirds after tuning (Sagawa et al., table 3)."]
    ], correct: [1],
    explain: "<p>Check the training accuracy of the minority groups: 100% means memorized, not learned.</p>" },
  { id: "nolabels", type: "multi", diff: 2,
    stem: "<p>Which methods improve worst-group accuracy without group labels for the whole training set? Select all that apply.</p>",
    options: [
      ["JTT: train ERM briefly, upweight its misclassified training examples, retrain", "Correct: the error set stands in for the group labels."],
      ["DFR: refit only the last layer on a small group-balanced held-out set", "Correct: group labels are needed only for that small set."],
      ["Group-balanced subsampling (SUBG)", "Needs the group of every training example to know what to drop."],
      ["Group DRO", "Needs the group of every training example for its per-group losses."],
      ["Training plain ERM for longer", "Usually no better, and it lets the network memorize the minority examples."]
    ], correct: [0, 1],
    explain: "<p>All of them still need group labels on the validation set to choose hyperparameters and to measure worst-group accuracy; without them you select by average accuracy, which favours the shortcut.</p>" },
  { id: "texture", type: "multi", diff: 2,
    stem: "<p>Which of these raised the shape bias of ImageNet models in the studies discussed in this lesson? Select all that apply.</p>",
    options: [
      ["Training on Stylized-ImageNet", "Correct: ResNet-50 went from 22% to 81% (Geirhos et al.)."],
      ["Naturalistic augmentation: colour distortion, noise, blur", "Correct: up to 62.2% for a ResNet-50 (Hermann et al.)."],
      ["Using centre crops instead of random crops", "Correct: 19.5% → 28.4% in Hermann et al. Random crops cut away outlines and keep texture."],
      ["Standard random-crop augmentation", "The opposite: Hermann et al. found it increases texture bias."],
      ["Scaling up a ViT and its pretraining data", "Correct: ViT-22B decides by shape in 87% of cue conflicts."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Texture bias is mostly learned from the data and the augmentation; the architecture and objective change it less.</p>" },
  { id: "ldm", type: "numeric", diff: 3,
    stem: "<p>A linear classifier scores w<sub>c</sub>·x<sub>c</sub> + w<sub>s</sub>·x<sub>s</sub>. For positive examples of a minority group, x<sub>c</sub> ~ N(1, 1) and x<sub>s</sub> ~ N(−1, 0.3²): the spurious feature points the wrong way. With w<sub>c</sub> = 1.8 and w<sub>s</sub> = 2.6, what share of these examples is classified correctly (score &gt; 0)? Give a percentage.</p>",
    answer: 34.2, tol: 1, unit: "%",
    mistakes: { 84.1: "That ignores the spurious term: Φ(1) is the core feature alone.", 65.8: "That is the error rate. The mean score is negative, so most are wrong.", 34.5: "Close: check that the standard deviation includes the 0.3 of x_s: √(1.8² + (2.6 × 0.3)²)." },
    explain: "<p>Mean score 1.8 − 2.6 = −0.8; standard deviation √(1.8² + (2.6 × 0.3)²) = √3.848 = 1.96. P(score &gt; 0) = Φ(−0.8 / 1.96) = Φ(−0.41) = 34.2%. On the majority group the same classifier is right Φ(4.4 / 1.96) = 98.8% of the time.</p>" },
  { id: "neff", type: "numeric", diff: 3,
    stem: "<p>A training set has four groups of 400, 400, 20 and 20 examples. You weight every group equally (each example weighted by 1/(4 n<sub>g</sub>)). What is the effective sample size of the weighted loss, (Σw)² / Σw²? Round to the nearest whole number.</p>",
    answer: 152, tol: 1, unit: "examples",
    mistakes: { 840: "That is the number of examples; unequal weights reduce the effective size.", 80: "That is the size after subsampling every group to 20. Reweighting keeps the large groups, so it is a bit higher.", 40: "That counts only the minority examples." },
    explain: "<p>With group-balanced weights, n<sub>eff</sub> = G² / Σ(1/n<sub>g</sub>) = 16 / (2/400 + 2/20) = 16 / 0.105 = 152.4. The small groups dominate. For Waterbirds the same formula gives 652 of 4,795.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A team reports worst-group accuracy for a model trained with group reweighting. What is wrong with this evaluation?</p><pre><code>model = train(train_set, group_weights=inv_freq(train_set.groups))\nbest = None\nfor ckpt in checkpoints:\n    wga = worst_group_acc(ckpt, test_set)\n    if best is None or wga &gt; best[0]:\n        best = (wga, ckpt)\nprint(\"worst-group accuracy:\", best[0])</code></pre>",
    options: [
      ["Reweighting should use group frequencies, not inverse frequencies.", "Inverse frequency is correct: it makes every group contribute equally."],
      ["The checkpoint is chosen on the test set, so the reported worst-group accuracy is optimistically biased. Choose on a validation set with group labels and evaluate the test set once.", "Correct. Worst-group accuracy is noisy and very sensitive to the stopping point, which makes selecting on the test set especially misleading."],
      ["Worst-group accuracy should be averaged over the groups.", "That would be the balanced average, a different metric."],
      ["Checkpoints should never be compared.", "Comparing checkpoints is early stopping, which is fine and important here, on validation data."]
    ], correct: [1],
    explain: "<p>The maximum over many noisy checkpoints is biased upwards even if no checkpoint is truly better. The same Waterbirds ERM is reported between 60% and 86% depending on how it was selected.</p>" },
  { id: "irm", type: "single", diff: 3,
    stem: "<p>You train with IRMv1 on data from a single environment (one hospital). Compared with ERM, what do you get?</p>",
    options: [
      ["A model free of the hospital's spurious correlations, because IRM finds invariant features.", "With one environment nothing can be invariant or not: there is nothing to compare."],
      ["Essentially ERM: at any ERM optimum over a family closed under scaling, the derivative of the risk with respect to the output scale is zero, so the IRMv1 penalty is already zero.", "Correct (M4). IRM can only remove correlations that differ between environments, and in the linear case needs more environments than spurious dimensions."],
      ["A model with lower training loss than ERM.", "The penalty can only add to the loss; with one environment it adds nothing at the ERM optimum."],
      ["Training diverges, because the penalty is undefined.", "It is defined; it is just zero at the ERM solution."]
    ], correct: [1],
    explain: "<p>The same happens with several environments that share the same spurious correlation. Colored MNIST works because its two training environments disagree (colour wrong on 10% against 20% of images).</p>" },
  { id: "dfr", type: "single", diff: 3,
    stem: "<p>In the lab, last-layer retraining (DFR) on a network trained with standard ℓ2 reaches 56–73% worst-group accuracy at 95% alignment, but on a network trained with strong ℓ2 only 31–49%. Why?</p>",
    options: [
      ["Strong ℓ2 makes the held-out set unbalanced.", "The held-out set is the same balanced set in both cases."],
      ["DFR can only re-weigh features the backbone kept. Strong ℓ2 prunes hidden units the ERM head did not need, the core feature among them, so the new head has little core signal to find.", "Correct. DFR rests on the backbone having learned the core feature; in the paper it runs on a normally trained, ImageNet-pretrained backbone."],
      ["Strong ℓ2 causes the network to memorize the minority groups.", "The opposite: with strong ℓ2, ERM's minority training accuracy drops to 18–39%."],
      ["DFR needs more steps with strong ℓ2.", "The head is a small logistic regression fitted to convergence in both cases."]
    ], correct: [1],
    explain: "<p>A useful check before DFR: train a linear probe on the frozen features with a balanced labelled sample and see whether it separates the core classes in every group.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mech", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain shortcut learning with two real examples. Why does gradient-based training find shortcuts, and why does an i.i.d. test set not reveal them?",
    model: `<ul>
<li><b>Definition:</b> a decision rule that works on the training distribution and an i.i.d. test split but not where the intended rule would (Geirhos et al. 2020).</li>
<li><b>Examples:</b> pneumonia models that could identify the hospital system (99.95% for NIH images) when pneumonia rates differed 34.2% against 1.2% between hospitals; AUC 0.931 internally against 0.815 at a new hospital (Zech et al. 2018). ImageNet ResNet-50 deciding by texture in cue conflicts (22.1% shape against 95.9% for people). Waterbirds: 97.3% average, 60.0% worst group. A Fisher-vector classifier recognizing horses by a source tag (Lapuschkin et al.).</li>
<li><b>Why training finds them:</b> ERM minimizes average loss; a simple feature that predicts most examples reduces it fastest (simplicity bias; Shah et al.: networks use only the linear feature when both linear and slab features are perfect); once the loss is small nothing pushes for a harder feature; the few counterexamples have a small share of the loss and a large network can memorize them.</li>
<li><b>Why i.i.d. tests miss them:</b> the test split has the same correlations in the same proportions, so the shortcut is rewarded there too. Only data that breaks the correlation (new sites, balanced groups, counterfactual edits) reveals it.</li>
</ul>`,
    must: ["Defines a shortcut as working in distribution and failing out of distribution", "Two concrete examples, at least one with numbers", "Explains why the i.i.d. test split shares the shortcut"],
    nice: ["Simplicity bias with Shah et al.'s experiment", "Memorization of the minority examples"],
    senior: ["Turns it into evaluation design: hold out the deployment unit, report worst group, keep a counterfactual set"],
    flags: ["Calls it overfitting", "Claims more epochs or a bigger model fixes it"],
    follow: ["How would you find a shortcut nobody suspects?", "Do ViTs have less texture bias, and why?", "Can a background ever be a legitimate feature?"] },
  { id: "lin", code: "M", label: "Derivation", diff: 3,
    prompt: "With x_c ~ N(yμ_c, σ_c²) and x_s ~ N(a·y·μ_s, σ_s²), where a = +1 in majority groups and −1 in minority groups, derive the accuracy of the linear classifier sign(w_c x_c + w_s x_s) on each group. Explain why ERM puts a large weight on x_s when σ_s is small and minorities are rare, and what equal group weights change.",
    model: `<ul>
<li><b>Score for y = +1:</b> Gaussian with mean w_cμ_c + a·w_sμ_s and variance w_c²σ_c² + w_s²σ_s² (independent features).</li>
<li><b>Group accuracy:</b> Φ((w_cμ_c + a·w_sμ_s) / √(w_c²σ_c² + w_s²σ_s²)). Majority groups gain from w_s; minority groups fall below 50% once w_sμ_s &gt; w_cμ_c.</li>
<li><b>Example:</b> μ = 1, σ_c = 1, σ_s = 0.3, w_c = 1.78, w_s = 2.63: minority Φ(−0.85/1.95) = 33%, majority 98.8%.</li>
<li><b>Why ERM weights x_s:</b> pooled over training, E[x_s | y] = (2p − 1)yμ_s with small within-group variance σ_s², plus 4p(1 − p)μ_s² from the minority. Its signal-to-noise ratio is high when σ_s is small and p near 1, so a near-optimal linear rule (LDA-like) gives it a large weight.</li>
<li><b>Equal group weights:</b> the effective p is 1/2, so E[x_s | y] = 0 and x_s carries no information; its weight goes to 0 and every group gets Φ(μ_c/σ_c) = 84%, at the cost of majority accuracy.</li>
</ul>`,
    must: ["Correct mean and variance of the score per group", "Accuracy formula with Φ", "Why rare minorities and small σ_s make x_s attractive"],
    nice: ["Worked number", "Equal weights remove the spurious signal"],
    senior: ["Points out that a deep network can memorize the minority instead, so the linear analysis needs regularization to carry over"],
    flags: ["Forgets σ_s in the variance", "Claims the spurious weight is always zero under ERM"],
    follow: ["What if the minority labels are noisy?", "How does strong ℓ2 change the ERM solution here?", "What does JTT approximate in this model?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A camera-trap species classifier is 95% accurate on held-out images but 60% accurate at newly installed cameras. Investigate and fix.",
    model: `<ul>
<li><b>Check the split first:</b> the held-out images almost certainly come from the same cameras as training, so a location shortcut is rewarded there. Re-split by camera location and re-measure.</li>
<li><b>Diagnose:</b> accuracy per location; predictions on empty frames (should be "empty", a background-only model will name a species); aggregated attribution on the background; counterfactual crops (animals pasted onto other locations' backgrounds) with a control edit; a probe that predicts the camera from the features.</li>
<li><b>Fix the data and pipeline:</b> detect animals first and classify the crops; collect from more locations; balance species across locations where possible; background augmentation.</li>
<li><b>Fix the training if needed:</b> location × species groups with subsampling or Group DRO, or refit the last layer on a balanced set from held-out locations; select all hyperparameters on location-held-out worst-group accuracy.</li>
<li><b>Process:</b> monitor per-location accuracy after deployment; label a small sample at each new location.</li>
</ul>`,
    must: ["Spots the location leak in the split", "Per-location slicing and a counterfactual test", "A data or pipeline fix (crop with a detector, more locations)"],
    nice: ["Empty-frame test", "Group-robust training or last-layer retraining with location groups"],
    senior: ["Changes model selection to location-held-out worst-group accuracy and plans monitoring per site"],
    flags: ["Only adds augmentation", "Retrains on the same split and reports the same number"],
    follow: ["How do you choose hyperparameters without leaking locations?", "What if the detector itself has a location bias?", "How many labelled images do you need from a new site?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare reweighting, group-balanced subsampling, Group DRO, JTT and last-layer retraining (DFR): what each needs, how each works, when each fails, and which you would try first.",
    model: `<ul>
<li><b>Reweighting:</b> equal group weights in the loss. Needs training group labels. Fails when the network memorizes the minority: all group losses go to zero (Sagawa: needs strong ℓ2 or early stopping). Increases variance (n_eff = G²/Σ1/n_g; 652 of 4,795 on Waterbirds).</li>
<li><b>Subsampling:</b> cut every group to the smallest. Needs training group labels. Removes the correlation, cannot memorize around it; throws away data, high variance with tiny groups. Strong in practice (Idrissi: 89.1% worst on Waterbirds against 85.5% for tuned ERM).</li>
<li><b>Group DRO:</b> minimize the worst group's loss with online exponentiated weights. Needs group labels and strong regularization; extra hyperparameters (η_q, adjustment C); sensitive to noisy groups. 91.4% on Waterbirds after tuning.</li>
<li><b>JTT:</b> upweight the training errors of an early-stopped ERM model. No training group labels; fails if the identification model memorized the minority or the shortcut is weak (errors are then hard or mislabelled examples). 86.7% on Waterbirds.</li>
<li><b>DFR:</b> refit only the last layer on a small group-balanced held-out set. Group labels for a few hundred images; cheap; fails if the backbone lost the core feature. 92.9% on Waterbirds.</li>
<li><b>All:</b> need group labels on validation to tune; compare them under the same model selection. First try: subsampling or DFR, tuned on worst-group validation accuracy.</li>
</ul>`,
    must: ["What labels each method needs", "The memorization and regularization point", "At least one failure mode for JTT and for DFR"],
    nice: ["Numbers from the papers", "Variance of reweighting"],
    senior: ["Insists on the same model selection for all, and on validation group labels even for 'label-free' methods"],
    flags: ["Says JTT or DFR need no group labels at all", "Ranks methods by one paper's table without considering tuning"],
    follow: ["How would you combine DFR with JTT's error set?", "What changes when there are 20 groups, not 4?", "How do label errors interact with Group DRO?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design an evaluation and mitigation process to find and prevent shortcuts before deploying a model that grades product defects across five factories.",
    model: `<ul>
<li><b>Intended rule and deployment:</b> defects judged from the part, the same at every factory; list what differs between factories (cameras, lighting, fixtures, part variants, defect rates).</li>
<li><b>Metadata:</b> record factory, line, camera, lighting, variant, lot and date for every image; define groups as label × factory (and line).</li>
<li><b>Splits:</b> hold out whole lines, factories and a later time period; never random images.</li>
<li><b>Shortcut probes:</b> can a classifier predict the factory or line from the images? Do defect rates differ by factory? Aggregated attributions on fixtures and stamps; counterfactual set with fixtures swapped or masked; synthetic defects on clean parts.</li>
<li><b>Mitigation:</b> collect defects across all lines; crop to the part; augment lighting and background; group-balanced subsampling or last-layer retraining on balanced data; tune on worst-group validation accuracy.</li>
<li><b>Release gate and monitoring:</b> minimum worst-group recall per factory with group sizes; counterfactual set as a regression test; per-factory monitoring after launch and a feedback loop for a new factory.</li>
</ul>`,
    must: ["Metadata and groups by factory", "Held-out factories or lines", "Worst-group metrics with stress tests"],
    nice: ["Site-prediction probe", "Release gate on worst-group recall"],
    senior: ["Handles different defect rates by factory explicitly, and plans monitoring and data collection for new factories"],
    flags: ["Random split only", "No metadata"],
    follow: ["A factory has very few defects: what do you do?", "Which metric gates the release, and why?", "How would you notice a new shortcut after deployment?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l03",
  setup() {
    Sb.init(); Wm.init(); Sp.init(); Lab.init();
    Course.onTheme(() => { Sb.render(); Wm.render(); Sp.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
