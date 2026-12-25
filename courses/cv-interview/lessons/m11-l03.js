/* Lesson 11.3 · Learning without negatives */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
/* theme colour of a CSS variable as [r, g, b], for mixing colours in heat maps */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));

/* ================= collapse lab core: data, Siamese encoder, five objectives, metrics ================= */
/* deterministic elementary functions built from + − × ÷ and sqrt only, so every JavaScript engine gives bit-identical results */
const DM = (function () {
  const LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10, INV_LN2 = 1.4426950408889634;
  const buf = new DataView(new ArrayBuffer(8));
  const EC = [1]; for (let i = 1; i <= 13; i++) EC.push(EC[i - 1] / i);
  const pow2 = (k) => { buf.setUint32(0, (k + 1023) << 20); buf.setUint32(4, 0); return buf.getFloat64(0); };
  function exp(x) {
    if (x > 700) x = 700; if (x < -700) return 0;
    const k = Math.round(x * INV_LN2), r = (x - k * LN2_HI) - k * LN2_LO;
    let s = EC[13]; for (let i = 12; i >= 0; i--) s = s * r + EC[i];
    return k > 1000 || k < -1000 ? s * pow2(k >> 1) * pow2(k - (k >> 1)) : s * pow2(k);
  }
  function log(x) {
    buf.setFloat64(0, x); const hi = buf.getUint32(0), e = ((hi >>> 20) & 0x7ff) - 1023;
    buf.setUint32(0, (hi & 0x800fffff) | (1023 << 20)); let m = buf.getFloat64(0), k = e;
    if (m > 1.4142135623730951) { m /= 2; k += 1; }
    const s = (m - 1) / (m + 1), s2 = s * s; let t = s, sum = 0;
    for (let i = 1; i <= 41; i += 2) { sum += t / i; t *= s2; }
    return 2 * sum + k * LN2_HI + k * LN2_LO;
  }
  const TWO_PI = 6.283185307179586, PI = 3.141592653589793;
  function sinr(x) { const x2 = x * x; let t = x, s = x; for (let i = 1; i <= 13; i++) { t = -t * x2 / ((2 * i) * (2 * i + 1)); s += t; } return s; }
  function cosr(x) { const x2 = x * x; let t = 1, s = 1; for (let i = 1; i <= 13; i++) { t = -t * x2 / ((2 * i - 1) * (2 * i)); s += t; } return s; }
  const red = (x) => { x = x - TWO_PI * Math.floor(x / TWO_PI); return x > PI ? x - TWO_PI : x; };
  return { exp, log, sin: (x) => sinr(red(x)), cos: (x) => cosr(red(x)) };
})();
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * DM.log(x)); s = r * DM.sin(2 * Math.PI * y); return r * DM.cos(2 * Math.PI * y); }; }

