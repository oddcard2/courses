/* Lesson 2.2 · Pooling and invariance (rewrite, 2026-12) */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
/* course.css sets `svg.diag text { fill }`; colour labels with an inline style instead */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs);
  if (a.fill) { a.style = "fill:" + a.fill; delete a.fill; }
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
/* paint values in [0, 1] as a blend from the background colour (0) to the ink colour (1) */
function paintGray(cv, arr, n) {
  const g = cv.getContext("2d"); if (!g) return;
  const bg = rgbOf("--sunk"), ink = rgbOf("--ink"), d = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(1, arr[i])), o = 4 * i; for (let k = 0; k < 3; k++) d.data[o + k] = Math.round(ink[k] * v + bg[k] * (1 - v)); d.data[o + 3] = 255; }
  if (cv.width === n) { g.putImageData(d, 0, 0); return; }
  const tmp = document.createElement("canvas"); tmp.width = tmp.height = n; tmp.getContext("2d").putImageData(d, 0, 0);
  g.imageSmoothingEnabled = false; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(tmp, 0, 0, cv.width, cv.height);
}
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";

/* ================= pooling playground ================= */
const Pool = (function () {
  const N = 6, OPS = ["max", "average", "GeM"];
  const st = { op: 0, k: 2, s: 2, p: 3, grad: false, sel: 0, seed: 4 };
  let X = [];
  function randomize() { const r = rng(st.seed++); X = Array.from({ length: N }, () => Array.from({ length: N }, () => Math.floor(r() * 10))); }
  const M = () => Math.floor((N - st.k) / st.s) + 1;
  function windowCells(o) {
    const m = M(), oi = Math.floor(o / m), oj = o % m, cells = [];
    for (let a = 0; a < st.k; a++) for (let b = 0; b < st.k; b++) cells.push([oi * st.s + a, oj * st.s + b]);
    return cells;
  }
  /* first maximum in reading order wins ties, as in the frameworks */
  function pool(cells) {
    const v = cells.map(([i, j]) => X[i][j]);
    if (st.op === 0) { const mx = Math.max(...v); return { y: mx, win: cells[v.indexOf(mx)] }; }
    if (st.op === 1) return { y: v.reduce((a, b) => a + b, 0) / v.length };
    return { y: Math.pow(v.reduce((a, b) => a + Math.pow(b, st.p), 0) / v.length, 1 / st.p) };
  }
  /* every output gets an upstream gradient of 1; this is what each input collects */
  function grads() {
    const G = Array.from({ length: N }, () => new Array(N).fill(0)), m = M();
    for (let o = 0; o < m * m; o++) {
      const cells = windowCells(o), r = pool(cells);
      if (st.op === 0) G[r.win[0]][r.win[1]] += 1;
      else if (st.op === 1) cells.forEach(([i, j]) => { G[i][j] += 1 / cells.length; });
      else cells.forEach(([i, j]) => { G[i][j] += r.y > 0 ? Math.pow(X[i][j] / r.y, st.p - 1) / cells.length : 0; });
    }
    return G;
  }
  const fmtv = (v) => Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, "");
  function render() {
    const m = M(); st.sel = Math.min(st.sel, m * m - 1);
    const cells = windowCells(st.sel), r = pool(cells);
    const inWin = new Set(cells.map(c => c.join(",")));
    const G = st.grad ? grads() : null;
    const gmax = G ? Math.max(...G.flat(), 1e-9) : 1;
    const inEl = $("#plIn"); inEl.style.gridTemplateColumns = `repeat(${N}, var(--cell))`; inEl.innerHTML = "";
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const b = document.createElement("button"); b.type = "button";
      const key = i + "," + j, isWin = r.win && r.win[0] === i && r.win[1] === j;
      if (G) {
        b.className = "cell" + (inWin.has(key) ? " span" : "");
        const g = G[i][j];
        b.textContent = g ? fmtv(+g.toFixed(2)) : "0";
        b.style.background = g ? `color-mix(in srgb, var(--hot) ${Math.round(15 + 70 * g / gmax)}%, var(--surface))` : "";
        b.style.color = g ? "var(--ink)" : "var(--muted)";
        b.setAttribute("aria-label", `Input ${i},${j}: value ${X[i][j]}, gradient ${g.toFixed(2)}`);
      } else {
        b.className = "cell" + (isWin ? " tap" : inWin.has(key) ? " span" : "");
        b.textContent = X[i][j];
        b.setAttribute("aria-label", `Input ${i},${j}: ${X[i][j]}. Click to increase.`);
      }
      b.addEventListener("click", () => { X[i][j] = (X[i][j] + 1) % 10; render(); });
      inEl.appendChild(b);
    }
    const outEl = $("#plOut"); outEl.style.gridTemplateColumns = `repeat(${m}, var(--cell))`; outEl.innerHTML = "";
    for (let o = 0; o < m * m; o++) {
      const b = document.createElement("button"); b.type = "button";
      b.className = "cell out" + (o === st.sel ? " cur" : "");
      b.textContent = fmtv(+pool(windowCells(o)).y.toFixed(2));
      b.setAttribute("aria-label", `Output ${Math.floor(o / m)},${o % m}. Click to show its window.`);
      b.addEventListener("click", () => { st.sel = o; render(); });
      outEl.appendChild(b);
    }
    const opName = st.op === 2 ? `GeM p = ${st.p}` : OPS[st.op];
    $("#plInLbl").textContent = G ? "Input 6×6 · gradient each input receives" : "Input 6×6 · click a cell to change it";
    $("#plOutLbl").textContent = `Output ${m}×${m} · ${opName} ${st.k}×${st.k}, stride ${st.s}`;
    $("#plP").disabled = st.op !== 2;
    $("#plPOut").textContent = st.p;
    const vals = cells.map(([i, j]) => X[i][j]);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length, mx = Math.max(...vals);
    let info = `Selected output = ${opName}(${vals.join(", ")}) = <b>${fmtv(+r.y.toFixed(2))}</b>`;
    if (st.op === 2) info += ` · between the average ${fmtv(+avg.toFixed(2))} and the max ${mx}`;
    if (st.k > st.s) info += " · windows overlap";
    if (G) { const zero = G.flat().filter(g => g === 0).length; info += ` · inputs with zero gradient: <b>${zero} of ${N * N}</b>` + (st.op === 0 ? " (they never win a window)" : st.op === 2 ? " (zero inputs, or outside every window)" : ""); }
    $("#plInfo").innerHTML = info;
  }
  function init() {
    randomize();
    segInit("plOp", 0, v => { st.op = v; render(); });
    segInit("plK", 2, v => { st.k = v; render(); });
    segInit("plS", 2, v => { st.s = v; render(); });
    $("#plP").addEventListener("input", e => { st.p = +e.target.value; render(); });
    $("#plGrad").addEventListener("change", e => { st.grad = e.target.checked; render(); });
    $("#plRand").addEventListener("click", () => { randomize(); render(); });
    render();
  }
  return { init, render };
})();

