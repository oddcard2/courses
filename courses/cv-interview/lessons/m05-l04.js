/* Lesson 5.4 · Model compression */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }

/* ================= pruning lab ================= */
const Pr = (function () {
  const H = 24, KEYS = ["W1", "b1", "W2", "b2", "W3", "b3"], LEVELS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95], FT_STEPS = 150, TRAIN = 2500;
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
  /* mode 0: unstructured (global magnitude); 1: structured (hidden neurons by L1 norm); 2: 2:4 in W2 rows and W3 */
  function prune(n, s, mode) {
    const c = clone(n), mask = {}; KEYS.forEach(k => { mask[k] = new Uint8Array(c[k].length).fill(1); });
    const kill = (k, i) => { c[k][i] = 0; mask[k][i] = 0; };
    if (mode === 2) {
      const groups = (k, start, len) => { for (let g0 = start; g0 < start + len; g0 += 4) { const idx = [0, 1, 2, 3].map(t => g0 + t).sort((a, b) => Math.abs(c[k][a]) - Math.abs(c[k][b])); kill(k, idx[0]); kill(k, idx[1]); } };
      for (let i = 0; i < H; i++) groups("W2", i * H, H);
      groups("W3", 0, H);
      return { c, mask };
    }
    if (s <= 0) return { c, mask };
    if (mode === 0) {
      const all = []; ["W1", "W2", "W3"].forEach(k => c[k].forEach((v, i) => all.push([Math.abs(v), k, i])));
      all.sort((a, b) => a[0] - b[0]); const kCut = Math.floor(s * all.length);
      for (let q = 0; q < kCut; q++) kill(all[q][1], all[q][2]);
    } else {
      const sc = [];
      for (let j = 0; j < H; j++) { let a = Math.abs(c.W1[2 * j]) + Math.abs(c.W1[2 * j + 1]); for (let i = 0; i < H; i++) a += Math.abs(c.W2[i * H + j]); sc.push([a, 1, j]); }
      for (let i = 0; i < H; i++) { let a = Math.abs(c.W3[i]); for (let j = 0; j < H; j++) a += Math.abs(c.W2[i * H + j]); sc.push([a, 2, i]); }
      sc.sort((a, b) => a[0] - b[0]);
      const kCut = Math.round(s * sc.length);
      for (let q = 0; q < kCut; q++) {
        const [, L, j] = sc[q];
        if (L === 1) { kill("W1", 2 * j); kill("W1", 2 * j + 1); kill("b1", j); for (let i = 0; i < H; i++) kill("W2", i * H + j); }
        else { for (let jj = 0; jj < H; jj++) kill("W2", j * H + jj); kill("b2", j); kill("W3", j); }
      }
    }
    return { c, mask };
  }
  /* multiply-adds of the network that is left: for structured pruning, a smaller dense network */
  function macs(c, mode) {
    if (mode !== 1) return 648;
    let a1 = 0, a2 = 0;
    for (let j = 0; j < H; j++) if (c.W1[2 * j] !== 0 || c.W1[2 * j + 1] !== 0) a1++;
    for (let i = 0; i < H; i++) if (c.W3[i] !== 0) a2++;
    return 2 * a1 + a1 * a2 + a2;
  }
  let net = null, status = "training", trainStep = 0, rafId = 0, mode = 0;
  const cache = {};
  const curves = [{ raw: [], ft: [] }, { raw: [], ft: [] }, { raw: [], ft: [] }];
  let jobs = [];
  function result(md, s, ft) {
    if (md === 2) s = 50;
    const key = `${md}|${s}|${ft}`;
    if (!cache[key]) {
      const { c, mask } = prune(net, s / 100, md);
      if (ft && (s > 0 || md === 2)) { const step = makeTrainer(c, 0.005, mask); for (let i = 0; i < FT_STEPS; i++) step(); }
      cache[key] = { net: c, acc: acc(c, TE), nz: ["W1", "W2", "W3"].reduce((a, k) => a + c[k].reduce((b, v) => b + (v !== 0 ? 1 : 0), 0), 0), macs: macs(c, md) };
    }
    return cache[key];
  }
  function pump() {
    const t0 = performance.now();
    if (status === "training") {
      const step = pump.trainer;
      while (performance.now() - t0 < 14 && trainStep < TRAIN) { step(); trainStep++; }
      if (trainStep >= TRAIN) {
        status = "ready";
        jobs.push([2, 50]);
        [0, 1].forEach(md => LEVELS.forEach(s => jobs.push([md, s])));
      }
      render();
    } else if (jobs.length) {
      while (jobs.length && performance.now() - t0 < 14) {
        const [md, s] = jobs.shift();
        if (md === 2) { curves[2].raw.push([0, result(0, 0, false).acc], [50, result(2, 50, false).acc]); curves[2].ft.push([0, result(0, 0, false).acc], [50, result(2, 50, true).acc]); }
        else { curves[md].raw.push([s, result(md, s, false).acc]); curves[md].ft.push([s, result(md, s, true).acc]); }
      }
      render();
    }
    if (status === "training" || jobs.length) rafId = requestAnimationFrame(pump);
  }
  function render() {
    const s = mode === 2 ? 50 : +$("#prS").value, ft = $("#prF").checked;
    $("#prS").disabled = mode === 2;
    $("#prSOut").textContent = mode === 2 ? "50% of the 2:4 layers" : s + "%";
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
    const names = ["unstructured", "structured", "2:4"];
    txt(svg, { x: x0, y: 282 }, status === "training" ? `training… step ${trainStep} of 2,500` : `${names[mode]} · ${mode === 2 ? "50%" : s + "%"} · ${ft ? "fine-tuned" : "no fine-tuning"}`);
    const s2 = $("#svgPrB"); s2.innerHTML = "";
    const X0 = 44, X1 = 320, Y0 = 12, Y1 = 240, X = v => X0 + v / 100 * (X1 - X0), Y = a => Y1 - (a - 0.4) / 0.6 * (Y1 - Y0);
    [0.4, 0.6, 0.8, 1].forEach(v => { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X0 - 5, y: Y(v) + 4, "text-anchor": "end" }, (v * 100) + "%"); });
    [0, 25, 50, 75, 100].forEach(v => txt(s2, { x: X(v), y: Y1 + 15, "text-anchor": v === 100 ? "end" : "middle" }, v + "%"));
    txt(s2, { x: X1, y: Y1 + 31, "text-anchor": "end" }, mode === 1 ? "neurons removed →" : "sparsity →");
    txt(s2, { x: 10, y: (Y0 + Y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(Y0 + Y1) / 2})` }, "test accuracy");
    const C = curves[mode];
    [[C.raw, "--muted", "4 3"], [C.ft, "--accent", ""]].forEach(([pts, col, dash]) => {
      if (pts.length < 2) return;
      let d = ""; pts.forEach(([sv, a], i) => { d += (i ? "L" : "M") + X(sv).toFixed(1) + " " + Y(Math.max(0.4, a)).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": 2, "stroke-dasharray": dash }, s2);
      if (mode === 2) pts.forEach(([sv, a]) => svgEl("circle", { cx: X(sv), cy: Y(Math.max(0.4, a)), r: 3, fill: css(col) }, s2));
    });
    svgEl("line", { x1: X(s), y1: Y0, x2: X(s), y2: Y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 3" }, s2);
    if (info) svgEl("circle", { cx: X(s), cy: Y(Math.max(0.4, info.acc)), r: 5, fill: css("--hot") }, s2);
    svgEl("line", { x1: X0, y1: 282, x2: X0 + 18, y2: 282, stroke: css("--accent"), "stroke-width": 2 }, s2); txt(s2, { x: X0 + 24, y: 286 }, "fine-tuned");
    svgEl("line", { x1: X0 + 110, y1: 282, x2: X0 + 128, y2: 282, stroke: css("--muted"), "stroke-width": 2, "stroke-dasharray": "4 3" }, s2); txt(s2, { x: X0 + 134, y: 286 }, "no fine-tuning");
    if (status !== "ready" || jobs.length) txt(s2, { x: X1, y: Y0 + 12, "text-anchor": "end" }, status === "training" ? "waiting for training" : "computing curves…");
    const dense = status === "ready" ? result(0, 0, false).acc : acc(net, TE);
    let sp = "—", spS = "available after training";
    if (info) {
      if (mode === 0) { sp = "≈ 1×"; spS = `${648 - info.nz} zeros at scattered positions: dense kernels multiply them anyway`; }
      else if (mode === 1) { sp = `≈ ${(648 / Math.max(1, info.macs)).toFixed(1)}×`; spS = `a smaller dense network: ${info.macs} of 648 MACs per point`; }
      else { sp = "≤ 2× on 2 layers"; spS = "on sparse tensor cores (Ampere and later) for the 2:4 layers' matrix multiplies; ≈ 1× elsewhere"; }
    }
    $("#prRes").innerHTML = resCells([
      ["Dense network", pct(dense), "test accuracy, 648 weights"],
      ["Pruned", info ? pct(info.acc) : "—", info ? `${info.nz} of 648 weights remain` : "available after training"],
      ["Speed-up estimate", sp, spS]
    ]);
  }
  function init() {
    net = initNet(); pump.trainer = makeTrainer(net, 0.01, null);
    segInit("prM", mode, v => { mode = v; render(); });
    $("#prS").addEventListener("input", render); $("#prF").addEventListener("change", render);
    render(); rafId = requestAnimationFrame(pump);
    Course.onCleanup(() => cancelAnimationFrame(rafId));
  }
  return { init, render, _debug: () => ({ status, jobs: jobs.length, result }) };
})();

/* ================= quantization playground ================= */
const Qz = (function () {
  let gran = 0, sch = 0, rng = 0, wmode = 1;
  const SHAPES = [[16, 256], [16, 256], [32, 9], [16, 256], [16, 256]];
  function tensor(m) {
    const [C, N] = SHAPES[m], R = mulberry32(42 + m), g = gaussFrom(R), W = [];
    for (let c = 0; c < C; c++) {
      const sc = m === 1 ? 0.002 * Math.pow(50, R()) : m === 2 ? 0.01 * Math.pow(100, R()) : 0.05 * (0.8 + 0.4 * R());
      const row = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        if (m === 4) { const u = R(); row[i] = Math.max(0, -Math.log(1 - u) * 0.6 * (0.7 + 0.6 * c / C) - 0.25); if (R() < 0.002) row[i] = 6 + 6 * R(); }
        else row[i] = g() * sc;
      }
      W.push(row);
    }
    if (m === 3) for (let k = 0; k < 4; k++) { const c = Math.floor(R() * C), i = Math.floor(R() * N); W[c][i] = (R() < 0.5 ? -1 : 1) * 0.05 * (8 + 4 * R()); }
    return W;
  }
  const WS = [0, 1, 2, 3, 4].map(tensor);
  /* KL-divergence threshold search on |x| (the "entropy" calibration): returns alpha */
  function klAlpha(vals, nq) {
    let mx = 0; for (const v of vals) mx = Math.max(mx, Math.abs(v));
    if (!(mx > 0)) return 1e-12;
    const NB = vals.length > 1000 ? 512 : 128, w = mx / NB, hist = new Float64Array(NB);
    for (const v of vals) hist[Math.min(NB - 1, Math.floor(Math.abs(v) / w))]++;
    let best = Infinity, bi = NB;
    for (let i = Math.max(nq, 2); i <= NB; i++) {
      const P = Array.from(hist.subarray(0, i)); let tail = 0; for (let j = i; j < NB; j++) tail += hist[j]; P[i - 1] += tail;
      const Q = new Float64Array(i), per = i / nq;
      for (let k = 0; k < nq; k++) {
        const a = Math.floor(k * per), b = k === nq - 1 ? i : Math.floor((k + 1) * per); let sum = 0, nz = 0;
        for (let j = a; j < b; j++) { sum += hist[j]; if (hist[j] > 0) nz++; }
        for (let j = a; j < b; j++) Q[j] = hist[j] > 0 ? sum / nz : 0;
      }
      let sp = 0, sq = 0; for (let j = 0; j < i; j++) { sp += P[j]; sq += Q[j]; }
      let kl = 0; for (let j = 0; j < i; j++) if (P[j] > 0) { const p = P[j] / sp, q = Q[j] / sq; kl += q > 0 ? p * Math.log(p / q) : p * 20; }
      if (kl < best) { best = kl; bi = i; }
    }
    return (bi + 0.5) * w;
  }
  function qGroup(vals, b, sym, method) {
    const sorted = Float64Array.from(vals).sort();
    const pct_ = p => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
    const absSorted = Float64Array.from(vals, Math.abs).sort();
    const lo0 = sorted[0], hi0 = sorted[sorted.length - 1], amax = absSorted[absSorted.length - 1];
    const quant = (lo, hi) => {
      if (sym) { const a = Math.max(Math.abs(lo), Math.abs(hi)) || 1e-12, qm = Math.pow(2, b - 1) - 1, S = a / qm; return { S, Z: 0, qmin: -qm, qmax: qm }; }
      lo = Math.min(lo, 0); hi = Math.max(hi, 0); const S = (hi - lo) / (Math.pow(2, b) - 1) || 1e-12; return { S, Z: Math.round(-lo / S), qmin: 0, qmax: Math.pow(2, b) - 1 };
    };
    const apply = (P) => Float64Array.from(vals, v => P.S * (Math.min(P.qmax, Math.max(P.qmin, Math.round(v / P.S) + P.Z)) - P.Z));
    const mse = (P) => { const r = apply(P); let e = 0; for (let i = 0; i < vals.length; i++) e += (vals[i] - r[i]) ** 2; return e; };
    let P;
    if (method === 0) P = sym ? quant(-amax, amax) : quant(lo0, hi0);
    else if (method === 1) { const a = absSorted[Math.round(0.999 * (absSorted.length - 1))]; P = sym ? quant(-a, a) : quant(pct_(0.0005), pct_(0.9995)); }
    else if (method === 2) {
      let best = null;
      for (let k = 1; k <= 80; k++) {
        const f = k / 80, Pk = sym ? quant(-f * amax, f * amax) : quant(f * lo0, f * hi0);
        const e = mse(Pk); if (!best || e < best.e) best = { e, P: Pk };
      }
      P = best.P;
    } else {
      const oneSided = lo0 >= 0;
      const a = klAlpha(vals, sym || !oneSided ? Math.pow(2, b - 1) : Math.pow(2, b));
      P = sym ? quant(-a, a) : quant(Math.max(lo0, -a), Math.min(hi0, a));
    }
    return { P, rec: apply(P) };
  }
  function render() {
    const b = +$("#qzB").value; $("#qzBOut").textContent = b;
    const W = WS[wmode], sym = sch === 0, acts = wmode === 4, g = acts ? 0 : gran, C = W.length, N = W[0].length;
    let recs, Ps;
    if (g === 0) {
      const flat = new Float64Array(C * N); W.forEach((r, c) => flat.set(r, c * N));
      const q = qGroup(flat, b, sym, rng); recs = W.map((_, c) => q.rec.subarray(c * N, (c + 1) * N)); Ps = W.map(() => q.P);
    } else { const qs = W.map(r => qGroup(r, b, sym, rng)); recs = qs.map(q => q.rec); Ps = qs.map(q => q.P); }
    const sq = W.map((r, c) => { let s = 0, e = 0; for (let i = 0; i < N; i++) { s += r[i] * r[i]; e += (r[i] - recs[c][i]) ** 2; } return { s, e, db: e > 0 ? 10 * Math.log10(s / e) : 99 }; });
    const S = sq.reduce((a, v) => a + v.s, 0), E = sq.reduce((a, v) => a + v.e, 0), tot = E > 0 ? 10 * Math.log10(S / E) : 99;
    let zeroCh = 0; recs.forEach(r => { if (r.every(v => v === 0)) zeroCh++; });
    /* output error of y = W x for random inputs (weights only) */
    let outErr = NaN;
    if (!acts) {
      const R = mulberry32(7), gg = gaussFrom(R); let ny = 0, ne = 0;
      for (let t = 0; t < 24; t++) { const x = Array.from({ length: N }, gg); W.forEach((r, c) => { let y = 0, yq = 0; for (let i = 0; i < N; i++) { y += r[i] * x[i]; yq += recs[c][i] * x[i]; } ny += y * y; ne += (y - yq) ** 2; }); }
      outErr = Math.sqrt(ne / ny);
    }
    const svg = $("#svgQz"); svg.innerHTML = "";
    const rms = W.map(r => Math.sqrt(r.reduce((a, v) => a + v * v, 0) / N));
    const ci = rms.indexOf(Math.min(...rms)), row = W[ci], P = Ps[ci];
    let lo = Math.min(...row), hi = Math.max(...row); if (hi - lo < 1e-9) { hi = lo + 1e-3; }
    const pad = (hi - lo) * 0.08, A = lo - pad, B = hi + pad;
    const x0 = 20, x1 = 320, y0 = 30, y1 = 230, X = v => x0 + (v - A) / (B - A) * (x1 - x0);
    const bins = N < 20 ? 9 : 40, hist = new Array(bins).fill(0); row.forEach(v => { hist[Math.min(bins - 1, Math.max(0, Math.floor((v - A) / (B - A) * bins)))]++; });
    const hmax = Math.max(...hist);
    hist.forEach((h, i) => svgEl("rect", { x: x0 + i * (x1 - x0) / bins, y: y1 - h / hmax * (y1 - y0 - 30), width: (x1 - x0) / bins - 1, height: h / hmax * (y1 - y0 - 30), fill: css("--accent"), "fill-opacity": 0.6 }, svg));
    let nLev = 0;
    for (let q = P.qmin; q <= P.qmax; q++) { const v = P.S * (q - P.Z); if (v < A || v > B) continue; nLev++; if (nLev > 300) break; svgEl("line", { x1: X(v), y1: y1, x2: X(v), y2: y1 + 8, stroke: css("--hot"), "stroke-width": nLev > 120 ? 0.4 : 1 }, svg); }
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: 16, class: "ks-t" }, `${acts ? "Channel" : "Channel"} ${ci + 1} (smallest ${acts ? "values" : "weights"})`);
    txt(svg, { x: x0, y: y1 + 24 }, `${nLev > 300 ? "300+" : nLev} quantization levels fall inside this channel's range`);
    txt(svg, { x: x0, y: y1 + 40 }, `channel SQNR ${sq[ci].db > 90 ? "∞" : sq[ci].db.toFixed(1) + " dB"}`);
    const X0 = 380, X1 = 664, Yt = 30, Yb = 230, top = 60, bw = (X1 - X0) / C, Yq = d => Yb - Math.max(0, Math.min(top, d)) / top * (Yb - Yt);
    [0, 20, 40, 60].forEach(v => { svgEl("line", { x1: X0, y1: Yq(v), x2: X1, y2: Yq(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 5, y: Yq(v) + 4, "text-anchor": "end" }, v + " dB"); });
    const every = C > 16 ? 4 : 3;
    sq.forEach((v, c) => {
      svgEl("rect", { x: X0 + c * bw + (bw > 10 ? 2 : 1), y: Yq(v.db), width: bw - (bw > 10 ? 4 : 2), height: Yb - Yq(v.db), rx: 2, fill: css(v.db < 20 ? "--bad" : v.db < 35 ? "--hot" : "--good"), "fill-opacity": c === ci ? 1 : 0.75 }, svg);
      if (c % every === 0) txt(svg, { x: X0 + c * bw + bw / 2, y: Yb + 14, "text-anchor": "middle" }, String(c + 1));
    });
    txt(svg, { x: X0, y: 16, class: "ks-t" }, "SQNR per channel");
    txt(svg, { x: X1, y: Yb + 30, "text-anchor": "end" }, "channel");
    const worst = Math.min(...sq.map(v => v.db));
    $("#qzRes").innerHTML = resCells([
      ["Overall SQNR", tot > 90 ? "∞" : tot.toFixed(1) + " dB", `≈ 6.02·b + c at ${b} bits`],
      ["Worst channel", worst > 90 ? "∞" : worst.toFixed(1) + " dB", zeroCh ? `${zeroCh} of ${C} channels rounded entirely to zero` : (acts ? "activations: one scale per tensor" : "lowest per-channel SQNR")],
      acts ? ["Clipped values", String(W.reduce((a, r, c) => a + r.reduce((t, v, i) => t + (Math.abs(v - recs[c][i]) > Ps[c].S * 0.5001 ? 1 : 0), 0), 0)), `of ${C * N}: values beyond the range`] : ["Output error ‖Δy‖/‖y‖", (100 * outErr).toFixed(2) + "%", "y = Wx, random inputs"],
      ["Size vs FP32", (32 / b).toFixed(1) + "× smaller", `${b}-bit values plus ${g ? C : 1} scale${g ? "s" : ""}`]
    ]);
    $("#qzCap").dataset.mode = wmode;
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

/* ================= rounding against clipping ================= */
const Cz = (function () {
  const N = 20000, AL = [], XMS = [8, 12, 18]; for (let a = 0.25; a <= 18.0001; a += 0.05) AL.push(+a.toFixed(2));
  let dist = 0;
  const DATA = [0, 1, 2].map(d => {
    const R = mulberry32(100 + d), g = gaussFrom(R), x = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      if (d === 0) x[i] = g();
      else if (d === 1) { const u = R() - 0.5; x[i] = -Math.sign(u) * Math.log(1 - 2 * Math.abs(u)) / Math.SQRT2; }
      else x[i] = (R() < 0.005 ? 8 * g() : g());
    }
    if (d === 2) { let s = 0; for (const v of x) s += v * v; const k = Math.sqrt(s / N); for (let i = 0; i < N; i++) x[i] /= k; }
    const ab = Float64Array.from(x, Math.abs).sort();
    const c1 = new Float64Array(N + 1), c2 = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) { c1[i + 1] = c1[i] + ab[i]; c2[i + 1] = c2[i] + ab[i] * ab[i]; }
    let p = 0; for (const v of x) p += v * v;
    return { x, ab, c1, c2, power: p / N, max: ab[N - 1] };
  });
  const cache = {};
  function curves(d, b) {
    const key = d + "|" + b; if (cache[key]) return cache[key];
    const D = DATA[d], qm = Math.pow(2, b - 1) - 1, out = [];
    for (const a of AL) out.push(point(D, a, qm));
    const mm = point(D, D.max, qm);
    let bi = 0; out.forEach((p, i) => { if (p.meas < out[bi].meas) bi = i; });
    return (cache[key] = { out, best: bi, mm });
  }
  function point(D, a, qm) {
    let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (D.ab[m] <= a) lo = m + 1; else hi = m; }
    const nIn = lo, S = a / qm;
    const rnd = S * S / 12 * nIn / N;
    const nOut = N - nIn, s1 = D.c1[N] - D.c1[nIn], s2 = D.c2[N] - D.c2[nIn];
    const clip = (s2 - 2 * a * s1 + a * a * nOut) / N;
    let e = 0; for (const v of D.x) { const q = S * Math.max(-qm, Math.min(qm, Math.round(v / S))); e += (v - q) * (v - q); }
    return { a, rnd, clip, tot: rnd + clip, meas: e / N };
  }
  function render() {
    const b = +$("#czB").value, a = +$("#czA").value; $("#czBOut").textContent = b; $("#czAOut").textContent = a.toFixed(2);
    const D = DATA[dist], cv = curves(dist, b), qm = Math.pow(2, b - 1) - 1, here = point(D, a, qm);
    const svg = $("#svgCz"); svg.innerHTML = "";
    const x0 = 56, x1 = 664, y0 = 14, y1 = 230, XM = XMS[dist];
    const all = cv.out.flatMap(p => [p.rnd, p.clip, p.meas]).filter(v => v > 0);
    const lmin = Math.floor(Math.log10(Math.max(1e-7, Math.min(...all)))), lmax = Math.ceil(Math.log10(Math.max(...all)));
    const X = v => x0 + Math.min(v, XM) / XM * (x1 - x0), Y = v => { const l = Math.log10(Math.max(v, Math.pow(10, lmin))); return y1 - (l - lmin) / (lmax - lmin) * (y1 - y0); };
    for (let l = lmin; l <= lmax; l++) { svgEl("line", { x1: x0, y1: Y(Math.pow(10, l)), x2: x1, y2: Y(Math.pow(10, l)), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(Math.pow(10, l)) + 4, "text-anchor": "end", class: "rs-n" }, "1e" + l); }
    for (let v = 0; v <= XM; v += 2) txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, v + "σ");
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "clipping range α →");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})`, class: "rs-n" }, "mean squared error");
    const line = (key, col, dash) => { let d = ""; cv.out.forEach((p, i) => { if (p[key] > 0) d += (d ? "L" : "M") + X(p.a).toFixed(1) + " " + Y(p[key]).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": 2, "stroke-dasharray": dash || "" }, svg); };
    line("rnd", "--accent", "5 3"); line("clip", "--hot", "5 3"); line("tot", "--ink");
    cv.out.forEach((p, i) => { if (i % 6 === 0) svgEl("circle", { cx: X(p.a), cy: Y(p.meas), r: 2.4, fill: css("--good") }, svg); });
    const best = cv.out[cv.best];
    svgEl("line", { x1: X(best.a), y1: y0, x2: X(best.a), y2: y1, stroke: css("--good"), "stroke-width": 1.5 }, svg);
    txt(svg, { x: X(best.a) + 4, y: y0 + 12, style: `fill:${css("--good")}` }, `best ${best.a.toFixed(2)}σ`);
    const mmx = X(D.max);
    svgEl("line", { x1: mmx, y1: y0, x2: mmx, y2: y1, stroke: css("--bad"), "stroke-width": 1.5, "stroke-dasharray": "2 3" }, svg);
    txt(svg, { x: mmx - 4, y: y0 + 26, "text-anchor": "end", style: `fill:${css("--bad")}` }, D.max > XM ? `min–max at ${D.max.toFixed(1)}σ →` : `min–max ${D.max.toFixed(2)}σ`);
    svgEl("line", { x1: X(a), y1: y0, x2: X(a), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
    svgEl("circle", { cx: X(a), cy: Y(here.meas), r: 5, fill: css("--ink") }, svg);
    const leg = [["rounding term", "--accent", "5 3"], ["clipping term", "--hot", "5 3"], ["sum (M3)", "--ink", ""], ["measured", "--good", "dot"]];
    leg.forEach(([l, c, d], k) => { const lx = x0 + 10 + k * 150, ly = y1 + 44; if (d === "dot") svgEl("circle", { cx: lx + 9, cy: ly - 4, r: 3, fill: css(c) }, svg); else svgEl("line", { x1: lx, y1: ly - 4, x2: lx + 18, y2: ly - 4, stroke: css(c), "stroke-width": 2, "stroke-dasharray": d }, svg); txt(svg, { x: lx + 24, y: ly, class: "rs-n" }, l); });
    const db = v => (10 * Math.log10(D.power / v)).toFixed(1) + " dB";
    $("#czRes").innerHTML = resCells([
      ["At your α", here.meas.toExponential(2), `SQNR ${db(here.meas)} · rounding ${here.rnd.toExponential(1)}, clipping ${here.clip.toExponential(1)}`],
      ["Best α", best.a.toFixed(2) + "σ", `MSE ${best.meas.toExponential(2)} · SQNR ${db(best.meas)}`],
      ["Min–max α", D.max.toFixed(2) + "σ", `MSE ${cv.mm.meas.toExponential(2)} · ${(cv.mm.meas / best.meas).toFixed(1)}× the best · SQNR ${db(cv.mm.meas)}`]
    ]);
  }
  function init() {
    segInit("czD", dist, v => { dist = v; render(); });
    ["czB", "czA"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render, _curves: curves, DATA };
})();

/* ================= live lab core (prototyped in Node with the same code) ================= */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

const LC = (function () {
  const S = 10, P = S * S, H2 = 5, P2 = H2 * H2, K = 4, C1 = 8, C2 = 16, EPS = 1e-5;
  const CFG = { noise: 0.35, steps: 1000, bs: 16, lr: 0.01, ftSteps: 150, ftLr: 0.002, nTest: 600, nCal: 128 };
  /* layers: 0 = 3x3 conv 1->C1 on 10x10 then 2x2 max pool; 1 = 3x3 depthwise on C1 (5x5); 2 = 1x1 pointwise C1->C2 (5x5).
     Depthwise and pointwise are stored as full 3x3 kernels with a fixed zero pattern (mask), which keeps one conv routine. */
  const LAY = [{ ci: 1, co: C1, h: S }, { ci: C1, co: C1, h: H2, dw: 1 }, { ci: C1, co: C2, h: H2, pw: 1 }];
  LAY.forEach(L => { L.n = L.h * L.h; L.nw = L.co * L.ci * 9; L.mask = new Uint8Array(L.nw); for (let o = 0; o < L.co; o++) for (let i = 0; i < L.ci; i++) for (let k = 0; k < 9; k++) L.mask[(o * L.ci + i) * 9 + k] = (L.dw && o !== i) || (L.pw && k !== 4) ? 0 : 1; L.fan = L.dw ? 9 : L.pw ? L.ci : L.ci * 9; });

  /* one sample: a short bar in one of four orientations, at a random place, in Gaussian noise */
  function sample(u, g, out) {
    const y = Math.floor(u() * K), L = 3 + Math.floor(u() * 3), a = 0.7 + 0.6 * u();
    for (let i = 0; i < P; i++) out[i] = CFG.noise * g();
    const dr = [0, 1, 1, -1][y], dc = [1, 0, 1, 1][y];
    const r0min = dr < 0 ? L - 1 : 0, r0max = dr > 0 ? S - L : S - 1, c0max = dc > 0 ? S - L : S - 1;
    const r0 = r0min + Math.floor(u() * (r0max - r0min + 1)), c0 = Math.floor(u() * (c0max + 1));
    for (let k = 0; k < L; k++) out[(r0 + dr * k) * S + (c0 + dc * k)] += a;
    return y;
  }

  function makeNet(seed) {
    const g = gauss(rngU(seed));
    const net = { wf: Float64Array.from({ length: K * C2 }, () => g() * Math.sqrt(1 / C2)), bf: new Float64Array(K) };
    LAY.forEach((L, l) => {
      net["w" + l] = Float64Array.from({ length: L.nw }, (_, j) => L.mask[j] ? g() * Math.sqrt(2 / L.fan) : 0);
      net["g" + l] = new Float64Array(L.co).fill(1); net["be" + l] = new Float64Array(L.co);
      net["rm" + l] = new Float64Array(L.co); net["rv" + l] = new Float64Array(L.co).fill(1);
    });
    return net;
  }
  const TRAIN_KEYS = ["w0", "g0", "be0", "w1", "g1", "be1", "w2", "g2", "be2", "wf", "bf"];
  const TMASK = { w0: LAY[0].mask, w1: LAY[1].mask, w2: LAY[2].mask };

  /* 3x3 convolution, padding 1, on an h x h map: x [ci][h*h] -> z [co][h*h] (+ bias); zero weights are skipped */
  function conv(x, ci, w, co, h, b, z) {
    const n = h * h;
    for (let o = 0; o < co; o++) {
      const bo = b ? b[o] : 0;
      for (let p = 0; p < n; p++) z[o * n + p] = bo;
      for (let i = 0; i < ci; i++) {
        const xo = i * n, wo = (o * ci + i) * 9;
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
          const wv = w[wo + ky * 3 + kx]; if (wv === 0) continue;
          const dy = ky - 1, dx = kx - 1;
          for (let r = Math.max(0, -dy); r < Math.min(h, h - dy); r++) {
            const zr = o * n + r * h, xr = xo + (r + dy) * h + dx;
            for (let c = Math.max(0, -dx); c < Math.min(h, h - dx); c++) z[zr + c] += wv * x[xr + c];
          }
        }
      }
    }
  }
  /* gradients of conv: dz [co][n] -> dw += (only where mask allows), dx (optional) */
  function convBack(x, ci, w, co, h, dz, dw, dx, mask) {
    const n = h * h;
    if (dx) dx.fill(0);
    for (let o = 0; o < co; o++) for (let i = 0; i < ci; i++) {
      const xo = i * n, wo = (o * ci + i) * 9;
      for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
        if (mask && !mask[wo + ky * 3 + kx]) continue;
        const dy = ky - 1, dx_ = kx - 1, wv = w[wo + ky * 3 + kx]; let s = 0;
        for (let r = Math.max(0, -dy); r < Math.min(h, h - dy); r++) {
          const zr = o * n + r * h, xr = xo + (r + dy) * h + dx_;
          for (let c = Math.max(0, -dx_); c < Math.min(h, h - dx_); c++) { s += dz[zr + c] * x[xr + c]; if (dx && wv) dx[xr + c] += dz[zr + c] * wv; }
        }
        dw[wo + ky * 3 + kx] += s;
      }
    }
  }
  function maxPool(a, C, p, idx) {
    for (let c = 0; c < C; c++) for (let r = 0; r < H2; r++) for (let q = 0; q < H2; q++) {
      let best = -Infinity, bi = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const j = c * P + (2 * r + dy) * S + 2 * q + dx; if (a[j] > best) { best = a[j]; bi = j; } }
      p[c * P2 + r * H2 + q] = best; if (idx) idx[c * P2 + r * H2 + q] = bi;
    }
  }

  function adamState(net, keys) { const st = {}; keys.forEach(k => { st[k] = { m: new Float64Array(net[k].length), v: new Float64Array(net[k].length) }; }); st.t = 0; return st; }
  function adamStep(net, G, st, keys, lr, mask) {
    st.t++; const c1 = 1 - Math.pow(0.9, st.t), c2 = 1 - Math.pow(0.999, st.t);
    keys.forEach(k => {
      const w = net[k], g = G[k], m = st[k].m, v = st[k].v, mk = mask && mask[k];
      for (let j = 0; j < w.length; j++) {
        if (mk && !mk[j]) { w[j] = 0; continue; }
        m[j] = 0.9 * m[j] + 0.1 * g[j]; v[j] = 0.999 * v[j] + 0.001 * g[j] * g[j];
        w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8);
      }
    });
  }

  /* ---------- float training with batch norm (statistics over the batch) ---------- */
  function makeTrainer(net, seed) {
    const u = rngU(seed * 5 + 9), g = gauss(rngU(seed * 19 + 4)), B = CFG.bs;
    const X = new Float64Array(B * P), Y = new Int32Array(B);
    const Z = LAY.map(L => new Float64Array(B * L.co * L.n)), XH = LAY.map(L => new Float64Array(B * L.co * L.n)), A = LAY.map(L => new Float64Array(B * L.co * L.n));
    const DA = LAY.map(L => new Float64Array(B * L.co * L.n));
    const p0 = new Float64Array(B * C1 * P2), idx = new Int32Array(B * C1 * P2), dp0 = new Float64Array(B * C1 * P2);
    const gp = new Float64Array(B * C2), st = adamState(net, TRAIN_KEYS);
    const IS = LAY.map(L => new Float64Array(L.co));
    const G = {}; TRAIN_KEYS.forEach(k => { G[k] = new Float64Array(net[k].length); });
    function bnFwd(l) {
      const L = LAY[l], z = Z[l], xh = XH[l], a = A[l], n = L.n, N = B * n, gam = net["g" + l], bet = net["be" + l], rm = net["rm" + l], rv = net["rv" + l];
      for (let c = 0; c < L.co; c++) {
        let s = 0, s2 = 0;
        for (let b = 0; b < B; b++) { const o = (b * L.co + c) * n; for (let p = 0; p < n; p++) { const v = z[o + p]; s += v; s2 += v * v; } }
        const m = s / N, va = Math.max(0, s2 / N - m * m), iv = 1 / Math.sqrt(va + EPS);
        IS[l][c] = iv; rm[c] = 0.9 * rm[c] + 0.1 * m; rv[c] = 0.9 * rv[c] + 0.1 * va * N / (N - 1);
        for (let b = 0; b < B; b++) { const o = (b * L.co + c) * n; for (let p = 0; p < n; p++) { const h = (z[o + p] - m) * iv; xh[o + p] = h; const y = gam[c] * h + bet[c]; a[o + p] = y > 0 ? y : 0; } }
      }
    }
    function bnBack(l) {
      const L = LAY[l], da = DA[l], xh = XH[l], a = A[l], n = L.n, N = B * n, gam = net["g" + l];
      for (let c = 0; c < L.co; c++) {
        let sd = 0, sdx = 0;
        for (let b = 0; b < B; b++) { const o = (b * L.co + c) * n; for (let p = 0; p < n; p++) { const dy = a[o + p] > 0 ? da[o + p] : 0; da[o + p] = dy; sd += dy; sdx += dy * xh[o + p]; } }
        G["g" + l][c] += sdx; G["be" + l][c] += sd;
        const k = gam[c] * IS[l][c] / N;
        for (let b = 0; b < B; b++) { const o = (b * L.co + c) * n; for (let p = 0; p < n; p++) da[o + p] = k * (N * da[o + p] - sd - xh[o + p] * sdx); }
      }
    }
    const sub = (arr, b, len) => arr.subarray(b * len, (b + 1) * len);
    const lg = new Float64Array(K), e = new Float64Array(K);
    function step(lr) {
      for (let b = 0; b < B; b++) Y[b] = sample(u, g, sub(X, b, P));
      for (let b = 0; b < B; b++) conv(sub(X, b, P), 1, net.w0, C1, S, null, sub(Z[0], b, C1 * P));
      bnFwd(0);
      for (let b = 0; b < B; b++) maxPool(sub(A[0], b, C1 * P), C1, sub(p0, b, C1 * P2), sub(idx, b, C1 * P2));
      for (let b = 0; b < B; b++) conv(sub(p0, b, C1 * P2), C1, net.w1, C1, H2, null, sub(Z[1], b, C1 * P2));
      bnFwd(1);
      for (let b = 0; b < B; b++) conv(sub(A[1], b, C1 * P2), C1, net.w2, C2, H2, null, sub(Z[2], b, C2 * P2));
      bnFwd(2);
      TRAIN_KEYS.forEach(k => G[k].fill(0)); let loss = 0;
      for (let b = 0; b < B; b++) {
        for (let c = 0; c < C2; c++) { let s = 0; const o = (b * C2 + c) * P2; for (let p = 0; p < P2; p++) s += A[2][o + p]; gp[b * C2 + c] = s / P2; }
        let mx = -1e9;
        for (let k = 0; k < K; k++) { let s = net.bf[k]; for (let c = 0; c < C2; c++) s += net.wf[k * C2 + c] * gp[b * C2 + c]; lg[k] = s; if (s > mx) mx = s; }
        let se = 0; for (let k = 0; k < K; k++) { e[k] = Math.exp(lg[k] - mx); se += e[k]; }
        loss -= Math.log(e[Y[b]] / se) / B;
        for (let c = 0; c < C2; c++) {
          let dg = 0;
          for (let k = 0; k < K; k++) { const d = (e[k] / se - (k === Y[b] ? 1 : 0)) / B; dg += d * net.wf[k * C2 + c]; G.wf[k * C2 + c] += d * gp[b * C2 + c]; }
          const o = (b * C2 + c) * P2; for (let p = 0; p < P2; p++) DA[2][o + p] = dg / P2;
        }
        for (let k = 0; k < K; k++) G.bf[k] += (e[k] / se - (k === Y[b] ? 1 : 0)) / B;
      }
      bnBack(2);
      for (let b = 0; b < B; b++) convBack(sub(A[1], b, C1 * P2), C1, net.w2, C2, H2, sub(DA[2], b, C2 * P2), G.w2, sub(DA[1], b, C1 * P2), LAY[2].mask);
      bnBack(1);
      for (let b = 0; b < B; b++) convBack(sub(p0, b, C1 * P2), C1, net.w1, C1, H2, sub(DA[1], b, C1 * P2), G.w1, sub(dp0, b, C1 * P2), LAY[1].mask);
      DA[0].fill(0);
      for (let b = 0; b < B; b++) for (let o = 0; o < C1 * P2; o++) DA[0][b * C1 * P + idx[b * C1 * P2 + o]] += dp0[b * C1 * P2 + o];
      bnBack(0);
      for (let b = 0; b < B; b++) convBack(sub(X, b, P), 1, net.w0, C1, S, sub(DA[0], b, C1 * P), G.w0, null, null);
      adamStep(net, G, st, TRAIN_KEYS, lr, TMASK);
      return loss;
    }
    return step;
  }

  /* ---------- folded network (the inference graph): conv+bias, relu (pool after layer 0), GAP, fc ---------- */
  function fold(net) {
    const f = { wf: Float64Array.from(net.wf), bf: Float64Array.from(net.bf) };
    LAY.forEach((L, l) => {
      const w = new Float64Array(L.nw), b = new Float64Array(L.co), per = L.ci * 9;
      for (let c = 0; c < L.co; c++) { const k = net["g" + l][c] / Math.sqrt(net["rv" + l][c] + EPS); for (let j = 0; j < per; j++) w[c * per + j] = net["w" + l][c * per + j] * k; b[c] = net["be" + l][c] - k * net["rm" + l][c]; }
      f["w" + l] = w; f["b" + l] = b;
    });
    return f;
  }
  const FKEYS = ["w0", "b0", "w1", "b1", "w2", "b2", "wf", "bf"], WKEYS = ["w0", "w1", "w2", "wf"];
  const ROWS = { w0: C1, w1: C1, w2: C2, wf: K }, FMASK = { w0: LAY[0].mask, w1: LAY[1].mask, w2: LAY[2].mask };
  const cloneF = f => { const c = {}; FKEYS.forEach(k => { c[k] = Float64Array.from(f[k]); }); return c; };

  /* symmetric weight quantization, per tensor or per output channel */
  function quantW(w, rows, bits, perCh) {
    const q = new Float64Array(w.length), qm = Math.pow(2, bits - 1) - 1, n = w.length / rows;
    const scale = (lo, hi) => { let m = 0; for (let j = lo; j < hi; j++) m = Math.max(m, Math.abs(w[j])); return (m || 1e-12) / qm; };
    const sT = perCh ? 0 : scale(0, w.length);
    for (let r = 0; r < rows; r++) { const s = perCh ? scale(r * n, (r + 1) * n) : sT; for (let j = r * n; j < (r + 1) * n; j++) q[j] = s * Math.max(-qm, Math.min(qm, Math.round(w[j] / s))); }
    return q;
  }
  function quantNet(f, bits, perCh) { const q = cloneF(f); WKEYS.forEach(k => { q[k] = quantW(f[k], ROWS[k], bits, perCh); }); return q; }
  /* asymmetric 8-bit activation fake-quantization over a fixed calibrated range */
  function aq(v, r) { const t = Math.round((Math.min(r.hi, Math.max(r.lo, v)) - r.lo) / r.s); return r.lo + t * r.s; }
  function mkRange(lo, hi, bits) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); const s = (hi - lo) / (Math.pow(2, bits) - 1) || 1e-12; const z = Math.round(-lo / s); lo = -z * s; return { lo, hi: lo + s * (Math.pow(2, bits) - 1), s }; }
  const newBuf = () => ({ xi: new Float64Array(P), a0: new Float64Array(C1 * P), p0: new Float64Array(C1 * P2), idx: new Int32Array(C1 * P2), a1: new Float64Array(C1 * P2), a2: new Float64Array(C2 * P2), gp: new Float64Array(C2), lg: new Float64Array(K) });
  /* forward of the folded net for one image; R = activation ranges (8-bit) or null for float */
  function fwdF(f, x, R, buf) {
    for (let i = 0; i < P; i++) buf.xi[i] = R ? aq(x[i], R.x) : x[i];
    const act = (a, r) => { for (let i = 0; i < a.length; i++) { const v = a[i] > 0 ? a[i] : 0; a[i] = r ? aq(v, r) : v; } };
    conv(buf.xi, 1, f.w0, C1, S, f.b0, buf.a0); act(buf.a0, R && R.a0);
    maxPool(buf.a0, C1, buf.p0, buf.idx);
    conv(buf.p0, C1, f.w1, C1, H2, f.b1, buf.a1); act(buf.a1, R && R.a1);
    conv(buf.a1, C1, f.w2, C2, H2, f.b2, buf.a2); act(buf.a2, R && R.a2);
    for (let c = 0; c < C2; c++) { let s = 0; for (let p = 0; p < P2; p++) s += buf.a2[c * P2 + p]; buf.gp[c] = R ? aq(s / P2, R.g) : s / P2; }
    for (let k = 0; k < K; k++) { let s = f.bf[k]; for (let c = 0; c < C2; c++) s += f.wf[k * C2 + c] * buf.gp[c]; buf.lg[k] = s; }
    return buf.lg;
  }
  function calibrate(f, cal) {
    const mm = { x: [0, 0], a0: [0, 0], a1: [0, 0], a2: [0, 0], g: [0, 0] }, buf = newBuf();
    const up = (k, arr) => { for (const v of arr) { if (v < mm[k][0]) mm[k][0] = v; if (v > mm[k][1]) mm[k][1] = v; } };
    for (const { x } of cal) { fwdF(f, x, null, buf); up("x", buf.xi); up("a0", buf.a0); up("a1", buf.a1); up("a2", buf.a2); up("g", buf.gp); }
    const r = {}; Object.keys(mm).forEach(k => { r[k] = mkRange(mm[k][0], mm[k][1], 8); }); return r;
  }
  function accF(f, test, R) {
    const buf = newBuf(); let ok = 0;
    for (const { x, y } of test) { const lg = fwdF(f, x, R, buf); let bk = 0; for (let k = 1; k < K; k++) if (lg[k] > lg[bk]) bk = k; if (bk === y) ok++; }
    return ok / test.length;
  }

  /* fine-tune the folded net: QAT (opt.bits: fake-quantized weights, straight-through estimator, 8-bit activations
     over the calibrated ranges), or masked float training (opt.mask) */
  function makeFT(f0, seed, opt) {
    const f = cloneF(f0), st = adamState(f, FKEYS), u = rngU(seed * 23 + 7), g = gauss(rngU(seed * 29 + 3));
    const B = CFG.bs, x = new Float64Array(P), buf = newBuf(), R = opt.ranges || null;
    const G = {}; FKEYS.forEach(k => { G[k] = new Float64Array(f[k].length); });
    const da2 = new Float64Array(C2 * P2), da1 = new Float64Array(C1 * P2), dp0 = new Float64Array(C1 * P2), da0 = new Float64Array(C1 * P), e = new Float64Array(K), dgp = new Float64Array(C2);
    const mask = {}; WKEYS.forEach(k => { mask[k] = Uint8Array.from(f[k], (_, j) => (FMASK[k] ? FMASK[k][j] : 1) && (!opt.mask || opt.mask[k][j]) ? 1 : 0); });
    const pass = (v, r) => v > 0 && (!r || v < r.hi);
    let s = 0;
    function step() {
      FKEYS.forEach(k => G[k].fill(0));
      const fq = opt.bits ? quantNet(f, opt.bits, opt.perCh) : f;
      for (let b = 0; b < B; b++) {
        const y = sample(u, g, x), lg = fwdF(fq, x, R, buf);
        let mx = -1e9; for (let k = 0; k < K; k++) mx = Math.max(mx, lg[k]);
        let se = 0; for (let k = 0; k < K; k++) { e[k] = Math.exp(lg[k] - mx); se += e[k]; }
        dgp.fill(0);
        for (let k = 0; k < K; k++) { const d = (e[k] / se - (k === y ? 1 : 0)) / B; G.bf[k] += d; for (let c = 0; c < C2; c++) { G.wf[k * C2 + c] += d * buf.gp[c]; dgp[c] += d * fq.wf[k * C2 + c]; } }
        for (let c = 0; c < C2; c++) { const gv = buf.gp[c], d = R && (gv >= R.g.hi) ? 0 : dgp[c] / P2; for (let p = 0; p < P2; p++) da2[c * P2 + p] = pass(buf.a2[c * P2 + p], R && R.a2) ? d : 0; }
        for (let c = 0; c < C2; c++) { let t = 0; for (let p = 0; p < P2; p++) t += da2[c * P2 + p]; G.b2[c] += t; }
        convBack(buf.a1, C1, fq.w2, C2, H2, da2, G.w2, da1, FMASK.w2);
        for (let i = 0; i < C1 * P2; i++) if (!pass(buf.a1[i], R && R.a1)) da1[i] = 0;
        for (let c = 0; c < C1; c++) { let t = 0; for (let p = 0; p < P2; p++) t += da1[c * P2 + p]; G.b1[c] += t; }
        convBack(buf.p0, C1, fq.w1, C1, H2, da1, G.w1, dp0, FMASK.w1);
        da0.fill(0); for (let o = 0; o < C1 * P2; o++) da0[buf.idx[o]] += dp0[o];
        for (let i = 0; i < C1 * P; i++) if (!pass(buf.a0[i], R && R.a0)) da0[i] = 0;
        for (let c = 0; c < C1; c++) { let t = 0; for (let p = 0; p < P; p++) t += da0[c * P + p]; G.b0[c] += t; }
        convBack(buf.xi, 1, fq.w0, C1, S, da0, G.w0, null, null);
      }
      adamStep(f, G, st, FKEYS, CFG.ftLr, mask);
      s++;
    }
    return { f, step, done: () => s >= CFG.ftSteps, finalNet: () => opt.bits ? quantNet(f, opt.bits, opt.perCh) : f };
  }
  function fineTune(f0, seed, opt) { const t = makeFT(f0, seed, opt); while (!t.done()) t.step(); return t.f; }
  /* magnitude pruning: the same fraction of the real (unmasked) weights in each layer except the first conv */
  function prune(f, sp) {
    const c = cloneF(f), mask = {}; WKEYS.forEach(k => { mask[k] = new Uint8Array(c[k].length).fill(1); });
    ["w1", "w2", "wf"].forEach(k => {
      const ids = Array.from(c[k].keys()).filter(j => !FMASK[k] || FMASK[k][j]).sort((a, b) => Math.abs(c[k][a]) - Math.abs(c[k][b]));
      const kc = Math.round(sp * ids.length);
      for (let i = 0; i < kc; i++) { c[k][ids[i]] = 0; mask[k][ids[i]] = 0; }
    });
    return { c, mask };
  }
  function makeSet(n, seed) { const u = rngU(seed), g = gauss(rngU(seed + 1)), out = []; for (let i = 0; i < n; i++) { const x = new Float64Array(P); const y = sample(u, g, x); out.push({ x, y }); } return out; }
  const chanRange = (w, rows) => { const n = w.length / rows, r = []; for (let i = 0; i < rows; i++) { let m = 0; for (let j = i * n; j < (i + 1) * n; j++) m = Math.max(m, Math.abs(w[j])); r.push(m); } return r; };
  return { CFG, LAY, makeNet, makeTrainer, fold, quantNet, calibrate, accF, fineTune, makeFT, prune, makeSet, chanRange, C1, C2, K, S, P, sample };
})();

/* ================= live lab: PTQ, QAT and pruning on a tiny CNN ================= */
const Cl = (function () {
  const BITS = [8, 4, 3, 2];
  let seed = 1, net = null, trainer = null, s = 0, raf = 0, running = false, view = 0;
  let F = null, R = null, test = null, res = {}, jobs = [], cur = null, dwRange = null, phase = "idle";
  function reset() {
    stop();
    net = LC.makeNet(seed * 13 + 1); trainer = LC.makeTrainer(net, seed); s = 0; res = {}; jobs = []; cur = null; F = null; dwRange = null; phase = "idle";
    test = LC.makeSet(LC.CFG.nTest, seed * 7 + 3);
    render();
  }
  function planJobs() {
    const cal = LC.makeSet(LC.CFG.nCal, seed * 31 + 5);
    F = LC.fold(net); R = LC.calibrate(F, cal); dwRange = LC.chanRange(F.w1, LC.C1);
    jobs.push({ k: "float", run: () => LC.accF(F, test, null) });
    BITS.forEach(b => [0, 1].forEach(pc => jobs.push({ k: `P${b}${pc ? "c" : "t"}`, run: () => LC.accF(LC.quantNet(F, b, pc), test, R) })));
    [4, 3, 2].forEach(b => jobs.push({ k: `Q${b}c`, ft: () => LC.makeFT(F, seed, { bits: b, perCh: 1, ranges: R }), evalR: R }));
    jobs.push({ k: "Q4t", ft: () => LC.makeFT(F, seed, { bits: 4, perCh: 0, ranges: R }), evalR: R });
    [0.5, 0.7, 0.9].forEach(sp => {
      const key = Math.round(sp * 100);
      jobs.push({ k: `S${key}`, run: () => { const p = LC.prune(F, sp); jobs.find(j => j.k === `S${key}f`).pr = p; return LC.accF(p.c, test, null); } });
      jobs.push({ k: `S${key}f`, ft: function () { return LC.makeFT(this.pr.c, seed + 100, { mask: this.pr.mask }); }, evalR: null });
    });
  }
  function frame() {
    const t0 = performance.now();
    while (performance.now() - t0 < 14) {
      if (s < LC.CFG.steps) { trainer(LC.CFG.lr); s++; if (s === LC.CFG.steps) { phase = "after"; planJobs(); } continue; }
      if (cur) { cur.t.step(); if (cur.t.done()) { res[cur.k] = LC.accF(cur.t.finalNet(), test, cur.evalR); cur = null; } continue; }
      if (!jobs.length) break;
      const j = jobs.shift();
      if (j.run) res[j.k] = j.run(); else cur = { k: j.k, t: j.ft.call(j), evalR: j.evalR };
    }
    render();
    if (s < LC.CFG.steps || cur || jobs.length) raf = requestAnimationFrame(frame);
    else { running = false; raf = 0; phase = "done"; $("#clRun").textContent = "Train again"; render(); }
  }
  function run() { if (phase === "done") reset(); running = true; phase = "train"; $("#clRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#clRun"); if (b) b.textContent = "Train"; }

  function axes(svg, x0, x1, y0, y1, Y) {
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
  }
  function render() {
    const svg = $("#svgClA"), svg2 = $("#svgClB"); svg.innerHTML = ""; svg2.innerHTML = "";
    const x0 = 40, x1 = 352, y0 = 22, y1 = 200, Y = v => y1 - Math.max(0, Math.min(1, v)) * (y1 - y0);
    const cols = { t: css("--muted"), c: css("--accent"), q: css("--good"), raw: css("--muted"), ft: css("--accent") };
    if (view === 0) {
      txt(svg, { x: 4, y: 13, class: "rs-t" }, "test accuracy after quantization");
      axes(svg, x0, x1, y0, y1, Y);
      if (res.float !== undefined) { svgEl("line", { x1: x0, y1: Y(res.float), x2: x1, y2: Y(res.float), stroke: css("--ink"), "stroke-dasharray": "4 3" }, svg); }
      svgEl("line", { x1: x0, y1: Y(0.25), x2: x1, y2: Y(0.25), stroke: css("--bad"), "stroke-dasharray": "2 3" }, svg);
      txt(svg, { x: x1, y: Y(0.25) - 4, "text-anchor": "end", class: "rs-n" }, "chance");
      const gw = (x1 - x0) / 4, bw = gw * 0.24;
      BITS.forEach((b, i) => {
        const gx = x0 + i * gw + gw * 0.12;
        [["P" + b + "t", cols.t], ["P" + b + "c", cols.c], ["Q" + b + "c", cols.q]].forEach(([k, col], j) => {
          const v = res[k]; if (v === undefined) return;
          svgEl("rect", { x: gx + j * bw, y: Y(v), width: bw - 2, height: y1 - Y(v), fill: col, rx: 1.5 }, svg);
        });
        txt(svg, { x: x0 + i * gw + gw / 2, y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, b + " bits");
      });
      txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, b8note());
      /* right: depthwise channel ranges */
      txt(svg2, { x: 4, y: 13, class: "rs-t" }, "depthwise channels after BN folding");
      if (dwRange) {
        const mx = Math.max(...dwRange), mn = Math.min(...dwRange), lmax = Math.ceil(Math.log10(mx) + 0.05), lmin = Math.floor(Math.log10(Math.min(mn, mx / 7 / 2)) - 0.05);
        const YL = v => y1 - (Math.log10(v) - lmin) / (lmax - lmin) * (y1 - y0);
        for (let l = lmin; l <= lmax; l++) { svgEl("line", { x1: x0, y1: YL(Math.pow(10, l)), x2: x1, y2: YL(Math.pow(10, l)), stroke: css("--line"), "stroke-width": 0.5 }, svg2); txt(svg2, { x: x0 - 5, y: YL(Math.pow(10, l)) + 4, "text-anchor": "end", class: "rs-n" }, l === 0 ? "1" : "1e" + l); }
        const half = mx / 7 / 2, bw2 = (x1 - x0) / dwRange.length;
        dwRange.forEach((v, c) => { svgEl("rect", { x: x0 + c * bw2 + 3, y: YL(v), width: bw2 - 6, height: y1 - YL(v), fill: v < half ? css("--bad") : css("--accent"), rx: 1.5 }, svg2); txt(svg2, { x: x0 + c * bw2 + bw2 / 2, y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, String(c + 1)); });
        svgEl("line", { x1: x0, y1: YL(half), x2: x1, y2: YL(half), stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg2);
        txt(svg2, { x: x1, y: YL(half) - 4, "text-anchor": "end", class: "rs-n" }, "half a 4-bit per-tensor step");
        txt(svg2, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, `largest |w| per channel · spread ${(mx / mn).toFixed(0)}×`);
      } else txt(svg2, { x: 4, y: 40, class: "rs-n" }, "available after training");
    } else {
      txt(svg, { x: 4, y: 13, class: "rs-t" }, "test accuracy after pruning");
      axes(svg, x0, x1, y0, y1, Y);
      svgEl("line", { x1: x0, y1: Y(0.25), x2: x1, y2: Y(0.25), stroke: css("--bad"), "stroke-dasharray": "2 3" }, svg);
      txt(svg, { x: x0 + 4, y: Y(0.25) - 4, class: "rs-n" }, "chance");
      const SP = [0, 50, 70, 90], X = v => x0 + 10 + v / 90 * (x1 - x0 - 20);
      SP.forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, v + "%"));
      txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "weights removed (layers 2–4) →");
      [["raw", "", cols.raw, "4 3"], ["ft", "f", cols.ft, ""]].forEach(([nm, suf, col, dash]) => {
        const pts = SP.map(v => [v, v === 0 ? res.float : res["S" + v + suf]]).filter(p => p[1] !== undefined);
        if (pts.length) { let d = ""; pts.forEach((p, i) => { d += (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash }, svg); pts.forEach(p => svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: 3, fill: col }, svg)); }
      });
      txt(svg2, { x: 4, y: 13, class: "rs-t" }, "weights left per layer");
      const L = [["3×3 conv", 72, false], ["depthwise", 72, true], ["1×1 conv", 128, true], ["linear", 64, true]];
      const gw = (x1 - x0) / 4, YB = v => y1 - v / 128 * (y1 - y0);
      [0, 32, 64, 96, 128].forEach(v => { svgEl("line", { x1: x0, y1: YB(v), x2: x1, y2: YB(v), stroke: css("--line"), "stroke-width": 0.5 }, svg2); txt(svg2, { x: x0 - 5, y: YB(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
      const tints = [css("--ink"), css("--accent"), css("--hot"), css("--bad")];
      L.forEach(([nm, n, pr], i) => {
        [0, 0.5, 0.7, 0.9].forEach((sp, j) => { const left = pr ? n - Math.round(sp * n) : n, bx = x0 + i * gw + gw * 0.1 + j * gw * 0.2; svgEl("rect", { x: bx, y: YB(left), width: gw * 0.18, height: y1 - YB(left), fill: tints[j], "fill-opacity": 0.8, rx: 1 }, svg2); });
        txt(svg2, { x: x0 + i * gw + gw / 2, y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, nm);
      });
      txt(svg2, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "bars: 0%, 50%, 70%, 90% pruned");
    }
    const key = (c, l, bar, dash) => `<span class="rs-key"><i style="${bar ? `border-top:8px solid ${c};width:10px` : `border-top:2px ${dash ? "dashed" : "solid"} ${c}`}"></i>${l}</span>`;
    $("#clLeg").innerHTML = view === 0
      ? [key(cols.t, "PTQ, scale per tensor", 1), key(cols.c, "PTQ, scale per channel", 1), key(cols.q, "QAT, scale per channel", 1), key(css("--ink"), "float", 0, 1)].join("")
      : [key(cols.raw, "pruned, no fine-tuning", 0, 1), key(cols.ft, "pruned, then 150 fine-tuning steps", 0)].join("");
    const p = k => pct(res[k]);
    let status;
    if (phase === "idle") status = "press Train";
    else if (s < LC.CFG.steps) status = `training: step ${s} of ${LC.CFG.steps}`;
    else if (phase !== "done") status = `evaluating: ${Object.keys(res).length} of 19 results`;
    else status = `done · seed ${seed}`;
    $("#clRes").innerHTML = view === 0 ? resCells([
      ["Float (BN folded)", p("float"), status],
      ["8-bit PTQ", `${p("P8t")} · ${p("P8c")}`, "per tensor · per channel"],
      ["4-bit PTQ", `${p("P4t")} · ${p("P4c")}`, "per tensor · per channel"],
      ["2-bit: PTQ → QAT", `${p("P2c")} → ${p("Q2c")}`, `per channel · 4-bit QAT per tensor: ${p("Q4t")}`]
    ]) : resCells([
      ["Float (BN folded)", p("float"), status],
      ["50% pruned", `${p("S50")} → ${p("S50f")}`, "no fine-tuning → fine-tuned"],
      ["70% pruned", `${p("S70")} → ${p("S70f")}`, "no fine-tuning → fine-tuned"],
      ["90% pruned", `${p("S90")} → ${p("S90f")}`, "depthwise keeps 7 of 72 weights"]
    ]);
  }
  function b8note() { return "bars: PTQ per tensor · PTQ per channel · QAT per channel"; }
  function init() {
    $("#clRun").addEventListener("click", () => { if (!running) run(); });
    $("#clSeed").addEventListener("click", () => { seed++; reset(); run(); });
    segInit("clV", view, v => { view = v; render(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, _state: () => ({ seed, s, phase, res }) };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["OBD saliency", "δL ≈ ½·h_kk·w_k²: the loss increase from deleting weight k, from the second-order Taylor expansion at a minimum with a diagonal Hessian."],
  ["OBS saliency", "L_q = w_q² / (2[H⁻¹]_qq), with all other weights moved by δw = −(w_q/[H⁻¹]_qq)·H⁻¹e_q. Never larger than OBD's; equal when H is diagonal."],
  ["Magnitude pruning (Han 2015)", "Prune small weights, retrain with the mask fixed, iterate: AlexNet 61 M → 6.7 M (9×), VGG-16 138 M → 10.3 M (13×). Iterating gave 9× against 5× one-shot."],
  ["Deep Compression", "Prune → k-means weight sharing (8-bit conv, 5-bit FC indices) → Huffman. AlexNet 240 → 6.9 MB (35×), VGG-16 552 → 11.3 MB (49×). A file-size result."],
  ["Unstructured vs structured", "Unstructured: scattered zeros, high sparsity, ≈1× on dense kernels (index bytes, irregular access). Structured: whole filters or channels, a smaller dense network that is faster everywhere."],
  ["2:4 sparsity", "At least 2 zeros in every 4 consecutive weights; 2 values + 2-bit positions (36 vs 64 bits in FP16). Up to 2× on the GEMMs on Ampere+ sparse tensor cores; ResNet-50 76.1 → 76.2%."],
  ["Lottery ticket vs Rethinking", "Tickets: sparse subnetworks that train well from their original init (small nets; large ones need rewinding). Rethinking: for structured pruning, training the small architecture from scratch at equal compute matches; pruning finds widths."],
  ["Affine quantization", "r = S(q − Z); S = (max − min)/(2ᵇ − 1), Z = round(−min/S). Z is an integer so real 0 is exact (padding, ReLU)."],
  ["Error per bit", "Rounding noise variance S²/12; each bit halves S: +6.02 dB SQNR. 8 → 4 bits loses 24 dB."],
  ["Per-channel scales", "BN folding gives each output channel its own γ/σ. Per-tensor PTQ: MobileNet v1 0.1% top-1; per-channel 70.3% (float 70.9%). Cross-layer equalization is the per-tensor fix."],
  ["Integer matmul", "q₃ = Z₃ + M·Σ(q₁ − Z₁)(q₂ − Z₂), M = S₁S₂/S₃ = M₀·2⁻ⁿ with M₀ ∈ [0.5, 1); INT32 accumulation and bias (scale S₁S₂)."],
  ["QAT and the STE", "Fake-quantize in the forward pass; backward treats round() as identity inside the range, 0 when clipped. BN folded with running stats, frozen later. LSQ also learns the step."],
  ["Distillation for compression", "Hints (FitNets) and attention maps match features; a too-large teacher can hurt (teacher assistant). Order: architecture → distill → prune → quantize last, validate per class and slice."]
];

/* ================= questions ================= */
const QS = [
  { id: "speed", type: "single", diff: 1,
    stem: "<p>You prune 80% of a CNN's weights by magnitude (unstructured) and fine-tune. Accuracy is unchanged. On a standard GPU running dense cuDNN kernels, how much faster is inference?</p>",
    options: [
      ["About 5×, because only 20% of the weights remain", "Wrong: the zeros sit at scattered positions, and dense kernels multiply them like any other number."],
      ["About the same, unless a runtime uses sparse kernels or the zeros follow a hardware pattern such as 2:4", "Correct: unstructured sparsity saves storage (with a compressed format), not time on dense hardware."],
      ["Always slower, because of the sparse format", "Wrong: with dense kernels nothing changes; it is only slower if you switch to sparse kernels at too low a sparsity."],
      ["About 2×, because 2:4 tensor cores skip zeros", "Wrong: 2:4 needs exactly that pattern (2 zeros in every group of 4) and supporting hardware; random zeros do not qualify."]
    ], correct: [1],
    explain: "<p>Structured pruning (removing filters or channels) gives a smaller dense network that is faster on any hardware. Elsen et al. needed 85–90% sparsity and hand-written ARM kernels to get 1.3–2.4× on phones.</p>" },
  { id: "zero", type: "single", diff: 1,
    stem: "<p>Why is the zero-point Z an integer in the affine scheme r = S(q − Z)?</p>",
    options: [
      ["To save memory", "Wrong: Z is one number per tensor or channel; its type does not change the memory used."],
      ["So that the real value 0 is represented exactly, which matters for zero padding, ReLU outputs and pruned weights", "Correct: an inexact zero would add the same bias at every padded position, a systematic error."],
      ["Because the scale S must be a power of two", "Wrong: S can be any positive real; it is the multiplier M = S₁S₂/S₃ that is stored as M₀·2⁻ⁿ."],
      ["To make the quantization symmetric", "Wrong: symmetric quantization uses Z = 0; an integer Z is what allows asymmetric ranges."]
    ], correct: [1],
    explain: "<p>Rounding Z moves the range by less than half a step, a negligible price for an exact zero.</p>" },
  { id: "zp", type: "numeric", diff: 1,
    stem: "<p>Activations range over [−1, 3]. With 8-bit asymmetric quantization (integers 0…255), what is the zero-point Z?</p>",
    answer: 64, tol: 0.5, unit: "",
    mistakes: { 128: "That is the middle of the integer range, right only for a range symmetric around 0. Here S = 4/255 and Z = round(1/S) = round(63.75).", 63.75: "The zero-point must be an integer so that real 0 is exactly representable: round it to 64.", 127: "That is the symmetric signed maximum, not a zero-point." },
    explain: "<p>S = 4/255 ≈ 0.0157; Z = round(1/0.0157) = round(63.75) = 64. Real 0 maps to integer 64.</p>" },
  { id: "db", type: "numeric", diff: 1,
    stem: "<p>Going from 8-bit to 4-bit uniform quantization of the same range, approximately how many dB of SQNR are lost?</p>",
    answer: 24, tol: 0.6, unit: "dB",
    mistakes: { 6: "That is one bit. Four bits are removed: 4 × 6.02 dB.", 12: "That is two bits; the error power grows 4× per bit removed, 256× for four bits.", 3: "Each bit is 6.02 dB (a factor 4 in power), not 3 dB." },
    explain: "<p>Each bit halves the step S and divides the error power S²/12 by 4: 10·log₁₀4 = 6.02 dB per bit. Four bits ≈ 24 dB, a factor of 256 in error power.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Optimal Brain Damage", "Deep Compression", "Jacob et al.: integer-only inference and QAT", "The lottery ticket hypothesis (arXiv)", "AdaRound", "LLM.int8()"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "<p>1989 → 2015 → December 2017 → March 2018 → 2020 → 2022.</p>" },
  { id: "perch", type: "single", diff: 2,
    stem: "<p>Per-tensor 8-bit post-training quantization reduced MobileNet v1 to 0.1% top-1, while ResNet-50 lost 0.2 points. With per-channel weight scales MobileNet kept 70.3%. What explains the difference?</p>",
    options: [
      ["MobileNet has too few parameters to be represented in 8 bits", "Wrong: the number of parameters is not the issue; per-channel scales fix it with the same 8 bits."],
      ["After BN folding, MobileNet's depthwise channels have very different weight ranges; one scale sized for the largest channel rounds the small channels' weights to a few levels or to zero", "Correct: each depthwise channel gets its own γ/σ, and some are huge. Per-channel scales fit each channel."],
      ["Depthwise convolutions cannot be computed with integers", "Wrong: they run in INT8 on every mobile runtime, with per-channel scales."],
      ["Its activations overflow the INT32 accumulator", "Wrong: a 3×3 depthwise sum has 9 products, far from any overflow; the white paper attributes most of the loss to weight quantization."]
    ], correct: [1],
    explain: "<p>Cross-layer equalization is the other fix: it rescales channels between consecutive layers so per-tensor scales work (MobileNetV2: 0.12% → 69.91% per-tensor INT8).</p>" },
  { id: "qat", type: "multi", diff: 2,
    stem: "<p>Which statements about PTQ and QAT are correct? Select all that apply.</p>",
    options: [
      ["PTQ needs only a small calibration set and no gradient training of the weights (plain PTQ)", "Correct: ranges are set from statistics; methods like AdaRound add a light layer-wise optimization, still without labels."],
      ["QAT simulates quantization in the forward pass and passes gradients through rounding with a straight-through estimator", "Correct."],
      ["QAT usually recovers more accuracy than PTQ, especially below 8 bits and for small models", "Correct: e.g. EfficientDet-D1 with 4-bit weights: 0.31 mAP with PTQ, 35.34 with QAT (float 40.08) in Nagel et al."],
      ["A QAT model runs faster than a PTQ model on the same hardware", "Wrong: both produce the same kind of integer model; QAT only changes the weights and ranges."],
      ["QAT can fix any per-tensor scale problem, so per-channel scales are unnecessary with QAT", "Wrong: QAT helps a lot (MobileNet v1 per-tensor 70.0%), but per-channel is still better (70.7%), and when whole channels round to zero, as in the live lab's worst seed, the forward pass has nothing to correct."]
    ], correct: [0, 1, 2],
    explain: "<p>Start with PTQ (per-channel weights, good calibration); escalate to mixed precision or QAT when the drop is unacceptable.</p>" },
  { id: "fold", type: "numeric", diff: 2,
    stem: "<p>A convolution with bias b = 0 is followed by BatchNorm with γ = 1.5, β = 0.1, running mean μ = 0.6 and running variance σ² = 0.09 (ignore ε). What is the folded bias b′?</p>",
    answer: -2.9, tol: 0.01, unit: "",
    mistakes: { "-0.8": "You forgot to divide by σ = 0.3: b′ = β + γ(b − μ)/σ.", 3.1: "Sign error: (b − μ) = −0.6.", 0.1: "The mean subtraction moves into the bias: b′ = 0.1 + 1.5 × (−0.6)/0.3.", "-9.9": "Divide by σ = 0.3, not by σ² = 0.09." },
    explain: "<p>b′ = 0.1 + 1.5 × (0 − 0.6)/0.3 = 0.1 − 3 = −2.9. The weights are multiplied by γ/σ = 5, which is how one channel's folded weights can end up much larger than another's.</p>" },
  { id: "calib", type: "single", diff: 2,
    stem: "<p>A layer's activations are mostly in [0, 2], but a few calibration images produce values up to 40. You quantize to 8 bits with min–max calibration. What happens, and what is the usual fix?</p>",
    options: [
      ["Nothing; min–max is optimal because it never clips", "Wrong: it minimizes clipping error only. The total error also has rounding error, which grows with the range."],
      ["The step is set by the rare outliers (40/255 ≈ 0.16), so the typical values get about 13 levels; percentile, MSE or entropy calibration clips the outliers for a lower total error", "Correct: the clipping trade-off of M3."],
      ["The outliers overflow to infinity", "Wrong: they define the range, so they fit by construction."],
      ["The zero-point becomes negative", "Wrong: for [0, 40] the zero-point is 0; zero-points always lie inside the integer range."]
    ], correct: [1],
    explain: "<p>At 4 bits the difference is dramatic: in Nagel et al., ResNet-18 with 4-bit activations got 18.82% with min–max and 31.40% with MSE (59.07% with a cross-entropy criterion for the last layer).</p>" },
  { id: "faster", type: "multi", diff: 2,
    stem: "<p>A phone NPU runs dense INT8 kernels only. Which changes can make a float CNN faster on it? Select all that apply.</p>",
    options: [
      ["INT8 quantization of weights and activations", "Correct: it is what the NPU runs; 4× fewer bytes and fast integer units."],
      ["Structured pruning of 40% of the channels, then fine-tuning", "Correct: a narrower dense network has fewer MACs and bytes on any hardware."],
      ["Unstructured magnitude pruning to 90%, then fine-tuning", "Wrong: dense INT8 kernels multiply the zeros anyway; only storage shrinks (with compression)."],
      ["2:4 semi-structured sparsity", "Wrong: 2:4 needs sparse tensor cores (NVIDIA Ampere and later); a dense NPU gains nothing."],
      ["Distilling into a smaller architecture designed for the NPU", "Correct: distillation itself shrinks nothing, but it makes the smaller, faster student accurate enough to ship."]
    ], correct: [0, 1, 4],
    explain: "<p>Ask what the target hardware accelerates before picking a technique.</p>" },
  { id: "obs", type: "numeric", diff: 3,
    stem: "<p>Two weights w = (0.4, 1.0) at a minimum with Hessian H = [[2, 1], [1, 2]]. Optimal Brain Surgeon deletes w₁ and lets w₂ compensate. What loss increase L₁ does OBS predict?</p>",
    answer: 0.12, tol: 0.005, unit: "",
    mistakes: { 0.16: "That is OBD's saliency ½·h₁₁·w₁² = ½·2·0.16, which does not let w₂ compensate. OBS uses [H⁻¹]₁₁ = 2/3.", 0.24: "You forgot the factor ½: L = w₁²/(2[H⁻¹]₁₁) = 0.16/(4/3).", 0.08: "That uses 1/[H⁻¹]₁₁ incorrectly; [H⁻¹]₁₁ = h₂₂/det = 2/3, so L = 0.16 × 3/4." },
    explain: "<p>det H = 3, so [H⁻¹]₁₁ = 2/3. L₁ = 0.4²/(2 × 2/3) = 0.16 × 0.75 = 0.12, against OBD's 0.16. The compensating update moves w₂ by +0.2 (δw = −(0.4/(2/3))·H⁻¹e₁ = −0.6 × (2/3, −1/3) = (−0.4, 0.2)).</p>" },
  { id: "obsq", type: "single", diff: 3,
    stem: "<p>Which statement about Optimal Brain Damage (OBD) and Optimal Brain Surgeon (OBS) is correct?</p>",
    options: [
      ["OBS's saliency is never larger than OBD's, and the two coincide when the Hessian is diagonal", "Correct: 1/[H⁻¹]_qq ≤ h_qq for a positive definite H, with equality for a diagonal H; compensation can only help."],
      ["OBD uses the gradient, OBS the Hessian", "Wrong: both assume the gradient is zero at a minimum and use second derivatives; OBD keeps only the diagonal."],
      ["OBS is cheaper than OBD because it needs no retraining", "Wrong: OBS needs the inverse Hessian, n² entries for n weights, which is impossible for modern networks; OBD's diagonal costs about one backward pass."],
      ["Magnitude pruning is equivalent to OBD when weights are small", "Wrong: magnitude ignores curvature; it matches OBD only if all h_kk are equal."]
    ], correct: [0],
    explain: "<p>In the two-weight example of part 1, OBD's 0.405 became OBS's 0.039 for the same deletion. Retraining after magnitude pruning performs the compensation by gradient descent.</p>" },
  { id: "code", type: "code", diff: 3,
    stem: "<p>A colleague writes this fake-quantization function for 4-bit QAT in PyTorch. Training runs, but the loss barely moves. What is wrong?</p><pre><code>def fake_quant(w, bits=4):\n    qmax = 2 ** (bits - 1) - 1\n    s = w.detach().abs().max() / qmax\n    return torch.round(w / s).clamp(-qmax, qmax) * s</code></pre>",
    options: [
      ["torch.round has zero gradient almost everywhere, so no gradient reaches w; use a straight-through estimator such as w + (q − w).detach()", "Correct: with the scale detached, the only path to w goes through round(), whose derivative is 0. The STE passes the gradient of the quantized value straight to w."],
      ["clamp should come before round", "Wrong: with this scale nothing exceeds qmax anyway, and the order does not fix the zero gradient."],
      ["qmax should be 2**bits − 1", "Wrong: that is the unsigned maximum; symmetric signed 4-bit weights use ±7."],
      ["The scale must be per channel", "Per-channel scales are often better, but per-tensor QAT still trains; the bug here is the missing gradient."]
    ], correct: [0],
    explain: "<p>A correct version: <code>q = torch.round(w / s).clamp(-qmax, qmax) * s; return w + (q - w).detach()</code>. The forward pass returns q; the backward pass sees the identity (inside the range). LSQ additionally makes s a trained parameter.</p>" },
  { id: "smooth", type: "single", diff: 3,
    stem: "<p>SmoothQuant divides activation channel j by s_j and multiplies row j of the weight matrix by s_j before quantizing a transformer's linear layer. Why is this allowed, and what is the cost?</p>",
    options: [
      ["XW = (X·diag(s)⁻¹)(diag(s)·W) exactly, so the float output is unchanged; the cost is that the weights' rows now have uneven ranges, which per-output-channel scales cannot fix, so α balances the difficulty between the two", "Correct: an exact algebraic identity, the same trick as cross-layer equalization in CNNs."],
      ["It is approximate and is corrected by fine-tuning", "Wrong: it is exact before quantization; no training is needed."],
      ["It removes the outliers from the data permanently", "Wrong: the outliers are moved into the weights, not removed."],
      ["It only works with per-channel activation scales", "Wrong: its point is to make plain per-tensor (or per-token) activation scales work in W8A8 kernels, which do not support per-channel activation scales."]
    ], correct: [0],
    explain: "<p>With s_j = max|X_j|^α / max|W_j|^(1−α) and α = 0.5, both tensors became quantizable in W8A8 for models up to 530 B parameters.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "drop", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After INT8 post-training quantization, your detector's mAP drops from 41.0 to 33.5, while the classification backbone alone loses only 0.5 points. How do you find and fix the problem?",
    model: `<p><b>Localize first.</b> Run the float and quantized models side by side on the same inputs and compare every layer's output (SQNR or cosine similarity); the first layer where the error jumps is the suspect. Quantize one part at a time (backbone, neck, heads; weights only, then activations only) to see where the loss appears.</p>
