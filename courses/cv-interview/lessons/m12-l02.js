/* Lesson 12.2 · Better contrastive objectives */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
/* SVG text: colours and sizes go in an inline style, because the engine's svg.diag text rule overrides fill attributes */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n, d = 0) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const sig = (u) => 1 / (1 + Math.exp(-u));
const softplus = (u) => u > 0 ? u + Math.log1p(Math.exp(-u)) : Math.log1p(Math.exp(u));   /* log(1 + e^u) */
/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { let spare = null; return () => { if (spare !== null) { const s = spare; spare = null; return s; } let a, b, r; do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0); const f = Math.sqrt(-2 * Math.log(r) / r); spare = b * f; return a * f; }; }

/* small number formatter: thousands with commas, small values with enough digits */
function fv(x) {
  const a = Math.abs(x);
  if (a >= 1000) return comma(x, 1);
  if (a >= 0.01 || a === 0) return x.toFixed(2);
  return x.toFixed(4);
}

/* ================= sigmoid loss explorer ================= */
const Sig = (function () {
  const st = { t: 10, b: -10, N: 32768, cp: 0, cn: 0 };
  let setPre = null;
  function rowStats(s) {
    const lp = s.t * s.cp + s.b, ln = s.t * s.cn + s.b;
    const Lp = softplus(-lp), Ln = (s.N - 1) * softplus(ln);
    const gp = sig(-lp), gn = (s.N - 1) * sig(ln);
    return { lp, ln, Lp, Ln, tot: Lp + Ln, share: Ln / (Lp + Ln), gp, gn };
  }
  /* bias that minimizes the row loss at the current scale and cosines: solve -sig(-(t cp + b)) + (N-1) sig(t cn + b) = 0 by bisection */
  function bestBias(s) {
    let lo = -60, hi = 60;
    for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2, f = -sig(-(s.t * s.cp + m)) + (s.N - 1) * sig(s.t * s.cn + m); if (f > 0) hi = m; else lo = m; }
    return (lo + hi) / 2;
  }
  function syncSliders() {
    $("#bcoSigT").value = Math.log10(st.t); $("#bcoSigB").value = st.b; $("#bcoSigN").value = Math.round(Math.log2(st.N));
    $("#bcoSigCp").value = st.cp; $("#bcoSigCn").value = st.cn;
  }
  function preset(v) {
    if (v === 0) Object.assign(st, { t: 10, b: -10, N: 32768, cp: 0, cn: 0 });
    else if (v === 1) Object.assign(st, { t: 10, b: 0, N: 32768, cp: 0, cn: 0 });
    else if (v === 2) st.b = bestBias(st);
    else Object.assign(st, { t: 20, b: -10, N: 32768, cp: 0.6, cn: 0 });
    syncSliders(); render();
  }
  function render() {
    const s = st, r = rowStats(s);
    $("#bcoSigTo").textContent = s.t >= 10 ? s.t.toFixed(1) : s.t.toFixed(2);
    $("#bcoSigBo").textContent = s.b.toFixed(2);
    $("#bcoSigNo").textContent = comma(s.N);
    $("#bcoSigCpo").textContent = s.cp.toFixed(2);
    $("#bcoSigCno").textContent = s.cn.toFixed(2);
    const svg = $("#bcoSigSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    const x0 = 46, x1 = 540, y0 = 22, y1 = 200;
    const curve = (sgn) => (c) => softplus(-sgn * (s.t * c + s.b));
    let ymax = 1;
    for (let c = -1; c <= 1.0001; c += 0.02) ymax = Math.max(ymax, curve(1)(c), curve(-1)(c));
    ymax = Math.min(ymax, 30);
    const nice = ymax <= 2 ? 0.5 : ymax <= 5 ? 1 : ymax <= 12 ? 2 : 5;
    ymax = Math.ceil(ymax / nice) * nice;
    const X = (c) => x0 + (c + 1) / 2 * (x1 - x0), Y = (v) => y1 - Math.min(v, ymax) / ymax * (y1 - y0);
    for (let v = 0; v <= ymax + 1e-9; v += nice) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(+v.toFixed(1))); }
    [-1, -0.5, 0, 0.5, 1].forEach(c => txt(svg, { x: X(c), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, String(c)));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "cosine similarity of the pair");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "loss of one pair (nats)");
    const thr = -s.b / s.t;
    if (thr > -1 && thr < 1) {
      svgEl("line", { x1: X(thr), y1: y0, x2: X(thr), y2: y1, stroke: mut, "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: X(thr) + (thr > 0.5 ? -4 : 4), y: y0 + 10, "text-anchor": thr > 0.5 ? "end" : "start", class: "rs-n" }, "logit 0 at cos " + thr.toFixed(2));
    }
    [[1, acc], [-1, hot]].forEach(([sgn, col]) => {
      let d = ""; for (let k = 0; k <= 100; k++) { const c = -1 + k / 50; d += (k ? "L" : "M") + X(c).toFixed(1) + " " + Y(curve(sgn)(c)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2 }, svg);
    });
    svgEl("circle", { cx: X(s.cp), cy: Y(r.Lp), r: 5, fill: acc, stroke: ink, "stroke-width": 1 }, svg);
    svgEl("circle", { cx: X(s.cn), cy: Y(softplus(r.ln)), r: 5, fill: hot, stroke: ink, "stroke-width": 1 }, svg);
    txt(svg, { x: x0 + 6, y: y1 - 22, class: "rs-n", fill: acc, "font-weight": 600 }, "positive pair (z = +1)");
    txt(svg, { x: x0 + 6, y: y1 - 8, class: "rs-n", fill: hot, "font-weight": 600 }, "one negative pair (z = −1)");
    const bb = bestBias(s);
    $("#bcoSigRes").innerHTML = resHTML([
      ["Row loss", fv(r.tot), `positive ${fv(r.Lp)} · ${comma(s.N - 1)} negatives ${fv(r.Ln)}`],
      ["Negatives' share", (100 * r.share).toFixed(1) + "%", "of this row's loss"],
      ["Gradient on the positive", fv(r.gp), "|∂L/∂ℓ| × N, pulls the pair together"],
      ["Negatives' summed gradient", fv(r.gn), "Σ ∂L/∂ℓ × N over the negatives, pushes them apart"],
      ["Best constant bias", bb.toFixed(2), s.cp === 0 && s.cn === 0 ? "= −log(N − 1) at zero cosines" : "for these cosines and scale"]
    ]);
  }
  function init() {
    setPre = segInit("bcoSigPre", 0, preset);
    const clr = () => { $$pre(); render(); };
    $("#bcoSigT").addEventListener("input", (e) => { st.t = Math.pow(10, +e.target.value); clr(); });
    $("#bcoSigB").addEventListener("input", (e) => { st.b = +e.target.value; clr(); });
    $("#bcoSigN").addEventListener("input", (e) => { st.N = Math.pow(2, +e.target.value); clr(); });
    $("#bcoSigCp").addEventListener("input", (e) => { st.cp = +e.target.value; clr(); });
    $("#bcoSigCn").addEventListener("input", (e) => { st.cn = +e.target.value; clr(); });
    syncSliders(); render();
  }
  function $$pre() { if (setPre) setPre(-1); }
  return { init, render, rowStats, bestBias, st, preset };
})();