/* ================= max against average on sparse features (Boureau et al.'s Bernoulli model) ================= */
const Sparse = (function () {
  /* class A: the feature fires with probability a at each of P positions; class B: with probability a / r */
  function stats(a, b, P) {
    const m1 = 1 - Math.pow(1 - a, P), m2 = 1 - Math.pow(1 - b, P);
    const sm = Math.sqrt(m1 * (1 - m1)) + Math.sqrt(m2 * (1 - m2));
    const sa = Math.sqrt(a * (1 - a) / P) + Math.sqrt(b * (1 - b) / P);
    return { m1, m2, psiMax: sm > 0 ? Math.abs(m1 - m2) / sm : 0, psiAvg: sa > 0 ? Math.abs(a - b) / sa : 0, sdA1: Math.sqrt(a * (1 - a) / P), sdA2: Math.sqrt(b * (1 - b) / P) };
  }
  const val = () => {
    const a = Math.pow(10, +$("#bwA").value), r = Math.pow(10, +$("#bwR").value), P = Math.round(Math.pow(2, +$("#bwP").value));
    return { a, r, b: a / r, P };
  };
  const fa = (v) => v >= 0.01 ? v.toFixed(3).replace(/0+$/, "").replace(/\.$/, "") : v.toPrecision(2);
  function render() {
    const { a, r, b, P } = val();
    $("#bwAOut").textContent = fa(a); $("#bwROut").textContent = r >= 10 ? Math.round(r) + "×" : r.toFixed(1) + "×"; $("#bwPOut").textContent = P;
    const svg = $("#svgBw"); svg.innerHTML = "";
    const x0 = 46, x1 = 600, y0 = 26, y1 = 196, Pmax = 1024;
    const X = (p) => x0 + Math.log2(p) / Math.log2(Pmax) * (x1 - x0);
    const pts = []; for (let k = 0; k <= 200; k++) { const p = Math.pow(2, k / 200 * 10); pts.push([p, stats(a, b, p)]); }
    const hi = Math.max(0.5, ...pts.map(q => Math.max(q[1].psiMax, q[1].psiAvg))) * 1.08;
    const Y = (v) => y1 - Math.min(v, hi) / hi * (y1 - y0);
    const line = css("--line"), hot = css("--hot"), good = css("--good"), mut = css("--muted");
    /* shade where max separates better */
    for (let k = 0; k < pts.length - 1; k++) if (pts[k][1].psiMax > pts[k][1].psiAvg * 1.005) svgEl("rect", { x: X(pts[k][0]), y: y0, width: X(pts[k + 1][0]) - X(pts[k][0]) + 0.4, height: y1 - y0, fill: hot, "fill-opacity": 0.1 }, svg);
    const ticks = [0, hi / 2, hi].map(v => +v.toPrecision(2));
    ticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, String(v)); });
    [1, 4, 16, 64, 256, 1024].forEach(p => txt(svg, { x: X(p), y: y1 + 16, "text-anchor": "middle" }, String(p)));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 34, "text-anchor": "middle" }, "positions pooled, P (log scale)");
    txt(svg, { x: 4, y: 14 }, "separability ψ");
    [["psiMax", hot, "max pooling"], ["psiAvg", good, "average pooling"]].forEach(([k, c, name], i) => {
      let d = ""; pts.forEach(([p, s], j) => { d += (j ? "L" : "M") + X(p).toFixed(1) + "," + Y(s[k]).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: c, "stroke-width": 2.4 }, svg);
      svgEl("line", { x1: 170 + i * 150, y1: 10, x2: 190 + i * 150, y2: 10, stroke: c, "stroke-width": 3 }, svg);
      txt(svg, { x: 196 + i * 150, y: 14 }, name);
    });
    svgEl("line", { x1: X(P), y1: y0, x2: X(P), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
    const s = stats(a, b, P);
    const win = s.psiMax > s.psiAvg * 1.005 ? "max" : s.psiAvg > s.psiMax * 1.005 ? "average" : "a tie";
    $("#bwRes").innerHTML = resHTML([
      ["Max pooling", `ψ = ${s.psiMax.toFixed(3)}`, `P(fires somewhere): ${s.m1.toFixed(3)} vs ${s.m2.toFixed(3)}`],
      ["Average pooling", `ψ = ${s.psiAvg.toFixed(3)}`, `mean ${fa(a)} vs ${fa(b)}, sd ${s.sdA1.toPrecision(2)} and ${s.sdA2.toPrecision(2)}`],
      ["Better here", win, win === "max" ? "the shaded range: max separates the classes better" : win === "average" ? "outside the shaded range" : "the two measures are equal"]
    ]);
    $("#svgBw").setAttribute("aria-label", `Separability of max and average pooling against the number of positions pooled, for firing rates ${fa(a)} and ${fa(b)}. At P = ${P}: max ${s.psiMax.toFixed(2)}, average ${s.psiAvg.toFixed(2)}.`);
  }
  function init() { ["bwA", "bwR", "bwP"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render, stats };
})();

/* ================= shifts and aliasing in one dimension ================= */
const Alias = (function () {
  const N = 32, st = { pat: 0, shift: 0 };
  const METHODS = [
    ["Subsample only (stride 2)", "--bad", "subsample", ""],
    ["Max pool 2, stride 2", "--hot", "max pool", ""],
    ["Average pool 2, stride 2", "--good", "avg pool", ""],
    ["Blur [1, 2, 1]/4 → subsample", "--muted", "blur", "5 3"],
    ["Max (stride 1) → blur → subsample", "--accent", "max→blur", ""],
    ["Max (stride 1) → keep the larger phase (APS)", "--ink", "max→APS", "2 3"]
  ];
  function input(shift) {
    const x = new Array(N).fill(0);
    for (let i = 0; i < N; i++) {
      const t = i - shift;
      if (st.pat === 0) x[i] = t === 12 ? 1 : 0;
      else if (st.pat === 1) x[i] = ((t % 2) + 2) % 2 === 0 ? 1 : 0;
      else if (st.pat === 2) x[i] = ((t % 4) + 4) % 4 < 2 ? 1 : 0;
      else x[i] = t >= 11 && t <= 13 ? 1 : 0;
    }
    return x;
  }
  const at = (x, i) => x[((i % x.length) + x.length) % x.length];   /* the 32 samples wrap around */
  function outputs(x) {
    const dense = [], blurX = [], blurD = [];
    for (let i = 0; i < N; i++) dense.push(Math.max(x[i], at(x, i + 1)));
    for (let i = 0; i < N; i++) { blurX.push((at(x, i - 1) + 2 * x[i] + at(x, i + 1)) / 4); blurD.push((at(dense, i - 1) + 2 * dense[i] + at(dense, i + 1)) / 4); }
    const sub = [], mx = [], avg = [];
    for (let n = 0; n < N / 2; n++) { sub.push(x[2 * n]); mx.push(Math.max(x[2 * n], x[2 * n + 1])); avg.push((x[2 * n] + x[2 * n + 1]) / 2); }
    const even = (a) => a.filter((_, i) => i % 2 === 0), odd = (a) => a.filter((_, i) => i % 2 === 1);
    const nrm = (a) => a.reduce((s, v) => s + v * v, 0);
    const phase = nrm(odd(dense)) > nrm(even(dense)) ? 1 : 0;   /* ties keep the even phase */
    return { outs: [sub, mx, avg, even(blurX), even(blurD), phase ? odd(dense) : even(dense)], phase };
  }
  const total = (a) => a.reduce((s, v) => s + v, 0);
  const strip = (vals, wide) => `<div class="al-strip${wide ? " wide" : ""}">` + vals.map(v => `<span class="al-c" style="background:color-mix(in srgb, var(--accent) ${Math.round(v * 100)}%, var(--sunk))" title="${v.toFixed(2)}">${v ? (Number.isInteger(v) ? v : v.toFixed(2).replace(/^0/, "")) : ""}</span>`).join("") + `</div>`;
  function render() {
    $("#alShiftOut").textContent = st.shift;
    const x = input(st.shift), { outs, phase } = outputs(x);
    $("#alRows").innerHTML = `<div class="al-row"><span class="al-lab">Input (32 samples)</span>${strip(x, false)}</div>` +
      METHODS.map(([name], k) => `<div class="al-row"><span class="al-lab">${name}${k === 5 ? ` · keeps the ${phase ? "odd" : "even"} samples` : ""}<b> · total ${total(outs[k]).toFixed(2)}</b></span>${strip(outs[k], true)}</div>`).join("");
    chart();
  }
  function chart() {
    const svg = $("#svgAlias"); svg.innerHTML = "";
    const sums = METHODS.map((_, k) => Array.from({ length: 8 }, (_, s) => total(outputs(input(s)).outs[k])));
    const mxv = Math.max(1, ...sums.flat()); const hi = [1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20].find(v => v >= mxv * 1.1) || mxv * 1.2;
    const x0 = 46, x1 = 620, y0 = 50, y1 = 180, X = s => x0 + s / 7 * (x1 - x0), Y = v => y1 - v / hi * (y1 - y0);
    [0, hi / 2, hi].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.8 }, svg); txt(svg, { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, "")); });
    for (let s = 0; s <= 7; s++) txt(svg, { x: X(s), y: y1 + 16, "text-anchor": "middle" }, s + " px");
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 34, "text-anchor": "middle" }, "input shift → total output (flat = the summary ignores the shift)");
    sums.forEach((ys, k) => {
      const c = css(METHODS[k][1]), off = (k - 2.5) * 1.3;
      let d = ""; ys.forEach((v, s) => { d += (s ? "L" : "M") + X(s).toFixed(1) + "," + (Y(v) + off).toFixed(1); });
      const pa = { d, fill: "none", stroke: c, "stroke-width": 2.2 }; if (METHODS[k][3]) pa["stroke-dasharray"] = METHODS[k][3];
      svgEl("path", pa, svg);
      ys.forEach((v, s) => svgEl("circle", { cx: X(s), cy: Y(v) + off, r: 2.4, fill: c }, svg));
      const lx = x0 + (k % 3) * 190, ly = 12 + Math.floor(k / 3) * 18;
      const la = { x1: lx, y1: ly, x2: lx + 20, y2: ly, stroke: c, "stroke-width": 3 }; if (METHODS[k][3]) la["stroke-dasharray"] = METHODS[k][3];
      svgEl("line", la, svg);
      txt(svg, { x: lx + 26, y: ly + 4 }, METHODS[k][2]);
    });
    svgEl("line", { x1: X(st.shift), y1: y0 - 6, x2: X(st.shift), y2: y1, stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
  }
  function init() {
    segInit("alPat", 0, v => { st.pat = v; render(); });
    $("#alShift").addEventListener("input", e => { st.shift = +e.target.value; render(); });
    render();
  }
  return { init, render, outputs, input, st, total, METHODS };
})();

