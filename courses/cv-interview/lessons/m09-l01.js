/* Lesson 9.1 · Visual explanations */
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
const pct = v => Math.round(100 * v) + "%";
/* seeded random numbers (two generators: the first is the one the kept widgets always used) */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const sig = z => 1 / (1 + Math.exp(-z));
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

/* ---------- colours: every colour comes from a CSS variable ---------- */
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
/* image tones run from the darker of ink/surface to the lighter one, so a bright pixel looks bright in both themes;
   heat maps run from the surface colour to --bad (positive) or --accent (negative) */
function tones() {
  const ink = rgbOf("--ink"), sur = rgbOf("--surface"), lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const dark = lum(ink) < lum(sur) ? ink : sur, light = dark === ink ? sur : ink;
  const mixc = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)).concat(255);
  const pos = rgbOf("--bad"), neg = rgbOf("--accent");
  return {
    gray: v => mixc(dark, light, clamp01(v)),
    heat: t => t >= 0 ? mixc(sur, pos, Math.min(1, t)) : mixc(sur, neg, Math.min(1, -t)),
    over: (v, t) => { const g = mixc(dark, light, 0.25 + 0.5 * clamp01(v)); return t >= 0 ? mixc(g, pos, 0.85 * Math.min(1, t)) : mixc(g, neg, 0.85 * Math.min(1, -t)); }
  };
}
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
const pix = (svg, x, y, w, h, href) => svgEl("image", { x, y, width: w, height: h, href, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
const maxAbs = a => { let m = 1e-12; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; } return m; };

/* ================= kept widget 1: attributions with a saturating unit ================= */
const Ig = (function () {
  const S = 12, N = S * S;
  const isBar = i => { const r = Math.floor(i / S), c = i % S; return c >= 2 && c <= 3 && r >= 2 && r <= 9; };
  const isBlob = i => { const r = Math.floor(i / S), c = i % S; return r >= 6 && r <= 8 && c >= 7 && c <= 9; };
  const BAR = [], BLOB = []; for (let i = 0; i < N; i++) { if (isBar(i)) BAR.push(i); if (isBlob(i)) BLOB.push(i); }
  let method = 0, base = 0, bg;
  function bgInit() { const r = mulberry32(91); bg = Float64Array.from({ length: N }, () => 0.08 * r()); }
  function image(C) { const x = Float64Array.from(bg); BAR.forEach(i => { x[i] = C; }); BLOB.forEach(i => { x[i] = 0.9; }); return x; }
  function blur(x) { const y = new Float64Array(N); for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) { let s = 0; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = Math.min(S - 1, Math.max(0, r + dr)), cc = Math.min(S - 1, Math.max(0, c + dc)); s += x[rr * S + cc]; } y[r * S + c] = s / 25; } return y; }
  const mean = (x, idx) => idx.reduce((s, i) => s + x[i], 0) / idx.length;
  const parts = x => { const ub = mean(x, BAR), uo = mean(x, BLOB); return [3 * sig(12 * (ub - 0.35)), 1.5 * uo]; };
  const f = x => { const p = parts(x); return p[0] + p[1]; };
  function grad(x) {
    const g = new Float64Array(N), s = sig(12 * (mean(x, BAR) - 0.35)), gb = 3 * s * (1 - s) * 12 / BAR.length, go = 1.5 / BLOB.length;
    BAR.forEach(i => { g[i] = gb; }); BLOB.forEach(i => { g[i] = go; }); return g;
  }
  function attribute(x, xb, m, steps) {
    if (m === 0) return grad(x);
    if (m === 1) { const g = grad(x); return g.map((v, i) => v * x[i]); }
    if (m === 2) { const r = mulberry32(5), gs = gaussFrom(r), acc = new Float64Array(N);
      for (let k = 0; k < 50; k++) { const xn = x.map(v => v + 0.15 * gs()), g = grad(xn); for (let i = 0; i < N; i++) acc[i] += g[i] / 50; } return acc; }
    const acc = new Float64Array(N);
    for (let s = 1; s <= steps; s++) { const a = s / steps, xp = x.map((v, i) => xb[i] + a * (v - xb[i])), g = grad(xp); for (let i = 0; i < N; i++) acc[i] += g[i] * (x[i] - xb[i]) / steps; }
    return acc;
  }
  function compute(C, m, b, steps) {
    const x = image(C), xb = b ? blur(x) : new Float64Array(N), A = attribute(x, xb, m, steps);
    const sum = A.reduce((s, v) => s + v, 0), sb = BAR.reduce((s, i) => s + A[i], 0), so = BLOB.reduce((s, i) => s + A[i], 0);
    const px = parts(x), pb = parts(xb), df = f(x) - f(xb), sl = sig(12 * (mean(x, BAR) - 0.35));
    return { x, xb, A, sum, sb, so, fx: f(x), fb: f(xb), df, trueBar: (px[0] - pb[0]) / df, trueBlob: (px[1] - pb[1]) / df, slope: 4 * sl * (1 - sl) };
  }
  function render() {
    const steps = +$("#igS").value, C = +$("#igC").value;
    $("#igSOut").textContent = steps; $("#igCOut").textContent = C.toFixed(2);
    const R = compute(C, method, base, steps);
    const svg = $("#svgIg"); svg.innerHTML = "";
    const T = tones(), mu = css("--muted"), ink = css("--ink"), line = css("--line"), cBar = css("--accent"), cBlob = css("--hot");
    const P = 16, X0 = 14, X1 = 236, Y0 = 32;
    pix(svg, X0, Y0, S * P, S * P, imgFrom(S, S, (c, r) => T.gray(R.x[r * S + c])));
    const mx = maxAbs(R.A);
    pix(svg, X1, Y0, S * P, S * P, imgFrom(S, S, (c, r) => T.heat(R.A[r * S + c] / mx)));
    [X0, X1].forEach(ox => { svgEl("rect", { x: ox, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: ox + 2 * P, y: Y0 + 2 * P, width: 2 * P, height: 8 * P, fill: "none", stroke: cBar, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
      svgEl("rect", { x: ox + 7 * P, y: Y0 + 6 * P, width: 3 * P, height: 3 * P, fill: "none", stroke: cBlob, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg); });
    const NAMES = ["gradient", "gradient × input", "SmoothGrad", "integrated gradients"];
    txt(svg, { x: X0, y: 22, "font-size": 11, fill: mu }, "input (bar, blob)");
    txt(svg, { x: X1, y: 22, "font-size": 11, fill: mu }, NAMES[method]);
    const BX = 470, BW = 160, by = [70, 160];
    txt(svg, { x: BX, y: 22, "font-size": 11, fill: mu }, "share of total attribution");
    txt(svg, { x: BX, y: 36, "font-size": 11, fill: mu }, "vs share of f(x) − f(baseline)");
    const tot = Math.abs(R.sb) + Math.abs(R.so) || 1;
    [["bar", R.sb / tot, R.trueBar, cBar], ["blob", R.so / tot, R.trueBlob, cBlob]].forEach(([lab, a, t, col], k) => {
      const y = by[k];
      txt(svg, { x: BX, y: y - 6, "font-size": 12, fill: col, "font-weight": 700 }, lab);
      svgEl("rect", { x: BX, y, width: BW, height: 16, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y, width: BW * clamp01(a), height: 16, fill: col, opacity: 0.85 }, svg);
      txt(svg, { x: BX + BW + 4, y: y + 12, "font-size": 11, fill: ink }, Math.round(100 * a) + "%");
      svgEl("rect", { x: BX, y: y + 22, width: BW, height: 10, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y: y + 22, width: BW * clamp01(t), height: 10, fill: mu, opacity: 0.6 }, svg);
      txt(svg, { x: BX + BW + 4, y: y + 31, "font-size": 10, fill: mu }, Math.round(100 * t) + "%");
    });
    txt(svg, { x: BX, y: 236, "font-size": 10, fill: mu }, "thick: method · thin gray: actual");
    const ig = method === 3;
    $("#igRes").innerHTML = resCells([
      ["f(x)", R.fx.toFixed(3), `bar unit slope ${(100 * R.slope).toFixed(R.slope < 0.1 ? 2 : 0)}% of its peak`],
      ["f(baseline)", R.fb.toFixed(3), base ? "blurred image" : "black image"],
      ["Sum of attributions", ig ? R.sum.toFixed(3) : "—", ig ? `completeness error ${Math.abs(R.sum - R.df).toFixed(4)}` : "completeness applies to IG only"],
      ["Share on bar", Math.round(100 * R.sb / tot) + "%", `actual share of the change: ${Math.round(100 * R.trueBar)}%`]
    ]);
    return R;
  }
  function init() {
    bgInit();
    segInit("igM", method, v => { method = v; render(); });
    segInit("igB", base, v => { base = v; render(); });
    ["#igS", "#igC"].forEach(s => $(s).addEventListener("input", render)); render();
  }
  return { init, render, compute, bgInit };
})();

/* ================= kept widget 2: Grad-CAM, occlusion and RISE on a small CNN ================= */
const Gc = (function () {
  const S = 32, F = S - 2, Pn = F / 2;
  const K = [
    { k: [1, -1, 1, -1, 1, -1, 1, -1, 1], b: -3.5 },                                            /* checker */
    { k: [-1, -1, -1, 2, 2, 2, -1, -1, -1], b: -3 },                                           /* horizontal stripe */
    { k: [1, 1, 1, 1, 1, 1, 1, 1, 1].map(v => v / 9), b: -0.42 }                                  /* brightness */
  ];
  const WT = [[1.0, -0.4, 0.3], [-0.4, 1.0, 0.3]];
  let cls = 0, meth = 0, rnd = 0, img, WR;
  const inA = (r, c) => r >= 3 && r <= 12 && c >= 3 && c <= 12, inB = (r, c) => r >= 18 && r <= 28 && c >= 17 && c <= 27;
  function build() {
    const r = mulberry32(17); img = new Float64Array(S * S);
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      let v = 0.3 + 0.15 * r();
      if (inA(i, j)) v = (i + j) % 2 ? 0.05 : 0.95;
      if (inB(i, j)) v = i % 3 === 0 ? 0.95 : 0.1;
      img[i * S + j] = v;
    }
    const g = gaussFrom(mulberry32(43)); WR = [[g(), g(), g()], [g(), g(), g()]];
  }
  function features(x) {
    return K.map(({ k, b }) => {
      const conv = new Float64Array(F * F);
      for (let i = 0; i < F; i++) for (let j = 0; j < F; j++) { let s = b; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) s += k[a * 3 + c] * x[(i + a) * S + j + c]; conv[i * F + j] = Math.max(0, s); }
      const A = new Float64Array(Pn * Pn);
      for (let u = 0; u < Pn; u++) for (let v = 0; v < Pn; v++) A[u * Pn + v] = (conv[2 * u * F + 2 * v] + conv[2 * u * F + 2 * v + 1] + conv[(2 * u + 1) * F + 2 * v] + conv[(2 * u + 1) * F + 2 * v + 1]) / 4;
      return A;
    });
  }
  const W = () => rnd ? WR : WT;
  function scores(x) { const A = features(x), g = A.map(a => a.reduce((s, v) => s + v, 0) / a.length); return W().map(w => w[0] * g[0] + w[1] * g[1] + w[2] * g[2]); }
  function gradcam(x, c) {
    const A = features(x), Z = Pn * Pn, w = W()[c], L = new Float64Array(Z);
    for (let p = 0; p < Z; p++) { let s = 0; for (let k = 0; k < 3; k++) s += (w[k] / Z) * A[k][p]; L[p] = Math.max(0, s); }
    /* upsample to image pixels: cell (u, v) covers image rows 2u+1..2u+2, cols 2v+1..2v+2 */
    const M = new Float64Array(S * S);
    for (let u = 0; u < Pn; u++) for (let v = 0; v < Pn; v++) for (let a = 1; a <= 2; a++) for (let b = 1; b <= 2; b++) M[(2 * u + a) * S + 2 * v + b] = L[u * Pn + v];
    return { M, passes: "1 forward + 1 backward", n: 2 };
  }
  function occlusion(x, c, p) {
    const st = p / 2, base = scores(x)[c], M = new Float64Array(S * S), cnt = new Float64Array(S * S); let n = 0;
    for (let r0 = 0; r0 + p <= S; r0 += st) for (let c0 = 0; c0 + p <= S; c0 += st) {
      const xo = Float64Array.from(x); for (let i = r0; i < r0 + p; i++) for (let j = c0; j < c0 + p; j++) xo[i * S + j] = 0.5;
      const d = base - scores(xo)[c]; n++;
      for (let i = r0; i < r0 + p; i++) for (let j = c0; j < c0 + p; j++) { M[i * S + j] += d; cnt[i * S + j]++; }
    }
    for (let i = 0; i < S * S; i++) M[i] = cnt[i] ? M[i] / cnt[i] : 0;
    return { M, passes: (n + 1) + " forward", n: n + 1 };
  }
  /* RISE: random 4×4 binary grids (p = 0.5), bilinearly upsampled with a random shift, multiplied into the image;
     the map is the score-weighted average of the masks, minus its mean so that positive means "above average" */
  function rise(x, c, n) {
    const r = mulberry32(29), G = 4, cell = S / G, sal = new Float64Array(S * S), m = new Float64Array(S * S), g = new Float64Array((G + 1) * (G + 1));
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < g.length; i++) g[i] = r() < 0.5 ? 1 : 0;
      const dx = r() * cell, dy = r() * cell;
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        const u = (i + dy) / cell, v = (j + dx) / cell, u0 = Math.min(G - 1, Math.floor(u)), v0 = Math.min(G - 1, Math.floor(v)), fu = u - u0, fv = v - v0;
        m[i * S + j] = (1 - fu) * (1 - fv) * g[u0 * (G + 1) + v0] + (1 - fu) * fv * g[u0 * (G + 1) + v0 + 1] + fu * (1 - fv) * g[(u0 + 1) * (G + 1) + v0] + fu * fv * g[(u0 + 1) * (G + 1) + v0 + 1];
      }
      const s = scores(x.map((v, i) => v * m[i]))[c];
      for (let i = 0; i < S * S; i++) sal[i] += s * m[i] / (0.5 * n);
    }
    const mean = sal.reduce((a, v) => a + v, 0) / sal.length;
    return { M: sal.map(v => v - mean), passes: n + " forward", n };
  }
  function compute(c, m, p, rz, nm) {
    rnd = rz; const R = m === 1 ? occlusion(img, c, p) : m === 2 ? rise(img, c, nm) : gradcam(img, c);
    let pos = 0, inT = 0, inO = 0;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const v = Math.max(0, R.M[i * S + j]); pos += v; if (inA(i, j)) { if (c === 0) inT += v; else inO += v; } if (inB(i, j)) { if (c === 1) inT += v; else inO += v; } }
    return { M: R.M, passes: R.passes, sc: scores(img), target: pos ? inT / pos : 0, other: pos ? inO / pos : 0 };
  }
  function render() {
    const p = +$("#gcP").value, nm = +$("#gcN").value; $("#gcPOut").textContent = p; $("#gcNOut").textContent = nm;
    const R = compute(cls, meth, p, rnd, nm);
    const svg = $("#svgGc"); svg.innerHTML = "";
    const T = tones(), mu = css("--muted"), line = css("--line"), cols = [css("--accent"), css("--hot")];
    const P = 7, X0 = 14, X1 = 270, Y0 = 30;
    pix(svg, X0, Y0, S * P, S * P, imgFrom(S, S, (c, r) => T.gray(img[r * S + c])));
    const mx = maxAbs(R.M);
    pix(svg, X1, Y0, S * P, S * P, imgFrom(S, S, (c, r) => T.over(img[r * S + c], R.M[r * S + c] / mx)));
    [X0, X1].forEach(ox => svgEl("rect", { x: ox, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg));
    const MN = ["Grad-CAM", "occlusion: score drop", "RISE"];
    txt(svg, { x: X0, y: 20, "font-size": 11, fill: mu }, "input");
    txt(svg, { x: X1, y: 20, "font-size": 11, fill: mu }, MN[meth] + " for “" + (cls ? "Striped" : "Checkered") + "”");
    const BX = 505; const W0 = W();
    txt(svg, { x: BX, y: 44, "font-size": 11, fill: mu }, "class scores");
    R.sc.forEach((s, k) => { const y = 60 + 34 * k;
      txt(svg, { x: BX, y: y + 12, "font-size": 11, fill: k === cls ? cols[k] : mu, "font-weight": k === cls ? 700 : 400 }, k ? "Striped" : "Checkered");
      txt(svg, { x: BX + 150, y: y + 12, "font-size": 11, fill: mu, "text-anchor": "end" }, s.toFixed(3)); });
    txt(svg, { x: BX, y: 150, "font-size": 11, fill: mu }, "classifier weights");
    W0.forEach((w, k) => txt(svg, { x: BX, y: 168 + 16 * k, "font-size": 10, fill: mu }, (k ? "S: " : "C: ") + w.map(v => v.toFixed(2)).join(", ")));
    txt(svg, { x: BX, y: 214, "font-size": 10, fill: mu }, "checker/stripe/bright");
    const how = meth === 1 ? `patch ${p} px, stride ${p / 2}` : meth === 2 ? `${nm} masks of a 4 × 4 grid, p = 0.5` : "feature maps 15 × 15, upsampled";
    $("#gcRes").innerHTML = resCells([
      ["Positive mass on the class's patch", pct(R.target), "share of the map's positive values"],
      ["On the other patch", pct(R.other), "the rest falls on background"],
      ["Cost", R.passes, how],
      ["Weights", rnd ? "randomized" : "trained", rnd ? "a faithful map should change" : "hand-set to detect each pattern"]
    ]);
    return R;
  }
  function init() {
    build();
    segInit("gcC", cls, v => { cls = v; render(); });
    segInit("gcM", meth, v => { meth = v; render(); });
    segInit("gcR", rnd, v => { rnd = v; render(); });
    ["#gcP", "#gcN"].forEach(s => $(s).addEventListener("input", render)); render();
  }
  return { init, render, compute, build };
})();