const CL = (function () {
  const DI = 16, NF = 4, NN = 4, HID = 32, E = 8, PH = 16, NCLS = 16;
  const CFG = { pool: 1024, nEval: 512, nProbe: 256, B: 128, steps: 1500, lr: 0.05, mom: 0.9, wd: 5e-4, tau: 0.99,
                sc: 0.3, sn: 1.0, sx: 0.05, lam: 25, mu: 25, nu: 1, probeL2: 1, vicLr: 0.04 };
  /* world: a fixed random mixing matrix; content = 4 factors (sign = class bit) ; nuisance = 4 factors redrawn per view */
  function makeWorld(seed) {
    const g = gauss(rngU(seed * 7919 + 13)), u = rngU(seed * 104729 + 7);
    const A = new Float64Array(DI * (NF + NN)); for (let i = 0; i < A.length; i++) A[i] = g() / Math.sqrt(NF + NN);
    const mk = (n) => { const C = new Float64Array(n * NF), Y = new Int32Array(n);
      for (let s = 0; s < n; s++) { let y = 0; for (let f = 0; f < NF; f++) { const b = u() < 0.5 ? -1 : 1; if (b > 0) y |= 1 << f; C[s * NF + f] = b + CFG.sc * g(); } Y[s] = y; }
      return { C, Y, n }; };
    const pool = mk(CFG.pool), ev = mk(CFG.nEval);
    const world = { A, pool, ev, g };
    world.EX = new Float64Array(CFG.nEval * DI); for (let s = 0; s < CFG.nEval; s++) view(world, ev.C, s, world.EX, s);
    return world;
  }
  /* one augmented view of sample s: x = A [c ; n] + noise */
  function view(w, C, s, X, row) {
    const z = new Float64Array(NF + NN); for (let f = 0; f < NF; f++) z[f] = C[s * NF + f]; for (let f = 0; f < NN; f++) z[NF + f] = CFG.sn * w.g();
    for (let i = 0; i < DI; i++) { let a = CFG.sx * w.g(); for (let k = 0; k < NF + NN; k++) a += w.A[i * (NF + NN) + k] * z[k]; X[row * DI + i] = a; }
  }
  /* ---------- parameters ---------- */
  function P(n, std, g) { const w = new Float64Array(n); if (std) for (let i = 0; i < n; i++) w[i] = std * g(); return { w, g: new Float64Array(n), m: new Float64Array(n) }; }
  function makeNet(seed, withPred) {
    const g = gauss(rngU(seed * 31337 + 1));
    const net = { W1: P(HID * DI, Math.sqrt(2 / DI), g), b1: P(HID, 0, g), W2: P(E * HID, Math.sqrt(1 / HID), g), b2: P(E, 0, g) };
    if (withPred) { net.P1 = P(PH * E, Math.sqrt(2 / E), g); net.c1 = P(PH, 0, g); net.P2 = P(E * PH, Math.sqrt(1 / PH), g); net.c2 = P(E, 0, g); }
    return net;
  }
  const encKeys = ["W1", "b1", "W2", "b2"], predKeys = ["P1", "c1", "P2", "c2"];
  function cloneEnc(net) { const t = {}; for (const k of encKeys) t[k] = { w: Float64Array.from(net[k].w) }; return t; }
  /* dense layer forward on a batch: Y = X W^T + b, optional ReLU */
  function dense(X, n, din, W, b, dout, relu) {
    const Y = new Float64Array(n * dout);
    for (let s = 0; s < n; s++) for (let o = 0; o < dout; o++) { let a = b[o]; const wo = o * din, xo = s * din; for (let i = 0; i < din; i++) a += W[wo + i] * X[xo + i]; Y[s * dout + o] = relu && a < 0 ? 0 : a; }
    return Y;
  }
  function denseBack(X, Y, dY, n, din, Wp, bp, dout, relu, needDX) {
    const W = Wp.w, gW = Wp.g, gb = bp.g, dX = needDX ? new Float64Array(n * din) : null;
    for (let s = 0; s < n; s++) for (let o = 0; o < dout; o++) {
      let d = dY[s * dout + o]; if (relu && Y[s * dout + o] <= 0) d = 0; if (d === 0) continue;
      gb[o] += d; const wo = o * din, xo = s * din;
      for (let i = 0; i < din; i++) { gW[wo + i] += d * X[xo + i]; if (needDX) dX[xo + i] += d * W[wo + i]; }
    }
    return dX;
  }
  function enc(net, X, n) { const H = dense(X, n, DI, net.W1.w, net.b1.w, HID, true); const Z = dense(H, n, HID, net.W2.w, net.b2.w, E, false); return { X, H, Z }; }
  function encBack(net, c, dZ, n) { const dH = denseBack(c.H, c.Z, dZ, n, HID, net.W2, net.b2, E, false, true); denseBack(c.X, c.H, dH, n, DI, net.W1, net.b1, HID, true, false); }
  function pred(net, Z, n) { const H = dense(Z, n, E, net.P1.w, net.c1.w, PH, true); const Q = dense(H, n, PH, net.P2.w, net.c2.w, E, false); return { Z, H, Q }; }
  function predBack(net, c, dQ, n) { const dH = denseBack(c.H, c.Q, dQ, n, PH, net.P2, net.c2, E, false, true); return denseBack(c.Z, c.H, dH, n, E, net.P1, net.c1, PH, true, true); }
  /* normalized MSE between rows of a and t: l = 2 − 2 cos; adds grads (scaled by k) to da and, if dt given, to dt */
  function nmse(a, t, n, k, da, dt) {
    let L = 0;
    for (let s = 0; s < n; s++) {
      let na = 0, nt = 0, dot = 0; const o = s * E;
      for (let j = 0; j < E; j++) { na += a[o + j] * a[o + j]; nt += t[o + j] * t[o + j]; dot += a[o + j] * t[o + j]; }
      na = Math.sqrt(na) + 1e-12; nt = Math.sqrt(nt) + 1e-12; const cs = dot / (na * nt); L += 2 - 2 * cs;
      for (let j = 0; j < E; j++) {
        const ah = a[o + j] / na, th = t[o + j] / nt;
        da[o + j] += k * (-2 / na) * (th - cs * ah);
        if (dt) dt[o + j] += k * (-2 / nt) * (ah - cs * th);
      }
    }
    return L / n;
  }
  /* VICReg on one pair of batches; returns parts, adds grads to d1, d2 */
  function vicreg(Z1, Z2, n, d1, d2) {
    let inv = 0;
    for (let i = 0; i < n * E; i++) { const df = Z1[i] - Z2[i]; inv += df * df; d1[i] += CFG.lam * 2 * df / n; d2[i] -= CFG.lam * 2 * df / n; }
    inv /= n;
    const part = (Z, d) => {
      const m = new Float64Array(E); for (let s = 0; s < n; s++) for (let j = 0; j < E; j++) m[j] += Z[s * E + j] / n;
      const Cv = new Float64Array(E * E);
      for (let s = 0; s < n; s++) for (let i = 0; i < E; i++) { const ci = Z[s * E + i] - m[i]; for (let j = 0; j < E; j++) Cv[i * E + j] += ci * (Z[s * E + j] - m[j]) / (n - 1); }
      let v = 0, c = 0; const gC = new Float64Array(E * E);
      for (let j = 0; j < E; j++) { const sd = Math.sqrt(Cv[j * E + j] + 1e-4); if (sd < 1) { v += (1 - sd) / E; gC[j * E + j] += CFG.mu * (-1 / E) * 0.5 / sd; } }
      for (let i = 0; i < E; i++) for (let j = 0; j < E; j++) if (i !== j) { c += Cv[i * E + j] * Cv[i * E + j] / E; gC[i * E + j] += CFG.nu * 2 * Cv[i * E + j] / E; }
      /* dCov_ij/dZ_sk = [(k==i)(Z_sj−m_j) + (k==j)(Z_si−m_i)]/(n−1) */
      for (let s = 0; s < n; s++) for (let k = 0; k < E; k++) { let a = 0; for (let j = 0; j < E; j++) a += (gC[k * E + j] + gC[j * E + k]) * (Z[s * E + j] - m[j]); d[s * E + k] += a / (n - 1); }
      return [v, c];
    };
    const [v1, c1] = part(Z1, d1), [v2, c2] = part(Z2, d2);
    return { inv, v: v1 + v2, c: c1 + c2, L: CFG.lam * inv + CFG.mu * (v1 + v2) + CFG.nu * (c1 + c2) };
  }
  /* ---------- a training job ---------- */
  const METHODS = ["mse", "sg", "simsiam", "byol", "vicreg"];
  function makeJob(method, seed, steps) {
    const w = makeWorld(seed), net = makeNet(seed, method === "simsiam" || method === "byol");
    const job = { method, seed, steps: steps || CFG.steps, w, net, s: 0, u: rngU(seed * 2654435761 + 99), losses: [], snaps: [] };
    if (method === "byol") job.tgt = cloneEnc(net);
    job.snaps.push(Object.assign({ s: 0 }, evaluate(job.net, w)));
    return job;
  }
  function step(job) {
    const { w, net, method } = job, B = CFG.B, n = B;
    const X1 = new Float64Array(B * DI), X2 = new Float64Array(B * DI);
    for (let b = 0; b < B; b++) { const s = Math.floor(job.u() * CFG.pool); view(w, w.pool.C, s, X1, b); view(w, w.pool.C, s, X2, b); }
    for (const k in net) { net[k].g.fill(0); }
    const c1 = enc(net, X1, n), c2 = enc(net, X2, n);
    const dZ1 = new Float64Array(n * E), dZ2 = new Float64Array(n * E);
    let L;
    if (method === "mse") L = (nmse(c1.Z, c2.Z, n, 0.5 / n, dZ1, dZ2) + nmse(c2.Z, c1.Z, n, 0.5 / n, dZ2, dZ1)) / 2;
    else if (method === "sg") L = (nmse(c1.Z, c2.Z, n, 0.5 / n, dZ1, null) + nmse(c2.Z, c1.Z, n, 0.5 / n, dZ2, null)) / 2;
    else if (method === "simsiam" || method === "byol") {
      const p1 = pred(net, c1.Z, n), p2 = pred(net, c2.Z, n), dQ1 = new Float64Array(n * E), dQ2 = new Float64Array(n * E);
      let t1 = c1.Z, t2 = c2.Z;
      if (method === "byol") { t1 = enc(job.tgt, X1, n).Z; t2 = enc(job.tgt, X2, n).Z; }
      L = (nmse(p1.Q, t2, n, 0.5 / n, dQ1, null) + nmse(p2.Q, t1, n, 0.5 / n, dQ2, null)) / 2;
      const g1 = predBack(net, p1, dQ1, n), g2 = predBack(net, p2, dQ2, n);
      for (let i = 0; i < n * E; i++) { dZ1[i] += g1[i]; dZ2[i] += g2[i]; }
    } else { const r = vicreg(c1.Z, c2.Z, n, dZ1, dZ2); L = r.L; job.lastParts = r; }
    encBack(net, c1, dZ1, n); encBack(net, c2, dZ2, n);
    /* SGD with momentum and weight decay (not on biases) */
    const lr = method === "vicreg" ? CFG.lr * CFG.vicLr : CFG.lr;
    for (const k in net) { const p = net[k], wd = k[0] === "W" || k[0] === "P" ? CFG.wd : 0;
      for (let i = 0; i < p.w.length; i++) { const gr = p.g[i] + wd * p.w[i]; p.m[i] = CFG.mom * p.m[i] + gr; p.w[i] -= lr * p.m[i]; } }
    if (method === "byol") for (const k of encKeys) { const t = job.tgt[k].w, o = net[k].w; for (let i = 0; i < t.length; i++) t[i] = CFG.tau * t[i] + (1 - CFG.tau) * o[i]; }
    job.s++;
    job.losses.push(L);
    if (job.s % 100 === 0 || job.s === job.steps) job.snaps.push(Object.assign({ s: job.s }, evaluate(net, w)));
    return L;
  }
  /* ---------- metrics on the evaluation set ---------- */
  function symEig(M, d) { /* cyclic Jacobi; returns eigenvalues sorted descending */
    const A = Float64Array.from(M);
    for (let sweep = 0; sweep < 60; sweep++) {
      let off = 0; for (let i = 0; i < d; i++) for (let j = i + 1; j < d; j++) off += A[i * d + j] * A[i * d + j];
      if (off < 1e-30) break;
      for (let p = 0; p < d; p++) for (let q = p + 1; q < d; q++) {
        const apq = A[p * d + q]; if (Math.abs(apq) < 1e-300) continue;
        const th = (A[q * d + q] - A[p * d + p]) / (2 * apq), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < d; k++) { const akp = A[k * d + p], akq = A[k * d + q]; A[k * d + p] = c * akp - s * akq; A[k * d + q] = s * akp + c * akq; }
        for (let k = 0; k < d; k++) { const apk = A[p * d + k], aqk = A[q * d + k]; A[p * d + k] = c * apk - s * aqk; A[q * d + k] = s * apk + c * aqk; }
      }
    }
    const ev = []; for (let i = 0; i < d; i++) ev.push(Math.max(0, A[i * d + i])); return ev.sort((a, b) => b - a);
  }
  function solve(M, R, d, k) { /* Gaussian elimination with partial pivoting: M (d×d) X = R (d×k) */
    const A = Float64Array.from(M), Bm = Float64Array.from(R);
    for (let c = 0; c < d; c++) {
      let p = c; for (let r = c + 1; r < d; r++) if (Math.abs(A[r * d + c]) > Math.abs(A[p * d + c])) p = r;
      if (p !== c) { for (let j = 0; j < d; j++) { const t = A[c * d + j]; A[c * d + j] = A[p * d + j]; A[p * d + j] = t; } for (let j = 0; j < k; j++) { const t = Bm[c * k + j]; Bm[c * k + j] = Bm[p * k + j]; Bm[p * k + j] = t; } }
      for (let r = 0; r < d; r++) if (r !== c) { const f = A[r * d + c] / A[c * d + c]; if (f === 0) continue; for (let j = c; j < d; j++) A[r * d + j] -= f * A[c * d + j]; for (let j = 0; j < k; j++) Bm[r * k + j] -= f * Bm[c * k + j]; }
    }
    for (let r = 0; r < d; r++) for (let j = 0; j < k; j++) Bm[r * k + j] /= A[r * d + r];
    return Bm;
  }
  function probeFeat(F, d, Y) {
    const np = CFG.nProbe, n = CFG.nEval, D = d + 1, FtF = new Float64Array(D * D), FtY = new Float64Array(D * NCLS);
    for (let s = 0; s < np; s++) { const f = [...F.subarray(s * d, s * d + d), 1]; for (let i = 0; i < D; i++) { for (let j = 0; j < D; j++) FtF[i * D + j] += f[i] * f[j]; FtY[i * NCLS + Y[s]] += f[i]; } }
    for (let i = 0; i < d; i++) FtF[i * D + i] += CFG.probeL2;
    const Wr = solve(FtF, FtY, D, NCLS); let ok = 0;
    for (let s = np; s < n; s++) { let best = -1e300, bi = 0; for (let c = 0; c < NCLS; c++) { let a = Wr[d * NCLS + c]; for (let i = 0; i < d; i++) a += F[s * d + i] * Wr[i * NCLS + c]; if (a > best) { best = a; bi = c; } } if (bi === Y[s]) ok++; }
    return ok / (n - np);
  }
  function evaluate(net, w) {
    const n = CFG.nEval, Z = enc(net, w.EX, n).Z, Zn = new Float64Array(n * E);
    for (let s = 0; s < n; s++) { let nr = 0; for (let j = 0; j < E; j++) nr += Z[s * E + j] * Z[s * E + j]; nr = Math.sqrt(nr) + 1e-12; for (let j = 0; j < E; j++) Zn[s * E + j] = Z[s * E + j] / nr; }
    const m = new Float64Array(E); for (let s = 0; s < n; s++) for (let j = 0; j < E; j++) m[j] += Zn[s * E + j] / n;
    const Cv = new Float64Array(E * E);
    for (let s = 0; s < n; s++) for (let i = 0; i < E; i++) for (let j = 0; j < E; j++) Cv[i * E + j] += (Zn[s * E + i] - m[i]) * (Zn[s * E + j] - m[j]) / n;
    const sd = []; for (let j = 0; j < E; j++) sd.push(Math.sqrt(Cv[j * E + j]));
    const ev = symEig(Cv, E), sv = ev.map(Math.sqrt);
    const tot = sv.reduce((a, b) => a + b, 0);
    let erank = 0; if (tot > 1e-9) { let H = 0; for (const v of sv) { const p = v / tot; if (p > 0) H -= p * DM.log(p); } erank = DM.exp(H); }
    /* ridge probe on the normalized embeddings: train on the first nProbe, test on the rest */
    const np = CFG.nProbe, d = E + 1, FtF = new Float64Array(d * d), FtY = new Float64Array(d * NCLS);
    for (let s = 0; s < np; s++) { const f = [...Zn.subarray(s * E, s * E + E), 1]; for (let i = 0; i < d; i++) { for (let j = 0; j < d; j++) FtF[i * d + j] += f[i] * f[j]; FtY[i * NCLS + w.ev.Y[s]] += f[i]; } }
    for (let i = 0; i < E; i++) FtF[i * d + i] += CFG.probeL2;
    const Wr = solve(FtF, FtY, d, NCLS);
    let ok = 0;
    for (let s = np; s < n; s++) { let best = -1e300, bi = 0; for (let c = 0; c < NCLS; c++) { let a = Wr[E * NCLS + c]; for (let i = 0; i < E; i++) a += Zn[s * E + i] * Wr[i * NCLS + c]; if (a > best) { best = a; bi = c; } } if (bi === w.ev.Y[s]) ok++; }
    return { sd, meanSd: sd.reduce((a, b) => a + b, 0) / E, sv, erank, acc: ok / (n - np) };
  }
  return { CFG, METHODS, makeJob, step, evaluate, E, NCLS, probeFeat, embed: (net, w) => enc(net, w.EX, CFG.nEval).Z };
})();

