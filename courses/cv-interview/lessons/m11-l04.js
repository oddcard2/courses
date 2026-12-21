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

window.__s114 = { Mask, Cost, Tgt };

/* ================= cheat sheet ================= */
const CARDS = [];
const QS = [];
const OES = [];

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
