/* Lesson 0.2 · Why dense layers fail on images */
(function () {
"use strict";
const U = (typeof Course !== "undefined") ? Course.util : null;
const $ = U ? U.$ : null, css = U ? U.css : null, svgEl = U ? U.svgEl : null, segInit = U ? U.segInit : null;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const human = (n) => n >= 1e12 ? (n / 1e12).toFixed(1) + " T" : n >= 1e9 ? (n / 1e9).toFixed(2) + " B" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const bytesOf = (b) => b >= 1e12 ? (b / 1e12).toFixed(1) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e3).toFixed(1) + " KB";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
let rgbCtx = null;
function rgbOf(name) {
  if (!rgbCtx) rgbCtx = document.createElement("canvas").getContext("2d");
  rgbCtx.fillStyle = "#000"; rgbCtx.fillStyle = css(name) || "#888";
  const v = rgbCtx.fillStyle;
  if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
  const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
}
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
const rgbStr = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

/* exp, log, sin and cos written out, so that every browser produces the same training run */
const DM = (function () {
  const LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10, INV_LN2 = 1.4426950408889634;
  const buf = new DataView(new ArrayBuffer(8));
  const EC = [1]; for (let i = 1; i <= 13; i++) EC.push(EC[i - 1] / i);
  const pow2 = (k) => { buf.setUint32(0, (k + 1023) << 20); buf.setUint32(4, 0); return buf.getFloat64(0); };
  function exp(x) {
    if (x > 700) x = 700; if (x < -700) return 0;
    const k = Math.round(x * INV_LN2), r = (x - k * LN2_HI) - k * LN2_LO;
    let s = EC[13]; for (let i = 12; i >= 0; i--) s = s * r + EC[i];
    return s * pow2(k);
  }
  function log(x) {
    buf.setFloat64(0, x); const hi = buf.getUint32(0), e = ((hi >>> 20) & 0x7ff) - 1023;
    buf.setUint32(0, (hi & 0x800fffff) | (1023 << 20)); let m = buf.getFloat64(0), k = e;
    if (m > 1.4142135623730951) { m /= 2; k += 1; }
    const s = (m - 1) / (m + 1), s2 = s * s; let t = s, sum = 0;
    for (let i = 1; i <= 41; i += 2) { sum += t / i; t *= s2; }
    return 2 * sum + k * LN2_HI + k * LN2_LO;
  }
  const TWO_PI = 6.283185307179586, PI = 3.141592653589793;
  function sinr(x) { const x2 = x * x; let t = x, s = x; for (let i = 1; i <= 13; i++) { t = -t * x2 / ((2 * i) * (2 * i + 1)); s += t; } return s; }
  function cosr(x) { const x2 = x * x; let t = 1, s = 1; for (let i = 1; i <= 13; i++) { t = -t * x2 / ((2 * i - 1) * (2 * i)); s += t; } return s; }
  const red = (x) => { x = x - TWO_PI * Math.floor(x / TWO_PI); return x > PI ? x - TWO_PI : x; };
  return { exp, log, sin: (x) => sinr(red(x)), cos: (x) => cosr(red(x)) };
})();
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * DM.log(x)); s = r * DM.sin(2 * Math.PI * y); return r * DM.cos(2 * Math.PI * y); }; }

/* ================= 1. parameter cost (log bars) ================= */
const Cost = (function () {
  const st = { R: 224, C: 3, U: 4096, F: 64 };
  function rows(R, C, Uh, F) {
    const d = R * R * C;
    return [
      { label: `Dense, ${comma(Uh)} hidden units`, v: d * Uh + Uh, col: "--bad" },
      { label: `Dense, output map ${R}×${R}×${F}`, v: d * (R * R * F) + R * R * F, col: "--hot" },
      { label: `Conv 3×3, ${F} filters`, v: F * (C * 9 + 1), col: "--accent" }
    ];
  }
  function draw() {
    const { R, C, U: Uh, F } = st, rs = rows(R, C, Uh, F), d = R * R * C;
    const svg = $("#svgCost"); svg.innerHTML = "";
    const x0 = 12, x1 = 408, maxDec = 16, sx = (x1 - x0) / maxDec, line = css("--line"), mut = css("--muted"), ink = css("--ink");
    const X = (v) => x0 + Math.max(0, Math.log10(Math.max(v, 1))) * sx;
    for (let k = 0; k <= maxDec; k += 2) {
      svgEl("line", { x1: x0 + k * sx, y1: 14, x2: x0 + k * sx, y2: 196, stroke: line, "stroke-width": 1 }, svg);
      txt(svg, { x: x0 + k * sx, y: 212, "text-anchor": k === 0 ? "start" : k === maxDec ? "end" : "middle", class: "d2-n" }, ["1", "100", "10K", "1M", "100M", "10B", "1T", "100T", "10¹⁶"][k / 2], `fill:${mut}`);
    }
    rs.forEach((r, i) => {
      const y = 22 + i * 60;
      txt(svg, { x: x0, y: y + 4, class: "d2-t" }, r.label, `fill:${ink}`);
      svgEl("rect", { x: x0, y: y + 12, width: Math.max(2, X(r.v) - x0), height: 26, rx: 4, fill: css(r.col), "fill-opacity": 0.85 }, svg);
      const inside = X(r.v) - x0 > 150;
      txt(svg, { x: inside ? X(r.v) - 8 : X(r.v) + 8, y: y + 30, "text-anchor": inside ? "end" : "start", class: "d2-t" }, human(r.v) + " parameters", `fill:${inside ? css("--surface") : ink}`);
    });
    txt(svg, { x: x1, y: 230, "text-anchor": "end", class: "d2-n" }, "parameters, log scale (each grid line is 100× the last)", `fill:${mut}`);
    const dense = rs[0].v, conv = rs[2].v;
    $("#costInfo").innerHTML = `Input vector HWC = ${comma(d)} · dense layer: <b>${human(dense)}</b> weights, ${bytesOf(4 * dense)} in fp32 (${bytesOf(16 * dense)} with gradients and Adam's two moments) · dense to a same-size map: ${human(rs[1].v)} · conv: <b>${comma(conv)}</b> · dense ÷ conv ≈ ${human(dense / conv)}`;
    $("#costROut").textContent = R;
  }
  function init() {
    $("#costR").addEventListener("input", e => { st.R = +e.target.value; draw(); });
    segInit("costC", 3, v => { st.C = v; draw(); });
    segInit("costU", 4096, v => { st.U = v; draw(); });
    segInit("costF", 64, v => { st.F = v; draw(); });
    draw();
  }
  return { init, draw, rows };
})();