/* ================= collapse lab: user interface ================= */
const NAMES = ["Plain MSE", "+ stop-gradient", "SimSiam", "BYOL", "VICReg"];
const SHORT = ["plain", "stop-grad", "SimSiam", "BYOL", "VICReg"];
const VARS = ["--bad", "--hot", "--accent", "--w3", "--good"];
/* ranges over seeds 1–5 at 1,500 steps, measured in Node with this exact code */
const BANDS = {
  acc: [[13.7, 27.7], [18.0, 32.0], [58.2, 70.7], [64.1, 86.3], [77.3, 97.7]],
  sd: [[0.010, 0.019], [0.014, 0.023], [0.158, 0.190], [0.132, 0.201], [0.306, 0.341]],
  er: [[5.52, 6.27], [5.52, 6.28], [5.41, 6.01], [5.74, 6.49], [7.23, 7.96]]
};
const Lab = (function () {
  let seed = 1, sel = 2, view = 0, job = null, queue = [], raf = 0, frameN = 0;
  const results = {};            /* results[seed][method] = { snaps, losses, sec } */
  const cur = () => results[seed] || (results[seed] = {});
  function start(m) { job = { m, t0: performance.now(), j: CL.makeJob(CL.METHODS[m], seed) }; job.seed = seed; }
  function finish() {
    const r = (results[job.seed] = results[job.seed] || {});
    r[job.m] = { snaps: job.j.snaps, losses: job.j.losses, sec: (performance.now() - job.t0) / 1000 };
    job = null;
    if (queue.length) start(queue.shift());
  }
  function frame() {
    const t0 = performance.now();
    if (job) { while (job.j.s < job.j.steps && performance.now() - t0 < 14) CL.step(job.j); if (job.j.s >= job.j.steps) finish(); }
    if (!job || ++frameN % 3 === 0) render();
    if (job) raf = requestAnimationFrame(frame); else { raf = 0; buttons(false); render(); }
  }
  function run(list) { if (job) return; queue = list.slice(); start(queue.shift()); buttons(true); render(); raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; job = null; queue = []; buttons(false); }
  function buttons(busy) { const a = $("#n113Run"), b = $("#n113All"); if (!a) return; a.disabled = busy; b.disabled = busy; a.textContent = busy ? "Training…" : "Train selected"; }

  /* the snapshots of a method for the shown seed, including the one being trained */
  function series(m) {
    if (job && job.m === m && job.seed === seed) return { snaps: job.j.snaps, losses: job.j.losses, live: true };
    return cur()[m] || null;
  }
  function axes(svg, x0, x1, y0, y1, title) {
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: css("--ink") }, title);
    svgEl("line", { x1: x0, x2: x1, y1: y1, y2: y1, stroke: css("--line") }, svg);
    svgEl("line", { x1: x0, x2: x0, y1: y0, y2: y1, stroke: css("--line") }, svg);
  }
  function renderCurves() {
    const svg = $("#n113Curve"); if (!svg) return; svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), x0 = 50, x1 = 336, y0 = 24, y1 = 200, S = CL.CFG.steps;
    const X = (s) => x0 + (s / S) * (x1 - x0);
    let Y, ticks, title, val;
    if (view === 0) { const lo = Math.log10(0.003), hi = Math.log10(0.6); Y = (v) => y1 - (Math.log10(Math.max(0.003, Math.min(0.6, v))) - lo) / (hi - lo) * (y1 - y0);
      ticks = [[0.003, "0.003"], [0.01, "0.01"], [0.03, "0.03"], [0.1, "0.1"], [0.3, "0.3"]]; title = "std of normalized embedding (log)"; val = (sn) => sn.meanSd; }
    else if (view === 1) { Y = (v) => y1 - v / 100 * (y1 - y0); ticks = [0, 25, 50, 75, 100].map(v => [v, v + "%"]); title = "linear-probe accuracy, 16 classes"; val = (sn) => 100 * sn.acc; }
    else { const lo = -4, hi = 1; Y = (v) => y1 - (Math.log10(Math.max(1e-4, Math.min(10, v))) - lo) / (hi - lo) * (y1 - y0);
      ticks = [[1e-4, "0.0001"], [1e-3, "0.001"], [1e-2, "0.01"], [0.1, "0.1"], [1, "1"], [10, "10"]]; title = "training loss (log)"; val = null; }
    axes(svg, x0, x1, y0, y1, title + " · seed " + seed);
    ticks.forEach(([v, s]) => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, s); });
    [0, 500, 1000, 1500].forEach(s => txt(svg, { x: X(s), y: y1 + 14, "text-anchor": "middle", "font-size": 10.5, fill: mu }, s.toLocaleString("en-US")));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", "font-size": 10.5, fill: mu }, "training step");
    if (view === 0) { const r = 1 / Math.sqrt(CL.E); svgEl("line", { x1: x0, x2: x1, y1: Y(r), y2: Y(r), stroke: mu, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: x1, y: Y(r) - 4, "text-anchor": "end", "font-size": 10, fill: mu }, "1/√8 = 0.354 (spread evenly)"); }
    if (view === 1) { const c = 100 / CL.NCLS; svgEl("line", { x1: x0, x2: x1, y1: Y(c), y2: Y(c), stroke: mu, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: x1, y: Y(c) - 4, "text-anchor": "end", "font-size": 10, fill: mu }, "chance 6.25%"); }
    for (let m = 0; m < 5; m++) {
      const r = series(m); if (!r) continue;
      let pts;
      if (val) pts = r.snaps.map(sn => [X(sn.s), Y(val(sn))]);
      else { if (m === 4) continue; pts = []; const L = r.losses; for (let s = 10; s <= L.length; s += 10) { let a = 0; for (let k = s - 10; k < s; k++) a += L[k]; pts.push([X(s), Y(a / 10)]); } }
      if (pts.length > 1) svgEl("path", { d: pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), fill: "none", stroke: css(VARS[m]), "stroke-width": m === sel ? 2.6 : 1.6 }, svg);
    }
    if (view === 2) txt(svg, { x: x0 + 6, y: y0 + 10, "font-size": 10, fill: mu }, "VICReg's loss has other units and is not drawn");
  }
  function renderSpectrum() {
    const svg = $("#n113Spec"); if (!svg) return; svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), x0 = 50, x1 = 348, y0 = 24, y1 = 200, lo = -4, hi = 0;
    const X = (k) => x0 + 14 + k * (x1 - x0 - 28) / (CL.E - 1);
    const Y = (v) => y1 - (Math.log10(Math.max(1e-4, Math.min(1, v))) - lo) / (hi - lo) * (y1 - y0);
    axes(svg, x0, x1, y0, y1, "singular values of the embeddings (log scale)");
    [[1e-4, "0.0001"], [1e-3, "0.001"], [1e-2, "0.01"], [0.1, "0.1"], [1, "1"]].forEach(([v, s]) => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, s); });
    for (let k = 0; k < CL.E; k++) txt(svg, { x: X(k), y: y1 + 14, "text-anchor": "middle", "font-size": 10.5, fill: mu }, String(k + 1));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", "font-size": 10.5, fill: mu }, "rank of the singular value");
    for (let m = 0; m < 5; m++) {
      const r = series(m); if (!r) continue; const sv = r.snaps[r.snaps.length - 1].sv;
      const pts = sv.map((v, k) => [X(k), Y(v)]);
      svgEl("path", { d: pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), fill: "none", stroke: css(VARS[m]), "stroke-width": m === sel ? 2.6 : 1.6 }, svg);
      pts.forEach(p => svgEl("circle", { cx: p[0], cy: p[1], r: m === sel ? 3.2 : 2.2, fill: css(VARS[m]) }, svg));
    }
  }
  function renderBars() {
    const svg = $("#n113Bars"); if (!svg) return; svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), x0 = 50, x1 = 348, y0 = 24, y1 = 150, hi = 0.6;
    const r = series(sel), Y = (v) => y1 - Math.min(hi, v) / hi * (y1 - y0), bw = (x1 - x0) / CL.E;
    axes(svg, x0, x1, y0, y1, `std of each embedding dimension · ${NAMES[sel]}`);
    [0, 0.2, 0.4, 0.6].forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, v.toFixed(1)); });
    const ref = 1 / Math.sqrt(CL.E); svgEl("line", { x1: x0, x2: x1, y1: Y(ref), y2: Y(ref), stroke: mu, "stroke-dasharray": "4 3" }, svg);
    if (!r) { txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", "font-size": 12, fill: mu }, "not trained yet for this seed"); return; }
    const sd = r.snaps[r.snaps.length - 1].sd;
    sd.forEach((v, k) => { svgEl("rect", { x: x0 + k * bw + 4, y: Y(v), width: bw - 8, height: Math.max(1, y1 - Y(v)), fill: css(VARS[sel]), opacity: 0.85 }, svg);
      txt(svg, { x: x0 + k * bw + bw / 2, y: y1 + 14, "text-anchor": "middle", "font-size": 10.5, fill: mu }, String(k + 1)); });
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", "font-size": 10.5, fill: mu }, (r.live ? "live · " : "") + "dimension of the normalized embedding");
  }
  function renderRes() {
    const st = $("#n113Stat");
    if (job) st.textContent = `Training ${NAMES[job.m]} (seed ${job.seed}): step ${job.j.s} of ${job.j.steps}, ${((performance.now() - job.t0) / 1000).toFixed(1)} s` + (queue.length ? ` · then ${queue.map(m => SHORT[m]).join(", ")}` : "");
    else { const done = Object.keys(cur()).length; st.textContent = done ? `Seed ${seed}: ${done} of 5 objectives trained. Times: ${Object.keys(cur()).map(m => SHORT[m] + " " + cur()[m].sec.toFixed(1) + " s").join(", ")}.` : `Seed ${seed}: not trained yet. Press "Train all five" (each objective takes a few seconds).`; }
    $("#n113Res").innerHTML = resCells(NAMES.map((nm, m) => {
      const r = cur()[m]; const b = `seeds 1–5: ${BANDS.acc[m][0].toFixed(1)}–${BANDS.acc[m][1].toFixed(1)}%, std ${BANDS.sd[m][0].toFixed(3)}–${BANDS.sd[m][1].toFixed(3)}`;
      if (!r) return [nm, "–", b];
      const f = r.snaps[r.snaps.length - 1];
      return [nm, `${(100 * f.acc).toFixed(1)}%`, `probe · std ${f.meanSd.toFixed(3)} · eff. rank ${f.erank.toFixed(2)} · loss ${r.losses[r.losses.length - 1].toPrecision(2)}<br>${b}`];
    }));
  }
  function legend() { $("#n113Leg").innerHTML = NAMES.map((nm, m) => `<span class="rs-key"><i style="border-top:3px solid ${css(VARS[m])}"></i>${nm}</span>`).join(""); }
  function render() { renderCurves(); renderSpectrum(); renderBars(); renderRes(); }
  function init() {
    segInit("n113Seed", seed, v => { seed = v; render(); });
    segInit("n113M", sel, v => { sel = v; render(); });
    segInit("n113V", view, v => { view = v; render(); });
    $("#n113Run").addEventListener("click", () => run([sel]));
    $("#n113All").addEventListener("click", () => run([0, 1, 2, 3, 4].filter(m => !cur()[m])));
    Course.onCleanup(stop);
    legend(); render();
  }
  return { init, render: () => { legend(); render(); }, results, run: (l) => run(l), busy: () => !!job };
})();

