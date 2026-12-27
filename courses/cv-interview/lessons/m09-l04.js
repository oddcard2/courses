/* Lesson 9.4 · Distribution shift and out-of-distribution detection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
/* the engine's svg.diag text rule overrides a fill attribute, so labels are coloured with an inline style */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v, d) => isFinite(v) ? (100 * v).toFixed(d === undefined ? 1 : d) + "%" : "–";
/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * Math.max(0, Math.min(1, t))));
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
const sig = z => 1 / (1 + Math.exp(-z));
const npdf = (x, m) => Math.exp(-0.5 * (x - m) * (x - m)) / Math.sqrt(2 * Math.PI);
function Phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
function PhiInv(p) { let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
const COL = () => ({ c0: css("--accent"), c1: css("--hot"), c2: css("--good"), red: css("--bad"), mu: css("--muted"), line: css("--line"), ink: css("--ink") });

/* ================= accuracy on the line (toy testbed, exact accuracies) ================= */
const AlCore = (function () {
  const D = 200, H = 100, A = 0.09, B = 0.12;           /* features 0..99 "shape", 100..199 "texture" */
  const mu = Array.from({ length: D }, (_, j) => j < H ? A : B);
  const muDiv = mu.map((m, j) => j < H ? m : m * 0.35); /* diverse data: texture only 35% as useful */
  const SHIFTS = [
    { name: "new photos", rs: 1.0, rt: 0.8, gam: 1.05 },
    { name: "renditions", rs: 0.8, rt: 0.1, gam: 1.1 },
    { name: "uniform noise", rs: 1.0, rt: 1.0, gam: 1.6 }
  ];
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const nrm = a => Math.sqrt(dot(a, a));
  const g = gaussFrom(mulberry32(7));
  const est = (base, n) => base.map(v => v + g() / Math.sqrt(n));
  const logN = (lo, hi, i, k) => Math.round(Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * (i + 0.5) / k));
  const std = [], div = [];
  for (let i = 0; i < 40; i++) std.push(est(mu, logN(4, 5000, i, 40)));
  for (let i = 0; i < 12; i++) div.push(est(muDiv, logN(6, 5000, i, 12)));
  const muZ = mu.map((m, j) => j < H ? m : m * 0.1);   /* zero-shot model: very diverse data, texture 10% as useful */
  const w0 = est(muZ, 200), wft = est(mu, 600);
  const u0 = w0.map(v => v / nrm(w0)), uf = wft.map(v => v / nrm(wft));
  const wise = a => u0.map((v, j) => (1 - a) * v + a * uf[j]);
  function accs(w, sh) {
    const n = nrm(w); let s = 0; for (let j = 0; j < D; j++) s += w[j] * mu[j] * (j < H ? sh.rs : sh.rt);
    return [Phi(dot(w, mu) / n), Phi(s / (sh.gam * n))];
  }
  function fit(P, probit) {
    const X = P.map(p => probit ? PhiInv(p[0]) : p[0]), Y = P.map(p => probit ? PhiInv(p[1]) : p[1]);
    const mx = X.reduce((s, v) => s + v, 0) / X.length, my = Y.reduce((s, v) => s + v, 0) / Y.length;
    let sxx = 0, sxy = 0, syy = 0; X.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (Y[i] - my); syy += (Y[i] - my) ** 2; });
    const slope = sxy / sxx; return { slope, icpt: my - slope * mx, r2: sxy * sxy / (sxx * syy) };
  }
  const cache = {};
  function compute(si) {
    if (cache[si]) return cache[si];
    const sh = SHIFTS[si], S = std.map(w => accs(w, sh)), F = fit(S, true), L = fit(S, false);
    const er = p => p[1] - Phi(F.icpt + F.slope * PhiInv(p[0]));
    const Dv = div.map(w => accs(w, sh)), path = [];
    for (let k = 0; k <= 20; k++) { const a = k / 20, p = accs(wise(a), sh); path.push({ a, id: p[0], ood: p[1], er: er(p) }); }
    return (cache[si] = { S, F, L, Dv, derr: Dv.map(er), path });
  }
  return { compute, SHIFTS };
})();