/* ================= 2. shift test ================= */
const Shift = (function () {
  const N = 20, K = 5, P0 = 7;
  const T = [[1,1,1,1,1],[1,0,0,0,0],[1,0,1,1,0],[1,0,1,0,0],[1,0,0,0,0]];
  const m = T.flat().reduce((a, b) => a + b, 0) / (K * K);
  const w = T.map(r => r.map(v => v - m));
  const peak = w.flat().reduce((a, v, i) => a + v * T.flat()[i], 0);
  const st = { dx: 0, dy: 0, mode: 0 };
  const zeros = () => Array.from({ length: N }, () => new Array(N).fill(0));
  const Wd = zeros(), Wa = zeros();
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) Wd[P0 + a][P0 + b] = w[a][b];
  for (let sy = -3; sy <= 3; sy++) for (let sx = -3; sx <= 3; sx++)
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) Wa[P0 + sy + a][P0 + sx + b] += w[a][b] / 49;
  function input(dx, dy) {
    const X = zeros();
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) X[P0 + dy + a][P0 + dx + b] = T[a][b];
    return X;
  }
  const dot = (A, B) => { let s = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) s += A[i][j] * B[i][j]; return s; };
  function convMap(X) {
    const M = [];
    for (let i = 0; i <= N - K; i++) { M.push([]); for (let j = 0; j <= N - K; j++) { let s = 0; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) s += w[a][b] * X[i + a][j + b]; M[i].push(s / peak); } }
    return M;
  }
  /* 49 dense units, each the template copied to one of the ±3 px positions; the output is their maximum */
  function bank(X) {
    let b = -Infinity;
    for (let sy = -3; sy <= 3; sy++) for (let sx = -3; sx <= 3; sx++) { let s = 0; for (let a = 0; a < K; a++) for (let c = 0; c < K; c++) s += w[a][c] * X[P0 + sy + a][P0 + sx + c]; if (s / peak > b) b = s / peak; }
    return b;
  }
  const denseOut = (mode, X) => mode === 0 ? dot(Wd, X) / peak : mode === 1 ? dot(Wa, X) / peak : bank(X);
  const NAMES = ["One dense unit", "One unit, averaged over ±3 px", "49 dense units, max"];
  function paint(canvas, f, opts = {}) {
    const g = canvas.getContext("2d"), s = canvas.width / N;
    g.globalAlpha = 1; g.fillStyle = css("--sunk"); g.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = f(i, j); if (v === null || v === 0) continue;
      if (opts.binary) { g.globalAlpha = 1; g.fillStyle = css("--ink"); }
      else { g.globalAlpha = Math.min(1, Math.abs(v) / (opts.scale || 1)); g.fillStyle = v > 0 ? css("--accent") : css("--bad"); }
      g.fillRect(j * s, i * s, s, s);
    }
    g.globalAlpha = 1; g.strokeStyle = css("--line"); g.lineWidth = 0.5;
    for (let k = 0; k <= N; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, N * s); g.stroke(); g.beginPath(); g.moveTo(0, k * s); g.lineTo(N * s, k * s); g.stroke(); }
    if (opts.box) { g.strokeStyle = css("--hot"); g.lineWidth = 2; g.setLineDash([4, 3]); g.strokeRect(opts.box[1] * s + 1, opts.box[0] * s + 1, opts.boxK * s - 2, opts.boxK * s - 2); g.setLineDash([]); }
  }
  function render() {
    const { dx, dy, mode } = st;
    $("#shDxOut").textContent = dx; $("#shDyOut").textContent = dy;
    const X = input(dx, dy), M = convMap(X);
    paint($("#shIn"), (i, j) => X[i][j], { binary: true, box: mode === 0 ? [P0, P0] : [P0 - 3, P0 - 3], boxK: mode === 0 ? K : K + 6 });
    const W = mode === 1 ? Wa : Wd;
    const wmax = Math.max(...W.flat().map(Math.abs));
    paint($("#shW"), (i, j) => W[i][j], { scale: wmax });
    paint($("#shConv"), (i, j) => { const a = i - 2, b = j - 2; return a >= 0 && b >= 0 && a <= N - K && b <= N - K ? M[a][b] : null; }, { scale: 1 });
    $("#shWCap").textContent = mode === 1 ? "Weights of the averaged unit: the template smeared over 49 positions" : mode === 2 ? "Weights of the middle unit; the other 48 are shifted copies" : "Weights of the dense unit: the template at the training position";
    const dense = denseOut(mode, X);
    let best = -Infinity, bi = 0, bj = 0; M.forEach((r, i) => r.forEach((v, j) => { if (v > best) { best = v; bi = i; bj = j; } }));
    const nW = mode === 2 ? 49 * N * N : N * N;
    $("#shRes").innerHTML = resHTML([
      [NAMES[mode], dense.toFixed(2), `${comma(nW)} weights to learn`],
      ["Convolution, at the pattern", M[P0 + dy][P0 + dx].toFixed(2), `25 weights, slid over all ${(N - K + 1) ** 2} positions`],
      ["Convolution, strongest response", best.toFixed(2), `at x = ${bj + 2}, y = ${bi + 2}`]
    ]);
    chart();
  }
  function chart() {
    const svg = $("#svgShift"); svg.innerHTML = "";
    const x0 = 34, x1 = 410, y0 = 46, y1 = 186, lo = -0.4, hi = 1.1, line = css("--line"), mut = css("--muted"), ink = css("--ink");
    const X = (dx) => x0 + (dx + 7) / 15 * (x1 - x0), Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    [-0.4, 0, 0.5, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": v === 0 ? 1.2 : 0.6 }, svg);
      txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "d2-n" }, v.toFixed(1), `fill:${mut}`);
    });
    for (let dx = -6; dx <= 8; dx += 2) txt(svg, { x: X(dx), y: y1 + 15, "text-anchor": "middle", class: "d2-n" }, (dx > 0 ? "+" : "") + dx, `fill:${mut}`);
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "d2-n" }, `horizontal shift in px (vertical shift ${st.dy})`, `fill:${mut}`);
    const series = [
      [NAMES[st.mode], css("--bad"), dx => denseOut(st.mode, input(dx, st.dy)), ""],
      ["Convolution, max over the map", css("--accent"), dx => Math.max(...convMap(input(dx, st.dy)).flat()), "5 4"]
    ];
    series.forEach(([name, color, f, dash], k) => {
      let d = "";
      for (let dx = -7; dx <= 8; dx++) d += (dx === -7 ? "M" : "L") + X(dx).toFixed(1) + "," + Y(f(dx)).toFixed(1);
      svgEl("path", { d, fill: "none", stroke: color, "stroke-width": 2.2, "stroke-dasharray": dash }, svg);
      const ly = 10 + k * 16;
      svgEl("line", { x1: x0, y1: ly, x2: x0 + 22, y2: ly, stroke: color, "stroke-width": 2.5, "stroke-dasharray": dash }, svg);
      txt(svg, { x: x0 + 28, y: ly + 4, class: "d2-n" }, name, `fill:${ink}`);
    });
    svgEl("line", { x1: X(st.dx), y1: y0, x2: X(st.dx), y2: y1, stroke: ink, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
  }
  function setShift(dx, dy) {
    st.dx = Math.max(-7, Math.min(8, dx)); st.dy = Math.max(-7, Math.min(8, dy));
    $("#shDx").value = st.dx; $("#shDy").value = st.dy; render();
  }
  function init() {
    $("#shDx").addEventListener("input", e => setShift(+e.target.value, st.dy));
    $("#shDy").addEventListener("input", e => setShift(st.dx, +e.target.value));
    segInit("shMode", 0, v => { st.mode = v; render(); });
    $("#shReset").addEventListener("click", () => setShift(0, 0));
    $("#shIn").addEventListener("click", e => {
      const r = e.currentTarget.getBoundingClientRect();
      const j = Math.floor((e.clientX - r.left) / r.width * N), i = Math.floor((e.clientY - r.top) / r.height * N);
      setShift(j - 2 - P0, i - 2 - P0);
    });
    render();
  }
  return { init, render, input, denseOut, convMap };
})();

/* ================= 3. pixel permutation ================= */
const Perm = (function () {
  const S = 28;
  let seed = 7, perm = null, digits = [];
  /* digits drawn from line segments, so every browser gets the same pixels */
  const GLYPH = {
    "3": [[8, 6], [14, 5], [19, 7], [20, 11], [17, 14], [12, 14], [17, 14], [21, 17], [21, 21], [17, 23], [11, 23], [7, 21]],
    "7": [[7, 6], [21, 6], [17, 13], [13, 23]]
  };
  function segDist(px, py, a, b) {
    const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy;
    let t = L ? ((px - a[0]) * vx + (py - a[1]) * vy) / L : 0; t = Math.max(0, Math.min(1, t));
    const dx = px - a[0] - t * vx, dy = py - a[1] - t * vy; return Math.sqrt(dx * dx + dy * dy);
  }
  function drawDigit(ch) {
    const pts = GLYPH[ch], a = new Float64Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d = 1e9; for (let k = 0; k + 1 < pts.length; k++) d = Math.min(d, segDist(x + 0.5, y + 0.5, pts[k], pts[k + 1]));
      a[y * S + x] = Math.max(0, Math.min(1, (2.2 - d) / 1.2));
    }
    return a;
  }
  function makePerm(sd) {
    const r = rngU(sd), p = Array.from({ length: S * S }, (_, i) => i);
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    return p;
  }
  const permute = (a, p) => { const o = new Float64Array(a.length); for (let j = 0; j < a.length; j++) o[j] = a[p[j]]; return o; };
  const unpermute = (a, p) => { const o = new Float64Array(a.length); for (let j = 0; j < a.length; j++) o[p[j]] = a[j]; return o; };
  function neighborCorr(a) {
    let n = 0, mx = 0, my = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S - 1; x++) { mx += a[y * S + x]; my += a[y * S + x + 1]; n++; }
    mx /= n; my /= n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S - 1; x++) { const u = a[y * S + x] - mx, v = a[y * S + x + 1] - my; sxy += u * v; sxx += u * u; syy += v * v; }
    return sxy / Math.sqrt(sxx * syy || 1);
  }
  /* cosine similarity of the two digits' pixel vectors: what an MLP's dot products see; no permutation changes it */
  function cosine(a, b) { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return ab / Math.sqrt(aa * bb); }
  function paint(canvas, a) {
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = S;
    const tg = tmp.getContext("2d"), img = tg.createImageData(S, S), bg = rgbOf("--sunk"), fg = rgbOf("--ink");
    for (let i = 0; i < S * S; i++) { const c = mix(bg, fg, a[i]); img.data[4 * i] = c[0]; img.data[4 * i + 1] = c[1]; img.data[4 * i + 2] = c[2]; img.data[4 * i + 3] = 255; }
    tg.putImageData(img, 0, 0);
    const g = canvas.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(tmp, 0, 0, canvas.width, canvas.height);
  }
  function stats(sd) {
    const p = makePerm(sd), ds = [drawDigit("3"), drawDigit("7")];
    return { corr: ds.map(a => [neighborCorr(a), neighborCorr(permute(a, p))]), exact: ds.every(a => unpermute(permute(a, p), p).every((v, i) => v === a[i])),
      cos: [cosine(ds[0], ds[1]), cosine(permute(ds[0], p), permute(ds[1], p))] };
  }
  function render() {
    const undo = $("#pmUndo").checked, grid = $("#pmGrid");
    if (!grid.children.length) {
      grid.innerHTML = digits.map((_, k) => `<figure><canvas id="pmO${k}" width="168" height="168" aria-label="Original digit ${k ? 7 : 3}"></canvas><figcaption class="figcap">“${k ? 7 : 3}”, original</figcaption></figure><figure><canvas id="pmP${k}" width="168" height="168" aria-label="The same digit with its pixels permuted"></canvas><figcaption class="figcap" id="pmC${k}"></figcaption></figure>`).join("");
    }
    const parts = [];
    digits.forEach((a, k) => {
      const p = permute(a, perm), shown = undo ? unpermute(p, perm) : p;
      paint($("#pmO" + k), a); paint($("#pmP" + k), shown);
      $("#pmC" + k).textContent = undo ? `“${k ? 7 : 3}”, permuted, then restored` : `“${k ? 7 : 3}”, same permutation`;
      parts.push(`“${k ? 7 : 3}”: neighbour correlation ${neighborCorr(a).toFixed(2)} → ${neighborCorr(shown).toFixed(2)}`);
    });
    const shownA = undo ? digits[0] : permute(digits[0], perm), shownB = undo ? digits[1] : permute(digits[1], perm);
    $("#pmInfo").innerHTML = `Permutation #${seed - 6} · ${parts.join(" · ")} · cosine similarity of the two digits' pixel vectors: ${cosine(digits[0], digits[1]).toFixed(3)} → ${cosine(shownA, shownB).toFixed(3)} · the inverse restores every pixel exactly`;
  }
  function init() {
    digits = [drawDigit("3"), drawDigit("7")];
    perm = makePerm(seed);
    $("#pmNew").addEventListener("click", () => { seed++; perm = makePerm(seed); render(); });
    $("#pmUndo").addEventListener("change", render);
    render();
  }
  return { init, render, stats };
})();

