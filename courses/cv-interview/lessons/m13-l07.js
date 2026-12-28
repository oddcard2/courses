/* Lesson 13.7 · Score-based view and fast sampling */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const f3 = (v) => isFinite(v) ? v.toFixed(3) : "–";
const comma = (v) => Math.round(v).toLocaleString("en-US");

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

/* ================= Shared toy, exact scores and the samplers (module 13) ================= */
/* The block between FS7CORE-BEGIN and FS7CORE-END is the exact code that produced the lesson's measured numbers in Node.
   No network is trained anywhere in this lesson: every sampler calls the exact posterior mean (equivalently the exact score)
   of the noised toy mixture, so every difference between samplers is the sampler's own. */
/* FS7CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7, 13.3 and 13.6) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* the shared 2D toy of module 13: ring of 8 Gaussians (radius 2) or 5 x 5 grid, sd 0.1, equal weights */
const TOY_SD = 0.1, TOY_R = 0.3;
function toyCentres(toy) {
  const c = [];
  if (toy === "ring") for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  else for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) c.push([i, j]);
  return c;
}
/* fs7ModeHist: the per-mode frequency histogram of module 13's shared toy (same definition as 13.3's gn3ModeHist).
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target = 1/K per mode and 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function fs7ModeHist(pts, centres) {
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
/* spread inside the modes (13.6's measure): per-coordinate RMS distance of the good samples to their centre */
function fs7Spread(pts, centres) {
  let ss = 0, ng = 0;
  for (let i = 0; i < pts.length / 2; i++) { const x = pts[2 * i], y = pts[2 * i + 1]; let bd = TOY_R * TOY_R, hit = false; for (const c of centres) { const d = (x - c[0]) ** 2 + (y - c[1]) ** 2; if (d <= bd) { bd = d; hit = true; } } if (hit) { ss += bd; ng++; } }
  return ng ? Math.sqrt(ss / ng / 2) : NaN;
}
/* target samples of the toy (seeded exactly as 13.3's gn3TargetSamples) */
function fs7TargetSamples(toy, seed, n) {
  const C = toyCentres(toy), u = rngU(seed * 104729 + 3), g = gauss(rngU(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * C.length); p[2 * i] = C[k][0] + TOY_SD * g(); p[2 * i + 1] = C[k][1] + TOY_SD * g(); }
  return p;
}
/* this lesson's distance to the true mixture: sliced Wasserstein-1 between the samples and 2,000 target samples
   (seed 101), averaged over 32 directions evenly spaced in [0, pi). In the units of the plane. */
const FS7_DIRS = 32;
const fs7RefCache = {};
function fs7Proj(pts, k) { const a = Math.PI * k / FS7_DIRS, c = Math.cos(a), s = Math.sin(a), n = pts.length / 2, p = new Float64Array(n); for (let i = 0; i < n; i++) p[i] = c * pts[2 * i] + s * pts[2 * i + 1]; return p.sort(); }
function fs7SW(pts, toy) {
  if (!fs7RefCache[toy]) { const r = fs7TargetSamples(toy, 101, 2000); fs7RefCache[toy] = Array.from({ length: FS7_DIRS }, (_, k) => fs7Proj(r, k)); }
  const ref = fs7RefCache[toy], n = pts.length / 2, m = ref[0].length; let tot = 0;
  for (let k = 0; k < FS7_DIRS; k++) {
    const p = fs7Proj(pts, k), R = ref[k]; let s = 0;
    /* W1 between two empirical 1D distributions of possibly different sizes: compare quantiles on a common grid */
    const q = Math.max(n, m);
    for (let i = 0; i < q; i++) { const u = (i + 0.5) / q; s += Math.abs(p[Math.min(n - 1, Math.floor(u * n))] - R[Math.min(m - 1, Math.floor(u * m))]); }
    tot += s / q;
  }
  return tot / FS7_DIRS;
}

/* ---------- the exact score of the noised mixture ---------- */
/* VP process with DDPM's linear schedule in continuous time (Song et al.'s VP SDE): beta(t) = 0.1 + 19.9 t, t in [0, 1].
   x_t = a_t x0 + s_t eps, a_t^2 = abar(t) = exp(-(0.1 t + 9.95 t^2)), s_t^2 = 1 - abar(t).
   The noised mixture is sum_k (1/K) N(a_t mu_k, (a_t^2 0.01 + s_t^2) I), so E[x0 | x_t] (Tweedie) and the score are exact. */
/* every sampler runs from t = 1 (sigma~ = s/a = 152) down to the t where sigma~ = 0.002, EDM's sigma_min (t = 4.0e-5) */
const FS7_SMIN = 0.002;
const fs7LogAbar = (t) => -(0.1 * t + 9.95 * t * t);
function fs7AS(t) { const la = fs7LogAbar(t), a = Math.exp(0.5 * la), s = Math.sqrt(-Math.expm1(la)); return [a, s]; }
const fs7Lambda = (t) => { const [a, s] = fs7AS(t); return Math.log(a / s); };
function fs7TofSigTilde0(st) { const L = Math.log1p(st * st); return (-0.1 + Math.sqrt(0.01 + 4 * 9.95 * L)) / (2 * 9.95); }
const FS7_TMIN = fs7TofSigTilde0(FS7_SMIN);
function fs7TofLambda(l) { /* inverse of lambda(t): abar = 1/(1+e^{-2l}) */ const L = Math.log1p(Math.exp(-2 * l)); return (-0.1 + Math.sqrt(0.01 + 4 * 9.95 * L)) / (2 * 9.95); }
function fs7TofSigTilde(st) { const L = Math.log1p(st * st); return (-0.1 + Math.sqrt(0.01 + 4 * 9.95 * L)) / (2 * 9.95); }
/* posterior mean E[x0 | x_t] for every point, written into out (length 2n). C: centres. Counts as one network evaluation. */
function fs7Denoise(pts, t, C, out) {
  const [a, s] = fs7AS(t), v = a * a * TOY_SD * TOY_SD + s * s, g = a * TOY_SD * TOY_SD / v, K = C.length, n = pts.length / 2;
  const lw = new Float64Array(K);
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1]; let mx = -Infinity;
    for (let k = 0; k < K; k++) { const dx = x - a * C[k][0], dy = y - a * C[k][1]; lw[k] = -(dx * dx + dy * dy) / (2 * v); if (lw[k] > mx) mx = lw[k]; }
    let z = 0, mxx = 0, myy = 0;
    for (let k = 0; k < K; k++) { const w = Math.exp(lw[k] - mx); z += w; mxx += w * (C[k][0] + g * (x - a * C[k][0])); myy += w * (C[k][1] + g * (y - a * C[k][1])); }
    out[2 * i] = mxx / z; out[2 * i + 1] = myy / z;
  }
}
/* the exact score of the noise-convolved mixture p_sigma = sum (1/K) N(mu_k, (0.01 + sigma^2) I) (variance-exploding form, as NCSN) */
function fs7ScoreVE(x, y, sig, C, out) {
  const v = TOY_SD * TOY_SD + sig * sig, K = C.length; let mx = -Infinity; const lw = fs7ScoreVE.lw || (fs7ScoreVE.lw = new Float64Array(25));
  for (let k = 0; k < K; k++) { const dx = x - C[k][0], dy = y - C[k][1]; lw[k] = -(dx * dx + dy * dy) / (2 * v); if (lw[k] > mx) mx = lw[k]; }
  let z = 0, sx = 0, sy = 0;
  for (let k = 0; k < K; k++) { const w = Math.exp(lw[k] - mx); z += w; sx += w * (C[k][0] - x); sy += w * (C[k][1] - y); }
  out[0] = sx / z / v; out[1] = sy / z / v;
}

/* ---------- samplers on the exact score ---------- */
/* time grids from t = 1 down to FS7_TMIN with N steps (N + 1 points): "t" uniform in t (DDPM, DDIM, Song et al.);
   "lam" uniform in lambda = log(a/s) (DPM-Solver); "edm" Karras et al.'s rho = 7 spacing in sigma~ = s/a */
function fs7Grid(kind, N) {
  const g = [1], [a0, s0] = fs7AS(1), smax = s0 / a0, rho = 7, l0 = fs7Lambda(1), l1 = fs7Lambda(FS7_TMIN);
  for (let i = 1; i < N; i++) {
    const r = i / N;
    if (kind === "t") g.push(1 + r * (FS7_TMIN - 1));
    else if (kind === "lam") g.push(fs7TofLambda(l0 + r * (l1 - l0)));
    else g.push(fs7TofSigTilde(Math.pow(Math.pow(smax, 1 / rho) + r * (Math.pow(FS7_SMIN, 1 / rho) - Math.pow(smax, 1 / rho)), rho)));
  }
  if (N > 0) g.push(FS7_TMIN);
  return g;
}
const FS7_SAMPLERS = [
  { key: "ddpm", name: "Ancestral DDPM", grid: "t", order: 1 },
  { key: "euler", name: "Euler (PF-ODE in t)", grid: "t", order: 1 },
  { key: "ddim", name: "DDIM", grid: "t", order: 1 },
  { key: "heun", name: "Heun (EDM)", grid: "edm", order: 2 },
  { key: "dpm2", name: "DPM-Solver-2 (ε form)", grid: "lam", order: 2 },
  { key: "dpmpp", name: "DPM-Solver++(2S)", grid: "lam", order: 2 }
];
/* number of steps a sampler takes within a budget of nfe network evaluations, and the evaluations it then uses */
function fs7Steps(key, nfe) {
  if (key === "heun") { const P = Math.floor((nfe + 1) / 2); return { N: P - 1, P, used: 2 * P - 1 }; }
  if (key === "dpm2" || key === "dpmpp") { const N2 = Math.floor(nfe / 2), N1 = nfe - 2 * N2; return { N: N2 + N1, N2, N1, used: nfe }; }
  return { N: nfe, used: nfe };
}
/* run one sampler: every sampler starts from the same noise x_1 for a given seed; the ancestral sampler draws its extra noise from a second stream.
   Returns the samples at t = 0.001. gridOverride: use one grid for every sampler. */
