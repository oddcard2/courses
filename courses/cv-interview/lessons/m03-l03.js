/* Lesson 3.3 · Initialization and gradient flow */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
// course.css sets `svg.diag text { fill; font-size }`; this helper moves fill and font-size into inline style.
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function rng(seed) { // mulberry32 + Box-Muller: standard normal samples
  let a = seed >>> 0, spare = null;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0, y = 0; while (x === 0) x = u(); y = u(); const r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
}
// E[g(z)] for z ~ N(0, 1), Simpson's rule on [-10, 10] (error far below the digits shown)
function gaussE(g) { const n = 4000, a = -10, h = 20 / n; let s = 0; for (let i = 0; i <= n; i++) { const z = a + i * h, w = (i === 0 || i === n) ? 1 : (i % 2 ? 4 : 2); s += w * g(z) * Math.exp(-z * z / 2); } return s * h / 3 / Math.sqrt(2 * Math.PI); }
// erf, Abramowitz & Stegun 7.1.26 (absolute error below 1.5e-7), for GELU
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const sigm = (y) => 1 / (1 + Math.exp(-y));
const fmtv = (v) => { if (v === 0) return "0"; const a = Math.abs(v); return a >= 0.01 && a < 1000 ? v.toFixed(a < 1 ? 3 : 2) : v.toExponential(1); };
const sci = (v) => { if (v === 0) return "0"; const a = Math.abs(v); return a >= 0.001 && a < 1e4 ? (a < 10 ? v.toFixed(3) : v.toFixed(1)) : v.toExponential(1); };

