/* Lesson 6.1 · Detection fundamentals and metrics */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
function inter(a, b) { return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); }
function iou(a, b) { const i = inter(a, b), u = area(a) + area(b) - i; return u > 0 ? i / u : 0; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

/* ================= IoU playground ================= */
const Iou = (function () {
  const PRE = [
    [[100, 80, 200, 180], [150, 80, 250, 180]],
    [[80, 60, 280, 240], [130, 100, 230, 200]],
    [[60, 100, 140, 180], [220, 140, 300, 220]],
    [[180, 140, 190, 150], [182, 140, 192, 150]]
  ];
  let boxes = PRE[0].map(b => b.slice()), drag = null;
  const OX = 10, OY = 10;
  function render() {
    const svg = $("#svgIou"); svg.innerHTML = "";
    const [A, B] = boxes;
    svgEl("rect", { x: OX, y: OY, width: 400, height: 300, fill: css("--sunk"), stroke: css("--line") }, svg);
    const C = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])];
    svgEl("rect", { x: OX + C[0], y: OY + C[1], width: C[2] - C[0], height: C[3] - C[1], fill: "none", stroke: css("--muted"), "stroke-dasharray": "5 4" }, svg);
    const I = [Math.max(A[0], B[0]), Math.max(A[1], B[1]), Math.min(A[2], B[2]), Math.min(A[3], B[3])];
    [[A, "--accent"], [B, "--hot"]].forEach(([b, c], k) => {
      const r = svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: css(c), "fill-opacity": 0.15, stroke: css(c), "stroke-width": 2, style: "cursor:move" }, svg);
      r.addEventListener("pointerdown", e => { const p = svgPt(svg, e); drag = { k, mode: "move", x: p.x, y: p.y, b0: b.slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); });
      const h = svgEl("rect", { x: OX + b[2] - 6, y: OY + b[3] - 6, width: 12, height: 12, rx: 2, fill: css(c), style: "cursor:nwse-resize" }, svg);
      h.addEventListener("pointerdown", e => { const p = svgPt(svg, e); drag = { k, mode: "size", x: p.x, y: p.y, b0: b.slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
    });
    if (I[2] > I[0] && I[3] > I[1]) svgEl("rect", { x: OX + I[0], y: OY + I[1], width: I[2] - I[0], height: I[3] - I[1], fill: css("--ink"), "fill-opacity": 0.25, "pointer-events": "none" }, svg);
    txt(svg, { x: OX + 4, y: OY + 14 }, "400 × 300 image");
    /* area bars */
    const aA = area(A), aB = area(B), aI = inter(A, B), aU = aA + aB - aI, aC = area(C), v = aU > 0 ? aI / aU : 0, g = v - (aC - aU) / aC;
    const X0 = 440, X1 = 664, mx = aC;
    [["|A| ground truth", aA, "--accent"], ["|B| prediction", aB, "--hot"], ["|A ∩ B|", aI, "--ink"], ["|A ∪ B|", aU, "--good"], ["|C| enclosing", aC, "--muted"]].forEach(([l, val, c], i) => {
      const y = 30 + i * 48;
      txt(svg, { x: X0, y }, `${l}: ${Math.round(val).toLocaleString("en-US")}`);
      svgEl("rect", { x: X0, y: y + 6, width: Math.max(1, val / mx * (X1 - X0)), height: 14, rx: 2, fill: css(c), "fill-opacity": c === "--ink" ? 0.35 : 0.6 }, svg);
    });
    txt(svg, { x: X0, y: 290, class: "ks-t" }, `IoU ${v.toFixed(3)} · GIoU ${g.toFixed(3)}`);
    const W = W2 => `${W2}`;
    const fmtB = b => `(${b.map(z => Math.round(z)).join(", ")})`;
    $("#iouRes").innerHTML = resCells([
      ["IoU", v.toFixed(3), `${Math.round(aI)} / ${Math.round(aU)}`],
      ["GIoU", g.toFixed(3), `IoU − (|C| − |A ∪ B|)/|C| = ${v.toFixed(3)} − ${((aC - aU) / aC).toFixed(3)}`],
      ["Prediction, corners", fmtB(B), "x₁, y₁, x₂, y₂"],
      ["Prediction, COCO", fmtB([B[0], B[1], B[2] - B[0], B[3] - B[1]]), "x, y, w, h"],
      ["Prediction, YOLO", `(${((B[0] + B[2]) / 800).toFixed(3)}, ${((B[1] + B[3]) / 600).toFixed(3)}, ${((B[2] - B[0]) / 400).toFixed(3)}, ${((B[3] - B[1]) / 300).toFixed(3)})`, W("cx, cy, w, h normalized by 400 × 300")]
    ]);
  }
  function move(e) {
    if (!drag) return;
    const svg = $("#svgIou"), p = svgPt(svg, e), dx = p.x - drag.x, dy = p.y - drag.y, b = boxes[drag.k], b0 = drag.b0;
    if (drag.mode === "move") {
      const w = b0[2] - b0[0], h = b0[3] - b0[1];
      const nx = Math.max(0, Math.min(400 - w, b0[0] + dx)), ny = Math.max(0, Math.min(300 - h, b0[1] + dy));
      b[0] = nx; b[1] = ny; b[2] = nx + w; b[3] = ny + h;
    } else { b[2] = Math.max(b0[0] + 4, Math.min(400, b0[2] + dx)); b[3] = Math.max(b0[1] + 4, Math.min(300, b0[3] + dy)); }
    render();
  }
  function init() {
    const svg = $("#svgIou");
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", () => { drag = null; });
    svg.addEventListener("pointercancel", () => { drag = null; });
    segInit("iouP", 0, v => { boxes = PRE[v].map(b => b.slice()); render(); });
    render();
  }
  return { init, render };
})();

