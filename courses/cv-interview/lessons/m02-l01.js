/* Lesson 2.1 · LeNet: the first practical CNN */
(function () {
"use strict";
const { $, $$, css, fmt, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span>${r[1] !== "" ? `<span class="v">${r[1]}</span>` : ""}<span class="s">${r[2]}</span></div>`).join("");
const mega = (n) => (n / 1e6).toFixed(2) + " M";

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
const same = (t) => table.every((row, r) => row.every((v, c) => v === t[r][c]));
const c3Params = () => { let p = 0; for (let c = 0; c < 16; c++) { let n = 0; for (let r = 0; r < 6; r++) if (table[r][c]) n++; p += n * 25 + 1; } return p; };
const isFull = () => table.every(row => row.every(Boolean));
const isLenet = () => same(C3P.lenet());

/* the whole network's cost on one 32 × 32 window (formula, 1998 table) */
const WINDOW_MACS = 122304 + 5880 + 151600 + 2000 + 48120 + 10164 + 840;   /* 340,908 */
const HEAD_MACS = 48120 + 10164 + 840;                                       /* 59,124 per position */

/* ================= LeNet-5 explorer ================= */
const Lenet = (function () {
  let sel = "c3", paper = false;
  function layers() {
    const c3p = c3Params();
    const c3c = paper && isLenet() ? 156000 : 100 * c3p;
    return [
      { id: "in", name: "Input", shape: "1×32×32", params: 0, conn: 0, how: "28×28 field (digit in a 20×20 box) centred in a 32×32 input" },
      { id: "c1", name: "C1", shape: "6×28×28", params: 156, conn: 28 * 28 * 156, how: "6 · (1·5·5 + 1) = 156 params · 784 positions · 156 = 122,304" },
      { id: "s2", name: "S2", shape: "6×14×14", params: 12, conn: 14 * 14 * 6 * 5, how: "2 params per map (coefficient + bias) · 6·14·14 units · (4 inputs + bias) = 5,880" },
      { id: "c3", name: "C3", shape: "16×10×10", params: c3p, conn: c3c,
        how: (isFull() ? `fully connected: 16 · (6·25 + 1) = ${fmt(c3p)}` : isLenet() ? "1998 table: 456 + 606 + 303 + 151 = 1,516" : `custom table: Σ over maps (inputs·25 + 1) = ${fmt(c3p)}`) +
             (c3c === 156000 ? " · connections as printed in the paper (the formula gives 151,600)" : ` · 100 positions · ${fmt(c3p)} = ${fmt(c3c)}`) },
      { id: "s4", name: "S4", shape: "16×5×5", params: 32, conn: 5 * 5 * 16 * 5, how: "2 params per map · 16·5·5 units · 5 = 2,000" },
      { id: "c5", name: "C5", shape: "120×1×1", params: 48120, conn: 48120, how: "120 · (16·5·5 + 1) = 48,120 · one position on a 32×32 input, so each weight is used once" },
      { id: "f6", name: "F6", shape: "84", params: 10164, conn: 10164, how: "84 · (120 + 1) = 10,164 · 84 = a 7×12 bitmap" },
      { id: "out", name: "Output", shape: "10", params: 0, conn: 840, how: "10 RBF units · 84 inputs each · prototypes fixed, so 0 trainable params" }
    ];
  }
  function draw() {
    const svg = $("#svgLenet"); svg.innerHTML = "";
    const muted = css("--muted"), acc = css("--accent"), accS = css("--accent-soft"), good = css("--good"), goodS = css("--good-soft"), sunk = css("--sunk"), hot = css("--hot");
    const L = layers();
    const geo = [
      ["in", 1, 96, sunk, muted], ["c1", 6, 84, accS, acc], ["s2", 6, 42, goodS, good], ["c3", 16, 30, accS, acc],
      ["s4", 16, 15, goodS, good], ["c5", 120, 0, accS, acc], ["f6", 84, 0, accS, acc], ["out", 10, 0, sunk, muted]
    ];
    let x = 14; const base = 160;
    geo.forEach(([id, n, s, fill, stroke], i) => {
      const g = svgEl("g", { class: "ln-layer" + (id === sel ? " sel" : ""), tabindex: 0, role: "button", "aria-label": `Layer ${L[i].name}, ${L[i].shape}`, "aria-pressed": String(id === sel) }, svg);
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
      txt(g, { x: x + w / 2, y: base + 20, "text-anchor": "middle", class: "ln-n" }, L[i].name);
      txt(g, { x: x + w / 2, y: base + 36, "text-anchor": "middle" }, L[i].shape);
      if (id === sel) svgEl("rect", { x: x - 6, y: 8, width: w + 12, height: base + 40, rx: 8, fill: "none", stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, g);
      const pick = () => { sel = id; render(); const el = $(`#svgLenet [aria-label^="Layer ${L[i].name},"]`); if (el) el.focus(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      x += w + (i < geo.length - 1 ? [44, 40, 52, 40, 52, 46, 46][i] : 0);
    });
    txt(svg, { x: 14, y: 222 }, "blue: learned conv / dense · green: trainable subsampling · grey: fixed");
  }
  function render() {
    draw();
    const L = layers(), l = L.find(v => v.id === sel);
    const totP = L.reduce((a, v) => a + v.params, 0), totC = L.reduce((a, v) => a + v.conn, 0);
    const pct = (v, t) => t ? (v / t * 100).toFixed(1) + "%" : "";
    $("#lnLayer").innerHTML = resHTML([
      ["Layer", l.name, l.shape],
      ["Trainable parameters", fmt(l.params), totP ? pct(l.params, totP) + " of the network" : ""],
      ["Connections (MACs)", fmt(l.conn), totC ? pct(l.conn, totC) + " of the compute" : ""],
      ["How", "", l.how]
    ]);
    $("#lnTable").innerHTML = `<thead><tr><th>Layer</th><th>Output</th><th class="num">Params</th><th class="num">Share</th><th class="num">Connections</th><th class="num">Share</th></tr></thead><tbody>` +
      L.map(v => `<tr${v.id === sel ? ' class="hl"' : ""}><td>${v.name}</td><td class="mono">${v.shape}</td><td class="num">${fmt(v.params)}</td><td class="num">${pct(v.params, totP)}</td><td class="num">${fmt(v.conn)}</td><td class="num">${pct(v.conn, totC)}</td></tr>`).join("") +
      `<tr class="tot"><td>Total</td><td></td><td class="num">${fmt(totP)}</td><td></td><td class="num">${fmt(totC)}</td><td></td></tr></tbody>`;
    $("#lnFull").checked = isFull();
    $("#lnPaper").disabled = !isLenet();
  }
  function init() {
    $("#lnFull").addEventListener("change", e => { table = e.target.checked ? C3P.full() : C3P.lenet(); changed(); });
    $("#lnPaper").addEventListener("change", e => { paper = e.target.checked; render(); });
    listeners.push(render);
    render();
  }
  return { init, render, layers };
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
    $$("#c3Grid .c3-cell").forEach(b => b.addEventListener("click", () => {
      const r = +b.dataset.r, c = +b.dataset.c; table[r][c] = !table[r][c]; changed();
      const nb = $(`#c3Grid .c3-cell[data-r="${r}"][data-c="${c}"]`); if (nb) nb.focus();
    }));
    const p = c3Params(), conns = table.flat().filter(Boolean).length;
    const dead = []; for (let c = 0; c < 16; c++) if (!table.some(row => row[c])) dead.push(c);
    const unused = []; for (let r = 0; r < 6; r++) if (!table[r].some(Boolean)) unused.push(r);
    const sets = new Set(); for (let c = 0; c < 16; c++) sets.add(table.map(row => row[c] ? 1 : 0).join(""));
    $("#c3Info").innerHTML = `C3 parameters: <b>${fmt(p)}</b> (fully connected: 2,416) · multiply–adds: ${fmt(100 * p)} · map-to-map links: ${conns} of 96 · distinct input sets: <b>${sets.size} of 16</b>` +
      (dead.length ? ` · <b>C3 map${dead.length > 1 ? "s" : ""} ${dead.join(", ")} see${dead.length > 1 ? "" : "s"} no input</b> and only learn${dead.length > 1 ? "" : "s"} a constant` : "") +
      (unused.length ? ` · <b>S2 map${unused.length > 1 ? "s" : ""} ${unused.join(", ")} feed${unused.length > 1 ? "" : "s"} nothing</b>` : "") +
      (sets.size < 16 && !dead.length ? " · maps with identical inputs start interchangeable and are separated only by random initialization" : "");
    $$("#c3Presets button").forEach(b => b.setAttribute("aria-pressed", String(same(C3P[b.dataset.p]()))));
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