const Al = (function () {
  let si = 0, ax = 0;
  const LO = 0.5, HI = 0.97;
  function render() {
    const R = AlCore.compute(si), C = COL(), svg = $("#v94alSvg"); svg.innerHTML = "";
    const showD = $("#v94alDiv").checked, showF = $("#v94alFt").checked, a = +$("#v94alA").value;
    $("#v94alAo").textContent = a.toFixed(2);
    const X0 = 62, X1 = 502, Y0 = 18, Y1 = 344;
    const tr = p => ax ? (p - LO) / (HI - LO) : (PhiInv(p) - PhiInv(LO)) / (PhiInv(HI) - PhiInv(LO));
    const sx = p => X0 + (X1 - X0) * Math.max(0, Math.min(1, tr(p))), sy = p => Y1 - (Y1 - Y0) * Math.max(0, Math.min(1, tr(p)));
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: C.line }, svg);
    [0.5, 0.6, 0.7, 0.8, 0.9, 0.95].forEach(v => {
      svgEl("line", { x1: sx(v), x2: sx(v), y1: Y0, y2: Y1, stroke: C.line, "stroke-dasharray": "2 3" }, svg);
      svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: C.line, "stroke-dasharray": "2 3" }, svg);
      txt(svg, { x: sx(v), y: Y1 + 16, "text-anchor": "middle", "font-size": 12, fill: C.mu }, Math.round(100 * v) + "%");
      txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 12, fill: C.mu }, Math.round(100 * v) + "%");
    });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 36, "text-anchor": "middle", "font-size": 13, fill: C.mu }, "in-distribution accuracy (" + (ax ? "linear" : "probit") + " axes)");
    txt(svg, { x: 16, y: (Y0 + Y1) / 2, "text-anchor": "middle", "font-size": 13, fill: C.mu, transform: `rotate(-90 16 ${(Y0 + Y1) / 2})` }, "shifted accuracy");
    /* y = x and the fitted line, drawn as curves so they are right on either axis scale */
    let dd = "", dl = "";
    for (let k = 0; k <= 60; k++) { const p = LO + (HI - LO) * k / 60, q = Phi(R.F.icpt + R.F.slope * PhiInv(p));
      dd += (k ? "L" : "M") + sx(p).toFixed(1) + "," + sy(p).toFixed(1);
      if (q >= LO) dl += (dl ? "L" : "M") + sx(p).toFixed(1) + "," + sy(q).toFixed(1); }
    svgEl("path", { d: dd, fill: "none", stroke: C.mu, "stroke-dasharray": "5 4" }, svg);
    svgEl("path", { d: dl, fill: "none", stroke: C.ink, "stroke-width": 1.6 }, svg);
    txt(svg, { x: sx(0.9) - 6, y: sy(0.9) - 8, "text-anchor": "end", "font-size": 12, fill: C.mu }, "y = x (no loss)");
    R.S.forEach(p => svgEl("circle", { cx: sx(p[0]), cy: sy(p[1]), r: 4, fill: C.mu, "fill-opacity": 0.75 }, svg));
    if (showD) R.Dv.forEach(p => svgEl("circle", { cx: sx(p[0]), cy: sy(p[1]), r: 4.5, fill: C.c0 }, svg));
    let sel = null;
    if (showF) {
      svgEl("path", { d: R.path.map((p, k) => (k ? "L" : "M") + sx(p.id).toFixed(1) + "," + sy(p.ood).toFixed(1)).join(""), fill: "none", stroke: C.c1, "stroke-width": 2 }, svg);
      const e0 = R.path[0], e1 = R.path[20];
      /* labels: zero-shot to the left of its square, fine-tuned below the line, where no model lies */
      [[e0, "zero-shot", -9, 4], [e1, "fine-tuned", 6, 40]].forEach(([p, s, dx, dy]) => { svgEl("rect", { x: sx(p.id) - 4.5, y: sy(p.ood) - 4.5, width: 9, height: 9, fill: C.c1 }, svg);
        txt(svg, { x: sx(p.id) + dx, y: sy(p.ood) + dy, "text-anchor": "end", "font-size": 12, fill: C.c1, "font-weight": 600 }, s); });
      sel = R.path[Math.round(a * 20)];
      svgEl("circle", { cx: sx(sel.id), cy: sy(sel.ood), r: 7, fill: "none", stroke: C.c1, "stroke-width": 2.5 }, svg);
    }
    const lg = [[C.mu, "standard models"], [C.c0, "diverse data"], [C.c1, "fine-tuning path"]].filter((l, i) => i === 0 || (i === 1 && showD) || (i === 2 && showF));
    lg.forEach((l, i) => { svgEl("circle", { cx: X0 + 14, cy: Y0 + 16 + 18 * i, r: 5, fill: l[0] }, svg); txt(svg, { x: X0 + 24, y: Y0 + 20 + 18 * i, "font-size": 12, fill: C.ink }, l[1]); });
    const ids = R.S.map(p => p[0]);
    const cells = [
      ["Fitted line (probit)", `slope ${R.F.slope.toFixed(2)}`, `intercept ${R.F.icpt.toFixed(3)} · R² ${R.F.r2.toFixed(4)} (on linear axes ${R.L.r2.toFixed(3)})`],
      ["Standard models", `${pct(Math.min(...ids))} – ${pct(Math.max(...ids))}`, "in-distribution accuracy range"]
    ];
    if (showD) cells.push(["Diverse-data models", `${(100 * Math.min(...R.derr)).toFixed(1)} to ${(100 * Math.max(...R.derr)).toFixed(1)} pts`, "effective robustness (above the line)"]);
    if (showF) cells.push([`Weight mix α = ${sel.a.toFixed(2)}`, `${pct(sel.id)} → ${pct(sel.ood)}`, `ID → shifted · effective robustness ${(100 * sel.er).toFixed(1)} pts`]);
    $("#v94alRes").innerHTML = resCells(cells);
    return R;
  }
  function init() {
    segInit("v94alS", si, v => { si = v; render(); });
    segInit("v94alX", ax, v => { ax = v; render(); });
    ["v94alDiv", "v94alFt"].forEach(id => $("#" + id).addEventListener("change", render));
    $("#v94alA").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= label shift (kept from the old lesson, extended) ================= */
const LsCore = (function () {
  const TPR = Phi(1), FPR = 1 - Phi(1), NS = [200, 2000, 20000];
  function sample(pi, N, rep) { const r = mulberry32(Math.round(pi * 1000) + 7 + 7919 * rep), g = gaussFrom(r), X = [], Y = [];
    for (let i = 0; i < N; i++) { const y = r() < pi ? 1 : 0; X.push((y ? 1 : -1) + g()); Y.push(y); } return { X, Y }; }
  const adj = (p, pi) => { const a = p * pi / 0.5, b = (1 - p) * (1 - pi) / 0.5; return a / (a + b); };
  function em(X, k) { let pi = 0.5; for (let it = 0; it < 500; it++) { let s = 0; for (const x of X) s += adj(sig(k * x), pi); const nw = s / X.length; if (Math.abs(nw - pi) < 1e-7) { pi = nw; break; } pi = nw; } return pi; }
  function bbse(X) { let q = 0; for (const x of X) if (x > 0) q++; q /= X.length; return Math.min(0.999, Math.max(0.001, (q - FPR) / (TPR - FPR))); }
  /* k = 2: calibrated posterior σ(2x); k = 4: overconfident σ(4x). Corrections rescale the classifier's own posterior. */
  function compute(pi, m, k, N, rep) {
    const D = sample(pi, N, rep || 0), piEM = em(D.X, k), piBB = bbse(D.X), use = [0.5, piEM, piBB, pi][m];
    let c = 0, mp = 0; D.X.forEach((x, i) => { const p = adj(sig(k * x), use); mp += p / N; if ((p > 0.5 ? 1 : 0) === D.Y[i]) c++; });
    let c0 = 0; D.X.forEach((x, i) => { if ((x > 0 ? 1 : 0) === D.Y[i]) c0++; });
    const thr = Math.log((1 - use) / use) / k, frac = D.Y.reduce((s, v) => s + v, 0) / N;
    const bayesT = 0.5 * Math.log((1 - pi) / pi), bayes = pi * (1 - Phi(bayesT - 1)) + (1 - pi) * Phi(bayesT + 1);
    return { D, piEM, piBB, use, acc: c / N, acc0: c0 / N, meanP: mp, frac, thr, bayes };
  }
  function spread(pi, k, N, reps) {
    const E = [], B = [];
    for (let r = 1; r <= reps; r++) { const D = sample(pi, N, r); E.push(em(D.X, k)); B.push(bbse(D.X)); }
    const st = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return [m, Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length)]; };
    return { em: st(E), bb: st(B) };
  }
  return { compute, spread, adj, NS, TPR, FPR };
})();

const Ls = (function () {
  let method = 0, kk = 0, nn = 1;
  const HINT = 'Press "Repeat 100 times" to see how much the two estimates vary between samples.';
  function render() {
    const pi = +$("#v94lsP").value; $("#v94lsPo").textContent = pi.toFixed(2);
    const k = kk ? 4 : 2, N = LsCore.NS[nn], R = LsCore.compute(pi, method, k, N);
    const svg = $("#v94lsSvg"); svg.innerHTML = ""; const C = COL();
    const X0 = 40, X1 = 640, Y0 = 26, Y1 = 196, lo = -4, hi = 4;
    const sx = x => X0 + (X1 - X0) * (x - lo) / (hi - lo);
    const ymax = Math.max(pi, 1 - pi) * npdf(0, 0) * 1.1, sy = v => Y1 - (Y1 - Y0) * v / ymax;
    svgEl("line", { x1: X0, x2: X1, y1: Y1, y2: Y1, stroke: C.line }, svg);
    for (let x = -4; x <= 4; x++) txt(svg, { x: sx(x), y: Y1 + 15, "text-anchor": "middle", "font-size": 12, fill: C.mu }, String(x));
    [[C.c0, 1 - pi, -1], [C.c1, pi, 1]].forEach(([col, w, m]) => { let d = `M${sx(lo)},${Y1}`; for (let i = 0; i <= 160; i++) { const x = lo + (hi - lo) * i / 160; d += `L${sx(x).toFixed(1)},${sy(w * npdf(x, m)).toFixed(1)}`; } d += `L${sx(hi)},${Y1}Z`;
      svgEl("path", { d, fill: col, "fill-opacity": 0.22, stroke: col, "stroke-width": 1.5 }, svg); });
    const py = p => Y1 - (Y1 - Y0) * p;
    let d0 = "", d1 = ""; for (let i = 0; i <= 160; i++) { const x = lo + (hi - lo) * i / 160; d0 += (i ? "L" : "M") + sx(x).toFixed(1) + "," + py(sig(k * x)).toFixed(1); d1 += (i ? "L" : "M") + sx(x).toFixed(1) + "," + py(LsCore.adj(sig(k * x), R.use)).toFixed(1); }
    svgEl("path", { d: d0, fill: "none", stroke: C.mu, "stroke-width": 1.4, "stroke-dasharray": "5 4" }, svg);
    if (method) svgEl("path", { d: d1, fill: "none", stroke: C.ink, "stroke-width": 2 }, svg);
    svgEl("line", { x1: sx(0), x2: sx(0), y1: Y0, y2: Y1, stroke: C.mu, "stroke-dasharray": "2 3" }, svg);
    if (method && Math.abs(R.thr) < 4) svgEl("line", { x1: sx(R.thr), x2: sx(R.thr), y1: Y0, y2: Y1, stroke: C.red, "stroke-width": 2 }, svg);
    txt(svg, { x: X0, y: 15, "font-size": 12, fill: C.mu }, "densities × priors (blue: class 0, orange: class 1) · dashed: trained P(y=1|x) · solid: corrected");
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle", "font-size": 12, fill: C.mu }, "feature x");
    const NAMES = ["none (training prior 0.5)", "EM estimate", "BBSE estimate", "true prior (oracle)"];
    $("#v94lsRes").innerHTML = resCells([
      ["Prior used", R.use.toFixed(3), NAMES[method]],
      ["Estimates of the test prior", `EM ${R.piEM.toFixed(3)} · BBSE ${R.piBB.toFixed(3)}`, `true ${pi.toFixed(2)}, sample ${R.frac.toFixed(3)}`],
      ["Accuracy", pct(R.acc), `uncorrected ${pct(R.acc0)} · Bayes ${pct(R.bayes)}`],
      ["Mean predicted P(y = 1)", R.meanP.toFixed(3), `actual share ${R.frac.toFixed(3)}`]
    ]);
    return R;
  }
  function repeat() {
    const out = $("#v94lsRepOut"); out.textContent = "Computing…";
    setTimeout(() => {
      const pi = +$("#v94lsP").value, k = kk ? 4 : 2, N = LsCore.NS[nn], S = LsCore.spread(pi, k, N, 100);
      out.textContent = `100 samples of ${N.toLocaleString("en-US")} points at prior ${pi.toFixed(2)} (${kk ? "overconfident" : "calibrated"} classifier): EM ${S.em[0].toFixed(3)} ± ${S.em[1].toFixed(3)} · BBSE ${S.bb[0].toFixed(3)} ± ${S.bb[1].toFixed(3)} (mean ± standard deviation)`;
    }, 20);
  }
  const clearRep = () => { $("#v94lsRepOut").textContent = HINT; };
  function init() {
    segInit("v94lsM", method, v => { method = v; render(); });
    segInit("v94lsK", kk, v => { kk = v; clearRep(); render(); });
    segInit("v94lsN", nn, v => { nn = v; clearRep(); render(); });
    $("#v94lsP").addEventListener("input", () => { clearRep(); render(); });
    $("#v94lsRep").addEventListener("click", repeat);
    render();
  }
  return { init, render };
})();

