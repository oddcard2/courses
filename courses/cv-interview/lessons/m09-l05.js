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
      let l = c;
      if (type === 0) { if (u() < eta) l = (c + 1 + Math.floor(u() * (K - 1))) % K; }
      else if (c === 0 && u() < eta) l = 1;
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
  const flip = () => { const b = B(), dc = b.c - A.c, dt = b.t - A.t; return dt < 0 ? dc / (dc - dt) : Infinity; };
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
      ["True order flips at", isFinite(f) ? pct(f) : "never", "share of wrong test labels"]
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

/*@DATA@*/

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
