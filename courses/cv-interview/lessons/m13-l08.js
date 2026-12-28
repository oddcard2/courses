/* Lesson 13.8 · Latent diffusion and guidance */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const f3 = (v) => isFinite(v) ? v.toFixed(3) : "–";
const grp = (v) => Math.round(v).toLocaleString("en-US");
const big = (v) => { if (!isFinite(v)) return "–"; const e = Math.floor(Math.log10(Math.abs(v))); if (e < 6) return grp(v); return (v / Math.pow(10, e)).toFixed(2) + " × 10" + String(e).replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]); };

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

/* ================= Shared toy and exact-score guidance (module 13) ================= */
/* The block between LD8CORE-BEGIN and LD8CORE-END is the exact code that produced the lesson's measured numbers in Node. */
/* LD8CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7, 13.3 and 13.6) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* the shared 2D toy of module 13: ring of 8 Gaussians (radius 2, sd 0.1); this lesson uses the ring only */
const TOY_SD = 0.1, TOY_R = 0.3;
function toyCentres(toy) {
  const c = [];
  if (toy === "ring") for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  else for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) c.push([i, j]);
  return c;
}
/* ld8ModeHist: the per-mode frequency histogram of module 13's shared toy (same definition as 13.3's gn3ModeHist).
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target = 1/K per mode and 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function ld8ModeHist(pts, centres) {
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
/* the same TV distance against a non-uniform target (here: a class-conditional target, 25% on each of the
   class's 4 modes and 0% on the others), outside bin included with target 0 */
function ld8TvTo(h, target) { let tv = h.outside; for (let k = 0; k < h.share.length; k++) tv += Math.abs(h.share[k] - target[k]); return tv / 2; }
/* spread inside the modes (as 13.6's dd6Spread): per-coordinate RMS distance of the good samples to their centre
   (target samples: about 0.097, below 0.1 because the 0.3 cut-off drops the tails) */
function ld8Spread(pts, centres) {
  let ss = 0, ng = 0;
  for (let i = 0; i < pts.length / 2; i++) { const x = pts[2 * i], y = pts[2 * i + 1]; let bd = TOY_R * TOY_R, hit = false; for (const c of centres) { const d = (x - c[0]) ** 2 + (y - c[1]) ** 2; if (d <= bd) { bd = d; hit = true; } } if (hit) { ss += bd; ng++; } }
  return ng ? Math.sqrt(ss / ng / 2) : NaN;
}

/* Two classes on the ring: class A = modes 1-4 (angles 0°, 45°, 90°, 135°), class B = modes 5-8. */
const LD8_C = toyCentres("ring");
const LD8_LAB = LD8_C.map((c, k) => (k <= 3 ? 0 : 1));
const LD8_TARGET = LD8_LAB.map(l => (l === 0 ? 0.25 : 0));

/* Noise levels, variance-preserving: x_t = sqrt(abar) x0 + sqrt(1 - abar) eps, sigma = sqrt((1 - abar)/abar).
   nS levels spaced as EDM recommends (rho = 7) from sigma_max to sigma_min, then sigma = 0.
   sigma_max = 157 matches DDPM's linear schedule at t = 1,000 (abar = 4.04e-5). */
function ld8Levels(nS, smax, smin) {
  const rho = 7, a = Math.pow(smax, 1 / rho), b = Math.pow(smin, 1 / rho), L = [];
  for (let i = 0; i < nS; i++) { const s = Math.pow(a + (nS > 1 ? i / (nS - 1) : 0) * (b - a), rho); L.push({ s, ab: 1 / (1 + s * s) }); }
  L.push({ s: 0, ab: 1 });
  return L;
}
/* DDPM's linear schedule (beta 1e-4 to 0.02, T = 1,000): abar at step t, for SDEdit's t0 */
const LD8_ABAR = (function () { const a = new Float64Array(1001); a[0] = 1; for (let t = 1; t <= 1000; t++) a[t] = a[t - 1] * (1 - (1e-4 + (0.02 - 1e-4) * (t - 1) / 999)); return a; })();

/* The exact noise prediction of a Gaussian mixture (centres C, weights wk, component sd) noised to abar.
   Component k becomes N(sqrt(abar) mu_k, (abar sd^2 + 1 - abar) I); the score is sum_k r_k(x) (sqrt(abar) mu_k - x)/v,
   with r_k the responsibilities, and eps = -sqrt(1 - abar) * score. Writes eps into out[o], out[o + 1]. */