function fs7Sample(key, nfe, toy, n, gridOverride, seed) {
  seed = seed || 1;
  const C = toyCentres(toy), sp = FS7_SAMPLERS.find(s => s.key === key), st = fs7Steps(key, nfe);
  const g0 = gauss(rngU(seed * 2654435761 + 9)), gz = gauss(rngU(seed * 40503 + 13));
  const x = new Float64Array(2 * n); for (let i = 0; i < 2 * n; i++) x[i] = g0();
  const d = new Float64Array(2 * n), d2 = new Float64Array(2 * n), u = new Float64Array(2 * n);
  const grid = fs7Grid(gridOverride || sp.grid, st.N); let evals = 0;
  const den = (p, t, o) => { fs7Denoise(p, t, C, o); evals++; };
  for (let i = 0; i < st.N; i++) {
    const t = grid[i], s = grid[i + 1], [at, sgt] = fs7AS(t), [as, sgs] = fs7AS(s);
    if (key === "ddim") { den(x, t, d); for (let j = 0; j < 2 * n; j++) { const e = (x[j] - at * d[j]) / sgt; x[j] = as * d[j] + sgs * e; } }
    else if (key === "ddpm") {
      den(x, t, d); const abt = at * at, abs = as * as, b = 1 - abt / abs, c0 = as * b / (1 - abt), c1 = Math.sqrt(1 - b) * (1 - abs) / (1 - abt), sd = Math.sqrt((1 - abs) / (1 - abt) * b);
      for (let j = 0; j < 2 * n; j++) x[j] = c0 * d[j] + c1 * x[j] + sd * gz();
    }
    else if (key === "euler") {
      /* dx/dt = -0.5 beta(t) (x + score), score = (a x0hat - x)/s^2 */
      den(x, t, d); const bt = 0.1 + 19.9 * t, h = s - t;
      for (let j = 0; j < 2 * n; j++) { const sc = (at * d[j] - x[j]) / (sgt * sgt); x[j] += h * (-0.5 * bt * (x[j] + sc)); }
    }
    else if (key === "heun") {
      /* EDM's variables: y = x/a, sig = s/a, dy/dsig = (y - D)/sig; Heun steps between grid points */
      const sa = sgt / at, sb = sgs / as;
      den(x, t, d);
      for (let j = 0; j < 2 * n; j++) { const y = x[j] / at, dy = (y - d[j]) / sa; d2[j] = dy; u[j] = (y + (sb - sa) * dy) * as; }
      den(u, s, d);
      for (let j = 0; j < 2 * n; j++) { const y = x[j] / at, yb = u[j] / as, dyb = (yb - d[j]) / sb; x[j] = (y + (sb - sa) * 0.5 * (d2[j] + dyb)) * as; }
    }
    else if (key === "dpm2") {
      /* the first N1 steps (0 or 1) are DPM-Solver-1 (= DDIM); the rest DPM-Solver-2 with the midpoint in lambda */
      const lt = Math.log(at / sgt), ls = Math.log(as / sgs), h = ls - lt;
      den(x, t, d);
      if (i < st.N1) { for (let j = 0; j < 2 * n; j++) { const e = (x[j] - at * d[j]) / sgt; x[j] = (as / at) * x[j] - sgs * Math.expm1(h) * e; } }
      else {
        const tm = fs7TofLambda(lt + h / 2), [am, sm] = fs7AS(tm);
        for (let j = 0; j < 2 * n; j++) { const e = (x[j] - at * d[j]) / sgt; d2[j] = e; u[j] = (am / at) * x[j] - sm * Math.expm1(h / 2) * e; }
        den(u, tm, d);
        for (let j = 0; j < 2 * n; j++) { const e = (u[j] - am * d[j]) / sm; x[j] = (as / at) * x[j] - sgs * Math.expm1(h) * e; }
      }
    }
    else if (key === "dpmpp") {
      /* data-prediction form: x_s = (sg_s/sg_t) x_t - a_s (e^{-h} - 1) D; with r = 1/2 the combined estimate is D at the midpoint */
      const lt = Math.log(at / sgt), ls = Math.log(as / sgs), h = ls - lt;
      den(x, t, d);
      if (i < st.N1) { for (let j = 0; j < 2 * n; j++) x[j] = (sgs / sgt) * x[j] - as * Math.expm1(-h) * d[j]; }
      else {
        const tm = fs7TofLambda(lt + h / 2), [am, sm] = fs7AS(tm);
        for (let j = 0; j < 2 * n; j++) u[j] = (sm / sgt) * x[j] - am * Math.expm1(-h / 2) * d[j];
        den(u, tm, d);
        for (let j = 0; j < 2 * n; j++) x[j] = (sgs / sgt) * x[j] - as * Math.expm1(-h) * d[j];
      }
    }
  }
  if (key === "heun") { /* EDM's last step: Euler from sigma_min to 0, which returns D */ const tl = st.N > 0 ? FS7_TMIN : 1; den(x, tl, d); for (let j = 0; j < 2 * n; j++) x[j] = d[j]; }
  return { pts: x, evals };
}
/* ---------- Langevin dynamics on the exact score (variance-exploding levels, as NCSN) ---------- */
/* plain: L = 1 level at sigma_min; annealed: L = 10 geometric levels from 4 to 0.01. T steps per level,
   step eta_i = 0.1 (0.01 + sigma_i^2), x <- x + (eta/2) score + sqrt(eta) z. Start: uniform on [-3, 3]^2 (seed 5). */
function fs7Levels(annealed) { if (!annealed) return [0.01]; const L = 10, s1 = 4, sL = 0.01, r = Math.pow(sL / s1, 1 / (L - 1)); return Array.from({ length: L }, (_, i) => s1 * Math.pow(r, i)); }
function fs7Langevin(toy, n, annealed, T, seed) {
  const C = toyCentres(toy), u = rngU((seed || 5) * 104729 + 3), g = gauss(rngU((seed || 5) * 15485863 + 5));
  const x = new Float64Array(2 * n); for (let i = 0; i < 2 * n; i++) x[i] = -3 + 6 * u();
  const lev = fs7Levels(annealed), sc = new Float64Array(2);
  let li = 0, k = 0;
  function step(m) {
    for (let q = 0; q < m && li < lev.length; q++) {
      const sg = lev[li], eta = 0.1 * (TOY_SD * TOY_SD + sg * sg), se = Math.sqrt(eta);
      for (let i = 0; i < n; i++) { fs7ScoreVE(x[2 * i], x[2 * i + 1], sg, C, sc); x[2 * i] += 0.5 * eta * sc[0] + se * g(); x[2 * i + 1] += 0.5 * eta * sc[1] + se * g(); }
      if (++k >= T) { k = 0; li++; }
    }
    return li >= lev.length;
  }
  return { pts: x, step, levels: lev, get level() { return li; }, get k() { return k; } };
}
/* FS7CORE-END */

/* ================= Drawing helpers ================= */
/* per-mode frequency histogram, drawn exactly as in 13.3 and 13.6 (mode bars, dashed target bars, outside bin) */
function fs7DrawHist(svg, h, label) {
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
    if (K <= 8 || k % 5 === 0 || k === K - 1) txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(k + 1));
  });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target " + (100 * t).toFixed(1) + "%)");
  [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: ox1 + 2, y: Yo(v) + 4, class: "rs-n" }, Math.round(100 * v) + ""); });
  svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
  svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 0));
  txt(svg, { x: (ox0 + ox1) / 2, y: y0 - 6, "text-anchor": "middle", class: "rs-n" }, "%");
}
/* the plane -3.2..3.2 on a square canvas: background, axes, the toy's modes as dashed circles; returns the transform */
function fs7Plane(cv, C) {
  const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return null;
  const W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
  ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
  return { ctx, W, S, X, Y };
}
function fs7Modes(P, C) {
  const ctx = P.ctx; ctx.strokeStyle = rgba(rgbOf("--ink"), 0.5); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
  for (const c of C) { ctx.beginPath(); ctx.arc(P.X(c[0]), P.Y(c[1]), TOY_R * P.S, 0, 2 * Math.PI); ctx.stroke(); }
  ctx.setLineDash([]);
}
function fs7Dots(P, pts, C) {
  const ctx = P.ctx, good = rgba(rgbOf("--accent"), 0.55), bad = rgba(rgbOf("--hot"), 0.55), n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1];
    if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 3.4 || Math.abs(y) > 3.4) continue;
    let near = false; for (const c of C) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy <= TOY_R * TOY_R) { near = true; break; } }
    ctx.fillStyle = near ? good : bad; ctx.fillRect(P.X(x) - 1.5, P.Y(y) - 1.5, 3, 3);
  }
}
const fs7Off = (pts) => { let k = 0; for (let i = 0; i < pts.length / 2; i++) { const x = pts[2 * i], y = pts[2 * i + 1]; if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 3.4 || Math.abs(y) > 3.4) k++; } return k; };

