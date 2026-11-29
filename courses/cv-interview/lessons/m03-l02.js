/* Lesson 3.2 · GoogLeNet / Inception */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
// course.css sets `svg.diag text { fill; font-size }`; this helper moves fill and font-size into inline style.
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];

/* ================= Inception module builder ================= */
const Inc = (function () {
  // H, Cin, n1, r3, n3, r5, n5, pp
  const PRE = [[28, 192, 64, 96, 128, 16, 32, 32], [28, 256, 128, 128, 192, 32, 96, 64], [14, 480, 192, 96, 208, 16, 48, 64], [7, 832, 384, 192, 384, 48, 128, 128]];
  const NAMES = ["3a", "3b", "4a", "5b"];
  const SL = [["n1", "1×1", 0, 512, 16], ["r3", "3×3 reduce", 16, 256, 16], ["n3", "3×3", 16, 512, 16], ["r5", "5×5 reduce", 8, 128, 8], ["n5", "5×5", 8, 256, 8], ["pp", "pool proj", 8, 256, 8]];
  let pre = 0, H = 28, Cin = 192;
  const v = (k) => +$("#ic_" + k).value;
  function cost(naive) {
    const n1 = v("n1"), r3 = v("r3"), n3 = v("n3"), r5 = v("r5"), n5 = v("n5"), pp = v("pp");
    const b = naive
      ? [[["1×1", Cin * n1, n1]], [["3×3", 9 * Cin * n3, n3]], [["5×5", 25 * Cin * n5, n5]], [["3×3 max pool", 0, Cin]]]
      : [[["1×1", Cin * n1, n1]], [["1×1 reduce", Cin * r3, r3], ["3×3", 9 * r3 * n3, n3]], [["1×1 reduce", Cin * r5, r5], ["5×5", 25 * r5 * n5, n5]], [["3×3 max pool", 0, Cin], ["1×1 proj", Cin * pp, pp]]];
    const W = b.flat().reduce((a, x) => a + x[1], 0);
    const out = b.reduce((a, br) => a + br[br.length - 1][2], 0);
    return { b, W, M: W * H * H, out };
  }
  function render() {
    SL.forEach(([k]) => { $("#ic_" + k + "Out").textContent = v(k); });
    const naive = $("#icNaive").checked;
    ["r3", "r5", "pp"].forEach(k => { $("#ic_" + k).disabled = naive; });
    const C = cost(naive), other = cost(!naive);
    const svg = $("#svgInc"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), sunk = css("--sunk");
    const box = (x, y, w, h, t1, t2, color) => {
      svgEl("rect", { x: x - w / 2, y, width: w, height: h, rx: 6, fill: sunk, stroke: color, "stroke-width": 1.5 }, svg);
      const a = svgEl("text", { x, y: y + 17, "text-anchor": "middle", class: "ic-t" }, svg); a.textContent = t1;
      const b = svgEl("text", { x, y: y + 32, "text-anchor": "middle" }, svg); b.textContent = t2;
    };
    box(340, 8, 170, 40, "input", `${H}×${H}×${Cin}`, line);
    const xs = [95, 255, 425, 585];
    C.b.forEach((br, i) => {
      const yTop = br.length === 1 ? 110 : 72;
      svgEl("line", { x1: 340, y1: 48, x2: xs[i], y2: yTop, stroke: line, "stroke-width": 1.2 }, svg);
      br.forEach(([name, w, ch], j) => {
        const y = yTop + j * 76;
        if (j > 0) svgEl("line", { x1: xs[i], y1: y - 36, x2: xs[i], y2: y, stroke: line, "stroke-width": 1.2 }, svg);
        box(xs[i], y, 140, 40, name === "3×3 max pool" ? name : `${name}, ${ch}`, w ? `${big(w * H * H)} MACs` : `passes ${ch} ch`, name.includes("reduce") || name.includes("proj") ? hot : acc);
      });
      svgEl("line", { x1: xs[i], y1: yTop + (br.length - 1) * 76 + 40, x2: 340, y2: 246, stroke: line, "stroke-width": 1.2 }, svg);
    });
    box(340, 246, 220, 40, "concatenate", `${H}×${H}×${C.out}`, css("--ink"));
    const naiveC = naive ? C : other, redC = naive ? other : C;
    $("#icRes").innerHTML = [
      ["Output channels", String(C.out), naive ? `vs ${redC.out} with reductions` : `vs ${naiveC.out} naive`],
      ["Weights", comma(C.W), naive ? "no reductions" : "with 1×1 reductions"],
      ["MACs per image", big(C.M), `at ${H}×${H}`],
      ["Naive / reduced cost", (naiveC.M / redC.M).toFixed(1) + "×", `${big(naiveC.M)} vs ${big(redC.M)} MACs`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function setPreset(i) {
    pre = i; const p = PRE[i]; H = p[0]; Cin = p[1];
    SL.forEach(([k], j) => { $("#ic_" + k).value = p[2 + j]; });
    render();
  }
  function init() {
    $("#icSliders").innerHTML = SL.map(([k, lab, lo, hi, st]) => `<div class="ctl"><label for="ic_${k}">${lab}: <output id="ic_${k}Out"></output></label><input type="range" id="ic_${k}" min="${lo}" max="${hi}" step="${st}"></div>`).join("");
    SL.forEach(([k]) => $("#ic_" + k).addEventListener("input", render));
    $("#icNaive").addEventListener("change", render);
    segInit("icPre", 0, setPreset);
    setPreset(0);
  }
  return { init, render };
})();

/* ================= factorization ================= */
const Fac = (function () {
  let n = 7;
  function render() {
    const C = +$("#faC").value, H = +$("#faH").value;
    $("#faCOut").textContent = C; $("#faHOut").textContent = H;
    const opts = [
      [`one ${n}×${n}`, n * n, 1],
      [n === 3 ? "one 3×3 (no smaller stack)" : `${(n - 1) / 2} × 3×3`, n === 3 ? 9 : 9 * (n - 1) / 2, n === 3 ? 1 : (n - 1) / 2],
      [`1×${n} then ${n}×1`, 2 * n, 2]
    ];
    const svg = $("#svgFac"); svg.innerHTML = "";
    const x0 = 170, W = 250, mx = n * n;
    opts.forEach(([lab, w, layers], i) => {
      const y = 22 + i * 62;
      const t = svgEl("text", { x: 8, y: y + 14, class: "ic-t" }, svg); t.textContent = lab;
      const s = svgEl("text", { x: 8, y: y + 30 }, svg); s.textContent = `${layers} layer${layers > 1 ? "s" : ""} · ${layers} ReLU${layers > 1 ? "s" : ""}`;
      svgEl("rect", { x: x0, y, width: Math.max(2, W * w / mx), height: 22, rx: 4, fill: i === 0 ? css("--muted") : css("--accent") }, svg);
      const v = svgEl("text", { x: x0 + W * w / mx + 8, y: y + 15 }, svg);
      v.textContent = `${w} weights/pair · ${big(w * C * C * H * H)} MACs` + (i ? ` · −${(100 * (1 - w / mx)).toFixed(0)}%` : "");
    });
    $("#faInfo").innerHTML = `Same ${n}×${n} receptive field in all three. At ${H}×${H} with ${C} channels: full kernel <b>${big(mx * C * C * H * H)}</b> MACs, 3×3 stack <b>${big(opts[1][1] * C * C * H * H)}</b>, asymmetric pair <b>${big(2 * n * C * C * H * H)}</b>. Inception-v3 uses the asymmetric 1×7/7×1 pair on its 17×17 grid.`;
  }
  function init() {
    segInit("faN", n, x => { n = x; render(); });
    $("#faC").addEventListener("input", render); $("#faH").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= 1×n then n×1, step by step ================= */
const Fs = (function () {
  const N = 7; // input size; valid convolutions: 7×7 → 7×5 → 5×5
  const X = (function () { // toy image: dark top, bright bottom, a little seeded noise (integers 0..9)
    const r = mulberry32(11), a = [];
    for (let i = 0; i < N; i++) { a.push([]); for (let j = 0; j < N; j++) a[i].push(Math.min(9, Math.max(0, (i >= 3 ? 6 : 1) + (j >= 4 && i >= 3 ? 2 : 0) + Math.floor(r() * 3) - 1))); }
    return a;
  })();
  const PRE = [
    { name: "Sobel", u: [1, 2, 1], v: [-1, 0, 1] },
    { name: "Box blur", u: [1, 1, 1], v: [1, 1, 1] },
    { name: "Diagonal edge", K: [[0, 1, 2], [-1, 0, 1], [-2, -1, 0]] }
  ];
  let pre = 0, step = 1, R = 2, Cc = 2;
  // best rank-1 approximation of a 3×3 matrix by power iteration (deterministic start)
  function rank1(K) {
    let v = [1, 0.5, 0.25];
    for (let it = 0; it < 200; it++) {
      const w = [0, 1, 2].map(j => [0, 1, 2].reduce((a, i) => a + K[i][j] * [0, 1, 2].reduce((b, jj) => b + K[i][jj] * v[jj], 0), 0));
      const n = Math.hypot(...w); v = w.map(x => x / n);
    }
    const Kv = [0, 1, 2].map(i => [0, 1, 2].reduce((a, j) => a + K[i][j] * v[j], 0)); // = sigma * left vector
    return { col: Kv, row: v }; // K ≈ col ⊗ row
  }
  function kernels(p) {
    if (p.u) return { u: p.u, v: p.v, K: p.v.map(a => p.u.map(b => a * b)), exact: true };
    const r1 = rank1(p.K);
    return { u: r1.row, v: r1.col, K: p.K, exact: false };
  }
  function compute(pi) {
    const k = kernels(PRE[pi]);
    const mid = X.map(row => [0, 1, 2, 3, 4].map(c => k.u[0] * row[c] + k.u[1] * row[c + 1] + k.u[2] * row[c + 2]));
    const two = [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => k.v[0] * mid[r][c] + k.v[1] * mid[r + 1][c] + k.v[2] * mid[r + 2][c]));
    const dir = [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => { let s = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s += k.K[i][j] * X[r + i][c + j]; return s; }));
    let md = 0, num = 0, den = 0;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) { const d = two[r][c] - dir[r][c]; md = Math.max(md, Math.abs(d)); num += d * d; den += dir[r][c] * dir[r][c]; }
    let kn = 0, ke = 0; // kernel-level relative error of the best two-step approximation
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const a = k.v[i] * k.u[j]; ke += (a - k.K[i][j]) ** 2; kn += k.K[i][j] ** 2; }
    return { k, mid, two, dir, maxDiff: md, outErr: Math.sqrt(num / den), kerErr: Math.sqrt(ke / kn) };
  }
  const f1 = (x) => Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(1);
  const vec = (a) => "[" + a.map(f1).join(", ") + "]";
  const G = { cs: 23, y0: 42, panels: [{ x: 8, rows: 7, cols: 7 }, { x: 196, rows: 7, cols: 5 }, { x: 345, rows: 5, cols: 5 }, { x: 532, rows: 5, cols: 5 }] };
  function render() {
    const C = compute(pre), svg = $("#svgFs"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), ink = css("--ink"), muted = css("--muted"), sunk = css("--sunk"), surf = css("--surface");
    const cs = G.cs, y0 = G.y0;
    const titles = ["input x (7×7)", "after 1×3 (7×5)", "after 3×1 (5×5)", "one 3×3 kernel (5×5)"];
    const data = [X, C.mid, C.two, C.dir];
    const active = [true, step >= 1, step >= 2, step >= 3];
    // which cells to highlight in each panel: 2 = strong, 1 = light
    const hl = [new Map(), new Map(), new Map(), new Map()];
    const set = (p, r, c, lvl) => hl[p].set(r + "," + c, Math.max(lvl, hl[p].get(r + "," + c) || 0));
    if (step === 1) { set(1, R + 1, Cc, 2); for (let j = 0; j < 3; j++) set(0, R + 1, Cc + j, 2); }
    if (step === 2) { set(2, R, Cc, 2); for (let i = 0; i < 3; i++) { set(1, R + i, Cc, 2); for (let j = 0; j < 3; j++) set(0, R + i, Cc + j, 1); } }
    if (step === 3) { set(3, R, Cc, 2); set(2, R, Cc, 2); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) set(0, R + i, Cc + j, 2); }
    G.panels.forEach((P, p) => {
      txt(svg, { x: P.x, y: 16, fill: active[p] ? ink : muted, "font-size": 11.5 }, titles[p]);
      const g = svgEl("g", { opacity: active[p] ? 1 : 0.28 }, svg);
      for (let r = 0; r < P.rows; r++) for (let c = 0; c < P.cols; c++) {
        const lv = hl[p].get(r + "," + c) || 0, x = P.x + c * cs, y = y0 + r * cs;
        svgEl("rect", { x, y, width: cs - 2, height: cs - 2, rx: 3, fill: lv === 2 ? (p === 0 ? acc : hot) : lv === 1 ? css("--accent-soft") : sunk, stroke: lv ? (p === 0 ? acc : hot) : line, "stroke-width": lv ? 1.2 : 0.6 }, g);
        const val = data[p][r][c], s = f1(val);
        txt(g, { x: x + (cs - 2) / 2, y: y + cs / 2 + 2.5, "text-anchor": "middle", fill: lv === 2 ? surf : ink, "font-size": s.length > 4 ? 7.5 : s.length > 3 ? 8.5 : 10 }, s);
      }
    });
    // arrows with kernel labels
    const arrow = (x1, x2, y, lab1, lab2, on) => {
      svgEl("line", { x1, y1: y, x2: x2 - 4, y2: y, stroke: on ? acc : line, "stroke-width": 1.4 }, svg);
      svgEl("path", { d: `M${x2 - 4} ${y - 4} L${x2} ${y} L${x2 - 4} ${y + 4} Z`, fill: on ? acc : line }, svg);
      txt(svg, { x: (x1 + x2) / 2, y: y - 18, "text-anchor": "middle", fill: on ? ink : muted, "font-size": 10.5 }, lab1);
      txt(svg, { x: (x1 + x2) / 2, y: y - 6, "text-anchor": "middle", fill: muted, "font-size": 9.5 }, lab2);
    };
    const yA = y0 + 7 * cs + 26;
    txt(svg, { x: G.panels[1].x, y: yA, fill: step >= 1 ? ink : muted, "font-size": 10.5 }, `1×3 kernel u = ${vec(C.k.u)} slides along each row`);
    txt(svg, { x: G.panels[2].x, y: yA + 16, fill: step >= 2 ? ink : muted, "font-size": 10.5 }, `3×1 kernel v = ${vec(C.k.v)} slides down each column`);
    const Kt = C.k.K.map(r => r.map(f1).join(" ")).join(" | ");
    txt(svg, { x: G.panels[3].x - 8, y: y0 + 5 * cs + 22, fill: step >= 3 ? ink : muted, "font-size": 10 }, "3×3 kernel (rows):");
    txt(svg, { x: G.panels[3].x - 8, y: y0 + 5 * cs + 36, fill: step >= 3 ? ink : muted, "font-size": 10 }, Kt);
    // readout of the arithmetic for the selected pixel
    const m = C.mid, x = X, k = C.k;
    let info;
    if (step === 1) info = `<b>Step 1.</b> The 1×3 kernel runs over the whole input first, row by row. Highlighted: after-1×3 value at row ${R + 2}, column ${Cc + 1} = ${f1(k.u[0])}·${x[R + 1][Cc]} + ${f1(k.u[1])}·${x[R + 1][Cc + 1]} + ${f1(k.u[2])}·${x[R + 1][Cc + 2]} = <b>${f1(m[R + 1][Cc])}</b>. Each value sees 3 neighbors in one row.`;
    else if (step === 2) info = `<b>Step 2.</b> The 3×1 kernel then runs down the columns of the step-1 result. Output (${R + 1}, ${Cc + 1}) = ${f1(k.v[0])}·${f1(m[R][Cc])} + ${f1(k.v[1])}·${f1(m[R + 1][Cc])} + ${f1(k.v[2])}·${f1(m[R + 2][Cc])} = <b>${f1(C.two[R][Cc])}</b>. Each of those 3 values saw 3 pixels of its row, so the output depends on a 3×3 block of the input (light blue).`;
    else info = C.k.exact
      ? `<b>Step 3.</b> One 3×3 convolution with kernel K = v·uᵀ (K[i][j] = v[i]·u[j]) gives <b>${f1(C.dir[R][Cc])}</b> at (${R + 1}, ${Cc + 1}), the same as the two steps; the largest difference over all 25 outputs is <b>${f1(C.maxDiff)}</b>. Two 3-weight passes reproduce this 9-weight kernel exactly because its rows are all multiples of one row: it has rank 1.`
      : `<b>Step 3.</b> This kernel's rows are not multiples of one row (rank 2), so no 1×3 + 3×1 pair can reproduce it. The two-step result uses the best possible pair (the rank-1 part of K), and it is wrong: at (${R + 1}, ${Cc + 1}) it gives <b>${f1(C.two[R][Cc])}</b> instead of <b>${f1(C.dir[R][Cc])}</b>; the kernel error is <b>${Math.round(100 * C.kerErr)}%</b>. A real layer fixes this with more intermediate channels: two such pairs added together would represent it exactly.`;
    $("#fsInfo").innerHTML = info;
    $("#fsRes").innerHTML = resCells([
      ["Weights", "6 vs 9", "1×3 + 3×1 vs one 3×3"],
      ["Kernel rank", C.k.exact ? "1" : "2", C.k.exact ? "rows are multiples of u" : "not separable"],
      ["Max |two-step − 3×3|", f1(C.maxDiff), "over all 25 outputs"],
      ["Selected output", `(${R + 1}, ${Cc + 1})`, "click a cell in the last two grids"]
    ]);
    return C;
  }
  function init() {
    segInit("fsK", 0, v => { pre = v; render(); });
    segInit("fsS", 1, v => { step = v; render(); });
    $("#svgFs").addEventListener("click", e => {
      const p = svgPt($("#svgFs"), e);
      [2, 3].forEach(i => { const P = G.panels[i], c = Math.floor((p.x - P.x) / G.cs), r = Math.floor((p.y - G.y0) / G.cs); if (c >= 0 && c < 5 && r >= 0 && r < 5) { R = r; Cc = c; } });
      render();
    });
    render();
  }
  return { init, render, compute };
})();

/* ================= a teacher trained with and without label smoothing ================= */
const Lt = (function () {
  // Toy data: 2-D "image features" for three classes; husky and wolf overlap a little, car is far away.
  const K = 3, H = 16, E = 2, NPC = 40, STEPS = 2000, NAMES = ["husky", "wolf", "car"];
  const D = (function () {
    const r = mulberry32(7), g = gaussFrom(r), X = [], Y = [];
    const C = [[-1.0, 0.0], [-0.1, 0.75], [1.7, -0.5]];
    for (let k = 0; k < K; k++) for (let i = 0; i < NPC; i++) { X.push([C[k][0] + 0.38 * g(), C[k][1] + 0.38 * g()]); Y.push(k); }
    return { X, Y };
  })();
  const th = (a) => { const q = Math.exp(-2 * Math.abs(a)), t = (1 - q) / (1 + q); return a < 0 ? -t : t; }; // tanh from exp only
  function initP(seed) {
    const r = mulberry32(seed), g = gaussFrom(r), m = (a, b, s) => Array.from({ length: a }, () => Array.from({ length: b }, () => s * g()));
    return { W1: m(H, 2, 1.0), b1: new Array(H).fill(0), W2: m(E, H, 1 / Math.sqrt(H)), b2: new Array(E).fill(0), W3: m(K, E, 0.7), b3: new Array(K).fill(0) };
  }
  function fwd(P, x) {
    const h = P.W1.map((w, i) => th(w[0] * x[0] + w[1] * x[1] + P.b1[i]));
    const e = P.W2.map((w, i) => w.reduce((a, v, j) => a + v * h[j], P.b2[i]));
    const z = P.W3.map((w, i) => w.reduce((a, v, j) => a + v * e[j], P.b3[i]));
    return { h, e, z };
  }
  const softmax = (z, T) => { const mx = Math.max(...z), ex = z.map(v => Math.exp((v - mx) / T)), s = ex.reduce((a, b) => a + b, 0); return ex.map(v => v / s); };
  // full-batch Adam on cross-entropy against (1 − eps)·one-hot + eps/K
  function train(eps) {
    const P = initP(3), keys = ["W1", "b1", "W2", "b2", "W3", "b3"], N = D.X.length;
    const zero = (a) => Array.isArray(a[0]) ? a.map(r => r.map(() => 0)) : a.map(() => 0);
    const M = {}, V = {}; keys.forEach(k => { M[k] = zero(P[k]); V[k] = zero(P[k]); });
    const lr = 0.005, B1 = 0.9, B2 = 0.999; let p1 = 1, p2 = 1;
    for (let t = 1; t <= STEPS; t++) {
      const G = {}; keys.forEach(k => G[k] = zero(P[k]));
      for (let n = 0; n < N; n++) {
        const x = D.X[n], y = D.Y[n], f = fwd(P, x), p = softmax(f.z, 1);
        const dz = p.map((pk, k) => (pk - ((k === y ? 1 - eps : 0) + eps / K)) / N);
        for (let k = 0; k < K; k++) { G.b3[k] += dz[k]; for (let j = 0; j < E; j++) G.W3[k][j] += dz[k] * f.e[j]; }
        const de = new Array(E).fill(0); for (let j = 0; j < E; j++) for (let k = 0; k < K; k++) de[j] += P.W3[k][j] * dz[k];
        const dh = new Array(H).fill(0);
        for (let j = 0; j < E; j++) { G.b2[j] += de[j]; for (let i = 0; i < H; i++) { G.W2[j][i] += de[j] * f.h[i]; dh[i] += P.W2[j][i] * de[j]; } }
        for (let i = 0; i < H; i++) { const da = dh[i] * (1 - f.h[i] * f.h[i]); G.b1[i] += da; G.W1[i][0] += da * x[0]; G.W1[i][1] += da * x[1]; }
      }
      p1 *= B1; p2 *= B2; const c1 = 1 - p1, c2 = 1 - p2; // running powers: avoids engine differences in **
      const upd = (pa, ga, ma, va) => { for (let i = 0; i < pa.length; i++) { const g = ga[i]; ma[i] = B1 * ma[i] + (1 - B1) * g; va[i] = B2 * va[i] + (1 - B2) * g * g; pa[i] -= lr * (ma[i] / c1) / (Math.sqrt(va[i] / c2) + 1e-8); } };
      keys.forEach(k => { if (Array.isArray(P[k][0])) P[k].forEach((row, i) => upd(row, G[k][i], M[k][i], V[k][i])); else upd(P[k], G[k], M[k], V[k]); });
    }
    return P;
  }
  function analyze(P, T) {
    const out = D.X.map(x => fwd(P, x));
    const acc = out.filter((o, n) => o.z.indexOf(Math.max(...o.z)) === D.Y[n]).length / out.length;
    const hus = out.filter((o, n) => D.Y[n] === 0);
    const gap = hus.reduce((a, o) => a + (o.z[1] - o.z[2]), 0) / hus.length;         // z_wolf − z_car on husky images
    const pm = [0, 1, 2].map(k => hus.reduce((a, o) => a + softmax(o.z, T)[k], 0) / hus.length); // mean teacher output at temperature T
    const means = [0, 1, 2].map(k => { const es = out.filter((o, n) => D.Y[n] === k).map(o => o.e); return [0, 1].map(d => es.reduce((a, e) => a + e[d], 0) / es.length); });
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const within = out.reduce((a, o, n) => a + dist(o.e, means[D.Y[n]]), 0) / out.length;
    const between = (dist(means[0], means[1]) + dist(means[0], means[2]) + dist(means[1], means[2])) / 3;
    return { acc, gap, pm, ratio: pm[1] / pm[2], spread: within / between, emb: out.map(o => o.e), means };
  }
  const cache = {};
  const model = (eps) => cache[eps] || (cache[eps] = train(eps));
  let eps = 0.1, T = 4, ready = false;
  function compute(e, t) { return { hard: analyze(model(0), t), ls: analyze(model(e), t) }; }
  function panel(svg, x0, title, A, cols) {
    const y0 = 34, w = 205, h = 170;
    svgEl("rect", { x: x0, y: y0, width: w, height: h, rx: 6, fill: css("--sunk") }, svg);
    txt(svg, { x: x0, y: 18, fill: css("--ink"), "font-size": 11.5 }, title);
    let xs = A.emb.map(e => e[0]), ys = A.emb.map(e => e[1]);
    const lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)];
    const s = Math.min((w - 24) / (hi[0] - lo[0] || 1), (h - 24) / (hi[1] - lo[1] || 1));
    const cx = x0 + w / 2 - s * (lo[0] + hi[0]) / 2, cy = y0 + h / 2 + s * (lo[1] + hi[1]) / 2;
    A.emb.forEach((e, n) => svgEl("circle", { cx: cx + s * e[0], cy: cy - s * e[1], r: 2.6, fill: cols[D.Y[n]], "fill-opacity": 0.75 }, svg));
  }
  function render() {
    const svg = $("#svgLt");
    if (!ready) { svg.innerHTML = ""; txt(svg, { x: 340, y: 120, "text-anchor": "middle", fill: css("--muted"), "font-size": 13 }, "training two small networks in your browser…"); return null; }
    const R = compute(eps, T); svg.innerHTML = "";
    const cols = PAL.slice(0, 3);
    panel(svg, 6, "penultimate layer, one-hot", R.hard, cols);
    panel(svg, 224, `penultimate layer, ε = ${eps}`, R.ls, cols);
    NAMES.forEach((nm, k) => { svgEl("circle", { cx: 14 + k * 70, cy: 220, r: 4, fill: cols[k] }, svg); txt(svg, { x: 22 + k * 70, y: 224, fill: css("--muted"), "font-size": 10.5 }, nm); });
    // bars: teacher's mean output on husky images, wrong classes only
    const bx = 452, by0 = 34, bh = 150, bw = 26;
    txt(svg, { x: bx, y: 18, fill: css("--ink"), "font-size": 11.5 }, `teacher on husky images, T = ${T}`);
    const mx = Math.max(R.hard.pm[1], R.hard.pm[2], R.ls.pm[1], R.ls.pm[2]) * 1.1;
    [[R.hard, "one-hot"], [R.ls, `ε = ${eps}`]].forEach(([A, lab], g) => {
      const gx = bx + 10 + g * 112;
      [1, 2].forEach((k, j) => {
        const v = A.pm[k], hh = Math.max(1, bh * v / mx), x = gx + j * (bw + 8), y = by0 + bh - hh;
        svgEl("rect", { x, y, width: bw, height: hh, rx: 3, fill: cols[k] }, svg);
        txt(svg, { x: x + bw / 2, y: y - 4, "text-anchor": "middle", fill: css("--ink"), "font-size": 9.5 }, v < 0.001 ? v.toExponential(0) : v.toFixed(3));
        txt(svg, { x: x + bw / 2, y: by0 + bh + 13, "text-anchor": "middle", fill: css("--muted"), "font-size": 9.5 }, NAMES[k]);
      });
      txt(svg, { x: gx + bw + 4, y: by0 + bh + 28, "text-anchor": "middle", fill: css("--ink"), "font-size": 10.5 }, lab);
    });
    const r1 = (v) => v >= 1000 ? v.toExponential(1) : v >= 10 ? v.toFixed(0) : v.toFixed(2);
    $("#ltRes").innerHTML = resCells([
      ["z_wolf − z_car", `${R.hard.gap.toFixed(1)} → ${R.ls.gap.toFixed(2)}`, "husky points, one-hot → smoothed"],
      ["P(wolf) / P(car)", `${r1(R.hard.ratio)} → ${r1(R.ls.ratio)}`, `at T = ${T}: what a student sees`],
      ["Cluster spread", `${R.hard.spread.toFixed(2)} → ${R.ls.spread.toFixed(2)}`, "within-class / between-class distance"],
      ["Training accuracy", `${Math.round(100 * R.hard.acc)}% / ${Math.round(100 * R.ls.acc)}%`, "both classify well"]
    ]);
    return R;
  }
  function init() {
    segInit("ltE", eps, v => { eps = v; if (!cache[v]) { ready = false; render(); setTimeout(() => { model(v); ready = true; render(); }, 30); } else render(); });
    segInit("ltT", T, v => { T = v; render(); });
    render();
    setTimeout(() => { model(0); model(eps); ready = true; render(); }, 30);
  }
  return { init, render, compute };
})();

