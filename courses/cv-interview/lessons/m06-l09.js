/* Lesson 6.9 · The YOLO family and box losses */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#8e44ad", "#c2185b", "#0097a7", "#7cb342", "#6d4c41", "#f4b400"];

/* box metrics on [x1, y1, x2, y2] */
function metrics(a, b) {
  const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const A = (a[2] - a[0]) * (a[3] - a[1]), B = (b[2] - b[0]) * (b[3] - b[1]), I = iw * ih, U = A + B - I, iou = I / U;
  const C = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const cw = C[2] - C[0], ch = C[3] - C[1], cA = cw * ch, giou = iou - (cA - U) / cA;
  const rho2 = ((a[0] + a[2]) / 2 - (b[0] + b[2]) / 2) ** 2 + ((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) ** 2, c2 = cw * cw + ch * ch;
  const diou = iou - rho2 / c2;
  const v = 4 / (Math.PI * Math.PI) * (Math.atan((b[2] - b[0]) / (b[3] - b[1])) - Math.atan((a[2] - a[0]) / (a[3] - a[1]))) ** 2;
  const alpha = v === 0 ? 0 : v / ((1 - iou) + v);
  return { iou, giou, diou, ciou: diou - alpha * v, v, alpha, C, rho2, c2 };
}

/* ================= k-means anchors ================= */
const Km = (function () {
  let boxes = [], res = null, dist = 0;
  const sizeIoU = (b, a) => { const I = Math.min(b[0], a[0]) * Math.min(b[1], a[1]); return I / (b[0] * b[1] + a[0] * a[1] - I); };
  function data() {
    const r = mulberry32(2024), g = gaussFrom(r), out = [];
    const clamp = v => Math.max(4, Math.min(416, v));
    for (let i = 0; i < 1500; i++) {
      const u = r(); let w, h;
      if (u < 0.35) { h = 22 * Math.exp(0.4 * g()); w = h * Math.exp(0.25 * g()); }
      else if (u < 0.6) { h = 110 * Math.exp(0.45 * g()); w = h * 0.4 * Math.exp(0.15 * g()); }
      else if (u < 0.85) { h = 60 * Math.exp(0.45 * g()); w = h * 1.7 * Math.exp(0.2 * g()); }
      else { h = 230 * Math.exp(0.3 * g()); w = h * Math.exp(0.3 * g()); }
      out.push([clamp(w), clamp(h)]);
    }
    return out;
  }
  const avgIoU = (cs) => boxes.reduce((s, b) => s + Math.max(...cs.map(c => sizeIoU(b, c))), 0) / boxes.length;
  function kmeans(k, useIoU) {
    const r = mulberry32(11 + k * 7 + (useIoU ? 0 : 100));
    const d = useIoU ? (b, c) => 1 - sizeIoU(b, c) : (b, c) => (b[0] - c[0]) ** 2 + (b[1] - c[1]) ** 2;
    const cs = [boxes[Math.floor(r() * boxes.length)].slice()];
    while (cs.length < k) {
      const ds = boxes.map(b => Math.min(...cs.map(c => d(b, c)))), tot = ds.reduce((a, b) => a + b, 0);
      let t = r() * tot, i = 0; while (t > ds[i] && i < ds.length - 1) { t -= ds[i]; i++; }
      cs.push(boxes[i].slice());
    }
    let asg = new Array(boxes.length).fill(0);
    for (let it = 0; it < 40; it++) {
      asg = boxes.map(b => { let bi = 0, bd = Infinity; cs.forEach((c, j) => { const v = d(b, c); if (v < bd) { bd = v; bi = j; } }); return bi; });
      const sum = cs.map(() => [0, 0, 0]);
      boxes.forEach((b, i) => { sum[asg[i]][0] += b[0]; sum[asg[i]][1] += b[1]; sum[asg[i]][2]++; });
      sum.forEach((s, j) => { if (s[2]) cs[j] = [s[0] / s[2], s[1] / s[2]]; });
    }
    const order = cs.map((c, j) => j).sort((a, b) => cs[a][0] * cs[a][1] - cs[b][0] * cs[b][1]);
    const remap = new Array(k); order.forEach((j, n) => remap[j] = n);
    return { cs: order.map(j => cs[j]), asg: asg.map(j => remap[j]), avg: avgIoU(cs) };
  }
  function render() {
    const k = +$("#kmK").value; $("#kmKOut").textContent = k;
    const svg = $("#svgKm"); svg.innerHTML = "";
    const cur = res[dist][k - 1];
    const L = v => Math.log2(v), X0 = 46, X1 = 326, Y0 = 262, Y1 = 22, lo = L(4), hi = L(416);
    const sx = v => X0 + (L(v) - lo) / (hi - lo) * (X1 - X0), sy = v => Y0 - (L(v) - lo) / (hi - lo) * (Y0 - Y1);
    [4, 16, 64, 256].forEach(v => {
      svgEl("line", { x1: sx(v), y1: Y0, x2: sx(v), y2: Y1, stroke: css("--line"), "stroke-width": 0.6 }, svg);
      svgEl("line", { x1: X0, y1: sy(v), x2: X1, y2: sy(v), stroke: css("--line"), "stroke-width": 0.6 }, svg);
      txt(svg, { x: sx(v), y: Y0 + 14, "text-anchor": "middle" }, String(v));
      txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end" }, String(v));
    });
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 32, "text-anchor": "middle" }, "box width (px, log)");
    txt(svg, { x: X0 - 6, y: Y1 - 8 }, "height");
    const g = svgEl("g", { opacity: 0.55 }, svg);
    boxes.forEach((b, i) => svgEl("circle", { cx: sx(b[0]), cy: sy(b[1]), r: 1.6, fill: PAL[cur.asg[i] % PAL.length] }, g));
    cur.cs.forEach((c, j) => svgEl("circle", { cx: sx(c[0]), cy: sy(c[1]), r: 6, fill: "none", stroke: css("--ink"), "stroke-width": 2.2 }, svg));
    /* avg IoU vs k */
    const A0 = 400, A1 = 660, B0 = 262, B1 = 22, ylo = 0.2, yhi = 0.8;
    const ax = k => A0 + (k - 1) / 8 * (A1 - A0), ay = v => B0 - (v - ylo) / (yhi - ylo) * (B0 - B1);
    [0.2, 0.4, 0.6, 0.8].forEach(v => { svgEl("line", { x1: A0, y1: ay(v), x2: A1, y2: ay(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: A0 - 6, y: ay(v) + 4, "text-anchor": "end" }, v.toFixed(1)); });
    for (let kk = 1; kk <= 9; kk++) txt(svg, { x: ax(kk), y: B0 + 14, "text-anchor": "middle" }, String(kk));
    txt(svg, { x: (A0 + A1) / 2, y: B0 + 32, "text-anchor": "middle" }, "number of anchors k");
    txt(svg, { x: A0 - 6, y: B1 - 8 }, "average IoU");
    svgEl("line", { x1: A0, y1: ay(hand), x2: A1, y2: ay(hand), stroke: css("--muted"), "stroke-dasharray": "5 4", "stroke-width": 1.4 }, svg);
    txt(svg, { x: A1, y: ay(hand) + 14, "text-anchor": "end" }, `9 hand-picked: ${hand.toFixed(3)}`);
    [[0, "--accent", "1 − IoU"], [1, "--hot", "Euclidean"]].forEach(([dd, c, name]) => {
      const pts = res[dd].map((r, i) => `${ax(i + 1)},${ay(r.avg)}`).join(" ");
      svgEl("polyline", { points: pts, fill: "none", stroke: css(c), "stroke-width": dd === dist ? 3 : 1.6 }, svg);
      res[dd].forEach((r, i) => svgEl("circle", { cx: ax(i + 1), cy: ay(r.avg), r: i + 1 === k ? 5 : 2.5, fill: css(c) }, svg));
      txt(svg, { x: ax(9) - 4, y: ay(res[dd][8].avg) + (dd ? 16 : -8), "text-anchor": "end" }, name).style.fill = css(c);
    });
    $("#kmRes").innerHTML = resCells([
      [`Average IoU, k = ${k}`, res[0][k - 1].avg.toFixed(3), "k-means with 1 − IoU"],
      ["Same k, Euclidean", res[1][k - 1].avg.toFixed(3), "k-means on (w, h) in pixels"],
      ["9 hand-picked", hand.toFixed(3), "scales 32, 64, 128 × 3 ratios"],
      ["Anchors (w × h)", cur.cs.map(c => `${Math.round(c[0])}×${Math.round(c[1])}`).join(" "), dist ? "Euclidean clusters" : "IoU clusters"]
    ]);
  }
  let hand = 0;
  function init() {
    boxes = data();
    res = [0, 1].map(dd => Array.from({ length: 9 }, (_, i) => kmeans(i + 1, dd === 0)));
    const H = []; [32, 64, 128].forEach(s => [0.5, 1, 2].forEach(r => H.push([s / Math.sqrt(r), s * Math.sqrt(r)])));
    hand = avgIoU(H);
    segInit("kmD", dist, v => { dist = v; render(); });
    $("#kmK").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= box-loss explorer ================= */
const Bl = (function () {
  const GT = [200, 90, 400, 210];
  let cx = 360, cy = 180, preset = 0, drag = null;
  function presetSet(p) {
    preset = p;
    if (p === 0) { cx = 360; cy = 180; setWH(160, 100); }
    else if (p === 1) { cx = 540; cy = 240; setWH(88, 68); }
    else if (p === 2) { cx = 260; cy = 130; setWH(80, 60); }
    else {
      const target = metrics([280, 130, 440, 230], GT).iou; setWH(88, 220); cy = 150;
      let lo = 300, hi = 444; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2, v = metrics(pred(mid, cy), GT).iou; if (v > target) lo = mid; else hi = mid; }
      cx = (lo + hi) / 2;
    }
  }
  function setWH(w, h) { $("#blW").value = w; $("#blH").value = h; }
  function pred(x = cx, y = cy) { const w = +$("#blW").value, h = +$("#blH").value; return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; }
  function render() {
    $("#blWOut").textContent = $("#blW").value; $("#blHOut").textContent = $("#blH").value;
    const P = pred(), m = metrics(P, GT), svg = $("#svgBl"); svg.innerHTML = "";
    const C = m.C;
    svgEl("rect", { x: C[0], y: C[1], width: C[2] - C[0], height: C[3] - C[1], fill: "none", stroke: css("--muted"), "stroke-dasharray": "6 4", "stroke-width": 1.4 }, svg);
    svgEl("line", { x1: C[0], y1: C[1], x2: C[2], y2: C[3], stroke: css("--muted"), "stroke-dasharray": "2 4" }, svg);
    svgEl("rect", { x: GT[0], y: GT[1], width: GT[2] - GT[0], height: GT[3] - GT[1], fill: css("--good"), "fill-opacity": 0.15, stroke: css("--good"), "stroke-width": 2.2 }, svg);
    svgEl("rect", { x: P[0], y: P[1], width: P[2] - P[0], height: P[3] - P[1], fill: css("--accent"), "fill-opacity": 0.18, stroke: css("--accent"), "stroke-width": 2.2, style: "cursor:move" }, svg);
    const gc = [(GT[0] + GT[2]) / 2, (GT[1] + GT[3]) / 2];
    svgEl("line", { x1: gc[0], y1: gc[1], x2: cx, y2: cy, stroke: css("--bad"), "stroke-width": 2 }, svg);
    [[gc, "--good"], [[cx, cy], "--accent"]].forEach(([p, c]) => svgEl("circle", { cx: p[0], cy: p[1], r: 4, fill: css(c) }, svg));
    txt(svg, { x: C[0] + 4, y: C[1] - 5 }, "C");
    $("#blRes").innerHTML = resCells([
      ["IoU", m.iou.toFixed(3), `loss ${(1 - m.iou).toFixed(3)}${m.iou === 0 ? " · zero gradient" : ""}`],
      ["GIoU", m.giou.toFixed(3), `loss ${(1 - m.giou).toFixed(3)} · empty part of C ${(m.iou - m.giou).toFixed(3)}`],
      ["DIoU", m.diou.toFixed(3), `loss ${(1 - m.diou).toFixed(3)} · ρ²/c² = ${(m.rho2 / m.c2).toFixed(3)}`],
      ["CIoU", m.ciou.toFixed(3), `loss ${(1 - m.ciou).toFixed(3)} · v = ${m.v.toFixed(3)}, α = ${m.alpha.toFixed(2)}`]
    ]);
  }
  function init() {
    const svg = $("#svgBl"); svg.style.touchAction = "none";
    segInit("blP", preset, v => { presetSet(v); render(); });
    ["#blW", "#blH"].forEach(s => $(s).addEventListener("input", render));
    svg.addEventListener("pointerdown", e => { const p = svgPt(svg, e), P = pred(); if (p.x >= P[0] && p.x <= P[2] && p.y >= P[1] && p.y <= P[3]) { drag = [p.x - cx, p.y - cy]; svg.setPointerCapture(e.pointerId); } });
    svg.addEventListener("pointermove", e => { if (!drag) return; const p = svgPt(svg, e); cx = Math.max(0, Math.min(640, p.x - drag[0])); cy = Math.max(0, Math.min(300, p.y - drag[1])); render(); });
    const end = () => { drag = null; }; svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    presetSet(0); render();
  }
  return { init, render };
})();

/* ================= convergence toy ================= */
const Cv = (function () {
  const G = [0, 0, 2, 1], N = 300;
  const STARTS = [[3, 1.2, 0.6, 0.6], [0.6, 0.25, 0.3, 0.3], [0.5, 0.4, 4, 3]];
  const LOSSES = [["IoU", "--muted"], ["GIoU", "--hot"], ["DIoU", "--accent"], ["CIoU", "--good"]];
  const toBox = p => [p[0] - p[2] / 2, p[1] - p[3] / 2, p[0] + p[2] / 2, p[1] + p[3] / 2];
  const lossF = (p, k) => { const m = metrics(toBox(p), toBox(G)); return 1 - [m.iou, m.giou, m.diou, m.ciou][k]; };
  let start = 0;
  function run(k, lr) {
    let p = STARTS[start].slice(); const path = [[p[0], p[1]]], ious = [], m1 = [0, 0, 0, 0], v1 = [0, 0, 0, 0];
    for (let t = 0; t < N; t++) {
      const g = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) { const a = p.slice(), b = p.slice(); a[i] += 1e-4; b[i] -= 1e-4; g[i] = (lossF(a, k) - lossF(b, k)) / 2e-4; }
      const lt = lr * 0.5 * (1 + Math.cos(Math.PI * t / N));
      for (let i = 0; i < 4; i++) {
        m1[i] = 0.9 * m1[i] + 0.1 * g[i]; v1[i] = 0.999 * v1[i] + 0.001 * g[i] * g[i];
        const mh = m1[i] / (1 - Math.pow(0.9, t + 1)), vh = v1[i] / (1 - Math.pow(0.999, t + 1));
        p[i] -= lt * mh / (Math.sqrt(vh) + 1e-8);
      }
      p[2] = Math.max(0.02, p[2]); p[3] = Math.max(0.02, p[3]);
      path.push([p[0], p[1]]); ious.push(metrics(toBox(p), toBox(G)).iou);
    }
    return { path, ious, first: ious.findIndex(v => v >= 0.9) };
  }
  function render() {
    const lr = +$("#cvL").value; $("#cvLOut").textContent = lr.toFixed(3);
    const runs = LOSSES.map((_, k) => run(k, lr));
    const svg = $("#svgCv"); svg.innerHTML = "";
    const S = 48, px = x => 160 + (x - 0.9) * S, py = y => 140 + (y - 0.4) * S;
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "cvClip" }, defs);
    svgEl("rect", { x: 10, y: 8, width: 300, height: 264 }, cp);
    const gp = svgEl("g", { "clip-path": "url(#cvClip)" }, svg);
    svgEl("rect", { x: 10, y: 8, width: 300, height: 264, fill: css("--sunk") }, gp);
    const gb = toBox(G), sb = toBox(STARTS[start]);
    svgEl("rect", { x: px(gb[0]), y: py(gb[1]), width: 2 * S, height: S, fill: css("--good"), "fill-opacity": 0.15, stroke: css("--good"), "stroke-width": 2 }, gp);
    svgEl("rect", { x: px(sb[0]), y: py(sb[1]), width: (sb[2] - sb[0]) * S, height: (sb[3] - sb[1]) * S, fill: "none", stroke: css("--muted"), "stroke-dasharray": "5 4", "stroke-width": 1.4 }, gp);
    runs.forEach((r, k) => {
      svgEl("polyline", { points: r.path.map(q => `${px(q[0]).toFixed(1)},${py(q[1]).toFixed(1)}`).join(" "), fill: "none", stroke: css(LOSSES[k][1]), "stroke-width": k === 0 ? 4 : 2.2, "stroke-opacity": 0.9 }, gp);
      const e = r.path[r.path.length - 1]; svgEl("circle", { cx: px(e[0]), cy: py(e[1]), r: 3.5, fill: css(LOSSES[k][1]) }, gp);
    });
    const s0 = STARTS[start]; svgEl("circle", { cx: px(s0[0]), cy: py(s0[1]), r: 5, fill: "none", stroke: css("--ink"), "stroke-width": 1.6 }, gp);
    txt(svg, { x: 16, y: 24 }, "center paths");
    const A0 = 370, A1 = 664, B0 = 238, B1 = 20, ax = t => A0 + t / N * (A1 - A0), ay = v => B0 - v * (B0 - B1);
    [0, 0.5, 0.9, 1].forEach(v => { svgEl("line", { x1: A0, y1: ay(v), x2: A1, y2: ay(v), stroke: css("--line"), "stroke-width": v === 0.9 ? 1.2 : 0.6, "stroke-dasharray": v === 0.9 ? "4 3" : "" }, svg); txt(svg, { x: A0 - 6, y: ay(v) + 4, "text-anchor": "end" }, String(v)); });
    [0, 100, 200, 300].forEach(t => txt(svg, { x: ax(t), y: B0 + 14, "text-anchor": "middle" }, String(t)));
    txt(svg, { x: (A0 + A1) / 2, y: B0 + 32, "text-anchor": "middle" }, "iteration");
    txt(svg, { x: A0 - 6, y: B1 - 8 }, "IoU");
    runs.forEach((r, k) => svgEl("polyline", { points: r.ious.map((v, t) => `${ax(t + 1).toFixed(1)},${ay(v).toFixed(1)}`).join(" "), fill: "none", stroke: css(LOSSES[k][1]), "stroke-width": k === 0 ? 3.5 : 2 }, svg));
    LOSSES.forEach(([n, c], k) => { const x = 16 + k * 72; svgEl("rect", { x, y: 254, width: 14, height: 4, fill: css(c) }, svg); txt(svg, { x: x + 18, y: 260 }, n); });
    $("#cvRes").innerHTML = resCells(LOSSES.map(([n], k) => [n + " loss", runs[k].first < 0 ? "never" : `${runs[k].first + 1} steps`, `to IoU ≥ 0.9 · final IoU ${runs[k].ious[N - 1].toFixed(3)}`]));
  }
  function init() { segInit("cvS", start, v => { start = v; render(); }); $("#cvL").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["YOLOv2 changes", "BN (+2), 448 classifier (+4), anchors (recall 81 → 88%), k-means priors + σ offsets (+5), passthrough (+1), multi-scale 320–608."],
  ["YOLOv2 decoding", "b_x = σ(t_x) + c_x, b_w = p_w e^(t_w); objectness σ(t_o) ≈ Pr(obj) · IoU."],
  ["k-means anchors", "Distance 1 − IoU on (w, h); 5 clusters 61.0 avg IoU ≈ 9 hand-picked 60.9; 9 clusters 67.2."],
  ["YOLOv3", "Darknet-53, 3 scales (strides 32/16/8), 9 anchors, logistic classifiers; 57.9 AP50 in 51 ms, 33.0 AP."],
  ["YOLOv4", "CSPDarknet-53, SPP + PAN, Mosaic, CIoU, Mish; 43.5 AP at ~65 FPS (V100)."],
  ["YOLOX", "Anchor-free, decoupled head, SimOTA, strong aug; YOLOX-L 50.0 AP at 68.9 FPS; boosted v3 baseline 47.3."],
  ["Why IoU losses", "L1 ignores the coupling of coordinates and scale; 1 − IoU matches the metric but has zero gradient when disjoint."],
  ["GIoU", "IoU − |C \\ (A ∪ B)| / |C|; in (−1, 1]; equals IoU under containment."],
  ["DIoU / CIoU", "DIoU = IoU − ρ²/c²; CIoU subtracts αv, v = (4/π²)(Δ arctan(w/h))², α = v / ((1 − IoU) + v)."],
  ["DIoU-NMS", "Suppress only if IoU − ρ²/c² exceeds the threshold; keeps adjacent objects with distant centers."],
  ["SimOTA", "Cost = cls + 3 · (−log IoU); k_i = max(1, ⌊Σ top-10 IoUs⌋) lowest-cost positives per object."],
  ["NMS-free YOLOs", "v10 and YOLO26: one-to-one assignment (with a one-to-many head for training) removes NMS."]
];

/* ================= questions ================= */
const QS = [
  { id: "sig", type: "single", diff: 1,
    stem: "<p>Why does YOLOv2 pass its center offsets through a sigmoid (b<sub>x</sub> = σ(t<sub>x</sub>) + c<sub>x</sub>)?</p>",
    options: [
      ["To make the offsets non-negative for numerical reasons", "Bounding is the point, not sign."],
      ["To keep each predicted center inside its own cell, which stabilized early training compared with unbounded anchor offsets", "Correct."],
      ["To turn the offsets into probabilities", "They are positions."],
      ["Because the loss is cross-entropy", "Coordinates use a regression loss."]
    ], correct: [1],
    explain: "Together with clustered priors this gave almost 5 mAP on VOC." },
  { id: "bx", type: "numeric", diff: 1,
    stem: "<p>A YOLOv2 cell has c<sub>x</sub> = 3 on a stride-32 grid, and the network outputs t<sub>x</sub> = 0. What is the box center x in input pixels?</p>",
    answer: 112, tol: 0.5, unit: "px",
    mistakes: { 96: "σ(0) = 0.5, not 0: the center is in the middle of the cell.", 3.5: "That is in grid units; multiply by the stride." },
    explain: "b_x = σ(0) + 3 = 3.5 cells × 32 = 112 pixels." },
  { id: "bw", type: "numeric", diff: 1,
    stem: "<p>An anchor has width 50 px and the network outputs t<sub>w</sub> = ln 2 ≈ 0.693. What is the predicted width?</p>",
    answer: 100, tol: 0.5, unit: "px",
    mistakes: { 50.7: "Exponentiate: b_w = p_w · e^(t_w).", 34.7: "Multiply by e^(t_w), not by t_w." },
    explain: "50 · e^(ln 2) = 100." },
  { id: "km", type: "single", diff: 2,
    stem: "<p>Why did YOLOv2 cluster box sizes with the distance 1 − IoU instead of Euclidean distance?</p>",
    options: [
      ["Euclidean k-means does not converge on box sizes.", "It converges, to worse anchors."],
      ["With Euclidean distance large boxes produce larger errors and dominate the clusters; 1 − IoU is scale invariant and directly optimizes the average IoU that anchor matching depends on.", "Correct."],
      ["IoU distance is faster to compute.", "Not the reason."],
      ["Euclidean distance requires normalized coordinates.", "No."]
    ], correct: [1],
    explain: "Clustering with SSE gave 58.7 average IoU with 5 clusters, versus 61.0 with the IoU distance." },
  { id: "giou", type: "numeric", diff: 2,
    stem: "<p>Boxes A = [0, 0, 1, 1] and B = [2, 0, 3, 1] (x<sub>1</sub>, y<sub>1</sub>, x<sub>2</sub>, y<sub>2</sub>). What is their GIoU? Three decimals.</p>",
    answer: -0.333, tol: 0.005, unit: "",
    mistakes: { 0: "That is the IoU; subtract the empty fraction of the enclosing box.", "0.333": "Sign: GIoU subtracts the empty fraction.", "-0.667": "The empty part of C is |C| − |A ∪ B| = 3 − 2 = 1, not 2." },
    explain: "IoU = 0; C = [0, 0, 3, 1] with area 3; union 2; GIoU = 0 − (3 − 2)/3 ≈ −0.333." },
  { id: "diou", type: "numeric", diff: 2,
    stem: "<p>For the same boxes A = [0, 0, 1, 1] and B = [2, 0, 3, 1], what is the DIoU loss 1 − IoU + ρ²/c²? Two decimals.</p>",
    answer: 1.4, tol: 0.01, unit: "",
    mistakes: { 0.4: "That is only the penalty; add 1 − IoU = 1.", 1.67: "c² is the squared diagonal of C: 3² + 1² = 10.", 2: "ρ² = 4 must be divided by c² = 10." },
    explain: "Centers at 0.5 and 2.5: ρ² = 4. C is 3 × 1: c² = 10. Loss = 1 − 0 + 0.4 = 1.4." },
  { id: "contain", type: "single", diff: 2,
    stem: "<p>In which situation does GIoU give exactly the same value as IoU, losing its advantage?</p>",
    options: [
      ["When the boxes are disjoint", "Then GIoU is negative and informative."],
      ["When one box contains the other, so the enclosing box equals the union", "Correct: the extra term is zero."],
      ["When the boxes have the same aspect ratio", "No."],
      ["Never", "It happens under containment."]
    ], correct: [1],
    explain: "DIoU's center-distance term still pulls the centers together in that case." },
  { id: "alpha", type: "single", diff: 3,
    stem: "<p>In CIoU, the aspect-ratio term αv uses α = v / ((1 − IoU) + v). What does this achieve?</p>",
    options: [
      ["It makes the loss symmetric in the two boxes.", "Not the purpose."],
      ["When IoU is low, α is small and overlap and distance dominate; as IoU rises, α grows and aspect-ratio consistency gets more weight.", "Correct."],
      ["It normalizes v to [0, 1].", "v is already bounded by the 4/π² factor."],
      ["It removes the need for the distance term.", "Both terms are kept."]
    ], correct: [1],
    explain: "α is treated as a constant during backpropagation." },
  { id: "yolox", type: "multi", diff: 2,
    stem: "<p>Which are part of YOLOX? Select all that apply.</p>",
    options: [
      ["An anchor-free head", "Correct."],
      ["A decoupled head (separate classification and regression branches)", "Correct."],
      ["SimOTA dynamic label assignment", "Correct."],
      ["RoI pooling of proposals", "It is one-stage."],
      ["A transformer decoder with object queries", "That is DETR."]
    ], correct: [0, 1, 2],
    explain: "It also used strong augmentation (Mosaic and MixUp)." },
  { id: "v3", type: "single", diff: 2,
    stem: "<p>YOLOv3 matched RetinaNet's AP50 (57.9 vs 57.5) but had a much lower COCO AP (33.0 vs ~39). What does that indicate?</p>",
    options: [
      ["YOLOv3 misses more objects.", "AP50 shows it finds them about as well."],
      ["YOLOv3 finds objects as well but localizes them less precisely, so it loses AP at high IoU thresholds.", "Correct."],
      ["The comparison used different datasets.", "Both are COCO."],
      ["AP50 is computed incorrectly.", "No."]
    ], correct: [1],
    explain: "IoU-based losses and better assignment later targeted exactly this gap." },
  { id: "simota", type: "single", diff: 2,
    stem: "<p>How does SimOTA decide how many positives an object gets?</p>",
    options: [
      ["Always exactly one", "That is YOLOv3-style assignment."],
      ["A fixed 9 per object", "That resembles ATSS's candidate count."],
      ["Dynamically: k = max(1, ⌊sum of its top-10 IoUs with predictions⌋), taking the k lowest-cost predictions", "Correct."],
      ["All locations inside the box", "That is FCOS without ranges."]
    ], correct: [2],
    explain: "Cost = classification loss + 3 × IoU loss, with a large cost outside the center region." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This IoU (used inside a GIoU loss) gives IoU &gt; 0 for some boxes that do not overlap at all. Why?</p><pre>iw = torch.min(a[:, 2], b[:, 2]) - torch.max(a[:, 0], b[:, 0])\nih = torch.min(a[:, 3], b[:, 3]) - torch.max(a[:, 1], b[:, 1])\ninter = iw * ih\nunion = area(a) + area(b) - inter\niou = inter / union</pre>",
    options: [
      ["The union should not subtract the intersection.", "It should."],
      ["iw and ih are not clamped at zero: for boxes separated in both x and y, both are negative and their product is positive. Use iw.clamp(min=0) * ih.clamp(min=0).", "Correct."],
      ["torch.min should be torch.max.", "The formula is correct apart from clamping."],
      ["Division needs an epsilon.", "Good practice, but not this bug."]
    ], correct: [1],
    explain: "Add a small epsilon to the union as well to avoid division by zero for degenerate boxes." },
  { id: "bench", type: "single", diff: 2,
    stem: "<p>Two papers report YOLO variants at 50 AP: one at 120 FPS, one at 80 FPS. What is the first thing to check before concluding the first is faster?</p>",
    options: [
      ["Which has the newer version number", "Version numbers don't measure speed."],
      ["Whether the timings use the same hardware, precision (FP16/TensorRT), batch size and input size, and whether NMS and pre-processing are included", "Correct."],
      ["Which one has more parameters", "Parameters don't determine latency."],
      ["Which one was trained longer", "Affects accuracy, not speed."]
    ], correct: [1],
    explain: "Then measure both end to end on your own hardware and data." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["YOLOv2", "YOLOv3", "YOLOv4", "YOLOX", "YOLOv10"],
    start: [3, 0, 4, 2, 1],
    explain: "2016 → 2018 → 2020 → 2021 → 2024." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "loss", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why have detectors moved from L1/L2 box regression to IoU-based losses? Explain IoU, GIoU, DIoU and CIoU losses and the failure case each one fixes.",
    model: `<ul>
<li><b>L1/L2 on coordinates:</b> treats x, y, w, h independently; not scale invariant (same pixel error on small and large boxes); equal L1 errors can give very different IoUs; misaligned with the IoU-based metric.</li>
<li><b>IoU loss (1 − IoU):</b> scale invariant, matches the metric; but zero gradient when boxes don't overlap, and it doesn't distinguish how boxes are misaligned.</li>
<li><b>GIoU:</b> subtracts |C \\ (A ∪ B)| / |C|; informative for disjoint boxes; reduces to IoU under containment, and converges slowly when boxes are aligned horizontally or vertically.</li>
<li><b>DIoU:</b> adds ρ²/c², pulling centers together directly; works under containment; faster convergence on average in the paper's simulation; also used for DIoU-NMS.</li>
<li><b>CIoU:</b> adds αv for aspect-ratio consistency, with α growing as IoU increases.</li>
</ul>
<p>Practice: CIoU/GIoU (often with an L1 term) are defaults; with YOLOv3 on VOC, AP went from 46.6 (IoU loss) to 49.2 (CIoU) and 49.3 with DIoU-NMS. Gains from the loss are usually smaller than from assignment and data.</p>`,
    must: ["Limitations of L1 (coupling, scale)", "Zero-gradient problem of IoU", "What each extension adds and its own failure case"],
    nice: ["Containment case for GIoU", "DIoU-NMS"],
    senior: ["Relative importance vs assignment", "Numerical edge cases (zero-area boxes)"],
    flags: ["Says IoU loss works for disjoint boxes", "Confuses GIoU's enclosing box with the union"],
    follow: ["Why add an L1 term with GIoU in DETR?", "What breaks for zero-area boxes?", "How would you regress rotated boxes?"] },
  { id: "anchor", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the IoU between two boxes that share a center, use it to define k-means for anchors, and explain YOLOv2's decoding equations and why they are bounded.",
    model: `<p><b>Centered IoU:</b> boxes (w₁, h₁), (w₂, h₂) with the same center overlap in min(w₁, w₂) × min(h₁, h₂), so IoU = m / (w₁h₁ + w₂h₂ − m) with m = min(w₁, w₂) min(h₁, h₂).</p>
<p><b>k-means:</b> distance d = 1 − IoU; assignment step: each box to the centroid with highest IoU; update: mean width and height of members (an approximation, since the mean doesn't exactly maximize IoU); objective: maximize average IoU. Scale invariant, unlike Euclidean distance where large boxes dominate. Choose k by the average IoU vs k curve (YOLOv2: 5; v3: 9).</p>
<p><b>Decoding:</b> b_x = σ(t_x) + c_x keeps the center in its cell, so early random outputs can't send boxes across the image; b_w = p_w e^(t_w) makes the anchor the default (t = 0) and expresses relative scale changes symmetrically in log space. Objectness σ(t_o) predicts Pr(object) · IoU. YOLOv5 later bounded sizes too: b_w = p_w (2σ(t_w))², at most 4× the anchor.</p>`,
    must: ["Centered IoU formula", "k-means with 1 − IoU and update rule", "Decoding equations and the role of the bounds"],
    nice: ["Choosing k", "Log-space scale argument"],
    senior: ["Mean update is not the IoU-optimal centroid", "YOLOv5's bounded size"],
    flags: ["Uses Euclidean distance without comment", "Says the sigmoid is applied to width"],
    follow: ["How would you re-cluster for a new dataset?", "What happens if an object's center lies on a cell border?", "Why might multiple cells be positive in YOLOv5?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your fine-tuned YOLO model on a parts-inspection dataset reaches 0.92 AP50 but only 0.48 AP75. The customer needs precise boxes for measurement. What do you investigate?",
    model: `<ul>
<li><b>Label quality:</b> inconsistent box tightness between annotators caps AP75; measure inter-annotator IoU on a sample and re-label or write guidelines.</li>
<li><b>Resolution and stride:</b> small parts at stride 8 have coarse localization; increase input size or use tiling; check the size distribution.</li>
<li><b>Anchors/assignment:</b> anchors far from the data's shapes, or a single positive per object; re-cluster anchors or use anchor-free heads with dynamic assignment.</li>
<li><b>Loss:</b> ensure an IoU-based loss (CIoU/GIoU) plus DFL or L1; check loss weights between classification and box terms.</li>
<li><b>Augmentation:</b> aggressive Mosaic or scale jitter can create cropped, ambiguous boxes; turn Mosaic off for the last epochs (as YOLOX does).</li>
<li><b>Post-processing:</b> NMS threshold and box merging (weighted box fusion) affect precision; test-time augmentation can refine boxes.</li>
<li><b>Measure:</b> AP at several IoU thresholds, per-size AP, and box-edge error in pixels, the quantity the customer actually needs.</li>
</ul>`,
    must: ["Label consistency check", "Resolution/stride", "IoU-based losses and assignment"],
    nice: ["Augmentation effects", "Post-processing options"],
    senior: ["Defining the metric the customer needs (edge error)", "Inter-annotator IoU as a ceiling"],
    flags: ["Only trains longer", "Ignores annotation quality"],
    follow: ["How do you measure inter-annotator agreement for boxes?", "When would you switch to segmentation instead?", "What is weighted box fusion?"] },
  { id: "sys", code: "S", label: "System design", diff: 2,
    prompt: "Choose and plan a real-time detector for 8 cameras on an edge box with a mid-range GPU, detecting people and forklifts in a warehouse at 15 FPS per camera.",
    model: `<ul>
<li><b>Budget:</b> 8 × 15 = 120 frames/s total, so ~8 ms per frame if batched; include decode, resize and post-processing in the budget.</li>
<li><b>Candidates:</b> small/medium YOLO-family models (v8/11/26, YOLOX, RT-DETR-small for comparison); export to TensorRT FP16 or INT8; prefer NMS-free heads if CPU post-processing is a bottleneck.</li>
<li><b>Input size:</b> from object sizes at the farthest distance; 640 often suffices; tile or crop zones if people are tiny.</li>
<li><b>Data:</b> collect warehouse footage across shifts, lighting and occlusion; label people and forklifts; include negatives (racks, pallets); fine-tune from COCO weights.</li>
<li><b>Evaluation:</b> AP and recall per class at operating thresholds, per camera; latency end to end at batch 8; false-alarm rate per hour for safety alerts.</li>
<li><b>Deployment:</b> batching across cameras, DeepStream or Triton, monitoring of score distributions and drift, retraining loop with hard cases.</li>
<li><b>Constraints:</b> license (AGPL vs Apache), long-term maintenance, export support.</li>
</ul>`,
    must: ["Latency budget arithmetic", "Model choice with export/precision", "Data and evaluation plan"],
    nice: ["NMS-free consideration", "Batching across cameras"],
    senior: ["Licensing and maintenance", "Monitoring and retraining loop"],
    flags: ["Picks the largest model without budget", "Ignores pre/post-processing time"],
    follow: ["How would you handle a new forklift model?", "What changes at night?", "How do you set alert thresholds?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l09",
  setup() {
    Km.init(); Bl.init(); Cv.init();
    Course.onTheme(() => { Km.render(); Bl.render(); Cv.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
