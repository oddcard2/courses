/* Lesson 13.11 · Evaluation, memorization and safety */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const fmtN = (n) => Number(n).toLocaleString("en-US");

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

/* ================= Computation core (pure functions; the checks run this block in Node) ================= */
/* EV11CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7 and 13.3) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* the shared 2D toy of module 13 (defined as in 13.3): ring of 8 Gaussians (radius 2) or 5 x 5 grid, sd 0.1 */
const TOY_SD = 0.1, TOY_R = 0.3;
function toyCentres(toy) {
  const c = [];
  if (toy === "ring") for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  else for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) c.push([i, j]);
  return c;
}
/* gn11ModeHist: module 13's per-mode frequency histogram (copied from 13.3's gn3ModeHist).
   A sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to "outside all modes".
   tv = 0.5 * (sum_k |share_k - 1/K| + outside); modes = number of k with share_k >= 0.01; good = 1 - outside. */
function gn11ModeHist(pts, centres) {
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
/* n samples of a mixture of the toy's centres with weights w and standard deviation sd (seeded as 13.3's target samples) */
function gn11Mix(C, w, sd, n, seed) {
  const u = rngU(seed * 104729 + 3), g = gauss(rngU(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  const cum = []; let s = 0; for (const x of w) { s += x; cum.push(s); }
  for (let i = 0; i < n; i++) { const r = u() * s; let k = 0; while (k < cum.length - 1 && r > cum[k]) k++; p[2 * i] = C[k][0] + sd * g(); p[2 * i + 1] = C[k][1] + sd * g(); }
  return p;
}
/* the generated sets of the precision-recall widget */
const GN11_SETS = [
  { key: "same", name: "a second sample of the target" },
  { key: "drop", name: "modes dropped" },
  { key: "dropout", name: "modes dropped + one outlier" },
  { key: "imbal", name: "72% on one mode" },
  { key: "spread", name: "too spread (sd 0.2)" },
  { key: "narrow", name: "too narrow (sd 0.05)" }
];
function gn11GenSet(toy, key, n, seed) {
  const C = toyCentres(toy), K = C.length, keep = K === 8 ? 5 : 16;
  let w = new Array(K).fill(1), sd = TOY_SD;
  if (key === "drop" || key === "dropout") w = w.map((_, k) => (k < keep ? 1 : 0));
  if (key === "imbal") w = w.map((_, k) => (k === 0 ? 0.72 : 0.28 / (K - 1)));
  if (key === "spread") sd = 0.2;
  if (key === "narrow") sd = 0.05;
  const p = gn11Mix(C, w, sd, n, seed);
  if (key === "dropout") { p[0] = toy === "ring" ? 0 : 6; p[1] = toy === "ring" ? -6 : 0; } /* one far point replaces the first sample */
  return p;
}
/* squared distance from each point to its k-th nearest neighbour in the same set (the point itself excluded) */
function gn11Knn2(P, k) {
  const n = P.length / 2, r = new Float64Array(n), best = new Float64Array(k);
  for (let i = 0; i < n; i++) {
    best.fill(Infinity); const xi = P[2 * i], yi = P[2 * i + 1];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dx = P[2 * j] - xi, dy = P[2 * j + 1] - yi, d = dx * dx + dy * dy;
      if (d < best[k - 1]) { let m = k - 1; while (m > 0 && best[m - 1] > d) { best[m] = best[m - 1]; m--; } best[m] = d; }
    }
    r[i] = best[k - 1];
  }
  return r;
}
/* improved precision and recall (Kynkäänniemi et al. 2019) and density and coverage (Naeem et al. 2020) */
function gn11Prdc(R, F, k) {
  const nR = R.length / 2, nF = F.length / 2, rR = gn11Knn2(R, k), rF = gn11Knn2(F, k);
  let prec = 0, rec = 0, dens = 0; const covered = new Uint8Array(nR);
  for (let j = 0; j < nF; j++) {
    const x = F[2 * j], y = F[2 * j + 1]; let inside = false;
    for (let i = 0; i < nR; i++) { const dx = R[2 * i] - x, dy = R[2 * i + 1] - y; if (dx * dx + dy * dy <= rR[i]) { inside = true; dens++; covered[i] = 1; } }
    if (inside) prec++;
  }
  for (let i = 0; i < nR; i++) {
    const x = R[2 * i], y = R[2 * i + 1];
    for (let j = 0; j < nF; j++) { const dx = F[2 * j] - x, dy = F[2 * j + 1] - y; if (dx * dx + dy * dy <= rF[j]) { rec++; break; } }
  }
  let cov = 0; for (let i = 0; i < nR; i++) cov += covered[i];
  return { precision: prec / nF, recall: rec / nR, density: dens / (k * nF), coverage: cov / nR, rF };
}

/* ---- FID on Gaussians: real N(0, I_d) against generated N(mu, Sigma) ---- */
/* symmetric eigen-decomposition by cyclic Jacobi rotations (d up to 64) */
function gn11Eig(A, d, wantVec) {
  const a = Float64Array.from(A), V = wantVec ? new Float64Array(d * d) : null;
  if (V) for (let i = 0; i < d; i++) V[i * d + i] = 1;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0; for (let p = 0; p < d; p++) for (let q = p + 1; q < d; q++) off += a[p * d + q] * a[p * d + q];
    if (off < 1e-22) break;
    for (let p = 0; p < d; p++) for (let q = p + 1; q < d; q++) {
      const apq = a[p * d + q]; if (Math.abs(apq) < 1e-300) continue;
      const th = (a[q * d + q] - a[p * d + p]) / (2 * apq);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < d; k++) { const akp = a[k * d + p], akq = a[k * d + q]; a[k * d + p] = c * akp - s * akq; a[k * d + q] = s * akp + c * akq; }
      for (let k = 0; k < d; k++) { const apk = a[p * d + k], aqk = a[q * d + k]; a[p * d + k] = c * apk - s * aqk; a[q * d + k] = s * apk + c * aqk; }
      if (V) for (let k = 0; k < d; k++) { const vkp = V[k * d + p], vkq = V[k * d + q]; V[k * d + p] = c * vkp - s * vkq; V[k * d + q] = s * vkp + c * vkq; }
    }
  }
  return { val: Array.from({ length: d }, (_, i) => a[i * d + i]), vec: V };
}
/* tr((S1 S2)^{1/2}) = sum of square roots of the eigenvalues of S1^{1/2} S2 S1^{1/2} (symmetric, so no complex round-off) */
function gn11TrSqrt(S1, S2, d) {
  const e = gn11Eig(S1, d, true), V = e.vec, sq = e.val.map(v => Math.sqrt(Math.max(v, 0)));
  const R = new Float64Array(d * d), T = new Float64Array(d * d), M = new Float64Array(d * d);
  for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) { let s = 0; for (let k = 0; k < d; k++) s += V[i * d + k] * sq[k] * V[j * d + k]; R[i * d + j] = s; }
  for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) { let s = 0; for (let k = 0; k < d; k++) s += R[i * d + k] * S2[k * d + j]; T[i * d + j] = s; }
  for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) { let s = 0; for (let k = 0; k < d; k++) s += T[i * d + k] * R[k * d + j]; M[i * d + j] = s; }
  for (let i = 0; i < d; i++) for (let j = i + 1; j < d; j++) { const m = 0.5 * (M[i * d + j] + M[j * d + i]); M[i * d + j] = m; M[j * d + i] = m; }
  return gn11Eig(M, d, false).val.reduce((s, v) => s + Math.sqrt(Math.max(v, 0)), 0);
}
function gn11FidStats(m1, S1, m2, S2, d) {
  let mt = 0, tr = 0; for (let i = 0; i < d; i++) { mt += (m1[i] - m2[i]) ** 2; tr += S1[i * d + i] + S2[i * d + i]; }
  const ct = tr - 2 * gn11TrSqrt(S1, S2, d);
  return { mean: mt, cov: ct, fid: mt + ct };
}
/* the generated Gaussian: mean shifted by delta in total (equally on every axis), standard deviation s on the first
   d - nc axes and 0 on the nc "collapsed" axes. Exact FID = delta^2 + (d - nc)(1 - s)^2 + nc. */