/* ================= DINO: centering and sharpening ================= */
const Dino = (function () {
  const K = 8, N = 8;
  /* illustrative cosine-scale logits: image i prefers output i; output 1 can get a bias shared by all images */
  const BASE = []; for (let i = 0; i < N; i++) { const r = []; for (let k = 0; k < K; k++) r.push(k === i ? 0.9 : 0.3 + 0.15 * (((3 * i + 5 * k) % 7) / 6)); BASE.push(r); }
  let bias = 0.8, tau = 0.04, center = 0;
  const ent = (p) => { let h = 0; for (const v of p) if (v > 1e-300) h -= v * Math.log(v); return h; };
  function compute() {
    const g = BASE.map(r => r.map((v, k) => v + (k === 0 ? bias : 0)));
    const c = new Array(K).fill(0); g.forEach(r => r.forEach((v, k) => c[k] += v / N));
    const P = g.map(r => { const z = r.map((v, k) => (v - (center ? c[k] : 0)) / tau), mx = Math.max(...z), e = z.map(v => Math.exp(v - mx)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); });
    const mean = new Array(K).fill(0); P.forEach(p => p.forEach((v, k) => mean[k] += v / N));
    const Hm = ent(mean), Hi = P.reduce((a, p) => a + ent(p), 0) / N;
    return { P, mean, Hm, Hi, c };
  }
  function render() {
    const svg = $("#n113Dino"); if (!svg) return; svg.innerHTML = "";
    const R = compute(), ink = css("--ink"), mu = css("--muted"), surf = rgbOf("--surface"), acc = rgbOf("--accent"), cw = 34, ch = 22, x0 = 96, y0 = 34;
    const col = (v) => { const m = mix(surf, acc, Math.pow(v, 0.6)); return `rgb(${m[0]},${m[1]},${m[2]})`; };
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, `teacher outputs softmax((g − c)/τ), τ = ${tau.toFixed(3)}, centering ${center ? "on" : "off"}`);
    for (let k = 0; k < K; k++) txt(svg, { x: x0 + k * cw + cw / 2, y: y0 - 6, "text-anchor": "middle", "font-size": 10.5, fill: mu }, "d" + (k + 1));
    R.P.forEach((p, i) => { txt(svg, { x: x0 - 8, y: y0 + i * ch + 15, "text-anchor": "end", "font-size": 11, fill: mu }, "image " + (i + 1));
      p.forEach((v, k) => { svgEl("rect", { x: x0 + k * cw + 1, y: y0 + i * ch + 1, width: cw - 2, height: ch - 2, rx: 3, fill: col(v), stroke: css("--line"), "stroke-width": 0.5 }, svg);
        if (v >= 0.1) txt(svg, { x: x0 + k * cw + cw / 2, y: y0 + i * ch + 15, "text-anchor": "middle", "font-size": 10, fill: v > 0.55 ? css("--surface") : ink }, v.toFixed(2)); }); });
    const yb = y0 + N * ch + 14;
    txt(svg, { x: x0 - 8, y: yb + 15, "text-anchor": "end", "font-size": 11, fill: ink }, "batch mean");
    R.mean.forEach((v, k) => { svgEl("rect", { x: x0 + k * cw + 1, y: yb + 1, width: cw - 2, height: ch - 2, rx: 3, fill: col(v), stroke: css("--ink"), "stroke-width": 0.8 }, svg);
      txt(svg, { x: x0 + k * cw + cw / 2, y: yb + 15, "text-anchor": "middle", "font-size": 10, fill: v > 0.55 ? css("--surface") : ink }, v.toFixed(2)); });
    /* entropy bars */
    const bx = x0 + K * cw + 22, bw = 120, lnK = Math.log(K);
    const bar = (y, h, label, c) => { txt(svg, { x: bx, y: y - 4, "font-size": 11, fill: ink }, label);
      svgEl("rect", { x: bx, y, width: bw, height: 12, fill: css("--sunk") }, svg); svgEl("rect", { x: bx, y, width: bw * h / lnK, height: 12, fill: css(c) }, svg);
      txt(svg, { x: bx, y: y + 25, "font-size": 10.5, fill: mu }, `${h.toFixed(2)} of ln 8 = ${lnK.toFixed(2)} nats`); };
    bar(y0 + 14, R.Hm, "H(batch mean)", "--good"); bar(y0 + 74, R.Hi, "mean H(per image)", "--hot");
    let v, cls;
    if (R.Hm < 0.35 * lnK) { v = "Collapse: one dimension dominates every image."; cls = "--bad"; }
    else if (R.Hi > 0.8 * lnK) { v = "Collapse: every image gets a near-uniform output."; cls = "--bad"; }
    else if (R.Hi < 0.35 * lnK && R.Hm > 0.75 * lnK) { v = "Healthy: sharp per image, spread over the batch."; cls = "--good"; }
    else { v = "In between: neither collapsed nor clearly healthy."; cls = "--hot"; }
    $("#n113DinoOut").innerHTML = `<span style="color:${css(cls)}">${v}</span> H(mean) = ${R.Hm.toFixed(2)}, mean H = ${R.Hi.toFixed(2)} nats; center on d1 = ${R.c[0].toFixed(2)}.`;
  }
  function init() {
    const b = $("#n113DB"), t = $("#n113DT");
    b.addEventListener("input", () => { bias = +b.value; $("#n113DBo").textContent = bias.toFixed(2); render(); });
    t.addEventListener("input", () => { tau = Math.pow(10, +t.value); $("#n113DTo").textContent = tau.toFixed(3); render(); });
    segInit("n113DC", center, v => { center = v; render(); });
    b.value = bias; t.value = Math.log10(tau); $("#n113DBo").textContent = bias.toFixed(2); $("#n113DTo").textContent = tau.toFixed(3);
    render();
  }
  return { init, render, compute, set: (o) => { if ("bias" in o) bias = o.bias; if ("tau" in o) tau = o.tau; if ("center" in o) center = o.center; } };
})();