/* ================= Widget 1: the exact score field and Langevin dynamics ================= */
/* variance-exploding noise levels, as in NCSN: p_sigma = sum_k (1/K) N(mu_k, (0.01 + sigma^2) I) */
const FS7_SIGS = [0.01, 0.03, 0.1, 0.3, 0.5, 1, 2, 4];
function fs7LogDens(x, y, sig, C) { const v = TOY_SD * TOY_SD + sig * sig; let m = -Infinity; const l = C.map(c => -((x - c[0]) ** 2 + (y - c[1]) ** 2) / (2 * v)); for (const a of l) if (a > m) m = a; let s = 0; for (const a of l) s += Math.exp(a - m); return m + Math.log(s / C.length) - Math.log(2 * Math.PI * v); }
/* a point between two neighbouring modes, and its density relative to a mode centre */
function fs7Gap(toy, sig) {
  const C = toyCentres(toy), p = toy === "ring" ? [2 * Math.cos(Math.PI / 8), 2 * Math.sin(Math.PI / 8)] : [0.5, 0], c = C[toy === "ring" ? 0 : 12];
  const sc = [0, 0]; fs7ScoreVE(p[0], p[1], sig, C, sc); const v = TOY_SD * TOY_SD + sig * sig;
  return { p, ratio: Math.exp(fs7LogDens(p[0], p[1], sig, C) - fs7LogDens(c[0], c[1], sig, C)), step: v * Math.hypot(sc[0], sc[1]) };
}
const Sf = (function () {
  let toy = 0, sig = 0, seed = 1, run = null, kind = "", raf = 0, ms = 0;
  const toyName = () => toy ? "grid" : "ring";
  function drawField(P, C, s) {
    /* density as a shade, on a 64 x 64 grid */
    const ctx = P.ctx, N = 64, W = P.W, cell = W / N, acc = rgbOf("--accent");
    let mx = -Infinity; const L = new Float64Array(N * N);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = -3.2 + 6.4 * (i + 0.5) / N, y = 3.2 - 6.4 * (j + 0.5) / N; const l = fs7LogDens(x, y, s, C); L[j * N + i] = l; if (l > mx) mx = l; }
    for (let k = 0; k < N * N; k++) { const a = Math.max(0, 1 + (L[k] - mx) / 12); if (a > 0) { ctx.fillStyle = rgba(acc, 0.32 * a); ctx.fillRect((k % N) * cell, Math.floor(k / N) * cell, cell + 0.5, cell + 0.5); } }
    /* arrows: sigma_tot^2 * score = E[x0 | x] - x (Tweedie), on a 13 x 13 grid; longer than the spacing are shortened */
    const ink = rgba(rgbOf("--ink"), 0.75), M = 13, sp = 6 / (M - 1), v = TOY_SD * TOY_SD + s * s, sc = [0, 0];
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 1.2;
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
      const x = -3 + i * sp, y = -3 + j * sp; fs7ScoreVE(x, y, s, C, sc);
      let dx = v * sc[0], dy = v * sc[1]; const len = Math.hypot(dx, dy), cap = 0.9 * sp;
      if (len < 1e-6) continue; if (len > cap) { dx *= cap / len; dy *= cap / len; }
      const x0 = P.X(x), y0 = P.Y(y), x1 = P.X(x + dx), y1 = P.Y(y + dy), a = Math.atan2(y1 - y0, x1 - x0);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      if (Math.hypot(x1 - x0, y1 - y0) > 4) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 5 * Math.cos(a - 0.45), y1 - 5 * Math.sin(a - 0.45)); ctx.lineTo(x1 - 5 * Math.cos(a + 0.45), y1 - 5 * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill(); }
    }
  }
  function curSig() { return run && kind === "ann" && run.level < run.levels.length ? run.levels[run.level] : run && kind === "plain" ? 0.01 : FS7_SIGS[sig]; }
  function render() {
    const C = toyCentres(toyName()), s = curSig(), P = fs7Plane($("#fs7SfCv"), C);
    if (P) { drawField(P, C, s); fs7Modes(P, C); if (run) fs7Dots(P, run.pts, C); }
    const g = fs7Gap(toyName(), s);
    let status = "press a Langevin button";
    if (run) { const T = run.T, done = run.level >= run.levels.length; status = done ? "done: " + (run.levels.length * T).toLocaleString("en-US") + " steps, " + (ms / 1000).toFixed(1) + " s here" : (kind === "ann" ? "level " + (run.level + 1) + " of 10, σ = " + run.levels[run.level].toPrecision(2) : "σ = 0.01") + ", step " + run.k + " of " + T; }
    const h = run ? fs7ModeHist(run.pts, C) : null;
    $("#fs7SfRes").innerHTML = resHTML([
      ["Noise level σ", String(s < 0.1 ? s.toPrecision(1) : s), run && kind ? "set by the running sampler" : "per coordinate, added to the toy's 0.1"],
      ["Density between two modes", g.ratio < 1e-3 ? g.ratio.toExponential(1) : pct(g.ratio, 1), "of the density at a mode centre (" + (toy ? "point (0.5, 0)" : "on the ring at 22.5°") + ")"],
      ["Arrow there", g.step.toFixed(3), "|σ²·score| = distance to E[x₀ | x]"],
      ["Langevin", run ? (kind === "ann" ? "annealed" : "plain") : "–", status],
      ["Good samples", h ? pct(h.good) : "–", "within 0.3 of a centre"],
      ["TV distance", h ? h.tv.toFixed(3) : "–", h ? "largest mode " + pct(Math.max(...h.share)) + ", smallest " + pct(Math.min(...h.share)) : "target samples: 0.019–0.035 ring, 0.037–0.054 grid"]
    ]);
    if (h) fs7DrawHist($("#fs7SfHist"), h, kind === "ann" ? "annealed Langevin" : "plain Langevin");
    else { const sv = $("#fs7SfHist"); sv.innerHTML = ""; txt(sv, { x: 4, y: 14, class: "rs-t" }, "the histogram appears when Langevin runs"); }
  }
  function frame() {
    const t0 = performance.now(); let done = false;
    while (!done && performance.now() - t0 < 14) done = run.step(5);
    ms += performance.now() - t0; render();
    if (!done) raf = requestAnimationFrame(frame); else raf = 0;
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function start(ann) { stop(); kind = ann ? "ann" : "plain"; ms = 0; run = fs7Langevin(toyName(), 2000, ann, ann ? 100 : 1000, seed); run.T = ann ? 100 : 1000; render(); raf = requestAnimationFrame(frame); }
  function reset() { stop(); run = null; kind = ""; render(); }
  function init() {
    segInit("fs7SfToy", toy, (v) => { toy = v; reset(); });
    segInit("fs7SfSig", sig, (v) => { sig = v; if (!raf) { run = null; kind = ""; } render(); });
    segInit("fs7SfSeed", seed, (v) => { seed = v; reset(); });
    $("#fs7SfPlain").addEventListener("click", () => start(false));
    $("#fs7SfAnn").addEventListener("click", () => start(true));
    $("#fs7SfReset").addEventListener("click", reset);
    Course.onCleanup(stop);
    render();
  }
  return { init, render };
})();