/* ================= aliasing in an image ================= */
const Moire = (function () {
  const S = 256;
  let src = null, F = 4;
  function makeSource() {
    src = new Float32Array(S * S);
    const k = Math.PI / (2 * 182); /* the finest rings (corners) stay below the original Nyquist limit */
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = x - S / 2 + 0.5, dy = y - S / 2 + 0.5; src[y * S + x] = 0.5 + 0.5 * Math.cos(k * (dx * dx + dy * dy)); }
  }
  function blur(arr, sigma) {
    const r = Math.ceil(3 * sigma), k = []; let ks = 0;
    for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); ks += v; }
    const tmp = new Float32Array(S * S), out = new Float32Array(S * S), cl = (v) => Math.max(0, Math.min(S - 1, v));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * arr[y * S + cl(x + i)]; tmp[y * S + x] = s / ks; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * tmp[cl(y + i) * S + x]; out[y * S + x] = s / ks; }
    return out;
  }
  function render() {
    if (!src) makeSource();
    const n = S / F, sub = new Float32Array(n * n), avg = new Float32Array(n * n), mx = new Float32Array(n * n), bl = new Float32Array(n * n), b = blur(src, F / 2);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      sub[y * n + x] = src[(y * F) * S + x * F];
      let s = 0, m = 0; for (let a = 0; a < F; a++) for (let c = 0; c < F; c++) { const v = src[(y * F + a) * S + x * F + c]; s += v; m = Math.max(m, v); }
      avg[y * n + x] = s / (F * F); mx[y * n + x] = m;
      bl[y * n + x] = b[(y * F + F / 2) * S + x * F + F / 2];
    }
    paintGray($("#mrSrc"), src, S); paintGray($("#mrSub"), sub, n); paintGray($("#mrMax"), mx, n); paintGray($("#mrAvg"), avg, n); paintGray($("#mrBlur"), bl, n);
  }
  function init() { segInit("mrF", 4, v => { F = v; render(); }); render(); }
  return { init, render };
})();
/* LABCORE-BEGIN */
/* Live lab core: a two-stage CNN with four downsampling choices, trained with Adam.
   Plain JavaScript, no DOM: the lesson runs this code, and so does the Node check. */
