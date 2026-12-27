/* Lesson 9.5 · Label noise and dataset errors */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const keyHTML = (items) => items.map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:2px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");

/* seeded random numbers: uniform and Gaussian (same generators as lesson 3.7) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const argmax = (p) => { let b = 0; for (let k = 1; k < p.length; k++) if (p[k] > p[b]) b = k; return b; };
/* standard normal CDF (Abramowitz and Stegun 7.1.26 through erf) */
function Phi(z) { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2); return z >= 0 ? (1 + y) / 2 : (1 - y) / 2; }

/* ================= live lab: memorizing noisy labels ================= */
const NoiseLab = (function () {
  const K = 4, D = 8, H = 64, NTR = 400, NTE = 600, SIG = 0.6, EP = 150, BS = 50, LR = 0.007, Q = 0.7, EK = 10;
  const MU = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const METHODS = ["ce", "robust", "small"];
  let seed = 1, eta = 0.4, type = 0, robust = 0, show = 0, data = null, runs = [], ep = 0, raf = 0, running = false;

  function makeData(sd) {
    const u = rngU(sd * 7 + 3), g = gauss(rngU(sd * 11 + 5));
    const mk = (n, noisy) => {
      const X = [], y = [], yn = [];
      for (let i = 0; i < n; i++) {
        const c = Math.floor(u() * K), x = new Float64Array(D);
        x[0] = MU[c][0] + SIG * g(); x[1] = MU[c][1] + SIG * g();
        for (let j = 2; j < D; j++) x[j] = g();
        let t = c;
        if (noisy && u() < eta) t = type === 1 ? (c + 1) % K : (c + 1 + Math.floor(u() * (K - 1))) % K;
        X.push(x); y.push(c); yn.push(t);
      }
      return { X, y, yn };
    };
    return { tr: mk(NTR, true), te: mk(NTE, false) };
  }
  function makeNet(sd) {
    const g = gauss(rngU(sd)), m = (n, k) => Float64Array.from({ length: n }, () => g() * k);
    const net = { W1: m(H * D, Math.sqrt(2 / D)), b1: new Float64Array(H), W2: m(K * H, Math.sqrt(1 / H)), b2: new Float64Array(K) };
    net.keys = ["W1", "b1", "W2", "b2"]; net.m = net.keys.map(k => new Float64Array(net[k].length)); net.v = net.keys.map(k => new Float64Array(net[k].length)); net.t = 0;
    return net;
  }
  function fwd(net, x) {
    const h = new Float64Array(H), z = new Float64Array(K);
    for (let i = 0; i < H; i++) { let v = net.b1[i]; for (let j = 0; j < D; j++) v += net.W1[i * D + j] * x[j]; h[i] = v > 0 ? v : 0; }
    let mx = -1e9;
    for (let k = 0; k < K; k++) { let v = net.b2[k]; for (let i = 0; i < H; i++) v += net.W2[k * H + i] * h[i]; z[k] = v; if (v > mx) mx = v; }
    let s = 0; for (let k = 0; k < K; k++) { z[k] = Math.exp(z[k] - mx); s += z[k]; }
    for (let k = 0; k < K; k++) z[k] /= s;
    return { h, p: z };
  }
  /* one Adam step; loss "ce", "gce" (weight p_y^q) or "mae" (weight p_y) */
  function step(net, X, Y, idx, loss) {
    const G = { W1: new Float64Array(H * D), b1: new Float64Array(H), W2: new Float64Array(K * H), b2: new Float64Array(K) };
    for (const n of idx) {
      const x = X[n], y = Y[n], f = fwd(net, x), w = loss === "gce" ? Math.pow(f.p[y], Q) : loss === "mae" ? f.p[y] : 1;
      const dz = new Float64Array(K);
      for (let k = 0; k < K; k++) dz[k] = w * (f.p[k] - (k === y ? 1 : 0)) / idx.length;
      const dh = new Float64Array(H);
      for (let k = 0; k < K; k++) { G.b2[k] += dz[k]; for (let i = 0; i < H; i++) { G.W2[k * H + i] += dz[k] * f.h[i]; dh[i] += dz[k] * net.W2[k * H + i]; } }
      for (let i = 0; i < H; i++) { if (f.h[i] <= 0) continue; G.b1[i] += dh[i]; for (let j = 0; j < D; j++) G.W1[i * D + j] += dh[i] * x[j]; }
    }
    net.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
    net.keys.forEach((k, i) => { const w = net[k], g = G[k], m = net.m[i], v = net.v[i]; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= LR * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
  }
  function evalNet(net) {
    let fitN = 0, fitC = 0, mem = 0, nw = 0, te = 0;
    const tr = data.tr;
    for (let n = 0; n < tr.X.length; n++) { const a = argmax(fwd(net, tr.X[n]).p); if (a === tr.yn[n]) fitN++; if (a === tr.y[n]) fitC++; if (tr.yn[n] !== tr.y[n]) { nw++; if (a === tr.yn[n]) mem++; } }
    for (let n = 0; n < data.te.X.length; n++) if (argmax(fwd(net, data.te.X[n]).p) === data.te.y[n]) te++;
    return { noisy: fitN / tr.X.length, clean: fitC / tr.X.length, test: te / data.te.X.length, mem: nw ? mem / nw : NaN };
  }
  function epoch(r) {
    const N = NTR; let keep = [...Array(N).keys()];
    if (r.method === "small") {
      const R = 1 - eta * Math.min((ep + 1) / EK, 1);
      const L = keep.map(n => -Math.log(Math.max(1e-12, fwd(r.net, data.tr.X[n]).p[data.tr.yn[n]])));
      keep.sort((a, b) => L[a] - L[b]); keep = keep.slice(0, Math.round(R * N));
    }
    for (let i = keep.length - 1; i > 0; i--) { const j = Math.floor(r.sh() * (i + 1)); [keep[i], keep[j]] = [keep[j], keep[i]]; }
    const loss = r.method === "robust" ? (robust ? "mae" : "gce") : "ce";
    for (let b = 0; b < keep.length; b += BS) step(r.net, data.tr.X, data.tr.yn, keep.slice(b, b + BS), loss);
    r.hist.push(evalNet(r.net));
  }
  function reset() {
    stop();
    data = makeData(seed);
    runs = METHODS.map(method => ({ method, net: makeNet(seed * 13 + 1), sh: rngU(seed * 5 + 9), hist: [] }));
    ep = 0; render();
  }
  function frame() {
    const t0 = performance.now();
    while (ep < EP && performance.now() - t0 < 14) { runs.forEach(epoch); ep++; }
    render();
    if (ep < EP) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#v95Run").textContent = "Train again"; }
  }
  function run() { if (ep >= EP) reset(); running = true; $("#v95Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#v95Run"); if (b) b.textContent = "Train"; }

  const NAMES = () => ["Cross-entropy", robust ? "MAE" : "GCE, q = 0.7", "Small-loss selection"];
  function axes(svg, title, lo, hi) {
    const line = css("--line");
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196;
    const X = (e) => x0 + Math.log(e) / Math.log(EP) * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, title);
    for (let v = lo; v <= hi + 1e-9; v += 0.2) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); }
    [1, 3, 10, 30, 100, 150].forEach(e => txt(svg, { x: X(e), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, e));
    txt(svg, { x: x1 + 10, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "epoch (log scale)");
    return { X, Y };
  }
  const path = (svg, pts, X, Y, col, dash) => { if (!pts.length) return; let d = ""; pts.forEach((v, i) => { d += (i ? "L" : "M") + X(i + 1).toFixed(1) + " " + Y(v).toFixed(1); }); svgEl("path", Object.assign({ d, fill: "none", stroke: col, "stroke-width": 2, "stroke-linejoin": "round" }, dash ? { "stroke-dasharray": "5 3" } : {}), svg); };
  function render() {
    const cols = [css("--hot"), css("--good"), css("--accent")], mut = css("--muted");
    let svg = $("#v95Acc"); svg.innerHTML = "";
    let ax = axes(svg, "held-out accuracy (clean labels)", 0.2, 1);
    runs.forEach((r, i) => path(svg, r.hist.map(h => h.test), ax.X, ax.Y, cols[i]));
    svg = $("#v95In"); svg.innerHTML = "";
    const r = runs[show];
    ax = axes(svg, "inside one model: " + NAMES()[show], 0, 1);
    path(svg, r.hist.map(h => h.noisy), ax.X, ax.Y, css("--hot"));
    path(svg, r.hist.map(h => h.clean), ax.X, ax.Y, css("--good"));
    path(svg, r.hist.map(h => h.test), ax.X, ax.Y, css("--accent"));
    if (eta > 0) path(svg, r.hist.map(h => h.mem), ax.X, ax.Y, mut, true);
    $("#v95Leg1").innerHTML = keyHTML(NAMES().map((n, i) => [n, cols[i]]));
    $("#v95Leg2").innerHTML = keyHTML([["agrees with the given (noisy) training labels", css("--hot")], ["agrees with the true training labels", css("--good")], ["held-out accuracy", css("--accent")]].concat(eta > 0 ? [["wrong labels memorized", mut, 1]] : []));
    $("#v95Res").innerHTML = resHTML(runs.map((q, i) => {
      if (!q.hist.length) return [NAMES()[i], "–", "not trained yet"];
      let b = 0; q.hist.forEach((h, k) => { if (h.test > q.hist[b].test) b = k; });
      const z = q.hist[q.hist.length - 1];
      return [NAMES()[i], pct(z.test), `peak ${pct(q.hist[b].test)} at epoch ${b + 1}` + (eta > 0 ? ` · ${pct(z.mem, 0)} of wrong labels memorized` : "") + (ep < EP ? ` · epoch ${ep}` : "")];
    }));
  }
  function init() {
    const sl = $("#v95Eta"), out = $("#v95EtaO");
    const sync = () => { sl.max = type === 1 ? 40 : 60; if (+sl.value > +sl.max) sl.value = sl.max; eta = +sl.value / 100; out.textContent = sl.value + "%"; };
    sl.addEventListener("input", () => { sync(); reset(); });
    segInit("v95Type", type, v => { type = v; sync(); reset(); });
    segInit("v95Rob", robust, v => { robust = v; reset(); });
    segInit("v95Show", show, v => { show = v; render(); });
    $("#v95Run").addEventListener("click", () => { if (!running) run(); });
    $("#v95Seed").addEventListener("click", () => { seed++; $("#v95SeedO").textContent = "seed " + seed; reset(); run(); });
    Course.onCleanup(stop);
    sync(); reset();
  }
  return { init, render };
})();

/* ================= how hard a wrong label pulls: gradient weight of CE, GCE, MAE ================= */
const Pull = (function () {
  let q = 0.7, eta = 0.4;
  const PC = 0.9, PW = 0.1;
  const g = (p, w) => w * (1 - p); /* |dL/dz_y| = weight(p) * (1 - p) */
  const wCE = () => 1, wG = (p) => Math.pow(p, q), wM = (p) => p;
  function share(wf) { const a = eta * g(PW, wf(PW)), b = (1 - eta) * g(PC, wf(PC)); return a / (a + b); }
  function render() {
    const svg = $("#v95Pull"); svg.innerHTML = "";
    const line = css("--line"), mut = css("--muted"), cols = [css("--hot"), css("--good"), css("--accent")];
    const x0 = 44, x1 = 340, y0 = 24, y1 = 190, X = (p) => x0 + p * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "push on the labelled class's logit, |∂L/∂z_y|");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); });
    [0, 0.25, 0.5, 0.75, 1].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "p_y: model's probability for the given label");
    [PW, PC].forEach((p, i) => { svgEl("line", { x1: X(p), y1: y0, x2: X(p), y2: y1, stroke: mut, "stroke-dasharray": "3 3" }, svg); txt(svg, { x: X(p) + (i ? -4 : 4), y: y0 + 10, "text-anchor": i ? "end" : "start", class: "rs-n" }, i ? "clean, learned" : "wrong label"); });
    [wCE, wG, wM].forEach((wf, i) => { let d = ""; for (let k = 0; k <= 100; k++) { const p = Math.max(1e-4, k / 100); d += (k ? "L" : "M") + X(p).toFixed(1) + " " + Y(g(p, wf(p))).toFixed(1); } svgEl("path", { d, fill: "none", stroke: cols[i], "stroke-width": 2 }, svg); });
    $("#v95PullLeg").innerHTML = keyHTML([["cross-entropy: 1 − p", cols[0]], [`GCE, q = ${q.toFixed(2)}: p^q (1 − p)`, cols[1]], ["MAE: p (1 − p)", cols[2]]]);
    $("#v95PullRes").innerHTML = resHTML([["Cross-entropy", pct(share(wCE)), "of the push comes from wrong labels"], [`GCE, q = ${q.toFixed(2)}`, pct(share(wG)), "of the push"], ["MAE", pct(share(wM)), "of the push"]]);
  }
  function init() {
    $("#v95Q").addEventListener("input", e => { q = +e.target.value; $("#v95QO").textContent = q.toFixed(2); render(); });
    $("#v95PE").addEventListener("input", e => { eta = +e.target.value / 100; $("#v95PEO").textContent = e.target.value + "%"; render(); });
    render();
  }
  return { init, render, share: (qq, ee) => { q = qq; eta = ee; return [share(wCE), share(wG), share(wM)]; } };
})();

