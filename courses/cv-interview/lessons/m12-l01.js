/* Lesson 12.1 · Contrastive image–text pretraining */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";
const softmax = (l) => { const m = Math.max(...l), e = l.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0); return e.map(x => x / s); };
const nrm = (a) => { const n = Math.hypot(...a) || 1; return a.map(x => x / n); };
const vadd = (a, b) => a.map((x, i) => x + b[i]);
const vdot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
/* data colours: the colour of a drawn object is what its caption names, so these are data, not theme colours (as for the lab's images) */
const dataRGB = (rgb) => `rgb(${rgb.map(v => Math.round(255 * Math.min(1, Math.max(0, v)))).join(",")})`;


/*CORE-START*/
const ZsCore = (function () {
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gaussOf(u) { let spare = null; return () => { if (spare !== null) { const s = spare; spare = null; return s; } let a, b, r; do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0); const f = Math.sqrt(-2 * Math.log(r) / r); spare = b * f; return a * f; }; }
  function hsv(h, s, v) { h = ((h % 1) + 1) % 1; const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6]; }
  const SZ = 10, NPIX = SZ * SZ, DIN = 3 * NPIX;
  const COLS = ["red", "orange", "yellow", "green", "blue", "purple"], HUE = [0, 0.075, 0.155, 0.33, 0.62, 0.79];
  const SHAPES = ["circle", "square", "triangle", "cross"], SIZES = ["small", "large"];
  /* held-out colour–shape pairs: never in a training caption or image */
  const HELD = [[0, 2], [1, 3], [2, 0], [3, 1], [4, 3], [5, 0]];
  const isHeld = (c, s) => HELD.some(p => p[0] === c && p[1] === s);
  const VOCAB = ["a"].concat(SIZES, COLS, SHAPES);
  const NV = VOCAB.length, NC = COLS.length, NS = SHAPES.length, NK = NC * NS;
  function inShape(k, u, v) {
    const au = Math.abs(u), av = Math.abs(v);
    if (Math.max(au, av) > 1) return false;
    if (k === 0) return u * u + v * v <= 1;
    if (k === 1) return au <= 0.8 && av <= 0.8;
    if (k === 2) return v <= 0.8 && v >= -0.9 && au <= (v + 0.9) * 0.6;
    return au <= 0.3 || av <= 0.3;
  }
  function params(c, s, z, u) {
    const r = z === 0 ? 2.0 + 0.6 * u() : 3.4 + 0.8 * u();
    return { c, s, z, r, cx: SZ / 2 + (u() - 0.5) * 2, cy: SZ / 2 + (u() - 0.5) * 2,
      fg: hsv(HUE[c] + (u() - 0.5) * 0.05, 0.75 + 0.25 * u(), 0.75 + 0.25 * u()), bg: 0.05 + 0.25 * u() };
  }
  function render(p, out, g) {
    const ss = 3;
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      let cov = 0;
      for (let a = 0; a < ss; a++) for (let b = 0; b < ss; b++) if (inShape(p.s, (x + (b + 0.5) / ss - p.cx) / p.r, (y + (a + 0.5) / ss - p.cy) / p.r)) cov++;
      cov /= ss * ss; const i = y * SZ + x;
      for (let ch = 0; ch < 3; ch++) out[i * 3 + ch] = p.bg + cov * (p.fg[ch] - p.bg) + (g ? 0.03 * g() : 0);
    }
    return out;
  }
  /* a random training pair: colour, shape (not held out) and size; caption "a {size} {colour} {shape}" */
  function sample(u, held) {
    let c, s;
    do { c = Math.floor(u() * NC); s = Math.floor(u() * NS); } while (isHeld(c, s) !== !!held);
    const z = Math.floor(u() * 2);
    return params(c, s, z, u);
  }
  const caption = (p) => [0, 1 + p.z, 3 + p.c, 3 + NC + p.s];
  /* image tower: 300 pixel values → 48 ReLU units → linear projection to 16 (no bias) → L2-normalize.
     text tower: sum of learned word vectors (13 words × 16) → L2-normalize. Logit scale exp(t): t learned from ln(1/0.07), capped at ln 100, or fixed. */
  const HID = 48, D = 16;
  function mat(n, s, g) { const W = new Float32Array(n); for (let k = 0; k < n; k++) W[k] = g() * s; return W; }
  function makeNet(seed) {
    const g = gaussOf(rngU(seed * 7 + 3));
    const P = mat(HID * D, Math.sqrt(1 / HID), g), E = mat(NV * D, Math.sqrt(1 / 4), g);
    const W1 = mat(DIN * HID, Math.sqrt(2 / DIN), g);
    return { c1: { W: W1, b: new Float32Array(HID), gW: new Float32Array(W1.length), gb: new Float32Array(HID), m: [new Float32Array(W1.length), new Float32Array(HID)], v: [new Float32Array(W1.length), new Float32Array(HID)] }, P, gP: new Float32Array(P.length), E, gE: new Float32Array(E.length),
      t: Math.log(1 / 0.07), gt: 0, ad: { P: [new Float32Array(P.length), new Float32Array(P.length)], E: [new Float32Array(E.length), new Float32Array(E.length)], t: [0, 0] }, step: 0 };
  }
  function imgF(net, X, n) {
    const L = net.c1, I = DIN, Hd = HID, h = new Float32Array(n * Hd), g = new Float32Array(n * D), z = new Float32Array(n * D), nr = new Float32Array(n);
    for (let r = 0; r < n; r++) { const hb = r * Hd; for (let o = 0; o < Hd; o++) h[hb + o] = L.b[o];
      for (let k = 0; k < I; k++) { const v = X[r * I + k]; if (v === 0) continue; const wk = k * Hd; for (let o = 0; o < Hd; o++) h[hb + o] += v * L.W[wk + o]; }
      for (let o = 0; o < Hd; o++) if (h[hb + o] < 0) h[hb + o] = 0; }
    for (let r = 0; r < n; r++) { for (let k = 0; k < Hd; k++) { const hv = h[r * Hd + k]; if (hv === 0) continue; for (let o = 0; o < D; o++) g[r * D + o] += hv * net.P[k * D + o]; }
      let s = 0; for (let o = 0; o < D; o++) s += g[r * D + o] ** 2; s = Math.sqrt(s) + 1e-8; nr[r] = s; for (let o = 0; o < D; o++) z[r * D + o] = g[r * D + o] / s; }
    return { n, X, h, z, nr };
  }
  function txtF(net, T, n) {
    const g = new Float32Array(n * D), z = new Float32Array(n * D), nr = new Float32Array(n);
    for (let r = 0; r < n; r++) { for (const w of T[r]) for (let o = 0; o < D; o++) g[r * D + o] += net.E[w * D + o];
      let s = 0; for (let o = 0; o < D; o++) s += g[r * D + o] ** 2; s = Math.sqrt(s) + 1e-8; nr[r] = s; for (let o = 0; o < D; o++) z[r * D + o] = g[r * D + o] / s; }
    return { T, n, z, nr };
  }
  const unnorm = (z, nr, dz, n) => { const dg = new Float32Array(n * D); for (let r = 0; r < n; r++) { let d = 0; for (let k = 0; k < D; k++) d += z[r * D + k] * dz[r * D + k]; for (let k = 0; k < D; k++) dg[r * D + k] = (dz[r * D + k] - z[r * D + k] * d) / nr[r]; } return dg; };
  function imgB(net, c, dz) {
    const n = c.n, dg = unnorm(c.z, c.nr, dz, n), L = net.c1, I = DIN, Hd = HID, dh = new Float32Array(Hd), act = new Int32Array(Hd);
    for (let r = 0; r < n; r++) {
      let na = 0;
      for (let k = 0; k < Hd; k++) { const hv = c.h[r * Hd + k]; let s = 0; for (let o = 0; o < D; o++) { const d = dg[r * D + o]; net.gP[k * D + o] += hv * d; s += net.P[k * D + o] * d; } dh[k] = hv > 0 ? s : 0; L.gb[k] += dh[k]; if (hv > 0) act[na++] = k; }
      for (let k = 0; k < I; k++) { const v = c.X[r * I + k]; if (v === 0) continue; const wk = k * Hd; for (let a = 0; a < na; a++) { const o = act[a]; L.gW[wk + o] += v * dh[o]; } }
    }
  }
  function txtB(net, c, dz) { const dg = unnorm(c.z, c.nr, dz, c.n); for (let r = 0; r < c.n; r++) for (const w of c.T[r]) for (let o = 0; o < D; o++) net.gE[w * D + o] += dg[r * D + o]; }
  /* symmetric InfoNCE over the B × B matrix; returns loss, per-row accuracy and gradients.
     Cosines are at most 1, so exp(s·(cos − 1)) never overflows and serves both the row and the column softmax. */
  function clipLoss(zi, zt, n, t) {
    const s = Math.exp(t), L = new Float64Array(n * n), E = new Float64Array(n * n), rs = new Float64Array(n), cs = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let v = 0; for (let k = 0; k < D; k++) v += zi[i * D + k] * zt[j * D + k]; L[i * n + j] = v; const e = Math.exp(s * (v - 1)); E[i * n + j] = e; rs[i] += e; cs[j] += e; }
    let loss = 0, acc = 0;
    for (let i = 0; i < n; i++) { const d = s * (L[i * n + i] - 1); loss += (Math.log(rs[i]) - d + Math.log(cs[i]) - d) / (2 * n);
      let am = 0; for (let j = 1; j < n; j++) if (L[i * n + j] > L[i * n + am]) am = j; if (am === i) acc++; }
    const dzi = new Float32Array(n * D), dzt = new Float32Array(n * D); let dt = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const e = E[i * n + j], gg = (e / rs[i] + e / cs[j] - (i === j ? 2 : 0)) / (2 * n); if (gg === 0) continue; dt += gg * s * L[i * n + j];
      for (let k = 0; k < D; k++) { dzi[i * D + k] += s * gg * zt[j * D + k]; dzt[j * D + k] += s * gg * zi[i * D + k]; } }
    return { loss, acc: acc / n, dzi, dzt, dt };
  }
  function adamStep(Pm, Gr, M, V, lr, t) { const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t; for (let k = 0; k < Pm.length; k++) { const g = Gr[k]; M[k] = 0.9 * M[k] + 0.1 * g; V[k] = 0.999 * V[k] + 0.001 * g * g; Pm[k] -= lr * (M[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8); Gr[k] = 0; } }
  function update(net, lr, learnT) {
    const t = ++net.step;
    for (const L of [net.c1]) { adamStep(L.W, L.gW, L.m[0], L.v[0], lr, t); adamStep(L.b, L.gb, L.m[1], L.v[1], lr, t); }
    adamStep(net.P, net.gP, net.ad.P[0], net.ad.P[1], lr, t); adamStep(net.E, net.gE, net.ad.E[0], net.ad.E[1], lr, t);
    if (learnT) { const a = net.ad.t, g = net.gt; a[0] = 0.9 * a[0] + 0.1 * g; a[1] = 0.999 * a[1] + 0.001 * g * g; net.t -= lr * (a[0] / (1 - 0.9 ** t)) / (Math.sqrt(a[1] / (1 - 0.999 ** t)) + 1e-8); net.t = Math.min(Math.log(100), net.t); }
    net.gt = 0;
  }
  /* one training job, advanced step by step */
  function job(cfg) {
    const { B, steps, seed, lr, learnT, fixedT } = cfg;
    const net = makeNet(seed), u = rngU(seed * 31 + 7), g = gaussOf(rngU(seed * 31 + 8));
    if (!learnT) net.t = Math.log(1 / fixedT);
    const X = new Float32Array(B * DIN), tmp = new Float32Array(DIN);
    const J = { cfg, net, s: 0, losses: [], scales: [], dups: 0, X, P: [], T: [] };
    J.step = () => {
      J.s++; const T = [], keys = {}; J.P = []; J.T = T;
      for (let i = 0; i < B; i++) { const p = sample(u, false); J.P.push(p); render(p, tmp, g); X.set(tmp, i * DIN); T.push(caption(p)); const k = (p.z * NC + p.c) * NS + p.s; keys[k] = (keys[k] || 0) + 1; }
      let dup = 0; for (const k in keys) if (keys[k] > 1) dup += keys[k]; J.dups += dup / B;
      const ci = imgF(net, X, B), ct = txtF(net, T, B), r = clipLoss(ci.z, ct.z, B, net.t);
      imgB(net, ci, r.dzi); txtB(net, ct, r.dzt); net.gt = r.dt;
      update(net, lr * 0.5 * (1 + Math.cos(Math.PI * (J.s - 1) / steps)), learnT);
      J.losses.push(r.loss); J.scales.push(Math.exp(net.t));
    };
    return J;
  }
  /* fixed evaluation sets */
  let EV = null;
  function evalSets() {
    if (EV) return EV;
    const mk = (held, seed, n) => { const u = rngU(seed), P = [], X = new Float32Array(n * DIN), tmp = new Float32Array(DIN);
      for (let i = 0; i < n; i++) { const p = sample(u, held); P.push(p); render(p, tmp, null); X.set(tmp, i * DIN); } return { P, X, n }; };
    return (EV = { held: mk(true, 901, 300), seen: mk(false, 902, 300) });
  }
  /* class embeddings for the 24 colour–shape classes */
  function classEmb(net) {
    const W = new Float32Array(NK * D);
    for (let c = 0; c < NC; c++) for (let s = 0; s < NS; s++) {
      const prompts = [[0, 1, 3 + c, 3 + NC + s], [0, 2, 3 + c, 3 + NC + s]];
      const z = txtF(net, prompts, prompts.length).z, v = new Float32Array(D);
      for (let p = 0; p < prompts.length; p++) for (let k = 0; k < D; k++) v[k] += z[p * D + k];
      let nn = 0; for (let k = 0; k < D; k++) nn += v[k] * v[k]; nn = Math.sqrt(nn);
      for (let k = 0; k < D; k++) W[(c * NS + s) * D + k] = v[k] / nn;
    }
    return W;
  }
  function zeroShot(net, set, W) {
    const zi = imgF(net, set.X, set.n).z; let ok = 0, okC = 0, okS = 0; const pred = [];
    for (let r = 0; r < set.n; r++) { let best = 0, bv = -1e9; for (let k = 0; k < NK; k++) { let v = 0; for (let q = 0; q < D; q++) v += zi[r * D + q] * W[k * D + q]; if (v > bv) { bv = v; best = k; } }
      const p = set.P[r], pc = Math.floor(best / NS), ps = best % NS; pred.push(best); if (pc === p.c && ps === p.s) ok++; if (pc === p.c) okC++; if (ps === p.s) okS++; }
    return { acc: ok / set.n, col: okC / set.n, shp: okS / set.n, pred };
  }
  /* zero-shot evaluation: class weight = normalized average of the "small" and "large" caption embeddings (a two-prompt ensemble) */
  function evaluate(net) {
    const { held, seen } = evalSets(), W = classEmb(net), h = zeroShot(net, held, W), sn = zeroShot(net, seen, W), per = new Float32Array(NK), cnt = new Float32Array(NK);
    [[held, h], [seen, sn]].forEach(([set, r]) => set.P.forEach((p, i) => { const k = p.c * NS + p.s; cnt[k]++; if (r.pred[i] === k) per[k]++; }));
    for (let k = 0; k < NK; k++) per[k] = cnt[k] ? per[k] / cnt[k] : 0;
    return { held: h.acc, heldCol: h.col, heldShp: h.shp, seen: sn.acc, scale: Math.exp(net.t), per };
  }
  return { job, evaluate, evalSets, classEmb, imgF, txtF, makeNet, render, params, caption, rngU, gaussOf, VOCAB, COLS, SHAPES, SIZES, HELD, isHeld, HUE, hsv, SZ, NPIX, DIN, D, NC, NS, NK };
})();
/*CORE-END*/