/* ================= the "signs" network used by the three new widgets =================
   A small CNN trained offline (Node, seed 1, Adam, 2,000 steps of 32 images; 99.8% test accuracy) to tell a plus sign,
   a diagonal cross and "no sign" apart on 16×16 images with noise and short distractor lines.
   conv 3×3 (1→6) + ReLU → conv 3×3 (6→6) + ReLU → global average pooling → linear (6→3). Weights rounded to 3 decimals. */
const Net = (function () {
  const S = 16, N = S * S, S1 = 14, S2 = 12, C1 = 6, C2 = 6, K = 3, CLS = ["plus", "cross", "no sign"];
  const NW = { k1: [0.909,-0.267,1.072,-0.57,0.711,-0.361,0.489,-0.697,1.155,0.482,-0.688,0.458,-0.888,1.013,-0.04,1.135,0.075,0.674,0.412,-0.723,0.6,1.039,-0.86,0.99,0.45,-0.654,0.587,1.103,-0.71,0.348,-0.161,0.938,-0.71,0.792,0.135,0.527,-0.143,-1.07,-0.596,1.633,0.732,1.338,-0.127,-0.756,0.058,-0.027,1.264,-0.197,1.171,-0.285,1.473,-0.277,0.431,-0.296],
  b1: [-0.73,0.549,-0.721,-0.704,-0.547,-0.566],
  k2: [0.748,1.109,0.827,1.089,1.18,0.759,1.099,1.206,1.109,0.089,-0.269,0.018,-0.409,-0.018,-0.355,-0.128,-0.438,-0.387,1.049,1.512,1.12,1.099,1.612,1.198,1.047,1.596,1.013,0.8,1.446,1.328,0.941,1.189,1.599,1.035,1.765,1.178,1.438,1.914,1.541,1.35,1.76,1.599,1.604,1.813,1.559,-0.21,0.414,0.146,0.028,0.286,0.332,-0.067,0.629,0.088,-0.014,-0.111,0.131,0.337,0.296,-0.104,-0.092,-0.271,0.006,-0.018,0.067,-0.234,-0.054,-0.156,0.107,0.063,-0.309,0.071,-0.032,0.038,-0.034,0.018,-0.017,-0.029,-0.042,-0.077,-0.087,0.083,-0.03,0.111,0.099,-0.122,-0.058,-0.018,0.079,0.025,0.026,-0.069,0.002,0.064,0.02,-0.056,0.042,-0.03,-0.031,0.007,-0.128,0.052,-0.309,-0.138,-0.021,-0.178,0.04,0.311,-0.274,-0.241,-0.187,0.254,-0.226,-0.091,-0.336,-0.107,-0.296,0.254,0.935,0.195,0.335,0.329,0.622,0.542,0.608,0.065,-0.622,-1.188,-0.716,-0.862,-1.155,-0.811,-0.565,-0.966,-0.524,0.113,-0.096,-0.375,-0.119,-0.331,-0.241,0.009,-0.081,-0.532,-0.746,-1.137,-0.909,-1.036,-1.182,-1.279,-0.827,-1.059,-0.867,0.408,0.445,0.251,0.033,0.164,0.442,0.612,0.157,0.457,0.895,0.874,1.265,1.085,1.503,1.232,1.046,0.955,1.314,-0.445,-0.217,-0.191,0.004,-0.115,0.007,-0.232,0.202,-0.461,-0.417,-0.356,-0.063,-0.26,-0.391,-0.442,-0.097,-0.325,-0.165,0.88,1.056,0.933,1.104,0.867,0.886,1.328,1.2,1.186,-0.456,-0.611,-0.35,-0.379,-0.633,-0.533,-0.322,-0.555,-0.362,-0.166,0.025,-0.026,-0.081,-0.076,0.279,0.315,0.439,-0.026,-0.584,1.321,-0.755,1.307,-0.68,1.724,-0.805,1.529,-0.932,-0.713,0.752,-0.651,0.465,-0.602,0.24,-1.002,0.805,-1.144,-0.218,-0.496,-0.074,-0.08,-0.486,0.032,-0.183,-0.365,0.014,-0.755,1.452,-0.868,1.514,-0.743,1.601,-0.352,1.462,-0.594,-0.093,-1.27,-0.273,-0.802,0.399,-0.907,-0.087,-1.199,0.246,0.636,-0.686,0.626,-0.583,0.838,-0.409,0.765,-0.268,0.966,0.336,0.121,-0.167,0.369,0.419,0.251,0.236,0.156,-0.034,0.091,-0.255,0.263,-0.017,0.095,0.121,0.001,0.078,0.161,0.999,1.274,1.251,1.027,1.54,1.041,0.768,1.455,1.341,0.124,0.255,0.466,0.124,0.54,0.557,0.016,0.427,0.543,1.325,1.604,1.775,1.368,1.452,1.51,1.605,1.657,1.623,0.224,0.23,0.02,-0.063,0.253,0.059,0.249,0.049,0.402],
  b2: [-0.7,-0.043,0.724,-0.496,-0.31,-0.27],
  w3: [1.907,0.466,-0.942,-1.15,-3.701,2.001,0.21,-0.686,-0.705,2.809,3.256,-0.698,-3.54,0.408,1.737,-2.456,-1.221,-1.428],
  b3: [0.116,-0.872,0.79] };
  const TRAINED = { k1: Float64Array.from(NW.k1), b1: Float64Array.from(NW.b1), k2: Float64Array.from(NW.k2), b2: Float64Array.from(NW.b2), w3: Float64Array.from(NW.w3), b3: Float64Array.from(NW.b3) };
  function forward(P, x) {
    const z1 = new Float64Array(C1 * S1 * S1), a1 = new Float64Array(C1 * S1 * S1);
    for (let k = 0; k < C1; k++) for (let i = 0; i < S1; i++) for (let j = 0; j < S1; j++) {
      let s = P.b1[k]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += P.k1[k * 9 + a * 3 + b] * x[(i + a) * S + j + b];
      const q = k * S1 * S1 + i * S1 + j; z1[q] = s; a1[q] = s > 0 ? s : 0; }
    const z2 = new Float64Array(C2 * S2 * S2), a2 = new Float64Array(C2 * S2 * S2);
    for (let o = 0; o < C2; o++) for (let i = 0; i < S2; i++) for (let j = 0; j < S2; j++) {
      let s = P.b2[o];
      for (let k = 0; k < C1; k++) { const kb = (o * C1 + k) * 9, ab = k * S1 * S1; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += P.k2[kb + a * 3 + b] * a1[ab + (i + a) * S1 + j + b]; }
      const q = o * S2 * S2 + i * S2 + j; z2[q] = s; a2[q] = s > 0 ? s : 0; }
    const h = new Float64Array(C2); for (let o = 0; o < C2; o++) { let s = 0; for (let q = 0; q < S2 * S2; q++) s += a2[o * S2 * S2 + q]; h[o] = s / (S2 * S2); }
    const y = []; for (let c = 0; c < K; c++) { let s = P.b3[c]; for (let o = 0; o < C2; o++) s += P.w3[c * C2 + o] * h[o]; y.push(s); }
    return { x, z1, a1, z2, a2, h, y };
  }
  /* gradient of logit c with respect to the input; guided = guided backpropagation (also drop negative gradients at every ReLU) */
  function backward(P, Fw, c, guided) {
    const dz2 = new Float64Array(C2 * S2 * S2);
    for (let o = 0; o < C2; o++) { const g = P.w3[c * C2 + o] / (S2 * S2); for (let q = 0; q < S2 * S2; q++) { const i = o * S2 * S2 + q; dz2[i] = Fw.z2[i] > 0 && (!guided || g > 0) ? g : 0; } }
    const d1 = new Float64Array(C1 * S1 * S1);
    for (let o = 0; o < C2; o++) for (let i = 0; i < S2; i++) for (let j = 0; j < S2; j++) {
      const g = dz2[o * S2 * S2 + i * S2 + j]; if (!g) continue;
      for (let k = 0; k < C1; k++) { const kb = (o * C1 + k) * 9, ab = k * S1 * S1; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) d1[ab + (i + a) * S1 + j + b] += P.k2[kb + a * 3 + b] * g; } }
    for (let i = 0; i < d1.length; i++) if (!(Fw.z1[i] > 0) || (guided && d1[i] < 0)) d1[i] = 0;
    const dx = new Float64Array(N);
    for (let k = 0; k < C1; k++) for (let i = 0; i < S1; i++) for (let j = 0; j < S1; j++) {
      const g = d1[k * S1 * S1 + i * S1 + j]; if (!g) continue;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) dx[(i + a) * S + j + b] += P.k1[k * 9 + a * 3 + b] * g; }
    if (guided) for (let i = 0; i < N; i++) if (dx[i] < 0) dx[i] = 0;
    return dx;
  }
  const softmax = y => { const m = Math.max(...y), e = y.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };
  const prob = (P, x, c) => softmax(forward(P, x).y)[c];
  const logit = (P, x, c) => forward(P, x).y[c];
  const grad = (P, x, c) => backward(P, forward(P, x), c, false);
  const gbp = (P, x, c) => backward(P, forward(P, x), c, true);
  /* integrated gradients with a midpoint Riemann sum */
  function ig(P, x, xb, c, steps) { const acc = new Float64Array(N);
    for (let s = 1; s <= steps; s++) { const a = (s - 0.5) / steps, xp = x.map((v, i) => xb[i] + a * (v - xb[i])), g = grad(P, xp, c); for (let i = 0; i < N; i++) acc[i] += g[i] * (x[i] - xb[i]) / steps; }
    return acc; }
  function smooth(P, x, c, n, sd, seed) { const g = gauss(rngU(seed)), acc = new Float64Array(N);
    for (let k = 0; k < n; k++) { const gr = grad(P, x.map(v => v + sd * g()), c); for (let i = 0; i < N; i++) acc[i] += gr[i] / n; } return acc; }
  /* Grad-CAM on the 12×12 conv2 maps; for a GAP + linear head the weights are w[c][k] / 144 (= CAM); nearest upsampling, cell (i, j) centred on input pixel (i+2, j+2) */
  function gradcam(P, x, c) { const Fw = forward(P, x), L = new Float64Array(S2 * S2);
    for (let q = 0; q < S2 * S2; q++) { let s = 0; for (let o = 0; o < C2; o++) s += P.w3[c * C2 + o] / (S2 * S2) * Fw.a2[o * S2 * S2 + q]; L[q] = s > 0 ? s : 0; }
    const M = new Float64Array(N);
    for (let r = 0; r < S; r++) for (let q = 0; q < S; q++) { const u = Math.min(S2 - 1, Math.max(0, r - 2)), v = Math.min(S2 - 1, Math.max(0, q - 2)); M[r * S + q] = L[u * S2 + v]; }
    return M; }
  /* occlusion with a 3×3 gray patch at every position (196 forward passes), score = probability of class c */
  function occl(P, x, c) { const base = prob(P, x, c), M = new Float64Array(N), cnt = new Float64Array(N);
    for (let r0 = 0; r0 <= S - 3; r0++) for (let c0 = 0; c0 <= S - 3; c0++) { const xo = Float64Array.from(x); for (let i = r0; i < r0 + 3; i++) for (let j = c0; j < c0 + 3; j++) xo[i * S + j] = 0.5;
      const d = base - prob(P, xo, c); for (let i = r0; i < r0 + 3; i++) for (let j = c0; j < c0 + 3; j++) { M[i * S + j] += d; cnt[i * S + j]++; } }
    return M.map((v, i) => v / cnt[i]); }
  /* cascading randomization: stage 1 head, 2 + conv2, 3 + conv1; re-initialized as at the start of training (He normal, zero bias) */
  function randomized(stage, seed) {
    const Q = {}; for (const k in TRAINED) Q[k] = Float64Array.from(TRAINED[k]);
    const g = gauss(rngU(seed)), he = (a, fan) => { for (let i = 0; i < a.length; i++) a[i] = g() * Math.sqrt(2 / fan); };
    if (stage >= 1) { he(Q.w3, C2); Q.b3.fill(0); }
    if (stage >= 2) { he(Q.k2, C1 * 9); Q.b2.fill(0); }
    if (stage >= 3) { he(Q.k1, 9); Q.b1.fill(0); }
    return Q;
  }
  /* the image generator used in training; the widgets use fixed draws from it */
  function sample(r, g, cls) {
    const bg = 0.1 + 0.2 * r(), x = new Float64Array(N);
    for (let i = 0; i < N; i++) x[i] = bg + 0.08 * g();
    const put = (rr, cc, v) => { if (rr >= 0 && rr < S && cc >= 0 && cc < S) x[rr * S + cc] = v; };
    const v = 0.7 + 0.3 * r(), arm = 2 + Math.floor(2 * r());
    const cr = 3 + Math.floor(10 * r()), cc = 3 + Math.floor(10 * r());
    for (let k = -arm; k <= arm && cls < 2; k++) { if (cls === 0) { put(cr, cc + k, v); put(cr + k, cc, v); } else { put(cr + k, cc + k, v); put(cr + k, cc - k, v); } }
    if (r() < (cls === 2 ? 0.9 : 0.6)) { const t = Math.floor(4 * r()), dr = [0, 1, 1, 1][t], dc = [1, 0, 1, -1][t], r0 = 2 + Math.floor(12 * r()), c0 = 2 + Math.floor(12 * r());
      for (let k = -1; k <= 1; k++) { const rr = r0 + k * dr, c2 = c0 + k * dc; if (Math.abs(rr - cr) > arm + 1 || Math.abs(c2 - cc) > arm + 1) put(rr, c2, 0.7 + 0.3 * r()); } }
    for (let i = 0; i < N; i++) x[i] = clamp01(x[i]);
    return x;
  }
  let imgs = null;
  /* four fixed test images: plus, cross, plus, cross */
  function images() { if (!imgs) { const r = rngU(7), g = gauss(rngU(8)); imgs = [0, 1, 0, 1].map(c => ({ x: sample(r, g, c), c })); } return imgs; }
  function blur(x) { const y = new Float64Array(N); for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) { let s = 0, n = 0; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < S && cc >= 0 && cc < S) { s += x[rr * S + cc]; n++; } } y[r * S + c] = s / n; } return y; }
  function sobel(x) { const o = new Float64Array(N); for (let i = 1; i < S - 1; i++) for (let j = 1; j < S - 1; j++) { const p = (a, b) => x[(i + a) * S + j + b];
    const gx = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1), gy = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1); o[i * S + j] = Math.hypot(gx, gy); } return o; }
  return { S, N, CLS, TRAINED, forward, softmax, prob, logit, grad, gbp, ig, smooth, gradcam, occl, randomized, sample, images, blur, sobel };
})();

