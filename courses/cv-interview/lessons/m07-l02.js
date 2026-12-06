/* Lesson 7.2 · Fully convolutional networks */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const f3 = (v) => v.toFixed(3), f2 = (v) => v.toFixed(2);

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

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* paint an RGB(A) pixel function into an <image> inside an SVG */
function paint(svg, x, y, w, h, W, H, pix) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), d = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = pix(i, j), o = 4 * (j * W + i); d.data[o] = c[0]; d.data[o + 1] = c[1]; d.data[o + 2] = c[2]; d.data[o + 3] = c.length > 3 ? c[3] : 255; }
  g.putImageData(d, 0, 0);
  return svgEl("image", { x, y, width: w, height: h, href: cv.toDataURL(), preserveAspectRatio: "none", style: "image-rendering:pixelated" }, svg);
}
/* outline of label k in a label map, as one SVG path */
function outlinePath(L, W, H, k, x0, y0, sc) {
  let d = "";
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (L[y * W + x] !== k) continue;
    const X = x0 + x * sc, Y = y0 + y * sc;
    if (y === 0 || L[(y - 1) * W + x] !== k) d += `M${X},${Y}h${sc}`;
    if (y === H - 1 || L[(y + 1) * W + x] !== k) d += `M${X},${Y + sc}h${sc}`;
    if (x === 0 || L[y * W + x - 1] !== k) d += `M${X},${Y}v${sc}`;
    if (x === W - 1 || L[y * W + x + 1] !== k) d += `M${X + sc},${Y}v${sc}`;
  }
  return d;
}
/* bilinear upsampling by integer factor r, half-pixel centres, clamped borders */
function upBilinear(f, gw, gh, r) {
  const ow = gw * r, oh = gh * r, o = new Float64Array(ow * oh);
  for (let y = 0; y < oh; y++) {
    const v = Math.min(Math.max((y + 0.5) / r - 0.5, 0), gh - 1), y0 = Math.floor(v), y1 = Math.min(y0 + 1, gh - 1), b = v - y0;
    for (let x = 0; x < ow; x++) {
      const u = Math.min(Math.max((x + 0.5) / r - 0.5, 0), gw - 1), x0 = Math.floor(u), x1 = Math.min(x0 + 1, gw - 1), a = u - x0;
      o[y * ow + x] = (1 - a) * (1 - b) * f[y0 * gw + x0] + a * (1 - b) * f[y0 * gw + x1] + (1 - a) * b * f[y1 * gw + x0] + a * b * f[y1 * gw + x1];
    }
  }
  return o;
}
function upNearest(f, gw, gh, r) {
  const ow = gw * r, oh = gh * r, o = new Float64Array(ow * oh);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) o[y * ow + x] = f[Math.floor(y / r) * gw + Math.floor(x / r)];
  return o;
}
/* fraction of each S x S cell covered by label k */
function coverage(L, W, H, k, S) {
  const gw = W / S, gh = H / S, f = new Float64Array(gw * gh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L[y * W + x] === k) f[Math.floor(y / S) * gw + Math.floor(x / S)] += 1;
  for (let i = 0; i < f.length; i++) f[i] /= S * S;
  return f;
}
/* argmax over K class score maps, background score = 1 - sum */
function argmaxLabels(maps, n) {
  const L = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let best = 0, bv = 1; for (const m of maps) bv -= m[i]; for (let k = 0; k < maps.length; k++) if (maps[k][i] > bv) { bv = maps[k][i]; best = k + 1; } L[i] = best; }
  return L;
}
function iouOf(G, P, k) { let I = 0, U = 0; for (let i = 0; i < G.length; i++) { const a = G[i] === k, b = P[i] === k; if (a && b) I++; if (a || b) U++; } return U ? I / U : 1; }