/* ================= communication and memory calculator ================= */
const Comm = (function () {
  let D = 256, b = 128, w = 1152, P = 2;
  function bytes(x) {
    if (x === 0) return "0";
    const U = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"]; let k = 0, v = x;
    while (v >= 1024 && k < U.length - 1) { v /= 1024; k++; }
    const s = v >= 100 ? v.toFixed(1) : v.toFixed(2);
    return s.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1") + " " + U[k];
  }
  function compute(D, b, w, P) {
    const N = D * b;
    return {
      N,
      smIn: 2 * (D - 1) * b * w * P, sgIn: (D - 1) * b * w * P,
      smLog: 2 * b * N * 4, sgLog: b * b * 4,
      smFeat: 2 * N * w * P, sgFeat: 3 * b * w * P,
      full: N * N * 4
    };
  }
  function render() {
    $("#bcoCommDo").textContent = comma(D);
    $("#bcoCommBo").textContent = comma(b);
    const c = compute(D, b, w, P);
    const svg = $("#bcoCommSvg"); svg.innerHTML = "";
    const mut = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    const groups = [["Bytes received", c.smIn, c.sgIn], ["Logits held", c.smLog, c.sgLog], ["Gathered features", c.smFeat, c.sgFeat]];
    const lo = 10, hi = 50, x0 = 150, x1 = 500;   /* log2 scale from 1 KiB to 1 PiB */
    const X = (v) => v <= 0 ? x0 : x0 + Math.max(0, Math.min(1, (Math.log2(v) - lo) / (hi - lo))) * (x1 - x0);
    [10, 20, 30, 40, 50].forEach((e, i) => { svgEl("line", { x1: X(2 ** e), y1: 8, x2: X(2 ** e), y2: 168, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: X(2 ** e), y: 182, "text-anchor": "middle", class: "rs-n" }, ["1 KiB", "1 MiB", "1 GiB", "1 TiB", "1 PiB"][i]); });
    groups.forEach(([name, sm, sg], i) => {
      const y = 14 + i * 52;
      txt(svg, { x: 4, y: y + 18, class: "rs-t" }, name);
      [[sm, hot, "softmax"], [sg, acc, "sigmoid"]].forEach(([v, col, lab], k) => {
        const yy = y + k * 18;
        svgEl("rect", { x: x0, y: yy, width: Math.max(0, X(v) - x0), height: 14, fill: col, rx: 2 }, svg);
        txt(svg, { x: Math.max(X(v), x0) + 5, y: yy + 11, class: "rs-n" }, lab + " " + bytes(v));
      });
    });
    $("#bcoCommRes").innerHTML = resHTML([
      ["Global batch N", comma(c.N), `${comma(D)} device${D === 1 ? "" : "s"} × ${comma(b)} pairs`],
      ["Softmax: bytes in", bytes(c.smIn), "two all-gathers, per device"],
      ["Sigmoid: bytes in", bytes(c.sgIn), `${comma(Math.max(0, D - 1))} permutes of ${comma(b)} captions`],
      ["Softmax: logits", bytes(c.smLog), `b × N blocks for both directions`],
      ["Sigmoid: logits", bytes(c.sgLog), `one ${comma(b)} × ${comma(b)} block at a time`],
      ["Full N × N on one device", bytes(c.full), "what a naive single-device loss would hold"]
    ]);
  }
  function init() {
    $("#bcoCommD").addEventListener("input", (e) => { D = 2 ** +e.target.value; render(); });
    $("#bcoCommB").addEventListener("input", (e) => { b = 2 ** +e.target.value; render(); });
    segInit("bcoCommW", w, (v) => { w = v; render(); });
    segInit("bcoCommP", P, (v) => { P = v; render(); });
    render();
  }
  return { init, render, compute, bytes };
})();

