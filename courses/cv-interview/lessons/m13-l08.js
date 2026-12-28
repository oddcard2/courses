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

/* ---- latent budget (widget 1): formulas only, no measured timings ----
   pixels: 3 H W values; latent: c (H/f)(W/f) values; tokens at the first attention level: (H/(f a p))(W/(f a p)),
   with a = the extra downsampling before the first attention level (SDXL: 2) and p = the transformer's patch size (SD3: 2).
   One self-attention layer of width d over N tokens: projections 4 matmuls of N x d x d = 8 N d^2 FLOPs (multiply-add = 2),
   scores Q K^T and the weighted sum A V: 2 matmuls of N x N x d = 4 N^2 d FLOPs. The same layer in pixel space at the same
   relative level has (f p)^2 times more tokens, so its N^2 term is (f p)^4 times larger. */
function ld8Budget(o) {
  const H = o.side, W = o.side, f = o.f, c = o.c, a = o.a || 1, p = o.p || 1, d = o.d, L = o.L || 0;
  const lh = H / f, lw = W / f, vals = c * lh * lw, pix = 3 * H * W;
  const N = (H / (f * a * p)) * (W / (f * a * p)), Nj = N + (o.joint ? L : 0);
  const proj = 8 * Nj * d * d, attn = 4 * Nj * Nj * d;
  const Np = (H / a) * (W / a), NpJ = Np + (o.joint ? L : 0), projP = 8 * NpJ * d * d, attnP = 4 * NpJ * NpJ * d;
  const cross = o.joint ? 0 : 4 * N * L * d, crossP = o.joint ? 0 : 4 * Np * L * d;
  return { lh, lw, vals, pix, ratio: pix / vals, N, Nj, entries: Nj * Nj, proj, attn, total: proj + attn + cross, cross, Np, entriesP: NpJ * NpJ, totalP: projP + attnP + crossP, attnRatio: attnP / attn };
}
const LD8_PRESETS = {
  sd15: { name: "SD 1.5", side: 512, f: 8, c: 4, a: 1, p: 1, d: 320, L: 77, joint: false },
  sdxl: { name: "SDXL", side: 1024, f: 8, c: 4, a: 2, p: 1, d: 640, L: 77, joint: false },
  sd3: { name: "SD3", side: 1024, f: 8, c: 16, a: 1, p: 2, d: 1536, L: 154, joint: true }
};

/* ---- cross-attention map toy (widget 3): a drawn 16 x 16 latent grid, not a trained model ----
   Each latent position carries a query q = [cat, mat, background] built from soft region masks; each prompt token has a key.
   Attention of position i to token j: softmax_j(beta * q_i . k_j). What cross-attention writes at position i is
   sum_j A_ij v_j, drawn as a mix of the tokens' colours. Prompt-to-Prompt's word swap keeps the source prompt's maps A and
   swaps only the value of the edited word; re-weighting multiplies one word's map by c. */
const LD8_XG = 16;
const LD8_XMASK = (function () {
  const n = LD8_XG, cat = new Float64Array(n * n), mat = new Float64Array(n * n), sig = (v) => 1 / (1 + Math.exp(-v));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dc = Math.hypot((x + 0.5 - 7) / 3.6, (y + 0.5 - 7) / 3.2);
    cat[y * n + x] = sig((1 - dc) / 0.12);
    const inMat = Math.min(y + 0.5 - 10.5, 14.5 - (y + 0.5), x + 0.5 - 1.5, 14.5 - (x + 0.5));
    mat[y * n + x] = sig(inMat / 0.4) * (1 - cat[y * n + x]);
  }
  return { cat, mat };
})();
const LD8_XTOK = {
  a: { k: [0, 0, 1], v: "--muted" }, cat: { k: [1, 0, 0], v: "--hot" }, on: { k: [0, 0.35, 0.65], v: "--muted" },
  mat: { k: [0, 1, 0], v: "--accent" }, dog: { k: [0.7, 1.05, 0], v: "--good" }
};
function ld8XAttn(o) {
  o = Object.assign({ beta: 6, edit: "none", c: 1 }, o);
  const words = ["a", "cat", "on", "a", "mat"], edited = words.slice();
  if (o.edit === "own" || o.edit === "p2p") edited[1] = "dog";
  const mapWords = o.edit === "own" ? edited : words;      /* whose keys make the maps */
  const n = LD8_XG * LD8_XG, J = words.length, A = new Float64Array(n * J), M = LD8_XMASK;
  for (let i = 0; i < n; i++) {
    const q = [M.cat[i], M.mat[i], 1 - Math.max(M.cat[i], M.mat[i])]; let mx = -Infinity; const s = [];
    for (let j = 0; j < J; j++) { const k = LD8_XTOK[mapWords[j]].k; s.push(o.beta * (q[0] * k[0] + q[1] * k[1] + q[2] * k[2])); if (s[j] > mx) mx = s[j]; }
    let Z = 0; for (let j = 0; j < J; j++) { s[j] = Math.exp(s[j] - mx); Z += s[j]; }
    for (let j = 0; j < J; j++) A[i * J + j] = s[j] / Z;
    if (o.edit === "reweight") A[i * J + 1] *= o.c;
  }
  /* summary: positions whose largest written weight is the animal word, inside and outside the cat region (mask > 0.5) */
  let inside = 0, outside = 0, onMat = 0, massIn = 0, mass = 0, catCells = 0, wsum = 0;
  for (let i = 0; i < n; i++) {
    const isCat = M.cat[i] > 0.5, isMat = M.mat[i] > 0.5; if (isCat) catCells++;
    let best = 0; for (let j = 1; j < J; j++) if (A[i * J + j] > A[i * J + best]) best = j;
    if (best === 1) { if (isCat) inside++; else { outside++; if (isMat) onMat++; } }
    mass += A[i * J + 1]; if (isCat) { massIn += A[i * J + 1]; wsum += A[i * J + 1]; }
  }
  return { words, edited, A, J, inside, outside, onMat, catCells, massShareIn: massIn / mass, meanInCat: wsum / catCells };
}
/* LD8CORE-END */

/* ================= Drawing helpers ================= */
/* ld8DrawHist: the module's per-mode frequency histogram, drawn as 13.3's gn3DrawHist (viewBox 0 0 360 210),
   extended to a per-mode target: tgt[k] is the target share of mode k (dashed bar), the outside bin's target is 0.
   tv is the total variation distance to that target, given in the title line. */