/* ================= Sinkhorn-Knopp step-through ================= */
const Sk = (function () {
  const S = [[0.90, 0.60, 0.10], [0.80, 0.70, 0.20], [0.70, 0.20, 0.50], [0.85, 0.30, 0.60], [0.60, 0.50, 0.40], [0.75, 0.10, 0.30]];
  const B = S.length, K = S[0].length;
  let eps = 0.05, t = 0, Q = null;
  function reset() { const E = S.map(r => r.map(v => Math.exp(v / eps))); const tot = E.flat().reduce((a, b) => a + b, 0); Q = E.map(r => r.map(v => v / tot)); t = 0; }
  function half() {
    if (t % 2 === 0) { for (let k = 0; k < K; k++) { let s = 0; for (let b = 0; b < B; b++) s += Q[b][k]; for (let b = 0; b < B; b++) Q[b][k] *= (1 / K) / s; } }
    else { for (let b = 0; b < B; b++) { const s = Q[b].reduce((a, c) => a + c, 0); for (let k = 0; k < K; k++) Q[b][k] *= (1 / B) / s; } }
    t++;
  }
  function render() {
    const svg = $("#n113Sk"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), surf = rgbOf("--surface"), acc = rgbOf("--accent"), cw = 66, ch = 26, x0 = 70, y0 = 40, xs = 236;
    const col = (v) => { const m = mix(surf, acc, Math.min(1, v)); return `rgb(${m[0]},${m[1]},${m[2]})`; };
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, `scores (cosine)`);
    txt(svg, { x: xs, y: 14, "font-size": 12, fill: ink }, `codes × B (rows should sum to 1)`);
    for (let k = 0; k < K; k++) { txt(svg, { x: x0 - 40 + k * 44 + 22, y: y0 - 8, "text-anchor": "middle", "font-size": 10.5, fill: mu }, "p" + (k + 1)); txt(svg, { x: xs + k * cw + cw / 2, y: y0 - 8, "text-anchor": "middle", "font-size": 10.5, fill: mu }, "p" + (k + 1)); }
    const greedy = new Array(K).fill(0), soft = new Array(K).fill(0);
    S.forEach((r, b) => {
      const am = r.indexOf(Math.max(...r)); greedy[am]++;
      txt(svg, { x: 4, y: y0 + b * ch + 17, "font-size": 11, fill: mu }, "x" + (b + 1));
      r.forEach((v, k) => txt(svg, { x: x0 - 40 + k * 44 + 22, y: y0 + b * ch + 17, "text-anchor": "middle", "font-size": 11, fill: k === am ? ink : mu, "font-weight": k === am ? 700 : 400 }, v.toFixed(2)));
      const q = Q[b].map(v => v * B), qa = q.indexOf(Math.max(...q)); soft[qa]++;
      q.forEach((v, k) => { svgEl("rect", { x: xs + k * cw + 1, y: y0 + b * ch + 1, width: cw - 2, height: ch - 2, rx: 3, fill: col(v), stroke: k === qa ? css("--ink") : css("--line"), "stroke-width": k === qa ? 1.4 : 0.5 }, svg);
        txt(svg, { x: xs + k * cw + cw / 2, y: y0 + b * ch + 17, "text-anchor": "middle", "font-size": 10.5, fill: v > 0.6 ? css("--surface") : ink }, v.toFixed(2)); });
      const rs = q.reduce((a, c) => a + c, 0);
      txt(svg, { x: xs + K * cw + 8, y: y0 + b * ch + 17, "font-size": 10.5, fill: Math.abs(rs - 1) < 0.01 ? css("--good") : css("--bad") }, "Σ " + rs.toFixed(2));
    });
    const yb = y0 + B * ch + 16;
    txt(svg, { x: xs - 8, y: yb + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, "Σ column");
    for (let k = 0; k < K; k++) { let s = 0; for (let b = 0; b < B; b++) s += Q[b][k] * B; txt(svg, { x: xs + k * cw + cw / 2, y: yb + 4, "text-anchor": "middle", "font-size": 10.5, fill: Math.abs(s - B / K) < 0.02 ? css("--good") : css("--bad") }, s.toFixed(2) + " / " + (B / K)); }
    txt(svg, { x: 4, y: yb + 30, "font-size": 10.5, fill: mu }, `argmax of scores: ${greedy.join(" · ")}`);
    txt(svg, { x: 4, y: yb + 48, "font-size": 10.5, fill: mu }, `argmax of codes: ${soft.join(" · ")}`);
    let rowErr = 0, colErr = 0;
    for (let b = 0; b < B; b++) rowErr = Math.max(rowErr, Math.abs(Q[b].reduce((a, c) => a + c, 0) * B - 1));
    for (let k = 0; k < K; k++) { let s = 0; for (let b = 0; b < B; b++) s += Q[b][k]; colErr = Math.max(colErr, Math.abs(s * K - 1)); }
    const what = t === 0 ? "start: exp(scores/ε), scaled to sum to 1" : (t % 2 === 1 ? "last half-step: rescaled each prototype column to 1/K" : "last half-step: rescaled each sample row to 1/B");
    $("#n113SkOut").textContent = `ε = ${eps} · ${Math.floor(t / 2)} full iteration${Math.floor(t / 2) === 1 ? "" : "s"} (${t} half-steps) · ${what} · largest error: rows ${(100 * rowErr).toFixed(1)}%, columns ${(100 * colErr).toFixed(1)}%.`;
  }
  function init() {
    segInit("n113SkE", eps, v => { eps = v; reset(); render(); });
    $("#n113SkStep").addEventListener("click", () => { half(); render(); });
    $("#n113SkRun").addEventListener("click", () => { reset(); for (let i = 0; i < 6; i++) half(); render(); });
    $("#n113SkReset").addEventListener("click", () => { reset(); render(); });
    reset(); render();
  }
  return { init, render, state: () => ({ Q: Q.map(r => r.slice()), t }), set: (e) => { eps = e; reset(); }, half: () => half() };
})();