/* ================= live lab: the toy and the two losses ================= */
const LabCore = (function () {
  const S = 16, NPIX = S * S, NIN = 3 * NPIX, H = 48, D = 16;
  const SIZES = ["small", "large"], COLS = ["red", "green", "blue", "yellow", "purple", "cyan"], SHAPES = ["circle", "square", "triangle", "cross"], POS = ["top left", "top right", "bottom left", "bottom right"], STY = ["filled", "outlined"];
  const RGB = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1]];
  const NCAP = 384, VOC = 18, EXAMPLES = 16384, NTEST = 400, SMAX = Math.log(100);
  function capWords(c) { let r = c; const st = r % 2; r = (r / 2) | 0; const sz = r % 2; r = (r / 2) | 0; const co = r % 6; r = (r / 6) | 0; const sh = r % 4; r = (r / 4) | 0; return { st, sz, co, sh, po: r }; }
  function capTokens(c) { const w = capWords(c); return [w.sz, 2 + w.co, 8 + w.sh, 12 + w.po, 16 + w.st]; }
  function capText(c) { const w = capWords(c); return `a ${SIZES[w.sz]} ${STY[w.st]} ${COLS[w.co]} ${SHAPES[w.sh]} at the ${POS[w.po]}`; }
  function inside(sh, dx, dy, r) {
    if (sh === 0) return dx * dx + dy * dy <= r * r;
    if (sh === 1) return Math.abs(dx) <= r * 0.85 && Math.abs(dy) <= r * 0.85;
    if (sh === 2) return dy <= r * 0.8 && dy >= -r && Math.abs(dx) <= (dy + r) * 0.62;
    return (Math.abs(dx) <= r * 0.32 && Math.abs(dy) <= r) || (Math.abs(dy) <= r * 0.32 && Math.abs(dx) <= r);
  }
  /* an image as a sparse list of (input index, value): only the shape's pixels are non-zero */
  function render(c, u) {
    const w = capWords(c), r = (w.sz ? 3.4 : 2.1) + 0.3 * (u() - 0.5);
    const cx = (w.po % 2 ? 11.5 : 3.5) + (u() - 0.5) * 1.6, cy = (w.po >= 2 ? 11.5 : 3.5) + (u() - 0.5) * 1.6;
    const k = 0.75 + 0.25 * u(), col = RGB[w.co];
    const idx = [], val = [];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      let on = inside(w.sh, dx, dy, r);
      if (on && w.st === 1) on = !inside(w.sh, dx, dy, r - 1.1);
      if (!on) continue;
      for (let ch = 0; ch < 3; ch++) if (col[ch]) { idx.push(ch * NPIX + y * S + x); val.push(k); }
    }
    return { c, idx: Int32Array.from(idx), val: Float64Array.from(val) };
  }
  function makeModel(loss, seed) {
    const g = gaussOf(rngU(seed));
    const m = { loss };
    m.W1 = new Float64Array(H * NIN).map(() => g() * Math.sqrt(2 / 60)); m.b1 = new Float64Array(H);
    m.W2 = new Float64Array(D * H).map(() => g() * Math.sqrt(1 / H)); m.b2 = new Float64Array(D);
    m.Wt = new Float64Array(D * VOC).map(() => g() * Math.sqrt(1 / 5));
    m.s = new Float64Array([loss === "softmax" ? Math.log(1 / 0.07) : Math.log(10)]);
    m.bias = new Float64Array([loss === "softmax" ? 0 : -10]);
    m.keys = ["W1", "b1", "W2", "b2", "Wt", "s", "bias"];
    m.mo = m.keys.map(k => new Float64Array(m[k].length)); m.ve = m.keys.map(k => new Float64Array(m[k].length)); m.t = 0;
    return m;
  }
  function encImg(m, e) {
    const a = new Float64Array(H); a.set(m.b1);
    for (let q = 0; q < e.idx.length; q++) { const i = e.idx[q], v = e.val[q]; for (let h = 0; h < H; h++) a[h] += m.W1[h * NIN + i] * v; }
    const z = new Float64Array(D); z.set(m.b2);
    for (let h = 0; h < H; h++) { if (a[h] <= 0) continue; for (let d = 0; d < D; d++) z[d] += m.W2[d * H + h] * a[h]; }
    let n = 0; for (let d = 0; d < D; d++) n += z[d] * z[d]; n = Math.sqrt(n) + 1e-9;
    return { a, z, n, u: z.map(x => x / n) };
  }
  function encTxt(m, c) {
    const tk = capTokens(c), z = new Float64Array(D);
    for (const t of tk) for (let d = 0; d < D; d++) z[d] += m.Wt[d * VOC + t];
    let n = 0; for (let d = 0; d < D; d++) n += z[d] * z[d]; n = Math.sqrt(n) + 1e-9;
    return { tk, z, n, u: z.map(x => x / n) };
  }
  /* one Adam step on one batch; returns the loss */
  function step(m, batch, caps, LR) {
    const B = batch.length, I = batch.map(e => encImg(m, e)), T = caps.map(c => encTxt(m, c));
    const sc = Math.exp(m.s[0]), L = new Float64Array(B * B), C = new Float64Array(B * B);
    for (let i = 0; i < B; i++) for (let j = 0; j < B; j++) { let c = 0; for (let d = 0; d < D; d++) c += I[i].u[d] * T[j].u[d]; C[i * B + j] = c; L[i * B + j] = sc * c + m.bias[0]; }
    const G = new Float64Array(B * B); let loss = 0;
    if (m.loss === "softmax") {
      for (let i = 0; i < B; i++) { let mx = -1e9; for (let j = 0; j < B; j++) mx = Math.max(mx, L[i * B + j]); let s = 0; for (let j = 0; j < B; j++) s += Math.exp(L[i * B + j] - mx); for (let j = 0; j < B; j++) { const p = Math.exp(L[i * B + j] - mx) / s; G[i * B + j] += (p - (i === j)) / (2 * B); } loss += (mx + Math.log(s) - L[i * B + i]) / (2 * B); }
      for (let j = 0; j < B; j++) { let mx = -1e9; for (let i = 0; i < B; i++) mx = Math.max(mx, L[i * B + j]); let s = 0; for (let i = 0; i < B; i++) s += Math.exp(L[i * B + j] - mx); for (let i = 0; i < B; i++) { const p = Math.exp(L[i * B + j] - mx) / s; G[i * B + j] += (p - (i === j)) / (2 * B); } loss += (mx + Math.log(s) - L[j * B + j]) / (2 * B); }
    } else {
      for (let i = 0; i < B; i++) for (let j = 0; j < B; j++) { const z = i === j ? 1 : -1, x = -z * L[i * B + j]; loss += softplus(x) / B; G[i * B + j] = -z * sig(x) / B; }
    }
    const gr = {}; m.keys.forEach(k => gr[k] = new Float64Array(m[k].length));
    let gs = 0, gb = 0;
    for (let q = 0; q < B * B; q++) { gs += G[q] * C[q] * sc; gb += G[q]; }
    gr.s[0] = gs; gr.bias[0] = m.loss === "softmax" ? 0 : gb;
    for (let i = 0; i < B; i++) {
      const du = new Float64Array(D);
      for (let j = 0; j < B; j++) { const g = G[i * B + j] * sc; if (g === 0) continue; for (let d = 0; d < D; d++) du[d] += g * T[j].u[d]; }
      const f = I[i]; let dot = 0; for (let d = 0; d < D; d++) dot += du[d] * f.u[d];
      const dz = du.map((x, d) => (x - dot * f.u[d]) / f.n);
      const da = new Float64Array(H);
      for (let d = 0; d < D; d++) { gr.b2[d] += dz[d]; for (let h = 0; h < H; h++) { if (f.a[h] <= 0) continue; gr.W2[d * H + h] += dz[d] * f.a[h]; da[h] += dz[d] * m.W2[d * H + h]; } }
      const e = batch[i];
      for (let h = 0; h < H; h++) { if (f.a[h] <= 0) continue; gr.b1[h] += da[h]; const row = h * NIN, g = da[h]; for (let q = 0; q < e.idx.length; q++) gr.W1[row + e.idx[q]] += g * e.val[q]; }
    }
    for (let j = 0; j < B; j++) {
      const dv = new Float64Array(D);
      for (let i = 0; i < B; i++) { const g = G[i * B + j] * sc; if (g === 0) continue; for (let d = 0; d < D; d++) dv[d] += g * I[i].u[d]; }
      const f = T[j]; let dot = 0; for (let d = 0; d < D; d++) dot += dv[d] * f.u[d];
      for (let d = 0; d < D; d++) { const g = (dv[d] - dot * f.u[d]) / f.n; for (const t of f.tk) gr.Wt[d * VOC + t] += g; }
    }
    m.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** m.t, c2 = 1 - b2 ** m.t;
    m.keys.forEach((k, i) => { const w = m[k], g = gr[k], mo = m.mo[i], ve = m.ve[i]; for (let j = 0; j < w.length; j++) { if (g[j] === 0 && mo[j] === 0) continue; mo[j] = b1 * mo[j] + (1 - b1) * g[j]; ve[j] = b2 * ve[j] + (1 - b2) * g[j] * g[j]; w[j] -= LR * (mo[j] / c1) / (Math.sqrt(ve[j] / c2) + 1e-8); } });
    if (m.s[0] > SMAX) m.s[0] = SMAX;
    return loss;
  }
  /* recall@1: share of test images whose own caption is the nearest of all 384 captions */
  function recall(m, test) {
    const TU = []; for (let c = 0; c < NCAP; c++) TU.push(encTxt(m, c).u);
    let ok = 0;
    for (const e of test) { const u = encImg(m, e).u; let best = -1, bc = -9; for (let c = 0; c < NCAP; c++) { let s = 0; for (let d = 0; d < D; d++) s += u[d] * TU[c][d]; if (s > bc) { bc = s; best = c; } } if (best === e.c) ok++; }
    return ok / test.length;
  }
  /* a run: two models from the same weights, fed the same batches */
  function makeRun(seed, B, noise) {
    const tu = rngU(seed * 101 + 7), test = []; for (let i = 0; i < NTEST; i++) test.push(render((tu() * NCAP) | 0, tu));
    const du = rngU(seed * 31 + 3);
    const models = [makeModel("softmax", seed * 13 + 1), makeModel("sigmoid", seed * 13 + 1)];
    const steps = Math.round(EXAMPLES / B), LR = 3e-3 * Math.sqrt(B / 32);
    const run = { seed, B, noise, test, models, steps, LR, s: 0 };
    run.next = () => {
      const batch = [], caps = [];
      for (let i = 0; i < B; i++) { const c = (du() * NCAP) | 0; batch.push(render(c, du)); caps.push(du() < noise ? (c + 1 + ((du() * (NCAP - 1)) | 0)) % NCAP : c); }
      models.forEach(m => step(m, batch, caps, LR));
      run.s++;
    };
    return run;
  }
  return { makeRun, recall, render, capText, capWords, RGB, S, NPIX, NCAP, EXAMPLES };
})();

/* measured offline with this code: recall@1 [softmax, sigmoid] for seeds 1–5, by mismatch share and batch */
const GRID = {"0_8":[[0.545,0.6375],[0.5175,0.6475],[0.5025,0.6125],[0.5,0.62],[0.4825,0.6025]],"0_16":[[0.6125,0.69],[0.6475,0.6525],[0.575,0.66],[0.605,0.685],[0.5825,0.69]],"0_32":[[0.69,0.7375],[0.6975,0.725],[0.69,0.74],[0.7225,0.705],[0.69,0.7025]],"0_64":[[0.7175,0.7425],[0.7275,0.7375],[0.705,0.74],[0.7625,0.7275],[0.7375,0.7125]],"0_128":[[0.7525,0.7325],[0.75,0.7075],[0.7225,0.7375],[0.7775,0.7525],[0.755,0.73]],"0_256":[[0.72,0.6525],[0.6875,0.6175],[0.685,0.64],[0.73,0.6875],[0.685,0.5325]],"0.2_8":[[0.4125,0.5225],[0.425,0.4525],[0.3625,0.4775],[0.37,0.51],[0.3325,0.4675]],"0.2_16":[[0.475,0.5725],[0.5375,0.5825],[0.45,0.53],[0.4775,0.585],[0.4525,0.5225]],"0.2_32":[[0.56,0.64],[0.5925,0.6325],[0.515,0.5875],[0.5375,0.6325],[0.57,0.5975]],"0.2_64":[[0.6175,0.655],[0.64,0.6525],[0.5625,0.615],[0.6075,0.66],[0.61,0.5675]],"0.2_128":[[0.6025,0.6225],[0.665,0.6075],[0.5725,0.6125],[0.6425,0.6625],[0.6,0.56]],"0.2_256":[[0.55,0.565],[0.58,0.465],[0.55,0.51],[0.585,0.6425],[0.48,0.42]]};

