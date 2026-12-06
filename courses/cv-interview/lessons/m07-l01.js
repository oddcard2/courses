/* Lesson 7.1 · Segmentation: task zoo and metrics */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pc = (v) => (100 * v).toFixed(1) + "%";
const f3 = (v) => Number.isNaN(v) ? "—" : v.toFixed(3);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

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

/* ================= What each metric sees ================= */
const Mt = (function () {
  const W = 20, H = 14, C = 14, K = 6, NAMES = ["sky", "building", "road", "car", "person", "pole"];
  const VARS = ["--accent-soft", "--hot-soft", "--line", "--accent", "--hot", "--w3"];
  let gt = [], pred = [], brush = 0, tol = 1, mode = 0, painting = false, cur = [7, 10], focused = false;
  function makeGT() {
    const g = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      let k = r <= 4 ? 0 : r <= 8 ? 1 : 2;
      if (c >= 3 && c <= 9 && r >= 8 && r <= 11) k = 3;
      if (c >= 13 && c <= 14 && r >= 6 && r <= 11) k = 4;
      if (c === 17 && r >= 2 && r <= 11) k = 5;
      g.push(k);
    }
    return g;
  }
  const at = (m, r, c) => (r < 0 || r >= H || c < 0 || c >= W) ? -1 : m[r * W + c];
  function preset(p) {
    const g = gt.slice();
    if (p === 1) { for (let r = 2; r <= 11; r++) g[r * W + 17] = r <= 4 ? 0 : r <= 8 ? 1 : 2; }
    else if (p === 2) {
      const rnd = mulberry32(17);
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].map(([a, b]) => at(gt, a, b)).filter(v => v >= 0 && v !== gt[r * W + c]);
        if (nb.length && rnd() < 0.4) g[r * W + c] = nb[Math.floor(rnd() * nb.length)];
      }
    } else if (p === 3) {
      for (let r = 7; r <= 12; r++) for (let c = 2; c <= 10; c++) if (gt[r * W + c] !== 4 && gt[r * W + c] !== 5) g[r * W + c] = 3;
    } else if (p === 4) {
      for (let r = 0; r < H; r++) for (let c = W - 1; c >= 0; c--) g[r * W + c] = c === 0 ? gt[r * W] : gt[r * W + c - 1];
    } else if (p === 5) {
      [[0, 15], [0, 16], [1, 15], [1, 16]].forEach(([r, c]) => { g[r * W + c] = 3; });
    }
    pred = g;
  }
  /* boundary cells of class k: cells of k with a 4-neighbour of another class (the image edge is not a boundary) */
  function bcells(m, k) {
    const out = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (m[r * W + c] !== k) continue;
      if ([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(([a, b]) => { const u = at(m, a, b); return u >= 0 && u !== k; })) out.push([r, c]);
    }
    return out;
  }
  const dmin = (p, S) => { let b = Infinity; for (const q of S) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < b) b = d; } return b; };
  function pctl(arr, q) { const a = arr.slice().sort((x, y) => x - y); const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return a[lo] + (a[hi] - a[lo]) * (pos - lo); }
  function metrics() {
    const n = Array.from({ length: K }, () => new Array(K).fill(0));
    gt.forEach((g, i) => n[g][pred[i]]++);
    const t = n.map(r => r.reduce((a, b) => a + b, 0)), p = n[0].map((_, j) => n.reduce((a, r) => a + r[j], 0));
    const tp = n.map((r, i) => r[i]);
    const iou = tp.map((v, i) => v / (t[i] + p[i] - v)), dice = tp.map((v, i) => 2 * v / (t[i] + p[i])), acc = tp.map((v, i) => v / t[i]);
    const N = gt.length, correct = tp.reduce((a, b) => a + b, 0);
    const bf = [], hd = [], hdmax = [];
    for (let k = 0; k < K; k++) {
      const G = bcells(gt, k), P = bcells(pred, k);
      if (!P.length) { bf.push(0); hd.push(Infinity); hdmax.push(Infinity); continue; }
      const dPG = P.map(q => dmin(q, G)), dGP = G.map(q => dmin(q, P));
      const prec = dPG.filter(d => d <= tol + 1e-9).length / P.length, rec = dGP.filter(d => d <= tol + 1e-9).length / G.length;
      bf.push(prec + rec ? 2 * prec * rec / (prec + rec) : 0);
      const all = dPG.concat(dGP); hd.push(pctl(all, 0.95)); hdmax.push(Math.max(...all));
    }
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    return {
      acc: correct / N, correct, N, macc: mean(acc), miou: mean(iou), mdice: mean(dice), mbf: mean(bf),
      fw: t.reduce((s, ti, i) => s + ti * iou[i], 0) / N, iou, dice, bf, hd, hdmax
    };
  }
  function drawGrid(svg, m, isPred) {
    svg.innerHTML = "";
    const col = VARS.map(v => css(v)), ink = css("--ink");
    const g = svgEl("g", {}, svg);
    m.forEach((v, i) => svgEl("rect", { x: 2 + (i % W) * C, y: 2 + Math.floor(i / W) * C, width: C - 0.6, height: C - 0.6, fill: col[v] }, g));
    if (isPred) {
      gt.forEach((v, i) => { if (v !== pred[i]) svgEl("rect", { x: 2 + (i % W) * C + 3.5, y: 2 + Math.floor(i / W) * C + 3.5, width: C - 7.6, height: C - 7.6, fill: "none", stroke: ink, "stroke-width": 1.4 }, g); });
      if (focused) svgEl("rect", { x: 2 + cur[1] * C - 1, y: 2 + cur[0] * C - 1, width: C + 1.4, height: C + 1.4, fill: "none", stroke: ink, "stroke-width": 2.4 }, g);
    }
  }
  function render() {
    const m = metrics();
    drawGrid($("#s71MtGt"), gt, false);
    drawGrid($("#s71MtPr"), pred, true);
    const svg = $("#s71MtBars"); svg.innerHTML = "";
    const col = VARS.map(v => css(v)), y0 = 26, bh = 70, bw = 46;
    const heads = ["IoU per class", "Dice per class", `Boundary F per class, tolerance ${tol} cell${tol === 1 ? "" : "s"}`, "HD95 per class in cells (lower is better; bar scale 0–10)"];
    txt(svg, { x: 6, y: 14 }, heads[mode]);
    NAMES.forEach((nm, k) => {
      const x = 12 + k * 68;
      let v, lab;
      if (mode === 3) { const h = m.hd[k]; v = Number.isFinite(h) ? Math.min(h / 10, 1) : 1; lab = Number.isFinite(h) ? h.toFixed(1) : "∞"; }
      else { v = [m.iou, m.dice, m.bf][mode][k]; lab = v.toFixed(2); }
      svgEl("rect", { x, y: y0, width: bw, height: bh, fill: "none", stroke: css("--line") }, svg);
      const bar = svgEl("rect", { x, y: y0 + bh - bh * v, width: bw, height: Math.max(0.5, bh * v), fill: col[k] }, svg);
      if (mode === 3 && !Number.isFinite(m.hd[k])) { bar.setAttribute("fill", "none"); bar.setAttribute("stroke", css("--bad")); bar.setAttribute("stroke-dasharray", "4 3"); }
      txt(svg, { x: x + bw / 2, y: y0 + bh + 15, "text-anchor": "middle" }, nm);
      txt(svg, { x: x + bw / 2, y: y0 + bh + 30, "text-anchor": "middle", class: "ks-t" }, lab);
    });
    const fin = m.hd.every(Number.isFinite);
    const hdMean = fin ? (m.hd.reduce((a, b) => a + b, 0) / K).toFixed(2) + " cells" : "∞";
    const missing = NAMES.filter((_, k) => !Number.isFinite(m.hd[k]));
    const worst = Math.max(...m.hdmax), wk = m.hdmax.indexOf(worst);
    $("#s71MtRes").innerHTML = resCells([
      ["Pixel accuracy", pc(m.acc), `${m.correct} of ${m.N} cells`],
      ["Mean accuracy", pc(m.macc), "mean recall; ignores false positives"],
      ["Mean IoU", pc(m.miou), "average over 6 classes"],
      ["Freq.-weighted IoU", pc(m.fw), "IoU weighted by class size"],
      ["Mean Dice", pc(m.mdice), "≥ IoU for every class"],
      ["Mean boundary F", pc(m.mbf), `tolerance ${tol} cell${tol === 1 ? "" : "s"}`],
      ["Mean HD95", hdMean, missing.length ? `undefined: ${missing.join(", ")} not predicted` : "95th percentile of boundary distances"],
      ["Hausdorff, worst class", Number.isFinite(worst) ? worst.toFixed(2) + " cells" : "∞", !Number.isFinite(worst) ? "a class is missing" : worst > 0 ? NAMES[wk] : "every boundary in place"]
    ]);
  }
  function paintAt(r, c) { if (c >= 0 && c < W && r >= 0 && r < H && pred[r * W + c] !== brush) { pred[r * W + c] = brush; render(); } }
  function paint(e) { const p = svgPt($("#s71MtPr"), e); paintAt(Math.floor((p.y - 2) / C), Math.floor((p.x - 2) / C)); }
  function init() {
    gt = makeGT(); preset(0);
    segInit("s71MtP", 0, v => { preset(v); render(); });
    segInit("s71MtB", brush, v => { brush = v; });
    segInit("s71MtT", tol, v => { tol = v; render(); });
    segInit("s71MtM", mode, v => { mode = v; render(); });
    const svg = $("#s71MtPr"); svg.style.touchAction = "none";
    svg.addEventListener("pointerdown", e => { painting = true; svg.setPointerCapture(e.pointerId); paint(e); });
    svg.addEventListener("pointermove", e => { if (painting) paint(e); });
    const end = () => { painting = false; }; svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    svg.addEventListener("focus", () => { focused = true; render(); });
    svg.addEventListener("blur", () => { focused = false; render(); });
    svg.addEventListener("keydown", e => {
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (mv) { cur = [Math.max(0, Math.min(H - 1, cur[0] + mv[0])), Math.max(0, Math.min(W - 1, cur[1] + mv[1]))]; e.preventDefault(); render(); }
      else if (e.key === " " || e.key === "Enter") { e.preventDefault(); paintAt(cur[0], cur[1]); }
    });
    render();
  }
  return { init, render };
})();

