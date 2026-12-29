/* Lesson 15.5 · Learning on point clouds */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const bytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e3).toFixed(1) + " kB";
const macs = (m) => m >= 1e12 ? (m / 1e12).toFixed(2) + " T" : m >= 1e9 ? (m / 1e9).toFixed(1) + " G" : (m / 1e6).toFixed(1) + " M";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (typeof v === "string" && v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = String(v).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgbStr = (a, alpha) => `rgba(${a[0]},${a[1]},${a[2]},${alpha === undefined ? 1 : alpha})`;

/* The lab's training code: the same text was prototyped and measured in Node (seeds 1-5). */
/* lab core begin */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const PL = (function () {
  const NMAX = 64, NMIN = 24, NOISE = 0.04, NTR = 1000, NTE = 300, EPOCHS = 15, BS = 25, LR = 0.006;
  const H1 = 32, K = 32, H3 = 32, C = 4, MH1 = 64, MH2 = 32;
  const KEEP = [1, 0.75, 0.5, 0.25, 0.1];
  const CLASSES = ["circle", "square", "triangle", "cross"];
  /* a point at arc-length fraction t on the outline of each shape, unit size */
  function outline(c, t) {
    if (c === 0) { const a = 2 * Math.PI * t; return [Math.cos(a), Math.sin(a)]; }
    if (c === 1) { const s = 4 * t, k = Math.floor(s) % 4, f = s - Math.floor(s), q = 0.8; const P = [[-q, -q], [q, -q], [q, q], [-q, q], [-q, -q]]; return [P[k][0] + f * (P[k + 1][0] - P[k][0]), P[k][1] + f * (P[k + 1][1] - P[k][1])]; }
    if (c === 2) { const s = 3 * t, k = Math.floor(s) % 3, f = s - Math.floor(s); const V = [0, 1, 2, 0].map(i => [Math.cos(Math.PI / 2 + 2 * Math.PI * i / 3), Math.sin(Math.PI / 2 + 2 * Math.PI * i / 3)]); return [V[k][0] + f * (V[k + 1][0] - V[k][0]), V[k][1] + f * (V[k + 1][1] - V[k][1])]; }
    const s = 4 * t, k = Math.floor(s) % 4, f = s - Math.floor(s); const ang = k * Math.PI / 2; return [f * Math.cos(ang), f * Math.sin(ang)];
  }
  /* one shape: N points along the outline in sensor order (sorted arc length), random scale, rotation, shift, noise */
  function sample(u, g, c) {
    const n = NMIN + Math.floor(u() * (NMAX - NMIN + 1));
    const ts = []; const t0 = u(); for (let i = 0; i < n; i++) ts.push(u()); ts.sort((a, b) => a - b);
    const sc = 0.6 + 0.4 * u(), rot = (u() - 0.5) * Math.PI * 40 / 180, cr = Math.cos(rot), sr = Math.sin(rot), dx = 0.3 * (u() - 0.5), dy = 0.3 * (u() - 0.5);
    const P = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) { const [x, y] = outline(c, (ts[i] + t0) % 1); P[2 * i] = sc * (cr * x - sr * y) + dx + NOISE * g(); P[2 * i + 1] = sc * (sr * x + cr * y) + dy + NOISE * g(); }
    return norm({ P, n, c });
  }
  function norm(e) { const n = e.n, P = e.P; let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += P[2 * i]; my += P[2 * i + 1]; } mx /= n; my /= n; let r = 1e-9; for (let i = 0; i < n; i++) { P[2 * i] -= mx; P[2 * i + 1] -= my; r = Math.max(r, Math.hypot(P[2 * i], P[2 * i + 1])); } for (let i = 0; i < 2 * n; i++) P[i] /= r; return e; }
  function dataset(seed, m) { const u = rngU(seed), g = gauss(rngU(seed + 1)); const D = []; for (let i = 0; i < m; i++) D.push(sample(u, g, i % 4)); return D; }
  function shuffled(e, u) { const idx = [...Array(e.n).keys()]; for (let i = e.n - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } const P = new Float64Array(2 * e.n); idx.forEach((k, i) => { P[2 * i] = e.P[2 * k]; P[2 * i + 1] = e.P[2 * k + 1]; }); return { P, n: e.n, c: e.c }; }
  function dropped(e, u, keep) { const kept = []; for (let i = 0; i < e.n; i++) if (u() < keep) kept.push(i); if (kept.length < 3) kept.splice(0, kept.length, 0, Math.floor(e.n / 2), e.n - 1); const P = new Float64Array(2 * kept.length); kept.forEach((k, i) => { P[2 * i] = e.P[2 * k]; P[2 * i + 1] = e.P[2 * k + 1]; }); return { P, n: kept.length, c: e.c }; }
  /* parameters: list of named Float64Arrays with Adam moments */
  function params(spec, g) { const net = { keys: [], m: [], v: [], t: 0 }; for (const [k, n, sd] of spec) { net[k] = Float64Array.from({ length: n }, () => sd ? g() * sd : 0); net.keys.push(k); net.m.push(new Float64Array(n)); net.v.push(new Float64Array(n)); } net.nParams = spec.reduce((s, r) => s + r[1], 0); return net; }
  function adam(net, G, lr) { net.t++; const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t; net.keys.forEach((k, i) => { const w = net[k], gk = G[k], m = net.m[i], v = net.v[i]; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * gk[j]; v[j] = b2 * v[j] + (1 - b2) * gk[j] * gk[j]; w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } }); }
  function zeros(net) { const G = {}; net.keys.forEach(k => G[k] = new Float64Array(net[k].length)); return G; }
  function softmaxGrad(lo, c) { let mx = -Infinity; for (const v of lo) mx = Math.max(mx, v); let s = 0; const p = lo.map(v => { const e = Math.exp(v - mx); s += e; return e; }); for (let i = 0; i < p.length; i++) p[i] /= s; const loss = -Math.log(Math.max(p[c], 1e-12)); p[c] -= 1; return { d: p, loss }; }
  /* PointNet: shared MLP 2→H1→K on every point, max-pool over points, then K→H3→C */
  function pnNew(seed) { const g = gauss(rngU(seed)); return params([["W1", H1 * 2, Math.sqrt(2 / 2)], ["b1", H1, 0], ["W2", K * H1, Math.sqrt(2 / H1)], ["b2", K, 0], ["W3", H3 * K, Math.sqrt(2 / K)], ["b3", H3, 0], ["W4", C * H3, Math.sqrt(1 / H3)], ["b4", C, 0]], g); }
  function pnFwd(net, e) {
    const n = e.n, P = e.P, a1 = new Float64Array(n * H1), gm = new Float64Array(K).fill(-Infinity), am = new Int32Array(K);
    const h2 = new Float64Array(K);
    for (let p = 0; p < n; p++) {
      const x = P[2 * p], y = P[2 * p + 1];
      for (let j = 0; j < H1; j++) { const v = net.W1[2 * j] * x + net.W1[2 * j + 1] * y + net.b1[j]; a1[p * H1 + j] = v > 0 ? v : 0; }
      for (let k = 0; k < K; k++) { let v = net.b2[k]; const o = k * H1, q = p * H1; for (let j = 0; j < H1; j++) v += net.W2[o + j] * a1[q + j]; if (v < 0) v = 0; if (v > gm[k]) { gm[k] = v; am[k] = p; } }
    }
    const a3 = new Float64Array(H3);
    for (let i = 0; i < H3; i++) { let v = net.b3[i]; for (let k = 0; k < K; k++) v += net.W3[i * K + k] * gm[k]; a3[i] = v > 0 ? v : 0; }
    const lo = new Float64Array(C);
    for (let c = 0; c < C; c++) { let v = net.b4[c]; for (let i = 0; i < H3; i++) v += net.W4[c * H3 + i] * a3[i]; lo[c] = v; }
    return { a1, gm, am, a3, lo };
  }
  function pnStep(net, batch, lr) {
    const G = zeros(net); let L = 0;
    for (const e of batch) {
      const f = pnFwd(net, e), { d, loss } = softmaxGrad(Array.from(f.lo), e.c); L += loss;
      const da3 = new Float64Array(H3);
      for (let c = 0; c < C; c++) { const dc = d[c] / batch.length; G.b4[c] += dc; for (let i = 0; i < H3; i++) { G.W4[c * H3 + i] += dc * f.a3[i]; da3[i] += dc * net.W4[c * H3 + i]; } }
      const dg = new Float64Array(K);
      for (let i = 0; i < H3; i++) { if (f.a3[i] <= 0) continue; G.b3[i] += da3[i]; for (let k = 0; k < K; k++) { G.W3[i * K + k] += da3[i] * f.gm[k]; dg[k] += da3[i] * net.W3[i * K + k]; } }
      /* the max-pool sends each channel's gradient to the one point that won it */
      for (let k = 0; k < K; k++) {
        if (f.gm[k] <= 0 || dg[k] === 0) continue;
        const p = f.am[k], q = p * H1, x = e.P[2 * p], y = e.P[2 * p + 1];
        G.b2[k] += dg[k];
        for (let j = 0; j < H1; j++) { const a = f.a1[q + j]; if (a <= 0) continue; G.W2[k * H1 + j] += dg[k] * a; const d1 = dg[k] * net.W2[k * H1 + j]; G.b1[j] += d1; G.W1[2 * j] += d1 * x; G.W1[2 * j + 1] += d1 * y; }
      }
    }
    adam(net, G, lr); return L / batch.length;
  }
  /* plain MLP on the concatenated coordinates, zero-padded to NMAX points */
  function mlpNew(seed) { const g = gauss(rngU(seed)), I = 2 * NMAX; return params([["W1", MH1 * I, Math.sqrt(2 / I)], ["b1", MH1, 0], ["W2", MH2 * MH1, Math.sqrt(2 / MH1)], ["b2", MH2, 0], ["W3", C * MH2, Math.sqrt(1 / MH2)], ["b3", C, 0]], g); }
  function mlpFwd(net, e) {
    const I = 2 * NMAX, m = 2 * e.n, a1 = new Float64Array(MH1), a2 = new Float64Array(MH2), lo = new Float64Array(C);
    for (let j = 0; j < MH1; j++) { let v = net.b1[j]; const o = j * I; for (let i = 0; i < m; i++) v += net.W1[o + i] * e.P[i]; a1[j] = v > 0 ? v : 0; }
    for (let j = 0; j < MH2; j++) { let v = net.b2[j]; for (let i = 0; i < MH1; i++) v += net.W2[j * MH1 + i] * a1[i]; a2[j] = v > 0 ? v : 0; }
    for (let c = 0; c < C; c++) { let v = net.b3[c]; for (let i = 0; i < MH2; i++) v += net.W3[c * MH2 + i] * a2[i]; lo[c] = v; }
    return { a1, a2, lo };
  }
  function mlpStep(net, batch, lr) {
    const G = zeros(net), I = 2 * NMAX; let L = 0;
    for (const e of batch) {
      const f = mlpFwd(net, e), { d, loss } = softmaxGrad(Array.from(f.lo), e.c); L += loss;
      const da2 = new Float64Array(MH2), da1 = new Float64Array(MH1);
      for (let c = 0; c < C; c++) { const dc = d[c] / batch.length; G.b3[c] += dc; for (let i = 0; i < MH2; i++) { G.W3[c * MH2 + i] += dc * f.a2[i]; da2[i] += dc * net.W3[c * MH2 + i]; } }
      for (let j = 0; j < MH2; j++) { if (f.a2[j] <= 0) continue; G.b2[j] += da2[j]; for (let i = 0; i < MH1; i++) { G.W2[j * MH1 + i] += da2[j] * f.a1[i]; da1[i] += da2[j] * net.W2[j * MH1 + i]; } }
      for (let j = 0; j < MH1; j++) { if (f.a1[j] <= 0) continue; G.b1[j] += da1[j]; const o = j * I; for (let i = 0; i < 2 * e.n; i++) G.W1[o + i] += da1[j] * e.P[i]; }
    }
    adam(net, G, lr); return L / batch.length;
  }
  const argmax = (lo) => { let b = 0; for (let i = 1; i < lo.length; i++) if (lo[i] > lo[b]) b = i; return b; };
  function accuracy(fwd, net, D) { let ok = 0; for (const e of D) if (argmax(fwd(net, e).lo) === e.c) ok++; return ok / D.length; }
  /* a full experiment state, advanced step by step */
  function create(seed, mlpShuffleTrain) {
    const train = dataset(seed * 1000 + 11, NTR), test = dataset(seed * 1000 + 523, NTE);
    const us = rngU(seed * 1000 + 77);
    const testShuf = test.map(e => shuffled(e, us));
    const testKeep = KEEP.map((k, i) => { const u = rngU(seed * 1000 + 200 + i); return k === 1 ? test : test.map(e => dropped(e, u, k)); }), testDrop = testKeep[KEEP.indexOf(0.5)];
    return { seed, train, test, testShuf, testDrop, testKeep, pn: pnNew(seed * 1000 + 3), mlp: mlpNew(seed * 1000 + 5), order: rngU(seed * 1000 + 13), aug: rngU(seed * 1000 + 17), mlpShuffleTrain: !!mlpShuffleTrain, step: 0, perm: null, hist: [], steps: EPOCHS * NTR / BS };
  }
  function advance(S) {
    const per = NTR / BS, b = S.step % per;
    if (b === 0) { const u = S.order, idx = [...Array(NTR).keys()]; for (let i = NTR - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } S.perm = idx; }
    const batch = S.perm.slice(b * BS, (b + 1) * BS).map(i => S.train[i]);
    const lr = LR * (1 - 0.9 * S.step / S.steps);
    pnStep(S.pn, batch, lr);
    mlpStep(S.mlp, S.mlpShuffleTrain ? batch.map(e => shuffled(e, S.aug)) : batch, lr);
    S.step++;
    if (S.step % per === 0) S.hist.push(evaluate(S));
  }
  function evaluate(S) {
    return { epoch: S.step / (NTR / BS), pn: [accuracy(pnFwd, S.pn, S.test), accuracy(pnFwd, S.pn, S.testShuf), accuracy(pnFwd, S.pn, S.testDrop)], mlp: [accuracy(mlpFwd, S.mlp, S.test), accuracy(mlpFwd, S.mlp, S.testShuf), accuracy(mlpFwd, S.mlp, S.testDrop)] };
  }
  /* accuracy of both nets against the share of points kept */
  function sweep(S) { return KEEP.map((k, i) => [k, accuracy(pnFwd, S.pn, S.testKeep[i]), accuracy(mlpFwd, S.mlp, S.testKeep[i])]); }
  /* points that win at least one max-pool channel */
  function critical(net, e) { const f = pnFwd(net, e); const s = new Set(); for (let k = 0; k < K; k++) if (f.gm[k] > 0) s.add(f.am[k]); return [...s]; }
  return { KEEP, sweep, accuracy, NMAX, NMIN, NOISE, NTR, NTE, EPOCHS, BS, LR, H1, K, H3, MH1, MH2, CLASSES, sample, dataset, shuffled, dropped, pnNew, pnFwd, mlpNew, mlpFwd, create, advance, evaluate, critical, argmax, outline };
})();
/* lab core end */

