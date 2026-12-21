/* Lesson 11.4 · Masked image modeling */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const pct = (x, d = 0) => (100 * x).toFixed(d) + "%";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();

/* seeded random numbers */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ================= the drawn scene =================
   Every pixel is a mix of K "materials" (weights sum to 1). Computations use the weights
   (or a fixed reference colouring, for the target widget), so numbers do not depend on the theme;
   the canvas shows the same mix in theme colours. */
const S = 112, K = 6;
const MAT_VARS = ["--sunk", "--accent", "--hot", "--good", "--ink", "--bad"];
/* reference RGB per material, used only to compute targets (never drawn) */
const REF = [[0.92, 0.92, 0.94], [0.45, 0.65, 0.95], [1.0, 0.78, 0.25], [0.32, 0.62, 0.30], [0.12, 0.12, 0.14], [0.78, 0.26, 0.20]];
let SCENE = null;
function makeScene() {
  const w = new Float32Array(S * S * K), v = new Float32Array(K);
  const sm = (e) => Math.max(0, Math.min(1, e + 0.5));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    v.fill(0);
    const t = y / 70; v[1] = 1 - 0.6 * t; v[0] = 0.6 * t;
    const a = sm(9 - Math.hypot(x - 84, y - 20));
    for (let k = 0; k < K; k++) v[k] *= 1 - a; v[2] += a;
    const ah = sm(y - (64 + 7 * Math.sin(x / 13) + 3 * Math.sin(x / 5.3)));
    if (ah > 0) { const tex = 0.5 + 0.5 * Math.sin(x * 1.9 + y * 0.7) * Math.sin(y * 1.3); const g = [0, 0, 0, 1 - 0.35 * tex, 0.35 * tex, 0]; for (let k = 0; k < K; k++) v[k] = v[k] * (1 - ah) + g[k] * ah; }
    if (x >= 6 && x < 50 && y >= 74 && y < 96 && ((x % 4) < 2 || y === 78 || y === 90)) { v.fill(0); v[4] = 1; }
    if (x >= 62 && x < 97 && y >= 52 && y < 93) { v.fill(0); v[0] = 1; if ((x >= 70 && x < 80 && y >= 60 && y < 70) || (x >= 84 && x < 90 && y >= 74 && y < 93)) { v.fill(0); v[4] = 1; } }
    const roofD = Math.min(y - 34 - Math.abs(x - 79) * 0.75, 52 - y);
    if (roofD > -0.5 && y < 53 && x > 56 && x < 102) { const ar = sm(roofD); for (let k = 0; k < K; k++) v[k] *= 1 - ar; v[5] += ar; }
    w.set(v, (y * S + x) * K);
  }
  return w;
}
const scene = () => SCENE || (SCENE = makeScene());
/* paint material weights into a canvas; hide(i) = true paints the pixel as "masked" */
function paintWeights(cv, w, hide) {
  const cols = MAT_VARS.map(rgbOf), mask = rgbOf("--line"), g = cv.getContext("2d"), d = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const o = 4 * i;
    if (hide && hide(i)) { d.data[o] = mask[0]; d.data[o + 1] = mask[1]; d.data[o + 2] = mask[2]; d.data[o + 3] = 255; continue; }
    for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < K; k++) s += w[i * K + k] * cols[k][c]; d.data[o + c] = s; }
    d.data[o + 3] = 255;
  }
  g.putImageData(d, 0, 0);
}

