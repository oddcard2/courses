/* Lesson 5.3 · NAS and compound scaling */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussOf(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(0) + " K" : String(Math.round(n));

/* ================= toy latency-aware search ================= */
const Srch = (function () {
  const BASE = [3.2, 2.8, 2.4, 2.0, 1.6], WS = [0.6, 0.8, 1.0, 1.1, 1.2];
  const RANGES = [2, 2, 4, 2];   /* kernel(3/5), expansion(3/6), layers(1-4), SE(off/on) */
  function hash(a) { let h = 2166136261; for (const v of a) { h ^= v + 1; h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
  function evalArch(a) {
    let lat = 5, cap = 0;
    for (let s = 0; s < 5; s++) {
      const k = a[4 * s], e = a[4 * s + 1], n = a[4 * s + 2] + 1, se = a[4 * s + 3];
      lat += n * BASE[s] * (e ? 2 : 1) * (k ? 1.25 : 1) * (se ? 1.08 : 1);
      cap += WS[s] * Math.pow(n, 0.8) * (e ? 1.35 : 1) * (k ? 1.15 : 1) * (se ? 1.12 : 1);
    }
    const acc = 80 - 22 * Math.exp(-cap / 6) + (hash(a) - 0.5) * 0.8;
    return { lat, acc };
  }
  function reward(m, mode, T) {
    if (mode === 0) return m.acc;
    if (mode === 1) return m.acc * Math.pow(m.lat / T, -0.07);
    return m.lat <= T ? m.acc : m.acc * (T / m.lat);
  }
  function randArch(R) { const a = []; for (let s = 0; s < 5; s++) for (let j = 0; j < 4; j++) a.push(Math.floor(R() * RANGES[j])); return a; }
  function run(method, N, mode, T, seed) {
    const R = mulberry32(seed * 1013 + (method === "evo" ? 7 : 3));
    const all = [], best = []; let b = -Infinity, bi = -1;
    const add = (a) => { const m = evalArch(a); m.a = a; m.r = reward(m, mode, T); all.push(m); if (m.r > b) { b = m.r; bi = all.length - 1; } best.push(b); return m; };
    if (method === "rand") { for (let i = 0; i < N; i++) add(randArch(R)); }
    else {
      const P = 30, S = 8, pop = [];
      for (let i = 0; i < Math.min(P, N); i++) pop.push(add(randArch(R)));
      while (all.length < N) {
        let par = null; for (let i = 0; i < S; i++) { const c = pop[Math.floor(R() * pop.length)]; if (!par || c.r > par.r) par = c; }
        const child = par.a.slice(), pos = Math.floor(R() * 20), rng = RANGES[pos % 4];
        let v = Math.floor(R() * (rng - 1)); if (v >= child[pos]) v++; child[pos] = v;
        pop.push(add(child)); pop.shift();
      }
    }
    return { all, best, top: all[bi] };
  }
  /* Pareto front: no other model is both faster and more accurate */
  function pareto(ms) {
    const s = ms.slice().sort((p, q) => p.lat - q.lat || q.acc - p.acc), out = []; let bestAcc = -Infinity;
    for (const m of s) if (m.acc > bestAcc) { out.push(m); bestAcc = m.acc; }
    return out;
  }
  let mode = 1;
  function render() {
    const T = +$("#srT").value, N = +$("#srN").value, seed = +$("#srS").value, showPf = $("#srPf").checked;
    $("#srTOut").textContent = T + " ms"; $("#srNOut").textContent = N; $("#srSOut").textContent = seed;
    const rnd = run("rand", N, mode, T, seed), evo = run("evo", N, mode, T, seed);
    const svg = $("#svgSrA"); svg.innerHTML = "";
    const x0 = 44, x1 = 320, y0 = 12, y1 = 240, lx = 15, hx = 140, ly = 69, hy = 80.5;
    const X = v => x0 + (v - lx) / (hx - lx) * (x1 - x0), Y = v => y1 - (v - ly) / (hy - ly) * (y1 - y0);
    [70, 72, 74, 76, 78, 80].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v + ""); });
    [20, 40, 60, 80, 100, 120, 140].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, v + ""));
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "latency (ms) →");
    txt(svg, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "accuracy (toy %)");
    svgEl("line", { x1: X(T), y1: y0, x2: X(T), y2: y1, stroke: css("--ink"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X(T) + 4, y: y0 + 12 }, "T");
    const bestR = Math.max(rnd.top.r, evo.top.r);
    [bestR, bestR * 0.98].forEach((Rv, k) => {
      let d = ""; for (let L = lx; L <= hx; L += 1) {
        const A = mode === 0 ? Rv : mode === 1 ? Rv * Math.pow(L / T, 0.07) : (L <= T ? Rv : Rv * L / T);
        d += (L === lx ? "M" : "L") + X(L).toFixed(1) + " " + Y(Math.min(hy, Math.max(ly, A))).toFixed(1);
      }
      svgEl("path", { d, fill: "none", stroke: css("--hot"), "stroke-width": 1, "stroke-dasharray": k ? "2 3" : "6 3", "stroke-opacity": 0.8 }, svg);
    });
    rnd.all.forEach(m => svgEl("circle", { cx: X(m.lat), cy: Y(m.acc), r: 1.8, fill: css("--muted"), "fill-opacity": 0.5 }, svg));
    evo.all.forEach(m => svgEl("circle", { cx: X(m.lat), cy: Y(m.acc), r: 1.8, fill: css("--accent"), "fill-opacity": 0.55 }, svg));
    const pf = pareto(rnd.all.concat(evo.all));
    if (showPf) {
      let d = ""; pf.forEach((m, i) => { if (m.lat > hx || m.acc < ly) return; d += (d ? "L" : "M") + X(m.lat).toFixed(1) + " " + Y(m.acc).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: css("--good"), "stroke-width": 1.8 }, svg);
    }
    [[rnd.top, "--muted"], [evo.top, "--accent"]].forEach(([m, c]) => svgEl("circle", { cx: X(m.lat), cy: Y(m.acc), r: 6, fill: "none", stroke: css(c), "stroke-width": 2.5 }, svg));
    svgEl("circle", { cx: x0 + 4, cy: 282, r: 4, fill: css("--muted") }, svg); txt(svg, { x: x0 + 12, y: 286 }, "random");
    svgEl("circle", { cx: x0 + 80, cy: 282, r: 4, fill: css("--accent") }, svg); txt(svg, { x: x0 + 88, y: 286 }, "evolution");
    txt(svg, { x: x0 + 170, y: 286 }, "rings: best");
    const s2 = $("#svgSrB"); s2.innerHTML = "";
    const avg = (method) => { const acc = new Array(N).fill(0); for (let sd = 1; sd <= 10; sd++) { const r = run(method, N, mode, T, sd); r.best.forEach((v, i) => { acc[i] += v / 10; }); } return acc; };
    const ar = avg("rand"), ae = avg("evo");
    const lo = Math.min(ar[9], ae[9]) - 0.3, hi = Math.max(ar[N - 1], ae[N - 1]) + 0.3;
    const X2 = i => x0 + i / (N - 1) * (x1 - x0), Y2 = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svgEl("line", { x1: x0, y1: Y2(v), x2: x1, y2: Y2(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y2(v) + 4, "text-anchor": "end" }, v.toFixed(1)); }
    [0, 0.5, 1].forEach(f => txt(s2, { x: X2(f * (N - 1)), y: y1 + 15, "text-anchor": "middle" }, String(Math.round(f * N))));
    txt(s2, { x: x1, y: y1 + 31, "text-anchor": "end" }, "models evaluated →");
    txt(s2, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "best reward so far (mean of 10)");
    [[ar, "--muted"], [ae, "--accent"]].forEach(([arr, c]) => { let d = ""; arr.forEach((v, i) => { if (i >= 9) d += (i === 9 ? "M" : "L") + X2(i).toFixed(1) + " " + Y2(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": 2 }, s2); });
    svgEl("line", { x1: x0, y1: 282, x2: x0 + 18, y2: 282, stroke: css("--muted"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 24, y: 286 }, "random");
    svgEl("line", { x1: x0 + 90, y1: 282, x2: x0 + 108, y2: 282, stroke: css("--accent"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 114, y: 286 }, "evolution");
    const f = m => `${m.acc.toFixed(1)}% at ${m.lat.toFixed(0)} ms`;
    $("#srRes").innerHTML = resCells([
      ["Best by random search", f(rnd.top), `reward ${rnd.top.r.toFixed(2)}${mode ? (rnd.top.lat <= T ? " · within T" : " · over T") : ""}`],
      ["Best by evolution", f(evo.top), `reward ${evo.top.r.toFixed(2)}${mode ? (evo.top.lat <= T ? " · within T" : " · over T") : ""}`],
      ["Mean best after all evaluations", `${ae[N - 1].toFixed(2)} vs ${ar[N - 1].toFixed(2)}`, "evolution vs random, 10 runs"],
      ["Pareto front (this seed)", `${pf.length} models`, `of ${2 * N} sampled; ${pf[0].lat.toFixed(0)}–${pf[pf.length - 1].lat.toFixed(0)} ms`]
    ]);
  }
  function init() {
    segInit("srR", mode, v => { mode = v; render(); });
    ["srT", "srN", "srS"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#srPf").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= weight-sharing ranking simulator (a statistical model) ================= */
const Wsr = (function () {
  const RHOS = Array.from({ length: 21 }, (_, i) => i / 20), SD = 0.5, MEAN = 75;
  let N = 100, K = 1, curve = null, curveKey = "";
  function trialsFor(n) { return n >= 1000 ? 500 : 2000; }
  /* best true score among the k candidates with the highest proxy */
  function pickTopK(z, x, k) {
    const idx = []; /* indices of the k largest x, kept sorted descending by x */
    for (let i = 0; i < x.length; i++) {
      if (idx.length < k || x[i] > x[idx[idx.length - 1]]) {
        let p = idx.length < k ? idx.length : idx.length - 1;
        if (idx.length < k) idx.push(i); else idx[p] = i;
        while (p > 0 && x[idx[p]] > x[idx[p - 1]]) { const t = idx[p]; idx[p] = idx[p - 1]; idx[p - 1] = t; p--; }
      }
    }
    let b = -Infinity; for (const i of idx) if (z[i] > b) b = z[i];
    return b;
  }
  function computeCurve() {
    const key = N + ":" + K; if (key === curveKey) return; curveKey = key;
    const T = trialsFor(N), g = gaussOf(mulberry32(9001 + N));
    const ks = K === 1 ? [1] : [1, K];
    const hit = ks.map(() => new Float64Array(RHOS.length)), reg = ks.map(() => new Float64Array(RHOS.length));
    const z = new Float64Array(N), e = new Float64Array(N), x = new Float64Array(N);
    for (let t = 0; t < T; t++) {
      let zmax = -Infinity;
      for (let i = 0; i < N; i++) { z[i] = g(); e[i] = g(); if (z[i] > zmax) zmax = z[i]; }
      RHOS.forEach((r, ri) => {
        const c = Math.sqrt(Math.max(0, 1 - r * r));
        for (let i = 0; i < N; i++) x[i] = r * z[i] + c * e[i];
        ks.forEach((k, ki) => { const b = pickTopK(z, x, k); if (b === zmax) hit[ki][ri]++; reg[ki][ri] += (zmax - b) * SD; });
      });
    }
    curve = { ks, hit: hit.map(a => Array.from(a, v => v / T)), reg: reg.map(a => Array.from(a, v => v / T)), T };
  }
  function kendall(x, y) {
    let c = 0, d = 0; const n = x.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const s = (x[i] - x[j]) * (y[i] - y[j]); if (s > 0) c++; else if (s < 0) d++; }
    return (c - d) / (n * (n - 1) / 2);
  }
  function render() {
    computeCurve();
    const rho = +$("#wsrRho").value, ri = Math.round(rho * 20); $("#wsrRhoOut").textContent = rho.toFixed(2);
    /* one simulated search, seed 1 */
    const g = gaussOf(mulberry32(1 + 17 * N)), z = new Float64Array(N), e = new Float64Array(N);
    for (let i = 0; i < N; i++) { z[i] = g(); e[i] = g(); }
    const c = Math.sqrt(Math.max(0, 1 - rho * rho)), x = Array.from(z, (v, i) => rho * v + c * e[i]);
    const acc = Array.from(z, v => MEAN + SD * v), ord = x.map((v, i) => i).sort((p, q) => x[q] - x[p]);
    const top = new Set(ord.slice(0, K)); let ship = ord[0]; ord.slice(0, K).forEach(i => { if (acc[i] > acc[ship]) ship = i; });
    let best = 0; acc.forEach((v, i) => { if (v > acc[best]) best = i; });
    const tau = kendall(x, acc), bestRank = ord.indexOf(best) + 1;
    const svg = $("#svgWsrA"); svg.innerHTML = "";
    const x0 = 44, x1 = 320, y0 = 14, y1 = 240;
    const xs = x, xl = Math.min(...xs), xh = Math.max(...xs), al = Math.min(...acc), ah = Math.max(...acc);
    const X = v => x0 + (v - xl) / ((xh - xl) || 1) * (x1 - x0), Y = v => y1 - (v - al) / ((ah - al) || 1) * (y1 - y0);
    const line = css("--line"), mut = css("--muted"), accC = css("--accent"), hot = css("--hot"), good = css("--good");
    for (let v = Math.ceil(al * 2) / 2; v <= ah; v += 0.5) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v.toFixed(1)); }
    txt(svg, { x: x1, y: y1 + 16, "text-anchor": "end" }, "proxy score →");
    txt(svg, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "true accuracy (%)");
    const r = N >= 1000 ? 1.4 : N >= 100 ? 2.4 : 3.6;
    x.forEach((v, i) => { if (!top.has(i)) svgEl("circle", { cx: X(v), cy: Y(acc[i]), r, fill: mut, "fill-opacity": 0.5 }, svg); });
    x.forEach((v, i) => { if (top.has(i)) svgEl("circle", { cx: X(v), cy: Y(acc[i]), r: r + 0.8, fill: accC }, svg); });
    svgEl("circle", { cx: X(x[best]), cy: Y(acc[best]), r: 7, fill: "none", stroke: good, "stroke-width": 2.2 }, svg);
    svgEl("circle", { cx: X(x[ship]), cy: Y(acc[ship]), r: 5, fill: "none", stroke: hot, "stroke-width": 2.2 }, svg);
    svgEl("circle", { cx: x0 + 4, cy: 266, r: 4, fill: accC }, svg); txt(svg, { x: x0 + 12, y: 270 }, `top ${K} by proxy (retrained)`);
    svgEl("circle", { cx: x0 + 4, cy: 284, r: 5, fill: "none", stroke: good, "stroke-width": 2 }, svg); txt(svg, { x: x0 + 14, y: 288 }, "true best");
    svgEl("circle", { cx: x0 + 104, cy: 284, r: 4, fill: "none", stroke: hot, "stroke-width": 2 }, svg); txt(svg, { x: x0 + 114, y: 288 }, "shipped");
    /* curve chart */
    const s2 = $("#svgWsrB"); s2.innerHTML = "";
    const X2 = v => x0 + v * (x1 - x0), Y2 = v => y1 - v * (y1 - y0);
    svgEl("rect", { x: X2(0.31), y: y0, width: X2(0.64) - X2(0.31), height: y1 - y0, fill: css("--accent-soft"), "fill-opacity": 0.7 }, s2);
    txt(s2, { x: (X2(0.31) + X2(0.64)) / 2, y: y0 + 12, "text-anchor": "middle", class: "rs-n" }, "τ 0.2–0.44");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y2(v), x2: x1, y2: Y2(v), stroke: line, "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y2(v) + 4, "text-anchor": "end" }, Math.round(v * 100) + "%"); });
    [0, 0.25, 0.5, 0.75, 1].forEach(v => txt(s2, { x: X2(v), y: y1 + 15, "text-anchor": v === 1 ? "end" : "middle" }, v.toFixed(2)));
    txt(s2, { x: x1, y: y1 + 31, "text-anchor": "end" }, "correlation ρ →");
    txt(s2, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "P(ship the true best)");
    curve.ks.forEach((k, ki) => {
      let d = ""; RHOS.forEach((rr, i) => { d += (i ? "L" : "M") + X2(rr).toFixed(1) + " " + Y2(curve.hit[ki][i]).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: k === 1 ? mut : accC, "stroke-width": 2 }, s2);
    });
    svgEl("line", { x1: X2(rho), y1: y0, x2: X2(rho), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "4 3" }, s2);
    svgEl("line", { x1: x0, y1: 284, x2: x0 + 18, y2: 284, stroke: mut, "stroke-width": 2 }, s2); txt(s2, { x: x0 + 24, y: 288 }, "k = 1");
    if (K > 1) { svgEl("line", { x1: x0 + 80, y1: 284, x2: x0 + 98, y2: 284, stroke: accC, "stroke-width": 2 }, s2); txt(s2, { x: x0 + 104, y: 288 }, `k = ${K}`); }
    const ki = curve.ks.length - 1, pct = v => (100 * v).toFixed(v < 0.1 ? 1 : 0) + "%";
    $("#wsrRes").innerHTML = resCells([
      ["Ships the true best", pct(curve.hit[ki][ri]), `${curve.T.toLocaleString("en-US")} simulated searches${K > 1 ? ` · k = 1: ${pct(curve.hit[0][ri])}` : ""}`],
      ["Expected regret", curve.reg[ki][ri].toFixed(2) + " points", `true accuracy below the best${K > 1 ? ` · k = 1: ${curve.reg[0][ri].toFixed(2)}` : ""}`],
      ["Kendall τ (left panel)", tau.toFixed(2), `model's expected τ = (2/π)·arcsin ρ = ${(2 / Math.PI * Math.asin(rho)).toFixed(2)}`],
      ["In this search", `true best is #${bestRank} by proxy`, ship === best ? "and it was shipped" : `shipped ${acc[ship].toFixed(2)}% vs best ${acc[best].toFixed(2)}%`]
    ]);
  }
  function init() {
    segInit("wsrN", N, v => { N = v; render(); });
    segInit("wsrK", K, v => { K = v; render(); });
    $("#wsrRho").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= EfficientNet builder: exact counts for a scaled B0 ================= */
const EN = (function () {
  /* repeats, kernel, stride, expansion, in, out (official B0, SE 0.25 of block input) */
  const B0 = [[1, 3, 1, 1, 32, 16], [2, 3, 2, 6, 16, 24], [2, 5, 2, 6, 24, 40], [3, 3, 2, 6, 40, 80], [3, 5, 1, 6, 80, 112], [4, 5, 2, 6, 112, 192], [1, 3, 1, 6, 192, 320]];
  function roundFilters(c, w) { const div = 8; c *= w; let n = Math.max(div, Math.floor((c + div / 2) / div) * div); if (n < 0.9 * c) n += div; return n; }
  const out = (h, s) => Math.ceil(h / s);
  function build(w, d, res) {
    let macs = 0, par = 0, act = 0, H = out(res, 2);
    const c0 = roundFilters(32, w);
    macs += H * H * 27 * c0; par += 27 * c0 + 2 * c0; act += H * H * c0;
    let cin = c0;
    for (const [r, k, s, e, , o] of B0) {
      const co = roundFilters(o, w), reps = Math.ceil(d * r - 1e-9);
      for (let j = 0; j < reps; j++) {
        const st = j === 0 ? s : 1, cm = cin * e, Ho = out(H, st);
        if (e !== 1) { macs += H * H * cin * cm; par += cin * cm + 2 * cm; act += H * H * cm; }
        macs += Ho * Ho * k * k * cm; par += k * k * cm + 2 * cm; act += Ho * Ho * cm;
        const cse = Math.max(1, Math.floor(cin * 0.25)); macs += 2 * cm * cse; par += 2 * cm * cse + cse + cm;
        macs += Ho * Ho * cm * co; par += cm * co + 2 * co; act += Ho * Ho * co;
        H = Ho; cin = co;
      }
    }
    const ch = roundFilters(1280, w);
    macs += H * H * cin * ch + ch * 1000; par += cin * ch + 2 * ch + ch * 1000 + 1000; act += H * H * ch;
    return { macs, par, act };
  }
  return { build };
})();

/* ================= compound scaling explorer ================= */
const Cs = (function () {
  const AL = 1.2, BE = 1.1, GA = 1.15, F1 = AL * BE * BE * GA * GA;
  const REL = [[1.0, 1.0, 224], [1.0, 1.1, 240], [1.1, 1.2, 260], [1.2, 1.4, 300], [1.4, 1.8, 380], [1.6, 2.2, 456], [1.8, 2.6, 528], [2.0, 3.1, 600]];
  const PUB = [[77.1, 5.3, 0.39], [79.1, 7.8, 0.70], [80.1, 9.2, 1.0], [81.6, 12, 1.8], [82.9, 19, 4.2], [83.6, 30, 9.9], [84.0, 43, 19], [84.3, 66, 37]];
  const T3 = [
    { name: "MobileNetV1", rows: [["baseline", 0.6, 70.6], ["width ×2", 2.2, 74.2], ["resolution ×2", 2.2, 72.7], ["compound", 2.3, 75.6]] },
    { name: "MobileNetV2", rows: [["baseline", 0.3, 72.0], ["depth ×4", 1.2, 76.8], ["width ×2", 1.1, 76.4], ["resolution ×2", 1.2, 74.8], ["compound", 1.3, 77.4]] },
    { name: "ResNet-50", rows: [["baseline", 4.1, 76.0], ["depth ×4", 16.2, 78.1], ["width ×2", 14.7, 77.7], ["resolution ×2", 16.4, 77.5], ["compound", 16.7, 78.8]] }
  ];
  /* scaling paths: multipliers (d, w, r) for a FLOP factor s = F1^phi */
  const PATHS = [
    ["depth only", "--muted", (s) => [s, 1, 1]],
    ["width only", "--good", (s) => [1, Math.sqrt(s), 1]],
    ["resolution only", "--bad", (s) => [1, 1, Math.sqrt(s)]],
    ["EfficientNet (α, β, γ)", "--hot", (s, p) => [Math.pow(AL, p), Math.pow(BE, p), Math.pow(GA, p)]],
    ["fast compound dWr", "--accent", (s) => [Math.pow(s, 0.1), Math.pow(s, 0.4), Math.pow(s, 0.05)]],
    ["depth + slow resolution", "--ink", (s) => [Math.pow(s, 0.7), 1, Math.pow(s, 0.15)]]
  ];
  const memo = new Map();
  const buildAt = (d, w, r) => { const res = Math.round(224 * r), key = d.toFixed(4) + "|" + w.toFixed(4) + "|" + res; if (!memo.has(key)) memo.set(key, EN.build(w, d, res)); return Object.assign({ res }, memo.get(key)); };
  let base = 2;
  function render() {
    const phi = +$("#csP").value; $("#csPOut").textContent = phi.toFixed(1);
    const d = Math.pow(AL, phi), w = Math.pow(BE, phi), r = Math.pow(GA, phi), fl = Math.pow(F1, phi);
    const line = css("--line"), ink = css("--ink");
    let svg = $("#svgCsA"); svg.innerHTML = "";
    const x0 = 40, x1 = 320, y0 = 14, y1 = 230, lo = 1, hi = 3.7;
    const X = p => x0 + p / 7 * (x1 - x0), Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    [1, 1.5, 2, 2.5, 3, 3.5].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, "×" + v); });
    for (let p = 0; p <= 7; p++) txt(svg, { x: X(p), y: y1 + 15, "text-anchor": "middle" }, "B" + p);
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "φ →");
    [["depth", AL, 1, "--accent"], ["width", BE, 0, "--good"], ["resolution", GA, 2, "--hot"]].forEach(([lab, c, idx, col], k) => {
      let dd = ""; for (let p = 0; p <= 7.001; p += 0.1) dd += (p === 0 ? "M" : "L") + X(p).toFixed(1) + " " + Y(Math.pow(c, p)).toFixed(1);
      svgEl("path", { d: dd, fill: "none", stroke: css(col), "stroke-width": 1.8 }, svg);
      REL.forEach((rr, p) => { const v = idx === 2 ? rr[2] / 224 : rr[idx]; svgEl("circle", { cx: X(p), cy: Y(v), r: 3.5, fill: css(col) }, svg); });
      svgEl("rect", { x: x0 + 6 + k * 92, y: 270, width: 10, height: 10, fill: css(col) }, svg); txt(svg, { x: x0 + 20 + k * 92, y: 279 }, lab);
    });
    svgEl("line", { x1: X(phi), y1: y0, x2: X(phi), y2: y1, stroke: ink, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    const s2 = $("#svgCsB"); s2.innerHTML = "";
    const B = T3[base].rows, accs = B.map(rw => rw[2]), alo = Math.floor(Math.min(...accs) - 1), ahi = Math.ceil(Math.max(...accs) + 1);
    const X0 = 40, X1 = 320, YA = v => y1 - (v - alo) / (ahi - alo) * (y1 - y0), bw = (X1 - X0) / B.length;
    for (let v = alo; v <= ahi; v++) { svgEl("line", { x1: X0, y1: YA(v), x2: X1, y2: YA(v), stroke: line, "stroke-width": 0.5 }, s2); txt(s2, { x: X0 - 5, y: YA(v) + 4, "text-anchor": "end" }, v + ""); }
    B.forEach(([lab, f, a], i) => {
      const x = X0 + i * bw + bw * 0.15, ww = bw * 0.7, c = lab === "compound" ? "--hot" : lab === "baseline" ? "--muted" : "--accent";
      svgEl("rect", { x, y: YA(a), width: ww, height: y1 - YA(a), rx: 2, fill: css(c), "fill-opacity": 0.85 }, s2);
      txt(s2, { x: x + ww / 2, y: YA(a) - 5, "text-anchor": "middle", class: "il-v" }, a.toFixed(1));
      txt(s2, { x: x + ww / 2, y: y1 + 14, "text-anchor": "middle" }, { baseline: "base", resolution: "res.", compound: "comp." }[lab.split(" ")[0]] || lab.split(" ")[0]);
      txt(s2, { x: x + ww / 2, y: y1 + 27, "text-anchor": "middle" }, f + "B");
    });
    txt(s2, { x: X0, y: 279 }, `${T3[base].name} · top-1 % · axis from ${alo}%`);
    const near = Math.round(phi), P = PUB[near], RR = REL[near];
    $("#csRes").innerHTML = resCells([
      ["Formula at φ = " + phi.toFixed(1), `d ×${d.toFixed(2)} · w ×${w.toFixed(2)}`, `resolution ×${r.toFixed(2)} = ${Math.round(224 * r)} px`],
      ["FLOPs", `×${fl.toFixed(2)}`, `(αβ²γ²)^φ = 1.920^φ ≈ ${(0.39 * fl).toFixed(2)} G from B0's 0.39 G (2^φ = ${Math.pow(2, phi).toFixed(2)})`],
      [`Released B${near}`, `${P[0]}% top-1`, `${P[1]} M params · ${P[2]} G FLOPs · width ${RR[0]}, depth ${RR[1]}, ${RR[2]} px`]
    ]);
    /* paths: activations against MACs */
    const s3 = $("#svgCsC"); s3.innerHTML = "";
    const lmx = [Math.log10(3e8), Math.log10(6e10)], lay = [Math.log10(4e6), Math.log10(1.5e9)];
    const cx0 = 64, X3 = v => cx0 + (Math.log10(v) - lmx[0]) / (lmx[1] - lmx[0]) * (x1 - cx0), Y3 = v => y1 - (Math.log10(v) - lay[0]) / (lay[1] - lay[0]) * (y1 - y0);
    [1e9, 1e10].forEach(v => { svgEl("line", { x1: X3(v), y1: y0, x2: X3(v), y2: y1, stroke: line, "stroke-width": 0.5 }, s3); });
    [[3e8, "0.3 G"], [1e9, "1 G"], [1e10, "10 G"], [5e10, "50 G"]].forEach(([v, l]) => txt(s3, { x: X3(v), y: y1 + 15, "text-anchor": "middle" }, l));
    [[1e7, "10 M"], [1e8, "100 M"], [1e9, "1 G"]].forEach(([v, l]) => { svgEl("line", { x1: cx0, y1: Y3(v), x2: x1, y2: Y3(v), stroke: line, "stroke-width": 0.5 }, s3); txt(s3, { x: cx0 - 4, y: Y3(v) + 4, "text-anchor": "end" }, l); });
    txt(s3, { x: x1, y: y1 + 31, "text-anchor": "end" }, "multiply-adds (log) →");
    txt(s3, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "activations per image (log)");
    const rows = [];
    PATHS.forEach(([name, col, fn], pi) => {
      let dd = "";
      for (let p = 0; p <= 7.001; p += 0.25) { const [a, b, c] = fn(Math.pow(F1, p), p), m = buildAt(a, b, c); dd += (p ? "L" : "M") + X3(m.macs).toFixed(1) + " " + Y3(m.act).toFixed(1); }
      svgEl("path", { d: dd, fill: "none", stroke: css(col), "stroke-width": pi === 3 ? 2.4 : 1.6, "stroke-dasharray": pi < 3 ? "5 3" : "" }, s3);
      const [a, b, c] = fn(fl, phi), m = buildAt(a, b, c);
      svgEl("circle", { cx: X3(m.macs), cy: Y3(m.act), r: 4, fill: css(col) }, s3);
      rows.push([name, col, a, b, m]);
    });
    REL.forEach(([ww, dd, res]) => { const m = EN.build(ww, dd, res); svgEl("rect", { x: X3(m.macs) - 2.5, y: Y3(m.act) - 2.5, width: 5, height: 5, fill: "none", stroke: ink, "stroke-width": 1 }, s3); });
    txt(s3, { x: cx0, y: 284 }, "□ released B0–B7 · ● current φ");
    const b0 = EN.build(1, 1, 224);
    $("#csTbl").innerHTML = `<thead><tr><th>Path</th><th class="num">d ×</th><th class="num">w ×</th><th class="num">px</th><th class="num">MACs</th><th class="num">Params</th><th class="num">Acts</th><th class="num">Act. mem.</th></tr></thead><tbody>` +
      rows.map(([name, col, a, b, m]) => `<tr><td><i class="cs-sw" style="background:${css(col)}"></i>${name}</td><td class="num">${a.toFixed(2)}</td><td class="num">${b.toFixed(2)}</td><td class="num">${m.res}</td><td class="num">${big(m.macs)}</td><td class="num">${big(m.par)}</td><td class="num">${big(m.act)}</td><td class="num">${(m.act * 4 / 1e6).toFixed(0)} MB</td></tr>`).join("") +
      `<tr class="tot"><td>B0 (start)</td><td class="num">1</td><td class="num">1</td><td class="num">224</td><td class="num">${big(b0.macs)}</td><td class="num">${big(b0.par)}</td><td class="num">${big(b0.act)}</td><td class="num">${(b0.act * 4 / 1e6).toFixed(0)} MB</td></tr></tbody>`;
  }
  function init() {
    segInit("csB", base, v => { base = v; render(); });
    $("#csP").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= RegNet width rule ================= */
const Rgw = (function () {
  /* published configurations (pycls / timm): d, w0, wa, wm, group width, SE */
  const PRE = [[13, 24, 36.44, 2.49, 8, false], [16, 48, 36.97, 2.24, 24, false], [25, 88, 26.31, 2.25, 48, false], [22, 96, 31.41, 2.24, 64, true], [17, 192, 76.82, 2.19, 56, true]];
  const NAMES = ["RegNetX-200MF", "RegNetX-600MF", "RegNetX-3.2GF", "RegNetY-4.0GF", "RegNetY-8.0GF"];
  const STAGE_COL = ["--accent", "--good", "--hot", "--bad", "--muted", "--ink"];
  let pre = 0;
  /* the paper's equations 2-4, then rounding to multiples of 8 as in pycls generate_regnet */
  function gen(d, w0, wa, wm) {
    const blocks = [];
    for (let j = 0; j < d; j++) { const u = w0 + wa * j, s = Math.log(u / w0) / Math.log(wm), k = Math.round(s), wq = w0 * Math.pow(wm, k); blocks.push({ j, u, s, k, w8: Math.round(wq / 8) * 8 }); }
    const ws = [], ds = [];
    blocks.forEach(b => { const i = ws.indexOf(b.w8); if (i < 0) { ws.push(b.w8); ds.push(1); } else ds[i]++; });
    const order = ws.map((w, i) => i).sort((p, q) => ws[p] - ws[q]);
    return { blocks, ws: order.map(i => ws[i]), ds: order.map(i => ds[i]), total: Math.max(...blocks.map(b => b.k)) + 1 };
  }
  /* pycls adjust_block_compatibility with bottleneck ratio 1 */
  function compat(ws, g) { const gs = ws.map(w => Math.min(g, w)); return { ws: ws.map((w, i) => Math.max(gs[i], Math.round(w / gs[i]) * gs[i])), gs }; }
  function count(ws, ds, gs, se) {
    let H = 112, f = H * H * 27 * 32, p = 27 * 32, a = H * H * 32, win = 32;
    ws.forEach((w, si) => {
      for (let j = 0; j < ds[si]; j++) {
        const st = j === 0 ? 2 : 1, Ho = Math.floor(H / st), g = gs[si];
        if (st !== 1 || win !== w) { f += Ho * Ho * win * w; p += win * w; a += Ho * Ho * w; }
        f += H * H * win * w; p += win * w; a += H * H * w;
        f += Ho * Ho * 9 * w * g; p += 9 * w * g; a += Ho * Ho * w;
        if (se) { const c = Math.round(win * 0.25); f += 2 * w * c; p += 2 * w * c + c + w; }
        f += Ho * Ho * w * w; p += w * w; a += Ho * Ho * w;
        H = Ho; win = w;
      }
    });
    f += win * 1000; p += win * 1000 + 1000;
    return { f, p, a };
  }
  function setPreset(i) {
    const [d, w0, wa, wm, g, se] = PRE[i];
    $("#rgwD").value = d; $("#rgwW0").value = w0; $("#rgwWa").value = wa; $("#rgwWm").value = wm; $("#rgwG").value = g; $("#rgwSe").checked = se;
  }
  function isPreset() {
    const v = [+$("#rgwD").value, +$("#rgwW0").value, +$("#rgwWa").value, +$("#rgwWm").value, +$("#rgwG").value, $("#rgwSe").checked];
    return PRE.findIndex(p => p.every((x, i) => i === 2 || i === 3 ? Math.abs(x - v[i]) < 1e-9 : x === v[i]));
  }
  function render() {
    const d = +$("#rgwD").value, w0 = +$("#rgwW0").value, wa = +$("#rgwWa").value, wm = +$("#rgwWm").value, g = +$("#rgwG").value, se = $("#rgwSe").checked;
    $("#rgwDOut").textContent = d; $("#rgwW0Out").textContent = w0; $("#rgwWaOut").textContent = wa.toFixed(2); $("#rgwWmOut").textContent = wm.toFixed(2); $("#rgwGOut").textContent = g;
    const P = isPreset();
    document.querySelectorAll("#rgwPre button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.v === P)));
    const G = gen(d, w0, wa, wm), C = compat(G.ws, g), K = count(C.ws, G.ds, C.gs, se);
    const svg = $("#svgRgw"); svg.innerHTML = "";
    const x0 = 46, x1 = 390, y0 = 16, y1 = 214, line = css("--line");
    const wmax = Math.max(G.blocks[d - 1].u, ...G.blocks.map(b => b.w8)) * 1.05;
    const X = j => x0 + (j + 0.5) / d * (x1 - x0), Y = v => y1 - v / wmax * (y1 - y0);
    const step = wmax > 1500 ? 500 : wmax > 600 ? 200 : wmax > 250 ? 100 : 50;
    for (let v = 0; v <= wmax; v += step) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, String(v)); }
    const bw = (x1 - x0) / d;
    G.blocks.forEach(b => {
      const si = G.ws.indexOf(b.w8), col = css(STAGE_COL[Math.min(si, STAGE_COL.length - 1)]);
      svgEl("rect", { x: X(b.j) - bw * 0.38, y: Y(b.w8), width: bw * 0.76, height: y1 - Y(b.w8), fill: col, "fill-opacity": 0.75 }, svg);
    });
    svgEl("line", { x1: X(0), y1: Y(G.blocks[0].u), x2: X(d - 1), y2: Y(G.blocks[d - 1].u), stroke: css("--ink"), "stroke-width": 1.6, "stroke-dasharray": "5 3" }, svg);
    G.blocks.forEach(b => svgEl("circle", { cx: X(b.j), cy: Y(b.u), r: 2.2, fill: css("--ink") }, svg));
    const lstep = d > 24 ? 5 : d > 12 ? 2 : 1;
    G.blocks.forEach(b => { if (b.j % lstep === 0) txt(svg, { x: X(b.j), y: y1 + 14, "text-anchor": "middle" }, String(b.j)); });
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end" }, "block j →");
    txt(svg, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "width (channels)");
    svgEl("line", { x1: x0, y1: 266, x2: x0 + 18, y2: 266, stroke: css("--ink"), "stroke-width": 1.6, "stroke-dasharray": "5 3" }, svg);
    txt(svg, { x: x0 + 24, y: 270 }, "ideal u_j (line)");
    svgEl("rect", { x: x0 + 170, y: 260, width: 12, height: 12, fill: css("--accent"), "fill-opacity": 0.75 }, svg);
    txt(svg, { x: x0 + 188, y: 270 }, "w_j, colour = stage");
    const four = G.ws.length === 4;
    $("#rgwRes").innerHTML = resCells([
      [P >= 0 ? NAMES[P] : "Custom", `${G.ws.length} stage${G.ws.length === 1 ? "" : "s"}`, four ? "four stages: a valid RegNet" : "the paper keeps only 4-stage networks"],
      ["Multiply-adds (224 px)", big(K.f), "stem, blocks, shortcuts, head"],
      ["Parameters", big(K.p), se ? "with SE (RegNetY)" : "no SE (RegNetX)"],
      ["Activations", big(K.a), "conv output values per image"]
    ]);
    $("#rgwTbl").innerHTML = `<thead><tr><th>Stage</th><th class="num">Blocks</th><th class="num">Exponent</th><th class="num">w₀·wₘ^i</th><th class="num">Rounded to 8</th><th class="num">Divisible by g</th><th class="num">Groups</th></tr></thead><tbody>` +
      G.ws.map((w, i) => { const k = G.blocks.find(b => b.w8 === w).k; return `<tr><td>${i + 1}</td><td class="num">${G.ds[i]}</td><td class="num">${k}</td><td class="num">${(w0 * Math.pow(wm, k)).toFixed(1)}</td><td class="num">${w}</td><td class="num">${C.ws[i]}</td><td class="num">${C.ws[i] / C.gs[i]}</td></tr>`; }).join("") + "</tbody>";
  }
  function init() {
    segInit("rgwPre", pre, v => { pre = v; setPreset(v); render(); });
    ["rgwD", "rgwW0", "rgwWa", "rgwWm", "rgwG"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#rgwSe").addEventListener("change", render);
    setPreset(pre); render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["NAS = 3 choices", "Search space (what can be built; carries the prior), search strategy (RL, evolution, gradient, random), performance estimation (full training or a proxy that must rank correctly)."],
  ["Zoph & Le 2016", "2-layer LSTM controller, REINFORCE, reward = best of last 5 val. accuracies cubed, EMA baseline. 12,800 CNNs × 50 epochs, 800 GPUs (≈ 22,400 GPU-days). 3.65% CIFAR-10."],
  ["NASNet 2017", "Search a normal and a reduction cell (5 blocks) on CIFAR-10 with PPO, stack for ImageNet: 82.7% top-1. 500 GPUs × 4 days ≈ 2,000 GPU-days (footnote says hours)."],
  ["Regularized evolution", "Population 100, tournament of 25, mutate the winner, remove the OLDEST. Aging keeps lucky networks from dominating. AmoebaNet: 3,150 GPU-days; faster than RL early."],
  ["Weight sharing", "One supernet holds every candidate; candidates inherit weights. Cost E_supernet + N·c instead of N·E. Scores biased (interference, unequal training); check Kendall τ."],
  ["DARTS", "Softmax mixture over 8 ops per edge; w on train, α on val (bilevel); one-step unrolled gradient, finite differences. 2.76% in 4 GPU-days (1st order 3.00% in 1.5). Keep top-2 per node."],
  ["DARTS failure modes", "Collapse to skip connections (fixes: cap skips, early stop, regularize); discretization gap; memory (all ops live); weak ranking (Yu et al. τ ≈ 0). Random search WS: 2.85% vs 2.76%."],
  ["MnasNet reward", "ACC × (LAT/T)^w; soft w = −0.07 both sides; hard 0 below T, −1 above. T = 75 ms, Pixel 1. A1: 75.2% at 78 ms. 2× latency must buy 2^0.07 − 1 ≈ 5% relative accuracy."],
  ["Cheap hardware-aware NAS", "ProxylessNAS: one path in memory, search on ImageNet, expected latency in the loss (≈ 200 GPU-h). FBNet: latency lookup table + Gumbel softmax (≈ 216 GPU-h). OFA: train once, specialize per device (≈ 40 GPU-h each)."],
  ["Compound scaling", "d = α^φ, w = β^φ, r = γ^φ, αβ²γ² ≈ 2 (FLOPs ∝ d·w²·r²). α = 1.2, β = 1.1, γ = 1.15 (product 1.920). B0 77.1% / 0.39 G → B7 84.3% / 37 G / 600 px."],
  ["Activations, not FLOPs", "Acts ∝ d·w·r². Width: acts √s for FLOPs s; resolution, depth: s. Runtime tracks activations (r ≥ 0.99 within a family). dWr: d s^0.1, w s^0.4, r s^0.05 → acts s^0.6. EfficientNet ≈ s^0.85."],
  ["RegNet rule", "u_j = w₀ + wₐ·j; s_j = log(u_j/w₀)/log wₘ; w_j = w₀·wₘ^round(s_j); equal widths = a stage; keep 4 stages. Good nets: ~20 blocks, b = 1, wₘ ≈ 2.5, 224 px."]
];

/* ================= questions ================= */
const QS = [
  { id: "parts", type: "multi", diff: 1,
    stem: "<p>Which of these are the three choices used to describe a NAS method? Select all that apply.</p>",
    options: [
      ["Search space", "Correct. What can be built; it carries most of the human prior."],
      ["Search strategy", "Correct. How the space is explored: RL, evolution, gradient descent, random sampling."],
      ["Performance estimation strategy", "Correct. How a candidate is scored: full training or a cheaper proxy."],
      ["The loss function of the final model", "The task loss is fixed by the problem; it is not one of the three choices."]
    ], correct: [0, 1, 2],
    explain: "<p>The classification follows Elsken, Metzen and Hutter's 2019 survey. Every method in this lesson can be described by its three choices.</p>" },
  { id: "reinforce", type: "single", diff: 1,
    stem: "<p>Why did Zoph and Le train their controller with REINFORCE rather than ordinary backpropagation?</p>",
    options: [
      ["REINFORCE converges faster than backpropagation.", "Policy gradients are usually slower and noisier; speed was not the reason."],
      ["The reward (validation accuracy after training a sampled network) is not a differentiable function of the controller's weights, so only the log-probabilities of the sampled choices can be differentiated.", "Correct. Between the controller and the reward lie discrete sampling and a whole training run."],
      ["The controller was too large to fit in GPU memory for backpropagation.", "It was a small LSTM with 35 units per layer."],
      ["Backpropagation cannot train LSTMs.", "LSTMs are trained with backpropagation through time all the time."]
    ], correct: [1],
    explain: "<p>The update is \\((R - b)\\,\\nabla_\\theta \\log p_\\theta(a)\\): make the sampled choices more likely when the reward beats the baseline (M1).</p>" },
  { id: "cost", type: "numeric", diff: 1,
    stem: "<p>NASNet's search ran on 500 GPUs for 4 days. Second-order DARTS needed 4 GPU-days. How many times more GPU time did NASNet use?</p>",
    answer: 500, tol: 0.5, unit: "×",
    mistakes: { 1333: "That uses first-order DARTS (1.5 GPU-days); the question asks for second order.", 21: "That takes NASNet's footnote at face value (2,000 GPU-hours ≈ 83 GPU-days). 500 GPUs × 4 days is 2,000 GPU-days.", 2000: "That is NASNet's total in GPU-days; divide by DARTS's 4." },
    explain: "<p>500 × 4 = 2,000 GPU-days; 2,000 / 4 = 500×. Weight sharing and continuous relaxation made search affordable on one machine.</p>" },
  { id: "aging", type: "single", diff: 2,
    stem: "<p>Regularized evolution removes the <i>oldest</i> member of the population each cycle, not the worst. What is the main argument for this?</p>",
    options: [
      ["Old networks were trained with an older learning-rate schedule.", "All members are trained the same way."],
      ["Accuracy estimates are noisy; with aging, an architecture survives only if its descendants keep retraining well, so one lucky evaluation cannot dominate the population.", "Correct. The authors call this regularization and found aging beat non-aging evolution in 4 of 5 settings."],
      ["Removing the worst would make the population converge too slowly.", "Removing the worst converges faster, which is part of the danger: toward lucky networks."],
      ["It saves memory because old networks have more parameters.", "Age and size are unrelated."]
    ], correct: [1],
    explain: "<p>The authors present the mechanism as their interpretation, with experiments supporting it.</p>" },
  { id: "bilevel", type: "single", diff: 2,
    stem: "<p>In DARTS, which data updates which parameters, and why?</p>",
    options: [
      ["Weights w and architecture α both on training data, for efficiency.", "Then α acts as extra weights and favours whatever fits the training set best, typically the mixture with the most capacity."],
      ["Weights w on training data; α on validation data, because α plays the role of a hyperparameter that should make the trained network generalize.", "Correct. It is the bilevel problem min_α L_val(w*(α), α)."],
      ["Weights on validation data; α on training data.", "Reversed."],
      ["Both on the test set.", "The test set is never used for any choice."]
    ], correct: [1],
    explain: "<p>Second order differentiates through one simulated weight step; first order treats the current weights as optimal (M2).</p>" },
  { id: "skip", type: "multi", diff: 3,
    stem: "<p>Which are plausible explanations for DARTS's drift toward skip connections? Select all that apply.</p>",
    options: [
      ["A skip connection is useful before any weights have trained, so it wins the early competition for α.", "True. A 3×3 convolution is useless until it has trained."],
      ["As a skip's softmax weight grows, the convolution on the same edge gets less gradient and trains more slowly, which favours the skip further.", "True. A self-reinforcing loop that first-order DARTS ignores."],
      ["Argmax discretization turns an edge that slightly favours the skip into a pure skip.", "True. A cell of 'slightly more skip' edges becomes a cell without convolutions."],
      ["Skip connections have the most parameters, so they fit the validation set best.", "False. Skips have no parameters at all."]
    ], correct: [0, 1, 2],
    explain: "<p>Zela et al. (2020) linked the degenerate cells to sharp curvature of the validation loss in α; fixes include capping skips (P-DARTS), early stopping (DARTS+, DARTS-ES) and stronger regularization.</p>" },
  { id: "kendall", type: "numeric", diff: 2,
    stem: "<p>A supernet ranks five candidates A &gt; B &gt; C &gt; D &gt; E. Training them from scratch gives B &gt; A &gt; C &gt; E &gt; D. What is Kendall's τ between the two rankings? Two decimals.</p>",
    answer: 0.6, tol: 0.005, unit: "",
    mistakes: { 0.8: "That counts concordant pairs over all pairs (8/10). τ subtracts discordant pairs: (8 − 2)/10.", 0.2: "There are 10 pairs, not 30; and τ = (concordant − discordant) / pairs.", 0.4: "Only two pairs disagree: A–B and D–E." },
    explain: "<p>10 pairs, 8 concordant, 2 discordant: τ = (8 − 2)/10 = 0.6. Despite a high τ the supernet's top pick (A) is not the true best (B): τ measures the whole order, search cares about the top.</p>" },
  { id: "mnas", type: "numeric", diff: 2,
    stem: "<p>With MnasNet's soft reward ACC × (LAT/T)<sup>−0.07</sup>, model B is twice as slow as model A. By what relative percentage must B's accuracy exceed A's for equal reward? One decimal.</p>",
    answer: 5.0, tol: 0.1, unit: "%",
    mistakes: { 7: "That reads −0.07 as a 7% penalty. The factor is 2^0.07 = 1.0497.", 4.7: "That is 1 − 2^(−0.07), the reward lost; the required gain is 2^0.07 − 1.", 14: "The exponent applies to the latency ratio 2, not to the latency in ms or a 0.07 per 50% rule." },
    explain: "<p>Equal reward needs A_B/A_A = 2^0.07 ≈ 1.050: about 5.0% relative, e.g. 75% → 78.7% (M3).</p>" },
  { id: "lut", type: "single", diff: 3,
    stem: "<p>FBNet predicts a network's latency as the sum of per-block latencies from a lookup table measured on the phone. In which situation is that prediction most likely to be badly wrong?</p>",
    options: [
      ["When the network has more than 20 layers.", "Depth alone does not break additivity; each layer just adds its entry."],
      ["When the deployment runtime fuses convolution, batch norm and activation into one kernel, or runs the model in INT8 on an NPU, while the table was measured on separate FP32 operators.", "Correct. Fusion and a different precision or processor violate the independence assumption and change every entry."],
      ["When the network uses 5×5 kernels.", "Any kernel size can be measured and stored in the table."],
      ["When two networks have the same FLOPs.", "The table does not use FLOPs at all; that is its advantage."]
    ], correct: [1],
    explain: "<p>Validate a table or predictor on end-to-end measurements of whole networks in the deployment runtime and precision.</p>" },
  { id: "sq", type: "single", diff: 1,
    stem: "<p>Why does EfficientNet's constraint square β and γ but not α?</p>",
    options: [
      ["Width and resolution matter more for accuracy than depth.", "Importance is not the reason; the exponents come from cost."],
      ["FLOPs grow linearly with depth but quadratically with width (C_in·C_out) and resolution (H·W).", "Correct. So αβ²γ² ≈ 2 makes each step of φ roughly double FLOPs."],
      ["The grid search happened to find squared values.", "The grid search found α, β, γ; the squares are in the constraint by construction."],
      ["Depth does not affect FLOPs.", "It does, linearly."]
    ], correct: [1],
    explain: "<p>Per layer, cost is k²·C_in·C_out·H·W.</p>" },
  { id: "flops", type: "numeric", diff: 3,
    stem: "<p>With α = 1.2, β = 1.1, γ = 1.15, by what factor do <b>activations</b> (∝ d·w·r²) grow at φ = 3 compared with B0? One decimal.</p>",
    answer: 5.3, tol: 0.06, unit: "×",
    mistakes: { 7.1: "That is the FLOP factor (αβ²γ²)³ = 7.08; activations grow with w, not w².", 3.1: "That is (αβ²)³, the parameter factor; activations include r².", 3.5: "That is (αβγ)³: resolution enters activations squared." },
    explain: "<p>αβγ² = 1.2 × 1.1 × 1.3225 = 1.746; 1.746³ = 5.32. FLOPs grow 7.08×, so activations grow as about s<sup>0.85</sup>: compound scaling is activation-heavy.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>EfficientNet's implementation rounds channel counts like this. What does <code>round_filters(40, 1.1)</code> return?</p><pre><code>def round_filters(c, width_mult, divisor=8):\n    c *= width_mult\n    new_c = max(divisor, int(c + divisor / 2) // divisor * divisor)\n    if new_c &lt; 0.9 * c:      # do not round down by more than 10%\n        new_c += divisor\n    return int(new_c)</code></pre>",
    options: [
      ["44", "44 is not a multiple of 8; the function rounds to the nearest multiple of the divisor."],
      ["48", "Correct: 40 × 1.1 = 44; int(44 + 4) // 8 × 8 = 48, which is not more than 10% below 44."],
      ["40", "That would be rounding down; 44 is exactly halfway and int(48) // 8 × 8 rounds it up to 48."],
      ["56", "The 10% guard only adds 8 when rounding went down too far."]
    ], correct: [1],
    explain: "<p>Multiples of 8 map onto SIMD vectors and tensor-core tiles. Layer counts are rounded up with <code>ceil</code>.</p>" },
  { id: "regnet", type: "multi", diff: 3,
    stem: "<p>A RegNet has d = 13, w₀ = 24, wₐ = 36.44, wₘ = 2.49. Which statements about its widths are true? Select all that apply.</p>",
    options: [
      ["Block 2 has ideal width u₂ = 24 + 2 × 36.44 = 96.9, and s₂ = log(96.9/24)/log 2.49 = 1.53, which rounds to 2.", "True. So block 2 joins the stage of width 24 × 2.49² = 148.8, rounded to 152."],
      ["The network has four stages, of 24, 56, 152 and 368 channels.", "True. Exponents 0, 1, 2 and 3; widths rounded to multiples of 8."],
      ["Every stage has the same number of blocks.", "False: 1, 1, 4 and 7 blocks. The slope decides how many blocks round to each exponent."],
      ["Stage widths grow by exactly 2 each time.", "False: by wₘ = 2.49 before rounding to multiples of 8."]
    ], correct: [0, 1],
    explain: "<p>This is RegNetX-200MF: about 0.2 G multiply-adds and 2.7 M parameters (M4).</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first arXiv version).</p>",
    items: ["NAS with reinforcement learning (Zoph & Le)", "NASNet: transferable cells", "DARTS: differentiable search", "EfficientNet: compound scaling", "RegNet: designing network design spaces"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>Nov 2016 → Jul 2017 → Jun 2018 → May 2019 → Mar 2020.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare reinforcement-learning NAS, evolutionary NAS, weight-sharing (one-shot) NAS, differentiable NAS (DARTS) and random search. What does each cost, and what can go wrong?",
    model: `<ul>
<li><b>RL (Zoph &amp; Le, NASNet, MnasNet):</b> a controller samples architectures; trained candidates give rewards; REINFORCE or PPO updates the controller. Works with any reward, including measured latency. Very expensive without sharing: about 22,400 GPU-days (Zoph &amp; Le), 2,000 (NASNet). High-variance gradients; needs a baseline.</li>
<li><b>Evolution (AmoebaNet):</b> tournament selection, one mutation, remove the oldest. Simple, parallel, robust to noise thanks to aging; similar total cost (3,150 GPU-days) but good models earlier than RL; both beat random search at that scale.</li>
<li><b>Weight sharing (ENAS, one-shot, Once-for-All):</b> one supernet, candidates inherit weights; under a GPU-day. Scores are biased (interference, unequal path training, fast-learning operations look good); rankings can be near random (Yu et al.: τ ≈ 0 on a small recurrent space).</li>
<li><b>DARTS:</b> softmax over operations per edge, α by gradient descent on validation loss, argmax at the end. 1.5–4 GPU-days. Memory-hungry (all operations live), discretization gap, collapse to skip connections, sensitive to seeds.</li>
<li><b>Random search:</b> trivial, parallel, unbiased. In a good space with a strong recipe it is competitive: 2.85% against DARTS's 2.76% (Li &amp; Talwalkar). Hopeless in a free space.</li>
</ul>
<p><b>Across all:</b> the space carries most of the prior; proxies must rank correctly; retrain finalists; compare against random search with the same space, recipe, budget and seeds.</p>`,
    must: ["Mechanism of each", "Relative cost with rough numbers", "Main failure mode of each"],
    nice: ["Random-search baseline numbers", "Aging as noise robustness"],
    senior: ["Search space and recipe as confounders", "Ranking correlation as the key property of a proxy"],
    flags: ["Claims DARTS is strictly better than everything", "Ignores evaluation cost", "Thinks weight-sharing scores are unbiased"],
    follow: ["How would you check a supernet's ranking?", "Why does DARTS collapse to skip connections?", "When would you still use RL rather than DARTS?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive EfficientNet's compound scaling constraint and use it: you have B0 (0.39 G FLOPs) and a budget of 3 G FLOPs. Which φ do you pick, how big is the network, and what happens to activations and training memory?",
    model: `<p><b>Cost model:</b> a convolution costs k²·C_in·C_out·H·W; scaling depth by d, width by w and resolution by r gives FLOPs ∝ d·w²·r². Activations (conv outputs) ∝ d·w·r²; parameters ∝ d·w².</p>
<p><b>Rule:</b> d = α^φ, w = β^φ, r = γ^φ with αβ²γ² ≈ 2, so FLOPs ≈ 2^φ. A grid search at φ = 1 on B0 found α = 1.2, β = 1.1, γ = 1.15 (product 1.920); then φ is raised with the constants frozen.</p>
<p><b>Budget:</b> 0.39 × 1.920^φ ≤ 3 → φ ≤ ln(7.69)/ln(1.920) = 3.13. Take φ = 3: FLOPs × 7.08 ≈ 2.76 G; depth × 1.73, width × 1.33, resolution × 1.52 (about 341 px).</p>
<p><b>Activations:</b> × (αβγ²)³ = 1.746³ = 5.3, i.e. about s^0.85 for FLOP factor s. Training memory per image grows by roughly the same factor, so the batch per GPU shrinks about 5×. Resolution carries most of it.</p>
<p><b>Practice:</b> round widths to multiples of 8 and depths up, and check real FLOPs afterwards (the released B3 used 1.2/1.4/300 px instead of 1.33/1.73/341); retune regularization (EfficientNet raised dropout from 0.2 to 0.5); measure on the target; consider capping resolution (ResNet-RS, EfficientNetV2) or scaling mostly by width (dWr, activations s^0.6) if GPU speed matters.</p>`,
    must: ["FLOPs ∝ d·w²·r² with the reason", "αβ²γ² ≈ 2 and its meaning", "Correct φ for the budget"],
    nice: ["Resulting multipliers and resolution", "Activation growth computed"],
    senior: ["Activations/memory vs FLOPs argument", "Resolution-heavy critique and alternatives (dWr, capped resolution)"],
    flags: ["Treats FLOPs as linear in width", "Ignores resolution", "Assumes FLOPs equal latency"],
    follow: ["Why not scale only depth?", "How would you pick α, β, γ for a detector?", "What would you change for GPU serving?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Your company will ship a vision model on a new custom NPU in millions of devices, and a cheaper NPU next year. Would you run NAS? Describe how you would set it up, or what you would do instead.",
    model: `<p><b>Decide with a baseline.</b> Benchmark existing families (MobileNetV3/V4, EfficientNet-Lite, RegNet at small sizes) on the NPU in INT8 with the vendor runtime. That gives the number to beat and shows which operators run natively. With millions of devices on fixed hardware and a second chip coming, a search can pay off, and a once-for-all supernet amortizes it across both chips.</p>
<p><b>Setup:</b></p>
<ul>
<li><b>Space:</b> only operators the NPU runs natively (no fallback to CPU), widths in its preferred multiples, resolutions the camera pipeline supports; choices of kernel, expansion, depth, width, SE or not, activation.</li>
<li><b>Cost model:</b> per-block latency table or a learned predictor from on-device INT8 measurements; validate on a few dozen whole networks end to end; include memory limits.</li>
<li><b>Strategy:</b> train one supernet on the real task (progressive shrinking), then evolutionary search per chip with an accuracy predictor and the chip's latency model; soft or hard latency constraint by product requirement.</li>
<li><b>Proxy check:</b> Kendall τ between inherited-weight accuracy and from-scratch accuracy on ~20 sampled sub-networks.</li>
<li><b>Finalists:</b> retrain or fine-tune the top few with the full recipe and quantization-aware training; compare against random sub-networks and the baselines with the same recipe and several seeds.</li>
<li><b>Ship:</b> on-device latency at realistic temperatures and concurrency, accuracy per class and slice, monitoring.</li>
</ul>
<p><b>Cost control:</b> budget GPU-days explicitly; next year's chip needs only a new latency table and a search of tens of GPU-hours.</p>`,
    must: ["Baselines of existing families first", "Hardware-specific latency model in the loop", "Retraining or validating finalists fairly"],
    nice: ["Operator support and quantization in the search", "Once-for-all to cover the second chip"],
    senior: ["Cost–benefit reasoning at fleet scale", "Proxy ranking check with τ"],
    flags: ["Searches on FLOPs only", "No baseline comparison", "Ignores INT8 deployment"],
    follow: ["How would you build and validate the latency predictor?", "What if the vendor runtime changes its fusion rules?", "How do you avoid overfitting the search to the validation set?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A one-shot NAS run found an architecture that scored best in the supernet, but trained from scratch it is worse than a hand-designed baseline of the same latency. What could have gone wrong, and what do you do next?",
    model: `<ul>
<li><b>Ranking mismatch:</b> inherited weights are a biased proxy. Measure Kendall τ between supernet scores and from-scratch accuracy on 10–20 sampled architectures; τ near 0 means the supernet's pick was essentially random.</li>
<li><b>Unfair supernet training:</b> some paths sampled more often, or parameter-free operations favoured because they learn fast; small sub-networks interfering with large ones.</li>
<li><b>Proxy mismatch:</b> searched on a smaller dataset, lower resolution, shorter schedule, or FLOPs instead of measured latency.</li>
<li><b>Recipe mismatch:</b> the baseline had a tuned recipe; the new architecture got defaults. Give both the same tuning budget.</li>
<li><b>Selection noise:</b> picking the max of thousands of noisy scores on a small validation set selects luck; noise of 0.1–0.2 points is the same size as real gaps.</li>
<li><b>Discretization (DARTS-like):</b> the mixture differs from the argmax network; collapse to skip connections.</li>
</ul>
<p><b>Next:</b> retrain the top 5–10 instead of the top 1 (a weak proxy is still a good filter); compare with random samples from the space; fix supernet sampling (uniform paths, progressive shrinking); align the proxy with deployment (task data, resolution, latency table); report several seeds.</p>`,
    must: ["Supernet ranking bias", "Proxy mismatch", "Fair training comparison"],
    nice: ["Measuring τ", "Selection noise on the validation set"],
    senior: ["Retrain top-k with a reason", "Supernet sampling fairness or progressive shrinking"],
    flags: ["Concludes NAS never works", "Only suggests searching longer"],
    follow: ["How many from-scratch trainings do you need to estimate τ?", "Why does retraining the top 5 help so much?", "What is progressive shrinking?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "EfficientNet's paper reports B5 at 83.6% top-1 (9.9 G FLOPs), well above what RegNet's paper reports for RegNetY-8.0GF (8.0 G FLOPs). Yet RegNet's paper reports RegNetY-8.0GF as more accurate than B5 and 4.5 times faster. Reconcile the two and say what you would conclude for a GPU deployment.",
    model: `<p><b>Different training.</b> EfficientNet's 83.6% for B5 uses its own recipe (AutoAugment, stochastic depth, dropout 0.4, 456 px, long training). RegNet's paper retrained both with the same 100-epoch recipe without those extras: RegNetY-8.0GF 20.1% error against B5's 21.5%. Each paper's numbers are right for its recipe; the comparison with equal training is the fair one for the architecture.</p>
<p><b>Different cost measures.</b> The FLOPs are similar (9.9 G against 8.0 G), but B5 runs at 456 px with depthwise layers and expanded tensors: many activations, memory-bound layers. RegNet stays at 224 px and spends its budget on width, so arithmetic per value moved is high. Dollár et al. showed GPU runtime follows activations, not FLOPs (r ≥ 0.99 within a family). Hence 113 ms against 504 ms.</p>
<p><b>Caveats.</b> One timing setup, one GPU type; at the smallest size B0 beat RegNetY-400MF; mobile CPUs reward depthwise layers more than GPUs do.</p>
<p><b>Conclusion for GPU serving:</b> compare candidates under one recipe, measure throughput at the serving batch size and precision, and prefer width-scaled families (RegNet, ResNet-RS, EfficientNetV2 with fused early stages) unless measurements say otherwise.</p>`,
    must: ["Recipe difference identified", "FLOPs vs activations/memory-bound explanation", "Uses the equal-training numbers"],
    nice: ["Resolution as the driver of activations", "Mentions Dollár et al.'s correlation"],
    senior: ["Notes the reversal at small sizes and hardware dependence", "Proposes a controlled measurement"],
    flags: ["Declares one paper wrong", "Uses FLOPs as the speed measure"],
    follow: ["Why do depthwise layers suit phone CPUs better than GPUs?", "How would EfficientNetV2 change this comparison?", "What would you measure first?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l03",
  setup() {
    Srch.init(); Wsr.init(); Cs.init(); Rgw.init();
    Course.onTheme(() => { Srch.render(); Wsr.render(); Cs.render(); Rgw.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