<p><b>Likely culprits in detectors:</b></p>
<ul>
<li><b>Concatenations and additions in the neck</b> (FPN, PAN) forced to share one scale: the branch with the smaller range is starved. Requantize inputs to a common scale or give the concat output its own calibrated range.</li>
<li><b>Activation outliers</b> (SiLU tails, neck sums): min–max calibration wastes levels. Use percentile, MSE or entropy calibration and a calibration set with small and large objects.</li>
<li><b>Per-tensor weights after BN folding:</b> switch to per-channel.</li>
<li><b>Heads:</b> box regression needs fine resolution; classification logits with focal-loss prior biases have wide ranges. Keep the final head convolutions in FP16 if needed.</li>
<li><b>Runtime differences:</b> unfolded BN, a fused operator with different rounding, or an operator that fell back to float.</li>
<li><b>Post-processing:</b> scores shift slightly; re-check the score threshold and NMS settings.</li>
</ul>
<p><b>If PTQ is still not enough:</b> mixed precision for the few sensitive layers, then QAT (short fine-tune from the float model, ideally with the float model as teacher). Validate per class and per object size: small objects suffer first.</p>`,
    must: ["Layer-wise float-vs-quantized comparison to localize", "Calibration method and per-channel weights", "Neck concatenations and heads as sensitive parts"],
    nice: ["Mixed precision and QAT as escalation", "Threshold and NMS re-check"],
    senior: ["Per-class and per-object-size evaluation", "Checks the deployed runtime's graph, not only the framework's fake-quant model"],
    flags: ["Concludes INT8 cannot work for detection", "Adds calibration images without any diagnosis"],
    follow: ["How do you choose which layers to keep in FP16?", "How would you quantize a concatenation of tensors with different ranges?", "What changes when you move to QAT for a detector?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare unstructured pruning, structured pruning, 2:4 sparsity, post-training quantization, quantization-aware training and distillation as ways to make a model cheaper. What does each save, what does it need, and how do they combine?",
    model: `<ul>