/* ================= sliding LeNet along a strip ================= */
/* cost of one valid-convolution pass on a 32 × W strip (W a multiple of 4, W ≥ 32), 1998 C3 table */
function stripCost(W) {
  const w1 = W - 4, w2 = w1 / 2, w3 = w2 - 4, w4 = w3 / 2, w5 = w4 - 4;
  return [
    { name: "C1", width: w1, macs: 28 * w1 * 156, shared: true },
    { name: "S2", width: w2, macs: 14 * w2 * 6 * 5, shared: true },
    { name: "C3", width: w3, macs: 10 * w3 * 1516, shared: true },
    { name: "S4", width: w4, macs: 5 * w4 * 16 * 5, shared: true },
    { name: "C5", width: w5, macs: w5 * 48120, shared: false },
    { name: "F6", width: w5, macs: w5 * 10164, shared: false },
    { name: "Output", width: w5, macs: w5 * 840, shared: false }
  ];
}
const sumMacs = (rows) => rows.reduce((a, r) => a + r.macs, 0);
/* evaluation of every window at a step of 4, 2 or 1 pixels */
function slideCosts(W, step) {
  const windows = Math.floor((W - 32) / step) + 1;
  let conv = 0, passes = 0;
  for (let s = 0; s < 4; s += step) {
    const Wc = 4 * Math.floor((W - s) / 4);
    if (Wc >= 32) { conv += sumMacs(stripCost(Wc)); passes++; }
  }
  return { windows, crop: windows * WINDOW_MACS, conv, passes };
}