/* ================= OOD score explorer ================= */
const OdCore = (function () {
  const R0 = 1.8, MU = [[0, R0], [-R0 * 0.866, -R0 * 0.5], [R0 * 0.866, -R0 * 0.5]];
  const SIG = [[0.5, 0.12], [0.12, 0.35]];
  const L = (() => { const a = Math.sqrt(SIG[0][0]), b = SIG[0][1] / a, c = Math.sqrt(SIG[1][1] - b * b); return [[a, 0], [b, c]]; })();
  const draw = (g, m, s) => { const u = g(), v = g(); s = s || 1; return [m[0] + s * L[0][0] * u, m[1] + s * (L[1][0] * u + L[1][1] * v)]; };
  const OOD = [{ name: "Near: beside a class", mean: [0.6, 1.5], s: 1 }, { name: "Far: beyond a class", mean: [0.3, 4.6], s: 1 }, { name: "Far: between classes", mean: [0, 0], s: 0.4 }];
  const NTR = 150, NTE = 100, NOOD = 300, KNN = 10;
  const g = gaussFrom(mulberry32(2024));
  const train = [], ytr = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i < NTR; i++) { train.push(draw(g, MU[k])); ytr.push(k); }
  const test = [], yte = []; for (let k = 0; k < 3; k++) for (let i = 0; i < NTE; i++) { test.push(draw(g, MU[k])); yte.push(k); }
  const oods = OOD.map(o => { const a = []; for (let i = 0; i < NOOD; i++) a.push(draw(g, o.mean, o.s)); return a; });
  /* linear discriminant analysis: class means, pooled covariance, linear logits */
  const m = [0, 1, 2].map(k => { let s0 = 0, s1 = 0, n = 0; train.forEach((p, i) => { if (ytr[i] === k) { s0 += p[0]; s1 += p[1]; n++; } }); return [s0 / n, s1 / n]; });
  let C = [[0, 0], [0, 0]]; train.forEach((p, i) => { const d = [p[0] - m[ytr[i]][0], p[1] - m[ytr[i]][1]]; C[0][0] += d[0] * d[0]; C[0][1] += d[0] * d[1]; C[1][1] += d[1] * d[1]; });
  const dof = train.length - 3; C = [[C[0][0] / dof, C[0][1] / dof], [C[0][1] / dof, C[1][1] / dof]];
  const det = C[0][0] * C[1][1] - C[0][1] * C[0][1], P = [[C[1][1] / det, -C[0][1] / det], [-C[0][1] / det, C[0][0] / det]];
  const qf = (d0, d1) => d0 * (P[0][0] * d0 + P[0][1] * d1) + d1 * (P[1][0] * d0 + P[1][1] * d1);
  const W = m.map(mk => [P[0][0] * mk[0] + P[0][1] * mk[1], P[1][0] * mk[0] + P[1][1] * mk[1]]), B = m.map(mk => -0.5 * qf(mk[0], mk[1]));
  const logit = (x, y) => [W[0][0] * x + W[0][1] * y + B[0], W[1][0] * x + W[1][1] * y + B[1], W[2][0] * x + W[2][1] * y + B[2]];
  const lse = (z) => { const mx = Math.max(z[0], z[1], z[2]); return mx + Math.log(Math.exp(z[0] - mx) + Math.exp(z[1] - mx) + Math.exp(z[2] - mx)); };
  const tx = new Float64Array(train.map(p => p[0])), ty = new Float64Array(train.map(p => p[1])), best = new Float64Array(KNN);
  const SCORES = [
    (x, y) => { const z = logit(x, y); return Math.exp(Math.max(z[0], z[1], z[2]) - lse(z)); },
    (x, y) => lse(logit(x, y)),
    (x, y) => -Math.min(qf(x - m[0][0], y - m[0][1]), qf(x - m[1][0], y - m[1][1]), qf(x - m[2][0], y - m[2][1])),
    (x, y) => { best.fill(Infinity); for (let i = 0; i < tx.length; i++) { const dx = tx[i] - x, dy = ty[i] - y, d = dx * dx + dy * dy; if (d < best[KNN - 1]) { let j = KNN - 1; while (j > 0 && best[j - 1] > d) { best[j] = best[j - 1]; j--; } best[j] = d; } } return -Math.sqrt(best[KNN - 1]); }
  ];
  const NAMES = ["MSP", "Energy", "Mahalanobis", "k-NN"];
  const thrCache = {}, evCache = {};
  function thr(si) { if (thrCache[si] === undefined) { const s = test.map(p => SCORES[si](p[0], p[1])).sort((a, b) => a - b); thrCache[si] = s[Math.floor(0.05 * s.length)]; } return thrCache[si]; }
  function evaluate(si, oi) {
    const key = si + "-" + oi; if (evCache[key]) return evCache[key];
    const t = thr(si), a = test.map(p => SCORES[si](p[0], p[1])), b = oods[oi].map(p => SCORES[si](p[0], p[1]));
    let auc = 0; for (const u of a) for (const v of b) auc += u > v ? 1 : u === v ? 0.5 : 0; auc /= a.length * b.length;
    const fpr = b.filter(v => v >= t).length / b.length, tpr = a.filter(v => v >= t).length / a.length;
    /* ROC points: sweep the threshold down over all scores */
    const all = a.map(v => [v, 1]).concat(b.map(v => [v, 0])).sort((p, q) => q[0] - p[0]);
    const roc = [[0, 0]]; let tp = 0, fp = 0;
    for (let i = 0; i < all.length; i++) { if (all[i][1]) tp++; else fp++; if (i === all.length - 1 || all[i + 1][0] !== all[i][0]) roc.push([fp / b.length, tp / a.length]); }
    return (evCache[key] = { auc, fpr, tpr, thr: t, roc });
  }
  const acc = test.filter((p, i) => { const z = logit(p[0], p[1]); return z.indexOf(Math.max(...z)) === yte[i]; }).length / test.length;
  return { OOD, test, yte, oods, SCORES, NAMES, thr, evaluate, acc };
})();