/* ================= NMS ================= */
const Nms = (function () {
  const GT = [[40, 80, 100, 240], [150, 70, 212, 235], [165, 80, 226, 242], [330, 75, 392, 240], [480, 90, 540, 250]];
  const CAND = (function () {
    const R = mulberry32(5), g = gaussFrom(R), C = [];
    GT.forEach((b, k) => {
      const n = k === 2 ? 5 : 6, top = k === 2 ? 0.72 : 0.92 - 0.04 * k;
      for (let i = 0; i < n; i++) {
        const j = i === 0 ? 2 : 7;
        C.push({ b: [b[0] + g() * j, b[1] + g() * j, b[2] + g() * j, b[3] + g() * j], s: Math.max(0.12, top - i * 0.09 - R() * 0.05) });
      }
    });
    C.push({ b: [590, 40, 650, 160], s: 0.34 }, { b: [260, 200, 300, 260], s: 0.22 });
    return C;
  })();
  let mode = 0;
  function run(T, sigma, final) {
    let L = CAND.map((c, i) => ({ i, b: c.b, s: c.s, keep: false }));
    const kept = [];
    if (mode === 0) {
      L.sort((a, b) => b.s - a.s);
      const alive = L.map(() => true);
      for (let a = 0; a < L.length; a++) {
        if (!alive[a]) continue; kept.push(L[a]);
        for (let b = a + 1; b < L.length; b++) if (alive[b] && iou(L[a].b, L[b].b) > T) alive[b] = false;
      }
    } else {
      let pool = L.slice();
      while (pool.length) {
        pool.sort((a, b) => b.s - a.s);
        const m = pool.shift(); kept.push(m);
        pool.forEach(o => { const v = iou(m.b, o.b); o.s *= Math.exp(-v * v / sigma); });
      }
    }
    const final2 = kept.filter(k => k.s >= final);
    final2.forEach(k => { k.keep = true; });
    return { all: L, kept: final2 };
  }
  function render() {
    const T = +$("#nmT").value, sg = +$("#nmS").value, fc = +$("#nmC").value;
    $("#nmTOut").textContent = T.toFixed(2); $("#nmSOut").textContent = sg.toFixed(2); $("#nmCOut").textContent = fc.toFixed(2);
    const R = run(T, sg, fc), svg = $("#svgNms"); svg.innerHTML = "";
    svgEl("rect", { x: 10, y: 10, width: 660, height: 280, fill: css("--sunk"), stroke: css("--line") }, svg);
    GT.forEach(b => svgEl("rect", { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--muted"), "stroke-width": 2, "stroke-dasharray": "6 4" }, svg));
    R.all.filter(c => !c.keep).forEach(c => svgEl("rect", { x: c.b[0], y: c.b[1], width: c.b[2] - c.b[0], height: c.b[3] - c.b[1], fill: "none", stroke: css("--hot"), "stroke-opacity": 0.22 }, svg));
    const sorted = R.kept.slice().sort((a, b) => b.s - a.s), used = new Set();
    let tp = 0, fp = 0;
    sorted.forEach(c => {
      let best = -1, bv = 0.5; GT.forEach((g, k) => { const v = iou(c.b, g); if (!used.has(k) && v >= bv) { bv = v; best = k; } });
      const ok = best >= 0; if (ok) { used.add(best); tp++; } else fp++;
      svgEl("rect", { x: c.b[0], y: c.b[1], width: c.b[2] - c.b[0], height: c.b[3] - c.b[1], fill: "none", stroke: css(ok ? "--accent" : "--bad"), "stroke-width": 2.2 }, svg);
      txt(svg, { x: c.b[0] + 3, y: c.b[1] - 4, class: "ks-t" }, c.s.toFixed(2)).setAttribute("fill", css(ok ? "--accent" : "--bad"));
    });
    const iou23 = iou(GT[1], GT[2]);
    $("#nmsRes").innerHTML = resCells([
      ["Kept", String(R.kept.length), `of ${CAND.length} candidates`],
      ["True positives", `${tp} of ${GT.length}`, `${GT.length - tp} person${GT.length - tp === 1 ? "" : "s"} missed`],
      ["False positives", String(fp), "duplicates or background (red)"],
      ["Overlap of the two close people", iou23.toFixed(2), mode === 0 ? (T < iou23 ? "above the threshold: one of them can be suppressed" : "below the threshold: both can survive") : "soft-NMS only lowers the second one's score"]
    ]);
  }
  function init() {
    segInit("nmM", mode, v => { mode = v; render(); });
    ["nmT", "nmS", "nmC"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= AP calculator ================= */
const Ap = (function () {
  const G = 60;
  const sig = z => 1 / (1 + Math.exp(-z));
  function make(noise, q, dup) {
    const R = mulberry32(11), g = gaussFrom(R), D = [];
    for (let k = 0; k < G; k++) {
      const w = 20 + R() * 100, h = 20 + R() * 100, gt = [0, 0, w, h];
      const pick = R(), e1 = [g(), g(), g(), g()], e2 = [g(), g(), g(), g()], n1 = g(), n2 = g(), rd = R();
      if (pick > 0.9) continue;
      const box = (e, m) => [e[0] * noise * w * m, e[1] * noise * h * m, w + e[2] * noise * w * m, h + e[3] * noise * h * m];
      const b1 = box(e1, 1), v1 = iou(b1, gt);
      D.push({ gt: k, v: v1, s: sig(q * 10 * (v1 - 0.6) + (1 - q) * 2 * n1 + 1) });
      if (dup && rd < 0.25) { const b2 = box(e2, 1.6), v2 = iou(b2, gt); D.push({ gt: k, v: v2, s: sig(q * 10 * (v2 - 0.6) + (1 - q) * 2 * n2 + 0.2) }); }
    }
    for (let i = 0; i < 25; i++) D.push({ gt: -1, v: 0, s: sig(-1 + g()) });
    return D.sort((a, b) => b.s - a.s);
  }
  function evalAt(D, t) {
    const used = new Set(); let tp = 0, fp = 0; const P = [], Rr = [];
    D.forEach(d => { if (d.gt >= 0 && d.v >= t && !used.has(d.gt)) { used.add(d.gt); tp++; } else fp++; P.push(tp / (tp + fp)); Rr.push(tp / G); });
    const interp = P.slice(); for (let i = interp.length - 2; i >= 0; i--) interp[i] = Math.max(interp[i], interp[i + 1]);
    const pAt = r => { for (let i = 0; i < Rr.length; i++) if (Rr[i] >= r - 1e-12) return interp[i]; return 0; };
    let all = 0, prev = 0; for (let i = 0; i < Rr.length; i++) { if (Rr[i] > prev) { all += (Rr[i] - prev) * interp[i]; prev = Rr[i]; } }
    let a11 = 0; for (let k = 0; k <= 10; k++) a11 += pAt(k / 10) / 11;
    let a101 = 0; for (let k = 0; k <= 100; k++) a101 += pAt(k / 100) / 101;
    return { P, R: Rr, interp, all, a11, a101, maxR: tp / G };
  }
  function render() {
    const t = +$("#apT").value, noise = +$("#apL").value, q = +$("#apQ").value, dup = $("#apD").checked;
    $("#apTOut").textContent = t.toFixed(2); $("#apLOut").textContent = noise.toFixed(2); $("#apQOut").textContent = q.toFixed(1);
    const D = make(noise, q, dup), E = evalAt(D, t);
    const svg = $("#svgApA"); svg.innerHTML = "";
    const x0 = 44, x1 = 320, y0 = 12, y1 = 240, X = r => x0 + r * (x1 - x0), Y = p => y1 - p * (y1 - y0);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v.toFixed(2)); if (v) txt(svg, { x: X(v), y: y1 + 15, "text-anchor": v === 1 ? "end" : "middle" }, v.toFixed(2)); });
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end" }, "recall →");
    txt(svg, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "precision");
    let d = `M${X(0)} ${Y(0)}`, pr = 0;
    E.R.forEach((r, i) => { if (r > pr) { d += ` L${X(pr)} ${Y(E.interp[i])} L${X(r)} ${Y(E.interp[i])}`; pr = r; } });
    d += ` L${X(pr)} ${Y(0)} Z`;
    svgEl("path", { d, fill: css("--accent"), "fill-opacity": 0.18, stroke: css("--accent"), "stroke-width": 1.6 }, svg);
    let raw = ""; E.R.forEach((r, i) => { raw += (i ? "L" : "M") + X(r).toFixed(1) + " " + Y(E.P[i]).toFixed(1); });
    svgEl("path", { d: raw, fill: "none", stroke: css("--hot"), "stroke-width": 1 }, svg);
    svgEl("line", { x1: x0, y1: 282, x2: x0 + 18, y2: 282, stroke: css("--hot") }, svg); txt(svg, { x: x0 + 24, y: 286 }, "raw");
    svgEl("rect", { x: x0 + 70, y: 276, width: 14, height: 10, fill: css("--accent"), "fill-opacity": 0.3, stroke: css("--accent") }, svg); txt(svg, { x: x0 + 90, y: 286 }, "interpolated (area = AP)");
    /* AP vs threshold */
    const s2 = $("#svgApB"); s2.innerHTML = "";
    const ths = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95], aps = ths.map(th => evalAt(D, th).a101), mean = aps.reduce((a, b) => a + b, 0) / 10;
    const bw = (x1 - x0) / ths.length;
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v.toFixed(2)); });
    ths.forEach((th, i) => {
      svgEl("rect", { x: x0 + i * bw + 3, y: Y(aps[i]), width: bw - 6, height: y1 - Y(aps[i]), rx: 2, fill: css(Math.abs(th - t) < 1e-9 ? "--hot" : "--accent"), "fill-opacity": 0.8 }, s2);
      if (i % 2 === 0) txt(s2, { x: x0 + i * bw + bw / 2, y: y1 + 15, "text-anchor": "middle" }, th.toFixed(2));
    });
    svgEl("line", { x1: x0, y1: Y(mean), x2: x1, y2: Y(mean), stroke: css("--ink"), "stroke-width": 1.5, "stroke-dasharray": "5 3" }, s2);
    txt(s2, { x: x1, y: Y(mean) - 5, "text-anchor": "end" }, `COCO AP = ${mean.toFixed(3)}`);
    txt(s2, { x: x1, y: y1 + 31, "text-anchor": "end" }, "IoU threshold →");
    txt(s2, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "AP (101-point)");
    const tp = Math.round(E.maxR * G);
    $("#apRes").innerHTML = resCells([
      [`AP @ IoU ${t.toFixed(2)}`, E.all.toFixed(3), "area under the interpolated curve (VOC2010+)"],
      ["11-point (VOC2007)", E.a11.toFixed(3), `101-point (COCO): ${E.a101.toFixed(3)}`],
      ["AP50 / AP75", `${aps[0].toFixed(3)} / ${aps[5].toFixed(3)}`, "101-point"],
      ["COCO AP", mean.toFixed(3), "mean over IoU 0.50:0.05:0.95"],
      ["Max recall", E.maxR.toFixed(2), `${tp} of ${G} objects matched · ${D.length} detections`]
    ]);
  }
  function init() { ["apT", "apL", "apQ"].forEach(id => $("#" + id).addEventListener("input", render)); $("#apD").addEventListener("change", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Box formats", "Corners (x₁,y₁,x₂,y₂) · COCO (x,y,w,h) · center (cx,cy,w,h) · YOLO = center normalized by image size."],
  ["IoU", "|A ∩ B| / |A ∪ B|, with intersection side max(0, min(x₂) − max(x₁)). Scale-invariant, 0–1."],
  ["GIoU", "IoU − |C \\ (A ∪ B)|/|C|, C = smallest enclosing box. Range −1…1; informative for disjoint boxes."],
  ["Greedy NMS", "Sort by score; keep best; drop boxes with IoU > threshold; repeat. Per class. O(n²) worst case."],
  ["Soft-NMS", "Decay scores: s·exp(−IoU²/σ) instead of deleting. Helps crowds; ~+1 AP on COCO for two-stage detectors."],
  ["Matching for AP", "Sort detections by score; TP if IoU ≥ t with an unmatched GT; duplicates are FP; misses are FN."],
  ["Average precision", "Area under the interpolated PR curve, p_interp(r) = max precision at recall ≥ r."],
  ["PASCAL VOC", "20 classes, IoU ≥ 0.5; 11-point AP (2007) → full area (2010+); 'difficult' objects ignored."],
  ["COCO AP", "Mean over IoU 0.50:0.05:0.95, 101 recall points, ≤ 100 dets/image, 80 classes. Also AP50, AP75."],
  ["COCO sizes", "Small < 32² px area, medium 32²–96², large > 96². Report AP_S, AP_M, AP_L."],
  ["Small objects and IoU", "1-D shift d on a w-wide box: IoU = (w − d)/(w + d). 2 px on 10 px → 0.67."],
  ["AP ≠ operating point", "Deployments use one threshold; choose it on validation for the product's precision/recall need."]
];

/* ================= questions ================= */
const QS = [
  { id: "iou", type: "numeric", diff: 1,
    stem: "<p>Box A = (0, 0, 4, 4) and box B = (2, 2, 6, 6) in corner format. What is their IoU? Three decimals.</p>",
    answer: 0.143, tol: 0.002, unit: "",
    mistakes: { 0.25: "That is |A ∩ B| / |A|. Divide by the union: 16 + 16 − 4 = 28.", 0.125: "You divided by |A| + |B| = 32 without subtracting the intersection." },
    explain: "Intersection 2 × 2 = 4; union 16 + 16 − 4 = 28; IoU = 4/28 = 1/7 ≈ 0.143." },
  { id: "giou", type: "numeric", diff: 2,
    stem: "<p>A = (0, 0, 2, 2) and B = (3, 0, 5, 2). What is their GIoU? One decimal.</p>",
    answer: -0.2, tol: 0.01, unit: "",
    mistakes: { 0: "That is the IoU. GIoU subtracts the empty fraction of the enclosing box C = (0, 0, 5, 2).", "-0.4": "C has area 10, union 8: the empty part is 2/10 = 0.2." },
    explain: "IoU = 0; union 8; C = 5 × 2 = 10; GIoU = 0 − (10 − 8)/10 = −0.2." },
  { id: "fmt", type: "numeric", diff: 1,
    stem: "<p>A box in corner format (100, 50, 300, 250) is in a 640 × 480 image. What is its normalized center x in YOLO format? Four decimals.</p>",
    answer: 0.3125, tol: 0.0005, unit: "",
    mistakes: { 0.1563: "That is x₁/640. The center is (100 + 300)/2 = 200.", 0.4167: "Normalize x by the image width (640), not the height." },
    explain: "c_x = 200, divided by 640 = 0.3125. Width 200/640 = 0.3125 too; c_y = 150/480 = 0.3125; h = 200/480 ≈ 0.4167." },
  { id: "crowd", type: "single", diff: 1,
    stem: "<p>Why does greedy NMS hurt detection in crowds?</p>",
    options: [
      ["It is too slow for many boxes.", "Speed is not the accuracy problem."],
      ["Distinct objects that overlap more than the IoU threshold are treated as duplicates, so the lower-scoring true detection is deleted.", "Correct."],
      ["It only works for one class.", "It runs per class (or class-agnostic); that is not the issue."],
      ["It changes the box coordinates.", "Greedy NMS only removes boxes."]
    ], correct: [1],
    explain: "Raising the threshold keeps them but leaves more duplicates elsewhere; soft-NMS and density-aware NMS address the trade-off." },
  { id: "soft", type: "multi", diff: 2,
    stem: "<p>Which statements about soft-NMS are true? Select all that apply.</p>",
    options: [
      ["It lowers the scores of boxes that overlap the selected box, more for larger overlap.", "Correct."],
      ["It requires retraining the detector.", "It is a drop-in post-processing change."],
      ["A neighboring object with moderate overlap can survive with a reduced score.", "Correct."],
      ["It removes the need for any final score threshold.", "Low-scored boxes still need a threshold or a top-k limit."]
    ], correct: [0, 2],
    explain: "Gaussian decay: s ← s·exp(−IoU²/σ)." },
  { id: "dup", type: "single", diff: 1,
    stem: "<p>Two detections overlap the same ground-truth object, both with IoU 0.8 and scores 0.9 and 0.7. How are they counted when computing AP at IoU 0.5?</p>",
    options: [
      ["Two true positives", "Each object can be matched once."],
      ["One true positive (the 0.9 detection) and one false positive", "Correct: the duplicate is a false positive."],
      ["One true positive; the duplicate is ignored", "Duplicates are penalized."],
      ["Two false positives, because they overlap each other", "Overlap between detections is irrelevant to matching."]
    ], correct: [1],
    explain: "That is why NMS matters for AP: unsuppressed duplicates lower precision." },
  { id: "rec", type: "numeric", diff: 1,
    stem: "<p>A dataset has 50 ground-truth objects. The 40 highest-scoring detections contain 30 true positives. What is the recall at that point? Two decimals.</p>",
    answer: 0.6, tol: 0.005, unit: "",
    mistakes: { 0.75: "That is precision (30/40). Recall divides by the number of objects (50).", 0.8: "That is 40/50, the number of detections over objects." },
    explain: "Recall = 30/50 = 0.60; precision = 30/40 = 0.75." },
  { id: "voccoco", type: "multi", diff: 2,
    stem: "<p>Which statements correctly describe how VOC and COCO evaluation differ? Select all that apply.</p>",
    options: [
      ["VOC uses a single IoU threshold of 0.5; COCO AP averages over thresholds from 0.5 to 0.95.", "Correct."],
      ["COCO interpolates precision at 101 recall points; VOC2007 used 11.", "Correct."],
      ["COCO reports AP separately for small, medium and large objects.", "Correct."],
      ["COCO AP numbers are usually higher than VOC mAP for the same detector.", "Usually much lower, because of the stricter thresholds."]
    ], correct: [0, 1, 2],
    explain: "COCO's AP50 is the closest to VOC's metric." },
  { id: "small", type: "numeric", diff: 1,
    stem: "<p>In COCO evaluation, objects with area below what number of pixels count as 'small'?</p>",
    answer: 1024, tol: 0.5, unit: "px²",
    mistakes: { 32: "32 is the side length; the threshold is on area: 32² = 1,024.", 9216: "That is 96², the boundary between medium and large." },
    explain: "Small < 32² = 1,024; medium 32²–96²; large > 96² = 9,216 pixels of area." },
  { id: "shift", type: "numeric", diff: 2,
    stem: "<p>A 10 × 10 pixel prediction is shifted 2 pixels horizontally from an identical ground-truth box. What is the IoU? Three decimals.</p>",
    answer: 0.667, tol: 0.002, unit: "",
    mistakes: { 0.8: "That is the overlap over one box (8/10). Divide by the union, 12 × 10.", 0.96: "That would be a 100-pixel box." },
    explain: "Overlap 8 × 10 = 80; union 12 × 10 = 120; IoU = (w − d)/(w + d) = 8/12 ≈ 0.667: already failing AP75." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This IoU function sometimes returns a positive IoU for boxes that do not overlap at all. Why?</p><pre>def iou(a, b):\n    iw = min(a[2], b[2]) - max(a[0], b[0])\n    ih = min(a[3], b[3]) - max(a[1], b[1])\n    inter = iw * ih\n    union = area(a) + area(b) - inter\n    return inter / union</pre>",
    options: [
      ["The union is computed incorrectly.", "The formula is right once the intersection is right."],
      ["iw and ih are not clamped at zero: when boxes are separated in both x and y, both are negative and their product is positive. Use max(0, ·) for each side.", "Correct."],
      ["It should use max for the right edge and min for the left edge.", "That would compute the enclosing box."],
      ["Integer division truncates the result.", "Python 3 '/' is float division."]
    ], correct: [1],
    explain: "When separated in only one axis, the product is negative instead: also wrong. Clamp both sides." },
  { id: "ap75", type: "single", diff: 2,
    stem: "<p>A detector has AP50 = 0.72 but AP75 = 0.31. What does this most likely indicate?</p>",
    options: [
      ["It misses many objects.", "Missed objects would lower AP50 as well."],
      ["It finds objects but localizes them imprecisely: boxes overlap enough for IoU 0.5 but not 0.75.", "Correct."],
      ["It produces too many duplicates.", "Duplicates affect both thresholds."],
      ["The evaluation is broken.", "This gap is common for detectors with weak box regression."]
    ], correct: [1],
    explain: "Look at box regression, label quality, feature resolution, or IoU-based losses (lesson 6.9)." },
  { id: "op", type: "single", diff: 2,
    stem: "<p>Two detectors have the same COCO AP. Can one still be clearly better for your product?</p>",
    options: [
      ["No; equal AP means equal behavior.", "AP averages over all thresholds."],
      ["Yes: AP summarizes all operating points; at the single threshold you deploy, their precision and recall can differ, as can per-class and per-size behavior and latency.", "Correct."],
      ["Only if they use different backbones.", "Irrelevant."],
      ["Only on VOC, not COCO.", "Holds for any AP."]
    ], correct: [1],
    explain: "Compare precision–recall at the operating point that matters, per class and object size." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these detection benchmarks in chronological order of their first release, earliest first.</p>",
    items: ["PASCAL VOC challenge", "ImageNet detection challenge", "MS COCO", "Open Images (detection)", "LVIS"],
    start: [2, 4, 0, 3, 1],
    explain: "2005 → 2013 → 2014 → 2018 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "ap", code: "M", label: "Derivation", diff: 2,
    prompt: "Walk through exactly how average precision is computed for one class, from raw detections to the final number, and how COCO AP extends it.",
    model: `<ol>
<li><b>Collect</b> all detections of the class across the dataset with scores and boxes, and all ground-truth boxes (with 'difficult'/'crowd' flags).</li>
<li><b>Sort</b> detections by descending score.</li>
<li><b>Match</b> greedily: for each detection, find the unmatched ground truth in the same image with the highest IoU; if IoU ≥ t it is a TP and the GT becomes matched; otherwise FP (including duplicates). Detections matched to ignored GTs are neither.</li>
<li><b>Cumulate:</b> after k detections, precision p_k = TP_k/k, recall r_k = TP_k/G.</li>
<li><b>Interpolate:</b> p_interp(r) = max_{r_k ≥ r} p_k (monotone envelope).</li>
<li><b>Integrate:</b> VOC2010+: exact area of the step function; VOC2007: mean of p_interp at 11 recall levels; COCO: 101 levels. Unreached recall contributes 0.</li>
</ol>
<p><b>COCO AP:</b> repeat for IoU thresholds 0.50, 0.55, …, 0.95 and average; then average over 80 classes; keep at most 100 detections per image (by score); 'iscrowd' regions are ignore regions. Additional summaries: AP50, AP75, AP_S/M/L by area, AR@1/10/100.</p>
<p><b>Why interpolation:</b> removes the zigzag so AP reflects the best achievable precision at each recall; makes the measure less sensitive to small rank swaps.</p>`,
    must: ["Score sorting and greedy one-to-one matching with IoU threshold", "Precision/recall cumulative definitions", "Interpolated envelope and area/sampling"],
    nice: ["11 vs 101 points vs full area", "COCO averaging over thresholds and classes"],
    senior: ["Crowd/difficult ignore handling, max detections", "Why interpolation is used"],
    flags: ["Computes precision per image and averages", "Counts duplicates as TP"],
    follow: ["Why does adding low-score detections never decrease AP?", "How would you compute AP for a class with no ground truth in the test set?", "What does AR measure?"] },
  { id: "loc", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your detector's COCO AP50 matches a published baseline, but AP@[.5:.95] is 6 points lower, and AP_S is especially poor. What do you investigate?",
    model: `<p><b>Interpretation:</b> objects are found but boxes are imprecise, especially small ones.</p>
<ul>
<li><b>Coordinate conventions:</b> off-by-one pixel definitions, wrong resizing/rescaling back to the original image (letterbox padding not removed, rounding), xywh vs xyxy mixups in some path: tiny systematic offsets kill high-IoU thresholds and small objects (IoU = (w−d)/(w+d)).</li>
<li><b>Resolution:</b> lower input size or a backbone/neck with coarse stride hurts small-object localization; check feature pyramid levels and test resolution.</li>
<li><b>Box regression:</b> loss choice (L1 vs IoU-based), loss weight, normalization of targets, regression from poorly matched anchors; compare the error histogram of box offsets.</li>
<li><b>NMS and post-processing:</b> too aggressive merging (weighted box fusion) or score thresholding before NMS; max detections per image below 100.</li>
<li><b>Labels:</b> loose or inconsistent boxes in training data cap AP75+.</li>
<li><b>Evaluation:</b> use official pycocotools, original image sizes, correct category ids.</li>
</ul>
<p><b>Tools:</b> TIDE/COCO analysis to separate localization from other errors; visualize predictions vs GT for small objects; plot AP vs IoU threshold.</p>`,
    must: ["Localization precision interpretation", "Coordinate/rescaling bugs", "Resolution/stride for small objects"],
    nice: ["Box regression loss and weighting", "Error analysis tooling"],
    senior: ["Label tightness as ceiling", "Evaluation pipeline verification"],
    flags: ["Suggests more data without diagnosis", "Blames NMS threshold only"],
    follow: ["How would you check for an off-by-one bug quickly?", "What changes at higher input resolution?", "How does an IoU-based loss help AP75?"] },
  { id: "metric", code: "S", label: "System design", diff: 2,
    prompt: "You are building a detector that flags missing products on supermarket shelves. Design the evaluation: datasets, metrics, matching rules and how you will choose the deployed threshold.",
    model: `<ul>
<li><b>Data:</b> held-out stores and camera setups (not random image splits), seasons and lighting, densely labeled shelves; label 'gap' regions and products; include ambiguous cases with an ignore flag.</li>
<li><b>Offline metrics:</b> AP50 and COCO AP per class for development; AP_S (distant shelves); but also <b>counting error</b> per shelf and <b>gap detection precision/recall</b> at the deployed threshold, since the business action is "send a worker to restock".</li>
<li><b>Matching:</b> IoU 0.5 may be too strict for thin gaps; consider IoU ≥ 0.3 or center-in-box matching for gaps, decided with the business; dense neighbors → evaluate with and without NMS variants.</li>
<li><b>Threshold:</b> estimate costs (wasted worker trip vs lost sales); choose per-class thresholds on validation to meet precision ≥ X% (alert fatigue) while maximizing recall; report confidence intervals per store.</li>
<li><b>Online:</b> audit a sample of alerts and non-alerts weekly; track precision/recall drift by store; re-pick thresholds after camera or layout changes.</li>
</ul>`,
    must: ["Split by store/camera, not image", "Business-level metric beyond AP", "Threshold chosen from costs on validation"],
    nice: ["Matching rule adapted to task", "Per-class thresholds"],
    senior: ["Online auditing and drift", "Confidence intervals / variance across stores"],
    flags: ["Uses only mAP@0.5", "Random image split with near-duplicate frames"],
    follow: ["How do you handle partially visible products?", "What if store layouts change monthly?", "How many audited images do you need for a reliable precision estimate?"] },
  { id: "nmsx", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare greedy NMS, soft-NMS, weighted box fusion and NMS-free detection. When would you use each?",
    model: `<ul>
<li><b>Greedy NMS:</b> keep top-scoring, delete overlaps above threshold. Simple, fast (GPU kernels), standard. Fails in crowds (deletes true neighbors) or leaves duplicates if the threshold is loose; one global threshold.</li>
<li><b>Soft-NMS:</b> decays overlapping scores (linear or Gaussian). Same cost, no retraining; better recall in occlusion; ~1 AP gain on COCO for two-stage detectors; needs a final score threshold; still heuristic.</li>
<li><b>Weighted box fusion (WBF):</b> clusters overlapping boxes and averages their coordinates weighted by score. Improves localization, especially for ensembles and test-time augmentation; slower; can merge neighboring objects.</li>
<li><b>NMS-free (DETR, one-to-one assignment in YOLOv10-style heads):</b> the model learns to output one box per object; no post-processing threshold, deterministic latency; requires one-to-one training (Hungarian matching), historically slower convergence.</li>
</ul>
<p><b>Choice:</b> greedy for standard deployments; soft-NMS or density-adaptive thresholds for crowds; WBF for competition ensembles; NMS-free when latency predictability or end-to-end export matters.</p>`,
    must: ["Mechanism of each", "Crowd failure of greedy NMS", "Use cases"],
    nice: ["WBF for ensembles/TTA", "NMS-free via one-to-one assignment"],
    senior: ["Latency predictability / deployment export", "Class-agnostic vs per-class"],
    flags: ["Says NMS is part of training loss", "Thinks soft-NMS needs retraining"],
    follow: ["How would you choose the NMS threshold?", "What is DIoU-NMS?", "Why can NMS be a bottleneck on edge devices?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l01",
  setup() {
    Iou.init(); Nms.init(); Ap.init();
    Course.onTheme(() => { Iou.render(); Nms.render(); Ap.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
