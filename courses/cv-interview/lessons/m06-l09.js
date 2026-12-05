/* Lesson 6.9 · The YOLO family and box losses */
(function () {
"use strict";
/* <core> pure functions shared by the widgets; tests in the scratch folder evaluate this block in Node */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { return () => { let x = 0; while (x === 0) x = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u()); }; }

/* box similarity measures on [x1, y1, x2, y2] */
function metrics(a, b) {
  const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const A = (a[2] - a[0]) * (a[3] - a[1]), B = (b[2] - b[0]) * (b[3] - b[1]), I = iw * ih, U = A + B - I, iou = I / U;
  const C = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const cw = C[2] - C[0], ch = C[3] - C[1], cA = cw * ch, giou = iou - (cA - U) / cA;
  const rho2 = ((a[0] + a[2]) / 2 - (b[0] + b[2]) / 2) ** 2 + ((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) ** 2, c2 = cw * cw + ch * ch;
  const diou = iou - rho2 / c2;
  const wa = a[2] - a[0], ha = a[3] - a[1], wb = b[2] - b[0], hb = b[3] - b[1];
  const v = 4 / (Math.PI * Math.PI) * (Math.atan(wb / hb) - Math.atan(wa / ha)) ** 2;
  const alpha = v === 0 ? 0 : v / ((1 - iou) + v);
  const eiouPen = rho2 / c2 + (wa - wb) ** 2 / (cw * cw) + (ha - hb) ** 2 / (ch * ch);
  return { iou, giou, diou, ciou: diou - alpha * v, eiou: iou - eiouPen, v, alpha, C, rho2, c2, empty: (cA - U) / cA };
}

/* ---- anchors by k-means ---- */
function sizeIoU(b, a) { const I = Math.min(b[0], a[0]) * Math.min(b[1], a[1]); return I / (b[0] * b[1] + a[0] * a[1] - I); }
function kmBoxes() {
  const r = rngU(2024), g = gaussOf(r), out = [];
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
function kmAvgIoU(boxes, cs) { return boxes.reduce((s, b) => s + Math.max(...cs.map(c => sizeIoU(b, c))), 0) / boxes.length; }
function kmeans(boxes, k, useIoU) {
  const r = rngU(11 + k * 7 + (useIoU ? 0 : 100));
  const d = useIoU ? (b, c) => 1 - sizeIoU(b, c) : (b, c) => (b[0] - c[0]) ** 2 + (b[1] - c[1]) ** 2;
  const cs = [boxes[Math.floor(r() * boxes.length)].slice()];
  while (cs.length < k) {   /* k-means++ start */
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
  return { cs: order.map(j => cs[j]), asg: asg.map(j => remap[j]), avg: kmAvgIoU(boxes, cs) };
}
function kmHand() { const H = []; [32, 64, 128].forEach(s => [0.5, 1, 2].forEach(q => H.push([s / Math.sqrt(q), s * Math.sqrt(q)]))); return H; }

/* ---- the raw output of a dense detector on a 640 × 640 image (synthetic) ---- */
const NMS_SCENES = [{ n: 8, seed: 7, crowd: false }, { n: 40, seed: 8, crowd: false }, { n: 120, seed: 9, crowd: true }];
function nmsScene(sc) {
  const r = rngU(sc.seed), g = gaussOf(r), S = 640, objs = [];
  for (let i = 0; i < sc.n; i++) {
    let w, h, cls;
    if (sc.crowd) { h = 40 * Math.exp(0.35 * g()); w = h * 0.42 * Math.exp(0.15 * g()); cls = 0; }
    else { const m = Math.exp(Math.log(14) + r() * (Math.log(320) - Math.log(14))), q = Math.exp(0.45 * g()); w = m * Math.sqrt(q); h = m / Math.sqrt(q); cls = Math.floor(r() * 80); }
    w = Math.min(w, 600); h = Math.min(h, 600);
    const cx = w / 2 + r() * (S - w), cy = h / 2 + r() * (S - h);
    const L = [8, 16, 32].map(s => Math.log2(Math.sqrt(w * h) / (5 * s))), Lb = L.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a);
    objs.push({ b: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], cls, q: 0.55 + 0.4 * r(), Lb });
  }
  const pts = [];
  [8, 16, 32].forEach(s => { for (let y = 0; y < S / s; y++) for (let x = 0; x < S / s; x++) pts.push([(x + 0.5) * s, (y + 0.5) * s, s]); });
  const cand = new Array(pts.length);
  pts.forEach((p, i) => {
    let best = 1 / (1 + Math.exp(-(-8 + 1.5 * g()))), bo = -1;   /* background score, a sigmoid of a low logit */
    objs.forEach((o, j) => {
      const w = o.b[2] - o.b[0], h = o.b[3] - o.b[1], cx = (o.b[0] + o.b[2]) / 2, cy = (o.b[1] + o.b[3]) / 2;
      const dx = (p[0] - cx) / (w / 2), dy = (p[1] - cy) / (h / 2), d2 = dx * dx + dy * dy;
      if (d2 > 2.5) return;
      const fit = Math.exp(-((Math.log2(Math.sqrt(w * h) / (5 * p[2])) - o.Lb) ** 2) / (2 * 0.7 * 0.7));   /* 1 on the best-fitting level */
      const sc2 = o.q * fit * Math.exp(-d2 / (2 * 0.3 * 0.3));
      if (sc2 > best) { best = sc2; bo = j; }
    });
    let b, cls;
    if (bo >= 0) {
      const o = objs[bo], w = o.b[2] - o.b[0], h = o.b[3] - o.b[1], e = 0.025 * (1 + 2 * (1 - best));
      b = [o.b[0] + e * w * g(), o.b[1] + e * h * g(), o.b[2] + e * w * g(), o.b[3] + e * h * g()]; cls = o.cls;
    } else {
      const m = p[2] * Math.exp(0.8 + 0.5 * g()), q = Math.exp(0.4 * g());
      b = [p[0] - m * Math.sqrt(q) / 2, p[1] - m / Math.sqrt(q) / 2, p[0] + m * Math.sqrt(q) / 2, p[1] + m / Math.sqrt(q) / 2]; cls = Math.floor(r() * 80);
    }
    cand[i] = { b, s: best, cls };
  });
  return { objs, cand };
}
/* greedy NMS as most libraries run it: filter by score, sort, keep the best, drop overlaps of the same class (boxes of
   different classes are shifted apart, so their IoU is computed but is 0), then return the first maxDet kept boxes */
function nmsRun(cand, conf, thr, maxDet) {
  const c = cand.filter(d => d.s >= conf).sort((a, b) => b.s - a.s), n = c.length, off = 7680;
  const x1 = new Float64Array(n), y1 = new Float64Array(n), x2 = new Float64Array(n), y2 = new Float64Array(n), ar = new Float64Array(n), dead = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const o = c[i].cls * off; x1[i] = c[i].b[0] + o; y1[i] = c[i].b[1] + o; x2[i] = c[i].b[2] + o; y2[i] = c[i].b[3] + o; ar[i] = (x2[i] - x1[i]) * (y2[i] - y1[i]); }
  const keep = []; let pairs = 0;
  for (let i = 0; i < n; i++) {
    if (dead[i]) continue;
    keep.push(i);
    for (let j = i + 1; j < n; j++) {
      if (dead[j]) continue;
      pairs++;
      const iw = Math.min(x2[i], x2[j]) - Math.max(x1[i], x1[j]); if (iw <= 0) continue;
      const ih = Math.min(y2[i], y2[j]) - Math.max(y1[i], y1[j]); if (ih <= 0) continue;
      const I = iw * ih; if (I / (ar[i] + ar[j] - I) > thr) dead[j] = 1;
    }
  }
  return { n, kept: keep.slice(0, maxDet).map(i => c[i]), nKeep: keep.length, pairs };
}

/* ---- distribution focal loss on one box side (bins 0 … 15, as YOLOv8's reg_max = 16) ---- */
const DFL_BINS = 16;
function softmax(z) { const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); }
function dflDist(shape, mu, spread) {
  const z = [];
  for (let i = 0; i < DFL_BINS; i++) {
    if (shape === 0) z.push(-((i - mu) ** 2) / (2 * spread * spread));
    else { const a = Math.exp(-((i - (mu - 2.5)) ** 2) / (2 * spread * spread)), b = Math.exp(-((i - (mu + 2.5)) ** 2) / (2 * spread * spread)); z.push(Math.log(0.5 * a + 0.5 * b + 1e-12)); }
  }
  return softmax(z);
}
function dflStats(p, y) {
  const yc = Math.min(Math.max(y, 0), DFL_BINS - 1 - 0.01), l = Math.floor(yc), wl = l + 1 - yc, wr = 1 - wl;
  const dfl = -(wl * Math.log(Math.max(p[l], 1e-12)) + wr * Math.log(Math.max(p[l + 1], 1e-12)));
  const yhat = p.reduce((s, v, i) => s + v * i, 0);
  const floor = (wl > 0 ? -wl * Math.log(wl) : 0) + (wr > 0 ? -wr * Math.log(wr) : 0);
  const sd = Math.sqrt(p.reduce((s, v, i) => s + v * (i - yhat) ** 2, 0));
  const top4 = p.slice().sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0);
  return { l, wl, wr, dfl, yhat, err: Math.abs(yhat - y), floor, sd, top4 };
}