function ld8Eps(C, wk, sd, ab, x, y, out, o) {
  const sa = Math.sqrt(ab), v = ab * sd * sd + 1 - ab, K = C.length; let mx = -Infinity;
  const lw = ld8Eps.buf || (ld8Eps.buf = new Float64Array(64));
  for (let k = 0; k < K; k++) { if (wk[k] <= 0) { lw[k] = -Infinity; continue; } const dx = x - sa * C[k][0], dy = y - sa * C[k][1]; lw[k] = Math.log(wk[k]) - (dx * dx + dy * dy) / (2 * v); if (lw[k] > mx) mx = lw[k]; }
  let Z = 0, mxs = 0, mys = 0;
  for (let k = 0; k < K; k++) { if (lw[k] === -Infinity) continue; const w = Math.exp(lw[k] - mx); Z += w; mxs += w * sa * C[k][0]; mys += w * sa * C[k][1]; }
  const s1 = Math.sqrt(1 - ab) / v;
  out[o] = -s1 * (mxs / Z - x); out[o + 1] = -s1 * (mys / Z - y);
}
/* mixture weights of a class-conditional model that leaks a share `leak` of its mass to the other class */
function ld8Weights(cls, leak) { const nA = LD8_LAB.filter(l => l === cls).length, nB = LD8_LAB.length - nA; return LD8_LAB.map(l => (l === cls ? (1 - leak) / nA : leak / nB)); }

/* The denoisers of the guidance widget, all exact closed forms:
   exact     : conditional = class A's 4 modes (sd 0.1); unconditional = all 8 modes (sd 0.1)
   imperfect : what a network that has not fully learned the task might do: modes too wide (sd 0.15) and 20% of the
               conditional's mass leaked to class B; its unconditional has the same wide modes
   weak      : the guiding model for autoguidance, a worse version of the main model: sd 0.2 and 30% leak */
const LD8_MODELS = { exact: { sd: 0.1, leak: 0 }, imperfect: { sd: 0.15, leak: 0.2 }, weak: { sd: 0.2, leak: 0.3 } };

/* Guided sampling with the deterministic DDIM update (13.7) on 100 EDM-spaced levels.
   guide = "cfg": eps = eps_u + w (eps_c - eps_u) at every level;
   guide = "interval": the same, but only for sigma in (lo, hi]; w = 1 (plain conditional) elsewhere;
   guide = "auto": autoguidance, eps = eps_weak + w (eps_c - eps_weak), the weak model conditioned on the same class.
   Convention: w = 1 is the plain conditional model, w = 0 the unconditional one (Ho and Salimans' w is this w - 1). */
function ld8Guided(o) {
  o = Object.assign({ w: 1, n: 2000, nS: 100, seed: 1, guide: "cfg", lo: 0.3, hi: 3, model: "exact" }, o);
  const M = LD8_MODELS[o.model], L = ld8Levels(o.nS, 157, 0.002);
  const wc = ld8Weights(0, M.leak), wu = LD8_LAB.map(() => 1 / LD8_LAB.length), ww = ld8Weights(0, LD8_MODELS.weak.leak);
  const g = gauss(rngU(o.seed * 7919 + 11)), pts = new Float64Array(2 * o.n), e = new Float64Array(4);
  for (let i = 0; i < 2 * o.n; i++) pts[i] = g();
  for (let j = 0; j < o.nS; j++) {
    const ab = L[j].ab, abp = L[j + 1].ab, s = L[j].s, wt = (o.guide === "interval" && !(s > o.lo && s <= o.hi)) ? 1 : o.w;
    const ra = Math.sqrt(ab), rb = Math.sqrt(1 - ab), rap = Math.sqrt(abp), rbp = Math.sqrt(1 - abp);
    for (let i = 0; i < o.n; i++) {
      const x = pts[2 * i], y = pts[2 * i + 1];
      ld8Eps(LD8_C, wc, M.sd, ab, x, y, e, 2);
      if (o.guide === "auto") ld8Eps(LD8_C, ww, LD8_MODELS.weak.sd, ab, x, y, e, 0); else ld8Eps(LD8_C, wu, M.sd, ab, x, y, e, 0);
      const ex = e[0] + wt * (e[2] - e[0]), ey = e[1] + wt * (e[3] - e[1]);
      const x0x = (x - rb * ex) / ra, x0y = (y - rb * ey) / ra;
      pts[2 * i] = rap * x0x + rbp * ex; pts[2 * i + 1] = rap * x0y + rbp * ey;
    }
  }
  return pts;
}
/* the guidance widget's measures, against the class-A target */
function ld8GuideStats(pts) {
  const h = ld8ModeHist(pts, LD8_C); let onA = 0, aModes = 0, bModes = 0;
  for (let k = 0; k < 8; k++) { if (LD8_LAB[k] === 0) { onA += h.share[k]; if (h.share[k] >= 0.01) aModes++; } else if (h.share[k] >= 0.01) bModes++; }
  return { h, onA, aModes, bModes, tvA: ld8TvTo(h, LD8_TARGET), spread: ld8Spread(pts, LD8_C) };
}

