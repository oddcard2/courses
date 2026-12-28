/* Lesson 16.2 · Data strategy */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

/* AL-CORE-START */
/* Active-learning toy: pure functions, shared by the lesson script and the Node check. */
const ALCore = (function () {
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { return () => { let x = 0; while (x === 0) x = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u()); }; }
  const C = 4;
  /* fixed layout: [x, y, sd, class, weight]; blobs 9 and 10 overlap (two classes share a region); class 3 is the one made rare */
  const BLOBS = [
    [0.15, 0.20, 0.060, 0, 1], [0.45, 0.15, 0.050, 0, 1], [0.80, 0.80, 0.050, 0, 1],
    [0.20, 0.55, 0.060, 1, 1], [0.55, 0.45, 0.055, 1, 1], [0.85, 0.20, 0.050, 1, 1],
    [0.40, 0.80, 0.055, 2, 1], [0.70, 0.60, 0.050, 2, 1], [0.15, 0.85, 0.050, 2, 1],
    [0.62, 0.20, 0.060, 1, 0.7], [0.68, 0.25, 0.060, 0, 0.7],
    [0.92, 0.50, 0.040, 3, 1.5], [0.36, 0.40, 0.040, 3, 1.5]
  ];
  function blobWeights(imb) { return BLOBS.map(b => b[4] * (imb && b[3] === 3 ? 0.06 : 1)); }
  function sample(n, u, g, imb) {
    const w = blobWeights(imb), tot = w.reduce((a, v) => a + v, 0);
    const X = new Float64Array(2 * n), y = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let r = u() * tot, k = 0; while (r > w[k]) { r -= w[k]; k++; }
      const b = BLOBS[k];
      X[2 * i] = Math.min(1, Math.max(0, b[0] + b[2] * g())); X[2 * i + 1] = Math.min(1, Math.max(0, b[1] + b[2] * g())); y[i] = b[3];
    }
    return { X, y, n };
  }
  /* random Fourier features: phi(x) = sqrt(2/D) cos(Wx + b), plus a constant */
  const D = 64, BW = 0.12;
  function makeRFF(u, g) { const W = new Float64Array(2 * D), b = new Float64Array(D); for (let j = 0; j < D; j++) { W[2 * j] = g() / BW; W[2 * j + 1] = g() / BW; b[j] = 2 * Math.PI * u(); } return { W, b }; }
  function feats(rff, X, n) { const F = new Float64Array(n * (D + 1)), s = Math.sqrt(2 / D); for (let i = 0; i < n; i++) { const o = i * (D + 1); for (let j = 0; j < D; j++) F[o + j] = s * Math.cos(rff.W[2 * j] * X[2 * i] + rff.W[2 * j + 1] * X[2 * i + 1] + rff.b[j]); F[o + D] = 1; } return F; }
  const P = D + 1;
  function probs(Wt, F, i, out) { const o = i * P; let m = -1e30; for (let c = 0; c < C; c++) { let v = 0; for (let j = 0; j < P; j++) v += Wt[c * P + j] * F[o + j]; out[c] = v; if (v > m) m = v; } let s = 0; for (let c = 0; c < C; c++) { out[c] = Math.exp(out[c] - m); s += out[c]; } for (let c = 0; c < C; c++) out[c] /= s; return out; }
  /* softmax regression, L2, full-batch gradient descent with momentum, warm start */
  const LAM = 1e-3, LR = 2.0, STEPS = 120;
  function train(Wt, F, idx, lab) {
    const n = idx.length, G = new Float64Array(C * P), V = new Float64Array(C * P), p = new Float64Array(C);
    for (let s = 0; s < STEPS; s++) {
      G.fill(0);
      for (let k = 0; k < n; k++) { const i = idx[k], o = i * P; probs(Wt, F, i, p); p[lab[k]] -= 1; for (let c = 0; c < C; c++) { const d = p[c] / n; if (d === 0) continue; for (let j = 0; j < P; j++) G[c * P + j] += d * F[o + j]; } }
      for (let q = 0; q < C * P; q++) { V[q] = 0.9 * V[q] + G[q] + LAM * Wt[q]; Wt[q] -= LR * 0.1 * V[q]; }
    }
    return Wt;
  }
  function balAcc(Wt, F, y, n) { const hit = new Float64Array(C), cnt = new Float64Array(C), p = new Float64Array(C); for (let i = 0; i < n; i++) { probs(Wt, F, i, p); let b = 0; for (let c = 1; c < C; c++) if (p[c] > p[b]) b = c; cnt[y[i]]++; if (b === y[i]) hit[y[i]]++; } let s = 0, k = 0; for (let c = 0; c < C; c++) if (cnt[c]) { s += hit[c] / cnt[c]; k++; } return { bal: s / k, rare: cnt[3] ? hit[3] / cnt[3] : NaN }; }
  /* k-means++ then Lloyd, on 2-D points, deterministic given u */
  function kmeans(X, n, k, u, iters) {
    const cx = new Float64Array(2 * k), d2 = new Float64Array(n).fill(1e9), a = new Int32Array(n);
    let f = Math.floor(u() * n); cx[0] = X[2 * f]; cx[1] = X[2 * f + 1];
    for (let c = 1; c < k; c++) {
      let s = 0; for (let i = 0; i < n; i++) { const dx = X[2 * i] - cx[2 * c - 2], dy = X[2 * i + 1] - cx[2 * c - 1], d = dx * dx + dy * dy; if (d < d2[i]) d2[i] = d; s += d2[i]; }
      let r = u() * s, i = 0; while (i < n - 1 && r > d2[i]) { r -= d2[i]; i++; } cx[2 * c] = X[2 * i]; cx[2 * c + 1] = X[2 * i + 1];
    }
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) { let b = 0, bd = 1e9; for (let c = 0; c < k; c++) { const dx = X[2 * i] - cx[2 * c], dy = X[2 * i + 1] - cx[2 * c + 1], d = dx * dx + dy * dy; if (d < bd) { bd = d; b = c; } } a[i] = b; }
      const sx = new Float64Array(k), sy = new Float64Array(k), m = new Float64Array(k);
      for (let i = 0; i < n; i++) { sx[a[i]] += X[2 * i]; sy[a[i]] += X[2 * i + 1]; m[a[i]]++; }
      for (let c = 0; c < k; c++) if (m[c]) { cx[2 * c] = sx[c] / m[c]; cx[2 * c + 1] = sy[c] / m[c]; }
    }
    return a;
  }
  /* typicality = 1 / mean distance to the K nearest neighbours inside the same cluster */
  function typical(X, members, K) {
    let best = -1, bt = -1;
    for (const i of members) {
      const ds = []; for (const j of members) if (j !== i) { const dx = X[2 * i] - X[2 * j], dy = X[2 * i + 1] - X[2 * j + 1]; ds.push(Math.sqrt(dx * dx + dy * dy)); }
      ds.sort((p, q) => p - q); const kk = Math.min(K, ds.length); let s = 0; for (let t = 0; t < kk; t++) s += ds[t];
      const ty = kk ? kk / (s + 1e-9) : 0; if (ty > bt) { bt = ty; best = i; }
    }
    return best;
  }
  const STRATS = ["random", "entropy", "margin", "coreset", "typiclust"];
  /* one strategy, one seed, step by step: each step() labels one batch and retrains */
  function makeRun(opt) {
    const { seed, strat, imb, noise, budget, batch, init } = opt;
    const du = rngU(seed * 7919 + 11), dg = gauss(rngU(seed * 104729 + 3));
    const pool = sample(2000, du, dg, imb), test = sample(1500, du, dg, imb);
    const ru = rngU(seed * 31 + 5), rg = gauss(rngU(seed * 37 + 9)), rff = makeRFF(ru, rg);
    const Fp = feats(rff, pool.X, pool.n), Ft = feats(rff, test.X, test.n);
    const nu = rngU(seed * 53 + 17);
    const given = new Int32Array(pool.n); for (let i = 0; i < pool.n; i++) { given[i] = pool.y[i]; if (nu() < noise) { let c = Math.floor(nu() * (C - 1)); if (c >= pool.y[i]) c++; given[i] = c; } }
    const su = rngU(seed * 97 + 41 + STRATS.indexOf(strat) * 1000003), iu = rngU(seed * 211 + 7);
    const labelled = [], lab = [], used = new Uint8Array(pool.n), Wt = new Float64Array(C * P), curve = [], picks = [];
    const mind = new Float64Array(pool.n).fill(1e9);
    const updMin = (i) => { for (let j = 0; j < pool.n; j++) { const dx = pool.X[2 * i] - pool.X[2 * j], dy = pool.X[2 * i + 1] - pool.X[2 * j + 1], d = dx * dx + dy * dy; if (d < mind[j]) mind[j] = d; } };
    const add = (i) => { used[i] = 1; labelled.push(i); lab.push(given[i]); if (strat === "coreset") updMin(i); };
    const pickRandom = (u, k) => { const out = []; while (out.length < k) { const i = Math.floor(u() * pool.n); if (!used[i] && out.indexOf(i) < 0) out.push(i); } return out; };
    function choose(k) {
      if (strat === "random") return pickRandom(su, k);
      if (strat === "coreset") { const out = [], tmp = Float64Array.from(mind); for (let t = 0; t < k; t++) { let b = -1, bd = -1; for (let j = 0; j < pool.n; j++) if (!used[j] && out.indexOf(j) < 0 && tmp[j] > bd) { bd = tmp[j]; b = j; } out.push(b); for (let j = 0; j < pool.n; j++) { const dx = pool.X[2 * b] - pool.X[2 * j], dy = pool.X[2 * b + 1] - pool.X[2 * j + 1], d = dx * dx + dy * dy; if (d < tmp[j]) tmp[j] = d; } } return out; }
      if (strat === "typiclust") {
        const nc = labelled.length + k, a = kmeans(pool.X, pool.n, nc, su, 8), mem = []; for (let c = 0; c < nc; c++) mem.push([]);
        for (let i = 0; i < pool.n; i++) mem[a[i]].push(i);
        const cov = new Uint8Array(nc); for (const i of labelled) cov[a[i]] = 1;
        const order = [...Array(nc).keys()].filter(c => !cov[c] && mem[c].length >= 5).sort((p, q) => mem[q].length - mem[p].length || p - q);
        const out = []; for (const c of order) { if (out.length >= k) break; const t = typical(pool.X, mem[c], 20); if (t >= 0 && !used[t]) out.push(t); }
        if (out.length < k) for (const i of pickRandom(su, k - out.length)) if (out.indexOf(i) < 0) out.push(i);
        return out;
      }
      const sc = new Float64Array(pool.n).fill(-1), p = new Float64Array(C);
      for (let i = 0; i < pool.n; i++) {
        if (used[i]) continue; probs(Wt, Fp, i, p);
        if (strat === "entropy") { let h = 0; for (let c = 0; c < C; c++) if (p[c] > 0) h -= p[c] * Math.log(p[c]); sc[i] = h; }
        else { let a1 = 0, a2 = 0; for (let c = 0; c < C; c++) { if (p[c] > a1) { a2 = a1; a1 = p[c]; } else if (p[c] > a2) a2 = p[c]; } sc[i] = 1 - (a1 - a2); }
      }
      const idx = [...Array(pool.n).keys()].filter(i => !used[i]).sort((x, y) => sc[y] - sc[x] || x - y);
      return idx.slice(0, k);
    }
    function step() {
      if (labelled.length >= budget) return false;
      const ch = labelled.length === 0 ? (strat === "typiclust" ? choose(init) : pickRandom(iu, init)) : choose(Math.min(batch, budget - labelled.length));
      for (const i of ch) add(i); picks.push(ch);
      train(Wt, Fp, labelled, lab); const r = balAcc(Wt, Ft, test.y, test.n); curve.push([labelled.length, r.bal, r.rare]);
      return labelled.length < budget;
    }
    return { step, curve, pool, labelled, lab, given, Wt, rff, picks, opt };
  }
  function run(opt) { const r = makeRun(opt); while (r.step()) { /* next batch */ } return r; }
  /* full-label reference: the same model trained on all 2,000 true labels, in 4 chunks of 120 steps */
  function makeFull(seed, imb) {
    const du = rngU(seed * 7919 + 11), dg = gauss(rngU(seed * 104729 + 3));
    const pool = sample(2000, du, dg, imb), test = sample(1500, du, dg, imb);
    const ru = rngU(seed * 31 + 5), rg = gauss(rngU(seed * 37 + 9)), rff = makeRFF(ru, rg);
    const Fp = feats(rff, pool.X, pool.n), Ft = feats(rff, test.X, test.n), Wt = new Float64Array(C * P);
    const idx = [...Array(pool.n).keys()], lab = Array.from(pool.y); let k = 0, res = null;
    return { step() { if (k < 4) { train(Wt, Fp, idx, lab); k++; } if (k === 4 && !res) res = balAcc(Wt, Ft, test.y, test.n); return !res; }, result: () => res };
  }
  function fullRef(seed, imb) { const f = makeFull(seed, imb); while (f.step()) { /* next chunk */ } return f.result(); }
  return { rngU, gauss, BLOBS, C, D, P, STRATS, sample, makeRFF, feats, probs, train, balAcc, makeRun, run, makeFull, fullRef };
})();
/* AL-CORE-END */