/* ================= Similarity-matrix explorer ================= */
const Sim = (function () {
  const TAUS = [0.01, 0.02, 0.05, 0.07, 0.1, 0.2, 0.5, 1];
  const COLW = ["red", "blue", "green", "yellow"], SHW = ["circle", "square", "triangle", "cross"];
  const HUEOF = { red: 0, blue: 0.62, green: 0.33, yellow: 0.155 };
  const BASE = [[0, 0], [1, 1], [2, 2], [3, 3], [0, 1], [1, 0]];          /* [colour, shape] of the six pairs */
  const DUP = [[0, 0], [1, 1], [2, 2], [3, 3], [0, 1], [0, 0]];           /* pair 6 becomes a second red circle */
  /* fixed "untrained" directions (seeded), one per image and one per caption text */
  const NOISE = (function () { const u = ZsCore.rngU(4242), g = ZsCore.gaussOf(u), mk = () => nrm(Array.from({ length: 8 }, () => g()));
    return { img: Array.from({ length: 6 }, mk), txt: Array.from({ length: 6 }, mk) }; })();
  let ti = 3, q = 0.6, view = 0, dup = false;
  const attr = (p) => { const a = new Array(8).fill(0); a[p[0]] = Math.SQRT1_2; a[4 + p[1]] = Math.SQRT1_2; return a; };
  function compute(o) {
    const tau = TAUS[o.ti], items = o.dup ? DUP : BASE, N = 6;
    /* identical captions give identical text embeddings: the duplicate reuses caption 1's text noise */
    const I = items.map((p, i) => nrm(vadd(attr(p).map(x => o.q * x), NOISE.img[i].map(x => (1 - o.q) * x))));
    const T = items.map((p, i) => nrm(vadd(attr(p).map(x => o.q * x), NOISE.txt[o.dup && i === 5 ? 0 : i].map(x => (1 - o.q) * x))));
    const C = I.map(a => T.map(b => vdot(a, b)));
    const R = C.map(row => softmax(row.map(c => c / tau)));
    const colP = T.map((_, j) => softmax(I.map((_, i) => C[i][j] / tau)));      /* colP[j][i] */
    const Cs = C.map((row, i) => row.map((_, j) => colP[j][i]));
    let li = 0, lt = 0; for (let i = 0; i < N; i++) { li -= Math.log(R[i][i]) / N; lt -= Math.log(colP[i][i]) / N; }
    let hard = -1, hv = -9; for (let j = 1; j < N; j++) if (C[0][j] > hv) { hv = C[0][j]; hard = j; }
    return { tau, items, C, R, Cs, li, lt, L: (li + lt) / 2, hard, N };
  }
  const capOf = (p) => `a ${COLW[p[0]]} ${SHW[p[1]]}`;
  function icon(svg, x, y, s, p, k) {
    svgEl("rect", { x, y, width: s, height: s, rx: 4, fill: css("--sunk"), stroke: css("--line") }, svg);
    const cx = x + s / 2 + (k === 5 ? 2 : 0), cy = y + s / 2 + (k === 5 ? -1 : 0), r = s * (k === 5 ? 0.27 : 0.32), col = dataRGB(ZsCore.hsv(HUEOF[COLW[p[0]]], 0.85, 0.9));
    if (p[1] === 0) svgEl("circle", { cx, cy, r, fill: col }, svg);
    else if (p[1] === 1) svgEl("rect", { x: cx - r * 0.85, y: cy - r * 0.85, width: r * 1.7, height: r * 1.7, fill: col }, svg);
    else if (p[1] === 2) svgEl("path", { d: `M${cx} ${cy - r} L${cx + r} ${cy + r * 0.8} L${cx - r} ${cy + r * 0.8} Z`, fill: col }, svg);
    else { svgEl("rect", { x: cx - r, y: cy - r * 0.3, width: 2 * r, height: r * 0.6, fill: col }, svg); svgEl("rect", { x: cx - r * 0.3, y: cy - r, width: r * 0.6, height: 2 * r, fill: col }, svg); }
  }
  function render() {
    const svg = $("#c1SimSvg"); if (!svg) return; svg.innerHTML = "";
    const R = compute({ ti, q, dup }), ink = css("--ink"), mu = css("--muted"), acc = css("--accent"), bad = css("--bad"), hot = css("--hot");
    $("#c1SimTo").textContent = "τ = " + R.tau; $("#c1SimQo").textContent = Math.round(q * 100) + "%";
    const x0 = 58, y0 = 46, cw = 44, M = view === 0 ? R.C : view === 1 ? R.R : R.Cs;
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, ["cosine similarity (image row · caption column)", "image → text: softmax along each row", "text → image: softmax down each column"][view]);
    for (let j = 0; j < 6; j++) txt(svg, { x: x0 + j * cw + cw / 2, y: y0 - 8, "text-anchor": "middle", "font-size": 11.5, fill: dup && j === 5 ? bad : mu }, "T" + (j + 1));
    for (let i = 0; i < 6; i++) {
      icon(svg, 8, y0 + i * cw + 4, cw - 8, R.items[i], i);
      txt(svg, { x: x0 - 12, y: y0 + i * cw + cw / 2 + 4, "text-anchor": "end", "font-size": 11, fill: mu }, "I" + (i + 1));
      for (let j = 0; j < 6; j++) {
        const v = M[i][j], neg = v < 0, a = Math.min(1, Math.abs(v));
        svgEl("rect", { x: x0 + j * cw + 1, y: y0 + i * cw + 1, width: cw - 2, height: cw - 2, rx: 3, fill: neg ? bad : acc, "fill-opacity": (0.08 + 0.8 * a).toFixed(3), stroke: i === j ? ink : "none", "stroke-width": i === j ? 1.6 : 0 }, svg);
        txt(svg, { x: x0 + j * cw + cw / 2, y: y0 + i * cw + cw / 2 + 4, "text-anchor": "middle", "font-size": 11, fill: a > 0.55 ? css("--accent-ink") : ink }, view === 0 ? v.toFixed(2) : (v < 0.005 ? "0" : v.toFixed(2)));
      }
    }
    if (dup) { svgEl("rect", { x: x0 + 1, y: y0 + 5 * cw + 1, width: cw - 2, height: cw - 2, rx: 3, fill: "none", stroke: hot, "stroke-width": 2.2, "stroke-dasharray": "4 2" }, svg);
      svgEl("rect", { x: x0 + 5 * cw + 1, y: y0 + 1, width: cw - 2, height: cw - 2, rx: 3, fill: "none", stroke: hot, "stroke-width": 2.2, "stroke-dasharray": "4 2" }, svg); }
    txt(svg, { x: x0, y: y0 + 6 * cw + 16, "font-size": 10.5, fill: mu }, "framed diagonal: true pairs" + (dup ? " · dashed: the false negatives" : ""));
    $("#c1SimCaps").innerHTML = R.items.map((p, j) => `<span class="c1-cap${dup && j === 5 ? " c1-dup" : ""}"><b>T${j + 1}</b> ${capOf(p)}</span>`).join("");
    const floor = dup ? 2 * Math.log(2) / 6 : 0;
    $("#c1SimRes").innerHTML = resCells([
      ["Image → text loss", R.li.toFixed(3), "mean over rows of −log p(own caption)"],
      ["Text → image loss", R.lt.toFixed(3), "mean over columns"],
      ["CLIP loss", R.L.toFixed(3), `average of the two · chance ln 6 = ${Math.log(6).toFixed(2)}`],
      ["Row I1: p(T1)", pct(R.R[0][0]), `hardest negative: T${R.hard + 1} (${capOf(R.items[R.hard])}), p = ${pct(R.R[0][R.hard])}`],
      dup ? ["Row I6: p(T6)", pct(R.R[5][5]), `T1 is the same sentence: p(T1) = ${pct(R.R[5][0])}`] : ["Row I6: p(T6)", pct(R.R[5][5]), "tick the box to make pair 6 a duplicate"],
      ["Loss floor", floor.toFixed(3), dup ? "2 ln 2 / 6 per direction: two rows (and two columns) can never beat 50%" : "no duplicates: 0 is reachable"]
    ]);
  }
  function init() {
    const t = $("#c1SimT"), qq = $("#c1SimQ");
    t.addEventListener("input", () => { ti = +t.value; render(); });
    qq.addEventListener("input", () => { q = +qq.value / 100; render(); });
    segInit("c1SimV", view, v => { view = v; render(); });
    $("#c1SimDup").addEventListener("change", e => { dup = e.target.checked; render(); });
    render();
  }
  return { init, render, compute, TAUS };
})();