/* widget core begin */
/* synthetic 32-beam scan (not a real sensor): BEV x forward, y left, z up, sensor 1.8 m above the ground */
const SCAN = (function () {
  const H0 = 1.8, NB = 32, EL0 = -30, EL1 = 10, AZ = 1, RMAX = 60, NOISE = 0.02;
  /* axis-aligned footprints: [xmin, xmax, ymin, ymax, height] */
  const OBJ = [[-10, 50, 12, 12.4, 8], [-30, 40, -14.4, -14, 8], [5.75, 10.25, 2.1, 3.9, 1.5], [17.75, 22.25, -4.9, -3.1, 1.5], [32.75, 37.25, 4.1, 5.9, 1.5], [-14.25, -9.75, -7.9, -6.1, 1.5], [14.7, 15.3, 6.7, 7.3, 1.7]];
  function rayBox(dx, dy, b) { /* slab test from the origin, returns entry distance or Infinity */
    let t0 = 0, t1 = Infinity;
    for (const [d, lo, hi] of [[dx, b[0], b[1]], [dy, b[2], b[3]]]) {
      if (Math.abs(d) < 1e-12) { if (lo > 0 || hi < 0) return Infinity; continue; }
      let a = lo / d, c = hi / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    }
    return t0 <= t1 && t0 > 0 ? t0 : Infinity;
  }
  function make(g) {
    const pts = [];
    for (let a = 0; a < 360; a += AZ) {
      const az = a * Math.PI / 180, dx = Math.cos(az), dy = Math.sin(az);
      const hits = OBJ.map(b => [rayBox(dx, dy, b), b[4]]).filter(h => h[0] < Infinity).sort((p, q) => p[0] - q[0]);
      for (let k = 0; k < NB; k++) {
        const el = (EL0 + k * (EL1 - EL0) / (NB - 1)) * Math.PI / 180, te = Math.tan(el);
        const rg = te < 0 ? H0 / -te : Infinity;
        let r = Infinity, z = 0;
        for (const [d, h] of hits) { if (d >= rg) break; const zz = H0 + d * te; if (zz >= 0 && zz <= h) { r = d; z = zz; break; } }
        if (r === Infinity) { if (rg > RMAX) continue; r = rg; z = 0; }
        if (r > RMAX) continue;
        pts.push([r * dx + NOISE * g(), r * dy + NOISE * g(), z + NOISE * g()]);
      }
    }
    return pts;
  }
  return { H0, NB, EL0, EL1, AZ, RMAX, OBJ, make };
})();
function d2(p, q) { const a = p[0] - q[0], b = p[1] - q[1], c = p[2] - q[2]; return a * a + b * b + c * c; }
/* farthest point sampling from a fixed first point; returns indexes */
function fps(P, m, first) {
  const n = P.length, dist = new Float64Array(n).fill(Infinity), out = [first];
  let cur = first;
  for (let s = 1; s < m; s++) {
    let best = -1, bd = -1;
    for (let i = 0; i < n; i++) { const d = d2(P[i], P[cur]); if (d < dist[i]) dist[i] = d; if (dist[i] > bd) { bd = dist[i]; best = i; } }
    out.push(best); cur = best;
  }
  return out;
}
function randomSample(n, m, u) { const idx = [...Array(n).keys()]; for (let i = 0; i < m; i++) { const j = i + Math.floor(u() * (n - i)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx.slice(0, m); }
/* coverage: the largest and the mean distance from a point to its nearest sample */
function coverage(P, S) { let mx = 0, sum = 0; for (const p of P) { let b = Infinity; for (const s of S) { const d = d2(p, P[s]); if (d < b) b = d; } b = Math.sqrt(b); sum += b; if (b > mx) mx = b; } return { max: mx, mean: sum / P.length }; }
function knnRadius(P, c, k) { const ds = P.map(p => d2(p, c)).sort((a, b) => a - b); return Math.sqrt(ds[k]); } /* ds[0] is the centre itself */
function ballCount(P, c, r) { let n = 0; for (const p of P) if (d2(p, c) <= r * r) n++; return n - 1; }
/* space-filling curves on a 2^n grid */
function zKey(x, y, n) { let k = 0; for (let b = n - 1; b >= 0; b--) k = k * 4 + (((y >> b) & 1) << 1) + ((x >> b) & 1); return k; }
function hKey(x, y, n) { let d = 0; for (let s = 1 << (n - 1); s > 0; s >>= 1) { const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (ry === 0) { if (rx === 1) { x = s - 1 - x; y = s - 1 - y; } const t = x; x = y; y = t; } } return d; }
const CURVES = {
  raster: (x, y, n) => y * (1 << n) + x,
  z: zKey, tz: (x, y, n) => zKey(y, x, n),
  h: hKey, th: (x, y, n) => hKey(y, x, n)
};
/* order the occupied cells by a curve, cut into patches of P, report the share of 8-neighbour pairs inside one patch */
function patchOf(cells, curve, n, P) { const ord = cells.map((c, i) => [CURVES[curve](c[0], c[1], n), i]).sort((a, b) => a[0] - b[0]); const pid = new Int32Array(cells.length), rank = new Int32Array(cells.length); ord.forEach(([, i], r) => { pid[i] = Math.floor(r / P); rank[i] = r; }); return { pid, rank, order: ord.map(o => o[1]) }; }
function neighbourPairs(cells, n) { const at = new Map(); cells.forEach((c, i) => at.set(c[0] + "," + c[1], i)); const pairs = []; cells.forEach((c, i) => { for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const j = at.get((c[0] + dx) + "," + (c[1] + dy)); if (j !== undefined) pairs.push([i, j]); } }); return pairs; }
function samePatchShare(cells, n, P, curves) { const pairs = neighbourPairs(cells, n); const ps = curves.map(cv => patchOf(cells, cv, n, P).pid); let ok = 0; for (const [i, j] of pairs) if (ps.some(p => p[i] === p[j])) ok++; return { share: ok / pairs.length, pairs: pairs.length }; }
function jumpStats(cells, curve, n) { const { order } = patchOf(cells, curve, n, 1); let far = 0, sum = 0; for (let r = 1; r < order.length; r++) { const a = cells[order[r - 1]], b = cells[order[r]]; const d = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); sum += d; if (d > 1) far++; } return { meanStep: sum / (order.length - 1), jumps: far / (order.length - 1) }; }
/* a synthetic floor plan scanned on a 64 x 64 grid: room walls, a table, a round pillar, a sofa */
function floorPlan(n) {
  const N = 1 << n, s = N / 64, set = new Set(), add = (x, y) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N) set.add(x + "," + y); };
  const seg = (x0, y0, x1, y1) => { const L = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 + 1; for (let i = 0; i <= L; i++) add(x0 + (x1 - x0) * i / L, y0 + (y1 - y0) * i / L); };
  const rect = (x0, y0, x1, y1) => { seg(x0, y0, x1, y0); seg(x1, y0, x1, y1); seg(x1, y1, x0, y1); seg(x0, y1, x0, y0); };
  rect(3 * s, 3 * s, 60 * s, 60 * s); rect(10 * s, 38 * s, 26 * s, 50 * s); rect(36 * s, 8 * s, 54 * s, 16 * s); seg(3 * s, 30 * s, 22 * s, 30 * s);
  for (let a = 0; a < 360; a += 2) add(44 * s + 6 * s * Math.cos(a * Math.PI / 180), 40 * s + 6 * s * Math.sin(a * Math.PI / 180));
  return [...set].map(k => k.split(",").map(Number));
}
/* dense against submanifold sparse 3D convolution, one 3x3x3 layer with C in and C out channels */
function voxelCost(ext, area, vs, C, nb) {
  const V = ext[0] * ext[1] * ext[2] / (vs * vs * vs), A = Math.min(V, area / (vs * vs));
  return { V, A, occ: A / V, denseMem: V * C * 4, sparseMem: A * (C * 4 + 12), denseMac: V * 27 * C * C, subMac: A * nb * C * C, regActive: Math.min(V, 3 * A) };
}
/* widget core end */