/* ================= 4. live lab: MLP against CNN ================= */
const LabCore = (function () {
  const S = 12, NPIX = S * S, NC = 4, K = 3, XMAX = 2, NOISE = 0.2, STEPS = 800, BS = 16, LR = 0.003, H = 64, C1 = 6, C2 = 8, NTEST = 500, MAXSHIFT = 7;
  const MOTIFS = [[0,1,0, 1,1,1, 0,1,0], [1,0,1, 0,1,0, 1,0,1], [1,1,1, 0,1,0, 0,1,0], [1,0,0, 1,0,0, 1,1,1]];
  const NAMES = ["plus", "X", "T", "L"];
  /* an example: a class, a position (left part of the image only), an amplitude and a noise field */
  function makeSet(n, seed) {
    const u = rngU(seed), g = gauss(rngU(seed * 3 + 1)), out = [];
    for (let i = 0; i < n; i++) {
      const y = Math.floor(u() * NC), x0 = Math.floor(u() * (XMAX + 1)), y0 = Math.floor(u() * (S - K + 1)), a = 0.8 + 0.4 * u();
      const nz = new Float64Array(NPIX); for (let p = 0; p < NPIX; p++) nz[p] = NOISE * g();
      out.push({ y, x0, y0, a, nz });
    }
    return out;
  }
  /* the shape moves right by `shift` pixels; the noise stays where it is */
  function render(e, shift, perm) {
    const X = Float64Array.from(e.nz), m = MOTIFS[e.y], xs = e.x0 + shift;
    for (let r = 0; r < K; r++) for (let c = 0; c < K; c++) if (m[r * K + c]) X[(e.y0 + r) * S + xs + c] += e.a;
    if (!perm) return X;
    const P = new Float64Array(NPIX); for (let j = 0; j < NPIX; j++) P[j] = X[perm[j]]; return P;
  }
  function makePerm(seed) { const u = rngU(seed), p = Array.from({ length: NPIX }, (_, i) => i); for (let i = NPIX - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; }
  const Pm = (n) => ({ w: new Float64Array(n), g: new Float64Array(n), m: new Float64Array(n), v: new Float64Array(n) });
  const initN = (p, std, g) => { for (let i = 0; i < p.w.length; i++) p.w[i] = std * g(); };
  /* MLP: 144 → 64 ReLU → 4 */
  function makeMLP(seed, perm) {
    const g = gauss(rngU(seed));
    const W1 = Pm(H * NPIX), b1 = Pm(H), W2 = Pm(NC * H), b2 = Pm(NC);
    initN(W1, Math.sqrt(2 / NPIX), g); initN(W2, Math.sqrt(1 / H), g);
    if (perm) { /* the same weights with their columns permuted like the pixels (M3) */
      const o = Float64Array.from(W1.w); for (let a = 0; a < H; a++) for (let j = 0; j < NPIX; j++) W1.w[a * NPIX + j] = o[a * NPIX + perm[j]];
    }
    return { kind: "mlp", W1, b1, W2, b2, params: [W1, b1, W2, b2], h: new Float64Array(H), lo: new Float64Array(NC) };
  }
  function mlpF(n, X) {
    const h = n.h, lo = n.lo, W1 = n.W1.w;
    for (let a = 0; a < H; a++) { let s = n.b1.w[a]; const o = a * NPIX; for (let k = 0; k < NPIX; k++) s += W1[o + k] * X[k]; h[a] = s > 0 ? s : 0; }
    for (let c = 0; c < NC; c++) { let s = n.b2.w[c]; for (let a = 0; a < H; a++) s += n.W2.w[c * H + a] * h[a]; lo[c] = s; }
    return lo;
  }
  function mlpB(n, X, d) {
    const h = n.h, G1 = n.W1.g;
    for (let c = 0; c < NC; c++) { n.b2.g[c] += d[c]; for (let a = 0; a < H; a++) n.W2.g[c * H + a] += d[c] * h[a]; }
    for (let a = 0; a < H; a++) { if (h[a] <= 0) continue; let dh = 0; for (let c = 0; c < NC; c++) dh += d[c] * n.W2.w[c * H + a]; n.b1.g[a] += dh; const o = a * NPIX; for (let k = 0; k < NPIX; k++) G1[o + k] += dh * X[k]; }
  }
  /* CNN: 3×3 conv (6 filters) → ReLU → 3×3 conv (8) → ReLU → global max pool → linear (4); no padding */
  function makeCNN(seed) {
    const g = gauss(rngU(seed)), n = { kind: "cnn" };
    n.K1 = Pm(C1 * 9); n.b1 = Pm(C1); initN(n.K1, Math.sqrt(2 / 9), g);
    n.K2 = Pm(C2 * C1 * 9); n.b2 = Pm(C2); initN(n.K2, Math.sqrt(2 / (9 * C1)), g);
    n.Wo = Pm(NC * C2); n.bo = Pm(NC); initN(n.Wo, Math.sqrt(1 / C2), g);
    n.params = [n.K1, n.b1, n.K2, n.b2, n.Wo, n.bo];
    n.S1 = S - 2; n.S2 = S - 4;
    n.A1 = new Float64Array(C1 * n.S1 * n.S1); n.A2 = new Float64Array(C2 * n.S2 * n.S2);
    n.z = new Float64Array(C2); n.am = new Int32Array(C2); n.lo = new Float64Array(NC);
    return n;
  }
  function cnnF(n, X) {
    const S1 = n.S1, S2 = n.S2, A1 = n.A1, A2 = n.A2, K1 = n.K1.w, K2 = n.K2.w;
    for (let c = 0; c < C1; c++) for (let i = 0; i < S1; i++) for (let j = 0; j < S1; j++) { let s = n.b1.w[c]; for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) s += K1[c * 9 + u * 3 + v] * X[(i + u) * S + j + v]; A1[(c * S1 + i) * S1 + j] = s > 0 ? s : 0; }
    for (let c = 0; c < C2; c++) for (let i = 0; i < S2; i++) for (let j = 0; j < S2; j++) { let s = n.b2.w[c]; for (let q = 0; q < C1; q++) { const ko = (c * C1 + q) * 9, ao = q * S1 * S1; for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) s += K2[ko + u * 3 + v] * A1[ao + (i + u) * S1 + j + v]; } A2[(c * S2 + i) * S2 + j] = s > 0 ? s : 0; }
    for (let c = 0; c < C2; c++) { let b = 0, bi = c * S2 * S2; for (let p = 0; p < S2 * S2; p++) { const v = A2[c * S2 * S2 + p]; if (v > b || p === 0) { b = v; bi = c * S2 * S2 + p; } } n.z[c] = b; n.am[c] = bi; }
    for (let k = 0; k < NC; k++) { let s = n.bo.w[k]; for (let c = 0; c < C2; c++) s += n.Wo.w[k * C2 + c] * n.z[c]; n.lo[k] = s; }
    return n.lo;
  }
  function cnnB(n, X, d) {
    const S1 = n.S1, S2 = n.S2, dz = new Float64Array(C2), dA1 = new Float64Array(C1 * S1 * S1);
    for (let k = 0; k < NC; k++) { n.bo.g[k] += d[k]; for (let c = 0; c < C2; c++) { n.Wo.g[k * C2 + c] += d[k] * n.z[c]; dz[c] += d[k] * n.Wo.w[k * C2 + c]; } }
    for (let c = 0; c < C2; c++) {
      if (n.z[c] <= 0 || dz[c] === 0) continue;
      const idx = n.am[c] - c * S2 * S2, i = (idx / S2) | 0, j = idx % S2, gd = dz[c];
      n.b2.g[c] += gd;
      for (let q = 0; q < C1; q++) { const ko = (c * C1 + q) * 9, ao = q * S1 * S1; for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) { const ai = ao + (i + u) * S1 + j + v; n.K2.g[ko + u * 3 + v] += gd * n.A1[ai]; dA1[ai] += gd * n.K2.w[ko + u * 3 + v]; } }
    }
    for (let c = 0; c < C1; c++) for (let i = 0; i < S1; i++) for (let j = 0; j < S1; j++) { const ai = (c * S1 + i) * S1 + j, gd = dA1[ai]; if (gd === 0 || n.A1[ai] <= 0) continue; n.b1.g[c] += gd; for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) n.K1.g[c * 9 + u * 3 + v] += gd * X[(i + u) * S + j + v]; }
  }
  const fwd = (n, X) => n.kind === "mlp" ? mlpF(n, X) : cnnF(n, X);
  const bwd = (n, X, d) => n.kind === "mlp" ? mlpB(n, X, d) : cnnB(n, X, d);
  function lossGrad(lo, y) { let mx = -1e30; for (const v of lo) if (v > mx) mx = v; let s = 0; const p = new Float64Array(NC); for (let k = 0; k < NC; k++) { p[k] = DM.exp(lo[k] - mx); s += p[k]; } for (let k = 0; k < NC; k++) p[k] = (p[k] / s - (k === y ? 1 : 0)) / BS; return p; }
  function adam(n) {
    const b1 = 0.9, b2 = 0.999; n.p1 = (n.p1 || 1) * b1; n.p2 = (n.p2 || 1) * b2;
    const c1 = 1 - n.p1, c2 = 1 - n.p2;
    for (const p of n.params) { const w = p.w, g = p.g, m = p.m, v = p.v; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= LR * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); g[j] = 0; } }
  }
  const argmax = (lo) => { let b = 0; for (let k = 1; k < lo.length; k++) if (lo[k] > lo[b]) b = k; return b; };
  function acc(n, set, shift, perm) { let ok = 0; for (const e of set) if (argmax(fwd(n, render(e, shift, perm))) === e.y) ok++; return ok / set.length; }
  const nParams = (n) => n.params.reduce((t, p) => t + p.w.length, 0);
  const TESTS = {};
  const testSet = (seed) => TESTS[seed] || (TESTS[seed] = makeSet(NTEST, seed * 977 + 13));
  /* one training job: both models see the same batches */
  function job(N, seed, permOn) {
    const perm = permOn ? makePerm(seed * 7 + 5) : null, train = makeSet(N, seed * 101 + N);
    return { N, seed, permOn, perm, train, trainX: train.map(e => render(e, 0, perm)), test: testSet(seed),
      nets: [makeMLP(seed * 13 + 1, perm), makeCNN(seed * 13 + 2)], u: rngU(seed * 31 + N), t: 0, shifts: [[], []], trainAcc: null };
  }
  function step(J) {
    const idx = []; for (let b = 0; b < BS; b++) idx.push(Math.floor(J.u() * J.N));
    for (const n of J.nets) { for (const i of idx) { const lo = fwd(n, J.trainX[i]); bwd(n, J.trainX[i], lossGrad(lo, J.train[i].y)); } adam(n); }
    J.t++;
  }
  /* after training: training accuracy, then one test shift per call; true when done */
  function evalNext(J) {
    if (!J.trainAcc) { J.trainAcc = J.nets.map(n => acc(n, J.train, 0, J.perm)); return false; }
    if (J.shifts[0].length <= MAXSHIFT) { const s = J.shifts[0].length; J.nets.forEach((n, k) => J.shifts[k].push(acc(n, J.test, s, J.perm))); }
    return J.shifts[0].length > MAXSHIFT;
  }
  function runAll(N, seed, permOn) { const J = job(N, seed, permOn); while (J.t < STEPS) step(J); while (!evalNext(J)); return J; }
  return { S, NPIX, K, NC, XMAX, STEPS, MAXSHIFT, NAMES, NTEST, makeSet, render, makePerm, job, step, evalNext, runAll, nParams, testSet, makeMLP, makeCNN };
})();