/* ================= Zero-shot classifier builder (toy embedding space) ================= */
const Zsb = (function () {
  const DIMS = ["bird", "machine", "dog", "person", "water", "sky", "crane (bird)", "crane (machine)", "heron", "excavator", "boxer (dog)", "beagle", "photo", "drawing"];
  const V = (o) => DIMS.map(d => o[d] || 0);
  const IMGS = [
    { name: "Crane by a lake", v: V({ bird: 1, water: 0.4, "crane (bird)": 0.9, photo: 0.6 }) },
    { name: "Construction crane", v: V({ machine: 1, sky: 0.4, "crane (machine)": 0.9, photo: 0.6 }) },
    { name: "Boxer (dog)", v: V({ dog: 1, "boxer (dog)": 0.9, photo: 0.6 }) },
    { name: "Heron, a drawing", v: V({ bird: 1, water: 0.3, heron: 0.9, drawing: 0.8 }) }];
  /* the toy text encoder: a sentence is the sum of its known words' vectors (other words add nothing), then normalized */
  const LEX = { crane: V({ bird: 0.5, machine: 0.5, "crane (bird)": 0.5, "crane (machine)": 0.5 }), heron: V({ bird: 0.7, water: 0.3, heron: 0.7 }), excavator: V({ machine: 0.7, excavator: 0.7 }),
    boxer: V({ person: 0.7, dog: 0.4, "boxer (dog)": 0.5 }), beagle: V({ dog: 0.7, beagle: 0.7 }),
    bird: V({ bird: 0.7 }), construction: V({ machine: 0.7 }), dog: V({ dog: 0.7 }), photo: V({ photo: 0.6 }), drawing: V({ drawing: 0.6 }) };
  const TPL = ["{}", "a photo of a {}.", "a drawing of a {}."];
  const CLASSES = [{ raw: "crane", ed: "crane bird" }, { raw: "crane", ed: "construction crane" }, { raw: "heron", ed: "heron" }, { raw: "excavator", ed: "excavator" }, { raw: "boxer", ed: "boxer dog" }, { raw: "beagle", ed: "beagle" }];
  const SCALES = [10, 30, 100];
  let img = 0, ed = 0, tpl = [true, false, false], mode = 0, si = 0;
  const enc = (s) => nrm(s.replace(/[.,]/g, "").split(" ").reduce((a, w) => LEX[w] ? vadd(a, LEX[w]) : a, new Array(DIMS.length).fill(0)));
  function compute(o) {
    const tp = TPL.filter((_, i) => o.tpl[i]); if (!tp.length) tp.push(TPL[0]);
    const names = CLASSES.map(c => o.ed ? c.ed : c.raw);
    const E = names.map(n => tp.map(t => enc(t.replace("{}", n))));          /* E[class][template] */
    const W = E.map(es => nrm(es.reduce((a, b) => vadd(a, b))));            /* ensembled weight rows */
    const z = nrm(IMGS[o.img].v), s = SCALES[o.si];
    const pe = softmax(W.map(w => s * vdot(z, w)));
    const pt = tp.map((_, ti) => softmax(E.map(es => s * vdot(z, es[ti]))));
    const pp = CLASSES.map((_, k) => pt.reduce((a, p) => a + p[k], 0) / pt.length);
    return { names, W, z, cos: W.map(w => vdot(z, w)), p: o.mode === 0 ? pe : pp, pe, pp, tp, s };
  }
  function render() {
    const R = compute({ img, ed, tpl, mode, si }), ink = css("--ink"), mu = css("--muted"), acc = css("--accent"), good = css("--good"), line = css("--line");
    const svg = $("#c1ZsW"); if (!svg) return; svg.innerHTML = "";
    const x0 = 128, y0 = 70, cw = 26, ch = 22;
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, "weight matrix W: one row per class = its text embedding");
    DIMS.forEach((d, j) => { const t = txt(svg, { x: x0 + j * cw + cw / 2, y: y0 - 6, "font-size": 10, fill: mu, transform: `rotate(-50 ${x0 + j * cw + cw / 2} ${y0 - 6})` }, d); void t; });
    R.W.forEach((w, i) => {
      txt(svg, { x: x0 - 6, y: y0 + i * ch + ch / 2 + 4, "text-anchor": "end", "font-size": 11, fill: ink }, R.names[i]);
      w.forEach((v, j) => svgEl("rect", { x: x0 + j * cw + 1, y: y0 + i * ch + 1, width: cw - 2, height: ch - 2, rx: 2, fill: acc, "fill-opacity": (0.04 + 0.9 * Math.max(0, v)).toFixed(3) }, svg));
    });
    const yi = y0 + 6 * ch + 6;
    txt(svg, { x: x0 - 6, y: yi + ch / 2 + 4, "text-anchor": "end", "font-size": 11, fill: good, "font-weight": 600 }, "image z");
    R.z.forEach((v, j) => svgEl("rect", { x: x0 + j * cw + 1, y: yi + 1, width: cw - 2, height: ch - 2, rx: 2, fill: good, "fill-opacity": (0.04 + 0.9 * Math.max(0, v)).toFixed(3) }, svg));
    svgEl("line", { x1: x0, x2: x0 + DIMS.length * cw, y1: yi - 3, y2: yi - 3, stroke: line }, svg);
    /* probabilities */
    const pv = $("#c1ZsP"); pv.innerHTML = ""; const best = R.p.indexOf(Math.max(...R.p));
    R.p.forEach((p, i) => {
      const y = 22 + i * 24;
      txt(pv, { x: 116, y: y + 12, "text-anchor": "end", "font-size": 11.5, fill: ink }, R.names[i]);
      svgEl("rect", { x: 122, y: y + 2, width: 170, height: 14, rx: 3, fill: css("--sunk") }, pv);
      svgEl("rect", { x: 122, y: y + 2, width: Math.max(1, 170 * p), height: 14, rx: 3, fill: i === best ? acc : mu, opacity: i === best ? 1 : 0.6 }, pv);
      txt(pv, { x: 298, y: y + 13, "font-size": 11, fill: ink }, pct(p));
    });
    txt(pv, { x: 4, y: 13, "font-size": 12, fill: ink }, `p(class) = softmax(${R.s} · cosine) · ${mode === 0 ? "average of embeddings" : "average of probabilities"}`);
    $("#c1ZsRes").textContent = `Prompts per class: ${R.tp.map(t => "“" + t + "”").join(", ")}. Cosines: ${R.cos.map((c, i) => R.names[i] + " " + c.toFixed(3)).join(" · ")}.`;
  }
  function init() {
    segInit("c1ZsImg", img, v => { img = v; render(); });
    segInit("c1ZsName", ed, v => { ed = v; render(); });
    segInit("c1ZsMode", mode, v => { mode = v; render(); });
    segInit("c1ZsS", si, v => { si = v; render(); });
    [0, 1, 2].forEach(i => $("#c1ZsT" + i).addEventListener("change", e => { tpl[i] = e.target.checked; render(); }));
    render();
  }
  return { init, render, compute, IMGS, CLASSES };
})();