/* ================= Widget 2: the sampler race on the exact score ================= */
const FS7_NFES = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100];
const FS7_STY = { ddpm: ["--muted", "2 3"], euler: ["--ink", "6 3"], ddim: ["--ink", ""], heun: ["--hot", ""], dpm2: ["--bad", "4 2"], dpmpp: ["--accent", ""] };
function fs7Floor(toy) { const v = [1, 2, 3, 4, 5].map(s => fs7SW(fs7TargetSamples(toy, s, 2000), toy)); return [Math.min(...v), Math.max(...v)]; }
const Race = (function () {
  let toy = 0, si = 2, ni = 7, grid = 0, showT = false, raf = 0, job = null;
  const cache = {}, curves = {}, floors = {};
  const toyName = () => toy ? "grid" : "ring";
  const gName = () => grid ? "edm" : null;
  function get(key, nfe) {
    const id = toyName() + "|" + grid + "|" + key + "|" + nfe;
    if (!cache[id]) {
      const C = toyCentres(toyName()), r = fs7Sample(key, nfe, toyName(), 2000, gName(), 1);
      cache[id] = { pts: r.pts, evals: r.evals, h: fs7ModeHist(r.pts, C), spread: fs7Spread(r.pts, C), sw: fs7SW(r.pts, toyName()), off: fs7Off(r.pts) };
    }
    return cache[id];
  }
  function curveId() { return toyName() + "|" + grid; }
  function runCurves() {
    if (raf) cancelAnimationFrame(raf);
    const id = curveId(); if (!curves[id]) curves[id] = {};
    const todo = []; FS7_SAMPLERS.forEach(s => FS7_NFES.forEach(n => { if (curves[id][s.key + n] === undefined) todo.push([s.key, n]); }));
    job = { id, todo, i: 0 };
    const step = () => {
      const t0 = performance.now();
      while (job.i < job.todo.length && performance.now() - t0 < 30) { const [k, n] = job.todo[job.i++]; curves[job.id][k + n] = get(k, n).sw; }
      drawCurve();
      if (job.i < job.todo.length) raf = requestAnimationFrame(step); else raf = 0;
    };
    raf = requestAnimationFrame(step);
  }
  function drawCurve() {
    const svg = $("#fs7RcCurve"); svg.innerHTML = "";
    const line = css("--line"), ink = css("--ink"), id = curveId(), cv = curves[id] || {};
    const x0 = 40, x1 = 300, y0 = 24, y1 = 170, X = (n) => x0 + Math.log10(n) / 2 * (x1 - x0);
    const lo = Math.log10(0.02), hi = Math.log10(2), Y = (v) => y1 - (Math.log10(Math.min(2, Math.max(0.02, v))) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "distance to the true mixture (sliced W₁) against NFE");
    const fl = floors[toyName()] || (floors[toyName()] = fs7Floor(toyName()));
    svgEl("rect", { x: x0, y: Y(fl[1]), width: x1 - x0, height: Y(fl[0]) - Y(fl[1]), fill: css("--good-soft") }, svg);
    txt(svg, { x: x1 - 2, y: Y(fl[0]) + 11, "text-anchor": "end", class: "rs-n" }, "true samples vs true samples");
    [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v === 2 ? "≥ 2" : String(v)); });
    [1, 2, 5, 10, 20, 50, 100].forEach(n => txt(svg, { x: X(n), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(n)));
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "network evaluations (NFE)");
    FS7_SAMPLERS.forEach((s, k) => {
      const [col, dash] = FS7_STY[s.key]; let d = "";
      FS7_NFES.forEach(n => { const v = cv[s.key + n]; if (v !== undefined) d += (d ? "L" : "M") + X(n).toFixed(1) + " " + Y(v).toFixed(1); });
      if (d) svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": k === si ? 3 : 1.6, "stroke-dasharray": dash }, svg);
      const ly = 30 + 14 * k;
      svgEl("line", { x1: 306, y1: ly - 4, x2: 322, y2: ly - 4, stroke: css(col), "stroke-width": 2, "stroke-dasharray": dash }, svg);
      txt(svg, { x: 325, y: ly, class: "rs-n", style: k === si ? "font-weight:700;fill:" + ink : "" }, ["DDPM", "Euler", "DDIM", "Heun", "DPM-2", "DPM++"][k]);
    });
    const n = FS7_NFES[ni]; svgEl("line", { x1: X(n), y1: y0, x2: X(n), y2: y1, stroke: ink, "stroke-width": 1, "stroke-dasharray": "2 2" }, svg);
    if (job && job.id === id && job.i < job.todo.length) txt(svg, { x: x0 + 4, y: y0 + 10, class: "rs-n" }, "computing " + job.i + " / " + job.todo.length + " runs…");
  }
  function render() {
    const C = toyCentres(toyName()), s = FS7_SAMPLERS[si], n = FS7_NFES[ni];
    $("#fs7RcNo").textContent = String(n);
    const r = showT ? null : get(s.key, n);
    const pts = showT ? fs7TargetSamples(toyName(), 1, 2000) : r.pts, h = showT ? fs7ModeHist(pts, C) : r.h;
    const P = fs7Plane($("#fs7RcCv"), C); if (P) { fs7Modes(P, C); fs7Dots(P, pts, C); }
    fs7DrawHist($("#fs7RcHist"), h, showT ? "target samples" : s.name + ", NFE " + r.evals);
    const st = fs7Steps(s.key, n), gr = grid ? "EDM's ρ = 7 steps" : ({ t: "uniform in t", lam: "uniform in log SNR", edm: "EDM's ρ = 7 steps" })[s.grid];
    $("#fs7RcRes").innerHTML = resHTML(showT ? [
      ["Target samples", "2,000", "seed 1, drawn directly from the mixture"],
      ["Good samples", pct(h.good), "within 0.3 of a centre"],
      ["TV distance", h.tv.toFixed(3), "the noise floor of this measure"],
      ["Spread inside modes", f3(fs7Spread(pts, C)), "per coordinate"],
      ["Sliced W₁", f3(fs7SW(pts, toyName())), "to 2,000 other target samples"]
    ] : [
      ["NFE used", String(r.evals), st.N + " step" + (st.N === 1 ? "" : "s") + ", " + gr + (s.key === "heun" && r.evals < n ? " (Heun needs an odd count)" : "")],
      ["Modes covered", h.modes + " / " + C.length, "≥ 1% of samples within 0.3"],
      ["Good samples", pct(h.good), r.off ? r.off + " of 2,000 points left the plotted square" : "within 0.3 of a centre"],
      ["TV distance", h.tv.toFixed(3), "outside " + pct(h.outside) + " + imbalance " + Math.max(0, h.tv - h.outside).toFixed(3)],
      ["Spread inside modes", f3(r.spread), "target samples: 0.097"],
      ["Sliced W₁ to the mixture", r.sw > 10 ? r.sw.toFixed(0) : r.sw.toFixed(3), "target vs target: " + (floors[toyName()] || (floors[toyName()] = fs7Floor(toyName()))).map(v => v.toFixed(3)).join("–")]
    ]);
    drawCurve();
  }
  function init() {
    segInit("fs7RcToy", toy, (v) => { toy = v; render(); runCurves(); });
    segInit("fs7RcSamp", si, (v) => { si = v; render(); });
    segInit("fs7RcGrid", grid, (v) => { grid = v; render(); runCurves(); });
    $("#fs7RcNfe").addEventListener("input", (ev) => { ni = +ev.target.value; render(); });
    $("#fs7RcTg").addEventListener("change", (ev) => { showT = ev.target.checked; render(); });
    Course.onCleanup(() => { if (raf) cancelAnimationFrame(raf); raf = 0; });
    render(); runCurves();
  }
  return { init, render };
})();

/* ================= Widget 3: the distillation map (published numbers) ================= */
/* kind: "solver" = a training-free sampler on a many-step diffusion model; "dist" = distilled from a teacher;
   "scratch" = a one- or few-step model trained without a teacher. NFE counts network passes, ×2 where guidance runs two. */