function rankOf(a) { const idx = Array.from(a, (v, i) => i).sort((p, q) => a[p] - a[q]), r = new Float64Array(a.length);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++; const m = (i + j) / 2; for (let k = i; k <= j; k++) r[idx[k]] = m; i = j + 1; } return r; }
function spearman(a, b) { const ra = rankOf(a), rb = rankOf(b), n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += ra[i]; mb += rb[i]; } ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { const p = ra[i] - ma, q = rb[i] - mb; sab += p * q; saa += p * p; sbb += q * q; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0; }

/* ================= new widget: the sanity check (cascading randomization) ================= */
const San = (function () {
  const METHODS = ["Gradient", "Gradient × input", "Integrated gradients", "SmoothGrad", "Guided backprop", "Grad-CAM", "Guided Grad-CAM"];
  const STAGES = ["trained", "head", "+ conv2", "+ conv1"];
  let im = 0, signed = 0, draw = 0; const cache = {};
  function attr(P, x, c, m) {
    switch (m) {
      case 0: return Net.grad(P, x, c);
      case 1: { const g = Net.grad(P, x, c); return g.map((v, i) => v * x[i]); }
      case 2: return Net.ig(P, x, new Float64Array(Net.N), c, 32);
      case 3: return Net.smooth(P, x, c, 30, 0.15, 5);
      case 4: return Net.gbp(P, x, c);
      case 5: return Net.gradcam(P, x, c);
      default: { const a = Net.gbp(P, x, c), b = Net.gradcam(P, x, c); return a.map((v, i) => v * b[i]); }
    } }
  /* maps[m][stage] and rank correlations with the trained map, |map| and signed */
  function compute(imIdx, d) {
    const key = imIdx + ":" + d; if (cache[key]) return cache[key];
    const { x, c } = Net.images()[imIdx], nets = [Net.TRAINED, 1, 2, 3].map((s, k) => k ? Net.randomized(s, 100 + d) : s);
    const maps = METHODS.map((_, m) => nets.map(P => attr(P, x, c, m)));
    const abs = a => Array.from(a, Math.abs), edge = Net.sobel(x);
    const rAbs = maps.map(row => row.map(a => spearman(abs(row[0]), abs(a)))), rSig = maps.map(row => row.map(a => spearman(row[0], a)));
    const rEdge = maps.map(row => spearman(abs(row[0]), edge));
    return (cache[key] = { x, c, p: Net.softmax(Net.forward(Net.TRAINED, x).y), maps, rAbs, rSig, rEdge, edge });
  }
  function render() {
    const R = compute(im, draw), svg = $("#v91sSvg"); svg.innerHTML = "";
    const T = tones(), mu = css("--muted"), ink = css("--ink"), line = css("--line");
    const LX = 0, X0 = 112, DX = 62, TH = 46, Y0 = 92, DY = 62;
    pix(svg, X0, 14, TH, TH, imgFrom(16, 16, (q, r) => T.gray(R.x[r * 16 + q])));
    const em = maxAbs(R.edge);
    pix(svg, X0 + DX, 14, TH, TH, imgFrom(16, 16, (q, r) => T.heat(R.edge[r * 16 + q] / em)));
    txt(svg, { x: LX, y: 34, "font-size": 11, fill: ink, "font-weight": 600 }, "input: " + Net.CLS[R.c]);
    txt(svg, { x: LX, y: 48, "font-size": 10, fill: mu }, "p = " + R.p[R.c].toFixed(3));
    txt(svg, { x: X0 + 2 * DX, y: 30, "font-size": 10, fill: mu }, "← edge detector");
    txt(svg, { x: X0 + 2 * DX, y: 43, "font-size": 10, fill: mu }, "(no model)");
    STAGES.forEach((s, k) => txt(svg, { x: X0 + k * DX + TH / 2, y: Y0 - 8, "font-size": 10, fill: mu, "text-anchor": "middle" }, k ? s : "trained"));
    txt(svg, { x: X0 + DX + TH / 2 + 62, y: Y0 - 22, "font-size": 10, fill: mu, "text-anchor": "middle" }, "randomized from the top →");
    METHODS.forEach((nm, m) => {
      const y = Y0 + m * DY;
      const words = nm.split(" "); const l1 = words.length > 2 ? words.slice(0, 2).join(" ") : nm, l2 = words.length > 2 ? words.slice(2).join(" ") : "";
      txt(svg, { x: LX, y: y + 20, "font-size": 11, fill: ink }, l1);
      if (l2) txt(svg, { x: LX, y: y + 33, "font-size": 11, fill: ink }, l2);
      txt(svg, { x: LX, y: y + (l2 ? 46 : 33), "font-size": 9.5, fill: mu }, "edges r = " + R.rEdge[m].toFixed(2));
      R.maps[m].forEach((a, k) => {
        const x0 = X0 + k * DX, mx = maxAbs(a);
        pix(svg, x0, y, TH, TH, imgFrom(16, 16, (q, r) => T.heat((signed ? a[r * 16 + q] : Math.abs(a[r * 16 + q])) / mx)));
        svgEl("rect", { x: x0, y, width: TH, height: TH, fill: "none", stroke: line }, svg);
        if (k) { const v = (signed ? R.rSig : R.rAbs)[m][k]; txt(svg, { x: x0 + TH / 2, y: y + TH + 11, "font-size": 10, fill: Math.abs(v) >= 0.5 ? ink : mu, "font-weight": Math.abs(v) >= 0.5 ? 700 : 400, "text-anchor": "middle" }, "r " + v.toFixed(2)); }
      });
    });
    const full = R.rAbs.map((row, m) => [METHODS[m], (signed ? R.rSig : R.rAbs)[m][3]]).sort((a, b) => b[1] - a[1]);
    $("#v91sRes").innerHTML = resCells([
      ["Most similar after full randomization", full[0][0], "rank correlation " + full[0][1].toFixed(2)],
      ["Least similar", full[full.length - 1][0], "rank correlation " + full[full.length - 1][1].toFixed(2)],
      ["Random draw", "#" + (draw + 1), "new weights for every randomized layer"],
      ["Compared", signed ? "signed maps" : "absolute values", "Spearman rank correlation with the trained map"]
    ]);
    return R;
  }
  function init() {
    segInit("v91sImg", im, v => { im = v; render(); });
    segInit("v91sSig", signed, v => { signed = v; render(); });
    $("#v91sNew").addEventListener("click", () => { draw = (draw + 1) % 5; render(); });
    render();
  }
  return { init, render, compute, METHODS };
})();