const Lab = (function () {
  const L = LabCore, SIZES = [100, 300, 1000, 3000];
  const st = { N: 1000, perm: 0, shift: 0, seed: 1 };
  let res = {}, J = null, queue = [], raf = 0;
  const key = (perm, N) => perm + ":" + N;
  const NP = [L.nParams(L.makeMLP(1)), L.nParams(L.makeCNN(1))];
  function start(N) { J = L.job(N, st.seed, !!st.perm); }
  function frame() {
    const t0 = performance.now();
    while (J && performance.now() - t0 < 14) {
      if (J.t < L.STEPS) L.step(J);
      else if (L.evalNext(J)) { res[key(J.permOn ? 1 : 0, J.N)] = J; J = null; if (queue.length) start(queue.shift()); }
    }
    render();
    if (J) raf = requestAnimationFrame(frame); else { raf = 0; buttons(false); }
  }
  function run(list) { if (J || !list.length) return; queue = list.slice(); start(queue.shift()); buttons(true); render(); raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; queue = []; buttons(false); }
  function buttons(busy) { const a = $("#d2Run"), b = $("#d2All"), c = $("#d2Seed"); if (!a) return; a.disabled = busy; b.disabled = busy; c.disabled = busy; a.textContent = busy ? "Training…" : "Train this size"; }
  function paintImg(canvas, X) {
    const g = canvas.getContext("2d"), n = L.S, s = canvas.width / n, bg = rgbOf("--sunk"), fg = rgbOf("--ink"), neg = rgbOf("--accent");
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = X[i * n + j], c = v >= 0 ? mix(bg, fg, Math.min(1, v / 1.1)) : mix(bg, neg, Math.min(1, -v / 0.6));
      g.fillStyle = rgbStr(c); g.fillRect(j * s, i * s, Math.ceil(s), Math.ceil(s));
    }
  }
  function samples() {
    const perm = st.perm ? L.makePerm(st.seed * 7 + 5) : null, test = L.testSet(st.seed);
    const ex = []; for (let c = 0; c < L.NC; c++) ex.push(test.find(e => e.y === c));
    ex.forEach((e, c) => paintImg($("#d2Ex" + c), L.render(e, 0, perm)));
    paintImg($("#d2ExS"), L.render(ex[0], st.shift, perm));
    $("#d2ExSCap").textContent = `“plus”, moved ${st.shift} px right`;
  }
  function axes(svg, title, xlab) {
    const x0 = 40, x1 = 342, y0 = 40, y1 = 196, line = css("--line"), mut = css("--muted"), ink = css("--ink"), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "d2-t" }, title, `fill:${ink}`);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.6, "stroke-dasharray": v === 0.25 ? "3 3" : "" }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "d2-n" }, Math.round(v * 100) + "%", `fill:${mut}`); });
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "d2-n" }, xlab, `fill:${mut}`);
    return { x0, x1, y0, y1, Y, mut, ink };
  }
  function chartSize() {
    const svg = $("#svgD2Size"); svg.innerHTML = "";
    const A = axes(svg, "test accuracy, shapes at their training columns", "training images (log scale)");
    const X = (N) => A.x0 + (Math.log10(N) - 2) / (Math.log10(3000) - 2) * (A.x1 - A.x0);
    txt(svg, { x: A.x1, y: A.Y(0.25) - 4, "text-anchor": "end", class: "d2-n" }, "chance", `fill:${A.mut}`);
    SIZES.forEach(N => txt(svg, { x: X(N), y: A.y1 + 15, "text-anchor": "middle", class: "d2-n" }, comma(N), `fill:${A.mut}`));
    [[0, "--hot"], [1, "--accent"]].forEach(([k, cv]) => [0, 1].forEach(pm => {
      const pts = SIZES.map(N => res[key(pm, N)]).filter(Boolean).map(r => [X(r.N), A.Y(r.shifts[k][0])]);
      if (!pts.length) return;
      const col = css(cv);
      if (pts.length > 1) svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": pm ? "5 4" : "" }, svg);
      pts.forEach(p => svgEl(pm ? "rect" : "circle", pm ? { x: p[0] - 3.5, y: p[1] - 3.5, width: 7, height: 7, fill: col } : { cx: p[0], cy: p[1], r: 4, fill: col }, svg));
    }));
    svgEl("line", { x1: X(st.N), y1: A.y0, x2: X(st.N), y2: A.y1, stroke: A.ink, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
  }
  function chartShift() {
    const svg = $("#svgD2Shift"); svg.innerHTML = "";
    const r = res[key(st.perm, st.N)];
    const A = axes(svg, r ? `test accuracy by shift (${comma(st.N)} images${st.perm ? ", permuted" : ""})` : "test accuracy by shift (train this size first)", "shape moved right, px");
    const X = (s) => A.x0 + s / L.MAXSHIFT * (A.x1 - A.x0), edge = L.S - L.K - L.XMAX - 1; /* from this shift on, some test shapes touch the right edge */
    svgEl("rect", { x: X(edge - 0.5), y: A.y0, width: X(L.MAXSHIFT) - X(edge - 0.5), height: A.y1 - A.y0, fill: css("--sunk"), "fill-opacity": 0.7 }, svg);
    txt(svg, { x: X(L.MAXSHIFT) - 2, y: A.y0 + 12, "text-anchor": "end", class: "d2-n" }, "at the edge", `fill:${A.mut}`);
    for (let s = 0; s <= L.MAXSHIFT; s++) txt(svg, { x: X(s), y: A.y1 + 15, "text-anchor": "middle", class: "d2-n" }, s, `fill:${A.mut}`);
    if (r) [[0, "--hot"], [1, "--accent"]].forEach(([k, cv]) => {
      const col = css(cv), pts = r.shifts[k].map((v, s) => [X(s), A.Y(v)]);
      svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": st.perm ? "5 4" : "" }, svg);
      pts.forEach(p => svgEl("circle", { cx: p[0], cy: p[1], r: 3, fill: col }, svg));
    });
    svgEl("line", { x1: X(st.shift), y1: A.y0, x2: X(st.shift), y2: A.y1, stroke: A.ink, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
  }
  function render() {
    $("#d2ShiftOut").textContent = st.shift;
    samples(); chartSize(); chartShift();
    const mut = css("--muted");
    $("#d2Leg").innerHTML = [[`MLP (${comma(NP[0])} parameters)`, css("--hot"), "solid"], [`CNN (${comma(NP[1])} parameters)`, css("--accent"), "solid"], ["solid: original pixels", mut, "solid"], ["dashed: permuted pixels", mut, "dashed"]]
      .map(([l, c, d]) => `<span class="rs-key"><i style="border-top:2px ${d} ${c}"></i>${l}</span>`).join("");
    const r = res[key(st.perm, st.N)];
    if (J) {
      const done = J.t >= L.STEPS;
      $("#d2Res").innerHTML = resHTML([["Training", `${comma(J.N)} images`, done ? `evaluating ${L.NTEST} test images at every shift` : `step ${J.t} of ${L.STEPS} (batches of 16)`], ["Still to train", queue.length ? queue.map(comma).join(", ") : "–", J.permOn ? "permuted pixels" : "original pixels"]]);
    } else if (r) {
      const s = st.shift;
      $("#d2Res").innerHTML = resHTML([
        ["MLP", pct(r.shifts[0][s]), `test, shift ${s} · ${pct(r.shifts[0][0])} unshifted · training set ${pct(r.trainAcc[0])}`],
        ["CNN", pct(r.shifts[1][s]), `test, shift ${s} · ${pct(r.shifts[1][0])} unshifted · training set ${pct(r.trainAcc[1])}`]
      ]);
    } else {
      $("#d2Res").innerHTML = resHTML([["Not trained yet", `${comma(st.N)} images`, `${st.perm ? "permuted" : "original"} pixels, seed ${st.seed}`]]);
    }
    $("#d2SeedOut").textContent = st.seed;
  }
  function init() {
    segInit("d2N", st.N, v => { st.N = v; render(); });
    segInit("d2Perm", 0, v => { st.perm = v; render(); });
    $("#d2Shift").addEventListener("input", e => { st.shift = +e.target.value; render(); });
    $("#d2Run").addEventListener("click", () => run([st.N]));
    $("#d2All").addEventListener("click", () => run(SIZES.filter(N => !res[key(st.perm, N)])));
    $("#d2Seed").addEventListener("click", () => { st.seed++; res = {}; render(); });
    Course.onCleanup(stop);
    render();
  }
  return { init, render };
})();

/* ================= 5. from a dense matrix to a convolution ================= */
const Toep = (function () {
  const n = 12;
  const st = { stage: 0, r: 1, circ: true, seed: 3 };
  let W0 = null, x0 = null;
  function draw(seed) { const g = gauss(rngU(seed * 17 + 1)); W0 = Array.from({ length: n }, () => Array.from({ length: n }, () => g() * 0.6)); const gx = gauss(rngU(seed * 29 + 7)); x0 = Array.from({ length: n }, () => gx()); }
  const off = (i, j, circ) => { let d = i - j; if (circ) { d = ((d % n) + n) % n; if (d > n / 2) d -= n; } return d; };
  const inBand = (i, j, r, circ) => Math.abs(off(i, j, circ)) <= r;
  function matrix(stage, r, circ) {
    if (stage === 0) return W0.map(row => row.slice());
    const M = W0.map((row, i) => row.map((v, j) => inBand(i, j, r, circ) ? v : 0));
    if (stage === 1) return M;
    /* weight sharing: every diagonal takes the mean of its entries, which is the average over shifts */
    const sum = {}, cnt = {};
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (inBand(i, j, r, circ)) { const d = off(i, j, circ); sum[d] = (sum[d] || 0) + M[i][j]; cnt[d] = (cnt[d] || 0) + 1; }
    return M.map((row, i) => row.map((v, j) => inBand(i, j, r, circ) ? sum[off(i, j, circ)] / cnt[off(i, j, circ)] : 0));
  }
  function nFree(stage, r, circ) {
    if (stage === 0) return n * n;
    let c = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (inBand(i, j, r, circ)) c++;
    return stage === 1 ? c : 2 * r + 1;
  }
  const mv = (M, x) => M.map(row => row.reduce((s, v, j) => s + v * x[j], 0));
  const shift = (x) => x.map((_, i) => x[(i - 1 + n) % n]); /* circular shift right by one */
  function equivErr(M) {
    const a = mv(M, shift(x0)), b = shift(mv(M, x0));
    let e = 0, z = 0; for (let i = 0; i < n; i++) { e += (a[i] - b[i]) ** 2; z += b[i] ** 2; }
    return { a, b, rel: Math.sqrt(e / (z || 1)), rows: a.map((v, i) => Math.abs(v - b[i]) > 1e-9 ? i : -1).filter(i => i >= 0) };
  }
  function render() {
    const M = matrix(st.stage, st.r, st.circ), E = equivErr(M);
    const line = css("--line"), mut = css("--muted"), ink = css("--ink"), pos = rgbOf("--accent"), neg = rgbOf("--bad"), mid = rgbOf("--surface"), sunk = css("--sunk");
    let svg = $("#svgD2Mat"); svg.innerHTML = "";
    const c = 22, ox = 30, oy = 26, mx = Math.max(...M.flat().map(Math.abs)) || 1;
    txt(svg, { x: ox, y: 14, class: "d2-t" }, `weight matrix W (${n} × ${n})`, `fill:${ink}`);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = M[i][j], col = v === 0 ? sunk : rgbStr(mix(mid, v > 0 ? pos : neg, Math.min(1, Math.abs(v) / mx) * 0.95));
      svgEl("rect", { x: ox + j * c, y: oy + i * c, width: c - 1, height: c - 1, fill: col }, svg);
    }
    svgEl("rect", { x: ox - 1, y: oy - 1, width: n * c + 1, height: n * c + 1, fill: "none", stroke: line }, svg);
    for (let i = 0; i < n; i += 3) { txt(svg, { x: ox - 5, y: oy + i * c + 15, "text-anchor": "end", class: "d2-n" }, i, `fill:${mut}`); txt(svg, { x: ox + i * c + c / 2, y: oy + n * c + 14, "text-anchor": "middle", class: "d2-n" }, i, `fill:${mut}`); }
    txt(svg, { x: ox + n * c, y: oy + n * c + 30, "text-anchor": "end", class: "d2-n" }, "row i: output · column j: input", `fill:${mut}`);
    /* W(Tx) against T(Wx) */
    svg = $("#svgD2Eq"); svg.innerHTML = "";
    const bx = 30, bw = 22, base = 160, amax = Math.max(...E.a.concat(E.b).map(Math.abs)) || 1, k = 110 / amax;
    txt(svg, { x: bx, y: 14, class: "d2-t" }, "shift then layer, and layer then shift", `fill:${ink}`);
    svgEl("line", { x1: bx, y1: base, x2: bx + n * bw, y2: base, stroke: line }, svg);
    for (let i = 0; i < n; i++) {
      [[E.a[i], bx + i * bw + 2, "--hot"], [E.b[i], bx + i * bw + 11, "--accent"]].forEach(([v, x, cv]) => svgEl("rect", { x, y: v >= 0 ? base - v * k : base, width: 8, height: Math.max(0.5, Math.abs(v) * k), fill: css(cv) }, svg));
      if (E.rows.includes(i)) txt(svg, { x: bx + i * bw + bw / 2, y: 38, "text-anchor": "middle", class: "d2-t" }, "≠", `fill:${css("--bad")}`);
      if (i % 3 === 0) txt(svg, { x: bx + i * bw + bw / 2, y: oy + n * c + 14, "text-anchor": "middle", class: "d2-n" }, i, `fill:${mut}`);
    }
    txt(svg, { x: bx + n * bw, y: oy + n * c + 30, "text-anchor": "end", class: "d2-n" }, "output position i", `fill:${mut}`);
    $("#d2EqLeg").innerHTML = [["W(Tx): shift the input by one, then apply W", css("--hot")], ["T(Wx): apply W, then shift the output", css("--accent")]].map(([l, cc]) => `<span class="rs-key"><i style="border-top:8px solid ${cc};width:10px"></i>${l}</span>`).join("");
    const labels = ["Dense", "Local (banded)", st.circ ? "Local and shared (circulant)" : "Local and shared (Toeplitz)"];
    $("#d2MatRes").innerHTML = resHTML([
      ["Layer", labels[st.stage], st.stage === 0 ? "every output reads every input" : `each output reads its ${2 * st.r + 1} nearest inputs${st.circ ? ", wrapping around the ends" : ""}`],
      ["Free parameters", comma(nFree(st.stage, st.r, st.circ)), `a dense ${n} × ${n} layer has ${n * n}`],
      ["Equivariance error", E.rel < 1e-12 ? "0" : E.rel.toFixed(2), E.rel < 1e-12 ? "W(Tx) = T(Wx) exactly" : `‖W(Tx) − T(Wx)‖ ÷ ‖Wx‖ · ${E.rows.length} of ${n} outputs differ`]
    ]);
    $("#d2ROut").textContent = 2 * st.r + 1;
  }
  function set(stage, r, circ, seed) { if (seed !== undefined) draw(seed); return { M: matrix(stage, r, circ), free: nFree(stage, r, circ), E: equivErr(matrix(stage, r, circ)) }; }
  function init() {
    draw(st.seed);
    segInit("d2Stage", st.stage, v => { st.stage = v; render(); });
    $("#d2R").addEventListener("input", e => { st.r = +e.target.value; render(); });
    $("#d2Circ").addEventListener("change", e => { st.circ = e.target.checked; render(); });
    $("#d2New").addEventListener("click", () => { st.seed++; draw(st.seed); render(); });
    render();
  }
  return { init, render, set };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Dense layer on an image: cost", "HWC · U weights + U biases. 224×224×3 → 4,096 units: 616.6 M parameters, 2.47 GB in fp32, 9.87 GB with Adam's gradients and moments."],
  ["Equivariant vs invariant", "Equivariant: f(Tx) = T f(x), the output moves with the input (feature maps). Invariant: f(Tx) = f(x), the output does not change (class labels)."],
  ["The three priors of a convolution", "Locality, weight sharing across positions, and the translation equivariance that follows from sharing."],
  ["Linear + shift-equivariant ⇒ ?", "A convolution. Column k of W is the impulse response h = We₀ shifted by k: a circulant (with borders, Toeplitz) matrix, n numbers instead of n²."],
  ["Fixed pixel permutation", "MLP: same accuracy (W₁ absorbs the permutation; same training path with permuted columns). CNN: loses its advantage, because locality is destroyed although no information is."],
  ["Locality or sharing?", "Neyshabur 2020, CIFAR-10: conv 87.05%, locally connected 85.86%, fully connected 78.63% (shallow). Locality does most of the work; β-LASSO lets an MLP learn it (85.19%)."],
  ["Locally connected layer", "Local like a convolution, but a separate filter at every position: not equivariant, H'W' times the parameters. DeepFace used it on aligned faces with 4.4 M images."],
  ["fc6 as a convolution", "Dense on 7×7×512 = 7×7 conv with 4,096 filters (fc7, fc8: 1×1). On a 14×14 pool5 map it outputs 8×8 = 64 predictions in one pass."],
  ["VGG-16 parameters", "138.36 M in total; 123.6 M (89%) in the three dense layers, 102.8 M in fc6 alone; 14.7 M in the 13 convolutions."],
  ["Why augmentation can't fix a dense layer", "One unit trained on 49 shifts averages the template and detects nothing; 49 units, one per shift, are a convolution written out, with 49 × the weights and data, and still fail at shift 50."],
  ["The lab in one line", "CNN (536 params) at 100 images: 86–94%. MLP (9,540) at 3,000: 75–80%. Shifted 3+ px: MLP at chance, CNN unchanged until the border. Permuted: MLP identical, CNN near chance."],
  ["Weak priors and data", "ViT-L/16 vs B/16: −1.4 points on ImageNet-1k, +3.0 on JFT-300M. Mixer-B/16 76.44% on ImageNet-1k; Mixer-H/14 87.94% after JFT-300M. Plain MLP (Scaling MLPs): 95.5% CIFAR-10 after 12 M pretraining images, 51.5% ImageNet."],
  ["Patch embedding", "A strided convolution with kernel = stride = patch size. ViT and MLP-Mixer keep a locality prior inside each patch."]
];

/* ================= quiz ================= */
const QS = [
  { id: "params", type: "numeric", diff: 1,
    stem: "<p>A dense layer maps a flattened 32×32×3 image to 1,000 hidden units, with biases. How many parameters does it have?</p>",
    answer: 3073000, tol: 0, unit: "parameters",
    mistakes: { 3072000: "Close: add the 1,000 biases.", 1025000: "You forgot the 3 channels: the input vector has 32·32·3 = 3,072 values.", 1024000: "You forgot the channels and the biases.", 1792: "That is a 3×3 convolution with 64 filters on the same input, the comparison point." },
    explain: "<p>3,072 · 1,000 + 1,000 = 3,073,000. A 3×3 convolution with 64 filters on the same input has 64 · (27 + 1) = 1,792, whatever the image size.</p>" },
  { id: "equiv", type: "single", diff: 1,
    stem: "<p>Which equation defines translation <em>equivariance</em> of a feature extractor \\(f\\) with respect to a shift \\(T\\)?</p>",
    options: [
      ["\\(f(Tx) = f(x)\\)", "That is invariance: the output does not change at all. Right for a class label, wrong for a feature map."],
      ["\\(f(Tx) = T f(x)\\)", "Correct. Shifting the input shifts the output by the same amount."],
      ["\\(T f(x) = f(x)\\)", "That says the output itself does not change when shifted, a property of the output (for example a constant map), not of f."],
      ["\\(f(Tx) = T^{-1} f(x)\\)", "The output moves in the same direction as the input, not the opposite one."]
    ], correct: [1],
    explain: "<p>A convolution is equivariant at stride 1 away from the borders; global pooling on top makes the result invariant.</p>" },
  { id: "history", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Rosenblatt's perceptron", "Minsky &amp; Papert's <em>Perceptrons</em> and the group invariance theorem", "Backpropagation popularized (Rumelhart, Hinton &amp; Williams)", "LeCun compares dense and weight-shared networks on digits", "Network in Network replaces dense heads with global average pooling", "MLP-Mixer", "\"Scaling MLPs\" scales plain MLPs on images"],
    start: [3, 0, 6, 5, 2, 1, 4],
    explain: "<p>1958 → 1969 → 1986 → 1989 → 2013 → 2021 → 2023.</p>" },
  { id: "priors", type: "multi", diff: 1,
    stem: "<p>Which properties does a standard convolution layer (stride 1) build in that a dense layer does not? Select all that apply.</p>",
    options: [
      ["Locality: each output depends on a small neighbourhood.", "True."],
      ["Weight sharing across positions.", "True."],
      ["Translation equivariance, away from the borders.", "True; it follows from weight sharing (M2)."],
      ["Rotation equivariance.", "False. A rotated input gives a response that is not simply the rotated response; rotations need group convolutions or augmentation."],
      ["Indifference to the order of the pixels.", "False. That is the MLP's property, and the reason it ignores spatial structure."]
    ], correct: [0, 1, 2],
    explain: "<p>Each assumption removes free parameters and helps when the data obeys it.</p>" },
  { id: "local", type: "numeric", diff: 1,
    stem: "<p>A one-dimensional linear layer maps 100 inputs to 100 outputs. You impose locality (each output reads only the 5 nearest inputs, wrapping around the ends) but no weight sharing. How many weights remain?</p>",
    answer: 500, tol: 0, unit: "weights",
    mistakes: { 5: "That is after weight sharing as well: one 5-tap kernel.", 10000: "That is the dense layer before any constraint.", 494: "That is without wrap-around: the outputs near the ends have fewer neighbours. The question says the window wraps around." },
    explain: "<p>100 outputs × 5 inputs each = 500, a banded matrix. Sharing then makes every diagonal constant: 5 weights, a convolution.</p>" },
  { id: "memory", type: "numeric", diff: 2,
    stem: "<p>How much memory do the weights of a dense layer from a 224×224×3 image to 4,096 units take in float32? Answer in GB (10⁹ bytes), two decimals.</p>",
    answer: 2.47, tol: 0.03, unit: "GB",
    mistakes: { 0.62: "That is the number of weights in billions (≈ 0.617 × 10⁹). Each float32 takes 4 bytes.", 2.3: "That is GiB (2³⁰ bytes). The question asks for GB.", 1.23: "That is float16, 2 bytes per weight.", 9.87: "That includes the gradients and Adam's two moments (16 bytes per weight). The question asks for the weights only." },
    explain: "<p>150,528 · 4,096 ≈ 6.17 × 10⁸ weights · 4 bytes ≈ 2.47 × 10⁹ bytes. Training with Adam adds gradients and two moment estimates: about 9.87 GB before any activations.</p>" },
  { id: "perm", type: "single", diff: 2,
    stem: "<p>Every image in a dataset is shuffled with the same fixed pixel permutation. You train an MLP and a CNN from scratch on the shuffled data. What happens compared with the original data?</p>",
    options: [
      ["Both lose accuracy, because the images look like noise.", "To the MLP they are not noise: the permutation is absorbed by its first-layer weights."],
      ["MLP accuracy is unchanged in expectation; CNN accuracy drops sharply.", "Correct. The MLP's hypothesis class and training are closed under permutations; the CNN's locality prior no longer matches the data."],
      ["Both are unchanged, because no information is lost.", "No information is lost, but the CNN can no longer use local correlations: a 3×3 window now holds unrelated pixels."],
      ["The CNN is unchanged and the MLP drops.", "It is the other way round."]
    ], correct: [1],
    explain: "<p>See M3 and the lab: with permuted pixels, the MLP's numbers were identical to the last digit and the CNN fell to 26–37% (chance 25%).</p>" },
  { id: "vgg", type: "single", diff: 2,
    stem: "<p>Roughly what share of VGG-16's 138 M parameters sit in its three dense layers?</p>",
    options: [
      ["About 10%", "The dense layers dominate the parameters; the convolutions dominate the compute."],
      ["About 50%", "Higher: fc6 alone has 102.8 M."],
      ["About 90%", "Correct: 123.6 M of 138.4 M (89%)."],
      ["Over 99%", "The 13 conv layers still hold 14.7 M parameters, about 11%."]
    ], correct: [2],
    explain: "<p>This is why global average pooling (Network in Network, GoogLeNet, ResNet) was such a large saving, and why VGG-16's weight file is over 500 MB.</p>" },
  { id: "fcconv", type: "numeric", diff: 2,
    stem: "<p>VGG-16's fc6, a dense layer on the 7×7×512 pool5 map, is rewritten as an equivalent 7×7 convolution (stride 1, no padding). You now feed a 448×448 image, so pool5 is 14×14×512. What is the output's spatial size (one side)?</p>",
    answer: 8, tol: 0, unit: "positions per side",
    mistakes: { 2: "That would be stride 7. The rewritten convolution has stride 1.", 14: "That needs 'same' padding; the rewritten convolution has none.", 1: "A 1×1 output only happens for a 7×7 map.", 7: "The formula is S − k + 1 = 14 − 7 + 1." },
    explain: "<p>14 − 7 + 1 = 8, so an 8×8 grid of 4,096-dimensional outputs: the classifier evaluated at 64 windows, 32 input pixels apart, in one pass. This is the idea behind VGG's dense evaluation, OverFeat and FCN (lesson 7.2).</p>" },
  { id: "deepface", type: "single", diff: 2,
    stem: "<p>DeepFace (2014) used <em>locally connected</em> layers (local receptive fields, no weight sharing) in its upper layers. Why was that a reasonable choice?</p>",
    options: [
      ["Locally connected layers have fewer parameters than convolutions.", "They have many more: a separate filter at every position."],
      ["The faces were aligned, so each region has its own statistics, and 4.4 M training images could support the extra parameters.", "Correct. Position-specific features help when position carries meaning and data is plentiful."],
      ["Locally connected layers are translation equivariant, which faces need.", "Without weight sharing they are not equivariant."],
      ["Convolutions cannot be trained on faces.", "They can; later face models are fully convolutional."]
    ], correct: [1],
    explain: "<p>A good example of dropping a prior on purpose when the data violates it (aligned inputs) and there is enough data to pay for the freedom.</p>" },
  { id: "labfit", type: "single", diff: 3,
    stem: "<p>In the lab, on permuted pixels with 3,000 training images, the MLP (9,540 parameters) fits 92–94% of its training set and the CNN (536 parameters) only 35–40%. With 100 images, the permuted CNN fits 97–100%. What explains this?</p>",
    options: [
      ["The CNN has too few parameters to fit 3,000 images of any kind.", "On original pixels the same CNN fits 97.5–99% of 3,000 images. Its capacity is enough when its assumption holds."],
      ["The CNN's functions are local and shared, so it cannot represent the scattered pixel patterns that now define the classes; with 100 images it can still memorize noise-like coincidences.", "Correct. The prior limits which functions are reachable, not just how many parameters there are. With few examples, even a wrong prior can memorize; with many, it cannot."],
      ["Adam diverges on permuted inputs.", "Nothing in the optimizer depends on pixel order; the MLP trains normally on the same inputs."],
      ["The permutation destroys information, which only the MLP can recover.", "The permutation is invertible: no information is lost. The CNN's architecture cannot use it."]
    ], correct: [1],
    explain: "<p>A prior is a restriction on the hypothesis class. When it matches the data it removes only useless functions; when it does not, it removes the ones you need, and no amount of data brings them back.</p>" },
  { id: "theorem", type: "single", diff: 3,
    stem: "<p>A linear layer \\(y = Wx\\) on length-\\(n\\) signals commutes with the circular shift: \\(WT = TW\\). What must \\(W\\) be?</p>",
    options: [
      ["A diagonal matrix", "A diagonal matrix commutes with shifts only if all its diagonal entries are equal (a scaled identity, a 1-tap convolution)."],
      ["A circulant matrix, that is a circular convolution", "Correct. Each column is the impulse response h = We₀ shifted by its index."],
      ["An orthogonal matrix", "Most orthogonal matrices do not commute with T, and most circulant matrices are not orthogonal."],
      ["Any matrix; linearity is enough", "A general dense matrix has n² free entries and does not commute with T."]
    ], correct: [1],
    explain: "<p>Equivariance alone forces weight sharing (n parameters instead of n²). Locality then restricts h to a small kernel. Without wrap-around the matrix is Toeplitz and commutes with shifts except near the borders.</p>" },
  { id: "code", type: "code", diff: 3,
    stem: "<p>A trained MLP computes <code>h = relu(x.reshape(B, -1) @ W1 + b1)</code> with <code>W1</code> of shape (3072, 512). Inputs are shuffled with <code>x_s = x.reshape(B, -1)[:, perm]</code>. Which first-layer weights give identical outputs on <code>x_s</code>?</p><pre><code>perm = np.random.permutation(3072)\nx_s  = x.reshape(B, -1)[:, perm]\nW1_s = ???</code></pre>",
    options: [
      ["<code>W1[perm, :]</code>", "Correct. x_s @ W1[perm] = Σⱼ x[perm[j]] · W1[perm[j]] = x @ W1."],
      ["<code>W1[np.argsort(perm), :]</code>", "That applies the inverse permutation to the rows, which pairs each input with the wrong weights."],
      ["<code>W1[:, perm]</code>", "The columns index the 512 hidden units; perm has 3,072 entries, so this does not even have the right shape."],
      ["None: shuffling destroys information the MLP needs.", "No information is lost; the permutation is invertible and absorbed by the weights."]
    ], correct: [0],
    explain: "<p>Row j of the new weights must belong to the input that now sits at position j, which is input perm[j]. This is M3's \\(W_1' = W_1 P^\\top\\) in code (here W1 is stored transposed, inputs × units).</p>" },
  { id: "evidence", type: "multi", diff: 3,
    stem: "<p>Which statements are supported by the results in this lesson? Select all that apply.</p>",
    options: [
      ["In Neyshabur's comparison, removing locality cost more accuracy than removing weight sharing.", "True: on CIFAR-10, conv → locally connected lost 1.2 to 3.7 points, locally connected → fully connected another 7.2 to 22.5."],
      ["A fully connected network can learn local connectivity from data with a suitable training method.", "True: β-LASSO's fully connected network learned sparse, local filters and reached 85.19% on CIFAR-10."],
      ["Plain MLPs on flattened images match CNNs on ImageNet once pretrained on ImageNet-21k.", "False: the largest MLP in \"Scaling MLPs\" reached 43.3% top-1 on ImageNet (51.5% with test-time augmentation), far below CNNs."],
      ["MLP-Mixer's accuracy relative to ViT depends strongly on the pretraining data size.", "True: 76.44% against 79.67% on ImageNet-1k alone, 87.94% against 88.55% after JFT-300M."],
      ["ViT has no image-specific prior at all.", "False: its patch embedding is a stride-16 convolution, local and shared within each patch."]
    ], correct: [0, 1, 3],
    explain: "<p>The consistent picture: priors are worth data, locality is most of the convolutional prior, and weak-prior models catch up only with much more data or augmentation.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "junior", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A junior engineer proposes a 3-layer MLP on 512×512 RGB images for a 20-class problem with 10,000 labelled images. Explain why that is a poor choice, with numbers, and what you would do instead.",
    model: `<p>Three problems, in order of severity.</p>
<ol>
<li><b>Parameters and data.</b> The flattened input has 512·512·3 = 786,432 values. With 1,024 hidden units the first layer has about 805 M weights, 3.2 GB in fp32 and about 12.9 GB during training with Adam (weights, gradients, two moments). That is about 80,500 weights per training image, each tied to one pixel position.</li>
<li><b>No reuse across positions.</b> A feature learned for an object in one place does not transfer to another. The model needs examples at every position; augmentation adds examples but does not tie the weights together.</li>
<li><b>No use of spatial structure.</b> An MLP trains identically on images whose pixels are shuffled by a fixed permutation, so it ignores neighbourhood relationships, the main regularity in images.</li>
</ol>
<p>Instead: a convolutional or transformer backbone <b>pretrained</b> on a large dataset (a ResNet, ConvNeXt or small ViT), fine-tuned with augmentation. The convolution layers share weights (a 3×3, 64-filter layer has 1,792 parameters at any image size), are equivariant, and global pooling gives invariance. With 10,000 images, pretraining matters more than the architecture choice. I would also check whether 512 px is needed or 224–384 keeps the relevant detail, since compute grows with the area.</p>`,
    must: ["Quantifies first-layer parameters or memory", "Explains the lack of weight sharing / equivariance", "Recommends a convolutional or pretrained backbone"],
    nice: ["Mentions the permutation argument (no use of spatial structure)", "Relates parameters to dataset size", "Mentions global pooling for invariance"],
    senior: ["Says pretraining matters most at 10K images", "Questions the input resolution and its compute cost"],
    flags: ["Says MLPs \"cannot learn\" images", "Only argues about compute speed", "No numbers at all"],
    follow: ["Could the MLP work with 100 M images? What would change?", "Where do dense layers still appear in your proposed model?", "Would a ViT be a better choice here than a CNN? Why or why not?"] },
  { id: "proof", code: "M", label: "Derivation", diff: 3,
    prompt: "Prove that a linear map on length-n signals that commutes with the circular shift is a circular convolution. What changes if you also require locality, and what if there is no wrap-around?",
    model: `<p>Let \\(T\\) be the circular shift, \\((Tx)_i = x_{i-1}\\) (indices mod \\(n\\)), and let \\(WT = TW\\), hence \\(WT^k = T^kW\\). Define the impulse response \\(h = We_0\\). Since \\(e_k = T^k e_0\\):</p>
<p>\\(We_k = WT^k e_0 = T^k We_0 = T^k h\\).</p>
<p>So column \\(k\\) of \\(W\\) is \\(h\\) shifted by \\(k\\): \\(W_{ik} = h_{i-k}\\). For any \\(x = \\sum_k x_k e_k\\), \\((Wx)_i = \\sum_k h_{i-k}\\, x_k = (h \\circledast x)_i\\), a circular convolution. Conversely every circular convolution commutes with \\(T\\). Equivariance reduces \\(n^2\\) free parameters to \\(n\\).</p>
<p><b>Locality</b> adds \\(h_j = 0\\) for \\(|j| > r\\): \\(2r+1\\) parameters, the small kernel of a CNN. Equivariance gives weight sharing; locality gives the small kernel.</p>
<p><b>Without wrap-around</b>, a finite convolution with zero padding is a Toeplitz matrix. It commutes with shifts except in the outputs within \\(r\\) of the ends, which is where real CNNs lose exact equivariance. In the Fourier basis, circulant matrices are diagonal: the convolution theorem seen from the other side. Equivariance to other groups forces group convolutions (Cohen and Welling; Kondor and Trivedi).</p>`,
    must: ["Defines the impulse response h = We₀", "Shows column k equals T^k h using WT^k = T^kW", "Concludes circular convolution / circulant matrix"],
    nice: ["States the converse", "Explains what locality adds (2r + 1 parameters)", "Notes n² → n parameters"],
    senior: ["Connects to the Fourier diagonalization of circulant matrices", "Explains the border effect without wrap-around", "Mentions group convolutions as the generalization"],
    flags: ["Assumes the answer (starts from a convolution)", "Confuses equivariance with invariance"],
    follow: ["What does a linear map that commutes with rotations by 90° look like?", "Why does a stride-2 convolution break this result?", "Is a ReLU network built from such layers still equivariant?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare a dense layer, a locally connected layer, a convolution and self-attention in terms of inductive bias. Give one situation where you would deliberately choose each of the two less common ones, and say what evidence tells you which prior matters most.",
    model: `<ul>
<li><b>Dense:</b> no spatial prior. Every output reads every input with its own weight; indifferent to pixel order; parameters ∝ input size × outputs.</li>
<li><b>Locally connected:</b> locality without sharing. Each position has its own kernel, so it is not equivariant; parameters ∝ positions × kernel size × channels.</li>
<li><b>Convolution:</b> locality and sharing, hence translation equivariance; parameters independent of image size. The strongest prior and the most data-efficient when image statistics are the same everywhere.</li>
<li><b>Self-attention:</b> global, input-dependent mixing with shared projections. Without position embeddings it is equivariant to any reordering of tokens, so position is supplied by learned or relative embeddings. Weak locality prior (only inside patches); quadratic cost in tokens; needs more data, augmentation or distillation.</li>
</ul>
<p><b>Locally connected:</b> aligned inputs where each region has different statistics and data is plentiful. DeepFace used it on 4.4 M aligned faces; it also fits fixed-camera scenes or standardized forms.</p>
<p><b>Self-attention:</b> when long-range relationships matter and data is large: relating distant parts of a scene or document, fusing with text tokens, or as the global stage on a convolutional stem. With limited data I would start convolutional or hybrid, or from pretrained ViT weights.</p>
<p><b>Evidence:</b> Neyshabur (2020) compared convolutional, locally connected and fully connected versions of the same networks on CIFAR-10: removing sharing cost 1 to 4 points, removing locality as well another 7 to 23. Locality is most of the prior. ViT and MLP-Mixer results show the data needed to do without it.</p>`,
    must: ["Correct locality / sharing / equivariance status for all four", "A sensible use case for locally connected layers", "A sensible use case for self-attention"],
    nice: ["Parameter scaling for each", "Position embeddings for attention", "Quadratic cost of attention"],
    senior: ["Cites evidence that locality matters more than sharing", "Frames the choice as a data-versus-prior trade"],
    flags: ["Claims attention is shift-equivariant regardless of position embeddings", "Says a locally connected layer is a convolution"],
    follow: ["How many parameters does a locally connected 3×3 layer on a 56×56×64 map with 64 output channels have?", "Why does ViT need so much data?", "How would you give a CNN a little position information?"] },
  { id: "sizes", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your model is a CNN backbone followed by flatten and two dense layers. It was trained on 640×480 frames. A new camera produces 1920×1080 frames, and the model crashes with a shape error. A colleague proposes resizing all frames to 640×480. Discuss the problem and better options.",
    model: `<p><b>Why it crashes:</b> flatten makes the dense weight matrix depend on the backbone's output size, which depends on the input size. A different input gives a different flattened length.</p>
<p><b>Resizing works but has costs:</b> 1920×1080 is 16:9 and 640×480 is 4:3, so a plain resize distorts shapes, and shrinking by 3× (in height 2.25×) loses small objects. Letterboxing keeps the aspect ratio but wastes pixels. It is a reasonable first fix if objects are large.</p>
<p><b>Better architectural fix:</b> replace flatten and dense with global average pooling and a dense classifier, or convert the dense layers into convolutions (the fc6 rewrite) if you need a map of predictions. The model then accepts any size. Caveats: objects now appear at a different scale relative to the receptive field, and statistics shift, so evaluate on new-camera data and fine-tune with mixed resolutions. If small objects matter, tile the high-resolution frame (with overlap, because of border effects) instead of shrinking it.</p>
<p><b>Also check:</b> camera differences beyond size (colour processing, lens, compression; lesson 9.4) and latency: 1920×1080 has 6.75× the pixels of 640×480, so convolution compute grows by the same factor.</p>`,
    must: ["Explains that flatten ties the dense weights to the input size", "Names global average pooling or a fully convolutional head", "Mentions aspect-ratio distortion or small-object loss when resizing"],
    nice: ["Letterboxing or tiling", "Scale mismatch relative to the receptive field", "Fine-tuning on the new camera"],
    senior: ["Mentions the 6.75× compute growth", "Treats the new camera as a domain shift beyond size", "Tiles with overlap because of border effects"],
    flags: ["Only proposes resizing", "Proposes retraining from scratch without diagnosing the cause"],
    follow: ["After switching to global pooling, accuracy on 1920×1080 drops. Why?", "How would you handle objects that are 20 px tall in the 1080p frame?", "What is the latency impact and how would you reduce it?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "A colleague cites MLP-Mixer and \"Scaling MLPs: A Tale of Inductive Bias\" and concludes: \"inductive bias is obsolete, we should stop worrying about architecture priors\". Discuss what these papers actually show and what they do not.",
    model: `<p><b>What they show.</b> Models with weak image priors improve steadily with data and compute. MLP-Mixer, with no attention and position-tied token MLPs, reached 87.94% on ImageNet after JFT-300M pretraining, close to ViT-H/14's 88.55%. "Scaling MLPs" trained plain MLPs on flattened 64×64 images and found steady gains with scale: their largest model reached 94.2% on CIFAR-10 (95.5% with test-time augmentation) after pretraining on about 12 M ImageNet-21k images. So the lack of a prior can be compensated by data, augmentation and compute.</p>
<p><b>What they do not show.</b> (1) That priors are free to drop at normal data sizes: Mixer-B/16 trained on ImageNet-1k alone reached 76.44% against ViT-B/16's 79.67%, and a plain MLP from scratch reached 75.4% on CIFAR-10 against 93.2% for a ResNet-18. (2) That MLPs match CNNs on hard tasks: the scaled MLP reached only 43.3% top-1 on ImageNet (51.5% with test-time augmentation). (3) That the models are prior-free: Mixer embeds patches with a strided convolution, and both papers rely on augmentation (crops, flips, mixup), which puts shift and mirror invariance back into the data.</p>
<p><b>How I would use them.</b> The prior is a data-versus-assumption trade: approximation error against estimation error. At JFT scale a weaker prior can win; at the 10,000 to 1 M images most products have, a strong prior or pretrained weights win. "Scaling MLPs" is also valuable as evidence for theory: MLPs, a common object of theoretical study, behave much like modern models at scale.</p>`,
    must: ["States the large-data results (Mixer after JFT-300M, MLPs improving with scale)", "States the small-data gap (ImageNet-1k or CIFAR from scratch)", "Concludes that the prior is a data trade, not obsolete"],
    nice: ["Notes the role of augmentation", "Notes the patch embedding is a convolution", "Gives the ImageNet result of the scaled MLP"],
    senior: ["Frames it as approximation versus estimation error", "Asks what data scale the colleague's product has"],
    flags: ["Accepts the conclusion uncritically", "Dismisses the papers without engaging with the numbers"],
    follow: ["What would a fair experiment to settle this look like?", "Why does augmentation narrow the gap?", "What does Neyshabur 2020 add to this discussion?"] }
];

if (typeof module === "object" && module.exports && typeof Course === "undefined") { module.exports = { Cost, Shift, Perm, LabCore, Toep, DM }; return; }

/* ================= boot ================= */
Course.lesson({
  id: "m00-l02",
  setup() {
    Cost.init(); Shift.init(); Perm.init(); Lab.init(); Toep.init();
    Course.onTheme(() => { Cost.draw(); Shift.render(); Perm.render(); Lab.render(); Toep.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
