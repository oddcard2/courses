/* Lesson 10.6 · CNNs strike back, and beyond attention */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
/* SVG text: colour and size go in an inline style, because the engine's svg.diag text rule overrides attributes */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a.weight) { st.push("font-weight:" + a.weight); delete a.weight; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (v) => v >= 1e12 ? (v / 1e12).toFixed(2) + " T" : v >= 1e9 ? (v / 1e9).toFixed(2) + " G" : v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : v >= 1e3 ? (v / 1e3).toFixed(1) + " K" : String(Math.round(v));
const sgn = (v, d) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d);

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

/* seeded uniform random numbers */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ================= the ConvNeXt roadmap (Liu et al. 2022, table 10) ================= */
const Rm = (function () {
  /* name, top-1 mean, seed sd, GFLOPs, group, reason */
  const S = [
    ["ResNet-50, torchvision", 76.13, 0, 4.09, "start", "The baseline: torchvision's ResNet-50 with its 90-epoch SGD recipe."],
    ["Modern training recipe", 78.82, 0.07, 4.09, "recipe", "300 epochs, AdamW, Mixup, CutMix, RandAugment, Random Erasing, stochastic depth, label smoothing. No architecture change (module 4)."],
    ["Stage ratio 3:3:9:3", 79.36, 0.07, 4.53, "macro", "Blocks per stage (3, 4, 6, 3) → (3, 3, 9, 3), Swin-T's 1:1:3:1: more compute at stride 16."],
    ["Patchify stem", 79.51, 0.18, 4.42, "macro", "A 4×4 stride-4 convolution replaces 7×7 stride-2 + max-pool: same stride, 118 M → 14.5 M multiply-adds."],
    ["Depthwise 3×3", 78.28, 0.08, 2.35, "resnext", "Spatial mixing per channel, as attention mixes positions per channel. FLOPs nearly halve and capacity falls."],
    ["Width 64 → 96", 80.50, 0.02, 5.27, "resnext", "Swin-T's widths (96, 192, 384, 768): the FLOPs saved by depthwise buy width."],
    ["Inverted bottleneck", 80.64, 0.03, 4.64, "block", "Narrow → 4× wide → narrow, like a transformer MLP. The downsampling shortcuts become narrow, so total FLOPs fall."],
    ["Depthwise layer moved up", 79.92, 0.08, 4.07, "block", "The spatial mixer runs first, on the narrow stream, as attention precedes the MLP. Cheaper, but −0.72 for now."],
    ["Kernel 5×5", 80.35, 0.08, 4.10, "block", "Larger kernels now cost little: 25 instead of 9 taps on 96 channels in stage 1."],
    ["Kernel 7×7", 80.57, 0.14, 4.15, "block", "Matches Swin's 7×7 windows. Tried but not kept: 9×9 80.57% (4.21 G), 11×11 80.47% (4.29 G)."],
    ["ReLU → GELU", 80.62, 0.14, 4.15, "micro", "No change on its own (+0.05, inside the seed spread); kept for its transformer pedigree."],
    ["One activation per block", 81.27, 0.06, 4.15, "micro", "One GELU, between the two 1×1 layers, as in a transformer MLP. The largest micro gain."],
    ["One norm per block", 81.41, 0.09, 4.15, "micro", "A single normalization before the 1×1 layers."],
    ["BatchNorm → LayerNorm", 81.47, 0.09, 4.46, "micro", "Works now that the block no longer leans on BN. The table lists +0.31 G here without comment."],
    ["Separate downsampling", 81.97, 0.06, 4.49, "macro", "2×2 stride-2 convolutions between stages, with LayerNorm to keep training stable. This is ConvNeXt-T."]
  ];
  const GROUP = { start: ["--muted", "baseline"], recipe: ["--hot", "recipe"], macro: ["--accent", "macro design"], resnext: ["--good", "ResNeXt-ify"], block: ["--good", "block design"], micro: ["--bad", "micro design"] };
  function render() {
    const k = +$("#s106RmK").value; $("#s106RmKOut").textContent = k;
    const sd = $("#s106RmSd").checked;
    const svg = $("#s106RmSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), sur = css("--surface"), hot = css("--hot");
    const X0 = 60, X1 = 660, n = S.length, sx = i => X0 + 16 + (X1 - X0 - 32) * i / (n - 1);
    const A0 = 18, A1 = 180, lo = 75.5, hi = 82.5, sy = v => A1 - (A1 - A0) * (v - lo) / (hi - lo);
    const F0 = 206, F1 = 286, fmax = 6, fy = v => F1 - (F1 - F0) * v / fmax;
    svgEl("rect", { x: X0, y: A0, width: X1 - X0, height: A1 - A0, fill: "none", stroke: line }, svg);
    svgEl("rect", { x: X0, y: F0, width: X1 - X0, height: F1 - F0, fill: "none", stroke: line }, svg);
    [76, 78, 80, 82].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, v + "%"); });
    [0, 2, 4, 6].forEach(v => { txt(svg, { x: X0 - 6, y: fy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, v + " G"); });
    txt(svg, { x: X0 + 6, y: A0 + 13, "font-size": 11, fill: mu }, "ImageNet-1k top-1");
    txt(svg, { x: X0 + 6, y: F0 + 13, "font-size": 11, fill: mu }, "GFLOPs");
    svgEl("line", { x1: X0, x2: X1, y1: sy(81.3), y2: sy(81.3), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X1 - 6, y: sy(81.3) - 5, "text-anchor": "end", "font-size": 11, fill: hot }, "Swin-T 81.3%");
    svgEl("line", { x1: X0, x2: X1, y1: fy(4.5), y2: fy(4.5), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X1 - 6, y: fy(4.5) - 4, "text-anchor": "end", "font-size": 11, fill: hot }, "Swin-T 4.5 G");
    const bw = (X1 - X0 - 32) / (n - 1) * 0.55;
    S.forEach((s, i) => { const c = css(GROUP[s[4]][0]), on = i <= k;
      svgEl("rect", { x: sx(i) - bw / 2, y: fy(s[3]), width: bw, height: F1 - fy(s[3]), fill: on ? c : sur, stroke: c, "stroke-width": 1, opacity: on ? 0.85 : 1 }, svg);
      txt(svg, { x: sx(i), y: F1 + 14, "text-anchor": "middle", "font-size": 11, fill: i === k ? ink : mu, weight: i === k ? 700 : 400 }, String(i)); });
    svgEl("path", { d: S.slice(0, k + 1).map((s, i) => (i ? "L" : "M") + sx(i).toFixed(1) + "," + sy(s[1]).toFixed(1)).join(""), fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    S.forEach((s, i) => { const c = css(GROUP[s[4]][0]), on = i <= k;
      if (sd && s[2] > 0 && on) svgEl("line", { x1: sx(i), x2: sx(i), y1: sy(s[1] - s[2]), y2: sy(s[1] + s[2]), stroke: ink, "stroke-width": 1.5 }, svg);
      svgEl("circle", { cx: sx(i), cy: sy(s[1]), r: i === k ? 6 : 4, fill: on ? c : sur, stroke: c, "stroke-width": 1.5 }, svg); });
    /* legend */
    let lx = X0; const ly = 322;
    [["--hot", "recipe"], ["--accent", "macro"], ["--good", "ResNeXt and block"], ["--bad", "micro"]].forEach(g => {
      svgEl("rect", { x: lx, y: ly - 9, width: 10, height: 10, fill: css(g[0]) }, svg);
      txt(svg, { x: lx + 14, y: ly, "font-size": 11, fill: mu }, g[1]); lx += 26 + g[1].length * 6.4; });
    txt(svg, { x: X1, y: ly, "text-anchor": "end", "font-size": 11, fill: mu }, "step number");
    const s = S[k], p = k ? S[k - 1] : s;
    $("#s106RmRes").innerHTML = resHTML([
      ["Step " + k + " · " + GROUP[s[4]][1], s[0], s[5]],
      ["ImageNet-1k top-1", s[1].toFixed(2) + "%" + (s[2] ? " ± " + s[2].toFixed(2) : ""), k ? sgn(s[1] - p[1], 2) + " points from step " + (k - 1) : "single reported run"],
      ["GFLOPs", s[3].toFixed(2) + " G", k ? sgn(s[3] - p[3], 2) + " G from step " + (k - 1) : "Swin-T: 4.50 G"],
      ["Recipe against design", k ? "+2.69 / " + sgn(s[1] - 78.82, 2) : "–", k ? "points from the recipe / from the design steps so far" : "no change applied"]
    ]);
    return s;
  }
  function init() { $("#s106RmK").addEventListener("input", render); $("#s106RmSd").addEventListener("change", render); render(); }
  return { init, render, S };
})();

/* ================= effective receptive field explorer ================= */
const Erf = (function () {
  const G = 129, C0 = 64;
  let mode = 0, P = null, info = null;
  const box = (k) => { const a = new Float64Array(k).fill(1 / k); return a; };
  const delta = () => new Float64Array([1]);
  function conv1(a, b) { const o = new Float64Array(a.length + b.length - 1); for (let i = 0; i < a.length; i++) { const ai = a[i]; if (!ai) continue; for (let j = 0; j < b.length; j++) o[i + j] += ai * b[j]; } return o; }
  /* layer kernel = sum_i w_i (u_i ⊗ u_i); its L-fold power expanded over the multinomial terms, each separable */
  function power2d(comps, L) {
    const m = comps.length, pw = comps.map(c => { const arr = [delta()]; for (let n = 1; n <= L; n++) arr.push(conv1(arr[n - 1], c[1])); return arr; });
    const out = new Float64Array(G * G);
    const lf = [0]; for (let i = 1; i <= L; i++) lf.push(lf[i - 1] + Math.log(i));
    const add = (counts) => {
      let lc = lf[L]; counts.forEach((c, i) => { lc += c * Math.log(comps[i][0]) - lf[c]; });
      const coef = Math.exp(lc);
      let q = pw[0][counts[0]]; for (let i = 1; i < m; i++) q = conv1(q, pw[i][counts[i]]);
      const off = C0 - (q.length - 1) / 2;
      for (let y = 0; y < q.length; y++) { const Y = y + off; if (Y < 0 || Y >= G) continue; const qy = coef * q[y]; if (!qy) continue;
        for (let x = 0; x < q.length; x++) { const X = x + off; if (X >= 0 && X < G) out[Y * G + X] += qy * q[x]; } }
    };
    if (m === 1) add([L]);
    else if (m === 2) for (let a = 0; a <= L; a++) add([a, L - a]);
    else for (let a = 0; a <= L; a++) for (let b = 0; a + b <= L; b++) add([a, b, L - a - b]);
    return out;
  }
  function stats(p) {
    let s = 0, v = 0; const row = new Float64Array(G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const w = p[y * G + x]; s += w; v += w * (x - C0) * (x - C0); row[x] += w; }
    let h = 0; for (; h <= C0; h++) { let m2 = 0; for (let y = C0 - h; y <= C0 + h; y++) for (let x = C0 - h; x <= C0 + h; x++) m2 += p[y * G + x]; if (m2 / s >= 0.95) break; }
    return { sd: Math.sqrt(v / s), h95: h };
  }
  function compute() {
    let L = +$("#s106ErfL").value; const k = +$("#s106ErfK").value, res = $("#s106ErfRes").checked, rep = $("#s106ErfRep").checked;
    $("#s106ErfK").disabled = mode !== 2; $("#s106ErfRep").disabled = mode !== 2; $("#s106ErfL").disabled = mode === 3; $("#s106ErfRes").disabled = mode === 3;
    if (mode === 3) { const p = new Float64Array(G * G).fill(1 / (G * G)); return { p, L: 1, Lreq: 1, trf: C0, label: "global attention, one layer" }; }
    const kk = mode === 0 ? 3 : mode === 1 ? 7 : k, r = (kk - 1) / 2;
    const Lmax = Math.max(1, Math.floor(C0 / r)), Lreq = L; L = Math.min(L, Lmax);
    let comps = [];
    const big = [1, box(kk)];
    if (mode === 2 && rep) { comps = [[0.5, box(kk)], [0.5, box(5)]]; } else comps = [big];
    if (res) { comps = comps.map(c => [c[0] / 2, c[1]]); comps.unshift([0.5, delta()]); }
    return { p: power2d(comps, L), L, Lreq, Lmax, trf: L * r, kk, label: (mode === 2 ? kk + "×" + kk : kk + "×" + kk + " stack") };
  }
  function render() {
    const Lv = +$("#s106ErfL").value; $("#s106ErfLOut").textContent = Lv; $("#s106ErfKOut").textContent = $("#s106ErfK").value;
    info = compute(); P = info.p;
    const st = stats(P); info.st = st;
    /* canvas heat map */
    const cv = $("#s106ErfCv"), g = cv.getContext("2d"), d = g.createImageData(G, G);
    const bg = rgbOf("--sunk"), hot = rgbOf("--hot"), ink = rgbOf("--ink");
    let mx = 0; for (let i = 0; i < P.length; i++) mx = Math.max(mx, P[i]);
    for (let i = 0; i < G * G; i++) { const v = Math.sqrt(P[i] / mx); const o = 4 * i; for (let c = 0; c < 3; c++) d.data[o + c] = hot[c] * v + bg[c] * (1 - v); d.data[o + 3] = 255; }
    g.putImageData(d, 0, 0);
    if (mode !== 3) { g.strokeStyle = `rgb(${ink.join(",")})`; g.lineWidth = 1; g.setLineDash([3, 2]); const t = info.trf; g.strokeRect(C0 - t + 0.5, C0 - t + 0.5, 2 * t, 2 * t); g.setLineDash([]); }
    /* profile through the centre */
    const svg = $("#s106ErfSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), inkc = css("--ink"), hotc = css("--hot"), acc = css("--accent"), soft = css("--accent-soft");
    const X0 = 40, X1 = 390, Y0 = 16, Y1 = 186, sx = x => X0 + (X1 - X0) * (x + C0) / (2 * C0);
    let pm = 0; const prof = []; for (let x = 0; x < G; x++) { prof.push(P[C0 * G + x]); pm = Math.max(pm, P[C0 * G + x]); }
    const sy = v => Y1 - (Y1 - Y0) * v / pm;
    if (mode !== 3) svgEl("rect", { x: sx(-info.trf - 0.5), y: Y0, width: sx(info.trf + 0.5) - sx(-info.trf - 0.5), height: Y1 - Y0, fill: soft }, svg);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    [-st.h95, st.h95].forEach(h => svgEl("line", { x1: sx(h), x2: sx(h), y1: Y0, y2: Y1, stroke: hotc, "stroke-dasharray": "4 3", "stroke-width": 1.5 }, svg));
    svgEl("path", { d: prof.map((v, x) => (x ? "L" : "M") + sx(x - C0).toFixed(1) + "," + sy(v).toFixed(1)).join(""), fill: "none", stroke: inkc, "stroke-width": 2 }, svg);
    [-64, -32, 0, 32, 64].forEach(x => txt(svg, { x: sx(x), y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, String(x)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 31, "text-anchor": "middle", "font-size": 11, fill: mu }, "offset from the centre (cells)");
    txt(svg, { x: X0 + 5, y: Y0 + 13, "font-size": 11, fill: acc }, mode === 3 ? "whole map" : "theoretical field");
    txt(svg, { x: X1 - 5, y: Y0 + 13, "text-anchor": "end", "font-size": 11, fill: hotc }, "95% half-width");
    const cap = info.Lreq > info.L ? ` (capped at ${info.L} so the field fits the map)` : "";
    const trfT = mode === 3 ? "whole map" : `±${info.trf} cells`;
    $("#s106ErfRes").innerHTML = resHTML([
      ["Layers", mode === 3 ? "1" : info.L + cap, info.label],
      ["Theoretical field", trfT, mode === 3 ? "129 × 129 positions" : (2 * info.trf + 1) + " cells wide"],
      ["ERF standard deviation", st.sd.toFixed(2) + " cells", "per axis"],
      ["95% half-width", "±" + st.h95 + " cells", mode === 3 ? "uniform over the map" : (100 * Math.pow((2 * st.h95 + 1) / (2 * info.trf + 1), 2)).toFixed(0) + "% of the theoretical area"]
    ]);
    return { sd: st.sd, h95: st.h95, L: info.L, trf: info.trf };
  }
  function init() {
    segInit("s106ErfM", mode, v => { mode = v; const L = $("#s106ErfL"); L.value = mode === 0 ? 8 : mode === 1 ? 9 : 1; render(); });
    ["#s106ErfL", "#s106ErfK"].forEach(id => $(id).addEventListener("input", render));
    ["#s106ErfRes", "#s106ErfRep"].forEach(id => $(id).addEventListener("change", render));
    render();
  }
  return { init, render };
})();

/* ================= selective scan toy ================= */
const Sel = (function () {
  const T = 48, NTEST = 1000;
  let mode = 0, seq = 1, vals = null, test = null;
  const sp = x => x > 20 ? x : Math.log1p(Math.exp(x));
  const dFix = () => 0.01 * Math.pow(10, +$("#s106SelD").value / 40);
  function makeVals(seed) { const u = rngU(seed); return Array.from({ length: T }, () => 2 * u() - 1); }
  function makeTest() { const u = rngU(1); test = []; for (let n = 0; n < NTEST; n++) { const v = Array.from({ length: T }, () => 2 * u() - 1); test.push([v, Math.floor(u() * T)]); } }
  function deltas(p, d, s) { const out = new Float64Array(T); for (let t = 0; t < T; t++) out[t] = mode === 0 ? d : sp(s * (t === p ? 1 : 0) - 6); return out; }
  function weights(D) { const w = new Float64Array(T); let keep = 1; for (let t = T - 1; t >= 0; t--) { const g = 1 - Math.exp(-D[t]); w[t] = g * keep; keep *= 1 - g; } return w; }
  function meanErr(d, s) { if (!test) makeTest(); let e = 0; for (const [v, p] of test) { const w = weights(deltas(p, d, s)); let y = 0; for (let t = 0; t < T; t++) y += w[t] * v[t]; e += Math.abs(y - v[p]); } return e / NTEST; }
  function render() {
    if (!vals) vals = makeVals(1000 + seq);
    const d = dFix(), s = +$("#s106SelS").value, p = +$("#s106SelP").value;
    $("#s106SelDOut").textContent = d < 0.1 ? d.toFixed(3) : d.toFixed(2); $("#s106SelSOut").textContent = s; $("#s106SelPOut").textContent = p;
    $("#s106SelD").disabled = mode !== 0; $("#s106SelS").disabled = mode !== 1;
    const D = deltas(p, d, s), w = weights(D);
    let y = 0; for (let t = 0; t < T; t++) y += w[t] * vals[t];
    const svg = $("#s106SelSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), hot = css("--hot"), acc = css("--accent"), good = css("--good");
    const X0 = 70, X1 = 670, bw = (X1 - X0) / T, cx = t => X0 + bw * (t + 0.5);
    /* panel 1: token values */
    const A0 = 14, A1 = 94, am = (A0 + A1) / 2, ay = v => am - (A1 - A0) / 2 * v;
    svgEl("line", { x1: X0, x2: X1, y1: am, y2: am, stroke: line }, svg);
    txt(svg, { x: X0 - 6, y: am + 4, "text-anchor": "end", "font-size": 11, fill: mu }, "value");
    for (let t = 0; t < T; t++) { const v = vals[t], c = t === p ? hot : acc; svgEl("rect", { x: cx(t) - bw * 0.35, y: Math.min(am, ay(v)), width: bw * 0.7, height: Math.abs(ay(v) - am), fill: c, opacity: t === p ? 1 : 0.55 }, svg); }
    txt(svg, { x: cx(p), y: 11, "text-anchor": "middle", "font-size": 11, fill: hot, weight: 700 }, "mark");
    /* panel 2: Δ per token (log scale) */
    const B0 = 112, B1 = 162, lo = -3, hi = 1, by = v => B1 - (B1 - B0) * (Math.log10(Math.max(v, 1e-3)) - lo) / (hi - lo);
    svgEl("rect", { x: X0, y: B0, width: X1 - X0, height: B1 - B0, fill: "none", stroke: line }, svg);
    txt(svg, { x: X0 - 6, y: (B0 + B1) / 2 + 4, "text-anchor": "end", "font-size": 11, fill: mu }, "Δ (log)");
    txt(svg, { x: X0 + 4, y: B0 + 12, "font-size": 10, fill: mu }, "10");
    txt(svg, { x: X0 + 4, y: B1 - 3, "font-size": 10, fill: mu }, "0.001");
    for (let t = 0; t < T; t++) svgEl("circle", { cx: cx(t), cy: by(D[t]), r: t === p ? 4 : 2.5, fill: t === p ? hot : ink }, svg);
    /* panel 3: weight of each token in the final state */
    const C0 = 182, C1 = 270, cy = v => C1 - (C1 - C0) * Math.min(1, v);
    svgEl("rect", { x: X0, y: C0, width: X1 - X0, height: C1 - C0, fill: "none", stroke: line }, svg);
    txt(svg, { x: X0 - 6, y: (C0 + C1) / 2 + 4, "text-anchor": "end", "font-size": 11, fill: mu }, "weight");
    txt(svg, { x: X0 + 4, y: C0 + 12, "font-size": 10, fill: mu }, "1");
    for (let t = 0; t < T; t++) svgEl("rect", { x: cx(t) - bw * 0.35, y: cy(w[t]), width: bw * 0.7, height: C1 - cy(w[t]), fill: t === p ? hot : good }, svg);
    [0, 12, 24, 36, 47].forEach(t => txt(svg, { x: cx(t), y: C1 + 14, "text-anchor": "middle", "font-size": 11, fill: mu }, String(t)));
    txt(svg, { x: (X0 + X1) / 2, y: C1 + 28, "text-anchor": "middle", "font-size": 11, fill: mu }, "token position (the output is read after token 47)");
    const others = w.reduce((a, c) => a + c, 0) - w[p];
    const me = meanErr(d, s);
    $("#s106SelRes").innerHTML = resHTML([
      ["Target (marked value)", vals[p].toFixed(3), "position " + p],
      ["Output y after token 47", y.toFixed(3), "error " + Math.abs(y - vals[p]).toFixed(3)],
      ["Weight of the mark", w[p].toFixed(3), "all other tokens together: " + others.toFixed(3)],
      ["Mean error, 1,000 sequences", me.toFixed(3), "always answering 0 gives about 0.50"]
    ]);
    return { y, wp: w[p], others, me };
  }
  function init() {
    segInit("s106SelM", mode, v => { mode = v; render(); });
    ["#s106SelD", "#s106SelS", "#s106SelP"].forEach(id => $(id).addEventListener("input", render));
    $("#s106SelNew").addEventListener("click", () => { seq++; vals = makeVals(1000 + seq); render(); });
    render();
  }
  return { init, render, meanErr, setMode: v => { mode = v; } };
})();

/* ================= token mixers compared ================= */
const Tm = (function () {
  const ST = [[4, 96], [8, 192], [16, 384], [32, 768]];
  let st = 2;
  function compute(res, s) {
    const [stride, C] = ST[s], h = Math.ceil(res / stride), N = h * h, dh = 32, E = 2 * C, Ns = 16, R = Math.ceil(C / 16);
    const ssmM = (dirs) => N * (4 * C * C + 4 * E + dirs * (E * (R + 2 * Ns) + R * E + 3 * E * Ns) + 2 * E + 2 * E * C);
    const ssmP = (dirs) => 4 * C * C + 5 * E + dirs * (E * (R + 2 * Ns) + R * E + E + E * Ns + E) + 2 * E * C;
    const all = "all " + comma(N);
    const rows = [
      { name: "Global attention", macs: 4 * N * C * C + 2 * N * N * C, params: 4 * C * C + 4 * C, reach: all, size: "any*", col: "--bad" },
      { name: "Window attention 7×7", macs: 4 * N * C * C + 2 * 49 * N * C, params: 4 * C * C + 4 * C, reach: "7×7", size: "pad to 7", col: "--bad" },
      { name: "Linear attention", macs: 4 * N * C * C + 2 * N * C * dh, params: 4 * C * C + 4 * C, reach: all, size: "any", col: "--bad" },
      { name: "Mamba block, 1 scan", macs: ssmM(1), params: ssmP(1), reach: "earlier only", size: "any", col: "--hot" },
      { name: "Mamba block, 4 scans", macs: ssmM(4), params: ssmP(4), reach: all, size: "any", col: "--hot" },
      { name: "Token MLP (Mixer)", macs: 4 * N * N * C, params: 4 * N * N + 3 * N, reach: all, size: "fixed N", col: "--accent" },
      { name: "Depthwise 7×7", macs: 49 * N * C, params: 50 * C, reach: "7×7", size: "any", col: "--good" },
      { name: "Depthwise 31×31", macs: 961 * N * C, params: 962 * C, reach: "31×31", size: "any", col: "--good" },
      { name: "Pooling 3×3", macs: 9 * N * C, params: 0, reach: "3×3", size: "any", col: "--good" }
    ];
    return { h, N, C, rows };
  }
  function render() {
    const res = +$("#s106TmR").value; $("#s106TmROut").textContent = res;
    const R = compute(res, st);
    const svg = $("#s106TmSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 168, BW = 190, Y0 = 34, RH = 28, lo = 5, hi = 13;
    const sxv = v => BW * Math.max(0, Math.min(1, (Math.log10(Math.max(v, 1)) - lo) / (hi - lo)));
    txt(svg, { x: 8, y: 18, "font-size": 11, fill: mu }, "token mixer");
    txt(svg, { x: X0, y: 18, "font-size": 11, fill: mu }, "multiply-adds (log)");
    txt(svg, { x: X0 + BW + 6, y: 18, "font-size": 11, fill: mu }, "MACs");
    txt(svg, { x: X0 + BW + 72, y: 18, "font-size": 11, fill: mu }, "params");
    txt(svg, { x: X0 + BW + 134, y: 18, "font-size": 11, fill: mu }, "reach");
    txt(svg, { x: X0 + BW + 228, y: 18, "font-size": 11, fill: mu }, "input size");
    R.rows.forEach((r, i) => { const y = Y0 + i * RH;
      txt(svg, { x: 8, y: y + 12, "font-size": 11, fill: ink }, r.name);
      svgEl("rect", { x: X0, y, width: BW, height: 16, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: X0, y, width: sxv(r.macs), height: 16, fill: css(r.col), opacity: 0.8 }, svg);
      txt(svg, { x: X0 + BW + 6, y: y + 12, "font-size": 11, fill: ink }, big(r.macs));
      txt(svg, { x: X0 + BW + 72, y: y + 12, "font-size": 11, fill: ink }, big(r.params));
      txt(svg, { x: X0 + BW + 134, y: y + 12, "font-size": 11, fill: mu }, r.reach);
      txt(svg, { x: X0 + BW + 228, y: y + 12, "font-size": 11, fill: r.size === "fixed N" ? css("--bad") : mu }, r.size); });
    txt(svg, { x: 8, y: Y0 + 9 * RH + 6, "font-size": 10, fill: mu }, "* resize the position embeddings first. Log axis from 100 K to 10 T multiply-adds.");
    const att = R.rows[0].macs, dw = R.rows[6].macs;
    $("#s106TmRes").innerHTML = resHTML([
      ["Feature map", `${R.h} × ${R.h}`, `${comma(R.N)} tokens, C = ${R.C}`],
      ["Global attention ÷ depthwise 7×7", (att / dw).toFixed(0) + "×", "multiply-adds of the mixing layer alone"],
      ["Tokens ÷ 6C", (R.N / (6 * R.C)).toFixed(2), R.N > 6 * R.C ? "above 1: attention's N² term dominates (long sequence)" : "below 1: projections dominate (MambaOut's test)"],
      ["Mixer's token MLP", big(R.rows[5].params) + " params", "grows with N² and fits one input size only"]
    ]);
    return R;
  }
  function init() { segInit("s106TmS", st, v => { st = v; render(); }); $("#s106TmR").addEventListener("input", render); render(); }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Three confounders in early ViT-vs-CNN comparisons", "Recipe (ResNet-50: 75.3% to 80.4% across recipes), data (JFT-300M against ImageNet-1k) and compute/design details. Control them before crediting attention."],
  ["ConvNeXt roadmap in one line", "ResNet-50 76.1% → recipe 78.8% → stage ratio, patchify → depthwise + width 80.5% → inverted bottleneck, depthwise up, 7×7 80.6% → GELU, fewer activations and norms, LN, separate downsampling 82.0% (4.5 GFLOPs)."],
  ["ConvNeXt block", "7×7 depthwise → LayerNorm → Linear C→4C → GELU → Linear 4C→C → LayerScale (10⁻⁶) → drop path → + input. 8C² + 58C parameters."],
  ["Why ConvNeXt-T and Swin-T cost the same", "ConvNeXt block ≈ 8C² MACs per position, Swin block ≈ 12C²; 18 blocks against 12: 144C² each. 28.6 M / 4.46 G against 28.3 M / 4.49 G."],
  ["ConvNeXt V2", "FCMAE: masked autoencoding with sparse convolutions so the mask does not leak; GRN against feature collapse. V2-T 83.0% vs V1-T 82.1%."],
  ["Large kernels", "RepLKNet: 31×31 depthwise with a parallel 5×5 merged after training; helps dense tasks most. SLaK: 51×51 via two rectangular kernels and sparsity."],
  ["Effective receptive field", "Gaussian, width ∝ √L for L stacked layers while the theoretical field grows ∝ L. 3×3 × 32 layers: σ = 4.6 cells vs reach 32."],
  ["MetaFormer and PoolFormer", "Block = norm → token mixer → residual → norm → MLP → residual. With 3×3 pooling as the mixer: 82.1% (M36), beating DeiT-B with 35% fewer parameters."],
  ["MLP-Mixer", "Token MLP across patches (weights D_S × S, shared over channels) + channel MLP. 87.94% with JFT-300M, 76.44% on ImageNet-1k alone; fixed number of patches."],
  ["Linear attention", "sim = φ(q)ᵀφ(k), φ = elu + 1; compute φ(K)ᵀV once: O(Nd²) instead of O(N²d). Attention matrix rank ≤ d, so less sharp than softmax."],
  ["Mamba's selective scan", "h_t = exp(Δ_t A) h_{t−1} + Δ_t B_t x_t, y_t = C_t h_t, with Δ, B, C from the token. Input-dependent forgetting; no convolution form, so a hardware-aware parallel scan."],
  ["Visual Mamba and MambaOut", "Vim: bidirectional scans; VMamba: 4-route SS2D. MambaOut: drop the SSM → 82.7% (T), best on ImageNet; SSMs help where tokens > 6D (detection, segmentation)."]
];

/* ================= questions ================= */
const QS = [
  { id: "recipe", type: "numeric", diff: 1,
    stem: "<p>In the ConvNeXt roadmap (main text values), ResNet-50 goes from 76.1% with its original recipe to 78.8% with the modern recipe, and to 82.0% after all design changes. What percentage of the total gain came from the recipe alone?</p>",
    answer: 45.8, tol: 0.5, unit: "%",
    mistakes: { 2.7: "That is the gain in points; divide it by the total gain of 5.9 points.", 54.2: "That is the share of the design changes.", 3.3: "That is the ratio of accuracies, not of gains." },
    explain: "<p>2.7 of 5.9 points ≈ 45.8% (with the appendix values, 2.69 of 5.84 = 46.1%). Almost half of the improvement needed no architecture change, which is why recipe-matched baselines matter.</p>" },
  { id: "dw", type: "numeric", diff: 1,
    stem: "<p>A 7×7 depthwise convolution runs on a 14 × 14 map with 384 channels (stage 3 of ConvNeXt-T at 224 px). How many multiply-adds does it take (ignore the bias)?</p>",
    answer: 3687936, tol: 0.5, unit: "MACs",
    mistakes: { 1416167424: "That is a dense 7×7 convolution with 384 input and 384 output channels; depthwise has one 7×7 filter per channel.", 75264: "Multiply by the 49 kernel taps: each output value needs 49 multiply-adds.", 18816: "That is per position; multiply by the 196 positions." },
    explain: "<p>196 positions × 384 channels × 49 taps = 3,687,936, about 0.4% of a dense 7×7 convolution with 384 input and output channels (1.42 G).</p>" },
  { id: "mixfix", type: "single", diff: 1,
    stem: "<p>Why can MLP-Mixer not process a 384-pixel image with weights trained at 224 pixels, while ConvNeXt can?</p>",
    options: [
      ["It uses BatchNorm, whose statistics depend on the resolution.", "Mixer uses LayerNorm, and normalization is not the obstacle."],
      ["Its token-mixing MLP has weight matrices of shape D_S × S, so the number of patches S is fixed by the weights.", "Correct. 576 patches at 384 px do not fit matrices built for 196, and unlike ViT's position embeddings there is no principled way to resize them."],
      ["It has no position information at all.", "It does: the token MLP's weights are tied to positions, which is exactly why the size is fixed."],
      ["Its patch embedding only accepts 224 × 224 inputs.", "The patch embedding is a strided convolution that works at any size; the token MLP is the problem."]
    ], correct: [1],
    explain: "<p>Convolutions and attention share their weights across positions, so they accept any number of tokens. A token MLP has one weight per position pair.</p>" },
  { id: "pool", type: "single", diff: 1,
    stem: "<p>What did PoolFormer show?</p>",
    options: [
      ["That attention is required for competitive ImageNet accuracy.", "The opposite: it removed attention."],
      ["That with 3×3 average pooling as the token mixer in a transformer-style block, a model still reached 82.1% and beat DeiT-B, so the block structure carries much of the performance.", "Correct. PoolFormer-M36 beat DeiT-B by 0.3 points with 35% fewer parameters and 50% fewer multiply-adds."],
      ["That pooling must be global to work.", "It used local 3×3 pooling; the hierarchy and depth spread information further."],
      ["That the channel MLP can be removed.", "The channel MLP stays and holds almost all the parameters."]
    ], correct: [1],
    explain: "<p>PoolFormer isolates the MetaFormer skeleton: residuals, normalization, a wide channel MLP and a hierarchy. The mixer only has to spread information.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first arXiv version, earliest first.</p>",
    items: ["Linear attention (Transformers are RNNs)", "MLP-Mixer", "ConvNeXt", "Mamba", "MambaOut"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>June 2020 → May 2021 → January 2022 → December 2023 → May 2024.</p>" },
  { id: "dwwide", type: "single", diff: 2,
    stem: "<p>In the roadmap, making the 3×3 convolutions depthwise dropped top-1 from 79.5% to 78.3%, yet the authors kept the change. Why?</p>",
    options: [
      ["Because depthwise convolutions are faster on every GPU regardless of FLOPs.", "Depthwise convolutions are memory-bound and often run well below peak; speed was not the argument."],
      ["Because FLOPs fell from 4.42 to 2.35 G, and spending the saved budget on width (64 → 96 channels) gave 80.5%, more than the dense version reached.", "Correct. Depthwise plus 1×1 separates spatial and channel mixing, like attention plus MLP, and uses FLOPs more efficiently once the network is wider."],
      ["Because the paper evaluated at a higher resolution after this step.", "Resolution stayed at 224 px."],
      ["Because depthwise convolutions need no normalization.", "Normalization is unrelated to this step."]
    ], correct: [1],
    explain: "<p>Judge a change at equal budget, not in isolation: the drop bought FLOPs, and the FLOPs bought width.</p>" },
  { id: "fair", type: "multi", diff: 2,
    stem: "<p>You must choose between ConvNeXt-T and Swin-T as the backbone of a production instance segmenter. Which comparisons are fair? Select all that apply.</p>",
    options: [
      ["Same pretraining data, with a recipe tuned for each backbone", "Correct: RSB showed that the best recipe differs between architectures."],
      ["Same detector head, neck, schedule and input size", "Correct: otherwise the head or schedule could explain the gap."],
      ["Mean and spread over at least three seeds", "Correct: seed noise is about 0.1 points on ImageNet and larger on COCO."],
      ["Each backbone's best number taken from different papers", "Different frameworks, schedules and recipes confound the comparison."],
      ["Measured latency and memory on the target hardware", "Correct: equal FLOPs do not mean equal speed."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>The ConvNeXt paper itself compared both in the same Mask R-CNN and Cascade Mask R-CNN settings, which is why its COCO table is credible.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This ConvNeXt block trains much worse than expected in a deep network. What is wrong?</p><pre><code>def forward(self, x):            # x: B×C×H×W\n    y = self.dwconv(x)            # 7×7 depthwise\n    y = y.permute(0, 2, 3, 1)     # B×H×W×C\n    y = self.norm(y)              # LayerNorm(C)\n    y = self.pw1(y)               # Linear(C, 4C)\n    y = self.act(y)               # GELU\n    y = self.pw2(y)               # Linear(4C, C)\n    y = self.gamma * y            # LayerScale\n    y = y.permute(0, 3, 1, 2)\n    return self.drop_path(y)</code></pre>",
    options: [
      ["The permutes are in the wrong order.", "They are correct: LayerNorm over channels and Linear layers need channels last."],
      ["The residual connection is missing: it should return x + self.drop_path(y).", "Correct. Without the identity path, the near-zero LayerScale makes every block output almost zero, and a deep stack cannot pass the signal through."],
      ["LayerNorm should be BatchNorm.", "LayerNorm is ConvNeXt's choice and works with the rest of the block."],
      ["GELU should come after pw2.", "The single activation sits between the two Linear layers, as in a transformer MLP."]
    ], correct: [1],
    explain: "<p>With γ initialized to 10⁻⁶, the block is designed to start as the identity, x + ≈0. Dropping x turns it into ≈0.</p>" },
  { id: "s6", type: "multi", diff: 2,
    stem: "<p>In Mamba's selective SSM (S6), which quantities are computed from the current token? Select all that apply.</p>",
    options: [
      ["The step size Δ", "Correct: Δ_t = softplus(parameter + Linear(x_t)); it decides how much to forget and how much to read."],
      ["The input matrix B", "Correct: B_t = Linear(x_t)."],
      ["The output matrix C", "Correct: C_t = Linear(x_t)."],
      ["The state matrix A", "No: A is a fixed learned diagonal. Through Δ_t, the discretized Ā_t = exp(Δ_t A) still varies per token; the paper reports that making A itself selective performs similarly."],
      ["The state size n", "No: n (16 by default) is a fixed hyperparameter."]
    ], correct: [0, 1, 2],
    explain: "<p>Selection = Δ, B, C depend on the input. That breaks time invariance, so the convolution (FFT) form of S4 is no longer available.</p>" },
  { id: "scan4", type: "single", diff: 2,
    stem: "<p>Why does VMamba's SS2D scan the feature map along four routes?</p>",
    options: [
      ["To quadruple the number of parameters cheaply.", "Parameters are not the goal; the scans add cost."],
      ["Because a scan is causal and one-dimensional: one route lets a pixel see only what comes before it, and puts its vertical neighbours W steps away. Rows and columns, each forwards and backwards, give every pixel short paths and context from all four sides.", "Correct."],
      ["Because Mamba requires sequences of at least four times the image width.", "There is no such requirement."],
      ["To make the model translation-equivariant like a convolution.", "Scans are not translation-equivariant; that is not the reason."]
    ], correct: [1],
    explain: "<p>Vision Mamba solves the same problem with a forward and a backward scan over one flattened order.</p>" },
  { id: "erf", type: "numeric", diff: 3,
    stem: "<p>Model the effective receptive field of a stack of L uniform 3×3 convolutions as a Gaussian with per-axis standard deviation √(2L/3) cells, and that of one uniform k×k kernel as √(r(r+1)/3) with r = (k − 1)/2. How many 3×3 layers give the same standard deviation as one 31×31 kernel?</p>",
    answer: 120, tol: 1, unit: "layers",
    mistakes: { 15: "That matches the theoretical reach (15 cells per side), not the effective width; effective width grows only like √L.", 80: "80 is r(r+1)/3 for r = 15, the variance; set 2L/3 equal to it.", 30: "That doubles the theoretical reach; solve 2L/3 = 80." },
    explain: "<p>r = 15: variance 15·16/3 = 80. Set 2L/3 = 80, so L = 120. A 3×3 stack needs 8× more layers than its theoretical reach suggests: the √L law is why large kernels give effective reach cheaply.</p>" },
  { id: "rank", type: "single", diff: 3,
    stem: "<p>Linear attention with feature map φ: ℝ⁶⁴ → ℝ⁶⁴ runs on 3,136 tokens. What is the most the rank of its implicit 3,136 × 3,136 attention matrix can be, and why does that matter?</p>",
    options: [
      ["3,136, the same as softmax attention.", "The matrix is a product of 3,136 × 64 and 64 × 3,136 factors, so its rank is limited by 64."],
      ["64: it equals Φ_Q Φ_Kᵀ (rescaled per row), so it cannot express many different sharp, near one-hot attention patterns, which softmax's elementwise exponential can.", "Correct. Row normalization is a diagonal rescaling and does not raise the rank."],
      ["1, because all queries share the same sum Σ φ(k)vᵀ.", "The shared sum is a 64 × 64 matrix, and each query applies it with its own φ(q)."],
      ["32, half the feature dimension, because of the elu.", "elu + 1 is elementwise and keeps the dimension at 64."]
    ], correct: [1],
    explain: "<p>Linear cost and low rank are two sides of the same reordering: φ(Q)(φ(K)ᵀV) never forms the N × N matrix because it is a rank-m product.</p>" },
  { id: "ratio", type: "numeric", diff: 3,
    stem: "<p>Using MambaOut's FLOP model of a transformer block, 24D²L for the linear layers and 4DL² for attention, compute the ratio of the attention term to the linear term for ViT-S (D = 384) on a 512 × 512 image with 16-pixel patches.</p>",
    answer: 0.444, tol: 0.01, unit: "",
    mistakes: { 2.25: "That is the inverse ratio (linear over attention).", 0.085: "That uses 196 tokens; 512 px with 16-pixel patches gives 32 × 32 = 1,024 tokens.", 2.67: "Check the patch count: 512/16 = 32 per side, 1,024 tokens, and the ratio is L/(6D)." },
    explain: "<p>L = (512/16)² = 1,024. Ratio = 4DL²/(24D²L) = L/(6D) = 1,024/2,304 = 0.444. Below 1, so even at 512 px this is not a long sequence for ViT-S; at COCO's ~4,000 tokens it is (1.7).</p>" },
  { id: "noconv", type: "single", diff: 3,
    stem: "<p>S4 trains with a convolution computed by FFT. Why can Mamba's selective SSM not do the same?</p>",
    options: [
      ["Because its state is too large to fit an FFT.", "State size is not the obstacle; S4 has a state too."],
      ["Because with Δ, B, C depending on each token, the weight of token t in output T is C_T(∏ Ā_s)B̄_t over the tokens in between, which changes with content, so there is no single shared kernel to convolve with.", "Correct. Time-varying systems are not convolutions; Mamba uses a parallel scan instead."],
      ["Because FFTs do not run on GPUs.", "They do; S4 relied on them."],
      ["Because Mamba uses a nonlinear recurrence.", "The recurrence is still linear in h; it is time-varying, not nonlinear."]
    ], correct: [1],
    explain: "<p>Selection trades the FFT for content-dependent memory. The scan keeps the cost linear in the sequence length: O(LDn) work and O(log L) depth when parallelized.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "convnext", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Walk me through how ConvNeXt was derived from ResNet-50. What do its results imply about why ViTs had looked better than ConvNets?",
    model: `<ul>
<li><b>Recipe first:</b> the transformer-era recipe (300 epochs, AdamW, Mixup, CutMix, RandAugment, Random Erasing, stochastic depth, label smoothing) lifted ResNet-50 from 76.1% to 78.8% with no architecture change, about 46% of the total gain.</li>
<li><b>Macro design:</b> stage ratio (3, 3, 9, 3), as Swin-T's 1:1:3:1; a patchify stem (4×4, stride 4).</li>
<li><b>ResNeXt-ify:</b> depthwise 3×3 (−1.2 points, FLOPs 4.42 → 2.35 G), then width 64 → 96 (80.5%): spend the saved FLOPs on width.</li>
<li><b>Block:</b> inverted bottleneck (narrow → 4× → narrow); depthwise layer moved up onto the narrow stream (−0.7, but makes large kernels cheap); 7×7 kernel (80.6%), saturating beyond 7.</li>
<li><b>Micro:</b> GELU (no change), one activation (+0.65) and one norm per block, LayerNorm instead of BatchNorm, separate 2×2 downsampling layers with norms (82.0%).</li>
<li><b>Result:</b> ConvNeXt-T 82.1% vs Swin-T 81.3% at 4.5 GFLOPs; equal or better on COCO (Mask R-CNN 46.2 vs 46.0 AP<sup>box</sup>) and ADE20K (46.7 vs 45.8 mIoU), and faster on GPUs.</li>
<li><b>Implication:</b> much of the apparent advantage of ViTs came from the recipe and from macro and micro design choices that a ConvNet can adopt; attention itself was not required at this scale.</li>
</ul>`,
    must: ["Separates the recipe's contribution from the design changes", "Names the main design steps in order", "States the implication for ViT-vs-CNN claims"],
    nice: ["Gives accuracy and FLOPs numbers", "Mentions dense-task results and throughput"],
    senior: ["Explains why individual steps were kept despite temporary drops (budget trade-offs) and notes seed noise"],
    flags: ["Says ConvNeXt uses attention", "Ignores the recipe", "Treats each step as independent of the ones before"],
    follow: ["Why did moving the depthwise layer up cost accuracy, and why keep it?", "Why did LayerNorm work only at the end?", "What did ConvNeXt V2 add, and why did masked pretraining need sparse convolutions?"] },
  { id: "ssm", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the discrete recurrence of a state-space layer from h'(t) = Ah(t) + Bx(t), and explain what Mamba's selection changes, why it cannot be trained as a convolution, and what the scan costs.",
    model: `<ul>
<li><b>Zero-order hold:</b> hold x constant over a step Δ; solve the linear ODE: h(t+Δ) = e^{ΔA}h(t) + ∫₀^Δ e^{(Δ−τ)A}dτ·Bx = Āh + B̄x with Ā = exp(ΔA), B̄ = (ΔA)⁻¹(exp(ΔA) − I)ΔB ≈ ΔB for small Δ.</li>
<li><b>Recurrence:</b> h_t = Āh_{t−1} + B̄x_t, y_t = Ch_t. Diagonal A with negative entries: each state element decays at its own rate.</li>
<li><b>LTI case (S4):</b> unrolled, y_T = Σ_t CĀ^{T−t}B̄x_t: a convolution with kernel (CB̄, CĀB̄, …), trainable by FFT, run as a recurrence at inference.</li>
<li><b>Selection (Mamba):</b> Δ_t, B_t, C_t computed from x_t. Token t's weight becomes C_T(∏_{s>t}Ā_s)B̄_t: content-dependent, so no shared kernel and no FFT.</li>
<li><b>Gate view:</b> with n = 1, A = −1, B = C = 1: h_t = (1 − g_t)h_{t−1} + g_tx_t, g_t = σ(z_t) when Δ_t = softplus(z_t): an RNN gate.</li>
<li><b>Cost:</b> O(LDn) work; each step is an affine map, composition is associative, so a parallel scan has O(log L) depth. Mamba keeps the (L, D, n) states in SRAM and recomputes them in the backward pass.</li>
</ul>`,
    must: ["Correct ZOH formulas with the integral step", "Explains which parameters become input-dependent and why that breaks the convolution form", "Gives the linear cost of the scan"],
    nice: ["The gate special case", "The associative operator for the parallel scan"],
    senior: ["Connects to linear attention as a recurrence without decay, and to MambaOut's view of when SSMs pay off in vision"],
    flags: ["Claims Mamba is quadratic or uses attention", "Says the recurrence is nonlinear", "Cannot explain why selection helps"],
    follow: ["Why is A kept negative, and how is that enforced?", "How do Vision Mamba and VMamba handle the 2D grid?", "When would you expect an SSM backbone to beat ConvNeXt?"] },
  { id: "mixers", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare token mixers for a vision backbone: global attention, window attention, depthwise convolution (small and large), pooling, token-mixing MLP, linear attention and selective state-space scans. Cover cost, reach, content dependence and practical constraints.",
    model: `<ul>
<li><b>Global attention:</b> O(N²C) mixing plus 4NC² projections; global, content-dependent; any size after resizing position embeddings; dominates cost above N ≈ 6C.</li>
<li><b>Window attention:</b> O(NM²C); local per layer, content-dependent; shifts or global blocks for long range; input padded to multiples of the window (10.5).</li>
<li><b>Depthwise convolution:</b> O(Nk²C); static, translation-equivariant, any size; 7×7 is cheap, 31×31 gives large effective reach for dense tasks; memory-bound.</li>
<li><b>Pooling:</b> no parameters; PoolFormer shows the skeleton carries most of the accuracy.</li>
<li><b>Token MLP:</b> global, static, position-specific; parameters ∝ N²; fixed input size; data-hungry.</li>
<li><b>Linear attention:</b> O(NCd) via φ(K)ᵀV; global and content-dependent but rank ≤ d, less sharp; pays off only at high resolution.</li>
<li><b>Selective SSM:</b> O(N) scan with input-dependent forgetting; needs scan orders for 2D (bidirectional, four routes); custom kernels; MambaOut: unnecessary for ImageNet classification, useful at long sequence lengths.</li>
<li><b>Choice:</b> by resolution (tokens against 6C), hardware support, input-size variability, available weights.</li>
</ul>`,
    must: ["Cost of each mixer", "Reach in one layer and content dependence", "At least two practical constraints (fixed size, scan order, runtime support)"],
    nice: ["MetaFormer framing", "Numbers at a concrete resolution"],
    senior: ["Explains when linear-time mixers actually pay off (projections dominate at low resolution)"],
    flags: ["Claims one mixer always wins", "Ignores input-size constraints", "Equates FLOPs with latency"],
    follow: ["Which mixer would you use in stage 1 of a 1,024-pixel segmenter, and why?", "Why does linear attention trail softmax attention in vision?", "What does the √L law say about stacking small kernels?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team ports a ConvNeXt-T classifier to a mobile NPU. On the server it was faster than Swin-T, but on the phone it is 5× slower than the MobileNetV3 model it replaces, and the team says 'the FLOPs only went up 20×, so something is broken'. Investigate.",
    model: `<ul>
<li><b>First, the budget:</b> ConvNeXt-T is about 4.5 GFLOPs against roughly 0.22 for MobileNetV3-Large; a 5× slowdown for 20× the FLOPs is not a bug by itself, but the per-layer profile should be checked.</li>
<li><b>Op support:</b> 7×7 depthwise convolutions, LayerNorm over channels and GELU may be unsupported or slow on the NPU and fall back to the CPU; check the runtime's operator coverage and the delegate's partition log.</li>
<li><b>Layout:</b> the channels-last permutes around LayerNorm add transposes; depthwise layers are memory-bound.</li>
<li><b>Profile per layer on the device</b>, not FLOPs in Python; look for CPU fallbacks and copies between NPU and CPU.</li>
<li><b>Fixes:</b> BatchNorm (foldable into the convolution) instead of LayerNorm, ReLU or hard-swish instead of GELU, 3×3 or 5×5 depthwise kernels, INT8 quantization with calibration, or a mobile hybrid designed for the target (10.2); re-validate accuracy after each substitution.</li>
</ul>`,
    must: ["Checks operator support and CPU fallback", "Profiles per layer on the device", "Questions the FLOPs comparison"],
    nice: ["Specific substitutions with their trade-offs", "Quantization"],
    senior: ["Chooses the backbone for the target hardware from the start and re-validates accuracy after changes"],
    flags: ["Trusts FLOPs as latency", "Blames the NPU without profiling"],
    follow: ["Why can BatchNorm be folded but LayerNorm cannot?", "How would you decide between ConvNeXt-style blocks and a mobile hybrid?", "What accuracy loss would you accept for 3× speed?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "You are choosing a backbone family for a company-wide vision platform (classification, detection, segmentation and retrieval) for the next three years, serving both cloud GPUs and edge devices. ConvNets, ViTs, hierarchical transformers or newer mixers: how do you decide?",
    model: `<ul>
<li><b>Requirements:</b> tasks and resolutions, latency budgets per target, data volume and labels, the need for foundation-model features (zero-shot, retrieval).</li>
<li><b>Pretrained ecosystem:</b> strongest open weights per family (CLIP, SigLIP, DINOv2 and SAM encoders are ViTs; ConvNeXt has ImageNet-22k and CLIP-trained versions; most visual Mamba models only ImageNet), licences, tooling.</li>
<li><b>Fair internal benchmark:</b> same data, a tuned recipe per backbone, three seeds, the real downstream heads, at equal measured latency per target, plus robustness and calibration.</li>
<li><b>Deployment:</b> runtime support (TensorRT, ONNX, Core ML, NPUs), quantization behaviour, memory at high resolution; selective scans and large kernels need custom kernels.</li>
<li><b>Likely outcome:</b> a ViT family for cloud and foundation features, with a pyramid or windowed variant for dense tasks; ConvNeXt-style or efficient CNNs and hybrids for edge; keep a backbone abstraction so families can be swapped; track SSM and hybrid progress for high-resolution tasks.</li>
</ul>`,
    must: ["Requirements-driven criteria", "Pretrained ecosystem", "Benchmarks at equal measured latency"],
    nice: ["Different answers per deployment target", "A swappable backbone interface"],
    senior: ["Three-year view: migration cost, risk, when to revisit the decision"],
    flags: ["Chooses by ImageNet accuracy alone", "Ignores deployment", "Picks the newest mixer without evidence"],
    follow: ["How would you run the internal benchmark?", "What result would make you revisit the choice?", "How do you handle licences of pretrained weights?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l06",
  setup() {
    Rm.init(); Erf.init(); Sel.init(); Tm.init();
    Course.onTheme(() => { Rm.render(); Erf.render(); Sel.render(); Tm.render(); });
    window.__s106 = { Rm, Erf, Sel, Tm };
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