/* DS-CALC-START */
/* Pure calculations for the budget planner, agreement calculator and learning-curve extrapolator. */
const DSCalc = (function () {
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { return () => { let x = 0; while (x === 0) x = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u()); }; }
  /* annotation presets: seconds per unit, unit = object or image, published source */
  const TYPES = [
    { k: "tag", name: "Image tags", t: 20, perImage: true, src: "1 s per class checked × 20 PASCAL classes (Bearman et al. 2016)" },
    { k: "point", name: "Points", t: 2.4, perImage: false, src: "2.4 s median for the first point of a class; 0.9 s for each further one (Bearman et al. 2016)" },
    { k: "box", name: "Boxes, drawn", t: 34.5, perImage: false, src: "25.5 s to draw + 9.0 s to verify (Su et al. 2012, via Papadopoulos et al. 2017)" },
    { k: "xbox", name: "Boxes, extreme clicks", t: 7.0, perImage: false, src: "7.0 s on PASCAL VOC 2007 (Papadopoulos et al. 2017)" },
    { k: "poly", name: "Polygon masks", t: 79, perImage: false, src: "22 worker-hours per 1,000 COCO segmentations ≈ 79 s (Lin et al. 2014)" },
    { k: "sam", name: "SAM-assisted masks", t: 14, perImage: false, src: "34 s falling to 14 s per mask in SAM's assisted-manual stage (Kirillov et al. 2023)" },
    { k: "fine", name: "Dense pixel labels", t: 5400, perImage: true, src: "over 1.5 h per Cityscapes image, with quality control (Cordts et al. 2016)" }
  ];
  const VERIFY_S = 9.0; /* Su et al. 2012 verification step, via Papadopoulos et al. 2017 */
  function budget(o) {
    const units = o.perImage ? o.images : o.images * o.objPer;
    const perUnit = o.assist ? VERIFY_S + (1 - o.accept) * o.t : o.t;
    const labelS = units * o.k * perUnit, reviewS = o.review * units * VERIFY_S;
    const hours = (labelS + reviewS) / 3600, money = hours * o.rate;
    return { units, perUnit, labelH: labelS / 3600, reviewH: reviewS / 3600, hours, money, perImage: money / o.images, months: hours / 160, vendor: units * o.k * o.price };
  }
  function agree(n11, n10, n01, n00) {
    const n = n11 + n10 + n01 + n00; if (!n) return null;
    const po = (n11 + n00) / n, pA = (n11 + n10) / n, pB = (n11 + n01) / n;
    const pe = pA * pB + (1 - pA) * (1 - pB);
    const kappa = pe < 1 ? (po - pe) / (1 - pe) : NaN;
    const pomax = Math.min(pA, pB) + Math.min(1 - pA, 1 - pB), kmax = pe < 1 ? (pomax - pe) / (1 - pe) : NaN;
    const pabak = 2 * po - 1;
    const c1 = 2 * n11 + n10 + n01, c0 = 2 * n00 + n10 + n01;
    const alpha = c1 && c0 ? 1 - (2 * n - 1) * (n10 + n01) / (c1 * c0) : NaN;
    /* positive and negative specific agreement */
    const ppos = 2 * n11 / (2 * n11 + n10 + n01), pneg = 2 * n00 / (2 * n00 + n10 + n01);
    return { n, po, pA, pB, pe, kappa, kmax, pabak, alpha, ppos, pneg };
  }
  /* two annotators box the same square object of side s; every edge is off by N(0, sd) pixels */
  function boxAgree(s, sd, seed, trials) {
    const u = rngU(seed), g = gauss(u); let sum = 0, lo75 = 0, lo50 = 0; const ious = [];
    for (let t = 0; t < trials; t++) {
      const a = [g() * sd, g() * sd, s + g() * sd, s + g() * sd], b = [g() * sd, g() * sd, s + g() * sd, s + g() * sd];
      const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const ar = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]), br = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
      const inter = iw * ih, iou = inter / (ar + br - inter || 1);
      sum += iou; if (iou < 0.75) lo75++; if (iou < 0.5) lo50++; ious.push(iou);
    }
    ious.sort((p, q) => p - q);
    return { mean: sum / trials, lo75: lo75 / trials, lo50: lo50 / trials, median: ious[Math.floor(trials / 2)] };
  }
  /* learning curves: true err(n) = a n^-b + c; noisy measurements at pilot sizes */
  const LC = { a: 0.9, b: 0.35, c: 0.05 };
  const trueErr = (n, p) => p.a * Math.pow(n, -p.b) + p.c;
  function linfit(xs, ys) { const n = xs.length, mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n; let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; } const sl = sxy / sxx; return { sl, ic: my - sl * mx }; }
  /* power law without a floor: log err = log a - b log n */
  function fit2(ns, es) { if (es.some(e => e <= 0)) return null; const f = linfit(ns.map(Math.log), es.map(Math.log)); return { a: Math.exp(f.ic), b: -f.sl, c: 0 }; }
  /* with a floor: grid over c in [0, min err), least squares on the error scale */
  function fit3(ns, es) {
    const m = Math.min(...es); let best = null;
    for (let i = 0; i < 400; i++) {
      const c = m * i / 400, f = linfit(ns.map(Math.log), es.map(e => Math.log(e - c)));
      const p = { a: Math.exp(f.ic), b: -f.sl, c }; if (!(p.b > 0)) continue;
      let sse = 0; for (let k = 0; k < ns.length; k++) sse += (trueErr(ns[k], p) - es[k]) ** 2;
      if (!best || sse < best.sse) best = { ...p, sse };
    }
    return best;
  }
  const need = (p, target) => (p && p.b > 0 && target > p.c) ? Math.pow(p.a / (target - p.c), 1 / p.b) : Infinity;
  function curves(o) {
    /* o: { sizes:[...], testN, target, seed, draws }: each measured error is off by binomial noise of a test set of testN images */
    const out = [];
    for (let d = 0; d < o.draws; d++) {
      const g = gauss(rngU(o.seed * 1009 + d * 7 + 1));
      const es = o.sizes.map(n => { const e = trueErr(n, LC); return Math.max(1e-4, e + Math.sqrt(e * (1 - e) / o.testN) * g()); });
      const f2 = fit2(o.sizes, es), f3 = fit3(o.sizes, es);
      out.push({ es, f2, f3, n2: need(f2, o.target), n3: need(f3, o.target) });
    }
    return { draws: out, nTrue: need(LC, o.target) };
  }
  return { rngU, gauss, TYPES, VERIFY_S, budget, agree, boxAgree, LC, trueErr, fit2, fit3, need, curves };
})();
/* DS-CALC-END */

