/* Lesson 4.1 · Regularization: why deep nets generalize */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const pathOf = (pts) => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();

/* CORE-START: compute code shared with the Node checks (no DOM in here) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
function rng(seed) { const u = rngU(seed), g = gauss(u); return { u, g }; }

/* --- overfitting lab: 1 -> 32 -> 32 -> 1 tanh network, full-batch Adam, decoupled weight decay, dropout --- */
const OF = (function () {
  const H = 32, LR = 0.01, B1 = 0.9, B2 = 0.999, SIG = 0.3;
  const WDS = [0, 1e-3, 3e-3, 1e-2, 3e-2, 0.1, 0.3, 1, 3];
  const f = (x) => Math.sin(2.5 * x) + 0.3 * x;
  function makeData(n, dataSeed) {
    const r = rng(dataSeed * 977 + 13);
    const xs = [], ys = [];
    for (let i = 0; i < n; i++) { const x = -1.5 + 3 * r.u(); xs.push(x); ys.push(f(x) + SIG * r.g()); }
    const r2 = rng(4242), vx = [], vy = [];
    for (let i = 0; i < 200; i++) { const x = -1.5 + 3 * r2.u(); vx.push(x); vy.push(f(x) + SIG * r2.g()); }
    return { xs, ys, vx, vy };
  }
  function initNet() {
    const r = rng(7);
    const P = {
      W1: Float64Array.from({ length: H }, () => r.g() * Math.sqrt(2 / (1 + H)) * 3), b1: new Float64Array(H).map(() => r.g() * 0.5),
      W2: Float64Array.from({ length: H * H }, () => r.g() * Math.sqrt(2 / (H + H))), b2: new Float64Array(H),
      W3: Float64Array.from({ length: H }, () => r.g() * Math.sqrt(2 / (H + 1))), b3: new Float64Array(1)
    };
    const M = {}, V = {};
    for (const k in P) { M[k] = new Float64Array(P[k].length); V[k] = new Float64Array(P[k].length); }
    return { P, M, V, t: 0 };
  }
  function predict(P, x) {
    const h1 = new Float64Array(H), h2 = new Float64Array(H);
    for (let i = 0; i < H; i++) h1[i] = Math.tanh(P.W1[i] * x + P.b1[i]);
    for (let i = 0; i < H; i++) { let s = P.b2[i]; const o = i * H; for (let j = 0; j < H; j++) s += P.W2[o + j] * h1[j]; h2[i] = Math.tanh(s); }
    let y = P.b3[0]; for (let i = 0; i < H; i++) y += P.W3[i] * h2[i];
    return y;
  }
  const mse = (P, xs, ys) => { let s = 0; for (let i = 0; i < xs.length; i++) { const d = predict(P, xs[i]) - ys[i]; s += d * d; } return s / xs.length; };
  function step(S, D, wd, dp, mr) {
    const { P, M, V } = S, n = D.xs.length, pk = 1 - dp;
    const G = {}; for (const k in P) G[k] = new Float64Array(P[k].length);
    const a1 = new Float64Array(H), h1 = new Float64Array(H), a2 = new Float64Array(H), h2 = new Float64Array(H), m1 = new Float64Array(H), m2 = new Float64Array(H), dz2 = new Float64Array(H);
    for (let s = 0; s < n; s++) {
      const x = D.xs[s];
      for (let i = 0; i < H; i++) { a1[i] = Math.tanh(P.W1[i] * x + P.b1[i]); m1[i] = dp > 0 ? (mr.u() < pk ? 1 / pk : 0) : 1; h1[i] = a1[i] * m1[i]; }
      for (let i = 0; i < H; i++) { let z = P.b2[i]; const o = i * H; for (let j = 0; j < H; j++) z += P.W2[o + j] * h1[j]; a2[i] = Math.tanh(z); m2[i] = dp > 0 ? (mr.u() < pk ? 1 / pk : 0) : 1; h2[i] = a2[i] * m2[i]; }
      let y = P.b3[0]; for (let i = 0; i < H; i++) y += P.W3[i] * h2[i];
      const dy = 2 * (y - D.ys[s]) / n;
      G.b3[0] += dy;
      for (let i = 0; i < H; i++) { G.W3[i] += dy * h2[i]; dz2[i] = dy * P.W3[i] * m2[i] * (1 - a2[i] * a2[i]); G.b2[i] += dz2[i]; }
      for (let i = 0; i < H; i++) { const o = i * H, d = dz2[i]; if (d === 0) continue; for (let j = 0; j < H; j++) G.W2[o + j] += d * h1[j]; }
      for (let j = 0; j < H; j++) { let dh = 0; for (let i = 0; i < H; i++) dh += P.W2[i * H + j] * dz2[i]; const dz1 = dh * m1[j] * (1 - a1[j] * a1[j]); G.W1[j] += dz1 * x; G.b1[j] += dz1; }
    }
    S.t++;
    const c1 = 1 - Math.pow(B1, S.t), c2 = 1 - Math.pow(B2, S.t);
    for (const k in P) {
      const p = P[k], g = G[k], m = M[k], v = V[k], decay = k[0] === "W" ? wd : 0;
      for (let i = 0; i < p.length; i++) {
        m[i] = B1 * m[i] + (1 - B1) * g[i]; v[i] = B2 * v[i] + (1 - B2) * g[i] * g[i];
        p[i] -= LR * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8) + LR * decay * p[i];
      }
    }
  }
  const copyP = (P) => { const o = {}; for (const k in P) o[k] = Float64Array.from(P[k]); return o; };
  /* one training run as a resumable object: call advance(k) to take k steps, recording curves every 20 steps */
  function start(n, wdi, dp, T, dataSeed) {
    const D = makeData(n, dataSeed), S = initNet(), mr = rng(99);
    const run = { D, S, T, wd: WDS[wdi], dp, hist: [], best: null, bestP: null };
    run.advance = (k) => {
      for (let i = 0; i < k && S.t < T; i++) {
        step(S, D, run.wd, dp, mr);
        if (S.t % 20 === 0 || S.t === 1) {
          const h = [S.t, mse(S.P, D.xs, D.ys), mse(S.P, D.vx, D.vy)];
          run.hist.push(h);
          if (!run.best || h[2] < run.best[2]) { run.best = h; run.bestP = copyP(S.P); }
        }
      }
      return S.t >= T;
    };
    return run;
  }
  return { H, SIG, WDS, f, predict, start };
})();

