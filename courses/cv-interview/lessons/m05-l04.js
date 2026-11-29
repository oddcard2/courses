/* Lesson 5.4 · Model compression */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }

/* ================= pruning lab ================= */
const Pr = (function () {
  const H = 24, KEYS = ["W1", "b1", "W2", "b2", "W3", "b3"], LEVELS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95];
  function moons(n, seed) {
    const R = mulberry32(seed), g = gaussFrom(R), P = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, a = Math.PI * R(); let x, y;
      if (c === 0) { x = Math.cos(a); y = Math.sin(a); } else { x = 1 - Math.cos(a); y = 0.5 - Math.sin(a); }
      P.push([(x - 0.5) * 1.6 + g() * 0.2, (y - 0.25) * 1.6 + g() * 0.2, c]);
    }
    return P;
  }
  const TR = moons(200, 1), TE = moons(600, 2);
  function initNet() {
    const g = gaussFrom(mulberry32(3));
    return { W1: new Float64Array(H * 2).map(() => g() * 0.9), b1: new Float64Array(H), W2: new Float64Array(H * H).map(() => g() / Math.sqrt(H)), b2: new Float64Array(H), W3: new Float64Array(H).map(() => g() / Math.sqrt(H)), b3: new Float64Array(1) };
  }
  const clone = n => { const c = {}; KEYS.forEach(k => { c[k] = Float64Array.from(n[k]); }); return c; };
  const h1 = new Float64Array(H), h2 = new Float64Array(H), d1 = new Float64Array(H), d2 = new Float64Array(H);
  function out(n, x, y) {
    for (let i = 0; i < H; i++) h1[i] = Math.tanh(n.b1[i] + n.W1[2 * i] * x + n.W1[2 * i + 1] * y);
    for (let i = 0; i < H; i++) { let s = n.b2[i]; for (let j = 0; j < H; j++) s += n.W2[i * H + j] * h1[j]; h2[i] = Math.tanh(s); }
    let o = n.b3[0]; for (let j = 0; j < H; j++) o += n.W3[j] * h2[j]; return o;
  }
  function makeTrainer(n, lr, mask) {
    const st = {}; KEYS.forEach(k => { st[k] = { m: new Float64Array(n[k].length), v: new Float64Array(n[k].length) }; });
    let t = 0;
    return function step() {
      const G = {}; KEYS.forEach(k => { G[k] = new Float64Array(n[k].length); });
      for (const [x, y, c] of TR) {
        const o = out(n, x, y), p = 1 / (1 + Math.exp(-o)), d = (p - c) / TR.length;
        G.b3[0] += d;
        for (let j = 0; j < H; j++) { G.W3[j] += d * h2[j]; d2[j] = d * n.W3[j] * (1 - h2[j] * h2[j]); }
        d1.fill(0);
        for (let i = 0; i < H; i++) { G.b2[i] += d2[i]; for (let j = 0; j < H; j++) { G.W2[i * H + j] += d2[i] * h1[j]; d1[j] += d2[i] * n.W2[i * H + j]; } }
        for (let j = 0; j < H; j++) { const dd = d1[j] * (1 - h1[j] * h1[j]); G.b1[j] += dd; G.W1[2 * j] += dd * x; G.W1[2 * j + 1] += dd * y; }
      }
      t++;
      KEYS.forEach(k => {
        const a = n[k], g = G[k], m = st[k].m, v = st[k].v, mk = mask && mask[k];
        for (let i = 0; i < a.length; i++) {
          if (mk && !mk[i]) { a[i] = 0; continue; }
          m[i] = 0.9 * m[i] + 0.1 * g[i]; v[i] = 0.999 * v[i] + 0.001 * g[i] * g[i];
          a[i] -= lr * (m[i] / (1 - Math.pow(0.9, t))) / (Math.sqrt(v[i] / (1 - Math.pow(0.999, t))) + 1e-8);
        }
      });
    };
  }
  function acc(n, P) { let c = 0; for (const [x, y, l] of P) if ((out(n, x, y) > 0) === (l === 1)) c++; return c / P.length; }
  function prune(n, s, mode) {
    const c = clone(n), mask = {}; KEYS.forEach(k => { mask[k] = new Uint8Array(c[k].length).fill(1); });
    if (s <= 0) return { c, mask };
    if (mode === 0) {
      const all = []; ["W1", "W2", "W3"].forEach(k => c[k].forEach(v => all.push(Math.abs(v))));
      all.sort((a, b) => a - b); const kCut = Math.floor(s * all.length); const th = all[Math.min(kCut, all.length - 1)];
      let removed = 0;
      ["W1", "W2", "W3"].forEach(k => c[k].forEach((v, i) => { if (Math.abs(v) < th && removed < kCut) { c[k][i] = 0; mask[k][i] = 0; removed++; } }));
    } else {
      const sc = [];
      for (let j = 0; j < H; j++) { let a = Math.abs(c.W1[2 * j]) + Math.abs(c.W1[2 * j + 1]); for (let i = 0; i < H; i++) a += Math.abs(c.W2[i * H + j]); sc.push([a, 1, j]); }
      for (let i = 0; i < H; i++) { let a = Math.abs(c.W3[i]); for (let j = 0; j < H; j++) a += Math.abs(c.W2[i * H + j]); sc.push([a, 2, i]); }
      sc.sort((a, b) => a[0] - b[0]);
      const kCut = Math.round(s * sc.length);
      for (let q = 0; q < kCut; q++) {
        const [, L, j] = sc[q];
        if (L === 1) { [2 * j, 2 * j + 1].forEach(i => { c.W1[i] = 0; mask.W1[i] = 0; }); c.b1[j] = 0; mask.b1[j] = 0; for (let i = 0; i < H; i++) { c.W2[i * H + j] = 0; mask.W2[i * H + j] = 0; } }
        else { for (let jj = 0; jj < H; jj++) { c.W2[j * H + jj] = 0; mask.W2[j * H + jj] = 0; } c.b2[j] = 0; mask.b2[j] = 0; c.W3[j] = 0; mask.W3[j] = 0; }
      }
    }
    return { c, mask };
  }
  let net = null, status = "training", trainStep = 0, rafId = 0, mode = 0;
  const cache = {};    /* `${mode}|${s}|${ft}` -> {net, acc} */
  const curves = [{ raw: [], ft: [] }, { raw: [], ft: [] }];
  let jobs = [];
  function result(md, s, ft) {
    const key = `${md}|${s}|${ft}`;
    if (!cache[key]) {
      const { c, mask } = prune(net, s / 100, md);
      if (ft && s > 0) { const step = makeTrainer(c, 0.005, mask); for (let i = 0; i < 150; i++) step(); }
      cache[key] = { net: c, acc: acc(c, TE), nz: ["W1", "W2", "W3"].reduce((a, k) => a + c[k].reduce((b, v) => b + (v !== 0 ? 1 : 0), 0), 0) };
    }
    return cache[key];
  }
  function pump() {
    const t0 = performance.now();
    if (status === "training") {
      const step = pump.trainer;
      while (performance.now() - t0 < 14 && trainStep < 2500) { step(); trainStep++; }
      if (trainStep >= 2500) {
        status = "ready";
        [0, 1].forEach(md => LEVELS.forEach(s => jobs.push([md, s])));
      }
      render();
    } else if (jobs.length) {
      while (jobs.length && performance.now() - t0 < 14) {
        const [md, s] = jobs.shift();
        curves[md].raw.push([s, result(md, s, false).acc]);
        curves[md].ft.push([s, result(md, s, true).acc]);
      }
      render();
    }
    if (status === "training" || jobs.length) rafId = requestAnimationFrame(pump);
  }
  function render() {
    const s = +$("#prS").value, ft = $("#prF").checked;
    $("#prSOut").textContent = s + "%";
    const svg = $("#svgPrA"); svg.innerHTML = "";
    const x0 = 20, x1 = 320, y0 = 10, y1 = 260, xa = -1.9, xb = 2.1, ya = -1.8, yb = 1.9;
    const SX = x => x0 + (x - xa) / (xb - xa) * (x1 - x0), SY = y => y1 - (y - ya) / (yb - ya) * (y1 - y0);
    let n = net, info = null;
    if (status === "ready") { info = result(mode, s, ft); n = info.net; }
    const cols = 50, rows = 42, gr = svgEl("g", { opacity: 0.16 }, svg);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = xa + (i + 0.5) / cols * (xb - xa), y = yb - (j + 0.5) / rows * (yb - ya), o = out(n, x, y);
      svgEl("rect", { x: x0 + i * (x1 - x0) / cols, y: y0 + j * (y1 - y0) / rows, width: (x1 - x0) / cols + 0.6, height: (y1 - y0) / rows + 0.6, fill: o > 0 ? css("--hot") : css("--accent") }, gr);
    }
    TE.slice(0, 300).forEach(([x, y, c]) => { if (x > xa && x < xb && y > ya && y < yb) svgEl("circle", { cx: SX(x), cy: SY(y), r: 2.2, fill: c ? css("--hot") : css("--accent") }, svg); });
    svgEl("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: "none", stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: 282 }, status === "training" ? `training… step ${trainStep} of 2,500` : `${mode ? "structured" : "unstructured"} · ${s}% · ${ft ? "fine-tuned" : "no fine-tuning"}`);
    /* curves */
    const s2 = $("#svgPrB"); s2.innerHTML = "";
    const X0 = 44, X1 = 320, Y0 = 12, Y1 = 240, X = v => X0 + v / 100 * (X1 - X0), Y = a => Y1 - (a - 0.4) / 0.6 * (Y1 - Y0);
    [0.4, 0.6, 0.8, 1].forEach(v => { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X0 - 5, y: Y(v) + 4, "text-anchor": "end" }, (v * 100) + "%"); });
    [0, 25, 50, 75, 100].forEach(v => txt(s2, { x: X(v), y: Y1 + 15, "text-anchor": v === 100 ? "end" : "middle" }, v + "%"));
    txt(s2, { x: X1, y: Y1 + 31, "text-anchor": "end" }, "sparsity →");
    txt(s2, { x: 10, y: (Y0 + Y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(Y0 + Y1) / 2})` }, "test accuracy");
    const C = curves[mode];
    [[C.raw, "--muted", "4 3"], [C.ft, "--accent", ""]].forEach(([pts, col, dash]) => {
      if (pts.length < 2) return;
      let d = ""; pts.forEach(([sv, a], i) => { d += (i ? "L" : "M") + X(sv).toFixed(1) + " " + Y(a).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": 2, "stroke-dasharray": dash }, s2);
    });
    svgEl("line", { x1: X(s), y1: Y0, x2: X(s), y2: Y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 3" }, s2);
    if (info) svgEl("circle", { cx: X(s), cy: Y(Math.max(0.4, info.acc)), r: 5, fill: css("--hot") }, s2);
    svgEl("line", { x1: X0, y1: 282, x2: X0 + 18, y2: 282, stroke: css("--accent"), "stroke-width": 2 }, s2); txt(s2, { x: X0 + 24, y: 286 }, "fine-tuned");
    svgEl("line", { x1: X0 + 110, y1: 282, x2: X0 + 128, y2: 282, stroke: css("--muted"), "stroke-width": 2, "stroke-dasharray": "4 3" }, s2); txt(s2, { x: X0 + 134, y: 286 }, "no fine-tuning");
    if (status !== "ready" || jobs.length) txt(s2, { x: X1, y: Y0 + 12, "text-anchor": "end" }, status === "training" ? "waiting for training" : "computing curves…");
    const dense = status === "ready" ? result(mode, 0, false).acc : acc(net, TE);
    $("#prRes").innerHTML = resCells([
      ["Dense network", (100 * dense).toFixed(1) + "%", "test accuracy, 648 weights"],
      ["Pruned", info ? (100 * info.acc).toFixed(1) + "%" : "—", info ? `${info.nz} of 648 weights remain` : "available after training"],
      ["Speed-up on dense hardware", mode ? (info ? `≈ ${(648 / Math.max(1, info.nz)).toFixed(1)}×` : "—") : "≈ 1×", mode ? "a smaller dense network: fewer FLOPs everywhere" : "random zeros: needs sparse kernels or 2:4 hardware"]
    ]);
  }
  function init() {
    net = initNet(); pump.trainer = makeTrainer(net, 0.01, null);
    segInit("prM", mode, v => { mode = v; render(); });
    $("#prS").addEventListener("input", render); $("#prF").addEventListener("change", render);
    render(); rafId = requestAnimationFrame(pump);
    Course.onCleanup(() => cancelAnimationFrame(rafId));
  }
  return { init, render };
})();

/* ================= quantization playground ================= */
const Qz = (function () {
  const C = 16, N = 256;
  let gran = 0, sch = 0, rng = 0, wmode = 1;
  function weights(m) {
    const R = mulberry32(42 + m), g = gaussFrom(R), W = [];
    for (let c = 0; c < C; c++) {
      const sc = m === 1 ? 0.002 * Math.pow(50, R()) : 0.05 * (0.8 + 0.4 * R());
      const row = new Float64Array(N); for (let i = 0; i < N; i++) row[i] = g() * sc;
      W.push(row);
    }
    if (m === 2) for (let k = 0; k < 4; k++) { const c = Math.floor(R() * C), i = Math.floor(R() * N); W[c][i] = (R() < 0.5 ? -1 : 1) * 0.05 * (8 + 4 * R()); }
    if (m === 3) W.forEach(row => { for (let i = 0; i < N; i++) row[i] = Math.max(0, row[i] + 0.01); });
    return W;
  }
  const WS = [0, 1, 2, 3].map(weights);
  function qGroup(vals, b, sym, method) {
    const sorted = Float64Array.from(vals).sort();
    const pct = p => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
    const absSorted = Float64Array.from(vals, Math.abs).sort();
    const quant = (lo, hi) => {
      if (sym) { const a = Math.max(Math.abs(lo), Math.abs(hi)) || 1e-12, qm = Math.pow(2, b - 1) - 1, S = a / qm; return { S, Z: 0, qmin: -qm, qmax: qm }; }
      lo = Math.min(lo, 0); hi = Math.max(hi, 0); const S = (hi - lo) / (Math.pow(2, b) - 1) || 1e-12; return { S, Z: Math.round(-lo / S), qmin: 0, qmax: Math.pow(2, b) - 1 };
    };
    const apply = (P) => Float64Array.from(vals, v => P.S * (Math.min(P.qmax, Math.max(P.qmin, Math.round(v / P.S) + P.Z)) - P.Z));
    const mse = (P) => { const r = apply(P); let e = 0; for (let i = 0; i < vals.length; i++) e += (vals[i] - r[i]) ** 2; return e; };
    let P;
    if (method === 0) P = sym ? quant(-absSorted[absSorted.length - 1], absSorted[absSorted.length - 1]) : quant(sorted[0], sorted[sorted.length - 1]);
    else if (method === 1) { const a = absSorted[Math.round(0.999 * (absSorted.length - 1))]; P = sym ? quant(-a, a) : quant(pct(0.0005), pct(0.9995)); }
    else {
      let best = null;
      for (let k = 1; k <= 60; k++) {
        const f = k / 60, Pk = sym ? quant(-f * absSorted[absSorted.length - 1], f * absSorted[absSorted.length - 1]) : quant(f * sorted[0], f * sorted[sorted.length - 1]);
        const e = mse(Pk); if (!best || e < best.e) best = { e, P: Pk };
      }
      P = best.P;
    }
    return { P, rec: apply(P) };
  }
  function render() {
    const b = +$("#qzB").value; $("#qzBOut").textContent = b;
    const W = WS[wmode], sym = sch === 0;
    let recs, Ps;
    if (gran === 0) {
      const flat = new Float64Array(C * N); W.forEach((r, c) => flat.set(r, c * N));
      const q = qGroup(flat, b, sym, rng); recs = W.map((_, c) => q.rec.subarray(c * N, (c + 1) * N)); Ps = W.map(() => q.P);
    } else { const qs = W.map(r => qGroup(r, b, sym, rng)); recs = qs.map(q => q.rec); Ps = qs.map(q => q.P); }
    const sq = W.map((r, c) => { let s = 0, e = 0; for (let i = 0; i < N; i++) { s += r[i] * r[i]; e += (r[i] - recs[c][i]) ** 2; } return { s, e, db: e > 0 ? 10 * Math.log10(s / e) : 99 }; });
    const S = sq.reduce((a, v) => a + v.s, 0), E = sq.reduce((a, v) => a + v.e, 0), tot = E > 0 ? 10 * Math.log10(S / E) : 99;
    /* output error of y = W x */
    const R = mulberry32(7), g = gaussFrom(R); let ny = 0, ne = 0;
    for (let t = 0; t < 24; t++) { const x = Array.from({ length: N }, g); W.forEach((r, c) => { let y = 0, yq = 0; for (let i = 0; i < N; i++) { y += r[i] * x[i]; yq += recs[c][i] * x[i]; } ny += y * y; ne += (y - yq) ** 2; }); }
    const outErr = Math.sqrt(ne / ny);
    /* draw */
    const svg = $("#svgQz"); svg.innerHTML = "";
    const rms = W.map(r => Math.sqrt(r.reduce((a, v) => a + v * v, 0) / N));
    const ci = rms.indexOf(Math.min(...rms)), row = W[ci], P = Ps[ci];
    const lo = Math.min(...row), hi = Math.max(...row), pad = (hi - lo) * 0.08, A = lo - pad, B = hi + pad;
    const x0 = 20, x1 = 320, y0 = 30, y1 = 230, X = v => x0 + (v - A) / (B - A) * (x1 - x0);
    const bins = 40, hist = new Array(bins).fill(0); row.forEach(v => { hist[Math.min(bins - 1, Math.floor((v - A) / (B - A) * bins))]++; });
    const hmax = Math.max(...hist);
    hist.forEach((h, i) => svgEl("rect", { x: x0 + i * (x1 - x0) / bins, y: y1 - h / hmax * (y1 - y0 - 30), width: (x1 - x0) / bins - 1, height: h / hmax * (y1 - y0 - 30), fill: css("--accent"), "fill-opacity": 0.6 }, svg));
    let nLev = 0;
    for (let q = P.qmin; q <= P.qmax; q++) { const v = P.S * (q - P.Z); if (v < A || v > B) continue; nLev++; if (nLev > 300) break; svgEl("line", { x1: X(v), y1: y1, x2: X(v), y2: y1 + 8, stroke: css("--hot"), "stroke-width": nLev > 120 ? 0.4 : 1 }, svg); }
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: 16, class: "ks-t" }, `Channel ${ci + 1} (smallest weights)`);
    txt(svg, { x: x0, y: y1 + 24 }, `${nLev} quantization levels fall inside this channel's range`);
    txt(svg, { x: x0, y: y1 + 40 }, `channel SQNR ${sq[ci].db > 90 ? "∞" : sq[ci].db.toFixed(1) + " dB"}`);
    /* per-channel sqnr */
    const X0 = 380, X1 = 664, Yt = 30, Yb = 230, top = 60, bw = (X1 - X0) / C, Yq = d => Yb - Math.max(0, Math.min(top, d)) / top * (Yb - Yt);
    [0, 20, 40, 60].forEach(v => { svgEl("line", { x1: X0, y1: Yq(v), x2: X1, y2: Yq(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 5, y: Yq(v) + 4, "text-anchor": "end" }, v + " dB"); });
    sq.forEach((v, c) => {
      svgEl("rect", { x: X0 + c * bw + 2, y: Yq(v.db), width: bw - 4, height: Yb - Yq(v.db), rx: 2, fill: css(v.db < 20 ? "--bad" : v.db < 35 ? "--hot" : "--good"), "fill-opacity": c === ci ? 1 : 0.75 }, svg);
      if (c % 3 === 0) txt(svg, { x: X0 + c * bw + bw / 2, y: Yb + 14, "text-anchor": "middle" }, String(c + 1));
    });
    txt(svg, { x: X0, y: 16, class: "ks-t" }, "SQNR per output channel");
    txt(svg, { x: X1, y: Yb + 30, "text-anchor": "end" }, "channel");
    $("#qzRes").innerHTML = resCells([
      ["Overall SQNR", tot > 90 ? "∞" : tot.toFixed(1) + " dB", `≈ 6.02·b + c: ${b} bits`],
      ["Worst channel", Math.min(...sq.map(v => v.db)).toFixed(1) + " dB", gran === 0 && wmode === 1 ? "one scale for all channels starves the small ones" : "lowest per-channel SQNR"],
      ["Output error ‖Δy‖/‖y‖", (100 * outErr).toFixed(2) + "%", "y = Wx, random inputs"],
      ["Size vs FP32", (32 / b).toFixed(1) + "× smaller", `${b}-bit weights plus ${gran ? C : 1} scale${gran ? "s" : ""}`]
    ]);
  }
  function init() {
    segInit("qzG", gran, v => { gran = v; render(); });
    segInit("qzZ", sch, v => { sch = v; render(); });
    segInit("qzC", rng, v => { rng = v; render(); });
    segInit("qzW", wmode, v => { wmode = v; render(); });
    $("#qzB").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= distillation temperature ================= */
const Kd = (function () {
  const EX = [
    { cls: ["tabby cat", "tiger cat", "Egyptian cat", "lynx", "Persian cat", "fox", "dog", "car", "truck", "airplane"], z: [9, 7.6, 6.9, 4.8, 4.2, 2.6, 2.2, -1.5, -2, -2.4] },
    { cls: ["7", "1", "9", "2", "4", "3", "5", "8", "0", "6"], z: [10, 6.2, 5.1, 3.9, 2.3, 1.5, 0.4, 0.2, -0.8, -1.6] }
  ];
  const TS = [1, 2, 4, 8, 16, 32];
  let ex = 0;
  const soft = (z, T) => { const m = Math.max(...z), e = z.map(v => Math.exp((v - m) / T)), s = e.reduce((a, b) => a + b); return e.map(v => v / s); };
  function render() {
    const T = TS[+$("#kdT").value]; $("#kdTOut").textContent = T;
    const E = EX[ex], p = soft(E.z, T), p1 = soft(E.z, 1);
    const svg = $("#svgKd"); svg.innerHTML = "";
    const x0 = 40, x1 = 664, y0 = 16, y1 = 190, bw = (x1 - x0) / p.length, Y = v => y1 - v * (y1 - y0);
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v.toFixed(1)); });
    p.forEach((v, i) => {
      const x = x0 + i * bw + bw * 0.18, w = bw * 0.64;
      svgEl("rect", { x: x - 3, y: Y(p1[i]), width: w + 6, height: y1 - Y(p1[i]), fill: "none", stroke: css("--muted"), "stroke-dasharray": "3 2" }, svg);
      svgEl("rect", { x, y: Y(v), width: w, height: y1 - Y(v), rx: 2, fill: css(i === 0 ? "--hot" : "--accent"), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: x + w / 2, y: Y(v) - 4, "text-anchor": "middle" }, v >= 0.01 ? v.toFixed(2) : v.toExponential(0));
      txt(svg, { x: x + w / 2, y: y1 + 15, "text-anchor": "middle" }, E.cls[i].length > 7 ? E.cls[i].split(" ")[0] : E.cls[i]);
    });
    txt(svg, { x: x0, y: 236 }, `bars: softmax(z / ${T}) · dashed outlines: T = 1`);
    const H = -p.reduce((a, v) => a + (v > 0 ? v * Math.log2(v) : 0), 0);
    /* student logits: teacher + 1 on the top class */
    const zs = E.z.slice(); zs[0] += 1; const q = soft(zs, T);
    const g = Math.sqrt(q.reduce((a, v, i) => a + ((v - p[i]) / T) ** 2, 0));
    $("#kdRes").innerHTML = resCells([
      ["Top-class probability", p[0].toFixed(3), `${(100 * (1 - p[0])).toFixed(1)}% of the mass on other classes`],
      ["Entropy", H.toFixed(2) + " bits", `maximum for 10 classes: ${Math.log2(10).toFixed(2)}`],
      ["Soft-loss gradient", g.toExponential(2), `× T² = ${(g * T * T).toExponential(2)}: comparable across temperatures`]
    ]);
  }
  function init() { segInit("kdE", ex, v => { ex = v; render(); }); $("#kdT").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Unstructured vs structured", "Unstructured: individual weights, high sparsity, little speed-up on dense hardware. Structured: whole channels/filters, smaller dense model, real speed-up."],
  ["2:4 sparsity", "2 of every 4 consecutive weights are zero; Ampere+ sparse tensor cores give up to 2× math throughput."],
  ["Deep Compression", "Prune (9–13×) → trained 5-bit weight sharing → Huffman. AlexNet 240 → 6.9 MB, VGG-16 552 → 11.3 MB."],
  ["Lottery tickets / rethinking", "Sparse subnetworks train well from original init; structured-pruned architectures often train as well from scratch."],
  ["Affine quantization", "r = S(q − Z); S = (max − min)/(2^b − 1), Z = round(−min/S). Real 0 is exact."],
  ["Error per bit", "Rounding noise variance S²/12; each bit ≈ +6 dB SQNR."],
  ["Per-channel scales", "Needed after BN folding: per-tensor PTQ gave MobileNet-v1 0.1% top-1; per-channel 70.3% (float 70.9%)."],
  ["PTQ vs QAT", "PTQ: calibrate ranges on a few hundred images, no training. QAT: fake-quant + straight-through estimator during fine-tuning; needed for hard cases and < 8 bits."],
  ["Integer matmul", "q₃ = Z₃ + M Σ(q₁ − Z₁)(q₂ − Z₂), M = S₁S₂/S₃ = M₀·2⁻ⁿ; INT32 accumulation."],
  ["BN folding", "w′ = γw/√(σ² + ε), b′ = β + γ(b − μ)/√(σ² + ε)."],
  ["Distillation loss", "(1 − λ)·CE(y, softmax(z)) + λ·T²·KL(softmax(v/T) ‖ softmax(z/T))."],
  ["Why T²", "Soft-loss gradient ∝ 1/T²; high-T limit = logit matching."]
];

/* ================= questions ================= */
const QS = [
  { id: "speed", type: "single", diff: 1,
    stem: "<p>You prune 80% of a CNN's weights by magnitude (unstructured) and fine-tune. Accuracy is unchanged. On a standard GPU with dense kernels, how much faster is inference?</p>",
    options: [
      ["About 5×", "The zeros are scattered; dense kernels still multiply them."],
      ["About the same, unless the runtime uses sparse kernels or the sparsity matches hardware patterns such as 2:4", "Correct."],
      ["Slower, always", "Not necessarily slower; just not faster."],
      ["About 2×", "Only with 2:4 sparsity on supporting hardware."]
    ], correct: [1],
    explain: "Structured pruning (removing channels) gives a smaller dense network that is faster everywhere." },
  { id: "24", type: "single", diff: 2,
    stem: "<p>What is 2:4 semi-structured sparsity?</p>",
    options: [
      ["Pruning 2 of every 4 layers", "It works within weight tensors."],
      ["In every group of 4 consecutive weights, at most 2 are non-zero; NVIDIA Ampere and later GPUs skip the zeros in hardware for up to 2× math throughput.", "Correct."],
      ["Keeping 24% of weights", "It is 50% sparsity."],
      ["Quantizing to 2 or 4 bits", "That is low-bit quantization."]
    ], correct: [1],
    explain: "The fixed pattern lets hardware store compact indices and use dense-like compute; accuracy is usually recovered by fine-tuning." },
  { id: "zp", type: "numeric", diff: 2,
    stem: "<p>Activations range over [−1, 3]. With 8-bit asymmetric quantization (integers 0…255), what is the zero-point Z?</p>",
    answer: 64, tol: 0.5, unit: "",
    mistakes: { 128: "That assumes a symmetric range around 0. Here S = 4/255 and Z = round(1/S) = round(63.75).", 63.75: "The zero-point must be an integer so that real 0 is exactly representable: round it." },
    explain: "S = 4/255 ≈ 0.0157; Z = round(1/0.0157) = round(63.75) = 64. Real 0 maps to integer 64." },
  { id: "db", type: "numeric", diff: 2,
    stem: "<p>Going from 8-bit to 4-bit uniform quantization of the same range, approximately how many dB of SQNR are lost?</p>",
    answer: 24, tol: 0.5, unit: "dB",
    mistakes: { 6: "That is one bit. Four bits are removed: 4 × 6.02 dB.", 12: "That is two bits; the error power grows 4× per bit removed, 256× for four bits." },
    explain: "Each bit halves the step S and divides the error power S²/12 by 4: +6.02 dB per bit. Four bits ≈ 24 dB." },
  { id: "perch", type: "single", diff: 2,
    stem: "<p>Per-tensor 8-bit post-training quantization reduced MobileNet-v1 to 0.1% top-1, while per-channel weight quantization kept 70.3%. Why?</p>",
    options: [
      ["MobileNet has too few parameters for 8 bits.", "Size is not the problem."],
      ["After BN folding, filters in a layer have very different ranges; one scale sized for the largest filter leaves the small ones with only a few quantization levels or zero. Per-channel scales fit each filter.", "Correct."],
      ["Depthwise convolutions cannot be quantized.", "They can, with per-channel scales."],
      ["The activations overflowed.", "Activation-only quantization kept 70.8%."]
    ], correct: [1],
    explain: "ResNet-50 and Inception-v3 lost under 0.2 points either way: their filter ranges are more uniform." },
  { id: "qat", type: "multi", diff: 2,
    stem: "<p>Which statements about PTQ and QAT are correct? Select all that apply.</p>",
    options: [
      ["PTQ needs only a small calibration set and no retraining.", "Correct."],
      ["QAT simulates quantization in the forward pass and uses a straight-through estimator for gradients.", "Correct."],
      ["QAT usually recovers more accuracy than PTQ, especially at low bit widths or for sensitive models.", "Correct."],
      ["PTQ changes the network's weights by gradient descent.", "It only computes ranges (and possibly simple corrections)."],
      ["QAT makes inference faster than PTQ on the same hardware.", "Both produce the same kind of integer model; QAT only improves accuracy."]
    ], correct: [0, 1, 2],
    explain: "Start with PTQ; move to QAT if the accuracy drop is unacceptable." },
  { id: "calib", type: "single", diff: 2,
    stem: "<p>A layer's activations are mostly in [0, 2] but a few calibration images produce values up to 40. With min–max calibration, what happens?</p>",
    options: [
      ["Nothing; min–max is always optimal.", "It is optimal only for clipping error, not overall error."],
      ["The scale is set by the rare outliers, so typical values get only a handful of the 256 levels and rounding error grows; percentile, MSE or KL-based calibration clips the outliers for lower overall error.", "Correct."],
      ["The outliers overflow to inf.", "They fit, by construction."],
      ["The zero-point becomes negative.", "Zero-points are within the integer range."]
    ], correct: [1],
    explain: "The clipping trade-off (M3): a little clipping error buys a much smaller step size for everything else." },
  { id: "zero", type: "single", diff: 1,
    stem: "<p>Why is the zero-point Z an integer in the affine scheme?</p>",
    options: [
      ["To save memory.", "Not the reason."],
      ["So that the real value 0 is represented exactly, which matters for zero-padding and ReLU outputs.", "Correct."],
      ["Because the scale must be a power of two.", "The scale can be any real number."],
      ["To make the quantization symmetric.", "Symmetric quantization uses Z = 0; integer Z allows asymmetric ranges."]
    ], correct: [1],
    explain: "An inexact zero would add a bias at every padded position." },
  { id: "ste", type: "single", diff: 3,
    stem: "<p>In quantization-aware training, how are gradients passed through the rounding operation?</p>",
    options: [
      ["They are zero, so weights do not change.", "Then training would stop."],
      ["With the straight-through estimator: treat rounding as the identity inside the clipping range (gradient 1) and as constant outside (gradient 0).", "Correct."],
      ["By computing the exact derivative of round().", "That derivative is zero almost everywhere."],
      ["By adding noise instead of rounding.", "Some methods do, but the standard is the STE."]
    ], correct: [1],
    explain: "The full-precision weights receive the gradients; the forward pass sees their quantized versions." },
  { id: "fold", type: "numeric", diff: 2,
    stem: "<p>A convolution with bias b = 0 is followed by BatchNorm with γ = 1.5, β = 0.1, running mean μ = 0.6 and running variance σ² = 0.09 (ignore ε). What is the folded bias b′?</p>",
    answer: -2.9, tol: 0.01, unit: "",
    mistakes: { "-0.8": "You forgot to divide by σ = 0.3: b′ = β + γ(b − μ)/σ.", 3.1: "Sign error: (b − μ) = −0.6.", 0.1: "The mean subtraction moves into the bias: b′ = 0.1 + 1.5 × (−0.6)/0.3." },
    explain: "b′ = 0.1 + 1.5 × (0 − 0.6)/0.3 = 0.1 − 3 = −2.9. The weights are scaled by γ/σ = 5." },
  { id: "t2", type: "single", diff: 2,
    stem: "<p>Why is the soft-target term in Hinton et al.'s distillation loss multiplied by T²?</p>",
    options: [
      ["To make the teacher more confident.", "It does not change the teacher."],
      ["The gradient of the softened loss with respect to the student's logits scales as 1/T², so multiplying by T² keeps the soft and hard terms balanced as T changes.", "Correct."],
      ["Because KL divergence is negative without it.", "KL is non-negative."],
      ["To convert probabilities into logits.", "No."]
    ], correct: [1],
    explain: "In the high-temperature limit the soft term becomes logit matching with a squared error." },
  { id: "dark", type: "single", diff: 1,
    stem: "<p>Why can a student learn more from a teacher's soft targets than from hard labels?</p>",
    options: [
      ["Soft targets contain the correct label more often.", "The label information is the same or worse."],
      ["They carry the teacher's relative probabilities for wrong classes (e.g. a 7 that looks like a 1), which describe similarity structure and give more information per example.", "Correct: 'dark knowledge'."],
      ["They make the loss convex.", "No."],
      ["They remove the need for data augmentation.", "Augmentation still helps, and the teacher can label augmented images."]
    ], correct: [1],
    explain: "On MNIST, a small network made 146 errors alone and 74 when distilled from a large one (67 errors)." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>What is wrong with this distillation loss?</p><pre>def kd_loss(student_logits, teacher_logits, labels, T=4.0, lam=0.9):\n    soft = F.kl_div(F.softmax(student_logits / T, dim=1),\n                    F.softmax(teacher_logits / T, dim=1),\n                    reduction=\"batchmean\")\n    hard = F.cross_entropy(student_logits, labels)\n    return lam * soft + (1 - lam) * hard</pre>",
    options: [
      ["cross_entropy should get softmax probabilities.", "F.cross_entropy expects raw logits; that part is right."],
      ["F.kl_div expects log-probabilities as its first argument (use log_softmax for the student), and the soft term is missing the T² factor, so it contributes almost nothing at T = 4.", "Correct."],
      ["The teacher should use T = 1.", "Both teacher and student are softened with the same T."],
      ["reduction should be 'sum'.", "'batchmean' is the mathematically correct KL reduction."]
    ], correct: [1],
    explain: "soft = F.kl_div(F.log_softmax(s/T, 1), F.softmax(t/T, 1), reduction='batchmean') * T * T." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Optimal Brain Damage", "Buciluǎ et al.: model compression", "Hinton et al.: distillation with temperature", "Deep Compression", "Jacob et al.: integer-only inference and QAT"],
    start: [2, 4, 0, 3, 1],
    explain: "1990 → 2006 → March 2015 → October 2015 → December 2017." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "drop", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After INT8 post-training quantization, your detector's mAP drops from 41.0 to 33.5, while the classification backbone alone loses only 0.5 points. How do you find and fix the problem?",
    model: `<p><b>Localize:</b> run float and quantized models side by side on the same inputs and compare each layer's output (SQNR or cosine similarity). Also quantize one part at a time (backbone, neck, heads; weights only vs activations only) to find where the loss appears.</p>
<p><b>Likely culprits in detectors:</b></p>
<ul>
<li><b>Heads and outputs:</b> box regression outputs need fine precision; classification logits with focal-loss priors (very negative biases) have wide ranges. Keep the final head convolutions in higher precision or quantize them per-channel with careful calibration.</li>
<li><b>Activation outliers:</b> FPN/neck additions or SiLU/Swish activations produce long tails; min–max calibration wastes levels. Use percentile/MSE/KL calibration, more and more representative calibration images (with small and large objects).</li>
<li><b>Per-tensor weights</b> after BN folding: switch to per-channel.</li>
<li><b>Concatenation of tensors with different scales</b> (e.g. in FPN or YOLO necks) forced to share one scale: requantize or align scales.</li>
<li><b>Unfused or mis-fused ops:</b> BN not folded, or a fused op with different numerics in the runtime.</li>
<li><b>Post-processing:</b> NMS on dequantized scores with changed thresholds; recalibrate the score threshold.</li>
</ul>
<p><b>If PTQ is not enough:</b> mixed precision (sensitive layers in FP16), QAT starting from the float model with a short fine-tune, or switching activations to ReLU6-like bounded ones. Validate per class and per object size, since small objects suffer most.</p>`,
    must: ["Layer-wise float vs quantized comparison", "Calibration and per-channel fixes", "Heads/outputs as sensitive parts"],
    nice: ["Concat scale mismatch", "Mixed precision / QAT as escalation"],
    senior: ["Per-class and per-size evaluation", "Post-processing threshold recalibration"],
    flags: ["Concludes INT8 cannot work for detection", "Only adds more calibration images without diagnosis"],
    follow: ["How do you choose which layers to keep in FP16?", "How would you quantize a concatenation of tensors with different ranges?", "What changes with QAT for a detector?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare pruning (unstructured and structured), quantization (PTQ and QAT), knowledge distillation and low-rank factorization as ways to make a model cheaper. What does each save, what does it need, and how do they combine?",
    model: `<ul>
<li><b>Unstructured pruning:</b> saves storage (with sparse formats), high sparsity possible; little speed-up on dense hardware; needs fine-tuning, iterative schedules.</li>
<li><b>Structured pruning:</b> fewer channels/layers → smaller dense model, real speed-up everywhere; more accuracy loss per FLOP removed; needs fine-tuning or retraining; overlaps with architecture design.</li>
<li><b>2:4 sparsity:</b> middle ground on Ampere+ GPUs: up to 2× math throughput.</li>
<li><b>PTQ:</b> 4× smaller weights and activations at INT8, faster integer kernels, minutes of calibration, no training; risks with outliers, per-tensor scales, sensitive layers.</li>
<li><b>QAT:</b> same deployment gains with better accuracy, needs training pipeline and data; required below 8 bits.</li>
<li><b>Distillation:</b> doesn't compress by itself; improves a small model's accuracy; needs a teacher, compute and (unlabeled) data; combines with everything (distill into a pruned or quantized student).</li>
<li><b>Low-rank factorization:</b> replace W (m×n) by UV (m×r, r×n); saves FLOPs and params when r ≪ min(m,n); dense and hardware-friendly; accuracy loss in convolutions unless fine-tuned; popular for fine-tuning (LoRA) and large FC layers.</li>
</ul>
<p><b>Combining:</b> pick a suitable architecture → distill into it → structured prune if needed → QAT/PTQ last; validate after each step on the target device.</p>`,
    must: ["What each saves (storage vs latency)", "Requirements (data, training, hardware)", "Sensible combination order"],
    nice: ["2:4 sparsity", "Low-rank / LoRA"],
    senior: ["Hardware support determines real gain", "Validation after each step"],
    flags: ["Claims unstructured pruning speeds up GPUs proportionally", "Treats distillation as compression by itself"],
    follow: ["Why quantize last?", "When would you prefer low-rank over pruning?", "How does distillation interact with quantization?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive how an INT8 matrix multiplication with affine-quantized inputs produces an INT8 output using only integer arithmetic.",
    model: `<p><b>Scheme:</b> \\(r = S(q - Z)\\) for each tensor: inputs (1), weights (2), output (3).</p>
<p>\\[ S_3(q_3 - Z_3) = \\sum_j S_1(q_{1,j} - Z_1)\\, S_2(q_{2,j} - Z_2). \\]</p>
<p>\\[ q_3 = Z_3 + M \\sum_j (q_{1,j} - Z_1)(q_{2,j} - Z_2), \\quad M = \\frac{S_1S_2}{S_3}. \\]</p>
<p><b>Integer core:</b> expand: \\(\\sum q_1q_2 - Z_2\\sum q_1 - Z_1 \\sum q_2 + N Z_1 Z_2\\). The products of 8-bit integers are accumulated in INT32 (no overflow for typical N); weight sums are precomputed; input sums are cheap (O(N) per row vs O(N·K) for the product). With symmetric weights (Z₂ = 0) the terms with Z₂ vanish, leaving \\(\\sum q_1q_2 - Z_1\\sum q_2\\), whose second part is precomputed from the weights.</p>
<p><b>Rescale:</b> M is real, empirically in (0, 1): write \\(M = M_0 2^{-n}\\) with \\(M_0 \\in [0.5, 1)\\) as an INT32 fixed-point number; apply as an integer multiply (high half), rounding right shift by n, add Z₃, saturate to [0, 255].</p>
<p><b>Bias and activation:</b> bias quantized to INT32 with scale \\(S_1S_2\\) and zero-point 0, added to the accumulator; ReLU/ReLU6 become clamps in the output's integer domain (fused).</p>
<p><b>Per-channel weights:</b> \\(S_2\\) per output channel → one M per channel; still integer-only.</p>`,
    must: ["Substitution r = S(q − Z)", "q₃ formula with M = S₁S₂/S₃", "Fixed-point M₀·2⁻ⁿ rescale"],
    nice: ["Expansion of zero-point terms", "INT32 bias and fused clamp"],
    senior: ["Per-channel extension", "Accumulator overflow considerations"],
    flags: ["Uses floating point for the rescale without noting it", "Forgets zero-points"],
    follow: ["Why is the bias stored in INT32 with scale S₁S₂?", "When could the INT32 accumulator overflow?", "How does symmetric weight quantization simplify the kernel?"] },
  { id: "plan", code: "S", label: "System design", diff: 2,
    prompt: "You must deploy a segmentation model (currently 60 ms, 120 MB in FP32 on the target edge NPU) at under 15 ms and 30 MB with at most 1 point mIoU loss. Plan the compression.",
    model: `<p><b>Baseline and constraints:</b> profile on the NPU: which ops dominate, what is supported natively in INT8, memory bandwidth vs compute bound; establish the accuracy metric and validation set (per class, per condition).</p>
<p><b>Step 1: quantization (likely the biggest win):</b> INT8 gives 4× size (120 → 30 MB) and often 2–4× speed on NPUs. Start with per-channel PTQ with good calibration; if the mIoU drop > 0.5, do QAT (short fine-tune with fake-quant, BN folding, frozen BN statistics late).</p>
<p><b>Step 2: architecture/structured pruning if latency is still too high:</b> reduce width (structured channel pruning guided by BN γ or sensitivity analysis), lower input resolution if small structures allow, replace unsupported ops (e.g. swish → ReLU6, large upsampling paths).</p>
<p><b>Step 3: distillation</b> to recover accuracy: the original FP32 model as teacher with pixel-wise soft targets (and possibly feature distillation) while training the pruned/QAT student; use unlabeled in-domain images.</p>
<p><b>Validation:</b> measure end-to-end latency on the device (including pre/post-processing), memory peak, mIoU per class and boundary quality, and robustness; iterate.</p>
<p><b>Order:</b> prune/distill in float, quantize last with QAT; re-measure after each step; keep a Pareto chart of latency vs mIoU.</p>`,
    must: ["INT8 quantization as first lever with size math", "Structured pruning/resolution for latency", "Distillation to recover accuracy"],
    nice: ["Operator support and replacement", "QAT details (BN folding)"],
    senior: ["Profile-driven decisions on the device", "Per-class/boundary validation"],
    flags: ["Relies on unstructured pruning for speed", "Validates only in float on a desktop GPU"],
    follow: ["How would you pick which channels to prune?", "What if INT8 is fast but mIoU drops 3 points even with QAT?", "How do you distill a segmentation model?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l04",
  setup() {
    Pr.init(); Qz.init(); Kd.init();
    Course.onTheme(() => { Pr.render(); Qz.render(); Kd.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