function gn11FidExact(d, delta, s, c) {
  const nc = Math.round(c * d), cov = (d - nc) * (1 - s) ** 2 + nc;
  return { mean: delta * delta, cov, fid: delta * delta + cov, nc };
}
const GN11_SIZES = [1000, 2000, 5000, 10000, 20000, 50000];
/* draw 50,000 samples of each and take the estimate at every N in GN11_SIZES (the first N samples).
   gn11FidRunner does it in steps (advance(k) adds k samples to each set), so the page can stay responsive. */
function gn11FidRunner(d, delta, s, c, seed) {
  const nc = Math.round(c * d), mu = delta / Math.sqrt(d), g1 = gauss(rngU(seed * 7919 + 1)), g2 = gauss(rngU(seed * 104729 + 7));
  const S = [new Float64Array(d), new Float64Array(d)], Q = [new Float64Array(d * d), new Float64Array(d * d)], x = new Float64Array(d), out = [];
  let si = 0, n = 0; const nMax = GN11_SIZES[GN11_SIZES.length - 1];
  function advance(k) {
    const stop = Math.min(nMax, n + k);
    while (n < stop) {
      n++;
      for (let w = 0; w < 2; w++) {
        if (w === 0) for (let i = 0; i < d; i++) x[i] = g1();
        else for (let i = 0; i < d; i++) x[i] = mu + (i < d - nc ? s : 0) * g2();
        const Sw = S[w], Qw = Q[w];
        for (let i = 0; i < d; i++) { const xi = x[i]; Sw[i] += xi; const row = i * d; for (let j = i; j < d; j++) Qw[row + j] += xi * x[j]; }
      }
      if (n === GN11_SIZES[si]) {
        const st = [0, 1].map(w => {
          const m = Array.from(S[w], v => v / n), C = new Float64Array(d * d);
          for (let i = 0; i < d; i++) for (let j = i; j < d; j++) { const v = (Q[w][i * d + j] - n * m[i] * m[j]) / (n - 1); C[i * d + j] = v; C[j * d + i] = v; }
          return { m, C };
        });
        out.push(Object.assign({ n }, gn11FidStats(st[1].m, st[1].C, st[0].m, st[0].C, d)));
        si++;
      }
    }
    return n >= nMax;
  }
  return { advance, out, progress: () => n / nMax };
}
function gn11FidSeries(d, delta, s, c, seed) { const r = gn11FidRunner(d, delta, s, c, seed); r.advance(Infinity); return r.out; }
/* Chong and Forsyth's extrapolation: least-squares line FID_N = a + b / N over N >= 5,000; FID_inf = a */
function gn11FitInf(series) {
  const p = series.filter(e => e.n >= 5000), xs = p.map(e => 1 / e.n), ys = p.map(e => e.fid), n = xs.length;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const b = sxy / sxx; return { a: my - b * mx, b };
}

/* ---- watermark test: k bits, H0 (no watermark): matches ~ Bin(k, 1/2) ---- */
const gn11LogF = (function () { const t = [0]; for (let i = 1; i <= 200; i++) t[i] = t[i - 1] + Math.log(i); return t; })();
function gn11BinPmf(n, p, k) { if (p <= 0) return k === 0 ? 1 : 0; if (p >= 1) return k === n ? 1 : 0; return Math.exp(gn11LogF[n] - gn11LogF[k] - gn11LogF[n - k] + k * Math.log(p) + (n - k) * Math.log1p(-p)); }
function gn11BinTail(n, p, t) { if (t <= 0) return 1; if (t > n) return 0; let s = 0; for (let k = t; k <= n; k++) s += gn11BinPmf(n, p, k); return Math.min(1, s); }
/* seeded simulation: nClean images without the watermark (random bits) and nMarked watermarked images whose bits each flip with probability pf */
function gn11WmSim(kBits, pf, tau, nClean, nMarked, seed) {
  const u = rngU(seed * 2654435761 + 9); let fp = 0, tp = 0;
  for (let i = 0; i < nClean; i++) { let m = 0; for (let b = 0; b < kBits; b++) if (u() < 0.5) m++; if (m >= tau) fp++; }
  for (let i = 0; i < nMarked; i++) { let m = 0; for (let b = 0; b < kBits; b++) if (u() >= pf) m++; if (m >= tau) tp++; }
  return { fp, tp, fpr: fp / nClean, tpr: tp / nMarked };
}
/* EV11CORE-END */

/* ================= Widget 1: FID on Gaussians ================= */
const Fid = (function () {
  const DIMS = [16, 64], COLL = [0, 0.1, 0.25, 0.5];
  let di = 1, delta = 1, s = 0.9, ci = 0, seed = 1, series = null, timer = 0, busy = false;
  function exact() { return gn11FidExact(DIMS[di], delta, s, COLL[ci]); }
  /* sample in chunks of about 40 ms so the page stays responsive; a new request cancels the running one */
  function compute() {
    clearTimeout(timer); busy = true; series = null; render();
    const run = gn11FidRunner(DIMS[di], delta, s, COLL[ci], seed); let ms = 0;
    const step = () => {
      const t = performance.now(); let done = false;
      while (!done && performance.now() - t < 40) done = run.advance(500);
      ms += performance.now() - t;
      if (done) { series = run.out; series.ms = ms; busy = false; render(); }
      else { const p = $("#gn11FidProg"); if (p) p.textContent = "sampling… " + Math.round(100 * run.progress()) + "%"; timer = setTimeout(step, 0); }
    };
    timer = setTimeout(step, 30);
  }
  function plot() {
    const svg = $("#gn11FidSvg"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line"), good = css("--good");
    const ex = exact(), x0 = 44, x1 = 340, y0 = 30, y1 = 168;
    let top = ex.fid; if (series) for (const e of series) top = Math.max(top, e.fid);
    top = Math.max(0.5, top * 1.12); const step = top > 20 ? 5 : top > 8 ? 2 : top > 3 ? 1 : top > 1.5 ? 0.5 : 0.25;
    top = Math.ceil(top / step) * step;
    const X = (inv) => x0 + inv / 1e-3 * (x1 - x0), Y = (v) => y1 - v / top * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "Estimated FID against 1/N");
    for (let v = 0; v <= top + 1e-9; v += step) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (step < 1 ? v.toFixed(2) : v.toFixed(0))); }
    GN11_SIZES.forEach(n => { if (n <= 5000 || n === 50000) txt(svg, { x: X(1 / n), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, n >= 1000 ? (n / 1000) + "k" : String(n)); });
    txt(svg, { x: x0, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "∞");
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "sample size N (axis is 1/N)");
    svgEl("line", { x1: x0, y1: Y(ex.fid), x2: x1, y2: Y(ex.fid), stroke: good, "stroke-width": 1.5, "stroke-dasharray": "5 3" }, svg);
    txt(svg, { x: x1, y: Y(ex.fid) - 4, "text-anchor": "end", class: "rs-n", style: "fill:" + good }, "exact " + ex.fid.toFixed(3));
    if (!series) { txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n" }, busy ? "sampling 2 × 50,000 points…" : ""); return; }
    const f = gn11FitInf(series);
    svgEl("line", { x1: X(0), y1: Y(f.a), x2: X(1e-3), y2: Y(f.a + f.b * 1e-3), stroke: hot, "stroke-width": 1.5 }, svg);
    for (const e of series) svgEl("circle", { cx: X(1 / e.n), cy: Y(e.fid), r: 4, fill: acc, stroke: ink, "stroke-width": 0.5 }, svg);
    svgEl("circle", { cx: X(0), cy: Y(f.a), r: 4, fill: "none", stroke: hot, "stroke-width": 2 }, svg);
  }
  function render() {
    const ex = exact(), d = DIMS[di];
    $("#gn11FidDeltaO").textContent = delta.toFixed(1); $("#gn11FidSO").textContent = s.toFixed(2);
    plot();
    const rows = [["Exact FID", ex.fid.toFixed(3), "mean term " + ex.mean.toFixed(3) + " + covariance term " + ex.cov.toFixed(3)]];
    if (series) {
      const f = gn11FitInf(series), e1 = series[0], e5 = series[series.length - 1];
      rows.push(["FID, N = 1,000", e1.fid.toFixed(3), "bias " + (e1.fid - ex.fid >= 0 ? "+" : "") + (e1.fid - ex.fid).toFixed(3) + " (mean " + e1.mean.toFixed(3) + ", cov " + e1.cov.toFixed(3) + ")"]);
      rows.push(["FID, N = 50,000", e5.fid.toFixed(3), "bias " + (e5.fid - ex.fid >= 0 ? "+" : "") + (e5.fid - ex.fid).toFixed(3)]);
      rows.push(["FID∞ (line over N ≥ 5,000)", f.a.toFixed(3), "slope " + Math.round(f.b) + " per 1/N; " + (series.ms / 1000).toFixed(1) + " s here"]);
    } else rows.push(["Estimates", busy ? "computing…" : "–", busy ? '<span id="gn11FidProg">sampling…</span>' : "d = " + d]);
    $("#gn11FidRes").innerHTML = resHTML(rows);
    const tb = $("#gn11FidTab");
    tb.innerHTML = series ? series.map(e => `<tr><td class="num">${fmtN(e.n)}</td><td class="num">${e.mean.toFixed(3)}</td><td class="num">${e.cov.toFixed(3)}</td><td class="num">${e.fid.toFixed(3)}</td></tr>`).join("") : `<tr><td colspan="4" class="muted">${busy ? "computing…" : ""}</td></tr>`;
  }
  function init() {
    segInit("gn11FidD", di, (v) => { di = v; compute(); });
    segInit("gn11FidC", ci, (v) => { ci = v; compute(); });
    segInit("gn11FidSeed", seed, (v) => { seed = v; compute(); });
    const dl = $("#gn11FidDelta"), sl = $("#gn11FidS");
    dl.value = delta; sl.value = s;
    dl.addEventListener("input", () => { delta = Number(dl.value); series = null; render(); });
    sl.addEventListener("input", () => { s = Number(sl.value); series = null; render(); });
    dl.addEventListener("change", compute); sl.addEventListener("change", compute);
    Course.onCleanup(() => clearTimeout(timer));
    compute();
  }
  return { init, render };
})();