/* ================= widget 1: masking ratio and redundancy ================= */
const Mask = (function () {
  const P = 8, G = S / P;
  let ratio = 0.15, pat = 0, seed = 1, setPre = null;
  function makeMask(pattern, r, sd) {
    const u = rngU(sd), N = G * G, target = Math.round(r * N), m = new Uint8Array(N);
    if (pattern === 0) {
      const idx = [...Array(N).keys()];
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      for (let i = 0; i < target; i++) m[idx[i]] = 1;
    } else if (pattern === 1) { /* BEiT's blockwise masking (Algorithm 1), with the 16-patch minimum scaled to this 14 x 14 grid */
      let c = 0, guard = 0;
      while (c < target && guard++ < 2000) {
        const s = Math.max(4, Math.min(target - c, 4 + u() * Math.max(1, target - c - 4)));
        const ar = 0.3 + u() * (1 / 0.3 - 0.3);
        const a = Math.max(1, Math.min(G, Math.round(Math.sqrt(s * ar)))), b = Math.max(1, Math.min(G, Math.round(Math.sqrt(s / ar))));
        const t0 = Math.floor(u() * (G - a + 1)), l0 = Math.floor(u() * (G - b + 1));
        for (let i = t0; i < t0 + a; i++) for (let j = l0; j < l0 + b; j++) if (!m[i * G + j] && c < target) { m[i * G + j] = 1; c++; }
      }
    } else {
      const a = Math.round(Math.sqrt(target)), b = Math.max(1, Math.round(target / Math.max(1, a)));
      const t0 = Math.floor((G - a) / 2), l0 = Math.floor((G - b) / 2);
      for (let i = t0; i < t0 + a; i++) for (let j = l0; j < l0 + b; j++) m[i * G + j] = 1;
    }
    return m;
  }
  /* naive fill from visible pixels only: coarse-to-fine average (push-pull), then 40 Gauss-Seidel sweeps of 4-neighbour averaging */
  function fill(w, known) {
    const f = new Float32Array(w);
    const sums = [], cnts = [], sizes = [S];
    let size = S; const s0 = new Float32Array(S * S * K), c0 = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) if (known[i]) { c0[i] = 1; for (let k = 0; k < K; k++) s0[i * K + k] = w[i * K + k]; }
    sums.push(s0); cnts.push(c0);
    while (size > 1) {
      const ns = Math.ceil(size / 2), s1 = new Float32Array(ns * ns * K), c1 = new Float32Array(ns * ns), sp = sums[sums.length - 1], cp = cnts[cnts.length - 1];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const j = (y >> 1) * ns + (x >> 1), i = y * size + x; c1[j] += cp[i]; for (let k = 0; k < K; k++) s1[j * K + k] += sp[i * K + k]; }
      sums.push(s1); cnts.push(c1); sizes.push(ns); size = ns;
    }
    for (let i = 0; i < S * S; i++) if (!known[i]) {
      const y = Math.floor(i / S), x = i % S;
      for (let l = 1; l < sizes.length; l++) { const j = (y >> l) * sizes[l] + (x >> l); if (cnts[l][j] > 0) { for (let k = 0; k < K; k++) f[i * K + k] = sums[l][j * K + k] / cnts[l][j]; break; } }
    }
    const acc = new Float32Array(K);
    for (let sw = 0; sw < 40; sw++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x; if (known[i]) continue;
      acc.fill(0); let c = 0;
      const add = (j) => { for (let k = 0; k < K; k++) acc[k] += f[j * K + k]; c++; };
      if (x > 0) add(i - 1); if (x < S - 1) add(i + 1); if (y > 0) add(i - S); if (y < S - 1) add(i + S);
      for (let k = 0; k < K; k++) f[i * K + k] = acc[k] / c;
    }
    return f;
  }
  /* mean Euclidean distance from hidden pixels to the nearest visible pixel */
  function avgDist(known) {
    const INF = 1e9, g = new Float64Array(S * S);
    for (let x = 0; x < S; x++) {
      let last = -INF;
      for (let y = 0; y < S; y++) { if (known[y * S + x]) last = y; g[y * S + x] = last === -INF ? INF : y - last; }
      last = INF;
      for (let y = S - 1; y >= 0; y--) { if (known[y * S + x]) last = y; if (last !== INF) g[y * S + x] = Math.min(g[y * S + x], last - y); }
    }
    let tot = 0, n = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (known[y * S + x]) continue;
      let best = INF;
      for (let x2 = 0; x2 < S; x2++) { const gy = g[y * S + x2]; if (gy >= INF) continue; const d = (x - x2) * (x - x2) + gy * gy; if (d < best) best = d; }
      tot += Math.sqrt(best); n++;
    }
    return n ? tot / n : 0;
  }
  function analyse(w, m, f) {
    const mu = new Float64Array(K); let n = 0;
    const hiddenPx = (i) => m[Math.floor(Math.floor(i / S) / P) * G + Math.floor((i % S) / P)] === 1;
    for (let i = 0; i < S * S; i++) if (hiddenPx(i)) { n++; for (let k = 0; k < K; k++) mu[k] += w[i * K + k]; }
    for (let k = 0; k < K; k++) mu[k] /= Math.max(1, n);
    const se = new Float64Array(5), sv = new Float64Array(5), cnt = new Float64Array(5);
    for (let p = 0; p < G * G; p++) {
      if (!m[p]) continue;
      const r = Math.floor(p / G), c = p % G; let vis = 0, tot = 0;
      [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([a, b]) => { if (a >= 0 && a < G && b >= 0 && b < G) { tot++; if (!m[a * G + b]) vis++; } });
      const grp = vis === tot ? 4 : Math.min(vis, 3); cnt[grp]++;
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { const i = (r * P + y) * S + c * P + x; for (let k = 0; k < K; k++) { se[grp] += (f[i * K + k] - w[i * K + k]) ** 2; sv[grp] += (w[i * K + k] - mu[k]) ** 2; } }
    }
    const SE = se.reduce((a, b) => a + b, 0), SV = sv.reduce((a, b) => a + b, 0);
    return { cnt, r2g: [...se].map((e, g) => sv[g] > 0 ? 1 - e / sv[g] : null), r2: SV > 0 ? 1 - SE / SV : 1, hidden: cnt.reduce((a, b) => a + b, 0) };
  }
  function render() {
    const w = scene(), m = makeMask(pat, ratio, seed);
    const known = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) known[i] = m[Math.floor(Math.floor(i / S) / P) * G + Math.floor((i % S) / P)] ? 0 : 1;
    const f = fill(w, known), A = analyse(w, m, f), dist = avgDist(known);
    $("#s114Ro").textContent = pct(ratio);
    paintWeights($("#s114C0"), w);
    paintWeights($("#s114C1"), w, (i) => !known[i]);
    paintWeights($("#s114C2"), f);
    /* bar chart: share of hidden patches by visible neighbours, and variance explained per group */
    const svg = $("#s114Nb"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), labels = ["none", "1", "2", "3", "all"];
    txt(svg, { x: 8, y: 14, "font-size": 12, style: `fill:${ink}` }, "Hidden patches by visible neighbours (of 4)");
    const x0 = 40, bw = 84, y1 = 118, hmax = 80;
    svgEl("line", { x1: x0 - 6, y1, x2: x0 + 5 * bw, y2: y1, stroke: css("--line") }, svg);
    for (let g = 0; g < 5; g++) {
      const share = A.hidden ? A.cnt[g] / A.hidden : 0, x = x0 + g * bw;
      svgEl("rect", { x: x + 6, y: y1 - share * hmax, width: 32, height: share * hmax, rx: 3, fill: css("--accent") }, svg);
      txt(svg, { x: x + 22, y: y1 - share * hmax - 4, "text-anchor": "middle", "font-size": 11, style: `fill:${ink}` }, pct(share));
      const r2 = A.r2g[g];
      if (r2 !== null) { const h = Math.max(0, Math.min(1, r2)) * hmax; svgEl("rect", { x: x + 42, y: y1 - h, width: 32, height: h, rx: 3, fill: css("--good"), "fill-opacity": 0.75 }, svg); txt(svg, { x: x + 58, y: y1 - h - 4, "text-anchor": "middle", "font-size": 11, style: `fill:${ink}` }, r2.toFixed(2)); }
      txt(svg, { x: x + 40, y: y1 + 15, "text-anchor": "middle", "font-size": 12, style: `fill:${ink}` }, labels[g]);
    }
    [["share of hidden patches", css("--accent"), 1], ["variance explained by interpolation", css("--good"), 0.75]].forEach(([l, col, op], k) => {
      svgEl("rect", { x: 40 + k * 190, y: 140, width: 11, height: 11, fill: col, "fill-opacity": op }, svg);
      txt(svg, { x: 56 + k * 190, y: 150, "font-size": 11, style: `fill:${mut}` }, l);
    });
    $("#s114MRes").innerHTML = resHTML([
      ["Visible tokens", `${G * G - A.hidden} of ${G * G}`, `${A.hidden} patches hidden · mask ${seed}`],
      ["Fully surrounded", `${A.cnt[4]} of ${A.hidden}`, `${A.cnt[0]} hidden patches have no visible neighbour`],
      ["Distance to a visible pixel", `${(2 * dist).toFixed(1)} px`, `mean over hidden pixels, at 224-px scale (${dist.toFixed(1)} px here)`],
      ["Variance explained", A.r2.toFixed(2), "naive interpolation, all hidden pixels"]
    ]);
  }
  function init() {
    setPre = segInit("s114Pre", ratio, v => { ratio = v; $("#s114R").value = v; render(); });
    segInit("s114Pat", pat, v => { pat = v; render(); });
    $("#s114R").addEventListener("input", () => { ratio = +$("#s114R").value; setPre(ratio); render(); });
    $("#s114Seed").addEventListener("click", () => { seed = seed % 10 + 1; render(); });
    render();
  }
  return { init, render };
})();