/* ================= signal propagation simulator (#sim) ================= */
const Sim = (function () {
  const B = 64;
  const ACT = [
    [y => Math.tanh(y), y => { const t = Math.tanh(y); return 1 - t * t; }, "tanh"],
    [y => y > 0 ? y : 0, y => y > 0 ? 1 : 0, "ReLU"],
    [y => y > 0 ? y : 0.25 * y, y => y > 0 ? 1 : 0.25, "PReLU"],
    [y => sigm(y), y => { const s = sigm(y); return s * (1 - s); }, "sigmoid"]
  ];
  const SD = (i, n) => [0.01, 1 / Math.sqrt(3 * n), Math.sqrt(2 / (n + n)), Math.sqrt(2 / n)][i];
  let act = 1, initI = 3, L = 30, W = 128, seed = 1, Hl = 30;
  let pool = { key: "", mats: [], X: null, G: null }, res = null, pending = false;
  // Inputs, top gradient and weights come from separate seeded streams, so changing the depth
  // keeps the first layers' weights (and the inputs) identical.
  function data(sd, w, depth) {
    const key = sd + "|" + w;
    if (pool.key !== key) {
      const rx = rng(sd * 7919 + w), rg = rng(sd * 104729 + w + 1);
      const X = new Float64Array(B * w), G = new Float64Array(B * w);
      for (let i = 0; i < X.length; i++) X[i] = rx();
      for (let i = 0; i < G.length; i++) G[i] = rg();
      pool = { key, mats: [], X, G, rw: rng(sd * 15485863 + w + 2) };
    }
    while (pool.mats.length < depth) { const m = new Float64Array(w * w); for (let i = 0; i < m.length; i++) m[i] = pool.rw(); pool.mats.push(m); }
    return pool;
  }
  const rmsOf = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
  const meanOf = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };
  // pure: forward and backward pass through a depth-L, width-w plain network (no biases, no normalization)
  function compute(p) {
    const w = p.W, depth = p.L, D = data(p.seed, w, depth), sd = SD(p.initI, w), f = ACT[p.act][0], df = ACT[p.act][1];
    const hs = [D.X], zs = [];
    for (let l = 0; l < depth; l++) {
      const h = hs[l], Wm = D.mats[l], z = new Float64Array(B * w), o = new Float64Array(B * w);
      for (let b = 0; b < B; b++) {
        const hb = b * w;
        for (let i = 0; i < w; i++) { let s = 0; const wi = i * w; for (let j = 0; j < w; j++) s += h[hb + j] * Wm[wi + j]; s *= sd; z[hb + i] = s; o[hb + i] = f(s); }
      }
      zs.push(z); hs.push(o);
    }
    // gh[l] = gradient with respect to hs[l]; the gradient arriving at the top is standard normal
    const gh = new Array(depth + 1), gz = new Array(depth); gh[depth] = D.G;
    for (let l = depth - 1; l >= 0; l--) {
      const z = zs[l], up = gh[l + 1], Wm = D.mats[l], g = new Float64Array(B * w), prev = new Float64Array(B * w);
      for (let k = 0; k < B * w; k++) g[k] = up[k] * df(z[k]);
      gz[l] = g;
      for (let b = 0; b < B; b++) {
        const hb = b * w;
        for (let i = 0; i < w; i++) { const gi = g[hb + i] * sd; if (gi === 0) continue; const wi = i * w; for (let j = 0; j < w; j++) prev[hb + j] += gi * Wm[wi + j]; }
      }
      gh[l] = prev;
    }
    // per-example weight gradient of layer l is the outer product g_l h_l^T; its RMS entry is RMS(g_l)·RMS(h_l)
    // (the raw weights are N(0,1) and scaled by sd, so the gradient with respect to the scaled weights is used)
    const wg = [];
    for (let l = 0; l < depth; l++) {
      let s = 0;
      for (let b = 0; b < B; b++) {
        let sg = 0, sh = 0; const hb = b * w;
        for (let i = 0; i < w; i++) { sg += gz[l][hb + i] * gz[l][hb + i]; sh += hs[l][hb + i] * hs[l][hb + i]; }
        s += Math.sqrt(sg / w) * Math.sqrt(sh / w);
      }
      wg.push(s / B);
    }
    const dead = [];
    for (let l = 1; l <= depth; l++) { let d = 0; for (let i = 0; i < w; i++) { let any = false; for (let b = 0; b < B; b++) if (zs[l - 1][b * w + i] > 0) { any = true; break; } if (!any) d++; } dead.push(d); }
    // mean cosine similarity between the activation vectors of different inputs, per layer (1 = all inputs look the same)
    const cos = hs.map(h => {
      const nr = []; for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < w; i++) s += h[b * w + i] * h[b * w + i]; nr.push(Math.sqrt(s)); }
      let c = 0, n = 0;
      for (let b1 = 0; b1 < B; b1++) for (let b2 = b1 + 1; b2 < B; b2++) { if (!(nr[b1] > 0 && nr[b2] > 0)) continue; let s = 0; for (let i = 0; i < w; i++) s += h[b1 * w + i] * h[b2 * w + i]; c += s / (nr[b1] * nr[b2]); n++; }
      return n ? c / n : 0;
    });
    return { hRms: hs.map(rmsOf), hMean: hs.map(meanOf), gRms: gh.map(rmsOf), wg, dead, cos, hs, L: depth, W: w, act: p.act };
  }
  function summary(R) {
    const L = R.L;
    return {
      top: R.hRms[L], gIn: R.gRms[0],
      aPer: Math.pow(R.hRms[L] / R.hRms[1], 1 / Math.max(1, L - 1)),
      gPer: Math.pow(R.gRms[0] / R.gRms[L - 1], 1 / Math.max(1, L - 1)),
      wgRatio: R.wg[0] / R.wg[L - 1]
    };
  }
  function schedule() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; res = compute({ act, initI, L, W, seed }); render(); }); }
  function render() {
    if (!res) return;
    const svg = $("#svgSp"); svg.innerHTML = "";
    const x0 = 46, x1 = 456, y0 = 12, y1 = 222, lo = -6, hi = 4;
    const Xp = l => x0 + l / L * (x1 - x0), Yp = v => { const lg = Math.log10(Math.max(v, 1e-30)); return y1 - (Math.max(lo, Math.min(hi, lg)) - lo) / (hi - lo) * (y1 - y0); };
    svgEl("rect", { x: x0, y: Yp(10), width: x1 - x0, height: Yp(0.1) - Yp(10), fill: css("--good-soft") }, svg);
    for (let e = lo; e <= hi; e += 2) { svgEl("line", { x1: x0, y1: Yp(10 ** e), x2: x1, y2: Yp(10 ** e), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 5, y: Yp(10 ** e) + 4, "text-anchor": "end" }, e === 0 ? "1" : `1e${e}`); }
    const step = L > 60 ? 20 : L > 30 ? 10 : 5;
    for (let l = 0; l <= L; l += step) txt(svg, { x: Xp(l), y: y1 + 15, "text-anchor": "middle" }, String(l));
    txt(svg, { x: x0 - 6, y: y1 + 30, "text-anchor": "end" }, "layer");
    const line = (arr, off, col, dash) => { let d = ""; arr.forEach((v, i) => { d += (i ? "L" : "M") + Xp(i + off).toFixed(1) + " " + Yp(v).toFixed(1); }); const a = { d, fill: "none", stroke: col, "stroke-width": 2 }; if (dash) a["stroke-dasharray"] = dash; svgEl("path", a, svg); };
    line(res.hRms, 0, css("--accent")); line(res.gRms, 0, css("--hot")); line(res.wg, 0, css("--good"), "5 3");
    svgEl("line", { x1: Xp(Hl), y1: y0, x2: Xp(Hl), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
    [["activation RMS", css("--accent")], ["gradient RMS", css("--hot")], ["weight-grad RMS", css("--good")]].forEach(([lab, c], k) => { svgEl("rect", { x: x0 + 8 + k * 136, y: y1 + 24, width: 14, height: 4, fill: c }, svg); txt(svg, { x: x0 + 26 + k * 136, y: y1 + 30 }, lab); });
    // histogram of the activations at layer Hl
    const hsvg = $("#svgSpH"); hsvg.innerHTML = "";
    const h = res.hs[Hl], s = res.hRms[Hl], name = ACT[act][2];
    let a, b;
    if (act === 0) { a = -1; b = 1; } else if (act === 3) { a = 0; b = 1; } else { a = act === 2 ? -1.2 * s : 0; b = 3 * s || 1e-9; }
    const NB = 30, bins = new Array(NB).fill(0); let zeros = 0, sat = 0;
    for (let i = 0; i < h.length; i++) {
      const v = h[i];
      if (act === 1 && v === 0) { zeros++; continue; }
      if ((act === 0 && Math.abs(v) > 0.99) || (act === 3 && (v < 0.01 || v > 0.99))) sat++;
      const k = Math.floor((v - a) / (b - a) * NB); if (k >= 0 && k < NB) bins[k]++;
    }
    const mx = Math.max(1, ...bins), hx0 = 10, hx1 = 210, hy0 = 30, hy1 = 210;
    txt(hsvg, { x: 110, y: 16, "text-anchor": "middle", class: "ks-t" }, `layer ${Hl} activations (${name})`);
    bins.forEach((c, k) => { const bw = (hx1 - hx0) / NB, hgt = c / mx * (hy1 - hy0); svgEl("rect", { x: hx0 + k * bw, y: hy1 - hgt, width: bw - 1, height: hgt, fill: css("--accent"), "fill-opacity": 0.8 }, hsvg); });
    svgEl("line", { x1: hx0, y1: hy1, x2: hx1, y2: hy1, stroke: css("--line") }, hsvg);
    txt(hsvg, { x: hx0, y: hy1 + 15 }, fmtv(a));
    txt(hsvg, { x: hx1, y: hy1 + 15, "text-anchor": "end" }, fmtv(b));
    txt(hsvg, { x: 110, y: hy1 + 34, "text-anchor": "middle" }, act === 1 ? `${(100 * zeros / h.length).toFixed(0)}% exactly zero (not shown)` : (act === 0 || act === 3) ? `${(100 * sat / h.length).toFixed(0)}% saturated` : `RMS ${fmtv(s)}`);
    const S = summary(res);
    $("#spInfo").innerHTML = `top-layer activation RMS <b>${fmtv(S.top)}</b> · gradient RMS at the input <b>${fmtv(S.gIn)}</b> · average change per layer: activations <b>×${S.aPer.toFixed(3)}</b> going up, gradients <b>×${S.gPer.toFixed(3)}</b> going down · weight-gradient RMS, first layer / last layer: <b>${fmtv(S.wgRatio)}</b>` +
      (act === 3 ? ` · sigmoid outputs have mean ${res.hMean[L].toFixed(2)}, so E[x²] ≠ Var(x)` : "") +
      (act === 1 ? ` · units of layer ${Hl} that are zero for all 64 inputs: <b>${res.dead[Hl - 1]}/${W}</b>` : "") +
      ` · mean cosine similarity between inputs at layer ${Hl}: <b>${res.cos[Hl].toFixed(2)}</b>`;
    return S;
  }
  function init() {
    segInit("spAct", act, v => { act = v; schedule(); });
    segInit("spInit", initI, v => { initI = v; schedule(); });
    segInit("spW", W, v => { W = v; schedule(); });
    $("#spL").addEventListener("input", e => { L = +e.target.value; $("#spLOut").textContent = L; const hs = $("#spH"); hs.max = L; if (Hl > L) { Hl = L; hs.value = L; $("#spHOut").textContent = L; } schedule(); });
    $("#spH").addEventListener("input", e => { Hl = +e.target.value; $("#spHOut").textContent = Hl; render(); });
    $("#spSeed").addEventListener("click", () => { seed++; schedule(); });
    res = compute({ act, initI, L, W, seed }); render();
  }
  return { init, render, compute, summary };
})();