const LabCore = (function () {
  const S = 16, M = 4, BIG = S + 2 * M;          // view size, largest shift, canvas size
  const C1 = 8, C2 = 16;
  const MODES = ["max", "strided", "avg", "blurmax"];
  const CFG = { K: 4, noise: 0.25, lr: 0.005, bs: 8, steps: 600, ntest: 200 };
  /* glyphs, 5×5 */
  const GL = [
    ["1...1", ".1.1.", "..1..", ".1.1.", "1...1"],   // X
    ["..1..", "..1..", "11111", "..1..", "..1.."],   // +
    [".111.", "1...1", "1...1", "1...1", ".111."],   // O
    ["11111", "1...1", "1...1", "1...1", "11111"]    // square
  ].map(r => r.map(s => [...s].map(c => c === "1" ? 1 : 0)));

  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

  /* one sample: a glyph somewhere on a noisy canvas; the view is a window of it */
  function sample(u, g) {
    const big = new Float64Array(BIG * BIG);
    for (let i = 0; i < big.length; i++) big[i] = CFG.noise * g();
    const y = Math.floor(u() * CFG.K);
    const gx = M + Math.floor(u() * (S - 5 - M + 1)), gy = M + Math.floor(u() * (S - 5 - M + 1));
    const G = GL[y];
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (G[a][b]) big[(gy + a) * BIG + gx + b] += 1;
    return { big, y };
  }
  /* the view with the content moved right by dx and down by dy */
  function view(s, dx, dy) {
    const v = new Float64Array(S * S);
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) v[i * S + j] = s.big[(i + M - dy) * BIG + (j + M - dx)];
    return v;
  }

  function makeNet(mode, seed) {
    const g = gauss(rngU(seed));
    const he = (n, fan) => Float64Array.from({ length: n }, () => g() * Math.sqrt(2 / fan));
    const st = mode === "strided" ? 2 : 1;
    const H1 = st === 2 ? S / 2 : S, P1 = S / 2, H2 = st === 2 ? P1 / 2 : P1, P2 = P1 / 2;
    const net = { mode, st, H1, P1, H2, P2,
      W1: he(C1 * 9, 9), b1: new Float64Array(C1), W2: he(C2 * C1 * 9, C1 * 9), b2: new Float64Array(C2),
      Wo: Float64Array.from({ length: CFG.K * C2 }, () => g() * Math.sqrt(1 / C2)), bo: new Float64Array(CFG.K) };
    net.keys = ["W1", "b1", "W2", "b2", "Wo", "bo"];
    net.G = {}; net.m = {}; net.v = {};
    net.keys.forEach(k => { net.G[k] = new Float64Array(net[k].length); net.m[k] = new Float64Array(net[k].length); net.v[k] = new Float64Array(net[k].length); });
    net.t = 0;
    /* activation buffers */
    net.a1 = new Float64Array(C1 * H1 * H1); net.p1 = new Float64Array(C1 * P1 * P1);
    net.a2 = new Float64Array(C2 * H2 * H2); net.p2 = new Float64Array(C2 * P2 * P2);
    net.i1 = new Int32Array(C1 * P1 * P1); net.i2 = new Int32Array(C2 * P2 * P2);
    net.d1 = new Float64Array(C1 * H1 * H1); net.d2 = new Float64Array(C2 * H2 * H2);  /* dense max (blurmax) */
    net.j1 = new Int32Array(C1 * H1 * H1); net.j2 = new Int32Array(C2 * H2 * H2);
    net.ga1 = new Float64Array(C1 * H1 * H1); net.gp1 = new Float64Array(C1 * P1 * P1);
    net.ga2 = new Float64Array(C2 * H2 * H2); net.gp2 = new Float64Array(C2 * P2 * P2);
    net.gd = new Float64Array(Math.max(C1 * H1 * H1, C2 * H2 * H2));
    net.col1 = new Float64Array(S * S * 9); net.col2 = new Float64Array(S * S * C1 * 9); net.gcol = new Float64Array(S * S * C1 * 9);
    net.z = new Float64Array(C2); net.lo = new Float64Array(CFG.K); net.pk = new Float64Array(CFG.K); net.dz = new Float64Array(C2);
    return net;
  }

  /* 3×3 convolution, zero padding 1, stride st, then ReLU in place. The input's 3×3 patches are copied
     into the rows of col (im2col), so each output is one dot product of length 9·Ci. */
  function im2col(x, Ci, H, st, col) {
    const Ho = Math.floor((H - 1) / st) + 1, L = Ci * 9;
    for (let i = 0; i < Ho; i++) for (let j = 0; j < Ho; j++) {
      const rb = (i * Ho + j) * L;
      for (let c = 0; c < Ci; c++) for (let a = 0; a < 3; a++) {
        const yy = i * st - 1 + a;
        for (let d = 0; d < 3; d++) { const xx = j * st - 1 + d; col[rb + c * 9 + a * 3 + d] = (yy < 0 || yy >= H || xx < 0 || xx >= H) ? 0 : x[c * H * H + yy * H + xx]; }
      }
    }
  }
  function conv(x, Ci, H, W, b, Co, st, out, col) {
    const Ho = Math.floor((H - 1) / st) + 1, Z = Ho * Ho, L = Ci * 9;
    im2col(x, Ci, H, st, col);
    for (let o = 0; o < Co; o++) { const wb = o * L;
      for (let q = 0; q < Z; q++) { let s = b[o]; const rb = q * L; for (let k = 0; k < L; k++) s += W[wb + k] * col[rb + k]; out[o * Z + q] = s > 0 ? s : 0; } }
  }
  /* backward of conv + ReLU: weight and bias gradients, and the input gradient into gx (if given); col still holds the patches */
  function convBack(col, Ci, H, W, Co, st, gout, act, gW, gb, gx, gcol) {
    const Ho = Math.floor((H - 1) / st) + 1, Z = Ho * Ho, L = Ci * 9;
    if (gx) gcol.fill(0, 0, Z * L);
    for (let o = 0; o < Co; o++) { const wb = o * L;
      for (let q = 0; q < Z; q++) {
        if (act[o * Z + q] <= 0) continue;
        const g = gout[o * Z + q]; if (g === 0) continue;
        gb[o] += g; const rb = q * L;
        for (let k = 0; k < L; k++) gW[wb + k] += g * col[rb + k];
        if (gx) for (let k = 0; k < L; k++) gcol[rb + k] += g * W[wb + k];
      } }
    if (!gx) return;
    gx.fill(0, 0, Ci * H * H);
    for (let i = 0; i < Ho; i++) for (let j = 0; j < Ho; j++) {
      const rb = (i * Ho + j) * L;
      for (let c = 0; c < Ci; c++) for (let a = 0; a < 3; a++) {
        const yy = i * st - 1 + a; if (yy < 0 || yy >= H) continue;
        for (let d = 0; d < 3; d++) { const xx = j * st - 1 + d; if (xx < 0 || xx >= H) continue; gx[c * H * H + yy * H + xx] += gcol[rb + c * 9 + a * 3 + d]; }
      }
    }
  }
  /* downsampling by 2: max, avg, or dense max → [1,2,1] blur → subsample */
  const BL = [1, 2, 1];
  function down(mode, x, C, H, out, idx, dense, jdx) {
    const P = H / 2;
    if (mode === "max" || mode === "avg") {
      for (let c = 0; c < C; c++) for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) {
        const b = c * H * H + 2 * i * H + 2 * j, q = (c * P + i) * P + j;
        if (mode === "avg") { out[q] = (x[b] + x[b + 1] + x[b + H] + x[b + H + 1]) / 4; continue; }
        let k = b; if (x[b + 1] > x[k]) k = b + 1; if (x[b + H] > x[k]) k = b + H; if (x[b + H + 1] > x[k]) k = b + H + 1;
        out[q] = x[k]; idx[q] = k;
      }
      return;
    }
    /* blurmax: dense 2×2 max with stride 1 (the last row and column use the cells that exist) */
    for (let c = 0; c < C; c++) for (let i = 0; i < H; i++) for (let j = 0; j < H; j++) {
      const b = c * H * H; let best = b + i * H + j, bv = x[best];
      for (let a = 0; a < 2; a++) for (let d = 0; d < 2; d++) { const yy = i + a, xx = j + d; if (yy >= H || xx >= H) continue; const p = b + yy * H + xx; if (x[p] > bv) { bv = x[p]; best = p; } }
      dense[b + i * H + j] = bv; jdx[b + i * H + j] = best;
    }
    /* blur with reflect padding, keep even positions */
    for (let c = 0; c < C; c++) for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) {
      let s = 0;
      for (let a = -1; a <= 1; a++) { let yy = 2 * i + a; if (yy < 0) yy = -yy; if (yy >= H) yy = 2 * H - 2 - yy;
        for (let d = -1; d <= 1; d++) { let xx = 2 * j + d; if (xx < 0) xx = -xx; if (xx >= H) xx = 2 * H - 2 - xx;
          s += BL[a + 1] * BL[d + 1] * dense[c * H * H + yy * H + xx]; } }
      out[(c * P + i) * P + j] = s / 16;
    }
  }
  function downBack(mode, C, H, gout, idx, jdx, gdense, gx) {
    const P = H / 2;
    gx.fill(0, 0, C * H * H);
    if (mode === "max") { for (let q = 0; q < C * P * P; q++) gx[idx[q]] += gout[q]; return; }
    if (mode === "avg") {
      for (let c = 0; c < C; c++) for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) {
        const g = gout[(c * P + i) * P + j] / 4, b = c * H * H + 2 * i * H + 2 * j;
        gx[b] += g; gx[b + 1] += g; gx[b + H] += g; gx[b + H + 1] += g;
      }
      return;
    }
    gdense.fill(0, 0, C * H * H);
    for (let c = 0; c < C; c++) for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) {
      const g = gout[(c * P + i) * P + j] / 16;
      for (let a = -1; a <= 1; a++) { let yy = 2 * i + a; if (yy < 0) yy = -yy; if (yy >= H) yy = 2 * H - 2 - yy;
        for (let d = -1; d <= 1; d++) { let xx = 2 * j + d; if (xx < 0) xx = -xx; if (xx >= H) xx = 2 * H - 2 - xx;
          gdense[c * H * H + yy * H + xx] += g * BL[a + 1] * BL[d + 1]; } }
    }
    for (let p = 0; p < C * H * H; p++) gx[jdx[p]] += gdense[p];
  }

  function forward(net, x) {
    const st = net.st;
    conv(x, 1, S, net.W1, net.b1, C1, st, net.a1, net.col1);
    let h1 = net.a1, n1 = net.H1;
    if (st === 1) { down(net.mode, net.a1, C1, S, net.p1, net.i1, net.d1, net.j1); h1 = net.p1; n1 = net.P1; }
    conv(h1, C1, n1, net.W2, net.b2, C2, st, net.a2, net.col2);
    let h2 = net.a2, n2 = net.H2;
    if (st === 1) { down(net.mode, net.a2, C2, net.P1, net.p2, net.i2, net.d2, net.j2); h2 = net.p2; n2 = net.P2; }
    const Z = n2 * n2;
    for (let c = 0; c < C2; c++) { let s = 0; for (let q = 0; q < Z; q++) s += h2[c * Z + q]; net.z[c] = s / Z; }
    for (let k = 0; k < CFG.K; k++) { let s = net.bo[k]; for (let c = 0; c < C2; c++) s += net.Wo[k * C2 + c] * net.z[c]; net.lo[k] = s; }
    net.h1 = h1; net.n1 = n1; net.h2 = h2; net.n2 = n2;
    return net.lo;
  }
  function backward(net, x, y, scale) {
    const K = CFG.K, lo = net.lo; let mx = -Infinity; for (let k = 0; k < K; k++) mx = Math.max(mx, lo[k]);
    let se = 0; const p = net.pk; for (let k = 0; k < K; k++) { p[k] = Math.exp(lo[k] - mx); se += p[k]; }
    const G = net.G, dz = net.dz; dz.fill(0);
    for (let k = 0; k < K; k++) { const d = (p[k] / se - (k === y ? 1 : 0)) * scale; G.bo[k] += d; for (let c = 0; c < C2; c++) { G.Wo[k * C2 + c] += d * net.z[c]; dz[c] += d * net.Wo[k * C2 + c]; } }
    const n2 = net.n2, Z = n2 * n2, st = net.st;
    /* gradient w.r.t. h2 */
    const gh2 = st === 1 ? net.gp2 : net.ga2;
    for (let c = 0; c < C2; c++) for (let q = 0; q < Z; q++) gh2[c * Z + q] = dz[c] / Z;
    if (st === 1) downBack(net.mode, C2, net.P1, net.gp2, net.i2, net.j2, net.gd, net.ga2);
    const gh1 = st === 1 ? net.gp1 : net.ga1;
    convBack(net.col2, C1, net.n1, net.W2, C2, st, net.ga2, net.a2, G.W2, G.b2, gh1, net.gcol);
    if (st === 1) downBack(net.mode, C1, S, net.gp1, net.i1, net.j1, net.gd, net.ga1);
    convBack(net.col1, 1, S, net.W1, C1, st, net.ga1, net.a1, G.W1, G.b1, null, null);
    return -Math.log(p[y] / se);
  }
  function adam(net) {
    net.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
    const lr = CFG.lr * 0.5 * (1 + Math.cos(Math.PI * Math.min(1, (net.t - 1) / CFG.steps)));   /* cosine decay to 0 */
    for (const k of net.keys) { const w = net[k], g = net.G[k], m = net.m[k], v = net.v[k];
      for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); g[j] = 0; } }
  }
  function trainStep(net, batch) {
    let L = 0;
    for (const s of batch) { const x = s.x || (s.x = view(s, 0, 0)); forward(net, x); L += backward(net, x, s.y, 1 / batch.length); }
    adam(net);
    return L / batch.length;
  }
  const argmax = (a) => { let k = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[k]) k = i; return k; };
  /* accuracy at shift 0 and, for each shift t = 1..M, how often the prediction equals the unshifted one
     (shifts right and down, counted together) */
  function evaluate(net, test) {
    let ok = 0; const same = new Array(M + 1).fill(0);
    for (const s of test) {
      const p0 = argmax(forward(net, s.x || (s.x = view(s, 0, 0))));
      if (p0 === s.y) ok++;
      for (let t = 1; t <= M; t++) {
        if (argmax(forward(net, view(s, t, 0))) === p0) same[t]++;
        if (argmax(forward(net, view(s, 0, t))) === p0) same[t]++;
      }
    }
    const n = test.length;
    return { acc: ok / n, cons: same.slice(1).map(v => v / (2 * n)) };
  }
  /* everything one run needs, from one seed */
  function setup(seed) {
    const du = rngU(seed * 7 + 3), dg = gauss(rngU(seed * 11 + 5));
    const test = []; for (let i = 0; i < CFG.ntest; i++) test.push(sample(du, dg));
    const tu = rngU(seed * 5 + 9), tg = gauss(rngU(seed * 19 + 4));
    const nets = MODES.map((m) => makeNet(m, seed * 13 + 1));
    return { test, nets, next: () => sample(tu, tg) };
  }
  return { S, M, BIG, C1, C2, MODES, CFG, GL, setup, trainStep, evaluate, forward, backward, view, makeNet, sample, rngU, gauss };
})();
/* LABCORE-END */