/* ================= Barlow Twins, VICReg and SIGReg term calculator ================= */
const Rr = (function () {
  const N = 256, D = 4, M = 64;
  const g = gauss(rngU(4242)), U = [], NZ = [];
  for (let i = 0; i < N; i++) { const u = [], e = []; for (let j = 0; j < D; j++) { u.push(g()); e.push(g()); } U.push(u); NZ.push(e); }
  const gd = gauss(rngU(777)), DIRS = [];
  for (let m = 0; m < M; m++) { const a = []; let s = 0; for (let j = 0; j < D; j++) { const v = gd(); a.push(v); s += v * v; } s = Math.sqrt(s); DIRS.push(a.map(v => v / s)); }
  const PRE = [[1, 0, 0.3], [0.02, 0, 0.3], [1, 0.99, 0.3], [1, 0, 1.5]];
  let sc = 1, rho = 0, sig = 0.3;
  function embed() {
    const Z = [], Z2 = [];
    for (let i = 0; i < N; i++) { const u = U[i], z = [];
      for (let j = 0; j < D; j++) z.push(sc * (j === 0 ? u[0] : rho * u[0] + Math.sqrt(1 - rho * rho) * u[j]));
      Z.push(z); Z2.push(z.map((v, j) => v + sig * NZ[i][j])); }
    return { Z, Z2 };
  }
  function stats(Z) { const m = new Array(D).fill(0); Z.forEach(z => z.forEach((v, j) => m[j] += v / N));
    const C = []; for (let i = 0; i < D; i++) { C.push([]); for (let j = 0; j < D; j++) { let s = 0; for (const z of Z) s += (z[i] - m[i]) * (z[j] - m[j]); C[i].push(s / (N - 1)); } } return { m, C }; }
  /* Epps–Pulley statistic of one 1-D sample against N(0, 1): N ∫ |φ̂(t) − e^{−t²/2}|² e^{−t²/2} dt, trapezoid on 17 knots in [−5, 5] */
  function ep(x) { const T = 17, h = 10 / (T - 1); let I = 0;
    for (let q = 0; q < T; q++) { const t = -5 + q * h; let c = 0, s = 0; for (const v of x) { c += Math.cos(t * v); s += Math.sin(t * v); } c /= x.length; s /= x.length;
      const f = Math.exp(-t * t / 2), err = (c - f) * (c - f) + s * s; I += (q === 0 || q === T - 1 ? 0.5 : 1) * err * f * h; }
    return x.length * I; }
  function compute() {
    const { Z, Z2 } = embed(), A = stats(Z), B = stats(Z2);
    /* Barlow Twins: cross-correlation of batch-standardized embeddings */
    const sa = A.C.map((r, j) => Math.sqrt(r[j] + 1e-8)), sb = B.C.map((r, j) => Math.sqrt(r[j] + 1e-8));
    const CC = []; for (let i = 0; i < D; i++) { CC.push([]); for (let j = 0; j < D; j++) { let s = 0; for (let n = 0; n < N; n++) s += (Z[n][i] - A.m[i]) / sa[i] * (Z2[n][j] - B.m[j]) / sb[j]; CC[i].push(s / N); } }
    let on = 0, off = 0; for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) { if (i === j) on += (1 - CC[i][j]) ** 2; else off += CC[i][j] ** 2; }
    /* VICReg */
    let inv = 0; for (let n = 0; n < N; n++) for (let j = 0; j < D; j++) inv += (Z[n][j] - Z2[n][j]) ** 2 / N;
    const vt = (S) => { let v = 0; for (let j = 0; j < D; j++) v += Math.max(0, 1 - Math.sqrt(S.C[j][j] + 1e-4)) / D; return v; };
    const ct = (S) => { let c = 0; for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) if (i !== j) c += S.C[i][j] ** 2 / D; return c; };
    const v = vt(A) + vt(B), c = ct(A) + ct(B);
    /* SIGReg on branch 1: mean Epps–Pulley statistic over M fixed random directions */
    let sg = 0; for (const a of DIRS) sg += ep(Z.map(z => z[0] * a[0] + z[1] * a[1] + z[2] * a[2] + z[3] * a[3])) / M;
    return { CC, on, off, bt: on + 0.005 * off, inv, v, c, vic: 25 * inv + 25 * v + c, sg, sd: A.C.map((r, j) => Math.sqrt(r[j])) };
  }
  function render() {
    const svg = $("#n113Rr"); if (!svg) return; svg.innerHTML = "";
    const R = compute(), ink = css("--ink"), mu = css("--muted"), surf = rgbOf("--surface"), pos = rgbOf("--accent"), neg = rgbOf("--hot"), cw = 44, x0 = 70, y0 = 40;
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, "Cross-correlation C (view 1 × view 2)");
    for (let i = 0; i < D; i++) { txt(svg, { x: x0 + i * cw + cw / 2, y: y0 - 8, "text-anchor": "middle", "font-size": 10.5, fill: mu }, "z'" + (i + 1)); txt(svg, { x: x0 - 8, y: y0 + i * cw + cw / 2 + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, "z" + (i + 1));
      for (let j = 0; j < D; j++) { const v = R.CC[i][j], m = mix(surf, v >= 0 ? pos : neg, Math.min(1, Math.abs(v)));
        svgEl("rect", { x: x0 + j * cw + 1, y: y0 + i * cw + 1, width: cw - 2, height: cw - 2, rx: 3, fill: `rgb(${m[0]},${m[1]},${m[2]})`, stroke: i === j ? css("--ink") : css("--line"), "stroke-width": i === j ? 1.2 : 0.5 }, svg);
        txt(svg, { x: x0 + j * cw + cw / 2, y: y0 + i * cw + cw / 2 + 4, "text-anchor": "middle", "font-size": 11, fill: Math.abs(v) > 0.6 ? css("--surface") : ink }, v.toFixed(2)); } }
    txt(svg, { x: x0, y: y0 + D * cw + 18, "font-size": 10.5, fill: mu }, "target: 1 on the diagonal, 0 elsewhere");
    const tx = 12, ty = y0 + D * cw + 48, rows = [
      ["Barlow Twins", null], ["invariance Σ(1 − Cᵢᵢ)²", R.on], ["redundancy Σ Cᵢⱼ² (i ≠ j)", R.off], ["total, λ = 0.005", R.bt],
      ["VICReg", null], ["invariance s (MSE)", R.inv], ["variance v + v′", R.v], ["covariance c + c′", R.c], ["total 25s + 25v + c", R.vic],
      ["SIGReg (view 1)", null], ["mean Epps–Pulley, 64 slices", R.sg]];
    rows.forEach(([k, v], i) => { const y = ty + i * 18;
      txt(svg, { x: tx, y, "font-size": v === null ? 11.5 : 11, fill: v === null ? ink : mu, "font-weight": v === null ? 700 : 400 }, k);
      if (v !== null) txt(svg, { x: 330, y, "text-anchor": "end", "font-size": 11, fill: ink }, v >= 100 ? v.toFixed(0) : v.toFixed(3)); });
    $("#n113RrOut").textContent = `std per dimension (view 1): ${R.sd.map(v => v.toFixed(2)).join(", ")} · ${N} samples, ${D} dimensions.`;
  }
  function init() {
    const s = $("#n113RS"), r = $("#n113RP"), n = $("#n113RN");
    const sync = () => { s.value = Math.log10(sc); r.value = rho; n.value = sig; $("#n113RSo").textContent = sc.toFixed(2); $("#n113RPo").textContent = rho.toFixed(2); $("#n113RNo").textContent = sig.toFixed(2); };
    s.addEventListener("input", () => { sc = Math.pow(10, +s.value); sync(); render(); });
    r.addEventListener("input", () => { rho = +r.value; sync(); render(); });
    n.addEventListener("input", () => { sig = +n.value; sync(); render(); });
    segInit("n113RPre", 0, v => { [sc, rho, sig] = PRE[v]; sync(); render(); });
    sync(); render();
  }
  return { init, render, compute, set: (a, b, c) => { sc = a; rho = b; sig = c; } };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Why does a Siamese network trained only with MSE between two views collapse?", "A constant encoder gives zero loss for every pair, a global minimum, and shrinking all outputs lowers the loss for every pair at once. Nothing in the loss rewards different images for having different embeddings."],
  ["Complete against dimensional collapse", "Complete: all embeddings become one point (std of normalized outputs → 0, probe at chance). Dimensional: embeddings vary only in a low-dimensional subspace (some singular values ≈ 0); features survive but waste capacity."],
  ["DeepCluster's two trivial solutions and fixes", "Empty clusters: reseed from a perturbed copy of a non-empty centroid and split its points. Trivial parametrization (few huge clusters): sample images uniformly over clusters (inverse-size weighting)."],
  ["SwAV in one line", "Online clustering: Sinkhorn-Knopp (3 iterations, ε = 0.05) gives balanced soft codes over 3,000 prototypes per batch; each view predicts the other view's code (swapped prediction, τ = 0.1). 75.3% R50 with multi-crop 2 × 224 + 6 × 96."],
  ["BYOL's parts and the two ablations that collapse", "Online encoder + projector + predictor; target = EMA of online (τ 0.996 → 1); loss 2 − 2cos with stop-gradient on the target. Remove the predictor or set τ = 0: collapse (0.3% for τ = 0). 74.3% R50."],
  ["SimSiam's key result", "Shared encoder, predictor, stop-gradient; no EMA, no negatives, batch 256. Without stop-gradient or without the predictor: 0.1%. With both: 68.1% at 100 epochs, 71.3% at 800."],
  ["Why stop-gradient without a predictor does nothing", "For a symmetric loss D(z₁, sg z₂) + D(z₂, sg z₁), the summed gradient equals half the full gradient of D(z₁, z₂): same direction, half the step. The predictor breaks the symmetry."],
  ["Did BYOL need batch norm as hidden negatives?", "No. Without any normalization it collapsed (0.1%), but group norm + weight standardization, which use no batch statistics, reached 73.9% against 74.3%. BN mainly helps initialization and dynamics."],
  ["DINO: centering and sharpening", "Centering (subtract an EMA of the batch-mean teacher logits, m = 0.9) stops one dimension dominating but pushes toward uniform. Sharpening (τ_t 0.04 → 0.07, student 0.1) stops uniform but allows one dimension. Together: stable."],
  ["DINO's loss decomposition", "H(P_t, P_s) = h(P_t) + KL(P_t ‖ P_s). In both collapses KL → 0; teacher entropy → 0 (one dimension) or → ln K (uniform)."],
  ["Barlow Twins and VICReg losses", "BT: Σ(1 − Cᵢᵢ)² + λΣ Cᵢⱼ², C = batch cross-correlation, λ = 0.005. VICReg: 25·MSE + 25·Σ hinge(1 − std) + 1·Σ off-diagonal cov² per branch. Both 73.2% R50; both push toward whitened embeddings."],
  ["SIGReg and RankMe", "SIGReg (LeJEPA, 2025): random 1-D projections of the embeddings tested against N(0, 1) with Epps–Pulley; Cramér–Wold justifies slices. RankMe: exp(entropy of normalized singular values); tracks probe accuracy without labels."]
];