<li><b>Unstructured pruning:</b> high sparsity (often 80–90%) at little accuracy cost after retraining; saves storage with a compressed format; ≈1× speed on dense kernels; speed only with special kernels at very high sparsity (1.3–2.4× on ARM at 85–90%).</li>
<li><b>Structured pruning:</b> removes filters or channels: a smaller dense network, faster everywhere; loses more accuracy per weight removed; needs fine-tuning; overlaps with architecture design (Rethinking: train the found widths from scratch as a baseline).</li>
<li><b>2:4:</b> fixed 50% fine-grained sparsity; accuracy kept after retraining (ResNet-50 76.1 → 76.2%); up to 2× on GEMMs, only on NVIDIA Ampere and later.</li>
<li><b>PTQ:</b> INT8 gives 4× fewer weight bytes and fast integer kernels in minutes, with no training; risks: per-tensor scales after BN folding, outliers, sensitive heads.</li>
<li><b>QAT:</b> same deployment format, better accuracy, especially below 8 bits; needs the training pipeline and data.</li>
<li><b>Distillation:</b> shrinks nothing itself; makes a smaller student more accurate; needs a teacher and (unlabeled) data; combines with all of the above.</li>
</ul>
<p><b>Combining:</b> choose the architecture for the device → distill into it → prune structurally if needed (with fine-tuning) → quantize last (PTQ, then QAT if needed) → validate on the device after every step.</p>`,
    must: ["Storage savings vs latency savings, per technique", "Requirements: data, training, hardware support", "A sensible order of combination"],
    nice: ["2:4 numbers and hardware constraint", "Rethinking's from-scratch baseline"],
    senior: ["Hardware support decides the real gain", "Validation after every step, on the device"],
    flags: ["Claims unstructured pruning speeds up GPUs in proportion to sparsity", "Treats distillation as a compression method by itself"],
    follow: ["Why quantize last?", "When would you prefer low-rank factorization over pruning?", "How does distillation interact with QAT?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive how an INT8 matrix multiplication with affine-quantized inputs produces an INT8 output using only integer arithmetic. Where do zero-points cost work, and how is the real-valued rescale done?",
    model: `<p><b>Scheme:</b> \\(r = S(q - Z)\\) for inputs (1), weights (2) and output (3).</p>