/* ---- regressing one box by gradient descent on each loss (toy) ---- */
const CV_G = [0, 0, 2, 1], CV_N = 300, CV_STARTS = [[3, 1.2, 0.6, 0.6], [0.6, 0.25, 0.3, 0.3], [0.5, 0.4, 4, 3]];
const cvBox = p => [p[0] - p[2] / 2, p[1] - p[3] / 2, p[0] + p[2] / 2, p[1] + p[3] / 2];
/* CIoU's alpha is held constant inside each gradient step, as implementations do (computed without gradient) */
function cvLoss(p, k, alpha) { const m = metrics(cvBox(p), cvBox(CV_G)); return k === 3 ? 1 - m.diou + alpha * m.v : 1 - [m.iou, m.giou, m.diou][k]; }
function cvRun(start, k, lr) {
  const p = CV_STARTS[start].slice(), path = [[p[0], p[1]]], ious = [], m1 = [0, 0, 0, 0], v1 = [0, 0, 0, 0];
  for (let t = 0; t < CV_N; t++) {
    const g = [0, 0, 0, 0], al = metrics(cvBox(p), cvBox(CV_G)).alpha;
    for (let i = 0; i < 4; i++) { const a = p.slice(), b = p.slice(); a[i] += 1e-4; b[i] -= 1e-4; g[i] = (cvLoss(a, k, al) - cvLoss(b, k, al)) / 2e-4; }
    const lt = lr * 0.5 * (1 + Math.cos(Math.PI * t / CV_N));
    for (let i = 0; i < 4; i++) {
      m1[i] = 0.9 * m1[i] + 0.1 * g[i]; v1[i] = 0.999 * v1[i] + 0.001 * g[i] * g[i];
      const mh = m1[i] / (1 - Math.pow(0.9, t + 1)), vh = v1[i] / (1 - Math.pow(0.999, t + 1));
      p[i] -= lt * mh / (Math.sqrt(vh) + 1e-8);
    }
    p[2] = Math.max(0.02, p[2]); p[3] = Math.max(0.02, p[3]);
    path.push([p[0], p[1]]); ious.push(metrics(cvBox(p), cvBox(CV_G)).iou);
  }
  return { path, ious, first: ious.findIndex(v => v >= 0.9) };
}
/* </core> */

const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const CAT = ["--accent", "--hot", "--good", "--bad", "--w3", "--muted"];
const comma = (n) => Math.round(n).toLocaleString("en-US");
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