/* ================= PointNet lab: user interface ================= */
const Lab = (function () {
  let seed = 1, mlpShuf = 0, S = null, raf = 0, running = false, done = false, sw = null, ex = 0, view = 0, setMlp = null;
  function reset() {
    stop();
    S = PL.create(seed, mlpShuf === 1);
    S.hist.unshift(PL.evaluate(S));
    done = false; sw = null; ex = 0;
    render();
  }
  function frame() {
    const t0 = performance.now();
    while (S.step < S.steps && performance.now() - t0 < 14) PL.advance(S);
    if (S.step >= S.steps) { done = true; sw = PL.sweep(S); }
    render();
    if (!done) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#pc5Run").textContent = "Train again"; }
  }
  function run() { if (done) reset(); running = true; $("#pc5Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#pc5Run"); if (b) b.textContent = "Train"; }
  /* train to the end without animation (used by checks) */
  function finish() { stop(); if (done) reset(); while (S.step < S.steps) PL.advance(S); done = true; sw = PL.sweep(S); render(); return { final: S.hist[S.hist.length - 1], sweep: sw }; }

  function axes(svg, x0, x1, y0, y1, xt, yl) {
    const line = css("--line");
    [0.25, 0.5, 0.75, 1].forEach(v => { const y = y1 - v * (y1 - y0); svgEl("line", { x1: x0, y1: y, x2: x1, y2: y, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: y + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    svgEl("line", { x1: x0, y1: y1, x2: x1, y2: y1, stroke: line }, svg);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, yl);
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, xt);
  }
  function path(svg, pts, col, dash, w) { let d = ""; pts.forEach((p, k) => { d += (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: col, "stroke-width": w || 2, "stroke-dasharray": dash || "none", "stroke-linejoin": "round" }, svg); }
  function render() {
    const acc = css("--accent"), hot = css("--hot"), mut = css("--muted");
    /* accuracy during training */
    let svg = $("#pc5Acc"); svg.innerHTML = "";
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196, E = PL.EPOCHS;
    axes(svg, x0, x1, y0, y1, "epochs", "test accuracy");
    svgEl("line", { x1: x0, y1: y1 - 0.25 * (y1 - y0), x2: x1, y2: y1 - 0.25 * (y1 - y0), stroke: mut, "stroke-dasharray": "2 3" }, svg);
    txt(svg, { x: x1, y: y1 - 0.25 * (y1 - y0) - 4, "text-anchor": "end", class: "rs-n" }, "chance");
    [0, 5, 10, 15].forEach(v => txt(svg, { x: x0 + v / E * (x1 - x0), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    const X = (e) => x0 + e / E * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    const DASH = ["none", "2 3", "7 4"];
    [0, 1, 2].forEach(j => { path(svg, S.hist.map(h => [X(h.epoch), Y(h.mlp[j])]), hot, DASH[j], j === 1 ? 2.5 : 2); });
    [0, 1, 2].forEach(j => { path(svg, S.hist.map(h => [X(h.epoch), Y(h.pn[j])]), acc, DASH[j], j === 1 ? 2.5 : 2); });
    /* robustness after training */
    svg = $("#pc5Rob"); svg.innerHTML = "";
    axes(svg, x0, x1, y0, y1, "share of points kept", "after training");
    const K = PL.KEEP, XR = (i) => x0 + i / (K.length - 1) * (x1 - x0);
    K.forEach((k, i) => txt(svg, { x: XR(i), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, Math.round(k * 100) + "%"));
    if (sw) {
      path(svg, sw.map((r, i) => [XR(i), Y(r[2])]), hot); path(svg, sw.map((r, i) => [XR(i), Y(r[1])]), acc);
      sw.forEach((r, i) => { svgEl("circle", { cx: XR(i), cy: Y(r[1]), r: 3, fill: acc }, svg); svgEl("circle", { cx: XR(i), cy: Y(r[2]), r: 3, fill: hot }, svg); });
    } else txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n" }, running ? "training…" : "train first");
    $("#pc5Leg").innerHTML = [["PointNet (" + comma(S.pn.nParams) + " parameters)", acc, "none"], ["plain network (" + comma(S.mlp.nParams) + ")", hot, "none"], ["scan order", mut, "none"], ["shuffled", mut, "2 3"], ["half the points dropped", mut, "7 4"]]
      .map(([l, c, d]) => `<span class="rs-key"><i style="border-top:2px ${d === "none" ? "solid" : d === "2 3" ? "dotted" : "dashed"} ${c}"></i>${l}</span>`).join("");
    const h = S.hist[S.hist.length - 1];
    $("#pc5Res").innerHTML = resHTML([
      ["PointNet", pct(h.pn[0]), `shuffled ${pct(h.pn[1])} · half dropped ${pct(h.pn[2])}`],
      ["Plain network", pct(h.mlp[0]), `shuffled ${pct(h.mlp[1])} · half dropped ${pct(h.mlp[2])}`],
      ["Progress", done ? "done" : `epoch ${(S.step / (PL.NTR / PL.BS)).toFixed(1)} of ${E}`, `seed ${seed} · plain network trained on ${mlpShuf ? "shuffled" : "scan"} order`]
    ]);
    renderShape();
  }
  function softmax(lo) { const m = Math.max(...lo); const e = Array.from(lo, v => Math.exp(v - m)); const s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); }
  function subset(e, idx) { const P = new Float64Array(2 * idx.length); idx.forEach((k, i) => { P[2 * i] = e.P[2 * k]; P[2 * i + 1] = e.P[2 * k + 1]; }); return { P, n: idx.length, c: e.c }; }
  function renderShape() {
    const svg = $("#pc5Shape"); svg.innerHTML = "";
    const e = S.test[ex % S.test.length], crit = PL.critical(S.pn, e), isC = new Set(crit);
    const all = [...Array(e.n).keys()];
    const shown = view === 1 ? crit : view === 2 ? all.filter(i => !isC.has(i)) : all;
    const sub = view === 0 ? e : subset(e, shown);
    const acc = css("--accent"), mut = css("--muted"), line = css("--line"), ink = css("--ink");
    const M = (v) => 120 + v * 100;
    svgEl("circle", { cx: 120, cy: 120, r: 100, fill: "none", stroke: line, "stroke-dasharray": "3 4" }, svg);
    all.forEach(i => {
      const x = M(e.P[2 * i]), y = M(-e.P[2 * i + 1]), on = shown.includes(i);
      if (isC.has(i)) svgEl("circle", { cx: x, cy: y, r: 6.5, fill: "none", stroke: acc, "stroke-width": 2, opacity: on ? 1 : 0.3 }, svg);
      svgEl("circle", { cx: x, cy: y, r: 2.8, fill: on ? ink : mut, opacity: on ? 1 : 0.25 }, svg);
    });
    const pFull = softmax(PL.pnFwd(S.pn, e).lo), pSub = softmax(PL.pnFwd(S.pn, sub).lo), mSub = softmax(PL.mlpFwd(S.mlp, sub).lo);
    const am = (p) => p.indexOf(Math.max(...p)), name = (c) => PL.CLASSES[c];
    const same = Math.max(...pFull.map((v, i) => Math.abs(v - pSub[i]))) < 1e-12;
    txt(svg, { x: 4, y: 14, class: "rs-t" }, `test shape ${ex % S.test.length + 1}: ${name(e.c)}`);
    txt(svg, { x: 4, y: 234, class: "rs-n" }, `${shown.length} of ${e.n} points shown · ${crit.length} critical`);
    $("#pc5ShapeOut").innerHTML = `PointNet: ${name(am(pSub))} (${(100 * Math.max(...pSub)).toFixed(1)}%)` + (view ? (same ? " · scores identical to all points" : ` · with all points: ${name(am(pFull))} (${(100 * Math.max(...pFull)).toFixed(1)}%)`) : "") + ` · plain network: ${name(am(mSub))} (${(100 * Math.max(...mSub)).toFixed(1)}%)`;
  }
  function init() {
    $("#pc5Run").addEventListener("click", () => { if (!running) run(); });
    $("#pc5Seed").addEventListener("click", () => { seed++; reset(); run(); });
    $("#pc5Next").addEventListener("click", () => { ex++; renderShape(); });
    setMlp = segInit("pc5Mlp", 0, (v) => { mlpShuf = v; reset(); });
    segInit("pc5View", 0, (v) => { view = v; renderShape(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, finish, state: () => S, setSeed: (s) => { seed = s; reset(); }, setMlpShuf: (v) => { mlpShuf = v; if (setMlp) setMlp(v); reset(); }, setView: (v) => { view = v; renderShape(); }, next: () => { ex++; renderShape(); } };
})();

/* ================= synthetic scan shared by the sampling and grouping widgets ================= */
let SCANPTS = null;
const scanPts = () => SCANPTS || (SCANPTS = SCAN.make(gauss(rngU(42))));

/* ================= farthest point against random sampling ================= */
const Fps = (function () {
  let m = 128, draw = 1, order = null;
  const W = 400, H = 320, S = 4, toX = (x) => (x + 45) * S, toY = (y) => (40 - y) * S;
  function paint(cv, P, idx, worst) {
    const g = cv.getContext && cv.getContext("2d"); if (!g) return;
    const bg = rgbOf("--sunk"), mu = rgbOf("--muted"), ac = rgbOf("--accent"), bad = rgbOf("--bad"), ink = rgbOf("--ink");
    g.fillStyle = rgbStr(bg); g.fillRect(0, 0, W, H);
    g.fillStyle = rgbStr(mu, 0.55);
    for (const p of P) { const x = toX(p[0]), y = toY(p[1]); if (x >= 0 && x < W && y >= 0 && y < H) g.fillRect(x - 0.5, y - 0.5, 1.2, 1.2); }
    g.strokeStyle = rgbStr(ink, 0.8); g.lineWidth = 1; g.beginPath(); g.moveTo(toX(-2), toY(0)); g.lineTo(toX(2), toY(0)); g.moveTo(toX(0), toY(-2)); g.lineTo(toX(0), toY(2)); g.stroke();
    g.fillStyle = rgbStr(ac);
    for (const i of idx) { g.beginPath(); g.arc(toX(P[i][0]), toY(P[i][1]), 2.6, 0, 2 * Math.PI); g.fill(); }
    if (worst) { g.strokeStyle = rgbStr(bad); g.lineWidth = 2; g.beginPath(); g.moveTo(toX(worst[0][0]), toY(worst[0][1])); g.lineTo(toX(worst[1][0]), toY(worst[1][1])); g.stroke(); g.fillStyle = rgbStr(bad); g.beginPath(); g.arc(toX(worst[0][0]), toY(worst[0][1]), 3.5, 0, 2 * Math.PI); g.fill(); }
  }
  function worstOf(P, idx) { let wb = -1, wp = null, ws = null; for (const p of P) { let b = Infinity, bs = null; for (const s of idx) { const d = d2(p, P[s]); if (d < b) { b = d; bs = P[s]; } } if (b > wb) { wb = b; wp = p; ws = bs; } } return [wp, ws]; }
  function compute() {
    const P = scanPts();
    if (!order) order = fps(P, 256, 0);
    const F = order.slice(0, m), R = randomSample(P.length, m, rngU(100 + draw));
    const near = (idx) => idx.filter(i => Math.hypot(P[i][0], P[i][1]) < 10).length;
    return { P, F, R, cf: coverage(P, F), cr: coverage(P, R), nf: near(F), nr: near(R) };
  }
  function render() {
    const r = compute();
    $("#pc5FpsMo").textContent = m;
    paint($("#pc5FpsA"), r.P, r.F, worstOf(r.P, r.F));
    paint($("#pc5FpsB"), r.P, r.R, worstOf(r.P, r.R));
    $("#pc5FpsOut").innerHTML = resHTML([
      ["FPS: worst gap", r.cf.max.toFixed(2) + " m", `mean ${r.cf.mean.toFixed(2)} m · ${r.nf} of ${m} samples within 10 m`],
      ["Random: worst gap", r.cr.max.toFixed(2) + " m", `mean ${r.cr.mean.toFixed(2)} m · ${r.nr} of ${m} within 10 m · draw ${draw}`],
      ["Scan", comma(r.P.length) + " points", `${comma(r.P.filter(p => Math.hypot(p[0], p[1]) < 10).length)} within 10 m of the car`]
    ]);
    return r;
  }
  function init() {
    $("#pc5FpsM").value = m;
    $("#pc5FpsM").addEventListener("input", (e) => { m = Number(e.target.value); render(); });
    $("#pc5FpsDraw").addEventListener("click", () => { draw++; render(); });
    render();
  }
  return { init, render, set: (mm, dd) => { m = mm; if (dd) draw = dd; return render(); } };
})();

/* ================= ball query against k nearest neighbours ================= */
const Bq = (function () {
  const RANGES = [3, 5, 10, 20, 40];
  let ci = 0, k = 16, rad = 1, centres = null;
  function getCentres() {
    if (centres) return centres;
    const P = scanPts(), behind = P.filter(p => p[2] < 0.1 && Math.abs(Math.atan2(p[1], -p[0])) < 0.02);
    centres = RANGES.map(R => { let best = null; for (const p of behind) if (!best || Math.abs(-p[0] - R) < Math.abs(-best[0] - R)) best = p; return best; });
    return centres;
  }
  function render() {
    const P = scanPts(), C = getCentres();
    $("#pc5BqKo").textContent = k; $("#pc5BqRo").textContent = rad.toFixed(2) + " m";
    const rows = C.map(c => [Math.hypot(c[0], c[1]), knnRadius(P, c, k), ballCount(P, c, rad)]);
    $("#pc5BqTab").innerHTML = `<thead><tr><th class="num">range</th><th class="num">${k} nearest span</th><th class="num">points in ${rad.toFixed(2)} m ball</th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr${i === ci ? ' class="tot"' : ""}><td class="num">${r[0].toFixed(1)} m</td><td class="num">${r[1].toFixed(2)} m</td><td class="num">${comma(r[2])}</td></tr>`).join("") + "</tbody>";
    /* zoom view */
    const svg = $("#pc5BqZoom"); svg.innerHTML = "";
    const c = C[ci], kr = rows[ci][1], half = Math.max(1.5, kr * 1.15, rad * 1.15), sc = 140 / half;
    const ds = P.map((p, i) => [d2(p, c), i]).sort((a, b) => a[0] - b[0]), knn = new Set(ds.slice(1, k + 1).map(d => d[1]));
    const acc = css("--accent"), good = css("--good"), mut = css("--muted"), ink = css("--ink"), line = css("--line");
    const X = (x) => 150 + (x - c[0]) * sc, Y = (y) => 150 - (y - c[1]) * sc;
    svgEl("circle", { cx: 150, cy: 150, r: rad * sc, fill: "none", stroke: good, "stroke-width": 1.5 }, svg);
    P.forEach((p, i) => {
      if (Math.abs(p[0] - c[0]) > half || Math.abs(p[1] - c[1]) > half) return;
      const inBall = d2(p, c) <= rad * rad, x = X(p[0]), y = Y(p[1]);
      if (inBall) svgEl("circle", { cx: x, cy: y, r: 4, fill: "none", stroke: good, "stroke-width": 1.2 }, svg);
      svgEl("circle", { cx: x, cy: y, r: knn.has(i) ? 2.6 : 1.4, fill: knn.has(i) ? acc : mut }, svg);
    });
    svgEl("path", { d: "M144 150 L156 150 M150 144 L150 156", stroke: ink, "stroke-width": 2 }, svg);
    svgEl("rect", { x: 0.5, y: 0.5, width: 299, height: 299, fill: "none", stroke: line }, svg);
    txt(svg, { x: 6, y: 16, class: "rs-t" }, `centre at ${rows[ci][0].toFixed(1)} m · view ${(2 * half).toFixed(1)} m wide`);
    txt(svg, { x: 6, y: 292, class: "rs-n" }, `${k} nearest span ${kr.toFixed(2)} m · ${rows[ci][2]} points in the ball`);
    return rows;
  }
  function init() {
    segInit("pc5BqC", 0, (v) => { ci = v; render(); });
    $("#pc5BqK").value = k; $("#pc5BqR").value = rad;
    $("#pc5BqK").addEventListener("input", (e) => { k = Number(e.target.value); render(); });
    $("#pc5BqR").addEventListener("input", (e) => { rad = Number(e.target.value); render(); });
    render();
  }
  return { init, render, set: (c, kk, rr) => { ci = c; k = kk; rad = rr; return render(); } };
})();

/* ================= dense against sparse 3D convolution ================= */
const Vx = (function () {
  const SCENES = [{ name: "room", ext: [10, 10, 3], area: 320 }, { name: "street", ext: [100, 100, 6], area: 10000 }];
  const SIZES = [0.02, 0.05, 0.1, 0.2], CH = [32, 64, 128];
  let sc = 0, si = 0, ch = 1;
  function render() {
    const s = SCENES[sc], vs = SIZES[si], C = CH[ch], r = voxelCost(s.ext, s.area, vs, C, 9);
    $("#pc5VxOut").innerHTML = resHTML([
      ["Voxels in the grid", comma(r.V), `${s.ext.join(" × ")} m at ${Math.round(vs * 100)} cm`],
      ["Active voxels", comma(r.A), `${(100 * r.occ).toFixed(2)}% occupancy`],
      ["Memory of one feature map", bytes(r.denseMem) + " dense", `${bytes(r.sparseMem)} sparse, ${C} channels`],
      ["Multiply-adds of one layer", macs(r.denseMac) + " dense", `${macs(r.subMac)} submanifold · ${Math.round(r.denseMac / r.subMac)}× fewer`]
    ]);
    const svg = $("#pc5VxSvg"); svg.innerHTML = "";
    const bars = [["dense: every voxel", r.V, css("--bad")], ["regular sparse, after 2 layers", Math.min(r.V, 5 * r.A), css("--hot")], ["regular sparse, after 1 layer", r.regActive, css("--hot")], ["submanifold sparse", r.A, css("--accent")]];
    const lo = 3, hi = 10, X = (v) => 200 + (Math.log10(Math.max(v, 1)) - lo) / (hi - lo) * 300;
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "voxels a layer computes (log scale)");
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: X(10 ** e), y1: 20, x2: X(10 ** e), y2: 130, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X(10 ** e), y: 144, "text-anchor": "middle", class: "rs-n" }, "10" + "⁰¹²³⁴⁵⁶⁷⁸⁹".split("")[e] ); }
    bars.forEach(([l, v, col], i) => { const y = 24 + i * 26; svgEl("rect", { x: 200, y, width: Math.max(1, X(v) - 200), height: 16, fill: col, rx: 2 }, svg); txt(svg, { x: 194, y: y + 12, "text-anchor": "end", class: "rs-n" }, l); });
    return r;
  }
  function init() {
    segInit("pc5VxScene", 0, (v) => { sc = v; render(); });
    segInit("pc5VxS", 0, (v) => { si = v; render(); });
    segInit("pc5VxC", 1, (v) => { ch = v; render(); });
    render();
  }
  return { init, render, set: (a, b, c) => { sc = a; si = b; ch = c; return render(); } };
})();

/* ================= serialization viewer ================= */
const Sr = (function () {
  const NAMES = ["raster", "z", "h", "tz", "th"], LABEL = ["raster", "Z-order", "Hilbert", "trans Z", "trans Hilbert"], N = 6;
  let cv = 1, P = 16, uni = false, cells = null, pairs = null;
  function render() {
    if (!cells) { cells = floorPlan(N); pairs = neighbourPairs(cells, N); }
    const { pid, order } = patchOf(cells, NAMES[cv], N, P);
    const allP = ["z", "tz", "h", "th"].map(c => patchOf(cells, c, N, P).pid);
    const together = (i, j) => uni ? allP.some(p => p[i] === p[j]) : pid[i] === pid[j];
    const one = samePatchShare(cells, N, P, [NAMES[cv]]).share, four = samePatchShare(cells, N, P, ["z", "tz", "h", "th"]).share;
    const svg = $("#pc5SrSvg"); svg.innerHTML = "";
    const cs = 5, X = (x) => x * cs, Y = (y) => (63 - y) * cs;
    const pal = ["--accent", "--hot", "--good", "--bad", "--muted"].map(css), line = css("--line"), ink = css("--ink");
    svgEl("rect", { x: 0, y: 0, width: 320, height: 320, fill: "none", stroke: line }, svg);
    let d = ""; order.forEach((i, r) => { d += (r ? "L" : "M") + (X(cells[i][0]) + 2.5) + " " + (Y(cells[i][1]) + 2.5); });
    svgEl("path", { d, fill: "none", stroke: line, "stroke-width": 0.6 }, svg);
    cells.forEach((c, i) => svgEl("rect", { x: X(c[0]) + 0.5, y: Y(c[1]) + 0.5, width: cs - 1, height: cs - 1, fill: pal[pid[i] % pal.length] }, svg));
    let split = 0;
    for (const [i, j] of pairs) { if (together(i, j)) continue; split++; const a = cells[i], b = cells[j]; svgEl("line", { x1: X(a[0]) + 2.5, y1: Y(a[1]) + 2.5, x2: X(b[0]) + 2.5, y2: Y(b[1]) + 2.5, stroke: ink, "stroke-width": 2.2 }, svg); svgEl("circle", { cx: (X(a[0]) + X(b[0])) / 2 + 2.5, cy: (Y(a[1]) + Y(b[1])) / 2 + 2.5, r: 3.2, fill: "none", stroke: css("--bad"), "stroke-width": 1.5 }, svg); }
    $("#pc5SrOut").innerHTML = resHTML([
      [LABEL[cv] + ", patches of " + P, pct(one), `of ${pairs.length} neighbour pairs share a patch`],
      ["Any of the four curves", pct(four), "Z, trans Z, Hilbert, trans Hilbert"],
      ["Split pairs marked", String(split), uni ? "counting any of the four curves" : "for the chosen order"],
      ["Patches", String(Math.ceil(cells.length / P)), `${cells.length} occupied cells`]
    ]);
    return { one, four, split };
  }
  function init() {
    segInit("pc5SrCurve", 1, (v) => { cv = v; render(); });
    segInit("pc5SrP", 16, (v) => { P = v; render(); });
    $("#pc5SrU").addEventListener("change", (e) => { uni = e.target.checked; render(); });
    render();
  }
  return { init, render, set: (c, p, u) => { cv = c; P = p; uni = u; return render(); } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Three properties a network on raw points must handle", "Permutation invariance (or equivariance per point), variable point count, robustness to noise, missing points and rigid motion of the whole cloud."],
  ["PointNet in one line", "f(S) = γ(max over points of h(xᵢ)): a shared MLP on every point, a channel-wise max over points, then a classifier. Exactly order-invariant, any N."],
  ["Why max and not sum?", "Max does not grow with N or density and depends only on the critical set; PointNet's ablation: max 87.1%, average 83.8%, attention sum 83.0% on ModelNet40. Cost: gradient reaches one point per channel."],
  ["Critical set", "The points that win at least one of the K max-pooled channels: at most K. Any subset containing them gives the identical output (M2). They trace the shape's extremes; outliers can hijack them."],
  ["LiDAR density against range", "Facing surface: 1/(r²ΔθΔφ) points per m². Ground: ring gap ≈ r²Δθ/h, so density ≈ 1/r³. Near points dominate every scan."],
  ["Farthest point sampling", "Greedy k-center: add the point farthest from those chosen. Covering radius ≤ 2 × optimal; better than 2 would imply P = NP. O(NM), serial."],
  ["Ball query against kNN", "kNN: fixed count, variable extent (centimetres near, metres far). Ball query: fixed metric extent, variable count. PointNet++ uses balls, caps at K, adds multi-scale grouping."],
  ["Submanifold sparse convolution", "Outputs only at voxels active in the input, so the active set stays fixed through a block. Regular sparse convolution thickens a surface 1 → 3 → 5 voxels (submanifold dilation)."],
  ["Dense against sparse cost", "Occupancy ≈ A·s / volume. MAC ratio ≈ 27V / (9·Nₐ) ≈ 3·volume / (A·s): about 141× for a 10 × 10 × 3 m room at 2 cm."],
  ["Point Transformer V3's trick", "Serialize: grid cell → Z-order or Hilbert key → sort → attention in patches of 1,024. Several curves across layers repair boundary splits. 44 ms against PTv2's 146 ms on nuScenes."],
  ["Sonata and the geometric shortcut", "Point SSL collapsed onto normals and heights, always visible in the coordinates. Sonata: self-distillation on the encoder output, big masks, jitter. Linear probe ScanNet 72.5 against 21.8 (MSC)."],
  ["Lifting 2D features to 3D", "Project each point with K[R|t], keep views where its depth matches the depth map, sample the DINOv2 or CLIP feature, average over views. Distil into a 3D network (OpenScene, Concerto)."],
  ["Chamfer against EMD", "Chamfer: nearest neighbour both ways, cheap, blind to clumping. EMD: best one-to-one matching, penalises wrong density, O(N³) exact, equal sizes. State the variant."]
];

/* ================= quiz ================= */
const QS = [
  { id: "inv", type: "single", diff: 1,
    stem: "<p>Which part of PointNet makes its output exactly independent of the order in which the points are listed?</p>",
    options: [
      ["The T-Net that predicts a 3 × 3 alignment matrix", "The T-Net aligns the cloud against rotations; it is itself a PointNet and inherits its invariance from the max-pool, it does not create it."],
      ["The shared MLP applied to every point", "The shared MLP makes the per-point features equivariant (shuffle the points and the features shuffle with them); the output is still a list in some order."],
      ["The channel-wise max over points", "Correct. A max over a set gives the same value in any order and for any number of copies, so everything after it sees an order-free vector."],
      ["Training with points in random order", "Augmentation makes order matter less but never exactly not at all; the lab's plain network trained on shuffled points still differs between orders."]
    ], correct: [2], explain: "<p>Shared MLP (equivariant) + symmetric pooling (invariant) is the whole recipe; M1 shows it loses nothing in principle.</p>" },
  { id: "sym", type: "multi", diff: 3,
    stem: "<p>For a set of points \\(x_1..x_N\\) in a list, which of these functions give exactly the same output for every order of the list? Select all that apply.</p>",
    options: [
      ["\\(\\sum_i h(x_i)\\) for a fixed network h", "Correct. Addition is commutative; Deep Sets builds universal set functions on this form."],
      ["An MLP on the concatenation \\([x_1, x_2, \\dots, x_N]\\)", "Not invariant: weight row j multiplies whatever point is listed j-th. The lab's plain network falls to chance when the test points are shuffled."],
      ["\\(\\frac1N\\sum_i h(x_i)\\)", "Correct. The mean is symmetric too; it is also independent of N, but biased toward densely sampled regions."],
      ["Sort the points by x, then apply an MLP to the sorted concatenation", "Correct, but a trap: the output no longer depends on the input order, yet a tiny change in x can swap two points in the sorted list and make the output jump. PointNet measured 45.0% on ModelNet40 for this design."],
      ["The feature of the first point in the list", "Not invariant: the first point changes with the order."]
    ], correct: [0, 2, 3], explain: "<p>Invariance alone is easy (sorting achieves it); invariance <i>and</i> continuity with respect to the points is what symmetric pooling provides.</p>" },
  { id: "crit", type: "numeric", diff: 2,
    stem: "<p>A PointNet classifier max-pools K = 1,024 channels over a cloud of N = 2,048 points. At most how many points can its critical set contain?</p>",
    answer: 1024, tol: 0, unit: "points",
    mistakes: { "2048": "The critical set is made of the channel winners: one point per channel, so N is not the bound unless N < K.", "512": "There is no halving: each of the 1,024 channels has exactly one winner (ties aside), and different channels can have different winners." },
    explain: "<p>Each channel's max is attained by one point, so at most K distinct winners. With N = 2,048 > K, at least half the points are non-critical and can be deleted without changing the output.</p>" },
  { id: "dens", type: "numeric", diff: 1,
    stem: "<p>A spinning LiDAR puts about 120 points per square metre on a wall facing it at 10 m. About how many per square metre on a similar wall at 40 m (same sensor, no occlusion)?</p>",
    answer: 7.5, tol: 0.3, unit: "points / m²",
    mistakes: { "30": "That scales with 1/r. Both the horizontal and the vertical gaps between returns grow with r, so the area per point grows with r².", "1.875": "That is 1/r³, the falloff on flat ground seen at a grazing angle; a wall facing the sensor falls as 1/r²." },
    explain: "<p>Fixed angular steps: each point covers \\(r^2\\Delta\\theta\\Delta\\phi\\). Four times the range gives sixteen times less density: 120 / 16 = 7.5.</p>" },
  { id: "fpsgoal", type: "single", diff: 1,
    stem: "<p>On a LiDAR scan, what does farthest point sampling do better than uniform random sampling with the same number of samples?</p>",
    options: [
      ["It gives a lower average distance from a point to its nearest sample", "Not necessarily: in the widget random sampling had a similar or lower mean (1.52–1.76 m against 1.73 m), because it serves the many near points."],
      ["It keeps the worst-covered point much closer to a sample", "Correct. FPS greedily minimises the covering radius (3.49 m against 15–22 m at 128 samples in the widget), so distant regions keep samples."],
      ["It runs faster", "No: FPS costs O(NM) and is serial over the M steps; random sampling is O(M)."],
      ["It picks the most informative points for the label", "FPS knows nothing about labels or features; it is purely geometric."]
    ], correct: [1], explain: "<p>Sampling layers need coverage of every region; random sampling follows the density, which is highest near the sensor.</p>" },
  { id: "fpsbound", type: "numeric", diff: 3,
    stem: "<p>FPS picks 128 centres on a scan, and the farthest point is 3.0 m from its nearest centre. What is the largest lower bound you can state for the best possible covering radius with 128 centres?</p>",
    answer: 1.5, tol: 0.01, unit: "m",
    mistakes: { "3": "That is FPS's own radius. The optimum can be smaller, by at most a factor of 2.", "6": "The bound goes the other way: FPS is at most twice the optimum, so the optimum is at least half of FPS's radius." },
    explain: "<p>M3: \\(r_{\\text{FPS}} \\le 2r^*\\), so \\(r^* \\ge 3.0/2 = 1.5\\) m. FPS's 129 points (centres plus the farthest point) are pairwise at least 3 m apart, and some optimal centre must serve two of them.</p>" },
  { id: "bq", type: "single", diff: 2,
    stem: "<p>A PointNet++-style layer groups each centroid with its 16 nearest neighbours. On a 32-beam scan, what happens to a centroid on the ground 36 m away compared with one at 3 m?</p>",
    options: [
      ["Its group has fewer points", "kNN always returns exactly k points; that is the ball query's behaviour."],
      ["Its group spans a region many times wider, mixing surfaces", "Correct. In the widget the 16 neighbours span 0.25 m at 3 m and about 5 m at 36 m, across rings."],
      ["Its group is identical in size, because kNN is metric", "kNN fixes the count, not the size; under falling density the extent grows."],
      ["It gets no neighbours at all", "That can happen with a small ball query, never with kNN."]
    ], correct: [1], explain: "<p>Fixed count, variable extent: kNN's local features mean different physical scales at different ranges. Ball queries fix the scale and expose the sparsity instead.</p>" },
  { id: "dense", type: "numeric", diff: 2,
    stem: "<p>A dense voxel grid covers an 8 × 8 × 3 m room at 4 cm voxels and stores 32 float32 channels per voxel. How many megabytes (10⁶ bytes) does one feature map take?</p>",
    answer: 384, tol: 1, unit: "MB",
    mistakes: { "12": "That is one channel: 3,000,000 voxels × 4 bytes. Multiply by 32 channels.", "3072": "That counts bits or 8-byte numbers; float32 is 4 bytes.", "96": "That is 1 byte per value; float32 needs 4." },
    explain: "<p>\\(V = 8\\cdot 8\\cdot 3 / 0.04^3 = 3{,}000{,}000\\) voxels; \\(3\\times10^6 \\times 32 \\times 4\\) bytes = 384 MB, nearly all of it empty space.</p>" },
  { id: "dil", type: "single", diff: 1,
    stem: "<p>A one-voxel-thick flat surface passes through two <i>regular</i> (not submanifold) sparse 3 × 3 × 3 convolutions. How thick is the active region afterwards?</p>",
    options: [
      ["Still 1 voxel", "That is the submanifold rule: outputs only where the input was active."],
      ["3 voxels", "That is after one layer."],
      ["5 voxels", "Correct. Each regular layer activates every voxel within one step of an active one: 1 → 3 → 5 (2ℓ + 1 after ℓ layers)."],
      ["27 voxels", "27 is the number of voxels in one kernel window, not the thickness."]
    ], correct: [2], explain: "<p>This \"submanifold dilation\" destroys sparsity within a few layers, which is why SSCN restricts outputs to the input's active set.</p>" },
  { id: "bug", type: "code", diff: 3,
    stem: "<p>A colleague's PointNet classifier trains, but its test accuracy changes when the same clouds are fed with the points in another order, and it crashes on clouds of a different size. What is wrong?</p><pre><code>def forward(pts):            # pts: (B, N, 3)\n    f = shared_mlp(pts)       # (B, N, K), same MLP for every point\n    g = f.max(dim=2).values   # (B, N)\n    return head(g)            # head = nn.Linear(N, C)</code></pre>",
    options: [
      ["The shared MLP should be applied to the concatenated points", "That would destroy invariance at the first layer; the shared MLP is right."],
      ["The max is taken over channels instead of over points; it should be dim=1, giving (B, K), with head = Linear(K, C)", "Correct. Max over dim 2 leaves one number per point, in input order, so the head reads a per-point list: order-dependent and tied to N."],
      ["Max-pooling should be replaced by average pooling", "Average over the wrong axis has the same bug; the axis is the problem, not the operator."],
      ["The head needs a softmax", "The loss usually applies it; it would not fix order dependence."]
    ], correct: [1], explain: "<p>Symmetric pooling must reduce the point axis. A quick unit test: shuffle the points and assert identical logits, and feed two different N.</p>" },
  { id: "zkey", type: "code", diff: 2,
    stem: "<p>This function gives the Z-order (Morton) key of a cell on an 8 × 8 grid. Which pair of horizontally adjacent cells gets the most distant keys?</p><pre><code>def zkey(x, y, bits=3):\n    k = 0\n    for b in reversed(range(bits)):\n        k = k * 4 + ((y >> b) &amp; 1) * 2 + ((x >> b) &amp; 1)\n    return k</code></pre>",
    options: [
      ["(0, 0) and (1, 0)", "Keys 0 and 1: adjacent in the sequence."],
      ["(1, 0) and (2, 0)", "Keys 1 and 4: they cross a 2 × 2 block boundary, a small jump."],
      ["(3, 0) and (4, 0)", "Correct. Keys 5 and 16: x goes from 011 to 100, crossing the grid's middle line, the largest block boundary, so the pair is 11 positions apart."],
      ["(5, 0) and (6, 0)", "Keys 17 and 20: a 2 × 2 block boundary inside the right half."]
    ], correct: [2], explain: "<p>Any space-filling curve splits some neighbours at block boundaries; the bigger the block, the bigger the jump. PTv3 alternates several curves (and their axis-swapped versions) so such pairs share a patch under another order.</p>" },
  { id: "sa", type: "order", diff: 1,
    stem: "<p>Put the steps of one PointNet++ set-abstraction level in order.</p>",
    items: ["Choose M centroids with farthest point sampling", "Gather the points within radius r of each centroid (ball query, capped at K)", "Subtract each centroid's coordinates from its group's points", "Run a shared MLP on every point of every group", "Max-pool within each group to get one feature per centroid"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>Sample, group, normalise to local coordinates, apply the local PointNet, pool. Stacking levels grows the receptive field as CNN layers do.</p>" },
  { id: "probe", type: "single", diff: 3,
    stem: "<p>An earlier self-supervised point method fine-tunes to good ScanNet accuracy, yet a linear probe on its frozen features scores only 21.8 mIoU. Sonata's explanation?</p>",
    options: [
      ["Linear probes cannot work on point features", "Sonata's own linear probe reached 72.5 on ScanNet, so they can."],
      ["The features encode low-level geometry such as normals and height, which separates walls from floors but not chairs from sofas; fine-tuning learns the semantics from labels", "Correct. This is the geometric shortcut: coordinates enter every point operator and cannot be masked away, so the easy cues dominate the self-supervised objective."],
      ["The method was pretrained on too few scenes", "More data alone does not remove a shortcut the objective rewards; Sonata changed the objective and the architecture (no decoder, masking, jitter)."],
      ["ScanNet's labels are too noisy for a linear probe", "Label noise affects every method equally; Sonata's probe on the same labels was over three times higher."]
    ], correct: [1], explain: "<p>A linear probe reads what is already in the features; fine-tuning can hide a weak representation. That is why it is the headline test for pretrained 3D backbones.</p>" },
  { id: "lift", type: "multi", diff: 2,
    stem: "<p>You want DINOv2 features on the points of an RGB-D reconstruction with known camera poses. Which steps are needed? Select all that apply.</p>",
    options: [
      ["Project each point into each image with \\(K[R\\,|\\,t]\\)", "Correct. That gives the pixel (and patch) where the point appears."],
      ["Check visibility, by comparing the point's depth with the depth map at that pixel", "Correct. Without it, a point hidden behind a wall receives the wall's feature."],
      ["Average the sampled features over the views that see the point", "Correct. Averaging reduces view-dependent noise; OpenScene and Concerto both aggregate over views."],
      ["Label a subset of points in 3D to train the lifting", "No labels are needed: the lifting is pure geometry plus a frozen 2D model."],
      ["Retrain DINOv2 on depth images first", "The 2D model stays frozen and runs on the RGB images."]
    ], correct: [0, 1, 2], explain: "<p>Projection, visibility and multi-view averaging. Distilling the result into a 3D network then denoises it and covers points no camera saw well.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "oepn", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why does PointNet apply one shared MLP to every point and then max-pool? What does this design guarantee, and what does it give up?",
    model: "<p>A point cloud is a set: the same N points can arrive in any order and in any number. A shared MLP processes each point identically, so the per-point features are permutation-equivariant; a symmetric reduction over the point axis then makes the result invariant and independent of N. Max-pooling is the reduction PointNet chose (87.1% on ModelNet40 against 83.8% for average pooling in its ablation), because it does not grow with the number of points, is insensitive to density, and depends only on the critical set, at most K points that win the K channels, which makes the output exactly unchanged when other points are removed (robust to missing points: −2.4 to −3.8 points with half the points gone). The theorem behind it: any continuous set function is approximated by γ ∘ max ∘ h for large enough K.</p><p>What it gives up: no local context until the final pool (each point is processed alone), so fine local structure is missed, which PointNet++ fixes with local PointNets on ball-query groups; gradient reaches only one point per channel per step; and the max is sensitive to outliers that stick out, because extremes win channels. Rotation invariance is not guaranteed: it comes from the T-Net or augmentation.</p>",
    must: ["Shared MLP gives equivariance, symmetric pooling gives invariance and any N", "Critical set of at most K points; deleting others leaves the output unchanged"],
    nice: ["Ablation: max better than average and attention sum; universal-approximation theorem"],
    senior: ["Names the weaknesses: no local context, sparse gradients, outlier sensitivity, rotation only by augmentation; links to PointNet++ and modern backbones"],
    flags: ["Says the T-Net provides permutation invariance", "Claims sorting the points is an equivalent solution"],
    follow: ["Why not sum-pooling, which Deep Sets proved universal?", "How would you make the model robust to a few spurious far points?", "What does the critical set look like for a chair?"] },
  { id: "oefps", code: "M", label: "Derivation", diff: 2,
    prompt: "Prove that farthest point sampling gives a covering radius at most twice the optimum, then give its cost and say when you would replace it.",
    model: "<p>Let FPS choose \\(z_1..z_M\\), and let r be the resulting covering radius, attained at point p (the next point FPS would pick). Each \\(z_{j+1}\\) was chosen as the farthest point from the earlier centres, and the covering radius never grows as centres are added, so all M + 1 points \\(z_1..z_M, p\\) are pairwise at least r apart. An optimal solution has M centres with radius \\(r^*\\); by pigeonhole two of the M + 1 points, a and b, share an optimal centre c. Then \\(r \\le \\lVert a-b\\rVert \\le \\lVert a-c\\rVert + \\lVert c-b\\rVert \\le 2r^*\\).</p><p>Cost: each of the M steps updates every point's distance to the newest centre: O(NM) distance evaluations, and the steps are sequential. Beating factor 2 in polynomial time would imply P = NP. On a 100,000-point sweep with thousands of centroids this is a latency problem, so large-scale models use voxel-grid downsampling (one point per occupied cell) or grid pooling, which is linear and parallel, and keep FPS where coverage guarantees on small clouds matter.</p>",
    must: ["Pairwise separation of the M + 1 points by at least r", "Pigeonhole on M optimal centres and the triangle inequality"],
    nice: ["O(NM) and serial; NP-hardness of better than 2"],
    senior: ["Practical replacement: voxel downsampling or grid pooling at scale, and why random sampling fails on LiDAR density"],
    flags: ["Claims FPS is optimal", "Confuses covering radius with average distance"],
    follow: ["Why does random sampling do fine on the mean distance but badly on the worst?", "How would you parallelise FPS on a GPU?", "What starting point would you choose, and does it matter for the bound?"] },
  { id: "oecmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare PointNet++, sparse voxel U-Nets and Point Transformer V3 for semantic segmentation of large LiDAR or indoor scenes.",
    model: "<p><b>PointNet++</b>: hierarchical local PointNets on FPS centroids and ball-query groups. Exact points, metric neighbourhoods, multi-scale grouping for uneven density. But neighbour search and FPS at every level are slow on large scenes, and max-pooling inside groups discards relative layout beyond what the MLP encodes. It is a baseline now (33.9 mIoU on ScanNet test in MinkowskiNet's table).</p><p><b>Sparse voxel U-Nets</b> (SSCN, MinkowskiNet): voxelize at 2 to 10 cm, convolve only active voxels, submanifold rule to keep sparsity. Exact hashed neighbours, real 3D kernels, deep and wide networks on whole scenes; MinkowskiNet42 reached 73.4 on ScanNet test. Costs: quantization below the voxel size, hash tables and gather–scatter kernels that embedded accelerators handle less well.</p><p><b>PTv3</b>: serialize points along Z-order and Hilbert curves, attend within patches of 1,024, conditional positional encoding from a sparse convolution. No neighbour search; receptive field of 1,024 points; 44 ms and 1.2 GB on nuScenes against PTv2's 146 ms and 12.3 GB, and as fast as MinkUNet (48 ms) in that table; 77.5 on ScanNet val, 80.4 on nuScenes val. Patches are approximate neighbourhoods, repaired by alternating curves.</p><p>Choice: PTv3 or a sparse U-Net on GPUs; sparse U-Net or a range-image or pillar network where the deployment compiler lacks sparse or attention kernels; compare only within one split and protocol.</p>",
    must: ["Mechanism of each: local PointNets / hashed sparse convolution / serialized patch attention", "Where each pays its cost: search, hashing, sorting"],
    nice: ["Published numbers with their splits; PTv3's latency against PTv2 and MinkUNet"],
    senior: ["Deployment constraints decide as much as accuracy; validation against test caveat"],
    flags: ["Compares validation and test numbers as one", "Says PTv3 does global attention over the whole scene"],
    follow: ["Why did PTv3 drop relative positional encoding?", "What patch size would you choose and why?", "How would you deploy this on an automotive accelerator?"] },
  { id: "oedbg", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A LiDAR segmentation model trained on a 64-beam sensor loses 20 mIoU points when deployed on a new vehicle with a 32-beam sensor mounted 30 cm lower. Diagnose and fix.",
    model: "<p><b>What changed.</b> Half the beams double the vertical gap between rings, so density drops by half on facing surfaces and ring spacing on the ground grows; the lower mount changes where rings hit the ground (ring ranges scale with height) and the height of every point relative to the sensor, so absolute z features and the ground's apparent height shift by 0.3 m. Point-count-based neighbourhoods (kNN) now span larger regions; voxels that were occupied are empty; the intensity calibration may differ.</p><p><b>Diagnosis.</b> Slice mIoU by class and range bin: expect the losses at range and on thin, small classes (poles, pedestrians, bicycles). Check the ground and height-dependent classes for a constant offset (a z-normalisation or the sensor height baked into features). Compare point counts per object between the old and new data.</p><p><b>Fixes.</b> Normalise coordinates relative to the estimated ground plane or the known mounting height; simulate the new sensor in training by dropping beams of the 64-beam data (keep every other ring) and shifting heights; use metric neighbourhoods and multi-scale features; fine-tune on a small labelled set from the new vehicle, or pseudo-label with the old model plus temporal consistency; pretrained features (Sonata-style) transfer better than ones learned from scratch. Re-evaluate per range bin before shipping.</p>",
    must: ["Identifies density change and height offset as distinct causes", "Slices the metric by range and class before fixing"],
    nice: ["Beam-dropping augmentation to simulate the target sensor; ground-relative coordinates"],
    senior: ["Plan for a sensor-change test set and per-sensor evaluation as a release gate; pseudo-labelling or small targeted labelling"],
    flags: ["Only proposes training longer or a bigger model", "Ignores the mounting height"],
    follow: ["How would you simulate a 32-beam sensor from 64-beam data exactly?", "Which classes do you expect to suffer most and why?", "How do you detect such a shift automatically in a fleet?"] },
  { id: "oesys", code: "S", label: "System design", diff: 3,
    prompt: "Design the 3D perception for a home robot that must find objects named in free text (\"the blue mug\", \"something to sit on\") in rooms it has mapped with an RGB-D camera.",
    model: "<p><b>Map.</b> The robot builds a posed RGB-D reconstruction (SLAM, lesson 15.2) and fuses it into a point cloud or sparse voxel map at about 2 cm.</p><p><b>Features.</b> Run a frozen CLIP-aligned per-pixel model (OpenSeg-style, lesson 12.3) and DINOv2 on keyframes; project every point into the keyframes with K[R|t], keep views where the point's depth matches the depth map, and average features over views (OpenScene's 2D fusion). Distil into a 3D network (sparse U-Net or PTv3, pretrained as in Sonata or Concerto) so that points poorly seen still get features, and ensemble 2D and 3D per point. Store one feature per voxel; group into instances by clustering lifted DINO features with geometric connectivity.</p><p><b>Query.</b> Embed the text with CLIP's text encoder; score voxels by cosine similarity against a set of background prompts; return the best instance with its 3D box. Handle attributes (blue) with 2D crops of the candidate from the best view and a re-ranking VLM if latency allows.</p><p><b>Budget and evaluation.</b> Feature lifting runs offline while mapping; queries must answer in under a second on board. Evaluate on a labelled set of household queries (recall at top-1/top-3 instance), slice by object size and visibility, and monitor drift when furniture moves (re-map incrementally). Known failure modes: calibration or timing errors smear features onto walls; small objects get few views; CLIP's bias toward common names.</p>",
    must: ["Lifting with projection, visibility and multi-view averaging", "Text query by cosine similarity in CLIP space"],
    nice: ["Distillation into a 3D network and 2D–3D ensemble; instance grouping"],
    senior: ["Latency split offline/online, evaluation by query recall sliced by size and visibility, map updates when the room changes"],
    flags: ["Trains a closed-set 20-class segmenter for open-ended text queries", "Skips the visibility test"],
    follow: ["How do you handle \"the mug to the left of the laptop\"?", "What changes if the robot has no depth camera, only RGB?", "How would you get evaluation data cheaply?"] }
];


Course.lesson({
  id: "m15-l05",
  setup() {
    Lab.init(); Fps.init(); Bq.init(); Vx.init(); Sr.init();
    Course.onTheme(() => { Lab.render(); Fps.render(); Bq.render(); Vx.render(); Sr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
