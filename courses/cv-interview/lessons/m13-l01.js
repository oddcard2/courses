/* Lesson 13.1 · The generative modeling landscape */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";
const nf = (v, d = 0) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgbStr = (c, a) => a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);

/* seeded random numbers (mulberry32) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ================= The module's shared 2D toy =================
   Ring: 8 Gaussians, radius 2, standard deviation 0.1, centres at angles k·45° starting at (2, 0).
   Grid: 5 × 5 Gaussians at coordinates −2, −1, 0, 1, 2, standard deviation 0.1.
   Modes covered: a mode counts when at least 1% of the samples fall within 0.3 (3 standard deviations) of its centre.
   Share of good samples: fraction of samples within 0.3 of any centre.
   Mode histogram: each sample goes to its nearest centre if it lies within 0.3 of it, otherwise to an
   "outside all modes" bin; the target puts 1 / (number of modes) in each mode and 0 outside.
   TV distance: half the sum of absolute differences between the histogram and the target, outside bin included.
   Measured on 2,000 samples. */
const TOY = (function () {
  const SD = 0.1, ring = [], grid = [];
  for (let k = 0; k < 8; k++) ring.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  for (const a of [-2, -1, 0, 1, 2]) for (const b of [-2, -1, 0, 1, 2]) grid.push([a, b]);
  function measure(pts, C) {
    const R2 = 0.09, n = pts.length, hits = new Array(C.length).fill(0), hist = new Array(C.length + 1).fill(0);
    let good = 0;
    for (const [x, y] of pts) {
      let g = false, best = -1, bd = Infinity;
      for (let k = 0; k < C.length; k++) { const d = (x - C[k][0]) ** 2 + (y - C[k][1]) ** 2; if (d <= R2) { hits[k]++; g = true; } if (d < bd) { bd = d; best = k; } }
      if (g) good++;
      hist[bd <= R2 ? best : C.length]++;
    }
    const freq = hist.map(h => h / n), tgt = 1 / C.length;
    let tv = 0; for (let k = 0; k < C.length; k++) tv += Math.abs(freq[k] - tgt); tv = (tv + freq[C.length]) / 2;
    return { modes: hits.filter(h => h >= 0.01 * n).length, good: good / n, hits, freq, tv };
  }
  return { SD, ring, grid, measure };
})();

