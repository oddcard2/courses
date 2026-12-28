/* Lesson 13.4 · Conditional and image-to-image GANs */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";

/* theme colour of a CSS variable as [r, g, b], for painting canvases (as in lesson 3.7) */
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
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

/* ================= Computations (also run in Node for the checks) ================= */
/* IG4CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lesson 3.7 and 13.3) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ---------- PatchGAN receptive field (lesson 0.5's recurrence) ----------
   Each layer {k, s, p}. r_l = r_{l-1} + (k_l - 1) j_{l-1}, j_l = j_{l-1} s_l, out = floor((in + 2p - k) / s) + 1. */
function ig4Stack(nDown, k) {
  if (nDown < 0) return [{ k: 1, s: 1, p: 0, c: 64 }, { k: 1, s: 1, p: 0, c: 128 }, { k: 1, s: 1, p: 0, c: 1 }]; /* PixelGAN: 1x1 convs */
  const L = [], p = k === 4 ? 1 : 1;
  for (let i = 0; i < nDown; i++) L.push({ k, s: 2, p, c: Math.min(64 << i, 512) });
  L.push({ k, s: 1, p, c: Math.min(64 << nDown, 512) });
  L.push({ k, s: 1, p, c: 1 });
  return L;
}
function ig4RF(layers, inSize) {
  let r = 1, j = 1, n = inSize; const rows = [];
  for (const l of layers) { r = r + (l.k - 1) * j; j = j * l.s; n = Math.floor((n + 2 * l.p - l.k) / l.s) + 1; rows.push({ k: l.k, s: l.s, c: l.c, r, j, n }); }
  return rows;
}
/* weights of a stack (bias ignored); a conditional PatchGAN reads input and output concatenated: 3 + 3 = 6 channels */
function ig4Params(layers, cin0) { let cin = cin0 || 6, P = 0; for (const l of layers) { P += l.k * l.k * cin * l.c; cin = l.c; } return P; }

/* ---------- Two-answer (ambiguous) targets: what L2, L1 and an adversarial loss pick ----------
   A row of N pixels; the valid outputs are a family of signals with weights.
   kind 0: two colours (+A with probability p, otherwise -A); kind 1: a step edge at a position uniform in a window of w pixels;
   kind 2: a texture A sin(2 pi f x / N + phase) with a uniform phase. */
const IG4_N = 64, IG4_A = 0.8;
function ig4Family(kind, amb) {
  const N = IG4_N, A = IG4_A, F = [];
  if (kind === 0) {
    const p = amb; F.push({ w: p, y: new Float64Array(N).fill(A) }); F.push({ w: 1 - p, y: new Float64Array(N).fill(-A) });
  } else if (kind === 1) {
    const w = Math.max(1, Math.round(amb)), c0 = N / 2 - w / 2;
    for (let i = 0; i < w; i++) { const e = c0 + i + 0.5, y = new Float64Array(N); for (let x = 0; x < N; x++) y[x] = (x + 0.5 < e) ? -A : A; F.push({ w: 1 / w, y }); }
  } else {
    const M = 360, f = 4;
    for (let m = 0; m < M; m++) { const ph = 2 * Math.PI * m / M, y = new Float64Array(N); for (let x = 0; x < N; x++) y[x] = A * Math.sin(2 * Math.PI * f * (x + 0.5) / N + ph); F.push({ w: 1 / M, y }); }
  }
  return F;
}
/* per-pixel weighted mean and weighted median (on a tie every value between the two middle answers is optimal for L1; we return the lower one) */
function ig4Mean(F) { const N = F[0].y.length, m = new Float64Array(N); for (const f of F) for (let x = 0; x < N; x++) m[x] += f.w * f.y[x]; return m; }
function ig4Median(F) {
  const N = F[0].y.length, out = new Float64Array(N);
  for (let x = 0; x < N; x++) {
    const v = F.map(f => [f.y[x], f.w]).sort((a, b) => a[0] - b[0]);
    let c = 0;
    for (let i = 0; i < v.length; i++) {
      c += v[i][1];
      if (c >= 0.5 - 1e-12) { out[x] = v[i][0]; break; }
    }
  }
  return out;
}
/* expected per-pixel squared and absolute error of a prediction g against the family; distance (RMS) to the nearest valid output */
function ig4Score(F, g) {
  const N = g.length; let mse = 0, mae = 0, near = Infinity;
  for (const f of F) {
    let s2 = 0, s1 = 0; for (let x = 0; x < N; x++) { const d = f.y[x] - g[x]; s2 += d * d; s1 += Math.abs(d); }
    mse += f.w * s2 / N; mae += f.w * s1 / N; near = Math.min(near, Math.sqrt(s2 / N));
  }
  return { mse, mae, near };
}
/* one member drawn with its weight (a generator with noise samples a valid output) */
function ig4Draw(F, u) { let r = u(), c = 0; for (const f of F) { c += f.w; if (r <= c) return f.y; } return F[F.length - 1].y; }
/* the most probable member (what a deterministic generator settles on under the adversarial loss, M1 and the two-colour case) */
function ig4Mode(F) { let b = F[0]; for (const f of F) if (f.w > b.w + 1e-12) b = f; return b.y; }
/* Jensen-Shannon divergence (nats) between the two-point answer distribution {p, 1-p} and a deterministic output at one answer or elsewhere */
function ig4JS(p, at) {
  const lg = (a, b) => a > 0 ? a * Math.log(a / b) : 0;
  if (at === 0) { const m1 = (p + 1) / 2, m2 = (1 - p) / 2; return 0.5 * (lg(p, m1) + lg(1 - p, m2)) + 0.5 * lg(1, m1); }
  if (at === 1) { const m1 = p / 2, m2 = (2 - p) / 2; return 0.5 * (lg(p, m1) + lg(1 - p, m2)) + 0.5 * lg(1, m2); }
  return Math.log(2);
}

/* ---------- The shared 2D toy of module 13 (ring of 8 Gaussians, radius 2, sd 0.1) and its measures ---------- */
const TOY_SD = 0.1, TOY_R = 0.3;
function toyCentres(toy) {
  const c = [];
  if (toy === "ring") for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  else for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) c.push([i, j]);
  return c;
}
/* ig4ModeHist: the per-mode frequency histogram, defined as in lesson 13.3.
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target 1/K per mode, 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function ig4ModeHist(pts, centres) {
  const n = pts.length / 2, K = centres.length, cnt = new Array(K).fill(0); let out = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1]; let best = -1, bd = TOY_R * TOY_R;
    for (let k = 0; k < K; k++) { const dx = x - centres[k][0], dy = y - centres[k][1], d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = k; } }
    if (best < 0) out++; else cnt[best]++;
  }
  const share = cnt.map(c => c / n), outside = out / n, t = 1 / K;
  let tv = outside; for (const s of share) tv += Math.abs(s - t); tv /= 2;
  let modes = 0; for (const s of share) if (s >= 0.01) modes++;
  return { share, outside, target: t, tv, modes, good: 1 - outside, n };
}

/* ---------- Cycle-consistency toy ----------
   Domain X: an inner ring, 8 Gaussians at radius 1 with sd 0.05 (mode k at angle k * 45 deg).
   Domain Y: the shared ring (radius 2, sd 0.1). The intended pairing sends X's mode k to Y's mode k.
   Candidate maps: G(x) = 2 R(j * 45 deg) S x, with S the reflection across the horizontal axis (or the identity); F = G^-1.
   Every one of the 16 maps pushes p_X exactly onto p_Y and has zero cycle loss. */