/* ================= new widget: deletion and insertion curves ================= */
const Del = (function () {
  const NAMES = ["Random", "Gradient", "Integrated gradients", "Guided backprop", "Grad-CAM", "Occlusion"];
  const VARS = ["--muted", "--accent", "--good", "--w3", "--bad", "--hot"];
  let im = 0, fill = 0, mode = 0; const cache = {};
  function order(a, seed) { const r = rngU(seed), jit = Array.from(a, () => r() * 1e-9); return Array.from(a, (v, i) => i).sort((p, q) => (a[q] + jit[q]) - (a[p] + jit[p])); }
  /* mode 0 deletion: start from x, replace pixels with the fill image; mode 1 insertion: start from the fill image, restore pixels of x */
  function curve(x, c, ord, md, F) { const P = Net.TRAINED, cur = Float64Array.from(md ? F : x), out = [Net.prob(P, cur, c)];
    for (let t = 0; t < ord.length; t++) { const i = ord[t]; cur[i] = md ? x[i] : F[i]; out.push(Net.prob(P, cur, c)); } return out; }
  const auc = y => { let s = 0; for (let i = 1; i < y.length; i++) s += (y[i] + y[i - 1]) / 2; return s / (y.length - 1); };
  const fillImg = (x, f) => f === 0 ? Net.blur(x) : f === 1 ? new Float64Array(Net.N) : new Float64Array(Net.N).fill(0.5);
  function maps(imIdx) { const key = "m" + imIdx; if (cache[key]) return cache[key];
    const { x, c } = Net.images()[imIdx], P = Net.TRAINED;
    return (cache[key] = [null, Net.grad(P, x, c), Net.ig(P, x, new Float64Array(Net.N), c, 32), Net.gbp(P, x, c), Net.gradcam(P, x, c), Net.occl(P, x, c)]); }
  function compute(imIdx, f) {
    const key = imIdx + ":" + f; if (cache[key]) return cache[key];
    const { x, c } = Net.images()[imIdx], F = fillImg(x, f), M = maps(imIdx), R = [];
    NAMES.forEach((nm, k) => {
      let del, ins;
      if (k === 0) { const n = 3, L = Net.N + 1; del = new Float64Array(L); ins = new Float64Array(L);
        for (let s = 0; s < n; s++) { const o = order(new Float64Array(Net.N), 500 + s), d = curve(x, c, o, 0, F), q = curve(x, c, o, 1, F); for (let i = 0; i < L; i++) { del[i] += d[i] / n; ins[i] += q[i] / n; } }
        del = Array.from(del); ins = Array.from(ins); }
      else { const o = order(M[k], 3); del = curve(x, c, o, 0, F); ins = curve(x, c, o, 1, F); }
      const cross = (y, up) => { const j = y.findIndex(q => up ? q > 0.5 : q < 0.5); return j < 0 ? null : j; };
      R.push({ nm, del, ins, aDel: auc(del), aIns: auc(ins), xDel: cross(del, false), xIns: cross(ins, true) });
    });
    return (cache[key] = { R, pFill: Net.prob(Net.TRAINED, F, c), p0: Net.prob(Net.TRAINED, x, c), c });
  }
  function render() {
    const zoom = $("#v91dZoom").checked, D = compute(im, fill), svg = $("#v91dSvg"); svg.innerHTML = "";
    const mu = css("--muted"), ink = css("--ink"), line = css("--line");
    const X0 = 40, X1 = 350, Y0 = 16, Y1 = 196, nMax = zoom ? 64 : 256;
    const sx = i => X0 + (X1 - X0) * i / nMax, sy = p => Y1 - (Y1 - Y0) * p;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [0, 0.5, 1].forEach(p => { svgEl("line", { x1: X0, x2: X1, y1: sy(p), y2: sy(p), stroke: line, "stroke-dasharray": p === 0.5 ? "3 3" : "" }, svg); txt(svg, { x: X0 - 6, y: sy(p) + 4, "font-size": 10, fill: mu, "text-anchor": "end" }, p.toFixed(1)); });
    const ticks = zoom ? [0, 16, 32, 48, 64] : [0, 64, 128, 192, 256];
    ticks.forEach(t => txt(svg, { x: sx(t), y: Y1 + 14, "font-size": 10, fill: mu, "text-anchor": "middle" }, String(t)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 30, "font-size": 10, fill: mu, "text-anchor": "middle" }, "pixels " + (mode ? "inserted" : "deleted") + " (of 256), in the method's order");
    txt(svg, { x: X0 + 4, y: Y0 + 12, "font-size": 10, fill: mu }, "p(" + Net.CLS[D.c] + ")");
    D.R.forEach((r, k) => { const y = mode ? r.ins : r.del; let d = "";
      for (let i = 0; i <= nMax; i++) d += (i ? "L" : "M") + sx(i).toFixed(1) + " " + sy(y[i]).toFixed(1) + " ";
      svgEl("path", { d, fill: "none", stroke: css(VARS[k]), "stroke-width": k ? 2 : 1.5, "stroke-dasharray": k ? "" : "4 3" }, svg); });
    const rows = D.R.map((r, k) => `<tr><td><span class="v91-key" style="background:var(${VARS[k]})"></span>${r.nm}</td><td class="num">${r.aDel.toFixed(3)}</td><td class="num">${r.aIns.toFixed(3)}</td><td class="num">${r.xDel === null ? "never" : r.xDel}</td><td class="num">${r.xIns === null ? "never" : r.xIns}</td></tr>`).join("");
    $("#v91dTab").innerHTML = `<table class="v91-tab"><thead><tr><th>Method</th><th class="num">Deletion AUC ↓</th><th class="num">Insertion AUC ↑</th><th class="num">Pixels until p &lt; 0.5</th><th class="num">Pixels until p &gt; 0.5</th></tr></thead><tbody>${rows}</tbody></table>`;
    const FN = ["blurred image", "black (0)", "gray (0.5)"];
    $("#v91dInfo").textContent = `p(${Net.CLS[D.c]}) on the image ${D.p0.toFixed(3)} · on the fill image alone (${FN[fill]}) ${D.pFill.toFixed(3)}`;
    return D;
  }
  function init() {
    segInit("v91dImg", im, v => { im = v; render(); });
    segInit("v91dFill", fill, v => { fill = v; render(); });
    segInit("v91dMode", mode, v => { mode = v; render(); });
    $("#v91dZoom").addEventListener("change", render);
    render();
  }
  return { init, render, compute, NAMES };
})();