/* ================= widget 2: pretraining cost ================= */
const Cost = (function () {
  const CFG = [["ViT-B/16", 768, 12, 16], ["ViT-L/16", 1024, 24, 16], ["ViT-H/14", 1280, 32, 14]];
  let enc = 1, ratio = 0.75, dd = 8, dw = 512;
  const blocks = (N, d, L) => L * (12 * N * d * d + 2 * N * N * d);
  function compute(e, r, Ld, dW) {
    const [name, d, L, P] = CFG[e], g = 224 / P, Np = g * g, N = Np + 1;
    const vis = Math.round(Np * (1 - r)), msk = Np - vis, pix = 3 * P * P;
    const full = Np * pix * d + blocks(N, d, L);
    const encMAE = vis * pix * d + blocks(vis + 1, d, L);
    const dec = (vis + 1) * d * dW + blocks(N, dW, Ld) + Np * dW * pix;
    return { name, Np, vis, msk, full, encMAE, dec, mae: encMAE + dec, withM: full + dec, beit: full + msk * d * 8192, simmim: full + msk * d * pix, sup: full + d * 1000 };
  }
  function render() {
    const R = compute(enc, ratio, dd, dw), G = (x) => (x / 1e9).toFixed(1);
    $("#s114CRo").textContent = pct(ratio);
    const rows = [
      ["Supervised / fine-tuning", [[R.sup, "--muted"]], "full encoder + classifier"],
      ["BEiT", [[R.beit, "--hot"]], "full encoder + 8,192-way head"],
      ["SimMIM (ViT)", [[R.simmim, "--bad"]], "full encoder + linear pixel head"],
      ["MAE, mask tokens in encoder", [[R.withM - R.dec, "--accent"], [R.dec, "--good"]], "MAE table 1c baseline"],
      ["MAE", [[R.encMAE, "--accent"], [R.dec, "--good"]], `encoder on ${R.vis} of ${R.Np} tokens`]
    ];
    const svg = $("#s114CostSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), xL = 8, x0 = 214, wMax = 330, rowH = 40, y0 = 30;
    const vmax = Math.max(...rows.map(r => r[1].reduce((a, s) => a + s[0], 0)));
    txt(svg, { x: xL, y: 16, "font-size": 12, style: `fill:${ink}` }, `${R.name} at 224 px · GMACs per image, one forward pass`);
    rows.forEach((row, k) => {
      const y = y0 + k * rowH; let x = x0, tot = 0;
      txt(svg, { x: xL, y: y + 15, "font-size": 12, style: `fill:${ink}` }, row[0]);
      txt(svg, { x: xL, y: y + 29, "font-size": 10, style: `fill:${mut}` }, row[2]);
      row[1].forEach(([v, col]) => { const wd = v / vmax * wMax; svgEl("rect", { x, y: y + 4, width: Math.max(1, wd), height: 20, rx: 2, fill: css(col), "fill-opacity": 0.85 }, svg); x += wd; tot += v; });
      txt(svg, { x: x + 6, y: y + 19, "font-size": 12, style: `fill:${ink}` }, G(tot) + " G");
    });
    [["encoder", "--accent"], ["MAE decoder", "--good"]].forEach(([l, col], k) => { svgEl("rect", { x: x0 + k * 120, y: 236, width: 11, height: 11, fill: css(col), "fill-opacity": 0.85 }, svg); txt(svg, { x: x0 + 16 + k * 120, y: 246, "font-size": 11, style: `fill:${mut}` }, l); });
    $("#s114CRes").innerHTML = resHTML([
      ["MAE", `${G(R.mae)} G`, `encoder ${G(R.encMAE)} + decoder ${G(R.dec)} (${pct(R.dec / R.mae)})`],
      ["Mask tokens in encoder", `${(R.withM / R.mae).toFixed(2)}×`, `${G(R.withM)} G with the same decoder`],
      ["BEiT ÷ MAE", `${(R.beit / R.mae).toFixed(2)}×`, `SimMIM ÷ MAE ${(R.simmim / R.mae).toFixed(2)}×`],
      ["Decoder per token", pct((12 * dd * dw * dw) / (12 * CFG[enc][2] * CFG[enc][1] ** 2), 1), "of the encoder's per-token linear-layer cost"]
    ]);
  }
  function init() {
    segInit("s114Enc", enc, v => { enc = v; render(); });
    segInit("s114DD", dd, v => { dd = v; render(); });
    segInit("s114DW", dw, v => { dw = v; render(); });
    $("#s114CR").addEventListener("input", () => { ratio = +$("#s114CR").value; render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= widget 3: what each target asks for ================= */
const Tgt = (function () {
  const P = 16, G = S / P;
  const PRESETS = [[1, 1, "sky"], [1, 5, "sun edge"], [2, 4, "roof edge"], [5, 1, "fence"], [3, 4, "window"], [6, 1, "grass"]];
  let pr = 3, tf = 0, ref = null, palette = null, palMix = null, codebook = null, codeMix = null;
  /* reference RGB image of the scene (3 x S x S) */
  function refImage() {
    const w = scene(), img = new Float32Array(S * S * 3);
    for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < K; k++) s += w[i * K + k] * REF[k][c]; img[i * 3 + c] = s; }
    return img;
  }
  /* transforms of the whole image: 0 none, 1 brighter, 2 contrast, 3 shift 1 px, 4 shift 4 px */
  function transformed(t) {
    const out = new Float32Array(ref);
    if (t === 1) for (let i = 0; i < out.length; i++) out[i] += 0.15;
    if (t === 2) { let m = 0; for (let i = 0; i < ref.length; i++) m += ref[i]; m /= ref.length; for (let i = 0; i < out.length; i++) out[i] = m + 1.5 * (ref[i] - m); }
    if (t === 3 || t === 4) { const s = t === 3 ? 1 : 4; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const xs = Math.max(0, x - s); for (let c = 0; c < 3; c++) out[(y * S + x) * 3 + c] = ref[(y * S + xs) * 3 + c]; } }
    return out;
  }
  function patchOf(img, r, c) { const v = new Float32Array(P * P * 3); for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) for (let ch = 0; ch < 3; ch++) v[(y * P + x) * 3 + ch] = img[((r * P + y) * S + c * P + x) * 3 + ch]; return v; }
  function normalize(v) { let m = 0; for (const a of v) m += a; m /= v.length; let s = 0; for (const a of v) s += (a - m) ** 2; s = Math.sqrt(s / v.length + 1e-6); return v.map(a => (a - m) / s); }
  /* HOG as in MaskFeat: per RGB channel, [-1, 0, 1] gradients, 9 unsigned bins, 8 x 8 cells, L2 per cell histogram */
  function hog(img, r, c) {
    const out = new Float32Array(2 * 2 * 9 * 3);
    for (let ch = 0; ch < 3; ch++) for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 2; cx++) {
      const h = new Float32Array(9);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const Y = r * P + cy * 8 + y, X = c * P + cx * 8 + x;
        const at = (yy, xx) => img[((Math.max(0, Math.min(S - 1, yy))) * S + Math.max(0, Math.min(S - 1, xx))) * 3 + ch];
        const gx = at(Y, X + 1) - at(Y, X - 1), gy = at(Y + 1, X) - at(Y - 1, X);
        const mag = Math.hypot(gx, gy); if (mag < 1e-9) continue;
        let ang = Math.atan2(gy, gx) * 180 / Math.PI; if (ang < 0) ang += 180; if (ang >= 180) ang -= 180;
        const b = ang / 20 - 0.5, b0 = Math.floor(b), fr = b - b0;
        h[(b0 + 9) % 9] += mag * (1 - fr); h[(b0 + 10) % 9] += mag * fr;
      }
      let n = 0; for (const a of h) n += a * a; n = Math.sqrt(n);
      for (let b = 0; b < 9; b++) out[((ch * 2 + cy) * 2 + cx) * 9 + b] = n > 1e-9 ? h[b] / n : 0;
    }
    return out;
  }
  function kmeans(X, dim, k, iters, sd) {
    const n = X.length / dim, u = rngU(sd), C = new Float32Array(k * dim), dist = (i, j) => { let s = 0; for (let t = 0; t < dim; t++) { const e = X[i * dim + t] - C[j * dim + t]; s += e * e; } return s; };
    /* k-means++ seeding */
    const first = Math.floor(u() * n); for (let t = 0; t < dim; t++) C[t] = X[first * dim + t];
    const dmin = new Float64Array(n).fill(Infinity);
    for (let j = 1; j < k; j++) {
      let tot = 0; for (let i = 0; i < n; i++) { dmin[i] = Math.min(dmin[i], dist(i, j - 1)); tot += dmin[i]; }
      let pick = u() * tot, i = 0; while (i < n - 1 && (pick -= dmin[i]) > 0) i++;
      for (let t = 0; t < dim; t++) C[j * dim + t] = X[i * dim + t];
    }
    const lab = new Int32Array(n);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) { let b = 0, bd = Infinity; for (let j = 0; j < k; j++) { const d = dist(i, j); if (d < bd) { bd = d; b = j; } } lab[i] = b; }
      const sum = new Float64Array(k * dim), cnt = new Float64Array(k);
      for (let i = 0; i < n; i++) { cnt[lab[i]]++; for (let t = 0; t < dim; t++) sum[lab[i] * dim + t] += X[i * dim + t]; }
      for (let j = 0; j < k; j++) if (cnt[j]) for (let t = 0; t < dim; t++) C[j * dim + t] = sum[j * dim + t] / cnt[j];
    }
    const nearest = (v) => { let b = 0, bd = Infinity; for (let j = 0; j < k; j++) { let s = 0; for (let t = 0; t < dim; t++) { const e = v[t] - C[j * dim + t]; s += e * e; } if (s < bd) { bd = s; b = j; } } return b; };
    return { C, lab, nearest };
  }
  function prepare() {
    ref = refImage();
    const w = scene();
    /* palette: 16 colours by k-means over all pixels (iGPT used 512) */
    palette = kmeans(ref, 3, 16, 12, 7);
    palMix = Array.from({ length: 16 }, () => new Float64Array(K + 1));
    for (let i = 0; i < S * S; i++) { const j = palette.lab[i]; palMix[j][K]++; for (let k = 0; k < K; k++) palMix[j][k] += w[i * K + k]; }
    palMix.forEach(m => { for (let k = 0; k < K; k++) m[k] /= Math.max(1, m[K]); });
    /* patch codebook: 16 codes by k-means over all 16 x 16 patches at stride 8 (a crude stand-in for a dVAE's 8,192 codes) */
    const pos = []; for (let y = 0; y + P <= S; y += 8) for (let x = 0; x + P <= S; x += 8) pos.push([y, x]);
    const X = new Float32Array(pos.length * P * P * 3);
    pos.forEach(([y0, x0], n) => { for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) for (let c = 0; c < 3; c++) X[n * 768 + (y * P + x) * 3 + c] = ref[((y0 + y) * S + x0 + x) * 3 + c]; });
    codebook = kmeans(X, 768, 16, 10, 3);
    codeMix = Array.from({ length: 16 }, () => ({ n: 0, m: new Float64Array(P * P * K) }));
    pos.forEach(([y0, x0], n) => { const e = codeMix[codebook.lab[n]]; e.n++; for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) for (let k = 0; k < K; k++) e.m[(y * P + x) * K + k] += w[((y0 + y) * S + x0 + x) * K + k]; });
    codeMix.forEach(e => { if (e.n) for (let i = 0; i < e.m.length; i++) e.m[i] /= e.n; });
  }
  const l2 = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  const rel = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s) / Math.max(1e-9, l2(a)); };
  function targets(img, r, c) {
    const raw = patchOf(img, r, c), pal = new Int32Array(P * P);
    for (let i = 0; i < P * P; i++) pal[i] = palette.nearest([raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]]);
    return { raw, norm: normalize(raw), hog: hog(img, r, c), pal, tok: codebook.nearest(raw) };
  }
  function render() {
    if (!ref) prepare();
    const [r, c, name] = PRESETS[pr];
    const A = targets(ref, r, c), B = targets(transformed(tf), r, c);
    /* scene with the chosen patch outlined */
    const cv = $("#s114TScene"); paintWeights(cv, scene());
    const g = cv.getContext("2d"); g.strokeStyle = css("--ink"); g.lineWidth = 2; g.strokeRect(c * P + 1, r * P + 1, P - 2, P - 2);
    /* panels */
    const svg = $("#s114TSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), cols = MAT_VARS.map(rgbOf), cs = 7, top = 26;
    const panel = (i, title) => { const x = 8 + i * 128; txt(svg, { x, y: 16, "font-size": 12, style: `fill:${ink}` }, title); return x; };
    const rgbStr = (a) => `rgb(${a.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`;
    const mixCol = (m, off) => [0, 1, 2].map(ch => { let s = 0; for (let k = 0; k < K; k++) s += m[off + k] * cols[k][ch]; return s; });
    const w = scene();
    const shift = tf === 3 ? 1 : tf === 4 ? 4 : 0;
    /* 1: the patch (theme colours; brightness and contrast applied for display) */
    let x = panel(0, "patch (16 × 16)");
    for (let y = 0; y < P; y++) for (let xx = 0; xx < P; xx++) {
      const X = Math.max(0, c * P + xx - shift), Y = r * P + y; let col = mixCol(w, (Y * S + X) * K);
      if (tf === 1) col = col.map(v => v + 0.15 * 255); if (tf === 2) col = col.map(v => 128 + 1.5 * (v - 128));
      svgEl("rect", { x: x + xx * cs, y: top + y * cs, width: cs, height: cs, fill: rgbStr(col) }, svg);
    }
    /* 2: normalized pixels (mean over channels; accent above the patch mean, hot below) */
    x = panel(1, "normalized pixels");
    const ac = rgbOf("--accent"), ho = rgbOf("--hot"), su = rgbOf("--surface");
    for (let i = 0; i < P * P; i++) {
      const v = (B.norm[i * 3] + B.norm[i * 3 + 1] + B.norm[i * 3 + 2]) / 3, t = Math.min(1, Math.abs(v) / 2), base = v >= 0 ? ac : ho;
      svgEl("rect", { x: x + (i % P) * cs, y: top + Math.floor(i / P) * cs, width: cs, height: cs, fill: rgbStr(su.map((s, k) => s * (1 - t) + base[k] * t)) }, svg);
    }
    /* 3: HOG glyphs per 8 x 8 cell (channels summed), lines along the edge direction */
    x = panel(2, "HOG, 2 × 2 cells");
    svgEl("rect", { x, y: top, width: P * cs, height: P * cs, fill: "none", stroke: css("--line") }, svg);
    for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 2; cx++) {
      const cxp = x + (cx + 0.5) * 8 * cs, cyp = top + (cy + 0.5) * 8 * cs;
      for (let b = 0; b < 9; b++) {
        let v = 0; for (let ch = 0; ch < 3; ch++) v += B.hog[((ch * 2 + cy) * 2 + cx) * 9 + b]; v /= 3;
        if (v < 0.02) continue;
        const th = ((b + 0.5) * 20 + 90) * Math.PI / 180, L = v * 26;
        svgEl("line", { x1: cxp - L * Math.cos(th), y1: cyp - L * Math.sin(th), x2: cxp + L * Math.cos(th), y2: cyp + L * Math.sin(th), stroke: ink, "stroke-width": 2, "stroke-linecap": "round" }, svg);
      }
    }
    /* 4: palette tokens */
    x = panel(3, "16-colour palette");
    for (let i = 0; i < P * P; i++) svgEl("rect", { x: x + (i % P) * cs, y: top + Math.floor(i / P) * cs, width: cs, height: cs, fill: rgbStr(mixCol(palMix[B.pal[i]], 0)) }, svg);
    /* 5: patch token: the code's average patch */
    x = panel(4, `patch token #${B.tok}`);
    const e = codeMix[B.tok];
    for (let i = 0; i < P * P; i++) svgEl("rect", { x: x + (i % P) * cs, y: top + Math.floor(i / P) * cs, width: cs, height: cs, fill: rgbStr(mixCol(e.m, i * K)) }, svg);
    txt(svg, { x: 8, y: top + P * cs + 18, "font-size": 11, style: `fill:${mut}` }, `Patch: ${name} (row ${r + 1}, column ${c + 1}) · panels show the transformed patch`);
    /* table */
    let palCh = 0; for (let i = 0; i < P * P; i++) if (A.pal[i] !== B.pal[i]) palCh++;
    const tfName = ["no change", "brighter (+0.15)", "contrast × 1.5", "shifted 1 px", "shifted 4 px"][tf];
    const ch = (v) => tf === 0 ? "–" : (v < 0.005 ? "0" : pct(v, v < 0.1 ? 1 : 0));
    $("#s114TTab").innerHTML = `<thead><tr><th>Target</th><th class="num">Numbers per patch</th><th>${tf === 0 ? "Change (pick a change above)" : "Change when the image is " + tfName}</th></tr></thead><tbody>` +
      `<tr><td>Raw pixels (SimMIM, MAE without norm)</td><td class="num">768</td><td>${ch(rel(A.raw, B.raw))}</td></tr>` +
      `<tr><td>Normalized pixels (MAE)</td><td class="num">768</td><td>${ch(rel(A.norm, B.norm))}</td></tr>` +
      `<tr><td>HOG (MaskFeat)</td><td class="num">108</td><td>${ch(rel(A.hog, B.hog))}</td></tr>` +
      `<tr><td>Palette indices (iGPT-style)</td><td class="num">256 × 4 bits</td><td>${tf === 0 ? "–" : `${palCh} of 256 pixels change colour`}</td></tr>` +
      `<tr><td>Patch token (dVAE-style)</td><td class="num">1 × 4 bits</td><td>${tf === 0 ? "–" : (A.tok === B.tok ? "same token" : `token #${A.tok} → #${B.tok}`)}</td></tr></tbody>`;
  }
  function init() {
    $("#s114TPre").innerHTML = PRESETS.map((p, i) => `<button type="button" data-v="${i}">${p[2]}</button>`).join("");
    segInit("s114TPre", pr, v => { pr = v; render(); });
    segInit("s114TTf", tf, v => { tf = v; render(); });
    render();
  }
  return { init, render, prepare, targets, transformed, rel, PRESETS };
})();