/* SDEdit on the toy: noise each guide point to DDPM step t0 (linear schedule), then run 50 DDIM levels of the exact
   unconditional ring score from that noise level down to 0. t0 is a fraction of the 1,000 steps. */
function ld8Guide(kind, n, seed) {
  const g = gauss(rngU(seed * 3571 + 17)), u = rngU(seed * 6113 + 29), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    if (kind === "small") { const k = Math.floor(u() * 8), a = k * Math.PI / 4; p[2 * i] = 1.3 * Math.cos(a) + 0.1 * g(); p[2 * i + 1] = 1.3 * Math.sin(a) + 0.1 * g(); }
    else if (kind === "stroke") { const s = u(); p[2 * i] = -2.4 + 4.8 * s; p[2 * i + 1] = 0.9 + 0.05 * g(); }
    else { const k = Math.floor(u() * 8), a = k * Math.PI / 4; p[2 * i] = 2 * Math.cos(a) + 0.3 * g(); p[2 * i + 1] = 2 * Math.sin(a) + 0.3 * g(); }
  }
  return p;
}
function ld8SDEdit(guide, t0, seed) {
  const n = guide.length / 2, out = Float64Array.from(guide), step = Math.round(t0 * 1000);
  if (step <= 0) return out;
  const ab0 = LD8_ABAR[step], s0 = Math.sqrt((1 - ab0) / ab0), g = gauss(rngU(seed * 104723 + 7)), e = new Float64Array(2);
  const L = ld8Levels(50, s0, Math.min(0.002, s0)), wu = LD8_C.map(() => 1 / 8);
  for (let i = 0; i < 2 * n; i++) out[i] = Math.sqrt(ab0) * guide[i] + Math.sqrt(1 - ab0) * g();
  for (let j = 0; j < L.length - 1; j++) {
    const ab = L[j].ab, abp = L[j + 1].ab, ra = Math.sqrt(ab), rb = Math.sqrt(1 - ab), rap = Math.sqrt(abp), rbp = Math.sqrt(1 - abp);
    for (let i = 0; i < n; i++) {
      const x = out[2 * i], y = out[2 * i + 1]; ld8Eps(LD8_C, wu, TOY_SD, ab, x, y, e, 0);
      const x0x = (x - rb * e[0]) / ra, x0y = (y - rb * e[1]) / ra;
      out[2 * i] = rap * x0x + rbp * e[0]; out[2 * i + 1] = rap * x0y + rbp * e[1];
    }
  }
  return out;
}
/* SDEdit measures: realism = share of good samples (and the TV distance to the ring's uniform target);
   faithfulness = mean distance from each guide point to its output; kept = share that ends in the mode nearest its input */
function ld8EditStats(guide, out) {
  const n = guide.length / 2, h = ld8ModeHist(out, LD8_C); let d = 0, kept = 0;
  const near = (x, y) => { let b = 0, bd = Infinity; for (let k = 0; k < 8; k++) { const dd = (x - LD8_C[k][0]) ** 2 + (y - LD8_C[k][1]) ** 2; if (dd < bd) { bd = dd; b = k; } } return [b, bd]; };
  for (let i = 0; i < n; i++) {
    d += Math.hypot(out[2 * i] - guide[2 * i], out[2 * i + 1] - guide[2 * i + 1]);
    const a = near(guide[2 * i], guide[2 * i + 1]), b = near(out[2 * i], out[2 * i + 1]);
    if (a[0] === b[0] && b[1] <= TOY_R * TOY_R) kept++;
  }
  return { h, dist: d / n, kept: kept / n };
}
/* LD8CORE-END */
