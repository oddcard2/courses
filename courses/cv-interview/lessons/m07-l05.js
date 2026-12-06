/* Lesson 7.5 · Instance segmentation */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t));
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}

/* shapes in box coordinates u, v in [0, 1): person, ring, sign on a pole */
const SHAPES = [
  (u, v) => ((u - 0.5) ** 2 + (v - 0.13) ** 2 <= 0.0121) || (u >= 0.33 && u < 0.67 && v >= 0.24 && v < 0.6) || (v >= 0.26 && v < 0.55 && ((u >= 0.18 && u < 0.33) || (u >= 0.67 && u < 0.82))) || (v >= 0.6 && ((u >= 0.36 && u < 0.48) || (u >= 0.52 && u < 0.64))),
  (u, v) => { const r2 = (u - 0.5) ** 2 + (v - 0.5) ** 2; return r2 <= 0.25 && r2 >= 0.1444; },
  (u, v) => (Math.abs(u - 0.5) < 0.02 && v >= 0.02 && v < 0.98) || (u >= 0.3 && u < 0.7 && v >= 0.06 && v < 0.26)
];
const SHAPE_NAMES = ["person", "ring", "sign on a pole"];

/* bilinear sample of an r x r grid at box coordinates (u, v), cell centres at (j + 0.5) / r.
   zeros = true: values outside the grid are 0 (pasting); false: clamped to the border (upsampling) */
function sampleGrid(G, r, u, v, zeros) {
  let x = u * r - 0.5, y = v * r - 0.5;
  if (!zeros) { x = Math.min(Math.max(x, 0), r - 1); y = Math.min(Math.max(y, 0), r - 1); }
  const x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0;
  const at = (i, j) => (i < 0 || j < 0 || i >= r || j >= r) ? 0 : G[j * r + i];
  return (1 - a) * (1 - b) * at(x0, y0) + a * (1 - b) * at(x0 + 1, y0) + (1 - a) * b * at(x0, y0 + 1) + a * b * at(x0 + 1, y0 + 1);
}

/* ================= mask resolution and alignment ================= */
const Mr = (function () {
  const OX = 7, OY = 11;
  let m = 28, align = 0, shape = 0;
  function render() {
    const S = +$("#s75mrS").value; $("#s75mrSOut").textContent = S;
    const f = SHAPES[shape], inObj = (x, y) => { const u = (x + 0.5 - OX) / S, v = (y + 0.5 - OY) / S; return u >= 0 && u < 1 && v >= 0 && v < 1 && f(u, v); };
    /* the region the features describe: exact box (RoIAlign) or the box rounded to the feature grid (RoI pooling) */
    let R = [OX, OY, OX + S, OY + S];
    if (align) { const s = align; R = R.map(v => Math.round(v / s) * s); if (R[2] <= R[0]) R[2] = R[0] + s; if (R[3] <= R[1]) R[3] = R[1] + s; }
    /* ideal head: fraction of each cell of the feature region covered by the object, on n x n sample points per cell */
    const bw = (R[2] - R[0]) / m, bh = (R[3] - R[1]) / m, F = new Float32Array(m * m), n = Math.max(4, Math.ceil(bw));
    const inC = (X, Y) => { const u = (X - OX) / S, v = (Y - OY) / S; return u >= 0 && u < 1 && v >= 0 && v < 1 && f(u, v); };
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      let c = 0;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (inC(R[0] + (j + (b + 0.5) / n) * bw, R[1] + (i + (a + 0.5) / n) * bh)) c++;
      F[i * m + j] = c / (n * n);
    }
    /* paste into the true box: sample at pixel centres, zeros outside the m x m grid, threshold 0.5 */
    const P = new Uint8Array(S * S), G = new Uint8Array(S * S); let I = 0, U = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = sampleGrid(F, m, (x + 0.5) / S, (y + 0.5) / S, true);
      const p = v >= 0.5 ? 1 : 0, g = inObj(x + OX, y + OY) ? 1 : 0; P[y * S + x] = p; G[y * S + x] = g;
      if (p && g) I++; if (p || g) U++;
    }
    let edge = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const g = G[y * S + x]; if (g && (x === 0 || y === 0 || x === S - 1 || y === S - 1 || !G[y * S + x - 1] || !G[y * S + x + 1] || !G[(y - 1) * S + x] || !G[(y + 1) * S + x])) edge++; }
    const iou = I / U, err = U - I, band = err / edge;
    const svg = $("#s75mrSvg"); svg.innerHTML = "";
    const D = 250, sc = D / (S + 40), X0 = 10, Y0 = 20;
    svgEl("rect", { x: X0, y: Y0, width: D, height: D, fill: css("--sunk") }, svg);
    const ac = rgbOf("--accent"), gc = rgbOf("--ink");
    const url = imgFrom(S, S, (x, y) => {
      const p = P[y * S + x], g = G[y * S + x];
      const e = g && (x === 0 || y === 0 || x === S - 1 || y === S - 1 || !G[y * S + x - 1] || !G[y * S + x + 1] || !G[(y - 1) * S + x] || !G[(y + 1) * S + x]);
      if (e) return [gc[0], gc[1], gc[2], 255];
      return p ? [ac[0], ac[1], ac[2], 150] : [0, 0, 0, 0];
    });
    svgEl("image", { x: X0 + OX * sc, y: Y0 + OY * sc, width: S * sc, height: S * sc, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: X0 + OX * sc, y: Y0 + OY * sc, width: S * sc, height: S * sc, fill: "none", stroke: css("--good"), "stroke-width": 1.4 }, svg);
    if (align) svgEl("rect", { x: X0 + R[0] * sc, y: Y0 + R[1] * sc, width: (R[2] - R[0]) * sc, height: (R[3] - R[1]) * sc, fill: "none", stroke: css("--hot"), "stroke-width": 1.6, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: X0, y: 14 }, "outline: object · fill: mask" + (align ? " · dashed: rounded RoI" : ""));
    const HX = 300, HS = 160;
    txt(svg, { x: HX, y: 14 }, `mask head output (${m} × ${m})`);
    const hu = imgFrom(m, m, (x, y) => { const v = F[y * m + x]; return [ac[0], ac[1], ac[2], Math.round(40 + 215 * v)]; });
    svgEl("rect", { x: HX, y: Y0, width: HS, height: HS, fill: css("--surface"), stroke: css("--line") }, svg);
    svgEl("image", { x: HX, y: Y0, width: HS, height: HS, href: hu, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    const bx = 490;
    txt(svg, { x: bx, y: 40, class: "ks-t" }, "Mask IoU");
    svgEl("rect", { x: bx, y: 50, width: 130, height: 18, fill: "none", stroke: css("--line") }, svg);
    svgEl("rect", { x: bx, y: 50, width: 130 * iou, height: 18, fill: css("--accent") }, svg);
    txt(svg, { x: bx, y: 88 }, iou.toFixed(3));
    txt(svg, { x: bx, y: 120 }, `cell: ${(S / m).toFixed(1)} px`);
    txt(svg, { x: bx, y: 140 }, `band: ${band.toFixed(2)} px`);
    if (align) txt(svg, { x: bx, y: 160 }, `RoI shift: ${R[0] - OX}, ${R[1] - OY} px`);
    $("#s75mrRes").innerHTML = resCells([
      ["Mask IoU", iou.toFixed(3), `${SHAPE_NAMES[shape]}, ${S} px box`],
      ["Cell size", `${(S / m).toFixed(1)} px`, `${m} × ${m} head over the box`],
      ["Boundary band", `${band.toFixed(2)} px`, "error pixels ÷ boundary pixels"],
      ["RoI misalignment", align ? `${R[0] - OX}, ${R[1] - OY} px` : "0 px", align ? `RoI pooling rounds to the stride-${align} grid` : "RoIAlign samples exact positions"],
      ["Error pixels", comma(err), "in the prediction or the object, not both"]
    ]);
  }
  function init() {
    segInit("s75mrM", m, v => { m = v; render(); }); segInit("s75mrA", align, v => { align = v; render(); }); segInit("s75mrH", shape, v => { shape = v; render(); });
    $("#s75mrS").addEventListener("input", render); render();
  }
  return { init, render };
})();