/* ================= new widget: the baseline of integrated gradients ================= */
const Base = (function () {
  const NAMES = ["black image", "blurred image", "uniform noise", "mean training image", "10 training images (expected gradients)"];
  let im = 0, bl = 0; const cache = {}; let meanImg = null;
  function mean() { if (meanImg) return meanImg; const r = rngU(31), g = gauss(rngU(32)), m = new Float64Array(Net.N);
    for (let i = 0; i < 300; i++) { const x = Net.sample(r, g, i % 3); for (let j = 0; j < Net.N; j++) m[j] += x[j] / 300; } return (meanImg = m); }
  function regions(x) { const S = Net.S, sign = Array.from(x, v => v > 0.6);
    const sur = Array.from(x, (v, i) => { if (sign[i]) return false; const rr = Math.floor(i / S), cc = i % S;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const r2 = rr + a, c2 = cc + b; if (r2 >= 0 && r2 < S && c2 >= 0 && c2 < S && sign[r2 * S + c2]) return true; } return false; });
    return { sign, sur }; }
  function compute(imIdx, b) {
    const key = imIdx + ":" + b; if (cache[key]) return cache[key];
    const { x, c } = Net.images()[imIdx], P = Net.TRAINED, N = Net.N;
    let A, xb, fb;
    if (b === 4) { const r = rngU(61), g = gauss(rngU(62)); A = new Float64Array(N); xb = new Float64Array(N); fb = 0;
      for (let s = 0; s < 10; s++) { const z = Net.sample(r, g, s % 3), a = Net.ig(P, x, z, c, 32); fb += Net.logit(P, z, c) / 10; for (let i = 0; i < N; i++) { A[i] += a[i] / 10; xb[i] += z[i] / 10; } } }
    else { xb = b === 0 ? new Float64Array(N) : b === 1 ? Net.blur(x) : b === 2 ? (() => { const u = rngU(5); return x.map(() => u()); })() : mean();
      A = Net.ig(P, x, xb, c, 64); fb = Net.logit(P, xb, c); }
    const fx = Net.logit(P, x, c), sum = A.reduce((s, v) => s + v, 0), { sign, sur } = regions(x);
    let tot = 0, aS = 0, aR = 0, sR = 0; for (let i = 0; i < N; i++) { const v = Math.abs(A[i]); tot += v; if (sign[i]) aS += v; else if (sur[i]) { aR += v; sR += A[i]; } }
    const black = b === 0 ? A : compute(imIdx, 0).A;
    return (cache[key] = { x, c, xb, A, fx, fb, sum, err: sum - (fx - fb), shSign: aS / tot, shSur: aR / tot, shBg: 1 - (aS + aR) / tot, surSigned: sR, rBlack: spearman(black, A), rBlackAbs: spearman(Array.from(black, Math.abs), Array.from(A, Math.abs)) });
  }
  function render() {
    const R = compute(im, bl), svg = $("#v91bSvg"); svg.innerHTML = "";
    const T = tones(), mu = css("--muted"), ink = css("--ink"), line = css("--line");
    const W = 104, Y0 = 24, XS = [4, 128, 252];
    pix(svg, XS[0], Y0, W, W, imgFrom(16, 16, (q, r) => T.gray(R.x[r * 16 + q])));
    pix(svg, XS[1], Y0, W, W, imgFrom(16, 16, (q, r) => T.gray(R.xb[r * 16 + q])));
    const mx = maxAbs(R.A);
    pix(svg, XS[2], Y0, W, W, imgFrom(16, 16, (q, r) => T.heat(R.A[r * 16 + q] / mx)));
    XS.forEach(x0 => svgEl("rect", { x: x0, y: Y0, width: W, height: W, fill: "none", stroke: line }, svg));
    txt(svg, { x: XS[0], y: 16, "font-size": 11, fill: mu }, "input (" + Net.CLS[R.c] + ")");
    txt(svg, { x: XS[1], y: 16, "font-size": 11, fill: mu }, bl === 4 ? "baseline (their mean)" : "baseline");
    txt(svg, { x: XS[2], y: 16, "font-size": 11, fill: mu }, "IG (red +, blue −)");
    const BX = 104, BW = 200, Y = 160;
    [["on the sign", R.shSign], ["dark ring around it", R.shSur], ["rest of background", R.shBg]].forEach(([lab, v], k) => { const y = Y + 22 * k;
      txt(svg, { x: BX - 6, y: y + 11, "font-size": 11, fill: ink, "text-anchor": "end" }, lab);
      svgEl("rect", { x: BX, y, width: BW, height: 14, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX, y, width: BW * clamp01(v), height: 14, fill: css("--accent"), opacity: 0.8 }, svg);
      txt(svg, { x: BX + BW + 6, y: y + 11, "font-size": 11, fill: ink }, pct(v)); });
    txt(svg, { x: BX, y: Y - 8, "font-size": 10, fill: mu }, "share of |attribution|");
    $("#v91bRes").innerHTML = resCells([
      ["f(x) − f(baseline)", R.fx.toFixed(2) + " − " + R.fb.toFixed(2), "logits of “" + Net.CLS[R.c] + "”" + (bl === 4 ? "; f(baseline) averaged" : "")],
      ["Sum of attributions", R.sum.toFixed(2), "completeness error " + Math.abs(R.err).toFixed(3)],
      ["Dark ring, signed total", (R.surSigned >= 0 ? "+" : "") + R.surSigned.toFixed(2), R.surSigned >= 0 ? "counted as evidence for the class" : "counted against the class"],
      ["Rank correlation with the black-baseline map", R.rBlack.toFixed(2), "of |attribution|: " + R.rBlackAbs.toFixed(2) + " (1 = same ranking of pixels)"]
    ]);
    return R;
  }
  function init() {
    segInit("v91bImg", im, v => { im = v; render(); });
    segInit("v91bB", bl, v => { bl = v; render(); });
    render();
  }
  return { init, render, compute, NAMES };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Faithful vs plausible", "Faithful: reflects what the model computes (its top pixels really move the output). Plausible: convincing to a person. Independent; test faithfulness with interventions."],
  ["Saliency and gradient × input", "|∂f_c/∂x|: local sensitivity, one backward pass, the Taylor weight. g·x: exact contributions for a linear model relative to zero. Both blind to saturated features."],
  ["SmoothGrad", "Average gradients over n noisy copies (σ ≈ 10–20% of the range, n ≈ 50) = gradient of a Gaussian-smoothed model. Cleaner maps; does not fix saturation."],
  ["Integrated gradients", "IG_i = (x_i − x′_i) ∫₀¹ ∂_i f(x′ + α(x − x′)) dα. Completeness: Σ IG = f(x) − f(x′). Sensitivity + implementation invariance. 20–300 steps; check completeness."],
  ["The IG baseline", "Defines the question \"relative to what?\". Black cannot credit dark pixels (IG ∝ x − x′). Options: blurred, noise, mean or training samples (expected gradients). Report it; check f(x′)."],
  ["Guided backprop", "ReLU rule: keep signals positive both forward and backward. Sharp maps that are partial image recovery (Nie et al. 2018); barely change with the class or with random weights."],
  ["CAM and Grad-CAM", "CAM: Σ_k w_ck A^k for a GAP-linear head. Grad-CAM: α_k = mean of ∂y_c/∂A^k, map = ReLU(Σ α_k A^k); equals CAM for GAP-linear. 7 × 7 on ResNet-50 at 224 px."],
  ["Occlusion and RISE", "Occlusion: gray patch, score drop; one forward pass per position (170 for a 32-px patch, stride 16). RISE: N random 7 × 7 masks, score-weighted average; 8,000 passes in the paper."],
  ["LIME and KernelSHAP", "Fit a weighted linear model to outputs on superpixel on/off patterns. LIME: heuristic kernel, 1,000 samples by default. KernelSHAP: Shapley kernel → Shapley values; 2M + 2048 samples."],
  ["Deletion, insertion, ROAR", "Delete top pixels (fast drop = small AUC) or insert into a blur (fast rise). The fill makes inputs OOD; ROAR retrains on removed pixels: gradients, IG, guided backprop ≈ random; SG-Squared and VarGrad much better."],
  ["Sanity checks", "Randomize weights top-down or train on shuffled labels; a faithful map must change. Gradient and Grad-CAM pass; guided backprop and guided Grad-CAM fail; g·x and IG keep |map| (input dominance), lose signs."],
  ["Beyond CNN pixel maps", "ViTs: raw attention ≠ explanation; rollout (½A + ½I, multiplied) is class-agnostic; Chefer et al. weight LRP relevance by gradients. Concepts: dissection (IoU > 0.04), TCAV (directional derivative, t-test vs random), CRAFT, sparse autoencoders."]
];

