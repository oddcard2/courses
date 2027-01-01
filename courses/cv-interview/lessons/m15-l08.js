/* Lesson 15.8 · Neural radiance fields */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const bytes = (b) => b >= 1e18 ? (b / 1e18).toFixed(1) + " EB" : b >= 1e15 ? (b / 1e15).toFixed(1) + " PB" : b >= 1e12 ? (b / 1e12).toFixed(1) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e3).toFixed(1) + " kB";
const pp = (v) => (100 * v).toFixed(1);

/* theme colour of a CSS variable as [r, g, b], for painting canvases (as in lesson 3.7) */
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

/* The lab's training code: the same text was prototyped and measured in Node (seeds 1-5). */
/* lab core begin */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const FN = (function () {
  /* the flatland scene: shapes in the square [-1, 1]^2, density SIG inside, three colour channels */
  const PERIOD = 0.3, SIG = 20, RC = 1.0, RCAM = 2.2, FOV = 60 * Math.PI / 180, W = 64, NTRAIN = 16, NTEST = 8;
  const S = 16, H = 32, BS = 24, STEPS = 800, LR = 0.02, LR_END = 0.001;
  const SHAPES = [
    { k: "disc", cx: -0.45, cy: 0.38, r: 0.3, col: [1, 0, 0] },
    { k: "box", cx: 0.42, cy: 0.36, hx: 0.22, hy: 0.22, a: 0.35, col: [0, 1, 0] },
    { k: "stripes", cx: 0.05, cy: -0.45, hx: 0.42, hy: 0.16, a: 0, col: [0, 0, 1], col2: [1, 1, 0], period: PERIOD },
    { k: "disc", cx: -0.62, cy: -0.25, r: 0.12, col: [1, 0, 1] }
  ];
  function inside(sh, x, y) {
    if (sh.k === "disc") { const dx = x - sh.cx, dy = y - sh.cy; return dx * dx + dy * dy <= sh.r * sh.r; }
    const c = Math.cos(sh.a), s = Math.sin(sh.a), dx = x - sh.cx, dy = y - sh.cy, u = c * dx + s * dy, v = -s * dx + c * dy;
    return Math.abs(u) <= sh.hx && Math.abs(v) <= sh.hy;
  }
  /* true density and colour at a point */
  function truth(x, y) {
    for (const sh of SHAPES) if (inside(sh, x, y)) {
      if (sh.k === "stripes") { const c = Math.cos(sh.a), s = Math.sin(sh.a), u = c * (x - sh.cx) + s * (y - sh.cy); const band = Math.floor((u + sh.hx) / (sh.period / 2)); return [SIG, band % 2 ? sh.col2 : sh.col]; }
      return [SIG, sh.col];
    }
    return [0, null];
  }
  /* a 1D pinhole camera on the circle of radius RCAM at angle th, looking at the origin; W pixels across FOV */
  function cameraRays(th) {
    const ox = RCAM * Math.cos(th), oy = RCAM * Math.sin(th), fx = -Math.cos(th), fy = -Math.sin(th), rx = -fy, ry = fx;
    const f = (W / 2) / Math.tan(FOV / 2), rays = [];
    for (let p = 0; p < W; p++) { const u = (p + 0.5 - W / 2) / f; let dx = fx + u * rx, dy = fy + u * ry; const n = Math.hypot(dx, dy); dx /= n; dy /= n; rays.push(ray(ox, oy, dx, dy)); }
    return rays;
  }
  /* near and far: where the ray enters and leaves the disc of radius RC that holds the scene */
  function ray(ox, oy, dx, dy) {
    const b = ox * dx + oy * dy, c = ox * ox + oy * oy - RC * RC, disc = b * b - c;
    if (disc <= 0) return { ox, oy, dx, dy, near: 0, far: 0, hit: false };
    const q = Math.sqrt(disc); return { ox, oy, dx, dy, near: Math.max(0, -b - q), far: -b + q, hit: true };
  }
  /* ground truth by fine quadrature (4,000 samples per ray, error far below the model's) */
  function renderTrue(r) {
    const out = [0, 0, 0]; if (!r.hit) return out;
    const n = 4000, d = (r.far - r.near) / n; let T = 1;
    for (let i = 0; i < n; i++) {
      const t = r.near + (i + 0.5) * d, [sg, col] = truth(r.ox + t * r.dx, r.oy + t * r.dy);
      if (sg > 0) { const a = 1 - Math.exp(-sg * d); for (let c = 0; c < 3; c++) out[c] += T * a * col[c]; T *= 1 - a; if (T < 1e-6) break; }
    }
    return out;
  }
  /* held-out cameras sit halfway between two training cameras */
  function testAngle(k) { return 2 * Math.PI * (Math.floor(k * NTRAIN / NTEST) + 0.5) / NTRAIN; }
  function dataset() {
    const train = [], test = [];
    for (let k = 0; k < NTRAIN; k++) for (const r of cameraRays(2 * Math.PI * k / NTRAIN)) { r.cam = k; r.rgb = renderTrue(r); train.push(r); }
    for (let k = 0; k < NTEST; k++) for (const r of cameraRays(testAngle(k))) { r.cam = k; r.rgb = renderTrue(r); test.push(r); }
    return { train, test };
  }
  /* positional encoding: (x, y) then sin and cos of 2^k pi x and 2^k pi y for k < L */
  function encDim(L) { return 2 + 4 * L; }
  function encode(x, y, L, e, o) { o = o || 0; e[o] = x; e[o + 1] = y; let f = Math.PI; for (let k = 0; k < L; k++) { const q = o + 2 + 4 * k; e[q] = Math.sin(f * x); e[q + 1] = Math.cos(f * x); e[q + 2] = Math.sin(f * y); e[q + 3] = Math.cos(f * y); f *= 2; } return e; }
  /* MLP: D -> H -> H -> 4 with ReLU; outputs raw density and three raw colours */
  function netNew(L, seed) {
    const g = gauss(rngU(seed)), D = encDim(L), mk = (n, sd) => Float64Array.from({ length: n }, () => sd ? g() * sd : 0);
    const net = { L, D, W1: mk(H * D, Math.sqrt(2 / D)), b1: mk(H, 0), W2: mk(H * H, Math.sqrt(2 / H)), b2: mk(H, 0), W3: mk(4 * H, Math.sqrt(1 / H)), b3: mk(4, 0), t: 0 };
    net.keys = ["W1", "b1", "W2", "b2", "W3", "b3"]; net.m = net.keys.map(k => new Float64Array(net[k].length)); net.v = net.keys.map(k => new Float64Array(net[k].length));
    net.nParams = net.keys.reduce((s, k) => s + net[k].length, 0);
    return net;
  }
  const softplus = (z) => z > 20 ? z : Math.log1p(Math.exp(z)), sigm = (z) => 1 / (1 + Math.exp(-z));
  /* forward one point; the encoding and both hidden layers are written into ws.E, ws.H1, ws.H2 at slot k (kept for the backward pass) */
  function fwd(net, x, y, ws, k) {
    k = k || 0;
    const D = net.D, e = ws.E, h1 = ws.H1, h2 = ws.H2, o = ws.o, eo = k * D, ho = k * H, W1 = net.W1, W2 = net.W2, W3 = net.W3, b1 = net.b1, b2 = net.b2, b3 = net.b3;
    encode(x, y, net.L, e, eo);
    for (let j = 0; j < H; j++) { let s = b1[j]; const r = j * D; for (let i = 0; i < D; i++) s += W1[r + i] * e[eo + i]; h1[ho + j] = s > 0 ? s : 0; }
    for (let j = 0; j < H; j++) { let s = b2[j]; const r = j * H; for (let i = 0; i < H; i++) s += W2[r + i] * h1[ho + i]; h2[ho + j] = s > 0 ? s : 0; }
    for (let j = 0; j < 4; j++) { let s = b3[j]; const r = j * H; for (let i = 0; i < H; i++) s += W3[r + i] * h2[ho + i]; o[j] = s; }
    return o;
  }
  function workspace(net) {
    return { o: new Float64Array(4), g2: new Float64Array(H), g1: new Float64Array(H), go: new Float64Array(4), out: new Float64Array(3), gC: new Float64Array(3), suf: new Float64Array(3),
      ts: new Float64Array(S), sg: new Float64Array(S), cl: new Float64Array(3 * S), w: new Float64Array(S), dl: new Float64Array(S), Ta: new Float64Array(S + 1), Z: new Float64Array(S),
      E: new Float64Array(S * net.D), H1: new Float64Array(S * H), H2: new Float64Array(S * H) };
  }
  /* backward one point (slot k) given dL/d(raw outputs) go[4], accumulating into G */
  function bwd(net, ws, k, go, G) {
    const D = net.D, e = ws.E, h1 = ws.H1, h2 = ws.H2, g2 = ws.g2, g1 = ws.g1, eo = k * D, ho = k * H, W2 = net.W2, W3 = net.W3, gW1 = G.W1, gW2 = G.W2, gW3 = G.W3;
    g2.fill(0);
    for (let j = 0; j < 4; j++) { const gj = go[j]; if (gj === 0) continue; G.b3[j] += gj; const r = j * H; for (let i = 0; i < H; i++) { gW3[r + i] += gj * h2[ho + i]; g2[i] += gj * W3[r + i]; } }
    g1.fill(0);
    for (let j = 0; j < H; j++) { if (h2[ho + j] <= 0) continue; const gj = g2[j]; G.b2[j] += gj; const r = j * H; for (let i = 0; i < H; i++) { gW2[r + i] += gj * h1[ho + i]; g1[i] += gj * W2[r + i]; } }
    for (let j = 0; j < H; j++) { if (h1[ho + j] <= 0) continue; const gj = g1[j]; G.b1[j] += gj; const r = j * D; for (let i = 0; i < D; i++) gW1[r + i] += gj * e[eo + i]; }
  }
  /* render one ray: S equal intervals between near and far, one sample in each (a uniform random point when training, the midpoint when u is null).
     Returns [r, g, b, opacity, expected depth]; with G, also adds the gradient of the squared error (times scale) and returns the loss in slot 5 */
  function renderRay(net, r, u, ws, target, G, scale) {
    const n = S, out = ws.out; out.fill(0);
    if (!r.hit) { let loss = 0; if (G) for (let c = 0; c < 3; c++) loss += target[c] * target[c]; return [0, 0, 0, 0, 0, loss]; }
    const len = (r.far - r.near) / n, ts = ws.ts, sg = ws.sg, cl = ws.cl, w = ws.w, dl = ws.dl, Ta = ws.Ta, Z = ws.Z;
    for (let i = 0; i < n; i++) ts[i] = r.near + (i + (u ? u() : 0.5)) * len;
    for (let i = 0; i < n; i++) dl[i] = len; /* each sample stands for its whole interval */
    let T = 1, acc = 0, depth = 0;
    for (let i = 0; i < n; i++) {
      const o = fwd(net, r.ox + ts[i] * r.dx, r.oy + ts[i] * r.dy, ws, i);
      sg[i] = softplus(o[0]); Z[i] = o[0]; for (let c = 0; c < 3; c++) cl[3 * i + c] = sigm(o[1 + c]);
      const a = 1 - Math.exp(-sg[i] * dl[i]); Ta[i] = T; w[i] = T * a; T *= 1 - a;
      for (let c = 0; c < 3; c++) out[c] += w[i] * cl[3 * i + c]; acc += w[i]; depth += w[i] * ts[i];
    }
    if (!G) return [out[0], out[1], out[2], acc, depth, 0];
    const gC = ws.gC; let loss = 0;
    for (let c = 0; c < 3; c++) { const d = out[c] - target[c]; loss += d * d; gC[c] = 2 * d * scale; }
    /* dC/dsigma_k = delta_k (T_{k+1} c_k - sum_{i>k} w_i c_i), with suffix sums of w_i c_i (math deep-dive M2) */
    const suf = ws.suf, go = ws.go; suf.fill(0); Ta[n] = T;
    for (let k = n - 1; k >= 0; k--) {
      const Tk1 = Ta[k + 1]; let gs = 0;
      for (let c = 0; c < 3; c++) gs += gC[c] * dl[k] * (Tk1 * cl[3 * k + c] - suf[c]);
      go[0] = gs * sigm(Z[k]);
      for (let c = 0; c < 3; c++) { const cc = cl[3 * k + c]; go[1 + c] = gC[c] * w[k] * cc * (1 - cc); }
      bwd(net, ws, k, go, G);
      for (let c = 0; c < 3; c++) suf[c] += w[k] * cl[3 * k + c];
    }
    return [out[0], out[1], out[2], acc, depth, loss];
  }
  function adam(net, G, lr) {
    net.t++; const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
    net.keys.forEach((k, i) => { const p = net[k], g = G[k], m = net.m[i], v = net.v[i]; for (let j = 0; j < p.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; p[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
  }
  function zeros(net) { const G = {}; net.keys.forEach(k => G[k] = new Float64Array(net[k].length)); return G; }
  let DATA = null;
  const data = () => DATA || (DATA = dataset());
  function psnr(net, rays, ws) { let se = 0, m = 0; for (const r of rays) { const p = renderRay(net, r, null, ws); for (let c = 0; c < 3; c++) { const d = p[c] - r.rgb[c]; se += d * d; m++; } } return -10 * Math.log10(se / m); }
  /* one experiment: a net with L frequencies, trained with batches drawn by the seed */
  function create(seed, L) {
    const net = netNew(L, 1000 * seed + 17), d = data();
    return { seed, L, net, ws: workspace(net), u: rngU(seed * 7919 + 3), step: 0, steps: STEPS, hist: [], train: d.train, test: d.test };
  }
  function advance(X) {
    const G = zeros(X.net), lr = LR * Math.pow(LR_END / LR, X.step / X.steps), sc = 1 / (3 * BS); let loss = 0;
    for (let b = 0; b < BS; b++) { const r = X.train[Math.floor(X.u() * X.train.length)]; loss += renderRay(X.net, r, X.u, X.ws, r.rgb, G, sc)[5]; }
    adam(X.net, G, lr); X.step++; X.lastLoss = loss / (3 * BS);
    return X;
  }
  function evaluate(X) { return { step: X.step, train: psnr(X.net, X.train, X.ws), test: psnr(X.net, X.test, X.ws) }; }
  /* learned density on an n x n grid over [-1, 1]^2 */
  function densityGrid(net, n) { const ws = workspace(net), out = new Float64Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -1 + (i + 0.5) * 2 / n, y = 1 - (j + 0.5) * 2 / n; out[j * n + i] = softplus(fwd(net, x, y, ws, 0)[0]); } return out; }
  /* overlap of learned and true occupancy on an n x n grid: IoU of (sigma > SIG / 2) */
  function densityIoU(net, n) { const g = densityGrid(net, n); let i = 0, u = 0; for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const x = -1 + (k + 0.5) * 2 / n, y = 1 - (j + 0.5) * 2 / n, a = truth(x, y)[0] > 0, b = g[j * n + k] > SIG / 2; if (a && b) i++; if (a || b) u++; } return i / u; }
  return { densityIoU, testAngle, SIG, RC, RCAM, FOV, W, NTRAIN, NTEST, S, H, BS, STEPS, LR, LR_END, SHAPES, truth, inside, cameraRays, renderTrue, data, encDim, encode, netNew, fwd, workspace, renderRay, psnr, create, advance, evaluate, densityGrid, softplus };
})();
/* lab core end */

/* widget core begin */
/* one ray from t = NEAR to t = FAR through two slabs of constant density: a thin wall A and a thick box B */
const RAY = (function () {
  const NEAR = 2, FAR = 6, A0 = 3.90, A1 = 3.96, B0 = 4.6, B1 = 5.4;
  const sigmaAt = (t, sA, sB) => (t >= A0 && t < A1) ? sA : (t >= B0 && t < B1) ? sB : 0;
  const which = (t) => (t >= A0 && t < A1) ? 0 : (t >= B0 && t < B1) ? 1 : -1;
  /* exact answer for piecewise-constant density: shares of A, B and the background, and the expected depth */
  function exact(sA, sB) {
    const seg = (a, b, s, T) => { const L = b - a, e = Math.exp(-s * L), w = T * (1 - e); const td = s > 0 ? T * (a * (1 - e) + (1 - e * (1 + s * L)) / s) : 0; return { w, td, T: T * e }; };
    const a = seg(A0, A1, sA, 1), b = seg(B0, B1, sB, a.T);
    const acc = a.w + b.w;
    return { share: [a.w, b.w, b.T], acc, depth: a.td + b.td, surf: acc > 0 ? (a.td + b.td) / acc : NaN };
  }
  /* N samples: the midpoints of N equal intervals (u = null) or one uniform random point in each (stratified) */
  function samples(N, u) { const t = new Float64Array(N), d = (FAR - NEAR) / N; for (let i = 0; i < N; i++) t[i] = NEAR + (i + (u ? u() : 0.5)) * d; return t; }
  /* the piece of ray each sample stands for: from the midpoint with its left neighbour to the midpoint with its right one (NEAR and FAR at the ends) */
  function cells(t) { const n = t.length, d = new Float64Array(n); for (let i = 0; i < n; i++) { const lo = i ? (t[i - 1] + t[i]) / 2 : NEAR, hi = i < n - 1 ? (t[i] + t[i + 1]) / 2 : FAR; d[i] = hi - lo; } return d; }
  /* the quadrature: alpha_i = 1 - exp(-sigma_i delta_i), T_i = prod_{j<i} (1 - alpha_j), w_i = T_i alpha_i */
  function quad(ts, sA, sB) {
    const n = ts.length, w = new Float64Array(n), T = new Float64Array(n + 1), al = new Float64Array(n), sg = new Float64Array(n), dl = cells(ts);
    const share = [0, 0, 0]; let Tc = 1, depth = 0, acc = 0;
    for (let i = 0; i < n; i++) {
      sg[i] = sigmaAt(ts[i], sA, sB);
      al[i] = 1 - Math.exp(-sg[i] * dl[i]); T[i] = Tc; w[i] = Tc * al[i]; Tc *= 1 - al[i];
      const k = which(ts[i]); if (k >= 0) share[k] += w[i]; depth += w[i] * ts[i]; acc += w[i];
    }
    T[n] = Tc; share[2] = Tc;
    return { w, T, al, sg, dl, share, acc, depth, surf: acc > 0 ? depth / acc : NaN };
  }
  /* error of an estimate against the exact answer: half the L1 distance between the shares (0 to 1) */
  const err = (q, ex) => 0.5 * (Math.abs(q.share[0] - ex.share[0]) + Math.abs(q.share[1] - ex.share[1]) + Math.abs(q.share[2] - ex.share[2]));
  /* hierarchical sampling: draw Nf points from the piecewise-constant pdf of the coarse weights (inverse CDF, stratified) */
  function fineSamples(Nc, wc, Nf, u) {
    const n = wc.length, ec = (i) => NEAR + i * (FAR - NEAR) / Nc, cdf = new Float64Array(n + 1); let s = 0;
    for (let i = 0; i < n; i++) { s += wc[i] + 1e-5; cdf[i + 1] = s; }
    const out = new Float64Array(Nf);
    for (let k = 0; k < Nf; k++) {
      const v = (k + (u ? u() : 0.5)) / Nf * s; let i = 0; while (i < n - 1 && cdf[i + 1] < v) i++;
      const f = (v - cdf[i]) / (cdf[i + 1] - cdf[i]); out[k] = ec(i) + f * (ec(i + 1) - ec(i));
    }
    return out;
  }
  /* the fine pass evaluates the coarse and the fine points together, in order */
  const merge = (a, b) => Float64Array.from([...a, ...b]).sort();
  /* what a coarse pass can see of each interval: the density at one point, or its average over the interval (exact for slabs) */
  function binAvgQuad(Nc, sA, sB) {
    const d = (FAR - NEAR) / Nc, ov = (a, b, lo, hi) => Math.max(0, Math.min(b, hi) - Math.max(a, lo)), w = new Float64Array(Nc); let T = 1;
    for (let i = 0; i < Nc; i++) { const lo = NEAR + i * d, hi = lo + d, tau = sA * ov(A0, A1, lo, hi) + sB * ov(B0, B1, lo, hi), a = 1 - Math.exp(-tau); w[i] = T * a; T *= 1 - a; }
    return { w };
  }
  /* one draw of the three estimators at the same total number of density evaluations for uniform and hierarchical */
  function hierDraw(Nc, Nf, sA, sB, u, avg) {
    const sc = samples(Nc, u), qc = quad(sc, sA, sB), pc = avg ? binAvgQuad(Nc, sA, sB) : qc, tf = fineSamples(Nc, pc.w, Nf, u), sh = merge(sc, tf), qh = quad(sh, sA, sB);
    const su = samples(Nc + Nf, u), qu = quad(su, sA, sB);
    return { sc, qc, pc, tf, sh, qh, su, qu };
  }
  function hierStats(Nc, Nf, sA, sB, seed, draws, avg) {
    const u = rngU(seed), ex = exact(sA, sB), m = { c: 0, u: 0, h: 0, cd: 0, ud: 0, hd: 0, miss: 0 };
    for (let k = 0; k < draws; k++) { const r = hierDraw(Nc, Nf, sA, sB, u, avg); m.c += err(r.qc, ex); m.u += err(r.qu, ex); m.h += err(r.qh, ex); m.cd += Math.abs(r.qc.surf - ex.surf); m.ud += Math.abs(r.qu.surf - ex.surf); m.hd += Math.abs(r.qh.surf - ex.surf); if (r.qc.share[0] === 0) m.miss++; }
    for (const k of ["c", "u", "h", "cd", "ud", "hd", "miss"]) m[k] /= draws;
    return m;
  }
  return { NEAR, FAR, A0, A1, B0, B1, sigmaAt, which, exact, binAvgQuad, samples, cells, quad, err, fineSamples, merge, hierDraw, hierStats };
})();
/* multiresolution hash encoding: levels, table size, resolutions -> entries, collisions, memory */
function hashPlan(L, log2T, Nmin, Nmax, F, share) {
  const T = 2 ** log2T, b = L > 1 ? Math.exp((Math.log(Nmax) - Math.log(Nmin)) / (L - 1)) : 1, rows = [];
  let entries = 0;
  for (let l = 0; l < L; l++) {
    const N = Math.floor(Nmin * b ** l + 1e-9), V = (N + 1) ** 3, dense = V <= T, used = Math.min(V, T), keys = V * share;
    const coll = dense ? 0 : 1 - Math.exp(-(keys - 1) / T);
    rows.push({ l, N, V, dense, used, keys, load: dense ? V / T : keys / T, coll }); entries += used;
  }
  const params = entries * F;
  return { T, b, rows, entries, params, bytes: params * 2, denseBytes: (Nmax + 1) ** 3 * F * 2, hashed: rows.filter(r => !r.dense).length };
}
/* widget core end */

/* ================= shared drawing helpers ================= */
/* the scene's three colour channels are painted with three theme colours (false colour), over the page background */
function palette() { return { bg: rgbOf("--bg"), ink: rgbOf("--ink"), C: [rgbOf("--accent"), rgbOf("--good"), rgbOf("--hot")] }; }
function shade(P, v, a) {
  const s = v[0] + v[1] + v[2], out = [0, 0, 0];
  for (let k = 0; k < 3; k++) { const hue = s > 1e-9 ? (v[0] * P.C[0][k] + v[1] * P.C[1][k] + v[2] * P.C[2][k]) / s : P.bg[k]; out[k] = P.bg[k] + Math.max(0, Math.min(1, a)) * (hue - P.bg[k]); }
  return out;
}
function putImage(cv, n, m, pix /* (i, j) -> [r, g, b] */) {
  const g = cv && cv.getContext && cv.getContext("2d"); if (!g || !g.createImageData) return;
  const im = g.createImageData(n, m);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = pix(i, j), o = 4 * (j * n + i); im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0);
}
function path(svg, pts, col, dash, w) { let d = ""; pts.forEach((p, k) => { d += (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: col, "stroke-width": w || 2, "stroke-dasharray": dash || "none", "stroke-linejoin": "round" }, svg); }

/* ================= flatland NeRF lab: user interface ================= */
const Lab = (function () {
  const GRID = 80, EVERY = 100;
  let seed = 1, L = 4, view = 0, testCam = 0, A = null, B = null, raf = 0, running = false, done = false, cacheA = null, firstMs = 0, t0 = 0;
  /* the model without encoding does not depend on the slider: keep it per seed */
  function fresh() { return FN.create(seed, L); }
  function logEval(X) { X.hist.push({ step: X.step, test: FN.psnr(X.net, X.test, X.ws) }); }
  function reset() {
    stop();
    if (cacheA && cacheA.seed === seed) A = cacheA; else { A = FN.create(seed, 0); logEval(A); }
    B = fresh(); logEval(B);
    done = false; render();
  }
  function stepModel(X, budget) { const t = performance.now(); while (X.step < X.steps && performance.now() - t < budget) { FN.advance(X); if (X.step % EVERY === 0) logEval(X); } }
  function frame() {
    const n0 = A.hist.length + B.hist.length;
    stepModel(A, 7); stepModel(B, 7);
    if (A.step >= A.steps && B.step >= B.steps) finishUp();
    /* the maps and the strip cost thousands of network evaluations: redraw them only when a new evaluation was logged */
    render(done || A.hist.length + B.hist.length !== n0);
    if (!done) raf = requestAnimationFrame(frame); else { raf = 0; running = false; $("#nf8Run").textContent = "Train again"; }
  }
  function finishUp() { if (!A.final) { A.final = FN.evaluate(A); A.iou = FN.densityIoU(A.net, 64); cacheA = A; } if (!B.final) { B.final = FN.evaluate(B); B.iou = FN.densityIoU(B.net, 64); } done = true; firstMs = performance.now() - t0; }
  function run() { if (done) reset(); running = true; t0 = performance.now(); $("#nf8Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#nf8Run"); if (b) b.textContent = "Train"; }
  /* train to the end without animation (used by checks) */
  function finish() { stop(); if (done) reset(); t0 = performance.now(); while (A.step < A.steps) { FN.advance(A); if (A.step % EVERY === 0) logEval(A); } while (B.step < B.steps) { FN.advance(B); if (B.step % EVERY === 0) logEval(B); } finishUp(); render(); return { A: A.final, B: B.final, iouA: A.iou, iouB: B.iou, histA: A.hist, histB: B.hist }; }

  function fieldImage(cv, net, P) {
    const ws = FN.workspace(net), n = GRID, cols = [], dens = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -1 + (i + 0.5) * 2 / n, y = 1 - (j + 0.5) * 2 / n, o = FN.fwd(net, x, y, ws, 0); dens.push(FN.softplus(o[0])); cols.push([1, 2, 3].map(k => 1 / (1 + Math.exp(-o[k])))); }
    putImage(cv, n, n, (i, j) => { const k = j * n + i, a = dens[k] / FN.SIG; return view === 0 ? P.bg.map((b, c) => b + Math.min(1, a) * (P.ink[c] - b)) : shade(P, cols[k], a); });
  }
  function truthImage(cv, P) {
    const n = GRID;
    putImage(cv, n, n, (i, j) => { const x = -1 + (i + 0.5) * 2 / n, y = 1 - (j + 0.5) * 2 / n, [s, col] = FN.truth(x, y); if (!s) return P.bg; return view === 0 ? P.ink : shade(P, col, 1); });
  }
  function stripImage(P) {
    const cv = $("#nf8Strip"), d = FN.data(), rays = d.test.filter(r => r.cam === testCam), W = FN.W;
    const rowA = rays.map(r => FN.renderRay(A.net, r, null, A.ws)), rowB = rays.map(r => FN.renderRay(B.net, r, null, B.ws));
    const rows = [rays.map(r => r.rgb), rowA, rowB];
    putImage(cv, W, 3, (i, j) => { const v = rows[j][i], c = [v[0], v[1], v[2]]; return shade(P, c, Math.max(c[0], c[1], c[2])); });
    let se = [0, 0]; rays.forEach((r, i) => { for (let c = 0; c < 3; c++) { se[0] += (rowA[i][c] - r.rgb[c]) ** 2; se[1] += (rowB[i][c] - r.rgb[c]) ** 2; } });
    return se.map(s => -10 * Math.log10(s / (3 * W)));
  }
  function rig() {
    const svg = $("#nf8Rig"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), mut = css("--muted"), line = css("--line"), ink = css("--ink");
    const S = 52, cx = 130, cy = 130, M = (x, y) => [cx + S * x, cy - S * y];
    svgEl("rect", { x: cx - S, y: cy - S, width: 2 * S, height: 2 * S, fill: "none", stroke: line }, svg);
    svgEl("circle", { cx, cy, r: S * FN.RC, fill: "none", stroke: line, "stroke-dasharray": "3 3" }, svg);
    svgEl("circle", { cx, cy, r: S * FN.RCAM, fill: "none", stroke: line, "stroke-dasharray": "1 4" }, svg);
    for (const sh of FN.SHAPES) {
      if (sh.k === "disc") { const [x, y] = M(sh.cx, sh.cy); svgEl("circle", { cx: x, cy: y, r: S * sh.r, fill: mut, opacity: 0.5 }, svg); continue; }
      const c = Math.cos(sh.a), s = Math.sin(sh.a), pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => M(sh.cx + c * u * sh.hx - s * v * sh.hy, sh.cy + s * u * sh.hx + c * v * sh.hy));
      svgEl("polygon", { points: pts.map(p => p.join(",")).join(" "), fill: mut, opacity: 0.5 }, svg);
    }
    /* the chosen held-out camera's field of view */
    const th = FN.testAngle(testCam), [ox, oy] = M(FN.RCAM * Math.cos(th), FN.RCAM * Math.sin(th));
    for (const sgn of [-1, 1]) { const a = th + Math.PI + sgn * FN.FOV / 2, [ex, ey] = M(FN.RCAM * Math.cos(th) + 3 * Math.cos(a), FN.RCAM * Math.sin(th) + 3 * Math.sin(a)); svgEl("line", { x1: ox, y1: oy, x2: ex, y2: ey, stroke: hot, "stroke-width": 1, opacity: 0.7 }, svg); }
    for (let k = 0; k < FN.NTRAIN; k++) { const a = 2 * Math.PI * k / FN.NTRAIN, [x, y] = M(FN.RCAM * Math.cos(a), FN.RCAM * Math.sin(a)); svgEl("circle", { cx: x, cy: y, r: 4, fill: acc }, svg); }
    for (let k = 0; k < FN.NTEST; k++) { const a = FN.testAngle(k), [x, y] = M(FN.RCAM * Math.cos(a), FN.RCAM * Math.sin(a)); svgEl("rect", { x: x - 3.5, y: y - 3.5, width: 7, height: 7, fill: k === testCam ? hot : "none", stroke: hot, "stroke-width": 1.5 }, svg); }
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "16 training cameras (dots), 8 held out (squares)");
    txt(svg, { x: 4, y: 254, class: "rs-n", style: `fill:${ink}` }, `held-out camera ${testCam + 1} of 8, its 60° view`);
  }
  function chart() {
    const svg = $("#nf8Curve"); svg.innerHTML = "";
    const line = css("--line"), mut = css("--muted"), acc = css("--accent"), hot = css("--hot");
    const x0 = 40, x1 = 345, y0 = 22, y1 = 190, lo = 8, hi = 26, X = (s) => x0 + s / FN.STEPS * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    for (let v = 10; v <= 26; v += 4) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); }
    [0, 200, 400, 600, 800].forEach(s => txt(svg, { x: X(s), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, s));
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "PSNR on held-out views (dB)");
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "training steps");
    path(svg, A.hist.map(h => [X(h.step), Y(h.test)]), hot); path(svg, B.hist.map(h => [X(h.step), Y(h.test)]), acc);
    A.hist.concat(B.hist).forEach((h, i) => svgEl("circle", { cx: X(h.step), cy: Y(h.test), r: 2.5, fill: i < A.hist.length ? hot : acc }, svg));
  }
  let vs = [NaN, NaN];
  function render(full) {
    if (full !== false) {
      const P = palette();
      truthImage($("#nf8True"), P); fieldImage($("#nf8A"), A.net, P); fieldImage($("#nf8B"), B.net, P);
      $("#nf8BCap").textContent = `L = ${L} frequencies`;
      vs = stripImage(P); rig();
    }
    chart();
    const last = (X) => X.hist[X.hist.length - 1].test.toFixed(2) + " dB";
    $("#nf8Res").innerHTML = resHTML([
      ["No encoding (L = 0)", done ? A.final.test.toFixed(2) + " dB" : last(A), done ? `train views ${A.final.train.toFixed(2)} dB · density IoU ${A.iou.toFixed(2)} · ${comma(A.net.nParams)} parameters` : `${comma(A.net.nParams)} parameters`],
      [`Encoding, L = ${L}`, done ? B.final.test.toFixed(2) + " dB" : last(B), done ? `train views ${B.final.train.toFixed(2)} dB · density IoU ${B.iou.toFixed(2)} · ${comma(B.net.nParams)} parameters` : `${comma(B.net.nParams)} parameters`],
      ["Progress", done ? "done" : `step ${Math.min(A.step, B.step)} of ${FN.STEPS}`, `seed ${seed}` + (done ? ` · ${(firstMs / 1000).toFixed(1)} s in this browser` : "")]
    ]);
    $("#nf8StripOut").textContent = `This held-out view: no encoding ${vs[0].toFixed(1)} dB, L = ${L} ${vs[1].toFixed(1)} dB.`;
  }
  function init() {
    $("#nf8Run").addEventListener("click", () => { if (!running) run(); });
    $("#nf8Seed").addEventListener("click", () => { seed++; reset(); run(); });
    $("#nf8Cam").addEventListener("click", () => { testCam = (testCam + 1) % FN.NTEST; render(); });
    const sl = $("#nf8L"), out = $("#nf8Lo"); out.textContent = L;
    sl.addEventListener("input", () => { L = Number(sl.value); out.textContent = L; reset(); });
    segInit("nf8View", 0, (v) => { view = v; render(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, finish, state: () => ({ A, B, seed, L }), setSeed: (s) => { seed = s; reset(); }, setL: (l) => { L = l; $("#nf8L").value = l; $("#nf8Lo").textContent = l; reset(); }, nextCam: () => { testCam = (testCam + 1) % FN.NTEST; render(); } };
})();

/* ================= one ray: densities, transmittance, weights ================= */
const Ray = (function () {
  let sA = 20, sB = 2, N = 16, strat = 0, draw = 1, u = null, ts = null;
  const x0 = 34, x1 = 350, X = (t) => x0 + (t - RAY.NEAR) / (RAY.FAR - RAY.NEAR) * (x1 - x0);
  function sample() { u = strat ? rngU(100 + draw) : null; ts = RAY.samples(N, u); }
  function compute() { return { ex: RAY.exact(sA, sB), q: RAY.quad(ts, sA, sB) }; }
  function render() {
    const svg = $("#nf8RaySvg"); svg.innerHTML = "";
    const acc = css("--accent"), good = css("--good"), hot = css("--hot"), mut = css("--muted"), line = css("--line"), ink = css("--ink");
    const top = 26, base = 150, yT = (v) => base - v * (base - top);
    const { ex, q } = compute();
    /* slabs: height shows density up to 40 */
    const slab = (a, b, s, col) => { const h = Math.min(1, s / 40) * (base - top); svgEl("rect", { x: X(a), y: base - h, width: Math.max(1.5, X(b) - X(a)), height: h, fill: col, opacity: 0.45 }, svg); };
    slab(RAY.A0, RAY.A1, sA, acc); slab(RAY.B0, RAY.B1, sB, good);
    svgEl("line", { x1: x0, y1: base, x2: x1, y2: base, stroke: line }, svg);
    for (let t = RAY.NEAR; t <= RAY.FAR + 1e-9; t += 0.5) { svgEl("line", { x1: X(t), y1: base, x2: X(t), y2: base + 4, stroke: line }, svg); if (Math.abs(t - Math.round(t)) < 1e-9) txt(svg, { x: X(t), y: base + 16, "text-anchor": "middle", class: "rs-n" }, t); }
    txt(svg, { x: x1, y: base + 30, "text-anchor": "end", class: "rs-n" }, "distance along the ray t (m)");
    /* exact transmittance */
    const pts = []; for (let k = 0; k <= 400; k++) { const t = RAY.NEAR + k * (RAY.FAR - RAY.NEAR) / 400; let tau = sA * Math.max(0, Math.min(t, RAY.A1) - RAY.A0) + sB * Math.max(0, Math.min(t, RAY.B1) - RAY.B0); pts.push([X(t), yT(Math.exp(-tau))]); }
    path(svg, pts, ink, "none", 1.5);
    /* samples: transmittance before each (dots) and weight (stems) */
    for (let i = 0; i < ts.length; i++) {
      const x = X(ts[i]);
      svgEl("line", { x1: x, y1: base, x2: x, y2: yT(q.w[i]), stroke: hot, "stroke-width": 3 }, svg);
      svgEl("circle", { cx: x, cy: yT(q.T[i]), r: 2.6, fill: "none", stroke: hot, "stroke-width": 1.3 }, svg);
      svgEl("circle", { cx: x, cy: base, r: 1.8, fill: ink }, svg);
    }
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "density (shaded), exact T(t) (line), samples: Tᵢ (rings) and wᵢ (bars)");
    txt(svg, { x: X((RAY.A0 + RAY.A1) / 2), y: top - 2, "text-anchor": "middle", class: "rs-n", style: `fill:${acc}` }, `A: σ = ${sA}`);
    txt(svg, { x: X((RAY.B0 + RAY.B1) / 2), y: top - 2, "text-anchor": "middle", class: "rs-n", style: `fill:${good}` }, `B: σ = ${sB}`);
    txt(svg, { x: x0 - 4, y: yT(1) + 4, "text-anchor": "end", class: "rs-n" }, "1"); txt(svg, { x: x0 - 4, y: base + 4, "text-anchor": "end", class: "rs-n" }, "0");
    const fmt = (s) => s.map(v => pp(v) + "%").join(" / ");
    $("#nf8RayOut").innerHTML = resHTML([
      ["Shares A / B / background", fmt(q.share), `exact ${fmt(ex.share)}`],
      ["Opacity Σwᵢ", q.acc.toFixed(3), `exact ${ex.acc.toFixed(3)}`],
      ["Surface depth Σwᵢtᵢ / Σwᵢ", isFinite(q.surf) ? q.surf.toFixed(3) + " m" : "–", `exact ${ex.surf.toFixed(3)} m`],
      ["Error", pp(RAY.err(q, ex)) + " points", `${N} samples, ${strat ? "stratified (draw " + draw + ")" : "midpoints"}; spacing ${((RAY.FAR - RAY.NEAR) / N).toFixed(3)} m, wall A is ${(RAY.A1 - RAY.A0).toFixed(2)} m thick`]
    ]);
  }
  function init() {
    const a = $("#nf8RayA"), b = $("#nf8RayB");
    const upd = () => { sA = Number(a.value); sB = Number(b.value); $("#nf8RayAo").textContent = sA; $("#nf8RayBo").textContent = sB; render(); };
    a.addEventListener("input", upd); b.addEventListener("input", upd);
    segInit("nf8RayN", N, (v) => { N = v; sample(); render(); });
    const setS = segInit("nf8RayS", 0, (v) => { strat = v; sample(); render(); });
    $("#nf8RayDraw").addEventListener("click", () => { draw++; if (!strat) { strat = 1; setS(1); } sample(); render(); });
    sample(); upd();
  }
  return { init, render, set: (o) => { if (o.sA !== undefined) { sA = o.sA; $("#nf8RayA").value = sA; $("#nf8RayAo").textContent = sA; } if (o.sB !== undefined) { sB = o.sB; $("#nf8RayB").value = sB; $("#nf8RayBo").textContent = sB; } if (o.N) N = o.N; if (o.strat !== undefined) strat = o.strat; if (o.draw) draw = o.draw; sample(); render(); return compute(); } };
})();

