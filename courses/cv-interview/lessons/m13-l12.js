/* Lesson 13.12 · Video generation and world models */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const f3 = (v) => isFinite(v) ? v.toFixed(3) : "–";
const grp = (v) => Math.round(v).toLocaleString("en-US");
const sup = (s) => String(s).replace(/-/g, "⁻").replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]);
const sci = (v) => { if (!isFinite(v)) return "–"; if (v === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(v))); if (e >= -2 && e < 6) return v >= 100 ? grp(v) : v.toFixed(3); return (v / Math.pow(10, e)).toFixed(2) + " × 10" + sup(e); };

/* ================= Exact toys of this lesson ================= */
/* The block between VG12CORE-BEGIN and VG12CORE-END is the exact code that produced the lesson's measured numbers in Node. */
/* VG12CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7, 13.3, 13.6 and 13.8) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* symmetric eigendecomposition by cyclic Jacobi rotations; vec[i * n + k] is component i of eigenvector k */
function vg12Eig(A, n) {
  const a = Float64Array.from(A), v = new Float64Array(n * n); for (let i = 0; i < n; i++) v[i * n + i] = 1;
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i * n + j] * a[i * n + j];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const apq = a[p * n + q]; if (Math.abs(apq) < 1e-300) continue;
      const th = (a[q * n + q] - a[p * n + p]) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = a[k * n + p], akq = a[k * n + q]; a[k * n + p] = c * akp - s * akq; a[k * n + q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = a[p * n + k], aqk = a[q * n + k]; a[p * n + k] = c * apk - s * aqk; a[q * n + k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = v[k * n + p], vkq = v[k * n + q]; v[k * n + p] = c * vkp - s * vkq; v[k * n + q] = s * vkp + c * vkq; }
    }
  }
  const val = new Float64Array(n); for (let i = 0; i < n; i++) val[i] = a[i * n + i];
  return { val, vec: v };
}

/* ---- The clip toy (widget "frame by frame against joint sampling") ----
   A clip has F = 16 frames; each frame is one number, the height of an object. The object sits in one of two modes
   (height -1 or +1, equal weights) for the whole clip and wobbles smoothly inside it: x = m·1 + w, w ~ N(0, K),
   K_ij = s² exp(-(i - j)² / (2 ℓ²)) + nug² δ_ij with s = 0.25, ℓ = 3 frames, nug = 0.02.
   The clip distribution is a two-component Gaussian mixture in R^16 with one shared covariance K, so its noised
   version has a closed-form score (each component's covariance becomes ab·K + (1 - ab)·I, means scaled by √ab).
   The per-frame marginal is a 1D two-mode mixture with variance s² + nug²: an "image model" of single frames. */
const VG12_FT = { F: 16, mu: [-1, 1], s: 0.25, ell: 3, nug: 0.02 };
const VG12_FT_EIG = (function () {
  const o = VG12_FT, n = o.F, K = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) K[i * n + j] = o.s * o.s * Math.exp(-((i - j) ** 2) / (2 * o.ell * o.ell)) + (i === j ? o.nug * o.nug : 0);
  return vg12Eig(K, n);
})();
const VG12_V1 = VG12_FT.s * VG12_FT.s + VG12_FT.nug * VG12_FT.nug;
/* noise levels spaced as in EDM (rho = 7) from sigma_max to sigma_min, then 0; variance preserving: abar = 1/(1 + sigma²) (as 13.8) */
function vg12Levels(nS, smax, smin) {
  const rho = 7, a = Math.pow(smax, 1 / rho), b = Math.pow(smin, 1 / rho), L = [];
  for (let i = 0; i < nS; i++) { const s = Math.pow(a + (nS > 1 ? i / (nS - 1) : 0) * (b - a), rho); L.push({ s, ab: 1 / (1 + s * s) }); }
  L.push({ s: 0, ab: 1 });
  return L;
}
/* exact E[x0 | xt] of the joint clip mixture, computed in the shared eigenbasis of K */
function vg12X0Joint(x, ab, out, buf) {
  const n = VG12_FT.F, U = VG12_FT_EIG.vec, lam = VG12_FT_EIG.val, sa = Math.sqrt(ab), lw = [0, 0];
  for (let k = 0; k < 2; k++) {
    let q = 0; const pr = buf[k];
    for (let j = 0; j < n; j++) { let c = 0; for (let i = 0; i < n; i++) c += U[i * n + j] * (x[i] - sa * VG12_FT.mu[k]); pr[j] = c; q += c * c / (ab * lam[j] + 1 - ab); }
    lw[k] = -0.5 * q;
  }
  const m = Math.max(lw[0], lw[1]), w0 = Math.exp(lw[0] - m), w1 = Math.exp(lw[1] - m), r = [w0 / (w0 + w1), w1 / (w0 + w1)];
  for (let i = 0; i < n; i++) out[i] = 0;
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
    let c = VG12_FT.mu[k]; for (let j = 0; j < n; j++) c += U[i * n + j] * buf[k][j] * sa * lam[j] / (ab * lam[j] + 1 - ab);
    out[i] += r[k] * c;
  }
}
/* exact E[x0 | xt] for one frame under the per-frame marginal (what an image model of single frames knows) */
function vg12X0Frame(x, ab) {
  const sa = Math.sqrt(ab), v = ab * VG12_V1 + 1 - ab, mu = VG12_FT.mu;
  const l0 = -((x - sa * mu[0]) ** 2) / (2 * v), l1 = -((x - sa * mu[1]) ** 2) / (2 * v), m = Math.max(l0, l1), w0 = Math.exp(l0 - m), w1 = Math.exp(l1 - m), g = sa * VG12_V1 / v;
  return (w0 * (mu[0] + g * (x - sa * mu[0])) + w1 * (mu[1] + g * (x - sa * mu[1]))) / (w0 + w1);
}
/* n clips by deterministic DDIM (13.7) on nS = 50 levels, sigma 80 → 0.002.
   mode "joint": the video model (exact joint score); "frame": the image model, each frame its own starting noise;
   "shared": the image model, one starting noise for all frames of a clip. */
function vg12FtSample(mode, n, seed, nS) {
  nS = nS || 50;
  const F = VG12_FT.F, L = vg12Levels(nS, 80, 0.002), g = gauss(rngU(seed * 7919 + 13)), X = new Float64Array(n * F);
  const x = new Float64Array(F), x0 = new Float64Array(F), buf = [new Float64Array(F), new Float64Array(F)];
  for (let c = 0; c < n; c++) {
    if (mode === "shared") { const z = g(); for (let f = 0; f < F; f++) x[f] = z; } else for (let f = 0; f < F; f++) x[f] = g();
    const r0 = Math.sqrt(1 - L[0].ab); for (let f = 0; f < F; f++) x[f] *= r0;
    for (let j = 0; j < nS; j++) {
      const ab = L[j].ab, abp = L[j + 1].ab, sa = Math.sqrt(ab), sb = Math.sqrt(1 - ab);
      if (mode === "joint") vg12X0Joint(x, ab, x0, buf); else for (let f = 0; f < F; f++) x0[f] = vg12X0Frame(x[f], ab);
      for (let f = 0; f < F; f++) { const e = (x[f] - sa * x0[f]) / sb; x[f] = Math.sqrt(abp) * x0[f] + Math.sqrt(1 - abp) * e; }
    }
    for (let f = 0; f < F; f++) X[c * F + f] = x[f];
  }
  return X;
}
/* real clips: exact draws from the clip distribution */
function vg12FtData(n, seed) {
  const F = VG12_FT.F, U = VG12_FT_EIG.vec, lam = VG12_FT_EIG.val, u = rngU(seed * 3571 + 5), g = gauss(rngU(seed * 104729 + 3)), X = new Float64Array(n * F), z = new Float64Array(F);
  for (let c = 0; c < n; c++) {
    const m = VG12_FT.mu[u() < 0.5 ? 0 : 1]; for (let j = 0; j < F; j++) z[j] = g() * Math.sqrt(Math.max(lam[j], 0));
    for (let i = 0; i < F; i++) { let v = m; for (let j = 0; j < F; j++) v += U[i * F + j] * z[j]; X[c * F + i] = v; }
  }
  return X;
}
/* measures. Per-frame histogram: the module's mode histogram applied to each frame (a value goes to the nearer mode if
   within 3 sd of it, 3·√(s² + nug²) = 0.75, otherwise "outside"), TV distance to 50/50 with outside target 0, averaged
   over the 16 frames. switches: adjacent frames on opposite sides of 0, per clip. step: mean |x_{f+1} - x_f|.
   wobble: mean within-clip standard deviation. */