const comma = (n) => isFinite(n) ? Math.round(n).toLocaleString("en-US") : "never";
const f1 = (x) => (Math.round(x * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const num = (id, d) => { const v = parseFloat($(id).value); return isFinite(v) ? v : d; };

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) { const cv = document.createElement("canvas"); c = cv.getContext && cv.getContext("2d"); }
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (typeof v === "string" && v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = String(v).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();

/* ================= labelling budget planner ================= */
const Bud = (function () {
  const PRICE = [0.05, 0.05, 0.10, 0.10, 0.20, 0.20, NaN];
  let type = 2;
  function setType(v) {
    type = v; const T = DSCalc.TYPES[v];
    $("#dsBudT").value = T.t; $("#dsBudTl").textContent = T.perImage ? "Seconds per image" : "Seconds per object";
    $("#dsBudObj").disabled = T.perImage;
    $("#dsBudPrice").value = isFinite(PRICE[v]) ? PRICE[v].toFixed(2) : "";
    render();
  }
  function render() {
    const T = DSCalc.TYPES[type], acc = num("#dsBudAcc", 70) / 100;
    $("#dsBudAccO").textContent = Math.round(acc * 100) + "%";
    const o = { images: Math.max(1, num("#dsBudN", 10000)), objPer: Math.max(0, num("#dsBudObj", 5)), t: Math.max(0, num("#dsBudT", T.t)), perImage: T.perImage,
      k: Math.max(1, Math.round(num("#dsBudK", 1))), review: Math.min(100, Math.max(0, num("#dsBudRev", 10))) / 100, rate: Math.max(0, num("#dsBudRate", 6)),
      assist: $("#dsBudAssist").checked, accept: acc, price: num("#dsBudPrice", NaN) };
    const r = DSCalc.budget(o), unit = T.perImage ? "images" : "objects";
    $("#dsBudRes").innerHTML = resHTML([
      ["Annotation hours", f1(r.hours), `${f1(r.labelH)} labelling + ${f1(r.reviewH)} review`],
      ["Cost at your rate", "$" + comma(r.money), `$${r.perImage.toFixed(3)} per image`],
      ["Person-months", r.months.toFixed(2), "at 160 hours a month"],
      ["Seconds per label", f1(r.perUnit), o.assist ? `9.0 s check + ${Math.round((1 - acc) * 100)}% redone` : `${comma(r.units)} ${unit}`],
      ["Vendor price check", isFinite(r.vendor) ? "$" + comma(r.vendor) : "–", isFinite(r.vendor) ? `${comma(r.units * o.k)} labels × $${o.price.toFixed(2)}` : "no published per-label price for this type"]
    ]);
    $("#dsBudSrc").textContent = "Preset time: " + T.src + ".";
  }
  function init() {
    segInit("dsBudType", type, setType);
    ["#dsBudN", "#dsBudObj", "#dsBudT", "#dsBudK", "#dsBudRev", "#dsBudRate", "#dsBudPrice", "#dsBudAcc", "#dsBudAssist"].forEach(id => $(id).addEventListener("input", render));
    $("#dsBudAssist").addEventListener("change", render);
    setType(type);
  }
  return { init, render };
})();

/* ================= agreement calculator ================= */
const Agr = (function () {
  const PRE = [[45, 5, 5, 45], [2, 4, 4, 90], [40, 20, 0, 40]];
  const IDS = ["#dsAg11", "#dsAg10", "#dsAg01", "#dsAg00"];
  function setPre(v) { PRE[v].forEach((x, i) => { $(IDS[i]).value = x; }); render(); }
  function render() {
    const v = IDS.map(id => Math.max(0, Math.round(num(id, 0))));
    const a = DSCalc.agree(v[0], v[1], v[2], v[3]);
    const svg = $("#dsAgSvg"); svg.innerHTML = "";
    if (!a) { $("#dsAgRes").innerHTML = resHTML([["Items", "0", "enter counts"]]); renderBox(); return; }
    const f = (x) => isFinite(x) ? x.toFixed(2) : "–";
    $("#dsAgRes").innerHTML = resHTML([
      ["Raw agreement", pct(a.po), `chance would give ${pct(a.pe)}`],
      ["Cohen's κ", f(a.kappa), `largest possible with these rates: ${f(a.kmax)}`],
      ["Krippendorff's α", f(a.alpha), `${a.n} items, two annotators`],
      ["Positive agreement", pct(a.ppos), `negative agreement ${pct(a.pneg)}`],
      ["Yes rates", `${pct(a.pA)} · ${pct(a.pB)}`, "annotator A · annotator B"]
    ]);
    const bars = [["agreement", a.po, "--muted"], ["chance", a.pe, "--line"], ["κ", a.kappa, "--accent"], ["κ max", a.kmax, "--accent"], ["positive", a.ppos, "--hot"], ["negative", a.pneg, "--good"]];
    const x0 = 78, x1 = 300, bh = 13;
    bars.forEach(([l, val, col], i) => {
      const y = 6 + i * 17, w = isFinite(val) ? Math.max(0, Math.min(1, val)) * (x1 - x0) : 0;
      txt(svg, { x: x0 - 6, y: y + 10, "text-anchor": "end", class: "rs-n" }, l);
      svgEl("rect", { x: x0, y, width: x1 - x0, height: bh, fill: css("--sunk") }, svg);
      svgEl("rect", { x: x0, y, width: w, height: bh, fill: css(col), opacity: l === "κ max" ? 0.45 : 1 }, svg);
      txt(svg, { x: x1 + 6, y: y + 10, class: "rs-n" }, isFinite(val) ? val.toFixed(2) : "–");
    });
    renderBox();
  }
  function renderBox() {
    const s = num("#dsBxS", 40), e = num("#dsBxE", 2);
    $("#dsBxSo").textContent = s + " px"; $("#dsBxEo").textContent = e + " px";
    const b = DSCalc.boxAgree(s, e, 1, 4000);
    $("#dsBxRes").innerHTML = resHTML([
      ["Mean IoU", b.mean.toFixed(2), `median ${b.median.toFixed(2)}`],
      ["Pairs below 0.75", pct(b.lo75), "would fail an AP75 match against each other"],
      ["Pairs below 0.5", pct(b.lo50), `σ / size = ${(e / s).toFixed(3)}`]
    ]);
  }
  function init() {
    segInit("dsAgPre", 0, setPre);
    IDS.forEach(id => $(id).addEventListener("input", render));
    ["#dsBxS", "#dsBxE"].forEach(id => $(id).addEventListener("input", renderBox));
    setPre(0);
  }
  return { init, render };
})();

/* ================= active learning lab ================= */
const Lab = (function () {
  const NAMES = ["Random", "Entropy", "Margin", "Core-set", "TypiClust"];
  const COLS = ["--muted", "--bad", "--hot", "--good", "--accent"];
  const CLS = ["--accent", "--hot", "--good", "--bad"];
  const MARKS = [10, 20, 50, 100, 200];
  let seed = 1, view = 2, runs = null, cur = 0, raf = 0, running = false, full = null, fullRun = null, cfg = null, pool0 = null;
  function opts() { return { seed, imb: $("#dsLabImb").checked, noise: $("#dsLabNoise").checked ? 0.2 : 0, budget: 200, batch: 10, init: 10 }; }
  function reset() { stop(); runs = null; full = null; fullRun = null; cur = 0; cfg = opts(); pool0 = ALCore.makeRun({ ...cfg, strat: "random" }).pool; render(); }
  function frame() {
    const t0 = performance.now();
    while (cur < 6 && performance.now() - t0 < 14) {
      if (cur < 5) { if (!runs[cur]) runs[cur] = ALCore.makeRun({ ...cfg, strat: ALCore.STRATS[cur] }); if (!runs[cur].step()) cur++; }
      else { if (!fullRun) fullRun = ALCore.makeFull(cfg.seed, cfg.imb); if (!fullRun.step()) { full = fullRun.result(); cur++; } }
    }
    render();
    if (cur < 6) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#dsLabRun").textContent = "Run again"; }
  }
  function run() { if (running) return; reset(); runs = [null, null, null, null, null]; running = true; $("#dsLabRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#dsLabRun"); if (b) b.textContent = "Run all five"; }
  function render() { renderAcc(); renderMap(); renderTab(); }
  function renderAcc() {
    const svg = $("#dsLabAcc"); svg.innerHTML = "";
    const x0 = 40, x1 = 346, y0 = 22, y1 = 204, lo = 0.4, hi = 1;
    const X = (v) => x0 + v / 200 * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "balanced test accuracy");
    [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    [0, 50, 100, 150, 200].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "labels spent");
    if (full) { svgEl("line", { x1: x0, y1: Y(full.bal), x2: x1, y2: Y(full.bal), stroke: css("--ink"), "stroke-dasharray": "4 3", "stroke-width": 1 }, svg); txt(svg, { x: x0 + 4, y: Y(full.bal) - 4, class: "rs-n" }, "all 2,000 labels: " + pct(full.bal)); }
    if (!runs) { txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n" }, "Press “Run all five”"); return; }
    runs.forEach((r, i) => {
      if (!r || !r.curve.length) return;
      let d = ""; r.curve.forEach((p, k) => { d += (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: css(COLS[i]), "stroke-width": i === view ? 2.6 : 1.6, "stroke-linejoin": "round" }, svg);
    });
    $("#dsLabLeg").innerHTML = NAMES.map((n, i) => `<span class="rs-key"><i style="border-top:2px solid ${css(COLS[i])}"></i>${n}</span>`).join("") + `<span class="rs-key"><i style="border-top:1px dashed ${css("--ink")}"></i>all 2,000 labels</span>`;
  }
  function renderMap() {
    const cv = $("#dsLabMap"), g = cv.getContext && cv.getContext("2d"); if (!g) return;
    const W = cv.width, H = cv.height, bg = rgbOf("--surface"), ink = rgbOf("--ink"), mut = rgbOf("--muted"), cols = CLS.map(rgbOf);
    const col = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    g.fillStyle = col(bg, 1); g.fillRect(0, 0, W, H);
    const r = runs && runs[view];
    const P = r ? r.pool : pool0;
    if (r && r.curve.length) {
      const G = 52, cell = W / G, X = new Float64Array(2 * G * G);
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { X[2 * (j * G + i)] = (i + 0.5) / G; X[2 * (j * G + i) + 1] = 1 - (j + 0.5) / G; }
      const F = ALCore.feats(r.rff, X, G * G), p = new Float64Array(ALCore.C);
      for (let k = 0; k < G * G; k++) { ALCore.probs(r.Wt, F, k, p); let b = 0; for (let c = 1; c < ALCore.C; c++) if (p[c] > p[b]) b = c; g.fillStyle = col(cols[b], 0.16); g.fillRect((k % G) * cell, Math.floor(k / G) * cell, cell + 0.5, cell + 0.5); }
    }
    for (let i = 0; i < P.n; i++) { g.fillStyle = col(cols[P.y[i]], 0.45); g.fillRect(P.X[2 * i] * W - 1, (1 - P.X[2 * i + 1]) * H - 1, 2, 2); }
    if (r) {
      const last = r.picks.length ? r.picks[r.picks.length - 1] : [];
      r.labelled.forEach((i, k) => { g.beginPath(); g.arc(P.X[2 * i] * W, (1 - P.X[2 * i + 1]) * H, 3.2, 0, 2 * Math.PI); g.fillStyle = col(cols[r.lab[k]], 1); g.fill(); g.strokeStyle = col(ink, 0.9); g.lineWidth = 0.8; g.stroke(); });
      last.forEach(i => { g.beginPath(); g.arc(P.X[2 * i] * W, (1 - P.X[2 * i + 1]) * H, 6, 0, 2 * Math.PI); g.strokeStyle = col(ink, 1); g.lineWidth = 1.4; g.stroke(); });
    }
    g.fillStyle = col(mut, 1); g.font = "11px sans-serif"; g.fillText(NAMES[view] + (r ? ` · ${r.labelled.length} labels` : " · not run yet"), 6, 14);
  }
  function renderTab() {
    const imb = cfg && cfg.imb;
    let h = `<thead><tr><th>Strategy</th>${MARKS.map(m => `<th class="num">${m}</th>`).join("")}${imb ? '<th class="num">rare recall at 200</th>' : ""}</tr></thead><tbody>`;
    NAMES.forEach((n, i) => {
      const r = runs && runs[i];
      const cell = (m) => { const p = r && r.curve.find(q => q[0] === m); return p ? (100 * p[1]).toFixed(1) : "·"; };
      const rare = () => { const p = r && r.curve.find(q => q[0] === 200); return p ? (100 * p[2]).toFixed(1) : "·"; };
      h += `<tr><td><span class="ds-dot" style="background:${css(COLS[i])}"></span>${n}</td>${MARKS.map(m => `<td class="num">${cell(m)}</td>`).join("")}${imb ? `<td class="num">${rare()}</td>` : ""}</tr>`;
    });
    $("#dsLabTab").innerHTML = h + `</tbody><caption class="figcap">Balanced test accuracy (%) after 10, 20, 50, 100 and 200 labels, seed ${cfg ? cfg.seed : seed}${cfg && cfg.noise ? ", 20% label noise" : ""}${imb ? ", rare class on" : ""}.</caption>`;
  }
  function init() {
    $("#dsLabRun").addEventListener("click", run);
    segInit("dsLabSeed", seed, (v) => { seed = v; reset(); });
    segInit("dsLabView", view, (v) => { view = v; renderAcc(); renderMap(); });
    ["#dsLabImb", "#dsLabNoise"].forEach(id => $(id).addEventListener("change", reset));
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, _state: () => ({ runs, full, cfg }) };
})();

/* ================= learning-curve extrapolator ================= */
const LCw = (function () {
  let k = 4, m = 2000, seed = 1;
  const SIZES = [250, 500, 1000, 2000, 4000];
  function render() {
    const target = num("#dsLcT", 0.10); $("#dsLcTo").textContent = target.toFixed(3);
    const sizes = SIZES.slice(0, k), r = DSCalc.curves({ sizes, testN: m, target, seed, draws: 20 });
    const d0 = r.draws[0], svg = $("#dsLcSvg"); svg.innerHTML = "";
    const x0 = 44, x1 = 346, y0 = 20, y1 = 200, nlo = 200, nhi = 40000, elo = 0.04, ehi = 0.22;
    const X = (n) => x0 + (Math.log(n) - Math.log(nlo)) / (Math.log(nhi) - Math.log(nlo)) * (x1 - x0);
    const Y = (e) => y1 - (Math.max(elo, Math.min(ehi, e)) - elo) / (ehi - elo) * (y1 - y0);
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "test error");
    [0.05, 0.10, 0.15, 0.20].forEach(e => { svgEl("line", { x1: x0, y1: Y(e), x2: x1, y2: Y(e), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(e) + 4, "text-anchor": "end", class: "rs-n" }, e.toFixed(2)); });
    [250, 1000, 4000, 16000].forEach(n => txt(svg, { x: X(n), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, comma(n)));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "labelled images (log scale)");
    svgEl("line", { x1: x0, y1: Y(target), x2: x1, y2: Y(target), stroke: css("--bad"), "stroke-dasharray": "2 3" }, svg);
    txt(svg, { x: x1, y: Y(target) - 4, "text-anchor": "end", class: "rs-n" }, "target");
    const path = (p, col, w, dash) => { if (!p) return; let d = ""; for (let i = 0; i <= 80; i++) { const n = Math.exp(Math.log(nlo) + i / 80 * (Math.log(nhi) - Math.log(nlo))); d += (i ? "L" : "M") + X(n).toFixed(1) + " " + Y(DSCalc.trueErr(n, p)).toFixed(1); } svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": w, "stroke-dasharray": dash || "none" }, svg); };
    path(DSCalc.LC, "--muted", 1.4, "5 3"); path(d0.f2, "--hot", 2); path(d0.f3, "--accent", 2);
    sizes.forEach((n, i) => svgEl("circle", { cx: X(n), cy: Y(d0.es[i]), r: 3.5, fill: css("--ink") }, svg));
    if (isFinite(r.nTrue) && r.nTrue < nhi) svgEl("line", { x1: X(r.nTrue), y1: Y(target) - 6, x2: X(r.nTrue), y2: Y(target) + 6, stroke: css("--muted"), "stroke-width": 2 }, svg);
    $("#dsLcLeg").innerHTML = [["true curve (assumed)", "--muted", "dashed"], ["power-law fit", "--hot"], ["fit with a floor", "--accent"], ["measured pilot points", "--ink", "dot"]]
      .map(([l, c, s]) => `<span class="rs-key"><i style="border-top:${s === "dot" ? "6px" : "2px"} ${s === "dashed" ? "dashed" : "solid"} ${css(c)}${s === "dot" ? ";width:6px;border-radius:3px" : ""}"></i>${l}</span>`).join("");
    const st = (arr) => { const f = arr.filter(isFinite).sort((p, q) => p - q); return { med: f.length ? f[Math.floor((f.length - 1) / 2)] : Infinity, lo: f.length ? f[0] : Infinity, hi: f.length ? f[f.length - 1] : Infinity, never: arr.length - f.length, under: arr.filter(x => x < r.nTrue).length }; };
    const a = st(r.draws.map(d => d.n2)), b = st(r.draws.map(d => d.n3));
    $("#dsLcRes").innerHTML = resHTML([
      ["True labels needed", comma(r.nTrue), "from the assumed curve"],
      ["Power-law fit", comma(a.med), `median of 20 draws · range ${comma(a.lo)}–${comma(a.hi)} · too low on ${a.under} of 20`],
      ["Fit with a floor", comma(b.med), `range ${comma(b.lo)}–${comma(b.hi)}${b.never ? ` · “never” on ${b.never} of 20` : ""}`],
      ["This draw", `${comma(d0.n2)} · ${comma(d0.n3)}`, "power law · with floor"]
    ]);
    return { r, a, b };
  }
  function init() {
    segInit("dsLcK", k, (v) => { k = v; render(); });
    segInit("dsLcM", m, (v) => { m = v; render(); });
    $("#dsLcT").addEventListener("input", render);
    $("#dsLcNew").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

const CARDS = [
  ["What is a data cascade?", "A data problem that compounds silently through later stages (labels, model, thresholds) and surfaces late, often in deployment. Sambasivan et al. (CHI 2021): 92% of 53 practitioners had met at least one."],
  ["Random images needed for a 95% chance of seeing a condition of prevalence p at least once?", "n ≥ ln 0.05 / ln(1 − p) ≈ 3/p. At p = 0.005, 598 images; to expect 30 examples, 30/p = 6,000. Rare cases must be mined, not waited for."],
  ["Which unit do you split by?", "The unit that will be new in production: patient, site, camera, product, user or time. Deduplicate across splits. A random image-level split measures memory of near-copies."],
  ["Published per-object annotation times?", "Tag 1 s per class; point 2.4 s; drawn box 34.5 s (25.5 + 9.0 verify); extreme-click box 7.0 s; COCO polygon ≈ 79 s; SAM-assisted mask 34 → 14 s; Cityscapes fine labels > 1.5 h per image."],
  ["When does model-assisted labelling pay?", "When the check time v is less than the accepted share a times the full time t: v < a·t. Time per item = v + (1 − a)·t. Masks: yes. Extreme-click boxes (7 s) against a 9 s check: never."],
  ["Cohen's κ and its two caveats?", "κ = (p_o − p_e)/(1 − p_e). It falls with prevalence for the same annotators (0.81 at 50% to 0.25 at 2% with 95%/95% annotators), and different yes-rates cap it at κ_max. Report positive and negative agreement too."],
  ["Review sample for a ±2-point error estimate at about 5% errors?", "n ≈ 1.96²·p(1 − p)/E² = 456 labels, whatever the batch size. Stratify by class and annotator; keep the review blind."],
  ["What does Dawid–Skene add to a majority vote?", "A confusion matrix per annotator, estimated with the true labels by EM, so reliable annotators weigh more and systematic confusions are corrected. It still assumes errors independent given the true class."],
  ["Entropy, margin, BALD: what does BALD separate?", "BALD = H(mean prediction) − mean H(each model): high only when models are individually confident but disagree (epistemic). A genuinely ambiguous item has high entropy and zero BALD."],
  ["Why is greedy k-center within 2× of optimal?", "Greedy's k picks plus its next pick are k + 1 points pairwise ≥ δ apart; two share an optimal ball of radius r*, so δ ≤ 2r*."],
  ["Active learning: what wins when?", "Cold start: typical examples (TypiClust); larger budgets: uncertainty with diversity (BADGE); class imbalance: active learning usually beats random; balanced problems with good training: a few points at most. Keep the evaluation set random."],
  ["Labels needed from err(n) = a·n^(−b) + c?", "n* = (a/(e* − c))^(1/b). Near the floor, small target changes are large budget changes; pure power-law fits are optimistic (Mahmood et al. 2022), so collect in rounds and refit."]
];

const QS = [
  { id: "rawagree", type: "single", diff: 1,
    stem: "<p>Two inspectors label 1,000 parts as defective or fine and agree on 96% of them. Defects are about 3% of parts. Why is 96% not enough to conclude the labels are reliable?</p>",
    options: [
      ["Because 96% is below the 99% that production systems require.", "No such threshold applies to annotator agreement; the problem is what the 96% is made of."],
      ["Because two inspectors who both call almost everything fine agree on most parts by chance, so the 96% can hide poor agreement on the defects.", "Correct. With 3% defects, chance agreement is already about 94%; a chance-corrected statistic (κ) and positive agreement show whether they agree on the defects."],
      ["Because agreement must be measured with IoU, not percentages.", "IoU is for boxes and masks; this is a yes/no label."],
      ["Because two annotators are too few; agreement needs at least five.", "Two annotators are enough to measure agreement; the issue is the base rate."]
    ], correct: [1],
    explain: "<p>Raw agreement is dominated by the common class. Report κ together with positive and negative agreement.</p>" },
  { id: "kappanum", type: "numeric", diff: 2,
    stem: "<p>On 100 parts, both inspectors say defect on 2, A alone on 4, B alone on 4, and both say fine on 90. Compute Cohen's κ (two decimals).</p>",
    answer: 0.29, tol: 0.01, unit: "",
    mistakes: { "0.92": "That is the raw agreement p_o, not κ.", "0.33": "That is the positive agreement 2·2/(2·2 + 8).", "0.887": "That is the chance agreement p_e." },
    explain: "<p>p_o = 0.92; each says defect on 6%, so p_e = 0.06² + 0.94² = 0.8872; κ = (0.92 − 0.8872)/(1 − 0.8872) = 0.29.</p>" },
  { id: "rare3p", type: "numeric", diff: 2,
    stem: "<p>A condition appears in 0.2% of images, independently. How many random images do you need for a 95% chance of seeing it at least once? (Round up.)</p>",
    answer: 1497, tol: 5, unit: "images",
    mistakes: { "500": "1/p is the expected wait for one occurrence, not a 95% guarantee.", "30000": "That is 60/p; the question asks for at least one occurrence." },
    explain: "<p>(1 − 0.002)^n ≤ 0.05 ⇒ n ≥ ln 0.05 / ln 0.998 = 1,496.4, so 1,497. The 3/p rule gives 1,500.</p>" },
  { id: "assistpay", type: "multi", diff: 2,
    stem: "<p>A model proposes labels and people check them (9 s per check), redoing rejected ones from scratch. In which cases does pre-labelling save annotation time? Select all that apply.</p>",
    options: [
      ["Polygon masks at 79 s each, 40% of proposals accepted.", "Correct. 9 + 0.6·79 = 56.4 s, less than 79 s (pays whenever a > 9/79 ≈ 11%)."],
      ["Extreme-click boxes at 7 s each, 95% accepted.", "Wrong. 9 + 0.05·7 = 9.35 s, more than 7 s: the check alone costs more than clicking."],
      ["Drawn boxes at 34.5 s each, 70% accepted.", "Correct. 9 + 0.3·34.5 = 19.35 s, against 34.5 s."],
      ["Drawn boxes at 34.5 s each, 20% accepted.", "Wrong. 9 + 0.8·34.5 = 36.6 s: a weak pre-labeller costs time (pays only above a = 26%)."]
    ], correct: [0, 2],
    explain: "<p>Time per item = v + (1 − a)·t; it pays when v < a·t.</p>" },
  { id: "assistnum", type: "numeric", diff: 3,
    stem: "<p>Polygon masks take 79 s from scratch. With SAM-style proposals, checking takes 9 s and 60% are accepted unchanged; the rest are redrawn from scratch. Seconds per mask?</p>",
    answer: 40.6, tol: 0.2, unit: "s",
    mistakes: { "47.4": "That is the time saved, a·t = 0.6·79.", "31.6": "You left out the 9 s check that every proposal needs.", "56.4": "That uses 40% accepted; the question says 60%." },
    explain: "<p>9 + (1 − 0.6)·79 = 9 + 31.6 = 40.6 s, about half the manual time. Measure the acceptance rate against gold labels: anchored annotators accept more than they should.</p>" },
  { id: "patientsplit", type: "single", diff: 1,
    stem: "<p>A chest X-ray dataset has 10,000 images from 1,000 patients. Why split train and test by patient rather than by image?</p>",
    options: [
      ["It makes the test set larger.", "It does not change the image count; it reduces the number of independent units if anything."],
      ["Images of the same patient share anatomy and acquisition, so an image split lets the model score by recognising patients; a patient split measures performance on new patients.", "Correct. The split should match the unit that will be new in production."],
      ["Because privacy law forbids storing a patient's images in two files.", "Privacy rules concern consent and purpose, not which split an image is in."],
      ["Because patient splits always give higher accuracy.", "They usually give lower, more honest accuracy."]
    ], correct: [1],
    explain: "<p>Split by the unit that will be new at deployment: patient, site, camera, time.</p>" },
  { id: "coldstart", type: "single", diff: 2,
    stem: "<p>You have 10 labelled images and budget for 10 more, out of a pool of 50,000. Which selection rule does the evidence in this lesson favour?</p>",
    options: [
      ["The 10 images with the highest predictive entropy.", "At cold start the model's uncertainty is unreliable; in the lab entropy was below random at 20 labels on 4 of 5 seeds."],
      ["Cluster the pool in a good feature space and label the most typical image of each large uncovered cluster.", "Correct. Typical examples are best at low budgets (Hacohen et al. 2022); in the lab TypiClust beat random on all 5 seeds at 10 and 20 labels."],
      ["The 10 images farthest from all labelled images (core-set).", "Core-set helps but favours outliers early; in the lab it trailed TypiClust at 20 labels."],
      ["BALD with an ensemble of 10 models trained on the 10 labels.", "Ten models trained on 10 labels disagree almost everywhere; BALD is not informative yet."]
    ], correct: [1],
    explain: "<p>Low budget: cover the dense modes with typical examples. Uncertainty pays later.</p>" },
  { id: "alclaims", type: "multi", diff: 3,
    stem: "<p>Which statements are supported by the studies and measurements in this lesson? Select all that apply.</p>",
    options: [
      ["Active learning generally gave substantial gains in class-imbalanced settings.", "Correct. Lüth et al. (NeurIPS 2023) report this, and in the lab every active strategy beat random at 200 labels with the rare class on."],
      ["Under strong regularization, active learning methods gave marginal or no advantage over random sampling.", "Correct. Munjal et al. (CVPR 2022)."],
      ["A set chosen by uncertainty sampling is a good evaluation set, since it contains the hardest cases.", "Wrong. It is biased by design; the evaluation set should be random and fixed before the loop."],
      ["Margin sampling never spends labels on regions where classes overlap.", "Wrong. In the lab margin spent 29–60 of 200 labels in an overlap region holding 6.5% of the pool."],
      ["Entropy sampling failed at cold start in Lüth et al.'s benchmark.", "Correct. Entropy was the main exception to active learning's robustness to small starting budgets."]
    ], correct: [0, 1, 4],
    explain: "<p>Active learning is not useless and not a free win: it helps under imbalance, often barely at balanced large budgets, and uncertainty methods can lose at cold start.</p>" },
  { id: "bald", type: "single", diff: 3,
    stem: "<p>Two ensemble members predict, for image A: (0.5, 0.5) and (0.5, 0.5); for image B: (0.99, 0.01) and (0.01, 0.99). Which is true?</p>",
    options: [
      ["Entropy of the mean prediction prefers B; BALD rates them equal.", "Reversed: the mean prediction is (0.5, 0.5) for both, so entropy rates them equal."],
      ["Both have mean entropy 0.693; BALD is 0 for A and 0.637 for B, so BALD labels B, where a label resolves disagreement.", "Correct. BALD subtracts the average per-model entropy (0.693 for A, 0.056 for B)."],
      ["BALD prefers A because its average per-model entropy is higher.", "BALD subtracts that term; higher per-model entropy lowers BALD."],
      ["Both scores prefer A because A is more uncertain.", "A is ambiguous (aleatoric); a label will not reduce that kind of uncertainty."]
    ], correct: [1],
    explain: "<p>I(y;θ) = H(E p) − E H(p). Ambiguous items have high entropy and zero BALD.</p>" },
  { id: "pilotorder", type: "order", diff: 1,
    stem: "<p>Put the steps of a labelling plan in order.</p>",
    items: ["Write a guideline with definitions, near-misses and an escape hatch", "Pilot a few hundred items with several annotators each", "Measure agreement per class and revise the guideline", "Scale up with gold questions mixed into every batch", "Review a random, stratified sample of each delivery"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>Define, pilot, fix the definition where people disagree, then scale with continuous quality control. Scaling before the pilot multiplies the ambiguity.</p>" },
  { id: "kcenter", type: "code", diff: 2,
    stem: "<p>What does this function select, and how expensive is it?</p><pre><code>def pick(X, labelled, k):\n    d = min_dist(X, labelled)        # each point's distance to nearest labelled\n    out = []\n    for _ in range(k):\n        i = argmax(d)\n        out.append(i)\n        d = minimum(d, dist(X, X[i]))  # update with the new centre\n    return out</code></pre>",
    options: [
      ["The k most uncertain points; O(n log n).", "There is no model output here; it uses only distances."],
      ["The greedy k-center (core-set) batch: each pick is the point farthest from everything chosen so far; O(n·k) after the initial distances, within 2× of the optimal covering radius.", "Correct. This is Sener and Savarese's k-Center-Greedy."],
      ["The k points closest to the labelled set; O(n·k).", "argmax picks the farthest point, not the closest."],
      ["The k most typical points of k clusters; O(n²).", "That is TypiClust, which needs clustering and a density estimate."]
    ], correct: [1],
    explain: "<p>Keeping the nearest-centre distance and updating it after each pick is what makes greedy k-center linear per pick.</p>" },
  { id: "lcneed", type: "numeric", diff: 3,
    stem: "<p>A fitted learning curve is err(n) = 0.9·n<sup>−0.35</sup> + 0.05. How many labelled images does it predict for an error of 0.09? (Nearest 10.)</p>",
    answer: 7301, tol: 15, unit: "images",
    mistakes: { "719": "You ignored the floor: (0.9/0.09)^(1/0.35). The target is 0.04 above the floor, not 0.09 above zero.", "3859": "That is the answer for a target of 0.10.", "16609": "That is the answer for a target of 0.08." },
    explain: "<p>n* = (0.9/(0.09 − 0.05))^(1/0.35) = 22.5^2.857 ≈ 7,301.</p>" },
  { id: "optimistic", type: "single", diff: 3,
    stem: "<p>Why does a straight-line fit of log error against log n, through pilot points, tend to under-estimate the data needed for a distant target?</p>",
    options: [
      ["Because pilot test sets are too small, so errors are always measured too high.", "Measurement noise widens the spread, but it is unbiased; the systematic effect is the curve's shape."],
      ["Because real curves flatten towards a floor, so the local log–log slope at the pilot is steeper than later; a straight line keeps the steep slope and reaches the target too soon.", "Correct. The local slope is −b(err − c)/err, which shrinks as err approaches c."],
      ["Because the power law's exponent always increases with more data.", "With a floor, the effective slope decreases, not increases."],
      ["Because logarithms underweight large n.", "The scale is not the cause; the missing floor is."]
    ], correct: [1],
    explain: "<p>Mahmood et al. (CVPR 2022) found most fitted curves optimistic on real tasks. Collect in rounds and refit.</p>" },
  { id: "randeval", type: "single", diff: 1,
    stem: "<p>What can a randomly sampled labelled set do that an actively selected one cannot?</p>",
    options: [
      ["Reach higher accuracy for the same number of labels.", "Not necessarily; active selection sometimes does better."],
      ["Serve as an unbiased sample of the pool: honest evaluation and true class frequencies.", "Correct. Active selection is biased towards hard or rare regions by design."],
      ["Avoid the need for a labelling guideline.", "Every labelled set needs a guideline."],
      ["Remove label noise.", "Sampling does not change annotator error."]
    ], correct: [1],
    explain: "<p>Keep a random evaluation set fixed before the loop starts, and a random slice in each batch.</p>" }
];

const OES = [
  { id: "oe-plan", code: "S", label: "System design", diff: 3,
    prompt: "You are building a scratch detector for phone screens on three assembly lines with two camera models. Scratches occur on about 0.5% of screens. You have $20,000 for labelling and 8 weeks. Lay out the data strategy.",
    model: "<p><b>Collection.</b> Cover the grid: 3 lines × 2 cameras × day and night shifts. Mine scratch candidates from the existing reject bin and operator reports rather than random capture (at 0.5%, a random sample of 6,000 screens gives only about 30 scratches). Photograph good screens on the same rig as rejects to avoid a table or lighting shortcut. Keep a random sample, say 5,000 screens, for false-alarm estimates. Hold out one line or the last two weeks as the test split.</p><p><b>Labels.</b> Boxes by extreme clicks (about 7 s) are enough if the output is pass/fail plus location; masks only if scratch length matters. Write a guideline with near-misses (dust, reflections, fingerprints) and a 'can't tell' option. Pilot 300 images with three inspectors, measure κ with positive agreement (expect low κ at low prevalence), revise, then scale with gold questions and a ±2-point review sample of about 450 per delivery.</p><p><b>Budget.</b> At $6 per hour and 7 s per box plus review, 20,000 candidate images with 1–2 boxes each is roughly 40–80 hours, a few hundred dollars; most of the budget goes to expert inspectors for the evaluation set (two readers plus adjudication) and the pilot. Pre-labels do not pay for 7 s boxes.</p><p><b>Selecting what to label next.</b> Start with typical examples per cluster of a self-supervised embedding; later, uncertainty with diversity, keeping 10% random. Fit a learning curve after each round and buy in rounds.</p><p><b>Governance.</b> Dataset versions, guideline versions on every label, a datasheet.</p>",
    must: ["Coverage across lines, cameras and shifts", "Mine rare defects instead of random collection, with a random sample kept", "Split by line or time for evaluation", "Guideline with near-misses, pilot and agreement measurement"],
    nice: ["Cost estimate from published per-item times", "Learning curve and rounds"],
    senior: ["Explains why pre-labels do not pay for extreme-click boxes and where the money should go (evaluation set, experts)"],
    flags: ["'Collect 100k random images and label them all'", "No evaluation split by line or time", "Reports raw agreement only"],
    follow: ["The inspectors' κ is 0.3. What do you do?", "How would you know when to stop buying labels?", "A fourth line opens next month. What changes?"] },
  { id: "oe-prelabel", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team replaced hand-drawn boxes with an open-vocabulary detector's proposals checked by annotators. Labelling cost fell by half. The new model's precision rose but recall on small and partly hidden objects fell by 8 points against a from-scratch test set. What happened and what do you do?",
    model: "<p>The pre-labeller misses small and occluded objects; annotators mostly accept or fix proposals rather than search for what is missing, so those objects are now unlabelled in training. Unlabelled objects are background to the loss, so the model is taught to ignore them: precision rises (fewer 'false positives' on real but unlabelled objects), recall on that slice falls. Confirm by measuring the pre-labeller's recall per size bucket on the gold set and the rate of added boxes per image. Fixes: change the task to 'fix and add missing', lower the proposal threshold for small objects, route images with small-object cues to full manual labelling, audit a random slice labelled without proposals, and relabel the affected training images. Keep the test set independent of the pre-labeller.</p>",
    must: ["Pre-labeller blind spots become missing labels", "Missing boxes train as background", "Measure the pre-labeller per size bucket on gold"],
    nice: ["Anchoring: annotators accept proposals and rarely add"],
    senior: ["Designs a continuous blind audit and an 'add missing' metric to keep the error visible"],
    flags: ["Blames the model architecture", "Evaluates on pre-labelled data"],
    follow: ["How big should the blind audit be?", "Would pseudo-labelling the rest of the pool help or hurt here?"] },
  { id: "oe-kappa", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Two radiologists agree on 93% of chest X-rays for a rare finding (about 3% prevalence), but Cohen's κ is 0.35. A manager concludes the labels are unusable. What do you tell them, and what do you check?",
    model: "<p>κ depends on prevalence: at 3%, chance agreement is already about 94% if both readers call few positives, so high raw agreement and low κ coexist (the prevalence paradox). Check positive and negative agreement separately: if positive agreement is low, the readers disagree on the cases that matter; that is a real problem, but a guideline or ambiguity problem, not unusable labels. Check whether one reader calls positives at a different rate (κ_max): a stricter reader needs calibration. Then: review the disagreements together, write rules with examples, consider adjudication for the evaluation set and soft labels or a third reader for training. Compare the model with the readers' agreement rather than with a perfect oracle.</p>",
    must: ["Prevalence paradox explained", "Positive and negative agreement", "Disagreements reviewed to fix the guideline"],
    nice: ["κ_max and different positive rates"],
    senior: ["Turns it into an action plan: adjudicated evaluation set, reader calibration, model compared with reader agreement"],
    flags: ["'κ below 0.4 means throw the data away'", "Ignores prevalence"],
    follow: ["How many items would you double-read to estimate positive agreement within ±10 points?", "When would you keep soft labels?"] },
  { id: "oe-alx", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare uncertainty sampling, core-set and typicality-based selection (TypiClust). When would you use each, and what baseline must you beat?",
    model: "<p><b>Uncertainty</b> (margin, entropy, BALD) labels items near the current decision boundary. It is efficient once the model is decent, but unreliable at cold start, picks near-duplicates in batch mode, and keeps spending labels on genuinely ambiguous regions; BALD separates ambiguous from unlearned. <b>Core-set</b> covers the pool in feature space (greedy k-center, within 2× of optimal); it ignores the model's uncertainty and favours outliers, and depends on a good embedding. <b>TypiClust</b> labels the most typical item of uncovered clusters; it wins at small budgets because typical items speak for many neighbours. Practical recipe: typical-first at cold start, then uncertainty with diversity (BADGE), with a random slice each round. The baseline is random sampling trained equally well, over several seeds; expect a few points on balanced data and larger gains under class imbalance.</p>",
    must: ["Each method's selection rule", "Cold start failure of uncertainty", "Random baseline trained equally well"],
    nice: ["Batch redundancy and BADGE", "Imbalance as a case where active learning pays"],
    senior: ["Quotes measured results (lab or literature) with seed ranges instead of claims"],
    flags: ["'Active learning always saves 50% of labels'"],
    follow: ["Which feature space would you use for core-set on medical images?", "How do you evaluate an active learning loop fairly?"] },
  { id: "oe-curve", code: "M", label: "Derivation", diff: 3,
    prompt: "Your model's error is 0.13 with 1,000 labels and 0.113 with 2,000. Product needs 0.08. Derive how many labels a power law with a floor predicts, explain why a pure power-law fit is optimistic, and say how you would plan the purchase.",
    model: "<p>Model err(n) = a·n^(−b) + c, so n* = (a/(e* − c))^(1/b). Two points cannot identify three parameters; with more pilot points (250, 500) fit all three. If the fit gives a = 0.9, b = 0.35, c = 0.05, then n* = (0.9/0.03)^(1/0.35) ≈ 16,600. A pure power law through the same points uses the local slope −b(err − c)/err ≈ −0.22 at 1,000 labels and predicts about 9,600: too few, because the real curve flattens towards the floor. Sensitivity: d ln n*/d e* = −1/(b(e* − c)), so near the floor small target changes are large budget changes, and an uncertain floor makes the estimate unbounded. Plan: buy in rounds (e.g. 2,000 more), refit after each, report a range, and inspect which errors remain; if they sit in one class or site, targeted collection or a guideline fix moves the floor where more random labels cannot.</p>",
    must: ["n* formula derived", "Why no-floor fits are optimistic", "Rounds with refits"],
    nice: ["Sensitivity near the floor", "Two points cannot fit three parameters"],
    senior: ["Connects the floor to label noise and targeted data, not just more volume"],
    flags: ["Extrapolates a straight line and quotes a single number"],
    follow: ["How many pilot points and seeds would you use?", "How would label noise change c?"] }
];

Course.lesson({
  id: "m16-l02",
  setup() {
    Bud.init(); Agr.init(); Lab.init(); LCw.init();
    Course.onTheme(() => { Agr.render(); Lab.render(); LCw.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