const FS7_SETS = {
  c10: "CIFAR-10 32 × 32, unconditional",
  in64: "ImageNet 64 × 64, class-conditional",
  in256: "ImageNet 256 × 256, class-conditional, with guidance",
  in512: "ImageNet 512 × 512, class-conditional, with guidance",
  coco: "Text to image: Stable Diffusion 1.5, COCO 2017 zero-shot FID on 5,000 images"
};
const FS7_MAP = [
  ["c10", "DDPM, ancestral", "solver", 1000, 3.17, "DDIM paper, table 1 (σ̂ column)"],
  ["c10", "DDIM", "solver", 10, 13.36, "DDIM, table 1 (η = 0)"],
  ["c10", "DDIM", "solver", 20, 6.84, "DDIM, table 1"],
  ["c10", "DDIM", "solver", 50, 4.67, "DDIM, table 1"],
  ["c10", "DDIM", "solver", 100, 4.16, "DDIM, table 1"],
  ["c10", "EDM, Heun", "solver", 35, 1.97, "EDM, table 2 (VP, unconditional)"],
  ["c10", "DPM-Solver", "solver", 10, 4.70, "DPM-Solver, abstract"],
  ["c10", "DPM-Solver", "solver", 20, 2.87, "DPM-Solver, abstract"],
  ["c10", "Progressive distillation", "dist", 1, 9.12, "Salimans & Ho, CIFAR-10 comparison"],
  ["c10", "Progressive distillation", "dist", 2, 4.51, "Salimans & Ho"],
  ["c10", "Progressive distillation", "dist", 4, 3.00, "Salimans & Ho"],
  ["c10", "Progressive distillation", "dist", 8, 2.57, "Salimans & Ho"],
  ["c10", "EDM teacher of CD", "solver", 35, 2.04, "Consistency models, table 1"],
  ["c10", "Consistency distillation (CD)", "dist", 1, 3.55, "Consistency models, table 1"],
  ["c10", "Consistency distillation (CD)", "dist", 2, 2.93, "Consistency models, table 1"],
  ["c10", "Consistency training (CT)", "scratch", 1, 8.70, "Consistency models, table 1"],
  ["c10", "Consistency training (CT)", "scratch", 2, 5.83, "Consistency models, table 1"],
  ["c10", "sCT (continuous time)", "scratch", 1, 2.85, "sCM, table 1"],
  ["c10", "sCT (continuous time)", "scratch", 2, 2.06, "sCM, table 1"],
  ["in64", "EDM teacher of CD", "solver", 79, 2.44, "Consistency models, table 2"],
  ["in64", "EDM sampler on ADM's model", "solver", 511, 1.55, "EDM, section 3"],
  ["in64", "Consistency distillation (CD)", "dist", 1, 6.20, "Consistency models, table 2"],
  ["in64", "Consistency distillation (CD)", "dist", 2, 4.70, "Consistency models, table 2"],
  ["in64", "Consistency training (CT)", "scratch", 1, 13.0, "Consistency models, table 2"],
  ["in64", "Consistency training (CT)", "scratch", 2, 11.1, "Consistency models, table 2"],
  ["in64", "DMD", "dist", 1, 2.62, "DMD, abstract"],
  ["in64", "DMD2", "dist", 1, 1.28, "DMD2, abstract"],
  ["in64", "sCD (continuous time)", "dist", 1, 2.44, "sCM, table 1"],
  ["in64", "sCD (continuous time)", "dist", 2, 1.66, "sCM, table 1"],
  ["in64", "sCT (continuous time)", "scratch", 1, 2.04, "sCM, table 1"],
  ["in64", "sCT (continuous time)", "scratch", 2, 1.48, "sCM, table 1"],
  ["in256", "MeanFlow-XL/2 (latent)", "scratch", 1, 3.43, "MeanFlow, table 2"],
  ["in256", "MeanFlow-XL/2 (latent)", "scratch", 2, 2.93, "MeanFlow, table 2"],
  ["in256", "Improved MeanFlow, largest (latent)", "scratch", 1, 1.72, "iMF, abstract (CVPR 2026)"],
  ["in256", "pixel MeanFlow pMF-H/16 (pixels)", "scratch", 1, 2.22, "pMF, table 6 (preprint, January 2026)"],
  ["in256", "CDMD (distribution matching)", "dist", 1, 2.04, "CDMD, abstract (preprint, October 2026)"],
  ["in256", "CDMD (distribution matching)", "dist", 4, 1.37, "CDMD, abstract (preprint, October 2026)"],
  ["in512", "EDM2-XXL teacher, 63 steps × 2", "solver", 126, 1.73, "sCM, table 2 (their re-run)"],
  ["in512", "sCD-XXL (1.5B)", "dist", 1, 2.28, "sCM, table 2"],
  ["in512", "sCD-XXL (1.5B)", "dist", 2, 1.88, "sCM, table 2"],
  ["in512", "sCT-XXL (1.5B)", "scratch", 1, 4.29, "sCM, table 2"],
  ["in512", "sCT-XXL (1.5B)", "scratch", 2, 3.76, "sCM, table 2"],
  ["in512", "pixel MeanFlow pMF-H/32 (pixels)", "scratch", 1, 2.48, "pMF, table 7 (preprint, January 2026)"],
  ["coco", "DPM-Solver (0.88 s)", "solver", 25, 20.1, "ADD, table 2"],
  ["coco", "DPM-Solver (0.34 s)", "solver", 8, 31.7, "ADD, table 2"],
  ["coco", "Progressive distillation (0.09 s)", "dist", 1, 37.2, "ADD, table 2"],
  ["coco", "Progressive distillation (0.13 s)", "dist", 2, 26.0, "ADD, table 2"],
  ["coco", "Progressive distillation (0.21 s)", "dist", 4, 26.4, "ADD, table 2"],
  ["coco", "CFG-aware distillation (0.34 s)", "dist", 8, 24.2, "ADD, table 2"],
  ["coco", "InstaFlow-0.9B (0.09 s)", "dist", 1, 23.4, "ADD, table 2"],
  ["coco", "UFOGen (0.09 s)", "dist", 1, 22.5, "ADD, table 2"],
  ["coco", "ADD-M (0.09 s)", "dist", 1, 19.7, "ADD, table 2"]
];
const FS7_KIND = { solver: ["--ink", "sampler on a many-step model"], dist: ["--accent", "distilled from a teacher"], scratch: ["--hot", "few steps, trained without a teacher"] };
const MapW = (function () {
  let set = 0;
  const keys = Object.keys(FS7_SETS);
  function render() {
    const k = keys[set], rows = FS7_MAP.filter(r => r[0] === k), svg = $("#fs7MapSvg"); svg.innerHTML = "";
    const line = css("--line"), ink = css("--ink");
    const fids = rows.map(r => r[4]), nfes = rows.map(r => r[3]);
    const fLo = Math.floor(Math.log10(Math.min(...fids)) * 4) / 4, fHi = Math.ceil(Math.log10(Math.max(...fids)) * 4) / 4;
    const nHi = Math.max(1, Math.ceil(Math.log10(Math.max(...nfes))));
    const x0 = 44, x1 = 340, y0 = 22, y1 = 186, X = (n) => x0 + Math.log10(n) / nHi * (x1 - x0), Y = (f) => y1 - (Math.log10(f) - fLo) / (fHi - fLo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "FID (lower is better) against network evaluations, log scales");
    const ticks = [1, 1.5, 2, 3, 5, 7, 10, 15, 20, 30, 40].filter(v => Math.log10(v) >= fLo - 1e-9 && Math.log10(v) <= fHi + 1e-9);
    ticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    for (let e = 0; e <= nHi; e++) { const n = Math.pow(10, e); svgEl("line", { x1: X(n), y1: y0, x2: X(n), y2: y1, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: X(n), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, comma(n)); }
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "NFE per image");
    const groups = {}; rows.forEach(r => { (groups[r[1]] = groups[r[1]] || []).push(r); });
    Object.values(groups).forEach(g => {
      const col = css(FS7_KIND[g[0][2]][0]);
      if (g.length > 1) { const s = g.slice().sort((a, b) => a[3] - b[3]); let d = ""; s.forEach((r, i) => { d += (i ? "L" : "M") + X(r[3]).toFixed(1) + " " + Y(r[4]).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 1, opacity: 0.6 }, svg); }
      g.forEach(r => {
        const cx = X(r[3]), cy = Y(r[4]);
        if (r[2] === "scratch") svgEl("rect", { x: cx - 4, y: cy - 4, width: 8, height: 8, fill: col }, svg);
        else if (r[2] === "dist") svgEl("circle", { cx, cy, r: 4.5, fill: col }, svg);
        else svgEl("path", { d: `M${cx} ${cy - 5}L${cx + 5} ${cy + 4}L${cx - 5} ${cy + 4}Z`, fill: col }, svg);
      });
    });
    let ly = y1 + 44; Object.entries(FS7_KIND).forEach(([kk, [c, label]]) => { const col = css(c); if (!rows.some(r => r[2] === kk)) return; const lx = x0 + 6; if (kk === "scratch") svgEl("rect", { x: lx - 4, y: ly - 4, width: 8, height: 8, fill: col }, svg); else if (kk === "dist") svgEl("circle", { cx: lx, cy: ly, r: 4.5, fill: col }, svg); else svgEl("path", { d: `M${lx} ${ly - 5}L${lx + 5} ${ly + 4}L${lx - 5} ${ly + 4}Z`, fill: col }, svg); txt(svg, { x: lx + 9, y: ly + 4, class: "rs-n", style: "fill:" + ink }, label); ly += 14; });
    $("#fs7MapCap").textContent = FS7_SETS[k] + ". " + rows.length + " published results.";
    $("#fs7MapTab").innerHTML = `<thead><tr><th>Method</th><th>Kind</th><th class="num">NFE</th><th class="num">FID</th><th>Source</th></tr></thead><tbody>` +
      rows.slice().sort((a, b) => a[3] - b[3] || a[4] - b[4]).map(r => `<tr><td>${r[1]}</td><td>${{ solver: "sampler", dist: "distilled", scratch: "no teacher" }[r[2]]}</td><td class="num">${comma(r[3])}</td><td class="num">${r[4].toFixed(2)}</td><td>${r[5]}</td></tr>`).join("") + "</tbody>";
  }
  function init() { segInit("fs7MapSet", set, (v) => { set = v; render(); }); render(); }
  return { init, render };
})();

/* ================= Widget 4: what one image costs ================= */
/* seconds per image t = t0 + g n ts (g = 2 when classifier-free guidance runs two passes per step);
   images per GPU-hour = 3,600 / t; dollars per 1,000 images = 1,000 t / 3,600 × price. Same model as 16.7's planner (its M4). */