function vg12FtStats(X) {
  const F = VG12_FT.F, n = X.length / F, R = 3 * Math.sqrt(VG12_V1); let sw = 0, step = 0, tv = 0, wob = 0;
  for (let f = 0; f < F; f++) { let a = 0, b = 0, o = 0; for (let c = 0; c < n; c++) { const v = X[c * F + f]; if (Math.abs(v + 1) <= R) a++; else if (Math.abs(v - 1) <= R) b++; else o++; } tv += 0.5 * (Math.abs(a / n - 0.5) + Math.abs(b / n - 0.5) + o / n); }
  for (let c = 0; c < n; c++) {
    let mean = 0; for (let f = 0; f < F; f++) mean += X[c * F + f]; mean /= F; let ss = 0;
    for (let f = 0; f < F; f++) { const v = X[c * F + f]; ss += (v - mean) ** 2; if (f) { step += Math.abs(v - X[c * F + f - 1]); if (Math.sign(v) !== Math.sign(X[c * F + f - 1])) sw++; } }
    wob += Math.sqrt(ss / F);
  }
  return { tv: tv / F, switches: sw / n, step: step / (n * (F - 1)), wobble: wob / n };
}
/* Fréchet distance between Gaussians fitted to two sample sets of dimension d (13.11's M1):
   |mu1 - mu2|² + tr(S1 + S2 - 2 (S1^½ S2 S1^½)^½). d = 1 on pooled frame values is an "FID" of frames;
   d = 16 on whole clips is an "FVD" with raw values as features. */
function vg12MeanCov(X, d) {
  const n = X.length / d, mu = new Float64Array(d), S = new Float64Array(d * d);
  for (let i = 0; i < n; i++) for (let a = 0; a < d; a++) mu[a] += X[i * d + a] / n;
  for (let i = 0; i < n; i++) for (let a = 0; a < d; a++) { const xa = X[i * d + a] - mu[a]; for (let b = a; b < d; b++) S[a * d + b] += xa * (X[i * d + b] - mu[b]) / (n - 1); }
  for (let a = 0; a < d; a++) for (let b = 0; b < a; b++) S[a * d + b] = S[b * d + a];
  return { mu, S };
}
function vg12Frechet(A, B, d) {
  const E = vg12Eig(A.S, d), s1 = new Float64Array(d * d);
  for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) { let s = 0; for (let k = 0; k < d; k++) s += E.vec[i * d + k] * Math.sqrt(Math.max(E.val[k], 0)) * E.vec[j * d + k]; s1[i * d + j] = s; }
  const T = new Float64Array(d * d), M = new Float64Array(d * d);
  for (let i = 0; i < d; i++) for (let k = 0; k < d; k++) { const a = s1[i * d + k]; for (let j = 0; j < d; j++) T[i * d + j] += a * B.S[k * d + j]; }
  for (let i = 0; i < d; i++) for (let k = 0; k < d; k++) { const a = T[i * d + k]; for (let j = 0; j < d; j++) M[i * d + j] += a * s1[k * d + j]; }
  for (let i = 0; i < d; i++) for (let j = 0; j < i; j++) { const m = 0.5 * (M[i * d + j] + M[j * d + i]); M[i * d + j] = m; M[j * d + i] = m; }
  const E2 = vg12Eig(M, d); let tr = 0, m2 = 0, t1 = 0;
  for (let k = 0; k < d; k++) tr += Math.sqrt(Math.max(E2.val[k], 0));
  for (let a = 0; a < d; a++) { m2 += (A.mu[a] - B.mu[a]) ** 2; t1 += A.S[a * d + a] + B.S[a * d + a]; }
  return Math.max(0, m2 + t1 - 2 * tr);
}
/* one row of the widget: 600 clips of a sampler, measured against 600 real clips of the same seed */
function vg12FtRow(mode, seed, n) {
  n = n || 600;
  const R = vg12FtData(n, seed), X = mode === "data" ? vg12FtData(n, seed + 100) : vg12FtSample(mode, n, seed);
  const st = vg12FtStats(X);
  st.fdFrame = vg12Frechet(vg12MeanCov(R, 1), vg12MeanCov(X, 1), 1);
  st.fdClip = vg12Frechet(vg12MeanCov(R, VG12_FT.F), vg12MeanCov(X, VG12_FT.F), VG12_FT.F);
  st.X = X;
  return st;
}

/* ---- Rollout drift (a seeded simulation, labelled as such in the lesson) ----
   Each frame has two parts. Content u: an AR(2) process x_t = a1 x_{t-1} + a2 x_{t-2} + e with r = 0.96 and a period of
   16 frames, scaled to variance 1 (the slow, large-scale part of a scene). Detail v: white noise with sd 0.02 in real
   clips (fine texture). A chunk model makes the next m = 4 frames from the last c = 4 frames, which it sees with
   Gaussian noise of sd sc (noise on the context; the same level in training and, if `inf`, at inference).
   Content: the exact conditional of the next 4 frames given the noisy context (mean W·context, covariance by Cholesky).
   Detail: the true weight is 0; a weight fitted by least squares has a standard error proportional to 1/sd(input), so
   the model keeps a leftover gain g = g0 · 0.02 / √(0.02² + sc²) on the newest context detail.
   Each generated frame also adds model error of sd eta = 0.01 to the detail. */
function vg12Ar2(r, period) {
  const th = 2 * Math.PI / period, a1 = 2 * r * Math.cos(th), a2 = -r * r, g = [1, a1 / (1 - a2)];
  for (let h = 2; h < 64; h++) g.push(a1 * g[h - 1] + a2 * g[h - 2]);
  return { a1, a2, g, se: Math.sqrt(1 - a1 * g[1] - a2 * g[2]) };
}
function vg12Solve(A, B, n, m) {
  const a = []; for (let i = 0; i < n; i++) { const row = []; for (let j = 0; j < n; j++) row.push(A[i * n + j]); for (let j = 0; j < m; j++) row.push(B[i * m + j]); a.push(row); }
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    const tmp = a[c]; a[c] = a[p]; a[p] = tmp; const d = a[c][c];
    for (let k = c; k < n + m; k++) a[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c]; if (f) for (let k = c; k < n + m; k++) a[r][k] -= f * a[c][k]; }
  }
  const X = new Float64Array(n * m); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) X[i * m + j] = a[i][n + j];
  return X;
}
function vg12CondModel(P, c, m, sc) {
  const g = P.g, Scc = new Float64Array(c * c), Scn = new Float64Array(c * m);
  for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) Scc[i * c + j] = g[Math.abs(i - j)] + (i === j ? sc * sc : 0);
  for (let i = 0; i < c; i++) for (let j = 0; j < m; j++) Scn[i * m + j] = g[(c - i) + j];
  const Z = vg12Solve(Scc, Scn, c, m), W = new Float64Array(m * c), Cv = new Float64Array(m * m), L = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let j = 0; j < c; j++) W[i * c + j] = Z[j * m + i];
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { let s = g[Math.abs(i - j)]; for (let k = 0; k < c; k++) s -= W[i * c + k] * Scn[k * m + j]; Cv[i * m + j] = s; }
  for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let s = Cv[i * m + j]; for (let k = 0; k < j; k++) s -= L[i * m + k] * L[j * m + k]; L[i * m + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * m + j]; }
  return { W, L };
}
const VG12_SDD = 0.02, VG12_ETA = 0.01;
function vg12Drift(o) {
  o = Object.assign({ sc: 0, g0: 1.25, inf: true, chunks: 24, n: 600, seed: 1, c: 4, m: 4 }, o);
  const P = vg12Ar2(0.96, 16), M = vg12CondModel(P, o.c, o.m, o.sc), g = gauss(rngU(o.seed * 7919 + 101));
  const gain = o.g0 * VG12_SDD / Math.sqrt(VG12_SDD * VG12_SDD + o.sc * o.sc), ns = o.inf ? o.sc : 0;
  const art = new Float64Array(o.chunks), cont = new Float64Array(o.chunks), jump = new Float64Array(o.chunks);
  const u = [], v = [], ctx = new Float64Array(o.c), z = new Float64Array(o.m);
  for (let s = 0; s < o.n; s++) {
    u.length = 0; v.length = 0;
    const x1 = g(); u.push(x1, P.g[1] * x1 + Math.sqrt(1 - P.g[1] * P.g[1]) * g());
    while (u.length < o.c) u.push(P.a1 * u[u.length - 1] + P.a2 * u[u.length - 2] + P.se * g());
    for (let i = 0; i < o.c; i++) v.push(VG12_SDD * g());
    for (let k = 0; k < o.chunks; k++) {
      for (let j = 0; j < o.c; j++) ctx[j] = u[u.length - o.c + j] + ns * g();
      const vc = v[v.length - 1] + ns * g(), last = u[u.length - 1];
      for (let i = 0; i < o.m; i++) z[i] = g();
      let su = 0, sv = 0;
      for (let i = 0; i < o.m; i++) {
        let x = 0; for (let j = 0; j < o.c; j++) x += M.W[i * o.c + j] * ctx[j]; for (let j = 0; j <= i; j++) x += M.L[i * o.m + j] * z[j];
        u.push(x); su += x * x;
        const y = gain * vc + VG12_SDD * g() + VG12_ETA * g(); v.push(y); sv += y * y;
      }
      art[k] += sv / o.m; cont[k] += su / o.m; jump[k] += Math.abs(u[u.length - o.m] - last);
    }
  }
  const mj = Array.from(jump, x => x / o.n);
  return { gain, art: Array.from(art, x => Math.sqrt(x / o.n)), cont: Array.from(cont, x => Math.sqrt(x / o.n)), jump: mj, jumpMean: mj.reduce((a, b) => a + b, 0) / o.chunks,
           steady: gain < 1 ? Math.sqrt((VG12_SDD * VG12_SDD + VG12_ETA * VG12_ETA + gain * gain * ns * ns) / (1 - gain * gain)) : Infinity };
}
/* mean |u_{t+1} - u_t| of real clips: √(2(1 - ρ1)) · √(2/π), ρ1 the lag-1 correlation of the AR(2) */
const VG12_DATA_JUMP = (function () { const P = vg12Ar2(0.96, 16); return Math.sqrt(2 * (1 - P.g[1])) * Math.sqrt(2 / Math.PI); })();