/* ================= live lab: four ways to downsample, trained in the browser ================= */
const Lab = (function () {
  const L = LabCore, NAMES = ["max pooling", "strided convolution", "average pooling", "blur then max"];
  const COL = ["--hot", "--bad", "--good", "--accent"], DASH = ["", "5 3", "", ""];
  const GLYPH = ["✕", "+", "○", "□"];
  let seed = 1, R = null, step = 0, raf = 0, phase = "idle", loss = [], ema = [], evals = [], evalK = 0, t0 = 0, ms = 0, flips = [], flipI = 0;
  function reset() {
    stop();
    R = L.setup(seed); step = 0; phase = "idle"; evals = []; evalK = 0; ms = 0; flips = []; flipI = 0;
    loss = R.nets.map(() => []); ema = R.nets.map(() => null);
    $("#dlSeedOut").textContent = seed;
    render();
  }
  function frame() {
    const f0 = performance.now();
    if (phase === "train") {
      while (step < L.CFG.steps && performance.now() - f0 < 24) {
        const batch = []; for (let i = 0; i < L.CFG.bs; i++) batch.push(R.next());
        R.nets.forEach((n, k) => { const l = L.trainStep(n, batch); ema[k] = ema[k] === null ? l : 0.95 * ema[k] + 0.05 * l; });
        step++;
        if (step % 10 === 0) R.nets.forEach((n, k) => loss[k].push([step, ema[k]]));
      }
      if (step >= L.CFG.steps) phase = "eval";
    } else if (phase === "eval") {
      while (evalK < R.nets.length && performance.now() - f0 < 30) { evals.push(L.evaluate(R.nets[evalK], R.test)); evalK++; }
      if (evalK >= R.nets.length) { phase = "done"; findFlips(); }
    }
    ms = performance.now() - t0;
    if (phase === "train") { lossChart(); status(); } else render();
    if (phase === "train" || phase === "eval") raf = requestAnimationFrame(frame);
    else { raf = 0; $("#dlRun").textContent = "Train again"; }
  }
  function run() { if (phase === "done") reset(); phase = "train"; t0 = performance.now(); $("#dlRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (phase === "train" || phase === "eval") phase = "idle"; const b = $("#dlRun"); if (b) b.textContent = "Train"; }
  const argmax = (a) => { let k = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[k]) k = i; return k; };
  /* test images on which at least one model changes its answer when the content moves right by 1 to 4 pixels */
  function findFlips() {
    flips = [];
    for (let i = 0; i < Math.min(80, R.test.length); i++) {
      const s = R.test[i];
      const preds = R.nets.map(n => [0, 1, 2, 3, 4].map(t => argmax(L.forward(n, L.view(s, t, 0)))));
      const changes = preds.reduce((c, p) => c + p.filter(v => v !== p[0]).length, 0);
      if (changes) flips.push({ i, preds, changes });
    }
    flips.sort((a, b) => b.changes - a.changes || a.i - b.i);   /* the most changes first */
    flips = flips.slice(0, 12);
  }
  function lossChart() {
    const svg = $("#svgDlLoss"); svg.innerHTML = "";
    const x0 = 40, x1 = 340, y0 = 24, y1 = 190, hi = 1.5, S = L.CFG.steps;
    const X = (v) => x0 + v / S * (x1 - x0), Y = (v) => y1 - Math.min(hi, Math.max(0, v)) / hi * (y1 - y0), line = css("--line");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "training loss (smoothed)");
    [0, 0.5, 1, 1.5].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [0, 200, 400, 600].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "training steps (batches of 8)");
    loss.forEach((pts, k) => { if (!pts.length) return; let d = ""; pts.forEach((p, j) => { d += (j ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }); const a = { d, fill: "none", stroke: css(COL[k]), "stroke-width": 2, "stroke-linejoin": "round" }; if (DASH[k]) a["stroke-dasharray"] = DASH[k]; svgEl("path", a, svg); });
  }
  function consChart() {
    const svg = $("#svgDlCons"); svg.innerHTML = "";
    const x0 = 40, x1 = 340, y0 = 24, y1 = 190, lo = 0.6, hi = 1;
    const X = (t) => x0 + (t - 1) / 3 * (x1 - x0 - 20) + 10, Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0), line = css("--line");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "shift consistency" + (evals.length < 4 ? " (after training)" : ""));
    [0.6, 0.7, 0.8, 0.9, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    [1, 2, 3, 4].forEach(t => txt(svg, { x: X(t), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, t + " px"));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "shift of the content");
    evals.forEach((e, k) => {
      const c = css(COL[k]); let d = ""; e.cons.forEach((v, j) => { d += (j ? "L" : "M") + X(j + 1).toFixed(1) + " " + Y(v).toFixed(1); });
      const a = { d, fill: "none", stroke: c, "stroke-width": 2 }; if (DASH[k]) a["stroke-dasharray"] = DASH[k]; svgEl("path", a, svg);
      e.cons.forEach((v, j) => svgEl("circle", { cx: X(j + 1), cy: Y(v), r: 3, fill: c }, svg));
    });
  }
  function flipView() {
    const box = $("#dlFlip");
    if (phase !== "done" || !flips.length) { box.hidden = true; return; }
    box.hidden = false;
    const f = flips[flipI % flips.length], s = R.test[f.i];
    [0, 1].forEach(t => { const v = L.view(s, t, 0), a = new Float32Array(v.length); for (let i = 0; i < v.length; i++) a[i] = Math.max(0, Math.min(1, (v[i] + 0.5) / 1.6)); paintGray($("#dlImg" + t), a, L.S); });
    $("#dlFlipTbl").innerHTML = `<thead><tr><th>Model</th>${[0, 1, 2, 3, 4].map(t => `<th class="num">${t} px</th>`).join("")}</tr></thead><tbody>` +
      f.preds.map((p, k) => `<tr><td>${NAMES[k]}</td>${p.map((v, t) => `<td class="num${t && v !== p[0] ? " dl-chg" : ""}">${GLYPH[v]}</td>`).join("")}</tr>`).join("") + `</tbody>`;
    $("#dlFlipCap").textContent = `Example ${flipI % flips.length + 1} of ${flips.length} · true class ${GLYPH[s.y]} · test image ${f.i + 1}`;
  }
  function status() {
    $("#dlStatus").textContent = phase === "train" ? `training: step ${step} of ${L.CFG.steps}` : phase === "eval" ? `evaluating ${R.test.length} test images, each at 9 positions` : phase === "done" ? `done in ${(ms / 1000).toFixed(1)} s` : step ? `paused at step ${step}` : "not trained yet";
  }
  function render() {
    lossChart(); consChart(); flipView();
    $("#dlLeg").innerHTML = NAMES.map((n, k) => `<span class="rs-key"><i style="border-top:2px ${DASH[k] ? "dashed" : "solid"} ${css(COL[k])}"></i>${n}</span>`).join("");
    status();
    const tb = $("#dlTbl");
    tb.innerHTML = `<thead><tr><th>Downsampling</th><th class="num">Test accuracy</th><th class="num">1 px</th><th class="num">2 px</th><th class="num">3 px</th><th class="num">4 px</th></tr></thead><tbody>` +
      NAMES.map((n, k) => { const e = evals[k]; return `<tr><td><span class="dl-sw" style="background:${css(COL[k])}"></span>${n}</td>` + (e ? `<td class="num">${pct(e.acc)}</td>${e.cons.map(v => `<td class="num">${pct(v)}</td>`).join("")}` : `<td class="num">–</td><td class="num">–</td><td class="num">–</td><td class="num">–</td><td class="num">–</td>`) + `</tr>`; }).join("") + `</tbody>`;
  }
  function init() {
    $("#dlRun").addEventListener("click", () => { if (phase !== "train" && phase !== "eval") run(); });
    $("#dlSeed").addEventListener("click", () => { seed = seed % 99 + 1; reset(); run(); });
    $("#dlNext").addEventListener("click", () => { flipI++; flipView(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Four things pooling does", "Cuts resolution (later layers cheaper), multiplies the jump (receptive fields grow faster), tolerates moves inside the window, discards exact position. No parameters, one channel at a time."],
  ["Gradient of max pooling", "1 to the argmax of each window, 0 to the rest (a subgradient; ties go to one index). Indices are stored in the forward pass. Overlapping windows add up."],
  ["GeM pooling", "(mean of xᵖ)^(1/p). p = 1 average, p = 2 L2, p → ∞ max. Gradient (1/n)(xᵢ/y)^(p−1). Learned p near 3 in retrieval (2.92 on a fine-tuned VGG)."],
  ["When does max beat average? (Boureau et al.)", "When a feature is much rarer in one class than the other, over a range of pool sizes; then max saturates. Rates differing by a small factor: average wins. Average's separability grows like √P."],
  ["Global average pooling", "One number per channel. Equivariant features + global average = invariant output. Replaced dense heads (VGG fc6: 102.8 M weights), takes any input size, makes CAM possible."],
  ["Is a CNN translation invariant?", "Only approximately. Local pooling gives tolerance; global pooling gives invariance; strides keep exact equivariance only for multiples of the total stride (32); aliasing makes 1-px shifts flip about 6% of ImageNet predictions."],
  ["Subsampling in the frequency domain", "y[n] = x[2n]: Y(ω) = ½[X(ω/2) + X(ω/2 − π)]. Content above π/2 (period under 4 samples) folds onto low frequencies."],
  ["MaxBlurPool and ConvBlurPool (Zhang 2019)", "MaxPool → Max(stride 1) → Blur → Subsample. Strided conv → Conv(stride 1) → ReLU → Blur → Subsample. Filters Rect-2, Tri-3, Bin-5."],
  ["Zhang's ResNet-50 numbers", "Top-1 76.16% → 77.04%, consistency 89.20% → 91.31% with Bin-5. Both go up."],
  ["Adaptive polyphase sampling (APS)", "Keep the subsampling phase with the largest norm instead of always the even one. Exactly invariant to circular shifts (100% consistency with circular padding); with zero padding and real shifts, better but not exact."],
  ["Pooling or strided convolution?", "All-CNN (2014): a learned stride-2 conv replaces pooling at no loss. Strided convs are the default inside backbones; pooling survives in stems, global heads and RoI pooling. Neither is anti-aliased by default."],
  ["Shift consistency", "Share of images whose prediction is unchanged under a small shift of the same image. Report it next to accuracy; a saw-tooth over shift size (peaks at multiples of the stride) is the signature of aliasing."],
  ["Padding and position", "Zero padding marks the border, so CNNs can learn absolute position (a one-layer net tells top-left from bottom-right). Circular or full convolution removes the cue."]
];

/* ================= quiz ================= */
const QS = [
  { id: "size", type: "numeric", diff: 1,
    stem: "<p>AlexNet applies 3×3 max pooling with stride 2 (no padding) to a 55×55 feature map. What is the output size (one side)?</p>",
    answer: 27, tol: 0, unit: "cells",
    mistakes: { 26: "⌊(55 − 3)/2⌋ + 1 = 27: you dropped the + 1.", 28: "That would be ⌈55/2⌉, as with 'same' padding.", 53: "That is stride 1." },
    explain: "⌊(55 − 3)/2⌋ + 1 = 26 + 1 = 27. The same output-size formula as a convolution." },
  { id: "maxgrad", type: "single", diff: 1,
    stem: "<p>During backprop through a max pooling layer, where does the upstream gradient of an output go?</p>",
    options: [
      ["Split equally among all inputs in the window", "That is average pooling."],
      ["Entirely to the input that was the maximum; the others get zero", "Correct. Frameworks store the argmax indices in the forward pass."],
      ["To every input, weighted by its value", "That resembles L2 pooling's gradient, not max pooling's."],
      ["Nowhere: pooling layers have no gradient", "They have no parameters, but gradients still flow through them to earlier layers."]
    ], correct: [1],
    explain: "This sparse routing is one reason max pooling trains features to be sparse and peaky." },
  { id: "shape", type: "code", diff: 1,
    stem: "<p>What is the shape of <code>y</code>?</p><pre><code>x = torch.randn(8, 64, 56, 56)\ny = F.max_pool2d(x, kernel_size=2)</code></pre>",
    options: [
      ["(8, 64, 28, 28)", "Correct. Stride defaults to the kernel size; channels are untouched."],
      ["(8, 32, 56, 56)", "Pooling never changes the number of channels."],
      ["(8, 64, 55, 55)", "That would be stride 1."],
      ["(8, 16, 28, 28)", "Channels stay at 64."]
    ], correct: [0],
    explain: "Pooling acts on each channel independently." },
  { id: "gapcode", type: "code", diff: 1,
    stem: "<p><code>x</code> has shape (N, C, H, W). Which expression is global average pooling?</p>",
    options: [
      ["<code>x.mean(dim=(2, 3))</code>", "Correct: averages over H and W, giving (N, C)."],
      ["<code>x.mean(dim=1)</code>", "That averages over channels, giving (N, H, W)."],
      ["<code>x.view(N, -1).mean(1)</code>", "That averages everything into one number per image."],
      ["<code>F.avg_pool2d(x, 2)</code>", "That is local 2×2 pooling, giving (N, C, H/2, W/2)."]
    ], correct: [0],
    explain: "nn.AdaptiveAvgPool2d(1) does the same and keeps a (N, C, 1, 1) shape." },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these milestones in chronological order, earliest first.</p>",
    items: ["Neocognitron C-cells pool and saturate", "LeNet-5's trainable subsampling", "HMAX argues for a MAX operation", "Scherer et al. and Boureau et al.: max pooling wins", "Network in Network: global average pooling", "All-CNN: strided convolutions replace pooling", "Zhang: blur before subsampling", "Adaptive polyphase sampling"],
    start: [6, 3, 0, 7, 2, 5, 1, 4],
    explain: "1980 → 1998 → 1999 → 2010 → 2013 → 2014 → 2019 → 2021." },
  { id: "gemval", type: "numeric", diff: 2,
    stem: "<p>Generalized-mean pooling with \\(p = 3\\) is applied to the window (1, 2, 3, 4). What is the output, to two decimals?</p>",
    answer: 2.92, tol: 0.01, unit: "",
    mistakes: { 2.5: "That is the average, p = 1.", 4: "That is the maximum, the limit p → ∞.", 2.74: "That is p = 2, the root mean square: √((1 + 4 + 9 + 16)/4).", 25: "That is the mean of the cubes; take its cube root." },
    explain: "Mean of the cubes: (1 + 8 + 27 + 64)/4 = 25. Cube root: 25^(1/3) ≈ 2.92, between the average 2.5 and the maximum 4." },
  { id: "gapparams", type: "numeric", diff: 2,
    stem: "<p>VGG-16's last convolutional block outputs a 7×7×512 map, which is flattened and fed to a dense layer with 4,096 units. How many weights (without biases) does that layer have, in millions?</p>",
    answer: 102.76, tol: 0.05, unit: "million",
    mistakes: { 25.09: "That would be a direct connection to 1,000 classes (7·7·512·1,000).", 2.1: "That is a 512 × 4,096 layer after global average pooling.", 16.78: "That is the next layer, 4,096 × 4,096." },
    explain: "7 × 7 × 512 = 25,088 inputs × 4,096 outputs = 102,760,448 weights. A GAP head has none in the pooling, and a ResNet-50's linear layer after GAP has about 2 million." },
  { id: "props", type: "multi", diff: 2,
    stem: "<p>Which statements about pooling layers are true? Select all that apply.</p>",
    options: [
      ["They have no learnable parameters (in the standard max/average form).", "True."],
      ["With stride greater than 1 they reduce spatial resolution.", "True."],
      ["They increase the receptive field of later layers.", "True: they multiply the jump."],
      ["They make the whole network exactly invariant to translations.", "False. Tolerance is local; striding even breaks exact equivariance."],
      ["Average pooling equals a convolution with fixed weights 1/k² followed by subsampling.", "True."]
    ], correct: [0, 1, 2, 4],
    explain: "The false statement is the one interviewers listen for." },
  { id: "azulay2", type: "single", diff: 2,
    stem: "<p>Azulay and Weiss found that a one-pixel shift changed ResNet-50's top-1 prediction for about 6% of random crops of ImageNet images, but for about 20% of small images placed on a black canvas. What is the best reading of the difference?</p>",
    options: [
      ["The black canvas adds zero padding, which is the only cause of shift sensitivity.", "Padding plays a part, but the canvas images also lack the texture context of typical crops; and sensitivity exists on natural crops too."],
      ["Invariance learned from augmentation holds mainly for images like the training images; atypical images expose the architecture's aliasing.", "Correct. That is the authors' argument: augmentation teaches invariance near the training distribution, while subsampling without filtering remains everywhere."],
      ["Small images are classified with lower accuracy, so the number is meaningless.", "Lower confidence does raise flip rates, but it does not make the measurement meaningless; it is exactly the deployment risk."],
      ["Black backgrounds make max pooling saturate.", "Max pooling saturation is not the mechanism discussed."]
    ], correct: [1],
    explain: "They also found that adding Bin-5 anti-aliasing helped little in the black-canvas setting: a one-pixel shift still changed about 15% of predictions at an atypical size." },
  { id: "blurpool", type: "single", diff: 2,
    stem: "<p>In Zhang's anti-aliased max pooling, what is the order of operations?</p>",
    options: [
      ["Blur → max pool with stride 2", "Blurring first would weaken the features before the max; the paper blurs after the dense max."],
      ["Max with stride 1 → blur → subsample with stride 2", "Correct. The dense max is computed first, then low-pass filtered before subsampling."],
      ["Max pool stride 2 → blur", "Blurring after subsampling is too late; the aliasing has already happened."],
      ["Subsample → max → blur", "Subsampling first aliases immediately."]
    ], correct: [1],
    explain: "The same recipe applies to strided convolutions: conv (stride 1) → ReLU → blur → subsample." },
  { id: "sparse", type: "single", diff: 3,
    stem: "<p>In Boureau, Ponce and LeCun's model, a binary feature fires independently at each of P positions with probability α<sub>A</sub> in class A and α<sub>B</sub> in class B. In which case does max pooling separate the classes better than average pooling?</p>",
    options: [
      ["α<sub>A</sub> = 0.01, α<sub>B</sub> = 0.005, P = 64", "The rates differ by a factor of 2: average pooling wins at every P (ψ 0.24 against 0.21 at P = 64)."],
      ["α<sub>A</sub> = 0.01, α<sub>B</sub> = 0.0001, P = 64", "Correct. The feature is 100 times rarer in class B; max wins (ψ 0.81 against 0.72), and keeps winning up to P = 1,024."],
      ["α<sub>A</sub> = 0.5, α<sub>B</sub> = 0.005, P = 1,024", "With a common feature and a huge pool, max saturates: almost every pool contains a firing in both classes. Average wins by far."],
      ["Any case with P = 1", "With one position, max and average are the same number."]
    ], correct: [1],
    explain: "Max pooling suits features that are very rare in one class, over a range of pool sizes; average pooling's separability grows like √P and wins when rates differ by a small factor." },
  { id: "bin5", type: "numeric", diff: 3,
    stem: "<p>Zhang's Bin-5 filter is [1, 4, 6, 4, 1]/16. What is the magnitude of its frequency response at \\(\\omega = \\pi/2\\), the new Nyquist limit after subsampling by 2?</p>",
    answer: 0.25, tol: 0.005, unit: "",
    mistakes: { 0.5: "That is Tri-3, [1, 2, 1]/4, whose response is cos²(ω/2).", 0.71: "That is the 2-tap box (average pooling), cos(ω/2).", 0: "The response is zero at π, not at π/2." },
    explain: "[1, 4, 6, 4, 1]/16 is the box [1, 1]/2 convolved with itself four times, so its response is cos⁴(ω/2) = (cos π/4)⁴ = 0.25." },
  { id: "aps", type: "multi", diff: 3,
    stem: "<p>Which statements about adaptive polyphase sampling (APS) are true? Select all that apply.</p>",
    options: [
      ["It keeps the subsampling phase with the largest norm instead of always the even one.", "True: four candidates per stride-2 layer in 2D."],
      ["With circular padding, a network built with it and a global average at the end is exactly invariant to circular shifts.", "True: a circular shift only permutes and moves the phases, and the norm-based choice picks the same content."],
      ["It stays exactly invariant when the camera moves and new content enters at the edge.", "False. The phases are then not a permutation of the old ones; with zero padding and random-crop shifts the paper reports 95–96% consistency on CIFAR-10, not 100%."],
      ["It needs a learned filter in front of every subsampling.", "False. APS has no parameters; it can be combined with Zhang's fixed blur."],
      ["Ties between phase norms can break the exactness.", "True. The paper traces the few non-identical ImageNet predictions with blur added to such ties."]
    ], correct: [0, 1, 4],
    explain: "APS makes the sampling grid follow the data. The guarantee assumes circular shifts, circular padding and no ties." },
  { id: "sawtooth", type: "single", diff: 3,
    stem: "<p>A CNN with total stride 4 is tested for shift consistency. Moving the content by 1, 2, 3 and 4 pixels gives 72%, 82%, 70% and 88%. What is the most likely explanation, and the fix?</p>",
    options: [
      ["The model is overfitted; add dropout.", "Overfitting does not produce a pattern that depends on the parity of the shift."],
      ["The downsampling layers alias: exact equivariance holds only for shifts that are multiples of the stride. Add a low-pass filter before each subsampling (or polyphase sampling).", "Correct. The saw-tooth, highest at 4 and higher at 2 than at 1 and 3, is the signature of sampling without filtering. After a fix, consistency should fall smoothly with the shift."],
      ["Borders: new content enters at the edge.", "Border effects grow with the shift size, smoothly; they cannot make 4 px better than 1 px."],
      ["The test set is too small.", "Noise would not produce this regular pattern; with a few hundred images the differences are far beyond it."]
    ], correct: [1],
    explain: "The lab's strided network shows this shape in every seed; the blurred one declines smoothly." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "invariant2", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "\"Max pooling makes CNNs translation invariant.\" Is that right? Give a precise answer.",
    model: `<p>Partly, and only approximately. Three words need separating.</p>
<ul>
<li><b>Tolerance, from local pooling.</b> A max over a k×k window does not change while the maximum stays inside the window. Once a feature crosses a window boundary, the pooled map changes.</li>
<li><b>Equivariance, from convolutions, broken by stride.</b> A stride-1 convolution is exactly equivariant. A layer with stride s is equivariant only to shifts that are multiples of s; a backbone with total stride 32 only to multiples of 32. Other shifts sample a different phase of the dense response.</li>
<li><b>Invariance, from the global average.</b> Equivariant features plus global average pooling give an invariant output, exactly for circular shifts with stride 1.</li>
<li><b>Why outputs actually change: aliasing.</b> ReLU and max create fine detail; subsampling without a low-pass filter folds it into phase-dependent patterns. Azulay and Weiss: a one-pixel shift changes ResNet-50's top-1 for about 6% of natural crops and about 20% of small images on a black canvas. Zhang: consistency 89% for a standard ResNet-50.</li>
<li><b>Other leaks:</b> borders and zero padding, which give absolute position cues.</li>
<li><b>Where practical invariance comes from:</b> global pooling and augmentation, and augmentation works mainly for images like the training data.</li>
</ul>
<p>Fixes: blur before subsampling (MaxBlurPool, ConvBlurPool), adaptive polyphase sampling (exact for circular shifts), and measuring consistency under small shifts next to accuracy. For detection and segmentation we want equivariance, not invariance, and pooling's loss of position is a cost.</p>`,
    must: ["Distinguishes local tolerance from global invariance", "Explains that stride breaks equivariance except for multiples of the stride", "Names aliasing or the measured one-pixel sensitivity"],
    nice: ["Global average pooling as the source of invariance", "Zero padding as a position leak", "Blur before subsampling or polyphase sampling as fixes"],
    senior: ["Quantifies total stride and the measured flip rates", "Relates to task needs: invariance for classification, equivariance for dense prediction"],
    flags: ["Says yes, pooling makes CNNs invariant", "Confuses invariance and equivariance"],
    follow: ["How would you measure shift consistency of a model?", "Why does a dense max create high frequencies?", "Does data augmentation make a model invariant or only accurate on shifted data?"] },
  { id: "aliasmath2", code: "M", label: "Derivation", diff: 3,
    prompt: "Explain aliasing in a stride-2 CNN layer with the subsampling formula, show what happens to a period-2 pattern, and derive why a low-pass filter before subsampling helps. Which filter does average pooling correspond to, and how good is it?",
    model: `<p>For \\(y[n] = x[2n]\\), the DTFT is \\(Y(e^{j\\omega}) = \\tfrac12\\big[X(e^{j\\omega/2}) + X(e^{j(\\omega/2-\\pi)})\\big]\\): the stretched input spectrum plus a copy shifted by \\(\\pi\\). Input energy above \\(\\pi/2\\) (periods shorter than 4 samples) lands on frequencies below the new Nyquist limit and cannot be told apart from real low-frequency content.</p>
<p><b>Period-2 pattern:</b> \\(x[n] = \\tfrac12(1 + \\cos(\\pi(n - t)))\\). Subsampling gives \\(x[2n] = \\tfrac12(1 + \\cos(\\pi t))\\): a constant, 1 for even \\(t\\), 0 for odd. A one-pixel shift flips the whole output.</p>
<p><b>Fix:</b> filter first, so that little is left above \\(\\pi/2\\). Binomial filters have responses that are powers of \\(\\cos(\\omega/2)\\): the 2-tap box [1, 1]/2, which is average pooling, gives \\(\\cos(\\omega/2)\\), 0.71 at \\(\\pi/2\\); Tri-3 gives \\(\\cos^2\\), 0.5; Bin-5 \\(\\cos^4\\), 0.25. All are zero at \\(\\pi\\), so the period-2 alias disappears; larger filters also suppress the band just above \\(\\pi/2\\), at the cost of blurring below it. Average pooling is therefore a weak anti-aliasing filter.</p>
<p><b>Max pooling</b> is a dense max followed by subsampling; the max is nonlinear and creates high frequencies, so Zhang puts the blur between: Max(stride 1) → Blur → Subsample. For strided convolutions: Conv(stride 1) → ReLU → Blur → Subsample, which costs four times that convolution's multiply-adds. On ImageNet, ResNet-50 consistency went from 89.2% to 91.3% and top-1 from 76.2% to 77.0% with Bin-5.</p>`,
    must: ["States the subsampling spectrum formula or the folding idea", "Works the period-2 example", "Low-pass filter before subsampling as the fix"],
    nice: ["Frequency responses of box, Tri-3 and Bin-5", "Correct operation order for MaxBlurPool"],
    senior: ["Quantifies the compute cost for strided convolutions", "Quotes the measured effect on consistency and accuracy"],
    flags: ["Blurs after subsampling", "Claims average pooling is a perfect anti-aliasing filter"],
    follow: ["Why does a dense max create content above π/2?", "How big should the blur kernel be, and what does a bigger one cost?", "Does a ViT's patchify step alias?"] },
  { id: "choose2", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare max pooling, average pooling, strided convolution and blur-then-subsample for downsampling inside a CNN. Where would you use each?",
    model: `<ul>
<li><b>Max pooling:</b> no parameters, keeps the strongest response, suits sparse features (Boureau: when a feature is much rarer in one class). Gradient only to winners. Aliases, and is biased upwards on fine texture. Today: the 3×3, stride-2 pool in a ResNet stem.</li>
<li><b>Average pooling:</b> no parameters, a weak low-pass filter by itself, smooth gradient; dilutes sparse evidence. Today: DenseNet transitions, ResNet-D shortcut paths, global heads.</li>
<li><b>Strided convolution:</b> learns the downsampling, one layer instead of two; aliases unless its kernel happens to be low-pass, and shows parity-dependent outputs. All-CNN showed it can replace pooling at no loss. The default inside backbones.</li>
<li><b>Blur then subsample:</b> MaxBlurPool or ConvBlurPool. More shift-consistent, often slightly more accurate (ResNet-50 +0.9 points top-1, +2.1 consistency); costs compute where a strided convolution must run at stride 1.</li>
</ul>
<p><b>Choosing:</b> backbone stages → strided convolutions, with blur where stability matters (video, medical, crops passed to a second model). Stem → max pool, ideally MaxBlurPool, or a patchify convolution. Head → global average pooling; GeM or attention pooling for retrieval and small objects. Dense prediction → downsample less and keep high-resolution paths. Always measure: in a small controlled comparison like this lesson's lab, blur then max beat max pooling in accuracy and consistency in every seed, and the strided network was worst.</p>`,
    must: ["Correct strengths and weaknesses of each", "Strided convolution as the modern default inside backbones", "A concrete placement recommendation"],
    nice: ["Sparse-feature argument for max", "All four alias except where a low-pass filter is added", "Cost of blurring a strided convolution"],
    senior: ["Task-dependent choices (dense prediction, retrieval, video stability)", "Insists on paired, multi-seed measurement before claiming small gains"],
    flags: ["Says one choice is always best", "Thinks pooling changes the number of channels"],
    follow: ["Why might average pooling be preferred in a shortcut path?", "How would you downsample in a segmentation encoder?", "What would you expect if you removed all pooling from VGG?"] },
  { id: "flicker", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A shelf-monitoring product runs a ResNet-50 classifier on crops from a fixed store camera at 10 frames per second. Customers report that a product's label flickers between two classes several times a second although nothing moves. Validation accuracy is 94%. How do you investigate and fix it?",
    model: `<p><b>Hypothesis.</b> The camera or the detector's boxes jitter by a pixel or two between frames, so the classifier sees slightly shifted crops. A ResNet-50 downsamples by 32 with unfiltered strides and max pooling, so one-pixel shifts can change its answer, most often on low-margin images, exactly the ambiguous pairs that flicker.</p>
<p><b>Confirm offline.</b></p>
<ul>
<li>Take recorded frames for flickering products; measure box jitter between frames.</li>
<li>Take still crops and shift them by 1 to 8 pixels; measure consistency (share of unchanged predictions) and the change in top probability. Plot consistency against shift: a saw-tooth with peaks at multiples of the stride points at aliasing.</li>
<li>Check margins: flicker should concentrate where the top two classes are close. If it does, calibration and class confusion matter as much as architecture.</li>
<li>Rule out other causes: auto-exposure changes, compression artefacts, and resizing without antialiasing in preprocessing (lesson 0.1).</li>
</ul>
<p><b>Fixes, cheapest first.</b> Stabilize the input: smooth boxes over time or crop with margin and snap to a grid. Smooth the output: average probabilities over a few frames or track the object and vote. Improve the model: train with shift and crop augmentation that matches the jitter; switch to an anti-aliased backbone (MaxBlurPool and ConvBlurPool), which raised ResNet-50 consistency from 89.2% to 91.3% on ImageNet with no accuracy loss; consider polyphase sampling if exactness matters. Add consistency under shifts to the acceptance tests so a model update cannot bring the flicker back.</p>`,
    must: ["Links flicker to small input shifts and aliasing in strided layers", "Proposes an offline consistency measurement under controlled shifts", "Gives at least one model fix and one system fix"],
    nice: ["Margin analysis: flicker concentrates on low-confidence images", "Temporal smoothing or tracking", "Checks preprocessing resize antialiasing"],
    senior: ["Adds consistency to acceptance tests", "Weighs cost: anti-aliased backbone versus temporal smoothing latency"],
    flags: ["Only proposes retraining with more data", "Ignores the measurement and jumps to a new architecture"],
    follow: ["How would you set the number of frames to average without adding visible delay?", "Your anti-aliased model is 1% less accurate on one class. Ship or not?", "How would you test a detector, not a classifier, for this?"] },
  { id: "retrieval", code: "S", label: "System design", diff: 3,
    prompt: "A product-matching system embeds catalog images with a ResNet-50 and global average pooling, then finds nearest neighbors. It confuses products that differ only by a small logo or label. How would you change the pooling and the system?",
    model: `<p><b>Diagnosis.</b> GAP averages over all 7×7 positions, so a logo covering one or two cells contributes little; at stride 32 a small logo may barely register at all.</p>
<p><b>Pooling changes:</b></p>
<ul>
<li><b>GeM pooling</b> with learned p (start at 3): emphasizes strong local responses without being as brittle as global max. A standard, cheap fix in retrieval.</li>
<li><b>Regional pooling</b> (R-MAC style): max-pool several regions at multiple scales, normalize and aggregate. Captures small distinctive regions.</li>
<li><b>Attention pooling</b>: learn per-position weights so distinctive regions dominate.</li>
</ul>
<p><b>Resolution:</b> run the backbone at higher input resolution (e.g. 448 instead of 224) or use features from an earlier stage with stride 16, so the logo spans more cells.</p>
<p><b>Training:</b> fine-tune with a metric-learning loss (ArcFace or contrastive, Module 8) using hard negatives that differ only by logo or label. That is where most of the gain usually comes from.</p>
<p><b>Two-stage system:</b> retrieve top-100 with the global embedding, then re-rank with local feature matching (keypoint matching or a cross-attention verifier) that compares details explicitly.</p>
<p><b>Evaluation:</b> build a test set of near-duplicate pairs; track recall@k on hard pairs separately from overall recall, and latency/memory of the index for each embedding change.</p>`,
    must: ["Explains why GAP dilutes small regions", "Proposes GeM / regional / attention pooling", "Mentions resolution or earlier features"],
    nice: ["Metric learning with hard negatives", "Re-ranking with local features"],
    senior: ["Dedicated hard-pair evaluation set", "Index size/latency trade-offs"],
    flags: ["Only proposes a bigger backbone", "Ignores evaluation"],
    follow: ["How would you pick p for GeM?", "What does re-ranking cost at query time?", "The catalog has 50 M items. What changes?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l02",
  setup() {
    Pool.init(); Sparse.init(); Alias.init(); Moire.init(); Lab.init();
    Course.onTheme(() => { Sparse.render(); Alias.render(); Moire.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