/* ================= PointRend subdivision ================= */
const Pr = (function () {
  const R = 224, SS = 3, cache = {};
  let shape = 0, N = 784, step = 5;
  function truth(f) {
    const T = new Uint8Array(R * R), I = new Float32Array(R * R), F = R * SS;
    for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
      T[y * R + x] = f((x + 0.5) / R, (y + 0.5) / R) ? 1 : 0;
      let s = 0; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) if (f((x * SS + i + 0.5) / F, (y * SS + j + 0.5) / F)) s++;
      I[y * R + x] = s / (SS * SS);
    }
    return { T, I };
  }
  function ideal(I, r) {
    const k = R / r, G = new Float32Array(r * r);
    for (let y = 0; y < r; y++) for (let x = 0; x < r; x++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += I[(y * k + j) * R + x * k + i]; G[y * r + x] = s / (k * k); }
    return G;
  }
  function up2(G, r) { const n = 2 * r, O = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) O[y * n + x] = sampleGrid(G, r, (x + 0.5) / n, (y + 0.5) / n, false); return O; }
  function iou(G, r, T) { let a = 0, b = 0; for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const p = sampleGrid(G, r, (x + 0.5) / R, (y + 0.5) / R, false) > 0.5 ? 1 : 0, t = T[y * R + x]; if (p && t) a++; if (p || t) b++; } return b ? a / b : 1; }
  function run(sh, n) {
    const key = sh + ":" + n; if (cache[key]) return cache[key];
    const tk = "t" + sh; if (!cache[tk]) cache[tk] = truth(SHAPES[sh]);
    const { T, I } = cache[tk];
    let r = 7, G = ideal(I, 7), total = 0;
    const levels = [{ r, G, pts: [], evals: 0, iou: iou(G, r, T) }];
    while (r < R) {
      const Gu = up2(G, r); r *= 2;
      const idx = Array.from({ length: r * r }, (_, i) => i);
      idx.sort((a, b) => Math.abs(Gu[a] - 0.5) - Math.abs(Gu[b] - 0.5) || a - b);
      const pts = idx.slice(0, Math.min(n, r * r));
      for (const p of pts) { const x = p % r, y = (p - x) / r; Gu[p] = sampleGrid(I, R, (x + 0.5) / r, (y + 0.5) / r, false); }
      total += pts.length; G = Gu;
      levels.push({ r, G, pts, evals: total, iou: iou(G, r, T) });
    }
    const res = { levels, base28: iou(ideal(I, 28), 28, T), T };
    cache[key] = res; return res;
  }
  function render() {
    const o = run(shape, N), L = o.levels[step], r = L.r;
    const cv = $("#s75prCv"), g = cv.getContext("2d"), im = g.createImageData(R, R);
    const bg = rgbOf("--surface"), ac = rgbOf("--accent"), ink = rgbOf("--ink"), hot = rgbOf("--hot");
    const k = R / r, mark = new Uint8Array(R * R);
    L.pts.forEach(p => { const x = p % r, y = (p - x) / r; const cx = Math.floor((x + 0.5) * k), cy = Math.floor((y + 0.5) * k); const h = r >= 112 ? 0 : 1; for (let dy = -h; dy <= h; dy++) for (let dx = -h; dx <= h; dx++) { const X = cx + dx, Y = cy + dy; if (X >= 0 && Y >= 0 && X < R && Y < R) mark[Y * R + X] = 1; } });
    const T = o.T;
    for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
      const v = L.G[Math.floor(y / k) * r + Math.floor(x / k)], i = 4 * (y * R + x);
      const t = T[y * R + x], e = t && (x === 0 || y === 0 || x === R - 1 || y === R - 1 || !T[y * R + x - 1] || !T[y * R + x + 1] || !T[(y - 1) * R + x] || !T[(y + 1) * R + x]);
      const c = mark[y * R + x] ? hot : e ? ink : mix(bg, ac, 0.12 + 0.75 * v);
      im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    $("#s75prCap").textContent = step ? `${r} × ${r}: ${L.pts.length} points re-predicted` : "7 × 7 coarse head";
    /* chart */
    const svg = $("#s75prSvg"); svg.innerHTML = "";
    const X0 = 44, X1 = 318, Y0 = 16, Y1 = 196, y0v = 0.5, yv = (v) => Y1 - (Math.max(v, y0v) - y0v) / (1 - y0v) * (Y1 - Y0), xs = (s) => X0 + s * (X1 - X0) / 5;
    for (let t = 0.5; t <= 1.001; t += 0.1) { svgEl("line", { x1: X0, x2: X1, y1: yv(t), y2: yv(t), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 6, y: yv(t) + 4, "text-anchor": "end", style: "font-size:11px" }, t.toFixed(1)); }
    ["7", "14", "28", "56", "112", "224"].forEach((l, s) => txt(svg, { x: xs(s), y: Y1 + 16, "text-anchor": "middle", style: "font-size:11px" }, l));
    txt(svg, { x: X0, y: 10, style: "font-size:11px" }, "mask IoU after each step (output side)");
    svgEl("line", { x1: X0, x2: X1, y1: yv(o.base28), y2: yv(o.base28), stroke: css("--muted"), "stroke-dasharray": "5 4", "stroke-width": 1.4 }, svg);
    txt(svg, { x: X1, y: yv(o.base28) + 14, "text-anchor": "end", style: "font-size:11px;fill:" + css("--muted") }, "dense 28 × 28 head");
    [49, 196, 784].forEach(n => {
      const q = run(shape, n), cur = n === N;
      const d = q.levels.map((l, s) => (s ? "L" : "M") + xs(s).toFixed(1) + "," + yv(l.iou).toFixed(1)).join("");
      svgEl("path", { d, fill: "none", stroke: css(cur ? "--accent" : "--line"), "stroke-width": cur ? 2.4 : 1.4 }, svg);
    });
    svgEl("circle", { cx: xs(step), cy: yv(L.iou), r: 5, fill: css("--hot") }, svg);
    txt(svg, { x: X1, y: Y1 - 6, "text-anchor": "end", style: "font-size:11px;fill:" + css("--muted") }, "thick: N = " + N + " · thin: other N");
    $("#s75prRes").innerHTML = resCells([
      ["IoU at this step", L.iou.toFixed(3), `${SHAPE_NAMES[shape]}, ${r} × ${r} grid`],
      ["Points evaluated so far", comma(L.evals), `${(100 * L.evals / (R * R)).toFixed(1)}% of the 50,176 pixels of a dense 224 × 224 head`],
      ["Dense 28 × 28 head", o.base28.toFixed(3), "ideal head, standard Mask R-CNN resolution"],
      ["After 5 steps (224 × 224)", o.levels[5].iou.toFixed(3), `${comma(o.levels[5].evals)} points with N = ${N}`]
    ]);
  }
  function init() {
    segInit("s75prH", shape, v => { shape = v; render(); });
    segInit("s75prN", N, v => { N = v; render(); });
    segInit("s75prL", step, v => { step = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= YOLACT prototypes ================= */
const Yp = (function () {
  const W = 64, H = 40, NAMES = ["left–right ramp", "top–bottom ramp", "person-shaped", "constant"], SHORT = ["ramp x", "ramp y", "person-like", "constant"];
  const CENTRES = [[16, 44], [23, 32]];
  /* far apart: hand-set presets; close together: best IoU with the crop on a grid of half-steps (c2 = 0), found offline */
  const PRESET = [[[-4, 0, 3, -2], [5, 0, 3, -2]], [[-4, 0, 2, -2.5], [3, 0, 2, -1.5]]];
  const inPerson = (p, x, y) => ((x - p.cx) ** 2 + (y - 9) ** 2 <= 9) || (((x - p.cx) / 6) ** 2 + ((y - 24) / 12) ** 2 <= 1);
  let inst = 0, gap = 0, coef = PRESET[0][0].slice(), protos = null, people = null, setI = () => {};
  function build() {
    people = CENTRES[gap].map(cx => ({ cx, box: [cx - 7, 5, cx + 8, 37] }));
    protos = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, xc = x + 0.5, yc = y + 0.5;
      protos[0][i] = (xc - 32) / 32; protos[1][i] = (yc - 20) / 20;
      protos[2][i] = people.some(p => ((xc - p.cx) ** 2 + (yc - 9) ** 2 <= 12.5) || (((xc - p.cx) / 6.8) ** 2 + ((yc - 24) / 13) ** 2 <= 1)) ? 1 : -1; protos[3][i] = 1;
    }
  }
  function render() {
    const crop = $("#s75ypC").checked, target = inst === 2 ? 0 : inst;
    coef.forEach((c, k) => { const el = $("#s75ypK" + k); if (el) { el.value = c; $("#s75ypK" + k + "Out").textContent = c.toFixed(1); } });
    const svg = $("#s75ypSvg"); svg.innerHTML = "";
    const ac = rgbOf("--accent"), hc = rgbOf("--hot");
    protos.forEach((P, k) => {
      const x0 = 10 + k * 168;
      txt(svg, { x: x0, y: 12, style: "font-size:10px" }, `P${k + 1} ${SHORT[k]} · c = ${coef[k].toFixed(1)}`);
      const url = imgFrom(W, H, (x, y) => { const v = P[y * W + x]; return v >= 0 ? [ac[0], ac[1], ac[2], Math.round(255 * Math.min(1, v))] : [hc[0], hc[1], hc[2], Math.round(255 * Math.min(1, -v))]; });
      svgEl("rect", { x: x0, y: 18, width: 128, height: 80, fill: css("--surface"), stroke: css("--line") }, svg);
      svgEl("image", { x: x0, y: 18, width: 128, height: 80, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    });
    const M = new Uint8Array(W * H), L = new Float32Array(W * H), b = people[target].box;
    let I = 0, U = 0, leak = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let z = 0; for (let k = 0; k < 4; k++) z += coef[k] * protos[k][i];
      L[i] = 1 / (1 + Math.exp(-z));
      const inside = x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
      const on = L[i] > 0.5 && (!crop || inside); M[i] = on ? 1 : 0;
      const g = inPerson(people[target], x + 0.5, y + 0.5);
      if (on && g) I++; if (on || g) U++;
      if (on && inPerson(people[1 - target], x + 0.5, y + 0.5)) leak++;
    }
    const MX = 10, MY = 120, C = 3.1;
    txt(svg, { x: MX, y: MY - 4 }, "sigmoid(Σ c·P), thresholded" + (crop ? ", cropped" : ""));
    const url = imgFrom(W, H, (x, y) => { const i = y * W + x; return M[i] ? [ac[0], ac[1], ac[2], 200] : [ac[0], ac[1], ac[2], Math.round(60 * L[i])]; });
    svgEl("rect", { x: MX, y: MY, width: W * C, height: H * C, fill: css("--sunk") }, svg);
    svgEl("image", { x: MX, y: MY, width: W * C, height: H * C, href: url, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    people.forEach((p, k) => {
      let d = ""; for (let a = 0; a <= 64; a++) { const t = a / 64 * 2 * Math.PI; d += (a ? "L" : "M") + (MX + (p.cx + 6 * Math.cos(t)) * C).toFixed(1) + "," + (MY + (24 + 12 * Math.sin(t)) * C).toFixed(1); }
      const st = css(k === target ? "--ink" : "--muted");
      svgEl("path", { d, fill: "none", stroke: st, "stroke-dasharray": "3 3", "stroke-width": 1.2 }, svg);
      svgEl("circle", { cx: MX + p.cx * C, cy: MY + 9 * C, r: 3 * C, fill: "none", stroke: st, "stroke-dasharray": "3 3", "stroke-width": 1.2 }, svg);
    });
    svgEl("rect", { x: MX + b[0] * C, y: MY + b[1] * C, width: (b[2] - b[0]) * C, height: (b[3] - b[1]) * C, fill: "none", stroke: css("--good"), "stroke-width": 1.8 }, svg);
    const tx = 260, side = target ? "right" : "left";
    txt(svg, { x: tx, y: MY + 14, class: "ks-t" }, `IoU with the ${side} person: ${(I / U).toFixed(3)}`);
    txt(svg, { x: tx, y: MY + 36 }, `pixels on the other person: ${leak}`);
    txt(svg, { x: tx, y: MY + 58 }, crop ? "cropping removes everything outside the box" : "no crop: the mask may cover other objects");
    txt(svg, { x: tx, y: MY + 80 }, gap ? "the boxes overlap: the crop cannot separate them" : "the boxes do not overlap");
    $("#s75ypRes").innerHTML = resCells([
      ["Coefficients", coef.map(c => c.toFixed(1)).join(", "), "for P1–P4"],
      ["Mask IoU", (I / U).toFixed(3), `against the ${side} person`],
      ["Leak onto the other person", `${leak} px`, leak ? (crop ? "inside the box: the crop cannot remove it" : "the box crop would remove what is outside the box") : "none"],
      ["Cost", "one matrix product", "all instance masks: σ(P Cᵀ)"]
    ]);
  }
  function preset() { if (inst < 2) coef = PRESET[gap][inst].slice(); }
  function init() {
    $("#s75ypSl").innerHTML = [0, 1, 2, 3].map(k => `<div class="ctl"><label for="s75ypK${k}">c${k + 1} (${NAMES[k]}): <output id="s75ypK${k}Out">0</output></label><input type="range" id="s75ypK${k}" min="-8" max="8" step="0.5" value="0"></div>`).join("");
    [0, 1, 2, 3].forEach(k => $("#s75ypK" + k).addEventListener("input", e => { coef[k] = +e.target.value; inst = 2; setI(2); render(); }));
    setI = segInit("s75ypI", inst, v => { inst = v; preset(); render(); });
    segInit("s75ypG", gap, v => { gap = v; build(); preset(); render(); });
    $("#s75ypC").addEventListener("change", render);
    build(); render();
  }
  return { init, render };
})();

/* ================= panoptic merge ================= */
const Pm = (function () {
  const W = 60, H = 40, PX = 64, Z = 4; /* one cell = 8 x 8 px; canvas zoom 4 */
  const ell = (cx, cy, rx, ry) => (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
  const or = (...fs) => (x, y) => fs.some(f => f(x, y));
  const person = (cx, cy, s) => or(ell(cx, cy, 3.6 * s, 8.5 * s), ell(cx, cy - 10.5 * s, 2.4 * s, 2.4 * s));
  const car = (dx) => or(ell(40 + dx, 30, 7.5, 3.8), rect(36 + dx, 23, 45 + dx, 28));
  const CLS = ["sky", "grass", "road", "fence", "water", "person", "car", "dog"];
  const gtStuff = (x, y) => y < 12 ? 0 : (rect(50, 19, 56, 23)(x, y) ? 3 : (y < 26 ? 1 : 2));
  const gtA = person(16, 21, 1), gtB = person(20.5, 24, 1), gtCar = car(0), gtDog = ell(7, 32, 3.6, 2.1);
  const INST = [
    { name: "person A", cls: 5, score: 0.91, f: person(16, 21, 1.06), depth: 2, col: "a" },
    { name: "person B", cls: 5, score: 0.82, f: person(20.5, 24, 1.05), depth: 1, col: "b" },
    { name: "car", cls: 6, score: 0.88, f: or(ell(40, 30, 7.9, 4.1), rect(35.5, 22.5, 45.5, 28)), depth: 1, col: "car" },
    { name: "car (duplicate)", cls: 6, score: 0.62, f: car(-3.5), depth: 1, col: "dup" },
    { name: "dog", cls: 7, score: 0.45, f: ell(7, 32, 3.8, 2.3), depth: 1, col: "dog" },
    { name: "person (shadow)", cls: 5, score: 0.42, f: ell(30, 17, 1.8, 3.6), depth: 1, col: "fp" }
  ];
  let G = null, S = null, masks = null, areaPx = 4096, byDepth = 0;
  function prepare() {
    const id = new Int16Array(W * H), seg = [];
    const add = (cls, f, name, col) => { const k = seg.length; seg.push({ cls, name, col }); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (f(x, y)) id[y * W + x] = k; };
    add(0, (x, y) => gtStuff(x, y) === 0, "sky", "sky"); add(1, (x, y) => gtStuff(x, y) === 1, "grass", "grass"); add(2, (x, y) => gtStuff(x, y) === 2, "road", "road"); add(3, (x, y) => gtStuff(x, y) === 3, "fence", "fence");
    add(5, gtA, "person A", "a"); add(5, gtB, "person B", "b"); add(6, gtCar, "car", "car"); add(7, gtDog, "dog", "dog");
    G = { id, seg };
    S = new Int8Array(W * H);
    const things = or(gtA, gtB, gtCar, gtDog);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c = gtStuff(x, y);
      if (c === 1 && ell(45, 15, 2.7, 1.5)(x, y)) c = 4;
      if (y === 11 && x % 7 === 3) c = 1;
      if (things(x, y) || (x > 0 && things(x - 1, y)) || (x < W - 1 && things(x + 1, y))) c = 8;
      S[y * W + x] = c;
    }
    masks = INST.map(o => { const m = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = o.f(x, y) ? 1 : 0; return m; });
  }
  function merge(scoreT, overlapT) {
    const out = new Int16Array(W * H).fill(-1), segs = [], log = [];
    const order = INST.map((o, i) => i).sort((a, b) => byDepth ? (INST[a].depth - INST[b].depth) || (INST[b].score - INST[a].score) : INST[b].score - INST[a].score);
    for (const i of order) {
      const o = INST[i], m = masks[i];
      if (o.score < scoreT) { log.push({ i, why: "dropped: score", frac: null }); continue; }
      let area = 0, inter = 0;
      for (let p = 0; p < W * H; p++) if (m[p]) { area++; if (out[p] >= 0) inter++; }
      const frac = inter / area;
      if (frac > overlapT) { log.push({ i, why: "dropped: overlap", frac }); continue; }
      const k = segs.length; segs.push({ cls: o.cls, name: o.name, col: o.col });
      for (let p = 0; p < W * H; p++) if (m[p] && out[p] < 0) out[p] = k;
      log.push({ i, why: "kept", frac, k });
    }
    const stuff = [];
    for (let c = 0; c <= 4; c++) {
      let area = 0; for (let p = 0; p < W * H; p++) if (S[p] === c && out[p] < 0) area++;
      if (!area) continue;
      if (area * PX < areaPx) { stuff.push({ c, area, k: -1 }); continue; }
      const k = segs.length; segs.push({ cls: c, name: CLS[c], col: CLS[c] });
      for (let p = 0; p < W * H; p++) if (S[p] === c && out[p] < 0) out[p] = k;
      stuff.push({ c, area, k });
    }
    return { out, segs, log, stuff };
  }
  function pq(Rm) {
    const ng = G.seg.length, np = Rm.segs.length;
    const inter = Array.from({ length: ng }, () => new Float64Array(np)), ga = new Float64Array(ng), pa = new Float64Array(np);
    for (let p = 0; p < W * H; p++) { const g = G.id[p], q = Rm.out[p]; ga[g]++; if (q >= 0) { pa[q]++; inter[g][q]++; } }
    const qIoU = new Array(np).fill(0), pm = new Array(np).fill(-1), gm = new Array(ng).fill(-1);
    for (let g = 0; g < ng; g++) for (let q = 0; q < np; q++) {
      if (G.seg[g].cls !== Rm.segs[q].cls || !inter[g][q]) continue;
      const iou = inter[g][q] / (ga[g] + pa[q] - inter[g][q]);
      if (iou > 0.5) { pm[q] = g; gm[g] = q; qIoU[q] = iou; }
    }
    const per = {};
    const cl = (c) => per[c] || (per[c] = { tp: 0, fp: 0, fn: 0, iou: 0 });
    Rm.segs.forEach((s, q) => { if (pm[q] >= 0) { cl(s.cls).tp++; cl(s.cls).iou += qIoU[q]; } else cl(s.cls).fp++; });
    G.seg.forEach((s, g) => { if (gm[g] < 0) cl(s.cls).fn++; });
    let all = [0, 0], th = [0, 0], st = [0, 0];
    for (const c in per) { const o = per[c], d = o.tp + 0.5 * o.fp + 0.5 * o.fn; o.pq = o.iou / d; all[0] += o.pq; all[1]++; const b = +c >= 5 ? th : st; b[0] += o.pq; b[1]++; }
    return { PQ: all[0] / all[1], th: th[0] / th[1], st: st[0] / st[1], per, qIoU, pm, gm };
  }
  function palette() {
    const s = rgbOf("--surface"), ink = rgbOf("--ink"), acc = rgbOf("--accent"), hot = rgbOf("--hot"), good = rgbOf("--good"), bad = rgbOf("--bad");
    return {
      sky: rgbOf("--accent-soft"), grass: rgbOf("--good-soft"), road: mix(s, rgbOf("--muted"), 0.35), fence: rgbOf("--hot-soft"), water: rgbOf("--bad-soft"),
      a: acc, b: hot, car: good, dup: mix(good, ink, 0.45), dog: bad, fp: mix(acc, hot, 0.5),
      other: rgbOf("--muted"), void: mix(s, ink, 0.8), surface: s, ink
    };
  }
  function paint(cv, colorAt) {
    const g = cv.getContext("2d"), im = g.createImageData(W * Z, H * Z);
    for (let y = 0; y < H * Z; y++) for (let x = 0; x < W * Z; x++) { const c = colorAt(Math.floor(x / Z), Math.floor(y / Z), x, y), i = 4 * (y * W * Z + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  function render() {
    if (!G) prepare();
    const scoreT = +$("#s75pmS").value, overlapT = +$("#s75pmO").value;
    $("#s75pmSOut").textContent = scoreT.toFixed(2); $("#s75pmOOut").textContent = overlapT.toFixed(2);
    const Rm = merge(scoreT, overlapT), Q = pq(Rm), C = palette();
    const edgeOf = (idArr, x, y) => { const v = idArr[y * W + x]; return (x > 0 && idArr[y * W + x - 1] !== v) || (y > 0 && idArr[(y - 1) * W + x] !== v); };
    paint($("#s75pmGt"), (x, y, px, py) => { const k = G.id[y * W + x]; if (edgeOf(G.id, x, y) && ((px % Z === 0 && x > 0 && G.id[y * W + x - 1] !== k) || (py % Z === 0 && y > 0 && G.id[(y - 1) * W + x] !== k))) return C.ink; return C[G.seg[k].col]; });
    paint($("#s75pmIn"), (x, y, px, py) => {
      const p = y * W + x;
      for (let i = 0; i < INST.length; i++) { const m = masks[i]; if (!m[p]) continue; const e = (x > 0 && !m[p - 1] && px % Z === 0) || (x < W - 1 && !m[p + 1] && px % Z === Z - 1) || (y > 0 && !m[p - W] && py % Z === 0) || (y < H - 1 && !m[p + W] && py % Z === Z - 1); if (e) return C[INST[i].col]; }
      const c = S[p]; if (c === 8) return ((px + py) % 6 < 2) ? C.other : C.surface; return C[CLS[c]];
    });
    paint($("#s75pmOut"), (x, y, px, py) => { const k = Rm.out[y * W + x]; if (k < 0) return C.void; if ((px % Z === 0 && x > 0 && Rm.out[y * W + x - 1] !== k) || (py % Z === 0 && y > 0 && Rm.out[(y - 1) * W + x] !== k)) return C.ink; return C[Rm.segs[k].col]; });
    const sw = (col) => { const c = C[col]; return `<span class="s75-sw" style="background:rgb(${c.join(",")})"></span>`; };
    let rows = "<thead><tr><th>Segment</th><th class=\"num\">Score</th><th class=\"num\">Already claimed</th><th>Decision</th><th class=\"num\">IoU with its match</th></tr></thead><tbody>";
    Rm.log.forEach(l => {
      const o = INST[l.i], q = l.k, m = q !== undefined && Rm.segs[q] && Q.pm[q] >= 0 ? Q.qIoU[q].toFixed(2) : (l.why === "kept" ? "no match (FP)" : "–");
      rows += `<tr><td>${sw(o.col)}${o.name}</td><td class="num">${o.score.toFixed(2)}</td><td class="num">${l.frac === null ? "–" : (100 * l.frac).toFixed(0) + "%"}</td><td>${l.why}</td><td class="num">${m}</td></tr>`;
    });
    Rm.stuff.forEach(s => { const q = s.k, m = q >= 0 ? (Q.pm[q] >= 0 ? Q.qIoU[q].toFixed(2) : "no match (FP)") : "–"; rows += `<tr><td>${sw(CLS[s.c])}${CLS[s.c]} (stuff)</td><td class="num">–</td><td class="num">${comma(s.area * PX)} px</td><td>${q >= 0 ? "kept" : "void: below area limit"}</td><td class="num">${m}</td></tr>`; });
    $("#s75pmTab").innerHTML = rows + "</tbody>";
    const fn = G.seg.filter((s, g) => Q.gm[g] < 0).map(s => s.name);
    $("#s75pmRes").innerHTML = resCells([
      ["PQ", (100 * Q.PQ).toFixed(1), `mean over ${Object.keys(Q.per).length} classes`],
      ["PQ things / stuff", `${(100 * Q.th).toFixed(1)} / ${(100 * Q.st).toFixed(1)}`, "person, car, dog / sky, grass, road, fence, water"],
      ["PQ person", (100 * Q.per[5].pq).toFixed(1), `A and B matched at IoU ${G.seg.map((s, g) => g).filter(g => G.seg[g].cls === 5 && Q.gm[g] >= 0).map(g => Q.qIoU[Q.gm[g]].toFixed(2)).join(" and ") || "–"}`],
      ["Missed ground truth", fn.length ? fn.join(", ") : "none", "false negatives"]
    ]);
  }
  function init() {
    segInit("s75pmA", areaPx, v => { areaPx = v; render(); });
    segInit("s75pmD", byDepth, v => { byDepth = v; render(); });
    $("#s75pmS").addEventListener("input", render); $("#s75pmO").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Mask R-CNN in one line", "Faster R-CNN + FPN + a parallel mask branch: RoIAlign 14 × 14 × 256 → 4 × conv 3×3 → 2× transposed conv → 1×1 conv → K × 28 × 28 sigmoid masks."],
  ["Per-class sigmoid", "BCE on the ground-truth class's channel only; classes do not compete. Softmax over classes: 24.8 vs 30.3 mask AP. Class-agnostic: 29.7."],
  ["FCN vs MLP mask head", "Fully convolutional head 33.6 vs fully connected 31.5 mask AP (R-50-FPN): it keeps the spatial layout and shares weights."],
  ["Mask target and loss", "Ground-truth mask ∩ proposal, resampled to 28 × 28 at cell centres x₀ + (j + ½)w/28; loss only on positive RoIs (IoU ≥ 0.5), averaged over cells."],
  ["Inference and pasting", "Mask head on the top 100 boxes after NMS; channel of the predicted class; bilinear paste at pixel centres with zeros outside; threshold 0.5."],
  ["RoIAlign for masks", "Mask AP 26.9 → 30.3 at stride 16 (+5.1 AP75), 23.6 → 30.9 at stride 32. The gain is from not rounding (lesson 6.3)."],
  ["Resolution limit", "Cell = S/28 px (18 px for a 512-px object). Compact shapes lose a size-independent fraction; thin parts lose ~2αS/(m t)."],
  ["PointRend", "7 × 7 coarse mask; 5 steps of 2× upsampling, re-predicting the N = 28² most uncertain points with an MLP on P2 features: 224 × 224 at 0.9 G vs 34 G MACs. +1.1 AP, +2.1 AP*."],
  ["Mask Scoring R-CNN", "MaskIoU head predicts each mask's IoU; score = s_cls × s_iou. Same masks, re-ranked: about +1.5 mask AP, +2 AP75."],
  ["YOLACT", "32 prototypes (138 × 138, P3) + 32 tanh coefficients per detection; M = σ(P Cᵀ), crop to box; 29.8 AP at 33.5 fps; Fast NMS (removed boxes still suppress)."],
  ["SOLO / SOLOv2 / CondInst", "SOLO: object's centre cell on an S × S grid owns its mask (S² channels, CoordConv). SOLOv2: dynamic 1×1 kernels on a 1/4-res mask feature, Matrix NMS. CondInst: 169-parameter mask net per instance on FCOS."],
  ["Panoptic merge (Detectron2)", "Instances by score (≥ 0.5); skip if > 50% already claimed; stuff on what is left if ≥ 4,096 px; the rest is void. Fails when score order ≠ depth order."],
  ["Panoptic-DeepLab", "Semantic branch + class-agnostic centre heatmap (σ = 8 px) + per-pixel offsets; group pixels to the nearest centre; class by majority vote. Cityscapes val PQ 63.0."]
];

/* ================= questions ================= */
const QS = [
  { id: "arch", type: "single", diff: 1,
    stem: "<p>What does Mask R-CNN add to Faster R-CNN with FPN?</p>",
    options: [
      ["A semantic segmentation network that runs before detection, whose output is split into instances by the boxes", "No. Masks are predicted per detected RoI, from RoI features, in parallel with the box head."],
      ["A small fully convolutional branch that predicts a 28 × 28 mask per class for each RoI, in parallel with the box and class branches, plus RoIAlign instead of RoI pooling", "Correct. RoIAlign 14 × 14 features → four 3 × 3 convolutions → a 2× transposed convolution → K mask channels."],
      ["A conditional random field applied to each detection's box", "No. Mask R-CNN has no CRF; the mask comes straight from the head."],
      ["A second backbone for masks", "No. Both heads share the backbone, the FPN and the RPN; the mask branch is cheap (about 13% of the time in Detectron2)."]
    ], correct: [1],
    explain: "<p>The design is deliberately minimal: one more head on the same RoI features. RoIAlign is what made the per-RoI mask accurate.</p>" },
  { id: "bin", type: "numeric", diff: 1,
    stem: "<p>Mask R-CNN predicts a 28 × 28 mask for a detection whose box is 420 pixels wide. How many image pixels wide is one mask cell when the mask is pasted back?</p>",
    answer: 15, tol: 0.05, unit: "px",
    mistakes: { 28: "That is the number of cells, not their width. Divide the box width by 28.", 30: "That would be 420/14: the 14 × 14 grid is the pooled features, the mask is 28 × 28.", 0.067: "That is 28/420, the cells per pixel, not pixels per cell." },
    explain: "<p>420 / 28 = 15 pixels per cell. Boundary detail finer than that has to come from interpolation between cells, which is why large objects get blobby edges and PointRend refines the boundary.</p>" },
  { id: "sig", type: "single", diff: 1,
    stem: "<p>Why does Mask R-CNN predict K independent sigmoid masks per RoI instead of a per-pixel softmax over the K classes?</p>",
    options: [
      ["Sigmoids are cheaper to compute than a softmax.", "The cost difference is negligible; that was not the reason."],
      ["It decouples mask and class prediction: the box branch picks the class, and the mask head only separates the object from its surroundings, with no competition between classes at each pixel.", "Correct. The ablation: 30.3 mask AP with per-class sigmoids against 24.8 with a softmax."],
      ["A softmax cannot be trained with a cross-entropy loss.", "It can; the softmax version used a multinomial cross-entropy. It simply worked worse."],
      ["To let two classes share a pixel in the final output.", "The final output uses one channel per detection (the predicted class), so this is not the reason."]
    ], correct: [1],
    explain: "<p>With a sigmoid only the ground-truth class's channel gets gradient (math M1). Even a single class-agnostic channel reached 29.7: removing the competition is what matters.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of publication, earliest first.</p>",
    items: ["SDS (segment proposals classified with CNN features)", "DeepMask (learned mask proposals)", "FCIS (inside and outside score maps)", "Mask R-CNN", "SOLOv2 and PointRend", "Mask2Former"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "<p>2014 → 2015 → 2016 (arXiv; CVPR 2017) → 2017 (arXiv March, ICCV October) → 2020 → 2021–22. The line runs from classifying given segments, to proposing masks, to sharing maps across RoIs, to per-RoI heads, to RoI-free masks, to query-based masks.</p>" },
  { id: "yolact", type: "single", diff: 1,
    stem: "<p>How does YOLACT produce an instance mask?</p>",
    options: [
      ["RoIAlign features and a small mask head per box", "That is Mask R-CNN. YOLACT has no RoI operation."],
      ["k image-wide prototype masks are combined linearly with k coefficients predicted for the detection, passed through a sigmoid and cropped to the detection's box", "Correct. All masks at once: σ(P Cᵀ), one matrix product."],
      ["By clustering per-pixel embeddings into instances", "That is a bottom-up method."],
      ["The grid cell containing the object's centre predicts a full-image mask channel", "That is SOLO."]
    ], correct: [1],
    explain: "<p>Prototypes are a shared basis (k = 32 at 138 × 138); the crop to the box separates instances that the linear combination alone does not.</p>" },
  { id: "target", type: "single", diff: 2,
    stem: "<p>During training, a positive proposal is noticeably larger than its matched ground-truth box. What does its 28 × 28 mask target look like?</p>",
    options: [
      ["The ground-truth mask resized to fill the whole 28 × 28 grid, because targets are built from the ground-truth box", "No. Targets are built in the proposal's coordinates."],
      ["The intersection of the ground-truth mask with the proposal, resampled to 28 × 28 over the proposal: the object occupies only the central part, with empty rows and columns around it", "Correct. The head learns masks relative to whatever box it is given."],
      ["An empty target, because loose proposals are treated as negatives for the mask loss", "No. Any RoI with IoU ≥ 0.5 is positive and gets a mask loss."],
      ["The full-image mask downsampled to 28 × 28", "No. Targets are per RoI."]
    ], correct: [1],
    explain: "<p>The paper defines the target as the intersection of the RoI and its ground-truth mask. At test time the head runs on the refined boxes, which are tighter, so the same convention gives good masks.</p>" },
  { id: "align", type: "single", diff: 2,
    stem: "<p>Replacing RoI pooling with RoIAlign raised mask AP by 3.4 with stride-16 features and by 7.3 with stride-32 features. Why the difference?</p>",
    options: [
      ["Stride-32 features are more semantic, and RoIAlign helps semantic features more.", "Both settings changed only the RoI layer; semantics do not explain the size of the gain."],
      ["RoI pooling rounds coordinates to the feature grid, so its error is up to half a cell in pixels: twice as large at stride 32, and the pasted mask is shifted against the object by that much", "Correct. The gain scales with the rounding error in pixels, and is larger at AP75 than at AP50."],
      ["RoIAlign uses more output bins at stride 32.", "Both use the same output size."],
      ["FPN was only used in the stride-32 experiment.", "These ablations use single-level C4 and C5 backbones, not FPN."]
    ], correct: [1],
    explain: "<p>Masks are pasted into the true box, so features from a shifted region give a shifted mask. Small objects suffer most: a fixed pixel shift is a larger fraction of them (part 1 widget).</p>" },
  { id: "pr", type: "multi", diff: 2,
    stem: "<p>Which statements about PointRend are true? Select all that apply.</p>",
    options: [
      ["At inference, each step upsamples the mask 2× and re-predicts only the N most uncertain points.", "Correct. Uncertainty is the distance of the value from 0.5; N = 28² in the paper."],
      ["The point head combines a fine-grained feature interpolated at the point (from P2) with the coarse prediction there.", "Correct. Without the fine feature it could only re-smooth the coarse mask."],
      ["In training, points are sampled with a bias toward uncertain regions plus some uniform coverage, rather than by running the subdivision.", "Correct. k = 3, β = 0.75, N = 14² per box."],
      ["It raises the mask resolution uniformly, computing all 224 × 224 values with a heavier head.", "No. That would cost about 34 G multiply-adds per box; PointRend costs about 0.9 G."],
      ["Its gain is larger on COCO's own annotations than against the finer LVIS annotations (AP*).", "The opposite: +1.1 AP on COCO, +2.1 AP*. Coarse labels hide boundary improvements."]
    ], correct: [0, 1, 2],
    explain: "<p>Render where it matters: interior points are confident after upsampling, boundary points are not.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A custom Mask R-CNN training loop produces masks that are blurry and often cover neighbouring objects of other classes. The mask loss is:</p><pre><code>logits = mask_head(roi_feats)            # [R, K, 28, 28]\nloss = F.binary_cross_entropy_with_logits(\n    logits, targets[:, None].expand_as(logits))</code></pre><p>What is wrong?</p>",
    options: [
      ["Binary cross-entropy should be replaced by mean squared error.", "BCE with a sigmoid is the correct loss."],
      ["The loss trains all K class channels on every RoI's target, so every channel learns every object's mask; select each RoI's ground-truth class channel, e.g. logits[torch.arange(R), gt_classes]", "Correct. Mask R-CNN applies the loss only to channel k of the ground-truth class."],
      ["The targets should be 14 × 14 to match the RoIAlign output.", "The FPN mask head outputs 28 × 28, so 28 × 28 targets are right."],
      ["The loss should also include negative RoIs with all-zero targets.", "No. The mask loss is defined only on positive RoIs."]
    ], correct: [1],
    explain: "<p>Also check that <code>roi_feats</code> holds only positive RoIs, and that targets use the proposal boxes with the same cell-centre convention as the paste.</p>" },
  { id: "pts", type: "numeric", diff: 2,
    stem: "<p>PointRend goes from a 7 × 7 coarse mask to 224 × 224 in five 2× steps, re-predicting at most N = 784 points per step (all points when the grid has fewer). How many points does it evaluate in total for one box?</p>",
    answer: 3332, tol: 0.5, unit: "points",
    mistakes: { 3920: "That assumes 784 points at every step, but the first step's 14 × 14 grid has only 196 points.", 50176: "That is a dense 224 × 224 head, which PointRend avoids.", 3136: "784 × 4: you skipped the first step's 196 points." },
    explain: "<p>Step 1 (14 × 14): all 196. Steps 2 to 5 (28², 56², 112², 224²): 784 each. 196 + 4 × 784 = 3,332, about 6.6% of 50,176.</p>" },
  { id: "msr", type: "single", diff: 3,
    stem: "<p>Mask Scoring R-CNN improves mask AP by about 1.5 points without changing a single mask. How?</p>",
    options: [
      ["It removes low-quality masks with a threshold on predicted IoU, so fewer false positives are counted.", "It does not remove detections; it re-scores them."],
      ["AP ranks detections by score; multiplying the class score by a predicted mask IoU ranks good masks above poor ones, so true positives at strict IoU thresholds come earlier in the ranking", "Correct. The gain is concentrated at high thresholds: about +2 AP75."],
      ["The MaskIoU head is trained jointly and its gradient sharpens the mask head.", "The paper's masks are unchanged; the improvement is in the ranking."],
      ["It replaces NMS by mask-based NMS.", "No. NMS is unchanged."]
    ], correct: [1],
    explain: "<p>A class score says \"person\", not \"good mask\". With two detections of one class, a 0.95-scored mask at IoU 0.70 and a 0.90-scored mask at IoU 0.85, the order decides precision at threshold 0.75.</p>" },
  { id: "mnms", type: "numeric", diff: 3,
    stem: "<p>Matrix NMS with the linear decay f(x) = 1 − x. Three masks of one class with scores 0.9, 0.8 and 0.7. Mask IoUs: iou(1, 2) = 0.6, iou(2, 3) = 0.7, iou(1, 3) = 0. What is mask 3's new score?</p>",
    answer: 0.525, tol: 0.005, unit: "",
    mistakes: { 0.21: "That is 0.7 × (1 − 0.7): you forgot to divide by how suppressed mask 2 is itself, f(iou(1, 2)) = 0.4.", 0.7: "Mask 3 does overlap mask 2, so its score decays.", 0: "Matrix NMS decays scores, it does not delete masks; and mask 2's suppression is discounted.", 0.32: "That is mask 2's new score, 0.8 × 0.4." },
    explain: "<p>d₃ = min(f(0)/f(0), f(0.7)/f(0.6)) = min(1, 0.3/0.4) = 0.75, so 0.7 × 0.75 = 0.525. Mask 2 is itself heavily suppressed by mask 1, so its effect on mask 3 is discounted.</p>" },
  { id: "paste", type: "code", diff: 3,
    stem: "<p>An exported Mask R-CNN pastes its 28 × 28 masks with this code (box from x0 with width w, pixel x):</p><pre><code>j = (x - x0) * 28 / w          # mask column for pixel x\nvalue = bilinear(mask, i, j)    # border values beyond the grid\nkeep = value >= 0.5</code></pre><p>Training used Detectron2's targets. On large objects the masks look shifted and spill over the box edge. Which two problems does this code have?</p>",
    options: [
      ["It uses pixel corners instead of centres and forgets the half-cell offset of mask cells: the correct column is (x + 0.5 − x0)·28/w − 0.5. It also extends border values outside the grid, so a mask that touches the edge spills over instead of fading to zero.", "Correct. Both conventions must match training (math M2); the shift is up to half a cell, several pixels on large boxes."],
      ["The threshold should be 0.75 for large objects.", "The threshold is 0.5 at training and test; changing it trades over- for under-segmentation everywhere."],
      ["Bilinear interpolation should be replaced by nearest neighbour.", "Nearest neighbour makes staircase boundaries; it does not fix the offset."],
      ["The mask should be pasted into the proposal box, not the detection box.", "At test time the refined detection boxes are the right ones."]
    ], correct: [0],
    explain: "<p>Detectron2 samples with grid_sample at pixel centres, zeros outside: at the box edge a fully covered edge cell gives exactly 0.5. Post-processing is part of the model.</p>" },
  { id: "panfix", type: "single", diff: 3,
    stem: "<p>In a Panoptic FPN output, a person standing behind another person has the higher score. The mask head predicted the back person's full body, so the merge gives the overlap to the back person and the front person loses visible pixels. Which change addresses the cause?</p>",
    options: [
      ["Lower the overlap threshold so the front person is dropped when it overlaps", "That removes the front person entirely: a worse error (a false negative)."],
      ["Raise the score threshold", "Both people have high scores; nothing changes except possibly losing true detections."],
      ["Resolve overlaps by a learned occlusion order (which instance is in front), or use a model that assigns each pixel to exactly one segment, such as a mask classification model", "Correct. The heuristic uses confidence as a proxy for depth; the fix is to predict depth order or avoid overlapping masks."],
      ["Raise the stuff area limit", "That only affects stuff regions."]
    ], correct: [2],
    explain: "<p>The panoptic merge widget shows it: pasting front objects first raises person PQ from 68.3 to 89.1 in the toy scene.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mrcnn", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Walk me through Mask R-CNN: architecture, how mask targets and the loss are built, what happens at inference, and the design choices that mattered most, with evidence.",
    model: `<ul>
<li><b>Architecture:</b> ResNet(-X)-FPN backbone, RPN on every level, RoIAlign from the level chosen by k = ⌊4 + log₂(√(wh)/224)⌋. Box head on 7 × 7 features; in parallel a mask head: RoIAlign 14 × 14 × 256 → four 3 × 3 convs → 2× transposed conv → 1 × 1 conv to K × 28 × 28.</li>
<li><b>Training:</b> L = L_cls + L_box + L_mask. Mask loss: average per-pixel BCE with a sigmoid on the channel of the RoI's ground-truth class only, positive RoIs only (IoU ≥ 0.5; 512 sampled RoIs per image, 1:3). Target: ground-truth mask ∩ proposal, resampled to 28 × 28 at cell centres.</li>
<li><b>Inference:</b> 1,000 proposals → box head → NMS → top 100; mask head on those refined boxes; channel of the predicted class; paste by bilinear sampling at pixel centres with zeros outside; threshold 0.5.</li>
<li><b>Choices and evidence (table 2):</b> per-class sigmoid vs per-pixel softmax 30.3 vs 24.8; RoIAlign vs RoI pooling +3.4 (stride 16), +7.3 (stride 32), more at AP75; fully convolutional head +2.1 over fully connected; FPN +3.3 over C4. Multi-task training also raised box AP by 0.9.</li>
<li><b>Results:</b> 37.1 mask AP COCO test-dev (ResNeXt-101-FPN); 195 ms per image on an M40.</li>
</ul>`,
    must: ["Mask head structure and 28 × 28 output", "Per-class sigmoid loss on positive RoIs only", "Why RoIAlign matters for masks"],
    nice: ["Ablation numbers", "Inference on top-100 refined boxes and the paste"],
    senior: ["Paste and target conventions must match", "Mask quality bounded by detection; resolution limits"],
    flags: ["Says masks use a softmax over classes", "Puts the mask loss on all RoIs or all channels", "Thinks the mask head runs on all proposals at test time"],
    follow: ["How are targets built for a loose proposal?", "Why 28 × 28 and not 56 × 56?", "How would you get sharper boundaries on large objects?"] },
  { id: "res", code: "M", label: "Derivation", diff: 2,
    prompt: "Estimate how a fixed m × m mask resolution limits mask IoU for compact objects and for thin structures, then explain how PointRend gets around it and what it costs.",
    model: `<p><b>Cell size:</b> an m × m mask over an S-pixel box has cells of S/m pixels; the pasted boundary is placed to within δ = αS/m.</p>
<p><b>IoU loss:</b> 1 − IoU ≈ pδ/A for perimeter p and area A. Disc (S = 2R): p/A = 2/R → 1 − IoU ≈ 4α/m, independent of size. Thin bar of width t: p/A ≈ 2/t → 1 − IoU ≈ 2αS/(m t), growing with S/t; below about one cell the bar vanishes. Example: 400-px person, 20-px arms, m = 28 → cells 14.3 px, arms lost to ~70% (α = ½); m = 224 → ~9%.</p>
<p><b>PointRend:</b> a 7 × 7 coarse mask, then five steps of 2× bilinear upsampling, each re-predicting the N = 784 most uncertain points (values near 0.5) with an MLP on P2 features plus the coarse prediction. 224 × 224 output with at most 3,332 point evaluations; 0.9 G multiply-adds per box vs 34 G for a dense 224 × 224 conv head. Training samples points with importance (k = 3, β = 0.75). Gains: +1.1 COCO AP, +2.1 AP* (LVIS labels), +2.8 Cityscapes AP.</p>`,
    must: ["Cell size S/m", "Perimeter/area argument for compact vs thin", "PointRend's uncertain-point subdivision"],
    nice: ["Cost comparison (0.9 G vs 34 G)", "Training-time point sampling"],
    senior: ["Why COCO AP understates boundary gains (AP*, Boundary AP)", "When resolution matters for the product"],
    flags: ["Claims the IoU loss grows with size for compact objects", "Describes PointRend as a CRF or as uniform upsampling"],
    follow: ["What output resolution does a 1,000-px object need for 2-px boundaries?", "Why are uncertain points the right ones?", "How would Boundary AP reflect PointRend's gains?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your fine-tuned Mask R-CNN on a warehouse dataset has good box AP (52) but poor mask AP (31). Masks look blobby on large pallets, include parts of neighbouring boxes, and after export to the inference service they look shifted by a few pixels. How do you investigate?",
    model: `<ul>
<li><b>Separate detection from masks:</b> run the mask head on ground-truth boxes and measure mask IoU. Good on oracle boxes → detection problem; poor → mask head, labels or post-processing.</li>
<li><b>Labels:</b> are polygons consistent (occluded parts included or not, loose vs tight)? Mask AP is capped by label quality.</li>
<li><b>Targets and loss:</b> visualize 28 × 28 targets per RoI; check polygon → RoI coordinate conversion, the ground-truth-class channel, positives only.</li>
<li><b>Shift after export:</b> compare the paste code with training: pixel centres (x + ½), cell centres (j + ½), zero padding outside, threshold 0.5; also RoIAlign aligned=True in both.</li>
<li><b>Resolution:</b> pallets of 600 px have 21-px cells; slats and forklift masts are thinner. Try PointRend or a 56 × 56 head; check mask AP_L and Boundary AP.</li>
<li><b>Neighbours:</b> crowded boxes put parts of other objects inside the RoI; more occlusion data, Copy-Paste augmentation (4.4), or a query-based model (7.6).</li>
</ul>`,
    must: ["Oracle-box evaluation to split detection and mask errors", "Label and target checks", "Paste/target convention mismatch for the shift"],
    nice: ["Per-size and boundary metrics", "Resolution fixes (PointRend, larger head)"],
    senior: ["Treats post-processing as part of the model and tests it", "Considers changing model family for heavy overlap"],
    flags: ["Only tunes the learning rate", "Ignores annotation quality", "Blames the backbone without measuring"],
    follow: ["How exactly do you compute mask IoU with oracle boxes?", "What would a half-cell shift look like on a 600-px pallet?", "When is a 56 × 56 head worth its cost?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare Mask R-CNN, YOLACT, SOLOv2 and CondInst: how each produces a mask, what limits mask quality, what it costs per instance, and when you would pick each.",
    model: `<ul>
<li><b>Mask R-CNN:</b> per-RoI deep head on RoIAlign features, 28 × 28 per box. Expressive per instance (0.53 G MACs each), limited by resolution and by box quality; extensible with more heads.</li>
<li><b>YOLACT:</b> 32 image-wide prototypes × per-detection coefficients, σ(P Cᵀ), crop to box. One matrix product for all masks (61 M MACs for 100), real time (29.8 AP at 33.5 fps). Masks in a 32-dim linear subspace; overlapping same-class instances in one box leak.</li>
<li><b>SOLOv2:</b> location-based, box-free; dynamic 1 × 1 kernels (E = 256) on a 1/4-resolution mask feature; Matrix NMS. Good large-object boundaries (+5.0 AP_L over Mask R-CNN), centre collisions in crowds.</li>
<li><b>CondInst:</b> FCOS + a 169-parameter, three-layer mask net per instance with relative coordinates; masks at 1/2 resolution after upsampling; nonlinear per instance; 35.4 vs 34.6 AP (R-50 1×), faster than Mask R-CNN.</li>
<li><b>Pick:</b> Mask R-CNN for extra heads and mature tooling; YOLO-seg/YOLACT for edge real time; SOLOv2/CondInst for better boundaries without RoIs; today a query-based model (7.6) for accuracy.</li>
</ul>`,
    must: ["Mechanism of each", "Quality limits of each", "Use cases"],
    nice: ["Linear-subspace vs nonlinear per-instance argument", "NMS variants"],
    senior: ["Per-instance cost scaling with object count", "Deployment/export considerations (RoI ops)"],
    flags: ["Says YOLACT uses RoIAlign", "Says SOLO needs anchors or boxes for masks"],
    follow: ["Which would you deploy on a phone for AR at 30 fps?", "Which handles 300 instances per image best?", "Why does SOLO need CoordConv?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the perception output for a delivery robot on sidewalks: it needs drivable surface, curbs and every pedestrian, bicycle and pet as separate instances, at 15 fps on an embedded GPU. What model family, what post-processing, how would you evaluate it, and what fails first?",
    model: `<ul>
<li><b>Output:</b> a panoptic map (stuff: sidewalk, road, curb, grass; things: person, bicycle, dog), plus per-instance scores for the tracker.</li>
<li><b>Model options:</b> (a) bottom-up Panoptic-DeepLab-style (one network, centres + offsets, no merge heuristic, good boundaries on large regions; ResNet-50 117 ms per 2 MP frame on a GPU in the paper, so a lighter backbone and lower resolution are needed); (b) a YOLO segmentation head for things + a light semantic head for stuff, merged with rules; (c) a compact mask classification model (7.6) if the latency fits.</li>
<li><b>Post-processing:</b> if merging, tune score, overlap and stuff-area thresholds on validation PQ; consider depth or occlusion order; keep the curb class even if thin (area limit must not remove it).</li>
<li><b>Evaluation:</b> PQ by class (things vs stuff), Boundary IoU for curbs and drivable edges (lesson 7.1), recall of pedestrians at distance, latency on the target device with the full pipeline including NMS and merge.</li>
<li><b>Fails first:</b> small or distant pedestrians and pets (resolution), thin curbs, crowds (centre collisions or NMS), and night or rain domain shift; masks of occluded people when score order ≠ depth order.</li>
</ul>`,
    must: ["A panoptic output with things and stuff", "A concrete model family with a latency argument", "Evaluation with PQ and boundary or recall measures"],
    nice: ["Merge thresholds tuned on validation", "Thin-class handling (curbs)"],
    senior: ["Measures latency end to end on the device", "Plans for failure modes and data collection"],
    flags: ["Picks the most accurate benchmark model without a latency check", "Uses mask AP only for stuff classes"],
    follow: ["How would you get the pedestrian recall up at 30 m?", "What if the merge drops pets behind people?", "How do you keep temporal consistency between frames?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l05",
  setup() {
    Mr.init(); Pr.init(); Yp.init(); Pm.init();
    Course.onTheme(() => { Mr.render(); Pr.render(); Yp.render(); Pm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
