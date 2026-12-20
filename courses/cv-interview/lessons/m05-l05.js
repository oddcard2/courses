/* Lesson 5.5 · Inference engineering */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const ms = (t) => t >= 0.1 ? t.toFixed(2) + " ms" : (t * 1000).toFixed(1) + " µs";
const MB = (b) => (b / 1e6).toFixed(b >= 1e8 ? 0 : 1) + " MB";

/* ================= devices and networks (hand-written counts) ================= */
/* peak compute [FP32, FP16, INT8] in op/s (dense), bandwidth in bytes/s; sources in the lesson's caption */
const DEV = [
  { name: "H100 SXM", peak: [67e12, 989e12, 1979e12], bw: 3.35e12 },
  { name: "A100 SXM 80GB", peak: [19.5e12, 312e12, 624e12], bw: 2.039e12 },
  { name: "T4", peak: [8.1e12, 65e12, 130e12], bw: 320e9 },
  { name: "Jetson Orin Nano Super", peak: [2.09e12, 16.5e12, 33e12], bw: 102e9 },
  { name: "Snapdragon X Elite NPU", peak: [null, null, 45e12], bw: 135e9 }
];
const BYTES = [4, 2, 1], PREC = ["FP32", "FP16", "INT8"];

function resnet50() {
  const L = [{ k: "conv", n: "stem 7×7 conv", H: 224, cin: 3, cout: 64, ks: 7, s: 2, act: 1 }, { k: "pool", n: "max pool", H: 112, cin: 64, cout: 64, ks: 3, s: 2 }];
  let H = 56, cin = 64;
  [[64, 3, 1], [128, 4, 2], [256, 6, 2], [512, 3, 2]].forEach(([p, n, st], si) => {
    for (let b = 0; b < n; b++) {
      const s = b === 0 ? st : 1, tag = `stage ${si + 2} block ${b + 1}`;
      L.push({ k: "pw", n: tag + " 1×1 reduce", H, cin, cout: p, ks: 1, s: 1, act: 1 });
      L.push({ k: "conv", n: tag + " 3×3", H, cin: p, cout: p, ks: 3, s, act: 1 });
      const Ho = Math.ceil(H / s);
      if (b === 0) L.push({ k: "pw", n: tag + " 1×1 projection", H, cin, cout: 4 * p, ks: 1, s, act: 0 });
      L.push({ k: "pw", n: tag + " 1×1 expand (+add)", H: Ho, cin: p, cout: 4 * p, ks: 1, s: 1, act: 1, res: 1 });
      H = Ho; cin = 4 * p;
    }
  });
  L.push({ k: "pool", n: "global avg pool", H: 7, cin: 2048, cout: 2048, ks: 7, s: 7 }, { k: "fc", n: "fc 2048→1000", cin: 2048, cout: 1000 });
  return L;
}
function mobilenetv2() {
  const L = [{ k: "conv", n: "stem 3×3 conv", H: 224, cin: 3, cout: 32, ks: 3, s: 2, act: 1 }];
  let H = 112, cin = 32, bi = 0;
  [[1, 16, 1, 1], [6, 24, 2, 2], [6, 32, 3, 2], [6, 64, 4, 2], [6, 96, 3, 1], [6, 160, 3, 2], [6, 320, 1, 1]].forEach(([t, c, n, st]) => {
    for (let b = 0; b < n; b++) {
      const s = b === 0 ? st : 1, e = cin * t, tag = `block ${++bi}`;
      if (t !== 1) L.push({ k: "pw", n: `${tag} 1×1 expand ${cin}→${e}`, H, cin, cout: e, ks: 1, s: 1, act: 1 });
      L.push({ k: "dw", n: `${tag} 3×3 depthwise ${e}` + (s === 2 ? ", stride 2" : ""), H, cin: e, cout: e, ks: 3, s, act: 1 });
      const Ho = Math.ceil(H / s), res = s === 1 && cin === c ? 1 : 0;
      L.push({ k: "pw", n: `${tag} 1×1 project ${e}→${c}` + (res ? " (+add)" : ""), H: Ho, cin: e, cout: c, ks: 1, s: 1, act: 0, res });
      H = Ho; cin = c;
    }
  });
  L.push({ k: "pw", n: "1×1 conv 320→1280", H: 7, cin: 320, cout: 1280, ks: 1, s: 1, act: 1 }, { k: "pool", n: "global avg pool", H: 7, cin: 1280, cout: 1280, ks: 7, s: 7 }, { k: "fc", n: "fc 1280→1000", cin: 1280, cout: 1000 });
  return L;
}
const NETS = [resnet50(), mobilenetv2()], NET_NAMES = ["ResNet-50", "MobileNetV2"];

/* kernels of one forward pass: f = FLOPs (2 per multiply-add), q = bytes; each tensor read or written once from DRAM */
function kernels(net, B, b, fused) {
  const out = [];
  net.forEach(l => {
    if (l.k === "fc") { const w = l.cin * l.cout; out.push({ k: "fc", n: l.n, f: 2 * B * w, q: b * (B * l.cin + B * l.cout + w) }); return; }
    const Ho = Math.ceil(l.H / l.s), inE = B * l.H * l.H * l.cin, outE = B * Ho * Ho * l.cout;
    if (l.k === "pool") { out.push({ k: "ew", n: l.n, f: B * Ho * Ho * l.cout * l.ks * l.ks, q: b * (inE + outE) }); return; }
    const w = l.k === "dw" ? l.ks * l.ks * l.cin : l.ks * l.ks * l.cin * l.cout;
    const macs = B * Ho * Ho * w;
    let q = b * (inE + outE + w);
    if (fused) { if (l.res) q += b * outE; out.push({ k: l.k, n: l.n + (l.act ? " + act" : ""), f: 2 * macs, q }); }
    else {
      out.push({ k: l.k, n: l.n.replace(" (+add)", ""), f: 2 * macs, q });
      out.push({ k: "ew", n: l.n.replace(" (+add)", "") + ": BatchNorm", f: 2 * outE, q: b * 2 * outE });
      if (l.res) out.push({ k: "ew", n: l.n.replace(" (+add)", "") + ": residual add", f: outE, q: b * 3 * outE });
      if (l.act || l.res) out.push({ k: "ew", n: l.n.replace(" (+add)", "") + ": activation", f: outE, q: b * 2 * outE });
    }
  });
  return out;
}
function timeOf(K, pi, beta, ovh) {
  let T = 0, Tflop = 0, Tmem = 0, nMem = 0, F = 0, Q = 0;
  K.forEach(o => {
    const tc = o.f / pi, tm = o.q / beta;
    o.tc = tc; o.tm = tm; o.t = Math.max(tc, tm) + ovh; o.mem = tm > tc; o.I = o.f / o.q; o.P = o.f / o.t;
    T += o.t; Tflop += tc; F += o.f; Q += o.q; if (o.mem) { nMem++; Tmem += tm; }
  });
  return { T, Tflop, Tmem, nMem, F, Q, n: K.length, Tovh: ovh * K.length };
}