/* ================= hierarchical sampling ================= */
const Hier = (function () {
  const sA = 20, sB = 2, DRAWS = 300;
  let Nc = 16, Nf = 32, avg = 1, draw = 1, cur = null, stats = null;
  const x0 = 34, x1 = 350, X = (t) => x0 + (t - RAY.NEAR) / (RAY.FAR - RAY.NEAR) * (x1 - x0);
  function compute() { cur = RAY.hierDraw(Nc, Nf, sA, sB, rngU(500 + draw), avg === 1); stats = RAY.hierStats(Nc, Nf, sA, sB, 11, DRAWS, avg === 1); }
  function render() {
    const svg = $("#nf8HierSvg"); svg.innerHTML = "";
    const acc = css("--accent"), good = css("--good"), hot = css("--hot"), mut = css("--muted"), line = css("--line"), ink = css("--ink");
    const ex = RAY.exact(sA, sB);
    /* lane 1: the density and the coarse weights as a histogram over the coarse intervals */
    const b1 = 110, t1 = 30, d = (RAY.FAR - RAY.NEAR) / Nc, wmax = Math.max(1e-9, ...cur.pc.w);
    svgEl("rect", { x: X(RAY.A0), y: t1 - 6, width: Math.max(1.5, X(RAY.A1) - X(RAY.A0)), height: 198 - t1, fill: acc, opacity: 0.25 }, svg);
    svgEl("rect", { x: X(RAY.B0), y: t1 - 6, width: X(RAY.B1) - X(RAY.B0), height: 198 - t1, fill: good, opacity: 0.18 }, svg);
    for (let i = 0; i < Nc; i++) { const h = cur.pc.w[i] / wmax * (b1 - t1); if (h > 0.3) svgEl("rect", { x: X(RAY.NEAR + i * d) + 0.5, y: b1 - h, width: Math.max(0.5, X(RAY.NEAR + (i + 1) * d) - X(RAY.NEAR + i * d) - 1), height: h, fill: hot, opacity: 0.55 }, svg); }
    svgEl("line", { x1: x0, y1: b1, x2: x1, y2: b1, stroke: line }, svg);
    cur.sc.forEach(t => svgEl("line", { x1: X(t), y1: b1, x2: X(t), y2: b1 + 7, stroke: ink, "stroke-width": 1.5 }, svg));
    txt(svg, { x: 4, y: 14, class: "rs-t" }, `coarse pass: ${Nc} samples (ticks), weights per interval (bars)`);
    /* lane 2: the fine samples drawn from that histogram */
    const b2 = 170;
    svgEl("line", { x1: x0, y1: b2, x2: x1, y2: b2, stroke: line }, svg);
    cur.tf.forEach((t, k) => svgEl("circle", { cx: X(t), cy: b2 - 6 - (k % 3) * 5, r: 2.2, fill: hot }, svg));
    txt(svg, { x: 4, y: 136, class: "rs-t" }, `fine pass: ${Nf} more samples from the weights`);
    for (let t = RAY.NEAR; t <= RAY.FAR + 1e-9; t += 1) txt(svg, { x: X(t), y: b2 + 16, "text-anchor": "middle", class: "rs-n" }, t);
    txt(svg, { x: x1, y: b2 + 30, "text-anchor": "end", class: "rs-n" }, "t (m): wall A shaded at 3.90–3.96, box B at 4.6–5.4");
    const e = (q) => pp(RAY.err(q, ex)) + " points";
    $("#nf8HierOut").innerHTML = resHTML([
      [`Coarse only (${Nc})`, e(cur.qc), `mean over ${DRAWS} draws ${pp(stats.c)} · wall missed by the coarse samples in ${Math.round(100 * stats.miss)}% of draws`],
      [`Uniform (${Nc + Nf})`, e(cur.qu), `mean ${pp(stats.u)} · depth error ${(100 * stats.ud).toFixed(1)} cm`],
      [`Hierarchical (${Nc} + ${Nf})`, e(cur.qh), `mean ${pp(stats.h)} · depth error ${(100 * stats.hd).toFixed(1)} cm`]
    ]);
  }
  function init() {
    segInit("nf8HierC", Nc, (v) => { Nc = v; compute(); render(); });
    segInit("nf8HierF", Nf, (v) => { Nf = v; compute(); render(); });
    segInit("nf8HierAvg", avg, (v) => { avg = v; compute(); render(); });
    $("#nf8HierDraw").addEventListener("click", () => { draw++; compute(); render(); });
    compute(); render();
  }
  return { init, render, set: (o) => { if (o.Nc) Nc = o.Nc; if (o.Nf) Nf = o.Nf; if (o.avg !== undefined) avg = o.avg; if (o.draw) draw = o.draw; compute(); render(); return { cur, stats }; } };
})();