/* ================= questions ================= */
const QS = [
  { id: "sat", type: "single", diff: 1,
    stem: "<p>A unit's sigmoid is saturated because a feature is strongly present. What does the plain gradient saliency map show for that feature's pixels?</p>",
    options: [
      ["Very high attribution, since the feature drives the output", "The output depends on it, but the local slope is almost zero, and the gradient only measures the slope."],
      ["Almost zero attribution, because small changes no longer move the score", "Correct: the gradient measures local sensitivity, not contribution. In the lesson's first widget a bright bar responsible for 69% of the output change gets about 1%."],
      ["Negative attribution", "The sigmoid is increasing everywhere, so the slope stays positive, just tiny."],
      ["Undefined values", "The sigmoid is smooth; its gradient exists everywhere."]
    ], correct: [1],
    explain: "This is the sensitivity failure that motivated integrated gradients, which integrates the gradient along a path that passes through the region where the unit still responded." },
  { id: "compl", type: "numeric", diff: 1,
    stem: "<p>A model's logit is 4.2 for an image and −0.6 for the blurred baseline. Integrated gradients is computed with enough steps to be exact. What is the sum of all pixel attributions?</p>",
    answer: 4.8, tol: 0.01, unit: "",
    mistakes: { 4.2: "That is f(x); completeness subtracts the baseline's output.", 3.6: "f(x′) is −0.6, so subtracting it adds 0.6: 4.2 − (−0.6) = 4.8." },
    explain: "Completeness: Σ IG = f(x) − f(x′) = 4.2 − (−0.6) = 4.8. A large mismatch in practice means too few steps." },
  { id: "res", type: "numeric", diff: 1,
    stem: "<p>Grad-CAM on the last convolutional block of a ResNet-50 with a 224 × 224 input. How many cells does the map have along each side before upsampling?</p>",
    answer: 7, tol: 0.1, unit: "",
    mistakes: { 14: "That is the stride-16 stage (conv4).", 28: "That is the stride-8 stage.", 56: "That is the first stage, at stride 4." },
    explain: "The total stride is 32: 224 / 32 = 7. Each cell covers about a 32 × 32 pixel area, which is why Grad-CAM is coarse." },
  { id: "cost", type: "numeric", diff: 1,
    stem: "<p>Occlusion with a 32 × 32 patch and stride 16 on a 224 × 224 image (no padding). How many forward passes, including the unoccluded one?</p>",
    answer: 170, tol: 0.5, unit: "",
    mistakes: { 169: "Add the forward pass on the original image, needed for the score drop.", 196: "That is 14 × 14 positions; with a 32-pixel patch and stride 16 there are (224 − 32)/16 + 1 = 13 per side.", 50: "That counts non-overlapping patches with stride 32 (7 × 7 + 1)." },
    explain: "13 × 13 = 169 occluded images plus the original = 170, against one forward and one backward pass for Grad-CAM." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in order of the year of the conference where each was published, earliest first.</p>",
    items: ["Gradient saliency maps (Simonyan et al.)", "Guided backpropagation", "CAM", "Grad-CAM", "Sanity Checks for Saliency Maps", "ROAR (remove and retrain)"],
    start: [3, 0, 5, 4, 1, 2],
    explain: "ICLR workshop 2014 → ICLR workshop 2015 → CVPR 2016 → ICCV 2017 → NeurIPS 2018 → NeurIPS 2019. By preprint date ROAR (June 2018) comes before the sanity checks (October 2018), which is why the question uses the conference year." },
  { id: "riemann", type: "numeric", diff: 2,
    stem: "<p>Integrated gradients for f(x) = x², input x = 3, baseline x′ = 0, computed with the right-endpoint Riemann sum and m = 4 steps (gradient evaluated at α = 1/4, 2/4, 3/4, 1). What value does the sum give?</p>",
    answer: 11.25, tol: 0.01, unit: "",
    mistakes: { 9: "That is the exact integral (and what the midpoint rule gives); the right-endpoint rule overestimates an increasing gradient.", 18: "That is the one-step sum (gradient at the input times 3).", 6.75: "That is the left-endpoint rule, α = 0, 1/4, 2/4, 3/4." },
    explain: "The gradient along the path is 2(3α) = 6α. The sum is 3 · (1/4)(6·0.25 + 6·0.5 + 6·0.75 + 6·1) = 3 · 3.75 = 11.25, that is 9(m + 1)/m. The error 9/m shrinks like 1/m; the midpoint rule is exact here because the gradient is linear along the path." },
  { id: "cam", type: "single", diff: 2,
    stem: "<p>For a network that ends in global average pooling followed by a linear classifier, how does Grad-CAM relate to CAM?</p>",
    options: [
      ["They are unrelated: Grad-CAM uses gradients, CAM uses weights.", "For this head the gradients are the weights (divided by the number of positions), so the two coincide."],
      ["Grad-CAM's channel weights are the classifier weights divided by the number of positions, so the map equals CAM up to a constant (and the ReLU)", "Correct: ∂y_c/∂A^k_ij = w_ck / Z at every position, so α_k = w_ck / Z."],
      ["Grad-CAM needs retraining; CAM does not.", "The reverse: CAM needs the GAP architecture (and Zhou et al. retrained to get it); Grad-CAM works on any trained network."],
      ["CAM has a higher resolution.", "Both live at the resolution of the feature maps they use."]
    ], correct: [1],
    explain: "This is why the Grad-CAM paper calls its method a strict generalization of CAM." },
  { id: "guided", type: "single", diff: 2,
    stem: "<p>Guided backpropagation gives much sharper maps than the plain gradient. Why is it still a poor tool for debugging a model?</p>",
    options: [
      ["It is too expensive to compute.", "It costs one backward pass, like the gradient."],
      ["It only works on networks with max-pooling.", "That is the deconvnet, which needs pooling switches; guided backprop was designed to work without them."],
      ["Its ReLU rule (keep only positive backward signals through active units) largely reconstructs the image: the maps barely change with the class or when the weights are randomized", "Correct: Nie et al. (2018) showed partial image recovery, and Adebayo et al. found it invariant to the higher layers' weights."],
      ["It assigns negative values to the object.", "It discards negative signals, so its map is non-negative."]
    ], correct: [2],
    explain: "A random three-layer CNN already gives interpretable guided-backprop pictures; the crispness comes from the backward rule and local connections, not from what the network learned." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This Grad-CAM implementation produces maps that also highlight regions that argue <i>against</i> the class. What is wrong?</p><pre><code>acts = feats[-1]                 # B×K×H×W, requires grad\nscore = logits[:, c].sum()\ngrads = torch.autograd.grad(score, acts)[0]\nalpha = grads.mean(dim=(2, 3), keepdim=True)\ncam = (alpha * acts).sum(dim=1)\ncam = cam.abs()\ncam = cam / cam.amax(dim=(1, 2), keepdim=True)</code></pre>",
    options: [
      ["alpha should be the maximum gradient over positions, not the mean.", "Grad-CAM averages the gradients over positions; that is what makes it equal CAM for a GAP head."],
      ["Taking abs() instead of a ReLU keeps strongly negative regions (evidence against class c) as highlights; Grad-CAM applies a ReLU to keep only positive influence", "Correct. Negative regions can be shown as a separate counterfactual map, not mixed with positive ones."],
      ["The gradient should be taken with respect to the input image.", "That would be plain saliency, a different method."],
      ["Normalizing by the maximum is wrong.", "Display normalization is fine; it only rescales."]
    ], correct: [1],
    explain: "The ReLU in L = ReLU(Σ α_k A^k) is part of the method: the paper keeps only features with a positive influence on the class." },
  { id: "attn", type: "single", diff: 2,
    stem: "<p>A colleague shows attention rollout maps of a ViT for an image with a dog and a cat, one map for \"dog\" and one for \"cat\". The two maps are identical. What is the most likely reason?</p>",
    options: [
      ["The ViT attends to both animals equally, so the model cannot tell them apart.", "The maps would be identical whatever the model does: rollout never looks at the class."],
      ["Rollout is computed from attention weights only, which do not depend on the target class; it is class-agnostic. Use a class-specific method such as gradient-weighted relevance (Chefer et al.) or Grad-CAM on the tokens", "Correct: the attention weights are computed before any class is chosen, so rollout shows where information flowed, not what supported one class."],
      ["The implementation forgot to add the identity matrix.", "That would change the map, but it would still be the same for both classes."],
      ["Rollout only works for CNNs.", "Rollout was designed for transformers."]
    ], correct: [1],
    explain: "Chefer et al. state that rollout's result is fixed for a given input regardless of the target class; their method multiplies attention relevance by class gradients." },
  { id: "shapley", type: "numeric", diff: 3,
    stem: "<p>An image has two superpixels, a and b. The model's probability is 0.2 with both grayed out, 0.6 with only a visible, 0.2 with only b visible and 0.9 with both. What is the Shapley value of a?</p>",
    answer: 0.55, tol: 0.005, unit: "",
    mistakes: { 0.4: "That is a's contribution when it joins first (0.6 − 0.2); Shapley averages over both orders.", 0.7: "That is a's contribution when it joins after b (0.9 − 0.2); average it with the other order.", 0.35: "Half of 0.7: you dropped the other order's 0.4 instead of averaging the two." },
    explain: "Two orders: a first adds 0.6 − 0.2 = 0.4; a after b adds 0.9 − 0.2 = 0.7. Average: 0.55. For b: (0 + 0.3)/2 = 0.15. Efficiency: 0.55 + 0.15 = 0.9 − 0.2." },
  { id: "delgray", type: "single", diff: 3,
    stem: "<p>You run a deletion test, replacing removed pixels with mid-gray. A random pixel order gets a lower (better) deletion AUC than integrated gradients, and occlusion with gray patches gets the best AUC of all. What is the most plausible explanation, and what do you do?</p>",
    options: [
      ["Integrated gradients is unfaithful on this model; switch to occlusion.", "The test itself may be broken: a different fill can reverse the ranking, as in the lesson's widget."],
      ["The gray fill takes the images out of the training distribution, and the model's output on gray images is arbitrary (it may even predict the class); occlusion is favoured because it was built with the same gray. Check the model's output on the fill image, repeat with a blur or the training mean, and consider ROAR", "Correct. In the widget the network scores a plain gray image as 'plus' with probability 0.986."],
      ["Random orders always win deletion tests.", "No: with a sensible fill, good methods beat random by an order of magnitude (0.02 against 0.44 in the widget)."],
      ["Deletion should use insertion's blurred start image instead of any fill.", "Blur is a reasonable fill to try, but the key point is diagnosing why the fill dominates the result."]
    ], correct: [1],
    explain: "Deletion measures faithfulness and out-of-distribution sensitivity together. ROAR's 0.5% (no retraining) against 63.5% (retrained) at 90% random removal shows how large the second part can be." },
  { id: "roar", type: "multi", diff: 3,
    stem: "<p>Which statements about ROAR (remove and retrain) are correct? Select all that apply.</p>",
    options: [
      ["It retrains the model on images with the top-ranked pixels replaced, so that an accuracy drop reflects lost information rather than distribution shift", "Correct: that is the point of retraining."],
      ["On ImageNet with ResNet-50, plain gradients, integrated gradients and guided backprop removed pixels no more informative than random ones", "Correct: the paper reports them worse than or on par with a random assignment."],
      ["SmoothGrad-Squared and VarGrad did far better than both their base method and random", "Correct: averaging squared gradients (or their variance) over noise samples keeps magnitudes that signed averaging cancels."],
      ["Classic SmoothGrad was the best method tested", "No: classic SmoothGrad was no better than a single gradient, despite its cost."],
      ["It is cheap enough to run for every model release", "It needs a full training run per method, removal fraction and repeat (25 per method and dataset in the paper)."]
    ], correct: [0, 1, 2],
    explain: "Removed pixels were replaced with the per-channel mean at 10, 30, 50, 70 and 90%, and five models were trained per setting on ImageNet, Birdsnap and Food-101." },
  { id: "sanity", type: "single", diff: 3,
    stem: "<p>After re-initializing every layer of a trained CNN, the Spearman correlation between the old and new <i>absolute</i> gradient × input maps is still 0.64, while the correlation of the <i>signed</i> maps is near zero. What does this show?</p>",
    options: [
      ["Gradient × input is faithful: it survives randomization.", "Surviving randomization is the failure mode: a faithful map should change when the model does."],
      ["The product with the input dominates the magnitude, so |g·x| keeps the input's structure even when g is noise; the signs, which carry the model's information, are scrambled. Visual inspection of |map| would be misleading", "Correct: Adebayo et al. reported this input dominance for gradient × input and integrated gradients."],
      ["The randomization was not applied correctly.", "Signed maps decorrelating shows the weights did change."],
      ["Spearman correlation is the wrong metric for maps.", "It is one of the paper's standard metrics; the point is to use it with and without absolute values."]
    ], correct: [1],
    explain: "The numbers are those of the lesson's sanity-check widget on Plus 1; integrated gradients with a black baseline behaves the same way, because it also multiplies by x − x′." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare gradient saliency, integrated gradients, Grad-CAM and perturbation methods (occlusion, RISE, KernelSHAP). What question does each answer, what does each cost, and when would you use which?",
    model: `<ul>
<li><b>Gradient saliency:</b> local sensitivity of the score to each pixel (the Taylor weight); one backward pass; noisy and blind to saturated features. Quick looks, and the starting point for adversarial intuition.</li>
<li><b>Integrated gradients:</b> each pixel's contribution relative to a baseline; completeness and sensitivity hold; 20–300 passes; the baseline defines the question (black cannot credit dark evidence). Use when you need additive pixel attributions that sum to the output change.</li>
<li><b>Grad-CAM:</b> which regions of a chosen layer support class c; one backward pass; class-discriminative but coarse (7 × 7 on ResNet-50); equals CAM for a GAP-linear head. Default first look for CNN debugging and weak localization.</li>
<li><b>Perturbation:</b> effect of removing parts; model-agnostic; occlusion ~170 passes, RISE thousands, KernelSHAP 2M + 2048; the fill makes inputs out of distribution; KernelSHAP estimates Shapley values with their guarantees under its value function.</li>
<li><b>Choosing:</b> Grad-CAM to start; IG for pixel-level, additive answers; perturbation for black boxes and non-differentiable pipelines. Whatever the method, validate it on the model (randomization, deletion/insertion with two fills against random) and treat maps as hypotheses to test by intervention.</li>
</ul>`,
    must: ["The question each method answers", "Cost in passes", "Main weakness of each"],
    nice: ["Baseline and fill dependence", "Faithfulness tests"],
    senior: ["Aggregate analysis over a dataset", "Cost of serving explanations online"],
    flags: ["Treats a heatmap as ground truth", "Claims attention weights or guided backprop are explanations"],
    follow: ["How would you evaluate an explanation method on your model?", "What baseline would you use for chest X-rays?", "How do you explain a detector rather than a classifier?"] },
  { id: "ig", code: "M", label: "Derivation", diff: 2,
    prompt: "Define integrated gradients, prove completeness, and show with an example why plain gradients violate the sensitivity axiom. How do you implement IG, choose the number of steps and check the result?",
    model: `<p>IG_i = (x_i − x′_i) ∫₀¹ ∂_i f(x′ + α(x − x′)) dα.</p>
<ul>
<li><b>Completeness:</b> with γ(α) = x′ + α(x − x′), d f(γ(α))/dα = ∇f(γ)ᵀ(x − x′). Integrating from 0 to 1 gives f(x) − f(x′) = Σ_i IG_i.</li>
<li><b>Sensitivity failure of gradients:</b> f(x) = 1 − ReLU(1 − x), baseline 0, input 2. f goes from 0 to 1, but ∂f/∂x = 0 at x = 2. IG: the gradient is 1 for α &lt; 0.5 and 0 after, so the average is 0.5, times 2 = 1 = f(2) − f(0).</li>
<li><b>Implementation:</b> a Riemann or Gauss–Legendre sum with m steps; batch the m interpolated inputs; compute on the logit. The right-endpoint error is O(1/m) (for x² from 0 to 3 it is 9/m), the midpoint error O(1/m²). Choose m by checking |Σ IG − (f(x) − f(x′))| against the output change; Captum returns this as the convergence delta.</li>
<li><b>Baseline:</b> state it and check f(x′); average over training images (expected gradients) when no single reference is "absence".</li>
</ul>`,
    must: ["Definition with the path", "Completeness proof via the fundamental theorem of calculus", "A sensitivity counterexample"],
    nice: ["Riemann error and the choice of m", "Baseline discussion"],
    senior: ["Implementation invariance and why backprop-rule methods break it", "Uniqueness: symmetry-preserving path; Aumann–Shapley"],
    flags: ["Confuses IG with gradient × input", "Says completeness holds only for the black baseline"],
    follow: ["What if the straight path crosses inputs unlike any training image?", "Why is the straight line special?", "How does IG relate to Shapley values?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A skin-lesion classifier reaches 93% accuracy. Grad-CAM maps on several malignant cases highlight the image corners. What do you do?",
    model: `<ul>
<li><b>Hypothesis:</b> a shortcut correlated with malignancy, such as rulers, colour-calibration stickers, ink markings or dermoscope borders, which are common in dermatology data.</li>
<li><b>Check the method first:</b> is Grad-CAM faithful here? Run a deletion test on those images and a randomization check; confirm with a second method (occlusion of the corners).</li>
<li><b>Intervene:</b> crop or inpaint the corners and measure how predictions change; paste a ruler into benign images and see whether scores rise.</li>
<li><b>Quantify:</b> annotate the artifact on a sample; compare accuracy with and without it; measure how often it co-occurs with each label in training data.</li>
<li><b>Fix:</b> remove or balance the artifact (cropping, inpainting, collecting data), augment to break the correlation, group-robust training, and evaluate worst-group accuracy on a test set without the artifact (lesson 9.3).</li>
<li><b>Process:</b> review with clinicians; add an artifact check to data intake; monitor the share of attribution mass in corners over time.</li>
</ul>`,
    must: ["Shortcut hypothesis", "Verification by intervention, not by the map", "Group-wise evaluation", "Fix in data or training"],
    nice: ["Validate the explanation method itself", "Known dermatology artifacts"],
    senior: ["Monitoring attribution statistics", "Clinical involvement and data-intake checks"],
    flags: ["Trusts the heatmap without intervening", "Only retrains longer or adds capacity"],
    follow: ["How would you find other artifacts automatically?", "What test set would convince you the fix worked?", "What if the artifact is also present at deployment?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design an explainability feature for a radiology triage product: radiologists should see why a scan was flagged. What would you build, and how would you validate it?",
    model: `<ul>
<li><b>Users and decision:</b> radiologists prioritizing a worklist; the explanation must help them decide where to look and when to disagree, within their time per case; regulatory documentation; risk of automation bias.</li>
<li><b>Evidence by design:</b> prefer a detection or segmentation head (boxes or masks for findings), which is an evaluable output; add Grad-CAM only for image-level findings; show calibrated scores and an out-of-distribution flag.</li>
<li><b>Validate the method:</b> randomization test and deletion/insertion with two fills on this model; localization against radiologist annotations (pointing game, IoU) as a plausibility measure only.</li>
<li><b>Validate the feature:</b> a reader study measuring decisions with and without explanations, including cases where the model is wrong: do readers catch more errors, or trust more wrong outputs?</li>
<li><b>Operate:</b> compute explanations offline at inference time (Grad-CAM costs one backward pass; avoid thousand-pass methods online); monitor aggregate statistics (mass outside the lungs, per site) as a shift and shortcut signal; review flagged cases.</li>
<li><b>UX and safety:</b> label maps as model evidence, not diagnosis; allow hiding them; document method, layer and limitations; suppress or warn when confidence is low or the input is unusual.</li>
</ul>`,
    must: ["User and decision focus", "Method choice with reasons", "Faithfulness validation and a user study"],
    nice: ["Localization heads as built-in evidence", "Monitoring aggregate attribution statistics"],
    senior: ["Automation bias measured on wrong predictions", "Regulatory documentation and cost of online explanations"],
    flags: ["Shows raw saliency without validation", "Measures success by user satisfaction alone"],
    follow: ["How do you explain a negative (why was this scan not flagged)?", "What if the map is right and the prediction wrong?", "How would the design change for a mobile screening app?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss \"Sanity Checks for Saliency Maps\" (Adebayo et al., 2018): what did it test, what did it find, what are its limits, and how does ROAR complement it?",
    model: `<ul>
<li><b>Tests:</b> model-parameter randomization (re-initialize layers from the top, cascading or one at a time) and data randomization (train on permuted labels to memorization). Maps compared by Spearman rank correlation with and without absolute values, SSIM and HOG similarity, on Inception v3 (ImageNet) and small MNIST and Fashion-MNIST models.</li>
<li><b>Findings:</b> gradient and Grad-CAM change as they should; guided backprop and guided Grad-CAM are invariant to higher-layer weights and fail; gradient × input and IG keep their absolute structure (input dominance) while their signs scramble. An untrained edge detector produces maps strikingly similar to some methods'.</li>
<li><b>Why it matters:</b> visual inspection cannot tell a model explanation from image processing; a method must be shown to depend on the model.</li>
<li><b>Limits:</b> passing is necessary, not sufficient: a method can depend on the weights and still rank pixels badly. Similarity metrics are crude, and "how much change is enough" is not defined.</li>
<li><b>ROAR complements it</b> by testing whether the ranked pixels carry information, with retraining to remove the out-of-distribution confound of deletion; it found plain gradients and IG no better than random on ImageNet, and SmoothGrad-Squared and VarGrad much better. Together: a method should depend on the model (sanity checks) and rank informative pixels first (ROAR or careful deletion).</li>
</ul>`,
    must: ["Both randomization tests", "Which methods pass and fail", "Pass is necessary, not sufficient"],
    nice: ["Input dominance of g·x and IG", "Edge-detector comparison"],
    senior: ["ROAR and the distribution-shift confound", "How to build an evaluation protocol from both"],
    flags: ["Says the paper shows all saliency methods are useless", "Confuses passing the test with being faithful"],
    follow: ["Why does guided backprop fail? (Nie et al.)", "How would you run these checks on a detector?", "What would a data-randomization result tell you that the parameter test does not?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l01",
  setup() {
    Ig.init(); Base.init(); Gc.init(); Del.init(); San.init();
    Course.onTheme(() => { Ig.render(); Base.render(); Gc.render(); Del.render(); San.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