<p>\\[ S_3(q_3 - Z_3) = S_1 S_2 \\sum_j (q_{1,j} - Z_1)(q_{2,j} - Z_2) \\]</p>
<p>\\[ q_3 = Z_3 + M \\sum_j (q_{1,j} - Z_1)(q_{2,j} - Z_2), \\quad M = \\frac{S_1 S_2}{S_3}. \\]</p>
<p><b>Integer core:</b> expand to \\(\\sum q_1 q_2 - Z_2\\sum q_1 - Z_1\\sum q_2 + N Z_1 Z_2\\). The 8-bit products accumulate in INT32. \\(\\sum q_2\\) and \\(N Z_1 Z_2\\) depend only on the weights: precomputed. \\(\\sum q_1\\) is one sum per input position. With symmetric weights (\\(Z_2 = 0\\)) that term disappears, which is why weights are usually symmetric.</p>
<p><b>Rescale:</b> M is real and empirically in (0, 1): write \\(M = M_0 \\cdot 2^{-n}\\) with \\(M_0 \\in [0.5, 1)\\) stored as a 32-bit fixed-point integer; apply as an integer multiply (keep the high bits) and a rounding right shift, add \\(Z_3\\), saturate to [0, 255].</p>
<p><b>Bias and activation:</b> the bias is stored in INT32 with scale \\(S_1 S_2\\) and zero-point 0, added to the accumulator; ReLU or ReLU6 become clamps in the output's integer domain.</p>
<p><b>Per-channel weights:</b> \\(S_2\\) per output channel gives one M per channel, still integer-only. Per-channel activation scales would vary along j and cannot be factored out.</p>`,
    must: ["Substitution of r = S(q − Z) for all three tensors", "q₃ formula with M = S₁S₂/S₃", "Fixed-point M₀·2⁻ⁿ rescale"],
    nice: ["Expansion of the zero-point terms and what is precomputed", "INT32 bias with scale S₁S₂, fused clamp"],
    senior: ["Why per-channel weights are free but per-channel activations are not", "Accumulator overflow headroom"],
    flags: ["Uses floating point for the rescale without noting it", "Forgets zero-points entirely"],
    follow: ["Why is the bias stored in INT32 with scale S₁S₂?", "When could a 16-bit accumulator overflow?", "How does symmetric weight quantization simplify the kernel?"] },
  { id: "plan", code: "S", label: "System design", diff: 2,
    prompt: "You must deploy a segmentation model (currently 60 ms and 120 MB in FP32 on the target edge NPU) at under 15 ms and 30 MB, with at most 1 point of mIoU loss. Plan the compression.",
    model: `<p><b>Baseline and constraints:</b> profile on the NPU: which operators dominate, which run natively in INT8, which fall back to the CPU, and whether layers are memory- or compute-bound. Fix the metric and the validation set (per class, per condition).</p>