/* ================= what an activation keeps of the second moment (#rg) ================= */
const Rg = (function () {
  const N = 20000;
  const NAMES = ["ReLU", "leaky / PReLU", "tanh", "sigmoid", "GELU"];
  const F = (k, a) => [y => y > 0 ? y : 0, y => y > 0 ? y : a * y, y => Math.tanh(y), y => sigm(y), y => 0.5 * y * (1 + erf(y / Math.SQRT2))][k];
  let actI = 0, a = 0.25, s = 1, Z = null;
  function samples() { if (!Z) { const r = rng(2015); Z = new Float64Array(N); for (let i = 0; i < N; i += 2) { const v = r(); Z[i] = v; Z[i + 1] = -v; } } return Z; }   // ± pairs: the symmetry of y is exact
  // pure: sample y ~ N(0, s²), apply f, measure moments; "exact" by numerical integration
  function compute(k, aa, ss) {
    const z = samples(), f = F(k, aa); let m2i = 0, m2o = 0, m1o = 0, zeros = 0;
    for (let i = 0; i < N; i++) { const y = ss * z[i], o = f(y); m2i += y * y; m2o += o * o; m1o += o; if (o === 0) zeros++; }
    m2i /= N; m2o /= N; m1o /= N;
    const ex = gaussE(t => { const o = f(ss * t); return o * o; }) / (ss * ss);
    return { m2i, m2o, kept: m2o / m2i, mean: m1o, vr: m2o - m1o * m1o, exact: ex, gain: 1 / Math.sqrt(ex), zeros: zeros / N };
  }
  function hist(svg, vals, lo, hi, x0, x1, y0, y1, col, skipZero) {
    const NB = 36, bins = new Array(NB).fill(0); let z0 = 0;
    for (let i = 0; i < vals.length; i++) { const v = vals[i]; if (skipZero && v === 0) { z0++; continue; } const k = Math.floor((v - lo) / (hi - lo) * NB); if (k >= 0 && k < NB) bins[k]++; }
    const mx = Math.max(1, ...bins), bw = (x1 - x0) / NB;
    bins.forEach((c, k) => { const hgt = c / mx * (y1 - y0); svgEl("rect", { x: x0 + k * bw, y: y1 - hgt, width: Math.max(0.5, bw - 1), height: hgt, fill: col, "fill-opacity": 0.8 }, svg); });
    svgEl("line", { x1: x0, y1: y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    return z0;
  }
  function render() {
    $("#rgAOut").textContent = a.toFixed(2); $("#rgSOut").textContent = s.toFixed(1);
    $("#rgA").disabled = actI !== 1;
    const R = compute(actI, a, s), z = samples(), f = F(actI, a);
    const svg = $("#svgRg"); svg.innerHTML = "";
    const ys = new Float64Array(N), os = new Float64Array(N);
    for (let i = 0; i < N; i++) { ys[i] = s * z[i]; os[i] = f(ys[i]); }
    // left: input y
    txt(svg, { x: 170, y: 16, "text-anchor": "middle", class: "ks-t" }, `input y ~ N(0, ${s.toFixed(1)}²)`);
    hist(svg, ys, -4 * s, 4 * s, 20, 320, 28, 190, css("--accent"), false);
    txt(svg, { x: 20, y: 206 }, fmtv(-4 * s)); txt(svg, { x: 170, y: 206, "text-anchor": "middle" }, "0"); txt(svg, { x: 320, y: 206, "text-anchor": "end" }, fmtv(4 * s));
    txt(svg, { x: 170, y: 224, "text-anchor": "middle" }, `E[y²] = ${R.m2i.toFixed(3)}`);
    // right: output f(y)
    let lo, hi;
    if (actI === 2) { lo = -1; hi = 1; } else if (actI === 3) { lo = 0; hi = 1; } else { lo = Math.min(0, f(-4 * s), actI === 4 ? -0.17 : 0); hi = Math.max(f(4 * s), 1e-9); if (lo < 0) lo *= 1.05; }
    txt(svg, { x: 510, y: 16, "text-anchor": "middle", class: "ks-t" }, `output ${NAMES[actI]}(y)`);
    const skip = actI === 0;
    const z0 = hist(svg, os, skip ? 0 : lo, hi, 360, 660, 28, 190, css("--hot"), skip);
    txt(svg, { x: 360, y: 206 }, fmtv(skip ? 0 : lo)); txt(svg, { x: 660, y: 206, "text-anchor": "end" }, fmtv(hi));
    txt(svg, { x: 510, y: 224, "text-anchor": "middle" }, skip ? `E[f²] = ${R.m2o.toFixed(3)} · ${(100 * z0 / N).toFixed(1)}% exactly 0 (not drawn)` : `E[f²] = ${R.m2o.toFixed(3)}`);
    $("#rgRes").innerHTML = resCells([
      ["Kept fraction", R.kept.toFixed(3), `E[f²] / E[y²]; exact ${R.exact.toFixed(3)}`],
      ["Gain needed", R.gain.toFixed(3), "1/√kept: std = gain/√n"],
      ["Mean of f(y)", R.mean.toFixed(3), actI === 2 ? "zero: tanh is odd" : "not zero"],
      ["Var of f(y)", R.vr.toFixed(3), "= E[f²] − mean²"]
    ]);
    return R;
  }
  function init() {
    segInit("rgAct", actI, v => { actI = v; render(); });
    $("#rgA").addEventListener("input", e => { a = +e.target.value; render(); });
    $("#rgS").addEventListener("input", e => { s = +e.target.value; render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= forward and backward through VGG's convolutions (#vg) ================= */
const Vg = (function () {
  const MODELS = [
    ["B · 10 conv", [64, 64, 128, 128, 256, 256, 512, 512, 512, 512]],
    ["16 · 13 conv", [64, 64, 128, 128, 256, 256, 256, 512, 512, 512, 512, 512, 512]],
    ["19 · 16 conv", [64, 64, 128, 128, 256, 256, 256, 256, 512, 512, 512, 512, 512, 512, 512, 512]]
  ];
  const SCH = ["std 0.01", "std 0.1", "PyTorch default", "Xavier", "He fan-in", "He fan-out"];
  // weight variance for a 3×3 conv with c input and d output channels
  const VAR = (s, c, d) => { const fi = 9 * c, fo = 9 * d; return [1e-4, 1e-2, 1 / (3 * fi), 2 / (fi + fo), 2 / fi, 2 / fo][s]; };
  let m = 0, sch = 0;
  // pure: He et al.'s per-layer factors (eq. 9 forward, eq. 13 backward), mean-field, convolutions only
  function compute(mi, s) {
    const outs = MODELS[mi][1], L = outs.length, ins = [3].concat(outs.slice(0, L - 1));
    const Fw = [], Bw = [];
    for (let l = 0; l < L; l++) {
      const c = ins[l], d = outs[l], v = VAR(s, c, d);
      Fw.push((l === 0 ? 1 : 0.5) * 9 * c * v);   // layer 1 sees the image, which is not rectified
      Bw.push(0.5 * 9 * d * v);
    }
    const fwd = [1]; for (let l = 0; l < L; l++) fwd.push(fwd[l] * Fw[l]);            // activation variance after layer l / input
    const bwd = new Array(L + 1); bwd[L] = 1; for (let l = L - 1; l >= 0; l--) bwd[l] = bwd[l + 1] * Bw[l];   // gradient variance at the input of layer l+1 / top
    const rest = (arr) => arr.slice(1);
    return { L, Fw, Bw, fwdStd: fwd.map(Math.sqrt), bwdStd: bwd.map(Math.sqrt), topStd: Math.sqrt(fwd[L]), conv2Std: Math.sqrt(bwd[1]),
      fMin: Math.min(...rest(Fw)), fMax: Math.max(...rest(Fw)), bMin: Math.min(...rest(Bw)), bMax: Math.max(...rest(Bw)), first: Fw[0] };
  }
  function render() {
    const R = compute(m, sch), L = R.L;
    const svg = $("#svgVg"); svg.innerHTML = "";
    const x0 = 56, x1 = 660, y0 = 14, y1 = 200, lo = -8, hi = 8;
    const Xp = l => x0 + l / L * (x1 - x0), Yp = v => { const lg = Math.log10(Math.max(v, 1e-30)); return y1 - (Math.max(lo, Math.min(hi, lg)) - lo) / (hi - lo) * (y1 - y0); };
    svgEl("rect", { x: x0, y: Yp(10), width: x1 - x0, height: Yp(0.1) - Yp(10), fill: css("--good-soft") }, svg);
    for (let e = lo; e <= hi; e += 4) { svgEl("line", { x1: x0, y1: Yp(10 ** e), x2: x1, y2: Yp(10 ** e), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 6, y: Yp(10 ** e) + 4, "text-anchor": "end" }, e === 0 ? "1" : `1e${e}`); }
    for (let l = 0; l <= L; l++) txt(svg, { x: Xp(l), y: y1 + 15, "text-anchor": "middle" }, l === 0 ? "in" : String(l));
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "convolution layer");
    const path = (arr, col) => { let d = ""; arr.forEach((v, l) => { d += (l ? "L" : "M") + Xp(l).toFixed(1) + " " + Yp(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2 }, svg); arr.forEach((v, l) => svgEl("circle", { cx: Xp(l), cy: Yp(v), r: 2.6, fill: col }, svg)); };
    path(R.fwdStd, css("--accent")); path(R.bwdStd, css("--hot"));
    [["activation std (forward)", css("--accent")], ["gradient std (backward)", css("--hot")]].forEach(([lab, c], k) => { svgEl("rect", { x: x0 + 4 + k * 200, y: y1 + 25, width: 14, height: 4, fill: c }, svg); txt(svg, { x: x0 + 22 + k * 200, y: y1 + 31 }, lab); });
    const rng2 = (a, b) => Math.abs(a - b) < 1e-9 ? a.toFixed(3) : `${a.toFixed(3)}–${b.toFixed(3)}`;
    $("#vgRes").innerHTML = resCells([
      ["Activation std", sci(R.topStd), "after the last conv, input = 1"],
      ["Gradient std at conv2", sci(R.conv2Std), "relative to the top"],
      ["Forward ×/layer", rng2(R.fMin, R.fMax), "variance, layers 2+"],
      ["Backward ×/layer", rng2(R.bMin, R.bMax), "variance, layers 2+"]
    ]);
    return R;
  }
  function init() {
    segInit("vgM", m, v => { m = v; render(); });
    // two button groups (fixed std, or a rule) select one scheme; pressing one clears the other
    let setS = null, setR = null;
    setS = segInit("vgS", sch, v => { sch = v; setR(-1); render(); });
    setR = segInit("vgR", -1, v => { sch = v; setS(-1); render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= init calculator (#ic) ================= */
const Calc = (function () {
  let type = 0, actI = 0;
  // [name, gain, forward keep factor E[f(y)²]/Var(y), backward keep factor E[f'(y)²]] (tanh: small-signal values)
  const ACTS = [["ReLU", Math.SQRT2, 0.5, 0.5], ["tanh", 5 / 3, 1, 1], ["linear", 1, 1, 1], ["leaky 0.01", Math.sqrt(2 / (1 + 1e-4)), (1 + 1e-4) / 2, (1 + 1e-4) / 2]];
  // 20 identical layers: exact power for positively homogeneous activations, the infinite-width recursion
  // q <- n·σ²·E[tanh(√q z)²] (numerical integration) for tanh, starting from pre-activation variance 1
  function twenty(ai, fi, sd) {
    const c = fi * sd * sd;
    if (ai !== 1) return Math.pow(c * ACTS[ai][2], 20);
    let q = 1; for (let t = 0; t < 20; t++) { const r = Math.sqrt(q); q = c * gaussE(z => { const v = Math.tanh(r * z); return v * v; }); }
    return q;
  }
  function compute(ty, k, ci, co, ai) {
    const kk = ty === 0 ? k * k : 1, fi = kk * ci, fo = kk * co, [aname, gain, cf, cb] = ACTS[ai];
    const rows = [
      ["Xavier (Glorot)", Math.sqrt(2 / (fi + fo)), "xavier_normal_"],
      ["LeCun", Math.sqrt(1 / fi), "normal_(std=1/√n)"],
      ["Kaiming, fan_in", gain / Math.sqrt(fi), "kaiming_normal_"],
      ["Kaiming, fan_out", gain / Math.sqrt(fo), "mode='fan_out'"],
      ["PyTorch default", 1 / Math.sqrt(3 * fi), "default (a=√5)"],
      ["N(0, 0.01²)", 0.01, "normal_(std=0.01)"]
    ].map(([n, sd, call]) => ({ n, sd, call, bound: Math.sqrt(3) * sd, fwd: fi * sd * sd * cf, bwd: fo * sd * sd * cb, t20: twenty(ai, fi, sd) }));
    return { fi, fo, aname, gain, cf, rows };
  }
  const fmt20 = (v) => v > 1e3 || v < 1e-3 ? v.toExponential(1) : v.toFixed(3);
  const cls = (f) => f > 0.8 && f < 1.25 ? "ci-ok" : (f > 0.5 && f < 2 ? "ci-warn" : "ci-bad");
  function render() {
    const k = +$("#ciK").value, ci = +$("#ciCi").value, co = +$("#ciCo").value;
    $("#ciKOut").textContent = k; $("#ciCiOut").textContent = ci; $("#ciCoOut").textContent = co;
    $("#ciK").disabled = type === 1;
    const R = compute(type, k, ci, co, actI), th = actI === 1 ? "≈" : "";
    $("#ciTable").innerHTML = `<thead><tr><th>Scheme</th><th class="num">std</th><th class="num">U bound</th><th class="num">fwd ×</th><th class="num">bwd ×</th><th class="num">20 layers</th><th>PyTorch</th></tr></thead><tbody>` +
      R.rows.map(r => `<tr><td>${r.n}</td><td class="num">${r.sd.toFixed(4)}</td><td class="num">${r.bound.toFixed(4)}</td><td class="num ${cls(r.fwd)}">${th}${r.fwd.toFixed(3)}</td><td class="num ${cls(r.bwd)}">${th}${r.bwd.toFixed(3)}</td><td class="num">${fmt20(r.t20)}</td><td><code>${r.call}</code></td></tr>`).join("") +
      `<tr class="tot"><td>fan-in / fan-out</td><td class="num" colspan="2">${R.fi.toLocaleString("en-US")} / ${R.fo.toLocaleString("en-US")}</td><td colspan="4">${R.aname} · gain ${R.gain.toFixed(3)} · keeps ${R.cf === 1 ? (actI === 1 ? "≈ all (small signals)" : "all") : (R.cf * 100).toFixed(0) + "%"} of E[y²]</td></tr></tbody>`;
    return R;
  }
  function init() {
    segInit("ciType", 0, v => { type = v; render(); });
    segInit("ciAct", 0, v => { actI = v; render(); });
    ["ciK", "ciCi", "ciCo"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["One layer's variance", "y = Σ wⱼxⱼ over n inputs, weights independent with mean 0: Var(y) = n · σ_w² · E[x²]. Each layer multiplies the signal's second moment by a factor; make it 1."],
  ["Compounding", "Factors multiply over depth: 0.5 per layer → 20 layers ≈ 10⁻⁶ in variance; 2 per layer → 10⁶. Xavier on 30 ReLU layers: std × 2⁻¹⁵ ≈ 3·10⁻⁵."],
  ["LeCun / Xavier", "Activations linear near 0 (tanh): σ² = 1/n_in keeps the forward pass, 1/n_out the backward pass. Glorot & Bengio's compromise: σ² = 2/(n_in + n_out), uniform bound √(6/(n_in + n_out))."],
  ["Why ReLU needs 2", "For symmetric y, exactly one of y and −y passes ReLU, so E[ReLU(y)²] = E[y²]/2. Doubling the weight variance compensates: σ² = 2/n_in (He). ReLU output: mean 0.40σ, variance 0.34σ²."],
  ["fan_in or fan_out", "fan_in keeps activations, fan_out keeps gradients. Either alone is enough: the other pass is then off by c₂/d_L (first over last width), not by a factor that grows with depth."],
  ["PReLU", "f(y) = max(0, y) + a·min(0, y), a learned per channel, init 0.25, no weight decay on a. Keeps (1 + a²)/2 of E[y²], so σ² = 2/((1 + a²)·n). Learned conv1 slopes: 0.681 / 0.596."],
  ["Conv fan-in", "fan_in = k²·C_in, fan_out = k²·C_out. 3×3 conv from 64 channels + ReLU: std = √(2/576) ≈ 0.059. U[−b, b] has variance b²/3, so b = √3 · std."],
  ["Gains", "std = gain/√fan. linear/sigmoid 1, tanh 5/3, ReLU √2, leaky √(2/(1 + a²)). Gain = 1/√(fraction of E[y²] the activation keeps); for tanh and GELU that fraction depends on the scale."],
  ["PyTorch default", "Conv2d/Linear: kaiming_uniform_(a=√5) = U(±1/√fan_in), variance 1/(3·fan_in): one sixth of He, and the same as Glorot & Bengio's 'standard' init. Fine with BatchNorm or residuals; shrinks a deep plain ReLU stack."],
  ["Weight gradients", "dW_l = δ_l x_lᵀ. In an equal-width ReLU stack, any scale error shrinks every layer's weight gradient by the same total factor. With sigmoids, σ′ ≤ 1/4 shrinks δ going down, so the bottom layers barely learn."],
  ["He et al. 2015", "Std 0.01 in VGG model B: gradient std reaching conv2 is 1/(1.7·10⁴) of what He init gives. 30-layer plain net: He init converges, Xavier stalls, but it is still worse than 14 layers. PReLU net: 4.94% top-5 (human 5.1%)."],
  ["Beyond variance", "Orthogonal init (all singular values 1), LSUV (orthonormal + rescale on a batch), zero-init last BN γ per residual block, Fixup. Prior bias: b = −ln((1 − π)/π), π = 0.01 → −4.6."]
];

/* ================= questions ================= */
const QS = [
  { id: "he3", type: "numeric", diff: 1,
    stem: "<p>A 3×3 convolution with 128 input channels is followed by ReLU. What standard deviation does He (fan-in) initialization use? Four decimals.</p>",
    answer: 0.0417, tol: 0.0005, unit: "",
    mistakes: { 0.0295: "That is √(1/1152), LeCun initialization. ReLU needs the factor 2.", 0.125: "fan-in for a conv layer is k²·C_in = 9 · 128 = 1152, not 128.", 0.0017: "That is the variance 2/1152; take the square root." },
    explain: "fan_in = 9 · 128 = 1152 (each output sums over a 3×3 window in all 128 input channels); std = √(2/1152) ≈ 0.0417." },
  { id: "xav", type: "numeric", diff: 1,
    stem: "<p>A linear layer maps 512 inputs to 256 outputs. What is the bound b of Xavier uniform initialization U[−b, b]? Four decimals.</p>",
    answer: 0.0884, tol: 0.0005, unit: "",
    mistakes: { 0.051: "That is the standard deviation √(2/768). The uniform bound is √3 times larger: √(6/768).", 0.1083: "That uses only fan-in: √(6/512). Xavier uses n_in + n_out.", 0.0078: "That is the variance 6/768; take the square root." },
    explain: "Variance 2/(512 + 256) = 2/768; a uniform U[−b, b] has variance b²/3, so b = √(3 · 2/768) = √(6/768) ≈ 0.0884." },
  { id: "two", type: "single", diff: 1,
    stem: "<p>Where does the factor 2 in He initialization (σ² = 2/n) come from?</p>",
    options: [
      ["From averaging fan-in and fan-out", "That is where Xavier's 2/(n_in + n_out) comes from, a different 2."],
      ["ReLU zeroes the negative half of its symmetric input, so E[x²] is half of the previous layer's variance; doubling the weight variance compensates.", "Correct. For every y, the value −y is equally likely and exactly one of the two passes."],
      ["From the derivative of ReLU being 2", "ReLU's derivative is 0 or 1."],
      ["It is an empirical constant tuned on ImageNet", "It is derived from the variance argument, not tuned."]
    ], correct: [1],
    explain: "E[max(0, y)²] = Var(y)/2 for y symmetric around 0, so n·σ²·½ = 1 gives σ² = 2/n." },
  { id: "factor", type: "numeric", diff: 2,
    stem: "<p>VGG-style 3×3 conv layers with 512 input channels are initialized with std 0.01 and followed by ReLU. By what factor does each layer multiply the activation variance at initialization? Four decimals.</p>",
    answer: 0.2304, tol: 0.001, unit: "×",
    mistakes: { 0.4608: "Include ReLU's ½: n · σ² · ½.", 0.48: "That is the factor on the standard deviation (√0.2304). The question asks about variance.", 0.0512: "fan-in is 9 · 512 = 4608, not 512." },
    explain: "n · σ² · ½ = 4608 · 10⁻⁴ · ½ = 0.2304. Sixteen such layers would multiply the variance by 0.2304¹⁶ ≈ 6·10⁻¹¹." },
  { id: "sig10", type: "numeric", diff: 2,
    stem: "<p>A 10-layer sigmoid network has weights with n_out · σ_w² = 1 (so the weights alone would keep the gradient's variance), and its pre-activations are near 0, where σ′(y) ≈ 1/4. By what factor does the standard deviation of the backpropagated gradient shrink from the top layer to the bottom one? Give log₁₀ of the factor, one decimal.</p>",
    answer: -6.0, tol: 0.15, unit: "",
    mistakes: { "-12": "That is the factor on the variance, (1/16)¹⁰. The question asks about the standard deviation.", "-0.6": "That is one layer, log₁₀(1/4). Ten layers multiply ten such factors.", "-3": "That uses 1/2 per layer. The sigmoid's derivative at 0 is σ(0)(1 − σ(0)) = 1/4." },
    explain: "Each layer multiplies the gradient by σ′(y) ≈ 1/4 (the weights contribute a factor 1): 4⁻¹⁰ ≈ 9.5·10⁻⁷, log₁₀ ≈ −6.0. The bottom layer's weight gradient is this tiny δ times inputs of size about 0.5, so with one learning rate the bottom layers move about a million times more slowly than the top ones and stay close to random." },
  { id: "pyt", type: "single", diff: 2,
    stem: "<p>How does PyTorch's default initialization for Conv2d (kaiming_uniform_ with a = √5) compare with He initialization?</p>",
    options: [
      ["They are identical.", "The default passes a = √5, which changes the gain from √2 to 1/√3."],
      ["The default has one sixth of He's variance: U(±1/√fan_in), variance 1/(3·fan_in).", "Correct."],
      ["The default has twice He's variance.", "It is smaller, not larger."],
      ["The default is Xavier uniform.", "That is Keras/TensorFlow's default."]
    ], correct: [1],
    explain: "gain = √(2/(1 + 5)) = 1/√3; bound = gain · √(3/fan_in) = 1/√fan_in; variance = bound²/3 = 1/(3·fan_in). Usually harmless because BatchNorm rescales each layer or residual connections carry the signal." },
  { id: "xavtrue", type: "multi", diff: 2,
    stem: "<p>Which statements about Xavier (Glorot) initialization are true? Select all that apply.</p>",
    options: [
      ["It assumes activations that are approximately linear around zero, with zero-mean outputs.", "True: the derivation sets E[x²] = Var(y_prev), which needs f(y) ≈ y."],
      ["It compromises between preserving forward variance (1/n_in) and backward variance (1/n_out).", "True: σ² = 2/(n_in + n_out)."],
      ["It is the best choice for deep plain ReLU networks.", "False: with ReLU it loses a factor of 2 in variance per layer; He et al.'s 30-layer network stalled with it."],
      ["Its uniform version has bound √(6/(n_in + n_out)).", "True: b = √3 · std = √(3 · 2/(n_in + n_out))."]
    ], correct: [0, 1, 3],
    explain: "Xavier for tanh-like activations (where it is a small-signal approximation), He for rectifiers." },
  { id: "ex2", type: "single", diff: 3,
    stem: "<p>Why does the per-layer variance formula use E[x²] rather than Var(x) for the layer's input?</p>",
    options: [
      ["They are always equal.", "Only for zero-mean inputs."],
      ["Var(wx) = E[w²]E[x²] − (E[w]E[x])² = σ_w²E[x²] when E[w] = 0, and inputs after ReLU or sigmoid have non-zero mean, so E[x²] ≠ Var(x).", "Correct. For ReLU of a unit-variance Gaussian, E[x²] = 0.5 but Var(x) ≈ 0.34."],
      ["Because weights have non-zero mean", "The derivation assumes zero-mean weights."],
      ["It is a notational convention with no effect", "For ReLU it changes the result: using Var(x) ≈ 0.34σ² instead of E[x²] = 0.5σ² would give the wrong factor."]
    ], correct: [1],
    explain: "This is exactly where the ReLU factor ½ enters: E[x²] for x = max(0, y) is Var(y)/2, while Var(x) = (½ − 1/(2π))·Var(y)." },
  { id: "prelu", type: "numeric", diff: 2,
    stem: "<p>A layer with fan-in 1000 is followed by PReLU initialized at a = 0.25. What standard deviation keeps the forward variance constant? Four decimals.</p>",
    answer: 0.0434, tol: 0.0005, unit: "",
    mistakes: { 0.0447: "That is He's √(2/1000) for plain ReLU. Divide by (1 + a²) = 1.0625 inside the root.", 0.0316: "That is LeCun's √(1/1000), right only for a = 1 (a linear unit)." },
    explain: "PReLU keeps (1 + a²)/2 = 0.53125 of the second moment: σ = √(2 / ((1 + 0.25²) · 1000)) = √(2/1062.5) ≈ 0.0434." },
  { id: "mode", type: "single", diff: 2,
    stem: "<p>What is the difference between He initialization's fan_in and fan_out modes?</p>",
    options: [
      ["fan_in preserves the variance of forward activations; fan_out preserves the variance of backpropagated gradients.", "Correct. He et al. show that either one alone suffices: the other pass is then off only by the ratio of the first and last widths."],
      ["fan_in is for convolutions, fan_out for linear layers", "Both modes apply to both layer types."],
      ["fan_out doubles the variance", "It divides by n_out instead of n_in; whether that is larger depends on the layer."],
      ["fan_out is used only at the last layer", "It is a global choice for all layers."]
    ], correct: [0],
    explain: "Forward, each output sums over fan_in inputs; backward, each input's gradient sums over the fan_out outputs it feeds. torchvision's ResNets use fan_out mode with ReLU." },
  { id: "bias", type: "numeric", diff: 2,
    stem: "<p>A sigmoid detection head should start by predicting a foreground probability of 0.01. What bias should its final layer have? Two decimals.</p>",
    answer: -4.6, tol: 0.02, unit: "",
    mistakes: { 4.6: "Check the sign: a low probability needs a negative logit.", "-2": "That is log₁₀; use the natural logarithm of π/(1 − π)." },
    explain: "Solve σ(b) = π: b = ln(π/(1 − π)) = ln(0.01/0.99) ≈ −4.60." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>After this initialization, a plain (non-residual) VGG-style network with conv → BatchNorm → ReLU blocks outputs the same prediction for every image, and its loss does not move. Why?</p><pre>for m in model.modules():\n    if isinstance(m, nn.Conv2d):\n        nn.init.kaiming_normal_(m.weight, mode='fan_out', nonlinearity='relu')\n    elif isinstance(m, nn.BatchNorm2d):\n        nn.init.constant_(m.weight, 0)\n        nn.init.constant_(m.bias, 0)</pre>",
    options: [
      ["fan_out mode is wrong for ReLU.", "fan_out with ReLU is a standard choice (torchvision uses it)."],
      ["Every BatchNorm scale γ is zero, so every BN layer outputs exactly 0; with no shortcut, every activation after the first block is 0 and the gradients to all earlier layers are 0 too.", "Correct. Zero-init γ only for the last BN in each residual branch, where the identity path carries the signal."],
      ["BatchNorm biases must be initialized to 1.", "β = 0 is standard."],
      ["kaiming_normal_ needs a gain argument.", "nonlinearity='relu' sets the gain √2."]
    ], correct: [1],
    explain: "BN computes γ·x̂ + β = 0 for every input. The γ themselves get no gradient either: ∂L/∂γ = Σ (∂L/∂out)·x̂, and ∂L/∂out passes through ReLU at exactly 0, whose derivative PyTorch defines as 0. Only the classifier's bias can learn, so the output is the same for every image. The zero-γ trick (Goyal et al., 2017) is meant for residual blocks, where each block then starts as the identity." },
  { id: "ortho", type: "single", diff: 3,
    stem: "<p>What problem does orthogonal initialization address that variance matching does not?</p>",
    options: [
      ["It removes the need for nonlinearities.", "Unrelated: the network still needs nonlinearities to compute anything beyond a linear map."],
      ["Variance matching only fixes the average squared singular value of the layer-to-layer maps; the singular values of the end-to-end product still spread out with depth. Orthogonal matrices keep all of them at 1 (exactly, in linear networks).", "Correct: Saxe et al. call this dynamical isometry."],
      ["It makes networks invariant to rotations of the input.", "Unrelated: the weights are orthogonal matrices, the network is not rotation-invariant."],
      ["It prevents overfitting.", "It is about optimization at initialization, not generalization."]
    ], correct: [1],
    explain: "For products of scaled Gaussian matrices, most singular values become tiny while a long tail becomes very large (Saxe et al.): some directions explode while others vanish, although the average is right. An orthogonal product has all singular values equal to 1. Pennington et al. (2017) later showed that ReLU networks cannot reach this isometry, while tanh-like networks with orthogonal weights can." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Layer-wise unsupervised pretraining of deep networks", "Glorot & Bengio: normalized initialization", "Saxe et al.: orthogonal initialization", "He et al.: initialization for rectifiers and PReLU", "Fixup: deep residual networks without normalization"],
    start: [3, 0, 4, 2, 1],
    explain: "2006 → 2010 → 2013 → 2015 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive He initialization for a ReLU network. State your assumptions, and explain how the result differs from Xavier initialization.",
    model: `<p><b>Setup.</b> Layer \\(\\ell\\): \\(y_\\ell = W_\\ell x_\\ell\\), \\(x_\\ell = \\max(0, y_{\\ell-1})\\), fan-in \\(n_\\ell\\). Assume the weights are i.i.d., zero mean, variance \\(\\sigma^2\\), symmetric around 0 and independent of the inputs; the inputs are i.i.d.</p>
<p><b>One layer.</b> Each \\(y\\) is a sum of \\(n_\\ell\\) independent products \\(w x\\). Each product has mean \\(\\mathbb{E}[w]\\mathbb{E}[x] = 0\\) and variance \\(\\mathbb{E}[w^2]\\mathbb{E}[x^2]\\), and variances of independent terms add, so \\(\\operatorname{Var}(y_\\ell) = n_\\ell \\sigma^2 \\mathbb{E}[x_\\ell^2]\\). It is \\(\\mathbb{E}[x^2]\\), not \\(\\operatorname{Var}(x)\\), because ReLU outputs are not zero-mean.</p>
<p><b>ReLU.</b> \\(y_{\\ell-1}\\) is symmetric around 0 (a sum of products with symmetric weights). For every value \\(y\\), the value \\(-y\\) is equally likely, and exactly one of the two passes ReLU, so ReLU keeps exactly half of the second moment: \\(\\mathbb{E}[x_\\ell^2] = \\tfrac12\\operatorname{Var}(y_{\\ell-1})\\).</p>
<p><b>Condition.</b> \\(\\operatorname{Var}(y_\\ell) = \\tfrac12 n_\\ell \\sigma^2 \\operatorname{Var}(y_{\\ell-1})\\). Over \\(L\\) layers the factors multiply, so each must be 1: \\(\\sigma = \\sqrt{2/n_\\ell}\\). For a conv layer \\(n = k^2 C_{in}\\).</p>
<p><b>Backward</b> gives \\(\\sigma = \\sqrt{2/n_{out}}\\) by the same argument (each input's gradient sums over the \\(n_{out}\\) outputs it feeds, and ReLU's derivative is 1 for half of them). Either alone works, since the mismatch telescopes to a ratio of two widths rather than compounding with depth.</p>
<p><b>Versus Xavier:</b> Xavier assumes a linear regime with zero-mean outputs (tanh near 0) and uses \\(2/(n_{in}+n_{out})\\), about \\(1/n\\) for equal widths. With ReLU that loses a factor of 2 per layer: 30 layers shrink the variance by \\(2^{30} \\approx 10^9\\) (the std by about \\(3\\cdot10^{4}\\)), and He et al.'s 30-layer plain network stalled with Xavier but trained with their initialization.</p>`,
    must: ["Var(y) = n σ² E[x²] with stated independence/zero-mean assumptions", "E[ReLU(y)²] = Var(y)/2 for symmetric y, with the reason", "Result σ² = 2/n_in (and fan-in = k²C_in for convs)"],
    nice: ["Backward/fan-out version", "Quantified failure of Xavier with ReLU"],
    senior: ["E[x²] vs Var(x) subtlety", "Telescoping argument for one-sided preservation"],
    flags: ["Uses Var(x) without justification for ReLU", "Forgets the kernel size in conv fan-in", "Says the 2 comes from averaging fan-in and fan-out"],
    follow: ["What changes for leaky ReLU or GELU?", "Why does BatchNorm make this less important?", "What goes wrong in a ResNet without normalization even with He init?"] },
  { id: "deadnet", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A 40-layer plain CNN without normalization trains fine at 10 layers, but at 40 layers the loss is stuck at its initial value. How do you diagnose and fix this?",
    model: `<p><b>Diagnose first, with one batch at initialization:</b></p>
<ul>
<li>Log the RMS (and mean) of activations after each layer, and of gradients with respect to each layer's input and weights. Geometric decay with depth means the per-layer factor is below 1 (vanishing); growth means above 1 (exploding, often ending in NaNs). A loss stuck at exactly ln K (K classes) means the output does not depend on the input: the signal has vanished before the top.</li>
<li>Check the initialization actually applied: framework defaults (PyTorch's U(±1/√fan_in) has a sixth of He's variance, a factor 6⁴⁰ ≈ 10³¹ over 40 layers), custom code that skips some layers, or fan-in computed without the kernel size.</li>
<li>Check activation statistics: the fraction of ReLU units that are zero for the whole batch, saturation if sigmoid/tanh are used, and whether different images still give different features at the top (cosine similarity between images).</li>
<li>Rule out unrelated bugs: overfit one small batch with the 10-layer and the 40-layer net; check that the initial loss is ≈ ln K.</li>
</ul>
<p><b>Fixes:</b></p>
<ol>
<li>He initialization matched to the activation (gain √2 for ReLU), applied to every conv and linear layer; verify that per-layer RMS stays roughly constant.</li>
<li>Add normalization (BatchNorm, or GroupNorm for small batches) after each convolution.</li>
<li>Add residual connections; with them, zero-init the last BN γ in each block (or use Fixup without normalization).</li>
<li>Learning-rate warmup and gradient clipping for stability in the first steps.</li>
</ol>
<p>Even with correct initialization, deep plain networks reach worse training error than shallower ones (He et al. 2015 already saw a 30-layer net do worse than a 14-layer one; ResNet's paper shows 56 vs 20 layers). Residual connections are the real fix for depth (lesson 3.5).</p>`,
    must: ["Per-layer activation/gradient statistics as diagnostic", "Checks which initialization was actually applied", "He init and normalization/residuals as fixes"],
    nice: ["Framework default caveat with the compounded number", "Overfit-tiny-batch sanity check", "Initial loss ≈ ln K means the output ignores the input"],
    senior: ["Mentions the degradation problem beyond initialization", "Zero-init residual / Fixup"],
    flags: ["Only tunes the learning rate", "Adds dropout"],
    follow: ["What would you see if gradients exploded instead?", "Why do residual connections help even with good init?", "How do you choose between BatchNorm and GroupNorm?"] },
  { id: "bnmatter", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why is initialization much less critical in networks with BatchNorm? When does it still matter?",
    model: `<p><b>Why less critical.</b> A BatchNorm layer divides its input by the batch standard deviation, so its output does not depend on the scale of the preceding weights: \\(\\text{BN}(aWx) = \\text{BN}(Wx)\\) for \\(a > 0\\). Whatever per-layer factor the initialization produces, the next BN layer resets each channel to zero mean and unit variance (times γ, plus β), so the factors no longer multiply through depth. The backward pass through BN divides by the same standard deviation, so the gradient scale is reset too. The weight scale then mainly changes the effective learning rate (the gradient is proportional to 1/‖W‖), which weight decay and the optimizer manage. Lesson 3.4 derives this.</p>
<p><b>When it still matters:</b></p>
<ul>
<li><b>Residual networks:</b> each block adds to the stream; zero-initializing the last γ in each branch makes every block start as the identity and eases early training, especially with large batches (Goyal et al., 2017).</li>
<li><b>Networks without batch statistics:</b> no normalization at all (Fixup, NFNets); transformers with LayerNorm, where the initialization scale and residual-branch scaling (std 0.02, 1/√N) matter for stability.</li>
<li><b>Output layers and biases:</b> prior bias in detection heads, zero or small init for new heads on pretrained backbones.</li>
<li><b>Layers before the first BN</b> and the stem.</li>
<li><b>Very large models:</b> early-training loss spikes are sensitive to initialization and warmup.</li>
</ul>`,
    must: ["BN removes dependence on the preceding weight scale", "Residual-branch init still matters", "At least one other case (no normalization, output bias, transformers)"],
    nice: ["Scale invariance changes the effective learning rate", "Zero-γ trick"],
    senior: ["Connects weight scale, weight decay and effective LR", "Mentions NFNets/Fixup or transformer residual scaling"],
    flags: ["Says initialization never matters with BN", "Confuses BN with weight normalization"],
    follow: ["Show that BN(aWx) = BN(Wx).", "Why does zero-init γ help large-batch training?", "What does LayerNorm change in this argument?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare Xavier, He, orthogonal, LSUV and Fixup initialization. Which would you use for (a) a tanh RNN, (b) a ResNet-50 with BatchNorm, (c) a 100-layer ResNet without normalization?",
    model: `<ul>
<li><b>Xavier:</b> variance 2/(n_in + n_out); for tanh/linear-like activations; balances forward and backward variance. For tanh it is a small-signal approximation.</li>
<li><b>He:</b> variance 2/n; for ReLU-family activations (adjust the gain for leaky ReLU, PReLU, GELU).</li>
<li><b>Orthogonal:</b> weight matrices with all singular values 1 (times the gain). It preserves the norm of every direction, not just the average, so products of many layers do not spread their singular values ("dynamical isometry", Saxe et al.). Especially useful for recurrent matrices that are applied at every time step.</li>
<li><b>LSUV:</b> orthonormal init, then, layer by layer from the bottom, rescale each layer so its output variance on a data batch is 1. Activation-agnostic and data-dependent; it needs a representative batch.</li>
<li><b>Fixup:</b> for residual networks without normalization: zero-init the last layer of each residual branch and the classifier, scale the other branch layers by \\(L^{-1/(2m-2)}\\) (L branches, m layers per branch), add scalar multipliers and biases. It keeps each branch's contribution small enough that the residual stream does not blow up with depth.</li>
</ul>
<p><b>(a) tanh RNN:</b> orthogonal recurrent matrix (it is applied at every time step, so a single matrix's singular values are raised to the power of the sequence length), Xavier for input-to-hidden weights; plus gradient clipping.</p>
<p><b>(b) ResNet-50 + BN:</b> He (fan_out, ReLU) for convolutions, zero-init the last BN γ in each bottleneck, standard init for the classifier (or small/zero when fine-tuning). BN makes the exact conv scale secondary.</p>
<p><b>(c) 100-layer ResNet, no normalization:</b> Fixup (or SkipInit-style zero-initialized residual scalars, or NFNet-style scaled weight standardization). With plain He init in every branch, each block roughly doubles the stream's variance, \\(\\operatorname{Var}(x_{l+1}) = \\operatorname{Var}(x_l) + \\operatorname{Var}(F(x_l)) \\approx 2\\operatorname{Var}(x_l)\\), so the output variance grows exponentially with depth (the Fixup paper's starting point). With BatchNorm inside each branch, the branch output has fixed variance and the growth is only linear.</p>`,
    must: ["Correct definitions of Xavier and He", "Sensible choice for each scenario", "Residual-without-norm needs branch scaling (Fixup or similar)"],
    nice: ["Orthogonal for recurrent matrices, with the reason", "LSUV as a data-driven alternative"],
    senior: ["Explains why residual variance grows exponentially without normalization (and only linearly with BN in the branch)", "Zero-init γ for (b)"],
    flags: ["Uses N(0, 0.01²) everywhere", "Claims BN networks need Fixup"],
    follow: ["Derive Var(x_{l+1}) ≈ 2 Var(x_l) for a ResNet with He-initialized branches.", "How would you initialize GELU layers?", "What does LSUV cost in practice?"] }
];

/* ================= boot */
Course.lesson({
  id: "m03-l03",
  setup() {
    Sim.init(); Rg.init(); Vg.init(); Calc.init();
    Course.onTheme(() => { Sim.render(); Rg.render(); Vg.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