/* ================= confident learning, step by step ================= */
const CL = (function () {
  const K = 3, NPC = 100, R = 1.5, SIG = 0.7, FOLDS = 4, NAMES = ["A", "B", "C"];
  let seed = 1, eta = 0.2, type = 0, stepN = 4, pts = [], res = null;
  function makeData() {
    const u = rngU(seed * 31 + 7), g = gauss(rngU(seed * 37 + 11)); pts = [];
    for (let c = 0; c < K; c++) for (let i = 0; i < NPC; i++) {
      const a = Math.PI / 2 + c * 2 * Math.PI / 3, x = R * Math.cos(a) + SIG * g(), y = R * Math.sin(a) + SIG * g();
      const r1 = u(), r2 = u();
      let l = c;
      if (type === 0) { if (r1 < eta) l = (c + 1 + Math.floor(r2 * (K - 1))) % K; }
      else if (c === 0 && r1 < eta) l = 1;
      pts.push({ x, y, c, l, fold: 0 });
    }
    const idx = pts.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    idx.forEach((p, r) => pts[p].fold = r % FOLDS);
  }
  const softmax = (z) => { const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b); return e.map(v => v / s); };
  function train(set) {
    const W = [...Array(K)].map(() => [0, 0, 0]);
    for (let it = 0; it < 300; it++) {
      const G = [...Array(K)].map(() => [0, 0, 0]);
      for (const p of set) { const pr = softmax(W.map(w => w[0] * p.x + w[1] * p.y + w[2])); for (let k = 0; k < K; k++) { const d = (pr[k] - (k === p.l ? 1 : 0)) / set.length; G[k][0] += d * p.x; G[k][1] += d * p.y; G[k][2] += d; } }
      for (let k = 0; k < K; k++) for (let j = 0; j < 3; j++) W[k][j] -= 0.5 * G[k][j];
    }
    return (p) => softmax(W.map(w => w[0] * p.x + w[1] * p.y + w[2]));
  }
  function compute() {
    makeData();
    for (let f = 0; f < FOLDS; f++) { const m = train(pts.filter(p => p.fold !== f)); pts.filter(p => p.fold === f).forEach(p => p.pr = m(p)); }
    const t = [...Array(K)].map((_, j) => { const s = pts.filter(p => p.l === j); return s.length ? s.reduce((a, p) => a + p.pr[j], 0) / s.length : 1; });
    const C = [...Array(K)].map(() => Array(K).fill(0));
    pts.forEach(p => { let best = -1; for (let j = 0; j < K; j++) if (p.pr[j] >= t[j] && (best < 0 || p.pr[j] > p.pr[best])) best = j; p.cj = best; if (best >= 0) C[p.l][best]++; p.flag = best >= 0 && best !== p.l; p.arg = argmax(p.pr) !== p.l; });
    const nl = [...Array(K)].map((_, i) => pts.filter(p => p.l === i).length);
    const Cc = C.map((row, i) => { const s = row.reduce((a, b) => a + b, 0); return row.map(v => s ? v * nl[i] / s : 0); });
    const tot = Cc.flat().reduce((a, b) => a + b, 0), Qm = Cc.map(r => r.map(v => v / tot));
    const colS = [...Array(K)].map((_, j) => Qm.reduce((a, r) => a + r[j], 0));
    const T = Qm.map((r) => r.map((v, j) => colS[j] ? v / colS[j] : 0));
    const Tt = [...Array(K)].map((_, i) => [...Array(K)].map((_, j) => { const s = pts.filter(p => p.c === j); return s.filter(p => p.l === i).length / s.length; }));
    const wrong = pts.filter(p => p.c !== p.l).length;
    const pr = (S) => { const tp = S.filter(p => p.c !== p.l).length; return { n: S.length, tp, prec: S.length ? tp / S.length : NaN, rec: wrong ? tp / wrong : NaN }; };
    res = { t, C, Qm, T, Tt, wrong, flag: pr(pts.filter(p => p.flag)), arg: pr(pts.filter(p => p.arg)), est: 1 - Qm.reduce((a, r, i) => a + r[i], 0), unassigned: pts.filter(p => p.cj < 0).length };
    return res;
  }
  const mat = (M, f, head) => `<table class="v95-mat"><thead><tr><th>${head}</th>${NAMES.map(n => `<th class="num">${n}</th>`).join("")}</tr></thead><tbody>` +
    M.map((r, i) => `<tr><th>${NAMES[i]}</th>${r.map((v, j) => `<td class="num${i !== j ? " v95-off" : ""}">${f(v)}</td>`).join("")}</tr>`).join("") + "</tbody></table>";
  function render() {
    const svg = $("#v95Cl"); svg.innerHTML = "";
    const cols = [css("--accent"), css("--hot"), css("--good")], ink = css("--ink"), line = css("--line"), mut = css("--muted");
    const S = 52, cx = 160, cy = 150, X = (x) => cx + x * S, Y = (y) => cy - y * S;
    svgEl("rect", { x: 1, y: 1, width: 318, height: 298, fill: "none", stroke: line }, svg);
    txt(svg, { x: 8, y: 16, class: "rs-t" }, ["out-of-sample probabilities", "self-confidence against thresholds", "confident joint", "estimated noise", "flagged as label errors"][stepN]);
    pts.forEach(p => {
      const X0 = X(p.x), Y0 = Y(p.y);
      if (X0 < 4 || X0 > 316 || Y0 < 24 || Y0 > 296) return;
      const conf = p.pr[p.l], low = stepN >= 1 && conf < res.t[p.l];
      const r = stepN === 0 ? 2 + 3 * Math.max(...p.pr) : 3.2;
      const fill = stepN === 0 ? cols[argmax(p.pr)] : cols[p.l];
      svgEl("circle", { cx: X0, cy: Y0, r, fill, "fill-opacity": stepN >= 1 && !low ? 0.35 : 0.9 }, svg);
      if (stepN >= 4 && p.flag) svgEl("circle", { cx: X0, cy: Y0, r: 6.5, fill: "none", stroke: ink, "stroke-width": 1.4 }, svg);
      if (stepN >= 4 && p.c !== p.l && !p.flag) { svgEl("line", { x1: X0 - 4, y1: Y0 - 4, x2: X0 + 4, y2: Y0 + 4, stroke: mut, "stroke-width": 1.2 }, svg); svgEl("line", { x1: X0 - 4, y1: Y0 + 4, x2: X0 + 4, y2: Y0 - 4, stroke: mut, "stroke-width": 1.2 }, svg); }
    });
    $("#v95ClLeg").innerHTML = NAMES.map((n, i) => `<span class="rs-key"><i style="border-top:8px solid ${cols[i]};width:8px"></i>${stepN === 0 ? "predicted " : "given label "}${n}</span>`).join("") +
      (stepN >= 4 ? `<span class="rs-key"><i style="border:1.4px solid ${ink};border-radius:50%;width:10px;height:10px"></i>flagged</span><span class="rs-key">× wrong label not flagged</span>` : "") +
      (stepN >= 1 && stepN < 4 ? `<span class="rs-key">bright: below its class threshold</span>` : "");
    let html = "";
    if (stepN === 0) html = `<p class="small">Each point was scored by a softmax regression trained on the other three folds (4-fold cross-validation), so no point is scored by a model that saw its own label. Size: the top probability. Colour: the predicted class. The points are coloured by the <i>given</i> label from the next step on.</p>`;
    if (stepN === 1) html = `<table class="v95-mat"><thead><tr><th>class j</th><th class="num">t<sub>j</sub></th><th class="num">labelled j</th><th class="num">below t<sub>j</sub></th></tr></thead><tbody>` +
      NAMES.map((n, j) => { const s = pts.filter(p => p.l === j); return `<tr><th>${n}</th><td class="num">${res.t[j].toFixed(2)}</td><td class="num">${s.length}</td><td class="num">${s.filter(p => p.pr[j] < res.t[j]).length}</td></tr>`; }).join("") + "</tbody></table>" +
      `<p class="small">t<sub>j</sub> is the average probability of class j over the examples labelled j. A class the model finds hard gets a lower bar, so hard classes are not flagged wholesale.</p>`;
    if (stepN === 2) html = mat(res.C, v => v, "given ↓ / true →") + `<p class="small">Row: given label. Column: the class whose threshold the point clears (the most probable if several). ${res.unassigned} points clear no threshold and are not counted. Off-diagonal counts are the suspects.</p>`;
    if (stepN === 3) html = `<div class="v95-two">${mat(res.T, v => v.toFixed(2), "estimated P(given | true)")}${mat(res.Tt, v => v.toFixed(2), "actual P(given | true)")}</div><p class="small">Columns sum to 1. Rows of C are rescaled to the label counts and normalized to a joint distribution; dividing by the column sums gives the noise matrix. Estimated share of wrong labels: <b>${pct(res.est)}</b> (actual ${pct(res.wrong / pts.length)}).</p>`;
    if (stepN === 4) html = `<p class="small">Flagged: the off-diagonal points of the confident joint. Compared with flagging every point whose given label is not the model's top class.</p>`;
    $("#v95ClPanel").innerHTML = html;
    const f = res.flag, a = res.arg;
    $("#v95ClRes").innerHTML = resHTML([
      ["Wrong labels", res.wrong, `of ${pts.length} points`],
      ["Confident learning", f.n + " flagged", `${f.tp} truly wrong · precision ${pct(f.prec, 0)} · recall ${pct(f.rec, 0)}`],
      ["Top class ≠ label", a.n + " flagged", `${a.tp} truly wrong · precision ${pct(a.prec, 0)} · recall ${pct(a.rec, 0)}`]
    ]);
  }
  function update() { compute(); render(); }
  function init() {
    $("#v95ClEta").addEventListener("input", e => { eta = +e.target.value / 100; $("#v95ClEtaO").textContent = e.target.value + "%"; update(); });
    segInit("v95ClType", type, v => { type = v; update(); });
    segInit("v95ClStep", stepN, v => { stepN = v; render(); });
    $("#v95ClSeed").addEventListener("click", () => { seed++; $("#v95ClSeedO").textContent = "seed " + seed; update(); });
    update();
  }
  return { init, render, run: (s, e, ty) => { seed = s; eta = e; type = ty; return compute(); } };
})();