<p><b>Step 1, quantization (the biggest lever):</b> INT8 gives 120 → 30 MB exactly, and typically several times faster on an NPU. Per-channel weights, good calibration (percentile or MSE, representative images). If the mIoU drop exceeds about 0.5, QAT: short fine-tune with fake quantization, BN folded, statistics frozen late.</p>
<p><b>Step 2, if latency is still too high:</b> structured channel pruning guided by BN γ or measured sensitivity, a lower input resolution if thin structures allow, and replacing operators the NPU runs slowly or not at all (for example swish → ReLU6, large upsampling paths).</p>
<p><b>Step 3, distillation</b> to recover accuracy while fine-tuning the pruned and quantized student: the original FP32 model as teacher with per-pixel soft targets, possibly feature hints, on unlabeled in-domain images.</p>
<p><b>Validation:</b> end-to-end latency on the device including pre- and post-processing, peak memory, mIoU per class and boundary quality; keep a latency-vs-mIoU chart of every candidate.</p>
<p><b>Order:</b> prune and distill in float, quantize last; re-measure after each step.</p>`,
    must: ["INT8 as the first lever, with the size arithmetic", "Structured pruning or resolution for latency", "Distillation to recover accuracy"],
    nice: ["Operator support and replacement on the NPU", "QAT details: BN folding, frozen statistics"],
    senior: ["Profile-driven decisions on the device", "Per-class and boundary validation"],
    flags: ["Relies on unstructured pruning for speed", "Validates only in float on a desktop GPU"],
    follow: ["How would you pick which channels to prune?", "INT8 is fast enough but mIoU drops 3 points even with QAT: what next?", "How do you distill a segmentation model?"] },
  { id: "tickets", code: "P", label: "Paper discussion", diff: 3,
    prompt: "The lottery ticket hypothesis and \"Rethinking the value of network pruning\" were published at the same conference and seem to disagree. Summarize each, explain why they are not as contradictory as they look, and say what you would conclude for a production pruning project.",
    model: `<p><b>Lottery tickets (Frankle and Carbin, ICLR 2019):</b> iterative magnitude pruning with resetting to the original initialization finds sparse subnetworks (10–20% of the weights or more) that train to the full network's accuracy, and faster. Random re-initialization of the same mask fails, so the initial values matter. For VGG-19 and ResNet-18 the method needed warmup or a lower learning rate; later work found that large networks must be rewound to early-training weights, not to initialization.</p>