const Od = (function () {
  let oi = 0, si = 0;
  const XR = [-3.3, 3.3], YR = [-2.6, 6.0], GW = 110, GH = 143;
  const regions = {};
  function region(s) {
    if (regions[s]) return regions[s];
    const t = OdCore.thr(s), M = new Uint8Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = XR[0] + (XR[1] - XR[0]) * (i + 0.5) / GW, y = YR[1] - (YR[1] - YR[0]) * (j + 0.5) / GH;
      M[j * GW + i] = OdCore.SCORES[s](x, y) >= t ? 1 : 0; }
    return (regions[s] = M);
  }
  function drawPlane() {
    const cv = $("#v94odCv"), ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
    const sunk = rgbOf("--sunk"), acc = mix(rgbOf("--surface"), rgbOf("--good"), 0.25), M = region(si), im = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gi = Math.min(GW - 1, Math.floor(x * GW / W)), gj = Math.min(GH - 1, Math.floor(y * GH / H)), c = M[gj * GW + gi] ? acc : sunk, k = 4 * (y * W + x);
      im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; }
    ctx.putImageData(im, 0, 0);
    const px = x => (x - XR[0]) / (XR[1] - XR[0]) * W, py = y => (YR[1] - y) / (YR[1] - YR[0]) * H;
    ctx.strokeStyle = css("--line"); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); ctx.stroke();
    const cols = [css("--accent"), css("--hot"), css("--good")];
    OdCore.test.forEach((p, i) => { ctx.fillStyle = cols[OdCore.yte[i]]; ctx.beginPath(); ctx.arc(px(p[0]), py(p[1]), 2.6, 0, 2 * Math.PI); ctx.fill(); });
    ctx.strokeStyle = css("--bad"); ctx.lineWidth = 1.3;
    OdCore.oods[oi].forEach(p => { const X = px(p[0]), Y = py(p[1]); if (X < -4 || X > W + 4 || Y < -4 || Y > H + 4) return; ctx.beginPath(); ctx.arc(X, Y, 3, 0, 2 * Math.PI); ctx.stroke(); });
    ctx.fillStyle = css("--ink"); ctx.font = "13px " + (css("--font-body") || "sans-serif");
    ctx.fillText("tinted: accepted by " + OdCore.NAMES[si] + " at 95% TPR", 8, 18);
  }
  function drawRoc(E) {
    const svg = $("#v94odRoc"); svg.innerHTML = ""; const C = COL();
    const X0 = 46, X1 = 286, Y0 = 14, Y1 = 254, sx = v => X0 + (X1 - X0) * v, sy = v => Y1 - (Y1 - Y0) * v;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: C.line }, svg);
    svgEl("line", { x1: sx(0), y1: sy(0), x2: sx(1), y2: sy(1), stroke: C.mu, "stroke-dasharray": "4 3" }, svg);
    [0, 0.5, 1].forEach(v => { txt(svg, { x: sx(v), y: Y1 + 15, "text-anchor": "middle", "font-size": 12, fill: C.mu }, v.toFixed(1)); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 12, fill: C.mu }, v.toFixed(1)); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle", "font-size": 12, fill: C.mu }, "FPR (OOD accepted)");
    txt(svg, { x: 13, y: (Y0 + Y1) / 2, "text-anchor": "middle", "font-size": 12, fill: C.mu, transform: `rotate(-90 13 ${(Y0 + Y1) / 2})` }, "TPR (ID accepted)");
    svgEl("path", { d: E.roc.map((p, k) => (k ? "L" : "M") + sx(p[0]).toFixed(1) + "," + sy(p[1]).toFixed(1)).join(""), fill: "none", stroke: C.c0, "stroke-width": 2.2 }, svg);
    svgEl("line", { x1: X0, x2: X1, y1: sy(0.95), y2: sy(0.95), stroke: C.c1, "stroke-dasharray": "3 3" }, svg);
    svgEl("circle", { cx: sx(E.fpr), cy: sy(E.tpr), r: 5, fill: C.c1 }, svg);
    txt(svg, { x: sx(0.9), y: sy(0.15), "text-anchor": "end", "font-size": 13, fill: C.ink, "font-weight": 600 }, "AUROC " + pct(E.auc));
  }
  function render() {
    const E = OdCore.evaluate(si, oi);
    drawPlane(); drawRoc(E);
    $("#v94odRes").innerHTML = resCells([
      ["AUROC", pct(E.auc), OdCore.NAMES[si] + " · " + OdCore.OOD[oi].name],
      ["FPR at 95% TPR", pct(E.fpr), `share of OOD points accepted (ID accepted: ${pct(E.tpr)})`],
      ["Classifier accuracy", pct(OdCore.acc), "on the 300 known-class test points"]
    ]);
    let h = "<caption>AUROC · FPR at 95% TPR, in %, for every score and OOD set</caption><thead><tr><th>Score</th>" + OdCore.OOD.map((o, j) => `<th class="num${j === oi ? " v94-cur" : ""}">${o.name}</th>`).join("") + "</tr></thead><tbody>";
    OdCore.NAMES.forEach((n, s) => { h += `<tr${s === si ? ' class="v94-sel"' : ""}><td>${n}</td>` + OdCore.OOD.map((o, j) => { const e = OdCore.evaluate(s, j); return `<td class="num${j === oi ? " v94-cur" : ""}">${(100 * e.auc).toFixed(1)} · ${(100 * e.fpr).toFixed(1)}</td>`; }).join("") + "</tr>"; });
    $("#v94odTab").innerHTML = h + "</tbody>";
    return E;
  }
  function init() { segInit("v94odO", oi, v => { oi = v; render(); }); segInit("v94odS", si, v => { si = v; render(); }); render(); }
  return { init, render };
})();