/* ================= cheat sheet ================= */
const CARDS = [
  ["Why mask 75% of image patches, not 15%?", "Images are redundant: at 15% about half the hidden patches have all 4 neighbours visible (0.85⁴ ≈ 0.52) and interpolation fills them. At 75%, 0.25⁴ ≈ 0.4% are surrounded. MAE ViT-L probe: 54.6% at 10%, 73.5% at 75%, 66.1% at 90%."],
  ["MAE in one line", "Mask 75% at random; ViT encoder on the 49 visible patches only; decoder 8 × 512 inserts mask tokens and predicts normalized pixels; MSE on masked patches; decoder discarded."],
  ["MAE ablations (ViT-L, ft / lin)", "Mask tokens in encoder 84.2 / 59.6 vs 84.9 / 73.5. Norm pixels 85.4 / 73.9. dVAE tokens 85.3 / 71.6. Block 75% 82.8 / 63.9. Decoder 1 block 84.8 / 65.5, 8 blocks 84.9 / 73.5."],
  ["MAE cost", "ViT-L, 75%, 8 × 512: encoder 15.3 + decoder 5.4 = 20.6 GMACs vs 66.9 with mask tokens in the encoder: 3.24× (paper 3.3×; wall-clock 2.8×, 3.7× with 1 decoder block)."],
  ["MAE results", "ImageNet-1k only, 1,600 ep: ViT-B 83.6, ViT-L 85.9, ViT-H 86.9, ViT-H@448 87.8. Linear ViT-L ≈ 75.8. COCO box AP ViT-L 53.3 vs 49.3 supervised."],
  ["BEiT", "DALL-E dVAE tokens (8,192 codes, 14 × 14 grid); ~40% block masking (≥16 patches per block); [MASK] tokens in the encoder; softmax over tokens. ViT-B 83.2, linear 56.7 (layer 9)."],
  ["SimMIM", "Random 32 × 32-pixel masks at 0.6; mask tokens in the encoder (Swin needs the grid); one linear head to pixels; L1 on masked. Swin-B 84.0, SwinV2-H 87.1 on ImageNet-1k only. Best AvgDist ≈ 10–20 px."],
  ["MaskFeat", "Predict HOG (8 × 8 cells, 9 bins, L2 per cell, per RGB channel) of 40% block-masked patches. ViT-B 300 ep: pixels 82.5, dVAE 82.8, HOG 83.6, DINO features 84.0. No external model."],
  ["Feature targets", "data2vec: EMA teacher, mean of top-6 layer-normed blocks, smooth L1, 60% masking, ViT-B 84.2. iBOT: patch-level DINO over 8,192 prototypes (online tokenizer), linear 79.5 (B). EVA, BEiT v2: CLIP features → language supervision."],
  ["I-JEPA", "Context block (85–100%) → context encoder; 4 target blocks (15–20%) from an EMA target encoder on the full image; narrow predictor (width 384); L2 in representation space. ViT-H/14 linear 79.3% in < 1,200 GPU-h. Pixel targets: 1% probe 66.9 → 40.7."],
  ["AIM", "Autoregressive next-patch prediction in raster order, normalized pixels, prefix attention, 12-block MLP head; 0.6–7B on DFN-2B+. Attentive probe ImageNet 82.4% (84.0% from layer 20); loss tracks downstream accuracy."],
  ["Why weak linear probes", "Squared error keeps high-variance pixel directions (PCA view), no augmentation invariance, best features in middle layers. Fixes: fine-tune 1 block (73.5 → 81.0), attentive probe, hybrids (iBOT, DINOv2), feature targets."]
];

