/* Lesson 5.5 · Inference engineering */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ================= roofline explorer ================= */
const Rf = (function () {
  const HW = [
    { name: "A100-class GPU", peak: [19.5e12, 312e12, 624e12], bw: 2.039e12, launch: 5e-6 },
    { name: "T4-class GPU", peak: [8.1e12, 65e12, 130e12], bw: 320e9, launch: 5e-6 },
    { name: "Mobile NPU (illustrative)", peak: [1e12, 4e12, 16e12], bw: 40e9, launch: 2e-6 },
    { name: "Laptop CPU (illustrative)", peak: [1e12, 1e12, 2e12], bw: 60e9, launch: 2e-6 }
  ];
  const BYTES = [4, 2, 1];
  /* layer list: {k:'conv'|'pw'|'dw'|'fc'|'pool', Hin, cin, cout, ks, s, act, res} */
  function resnet50() {
    const L = [{ k: "conv", Hin: 224, cin: 3, cout: 64, ks: 7, s: 2, act: 1 }, { k: "pool", Hin: 112, cin: 64, cout: 64, s: 2 }];
    let H = 56, cin = 64;
    [[64, 3, 1], [128, 4, 2], [256, 6, 2], [512, 3, 2]].forEach(([p, n, st]) => {
      for (let b = 0; b < n; b++) {
        const s = b === 0 ? st : 1;
        L.push({ k: "pw", Hin: H, cin, cout: p, ks: 1, s: 1, act: 1 });
        L.push({ k: "conv", Hin: H, cin: p, cout: p, ks: 3, s, act: 1 });
        const Ho = Math.ceil(H / s);
        if (b === 0) L.push({ k: "pw", Hin: H, cin, cout: 4 * p, ks: 1, s, act: 0 });
        L.push({ k: "pw", Hin: Ho, cin: p, cout: 4 * p, ks: 1, s: 1, act: 1, res: 1 });
        H = Ho; cin = 4 * p;
      }
    });
    L.push({ k: "pool", Hin: 7, cin: 2048, cout: 2048, s: 7 }, { k: "fc", cin: 2048, cout: 1000 });
    return L;
  }
  function mobilenetv2() {
    const L = [{ k: "conv", Hin: 224, cin: 3, cout: 32, ks: 3, s: 2, act: 1 }];
    let H = 112, cin = 32;
    [[1, 16, 1, 1], [6, 24, 2, 2], [6, 32, 3, 2], [6, 64, 4, 2], [6, 96, 3, 1], [6, 160, 3, 2], [6, 320, 1, 1]].forEach(([t, c, n, st]) => {
      for (let b = 0; b < n; b++) {
        const s = b === 0 ? st : 1, e = cin * t;
        if (t !== 1) L.push({ k: "pw", Hin: H, cin, cout: e, ks: 1, s: 1, act: 1 });
        L.push({ k: "dw", Hin: H, cin: e, cout: e, ks: 3, s, act: 1 });
        const Ho = Math.ceil(H / s);
        L.push({ k: "pw", Hin: Ho, cin: e, cout: c, ks: 1, s: 1, act: 0, res: s === 1 && cin === c ? 1 : 0 });
        H = Ho; cin = c;
      }
    });
    L.push({ k: "pw", Hin: 7, cin: 320, cout: 1280, ks: 1, s: 1, act: 1 }, { k: "pool", Hin: 7, cin: 1280, cout: 1280, s: 7 }, { k: "fc", cin: 1280, cout: 1000 });
    return L;
  }
  const NETS = [resnet50(), mobilenetv2()];
  function ops(net, B, b, fused) {
    const out = [];
    net.forEach(l => {
      if (l.k === "fc") { out.push({ k: "fc", f: 2 * B * l.cin * l.cout, q: b * (B * l.cin + B * l.cout + l.cin * l.cout) }); return; }
      const Ho = Math.ceil(l.Hin / l.s), inE = B * l.Hin * l.Hin * l.cin, outE = B * Ho * Ho * l.cout;
      if (l.k === "pool") { out.push({ k: "ew", f: inE, q: b * (inE + outE) }); return; }
      const w = l.k === "dw" ? l.ks * l.ks * l.cin : l.ks * l.ks * l.cin * l.cout;
      const macs = l.k === "dw" ? B * Ho * Ho * l.ks * l.ks * l.cin : B * Ho * Ho * l.ks * l.ks * l.cin * l.cout;
      let q = b * (inE + outE + w);
      if (fused) { if (l.res) q += b * outE; out.push({ k: l.k, f: 2 * macs, q }); }
      else {
        out.push({ k: l.k, f: 2 * macs, q });
        out.push({ k: "ew", f: 2 * outE, q: b * 2 * outE });                    /* BatchNorm pass */
        if (l.res) out.push({ k: "ew", f: outE, q: b * 3 * outE });             /* residual add */
        if (l.act || l.res) out.push({ k: "ew", f: outE, q: b * 2 * outE });    /* activation pass */
      }
    });
    return out;
  }
  let hw = 0, nt = 0, pr = 1;
  const COL = { conv: "--accent", pw: "--good", dw: "--hot", fc: "--bad", ew: "--muted" };
  function render() {
    const B = Math.pow(2, +$("#rfB").value), fused = $("#rfF").checked;
    $("#rfBOut").textContent = B;
    const H = HW[hw], pi = H.peak[pr], beta = H.bw, b = BYTES[pr];
    const O = ops(NETS[nt], B, b, fused);
    let F = 0, Q = 0, T = 0, Tmem = 0, Tl = 0, nMem = 0;
    O.forEach(o => {
      const tc = o.f / pi, tm = o.q / beta; o.t = Math.max(tc, tm) + H.launch; o.mem = tm > tc;
      F += o.f; Q += o.q; T += o.t; Tl += H.launch; if (o.mem) { Tmem += Math.max(tc, tm); nMem++; }
    });
    const svg = $("#svgRf"); svg.innerHTML = "";
    const x0 = 64, x1 = 664, y0 = 14, y1 = 262, lx0 = -1, lx1 = 4, ly1 = Math.ceil(Math.log10(pi * 1.5)), ly0 = ly1 - 5;
    const X = I => x0 + (Math.log10(I) - lx0) / (lx1 - lx0) * (x1 - x0), Y = P => y1 - (Math.log10(Math.max(P, Math.pow(10, ly0))) - ly0) / (ly1 - ly0) * (y1 - y0);
    for (let e = lx0; e <= lx1; e++) { svgEl("line", { x1: X(10 ** e), y1: y0, x2: X(10 ** e), y2: y1, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X(10 ** e), y: y1 + 15, "text-anchor": "middle" }, String(10 ** e)); }
    for (let e = ly0; e <= ly1; e++) { svgEl("line", { x1: x0, y1: Y(10 ** e), x2: x1, y2: Y(10 ** e), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(10 ** e) + 4, "text-anchor": "end" }, e >= 12 ? (10 ** (e - 12)) + " T" : (10 ** (e - 9)) + " G"); }
    txt(svg, { x: x1, y: y1 + 32, "text-anchor": "end" }, "arithmetic intensity (FLOPs per byte) →");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "FLOP/s (achieved)");
    const ridge = pi / beta;
    let d = `M${X(10 ** lx0)} ${Y(beta * 10 ** lx0)}`;
    d += ` L${X(ridge)} ${Y(pi)} L${X(10 ** lx1)} ${Y(pi)}`;
    svgEl("path", { d, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    svgEl("line", { x1: X(ridge), y1: Y(pi), x2: X(ridge), y2: y1, stroke: css("--ink"), "stroke-width": 0.8, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: X(ridge) + 5, y: y1 - 6 }, `ridge ${ridge.toFixed(0)}`);
    txt(svg, { x: X(10 ** lx1) - 4, y: Y(pi) - 6, "text-anchor": "end" }, `peak ${(pi / 1e12).toFixed(1)} T${pr === 2 ? "OPS" : "FLOPS"}`);
    O.forEach(o => {
      const I = o.f / o.q; if (I < 10 ** lx0 || I > 10 ** lx1) return;
      svgEl("circle", { cx: X(I), cy: Y(o.f / o.t), r: 3.4, fill: css(COL[o.k]), "fill-opacity": 0.75 }, svg);
    });
    [["3×3/7×7 conv", "conv"], ["1×1 conv", "pw"], ["depthwise", "dw"], ["fully connected", "fc"], ["BN/act/add/pool", "ew"]].forEach(([l, k], i) => {
      svgEl("circle", { cx: x0 + 6 + i * 118, cy: 304, r: 4, fill: css(COL[k]) }, svg); txt(svg, { x: x0 + 14 + i * 118, y: 308 }, l);
    });
    const Tflop = F / pi;
    $("#rfRes").innerHTML = resCells([
      ["Work", (F / B / 1e9).toFixed(2) + " GFLOP/image", `${O.length} kernels · ${(Q / 1e6).toFixed(1)} MB moved per batch`],
      ["Roofline latency", (1000 * T).toFixed(2) + " ms", `batch ${B} · FLOPs alone would give ${(1000 * Tflop).toFixed(3)} ms`],
      ["Memory-bound kernels", `${nMem} of ${O.length}`, `${(100 * Tmem / T).toFixed(0)}% of time on the memory roof · launch overhead ${(100 * Tl / T).toFixed(0)}%`],
      ["Throughput", Math.round(B / T).toLocaleString("en-US") + " img/s", "upper bound: real kernels reach a fraction of peak"]
    ]);
  }
  function init() {
    segInit("rfH", hw, v => { hw = v; render(); });
    segInit("rfN", nt, v => { nt = v; render(); });
    segInit("rfP", pr, v => { pr = v; render(); });
    $("#rfB").addEventListener("input", render); $("#rfF").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= dynamic batching simulator ================= */
const Sv = (function () {
  const SIM = 10;
  function arrivals(lambda, seed) { const R = mulberry32(seed), A = []; let t = 0; while (true) { t += -Math.log(1 - R()) / lambda; if (t > SIM) break; A.push(t); } return A; }
  function simulate(lambda, maxB, wait, a, b) {
    const A = arrivals(lambda, 17), n = A.length, lat = new Float64Array(n);
    let i = 0, tf = 0, busy = 0, batches = 0;
    while (i < n) {
      const full = i + maxB - 1 < n ? A[i + maxB - 1] : Infinity;
      let launch = Math.max(tf, Math.min(A[i] + wait, full));
      if (launch < A[i]) launch = A[i];
      let j = i; while (j < n && j - i < maxB && A[j] <= launch + 1e-12) j++;
      const dur = a + b * (j - i), done = launch + dur;
      for (let k = i; k < j; k++) lat[k] = done - A[k];
      busy += dur; batches++; tf = done; i = j;
      if (tf > SIM * 3) { return { unstable: true }; }
    }
    const s = Float64Array.from(lat).sort(), pct = p => s[Math.min(n - 1, Math.floor(p * n))];
    return { lat, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), mean: s.reduce((x, y) => x + y, 0) / n, util: busy / Math.max(SIM, tf), avgB: n / batches, unstable: tf > SIM * 1.5, n, end: tf };
  }
  function render() {
    const lam = +$("#svL").value, maxB = Math.pow(2, +$("#svB").value), wait = +$("#svW").value / 1000, a = +$("#svA").value / 1000, b = +$("#svP").value / 1000;
    $("#svLOut").textContent = lam; $("#svBOut").textContent = maxB; $("#svWOut").textContent = (wait * 1000) + " ms"; $("#svAOut").textContent = (a * 1000) + " ms"; $("#svPOut").textContent = (b * 1000).toFixed(2) + " ms";
    const R = simulate(lam, maxB, wait, a, b);
    const svg = $("#svgSvA"); svg.innerHTML = "";
    const x0 = 44, x1 = 320, y0 = 14, y1 = 240;
    if (R.unstable) {
      txt(svg, { x: (x0 + x1) / 2, y: 120, "text-anchor": "middle", class: "ks-t" }, "Overloaded: the queue grows without bound");
      txt(svg, { x: (x0 + x1) / 2, y: 140, "text-anchor": "middle" }, `capacity ≈ ${Math.round(maxB / (a + b * maxB))} requests/s at batch ${maxB}`);
    } else {
      const s = Float64Array.from(R.lat).sort(), top = s[Math.floor(0.999 * (s.length - 1))] * 1000, bins = 36, h = new Array(bins).fill(0);
      R.lat.forEach(v => { const k = Math.min(bins - 1, Math.floor(v * 1000 / top * bins)); h[k]++; });
      const hm = Math.max(...h);
      h.forEach((c, k) => svgEl("rect", { x: x0 + k * (x1 - x0) / bins, y: y1 - c / hm * (y1 - y0 - 20), width: (x1 - x0) / bins - 1, height: c / hm * (y1 - y0 - 20), fill: css("--accent"), "fill-opacity": 0.7 }, svg));
      [[R.p50, "p50", "--good"], [R.p99, "p99", "--bad"]].forEach(([v, l, c], k) => {
        const xx = x0 + Math.min(1, v * 1000 / top) * (x1 - x0);
        svgEl("line", { x1: xx, y1: y0 + 10, x2: xx, y2: y1, stroke: css(c), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
        txt(svg, { x: xx + 4, y: y0 + 14 + k * 14 }, l).setAttribute("fill", css(c));
      });
      [0, 0.5, 1].forEach(f => txt(svg, { x: x0 + f * (x1 - x0), y: y1 + 15, "text-anchor": f === 1 ? "end" : "middle" }, (f * top).toFixed(1)));
    }
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "request latency (ms) →");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "share of requests");
    /* p99 vs lambda */
    const s2 = $("#svgSvB"); s2.innerHTML = "";
    const lams = []; for (let l = 100; l <= 3000; l += 100) lams.push(l);
    const capMs = 100, X = l => x0 + (l - 100) / 2900 * (x1 - x0), Y = ms => y1 - Math.min(capMs, ms) / capMs * (y1 - y0);
    [0, 25, 50, 75, 100].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v + ""); });
    [100, 1000, 2000, 3000].forEach(l => txt(s2, { x: X(l), y: y1 + 15, "text-anchor": l === 3000 ? "end" : "middle" }, String(l)));
    txt(s2, { x: x1, y: y1 + 31, "text-anchor": "end" }, "arrival rate (requests/s) →");
    txt(s2, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "p99 latency (ms)");
    [[maxB, wait, "--accent"], [1, 0, "--muted"]].forEach(([mb, w, c]) => {
      let dd = "", open = false;
      for (const l of lams) {
        const r = simulate(l, mb, w, a, b);
        if (r.unstable || r.p99 * 1000 > capMs) { if (open) { dd += `L${X(l).toFixed(1)} ${Y(capMs).toFixed(1)}`; } break; }
        dd += (open ? "L" : "M") + X(l).toFixed(1) + " " + Y(r.p99 * 1000).toFixed(1); open = true;
      }
      if (dd) svgEl("path", { d: dd, fill: "none", stroke: css(c), "stroke-width": 2 }, s2);
    });
    svgEl("line", { x1: X(lam), y1: y0, x2: X(lam), y2: y1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, s2);
    svgEl("line", { x1: x0, y1: 280, x2: x0 + 18, y2: 280, stroke: css("--accent"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 24, y: 284 }, `batch ≤ ${maxB} · ${Math.round(wait * 1000)} ms delay`);
    svgEl("line", { x1: x0 + 192, y1: 280, x2: x0 + 210, y2: 280, stroke: css("--muted"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 216, y: 284 }, "batch 1");
    $("#svRes").innerHTML = R.unstable ? resCells([
      ["Status", "overloaded", `arrivals ${lam}/s exceed capacity ${Math.round(maxB / (a + b * maxB))}/s`],
      ["Fix", "batch more or add GPUs", "or reduce per-image cost (INT8, smaller model)"]
    ]) : resCells([
      ["p50 / p99", `${(R.p50 * 1000).toFixed(1)} / ${(R.p99 * 1000).toFixed(1)} ms`, `mean ${(R.mean * 1000).toFixed(1)} ms`],
      ["Average batch", R.avgB.toFixed(1), `max ${maxB}`],
      ["GPU utilization", (100 * R.util).toFixed(0) + "%", R.util > 0.85 ? "near saturation: tails grow fast" : "headroom for bursts"],
      ["Capacity at max batch", Math.round(maxB / (a + b * maxB)).toLocaleString("en-US") + "/s", `no batching: ${Math.round(1 / (a + b))}/s`]
    ]);
  }
  function init() { ["svL", "svB", "svW", "svA", "svP"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Latency vs throughput", "Latency: time per request (report p50/p99). Throughput: requests per second. Batching trades the first for the second."],
  ["Roofline", "P ≤ min(π, I·β). Ridge I* = π/β. A100 FP16: ≈ 153 FLOPs/byte; T4: ≈ 203."],
  ["Why FLOPs ≠ latency", "Memory-bound ops, low utilization at small batch, kernel launches, data movement, CPU fallbacks, pre/post-processing."],
  ["Batching curve", "t(B) = a + bB; X(B) = B/(a + bB) → 1/b. Half of max throughput at B = a/b."],
  ["FC intensity", "≈ 2B/b FLOPs/byte for small batches: batching makes weight-heavy layers compute-bound."],
  ["Dynamic batching", "Collect requests until the batch is full or a max delay passes: throughput under load, bounded latency."],
  ["Little's law", "L = λW. 400 req/s × 50 ms = 20 in flight."],
  ["M/M/1 waiting", "W = (1/μ)/(1 − ρ): ×2 at 50% load, ×10 at 90%. Keep headroom."],
  ["Operator fusion", "Conv + BN + ReLU (+ add) in one kernel: fewer memory round-trips and launches."],
  ["TensorRT does", "Graph optimization, fusion, kernel autotuning per shape, FP16/INT8 calibration, memory planning."],
  ["Benchmark rules", "Warm up, synchronize (CUDA events), deployment batch/precision/runtime, percentiles, thermals, end-to-end."],
  ["Cost per inference", "price per hour / (3600 × throughput) ÷ utilization. $3/h at 1,500 img/s ≈ $0.56 per million."]
];

/* ================= questions ================= */
const QS = [
  { id: "lt", type: "single", diff: 1,
    stem: "<p>Increasing the batch size of a served model from 1 to 32 typically does what?</p>",
    options: [
      ["Reduces both latency and throughput", "Throughput usually rises."],
      ["Raises throughput (fixed costs are amortized) but raises per-request latency (waiting for the batch and computing it)", "Correct."],
      ["Reduces latency and raises throughput", "Only if the system was queueing badly before; per-batch compute time grows."],
      ["Has no effect on GPUs", "GPUs benefit strongly from batching."]
    ], correct: [1],
    explain: "With t(B) = a + bB, throughput B/(a + bB) rises toward 1/b while latency grows linearly." },
  { id: "ridge", type: "numeric", diff: 1,
    stem: "<p>An accelerator has 312 TFLOPS of FP16 compute and 2.0 TB/s of memory bandwidth. What is its ridge point in FLOPs per byte?</p>",
    answer: 156, tol: 1, unit: "FLOPs/byte",
    mistakes: { 0.0064: "That is bandwidth over compute; the ridge is compute over bandwidth.", 156000: "Check units: TFLOPS = 10¹² and TB/s = 10¹²." },
    explain: "312 × 10¹² / 2.0 × 10¹² = 156. Kernels with lower arithmetic intensity are memory-bound." },
  { id: "membound", type: "multi", diff: 2,
    stem: "<p>Which of these operations are typically memory-bound on a modern GPU? Select all that apply.</p>",
    options: [
      ["A 3×3 depthwise convolution", "Correct: about k²/b FLOPs per byte."],
      ["An elementwise residual add", "Correct: one FLOP per three values moved."],
      ["A batch-1 fully connected layer with 2048×1000 weights", "Correct: every weight is read once for one multiply–add."],
      ["A large 3×3 convolution with 256 input and output channels at batch 64", "Usually compute-bound: thousands of FLOPs per byte."]
    ], correct: [0, 1, 2],
    explain: "Memory-bound ops benefit from fusion and fewer bytes, not from fewer FLOPs." },
  { id: "fc", type: "single", diff: 2,
    stem: "<p>Why does batching speed up fully connected layers much more (per image) than large convolutions?</p>",
    options: [
      ["Fully connected layers have more FLOPs.", "Not the reason."],
      ["Their traffic is dominated by weights, which are read once per batch, so arithmetic intensity grows roughly linearly with batch size; large convolutions are dominated by activations, which grow with the batch.", "Correct."],
      ["Convolutions cannot be batched.", "They can."],
      ["Batching changes the number of weights.", "Weights are shared across the batch."]
    ], correct: [1],
    explain: "I_FC ≈ 2B/b for small B: batch 1 is memory-bound, batch 128 can approach compute-bound." },
  { id: "thr", type: "numeric", diff: 1,
    stem: "<p>A model's batch latency is 2 ms + 0.5 ms per image. What is its throughput at batch 16, in images per second?</p>",
    answer: 1600, tol: 1, unit: "img/s",
    mistakes: { 2000: "That is the limit 1/b at infinite batch. At batch 16, latency is 10 ms.", 400: "That is batch 1: 1 / 2.5 ms." },
    explain: "t(16) = 2 + 8 = 10 ms; 16 / 0.010 s = 1,600 images/s." },
  { id: "tail", type: "single", diff: 2,
    stem: "<p>Why do user-facing services track p99 latency rather than mean latency?</p>",
    options: [
      ["p99 is easier to compute.", "No."],
      ["A small fraction of slow requests (queue spikes, garbage collection, cold caches) dominates user experience and multiplies across fan-out calls; the mean hides them.", "Correct."],
      ["The mean is always larger than p99.", "Usually far smaller."],
      ["p99 does not depend on load.", "It is the most load-sensitive metric."]
    ], correct: [1],
    explain: "If a page calls 100 services, almost every page load hits some service's p99." },
  { id: "little", type: "numeric", diff: 2,
    stem: "<p>A service receives 400 requests per second and each spends on average 50 ms in the system. How many requests are in the system on average?</p>",
    answer: 20, tol: 0.5, unit: "",
    mistakes: { 8: "Units: 50 ms = 0.05 s; 400 × 0.05 = 20.", 20000: "Convert milliseconds to seconds." },
    explain: "Little's law: L = λW = 400 × 0.05 = 20." },
  { id: "fuse", type: "single", diff: 1,
    stem: "<p>What is the main benefit of fusing convolution, BatchNorm and ReLU into one kernel at inference time?</p>",
    options: [
      ["It reduces the number of multiply–adds in the convolution.", "The convolution's FLOPs are unchanged."],
      ["It avoids writing the convolution's output to memory and reading it back twice, and removes two kernel launches; BN folds into the weights entirely.", "Correct."],
      ["It improves accuracy.", "Outputs are mathematically the same."],
      ["It allows larger batches.", "Not its purpose."]
    ], correct: [1],
    explain: "BN and ReLU are memory-bound; fusing them costs almost nothing extra in the convolution's epilogue." },
  { id: "trt", type: "multi", diff: 2,
    stem: "<p>Which of these does an inference optimizer like TensorRT do? Select all that apply.</p>",
    options: [
      ["Fuse layers and eliminate unnecessary operations", "Correct."],
      ["Select the fastest kernel for each layer shape on the target GPU", "Correct: autotuning."],
      ["Calibrate INT8 ranges or use FP16", "Correct."],
      ["Retrain the network with a smaller architecture", "It optimizes the given graph; it does not retrain."],
      ["Plan memory reuse for intermediate tensors", "Correct."]
    ], correct: [0, 1, 2, 4],
    explain: "The resulting engine is specific to the GPU model, precision and (often) input shapes." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This benchmark reports 0.4 ms per image for a ResNet-50 on a GPU, which seems too fast. What is wrong?</p><pre>model = model.cuda().eval()\nx = torch.randn(1, 3, 224, 224, device=\"cuda\")\nt0 = time.time()\nfor _ in range(100):\n    y = model(x)\nprint((time.time() - t0) / 100 * 1000, \"ms\")</pre>",
    options: [
      ["torch.randn is slow and should be inside the loop.", "That would make it slower, not explain fast numbers."],
      ["CUDA calls are asynchronous: without torch.cuda.synchronize() before reading the clock, the loop measures kernel launches, not completion. There is also no warm-up, and gradients are tracked (use torch.inference_mode()).", "Correct."],
      ["time.time() has too little resolution.", "Over 100 iterations resolution is fine."],
      ["eval() makes the model skip layers.", "It only changes BN and dropout behavior."]
    ], correct: [1],
    explain: "Warm up first, synchronize (or use CUDA events) around the timed region, and report percentiles over many runs." },
  { id: "cost", type: "numeric", diff: 2,
    stem: "<p>A GPU instance costs $3 per hour and sustains 1,500 images per second at full utilization. What is the cost per million images, in dollars? Two decimals.</p>",
    answer: 0.56, tol: 0.01, unit: "$",
    mistakes: { 0.0006: "That is per thousand images.", 2000: "Invert: dollars per image = 3 / (3600 × 1500)." },
    explain: "3 / (3,600 × 1,500) ≈ $5.6 × 10⁻⁷ per image → $0.56 per million; divide by utilization for real traffic." },
  { id: "edge", type: "multi", diff: 2,
    stem: "<p>Which are genuine advantages of running a vision model on the device rather than in the cloud? Select all that apply.</p>",
    options: [
      ["No network round-trip, so lower and more predictable latency", "Correct."],
      ["Images need not leave the device (privacy) and the feature works offline", "Correct."],
      ["Larger, more accurate models are easier to deploy", "The opposite: devices limit memory, power and heat."],
      ["No per-request serving cost for the provider", "Correct: the compute is paid with the device."],
      ["Model updates and monitoring are simpler", "Harder: fleets of diverse devices."]
    ], correct: [0, 1, 3],
    explain: "Hybrid designs often combine a small on-device model with a large cloud model for hard cases." },
  { id: "align", type: "single", diff: 2,
    stem: "<p>Why do inference engineers prefer channel counts that are multiples of 8 (FP16) or 16/32 (INT8) on NVIDIA GPUs?</p>",
    options: [
      ["Odd channel counts are not allowed.", "They are allowed, just slower."],
      ["Tensor-core matrix instructions operate on fixed tile sizes; aligned dimensions use them fully, while unaligned ones need padding or slower paths.", "Correct."],
      ["It reduces the number of parameters.", "No."],
      ["It improves accuracy.", "No."]
    ], correct: [1],
    explain: "This is also why EfficientNet and MobileNet implementations round channels to multiples of 8." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put the stages of serving a detection request in order.</p>",
    items: ["Decode the JPEG", "Resize and normalize", "Copy the tensor to the GPU", "Run the network", "Non-maximum suppression and formatting the response"],
    start: [2, 4, 0, 3, 1],
    explain: "Every stage counts in end-to-end latency; decoding, copies and NMS are frequent bottlenecks." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A colleague claims model A will be twice as fast as model B in production because it has half the FLOPs. Explain why this may be wrong, using the roofline model, and how you would check.",
    model: `<p><b>Roofline:</b> a layer's time is at least max(FLOPs/peak, bytes/bandwidth). If its arithmetic intensity is below the ridge point (π/β, e.g. ≈150 FLOPs/byte on an A100), it is memory-bound: fewer FLOPs do not reduce its time; fewer bytes do.</p>
<p><b>Why half FLOPs may not mean half latency:</b></p>
<ul>
<li>Model A may use more memory-bound ops (depthwise convs, more elementwise ops, larger activations, more concatenations/shuffles) — e.g. EfficientNet vs ResNet on GPUs.</li>
<li>More, smaller layers → more kernel launches and synchronization; at batch 1 launch overhead can dominate.</li>
<li>Utilization: thin layers or unaligned channel counts can't fill the GPU or tensor cores.</li>
<li>Operator support: an op unsupported by the runtime/NPU falls back to CPU with copies.</li>
<li>Fusion: one model may fuse better in TensorRT than the other.</li>
<li>End-to-end: pre/post-processing may dominate both, making the model difference irrelevant.</li>
</ul>
<p><b>Check:</b> benchmark both with the deployment runtime, precision, batch size and hardware, correctly (warm-up, synchronization, percentiles); profile per layer to see which bound each layer hits; measure end-to-end including pre/post-processing.</p>`,
    must: ["Roofline: memory vs compute bound", "At least two concrete reasons FLOPs mislead", "Benchmark on target with deployment settings"],
    nice: ["Launch overhead at small batch", "Example (depthwise / EfficientNet on GPU)"],
    senior: ["End-to-end view including pre/post-processing", "Operator support and fusion in the runtime"],
    flags: ["Agrees FLOPs determine latency", "Benchmarks on a different device than deployment"],
    follow: ["How would you compute a layer's arithmetic intensity?", "When does halving FLOPs actually halve latency?", "How does batch size change the picture?"] },
  { id: "serve", code: "S", label: "System design", diff: 3,
    prompt: "Design a GPU serving system for an image-moderation classifier that must handle 10,000 images per second at peak with p99 latency under 100 ms. Walk through capacity, batching, optimization and monitoring.",
    model: `<p><b>Per-GPU performance:</b> optimize the model first: export to TensorRT (FP16 or INT8 with calibration), fused pre-processing (GPU JPEG decode, resize/normalize on GPU), static shapes. Measure t(B) = a + bB on the target GPU; e.g. a = 2 ms, b = 0.25 ms → batch 32 takes 10 ms, 3,200 img/s per GPU.</p>
<p><b>Batching:</b> dynamic batching (Triton) with max batch 32–64 and max queue delay ~5 ms: high throughput at load, bounded latency at low traffic. Several model instances per GPU and CUDA streams to overlap copies and compute.</p>
<p><b>Capacity:</b> at 10,000 img/s and ~3,000 img/s/GPU, 4 GPUs at 83% utilization is too close to saturation for p99 (queueing explodes as ρ → 1). Provision for ~60–70% at peak: 5–6 GPUs, plus N+1 redundancy across zones; autoscale on queue depth and latency, not CPU.</p>
<p><b>Latency budget:</b> network + load balancer (~10–20 ms), decode/pre-processing (~5 ms on GPU), queueing + batch compute (~15 ms), post-processing and response; keep p99 < 100 ms with margin; load-test at 1.5× peak with realistic image sizes.</p>
<p><b>Robustness:</b> request timeouts and admission control (shed or degrade under overload), separate queues for large images, caching hashes of repeated images.</p>
<p><b>Monitoring:</b> p50/p95/p99 by stage, queue depth, batch size distribution, GPU utilization and memory, error rates, model score distribution drift; canary deployments for model updates with accuracy checks.</p>`,
    must: ["Measured per-GPU throughput with batching", "Capacity with headroom (queueing)", "Monitoring of latency percentiles"],
    nice: ["Latency budget breakdown", "Runtime optimization (TensorRT/INT8, GPU pre-processing)"],
    senior: ["Admission control / overload behavior", "Autoscaling signals and redundancy"],
    flags: ["Sizes capacity at 100% utilization", "Ignores pre-processing and network time"],
    follow: ["How do you choose the max queue delay?", "What happens during a traffic spike of 3×?", "How would you roll out a new model version safely?"] },
  { id: "spikes", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your model server's median latency is 15 ms, but p99 jumps to 400 ms several times an hour, while GPU utilization averages 40%. What could cause this and how would you investigate?",
    model: `<ul>
<li><b>Bursty traffic and queueing:</b> average utilization is low, but bursts briefly exceed capacity; queues build and drain. Check request-rate time series at second granularity against latency spikes.</li>
<li><b>Large or unusual inputs:</b> very large images decode slowly on CPU; dynamic shapes trigger TensorRT re-optimization or new kernel selection; variable batch sizes trigger recompilation (torch.compile) or memory reallocation.</li>
<li><b>CPU-side stalls:</b> Python garbage collection, GIL contention in pre-processing, logging, thread pool exhaustion; data copies without pinned memory.</li>
<li><b>Resource contention:</b> another process or model on the same GPU, noisy neighbors on the host, CPU throttling in containers (cgroup quotas).</li>
<li><b>Periodic events:</b> model or config reloads, autoscaling events with cold starts (first requests on a new instance hit warm-up), health checks, cache evictions.</li>
<li><b>Downstream dependencies:</b> slow storage or network for fetching images.</li>
</ul>
<p><b>Investigate:</b> per-stage latency tracing for slow requests (decode, queue, inference, post-process), correlate spikes with events (deploys, scaling, GC logs), record input sizes of slow requests, profile CPU during a spike, check container CPU throttling metrics. <b>Fix</b> accordingly: warm up new instances before routing traffic, fix input shapes or use optimization profiles, move decoding to GPU, add headroom or admission control for bursts.</p>`,
    must: ["Bursts/queueing despite low average utilization", "Input-dependent or recompilation effects", "Per-stage tracing correlated with events"],
    nice: ["CPU-side stalls (GC, GIL, throttling)", "Cold starts / warm-up"],
    senior: ["Container CPU throttling and contention", "Structured investigation plan"],
    flags: ["Only suggests a bigger GPU", "Looks only at averages"],
    follow: ["How would you trace a single slow request across services?", "How do TensorRT optimization profiles handle dynamic shapes?", "How would you warm up a new instance?"] },
  { id: "runtimes", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare deploying a PyTorch vision model with eager PyTorch, torch.compile/TorchScript, ONNX Runtime, TensorRT, and TFLite/Core ML. When would you choose each?",
    model: `<ul>
<li><b>Eager PyTorch:</b> simplest, same code as training, flexible dynamic control flow; Python and launch overheads, little fusion; fine for prototypes, batch jobs or when latency isn't critical.</li>
<li><b>torch.compile / TorchScript / torch.export:</b> captures graphs, fuses ops, reduces Python overhead; stays in the PyTorch ecosystem; good speed-ups on GPUs with little effort; compile time and graph breaks to manage.</li>
<li><b>ONNX Runtime:</b> portable across hardware via execution providers (CPU, CUDA, TensorRT, OpenVINO, DirectML, CoreML); good CPU performance; a common choice for heterogeneous fleets and non-Python services; requires a clean ONNX export and supported ops.</li>
<li><b>TensorRT:</b> best latency and throughput on NVIDIA GPUs: aggressive fusion, kernel autotuning, FP16/INT8/FP8; engines are tied to GPU model and versions; build and calibration steps; dynamic shapes need optimization profiles.</li>
<li><b>TFLite / Core ML (and vendor NPU SDKs):</b> on-device inference on Android/iOS; INT8 and NPU delegates; limited operator sets; model conversion and on-device validation required.</li>
</ul>
<p><b>Choosing:</b> by target hardware and requirements; always verify numerical equivalence after conversion, measure on the target, and keep a fallback path. In practice: train in PyTorch, export once, maintain conversion tests in CI.</p>`,
    must: ["Strengths/weaknesses of each", "Hardware-specific vs portable", "Conversion risks (ops, numerics)"],
    nice: ["Dynamic shapes handling", "INT8/FP16 support"],
    senior: ["CI tests for conversion equivalence", "Operational aspects (engine versioning)"],
    flags: ["Claims one runtime is best everywhere", "Ignores operator support"],
    follow: ["How do you validate that an exported model matches the original?", "How would you handle an unsupported operator?", "What are TensorRT optimization profiles?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l05",
  setup() {
    Rf.init(); Sv.init();
    Course.onTheme(() => { Rf.render(); Sv.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