/* ---- Clip token budget (formulas only) ----
   latent frames T' = 1 + ⌈(T - 1)/ct⌉ for a causal VAE that keeps the first frame alone, ⌈T/ct⌉ otherwise;
   latent grid h × w = ⌈H/cs⌉ × ⌈W/cs⌉; tokens per latent frame S = ⌈h/p⌉⌈w/p⌉; time positions F = ⌈T'/pt⌉; N = F·S.
   One self-attention layer of width d over N tokens: projections 8 N d² FLOPs, scores and weighted sum 4 N² d.
   Factorized: a spatial layer (F groups of S tokens) and a temporal layer (S groups of F tokens): 4 N d (S + F) for the
   two attention products together, and two sets of projections, 16 N d². Text tokens are not counted. */
function vg12Budget(o) {
  const Tl = o.causal ? 1 + Math.ceil((o.T - 1) / o.ct) : Math.ceil(o.T / o.ct);
  const h = Math.ceil(o.H / o.cs), w = Math.ceil(o.W / o.cs), F = Math.ceil(Tl / o.pt), S = Math.ceil(h / o.p) * Math.ceil(w / o.p), N = F * S;
  const pix = 3 * o.H * o.W * o.T, lat = o.C * Tl * h * w;
  const full = 4 * N * N * o.d, fact = 4 * N * o.d * (S + F), proj = 8 * N * o.d * o.d;
  const exact = o.causal ? (o.T - 1) % o.ct === 0 : o.T % o.ct === 0;
  return { Tl, h, w, F, S, N, pix, lat, comp: pix / lat, full, fact, ratio: full / fact, proj, projF: 2 * proj, mem: 2 * N * N, exact,
           perPassFull: o.L ? o.L * (full + proj) : NaN, perPassFact: o.L ? o.L * (fact + 2 * proj) : NaN };
}
/* VG12CORE-END */