/* --- double descent: random ReLU features, minimum-norm (or ridge) least squares --- */
const DD = (function () {
  const D = 10, NT = 500, K = 5;
  /* Solve (A + lam I) x = b by Cholesky. A is m x m, row stride st. */
  function chol(A, st, m, b, lam) {
    const L = new Float64Array(m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) {
      let s = A[i * st + j] + (i === j ? lam : 0);
      const Li = i * m, Lj = j * m;
      for (let k = 0; k < j; k++) s -= L[Li + k] * L[Lj + k];
      if (i === j) L[Li + i] = Math.sqrt(s > 1e-300 ? s : 1e-300); else L[Li + j] = s / L[Lj + j];
    }
    const y = new Float64Array(m);
    for (let i = 0; i < m; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * m + k] * y[k]; y[i] = s / L[i * m + i]; }
    for (let i = m - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < m; k++) s -= L[k * m + i] * y[k]; y[i] = s / L[i * m + i]; }
    return y;
  }
  /* a task: y = beta . x + noise, x ~ N(0, I_10); n training points and NT test points */
  function makeTask(n, sigma, seed) {
    const tg = gauss(rngU(seed * 7 + 1));
    const v = Array.from({ length: D }, tg), s = Math.hypot(...v), beta = v.map(x => x / s);
    const dg = gauss(rngU(seed * 131 + 7));
    const mk = (m) => { const X = [], Y = []; for (let i = 0; i < m; i++) { const x = Array.from({ length: D }, dg); let t = 0; for (let k = 0; k < D; k++) t += beta[k] * x[k]; X.push(x); Y.push(t + sigma * dg()); } return [X, Y]; };
    const [X, Y] = mk(n), [TX, TY] = mk(NT);
    return { n, X, Y, TX, TY };
  }
  /* one random-feature draw that grows one feature at a time */
  function makeDraw(task, PMAX, fseed) {
    const n = task.n;
    return { fg: gauss(rngU(fseed)), F: new Float64Array(n * PMAX), FT: new Float64Array(NT * PMAX), G: new Float64Array(n * n), C: new Float64Array(PMAX * PMAX), Py: new Float64Array(PMAX), PMAX, p: 0 };
  }
  /* add feature p+1 to a draw and fit; returns train MSE, test MSE and the weight norm */
  function grow(task, dr, lam) {
    const n = task.n, PMAX = dr.PMAX, F = dr.F, FT = dr.FT, j = dr.p, p = j + 1, sd = 1 / Math.sqrt(D);
    const w = Array.from({ length: D }, dr.fg);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++) s += w[k] * task.X[i][k]; s *= sd; F[i * PMAX + j] = s > 0 ? s : 0; }
    for (let i = 0; i < NT; i++) { let s = 0; for (let k = 0; k < D; k++) s += w[k] * task.TX[i][k]; s *= sd; FT[i * PMAX + j] = s > 0 ? s : 0; }
    for (let i = 0; i < n; i++) { const a = F[i * PMAX + j]; if (a === 0) continue; for (let k = 0; k < n; k++) dr.G[i * n + k] += a * F[k * PMAX + j]; }
    for (let k = 0; k <= j; k++) { let s = 0; for (let i = 0; i < n; i++) s += F[i * PMAX + j] * F[i * PMAX + k]; dr.C[j * PMAX + k] = dr.C[k * PMAX + j] = s; }
    { let s = 0; for (let i = 0; i < n; i++) s += F[i * PMAX + j] * task.Y[i]; dr.Py[j] = s; }
    dr.p = p;
    /* features are scaled by 1/sqrt(p), so the ridge strength means the same for every p */
    const c = 1 / p, sc = Math.sqrt(c);
    let wt;
    if (p < n) {
      const A = new Float64Array(p * p); for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) A[a * p + b] = dr.C[a * PMAX + b] * c;
      const b = new Float64Array(p); for (let a = 0; a < p; a++) b[a] = dr.Py[a] * sc;
      wt = chol(A, p, p, b, lam);
    } else {
      const A = new Float64Array(n * n); for (let a = 0; a < n * n; a++) A[a] = dr.G[a] * c;
      const al = chol(A, n, n, task.Y, lam);
      wt = new Float64Array(p); for (let jj = 0; jj < p; jj++) { let s = 0; for (let i = 0; i < n; i++) s += F[i * PMAX + jj] * al[i]; wt[jj] = s * sc; }
    }
    let tr = 0; for (let i = 0; i < n; i++) { let s = 0; for (let jj = 0; jj < p; jj++) s += wt[jj] * F[i * PMAX + jj]; tr += (s * sc - task.Y[i]) ** 2; }
    let te = 0; for (let i = 0; i < NT; i++) { let s = 0; for (let jj = 0; jj < p; jj++) s += wt[jj] * FT[i * PMAX + jj]; te += (s * sc - task.TY[i]) ** 2; }
    let wn = 0; for (const v of wt) wn += v * v;
    return { tr: tr / n, te: te / NT, wn: Math.sqrt(wn) };
  }
  /* a full sweep p = 1 .. 4n, averaged over K feature draws; next() adds one p */
  function sweep(n, sigma, lam, seed) {
    const task = makeTask(n, sigma, seed), PMAX = 4 * n;
    const draws = Array.from({ length: K }, (_, k) => makeDraw(task, PMAX, seed * 1009 + k * 7919 + 3));
    const out = { n, sigma, lam, PMAX, rows: [] };
    out.next = () => {
      if (out.rows.length >= PMAX) return false;
      let tr = 0, te = 0, wn = 0;
      for (const dr of draws) { const r = grow(task, dr, lam); tr += r.tr / K; te += r.te / K; wn += r.wn / K; }
      out.rows.push({ p: out.rows.length + 1, tr, te, wn });
      return out.rows.length < PMAX;
    };
    return out;
  }
  /* summary numbers shown under the chart */
  function summary(sw) {
    const R = sw.rows, n = sw.n;
    if (!R.length) return null;
    let peak = R[0], under = null, last = R[R.length - 1];
    for (const r of R) { if (r.te > peak.te) peak = r; if (r.p <= Math.floor(0.75 * n) && (!under || r.te < under.te)) under = r; }
    return { peak, under, last, done: R.length >= sw.PMAX };
  }
  return { D, K, NT, sweep, summary };
})();

