/* Lesson 2.1 · LeNet: the first practical CNN */
(function () {
"use strict";
const { $, $$, css, fmt, svgEl, segInit } = Course.util;

/* ================= shared C3 table state ================= */
const LENET_TABLE = [[0,1,2],[1,2,3],[2,3,4],[3,4,5],[4,5,0],[5,0,1],[0,1,2,3],[1,2,3,4],[2,3,4,5],[3,4,5,0],[4,5,0,1],[5,0,1,2],[0,1,3,4],[1,2,4,5],[0,2,3,5],[0,1,2,3,4,5]];
const fromCols = (cols) => { const t = Array.from({ length: 6 }, () => new Array(16).fill(false)); cols.forEach((rows, c) => rows.forEach(r => { t[r][c] = true; })); return t; };
const C3P = {
  lenet: () => fromCols(LENET_TABLE),
  full: () => fromCols(Array.from({ length: 16 }, () => [0, 1, 2, 3, 4, 5])),
  groups: () => fromCols(Array.from({ length: 16 }, (_, c) => c < 8 ? [0, 1, 2] : [3, 4, 5]))
};
let table = C3P.lenet();
const listeners = [];
const changed = () => listeners.forEach(fn => fn());
const c3Params = () => { let p = 0; for (let c = 0; c < 16; c++) { let n = 0; for (let r = 0; r < 6; r++) if (table[r][c]) n++; p += n * 25 + 1; } return p; };
const isFull = () => table.every(row => row.every(Boolean));
const isLenet = () => { const L = C3P.lenet(); return table.every((row, r) => row.every((v, c) => v === L[r][c])); };

/* ================= LeNet-5 explorer ================= */
const Lenet = (function () {
  let sel = "c3";
  function layers() {
    const c3p = c3Params();
    return [
      { id: "in", name: "Input", shape: "1×32×32", params: 0, conn: 0, how: "28×28 digit centered in a 32×32 field" },
      { id: "c1", name: "C1", shape: "6×28×28", params: 156, conn: 28 * 28 * 156, how: "6 · (1·5·5 + 1) = 156 params · 28·28·156 connections" },
      { id: "s2", name: "S2", shape: "6×14×14", params: 12, conn: 14 * 14 * 6 * 5, how: "2 params per map (coefficient + bias) · 14·14·6·(4+1) connections" },
      { id: "c3", name: "C3", shape: "16×10×10", params: c3p, conn: 100 * c3p, how: isFull() ? `fully connected: 16 · (6·25 + 1) = ${fmt(c3p)}` : isLenet() ? "1998 table: 456 + 606 + 303 + 151 = 1,516" : `custom table: Σ over maps (inputs·25 + 1) = ${fmt(c3p)}` },
      { id: "s4", name: "S4", shape: "16×5×5", params: 32, conn: 5 * 5 * 16 * 5, how: "2 params per map · 5·5·16·(4+1) connections" },
      { id: "c5", name: "C5", shape: "120×1×1", params: 48120, conn: 48120, how: "120 · (16·5·5 + 1) = 48,120 · a conv that covers the whole 5×5 input" },
      { id: "f6", name: "F6", shape: "84", params: 10164, conn: 10164, how: "84 · (120 + 1) = 10,164 · 84 = a 7×12 bitmap" },
      { id: "out", name: "Output", shape: "10", params: 0, conn: 840, how: "10 RBF units · 84 inputs each · prototypes fixed, so 0 trainable params" }
    ];
  }
  function draw() {
    const svg = $("#svgLenet"); svg.innerHTML = "";
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), accS = css("--accent-soft"), good = css("--good"), goodS = css("--good-soft"), sunk = css("--sunk"), hot = css("--hot");
    const L = layers();
    const geo = [
      ["in", 1, 96, sunk, muted], ["c1", 6, 84, accS, acc], ["s2", 6, 42, goodS, good], ["c3", 16, 30, accS, acc],
      ["s4", 16, 15, goodS, good], ["c5", 120, 0, accS, acc], ["f6", 84, 0, accS, acc], ["out", 10, 0, sunk, muted]
    ];
    let x = 14; const base = 160;
    geo.forEach(([id, n, s, fill, stroke], i) => {
      const g = svgEl("g", { class: "ln-layer" + (id === sel ? " sel" : ""), tabindex: 0, role: "button", "aria-label": `Layer ${L[i].name}` }, svg);
      let w;
      if (s > 0) {
        const shown = Math.min(n, 8), off = n > 8 ? 3 : 5;
        for (let k = shown - 1; k >= 0; k--) svgEl("rect", { x: x + k * off, y: base - s - k * off, width: s, height: s, rx: 2, fill, stroke, "stroke-width": 1.1 }, g);
        w = s + (shown - 1) * off;
      } else if (id === "out") {
        for (let k = 0; k < 10; k++) svgEl("circle", { cx: x + 7, cy: base - 8 - k * 13, r: 5, fill, stroke, "stroke-width": 1.1 }, g);
        w = 14;
      } else {
        const h = id === "c5" ? 120 : 84;
        svgEl("rect", { x, y: base - h, width: 14, height: h, rx: 3, fill, stroke, "stroke-width": 1.1 }, g);
        w = 14;
      }
      const t = svgEl("text", { x: x + w / 2, y: base + 20, "text-anchor": "middle", class: "ln-n" }, g); t.textContent = L[i].name;
      const t2 = svgEl("text", { x: x + w / 2, y: base + 36, "text-anchor": "middle" }, g); t2.textContent = L[i].shape;
      if (id === sel) svgEl("rect", { x: x - 6, y: 8, width: w + 12, height: base + 40, rx: 8, fill: "none", stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, g);
      const pick = () => { sel = id; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      x += w + (i < geo.length - 1 ? [44, 40, 52, 40, 52, 46, 46][i] : 0);
    });
    const tt = svgEl("text", { x: 14, y: 222 }, svg); tt.textContent = "blue: learned conv / dense · green: trainable subsampling · gray: fixed";
  }
  function render() {
    draw();
    const L = layers(), l = L.find(v => v.id === sel);
    const totP = L.reduce((a, v) => a + v.params, 0), totC = L.reduce((a, v) => a + v.conn, 0);
    $("#lnLayer").innerHTML = [
      ["Layer", l.name, l.shape],
      ["Trainable parameters", fmt(l.params), totP ? (l.params / totP * 100).toFixed(1) + "% of the network" : ""],
      ["Connections (MACs)", fmt(l.conn), totC ? (l.conn / totC * 100).toFixed(1) + "% of the compute" : ""],
      ["How", "", l.how]
    ].map(c => `<div class="res"><span class="k">${c[0]}</span>${c[1] ? `<span class="v">${c[1]}</span>` : ""}<span class="s">${c[2]}</span></div>`).join("");
    $("#lnTable").innerHTML = `<thead><tr><th>Layer</th><th>Output</th><th class="num">Params</th><th class="num">Connections</th></tr></thead><tbody>` +
      L.map(v => `<tr${v.id === sel ? ' class="hl"' : ""}><td>${v.name}</td><td class="mono">${v.shape}</td><td class="num">${fmt(v.params)}</td><td class="num">${fmt(v.conn)}</td></tr>`).join("") +
      `<tr class="tot"><td>Total</td><td></td><td class="num">${fmt(totP)}</td><td class="num">${fmt(totC)}</td></tr></tbody>`;
    $("#lnFull").checked = isFull();
  }
  function init() {
    $("#lnFull").addEventListener("change", e => { table = e.target.checked ? C3P.full() : C3P.lenet(); changed(); });
    listeners.push(render);
    render();
  }
  return { init, render };
})();

/* ================= C3 table editor ================= */
const C3 = (function () {
  function render() {
    let html = `<div class="c3-row"><span class="c3-lab"></span>` + Array.from({ length: 16 }, (_, c) => `<span class="c3-col">${c}</span>`).join("") + `</div>`;
    for (let r = 0; r < 6; r++) {
      html += `<div class="c3-row"><span class="c3-lab">S2 ${r}</span>`;
      for (let c = 0; c < 16; c++) html += `<button type="button" class="c3-cell${table[r][c] ? " on" : ""}" data-r="${r}" data-c="${c}" aria-pressed="${table[r][c]}" aria-label="S2 map ${r} to C3 map ${c}">${table[r][c] ? "×" : ""}</button>`;
      html += `</div>`;
    }
    $("#c3Grid").innerHTML = html;
    $$("#c3Grid .c3-cell").forEach(b => b.addEventListener("click", () => { const r = +b.dataset.r, c = +b.dataset.c; table[r][c] = !table[r][c]; changed(); }));
    const p = c3Params(), conns = table.flat().filter(Boolean).length;
    const dead = []; for (let c = 0; c < 16; c++) if (!table.some(row => row[c])) dead.push(c);
    const unused = []; for (let r = 0; r < 6; r++) if (!table[r].some(Boolean)) unused.push(r);
    const sets = new Set(); for (let c = 0; c < 16; c++) sets.add(table.map(row => row[c] ? 1 : 0).join(""));
    $("#c3Info").innerHTML = `C3 parameters: <b>${fmt(p)}</b> (fully connected: 2,416) · map-to-map links: ${conns} of 96 · distinct input sets: ${sets.size} of 16` +
      (dead.length ? ` · <b>C3 map${dead.length > 1 ? "s" : ""} ${dead.join(", ")} see no input</b> and only learn a constant` : "") +
      (unused.length ? ` · <b>S2 map${unused.length > 1 ? "s" : ""} ${unused.join(", ")} feed nothing</b>` : "") +
      (sets.size < 16 && !dead.length ? " · maps with identical inputs start symmetric and are only separated by random initialization" : "");
    $$("#c3Presets button").forEach(b => b.setAttribute("aria-pressed", String(
      (b.dataset.p === "lenet" && isLenet()) || (b.dataset.p === "full" && isFull()) ||
      (b.dataset.p === "groups" && table.every((row, r) => row.every((v, c) => v === C3P.groups()[r][c]))))));
  }
  function init() {
    const box = $("#c3Presets");
    [["lenet", "LeNet-5 table (1998)"], ["full", "Fully connected"], ["groups", "Two groups (like AlexNet's two GPUs)"]].forEach(([k, label]) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = label; b.dataset.p = k;
      b.addEventListener("click", () => { table = C3P[k](); changed(); }); box.appendChild(b);
    });
    listeners.push(render);
    render();
  }
  return { init };
})();

/* ================= activation lab ================= */
const Act = (function () {
  const FS = [
    { name: "sigmoid", f: x => 1 / (1 + Math.exp(-x)), d: x => { const s = 1 / (1 + Math.exp(-x)); return s * (1 - s); } },
    { name: "tanh", f: x => Math.tanh(x), d: x => 1 - Math.tanh(x) ** 2 },
    { name: "scaled tanh", f: x => 1.7159 * Math.tanh(2 * x / 3), d: x => 1.7159 * (2 / 3) * (1 - Math.tanh(2 * x / 3) ** 2) },
    { name: "ReLU", f: x => Math.max(0, x), d: x => (x > 0 ? 1 : 0) }
  ];
  const st = { f: 2, init: 1, L: 20 };
  const W = 100, B = 64;
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gauss(r) { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  function simulate() {
    const r = rng(42), fn = FS[st.f];
    const std = st.init === 0 ? 0.01 : Math.sqrt(st.init / W);
    let x = new Float32Array(B * W); for (let i = 0; i < x.length; i++) x[i] = gauss(r);
    const Ws = [], As = [], act = [];
    for (let l = 0; l < st.L; l++) {
      const w = new Float32Array(W * W); for (let i = 0; i < w.length; i++) w[i] = gauss(r) * std;
      const a = new Float32Array(B * W), y = new Float32Array(B * W);
      for (let b = 0; b < B; b++) for (let j = 0; j < W; j++) {
        let s = 0; const xo = b * W; for (let i = 0; i < W; i++) s += x[xo + i] * w[i * W + j];
        a[b * W + j] = s; y[b * W + j] = fn.f(s);
      }
      Ws.push(w); As.push(a); x = y;
      let ss = 0; for (let i = 0; i < y.length; i++) ss += y[i] * y[i]; act.push(Math.sqrt(ss / y.length));
    }
    let g = new Float32Array(B * W); for (let i = 0; i < g.length; i++) g[i] = gauss(r);
    const grad = new Array(st.L);
    for (let l = st.L - 1; l >= 0; l--) {
      const a = As[l], w = Ws[l], ga = new Float32Array(B * W), gx = new Float32Array(B * W);
      for (let i = 0; i < ga.length; i++) ga[i] = g[i] * fn.d(a[i]);
      for (let b = 0; b < B; b++) for (let i = 0; i < W; i++) { let s = 0; const go = b * W; for (let j = 0; j < W; j++) s += ga[go + j] * w[i * W + j]; gx[b * W + i] = s; }
      g = gx; let ss = 0; for (let i = 0; i < g.length; i++) ss += g[i] * g[i]; grad[l] = Math.sqrt(ss / g.length);
    }
    return { act, grad };
  }
  function plotF() {
    const svg = $("#svgAcF"); svg.innerHTML = "";
    const fn = FS[st.f], x0 = 34, x1 = 310, y0 = 10, y1 = 160, X = v => x0 + (v + 4) / 8 * (x1 - x0), Y = v => y1 - (v + 2) / 4 * (y1 - y0);
    [-2, -1, 0, 1, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === 0 ? 1.2 : 0.7 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = v; });
    [-4, -2, 0, 2, 4].forEach(v => { svgEl("line", { x1: X(v), y1: y0, x2: X(v), y2: y1, stroke: css("--line"), "stroke-width": v === 0 ? 1.2 : 0.7 }, svg); const t = svgEl("text", { x: X(v), y: y1 + 15, "text-anchor": "middle" }, svg); t.textContent = v; });
    let d1 = "", d2 = "";
    for (let i = 0; i <= 160; i++) { const v = -4 + i / 20; d1 += (i ? "L" : "M") + X(v).toFixed(1) + "," + Y(Math.max(-2, Math.min(2, fn.f(v)))).toFixed(1); d2 += (i ? "L" : "M") + X(v).toFixed(1) + "," + Y(fn.d(v)).toFixed(1); }
    svgEl("path", { d: d1, fill: "none", stroke: css("--accent"), "stroke-width": 2.4 }, svg);
    svgEl("path", { d: d2, fill: "none", stroke: css("--hot"), "stroke-width": 2, "stroke-dasharray": "5 4" }, svg);
    if (st.f === 2) [1, -1].forEach(v => svgEl("circle", { cx: X(v), cy: Y(v), r: 3.5, fill: css("--ink") }, svg));
  }
  function plotDepth(res) {
    const svg = $("#svgAcDepth"); svg.innerHTML = "";
    const x0 = 40, x1 = 310, y0 = 10, y1 = 160, lo = -6, hi = 2;
    const X = l => x0 + (l - 1) / Math.max(1, st.L - 1) * (x1 - x0), Y = v => y1 - (Math.max(lo, Math.min(hi, Math.log10(Math.max(v, 1e-12)))) - lo) / (hi - lo) * (y1 - y0);
    for (let e = lo; e <= hi; e += 2) { svgEl("line", { x1: x0, y1: Y(10 ** e), x2: x1, y2: Y(10 ** e), stroke: css("--line"), "stroke-width": e === 0 ? 1.2 : 0.7 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(10 ** e) + 4, "text-anchor": "end" }, svg); t.textContent = e === 0 ? "1" : "1e" + e; }
    [1, Math.round(st.L / 2), st.L].forEach((l, i) => { const t = svgEl("text", { x: X(l), y: y1 + 15, "text-anchor": ["start", "middle", "end"][i] }, svg); t.textContent = "layer " + l; });
    [[res.act, css("--accent"), ""], [res.grad, css("--hot"), "5 4"]].forEach(([arr, c, dash]) => {
      let d = ""; arr.forEach((v, i) => { d += (i ? "L" : "M") + X(i + 1).toFixed(1) + "," + Y(v).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: c, "stroke-width": 2.2, "stroke-dasharray": dash }, svg);
    });
  }
  function render() {
    $("#acDepthOut").textContent = st.L;
    plotF();
    const res = simulate(); plotDepth(res);
    const fn = FS[st.f];
    const ratio = res.grad[0] / res.grad[st.L - 1];
    const verdict = ratio < 1e-2 ? "gradients vanish toward the input" : ratio > 1e2 ? "gradients explode toward the input" : "gradients stay within two orders of magnitude";
    $("#acInfo").innerHTML = `${fn.name}: f′(0) = <b>${fn.d(0).toFixed(3)}</b>, max f′ = ${fn.name === "sigmoid" ? "0.25" : fn.name === "scaled tanh" ? "1.144" : "1"} · activation RMS at layer ${st.L}: <b>${res.act[st.L - 1].toExponential(2)}</b> · gradient RMS at layer 1 vs layer ${st.L}: <b>${ratio.toExponential(1)}×</b>, ${verdict}`;
  }
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
  function init() {
    segInit("acF", 2, v => { st.f = v; schedule(); });
    segInit("acInit", 1, v => { st.init = v; schedule(); });
    $("#acDepth").addEventListener("input", e => { st.L = +e.target.value; schedule(); });
    render();
  }
  return { init, render: schedule };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["LeNet-5 layers", "Input 32×32 → C1 6@28×28 → S2 6@14×14 → C3 16@10×10 → S4 16@5×5 → C5 120 → F6 84 → 10 RBF outputs."],
  ["LeNet-5 size", "60,000 trainable parameters, ≈ 341,000 connections (MACs) per image."],
  ["Why pad 28×28 to 32×32?", "So stroke ends and corners near the border can fall in the center of the top-level receptive fields."],
  ["S2 / S4 subsampling", "Sum of a 2×2 block × trainable coefficient + trainable bias, then the activation. 2 params per map."],
  ["C3 connection table", "Each C3 map sees 3, 4 or 6 of the S2 maps: 1,516 params instead of 2,416, and broken symmetry between maps."],
  ["C5 is a conv", "120 maps of 5×5 on a 5×5 input → 1×1. On a bigger input it would produce a map."],
  ["Scaled tanh", "f(a) = 1.7159 tanh(2a/3): f(±1) = ±1, f′(0) ≈ 1.14, targets at maximum curvature."],
  ["LeCun / He initialization", "Var(w) = 1/fan-in for tanh-like units; 2/fan-in for ReLU, which zeroes half the signal."],
  ["RBF output loss", "E = y_D + log(e^(−j) + Σ e^(−y_i)): softmax cross-entropy on negative distances, plus a fixed reject class."],
  ["MNIST results (1998)", "LeNet-5: 0.95% test error, 0.8% with distortions. Linear classifier ≈ 12%. Best SVMs 0.8–1.1%."],
  ["Why the 1998–2012 gap", "SVMs + hand features were competitive, data small, compute slow, sigmoid nets hard to train."]
];

/* ================= quiz ================= */
const QS = [
  { id: "c1p", type: "numeric", diff: 1,
    stem: "<p>LeNet-5's C1 has 6 feature maps with 5×5 kernels on a single-channel input. How many trainable parameters does it have?</p>",
    answer: 156, tol: 0, unit: "parameters",
    mistakes: { 150: "Add one bias per feature map.", 25: "That is one kernel. There are 6.", 122304: "That is the number of connections (28·28·156)." },
    explain: "6 · (1 · 5 · 5 + 1) = 156." },
  { id: "c3full", type: "numeric", diff: 2,
    stem: "<p>If C3 connected each of its 16 maps to all 6 S2 maps (5×5 kernels, one bias per map), how many parameters would it have?</p>",
    answer: 2416, tol: 0, unit: "parameters",
    mistakes: { 1516: "That is the sparse 1998 table.", 2400: "Add one bias per C3 map.", 400: "Each map has 25 weights per input map, and there are 6 input maps." },
    explain: "16 · (6 · 25 + 1) = 2,416, versus 1,516 with the table." },
  { id: "c1size", type: "numeric", diff: 1,
    stem: "<p>A 5×5 convolution with stride 1 and no padding is applied to a 32×32 input. What is the output size (one side)?</p>",
    answer: 28, tol: 0, unit: "pixels",
    mistakes: { 27: "32 − 5 + 1 = 28: you dropped the + 1.", 32: "That needs padding 2.", 16: "That is stride 2." },
    explain: "⌊(32 − 5)/1⌋ + 1 = 28." },
  { id: "table", type: "single", diff: 2,
    stem: "<p>Why did LeNet-5 connect each C3 map to only some of the S2 maps?</p>",
    options: [
      ["Because backpropagation cannot handle fully connected conv layers", "It can; C5 is fully connected to S4."],
      ["To keep the number of connections reasonable and to break symmetry so different maps learn different features", "Correct. These are the two reasons the paper gives."],
      ["Because some S2 maps were unused during training", "All six S2 maps feed C3."],
      ["To make the layer translation invariant", "Connectivity across channels has nothing to do with spatial invariance."]
    ], correct: [1],
    explain: "Grouped convolutions (AlexNet, ResNeXt, MobileNet) are a regular version of the same idea." },
  { id: "sub", type: "single", diff: 1,
    stem: "<p>What does an S2 unit compute?</p>",
    options: [
      ["The maximum of a 2×2 block", "That is max pooling, which LeNet-5 did not use."],
      ["The sum of a 2×2 block times a trainable coefficient, plus a trainable bias, passed through the activation", "Correct. A learned average pooling with two parameters per map."],
      ["A 2×2 convolution with 4 learned weights per map", "Only one coefficient is shared by all four inputs."],
      ["A fixed average with no parameters", "Both the coefficient and the bias are trained."]
    ], correct: [1],
    explain: "S2 has 6 · 2 = 12 parameters; S4 has 16 · 2 = 32." },
  { id: "tanh", type: "single", diff: 2,
    stem: "<p>LeNet-5 uses \\(f(a) = 1.7159\\tanh(2a/3)\\). Why these constants?</p>",
    options: [
      ["They make f identical to the logistic sigmoid.", "The sigmoid has range (0, 1); this function has range (−1.7159, 1.7159)."],
      ["They give f(±1) = ±1 with gain near 1 at zero, so targets ±1 sit at maximum curvature instead of in the saturated tails.", "Correct. See M3."],
      ["They maximize the derivative at zero.", "The derivative at zero is about 1.14; larger S would raise it."],
      ["They make f non-saturating.", "Any tanh saturates for large inputs."]
    ], correct: [1],
    explain: "Together with variance-1/fan-in weights, this keeps signals at unit scale at the start of training." },
  { id: "worked", type: "multi", diff: 2,
    stem: "<p>Which ingredients did LeNet-5 already have? Select all that apply.</p>",
    options: [
      ["Weight sharing within feature maps", "Yes."],
      ["Local receptive fields", "Yes."],
      ["End-to-end gradient-based training", "Yes; that is the paper's title."],
      ["ReLU activations", "No: scaled tanh. ReLU became standard with AlexNet."],
      ["GPU training", "No: it ran on CPUs and DSP boards."]
    ], correct: [0, 1, 2],
    explain: "AlexNet's additions were mostly scale (data, GPUs) plus ReLU, dropout and augmentation." },
  { id: "pad", type: "single", diff: 2,
    stem: "<p>Why are 28×28 MNIST digits placed in a 32×32 input for LeNet-5?</p>",
    options: [
      ["32 is a power of two, which speeds up the convolution.", "Speed was not the reason given."],
      ["So that features near the edge, such as stroke ends and corners, can appear in the center of the highest-level receptive fields", "Correct. Without the border they would only reach the edges of those fields."],
      ["To add data augmentation", "A fixed border is not augmentation."],
      ["Because the RBF prototypes are 32×32", "The prototypes are 7×12."]
    ], correct: [1],
    explain: "A common trick: give convolution room so border content is processed like the center." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This model fails on 28×28 MNIST images with a shape error at the first Linear layer. Why?</p><pre>model = nn.Sequential(\n    nn.Conv2d(1, 6, 5), nn.Tanh(), nn.AvgPool2d(2),\n    nn.Conv2d(6, 16, 5), nn.Tanh(), nn.AvgPool2d(2),\n    nn.Flatten(),\n    nn.Linear(16 * 5 * 5, 120), nn.Tanh(),\n    nn.Linear(120, 84), nn.Tanh(),\n    nn.Linear(84, 10))</pre>",
    options: [
      ["AvgPool2d needs a stride argument.", "The default stride equals the kernel size, so AvgPool2d(2) halves the size."],
      ["With 28×28 inputs the final maps are 16×4×4 = 256 features, not 16×5×5 = 400.", "Correct. 28 → 24 → 12 → 8 → 4. Pad the input to 32×32 or use padding=2 in the first conv."],
      ["Tanh cannot follow a convolution.", "It can."],
      ["The last layer needs a softmax.", "CrossEntropyLoss applies log-softmax itself; that would not cause a shape error."]
    ], correct: [1],
    explain: "The 400-feature head assumes 32×32 inputs, as in the paper." },
  { id: "rbf", type: "single", diff: 3,
    stem: "<p>LeNet-5's output units compute squared distances \\(y_i\\) to fixed prototypes and are trained with \\(E = y_D + \\log(e^{-j} + \\sum_i e^{-y_i})\\). In modern terms this is:</p>",
    options: [
      ["Mean squared error on one-hot targets", "There is a log-sum-exp term pushing wrong distances up."],
      ["Softmax cross-entropy with logits \\(-y_i\\), plus a constant extra logit \\(-j\\)", "Correct. See M5."],
      ["A hinge loss as in SVMs", "Hinge losses use margins and max, not log-sum-exp."],
      ["Triplet loss", "There are no anchor–positive–negative triplets here."]
    ], correct: [1],
    explain: "The extra constant term behaves like a fixed-score rejection class." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Neocognitron", "Zip-code network trained with backpropagation", "LeNet-5 and MNIST published", "GPU CNNs win a traffic-sign recognition contest", "AlexNet wins ILSVRC"],
    start: [3, 1, 4, 0, 2],
    explain: "1980 → 1989 → 1998 → 2011 → 2012." },
  { id: "he", type: "numeric", diff: 2,
    stem: "<p>A ReLU conv layer has fan-in 400 (for example 16 channels × 5×5). What standard deviation does He initialization use for its weights? Three decimals.</p>",
    answer: 0.0707, tol: 0.0015, unit: "",
    mistakes: { 0.05: "That is LeCun initialization, √(1/400). ReLU needs √(2/400).", 0.005: "That is the variance 2/400; take the square root.", 0.0025: "That is the variance of LeCun initialization." },
    explain: "σ = √(2 / fan-in) = √(2/400) ≈ 0.0707." },
  { id: "gap", type: "single", diff: 2,
    stem: "<p>Which best explains why CNNs did not dominate computer vision between 1998 and 2012?</p>",
    options: [
      ["Convolutions were patented.", "Not the reason."],
      ["Small labeled datasets, slow hardware, hard-to-train sigmoid networks, and SVMs with hand-designed features that were competitive and easier to use", "Correct. All of these changed around 2010–2012."],
      ["CNNs only work on grayscale images.", "They work on any number of channels."],
      ["Backpropagation was not known until 2006.", "It was popularized in 1986 and used by LeNet."]
    ], correct: [1],
    explain: "ImageNet, GPUs, ReLU and dropout arrived together and changed the balance." },
  { id: "acts", type: "multi", diff: 2,
    stem: "<p>Which statements about activation functions are true? Select all that apply.</p>",
    options: [
      ["The logistic sigmoid's derivative is at most 0.25.", "True: σ′(x) = σ(x)(1 − σ(x)) ≤ 1/4."],
      ["tanh is zero-centered; the sigmoid is not.", "True."],
      ["ReLU's derivative is 1 for every positive input.", "True."],
      ["ReLU outputs are zero-centered.", "False: they are non-negative."],
      ["tanh does not saturate.", "False: it saturates for large |x|."]
    ], correct: [0, 1, 2],
    explain: "These properties drive the initialization rules in M4 and the shift to ReLU in 2.4." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "walk", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through LeNet-5 layer by layer and explain its key design choices.",
    model: `<p><b>Context.</b> LeCun et al., 1998: a CNN trained end to end with gradient descent, deployed to read cheques.</p>
<ol>
<li><b>Input 32×32:</b> 28×28 digits padded so edge features can reach the center of top-level receptive fields; inputs normalized to roughly zero mean and unit variance.</li>
<li><b>C1:</b> 6 maps of 5×5 convolutions → 28×28. Shared weights: 156 parameters.</li>
<li><b>S2:</b> trainable 2×2 subsampling (sum × coefficient + bias, then activation) → 14×14. Reduces resolution and adds tolerance to small shifts.</li>
<li><b>C3:</b> 16 maps of 5×5 → 10×10, with a sparse connection table (each map sees 3, 4 or 6 inputs): fewer parameters (1,516 vs 2,416) and forced diversity between maps.</li>
<li><b>S4:</b> subsampling → 5×5.</li>
<li><b>C5:</b> 120 maps of 5×5 → 1×1; a conv that acts as a dense layer on 32×32 input. 48 K of the 60 K parameters.</li>
<li><b>F6:</b> 84 units = a 7×12 code.</li>
<li><b>Output:</b> 10 RBF units measuring distance to fixed character prototypes, trained with a criterion equivalent to softmax cross-entropy on negative distances.</li>
</ol>
<p><b>Design choices:</b> scaled tanh 1.7159·tanh(2a/3) with variance-1/fan-in initialization for well-conditioned training; weight sharing and local fields for few parameters and equivariance; alternating conv and subsampling for gradually growing receptive fields and tolerance; and a rejection option in the deployed system. Result: 0.95% MNIST error, 0.8% with distortion augmentation.</p>`,
    must: ["Correct sequence of layers with roughly correct sizes", "Explains weight sharing / local receptive fields", "Explains subsampling layers", "Mentions end-to-end gradient training"],
    nice: ["C3 sparse table and why", "Scaled tanh and initialization", "RBF output", "≈ 60 K parameters"],
    senior: ["Points out C5 is a conv / dense equivalence", "Mentions rejection or system-level training (GTN)", "Notes where parameters vs compute sit"],
    flags: ["Says LeNet used ReLU or max pooling", "Cannot give any shape or parameter count"],
    follow: ["What would you change if you built it today?", "Why does C5 hold most of the parameters?", "How would you adapt it to 64×64 inputs?"] },
  { id: "init", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive variance-preserving weight initialization for a tanh network and for a ReLU network. What does the backward pass require, and how do Glorot and He resolve the conflict?",
    model: `<p>For \\(a = \\sum_{i=1}^{n} w_i x_i\\) with zero-mean i.i.d. weights independent of the inputs, \\(\\text{Var}(a) = n\\,\\sigma_w^2\\,\\mathbb{E}[x^2]\\).</p>
<p><b>tanh.</b> Near zero, tanh is the identity, so \\(\\mathbb{E}[x^2] \\approx \\text{Var}(a_{\\text{prev}})\\). Constant variance across layers requires \\(n_{\\text{in}}\\sigma_w^2 = 1\\), i.e. \\(\\sigma_w^2 = 1/n_{\\text{in}}\\) (LeCun, 1998).</p>
<p><b>ReLU.</b> For a symmetric pre-activation, \\(\\mathbb{E}[\\text{ReLU}(a)^2] = \\tfrac12\\text{Var}(a)\\). So \\(\\sigma_w^2 = 2/n_{\\text{in}}\\) (He et al., 2015).</p>
<p><b>Backward.</b> \\(\\partial L/\\partial x_i = \\sum_j w_{ji} f'(a_j)\\,\\partial L/\\partial a_j\\), so gradient variance is preserved when \\(n_{\\text{out}}\\,\\sigma_w^2\\,\\mathbb{E}[f'^2] = 1\\): \\(1/n_{\\text{out}}\\) for tanh near zero, \\(2/n_{\\text{out}}\\) for ReLU.</p>
<p><b>Conflict:</b> \\(n_{\\text{in}} \\ne n_{\\text{out}}\\) in general. Glorot and Bengio use the compromise \\(\\sigma_w^2 = 2/(n_{\\text{in}}+n_{\\text{out}})\\). He et al. show that using either the forward or the backward condition is enough in practice for ReLU, because the mismatch only scales signals by a constant over the network (the ratio of first to last layer widths), not exponentially with depth. For convolutions, fan-in is \\(C_{\\text{in}}k^2\\).</p>
<p>Caveats: this is about the start of training; normalization layers (BatchNorm) and residual connections make networks much less sensitive to it, which is why very deep networks became trainable (lessons 3.4, 3.5).</p>`,
    must: ["Var(a) = n σ² E[x²]", "1/fan-in for tanh-like, 2/fan-in for ReLU with the ½ argument", "Backward condition uses fan-out"],
    nice: ["Glorot compromise 2/(n_in + n_out)", "Conv fan-in = C·k²"],
    senior: ["Explains why mismatch is only a constant factor (He)", "Mentions BatchNorm/residuals reducing sensitivity"],
    flags: ["Gets the ReLU factor wrong", "Confuses variance and standard deviation"],
    follow: ["What changes for leaky ReLU with slope α?", "Why does BatchNorm make initialization less critical?", "How would you initialize the last layer of a classifier?"] },
  { id: "modern", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "If you rebuilt LeNet-5 today for digit recognition, what would you change, and what would you keep?",
    model: `<p><b>Keep:</b> the overall shape (small conv stages, pooling, a small classifier), local 3×3 or 5×5 kernels, end-to-end training, input normalization, distortion augmentation, and a rejection threshold if errors are costly.</p>
<p><b>Change:</b></p>
<ul>
<li><b>ReLU</b> (or GELU) instead of scaled tanh: no saturation for positive inputs, faster training. Use He initialization.</li>
<li><b>BatchNorm</b> after convolutions: tolerant to initialization and learning rate; folds into the conv at inference.</li>
<li><b>Max pooling or strided convs</b> instead of trainable average subsampling.</li>
<li><b>Full connectivity</b> between channels (or regular groups if compute-bound) instead of a hand-made table.</li>
<li><b>Softmax cross-entropy</b> with label smoothing instead of RBF prototypes; global average pooling instead of the large C5/F6 head, which makes the model size-agnostic.</li>
<li><b>Training:</b> SGD with momentum or AdamW, cosine schedule, random affine and elastic distortions, dropout or weight decay.</li>
<li><b>Deployment:</b> int8 quantization, calibrated confidences.</li>
</ul>
<p>Expected effect on MNIST: from about 1% error to about 0.3–0.5% for a similar-size model. On real digits (meters, forms) the bigger gains come from data: realistic augmentation and synthetic data.</p>`,
    must: ["ReLU + appropriate initialization", "Normalization (BatchNorm)", "Softmax cross-entropy instead of RBF", "Modern pooling / strided conv"],
    nice: ["Global average pooling", "Augmentation", "Optimizer/schedule choices"],
    senior: ["Says what to keep and why", "Mentions deployment (quantization, calibration, rejection)", "Points out data matters more than architecture tweaks on real tasks"],
    flags: ["Proposes a ViT or ResNet-152 for MNIST without justification", "Only lists changes without reasons"],
    follow: ["How small can the model get before accuracy drops noticeably?", "Would you still use 32×32 padding?", "How do you set a rejection threshold?"] },
  { id: "ocr", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that reads 10-character serial numbers etched on metal parts on a production line. Each part passes a camera every 0.5 s; inference runs on an edge device. Mistakes cause wrong parts to be shipped.",
    model: `<p><b>Clarify:</b> character set and font, lighting control, part pose variation, required accuracy (per part, not per character), and what happens on rejection (manual check, re-scan).</p>
<p><b>Pipeline.</b></p>
<ol>
<li><b>Imaging:</b> controlled lighting (low-angle or dome light for etched metal), fixed camera, trigger from the conveyor. Imaging quality matters more than the model here.</li>
<li><b>Localization:</b> find the code region with a small detector, or a fixture-based crop if pose is fixed; rectify rotation.</li>
<li><b>Recognition:</b> either segment characters and classify each with a LeNet-sized CNN, or recognize the line as a sequence (small CNN + BiLSTM/transformer with CTC loss), which avoids fragile segmentation. With a fixed 10-character format, a CNN with 10 classification heads also works.</li>
<li><b>Validation:</b> check digits or format rules; cross-check against the production database.</li>
</ol>
<p><b>Data:</b> a few thousand real crops labeled from production logs, plus synthetic etched characters with random fonts, blur, glare and rotation. Hold out by production batch.</p>
<p><b>Accuracy and rejection:</b> per-part accuracy = (per-character accuracy)^10, so 99.9% per character gives 99.0% per part. Use calibrated confidence and reject below a threshold set from the cost of a wrong shipment versus a manual check, the way LeNet's cheque reader did. Track reject rate and errors found downstream.</p>
<p><b>Edge budget:</b> 0.5 s is generous; a model under 1 M parameters runs in a few milliseconds even on a CPU, int8 quantized. Log images of rejects for retraining.</p>`,
    must: ["Localization + recognition stages", "Per-part accuracy compounds over characters", "A rejection/confidence mechanism", "Data plan (real + synthetic)"],
    nice: ["Sequence recognition with CTC as an alternative to segmentation", "Format/check-digit validation", "Lighting and imaging"],
    senior: ["Threshold from error costs", "Hold-out by batch and monitoring of reject rate", "Feedback loop from rejects"],
    flags: ["No rejection path for a costly-error problem", "Ignores imaging conditions", "Proposes a huge cloud model despite edge constraints"],
    follow: ["The reject rate is 5% and operators complain. What do you do?", "A new font appears. How fast can you adapt?", "How do you measure accuracy once deployed?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l01",
  setup() {
    Lenet.init(); C3.init(); Act.init();
    Course.onTheme(() => { Lenet.render(); Act.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