/* ================= Widget 1: frame by frame against joint sampling ================= */
const FT_LABEL = { joint: "Video model (joint)", frame: "Image model, own noise per frame", shared: "Image model, one noise per clip", data: "Real clips" };
const FT_MODES = ["joint", "frame", "shared", "data"];
const Ft = (function () {
  let mode = 0, seed = 1; const cache = {};
  function row(m, s) { const k = m + "|" + s; if (!cache[k]) cache[k] = vg12FtRow(m, s); return cache[k]; }
  function draw(svg, X) {
    svg.innerHTML = "";
    const acc = css("--accent"), ink = css("--ink"), line = css("--line"), hot = css("--hot"), F = VG12_FT.F;
    const x0 = 40, x1 = 344, y0 = 22, y1 = 196, X_ = (f) => x0 + f / (F - 1) * (x1 - x0), Y_ = (v) => y1 - (Math.max(-2, Math.min(2, v)) + 2) / 4 * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "12 of the 600 clips: object height against frame");
    [-1, 1].forEach(m => { const b = 3 * Math.sqrt(VG12_V1); svgEl("rect", { x: x0, y: Y_(m + b), width: x1 - x0, height: Y_(m - b) - Y_(m + b), fill: acc, opacity: 0.08 }, svg); });
    [-2, -1, 0, 1, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y_(v), x2: x1, y2: Y_(v), stroke: line, "stroke-width": v === 0 ? 1 : 0.5, "stroke-dasharray": Math.abs(v) === 1 ? "3 2" : "" }, svg); txt(svg, { x: x0 - 5, y: Y_(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [1, 4, 8, 12, 16].forEach(f => txt(svg, { x: X_(f - 1), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(f)));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "frame (shaded: within 3 sd of a mode)");
    for (let c = 0; c < 12; c++) {
      let d = "", sw = 0;
      for (let f = 0; f < F; f++) { const v = X[c * F + f]; d += (f ? "L" : "M") + X_(f).toFixed(1) + " " + Y_(v).toFixed(1); if (f && Math.sign(v) !== Math.sign(X[c * F + f - 1])) sw++; }
      svgEl("path", { d, fill: "none", stroke: sw ? hot : (X[c * F] > 0 ? acc : ink), "stroke-width": 1.4, opacity: 0.8 }, svg);
    }
  }
  function render() {
    const m = FT_MODES[mode], r = row(m, seed), ref = row("data", seed);
    draw($("#vg12FtSvg"), r.X);
    $("#vg12FtRes").innerHTML = resHTML([
      ["Per-frame histogram TV", f3(r.tv), "real clips " + f3(ref.tv) + " (sampling noise)"],
      ["Frame FD (an “FID”)", f3(r.fdFrame), "real clips " + f3(ref.fdFrame)],
      ["Clip FD (an “FVD”)", f3(r.fdClip), "real clips " + f3(ref.fdClip)],
      ["Mode switches per clip", r.switches.toFixed(2), "real clips " + ref.switches.toFixed(3)],
      ["Mean frame-to-frame step", f3(r.step), "real clips " + f3(ref.step)],
      ["Wobble inside a clip (sd)", f3(r.wobble), "real clips " + f3(ref.wobble)]
    ]);
    $("#vg12FtOut").textContent = FT_LABEL[m] + " · seed " + seed + " · 600 clips of 16 frames, 50 DDIM steps with the exact score (no training)";
  }
  return {
    init() {
      segInit("vg12FtMode", 0, (v) => { mode = v; render(); });
      segInit("vg12FtSeed", 1, (v) => { seed = v; render(); });
      render();
    },
    render, row
  };
})();

/* ================= Widget 2: clip token budget ================= */
const VG12_PRESETS = [
  { name: "CogVideoX-5B", W: 720, H: 480, T: 49, fps: 8, ct: 4, cs: 8, C: 16, causal: true, p: 2, pt: 1, d: 3072, L: 42,
    src: "Model card: 720 × 480, 6 s at 8 fps (49 frames); paper: 3D causal VAE 4 × 8 × 8, 16 channels; transformer config: patch 2, 42 layers; paper table 5: width 3072." },
  { name: "HunyuanVideo 720p", W: 1280, H: 720, T: 129, fps: 0, ct: 4, cs: 8, C: 16, causal: true, p: 2, pt: 1, d: 3072, L: 60,
    src: "Report: 720 × 1280 × 129 frames, causal 3D VAE 4 × 8 × 8 with 16 channels, 20 dual-stream + 40 single-stream blocks of width 3072; patch 1 × 2 × 2 from the Diffusers config. The frame rate is not given in what we read, so no duration." },
  { name: "Wan 2.1 14B 720p", W: 1280, H: 720, T: 81, fps: 16, ct: 4, cs: 8, C: 16, causal: true, p: 2, pt: 1, d: 5120, L: 40,
    src: "Report: Wan-VAE 4 × 8 × 8, 16 channels, first frame compressed only in space, patchify kernel (1, 2, 2), 81 frames at 1280 × 720, 16 fps clips; config: width 5120, 40 layers." },
  { name: "Movie Gen 768²", W: 768, H: 768, T: 256, fps: 16, ct: 8, cs: 8, C: 16, causal: false, p: 2, pt: 1, d: 6144, L: 48,
    src: "Report: 16 s at 16 fps (256 frames), TAE 8 × 8 × 8 with 16 channels, 2 × 2 patches, about 73K tokens at 768 px; 48 layers of width 6144." }
];
const Tok = (function () {
  let preset = 0;
  const ids = ["W", "H", "T", "fps", "ct", "cs", "C", "p", "pt", "d", "L"];
  function load(i) {
    const P = VG12_PRESETS[i];
    ids.forEach(k => { $("#vg12Tk" + k).value = P[k]; });
    $("#vg12TkCausal").checked = P.causal;
    $("#vg12TkSrc").textContent = P.src;
  }
  function read() {
    const o = {}; ids.forEach(k => { const v = Number($("#vg12Tk" + k).value); o[k] = isFinite(v) ? v : 0; });
    o.W = Math.max(16, o.W); o.H = Math.max(16, o.H); o.T = Math.max(1, Math.round(o.T)); o.ct = Math.max(1, o.ct); o.cs = Math.max(1, o.cs); o.C = Math.max(1, o.C); o.p = Math.max(1, o.p); o.pt = Math.max(1, o.pt); o.d = Math.max(1, o.d);
    o.causal = $("#vg12TkCausal").checked; return o;
  }
  function render() {
    const o = read(), b = vg12Budget(o);
    $("#vg12TkRes").innerHTML = resHTML([
      ["Clip", o.fps > 0 ? (o.T / o.fps).toFixed(2) + " s" : "–", o.W + " × " + o.H + " × " + o.T + " frames" + (o.fps > 0 ? " at " + o.fps + " fps" : "")],
      ["Latent", b.Tl + " × " + b.h + " × " + b.w + " × " + o.C, (o.causal ? "causal: 1 + ⌈(T − 1)/" + o.ct + "⌉" : "⌈T/" + o.ct + "⌉") + " latent frames" + (b.exact ? "" : " (T does not divide evenly)")],
      ["Compression", b.comp.toFixed(1) + "×", grp(b.pix) + " values → " + grp(b.lat)],
      ["Tokens N", grp(b.N), grp(b.F) + " time positions × " + grp(b.S) + " per latent frame"],
      ["Full attention, one layer", sci(b.full) + " FLOPs", "4N²d; score matrix " + (b.mem / 1e9).toFixed(1) + " GB per head in 16-bit if stored"],
      ["Factorized, one block", sci(b.fact) + " FLOPs", "4Nd(S + F): " + b.ratio.toFixed(1) + "× fewer than full"],
      ["Projections", sci(b.proj) + " FLOPs", "8Nd² per attention layer (factorized has two: " + sci(b.projF) + ")"],
      ["Attention per pass", o.L ? sci(b.perPassFull) : "–", o.L ? o.L + " layers × (4N²d + 8Nd²), full attention, MLPs and text not counted" : "set the layer count"]
    ]);
    $("#vg12TkOut").textContent = "Each token sees " + grp(b.N - 1) + " others in one full-attention layer, " + grp(b.S + b.F - 2) + " in one factorized block (spatial then temporal).";
  }
  return {
    init() {
      segInit("vg12TkPre", 0, (v) => { preset = v; load(v); render(); });
      ids.forEach(k => $("#vg12Tk" + k).addEventListener("input", () => { $("#vg12TkSrc").textContent = "Edited: " + VG12_PRESETS[preset].name + " with your changes."; render(); }));
      $("#vg12TkCausal").addEventListener("change", render);
      load(0); render();
    },
    render
  };
})();

/* ================= Widget 3: rollout drift ================= */
const DR_SC = [0, 0.01, 0.02, 0.05, 0.1, 0.3], DR_G = [1.1, 1.25, 1.5];
const Dr = (function () {
  let sci_ = 4, gi = 1, seed = 1, inf = true; const cache = {};
  function run(sc, g0, s, infer) { const k = [sc, g0, s, infer].join("|"); if (!cache[k]) cache[k] = vg12Drift({ sc, g0, seed: s, inf: infer }); return cache[k]; }
  function draw(svg, A, B) {
    svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line"), K = A.art.length;
    const x0 = 46, x1 = 344, y0 = 22, y1 = 196, lo = -2, hi = 1;
    const X_ = (k) => x0 + k / (K - 1) * (x1 - x0), Y_ = (v) => y1 - (Math.max(lo, Math.min(hi, Math.log10(v))) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "Detail RMS per chunk (log scale)");
    [0.01, 0.1, 1, 10].forEach(v => { svgEl("line", { x1: x0, y1: Y_(v), x2: x1, y2: Y_(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y_(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    svgEl("line", { x1: x0, y1: Y_(VG12_SDD), x2: x1, y2: Y_(VG12_SDD), stroke: ink, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: Y_(VG12_SDD) + 13, "text-anchor": "end", class: "rs-n" }, "real clips 0.02");
    [1, 6, 12, 18, 24].forEach(k => txt(svg, { x: X_(k - 1), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(k)));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "chunk (4 frames each)");
    const path = (arr, col, dash) => { let d = ""; arr.forEach((v, k) => { d += (k ? "L" : "M") + X_(k).toFixed(1) + " " + Y_(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash || "" }, svg); };
    path(B.art, hot, "5 3"); path(A.art, acc);
  }
  function render() {
    const sc = DR_SC[sci_], g0 = DR_G[gi], A = run(sc, g0, seed, inf), B = run(0, g0, seed, true);
    draw($("#vg12DrSvg"), A, B);
    $("#vg12DrRes").innerHTML = resHTML([
      ["Leftover gain g", A.gain.toFixed(3), "g₀ · 0.02/√(0.02² + σ_c²); drifts when g > 1"],
      ["Detail RMS, chunks 1 / 12 / 24", f3(A.art[0]) + " / " + f3(A.art[11]) + " / " + sci(A.art[23]), A.gain < 1 ? "steady state predicted " + f3(A.steady) : "grows about g× per chunk"],
      ["Without context noise", f3(B.art[0]) + " / " + f3(B.art[11]) + " / " + sci(B.art[23]), "dashed line, g = " + B.gain.toFixed(3)],
      ["Content RMS at chunk 24", f3(A.cont[23]), "real clips 1"],
      ["Jump at chunk borders", f3(A.jumpMean), "real clips " + f3(VG12_DATA_JUMP) + " (a step between neighbouring frames)"]
    ]);
    $("#vg12DrOut").textContent = "Seeded simulation · σ_c = " + sc + (sc && !inf ? " in training only" : "") + ", g₀ = " + g0 + ", seed " + seed + " · 600 rollouts of 24 chunks";
  }
  return {
    init() {
      segInit("vg12DrSc", 4, (v) => { sci_ = v; render(); });
      segInit("vg12DrG", 1, (v) => { gi = v; render(); });
      segInit("vg12DrSeed", 1, (v) => { seed = v; render(); });
      $("#vg12DrInf").addEventListener("change", (e) => { inf = e.target.checked; render(); });
      render();
    },
    render, run
  };
})();

/* ================= Widget 4: model card reader ================= */
/* Every cell is taken from the developer's own report, paper, model card or system card, read in December 2026.
   An empty string means the document we read does not say. */
const VG12_MODELS = [
  { k: "open", name: "Stable Video Diffusion", dev: "Stability AI", doc: "Paper, arXiv Nov 2023; model card", params: "U-Net ≈ 1.52B (656M temporal)", arch: "Latent video U-Net, temporal layers added to SD 2.1", latent: "", out: "Image-to-video 14 or 25 frames at 576 × 1024; ≤ 4 s (card)", data: "LVD: 577M clips; filtered LVD-F 152M", lic: "SVD community licence (card)" },
  { k: "open", name: "CogVideoX-5B", dev: "CogVideoX team (THUDM)", doc: "Paper, arXiv Aug 2024 (v3 Mar 2025); model card", params: "5B", arch: "Expert transformer, 3D full attention, expert adaLN; v-prediction, zero SNR", latent: "3D causal VAE 4 × 8 × 8, 16 channels", out: "720 × 480, 6 s at 8 fps, 49 frames (card)", data: "", lic: "CogVideoX licence (card)" },
  { k: "open", name: "Movie Gen Video", dev: "Meta", doc: "Paper, arXiv Oct 2024", params: "30B transformer", arch: "Llama 3-style transformer, full bidirectional attention; flow matching", latent: "TAE 8 × 8 × 8, 16 channels", out: "Up to 16 s at 16 fps, 768 px; upsampler to 1080p; ~73K tokens", data: "", lic: "" },
  { k: "open", name: "HunyuanVideo", dev: "Tencent", doc: "Report, arXiv Dec 2024; weights Dec 3, 2024", params: "13B", arch: "20 dual-stream + 40 single-stream blocks, full attention; flow matching", latent: "Causal 3D VAE 4 × 8 × 8, 16 channels", out: "720 × 1280 × 129 frames; 60 GB peak memory at 720p (card)", data: "", lic: "Tencent Hunyuan community licence (card)" },
  { k: "open", name: "Wan 2.1", dev: "Team Wan", doc: "Report, arXiv Mar 2025; weights Feb 22, 2025", params: "14B and 1.3B", arch: "Diffusion transformer, full spatio-temporal attention, umT5 cross-attention; flow matching", latent: "Wan-VAE 4 × 8 × 8 causal, 16 channels", out: "480p and 720p; 81 frames at 720p; 1.3B in 8.19 GB VRAM", data: "Billions of images and videos", lic: "Apache 2.0 (card)" },
  { k: "world", name: "Cosmos WFMs", dev: "NVIDIA", doc: "Report, arXiv Jan 2025", params: "Diffusion 7B, 14B; autoregressive 4B, 12B", arch: "Diffusion and autoregressive world foundation models; post-trained for camera control, robots, driving", latent: "Diffusion: continuous 8 × 8 × 8; autoregressive: discrete 8 × 16 × 16", out: "", data: "≈ 20M hours raw video → ≈ 10⁸ clips", lic: "NVIDIA Open Model License" },
  { k: "world", name: "Genie", dev: "Google DeepMind", doc: "Paper, arXiv Feb 2024 (ICML 2024)", params: "11B", arch: "Video tokenizer, latent action model (8 actions), autoregressive dynamics model; no action labels", latent: "", out: "About 1 fps", data: "Platformers: 30k hours, 6.8M clips at 160 × 90, 10 fps", lic: "" },
  { k: "world", name: "Genie 3", dev: "Google DeepMind", doc: "Blog post, Aug 5, 2025", params: "", arch: "", latent: "", out: "Real time at 24 fps, 720p; consistent for a few minutes", data: "", lic: "Limited research preview" },
  { k: "world", name: "GAIA-1", dev: "Wayve", doc: "Paper, arXiv Sep 2023", params: "6.5B world model + 2.6B video decoder", arch: "Autoregressive world model over discrete tokens; video, text and action inputs", latent: "", out: "288 × 512; world model at 6.25 Hz, decoded to 25 Hz", data: "4,700 hours of London driving, 2019–2023", lic: "" },
  { k: "closed", name: "Sora", dev: "OpenAI", doc: "Technical report, Feb 15, 2024", params: "", arch: "Diffusion transformer on spacetime patches of a compressed latent", latent: "Compressed in time and space (no factors given)", out: "Up to a minute of HD video", data: "", lic: "" },
  { k: "closed", name: "Sora 2", dev: "OpenAI", doc: "System card, Sep 30, 2025", params: "", arch: "", latent: "", out: "Video with synchronized audio", data: "", lic: "Visible moving watermark; C2PA metadata" },
  { k: "closed", name: "Veo 3", dev: "Google DeepMind", doc: "Model card, May 23, 2025 (updated Jan 13, 2026)", params: "", arch: "Latent diffusion over audio latents and spatio-temporal video latents", latent: "", out: "Video with audio, from text or images", data: "Audio, video and images; Gemini captions; filtered and deduplicated", lic: "SynthID watermarking" }
];
const VG12_FIELDS = [["dev", "Developer"], ["doc", "Source read"], ["params", "Parameters"], ["arch", "Architecture and objective"], ["latent", "Autoencoder"], ["out", "Output"], ["data", "Training data"], ["lic", "Licence, access or provenance"]];
const Card = (function () {
  let filt = 0, pick = 0;
  const kinds = ["all", "open", "closed", "world"];
  const esc = (s) => Course.util.escapeHTML(s);
  const cell = (s) => s ? esc(s) : '<span class="muted" title="Not stated in the document read">—</span>';
  function list() { const k = kinds[filt]; return VG12_MODELS.filter(m => k === "all" || m.k === k); }
  function render() {
    const L = list(); if (pick >= L.length) pick = 0;
    $("#vg12CdBody").innerHTML = L.map((m, i) => `<tr${i === pick ? ' class="vg12-cur"' : ""}><td><button type="button" class="btn sm" data-i="${i}" aria-pressed="${i === pick}">${esc(m.name)}</button></td><td>${cell(m.params)}</td><td>${cell(m.latent)}</td><td>${cell(m.out)}</td></tr>`).join("");
    const m = L[pick];
    let blanks = 0; VG12_FIELDS.forEach(f => { if (!m[f[0]]) blanks++; });
    $("#vg12CdCard").innerHTML = `<h4>${esc(m.name)}</h4><dl class="vg12-dl">` + VG12_FIELDS.map(f => `<dt>${f[1]}</dt><dd>${cell(m[f[0]])}</dd>`).join("") + "</dl>";
    $("#vg12CdOut").textContent = m.name + ": " + (8 - blanks) + " of 8 fields stated in the source read; " + blanks + " left blank.";
  }
  return {
    init() {
      segInit("vg12CdFilt", 0, (v) => { filt = v; pick = 0; render(); });
      $("#vg12CdBody").addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) { pick = Number(b.dataset.i); render(); } });
      render();
    },
    render
  };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["Why a per-frame image model flickers", "Each frame is a fresh draw from the frame marginal: right per frame, wrong as a sequence. On the clip toy: ≈ 7.5 mode switches per 16-frame clip and a 16× larger frame-to-frame step, yet the per-frame histogram and frame FD match real clips."],
  ["Shared noise is not a video model", "One starting noise for all frames with a deterministic sampler gives identical frames: no flicker and no motion (step 0, wobble 0 against 0.18). Consistency needs the joint distribution, not a trick on the noise."],
  ["Video Diffusion Models (2022)", "Ho et al.: a 3D U-Net factorized over space and time (1 × 3 × 3 convolutions, spatial attention per frame, temporal attention per pixel), trained jointly on videos and independent images (temporal attention masked); 16 frames at 64 × 64."],
  ["Inflating an image model", "Make-A-Video and Video LDM keep a text-to-image model and insert temporal layers trained on video (Video LDM: into Stable Diffusion). SVD: SD 2.1 + 656M temporal parameters, and data curation (577M clips → 152M) as the main lever."],
  ["Causal 3D VAE", "Compresses time 4× and space 8× (16 channels in HunyuanVideo, Wan, CogVideoX). The first frame is encoded alone, so T frames give 1 + (T − 1)/4 latent frames and an image is a one-frame video. 81 frames → 21; 129 → 33."],
  ["Clip token count", "N = latent frames × (h/p)(w/p). Wan 720p, 81 frames: 21 × 45 × 80 = 75,600. HunyuanVideo 720p, 129 frames: 118,800. Movie Gen 768², 256 frames, 8× time: 32 × 48 × 48 = 73,728."],
  ["Full vs factorized attention", "Full: 4N²d per layer, every token sees all N. Factorized (spatial, then temporal): 4Nd(S + F), N/(S + F) times cheaper (32.7× for HunyuanVideo 720p), but one block sees only its frame and its pixel's track. Open models since 2024 use full attention."],
  ["Sora's report (Feb 2024)", "A diffusion transformer on spacetime patches of a video compressed in time and space; native aspect ratios; recaptioning; up to a minute of HD. Model and implementation details not included: no parameters, data or compression factors."],
  ["Exposure bias and drift", "Trained on real contexts, rolled out on its own. Errors in directions real clips barely use are multiplied by an unconstrained gain; with g > 1 they grow as gᵏ over chunks. Noise on the context shrinks that gain by s/√(s² + σ²)."],
  ["Diffusion Forcing, CausVid, Self Forcing", "Per-token noise levels (DF, NeurIPS 2024); a bidirectional teacher distilled into a 4-step causal student with DMD and KV caching, 9.4 fps on one H100 (CausVid, CVPR 2025); training on the model's own rollouts, 17.0 fps (Self Forcing, NeurIPS 2025)."],
  ["World models", "Action-conditioned video: predict the next observation from the past and an action. Genie (11B, latent actions learned without labels), GameNGen (DOOM at 20 fps on one TPU), GAIA-1 (driving), Cosmos (WFMs for physical AI). Physics studies: case-based, not law-based, generalization."],
  ["FVD and its content bias", "Fréchet distance on I3D (Kinetics-400) features. Ge et al. 2024: heavy temporal corruption raises it only slightly; picking static clips cut it 49.9%. Use self-supervised video features, VBench's 16 dimensions and human evaluation beside it."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "vg12q_flick", type: "single", diff: 1,
    stem: "<p>A team generates each frame of a clip with a strong text-to-image model, using the same prompt and fresh noise per frame. Every frame looks excellent, and frame-level FID is close to that of real frames. What will a viewer see, and why?</p>",
    options: [
      ["A smooth, consistent clip, because every frame comes from the same prompt.", "The prompt fixes the distribution of each frame, not which sample is drawn. Fresh noise draws a fresh sample."],
      ["Flicker: identity, layout and details jump between frames, because each frame is an independent draw from the per-frame distribution.", "Correct. The frames are right one at a time and wrong as a sequence; nothing ties frame t + 1 to frame t."],
      ["A frozen clip, because the model ignores the noise.", "That is what one shared noise with a deterministic sampler gives; fresh noise per frame gives different samples."],
      ["Blurry frames, because averaging over time removes detail.", "Nothing is averaged; each frame is a sharp, independent sample."]
    ], correct: [1],
    explain: "<p>On the lesson's clip toy the image model with fresh noise switches modes about 7.5 times per 16-frame clip and steps 16 times further between frames than real clips, while its per-frame histogram and frame FD match real clips. Frame metrics cannot see time.</p>" },
  { id: "vg12q_lat", type: "numeric", diff: 1,
    stem: "<p>A causal video VAE compresses time 4 times and keeps the first frame alone. How many latent frames does it produce for a 121-frame clip?</p>",
    answer: 31, tol: 0.01, unit: "latent frames",
    mistakes: { "30": "That is 120/4: it forgets the first frame, which gets its own latent frame.", "30.25": "That is 121/4 without the causal rule; the formula is 1 + (T − 1)/4.", "31.25": "That adds 1 to 121/4; subtract the first frame before dividing." },
    explain: "<p>1 + (121 − 1)/4 = 1 + 30 = 31. This is why such models use frame counts of the form 4k + 1: 49, 81, 121, 129.</p>" },
  { id: "vg12q_first", type: "single", diff: 1,
    stem: "<p>Why do causal video VAEs (CogVideoX, HunyuanVideo, Wan) treat the first frame differently from the rest?</p>",
    options: [
      ["The first frame is usually the sharpest, so it is stored at higher resolution.", "All frames share the same spatial compression; the difference is in time."],
      ["So that a single image is a valid one-frame video: the same autoencoder and model can train on images and condition on a first frame for image-to-video.", "Correct. Wan's report says the first frame is compressed only in space; CogVideoX uses the first-frame trick to train jointly on images."],
      ["Because temporal convolutions cannot be applied to the first frame for numerical reasons.", "Causal padding handles the start of any sequence; the design choice is about images, not numerics."],
      ["To save memory during decoding.", "Keeping one frame uncompressed in time costs memory; it is kept for what it enables."]
    ], correct: [1],
    explain: "<p>Causal convolutions see only the past, so the first latent frame depends on the first frame alone. Images, a large share of training data, then pass through the same VAE as one-frame videos.</p>" },
  { id: "vg12q_tok", type: "numeric", diff: 2,
    stem: "<p>Wan 2.1 at 720p: 81 frames of 1280 × 720, a causal VAE with 4× time and 8× space compression, then 1 × 2 × 2 patches. How many video tokens does the transformer process?</p>",
    answer: 75600, tol: 0.5, unit: "tokens",
    mistakes: { "72000": "That is 20 latent frames: 1 + (81 − 1)/4 = 21, not 80/4.", "302400": "That forgets the 2 × 2 patches: 21 × 90 × 160 = 302,400 latent positions, divided by 4.", "14400": "That is the tokens of 4 latent frames; multiply 3,600 per latent frame by 21." },
    explain: "<p>Latent frames 1 + 80/4 = 21; latent grid 90 × 160; patches 45 × 80 = 3,600 per latent frame; 21 × 3,600 = 75,600.</p>" },
  { id: "vg12q_fact", type: "numeric", diff: 2,
    stem: "<p>HunyuanVideo at 720p has F = 33 latent frames and S = 3,600 tokens per latent frame. How many times fewer FLOPs does one factorized block (spatial attention, then temporal attention) spend on the two attention products than one full space–time attention layer? Round to one decimal.</p>",
    answer: 32.7, tol: 0.1, unit: "×",
    mistakes: { "33": "That is F alone: the ratio is N/(S + F) = FS/(S + F), slightly below F.", "3600": "That is S; the ratio is close to the smaller of S and F.", "1069.3": "That is (N/(S + F))²: the costs are linear in this ratio, not squared." },
    explain: "<p>Full: 4N²d with N = 118,800. Factorized: F·4S²d + S·4F²d = 4Nd(S + F). Ratio N/(S + F) = 118,800/3,633 = 32.7. The saving is near F because the spatial layer dominates.</p>" },
  { id: "vg12q_see", type: "multi", diff: 2,
    stem: "<p>Which statements about factorized (spatial then temporal) attention in a video transformer are true? Select all.</p>",
    options: [
      ["In one spatial layer, a token sees only the tokens of its own latent frame.", "True: spatial attention runs per frame."],
      ["In one temporal layer, a token sees only the tokens at the same spatial position in other frames.", "True: temporal attention runs along each position's track."],
      ["After one spatial and one temporal layer, information from any token can reach any other.", "True: spatial to the right position, then along time. But it must pass through one intermediate token, which is the bottleneck CogVideoX's report points to."],
      ["It handles large motion as easily as full attention, because a moving object stays at one spatial position.", "False: a moving object changes position; a temporal layer only links the same position across frames, so large motion needs several hops."],
      ["CogVideoX's ablation found 2D + 1D attention unstable and worse in early FVD than 3D full attention.", "True, per its section 4.1; full attention was slower at high resolution."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Factorized attention saves about F times the attention FLOPs (32.7× for HunyuanVideo 720p) but routes all space–time interaction through two hops. The open models of 2024–2025 chose full attention and paid in compute.</p>" },
  { id: "vg12q_sora", type: "single", diff: 1,
    stem: "<p>What does OpenAI's February 2024 Sora technical report state?</p>",
    options: [
      ["The parameter count, the training data and the compression factors of its video encoder.", "The report says model and implementation details are not included."],
      ["That Sora is a diffusion transformer over spacetime patches of a video compressed in time and space, and can generate up to a minute of HD video.", "Correct. It also describes native aspect ratios, recaptioning and emergent consistency, and admits failures such as glass shattering."],
      ["That Sora was trained with an autoregressive next-token loss over discrete video tokens.", "The report describes a diffusion model that predicts clean patches from noisy ones."],
      ["That Sora learns exact physics from data at scale.", "The report lists physics failures among its limitations; Physics-IQ (2025) found physical understanding severely limited."]
    ], correct: [1],
    explain: "<p>For closed systems, quote only their own documents and keep blanks where they say nothing: no parameter count, data size or compression factor for Sora.</p>" },
  { id: "vg12q_drift", type: "single", diff: 2,
    stem: "<p>In the rollout-drift simulation, a chunk model has a leftover gain g = 1.25 on fine detail and no noise on its context. Detail error then grows over chunks. Which change stops the growth while barely changing content?</p>",
    options: [
      ["Generate longer chunks, so fewer chunk borders occur.", "Fewer borders slow the growth per frame but do not change g; error still grows as gᵏ per chunk."],
      ["Train and sample with noise of sd 0.1 on the context: the gain on detail falls to about 0.245, while content, with variance 1, is hardly affected.", "Correct. Noise swamps the low-variance detail directions first; the detail RMS settles near 0.034 and the content jump rises only from 0.307 to 0.334."],
      ["Lower the model's sampling temperature.", "That shrinks fresh randomness, not the gain that multiplies past errors."],
      ["Give the model more context frames.", "More context does not constrain the weight on directions the training data never exercised."]
    ], correct: [1],
    explain: "<p>A fitted weight's standard error scales as 1/sd(input). Noise of sd σ raises the input's sd from 0.02 to √(0.02² + σ²) in detail directions, so the leftover gain shrinks by 0.02/√(0.02² + 0.1²) = 0.196. Content directions have sd 1 and lose only a little.</p>" },
  { id: "vg12q_df", type: "single", diff: 3,
    stem: "<p>What is the key training change in Diffusion Forcing (Chen et al., NeurIPS 2024)?</p>",
    options: [
      ["It trains a GAN discriminator on whole rollouts.", "Self Forcing can use a GAN loss among others; Diffusion Forcing is a diffusion objective."],
      ["Each token (frame) gets its own independent noise level, so one causal model can denoise the future while the past is clean, partly noisy or fully noisy.", "Correct. This allows rolling out past the training horizon and treating the context's noise level as a knob at sampling time."],
      ["It distils a bidirectional teacher into a causal student.", "That is CausVid's asymmetric distillation."],
      ["It removes noise from the context entirely, so that the model trusts it.", "The opposite: noise on the context is what makes rollouts robust."]
    ], correct: [1],
    explain: "<p>Diffusion Forcing generalizes teacher forcing (clean past) and full-sequence diffusion (one noise level for all frames). CausVid and Self Forcing build on the same causal, few-step view.</p>" },
  { id: "vg12q_stream", type: "numeric", diff: 3,
    stem: "<p>A streaming generator makes chunks of 12 video frames with 4 denoising passes per chunk, and decoding a chunk takes 0.10 s. Playback is 16 fps. What is the longest a single denoising pass may take, in seconds, for generation to keep up with playback?</p>",
    answer: 0.1625, tol: 0.002, unit: "s",
    mistakes: { "0.1875": "That ignores the decoder: 12/16 = 0.75 s per chunk, minus 0.10 s of decoding, leaves 0.65 s for 4 passes.", "0.65": "That is the time for all 4 passes together; divide by 4.", "0.75": "That is the whole chunk budget (12 frames at 16 fps)." },
    explain: "<p>Budget per chunk 12/16 = 0.75 s; minus 0.10 s decoding = 0.65 s; over 4 passes, 0.1625 s each. Throughput must be at least the playback rate; latency to the first chunk is a separate number (Self Forcing: 17.0 fps and 0.69 s for its chunk-wise model on one H100).</p>" },
  { id: "vg12q_fvd", type: "single", diff: 2,
    stem: "<p>Ge et al. (CVPR 2024) found that selecting generated clips with no motion lowered FVD by about half on one benchmark. What explains this?</p>",
    options: [
      ["FVD uses too few samples, so any selection lowers it.", "Selection by motion lowered it systematically, and features from a self-supervised video model reacted much less (−11.1% against −49.9%)."],
      ["FVD's I3D features come from a supervised action classifier trained on Kinetics, which mostly encodes per-frame content; frozen clips with good frames match those features well.", "Correct. They call this content bias: FVD barely rises under heavy temporal corruption."],
      ["The Fréchet distance cannot measure temporal correlations, whatever the features.", "On the clip toy, a Fréchet distance on raw clip values sees them clearly (21.3 for flicker). The bias is in the features."],
      ["Motion makes the Inception network fail.", "FVD uses I3D, not Inception; the issue is what the features are sensitive to."]
    ], correct: [1],
    explain: "<p>A metric is only as temporal as its features. Pair FVD with motion-sensitive features (self-supervised VideoMAE-v2), VBench's temporal dimensions and human ratings.</p>" },
  { id: "vg12q_eval", type: "multi", diff: 1,
    stem: "<p>On the lesson's clip toy, which statements hold for the image model sampled with one shared noise per clip? Select all.</p>",
    options: [
      ["Its frames never switch modes.", "True: all 16 frames are identical."],
      ["Its per-frame histogram matches real clips about as well as the video model's does.", "True: each frame is a correct draw from the frame marginal."],
      ["Its clip-level Fréchet distance is as low as the video model's.", "False: at seed 1, 0.66 against 0.007 for the video model (0.62–0.71 against 0.007–0.139 over seeds 1–5). It is still far below flicker's 21.3, which is why frozen clips can fool a clip metric that weighs content."],
      ["Its wobble inside a clip matches real clips.", "False: 0 against about 0.18. The clip does not move at all."]
    ], correct: [0, 1],
    explain: "<p>Consistency without motion is a separate failure. A frame metric sees neither failure; a clip metric sees both, but weighs them very differently.</p>" },
  { id: "vg12q_world", type: "order", diff: 3,
    stem: "<p>Order the steps of one interactive world-model step (Genie or GameNGen style), from first to last.</p>",
    items: ["The agent or player chooses an action", "The action (or a latent action) and the recent frames form the context", "The dynamics model generates the next frame's tokens or latent with a few denoising or decoding steps", "The decoder turns the latent into pixels shown to the agent", "The new frame is appended to the context, and the oldest frame may drop out of the window"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>A world model is an action-conditioned next-observation predictor run in a loop. The loop is why drift matters: every generated frame becomes context, and GameNGen trained with noise on the context for exactly this reason.</p>" },
  { id: "vg12q_code", type: "code", diff: 3,
    stem: "<p>An autoregressive video generator drifts after a few chunks. Training code (simplified):</p><pre><code>for clip in loader:\n    ctx, target = clip[:, :16], clip[:, 16:20]\n    z_ctx = vae.encode(ctx)\n    t = torch.rand(B)\n    noisy = add_noise(vae.encode(target), t)\n    loss = mse(model(noisy, t, context=z_ctx), velocity(target, t))</code></pre><p>Which change addresses the drift most directly?</p>",
    options: [
      ["Use a larger VAE so the context latents are more accurate.", "Better latents help quality, but the model still only ever sees perfect context in training."],
      ["Add noise to z_ctx at a random level and pass that level to the model, or train on the model's own rollouts (Self Forcing).", "Correct. The model never sees an imperfect context in this loop: teacher forcing. Noise on the context or self-rollout training closes the gap between training and sampling."],
      ["Increase the number of context frames from 16 to 64.", "More context helps consistency (GameNGen saw gains flatten) but does not train the model on its own errors."],
      ["Lower the learning rate.", "The problem is the training distribution of contexts, not optimization speed."]
    ], correct: [1],
    explain: "<p>GameNGen added Gaussian noise to context frames at a sampled level (up to 0.7, ten buckets with learned embeddings) and fed the level to the model; Diffusion Forcing makes per-frame noise the objective; Self Forcing trains on the model's own KV-cached rollouts.</p>" }
];

/* ================= Interview practice ================= */
const OES = [
  { id: "vg12oe_why", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why can't you make a good video by running a strong image diffusion model once per frame? What does a video model add, and what are the cheapest ways to get there from an image model?",
    model: "<p><b>The failure.</b> An image model samples from the distribution of single frames. Frames drawn independently are each plausible but unrelated: identity, layout and texture jump between frames (flicker). Sharing the starting noise with a deterministic sampler makes all frames identical, which removes flicker and motion together. What is missing is the joint distribution over frames: frame t + 1 must depend on frame t.</p><p><b>What a video model adds.</b> Layers that mix information across time: temporal convolutions and temporal attention (VDM's factorized 3D U-Net), or full space–time attention over spacetime patches (Sora's report, CogVideoX, HunyuanVideo, Wan). The model is trained to denoise whole clips at once, so its score couples the frames.</p><p><b>Cheapest path.</b> Keep the image model's spatial layers and insert temporal layers trained on video (Make-A-Video, Video LDM in Stable Diffusion, SVD from SD 2.1 with 656M new temporal parameters); train jointly on images and videos (VDM, and causal VAEs that treat an image as a one-frame video). Curate the video data (SVD: 577M clips filtered to 152M).</p><p><b>Toy evidence.</b> With exact scores on a 16-frame clip toy, the per-frame model gives ≈ 7.5 mode switches per clip and a 16× larger frame-to-frame step; the joint model matches real clips; frame-level metrics cannot tell them apart.</p>",
    must: ["Independent draws from the frame marginal", "A video model learns the joint distribution over frames", "Temporal layers or space–time attention", "Image-model inflation with temporal layers"],
    nice: ["Shared-noise trick gives frozen clips", "Joint image–video training"],
    senior: ["Points out that frame-level metrics are blind to the failure and proposes a clip-level check"],
    flags: ["Claims the same prompt or seed guarantees consistency", "Thinks post-hoc smoothing fixes identity jumps"],
    follow: ["How would you check temporal consistency automatically?", "What does joint image–video training buy?", "Where does optical flow fit (14.1)?"] },
  { id: "vg12oe_math", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the number of tokens a video diffusion transformer processes for a clip, and the attention cost of full against factorized space–time attention. Work it out for 129 frames at 1280 × 720 with a causal 4 × 8 × 8 VAE and 1 × 2 × 2 patches, width 3,072.",
    model: "<p><b>Tokens.</b> A causal VAE that keeps the first frame alone gives T′ = 1 + (T − 1)/c_t latent frames: 1 + 128/4 = 33. The latent grid is H/8 × W/8 = 90 × 160; 2 × 2 patches give S = 45 × 80 = 3,600 tokens per latent frame; N = 33 × 3,600 = 118,800.</p><p><b>Full attention.</b> Per layer, Q, K, V and output projections cost 8Nd² FLOPs (8.97 × 10¹²), and the score matrix QKᵀ and the weighted sum AV cost 2 × 2N²d = 4N²d = 1.73 × 10¹⁴. The N² term dominates: 19× the projections. Stored in 16-bit, one head's N × N matrix would take 28.2 GB, which is why such models need attention kernels that never materialize it.</p><p><b>Factorized.</b> Spatial attention runs over F = 33 groups of S tokens, temporal over S groups of F tokens: 4d(F·S² + S·F²) = 4Nd(S + F) = 5.30 × 10¹² FLOPs, 32.7 times less. Each extra attention layer adds its own projections, 8Nd² more.</p><p><b>Trade-off.</b> One factorized block lets a token see S + F − 2 = 3,631 others instead of 118,799; interactions across both space and time take two hops, which hurts large motion. The open models of 2024–2025 chose full attention.</p>",
    must: ["T′ = 1 + (T − 1)/4 = 33", "N = 118,800", "4N²d vs 4Nd(S + F)", "Ratio ≈ 32.7"],
    nice: ["Projection term 8Nd² for comparison", "Memory of the score matrix"],
    senior: ["Connects the cost to design choices: full attention for quality, kernels that avoid materializing N², compression and patch size as the real levers"],
    flags: ["Forgets the first-frame rule", "Counts latent positions without patching"],
    follow: ["How does doubling the frame rate change the cost?", "What does a 16× spatial VAE buy?", "Where would you put sparse or windowed attention?"] },
  { id: "vg12oe_debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your autoregressive video model makes great 5-second clips, but when you extend them chunk by chunk, colours saturate and textures turn to noise after about 20 seconds. Diagnose it and propose fixes, in order of cost.",
    model: "<p><b>Diagnosis.</b> Exposure bias. The model was trained with real clips as context and now conditions on its own outputs. Small errors in directions that real contexts rarely use (fine texture, colour statistics) meet weights that training never constrained; if the effective gain on such errors exceeds 1, they compound every chunk. Check it: measure per-chunk statistics (colour histograms, high-frequency energy, a frame-level FD per chunk) and see whether they grow geometrically; feed real context with small perturbations and measure the response (the gain).</p><p><b>Fixes, cheapest first.</b> (1) Noise on the context at training and a matching level at sampling (GameNGen: up to 0.7, ten buckets; it found gains even with no noise at sampling); (2) re-anchor: keep the first frame or a clean keyframe in the context; (3) per-frame noise levels as the objective (Diffusion Forcing), so the model is trained on partly noisy pasts; (4) train on its own rollouts (Self Forcing), or distil from a bidirectional teacher (CausVid).</p><p><b>Why noise works.</b> A fitted weight's error scales as 1/sd(input); noise raises the input variance in exactly the low-variance directions and shrinks the leftover gain. In the lesson's simulation, g₀ = 1.25 falls to 0.245 at σ = 0.1, and the content jump rises only from 0.307 to 0.334.</p>",
    must: ["Exposure bias / train–test mismatch of contexts", "Geometric growth when gain > 1", "Noise augmentation on the context", "A measurement per chunk"],
    nice: ["Diffusion Forcing or Self Forcing", "Keyframe anchoring"],
    senior: ["Estimates the gain empirically and chooses the noise level as a trade-off against continuity"],
    flags: ["Blames the VAE without measuring", "Proposes only longer chunks"],
    follow: ["How would you choose the context-noise level?", "Why did GameNGen still improve without noise at inference?", "How do you evaluate a 2-minute rollout?"] },
  { id: "vg12oe_sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a generative simulator for a driving team: replay a logged drive, then branch it (\"what if the pedestrian steps out?\") so that a planner can be tested on rare events. Cover the model, conditioning, cost, evaluation and limits.",
    model: "<p><b>Model.</b> An action- and layout-conditioned video world model in a causal VAE latent (multi-camera if the stack is), generating chunks autoregressively with a few-step causal student (CausVid / Self Forcing style) so that closed-loop tests run near real time. Condition on past frames, ego actions (speed, steering), and structured inputs for the edit: a map, 3D boxes or trajectories of agents, a text prompt for weather. Starting points: GAIA-1 (video, text and action inputs), Cosmos (driving post-training), 16.7's driving case for what the planner needs.</p><p><b>Budget.</b> Closed-loop testing needs at least the planner's frame rate: e.g. 10 Hz with chunks of 8 frames and 4 passes leaves 200 ms per pass including decoding (the frame-budget formula). Drift limits how long a branch may run: measure it and cap rollouts or re-anchor on logged frames.</p><p><b>Evaluation.</b> Not FVD alone: per-camera FVD with motion-sensitive features, detection and tracking metrics of the team's own perception stack on generated frames against logs (does the edit appear where the layout says?), geometric consistency across cameras, and human review of rare-event branches. Compare planner decisions on real and generated versions of the same logged scene.</p><p><b>Limits.</b> Video models generalize by similar cases, not laws (Kang et al.): out-of-distribution physics, rare agents and long horizons are least reliable, exactly where testing wants them. Use the simulator to find candidate failures and confirm them in conventional simulation, on a track or in logs (16.2 for generated data, 16.7 for the safety case).</p>",
    must: ["Action and layout conditioning", "Autoregressive causal generation and a latency budget", "Drift and rollout length", "Evaluation beyond FVD with the team's perception stack"],
    nice: ["Multi-camera consistency", "Few-step distillation for speed"],
    senior: ["Frames the simulator as a generator of hypotheses to confirm elsewhere, given case-based generalization"],
    flags: ["Treats generated drives as ground truth for safety sign-off", "Ignores closed-loop latency"],
    follow: ["How do you keep the edited pedestrian consistent across cameras?", "How would you detect a hallucinated object?", "What data would you log to train the action conditioning?"] },
  { id: "vg12oe_paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss \"On the Content Bias in Fréchet Video Distance\" (Ge et al., CVPR 2024): the claim, the evidence, the proposed fix, and what you would still worry about.",
    model: "<p><b>Claim.</b> FVD, the standard video metric since Unterthiner et al. (2018), rewards per-frame quality far more than temporal realism, because its I3D features come from an action classifier trained on Kinetics-400, a dataset where content often reveals the class from one frame.</p><p><b>Evidence.</b> Corrupting videos in time while keeping frames similar raises FVD only modestly (UCF-101, motion blur: +16.8% for FVD while FID moved 0.4%); a set with spatial warping scored worse than one with stronger temporal inconsistency (317.10 against 310.52); and resampling generated clips to keep frozen ones cut FVD by 49.9%, below the score of normal clips with motion.</p><p><b>Fix.</b> Compute the same Fréchet distance on features of a self-supervised video model (VideoMAE-v2); with those, the frozen-clip trick reduced the distance by only 11.1%.</p><p><b>Remaining worries.</b> Any learned feature has blind spots; the Fréchet distance still fits one Gaussian and is biased with sample size (13.11); FVD numbers are comparable only at the same sample size, resolution, clip length and frame rate. Use several views: VBench's 16 dimensions (subject consistency, temporal flickering, dynamic degree and others), task metrics, and paired human ratings. The lesson's clip toy shows the same effect in miniature: a frame-level FD is blind to flicker, and a clip-level FD weighs flicker (21.3) far above frozen clips (0.66).</p>",
    must: ["I3D supervised features as the source of bias", "At least one quantitative result", "Self-supervised features as the fix", "Comparability conditions"],
    nice: ["Frozen-clip resampling result", "VBench and human evaluation"],
    senior: ["Generalizes: a metric is only as temporal as its features; proposes a check suite rather than one number"],
    flags: ["Says FVD measures motion well", "Compares FVDs across different clip lengths or sample sizes"],
    follow: ["How would you test a new video metric for temporal sensitivity?", "What does FVD miss for long videos?", "How many raters and clips would you need for a paired preference test (16.4)?"] }
];

Course.lesson({
  id: "m13-l12",
  setup() {
    if ($("#vg12FtSvg")) Ft.init();
    if ($("#vg12TkRes")) Tok.init();
    if ($("#vg12CdBody")) Card.init();
    if ($("#vg12DrSvg")) Dr.init();
    Course.onTheme(() => { if ($("#vg12FtSvg")) Ft.render(); if ($("#vg12DrSvg")) Dr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