const FS7_PRE = [
  { name: "25 DPM-Solver steps", n: 25, g: 1, ts: (0.88 - 0.34) / 17, t0: 0.34 - 8 * (0.88 - 0.34) / 17 },
  { name: "50 DDIM steps + guidance", n: 50, g: 2, ts: (0.88 - 0.34) / 17, t0: 0.34 - 8 * (0.88 - 0.34) / 17 },
  { name: "4 distilled steps", n: 4, g: 1, ts: 0.04, t0: 0.05 },
  { name: "1 distilled step", n: 1, g: 1, ts: 0.04, t0: 0.05 }
];
function fs7Cost(n, g, ts, t0, price) { const t = t0 + g * n * ts; return { t, perH: 3600 / t, per1k: 1000 * t / 3600 * price }; }
const Cost = (function () {
  let pre = 0, exact = { ts: FS7_PRE[0].ts, t0: FS7_PRE[0].t0 };
  const val = (id) => Math.max(0, +$("#" + id).value || 0);
  /* the fields show 4 decimals; until the reader edits them, the preset's unrounded fit is used */
  function setPre(i) { const p = FS7_PRE[i]; $("#fs7CoN").value = p.n; $("#fs7CoG").checked = p.g === 2; $("#fs7CoTs").value = p.ts.toFixed(4); $("#fs7CoT0").value = p.t0.toFixed(4); exact = { ts: p.ts, t0: p.t0 }; }
  function render() {
    const n = Math.max(1, Math.round(val("fs7CoN"))), g = $("#fs7CoG").checked ? 2 : 1, price = val("fs7CoP");
    const ts = exact.ts !== null ? exact.ts : val("fs7CoTs"), t0 = exact.t0 !== null ? exact.t0 : val("fs7CoT0");
    const r = fs7Cost(n, g, ts, t0, price);
    $("#fs7CoRes").innerHTML = resHTML([
      ["Network passes", String(g * n), n + " step" + (n === 1 ? "" : "s") + (g === 2 ? " × 2 (guidance)" : "")],
      ["Seconds per image", r.t.toFixed(3), t0.toFixed(3) + " s fixed + " + (g * n * ts).toFixed(3) + " s sampling"],
      ["Images per GPU-hour", comma(r.perH), "one image at a time"],
      ["Cost per 1,000 images", "$" + r.per1k.toFixed(2), "at $" + price.toFixed(2) + " per GPU-hour"]
    ]);
    /* bars: the four presets and the current setting */
    const svg = $("#fs7CoSvg"); svg.innerHTML = "";
    const acc = css("--accent"), muted = css("--muted"), line = css("--line");
    const items = FS7_PRE.map(p => [p.name, fs7Cost(p.n, p.g, p.ts, p.t0, price).t]).concat([["your setting", r.t]]);
    const top = Math.max(...items.map(i => i[1])), x0 = 150, x1 = 340, X = (v) => x0 + v / top * (x1 - x0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "seconds per 512 × 512 image (A100, see the caption)");
    items.forEach(([name, t], i) => {
      const y = 26 + i * 24;
      svgEl("rect", { x: x0, y, width: Math.max(1, X(t) - x0), height: 15, fill: i === items.length - 1 ? acc : muted }, svg);
      txt(svg, { x: x0 - 6, y: y + 12, "text-anchor": "end", class: "rs-n" }, name);
      txt(svg, { x: Math.min(X(t) + 4, x1 - 30), y: y + 12, class: "rs-n" }, t.toFixed(2) + " s");
    });
    svgEl("line", { x1: x0, y1: 22, x2: x0, y2: 26 + items.length * 24, stroke: line, "stroke-width": 1 }, svg);
  }
  function init() {
    segInit("fs7CoPre", pre, (v) => { pre = v; setPre(v); render(); });
    setPre(pre);
    ["fs7CoN", "fs7CoP"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#fs7CoTs").addEventListener("input", () => { exact.ts = null; render(); });
    $("#fs7CoT0").addEventListener("input", () => { exact.t0 = null; render(); });
    $("#fs7CoG").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["The score", "s(x) = ∇ₓ log p(x). Points toward higher density. log Z is constant in x, so the normalizer drops out: a network can output a score with no partition function."],
  ["Denoising score matching", "x = x₀ + σε; regress s_θ(x) onto −ε/σ. Squared error learns E[−ε/σ | x] = ∇log p_σ(x) (Vincent 2011). Same minimizer as explicit score matching (M2); the loss floor is the target's variance."],
  ["Tweedie's formula", "E[x₀ | x] = x + σ²∇log p_σ(x) (Robbins 1956; Efron 2011). VP: ∇log p_t(x) = −E[ε | x]/σ_t, so ε_θ ≈ −σ_t·score: every DDPM is a score model."],
  ["Langevin dynamics", "x ← x + (η/2)∇log p + √η z. Converges to p as η → 0, but separated modes mix exponentially slowly. Toy, exact score: plain TV 0.080–0.113 (wrong weights from the start), annealed 0.027–0.035."],
  ["NCSN", "Song & Ermon 2019: one network for scores at 10 noise levels (σ 1 → 0.01, geometric), 100 Langevin steps per level, step ε·σᵢ²/σ_L², ε = 2 × 10⁻⁵. CIFAR-10 IS 8.87."],
  ["VE and VP SDEs", "VE: dx = √(dσ²/dt) dw (NCSN). VP: dx = −½βx dt + √β dw (DDPM), β = 0.1 + 19.9t. Reverse (Anderson 1982): dx = [f − g²∇log p_t]dt + g dw̄."],
  ["Probability-flow ODE", "dx/dt = f − ½g²∇log p_t. Same marginals as the SDE (Fokker–Planck: diffusion = transport along −½g²∇log p). Deterministic: invertible, exact likelihood (2.99 bits/dim CIFAR-10), big steps."],
  ["DDIM", "x_s = α_s x̂₀ + σ_s ε̂. Euler step of dy/dσ̃ = ε̂ with y = x/α, σ̃ = σ/α; exact if the data is one point. CIFAR-10 FID 13.36 / 6.84 / 4.67 / 4.16 at 10 / 20 / 50 / 100 steps."],
  ["EDM", "σ from 80 to 0.002, ρ = 7 spacing; Heun (2N − 1 NFE); c_skip, c_out, c_in for unit-variance inputs and targets, σ_data = 0.5; ln σ ~ N(−1.2, 1.2²). CIFAR-10 FID 1.79 / 1.97 at 35 NFE."],
  ["DPM-Solver and ++", "Exponential integrator in λ = log(α/σ): linear part exact, network term approximated. CIFAR-10 FID 4.70 at 10 NFE. ++: data prediction + multistep, stable with guidance, 15–20 steps."],
  ["Counting NFE", "Network passes per sample. Heun: 2 per step (EDM 35 = 18 steps). CFG: ×2. Report NFE, wall-clock on named hardware, and quality at matched settings."],
  ["Distillation ladder", "PD: halve steps (CIFAR-10 3.00 at 4). CD: 3.55 / 2.93 at 1 / 2. ADD (SDXL Turbo): adversarial + distillation, 0.09 s vs 0.88 s for 25 steps. DMD2: ImageNet 64 1.28 in 1 step. sCD ImageNet 512 1.88 at 2. MeanFlow 3.43 at 1 (no teacher); iMF 1.72."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "fs7q_norm", type: "single", diff: 1,
    stem: "<p>Why can a network represent the score of an energy-based model p(x) = exp(−E(x))/Z without computing Z?</p>",
    options: [
      ["Because ∇ₓ log p(x) = −∇ₓE(x): log Z does not depend on x, so its gradient is zero.", "Correct. The normalizer is a constant in x and disappears under the gradient."],
      ["Because Z is always 1 for a neural network's output.", "No: Z is the integral of exp(−E) over all inputs and is almost never 1."],
      ["Because score matching estimates Z with Monte Carlo samples.", "Score matching never estimates Z; that is the point of it."],
      ["Because the score is only needed at the data points, where p is known.", "Samplers query the score everywhere, including far from the data, and p is not known anywhere."]
    ], correct: [0],
    explain: "<p>log p = −E − log Z, and ∇ₓ of a constant is zero. A score model can therefore be trained and sampled without a partition function.</p>" },
  { id: "fs7q_eps", type: "numeric", diff: 1,
    stem: "<p>A DDPM's network outputs ε̂ = 0.6 in one coordinate at a step where σ<sub>t</sub> = √(1 − ᾱ<sub>t</sub>) = 0.8. What is its estimate of the score ∇log p<sub>t</sub> in that coordinate?</p>",
    answer: -0.75, tol: 0.005, unit: "",
    mistakes: { "-0.48": "That multiplies by σ. The relation is ε̂ = −σ·score, so the score is −ε̂/σ.", "0.75": "Right size, wrong sign: the score points against the predicted noise.", "-0.6": "That forgets to divide by σ_t." },
    explain: "<p>ε_θ ≈ −σ_t ∇log p_t, so ∇log p_t ≈ −ε̂/σ_t = −0.6/0.8 = −0.75.</p>" },
  { id: "fs7q_tweedie", type: "numeric", diff: 2,
    stem: "<p>Data: x₀ is −1 or +1 with equal probability. Noise: x = x₀ + σε with σ = 1. You observe x = 0.5. What is E[x₀ | x]? Three decimals.</p>",
    answer: 0.462, tol: 0.003, unit: "",
    mistakes: { "0.5": "That is x itself. The denoiser shrinks toward the data points, weighting them by their posterior probabilities.", "0.731": "That is the posterior probability of +1, not the posterior mean (0.731 · 1 + 0.269 · (−1)).", "1": "That snaps to the nearer point; the posterior mean averages both." },
    explain: "<p>The posterior weight of +1 is 1/(1 + e^{−2x/σ²}) = 0.731, so E[x₀ | x] = 0.731 − 0.269 = tanh(x/σ²) = tanh(0.5) = 0.462. By Tweedie the score is (0.462 − 0.5)/1 = −0.038: at x = 0.5 the density is almost flat.</p>" },
  { id: "fs7q_dsm", type: "single", diff: 2,
    stem: "<p>A score network is trained with denoising score matching at one σ. The training loss stops falling at a clearly positive value. What is the best explanation?</p>",
    options: [
      ["The regression target −ε/σ varies for a fixed noisy input; the loss floor is its variance around the true score.", "Correct. Squared error learns the conditional mean; the spread of the targets around it cannot be removed (M2's constant C)."],
      ["The network is underfitting and needs more capacity.", "Possible in practice, but a positive plateau is expected even for a perfect model."],
      ["The learning rate is too high.", "Would show as noise or divergence, and would not explain a stable positive floor."],
      ["Denoising score matching is biased, so it cannot reach the true score.", "It is unbiased: its minimizer is exactly ∇log p_σ."]
    ], correct: [0],
    explain: "<p>Many clean x₀ could have produced a given noisy x, each with its own target. The best a regression can do is their posterior mean, which is the score; the remaining variance is the floor.</p>" },
  { id: "fs7q_lang", type: "multi", diff: 2,
    stem: "<p>On the module's ring, Langevin dynamics with the <b>exact</b> score at σ = 0.01, started uniformly on [−3, 3]², ends with 98.5% of samples inside a mode but TV 0.089. Which statements are true?</p>",
    options: [
      ["The share of particles per mode is set by which basin each particle started in.", "True: diagonal modes own 14.6% of the square, axis modes 10.4%, and particles do not cross."],
      ["Running 3× longer would fix the proportions.", "False: with 3,000 steps the TV is 0.079–0.114 over five seeds, unchanged. Crossing a gap with density 10⁻¹³ of a peak takes astronomically long."],
      ["The score is inaccurate in low-density regions, causing the error.", "False here: the score is exact. That is Song and Ermon's other failure, which a learned score adds."],
      ["Annealing from σ = 4 to 0.01 lets particles redistribute while the gaps are filled.", "True: TV 0.027–0.035, inside the target's own noise floor."]
    ], correct: [0, 3],
    explain: "<p>Plain Langevin samples well locally but mixes between separated modes exponentially slowly. Annealing sets the proportions at high noise and refines locally at low noise.</p>" },
  { id: "fs7q_ode", type: "single", diff: 1,
    stem: "<p>What do the reverse-time SDE and the probability-flow ODE of the same forward process have in common?</p>",
    options: [
      ["The same marginal distribution p_t at every time t.", "Correct. Fokker–Planck gives the same equation for p_t in both."],
      ["The same individual trajectories from a given starting point.", "No: the SDE path is random, the ODE path deterministic."],
      ["The same drift term.", "No: the ODE has half the score term, f − ½g²∇log p, against f − g²∇log p."],
      ["They both need fresh noise at every step.", "Only the SDE does; the ODE needs noise only at the start."]
    ], correct: [0],
    explain: "<p>Writing the diffusion term of Fokker–Planck as transport along −½g²∇log p turns the SDE's density equation into a continuity equation of a deterministic flow (M3).</p>" },
  { id: "fs7q_order", type: "order", diff: 1,
    stem: "<p>Put one deterministic DDIM step from time t to an earlier time s in order.</p>",
    items: [
      "Run the network on (x_t, t) to get ε̂",
      "Compute x̂₀ = (x_t − σ_t ε̂)/α_t",
      "Re-noise with the same ε̂: x_s = α_s x̂₀ + σ_s ε̂",
      "Move on to the next, smaller time"
    ],
    start: [2, 0, 3, 1],
    explain: "<p>One network evaluation, the implied clean estimate, then re-noising to the earlier level with the predicted noise instead of fresh noise. This is one Euler step of dy/dσ̃ = ε̂ (M4).</p>" },
  { id: "fs7q_nfe", type: "numeric", diff: 1,
    stem: "<p>You sample with EDM's Heun sampler, 18 steps (the last one plain Euler), and classifier-free guidance. How many network evaluations does one image cost?</p>",
    answer: 70, tol: 0.5, unit: "NFE",
    mistakes: { "35": "That is EDM's unguided count, 2·18 − 1. Guidance runs a conditional and an unconditional pass per evaluation.", "36": "Heun's last step to σ = 0 is plain Euler, one evaluation, and guidance doubles everything: 2·(2·18 − 1).", "72": "The last step costs one evaluation, not two: (2·18 − 1)·2 = 70." },
    explain: "<p>Heun: 2 evaluations per step except the final Euler step, 2·18 − 1 = 35. Guidance doubles each: 70.</p>" },
  { id: "fs7q_code", type: "code", diff: 2,
    stem: "<p>This deterministic DDIM step gives samples that never become sharp. Which line is wrong?</p><pre><code>eps = net(x, t)                          # line 1\nx0_hat = (x - sigma[t] * eps) / alpha[t]  # line 2\nx0_hat = clip(x0_hat, -1, 1)              # line 3\nx = alpha[s] * x0_hat + sigma[t] * eps    # line 4</code></pre>",
    options: [
      ["Line 1: the network needs x0_hat, not x.", "The network only sees the noisy x_t."],
      ["Line 2: divide by sigma, not alpha.", "x̂₀ = (x_t − σ_t ε̂)/α_t is correct."],
      ["Line 3: clipping is never allowed.", "Clipping x̂₀ to the data range is a standard, harmless choice (DPM-Solver++ uses thresholding)."],
      ["Line 4: the noise must be scaled by sigma[s], the new level, not sigma[t].", "Correct. With σ_t the sample keeps the old noise level at every step, so the noise never goes away."]
    ], correct: [3],
    explain: "<p>DDIM re-noises x̂₀ to the earlier level s: x_s = α_s x̂₀ + σ_s ε̂. Using σ_t leaves the noise at its previous level, so the final sample still carries noise of size σ at the second-to-last level.</p>" },
  { id: "fs7q_cost", type: "numeric", diff: 2,
    stem: "<p>A distilled model takes 0.04 s per network pass plus 0.05 s fixed (text encoder and decoder). You run 4 steps <i>with</i> classifier-free guidance. Seconds per image?</p>",
    answer: 0.37, tol: 0.005, unit: "s",
    mistakes: { "0.21": "That is without guidance: guidance doubles the passes per step.", "0.32": "That leaves out the fixed 0.05 s.", "0.42": "Guidance doubles the passes, not the fixed cost." },
    explain: "<p>t = t₀ + g·n·t_s = 0.05 + 2·4·0.04 = 0.37 s. This is why distilled models fold guidance into a single pass.</p>" },
  { id: "fs7q_heun", type: "single", diff: 3,
    stem: "<p>In the sampler race on the ring, Heun with 9 evaluations has 0.0% good samples, while DDIM with 10 has 81.4%. Both use the exact score. Why?</p>",
    options: [
      ["Heun's correction averages the slope at a very noisy start with the slope near the data; over a few huge steps the average is a poor estimate and overshoots.", "Correct. Second-order accuracy is an asymptotic property that needs the slope to vary little within a step."],
      ["Heun has a bug: second-order methods are always at least as good as Euler.", "No: higher order wins only once steps are small; the lesson's convergence test shows Heun's error falling 4× per halving at small steps."],
      ["Heun used fewer evaluations, 9 instead of 10.", "One evaluation does not explain 0% against 81%."],
      ["The EDM time grid is wrong for this toy.", "DDIM on the same EDM grid gets 77.4% at 10; the grid is not the main problem."]
    ], correct: [0],
    explain: "<p>With four Heun steps (nine evaluations, the last a plain Euler step) from σ̃ = 152, the first step's trapezoid averages two very different slopes. Few-step sampling needs methods built for it: exponential integrators with data prediction (DPM-Solver++ gets 86.9% at 10) or distillation.</p>" },
  { id: "fs7q_onestep", type: "single", diff: 3,
    stem: "<p>One DDIM step with the exact denoiser on the 5 × 5 grid gives 100% good samples, 1 of 25 modes and TV 0.960. What happened?</p>",
    options: [
      ["From pure noise the best denoised guess is the data mean, (0, 0), which happens to be the grid's centre mode; every sample lands there.", "Correct. A one-step denoiser returns E[x₀ | x₁] ≈ the mean; on the ring that point is 2 units from every mode (0% good)."],
      ["The grid is easier than the ring, so one step is enough.", "One mode out of 25 is not success; the histogram shows all mass in one bin."],
      ["DDIM's first step is stochastic and got lucky.", "Deterministic DDIM has no randomness after the starting noise."],
      ["The exact score is wrong at t = 1.", "It is exact; the conditional mean at t = 1 is simply uninformative."]
    ], correct: [0],
    explain: "<p>TV = ½(|1 − 0.04| + 24·0.04) = 0.96. Good-sample share and coverage-of-some-mode can both look fine while the distribution is wrong; this is why few-step models must be trained for few steps.</p>" },
  { id: "fs7q_cm", type: "multi", diff: 3,
    stem: "<p>Which statements about consistency models are true?</p>",
    options: [
      ["The boundary condition f(x, ε) = x is built into the parameterization with c_skip(ε) = 1 and c_out(ε) = 0.", "True: it holds for every parameter value, which rules out the trivial constant solution."],
      ["Consistency distillation compares the student at a noisier point with an EMA copy at a slightly cleaner point of the same teacher ODE path.", "True: eq. 7 of the paper, with θ⁻ an exponential moving average."],
      ["Consistency training needs a pretrained diffusion teacher.", "False: CT replaces the teacher step with a one-sample score estimate; it scored worse in the original paper (CIFAR-10 FID 8.70 at 1 step against CD's 3.55)."],
      ["A consistency model can only be sampled in exactly one step.", "False: multistep sampling re-noises and applies f again (CIFAR-10 CD: 3.55 at 1, 2.93 at 2)."]
    ], correct: [0, 1],
    explain: "<p>Self-consistency propagates the exact boundary value back along each path; the EMA target keeps the bootstrap stable.</p>" },
  { id: "fs7q_fair", type: "multi", diff: 3,
    stem: "<p>A vendor says: \"Our one-step model is 50× faster than diffusion at the same FID.\" Which questions must you ask before believing it?</p>",
    options: [
      ["How many network passes did the baseline use, with guidance counted, and which sampler?", "Needed: a 50-step guided DDIM baseline (100 passes) and a 20-step DPM-Solver++ baseline differ by 5× in passes."],
      ["Was the FID measured on the same dataset, resolution, reference set, number of samples and guidance setting?", "Needed: FIDs from different settings are not comparable at all."],
      ["Is the time measured on the same hardware, batch size and precision, and does it include the text encoder and decoder?", "Needed: at one step the fixed costs can be over half the latency."],
      ["Does the model have more parameters than the baseline?", "Useful context, but the speed and quality claims can be checked without it; parameters matter only through the measured time."]
    ], correct: [0, 1, 2],
    explain: "<p>NFE with guidance counted, wall-clock on named hardware including fixed costs, and quality at matched settings. Then check diversity separately: FID does not isolate it.</p>" }
];

/* ================= Interview practice ================= */
const OES = [
  { id: "fs7oe_derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Show that a DDPM's noise prediction is a scaled score. Then derive the probability-flow ODE from the Fokker–Planck equation and show that DDIM is an Euler step of it.",
    model: "<p><b>Score.</b> For x_t = αx₀ + σε, differentiate p_t(x) = ∫p(x₀)N(x; αx₀, σ²I)dx₀ and divide by p_t: ∇log p_t(x) = E[(αx₀ − x)/σ² | x] = −E[ε | x]/σ (Tweedie). The ε-loss is minimized by ε_θ = E[ε | x_t], so ε_θ ≈ −σ_t∇log p_t. Example: data ±1, σ = 0.5, x = 0.3: E[x₀ | x] = tanh(1.2) = 0.834, score 2.13.</p><p><b>ODE.</b> Fokker–Planck: ∂p/∂t = −∇·(fp) + ½g²Δp. Since Δp = ∇·(p∇log p), ∂p/∂t = −∇·[(f − ½g²∇log p)p], a continuity equation for the flow dx/dt = f − ½g²∇log p. Same p_t as the SDE at every t; trajectories deterministic.</p><p><b>DDIM.</b> Let y = x/α, σ̃ = σ/α; then y = x₀ + σ̃ε is a VE process and its ODE is dy/dσ̃ = ε̂(y, σ̃). Euler from σ̃_t to σ̃_s: y_s = y_t + (σ̃_s − σ̃_t)ε̂; multiply by α_s and use y_t − σ̃_tε̂ = x̂₀: x_s = α_s x̂₀ + σ_s ε̂, DDIM's update. For a single data point ε̂ is constant along the path, so the step is exact.</p>",
    must: ["Tweedie / conditional-mean argument giving ε = −σ·score", "Fokker–Planck diffusion term rewritten as transport", "Change of variables y = x/α, σ̃ = σ/α and the Euler step"],
    nice: ["Worked number", "Exactness for one data point"],
    senior: ["Explains why Euler in σ̃ beats Euler in t, and where the remaining error comes from (path curvature where the mode is decided)"],
    flags: ["Confuses the reverse SDE's drift (g²) with the ODE's (½g²)", "Claims the ODE and SDE have the same trajectories"],
    follow: ["How would you compute a log-likelihood with the ODE?", "Why does DDIM inversion degrade with guidance?", "What does DPM-Solver add over DDIM?"] },
  { id: "fs7oe_compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare progressive distillation, consistency models, adversarial diffusion distillation, distribution matching distillation and MeanFlow: what each trains the student to match, how many steps it targets, and what it costs.",
    model: "<p><b>Progressive distillation</b> matches the teacher's paths: one student step = two teacher DDIM steps, repeated (8,192 → 1 on CIFAR-10). Deterministic targets, stable; errors compound: FID 2.57 / 3.00 / 4.51 / 9.12 at 8 / 4 / 2 / 1 steps. Total cost about one original training run.</p><p><b>Consistency models</b> match endpoints: every point on a teacher ODE path maps to the same output, with f(x, ε) = x built in and an EMA target. 1–2 steps (CIFAR-10 CD 3.55 / 2.93); consistency training needs no teacher but is weaker (8.70 / 5.83) until sCM's continuous-time version (ImageNet 512 sCD 1.88 at 2 steps against a 126-NFE teacher's 1.73).</p><p><b>ADD</b> matches the real-image manifold (a DINOv2-feature discriminator) plus the teacher's denoised outputs (distillation loss). One step, sharp: ADD-M on SD 1.5 FID 19.7 at 0.09 s against 25 DPM-Solver steps' 20.1 at 0.88 s. Risks: GAN-style mode dropping; the released SDXL Turbo uses no guidance.</p><p><b>DMD/DMD2</b> matches the teacher's distribution: the KL gradient is fake score minus real score at noised samples, with a second diffusion model fit online to the generator. DMD2 adds a GAN loss on real images and reaches ImageNet 64 FID 1.28 in one step, below the teacher.</p><p><b>MeanFlow</b> needs no teacher: it learns the average velocity over an interval via u = v − (t − r)du/dt. ImageNet 256 FID 3.43 at 1 NFE (676M, latent), improved MeanFlow 1.72.</p><p>Shared costs: reduced diversity (check per-prompt variety), guidance fixed or removed, loss of sampler flexibility, the teacher's licence for distilled students.</p>",
    must: ["What each matches: paths, endpoints, real manifold + teacher, distribution, average velocity", "Target step counts", "At least one number per method at a named setting"],
    nice: ["Teacher vs no teacher", "Mode-seeking objectives and diversity loss"],
    senior: ["Refuses to rank across settings; names the licence and flexibility costs; knows 2025–26 one-step models trained from scratch"],
    flags: ["Compares FIDs from different datasets", "Says distillation is free"],
    follow: ["Which would you use for an on-device editor?", "Why does DMD need a fake score model?", "How would you measure lost diversity?"] },
  { id: "fs7oe_debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your latent diffusion model looks fine with 50 DDIM steps. A teammate switches to a second-order ε-form solver with 8 steps and guidance scale 9 to save time: images get colour blotches and some are pure noise. With 4 steps of the same solver it is even worse. Diagnose and fix.",
    model: "<p><b>Diagnosis.</b> Two known instabilities compound. First, ε-form high-order solvers extrapolate ε̂, and the implied x̂₀ = (x − σε̂)/α amplifies errors by σ/α, which is huge at the first steps; DPM-Solver++'s authors report that earlier high-order samplers become unstable with large guidance scales. Second, at very few steps a second-order correction can be worse than first order: the slope changes too much within a step (the lesson's race: Heun with 9 evaluations has 0% good samples on the ring with the exact score, DDIM with 10 has 81%; the ε-form DPM-Solver-2 has 0.1% at 10). Guidance at 9 amplifies ε differences further.</p><p><b>Checks.</b> Log x̂₀'s range per step: values far outside the latent range at early steps confirm it. Try the same 8 steps with DDIM: if it is blurry but stable, the solver is the problem, not the model. Check the time grid (uniform in log-SNR for ≤ 20 NFE).</p><p><b>Fixes.</b> Use DPM-Solver++ (data prediction, multistep, with thresholding), 15–20 steps for guided latent sampling; count NFE honestly (guidance doubles it). If the product really needs 4 steps, distill (LCM or an ADD-style student) with guidance folded in, and evaluate diversity against the teacher.</p>",
    must: ["ε-form amplification by σ/α at high noise", "High-order correction unstable at very few steps", "Guidance amplifies the problem", "Switch to data-prediction multistep solver or distill"],
    nice: ["Diagnostic: x̂₀ range per step; compare with DDIM at the same steps", "Time grid choice"],
    senior: ["Uses an exact-score or simple-mixture test to separate sampler bugs from model problems; quotes NFE with guidance"],
    flags: ["Blames the model and retrains", "Raises the guidance scale to fix blotches"],
    follow: ["Why is x̂₀ bounded and ε̂ not?", "What does multistep mean and why is it cheaper?", "When would you accept a stochastic sampler instead?"] },
  { id: "fs7oe_design", code: "S", label: "System design", diff: 2,
    prompt: "Design the generation path for a design tool: live previews while the user types a prompt, and a final high-quality render when they click. Budget: preview under 300 ms on one A100, final under 5 s. Use numbers.",
    model: "<p><b>Two models, one composition.</b> Preview with a distilled one- to four-step student of the same base model used for the final, so the final looks like the preview (ADD's distillation loss is meant to keep the student close to the teacher's outputs). Final with the base model, DPM-Solver++ and guidance.</p><p><b>Budget</b> (ADD's table 2 times for SD 1.5 at 512 × 512, fitted, A100 in mixed precision assumed): one distilled step 0.09 s, four 0.21 s, so 1–2 steps leave room for the text encoder and network latency inside 300 ms; with guidance a 4-step student would cost 0.37 s, so fold guidance in or drop it. Final: 25 DPM-Solver steps 0.88 s; with guidance 1.67 s; even 50 guided DDIM steps (3.26 s) fit in 5 s; a faster solver leaves headroom for the decoder, safety filters and queueing.</p><p><b>Throughput and cost</b>: previews fire on every pause in typing, so they dominate volume; at 0.09 s an A100 makes 40,000 images an hour ($0.05 per 1,000 at $1.99/h) against 4,091 for 25-step finals. Debounce keystrokes, cache text embeddings, batch requests.</p><p><b>Quality gates</b>: per-prompt diversity of the student against the teacher, human ratings on a fixed prompt set (16.7), and safety filters on both paths. Check the teacher's licence for the distilled student.</p>",
    must: ["Distilled student for preview, many-step + guidance for final", "Seconds per image from step count, passes and fixed cost", "Guidance doubling and how to avoid it in previews"],
    nice: ["Debouncing, caching text embeddings, batching", "Preview–final consistency"],
    senior: ["Prices both paths per image, names licence and diversity checks, and plans a human-rated gate"],
    flags: ["Uses the same 50-step guided sampler for previews", "Ignores encoder/decoder time"],
    follow: ["What if previews and finals disagree visibly?", "How would you serve this on phones?", "How do you know the student has not lost diversity?"] },
  { id: "fs7oe_edm", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Summarize Karras et al.'s EDM paper (NeurIPS 2022): what problem it addressed, its main design choices, its results, and what it changed in practice.",
    model: "<p><b>Problem.</b> Diffusion papers changed the noise schedule, network parameterization, loss weighting and sampler together, so gains could not be attributed and samplers were tied to models.</p><p><b>Framework.</b> Every model written as x = y + σn with a denoiser D(x; σ); table 1 puts VP, VE, iDDPM and theirs in one notation.</p><p><b>Sampler.</b> The probability-flow ODE in σ, Heun's second-order method (2N − 1 NFE, Euler for the last step), σ from 80 to 0.002 with ρ = 7 spacing that concentrates steps at low noise; optional tuned stochasticity (churn), which helped on ImageNet-64 but hurt on CIFAR-10 with their improved training.</p><p><b>Training.</b> Preconditioning c_skip, c_out, c_in, c_noise so the network's inputs and targets have unit variance at every σ (σ_data = 0.5), loss weight 1/c_out², ln σ ~ N(−1.2, 1.2²).</p><p><b>Results.</b> CIFAR-10 FID 1.79 (conditional) and 1.97 (unconditional) at 35 NFE; a pre-trained ImageNet-64 model improved to 1.55 by the sampler alone (511 NFE), retrained to 1.36.</p><p><b>Impact.</b> Modular thinking about samplers; c_skip/c_out reused by consistency models for their boundary condition; ρ-spaced grids and Heun became standard; EDM2 followed for larger models.</p>",
    must: ["The four separated choices", "Heun with ρ = 7 grid", "Preconditioning for unit variance", "Numbers with NFE"],
    nice: ["Stochastic sampling result by dataset", "Link to consistency models"],
    senior: ["Explains why separating sampler and training matters for comparing methods and reusing models"],
    flags: ["Claims EDM introduced the probability-flow ODE", "Quotes FID without NFE"],
    follow: ["Why does c_skip → 1 at low σ?", "When does stochastic sampling help?", "How would you choose ρ for a new dataset?"] }
];

Course.lesson({
  id: "m13-l07",
  setup() {
    Sf.init(); Race.init(); MapW.init(); Cost.init();
    Course.onTheme(() => { Sf.render(); Race.render(); MapW.render(); Cost.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