/* ================= k-means anchors (kept) ================= */
const Km = (function () {
  let boxes = [], res = null, dist = 0, hand = 0;
  function render() {
    const k = +$("#d69KmK").value; $("#d69KmKo").textContent = k;
    const svg = $("#d69KmSvg"); svg.innerHTML = "";
    const cur = res[dist][k - 1];
    const L = v => Math.log2(v), X0 = 46, X1 = 326, Y0 = 262, Y1 = 22, lo = L(4), hi = L(416);
    const sx = v => X0 + (L(v) - lo) / (hi - lo) * (X1 - X0), sy = v => Y0 - (L(v) - lo) / (hi - lo) * (Y0 - Y1);
    [4, 16, 64, 256].forEach(v => {
      svgEl("line", { x1: sx(v), y1: Y0, x2: sx(v), y2: Y1, stroke: css("--line"), "stroke-width": 0.6 }, svg);
      svgEl("line", { x1: X0, y1: sy(v), x2: X1, y2: sy(v), stroke: css("--line"), "stroke-width": 0.6 }, svg);
      txt(svg, { x: sx(v), y: Y0 + 14, "text-anchor": "middle" }, String(v));
      txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end" }, String(v));
    });
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 32, "text-anchor": "middle" }, "box width (px, log scale)");
    txt(svg, { x: X0 - 6, y: Y1 - 8 }, "height");
    const g = svgEl("g", { opacity: 0.6 }, svg);
    boxes.forEach((b, i) => svgEl("circle", { cx: sx(b[0]), cy: sy(b[1]), r: 1.6, fill: css(CAT[cur.asg[i] % CAT.length]) }, g));
    cur.cs.forEach((c, j) => {
      svgEl("circle", { cx: sx(c[0]), cy: sy(c[1]), r: 7, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 2 }, svg);
      txt(svg, { x: sx(c[0]), y: sy(c[1]) + 3.5, "text-anchor": "middle", style: `fill:${css("--ink")};font-size:9px` }, String(j + 1));
    });
    const A0 = 400, A1 = 660, B0 = 262, B1 = 22, ylo = 0.2, yhi = 0.8;
    const ax = kk => A0 + (kk - 1) / 8 * (A1 - A0), ay = v => B0 - (v - ylo) / (yhi - ylo) * (B0 - B1);
    [0.2, 0.4, 0.6, 0.8].forEach(v => { svgEl("line", { x1: A0, y1: ay(v), x2: A1, y2: ay(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: A0 - 6, y: ay(v) + 4, "text-anchor": "end" }, v.toFixed(1)); });
    for (let kk = 1; kk <= 9; kk++) txt(svg, { x: ax(kk), y: B0 + 14, "text-anchor": "middle" }, String(kk));
    txt(svg, { x: (A0 + A1) / 2, y: B0 + 32, "text-anchor": "middle" }, "number of anchors k");
    txt(svg, { x: A0 - 6, y: B1 - 8 }, "average best-anchor IoU");
    svgEl("line", { x1: A0, y1: ay(hand), x2: A1, y2: ay(hand), stroke: css("--muted"), "stroke-dasharray": "5 4", "stroke-width": 1.4 }, svg);
    txt(svg, { x: A1, y: ay(hand) + 14, "text-anchor": "end" }, `9 hand-picked: ${hand.toFixed(3)}`);
    [[0, "--accent", "1 − IoU"], [1, "--hot", "Euclidean"]].forEach(([dd, c, name]) => {
      const pts = res[dd].map((r, i) => `${ax(i + 1)},${ay(r.avg)}`).join(" ");
      svgEl("polyline", { points: pts, fill: "none", stroke: css(c), "stroke-width": dd === dist ? 3 : 1.6 }, svg);
      res[dd].forEach((r, i) => svgEl("circle", { cx: ax(i + 1), cy: ay(r.avg), r: i + 1 === k ? 5 : 2.5, fill: css(c) }, svg));
      txt(svg, { x: ax(9) - 4, y: ay(res[dd][8].avg) + (dd ? 16 : -8), "text-anchor": "end", style: `fill:${css(c)}` }, name);
    });
    $("#d69KmRes").innerHTML = resCells([
      [`Average IoU, k = ${k}`, res[0][k - 1].avg.toFixed(3), "k-means with the distance 1 − IoU"],
      ["Same k, Euclidean", res[1][k - 1].avg.toFixed(3), "k-means on (w, h) in pixels"],
      ["9 hand-picked", hand.toFixed(3), "scales 32, 64, 128 × ratios 1:2, 1:1, 2:1"],
      ["Anchors (w × h)", cur.cs.map(c => `${Math.round(c[0])}×${Math.round(c[1])}`).join(" "), dist ? "Euclidean clusters, smallest first" : "IoU clusters, smallest first"]
    ]);
  }
  function init() {
    boxes = kmBoxes();
    res = [0, 1].map(dd => Array.from({ length: 9 }, (_, i) => kmeans(boxes, i + 1, dd === 0)));
    hand = kmAvgIoU(boxes, kmHand());
    segInit("d69KmD", dist, v => { dist = +v; render(); });
    $("#d69KmK").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= NMS's share of latency (new) ================= */
const Nms = (function () {
  const scenes = [], curves = [];
  let sc = 0, thr = 0.7, timer = 0, lastMs = null;
  const CONFS = Array.from({ length: 23 }, (_, i) => Math.pow(10, -3 + i * 0.12));
  const conf = () => Math.pow(10, +$("#d69NmsC").value);
  function scene(i) { if (!scenes[i]) scenes[i] = nmsScene(NMS_SCENES[i]); return scenes[i]; }
  function curve(i) {
    const key = i + "/" + thr;
    if (!curves[key]) curves[key] = CONFS.map(c => { const r = nmsRun(scene(i).cand, c, thr, 300); return [c, r.n, r.pairs]; });
    return curves[key];
  }
  function timeIt() {
    const S = scene(sc), c = conf(), ts = [];
    nmsRun(S.cand, c, thr, 300);
    for (let k = 0; k < 7; k++) { const a = performance.now(); nmsRun(S.cand, c, thr, 300); ts.push(performance.now() - a); }
    ts.sort((a, b) => a - b); lastMs = ts[3]; renderOut();
  }
  let last = null;
  function renderOut() {
    if (!last) return;
    const r = last.r;
    $("#d69NmsRes").innerHTML = resCells([
      ["Boxes entering NMS", comma(r.n), `score ≥ ${last.c < 0.01 ? last.c.toFixed(4) : last.c.toFixed(3)}, out of 8,400`],
      ["Kept by NMS", `${comma(r.nKeep)}${r.nKeep > 300 ? " → 300" : ""}`, `${last.found} of ${last.nObj} objects found (IoU ≥ 0.5)`],
      ["IoU computations", comma(r.pairs), "greedy loop, all classes in one call"],
      ["Time in this browser", lastMs === null ? "…" : lastMs < 0.1 ? lastMs.toFixed(3) + " ms" : lastMs.toFixed(2) + " ms", "median of 7 runs, JavaScript on the CPU"]
    ]);
  }
  function render() {
    const c = conf(); $("#d69NmsCo").textContent = c < 0.01 ? c.toFixed(4) : c.toFixed(3);
    const S = scene(sc), r = nmsRun(S.cand, c, thr, 300), cv = curve(sc);
    let found = 0; S.objs.forEach(o => { if (r.kept.some(d => d.cls === o.cls && metrics(d.b, o.b).iou >= 0.5)) found++; });
    last = { r, c, found, nObj: S.objs.length };
    const svg = $("#d69NmsSvg"); svg.innerHTML = "";
    /* left: the image with the kept boxes */
    const P0 = 14, Q0 = 24, W = 256, k = W / 640;
    svgEl("rect", { x: P0, y: Q0, width: W, height: W, fill: css("--sunk"), stroke: css("--line") }, svg);
    S.objs.forEach(o => svgEl("rect", { x: P0 + o.b[0] * k, y: Q0 + o.b[1] * k, width: (o.b[2] - o.b[0]) * k, height: (o.b[3] - o.b[1]) * k, fill: css("--good"), "fill-opacity": 0.18, stroke: "none" }, svg));
    r.kept.forEach(d => {
      const x1 = Math.max(0, d.b[0]), y1 = Math.max(0, d.b[1]), x2 = Math.min(640, d.b[2]), y2 = Math.min(640, d.b[3]);
      if (x2 > x1 && y2 > y1) svgEl("rect", { x: P0 + x1 * k, y: Q0 + y1 * k, width: (x2 - x1) * k, height: (y2 - y1) * k, fill: "none", stroke: css("--accent"), "stroke-width": 0.8, "stroke-opacity": 0.8 }, svg);
    });
    txt(svg, { x: P0, y: Q0 - 8 }, `640 × 640 image · ${Math.min(r.nKeep, 300)} boxes returned`);
    /* right: boxes entering NMS and IoU computations against the threshold, log–log */
    const A0 = 352, A1 = 664, B0 = 262, B1 = 24, lx = v => Math.log10(v), ly = v => Math.log10(Math.max(v, 1));
    const ax = v => A0 + (lx(v) + 3) / (lx(0.5) + 3) * (A1 - A0), ay = v => B0 - ly(v) / 7 * (B0 - B1);
    [1, 2, 3, 4, 5, 6, 7].forEach(e => { svgEl("line", { x1: A0, y1: ay(10 ** e), x2: A1, y2: ay(10 ** e), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: A0 - 6, y: ay(10 ** e) + 4, "text-anchor": "end" }, e < 3 ? String(10 ** e) : e < 6 ? (10 ** (e - 3)) + "k" : (10 ** (e - 6)) + "M"); });
    [0.001, 0.01, 0.1, 0.5].forEach(v => txt(svg, { x: ax(v), y: B0 + 14, "text-anchor": "middle" }, String(v)));
    [[0.001, "val"], [0.25, "predict"]].forEach(([v, n]) => { svgEl("line", { x1: ax(v), y1: B0, x2: ax(v), y2: B1, stroke: css("--muted"), "stroke-dasharray": "3 4", "stroke-width": 1 }, svg); txt(svg, { x: ax(v) + 3, y: B1 + 10 }, n); });
    txt(svg, { x: (A0 + A1) / 2, y: B0 + 30, "text-anchor": "middle" }, "confidence threshold (log scale)");
    [[1, "--accent", "boxes entering NMS"], [2, "--hot", "IoU computations"]].forEach(([ix, col, name], n) => {
      svgEl("polyline", { points: cv.map(p => `${ax(p[0]).toFixed(1)},${ay(p[ix]).toFixed(1)}`).join(" "), fill: "none", stroke: css(col), "stroke-width": 2.2 }, svg);
      svgEl("circle", { cx: ax(c), cy: ay(ix === 1 ? r.n : r.pairs), r: 5, fill: css(col) }, svg);
      svgEl("rect", { x: A0 + 8 + n * 150, y: B1 - 16, width: 14, height: 4, fill: css(col) }, svg);
      txt(svg, { x: A0 + 26 + n * 150, y: B1 - 11, style: `fill:${css(col)}` }, name);
    });
    svgEl("line", { x1: ax(c), y1: B0, x2: ax(c), y2: B1, stroke: css("--ink"), "stroke-width": 1 }, svg);
    lastMs = null; renderOut();
    clearTimeout(timer); timer = setTimeout(timeIt, 250);
  }
  function init() {
    segInit("d69NmsS", sc, v => { sc = +v; render(); });
    segInit("d69NmsT", 1, v => { thr = +v ? 0.7 : 0.45; render(); });
    $("#d69NmsC").addEventListener("input", render);
    $("#d69NmsRe").addEventListener("click", () => { lastMs = null; renderOut(); setTimeout(timeIt, 30); });
    Course.onCleanup(() => clearTimeout(timer));
    render();
  }
  return { init, render };
})();

/* ================= IoU, GIoU, DIoU and CIoU (kept, extended with EIoU) ================= */
const Bl = (function () {
  const GT = [200, 90, 400, 210];
  let cx = 360, cy = 180, drag = null;
  const setWH = (w, h) => { $("#d69BlW").value = w; $("#d69BlH").value = h; };
  const pred = (x = cx, y = cy) => { const w = +$("#d69BlW").value, h = +$("#d69BlH").value; return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; };
  function presetSet(p) {
    if (p === 0) { cx = 360; cy = 180; setWH(160, 100); }
    else if (p === 1) { cx = 540; cy = 240; setWH(88, 68); }
    else if (p === 2) { cx = 260; cy = 130; setWH(80, 60); }
    else {   /* a tall box with exactly the IoU of preset 0, found by bisection on its x position */
      const target = metrics([280, 130, 440, 230], GT).iou; setWH(88, 220); cy = 150;
      let lo = 300, hi = 444; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2, v = metrics(pred(mid, cy), GT).iou; if (v > target) lo = mid; else hi = mid; }
      cx = (lo + hi) / 2;
    }
  }
  function render() {
    $("#d69BlWo").textContent = $("#d69BlW").value; $("#d69BlHo").textContent = $("#d69BlH").value;
    const P = pred(), m = metrics(P, GT), svg = $("#d69BlSvg"); svg.innerHTML = "";
    const C = m.C;
    svgEl("rect", { x: C[0], y: C[1], width: C[2] - C[0], height: C[3] - C[1], fill: "none", stroke: css("--muted"), "stroke-dasharray": "6 4", "stroke-width": 1.4 }, svg);
    svgEl("line", { x1: C[0], y1: C[1], x2: C[2], y2: C[3], stroke: css("--muted"), "stroke-dasharray": "2 4" }, svg);
    svgEl("rect", { x: GT[0], y: GT[1], width: GT[2] - GT[0], height: GT[3] - GT[1], fill: css("--good"), "fill-opacity": 0.15, stroke: css("--good"), "stroke-width": 2.2 }, svg);
    svgEl("rect", { x: P[0], y: P[1], width: P[2] - P[0], height: P[3] - P[1], fill: css("--accent"), "fill-opacity": 0.18, stroke: css("--accent"), "stroke-width": 2.2, style: "cursor:move" }, svg);
    const gc = [(GT[0] + GT[2]) / 2, (GT[1] + GT[3]) / 2];
    svgEl("line", { x1: gc[0], y1: gc[1], x2: cx, y2: cy, stroke: css("--bad"), "stroke-width": 2 }, svg);
    [[gc, "--good"], [[cx, cy], "--accent"]].forEach(([p, c]) => svgEl("circle", { cx: p[0], cy: p[1], r: 4, fill: css(c) }, svg));
    txt(svg, { x: C[0] + 4, y: C[1] - 5 }, "C");
    $("#d69BlRes").innerHTML = resCells([
      ["IoU", m.iou.toFixed(3), `loss ${(1 - m.iou).toFixed(3)}${m.iou === 0 ? " · zero gradient" : ""}`],
      ["GIoU", m.giou.toFixed(3), `loss ${(1 - m.giou).toFixed(3)} · empty part of C ${m.empty.toFixed(3)}`],
      ["DIoU", m.diou.toFixed(3), `loss ${(1 - m.diou).toFixed(3)} · ρ²/c² = ${(m.rho2 / m.c2).toFixed(3)}`],
      ["CIoU", m.ciou.toFixed(3), `loss ${(1 - m.ciou).toFixed(3)} · v = ${m.v.toFixed(3)}, α = ${m.alpha.toFixed(3)}`],
      ["EIoU", m.eiou.toFixed(3), `loss ${(1 - m.eiou).toFixed(3)} · width and height gaps over C`]
    ]);
  }
  /* keyboard: arrow keys move the prediction by 4 px */
  function key(e) {
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key];
    if (!d) return; e.preventDefault(); cx = Math.max(0, Math.min(640, cx + d[0])); cy = Math.max(0, Math.min(300, cy + d[1])); render();
  }
  function init() {
    const svg = $("#d69BlSvg"); svg.style.touchAction = "none";
    segInit("d69BlP", 0, v => { presetSet(+v); render(); });
    ["#d69BlW", "#d69BlH"].forEach(s => $(s).addEventListener("input", render));
    svg.addEventListener("pointerdown", e => { const p = svgPt(svg, e), P = pred(); if (p.x >= P[0] && p.x <= P[2] && p.y >= P[1] && p.y <= P[3]) { drag = [p.x - cx, p.y - cy]; svg.setPointerCapture(e.pointerId); } });
    svg.addEventListener("pointermove", e => { if (!drag) return; const p = svgPt(svg, e); cx = Math.max(0, Math.min(640, p.x - drag[0])); cy = Math.max(0, Math.min(300, p.y - drag[1])); render(); });
    const end = () => { drag = null; }; svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    svg.addEventListener("keydown", key);
    presetSet(0); render();
  }
  return { init, render };
})();