/* --- dropout versus DropBlock on one feature map --- */
const DK = (function () {
  const N = 24;
  function featureMap() {
    const B = [[6, 7, 3.2, 1], [15, 15, 4.5, 0.9], [18, 5, 2.4, 0.7]];
    const a = new Float64Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [cx, cy, r, h] of B) s += h * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r)); a[y * N + x] = Math.min(1, s); }
    return a;
  }
  function maskDropout(u, rate) { const m = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) m[i] = u() < rate ? 0 : 1; return m; }
  /* DropBlock: block centres sampled with probability gamma where a whole block fits (Ghiasi et al., eq. 1) */
  function gammaOf(rate, bs) { return rate / (bs * bs) * (N * N) / ((N - bs + 1) ** 2); }
  function maskDropBlock(u, rate, bs) {
    const g = gammaOf(rate, bs), m = new Uint8Array(N * N).fill(1), h = Math.floor(bs / 2);
    for (let y = h; y < N - (bs - 1 - h); y++) for (let x = h; x < N - (bs - 1 - h); x++) {
      if (u() < g) for (let j = -h; j < bs - h; j++) for (let i = -h; i < bs - h; i++) m[(y + j) * N + x + i] = 0;
    }
    return m;
  }
  /* what a 3x3 neighbourhood can recover: each dropped unit is estimated by the mean of its kept neighbours */
  function evalMask(a, m) {
    let dropped = 0, withNb = 0, errS = 0, sigS = 0;
    const fill = new Float64Array(N * N), has = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (m[i]) { fill[i] = a[i]; has[i] = 1; continue; }
      dropped++;
      let s = 0, c = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const yy = y + j, xx = x + k; if (yy < 0 || yy >= N || xx < 0 || xx >= N || (j === 0 && k === 0)) continue; const q = yy * N + xx; if (m[q]) { s += a[q]; c++; } }
      if (c) { withNb++; fill[i] = s / c; has[i] = 1; } else fill[i] = 0;
      errS += (fill[i] - a[i]) ** 2; sigS += a[i] * a[i];
    }
    return { frac: dropped / (N * N), nb: dropped ? withNb / dropped : 1, rec: sigS ? Math.max(0, 1 - errS / sigS) : 1, fill, has };
  }
  /* averages over many masks, for numbers that do not depend on one draw */
  function average(a, method, rate, bs, count, seed) {
    const u = rngU(seed); let F = 0, NB = 0, R = 0;
    for (let k = 0; k < count; k++) { const m = method ? maskDropBlock(u, rate, bs) : maskDropout(u, rate); const e = evalMask(a, m); F += e.frac / count; NB += e.nb / count; R += e.rec / count; }
    return { frac: F, nb: NB, rec: R };
  }
  return { N, featureMap, maskDropout, maskDropBlock, gammaOf, evalMask, average };
})();
/* CORE-END */