const Lab = (function () {
  const BATCHES = [8, 16, 32, 64, 128, 256], NEVAL = 8;
  let B = 8, seed = 1, noise = 0, run = null, curve = [], raf = 0, running = false, lastDraw = 0;
  const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
  function evalNow() { curve.push([run.s * run.B, LabCore.recall(run.models[0], run.test), LabCore.recall(run.models[1], run.test)]); }
  function reset() {
    stop();
    run = LabCore.makeRun(seed, B, noise); curve = []; evalNow(); render();
  }
  function frame() {
    const t0 = performance.now(), every = Math.max(1, Math.round(run.steps / NEVAL));
    let fresh = false;
    while (run.s < run.steps && performance.now() - t0 < 14) {
      run.next();
      if (run.s % every === 0 || run.s === run.steps) { evalNow(); fresh = true; }
    }
    /* redraw only when a new point exists or every ~300 ms, so drawing does not slow training */
    if (fresh || t0 - lastDraw > 300 || run.s >= run.steps) { lastDraw = t0; render(); }
    if (run.s < run.steps) raf = requestAnimationFrame(frame);
    else { running = false; raf = 0; $("#bcoLabRun").textContent = "Train again"; }
  }
  function start() { if (run.s >= run.steps) reset(); running = true; $("#bcoLabRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#bcoLabRun"); if (b) b.textContent = "Train"; }
  function strip() {
    const box = $("#bcoLabStrip"); if (!box) return;
    box.innerHTML = "";
    const u = rngU(2024), bg = rgbOf("--sunk");
    for (let k = 0; k < 6; k++) {
      const c = (u() * LabCore.NCAP) | 0, e = LabCore.render(c, u);
      const fig = document.createElement("figure"), cv = document.createElement("canvas");
      cv.width = LabCore.S; cv.height = LabCore.S; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", LabCore.capText(c));
      const ctx = cv.getContext && cv.getContext("2d");
      if (ctx && ctx.createImageData) {
        const im = ctx.createImageData(LabCore.S, LabCore.S), n = LabCore.NPIX;
        for (let p = 0; p < n; p++) { im.data[4 * p] = bg[0]; im.data[4 * p + 1] = bg[1]; im.data[4 * p + 2] = bg[2]; im.data[4 * p + 3] = 255; }
        const on = new Set();
        for (let q = 0; q < e.idx.length; q++) on.add(e.idx[q] % n);
        const col = LabCore.RGB[LabCore.capWords(c).co], kk = e.val[0] || 1;
        on.forEach(p => { for (let ch = 0; ch < 3; ch++) im.data[4 * p + ch] = Math.round(255 * col[ch] * kk); });
        ctx.putImageData(im, 0, 0);
      }
      const cap = document.createElement("figcaption"); cap.textContent = LabCore.capText(c);
      fig.appendChild(cv); fig.appendChild(cap); box.appendChild(fig);
    }
  }
  function table() {
    const key = (b) => noise + "_" + b;
    const rows = BATCHES.map(b => {
      const r = GRID[key(b)], s = r.map(x => x[0]), g = r.map(x => x[1]);
      const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length, rng = (a) => `${(100 * Math.min(...a)).toFixed(1)}–${(100 * Math.max(...a)).toFixed(1)}`;
      const wins = r.filter(x => x[1] > x[0]).length;
      return `<tr${b === B ? ' class="bco-sel"' : ""}><td class="num">${b}</td><td class="num">${rng(s)} (${(100 * mean(s)).toFixed(1)})</td><td class="num">${rng(g)} (${(100 * mean(g)).toFixed(1)})</td><td class="num">${wins} of 5</td></tr>`;
    }).join("");
    $("#bcoLabTab").innerHTML = `<thead><tr><th class="num">Batch</th><th class="num">Softmax, % (mean)</th><th class="num">Sigmoid, % (mean)</th><th class="num">Sigmoid wins</th></tr></thead><tbody>${rows}</tbody>`;
  }
  function render() {
    const svg = $("#bcoLabSvg"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), line = css("--line");
    const x0 = 46, x1 = 540, y0 = 22, y1 = 200, E = LabCore.EXAMPLES;
    const X = (v) => x0 + v / E * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "retrieval recall@1 on 400 test images");
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    [0, 4096, 8192, 12288, 16384].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, comma(v)));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "training pairs seen");
    txt(svg, { x: x1, y: Y(1 / LabCore.NCAP) - 4, "text-anchor": "end", class: "rs-n" }, "chance: 0.3%");
    [1, 2].forEach(k => { let d = ""; curve.forEach((p, i) => { d += (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[k]).toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: k === 1 ? hot : acc, "stroke-width": 2, "stroke-linejoin": "round" }, svg); });
    $("#bcoLabLeg").innerHTML = [["Softmax (CLIP) loss", hot], ["Sigmoid (SigLIP) loss", acc]].map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
    const last = curve[curve.length - 1], m = run.models, done = run.s >= run.steps;
    $("#bcoLabRes").innerHTML = resHTML([
      ["Softmax", pct(last[1]), `scale t = ${Math.exp(m[0].s[0]).toFixed(1)}`],
      ["Sigmoid", pct(last[2]), `t = ${Math.exp(m[1].s[0]).toFixed(1)}, bias b = ${m[1].bias[0].toFixed(2)}`],
      ["Progress", `${comma(run.s)} / ${comma(run.steps)} steps`, done ? `batch ${run.B}, seed ${run.seed}${run.noise ? ", 20% mismatched" : ""}: done` : `batch ${run.B}, learning rate ${run.LR.toFixed(4)}`]
    ]);
    table();
  }
  function init() {
    segInit("bcoLabB", B, (v) => { B = v; reset(); });
    segInit("bcoLabSeed", seed, (v) => { seed = v; reset(); });
    $("#bcoLabNoise").addEventListener("change", (e) => { noise = e.target.checked ? 0.2 : 0; reset(); });
    $("#bcoLabRun").addEventListener("click", () => { if (!running) start(); });
    Course.onCleanup(stop);
    strip(); reset();
  }
  function rerender() { strip(); if (run) render(); }
  return { init, render: rerender, state: () => ({ run, curve, running }) };
})();