/* ================= roofline explorer ================= */
const Rfx = (function () {
  let dev = 1, net = 0, pr = 1, setPr = null;
  const COL = { conv: "--accent", pw: "--good", dw: "--hot", fc: "--ink", ew: "--muted" };
  const KIND = { conv: "3×3 / 7×7 convolution", pw: "1×1 convolution", dw: "depthwise convolution", fc: "fully connected", ew: "elementwise / pooling" };
  function precButtons() {
    const D = DEV[dev];
    Array.from($("#rfxPr").querySelectorAll("button")).forEach(b => { b.disabled = !D.peak[+b.dataset.v]; });
    if (!D.peak[pr]) { pr = 2; setPr(2); }
  }
  function render() {
    const B = Math.pow(2, +$("#rfxB").value), ovh = +$("#rfxO").value * 1e-6, fused = $("#rfxF").checked;
    $("#rfxBo").textContent = B; $("#rfxOo").textContent = (+$("#rfxO").value) + " µs";
    const D = DEV[dev], pi = D.peak[pr], beta = D.bw;
    const K = kernels(NETS[net], B, BYTES[pr], fused), R = timeOf(K, pi, beta, ovh);
    const Ls = $("#rfxL"); Ls.max = K.length - 1; if (+Ls.value > K.length - 1) Ls.value = K.length - 1;
    const li = +Ls.value; $("#rfxLo").textContent = (li + 1) + " / " + K.length;
    const svg = $("#svgRfx"); svg.innerHTML = "";
    const x0 = 64, x1 = 664, y0 = 14, y1 = 268, lx0 = -1, lx1 = 3, ly1 = Math.ceil(Math.log10(pi * 1.2)), ly0 = ly1 - 5;
    const X = I => x0 + (Math.log10(Math.min(Math.max(I, 10 ** lx0), 10 ** lx1)) - lx0) / (lx1 - lx0) * (x1 - x0);
    const Y = P => y1 - (Math.log10(Math.max(P, 10 ** ly0)) - ly0) / (ly1 - ly0) * (y1 - y0);
    const lab = e => e >= 15 ? (10 ** (e - 15)) + " P" : e >= 12 ? (10 ** (e - 12)) + " T" : (10 ** (e - 9)) + " G";
    for (let e = lx0; e <= lx1; e++) { svgEl("line", { x1: X(10 ** e), y1: y0, x2: X(10 ** e), y2: y1, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X(10 ** e), y: y1 + 15, "text-anchor": "middle" }, String(10 ** e)); }
    for (let e = ly0; e <= ly1; e++) { svgEl("line", { x1: x0, y1: Y(10 ** e), x2: x1, y2: Y(10 ** e), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 6, y: Y(10 ** e) + 4, "text-anchor": "end" }, lab(e)); }
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "arithmetic intensity (FLOPs per byte) →");
    txt(svg, { x: 14, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(y0 + y1) / 2})` }, "attained FLOP/s");
    const ridge = pi / beta;
    svgEl("path", { d: `M${X(10 ** lx0)} ${Y(beta * 10 ** lx0)} L${X(ridge)} ${Y(pi)} L${X(10 ** lx1)} ${Y(pi)}`, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    svgEl("line", { x1: X(ridge), y1: Y(pi), x2: X(ridge), y2: y1, stroke: css("--ink"), "stroke-width": 0.8, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: X(ridge) + 5, y: y1 - 6 }, `ridge ${ridge.toFixed(0)}`);
    txt(svg, { x: x1 - 4, y: Y(pi) - 6, "text-anchor": "end" }, `peak ${(pi / 1e12).toFixed(pi < 1e13 ? 1 : 0)} T${pr === 2 ? "OPS" : "FLOPS"} · ${(beta / 1e9).toFixed(0)} GB/s`);
    K.forEach((o, i) => { if (i !== li) svgEl("circle", { cx: X(o.I), cy: Y(o.P), r: 3.6, fill: css(COL[o.k]), "fill-opacity": 0.75 }, svg); });
    const s = K[li];
    svgEl("circle", { cx: X(s.I), cy: Y(s.P), r: 7, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    svgEl("circle", { cx: X(s.I), cy: Y(s.P), r: 3.6, fill: css(COL[s.k]) }, svg);
    [["3×3/7×7 conv", "conv"], ["1×1 conv", "pw"], ["depthwise", "dw"], ["fully conn.", "fc"], ["BN/act/add/pool", "ew"]].forEach(([l, k], i) => {
      svgEl("circle", { cx: x0 + 6 + i * 120, cy: 318, r: 4.5, fill: css(COL[k]) }, svg); txt(svg, { x: x0 + 15, y: 322, transform: `translate(${i * 120} 0)` }, l);
    });
    const bound = (ovh > Math.max(s.tc, s.tm)) ? "overhead-dominated" : (s.mem ? "memory-bound" : "compute-bound");
    $("#rfxLayer").textContent = `#${li + 1} ${s.n} (${KIND[s.k]}): ${(s.f / 1e6).toFixed(1)} MFLOP, ${(s.q / 1e6).toFixed(2)} MB, ${s.I.toFixed(1)} FLOP/B → ${bound}; compute ${ms(s.tc * 1e3)}, memory ${ms(s.tm * 1e3)}, total ${ms(s.t * 1e3)}`;
    $("#rfxRes").innerHTML = resHTML([
      ["Work", (R.F / B / 1e9).toFixed(2) + " GFLOP/image", `${R.n} kernels · ${MB(R.Q)} moved per batch`],
      ["Roofline latency", ms(R.T * 1e3), `batch ${B} · FLOPs alone ${ms(R.Tflop * 1e3)} (${(R.T / R.Tflop).toFixed(1)}×)`],
      ["Memory-bound kernels", `${R.nMem} of ${R.n}`, `memory roof ${(100 * R.Tmem / R.T).toFixed(0)}% of time · overhead ${(100 * R.Tovh / R.T).toFixed(0)}%`],
      ["Throughput", comma(B / R.T) + " img/s", "upper bound: real kernels reach a fraction of peak"]
    ]);
  }
  function init() {
    segInit("rfxDev", dev, v => { dev = v; precButtons(); render(); });
    segInit("rfxNet", net, v => { net = v; render(); });
    setPr = segInit("rfxPr", pr, v => { pr = v; render(); });
    ["rfxB", "rfxO", "rfxL"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#rfxF").addEventListener("change", render);
    precButtons(); render();
  }
  return { init, render };
})();