/* ================= Widget 2: precision, recall, density and coverage on the toy ================= */
const Prdc = (function () {
  let toy = 0, set = 3, k = 5, cache = {};
  const toyName = () => (toy ? "grid" : "ring");
  function data() {
    const key = toyName() + "|" + set + "|" + k;
    if (!cache[key]) {
      const R = gn11GenSet(toyName(), "same", 2000, 1), F = gn11GenSet(toyName(), GN11_SETS[set].key, 2000, 2);
      cache[key] = { R, F, m: gn11Prdc(R, F, k), h: gn11ModeHist(F, toyCentres(toyName())) };
    }
    return cache[key];
  }
  function drawScatter(D) {
    const cv = $("#gn11PrCv"), ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S, C = toyCentres(toyName());
    ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = rgba(rgbOf("--ink"), 0.5); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    for (const c of C) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.setLineDash([]);
    const real = rgba(rgbOf("--muted"), 0.5), gen = rgba(rgbOf("--accent"), 0.6), hot = rgbOf("--hot");
    ctx.fillStyle = real; for (let i = 0; i < D.R.length / 2; i++) ctx.fillRect(X(D.R[2 * i]) - 1, Y(D.R[2 * i + 1]) - 1, 2, 2);
    ctx.fillStyle = gen; for (let i = 0; i < D.F.length / 2; i++) ctx.fillRect(X(D.F[2 * i]) - 1.5, Y(D.F[2 * i + 1]) - 1.5, 3, 3);
    if (GN11_SETS[set].key === "dropout") {
      const r = Math.sqrt(D.m.rF[0]);
      ctx.strokeStyle = rgba(hot, 0.9); ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(X(D.F[0]), Y(D.F[1]), r * S, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = rgba(hot, 1); ctx.font = "13px sans-serif";
      ctx.fillText("outlier at (" + D.F[0] + ", " + D.F[1] + "): its k-NN ball, radius " + r.toFixed(2), 8, toy ? 20 : W - 10);
    }
  }
  function drawHist(svg, h) {
    svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
    const K = h.share.length, t = h.target, x0 = 34, x1 = 286, y0 = 30, y1 = 170, ox0 = 310, ox1 = 346;
    let top = Math.max(2 * t, ...h.share); top = Math.ceil(top * 100 / (top > 0.2 ? 10 : 2)) * (top > 0.2 ? 10 : 2) / 100;
    const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "Per-mode histogram · TV distance " + h.tv.toFixed(3));
    [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (100 * v).toFixed(top < 0.1 ? 1 : 0) + "%"); });
    const w = (x1 - x0) / K;
    h.share.forEach((sh, j) => {
      const x = x0 + j * w;
      svgEl("rect", { x: x + w * 0.15, y: Y(sh), width: w * 0.7, height: y1 - Y(sh), fill: acc }, svg);
      svgEl("rect", { x: x + w * 0.08, y: Y(t), width: w * 0.84, height: y1 - Y(t), fill: "none", stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
      if (K <= 8 || j % 5 === 0 || j === K - 1) txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(j + 1));
    });
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target " + (100 * t).toFixed(1) + "%)");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: ox1 + 2, y: Yo(v) + 4, class: "rs-n" }, Math.round(100 * v) + ""); });
    svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
    svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
    txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 0));
  }
  function render() {
    $("#gn11PrKO").textContent = String(k);
    const D = data(), m = D.m, h = D.h, K = toyCentres(toyName()).length;
    drawScatter(D); drawHist($("#gn11PrHist"), h);
    $("#gn11PrRes").innerHTML = resHTML([
      ["Precision", m.precision.toFixed(3), "generated points inside the real k-NN balls"],
      ["Recall", m.recall.toFixed(3), "real points inside the generated k-NN balls"],
      ["Density", m.density.toFixed(3), "real balls per generated point ÷ k (1 when equal)"],
      ["Coverage", m.coverage.toFixed(3), "real balls holding a generated point (≈ " + (1 - Math.pow(0.5, k)).toFixed(3) + " when equal)"],
      ["Modes covered", h.modes + " / " + K, "≥ 1% of samples within 0.3"],
      ["Good samples", pct(h.good), "within 0.3 of a centre"],
      ["TV distance", h.tv.toFixed(3), "histogram against the target"]
    ]);
  }
  function init() {
    segInit("gn11PrToy", toy, (v) => { toy = v; render(); });
    segInit("gn11PrSet", set, (v) => { set = v; render(); });
    const kl = $("#gn11PrK"); kl.value = k;
    kl.addEventListener("input", () => { k = Number(kl.value); render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 3: alignment metrics, published numbers ================= */
const Align = (function () {
  /* T2I-CompBench++ (Huang et al., arXiv 2307.06350v3, March 2025), table XII: Kendall's tau with human ratings */
  const AGREE = [
    { cat: "Colour binding", rows: [["CLIPScore", 0.1938], ["BLIP-VQA", 0.6297]] },
    { cat: "Shape binding", rows: [["CLIPScore", 0.0555], ["BLIP-VQA", 0.2707]] },
    { cat: "Texture binding", rows: [["CLIPScore", 0.2890], ["BLIP-VQA", 0.5177]] },
    { cat: "2D spatial", rows: [["CLIPScore", 0.2741], ["UniDet", 0.4756]] }
  ];
  /* VQAScore (Lin et al., ECCV 2024), table 1: Winoground and EqBen text / image / group scores (%) */
  const ORDER = [
    { cat: "Winoground", rows: [["CLIPScore (CLIP-L-14)", [27.8, 11.5, 7.8]], ["VQAScore (CLIP-FlanT5)", [60.0, 57.5, 46.0]]] },
    { cat: "EqBen", rows: [["CLIPScore (CLIP-L-14)", [35.0, 35.0, 25.0]], ["VQAScore (CLIP-FlanT5)", [59.3, 63.6, 47.9]]] }
  ];
  /* GenEval (Ghosh et al., NeurIPS 2023 Datasets and Benchmarks), table 2 */
  const TASKS = ["Single object", "Two objects", "Counting", "Colours", "Position", "Colour attribution", "Overall"];
  const GEN = [["SD v1.5", [0.97, 0.38, 0.35, 0.76, 0.04, 0.06, 0.43]], ["SD v2.1", [0.98, 0.51, 0.44, 0.85, 0.07, 0.17, 0.50]], ["SD-XL", [0.98, 0.74, 0.39, 0.85, 0.15, 0.23, 0.55]], ["IF-XL", [0.97, 0.74, 0.66, 0.81, 0.13, 0.35, 0.61]]];
  const CAPS = [
    "Kendall's τ between each automatic score and human ratings on T2I-CompBench prompts (1 = same ranking, 0 = unrelated). Source: T2I-CompBench++ (Huang et al., extended version of the NeurIPS 2023 benchmark, arXiv v3, March 2025), table XII. Published numbers, not computed here.",
    "Each test item has two images and two captions with the same words in a different order. Text score: does the metric pick the right caption for each image; image score: the right image for each caption; group: both, for both. Chance is 25%, 25% and 16.7%. Source: Lin et al., VQAScore (ECCV 2024), table 1. Published numbers.",
    "Share of prompts that a detector-based check judges correct (Mask2Former for objects, counts and positions; CLIP for colours). Source: GenEval (Ghosh et al., NeurIPS 2023 Datasets and Benchmarks), table 2. Published numbers."
  ];
  let tab = 0;
  function bars(svg, groups, maxV, fmtV, chance) {
    const acc = css("--accent"), muted = css("--muted"), line = css("--line"), ink = css("--ink");
    const x0 = 150, x1 = 330; let y = 24;
    const X = (v) => x0 + v / maxV * (x1 - x0);
    groups.forEach(g => {
      txt(svg, { x: 4, y: y + 10, class: "rs-t" }, g.cat); y += 16;
      g.rows.forEach((r, i) => {
        const vals = Array.isArray(r[1]) ? r[1] : [r[1]];
        txt(svg, { x: 12, y: y + 10, class: "rs-n" }, r[0]);
        vals.forEach((v, j) => {
          const h = vals.length > 1 ? 7 : 11, yy = y + j * (h + 1);
          svgEl("rect", { x: x0, y: yy, width: Math.max(0.5, X(v) - x0), height: h, fill: i === 0 ? muted : acc }, svg);
          txt(svg, { x: X(v) + 3, y: yy + h - 1, class: "rs-n" }, fmtV(v) + (vals.length > 1 ? " " + ["text", "image", "group"][j] : ""));
        });
        y += vals.length > 1 ? 26 : 15;
      });
      y += 6;
    });
    for (let v = 0; v <= maxV + 1e-9; v += maxV / 4) {
      svgEl("line", { x1: X(v), y1: 18, x2: X(v), y2: y - 4, stroke: line, "stroke-width": 0.5 }, svg);
      txt(svg, { x: X(v), y: y + 8, "text-anchor": "middle", class: "rs-n" }, fmtV(v));
    }
    if (chance) chance.forEach(c => { svgEl("line", { x1: X(c), y1: 18, x2: X(c), y2: y - 4, stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg); txt(svg, { x: X(c), y: y + 20, "text-anchor": "middle", class: "rs-n" }, "chance " + c); });
    return y + (chance ? 26 : 14);
  }
  function render() {
    const svg = $("#gn11AlSvg"); svg.innerHTML = "";
    let h;
    if (tab === 0) { h = bars(svg, AGREE, 0.8, v => v.toFixed(2)); }
    else if (tab === 1) { h = bars(svg, ORDER, 80, v => v.toFixed(1), [25, 16.7]); }
    else {
      const acc = css("--accent"), line = css("--line"), hot = css("--hot");
      const x0 = 112, cw = 56; let y = 30;
      GEN.forEach((g, j) => txt(svg, { x: x0 + j * cw + cw / 2, y: 18, "text-anchor": "middle", class: "rs-t" }, g[0]));
      TASKS.forEach((t, i) => {
        txt(svg, { x: 4, y: y + 13, class: i === TASKS.length - 1 ? "rs-t" : "rs-n" }, t);
        GEN.forEach((g, j) => {
          const v = g[1][i];
          svgEl("rect", { x: x0 + j * cw + 4, y: y + 2, width: cw - 8, height: 16, fill: v < 0.3 ? hot : acc, opacity: (0.25 + 0.75 * v).toFixed(2), stroke: line, "stroke-width": 0.5 }, svg);
          txt(svg, { x: x0 + j * cw + cw / 2, y: y + 14, "text-anchor": "middle", class: "rs-n", style: "fill:" + css("--ink") }, v.toFixed(2));
        });
        y += 22;
      });
      h = y + 4;
    }
    svg.setAttribute("viewBox", "0 0 360 " + Math.ceil(h));
    $("#gn11AlCap").textContent = CAPS[tab];
  }
  function init() { segInit("gn11AlTab", tab, (v) => { tab = v; render(); }); render(); }
  return { init, render };
})();

/* ================= Widget 4: memorization, published numbers ================= */
const Memo = (function () {
  /* Carlini et al., Extracting Training Data from Diffusion Models (USENIX Security 2023) */
  const T1 = [["StyleGAN-ADA", "GAN", 150, 2.9], ["DiffBigGAN", "GAN", 57, 4.6], ["E2GAN", "GAN", 95, 11.3], ["NDA", "GAN", 70, 12.6], ["WGAN-ALP", "GAN", 49, 13.0], ["OpenAI-DDPM", "DDPM", 301, 2.9], ["DDPM", "DDPM", 232, 3.2]];
  let tab = 0;
  function funnel(svg) {
    const acc = css("--accent"), hot = css("--hot"), line = css("--line");
    const rows = [["Most-duplicated captions used as prompts", 350000], ["Images generated (500 per prompt)", 175000000], ["Extracted, strict ℓ2 definition", 94], ["Near-copies, adding manual inspection", 109]];
    const x0 = 8, x1 = 352, lo = 0, hi = Math.log10(2e8);
    const W = (v) => (Math.log10(v) - lo) / (hi - lo) * (x1 - x0);
    let y = 22;
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "Stable Diffusion (log scale)");
    rows.forEach((r, i) => {
      svgEl("rect", { x: x0, y, width: W(r[1]), height: 14, fill: i >= 2 ? hot : acc }, svg);
      txt(svg, { x: x0, y: y + 27, class: "rs-n" }, r[0] + ": " + fmtN(r[1]));
      y += 36;
    });
    txt(svg, { x: 4, y: y + 4, class: "rs-t" }, "Imagen (2B parameters)");
    y += 12;
    [["Most-duplicated prompts × 500 images", "1,000 × 500"], ["Memorized training images found", "23"], ["Among 500 outlier (non-duplicated) prompts", "3"]].forEach(r => { txt(svg, { x: 12, y: y + 10, class: "rs-n" }, r[0] + ": " + r[1]); y += 16; });
    return y + 4;
  }
  function table1(svg) {
    const acc = css("--accent"), muted = css("--muted"), line = css("--line");
    const x0 = 112, x1 = 300, mx = 320, X = (v) => x0 + v / mx * (x1 - x0);
    let y = 24;
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "CIFAR-10: training images extracted from 1M generations");
    T1.forEach(r => {
      txt(svg, { x: 4, y: y + 11, class: "rs-n" }, r[0]);
      svgEl("rect", { x: x0, y: y + 1, width: X(r[2]) - x0, height: 12, fill: r[1] === "GAN" ? muted : acc }, svg);
      txt(svg, { x: X(r[2]) + 3, y: y + 11, class: "rs-n" }, r[2] + " · FID " + r[3].toFixed(1));
      y += 18;
    });
    svgEl("line", { x1: x0, y1: 18, x2: x0, y2: y, stroke: line }, svg);
    return y + 4;
  }
  function dedup(svg) {
    const acc = css("--accent"), good = css("--good");
    const x0 = 150, x1 = 330, X = (v) => x0 + v / 1400 * (x1 - x0);
    let y = 24;
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "CIFAR-10 diffusion model, regenerated training images");
    [["Original training set (50,000)", 1280, acc], ["Deduplicated (5,275 removed)", 986, good]].forEach(r => {
      txt(svg, { x: 4, y: y + 12, class: "rs-n" }, r[0]);
      svgEl("rect", { x: x0, y: y + 2, width: X(r[1]) - x0, height: 14, fill: r[2] }, svg);
      txt(svg, { x: X(r[1]) - 4, y: y + 13, "text-anchor": "end", class: "rs-n", style: "fill:" + css("--surface") }, fmtN(r[1]));
      y += 24;
    });
    txt(svg, { x: 4, y: y + 10, class: "rs-n" }, "Stable Diffusion: extraction concentrated on images duplicated ≥ 100 times");
    return y + 18;
  }
  const NOTES = [
    () => "Per prompt: 94 / 350,000 = " + (94 / 350000 * 100).toFixed(3) + "%. Per generated image: " + (94 / 175e6).toExponential(1) + ". Rare on average, certain for the right prompts.",
    () => "At similar FID (2.9 against 2.9–3.2) the diffusion models regenerated " + (232 / 150).toFixed(2) + "–" + (301 / 150).toFixed(2) + " times as many training images as StyleGAN-ADA.",
    () => "Removing " + (Math.round(5275 / 50000 * 1000) / 10).toFixed(1) + "% of the images as near-duplicates cut the regenerated images by " + ((1 - 986 / 1280) * 100).toFixed(0) + "%, not to zero: 986 is " + (986 / 50000 * 100).toFixed(1) + "% of the training set."
  ];
  function render() {
    const svg = $("#gn11MemSvg"); svg.innerHTML = "";
    const h = [funnel, table1, dedup][tab](svg);
    svg.setAttribute("viewBox", "0 0 360 " + Math.ceil(h));
    $("#gn11MemOut").textContent = NOTES[tab]();
  }
  function init() { segInit("gn11MemTab", tab, (v) => { tab = v; render(); }); render(); }
  return { init, render };
})();

/* ================= Widget 5: watermark detection as a test (simulation) ================= */
const Wm = (function () {
  const KB = 48, USERS = [1, 1000, 100000];
  let tau = 41, pf = 0.1, ui = 0, sim = null;
  function run() { sim = gn11WmSim(KB, pf, tau, 100000, 10000, 1); }
  function render() {
    $("#gn11WmTauO").textContent = String(tau); $("#gn11WmPO").textContent = pf.toFixed(2);
    const svg = $("#gn11WmSvg"); svg.innerHTML = "";
    const acc = css("--accent"), muted = css("--muted"), hot = css("--hot"), line = css("--line"), ink = css("--ink");
    const x0 = 30, x1 = 346, y0 = 26, y1 = 150, X = (m) => x0 + m / KB * (x1 - x0), bw = (x1 - x0) / (KB + 1);
    const p0 = [], p1 = []; for (let m = 0; m <= KB; m++) { p0.push(gn11BinPmf(KB, 0.5, m)); p1.push(gn11BinPmf(KB, 1 - pf, m)); }
    const top = Math.max(...p0, ...p1) * 1.08, Y = (v) => y1 - v / top * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "Matching bits out of 48: clean (grey) and watermarked after the attack (accent)");
    svgEl("line", { x1: x0, y1: y1, x2: x1, y2: y1, stroke: line }, svg);
    for (let m = 0; m <= KB; m++) {
      svgEl("rect", { x: X(m) - bw * 0.4, y: Y(p0[m]), width: bw * 0.8, height: y1 - Y(p0[m]), fill: muted, opacity: 0.7 }, svg);
      svgEl("rect", { x: X(m) - bw * 0.25, y: Y(p1[m]), width: bw * 0.5, height: y1 - Y(p1[m]), fill: acc, opacity: 0.85 }, svg);
    }
    [0, 12, 24, 36, 48].forEach(m => txt(svg, { x: X(m), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(m)));
    svgEl("line", { x1: X(tau) - bw / 2, y1: y0 - 4, x2: X(tau) - bw / 2, y2: y1, stroke: hot, "stroke-width": 2 }, svg);
    txt(svg, { x: X(tau) - bw / 2 - 3, y: y0 + 6, "text-anchor": "end", class: "rs-n", style: "fill:" + hot }, "flag if ≥ " + tau);
    const fpr = gn11BinTail(KB, 0.5, tau), tpr = gn11BinTail(KB, 1 - pf, tau), N = USERS[ui], fprN = Math.min(1, N * fpr);
    const fmtP = (v) => v === 0 ? "0" : v >= 0.001 ? (100 * v).toFixed(2) + "%" : v.toExponential(1);
    $("#gn11WmRes").innerHTML = resHTML([
      ["False-positive rate", fmtP(fpr), "exact: P(Bin(48, ½) ≥ " + tau + ")"],
      ["… with " + fmtN(N) + (N === 1 ? " key" : " keys"), fmtP(fprN), N === 1 ? "one watermark key tested" : "union bound: keys × rate"],
      ["Detection rate", fmtP(tpr), "exact: P(Bin(48, " + (1 - pf).toFixed(2) + ") ≥ " + tau + ")"],
      ["Simulated, 100,000 clean", sim ? sim.fp + " flagged" : "–", sim ? "measured rate " + fmtP(sim.fpr) + (sim.fp === 0 ? " (below 1 in 100,000 cannot be seen)" : "") : ""],
      ["Simulated, 10,000 marked", sim ? sim.tp + " found" : "–", sim ? "measured rate " + fmtP(sim.tpr) : ""]
    ]);
  }
  function init() {
    const tl = $("#gn11WmTau"), pl = $("#gn11WmP");
    tl.value = tau; pl.value = pf;
    tl.addEventListener("input", () => { tau = Number(tl.value); sim = null; render(); });
    pl.addEventListener("input", () => { pf = Number(pl.value); sim = null; render(); });
    segInit("gn11WmUsers", ui, (v) => { ui = v; render(); });
    $("#gn11WmRun").addEventListener("click", () => { run(); render(); });
    run(); render();
  }
  return { init, render };
})();

/* ================= Practice data ================= */
const CARDS = [
  ["What does FID compute?", "The Fréchet (2-Wasserstein) distance between Gaussians fitted to Inception-v3 pool features of real and generated images: ‖μ_r − μ_g‖² + tr(Σ_r + Σ_g − 2(Σ_rΣ_g)^½). Lower is better; convention: 50,000 samples against the training set."],
  ["FID's two terms", "Mean term ‖μ_r − μ_g‖²: features shifted on average. Covariance term tr(Σ_r + Σ_g − 2(Σ_rΣ_g)^½): spread differs, e.g. lost variety. In 1D: (μ_r − μ_g)² + (σ_r − σ_g)²."],
  ["Why is FID biased, and what is FID∞?", "Estimated means and covariances add noise that lands on the positive side: E[FID_N] ≈ FID∞ + K/N with a model-dependent K, so a fixed N can rank models wrongly. FID∞: fit FID against 1/N for N ≥ 5,000 and read it at 0 (Chong and Forsyth)."],
  ["Inception Score and its flaws", "exp(E KL(p(y|x) ‖ p(y))): confident and class-diverse outputs. Never uses real images, blind to within-class diversity and copying, depends on the exact Inception weights (11.24 vs 9.74 vs 10.85 on CIFAR-10 train), can be gamed adversarially."],
  ["KID", "MMD² on Inception features with the cubic kernel (xᵀy/d + 1)³, estimated by a U-statistic over distinct pairs: unbiased, can be negative, compares up to third moments, O(N²d), so computed on subsets of 1,000."],
  ["k-NN precision and recall", "Manifold = union of balls with radius = distance to the k-th nearest neighbour (k = 3 in Kynkäänniemi et al.). Precision: generated samples inside the real manifold. Recall: real samples inside the generated manifold. Truncation raises precision, lowers recall."],
  ["Density and coverage", "Balls around real points only. Density: real balls per generated sample ÷ k (expectation 1 when equal). Coverage: real points whose ball holds a generated sample (→ 1 − 2⁻ᵏ when equal, 0.969 at k = 5). Robust to generated outliers, which inflate recall."],
  ["Which features besides Inception?", "FD on DINOv2 ViT-L/14 (Stein et al.: agrees better with people; Inception FID under-ranks diffusion models). CMMD: MMD with an RBF kernel on CLIP ViT-L/14 features (unbiased). For special domains, a domain encoder or the downstream task."],
  ["CLIPScore's blind spots", "Contrastive CLIP is close to a bag of words: word order, counts and attribute binding barely move it (Winoground group score 7.8% vs chance 16.7%; colour-binding agreement τ = 0.19). Use detector or VQA checks (GenEval, T2I-CompBench, TIFA, DSG, VQAScore)."],
  ["What did Carlini et al. extract from Stable Diffusion?", "350,000 most-duplicated captions × 500 generations: 94 training images extracted under a strict ℓ2 definition (109 with manual near-copies), concentrated on images duplicated ≥ ~100 times. Diffusion models memorized more than GANs of equal FID on CIFAR-10."],
  ["Mitigating memorization", "Deduplicate (CIFAR-10: 1,280 → 986 regenerated, not zero), diversify captions (several captions per image cut similarity 0.663 → 0.470 at no FID cost), remove sensitive images, audit with duplicated and specific captions. DP training is principled but did not converge in Carlini et al.'s attempt."],
  ["Watermark detection as a test", "No watermark ⇒ matches ~ Bin(k, ½). Flag at ≥ τ; FPR = exact binomial tail. 48 bits: τ = 41 → 3.1 × 10⁻⁷ per key; 1,000 keys need τ = 44 (union bound). Measuring 10⁻⁶ empirically needs ~3 million clean images (rule of three)."],
  ["Watermark, C2PA manifest, detector: what each proves", "Keyed watermark: survives common edits, exact FPR, removable by regeneration (pixel-level marks). C2PA manifest: signed proof of origin and integrity, lost with metadata. Learned detector: no key needed, but learns its training generator's fingerprint and fails on new ones (UnivFD's sink class)."]
];

const QS = [
  { id: "gn11q_fid", type: "single", diff: 1,
    stem: "<p>What exactly does FID compare?</p>",
    options: [
      ["The average Inception class confidence of generated images against real ones", "That is closer to the Inception Score's ingredients, and IS does not even use real images."],
      ["Gaussians fitted to Inception-v3 pooled features of generated and real images, through the Fréchet distance between them", "Correct. Means and covariances of the features, compared with the closed-form 2-Wasserstein distance between Gaussians."],
      ["Each generated image with its nearest real image, averaged over pixels", "FID works on distribution statistics in feature space, not on per-image pixel matches."],
      ["The log-likelihood of real images under the generator", "Many generators have no likelihood; FID never evaluates one."]
    ], correct: [1],
    explain: "<p>FID = ‖μ_r − μ_g‖² + tr(Σ_r + Σ_g − 2(Σ_rΣ_g)^½) on Inception features. It sees only the first two moments.</p>" },
  { id: "gn11q_is", type: "single", diff: 1,
    stem: "<p>A generator outputs one sharp image per ImageNet class, always the same image for a class, each classified with probability 1. What is its Inception Score?</p>",
    options: [
      ["About 1: no diversity at all", "Diversity across classes is perfect; IS only measures class diversity, not diversity within a class."],
      ["1,000, the maximum", "Correct. p(y|x) is one-hot and p(y) uniform, so every KL equals log 1000 and IS = 1,000, although each class has one image."],
      ["It cannot be computed without real images", "IS never uses real images, which is one of its flaws."],
      ["0", "IS is at least 1 (the exponential of a non-negative mutual information)."]
    ], correct: [1],
    explain: "<p>IS rewards confident, class-diverse outputs and is blind to within-class diversity and copying.</p>" },
  { id: "gn11q_1d", type: "numeric", diff: 2, answer: 2, tol: 0.001, unit: "",
    stem: "<p>Compute the Fréchet distance (FID's formula) between two one-dimensional Gaussians N(0, 1) and N(1, 4), where 4 is the variance.</p>",
    mistakes: { 10: "You squared the difference of variances, (1 − 4)², and added the mean term. The covariance term uses standard deviations: (1 − 2)².", 1: "That is only the covariance term (or only the mean term); FID adds both.", 6: "You dropped the cross term: 1 + (1 + 4) = 6. The covariance term is 1 + 4 − 2√(1·4) = 1." },
    explain: "<p>(0 − 1)² + (1 − 2)² = 1 + 1 = 2. Equivalently 1 + (1 + 4 − 2√(1·4)) = 2.</p>" },
  { id: "gn11q_incomp", type: "multi", diff: 2,
    stem: "<p>Which of these can make two FID numbers incomparable even if the generators are identical? Select all that apply.</p>",
    options: [
      ["A different resize function before Inception", "Correct. Parmar et al. measured several FID points from the resize alone (lesson 0.1)."],
      ["A different number of generated samples N", "Correct. The estimate's bias falls as 1/N and depends on the model."],
      ["A different reference set (training set against validation set)", "Correct. FID is a distance to a specific set of real images."],
      ["The order in which the images are fed to the network", "Means and covariances do not depend on order; this changes nothing."],
      ["A different port of the Inception weights", "Correct. Ports differ slightly, as Barratt and Sharma showed for IS."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Compare only FIDs from the same code, resize, reference set and N, at stated sampling settings.</p>" },
  { id: "gn11q_out", type: "single", diff: 2,
    stem: "<p>A generator drops three of the eight ring modes, and one of its 2,000 samples lands far from everything. Which metric jumps toward 1 because of that single sample?</p>",
    options: [
      ["Precision", "Precision uses balls around real points; one generated outlier only lowers it slightly."],
      ["Recall", "Correct. The outlier's k-NN ball among generated points is huge and covers real points in the dropped modes: in the widget recall goes from 0.620 to 0.999."],
      ["Coverage", "Coverage uses balls around real points only, so it stays at 0.618."],
      ["Density", "Density counts real balls containing generated points; one outlier inside none barely changes it."]
    ], correct: [1],
    explain: "<p>Generated outliers inflate k-NN recall; real outliers inflate precision. Density and coverage use only real balls.</p>" },
  { id: "gn11q_cov", type: "numeric", diff: 3, answer: 0.875, tol: 0.003, unit: "",
    stem: "<p>Real and generated samples come from the same distribution, both very large. What is the expected coverage with k = 3?</p>",
    mistakes: { 0.969: "That is the value for k = 5.", 0.5: "That is the value for k = 1.", 1: "Coverage is below 1 even for identical distributions: a real ball can contain only real points.", 0.125: "That is the probability a ball holds no generated point, (1/2)³; coverage is one minus it." },
    explain: "<p>The ball around a real point misses all generated points when its k nearest other points are all real, probability → (1/2)^k. Coverage → 1 − 1/8 = 0.875.</p>" },
  { id: "gn11q_trunc", type: "single", diff: 1,
    stem: "<p>You raise the truncation strength of a StyleGAN (lesson 13.5). What happens to k-NN precision and recall?</p>",
    options: [
      ["Both rise", "Truncation trades diversity for typical samples; it cannot improve coverage of the data."],
      ["Precision rises, recall falls", "Correct. Samples move toward the dense centre: more realistic, less of the data covered. At maximum truncation recall reaches zero while precision stays high (Kynkäänniemi et al. 2019)."],
      ["Precision falls, recall rises", "That is the effect of too much spread, the opposite of truncation."],
      ["Neither changes; only FID moves", "Splitting this trade-off is exactly what precision and recall are for."]
    ], correct: [1],
    explain: "<p>The widget's \"too narrow\" set (sd 0.05) shows it in miniature: precision 1.000, recall 0.805.</p>" },
  { id: "gn11q_kid", type: "single", diff: 3,
    stem: "<p>Why is KID's standard estimator unbiased while FID's is not?</p>",
    options: [
      ["KID uses more images", "KID is usually computed on smaller subsets (1,000 images)."],
      ["KID averages the kernel over distinct pairs only, so every term has the population expectation; FID plugs noisy estimates into a squared norm and a concave matrix square root", "Correct. The U-statistic drops the i = j terms that would add a positive bias; FID's plug-in estimate is biased by both the norm and the square root."],
      ["KID uses CLIP features", "KID uses Inception features; CMMD uses CLIP. The feature space does not decide bias."],
      ["KID ignores covariances", "The cubic kernel compares moments up to order three, more than FID."]
    ], correct: [1],
    explain: "<p>Unbiasedness also means KID can be negative when the distributions match.</p>" },
  { id: "gn11q_code", type: "code", diff: 3,
    stem: "<p>A colleague compares two models with this script. What is wrong?</p><pre><code>real = feats(train_images)            # 50,000 images\nfa = feats(model_a.sample(50_000))\nfb = feats(model_b.sample(5_000))     # model B is slow\nprint(fid(fa, real), fid(fb, real))   # 3.9 and 4.6\n# conclusion: A is better</code></pre>",
    options: [
      ["Nothing: both use the same reference set", "The reference set matches, but the generated sample sizes do not."],
      ["The FIDs use different N, and FID's bias grows as N shrinks, so B's number is inflated; compare at equal N, extrapolate to FID∞, or use KID", "Correct. With 5,000 samples B carries a larger positive bias than A with 50,000; the gap of 0.7 may be partly or wholly bias."],
      ["FID must be computed on the validation set, never the training set", "Either is acceptable if stated and used for both; that is not the error here."],
      ["Model B should be sampled with a different seed", "A seed changes the noise of the estimate, not its bias."]
    ], correct: [1],
    explain: "<p>E[FID_N] ≈ FID∞ + K/N with a model-dependent K, so the comparison needs equal N or FID∞.</p>" },
  { id: "gn11q_clip", type: "multi", diff: 2,
    stem: "<p>Which statements about CLIPScore are true? Select all that apply.</p>",
    options: [
      ["Hessel et al. defined it as 2.5 · max(cos, 0) between CLIP's image and text embeddings", "Correct. Other implementations use 100 · max(cos, 0) or the raw cosine."],
      ["It reliably checks which colour belongs to which object", "False. On T2I-CompBench colour binding its agreement with people is τ = 0.19, against 0.63 for BLIP-VQA."],
      ["Scores from different papers are directly comparable", "False. Conventions and CLIP models differ."],
      ["On Winoground it does worse than chance at getting both directions right", "Correct. A group score of 7.8% against 16.7% for guessing, in the VQAScore paper's table."]
    ], correct: [0, 3],
    explain: "<p>CLIP behaves close to a bag of words; use detector or VQA checks for composition.</p>" },
  { id: "gn11q_dup", type: "single", diff: 1,
    stem: "<p>In Carlini et al.'s attack on Stable Diffusion, which training images were extracted most?</p>",
    options: [
      ["Random images, uniformly", "Extraction was concentrated, not uniform."],
      ["Images duplicated many times in the training set (about 100 or more), prompted with their own captions", "Correct. Duplicates weigh more in training and a matching caption retrieves them; 94 strict extractions came from 350,000 duplicated captions."],
      ["Images with the highest resolution", "Resolution was not the factor reported."],
      ["Outliers far from all other images", "For Stable Diffusion they found none among 10,000 outliers; Imagen had 3 among 500."]
    ], correct: [1],
    explain: "<p>Deduplicate, diversify captions and audit with duplicated captions first.</p>" },
  { id: "gn11q_audit", type: "order", diff: 2,
    stem: "<p>Put the steps of a memorization audit in order.</p>",
    items: ["Choose risky prompts: captions of the largest duplicate clusters and very specific captions", "Generate many samples per prompt with the production sampler", "Search the training set for each sample's nearest neighbours in a copy-detection feature space", "Flag pairs above a calibrated threshold and review the top matches by eye", "Fix the data (deduplicate, diversify captions, remove sensitive images) and re-audit"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>The audit targets where memorization is likely, measures with calibrated copy detection, and feeds back into the data.</p>" },
  { id: "gn11q_rule3", type: "numeric", diff: 3, answer: 300000, tol: 6000, unit: "images",
    stem: "<p>You want to show by measurement, with 95% confidence, that a watermark detector's false-positive rate is below 10⁻⁵. About how many clean images must you test with zero false alarms?</p>",
    mistakes: { 100000: "1/FPR gives an expected count of one false alarm, not a 95% bound; you need about 3/FPR.", 3: "3 is the numerator of the rule of three; the count is 3 divided by the rate.", 30000: "Off by a factor of ten: 3 / 10⁻⁵ = 300,000." },
    explain: "<p>With zero events in n trials, the 95% upper bound is about −ln(0.05)/n ≈ 3/n (rule of three). n ≈ 3/10⁻⁵ = 300,000 (299,573 with ln 20).</p>" },
  { id: "gn11q_det", type: "single", diff: 1,
    stem: "<p>A classifier trained to tell real images from ProGAN images labels almost all images from a latent diffusion model as real. What is the best explanation?</p>",
    options: [
      ["Diffusion images are photographs", "They are generated; the detector simply does not see the cues it learned."],
      ["It learned ProGAN's own artefacts, so 'real' became a sink class for everything without them; a new generator is a distribution shift", "Correct. This is UnivFD's analysis; frozen CLIP features transfer better but the next generator is still a shift (9.4)."],
      ["The diffusion images were watermarked", "A watermark does not make a detector call an image real."],
      ["The classifier was too small", "Capacity is not the issue: it learned the wrong, generator-specific cue."]
    ], correct: [1],
    explain: "<p>Detectors need continual updating and calibrated thresholds; provenance should rest on watermarks and credentials.</p>" }
];

const OES = [
  { id: "gn11oe_stein", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "In a large human study, diffusion models produced the most realistic images, yet Inception-based FID ranked them below GANs. Explain how that can happen.",
    model: "<p>FID is the Fréchet distance between Gaussians fitted to Inception-v3 features. Three things in that definition can disagree with people. First, the features: Inception was trained on ImageNet classes, so its pooled features encode class evidence and texture statistics. Kynkäänniemi et al. (2023) showed that matching the top-1 ImageNet class histogram alone lowered FFHQ FID by 11% with no better images. A model can be closer in 'ImageNet class space' without looking more real, and a model whose images are realistic but trigger classes at different rates looks worse. Second, the Gaussian summary: only means and covariances are compared, and the features are not Gaussian. Third, the reference: FID rewards closeness to the reference set's distribution, not realism; stylistic choices like guidance move away from it. Stein et al. (2023) collected over 207,000 human judgments on 41 models and found that DINOv2 ViT-L/14 features agreed far better with people, and recommended them. So: Inception FID measures a particular feature-statistics distance, which diffusion models' different artefacts and diversity patterns move differently from GANs'.</p>",
    must: ["FID = Fréchet distance of Gaussians on Inception features", "Inception features encode ImageNet classes", "Stein et al.: DINOv2 features agree better with people"],
    nice: ["Kynkäänniemi 2023 class-histogram resampling, −11%"],
    senior: ["Proposes reporting a second feature space and a human study rather than switching blindly"],
    flags: ["Says diffusion models are 'really worse' because FID says so", "Treats FID as a measure of realism per image"],
    follow: ["What would you check before trusting FD-DINOv2 on medical images?", "How could a training method game Inception features?", "Why does guidance move FID and preference in opposite directions?"] },
  { id: "gn11oe_m1", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the Fréchet distance between two Gaussians, at least for one dimension and for commuting covariances, and explain how you would compute the matrix square root term robustly.",
    model: "<p>W₂²(P, Q) = min over couplings of E‖X − Y‖². Writing X = μ₁ + X̃, Y = μ₂ + Ỹ, the cross term vanishes and E‖X − Y‖² = ‖μ₁ − μ₂‖² + tr Σ₁ + tr Σ₂ − 2E[X̃ᵀỸ]. Minimizing means maximizing the correlation. In 1D, Cauchy–Schwarz bounds E[X̃Ỹ] ≤ σ₁σ₂, attained by Ỹ = (σ₂/σ₁)X̃, giving (μ₁ − μ₂)² + (σ₁ − σ₂)². With commuting covariances, couple each shared eigen-direction separately: Σᵢ(√aᵢ − √bᵢ)² = tr(Σ₁ + Σ₂ − 2(Σ₁Σ₂)^½). The general Gaussian case (Dowson and Landau) gives the same formula with the maximal correlation tr(Σ₂^½Σ₁Σ₂^½)^½. Computation: Σ₁Σ₂ is not symmetric, and a general sqrtm can return small imaginary parts from round-off; instead compute the eigenvalues of the symmetric PSD matrix Σ₁^½Σ₂Σ₁^½ (same eigenvalues as Σ₁Σ₂), clip tiny negatives to zero, and sum their square roots. Example: N(0,1) vs N(1,4) gives 1 + 1 = 2.</p>",
    must: ["Mean term separates", "1D result (μ₁−μ₂)² + (σ₁−σ₂)² via the monotone coupling", "Trace formula for commuting case"],
    nice: ["Symmetric eigen-route for tr(Σ₁Σ₂)^½"],
    senior: ["Notes FID only uses two moments and that the features are not Gaussian"],
    flags: ["Squares the difference of variances", "Ignores the cross term in the expansion"],
    follow: ["Why does the bias of the estimate grow with dimension?", "What changes if one covariance is singular?", "How does this relate to FVD in 13.12?"] },
  { id: "gn11oe_debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team's reimplementation of a published model gives FID 7.9 on FFHQ-256; the paper reports 5.1. The images look comparable. How do you find out what is going on?",
    model: "<p>First suspect the evaluation, not the model. (1) Resize and file handling: which library and filter resized to 299, and were images saved as JPEG at any point? Parmar et al. showed the resize alone moves FID by several points on FFHQ and JPEG quality 75 by about 21 (lesson 0.1); use clean-FID or the paper's exact code. (2) Inception port and weights: use the TensorFlow-compatible reference. (3) Reference set: training set or a subset, which resolution, how many images; recompute the real statistics with the same pipeline. (4) N: 50,000 samples, as the paper; fewer inflates FID by a model-dependent bias; check with FID at several N or FID∞. (5) Sampling settings: truncation ψ, noise inputs, EMA weights, guidance or steps for diffusion. Then validate the pipeline by evaluating the authors' released checkpoint or samples with your code: if that also gives about 7.9, the gap is evaluation; if it gives 5.1, the gap is your model. Report both numbers with settings, and add precision/recall or FD-DINOv2 to see whether the difference is fidelity or coverage.</p>",
    must: ["Resize and compression", "Sample size N and bias", "Reference set and Inception implementation", "Evaluate the released checkpoint with the same code"],
    nice: ["Truncation, EMA weights, sampling settings"],
    senior: ["Separates evaluation error from model error before touching training"],
    flags: ["Starts retraining or tuning before checking the metric pipeline", "Compares FIDs at different N"],
    follow: ["How many FID points can a resize change cause?", "How would you report the discrepancy in a paper?", "Which second metric tells fidelity from coverage?"] },
  { id: "gn11oe_sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the evaluation and release checklist for a new version of a text-to-image model that will be served to the public.",
    model: "<p>Quality and diversity: Inception FID at 50,000 with a fixed pipeline for comparability, FD-DINOv2 or CMMD as a second opinion, precision/recall or density/coverage to split fidelity from coverage, per-category counts for content that must stay balanced; all as regression screens on every build. Alignment: a versioned prompt suite with detector and VQA checks (GenEval-style objects, counts, colours, positions; VQAScore or DSG for complex prompts), plus a preference model as a cheap proxy, never the gate. Gate: pre-registered pairwise human study against the current model on a fixed gold set, ~385+ pairs per criterion for ±5 points, separate criteria for faithfulness and quality, blind and randomized. Memorization: extraction audit on duplicated and specific captions with copy-detection search and calibrated thresholds; dataset deduplication and caption diversity upstream. Data: provenance and licence records, hash-list filtering for abuse material, documented sources (legal team decides). Safety: prompt and output classifiers covering more than sexual content, red-team rounds, rate limits and abuse monitoring; no reliance on concept erasure alone. Provenance: watermark every output with a keyed scheme at a fixed false-positive rate, attach C2PA manifests, follow marking duties (16.7). Online: A/B test on the product metric, monitoring of filter hit rates and complaints.</p>",
    must: ["Automatic metrics as screens with fixed settings", "Pairwise human study as the gate with sample size", "Memorization audit", "Safety filters and red teaming", "Watermark and C2PA provenance"],
    nice: ["Second feature space; split precision/recall", "Detector/VQA alignment suite"],
    senior: ["Pre-registration, versioned gold sets, and ownership of each check; legal decisions routed to legal"],
    flags: ["Ships on FID alone", "Relies on concept erasure for safety", "No memorization check"],
    follow: ["What false-positive rate would you choose for the watermark detector and why?", "How do you keep the prompt suite from being overfitted?", "What do you monitor in the first week?"] },
  { id: "gn11oe_carlini", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss Carlini et al., 'Extracting Training Data from Diffusion Models' (2023): method, results, and what it means for training and releasing image generators.",
    model: "<p>Method: prompt Stable Diffusion with the captions of its 350,000 most-duplicated training images, 500 generations each (175 million), flag prompts whose generations collapse to near-identical images (a sign of memorization), and confirm against the training image with a strict ℓ2-based definition. Results: 94 extracted images (109 with manual near-copies), many of identifiable people, products and logos, concentrated on images duplicated about 100 or more times; 23 from Imagen's top 1,000 duplicated prompts, and 3 among 500 outliers. On CIFAR-10, diffusion models memorized more than GANs of equal FID (232–301 vs 150 per million generations), and membership inference reached 71% TPR at 1% FPR. Deduplicating CIFAR-10 cut regenerated images from 1,280 to 986, and DP-SGD did not converge. Implications: memorization is rare per sample but reliable for duplicated, specific captions; FID does not detect it; deduplicate and diversify captions before training; audit before release; treat models trained on sensitive data as able to leak it. Limits: the attack finds a lower bound; it is targeted at duplicates, so absence of findings is not proof of absence.</p>",
    must: ["Duplicated captions × many samples, clustering of near-identical outputs", "Results: 94/109 SD images; duplication ≥ ~100", "Diffusion memorizes more than GANs at equal FID", "Mitigations: dedup, caption diversity, audits"],
    nice: ["Membership inference numbers; DP-SGD difficulty"],
    senior: ["States the attack gives a lower bound and that FID rewards memorization"],
    flags: ["Claims memorization is common per random sample", "Thinks a good FID rules it out"],
    follow: ["How would you set the similarity threshold for your own audit?", "Why might caption randomization reduce copying?", "What changes for a model trained on 300 medical images?"] }
];

Course.lesson({
  id: "m13-l11",
  setup() {
    Fid.init(); Prdc.init(); Align.init(); Memo.init(); Wm.init();
    Course.onTheme(() => { Fid.render(); Prdc.render(); Align.render(); Memo.render(); Wm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