/* ================= Dataset-level against per-image mIoU ================= */
const Ag = (function () {
  const W = 16, H = 10, K = 3, C = 12, NAMES = ["road", "car", "person"], VARS = ["--line", "--accent", "--hot"];
  const img = (rects) => { const m = new Array(W * H).fill(0); rects.forEach(([k, c0, r0, w, h]) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) m[r * W + c] = k; }); return m; };
  const GT = [img([[1, 3, 3, 9, 5]]), img([[2, 10, 5, 2, 3]]), img([[1, 1, 5, 5, 3], [2, 11, 3, 2, 5]]), img([])];
  const A = [img([[1, 3, 3, 9, 5]]), img([]), img([[1, 1, 5, 5, 3], [2, 11, 3, 2, 5]]), img([])];
  const B = (stray) => [img([[1, 3, 3, 10, 6]]), img([[2, 10, 5, 2, 2]]), img([[1, 1, 5, 5, 3], [2, 11, 4, 2, 4]]), stray ? img([[2, 6, 6, 1, 2]]) : img([])];
  let show = 0, policy = 0;
  const zero = () => Array.from({ length: K }, () => new Array(K).fill(0));
  const conf = (g, p, n) => { g.forEach((v, i) => n[v][p[i]]++); return n; };
  const ious = (n) => n.map((r, i) => { const t = r.reduce((a, b) => a + b, 0), p = n.reduce((a, rr) => a + rr[i], 0), u = t + p - r[i]; return u ? r[i] / u : NaN; });
  const mean = (a) => { const f = a.filter(x => !Number.isNaN(x)); return f.length ? f.reduce((s, x) => s + x, 0) / f.length : NaN; };
  function summary(P) {
    const n = zero(); GT.forEach((g, i) => conf(g, P[i], n));
    const dIoU = ious(n);
    const fix = (v) => v.map(x => Number.isNaN(x) ? [NaN, 1, 0][policy] : x);
    const perImg = GT.map((g, i) => mean(fix(ious(conf(g, P[i], zero())))));
    return { dIoU, dm: mean(dIoU), perImg, pim: mean(perImg) };
  }
  function render() {
    const stray = $("#s71AgS").checked, PA = A, PB = B(stray), P = show ? PB : PA;
    const sA = summary(PA), sB = summary(PB);
    const col = VARS.map(v => css(v)), ink = css("--ink");
    const box = $("#s71AgImgs"); box.innerHTML = "";
    GT.forEach((g, i) => {
      const fig = document.createElement("figure");
      const svg = svgEl("svg", { class: "diag", viewBox: "0 0 196 252", role: "img", "aria-label": `Image ${i + 1}: ground truth above, prediction of model ${show ? "B" : "A"} below` }, fig);
      [[g, 2], [P[i], 130]].forEach(([m, y0]) => m.forEach((v, j) => svgEl("rect", { x: 2 + (j % W) * C, y: y0 + Math.floor(j / W) * C, width: C - 0.5, height: C - 0.5, fill: col[v] }, svg)));
      P[i].forEach((v, j) => { if (v !== g[j]) svgEl("rect", { x: 2 + (j % W) * C + 3, y: 130 + Math.floor(j / W) * C + 3, width: C - 6.5, height: C - 6.5, fill: "none", stroke: ink, "stroke-width": 1.4 }, svg); });
      const cap = document.createElement("figcaption");
      cap.textContent = `Image ${i + 1} · per-image mIoU: A ${f3(sA.perImg[i])}, B ${f3(sB.perImg[i])}`;
      fig.appendChild(cap); box.appendChild(fig);
    });
    const row = (nm, s) => `<tr><th>${nm}</th>${s.dIoU.map(v => `<td class="num">${f3(v)}</td>`).join("")}<td class="num"><b>${f3(s.dm)}</b></td>${s.perImg.map(v => `<td class="num">${f3(v)}</td>`).join("")}<td class="num"><b>${f3(s.pim)}</b></td></tr>`;
    $("#s71AgTab").innerHTML = `<thead><tr><th rowspan="2">Model</th><th colspan="4">Dataset-level (one confusion matrix)</th><th colspan="5">Per image</th></tr>
      <tr>${NAMES.map(n => `<th class="num">${n} IoU</th>`).join("")}<th class="num">mIoU</th><th class="num">img 1</th><th class="num">img 2</th><th class="num">img 3</th><th class="num">img 4</th><th class="num">mean</th></tr></thead>
      <tbody>${row("A", sA)}${row("B", sB)}</tbody>`;
    const win = (a, b) => Math.abs(a - b) < 5e-4 ? "a tie" : (a > b ? "A ranks first" : "B ranks first");
    $("#s71AgRes").innerHTML = resCells([
      ["Dataset-level mIoU", `A ${f3(sA.dm)} · B ${f3(sB.dm)}`, win(sA.dm, sB.dm)],
      ["Per-image mIoU", `A ${f3(sA.pim)} · B ${f3(sB.pim)}`, win(sA.pim, sB.pim) + ["; absent classes skipped", "; absent classes count as 1", "; absent classes count as 0"][policy]]
    ]);
  }
  function init() {
    segInit("s71AgM", show, v => { show = v; render(); });
    segInit("s71AgP", policy, v => { policy = v; render(); });
    $("#s71AgS").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= Boundary IoU against mask IoU ================= */
const Bi = (function () {
  const DIAMS = [8, 12, 16, 24, 32, 48, 64, 96, 128, 200, 256, 320, 400];
  let err = 2, type = 0, band = 16, cache = null;
  /* chessboard distance of each inside pixel to the nearest outside pixel (outside the crop counts as outside) */
  function chess(mask, w, h) {
    const D = new Int32Array(w * h), INF = 1 << 29;
    for (let i = 0; i < w * h; i++) D[i] = mask[i] ? INF : 0;
    const g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : D[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], g(x - 1, y) + 1, g(x - 1, y - 1) + 1, g(x, y - 1) + 1, g(x + 1, y - 1) + 1); }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], g(x + 1, y) + 1, g(x + 1, y + 1) + 1, g(x, y + 1) + 1, g(x - 1, y + 1) + 1); }
    return D;
  }
  function disc(w, h, cx, cy, R) {
    const m = new Uint8Array(w * h);
    if (R <= 0) return m;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x + 0.5 - cx, Y = y + 0.5 - cy; m[y * w + x] = X * X + Y * Y <= R * R ? 1 : 0; }
    return m;
  }
  function measure(diam, keep) {
    const r = diam / 2, pad = band + err + 4, S = Math.ceil(2 * (r + err) + 2 * pad), c = S / 2;
    const G = disc(S, S, c, c, r);
    const P = type === 0 ? disc(S, S, c, c, r + err) : type === 1 ? disc(S, S, c, c, r - err) : disc(S, S, c + err, c, r);
    const DG = chess(G, S, S), DP = chess(P, S, S);
    let I = 0, U = 0, bI = 0, bU = 0, nG = 0, nGb = 0;
    const cls = keep ? new Uint8Array(S * S) : null;
    for (let i = 0; i < S * S; i++) {
      const g = G[i], p = P[i], gb = g && DG[i] <= band, pb = p && DP[i] <= band;
      if (g && p) I++; if (g || p) U++; nG += g; if (gb) nGb++;
      if (gb && pb) bI++; if (gb || pb) bU++;
      if (keep) cls[i] = gb && pb ? 3 : gb ? 1 : pb ? 2 : (g && p) ? 4 : (g || p) ? 5 : 0;
    }
    return { miou: U ? I / U : 0, biou: bU ? bI / bU : 0, share: nG ? nGb / nG : 0, S, c, r, cls };
  }
  function recompute() { cache = DIAMS.map(d => measure(d, false)); }
  function paint(canvas, m, x0, y0, w, h) {
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d"), im = g.createImageData(w, h);
    const COL = [rgbOf("--surface"), rgbOf("--accent"), rgbOf("--hot"), rgbOf("--good"), rgbOf("--sunk"), rgbOf("--bad")];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x0 + x, Y = y0 + y, k = (X < 0 || Y < 0 || X >= m.S || Y >= m.S) ? 0 : m.cls[Y * m.S + X], o = 4 * (y * w + x), cc = COL[k];
      im.data[o] = cc[0]; im.data[o + 1] = cc[1]; im.data[o + 2] = cc[2]; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  function render() {
    const idx = +$("#s71BiR").value, diam = DIAMS[idx];
    $("#s71BiRo").textContent = diam + " px";
    if (!cache) recompute();
    const m = measure(diam, true);
    paint($("#s71BiC"), m, 0, 0, m.S, m.S);
    paint($("#s71BiZ"), m, Math.round(m.c + m.r - 20), Math.round(m.c - 20), 40, 40);
    /* chart */
    const svg = $("#s71BiSvg"); svg.innerHTML = "";
    const L = 46, R = 366, T = 16, B = 200, lx = (d) => L + (R - L) * Math.log(d / 8) / Math.log(400 / 8), ly = (v) => B - (B - T) * v;
    const line = css("--line"), mut = css("--muted");
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => { svgEl("line", { x1: L, x2: R, y1: ly(v), y2: ly(v), stroke: line }, svg); txt(svg, { x: L - 6, y: ly(v) + 4, "text-anchor": "end" }, v.toFixed(1)); });
    [8, 16, 32, 64, 128, 256, 400].forEach(d => txt(svg, { x: lx(d), y: B + 15, "text-anchor": "middle" }, String(d)));
    txt(svg, { x: (L + R) / 2, y: B + 32, "text-anchor": "middle" }, "object diameter, px (log scale)");
    const bx = lx(2 * band); svgEl("line", { x1: bx, x2: bx, y1: T, y2: B, stroke: mut, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: bx + 4, y: T + 10 }, "diameter 2d");
    [["miou", "--accent", "mask IoU"], ["biou", "--hot", "Boundary IoU"]].forEach(([k, v, lab], j) => {
      const pts = cache.map((c, i) => `${lx(DIAMS[i]).toFixed(1)},${ly(c[k]).toFixed(1)}`).join(" ");
      svgEl("polyline", { points: pts, fill: "none", stroke: css(v), "stroke-width": 2.2 }, svg);
      svgEl("circle", { cx: lx(diam), cy: ly(m[k]), r: 5, fill: css(v), stroke: css("--surface"), "stroke-width": 1.5 }, svg);
      svgEl("rect", { x: L + 8 + j * 140, y: B + 44, width: 14, height: 4, fill: css(v) }, svg);
      const t = txt(svg, { x: L + 26 + j * 140, y: B + 50 }, lab); t.style.fill = css("--ink");
    });
    $("#s71BiRes").innerHTML = resCells([
      ["Mask IoU", f3(m.miou), `disc of ${diam} px, ${["grown", "shrunk", "shifted"][type]} by ${err} px`],
      ["Boundary IoU", f3(m.biou), `band d = ${band} px`],
      ["Boundary AP uses", f3(Math.min(m.miou, m.biou)), "min(mask IoU, Boundary IoU)"],
      ["Band share of the true mask", pc(m.share), m.share > 0.999 ? "the band is the whole object" : "the rest is interior"]
    ]);
  }
  function init() {
    $("#s71BiR").addEventListener("input", render);
    segInit("s71BiE", err, v => { err = v; cache = null; render(); });
    segInit("s71BiT", type, v => { type = v; cache = null; render(); });
    segInit("s71BiD", band, v => { band = v; cache = null; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Panoptic quality ================= */
const Pq = (function () {
  const W = 48, H = 16, C = 13.5, PW = 6, PH = 9, Y0 = 5;
  const PEOPLE = [{ n: "A", x: 1 }, { n: "B", x: 10 }, { n: "C", x: 22 }, { n: "D", x: 28 }, { n: "E", x: 40 }];
  const rectCells = (x, y, w, h) => { const s = new Set(); for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (c >= 0 && c < W && r >= 0 && r < H) s.add(r * W + c); return s; };
  const VOID = { x: 17, y: 0, w: 5, h: 5 }, voidCells = rectCells(VOID.x, VOID.y, VOID.w, VOID.h);
  function render() {
    const s = +$("#s71PqS").value, merge = $("#s71PqM").checked, fps = $("#s71PqF").checked, miss = $("#s71PqN").checked, vd = $("#s71PqV").checked;
    $("#s71PqSo").textContent = s;
    const gts = PEOPLE.map(p => ({ n: p.n, cells: rectCells(p.x, Y0, PW, PH), x: p.x }));
    const preds = [];
    PEOPLE.forEach(p => {
      if (miss && p.n === "E") return;
      if (merge && p.n === "D") return;
      if (merge && p.n === "C") { preds.push({ cells: rectCells(p.x + s, Y0, 2 * PW, PH) }); return; }
      preds.push({ cells: rectCells(p.x + s, Y0, PW, PH) });
    });
    if (fps) { preds.push({ cells: rectCells(18, 0, 3, 3) }); preds.push({ cells: rectCells(36, 1, 2, 3) }); }
    /* panoptic outputs do not overlap: later segments lose shared cells */
    const taken = new Set(); preds.forEach(p => { p.cells = new Set([...p.cells].filter(v => !taken.has(v))); p.cells.forEach(v => taken.add(v)); });
    const tp = [], usedG = new Set();
    preds.forEach(p => {
      const inVoid = vd ? [...p.cells].filter(v => voidCells.has(v)).length : 0;
      const eff = vd ? new Set([...p.cells].filter(v => !voidCells.has(v))) : p.cells; /* void pixels removed before IoU */
      p.best = 0; p.match = false;
      gts.forEach(g => { let I = 0; eff.forEach(v => { if (g.cells.has(v)) I++; }); const u = eff.size + g.cells.size - I, v = u ? I / u : 0; if (v > p.best) p.best = v; if (v > 0.5) { tp.push(v); usedG.add(g.n); p.match = true; } });
      p.ignored = !p.match && inVoid > 0.5 * p.cells.size;
    });
    const nTP = tp.length, nFP = preds.filter(p => !p.match && !p.ignored).length, nIgn = preds.filter(p => p.ignored).length, nFN = gts.length - usedG.size;
    const sq = nTP ? tp.reduce((a, b) => a + b, 0) / nTP : 0, den = nTP + 0.5 * nFP + 0.5 * nFN, rq = den ? nTP / den : 0, pq = sq * rq;
    const svg = $("#s71PqSvg"); svg.innerHTML = "";
    const ox = 16, oy = 14;
    svgEl("rect", { x: ox, y: oy, width: W * C, height: H * C, fill: css("--sunk") }, svg);
    if (vd) {
      svgEl("rect", { x: ox + VOID.x * C, y: oy + VOID.y * C, width: VOID.w * C, height: VOID.h * C, fill: css("--line"), stroke: css("--muted"), "stroke-dasharray": "3 3" }, svg);
      txt(svg, { x: ox + (VOID.x + VOID.w / 2) * C, y: oy + (VOID.y + VOID.h) * C - 4, "text-anchor": "middle" }, "void");
    }
    const PAL = ["--accent", "--good", "--w3", "--hot", "--bad", "--muted", "--accent"].map(v => css(v));
    preds.forEach((p, i) => {
      const g = svgEl("g", { opacity: 0.5 }, svg);
      p.cells.forEach(v => svgEl("rect", { x: ox + (v % W) * C, y: oy + Math.floor(v / W) * C, width: C, height: C, fill: PAL[i % PAL.length] }, g));
    });
    gts.forEach(g => {
      svgEl("rect", { x: ox + g.x * C, y: oy + Y0 * C, width: PW * C, height: PH * C, fill: "none", stroke: css("--ink"), "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: ox + (g.x + PW / 2) * C, y: oy + (Y0 + PH) * C + 16, "text-anchor": "middle", class: "ks-t" }, g.n);
    });
    preds.forEach(p => {
      const cs = [...p.cells]; if (!cs.length) return;
      const minR = Math.min(...cs.map(v => Math.floor(v / W))), cx = cs.reduce((a, v) => a + v % W, 0) / cs.length;
      const y = minR === 0 ? oy + 3 * C + 12 : oy + minR * C - 4;
      const t = txt(svg, { x: ox + (cx + 0.5) * C, y, "text-anchor": "middle", class: "ks-t" }, p.ignored ? "void" : p.best.toFixed(2));
      t.style.fill = css(p.match ? "--good" : p.ignored ? "--muted" : "--bad");
    });
    $("#s71PqRes").innerHTML = resCells([
      ["TP · FP · FN", `${nTP} · ${nFP} · ${nFN}`, nIgn ? `match if IoU > 0.5; ${nIgn} dropped in void` : "match if IoU > 0.5"],
      ["SQ", sq.toFixed(3), "mean IoU of matched pairs"],
      ["RQ", rq.toFixed(3), "TP / (TP + ½FP + ½FN)"],
      ["PQ", pq.toFixed(3), "SQ × RQ"]
    ]);
  }
  function init() { $("#s71PqS").addEventListener("input", render); ["#s71PqM", "#s71PqF", "#s71PqN", "#s71PqV"].forEach(s => $(s).addEventListener("change", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Three tasks", "Semantic: a class per pixel. Instance: a mask, class and score per thing object; masks may overlap. Panoptic: every pixel gets a class, things also an id; no overlaps, no scores."],
  ["Stuff and things", "Stuff: amorphous, uncountable (sky, road). Things: countable objects (car, person). The split is a dataset decision (COCO panoptic: 80 things, 53 stuff)."],
  ["Ignore index", "Usually 255: excluded from loss and metric. VOC marks a ~5-pixel band along object boundaries void. Resize labels with nearest neighbour, pad with 255."],
  ["COCO RLE", "Column-major, run lengths alternating from a run of 0s: [3, 2, 1, 3, …]. Area and IoU computed on the runs. Predictions are submitted as RLE."],
  ["Four semantic metrics", "Pixel accuracy (large classes dominate), mean accuracy (mean recall, ignores FP), mIoU (TP/(TP+FP+FN) averaged over classes), frequency-weighted IoU."],
  ["Dataset-level vs per-image", "One confusion matrix over all pixels (VOC, Cityscapes, ADE20K, panopticapi) vs a score per image then averaged (medicine). They can rank models differently; per-image needs a rule for empty classes."],
  ["Dice and IoU", "Dice = 2TP/(2TP+FP+FN) = 2J/(1+J). Same ranking for one mask; Dice ≥ IoU, max gap 0.172 at J = 0.414; mean Dice favours consistent models."],
  ["Empty reference", "Dice is 0 for any false positive and 0/0 if both are empty. Report case-level detection separately and state the convention."],
  ["HD, HD95, NSD", "HD: worst surface point, one outlier decides it. HD95: 95th percentile, blind to spurs under 5% of the surface. NSD at τ: share of both surfaces within τ."],
  ["Boundary IoU", "IoU of the inner bands of width d (2% of the image diagonal, 16 px on 640 × 480). Equals mask IoU for small objects; for large ones ≈ (d − e)/(d + e). Boundary AP uses min(mask IoU, BIoU)."],
  ["PQ", "Match iff IoU > 0.5 (unique, no ranking). PQ = ΣIoU/(TP + ½FP + ½FN) = SQ × RQ; RQ is the F1 of segments. Accumulated per class over the dataset, then averaged."],
  ["Mask AP vs box AP", "Same machinery as 6.1, IoU and detection area from masks. Mask R-CNN R101-FPN: 35.7 vs 38.2 overall, AP_S 15.5 vs 20.1, but AP_L 52.4 vs 50.2."]
];

/* ================= questions ================= */
const QS = [
  { id: "pa", type: "single", diff: 1,
    stem: "<p>A street-scene model reaches 96% pixel accuracy but 41% mean IoU on the same validation set. What is the most likely explanation?</p>",
    options: [
      ["One of the two metrics is computed incorrectly.", "Both can be correct: they weight classes very differently."],
      ["Large classes (road, sky, building) are mostly right while several small classes (poles, signs, riders) are mostly wrong.", "Correct. Pixel accuracy is dominated by the classes with most pixels; mean IoU gives each class equal weight, so poorly segmented small classes pull it down."],
      ["The model overfits the training set.", "Overfitting would lower both numbers; it does not explain the gap between them."],
      ["The images are evaluated at too high a resolution.", "Higher resolution, if anything, makes both metrics stricter; it does not create this gap."]
    ], correct: [1],
    explain: "<p>Always look at per-class IoU. The widget's \"Pole missed\" preset shows the effect: 96.4% pixel accuracy, 81.2% mean IoU.</p>" },
  { id: "iou", type: "numeric", diff: 1,
    stem: "<p>For class \"car\", 800 pixels are correctly predicted as car, 200 car pixels are predicted as something else, and 300 non-car pixels are predicted as car. What is the car IoU? Three decimals.</p>",
    answer: 0.615, tol: 0.002, unit: "",
    mistakes: { 0.8: "That is recall, TP / (TP + FN): it ignores the 300 false positives.", 0.727: "That is precision, TP / (TP + FP): it ignores the 200 false negatives.", 0.762: "That is Dice, 2TP / (2TP + FP + FN)." },
    explain: "<p>IoU = TP / (TP + FN + FP) = 800 / (800 + 200 + 300) = 0.615.</p>" },
  { id: "dicest", type: "multi", diff: 1,
    stem: "<p>Which statements about Dice and IoU are true? Select all that apply.</p>",
    options: [
      ["For a single mask, Dice = 2·IoU / (1 + IoU).", "Correct: substitute TP, FP and FN (math deep-dive M2)."],
      ["For a single mask, Dice is never smaller than IoU.", "Correct: Dice − IoU = J(1 − J)/(1 + J) ≥ 0."],
      ["If mask A has a higher IoU than mask B, it can still have a lower Dice.", "Wrong: Dice is an increasing function of IoU, so single masks are ranked identically."],
      ["Mean Dice and mean IoU over a test set always rank two models the same way.", "Wrong: Dice is concave in IoU, so averages can flip (X: 0.95 and 0.30 against Y: 0.60 and 0.60)."],
      ["IoU 0.5 corresponds to Dice of about 0.667.", "Correct: 2 × 0.5 / 1.5 = 0.667."]
    ], correct: [0, 1, 4],
    explain: "<p>One mask: same information. Averages: different, because the function is not linear.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["PASCAL VOC switches its segmentation measure to IoU", "COCO instance masks", "Cityscapes", "Panoptic quality (PQ)", "Boundary IoU", "SA-1B"],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>2008 → 2014 → 2016 → 2019 → 2021 → 2023.</p>" },
  { id: "voc07", type: "single", diff: 2,
    stem: "<p>PASCAL VOC 2007 scored each class by the fraction of its ground-truth pixels labelled correctly, averaged over classes. Why was it replaced by IoU in 2008?</p>",
    options: [
      ["It was too slow to compute on the test server.", "Both measures come from the same confusion matrix and cost the same."],
      ["It is per-class recall, so false positives cost nothing: labelling every pixel \"car\" gives the car class a perfect score.", "Correct. IoU adds the false positives to the denominator, so over-predicting a class is punished."],
      ["It gave too much weight to the background class.", "Background was one class among 21 in both measures."],
      ["It could not handle void pixels.", "Void pixels were excluded in both measures."]
    ], correct: [1],
    explain: "<p>The same flaw is why \"mean accuracy\" is a weak metric today: in the widget, \"Car too large\" keeps car accuracy at 1.00 with car IoU 0.52.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This mIoU code reports values that are too high when run on a small subset of Cityscapes validation images (19 classes, label 255 = ignore). Why?</p><pre><code>K = 19\nvalid = gt &lt; 255\nhist = np.bincount(K * gt[valid] + pred[valid],\n                   minlength=K * K).reshape(K, K)\niou = np.diag(hist) / (hist.sum(0) + hist.sum(1) - np.diag(hist))\nmiou = np.nanmean(iou)</code></pre>",
    options: [
      ["np.bincount cannot handle 2D arrays.", "Boolean indexing already flattens gt and pred to 1D."],
      ["Classes absent from both ground truth and prediction in the subset give 0/0 = NaN and are skipped by nanmean, so the mean is over fewer, often easier, classes.", "Correct: the hard rare classes (train, motorcycle) are often absent from a small subset, so the average leaves them out. Evaluate on the full set and report which classes were present."],
      ["The ignore label should be 0, not 255.", "Cityscapes' evaluation uses 255 for ignored train ids."],
      ["hist.sum(0) and hist.sum(1) are swapped.", "IoU's denominator is symmetric in them: TP + FN + FP either way."]
    ], correct: [1],
    explain: "<p>Also check that predictions never contain 255 or values ≥ K, which would corrupt the bincount layout. COCO's evaluators have the same behaviour: a category with no ground truth gets −1 or is skipped and leaves the mean.</p>" },
  { id: "empty", type: "multi", diff: 2,
    stem: "<p>A lesion-segmentation test set has 50 scans with a lesion and 150 without. Which statements are true? Select all that apply.</p>",
    options: [
      ["On a scan without a lesion, a prediction of 5 false-positive pixels has Dice 0.", "Correct: TP = 0, so the numerator is 0 for any non-empty prediction."],
      ["On a scan without a lesion and an empty prediction, Dice is 1 by definition.", "Wrong: it is 0/0, undefined; scoring it 1 or leaving it out are conventions, and the mean depends on which one is used."],
      ["Mean per-scan Dice over all 200 scans can be dominated by the false-alarm behaviour on the 150 empty scans.", "Correct: each empty scan contributes 0 or a convention value regardless of mask quality."],
      ["Reporting case-level false alarms and misses separately, plus Dice on the 50 lesion scans, avoids the problem.", "Correct: it separates detection from segmentation quality."],
      ["HD95 is a good replacement on the empty scans.", "Wrong: with one empty mask there is no surface to measure, so HD95 is undefined too."]
    ], correct: [0, 2, 3],
    explain: "<p>Empty references need a declared rule; the cleanest report separates \"was anything there?\" from \"how good is the mask?\".</p>" },
  { id: "hd95", type: "numeric", diff: 2,
    stem: "<p>Between a predicted and a reference contour, 200 point-to-surface distances are pooled: 98 are 1 mm, 98 are 2 mm and 4 are 15 mm (a small spur). What is HD95 in mm (95th percentile of the pooled distances)?</p>",
    answer: 2, tol: 0.05, unit: "mm",
    mistakes: { 15: "That is the Hausdorff distance, the maximum. Only 2% of the distances are 15 mm, inside the 5% that HD95 forgives.", 1.5: "That is the median of the 1 mm and 2 mm values, not the 95th percentile." },
    explain: "<p>Sorted, the 190th value (95% of 200) is still a 2 mm distance. With 12 spur points (6%) instead of 4, HD95 would be 15 mm.</p>" },
  { id: "pq", type: "numeric", diff: 2,
    stem: "<p>For one class: 3 matched segments with IoUs 0.9, 0.8 and 0.7, 1 unmatched prediction and 2 unmatched ground-truth segments. What is PQ? Three decimals.</p>",
    answer: 0.533, tol: 0.003, unit: "",
    mistakes: { 0.8: "That is SQ only; multiply by RQ = 3 / (3 + 0.5 + 1) = 0.667.", 0.667: "That is RQ only; multiply by SQ = 0.8.", 0.4: "FP and FN each count with weight ½ in the denominator, not 1." },
    explain: "<p>SQ = 2.4/3 = 0.8, RQ = 3/4.5 = 0.667, PQ = 0.533.</p>" },
  { id: "agg", type: "single", diff: 3,
    stem: "<p>Model B adds two stray \"person\" pixels to an image that contains only road. Its dataset-level mIoU drops by 3 points, its per-image mIoU (absent classes skipped) by 13 points. Why is the per-image drop so much larger?</p>",
    options: [
      ["Per-image averaging counts each stray pixel many times.", "Each pixel is counted once in both schemes; the difference is in the denominator."],
      ["In that image the person class is absent from the ground truth, so its per-image IoU is 0 whatever the number of stray pixels, and it halves that image's mIoU; at dataset level the two pixels are a few false positives among many true person pixels from other images.", "Correct: per-image IoU has a cliff at an empty reference; dataset-level counting pools the evidence."],
      ["Dataset-level mIoU ignores false positives.", "It counts them in the IoU denominator; there are just many true positives to dilute them."],
      ["It is a floating-point effect.", "The difference is far too large and fully explained by the definitions."]
    ], correct: [1],
    explain: "<p>That is the widget's \"stray cells\" checkbox: image 4 falls from 1.000 to 0.494, B's per-image mean from 0.891 to 0.765, its dataset-level mIoU only from 0.839 to 0.810.</p>" },
  { id: "meandice", type: "single", diff: 3,
    stem: "<p>On two test images, model X scores IoU 0.95 and 0.30; model Y scores 0.60 and 0.60. X has the higher mean IoU (0.625 against 0.600). Which model has the higher mean Dice, and why?</p>",
    options: [
      ["X, because Dice is an increasing function of IoU.", "That holds for single masks, not for averages."],
      ["Y (0.750 against 0.718), because Dice is concave in IoU, so spreading the per-image scores lowers mean Dice at a given mean IoU.", "Correct: Jensen's inequality. Mean Dice favours consistent models."],
      ["They tie, because Dice and IoU carry the same information.", "Per mask yes; their means differ."],
      ["It cannot be determined without the pixel counts.", "Dice is fully determined by IoU for each mask: D = 2J/(1 + J)."]
    ], correct: [1],
    explain: "<p>X: (0.974 + 0.462)/2 = 0.718. Y: 0.750. State which average you report; they can rank models differently.</p>" },
  { id: "biou", type: "numeric", diff: 3,
    stem: "<p>A large disc (radius 200 px) is predicted grown by e = 2 px on every side. Using Euclidean bands of width d = 16 px, what is its Boundary IoU? Three decimals. (Its mask IoU is 0.980.)</p>",
    answer: 0.778, tol: 0.004, unit: "",
    mistakes: { 0.98: "That is the mask IoU, r²/(r + e)²; Boundary IoU only looks at the bands.", 0.875: "That is (d − e)/d; the union of the two bands is d + e wide, not d.", 0.823: "That is what the reference implementation's chessboard band gives (the band is thicker along diagonals); with Euclidean bands the answer is (d − e)/(d + e)." },
    explain: "<p>Intersection ring width d − e = 14, union ring width d + e = 18, and both rings have the same mean radius: BIoU = 14/18 = 0.778, independent of the object's size (M4).</p>" },
  { id: "maskap", type: "single", diff: 3,
    stem: "<p>Mask R-CNN (ResNet-101-FPN) on COCO test-dev: box AP<sub>S</sub> 20.1 against mask AP<sub>S</sub> 15.5, but box AP<sub>L</sub> 50.2 against mask AP<sub>L</sub> 52.4. Which explanation fits best?</p>",
    options: [
      ["Mask AP uses different area thresholds for small and large objects.", "Both use COCO's 32² and 96², with the ground truth's area taken from its mask in both."],
      ["On small objects a one-pixel boundary error is a large share of the mask, and the 28 × 28 masks and coarse labels hurt; on large objects mask IoU is dominated by the interior, while box IoU is moved by thin extreme parts such as an arm.", "Correct: mask AP is stricter on small objects and more forgiving on large ones."],
      ["Mask AP ignores crowd regions and box AP does not.", "Both treat crowd regions as ignore regions."],
      ["Large objects have more pixels, so their masks are always perfect.", "Masks of large objects are far from perfect; mask IoU just forgives their boundary errors."]
    ], correct: [1],
    explain: "<p>\"Mask AP is always stricter than box AP\" is too simple: overall 35.7 against 38.2, but not on large objects. Boundary AP was designed to remove the forgiveness on large objects.</p>" },
  { id: "pqdag", type: "single", diff: 3,
    stem: "<p>A model labels 40% of an image's sidewalk correctly and the rest as road, giving sidewalk IoU 0.40 in that image. How do PQ and PQ† treat this sidewalk segment?</p>",
    options: [
      ["Both give it 0.40 credit.", "PQ needs IoU > 0.5 to match; below that there is no credit."],
      ["PQ counts one false positive and one false negative with no IoU credit; PQ† matches stuff at any IoU > 0 and adds 0.40 to the sum, divided by the number of ground-truth stuff segments.", "Correct: PQ treats each stuff class as one big instance per image, which Porzi et al. argued over-penalizes stuff."],
      ["PQ ignores stuff classes entirely.", "PQ scores stuff and things alike; that was its design goal."],
      ["PQ† applies a stricter 0.75 threshold to stuff.", "PQ† removes the threshold for stuff instead."]
    ], correct: [1],
    explain: "<p>Things keep standard PQ in PQ†. Report PQ<sup>Th</sup> and PQ<sup>St</sup> separately to see where a model's PQ comes from.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "metrics", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain pixel accuracy, mean IoU, Dice, a boundary metric, mask AP and panoptic quality: what each rewards, what it is blind to, and when you would use it.",
    model: `<ul>
<li><b>Pixel accuracy:</b> fraction of correct pixels; dominated by frequent classes; fine for balanced binary tasks, misleading for scene parsing (96% while a class is missed).</li>
<li><b>Mean IoU:</b> per-class TP/(TP + FP + FN), usually from a dataset-level confusion matrix, averaged over classes; equal class weight; blind to instance separation and to boundary errors on large regions. Standard for semantic segmentation.</li>
<li><b>Dice:</b> 2TP/(2TP + FP + FN) = 2J/(1 + J); same ranking as IoU for one mask, but averages can differ; medical convention, per case; harsh on tiny structures and undefined with empty references.</li>
<li><b>Boundary metrics:</b> boundary F (tolerance-dependent), Boundary IoU (inner bands of width d, equals mask IoU on small objects), surface Dice at τ and HD95 in medicine. Use when edges are the product.</li>
<li><b>Mask AP:</b> detection AP with mask IoU over thresholds 0.5–0.95; needs scores, allows overlaps, ignores stuff; stricter than box AP on small objects, slightly more forgiving on large ones.</li>
<li><b>PQ:</b> unique matching at IoU &gt; 0.5, SQ × RQ; covers stuff and things; no scores, so one operating point; merges and splits cost heavily; over-penalizes stuff (PQ†).</li>
</ul>
<p><b>Use:</b> pick according to the decision the output feeds; report per-class numbers, the aggregation, the ignore handling and the evaluation resolution.</p>`,
    must: ["Correct definitions", "A blind spot for each", "Task-to-metric mapping"],
    nice: ["Dice–IoU relation and why averages differ", "PQ = SQ × RQ"],
    senior: ["Aggregation and empty-case rules", "Metric tied to the product decision"],
    flags: ["Says pixel accuracy is fine for imbalanced classes", "Confuses mask AP with mean IoU", "Claims Dice and IoU can rank two single masks differently"],
    follow: ["How would you evaluate a lane-marking segmenter?", "Why does PQ not need scores?", "When would you prefer HD95 to Dice?"] },
  { id: "pqderiv", code: "M", label: "Derivation", diff: 2,
    prompt: "Prove that matching at IoU > 0.5 is unique for non-overlapping segments, derive PQ = SQ × RQ, and explain what breaks if the threshold is ≥ 0.5 or if predicted segments may overlap.",
    model: `<p><b>Uniqueness:</b> IoU(p, g) &gt; 0.5 means |p ∩ g| &gt; ½|p ∪ g| ≥ ½|p|. If p matched disjoint g₁ and g₂, then |p| ≥ |p ∩ g₁| + |p ∩ g₂| &gt; |p|, a contradiction. Since predictions do not overlap either, the same argument shows each g matches at most one p.</p>
<p><b>Factorization:</b> PQ = Σ_TP IoU / (|TP| + ½|FP| + ½|FN|). Multiply and divide by |TP|: SQ = Σ_TP IoU/|TP| (mean matched IoU) times RQ = |TP|/(|TP| + ½|FP| + ½|FN|) = 2TP/(2TP + FP + FN), the F1 of segments.</p>
<p><b>What breaks:</b> with ≥ 0.5, a segment covering two equal touching objects has IoU exactly 0.5 with both, so the matching is no longer unique. With overlapping predictions (instance outputs), two predictions can both exceed 0.5 with one object, so a ranking (scores) and greedy or Hungarian matching become necessary; that is why instance outputs are fused into non-overlapping segments before PQ.</p>
<p><b>Example:</b> IoUs 0.9, 0.8, 0.8, 0.7; 1 FP; 1 FN: SQ 0.8, RQ 0.8, PQ 0.64.</p>`,
    must: ["Uniqueness proof using disjointness", "Algebraic factorization", "RQ is an F1 score"],
    nice: ["The ≥ 0.5 counterexample", "Correct worked example"],
    senior: ["Consequences: no scores, one operating point, merge and split penalties", "Why overlapping outputs need fusion first"],
    flags: ["Uses ≥ 0.5 for matching", "Forgets the ½ factors", "Says PQ uses Hungarian matching"],
    follow: ["How are void and crowd regions handled?", "Why might PQ disagree with mask AP on the same model?", "What does PQ† change for stuff?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your segmentation model's validation mIoU is 78%, but the product team says outputs look bad on thin structures (wires, poles) and object edges. Investigate.",
    model: `<ul>
<li><b>Per-class IoU:</b> thin classes may have low IoU hidden by the large classes in the mean; list them with their pixel counts.</li>
<li><b>Boundary metrics:</b> compute Boundary IoU or a boundary F-score at a small band or tolerance; mean IoU barely moves with edge errors on large regions (a 2-pixel error on a 400-pixel object still gives IoU 0.98).</li>
<li><b>Evaluation resolution:</b> are labels downsampled to the output stride before evaluation? Evaluate at full resolution; a stride-8 or stride-16 output upsampled bilinearly blurs thin structures.</li>
<li><b>Labels and ignore:</b> are thin structures annotated consistently, or covered by void bands? Check that the loss and the metric use the same ignore index and class mapping.</li>
<li><b>Model fixes:</b> lower output stride or a decoder with skips (7.3), dilation (7.4), boundary-aware or class-balanced losses (7.3), higher input resolution, point-based refinement (PointRend, 7.5).</li>
<li><b>Report:</b> add per-class IoU of the thin classes and a boundary metric to the dashboard so regressions are visible.</li>
</ul>`,
    must: ["Per-class analysis", "A boundary metric", "Resolution of prediction and evaluation"],
    nice: ["Label and ignore-index checks", "Specific model changes"],
    senior: ["Changing the reported metrics to match product needs", "Slice-based evaluation and bootstrap intervals"],
    flags: ["Trains longer without diagnosis", "Only looks at mIoU", "Evaluates on downsampled labels"],
    follow: ["How would you weight a loss towards thin structures?", "What output stride would you use?", "How would you evaluate wires annotated as 1-pixel lines?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Design the evaluation plan for an automatic organ-at-risk contouring model for radiotherapy planning (CT, about 20 structures, some of them small or absent in some patients).",
    model: `<ul>
<li><b>Unit and aggregation:</b> per patient and per structure; report distributions (median, interquartile range, worst cases), not only means; bootstrap over patients for intervals.</li>
<li><b>Metrics:</b> volumetric Dice; surface Dice (NSD) at a per-structure tolerance τ derived from inter-observer variation of the clinic's own experts; HD95 in mm with the voxel spacing stated, to catch spurs into neighbouring organs.</li>
<li><b>Absent and tiny structures:</b> define the rule for empty references (structure resected or out of the scanned field): report false contours on absent structures separately; for small structures rely on NSD and detection, since one voxel moves Dice a lot.</li>
<li><b>Clinical acceptability:</b> time to correct contours, fraction of contours accepted without edits, rated by clinicians on a blinded sample; dose impact if a planning system is available.</li>
<li><b>Data:</b> splits by patient and by site and scanner; slices of the same patient never across splits; sub-groups (age, post-surgery anatomy, contrast).</li>
<li><b>Labels:</b> double-contour a subset to measure inter-observer agreement; that sets realistic targets and τ.</li>
<li><b>After deployment:</b> monitor edit rates per structure and per site.</li>
</ul>`,
    must: ["Per-patient, per-structure metrics", "Dice plus a surface metric with a justified τ", "Patient-level splits"],
    nice: ["HD95 in mm with spacing", "Empty-structure rule"],
    senior: ["Inter-observer variation sets τ and targets", "Clinical acceptability and edit-time measures"],
    flags: ["Random slice-level split", "Only mean Dice", "Ignores absent structures"],
    follow: ["How would you choose τ for the spinal cord?", "Why is mean Dice misleading for the optic chiasm?", "How do you compare two models fairly across sites?"] },
  { id: "agg", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare dataset-level mIoU with per-image averaged scores (per-image mIoU or per-case Dice). How can they rank two models differently, and how would you choose for a product?",
    model: `<p><b>Dataset-level:</b> one confusion matrix over all pixels, then IoU per class. Every pixel weighs the same; a class's score is dominated by the images where it is large; false positives in images without the class are diluted by true positives elsewhere. Standard on VOC, Cityscapes, ADE20K; panopticapi accumulates PQ the same way.</p>
<p><b>Per-image:</b> a score per image, then the mean (and distribution). Every image weighs the same; a single failed image is visible; but a class absent from an image's ground truth scores 0 for any false positive (an empty-reference cliff), and classes absent from both need a rule (skip, count as 1). Standard in medicine (Metrics Reloaded recommends per-image first, because pixels within an image are correlated).</p>
<p><b>Rank flips:</b> a model with one concentrated failure (misses a small object in one image) loses little at dataset level but a lot per image; a model with spread small errors does the opposite. In the lesson's widget, A wins 0.871 to 0.839 at dataset level and B wins 0.891 to 0.870 per image.</p>
<p><b>Choosing:</b> follow the unit of cost. Area-based products (land cover, drivable area) → dataset-level plus per-class views; case-based products (patients, documents, frames that trigger actions) → per-image distributions plus a detection view for empty cases. Always state the aggregation.</p>`,
    must: ["Correct definitions of both", "A concrete mechanism for a rank flip", "The empty-class problem per image"],
    nice: ["Absent-from-both conventions", "Where each is standard"],
    senior: ["Choose by the unit of cost", "Report distributions and intervals with the matching resampling unit"],
    flags: ["Says one is simply correct", "Unaware that per-image IoU has a cliff at empty references"],
    follow: ["How would you bootstrap each?", "What does Cityscapes' iIoU add?", "Which would you put on a launch dashboard?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l01",
  setup() {
    Mt.init(); Ag.init(); Bi.init(); Pq.init();
    Course.onTheme(() => { Mt.render(); Ag.render(); Bi.render(); Pq.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