const Slide = (function () {
  const st = { W: 128, step: 4, pos: 6 };
  const DIG = "31415926535897932384";
  function render() {
    const svg = $("#swSvg"); svg.innerHTML = "";
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), accS = css("--accent-soft"), good = css("--good"), hot = css("--hot"), line = css("--line"), sunk = css("--sunk");
    const W = st.W, P = (W - 32) / 4 + 1;
    if (st.pos > P - 1) st.pos = P - 1;
    const posIn = $("#swPos"); posIn.max = String(P - 1); posIn.value = String(st.pos);
    $("#swWo").textContent = W; $("#swPoso").textContent = st.pos;
    const sc = Math.min(4, 640 / W), x0 = 20, y0 = 12, H = 32 * sc;
    const X = (px) => x0 + px * sc;
    svgEl("rect", { x: X(0), y: y0, width: W * sc, height: H, fill: sunk, stroke: line }, svg);
    for (let m = 0; 16 + 24 * m + 10 <= W; m++) {
      const c = 16 + 24 * m;
      svgEl("rect", { x: X(c - 10), y: y0 + 6 * sc, width: 20 * sc, height: 20 * sc, rx: 2, fill: "none", stroke: muted, "stroke-dasharray": "3 2" }, svg);
      txt(svg, { x: X(c), y: y0 + 16 * sc + Math.min(20, 14 * sc) * 0.35, "text-anchor": "middle", style: `font-size:${Math.min(20, 14 * sc).toFixed(1)}px;fill:${muted}` }, DIG[m % DIG.length]);
    }
    const p0 = 4 * st.pos;
    svgEl("rect", { x: X(p0), y: y0 - 2, width: 32 * sc, height: H + 4, fill: accS, "fill-opacity": 0.35, stroke: acc, "stroke-width": 2 }, svg);
    const ty = y0 + H + 12;
    for (let p = 0; p < P; p++) {
      const cx = X(4 * p + 16), centred = (4 * p) % 24 === 0;
      svgEl("line", { x1: cx, y1: ty, x2: cx, y2: ty + (centred ? 14 : 8), stroke: p === st.pos ? hot : centred ? good : muted, "stroke-width": p === st.pos ? 2.5 : centred ? 2 : 1 }, svg);
    }
    txt(svg, { x: x0, y: ty + 30, style: `fill:${muted}` }, `${P} C5 positions, one every 4 px · green ticks: window centred on a digit · orange: position ${st.pos}, window ${p0}–${p0 + 31} px`);
    const c = slideCosts(W, st.step), ratio = c.crop / c.conv;
    $("#swRes").innerHTML = resHTML([
      ["Windows at this step", fmt(c.windows), `${st.step}-pixel step over a ${W}-pixel strip`],
      ["Crop and re-run", mega(c.crop), `${fmt(c.windows)} × ${fmt(WINDOW_MACS)} multiply–adds`],
      ["Convolutional", mega(c.conv), c.passes > 1 ? `${c.passes} passes on shifted copies of the strip` : "one pass over the strip"],
      ["Saving", ratio.toFixed(2) + "×", `ceiling ${(WINDOW_MACS / HEAD_MACS).toFixed(1)}×: the head (${fmt(HEAD_MACS)} per position) is never shared`]
    ]);
    const rows = stripCost(W), tot = sumMacs(rows);
    $("#swTable").innerHTML = `<thead><tr><th>Layer (one pass, step 4)</th><th class="num">Output width</th><th class="num">Multiply–adds</th><th class="num">Share</th><th>Shared between windows?</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td>${r.name}</td><td class="num">${fmt(r.width)}</td><td class="num">${fmt(r.macs)}</td><td class="num">${(r.macs / tot * 100).toFixed(1)}%</td><td>${r.shared ? "yes" : "no: different data at every position"}</td></tr>`).join("") +
      `<tr class="tot"><td>Total</td><td></td><td class="num">${fmt(tot)}</td><td></td><td></td></tr></tbody>`;
  }
  function init() {
    $("#swW").addEventListener("input", e => { st.W = +e.target.value; render(); });
    $("#swPos").addEventListener("input", e => { st.pos = +e.target.value; render(); });
    segInit("swStep", 4, v => { st.step = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= RBF head against softmax ================= */
const BM = [
  ["..###..",".#...#.","#.....#","#.....#","#.....#","#.....#","#.....#","#.....#","#.....#","#.....#",".#...#.","..###.."],
  ["...#...","..##...",".#.#...","...#...","...#...","...#...","...#...","...#...","...#...","...#...","...#...",".#####."],
  ["..###..",".#...#.","#.....#","......#",".....#.","....#..","...#...","..#....",".#.....","#......","#......","#######"],
  [".#####.","#.....#","......#","......#",".....#.","..###..",".....#.","......#","......#","......#","#.....#",".#####."],
  ["....#..","...##..","..#.#..",".#..#..","#...#..","#...#..","#######","....#..","....#..","....#..","....#..","....#.."],
  ["#######","#......","#......","#......","#####..",".....#.","......#","......#","......#","......#","#....#.",".####.."],
  ["..###..",".#.....","#......","#......","#.###..","##...#.","#.....#","#.....#","#.....#","#.....#",".#...#.","..###.."],
  ["#######","......#","......#",".....#.",".....#.","....#..","....#..","...#...","...#...","..#....","..#....","..#...."],
  ["..###..",".#...#.","#.....#","#.....#",".#...#.","..###..",".#...#.","#.....#","#.....#","#.....#",".#...#.","..###.."],
  ["..###..",".#...#.","#.....#","#.....#","#.....#",".#...##","..###.#","......#","......#",".....#.","....#..",".###..."]
];
const PROTO = BM.map(rows => [...rows.join("")].map(ch => ch === "#" ? 1 : -1));
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
const NOISE = (() => { const r = rng(2026); return Array.from({ length: 84 }, () => gauss(r)); })();
const AMP = 1.7159;
function lse(v) { const m = Math.max(...v); return m + Math.log(v.reduce((a, x) => a + Math.exp(x - m), 0)); }
/* everything the widget shows, for given D, K, t, sigma, j */
function rbfState(D, K, t, sigma, j) {
  const x = PROTO[D].map((v, i) => Math.max(-AMP, Math.min(AMP, (1 - t) * v + t * PROTO[K][i] + sigma * NOISE[i])));
  const y = PROTO.map(w => w.reduce((a, wi, i) => a + (x[i] - wi) ** 2, 0));
  const neg = y.map(v => -v);
  const lseAll = lse(neg), lseJ = lse([-j, ...neg]);
  const pSoft = neg.map(v => Math.exp(v - lseAll)), pJ = neg.map(v => Math.exp(v - lseJ));
  const pred = y.indexOf(Math.min(...y));
  return { x, y, pSoft, pJ, pred, ce: y[D] + lseAll, lenet: y[D] + lseJ, mse: y[D], grad: pJ.map((p, i) => (i === D ? 1 - p : -p)) };
}
const Rbf = (function () {
  const st = { D: 0, K: 6, t: 0.3, s: 0.2, j: 10 };
  function grid(vals, title) {
    const cs = 9, svg = svgEl("svg", { class: "diag rb-g", viewBox: `0 0 ${7 * cs + 2} ${12 * cs + 2}`, role: "img", "aria-label": title });
    const acc = css("--accent"), sunk = css("--sunk"), line = css("--line");
    svgEl("rect", { x: 0, y: 0, width: 7 * cs + 2, height: 12 * cs + 2, fill: sunk, stroke: line }, svg);
    vals.forEach((v, i) => {
      const r = Math.floor(i / 7), c = i % 7, a = Math.max(0, Math.min(1, (v + AMP) / (2 * AMP)));
      svgEl("rect", { x: 1 + c * cs, y: 1 + r * cs, width: cs - 1, height: cs - 1, fill: acc, "fill-opacity": a.toFixed(3) }, svg);
    });
    return svg;
  }
  function render() {
    $("#rbTo").textContent = st.t.toFixed(2); $("#rbSo").textContent = st.s.toFixed(2); $("#rbJo").textContent = st.j;
    const r = rbfState(st.D, st.K, st.t, st.s, st.j);
    const box = $("#rbPics"); box.innerHTML = "";
    [[PROTO[st.D], `Prototype of ${st.D} (true class)`], [PROTO[st.K], `Prototype of ${st.K}`], [r.x, "F6 output x"]].forEach(([v, cap]) => {
      const f = document.createElement("figure"); f.appendChild(grid(v, cap + " as a 7 by 12 grid"));
      const fc = document.createElement("figcaption"); fc.className = "figcap"; fc.textContent = cap; f.appendChild(fc); box.appendChild(f);
    });
    const f3 = (v) => v.toFixed(3), sci = (p) => p >= 0.001 || p === 0 ? p.toFixed(3) : p.toExponential(1);
    $("#rbRes").innerHTML = resHTML([
      ["Prediction (smallest penalty)", String(r.pred), r.pred === st.D ? "correct" : `wrong: true class is ${st.D}`],
      ["LeNet loss", f3(r.lenet), `y_D + log(e^(−${st.j}) + Σ e^(−y_i))`],
      ["Softmax cross-entropy", f3(r.ce), `difference from LeNet loss: ${(r.lenet - r.ce).toExponential(2)}`],
      ["Pull-only (MSE) loss", f3(r.mse), "y_D alone: no push on wrong classes"]
    ]);
    const order = r.y.map((v, i) => i).sort((a, b) => r.y[a] - r.y[b]);
    $("#rbTable").innerHTML = `<thead><tr><th>Class</th><th class="num">Penalty y_i</th><th class="num">Softmax p_i</th><th class="num">∂E/∂y_i (LeNet)</th></tr></thead><tbody>` +
      order.map(i => `<tr${i === st.D ? ' class="hl"' : ""}><td>${i}${i === st.D ? " (true)" : ""}${i === r.pred ? " · predicted" : ""}</td><td class="num">${r.y[i].toFixed(1)}</td><td class="num">${sci(r.pSoft[i])}</td><td class="num">${(r.grad[i] >= 0 ? "+" : "−") + sci(Math.abs(r.grad[i]))}</td></tr>`).join("") + `</tbody>`;
  }
  function init() {
    const opts = Array.from({ length: 10 }, (_, i) => `<option value="${i}">${i}</option>`).join("");
    $("#rbD").innerHTML = opts; $("#rbK").innerHTML = opts;
    $("#rbD").value = String(st.D); $("#rbK").value = String(st.K);
    $("#rbD").addEventListener("change", e => { st.D = +e.target.value; render(); });
    $("#rbK").addEventListener("change", e => { st.K = +e.target.value; render(); });
    $("#rbT").addEventListener("input", e => { st.t = +e.target.value; render(); });
    $("#rbS").addEventListener("input", e => { st.s = +e.target.value; render(); });
    $("#rbJ").addEventListener("input", e => { st.j = +e.target.value; render(); });
    render();
  }
  return { init, render };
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
  ["LeNet-5 layers", "Input 1×32×32 → C1 6×28×28 → S2 6×14×14 → C3 16×10×10 → S4 16×5×5 → C5 120 → F6 84 → 10 RBF outputs."],
  ["LeNet-5 size", "Exactly 60,000 trainable parameters. 340,908 multiply–adds per image by the formula; the paper prints 345,308 (it counts C3 as 156,000)."],
  ["Params vs compute", "C5 + F6 hold 97% of the parameters and 17% of the compute; C1 + C3 hold 3% of the parameters and 80% of the compute. Connections ÷ params = positions."],
  ["Why pad 28×28 to 32×32?", "So stroke ends and corners near the digit's edge can fall near the centre of the high-level receptive fields. Today: same padding."],
  ["S2 / S4 subsampling", "Sum of a 2×2 block × trainable coefficient + trainable bias, then tanh. 2 params per map. Small coefficient: blur; large: soft OR or soft AND."],
  ["C3 connection table", "Each C3 map reads 3, 4 or 6 of the S2 maps: 1,516 params instead of 2,416. Reasons: cost, and breaking symmetry. Regular descendant: grouped convolution."],
  ["C5 is a convolution", "On a 32×W strip it gives (W − 32)/4 + 1 outputs, windows 32 wide, 4 px apart. Saving over cropping ≈ 3× for LeNet-5: the head (59,124 MACs per position) cannot be shared."],
  ["Scaled tanh", "f(a) = 1.7159 tanh(2a/3): f(±1) = ±1, f′(0) ≈ 1.144, maximum curvature near ±1 where the targets sit."],
  ["LeCun initialization", "Var(w) = 1/fan-in with normalized inputs; 2/fan-in for ReLU (He); Glorot: 2/(n_in + n_out). Lesson 3.3 in full."],
  ["RBF output loss", "y_i = ‖x − w_i‖², fixed ±1 bitmaps. E = y_D + log(e^(−j) + Σ e^(−y_i)): softmax cross-entropy on −y_i plus a constant extra class. Fixed prototypes prevent collapse."],
  ["SDLM training", "Step per weight η / (μ + h_kk), h_kk a Gauss–Newton curvature estimate on 500 examples per pass; μ = 0.02; 20 passes with a decreasing η. Ancestor of per-parameter steps (Adam)."],
  ["MNIST results (1998)", "LeNet-5 0.95%, 0.8% with distortions; boosted LeNet-4 0.7%; SVMs 1.0–1.4%; k-NN 5.0%; linear 12%."],
  ["MNIST today", "Saturated (0.23% in 2012); 15 test labels wrong (0.15%); QMNIST's 50,000 new test digits: every model a little worse, ranking kept."]
];

/* ================= quiz ================= */
const QS = [
  { id: "c1p", type: "numeric", diff: 1,
    stem: "<p>LeNet-5's C1 has 6 feature maps with 5×5 kernels on a single-channel input. How many trainable parameters does it have?</p>",
    answer: 156, tol: 0, unit: "parameters",
    mistakes: { 150: "Add one bias per feature map.", 25: "That is one kernel. There are 6.", 26: "That is one kernel with its bias. There are 6 maps.", 122304: "That is the number of connections (28 · 28 · 156)." },
    explain: "6 · (1 · 5 · 5 + 1) = 156. The same 156 numbers are applied at all 784 positions, which is why the layer has 122,304 connections." },
  { id: "sub", type: "single", diff: 1,
    stem: "<p>What does an S2 unit compute?</p>",
    options: [
      ["The maximum of a 2×2 block", "That is max pooling, which LeNet-5 did not use."],
      ["The sum of a 2×2 block times a trainable coefficient, plus a trainable bias, passed through the activation", "Correct. A learned average pooling with two parameters per map."],
      ["A 2×2 convolution with 4 learned weights per map", "Only one coefficient is shared by all four inputs."],
      ["A fixed average with no parameters", "Both the coefficient and the bias are trained."]
    ], correct: [1],
    explain: "S2 has 6 · 2 = 12 parameters and S4 16 · 2 = 32. With a small coefficient the unit blurs; with a large one it acts as a soft OR or AND, depending on the bias." },
  { id: "table", type: "single", diff: 1,
    stem: "<p>Why did LeNet-5 connect each C3 map to only some of the S2 maps?</p>",
    options: [
      ["Because backpropagation cannot handle fully connected convolution layers", "It can; C5 reads all 16 S4 maps."],
      ["To keep the number of connections reasonable and to break symmetry, so that different maps learn different features", "Correct. These are the two reasons the paper gives."],
      ["Because some S2 maps were unused during training", "All six S2 maps feed C3."],
      ["To make the layer translation invariant", "Which channels a map reads has nothing to do with spatial invariance."]
    ], correct: [1],
    explain: "Grouped convolutions (AlexNet's two GPUs, ResNeXt, MobileNet) are a regular version of the same idea, used today for cost." },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Neocognitron", "Zip-code network trained end to end with backpropagation", "LeNet-5 and MNIST published", "Elastic distortions bring a small CNN to 0.4% on MNIST", "A plain MLP trained on a GPU reaches 0.35% on MNIST", "GPU CNN committee wins the traffic-sign benchmark", "QMNIST recovers the 50,000 lost test digits"],
    start: [4, 1, 6, 3, 0, 5, 2],
    explain: "1980 → 1989 → 1998 → 2003 → 2010 → 2011 → 2019." },
  { id: "c3full", type: "numeric", diff: 2,
    stem: "<p>If C3 connected each of its 16 maps to all 6 S2 maps (5×5 kernels, one bias per map), how many parameters would it have?</p>",
    answer: 2416, tol: 0, unit: "parameters",
    mistakes: { 1516: "That is the sparse 1998 table.", 2400: "Add one bias per C3 map.", 400: "Each map has 25 weights per input map, and there are 6 input maps.", 241600: "That is the number of connections (100 positions × 2,416)." },
    explain: "16 · (6 · 25 + 1) = 2,416, against 1,516 with the table: 900 more parameters and 90,000 more multiply–adds." },
  { id: "tanh", type: "single", diff: 2,
    stem: "<p>LeNet-5 uses \\(f(a) = 1.7159\\tanh(2a/3)\\). Why these constants?</p>",
    options: [
      ["They make f identical to the logistic sigmoid.", "The sigmoid has range (0, 1); this function has range (−1.7159, 1.7159)."],
      ["They give f(±1) = ±1 with gain near 1 at zero, so targets ±1 sit at maximum curvature instead of in the saturated tails.", "Correct. See M3."],
      ["They maximize the derivative at zero.", "The derivative at zero is about 1.14; a larger S would raise it."],
      ["They make f non-saturating.", "Any tanh saturates for large inputs."]
    ], correct: [1],
    explain: "Together with variance-1/fan-in weights and normalized inputs, this keeps signals near unit scale at the start of training. In the activation lab it settles at an RMS of about 0.6 instead of decaying." },
  { id: "c5pos", type: "numeric", diff: 2,
    stem: "<p>LeNet-5 (no padding, two 2× subsamplings) is run convolutionally on a 32-pixel-high strip 96 pixels wide. How many outputs does C5 produce along the strip?</p>",
    answer: 17, tol: 0, unit: "positions",
    mistakes: { 16: "(96 − 32)/4 = 16 steps, plus the first window: 17.", 65: "That assumes a 1-pixel step. The total stride is 4.", 33: "That assumes a 2-pixel step. Two subsampling layers make the stride 4.", 3: "Windows overlap: they are 4 pixels apart, not 32." },
    explain: "C1 92, S2 46, C3 42, S4 21, C5 17. In general (W − 32)/4 + 1: one output per 32-wide window at a 4-pixel step." },
  { id: "share", type: "multi", diff: 2,
    stem: "<p>Which statements about where LeNet-5's parameters and compute sit are true? Select all that apply.</p>",
    options: [
      ["C5 and F6 hold most of the parameters.", "True: 48,120 + 10,164 of 60,000, about 97%."],
      ["C1 and C3 do most of the multiply–adds.", "True: 122,304 + 151,600 of 340,908, about 80%."],
      ["For each layer, connections ÷ parameters equals the number of positions the weights are applied at.", "True: 784 for C1, 100 for C3, 1 for C5 and F6."],
      ["Making C3 fully connected would add more compute than parameters, in relative terms.", "True: +1.5% parameters but +26% multiply–adds, because each new weight is used at 100 positions."],
      ["The RBF output layer holds 840 trainable parameters.", "False: it has 840 connections, but its prototypes are fixed."]
    ], correct: [0, 1, 2, 3],
    explain: "Few weights reused many times at the bottom, many weights used once at the top: the pattern of every CNN with a dense head." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This model fails on 28×28 MNIST images with a shape error at the first Linear layer. Why?</p><pre><code>model = nn.Sequential(\n    nn.Conv2d(1, 6, 5), nn.Tanh(), nn.AvgPool2d(2),\n    nn.Conv2d(6, 16, 5), nn.Tanh(), nn.AvgPool2d(2),\n    nn.Flatten(),\n    nn.Linear(16 * 5 * 5, 120), nn.Tanh(),\n    nn.Linear(120, 84), nn.Tanh(),\n    nn.Linear(84, 10))</code></pre>",
    options: [
      ["AvgPool2d needs a stride argument.", "The default stride equals the kernel size, so AvgPool2d(2) halves the size."],
      ["With 28×28 inputs the final maps are 16×4×4 = 256 features, not 16×5×5 = 400.", "Correct. 28 → 24 → 12 → 8 → 4. Pad the input to 32×32 or use padding=2 in the first convolution."],
      ["Tanh cannot follow a convolution.", "It can."],
      ["The last layer needs a softmax.", "CrossEntropyLoss applies log-softmax itself; a missing softmax would not cause a shape error."]
    ], correct: [1],
    explain: "The 400-feature head assumes the paper's 32×32 input. Writing <code>Linear(16 * 5 * 5, 120)</code> as a 5×5 convolution (C5) or using <code>nn.LazyLinear</code> moves the error, it does not fix the model's assumption." },
  { id: "rbf", type: "single", diff: 3,
    stem: "<p>LeNet-5's output units compute squared distances \\(y_i\\) to fixed prototypes and are trained with \\(E = y_D + \\log(e^{-j} + \\sum_i e^{-y_i})\\). In modern terms this is:</p>",
    options: [
      ["Mean squared error on one-hot targets", "There is a log-sum-exp term pushing wrong penalties up; MSE has no competition between classes."],
      ["Softmax cross-entropy with logits \\(-y_i\\), plus a constant extra logit \\(-j\\)", "Correct. See M5."],
      ["A hinge loss as in SVMs", "Hinge losses use margins and a max, not a log-sum-exp."],
      ["Triplet loss", "There are no anchor–positive–negative triplets here."]
    ], correct: [1],
    explain: "The constant term behaves like an eleventh class with fixed penalty j: when every penalty is far above j, the push on wrong classes nearly stops." },
  { id: "collapse", type: "single", diff: 3,
    stem: "<p>Someone makes LeNet's RBF prototypes trainable and trains with the pull-only loss \\(E = y_D\\) (squared distance to the correct prototype). What happens?</p>",
    options: [
      ["Accuracy improves, because the prototypes adapt to the data.", "Not with this loss: it has a trivial minimum that ignores the input."],
      ["The loss can reach zero with all prototypes equal and F6 outputting the same vector for every input: the network learns nothing.", "Correct. The paper calls this a trivial, unacceptable solution and avoids it by fixing the prototypes and by adding a push term."],
      ["Training diverges, because squared distances are unbounded.", "Distances are bounded below by zero and the loss goes to zero, not to infinity."],
      ["Nothing changes, because the gradient with respect to the prototypes is always zero.", "The gradient is not zero; it pulls each correct prototype towards F6's output."]
    ], correct: [1],
    explain: "Pull-only losses on learned targets collapse. The cures are fixed targets or a push term (the log-sum-exp), the same as in metric learning and self-supervised learning." },
  { id: "sdlm", type: "numeric", diff: 3,
    stem: "<p>In LeNet-5's stochastic diagonal Levenberg–Marquardt training, a weight's step size is \\(\\eta/(\\mu + h_{kk})\\). With \\(\\eta = 0.0005\\), \\(\\mu = 0.02\\) and a curvature estimate \\(h_{kk} = 0.08\\), what is the step size?</p>",
    answer: 0.005, tol: 0.0001, unit: "",
    mistakes: { 0.025: "That is η/μ, the step when the curvature estimate is zero. Add h_kk to the denominator.", 0.00625: "That is η/h_kk without the damping μ.", 0.0005: "That is the global η, before dividing by μ + h_kk.", 0.0004: "Divide, do not multiply: 0.0005 / 0.1." },
    explain: "0.0005 / (0.02 + 0.08) = 0.005. Weights with larger curvature (for example shared weights used at many positions) get smaller steps; μ caps the step at η/μ = 0.025." },
  { id: "slidesave", type: "single", diff: 3,
    stem: "<p>Running LeNet-5 convolutionally over a long strip is only about 3× cheaper than cropping every 32-pixel window at a 4-pixel step and running the network on each. Why so little?</p>",
    options: [
      ["Because the windows do not overlap.", "They overlap by 28 of 32 pixels."],
      ["Because C5, F6 and the output layer cost 59,124 multiply–adds at every position and cannot be shared between windows; only C1 to S4 are shared.", "Correct. Even with a free trunk the saving could not exceed 340,908 / 59,124 ≈ 5.8×."],
      ["Because convolutional evaluation computes a 1-pixel step, four times more outputs.", "It computes a 4-pixel step, the same windows as cropping at 4 pixels."],
      ["Because the subsampling layers cannot be run convolutionally.", "They can: they are 2×2 windows with stride 2."]
    ], correct: [1],
    explain: "The saving is bounded by one window's cost over the unshared head's cost. Modern networks have tiny heads and huge trunks, so fully convolutional evaluation saves far more." },
  { id: "qmnist", type: "multi", diff: 3,
    stem: "<p>QMNIST recovered 50,000 MNIST test digits that were never released. Models trained on MNIST were evaluated on both the original 10,000 and the new 50,000. Which conclusions are supported? Select all that apply.</p>",
    options: [
      ["Error rates were slightly higher on the new digits for every model compared.", "Supported: for example LeNet-5 0.82% → 1.08%, ResNet-18 0.41% → 0.51%."],
      ["The ranking of models was essentially preserved.", "Supported: the shifts were similar across models."],
      ["Years of model selection on the same 10,000 digits had inflated MNIST scores slightly.", "Supported: that is the usual reading of a uniform small drop on fresh data from the same source (adaptive overfitting)."],
      ["MNIST results from the literature are meaningless and should be ignored.", "Not supported: rankings held; absolute numbers are slightly optimistic."],
      ["The new digits came from a different population of writers, which explains the drop.", "Not supported: they were rebuilt from the same NIST sources with the same preprocessing."]
    ], correct: [0, 1, 2],
    explain: "Reuse of one test set inflates absolute scores a little but tends to keep rankings, as ImageNetV2 also found (lesson 9.4)." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "walk2", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through LeNet-5 layer by layer, explain its key design choices, and tell me which of them we still use.",
    model: `<p><b>Context.</b> LeCun, Bottou, Bengio and Haffner, 1998: a CNN trained end to end with gradient descent, the MNIST benchmark, and a deployed cheque reader built around it. The 1989 zip-code network was the first of the line.</p>
<ol>
<li><b>Input 32×32:</b> the 28×28 field padded so features at the digit's edge reach the centre of top-level receptive fields; pixels scaled to roughly zero mean and unit variance.</li>
<li><b>C1:</b> 6 maps of 5×5 → 28×28. Shared weights: 156 parameters, 122,304 multiply–adds.</li>
<li><b>S2:</b> trainable 2×2 subsampling (sum × coefficient + bias, then tanh) → 14×14: less resolution, a little shift tolerance.</li>
<li><b>C3:</b> 16 maps of 5×5 → 10×10 with a connection table (each map reads 3, 4 or 6 inputs): 1,516 instead of 2,416 parameters, and broken symmetry between maps.</li>
<li><b>S4:</b> subsampling → 5×5.</li>
<li><b>C5:</b> 120 maps of 5×5 → 1×1; a convolution, so the network can slide over a wider input. 48,120 of the 60,000 parameters.</li>
<li><b>F6:</b> 84 units = a 7×12 code.</li>
<li><b>Output:</b> 10 RBF units, squared distances to fixed ±1 bitmaps; the loss is softmax cross-entropy on negative distances plus a constant extra class.</li>
</ol>
<p><b>Training:</b> scaled tanh 1.7159 tanh(2a/3), variance-1/fan-in initialization, per-parameter steps from a diagonal curvature estimate, 20 passes; 0.95% test error, 0.8% with distorted training digits.</p>
<p><b>Still used:</b> local shared filters, gradual downsampling with more channels, convolutional evaluation, input normalization and variance-preserving init, augmentation, a cross-entropy loss, per-parameter step sizes, end-to-end training. <b>Gone:</b> the hand table (now regular groups), trainable average subsampling (max pooling or strides), RBF codes (linear logits), scaled tanh (ReLU).</p>`,
    must: ["Correct sequence of layers with roughly correct shapes", "Explains weight sharing and local receptive fields", "Explains the subsampling layers", "Mentions end-to-end gradient training"],
    nice: ["C3 table and both reasons", "Scaled tanh and initialization", "RBF output and its loss", "About 60 K parameters, mostly in C5 and F6"],
    senior: ["Says C5 being a convolution lets it slide, and what that is today", "Separates what lasted from what did not", "Mentions the system level (SDNN, GTN, reject option)"],
    flags: ["Says LeNet used ReLU or max pooling", "Cannot give any shape or parameter count", "Calls the RBF loss mean squared error"],
    follow: ["Why does C5 hold most of the parameters but little compute?", "How would you adapt it to 64×64 inputs?", "What exactly does the C3 table buy on a GPU today?"] },
  { id: "rbfm", code: "M", label: "Derivation", diff: 3,
    prompt: "LeNet-5's output layer computes squared distances to fixed prototypes and is trained with E = y_D + log(e^(−j) + Σ_i e^(−y_i)). Show that this is softmax cross-entropy, derive the gradients with respect to the penalties, and explain what j does and why the prototypes are fixed.",
    model: `<p><b>Equivalence.</b> Set logits \\(z_i = -y_i\\). Softmax cross-entropy for class \\(D\\) is \\(-\\log\\frac{e^{z_D}}{\\sum_i e^{z_i}} = y_D + \\log\\sum_i e^{-y_i}\\). LeNet's loss adds \\(e^{-j}\\) inside the sum: an extra class with fixed logit \\(-j\\) that is never the target.</p>
<p><b>Gradients.</b> With \\(Z = e^{-j} + \\sum_k e^{-y_k}\\) and \\(p_i = e^{-y_i}/Z\\): \\(\\partial E/\\partial y_D = 1 - p_D\\) and \\(\\partial E/\\partial y_i = -p_i\\) for \\(i \\ne D\\). The correct penalty is pulled down; each wrong one is pushed up in proportion to its probability, so the nearest wrong prototypes are pushed hardest. Through \\(y_i = \\|x - w_i\\|^2\\), \\(\\partial y_i/\\partial x = 2(x - w_i)\\), so F6's output moves towards \\(w_D\\) and away from close competitors.</p>
<p><b>What j does.</b> If every penalty is far above \\(j\\), \\(Z \\approx e^{-j}\\) and all \\(p_i\\) are tiny: the push on wrong classes stops while the pull on the correct one stays. The paper's stated purpose is to stop pushing up penalties that are already very large. When some penalty is well below \\(j\\), the term is negligible and the loss is cross-entropy.</p>
<p><b>Why fixed prototypes.</b> With \\(E = y_D\\) alone and trainable prototypes, all prototypes can move to one point and F6 can output that point for every input: zero loss, no learning (collapse). Fixed, distinct ±1 bitmaps prevent it; the log-sum-exp push term also prevents it, since equal penalties leave a loss of at least \\(\\log 10\\).</p>
<p><b>Scale.</b> With 84-dimensional ±1 codes, penalties differ by tens of units, so the softmax is nearly hard; the effective temperature is set by the code scale.</p>`,
    must: ["Logits = negative squared distances; shows the cross-entropy form", "Gradient 1 − p_D on the correct class and −p_i on the others", "Explains the collapse with trainable prototypes"],
    nice: ["Interprets e^(−j) as a constant extra class", "Gradient through the distance: 2(x − w_i)"],
    senior: ["Says when j matters (all penalties large) and when it does not", "Connects to prototypical networks or metric learning and to temperature"],
    flags: ["Calls it mean squared error", "Says the prototypes are learned in LeNet-5"],
    follow: ["What happens if you make the prototypes learnable but keep the log-sum-exp term?", "How would you add a reject option to a modern softmax classifier?", "Where do distance-based heads beat linear ones?"] },
  { id: "modern2", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "If you rebuilt LeNet-5 today for digit recognition, what would you change, and what would you keep? Justify each change.",
    model: `<p><b>Keep:</b> small convolution stages with gradual downsampling and more channels, local 3×3 or 5×5 kernels, end-to-end training, input normalization, distortion augmentation, a convolutional design that can slide over a line, and a reject threshold if errors are costly.</p>
<p><b>Change, with the reason:</b></p>
<ul>
<li><b>ReLU</b> (or GELU) instead of scaled tanh: no saturation for positive inputs; use He initialization (2/fan-in).</li>
<li><b>BatchNorm</b> after convolutions: keeps every layer's scale during training, tolerant to the learning rate; folds into the convolution at inference.</li>
<li><b>Max pooling or stride-2 convolutions</b> instead of trainable average subsampling: keeps sparse strong responses.</li>
<li><b>Full connectivity or equal groups</b> instead of the hand table: the table saves nothing on dense hardware.</li>
<li><b>Global average pooling and one linear layer</b> instead of C5 + F6: removes about 97% of the parameters and accepts any input size.</li>
<li><b>Softmax cross-entropy on linear logits</b>, maybe with label smoothing, instead of RBF codes: the same loss without hand-made codes.</li>
<li><b>AdamW or SGD with momentum, cosine schedule, warmup</b> instead of SDLM with a hand schedule: per-parameter steps without a curvature pass.</li>
<li><b>Deployment:</b> int8 quantization, calibrated confidence, a reject threshold.</li>
</ul>
<p><b>Expected effect.</b> Karpathy's 2022 reproduction of the 1989 network went from 4.09% to 1.59% test error with cross-entropy, AdamW, augmentation, dropout and ReLU on the same architecture and data. On MNIST a modern LeNet-sized model reaches a few tenths of a percent. On real digits (meters, forms), most of the gain comes from data: realistic augmentation and synthetic data.</p>`,
    must: ["ReLU with matching initialization", "Normalization (BatchNorm)", "Softmax cross-entropy instead of RBF codes", "Modern downsampling"],
    nice: ["Global average pooling and why", "Augmentation", "Optimizer and schedule"],
    senior: ["Says what to keep and why", "Deployment: quantization, calibration, rejection", "Data matters more than architecture tweaks on real tasks"],
    flags: ["Proposes a ViT or ResNet-152 for MNIST without justification", "Lists changes without reasons"],
    follow: ["How small can the model get before accuracy drops noticeably?", "Would you still pad to 32×32?", "How do you set a rejection threshold?"] },
  { id: "formdbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your LeNet-style digit classifier gets 99.2% on the MNIST test set, but only 85% on single digits cropped from your company's scanned forms. What do you check, in what order?",
    model: `<p><b>1. Preprocessing mismatch first</b>, because MNIST's preprocessing is part of the model. MNIST digits are size-normalized into a 20×20 box keeping aspect ratio, centred by centre of mass in 28×28, anti-aliased to grey levels, with ink stored as high values in the usual files (some loaders invert it). Check: polarity (ink bright or dark), scale and margin, centring by bounding box against centre of mass, binarized against grey-level, stroke thickness after resizing, and the 32×32 padding if the model expects it. Plot 20 inputs exactly as the model sees them, side by side with MNIST digits.</p>
<p><b>2. Segmentation.</b> Are crops single, whole digits? Touching digits, cut strokes, box lines from the form and stray marks are absent from MNIST. Measure accuracy on hand-checked clean crops to separate segmentation errors from recognition errors.</p>
<p><b>3. Distribution shift</b> (lesson 9.4): pens, scanner noise, compression, writing styles (European 1 and 7). Label 500 to 1,000 form digits, evaluate per class and look at the confusion matrix.</p>
<p><b>4. Labels.</b> Check a sample of the form labels; a few percent of wrong labels caps measured accuracy.</p>
<p><b>Fixes:</b> match preprocessing; augment with the form's degradations (noise, blur, line remnants, thickness changes); fine-tune on a few thousand labelled form digits; add a reject threshold and route low-confidence digits to people, as the cheque reader did.</p>`,
    must: ["Checks preprocessing against MNIST's (size normalization, centring, polarity)", "Separates segmentation errors from recognition errors", "Labels some real data and evaluates on it"],
    nice: ["Looks at the inputs exactly as the model sees them", "Confusion matrix and per-class errors", "Augmentation matched to the form's degradations"],
    senior: ["Adds a reject option with a threshold from costs", "Notes that MNIST's preprocessing is part of the model"],
    flags: ["Jumps to a bigger model first", "Never looks at the actual inputs"],
    follow: ["The forms are binarized at 200 dpi. What changes?", "How many labelled form digits do you need to measure 98% with ±0.5% confidence?", "How would you detect when a new form layout breaks the pipeline?"] },
  { id: "ocr", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that reads 10-character serial numbers etched on metal parts on a production line. Each part passes a camera every 0.5 s; inference runs on an edge device. Mistakes cause wrong parts to be shipped.",
    model: `<p><b>Clarify:</b> character set and font, lighting control, part pose variation, required accuracy (per part, not per character), and what happens on rejection (manual check, re-scan).</p>
<p><b>Pipeline.</b></p>
<ol>
<li><b>Imaging:</b> controlled lighting (low-angle or dome light for etched metal), fixed camera, trigger from the conveyor. Imaging quality matters more than the model here.</li>
<li><b>Localization:</b> find the code region with a small detector, or a fixture-based crop if pose is fixed; rectify rotation.</li>
<li><b>Recognition:</b> either segment characters and classify each with a LeNet-sized CNN, or read the line as a sequence (a small CNN sliding over the line, as LeNet's space displacement network did, with a CTC loss), which avoids fragile segmentation. With a fixed 10-character format, a CNN with 10 classification heads also works.</li>
<li><b>Validation:</b> check digits or format rules; cross-check against the production database.</li>
</ol>
<p><b>Data:</b> a few thousand real crops labelled from production logs, plus synthetic etched characters with random fonts, blur, glare and rotation. Hold out by production batch.</p>
<p><b>Accuracy and rejection:</b> per-part accuracy = (per-character accuracy)^10, so 99.9% per character gives 99.0% per part. Use calibrated confidence and reject below a threshold set from the cost of a wrong shipment against a manual check, the way LeNet's cheque reader worked at 1% error with half the cheques rejected. Track reject rate and errors found downstream.</p>
<p><b>Edge budget:</b> 0.5 s is generous; a model under 1 M parameters runs in a few milliseconds even on a CPU, int8-quantized. Log images of rejects for retraining.</p>`,
    must: ["Localization and recognition stages", "Per-part accuracy compounds over characters", "A rejection and confidence mechanism", "Data plan (real and synthetic)"],
    nice: ["Sequence recognition with CTC as an alternative to segmentation", "Format or check-digit validation", "Lighting and imaging"],
    senior: ["Threshold from error costs", "Hold-out by batch and monitoring of the reject rate", "Feedback loop from rejects"],
    flags: ["No rejection path for a costly-error problem", "Ignores imaging conditions", "Proposes a huge cloud model despite edge constraints"],
    follow: ["The reject rate is 5% and operators complain. What do you do?", "A new font appears. How fast can you adapt?", "How do you measure accuracy once deployed?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l01",
  setup() {
    Lenet.init(); C3.init(); Slide.init(); Act.init(); Rbf.init();
    Course.onTheme(() => { Lenet.render(); Slide.render(); Act.render(); Rbf.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