/* ================= calibration under shift (kept from the old lesson, extended) ================= */
const CaCore = (function () {
  const K = 10, N = 1500, S = 4, MU = [2.2, 1.9, 1.6, 1.3, 1.0, 0.7], BINS = 15;
  function logits(mu, seed, n) { n = n || N; const r = mulberry32(seed), g = gaussFrom(r), Z = [], Y = [];
    for (let i = 0; i < n; i++) { const y = Math.floor(r() * K), z = new Float64Array(K); for (let k = 0; k < K; k++) z[k] = S * ((k === y ? mu : 0) + g()); Z.push(z); Y.push(y); } return { Z, Y }; }
  function probs(z, T) { let m = -Infinity; for (const v of z) m = Math.max(m, v / T); let s = 0; const p = Array.from(z, v => { const e = Math.exp(v / T - m); s += e; return e; }); return p.map(v => v / s); }
  /* negative log-likelihood without allocating: −log softmax(z/T)_y = log Σ exp(z/T − m) + m − z_y/T */
  function nll(D, T) { let s = 0; for (let i = 0; i < D.Z.length; i++) { const z = D.Z[i]; let m = -Infinity; for (let k = 0; k < K; k++) if (z[k] / T > m) m = z[k] / T;
      let e = 0; for (let k = 0; k < K; k++) e += Math.exp(z[k] / T - m); s += Math.min(27.631, Math.log(e) + m - z[D.Y[i]] / T); } return s / D.Z.length; }
  function fitT(D) { let a = 0.3, b = 12; const gr = (Math.sqrt(5) - 1) / 2; let c = b - gr * (b - a), d = a + gr * (b - a);
    for (let i = 0; i < 30; i++) { if (nll(D, c) < nll(D, d)) b = d; else a = c; c = b - gr * (b - a); d = a + gr * (b - a); } return (a + b) / 2; }
  function stats(D, T) { const bc = new Array(BINS).fill(0), ba = new Array(BINS).fill(0), bn = new Array(BINS).fill(0); let acc = 0, conf = 0;
    D.Z.forEach((z, i) => { const p = probs(z, T); let k = 0; for (let j = 1; j < K; j++) if (p[j] > p[k]) k = j; const c = p[k], ok = k === D.Y[i] ? 1 : 0, b = Math.min(BINS - 1, Math.floor(c * BINS));
      bn[b]++; bc[b] += c; ba[b] += ok; acc += ok; conf += c; });
    let ece = 0; for (let b = 0; b < BINS; b++) if (bn[b]) ece += (bn[b] / D.Z.length) * Math.abs(ba[b] / bn[b] - bc[b] / bn[b]);
    return { acc: acc / D.Z.length, conf: conf / D.Z.length, ece, bn, bc, ba, nll: nll(D, T) }; }
  let val = null, Tval = 0; const cache = {}, scache = {};
  function data(s) { if (!cache[s]) { const D = logits(MU[s], 100 + s), small = logits(MU[s], 200 + s, 100); cache[s] = { D, Topt: fitT(D), Tsm: fitT(small) }; } return cache[s]; }
  function compute(s, tm) { if (!val) { val = logits(MU[0], 99); Tval = fitT(val); }
    const key = s + "-" + tm; if (scache[key]) return scache[key];
    const { D, Topt, Tsm } = data(s), T = [1, Tval, Tsm, Topt][tm]; return (scache[key] = Object.assign(stats(D, T), { T, Tval, Topt, Tsm })); }
  return { compute, BINS };
})();

const Ca = (function () {
  let sev = 0, tmode = 0;
  function render() {
    const R = CaCore.compute(sev, tmode), BINS = CaCore.BINS;
    const svg = $("#v94caSvg"); svg.innerHTML = ""; const C = COL();
    const X0 = 50, X1 = 290, Y0 = 26, Y1 = 236, sx = v => X0 + (X1 - X0) * v, sy = v => Y1 - (Y1 - Y0) * v;
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: C.line }, svg);
    svgEl("line", { x1: sx(0), y1: sy(0), x2: sx(1), y2: sy(1), stroke: C.mu, "stroke-dasharray": "4 3" }, svg);
    for (let b = 0; b < BINS; b++) { if (!R.bn[b]) continue; const a = R.ba[b] / R.bn[b], c = R.bc[b] / R.bn[b], x = sx(b / BINS), w = (X1 - X0) / BINS;
      svgEl("rect", { x: x + 1, y: sy(a), width: w - 2, height: Y1 - sy(a), fill: C.c0, "fill-opacity": 0.75 }, svg);
      if (c > a) svgEl("rect", { x: x + 1, y: sy(c), width: w - 2, height: sy(a) - sy(c), fill: C.red, "fill-opacity": 0.35 }, svg); }
    [0, 0.5, 1].forEach(v => { txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 12, fill: C.mu }, v.toFixed(1)); txt(svg, { x: sx(v), y: Y1 + 15, "text-anchor": "middle", "font-size": 12, fill: C.mu }, v.toFixed(1)); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 12, fill: C.mu }, "confidence");
    txt(svg, { x: X0, y: 16, "font-size": 12, fill: C.mu }, "reliability (red: overconfidence)");
    const CX0 = 370, CX1 = 650, CY0 = 26, CY1 = 236, emax = 0.5, cx = s => CX0 + (CX1 - CX0) * s / 5, cy = e => CY1 - (CY1 - CY0) * Math.min(e, emax) / emax;
    svgEl("rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CY1 - CY0, fill: "none", stroke: C.line }, svg);
    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(e => { svgEl("line", { x1: CX0, x2: CX1, y1: cy(e), y2: cy(e), stroke: C.line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: CX0 - 5, y: cy(e) + 4, "text-anchor": "end", "font-size": 12, fill: C.mu }, e.toFixed(1)); });
    for (let s = 0; s <= 5; s++) txt(svg, { x: cx(s), y: CY1 + 15, "text-anchor": "middle", "font-size": 12, fill: C.mu }, s ? String(s) : "clean");
    txt(svg, { x: (CX0 + CX1) / 2, y: CY1 + 32, "text-anchor": "middle", "font-size": 12, fill: C.mu }, "shift severity");
    txt(svg, { x: CX0, y: 16, "font-size": 12, fill: C.mu }, "expected calibration error");
    const COLS = [C.red, C.c0, C.c1, C.c2], LAB = ["T = 1", "T from clean validation", "T from 100 target images", "T refit on whole shift"];
    [0, 1, 2, 3].forEach(tm => { const pts = [0, 1, 2, 3, 4, 5].map(s => [cx(s), cy(CaCore.compute(s, tm).ece)]);
      svgEl("path", { d: pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(""), fill: "none", stroke: COLS[tm], "stroke-width": tm === tmode ? 2.8 : 1.4, opacity: tm === tmode ? 1 : 0.6 }, svg);
      txt(svg, { x: CX0 + 8, y: CY0 + 16 + 15 * tm, "font-size": 12, fill: COLS[tm], "font-weight": tm === tmode ? 700 : 400 }, LAB[tm]); });
    svgEl("circle", { cx: cx(sev), cy: cy(R.ece), r: 5, fill: COLS[tmode] }, svg);
    $("#v94caRes").innerHTML = resCells([
      ["Accuracy", pct(R.acc), sev ? `severity ${sev}` : "clean test set"],
      ["Mean confidence", pct(R.conf), R.conf > R.acc + 0.01 ? "overconfident" : R.conf < R.acc - 0.01 ? "underconfident" : "matches accuracy"],
      ["ECE (15 bins)", R.ece.toFixed(3), `NLL ${R.nll.toFixed(3)}`],
      ["Temperature", R.T.toFixed(2), `clean-fitted ${R.Tval.toFixed(2)} · 100-sample ${R.Tsm.toFixed(2)} · oracle ${R.Topt.toFixed(2)}`]
    ]);
    return R;
  }
  function init() { segInit("v94caS", sev, v => { sev = v; render(); }); segInit("v94caT", tmode, v => { tmode = v; render(); }); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Five kinds of shift", "Covariate: p(x) changes, p(y|x) fixed. Label: p(y) changes, p(x|y) fixed. Concept: p(y|x) changes. Subpopulation: group mixture changes (9.3). New classes: open set, needs OOD detection."],
  ["Which shift do I have?", "Domain classifier AUROC (inputs changed?), predicted-class histogram + BBSE (priors changed?), labelled audit (accuracy, concept shift), slices (which group?)."],
  ["Benchmarks in one line each", "ImageNetV2 −11 to −14 pts (re-collection); ImageNet-C 15 corruptions × 5 severities, mCE vs AlexNet; -Sketch; -R (renditions); -A (filtered against ResNet-50); ObjectNet (rotation, background, viewpoint); WILDS (real deployments)."],
  ["Accuracy on the line", "Shifted accuracy ≈ linear in ID accuracy on probit (Miller) or logit (Taori) axes. Most interventions move models along the line."],
  ["Effective robustness", "Shifted accuracy minus what the line predicts at the model's ID accuracy. Only more diverse training data has reliably produced it (Taori; CLIP; Fang et al. 2022)."],
  ["Robust fine-tuning", "End-to-end FT of zero-shot CLIP: +10 on ImageNet, −4.7 on 5 shifts. WiSE-FT (weight average) and LP-FT keep pretrained robustness (4.5)."],
  ["Importance weighting", "w(x) = q(x)/p(x) = (n_S/n_T)·c/(1−c) from a domain classifier. ESS = (Σw)²/Σw²; unit Gaussians δ apart keep about e^(−δ²) of the sample."],
  ["Label-shift correction", "q(y|x) ∝ p(y|x)·q(y)/p(y). EM (needs calibrated posteriors) or BBSE: q = C⁻¹μ̂ from the confusion matrix; binary (r − FPR)/(TPR − FPR)."],
  ["Domain adaptation", "DANN: gradient reversal makes features fool a domain classifier. Self-training with pseudo-labels. Fails when class proportions differ (aligned marginals mismatch classes)."],
  ["Test-time adaptation", "BN statistics from test data (ResNet-50 ImageNet-C mCE 76.7 → 62.2). TENT: minimize prediction entropy over BN γ, β. Unstable with small, class-skewed or mixed batches."],
  ["OOD scores", "MSP; ODIN (T = 1000 + input step); energy LSE(z); Mahalanobis (shared covariance, nearest class); k-NN on normalized features; ViM (residual as a virtual logit). AUROC and FPR at 95% TPR; near OOD is hard."],
  ["Calibration under shift", "Accuracy falls faster than confidence; uncertainty degrades with shift for every method (Ovadia). Ensembles degrade most gracefully. Refit T on labelled target data; ~100 images help."]
];