/* ================= hash encoding calculator ================= */
const Hash = (function () {
  let L = 16, lt = 19, ln = 11, share = 1;
  const NMIN = 16, F = 2, SHARES = [1, 0.1, 0.01];
  function compute() { return hashPlan(L, lt, NMIN, 2 ** ln, F, SHARES[share]); }
  function render() {
    const h = compute();
    $("#nf8HLo").textContent = L; $("#nf8HTo").textContent = "2^" + lt + " = " + comma(2 ** lt); $("#nf8HNo").textContent = comma(2 ** ln);
    $("#nf8HashOut").innerHTML = resHTML([
      ["Growth factor b", h.b.toFixed(3), `resolutions ${NMIN} to ${comma(2 ** ln)} over ${L} levels`],
      ["Parameters in the tables", comma(h.params), `${comma(h.entries)} entries × F = ${F} · ${h.hashed} of ${L} levels hashed`],
      ["Memory at half precision", bytes(h.bytes), `a dense grid of F = ${F} features at ${comma(2 ** ln)}³ vertices: ${bytes(h.denseBytes)}`]
    ]);
    const rows = h.rows.map(r => `<tr${r.dense ? "" : ' class="nf8-hashed"'}><td>${r.l}</td><td>${comma(r.N)}</td><td>${r.V >= 1e9 ? (r.V / 1e9).toFixed(1) + " B" : r.V >= 1e6 ? (r.V / 1e6).toFixed(1) + " M" : comma(r.V)}</td><td>${r.dense ? "dense" : "hashed"}</td><td>${r.load < 10 ? r.load.toFixed(2) : comma(r.load)}</td><td>${r.dense ? "0%" : pp(r.coll) + "%"}</td></tr>`).join("");
    $("#nf8HashTab").innerHTML = `<thead><tr><th>level</th><th>resolution N</th><th>vertices (N+1)³</th><th>storage</th><th>keys per slot</th><th>keys sharing a slot</th></tr></thead><tbody>${rows}</tbody>`;
  }
  function init() {
    const a = $("#nf8HL"), b = $("#nf8HT"), c = $("#nf8HN");
    const upd = () => { L = Number(a.value); lt = Number(b.value); ln = Number(c.value); render(); };
    [a, b, c].forEach(e => e.addEventListener("input", upd));
    segInit("nf8HS", 0, (v) => { share = v; render(); });
    upd();
  }
  return { init, render, compute, set: (o) => { if (o.L) { L = o.L; $("#nf8HL").value = L; } if (o.lt) { lt = o.lt; $("#nf8HT").value = lt; } if (o.ln) { ln = o.ln; $("#nf8HN").value = ln; } if (o.share !== undefined) share = o.share; render(); return compute(); } };
})();