/* ================= Widget 1: family map (published numbers) ================= */
const Fam = (function () {
  /* CIFAR-10 32 × 32, unconditional. FID, recall, NFE and time from Xiao et al. 2022 (DDGAN), Table 1;
     time = seconds for a batch of 100 images on one V100. bpd: the source named in each entry. */
  const FAM = [
    { n: "Autoregressive", short: "AR",
      opt: "Exact log-likelihood through the chain rule: the sum of per-pixel cross-entropies (forward KL to the data).",
      passes: "One network pass per pixel or sub-pixel, in sequence: 1,024 for a 32 × 32 image (3,072 if each colour channel gets its own pass).",
      lik: "Exact", fail: "Slow sequential sampling; strong local texture, weaker global structure; one early mistake is never corrected.",
      pts: [["PixelCNN", 65.9, null, 1024, null]],
      bpd: [["PixelCNN++", "2.92", "PixelCNN++ paper, Table 1"], ["Sparse Transformer", "2.80", "VDM paper, Table 1"]] },
    { n: "Normalizing flow", short: "Flow",
      opt: "Exact log-likelihood through the change of variables: log p(z) plus the log-determinant of an invertible network.",
      passes: "One pass of the inverse network per sample.",
      lik: "Exact", fail: "Sample quality lags at equal size; every layer keeps the full dimension, so models are large; thin bridges between modes.",
      pts: [["Glow", 48.9, null, 1, null]],
      bpd: [["Glow", "3.35", "Glow paper, Table 2"], ["Flow++", "3.08", "VDM paper, Table 1"]] },
    { n: "VAE", short: "VAE",
      opt: "A lower bound on the log-likelihood (the ELBO): reconstruction minus a KL term to the prior. Lesson 13.2.",
      passes: "One decoder pass per sample.",
      lik: "Lower bound", fail: "Blurry samples from a pixel-wise Gaussian decoder; latent dimensions that the model stops using (posterior collapse).",
      pts: [["NVAE", 23.5, 0.51, 1, 0.36]],
      bpd: [["NVAE", "2.91", "VDM paper, Table 1"]] },
    { n: "GAN", short: "GAN",
      opt: "A two-player game: a discriminator estimates a divergence, the generator minimizes it (Jensen–Shannon at the optimum). Lesson 13.3.",
      passes: "One generator pass per sample.",
      lik: "None", fail: "Mode collapse (samples cover only part of the data); unstable or oscillating training.",
      pts: [["StyleGAN2 + ADA", 2.92, 0.49, 1, 0.04], ["StyleGAN2, no ADA", 8.32, 0.41, 1, 0.04], ["SNGAN", 21.7, 0.44, 1, null]],
      bpd: [] },
    { n: "Diffusion", short: "Diff",
      opt: "A lower bound on the log-likelihood, trained in practice as a weighted denoising regression. Lessons 13.6–13.9.",
      passes: "Tens to thousands of denoiser passes per sample; one to four after distillation (13.7).",
      lik: "Lower bound (exact through an ODE)", fail: "Slow, costly sampling; many design choices (schedule, sampler, guidance) that move the numbers.",
      pts: [["DDPM", 3.21, 0.57, 1000, 80.5], ["Score SDE (VE)", 2.20, 0.59, 2000, 423.2], ["Probability flow (VP)", 3.08, 0.57, 140, 50.9], ["DDIM, 50 steps", 4.67, 0.53, 50, 4.01], ["DDPM distilled to 1 step", 9.36, 0.51, 1, null]],
      bpd: [["DDPM (trained on the bound)", "≤ 3.70", "DDPM paper, Table 1"], ["VDM", "≤ 2.65", "VDM paper, Table 1"]] },
    { n: "Energy-based", short: "EBM",
      opt: "An unnormalized density exp(−E(x)) / Z, trained by contrasting data with samples drawn by MCMC. Z is never computed.",
      passes: "Tens to hundreds of MCMC steps (each a gradient of the energy) per sample.",
      lik: "Unnormalized", fail: "MCMC that does not mix between modes; unstable training; costly sampling.",
      pts: [["IGEBM", 40.6, null, 60, null]],
      bpd: [] }
  ];
  const HYB = [["DDGAN (diffusion + GAN, 4 steps)", 3.75, 0.57, 4, 0.21]];
  let cur = 4;
  function init() { segInit("gl1FamF", cur, (v) => { cur = v; render(); }); render(); }
  function render() {
    const f = FAM[cur];
    $("#gl1FamRes").innerHTML = resHTML([
      ["Optimizes", f.short, f.opt], ["Cost of one sample", f.short === "Diff" ? "10–2,000 passes" : f.short === "EBM" ? "MCMC steps" : f.short === "AR" ? "1 per pixel" : "1 pass", f.passes],
      ["Likelihood", f.lik, f.bpd.length ? "CIFAR-10 bits/dim: " + f.bpd.map(b => `${b[0]} ${b[1]} (${b[2]})`).join("; ") : "No bits/dim can be reported."],
      ["Typical failure", "", f.fail]]);
    drawScatter();
  }
  function drawScatter() {
    const svg = $("#gl1FamSvg"); svg.innerHTML = "";
    const W = 640, H = 380, L = 64, R = 18, T = 20, B = 52;
    const lx = (n) => L + (Math.log10(n) - 0) / (Math.log10(3000)) * (W - L - R);
    const ly = (f) => T + (Math.log10(80) - Math.log10(f)) / (Math.log10(80) - Math.log10(2)) * (H - T - B);
    const ink = css("--ink"), mu = css("--muted"), line = css("--line");
    for (const n of [1, 10, 100, 1000]) { svgEl("line", { x1: lx(n), x2: lx(n), y1: T, y2: H - B, stroke: line }, svg); txt(svg, { x: lx(n), y: H - B + 18, "text-anchor": "middle", "font-size": 13 }, String(n), `fill:${mu}`); }
    for (const f of [2, 5, 10, 20, 50]) { svgEl("line", { x1: L, x2: W - R, y1: ly(f), y2: ly(f), stroke: line }, svg); txt(svg, { x: L - 8, y: ly(f) + 4, "text-anchor": "end", "font-size": 13 }, String(f), `fill:${mu}`); }
    txt(svg, { x: (L + W - R) / 2, y: H - 10, "text-anchor": "middle", "font-size": 13 }, "network passes per sample (NFE, log scale)", `fill:${ink}`);
    txt(svg, { x: 16, y: (T + H - B) / 2, "text-anchor": "middle", "font-size": 13, transform: `rotate(-90 16 ${(T + H - B) / 2})` }, "FID, lower is better (log)", `fill:${ink}`);
    txt(svg, { x: W - R - 4, y: T + 14, "text-anchor": "end", "font-size": 12 }, "good corner: bottom left", `fill:${mu}`);
    const all = [];
    FAM.forEach((f, i) => f.pts.forEach(p => all.push([p, i])));
    HYB.forEach(p => all.push([p, -1]));
    const acc = css("--accent"), hot = css("--hot");
    for (const [p, i] of all) {
      const on = i === cur, x = lx(p[3]), y = ly(p[1]);
      const g = svgEl("g", {}, svg);
      svgEl("circle", { cx: x, cy: y, r: on ? 7 : 5, fill: on ? acc : i === -1 ? hot : mu, "fill-opacity": on ? 1 : 0.55, stroke: on ? ink : "none", "stroke-width": 1.5 }, g);
      if (on || i === -1) {
        const lab = p[0] + " · " + p[1] + (p[2] !== null ? ", recall " + p[2] : "");
        const right = x < W * 0.6;
        txt(g, { x: right ? x + 10 : x - 10, y: y - 8, "text-anchor": right ? "start" : "end", "font-size": 12.5 }, lab, `fill:${ink}`);
      }
    }
    const rows = FAM[cur].pts.concat(cur === 4 ? HYB : []);
    $("#gl1FamTab").innerHTML = `<table class="gl1-tab"><thead><tr><th>Model</th><th class="num">FID</th><th class="num">Recall</th><th class="num">NFE</th><th class="num">Time (s / 100 img)</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2] === null ? "–" : r[2]}</td><td class="num">${nf(r[3])}</td><td class="num">${r[4] === null ? "–" : r[4]}</td></tr>`).join("")}</tbody></table>`;
  }
  return { init, render };
})();

/* ================= Widget 2: raster-order sampler on 8 × 8 binary images =================
   The data: 246 straight lines (Bresenham segments of at least 6 pixels between two different sides
   of an 8 × 8 image), each pixel flipped with probability 2%, all lines equally likely.
   The "network": the best predictor an architecture could learn, i.e. the exact conditional
   p(x_i | pixels the architecture can see) under that known mixture. So every difference between
   architectures is a difference in what they can see. */
const Ras = (function () {
  const N = 8, D = 64, EPS = 0.02, LR = Math.log(EPS / (1 - EPS));
  function bres(x0, y0, x1, y1) { const pts = []; let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy; for (;;) { pts.push([y0, x0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } } return pts; }
  function templates() {
    const border = []; for (let i = 0; i < N; i++) border.push([0, i, "T"], [N - 1, i, "B"], [i, 0, "L"], [i, N - 1, "R"]);
    const seen = new Set(), T = [];
    for (const a of border) for (const b of border) {
      if (a[2] === b[2]) continue;
      const pts = bres(a[1], a[0], b[1], b[0]); if (pts.length < 6) continue;
      const t = new Uint8Array(D); for (const [r, c] of pts) t[r * N + c] = 1;
      const key = t.join(""); if (seen.has(key)) continue; seen.add(key); T.push(t);
    }
    return T;
  }
  /* receptive fields: the earlier pixels each output can see */
  function rfPlain(L) {
    let prev = [];
    for (let p = 0; p < D; p++) { const r = p >> 3, c = p & 7, s = new Set(); for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && cc < N) s.add(rr * N + cc); } prev.push(s); }
    for (let l = 2; l <= L; l++) { const nx = []; for (let p = 0; p < D; p++) { const r = p >> 3, c = p & 7, s = new Set(); for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 0]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && cc < N) for (const q of prev[rr * N + cc]) s.add(q); } nx.push(s); } prev = nx; }
    return prev;
  }
  function rfGated(L) { const out = []; for (let p = 0; p < D; p++) { const r = p >> 3, c = p & 7, s = new Set(); for (let rr = r - L; rr < r; rr++) for (let cc = c - L; cc <= c + L; cc++) if (rr >= 0 && cc >= 0 && cc < N) s.add(rr * N + cc); for (let cc = c - L; cc < c; cc++) if (cc >= 0) s.add(r * N + cc); out.push(s); } return out; }
  function rfFull() { const out = []; for (let p = 0; p < D; p++) { const s = new Set(); for (let q = 0; q < p; q++) s.add(q); out.push(s); } return out; }
  const pc = (v) => { v = v - ((v >>> 1) & 0x55555555); v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; };
  const maskOf = (S) => { let lo = 0, hi = 0; for (const q of S) { if (q < 32) lo |= 1 << q; else hi |= 1 << (q - 32); } return [lo >>> 0, hi >>> 0]; };
  const setBit = (b, i) => { if (i < 32) b[0] = (b[0] | (1 << i)) >>> 0; else b[1] = (b[1] | (1 << (i - 32))) >>> 0; };
  const getBit = (b, i) => i < 32 ? (b[0] >>> i) & 1 : (b[1] >>> (i - 32)) & 1;
  let T = null, TB = null, K = 0, lw = null;
  function cond(xlo, xhi, i, m) {
    let mx = -Infinity;
    for (let k = 0; k < K; k++) { const d = pc((xlo ^ TB[k][0]) & m[0]) + pc((xhi ^ TB[k][1]) & m[1]); const s = d * LR; lw[k] = s; if (s > mx) mx = s; }
    let num = 0, den = 0; for (let k = 0; k < K; k++) { const w = Math.exp(lw[k] - mx); den += w; if (T[k][i]) num += w; }
    const f = num / den; return f * (1 - EPS) + (1 - f) * EPS;
  }
  function sampleTrue(rnd) { const k = Math.floor(rnd() * K), b = [0, 0]; for (let i = 0; i < D; i++) { const v = rnd() < EPS ? 1 - T[k][i] : T[k][i]; if (v) setBit(b, i); } return b; }
  function sampleModel(masks, rnd) { const b = [0, 0]; for (let i = 0; i < D; i++) { if (rnd() < cond(b[0], b[1], i, masks[i])) setBit(b, i); } return b; }
  function nearest(b) { let m = 99; for (let k = 0; k < K; k++) { const d = pc(b[0] ^ TB[k][0]) + pc(b[1] ^ TB[k][1]); if (d < m) m = d; } return m; }
  /* Measured offline in Node with these same functions: NLL on 2,000 images drawn from the data (seed 7),
     good share of 2,000 model samples (seed 11), visible earlier pixels summed over all 64 outputs (of 2,016). */
  const TAB = { plain2: [0.3631, 16.11, 0.149, 504], plain4: [0.3144, 13.95, 0.397, 1141], plain6: [0.2949, 13.08, 0.699, 1595], plain8: [0.2932, 13.01, 0.727, 1694],
    gated2: [0.3509, 15.57, 0.184, 546], gated4: [0.2926, 12.98, 0.524, 1320], gated6: [0.2695, 11.96, 0.914, 1890], gated8: [0.2672, 11.85, 0.964, 2016], full0: [0.2672, 11.85, 0.964, 2016] };
  const ARCH = ["plain", "gated", "full"], ANAME = ["Plain masked 3 × 3 stack", "Gated PixelCNN (two stacks)", "Full causal context"];
  let arch = 0, Ls = 8, rf = null, masks = null, rfGate = null;
  let x = [0, 0], pos = 0, img = 0, batch = 0, gal = null, galFromData = false;
  function setModel() {
    rf = arch === 0 ? rfPlain(Ls) : arch === 1 ? rfGated(Ls) : rfFull();
    rfGate = arch === 2 ? rf : rfGated(Ls);
    masks = rf.map(maskOf);
  }
  let rnd = rngU(1001);
  function newImage() { img++; rnd = rngU(1000 + img); x = [0, 0]; pos = 0; }
  function step() { if (pos >= D) return; if (rnd() < cond(x[0], x[1], pos, masks[pos])) setBit(x, pos); pos++; }
  function init() {
    T = templates(); K = T.length; lw = new Float64Array(K);
    TB = T.map(t => { let lo = 0, hi = 0; for (let i = 0; i < 32; i++) { if (t[i]) lo |= 1 << i; if (t[i + 32]) hi |= 1 << i; } return [lo >>> 0, hi >>> 0]; });
    setModel();
    segInit("gl1RasA", arch, (v) => { arch = v; setModel(); newImage(); gal = null; render(); });
    segInit("gl1RasL", Ls, (v) => { Ls = v; setModel(); newImage(); gal = null; render(); });
    $("#gl1RasStep").addEventListener("click", () => { if (pos >= D) newImage(); step(); render(); });
    $("#gl1RasRow").addEventListener("click", () => { if (pos >= D) newImage(); const end = Math.min(D, (Math.floor(pos / N) + 1) * N); while (pos < end) step(); render(); });
    $("#gl1RasFin").addEventListener("click", () => { if (pos >= D) newImage(); while (pos < D) step(); render(); });
    $("#gl1RasBatch").addEventListener("click", () => { batch++; galFromData = false; const r = rngU(5000 + batch); gal = []; for (let n = 0; n < 48; n++) gal.push(sampleModel(masks, r)); render(); });
    $("#gl1RasData").addEventListener("click", () => { batch++; galFromData = true; const r = rngU(9000 + batch); gal = []; for (let n = 0; n < 48; n++) gal.push(sampleTrue(r)); render(); });
    newImage(); render();
  }
  function render() {
    $("#gl1RasLrow").style.opacity = arch === 2 ? "0.45" : "1";
    $$("#gl1RasL button").forEach(b => { b.disabled = arch === 2; });
    const svg = $("#gl1RasSvg"); svg.innerHTML = "";
    const S = 30, O = 6, ink = css("--ink"), line = css("--line"), on = css("--ink"), off = css("--surface"), vis = css("--accent-soft"), hid = css("--bad-soft"), blind = css("--bad"), cur = css("--hot");
    const target = Math.min(pos, D - 1), seen = rf[target], gate = rfGate[target];
    for (let p = 0; p < D; p++) {
      const r = p >> 3, c = p & 7, X = O + c * S, Y = O + r * S;
      let fill = off; const done = p < pos;
      if (pos < D && p < target) fill = seen.has(p) ? vis : hid;
      svgEl("rect", { x: X, y: Y, width: S, height: S, fill, stroke: line }, svg);
      if (pos < D && p < target && !seen.has(p) && gate.has(p) && arch === 0) svgEl("path", { d: `M${X + 3} ${Y + S - 3}L${X + S - 3} ${Y + 3}`, stroke: blind, "stroke-width": 2 }, svg);
      if (done && getBit(x, p)) svgEl("rect", { x: X + 6, y: Y + 6, width: S - 12, height: S - 12, rx: 3, fill: on }, svg);
    }
    if (pos < D) { const r = target >> 3, c = target & 7; svgEl("rect", { x: O + c * S + 1.5, y: O + r * S + 1.5, width: S - 3, height: S - 3, fill: "none", stroke: cur, "stroke-width": 3 }, svg); }
    const key = ARCH[arch] + (arch === 2 ? 0 : Ls), t = TAB[key];
    const pNext = pos < D ? cond(x[0], x[1], pos, masks[pos]) : null;
    const blindN = pos < D ? [...gate].filter(q => q < target && !seen.has(q)).length : 0;
    const r = pos < D ? target >> 3 : 7, c = pos < D ? target & 7 : 7;
    $("#gl1RasInfo").textContent = pos < D
      ? `Next pixel: row ${r + 1}, column ${c + 1}. It sees ${seen.size} of the ${target} earlier pixels` + (arch === 0 && blindN ? `; ${blindN} of the hidden ones lie in the blind spot (crossed)` : "") + `. p(pixel on | what it sees) = ${pnum(pNext)}.`
      : `Image finished: ${nearest(x) <= 3 ? "a clean line (within 3 pixels of one)" : "not a clean line (more than 3 pixels from every line)"}. Press any button to start a new image.`;
    $("#gl1RasRes").innerHTML = resHTML([
      ["Earlier pixels visible", pct(t[3] / 2016, 0), "summed over all 64 outputs"],
      ["Test NLL", t[0].toFixed(3) + " bits/dim", t[1].toFixed(2) + " nats per image; the data's own entropy is 11.85"],
      ["Clean samples", pct(t[2], 1), "of 2,000 samples; the data itself: 95.8%"]]);
    drawGal();
  }
  const pnum = (p) => p < 0.001 ? "below 0.001" : p > 0.999 ? "above 0.999" : p.toFixed(3);
  function drawGal() {
    const cv = $("#gl1RasGal"), ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const cell = 5, pad = 6, tile = 8 * cell, cols = 8, rows = 6;
    const bg = rgbOf("--surface"), ink = rgbOf("--ink"), bad = rgbOf("--bad"), line = rgbOf("--line");
    ctx.fillStyle = rgbStr(rgbOf("--sunk")); ctx.fillRect(0, 0, cv.width, cv.height);
    if (!gal) { ctx.fillStyle = rgbStr(rgbOf("--muted")); ctx.font = "14px sans-serif"; ctx.fillText("Press “Draw 48 samples” or “48 from the data”.", 12, 24); $("#gl1RasGalInfo").textContent = ""; return; }
    let badN = 0;
    gal.forEach((b, n) => {
      const ox = pad + (n % cols) * (tile + pad), oy = pad + Math.floor(n / cols) * (tile + pad);
      const isBad = nearest(b) > 3; if (isBad) badN++;
      ctx.fillStyle = rgbStr(bg); ctx.fillRect(ox, oy, tile, tile);
      ctx.fillStyle = rgbStr(ink);
      for (let p = 0; p < D; p++) if (getBit(b, p)) ctx.fillRect(ox + (p & 7) * cell, oy + (p >> 3) * cell, cell, cell);
      ctx.strokeStyle = rgbStr(isBad ? bad : line); ctx.lineWidth = isBad ? 2.5 : 1; ctx.strokeRect(ox - 1, oy - 1, tile + 2, tile + 2);
    });
    void rows;
    $("#gl1RasGalInfo").textContent = `${galFromData ? "From the data" : "From the model (" + ANAME[arch] + (arch === 2 ? "" : ", " + Ls + " layers") + ")"}: ${48 - badN} of 48 are clean lines` + (badN ? `; ${badN} outlined in red ${badN === 1 ? "is" : "are"} not.` : ".");
  }
  return { init, render };
})();

/* ================= Widget 3: bits-per-dimension converter ================= */
const Bpd = (function () {
  const PRE = [
    { n: "CIFAR-10", h: 32, w: 32, c: 3, bits: 8, v: 2.92, u: 0, src: "PixelCNN++ on CIFAR-10: 2.92 bits/dim (its Table 1)" },
    { n: "ImageNet 64", h: 64, w: 64, c: 3, bits: 8, v: 3.81, u: 0, src: "Glow on ImageNet 64 × 64: 3.81 bits/dim (its Table 2)" },
    { n: "CelebA-HQ 256, 5-bit", h: 256, w: 256, c: 3, bits: 5, v: 1.03, u: 0, src: "Glow on 5-bit CelebA-HQ 256 × 256: 1.03 bits/dim (its Table 3)" },
    { n: "Binary MNIST", h: 28, w: 28, c: 1, bits: 1, v: 79.20, u: 1, src: "Diagonal BiLSTM PixelRNN on binarized MNIST: 79.20 nats (PixelRNN paper, Table 4)" }];
  let pre = 0;
  function init() {
    segInit("gl1BpdP", pre, (v) => { pre = v; load(); render(); });
    ["gl1BpdV", "gl1BpdH", "gl1BpdW", "gl1BpdC", "gl1BpdB"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#gl1BpdU").addEventListener("change", render);
    load(); render();
  }
  function load() { const p = PRE[pre]; $("#gl1BpdV").value = p.v; $("#gl1BpdU").value = String(p.u); $("#gl1BpdH").value = p.h; $("#gl1BpdW").value = p.w; $("#gl1BpdC").value = p.c; $("#gl1BpdB").value = p.bits; }
  /* everything through nats per image (discrete likelihood) */
  function convert(v, u, Dm, bits) {
    const ln2 = Math.LN2;
    let nats;
    if (u === 0) nats = v * Dm * ln2;            // bits per dimension
    else if (u === 1) nats = v;                  // nats per image
    else if (u === 2) nats = v * ln2;            // bits per image
    else nats = v + Dm * bits * ln2;             // nats per image of a density on data scaled to [0, 1]
    return { nats, bpd: nats / (Dm * ln2), bitsImg: nats / ln2 };
  }
  function render() {
    const v = parseFloat($("#gl1BpdV").value), u = +$("#gl1BpdU").value, h = Math.max(1, +$("#gl1BpdH").value | 0), w = Math.max(1, +$("#gl1BpdW").value | 0), c = Math.max(1, +$("#gl1BpdC").value | 0), bits = Math.min(16, Math.max(1, +$("#gl1BpdB").value | 0));
    const Dm = h * w * c;
    if (!isFinite(v)) { $("#gl1BpdRes").innerHTML = resHTML([["Input", "–", "Type a number."]]); return; }
    const r = convert(v, u, Dm, bits), rawBytes = Dm * bits / 8, bytes = r.bitsImg / 8;
    $("#gl1BpdRes").innerHTML = resHTML([
      ["Bits per dimension", r.bpd.toFixed(4), `uniform guessing over ${2 ** bits} values: ${bits.toFixed(2)}`],
      ["Per image", nf(r.bitsImg, 0) + " bits", nf(r.nats, 0) + " nats; D = " + nf(Dm) + " dimensions"],
      ["As a file", nf(bytes, 0) + " bytes", "ideal lossless code; raw pixels " + nf(rawBytes, 0) + " bytes"],
      ["Compression", (bits / r.bpd).toFixed(2) + "×", r.bpd > bits ? "worse than storing raw pixels" : "against raw " + bits + "-bit pixels"]]);
    const p = PRE[pre];
    $("#gl1BpdInfo").textContent = (u === 3 ? `A density on [0, 1]-scaled data is converted by adding D · ${bits} · ln 2 = ${nf(Dm * bits * Math.LN2, 1)} nats (the log-determinant of dividing by ${2 ** bits}). ` : "") + "Preset: " + p.src + ".";
  }
  return { init, render, convert };
})();

/* ================= Widget 4: forward against reverse KL on the shared toy ================= */
const KLW = (function () {
  /* p on a grid of 0.03 over [−6.5, 6.5]², q = N(μ, s² I). Forward KL uses the exact moments of p;
     reverse KL integrates on the grid. Fits run Adam on (μx, μy, log s). The forward-KL gradient is clipped
     to [−1, 1] per component: from a narrow start its first gradients are in the hundreds, and Adam's second
     moment would otherwise remember them and stall the fit far from the optimum. */
  const H = 0.03, LO = -6.5, NG = 434;
  function logTab(C) {
    const sd2 = TOY.SD * TOY.SD, lp = new Float64Array(NG * NG), lc = -Math.log(2 * Math.PI * sd2 * C.length);
    for (let i = 0; i < NG; i++) { const y = LO + (i + 0.5) * H; for (let j = 0; j < NG; j++) { const x = LO + (j + 0.5) * H; let m = -Infinity; const v = C.map(c => { const s = -((x - c[0]) ** 2 + (y - c[1]) ** 2) / (2 * sd2); if (s > m) m = s; return s; }); let t = 0; for (const s of v) t += Math.exp(s - m); lp[i * NG + j] = m + Math.log(t) + lc; } }
    let negH = 0; for (const v of lp) negH += Math.exp(v) * v; return { lp, negH: negH * H * H };
  }
  function moments(C) { let mx = 0, my = 0, r2 = 0; for (const c of C) { mx += c[0]; my += c[1]; r2 += c[0] ** 2 + c[1] ** 2; } const n = C.length; return { mx: mx / n, my: my / n, r2: r2 / n + 2 * TOY.SD * TOY.SD }; }
  function evalq(T, M, mx, my, s, fwdOnly) {
    const s2 = s * s, lq0 = -Math.log(2 * Math.PI * s2);
    const e2 = M.r2 - 2 * (mx * M.mx + my * M.my) + mx * mx + my * my;
    const fwd = T.negH - (lq0 - e2 / (2 * s2));
    const gf = [-(M.mx - mx) / s2, -(M.my - my) / s2, 2 - e2 / s2];
    if (fwdOnly) return { fwd, gf };
    let rev = 0, g0 = 0, g1 = 0, g2 = 0;
    const lim = 8 * s; const j0 = Math.max(0, Math.floor((mx - lim - LO) / H)), j1 = Math.min(NG - 1, Math.ceil((mx + lim - LO) / H)), i0 = Math.max(0, Math.floor((my - lim - LO) / H)), i1 = Math.min(NG - 1, Math.ceil((my + lim - LO) / H));
    for (let i = i0; i <= i1; i++) { const y = LO + (i + 0.5) * H, dy = y - my; for (let j = j0; j <= j1; j++) { const x = LO + (j + 0.5) * H, dx = x - mx, r2 = dx * dx + dy * dy, lq = lq0 - r2 / (2 * s2), q = Math.exp(lq), f = q * (lq - T.lp[i * NG + j]); rev += f; g0 += f * dx / s2; g1 += f * dy / s2; g2 += f * (r2 / s2 - 2); } }
    const A = H * H; return { fwd, rev: rev * A, gf, gr: [g0 * A, g1 * A, g2 * A] };
  }
  function fitter(T, M, start, which, lr = 0.04) {
    const p = [start[0], start[1], Math.log(start[2])], m = [0, 0, 0], v = [0, 0, 0]; let t = 0;
    return function stepN(n) {
      for (let k2 = 0; k2 < n; k2++) { t++; const r = evalq(T, M, p[0], p[1], Math.exp(p[2]), which === "f"), g = which === "f" ? r.gf.map(v => Math.max(-1, Math.min(1, v))) : r.gr;
        for (let k = 0; k < 3; k++) { m[k] = 0.9 * m[k] + 0.1 * g[k]; v[k] = 0.999 * v[k] + 0.001 * g[k] * g[k]; p[k] -= lr * (m[k] / (1 - 0.9 ** t)) / (Math.sqrt(v[k] / (1 - 0.999 ** t)) + 1e-8); }
        p[0] = Math.max(-2.8, Math.min(2.8, p[0])); p[1] = Math.max(-2.8, Math.min(2.8, p[1])); p[2] = Math.max(Math.log(0.08), Math.min(Math.log(1.6), p[2])); }
      return [p[0], p[1], Math.exp(p[2]), t];
    };
  }
  function sampleQ(mx, my, s, n, seed) { const r = rngU(seed), out = []; for (let i = 0; i < n; i += 2) { const u = Math.max(r(), 1e-12), w = r(), rad = Math.sqrt(-2 * Math.log(u)); out.push([mx + s * rad * Math.cos(2 * Math.PI * w), my + s * rad * Math.sin(2 * Math.PI * w)]); if (i + 1 < n) out.push([mx + s * rad * Math.sin(2 * Math.PI * w), my + s * rad * Math.cos(2 * Math.PI * w)]); } return out; }

  const STARTS = [[0.6, 0.3, 1.0], [0.6, 0.3, 0.3]];
  let toy = 0, tabs = [null, null], q = STARTS[0].slice(), path = [], raf = 0, running = null, startSel = 0;
  const C = () => toy === 0 ? TOY.ring : TOY.grid;
  function tab() { if (!tabs[toy]) tabs[toy] = { T: logTab(C()), M: moments(C()) }; return tabs[toy]; }
  function init() {
    segInit("gl1KlT", toy, (v) => { toy = v; stop(); path = []; render(); });
    segInit("gl1KlSt", startSel, (v) => { startSel = v; stop(); q = STARTS[v].slice(); path = []; syncSliders(); render(); });
    ["gl1KlX", "gl1KlY", "gl1KlS"].forEach(id => $("#" + id).addEventListener("input", () => { stop(); q = [+$("#gl1KlX").value, +$("#gl1KlY").value, +$("#gl1KlS").value]; path = []; syncSliders(); render(); }));
    $("#gl1KlFwd").addEventListener("click", () => run("f"));
    $("#gl1KlRev").addEventListener("click", () => run("r"));
    Course.onCleanup(stop);
    syncSliders(); render();
  }
  function syncSliders() { $("#gl1KlX").value = q[0]; $("#gl1KlY").value = q[1]; $("#gl1KlS").value = q[2]; $("#gl1KlXo").textContent = q[0].toFixed(2); $("#gl1KlYo").textContent = q[1].toFixed(2); $("#gl1KlSo").textContent = q[2].toFixed(3); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = null; }
  function run(which) {
    stop(); const { T, M } = tab(); const f = fitter(T, M, q, which); path = [q.slice()]; running = which;
    let total = 0; render();
    const tick = () => { const r = f(10); total += 10; q = [r[0], r[1], r[2]]; path.push(q.slice()); syncSliders(); render(); if (total < 300) raf = requestAnimationFrame(tick); else { raf = 0; running = null; render(); } };
    raf = requestAnimationFrame(tick);
  }
  function render() {
    const { T, M } = tab(), r = evalq(T, M, q[0], q[1], q[2]);
    const pts = sampleQ(q[0], q[1], q[2], 2000, 1), meas = TOY.measure(pts, C());
    $("#gl1KlRes").innerHTML = resHTML([
      ["Forward KL(p ‖ q)", r.fwd.toFixed(2) + " nats", "what maximum likelihood minimizes"],
      ["Reverse KL(q ‖ p)", r.rev.toFixed(2) + " nats", "log of the mode count: " + Math.log(C().length).toFixed(2)],
      ["Modes covered", meas.modes + " of " + C().length, "≥ 1% of 2,000 samples within 0.3"],
      ["Good samples", pct(meas.good), "within 0.3 of any centre"],
      ["TV distance", meas.tv.toFixed(3), "mode histogram against the target: 0 is perfect, 1 is disjoint"]]);
    drawHist(meas.freq);
    $("#gl1KlInfo").textContent = running ? `Fitting ${running === "f" ? "forward" : "reverse"} KL… step ${path.length * 10 - 10} of 300` : path.length ? `Fit finished after 300 Adam steps: μ = (${q[0].toFixed(2)}, ${q[1].toFixed(2)}), s = ${q[2].toFixed(3)}.` : "Move q with the sliders, or press a Fit button.";
    draw(pts);
  }
  /* per-mode frequency histogram: bars are the samples' shares, ticks the target's */
  function drawHist(freq) {
    const svg = $("#gl1KlHist"); if (!svg) return; svg.innerHTML = "";
    const n = freq.length, W = 640, H = 170, L = 44, R = 8, T = 12, B = 34, bw = (W - L - R) / n;
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent"), bad = css("--bad"), hot = css("--hot");
    const top = Math.max(0.3, ...freq), y = (v) => T + (1 - v / top) * (H - T - B);
    for (const v of [0, 0.25, 0.5, 0.75, 1]) { if (v > top + 1e-9) continue; svgEl("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: line }, svg); txt(svg, { x: L - 6, y: y(v) + 4, "text-anchor": "end", "font-size": 12 }, Math.round(v * 100) + "%", `fill:${mu}`); }
    const tgt = 1 / (n - 1);
    freq.forEach((f, k) => {
      const x = L + k * bw, out = k === n - 1;
      svgEl("rect", { x: x + bw * 0.15, y: y(f), width: bw * 0.7, height: Math.max(0, y(0) - y(f)), fill: out ? bad : acc, "fill-opacity": 0.8 }, svg);
      const ty = y(out ? 0 : tgt); svgEl("line", { x1: x + 1, x2: x + bw - 1, y1: ty, y2: ty, stroke: hot, "stroke-width": 2.5 }, svg);
      if (n <= 9 || out || k % 5 === 0) txt(svg, { x: x + bw / 2, y: H - B + 16, "text-anchor": "middle", "font-size": 12 }, out ? "out" : String(k + 1), `fill:${mu}`);
    });
    txt(svg, { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle", "font-size": 12 }, "mode (bars: samples; orange ticks: target share)", `fill:${ink}`);
  }
  function draw(pts) {
    const cv = $("#gl1KlCv"), ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const Wp = cv.width, sc = Wp / 7, cx = Wp / 2, X = (v) => cx + v * sc, Y = (v) => cx - v * sc;
    const bg = rgbOf("--surface"), acc = rgbOf("--accent"), ink = rgbOf("--ink"), hot = rgbOf("--hot"), line = rgbOf("--line");
    ctx.fillStyle = rgbStr(bg); ctx.fillRect(0, 0, Wp, Wp);
    ctx.strokeStyle = rgbStr(line); ctx.lineWidth = 1; for (let g = -3; g <= 3; g++) { ctx.beginPath(); ctx.moveTo(X(g), 0); ctx.lineTo(X(g), Wp); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, Y(g)); ctx.lineTo(Wp, Y(g)); ctx.stroke(); }
    for (const c of C()) { ctx.fillStyle = rgbStr(acc, 0.25); ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), 0.3 * sc, 0, 7); ctx.fill(); ctx.fillStyle = rgbStr(acc); ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), 0.1 * sc, 0, 7); ctx.fill(); }
    ctx.fillStyle = rgbStr(hot, 0.5); for (const [x, y] of pts) ctx.fillRect(X(x) - 1, Y(y) - 1, 2, 2);
    ctx.strokeStyle = rgbStr(ink); ctx.lineWidth = 2; for (const k of [1, 2]) { ctx.beginPath(); ctx.arc(X(q[0]), Y(q[1]), k * q[2] * sc, 0, 7); ctx.stroke(); }
    if (path.length > 1) { ctx.strokeStyle = rgbStr(mix(ink, hot, 0.5)); ctx.lineWidth = 1.5; ctx.beginPath(); path.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))); ctx.stroke(); }
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["Three ways to be a generative model", "A density you can evaluate (flows, autoregressive), a bound on it (VAE, diffusion), or only a sampler (GAN). Energy-based models give an unnormalized density."],
  ["The chain rule for images", "p(x) = ∏ p(xᵢ | x₍&lt;ᵢ₎) in raster order; −log p(x) is a sum of per-pixel cross-entropies, all computed in one masked pass during training, one pass per pixel when sampling."],
  ["Mask A and mask B", "Mask A (first layer) hides the current pixel and everything after it; mask B (later layers) also lets a position see its own features. Mask B in the first layer leaks the answer."],
  ["The PixelCNN blind spot", "Stacked masked 3 × 3 convolutions never see pixels up and to the right beyond the cone: in row r − d only columns up to c + d. Gated PixelCNN splits a vertical and a horizontal stack, which removes it."],
  ["Why a discretized logistic mixture?", "A 256-way softmax costs 768 logits per pixel, gives sparse gradients and does not know 127 is close to 128. PixelCNN++ predicts a small mixture of logistics per pixel (the paper says about 5 components suffice), binned to the 256 values."],
  ["Bits per dimension", "NLL in nats / (D · ln 2), D = H·W·C. CIFAR-10: D = 3,072; 8 bits/dim is uniform guessing; PixelCNN++ 2.92, Glow 3.35."],
  ["Why dequantize?", "A continuous density on integer data can put spikes on the integers and reach infinite likelihood. Adding uniform noise u ∈ [0, 1)ᴰ makes the continuous NLL an upper bound on the discrete NLL (Jensen)."],
  ["Change of variables", "log p_X(x) = log p_Z(f(x)) + log |det ∂f/∂x|. Coupling layers make the Jacobian triangular: log det = Σ s(x₁)."],
  ["Why invertibility limits flows", "Every layer must keep the full dimension, and a continuous bijection of a Gaussian cannot cut it into separate modes, so density leaks into bridges. Glow: 3.35 bits/dim but FID 48.9 on CIFAR-10."],
  ["Theis et al.'s mixture argument", "0.01·good + 0.99·noise loses at most log 100 ≈ 4.61 nats per image (0.002 bits/dim at 32 × 32 × 3), while 99% of its samples are noise. Likelihood and sample quality can disagree."],
  ["Forward vs reverse KL", "KL(p ‖ q) (maximum likelihood) punishes missing mass: q covers every mode, blurrily. KL(q ‖ p) punishes mass where p is small: q locks onto one mode. GANs lean to the second, diffusion to the first."],
  ["The generative trilemma", "Quality, diversity (mode coverage) and fast sampling. CIFAR-10 (DDGAN Table 1): StyleGAN2-ADA FID 2.92 in 1 pass, recall 0.49; DDPM FID 3.21, recall 0.57, in 1,000 passes."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "family", type: "single", diff: 1,
    stem: "<p>You need a model that gives the exact log-likelihood of an image <i>and</i> draws a sample with one network pass. Which family fits?</p>",
    options: [
      ["An autoregressive model such as PixelCNN++", "Exact likelihood, yes, but sampling takes one pass per pixel: 1,024 passes at 32 × 32."],
      ["A normalizing flow such as Glow", "Correct. The change of variables gives the exact density, and one pass of the inverse network gives a sample."],
      ["A GAN such as StyleGAN2", "One pass per sample, but a GAN defines no density at all."],
      ["A diffusion model such as DDPM", "It gives a bound on the likelihood, not the exact value, and samples with hundreds of passes."]
    ], correct: [1],
    explain: "<p>Flows are the one family with both properties. What they pay is architectural: every layer must be invertible and keep the full dimension, which has held their sample quality back.</p>" },
  { id: "tractable", type: "multi", diff: 1,
    stem: "<p>For which of these can you compute the exact, normalized log-likelihood of a test image? Select all that apply.</p>",
    options: [
      ["PixelCNN++", "Correct. The chain rule makes it a sum of per-pixel log-probabilities."],
      ["RealNVP", "Correct. The change of variables with a triangular Jacobian."],
      ["A VAE", "Only a lower bound (the ELBO), or an importance-sampled estimate."],
      ["An energy-based model", "Its density is exp(−E(x)) / Z, and Z is an integral over all images that nobody computes."],
      ["DCGAN", "A GAN has no density: only a sampler."]
    ], correct: [0, 1],
    explain: "<p>Exact: autoregressive and flow models. Bounds: VAEs and diffusion models. Unnormalized: energy-based models. None: GANs.</p>" },
  { id: "bpd", type: "numeric", diff: 1,
    stem: "<p>A model's test NLL on CIFAR-10 (32 × 32 × 3, 8-bit) is 6,218 nats per image. What is it in bits per dimension? Two decimals.</p>",
    answer: 2.92, tol: 0.01, unit: "bits/dim",
    mistakes: { 2.02: "That divides by 3,072 but forgets the ln 2 that turns nats into bits.", 8.76: "That divides by 1,024 pixels, not 3,072 dimensions (each colour channel is a dimension).", 1.40: "That multiplies by ln 2 instead of dividing by it; bits/dim = nats / (D · ln 2)." },
    explain: "<p>6,218 / (3,072 × 0.6931) = 2.92 bits/dim, PixelCNN++'s published number. The uniform baseline is 8 bits/dim.</p>" },
  { id: "dequant", type: "single", diff: 1,
    stem: "<p>Why do flows add uniform noise to 8-bit pixel values before training a continuous density on them?</p>",
    options: [
      ["As data augmentation, to reduce overfitting", "It does regularize a little, but that is not why it is required."],
      ["Because a continuous density on integer-valued data can grow without bound by concentrating on the integers, so the likelihood would be meaningless", "Correct. With noise in [0, 1) per dimension, the continuous NLL becomes an upper bound on the discrete NLL, so it cannot cheat."],
      ["Because the change of variables needs inputs in [0, 1]", "Scaling to [0, 1] is a separate step with its own log-determinant term."],
      ["To make the Jacobian triangular", "Triangularity comes from the coupling layers, not from the data."]
    ], correct: [1],
    explain: "<p>Without dequantization, a density spike of height h on every integer gives likelihood that grows with h. Averaging the density over each unit cube (Jensen's inequality) turns the continuous objective into an honest bound on the discrete one (M2).</p>" },
  { id: "blind", type: "single", diff: 2,
    stem: "<p>A plain PixelCNN predicts pixel (row r, column c) with a deep stack of masked 3 × 3 convolutions. Which earlier pixels can it <i>never</i> see, however deep the stack?</p>",
    options: [
      ["Pixels in row r − 1 at columns c + 2 and beyond (and, in row r − d, columns beyond c + d)", "Correct. Information reaches a position only from up-left, up, up-right and left. Going up one row moves the cone at most one column right, and leftward links never bring back what lies to the right."],
      ["Pixels to the left in the current row", "These are seen through the horizontal links of mask A and mask B."],
      ["Pixels directly above in any row", "The column above is always inside the cone."],
      ["Nothing: a deep enough stack sees every earlier pixel", "That is the misconception the gated PixelCNN paper corrected: the blind spot stays at any depth."]
    ], correct: [0],
    explain: "<p>The blind spot is a triangle up and to the right. In the lesson's 8 × 8 sampler an 8-layer plain stack sees 84% of all earlier pixels; the gated version with separate vertical and horizontal stacks sees 100%.</p>" },
  { id: "maskcode", type: "code", diff: 2,
    stem: "<p>This builds the masks of a single-channel PixelCNN. The first layer is created with <code>MaskedConv(\"B\", 1, 64)</code>. What happens?</p><pre><code>def make_mask(kind, k=3):\n    m = torch.ones(k, k)\n    m[k // 2, k // 2 + (kind == \"B\"):] = 0   # centre row: right part\n    m[k // 2 + 1:, :] = 0                     # rows below\n    return m</code></pre>",
    options: [
      ["Nothing: A and B are interchangeable", "They differ exactly in the centre weight, which decides whether a position sees itself."],
      ["The first layer sees the pixel it must predict; training loss drops close to zero while samples are noise", "Correct. Mask B keeps the centre weight. In the first layer the centre is the input pixel itself, so the network copies its target. Mask A, which zeroes the centre, must be used there."],
      ["The model can no longer see pixels to the left", "The left part of the centre row is kept by both masks."],
      ["The receptive field grows faster, which improves likelihood", "The likelihood looks better only because the model cheats."]
    ], correct: [1],
    explain: "<p>Mask A hides the current pixel; it is used once, on the input. In later layers a position's own features already depend only on earlier pixels, so mask B may keep the centre. A test-set NLL far below the published range is the symptom.</p>" },
  { id: "passes", type: "numeric", diff: 2,
    stem: "<p>A PixelRNN-style model generates a 64 × 64 RGB image one colour channel at a time (R, then G, then B for each pixel). How many sequential network passes does one sample need?</p>",
    answer: 12288, tol: 0, unit: "passes",
    mistakes: { 4096: "That is one pass per pixel, as in PixelCNN++, which predicts the three channels of a pixel together.", 1024: "That is a 32 × 32 image.", 3072: "That is a 32 × 32 RGB image." },
    explain: "<p>64 × 64 × 3 = 12,288 sub-pixels, each sampled after the previous one. Training is parallel; sampling is not.</p>" },
  { id: "dmol", type: "single", diff: 2,
    stem: "<p>Which is <i>not</i> a reason PixelCNN++ gives for replacing the 256-way softmax with a discretized mixture of logistics?</p>",
    options: [
      ["The softmax does not know that the value 127 is close to 128", "This is one of its reasons: a mixture of logistics is smooth over intensities."],
      ["The softmax is costly in memory", "This is one of its reasons: 256 logits per channel."],
      ["The softmax makes gradients sparse early in training", "This is one of its reasons."],
      ["The softmax cannot assign an exact likelihood", "Correct (this is not a reason). A softmax gives an exact categorical probability; PixelRNN's numbers are exact likelihoods."]
    ], correct: [3],
    explain: "<p>Both outputs give exact discrete likelihoods. The mixture is smaller (10 numbers per component) and builds in that neighbouring intensities are similar, which helped PixelCNN++ reach 2.92 bits/dim.</p>" },
  { id: "logdet", type: "numeric", diff: 2,
    stem: "<p>A Glow step applies an invertible 1 × 1 convolution with a 12 × 12 weight matrix W, |det W| = 2, to a 16 × 16 × 12 feature map. What does this layer add to log p(x), in nats? One decimal.</p>",
    answer: 177.4, tol: 0.3, unit: "nats",
    mistakes: { 0.7: "That is log|det W| for one position; the same W is applied at all 16 × 16 = 256 positions.", 2129.3: "That multiplies by all 3,072 dimensions; the determinant is per position, not per channel.", 256: "That is h · w without the log of the determinant." },
    explain: "<p>The Jacobian is block diagonal with one copy of W per spatial position, so log |det| = h · w · log |det W| = 256 × ln 2 = 177.4 nats.</p>" },
  { id: "theis", type: "numeric", diff: 3,
    stem: "<p>Mix a good model of 64 × 64 × 3 images with weight 0.01 and white noise with weight 0.99. At most how much worse, in bits per dimension, is the mixture's log-likelihood than the good model's? Give it to 5 decimals.</p>",
    answer: 0.00054, tol: 0.00002, unit: "bits/dim",
    mistakes: { 0.00216: "That is the 32 × 32 × 3 value; here D = 12,288.", 4.605: "That is the bound in nats per image, not bits per dimension.", 0.00037: "That divides nats by D without converting to bits (missing 1 / ln 2)." },
    explain: "<p>log(0.01 p) = log p − log 100, so the loss is at most ln 100 = 4.605 nats per image, i.e. 4.605 / (12,288 × ln 2) = 0.00054 bits/dim, while 99% of the samples are noise. Real model differences are hundreds of times larger.</p>" },
  { id: "fwdkl", type: "single", diff: 3,
    stem: "<p>Fit one isotropic Gaussian q = N(μ, s² I) to the 8-mode ring (radius 2, standard deviation 0.1) by maximum likelihood. Where does it end?</p>",
    options: [
      ["On one mode, with s ≈ 0.1", "That is the reverse-KL fit. Maximum likelihood is forward KL."],
      ["At the centre, μ = 0, with s ≈ 1.42, so most samples fall between modes", "Correct. Forward KL with a Gaussian matches moments: μ = E[x] = 0, s² = E‖x‖² / 2 = 2.01. The widget measures about 6% good samples."],
      ["At the centre with s ≈ 0.1", "It would give no mass to any mode: forward KL would be enormous."],
      ["It does not converge, because the target is multimodal", "Forward KL to a Gaussian is convex in the natural parameters and has one optimum."]
    ], correct: [1],
    explain: "<p>Maximum likelihood equals minimizing KL(p ‖ q), which punishes any mode q misses. With one Gaussian the only way to cover all eight is to be wide (M4).</p>" },
  { id: "coupling", type: "multi", diff: 3,
    stem: "<p>About an affine coupling layer y₁ = x₁, y₂ = x₂ ⊙ exp(s(x₁)) + t(x₁). Select all true statements.</p>",
    options: [
      ["Its log-determinant is the sum of the entries of s(x₁)", "Correct. The Jacobian is block triangular with diag(exp s) in the corner."],
      ["Inverting it requires inverting the networks s and t", "No: x₁ = y₁ is known, so s and t are just evaluated again; x₂ = (y₂ − t) ⊙ exp(−s)."],
      ["s and t can be arbitrary deep networks", "Correct. They never need to be invertible or have tractable Jacobians."],
      ["One layer leaves half of the dimensions unchanged, so layers must alternate which half they transform", "Correct. RealNVP alternates checkerboard and channel masks; Glow mixes channels with a 1 × 1 convolution."],
      ["With s = 0 it is NICE's additive coupling, which preserves volume", "Correct. log det = 0, which is why NICE needed a final diagonal scaling layer."]
    ], correct: [0, 2, 3, 4],
    explain: "<p>The design puts all the expressive power into s and t and keeps the determinant and the inverse trivial (M3).</p>" },
  { id: "ood", type: "single", diff: 3,
    stem: "<p>Glow trained on CIFAR-10 gives SVHN test images 2.39 bits/dim, against 3.46 on CIFAR-10's own test set (Nalisnick et al. 2019). What is the best reading?</p>",
    options: [
      ["SVHN is part of CIFAR-10's distribution", "SVHN is house numbers; CIFAR-10 has none."],
      ["The model is overfitted to its training images", "Its CIFAR-10 test bits/dim (3.46) is close to its training value (3.39)."],
      ["Likelihood is dominated by low-level statistics: SVHN images have similar means and smaller variance, so they sit inside CIFAR-10's density. High likelihood is not 'looks like the training data'", "Correct. The paper ties the gap to the data's location and variance, and shows that greying images raises likelihood too."],
      ["Bits/dim cannot be compared across datasets", "Both are 32 × 32 × 3 at 8 bits, so they can; that is what makes the result alarming."]
    ], correct: [2],
    explain: "<p>A likelihood threshold is a poor out-of-distribution detector by itself. Lesson 9.4 covers OOD detection; here the point is that likelihood measures something different from semantic similarity.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in order of publication.</p>",
    items: ["NADE: tractable autoregressive density for binary vectors (2011)", "PixelRNN and PixelCNN (2016)", "PixelCNN++: discretized logistic mixture (2017)", "Glow: invertible 1 × 1 convolutions (2018)", "iGPT: a GPT-2-style transformer on pixel sequences (2020)"],
    start: [3, 1, 4, 0, 2],
    explain: "<p>NADE 2011 → PixelRNN/PixelCNN 2016 → PixelCNN++ 2017 (ICLR) → Glow 2018 → iGPT 2020.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "families", code: "X", label: "Compare & contrast", diff: 1,
    prompt: "Compare autoregressive models, normalizing flows, VAEs, GANs and diffusion models: what each optimizes, what one sample costs, and what you can say about likelihood. Where does each sit on the quality–diversity–speed triangle?",
    model: `<p><b>Autoregressive</b> (PixelCNN++, Image Transformer): exact likelihood by the chain rule, trained as per-pixel cross-entropy; one pass per pixel in sequence (1,024 for 32 × 32). Best likelihoods for years (2.92 bits/dim on CIFAR-10), slow sampling, weaker global structure at pixel level.</p>
<p><b>Flows</b> (RealNVP, Glow): exact likelihood by the change of variables with triangular Jacobians; one inverse pass. Invertibility keeps every layer at full dimension: Glow 3.35 bits/dim but FID 48.9.</p>
<p><b>VAEs</b>: a lower bound (ELBO); one decoder pass. Good coverage, blurrier samples (NVAE FID 23.5).</p>
<p><b>GANs</b>: no likelihood; a learned divergence; one pass. Best quality per pass (StyleGAN2-ADA FID 2.92), lower recall (0.49), mode collapse.</p>
<p><b>Diffusion</b>: a bound, trained as denoising regression; tens to thousands of passes. Quality and coverage (DDPM FID 3.21, recall 0.57) at a high price (1,000 passes, 80.5 s per 100 images on a V100 in DDGAN's measurement).</p>
<p><b>Triangle</b>: GANs at quality + speed, likelihood models at diversity, diffusion at quality + diversity. Later work moves models along it: latent spaces and distillation (13.7, 13.8).</p>`,
    must: ["States what each family optimizes (exact likelihood, bound, adversarial divergence)", "Gives the sampling cost per family in network passes", "Places GANs, diffusion and likelihood models on the triangle"],
    nice: ["Quotes numbers from one setting (CIFAR-10, DDGAN Table 1) rather than mixing settings"],
    senior: ["Says the triangle is not fixed: distillation, latent diffusion and hybrids such as DDGAN move points, and the right corner depends on the product"],
    flags: ["Says GANs maximize likelihood", "Compares FID numbers from different datasets or resolutions"],
    follow: ["Why do flows lag in sample quality at equal size?", "What is recall measuring that FID misses?", "Which family would you pick for lossless compression, and why?"] },
  { id: "blindspot", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the blind spot of the original PixelCNN: where it is, why stacking more layers does not remove it, what it costs, and how the gated PixelCNN fixes it.",
    model: `<p><b>Where.</b> A masked 3 × 3 convolution lets position (r, c) read up-left, up, up-right and left. Composing layers, information in row r − d can arrive only from columns up to c + d, because each step up moves at most one column right and the horizontal links point left. The pixels in row r − 1 at columns c + 2, c + 3, …, and the triangle above them, are never seen.</p>
<p><b>Why depth does not help.</b> Depth widens the cone to the left and upward, but the right boundary of the cone grows only one column per row, at any depth. The gated PixelCNN paper says the blind spot can cover up to a quarter of the potential receptive field.</p>
<p><b>Cost.</b> The model must predict without context that the chain rule allows, so its conditional is worse and its likelihood is lower. In the lesson's 8 × 8 line images an 8-layer plain stack sees 84% of earlier pixels, scores 0.293 bits/dim against 0.267, and 73% of its samples are clean lines against 96%. Lines running down to the left break most: each costs 2.56 nats more than with full context, against about 0.5 for other directions.</p>
<p><b>Fix.</b> Two stacks: a vertical stack with an unmasked kernel that sees whole rows above (its receptive field grows as a rectangle), shifted so it never sees the current row, and a horizontal stack that sees the current row to the left; the vertical output feeds the horizontal one at each layer. Add the gated activation tanh(W_f ∗ x) ⊙ σ(W_g ∗ x).</p>`,
    must: ["Locates the blind spot up and to the right", "Explains with the connectivity why depth does not fix it", "Describes the two-stack fix"],
    nice: ["Mentions the gated activation and that Gated PixelCNN matched PixelRNN (3.03 vs 3.00 bits/dim) in less than half the training time"],
    senior: ["Notes that attention-based models (Image Transformer, iGPT) avoid the problem by construction with a causal mask, at quadratic cost"],
    flags: ["Says more layers remove the blind spot", "Confuses the blind spot with the causal mask itself"],
    follow: ["Why must the vertical stack be shifted down by one row?", "How does a PixelRNN Diagonal BiLSTM avoid the blind spot?", "What would the blind spot look like in a model that generates in column order?"] },
  { id: "klmath", code: "M", label: "Derivation", diff: 2,
    prompt: "Show that maximum likelihood minimizes the forward KL divergence, derive the Gaussian that minimizes KL(p ‖ q) for a given p, and explain what the reverse KL does instead on a multimodal target.",
    model: `<p><b>Maximum likelihood is forward KL.</b> E_p[−log q(x)] = H(p) + KL(p ‖ q); H(p) does not depend on the model, so minimizing the expected NLL minimizes KL(p ‖ q).</p>
<p><b>Gaussian optimum.</b> For q = N(μ, Σ), −E_p log q = ½ log det(2πΣ) + ½ E_p[(x − μ)ᵀ Σ⁻¹ (x − μ)]. The gradient in μ gives μ = E_p[x]; in Σ, Σ = Cov_p[x]. So the best Gaussian matches the mean and covariance. For the ring: μ = 0, s² = (r² + 2σ²)/2 = 2.01, s = 1.42; KL ≈ 3.22 nats, and about 6% of samples land within 0.3 of a mode.</p>
<p><b>Reverse KL.</b> KL(q ‖ p) = E_q[log q − log p] is large wherever q puts mass and p is near zero, so q avoids the gaps and settles on one mode: s ≈ 0.1, KL ≈ log 8 = 2.08 nats, 99% good samples, 1 of 8 modes. Forward KL there is about 400 nats, because seven modes get no mass. The reverse fit has several optima (one per mode on the ring; on the grid even a wide local optimum).</p>`,
    must: ["Derives E[−log q] = H(p) + KL(p ‖ q)", "Derives moment matching for a Gaussian", "Explains mode covering against mode seeking"],
    nice: ["Gives the numbers on a concrete toy"],
    senior: ["Connects it to GAN mode collapse (the non-saturating loss's expected gradient at the optimal discriminator is that of KL(p_g ‖ p_data) − 2 JS, Arjovsky and Bottou 2017, Theorem 2.5) and to diffusion's coverage through its likelihood bound"],
    flags: ["Says the two KLs are the same up to a constant", "Says maximum likelihood is mode seeking"],
    follow: ["Which KL does a VAE's ELBO minimize in the decoder, and which in the encoder?", "Why can the reverse KL fit get stuck depending on initialization?", "What divergence does a GAN minimize at the optimal discriminator?"] },
  { id: "oodlik", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team trained a flow on images from one factory line and wants to flag defective parts as low-likelihood images. In testing, a blank, overexposed frame gets the highest likelihood of all, and some clearly defective parts score above normal ones. What is going on and what do you do?",
    model: `<p><b>Diagnosis.</b> Likelihood is dominated by low-level statistics: smooth, low-variance images are easy to compress, so they get high density even if the model never saw them. Nalisnick et al. (2019) showed Glow trained on CIFAR-10 gives SVHN 2.39 bits/dim against 3.46 on CIFAR-10 test, and constant images very high likelihood; greying images raises likelihood too. A blank frame is the extreme case. A defect that is small or smooth barely moves an image's bits/dim, which is dominated by background texture and noise.</p>
<p><b>What to do.</b> (1) Do not threshold raw likelihood. Correct for complexity: a likelihood ratio against a model of generic images or a compressor's code length, or typicality tests. (2) Use local scores: per-pixel or per-patch NLL maps, which localize defects, rather than one number per image. (3) Compare with feature-based detectors (patch features from a pretrained backbone and nearest-neighbour distances), which are standard for industrial inspection. (4) Add input checks for exposure and blankness. (5) Evaluate on real defects with the metric that matters (recall at a fixed false-alarm rate), including the hard cases.</p>`,
    must: ["Explains that likelihood reflects low-level statistics, not semantics", "Cites the CIFAR-10/SVHN effect or an equivalent", "Proposes a corrected score or a different detector"],
    nice: ["Suggests per-pixel NLL maps for localization"],
    senior: ["Frames the decision as what the deployed metric is (recall at fixed false alarms on real defects) and sets up an evaluation before choosing a method"],
    flags: ["Concludes the model is undertrained and proposes training longer", "Trusts high likelihood as 'normal'"],
    follow: ["Why do constant images get high likelihood under a flow?", "How would a likelihood-ratio score help?", "Would an autoregressive model behave differently?"] },
  { id: "theispaper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Summarize Theis, van den Oord and Bethge, 'A note on the evaluation of generative models' (ICLR 2016). What are its main arguments, and how do they still shape how generative models are evaluated?",
    model: `<p><b>1. Likelihood and sample quality can disagree.</b> A mixture of 1% good model and 99% noise loses at most log 100 ≈ 4.61 nats per image (0.002 bits/dim at 32 × 32 × 3), tiny next to differences of hundreds or thousands of nats between models, while 99% of its samples are noise. In the other direction, a model that stores the training images makes great samples and has terrible test likelihood.</p>
<p><b>2. Dequantization.</b> Adding uniform noise to discrete pixels makes the continuous log-likelihood a lower bound on the discrete one (Jensen), so continuous models can be compared honestly with discrete ones, and NLL in bits relates to lossless compression.</p>
<p><b>3. Parzen-window estimates are unreliable</b> in high dimensions: far from the truth even with many samples, and easy to game (a k-means model beat every tested model).</p>
<p><b>4. Nearest-neighbour checks for memorization are weak</b>: a shift of a few pixels changes the Euclidean nearest neighbour.</p>
<p><b>Impact.</b> Report likelihood in bits/dim with the dequantization stated; never treat it as a quality score; evaluate with the criterion of the application. FID, precision and recall came later (13.11) and have their own failure modes, which is the same lesson again.</p>`,
    must: ["States the mixture argument with the log 100 bound", "Explains that the evaluation criterion must match the application", "Mentions dequantization or Parzen windows"],
    nice: ["Works out the bits/dim number for a concrete image size"],
    senior: ["Connects it to today's practice: FID and human ratings for quality, likelihood for compression, and checks for memorization that do not rely on pixel distance"],
    flags: ["Claims higher likelihood always means better samples", "Uses Parzen-window numbers as evidence"],
    follow: ["Why does dequantization give a bound in that direction?", "How would you test a model for memorization today?", "Is FID immune to the mixture argument?"] }
];

Course.lesson({
  id: "m13-l01",
  setup() {
    Fam.init(); Ras.init(); Bpd.init(); KLW.init();
    Course.onTheme(() => { Fam.render(); Ras.render(); KLW.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