const IG4_NX = 2000;
function ig4XSamples(seed, n) {
  const u = rngU(seed * 7919 + 11), g = gauss(rngU(seed * 104723 + 17)), p = new Float64Array(2 * n), lab = new Int8Array(n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * 8); lab[i] = k; p[2 * i] = Math.cos(k * Math.PI / 4) + 0.05 * g(); p[2 * i + 1] = Math.sin(k * Math.PI / 4) + 0.05 * g(); }
  return { p, lab };
}
function ig4Map(j, refl) {
  const c = Math.cos(j * Math.PI / 4), s = Math.sin(j * Math.PI / 4), r = refl ? -1 : 1;
  /* G(x) = 2 R (x1, r x2) */
  const G = (x, y) => [2 * (c * x - s * r * y), 2 * (s * x + c * r * y)];
  /* F(y) = S R^-1 y / 2 */
  const F = (x, y) => { const a = (c * x + s * y) / 2, b = (-s * x + c * y) / 2; return [a, r * b]; };
  return { G, F, partner: (k) => ((refl ? j - k : j + k) % 8 + 8) % 8 };
}
function ig4Cycle(j, refl, seed) {
  const { p, lab } = ig4XSamples(seed, IG4_NX), m = ig4Map(j, refl), n = IG4_NX, q = new Float64Array(2 * n), C = toyCentres("ring");
  let cyc = 0, disp = 0, ok = 0;
  for (let i = 0; i < n; i++) {
    const g = m.G(p[2 * i], p[2 * i + 1]); q[2 * i] = g[0]; q[2 * i + 1] = g[1];
    const b = m.F(g[0], g[1]); cyc += Math.abs(b[0] - p[2 * i]) + Math.abs(b[1] - p[2 * i + 1]);
    disp += Math.hypot(g[0] - p[2 * i], g[1] - p[2 * i + 1]);
    /* intended partner of mode k is Y's mode k; count samples whose nearest Y centre is that one */
    let best = 0, bd = Infinity; for (let k = 0; k < 8; k++) { const d = (g[0] - C[k][0]) ** 2 + (g[1] - C[k][1]) ** 2; if (d < bd) { bd = d; best = k; } }
    if (best === lab[i]) ok++;
  }
  return { x: p, lab, y: q, hist: ig4ModeHist(q, C), cyc: cyc / n, disp: disp / n, pair: ok / n };
}
/* reference: 2,000 samples from the target ring itself (sampling noise of the histogram) */
function ig4TargetSamples(seed, n) {
  const C = toyCentres("ring"), u = rngU(seed * 104729 + 3), g = gauss(rngU(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * C.length); p[2 * i] = C[k][0] + TOY_SD * g(); p[2 * i + 1] = C[k][1] + TOY_SD * g(); }
  return p;
}

/* ---------- Perception-distortion: Blau and Michaeli's Gaussian example (their Example 1, Eq. 41) ----------
   X ~ N(0, 1), Y = X + N with N ~ N(0, s2), estimator Xhat = a Y, distortion = MSE, perception = KL(p_X || p_Xhat). */
function ig4PD(s2) {
  const v = 1 + s2, Dmin = s2 / v, D0 = 2 - 2 / Math.sqrt(v);
  const aPlus = (D) => (1 + Math.sqrt(Math.max(0, D * v - s2))) / v;
  const dKL = (a) => Math.log(Math.abs(a) * Math.sqrt(v)) + 1 / (2 * a * a * v) - 0.5;
  const P = (D) => D >= D0 ? 0 : dKL(aPlus(D));
  return { Dmin, D0, Dpost: 2 * Dmin, P, aMMSE: 1 / v, PMMSE: dKL(1 / v) };
}
/* IG4CORE-END */