/* ================= flashcards, quiz, open-ended questions ================= */
const CARDS = [
  ["The volume-rendering integral", "C = ∫ T(t) σ(t) c(t) dt with T(t) = exp(−∫ σ ds): the expected colour of the point where the ray stops. T is the probability of getting that far, σ dt of stopping in the next step."],
  ["The quadrature", "Ĉ = Σ Tᵢ αᵢ cᵢ, αᵢ = 1 − exp(−σᵢδᵢ), Tᵢ = Π_{j&lt;i} (1 − αⱼ). Exact for constant density and colour over each piece; it is front-to-back alpha compositing, the same sum 3D Gaussian Splatting uses."],
  ["Why the weights sum to at most 1", "wᵢ = Tᵢ − Tᵢ₊₁ telescopes: Σ wᵢ = 1 − T_{N+1}. The remainder is the background's share; Σ wᵢ is the accumulated opacity, Σ wᵢtᵢ the expected depth (meaningless when the weights have several peaks)."],
  ["∂Ĉ/∂σₖ", "δₖ (Tₖ₊₁ cₖ − Σ_{i>k} wᵢcᵢ): more density adds this sample's colour and hides what is behind it. Samples behind an opaque surface get no gradient, so interiors stay unconstrained."],
  ["NeRF's network", "Encoded position through 8 × 256 ReLU layers (skip into the 5th) to density (ReLU) and a feature; feature plus encoded direction through one 128-unit layer to sigmoid RGB. Density from position only; 5 MB of weights."],
  ["Positional encoding", "sin and cos of 2ᵏπp for k &lt; L (L = 10 for position, 4 for direction). Fixes spectral bias: without it NeRF's ablation drops from 31.01 to 28.77 dB. L = 5: 30.59, L = 15: 30.81."],
  ["Spectral bias (NTK view)", "A coordinate MLP's tangent kernel has eigenvalues that fall fast with frequency, so high frequencies converge slowly. Fourier features make the kernel stationary with bandwidth set by the largest frequency; too wide overfits between views."],
  ["Hierarchical sampling", "64 coarse samples give weights; normalise into a piecewise-constant PDF; draw 128 fine samples by inverse CDF; render the fine network at all 192. Ablation: 31.01 dB vs 30.06 for 256 uniform. Fails if the coarse pass misses a surface."],
  ["Integrated positional encoding", "Mip-NeRF encodes a Gaussian fit of the pixel's conical frustum: E[sin(2ᵏx)] = sin(2ᵏμ) exp(−4ᵏσ²/2). Frequencies finer than the footprint fade out: prefiltering, like a mipmap."],
  ["Mip-NeRF 360's three tools", "Contraction x → (2 − 1/‖x‖) x/‖x‖ outside the unit ball (all of space into radius 2); a proposal MLP trained to bound the NeRF's weights; the distortion loss ∬ w(u)w(v)|u − v| against floaters. 27.69 dB on its 360 set."],
  ["Multiresolution hash encoding", "16 levels, resolutions 16 to N_max by a factor b; per level a table of ≤ T entries of F = 2 features (T = 2¹⁴ to 2²⁴); fine levels hashed by XOR of coordinates times primes, collisions unhandled; tiny MLP. Synthetic scenes: 29.26 dB in 5 s, 33.18 in 5 min (RTX 3090)."],
  ["Variants to name", "BARF: joint pose refinement with coarse-to-fine encoding. NeRF-W: per-image appearance and transient heads. D-NeRF/Nerfies: deformation to a canonical space. pixelNeRF: image-conditioned, generalises. NeuS: SDF-based weights, clean surfaces. Block-NeRF: city scale."]
];