/* ================= objectives map: published numbers ================= */
const ObjMap = (function () {
  const SETS = [
    { name: "SigLIP 2 paper, B/16 at 224 px", cols: ["Zero-shot ImageNet", "COCO text→image R@1", "COCO image→text R@1"], lower: [],
      rows: [["CLIP", "OpenAI, WIT 400 M", [68.3, 33.1, 52.4]], ["OpenCLIP", "LAION-2B", [70.2, 42.3, 59.4]], ["MetaCLIP", "curated CommonCrawl", [72.4, 48.9, null]], ["EVA-CLIP", "MIM init, Merged-2B", [74.7, 42.2, 58.7]], ["SigLIP", "sigmoid, WebLI", [76.2, 47.2, 64.5]], ["SigLIP 2", "sigmoid + LocCa + distillation, WebLI", [78.2, 52.1, 68.9]]],
      cap: "SigLIP 2 paper, table 1: all ViT-B/16 at 224 px, zero-shot ImageNet-1k and COCO retrieval recall@1. Same architecture size and resolution, but each model has its own training data and recipe: this ranks recipes plus data, not losses. MetaCLIP's image-to-text value is not given in the table." },
    { name: "SigLIP against SigLIP 2, So400m/14", cols: ["Zero-shot ImageNet", "COCO text→image R@1", "ADE20k mIoU (frozen)", "NYUv2 depth RMSE (frozen)"], lower: [3],
      rows: [["SigLIP, 224 px", "sigmoid only", [82.2, 50.8, 37.6, 0.576]], ["SigLIP 2, 224 px", "full recipe", [83.2, 55.1, 41.8, 0.493]], ["SigLIP, 384 px", "sigmoid only", [83.2, 52.0, 40.8, 0.563]], ["SigLIP 2, 384 px", "full recipe", [84.1, 55.8, 45.4, 0.466]]],
      cap: "SigLIP 2 paper, tables 1 and 2: same encoder shape (So400m/14), same data family (WebLI) and resolution; SigLIP 2 adds the LocCa decoder, late self-distillation and masked prediction, and multilingual data. Dense columns use frozen features with a probe; for depth error, lower is better." },
    { name: "CapPa paper, same data", cols: ["Zero-shot ImageNet (L/14)", "10-shot ImageNet (L/14)", "ARO relation (B/16)", "SugarCrepe swap (B/16)", "OCR-VQA, frozen (B/16)"], lower: [],
      rows: [["CLIP* (contrastive)", "WebLI English, 9 B examples", [71.2, 69.8, 39.7, 63.22, 50.2]], ["CapPa (captioning)", "same data and examples", [63.8, 70.6, 86.7, 83.11, 57.8]]],
      cap: "CapPa paper, tables 3, 6, 7, 12 and 16: the same ~1 B WebLI pairs, up to 9 B examples, similar compute (454 against 444 TPUv4-hours per billion examples at B/16). Zero-shot without prompts; the captioner classifies by scoring class names. OCR-VQA uses a frozen encoder with a T5 decoder on top." },
    { name: "Largest models", cols: ["Zero-shot ImageNet"], lower: [],
      rows: [["CLIP ViT-L/14, 336 px", "WIT 400 M pairs, contrastive", [76.2]], ["EVA-02-CLIP-E/14+", "5.0 B params, MIM init, contrastive", [82.0]], ["SigLIP 2 g/16, 384 px", "1 B encoder, sigmoid + decoder", [85.0]], ["LiT ViT-g/14", "locked JFT-3B tower, contrastive", [85.2]], ["PE core G", "1.9 B encoder, 5.4 B pairs", [85.4]], ["CoCa", "2.1 B params, JFT-3B + ALIGN, both losses", [86.3]]],
      cap: "Each paper's headline zero-shot ImageNet top-1. Different objectives, data, sizes and resolutions: nothing here is matched, so this table says what the frontier looks like, not which objective is better." }
  ];
  let si = 0, ci = 0;
  function cols() {
    const s = SETS[si];
    $("#bcoMapCol").innerHTML = s.cols.map((c, i) => `<button type="button" data-v="${i}">${c}</button>`).join("");
    segInit("bcoMapCol", ci, (v) => { ci = v; render(); });
  }
  function render() {
    const s = SETS[si], low = s.lower.includes(ci);
    const rows = s.rows.map(r => ({ n: r[0], d: r[1], v: r[2][ci] }));
    const vals = rows.filter(r => r.v !== null).map(r => r.v);
    const vmax = Math.max(...vals), vmin = Math.min(...vals);
    const svg = $("#bcoMapSvg"), H = 30 + rows.length * 32;
    svg.setAttribute("viewBox", `0 0 560 ${H}`); svg.innerHTML = "";
    const acc = css("--accent"), mut = css("--muted"), line = css("--line"), good = css("--good");
    const x0 = 210, x1 = 470, top = low ? vmax * 1.15 : Math.max(100, vmax);
    const X = (v) => x0 + v / top * (x1 - x0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, s.cols[ci] + (low ? " (lower is better)" : ""));
    svgEl("line", { x1: x0, y1: 22, x2: x0, y2: H - 4, stroke: line }, svg);
    rows.forEach((r, i) => {
      const y = 26 + i * 32, best = r.v !== null && r.v === (low ? vmin : vmax);
      txt(svg, { x: 4, y: y + 12, class: "rs-t" }, r.n);
      txt(svg, { x: 4, y: y + 25, class: "rs-n" }, r.d);
      if (r.v === null) { txt(svg, { x: x0 + 6, y: y + 16, class: "rs-n" }, "not reported"); return; }
      svgEl("rect", { x: x0, y: y + 4, width: Math.max(1, X(r.v) - x0), height: 16, fill: best ? good : acc, rx: 2, opacity: best ? 1 : 0.75 }, svg);
      txt(svg, { x: X(r.v) + 5, y: y + 16, class: "rs-n", fill: best ? css("--ink") : mut, "font-weight": best ? 600 : 400 }, String(r.v));
    });
    const bestRow = rows.filter(r => r.v !== null).sort((a, b) => low ? a.v - b.v : b.v - a.v)[0];
    const spread = Math.round((vmax - vmin) * 1000) / 1000;
    $("#bcoMapOut").textContent = `Best: ${bestRow.n} (${bestRow.v}). Spread across rows: ${spread}${low ? "" : " points"}.`;
    $("#bcoMapCap").textContent = s.cap;
  }
  function init() {
    segInit("bcoMapSet", si, (v) => { si = v; ci = 0; cols(); render(); });
    cols(); render();
  }
  return { init, render, SETS };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Write the sigmoid (SigLIP) loss.", "\\(\\mathcal{L} = -\\frac1N\\sum_{i,j}\\log\\sigma\\big(z_{ij}(t\\,x_i\\cdot y_j + b)\\big)\\), with \\(z_{ij} = +1\\) on the diagonal and −1 elsewhere, \\(t = e^{t'}\\). Each pair is an independent binary decision; no batch-wide denominator."],
  ["Why does SigLIP need a bias?", "One positive against N − 1 negatives per row. Without a bias the negatives sit near logit 0 (probability 0.5, loss log 2 each), because N vectors on a sphere can't all be anti-aligned (mean pairwise cosine ≥ −1/(N−1)). The bias makes 'no' the default."],
  ["Best starting bias, and SigLIP's values?", "If all logits equal c, the row loss is minimal at \\(c = -\\log(N-1)\\): −10.40 at N = 32,768. SigLIP starts \\(b = -10\\), \\(t' = \\log 10\\) (t = 10). Table 4: 63.0% with these, 61.7% with b = 0, 53.7% with b = 0 and t = 1."],
  ["How does the chunked sigmoid work?", "Each device scores its b images against its own b captions, then passes captions to a neighbour (collective permute), D − 1 times. Images never move; memory is one b × b block; traffic is one tower instead of two all-gathered towers."],
  ["Gathered softmax vs chunked sigmoid: costs per device?", "Bytes in: \\(2(D-1)bd\\beta\\) vs \\((D-1)bd\\beta\\). Logits: \\(2bN\\) vs \\(b^2\\) floats, a ratio of 2D. At 256 × 128, width 1,152, 16-bit: 143 MiB vs 72 MiB in; 32 MiB vs 64 KiB of logits."],
  ["What did SigLIP find across batch sizes?", "Sigmoid clearly ahead below 16k (e.g. 68.4 vs 66.6 at 4k, Base, 9 B examples); both saturate around 32k (73.4 vs 72.9); softmax level or slightly ahead at 98k–307k. SigLiT gained nothing from 64k to 1M."],
  ["LiT in one line, and its catch?", "Lock a strong pretrained image tower, train only the text tower: 85.2% zero-shot ImageNet with ViT-g/14; 81.7% after 300 M pairs vs CLIP's 76.2% after 12.8 B. Catch: inherits the tower's blind spots (counting near random on VTAB)."],
  ["FLIP?", "Drop 50% or 75% of image patches during CLIP training: steps 2× or 3× cheaper, memory for bigger batches; a short unmasked phase at the end (+1.3 points at 75%). ViT-L/14 on LAION-400M: 74.6% vs 73.1% for the CLIP reproduction."],
  ["CoCa's decoder?", "36 layers: 18 unimodal (text only, gives the contrastive embedding) + 18 multimodal (cross-attend to the image, predict words). Losses weighted 1 and 2. 86.3% zero-shot ImageNet at 2.1 B params; Base ablation cost 1.18× contrastive-only."],
  ["CapPa's result?", "Captioning alone, same data and compute as CLIP*: better frozen features for VQA/OCR (OCR-VQA 57.8 vs 50.2), far better on ARO relations (86.7 vs 39.7), worse zero-shot ImageNet (52.7 vs 64.1 at B/16), which needs a decoder pass per class."],
  ["SigLIP 2's recipe?", "Sigmoid loss + LocCa decoder (captions, boxes from phrases, phrases from boxes) from the start; self-distillation and masked prediction in the last 20%; NaFlex aspect ratios; WebLI 10 B images, 109 languages; B, L, So400m, g. Decoder not released."],
  ["What does zero-shot ImageNet miss?", "Patch features (segmentation, depth), reading text, counting, word order and relations, other languages, use inside an LLM. Compare objectives only with the same data, examples seen, size, resolution and prompts."],
  ["Where are Perception Encoder's best features?", "Inside the network, not at the output: for the 50-layer G model, tracking peaks near layer 32, depth near 39, segmentation near 44. PE lang and PE spatial are aligned variants that bring those features to the output."]
];

/* ================= quiz ================= */
const QS = [
  { id: "bias-role", type: "single", diff: 1,
    stem: "<p>What is the job of the learnable bias \\(b\\) in the sigmoid loss?</p>",
    options: [
      ["It shifts every logit so that most pairs, the negatives, start with low probability, offsetting the 1 : (N − 1) imbalance per row", "Correct. With one positive and N − 1 negatives per row, a bias near −log(N − 1) makes 'not a match' the default, so the negatives don't swamp the first steps."],
      ["It replaces the temperature, which SigLIP removes", "SigLIP keeps a learnable scale \\(t = e^{t'}\\), starting at 10. The bias is added to it, not instead of it."],
      ["It normalizes each row so that the probabilities sum to one", "That is what the softmax's denominator does. The sigmoid has no normalization across pairs; that is the point of it."],
      ["It weights the positive pairs N − 1 times more than negatives", "Nothing in the loss reweights pairs. The bias shifts logits; it doesn't multiply losses."]
    ], correct: [0],
    explain: "<p>The bias is a shared offset on all logits. Starting at −10 for a batch of 32k puts the row's loss within 0.1 nats of the best constant-logit value, so learning begins with balanced gradients from the positive and the negatives.</p>" },
  { id: "bias-num", type: "numeric", diff: 2,
    stem: "<p>You train a sigmoid loss at a global batch of N = 1,024. At initialization all cosines are about 0. What constant logit (so, what starting bias) minimizes one row's loss? Give it to two decimals.</p>",
    answer: -6.93, tol: 0.02, unit: "",
    mistakes: { "-10": "That is SigLIP's value, chosen for a batch of 32k. The optimum depends on N: −log(N − 1).", "6.93": "Right magnitude, wrong sign: the negatives outnumber the positive, so the logit must be negative.", "-3.01": "That uses log base 10. The derivation gives the natural log: \\(e^{c} = 1/(N-1)\\)." },
    explain: "<p>Setting the derivative of \\(\\log(1+e^{-c}) + (N-1)\\log(1+e^{c})\\) to zero gives \\(e^{c} = 1/(N-1)\\), so \\(c = -\\log 1023 = -6.93\\) (M2).</p>" },
  { id: "chunk", type: "multi", diff: 2,
    stem: "<p>Which statements about SigLIP's chunked implementation on D devices with b pairs each are true? Select all that apply.</p>",
    options: [
      ["Only the caption embeddings travel between devices; the images stay where they were encoded", "Correct. Captions are passed around the ring by collective permutes; each device keeps scoring its own images."],
      ["Peak logit memory per device is one b × b block", "Correct. Each step scores b local images against b visiting captions."],
      ["It needs D − 1 collective permutes per forward pass", "Correct. After D − 1 permutes every device has seen every caption chunk once."],
      ["It moves fewer bytes than an all-gather by a factor of D", "No. It moves \\((D-1)bd\\) numbers per device, the same as gathering one tower. Against the softmax's two all-gathers that is a factor of 2, not D."],
      ["The same loop computes the softmax loss exactly with no extra bookkeeping", "No. A softmax row's denominator is known only after the last chunk, so it needs running sums and a second pass or similar bookkeeping."]
    ], correct: [0, 1, 2],
    explain: "<p>Per-pair independence lets the loss be summed block by block. The saving is mostly memory (b² against bN logits) and half the traffic.</p>" },
  { id: "gather", type: "single", diff: 1,
    stem: "<p>Why does a CLIP-style softmax loss across D devices need an all-gather of the embeddings?</p>",
    options: [
      ["Each row's denominator sums over every caption in the global batch, and each column's over every image", "Correct. Without all N captions a device can't normalize its rows, nor its captions' columns without all N images."],
      ["Because gradients must be averaged across devices", "Gradient averaging (an all-reduce) happens in any data-parallel training. The all-gather of embeddings is specific to losses with a batch-wide denominator."],
      ["Because the text encoder runs on a different device from the image encoder", "In standard data parallelism both towers run on every device for its local pairs."],
      ["Because the temperature is shared", "One scalar is trivially shared. The issue is the N-term sum in the denominator."]
    ], correct: [0],
    explain: "<p>That shared denominator is what couples all devices; the sigmoid loss has none.</p>" },
  { id: "memratio", type: "numeric", diff: 3,
    stem: "<p>On D = 64 devices, how many times more logit memory per device does a gathered softmax (b × N blocks for both directions) need than the chunked sigmoid (one b × b block)?</p>",
    answer: 128, tol: 0.5, unit: "×",
    mistakes: { "64": "That counts one direction only. The softmax holds \\(b\\times N\\) for image rows and \\(N\\times b\\) for caption columns: \\(2bN/b^2 = 2D\\).", "4096": "That is \\(D^2\\). The ratio is \\(2bN/b^2 = 2N/b = 2D\\), linear in D, not quadratic.", "2": "2 is the ratio of bytes moved, not of logits held." },
    explain: "<p>\\(2bN / b^2 = 2N/b = 2D = 128\\). The gap grows with the number of devices, which is why the sigmoid made a one-million batch practical.</p>" },
  { id: "table", type: "single", diff: 2,
    stem: "<p>SigLIP Base, 9 B examples: zero-shot ImageNet is 68.4 (sigmoid) vs 66.6 (softmax) at batch 4k, 73.4 vs 72.9 at 32k, and 71.6 vs 72.6 at 307k. What is the best summary?</p>",
    options: [
      ["The sigmoid helps most at small batch; both peak near 32k; at very large batch the softmax is level or ahead, and the fixed example budget means fewer steps", "Correct. That is what the paper's tables show, and why its practical message is 'you don't need giant batches'."],
      ["The sigmoid is better at every batch size", "Not at 98k (73.0 vs 73.2) or 307k (71.6 vs 72.6)."],
      ["Accuracy keeps improving with batch size for both losses", "Both peak around 32k and decline at 307k when examples seen are held fixed."],
      ["The softmax is better at small batch because it has a normalizer", "The opposite: small batches give the softmax a noisy normalizer and few negatives."]
    ], correct: [0],
    explain: "<p>Below 16k the sigmoid wins by a clear margin; at 32k the gap is 0.5 points. Choose the sigmoid for cost and small clusters, not for a large-batch accuracy gain.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A colleague's sigmoid loss trains, but the image–text matching barely improves. What is wrong?</p><pre><code>logits = t * img @ txt.T + b          # (n, n)\nlabels = torch.eye(n)                  # 1 on the diagonal\nloss = -F.logsigmoid(labels * logits).sum() / n</code></pre>",
    options: [
      ["The labels should be \\(2I - 1\\) (+1 on the diagonal, −1 elsewhere); with 0 off the diagonal, every negative term is \\(\\log\\sigma(0)\\), a constant with no gradient", "Correct. Multiplying by 0 removes the negatives from the loss, so nothing pushes non-matching pairs apart; the model can raise all logits."],
      ["The sum should be a mean over all n² pairs", "Dividing by n² instead of n only rescales the loss (SigLIP divides by n). It doesn't explain the failure."],
      ["logsigmoid should be replaced by log_softmax", "That would turn it back into the CLIP loss. The sigmoid loss itself is fine once the labels are right."],
      ["The bias b must not be learned", "SigLIP learns both t' and b. The bug is in the labels."]
    ], correct: [0],
    explain: "<p>\\(z_{ij} \\in \\{+1, -1\\}\\), not \\(\\{1, 0\\}\\). With 0 the off-diagonal terms are all \\(\\log\\sigma(0) = -\\log 2\\) regardless of the logits.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in order of first publication (arXiv), earliest first.</p>",
    items: ["CLIP", "LiT", "CoCa", "FLIP", "SigLIP", "CapPa", "SigLIP 2"],
    start: [4, 6, 1, 3, 0, 5, 2],
    explain: "<p>CLIP (Feb 2021 on arXiv, announced in January), LiT (Nov 2021), CoCa (May 2022), FLIP (Dec 2022), SigLIP (Mar 2023), CapPa (Jun 2023), SigLIP 2 (Feb 2025).</p>" },
  { id: "lit", type: "single", diff: 2,
    stem: "<p>Your LiT model (locked ImageNet-21k ViT, text tower trained on web pairs) is excellent at zero-shot object labels but near chance at 'how many apples are in the bowl?'. Why, and what is the fix?</p>",
    options: [
      ["The frozen tower never learned to represent counts, and a text tower can't add what the image features don't contain; unfreeze it, or use a tower trained with a richer objective", "Correct. LiT reported near-random performance on VTAB's counting and distance tasks for this reason."],
      ["The temperature is too low", "Temperature changes how sharply similarities are scored; it can't create missing information."],
      ["The text tower needs more layers", "The bottleneck is the image features. A bigger text tower still reads the same frozen space."],
      ["Counting needs a softmax loss", "The loss choice doesn't give a locked image tower new features."]
    ], correct: [0],
    explain: "<p>Locking trades adaptability for speed: a locked model inherits every blind spot of its image tower.</p>" },
  { id: "capzs", type: "single", diff: 3,
    stem: "<p>CapPa's frozen encoder beats its matched contrastive model on OCR-VQA and VQAv2, yet its zero-shot ImageNet is 11.4 points lower at B/16. Which explanation fits best?</p>",
    options: [
      ["Zero-shot classification with a captioner scores the likelihood of each class name; it tests the decoder's calibration on short names, not the encoder's features, and costs a decoder pass per class", "Correct. The features are good (they win on VQA and few-shot probes); the zero-shot protocol suits contrastive models, which compare embeddings with a dot product."],
      ["Captioning features are worse in every respect", "They win on OCR-VQA, VQAv2, ARO and 10-shot ImageNet at L/14."],
      ["CapPa was trained on less data", "It used the same ~1 B pairs and up to 9 B examples as CLIP*."],
      ["Parallel prediction prevents the decoder from producing class names", "Zero-shot scoring uses the decoder in the usual autoregressive way; parallel prediction is a training trick."]
    ], correct: [0],
    explain: "<p>Different objectives are measured best by different protocols. Comparing them on one protocol favours whichever objective it was designed for.</p>" },
  { id: "fair", type: "multi", diff: 3,
    stem: "<p>SigLIP 2's table shows, at ViT-B/16 and 224 px, zero-shot ImageNet of 68.3 (CLIP), 74.7 (EVA-CLIP) and 78.2 (SigLIP 2). Which conclusions are justified? Select all that apply.</p>",
    options: [
      ["SigLIP 2's full recipe, with its data, gives the best B/16 zero-shot model among these", "Correct. That is what the row says."],
      ["The sigmoid loss is about 10 points better than the softmax loss", "Not justified: the rows differ in data and recipe. SigLIP's own same-data comparison at 32k is 0.5 points."],
      ["To attribute gains to the objective you would need the same data, examples seen, size and evaluation", "Correct. That is the fair-comparison checklist."],
      ["EVA-CLIP's MIM initialization explains its 6.4-point lead over CLIP", "Not justified from this table: EVA-CLIP also used different data (Merged-2B) and other changes."]
    ], correct: [0, 2],
    explain: "<p>Across papers, data differences usually dwarf objective differences.</p>" },
  { id: "noise", type: "single", diff: 3,
    stem: "<p>Why can a mismatched pair (a caption that doesn't describe its image) do more damage under the softmax loss than under the sigmoid loss?</p>",
    options: [
      ["Under the softmax the wrong positive's probability must rise, which lowers every other probability in its row and column through the shared denominator; under the sigmoid it is one bad binary label whose gradient touches only its own pair", "Correct. One bad pair moves 2N − 1 probabilities in the softmax; in the sigmoid the other pairs' gradients don't depend on it."],
      ["The softmax gradient on a wrong pair is unbounded", "It is bounded by 1 in magnitude, as is the sigmoid's. The difference is how far the effect spreads."],
      ["The sigmoid ignores pairs with low similarity", "It doesn't ignore them; their gradients are small but present."],
      ["The bias detects mismatched pairs", "The bias is a single shared scalar; it can't detect individual pairs."]
    ], correct: [0],
    explain: "<p>SigLIP showed the sigmoid degrades more gracefully under five kinds of corruption; this is the usual mechanistic explanation, which the paper doesn't prove. In the lab, 20% mismatched pairs widen the sigmoid's lead at batches 32 and 64.</p>" },
  { id: "naflex", type: "numeric", diff: 3,
    stem: "<p>NaFlex keeps the aspect ratio and fits at most 256 patches. A receipt photo has aspect ratio 1 : 3 (width : height). How many patches does the grid of w × 3w patches with the largest w use?</p>",
    answer: 243, tol: 0, unit: "patches",
    mistakes: { "256": "256 = 16 × 16 is the square grid. With 1 : 3, w × 3w ≤ 256 gives w = 9.", "192": "That is 8 × 24, one column short: 9 × 27 = 243 still fits under 256.", "300": "10 × 30 = 300 exceeds the 256-patch budget." },
    explain: "<p>\\(3w^2 \\le 256 \\Rightarrow w = 9\\), a 9 × 27 grid of 243 patches. The few unused positions are padding that attention ignores.</p>" },
  { id: "order-why", type: "single", diff: 1,
    stem: "<p>Why does a captioning objective learn word order ('dog chasing cat' vs 'cat chasing dog') that a contrastive objective often misses?</p>",
    options: [
      ["Predicting each next word requires knowing who does what; a contrastive loss only needs to beat the other captions in the batch, which rarely include the swapped caption", "Correct. ARO found CLIP-style models near chance on relations; CapPa scored 86.7% on VG-Relation."],
      ["Captioning models are always larger", "CapPa matched model sizes (192 M vs 197 M at B/16)."],
      ["Contrastive models can't see the image's layout", "Their encoders see the whole image; the loss just doesn't demand order."],
      ["Captioning uses a softmax over the batch", "Captioning uses a softmax over the vocabulary for each next word, not over the batch."]
    ], correct: [0],
    explain: "<p>A loss learns what it must discriminate. NegCLIP forces it by adding swapped captions as negatives; captioning gets it from the objective itself.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "oe-batch", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why does the sigmoid loss free you from huge batches, and where does that claim stop being true?",
    model: "<p>CLIP's softmax normalizes each row over all N captions (and each column over all N images). That denominator couples the batch: on D devices you all-gather both towers' embeddings, each device holds b × N logit blocks for both directions, and with a small N the denominator is a noisy estimate with few hard negatives and a log N ceiling. The sigmoid treats each pair as its own binary classification with a learnable scale and bias. No denominator, so the loss is a sum you can compute chunk by chunk: pass captions around a ring, keep images local, hold b × b logits. It also has a fixed target (a threshold set by the bias) instead of a target relative to the batch, so it keeps learning at small N.</p><p>The claim stops at large batches. SigLIP's tables show the sigmoid clearly ahead below 16k (68.4 vs 66.6 at 4k), both peaking near 32k (73.4 vs 72.9), and the softmax level or ahead at 98k and 307k. So the sigmoid frees you from <i>needing</i> a huge batch and makes very large ones cheap; it doesn't make giant batches better.</p>",
    must: ["Explains the shared denominator and why it forces an all-gather", "States the per-pair independence of the sigmoid loss", "Says the advantage is largest at small batch and fades by ~32k"],
    nice: ["Gives memory b² vs 2bN and traffic halved"],
    senior: ["Quotes SigLIP's batch tables, including where the softmax catches up, and mentions fixed examples seen"],
    flags: ["Claims the sigmoid is better at every batch size", "Says the sigmoid needs no negatives"],
    follow: ["Why does SigLIP still need negatives at all?", "How would you train a softmax loss at batch 1M?", "What does the bias do in the chunked loop?"] },
  { id: "oe-bias", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the starting value of SigLIP's bias for a batch of N, and explain why the scale alone can't do its job.",
    model: "<p>At initialization the cosines are near 0, so all logits in a row are about the same constant c. One row: \\(f(c) = \\log(1+e^{-c}) + (N-1)\\log(1+e^{c})\\). Then \\(f'(c) = -\\sigma(-c) + (N-1)\\sigma(c)\\); setting it to zero gives \\(e^c = 1/(N-1)\\), so \\(c^* = -\\log(N-1)\\): −10.40 at 32,768, which is why SigLIP uses −10. \\(f'' = N\\sigma(c)\\sigma(-c) > 0\\), a minimum, and at \\(c^*\\) the positive's gradient equals the negatives' summed gradient. At b = 0 instead, the row loss is \\(N\\log 2 \\approx 22{,}713\\) and the negatives' summed gradient is 16,383.5 against 0.5 on the positive.</p><p>Without a bias, negative logits are \\(t\\,x_i\\cdot y_j\\). If captions align with images, these are roughly the images' pairwise cosines, and \\(\\lVert\\sum x_i\\rVert^2 \\ge 0\\) gives a mean pairwise cosine \\(\\ge -1/(N-1)\\): the average negative can't be pushed meaningfully below logit 0 by moving embeddings, whatever t is. A shared offset is the only cheap way to make 'no' the default.</p>",
    must: ["Writes the row loss with one positive and N − 1 negatives", "Solves for c = −log(N − 1)", "Gives the number for 32k and connects it to b = −10"],
    nice: ["Checks the second derivative or the gradient balance"],
    senior: ["Gives the sphere argument (mean cosine ≥ −1/(N−1)) and cites the table 4 ablation (63.0 vs 61.7 vs 53.7)"],
    flags: ["Says the bias just adds capacity", "Uses log base 10"],
    follow: ["What happens at batch 8 if you keep b = −10?", "Should the bias be learned or fixed?", "How does this relate to class-imbalance priors in detection (focal loss's bias init)?"] },
  { id: "oe-debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A team switched their 8-GPU CLIP training (global batch 512) to a sigmoid loss with t initialized at 10 and b at 0. The loss starts near 355, falls fast, and then retrieval stays poor for thousands of steps; logs show all cosine similarities drifting negative. Diagnose and fix.",
    model: "<p>Initial loss: with b = 0 and cosines near 0, every one of the 512 pairs per row costs about \\(\\log 2\\): \\(512 \\times 0.693 \\approx 355\\). The 511 negatives dominate the gradient (summed 255.5 vs 0.5 for the positive), so the first phase pushes all logits down. With no bias movement fast enough, the model does it with embeddings: it spreads the images and captions so that cosines go negative, which is a geometry nobody asked for and which fights the alignment of positives. The fall in loss is mostly this, not learning to match.</p><p>Fix: initialize \\(b = -\\log(N-1) = -\\log 511 \\approx -6.24\\) (the paper's −10 is for 32k), make sure b is learnable with a learning rate comparable to t's, keep t at 10. Check that the labels are ±1, not 1/0. Monitor learned b and t; the row loss should start near \\(\\log N + 1 \\approx 7.2\\). Then compare retrieval at a fixed step against the softmax baseline over a few seeds.</p>",
    must: ["Computes or recognizes the initial loss as N log 2", "Identifies the zero bias as the cause", "Proposes b ≈ −log(N − 1) ≈ −6.2"],
    nice: ["Mentions checking the ±1 labels and that b is trainable"],
    senior: ["Explains the drift to negative cosines as the model using embeddings to do the bias's job, and proposes monitoring b, t and the start loss"],
    flags: ["Suggests a larger batch as the only fix", "Lowers the learning rate without looking at the initialization"],
    follow: ["Would the softmax have the same problem?", "What would a much too negative bias look like in the logs?", "How many seeds before you trust a 1-point difference?"] },
  { id: "oe-design", code: "S", label: "System design", diff: 3,
    prompt: "You have 2 million radiograph–report pairs and 8 GPUs. Design an image–text pretraining run for retrieval and zero-shot finding detection. Which objective, which towers, which batch, and what will you measure?",
    model: "<p><b>Constraints.</b> 8 GPUs means a global batch in the hundreds to low thousands with standard training; the softmax's small-batch penalty would hurt. Reports are long and structured; findings are small and local.</p><p><b>Objective.</b> Sigmoid loss with \\(b_0 = -\\log(N-1)\\) for the chosen N, learnable t and b. If budget allows, add a small caption decoder (CoCa or CapPa style) on report sentences: it forces fine-grained findings and laterality that a contrastive loss may skip, and it is dropped at deployment (about 18% more training compute in CoCa's ablation).</p><p><b>Towers.</b> Start the image tower from a strong domain or general self-supervised encoder (11.5) rather than from scratch; consider LiT (locked) as a fast baseline, then unlock with a small learning rate if probes show missing findings. Text tower from a clinical language model. Use FLIP-style patch dropping or gradient checkpointing to raise the batch; NaFlex-like handling if images vary in shape.</p><p><b>Data.</b> Split reports into finding sentences to get more, cleaner pairs; de-duplicate patients across splits.</p><p><b>Measure.</b> Retrieval recall@k both ways on held-out patients, zero-shot AUROC per finding, linear-probe AUROC, robustness across hospitals and scanners, and 3–5 seeds per configuration. Compare against a softmax baseline at the same batch and examples seen.</p>",
    must: ["Chooses a loss with a reason tied to the small batch", "Initializes from a pretrained image tower and discusses locking", "Defines retrieval and per-finding metrics on patient-level splits"],
    nice: ["Mentions memory tricks (patch dropping, checkpointing) to raise the batch"],
    senior: ["Considers a captioning or localization auxiliary objective for fine findings, and plans matched comparisons with seeds"],
    flags: ["Plans a 32k batch on 8 GPUs without saying how", "Evaluates on random image splits that leak patients"],
    follow: ["When would you lock the image tower?", "How would you handle reports that describe several images?", "What does the decoder cost at inference?"] },
  { id: "oe-paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Walk me through SigLIP 2: what each ingredient adds, how you know, and how it relates to CoCa and CapPa.",
    model: "<p>SigLIP 2 keeps SigLIP's sigmoid loss and adds: (1) a LocCa decoder trained from the start on captioning, referring expressions (phrase → box) and grounded captioning (box → phrase), with pseudo-boxes from an open-vocabulary detector, cross-attending to patch tokens; (2) SILC-style self-distillation and TIPS-style masked prediction in the last 20% of training; (3) multilingual WebLI (10 B images, 109 languages, 90/10 English mix); (4) NaFlex for native aspect ratio; (5) ACID data selection for the small models. Evidence: against SigLIP at the same So400m size, zero-shot ImageNet rises by about 1 point (82.2 → 83.2 at 224 px), COCO text-to-image by 4.3 (50.8 → 55.1), ADE20k by 4.2 (37.6 → 41.8), NYUv2 depth error falls (0.576 → 0.493), and RefCOCO at L/16 jumps from 67.33 to 86.04. The gains are largest where the new objectives aim: localization and dense features. The paper doesn't give a clean per-ingredient ablation of all of them in one table, so attributing every point is hard.</p><p>Relation to CoCa and CapPa: all three combine or replace contrastive learning with a generative decoder. CoCa trains both losses jointly and keeps the decoder; CapPa shows captioning alone competes on features and wins on word order, and contributes parallel prediction, which SigLIP 2 uses for half its captions. SigLIP 2 uses the decoder purely as a training signal and discards it, so the released encoder costs the same as SigLIP's.</p>",
    must: ["Lists the decoder, late self-distillation/masking, multilingual data and NaFlex", "Gives at least two numbers against SigLIP at matched size", "Relates it to CoCa and CapPa"],
    nice: ["Mentions the decoder isn't released and parallel prediction at 50%"],
    senior: ["Notes the limits of attribution (no clean ablation of every ingredient) and the small multilingual retrieval trade-off vs mSigLIP"],
    flags: ["Claims the sigmoid loss itself produced the dense gains", "Confuses SigLIP 2 with a captioning model at inference"],
    follow: ["Why add distillation only at the end?", "Why do boxes written as text improve patch features?", "Would you use SigLIP 2 or DINOv3 for segmentation?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m12-l02",
  setup() {
    Sig.init(); Comm.init(); Lab.init(); ObjMap.init();
    Course.onTheme(() => { Sig.render(); Comm.render(); Lab.render(); ObjMap.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