function ld8DrawHist(svg, h, label, tgt, tv) {
  svg.innerHTML = "";
  const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
  const K = h.share.length;
  const x0 = 34, x1 = 286, y0 = 30, y1 = 170, ox0 = 310, ox1 = 346;
  let top = Math.max(2 * Math.max(...tgt), ...h.share); top = Math.ceil(top * 100 / (top > 0.2 ? 10 : 2)) * (top > 0.2 ? 10 : 2) / 100;
  const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
  txt(svg, { x: 4, y: 14, class: "rs-t" }, (label ? label + " · " : "") + "TV distance to the target " + tv.toFixed(3));
  [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (100 * v).toFixed(top < 0.1 ? 1 : 0) + "%"); });
  const w = (x1 - x0) / K;
  h.share.forEach((s, k) => {
    const x = x0 + k * w;
    svgEl("rect", { x: x + w * 0.15, y: Y(s), width: w * 0.7, height: y1 - Y(s), fill: acc }, svg);
    if (tgt[k] > 0) svgEl("rect", { x: x + w * 0.08, y: Y(tgt[k]), width: w * 0.84, height: y1 - Y(tgt[k]), fill: "none", stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
    else svgEl("line", { x1: x + w * 0.08, y1: y1, x2: x + w * 0.92, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(k + 1));
  });
  const tset = [...new Set(tgt.map(v => (100 * v).toFixed(1)))].join("% or ");
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target " + tset + "%)");
  [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: ox1 + 2, y: Yo(v) + 4, class: "rs-n" }, Math.round(100 * v) + ""); });
  svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
  svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 0));
  txt(svg, { x: (ox0 + ox1) / 2, y: y0 - 6, "text-anchor": "middle", class: "rs-n" }, "%");
}

/* scatter of 2D points on a square canvas (-3.2..3.2) with the ring's modes as dashed circles: class A modes in the
   accent colour, class B modes in the muted colour; samples coloured by where they land (A mode, B mode, outside) */
function ld8Scatter(cv, pts, opts) {
  const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
  const o = opts || {}, W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
  ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
  const cA = rgbOf("--accent"), cB = rgbOf("--hot"), cI = rgbOf("--ink");
  ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
  LD8_C.forEach((c, k) => { ctx.strokeStyle = rgba(o.classes && LD8_LAB[k] === 1 ? cB : (o.classes ? cA : cI), o.classes ? 0.9 : 0.5); ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); });
  ctx.setLineDash([]);
  if (o.guide) { ctx.fillStyle = rgba(cI, 0.28); const g = o.guide; for (let i = 0; i < g.length / 2; i++) ctx.fillRect(X(g[2 * i]) - 1, Y(g[2 * i + 1]) - 1, 2, 2); }
  if (o.links && o.guide) { ctx.strokeStyle = rgba(cI, 0.35); ctx.lineWidth = 0.8; ctx.beginPath(); for (let i = 0; i < o.links; i++) { ctx.moveTo(X(o.guide[2 * i]), Y(o.guide[2 * i + 1])); ctx.lineTo(X(pts[2 * i]), Y(pts[2 * i + 1])); } ctx.stroke(); }
  const fA = rgba(cA, 0.6), fB = rgba(cB, 0.6), fO = rgba(cI, 0.55);
  for (let i = 0; i < pts.length / 2; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1]; let best = -1, bd = TOY_R * TOY_R;
    for (let k = 0; k < 8; k++) { const d = (x - LD8_C[k][0]) ** 2 + (y - LD8_C[k][1]) ** 2; if (d <= bd) { bd = d; best = k; } }
    ctx.fillStyle = best < 0 ? fO : (o.classes ? (LD8_LAB[best] === 0 ? fA : fB) : fA);
    const px = Math.max(-3.15, Math.min(3.15, x)), py = Math.max(-3.15, Math.min(3.15, y));
    ctx.fillRect(X(px) - 1.5, Y(py) - 1.5, 3, 3);
  }
}

/* a small line chart in an SVG (viewBox 0 0 360 200): xs (values on the x axis, drawn at even spacing if even = true),
   series [{ ys, color, label }], y range [0, ymax], a marker at index cur */
function ld8Lines(svg, xs, series, o) {
  svg.innerHTML = "";
  const ink = css("--ink"), line = css("--line"), x0 = 40, x1 = 350, y0 = 28, y1 = 160, n = xs.length;
  const X = (i) => x0 + (o.even ? i / (n - 1) : (xs[i] - xs[0]) / (xs[n - 1] - xs[0])) * (x1 - x0), Y = (v) => y1 - Math.max(0, Math.min(o.ymax, v)) / o.ymax * (y1 - y0);
  o.yticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, o.yfmt(v)); });
  xs.forEach((v, i) => { if (!o.xlabel || o.xlabel(i)) txt(svg, { x: X(i), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)); });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle", class: "rs-n" }, o.xname);
  if (o.cur != null) svgEl("line", { x1: X(o.cur), y1: y0 - 4, x2: X(o.cur), y2: y1, stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
  let lx = x0;
  series.forEach(s => {
    let d = ""; s.ys.forEach((v, i) => { if (v == null || !isFinite(v)) return; d += (d ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); });
    if (d) svgEl("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-dasharray": s.dash || "" }, svg);
    s.ys.forEach((v, i) => { if (v != null && isFinite(v)) svgEl("circle", { cx: X(i), cy: Y(v), r: 2.5, fill: s.color }, svg); });
    svgEl("line", { x1: lx, y1: 12, x2: lx + 14, y2: 12, stroke: s.color, "stroke-width": 2, "stroke-dasharray": s.dash || "" }, svg);
    const t = txt(svg, { x: lx + 18, y: 16, class: "rs-n" }, s.label); lx += 26 + 6.2 * s.label.length;
  });
}