/* ================= regressing one box (kept) ================= */
const Cv = (function () {
  const LOSSES = [["IoU", "--muted"], ["GIoU", "--hot"], ["DIoU", "--accent"], ["CIoU", "--good"]];
  let start = 0;
  function render() {
    const lr = +$("#d69CvL").value; $("#d69CvLo").textContent = lr.toFixed(3);
    const runs = LOSSES.map((_, k) => cvRun(start, k, lr));
    const svg = $("#d69CvSvg"); svg.innerHTML = "";
    const S = 48, px = x => 160 + (x - 0.9) * S, py = y => 140 + (y - 0.4) * S;
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "d69CvClip" }, defs);
    svgEl("rect", { x: 10, y: 8, width: 300, height: 236 }, cp);
    const gp = svgEl("g", { "clip-path": "url(#d69CvClip)" }, svg);
    svgEl("rect", { x: 10, y: 8, width: 300, height: 236, fill: css("--sunk") }, gp);
    const gb = cvBox(CV_G), sb = cvBox(CV_STARTS[start]);
    svgEl("rect", { x: px(gb[0]), y: py(gb[1]), width: 2 * S, height: S, fill: css("--good"), "fill-opacity": 0.15, stroke: css("--good"), "stroke-width": 2 }, gp);
    svgEl("rect", { x: px(sb[0]), y: py(sb[1]), width: (sb[2] - sb[0]) * S, height: (sb[3] - sb[1]) * S, fill: "none", stroke: css("--muted"), "stroke-dasharray": "5 4", "stroke-width": 1.4 }, gp);
    runs.forEach((r, k) => {
      svgEl("polyline", { points: r.path.map(q => `${px(q[0]).toFixed(1)},${py(q[1]).toFixed(1)}`).join(" "), fill: "none", stroke: css(LOSSES[k][1]), "stroke-width": k === 0 ? 4 : 2.2, "stroke-opacity": 0.9 }, gp);
      const e = r.path[r.path.length - 1]; svgEl("circle", { cx: px(e[0]), cy: py(e[1]), r: 3.5, fill: css(LOSSES[k][1]) }, gp);
    });
    const s0 = CV_STARTS[start]; svgEl("circle", { cx: px(s0[0]), cy: py(s0[1]), r: 5, fill: "none", stroke: css("--ink"), "stroke-width": 1.6 }, gp);
    txt(svg, { x: 16, y: 24 }, "paths of the box centre");
    const A0 = 370, A1 = 664, B0 = 238, B1 = 20, ax = t => A0 + t / CV_N * (A1 - A0), ay = v => B0 - v * (B0 - B1);
    [0, 0.5, 0.9, 1].forEach(v => { svgEl("line", { x1: A0, y1: ay(v), x2: A1, y2: ay(v), stroke: css("--line"), "stroke-width": v === 0.9 ? 1.2 : 0.6, "stroke-dasharray": v === 0.9 ? "4 3" : "" }, svg); txt(svg, { x: A0 - 6, y: ay(v) + 4, "text-anchor": "end" }, String(v)); });
    [0, 100, 200, 300].forEach(t => txt(svg, { x: ax(t), y: B0 + 14, "text-anchor": "middle" }, String(t)));
    txt(svg, { x: (A0 + A1) / 2, y: B0 + 32, "text-anchor": "middle" }, "iteration");
    txt(svg, { x: A0 - 6, y: B1 - 8 }, "IoU");
    runs.forEach((r, k) => svgEl("polyline", { points: r.ious.map((v, t) => `${ax(t + 1).toFixed(1)},${ay(v).toFixed(1)}`).join(" "), fill: "none", stroke: css(LOSSES[k][1]), "stroke-width": k === 0 ? 3.5 : 2 }, svg));
    LOSSES.forEach(([n, c], k) => { const x = 16 + k * 72; svgEl("rect", { x, y: 258, width: 14, height: 4, fill: css(c) }, svg); txt(svg, { x: x + 18, y: 264, style: `fill:${css(c)}` }, n); });
    $("#d69CvRes").innerHTML = resCells(LOSSES.map(([n], k) => [n + " loss", runs[k].first < 0 ? "never" : `${runs[k].first + 1} steps`, `to IoU ≥ 0.9 · final IoU ${runs[k].ious[CV_N - 1].toFixed(3)}`]));
  }
  function init() { segInit("d69CvS", start, v => { start = +v; render(); }); $("#d69CvL").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= DFL explorer (new) ================= */
const Dfl = (function () {
  let shape = 0;
  function render() {
    const y = +$("#d69DfY").value, mu = +$("#d69DfM").value, sp = +$("#d69DfS").value;
    $("#d69DfYo").textContent = y.toFixed(2); $("#d69DfMo").textContent = mu.toFixed(2); $("#d69DfSo").textContent = sp.toFixed(1);
    const p = dflDist(shape, mu, sp), s = dflStats(p, y), svg = $("#d69DfSvg"); svg.innerHTML = "";
    const X0 = 50, X1 = 660, Y0 = 222, Y1 = 30, bw = (X1 - X0) / DFL_BINS, bx = i => X0 + (i + 0.5) * bw, yv = v => Y0 - v * (Y0 - Y1);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: X0, y1: yv(v), x2: X1, y2: yv(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 6, y: yv(v) + 4, "text-anchor": "end" }, v.toFixed(2)); });
    txt(svg, { x: X0 - 6, y: Y1 - 12 }, "probability");
    for (let i = 0; i < DFL_BINS; i++) {
      svgEl("rect", { x: bx(i) - bw * 0.36, y: yv(p[i]), width: bw * 0.72, height: Math.max(0, Y0 - yv(p[i])), fill: css("--accent"), "fill-opacity": 0.75 }, svg);
      txt(svg, { x: bx(i), y: Y0 + 14, "text-anchor": "middle" }, String(i));
    }
    /* the ideal two-bin target */
    [[s.l, s.wl], [s.l + 1, s.wr]].forEach(([i, w]) => svgEl("rect", { x: bx(i) - bw * 0.42, y: yv(w), width: bw * 0.84, height: Math.max(0, Y0 - yv(w)), fill: "none", stroke: css("--good"), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg));
    const xp = v => X0 + (v + 0.5) * bw;
    svgEl("line", { x1: xp(y), y1: Y0, x2: xp(y), y2: Y1 - 4, stroke: css("--good"), "stroke-width": 2 }, svg);
    txt(svg, { x: xp(y), y: Y1 - 8, "text-anchor": "middle", style: `fill:${css("--good")}` }, `target ${y.toFixed(2)}`);
    svgEl("path", { d: `M${xp(s.yhat)},${Y0 + 20} l-6,10 h12 z`, fill: css("--hot") }, svg);
    txt(svg, { x: xp(s.yhat), y: Y0 + 44, "text-anchor": "middle", style: `fill:${css("--hot")}` }, `expected edge ŷ = ${s.yhat.toFixed(2)}`);
    $("#d69DfRes").innerHTML = resCells([
      ["Expected edge ŷ", s.yhat.toFixed(2), `error ${s.err.toFixed(2)} bins = ${(s.err * 16).toFixed(1)} px at stride 16`],
      ["DFL", s.dfl.toFixed(3), `lowest possible here: ${s.floor.toFixed(3)}`],
      ["Target bins", `${s.l} and ${s.l + 1}`, `ideal weights ${s.wl.toFixed(2)} and ${s.wr.toFixed(2)}; predicted ${p[s.l].toFixed(2)} and ${p[s.l + 1].toFixed(2)}`],
      ["Spread", s.sd.toFixed(2) + " bins", `standard deviation; top-4 bins hold ${(100 * s.top4).toFixed(0)}%`]
    ]);
  }
  function init() {
    segInit("d69DfShape", shape, v => { shape = +v; render(); });
    ["#d69DfY", "#d69DfM", "#d69DfS"].forEach(id => $(id).addEventListener("input", render));
    $("#d69DfSnap").addEventListener("click", () => { $("#d69DfM").value = $("#d69DfY").value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["YOLOv2's biggest steps (VOC 2007 mAP)", "BN 63.4 → 65.8; 448 classifier → 69.5; anchors 69.2 (recall 81 → 88%); clustered priors + σ offsets → 74.4; passthrough 75.4; multi-scale 76.8; 544 input 78.6."],
  ["YOLOv2 decoding", "b_x = σ(t_x) + c_x, b_w = p_w·e^(t_w); objectness σ(t_o) trained toward IoU. The sigmoid keeps the centre in its cell."],
  ["k-means anchors", "Distance 1 − IoU on centred (w, h). VOC: 5 clusters 61.0 avg IoU ≈ 9 hand-picked 60.9; Euclidean 5 clusters 58.7; 9 IoU clusters 67.2."],
  ["YOLOv3", "Darknet-53, 3 scales (strides 32/16/8), 9 anchors, sigmoid per class (BCE), one anchor per object, ignore IoU > 0.5. 57.9 AP50 in 51 ms vs RetinaNet 57.5 in 198 ms; AP 33.0 vs 37.8."],
  ["YOLOv4", "Bag of freebies (training only: Mosaic, CIoU, CmBN, SAT…) + bag of specials (Mish, CSP, SPP, PAN, SAM, DIoU-NMS). 43.5 AP, ~65 fps V100, batch 1, no TensorRT."],
  ["YOLOX table 2", "v3 baseline 38.5 → decoupled 39.6 → strong aug 42.0 → anchor-free 42.9 → multi positives 45.0 → SimOTA 47.3. Assignment +4.4 is the largest block."],
  ["YOLOv10", "Dual heads: one-to-many (TAL, training) + one-to-one (top-1, inference), same metric s·p^0.5·IoU^6. No NMS. YOLOv8-N 6.16 ms with NMS vs 1.77 forward (T4)."],
  ["2024–26 at a glance", "YOLO11: C3k2 + C2PSA, no paper. YOLOv12: area attention, needs FlashAttention. YOLO26: optional NMS-free head, no DFL, STAL, ProgLoss, MuSGD."],
  ["Why NMS is slow", "Sequential, data-dependent, ~n²/2 IoUs for n boxes above the threshold. mAP uses conf 0.001 (thousands of boxes), deployment ~0.25 (dozens)."],
  ["IoU → GIoU → DIoU → CIoU", "IoU: zero gradient if disjoint. GIoU: − empty part of C; = IoU under containment. DIoU: + ρ²/c². CIoU: + αv, v = (4/π²)(Δ arctan)², α = v/((1 − IoU) + v), no gradient through α."],
  ["DFL", "Each edge = softmax over 16 bins (0–15 × stride); ŷ = Σ P_i·i; loss −[(y_{i+1} − y) ln P_i + (y − y_i) ln P_{i+1}]; minimum = entropy of the two-bin target (0.611 at y = 6.3)."],
  ["Loss balance (YOLOv8)", "box 7.5 (CIoU), cls 0.5 (BCE), dfl 1.5; all divided by the sum of TAL target scores; box terms weighted per positive by its target score."]
];

/* ================= questions ================= */
const QS = [
  { id: "sig", type: "single", diff: 1,
    stem: "<p>Why does YOLOv2 pass its centre offsets through a sigmoid, b<sub>x</sub> = σ(t<sub>x</sub>) + c<sub>x</sub>?</p>",
    options: [
      ["To make the offsets non-negative for numerical reasons", "Bounding to the cell is the point; the sign alone would not stop boxes from wandering across the image."],
      ["To keep each predicted centre inside its own cell, which stabilized early training compared with unbounded anchor offsets", "Correct. With random early outputs, unbounded offsets send boxes anywhere; the sigmoid keeps each cell responsible for objects whose centre it contains."],
      ["To turn the offsets into probabilities", "They are positions inside a cell, not probabilities; the objectness is the probability-like output."],
      ["Because the box loss is a cross-entropy", "YOLOv2 trains the box with a regression loss; the sigmoid is about the range of the output."]
    ], correct: [1],
    explain: "<p>Clustered anchor shapes plus the bounded centre were worth almost 5 mAP on VOC 2007 (69.6 → 74.4).</p>" },
  { id: "bx", type: "numeric", diff: 1,
    stem: "<p>A YOLOv2 cell has c<sub>x</sub> = 3 on a stride-32 grid, and the network outputs t<sub>x</sub> = 0. Where is the box centre, in input pixels?</p>",
    answer: 112, tol: 0.5, unit: "px",
    mistakes: { 96: "σ(0) = 0.5, not 0: the centre is in the middle of the cell.", 3.5: "That is in grid units; multiply by the stride 32.", 128: "That is the right edge of the cell (c_x + 1 = 4 cells); σ(0) is 0.5." },
    explain: "<p>b<sub>x</sub> = σ(0) + 3 = 3.5 cells; 3.5 × 32 = 112 pixels.</p>" },
  { id: "km", type: "single", diff: 2,
    stem: "<p>Why did YOLOv2 cluster box sizes with the distance 1 − IoU instead of Euclidean distance on (w, h)?</p>",
    options: [
      ["Euclidean k-means does not converge on box sizes.", "It converges, but to worse anchors (58.7 average IoU with 5 clusters on VOC against 61.0)."],
      ["Euclidean errors grow with box size, so large boxes dominate the clusters; 1 − IoU is scale invariant and directly measures what anchor matching uses.", "Correct. A 10-pixel mismatch is minor for a 200-pixel box and severe for a 20-pixel one; IoU sees that, Euclidean distance does not."],
      ["The IoU distance is faster to compute.", "Speed is irrelevant here: clustering runs once, offline."],
      ["Euclidean distance requires normalized coordinates.", "Normalizing all sizes by the image size scales every distance by the same factor and changes nothing about which boxes dominate."]
    ], correct: [1],
    explain: "<p>In the lesson's widget, Euclidean k-means with k = 5 gives its smallest anchor 718 of the 1,500 boxes, and those small boxes average a best-anchor IoU of 0.479 against 0.570 with the IoU distance.</p>" },
  { id: "v3", type: "single", diff: 2,
    stem: "<p>YOLOv3-608 matched RetinaNet-101-800's AP<sub>50</sub> on COCO (57.9 against 57.5) but had a lower AP over IoU 0.5–0.95 (33.0 against 37.8). What does that indicate?</p>",
    options: [
      ["YOLOv3 misses more objects.", "AP50 shows it finds them about as well; recall is not the gap."],
      ["YOLOv3 finds objects as well but places its boxes less precisely, so it loses AP at the high IoU thresholds.", "Correct. A box at IoU 0.6 counts at 0.50–0.60 and fails at the seven thresholds above."],
      ["The two numbers come from different datasets.", "Both are COCO test-dev in the YOLOv3 paper's table."],
      ["RetinaNet uses a larger backbone, so AP50 is not comparable.", "The backbone explains part of the speed difference, but AP50 and AP are measured the same way for both."]
    ], correct: [1],
    explain: "<p>IoU-based losses, DFL and better assignment later targeted exactly this gap.</p>" },
  { id: "yolox", type: "multi", diff: 1,
    stem: "<p>Which are part of YOLOX? Select all that apply.</p>",
    options: [
      ["An anchor-free head with one prediction per location", "Correct: it reduced the predictions per location from 3 to 1."],
      ["A decoupled head (separate classification and regression branches)", "Correct: +1.1 AP and faster convergence in its table 2."],
      ["SimOTA dynamic label assignment", "Correct: +2.3 AP on top of multi positives (lesson 6.8)."],
      ["RoI pooling of proposals", "YOLOX is one-stage; there are no proposals."],
      ["A transformer decoder with object queries", "That is DETR (lesson 6.10)."]
    ], correct: [0, 1, 2],
    explain: "<p>It also used Mosaic and MixUp (switched off for the last 15 epochs) and trained from scratch for 300 epochs.</p>" },
  { id: "giou", type: "numeric", diff: 2,
    stem: "<p>Boxes A = [0, 0, 1, 1] and B = [2, 0, 3, 1] (x<sub>1</sub>, y<sub>1</sub>, x<sub>2</sub>, y<sub>2</sub>). What is their GIoU? Three decimals.</p>",
    answer: -0.333, tol: 0.005, unit: "",
    mistakes: { 0: "That is the IoU; subtract the empty fraction of the enclosing box.", 0.333: "Sign: GIoU subtracts the empty fraction.", "-0.667": "The empty part of C is |C| − |A ∪ B| = 3 − 2 = 1, not 2.", "-0.5": "C = [0, 0, 3, 1] has area 3, not 2: it spans the gap too." },
    explain: "<p>IoU = 0; C = [0, 0, 3, 1] with area 3; the union is 2; GIoU = 0 − (3 − 2)/3 ≈ −0.333.</p>" },
  { id: "diou", type: "numeric", diff: 2,
    stem: "<p>For the same boxes A = [0, 0, 1, 1] and B = [2, 0, 3, 1], what is the DIoU loss 1 − IoU + ρ²/c²? Two decimals.</p>",
    answer: 1.4, tol: 0.01, unit: "",
    mistakes: { 0.4: "That is only the penalty; add 1 − IoU = 1.", 1.67: "c² is the squared diagonal of C: 3² + 1² = 10, not 6.", 2: "ρ² = 4 must be divided by c² = 10.", 1.33: "That is the GIoU loss, 1 − (−0.333)." },
    explain: "<p>Centres at x = 0.5 and 2.5: ρ² = 4. C is 3 × 1: c² = 10. Loss = 1 − 0 + 0.4 = 1.4.</p>" },
  { id: "alpha", type: "single", diff: 3,
    stem: "<p>In CIoU, the aspect-ratio term is αv with α = v / ((1 − IoU) + v). How do common implementations (for example Ultralytics) treat α in backpropagation, and why?</p>",
    options: [
      ["α is differentiated like every other term, because the paper defines it as part of the loss.", "The paper does not ask for a gradient through α, and implementations compute it without one."],
      ["α is computed without gradient, as a weight: it keeps the aspect term small while the IoU is low and lets it grow as the boxes overlap, without adding a gradient through α's dependence on the IoU.", "Correct. It acts as a schedule-like weight; the extended CIoU paper even sets α = 0 below IoU 0.5."],
      ["α is a fixed hyperparameter, usually 0.5.", "α changes with every box pair: it depends on v and the IoU."],
      ["α is replaced by 1 because its gradient explodes for small boxes.", "That is the paper's fix for a different term: the factor 1/(w² + h²) in the gradient of v."]
    ], correct: [1],
    explain: "<p>Example from the widget: v = 0.171 and 1 − IoU = 0.684 give α = 0.200, so the aspect term adds 0.034 to the loss.</p>" },
  { id: "dfl", type: "numeric", diff: 3,
    stem: "<p>A box edge's target distance is y = 6.3 bins. What is the smallest value distribution focal loss can take for this target (natural logarithm)? Three decimals.</p>",
    answer: 0.611, tol: 0.003, unit: "nats",
    mistakes: { 0: "DFL is a cross-entropy against a two-bin target (0.7, 0.3); its minimum is that target's entropy, not 0.", 0.693: "ln 2 is the floor for a target exactly between two bins (y = 6.5).", 0.357: "That is only −ln 0.7; add the 0.3 · (−ln 0.3) = 0.361 term and weight the first by 0.7.", 0.265: "That is in base 10; DFL uses the natural logarithm." },
    explain: "<p>The target weights are 0.7 on bin 6 and 0.3 on bin 7. The minimum is reached when the prediction equals them: −0.7 ln 0.7 − 0.3 ln 0.3 = 0.250 + 0.361 = 0.611. The expected edge is then 0.7 · 6 + 0.3 · 7 = 6.3 exactly.</p>" },
  { id: "nmsshare", type: "numeric", diff: 2,
    stem: "<p>YOLOv10's table 1 reports YOLOv8-N on a T4 (TensorRT, FP16, batch 1) at 6.16 ms including NMS and 1.77 ms for the forward pass alone. What percentage of the total time is post-processing? Whole percent.</p>",
    answer: 71, tol: 1, unit: "%",
    mistakes: { 29: "That is the forward pass's share, 1.77 / 6.16.", 248: "That is (6.16 − 1.77) / 1.77, post-processing relative to the forward pass, not its share of the total.", 348: "That is the ratio 6.16 / 1.77 as a percentage." },
    explain: "<p>(6.16 − 1.77) / 6.16 = 0.71. For the largest model, YOLOv8-X, the share is only (16.86 − 12.83) / 16.86 = 24%: NMS hurts small models most.</p>" },
  { id: "dual", type: "single", diff: 3,
    stem: "<p>YOLOv10 trains a one-to-many head and a one-to-one head on shared features, and uses the same matching metric s·p<sup>α</sup>·IoU<sup>β</sup> (α = 0.5, β = 6) for both. Why the same metric?</p>",
    options: [
      ["So that both heads can be merged into one at inference.", "They are not merged; only the one-to-one head runs at inference."],
      ["So that the one-to-one head's single positive is also the one-to-many head's best positive, and the two heads do not push the shared features toward different predictions.", "Correct. The paper calls the difference between the heads' supervision a gap and shrinks it by aligning the metric."],
      ["Because the one-to-one head needs NMS during training.", "Neither head uses NMS in training; the one-to-one head takes the top-1 prediction per object."],
      ["Because a different β would make the one-to-one head anchor-based.", "β only weights the IoU in the ranking; it has nothing to do with anchors."]
    ], correct: [1],
    explain: "<p>On a YOLOv8-S baseline, dual training gave 44.3 AP at 2.44 ms against 44.9 AP at 7.07 ms (one-to-many with NMS) and 43.4 AP (one-to-one alone).</p>" },
  { id: "bench", type: "multi", diff: 3,
    stem: "<p>You compare \"YOLOv6-N: 1,234 fps on a T4\" (its paper) with \"YOLO11n: 1.5 ms on a T4 with TensorRT 10\" (Ultralytics docs). Which of these must you establish before saying which is faster? Select all that apply.</p>",
    options: [
      ["The batch size behind each number", "Correct. YOLOv6's 1,234 fps is throughput at batch 32; a per-image latency at batch 1 is a different quantity."],
      ["Whether NMS is included in each timing", "Correct. Neither source states it, and for a nano model NMS can cost more than the network."],
      ["The precision and TensorRT version", "Correct. YOLOv6 used TensorRT 7.2 in FP16; the YOLO11 page names TensorRT 10 without stating the precision."],
      ["Which model has the higher version number", "Version numbers come from different teams and order nothing."],
      ["The confidence threshold used for timing", "Correct. NMS time depends on how many boxes pass the threshold: thousands at 0.001, dozens at 0.25."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Then measure both in your own pipeline, on your device, at your batch and threshold, from input image to final boxes.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This IoU (used inside a GIoU loss) returns IoU &gt; 0 for some boxes that do not overlap at all. Why?</p><pre><code>iw = torch.min(a[:, 2], b[:, 2]) - torch.max(a[:, 0], b[:, 0])\nih = torch.min(a[:, 3], b[:, 3]) - torch.max(a[:, 1], b[:, 1])\ninter = iw * ih\nunion = area(a) + area(b) - inter\niou = inter / union</code></pre>",
    options: [
      ["The union should not subtract the intersection.", "It should: |A ∪ B| = |A| + |B| − |A ∩ B|."],
      ["iw and ih are not clamped at zero: for boxes separated in both x and y, both are negative and their product is positive. Use iw.clamp(min=0) * ih.clamp(min=0).", "Correct. Two negatives multiply to a positive 'intersection'."],
      ["torch.min and torch.max are swapped.", "The formula is right apart from the clamping."],
      ["The division needs an epsilon.", "Good practice for zero-area boxes, but it does not create positive IoUs for disjoint boxes."]
    ], correct: [1],
    explain: "<p>Add a small epsilon to the union as well, to avoid division by zero for degenerate boxes.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of first release, earliest first.</p>",
    items: ["YOLOv2", "YOLOv3", "YOLOv4", "YOLOX", "YOLOv10", "YOLO26"],
    start: [3, 0, 5, 4, 2, 1],
    explain: "<p>December 2016 → April 2018 → April 2020 → July 2021 → May 2024 → January 2026.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "loss", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why have detectors moved from L1/L2 box regression to IoU-based losses? Explain IoU, GIoU, DIoU and CIoU losses and the failure case each one fixes.",
    model: `<ul>
<li><b>L1/L2 on coordinates:</b> treats the four numbers independently, while IoU couples them; not scale invariant. With ground truth [0, 0, 100, 100], predictions with the same L1 error of 40 have IoUs from 0.600 to 0.714, and on a 20-pixel box the same error can mean IoU 0.</li>
<li><b>IoU loss</b> (UnitBox: −ln IoU; today mostly 1 − IoU): matches the metric, scale invariant; zero gradient when the boxes do not overlap, because the clamped intersection is constant.</li>
<li><b>GIoU:</b> subtracts |C − A ∪ B| / |C|; gives a gradient for disjoint boxes; equals IoU under containment; slow for horizontally or vertically aligned boxes, since it can grow the box before moving it.</li>
<li><b>DIoU:</b> adds ρ²/c²; pulls the centres together directly, also under containment; faster in the paper's simulation (1.7 million cases).</li>
<li><b>CIoU:</b> adds αv for the aspect ratio, α = v/((1 − IoU) + v), computed without gradient in implementations; its v ignores size, which EIoU fixes.</li>
</ul>
<p>Numbers: YOLOv3 on VOC, AP 46.57 (IoU loss) → 47.73 (GIoU) → 48.10 (DIoU) → 49.21 (CIoU); larger gains at AP75. Gains from the loss are usually smaller than from assignment and data.</p>`,
    must: ["Coupling and scale problems of L1", "Zero gradient of the IoU loss for disjoint boxes", "What each extension adds and its own failure case"],
    nice: ["Containment case for GIoU", "DIoU-NMS"],
    senior: ["Relative importance compared with assignment and labels", "Implementation details: α without gradient, epsilons, zero-area boxes"],
    flags: ["Says the IoU loss works for disjoint boxes", "Confuses GIoU's enclosing box with the union"],
    follow: ["Why does DETR add an L1 term to GIoU?", "What breaks for zero-area boxes?", "How would you regress rotated boxes?"] },
  { id: "anchor", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the IoU between two boxes that share a centre, use it to define k-means for anchors, and explain YOLOv2's and YOLOv5's decoding equations and why they are bounded.",
    model: `<p><b>Centred IoU:</b> boxes (w₁, h₁), (w₂, h₂) with the same centre overlap in min(w₁, w₂) × min(h₁, h₂), so IoU = m / (w₁h₁ + w₂h₂ − m) with m = min(w₁, w₂)·min(h₁, h₂). Scale invariant: multiplying all sizes by λ multiplies every area by λ².</p>
<p><b>k-means:</b> distance d = 1 − IoU; assign each box to the centre with the highest IoU; update each centre to the mean width and height of its boxes (a heuristic, since the mean is not the IoU-optimal centre); objective: average best-anchor IoU. Choose k from the curve (YOLOv2: 5 clusters, 61.0 on VOC, matching 9 hand-picked anchors; YOLOv3: 9).</p>
<p><b>Decoding:</b> b_x = σ(t_x) + c_x keeps the centre inside its cell, so random early outputs cannot send boxes across the image; b_w = p_w e^(t_w) makes the anchor the default and treats doubling and halving symmetrically. Objectness σ(t_o) is trained toward IoU. The sigmoid is flat near the cell edges (t = 4.60 needed for 0.99, slope 0.0099). YOLOv5: b_x = 2σ(t_x) − 0.5 + c_x reaches half a cell into the neighbours (so neighbouring cells can be positives), b_w = p_w(2σ(t_w))² is at most 4× the anchor, matching its assignment rule anchor_t = 4.</p>`,
    must: ["Centred IoU formula", "k-means with 1 − IoU and the update rule", "Decoding equations and the role of the bounds"],
    nice: ["Choosing k", "Log-space scale argument"],
    senior: ["The mean update is not the IoU-optimal centre", "YOLOv5's bounds tied to its assignment rule"],
    flags: ["Uses Euclidean distance without comment", "Says the sigmoid is applied to the width in YOLOv2"],
    follow: ["How would you re-cluster for a new dataset?", "What happens to an object whose centre lies on a cell border?", "Why can several cells be positive in YOLOv5?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your fine-tuned YOLO model on a parts-inspection dataset reaches 0.92 AP50 but only 0.48 AP75. The customer needs precise boxes for measurement. What do you investigate?",
    model: `<ul>
<li><b>Label quality:</b> inconsistent box tightness between annotators caps AP75; measure inter-annotator IoU on a sample and write guidelines or re-label.</li>
<li><b>Resolution and stride:</b> small parts at stride 8 or coarser have coarse localization; raise the input size or tile; check the size distribution.</li>
<li><b>Assignment and anchors:</b> anchors far from the data's shapes, or too few positives per object; check anchor coverage or use an anchor-free head with task-aligned assignment.</li>
<li><b>Loss and its balance:</b> an IoU-based loss (CIoU/GIoU) plus DFL or L1; log each term and its gradient norm; check the normalization before changing weights.</li>
<li><b>Score–box mismatch:</b> NMS keeps the highest score, not the best box; IoU-aware classification targets help.</li>
<li><b>Augmentation:</b> Mosaic and scale jitter create cropped, ambiguous boxes; switch Mosaic off for the last epochs.</li>
<li><b>Measure what matters:</b> AP at several IoU thresholds, per-size AP, and the per-edge error in pixels, which is what the customer needs.</li>
</ul>`,
    must: ["Label consistency check", "Resolution and stride", "IoU-based losses, their balance and assignment"],
    nice: ["Augmentation effects", "Score–box mismatch in NMS"],
    senior: ["Defining the metric the customer needs (edge error in pixels)", "Inter-annotator IoU as a ceiling"],
    flags: ["Only trains longer", "Ignores annotation quality"],
    follow: ["How do you measure inter-annotator agreement for boxes?", "When would you switch to segmentation instead?", "How would DFL's distribution help here?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Choose and plan a real-time detector for 8 cameras on an edge box with a mid-range GPU, detecting people and forklifts in a warehouse at 15 fps per camera.",
    model: `<ul>
<li><b>Budget:</b> 8 × 15 = 120 frames per second, about 8 ms per frame on average if frames from all cameras are batched; decode, resize and post-processing are inside that budget.</li>
<li><b>Candidates:</b> small and medium YOLO-family models (YOLOv8/11, YOLOv10 or YOLO26 with the NMS-free head, YOLOX), and a real-time DETR for comparison; TensorRT FP16 or INT8.</li>
<li><b>NMS:</b> at the deployment threshold (for example 0.3) NMS is cheap, but in a crowded aisle it grows; NMS-free heads make latency predictable. Measure the 99th percentile, not only the median.</li>
<li><b>Input size:</b> from the smallest person at the farthest distance; 640 often suffices; crop or tile zones if needed.</li>
<li><b>Data:</b> footage across shifts, lighting and occlusion; negatives (racks, pallets); fine-tune from COCO weights.</li>
<li><b>Evaluation:</b> recall and precision per class at the operating threshold, per camera; latency end to end at batch 8; false alarms per hour for safety alerts.</li>
<li><b>Constraints:</b> licence (AGPL-3.0 for Ultralytics, Apache-2.0 for YOLOX), export support, maintenance; monitoring and a retraining loop with hard cases.</li>
</ul>`,
    must: ["Latency budget arithmetic", "Model choice with export and precision", "Data and evaluation plan"],
    nice: ["NMS-free heads and tail latency", "Batching across cameras"],
    senior: ["Licence and maintenance", "Monitoring and retraining loop"],
    flags: ["Picks the largest model without a budget", "Quotes paper fps as the deployed speed"],
    follow: ["How would you handle a new forklift model?", "What changes at night?", "How do you set alert thresholds?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Walk through YOLOX's table 2 (from a YOLOv3 baseline to YOLOX). What does it teach about attributing gains in detection papers, and what would you check before applying its conclusions to your own detector?",
    model: `<p><b>The table</b> (COCO val, 640 px, V100, FP16, batch 1, without post-processing): YOLOv3 baseline 38.5 → decoupled head 39.6 → Mosaic and MixUp 42.0 → anchor-free 42.9 → multi positives 45.0 → SimOTA 47.3; NMS-free 46.5.</p>
<ul>
<li><b>Recipe:</b> the baseline already includes a modern recipe (300 epochs, EMA, cosine schedule, IoU loss); the original YOLOv3 reported 33.0 on test-dev. Part of any "new model" gain is the recipe.</li>
<li><b>Assignment dominates:</b> multi positives plus SimOTA give +4.4, more than the head changes (+2.0) and augmentation (+2.4).</li>
<li><b>Order matters:</b> a cumulative ablation measures each change given the previous ones; the decoupled head's +1.1 might differ without strong augmentation. Gains are not additive in general.</li>
<li><b>Latency in context:</b> excluding post-processing hides NMS cost, which is exactly what the NMS-free row trades (−0.8 AP, +2.4 ms of network time in 2021).</li>
<li><b>Before applying it:</b> re-run the key steps on your data and model size (small models dropped MixUp in YOLOX), measure end to end, and check that the evaluation split and thresholds match.</li>
</ul>`,
    must: ["Reads the table correctly: assignment largest", "Recipe effect on the baseline", "Cumulative ablation caveat"],
    nice: ["Latency excludes post-processing", "NMS-free row and what changed later (YOLOv10)"],
    senior: ["Interaction effects between changes", "How to verify on one's own data and size"],
    flags: ["Credits the anchor-free head with most of the gain", "Compares val and test-dev numbers as equal"],
    follow: ["Why might the decoupled head matter more for end-to-end training?", "How would you design an ablation that removes order effects?", "What did YOLOv10 change to make NMS-free worth it?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l09",
  setup() {
    Km.init(); Nms.init(); Bl.init(); Cv.init(); Dfl.init();
    Course.onTheme(() => { Km.render(); Nms.render(); Bl.render(); Cv.render(); Dfl.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