/* ================= Widget 1: L2 against L1 against adversarial on ambiguous targets ================= */
const Amb = (function () {
  let kind = 0, p = 0.7, w = 16, draw = 1;
  function show(el, on) { if (el) el.style.display = on ? "" : "none"; }
  function render() {
    const svg = $("#ig4AmbSvg"); if (!svg) return;
    svg.innerHTML = "";
    const F = ig4Family(kind, kind === 0 ? p : w), mean = ig4Mean(F), med = ig4Median(F);
    const sample = ig4Draw(F, rngU(9973 * draw + 7 * kind + 1));
    const N = IG4_N, x0 = 44, x1 = 548, y0 = 16, y1 = 216;
    const X = (i) => x0 + (i + 0.5) / N * (x1 - x0), Y = (v) => y0 + (1 - (v + 1) / 2) * (y1 - y0);
    const ink = css("--ink"), line = css("--line"), muted = css("--muted"), acc = css("--accent"), good = css("--good"), hot = css("--hot");
    [-1, -0.5, 0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": v === 0 ? 1 : 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "pixel position (64 pixels)");
    const path = (y, col, wd, dash, op) => {
      let d = ""; for (let i = 0; i < N; i++) d += (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(y[i]).toFixed(1);
      const a = { d, fill: "none", stroke: col, "stroke-width": wd, "stroke-linejoin": "round" }; if (dash) a["stroke-dasharray"] = dash; if (op) a.opacity = op;
      svgEl("path", a, svg);
    };
    /* a few valid outputs */
    const step = Math.max(1, Math.floor(F.length / 6));
    for (let i = 0; i < F.length; i += step) path(F[i].y, muted, 1, null, 0.6);
    path(sample, hot, 2.5);
    path(mean, acc, 2.5);
    path(med, good, 2, "6 4");
    const rows = [["L2 (squared error) optimum: the mean", mean], ["L1 (absolute error) optimum: the median", med], ["Adversarial: one valid output (a sample)", sample]];
    let h = "<tr><th>Prediction</th><th class=\"num\">Expected squared error</th><th class=\"num\">Expected absolute error</th><th class=\"num\">Distance to nearest valid output</th></tr>";
    for (const r of rows) { const s = ig4Score(F, r[1]); h += `<tr><td>${r[0]}</td><td class="num">${s.mse.toFixed(3)}</td><td class="num">${s.mae.toFixed(3)}</td><td class="num">${s.near.toFixed(3)}</td></tr>`; }
    if (kind === 0) {
      h += `<tr><td colspan="4" class="small">Deterministic generator, Jensen–Shannon divergence to the answer distribution: at the first colour ${ig4JS(p, 0).toFixed(3)}, at the second ${ig4JS(p, 1).toFixed(3)}, anywhere else ${ig4JS(p, 2).toFixed(3)} (= log 2). A generator with noise that outputs the first colour with probability ${p.toFixed(2)} reaches 0.</td></tr>`;
    }
    $("#ig4AmbTab").innerHTML = h;
    show($("#ig4AmbPWrap"), kind === 0); show($("#ig4AmbWWrap"), kind === 1);
  }
  function init() {
    segInit("ig4AmbKind", kind, (v) => { kind = v; render(); });
    $("#ig4AmbP").addEventListener("input", (ev) => { p = +ev.target.value; $("#ig4AmbPo").textContent = p.toFixed(2); render(); });
    $("#ig4AmbW").addEventListener("input", (ev) => { w = +ev.target.value; $("#ig4AmbWo").textContent = String(w); render(); });
    $("#ig4AmbDraw").addEventListener("click", () => { draw++; render(); });
    $("#ig4AmbPo").textContent = p.toFixed(2); $("#ig4AmbWo").textContent = String(w);
    render();
  }
  return { init, render };
})();

/* ================= Widget 2: PatchGAN receptive field ================= */
/* pix2pix table 3, Cityscapes labels -> photo: per-pixel acc., per-class acc., class IoU */
const IG4_FCN = { "-1": [0.39, 0.15, 0.10], "1": [0.65, 0.21, 0.17], "3": [0.66, 0.23, 0.17], "5": [0.42, 0.16, 0.11] };
const Rf = (function () {
  let n = 3, k = 4, inSize = 256, setPre = null;
  function render() {
    const svg = $("#ig4RfSvg"); if (!svg) return;
    const L = ig4Stack(n, k), rows = ig4RF(L, inSize), last = rows[rows.length - 1];
    if (setPre) setPre(k === 4 && IG4_FCN[String(n)] ? n : "none");
    $("#ig4RfN").value = Math.max(0, n); $("#ig4RfNo").textContent = n < 0 ? "1 × 1" : String(n);
    let h = "<tr><th>Layer</th><th class=\"num\">Kernel</th><th class=\"num\">Stride</th><th class=\"num\">Channels</th><th class=\"num\">Field r</th><th class=\"num\">Jump j</th><th class=\"num\">Output</th></tr>";
    rows.forEach((r, i) => { h += `<tr><td>${i === rows.length - 1 ? "output" : "conv " + (i + 1)}</td><td class="num">${r.k}</td><td class="num">${r.s}</td><td class="num">${r.c}</td><td class="num">${r.r}</td><td class="num">${r.j}</td><td class="num">${r.n} × ${r.n}</td></tr>`; });
    $("#ig4RfTab").innerHTML = h;
    /* drawing: the input as a square, the field of the central output unit, the next unit's field */
    svg.innerHTML = "";
    const S = 236, ox = 32, oy = 32, sc = S / inSize, ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), line = css("--line"), sunk = css("--sunk");
    svgEl("rect", { x: ox, y: oy, width: S, height: S, fill: sunk, stroke: ink, "stroke-width": 1 }, svg);
    for (let g = 1; g < 8; g++) { svgEl("line", { x1: ox + g * S / 8, y1: oy, x2: ox + g * S / 8, y2: oy + S, stroke: line, "stroke-width": 0.5 }, svg); svgEl("line", { x1: ox, y1: oy + g * S / 8, x2: ox + S, y2: oy + g * S / 8, stroke: line, "stroke-width": 0.5 }, svg); }
    /* centre of output unit u along one axis, in input pixels: (u) * j + offset; offset from padding: centre of the unit-0 field */
    let off = 0; { let jj = 1; for (const l of L) { off += ((l.k - 1) / 2 - l.p) * jj; jj *= l.s; } }
    const u = Math.floor(last.n / 2), c0 = u * last.j + off, c1 = (u + 1) * last.j + off, r = last.r;
    const box = (c, col, dash) => {
      const a = Math.max(0, c - r / 2 + 0.5), b = Math.min(inSize, c + r / 2 + 0.5);
      const at = { x: ox + a * sc, y: oy + a * sc, width: Math.max(1.5, (b - a) * sc), height: Math.max(1.5, (b - a) * sc), fill: "none", stroke: col, "stroke-width": 2 };
      if (dash) at["stroke-dasharray"] = "5 3"; svgEl("rect", at, svg);
    };
    box(c0, acc, null); if (last.n > 1) box(c1, hot, true);
    txt(svg, { x: ox, y: 20, class: "rs-t" }, `${inSize} × ${inSize} input · field ${r} × ${r}`);
    txt(svg, { x: ox, y: oy + S + 22, class: "rs-n" }, `solid: one output's field; dashed: its neighbour, ${last.j} px away`);
    const fcn = k === 4 ? IG4_FCN[String(n)] : null, P = ig4Params(L);
    const cover = Math.min(1, r / inSize);
    $("#ig4RfRes").innerHTML = resHTML([
      ["Receptive field", r + " × " + r, r >= inSize ? "covers the whole input (an ImageGAN)" : r === 1 ? "one pixel: colour only" : pct(cover * cover, 1) + " of the image area"],
      ["Output grid", last.n + " × " + last.n, (last.n * last.n).toLocaleString("en-US") + " real/fake decisions, averaged"],
      ["Overlap of neighbours", last.n > 1 ? Math.max(0, r - last.j) + " px" : "–", "jump " + last.j + " px"],
      ["Weights", (P / 1e6).toFixed(P < 1e5 ? 4 : 2) + " M", "6 input channels, no biases"],
      ["FCN-score (pix2pix table 3)", fcn ? fcn[0].toFixed(2) : "not trained", fcn ? "per-class " + fcn[1].toFixed(2) + ", IoU " + fcn[2].toFixed(2) : "only the four presets were reported"]
    ]);
  }
  function init() {
    setPre = segInit("ig4RfPre", n, (v) => { n = v; k = 4; segK(4); render(); });
    const segK = segInit("ig4RfK", k, (v) => { k = v; if (n < 0) n = 3; render(); });
    segInit("ig4RfIn", inSize, (v) => { inSize = v; render(); });
    $("#ig4RfN").addEventListener("input", (ev) => { n = +ev.target.value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 3: cycle consistency on the ring ================= */
function ig4DrawHist(svg, h, label) {
  svg.innerHTML = "";
  const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
  const K = h.share.length, t = h.target;
  const x0 = 34, x1 = 286, y0 = 30, y1 = 170, ox0 = 310, ox1 = 346;
  let top = Math.max(2 * t, ...h.share); top = Math.ceil(top * 100 / (top > 0.2 ? 10 : 2)) * (top > 0.2 ? 10 : 2) / 100;
  const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
  txt(svg, { x: 4, y: 14, class: "rs-t" }, (label ? label + " · " : "") + "TV distance to the target " + h.tv.toFixed(3));
  [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (100 * v).toFixed(top < 0.1 ? 1 : 0) + "%"); });
  const w = (x1 - x0) / K;
  h.share.forEach((s, k) => {
    const x = x0 + k * w;
    svgEl("rect", { x: x + w * 0.15, y: Y(s), width: w * 0.7, height: y1 - Y(s), fill: acc }, svg);
    svgEl("rect", { x: x + w * 0.08, y: Y(t), width: w * 0.84, height: y1 - Y(t), fill: "none", stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(k + 1));
  });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target " + (100 * t).toFixed(1) + "%)");
  [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: ox1 + 2, y: Yo(v) + 4, class: "rs-n" }, Math.round(100 * v) + ""); });
  svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
  svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 0));
  txt(svg, { x: (ox0 + ox1) / 2, y: y0 - 6, "text-anchor": "middle", class: "rs-n" }, "%");
}
const Cyc = (function () {
  let j = 0, refl = false, seed = 1, setJ = null;
  function drawCanvas(r) {
    const cv = $("#ig4CycCv"), ctx = cv && cv.getContext ? cv.getContext("2d") : null; if (!ctx) return;
    const W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
    ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
    const C = toyCentres("ring"), ink = rgbOf("--ink"), good = rgbOf("--good"), hot = rgbOf("--hot"), muted = rgbOf("--muted");
    ctx.strokeStyle = rgba(ink, 0.55); ctx.setLineDash([3, 3]);
    for (const c of C) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.setLineDash([]);
    const m = ig4Map(j, refl);
    /* X samples (inner ring) in grey, Y samples coloured by whether they reached their intended mode */
    for (let i = 0; i < r.lab.length; i++) {
      ctx.fillStyle = rgba(muted, 0.45); ctx.fillRect(X(r.x[2 * i]) - 1, Y(r.x[2 * i + 1]) - 1, 2, 2);
      const ok = m.partner(r.lab[i]) === r.lab[i];
      ctx.fillStyle = rgba(ok ? good : hot, 0.5); ctx.fillRect(X(r.y[2 * i]) - 1.5, Y(r.y[2 * i + 1]) - 1.5, 3, 3);
    }
    /* arrows from each X centre to its image, and labels */
    ctx.font = "11px " + (css("--font-mono") || "monospace"); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, xs = Math.cos(a), ys = Math.sin(a), g = m.G(xs, ys), ok = m.partner(k) === k;
      ctx.strokeStyle = rgba(ok ? good : hot, 0.9); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(X(xs * 1.08), Y(ys * 1.08)); ctx.lineTo(X(g[0] * 0.9), Y(g[1] * 0.9)); ctx.stroke();
      ctx.fillStyle = rgba(ink, 1);
      ctx.fillText(String(k + 1), X(xs * 0.72), Y(ys * 0.72));
      ctx.fillText(String(k + 1), X(C[k][0] * 1.27), Y(C[k][1] * 1.27));
    }
  }
  function render() {
    if (!$("#ig4CycHist")) return;
    const r = ig4Cycle(j, refl, seed);
    drawCanvas(r);
    ig4DrawHist($("#ig4CycHist"), r.hist, "translated X samples");
    $("#ig4CycRes").innerHTML = resHTML([
      ["Cycle loss", r.cyc < 1e-12 ? r.cyc.toExponential(1) : r.cyc.toFixed(4), "mean |F(G(x)) − x|, L1"],
      ["Modes covered", r.hist.modes + " / 8", "≥ 1% of samples within 0.3"],
      ["Good samples", pct(r.hist.good), "within 0.3 of a Y centre"],
      ["Mapped to the intended mode", pct(r.pair), "X mode k → Y mode k"],
      ["Mean distance moved", r.disp.toFixed(2), "|G(x) − x|; smallest for the intended map"]
    ]);
  }
  function init() {
    setJ = segInit("ig4CycJ", j, (v) => { j = v; render(); });
    $("#ig4CycRef").addEventListener("change", (ev) => { refl = ev.target.checked; render(); });
    $("#ig4CycSeed").addEventListener("input", (ev) => { seed = +ev.target.value; $("#ig4CycSeedo").textContent = String(seed); render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 4: the perception-distortion plane ================= */
/* SRGAN (Ledig et al. 2017) table 2, 4x upscaling: [name, PSNR dB, MOS]; Set14 also has table 1's content-loss variants */
const IG4_SRGAN = {
  bsd: [["Nearest", 25.02, 1.11], ["Bicubic", 25.94, 1.47], ["SRCNN", 26.68, 1.87], ["SelfExSR", 26.83, 1.89], ["DRCN", 27.21, 2.12], ["ESPCN", 27.02, 2.01], ["SRResNet", 27.58, 2.29], ["SRGAN", 25.16, 3.56]],
  bsdHR: 4.46,
  set14: [["Nearest", 24.64, 1.20], ["Bicubic", 25.99, 1.80], ["SRCNN", 27.18, 2.26], ["SelfExSR", 27.45, 2.34], ["DRCN", 28.02, 2.84], ["ESPCN", 27.66, 2.52], ["SRResNet", 28.49, 2.98], ["SRGAN-MSE", 26.92, 3.43], ["SRGAN-VGG22", 26.44, 3.57], ["SRGAN (VGG54)", 26.02, 3.72]],
  set14HR: 4.32
};
/* PIRM 2018 challenge (Blau et al. 2018) table 1, top three per region on the test set: [team, region, rank, RMSE, PI] */
const IG4_PIRM = [["IPCV", 1, "1", 11.48, 2.709], ["Yonsei-MCML", 1, "2", 11.44, 2.750], ["SuperSR", 1, "3 (tie)", 11.50, 2.933],
  ["TTI", 2, "1", 12.40, 2.199], ["IPCV", 2, "2 (tie)", 12.47, 2.275], ["Yonsei-MCML", 2, "2 (tie)", 12.41, 2.279],
  ["SuperSR", 3, "1", 15.30, 1.978], ["BOE", 3, "2", 14.24, 2.019], ["IPCV", 3, "3", 15.26, 2.013]];
/* frontier: points not beaten on both axes; better = (bx, by) functions give "larger is better" values */
function ig4Front(pts, bx, by) { return pts.map(p => !pts.some(q => q !== p && bx(q) >= bx(p) && by(q) >= by(p) && (bx(q) > bx(p) || by(q) > by(p)))); }
const Pd = (function () {
  let set = 0, s2 = 1;
  function axes(svg, X, Y, xt, yt, x0, x1, y0, y1, xs, ys) {
    const line = css("--line");
    xs.forEach(v => { svgEl("line", { x1: X(v), y1: y0, x2: X(v), y2: y1, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)); });
    ys.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 30, "text-anchor": "middle", class: "rs-n" }, xt);
    txt(svg, { x: x0, y: y0 - 8, class: "rs-n" }, yt);
  }
  function render() {
    const svg = $("#ig4PdSvg"); if (!svg) return;
    svg.innerHTML = "";
    const ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), muted = css("--muted"), soft = css("--hot-soft");
    const x0 = 64, x1 = 540, y0 = 26, y1 = 284;
    $("#ig4PdSWrap").style.display = set === 3 ? "" : "none";
    let tab = "", cap = "";
    if (set <= 1) {
      const P = set === 0 ? IG4_SRGAN.bsd : IG4_SRGAN.set14, HR = set === 0 ? IG4_SRGAN.bsdHR : IG4_SRGAN.set14HR;
      const lo = set === 0 ? 24.5 : 24, hi = set === 0 ? 28 : 29;
      /* distortion axis: PSNR decreasing to the right; perception axis: MOS increasing downward */
      const X = (v) => x0 + (hi - v) / (hi - lo) * (x1 - x0), Y = (m) => y0 + (m - 1) / 4 * (y1 - y0);
      axes(svg, X, Y, "PSNR, dB  (more distortion →)", "MOS, 1–5  (more realistic ↓)", x0, x1, y0, y1, set === 0 ? [25, 26, 27, 28] : [24, 25, 26, 27, 28, 29], [1, 2, 3, 4, 5]);
      svgEl("line", { x1: x0, y1: Y(HR), x2: x1, y2: Y(HR), stroke: good, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
      txt(svg, { x: x1 - 4, y: Y(HR) - 6, "text-anchor": "end", class: "rs-n" }, `real images: MOS ${HR.toFixed(2)}, PSNR ∞`);
      const fr = ig4Front(P, p => p[1], p => p[2]);
      const F = P.filter((p, i) => fr[i]).sort((a, b) => b[1] - a[1]);
      let d = ""; F.forEach((p, i) => d += (i ? "L" : "M") + X(p[1]).toFixed(1) + " " + Y(p[2]).toFixed(1));
      svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
      P.forEach((p, i) => {
        svgEl("circle", { cx: X(p[1]), cy: Y(p[2]), r: 4.5, fill: fr[i] ? acc : muted }, svg);
        const right = X(p[1]) < x1 - 90;
        txt(svg, { x: X(p[1]) + (right ? 7 : -7), y: Y(p[2]) + ((i % 2) ? 12 : -6), "text-anchor": right ? "start" : "end", class: "rs-n" }, p[0]);
      });
      tab = "<tr><th>Method</th><th class=\"num\">PSNR, dB</th><th class=\"num\">MOS</th><th>On the frontier</th></tr>" + P.map((p, i) => `<tr><td>${p[0]}</td><td class="num">${p[1].toFixed(2)}</td><td class="num">${p[2].toFixed(2)}</td><td>${fr[i] ? "yes" : "no"}</td></tr>`).join("");
      cap = set === 0 ? "SRGAN's table 2, BSD100, 4× upscaling: PSNR and mean opinion score (26 raters, 1 to 5). The blue line joins the methods no other method beats on both."
        : "SRGAN's tables 1 and 2, Set14, 4× upscaling. SRGAN-MSE and SRGAN-VGG22 are table 1's variants with other content losses; SRGAN (VGG54) is the published model in both tables.";
    } else if (set === 2) {
      const X = (v) => x0 + (v - 11) / (16 - 11) * (x1 - x0), Y = (v) => y0 + (3.1 - v) / (3.1 - 1.8) * (y1 - y0);
      /* here lower PI is better, so better is downward: y increases as PI decreases */
      axes(svg, X, Y, "RMSE  (more distortion →)", "perceptual index PI  (more realistic ↓)", x0, x1, y0, y1, [11, 12, 13, 14, 15, 16], [1.8, 2.2, 2.6, 3.0]);
      [11.5, 12.5, 16].forEach((t, i) => { svgEl("line", { x1: X(t), y1: y0, x2: X(t), y2: y1, stroke: hot, "stroke-width": 1.2, "stroke-dasharray": "5 4" }, svg); txt(svg, { x: X(t) - 4, y: y0 + 12, "text-anchor": "end", class: "rs-n" }, "region " + (i + 1) + " ≤ " + t); });
      const fr = ig4Front(IG4_PIRM, p => -p[3], p => -p[4]);
      const F = IG4_PIRM.filter((p, i) => fr[i]).sort((a, b) => a[3] - b[3]);
      let d = ""; F.forEach((p, i) => d += (i ? "L" : "M") + X(p[3]).toFixed(1) + " " + Y(p[4]).toFixed(1));
      svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
      IG4_PIRM.forEach((p, i) => {
        svgEl("circle", { cx: X(p[3]), cy: Y(p[4]), r: 4.5, fill: fr[i] ? acc : muted }, svg);
        const right = X(p[3]) < x1 - 110;
        txt(svg, { x: X(p[3]) + (right ? 7 : -7), y: Y(p[4]) + ((i % 3) - 1) * 11 + 4, "text-anchor": right ? "start" : "end", class: "rs-n" }, p[0]);
      });
      tab = "<tr><th>Team</th><th class=\"num\">Region</th><th>Rank</th><th class=\"num\">RMSE</th><th class=\"num\">PI</th><th>On the frontier</th></tr>" + IG4_PIRM.map((p, i) => `<tr><td>${p[0]}</td><td class="num">${p[1]}</td><td>${p[2]}</td><td class="num">${p[3].toFixed(2)}</td><td class="num">${p[4].toFixed(3)}</td><td>${fr[i] ? "yes" : "no"}</td></tr>`).join("");
      cap = "PIRM 2018 perceptual super-resolution challenge (Blau, Mechrez, Timofte, Michaeli and Zelnik-Manor), table 1: the top three entries of each region on the 100-image test set, 4× upscaling. Each region caps the RMSE; PI = ½((10 − Ma) + NIQE), lower is better.";
    } else {
      const G = ig4PD(s2), xa = Math.max(0, G.Dmin - 0.08), xb = G.Dpost + 0.1, ytop = Math.max(0.05, G.PMMSE * 1.15);
      const X = (v) => x0 + (v - xa) / (xb - xa) * (x1 - x0), Y = (v) => y1 - v / ytop * (y1 - y0);
      const tick = (a, b, n) => { const s = (b - a) / n, e = Math.pow(10, Math.floor(Math.log10(s))), st = [1, 2, 5, 10].map(m => m * e).find(m => m >= s); const r = []; for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) r.push(+v.toFixed(6)); return r; };
      axes(svg, X, Y, "MSE  (more distortion →)", "KL(p_X ‖ p_X̂), nats  (more realistic ↓)", x0, x1, y0, y1, tick(xa, xb, 5), tick(0, ytop, 4));
      /* unattainable region: below the curve, for D < D0 */
      let d = "M" + X(G.Dmin).toFixed(1) + " " + Y(0).toFixed(1), c = "";
      const pts = []; for (let i = 0; i <= 120; i++) { const D = G.Dmin + (G.D0 - G.Dmin) * i / 120; pts.push([D, G.P(D)]); }
      pts.forEach((p, i) => { d += "L" + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); c += (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); });
      d += "Z";
      svgEl("path", { d, fill: soft, stroke: "none" }, svg);
      svgEl("rect", { x: x0, y: y0, width: Math.max(0, X(G.Dmin) - x0), height: y1 - y0, fill: soft }, svg);
      c += "L" + X(xb).toFixed(1) + " " + Y(0).toFixed(1);
      svgEl("path", { d: c, fill: "none", stroke: acc, "stroke-width": 2.5 }, svg);
      txt(svg, { x: X(G.Dmin) + 6, y: y1 - 10, class: "rs-n" }, "unattainable");
      const mark = (D, P, lab, col, up) => { svgEl("circle", { cx: X(D), cy: Y(P), r: 5, fill: col }, svg); txt(svg, { x: X(D) + 8, y: Y(P) + (up ? -8 : 16), class: "rs-n" }, lab); };
      mark(G.Dmin, G.PMMSE, `MMSE: MSE ${G.Dmin.toFixed(3)}, KL ${G.PMMSE.toFixed(3)}`, acc, false);
      mark(G.D0, 0, `perfect perception, linear: ${G.D0.toFixed(3)}`, good, true);
      mark(G.Dpost, 0, `posterior sampling: ${G.Dpost.toFixed(3)} = 2 × MMSE`, hot, true);
      tab = "<tr><th>Estimator</th><th class=\"num\">MSE</th><th class=\"num\">KL, nats</th></tr>" +
        `<tr><td>MMSE, X̂ = Y / (1 + σ²)</td><td class="num">${G.Dmin.toFixed(3)}</td><td class="num">${G.PMMSE.toFixed(3)}</td></tr>` +
        `<tr><td>Perfect perception, X̂ = Y / √(1 + σ²)</td><td class="num">${G.D0.toFixed(3)}</td><td class="num">0</td></tr>` +
        `<tr><td>Posterior sampling (theorem 4's estimator)</td><td class="num">${G.Dpost.toFixed(3)}</td><td class="num">0</td></tr>`;
      cap = "Blau and Michaeli's example 1, computed exactly: X ~ N(0, 1), Y = X + N with N ~ N(0, σ²), linear estimators X̂ = aY, perception measured by KL divergence. The curve is P(D) for linear estimators; posterior sampling is not linear and is shown for comparison.";
    }
    $("#ig4PdTab").innerHTML = tab; $("#ig4PdCap").textContent = cap;
  }
  function init() {
    segInit("ig4PdSet", set, (v) => { set = v; render(); });
    $("#ig4PdS").addEventListener("input", (ev) => { s2 = +ev.target.value; $("#ig4PdSo").textContent = s2.toFixed(2); render(); });
    render();
  }
  return { init, render };
})();

/* ================= Cards ================= */
const CARDS = [
  ["Conditional GAN in one line", "G(z, c) and D(x, c): the discriminator judges (image, condition) pairs. Optimum D* = q(x|c)/(q(x|c)+p_g(x|c)); the generator minimizes E_c JS of the conditionals. Without c in D, G may ignore c."],
  ["Projection discriminator", "D(x, c) = y_cᵀ V φ(x) + ψ(φ(x)): the logit of the optimal D is log q(c|x)/p(c|x) + log q(x)/p(x); a log-linear label model turns the first term into an inner product. ImageNet 128: intra-FID 103.1 vs 141.2 (concat), 260.0 (AC-GAN)."],
  ["AC-GAN's weakness", "D also classifies; G maximizes L_C − L_S. L_C rewards images that are easy to classify, a mode-seeking pressure; at 1,000 classes it collapsed (projection paper). Original: 100 models × 10 classes, CIFAR-10 IS 8.25."],
  ["pix2pix recipe", "U-Net generator (8 stride-2 convs to 1 × 1, skips i ↔ n−i), loss cGAN + 100·L1, 70 × 70 PatchGAN on (input, output) concatenated, noise only as dropout (train and test), Adam 2e-4, β₁ 0.5, D loss halved."],
  ["Mean, median, sample", "L2 → conditional mean, L1 → conditional median (per pixel). Two colours 70/30: L2 0.32 grey, L1 the majority. Random-phase texture: both flat (distance A/√2). A sample is valid but has 2 × the mean's MSE."],
  ["pix2pix tables", "FCN per-pixel (Cityscapes labels → photo): L1 0.42, GAN 0.22, cGAN 0.57, L1+cGAN 0.66, real 0.80. Patch size: 1 × 1 0.39, 16 0.65, 70 0.66, 286 0.42. U-Net 0.55 vs encoder-decoder 0.29 (batch 10)."],
  ["PatchGAN receptive field", "4 × 4 convs, strides 2, 2, 2, 1, 1: fields 4, 10, 22, 46, 70; 1 + 3(1+2+4+8+8) = 70. On 256 × 256 with padding 1: 30 × 30 outputs, 8 px apart. 286 = 1 + 3·95."],
  ["pix2pixHD", "2048 × 1024: global G₁ at 1024 × 512 + local enhancer; 3 discriminators at full, ½ and ¼ scale; feature matching L1 on D features (λ 10), optional VGG (λ 10); instance boundary map. Cityscapes mIoU 0.64 vs pix2pix 0.39."],
  ["SPADE", "Normalize per channel (batch statistics), then γ(m), β(m) per channel and pixel from a 2-layer conv net on the label map. A flat label region becomes 0 after IN, whatever the label. FID COCO-Stuff 22.6 vs 111.5 (pix2pixHD)."],
  ["CycleGAN recipe", "G: X→Y, F: Y→X, two PatchGANs, LSGAN loss, cycle L1 with λ = 10, identity 0.5λ for painting → photo, buffer of 50 fakes, batch 1, 100 + 100 epochs. AMT map → photo 26.8% labelled real."],
  ["What cycle consistency cannot do", "Any T with T#p_Y = p_Y gives G = T∘G*, F = G*⁻¹∘T⁻¹ with zero loss: the ring has 16. CycleGAN hides the input as high-frequency noise (Chu et al.); with an imbalanced target it adds or removes tumours (Cohen et al.)."],
  ["CUT", "PatchNCE: output patch vs input patch at the same place, 256 negatives from the same image, τ 0.07, 5 encoder layers + 2-layer MLP. One-sided. Horse → zebra FID 45.5 vs CycleGAN 77.2; 0.24 vs 0.40 s/iter."],
  ["SR GANs", "SRGAN: VGG φ5,4 loss + 10⁻³ adversarial; BSD100 25.16 dB / MOS 3.56 vs SRResNet 27.58 / 2.29. ESRGAN: RRDB without BN, relativistic D, VGG before ReLU, network interpolation. Real-ESRGAN: 2nd-order synthetic degradations, U-Net D + SN."],
  ["Perception–distortion", "P(D) = min d(p_X, p_X̂) s.t. E Δ ≤ D: non-increasing and convex (d convex in its 2nd argument). Perfect perception costs at most 2 × MMSE (posterior sampling), 3.01 dB. PIRM 2018 best PI 2.709 / 2.199 / 1.978 at RMSE ≤ 11.5 / 12.5 / 16."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "l2mean", type: "single", diff: 1,
    stem: "<p>In a colourization training set, one car is red (pixel value +0.8) in 70% of the pairs and blue (−0.8) in 30%. A network trained only with squared error outputs, for that pixel:</p>",
    options: [
      ["+0.8, the more common colour", "That is what absolute error does: the median of two values is one of them. Squared error does not."],
      ["0.32, a grey between the two colours", "Correct. Squared error is minimized by the conditional mean, 0.7·0.8 − 0.3·0.8 = 0.32, a value no training image has."],
      ["0, because the two colours cancel", "Only with a 50/50 split. With 70/30 the mean is pulled toward red."],
      ["A random choice between +0.8 and −0.8, with probability 0.7 and 0.3", "That is a sample, which a generator with noise and an adversarial loss can produce; its expected squared error (1.075) is twice the mean's (0.538), so squared error never prefers it."]
    ], correct: [1],
    explain: "<p>L2 → conditional mean, L1 → conditional median, adversarial loss → a sample (or, for a deterministic generator, the most probable answer).</p>" },
  { id: "condd", type: "single", diff: 1,
    stem: "<p>A class-conditional GAN gives the label to the generator but not to the discriminator. What is the risk?</p>",
    options: [
      ["None: the generator still receives the label", "Receiving it is not the same as being rewarded for using it. The loss is optimal for a generator that ignores the label and draws realistic images of any class."],
      ["The generator may ignore the label, because the discriminator can only check realism, not correspondence", "Correct. With D(x) the optimum depends only on the marginal p_g(x); only D(x, c) can reject a realistic 7 drawn for c = 3."],
      ["Training cannot start, because the networks have different inputs", "Different inputs are normal; nothing breaks mechanically."],
      ["The discriminator overfits to the labels", "It does not see them, so it cannot overfit to them."]
    ], correct: [1],
    explain: "<p>Every model in this lesson feeds the condition to the discriminator: concatenated labels, a projection, or (in pix2pix) the input image concatenated with the output.</p>" },
  { id: "hist", type: "order", diff: 1,
    stem: "<p>Put these in order of their first arXiv version, earliest first.</p>",
    items: ["Conditional GANs (Mirza and Osindero)", "pix2pix", "CycleGAN", "SPADE", "CUT"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>November 2014, November 2016, March 2017, March 2019, July 2020.</p>" },
  { id: "srmos", type: "single", diff: 1,
    stem: "<p>On BSD100 (4×), SRGAN has a PSNR of 25.16 dB, below bicubic interpolation's 25.94 dB, yet its mean opinion score is 3.56 against 1.47. What is the best explanation?</p>",
    options: [
      ["The opinion study was too small to be trusted", "26 raters gave 29,328 ratings; and the pattern repeats on Set5 and Set14."],
      ["PSNR measures distance to the one true image; realistic textures with slightly wrong details are far from it in pixels but look natural, so the two measures can move in opposite directions", "Correct. This is the perception–distortion trade-off: beyond a point, more realism costs distortion."],
      ["SRGAN was trained on a different dataset", "Training data are not the reason; SRResNet, trained the same way with MSE, has the best PSNR and a low MOS."],
      ["Bicubic interpolation adds sharp detail", "Bicubic interpolation is smooth, not sharp: it has the lowest MOS after nearest neighbour (1.47)."]
    ], correct: [1],
    explain: "<p>SRGAN's table 2: SRResNet 27.58 dB / 2.29, SRGAN 25.16 dB / 3.56, real images MOS 4.46.</p>" },
  { id: "rf70", type: "numeric", diff: 2,
    stem: "<p>A discriminator has five 4 × 4 convolutions with strides 2, 2, 2, 1, 1 (the last one outputs one channel). What is the receptive field of one output, in pixels along one side?</p>",
    answer: 70, tol: 0, unit: "px",
    mistakes: { 46: "You stopped before the last (output) convolution, which adds (4 − 1) × 8 = 24.", 94: "That treats the fourth layer as stride 2 too; with strides 2, 2, 2, 1, 1 the jump stays 8 for the last two layers.", 20: "Summing kernel sizes ignores that each layer's step is multiplied by the earlier strides.", 16: "That is the 16 × 16 variant (strides 2, 1, 1)." },
    explain: "<p>r = 1 + 3 × (1 + 2 + 4 + 8 + 8) = 70; step by step 4, 10, 22, 46, 70.</p>" },
  { id: "grid30", type: "numeric", diff: 2,
    stem: "<p>The same 70 × 70 discriminator (4 × 4 kernels, padding 1, strides 2, 2, 2, 1, 1) is applied to a 256 × 256 image pair. How many outputs are there along one side of its output grid?</p>",
    answer: 30, tol: 0, unit: "",
    mistakes: { 32: "That is after the three stride-2 layers only; each stride-1 4 × 4 layer with padding 1 removes one more row.", 31: "One stride-1 layer is still missing.", 1: "A PatchGAN outputs a grid, not one number; the loss averages the grid.", 8: "8 is the jump in pixels between neighbouring outputs, not their number." },
    explain: "<p>(n + 2 − 4)/2 + 1 halves an even size: 256 → 128 → 64 → 32; (n + 2 − 4) + 1 = n − 1: 32 → 31 → 30. So 900 decisions per image.</p>" },
  { id: "pixgan", type: "single", diff: 2,
    stem: "<p>pix2pix tried a 1 × 1 \"PixelGAN\" discriminator, which sees one pixel of the (input, output) pair at a time. What did it change, according to the paper?</p>",
    options: [
      ["Nothing: a 1 × 1 discriminator gives no useful signal", "It does give a signal, about each pixel's colour given the input pixel."],
      ["It made outputs more colourful but did not improve spatial sharpness", "Correct. It sees no spatial structure, only the joint distribution of input and output colours; the paper suggests it as a light colour-histogram matcher. FCN per-pixel score 0.39."],
      ["It made outputs sharper than the 70 × 70 PatchGAN", "Sharpness needs a field that covers edges and textures; 70 × 70 scored 0.66 against 0.39."],
      ["It caused tiling artifacts", "Tiling artifacts were reported for 16 × 16, which sees small structure but not beyond its patch."]
    ], correct: [1],
    explain: "<p>The patch size decides the scale of structure the discriminator can judge: 1 pixel (colour), 16 (local texture, tiling), 70 (the default), 286 (whole image, harder to train).</p>" },
  { id: "spade", type: "single", diff: 2,
    stem: "<p>A label map with a single label everywhere goes through a 1 × 1 convolution and then instance normalization. What comes out?</p>",
    options: [
      ["The label's embedding, scaled to unit variance", "The convolution gives the same value at every pixel; a constant has zero variance and its mean is itself, so nothing of it is left."],
      ["Zeros at every pixel, the same for any label", "Correct. Instance normalization subtracts the per-channel mean over pixels, which is the constant itself. This is SPADE's argument for injecting the map after normalization."],
      ["Values that depend on the label's frequency in the dataset", "Instance normalization uses only this image's statistics."],
      ["Undefined values, because the variance is zero", "Implementations add a small ε to the variance, so the output is 0, not NaN."]
    ], correct: [1],
    explain: "<p>With two labels covering fractions f and 1 − f the normalized values are ±√((1−f)/f) and −√(f/(1−f)): they depend on f, not on which labels they are. SPADE applies γ(m), β(m) after normalization instead.</p>" },
  { id: "cutneg", type: "single", diff: 2,
    stem: "<p>In CUT's PatchNCE loss, where do the negatives for an output patch come from?</p>",
    options: [
      ["Patches of other images in the batch", "The paper tried external negatives (with a MoCo-style memory) and they hurt."],
      ["Other patches of the same input image", "Correct. 256 locations per layer; they share the image's style, so the contrast is about content."],
      ["Generated patches from earlier iterations", "That is the image buffer CycleGAN's discriminator uses, a different mechanism."],
      ["Patches of the target-domain image paired with the input", "There is no paired target image: CUT is unpaired."]
    ], correct: [1],
    explain: "<p>The positive is the input patch at the same location; temperature 0.07; features from five encoder layers through a two-layer MLP.</p>" },
  { id: "pix2pixabl", type: "multi", diff: 3,
    stem: "<p>Which statements are supported by pix2pix's own tables (Cityscapes labels → photo, FCN-scores)? Select all that apply.</p>",
    options: [
      ["L1 + cGAN beats L1 alone in per-pixel accuracy", "Correct. 0.66 against 0.42."],
      ["An unconditional GAN (the discriminator does not see the input) scores lowest of the losses", "Correct. 0.22 per-pixel and 0.01 class IoU: realistic photos that ignore the labels."],
      ["The 286 × 286 ImageGAN discriminator scores best", "Wrong. 0.42, against 0.66 for 70 × 70 and 0.65 for 16 × 16."],
      ["A U-Net beats the same encoder–decoder without skips", "Correct. 0.55 against 0.29 with L1 + cGAN (table 2, batch 10)."],
      ["Feeding a noise vector z made the outputs diverse", "Wrong. The generator learned to ignore z; pix2pix keeps only dropout and reports minor stochasticity."]
    ], correct: [0, 1, 3],
    explain: "<p>Tables 1–3 of the paper. Table 2's numbers come from a run with batch size 10 and are not directly comparable with table 1's.</p>" },
  { id: "proj", type: "multi", diff: 3,
    stem: "<p>About the projection discriminator \\(D(x,c) = \\mathbf{y}_c^\\top V\\phi(x) + \\psi(\\phi(x))\\). Select all correct statements.</p>",
    options: [
      ["It follows from writing the optimal discriminator's logit as log q(c|x)/p(c|x) + log q(x)/p(x) and assuming log-linear label models", "Correct. The difference of class embeddings becomes V; the x-only terms go into ψ."],
      ["The label enters through an inner product with the image features", "Correct. That is the 'projection'."],
      ["It needs a separately trained classifier network", "Wrong. V and ψ are part of the discriminator and trained with the GAN loss (hinge in the paper)."],
      ["It adds a cross-entropy classification loss like AC-GAN's", "Wrong. There is no classification loss; avoiding it is the point, since a classification term rewards easy-to-classify images."],
      ["On ImageNet 128 × 128 it gave a lower intra-FID than concatenating the label (103.1 against 141.2)", "Correct. Table 1, at 450,000 iterations."]
    ], correct: [0, 1, 4],
    explain: "<p>BigGAN used the projection discriminator with class-conditional BatchNorm in the generator (lesson 13.3).</p>" },
  { id: "cyclezero", type: "single", diff: 3,
    stem: "<p>Your CycleGAN reaches a near-zero cycle loss and the discriminators can no longer tell real from translated images. What can you conclude?</p>",
    options: [
      ["The translation is correct: each input maps to its true counterpart", "No. Any distribution-preserving rearrangement T of the target gives the same losses (M4); the ring widget has 16 such maps and one correct one."],
      ["The two generators are close to inverses and the outputs match the target distribution; whether the content correspondence is right needs a separate check", "Correct. Check correspondence with a task model, paired examples, or targeted tests."],
      ["The outputs contain no hidden information about the input", "The opposite can happen: CycleGAN can hide the input in near-invisible high-frequency signals to satisfy the cycle (Chu et al.)."],
      ["The identity loss is no longer needed", "Unrelated: the identity loss constrains colour on target-domain inputs and is about what the losses allow, not about convergence."]
    ], correct: [1],
    explain: "<p>Zero cycle loss proves invertibility, not correctness. The architecture's bias toward small changes usually picks the intended map, which is also why geometric changes (dog → cat) fail.</p>" },
  { id: "post3db", type: "numeric", diff: 3,
    stem: "<p>A super-resolution model is the minimum-MSE estimator for its task. You replace it with an ideal sampler from the exact posterior p(x | y), whose outputs have exactly the natural-image distribution. By how many dB does the PSNR fall?</p>",
    answer: 3.01, tol: 0.05, unit: "dB",
    mistakes: { 6.02: "That would be four times the MSE. Posterior sampling doubles it: E‖X − X̂‖² = 2 D_min.", 0: "Posterior samples are not closer to the truth than the mean; they are farther.", 1.5: "PSNR uses 10 log₁₀ of the MSE ratio: 10 log₁₀ 2 = 3.01, not half of it." },
    explain: "<p>X − X̂ = (X − μ) − (X̂ − μ), two independent zero-mean parts with the posterior's variance: MSE = 2 D_min, a PSNR loss of 10 log₁₀ 2 = 3.01 dB (Blau and Michaeli's theorem 4).</p>" },
  { id: "cyccode", type: "code", diff: 3,
    stem: "<p>Which line makes this CycleGAN training step wrong? (G: X→Y, F: Y→X; mse and l1 are mean losses; LSGAN targets 1 for real, 0 for fake.)</p><pre><code>fake_y = G(x);  rec_x = F(fake_y)\nfake_x = F(y);  rec_y = G(fake_x)\nloss_G  = mse(D_Y(fake_y), 1) + mse(D_X(fake_x), 1)   # line 3\nloss_G += 10 * (l1(rec_x, x) + l1(rec_y, y))           # line 4\nloss_G += 5 * (l1(G(y), y) + l1(F(x), x))              # line 5\nstep(G, F, loss_G)\nloss_DY = mse(D_Y(y), 1) + mse(D_Y(fake_y), 0)         # line 7\nstep(D_Y, loss_DY)</code></pre>",
    options: [
      ["Line 3: the generator's LSGAN target should be 0", "The generator wants D to say 'real', so its target is 1; 0 is the discriminator's target for fakes."],
      ["Line 4: the cycle loss must be squared error", "CycleGAN uses L1 for the cycle, with λ = 10, as written."],
      ["Line 5: an identity weight of 5 is a bug", "0.5 λ = 5 is the paper's identity weight (used for painting → photo)."],
      ["Line 7: fake_y is used without detaching it (and not from the 50-image buffer), so the discriminator step backpropagates into G and trains G to be detected", "Correct. Detach fake images for the discriminator's loss and draw them from the history buffer."]
    ], correct: [3],
    explain: "<p>A common bug: the discriminator's loss on fakes must not produce gradients for the generator. In PyTorch, use fake_y.detach() (from the image pool) in line 7.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "p2p", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through pix2pix: the problem it addressed, its three design choices, and the evidence for each. What are its main limitations, and what came after it?",
    model: `<p><b>Problem.</b> Many tasks map an image to an aligned image (labels → photo, edges → photo, maps ↔ aerial, colourization), each with its own hand-designed loss. pix2pix uses one conditional GAN for all of them: the discriminator, which sees input and output together, acts as a learned loss.</p>
<p><b>Choices and evidence</b> (Cityscapes labels → photo, FCN-scores from segmenting the output):</p>
<ol><li><b>Loss = cGAN + 100·L1.</b> L1 alone blurs (it regresses to the per-pixel median), cGAN alone drifts; per-pixel 0.42 for L1, 0.57 cGAN, 0.66 both, 0.22 for an unconditional GAN, 0.80 for real photos. L1 handles low frequencies, the discriminator high frequencies.</li>
<li><b>U-Net generator</b> (8 stride-2 convolutions down to 1 × 1, skips i ↔ n − i): input and output share structure, and skips carry it past the bottleneck; 0.55 vs 0.29 without skips (batch 10).</li>
<li><b>70 × 70 PatchGAN</b>: a fully convolutional discriminator that judges overlapping patches (30 × 30 outputs on 256 × 256) as a Markov random field; 1 × 1 0.39 (colour only), 16 × 16 0.65 (tiling), 70 × 70 0.66, 286 × 286 0.42 (harder to train).</li></ol>
<p><b>Limitations.</b> Needs aligned pairs. Nearly deterministic: the generator ignored z, dropout gives minor stochasticity, so one output per input (BicycleGAN addressed this). 256 × 256 and local realism only (pix2pixHD: multi-scale D, feature matching, 2048 × 1024). Label maps washed out by normalization (SPADE). Unpaired data needs CycleGAN or CUT. Today much of this is done by diffusion with spatial control (ControlNet), or one-step diffusion trained adversarially (pix2pix-Turbo).</p>`,
    must: ["States the objective with L1 and the conditional discriminator", "Explains why L1 blurs and why the adversarial term is needed", "Explains PatchGAN and the U-Net with at least one number each"],
    nice: ["Gives the table 1 numbers including the unconditional GAN", "Mentions dropout as the only noise and the resulting determinism"],
    senior: ["Points out the FCN-score is itself a learned metric with its own biases", "Places it in the line to pix2pixHD, SPADE and diffusion control"],
    flags: ["Says L1 gives the mean", "Thinks PatchGAN outputs one number per image"],
    follow: ["Why does the discriminator take the input as well as the output?", "How would you get several outputs per input?", "Compute the PatchGAN's receptive field."] },
  { id: "pdm", code: "M", label: "Derivation", diff: 3,
    prompt: "State the perception–distortion trade-off precisely, prove that P(D) is non-increasing and convex, and show that an estimator with perfect perceptual quality can be built at twice the minimum mean squared error. What does that mean in PSNR?",
    model: `<p><b>Definitions.</b> Distortion: \\(\\mathbb{E}\\,\\Delta(X, \\hat X)\\). Perception: a divergence \\(d(p_X, p_{\\hat X})\\) between the distribution of outputs and of natural images. \\(P(D) = \\min_{p_{\\hat X|Y}} d(p_X, p_{\\hat X})\\) s.t. \\(\\mathbb{E}\\Delta \\le D\\), over randomized estimators.</p>
<p><b>Non-increasing:</b> the feasible set grows with D. <b>Convex</b> (d convex in its second argument): mix the optimal estimators at \\(D_1, D_2\\) with probabilities \\(\\lambda, 1-\\lambda\\); distortion is linear, \\(\\lambda D_1 + (1-\\lambda) D_2\\); the output distribution is the mixture, and convexity gives \\(d \\le \\lambda P(D_1) + (1-\\lambda) P(D_2)\\).</p>
<p><b>Perfect perception at 2 D_min</b> (squared error): sample \\(\\hat X \\sim p(x|y)\\) independently of X. Then \\(p_{\\hat X} = p_X\\) and \\(\\mathbb{E}\\lVert X - \\hat X\\rVert^2 = \\mathbb{E}\\lVert X - \\mu\\rVert^2 + \\mathbb{E}\\lVert\\hat X - \\mu\\rVert^2 = 2 D_{\\min}\\) (independent, zero-mean parts given y). PSNR falls by 10 log₁₀ 2 = 3.01 dB. The bound is not tight: in the Gaussian example with noise variance 1, D_min = 0.5, a linear estimator X̂ = Y/√2 already has perfect perception at MSE 0.586 < 1.</p>
<p><b>Meaning.</b> No method can be best in both; SRResNet (27.58 dB, MOS 2.29) and SRGAN (25.16 dB, 3.56) are points on one frontier; PIRM 2018 scored methods in RMSE regions for this reason.</p>`,
    must: ["Correct definition of P(D) with a divergence between distributions", "Monotonicity and the mixing argument for convexity", "The 2 × MMSE derivation and 3 dB"],
    nice: ["Notes the theorem needs no assumption on the distortion", "Gives the Gaussian example showing the bound is loose"],
    senior: ["Connects to the MMSE estimate being off the natural-image manifold (blur)", "Explains how to report SR results (both axes, operating point)"],
    flags: ["Treats perception as a per-image distance to the ground truth", "Claims a better network could beat the bound"],
    follow: ["Does the bound hold for LPIPS as the distortion?", "Why does randomization matter in the definition?", "How does network interpolation move a model along the curve?"] },
  { id: "pairs", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare pix2pix, CycleGAN and CUT: what supervision each needs, what each loss enforces, what can go wrong, and which you would choose for (a) converting simulator renders with known labels into realistic training images, and (b) translating historical film scans to a modern colour look.",
    model: `<p><b>pix2pix:</b> aligned pairs; cGAN + L1 enforces realism and closeness to the ground truth for this input. Fails without pairs, near-deterministic. Best quality when pairs exist (CycleGAN's table: 0.71 vs 0.52 per-pixel on Cityscapes labels → photo).</p>
<p><b>CycleGAN:</b> two unpaired sets; GAN terms match distributions, cycle L1 (λ 10) makes G and F inverses, identity loss keeps colours. Zero loss does not mean correct correspondence (any distribution-preserving rearrangement works; M4); steganography; with imbalanced targets it adds or removes content (tumours). Weak at geometric changes. Two generators: 0.40 s/iter, 4.81 GB in CUT's table.</p>
<p><b>CUT:</b> unpaired, one-sided; PatchNCE makes each output patch identifiable with its input patch among 256 negatives from the same image. Faster (0.24 s/iter), better FID in its benchmarks (horse → zebra 45.5 vs 77.2); no inverse model; identifiability is still not correctness.</p>
<p><b>(a)</b> Sim-to-real with labels: unpaired (no real photo of the render), so CUT or CycleGAN, with a semantic-consistency check (segment the output and compare with the render's labels, as CyCADA did; 17.9 → 35.4 mIoU), and a curated target set so classes are not rebalanced. <b>(b)</b> Film to modern look: mostly colour and texture, which CycleGAN/CUT handle well; if you can make pairs (degrade modern footage to look old), pix2pix-style paired training on the reverse task is better and evaluable.</p>`,
    must: ["States supervision and the loss of each", "Names the cycle-consistency limitation", "Makes a justified choice for both cases"],
    nice: ["Gives numbers from the papers", "Suggests making synthetic pairs"],
    senior: ["Plans a correspondence check that is not FID", "Mentions target-set composition"],
    flags: ["Says CycleGAN guarantees content preservation", "Uses FID alone to evaluate"],
    follow: ["How would you detect that CycleGAN hides information?", "What would you change for 2048-pixel frames?", "When would you switch to a diffusion model with ControlNet?"] },
  { id: "medhal", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A hospital team trained a CycleGAN to translate low-dose CT to standard-dose appearance, with unpaired scans from two scanners. Radiologists like the images, FID to real standard-dose scans is low, and cycle loss is tiny. A reader study then finds that small lung nodules visible in the low-dose input are sometimes missing after translation, and a few translated scans show nodule-like spots that are not in the input. What is happening, and what do you change?",
    model: `<p><b>Cause.</b> The losses ask only that outputs look like the standard-dose set and that the round trip returns the input. If nodules are rarer (or differently sized) in the standard-dose training set than in the low-dose one, removing or adding them moves the output distribution toward the target, which the adversarial term rewards; the cycle can still be satisfied by hiding the information in low-amplitude signal (Chu et al.) that F decodes. Cohen et al. (MICCAI 2018) showed exactly this with tumours: 0% tumours in the target set removed them, 100% added them. Low FID and tiny cycle loss are expected; neither measures correspondence.</p>
<p><b>Changes.</b></p><ol><li>Stop clinical use of translated images for reading; keep the original visible.</li><li>Get pairs if possible (same patient scanned at both doses, or simulate low dose from standard-dose scans with a physics-based noise model) and train a paired model with a fidelity term; evaluate PSNR/SSIM and a nodule detector's sensitivity on the output.</li><li>If unpaired must stay: match target-set composition (nodule prevalence, sizes, scanners), add content-preserving terms (L1 to the input at low frequencies, PatchNCE), restrict the generator's capacity to local intensity changes.</li><li>Evaluate with the task: nodule detection on input vs output, lesion-level sensitivity and false positives, stratified by size; a reader study with discordance review.</li><li>Prefer the distortion end of the perception–distortion curve: a denoiser trained with L1 or a mild perceptual loss.</li></ol>`,
    must: ["Explains that distribution matching rewards adding or removing content", "Explains why low cycle loss and FID do not show faithfulness", "Proposes a task-based evaluation"],
    nice: ["Cites the steganography result or Cohen et al.", "Proposes simulated pairs"],
    senior: ["Moves the operating point toward low distortion for clinical use", "Addresses scanner and prevalence mismatch in the target set"],
    flags: ["Suggests more training or a bigger discriminator", "Trusts FID or radiologist preference"],
    follow: ["How would you simulate low-dose CT for pairs?", "What sample size does the reader study need?", "Could CUT avoid the problem?"] },
  { id: "phonesr", code: "S", label: "System design", diff: 2,
    prompt: "Design 4× super-resolution for a phone gallery app: users zoom into old photos taken on many devices and shared through messaging apps. Constraints: on-device, under about 100 ms per 512 × 512 input tile on a recent phone, no visible invented text or faces.",
    model: `<p><b>Model.</b> A GAN-trained convolutional upscaler (ESRGAN-style residual dense blocks without BatchNorm, or a smaller variant), one pass per tile; quantize (lesson 5.4) and measure on target phones. Diffusion upscalers are too slow (GigaGAN's comparison: SD upscaler 7.75 s vs Real-ESRGAN 0.06 s for 128 → 1024, on the authors' setup).</p>
<p><b>Data.</b> Photos shared through messaging apps are resized and JPEG-compressed several times: train on Real-ESRGAN-style second-order synthetic degradations (blur kernels, resize, Gaussian/Poisson noise, JPEG 30–95, sinc ringing) tuned to measured statistics of real gallery images; hold out real low-quality photos for evaluation.</p>
<p><b>Losses.</b> Stage 1: L1 (PSNR model). Stage 2: L1 + perceptual + adversarial (Real-ESRGAN used 1, 1, 0.1), U-Net discriminator with spectral normalization. Keep both weight sets and use network interpolation to choose the operating point on the perception–distortion curve; possibly a lower α for faces and text regions (detected with small models) or route those regions to the PSNR model.</p>
<p><b>Evaluation.</b> PSNR/LPIPS on synthetic pairs, no-reference scores with care (NIQE disagrees with people), a paired human preference study, and targeted tests: OCR accuracy on upscaled text, face identity similarity, artifact checks on JPEG blocks. Tile with overlap to avoid seams.</p>`,
    must: ["Chooses a one-pass GAN upscaler and justifies by latency", "Uses realistic synthetic degradations", "Addresses invented text and faces with a concrete mechanism"],
    nice: ["Two-stage training and network interpolation", "Tiling with overlap"],
    senior: ["Explicitly chooses an operating point on the perception–distortion curve per region", "Evaluation beyond NIQE with human and task metrics"],
    flags: ["Proposes a 50-step diffusion upscaler on device", "Trains on bicubic downsampling only"],
    follow: ["How do you measure latency fairly?", "What if users complain of plastic-looking skin?", "How would you update the degradation model?"] }
];

Course.lesson({
  id: "m13-l04",
  setup() {
    Amb.init(); Rf.init(); Cyc.init(); Pd.init();
    Course.onTheme(() => { Amb.render(); Rf.render(); Cyc.render(); Pd.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