/* ================= Widget 1: latent budget calculator ================= */
const Budget = (function () {
  let st = Object.assign({}, LD8_PRESETS.sd15), preset = 0;
  const KEYS = ["sd15", "sdxl", "sd3"];
  function sync() {
    $("#ld8BSide").value = String(st.side); $("#ld8BF").value = String(st.f); $("#ld8BC").value = String(st.c);
    $("#ld8BA").value = String(st.a); $("#ld8BP").value = String(st.p); $("#ld8BD").value = String(st.d); $("#ld8BDo").textContent = grp(st.d);
  }
  function render() {
    const b = ld8Budget(st), fx = (v) => big(v);
    $("#ld8BRes").innerHTML = resHTML([
      ["Latent", b.lh + " × " + b.lw + " × " + st.c, grp(b.vals) + " values against " + grp(b.pix) + " pixel values: " + (b.ratio >= 1 ? (b.ratio >= 10 ? b.ratio.toFixed(0) : b.ratio.toFixed(1)) + "× fewer" : (1 / b.ratio).toFixed(1) + "× more")],
      ["Tokens at the first attention level", grp(b.N) + (st.joint ? " + " + st.L + " text" : ""), (st.p > 1 ? "patches of " + st.p + " × " + st.p + " latent cells; " : "") + (st.a > 1 ? "first attention after a further " + st.a + "× downsampling; " : "") + "each token covers " + (st.f * st.a * st.p) + " × " + (st.f * st.a * st.p) + " pixels"],
      ["Attention matrix per head", fx(b.entries) + " entries", "pixel space at the same level: " + fx(b.entriesP)],
      ["One self-attention layer, width " + grp(st.d), fx(b.total) + " FLOPs", "projections " + fx(b.proj) + ", scores and weighted sum " + fx(b.attn) + (st.joint ? " (text tokens inside the joint attention)" : ", cross-attention to " + st.L + " text tokens " + fx(b.cross))],
      ["The same layer in pixel space", fx(b.totalP) + " FLOPs", (b.totalP > 1.01 * b.total ? Math.round(b.totalP / b.total).toLocaleString("en-US") + "× more; the N² term alone " + Math.round(b.attnRatio).toLocaleString("en-US") + "×" : "the same: this setting already works on pixels")]
    ]);
  }
  function init() {
    segInit("ld8BPre", preset, (v) => { preset = v; if (v < 3) { st = Object.assign({}, LD8_PRESETS[KEYS[v]]); sync(); } render(); });
    const bind = (id, key) => $(id).addEventListener("change", (ev) => { st[key] = +ev.target.value; preset = 3; $$pre(); render(); });
    const $$pre = () => document.querySelectorAll("#ld8BPre button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === "3")));
    bind("#ld8BSide", "side"); bind("#ld8BF", "f"); bind("#ld8BC", "c"); bind("#ld8BA", "a"); bind("#ld8BP", "p");
    $("#ld8BP").addEventListener("change", () => { st.joint = st.p > 1; st.L = st.joint ? 154 : 77; render(); });
    $("#ld8BD").addEventListener("input", (ev) => { st.d = +ev.target.value; $("#ld8BDo").textContent = grp(st.d); preset = 3; $$pre(); render(); });
    sync(); render();
  }
  return { init, render };
})();

/* ================= Widget 2: cross-attention maps (drawn toy) ================= */
const XAttn = (function () {
  let word = 1, edit = 0, beta = 6, c = 2;
  const EDITS = ["none", "own", "p2p", "reweight"];
  function paint(cv, fill) {
    const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const n = LD8_XG, s = cv.width / n;
    ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { ctx.fillStyle = fill(y * n + x); ctx.fillRect(x * s, y * s, s - 1, s - 1); }
  }
  function render() {
    const r = ld8XAttn({ beta, edit: EDITS[edit], c }), J = r.J, n = LD8_XG * LD8_XG;
    const shown = r.edited, wj = Math.min(word, J - 1);
    $("#ld8XWords").innerHTML = shown.map((w, j) => `<button type="button" data-v="${j}" aria-pressed="${j === wj}">${w}</button>`).join("");
    document.querySelectorAll("#ld8XWords button").forEach(b => b.addEventListener("click", () => { word = +b.dataset.v; render(); }));
    const acc = rgbOf("--accent"), sunk = rgbOf("--sunk");
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, r.A[i * J + wj]);
    paint($("#ld8XMap"), (i) => rgba(acc, Math.min(1, r.A[i * J + wj] / Math.max(1e-9, Math.max(1, mx)))));
    const cols = shown.map(w => rgbOf(LD8_XTOK[w].v));
    paint($("#ld8XOut"), (i) => {
      let R = 0, G = 0, B = 0, Z = 0;
      for (let j = 0; j < J; j++) { const a = Math.min(r.A[i * J + j], 3); R += a * cols[j][0]; G += a * cols[j][1]; B += a * cols[j][2]; Z += a; }
      const k = Math.min(1, Z); R /= Math.max(Z, 1e-9); G /= Math.max(Z, 1e-9); B /= Math.max(Z, 1e-9);
      return `rgb(${Math.round(k * R + (1 - k) * sunk[0])},${Math.round(k * G + (1 - k) * sunk[1])},${Math.round(k * B + (1 - k) * sunk[2])})`;
    });
    const an = shown[1];
    $("#ld8XRes").innerHTML = resHTML([
      ["Prompt", shown.join(" "), EDITS[edit] === "p2p" ? "maps injected from \"a cat on a mat\", value of \"dog\"" : (EDITS[edit] === "own" ? "\"dog\" makes its own map from its own key" : (EDITS[edit] === "reweight" ? "map of \"cat\" multiplied by " + c.toFixed(1) : "source prompt"))],
      ["Cells written mostly by \"" + an + "\"", r.inside + " inside the cat region, " + r.outside + " outside", "the cat region has " + r.catCells + " of 256 cells; " + r.onMat + " of the outside cells are on the mat"],
      ["Weight of \"" + an + "\" inside the cat region", r.meanInCat.toFixed(3), "mean over the region's cells; share of the word's attention mass there " + pct(r.massShareIn)]
    ]);
    $("#ld8XBo").textContent = beta.toFixed(0); $("#ld8XCo").textContent = c.toFixed(1);
    $("#ld8XCWrap").hidden = EDITS[edit] !== "reweight";
  }
  function init() {
    segInit("ld8XEdit", edit, (v) => { edit = v; render(); });
    $("#ld8XB").addEventListener("input", (ev) => { beta = +ev.target.value; render(); });
    $("#ld8XC").addEventListener("input", (ev) => { c = +ev.target.value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 3: guidance on the toy with exact scores ================= */
const LD8_WS = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 7.5, 10];
const Guide = (function () {
  let wi = 2, model = 0, guide = 0, raf = 0, pending = 0;
  const MODELS = ["exact", "imperfect"], GUIDES = ["cfg", "interval", "auto"], cache = new Map();
  const key = (m, g, i) => m + "|" + g + "|" + i;
  function get(m, g, i) {
    const k = key(m, g, i); if (cache.has(k)) return cache.get(k);
    const pts = ld8Guided({ w: LD8_WS[i], model: MODELS[m], guide: GUIDES[g] }), s = ld8GuideStats(pts);
    const r = { pts, s }; cache.set(k, r); return r;
  }
  function passes(g, w) { if (w === 1) return 100; return g === 1 ? 120 : 200; }
  function drawSweep() {
    const ys = (f) => LD8_WS.map((w, i) => { const r = cache.get(key(model, guide, i)); return r ? f(r.s) : null; });
    ld8Lines($("#ld8GSweep"), LD8_WS, [
      { ys: ys(s => s.tvA), color: css("--accent"), label: "TV to class A" },
      { ys: ys(s => 1 - s.h.good), color: css("--hot"), label: "outside", dash: "4 3" },
      { ys: ys(s => s.spread), color: css("--good"), label: "spread" }
    ], { even: true, ymax: 0.6, yticks: [0, 0.2, 0.4, 0.6], yfmt: (v) => v.toFixed(1), xname: "guidance weight w (w = 1: no guidance)", cur: wi });
  }
  function sweepStep() {
    raf = 0;
    for (let i = 0; i < LD8_WS.length; i++) if (!cache.has(key(model, guide, i))) { get(model, guide, i); drawSweep(); raf = requestAnimationFrame(sweepStep); return; }
  }
  function render() {
    const w = LD8_WS[wi], r = get(model, guide, wi), s = r.s;
    $("#ld8GWo").textContent = String(w);
    ld8Scatter($("#ld8GCv"), r.pts, { classes: true });
    ld8DrawHist($("#ld8GHist"), s.h, "w = " + w, LD8_TARGET, s.tvA);
    let rad = 0; for (let i = 0; i < r.pts.length / 2; i++) rad += Math.hypot(r.pts[2 * i], r.pts[2 * i + 1]); rad /= r.pts.length / 2;
    const gname = guide === 2 ? "autoguidance (weak model: modes 0.2 wide, 30% leak)" : (guide === 1 ? "guidance only for σ in (0.3, 3]" : "classifier-free guidance at every level");
    $("#ld8GRes").innerHTML = resHTML([
      ["Guidance weight", "w = " + w, "Ho and Salimans' w = " + (w - 1) + "; " + gname],
      ["On class A", pct(s.onA), "class-A modes with ≥ 1%: " + s.aModes + " of 4; class-B modes: " + s.bModes + " of 4"],
      ["Good samples", pct(s.h.good), "within 0.3 of any centre"],
      ["TV to the class-A target", f3(s.tvA), "target: 25% on each of modes 1–4, 0% elsewhere"],
      ["Spread inside modes", f3(s.spread), "target samples: 0.097 (13.6's measure)"],
      ["Mean distance from the origin", f3(rad), "modes sit at 2.000"],
      ["Network passes per sample", String(passes(guide, w)), "100 levels; " + (w === 1 ? "one pass each without guidance" : (guide === 1 ? "two passes only on the 20 levels inside the interval" : "two passes per level"))]
    ]);
    drawSweep();
    if (!raf) raf = requestAnimationFrame(sweepStep);
  }
  function schedule() { if (pending) return; pending = setTimeout(() => { pending = 0; render(); }, 0); }
  function init() {
    $("#ld8GW").addEventListener("input", (ev) => { wi = +ev.target.value; schedule(); });
    segInit("ld8GModel", model, (v) => { model = v; schedule(); });
    segInit("ld8GMode", guide, (v) => { guide = v; schedule(); });
    Course.onCleanup(() => { if (raf) cancelAnimationFrame(raf); raf = 0; if (pending) clearTimeout(pending); pending = 0; });
    render();
  }
  return { init, render };
})();

/* ================= Widget 4: SDEdit's starting noise ================= */
const LD8_T0S = Array.from({ length: 21 }, (_, i) => i / 20);
const Edit = (function () {
  let kind = 1, ti = 6;
  const KINDS = ["small", "stroke", "blur"], NAMES = ["a ring drawn too small", "one straight stroke", "a blurry ring"], cache = new Map(), guides = {};
  function guideOf(k) { return guides[k] || (guides[k] = ld8Guide(KINDS[k], 1000, 1)); }
  function get(k, i) {
    const key = k + "|" + i; if (cache.has(key)) return cache.get(key);
    const g = guideOf(k), out = ld8SDEdit(g, LD8_T0S[i], 1), s = ld8EditStats(g, out), r = { out, s }; cache.set(key, r); return r;
  }
  function render() {
    const g = guideOf(kind), r = get(kind, ti), t0 = LD8_T0S[ti], st = Math.round(t0 * 1000), ab = LD8_ABAR[st];
    $("#ld8ETo").textContent = t0.toFixed(2);
    ld8Scatter($("#ld8ECv"), r.out, { guide: g, links: 80 });
    const all = LD8_T0S.map((_, i) => get(kind, i).s);
    ld8Lines($("#ld8ESweep"), LD8_T0S.map(v => v.toFixed(2)), [
      { ys: all.map(s => s.h.good), color: css("--accent"), label: "good (realism)" },
      { ys: all.map(s => s.kept), color: css("--hot"), label: "kept its mode", dash: "4 3" },
      { ys: all.map(s => s.dist / 3), color: css("--good"), label: "distance ÷ 3" }
    ], { even: true, ymax: 1, yticks: [0, 0.5, 1], yfmt: (v) => Math.round(100 * v) + "%", xname: "starting noise t₀ (fraction of DDPM's 1,000 steps)", cur: ti, xlabel: (i) => i % 4 === 0 });
    $("#ld8ERes").innerHTML = resHTML([
      ["Guide", NAMES[kind], "1,000 points; grey: the guide, coloured: the output, lines: the first 80 pairs"],
      ["Starting noise", "t₀ = " + t0.toFixed(2) + " (step " + st + ")", "ᾱ = " + ab.toFixed(4) + ", σ = " + (st ? Math.sqrt((1 - ab) / ab).toFixed(2) : "0")],
      ["Realism", pct(r.s.h.good) + " good", "TV to the ring's target " + f3(r.s.h.tv) + ", modes covered " + r.s.h.modes + " of 8"],
      ["Faithfulness", pct(r.s.kept) + " kept their mode", "mean distance from guide point to output " + r.s.dist.toFixed(2)]
    ]);
  }
  function init() {
    $("#ld8ET").addEventListener("input", (ev) => { ti = +ev.target.value; render(); });
    segInit("ld8EKind", kind, (v) => { kind = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["Latent diffusion in one line", "Train an autoencoder once (E: H × W × 3 → H/f × W/f × c, D back), freeze it, and run 13.6's diffusion model on the rescaled latents; decode once at the end. SD 1.5: f = 8, c = 4, a 512² image → 64 × 64 × 4, 48× fewer values."],
  ["Perceptual vs semantic compression", "The autoencoder removes imperceptible detail (pixel + LPIPS + patch-GAN losses, trained once). The diffusion model learns content and composition. Each stage gets the loss that suits it; every sampling step becomes cheap."],
  ["The autoencoder's regularizer", "KL toward N(0, I) weighted ~10⁻⁶ (a regularizer, not a VAE prior) or a VQ layer. Rombach et al.: f = 4 and 8 balance speed and quality best among f = 1…32."],
  ["Latent scaling factor", "z ← z/σ̂, σ̂ estimated from the first batch, so latents have unit standard deviation and the schedule's SNR means what it says. With std 5 left in, every step has 25× the intended SNR. Undo before decoding."],
  ["Channels, not smaller f", "Halving f multiplies the attention term by 16; more channels add information per position. SD3: 4 → 16 channels at f = 8, reconstruction FID 2.41 → 1.06, but the denoiser needs more capacity. SD3 and FLUX.1 use 16."],
  ["Cross-attention conditioning", "Q from latent positions, K and V from text tokens: softmax(QKᵀ/√d)V. Each position reads the words that concern it; per-word maps give layout. Cost 4NLd, linear in N (L = 77 for CLIP). Pooled embeddings ride on the timestep embedding."],
  ["CLIP vs T5 text encoders", "SD 1.x: frozen CLIP ViT-L/14. Imagen: frozen T5-XXL (4.6B); growing the text encoder helped more than growing the U-Net. SD3 uses two CLIPs + T5; dropping T5 at inference: aesthetics 50%, typography 38% win rate."],
  ["SDXL's changes", "2.6B U-Net (vs 860M), transformer blocks [0, 2, 10] with none at the highest level; CLIP ViT-L + OpenCLIP bigG (context 2,048) + pooled bigG; size and crop conditioning (39% of data kept); optional refiner over the lowest 200 noise levels."],
  ["Classifier guidance", "∇log p(x | y) = ∇log p(x) + ∇log p(y | x). ε̂ = ε − √(1 − ᾱ)·s·∇log p_φ(y | x_t), with a classifier trained on noisy x_t. Samples ≈ p(x)p(y | x)^s."],
  ["Classifier-free guidance", "Drop c with p = 0.1–0.2 in training. ε̃ = ε_∅ + w(ε_c − ε_∅); w = 1 none, w = 0 unconditional (GLIDE, Diffusers, 2024 papers). Ho & Salimans: (1 + w′)ε_c − w′ε_∅, w = 1 + w′. Two passes per step. Targets ≈ p(x | c)p(c | x)^(w−1)."],
  ["Taming guidance", "Imagen's dynamic thresholding: s = high percentile of |x̂₀|, clip to [−s, s], divide by s. Interval: guide only mid σ (EDM2-XXL FID 1.81 → 1.40). Autoguidance: weak copy instead of ∅ (EDM2-XXL 1.91 → 1.25). Negative prompt replaces ∅."],
  ["Editing toolbox", "SDEdit: noise the guide to t₀, denoise (t₀ 0.3–0.6). Inpainting model: +5 input channels in SD (masked latent + mask), zero-initialized. Prompt-to-Prompt: inject attention maps for τ steps. Null-text inversion: optimize ∅ per step. InstructPix2Pix: 454k generated pairs, two scales."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "ld8q_why", type: "single", diff: 1,
    stem: "<p>What is the main reason latent diffusion runs the diffusion model in an autoencoder's latent space?</p>",
    options: [
      ["The latent space is discrete, so the model can use a softmax.", "Stable Diffusion's latent is continuous (KL-regularized); discrete tokens suit autoregressive models (13.2)."],
      ["Every sampling step then touches far fewer values and attention sees far fewer tokens, while imperceptible detail is left to a decoder trained once.", "Correct. Perceptual compression once, semantic modelling in the cheap latent."],
      ["It removes the need for a noise schedule.", "The diffusion model on latents uses the same forward process and schedule as in pixel space."],
      ["It makes the model exactly likelihood-optimal for pixels.", "No: the decoder adds an error floor (M1), and likelihoods in latent space are not pixel likelihoods."]
    ], correct: [1],
    explain: "<p>Rombach et al. separate perceptual from semantic compression: an autoencoder with perceptual and adversarial losses handles detail; the diffusion model learns content on a grid 48 times smaller than the image for f = 8 and 4 channels.</p>" },
  { id: "ld8q_vals", type: "numeric", diff: 1,
    stem: "<p>SDXL encodes a 1024 × 1024 RGB image into a 128 × 128 × 4 latent. How many times fewer values does the latent have than the image?</p>",
    answer: 48, tol: 0.01, unit: "×",
    mistakes: { "64": "That is f² = 8², counting positions only; the image has 3 values per pixel and the latent 4 per position: 64 × 3/4 = 48.", "192": "That is f² × 3, forgetting that the latent has 4 channels.", "16": "That is 64/4, dividing by the channels instead of multiplying by 3/4." },
    explain: "<p>3 × 1024² = 3,145,728 against 4 × 128² = 65,536: a ratio of 48.</p>" },
  { id: "ld8q_conv", type: "single", diff: 1,
    stem: "<p>A pipeline uses guidance_scale = 7.5 in the convention ε̃ = ε_∅ + w(ε_c − ε_∅). What is the same setting in Ho and Salimans' convention ε̃ = (1 + w′)ε_c − w′ε_∅?</p>",
    options: [
      ["w′ = 7.5", "That assumes the conventions agree; they are offset by one."],
      ["w′ = 6.5", "Correct: w = 1 + w′. Expand ε_∅ + 7.5(ε_c − ε_∅) = 7.5ε_c − 6.5ε_∅."],
      ["w′ = 8.5", "That adds one instead of subtracting it."],
      ["w′ = 1/7.5", "The conventions differ by a shift, not a reciprocal."]
    ], correct: [1],
    explain: "<p>In the first convention w = 1 is no guidance; in Ho and Salimans' w′ = 0 is. So w = 1 + w′, and their best ImageNet 64 FID at w′ = 0.1 is w = 1.1.</p>" },
  { id: "ld8q_order", type: "order", diff: 1,
    stem: "<p>Put the steps of generating one image with a guided latent diffusion model in order.</p>",
    items: [
      "Encode the prompt and the empty prompt with the text encoder",
      "Draw Gaussian noise of the latent's shape",
      "At each step, run the denoiser with and without the prompt and combine the predictions with w",
      "Undo the latent scaling and run the decoder once"
    ],
    start: [2, 3, 0, 1],
    explain: "<p>The text encoder runs once per prompt, the denoiser twice per step, the decoder once per image. On a phone the decoder is not negligible: SnapFusion measured SD 1.5's at 369 ms.</p>" },
  { id: "ld8q_xattn", type: "single", diff: 1,
    stem: "<p>In Stable Diffusion's cross-attention layers, where do the queries, keys and values come from?</p>",
    options: [
      ["Queries, keys and values all from the latent positions.", "That is self-attention; the text would not enter."],
      ["Queries from the latent positions; keys and values from the text tokens.", "Correct. Each position computes weights over the prompt's tokens and reads their values."],
      ["Queries from the text tokens; keys and values from the latent positions.", "That would update the text tokens from the image, not the image from the text."],
      ["Queries from the timestep embedding; keys and values from the pooled text embedding.", "The timestep enters through the residual blocks' embedding; cross-attention uses the token sequence, not a pooled vector."]
    ], correct: [1],
    explain: "<p>softmax(QKᵀ/√d)V with Q = W_Q φ(z_t), K = W_K τ(y), V = W_V τ(y). The per-word attention maps are what Prompt-to-Prompt manipulates.</p>" },
  { id: "ld8q_scale", type: "single", diff: 2,
    stem: "<p>A team swaps in a new autoencoder whose latents have standard deviation 5 and forgets to update the scaling factor (training uses the raw latents). What happens to the noise schedule?</p>",
    options: [
      ["Nothing: the network learns the scale.", "The network cannot change the forward process: its SNR is fixed by the data scale and ᾱ_t."],
      ["Every step has 25 times the intended SNR, so even the last step is not close to pure noise and sampling from N(0, I) starts out of distribution.", "Correct. SNR = s²ᾱ/(1 − ᾱ) with s = 5."],
      ["Every step has 5 times less SNR, so images are noisy.", "Larger data scale raises the SNR, and by the square of the scale."],
      ["Only the decoder's output brightness changes.", "The decoder would get latents of the wrong scale too, but the main damage is to the diffusion schedule."]
    ], correct: [1],
    explain: "<p>The schedule assumes unit-variance data. z ← z/σ̂ restores it; the factor travels with the checkpoint and is undone before decoding.</p>" },
  { id: "ld8q_cfgtrain", type: "multi", diff: 2,
    stem: "<p>Which statements about classifier-free guidance are true? Select all.</p>",
    options: [
      ["The same network is trained with the condition dropped some of the time, typically 10–20%.", "True: Ho and Salimans found 0.1 and 0.2 equally good."],
      ["Each guided sampling step needs two network evaluations.", "True: one with and one without the condition (usually batched)."],
      ["It needs a classifier trained on noisy images.", "False: that is classifier guidance (ADM). CFG's classifier is implicit."],
      ["In the convention ε_∅ + w(ε_c − ε_∅), w = 1 reproduces the plain conditional model.", "True: ε_∅ + (ε_c − ε_∅) = ε_c."],
      ["Dropping the condition 50% of the time gave the best results.", "False: 0.5 was consistently worse in their study."]
    ], correct: [0, 1, 3],
    explain: "<p>One network, two passes, an implicit classifier ∇log p(c | x_t) ≈ −(ε_c − ε_∅)/σ_t.</p>" },
  { id: "ld8q_exact", type: "single", diff: 2,
    stem: "<p>In the guidance widget with the <i>exact</i> model, the TV distance to the class-A target is 0.024 at w = 1 and 0.356 at w = 3, with modes 2 and 3 holding 83.2% of the samples. Why does guidance make an exact model worse?</p>",
    options: [
      ["The DDIM sampler is unstable for w > 1.", "The sampler is the same at every w; at w = 1 it reproduces the target closely."],
      ["Guided sampling targets roughly p(x | c)·p(c | x)^(w−1), which up-weights the modes the implicit classifier is surest about: those farthest from class B.", "Correct. For an exact model w = 1 is already the target; any tilt moves away from it."],
      ["The exact model leaks mass to class B, which guidance removes.", "The exact conditional model has no leak (0.0% on class B at w = 1)."],
      ["The histogram measure is biased toward the middle modes.", "The measure treats all modes the same; the samples really concentrate."]
    ], correct: [1],
    explain: "<p>Modes 1 and 4 border class B, so p(A | x_t) is less certain there at high noise; guidance shifts mass to modes 2 and 3. Guidance helps only when the model is imperfect (imperfect model: TV 0.306 at w = 1, 0.171 at w = 2).</p>" },
  { id: "ld8q_attn", type: "numeric", diff: 2,
    stem: "<p>A transformer denoiser works on an f = 8 latent with 2 × 2 patches. By what factor is the N² term of one self-attention layer smaller than the same layer would be with one token per pixel?</p>",
    answer: 65536, tol: 0.5, unit: "×",
    mistakes: { "256": "That is (fp)², the ratio of token counts. The N² term grows with the square of that: (fp)⁴.", "4096": "That is f⁴ with p = 1; the 2 × 2 patches add another factor 2⁴ = 16.", "16": "That is p⁴ alone." },
    explain: "<p>N_pix = (fp)²·N = 256N, so N²_pix/N² = 256² = 65,536. The projections shrink only by (fp)² = 256.</p>" },
  { id: "ld8q_code", type: "code", diff: 2,
    stem: "<p>This guided DDIM step works at w = 1 but, for any w &gt; 1, sends the samples far off the data. Which line is wrong?</p><pre><code>e_u, e_c = net(cat([z, z]), t, cat([emb_empty, emb_prompt])).chunk(2)  # line 1\neps = e_u + w * (e_c - e_u)                         # line 2\nx0 = (z - sqrt(1 - abar[t]) * eps) / sqrt(abar[t])  # line 3\nz = sqrt(abar[s]) * x0 + sqrt(1 - abar[s]) * e_c   # line 4  (s: the next, smaller step)</code></pre>",
    options: [
      ["Line 1: the two conditions must be run in separate network calls.", "Batching them is the standard implementation and gives identical results."],
      ["Line 2: it should be e_c + w * (e_c - e_u).", "That is Ho and Salimans' convention with w′ = w; line 2 is the other, valid convention."],
      ["Line 3: x̂₀ must be computed from e_c, not from the guided eps.", "The guided prediction should be used consistently in both places."],
      ["Line 4: the DDIM update must re-noise with the guided eps, not e_c.", "Correct. Mixing the guided x̂₀ with the unguided noise direction breaks the update; DDIM uses the same ε̃ in both terms."]
    ], correct: [3],
    explain: "<p>DDIM: z_s = √ᾱ_s·x̂₀(ε̃) + √(1 − ᾱ_s)·ε̃, the same ε̃ in both terms. At w = 1, ε̃ = e_c and the bug is invisible; for w &gt; 1 the clean estimate and the re-noising direction disagree and the error compounds. With the toy's exact scores at w = 3, the correct step keeps 97.6% of samples in the modes and the buggy one 0.0%.</p>" },
  { id: "ld8q_interval", type: "single", diff: 3,
    stem: "<p>Kynkäänniemi et al. (2024) apply classifier-free guidance only in a middle interval of noise levels. What is their reasoning?</p>",
    options: [
      ["Guidance is numerically unstable at low noise, so it must be turned off there.", "At low noise guidance is largely unnecessary, not unstable: disabling it changes little and saves the extra pass."],
      ["At high noise guidance sharply reduces variation, pushing samples toward a few template layouts; at low noise it is largely unnecessary; in the middle it helps.", "Correct. On ImageNet-512 EDM2-XXL's FID improved from 1.81 to 1.40 (interval (0.19, 1.61], w = 2.0)."],
      ["The unconditional model is untrained at middle noise levels.", "Both predictions come from one network trained at every noise level."],
      ["It is equivalent to lowering w everywhere.", "No: lowering w everywhere still guides the high-noise steps that decide layout; the interval removes guidance there entirely."]
    ], correct: [1],
    explain: "<p>On the toy, the interval (0.3, 3] at w = 3 gives the middle modes 70.8% instead of 83.2%, with 120 network passes instead of 200.</p>" },
  { id: "ld8q_auto", type: "multi", diff: 3,
    stem: "<p>Which statements about autoguidance (Karras et al., 2024) are true? Select all.</p>",
    options: [
      ["The guiding model is a smaller or less-trained version of the main model with the same conditioning.", "True: D₀ + w(D₁ − D₀) with D₀ the weak copy."],
      ["It also improves unconditional models.", "True: unconditional EDM2-S on ImageNet-512 went from FID 11.67 to 3.86."],
      ["On the toy it removed the imperfect model's class-B leak better than CFG at w = 3.", "False: 6.1% stayed on class B against 1.0% with CFG. Its direction has no class-separation term; it removed the outside samples best (0.6% left)."],
      ["On the toy, the spread inside modes fell below the target's 0.097 as w grew.", "True: 0.082 at w = 3 and 0.046 at w = 5: over-sharpening."],
      ["It needs a classifier trained on noisy data.", "False: no classifier is involved."]
    ], correct: [0, 1, 3],
    explain: "<p>Autoguidance targets the model's own errors rather than the difference between conditions, which is why it keeps class variety better than CFG but can over-sharpen when the weak model's errors are not proportional to the main model's.</p>" },
  { id: "ld8q_sdedit", type: "numeric", diff: 3,
    stem: "<p>SDEdit starts at t₀ = 0.3 on DDPM's linear schedule, where ᾱ = 0.3964. What is the equivalent variance-exploding noise level σ = √((1 − ᾱ)/ᾱ)? Two decimals.</p>",
    answer: 1.23, tol: 0.01, unit: "",
    mistakes: { "0.78": "That is √(1 − ᾱ), the noise coefficient of the VP form; the VE form divides by √ᾱ as well.", "0.63": "That is √ᾱ, the signal coefficient.", "1.52": "That is the variance ratio (1 − ᾱ)/ᾱ without the square root." },
    explain: "<p>σ = √(0.6036/0.3964) = √1.523 = 1.234: noise about as large as the gap between the widget's stroke and the ring, which is why about a third of the stroke's points keep their nearest mode there.</p>" },
  { id: "ld8q_null", type: "single", diff: 3,
    stem: "<p>Null-text inversion edits a real photo with Prompt-to-Prompt. Why does it optimize the null-text embedding, and not the model or the prompt embedding?</p>",
    options: [
      ["Because the null embedding has the most parameters.", "It is one text embedding per step; the choice is about what it leaves intact."],
      ["Because CFG amplifies DDIM inversion's errors, and the null embedding enters only through CFG's extrapolation, so tuning it per step fixes the reconstruction while the model and prompt stay untouched for editing.", "Correct. Prompt-to-Prompt needs the prompt's tokens and their attention maps unchanged."],
      ["Because the null embedding controls the decoder.", "The decoder is not conditioned on text."],
      ["Because optimizing the prompt embedding is impossible with frozen text encoders.", "It is possible (textual inversion does it); it would break the prompt-based editing."]
    ], correct: [1],
    explain: "<p>Pivot: invert with w = 1; then, at each of 50 steps, optimize ∅'s embedding (10 iterations, early stopping) so guided sampling at w = 7.5 follows the pivot. About a minute per image on an A100.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "ld8oe_cfg", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive classifier-free guidance from Bayes' rule. Show where the implicit classifier comes from, write the guided prediction in both common conventions for the weight, and say what distribution guided sampling targets.",
    model: "<p><b>Classifier guidance first.</b> p_t(x | c) = p_t(x)p_t(c | x)/p(c), so ∇log p_t(x | c) = ∇log p_t(x) + ∇log p_t(c | x). With ε = −σ_t·score (σ_t = √(1 − ᾱ_t)), a noisy classifier gives ε̂ = ε(x_t) − σ_t∇log p_φ(c | x_t); scaling the classifier term by s targets p_t(x)p_t(c | x)^s.</p><p><b>Implicit classifier.</b> Solve Bayes for the posterior: ∇log p_t(c | x) = ∇log p_t(x | c) − ∇log p_t(x) = −(ε_c − ε_∅)/σ_t, where one network trained with the condition dropped 10–20% of the time gives both ε_c and ε_∅.</p><p><b>Guided prediction.</b> Put the implicit classifier into the conditional score with extra weight γ: ε̂ = ε_c − σ_tγ∇log p(c | x_t) = ε_c + γ(ε_c − ε_∅) = (1 + γ)ε_c − γε_∅. That is Ho and Salimans' eq. 6 with w′ = γ, where w′ = 0 means no guidance. Regrouped, ε̂ = ε_∅ + w(ε_c − ε_∅) with w = 1 + w′: GLIDE's s, Diffusers' guidance_scale, and the 2024 papers' w, where w = 1 means no guidance and w = 0 is unconditional. Stable Diffusion's 7.5 is w′ = 6.5.</p><p><b>Target.</b> In score terms ∇log p_t(x | c) + (w − 1)∇log p_t(c | x), i.e. p_t(x | c)p_t(c | x)^(w−1): a tilt toward inputs the implicit classifier is sure about. Because the tilt is applied per noise level, the sampler does not exactly sample the tilted clean distribution. With an exact model w = 1 is optimal; w &gt; 1 trades diversity for fidelity and helps because real models are imperfect.</p>",
    must: ["Bayes' rule to a sum of scores", "Implicit classifier = difference of conditional and unconditional predictions over −σ", "Both conventions with w = 1 + w′", "Target p(x | c)p(c | x)^(w−1)"],
    nice: ["Condition dropout rate and its effect", "Two passes per step"],
    senior: ["Notes the tilted target is not exactly sampled (noised tilt ≠ tilt of noised), and that with an exact model guidance only hurts"],
    flags: ["Says CFG needs a trained classifier", "Mixes the two conventions when quoting numbers"],
    follow: ["What does w = 0.5 give in the first convention?", "Why does guidance cost two passes, and how is that removed?", "What changes with a negative prompt?"] },
  { id: "ld8oe_casc", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare pixel-space cascades (Imagen, DALL·E 2) with latent diffusion (Stable Diffusion, SDXL) for high-resolution text-to-image generation: cost, quality limits, failure modes and engineering effort.",
    model: "<p><b>Cascade.</b> A base diffusion model at 64 × 64 (Imagen: 2B parameters with a frozen 4.6B T5-XXL) followed by super-resolution diffusion models to 256 and 1024 (600M and 400M). The many-step semantic work happens on 12,288 values; each upsampler is conditioned on the previous output. No autoencoder ceiling: the final model writes pixels. Costs: three models to train, tune and serve, each with its own steps and guidance; errors made at 64 × 64 propagate; the upsamplers must be trained to tolerate the base model's imperfect outputs (augmenting their low-resolution input with noise).</p><p><b>Latent diffusion.</b> One autoencoder trained once (f = 8, 4 or 16 channels) and one diffusion model on its latent: a 1024² image is 128 × 128 × 4 = 65,536 values, 48 times fewer than pixels; attention sees thousands of tokens. One model to fine-tune, inpaint, control and distil (13.7, 13.10), which is why the open ecosystem formed around it. Limits: the decoder's reconstruction error is a floor (M1), visible in small text and faces with 4 channels; fixed by 16-channel latents (SD3, FLUX.1: reconstruction FID 2.41 → 1.06) and larger denoisers.</p><p><b>Judgment.</b> Cascades trade engineering effort for no reconstruction ceiling; latents trade a ceiling you can measure for a single cheap model. Since 2024 most open models are latent, with transformers and flow matching (13.9) on top.</p>",
    must: ["Where the many-step work happens in each", "The autoencoder's ceiling vs cascade error propagation", "Number of models to train and serve"],
    nice: ["Concrete sizes and value counts", "16-channel latents as the fix"],
    senior: ["Connects the choice to fine-tuning, control and distillation ecosystems and to measuring the reconstruction ceiling first"],
    flags: ["Claims latent diffusion has no quality cost", "Says cascades are cheaper per image without counting the stages"],
    follow: ["How would you check whether bad text rendering is the autoencoder's fault?", "Why do upsamplers need noise augmentation on their inputs?", "Where does 13.9's transformer change this comparison?"] },
  { id: "ld8oe_debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your fine-tuned latent diffusion model makes oversaturated, high-contrast images at guidance 9, and all samples for a prompt look nearly the same. At guidance 3 the images are varied but often ignore parts of the prompt. Diagnose and propose fixes, with how you would measure each.",
    model: "<p><b>Diagnosis.</b> Large w extrapolates ε̃ far beyond both predictions: x̂₀ leaves the data's range, and the sampler then feeds the model out-of-range inputs (Imagen's train–test mismatch), giving saturation. Diversity collapses because guidance targets p(x | c)p(c | x)^(w−1) and acts hardest at high noise, where it fixes the layout to a few templates. That the model needs a large w to follow the prompt suggests weak conditioning (undertrained after fine-tuning, a weak text encoder, too little condition dropout or a mismatched null embedding).</p><p><b>Fixes.</b> (1) Limit guidance to a middle interval of noise levels (Kynkäänniemi et al.): variety returns, saturation drops, fewer passes. (2) Rescale or threshold the guided prediction (dynamic thresholding in pixel space; rescaled guidance for latents). (3) Autoguidance with a less-trained checkpoint of the same model in place of the unconditional one. (4) Fix the cause: check condition dropout in fine-tuning (10–20%), the null embedding used at inference, and the text encoder's coverage (T5 for long or text-heavy prompts).</p><p><b>Measurement.</b> Sweep w for each variant and plot prompt alignment (CLIP score or a VQA-based check) against diversity (pairwise LPIPS or DINO distance among samples per prompt, or a per-attribute histogram like the toy's) and a saturation statistic (share of pixels at the range limits); confirm with a small human rating. Report the convention for w.</p>",
    must: ["Extrapolation pushes x̂₀ out of range → saturation", "Guidance at high noise collapses layouts", "Large w needed signals weak conditioning", "A measurement plan with alignment and diversity"],
    nice: ["Interval guidance, thresholding, autoguidance named with their effects"],
    senior: ["Separates symptom (w) from cause (fine-tune conditioning) and checks the null embedding and dropout"],
    flags: ["Just lowers w without measuring", "Blames the decoder for saturation without checking x̂₀ ranges"],
    follow: ["How would you pick the interval?", "What would you expect autoguidance to do to within-mode variety?", "How do you detect that the null embedding at inference differs from training?"] },
  { id: "ld8oe_sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a background-replacement feature for a marketplace: sellers upload a product photo and get four studio-style variants in under 5 seconds. Cover the model pipeline, guidance and sampling budget, what must stay exact, and how you evaluate before launch.",
    model: "<p><b>Pipeline.</b> Segment the product (7.7), build a mask of the background, and inpaint it with a latent diffusion inpainting model (extra mask and masked-latent input channels) conditioned on a prompt template per category. Decode, then paste the original product pixels back so labels and logos are exact (the decoder ceiling, M1), and harmonize the edge and add a shadow (16.7).</p><p><b>Budget.</b> Four variants as one batch. Per image: one text encoding (cacheable per template), steps × 2 passes with CFG, one decode. 25 steps with CFG is 50 passes; with guidance only in a middle interval maybe 30–35; a distilled 4-step model (13.7) is 4 passes with guidance baked in. Measure on the target GPU; decoding at 1024² is not free. Pick the cheapest setting that meets the quality bar.</p><p><b>Guidance.</b> Sweep w: too low and backgrounds ignore the template; too high and the four variants look alike and saturate. Use a negative prompt for frequent failures (text, extra objects). Variety across the four variants is a requirement, so measure it.</p><p><b>Evaluation.</b> Product pixels bit-exact outside a thin border; seam and lighting quality by human ratings on a stratified sample (categories, reflective and transparent products); acceptance rate, which sets cost per accepted image (16.7); safety filters and provenance marking. Automatic screens (FID on backgrounds, CLIP score to the template) only to catch regressions (13.11).</p>",
    must: ["Inpainting model with mask channels, product pixels pasted back", "Step and pass budget with CFG counted", "Guidance weight as a variety-vs-fidelity choice", "Human evaluation and acceptance rate"],
    nice: ["Interval guidance or distillation for latency", "Negative prompts for known failures"],
    senior: ["Treats exactness of the product as a hard constraint enforced outside the generator and ties cost to accepted images"],
    flags: ["Lets the generator redraw the product", "Ignores the second pass of CFG in the latency budget"],
    follow: ["How would you handle glass and reflective products?", "What do you do if sellers report changed logos?", "How would you A/B test the feature?"] },
  { id: "ld8oe_auto", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss Karras et al.'s autoguidance paper (\"Guiding a diffusion model with a bad version of itself\", 2024): its claim about why CFG works, the method, the evidence, and the limitations you would probe.",
    model: "<p><b>Claim.</b> CFG mixes two effects: pushing toward the class (the implicit classifier) and correcting the model's errors, because the unconditional model fits the data worse than the conditional one and extrapolating away from it moves away from shared errors. The class term is what reduces diversity.</p><p><b>Method.</b> Replace the unconditional model by a weaker version of the same conditional model (smaller, less trained): D₀ + w(D₁ − D₀) with the same conditioning in both. If the weak model's errors point the same way as the main model's but larger, the difference cancels them.</p><p><b>Evidence.</b> A 2D toy where CFG pulls samples into the class core and autoguidance does not; ImageNet-512 FID 1.25 with EDM2-XXL (from 1.91) and 1.34 with EDM2-S (from 2.56), ImageNet-64 1.01; unconditional EDM2-S from 11.67 to 3.86 (table 1).</p><p><b>Limits to probe.</b> The cancellation assumes proportional errors; the diversity claim rests on a toy and image grids rather than a diversity metric. On this lesson's toy, autoguidance gave the best TV and outside share but over-sharpened modes (spread 0.123 → 0.046 at w = 5, target 0.097) and left more class leakage than CFG (6.1% vs 1.0% at w = 3), as expected without a class term. In practice you need a suitable weak model (training cost, matching architecture), and for text-to-image the prompt-alignment benefit of CFG's class term may be wanted. I would measure recall or within-class variety beside FID, and try combining it with interval guidance.</p>",
    must: ["Error-correction reading of CFG", "Weak copy with the same conditioning", "Reported FIDs with settings", "At least one limitation tested or testable"],
    nice: ["Toy results: over-sharpening and leakage"],
    senior: ["Proposes measurements beyond FID (recall, per-class histograms, within-mode spread) and discusses when CFG's class term is desired"],
    flags: ["Says autoguidance needs no extra model", "Quotes FIDs without the model and resolution"],
    follow: ["How would you choose the weak model?", "Can autoguidance and interval guidance be combined?", "What would you expect for text-to-image prompt alignment?"] }
];

Course.lesson({
  id: "m13-l08",
  setup() {
    Budget.init(); XAttn.init(); Guide.init(); Edit.init();
    Course.onTheme(() => { Budget.render(); XAttn.render(); Guide.render(); Edit.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