/* ================= fusion counter ================= */
const Fsn = (function () {
  const BLOCKS = [
    { n: "3×3 conv → BN → ReLU", H: 56, C: 64, K: 64, ks: 3, dw: 0, res: 0, act: "ReLU" },
    { n: "1×1 conv → BN → add → ReLU", H: 56, C: 64, K: 256, ks: 1, dw: 0, res: 1, act: "ReLU" },
    { n: "depthwise → BN → ReLU6", H: 112, C: 96, K: 96, ks: 3, dw: 1, res: 0, act: "ReLU6" }
  ];
  const OVH = 2e-6;
  let blk = 1, dev = 2;
  /* fold: BN folded into the weights; act/add: in the conv epilogue (only as an unbroken chain after the conv);
     chain: the remaining elementwise ops run as one kernel */
  function fusionKernels(bl, B, b, o) {
    const E = B * bl.H * bl.H, inE = E * bl.C, outE = E * bl.K;
    const w = bl.dw ? bl.ks * bl.ks * bl.C : bl.ks * bl.ks * bl.C * bl.K;
    const conv = { n: bl.dw ? "dw conv" : "conv", f: 2 * E * w, q: b * (inE + outE + w) };
    const ops = [];
    if (!o.fold) ops.push({ n: "BN", f: 2, rd: 1 });
    if (bl.res) ops.push({ n: "add", f: 1, rd: 2, fuse: o.add });
    ops.push({ n: bl.act, f: 1, rd: 1, fuse: o.act });
    let i = 0;
    while (i < ops.length && ops[i].fuse) { conv.f += ops[i].f * outE; conv.q += (ops[i].rd - 1) * b * outE; conv.n += "+" + ops[i].n; i++; }
    const K = [conv], rest = ops.slice(i);
    if (rest.length && o.chain) {
      const extra = rest.reduce((s, p) => s + p.rd - 1, 0);
      K.push({ n: rest.map(p => p.n).join("+"), f: rest.reduce((s, p) => s + p.f, 0) * outE, q: b * (2 + extra) * outE });
    } else rest.forEach(p => K.push({ n: p.n, f: p.f * outE, q: b * (p.rd + 1) * outE }));
    return K;
  }
  function row(svg, y, label, K, R, scaleT, scaleQ) {
    const x0 = 20, W = 640;
    txt(svg, { x: x0, y: y - 8, class: "ks-t" }, label);
    let x = x0;
    const cols = ["--accent", "--hot", "--good", "--bad"];
    K.forEach((k, i) => {
      const w = Math.max(2, k.t / scaleT * W);
      svgEl("rect", { x, y, width: w - 1.5, height: 30, rx: 3, fill: css(cols[i % 4]), "fill-opacity": 0.8 }, svg);
      if (w > 46) txt(svg, { x: x + w / 2, y: y + 19, "text-anchor": "middle", style: `fill:${css("--bg")}` }, k.n);
      x += w;
    });
    svgEl("rect", { x: x0, y: y + 36, width: Math.max(2, R.Q / scaleQ * W), height: 8, rx: 2, fill: css("--muted"), "fill-opacity": 0.6 }, svg);
    txt(svg, { x: x0, y: y + 60 }, `${K.length} kernel${K.length > 1 ? "s" : ""} · ${(R.Q / 1e6).toFixed(2)} MB moved (grey bar) · ${(R.T * 1e6).toFixed(1)} µs (coloured bar)`);
  }
  function render() {
    const B = Math.pow(2, +$("#fsnB").value);
    $("#fsnBo").textContent = B;
    const bl = BLOCKS[blk], D = DEV[dev], pi = D.peak[1], beta = D.bw;
    const o = { fold: $("#fsnFold").checked, add: $("#fsnAdd").checked, act: $("#fsnAct").checked, chain: $("#fsnChain").checked };
    $("#fsnAdd").disabled = !bl.res; $("#fsnAdd").parentNode.style.opacity = bl.res ? "" : "0.5";
    const K0 = fusionKernels(bl, B, 2, {}), K1 = fusionKernels(bl, B, 2, o);
    const R0 = timeOf(K0, pi, beta, OVH), R1 = timeOf(K1, pi, beta, OVH);
    const svg = $("#svgFsn"); svg.innerHTML = "";
    row(svg, 34, "Unfused", K0, R0, R0.T, R0.Q);
    row(svg, 150, "With the fusions ticked above", K1, R1, R0.T, R0.Q);
    const convI = K1[0].I;
    $("#fsnRes").innerHTML = resHTML([
      ["Kernels", `${K0.length} → ${K1.length}`, `each launch costs a fixed 2 µs here · block FLOPs ${(R0.F / 1e6).toFixed(1)} → ${(R1.F / 1e6).toFixed(1)} M`],
      ["Bytes moved", `${(R0.Q / 1e6).toFixed(2)} → ${(R1.Q / 1e6).toFixed(2)} MB`, `${(100 * (1 - R1.Q / R0.Q)).toFixed(0)}% less traffic`],
      ["Estimated time", `${(R0.T * 1e6).toFixed(1)} → ${(R1.T * 1e6).toFixed(1)} µs`, `${(R0.T / R1.T).toFixed(2)}× faster on the ${D.name}, FP16, batch ${B}`],
      ["Convolution kernel", convI.toFixed(1) + " FLOP/B", (K1[0].tm > K1[0].tc ? "memory-bound" : "compute-bound") + ` (the ${D.name}'s FP16 ridge is ${(pi / beta).toFixed(0)})`]
    ]);
  }
  function init() {
    segInit("fsnBlk", blk, v => { blk = v; render(); });
    segInit("fsnDev", dev, v => { dev = v; render(); });
    $("#fsnB").addEventListener("input", render);
    ["fsnFold", "fsnAdd", "fsnAct", "fsnChain"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render };
})();

/* ================= dynamic batching simulator ================= */
const Dbs = (function () {
  const SIM = 10;
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function arrivals(lambda, seed) { const R = mulberry32(seed), A = []; let t = 0; for (;;) { t += -Math.log(1 - R()) / lambda; if (t > SIM) break; A.push(t); } return A; }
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
      if (tf > SIM * 3) return { unstable: true };
    }
    const s = Float64Array.from(lat).sort(), pct = p => s[Math.min(n - 1, Math.floor(p * n))];
    return { lat, p50: pct(0.5), p99: pct(0.99), mean: s.reduce((x, y) => x + y, 0) / n, util: busy / Math.max(SIM, tf), avgB: n / batches, unstable: tf > SIM * 1.5, n };
  }
  const axisLabels = (svg, x0, x1, y0, y1, xl, yl) => {
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, xl);
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, yl);
  };
  function render() {
    const lam = +$("#dbsL").value, maxB = Math.pow(2, +$("#dbsB").value), wait = +$("#dbsW").value / 1000, a = +$("#dbsA").value / 1000, b = +$("#dbsP").value / 1000, slo = +$("#dbsS").value;
    $("#dbsLo").textContent = lam; $("#dbsBo").textContent = maxB; $("#dbsWo").textContent = Math.round(wait * 1000) + " ms"; $("#dbsAo").textContent = (a * 1000) + " ms"; $("#dbsPo").textContent = (b * 1000).toFixed(2) + " ms"; $("#dbsSo").textContent = slo + " ms";
    const R = simulate(lam, maxB, wait, a, b), cap = maxB / (a + b * maxB);
    /* histogram */
    const svg = $("#svgDbsA"); svg.innerHTML = "";
    const x0 = 44, x1 = 320, y0 = 14, y1 = 240;
    if (R.unstable) {
      txt(svg, { x: (x0 + x1) / 2, y: 120, "text-anchor": "middle", class: "ks-t" }, "Overloaded: the queue grows");
      txt(svg, { x: (x0 + x1) / 2, y: 140, "text-anchor": "middle" }, `capacity ≈ ${comma(cap)} requests/s at batch ${maxB}`);
    } else {
      const s = Float64Array.from(R.lat).sort(), top = s[Math.floor(0.999 * (s.length - 1))] * 1000, bins = 36, h = new Array(bins).fill(0);
      R.lat.forEach(v => { h[Math.min(bins - 1, Math.floor(v * 1000 / top * bins))]++; });
      const hm = Math.max(...h);
      h.forEach((c, k) => svgEl("rect", { x: x0 + k * (x1 - x0) / bins, y: y1 - c / hm * (y1 - y0 - 24), width: (x1 - x0) / bins - 1, height: c / hm * (y1 - y0 - 24), fill: css("--accent"), "fill-opacity": 0.7 }, svg));
      [[R.p50, "p50", "--good"], [R.p99, "p99", "--bad"]].forEach(([v, l, c], k) => {
        const xx = x0 + Math.min(1, v * 1000 / top) * (x1 - x0);
        svgEl("line", { x1: xx, y1: y0 + 10, x2: xx, y2: y1, stroke: css(c), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
        txt(svg, { x: Math.min(xx + 4, x1 - 30), y: y0 + 12 + k * 14, style: `fill:${css(c)}` }, l);
      });
      [0, 0.5, 1].forEach(f => txt(svg, { x: x0 + f * (x1 - x0), y: y1 + 15, "text-anchor": f === 1 ? "end" : "middle" }, (f * top).toFixed(1)));
    }
    axisLabels(svg, x0, x1, y0, y1, "request latency (ms) →", "share of requests");
    /* p99 against arrival rate */
    const s2 = $("#svgDbsB"); s2.innerHTML = "";
    const lams = []; for (let l = 100; l <= 3000; l += 100) lams.push(l);
    const capMs = 100, X = l => x0 + (l - 100) / 2900 * (x1 - x0), Y = v => y1 - Math.min(capMs, v) / capMs * (y1 - y0);
    [0, 25, 50, 75, 100].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, String(v)); });
    [100, 1000, 2000, 3000].forEach(l => txt(s2, { x: X(l), y: y1 + 15, "text-anchor": l === 3000 ? "end" : "middle" }, String(l)));
    axisLabels(s2, x0, x1, y0, y1, "arrival rate (requests/s) →", "p99 latency (ms)");
    svgEl("line", { x1: x0, y1: Y(slo), x2: x1, y2: Y(slo), stroke: css("--bad"), "stroke-width": 1.2, "stroke-dasharray": "6 4" }, s2);
    txt(s2, { x: x1 - 2, y: Y(slo) - 4, "text-anchor": "end", style: `fill:${css("--bad")}` }, "SLO");
    let meet = 0;
    [[maxB, wait, "--accent", true], [1, 0, "--muted", false]].forEach(([mb, w, c, main]) => {
      let dd = "", open = false;
      for (const l of lams) {
        const r = simulate(l, mb, w, a, b);
        if (r.unstable || r.p99 * 1000 > capMs) { if (open) dd += `L${X(l).toFixed(1)} ${Y(capMs).toFixed(1)}`; break; }
        if (main && r.p99 * 1000 <= slo) meet = l;
        dd += (open ? "L" : "M") + X(l).toFixed(1) + " " + Y(r.p99 * 1000).toFixed(1); open = true;
      }
      if (dd) svgEl("path", { d: dd, fill: "none", stroke: css(c), "stroke-width": 2 }, s2);
    });
    svgEl("line", { x1: X(lam), y1: y0, x2: X(lam), y2: y1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, s2);
    svgEl("line", { x1: x0, y1: 280, x2: x0 + 18, y2: 280, stroke: css("--accent"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 24, y: 284 }, `batch ≤ ${maxB}, ${Math.round(wait * 1000)} ms delay`);
    svgEl("line", { x1: x0 + 190, y1: 280, x2: x0 + 208, y2: 280, stroke: css("--muted"), "stroke-width": 2 }, s2); txt(s2, { x: x0 + 214, y: 284 }, "batch 1");
    /* queueing law, batch 1 */
    const s3 = $("#svgDbsC"); s3.innerHTML = "";
    const S = (a + b) * 1000, cx0 = 60, cx1 = 660, cy0 = 14, cy1 = 200, ymax = 20 * S;
    const CX = r => cx0 + r * (cx1 - cx0), CY = v => cy1 - Math.min(v, ymax) / ymax * (cy1 - cy0);
    [0, 5, 10, 15, 20].forEach(m => { svgEl("line", { x1: cx0, y1: CY(m * S), x2: cx1, y2: CY(m * S), stroke: css("--line"), "stroke-width": 0.5 }, s3); txt(s3, { x: cx0 - 6, y: CY(m * S) + 4, "text-anchor": "end" }, m + "×"); });
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(r => txt(s3, { x: CX(r), y: cy1 + 15, "text-anchor": r === 1 ? "end" : "middle" }, r.toFixed(1)));
    svgEl("line", { x1: cx0, y1: cy1, x2: cx1, y2: cy1, stroke: css("--line") }, s3);
    txt(s3, { x: cx1, y: cy1 + 31, "text-anchor": "end" }, "utilization ρ = arrival rate × service time →");
    txt(s3, { x: 14, y: (cy0 + cy1) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(cy0 + cy1) / 2})` }, "latency ÷ service time");
    const curve = (f, dash, col) => { let d = ""; for (let r = 0.01; r <= 0.985; r += 0.005) { const v = f(r); if (v > ymax) break; d += (d ? "L" : "M") + CX(r).toFixed(1) + " " + CY(v).toFixed(1); } svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": 1.8, "stroke-dasharray": dash || "" }, s3); };
    curve(r => S + r * S / (2 * (1 - r)), "", "--accent");
    curve(r => S / (1 - r), "6 4", "--muted");
    for (let r = 0.1; r <= 0.951; r += 0.05) {
      const q = simulate(r / (S / 1000), 1, 0, a, b);
      if (q.unstable) continue;
      const m = q.mean * 1000, p = q.p99 * 1000;
      if (m <= ymax) svgEl("circle", { cx: CX(r), cy: CY(m), r: 3.6, fill: css("--accent") }, s3);
      if (p <= ymax) svgEl("circle", { cx: CX(r), cy: CY(p), r: 3.6, fill: "none", stroke: css("--bad"), "stroke-width": 1.5 }, s3);
    }
    const ly = 30, lx = cx0 + 14;
    svgEl("rect", { x: lx - 6, y: ly - 16, width: 250, height: 66, rx: 4, fill: css("--surface"), "fill-opacity": 0.9, stroke: css("--line") }, s3);
    [["simulated mean", "dot"], ["simulated p99", "ring"], ["M/D/1 mean (constant service)", "line"], ["M/M/1 mean (random service)", "dash"]].forEach(([l, k], i) => {
      const yy = ly - 4 + i * 14, xx = lx + 4;
      if (k === "dot") svgEl("circle", { cx: xx + 6, cy: yy, r: 3.6, fill: css("--accent") }, s3);
      else if (k === "ring") svgEl("circle", { cx: xx + 6, cy: yy, r: 3.6, fill: "none", stroke: css("--bad"), "stroke-width": 1.5 }, s3);
      else svgEl("line", { x1: xx - 2, y1: yy, x2: xx + 16, y2: yy, stroke: css(k === "line" ? "--accent" : "--muted"), "stroke-width": 2, "stroke-dasharray": k === "dash" ? "6 4" : "" }, s3);
      txt(s3, { x: xx + 24, y: yy + 4 }, l);
    });
    $("#dbsRes").innerHTML = R.unstable ? resHTML([
      ["Status", "overloaded", `${lam}/s arrive; capacity ${comma(cap)}/s at batch ${maxB}`],
      ["Meets the SLO up to", meet ? comma(meet) + " req/s" : "never", `p99 ≤ ${slo} ms with these settings`],
      ["Fix", "batch more or add GPUs", "or cut per-image cost (INT8, smaller model)"]
    ]) : resHTML([
      ["p50 / p99", `${(R.p50 * 1000).toFixed(1)} / ${(R.p99 * 1000).toFixed(1)} ms`, `mean ${(R.mean * 1000).toFixed(1)} ms · ${R.p99 * 1000 <= slo ? "meets" : "misses"} the ${slo} ms SLO`],
      ["Average batch", R.avgB.toFixed(1), `max ${maxB}`],
      ["GPU busy", (100 * R.util).toFixed(0) + "%", `load is ${(100 * lam / cap).toFixed(0)}% of capacity at full batches` + (lam / cap > 0.85 ? ": tails grow fast" : "")],
      ["Capacity", comma(cap) + "/s", `no batching ${comma(1 / (a + b))}/s · SLO met up to ${meet ? comma(meet) : "—"}/s`]
    ]);
  }
  function init() { ["dbsL", "dbsB", "dbsW", "dbsA", "dbsP", "dbsS"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render, simulate };
})();

/* ================= end-to-end latency budget ================= */
const Lbg = (function () {
  /* decode/resize: measured for this lesson (Pillow, one core of a 2.3 GHz Xeon); normalize + HWC→CHW 640×640 float32: 1.95 ms */
  const SRC = [
    { n: "1080p JPEG", w: 1920, h: 1080, dec: 10.0, rs: 2.05 },
    { n: "4K JPEG", w: 3840, h: 2160, dec: 41.7, rs: 5.96 },
    { n: "12 MP JPEG", w: 4032, h: 3024, dec: 64.3, rs: 8.73 },
    { n: "1080p video frame", w: 1920, h: 1080, dec: 0, rs: 2.05 }
  ];
  /* T4, TensorRT FP16, batch 1 (YOLOv10 paper, table 1, via lesson 6.9) */
  const MODELS = [{ n: "YOLOv8-N", fwd: 1.77, nms: 4.39 }, { n: "YOLOv8-X", fwd: 12.83, nms: 4.03 }];
  const NORM = 1.95, T4BW = 320e9, KOVH = 0.002;
  let src = 0, pre = 0, model = 0, piped = 0;
  function budget(o) {
    const s = SRC[o.src], m = MODELS[o.model], bw = (o.pinned ? 12 : 6) * 1e9;
    const px = 640 * 640 * 3, frame = s.w * s.h * 3;
    const copyB = o.pre === 0 ? 4 * px : o.pre === 1 ? px : frame;
    const st = {
      decode: s.dec, resize: o.pre <= 1 ? s.rs : 0, norm: o.pre === 0 ? NORM : 0,
      h2d: 1000 * copyB / bw,
      gpre: o.pre === 0 ? 0 : 1000 * (o.pre === 2 ? frame + 2 * px : 3 * px) / T4BW + KOVH * (o.pre === 2 ? 2 : 1),
      model: m.fwd, nms: o.nms ? m.nms : 0,
      d2h: 1000 * (300 * 6 * 4) / bw
    };
    const cpuT = st.decode + st.resize + st.norm, copyT = st.h2d + st.d2h, gpuT = st.gpre + st.model + st.nms;
    const lat = cpuT + copyT + gpuT;
    let thr, bott;
    if (!o.piped) { thr = 1000 / lat; bott = "serial: the sum of all stages"; }
    else {
      const gpuStage = o.pinned ? gpuT : gpuT + copyT;
      const stages = [["CPU stage", cpuT / o.workers], [o.pinned ? "GPU stage" : "GPU stage + pageable copies", gpuStage]];
      if (o.pinned) stages.push(["copy engine", copyT]);
      stages.sort((x, y) => y[1] - x[1]);
      thr = 1000 / stages[0][1]; bott = stages[0][0];
    }
    return { st, cpuT, copyT, gpuT, lat, thr, bott, copyMB: copyB / 1e6 };
  }
  const STAGES = [["decode", "decode", "--hot", 0.9], ["resize", "resize", "--hot", 0.65], ["norm", "normalize", "--hot", 0.45], ["h2d", "copy in", "--muted", 0.9], ["gpre", "GPU prep", "--good", 0.9], ["model", "network", "--accent", 0.9], ["nms", "NMS", "--bad", 0.9], ["d2h", "copy out", "--muted", 0.9]];
  function render() {
    const W = +$("#lbgW").value; $("#lbgWo").textContent = W;
    const o = { src, pre, model, piped, workers: W, pinned: $("#lbgPin").checked, nms: $("#lbgNms").checked };
    const r = budget(o);
    const svg = $("#svgLbg"); svg.innerHTML = "";
    /* one request as a bar */
    const x0 = 20, Wd = 640, scale = Wd / Math.max(25, r.lat);
    txt(svg, { x: x0, y: 16, class: "ks-t" }, `One request: ${r.lat.toFixed(1)} ms`);
    let x = x0;
    STAGES.forEach(([k, l, c, op]) => {
      const w = r.st[k] * scale; if (w <= 0) return;
      svgEl("rect", { x, y: 24, width: Math.max(1, w - 1), height: 26, rx: 2, fill: css(c), "fill-opacity": op }, svg);
      const full = `${l} ${r.st[k].toFixed(1)}`, short = r.st[k].toFixed(1), fit = (t) => t.length * 6.8 + 8 < w;
      const lbl = fit(full) ? full : fit(short) ? short : "";
      if (lbl) txt(svg, { x: x + w / 2, y: 41, "text-anchor": "middle", style: `fill:${css(op < 0.6 ? "--ink" : "--bg")}` }, lbl);
      x += w;
    });
    [["CPU: decode, resize, normalize", "--hot"], ["copies", "--muted"], ["GPU prep", "--good"], ["network", "--accent"], ["NMS", "--bad"]].forEach(([l, c], i) => {
      const lx = x0 + [0, 222, 300, 390, 476][i];
      svgEl("rect", { x: lx, y: 72, width: 10, height: 10, rx: 2, fill: css(c) }, svg); txt(svg, { x: lx + 14, y: 81 }, l);
    });
    const step = r.lat > 50 ? 20 : 5;
    for (let t = 0; t * scale <= Wd + 0.5; t += step) txt(svg, { x: x0 + t * scale, y: 64, "text-anchor": "middle" }, t + (t === 0 ? " ms" : ""));
    /* timeline of 6 frames */
    const N = 6, lanes = piped ? Math.min(W, 4) : 1, events = [];
    const cpu = r.cpuT, cp = o.pinned ? r.copyT : 0, gpu = o.pinned ? r.gpuT : r.gpuT + r.copyT;
    if (!piped) { let t = 0; for (let i = 0; i < N; i++) { events.push(["cpu", 0, i, t, cpu]); t += cpu; if (cp) { events.push(["copy", 0, i, t, cp]); t += cp; } events.push(["gpu", 0, i, t, gpu]); t += gpu; } }
    else {
      const wfree = new Array(W).fill(0); let cfree = 0, gfree = 0;
      for (let i = 0; i < N; i++) {
        let wk = 0; for (let k = 1; k < W; k++) if (wfree[k] < wfree[wk]) wk = k;
        const c0 = wfree[wk]; wfree[wk] = c0 + cpu; events.push(["cpu", wk, i, c0, cpu]);
        let t = c0 + cpu;
        if (cp) { const s0 = Math.max(t, cfree); cfree = s0 + cp; events.push(["copy", 0, i, s0, cp]); t = s0 + cp; }
        const g0 = Math.max(t, gfree); gfree = g0 + gpu; events.push(["gpu", 0, i, g0, gpu]);
      }
    }
    const tEnd = Math.max(...events.map(e => e[3] + e[4]));
    const ty0 = 122, lh = 22, tx0 = 92, tW = 568, ts = tW / tEnd;
    const laneY = { cpu: k => ty0 + Math.min(k, 3) * (lh - 6), copy: () => ty0 + lanes * (lh - 6) + 8, gpu: () => ty0 + lanes * (lh - 6) + 8 + lh + 4 };
    txt(svg, { x: x0, y: ty0 - 12, class: "ks-t" }, `Six frames waiting at time 0, ${piped ? "pipelined" : "serial"}: the last is done at ${tEnd.toFixed(0)} ms`);
    txt(svg, { x: x0, y: laneY.cpu(0) + 12 }, lanes > 1 ? `CPU ×${W}` : "CPU");
    if (cp) txt(svg, { x: x0, y: laneY.copy() + 13 }, "copy");
    txt(svg, { x: x0, y: laneY.gpu() + 13 }, o.pinned ? "GPU" : "GPU+copy");
    const colOf = { cpu: "--hot", copy: "--muted", gpu: "--accent" };
    events.forEach(([kind, lane, i, t0, d]) => {
      if (kind === "cpu" && lane > 3) return;
      const y = kind === "cpu" ? laneY.cpu(lane) : laneY[kind](), h = kind === "cpu" ? lh - 8 : lh - 4, w = Math.max(1.5, d * ts - 1);
      svgEl("rect", { x: tx0 + t0 * ts, y, width: w, height: h, rx: 2, fill: css(colOf[kind]), "fill-opacity": i % 2 ? 0.55 : 0.9 }, svg);
      if (w > 14) txt(svg, { x: tx0 + t0 * ts + w / 2, y: y + h / 2 + 4, "text-anchor": "middle", style: `fill:${css("--bg")}` }, String(i + 1));
    });
    const axY = laneY.gpu() + lh + 14;
    [0, 0.25, 0.5, 0.75, 1].forEach(f => txt(svg, { x: tx0 + f * tW, y: axY, "text-anchor": f === 1 ? "end" : "middle" }, (f * tEnd).toFixed(0) + (f === 1 ? " ms" : "")));
    svg.setAttribute("viewBox", `0 0 680 ${Math.ceil(axY + 10)}`);
    $("#lbgRes").innerHTML = resHTML([
      ["Latency per request", r.lat.toFixed(1) + " ms", `CPU ${r.cpuT.toFixed(1)} · copies ${r.copyT.toFixed(2)} (${r.copyMB.toFixed(1)} MB in) · GPU ${r.gpuT.toFixed(1)} ms`],
      ["Throughput", r.thr.toFixed(0) + " requests/s", "limited by " + r.bott],
      ["Network share", (100 * r.st.model / r.lat).toFixed(0) + "%", `${MODELS[model].n} forward ${r.st.model.toFixed(2)} ms of ${r.lat.toFixed(1)} ms`]
    ]);
  }
  function init() {
    segInit("lbgSrc", src, v => { src = v; render(); });
    segInit("lbgPre", pre, v => { pre = v; render(); });
    segInit("lbgMod", model, v => { model = v; render(); });
    segInit("lbgPip", piped, v => { piped = v; render(); });
    $("#lbgW").addEventListener("input", render);
    ["lbgPin", "lbgNms"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render, budget };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Roofline bound", "t ≥ max(W/π, Q/β); attainable rate ≤ min(π, I·β) with I = W/Q. Ridge I* = π/β: A100 FP16 153, T4 FP16 203, H100 FP16 295 FLOPs per byte."],
  ["Three walls", "Compute-bound: cut FLOPs or use faster arithmetic. Memory-bound: cut bytes (fusion, lower precision). Overhead-bound: fewer kernels, CUDA graphs, bigger batches."],
  ["Intensity by layer (FP16, batch 1)", "ResNet-50 3×3 conv ~170; 1×1 ~70; depthwise 1.7–4.5; FC 1; BN 0.5, ReLU 0.25, add 0.17."],
  ["What batching changes", "FC/weight-heavy layers: I ≈ 2B/b, grows with batch. Activation-heavy convs and depthwise: unchanged. Batch-1 latency on big GPUs is mostly launch overhead."],
  ["Fusion", "Fold BN into weights (exact at inference); run bias/act/add in the conv epilogue; merge elementwise chains. Cannot cross global reductions (SE pool, softmax), layout changes or data-dependent shapes."],
  ["NHWC and channels", "Tensor Core convs want channels-last; NCHW costs transposes. Channels divisible by 8 for FP16; implicit GEMM never builds the im2col matrix."],
  ["Benchmark rules", "Synchronize (or CUDA events), warm up, inference_mode, ≥1,000 runs for p99, ship conditions (precision, batch, resolution, runtime), sustained thermals and power mode."],
  ["Batching curve", "t(B) = a + bB; X(B) = B/(a + bB) → 1/b; half of the limit at B = a/b. Dynamic batching: max batch first, then max queue delay up to the latency budget."],
  ["Little's law and M/M/1", "L = λW for any stable system. M/M/1: W = (1/μ)/(1 − ρ), p99 = ln100/(μ − λ) ≈ 4.6 W. Constant service (M/D/1) halves the queueing, not the 1/(1−ρ)."],
  ["TensorRT in 2026", "Strongly typed; per-GPU tactic autotuning; INT8/FP8 via Q/DQ nodes (implicit calibrators removed in TRT 11); optimization profiles min/opt/max; engine tied to GPU type and TRT version."],
  ["Fallback and partitions", "Runtimes split the graph by operator support (ORT providers by priority, ExecuTorch delegates). Each partition boundary costs a hand-over; count partitions, not just unsupported ops."],
  ["Cost and energy", "Cost per image = price/(3600·X·u). Energy = P/X joules. Pinned memory, uint8 copies, pipelining and NMS-free heads often beat model changes end to end."]
];

/* ================= questions ================= */
const QS = [
  { id: "ridge", type: "numeric", diff: 1,
    stem: "<p>A T4 delivers 65 TFLOPS in FP16 and 320 GB/s of memory bandwidth. What is its ridge point, in FLOPs per byte? Round to the nearest whole number.</p>",
    answer: 203, tol: 1.5, unit: "FLOPs/byte",
    mistakes: { 0.005: "That is bandwidth divided by compute. The ridge is compute divided by bandwidth.", 203125: "Units: 65 TFLOPS is 65 × 10¹² and 320 GB/s is 320 × 10⁹, so the ratio is 203, not 203,125.", 0.2: "Check the powers of ten: tera is 10¹², giga is 10⁹." },
    explain: "<p>\\(I^* = \\pi/\\beta = 65\\times10^{12} / 320\\times10^{9} \\approx 203\\). A kernel needs at least 203 FLOPs per byte of DRAM traffic to use the T4's full FP16 arithmetic.</p>" },
  { id: "membound", type: "multi", diff: 1,
    stem: "<p>Which of these are memory-bound on a modern data-centre GPU in FP16? Select all that apply.</p>",
    options: [
      ["A 3×3 depthwise convolution on a 112×112 map", "Correct: about 9 multiply-adds per value read and written, roughly 4.5 FLOPs per byte, far below any GPU's ridge."],
      ["An unfused residual add", "Correct: one addition per three values moved, about 0.17 FLOPs per byte."],
      ["A 2048 → 1000 fully connected layer at batch 1", "Correct: every weight is read for a single multiply-add, about 1 FLOP per byte."],
      ["A 3×3 convolution with 256 input and 256 output channels on a 56×56 map", "Wrong: each input value is reused across 9 kernel positions and 256 outputs; its intensity is in the hundreds, above an A100's ridge of 153."]
    ], correct: [0, 1, 2],
    explain: "<p>Memory-bound layers get faster with fewer bytes (fusion, lower precision), not with fewer FLOPs. The dense 3×3 convolution is the one place where cutting FLOPs pays directly.</p>" },
  { id: "timing", type: "code", diff: 2,
    stem: "<p>This benchmark reports 0.4 ms per image for ResNet-50 on a GPU, which seems too fast. What is the main problem?</p><pre><code>model = model.cuda().eval()\nx = torch.randn(1, 3, 224, 224, device=\"cuda\")\nt0 = time.time()\nfor _ in range(100):\n    y = model(x)\nprint((time.time() - t0) / 100 * 1000, \"ms\")</code></pre>",
    options: [
      ["torch.randn should be called inside the loop.", "That would add work, not explain a too-fast number."],
      ["GPU calls are asynchronous: without torch.cuda.synchronize() before reading the clock, the loop mostly measures how fast the CPU can queue kernels. There is also no warmup, autograd is on, and a mean hides the tail.", "Correct. Synchronize or use CUDA events, warm up first, use torch.inference_mode(), and report percentiles."],
      ["time.time() cannot measure milliseconds.", "Over 100 iterations its resolution is fine; the problem is what is being timed."],
      ["eval() skips some layers.", "eval() only changes BatchNorm and dropout behaviour; all layers still run."]
    ], correct: [1],
    explain: "<p>PyTorch's CUDA documentation: time measurements without synchronization are not accurate. The fix is in the lesson's \"wrong and right\" example.</p>" },
  { id: "thr", type: "numeric", diff: 1,
    stem: "<p>A model's batch latency is 2 ms + 0.5 ms per image. What is its throughput at batch 16, in images per second?</p>",
    answer: 1600, tol: 1, unit: "img/s",
    mistakes: { 2000: "That is the limit 1/b for an infinite batch. At batch 16 the latency is 2 + 8 = 10 ms.", 400: "That is batch 1: 1 image per 2.5 ms.", 8000: "Throughput is images per batch divided by batch time: 16 / 10 ms, not 16 / 2 ms." },
    explain: "<p>\\(t(16) = 2 + 0.5\\cdot16 = 10\\) ms, so \\(16 / 0.010\\,\\text{s} = 1{,}600\\) images per second. Half the 2,000 limit is reached at \\(B = a/b = 4\\).</p>" },
  { id: "little", type: "numeric", diff: 1,
    stem: "<p>A service receives 1,200 requests per second and each spends on average 25 ms inside. How many requests are inside on average?</p>",
    answer: 30, tol: 0.5, unit: "requests",
    mistakes: { 30000: "Convert milliseconds to seconds: 25 ms = 0.025 s.", 48: "That is 1,200 / 25; Little's law multiplies rate by time.", 0.03: "Multiply, do not divide: L = λW = 1,200 × 0.025." },
    explain: "<p>Little's law: \\(L = \\lambda W = 1{,}200 \\times 0.025 = 30\\). Size connection pools, buffers and memory for at least that many requests in flight, more for bursts.</p>" },
  { id: "mm1", type: "numeric", diff: 2,
    stem: "<p>A single GPU worker serves requests one at a time in 4 ms each on average. Requests arrive randomly at 200 per second. Treat it as an M/M/1 queue. What is the average time a request spends in the system, in ms?</p>",
    answer: 20, tol: 0.5, unit: "ms",
    mistakes: { 4: "That is the service time alone; at 80% utilization requests also queue.", 16: "That is the waiting time in the queue only; add the 4 ms of service.", 5: "W = (1/μ)/(1 − ρ) with ρ = 0.8, so divide 4 ms by 0.2, not multiply." },
    explain: "<p>\\(\\mu = 250\\)/s, \\(\\rho = 200/250 = 0.8\\), \\(W = 1/(\\mu-\\lambda) = 1/50\\) s = 20 ms: five times the service time. The p99 is about \\(4.6\\times20 = 92\\) ms.</p>" },
  { id: "fuse", type: "single", diff: 2,
    stem: "<p>A block is conv → BatchNorm → residual add → ReLU. BN is folded into the weights, and the runtime puts the ReLU in the convolution's epilogue, but the residual add stays a separate kernel. What happens?</p>",
    options: [
      ["The ReLU is fused, so the block runs in two kernels: conv+ReLU, then add.", "Wrong order: the ReLU comes after the add. Applying it before the add would change the function."],
      ["The ReLU cannot move into the epilogue, because the unfused add sits between the convolution and the ReLU; the block stays at three kernels (conv, add, ReLU) unless the add is fused too or the add and ReLU are merged into one elementwise kernel.", "Correct. Epilogue fusion works only as an unbroken chain right after the convolution."],
      ["Folding BN removes the need for the add.", "BN folding changes the conv's weights and bias; the residual add is a different operation."],
      ["The FLOPs of the block fall by half.", "Fusion barely changes FLOPs; it removes memory passes and launches."]
    ], correct: [1],
    explain: "<p>The fusion counter shows it: for the 1×1 block, ticking only \"activation in the epilogue\" changes nothing until the add is fused as well.</p>" },
  { id: "fcbatch", type: "single", diff: 2,
    stem: "<p>Why does batching speed up a fully connected classifier much more, per image, than an early 3×3 convolution on a 56×56 map?</p>",
    options: [
      ["Fully connected layers have more FLOPs.", "FLOPs per image are unchanged by batching."],
      ["The classifier's traffic is dominated by its weights, read once per batch, so intensity grows roughly as 2B/b; the early convolution's traffic is dominated by activations, which grow with the batch, so its intensity stays the same (and is already high).", "Correct. ResNet-50's classifier goes from 1 to 58 FLOPs per byte between batch 1 and 64; the stage-2 3×3 convolution from 264 to 288."],
      ["Convolutions cannot be batched on GPUs.", "They can; their intensity just does not depend much on batch size."],
      ["Batching reduces the number of weights.", "Weights are shared across the batch, never reduced."]
    ], correct: [1],
    explain: "<p>Batching helps where weights dominate traffic: late layers, classifier heads, projections with few tokens.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put the steps of deploying a PyTorch detector to a GPU server with TensorRT in a sensible order.</p>",
    items: ["Export to ONNX with dynamic dimensions declared (torch.export-based exporter)", "Quantize or cast to the target precision before building (Q/DQ nodes, FP16)", "Build the engine on the target GPU type (fusion, tactic autotuning, optimization profiles)", "Compare outputs and the task metric against the PyTorch model on a golden set", "Benchmark end to end under realistic load, then deploy"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>Precision is fixed in the graph before building (strongly typed networks), the engine is built per GPU type, and verification comes before benchmarking: a fast wrong model is not a result.</p>" },
  { id: "engine", type: "multi", diff: 2,
    stem: "<p>Which statements about TensorRT engines (TensorRT 11) are true? Select all that apply.</p>",
    options: [
      ["By default an engine only loads with the TensorRT version that built it and on the same kind of GPU.", "Correct: the plan records the version and compute capability; compatibility modes exist but can be slower."],
      ["The builder times candidate kernels for each layer on the build GPU and keeps the fastest.", "Correct: tactic autotuning, which is why the result is GPU-specific."],
      ["INT8 engines are normally calibrated with the built-in IInt8EntropyCalibrator2.", "No longer: TensorRT 11 removed implicit quantization and its calibrators. Scales come in Q/DQ nodes calibrated before export."],
      ["An optimization profile lets one engine accept a range of input shapes, tuned for an optimum shape.", "Correct: minimum, optimum and maximum per dynamic input."],
      ["An engine built on an A100 runs on a T4 at T4 speed.", "Wrong: different compute capability, so the plan refuses to load."]
    ], correct: [0, 1, 3],
    explain: "<p>Treat engines like compiled binaries: build them in CI for each target GPU and TensorRT version, and keep the ONNX file as the portable source.</p>" },
  { id: "npu", type: "single", diff: 3,
    stem: "<p>A phone model runs in 3 ms on the NPU. After adding a new activation in each of its 16 blocks, it takes 14 ms, although the activation has almost no FLOPs. What is the most likely cause?</p>",
    options: [
      ["The NPU is thermally throttling.", "Possible on long runs, but it would not appear exactly when one operator is added."],
      ["The NPU does not support the activation, so the runtime splits the graph and hands each activation to the CPU and back: 32 hand-overs with synchronization and format conversion cost far more than the operator.", "Correct. Count partitions in the compiled graph; replace the operator with a supported one (as MobileNetV3 did with the hard sigmoid) or restructure."],
      ["The activation doubled the model's FLOPs.", "An activation adds one operation per value; it cannot double a convolutional network's FLOPs."],
      ["INT8 does not support activations.", "INT8 pipelines support common activations; the issue is this specific operator."]
    ], correct: [1],
    explain: "<p>With 0.3 ms per hand-over and 0.05 ms per CPU op (illustrative numbers), \\(16\\times(2\\cdot0.3+0.05) = 10.4\\) ms is added: the lesson's fallback example.</p>" },
  { id: "pipe", type: "numeric", diff: 3,
    stem: "<p>A pipeline has a CPU stage of 12 ms per frame (decode and resize), a copy of 0.1 ms on a separate copy engine, and a GPU stage of 6 ms. Frames are independent and the CPU stage runs on 4 worker threads in parallel. What is the maximum throughput in frames per second? Round to the nearest whole number.</p>",
    answer: 167, tol: 1, unit: "frames/s",
    mistakes: { 55: "That is the serial rate, 1/(12 + 0.1 + 6 ms). Pipelining overlaps the stages.", 83: "That is the pipelined rate with one CPU worker (1/12 ms). With 4 workers the CPU stage starts a frame every 3 ms.", 333: "The CPU stage with 4 workers allows 333 per second, but the GPU stage at 6 ms is now the slowest." },
    explain: "<p>Stage rates: CPU 4/12 ms = 333/s, copy 10,000/s, GPU 1/6 ms = 167/s. The slowest stage sets throughput: about 167 frames per second. Each frame's latency is still 18.1 ms.</p>" },
  { id: "fanout", type: "numeric", diff: 3,
    stem: "<p>A request calls 20 independent model services in parallel and waits for all of them. Each service exceeds its own p99 latency on 1% of calls. On what percentage of requests does at least one service exceed its p99? One decimal place.</p>",
    answer: 18.2, tol: 0.15, unit: "%",
    mistakes: { 1: "That is one service. With 20, the chance that all are fast is 0.99²⁰.", 20: "Adding 20 × 1% overestimates slightly; the exact value is 1 − 0.99²⁰.", 81.8: "That is the share of requests where all 20 are fast; the question asks for the complement." },
    explain: "<p>\\(1 - 0.99^{20} = 1 - 0.818 = 18.2\\%\\). Component tails compound under fan-out, so per-service SLOs must be tighter than the request's.</p>" },
  { id: "nan", type: "single", diff: 3,
    stem: "<p>A model validated in FP32 is exported to ONNX and built as an FP16 TensorRT engine. On some images it outputs NaN. Layer-by-layer comparison shows the first difference in a custom normalization that computes the sum of squares over 1,024 channels. What is the most likely cause and fix?</p>",
    options: [
      ["FP16 rounding error of about 0.05% accumulates into NaN; use more calibration images.", "Rounding errors are small and do not create NaN; calibration is for INT8."],
      ["The sum of squares exceeds FP16's maximum of 65,504 (activations of about 8 already reach it over 1,024 channels), becomes infinity, and infinity turns into NaN downstream. Keep that layer in FP32 or rescale before squaring.", "Correct. FP16 failures are usually range, not precision (lesson 10.1's softmax case is the same)."],
      ["TensorRT does not support custom layers.", "Custom ops export as standard operators or plugins; unsupported ones fail at build time, not with NaN."],
      ["The ONNX exporter dropped the normalization.", "Then the outputs would differ, not become NaN, and the layer comparison would show a missing layer."]
    ], correct: [1],
    explain: "<p>Test the exported graph in the precision it runs in, compare layer by layer, and look for overflow first: \\(8^2 \\times 1{,}024 = 65{,}536 \\gt 65{,}504\\).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "flops", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A colleague says model A will be twice as fast as model B in production because it has half the FLOPs. Explain why that may be wrong and how you would check.",
    model: `<p><b>Roofline.</b> A layer's time is at least max(FLOPs/peak, bytes/bandwidth). If its arithmetic intensity is below the ridge (153 FLOPs per byte on an A100 in FP16, 203 on a T4), it is memory-bound: fewer FLOPs at the same bytes do not make it faster.</p>
<ul>
<li><b>Memory-bound operators.</b> Depthwise convolutions (about 4.5 FLOPs per byte), elementwise ops, normalization, reshapes and concatenations: model A may have more of them.</li>
<li><b>Launch overhead.</b> More, smaller kernels: at batch 1 on a big GPU, fixed costs can dominate. In a roofline model with 2 µs per kernel, MobileNetV2 (13.6× fewer FLOPs) runs about as fast as ResNet-50 at batch 1 on an A100.</li>
<li><b>Fusion and layout.</b> One model may fuse well (conv + BN + act), the other may be full of operators that block fusion (global pools, transposes).</li>
<li><b>Utilization.</b> Narrow layers or channel counts not divisible by 8 underuse Tensor Cores.</li>
<li><b>Operator support.</b> On an NPU, one unsupported operator per block can split the graph and add hand-overs.</li>
<li><b>End to end.</b> Decode, copies and NMS may dominate both, making the model difference small.</li>
</ul>
<p><b>Check.</b> Benchmark both with the deployment runtime, precision, batch and device, correctly (warmup, synchronization, 1,000+ runs, p50/p99), profile per layer to see which wall each layer hits, and measure end to end.</p>`,
    must: ["Roofline: memory- against compute-bound", "At least two concrete reasons FLOPs mislead", "Benchmark on the target with deployment settings"],
    nice: ["Launch overhead at small batch, with an example", "Operator support and partitioning on NPUs"],
    senior: ["End-to-end view including pre- and post-processing", "Fusion and layout as part of the comparison"],
    flags: ["Agrees that FLOPs determine latency", "Benchmarks on a different device or precision than deployment"],
    follow: ["When does halving FLOPs actually halve latency?", "How would you compute a layer's arithmetic intensity?", "How does batch size change your answer?"] },
  { id: "slo", code: "M", label: "Derivation", diff: 3,
    prompt: "A model takes t(B) = 3 ms + 0.4 ms × B per batch on one GPU. Requests arrive randomly. Derive the throughput limit for a maximum batch of 16, explain how p99 latency behaves as traffic approaches it, and estimate a safe operating rate for a p99 SLO of 30 ms.",
    model: `<p><b>Capacity.</b> A full batch of 16 takes \\(3 + 6.4 = 9.4\\) ms, so at most \\(16/9.4\\,\\text{ms} = 1{,}702\\) requests per second. Without batching: \\(1/3.4\\,\\text{ms} = 294\\) per second. Half the asymptotic 2,500 per second is reached at \\(B = a/b = 7.5\\).</p>
<p><b>Latency.</b> A request waits for its batch to form (up to the configured delay), for any batch already running, and for its own batch. At low load: roughly delay + \\(a + b\\bar B\\). Near capacity the queue dominates: queueing theory gives waiting that scales as \\(1/(1-\\rho)\\) (M/M/1: \\(W = (1/\\mu)/(1-\\rho)\\), p99 \\(\\approx 4.6W\\); constant service halves the queueing part but keeps the factor).</p>
<p><b>Operating point.</b> Treat a full batch as the service unit: \\(\\rho = \\lambda/1{,}702\\). At 70% (about 1,200 per second) queues stay short and p99 is a few batch times, well under 30 ms. In a discrete-event simulation of this setup with a 4 ms delay, p99 stays below 30 ms up to about 1,500 per second and then climbs steeply. I would plan peak traffic at 1,100 to 1,300 per second per GPU and verify by load test.</p>`,
    must: ["Correct capacity 16/9.4 ms ≈ 1,700/s", "Waiting grows as 1/(1 − ρ) near saturation", "Operating point with headroom below capacity"],
    nice: ["States B = a/b for half throughput", "Distinguishes low-load latency (delay + batch time) from high-load queueing"],
    senior: ["Mentions that constant service halves queueing (Pollaczek–Khinchine) but not the 1/(1 − ρ) growth", "Validates with simulation or load test"],
    flags: ["Plans at 100% utilization", "Uses mean latency for an SLO written in p99"],
    follow: ["How does the max queue delay change p99 at low and high load?", "What changes if arrivals are burstier than Poisson?", "How many GPUs for 10,000 requests per second?"] },
  { id: "nanexport", code: "D", label: "Debug scenario", diff: 2,
    prompt: "After converting a segmentation model from PyTorch to an FP16 TensorRT engine, mIoU drops from 78.2 to 61.5 on the validation set, and some images give NaN. Walk through how you would find and fix the problem.",
    model: `<ol>
<li><b>Reproduce in isolation.</b> Run the ONNX model in ONNX Runtime FP32: if it matches PyTorch, export is fine and the problem is in the engine or precision; if not, the export is wrong (baked-in shape, traced branch, resize mode or padding semantics).</li>
<li><b>Check precision.</b> Build an FP32 engine: if it matches, FP16 is the cause.</li>
<li><b>Bisect layer by layer.</b> Compare intermediate outputs (Polygraphy for ONNX Runtime against TensorRT) on a failing image; find the first layer where the error jumps or infinity appears.</li>
<li><b>Typical causes.</b> Overflow above 65,504 (sums of squares, unnormalized large activations, exponentials, −1e9 masks); a resize operator with different align-corners semantics; dynamic shapes outside the optimization profile.</li>
<li><b>Fix.</b> Keep the offending layers in FP32 (explicit in a strongly typed graph), rescale inside the layer, or fix the export; rebuild and re-run the full validation set.</li>
<li><b>Prevent.</b> Golden inputs and outputs in CI, a tolerance per output, and the task metric as the gate.</li>
</ol>`,
    must: ["Separates export errors from precision errors", "Layer-by-layer comparison to localize", "Knows FP16 overflow at 65,504 produces inf/NaN"],
    nice: ["Mentions operator-semantics differences (resize, padding)", "Uses the task metric, not only max error"],
    senior: ["Adds conversion tests to CI with golden outputs", "Keeps sensitive layers in higher precision explicitly"],
    flags: ["Blames TensorRT without bisecting", "Accepts a large metric drop as \"normal FP16 error\""],
    follow: ["What tolerance would you expect for FP16?", "How would INT8 change your debugging?", "How do you choose the golden set?"] },
  { id: "serve", code: "S", label: "System design", diff: 3,
    prompt: "Design the serving path for an image-moderation classifier that must handle 10,000 images per second at peak with p99 under 100 ms end to end. Cover the request path, the model runtime, batching, capacity and monitoring.",
    model: `<p><b>Request path.</b> Decode is the first wall (about 5 ms per megapixel per CPU core): decode on the GPU (nvJPEG/DALI) or on a dedicated CPU pool sized by measurement; resize on the GPU; copy uint8 from pinned buffers; Triton ensemble for preprocess → model → postprocess.</p>
<p><b>Runtime.</b> Export to ONNX, quantize (Q/DQ) or cast to FP16, build TensorRT engines per GPU type in CI, verify outputs and accuracy on a golden set.</p>
<p><b>Batching.</b> Measure \\(t(B) = a + bB\\); for example \\(a\\) = 2 ms, \\(b\\) = 0.25 ms gives 3,556 images per second at batch 64 (18 ms per batch). Dynamic batching with max batch 64 and a few ms of queue delay; several instances per GPU if it helps.</p>
<p><b>Capacity.</b> At 70% of capacity: \\(10{,}000/(0.7 \\times 3{,}556) \\approx 4\\) GPUs, so 5, plus N+1 across zones. Load test at 1.5× peak with real image sizes.</p>
<p><b>Latency budget.</b> Network and load balancer, decode, queue + batch, postprocess: keep the sum of stage p99s comfortably below 100 ms.</p>
<p><b>Monitoring.</b> p50/p99 per stage, queue depth, batch-size distribution, GPU memory, error rates, score distribution drift; canary rollouts of new engines with accuracy checks. Admission control or degradation under overload.</p>`,
    must: ["Measured batching curve to size per-GPU throughput", "Headroom below saturation", "Pre-processing (decode) in the budget"],
    nice: ["Engines built per GPU type and verified", "Per-stage latency monitoring"],
    senior: ["Admission control / overload behaviour", "Uses Little's law or queue depth for autoscaling and memory sizing"],
    flags: ["Sizes at 100% utilization", "Ignores decode and network time"],
    follow: ["How do you pick the queue delay?", "What happens at 3× peak traffic?", "How do you roll out a new model version safely?"] },
  { id: "runtimes", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare deploying a PyTorch vision model with torch.compile, ONNX Runtime, TensorRT, and an on-device runtime (LiteRT, Core ML or ExecuTorch). When would you choose each, and what are the main risks?",
    model: `<ul>
<li><b>torch.compile:</b> stays in Python and PyTorch; captures graphs just in time, fuses with TorchInductor; graph breaks fall back to eager. Lowest effort for a Python service (PyTorch reported 20% average speed-up in FP32 and 36% with mixed precision over 165 models). Risks: compile time per new shape, recompilation, less aggressive than TensorRT.</li>
<li><b>ONNX Runtime:</b> portable; execution providers by priority (CUDA, TensorRT, OpenVINO, QNN, CoreML…) with CPU fallback; good for heterogeneous fleets and non-Python services. Risk: silent CPU fallback for unsupported nodes.</li>
<li><b>TensorRT:</b> best latency and throughput on NVIDIA GPUs: fusion, tactic autotuning, FP16/INT8/FP8 via Q/DQ, optimization profiles. Risks: engines tied to GPU type and version; build and verification steps; dynamic shapes need profiles.</li>
<li><b>LiteRT / Core ML / ExecuTorch:</b> phones and embedded devices, NPU delegation, INT8. Risks: operator coverage and partitioning, thermals, conversion fidelity; validate on real devices.</li>
</ul>
<p><b>Choosing:</b> by target hardware and operational constraints. Whatever the choice, keep the exported model as the source of truth, verify numerics and the task metric after every conversion, and benchmark on the target.</p>`,
    must: ["Strengths and weaknesses of each", "Hardware-specific against portable", "Conversion risks: operator support and numerics"],
    nice: ["Dynamic shapes handling (profiles, recompilation)", "Partitioning and fallback behaviour"],
    senior: ["Conversion tests in CI with golden outputs", "Operational aspects: engine versioning per GPU and driver"],
    flags: ["Claims one runtime is best everywhere", "Ignores operator support on NPUs"],
    follow: ["How would you handle an operator the NPU does not support?", "How do you validate an exported model?", "What are TensorRT optimization profiles for?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l05",
  setup() {
    Rfx.init(); Fsn.init(); Dbs.init(); Lbg.init();
    Course.onTheme(() => { Rfx.render(); Fsn.render(); Dbs.render(); Lbg.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