/* ================= questions ================= */
const QS = [
  { id: "ratio", type: "single", diff: 1,
    stem: "<p>BERT masks 15% of words. Why does MAE mask 75% of image patches?</p>",
    options: [
      ["Images have more tokens than sentences, so 75% keeps the same number of masked tokens", "The count is not the point: 15% of 196 patches is still 29 targets per image. What matters is how hard each one is."],
      ["Images are highly redundant: at low ratios a hidden patch can be filled by interpolating its visible neighbours, which needs no understanding", "Correct. At 15% about half the hidden patches are surrounded on all sides; at 75% almost none are, so the model must use distant context."],
      ["A higher ratio is needed because pixel targets are noisier than word targets", "Noise in targets is not the reason; MAE also masks 75% when predicting dVAE tokens in its ablation."],
      ["75% was chosen only to make training 3× faster; accuracy is the same at 15%", "Speed is a welcome side effect, but MAE's probe drops from 73.5% at 75% to 54.6% at 10%, and fine-tuning from 84.9% to 83.2%."]
    ], correct: [1],
    explain: "<p>MAE figure 5 (ViT-L): linear probe 54.6% at 10%, 67.0% at 40%, 73.5% at 75%; fine-tuning 83.2%, 84.7%, 84.9%.</p>" },
  { id: "vis", type: "numeric", diff: 1,
    stem: "<p>MAE with a ViT-B/16 at 224 × 224 pixels and a masking ratio of 75%. How many <b>patch</b> tokens does the encoder process per image (not counting [CLS])?</p>",
    answer: 49, tol: 0, unit: "tokens",
    mistakes: { 147: "That is the number of masked patches; MAE's encoder never sees them.", 196: "That is all patches. A full-length encoder (BEiT, SimMIM) processes 196; MAE only the visible quarter.", 50: "50 includes the [CLS] token; the question asks for patch tokens only.", 197: "197 is all patches plus [CLS]: the full-length encoder." },
    explain: "<p>224/16 = 14, so 196 patches; 25% visible = 49. With [CLS], 50 tokens. The decoder then processes all 197.</p>" },
  { id: "enc", type: "single", diff: 1,
    stem: "<p>What does MAE's encoder do with the masked patches?</p>",
    options: [
      ["Replaces them with a learned [MASK] embedding, as BERT does", "That is BEiT and SimMIM. MAE's table 1c tried it: 84.2% fine-tuning and 59.6% linear, at 3.3× the FLOPs."],
      ["Replaces them with zeros", "Zeros would still be processed, cost the same as mask tokens, and be a value never seen at test time."],
      ["Removes them from the sequence; only the visible patches (with their position embeddings) go through the encoder", "Correct. Mask tokens are inserted only in the decoder."],
      ["Replaces them with random other patches", "That is part of BERT's 80/10/10 corruption, which ViT's masked patch prediction copied; MAE does not."]
    ], correct: [2],
    explain: "<p>Dropping masked tokens is both the speed-up (encoder on 25% of tokens) and an accuracy gain: the encoder never sees an input type that does not exist at test time.</p>" },
  { id: "ablate", type: "multi", diff: 2,
    stem: "<p>Which statements are supported by MAE's ablations (table 1, ViT-L)? Select all that apply.</p>",
    options: [
      ["Decoder depth barely changes fine-tuning accuracy but strongly changes the linear probe", "Correct. 1 block: 84.8 / 65.5; 8 blocks: 84.9 / 73.5."],
      ["Normalizing each target patch by its mean and standard deviation improves accuracy", "Correct. 84.9 → 85.4 fine-tuned, 73.5 → 73.9 linear."],
      ["Adding colour jitter to the crops improves the features, as in contrastive learning", "Wrong. Colour jitter lowered both: 84.3 / 71.9 against 84.9 / 73.5 with crops alone."],
      ["Block masking at 75% beats random masking at 75%", "Wrong. Block 75%: 82.8 / 63.9; random 75%: 84.9 / 73.5. At 75%, blocks hide whole objects."],
      ["Putting mask tokens into the encoder lowers the linear probe by about 14 points", "Correct. 59.6% against 73.5%."]
    ], correct: [0, 1, 4],
    explain: "<p>The pattern: what matters for frozen features (decoder depth, mask tokens) can be invisible after fine-tuning.</p>" },
  { id: "nb", type: "numeric", diff: 2,
    stem: "<p>Patches are masked independently at random with probability 0.15. For a patch away from the border, what is the probability that, given it is masked, all four of its neighbours (up, down, left, right) are visible? Give a decimal to two places.</p>",
    answer: 0.52, tol: 0.01, unit: "",
    mistakes: { 0.85: "That is one neighbour. All four must be visible: multiply four independent probabilities.", 0: "Not zero: each neighbour is visible with probability 0.85.", 0.0005: "That is the probability that all four are masked (0.15⁴).", 0.0039: "That is 0.25⁴, the answer at 75% masking." },
    explain: "<p>0.85⁴ = 0.522. At 75% the same number is 0.25⁴ ≈ 0.004. (With exact sampling without replacement the numbers barely change.) The widget measured 57% over ten masks at 15%, because border patches have fewer neighbours to be visible.</p>" },
  { id: "simmim", type: "single", diff: 2,
    stem: "<p>SimMIM, published the same week as MAE, keeps mask tokens in the encoder and pays the full encoder cost. Why?</p>",
    options: [
      ["Its authors had not thought of dropping tokens", "Unlikely, and not the reason given: dropping tokens is incompatible with their main backbone."],
      ["Swin's windowed attention and patch merging need a dense grid of tokens, which removing 60% of them would break", "Correct. MAE's trick needs a plain ViT; hierarchical models need either mask tokens (SimMIM), sparse operations (FCMAE, SparK) or a redesign (Hiera)."],
      ["Mask tokens give higher accuracy than dropping tokens for every architecture", "MAE showed the opposite for ViT-L (84.9% vs 84.2% fine-tuned)."],
      ["A linear head can only predict pixels if the encoder sees mask tokens, and SimMIM wanted a linear head for speed", "This is a consequence, not the cause: with mask tokens in the encoder, a linear head suffices. The cause is the Swin backbone."]
    ], correct: [1],
    explain: "<p>SimMIM's encoder processes the mask tokens through all its layers, so a single linear layer can map each to pixels; MAE's encoder never sees them, so it needs a decoder.</p>" },
  { id: "losscode", type: "code", diff: 2,
    stem: "<p>A teammate's MAE loss. <code>pred</code>, <code>target</code>: (B, 196, 768); <code>mask</code>: (B, 196), 1 for masked patches.</p><pre><code>mean = target.mean(dim=-1, keepdim=True)\nvar = target.var(dim=-1, keepdim=True)\ntarget = (target - mean) / (var + 1e-6) ** 0.5\nloss = ((pred - target) ** 2).mean()</code></pre><p>What is wrong, compared with MAE?</p>",
    options: [
      ["The normalization should be over the batch dimension, not over each patch", "MAE normalizes each patch over its own 768 values: dim = -1 is right."],
      ["The loss averages over all 196 patches, visible ones included; MAE averages only over masked patches", "Correct. It should be <code>loss = (((pred - target) ** 2).mean(-1) * mask).sum() / mask.sum()</code>. The visible terms are solved by copying."],
      ["The epsilon should be added after the square root", "Either placement is a numerical detail; MAE adds it to the variance as here."],
      ["Normalized targets cannot be used with a squared-error loss", "They can and are: MAE's default is exactly MSE on normalized pixels."]
    ], correct: [1],
    explain: "<p>MAE reports about 0.5% lower accuracy when the loss covers all pixels; SimMIM 82.8% against 81.7%. M1 explains why: the visible terms reward copying.</p>" },
  { id: "beit", type: "single", diff: 1,
    stem: "<p>What does BEiT predict at each masked position?</p>",
    options: [
      ["The 768 raw pixel values of the patch", "That is SimMIM or MAE without normalization. BEiT's ablation found pixel regression worse at its 40% ratio (81.04% vs 82.86%)."],
      ["The id of the patch's visual token from a frozen DALL-E dVAE, with a softmax over 8,192 classes", "Correct."],
      ["A HOG descriptor of the patch", "That is MaskFeat."],
      ["The EMA teacher's feature at that patch", "That is data2vec (regression) or iBOT (prototype distribution)."]
    ], correct: [1],
    explain: "<p>BEiT turned images into BERT's setting: a fixed vocabulary and a cross-entropy over it, with about 40% block masking.</p>" },
  { id: "chron", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["Context encoders (inpainting with a CNN)", "BEiT", "MAE", "data2vec", "I-JEPA", "AIM"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>Context encoders 2016; BEiT June 2021; MAE November 2021; data2vec February 2022; I-JEPA January 2023; AIM January 2024.</p>" },
  { id: "partial", type: "single", diff: 3,
    stem: "<p>MAE ViT-L: 84.9% fine-tuned, 73.5% linear probe, 81.0% when only the last Transformer block is fine-tuned. What is the best reading?</p>",
    options: [
      ["The features are poor, and only full fine-tuning can repair them", "One block, a small fraction of the parameters, recovers most of the gap, so the information is there."],
      ["The features contain the class information, but not in a linearly separable form; a little non-linear processing exposes it", "Correct. MAE's paper argues exactly this, and suggests linear probing undersells such models."],
      ["The linear probe was badly tuned", "MAE tuned it (with BatchNorm on the features); other papers report similar numbers (I-JEPA's table: 76.0%)."],
      ["The last block contains the decoder, which is why fine-tuning it helps", "The decoder is discarded; the last block is the encoder's."]
    ], correct: [1],
    explain: "<p>Reconstruction keeps rich but entangled features (M5); contrastive and DINO-style losses ask for linear separability directly through their invariance objectives.</p>" },
  { id: "extsup", type: "multi", diff: 3,
    stem: "<p>A paper reports \"self-supervised masked image modeling on ImageNet-1k\". Which targets bring in information from data or models beyond those ImageNet-1k images? Select all that apply.</p>",
    options: [
      ["Regressing CLIP image features (EVA)", "Correct. CLIP was trained on 400 M image–text pairs: language supervision."],
      ["Predicting tokens of a VQ-KD tokenizer distilled from CLIP (BEiT v2)", "Correct. The codes were trained to reconstruct CLIP features."],
      ["Predicting tokens of DALL-E's dVAE (BEiT)", "Correct. No labels, but the tokenizer was trained on DALL-E's 250 M web images; MAE's table lists BEiT as IN1K + DALL-E."],
      ["Predicting HOG features (MaskFeat)", "Wrong. HOG is a fixed formula, computed from the image itself."],
      ["Regressing an EMA teacher's averaged layers (data2vec)", "Wrong. The teacher is a moving average of the student trained on the same images."]
    ], correct: [0, 1, 2],
    explain: "<p>Compare methods at equal supervision: a CLIP-distilled target adds language supervision, a pretrained tokenizer adds data and compute.</p>" },
  { id: "ceil", type: "numeric", diff: 3,
    stem: "<p>For ViT-L/16 at 224 px, a full-length encoder costs 61.6 GMACs and MAE's 8 × 512 decoder 5.4 GMACs. As the masking ratio approaches 100%, what speedup over \"full-length encoder + same decoder\" does MAE approach? One decimal.</p>",
    answer: 12.4, tol: 0.3, unit: "×",
    mistakes: { 11.4: "61.6 / 5.4 forgets that the baseline also runs the decoder: (61.6 + 5.4) / 5.4.", 4: "1/(1 − r) at r = 0.75 counts only the encoder's linear part at 75%; the question asks for the limit.", 3.24: "That is the speedup at 75%, not the ceiling." },
    explain: "<p>The encoder cost goes to zero, the decoder's stays: (61.6 + 5.4) / 5.4 ≈ 12.4. With ViT-B (17.6 G) the same decoder caps the speedup at about 4.3.</p>" },
  { id: "jepacol", type: "single", diff: 3,
    stem: "<p>MAE needs no mechanism against representation collapse. I-JEPA does. What prevents it in I-JEPA?</p>",
    options: [
      ["Negative pairs from other images in the batch", "I-JEPA uses no negatives; that is lesson 11.2's family."],
      ["The asymmetry between a gradient-trained context encoder with a predictor, and a target encoder updated only by EMA, as in BYOL", "Correct. The target is a learned representation, so a constant would minimize the loss; the EMA target and predictor prevent it in practice, without a guarantee (LeJEPA's SIGReg adds one, lesson 11.3)."],
      ["Predicting pixels as an auxiliary loss", "I-JEPA predicts no pixels at all; its table 7 shows pixel targets are much worse."],
      ["Per-patch normalization of the targets", "That is MAE's target normalization; it does not apply to learned targets."]
    ], correct: [1],
    explain: "<p>On the module's first thread: a fixed target (pixels) cannot collapse; a learned target (features) can, so the BYOL-style asymmetry returns.</p>" },
  { id: "decdepth", type: "single", diff: 2,
    stem: "<p>Why does a deeper MAE decoder (8 blocks rather than 1) raise the encoder's linear-probe accuracy from 65.5% to 73.5%?</p>",
    options: [
      ["The decoder's weights are kept and used by the probe", "The decoder is discarded after pretraining; the probe reads the encoder only."],
      ["A deeper decoder takes over the low-level pixel specialization, so the encoder's last layers can stay more abstract", "Correct. With a 1-block decoder the encoder's last blocks must act as a pixel decoder, and those are the layers the probe reads."],
      ["A deeper decoder makes pretraining cheaper, so more epochs fit", "It makes it more expensive, and both runs had the same 800 epochs."],
      ["A deeper decoder sees more visible patches", "The decoder always sees all tokens; the encoder sees the visible ones, independent of decoder depth."]
    ], correct: [1],
    explain: "<p>Fine-tuning hardly changes (84.8% vs 84.9%) because fine-tuning re-trains the last layers anyway.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "maedino", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare MAE, DINO(v2)-style and I-JEPA pretraining: what each objective makes the encoder keep, how their frozen and fine-tuned results differ, and which you would choose for (a) a frozen backbone serving retrieval and many light heads and (b) a fine-tuned instance-segmentation model on in-domain data.",
    model: `<p><b>MAE</b> reconstructs normalized pixels of 75% masked patches from the visible 25%. It keeps whatever is needed to redraw patches: local structure, colour, position. No invariance is asked for. Fine-tuned it is among the best (ViT-L 85.9%, ViTDet/SAM backbones, COCO +4 AP over supervised), frozen it is weak (ViT-L linear ≈ 76%). No collapse risk: the target is fixed.</p>
<p><b>DINO / DINOv2</b> make the image vector of two augmented views agree (plus, in DINOv2, iBOT's masked patch loss). They keep what survives the augmentations and drop colour, crop position and scale: features that are linearly separable (DINO ViT-B 78.2%, iBOT ViT-L 81.0%; DINOv2 much higher). Need anti-collapse machinery (EMA teacher, centering, sharpening) and augmentation design.</p>
<p><b>I-JEPA</b> predicts the target encoder's representations of large masked blocks from one context block: masked context like MAE, but in feature space, so unpredictable pixel detail does not count. No hand-crafted augmentations. Probe between the two (ViT-H/14 79.3%), at low compute (< 1,200 GPU-hours for ViT-H); collapse prevented by the EMA/predictor asymmetry.</p>
<p><b>Choice.</b> (a) Frozen, shared, retrieval: DINOv2-style (or a hybrid); k-NN and linear quality is what matters. (b) Fine-tuned instance segmentation with in-domain data: MAE-style pretraining (possibly continued on the domain) is a strong, simple default; DINOv2 initialization is also good, so compare both after fine-tuning on a validation split.</p>`,
    must: ["States each objective and what it keeps (pixels/context vs invariance vs features)", "Frozen vs fine-tuned difference with numbers or direction", "A justified choice for both scenarios"],
    nice: ["Collapse: none for MAE, EMA/centering for DINO, EMA+predictor for I-JEPA", "iBOT/DINOv2 as the hybrid"],
    senior: ["Says fine-tuning hides the differences, so evaluate the way the backbone will be used", "Mentions augmentation assumptions that may not hold in the domain"],
    flags: ["Claims MAE features are simply worse", "Ignores how the backbone will be deployed"],
    follow: ["Why do MAE's best linear features sit before the last layer?", "What would you try to raise MAE's frozen accuracy without full fine-tuning?", "Where does EVA fit in this comparison?"] },
  { id: "flops", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the compute of MAE's encoder and decoder as a function of the masking ratio r, compute the speedup for ViT-L/16 at 224 px with a 8 × 512 decoder at r = 0.75, and explain when the decoder limits the saving.",
    model: `<p>A block on \\(N\\) tokens of width \\(d\\) costs \\(12Nd^2 + 2N^2d\\) multiply-adds. Encoder on \\(N_v = (1-r)N_p + 1\\) tokens: \\(C_{enc} = N_v 3P^2 d + L(12N_vd^2 + 2N_v^2 d)\\): linear part ∝ (1−r), attention ∝ (1−r)². Decoder on all \\(N = N_p + 1\\) tokens: \\(C_{dec} = N_v d d' + L'(12Nd'^2 + 2N^2 d') + N_p d' 3P^2\\).</p>
<p>ViT-L (d = 1,024, L = 24, N_p = 196): \\(N_v = 50\\), \\(C_{enc}\\) = 15.3 G, \\(C_{dec}\\) = 5.4 G, total 20.6 G. Full-length encoder 61.6 G; with the same decoder 66.9 G. Speedup 3.24× (paper: 3.3× in FLOPs, 2.8× measured wall-clock; 3.7× with a 1-block decoder).</p>
<p>As r → 1 the speedup tends to \\((C_{full} + C_{dec})/C_{dec}\\) ≈ 12 for ViT-L. For ViT-B the same decoder (5.4 G) costs more than the encoder at 75% (4.3 G), so the saving is only 2.4×; a 1-block decoder brings it to 3.6×. The decoder's per-token cost must be small relative to the encoder's: 8 × 512 is 8% of ViT-L's per-token linear cost but 30% of ViT-B's.</p>`,
    must: ["Per-block cost formula", "Encoder on (1−r)N_p + 1 tokens, decoder on all tokens", "Numbers for ViT-L at 75% (≈ 15 + 5 G, ≈ 3.2×)"],
    nice: ["Attention part scales as (1−r)²", "Ceiling as r → 1"],
    senior: ["Points out the decoder dominates for small encoders", "Separates FLOPs from wall-clock (2.8× measured)"],
    flags: ["Says the speedup is 1/(1−r) = 4×", "Forgets the decoder"],
    follow: ["How does the picture change at 448 px?", "Why is the measured speedup below the FLOP ratio?", "What does SimMIM pay, and why does it accept it?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team pretrained a ViT-B with MAE on 5 million unlabelled factory images. Reconstructions look sharp and the pretraining loss is lower than a colleague's earlier run. But a linear probe for product type gives 35%, while public DINOv2 weights give 80%, and fine-tuned defect detection improved only slightly over ImageNet MAE weights. You find the loss averages over all patches, the decoder has 1 block, the ratio is 40%, and targets are raw pixels. What is going on, and what do you change?",
    model: `<p><b>Why the loss is low and the features weak.</b> The loss includes visible patches, which are copied, so it is lower without the model learning more (MAE: ≈ 0.5% worse; SimMIM 81.7 vs 82.8). At 40% random masking many hidden patches have visible neighbours: much of the task is interpolation (MAE probe: 67.0% at 40% vs 73.5% at 75% on ImageNet). Raw pixels make the loss chase brightness and contrast, which factory lighting changes a lot. A 1-block decoder leaves the pixel specialization in the encoder's last blocks: MAE's probe was 65.5% with 1 block vs 73.5% with 8. Sharp reconstructions are not evidence of good features.</p>
<p><b>Changes, one at a time, measured with a frozen probe and a low-shot fine-tune:</b></p>
<ol><li>Loss on masked patches only.</li><li>Ratio 75% (check the data's redundancy: very uniform images may need more).</li><li>Per-patch normalized pixels.</li><li>Decoder 8 × 512 if frozen features matter (≈ +5 G per image for ViT-B, so the speedup falls to ≈ 2.4×).</li><li>Start from ImageNet MAE weights and continue on factory data rather than from scratch.</li></ol>
<p><b>Expectations.</b> The linear probe of an MAE model will stay below DINOv2's; that is the objective, not a bug. If frozen product-type features are the goal, use DINOv2-style weights or a hybrid objective. For defect detection (local, dense), judge MAE after fine-tuning, and check that augmentation-free pretraining keeps the colour and texture cues defects depend on.</p>`,
    must: ["Identifies loss on visible patches as making the loss misleading", "Low ratio makes the task interpolation", "Proposes the MAE defaults (masked-only, 75%, normalized pixels)"],
    nice: ["Decoder depth vs linear probe", "Continue from public weights"],
    senior: ["Separates 'MAE probes are low by nature' from bugs", "Picks the evaluation that matches the use (probe vs fine-tune)"],
    flags: ["Uses reconstruction quality or pretraining loss to judge features", "Changes everything at once"],
    follow: ["How would you pick the ratio for this data without many runs?", "Would HOG targets help under varying factory lighting?", "How would you test whether DINOv2's augmentations destroy defect cues?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "A hospital network has 3 million unlabelled chest CT slices and radiographs and 8,000 labelled studies for five findings. Design the pretraining for a ViT backbone that will be fine-tuned for classification and segmentation: objective, masking, starting weights, compute, evaluation, and risks.",
    model: `<p><b>Objective.</b> MAE as the default: no augmentation invariances to design (colour/intensity and orientation carry meaning in medical images), a fixed target with no collapse risk, cheap per epoch because the encoder sees 25% of patches, and strong after fine-tuning for dense tasks. Consider a feature target or hybrid later if frozen features matter (iBOT/DINOv2-style), or I-JEPA if compute is tight.</p>
<p><b>Masking.</b> Start at 75% random; CT slices have large uniform regions (air, soft tissue), so test 75% vs 85–90% with a frozen probe; for 3-D volumes mask tubes or 3-D blocks so adjacent slices don't leak the answer (as VideoMAE does across frames). Normalized-pixel targets, but normalize intensities first (Hounsfield windowing).</p>
<p><b>Start.</b> Continue from ImageNet MAE weights (as RETFound did for retinal images) rather than from scratch; ViT-B or ViT-L depending on budget. Decoder 8 × 512 for ViT-L; lighter for ViT-B (it would cost more than the encoder).</p>
<p><b>Compute.</b> ViT-L at 224 px, 75%: ≈ 21 GMACs per image forward, ×3 for training ≈ 62 G; 3 M images × 400 epochs ≈ 7.4 × 10¹⁹ MACs; estimate GPU-days from measured throughput, not FLOPs.</p>
<p><b>Evaluation.</b> Frozen linear probe and k-NN on the five findings during pretraining (cheap tracking), low-shot fine-tuning (1%, 10% of labels), segmentation fine-tuning; compare with ImageNet MAE and DINOv2 starting points; split by patient and by site.</p>
<p><b>Risks.</b> Shortcuts in the data (scanner text, markers), site bias, privacy of pretraining data, licences of starting weights.</p>`,
    must: ["Chooses an objective with reasons tied to the domain", "Masking ratio and 3-D/slice leakage considered", "Evaluation with probe and low-shot fine-tuning, patient-level splits"],
    nice: ["Continue from public MAE weights", "Compute estimate from the MAC count"],
    senior: ["Intensity normalization and shortcuts specific to medical data", "Plans to compare against DINOv2-style weights rather than assuming"],
    flags: ["Uses colour/rotation augmentations as invariances without thought", "No held-out patients or sites"],
    follow: ["How would you mask 3-D volumes?", "When would you switch to a hybrid or feature target?", "How do you detect that pretraining has stopped helping?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "EVA reports 89.7% ImageNet top-1 from 'masked image modeling', and BEiT v2 beats MAE by about 2 points at ViT-B. A colleague concludes that masked image modeling has surpassed supervised and contrastive learning. Discuss what these results show and what they do not.",
    model: `<p><b>What they show.</b> Masked prediction is an efficient way to transfer knowledge into a ViT: regressing a strong teacher's features at masked positions works very well, scales to 1 B parameters (EVA: 29.6 M public images, 150 epochs), and gives excellent dense results (EVA: 64.2 box AP on COCO, 61.5 mIoU on ADE20K single-scale).</p>
<p><b>What they do not.</b> (1) The targets are CLIP features: OpenAI CLIP-L/14 for EVA, a CLIP-B/16-distilled tokenizer for BEiT v2. CLIP was trained on 400 M image–text pairs, so the pipeline contains language supervision and CLIP's compute. BEiT v2's own ablation: CLIP teacher 85.0 / 52.7 against DINO teacher 84.4 / 49.2 (ImageNet / ADE20K). (2) EVA's 89.7% used intermediate fine-tuning on ImageNet-21k labels and 560 px inputs. (3) Comparisons with MAE (ImageNet-1k pixels, no teacher) mix objective, data and supervision.</p>
<p><b>A fair claim.</b> "Masked feature prediction is an excellent distillation objective for ViTs." To credit masking itself, compare at equal supervision: pixel or HOG targets on the same images (MaskFeat table 2), or teacher features with the teacher's cost and data counted.</p>`,
    must: ["Identifies CLIP targets as language supervision", "Notes the intermediate ImageNet-21k fine-tuning", "Proposes an equal-supervision comparison"],
    nice: ["Cites BEiT v2's DINO vs CLIP teacher ablation", "Mentions dense-task strength"],
    senior: ["Reframes as distillation through masked prediction", "Counts teacher compute and data"],
    flags: ["Accepts the 89.7% as a pure self-supervised result", "Dismisses the results entirely"],
    follow: ["How would you design a fair comparison?", "Is predicting DINOv2 features 'self-supervised'?", "Why might masked prediction be a better distillation objective than matching the [CLS] output?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m11-l04",
  setup() {
    Mask.init(); Cost.init();
    if ($("#s114Tgt")) Tgt.init();
    Course.onTheme(() => { Mask.render(); Cost.render(); if ($("#s114Tgt")) Tgt.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