/* ================= test-set errors and model rankings ================= */
const Rank = (function () {
  /* model A (smaller): accuracy c on correctly labelled images; on mislabelled images it predicts
     the true class with prob t and repeats the wrong label with prob g. Model B is the larger one. */
  const A = { c: 0.80, t: 0.50, g: 0.20 }, CB = 0.82, TG = 0.70, NS = [1000, 10000, 50000];
  let eps = 0.06, gB = 0.35, ni = 1;
  const B = () => ({ c: CB, t: TG - gB, g: gB });
  function stats(e, n) {
    const b = B();
    const mA = (1 - e) * A.c + e * A.g, mB = (1 - e) * b.c + e * b.g;
    const aA = (1 - e) * A.c + e * A.t, aB = (1 - e) * b.c + e * b.t;
    /* paired difference d = 1[B right] - 1[A right] against the given labels; errors independent given the image type */
    const both = (1 - e) * A.c * b.c + e * A.g * b.g;
    const varD = mA + mB - 2 * both - (mB - mA) ** 2, sd = Math.sqrt(varD / n);
    const dm = mB - mA, da = aB - aA;
    const pWrong = Math.sign(dm) === Math.sign(da) || da === 0 ? Phi(-Math.abs(dm) / sd) : Phi(Math.abs(dm) / sd);
    return { mA, mB, aA, aB, dm, da, sd, pWrong };
  }
  const flip = () => { const b = B(), dc = b.c - A.c, dt = b.t - A.t; return dt < -1e-9 ? dc / (dc - dt) : Infinity; };
  function render() {
    const svg = $("#v95Rank"); svg.innerHTML = "";
    const line = css("--line"), mut = css("--muted"), hot = css("--hot"), acc = css("--accent"), n = NS[ni];
    const x0 = 46, x1 = 340, y0 = 24, y1 = 188, lo = -0.06, hi = 0.08;
    const X = (e) => x0 + e / 0.2 * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "accuracy of B minus accuracy of A");
    for (let v = -0.06; v <= 0.0801; v += 0.02) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": Math.abs(v) < 1e-9 ? 1.2 : 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (v > 0 ? "+" : "") + (v * 100).toFixed(0)); }
    [0, 0.05, 0.1, 0.15, 0.2].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, (v * 100) + "%"));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "share of test labels that are wrong");
    let up = "", dn = "", dM = "", dA = "";
    for (let k = 0; k <= 100; k++) { const e = 0.2 * k / 100, s = stats(e, n); up += (k ? "L" : "M") + X(e).toFixed(1) + " " + Y(s.dm + 1.96 * s.sd).toFixed(1); dn = "L" + X(e).toFixed(1) + " " + Y(s.dm - 1.96 * s.sd).toFixed(1) + dn; dM += (k ? "L" : "M") + X(e).toFixed(1) + " " + Y(s.dm).toFixed(1); dA += (k ? "L" : "M") + X(e).toFixed(1) + " " + Y(s.da).toFixed(1); }
    svgEl("path", { d: up + dn + "Z", fill: hot, "fill-opacity": 0.15, stroke: "none" }, svg);
    svgEl("path", { d: dM, fill: "none", stroke: hot, "stroke-width": 2 }, svg);
    svgEl("path", { d: dA, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    const f = flip();
    if (f <= 0.2) { svgEl("line", { x1: X(f), y1: y0, x2: X(f), y2: y1, stroke: mut, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: X(f) + 4, y: y0 + 10, class: "rs-n" }, "true order flips"); }
    svgEl("line", { x1: X(eps), y1: y0, x2: X(eps), y2: y1, stroke: css("--ink"), "stroke-width": 1 }, svg);
    $("#v95RankLeg").innerHTML = keyHTML([["measured with the given labels (band: 95% of test sets)", hot], ["true gap (correct labels)", acc]]);
    const s = stats(eps, n), sg = (v) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(2);
    $("#v95RankRes").innerHTML = resHTML([
      ["Measured gap", sg(s.dm) + " pts", `A ${pct(s.mA)} · B ${pct(s.mB)} on the given labels`],
      ["True gap", sg(s.da) + " pts", `A ${pct(s.aA)} · B ${pct(s.aB)} on correct labels`],
      ["Measured order wrong", pct(s.pWrong), `in this share of test sets of ${n.toLocaleString("en-US")} images`],
      ["True order flips at", isFinite(f) ? pct(f) : "never", isFinite(f) ? "share of wrong test labels" : "B never repeats more label errors than A"]
    ]);
  }
  function init() {
    $("#v95Eps").addEventListener("input", e => { eps = +e.target.value / 100; $("#v95EpsO").textContent = e.target.value + "%"; render(); });
    $("#v95GB").addEventListener("input", e => { gB = +e.target.value / 100; $("#v95GBO").textContent = e.target.value + "%"; render(); });
    segInit("v95N", ni, v => { ni = v; render(); });
    render();
  }
  return { init, render, stats, flip, set: (e, g, i) => { eps = e; gB = g; ni = i; } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Three noise models", "Symmetric: a wrong label is any other class at random. Class-conditional: flips depend on the true class (transition matrix T). Instance-dependent: flips depend on the image; real human noise, concentrated on ambiguous images."],
  ["Transition matrix", "T<sub>ij</sub> = P(given label j | true class i). Rows sum to 1. The noisy posterior is Tᵀp(x). Symmetric noise η: 1 − η on the diagonal, η/(K − 1) elsewhere."],
  ["Early learning, then memorization", "Clean examples agree and dominate the gradient first; held-out accuracy peaks. Once they are fitted, wrong labels dominate (86% of the push at 40% noise) and are memorized; held-out accuracy falls."],
  ["Forward vs backward correction", "Forward: train on −log(Tᵀq)<sub>ỹ</sub>; minimizer q = clean posterior; stays a proper loss. Backward: train on (T⁻¹ℓ)<sub>ỹ</sub>; unbiased, but T⁻¹ has negative entries, so losses can be negative and noisy."],
  ["Estimating T", "Anchor points: images surely of class i. A model trained on noisy labels predicts row i of T there. Patrini et al. used the 97th percentile of p̂(ỹ = i | x) instead of the maximum. Or count T on a small clean subset."],
  ["Symmetric loss", "Σ<sub>k</sub> L(f(x), k) = constant. Then symmetric noise with η &lt; (K − 1)/K only rescales the risk: same minimizer. MAE = 2(1 − p<sub>y</sub>) is symmetric; cross-entropy is not. MAE's gradient p(1 − p) makes it train slowly."],
  ["GCE", "L<sub>q</sub> = (1 − p<sub>y</sub><sup>q</sup>)/q; q → 0 is cross-entropy, q = 1 is MAE. Gradient = cross-entropy's × p<sub>y</sub><sup>q</sup>. q = 0.7: CIFAR-10, 40% noise: 87.13% vs 81.88% (CE), 67.00% (MAE)."],
  ["Small-loss trick and co-teaching", "Keep the 1 − τ·min(T/T<sub>k</sub>, 1) smallest-loss examples (T<sub>k</sub> = 10, τ = noise rate). Co-teaching: two networks, each trains on the other's choice, to break self-confirmation. Fails on hard clean examples and rare classes."],
  ["DivideMix", "Two-component Gaussian mixture on per-example losses; clean if posterior ≥ 0.5. Two networks divide data for each other. Clean part keeps refined labels, rest used unlabelled (MixMatch). CIFAR-10, 80% noise: 93.2% vs 62.9% (CE, best)."],
  ["Confident learning", "Out-of-sample probabilities (k-fold). Threshold t<sub>j</sub> = mean p̂<sub>j</sub> over examples labelled j. Confident joint C<sub>ij</sub>: labelled i, clears t<sub>j</sub>. Calibrate to Q̂ (joint). Flag off-diagonal. ~51% of flagged test labels were real errors."],
  ["Test-set errors", "≥ 3.3% on average in 10 benchmarks; ImageNet val ≥ 5.83% (2,916). Larger models learn systematic errors, so original labels favour them: ResNet-18 beats ResNet-50 at 6 points more noise prevalence. More test images fix variance, not this bias."],
  ["Cohen's kappa", "κ = (p<sub>o</sub> − p<sub>e</sub>)/(1 − p<sub>e</sub>): agreement beyond chance. 90% agreement, both readers 20% positive: p<sub>e</sub> = 0.68, κ = 0.69. Quadratic-weighted kappa for ordered grades. Retina specialists vs adjudication: 0.80–0.91."]
];

/* ================= quiz ================= */
const QS = [
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["Angluin and Laird: random classification noise", "Loss correction with a transition matrix (Patrini et al.)", "Co-teaching", "DivideMix", "Label errors in ten benchmark test sets (Northcutt et al.)"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>1988 → 2017 (arXiv 2016) → 2018 → 2020 → 2021.</p>" },
  { id: "early", type: "single", diff: 1,
    stem: "<p>A network trains on labels with 40% symmetric noise. Around the epoch where its held-out accuracy peaks, what does it mostly predict for the <i>mislabelled</i> training images?</p>",
    options: [
      ["Their given (wrong) labels, because it is trained to fit them", "Not yet. Fitting the wrong labels is the later, memorization phase; at the peak the lab's network reproduces only 6 to 16% of them."],
      ["Their true class, because the shared pattern learned from the clean majority says so", "Correct. At the peak, the lab's cross-entropy network agrees with 75 to 85% of the true training labels but with only 52 to 57% of the given ones."],
      ["A uniform distribution, because the two signals cancel", "No. The clean examples dominate the gradient early on, so the network commits to the pattern they share."],
      ["Random classes, because noise prevents any learning", "No. With 60% of the labels right and wrong ones spread over three classes, the true class is still the most frequent label for every input."]
    ], correct: [1],
    explain: "<p>This is the early-learning phase. It is why the loss ranks mislabelled examples, why bootstrapping and ELR use the network's predictions, and why early stopping works.</p>" },
  { id: "sources", type: "multi", diff: 1,
    stem: "<p>Which of these are sources of wrong labels in a dataset? Select all that apply.</p>",
    options: [
      ["Keywords in the text around a product photo", "Correct. Clothing1M's text-derived labels were 61.54% right."],
      ["Fatigue and fine distinctions for crowd annotators", "Correct. Each single-worker label set of CIFAR-10N is 17 to 18% wrong; CIFAR-100N's fine labels 40.20%."],
      ["A single-label format for images with several objects", "Correct. About 29% of the images ReaL re-annotated had several objects or synonymous labels; a single label is then often 'wrong' for a valid answer."],
      ["Training for too many epochs", "No. That is memorization of existing wrong labels, not a source of them. It is what makes noise harmful."],
      ["Pre-labels from a model that annotators only confirm", "Correct. The model's systematic errors become the dataset's when confirmation is cheap."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Label noise comes from people, from weak automatic sources, and from a label format that does not fit the images.</p>" },
  { id: "thr", type: "single", diff: 1,
    stem: "<p>Confident learning compares each predicted probability with a per-class threshold \\(t_j\\), the average probability of class \\(j\\) over the examples labelled \\(j\\). Why not use a fixed threshold such as 0.5?</p>",
    options: [
      ["Because a fixed threshold is too slow to compute", "No. Both are trivial to compute."],
      ["Because models are much less confident on hard classes; a fixed bar would flag many correct labels of those classes and few of the easy ones", "Correct. The threshold is the class's own typical self-confidence, so the test is 'at least as typical as the average example of this class'."],
      ["Because probabilities above 0.5 are always calibrated", "No. Confident learning does not need calibration; the per-class thresholds absorb a uniform over- or underconfidence."],
      ["Because a fixed threshold only works for two classes", "No. A fixed threshold works for any number of classes; the problem is that confidence differs between classes."]
    ], correct: [1],
    explain: "<p>In the widget the thresholds are 0.52 to 0.59 with 20% noise and about 0.9 with clean labels: a fixed bar would be wrong in both cases.</p>" },
  { id: "iou", type: "numeric", diff: 1,
    stem: "<p>A 40×40-pixel object is annotated with a box that is 4 pixels too wide on every side. What is the IoU between the annotated box and the tight one? Two decimals.</p>",
    answer: 0.69, tol: 0.01, unit: "",
    mistakes: { 0.83: "That is the ratio of side lengths, 40/48. IoU is a ratio of areas: square it.", 0.9: "That is 36/40; the box is larger, not smaller, and IoU uses areas." },
    explain: "<p>The loose box is 48×48 and contains the object, so IoU = 1,600 / 2,304 = 0.69, below the 0.75 threshold of AP<sub>75</sub>. The same 4 pixels on a 100-pixel object give 0.86.</p>" },
  { id: "noisyval", type: "numeric", diff: 2,
    stem: "<p>Validation labels have symmetric noise: 40% of them are wrong, spread evenly over the other 3 of K = 4 classes. A model's true accuracy is 80%. What accuracy does it measure on the noisy validation labels, in percent? One decimal.</p>",
    answer: 50.7, tol: 0.2, unit: "%",
    mistakes: { 48: "That is 0.6 · 0.8, the right labels only. When the model is wrong, it can still hit the wrong label by chance: 0.4 · 0.2 / 3.", 80: "The noisy labels disagree with the truth on 40% of images, so the model cannot score its true accuracy.", 60: "That is the share of right labels, not the model's score." },
    explain: "<p>\\(a_{\\text{noisy}} = (1 - \\eta)a + \\frac{\\eta}{K-1}(1-a) = 0.6 \\cdot 0.8 + \\frac{0.4}{3} \\cdot 0.2 = 0.480 + 0.027 = 0.507\\). It is a rising straight line in the true accuracy (slope 0.47), so a noisy validation set still ranks checkpoints in the right order when the noise is symmetric.</p>" },
  { id: "back", type: "single", diff: 2,
    stem: "<p>Backward loss correction trains on \\((T^{-1}\\ell)_{\\tilde y}\\) and is unbiased. Why does forward correction usually work better?</p>",
    options: [
      ["Backward correction needs the clean labels at training time", "No. Both use only noisy labels and T."],
      ["T⁻¹ has negative entries, so individual corrected losses can be negative and unbounded below, with high variance; forward correction stays an ordinary cross-entropy on Tᵀq", "Correct. With 30% symmetric noise over 3 classes and q = (0.80, 0.15, 0.05), the backward loss for label 1 is −0.99."],
      ["Forward correction is unbiased and backward correction is not", "Reversed. Backward is unbiased; forward has the clean posterior as its minimizer but is not unbiased per example."],
      ["Forward correction does not need T", "No. It multiplies the prediction by Tᵀ, so it needs T as much as backward correction."]
    ], correct: [1],
    explain: "<p>On CIFAR-10 with 60% asymmetric noise and the true T, Patrini et al. measured 84.5% for forward and 75.2% for backward correction (57.6% for cross-entropy).</p>" },
  { id: "sym", type: "multi", diff: 2,
    stem: "<p>A loss is symmetric if \\(\\sum_k L(f(x), k)\\) is the same for every prediction. Which of these losses on a softmax output \\(p\\) are symmetric? Select all that apply.</p>",
    options: [
      ["Mean absolute error, \\(\\lVert e_y - p\\rVert_1 = 2(1 - p_y)\\)", "Correct. The sum over labels is 2K − 2 for every p."],
      ["Reverse cross-entropy, \\(-\\sum_k p_k \\log e_{y,k}\\) with \\(\\log 0\\) replaced by A", "Correct. For a one-hot target it equals −A(1 − p<sub>y</sub>), whose sum over labels is −(K − 1)A."],
      ["Cross-entropy, \\(-\\log p_y\\)", "No. \\(\\sum_k -\\log p_k\\) depends on p and is unbounded."],
      ["Mean squared error, \\(\\lVert e_y - p\\rVert_2^2\\)", "No. Its sum over labels is K‖p‖² + K − 2, which depends on p. It is bounded, but not symmetric."],
      ["GCE with q = 0.7", "No. \\(\\sum_k (1 - p_k^{0.7})/0.7\\) depends on p; only q = 1 (MAE) is symmetric. GCE trades the guarantee for faster training."]
    ], correct: [0, 1],
    explain: "<p>For a symmetric loss, symmetric noise only rescales the risk: \\(R_\\eta = \\text{const} + (1 - \\eta K/(K-1))R\\), so the minimizer is unchanged (M2).</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A colleague's small-loss selection step trains worse than plain cross-entropy at 40% noise. What is wrong?</p><pre><code>losses = F.cross_entropy(logits, y_noisy, reduction=\"none\")\nn_keep = int((1 - tau * min(epoch / 10, 1)) * len(losses))\nkeep = losses.argsort(descending=True)[:n_keep]\nloss = losses[keep].mean()\nloss.backward()</code></pre>",
    options: [
      ["It keeps the examples with the largest losses, which after early learning are mostly the wrong labels", "Correct. <code>descending=True</code> selects the worst examples; the trick needs the smallest losses (ascending order)."],
      ["The schedule is wrong: it should keep fewer examples at the start", "No. Keeping everything at the start lets early learning happen; the kept fraction then falls to 1 − τ over 10 epochs, as in co-teaching."],
      ["reduction=\"none\" makes the loss a vector, so backward() fails", "No. The vector is indexed and averaged before <code>backward()</code>, which then receives a scalar."],
      ["The loss should be computed on y_clean", "No. Clean labels are not available; selecting from noisy labels by loss is the whole point."]
    ], correct: [0],
    explain: "<p>Sorted in descending order, the selection feeds the network almost only its mislabelled examples, which is worse than not selecting at all. Use <code>losses.argsort()[:n_keep]</code>.</p>" },
  { id: "teach", type: "single", diff: 3,
    stem: "<p>Why does co-teaching let each of two networks train on the examples selected by the <i>other</i>, rather than on its own selection?</p>",
    options: [
      ["To halve the training cost", "No. Two networks cost twice as much as one."],
      ["Because one network that selects its own data confirms its mistakes: a wrong label it starts to fit gets a small loss, is kept, and is fitted further; a differently initialized peer has not memorized the same examples", "Correct. The authors compare it with peer review. The benefit fades as the networks grow alike, which later methods counter."],
      ["Because the second network is a teacher trained on clean data", "No. Both are trained on noisy data; neither has clean labels."],
      ["To average the two networks' predictions at test time", "No. Co-teaching is about which examples each network trains on; an ensemble is a separate idea."]
    ], correct: [1],
    explain: "<p>On CIFAR-10 with 45% pair flipping, co-teaching reached 72.62% against 58.14% for MentorNet and 49.50% for standard training.</p>" },
  { id: "cj", type: "numeric", diff: 3,
    stem: "<p>In confident learning, row A of the confident joint is (65, 8, 9): 82 counted examples labelled A. In total 102 examples are labelled A, and the dataset has 300 examples. What is the calibrated joint estimate \\(\\hat Q_{AB}\\)? Three decimals.</p>",
    answer: 0.033, tol: 0.001, unit: "",
    mistakes: { 0.027: "That is 8/300, without rescaling the row to the 102 examples labelled A.", 0.098: "That is 8/82, a conditional share within the row, not a joint probability.", 0.078: "That is 8/102: rescale, then divide by the total of 300." },
    explain: "<p>Rescale the row to 102: 8 · 102/82 = 9.95; divide by 300: 0.0332. \\(\\hat Q_{AB}\\) estimates P(given A, true B).</p>" },
  { id: "flip", type: "numeric", diff: 3,
    stem: "<p>Model B is 1 point more accurate than A on correctly labelled test images. On mislabelled test images, B predicts the true class 9 points less often than A (it learned the annotators' habit). At what share of wrong test labels does the true order flip? In percent.</p>",
    answer: 10, tol: 0.1, unit: "%",
    mistakes: { 11.1: "That is 0.01/0.09. The flip is where (1 − ε)·0.01 + ε·(−0.09) = 0, so ε = 0.01/(0.01 + 0.09).", 1: "That is the gap itself, not the error rate.", 9: "Solve (1 − ε)Δc + εΔt = 0." },
    explain: "<p>\\(\\varepsilon^* = \\Delta c/(\\Delta c - \\Delta t) = 0.01/0.10 = 10\\%\\). Below it A is truly worse; above it, A is truly better, while the original labels keep favouring B (M5).</p>" },
  { id: "pair", type: "single", diff: 3,
    stem: "<p>In the lab, under 40% <i>symmetric</i> noise GCE ends 14 to 22 points above cross-entropy (per seed, over five seeds), but under 40% <i>pair flipping</i> between 1 point below and 8 points above. Why?</p>",
    options: [
      ["GCE has a bug with four classes", "No. The same loss works under symmetric noise."],
      ["The robustness guarantee for symmetric losses covers symmetric noise; pair flipping is class-conditional, a consistent pattern (class i labelled i + 1 40% of the time) that the network can learn as if it were signal", "Correct. Under pair flipping the true class leads the flipped one by only 20 points of label share, and the wrong labels sit where the classes meet."],
      ["Pair flipping has fewer wrong labels than symmetric noise at the same rate", "No. Both have 40% wrong labels; they differ in where those labels go."],
      ["GCE needs a smaller learning rate under pair noise", "No. The difference is the structure of the noise, not optimization."]
    ], correct: [1],
    explain: "<p>Ghosh et al.'s class-conditional result needs extra conditions (zero clean risk, a diagonally dominant T). Small-loss selection is less affected (69 to 79% under pair flipping).</p>" },
  { id: "bias", type: "single", diff: 2,
    stem: "<p>Two models are compared on 50,000 test images whose labels have 6% errors from the same pipeline as the training labels. A colleague proposes doubling the test set with more images from that pipeline. What does that change?</p>",
    options: [
      ["It fixes the comparison, because more images always reduce error", "No. More images reduce the sampling error of the gap but not its bias, ε(Δg − Δt), which comes from the label errors themselves."],
      ["It narrows the confidence interval around a gap that may still be biased towards the model that learned the annotators' errors", "Correct. In the widget, with 10,000 or 50,000 images the measured order is wrong in essentially every test set once the error rate passes the flip point."],
      ["It increases the bias, because more images mean more errors", "No. The error rate stays the same, so the bias stays the same; only the variance falls."],
      ["Nothing, because 50,000 images already have zero sampling error", "No. The standard error is small (about 0.25 points in the widget) but not zero."]
    ], correct: [1],
    explain: "<p>Only cleaner labels (a relabelled or adjudicated test set) remove the bias.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "fwd", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive forward loss correction for class-conditional label noise, show what its minimizer is, and explain why backward correction, although unbiased, is less used.",
    model: `<p><b>Setup.</b> \\(T_{ij} = P(\\tilde y = j \\mid y = i)\\), independent of \\(x\\). The noisy posterior is \\(\\tilde p(x) = T^\\top p(x)\\).</p>
<p><b>Forward.</b> The network outputs \\(q(x)\\); train on \\(-\\log (T^\\top q(x))_{\\tilde y}\\). For fixed \\(x\\), the expected loss is the cross-entropy between \\(\\tilde p\\) and \\(T^\\top q\\), minimized when \\(T^\\top q = T^\\top p\\) (Gibbs' inequality, cross-entropy is a proper loss). If \\(T\\) is invertible, \\(q = p\\): the network's own output is the clean posterior, and you drop \\(T\\) at test time.</p>
<p><b>Backward.</b> Train on \\((T^{-1}\\ell(q))_{\\tilde y}\\). Its expectation: \\(\\tilde p^\\top T^{-1}\\ell = p^\\top T T^{-1}\\ell = p^\\top \\ell\\), the clean loss: unbiased.</p>
<p><b>Why forward wins in practice.</b> \\(T^{-1}\\) has negative off-diagonal entries (−0.273 for 30% symmetric noise on 3 classes), so a per-example corrected loss can be negative and unbounded below (−0.99 for a confident correct prediction in that example), with large variance. Forward correction stays an ordinary cross-entropy. Patrini et al., CIFAR-10, 60% asymmetric noise, true T: 84.5% forward, 75.2% backward, 57.6% cross-entropy.</p>
<p><b>Estimating T.</b> Anchor points: train on noisy labels; for each class take the image with the highest (97th percentile) predicted probability of that class; its predicted distribution is row i of T. Or count on a small clean subset.</p>`,
    must: ["Noisy posterior = Tᵀp", "Forward minimizer is the clean posterior (needs invertible T)", "Backward is unbiased but T⁻¹ has negative entries"],
    nice: ["How T is estimated (anchor points or a clean subset)"],
    senior: ["Assumption that noise does not depend on the image, and what fails when it does"],
    flags: ["Says forward correction is unbiased per example", "Uses T at test time"],
    follow: ["What happens when T is estimated badly?", "How would you handle noise that depends on the image?", "Why did forward correction gain under 1 point on Clothing1M?"] },
  { id: "families", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the three families of methods for training on noisy labels: loss correction, robust losses, and sample selection. What does each assume, what does each cost, and when does each fail?",
    model: `<p><b>All three rely on one fact:</b> networks fit clean labels first and memorize wrong ones later, so early on the loss and the predictions separate clean from wrong.</p>
<ul>
<li><b>Loss correction</b> (forward/backward with T). Assumes class-conditional noise and a good estimate of T. Cost: estimating T (anchor points or a clean subset), otherwise free. Fails when noise depends on the image, or when T is wrong; small gains on Clothing1M (68.94 → 69.84%).</li>
<li><b>Robust losses</b> (MAE, GCE, SCE). MAE is provably tolerant of symmetric noise (symmetric loss); GCE and SCE trade part of the guarantee for trainability. No extra models. Fails under class-conditional or instance-dependent noise (in the lab, GCE ends 14–22 points above cross-entropy with symmetric noise but −1 to +8 with pair flipping), and MAE underfits with many classes (CIFAR-100: 9.03%).</li>
<li><b>Sample selection</b> (small-loss trick, co-teaching, DivideMix). Assumes wrong labels have large losses after early learning, and usually needs the noise rate. Costs a second network. Fails on hard clean examples and rare classes, which also have large losses; DivideMix mitigates by using them as unlabelled data (CIFAR-10, 80% noise: 93.2%).</li>
</ul>
<p><b>Baselines.</b> Early stopping on a clean validation set captures much of the gain; label smoothing and ELR are cheap. <b>Alternative:</b> fix the data (confident learning, review) and train normally.</p>`,
    must: ["States the early-learning fact they share", "One assumption and one failure mode per family", "Symmetric vs class-conditional noise distinction"],
    nice: ["Numbers for at least two methods"],
    senior: ["Says early stopping is the baseline, and that cleaning data may beat all three"],
    flags: ["Treats symmetric-noise benchmark results as general", "Ignores rare classes in sample selection"],
    follow: ["Which would you choose for a long-tailed dataset?", "How would you set the noise rate τ without clean labels?", "How do you know a method helped, if your validation labels are noisy?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You fine-tune a classifier on 300,000 images whose labels came from product keywords. Training accuracy climbs to 99%. Validation accuracy (same labelling pipeline) peaks at epoch 4 and drops 12 points by epoch 30. A small hand-labelled set shows the same peak but a larger drop. What is happening and what do you do?",
    model: `<p><b>Diagnosis.</b> Early learning, then memorization of noisy labels. The network first learns the shared pattern (validation peaks at epoch 4), then fits the wrong keyword labels one by one (training accuracy 99%, far above the label accuracy). The hand-labelled set drops more because the noisy validation set shares the training labels' systematic errors and partly rewards their memorization.</p>
<p><b>Confirm.</b> Hand-check 200 random training labels to estimate the noise rate and its kind (likely confused pairs: shirt/T-shirt). Plot, per epoch, the share of examples whose prediction disagrees with the label; check whether the high-loss examples at epoch 4 are mostly wrong labels.</p>
<p><b>Fix, in order.</b></p>
<ol>
<li>Early stopping on the <i>clean</i> set (choose epoch ≈ 4), and expand that set to a few hundred per class; adjudicate it.</li>
<li>Find errors: cross-validated probabilities, confident learning, review the ranked suspects (expect about half to be real errors at the top).</li>
<li>Fix the source: keyword rules for confused classes, taxonomy merges.</li>
<li>Train with GCE or co-teaching/DivideMix for the remaining noise; compare with early-stopped cross-entropy at its best epoch.</li>
</ol>`,
    must: ["Identifies memorization of noisy labels after early learning", "Uses the hand-labelled set for model selection", "Measures the noise rate on a sample"],
    nice: ["Explains why the noisy validation set drops less (shared systematic errors)"],
    senior: ["Fixes the labelling source, not only the training"],
    flags: ["Blames overfitting generically and adds dropout only", "Selects the epoch on the noisy validation set"],
    follow: ["How many clean validation labels do you need?", "What if the errors concentrate in one rare class?", "How would you tell memorization from ordinary overfitting?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Design the labelling and evaluation process for a visual defect classifier (8 defect types plus 'OK') at a factory. Three trained inspectors are available part-time; they disagree on borderline scratches. You have 200,000 unlabelled images and a fixed annotation budget.",
    model: `<ul>
<li><b>Guideline first:</b> written definitions with example images of each defect and of borderline cases; a pilot of 300 images labelled by all three inspectors; compute Cohen's kappa per class, revise the guideline where kappa is low (borderline scratches).</li>
<li><b>Evaluation set:</b> 3,000 to 5,000 images stratified by defect type and by line/shift, labelled by all three, disagreements adjudicated in a meeting; record which cases were disputed. Report the model's agreement next to the inspectors' kappa.</li>
<li><b>Training set:</b> one label per image for most, a second vote for classes with low kappa; an explicit "uncertain" option rather than a forced choice.</li>
<li><b>Cleaning loop:</b> train with cross-validation, run confident learning, send the ranked suspects to an inspector; track precision of the queue and stop when it falls.</li>
<li><b>Training:</b> early stopping on the adjudicated set; GCE or small-loss selection if the measured noise is high, checking per class that rare defects are not dropped.</li>
<li><b>Ambiguity as output:</b> if borderline scratches are genuinely ambiguous, train with soft labels and route low-confidence predictions to a human.</li>
<li><b>Monitoring:</b> periodic re-labelling of a random sample to catch guideline drift.</li>
</ul>`,
    must: ["Adjudicated, stratified evaluation set", "Measures inter-inspector agreement and fixes the guideline", "A targeted relabelling loop rather than full redundancy"],
    nice: ["Soft labels or an uncertain class for genuine ambiguity"],
    senior: ["Budget allocation argued with numbers; per-class checks for rare defects"],
    flags: ["Uses majority vote of noisy labels as test truth without adjudication", "Spends the budget on triple-labelling everything"],
    follow: ["How do you split the budget between evaluation and training labels?", "What if one inspector is systematically stricter?", "How do you handle a new defect type?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss Northcutt, Athalye and Mueller (2021), 'Pervasive label errors in test sets destabilize machine learning benchmarks'. What did they do, what did they find, and what are the limits of the conclusions?",
    model: `<p><b>Method.</b> Confident learning with cross-validated probabilities flagged candidate errors in the test sets of ten datasets; five crowd workers checked each candidate; an example counted as an error if fewer than three of five agreed with its given label. Errors were sorted into correctable, multi-label, neither, and no agreement.</p>
<p><b>Findings.</b> At least 3.3% errors on average; ImageNet validation 2,916 of 50,000 (5.83%), CIFAR-100 5.85%, CIFAR-10 0.54%, QuickDraw an estimated 10%. About half of the flagged candidates were confirmed. On corrected labels, raising the share of correctable examples from 2.9% to 9% makes ResNet-18 beat ResNet-50; on CIFAR-10, 5 points make VGG-11 beat VGG-19. Larger models fit the systematic errors that training and test labels share.</p>
<p><b>Limits.</b> Only flagged examples were checked, so counts are lower bounds and biased towards what the flagging models find. Crowd workers are not experts (dog breeds). The ranking result simulates test sets by reweighting correctable and clean examples; it shows sensitivity rather than a measured reversal on the natural test set. Multi-label cases are errors of format, not of annotators.</p>
<p><b>Practice.</b> Clean and adjudicate evaluation sets; report on corrected labels and on disputed slices; prefer multi-label metrics (ReaL) at the top of a leaderboard.</p>`,
    must: ["Describes flag-then-validate procedure", "Quotes the average and the ImageNet figure", "Explains the ranking mechanism (systematic errors fitted by large models)"],
    nice: ["Mentions the four error categories"],
    senior: ["Identifies the lower-bound and simulated-prevalence limits"],
    flags: ["Claims ImageNet rankings are reversed on the actual test set", "Treats crowd validation as ground truth without caveat"],
    follow: ["How would you check the result with expert labels?", "How does ReaL relate to these findings?", "What would you change in a benchmark you maintain?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l05",
  setup() {
    if ($("#v95Acc")) NoiseLab.init();
    if ($("#v95Pull")) Pull.init();
    if ($("#v95Cl")) CL.init();
    if ($("#v95Rank")) Rank.init();
    Course.onTheme(() => { if ($("#v95Acc")) NoiseLab.render(); if ($("#v95Pull")) Pull.render(); if ($("#v95Cl")) CL.render(); if ($("#v95Rank")) Rank.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