/* ================= label smoothing ================= */
const LS = (function () {
  let K = 1000;
  function loss(g, eps) {
    const qy = 1 - eps + eps / K, logZ = Math.log(Math.exp(g) + K - 1);
    return -(qy * (g - logZ)) - (1 - qy) * (0 - logZ);
  }
  function render() {
    const eps = +$("#lsE").value; $("#lsEOut").textContent = eps.toFixed(2);
    const svg = $("#svgLs"); svg.innerHTML = "";
    const x0 = 50, x1 = 660, y0 = 14, y1 = 196, G = 16, Ymax = Math.log(K) * 1.02;
    const X = g => x0 + g / G * (x1 - x0), Y = l => y1 - Math.min(Ymax, l) / Ymax * (y1 - y0);
    for (let g = 0; g <= G; g += 2) { svgEl("line", { x1: X(g), y1: y0, x2: X(g), y2: y1, stroke: css("--line"), "stroke-width": 0.5 }, svg); const t = svgEl("text", { x: X(g), y: y1 + 15, "text-anchor": "middle" }, svg); t.textContent = g; }
    [0, Math.log(K) / 2, Math.log(K)].forEach(l => { svgEl("line", { x1: x0, y1: Y(l), x2: x1, y2: Y(l), stroke: css("--line"), "stroke-width": 0.5 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(l) + 4, "text-anchor": "end" }, svg); t.textContent = l.toFixed(1); });
    const xl = svgEl("text", { x: x1, y: y1 + 32, "text-anchor": "end" }, svg); xl.textContent = "logit gap g (correct class vs others)";
    const yl = svgEl("text", { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, svg); yl.textContent = "loss";
    const path = (eps2, col, w, dash) => {
      let d = ""; for (let i = 0; i <= 200; i++) { const g = i / 200 * G; d += (i ? "L" : "M") + X(g).toFixed(1) + " " + Y(loss(g, eps2)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash || "" }, svg);
    };
    path(0, css("--muted"), 1.5, "5 4");
    if (eps > 0) path(eps, css("--accent"), 2.2);
    const qy = 1 - eps + eps / K;
    let info;
    if (eps > 0) {
      const gs = Math.log(1 + K * (1 - eps) / eps), Lm = loss(gs, eps);
      if (gs <= G) {
        svgEl("line", { x1: X(gs), y1: y0, x2: X(gs), y2: y1, stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg);
        svgEl("circle", { cx: X(gs), cy: Y(Lm), r: 4.5, fill: css("--hot") }, svg);
        const t = svgEl("text", { x: X(gs) - 6, y: y0 + 44, "text-anchor": "end", class: "ic-t" }, svg); t.textContent = `g* = ${gs.toFixed(2)}`;
      }
      info = `targets: correct <b>${qy.toFixed(4)}</b>, each other class <b>${(eps / K).toExponential(1)}</b> · optimal gap <b>g* = ln(1 + K(1−ε)/ε) = ${gs.toFixed(2)}</b> · at g* the model predicts p<sub>y</sub> = ${qy.toFixed(4)} and the loss equals the entropy of the targets, <b>${Lm.toFixed(3)}</b> · gradient on the correct logit beyond g*: positive, pulling g back down`;
    } else info = `ε = 0: one-hot targets. The loss keeps falling as the gap grows (at g = 16 it is ${loss(16, 0).toExponential(1)}), so training keeps enlarging logits and weights: no finite optimum.`;
    [["ε = 0 (one-hot)", css("--muted")], [`ε = ${eps.toFixed(2)}`, css("--accent")]].forEach(([lab, c], k) => {
      svgEl("rect", { x: x1 - 250 + k * 140, y: y0 + 4, width: 14, height: 4, fill: c }, svg);
      const t = svgEl("text", { x: x1 - 230 + k * 140, y: y0 + 10 }, svg); t.textContent = lab;
    });
    $("#lsInfo").innerHTML = info;
  }
  function init() {
    segInit("lsK", K, x => { K = x; render(); });
    $("#lsE").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

const CARDS = [
  ["1×1 convolution", "A dense layer applied at every pixel: mixes channels, not positions. Cost H·W·Cin·Cout. Used for reduction, projection and cheap nonlinearity (with a ReLU after it; two linear 1×1s collapse into one)."],
  ["Bottleneck saving", "Direct k×k: k²·C·C' per position. With 1×1 reduction to r: C·r + k²·r·C'. 3a's 5×5 branch: 153,600 → 15,872 (9.7×)."],
  ["Inception module", "Parallel 1×1, 1×1→3×3, 1×1→5×5, 3×3 pool→1×1 branches, concatenated on channels. All keep the spatial size."],
  ["inception(3a)", "28×28×192 in; 64 + 128 + 32 + 32 = 256 out; ≈ 163 K weights, ≈ 128 M MACs. Naive: 416 out, ≈ 303 M MACs."],
  ["GoogLeNet in numbers", "22 weight layers, 9 Inception modules, ≈ 6.6 M params, ≈ 1.5 G multiply-adds. ILSVRC 2014: 6.67% top-5 (7 models, 144 crops). GAP head: ≈ 1 M weights vs AlexNet's ≈ 59 M in dense layers."],
  ["Auxiliary classifiers", "Heads after 4a and 4d, loss weight 0.3, removed at test time. Later found to act as regularizers, not to speed up training."],
  ["Factorization (v3)", "5×5 → two 3×3 (−28%). n×n → 1×n, then n×1 on its output (2n vs n²; −33% for 3×3, −71% for 7×7). Used on 12–20 px grids (1×7/7×1 at 17×17)."],
  ["What 1×n + n×1 can represent", "One channel, linear: exactly the rank-1 kernels K = v·uᵀ (Sobel yes, diagonal edge no). Many channels: sums of rank-1 terms; stacked weight matrix has rank ≤ C_mid. With ReLU between: a 2-layer network, not a kernel."],
  ["Inception-v3", "21.2% top-1, 5.6% top-5 single crop; ≈ 5 G multiply-adds, < 25 M params. Adds BN, RMSProp, label smoothing, BN-aux."],
  ["Label smoothing", "q' = (1−ε)·one-hot + ε/K; ε = 0.1, K = 1000 → 0.9001 / 0.0001. Gradient p − q'. Finite optimal gap g* = ln(1 + K(1−ε)/ε) ≈ 9.1."],
  ["Label smoothing side effects", "Targets ask all wrong classes to be equal → wrong-class similarity erased, class clusters tighten. Better calibration; worse distillation teachers, frozen-feature transfer and retrieval."],
  ["Design principles (v3)", "Avoid early bottlenecks; high-dim reps are easier locally; aggregate spatially on reduced embeddings; balance width and depth."]
];

/* ================= questions ================= */
const QS = [
  { id: "one", type: "single", diff: 1,
    stem: "<p>What does a 1×1 convolution compute?</p>",
    options: [
      ["Nothing useful: it copies its input.", "It applies a learned linear map across channels."],
      ["The same linear map from input channels to output channels at every pixel, without mixing neighboring positions", "Correct. A per-pixel dense layer."],
      ["A spatial blur", "It looks at one pixel only."],
      ["A downsampling by a factor of 2", "Only with stride 2; by default it keeps the size."]
    ], correct: [1],
    explain: "With a ReLU after it, it also adds a nonlinearity. Its main uses are changing the number of channels and cheap feature mixing." },
  { id: "p11", type: "numeric", diff: 1,
    stem: "<p>How many weights does a 1×1 convolution from 256 to 64 channels have (no bias)?</p>",
    answer: 16384, tol: 0, unit: "weights",
    mistakes: { 147456: "That is a 3×3 kernel (9 · 256 · 64).", 320: "Every output channel connects to all 256 inputs: 256 · 64.", 16448: "That includes 64 biases; the question asks without bias." },
    explain: "256 · 64 = 16,384." },
  { id: "bneck", type: "numeric", diff: 2,
    stem: "<p>A branch maps 192 channels to 32 with a 5×5 convolution, preceded by a 1×1 reduction to 16 channels. How many MACs per output position does the branch need?</p>",
    answer: 15872, tol: 0, unit: "MACs",
    mistakes: { 153600: "That is the direct 5×5 convolution from 192 channels, without the reduction.", 12800: "Add the 1×1 reduction: 192 · 16 = 3,072.", 3072: "That is only the 1×1 reduction; add the 5×5: 25 · 16 · 32." },
    explain: "192 · 16 + 25 · 16 · 32 = 3,072 + 12,800 = 15,872, about 9.7× less than 153,600." },
  { id: "out3a", type: "numeric", diff: 1,
    stem: "<p>inception(3a) has 64 (1×1), 128 (3×3), 32 (5×5) and 32 (pool projection) output channels. How many channels does it output?</p>",
    answer: 256, tol: 0, unit: "channels",
    mistakes: { 416: "That is the naive module, where pooling passes all 192 input channels through.", 368: "The 3×3 reduce (96) and 5×5 reduce (16) layers are internal; only the last layer of each branch is concatenated." },
    explain: "64 + 128 + 32 + 32 = 256." },
  { id: "proj", type: "single", diff: 2,
    stem: "<p>Why does the pooling branch of an Inception module end with a 1×1 projection?</p>",
    options: [
      ["Max pooling cannot be concatenated with convolutions otherwise.", "It can, as long as spatial sizes match."],
      ["Without it, the branch outputs all input channels, so the module's width (and the next module's cost) grows with every module.", "Correct."],
      ["To add a nonlinearity after pooling", "A side effect, not the reason."],
      ["To reduce the spatial size", "Stride-1 pooling and 1×1 conv keep the size."]
    ], correct: [1],
    explain: "The projection fixes the branch's output width, keeping the network's channel count under control." },
  { id: "aux", type: "single", diff: 2,
    stem: "<p>What did the Inception-v3 paper conclude about GoogLeNet's auxiliary classifiers?</p>",
    options: [
      ["They are essential for fast early training.", "They found no speed-up early in training."],
      ["They mainly act as regularizers; removing the lower one did not hurt.", "Correct. A batch-normalized auxiliary head gave +0.4% top-1."],
      ["They should be kept at inference time.", "They are always removed at inference."],
      ["They harm final accuracy.", "With them the network reached a slightly higher plateau."]
    ], correct: [1],
    explain: "The original motivation (injecting gradient against vanishing) was largely solved by BatchNorm and residual connections." },
  { id: "asym", type: "numeric", diff: 2,
    stem: "<p>Replacing a 7×7 convolution with a 1×7 followed by a 7×1 (same channels throughout) reduces the weights by what percentage? Round to the nearest percent.</p>",
    answer: 71, tol: 1, unit: "%",
    mistakes: { 29: "That is the fraction kept (14/49). The question asks for the reduction.", 51: "Each factor has 7 weights per channel pair: 14 in total, not 24." },
    explain: "49 → 14 weights per channel pair: a 71% reduction." },
  { id: "rank", type: "single", diff: 3,
    stem: "<p>A single-channel layer applies a 1×3 convolution with filter u, then a 3×1 convolution with filter v to its output, with no nonlinearity in between. Which 3×3 kernels can this pair represent exactly?</p>",
    options: [
      ["Any 3×3 kernel, because the output sees a 3×3 window", "The window is the same, but the 9 weights are built from only 6 numbers."],
      ["Exactly the kernels K = v·uᵀ, whose rows are all multiples of one row (rank 1), such as Sobel or a box blur", "Correct. Expanding the two sums gives K[i][j] = v[i]·u[j]."],
      ["Only symmetric kernels", "Sobel is a rank-1 kernel that is not symmetric."],
      ["Only kernels with a zero center", "A box blur has a nonzero center and is rank 1."]
    ], correct: [1],
    explain: "A diagonal edge kernel such as [[0,1,2],[−1,0,1],[−2,−1,0]] has rank 2: the best 1×3 + 3×1 pair has a 71% error. With several intermediate channels the effective kernels become sums of rank-1 terms, so real layers are less restricted." },
  { id: "lsq", type: "numeric", diff: 1,
    stem: "<p>With label smoothing ε = 0.1 and K = 1000 classes (uniform smoothing as in Inception-v3), what is the target probability for the correct class? Four decimals.</p>",
    answer: 0.9001, tol: 0.00005, unit: "",
    mistakes: { 0.9: "Uniform smoothing also gives the correct class its share ε/K: 0.9 + 0.0001.", 0.0001: "That is the target for each wrong class." },
    explain: "(1 − ε) + ε/K = 0.9 + 0.0001 = 0.9001." },
  { id: "gstar", type: "numeric", diff: 3,
    stem: "<p>K = 10 classes, ε = 0.1. The correct class has logit g and all others 0. At what gap g does the label-smoothed loss reach its minimum? Two decimals.</p>",
    answer: 4.51, tol: 0.02, unit: "",
    mistakes: { 2.2: "ln 9 ignores the K factor: g* = ln(1 + K(1 − ε)/ε) = ln 91.", 2.3: "Check the formula g* = ln(1 + K(1 − ε)/ε) = ln(1 + 90)." },
    explain: "g* = ln(1 + 10 · 0.9 / 0.1) = ln 91 ≈ 4.51. At that gap, p_y = 0.91, which is the smoothed target." },
  { id: "distill", type: "single", diff: 3,
    stem: "<p>A team trains a teacher with label smoothing for better accuracy, then distills a student from its soft outputs. The student is worse than one distilled from an unsmoothed teacher. What explains this?</p>",
    options: [
      ["Distillation does not work with soft targets.", "Distillation is built on soft targets."],
      ["Label smoothing erases information in the teacher's logits about which wrong classes are similar, which is what distillation transfers.", "Correct (Müller, Kornblith & Hinton, 2019)."],
      ["The teacher was overconfident.", "Smoothing makes it less confident, not more."],
      ["The student needs label smoothing too.", "That does not restore the lost similarity information."]
    ], correct: [1],
    explain: "One-hot loss only cares about the total wrong-class probability, so the split between wrong classes is free to reflect similarity. The smoothed target gives every wrong class the same ε/K, so the loss actively equalizes them and tightens class clusters." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>How does this loss differ from PyTorch's <code>F.cross_entropy(logits, y, label_smoothing=eps)</code>?</p><pre>def smooth_ce(logits, y, eps=0.1):\n    K = logits.size(1)\n    q = torch.full_like(logits, eps / (K - 1))\n    q.scatter_(1, y[:, None], 1 - eps)\n    return -(q * logits.log_softmax(1)).sum(1).mean()</pre>",
    options: [
      ["It is identical.", "The target distribution differs slightly."],
      ["It gives the correct class exactly 1 − ε and spreads ε over the K − 1 wrong classes; PyTorch (like Inception-v3) mixes with the uniform distribution, giving 1 − ε + ε/K and ε/K.", "Correct. Both are valid variants; for large K the difference is tiny."],
      ["It is wrong because the targets do not sum to 1.", "They sum to (1 − ε) + (K − 1) · ε/(K − 1) = 1."],
      ["It applies softmax twice.", "log_softmax is applied once."]
    ], correct: [1],
    explain: "Know which variant your framework uses when comparing numbers across papers." },
  { id: "v3", type: "multi", diff: 2,
    stem: "<p>Which changes are part of Inception-v3 (relative to GoogLeNet)? Select all that apply.</p>",
    options: [
      ["Factorized 7×7 convolutions (1×7, 7×1)", "Correct."],
      ["Label smoothing", "Correct."],
      ["Residual connections", "Those came in Inception-v4 / Inception-ResNet (2016)."],
      ["Batch-normalized auxiliary classifier", "Correct."],
      ["RMSProp optimizer", "Correct."]
    ], correct: [0, 1, 3, 4],
    explain: "Inception-v3 = the v2 architecture plus RMSProp, label smoothing, factorized 7×7 and BN in the auxiliary head." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Network in Network: 1×1 convs and global average pooling", "GoogLeNet wins ILSVRC", "Batch normalization introduced with BN-Inception", "Inception-v3 with label smoothing", "Xception: depthwise separable Inception"],
    start: [3, 0, 4, 2, 1],
    explain: "2013 → 2014 → early 2015 → late 2015 → 2016." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "onex", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "What is a 1×1 convolution, and what is it used for? Give at least three uses with examples.",
    model: `<p>A 1×1 convolution applies the same \\(C_{out}\\times C_{in}\\) matrix to the channel vector at every pixel: a dense layer shared across positions. It mixes channels, not space. Cost: \\(H W C_{in} C_{out}\\).</p>
<ul>
<li><b>Dimension reduction before expensive convolutions:</b> Inception's reduce layers (192 → 16 before a 5×5 cuts that branch's cost ~10×) and ResNet's bottleneck blocks (256 → 64 → 3×3 → 256).</li>
<li><b>Projection / matching channels:</b> the projection shortcut in ResNet when dimensions change; Inception's pooling-branch projection; adapting channel counts between backbone and neck in detectors (FPN lateral connections).</li>
<li><b>Cheap nonlinearity / feature mixing:</b> Network in Network's mlpconv layers; VGG configuration C.</li>
<li><b>Pointwise half of depthwise separable convolutions</b> (MobileNet, Xception): the depthwise conv handles space, the 1×1 handles channels.</li>
<li><b>Per-pixel classifiers:</b> the final layer of segmentation networks and dense prediction heads; dense layers converted to 1×1 convolutions in fully convolutional networks.</li>
</ul>
<p>Caveat: reducing to too few channels creates a representational bottleneck; the reduction width is a capacity choice.</p>`,
    must: ["Per-pixel linear map across channels", "Dimension reduction with a cost example", "At least one other use (projection, separable convs, per-pixel heads)"],
    nice: ["FPN or ResNet examples", "Cost formula"],
    senior: ["Representational bottleneck caveat", "Connection to dense layers in FCNs"],
    flags: ["Says a 1×1 conv does nothing", "Confuses it with pooling"],
    follow: ["Is a 1×1 conv the same as a dense layer on the flattened feature map?", "How would you choose the reduction width?", "Why are 1×1 convs often memory-bound on GPUs?"] },
  { id: "cost4a", code: "M", label: "Derivation", diff: 2,
    prompt: "inception(4a) takes a 14×14×480 input; its branches are 1×1: 192; 3×3 reduce 96 → 3×3: 208; 5×5 reduce 16 → 5×5: 48; pool projection: 64. Compute its output shape, weights and MACs, and compare with the naive module.",
    model: `<p><b>Output:</b> \\(192 + 208 + 48 + 64 = 512\\) channels at 14×14.</p>
<p><b>Weights</b> (no biases): \\(480\\cdot192 = 92{,}160\\); \\(480\\cdot96 = 46{,}080\\); \\(9\\cdot96\\cdot208 = 179{,}712\\); \\(480\\cdot16 = 7{,}680\\); \\(25\\cdot16\\cdot48 = 19{,}200\\); \\(480\\cdot64 = 30{,}720\\). Total \\(375{,}552\\).</p>
<p><b>MACs:</b> \\(375{,}552 \\times 14^2 = 375{,}552 \\times 196 \\approx 73.6\\) M.</p>
<p><b>Naive module:</b> \\(480\\cdot192 + 9\\cdot480\\cdot208 + 25\\cdot480\\cdot48 = 92{,}160 + 898{,}560 + 576{,}000 = 1{,}566{,}720\\) weights, ≈ 307 M MACs (4.2× more), and \\(192 + 208 + 48 + 480 = 928\\) output channels, so the next module would also be far more expensive.</p>
<p><b>Observation:</b> with reductions, the 3×3 branch dominates (~48% of the weights). The cheapest lever to cut cost further would be factorizing that 3×3 or narrowing its reduction.</p>`,
    must: ["Output 14×14×512", "Weights ≈ 376 K and MACs ≈ 74 M (or method clearly correct)", "Naive comparison with growth of channels"],
    nice: ["Identifies the dominant branch", "Notes pooling has no weights"],
    senior: ["Discusses where further savings would come from", "Notes MACs vs latency for concatenation-heavy modules"],
    flags: ["Forgets the 14² positions", "Adds reduction channels to the output"],
    follow: ["How much would factorizing the 3×3 into 1×3 + 3×1 save here?", "What does the memory traffic of the concatenation cost?", "How would you pick branch widths today?"] },
  { id: "vgggoog", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the design philosophies of VGG and GoogLeNet, both from 2014. Why did VGG get used more in the following years even though GoogLeNet was more accurate and cheaper?",
    model: `<p><b>VGG:</b> one rule repeated (3×3 conv, 2×2 pool, double channels), depth as the only variable, dense head. 138 M parameters, 15.5 G MACs, 7.3% top-5 (ensemble).</p>
<p><b>GoogLeNet:</b> designed to a 1.5 G multiply-add budget; multi-branch Inception modules with 1×1 bottlenecks; global average pooling head; auxiliary classifiers. ≈ 6.6 M parameters, 1.5 G MACs, 6.67% top-5 (ensemble).</p>
<p><b>Why VGG spread more:</b></p>
<ul>
<li>Simplicity: easy to implement, modify (more or fewer layers) and reason about; GoogLeNet had dozens of hand-tuned widths and auxiliary heads.</li>
<li>Feature extraction: VGG's plain stages give clean multi-resolution feature maps that worked well for transfer, detection (Faster R-CNN, SSD) and perceptual losses.</li>
<li>Tooling: VGG weights were released early in Caffe's model zoo and were easy to port.</li>
<li>GPU efficiency: VGG's regular large convolutions run efficiently; GoogLeNet's many small branches have lower utilization than its MAC count suggests.</li>
</ul>
<p><b>What lasted from each:</b> from VGG, 3×3 stacks and stage-wise channel doubling; from GoogLeNet, 1×1 bottlenecks, global average pooling, designing to a compute budget and multi-branch ideas (ResNeXt, later NAS cells). ResNet combined them in 2015.</p>`,
    must: ["Uniform depth (VGG) vs multi-branch with bottlenecks (GoogLeNet)", "Cost comparison with rough numbers", "At least two reasons for VGG's adoption"],
    nice: ["Feature extraction and transfer use", "What each contributed to later designs"],
    senior: ["MACs vs GPU efficiency", "Maintainability as a real-world criterion"],
    flags: ["Claims VGG was more accurate", "Ignores cost entirely"],
    follow: ["Which ideas did ResNet take from each?", "Would you choose GoogLeNet for a 2014-era mobile app?", "Why did NAS-designed cells look like Inception modules?"] },
  { id: "lsdebug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your product classifier is retrained with label smoothing (ε = 0.1). Top-1 accuracy improves slightly, but the similar-product search that uses the model's penultimate-layer embeddings gets noticeably worse. Explain and propose fixes.",
    model: `<p><b>Explanation.</b> Label smoothing changes the geometry of the penultimate layer. Its target gives every wrong class the same probability ε/K, and the loss is strictly lower when the wrong classes are equal, so the network learns to remove differences between them. Since each logit is a dot product of the penultimate feature with a class template, giving every example of a class the same logit pattern means mapping all of them to nearly the same point: a tight cluster at the same distance from all other class templates (Müller, Kornblith &amp; Hinton, 2019). Within-class variation (color, style, sub-type) and the information about which classes are similar are suppressed. Classification only needs the cluster identity, so accuracy holds or improves; retrieval of similar products needs exactly the information that was removed.</p>
<p><b>Confirm:</b> compare retrieval metrics (recall@k) for embeddings from both models; measure within-class variance and inter-class distance; visualize a few classes with t-SNE/UMAP; check whether nearest neighbors collapse to arbitrary members of the same class.</p>
<p><b>Fixes:</b></p>
<ul>
<li>Keep two models or two heads: smoothing for the classifier, a separate embedding head trained with a metric-learning loss (contrastive, triplet, ArcFace-style) for retrieval (lesson 8).</li>
<li>Take embeddings from an earlier layer, which is less affected.</li>
<li>Reduce ε or drop smoothing and use temperature scaling for calibration instead.</li>
<li>If distilling later, use the unsmoothed model as the teacher.</li>
</ul>`,
    must: ["Label smoothing tightens class clusters / removes within-class and similarity information", "Concrete check (retrieval metric, cluster statistics)", "A separate embedding objective or other concrete fix"],
    nice: ["Earlier-layer features", "Temperature scaling as calibration alternative"],
    senior: ["Cites Müller et al. or explains the geometry", "Mentions distillation teachers"],
    flags: ["Blames random seed without testing", "Keeps smoothing and retrains longer"],
    follow: ["Why does temperature scaling not change accuracy?", "How would you evaluate retrieval offline?", "Would mixup have the same effect?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l02",
  setup() {
    Inc.init(); Fac.init(); Fs.init(); LS.init(); Lt.init();
    Course.onTheme(() => { Inc.render(); Fac.render(); Fs.render(); LS.render(); Lt.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