/* ================= quiz ================= */
const QS = [
  { id: "const", type: "single", diff: 1,
    stem: "<p>A Siamese encoder is trained to minimize ‖f(x₁) − f(x₂)‖² between two augmented views of each image, nothing else. Why does it collapse?</p>",
    options: [
      ["The augmentations are too strong to match", "Strength changes how hard matching is, not whether a trivial solution exists; a constant output matches any two views."],
      ["A constant output gives zero loss for every pair, and shrinking the output lowers the loss of every pair at once", "Correct. The constant map is a global minimum (M1), and nothing rewards different images for differing."],
      ["MSE has no gradient at the optimum", "Every smooth loss has zero gradient at its optimum; the problem is which optimum is reached."],
      ["The two views share weights", "Sharing weights is standard and fine with an anti-collapse term (VICReg even works without it)."]
    ], correct: [1],
    explain: "<p>Normalizing the outputs does not help either: 2 − 2cos is zero when every embedding points the same way.</p>" },
  { id: "ema", type: "numeric", diff: 1,
    stem: "<p>BYOL's target is an EMA of the online weights with τ = 0.996. Over roughly how many recent steps does it average (the window 1/(1 − τ))?</p>",
    answer: 250, tol: 1, unit: "steps",
    mistakes: { 0.004: "That is 1 − τ, the weight of the newest step, not the window.", 996: "That would be τ × 1,000; the window is 1/(1 − τ).", 1000: "That is the window for τ = 0.999." },
    explain: "<p>1/(1 − 0.996) = 250 steps. BYOL raises τ toward 1 along a cosine, so the window grows late in training (lesson 4.2 on weight EMAs).</p>" },
  { id: "dimc", type: "single", diff: 1,
    stem: "<p>Which observation indicates <i>dimensional</i> collapse rather than complete collapse?</p>",
    options: [
      ["The std of the normalized embeddings is near 0", "That is complete collapse: all embeddings point the same way."],
      ["The linear probe is at chance level", "Chance-level probes come with complete collapse; dimensional collapse usually leaves useful features."],
      ["Each dimension has a healthy std, but many singular values of the embedding matrix are near zero", "Correct. The embeddings vary, but only in a low-dimensional subspace; per-dimension statistics miss it."],
      ["The training loss is close to zero", "A near-zero loss is a warning sign for complete collapse, and says nothing about the spectrum."]
    ], correct: [2],
    explain: "<p>Embeddings on a line t·(1, 1, 1)/√3 have non-zero std in every coordinate and a covariance of rank 1. Look at the sorted spectrum or the effective rank.</p>" },
  { id: "center", type: "single", diff: 1,
    stem: "<p>In DINO, what does centering the teacher's outputs do on its own, without sharpening?</p>",
    options: [
      ["It prevents both kinds of collapse", "The paper's figure 7: without sharpening the teacher entropy goes to ln K, a uniform collapse."],
      ["It stops one output dimension from dominating, but pushes the outputs toward uniform", "Correct. Subtracting the batch mean removes any dimension that wins for every image, which leaves flat outputs as the easy solution."],
      ["It makes each teacher output one-hot", "That is sharpening (a low temperature)."],
      ["It replaces the EMA teacher", "Without the momentum teacher DINO collapses (0.1%) even with centering."]
    ], correct: [1],
    explain: "<p>Sharpening has the opposite effect; the two together keep outputs sharp per image and spread over the batch. Try it in the DINO widget.</p>" },
  { id: "simsiamabl", type: "multi", diff: 2,
    stem: "<p>Which SimSiam variants fail (accuracy near chance) on ImageNet? Select all that apply.</p>",
    options: [
      ["Removing the stop-gradient", "Correct. 0.1%, and the std of the normalized output goes to 0."],
      ["Removing the predictor", "Correct. 0.1%: with a symmetric loss, stop-gradient alone just halves the gradient."],
      ["A fixed random predictor", "Correct. 1.5%: the predictor must be learned."],
      ["Batch size 64", "Wrong. 66.1%, against 68.1% at 256: SimSiam needs no large batch."],
      ["MLP heads without BN", "Wrong. 34.6%: much worse, but not collapsed."]
    ], correct: [0, 1, 2],
    explain: "<p>SimSiam's ablations isolate stop-gradient and a learned predictor as the essential parts; BN and batch size affect accuracy, not collapse.</p>" },
  { id: "detach", type: "code", diff: 2,
    stem: "<p>A SimSiam reimplementation collapses within the first epoch. What is the bug?</p><pre><code>z1, z2 = f(x1), f(x2)  # enc + proj\np1, p2 = h(z1), h(z2)  # predictor\ndef D(p, z):\n    c = F.cosine_similarity(p, z, dim=-1)\n    return -c.mean()\nloss = 0.5 * D(p1, z2) \\\n     + 0.5 * D(p2, z1)\nloss.backward()</code></pre>",
    options: [
      ["The loss should be positive", "A constant offset does not change the gradient."],
      ["z1 and z2 are not detached, so gradients flow through the targets: there is no stop-gradient", "Correct. Use D(p1, z2.detach()) and D(p2, z1.detach()); without it SimSiam collapses (0.1%)."],
      ["The predictor should be applied to both p and z", "The target branch has no predictor; the asymmetry is the point."],
      ["Cosine similarity needs normalized inputs first", "F.cosine_similarity normalizes internally."]
    ], correct: [1],
    explain: "<p>The code runs without error, so the bug shows only as a falling loss and a vanishing output std. Log the std of normalized outputs from the first steps.</p>" },
  { id: "pixels", type: "numeric", diff: 2,
    stem: "<p>Multi-crop goes from 2 × 224² views to 2 × 224² + 6 × 96². By what percentage does the number of pixels per image grow? (one decimal)</p>",
    answer: 55.1, tol: 0.2, unit: "%",
    mistakes: { 300: "That counts views (8 instead of 2), not pixels.", 18.4: "That is one 96² crop relative to one 224² crop.", 155.1: "That is the new total as a percentage of the old one; the question asks for the growth." },
    explain: "<p>2 × 50,176 = 100,352 pixels; 6 × 9,216 = 55,296 more; 55,296 / 100,352 = 55.1%. Four times as many views for about 1.55 times the pixels.</p>" },
  { id: "symsg", type: "single", diff: 2,
    stem: "<p>Why does SimSiam without a predictor collapse even though it keeps the stop-gradient?</p>",
    options: [
      ["Without a predictor the network has too few parameters", "The predictor is small; capacity is not the issue."],
      ["With a symmetric loss, the two stopped terms add up to half the full gradient of D(z₁, z₂), so training is the same as without stop-gradient", "Correct. Same direction, half the step; the predictor makes D(p₁, z₂) asymmetric and breaks the equivalence."],
      ["Without a predictor the EMA cannot be computed", "SimSiam has no EMA."],
      ["The cosine similarity becomes undefined", "It stays defined; the embeddings simply align."]
    ], correct: [1],
    explain: "<p>The lab shows it: the stop-gradient run follows the plain run toward collapse, a little slower.</p>" },
  { id: "byolorder", type: "order", diff: 2,
    stem: "<p>Put one BYOL training step in order.</p>",
    items: [
      "Make two augmented views of each image in the batch",
      "Online network: encoder, projector and predictor on both views",
      "Target network: encoder and projector on both views, with no gradient",
      "Symmetrized loss 2 − 2cos between each prediction and the other view's target",
      "Update the online weights with the optimizer (LARS)",
      "Update the target weights: ξ ← τξ + (1 − τ)θ"
    ],
    start: [3, 5, 1, 0, 4, 2],
    explain: "<p>The target is updated only after the online step, from the new online weights; it never receives gradients.</p>" },
  { id: "btscale", type: "single", diff: 3,
    stem: "<p>Why can a Barlow Twins model not lower its loss by shrinking all embeddings, the escape that makes plain MSE collapse?</p>",
    options: [
      ["Its λ is too small to matter", "λ weights the off-diagonal terms; the argument is about the diagonal."],
      ["C is a correlation over the batch, which is scale-free: shrinking every embedding uniformly leaves C, and so the loss, unchanged; exactly constant embeddings have zero variance, so their correlation is undefined, and with the ε of real implementations they give Cᵢᵢ = 0, the worst value", "Correct. Set the view noise to 0 in the calculator and move the scale slider: Cᵢᵢ stays 0.996 and the invariance term 0.000 from scale 3 down to 0.01."],
      ["It uses a predictor and stop-gradient", "It needs neither; adding both even hurt (61.3% against 71.4%)."],
      ["Weight decay is turned off", "Barlow Twins uses weight decay (1.5·10⁻⁶)."]
    ], correct: [1],
    explain: "<p>Standardizing over the batch removes scale from the objective, so the shrink that lowers plain MSE gives no gradient here. The term rises only when embeddings vary less across images than the two views differ (the calculator's weak-signal preset: 3.49 of 4); that is a weak signal, not a uniform shrink.</p>" },
  { id: "erank", type: "numeric", diff: 3,
    stem: "<p>An embedding matrix has singular values (2, 1, 1). What is its effective rank, exp(−Σ p log p) with p = σ / Σσ? (two decimals)</p>",
    answer: 2.83, tol: 0.01, unit: "",
    mistakes: { 3: "That is the number of non-zero singular values; effective rank also weighs how evenly they are spread.", 2: "Close, but the entropy of (0.5, 0.25, 0.25) is 1.04 nats, so the result is e^1.04.", 1.04: "That is the entropy; effective rank is its exponential." },
    explain: "<p>p = (0.5, 0.25, 0.25); H = 0.347 + 2 × 0.347 = 1.040 nats; e^1.040 = 2.83 = 2√2. RankMe uses this quantity to rank models without labels.</p>" },
  { id: "bnhyp", type: "single", diff: 3,
    stem: "<p>A blog post argued that BYOL works because batch norm leaks batch statistics and acts as implicit negatives. Which experiment answers this best, and what did it show?</p>",
    options: [
      ["Removing all normalization: BYOL collapsed, so the blog was right", "It did collapse (0.1%), but that cannot separate 'BN supplies negatives' from 'BN makes optimization work'."],
      ["Replacing BN with group norm plus weight standardization, which use no batch statistics: 73.9% against 74.3%", "Correct. Without any batch information BYOL nearly matches, so implicit negatives are not needed; BN mainly helps the dynamics."],
      ["Larger batches: BYOL improves with batch size, so it is contrastive", "BYOL is notably robust to batch size (72.5% at 4,096, 71.8% at 256)."],
      ["Shuffling BN across GPUs, as in MoCo", "That addresses a different leak, in contrastive learning (lesson 3.4)."]
    ], correct: [1],
    explain: "<p>Richemond et al. also reached 65.7% with a modified initialization and no normalization at all. Our lab has no normalization layers, and SimSiam and BYOL do not collapse there either.</p>" },
  { id: "dimterms", type: "multi", diff: 3,
    stem: "<p>Embeddings whose four dimensions are near-copies of one another (ρ = 0.99), each with unit variance and views that agree well. Which terms flag the problem? Select all that apply.</p>",
    options: [
      ["VICReg's variance term", "Wrong. Each dimension's std is about 0.93, so the hinge is almost zero (0.09)."],
      ["VICReg's covariance term", "Correct. The off-diagonal covariances are near 1; the term rises from 0.04 to 4.39."],
      ["Barlow Twins' off-diagonal (redundancy) sum", "Correct. Unweighted it goes from 0.09 to 10.5."],
      ["SIGReg", "Correct. Projections along most directions are far from N(0, 1) when the cloud is a line; it rises from 1.1 to 31.9."],
      ["Barlow Twins' diagonal (invariance) term", "Wrong. The views still agree, so Cᵢᵢ ≈ 0.95 and the term stays at 0.009."]
    ], correct: [1, 2, 3],
    explain: "<p>Per-dimension constraints miss dimensional collapse; terms that look at pairs of dimensions or at the joint distribution catch it.</p>" },
  { id: "dinotemp", type: "single", diff: 3,
    stem: "<p>You train DINO with a fixed teacher temperature of 0.08. The loss settles near ln K, the teacher entropy is ln K and the student–teacher KL is near zero. What happened, and what is the fix?</p>",
    options: [
      ["One dimension dominates; increase the center momentum", "One-dimension collapse gives teacher entropy 0, not ln K; and m = 0.999 itself collapsed in the paper."],
      ["Uniform collapse: the teacher's targets are too flat to carry information; start with a lower τ_t (0.04) and warm it up to 0.07", "Correct. The paper's fixed 0.08 collapsed (0.1% k-NN); the warm-up 0.04 → 0.07 gave 69.7%."],
      ["The student temperature is too low; raise it to 0.5", "The student is at 0.1; making it flatter does not sharpen the targets."],
      ["The EMA is too slow; use the student as the teacher", "A copy of the student as teacher collapses (0.1%)."]
    ], correct: [1],
    explain: "<p>H(P_t, P_s) = h(P_t) + KL: with h(P_t) = ln K and KL = 0, the targets are uniform for every image. Sharpening must win against centering.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "byolwhy", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "BYOL uses no negatives, yet it does not collapse. Explain the architecture, the ablations that show which parts matter, and the best current explanation of why collapse is avoided.",
    model: `<ul>
<li><b>Architecture:</b> online encoder + projector + predictor; target encoder + projector as an EMA of the online weights (τ 0.996 → 1); loss 2 − 2cos between the prediction and the other view's target, symmetrized, stop-gradient on the target.</li>
<li><b>Collapse is still a minimum:</b> a constant encoder gives zero loss; the question is why training does not go there.</li>
<li><b>Ablations:</b> no predictor or τ = 0 → collapse (0.3% for τ = 0); τ = 1 (frozen random target) 18.8%; 0.99 gives 72.5%. Robust to batch size (72.5 → 71.8 from 4,096 to 256).</li>
<li><b>BYOL's argument:</b> with an optimal predictor, the loss is the conditional variance of the target given the online features; a constant online output explains nothing, so moving toward collapse raises the loss. The EMA keeps the predictor near-optimal. A hypothesis, not a proof: the target follows the online network.</li>
<li><b>Dynamics (Tian et al.):</b> in a linear model the predictor aligns with the online output correlation matrix; useful directions grow, collapse is a fixed point avoided with the right weight decay, predictor learning rate and EMA. DirectPred sets the predictor by eigendecomposition and matches BYOL (72.4 against 72.5).</li>
<li><b>BN:</b> not implicit negatives; GN + WS reaches 73.9%.</li>
</ul>`,
    must: ["Predictor, EMA target and stop-gradient described correctly", "States collapse is still a minimum and the dynamics avoid it", "At least one ablation with numbers"],
    nice: ["Conditional-variance argument", "BN debate and the GN + WS result"],
    senior: ["Tian et al.'s eigenspace alignment and DirectPred", "Says clearly what is hypothesis and what is shown"],
    flags: ["Claims BYOL provably cannot collapse", "Says BYOL secretly uses negatives through BN as settled fact"],
    follow: ["Why does SimSiam work without the EMA?", "What would you log to catch a collapse early?", "Why does the predictor's learning rate matter?"] },
  { id: "dinomath", code: "M", label: "Derivation", diff: 3,
    prompt: "Write DINO's loss, decompose it into teacher entropy and KL, and use the decomposition to explain both collapse modes and why centering and sharpening are both needed.",
    model: `<ul>
<li><b>Loss:</b> P_t = softmax((g_t − c)/τ_t), P_s = softmax(g_s/τ_s); minimize H(P_t, P_s) = −Σ P_t log P_s over pairs of different views (teacher: global views only).</li>
<li><b>Decomposition:</b> H(P_t, P_s) = h(P_t) + KL(P_t ‖ P_s). The student controls only the KL.</li>
<li><b>Collapse:</b> KL → 0 when the targets do not depend on the image: one-hot on the same output (h(P_t) → 0) or uniform (h(P_t) → ln K).</li>
<li><b>Centering:</b> subtracts the EMA of batch-mean logits (m = 0.9): a dimension winning everywhere is cancelled, so the entropy of the batch-mean output stays high; alone it drifts to uniform.</li>
<li><b>Sharpening:</b> τ_t = 0.04 → 0.07 makes each target peaked, so the mean per-image entropy stays low; alone it lets one dimension win.</li>
<li><b>Healthy:</b> high h(mean P_t), low mean h(P_t); their difference is the mutual information between image and output. Evidence: τ_t = 0.08 fixed collapsed; m = 0.999 collapsed; figure 7.</li>
</ul>`,
    must: ["Correct decomposition with the KL term", "Both collapse modes with their teacher entropies", "What centering and sharpening each prevent"],
    nice: ["Mutual-information view (entropy of mean minus mean entropy)", "Temperature and momentum ablation numbers"],
    senior: ["Relates centering to Sinkhorn (DINO with SK: 76.0 against 76.1) and to batch statistics", "Explains the temperature warm-up"],
    flags: ["Confuses student and teacher temperatures", "Says centering alone prevents collapse"],
    follow: ["Why must the teacher be an EMA rather than the student?", "How would you monitor these quantities during training?", "Why does an MSE loss work worse here?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare SwAV, BYOL, DINO and VICReg: how each prevents collapse, what it depends on (batch size, schedules, architecture), and which you would choose for a new domain.",
    model: `<ul>
<li><b>SwAV:</b> balanced soft codes by Sinkhorn-Knopp (ε = 0.05, 3 iterations, 3,000 prototypes), swapped prediction; needs a queue for small batches; multi-crop. 75.3% R50.</li>
<li><b>BYOL:</b> predictor + EMA target + stop-gradient; robust to batch size; sensitive to τ, predictor and weight decay; collapse avoided by dynamics. 74.3%.</li>
<li><b>DINO:</b> EMA teacher, centering + sharpening, local-to-global multi-crop; temperature schedule matters; best with ViTs (77.0% ViT-S/16 linear, 74.5% k-NN) and emergent attention maps.</li>
<li><b>VICReg:</b> invariance + variance hinge + covariance penalty; anti-collapse in the loss; no shared weights needed; batch statistics per branch. 73.2%.</li>
<li><b>Common core:</b> all learn augmentation invariance; all except BYOL/SimSiam use batch-level statistics.</li>
<li><b>Choice:</b> for a new domain with modest compute, VICReg/Barlow Twins/SIGReg are easiest to debug; for best ViT features, the DINO line; check public backbones first.</li>
</ul>`,
    must: ["Correct mechanism for each", "Loss-based against dynamics-based distinction", "A justified choice"],
    nice: ["Batch-size and schedule sensitivities", "Multi-crop's role"],
    senior: ["Debuggability as a criterion", "Distributed batch statistics and all-reduce"],
    flags: ["Says all four use negatives", "No reasoning behind the choice"],
    follow: ["What does DINO do with Sinkhorn instead of centering?", "How would multi-crop change VICReg?", "When would you go back to contrastive learning?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team's SimSiam run on 500 k unlabeled retail shelf images shows the loss dropping to −0.99 within the first epoch, and k-NN accuracy on a small labelled set at chance. What is happening, how do you confirm it, and what do you check?",
    model: `<ul>
<li><b>Diagnosis:</b> complete collapse: the negative cosine near −1 means predictions match targets almost perfectly, for every image alike.</li>
<li><b>Confirm:</b> std of the L2-normalized outputs across a batch (healthy ≈ 1/√d; collapsed → 0); spectrum and effective rank of a held-out batch.</li>
<li><b>Check the code:</b> stop-gradient on the targets (detach); predictor present, trained, on one branch only; loss symmetrized correctly.</li>
<li><b>Check the dynamics:</b> predictor learning rate (SimSiam keeps it constant), weight decay not too strong, learning rate not too high, BN in the projector.</li>
<li><b>Check the data:</b> shelf images are similar; if augmentations barely change content, matching views is trivial; strengthen crops and colour, consider multi-crop.</li>
<li><b>Fallback:</b> switch to an objective with anti-collapse in the loss (VICReg) or start from DINOv2 features.</li>
</ul>`,
    must: ["Recognizes complete collapse from the loss value", "Names the std / spectrum check", "Checks the stop-gradient and the predictor"],
    nice: ["Predictor learning rate and weight decay", "Data similarity as a factor"],
    senior: ["Sets up monitoring to catch it in minutes", "Pragmatic fallback to a pretrained backbone or VICReg"],
    flags: ["Reads the low loss as success", "Tunes the learning rate only"],
    follow: ["What if the std is fine but k-NN is still poor?", "How would dimensional collapse look in the same logs?", "Would a larger batch help?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "You have 3 million unlabeled pathology tiles, 8 GPUs for two weeks, and a few thousand labelled tiles for evaluation. Design the self-supervised pretraining: method, augmentations, batch statistics across GPUs, monitoring and evaluation.",
    model: `<ul>
<li><b>Baseline first:</b> probe public backbones (DINOv2, a pathology foundation model) on the labelled tiles; pretrain only if there is a gap.</li>
<li><b>Method:</b> DINO-style self-distillation with multi-crop for ViT features, or VICReg/SIGReg for easier debugging; avoid contrastive negatives on look-alike tiles.</li>
<li><b>Augmentations:</b> crops, flips and rotations (orientation is arbitrary in tissue), stain/colour jitter if stain varies between sites; keep colour if the downstream task depends on it.</li>
<li><b>Distributed:</b> all-reduce DINO's center, SwAV's Sinkhorn inputs or VICReg's covariances across GPUs; per-GPU statistics at batch 32 are noisy.</li>
<li><b>Monitoring:</b> normalized std, effective rank, DINO teacher entropy and KL, k-NN on the labelled set every few hours.</li>
<li><b>Evaluation:</b> linear and k-NN probes, a dense task if needed, per-site splits to catch site shortcuts.</li>
</ul>`,
    must: ["A method choice with reasons", "Augmentations matched to the domain", "Monitoring for collapse"],
    nice: ["Batch statistics across GPUs", "Per-site evaluation splits"],
    senior: ["Starts from public backbones and justifies pretraining", "Budget arithmetic for the two weeks"],
    flags: ["No collapse monitoring", "Uses augmentations that remove diagnostic colour without thought"],
    follow: ["How would you pick hyperparameters without labels?", "How do you know the features are not learning the scanner?", "When would MAE (lesson 11.4) be the better choice?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m11-l03",
  setup() {
    Lab.init(); Dino.init(); Sk.init(); Rr.init();
    Course.onTheme(() => { Lab.render(); Dino.render(); Sk.render(); Rr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