<p><b>Rethinking (Liu et al., ICLR 2019):</b> for structured pruning with a target architecture, training the pruned architecture from scratch with the same compute (Scratch-B) matches or beats pruning plus fine-tuning; the value of pruning is the architecture (per-layer widths) it finds. The winning-ticket initialization helped only at a small learning rate that gave lower accuracy than the standard one.</p>
<p><b>Why both can hold:</b> they study different regimes. Tickets are about <i>unstructured</i>, very sparse masks on small networks, where a sparse random initialization trains poorly; Rethinking is mostly about <i>structured</i> pruning, where the result is a normal dense network that trains fine from scratch. Rethinking also found that for unstructured pruning on ImageNet, from-scratch training was mostly worse. Learning rate and training budget explain much of the rest.</p>
<p><b>For production:</b> compare at equal training compute and on measured latency. If the goal is speed, use structured pruning (or NAS-style width search) and always run a train-from-scratch baseline of the found architecture; inherit weights mainly to save training time. Unstructured tickets are a research insight into optimization, not a deployment speed-up.</p>`,
    must: ["Correct summary of each paper's method and claim", "Structured vs unstructured regimes", "Equal-compute comparison (Scratch-B)"],
    nice: ["Learning-rate dependence of the ticket effect", "Rewinding for large networks"],
    senior: ["Turns the debate into a concrete baseline for a project", "Separates storage, latency and training-cost goals"],
    flags: ["Claims tickets make inference faster", "Claims one paper simply refuted the other"],
    follow: ["How would you set up a fair comparison between pruning and training from scratch?", "What does rewinding change, and why might large networks need it?", "Does the ticket view say anything about why over-parameterization helps?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l04",
  setup() {
    Pr.init(); Qz.init(); Cz.init(); Cl.init();
    Course.onTheme(() => { Pr.render(); Qz.render(); Cz.render(); Cl.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