/* ================= overfitting lab (widget) ================= */
const Of = (function () {
  let dataSeed = 1, raf = 0, run = null;
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } const b = $("#ofRun"); if (b) b.textContent = "Train"; }
  function go() {
    stop();
    run = OF.start(+$("#ofN").value, +$("#ofWd").value, +$("#ofDp").value, +$("#ofT").value, dataSeed);
    $("#ofRun").textContent = "Training…";
    const tick = () => {
      const t0 = performance.now(); let done = false;
      while (!done && performance.now() - t0 < 14) done = run.advance(10);
      render();
      if (!done) raf = requestAnimationFrame(tick); else { raf = 0; $("#ofRun").textContent = "Train again"; }
    };
    raf = requestAnimationFrame(tick);
  }
  function render() {
    if (!run) return;
    const { D, S, T, hist, best, bestP } = run;
    const line = css("--line"), mut = css("--muted"), acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), good = css("--good");
    const showEs = $("#ofEs").checked && bestP;
    /* fit */
    const svg = $("#svgOfFit"); svg.innerHTML = "";
    const x0 = 34, x1 = 470, y0 = 26, y1 = 250, X = x => x0 + (x + 1.6) / 3.2 * (x1 - x0), Y = y => y1 - (Math.max(-2.4, Math.min(2.4, y)) + 2.4) / 4.8 * (y1 - y0);
    [-2, -1, 0, 1, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, v); });
    const curve = (fn) => { const pts = []; for (let i = 0; i <= 200; i++) { const x = -1.6 + 3.2 * i / 200; pts.push([X(x), Y(fn(x))]); } return pathOf(pts); };
    svgEl("path", { d: curve(OF.f), fill: "none", stroke: mut, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    if (showEs) svgEl("path", { d: curve(x => OF.predict(bestP, x)), fill: "none", stroke: good, "stroke-width": 2.2 }, svg);
    svgEl("path", { d: curve(x => OF.predict(S.P, x)), fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    D.xs.forEach((x, i) => svgEl("circle", { cx: X(x), cy: Y(D.ys[i]), r: 3.5, fill: hot }, svg));
    /* loss */
    const ls = $("#svgOfLoss"); ls.innerHTML = "";
    const lx0 = 40, lx1 = 470, ly0 = 14, ly1 = 170, lo = -2.3, hi = 0.7;
    const LX = t => lx0 + t / T * (lx1 - lx0), LY = v => { const l = Math.log10(Math.max(v, 1e-6)); return ly1 - (Math.max(lo, Math.min(hi, l)) - lo) / (hi - lo) * (ly1 - ly0); };
    [0.01, 0.1, 1].forEach(v => { svgEl("line", { x1: lx0, y1: LY(v), x2: lx1, y2: LY(v), stroke: line, "stroke-width": 0.5 }, ls); txt(ls, { x: lx0 - 6, y: LY(v) + 4, "text-anchor": "end" }, v); });
    svgEl("line", { x1: lx0, y1: LY(OF.SIG ** 2), x2: lx1, y2: LY(OF.SIG ** 2), stroke: good, "stroke-dasharray": "2 3" }, ls);
    txt(ls, { x: lx1, y: LY(OF.SIG ** 2) + 13, "text-anchor": "end" }, "noise floor 0.09");
    const ln = (k, col) => { if (hist.length > 1) svgEl("path", { d: pathOf(hist.map(h => [LX(h[0]), LY(h[k])])), fill: "none", stroke: col, "stroke-width": 2 }, ls); };
    ln(1, hot); ln(2, acc);
    if (best) { svgEl("line", { x1: LX(best[0]), y1: ly0, x2: LX(best[0]), y2: ly1, stroke: ink, "stroke-dasharray": "4 3" }, ls); txt(ls, { x: Math.min(LX(best[0]) + 4, lx1 - 92), y: ly0 + 10 }, "best validation"); }
    txt(ls, { x: lx1, y: ly1 + 16, "text-anchor": "end" }, `training step (0 to ${T})`);
    $("#ofLeg").innerHTML = [["true function", mut, 1], ["network now", acc], ["early-stopping fit", good, 0, !showEs], ["training points", hot], ["training MSE", hot], ["validation MSE", acc]]
      .filter(r => !r[3]).map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:2px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");
    const last = hist[hist.length - 1];
    let wn = 0; for (const k of ["W1", "W2", "W3"]) for (const v of S.P[k]) wn += v * v;
    if (last) $("#ofRes").innerHTML = resHTML([
      ["Training MSE", last[1].toFixed(3), `step ${S.t} of ${T}`],
      ["Validation MSE", last[2].toFixed(3), `gap ${(last[2] - last[1]).toFixed(3)} · noise floor 0.090`],
      ["Early stopping", best[2].toFixed(3), `best validation, at step ${best[0]}`],
      ["Weight norm ‖W‖", Math.sqrt(wn).toFixed(1), run.wd ? `decoupled decay ${run.wd}` : "no weight decay"]
    ]);
  }
  function labels() {
    $("#ofNOut").textContent = $("#ofN").value; $("#ofDpOut").textContent = (+$("#ofDp").value).toFixed(1); $("#ofTOut").textContent = $("#ofT").value;
    const w = OF.WDS[+$("#ofWd").value]; $("#ofWdOut").textContent = w === 0 ? "0" : String(w);
  }
  function init() {
    ["ofN", "ofWd", "ofDp", "ofT"].forEach(id => { $("#" + id).addEventListener("input", labels); $("#" + id).addEventListener("change", go); });
    $("#ofRun").addEventListener("click", go);
    $("#ofSeed").addEventListener("click", () => { dataSeed++; go(); });
    $("#ofEs").addEventListener("change", render);
    Course.onCleanup(stop);
    labels(); go();
  }
  return { init, render };
})();

/* ================= double-descent lab (widget) ================= */
const Dd = (function () {
  let seed = 1, n = 40, sigma = 0.3, lam = 0, sw = null, raf = 0;
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; const b = $("#ddRun"); if (b) b.textContent = sw && sw.rows.length >= sw.PMAX ? "Run again" : "Run sweep"; }
  function reset() { stop(); sw = DD.sweep(n, sigma, lam, seed); render(); }
  function frame() {
    const t0 = performance.now(); let more = true;
    while (more && performance.now() - t0 < 14) more = sw.next();
    render();
    if (more) raf = requestAnimationFrame(frame); else { raf = 0; $("#ddRun").textContent = "Run again"; }
  }
  function run() { if (raf) return; if (!sw || sw.rows.length >= sw.PMAX) sw = DD.sweep(n, sigma, lam, seed); $("#ddRun").textContent = "Running…"; raf = requestAnimationFrame(frame); }
  const fmtE = (v) => !isFinite(v) ? "∞" : v >= 1000 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(1) : v.toFixed(3);
  function chart(svg, rows, keys, lo, hi, label, ticks) {
    svg.innerHTML = "";
    const line = css("--line"), mut = css("--muted"), ink = css("--ink");
    const x0 = 46, x1 = 470, y0 = 22, y1 = 196, P = sw.PMAX;
    const X = (p) => x0 + (p - 1) / (P - 1) * (x1 - x0), L = Math.log10;
    const Y = (v) => y1 - (Math.max(L(lo), Math.min(L(hi), L(Math.max(v, 1e-300)))) - L(lo)) / (L(hi) - L(lo)) * (y1 - y0);
    txt(svg, { x: 4, y: 12, class: "rs-t" }, label);
    ticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v >= 1000 ? (v / 1000) + "k" : String(v)); });
    svgEl("line", { x1: X(sw.n), y1: y0, x2: X(sw.n), y2: y1, stroke: ink, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X(sw.n) + 4, y: y0 + 10, class: "rs-n" }, `p = n = ${sw.n}`);
    [1, sw.n, 2 * sw.n, 3 * sw.n, 4 * sw.n].forEach(p => txt(svg, { x: X(p), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, p));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "number of random features p");
    keys.forEach(([k, col, dash]) => {
      if (rows.length > 1) svgEl("path", { d: pathOf(rows.map(r => [X(r.p), Y(r[k])])), fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash || "none", "stroke-linejoin": "round" }, svg);
      const off = rows.filter(r => r[k] > hi);
      if (off.length) { const top = off.reduce((a, r) => r[k] > a[k] ? r : a); txt(svg, { x: Math.min(X(top.p) + 5, x1 - 60), y: y0 + 24, class: "rs-n" }, "↑ " + fmtE(top[k])); }
    });
    return { X, Y };
  }
  function render() {
    if (!sw) return;
    const acc = css("--accent"), hot = css("--hot"), good = css("--good"), mut = css("--muted");
    const R = sw.rows;
    const g = chart($("#svgDdErr"), R, [["te", acc], ["tr", hot, "5 3"]], 0.01, 1000, "mean squared error (log scale)", [0.01, 0.1, 1, 10, 100, 1000]);
    if (sigma > 0) { const svg = $("#svgDdErr"); svgEl("line", { x1: 46, y1: g.Y(sigma * sigma), x2: 470, y2: g.Y(sigma * sigma), stroke: good, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: 470, y: g.Y(sigma * sigma) + 13, "text-anchor": "end", class: "rs-n" }, `noise floor ${(sigma * sigma).toFixed(2)}`); }
    chart($("#svgDdNorm"), R, [["wn", mut]], 1, 10000, "norm of the fitted weights ‖w‖ (log scale)", [1, 10, 100, 1000, 10000]);
    $("#ddLeg").innerHTML = [["test MSE", acc], ["training MSE", hot, 1], ["weight norm", mut]].map(([l, c, d]) => `<span class="rs-key"><i style="border-top:2px ${d ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");
    const s = DD.summary(sw);
    if (!s) { $("#ddRes").innerHTML = resHTML([["Press Run sweep", "–", `p = 1 to ${sw.PMAX}, ${DD.K} feature draws each`]]); return; }
    const rows = [];
    rows.push(["Best small model", s.under ? fmtE(s.under.te) : "–", s.under ? `test MSE at p = ${s.under.p} (best for p ≤ ${Math.floor(0.75 * n)})` : "not reached yet"]);
    rows.push(["Highest test error", fmtE(s.peak.te), `at p = ${s.peak.p}` + (s.peak.p === n ? ", the interpolation threshold" : "")]);
    rows.push(["Largest model", fmtE(s.last.te), s.done ? `test MSE at p = ${s.last.p} = 4n` : `step ${R.length} of ${sw.PMAX}`]);
    if (s.done && s.under) rows.push(["Large ÷ best small", (s.last.te / s.under.te).toFixed(2), s.last.te < s.under.te ? "the largest model wins" : "the best small model wins"]);
    $("#ddRes").innerHTML = resHTML(rows);
  }
  function init() {
    segInit("ddN", n, v => { n = +v; reset(); run(); });
    segInit("ddS", sigma, v => { sigma = +v; reset(); run(); });
    segInit("ddL", lam, v => { lam = +v; reset(); run(); });
    $("#ddRun").addEventListener("click", run);
    $("#ddSeed").addEventListener("click", () => { seed++; $("#ddSeedOut").textContent = seed; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= dropout vs DropBlock (widget) ================= */
const Dk = (function () {
  const N = DK.N, a = DK.featureMap();
  let method = 1, bs = 7, maskSeed = 1, cache = {};
  function paint(cv, fn) {
    const g = cv.getContext("2d"), d = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const c = fn(i), o = 4 * i; d.data[o] = c[0]; d.data[o + 1] = c[1]; d.data[o + 2] = c[2]; d.data[o + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  const mix = (c1, c2, t) => [0, 1, 2].map(k => c2[k] * t + c1[k] * (1 - t));
  function render() {
    const rate = +$("#dkR").value; $("#dkROut").textContent = rate.toFixed(2);
    const u = rngU(maskSeed * 101 + 17);
    const m = method ? DK.maskDropBlock(u, rate, bs) : DK.maskDropout(u, rate);
    const e = DK.evalMask(a, m);
    const bg = rgbOf("--sunk"), acc = rgbOf("--accent"), bad = rgbOf("--bad");
    paint($("#dkMap"), i => mix(bg, acc, a[i]));
    paint($("#dkMask"), i => m[i] ? mix(bg, acc, a[i]) : mix(bg, bad, 0.45));
    paint($("#dkFill"), i => e.has[i] ? mix(bg, acc, Math.min(1, e.fill[i])) : mix(bg, bad, 0.8));
    const key = `${method}|${rate}|${bs}`;
    if (!cache[key]) cache[key] = DK.average(a, method, rate, bs, 400, 42);
    const av = cache[key], pc = (v) => (100 * v).toFixed(1) + "%";
    $("#dkRes").innerHTML = resHTML([
      ["Dropped", pc(e.frac), `this mask · ${pc(av.frac)} on average` + (method ? ` · γ = ${DK.gammaOf(rate, bs).toFixed(4)}` : "")],
      ["Dropped units with a kept neighbour", pc(e.nb), `${pc(av.nb)} on average over 400 masks`],
      ["Dropped signal a 3×3 filter recovers", pc(e.rec), `${pc(av.rec)} on average over 400 masks`]
    ]);
    $("#dkB").closest(".ctl").style.opacity = method ? "1" : "0.45";
  }
  function init() {
    segInit("dkM", method, v => { method = +v; render(); });
    segInit("dkB", bs, v => { bs = +v; render(); });
    $("#dkR").addEventListener("input", render);
    $("#dkNew").addEventListener("click", () => { maskSeed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Reading the curves", "Both losses high: underfitting. Training falls, validation turns up: overfitting. Validation bad from the first epoch: suspect a split, leakage or preprocessing bug, or a shift."],
  ["Random labels (Zhang 2017)", "Inception on CIFAR-10 reaches 100% training accuracy on random labels (9.78% test). With real labels: 85.75% test with no explicit regularizer, 89.05% with crops and weight decay. Capacity alone cannot explain generalization."],
  ["Double descent", "Test error falls, peaks where the model can just interpolate (p ≈ n for random features), then falls again. Label noise makes the peak taller; well-tuned ridge or early stopping flattens it."],
  ["Why the peak", "At p = n exactly one solution fits the data, and the smallest singular value of the feature matrix is near zero, so noise is amplified: variance σ²·p/(n − p − 1) below the threshold."],
  ["L2 = Gaussian prior", "Minimize L + (α/2)‖w‖²: MAP with w ~ N(0, σ_p² I). Laplace prior gives L1. SGD: w ← (1 − ηα)w − η∇L, identical to weight decay; Adam: not identical (AdamW, lesson 4.2)."],
  ["Shrinkage filter", "Along a Hessian eigendirection with curvature λᵢ, L2 keeps λᵢ/(λᵢ + α) of the unregularized solution: well-determined directions survive, poorly determined ones vanish."],
  ["Early stopping ≈ L2", "Gradient descent from 0 for τ steps keeps 1 − (1 − ηλᵢ)^τ of each direction; like L2 with α ≈ 1/(ητ). Training longer = weaker regularization."],
  ["Dropout", "Inverted: keep with probability p, scale by 1/p in training, nothing at test. Linear regression: adds (1 − p)/p · Σⱼ (Σₙ xₙⱼ²) wⱼ², an L2 penalty scaled per feature."],
  ["Why dropout fails on conv maps", "Neighbouring activations are strongly correlated, so a dropped unit is recovered from its neighbours. SpatialDropout drops whole channels; DropBlock drops contiguous blocks."],
  ["DropBlock", "γ = (1 − keep)/b² · f²/(f − b + 1)². b = 7, keep 0.9, scheduled from 1. ResNet-50: 76.51 → 78.13% top-1 (dropout 76.80, SpatialDropout 77.41)."],
  ["Implicit regularization", "GD from zero on least squares finds the minimum-norm solution. SGD noise scale ≈ ηN/B. Large batches (Keskar): 0.2 to 5.3 points worse test accuracy, sharper minima."],
  ["SAM", "Minimize max over ‖ε‖ ≤ ρ of L(w + ε); ε̂ = ρ g/‖g‖, ρ = 0.05; two gradients per step. ResNet-152, 400 epochs: 20.9 → 18.4% top-1 error."]
];

/* ================= questions ================= */
const QS = [
  { id: "curve", type: "single", diff: 1,
    stem: "<p>Training loss keeps falling. Validation loss reaches its minimum at epoch 12 and rises after that. What is happening, and what is the cheapest fix?</p>",
    options: [
      ["Underfitting: train longer.", "The model fits the training data better and better; that is the opposite of underfitting, and training longer makes the gap worse."],
      ["Overfitting after epoch 12: keep the checkpoint with the best validation loss, then add data, augmentation or regularization.", "Correct. Checkpoint selection costs nothing; the other levers shrink the gap itself."],
      ["The learning rate is too low.", "A low learning rate slows the training loss too; it does not make validation loss turn upward."],
      ["A data-loading bug.", "Possible in general, but a gap that grows during training is the classic sign of overfitting; a bug usually shows from the first epoch."]
    ], correct: [1],
    explain: "<p>The gap between training and validation grows after the validation minimum. Early stopping (part 2) is the zero-cost answer; it acts like an L2 penalty of strength about 1/(ητ).</p>" },
  { id: "gap0", type: "single", diff: 2,
    stem: "<p>On a medical dataset, validation accuracy is 20 points below training accuracy from the very first epoch. What should you check first?</p>",
    options: [
      ["Add dropout and weight decay.", "Premature. Overfitting develops during training; a gap from the first epoch suggests the validation data differ."],
      ["Whether the split is by patient, whether preprocessing matches between the splits, and whether validation comes from another site or scanner.", "Correct. Rule out leakage, mismatch and shift before regularizing."],
      ["Train for more epochs.", "Does not address a gap that exists before any fitting has happened."],
      ["Lower the batch size.", "Unrelated to an immediate gap."]
    ], correct: [1],
    explain: "<p>A model cannot have memorized the training set after one epoch. An immediate gap points to a data problem: a different distribution, a different pipeline, or (if validation is <i>better</i>) leakage.</p>" },
  { id: "zhang", type: "single", diff: 1,
    stem: "<p>What did Zhang et al. (2017) show by training CNNs on CIFAR-10 with labels replaced by random ones?</p>",
    options: [
      ["The networks could not fit random labels, which proves they learn real structure.", "The opposite: they fit them perfectly."],
      ["The networks reached 100% training accuracy on random labels, so they can memorize anything; a capacity argument therefore cannot explain why they generalize on real labels.", "Correct. Inception: 100% training, 9.78% test (chance is 10%)."],
      ["Random labels act as a strong regularizer.", "Not a finding of the paper."],
      ["Weight decay and dropout prevent fitting random labels.", "They did not; explicit regularizers were neither necessary nor sufficient for generalization."]
    ], correct: [1],
    explain: "<p>Training on random labels took only a small constant factor longer. The same architecture reached 85.75% test accuracy on real labels with no explicit regularizer.</p>" },
  { id: "ddpeak", type: "single", diff: 3,
    stem: "<p>You fit minimum-norm least squares on p random ReLU features of n = 40 training points, for p from 1 to 160. Where is test error highest, and why?</p>",
    options: [
      ["At p = 160: the most parameters overfit the most.", "Past the threshold the minimum-norm solution gets smoother and its norm falls; in the lab the largest model has the lowest error."],
      ["At p = 40: exactly one solution fits the 40 noisy targets, the feature matrix's smallest singular value is near zero, and inverting it amplifies the noise.", "Correct. Both sides of the threshold have room: below it, least squares averages; above it, the minimum-norm choice spreads the fit over many features."],
      ["At p = 1: one feature cannot fit anything.", "p = 1 underfits, but its error is bounded by the variance of y; the peak at p = n is orders of magnitude higher."],
      ["At p = 20 = n/2, where bias and variance are balanced.", "That is the classical U-curve's sweet spot, which is a minimum, not a maximum."]
    ], correct: [1],
    explain: "<p>M5 shows the variance term σ²·p/(n − p − 1) below the threshold and σ²·n/(p − n − 1) above it, for Gaussian features: both blow up at p = n.</p>" },
  { id: "ddnum", type: "numeric", diff: 3,
    stem: "<p>Linear regression with p = 90 Gaussian features and n = 100 training points, noise variance σ² = 1. Least squares adds a variance term of σ²·p/(n − p − 1) to the test error. What is it?</p>",
    answer: 10, tol: 0.01, unit: "",
    mistakes: { 9: "That is p/(n − p). The expectation of the inverse Wishart has n − p − 1 in the denominator.", 0.9: "That is p/n, the variance with well-conditioned features; near the threshold it is much larger.", 11.25: "That is p/(n − p − 2); check the denominator: n − p − 1 = 9." },
    explain: "<p>90/(100 − 90 − 1) = 10: ten times the noise variance, from a model with fewer parameters than data points. At p = 50 it would be 50/49 ≈ 1.02.</p>" },
  { id: "prior", type: "single", diff: 1,
    stem: "<p>From a Bayesian point of view, what does an L2 penalty (α/2)‖w‖² correspond to?</p>",
    options: [
      ["A uniform prior on the weights.", "A flat prior adds nothing to the loss."],
      ["MAP estimation with a zero-mean Gaussian prior; α is the inverse of the prior variance (times the noise variance).", "Correct. −log of a Gaussian density is ‖w‖²/(2σ_p²) plus a constant."],
      ["A Laplace prior.", "That gives an L1 penalty, which produces sparse weights."],
      ["Maximum likelihood with noisier labels.", "Label noise changes the likelihood, not the prior."]
    ], correct: [1],
    explain: "<p>M1 derives it. A wide prior (large σ_p) means a weak penalty.</p>" },
  { id: "shrink", type: "numeric", diff: 2,
    stem: "<p>Near a minimum, a direction with Hessian eigenvalue λᵢ = 0.02 is scaled by λᵢ/(λᵢ + α) under an L2 penalty with α = 0.06. What fraction of the unregularized solution survives along it?</p>",
    answer: 0.25, tol: 0.001, unit: "",
    mistakes: { 0.75: "That is α/(λᵢ + α), the fraction removed.", 0.333: "λᵢ/α is not the formula; use λᵢ/(λᵢ + α)." },
    explain: "<p>0.02/0.08 = 0.25. A direction with λᵢ = 6 would keep 6/6.06 = 0.99. The penalty removes what the data barely determines.</p>" },
  { id: "evalcode", type: "code", diff: 1,
    stem: "<p>Validation accuracy changes from run to run on the same validation set, and it is lower than expected. Why?</p><pre><code>model = nn.Sequential(backbone, nn.Dropout(0.5), nn.Linear(512, 10))\n...\nwith torch.no_grad():\n    for x, y in val_loader:\n        acc += (model(x).argmax(1) == y).float().sum()</code></pre>",
    options: [
      ["<code>torch.no_grad()</code> disables dropout.", "It only stops gradient tracking; layers keep their training behaviour."],
      ["The model is still in training mode: dropout drops half the features at random (and BatchNorm uses batch statistics). Call <code>model.eval()</code> before validating.", "Correct. And <code>model.train()</code> again before the next epoch."],
      ["<code>argmax</code> should be over dimension 0.", "Dimension 1 is the class dimension."],
      ["The dropout rate should be 0.1.", "The rate is not the problem; dropout must be off at evaluation."]
    ], correct: [1],
    explain: "<p>With inverted dropout, evaluation needs no rescaling, only the mode switch.</p>" },
  { id: "dropconv", type: "single", diff: 2,
    stem: "<p>Why does standard dropout regularize convolutional layers much less than fully connected ones?</p>",
    options: [
      ["Convolutional layers have too few parameters to overfit.", "Conv layers can overfit; random-label experiments show it."],
      ["Neighbouring activations in a feature map are strongly correlated, so the next 3×3 convolution recovers a dropped unit from its kept neighbours, and the dropped information still flows.", "Correct. In the widget, a 3×3 neighbour average recovers about 99.6% of the dropped signal at a 20% drop rate."],
      ["Dropout is incompatible with weight sharing.", "Masks are applied to activations, not weights; sharing is unaffected."],
      ["Dropout only works with sigmoid activations.", "It is used with ReLU everywhere."]
    ], correct: [1],
    explain: "<p>SpatialDropout (Tompson et al., 2015) drops whole channels; DropBlock (2018) drops contiguous blocks, so whole regions of a feature vanish together.</p>" },
  { id: "gamma", type: "numeric", diff: 3,
    stem: "<p>DropBlock samples block centres with γ = (1 − keep_prob)/block_size² · feat_size²/(feat_size − block_size + 1)². What is γ for keep_prob = 0.9, block_size = 7 on a 14×14 feature map? Give four decimals.</p>",
    answer: 0.00625, tol: 0.00002, unit: "",
    mistakes: { 0.00204: "That is (1 − keep)/b², without the correction for centres that can only lie where a whole block fits.", 0.1: "That would be the drop rate itself, or the case where feat_size = block_size.", 0.0306: "Divide by block_size squared, 49." },
    explain: "<p>0.1/49 · 196/64 = 0.00625. Each centre removes up to 49 units, and only 8×8 = 64 positions can be centres, so few centres are needed. On a 7×7 map the block covers everything: γ = 0.1, and DropBlock becomes SpatialDropout.</p>" },
  { id: "esnum", type: "numeric", diff: 2,
    stem: "<p>Gradient descent with learning rate η = 0.01 runs τ = 1,000 steps from zero and stops. Which L2 strength α does this roughly resemble (α ≈ 1/(ητ))?</p>",
    answer: 0.1, tol: 0.001, unit: "",
    mistakes: { 10: "Invert: 1/(η·τ) = 1/10.", 0.01: "η·τ = 10, so α ≈ 0.1." },
    explain: "<p>1/(0.01 · 1,000) = 0.1. Stopping at 2,000 steps would resemble α ≈ 0.05: longer training, weaker regularization.</p>" },
  { id: "excl", type: "multi", diff: 2,
    stem: "<p>Which parameters do common CNN recipes leave out of weight decay? Select all that apply.</p>",
    options: [
      ["BatchNorm scale γ and shift β", "Correct. Decaying γ shrinks the features toward zero for no benefit (lesson 3.4)."],
      ["Bias terms", "Correct. One number per channel; they add almost no capacity."],
      ["Convolution weights", "These are decayed. For weights feeding BatchNorm, decay mainly raises the effective learning rate."],
      ["The weights of the final classifier", "Usually decayed; they are not followed by a normalization layer, so decay acts as a real L2 penalty there."]
    ], correct: [0, 1],
    explain: "<p>He et al.'s Bag of Tricks (2019) lists \"no bias decay\" and leaves γ and β undecayed, as do most modern codebases.</p>" },
  { id: "implicit", type: "multi", diff: 3,
    stem: "<p>Which statements about implicit regularization are supported? Select all that apply.</p>",
    options: [
      ["Gradient descent from zero initialization on least squares converges to the minimum-norm solution among all solutions that fit the data.", "True. The iterates never leave the row space of the data matrix."],
      ["Keskar et al. found that large-batch training (10% of the data per batch) reached lower test accuracy than batches of 256 on all six networks they tested.", "True: by 0.2 to 5.3 points, with similar training accuracy."],
      ["Flatness is reparametrization invariant, so a flat minimum always generalizes better.", "False. Dinh et al. (2017) showed that rescaling a ReLU network's layers can make a minimum arbitrarily sharp without changing the function."],
      ["SAM needs about twice the compute per step of SGD.", "True. One gradient finds the worst nearby point, a second gradient is taken there."]
    ], correct: [0, 1, 3],
    explain: "<p>Sharpness is useful but not a law: it depends on parameterization. SAM's gains (for example ResNet-152 at 400 epochs: 20.9% → 18.4% top-1 error) are measured, not guaranteed by theory.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["Ridge regression (L2 penalties)", "Dropout (JMLR paper)", "SpatialDropout", "Fitting random labels (Zhang et al.)", "Deep double descent (Nakkiran et al.)", "Sharpness-aware minimization (SAM)"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "<p>1970 → 2014 → 2014/2015 (arXiv, then CVPR) → 2016/2017 (arXiv, then ICLR) → 2019 → 2020.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "overfit", code: "D", label: "Debug scenario", diff: 1,
    prompt: "Your image classifier reaches 99% training accuracy and 78% validation accuracy. Walk through how you diagnose and fix it.",
    model: `<p><b>1. Confirm it is overfitting.</b> Plot both curves. A gap that grows during training is overfitting; a gap from the first epoch points to the data: a split that leaks (same patient, product or scene in both sets; near-duplicates), different preprocessing for the two splits, a shift between them (another site, camera or period), or label noise in validation.</p>
<p><b>2. Data levers, largest effect first:</b></p>
<ul>
<li>A pretrained backbone (lesson 4.5) if training from scratch.</li>
<li>Augmentation suited to the domain (lesson 4.4): crops, flips, colour; Mixup or CutMix for large models.</li>
<li>More data where errors concentrate: error analysis by class and slice.</li>
</ul>
<p><b>3. Model and training levers:</b> weight decay tuned together with the learning rate; label smoothing; drop path in deep residual nets; DropBlock or dropout in the head; checkpoint selection by validation (early stopping). Do not shrink the model by reflex: past the interpolation threshold larger models often generalize better, and the gap can come from the recipe rather than the size.</p>
<p><b>4. Evaluate properly:</b> tune on validation, report once on an untouched test set, use several seeds or folds when data are small. A few points of gap is normal for a large model; the target is validation accuracy, not a zero gap.</p>`,
    must: ["Looks at the curves and rules out leakage or split problems", "Data-side fixes: pretraining, augmentation, more data", "Explicit regularizers tuned on validation"],
    nice: ["Error analysis by slice", "Checkpoint selection as early stopping"],
    senior: ["Orders the levers by expected effect", "Does not reflexively shrink the model; mentions double descent or recipe effects"],
    flags: ["Only says \"add dropout\"", "Tunes on the test set", "Treats a first-epoch gap as overfitting"],
    follow: ["How would you find near-duplicates across splits?", "What if the gap remains after augmentation and pretraining?", "How does the right regularization strength change as the dataset grows?"] },
  { id: "dropridge", code: "M", label: "Derivation", diff: 2,
    prompt: "Show that dropout on the inputs of a linear regression model is, in expectation, an L2 penalty. How does it differ from plain ridge regression?",
    model: `<p><b>Model.</b> Inverted dropout with keep probability \\(p\\): \\(\\hat y = \\sum_j \\tfrac{m_j}{p} x_j w_j\\), with independent \\(m_j \\sim \\text{Bernoulli}(p)\\).</p>
<p><b>Mean and variance.</b> \\(\\mathbb{E}[m_j/p] = 1\\), so \\(\\mathbb{E}[\\hat y] = x^\\top w\\). \\(\\operatorname{Var}(m_j/p) = p(1-p)/p^2 = (1-p)/p\\), so \\(\\operatorname{Var}(\\hat y) = \\tfrac{1-p}{p}\\sum_j x_j^2 w_j^2\\).</p>
<p><b>Expected loss.</b> For any random prediction, \\(\\mathbb{E}[(y-\\hat y)^2] = (y - \\mathbb{E}\\hat y)^2 + \\operatorname{Var}(\\hat y)\\), so</p>
<p>\\(\\mathbb{E}_m \\sum_n (y_n - \\hat y_n)^2 = \\lVert y - Xw\\rVert^2 + \\tfrac{1-p}{p}\\sum_j \\big(\\textstyle\\sum_n x_{nj}^2\\big) w_j^2.\\)</p>
<p><b>Differences from ridge:</b></p>
<ul>
<li>The penalty is per feature, scaled by the feature's second moment: \\(w^\\top \\operatorname{diag}(X^\\top X)\\, w\\). It equals ridge on standardized features, so rescaling a feature does not change the predictions, unlike plain ridge.</li>
<li>Its strength \\((1-p)/p\\) is 1 at \\(p = 0.5\\) and 0.25 at \\(p = 0.8\\).</li>
<li>Training with sampled masks adds gradient noise on top of the expected penalty.</li>
<li>In deep networks with masks on hidden units, it is not exactly quadratic; Wager et al. (2013) show that for generalized linear models it is, to second order, an L2 penalty scaled by the diagonal of the Fisher information. It also has the ensemble reading (lesson 2.4).</li>
</ul>`,
    must: ["Mean and variance of the dropout prediction", "Bias–variance split of the expected loss giving the penalty", "Per-feature, data-dependent strength"],
    nice: ["(1 − p)/p values", "Equivalence to ridge on standardized features"],
    senior: ["What changes for hidden units and GLMs (Fisher scaling)", "Gradient noise from sampled masks"],
    flags: ["Forgets the 1/p rescaling", "Claims it equals plain ridge exactly"],
    follow: ["What does Gaussian dropout change?", "Why does dropout slow convergence?", "What would MC dropout at test time give you?"] },
  { id: "why", code: "W", label: "Why / mechanism", diff: 3,
    prompt: "Deep networks can memorize random labels, yet generalize well on real data. How do you explain this, and what does it change in how you regularize?",
    model: `<p><b>The observation.</b> Zhang et al. (2017): Inception on CIFAR-10 fits random labels to 100% training accuracy, at only a constant factor more training time. Bounds based on parameter counts or VC dimension must therefore be vacuous: the same network that generalizes on real labels can also fit pure noise.</p>
<p><b>What does the work:</b></p>
<ul>
<li><b>The algorithm picks a solution.</b> Many weight settings fit the training set. Gradient descent from small weights prefers low-norm ones; on least squares it finds exactly the minimum-norm interpolant. SGD noise (scale about ηN/B) pushes toward flatter regions.</li>
<li><b>Double descent.</b> Past the interpolation threshold, extra parameters let the minimum-norm fit spread over many features and become smoother; test error falls again. The peak at the threshold is where noise is fitted with a huge norm.</li>
<li><b>Data structure.</b> Real labels are consistent with simple functions of images; networks fit those patterns first and the noise later (Arpit et al., 2017).</li>
<li><b>Architecture.</b> Convolution, weight sharing and pooling restrict which functions are easy to express.</li>
</ul>
<p><b>Consequences in practice.</b> Do not shrink models by reflex. Rely on data (augmentation, pretraining) and modest explicit regularization tuned on validation. Treat the learning rate and batch size as regularization knobs too. Label noise is dangerous because the network will memorize it: early stopping, robust losses and cleaning matter there. Expect a visible peak only near the threshold and with noisy labels; tuned weight decay or early stopping flattens it.</p>`,
    must: ["States the random-label result", "At least two mechanisms: implicit bias of the optimizer, double descent, data structure, architecture", "A practical consequence"],
    nice: ["Minimum-norm interpolation", "SGD noise and flat minima"],
    senior: ["Label-noise memorization risk and what to do", "Why capacity bounds are vacuous here"],
    flags: ["Claims deep networks cannot overfit", "Explains generalization by parameter count"],
    follow: ["What is double descent and where is its peak?", "How does batch size affect generalization?", "How would you train with 30% label noise?"] },
  { id: "dropvariants", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare dropout, SpatialDropout, DropBlock and drop path (stochastic depth): what each removes, why, and where you would use each in a modern CNN.",
    model: `<ul>
<li><b>Dropout:</b> zeroes single units independently, scaled by 1/p. Works in fully connected layers, where units are not redundant copies of each other. In conv feature maps, neighbouring units are correlated, so the next convolution recovers the dropped value: little regularization. ResNet-50 in the DropBlock paper: 76.51% → 76.80% top-1. Use it in classifier heads and transformer MLPs.</li>
<li><b>SpatialDropout:</b> drops whole channels (one decision per feature map). Nothing in the same channel survives to fill the gap; other channels must carry the information. 77.41% in the same table. Useful in fully convolutional networks with small data (it was proposed for pose estimation).</li>
<li><b>DropBlock:</b> drops contiguous b×b blocks in every channel, with γ chosen to hit a target drop rate, and a keep-probability schedule from 1 down to 0.9. Removes a whole region of a feature, like Cutout but on features and at every layer it is applied to. 78.13% on ResNet-50, +1.6 AP for RetinaNet on COCO. Use in the later stages of CNNs for classification and detection; with b = 1 it is dropout, with b equal to the map size it is SpatialDropout.</li>
<li><b>Drop path / stochastic depth</b> (lesson 3.6): drops a whole residual branch per sample, so the block becomes an identity. Regularizes depth rather than features. Standard in deep residual nets, ConvNeXt and ViTs (rates 0.1 to 0.5).</li>
</ul>
<p><b>Rule:</b> the removed unit must be large enough that the network cannot reconstruct it locally. The more correlated the activations, the bigger the unit you drop.</p>
<p><b>Cautions:</b> keep dropout-style noise after the last BatchNorm or schedule it (variance shift, lesson 3.4); tune the rate together with augmentation.</p>`,
    must: ["What each drops", "The correlation argument for conv maps", "A use case for each"],
    nice: ["ResNet-50 numbers from the DropBlock table", "DropBlock's limits: b = 1 and b = map size"],
    senior: ["The keep-probability schedule and γ", "Interaction with BatchNorm and with augmentation"],
    flags: ["Says dropout works equally in conv layers", "Confuses drop path with DropBlock"],
    follow: ["Why does DropBlock need a schedule?", "Why was DropBlock applied to the skip connections too?", "What would you use in a ViT?"] },
  { id: "ddpaper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Belkin et al. (2019) and Nakkiran et al. (2019) report double descent. Summarize what each showed, and say whether it should change how you choose model size in practice.",
    model: `<p><b>Belkin, Hsu, Ma and Mandal (PNAS 2019).</b> Random Fourier features on a 10,000-image MNIST subset: test error rises to a peak at N = n features, where the minimum-norm solution first interpolates, then falls as N grows, and the kernel limit is best. The norm of the solution peaks at the threshold and falls after it. They found the same shape for two-layer networks (threshold at n·K parameters), random forests and boosting, and named it double descent: the classical U-curve is only the left half.</p>
<p><b>Nakkiran et al. (2019).</b> In deep networks (ResNet-18 of growing width on CIFAR-10 and CIFAR-100, CNNs, transformers): model-wise double descent; epoch-wise double descent (test error falls, rises, falls again in one long run); sample-wise non-monotonicity (4.5 times more data hurt a transformer near its threshold). They define effective model complexity, the largest number of samples the procedure can fit to near-zero error, and place the peak where it equals the dataset size. Label noise makes the peak much stronger; augmentation moves it.</p>
<p><b>Caveats.</b> The peaks are strongest with label noise and no regularization; the training runs were long (thousands of epochs with Adam). Optimal early stopping often removes them, and tuned ridge provably removes them for isotropic linear models (Nakkiran et al., 2020). Peaks in the 1990s literature on linear models predate the name.</p>
<p><b>In practice.</b> (1) Do not pick a model just below the interpolation threshold, and do not conclude that a bigger model "overfits" because a slightly bigger one did worse: check far past the threshold. (2) Regularize: tuned weight decay and early stopping make test error close to monotone in size. (3) Watch label noise: it is what turns the bump into a spike. (4) "More data hurts" can happen near the threshold; adjust model size with data size.</p>`,
    must: ["Belkin's setting and the peak at N = n with minimum-norm fits", "Nakkiran's three kinds (model, epoch, sample)", "The role of label noise and regularization"],
    nice: ["Norm peaking at the threshold", "Effective model complexity"],
    senior: ["Practical consequences for model sizing and tuning", "Prehistory and limits: long training, optimal ridge removes it"],
    flags: ["Says larger models always generalize better", "Places the peak at a fixed parameter count regardless of data size"],
    follow: ["Why does label noise make the peak taller?", "How would you check for epoch-wise double descent in your own training?", "Why does optimal ridge remove the peak?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l01",
  setup() {
    Of.init(); Dd.init(); Dk.init();
    Course.onTheme(() => { Of.render(); Dd.render(); Dk.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