/* ================= Live lab ================= */
const Lab = (function () {
  const BS = [16, 64, 256], TEMPS = ["learned", "1", "0.01"], PAIRS = 16384, STEPS = 128, BASE = 0.01;
  /* ranges over seeds 1–5, measured in Node with this exact code: [min, max]; key "batch|budget|temperature" */
  const BANDS = /*BANDS*/{"16|0|0":{"held":[0.34,0.533],"seen":[0.71,0.777],"scale":[22.792,28.237],"loss":[0.316,0.388]},"16|0|1":{"held":[0.397,0.417],"seen":[0.463,0.55],"scale":[1,1],"loss":[1.967,1.977]},"16|0|2":{"held":[0.373,0.663],"seen":[0.66,0.793],"scale":[100.0,100.0],"loss":[0.383,0.454]},"16|1|0":{"held":[0.183,0.46],"seen":[0.427,0.6],"scale":[14.521,16.577],"loss":[0.668,0.79]},"16|1|1":{"held":[0.1,0.253],"seen":[0.383,0.563],"scale":[1,1],"loss":[2.076,2.132]},"16|1|2":{"held":[0.1,0.44],"seen":[0.053,0.413],"scale":[100.0,100.0],"loss":[0.962,1.405]},"64|0|0":{"held":[0.42,0.513],"seen":[0.71,0.787],"scale":[19.969,22.571],"loss":[1.101,1.187]},"64|0|1":{"held":[0.363,0.457],"seen":[0.447,0.557],"scale":[1,1],"loss":[3.312,3.319]},"64|0|2":{"held":[0.31,0.607],"seen":[0.387,0.727],"scale":[100.0,100.0],"loss":[1.294,1.639]},"64|1|0":{"held":[0.35,0.497],"seen":[0.52,0.697],"scale":[16.404,18.787],"loss":[1.317,1.414]},"64|1|1":{"held":[0.23,0.353],"seen":[0.467,0.643],"scale":[1,1],"loss":[3.331,3.353]},"64|1|2":{"held":[0.283,0.553],"seen":[0.017,0.603],"scale":[100.0,100.0],"loss":[1.672,2.357]},"256|0|0":{"held":[0.327,0.517],"seen":[0.353,0.557],"scale":[14.587,17.202],"loss":[2.751,3.181]},"256|0|1":{"held":[0.217,0.367],"seen":[0.413,0.673],"scale":[1,1],"loss":[4.715,4.741]},"256|0|2":{"held":[0.163,0.34],"seen":[0,0.277],"scale":[100.0,100.0],"loss":[4.052,4.407]},"256|1|0":{"held":[0.34,0.473],"seen":[0.537,0.727],"scale":[19.01,22.224],"loss":[2.362,2.525]},"256|1|1":{"held":[0.393,0.43],"seen":[0.45,0.56],"scale":[1,1],"loss":[4.683,4.697]},"256|1|2":{"held":[0.25,0.51],"seen":[0.003,0.507],"scale":[100.0,100.0],"loss":[3.194,3.85]}};
  let B = 64, bud = 0, tmp = 0, seed = 1, J = null, raf = 0, t0 = 0, phase = "", before = null, preview = null, lastFull = 0;
  const results = {};
  const cur = () => ({ B, bud, tmp, seed });
  const key = (o) => `${o.B}|${o.bud}|${o.tmp}|${o.seed}`, bkey = (o) => `${o.B}|${o.bud}|${o.tmp}`;
  const steps = (o) => o.bud === 1 ? STEPS : Math.round(PAIRS / o.B);
  const cfgOf = (o) => ({ B: o.B, steps: steps(o), seed: o.seed, lr: BASE * Math.sqrt(o.B / 64), learnT: o.tmp === 0, fixedT: o.tmp === 1 ? 1 : 0.01 });
  function start() {
    if (J) return;
    const o = cur(); phase = "init"; J = ZsCore.job(cfgOf(o)); J.o = o;
    t0 = performance.now(); buttons(true); render(); raf = requestAnimationFrame(frame);
  }
  function frame() {
    if (!J) return;
    const tf = performance.now();
    if (phase === "init") { before = ZsCore.evaluate(J.net); phase = "train"; t0 = performance.now(); }
    else if (phase === "train") { const tot = J.cfg.steps; do { J.step(); } while (J.s < tot && performance.now() - tf < 30); if (J.s >= tot) phase = "eval"; }
    else if (phase === "eval") {
      const sec = (performance.now() - t0) / 1000, r = ZsCore.evaluate(J.net);
      results[key(J.o)] = { r, sec, loss: J.losses.slice(), scales: J.scales.slice(), before, dups: J.dups / J.cfg.steps, last: J };
      finish(); return;
    }
    if (performance.now() - lastFull > 400) { render(); lastFull = performance.now(); } else { renderCurves(); status(); }
    raf = requestAnimationFrame(frame);
  }
  function finish() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; phase = ""; buttons(false); render(); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; phase = ""; buttons(false); }
  function buttons(busy) { const a = $("#c1LabRun"), b = $("#c1LabStop"); if (!a) return; a.disabled = busy; b.disabled = !busy; a.textContent = busy ? "Training…" : "Train"; }
  function band(name, f) { const b = BANDS[bkey(cur())]; if (!b || !b[name]) return "not measured"; return `seeds 1–5: ${f(b[name][0])}–${f(b[name][1])}`; }
  const tName = (t) => t === 0 ? "learned τ" : "τ = " + TEMPS[t];
  function status() {
    const st = $("#c1LabStat"), o = cur(), R = results[key(o)]; if (!st) return;
    if (J) st.textContent = phase === "init" ? "Measuring the untrained model…" : phase === "eval" ? "Measuring zero-shot accuracy…" : `Training batch ${J.o.B}, ${tName(J.o.tmp)}, seed ${J.o.seed}: step ${J.s} of ${J.cfg.steps} (${comma(J.s * J.o.B)} pairs), ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    else if (R) st.textContent = `Trained: ${steps(o)} steps × batch ${o.B} = ${comma(steps(o) * o.B)} pairs in ${R.sec.toFixed(1)} s. Final loss ${mean10(R.loss).toFixed(2)} (chance ln ${o.B} = ${Math.log(o.B).toFixed(2)}). ${pct(R.dups, 0)} of rows shared their caption with another row of the batch.`;
    else st.textContent = `Not trained with these settings yet: ${steps(o)} steps × batch ${o.B} = ${comma(steps(o) * o.B)} pairs. Press Train.`;
  }
  function render() {
    renderCurves(); renderGrid(); renderBatch(); status();
    const o = cur(), R = results[key(o)];
    const p0 = (v) => pct(v, 0), bf = R ? R.before : null;
    $("#c1LabRes").innerHTML = resCells([
      ["Zero-shot, new combinations", R ? pct(R.r.held) : "–", (bf ? `untrained ${pct(bf.held)} · ` : "") + band("held", p0) + " · chance 4.2%"],
      ["Zero-shot, seen combinations", R ? pct(R.r.seen) : "–", (bf ? `untrained ${pct(bf.seen)} · ` : "") + band("seen", p0)],
      ["New combinations: colour right", R ? pct(R.r.heldCol) : "–", R ? `shape right ${pct(R.r.heldShp)}` : "colour and shape scored separately"],
      ["Logit scale 1/τ", R ? R.r.scale.toFixed(1) : "–", o.tmp === 0 ? "starts at 14.3 (τ = 0.07) · cap 100 · " + band("scale", v => v.toFixed(1)) : `fixed at ${o.tmp === 1 ? 1 : 100} for the whole run`],
      ["Final loss", R ? mean10(R.loss).toFixed(2) : "–", `chance ln B = ${Math.log(o.B).toFixed(2)} · ` + band("loss", v => v.toFixed(2))]
    ]);
  }
  const mean10 = (a) => { const s = a.slice(-10); return s.reduce((x, y) => x + y, 0) / s.length; };
  function renderCurves() {
    const svg = $("#c1LabLoss"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    const x0 = 40, x1 = 320, y0 = 24, y1 = 150, o = cur(), R = results[key(o)];
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "loss ÷ ln B (blue) · logit scale, log axis (orange)");
    [0, 0.5, 1, 1.5].forEach(v => { const y = y1 - v / 1.5 * (y1 - y0); svgEl("line", { x1: x0, x2: x1, y1: y, y2: y, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: y + 4, "text-anchor": "end", "font-size": 10.5, fill: acc }, v.toFixed(1)); });
    [1, 10, 100].forEach(v => { const y = y1 - Math.log10(v) / 2 * (y1 - y0); txt(svg, { x: x1 + 3, y: y + 4, "font-size": 10.5, fill: hot }, String(v)); });
    txt(svg, { x: x1, y: y1 + 16, "text-anchor": "end", "font-size": 11, fill: mu }, "training progress");
    const ls = J ? J.losses : R ? R.loss : null, sc = J ? J.scales : R ? R.scales : null, Bv = J ? J.o.B : o.B, n = J ? J.cfg.steps : (ls ? ls.length : 1);
    const path = (arr, f, col) => { if (!arr || arr.length < 2) return; const k = Math.max(1, Math.floor(arr.length / 140)), pts = [];
      for (let i = 0; i < arr.length; i += k) { let m = 0, c = 0; for (let j = i; j < Math.min(arr.length, i + k); j++) { m += arr[j]; c++; } m /= c; pts.push((pts.length ? "L" : "M") + (x0 + (i + c / 2) / n * (x1 - x0)).toFixed(1) + " " + f(m).toFixed(1)); }
      svgEl("path", { d: pts.join(""), fill: "none", stroke: col, "stroke-width": 2 }, svg); };
    path(ls, m => y1 - Math.min(1.5, m / Math.log(Bv)) / 1.5 * (y1 - y0), acc);
    path(sc, m => y1 - Math.log10(Math.max(1, m)) / 2 * (y1 - y0), hot);
  }
  function renderGrid() {
    const svg = $("#c1LabGrid"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), acc = css("--accent"), hot = css("--hot"), R = results[key(cur())];
    const x0 = 62, y0 = 34, cw = 62, ch = 22;
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "zero-shot accuracy per colour–shape class");
    ZsCore.SHAPES.forEach((s, j) => txt(svg, { x: x0 + j * cw + cw / 2, y: y0 - 6, "text-anchor": "middle", "font-size": 11, fill: mu }, s));
    ZsCore.COLS.forEach((c, i) => {
      txt(svg, { x: x0 - 6, y: y0 + i * ch + ch / 2 + 4, "text-anchor": "end", "font-size": 11, fill: mu }, c);
      ZsCore.SHAPES.forEach((s, j) => {
        const k = i * ZsCore.NS + j, held = ZsCore.isHeld(i, j), v = R ? R.r.per[k] : null;
        svgEl("rect", { x: x0 + j * cw + 2, y: y0 + i * ch + 1, width: cw - 4, height: ch - 2, rx: 3, fill: acc, "fill-opacity": v === null ? 0.05 : (0.05 + 0.85 * v).toFixed(3), stroke: held ? hot : "none", "stroke-width": held ? 2 : 0, "stroke-dasharray": held ? "4 2" : "" }, svg);
        txt(svg, { x: x0 + j * cw + cw / 2, y: y0 + i * ch + ch / 2 + 4, "text-anchor": "middle", "font-size": 10.5, fill: v !== null && v > 0.6 ? css("--accent-ink") : ink }, v === null ? (held ? "new" : "") : Math.round(100 * v) + "%");
      });
    });
    txt(svg, { x: x0, y: y0 + 6 * ch + 16, "font-size": 10.5, fill: hot }, "dashed: never in a training caption or image");
  }
  function renderBatch() {
    const svg = $("#c1LabImg"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted");
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "8 pairs from a training batch");
    let P = null, T = null;
    if (J && J.P.length) { P = J.P; T = J.T; } else { const R = results[key(cur())]; if (R) { P = R.last.P; T = R.last.T; } }
    if (!P) { const o = cur(); if (!preview || preview.s !== o.seed) { const jb = ZsCore.job({ B: 8, steps: 1, seed: o.seed, lr: 0, learnT: true }); jb.step(); preview = { s: o.seed, P: jb.P, T: jb.T }; } P = preview.P; T = preview.T; }
    const tmpI = new Float32Array(ZsCore.DIN), Z = ZsCore.SZ, px = 5;
    for (let i = 0; i < Math.min(8, P.length); i++) {
      const gx = 6 + (i % 4) * 82, gy = 22 + Math.floor(i / 4) * 82;
      ZsCore.render(P[i], tmpI, null);
      for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) { const b = (y * Z + x) * 3; svgEl("rect", { x: gx + 15 + x * px, y: gy + y * px, width: px, height: px, fill: dataRGB([tmpI[b], tmpI[b + 1], tmpI[b + 2]]) }, svg); }
      txt(svg, { x: gx + 40, y: gy + Z * px + 12, "text-anchor": "middle", "font-size": 10, fill: mu }, T[i].slice(1).map(w => ZsCore.VOCAB[w]).join(" "));
    }
  }
  function init() {
    segInit("c1LabB", B, v => { B = v; render(); });
    segInit("c1LabBud", bud, v => { bud = v; render(); });
    segInit("c1LabT", tmp, v => { tmp = v; render(); });
    segInit("c1LabSeed", seed, v => { seed = v; render(); });
    $("#c1LabRun").addEventListener("click", start);
    $("#c1LabStop").addEventListener("click", () => { stop(); render(); });
    Course.onCleanup(stop);
    buttons(false); render();
  }
  return { init, render, BANDS, results, cur, start, set: (o) => { if (o.B) B = o.B; if (o.bud !== undefined) bud = o.bud; if (o.tmp !== undefined) tmp = o.tmp; if (o.seed) seed = o.seed; }, busy: () => !!J };
})();

/* ================= Data: scale against curation (published numbers) ================= */
const Data = (function () {
  /* [label, sub-label, ImageNet zero-shot, mean of 5 ImageNet shifts (V2, R, Sketch, ObjectNet, A), 38-dataset average]; null = not in the source */
  const GROUPS = /*DATA*/[{"name": "ViT-L/14", "rows": [["OpenAI CLIP", "WIT-400M (private) · 12.8B seen", 75.5, 71.4, 61.7], ["LAION-400M", "CLIP-filtered · ≈13B seen", 72.8, 63.2, 59.7], ["CommonPool, no filter", "12.8B web pairs · 12.8B seen", 72.3, 67.7, 62.1], ["CommonPool, LAION filter", "English, CLIP score ≥ 0.28", 75.5, 69.0, 63.6], ["CommonPool, CLIP score", "top 30% by ViT-L/14 score", 76.4, 71.6, 65.0], ["DataComp-1B", "CLIP score ∩ image clusters · 1.4B", 79.2, 74.9, 66.3], ["MetaCLIP-400M", "balanced over metadata · 12.8B seen", 76.2, null, null], ["LAION-2B", "CLIP-filtered · 32B seen", 75.3, 67.5, 62.1]], "note": "All ViT-L/14 at 224 px. MetaCLIP: its paper (same 12.8B samples seen as CLIP); every other row: the OpenCLIP results table, one evaluation code for all. Every row except LAION-2B sees about the same number of samples, so the bars compare data, not compute."}, {"name": "ViT-B/16", "rows": [["OpenAI CLIP", "WIT-400M (private) · 12.8B seen", 68.3, 58.6, 56.3], ["LAION-400M", "CLIP-filtered · ≈13B seen", 67.1, 54.9, 56.2], ["DataComp-1B", "CLIP score ∩ image clusters · 12.8B seen", 73.5, 64.4, 61.5], ["MetaCLIP-400M", "balanced over metadata · 12.8B seen", 70.8, null, null], ["LAION-2B", "CLIP-filtered · 34B seen", 70.2, 58.6, 58.7]], "note": "All ViT-B/16 at 224 px. MetaCLIP: its paper; every other row: the OpenCLIP results table. LAION-2B saw 34B samples, about 2.7 times the others."}, {"name": "ViT-B/16, 1.28B", "rows": [["No filter", "1.28B CommonPool pairs", 45.9, 36.7, 43.7], ["Basic", "English, caption length, image size", 51.6, 41.5, 45.9], ["Text-based", "caption names an ImageNet class", 56.1, 46.2, 47.6], ["Image-based", "near ImageNet image clusters", 57.2, 45.0, 48.1], ["LAION filter", "English, CLIP score ≥ 0.28", 55.3, 44.5, 50.1], ["CLIP score", "keep the best-matching pairs", 57.8, 47.0, 52.9], ["Image-based ∩ CLIP score", "the DataComp-1B recipe", 63.1, 51.0, 53.7]], "note": "DataComp's 'large' track: the same ViT-B/16, the same 1.28B samples seen, a pool of 1.28B pairs; only the filter changes. Numbers from the OpenCLIP results table. The text- and image-based filters select by ImageNet, which favours the ImageNet column."}];
  let g = 0, m = 0;
  function render() {
    const svg = $("#c1DataSvg"); if (!svg) return; svg.innerHTML = "";
    const G = GROUPS[g], ink = css("--ink"), mu = css("--muted"), acc = css("--accent"), hot = css("--hot"), line = css("--line");
    const vals = G.rows.map(r => r[2 + m]).filter(v => v !== null), lo = Math.floor((Math.min(...vals) - 6) / 5) * 5, hi = Math.ceil((Math.max(...vals) + 1) / 5) * 5;
    const x0 = 158, x1 = 328, rh = 34, y0 = 34, X = (v) => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    svg.setAttribute("viewBox", `0 0 360 ${y0 + G.rows.length * rh + 26}`);
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, ["zero-shot ImageNet top-1, %", "mean of 5 ImageNet shift sets, %", "average over 38 datasets, %"][m]);
    for (let v = lo; v <= hi; v += 5) { svgEl("line", { x1: X(v), x2: X(v), y1: y0 - 6, y2: y0 + G.rows.length * rh - 6, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X(v), y: y0 + G.rows.length * rh + 8, "text-anchor": "middle", "font-size": 10.5, fill: mu }, String(v)); }
    const ref = G.rows.findIndex(r => r[0].startsWith("OpenAI"));
    G.rows.forEach((r, i) => {
      const y = y0 + i * rh, v = r[2 + m];
      txt(svg, { x: x0 - 6, y: y + 6, "text-anchor": "end", "font-size": 11.5, fill: ink }, r[0]);
      txt(svg, { x: x0 - 6, y: y + 19, "text-anchor": "end", "font-size": 10, fill: mu }, r[1]);
      if (v === null) { txt(svg, { x: x0 + 4, y: y + 12, "font-size": 10.5, fill: mu }, "not reported in the same table"); return; }
      svgEl("rect", { x: x0, y: y - 2, width: Math.max(1, X(v) - x0), height: 18, rx: 3, fill: i === ref ? hot : acc, opacity: i === ref ? 0.9 : 0.75 }, svg);
      txt(svg, { x: Math.min(X(v) + 4, 336), y: y + 11, "font-size": 11, fill: ink, "font-weight": 600 }, v.toFixed(1));
    });
    $("#c1DataNote").textContent = G.note;
  }
  function init() { segInit("c1DataG", g, v => { g = v; render(); }); segInit("c1DataM", m, v => { m = v; render(); }); render(); }
  return { init, render, GROUPS };
})();

/* ================= practice data ================= */
const CARDS = [
  ["CLIP in one line", "Two towers (image, text) → linear projections → L2-normalize → N × N logits s·u<sub>i</sub>·v<sub>j</sub> → cross-entropy along rows and columns, averaged. Batch 32,768, 32 epochs over 400 M pairs."],
  ["WIT, CLIP's data", "400 M pairs found by 500,000 queries (Wikipedia words with ≥ 100 occurrences, bigrams, article titles, WordNet synsets), at most 20,000 pairs per query: a balanced vocabulary. Never released; MetaCLIP rebuilt the recipe."],
  ["Why contrastive, not captioning", "A 63 M-parameter captioning transformer learned ImageNet zero-shot 3× slower than a bag-of-words predictor; contrastive was 4× faster again. Matching the right caption among N needs only what distinguishes it, not every word."],
  ["The learned temperature", "Stored as t = ln s, initialized at s = 1/0.07 = 14.3, clipped at s = 100. ∂L/∂s = E<sub>p</sub>[cos] − cos<sub>+</sub>: negative whenever positives win, so s grows without bound on easy batches; ambiguity or duplicates push it back. ALIGN: from τ = 1 to about 1/64."],
  ["Zero-shot classifier", "W = normalized text embeddings of K prompts; p = softmax(s·W·u). A cosine classifier (8.4) with weights written in text, no bias, decided by angles only; s sets confidence, never the ranking."],
  ["Prompts and ensembling", "\"A photo of a {label}.\" +1.3 points on ImageNet; 80 templates averaged in embedding space +3.5; together ≈ 5. Fix ambiguous names (crane → \"construction crane\", \"crane bird\"). Averaging embeddings = averaging logits, one cached row per class."],
  ["Zero-shot against few-shot", "Zero-shot CLIP matched a 4-shot linear probe on its own features (average over datasets) and roughly matched the best 16-shot classifier. One shot is ambiguous; words state the concept. Full linear probe: 85.4% ImageNet (zero-shot 76.2%)."],
  ["Effective robustness", "ViT-L/14@336 zero-shot vs ResNet-101, both 76.2% on ImageNet: ImageNet-R 88.9 vs 37.7, Sketch 60.2 vs 25.2, ImageNet-A 77.1 vs 2.7. Fang et al.: caused by the training distribution, not language, the loss or prompts."],
  ["Bag of words", "Winoground: CLIP B/32 text 30.75, image 10.5, group 8.0 (chance 25, 25, 16.7; humans 89.5, 88.5, 85.5). ARO: relations 59%, attributes 62% (chance 50%). In-batch negatives rarely differ only in order; NegCLIP's hard negatives fix much of it."],
  ["ALIGN", "1.8 B noisy alt-text pairs with cheap filters, EfficientNet-L2 + BERT-Large, batch 16,384, learned τ from 1.0 to ≈ 1/64. ImageNet zero-shot 76.4%, fine-tuned 88.64%. Size bought with weak filtering beats a small clean set."],
  ["DataComp and MetaCLIP", "DataComp fixes model and compute and varies only data: DataComp-1B (top-30% CLIP score ∩ ImageNet-near clusters, 1.4 B) gives ViT-L/14 79.2% vs CLIP's 75.5% at equal compute. MetaCLIP: 500k entries, cap 20k, 400 M pairs beats WIT at every size."],
  ["Fine-tune without losing robustness", "Naive fine-tuning loses shift accuracy. LP-FT: linear head first, then everything. WiSE-FT: θ = (1 − α)θ<sub>zero-shot</sub> + αθ<sub>fine-tuned</sub>; +4–6 points under shift and +1.6 on ImageNet, no inference cost."]
];

const QS = [
  { id: "diag", type: "single", diff: 1,
    stem: "<p>In CLIP's N × N logit matrix for a batch of N image–caption pairs, which entries are the targets of the loss?</p>",
    options: [
      ["The diagonal: image i with caption i, in both the row and the column direction.", "Correct. Row i's cross-entropy picks caption i among all captions; column i's picks image i among all images. Both targets are the diagonal."],
      ["Every entry above a cosine threshold.", "There is no threshold. The loss is a softmax cross-entropy whose target is one entry per row and per column."],
      ["The largest entry in each row, whichever it is.", "That would reward whatever the model already predicts. The target is fixed by the data: the pair that was collected together."],
      ["Only the off-diagonal entries, which are pushed to zero cosine.", "Negatives are pushed down relative to the positive, not to a fixed cosine of zero, and the positive is the target."]],
    correct: [0], explain: "<p>Each row and each column is an N-way classification whose correct class is the collected pair, on the diagonal. The off-diagonal entries are the in-batch negatives.</p>" },
  { id: "chance", type: "numeric", diff: 1,
    stem: "<p>CLIP's batch has N = 32,768 pairs. If the model cannot tell captions apart at all (all logits in a row equal), what is the image-to-text loss per row, in nats? Two decimals.</p>",
    answer: 10.40, tol: 0.02, unit: "nats",
    mistakes: { "15": "That is log base 2 (bits): log₂ 32,768 = 15. The cross-entropy here uses the natural log.", "4.52": "That is log base 10. Use the natural log: ln 32,768 = 10.40.", "4.85": "That is ln 128, the chance level for one GPU's local batch of 128, not the global batch." },
    explain: "<p>With equal logits the softmax gives each caption 1/N, so the loss is \\(\\ln N = \\ln 32{,}768 = 10.40\\) nats. This is also the ceiling of the mutual-information bound of lesson 11.2 for this batch.</p>" },
  { id: "weights", type: "single", diff: 1,
    stem: "<p>In zero-shot classification with CLIP, where do the classifier's weight vectors come from?</p>",
    options: [
      ["The text encoder's normalized embeddings of prompts such as \"a photo of a {class}.\".", "Correct. One prompt (or an average of several) per class, encoded once and cached as the rows of W."],
      ["A linear layer trained on a few labelled images per class.", "That is a few-shot linear probe, a different method; zero-shot uses no labelled images."],
      ["The image encoder's mean embedding of the class's training images.", "That is a prototype (nearest-class-mean) classifier, which needs labelled images."],
      ["They are random; only the logit scale is learned.", "Random weights would give chance accuracy. The point of CLIP is that text gives meaningful weights."]],
    correct: [0], explain: "<p>The logits are \\(s\\,W u\\) with rows \\(w_k\\) from the text tower: lesson 8.4's normalized softmax with sentences as class vectors.</p>" },
  { id: "pipeline", type: "order", diff: 1,
    stem: "<p>Put the steps of building and using a zero-shot classifier in order.</p>",
    items: ["Write each class name into one or more prompt templates", "Encode the prompts with the text tower and L2-normalize", "Average each class's template embeddings and normalize again; cache the K rows", "Encode the image with the image tower and L2-normalize", "Multiply by the logit scale and take the softmax over the K cosines"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>Text side first (once per class list), then per image: encode, normalize, cosine with the cached rows, scale, softmax.</p>" },
  { id: "helped", type: "multi", diff: 2,
    stem: "<p>Which of these raised CLIP's zero-shot ImageNet accuracy, according to the paper and OpenAI's released notes? Select all that apply.</p>",
    options: [
      ["The template \"A photo of a {label}.\" instead of the bare label.", "Correct: +1.3 points. Captions are sentences, so a bare word is out of distribution for the text encoder."],
      ["Ensembling 80 templates by averaging their normalized embeddings.", "Correct: +3.5 points over the single template; almost 5 together."],
      ["Renaming ambiguous classes, such as the two \"crane\" classes.", "Correct. OpenAI's notes report +1.5 points top-1 for ViT-B/32 from the edited class names."],
      ["A non-linear projection head, as in SimCLR.", "No. CLIP used linear projections and saw no difference in training efficiency with the non-linear head."]],
    correct: [0, 1, 2], explain: "<p>The text side of a zero-shot classifier is engineering: wording, ensembling and naming each moved ImageNet accuracy by one to several points.</p>" },
  { id: "whycon", type: "single", diff: 2,
    stem: "<p>Why did CLIP choose a contrastive objective over training a model to generate each image's caption?</p>",
    options: [
      ["Generating the exact words is hard and mostly about word choice; matching the right caption among N needs only distinguishing information. It was about 12× more compute-efficient for zero-shot ImageNet.", "Correct. 3× from a captioning transformer to a bag-of-words predictor, 4× more from bag-of-words to contrastive."],
      ["A captioning model cannot be trained on noisy web text.", "VirTex and later CapPa trained captioners well; noise affects both objectives."],
      ["Contrastive training needs no negatives and is therefore cheaper.", "It needs many negatives: the other N − 1 captions in the batch."],
      ["Captioning models cannot use transformers for text.", "CLIP's first attempt used exactly a transformer captioner."]],
    correct: [0], explain: "<p>The efficiency comparison is in CLIP's figure 2. Lesson 12.2 shows that captioning objectives became competitive later, at larger scale, and add word order and detail.</p>" },
  { id: "scale0", type: "numeric", diff: 2,
    stem: "<p>CLIP initializes its learned temperature at τ = 0.07. What logit scale s = 1/τ does training start from? Two decimals.</p>",
    answer: 14.29, tol: 0.02, unit: "",
    mistakes: { "100": "100 is the cap on the scale, not its starting value.", "2.66": "That is t = ln(1/0.07), the stored parameter, not the scale itself.", "0.07": "That is τ; the scale is its inverse." },
    explain: "<p>\\(s = 1/0.07 = 14.29\\); the stored parameter is \\(t = \\ln s = 2.66\\), clipped at \\(\\ln 100 = 4.61\\).</p>" },
  { id: "bug", type: "code", diff: 2,
    stem: "<p>A teammate's CLIP loss (PyTorch-style; <code>img</code> and <code>txt</code> are N × d batches of projected features). What is wrong?</p><pre><code>img = F.normalize(img, dim=-1)\ntxt = F.normalize(txt, dim=-1)\nlogits = logit_scale.exp() * img @ txt.T\nlabels = torch.arange(N)\nloss = (F.cross_entropy(logits, labels)\n      + F.cross_entropy(logits, labels)) / 2</code></pre>",
    options: [
      ["The second term should use <code>logits.T</code>; as written, both terms are the image-to-text loss and the text-to-image direction is never trained.", "Correct. Transposing makes each row a caption ranking all images. Without it the loss is one-directional, which allows hub captions and weakens text-to-image retrieval."],
      ["The features must not be normalized before the dot product.", "Normalization is part of CLIP; without it the model can inflate norms instead of learning angles (lesson 11.2)."],
      ["<code>labels</code> should be all zeros, as in MoCo.", "In MoCo the positive is placed at index 0 of each row. Here the positive for row i is column i, so the labels are 0…N − 1."],
      ["<code>logit_scale.exp()</code> should be <code>logit_scale</code>.", "The parameter is stored as a log, so exponentiating it is correct."]],
    correct: [0], explain: "<p>The symmetric loss is \\(\\tfrac12(\\text{CE}(\\ell, y) + \\text{CE}(\\ell^\\top, y))\\). The bug is easy to miss because the loss still goes down.</p>" },
  { id: "words", type: "single", diff: 2,
    stem: "<p>CLIP scores near chance on ARO's relation test (\"the horse is eating the grass\" against \"the grass is eating the horse\"). What is the main reason?</p>",
    options: [
      ["Random in-batch negatives almost never differ only in word order, so the contrastive loss can be minimized without reading order.", "Correct. The loss rewards only what separates the caption from the others in the batch; NegCLIP adds order-swapped negatives and fixes much of it."],
      ["Its text encoder is a bag of words with no positional information.", "CLIP's text encoder is a transformer with positions; it could read order. The training signal does not ask it to."],
      ["The image encoder's resolution is too low to see who eats what.", "The images are clearly different; the failure is that both captions get almost the same embedding."],
      ["The temperature is too high.", "The temperature changes confidence, not whether order is encoded."]],
    correct: [0], explain: "<p>ARO argued that retrieval benchmarks can be solved with shuffled captions, so the objective tolerates a bag-of-words solution. Hard negatives or a generative objective (12.2) put order back.</p>" },
  { id: "robust", type: "single", diff: 3,
    stem: "<p>According to Fang et al. (ICML 2022), what primarily explains CLIP's effective robustness on ImageNet distribution shifts?</p>",
    options: [
      ["The training distribution: the diverse web images it was trained on.", "Correct. Controlled experiments ruled out dataset size, language supervision, the contrastive loss and test-time prompts."],
      ["Language supervision: learning from captions instead of labels.", "On ImageNet-Captions, CLIP-style training with text was no more robust than classification on the same images."],
      ["The contrastive loss.", "SimCLR, SimSiam and SwAV trained on ImageNet show little or no effective robustness."],
      ["Prompt engineering at test time.", "Prompt variants that raised effective robustness did so by lowering accuracy, like mixing with a random classifier."]],
    correct: [0], explain: "<p>Language matters indirectly: it makes large, diverse datasets easy to collect. The robustness itself tracks the data.</p>" },
  { id: "cap", type: "multi", diff: 3,
    stem: "<p>Which statements about CLIP's learned logit scale s (stored as t = ln s, capped at 100) are true? Select all that apply.</p>",
    options: [
      ["If every positive already has the highest cosine in its row and column, the loss keeps decreasing as s grows, so without the cap s would grow without bound.", "Correct. ∂L/∂s = E<sub>p</sub>[cos] − cos<sub>+</sub> is negative for every s in that case (M3)."],
      ["Duplicated or mismatched pairs in the batch push s down, which can make it settle below the cap.", "Correct. For rows the positive does not win, a sharper softmax increases the loss. The toy lab's scale settles near 20."],
      ["Changing s changes which class a zero-shot classifier predicts.", "No. The prediction is the argmax of cosines; s only changes the probabilities."],
      ["A very large fixed s makes the gradient concentrate on the hardest negatives, so a single false negative gets a large push.", "Correct. Near one-hot softmax; this is why a fixed τ = 0.01 trained erratically in the lab."]],
    correct: [0, 1, 3], explain: "<p>The scale is learned in log space, rises while batches are separable, and is clipped at 100 for stability. It never affects the ranking, only confidence and the hardness weighting of negatives.</p>" },
  { id: "mem", type: "numeric", diff: 3,
    stem: "<p>Global batch 32,768 over 256 GPUs (128 pairs each). Each GPU computes logits for its 128 images against all captions and for its 128 captions against all images, in fp32. How many MB of logits does one GPU hold (1 MB = 10⁶ bytes)? One decimal.</p>",
    answer: 33.6, tol: 0.2, unit: "MB",
    mistakes: { "16.8": "That is one direction only; each GPU computes both its rows and its columns.", "4295": "That is the full 32,768 × 32,768 matrix (4.29 GB), which no GPU needs to hold.", "4294.97": "That is the full matrix, not one GPU's share." },
    explain: "<p>\\(2 \\times 128 \\times 32{,}768 = 8.39\\) million logits × 4 bytes = 33.6 MB, against 4.29 GB for the full matrix (M5).</p>" },
  { id: "ens", type: "single", diff: 3,
    stem: "<p>CLIP ensembles prompt templates by averaging the normalized text embeddings of each class and normalizing again. What is this equivalent to?</p>",
    options: [
      ["Averaging each class's template logits, then multiplying by a per-class factor 1/‖mean‖ ≥ 1; not the same as averaging the softmax probabilities.", "Correct (M4). The dot product is linear, so the averaged embedding's cosine is the mean template cosine divided by the mean vector's norm."],
      ["Averaging the K-way probabilities of each template.", "That is probability ensembling, an arithmetic mean of softmaxes; it differs whenever templates disagree, and costs P softmaxes per image."],
      ["Taking the most confident template for each image.", "That would be a max, not an average, and would need every template at inference."],
      ["Nothing changes: the averaged vector equals the best template's vector.", "The average lies between the template vectors, and its norm shrinks when they disagree."]],
    correct: [0], explain: "<p>Embedding averaging keeps one cached row per class, so it costs the same as one template at inference.</p>" },
  { id: "datacomp", type: "single", diff: 3,
    stem: "<p>In DataComp's ViT-B/16 track (1.28 B samples seen), an image-based filter that keeps pairs near ImageNet image clusters scores 57.2% on ImageNet, close to the plain CLIP-score filter's 57.8%, but 48.1% against 52.9% on the average over 38 datasets. What is the best reading?</p>",
    options: [
      ["Filters that select by ImageNet tend to help ImageNet most; judge a data recipe on a broad suite, where the plain CLIP-score filter is clearly better here.", "Correct. The 38-dataset average separates the two filters by almost 5 points, while ImageNet separates them by 0.6."],
      ["The image-based filter is better because it is closer on ImageNet.", "Closer on ImageNet, but clearly worse on the broad average; ImageNet alone would mislead."],
      ["The comparison is unfair because the two runs used different compute.", "DataComp fixes the model, training code and samples seen; only the data differs."],
      ["Filtering does not matter: the unfiltered pool would score the same.", "The unfiltered pool scores 45.9% on ImageNet and 43.7% on the 38-dataset average, far below both."]],
    correct: [0], explain: "<p>Numbers from the OpenCLIP results table for DataComp's large track. A data filter can overfit a benchmark just as a model can.</p>" }
];

const OES = [
  { id: "zsw", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how CLIP classifies an image into classes it was never trained on, and give two situations where this fails.",
    model: "<p>CLIP trains an image tower and a text tower so that matching image–caption pairs have high cosine similarity and mismatched pairs low, with a symmetric cross-entropy over a large batch. After training, any class can be described in words: I put each class name into prompts like \"a photo of a {}.\", encode them, average and normalize per class, and use the K vectors as the rows of a linear classifier on the normalized image embedding, scaled by the learned logit scale. It is a cosine classifier whose weights come from text rather than from labelled images.</p><p>It fails when the encoders do not separate the concepts: things web captions rarely describe (counting, distances, medical or satellite imagery; 88% on MNIST), word order and relations (Winoground, ARO), ambiguous class names (two \"crane\" classes get identical weights), and when the right class is missing from the label set, because a softmax must pick something (the FairFace audit). Printed text in the image can also hijack it (typographic attacks).</p>",
    must: ["Dual encoder, normalized embeddings, contrastive training on pairs", "Class prompts → text embeddings → classifier weights; cosine × scale → softmax", "At least two concrete failure modes with reasons"],
    nice: ["Prompt templates and ensembling in embedding space, with the +1.3 / +3.5 point numbers"],
    senior: ["Label-set design as part of the model: missing classes, ambiguous names, a 'none' path, calibration"],
    flags: ["Says CLIP 'understands' the image like a language model", "Thinks the logit scale changes the predicted class", "No failure modes, or only 'needs more data'"],
    follow: ["How would you handle images that belong to none of the classes?", "How would you use 5 labelled images per class?", "Why can't prompts fix every confusion?"] },
  { id: "grad", code: "M", label: "Derivation", diff: 3,
    prompt: "Write CLIP's loss for a batch of N pairs and derive its gradient with respect to one image embedding (before normalization is fine). What role does the temperature play?",
    model: "<p>Logits \\(\\ell_{ij} = s\\,u_i^\\top v_j\\) with unit vectors. Loss \\(\\mathcal{L} = \\tfrac{1}{2N}\\sum_i[-\\ell_{ii} + \\log\\sum_k e^{\\ell_{ik}}] + \\tfrac{1}{2N}\\sum_j[-\\ell_{jj} + \\log\\sum_k e^{\\ell_{kj}}]\\). With row softmax P and column softmax Q, \\(\\partial\\mathcal{L}/\\partial\\ell_{ij} = (P_{ij} + Q_{ij} - 2\\delta_{ij})/2N\\), so \\(\\partial\\mathcal{L}/\\partial u_i = \\tfrac{s}{2N}[\\sum_{j\\ne i}(P_{ij}+Q_{ij})v_j - (2 - P_{ii} - Q_{ii})v_i]\\), then projected onto the tangent plane by the normalization. The image is pulled towards its caption and pushed from each other caption in proportion to how much it prefers that caption and how much that caption prefers it.</p><p>The scale s multiplies all gradients and sharpens the softmax: large s concentrates the push on the hardest negatives (and on false negatives), small s spreads it and caps confidence. CLIP learns \\(t = \\ln s\\) from \\(\\ln(1/0.07)\\) and clips at \\(\\ln 100\\), because \\(\\partial\\mathcal{L}/\\partial s = \\mathbb{E}_p[\\cos] - \\cos_+\\) is negative whenever positives win, so s would otherwise grow without bound.</p>",
    must: ["Correct symmetric loss with both softmaxes", "Gradient as predicted minus target, with both row and column contributions", "Effect of s: sharpness, hardness weighting, confidence"],
    nice: ["Tangent projection through the normalization"],
    senior: ["Why the learned scale needs a cap (sign of ∂L/∂s) and what an interior optimum means"],
    flags: ["Only one direction of the loss", "Forgets the factor s in the gradient", "Treats τ as a regularization strength with no effect on gradients"],
    follow: ["What happens to this gradient when the batch contains a duplicate caption?", "How does SigLIP's gradient differ?", "Why store ln s rather than s?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You built a zero-shot product classifier with CLIP for 300 categories. Overall accuracy is 61%, but a few pairs of classes are confused almost 50/50, and a new 'accessories' category steals many images. Fine-tuning on 20,000 labelled images raised accuracy to 88% but the model now fails on photos from a new supplier. What do you do?",
    model: "<p>First the 50/50 pairs: check their class names and prompts. Near-identical or ambiguous names give near-identical weight rows, and no image feature can separate them; rename with disambiguating words, add dataset context (\"a product photo of a …\"), ensemble templates, and check whether the encoder separates them at all with a linear probe on a few labelled images. The 'accessories' class is a catch-all whose text embedding is close to many items; narrow its wording, add specific classes, or handle it with a threshold rather than a softmax competitor.</p><p>For the fine-tuned model, the drop on a new supplier is the classic loss of robustness from full fine-tuning. Use LP-FT (train the head first, initialized from the text weights) and WiSE-FT (interpolate the zero-shot and fine-tuned weights, choosing α on held-out data including some new-supplier images); keep a validation slice per supplier. Calibrate probabilities if they are thresholded, and monitor per-class errors.</p>",
    must: ["Identical or ambiguous prompts → identical weights; rename and add context", "Catch-all classes distort a softmax; threshold or redesign the label set", "Fine-tuning loses robustness; LP-FT or WiSE-FT with a held-out shifted slice"],
    nice: ["Linear probe to test whether the features separate the confused classes"],
    senior: ["Per-supplier evaluation slices and monitoring; calibration before thresholds"],
    flags: ["Only 'train longer' or 'more data'", "Raises the logit scale to fix confusions", "Evaluates only on a random split of the fine-tuning data"],
    follow: ["How would you choose α for WiSE-FT without new-supplier labels?", "When would you train a domain CLIP instead?", "How do you detect images of an unknown category?"] },
  { id: "search", code: "S", label: "System design", diff: 3,
    prompt: "Design text-to-image search over 1 billion user photos using a CLIP-style model. Cover indexing, latency, quality and the queries CLIP handles badly.",
    model: "<p>Offline: run the image tower on every photo (ViT-L/14 gives 768-d vectors), normalize, and build an approximate nearest-neighbour index with product quantization: 1 B × 768 × 2 bytes = 1.5 TB in fp16, about 64 GB at 64 bytes per vector, sharded across servers. Online: encode the query with the text tower (one pass of about 123 M parameters), search each shard, merge the top results. Latency is dominated by the text encoder and the ANN search, both milliseconds.</p><p>Quality: prompt the query lightly (\"a photo of …\"), handle per-user privacy filtering before search, and re-rank the top 100–1,000 with a stronger fused model for queries involving counts, negation or relations, where a single embedding is weak. Evaluate with a labelled query set (recall@k per query type), test bias and offensive matches, and watch for typographic hijacking (photos containing the query words). Re-embed when the model changes, so keep the pipeline versioned.</p>",
    must: ["Offline image embeddings, online text embedding, ANN index with compression", "Memory and sharding estimates", "Weaknesses: counts, negation, relations; re-ranking"],
    nice: ["Evaluation by query type and safety review"],
    senior: ["Model versioning and re-embedding cost; privacy filtering before retrieval"],
    flags: ["Runs a fused model over all 1 B images per query", "No index, brute force on CPU", "Ignores evaluation"],
    follow: ["How would you support multilingual queries?", "How do you handle a model upgrade without downtime?", "How would you add 'more like this' image queries?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss DataComp and MetaCLIP: what question does each answer about CLIP's data, and what do you take away for training your own image–text model?",
    model: "<p>DataComp turns the dataset into the variable: model, code and compute are fixed, and only the filter over a 12.8 B-pair Common Crawl pool changes. It shows that at fixed compute, curation beats size: DataComp-1B (top 30% by CLIP score intersected with ImageNet-near image clusters, 1.4 B pairs) gives a ViT-L/14 79.2% ImageNet zero-shot against 75.5% for OpenAI's data and 72.3% for the unfiltered pool. Caveats: CLIP-score filtering is circular (it inherits the old model's blind spots) and ImageNet-based filters inflate ImageNet, so a broad suite (the 38-dataset average) is needed.</p><p>MetaCLIP asks what made CLIP's private data good and rebuilds it from the paper: 500,000 metadata entries, substring matching, and a cap of 20,000 pairs per entry. Its 400 M pairs beat WIT at equal compute (e.g. 70.8% against 68.3% for ViT-B/16) without using any model to filter. Takeaway: spend effort on data, balance the concept distribution, filter junk and misaligned pairs, and evaluate data choices at a fixed budget on many tasks.</p>",
    must: ["DataComp's fixed-compute design and DataComp-1B result", "MetaCLIP's balancing recipe and matched result", "Curation over raw size at fixed compute"],
    nice: ["Circularity of CLIP-score filters and benchmark-tuned filters"],
    senior: ["How to run such comparisons in-house: fixed samples seen, broad evaluation suite"],
    flags: ["Concludes 'more data is always better'", "Compares datasets trained with different compute", "Evaluates only on ImageNet"],
    follow: ["Why might filtering by CLIP score remove useful data?", "How would you balance a domain dataset without metadata?", "How does Fang et al.'s finding relate to these results?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m12-l01",
  setup() {
    Sim.init(); Zsb.init(); Lab.init(); Data.init();
    Course.onTheme(() => { Sim.render(); Zsb.render(); Lab.render(); Data.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