/* ================= output stride (kept, extended with a shift) ================= */
const Os = (function () {
  const W = 384, H = 224;
  const CAR = [[60, 180], [60, 135], [95, 128], [115, 95], [175, 95], [200, 128], [220, 135], [220, 180]];
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const OBJ = [
    { n: "car", v: "--accent", f: (x, y) => inPoly(x, y, CAR) },
    { n: "person", v: "--hot", f: (x, y) => ((x - 300) ** 2 + (y - 72) ** 2 <= 144) || (x >= 288 && x < 312 && y >= 84 && y < 150) || (x >= 290 && x < 299 && y >= 150 && y < 196) || (x >= 302 && x < 311 && y >= 150 && y < 196) },
    { n: "pole", v: "--good", f: (x, y) => x >= 341 && x < 347 && y >= 30 && y < 200 }
  ];
  let stride = 32, mode = 1, shift = 0;
  function scene(sh) {
    const G = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < OBJ.length; k++) if (OBJ[k].f(x + 0.5 - sh, y + 0.5)) { G[y * W + x] = k + 1; break; }
    return G;
  }
  function compute(S, md, sh) {
    const G = scene(sh), gw = W / S, gh = H / S;
    const maps = OBJ.map((o, k) => { const c = coverage(G, W, H, k + 1, S); return md ? upBilinear(c, gw, gh, S) : upNearest(c, gw, gh, S); });
    const P = argmaxLabels(maps, W * H), pc = coverage(G, W, H, 3, S);
    return { G, P, ious: OBJ.map((o, k) => iouOf(G, P, k + 1)), poleCov: Math.max(...pc) };
  }
  function render() {
    $("#s72OsShiftO").textContent = shift;
    const svg = $("#s72OsSvg"); svg.innerHTML = "";
    const { G, P, ious, poleCov } = compute(stride, mode, shift);
    const X0 = 8, Y0 = 22, bg = rgbOf("--sunk"), cols = OBJ.map(o => rgbOf(o.v));
    paint(svg, X0, Y0, W, H, W, H, (x, y) => { const p = P[y * W + x]; return p ? mix(bg, cols[p - 1], 0.6) : bg; });
    const g = svgEl("g", { opacity: 0.45 }, svg);
    for (let x = stride; x < W; x += stride) svgEl("line", { x1: X0 + x, y1: Y0, x2: X0 + x, y2: Y0 + H, stroke: css("--muted"), "stroke-width": 0.6 }, g);
    for (let y = stride; y < H; y += stride) svgEl("line", { x1: X0, y1: Y0 + y, x2: X0 + W, y2: Y0 + y, stroke: css("--muted"), "stroke-width": 0.6 }, g);
    OBJ.forEach((o, k) => svgEl("path", { d: outlinePath(G, W, H, k + 1, X0, Y0, 1), stroke: css(o.v), "stroke-width": 1.3, fill: "none" }, svg));
    txt(svg, { x: X0, y: 14 }, `output grid: ${W / stride} × ${H / stride} cells of ${stride} px · shift ${shift} px`);
    const bx = 420, by = 44;
    txt(svg, { x: bx, y: by - 16 }, "IoU with ground truth").style.fill = css("--ink");
    OBJ.forEach((o, k) => {
      const y = by + k * 62;
      txt(svg, { x: bx, y: y + 12 }, o.n).style.fill = css(o.v);
      svgEl("rect", { x: bx, y: y + 20, width: 160, height: 18, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: bx, y: y + 20, width: Math.max(0.5, 160 * ious[k]), height: 18, fill: css(o.v) }, svg);
      txt(svg, { x: bx + 166, y: y + 34 }, f3(ious[k]));
    });
    txt(svg, { x: bx, y: by + 3 * 62 + 14 }, `mean of the three: ${f3((ious[0] + ious[1] + ious[2]) / 3)}`);
    $("#s72OsRes").innerHTML = resCells([
      ["Output stride", String(stride), `${W / stride} × ${H / stride} score map`],
      ["Car IoU", f3(ious[0]), "large, compact object"],
      ["Person IoU", f3(ious[1]), "24 px body, 9 px legs"],
      ["Pole IoU", f3(ious[2]), ious[2] < 0.05 ? `lost: no cell more than ${f3(poleCov)} pole` : `6 px wide; best cell ${f3(poleCov)} pole`]
    ]);
  }
  function init() {
    segInit("s72OsS", stride, v => { stride = +v; render(); });
    segInit("s72OsU", mode, v => { mode = +v; render(); });
    $("#s72OsShift").addEventListener("input", e => { shift = +e.target.value; render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= skip fusion explorer (new) ================= */
const Fu = (function () {
  const W = 320, H = 192, ROW = 140;
  const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy); t = Math.max(0, Math.min(1, t)); const qx = ax + t * dx - px, qy = ay + t * dy - py; return Math.sqrt(qx * qx + qy * qy); };
  const rrect = (x, y, x0, y0, x1, y1, r) => { if (x < x0 || x > x1 || y < y0 || y > y1) return false; const cx = Math.max(x0 + r, Math.min(x1 - r, x)), cy = Math.max(y0 + r, Math.min(y1 - r, y)); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };
  const CLS = [
    { n: "sign", v: "--hot", f: (x, y) => ((x - 64) ** 2 + (y - 58) ** 2 <= 30 * 30) || (x >= 58 && x < 64 && y >= 86 && y < 184) },
    { n: "car", v: "--accent", f: (x, y) => rrect(x, y, 128, 112, 272, 168, 14) || rrect(x, y, 160, 84, 240, 116, 12) },
    { n: "rail", v: "--good", f: (x, y) => segD(x, y, 150, 40, 312, 16) <= 4 }
  ];
  const K = CLS.length;
  let G = null, C = null, model = 8, wt = 1, view = 0;
  function build() {
    G = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < K; k++) if (CLS[k].f(x + 0.5, y + 0.5)) { G[y * W + x] = k + 1; break; }
    C = {};
    [32, 16, 8, 4].forEach(S => { C[S] = []; for (let k = 0; k < K; k++) C[S].push(coverage(G, W, H, k + 1, S)); });
  }
  /* FCN fusion: start at stride 32, then up 2x and add w * (ideal - upsampled) per finer level */
  function fuse(m, w) {
    let cur = C[32].map(a => a.slice()), S = 32;
    while (S > m) {
      const gw = W / S, gh = H / S, up = cur.map(a => upBilinear(a, gw, gh, 2)); S /= 2;
      cur = up.map((a, k) => a.map((v, i) => v + w * (C[S][k][i] - v)));
    }
    return { full: cur.map(a => upBilinear(a, W / S, H / S, S)), S };
  }
  function boundary(L, k) { const b = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (L[i] !== k) continue; if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || L[i - 1] !== k || L[i + 1] !== k || L[i - W] !== k || L[i + W] !== k) b.push(x, y); } return b; }
  function dists(A, B) { const out = new Float64Array(A.length / 2); for (let i = 0; i < A.length; i += 2) { let d = 1e9; for (let j = 0; j < B.length; j += 2) { const e = (A[i] - B[j]) ** 2 + (A[i + 1] - B[j + 1]) ** 2; if (e < d) d = e; } out[i / 2] = Math.sqrt(d); } return out; }
  function metrics(P) {
    return CLS.map((c, k) => {
      const iou = iouOf(G, P, k + 1), bp = boundary(P, k + 1), bg = boundary(G, k + 1);
      if (!bp.length) return { iou, F: 0, md: null };
      const d1 = dists(bp, bg), d2 = dists(bg, bp);
      const prec = d1.filter(d => d <= 2).length / d1.length, rec = d2.filter(d => d <= 2).length / d2.length;
      const F = prec + rec ? 2 * prec * rec / (prec + rec) : 0;
      let s = 0; d1.forEach(d => s += d); d2.forEach(d => s += d);
      return { iou, F, md: s / (d1.length + d2.length) };
    });
  }
  function compute(m, w) {
    const F = fuse(m, w), P = argmaxLabels(F.full, W * H), M = metrics(P);
    const found = M.filter(o => o.md !== null);
    return { F, P, M, miou: M.reduce((a, o) => a + o.iou, 0) / K, mF: M.reduce((a, o) => a + o.F, 0) / K, md: found.length ? found.reduce((a, o) => a + o.md, 0) / found.length : null, nFound: found.length };
  }
  const fg = (maps, i) => { let s = 0; for (const m of maps) s += m[i]; return s; };
  function heat(svg, x, y, w, h, val, lo, hi, cLo, cMid, cHi) {
    return paint(svg, x, y, w, h, W, H, (i, j) => { const v = val(j * W + i); if (cMid) { const t = Math.max(-1, Math.min(1, v / hi)); return t >= 0 ? mix(cMid, cHi, t) : mix(cMid, cLo, -t); } const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return mix(cLo, cHi, t); });
  }
  function render() {
    $("#s72FuWO").textContent = wt.toFixed(2);
    const svg = $("#s72FuSvg"); svg.innerHTML = "";
    const R = compute(model, wt), base = model === 32 ? R : compute(32, 1);
    const bg = rgbOf("--sunk"), ink = rgbOf("--ink"), cols = CLS.map(c => rgbOf(c.v));
    const name = model === 4 ? "4s (beyond FCN)" : `FCN-${model}s`;
    if (view === 0) {
      const X0 = 8, Y0 = 22;
      paint(svg, X0, Y0, W, H, W, H, (x, y) => { const p = R.P[y * W + x]; return p ? mix(bg, cols[p - 1], 0.6) : bg; });
      CLS.forEach((c, k) => svgEl("path", { d: outlinePath(G, W, H, k + 1, X0, Y0, 1), stroke: css(c.v), "stroke-width": 1.2, fill: "none" }, svg));
      svgEl("line", { x1: X0, y1: Y0 + ROW + 0.5, x2: X0 + W, y2: Y0 + ROW + 0.5, stroke: css("--ink"), "stroke-width": 0.8, "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: X0, y: 14 }, `${name}: prediction (shaded) and ground truth (outline)`);
      const bx = 350, by = 40;
      txt(svg, { x: bx, y: by - 12 }, "per class: IoU · boundary F (2 px)").style.fill = css("--ink");
      CLS.forEach((c, k) => {
        const y = by + k * 50, m = R.M[k];
        txt(svg, { x: bx, y: y + 10 }, c.n).style.fill = css(c.v);
        svgEl("rect", { x: bx, y: y + 16, width: 150, height: 9, fill: "none", stroke: css("--line") }, svg);
        svgEl("rect", { x: bx, y: y + 16, width: Math.max(0.5, 150 * m.iou), height: 9, fill: css(c.v) }, svg);
        svgEl("rect", { x: bx, y: y + 28, width: 150, height: 9, fill: "none", stroke: css("--line") }, svg);
        svgEl("rect", { x: bx, y: y + 28, width: Math.max(0.5, 150 * m.F), height: 9, fill: css(c.v), "fill-opacity": 0.5 }, svg);
        txt(svg, { x: bx + 156, y: y + 25 }, f3(m.iou));
        txt(svg, { x: bx + 156, y: y + 37 }, m.md === null ? "not found" : `${f3(m.F)} · ${f2(m.md)} px`);
      });
    } else {
      const pw = 200, ph = 120, ys = 22, xs = [8, 220, 432];
      const cf = (i) => fg(base.F.full, i), ff = (i) => fg(R.F.full, i);
      heat(svg, xs[0], ys, pw, ph, cf, 0, 1, bg, null, ink);
      heat(svg, xs[1], ys, pw, ph, (i) => ff(i) - cf(i), 0, 0.6, rgbOf("--bad"), bg, rgbOf("--good"));
      heat(svg, xs[2], ys, pw, ph, ff, 0, 1, bg, null, ink);
      const sc = pw / W;
      xs.forEach(x => CLS.forEach((c, k) => svgEl("path", { d: outlinePath(G, W, H, k + 1, x, ys, sc), stroke: css(c.v), "stroke-width": 0.7, fill: "none", opacity: 0.8 }, svg)));
      ["FCN-32s, upsampled", model === 32 ? "no correction" : "corrections", `${name}: sum`].forEach((t, i) => txt(svg, { x: xs[i], y: 14 }, t));
      txt(svg, { x: 8, y: ys + ph + 20 }, "All panels: foreground score (1 − background) at full resolution; outlines: ground truth.");
      txt(svg, { x: 8, y: ys + ph + 38 }, "Middle: green raises the score, red lowers it. Left + middle = right.");
    }
    /* profile along the dashed row */
    const px = 40, py = 262, pwid = 560, phgt = 110;
    svgEl("rect", { x: px, y: py, width: pwid, height: phgt, fill: "none", stroke: css("--line") }, svg);
    const X = (x) => px + x * pwid / W, Y = (v) => py + phgt - Math.max(-0.1, Math.min(1.1, v)) * phgt / 1.1;
    svgEl("line", { x1: px, y1: Y(0.5), x2: px + pwid, y2: Y(0.5), stroke: css("--muted"), "stroke-dasharray": "3 3", "stroke-width": 0.8 }, svg);
    txt(svg, { x: px - 6, y: Y(0.5) + 4, "text-anchor": "end" }, "0.5");
    txt(svg, { x: px - 6, y: Y(1) + 4, "text-anchor": "end" }, "1");
    txt(svg, { x: px - 6, y: Y(0) + 4, "text-anchor": "end" }, "0");
    let dG = "", d32 = "", dM = "";
    for (let x = 0; x < W; x++) {
      const i = ROW * W + x, g = G[i] ? 1 : 0;
      dG += `${x ? "L" : "M"}${X(x)},${Y(g)}L${X(x + 1)},${Y(g)}`;
      d32 += `${x ? "L" : "M"}${X(x + 0.5)},${Y(fg(base.F.full, i))}`;
      dM += `${x ? "L" : "M"}${X(x + 0.5)},${Y(fg(R.F.full, i))}`;
    }
    svgEl("path", { d: dG, stroke: css("--ink"), "stroke-width": 1, fill: "none", opacity: 0.55 }, svg);
    if (model !== 32) svgEl("path", { d: d32, stroke: css("--muted"), "stroke-width": 1.2, fill: "none", "stroke-dasharray": "5 3" }, svg);
    svgEl("path", { d: dM, stroke: css("--accent"), "stroke-width": 2, fill: "none" }, svg);
    txt(svg, { x: px, y: py - 8 }, `foreground score along row y = ${ROW}: ground truth (thin), ${model !== 32 ? "FCN-32s (dashed), " : ""}${name} (thick)`);
    txt(svg, { x: px, y: py + phgt + 16 }, "x = 0");
    txt(svg, { x: px + pwid, y: py + phgt + 16, "text-anchor": "end" }, `x = ${W}`);
    $("#s72FuRes").innerHTML = resCells([
      ["Model", name, `prediction stride ${R.F.S}, skip weight ${wt.toFixed(2)}`],
      ["Mean IoU", f3(R.miou), "sign, car and rail"],
      ["Boundary F (2 px)", f3(R.mF), "mean over the three classes"],
      ["Boundary distance", R.md === null ? "–" : `${f2(R.md)} px`, `mean over the ${R.nFound} class${R.nFound === 1 ? "" : "es"} found`]
    ]);
  }
  function init() {
    build();
    segInit("s72FuM", model, v => { model = +v; render(); });
    segInit("s72FuV", view, v => { view = +v; render(); });
    $("#s72FuW").addEventListener("input", e => { wt = +e.target.value; render(); });
    render();
  }
  return { init, render, compute, build };
})();

/* ================= transposed-convolution overlap (kept) ================= */
const Tc = (function () {
  function oneD(n, k, s, L) {
    let a = new Array(n).fill(1);
    for (let l = 0; l < L; l++) { const out = new Array((a.length - 1) * s + k).fill(0); a.forEach((v, j) => { for (let t = 0; t < k; t++) out[j * s + t] += v; }); a = out; }
    return a;
  }
  function render() {
    const k = +$("#s72TcK").value, s = +$("#s72TcS").value, L = +$("#s72TcN").value;
    $("#s72TcKO").textContent = k; $("#s72TcSO").textContent = s; $("#s72TcNO").textContent = L;
    const c = oneD(6, k, s, L), n = c.length, svg = $("#s72TcSvg"); svg.innerHTML = "";
    const show = Math.min(n, 28), off = Math.floor((n - show) / 2), CS = Math.min(14, 200 / show);
    let mx = 0; for (let i = 0; i < show; i++) for (let j = 0; j < show; j++) mx = Math.max(mx, c[off + i] * c[off + j]);
    const g = svgEl("g", {}, svg);
    for (let i = 0; i < show; i++) for (let j = 0; j < show; j++) {
      const v = c[off + i] * c[off + j];
      svgEl("rect", { x: 10 + j * CS, y: 22 + i * CS, width: CS - 0.5, height: CS - 0.5, fill: css("--accent"), "fill-opacity": (0.08 + 0.62 * v / mx).toFixed(3) }, g);
      if (CS >= 12 && show <= 16) { const t = txt(svg, { x: 10 + j * CS + CS / 2, y: 22 + i * CS + CS / 2 + 3.5, "text-anchor": "middle" }, String(v)); t.style.fontSize = "9px"; t.style.fill = css("--ink"); }
    }
    txt(svg, { x: 10, y: 14 }, show < n ? `central ${show} × ${show} of ${n} × ${n}` : `output ${n} × ${n}`);
    const px = 250, pw = 380, ph = 200, py = 30, m1 = Math.max(...c);
    txt(svg, { x: px, y: 14 }, "middle row: copies per pixel");
    svgEl("rect", { x: px, y: py, width: pw, height: ph, fill: "none", stroke: css("--line") }, svg);
    const bw = pw / n;
    c.forEach((v, i) => svgEl("rect", { x: px + i * bw, y: py + ph - ph * v / m1, width: Math.max(0.6, bw - 0.4), height: ph * v / m1, fill: css("--accent"), "fill-opacity": 0.8 }, svg));
    txt(svg, { x: px - 4, y: py + 8, "text-anchor": "end" }, String(m1));
    txt(svg, { x: px - 4, y: py + ph, "text-anchor": "end" }, "0");
    const a = Math.floor(n * 0.3), b = Math.ceil(n * 0.7), mid = c.slice(a, b), lo = Math.min(...mid), hi = Math.max(...mid);
    txt(svg, { x: px, y: py + ph + 22 }, lo === hi ? "uniform interior: no built-in pattern" : `interior ranges from ${lo} to ${hi}`).style.fill = css(lo === hi ? "--good" : "--bad");
    $("#s72TcRes").innerHTML = resCells([
      ["Output size", `${n} × ${n}`, "(n − 1)s + k per layer, from 6 × 6"],
      ["Interior counts (1D)", lo === hi ? String(lo) : `${lo} – ${hi}`, lo === hi ? "even overlap" : `ratio ${(hi / lo).toFixed(2)} in 1D, ${((hi / lo) ** 2).toFixed(2)} in 2D`],
      ["k divisible by s?", k % s === 0 ? "yes" : "no", k % s === 0 ? "every pixel gets k / s copies per axis" : "⌊k/s⌋ or ⌈k/s⌉ copies: checkerboard"],
      ["Fix", "resize + conv", "or k a multiple of s, with care"]
    ]);
  }
  function init() { ["#s72TcK", "#s72TcS", "#s72TcN"].forEach(sel => $(sel).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= upsampling a flat map (new) ================= */
const Fl = (function () {
  const N = 8;
  let method = 2, inp = 0, k = 3, s = 2, winit = 0, pinit = 0, seed = 1;
  const input = (kind) => { const a = new Float64Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = kind === 0 ? 1 : (x >= N / 2 ? 1 : 0); return a; };
  function tkernel() {
    const K = new Float64Array(k * k);
    if (winit === 2) { const g = gauss(rngU(seed)); for (let i = 0; i < k * k; i++) K[i] = (s * s / (k * k)) * (1 + 0.5 * g()); return K; }
    const c = (k - 1) / 2, a = Array.from({ length: k }, (_, i) => winit === 0 ? s / k : Math.max(0, 1 - Math.abs(i - c) / s));
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) K[i * k + j] = a[i] * a[j];
    return K;
  }
  function conv3(x, n, Kr) { const o = new Float64Array(n * n); for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) { let v = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const yy = y + a, xq = xx + b; if (yy < 0 || yy >= n || xq < 0 || xq >= n) continue; v += Kr[(a + 1) * 3 + (b + 1)] * x[yy * n + xq]; } o[y * n + xx] = v; } return o; }
  function run(x) {
    if (method === 0) return { o: upNearest(x, N, N, 2), n: 2 * N, border: 0 };
    if (method === 1) return { o: upBilinear(x, N, N, 2), n: 2 * N, border: 0 };
    if (method === 2) {
      const K = tkernel(), n = (N - 1) * s + k, o = new Float64Array(n * n);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const v = x[i * N + j]; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) o[(i * s + a) * n + (j * s + b)] += v * K[a * k + b]; }
      return { o, n, border: k };
    }
    if (method === 3) {
      const g = gauss(rngU(seed)), Ks = []; let base = null;
      for (let c = 0; c < 4; c++) { const K = new Float64Array(9); for (let i = 0; i < 9; i++) K[i] = (1 / 9) * (1 + 0.5 * g()); Ks.push(pinit === 1 ? (base || (base = K)) : K); }
      const n = 2 * N, o = new Float64Array(n * n);
      for (let c = 0; c < 4; c++) { const r = conv3(x, N, Ks[c]), dy = Math.floor(c / 2), dx = c % 2; for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) o[(2 * y + dy) * n + (2 * xx + dx)] = r[y * N + xx]; }
      return { o, n, border: 2 };
    }
    const g = gauss(rngU(seed)), K = new Float64Array(9); for (let i = 0; i < 9; i++) K[i] = (1 / 9) * (1 + 0.5 * g());
    return { o: conv3(upNearest(x, N, N, 2), 2 * N, K), n: 2 * N, border: 2 };
  }
  function amp(r) {
    const { o, n, border } = r; let mn = Infinity, mx = -Infinity, sum = 0, c = 0;
    for (let y = border; y < n - border; y++) for (let x = border; x < n - border; x++) { const v = o[y * n + x]; mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; c++; }
    const m = sum / c; return { amp: (mx - mn) / m, mean: m, mn, mx };
  }
  const label = () => ["Nearest 2×", "Bilinear 2×", `Transposed conv k = ${k}, s = ${s}, ${["equal", "bilinear", "random"][winit]} weights`, `Pixel shuffle 2×, ${pinit ? "conv-then-NN-resize init" : "random init"}`, "Nearest 2× + random 3 × 3 conv"][method];
  function render() {
    $("#s72FlKO").textContent = k;
    $("#s72FlTc").hidden = method !== 2; $("#s72FlPs").hidden = method !== 3;
    const usesSeed = (method === 2 && winit === 2) || (method === 3 && pinit === 0) || method === 4;
    $("#s72FlSeed").disabled = !usesSeed; $("#s72FlSeedO").textContent = usesSeed ? `seed ${seed}` : "no random weights";
    const svg = $("#s72FlSvg"); svg.innerHTML = "";
    const x = input(inp), r = run(x), A = amp(run(input(0)));
    const bg = rgbOf("--sunk"), hi = rgbOf("--accent"), ink = rgbOf("--ink");
    const top = inp === 0 ? 2 * A.mean : Math.max(1.2, ...r.o);
    const col = (v) => mix(bg, hi, Math.max(0, Math.min(1, v / top)));
    txt(svg, { x: 8, y: 14 }, `input ${N} × ${N}`);
    paint(svg, 8, 22, 112, 112, N, N, (i, j) => col(x[j * N + i]));
    const side = 200, ox = 140;
    txt(svg, { x: ox, y: 14 }, `output ${r.n} × ${r.n}`);
    paint(svg, ox, 22, side, side, r.n, r.n, (i, j) => col(r.o[j * r.n + i]));
    if (r.border) { const cs = side / r.n; svgEl("rect", { x: ox + r.border * cs, y: 22 + r.border * cs, width: (r.n - 2 * r.border) * cs, height: (r.n - 2 * r.border) * cs, fill: "none", stroke: css("--ink"), "stroke-dasharray": "3 2", "stroke-width": 0.8 }, svg); }
    txt(svg, { x: ox, y: 22 + side + 16 }, r.border ? "dashed: interior used for the amplitude" : "whole map used for the amplitude");
    /* profile of the middle row */
    const px = 372, py = 30, pw = 256, ph = 180, row = Math.floor(r.n / 2), vals = Array.from({ length: r.n }, (_, i) => r.o[row * r.n + i]);
    const vmax = Math.max(top, ...vals) * 1.05;
    txt(svg, { x: px, y: 14 }, "middle row of the output");
    svgEl("rect", { x: px, y: py, width: pw, height: ph, fill: "none", stroke: css("--line") }, svg);
    const bw = pw / r.n;
    vals.forEach((v, i) => { const inside = i >= r.border && i < r.n - r.border; svgEl("rect", { x: px + i * bw, y: py + ph - ph * Math.max(0, v) / vmax, width: Math.max(0.6, bw - 0.6), height: ph * Math.max(0, v) / vmax, fill: css(inside ? "--accent" : "--muted"), "fill-opacity": inside ? 0.85 : 0.4 }, svg); });
    txt(svg, { x: px - 4, y: py + 8, "text-anchor": "end" }, vmax.toFixed(2));
    txt(svg, { x: px - 4, y: py + ph, "text-anchor": "end" }, "0");
    const flat = A.amp < 1e-9;
    txt(svg, { x: px, y: py + ph + 18 }, flat ? "flat input stays flat in the interior" : `period-${method === 2 ? s : 2} pattern: amplitude ${A.amp.toFixed(3)}`).style.fill = css(flat ? "--good" : "--bad");
    txt(svg, { x: 8, y: 266 }, label()).style.fill = `rgb(${ink.join(",")})`;
    $("#s72FlRes").innerHTML = resCells([
      ["Method", ["Nearest", "Bilinear", "Transposed", "Pixel shuffle", "Resize + conv"][method], method === 2 ? `k = ${k}, s = ${s}` : "factor 2"],
      ["Amplitude (flat input)", A.amp < 1e-9 ? "0" : A.amp.toFixed(3), "(max − min) / mean in the interior"],
      ["Interior range", `${A.mn.toFixed(3)} – ${A.mx.toFixed(3)}`, `mean ${A.mean.toFixed(3)}`],
      ["Built-in pattern?", flat ? "no" : "yes", method === 2 ? (winit === 0 ? (k % s === 0 ? "s divides k" : "s does not divide k") : flat ? "all phase sums equal" : winit === 1 ? "kernel too short for factor s" : "each phase has its own sub-kernel") : method === 3 && !pinit ? "4 different sub-kernels" : "one kernel for every phase"]
    ]);
  }
  function init() {
    segInit("s72FlM", method, v => { method = +v; render(); });
    segInit("s72FlI", inp, v => { inp = +v; render(); });
    segInit("s72FlS", s, v => { s = +v; render(); });
    segInit("s72FlW", winit, v => { winit = +v; render(); });
    segInit("s72FlP", pinit, v => { pinit = +v; render(); });
    $("#s72FlK").addEventListener("input", e => { k = +e.target.value; render(); });
    $("#s72FlSeed").addEventListener("click", () => { seed += 1; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Convolutionalization (recap from 3.1)", "fc6 on 7 × 7 × 512 = a 7 × 7 conv with 4,096 filters; fc7 = 1 × 1. FCN replaces fc8 with a 1 × 1 conv to 21 classes. Any input size → a score grid at stride 32, all convolutions shared."],
  ["Why FCN beat patch classifiers", "Neighbouring windows overlap ~98%: a window per pixel recomputes each feature thousands of times. One pass computes each once (AlexNet: 22 ms for a 10 × 10 grid vs 120 ms as patches)."],
  ["Output stride", "Product of all strides (the jump): 32 for VGG-16. Perfect predictions at stride 32 cap VOC mean IoU at 86.1; at 16, 92.8; at 8, 96.4 (journal version)."],
  ["Thinnest object you can keep", "Width w at stride S: best cell coverage w/S. Below ~S/2 it is lost even by a perfect classifier; between S/2 and S it depends on alignment."],
  ["FCN-32s / 16s / 8s", "1 × 1 score layers on pool4 and pool3, added to 2× upsampled coarser scores. 59.4 → 62.4 → 62.7 mean IoU (CVPR, VOC 2011 val subset); 63.6 → 65.0 → 65.5 (journal)."],
  ["Zero-initialized skip layers", "New score layer = 0, so the fused model starts as the coarse one; its weight gradient is upstream error × non-zero input, so it still learns. Staged training: LR ÷ 100 per stage."],
  ["Whole-image training", "Equals a batch of all receptive-field patches. Loss sampling did not speed convergence; class balancing and augmentation were unnecessary on VOC. More data (+3.4) and full fine-tuning (45.4 → 59.4) mattered."],
  ["Per-pixel loss", "Softmax CE per pixel; ignore label 255 out of numerator and denominator. FCN's code sums (LR 1e-10, momentum 0.99, batch 1); PyTorch's mean divides by the sum of the weights of labelled pixels."],
  ["Transposed convolution", "Cᵀ of a strided conv = its input gradient, not an inverse. Output size (n − 1)s − 2p + k + a. Scatter view = zero insertion + stride-1 conv with the flipped kernel."],
  ["Checkerboard condition", "Flat input → phase t gets Σ w[t + ms]. All-equal weights: flat iff s divides k (k = 3, s = 2 gives 1, 2, 4 in 2D). Learned weights can break it even when s | k."],
  ["Bilinear kernel", "Factor f: k = 2f − f mod 2, w = 1 − |i − c| / f, c = (k − 1)/2. f = 2 → 0.25, 0.75, 0.75, 0.25. Every phase sums to 1; applied per class."],
  ["Resize-conv, pixel shuffle, CARAFE", "Resize + conv ties phases: flat stays flat for any weights. Pixel shuffle = transposed conv with k = r·k_L; init phases equal. CARAFE: predicted 5 × 5 softmax kernels, content-aware."]
];

/* ================= questions ================= */
const QS = [
  { id: "decap", type: "single", diff: 1,
    stem: "<p>FCN turns VGG-16 into a segmentation network for PASCAL VOC. What does it put in place of the 1,000-class classifier (fc8)?</p>",
    options: [
      ["A 7 × 7 convolution with 21 filters", "fc6 is the 7 × 7 convolution. The last layer reads one 4,096-vector per position, so a 1 × 1 kernel is all it needs."],
      ["A 1 × 1 convolution with 21 output channels (20 classes plus background), producing a score map", "Correct. The new layer scores every position of the fc7 map; upsampling and a per-pixel softmax follow."],
      ["Global average pooling followed by 21 outputs", "Average pooling would remove the positions, which is exactly what segmentation needs to keep."],
      ["A CRF over the 1,000 ImageNet scores", "FCN has no CRF; DeepLab v1 and v2 added one after the network (lesson 7.4)."]
    ], correct: [1],
    explain: "<p>The paper calls it decapitation: drop the final classifier, convert fc6 and fc7 to convolutions (same weights), append a 1 × 1 convolution with 21 channels, then upsample.</p>" },
  { id: "share", type: "single", diff: 1,
    stem: "<p>Why is one fully convolutional pass over a 500 × 500 image cheaper than classifying a 227 × 227 window around each of the corresponding output positions?</p>",
    options: [
      ["Overlapping windows share their convolutions, so each feature is computed once instead of once per window that contains it", "Correct. The paper measured 22 ms for a 10 × 10 grid against 1.2 ms per window, 120 ms for 100 windows."],
      ["The fully convolutional net uses a smaller backbone", "Same weights, same layers; only the input size changes."],
      ["It skips background regions", "It processes every pixel."],
      ["It runs at lower numerical precision", "Precision has nothing to do with it; the saving is structural."]
    ], correct: [0],
    explain: "<p>Math deep-dive M1: for VGG-16 at 512 × 512, one pass costs 92.5 G multiply-adds against 1,547 G for the 100 windows separately.</p>" },
  { id: "pole", type: "numeric", diff: 1,
    stem: "<p>A vertical pole 6 pixels wide lies entirely inside one column of 16-pixel cells. An ideal stride-16 predictor outputs, for each cell, the fraction covered by the pole. What is that fraction? Three decimals.</p>",
    answer: 0.375, tol: 0.004, unit: "",
    mistakes: { 0.188: "That is stride 32: 6/32.", 0.75: "That is stride 8: 6/8.", 0.5: "0.5 is the threshold the fraction would need to beat, not the fraction." },
    explain: "<p>\\(6/16 = 0.375 \\lt 0.5\\): after upsampling, background wins and the pole disappears, however good the classifier is.</p>" },
  { id: "ignore", type: "single", diff: 1,
    stem: "<p>PASCAL VOC labels thin bands along object borders and difficult regions with 255. How should the training loss treat these pixels?</p>",
    options: [
      ["As background, since they are not labelled as an object", "That trains a wrong label in a ring around every object and pulls boundaries inward."],
      ["As a 22nd class", "Void is not a visual category; a classifier for it would learn \"near a boundary\", which is useless at test time."],
      ["Excluded from the loss and from its normalization (an ignore index)", "Correct. In PyTorch, CrossEntropyLoss(ignore_index=255); the default ignore index is −100, so it must be set."],
      ["Weighted ten times higher because borders are hard", "They carry no label to learn from; weighting them only amplifies noise."]
    ], correct: [2],
    explain: "<p>The same pixels must also be excluded from the evaluation (lesson 7.1). A mismatch between the data loader, the loss and the metric is a common silent bug.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["A window classifier per pixel wins the ISBI membrane challenge (Ciresan et al.)", "Multi-scale ConvNet scene labelling (Farabet et al., TPAMI)", "FCN at CVPR", "FCN journal version with all-at-once training", "CARAFE content-aware upsampling"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>2012 → 2013 → 2015 → 2017 → 2019.</p>" },
  { id: "tsize", type: "numeric", diff: 2,
    stem: "<p>A transposed convolution has kernel 4, stride 2, padding 1 and no output padding. Its input is 25 × 25. What is the output size (one side)?</p>",
    answer: 50, tol: 0.1, unit: "px",
    mistakes: { 52: "You left out the padding: subtract 2p = 2.", 48: "You left out the kernel: (25 − 1) × 2 + 4 − 2.", 46: "Padding is subtracted once per side, 2p = 2, not 2p twice.", 51: "Output padding is 0 here." },
    explain: "<p>\\((25 - 1) \\cdot 2 - 2 \\cdot 1 + 4 = 50\\): exactly 2×, which is why \\(k = 4, s = 2, p = 1\\) is the standard 2× layer.</p>" },
  { id: "checker", type: "single", diff: 2,
    stem: "<p>A constant map goes through a transposed convolution whose weights are all equal. Which setting produces a checkerboard in the output's interior?</p>",
    options: [
      ["k = 4, s = 2", "s divides k: every output pixel receives 2 taps per axis."],
      ["k = 3, s = 2", "Correct: output pixels receive alternately 1 and 2 taps per axis, so 1, 2 or 4 in 2D."],
      ["k = 2, s = 2", "No overlap at all: every pixel receives exactly one tap."],
      ["k = 6, s = 3", "s divides k: 2 taps per axis everywhere."]
    ], correct: [1],
    explain: "<p>With equal weights the phase sums are equal exactly when \\(s\\) divides \\(k\\). With learned weights that is no longer enough: each phase has its own sub-kernel.</p>" },
  { id: "train", type: "multi", diff: 2,
    stem: "<p>Which statements about how FCN was trained are true? Select all that apply.</p>",
    options: [
      ["New score layers for pool4 and pool3 were initialized to zero.", "Correct. The fused model starts as the coarser one."],
      ["FCN-16s was initialized from FCN-32s and trained with a learning rate 100 times smaller.", "Correct, and the reference code divides by 100 again for FCN-8s (1e-10, 1e-12, 1e-14)."],
      ["Balancing the classes was necessary because three quarters of the pixels are background.", "The paper found class balancing unnecessary on VOC despite the imbalance."],
      ["Random mirroring and translation gave a large improvement.", "The paper reports no noticeable improvement from them."],
      ["Shift-and-stitch was used in the final model to reach stride 8.", "It was tried in preliminary experiments and dropped; stride 8 comes from skip fusion."],
      ["Sampling a random subset of pixels for the loss did not speed up convergence.", "Correct. It did not help per iteration and cost more time, so FCN trains on whole images."]
    ], correct: [0, 1, 5],
    explain: "<p>What did matter: more labelled data (8,498 SBD images: +3.4 points) and fine-tuning all layers (45.4 with only the classifier trained, 59.4 with all).</p>" },
  { id: "shape", type: "code", diff: 2,
    stem: "<p>This PyTorch skip fusion crashes with a shape error for a 500 × 375 input, using a VGG-16 backbone with \"same\" convolutions and <code>ceil_mode=True</code> pooling. Why, and what is the usual fix?</p><pre><code>s32 = self.score_fr(fc7)              # stride 32\nup  = self.up2(s32)                   # ConvTranspose2d(21, 21, 4, stride=2, padding=1)\ns16 = self.score_pool4(pool4) + up    # RuntimeError: sizes must match</code></pre>",
    options: [
      ["score_pool4 should be a 3 × 3 convolution", "A kernel size with \"same\" padding does not change the spatial size, so it cannot fix a size mismatch."],
      ["Pooling rounds sizes up (375 → 188 → 94 → 47 → 24 → 12), and fc6 as a 7 × 7 valid convolution shrinks the map further, so 2× the stride-32 map need not equal pool4's 24 rows. Crop or interpolate to pool4's exact size, or pad the input so the sizes line up.", "Correct. FCN used a large input padding plus crop layers; modern code pads to a multiple of 32 and keeps fc6 \"same\", or resizes to the skip's size."],
      ["Transposed convolutions cannot upsample by exactly 2", "With k = 4, s = 2, p = 1 they do: n → 2n."],
      ["The addition should be a concatenation", "Concatenation also needs equal spatial sizes."]
    ], correct: [1],
    explain: "<p>Without padding, a 7 × 7 valid fc6 on a 16 × 12 pool5 map leaves 10 × 6, and 2× gives 20 × 12, not pool4's 32 × 24. FCN's 100-pixel padding and crop offsets (5 for pool4) solve exactly this; FPN resizes to the lateral's size (lesson 6.6).</p>" },
  { id: "miou", type: "single", diff: 3,
    stem: "<p>FCN-16s → FCN-8s improved VOC mean IoU only from 62.4 to 62.7, yet the outputs look visibly sharper. What best explains this?</p>",
    options: [
      ["pool3 features are useless for segmentation", "Fused with the deep stream they improve detail; alone they score 9.2 mean IoU because their receptive field is small."],
      ["Mean IoU counts pixels; the pixels a finer stride fixes lie in thin bands along boundaries, a small fraction of all pixels, and recognition errors dominated at the time", "Correct. Even perfect predictions gain only 3.6 points from stride 16 to 8 (92.8 → 96.4), and FCN was far below both ceilings."],
      ["The 8× upsampling layer was not trained", "It was fixed to bilinear, as the final layer always was; that does not explain the small metric change."],
      ["Mean IoU is computed at stride 8, not at full resolution", "Evaluation is at full resolution."]
    ], correct: [1],
    explain: "<p>A boundary metric (boundary F-score, Boundary IoU) shows the gain. In the skip fusion widget the car's boundary distance falls 4× from stride 16 to 8 while its IoU moves from 0.968 to 0.992.</p>" },
  { id: "cew", type: "code", diff: 3,
    stem: "<p>Five pixels have labels (0, 0, 1, 255, 1). For the four labelled pixels the per-pixel cross-entropies are 0.105, 0.223, 1.204 and 0.511. What does this print (to two decimals)?</p><pre><code>crit = nn.CrossEntropyLoss(weight=torch.tensor([1.0, 3.0]), ignore_index=255)\nprint(crit(logits, target))</code></pre>",
    options: [
      ["0.51: the plain mean over the four labelled pixels", "That is the unweighted mean. With weights, the numerator becomes Σ w·ℓ."],
      ["0.68: Σ w·ℓ = 5.473 divided by the sum of the weights, 1 + 1 + 3 + 3 = 8", "Correct. PyTorch's weighted mean divides by the total weight of the non-ignored targets."],
      ["1.37: Σ w·ℓ divided by the number of labelled pixels, 4", "PyTorch divides by the sum of the weights, not the count."],
      ["1.09: Σ w·ℓ divided by all 5 pixels", "Ignored pixels are left out of the denominator as well."]
    ], correct: [1],
    explain: "<p>\\(0.105 + 0.223 + 3 \\cdot (1.204 + 0.511) = 5.473\\); \\(5.473 / 8 = 0.684\\). Switching between conventions changes the gradient scale (here by 2×) without any error message.</p>" },
  { id: "ps", type: "single", diff: 3,
    stem: "<p>For 2× upsampling of a 256-channel map to 256 channels, compare pixel shuffle (a 3 × 3 convolution to 4 × 256 channels at low resolution, then the shuffle) with nearest resize followed by a 3 × 3 convolution. Per output pixel, how do their multiply-adds compare?</p>",
    options: [
      ["Pixel shuffle is 4 times cheaper because it convolves at low resolution", "It convolves at low resolution, but to 4 times as many channels: the two factors cancel."],
      ["They are equal (589,824 each); pixel shuffle has 4 times the parameters and a 6 × 6 output-pixel field of view", "Correct. 9 · 256 · 1,024 / 4 = 9 · 256 · 256."],
      ["Resize-then-convolve is 4 times cheaper", "It runs on 4 times as many pixels; per output pixel the cost is the same."],
      ["Pixel shuffle is 2 times cheaper", "Count it: both are 589,824 multiply-adds per output pixel."]
    ], correct: [1],
    explain: "<p>ESPCN's \\(r^2\\) speed-up is against networks that upsample first and run every layer at high resolution, not against a single resize-then-convolve layer.</p>" },
  { id: "mom", type: "numeric", diff: 3,
    stem: "<p>The FCN journal version replaces 20-image gradient accumulation with momentum 0.9 by single-image steps. What momentum makes 20 single-image steps forget old gradients as fast as one 20-image step with momentum 0.9? Four decimals.</p>",
    answer: 0.9947, tol: 0.00015, unit: "",
    mistakes: { 0.99: "That is the rounded value the paper uses; the exact match is 0.9^(1/20).", 0.995: "Close; compute 0.9^(1/20) = 0.99475 more carefully.", 0.18: "0.9/20 divides instead of taking the 20th root.", 0.9: "Momentum per step must be higher when steps are 20 times more frequent." },
    explain: "<p>\\(\\beta'^{20} = 0.9 \\Rightarrow \\beta' = 0.9^{1/20} = 0.9947\\). The paper rounds it to 0.99; on the same 100,000 images that setting reached 63.6 mean IoU against 51.9 for accumulation.</p>" },
  { id: "sas", type: "single", diff: 3,
    stem: "<p>You want stride-8 outputs from a network with output stride 32 without retraining, using shift-and-stitch. How many forward passes does it take, and what single-pass network is it equivalent to?</p>",
    options: [
      ["4 passes; a network with the last two poolings removed", "4 = 32/8 is the factor per axis; shifts are needed along both axes."],
      ["16 passes; the same network with the strides of the last two poolings set to 1 and every later filter dilated accordingly", "Correct. (32/8)² = 16, and FCN showed shift-and-stitch equals \"rarefied\" (dilated) filters; DeepLab built on exactly that (lesson 7.4)."],
      ["16 passes; FCN-8s", "FCN-8s adds new information from finer layers; shift-and-stitch only samples the stride-32 function more densely."],
      ["1,024 passes; a network without any pooling", "1,024 = 32² gives stride 1, not 8."]
    ], correct: [1],
    explain: "<p>Every stitched output is exactly the classifier's prediction for the window at that offset, so it keeps the receptive field. FCN found the cost-to-improvement ratio worse than skip fusion.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "fcnw", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how FCN turns an ImageNet classifier into a semantic segmentation network, and what limits the quality of its output.",
    model: `<ul>
<li><b>Convolutionalization:</b> fc6 becomes a 7 × 7 convolution, fc7 a 1 × 1 convolution, fc8 is replaced by a 1 × 1 convolution to 21 classes. The network accepts any input size and outputs a score map at stride 32; neighbouring outputs share every convolution, so one pass replaces thousands of window evaluations.</li>
<li><b>Upsampling:</b> transposed convolutions initialized (and in the final layer fixed) to bilinear interpolation bring scores to full resolution; a per-pixel softmax cross-entropy with void pixels ignored trains everything end to end on whole images.</li>
<li><b>Skips:</b> 1 × 1 score layers on pool4 and pool3, zero-initialized, are added to the 2× upsampled coarser scores: FCN-16s and FCN-8s, 59.4 → 62.4 → 62.7 mean IoU on the VOC 2011 subset; 62.2 on VOC 2012 test at ~175 ms.</li>
<li><b>Limits:</b> the finest output is stride 8 and skips carry only 21 class scores with no processing after the merge, so boundaries stay coarse and thin structures can vanish; context is limited by an effective receptive field much smaller than the theoretical 404 px; pixels are labelled independently; no instances. Decoders (U-Net), dilation and pyramid pooling (DeepLab, PSPNet), CRFs and instance methods addressed these.</li>
</ul>`,
    must: ["fc layers as convolutions and shared computation", "In-network upsampling with bilinear initialization", "Skip fusion of finer score maps and why (what + where)"],
    nice: ["Whole-image training with an ignore label", "The paper's numbers (59.4 / 62.4 / 62.7, 62.2 test, 175 ms)"],
    senior: ["Output stride as a resolution budget and mean IoU hiding boundary gains", "What later architectures fixed, mapped to each limitation"],
    flags: ["Says FCN uses region proposals or a CRF", "Calls the transposed convolution an inverse of convolution", "Thinks the skips concatenate feature maps"],
    follow: ["Why add scores instead of features?", "What does a single score cell see, and where is its centre?", "Why did FCN stop at pool3?"] },
  { id: "tconvm", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the output size of a transposed convolution, show why it is the transpose of a strided convolution, and say exactly when it produces a checkerboard on a constant input. How do bilinear initialization and resize-then-convolve avoid it?",
    model: `<p><b>Transpose:</b> a strided convolution is \\(y = Cx\\), \\(C\\) sparse with the kernel at offset \\(s\\,i\\) in row \\(i\\). The transposed convolution computes \\(C^\\top z\\): each input stamps a scaled kernel copy at positions \\(s\\,j \\dots s\\,j + k - 1\\). That is also \\(\\partial L/\\partial x\\) of the strided convolution, which is how libraries implement it.</p>
<p><b>Size:</b> \\(n\\) inputs placed \\(s\\) apart span \\((n-1)s + 1\\); stamping \\(k\\) taps adds \\(k - 1\\); padding removes \\(p\\) per side; output padding \\(a \\lt s\\) picks among the input sizes the strided conv mapped to the same \\(n\\): \\((n-1)s - 2p + k + a\\).</p>
<p><b>Checkerboard:</b> on a constant input, output phase \\(t = o \\bmod s\\) receives \\(\\sum_m w[t + ms]\\). The output is flat iff all phase sums are equal. With equal weights that is iff \\(s \\mid k\\) (k = 3, s = 2 gives 1, 2 per axis and 1, 2, 4 in 2D). The bilinear kernel for factor \\(s\\) (\\(k = 2s\\), \\(w = 1 - |t - c|/s\\)) has every phase sum equal to 1: \\(w(t) + w(t+s) = 2 - (c - t + t + s - c)/s = 1\\). Learned weights can drift away from equal sums, so even \\(k = 4, s = 2\\) can learn artifacts.</p>
<p><b>Resize-then-convolve:</b> resizing a constant map gives a constant map; a stride-1 convolution then gives \\(\\sum w\\) everywhere, for any weights, because every output uses the full kernel. Pixel shuffle is a transposed convolution with \\(k = r k_L\\); initialize its \\(r^2\\) sub-kernels equal.</p>`,
    must: ["Matrix transpose / input-gradient view", "Correct output-size formula with p and a", "Phase-sum condition and s | k for equal weights"],
    nice: ["Proof that bilinear phase sums equal 1", "2D squaring of the unevenness"],
    senior: ["Why learning does not remove artifacts (s² independent sub-kernels)", "Pixel shuffle equivalence and equal-phase initialization"],
    flags: ["Calls it an inverse convolution", "Says k divisible by s guarantees no artifacts after training", "Wrong size formula"],
    follow: ["What is output padding for?", "Why does an argmax hide checkerboards in segmentation?", "Where do checkerboards appear in gradients?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your FCN-style segmenter's probability maps show a faint 2-pixel periodic ripple, and predicted boundaries sit consistently a few pixels to the right of and below the labels. Mean IoU looks fine. What do you check, in what order, and how do you fix each issue?",
    model: `<ul>
<li><b>Reproduce in isolation:</b> feed a constant image and a single bright square through the model (or through the decoder alone with constant features). A ripple on constant input is architectural; a shifted square is a geometry bug.</li>
<li><b>Ripple:</b> look for transposed convolutions with k not divisible by s (k = 3, s = 2), stacked 2× transposed convolutions, or pixel shuffle with independently initialized phases. Check the learned phase sums of each transposed kernel. Fix: resize-then-convolve, or k = 2s with bilinear init, or equal-phase init for pixel shuffle; also check strided 3 × 3 convolutions in the encoder, whose backward pass spreads gradients unevenly.</li>
<li><b>Shift:</b> compute the expected offset of the score grid (x = J·i + B, M2). Check crop offsets in skip fusion, padding that differs between training and export, and align_corners or half-pixel conventions that differ between training, ONNX/TensorRT export and post-processing. A consistent shift toward bottom-right of roughly half a stride is the signature of mixed conventions or cropping from the wrong side.</li>
<li><b>Measure:</b> mean IoU hides both; use a boundary F-score or Boundary IoU and the mean signed boundary offset on a validation set, before and after each fix.</li>
</ul>`,
    must: ["Separate the periodic artifact from the geometric shift", "Identify transposed conv / pixel shuffle causes and fixes", "Identify crop / padding / align_corners as shift causes"],
    nice: ["Constant-image and bright-square tests", "Check the export path, not only training code"],
    senior: ["Use a boundary metric and signed offset to verify", "Mention encoder strided convs as gradient checkerboard source"],
    flags: ["Adds more upsampling layers", "Blames the labels without checking the pipeline", "Accepts it because mean IoU is fine"],
    follow: ["How would you compute the expected offset for your network?", "What does align_corners=True change at the borders?", "Why can a k = 4, s = 2 layer still ripple after training?"] },
  { id: "lane", code: "S", label: "System design", diff: 3,
    prompt: "Design the output resolution and upsampling path of a semantic segmentation model for a 1920 × 1080 driving camera that must keep lane markings, poles and curbs, running at 30 frames per second on an embedded GPU.",
    model: `<ul>
<li><b>Requirement first:</b> a 12 cm lane marking at 20 m is about 10 px wide on this camera (60° field of view); poles similar. To survive at any alignment it needs an output stride of 8 or less at full resolution, or stride 4 if the input is downscaled 2× for speed.</li>
<li><b>Budget:</b> backbone at stride 32 for context (an efficient CNN from module 5), a light decoder that fuses stride-16 and stride-8 (and possibly stride-4) features. Pass features, not only scores (unlike FCN), with a 3 × 3 after each merge; channels reduced (64–128) at fine levels because cost scales with pixels.</li>
<li><b>Upsampler:</b> bilinear (or nearest) 2× plus convolution at each step: no checkerboards and fast on embedded runtimes; final logits upsampled bilinearly to full size. Avoid transposed convolutions with k not divisible by s; pixel shuffle for the last 2× if the runtime supports it efficiently.</li>
<li><b>Geometry:</b> crop/resize the input to multiples of 32 (e.g. 1920 × 1056 or a 1024 × 512 downscale), fix align_corners conventions across training and export, verify with a synthetic grid image.</li>
<li><b>Loss and metrics:</b> per-pixel CE with ignore index; class weights or a boundary-aware term for thin classes; report per-class IoU for lane/pole/curb and a boundary F-score, not only mean IoU; latency measured on the device.</li>
</ul>`,
    must: ["Derive the required stride from the thinnest class", "Decoder with fusion of finer features", "Artifact-free upsampler choice and size alignment"],
    nice: ["Channel reduction at fine levels with cost estimate", "Per-class / boundary metrics for thin classes"],
    senior: ["Trade input downscaling against output stride explicitly", "Export-path consistency (align_corners, padding)"],
    flags: ["Keeps stride 32 with bilinear upsampling", "Ignores latency or measures only FLOPs", "Uses only mean IoU"],
    follow: ["What changes if the input must be downscaled to 960 × 540?", "Would you add dilation instead of a decoder?", "How do you weight the thin classes in the loss?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss the FCN paper (CVPR 2015) and its journal version (TPAMI 2017): which design choices survived in modern segmentation models, which were dropped, and what the journal version changed.",
    model: `<ul>
<li><b>Survived:</b> fully convolutional networks on arbitrary input sizes; ImageNet pretraining with end-to-end fine-tuning (45.4 → 59.4 mean IoU); whole-image training with a per-pixel loss and an ignore label; skip connections from earlier layers; bilinear interpolation for upsampling (now usually fixed, plus convolutions).</li>
<li><b>Dropped or replaced:</b> summing only 21-channel score maps (decoders now pass features: U-Net, FPN-style necks); the 100-pixel input padding and crop layers (replaced by "same" layers and padding to a multiple of the stride); learned transposed convolutions as the main upsampler (often replaced by resize-then-convolve); the unnormalized loss with learning rates like 1e-10 (mean losses); VGG-16 backbones; stride 8 as the finest output (decoders reach stride 4 or full resolution).</li>
<li><b>Journal version:</b> heavy, online optimization (batch 1, momentum 0.99: 63.6 against 51.9 for 20-image accumulation with momentum 0.9), all-at-once training of FCN-8s with scaled skips (65.4 against 65.5 staged), better numbers (67.2 on VOC 2012 test, ~100 ms), and the analysis of upper bounds for down-sampled ground truth (86.1 at stride 32), concluding that recognition, not resolution, limited mean IoU then.</li>
<li><b>Critique:</b> mean IoU hides fine detail; skips are shallow; no context mechanism; per-pixel independence.</li>
</ul>`,
    must: ["At least three surviving choices with reasons", "At least two dropped choices and their replacements", "What the journal version changed"],
    nice: ["Numbers from both versions, labelled by version", "The upper-bound experiment and its conclusion"],
    senior: ["Critique of the evaluation (mean IoU and boundaries)", "Links to later work: U-Net, DeepLab, FPN, FCOS"],
    flags: ["Mixes up numbers between the two versions", "Claims FCN introduced dilated convolution as its main tool", "Claims FCN's upsampling layers were all learned in the released models"],
    follow: ["Why was batch 1 with high momentum better than accumulation?", "What does the stride-32 upper bound of 86.1 tell you?", "How would you modernize FCN-8s with minimal changes?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l02",
  setup() {
    if ($("#s72Os")) Os.init();
    if ($("#s72Fu")) Fu.init();
    if ($("#s72Tc")) Tc.init();
    if ($("#s72Fl")) Fl.init();
    Course.onTheme(() => { if ($("#s72Os")) Os.render(); if ($("#s72Fu")) Fu.render(); if ($("#s72Tc")) Tc.render(); if ($("#s72Fl")) Fl.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