/* ================= questions ================= */
const QS = [
  { id: "types", type: "single", diff: 1,
    stem: "<p>A defect classifier is deployed at a new factory where the cameras and lighting differ, but what counts as a defect is unchanged and the defect rate is the same. What kind of shift is this, mainly?</p>",
    options: [
      ["Label (prior) shift", "The defect rate, the class prior, is unchanged."],
      ["Covariate shift: p(x) changes while p(y | x) stays the same", "Correct. The images look different, but the correct label of any given image is the same."],
      ["Concept shift", "Concept shift would be a change in the labelling rule, such as a stricter quality standard. That did not happen."],
      ["No shift", "The images come from different cameras and lighting, so p(x) has changed."]
    ], correct: [1],
    explain: "<p>Covariate shift keeps the posterior p(y | x) and changes the input distribution. Typical responses: augmentation for lighting and colour, BatchNorm adaptation, domain adaptation, and an audit at the new factory.</p>" },
  { id: "prior", type: "numeric", diff: 2,
    stem: "<p>A classifier trained with balanced classes outputs P(disease | x) = 0.6 for a patient. At the deployment hospital the disease prevalence is 10%, and only the prevalence changed. What is the prior-corrected probability? (three decimals)</p>",
    answer: 0.143, tol: 0.002, unit: "",
    mistakes: { 0.06: "That multiplies 0.6 by 0.1 without renormalizing over the two classes.", 0.6: "That ignores the prior change. Under label shift the posterior changes.", 0.25: "The negative class must be reweighted too: by 0.9/0.5." },
    explain: "<p>Odds become 0.6/0.4 × (0.1/0.9)/(0.5/0.5) = 1.5 × 0.111 = 0.167; probability = 0.167/1.167 ≈ 0.143.</p>" },
  { id: "bbse", type: "numeric", diff: 1,
    stem: "<p>A binary classifier has TPR = 0.9 and FPR = 0.1 on labelled source validation data. On unlabelled target data it predicts positive for 26% of examples. Assuming label shift, what is the estimated positive rate on the target?</p>",
    answer: 0.2, tol: 0.002, unit: "",
    mistakes: { 0.26: "That is the predicted rate; it includes false positives and misses false negatives.", 0.289: "Subtract the false-positive rate before dividing: (0.26 − 0.1)/(0.9 − 0.1).", 0.16: "Divide by TPR − FPR = 0.8." },
    explain: "<p>r = π·TPR + (1 − π)·FPR, so π = (r − FPR)/(TPR − FPR) = 0.16/0.8 = 0.20. This is BBSE for two classes.</p>" },
  { id: "emcal", type: "single", diff: 3,
    stem: "<p>Your classifier is overconfident (its probabilities are too extreme) but its decisions are good. You need the new class priors at a deployment site and have only unlabelled data there. Which statement is right?</p>",
    options: [
      ["EM is unaffected, because it maximizes a likelihood", "EM's update averages the model's posteriors, so miscalibrated posteriors bias the estimate. In the lesson's widget an overconfident model moved EM's estimate from 0.10 to 0.16."],
      ["BBSE gives a consistent prior estimate, but the corrected posteriors are still off until the model is calibrated; calibrate first, then correct (EM after calibration is a strong default)", "Correct. BBSE uses only decisions and the confusion matrix. Rescaling an overconfident posterior by the right prior still puts the threshold in the wrong place."],
      ["Neither method can work without target labels", "Both work without target labels under label shift; they differ in what else they assume."],
      ["BBSE needs calibrated probabilities; EM does not", "The reverse."]
    ], correct: [1],
    explain: "<p>Alexandari et al. (2020) found maximum likelihood (EM) plus a calibration step with class-wise biases beat BBSE across their datasets. Calibrate on source validation, estimate with EM, check with BBSE.</p>" },
  { id: "ernum", type: "numeric", diff: 3,
    stem: "<p>On probit axes, standard models follow Φ⁻¹(acc<sub>shift</sub>) = 0.8·Φ⁻¹(acc<sub>ID</sub>) − 0.1. A new model has 90% ID accuracy and 86% shifted accuracy. What is its effective robustness, in accuracy points? (Φ⁻¹(0.9) = 1.2816; one decimal)</p>",
    answer: 3.7, tol: 0.15, unit: "points",
    mistakes: { 6: "That treats the line as a 10-point drop in plain accuracy; evaluate the probit line at 90% ID accuracy.", "-4": "That is the drop from ID to shifted accuracy, not the distance from the line." },
    explain: "<p>The line predicts Φ⁻¹ = 0.8 × 1.2816 − 0.1 = 0.925, so Φ(0.925) = 82.3%. Effective robustness = 86 − 82.3 = 3.7 points: this model is above the line.</p>" },
  { id: "clip", type: "single", diff: 2,
    stem: "<p>Zero-shot CLIP and a ResNet-101 both reach 76.2% on ImageNet, but CLIP scores 77.1% on ImageNet-A against 2.7%. Fang et al. (2022) tested candidate causes. What explains CLIP's robustness?</p>",
    options: [
      ["The contrastive loss", "They tested it: little or no effect."],
      ["Language supervision during training", "They tested it: little or no effect."],
      ["The more diverse training distribution", "Correct. It was the main cause; size, language at training or test time and the loss contributed little."],
      ["The ViT architecture", "Not among the causes they found; comparisons of architectures often confound them with pretraining data (10.6)."]
    ], correct: [2],
    explain: "<p>This matches Taori et al.'s earlier finding: across 204 models, only training on more diverse data gave effective robustness on several natural shifts.</p>" },
  { id: "ess", type: "numeric", diff: 3,
    stem: "<p>Source inputs follow N(0, 1) and target inputs N(1.5, 1), with p(y | x) unchanged. You importance-weight 20,000 labelled source examples to estimate target accuracy. Approximately what is the effective sample size? (nearest hundred)</p>",
    answer: 2100, tol: 120, unit: "examples",
    mistakes: { 20000: "Weighting does not keep the full sample: the variance of the weights reduces it.", 4460: "The fraction is e^(−δ²) = e^(−2.25), not e^(−δ).", 9490: "E[w²] = e^(δ²) = 9.49 is the factor; n_eff = n / 9.49." },
    explain: "<p>E<sub>p</sub>[w²] = e<sup>δ²</sup> = e<sup>2.25</sup> = 9.49, so n<sub>eff</sub> ≈ 20,000 / 9.49 ≈ 2,108. A shift of 1.5 standard deviations already discards about 90% of the sample.</p>" },
  { id: "tent", type: "single", diff: 1,
    stem: "<p>What does TENT update at test time, and with which objective?</p>",
    options: [
      ["All weights, with cross-entropy on labelled target data", "TENT uses no labels and updates only a small set of parameters."],
      ["Only the BatchNorm scale and shift (γ, β), with test-batch normalization statistics, to minimize the entropy of its own predictions", "Correct."],
      ["A temperature, fitted on the target data", "Fitting a temperature needs labels; TENT does not target calibration."],
      ["Only the classifier head, with pseudo-labels", "That is closer to self-training; TENT touches only the normalization parameters."]
    ], correct: [1],
    explain: "<p>Recomputing BN statistics alone already helps (CIFAR-10-C severity 5: 40.8% → 17.3% error); TENT's entropy step goes further (14.3%).</p>" },
  { id: "bnfail", type: "multi", diff: 2,
    stem: "<p>In which settings is BatchNorm-based test-time adaptation (BN statistics, TENT) likely to fail or hurt? Select all that apply.</p>",
    options: [
      ["Batches of one or two images", "Correct. The batch statistics are then very noisy estimates of the target statistics."],
      ["A stream where each batch is dominated by one class (online label shift)", "Correct. The statistics describe that class, not the domain, and entropy minimization reinforces it."],
      ["Batches mixing several different shifts", "Correct. One set of statistics cannot fit several domains; Niu et al. (2023) list mixed shifts as a failure case."],
      ["Large i.i.d. batches from one corrupted domain", "This is the setting where it works best."]
    ], correct: [0, 1, 2],
    explain: "<p>Niu et al. found BatchNorm to be a key cause of TTA instability. Batch-independent normalization (group, layer) is more stable but still fails sometimes. In production: monitor predicted classes, cap updates, keep a reset.</p>" },
  { id: "oodmulti", type: "multi", diff: 1,
    stem: "<p>Which of these are post-hoc OOD scores, usable with an already trained classifier and no extra training? Select all that apply.</p>",
    options: [
      ["Maximum softmax probability", "Correct: the baseline of Hendrycks and Gimpel (2017)."],
      ["Energy, the log-sum-exp of the logits", "Correct (Liu et al., 2020)."],
      ["Distance to the k-th nearest training feature", "Correct (Sun et al., 2022)."],
      ["The training loss of the input", "That needs the label, which a test input does not have."],
      ["Outlier exposure", "That is a training-time method: it trains on auxiliary outliers."]
    ], correct: [0, 1, 2],
    explain: "<p>Report AUROC and FPR at 95% TPR on near-OOD as well as far-OOD sets; rankings change between them (OpenOOD).</p>" },
  { id: "farmsp", type: "single", diff: 2,
    stem: "<p>An over-exposed camera frame lies far from all training features, but in the direction of one class. Why can MSP and energy rate it as <i>more</i> in-distribution than normal images?</p>",
    options: [
      ["Because the softmax is normalized, so it cannot be confident far from the data", "The normalization is exactly why it saturates: growing logit differences push the top probability toward 1."],
      ["Logits are linear in the features, so far along a class direction that class's logit keeps growing and MSP and energy rise without bound; feature-distance scores see the distance", "Correct. The accepted region of a logit score is unbounded; Hein et al. (2019) proved ReLU networks become arbitrarily confident far away."],
      ["Because energy and MSP are computed from the penultimate features", "They are computed from the logits; Mahalanobis and k-NN use the features."],
      ["Because the frame is near OOD", "It is far OOD; this failure is specific to inputs far from the data."]
    ], correct: [1],
    explain: "<p>With a shared-covariance Gaussian model, the class log-densities differ from the logits by −½fᵀΣ⁻¹f, the term that measures distance. It is the same for every class, so the softmax drops it (M4).</p>" },
  { id: "prec", type: "numeric", diff: 3,
    stem: "<p>1% of production traffic is OOD. Your detector has an FPR at 95% TPR of 20%, and you use that threshold. What percentage of flagged inputs are actually OOD? (one decimal)</p>",
    answer: 13.9, tol: 0.3, unit: "%",
    mistakes: { 80: "80% is the share of OOD inputs that get flagged (recall), not the precision of a flag.", 95: "95% is the share of in-distribution inputs that pass.", 16.7: "Flagged ID inputs are 5% of the 99% that are ID: 4.95%, not 4%." },
    explain: "<p>Flagged ID: 0.05 × 0.99 = 4.95%. Flagged OOD: 0.8 × 0.01 = 0.8%. Precision = 0.8 / 5.75 = 13.9%. Size the review queue from the base rate.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This code uses the energy score to reject OOD inputs. What is wrong?</p><pre><code>logits = model(x)                       # [B, K]\nscore = torch.logsumexp(logits, dim=1)  # energy score, -E(x)\nthr = torch.quantile(val_scores, 0.05)  # keeps 95% of ID validation\nis_ood = score &gt; thr\npredict_or_reject(logits, is_ood)</code></pre>",
    options: [
      ["logsumexp should be replaced by the max logit", "Max logit is a close relative and also fine; that is not the bug."],
      ["The comparison is reversed: a high log-sum-exp means in-distribution, so OOD should be score &lt; thr", "Correct. As written, it rejects the 95% of normal inputs above the threshold and accepts the low-scoring ones."],
      ["The threshold must be chosen on OOD data", "Choosing it on ID validation data at a target TPR is standard practice; OOD data is for evaluation."],
      ["The temperature must be 1000, as in ODIN", "The energy score works at T = 1; large temperatures are ODIN's recipe for MSP."]
    ], correct: [1],
    explain: "<p>−E(x) = log Σ exp(z<sub>k</sub>) is larger for in-distribution inputs. A sign error like this inverts the detector: its AUROC becomes 1 minus the correct one.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of publication, earliest first.</p>",
    items: ["EM adjustment of classifier outputs to new priors (Saerens et al.)", "Domain-adversarial training with gradient reversal (DANN)", "Maximum softmax probability as an OOD baseline", "ImageNetV2 and ImageNet-C", "Accuracy on the line (Miller et al.)"],
    start: [3, 1, 4, 0, 2],
    explain: "<p>2002 → 2015 → 2017 (ICLR) → 2019 → 2021.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "shift", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Describe the main types of distribution shift with a vision example of each. Which can be corrected without labels, and how would you find out which one you have?",
    model: `<ul>
<li><b>Covariate</b> (p(x) changes, p(y|x) fixed): new camera, weather, compression. Augmentation, BN adaptation, domain adaptation; importance weighting only with overlap.</li>
<li><b>Label</b> (p(y) changes, p(x|y) fixed): prevalence at a screening clinic, seasonal species. Estimate priors with EM or BBSE and rescale posteriors; re-pick thresholds. The one cleanly correctable without labels.</li>
<li><b>Concept</b> (p(y|x) changes): new guideline or moderation policy. Only new labels detect or fix it.</li>
<li><b>Subpopulation:</b> a minority group becomes common (9.3): worst-group evaluation, reweighting.</li>
<li><b>New classes:</b> OOD detection and a reject option.</li>
<li><b>Diagnosis:</b> domain classifier on inputs (did x change?), predicted-class histogram and BBSE (did priors change?), labelled audit sliced by metadata (accuracy, concept shift, which group).</li>
<li><b>Causal hint:</b> label causes image (disease → lesion) suggests label shift; image causes label (annotator policy) suggests covariate shift.</li>
</ul>`,
    must: ["Covariate, label and concept shift with correct factorizations and examples", "Label shift is the one correctable without labels", "At least two diagnostic tests"],
    nice: ["Subpopulation shift and new classes", "Causal versus anticausal reasoning"],
    senior: ["A detector says something changed; only an audit says whether it matters"],
    flags: ["Treats all shifts the same", "Says calibration fixes shift", "Says label shift keeps p(y|x)"],
    follow: ["When does importance weighting fail?", "How do you detect concept drift?", "What if covariate and label shift happen together?"] },
  { id: "em", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the prior-correction formula for label shift, then the EM procedure of Saerens et al. and the BBSE estimator. What does each assume?",
    model: `<ul>
<li><b>Correction:</b> p(x|y) fixed. q(y|x) = p(x|y)q(y)/q(x) ∝ p(y|x)p(x)·q(y)/p(y) ∝ p(y|x)·q(y)/p(y); normalize over y.</li>
<li><b>EM:</b> the unlabelled target likelihood is a mixture with known components p(x|y) and unknown weights q(y). E-step: corrected posteriors with the current q. M-step: q(y) = mean corrected posterior. Repeat; the likelihood never decreases. Assumes calibrated p(y|x).</li>
<li><b>BBSE:</b> for fixed decisions ŷ, q(ŷ = i) = Σ_j P(ŷ = i | y = j) q(j) because P(ŷ|y) depends only on p(x|y). Solve μ̂ = C q with C from labelled source validation; clip and renormalize. Binary: (r − FPR)/(TPR − FPR). Needs an invertible C, not calibration.</li>
<li><b>Variance:</b> BBSE's error grows with 1/σ_min(C)²; EM has lower variance when calibrated. Then rescale the calibrated posteriors and pick the threshold from costs.</li>
</ul>`,
    must: ["Bayes-rule derivation with normalization", "EM steps and the calibration assumption", "BBSE linear system and invertibility"],
    nice: ["Binary formula", "Variance depends on how well the classifier separates classes"],
    senior: ["Calibrate first; use EM, check with BBSE; strong disagreement suggests the label-shift assumption is wrong"],
    flags: ["Forgets to renormalize", "Applies it under covariate shift", "Uses target labels"],
    follow: ["What if p(x|y) also changed?", "How many target samples are needed?", "How does this interact with temperature scaling?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A content-moderation image classifier's precision dropped from 95% to 80% over three months, while its average confidence stayed the same. Investigate.",
    model: `<ul>
<li><b>Candidates:</b> label shift (more benign content that resembles violations, so precision at a fixed threshold falls), covariate shift (new filters, formats, devices, memes), concept shift (policy changes), adversarial evasion, pipeline changes (resizing, compression).</li>
<li><b>Tests:</b> predicted-class histogram and BBSE estimate against the reference period; domain classifier or embedding drift between then and now; preprocessing logs; fresh labels for a sample of recent predictions under the current policy; slices by source, format, region.</li>
<li><b>Confidence unchanged:</b> expected under shift, since accuracy falls faster than confidence. Confidence is not a drift signal.</li>
<li><b>Fixes by cause:</b> label shift: re-estimate priors and re-pick the threshold. Covariate: fine-tune with new data, augment. Concept: relabel under the new policy and retrain. Add an OOD score and route uncertain cases to review.</li>
<li><b>Process:</b> a weekly labelling budget, per-slice dashboards, drift alerts that trigger early audits.</li>
</ul>`,
    must: ["Enumerates shift types and pipeline bugs", "Fresh labelled audit with slicing", "Fix matched to cause"],
    nice: ["BBSE or the predicted-class histogram for label shift", "Embedding drift detection"],
    senior: ["Precision at a fixed threshold depends on the prior, so label shift alone can explain the drop"],
    flags: ["Retrains immediately without diagnosis", "Trusts confidence as a health signal"],
    follow: ["How large should the audit be?", "Which drift detector would you use?", "How do you separate label shift from concept shift?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the shift and OOD handling for a chest X-ray triage model that will be deployed to 20 hospitals with different scanners and patient populations.",
    model: `<ul>
<li><b>Before launch:</b> train on several hospitals; hold out whole hospitals for validation (never random images); report per-hospital results across seeds; fit a probit line over candidate models to see whether ID accuracy predicts held-out-hospital accuracy.</li>
<li><b>Per site at onboarding:</b> a labelled sample (a few hundred studies) to refit the temperature and the referral threshold; EM or BBSE to estimate prevalence; a domain classifier for scanner differences, then a decision on BN adaptation or fine-tuning.</li>
<li><b>OOD:</b> reject non-chest or wrong-view images, out-of-scope patients (for example paediatric studies) and unusual devices with a logit score plus a feature-distance score (k-NN on normalized features); thresholds from the cost of a review; validated on near-OOD examples (lateral views, other body parts).</li>
<li><b>Monitoring:</b> input statistics, predicted-class histogram, reject rate, prior estimate; scheduled labelled audits per site with confidence intervals; triggers for early audits.</li>
<li><b>Safety:</b> abstention routes to a radiologist; no test-time adaptation without a reset and monitoring; thresholds documented per site.</li>
</ul>`,
    must: ["Hospital-level held-out evaluation", "Per-site prevalence and threshold/temperature recalibration", "OOD reject option validated on near OOD"],
    nice: ["Accuracy-on-the-line check for model selection", "Pairing logit and distance scores"],
    senior: ["Audit sizing and a continuous labelled stream; the risks of test-time adaptation in a regulated setting"],
    flags: ["Random image split across hospitals", "One global threshold", "Treats confidence as uncertainty under shift"],
    follow: ["How would you choose N when mixing BN statistics for a new site?", "Which near-OOD examples would you collect?", "What happens when a hospital changes its scanner after launch?"] },
  { id: "line", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss Taori et al. (2020) and Miller et al. (2021): what is accuracy on the line, what is effective robustness, what moved models above the line, and where does the line break?",
    model: `<ul>
<li><b>Finding:</b> across hundreds of models (204 ImageNet models in 213 conditions; over 3,000 models in Miller et al.), shifted accuracy is close to a linear function of ID accuracy on logit or probit axes (Miller: R² 0.995 for CIFAR-10.1).</li>
<li><b>Effective robustness:</b> shifted accuracy minus the line's prediction at the model's ID accuracy. Relative robustness: the change an intervention causes. Most interventions give relative but not effective robustness.</li>
<li><b>What works:</b> more diverse training data (Taori); CLIP far above the line (+74.4 on ImageNet-A at matched ImageNet accuracy); Fang et al.: the data distribution is the main cause. Fine-tuning moves CLIP back toward the line; WiSE-FT and LP-FT keep part of the gain.</li>
<li><b>Why a line:</b> a Gaussian model where the shift scales signal and noise gives slope α/γ in probit space for every linear classifier.</li>
<li><b>Breaks:</b> Camelyon17 (no precise trend; about 50–95% OOD at 95% ID), iWildCam (pretrained and from-scratch models on different lines), isotropic noise on non-isotropic data.</li>
<li><b>Use:</b> predict shifted accuracy cheaply; demand matched-ID comparisons for robustness claims; when R² is low, select on target data.</li>
</ul>`,
    must: ["Linear trend on transformed axes", "Effective versus relative robustness", "Data diversity as the main mover"],
    nice: ["CLIP's matched-accuracy comparison", "The Gaussian explanation"],
    senior: ["Where the line breaks and what that means for model selection"],
    flags: ["Calls any accuracy gain under shift robustness", "Attributes CLIP's robustness to the architecture or the loss"],
    follow: ["Why probit and not linear axes?", "How would you test a new robustness method fairly?", "Why might pretraining change which line a model is on?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l04",
  setup() {
    Al.init(); Ls.init(); Od.init(); Ca.init();
    Course.onTheme(() => { Al.render(); Ls.render(); Od.render(); Ca.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