const QS = [
  { id: "trans", type: "single", diff: 1,
    stem: "<p>In the volume-rendering integral, what does the transmittance \\(T(t)\\) represent?</p>",
    options: [
      ["The probability that the ray reaches distance t without being stopped", "Correct. T is a survival probability: the exponential of minus the density integrated from the near bound to t."],
      ["The density of the scene at distance t", "That is σ(t). T accumulates σ along the ray; it is not the local density."],
      ["The fraction of light emitted at distance t", "Emission is σ(t)c(t); T says how much of it reaches the camera."],
      ["The colour seen at distance t", "The colour is c; T weights it by visibility from the camera."]
    ], correct: [0], explain: "<p>\\(T(t) = \\exp(-\\int_{t_n}^{t}\\sigma\\,ds)\\), so \\(T(t)\\sigma(t)\\,dt\\) is the probability that the ray stops in [t, t + dt].</p>" },
  { id: "alpha", type: "numeric", diff: 1,
    stem: "<p>A wall has density σ = 20 m⁻¹ and thickness δ = 0.06 m. What is its opacity α, the probability that a ray entering it stops inside? (three decimals)</p>",
    answer: 0.699, tol: 0.005, unit: "",
    mistakes: { "1.2": "That is σδ, the optical depth. The opacity is 1 − exp(−σδ), which stays below 1.", "0.301": "That is the transmittance through the wall, exp(−1.2); the opacity is one minus it." },
    explain: "<p>\\(\\alpha = 1 - e^{-20 \\times 0.06} = 1 - e^{-1.2} = 0.699\\). The one-ray widget's default wall has exactly this opacity.</p>" },
  { id: "weight", type: "numeric", diff: 2,
    stem: "<p>Three samples along a ray have opacities \\(\\alpha_1 = 0.5\\), \\(\\alpha_2 = 0.4\\), \\(\\alpha_3 = 0.8\\). What is the weight \\(w_3\\) of the third sample?</p>",
    answer: 0.24, tol: 0.002, unit: "",
    mistakes: { "0.8": "That is α₃ alone. The weight multiplies it by the transmittance T₃ = (1 − 0.5)(1 − 0.4) = 0.3.", "0.3": "That is T₃, the probability of reaching the third sample; multiply by α₃.", "0.048": "You included the third sample's own (1 − α₃) in its transmittance. T₃ runs over the samples in front of it only (an exclusive product)." },
    explain: "<p>\\(T_3 = (1-0.5)(1-0.4) = 0.3\\) and \\(w_3 = 0.3 \\times 0.8 = 0.24\\). The weights are 0.5, 0.2, 0.24: they sum to 0.94 = 1 − T₄, with T₄ = 0.3 × 0.2 = 0.06 left for the background.</p>" },
  { id: "wprops", type: "multi", diff: 2,
    stem: "<p>For the quadrature weights \\(w_i = T_i\\alpha_i\\) along one ray, which statements are true? Select all that apply.</p>",
    options: [
      ["\\(\\sum_i w_i = 1 - T_{N+1}\\)", "Correct. \\(w_i = T_i - T_{i+1}\\), so the sum telescopes."],
      ["Each weight is between 0 and 1", "Correct. αᵢ ∈ [0, 1) and Tᵢ ∈ (0, 1], so their product is too."],
      ["\\(\\sum_i w_i t_i\\) is always the depth of the nearest surface", "False. It is the mean of the stopping distribution (background counted as 0); with two peaks (glass and the wall behind it, or a floater) it lands between them, on nothing."],
      ["A sample behind an opaque surface receives almost no gradient for its colour", "Correct. \\(\\partial\\hat C/\\partial c_k = w_k\\), and \\(w_k \\approx 0\\) when \\(T_k \\approx 0\\)."],
      ["The weights must sum to exactly 1 for the render to be valid", "False. A sum below 1 means part of the pixel shows the background; the renderer adds \\((1 - \\sum w_i)\\,b\\) for a background colour b."]
    ], correct: [0, 1, 3], explain: "<p>The weights are a sub-probability distribution over where the ray stops; their mass is the opacity and their mean the (biased) expected depth.</p>" },
  { id: "posonly", type: "single", diff: 1,
    stem: "<p>Why does NeRF make density a function of position only, and let only the colour depend on the viewing direction?</p>",
    options: [
      ["So that one geometry must explain all views; otherwise the network could fit each training view with view-specific density", "Correct. Direction-dependent density could place a different billboard in front of each camera and explain any photos without correct geometry."],
      ["Because the direction input would make the network too large", "The direction branch is small either way; the reason is consistency, not size."],
      ["Because density cannot be computed from a direction vector", "It could; the network would happily use it, which is exactly the problem."],
      ["To allow the network to model mirror reflections exactly", "Mirror reflections are what NeRF handles poorly; the design choice is about multi-view consistency of geometry."]
    ], correct: [0], explain: "<p>Removing view dependence from colour too costs about 3.4 dB in NeRF's ablation (31.01 to 27.66), because shiny surfaces change colour with the viewpoint.</p>" },
  { id: "psnr", type: "numeric", diff: 1,
    stem: "<p>A new method halves the mean squared error of the renders. By how many dB does the PSNR rise? (two decimals)</p>",
    answer: 3.01, tol: 0.02, unit: "dB",
    mistakes: { "6.02": "That is a factor of 4 in MSE (or a factor of 2 in RMSE counted as 20 log₁₀). PSNR = −10 log₁₀ MSE.", "0.5": "PSNR is logarithmic: halving the MSE adds 10 log₁₀ 2, not a fraction." },
    explain: "<p>\\(\\Delta = 10\\log_{10}2 = 3.01\\) dB. Conversely, +1 dB is MSE × 0.79.</p>" },
  { id: "hiermiss", type: "single", diff: 2,
    stem: "<p>A NeRF renders a thin chain-link fence badly: most views miss the wires, though they appear in a few training images. Hierarchical sampling is on. Which explanation is most likely?</p>",
    options: [
      ["The coarse pass rarely places weight on the wires, so the fine samples, drawn from the coarse weights, rarely go there either", "Correct. Hierarchical sampling only refines what the coarse pass finds; a structure thinner than the coarse spacing is missed in most steps. More coarse samples or a proposal network trained to bound the weights (Mip-NeRF 360) help."],
      ["The fine network has too many samples", "More fine samples cannot help if none are placed near the wires."],
      ["Positional encoding prevents thin structures", "It is what makes thin structures possible; too few frequencies would blur them, but the symptom here is missing, not blurred."],
      ["The weights sum to more than one near the fence", "They cannot: they telescope to 1 − T."]
    ], correct: [0], explain: "<p>In this lesson's hierarchical widget, 16 point-sampled coarse samples miss a 6 cm wall in 74% of draws, and the hierarchical render is then worse than uniform sampling.</p>" },
  { id: "cumprod", type: "code", diff: 3,
    stem: "<p>A colleague's renderer produces images that are too dark and whose first visible surface is too faint. What is the bug?</p><pre><code>alpha = 1 - torch.exp(-sigma * delta)          # (R, N)\nT = torch.cumprod(1 - alpha, dim=-1)           # (R, N)\nweights = T * alpha\nrgb = (weights[..., None] * color).sum(-2)</code></pre>",
    options: [
      ["alpha should be sigma * delta", "That is the linear approximation; it can exceed 1. The exponential form is correct."],
      ["T must be the exclusive product: T_i = prod over j &lt; i, so shift the cumprod right by one and start at 1", "Correct. The inclusive cumprod multiplies each sample's weight by its own (1 − αᵢ) as well, so a sample with α = 0.9 gets weight 0.09 instead of 0.9: surfaces are faint and the image dark."],
      ["The weights must be normalised to sum to 1", "That would hide the background handling; the fix is the exclusive product, after which the sum is 1 − T naturally."],
      ["cumprod should run over the ray dimension 0", "dim=-1 is the sample axis here; the axis is right, the product is off by one."]
    ], correct: [1], explain: "<p>Standard implementations build \\(T\\) as <code>cumprod</code> of \\([1, 1-\\alpha_1, \\dots, 1-\\alpha_{N-1}]\\). A unit test: a single opaque sample (α = 1) must give weight 1.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put one NeRF training step in order.</p>",
    items: ["Pick a batch of random pixels from the training images and form their rays from the camera poses", "Place stratified coarse samples along each ray and evaluate the coarse network", "Turn the coarse weights into a PDF and draw fine samples", "Evaluate the fine network at coarse and fine samples and composite with the quadrature", "Take the squared error against the true pixel colours (coarse and fine) and step the optimiser"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>Rays, coarse pass, importance sampling, fine pass, loss. Both networks are trained, so the coarse one learns where surfaces are.</p>" },
  { id: "ipe", type: "numeric", diff: 3,
    stem: "<p>In Mip-NeRF's integrated encoding, a frustum's Gaussian has standard deviation s = 0.02 along one axis (in scene units). By what factor is the encoding term \\(\\sin(2^4\\pi x)\\) scaled down? (three decimals)</p>",
    answer: 0.603, tol: 0.005, unit: "",
    mistakes: { "0.364": "You used exp(−ω²s²) without the 1/2. E[sin x] = sin μ · exp(−s²/2) for x ~ N(μ, s²).", "0.397": "That is one minus the factor: the share of the term that is removed. The term is multiplied by exp(−(ωs)²/2) = 0.603." },
    explain: "<p>The argument \\(\\omega x\\) with \\(\\omega = 16\\pi \\approx 50.27\\) has standard deviation \\(\\omega s = 1.005\\), so the factor is \\(e^{-1.005^2/2} = e^{-0.505} = 0.603\\). Frequency \\(2^8\\pi\\) would be scaled by about \\(e^{-129}\\): gone.</p>" },
  { id: "hashmem", type: "numeric", diff: 2,
    stem: "<p>A hash encoding has L = 16 levels, tables of T = 2¹⁹ entries and F = 2 features per entry, stored in half precision. Assuming every level fills its table, how many megabytes (10⁶ bytes) do the tables take? (one decimal)</p>",
    answer: 33.6, tol: 0.2, unit: "MB",
    mistakes: { "67.1": "That is at 4 bytes per number; Instant-NGP stores table entries in half precision (2 bytes).", "16.8": "That is the number of features (2²⁴ ≈ 16.8 million), not bytes; multiply by 2 bytes.", "32": "32 MiB is right in binary units; in 10⁶-byte megabytes it is 33.6." },
    explain: "<p>\\(16 \\times 2^{19} \\times 2 = 2^{24}\\) features × 2 bytes = 33,554,432 bytes ≈ 33.6 MB. Coarse levels with fewer vertices than T are stored densely and smaller, so the real total is a little less (24.4 MB in the widget with N<sub>max</sub> = 2,048).</p>" },
  { id: "contract", type: "single", diff: 2,
    stem: "<p>Mip-NeRF 360 contracts space with \\(\\text{contract}(x) = (2 - 1/\\lVert x\\rVert)\\,x/\\lVert x\\rVert\\) for \\(\\lVert x\\rVert > 1\\). Where does a point at distance 4 from the centre go?</p>",
    options: [
      ["To radius 1.75", "Correct. 2 − 1/4 = 1.75. Distances 2, 4, 10 and ∞ map to 1.5, 1.75, 1.9 and 2."],
      ["To radius 0.25", "That is 1/‖x‖ alone; points outside the unit ball map to radii between 1 and 2."],
      ["To radius 4", "Only the inner unit ball is left unchanged."],
      ["To radius 2", "Only points at infinity reach radius 2."]
    ], correct: [0], explain: "<p>The contraction works like disparity: equal steps in contracted space cover ever larger distances, matching how cameras resolve far content.</p>" },
  { id: "methods", type: "multi", diff: 3,
    stem: "<p>Which statements about the follow-ups to NeRF are correct? Select all that apply.</p>",
    options: [
      ["Mip-NeRF reduces aliasing by encoding a Gaussian approximation of each pixel's conical frustum", "Correct: the integrated positional encoding."],
      ["Instant-NGP resolves hash collisions by linear probing", "False. Collisions are not handled at all; gradients of colliding vertices average, and coarse collision-free levels plus visible-surface gradients make it work."],
      ["Plenoxels reaches almost NeRF's quality on the synthetic scenes without any neural network", "Correct: 31.71 dB against 31.85 for JAXNeRF in its table, in 11 minutes instead of 1.45 days."],
      ["Zip-NeRF combines anti-aliasing with a hash grid by multisampling each frustum and downweighting grid levels finer than the sample's footprint", "Correct. Six multisamples per frustum match its mean and covariance, and each grid level is weighted by how much of the sample's Gaussian fits in one of its cells."],
      ["Mip-NeRF 360's distortion loss encourages each ray's weights to spread evenly along the ray", "False. It penalises spread; it is minimised by one compact peak, which removes floaters."]
    ], correct: [0, 2, 3], explain: "<p>Anti-aliasing (Mip-NeRF), unbounded scenes (Mip-NeRF 360), speed (Plenoxels, TensoRF, Instant-NGP), both (Zip-NeRF).</p>" },
  { id: "pebug", type: "code", diff: 3,
    stem: "<p>After switching datasets, a NeRF that trained well before now renders only blurry colour gradients. The poses are correct. The new scene's coordinates range from −40 to 40 metres. Looking at the encoding, what is the most likely cause?</p><pre><code>def encode(p, L=10):           # p: (..., 3), raw world coordinates\n    out = [p]\n    for k in range(L):\n        out += [torch.sin(2**k * math.pi * p), torch.cos(2**k * math.pi * p)]\n    return torch.cat(out, -1)</code></pre>",
    options: [
      ["The scene was not normalised: with coordinates up to 40, even the lowest frequency oscillates 40 times across the scene and the highest ones alias, so the features are effectively noise to the network", "Correct. Positional encoding assumes coordinates roughly in [−1, 1]. Scale and centre the scene (or contract it, as Mip-NeRF 360 does) before encoding."],
      ["L = 10 is too few frequencies for a large scene", "More frequencies make the aliasing worse; the problem is the scale of the input."],
      ["The raw coordinates p should not be concatenated", "Including p is standard and harmless."],
      ["sin and cos should be swapped", "Their order does not matter to the network."]
    ], correct: [0], explain: "<p>The encoding's frequencies are fixed relative to the coordinate units. Normalising the scene to the unit cube, or contracting it, puts the frequencies where the detail is.</p>" }
];

const OES = [
  { id: "oequad", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive NeRF's rendering quadrature from the volume-rendering integral, then derive the gradient of the rendered colour with respect to one sample's density and explain what it implies for training.",
    model: "<p>Transmittance is a survival probability: over a step dt the ray is stopped with probability σ dt, so dT/dt = −σT and T(t) = exp(−∫σ ds). The probability of stopping in [t, t + dt] is Tσ dt, so the expected colour is C = ∫ T σ c dt. With σ and c constant on piece i of length δᵢ starting at sᵢ, T = Tᵢ e^{−σᵢ(t − sᵢ)} inside it and the piece contributes Tᵢcᵢ(1 − e^{−σᵢδᵢ}) exactly. Writing αᵢ = 1 − e^{−σᵢδᵢ} and Tᵢ = Π_{j&lt;i}(1 − αⱼ) gives Ĉ = Σ Tᵢαᵢcᵢ, front-to-back alpha compositing; the weights wᵢ = Tᵢ − Tᵢ₊₁ telescope to 1 − T_{N+1}.</p><p>Gradient: σₖ enters αₖ (∂αₖ/∂σₖ = δₖ(1 − αₖ)) and every Tᵢ behind it (∂Tᵢ/∂σₖ = −δₖTᵢ), giving ∂Ĉ/∂σₖ = δₖ(Tₖ₊₁cₖ − Σ_{i>k} wᵢcᵢ). Raising density adds this sample's colour and hides what is behind; the network raises density where the sample's colour is better than what lies behind. Implications: samples behind opaque surfaces get no gradient (garbage interiors); view-specific effects can be explained by density near one camera (floaters); the gradient is O(N) per ray with a suffix sum; and the approximation lives entirely in reading σ at one point per piece, so thin structures need short pieces where the weights are.</p>",
    must: ["dT/dt = −σT, T = exp(−∫σ); expected colour ∫Tσc", "Exact integral per constant piece giving αᵢ = 1 − exp(−σᵢδᵢ), Tᵢ = Π(1 − αⱼ)", "∂Ĉ/∂σₖ = δₖ(Tₖ₊₁cₖ − Σ_{i>k} wᵢcᵢ)"],
    nice: ["Weights telescope to 1 − T, background term", "O(N) backward with suffix sums"],
    senior: ["Connects the gradient to floaters, empty interiors and the need for sampling near surfaces; notes the same sum is used by 3D Gaussian Splatting"],
    flags: ["Uses α = σδ without comment", "Treats Tᵢ as including sample i's own opacity"],
    follow: ["What changes if the last interval is infinite?", "How would you get depth from the weights, and when is it wrong?", "Why does the distortion loss help with floaters, in terms of this gradient?"] },
  { id: "oecmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A team wants photorealistic 3D views of rooms captured with a phone. Compare a NeRF-style field (with a hash grid), 3D Gaussian Splatting and a feed-forward reconstruction model for this job.",
    model: "<p>All three start from images with poses (the feed-forward model can estimate poses itself). A hash-grid radiance field (Instant-NGP, Zip-NeRF) optimises a continuous density and colour per scene: strong view interpolation, built-in anti-aliasing in Zip-NeRF, fixed memory of tens of megabytes, minutes to an hour of training, but rendering needs dozens of samples per pixel, so real-time display on a phone is hard and local edits are awkward. Gaussian splatting uses the same compositing sum with explicit Gaussians: real-time rasterised rendering, easy editing and export to viewers, minutes of training, but memory grows with the scene (hundreds of megabytes for large rooms), it needs an SfM initialisation and can alias without extra filtering. A feed-forward model (15.10) predicts pointmaps or Gaussians in one pass from a few images, in seconds, generalises to sparse captures and gives poses, but its quality is bounded by its training data and falls short of per-scene optimisation on fine detail.</p><p>Recommendation: feed-forward for an instant preview and poses, then per-scene Gaussians for the deliverable viewed on phones; a field only if volumetric content or fixed memory matters. Evaluate on held-out views with PSNR, SSIM and LPIPS, and test with the capture quality real users produce.</p>",
    must: ["Per-scene optimisation vs one-pass prediction", "Rendering cost: many samples per pixel vs rasterisation", "Memory profile: fixed tables vs growing Gaussians"],
    nice: ["Editing and export", "Anti-aliasing (Zip-NeRF vs splatting filters)"],
    senior: ["Proposes a pipeline combining them, names evaluation on held-out views and realistic captures, and ties the choice to the device"],
    flags: ["Says NeRF cannot represent view-dependent colour", "Claims feed-forward models need no camera information or training data of similar scenes"],
    follow: ["What happens with 10 photos instead of 200?", "How do you handle a mirror in the room?", "How would you compress the deliverable for the web?"] },
  { id: "oedbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your NeRF of an outdoor statue looks sharp from the training views but novel views show floating blobs near the cameras and a hazy sky. Training PSNR is high. Diagnose and fix.",
    model: "<p>High training PSNR with bad novel views means the model explains the training images with view-specific geometry. Floaters near the cameras are density that reproduces something seen in one or two views: a pose error, an exposure or white-balance change, a moving person, a reflection. The hazy sky means the background is beyond the far bound or unbounded content is being squeezed into a bounded volume, so the network paints it as fog.</p><p>Steps: (1) check the inputs: SfM reprojection errors, the camera layout over the sparse points, exposure metadata; re-run SfM or drop bad frames; lock exposure in future captures. (2) Handle unbounded content with a contraction and disparity-spaced sampling (Mip-NeRF 360) or a background model; set bounds from the SfM points. (3) Add per-image appearance embeddings (NeRF-W) for lighting changes and masks or a transient head for moving objects. (4) Regularise: the distortion loss penalises weight spread along rays and removes floaters; a proposal network or enough coarse samples keeps sampling honest. (5) Evaluate on held-out views, not training views, and look at depth maps, where floaters show clearly.</p>",
    must: ["Training vs held-out gap means view-specific explanations", "Floaters from pose, exposure or transient errors; sky from bounds", "Concrete fixes: SfM check, contraction, appearance codes, distortion loss"],
    nice: ["Depth maps as a diagnostic", "Disparity-spaced sampling"],
    senior: ["Fixes the capture process and inputs first, and sets a held-out evaluation protocol"],
    flags: ["Only proposes a bigger network or more training", "Evaluates on training views"],
    follow: ["How would you tell a pose error from an exposure change?", "What does the distortion loss do to smoke or glass?", "Would Gaussians have the same problem?"] },
  { id: "oesys", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that turns a driving fleet's logs into a camera simulator, so perception can be tested on the same drive seen from a shifted car position. Use radiance fields.",
    model: "<p>Inputs: synchronised multi-camera video, LiDAR, precise ego poses and calibrations. Split the route into overlapping blocks (Block-NeRF) so each field is bounded and can be retrained when the world changes. Static background: a hash-grid field per block with scene contraction for the sky and distance, per-image appearance and exposure embeddings for weather and time of day, pose refinement for residual calibration error, and LiDAR depth as extra supervision where photos are ambiguous. Dynamic actors: remove them from the background with 3D boxes from the perception logs or auto-labels, and model each as its own field in its box frame so it can be moved. Render novel ego poses by compositing background and actors with the same quadrature, with anti-aliasing (multisampled frustums) because shifted views change pixel footprints.</p><p>Validation: held-out cameras and held-out passes; PSNR, SSIM and LPIPS; and, more importantly, whether the perception model's detections and errors match between real and rendered frames (a sim-to-real gap metric), evaluated against how far the shifted pose is from the logged trajectory, since quality falls with distance. Operations: training cost per kilometre, storage per block (tens of megabytes per hash field), versioning when the world changes, and a fallback to real logs where the simulator is not trusted (16.4).</p>",
    must: ["Blocks with appearance and pose handling; dynamic actors separated", "Novel-view rendering of shifted poses with quality that falls with distance", "Validation by perception behaviour, not only image metrics"],
    nice: ["LiDAR depth supervision", "Anti-aliasing for changed footprints"],
    senior: ["Defines the envelope where the simulator is trusted, cost per kilometre, versioning and the sim-to-real metric"],
    flags: ["One NeRF for a whole city", "Ignores moving objects"],
    follow: ["How far from the logged trajectory can you go?", "How would you add a new object that was never logged?", "Would you switch to Gaussians, and what would change?"] },
  { id: "oengp", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Explain Instant-NGP's multiresolution hash encoding: how it works, why collisions are acceptable, what it trades, and where its limits are.",
    model: "<p>The encoding stores features on L = 16 grids whose resolutions grow geometrically from 16 to N_max by b = exp((ln N_max − ln N_min)/(L − 1)). Each level has a table of at most T entries (2¹⁴ to 2²⁴) of F = 2 features; a level with no more vertices than T is stored densely, otherwise a vertex's integer coordinates are hashed by XOR of the coordinates times large primes, modulo T. A point's features are trilinearly interpolated from its cell's 8 corners at every level, concatenated and passed to a tiny MLP (one or two hidden layers of 64 units). Training updates the table entries and the MLP together.</p><p>Collisions are not handled: colliding vertices share a slot and their gradients average. It works because the coarse levels are collision-free and give every point a unique low-resolution code, collisions at different levels are independent, and vertices in empty or occluded space get small gradients, so visible-surface vertices dominate each slot. The trade: memory linear in T (32 MiB at T = 2¹⁹, L = 16, F = 2 in half precision against tens of gigabytes for a dense fine grid) and very cheap lookups instead of a large MLP; on the synthetic NeRF scenes it reaches 29.26 dB in 5 seconds and 33.18 dB in 5 minutes on an RTX 3090. Limits: point sampling aliases (Zip-NeRF fixes it with multisampling and level downweighting), hash noise appears with few views, the representation is not smooth between levels, the speed depends on fused GPU kernels, and editing a scene in a hash table is as hard as in an MLP.</p>",
    must: ["Multiresolution levels, per-level hash tables, trilinear interpolation, tiny MLP", "Why collisions are tolerable: coarse levels, independent levels, gradient dominance", "Memory and speed trade"],
    nice: ["The numbers: L, T, F, the growth factor, training-time table", "Half-precision storage, occupancy grids for empty space"],
    senior: ["Names the limits (aliasing, few views, editing) and what later work did about them"],
    flags: ["Says collisions are resolved by probing or chaining", "Thinks the MLP is large"],
    follow: ["How would you pick T for a phone?", "What would you change for a 2D image or an SDF?", "Why does Zip-NeRF downweight fine levels?"] }
];


Course.lesson({
  id: "m15-l08",
  setup() {
    Lab.init(); Ray.init(); Hier.init(); Hash.init();
    Course.onTheme(() => { Lab.render(); Ray.render(); Hier.render(); Hash.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
