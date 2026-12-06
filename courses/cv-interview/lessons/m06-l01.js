/* Lesson 6.1 · Detection fundamentals and metrics */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v) => (100 * v).toFixed(1);

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* boxes are [x1, y1, x2, y2] in continuous coordinates (width = x2 − x1) */
const area = (b, p = 0) => Math.max(0, b[2] - b[0] + p) * Math.max(0, b[3] - b[1] + p);
function inter(a, b, p = 0) { return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + p) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + p); }
function iou(a, b, p = 0) { const i = inter(a, b, p), u = area(a, p) + area(b, p) - i; return u > 0 ? i / u : 0; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

/* average precision of one ranked list: items {s: score, tp: bool}, G ground-truth objects.
   Returns raw precision/recall, the interpolated envelope, and the three summary schemes. */
function apOf(items, G) {
  const D = items.slice().sort((a, b) => b.s - a.s);
  let tp = 0, fp = 0; const P = [], R = [];
  D.forEach(d => { if (d.tp) tp++; else fp++; P.push(tp / (tp + fp)); R.push(G > 0 ? tp / G : 0); });
  const env = P.slice(); for (let i = env.length - 2; i >= 0; i--) env[i] = Math.max(env[i], env[i + 1]);
  const pAt = (r) => { for (let i = 0; i < R.length; i++) if (R[i] >= r - 1e-12) return env[i]; return 0; };
  let all = 0, prev = 0; for (let i = 0; i < R.length; i++) if (R[i] > prev) { all += (R[i] - prev) * env[i]; prev = R[i]; }
  let a11 = 0; for (let k = 0; k <= 10; k++) a11 += pAt(k / 10) / 11;
  let a101 = 0; for (let k = 0; k <= 100; k++) a101 += pAt(k / 100) / 101;
  return { P, R, env, pAt, all, a11, a101, maxR: R.length ? R[R.length - 1] : 0 };
}
const THS = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];

/* ================= IoU playground ================= */
const Iou = (function () {
  const PRE = [
    [[100, 80, 200, 180], [150, 80, 250, 180]],
    [[80, 60, 280, 240], [130, 100, 230, 200]],
    [[60, 100, 140, 180], [220, 140, 300, 220]],
    [[180, 140, 190, 150], [182, 140, 192, 150]]
  ];
  const OX = 10, OY = 10, NAMES = ["ground truth A", "prediction B"];
  let boxes = PRE[0].map(b => b.slice()), drag = null, el = null;
  function build() {
    const svg = $("#d61IouSvg"); svg.innerHTML = "";
    el = {};
    el.bg = svgEl("rect", { x: OX, y: OY, width: 400, height: 300 }, svg);
    el.cap = txt(svg, { x: OX + 6, y: OY + 17, class: "d61-lab" }, "400 × 300 image");
    el.C = svgEl("rect", { fill: "none", "stroke-dasharray": "5 4", "pointer-events": "none" }, svg);
    el.box = [0, 1].map(k => svgEl("rect", { "stroke-width": 2, tabindex: 0, role: "button", style: "cursor:move", "aria-label": `${NAMES[k]}: drag, or use arrow keys to move and Shift with arrow keys to resize` }, svg));
    el.I = svgEl("rect", { "pointer-events": "none" }, svg);
    el.h = [0, 1].map(() => svgEl("rect", { width: 14, height: 14, rx: 2, style: "cursor:nwse-resize" }, svg));
    el.box.forEach((r, k) => {
      r.addEventListener("pointerdown", e => start(e, k, "move"));
      r.addEventListener("keydown", e => key(e, k));
      el.h[k].addEventListener("pointerdown", e => { start(e, k, "size"); e.stopPropagation(); });
    });
  }
  function start(e, k, mode) { const svg = $("#d61IouSvg"), p = svgPt(svg, e); drag = { k, mode, x: p.x, y: p.y, b0: boxes[k].slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); }
  function key(e, k) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const b = boxes[k], st = e.altKey ? 10 : 1;
    if (e.shiftKey) { b[2] = Math.max(b[0] + 4, Math.min(400, b[2] + d[0] * st)); b[3] = Math.max(b[1] + 4, Math.min(300, b[3] + d[1] * st)); }
    else { const w = b[2] - b[0], h = b[3] - b[1]; b[0] = Math.max(0, Math.min(400 - w, b[0] + d[0] * st)); b[1] = Math.max(0, Math.min(300 - h, b[1] + d[1] * st)); b[2] = b[0] + w; b[3] = b[1] + h; }
    render();
  }
  function move(e) {
    if (!drag) return;
    const p = svgPt($("#d61IouSvg"), e), dx = Math.round(p.x - drag.x), dy = Math.round(p.y - drag.y), b = boxes[drag.k], b0 = drag.b0;
    if (drag.mode === "move") {
      const w = b0[2] - b0[0], h = b0[3] - b0[1];
      const nx = Math.max(0, Math.min(400 - w, b0[0] + dx)), ny = Math.max(0, Math.min(300 - h, b0[1] + dy));
      b[0] = nx; b[1] = ny; b[2] = nx + w; b[3] = ny + h;
    } else { b[2] = Math.max(b0[0] + 4, Math.min(400, b0[2] + dx)); b[3] = Math.max(b0[1] + 4, Math.min(300, b0[3] + dy)); }
    render();
  }
  function setR(r, b) { r.setAttribute("x", OX + b[0]); r.setAttribute("y", OY + b[1]); r.setAttribute("width", Math.max(0, b[2] - b[0])); r.setAttribute("height", Math.max(0, b[3] - b[1])); }
  function render() {
    const [A, B] = boxes, voc = $("#d61IouV").checked;
    el.bg.setAttribute("fill", css("--sunk")); el.bg.setAttribute("stroke", css("--line"));
    const C = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])];
    const I = [Math.max(A[0], B[0]), Math.max(A[1], B[1]), Math.min(A[2], B[2]), Math.min(A[3], B[3])];
    setR(el.C, C); el.C.setAttribute("stroke", css("--muted"));
    [["--accent", A], ["--hot", B]].forEach(([c, b], k) => {
      setR(el.box[k], b); el.box[k].setAttribute("fill", css(c)); el.box[k].setAttribute("fill-opacity", 0.15); el.box[k].setAttribute("stroke", css(c));
      el.h[k].setAttribute("x", OX + b[2] - 7); el.h[k].setAttribute("y", OY + b[3] - 7); el.h[k].setAttribute("fill", css(c));
    });
    if (I[2] > I[0] && I[3] > I[1]) { setR(el.I, I); el.I.setAttribute("fill", css("--ink")); el.I.setAttribute("fill-opacity", 0.25); } else setR(el.I, [0, 0, 0, 0]);
    const aA = area(A), aB = area(B), aI = inter(A, B), aU = aA + aB - aI, aC = area(C), v = aU > 0 ? aI / aU : 0, g = v - (aC - aU) / aC;
    const vVoc = iou(A, B, 1);
    /* area bars */
    const sb = $("#d61IouBars"); sb.innerHTML = "";
    const X0 = 8, X1 = 292;
    [["|A| ground truth", aA, "--accent"], ["|B| prediction", aB, "--hot"], ["|A ∩ B|", aI, "--ink"], ["|A ∪ B|", aU, "--good"], ["|C| enclosing", aC, "--muted"]].forEach(([l, val, c], i) => {
      const y = 22 + i * 46;
      txt(sb, { x: X0, y, class: "d61-lab" }, `${l}: ${Math.round(val).toLocaleString("en-US")}`);
      svgEl("rect", { x: X0, y: y + 7, width: Math.max(1, val / aC * (X1 - X0)), height: 14, rx: 2, fill: css(c), "fill-opacity": c === "--ink" ? 0.35 : 0.6 }, sb);
    });
    txt(sb, { x: X0, y: 250, class: "d61-lab d61-strong" }, `IoU ${v.toFixed(3)} · GIoU ${g.toFixed(3)}`);
    const fmtB = b => `(${b.map(z => Math.round(z)).join(", ")})`;
    $("#d61IouRes").innerHTML = resCells([
      ["IoU", v.toFixed(3), `${Math.round(aI).toLocaleString("en-US")} / ${Math.round(aU).toLocaleString("en-US")}`],
      ["GIoU", g.toFixed(3), `IoU − (|C| − |A ∪ B|)/|C| = ${v.toFixed(3)} − ${((aC - aU) / aC).toFixed(3)}`],
      ["IoU, VOC +1 convention", vVoc.toFixed(3), voc ? "widths x₂ − x₁ + 1: each box one pixel wider and taller" : "tick the box above to compare"],
      ["Prediction, corners", fmtB(B), "x₁, y₁, x₂, y₂ (VOC XML, torchvision)"],
      ["Prediction, COCO", fmtB([B[0], B[1], B[2] - B[0], B[3] - B[1]]), "x, y, w, h (top-left corner and size)"],
      ["Prediction, YOLO", `(${((B[0] + B[2]) / 800).toFixed(3)}, ${((B[1] + B[3]) / 600).toFixed(3)}, ${((B[2] - B[0]) / 400).toFixed(3)}, ${((B[3] - B[1]) / 300).toFixed(3)})`, "cx, cy, w, h divided by 400 and 300"]
    ]);
  }
  function init() {
    build();
    const svg = $("#d61IouSvg");
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", () => { drag = null; });
    svg.addEventListener("pointercancel", () => { drag = null; });
    segInit("d61IouP", 0, v => { boxes = PRE[v].map(b => b.slice()); render(); });
    $("#d61IouV").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= NMS on a crowded street ================= */
const Nms = (function () {
  const CN = { P: "person", B: "bicycle", C: "car", T: "truck" };
  const GT = [
    { c: "P", b: [20, 80, 72, 240] },
    { c: "P", b: [110, 70, 162, 235] },
    { c: "P", b: [128, 78, 180, 242] },
    { c: "P", b: [250, 60, 300, 210] },
    { c: "B", b: [236, 120, 316, 250] },
    { c: "C", b: [360, 110, 505, 245] }
  ];
  /* candidates: a cluster around each object, a cross-class cluster on the van, two background boxes */
  const CAND = (function () {
    const R = rngU(5), g = gauss(R), C = [];
    const spec = [[0, 6, 0.93], [1, 6, 0.88], [2, 5, 0.70], [3, 6, 0.86], [4, 5, 0.80], [5, 6, 0.91]];
    spec.forEach(([k, n, top]) => {
      const b = GT[k].b;
      for (let i = 0; i < n; i++) {
        const j = i === 0 ? 2 : 9;
        C.push({ c: GT[k].c, b: [b[0] + g() * j, b[1] + g() * j, b[2] + g() * j, b[3] + g() * j], s: Math.max(0.12, top - i * 0.09 - R() * 0.05) });
      }
    });
    const v = GT[5].b;
    [0.64, 0.51].forEach(s => C.push({ c: "T", b: [v[0] + g() * 5, v[1] + g() * 5, v[2] + g() * 5, v[3] + g() * 5], s }));
    C.push({ c: "P", b: [420, 20, 462, 92], s: 0.36 }, { c: "B", b: [180, 255, 224, 292], s: 0.21 });
    return C;
  })();
  let mode = 0;
  /* one suppression pass over a list of candidates; returns [{...cand, s: final score}] in selection order */
  function suppress(L, T, sigma) {
    const out = [];
    if (mode === 0) {
      const S = L.slice().sort((a, b) => b.s - a.s), alive = S.map(() => true);
      for (let a = 0; a < S.length; a++) {
        if (!alive[a]) continue; out.push(S[a]);
        for (let b = a + 1; b < S.length; b++) if (alive[b] && iou(S[a].b, S[b].b) > T) alive[b] = false;
      }
    } else {
      const pool = L.map(o => Object.assign({}, o));
      while (pool.length) {
        pool.sort((a, b) => b.s - a.s);
        const m = pool.shift(); out.push(m);
        pool.forEach(o => {
          const v = iou(m.b, o.b);
          if (mode === 1) { if (v >= T) o.s *= 1 - v; } else o.s *= Math.exp(-v * v / sigma);
        });
      }
    }
    return out;
  }
  function run(T, sigma, final, agn) {
    const L = CAND.map((c, i) => ({ i, c: c.c, b: c.b, s: c.s }));
    let sel = [];
    if (agn) sel = suppress(L, T, sigma);
    else Object.keys(CN).forEach(k => { sel = sel.concat(suppress(L.filter(o => o.c === k), T, sigma)); });
    const kept = sel.filter(o => o.s >= final);
    const keptIdx = new Set(kept.map(o => o.i));
    /* evaluation: per class, by score, IoU ≥ 0.5 with an unmatched object of the same class */
    const used = new Set(); let tp = 0, fp = 0, fpCls = 0;
    kept.slice().sort((a, b) => b.s - a.s).forEach(o => {
      let best = -1, bv = 0.5;
      GT.forEach((gt, k) => { if (gt.c !== o.c || used.has(k)) return; const v = iou(o.b, gt.b); if (v >= bv) { bv = v; best = k; } });
      o.ok = best >= 0; if (o.ok) { used.add(best); tp++; } else { fp++; if (o.c === "T") fpCls++; }
    });
    const missed = GT.map((g, k) => used.has(k) ? null : CN[g.c]).filter(Boolean);
    return { kept, keptIdx, tp, fp, fpCls, missed };
  }
  function render() {
    const T = +$("#d61NmT").value, sg = +$("#d61NmS").value, fc = +$("#d61NmC").value, agn = $("#d61NmA").checked;
    $("#d61NmTo").textContent = T.toFixed(2); $("#d61NmSo").textContent = sg.toFixed(2); $("#d61NmCo").textContent = fc.toFixed(2);
    const R = run(T, sg, fc, agn), svg = $("#d61NmsSvg"); svg.innerHTML = "";
    svgEl("rect", { x: 4, y: 4, width: 512, height: 292, fill: css("--sunk"), stroke: css("--line") }, svg);
    GT.forEach(o => svgEl("rect", { x: o.b[0], y: o.b[1], width: o.b[2] - o.b[0], height: o.b[3] - o.b[1], fill: "none", stroke: css("--muted"), "stroke-width": 2, "stroke-dasharray": "6 4" }, svg));
    CAND.forEach((c, i) => { if (!R.keptIdx.has(i)) svgEl("rect", { x: c.b[0], y: c.b[1], width: c.b[2] - c.b[0], height: c.b[3] - c.b[1], fill: "none", stroke: css("--hot"), "stroke-opacity": 0.25 }, svg); });
    R.kept.forEach(o => {
      const col = css(o.ok ? "--accent" : "--bad");
      svgEl("rect", { x: o.b[0], y: o.b[1], width: o.b[2] - o.b[0], height: o.b[3] - o.b[1], fill: "none", stroke: col, "stroke-width": 2.2 }, svg);
    });
    /* labels last, so boxes never hide them; stagger labels that would collide */
    const placed = [];
    R.kept.slice().sort((a, b) => b.s - a.s).forEach(o => {
      let x = Math.max(6, Math.min(470, o.b[0] + 2)), y = Math.max(16, o.b[1] - 4);
      while (placed.some(p => Math.abs(p[0] - x) < 44 && Math.abs(p[1] - y) < 13)) y += 14;
      placed.push([x, y]);
      svgEl("rect", { x: x - 2, y: y - 11, width: 46, height: 14, rx: 2, fill: css("--surface"), "fill-opacity": 0.85 }, svg);
      txt(svg, { x, y, class: "d61-lab d61-strong", style: `fill:${css(o.ok ? "--accent" : "--bad")}` }, `${o.c} ${o.s.toFixed(2)}`);
    });
    const nP = R.tp + R.fp, prec = nP ? R.tp / nP : 0;
    const pair = iou(GT[1].b, GT[2].b), ride = iou(GT[3].b, GT[4].b);
    $("#d61NmsRes").innerHTML = resCells([
      ["Kept", String(nP), `of ${CAND.length} candidates`],
      ["True positives", `${R.tp} of ${GT.length}`, R.missed.length ? `missed: ${R.missed.join(", ")}` : "every object found"],
      ["False positives", String(R.fp), R.fpCls ? `${R.fpCls} of them "truck" on the van` : "duplicates or background (red)"],
      ["Precision · recall", `${prec.toFixed(2)} · ${(R.tp / GT.length).toFixed(2)}`, "at this final score threshold"],
      ["Overlaps that matter", `${pair.toFixed(2)} · ${ride.toFixed(2)}`, "the two close people · rider and bicycle"]
    ]);
  }
  function init() {
    segInit("d61NmM", mode, v => { mode = v; render(); });
    ["d61NmT", "d61NmS", "d61NmC"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#d61NmA").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= AP calculator ================= */
const Ap = (function () {
  const G = 60;
  const sig = z => 1 / (1 + Math.exp(-z));
  let scheme = 0;
  function make(noise, q, dup) {
    const R = rngU(11), g = gauss(R), D = [];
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
    const used = new Set();
    const items = D.map(d => { const ok = d.gt >= 0 && d.v >= t && !used.has(d.gt); if (ok) used.add(d.gt); return { s: d.s, tp: ok }; });
    return apOf(items, G);
  }
  function render() {
    const t = +$("#d61ApT").value, noise = +$("#d61ApL").value, q = +$("#d61ApQ").value, dup = $("#d61ApD").checked;
    $("#d61ApTo").textContent = t.toFixed(2); $("#d61ApLo").textContent = noise.toFixed(2); $("#d61ApQo").textContent = q.toFixed(1);
    const D = make(noise, q, dup), E = evalAt(D, t);
    const svg = $("#d61ApA"); svg.innerHTML = "";
    const x0 = 56, x1 = 320, y0 = 12, y1 = 236, X = r => x0 + r * (x1 - x0), Y = p => y1 - p * (y1 - y0);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "d61-lab" }, v.toFixed(2)); if (v) txt(svg, { x: X(v), y: y1 + 16, "text-anchor": v === 1 ? "end" : "middle", class: "d61-lab" }, v.toFixed(2)); });
    txt(svg, { x: x1, y: y1 + 33, "text-anchor": "end", class: "d61-lab" }, "recall →");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})`, class: "d61-lab" }, "precision");
    let d = `M${X(0)} ${Y(0)}`, pr = 0;
    E.R.forEach((r, i) => { if (r > pr) { d += ` L${X(pr)} ${Y(E.env[i])} L${X(r)} ${Y(E.env[i])}`; pr = r; } });
    d += ` L${X(pr)} ${Y(0)} Z`;
    svgEl("path", { d, fill: css("--accent"), "fill-opacity": scheme === 0 ? 0.2 : 0.07, stroke: css("--accent"), "stroke-width": 1.6 }, svg);
    let raw = ""; E.R.forEach((r, i) => { raw += (i ? "L" : "M") + X(r).toFixed(1) + " " + Y(E.P[i]).toFixed(1); });
    svgEl("path", { d: raw, fill: "none", stroke: css("--hot"), "stroke-width": 1 }, svg);
    if (scheme > 0) {
      const n = scheme === 1 ? 10 : 100;
      for (let k = 0; k <= n; k++) { const r = k / n, p = E.pAt(r); svgEl("circle", { cx: X(r), cy: Y(p), r: scheme === 1 ? 3.6 : 1.7, fill: css("--ink") }, svg); }
    }
    svgEl("line", { x1: x0, y1: 284, x2: x0 + 18, y2: 284, stroke: css("--hot") }, svg); txt(svg, { x: x0 + 23, y: 288, class: "d61-lab" }, "raw");
    if (scheme === 0) { svgEl("rect", { x: x0 + 66, y: 278, width: 14, height: 10, fill: css("--accent"), "fill-opacity": 0.3, stroke: css("--accent") }, svg); txt(svg, { x: x0 + 85, y: 288, class: "d61-lab" }, "area = all-point AP"); }
    else { svgEl("circle", { cx: x0 + 73, cy: 284, r: 3.5, fill: css("--ink") }, svg); txt(svg, { x: x0 + 85, y: 288, class: "d61-lab" }, `${scheme === 1 ? 11 : 101} samples, mean = AP`); }
    /* AP at every COCO threshold */
    const s2 = $("#d61ApB"); s2.innerHTML = "";
    const aps = THS.map(th => evalAt(D, th).a101), mean = aps.reduce((a, b) => a + b, 0) / 10;
    const bw = (x1 - x0) / THS.length;
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "d61-lab" }, v.toFixed(2)); });
    THS.forEach((th, i) => {
      svgEl("rect", { x: x0 + i * bw + 3, y: Y(aps[i]), width: bw - 6, height: y1 - Y(aps[i]), rx: 2, fill: css(Math.abs(th - t) < 1e-9 ? "--hot" : "--accent"), "fill-opacity": 0.8 }, s2);
      if (i % 3 === 0) txt(s2, { x: x0 + i * bw + bw / 2, y: y1 + 16, "text-anchor": "middle", class: "d61-lab" }, th.toFixed(2));
    });
    svgEl("line", { x1: x0, y1: Y(mean), x2: x1, y2: Y(mean), stroke: css("--ink"), "stroke-width": 1.5, "stroke-dasharray": "5 3" }, s2);
    txt(s2, { x: x1, y: Y(mean) - 6, "text-anchor": "end", class: "d61-lab d61-strong" }, `COCO AP = ${mean.toFixed(3)}`);
    txt(s2, { x: x1, y: y1 + 33, "text-anchor": "end", class: "d61-lab" }, "IoU threshold →");
    txt(s2, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})`, class: "d61-lab" }, "AP (101-point)");
    txt(s2, { x: x0, y: 288, class: "d61-lab" }, "dashed: mean of the 10 bars");
    const tp = Math.round(E.maxR * G);
    $("#d61ApRes").innerHTML = resCells([
      [`All-point AP @ ${t.toFixed(2)}`, E.all.toFixed(3), "exact area under the envelope (VOC 2010+)"],
      ["11-point (VOC 2007)", E.a11.toFixed(3), "mean of the envelope at recall 0, 0.1, …, 1"],
      ["101-point (COCO)", E.a101.toFixed(3), "mean at recall 0, 0.01, …, 1"],
      ["AP50 · AP75", `${aps[0].toFixed(3)} · ${aps[5].toFixed(3)}`, "101-point, at IoU 0.50 and 0.75"],
      ["COCO AP", mean.toFixed(3), "mean over IoU 0.50:0.05:0.95"],
      ["Max recall", E.maxR.toFixed(2), `${tp} of ${G} objects matched · ${D.length} detections`]
    ]);
  }
  function init() {
    ["d61ApT", "d61ApL", "d61ApQ"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#d61ApD").addEventListener("change", render);
    segInit("d61ApS", 0, v => { scheme = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= AP across IoU thresholds (localization jitter) ================= */
const Thr = (function () {
  const N = 400, NB = 40, RNG = [[0, 1e10], [0, 1024], [1024, 9216], [9216, 1e10]], RL = ["all", "small", "medium", "large"];
  const OBJ = [], BKG = [];
  (function gen() {
    const R = rngU(21), g = gauss(R);
    for (let k = 0; k < N; k++) {
      const side = 8 * Math.exp(R() * Math.log(32)), ar = Math.exp((2 * R() - 1) * Math.log(2));
      const w = side * Math.sqrt(ar), h = side / Math.sqrt(ar);
      OBJ.push({ w, h, a: w * h, e: [g(), g(), g(), g()], found: R() < 0.95, s: 0.25 + 0.75 * R() });
    }
    for (let i = 0; i < NB; i++) { const side = 8 * Math.exp(R() * Math.log(32)); BKG.push({ a: side * side, s: 0.6 * R() }); }
  })();
  let mode = 0;
  function evaluate(sig) {
    /* detection box per object; jitter in units of box size (mode 0) or pixels (mode 1) */
    const det = OBJ.map(o => {
      const sx = mode === 0 ? sig * o.w : sig, sy = mode === 0 ? sig * o.h : sig;
      let b = [o.e[0] * sx, o.e[1] * sy, o.w + o.e[2] * sx, o.h + o.e[3] * sy];
      if (b[2] < b[0] + 0.5) b[2] = b[0] + 0.5; if (b[3] < b[1] + 0.5) b[3] = b[1] + 0.5;
      return { v: iou(b, [0, 0, o.w, o.h]), a: area(b) };
    });
    const out = RNG.map(([lo, hi]) => THS.map(t => {
      let G = 0; const items = [];
      OBJ.forEach((o, k) => {
        const ign = o.a < lo || o.a > hi;
        if (!ign) G++;
        if (!o.found) return;
        const d = det[k];
        if (d.v >= t) { if (!ign) items.push({ s: o.s, tp: true }); }
        else if (!(d.a < lo || d.a > hi)) items.push({ s: o.s, tp: false });
      });
      BKG.forEach(b => { if (!(b.a < lo || b.a > hi)) items.push({ s: b.s, tp: false }); });
      return apOf(items, G).a101;
    }));
    const ious = det.filter((d, k) => OBJ[k].found).map(d => d.v).sort((a, b) => a - b);
    return { ap: out, med: ious[Math.floor(ious.length / 2)] };
  }
  function render() {
    const sl = $("#d61ThJ"), sig = +sl.value;
    $("#d61ThJo").textContent = mode === 0 ? `${(100 * sig).toFixed(0)}% of box size` : `${sig.toFixed(1)} px`;
    const E = evaluate(sig), svg = $("#d61ThSvg"); svg.innerHTML = "";
    const x0 = 62, x1 = 366, y0 = 28, y1 = 240, X = t => x0 + (t - 0.5) / 0.45 * (x1 - x0), Y = p => y1 - p * (y1 - y0);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "d61-lab" }, v.toFixed(2)); });
    [0.5, 0.65, 0.8, 0.95].forEach(t => txt(svg, { x: X(t), y: y1 + 17, "text-anchor": "middle", class: "d61-lab" }, t.toFixed(2)));
    txt(svg, { x: x1, y: y1 + 34, "text-anchor": "end", class: "d61-lab" }, "IoU threshold →");
    txt(svg, { x: 14, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(y0 + y1) / 2})`, class: "d61-lab" }, "AP (101-point)");
    const ST = [["--ink", 3, ""], ["--bad", 2, "5 3"], ["--hot", 2, "2 3"], ["--good", 2, "8 3 2 3"]];
    E.ap.forEach((row, r) => {
      const d = row.map((p, i) => (i ? "L" : "M") + X(THS[i]).toFixed(1) + " " + Y(p).toFixed(1)).join(" ");
      svgEl("path", { d, fill: "none", stroke: css(ST[r][0]), "stroke-width": ST[r][1], "stroke-dasharray": ST[r][2] }, svg);
      if (r === 0) row.forEach((p, i) => svgEl("circle", { cx: X(THS[i]), cy: Y(p), r: 3, fill: css("--ink") }, svg));
    });
    [[0.5, "AP50"], [0.75, "AP75"]].forEach(([t, l]) => { svgEl("line", { x1: X(t), y1: y0, x2: X(t), y2: y1, stroke: css("--muted"), "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X(t), y: y0 - 8, "text-anchor": "middle", class: "d61-lab" }, l); });
    RL.forEach((l, r) => {
      const lx = 14 + (r % 2) * 190, ly = 290 + Math.floor(r / 2) * 20;
      svgEl("line", { x1: lx, y1: ly - 4, x2: lx + 26, y2: ly - 4, stroke: css(ST[r][0]), "stroke-width": ST[r][1], "stroke-dasharray": ST[r][2] }, svg);
      txt(svg, { x: lx + 32, y: ly, class: "d61-lab" }, r === 0 ? "all objects" : `${l} (${l === "small" ? "< 32²" : l === "medium" ? "32²–96²" : "> 96²"})`);
    });
    const A = E.ap.map(row => row.reduce((a, b) => a + b, 0) / 10);
    $("#d61ThRes").innerHTML = resCells([
      ["AP50", E.ap[0][0].toFixed(3), "IoU ≥ 0.5, VOC-style threshold"],
      ["AP75", E.ap[0][5].toFixed(3), "strict threshold"],
      ["AP@[.5:.95]", A[0].toFixed(3), "the COCO headline number"],
      ["AP S · M · L", `${A[1].toFixed(3)} · ${A[2].toFixed(3)} · ${A[3].toFixed(3)}`, "each averaged over the 10 thresholds"],
      ["Median IoU", E.med.toFixed(3), "of the found objects' boxes with their ground truth"]
    ]);
  }
  function init() {
    segInit("d61ThM", 0, v => {
      mode = v; const sl = $("#d61ThJ");
      if (v === 0) { sl.min = 0; sl.max = 0.2; sl.step = 0.01; sl.value = 0.08; } else { sl.min = 0; sl.max = 8; sl.step = 0.5; sl.value = 2; }
      render();
    });
    $("#d61ThJ").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= TIDE-style error breakdown ================= */
const Tide = (function () {
  const TF = 0.5, TB = 0.1, K = 3, TYPES = ["Cls", "Loc", "Both", "Dupe", "Bkg", "Miss"];
  const TNAME = { Cls: "classification", Loc: "localization", Both: "both cls and loc", Dupe: "duplicate", Bkg: "background", Miss: "missed" };
  /* outcome probabilities for each object: good, loc, cls, both, miss; then duplicate rate, background boxes per image and their top score */
  const PROF = [
    { p: [0.70, 0.10, 0.05, 0.03, 0.12], dup: 0.08, bkg: 0.8, bs: 0.65 },
    { p: [0.45, 0.35, 0.04, 0.04, 0.12], dup: 0.05, bkg: 0.5, bs: 0.6 },
    { p: [0.55, 0.06, 0.22, 0.05, 0.12], dup: 0.05, bkg: 0.5, bs: 0.6 },
    { p: [0.74, 0.06, 0.04, 0.02, 0.14], dup: 0.10, bkg: 3.0, bs: 0.9 }
  ];
  let prof = 0, attr = 0, run = null;
  function generate(P) {
    const R = rngU(7), g = gauss(R), IM = [];
    const jit = (b, f) => { const w = b[2] - b[0], h = b[3] - b[1]; return [b[0] + g() * f * w, b[1] + g() * f * h, b[2] + g() * f * w, b[3] + g() * f * h]; };
    const shifted = (b) => { const w = b[2] - b[0], r = 0.15 + 0.3 * R(), d = w * (1 - r) / (1 + r) * (R() < 0.5 ? -1 : 1); return [b[0] + d, b[1], b[2] + d, b[3]]; };
    const other = (c) => (c + 1 + Math.floor(R() * (K - 1))) % K;
    for (let im = 0; im < 60; im++) {
      const gts = [], preds = [], n = 1 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) { const w = 40 + R() * 140, h = 40 + R() * 140, x = R() * (640 - w), y = R() * (480 - h); gts.push({ b: [x, y, x + w, y + h], c: Math.floor(R() * K) }); }
      gts.forEach(gt => {
        const u = R(); let acc = 0, o = 0; while (o < 4 && u > (acc += P.p[o])) o++;
        const sc = R(), dupU = R();
        if (o === 0) { const s = 0.55 + 0.45 * sc; preds.push({ b: jit(gt.b, 0.04), c: gt.c, s }); if (dupU < P.dup) preds.push({ b: jit(gt.b, 0.06), c: gt.c, s: s * (0.5 + 0.4 * R()) }); }
        else if (o === 1) preds.push({ b: shifted(gt.b), c: gt.c, s: 0.25 + 0.5 * sc });
        else if (o === 2) preds.push({ b: jit(gt.b, 0.04), c: other(gt.c), s: 0.25 + 0.5 * sc });
        else if (o === 3) preds.push({ b: shifted(gt.b), c: other(gt.c), s: 0.2 + 0.5 * sc });
      });
      let nb = Math.floor(P.bkg) + (R() < P.bkg % 1 ? 1 : 0);
      while (nb-- > 0) {
        for (let tries = 0; tries < 30; tries++) {
          const w = 30 + R() * 120, h = 30 + R() * 120, x = R() * (640 - w), y = R() * (480 - h), b = [x, y, x + w, y + h];
          if (gts.every(gt => iou(b, gt.b) < TB)) { preds.push({ b, c: Math.floor(R() * K), s: 0.05 + P.bs * R() }); break; }
        }
      }
      IM.push({ gts, preds });
    }
    return IM;
  }
  /* match like TIDE: per image, predictions by score, best same-class IoU among unused objects, IoU ≥ TF */
  function analyse(IM) {
    const errors = [], gtList = [], tps = [];
    IM.forEach(({ gts, preds }) => {
      const G = gts.map(gt => ({ c: gt.c, b: gt.b, used: false, usable: false, best: -1, bestId: null }));
      G.forEach(x => gtList.push(x));
      const S = preds.map(p => Object.assign({}, p)).sort((a, b) => b.s - a.s);
      S.forEach(p => {
        let bi = -1, bv = -1;
        G.forEach((gt, k) => { if (gt.used || gt.c !== p.c) return; const v = iou(p.b, gt.b); if (v > bv) { bv = v; bi = k; } });
        if (bi >= 0 && bv >= TF) { G[bi].used = true; p.used = true; tps.push({ c: p.c, s: p.s }); } else p.used = false;
      });
      const best = (p, fn) => { let bi = -1, bv = 0; G.forEach((gt, k) => { if (!fn(gt)) return; const v = iou(p.b, gt.b); if (v > bv) { bv = v; bi = k; } }); return [bi, bv]; };
      const bestMatch = (e, gt) => { if (gt.used) { e.sup = true; return; } gt.usable = true; if (gt.best < e.s) { gt.best = e.s; gt.bestId = e; } };
      S.filter(p => !p.used).forEach(p => {
        const e = { c: p.c, s: p.s };
        let [i1, v1] = best(p, gt => gt.c === p.c);
        if (i1 >= 0 && v1 >= TB && v1 <= TF) { e.t = "Loc"; e.gt = G[i1]; bestMatch(e, G[i1]); errors.push(e); return; }
        const [i2, v2] = best(p, gt => gt.c !== p.c);
        if (i2 >= 0 && v2 >= TF) { e.t = "Cls"; e.gt = G[i2]; bestMatch(e, G[i2]); errors.push(e); return; }
        const [, v3] = best(p, gt => gt.c === p.c && gt.used);
        if (v3 >= TF) { e.t = "Dupe"; errors.push(e); return; }
        const [, v4] = best(p, () => true);
        if (v4 <= TB) { e.t = "Bkg"; errors.push(e); return; }
        e.t = "Both"; errors.push(e);
      });
    });
    gtList.forEach(gt => { if (!gt.used && !gt.usable) errors.push({ t: "Miss", c: gt.c }); });
    const nGt = [0, 0, 0]; gtList.forEach(gt => nGt[gt.c]++);
    return { errors, tps, nGt, nGtTotal: gtList.length };
  }
  /* mAP (×100) with the errors of the given types fixed by TIDE's oracles */
  function mapWith(fix) {
    const L = [[], [], []], n = run.nGt.slice();
    run.tps.forEach(t => L[t.c].push({ s: t.s, tp: true }));
    run.errors.forEach(e => {
      if (!fix.has(e.t)) { if (e.t !== "Miss") L[e.c].push({ s: e.s, tp: false }); return; }
      if (e.t === "Miss") { n[e.c]--; return; }
      if (e.t === "Cls" || e.t === "Loc") { if (!e.sup && e.gt.bestId === e) L[e.t === "Cls" ? e.gt.c : e.c].push({ s: e.s, tp: true }); }
      /* Both, Dupe, Bkg (and Cls/Loc that cannot be fixed) are suppressed */
    });
    let sum = 0, k = 0;
    for (let c = 0; c < K; c++) if (n[c] > 0) { sum += apOf(L[c], n[c]).a101; k++; }
    return 100 * sum / k;
  }
  function render() {
    const base = mapWith(new Set());
    const counts = {}; TYPES.forEach(t => counts[t] = 0); run.errors.forEach(e => counts[e.t]++);
    let dAP = {};
    if (attr === 0) TYPES.forEach(t => dAP[t] = Math.max(0, mapWith(new Set([t])) - base));
    else {
      const order = attr === 1 ? TYPES : TYPES.slice().reverse(), S = new Set(); let last = base;
      order.forEach(t => { S.add(t); const v = mapWith(S); dAP[t] = Math.max(0, v - last); last = v; });
    }
    const sel = new Set(TYPES.filter(t => $("#d61Tf" + t).checked));
    const fixed = mapWith(sel), sumSel = TYPES.filter(t => sel.has(t)).reduce((a, t) => a + dAP[t], 0);
    const svg = $("#d61TideSvg"); svg.innerHTML = "";
    const x0 = 132, x1 = 318, mx = Math.max(10, ...TYPES.map(t => dAP[t])) * 1.08;
    [0, 0.25, 0.5, 0.75, 1].forEach(f => { const x = x0 + f * (x1 - x0); svgEl("line", { x1: x, y1: 8, x2: x, y2: 218, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x, y: 234, "text-anchor": "middle", class: "d61-lab" }, (f * mx).toFixed(1)); });
    txt(svg, { x: x1, y: 254, "text-anchor": "end", class: "d61-lab" }, "ΔAP if fixed (AP points) →");
    TYPES.forEach((t, i) => {
      const y = 14 + i * 34, on = sel.has(t);
      txt(svg, { x: 4, y: y + 15, class: "d61-lab d61-strong" }, t);
      txt(svg, { x: 46, y: y + 15, class: "d61-lab" }, `n = ${counts[t]}`);
      svgEl("rect", { x: x0, y, width: Math.max(1, dAP[t] / mx * (x1 - x0)), height: 22, rx: 3, fill: css(on ? "--hot" : "--accent"), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: x0 + dAP[t] / mx * (x1 - x0) + 5, y: y + 15, class: "d61-lab" }, dAP[t].toFixed(1));
    });
    const tot = run.tps.length + run.errors.filter(e => e.t !== "Miss").length;
    $("#d61TideRes").innerHTML = resCells([
      ["mAP @ 0.5", base.toFixed(1), `${run.nGtTotal} objects, ${tot} detections, 3 classes`],
      ["With the ticked errors fixed", fixed.toFixed(1), sel.size ? `+${(fixed - base).toFixed(1)} together; the bars add up to +${sumSel.toFixed(1)}` : "tick error types to fix them together"],
      ["Largest error", TYPES.slice().sort((a, b) => dAP[b] - dAP[a])[0], attr === 0 ? "each type fixed alone, as TIDE does" : attr === 1 ? "fixed one after another: Cls first … Miss last" : "fixed one after another: Miss first … Cls last"]
    ]);
  }
  function init() {
    segInit("d61TiP", 0, v => { prof = v; run = analyse(generate(PROF[v])); render(); });
    segInit("d61TiA", 0, v => { attr = v; render(); });
    TYPES.forEach(t => $("#d61Tf" + t).addEventListener("change", render));
    run = analyse(generate(PROF[prof]));
    render();
  }
  return { init, render, TNAME };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Box formats", "xyxy corners (VOC, torchvision) · xywh top-left + size (COCO) · cxcywh centre + size (networks, DETR) · YOLO = cxcywh divided by image width and height."],
  ["IoU", "|A ∩ B| / (|A| + |B| − |A ∩ B|). Clamp each intersection side at 0. Invariant to scaling either axis, so normalized and pixel IoU are equal."],
  ["GIoU", "IoU − (|C| − |A ∪ B|)/|C|, C = smallest enclosing box. In (−1, 1]; equals IoU when the union is a rectangle or one box contains the other."],
  ["Small boxes", "1-D shift: IoU = (w − d)/(w + d). Stay above t only if d ≤ w(1 − t)/(1 + t): w/3 at 0.5, w/7 at 0.75, w/39 at 0.95."],
  ["Greedy NMS", "Sort by score, keep the top box, drop boxes with IoU > Nt, repeat. Per class by default. O(n²) worst case; top-k filter first."],
  ["Soft-NMS", "s ← s·exp(−IoU²/σ) (σ = 0.5) or s·(1 − IoU) above Nt. COCO: R-FCN 31.1 → 32.4, Faster R-CNN 24.4 → 25.5. No retraining."],
  ["Class-agnostic NMS", "One NMS over all classes: removes cross-class duplicates (car + truck on one van) but lets rider and bicycle suppress each other."],
  ["Matching for AP", "Per class, by score: TP if IoU ≥ t with an unmatched object; duplicates are FP; misses are FN. VOC tests only the best-overlap object."],
  ["AP schemes", "Envelope p_interp(r) = max precision at recall ≥ r. VOC07: 11 points; VOC 2010+: exact area; COCO: 101 points. Unreached recall = 0."],
  ["COCO row", "AP = mean over IoU .50:.05:.95 and 80 classes; AP50, AP75; S < 32², M 32²–96², L > 96² (mask area); AR@1/10/100; cap 100 per image (per class in the code)."],
  ["LVIS and Open Images", "LVIS: federated (positive and negative sets per class), 300 dets per image, AP r/c/f (1–10, 11–100, > 100 images). Open Images: verified image labels, hierarchy, group-of boxes, AP at 0.5."],
  ["TIDE", "t_f = 0.5, t_b = 0.1. Cls, Loc, Both, Dupe, Bkg, Miss. Each oracle applied alone; ΔAP values do not sum to the gap. Mask R-CNN at 0.9: Loc ΔAP 55.1."]
];

/* ================= questions ================= */
const QS = [
  { id: "iou", type: "numeric", diff: 1,
    stem: "<p>Box A = (0, 0, 4, 4) and box B = (2, 2, 6, 6), corners in continuous coordinates. What is their IoU? Three decimals.</p>",
    answer: 0.143, tol: 0.002, unit: "",
    mistakes: { 0.25: "That is |A ∩ B| / |A|. Divide by the union: 16 + 16 − 4 = 28.", 0.125: "You divided by |A| + |B| = 32 without subtracting the intersection, which counts the overlap twice.", 0.111: "That is |A ∩ B| / |C| for the enclosing box C = 6 × 6. IoU uses the union, 28." },
    explain: "Intersection 2 × 2 = 4; union 16 + 16 − 4 = 28; IoU = 4/28 = 1/7 ≈ 0.143. Each box overlaps the other by a quarter, yet IoU is only 0.14, because the union counts both non-overlapping parts." },
  { id: "fmt", type: "numeric", diff: 1,
    stem: "<p>A COCO annotation has <code>bbox = [100, 50, 200, 200]</code> in a 640 × 480 image. What is the box's normalized centre x in YOLO format? Four decimals.</p>",
    answer: 0.3125, tol: 0.0005, unit: "",
    mistakes: { 0.1563: "That is x/640, the left edge. COCO's first two numbers are the top-left corner; the centre is 100 + 200/2 = 200.", 0.2344: "You read the box as corners (100, 50) to (200, 200), centre 150. COCO stores x, y, width, height.", 0.4167: "Centre x is normalized by the image width, 640, not the height." },
    explain: "COCO is [x, y, w, h], so the centre is (100 + 100, 50 + 100) = (200, 150). Normalized: 200/640 = 0.3125, 150/480 = 0.3125, w = 200/640 = 0.3125, h = 200/480 = 0.4167." },
  { id: "small", type: "numeric", diff: 1,
    stem: "<p>In COCO evaluation, objects below what area, in pixels, count as small?</p>",
    answer: 1024, tol: 0.5, unit: "px²",
    mistakes: { 32: "32 is the side of the square; the threshold is on area: 32² = 1,024.", 9216: "That is 96², the boundary between medium and large." },
    explain: "Small: area < 32² = 1,024; medium: 32² to 96² = 9,216; large: above. The area of a ground-truth object is its segmentation mask's pixel count, even when boxes are evaluated. About 41% of COCO's objects are small." },
  { id: "dup", type: "single", diff: 1,
    stem: "<p>Two detections of class \"dog\" overlap the same dog with IoU 0.80 and 0.78; their scores are 0.9 and 0.7. No other dog is nearby. How does AP at IoU 0.5 count them?</p>",
    options: [
      ["Two true positives", "Each object can be matched once; otherwise printing many boxes per object would be rewarded."],
      ["One true positive (the 0.9 detection) and one false positive", "Correct. Matching goes in score order, so the 0.9 box takes the dog and the 0.7 box finds it already matched."],
      ["One true positive; the duplicate is ignored", "Duplicates are not ignored; they are false positives and lower precision. Only matches to ignore regions (crowd, difficult) are ignored."],
      ["Two false positives, because they overlap each other", "Overlap between detections plays no role in matching; only overlap with ground truth does."]
    ], correct: [1],
    explain: "This is why NMS matters for AP: unsuppressed duplicates are false positives that sit high in the ranking." },
  { id: "shift", type: "numeric", diff: 2,
    stem: "<p>A 20 × 20 pixel object. By how many pixels can an otherwise perfect box be shifted horizontally and still reach IoU ≥ 0.75? Two decimals.</p>",
    answer: 2.86, tol: 0.02, unit: "px",
    mistakes: { 5: "That is 25% of the width, as if IoU fell linearly with the shift. IoU = (w − d)/(w + d) falls faster, because the union grows as the overlap shrinks.", 6.67: "That is the limit for IoU 0.5 (w/3). For 0.75 it is w(1 − 0.75)/(1 + 0.75) = w/7.", 1.43: "That is the limit for a 10-pixel box." },
    explain: "(w − d)/(w + d) ≥ 0.75 ⇔ d ≤ w · 0.25/1.75 = 20/7 ≈ 2.86 px. For IoU 0.95 the limit would be 20/39 ≈ 0.51 px." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This IoU function sometimes returns a positive IoU for boxes that do not overlap at all. Why?</p><pre><code>def iou(a, b):\n    iw = min(a[2], b[2]) - max(a[0], b[0])\n    ih = min(a[3], b[3]) - max(a[1], b[1])\n    inter = iw * ih\n    union = area(a) + area(b) - inter\n    return inter / union</code></pre>",
    options: [
      ["The union is computed incorrectly.", "The union formula is right once the intersection is right."],
      ["iw and ih are not clamped at zero: for boxes separated in both x and y, both are negative and their product is positive. Use max(0, ·) on each side.", "Correct. Separated in only one axis, the product is negative instead, which is also wrong."],
      ["It should use max for the right edges and min for the left edges.", "That computes the enclosing box C, used by GIoU, not the intersection."],
      ["Integer division truncates the result.", "In Python 3, / is float division."]
    ], correct: [1],
    explain: "Clamp each side, not the product: max(0, iw) · max(0, ih). Clamping the product, max(0, iw · ih), still gives a positive area when both sides are negative." },
  { id: "agn", type: "multi", diff: 2,
    stem: "<p>A street-scene detector runs class-agnostic NMS at IoU 0.5 instead of per-class NMS. Which effects should you expect? Select all that apply.</p>",
    options: [
      ["A van detected as both \"car\" (0.9) and \"truck\" (0.6) keeps only the car box.", "Correct. Across classes, the higher-scoring box suppresses the overlapping lower one."],
      ["A rider and the bicycle under them can suppress each other when their boxes overlap above 0.5.", "Correct. Per-class NMS never compares them; class-agnostic NMS does."],
      ["Two overlapping people are now less likely to suppress each other.", "No. Same-class boxes are compared in both modes; class-agnostic only adds comparisons."],
      ["NMS gets cheaper in the worst case.", "No. One list of n boxes costs up to n(n−1)/2 IoUs, more than several smaller per-class lists."]
    ], correct: [0, 1],
    explain: "Class-agnostic NMS removes cross-class duplicates and adds cross-class conflicts. Use it when the product wants one label per object and objects of different classes rarely overlap." },
  { id: "soft", type: "multi", diff: 3,
    stem: "<p>Which statements about Soft-NMS are true? Select all that apply.</p>",
    options: [
      ["It lowers the scores of boxes overlapping the selected box, more for larger overlap.", "Correct: s·exp(−IoU²/σ), or s·(1 − IoU) above Nt."],
      ["It requires retraining the detector.", "No. It replaces the post-processing step only; the paper's gains came with no retraining."],
      ["A neighbouring object with moderate overlap can survive with a reduced score.", "Correct. With σ = 0.5, an IoU-0.4 neighbour keeps 73% of its score."],
      ["It removes the need for a final score threshold or detection cap.", "No. Boxes are never deleted, so a final threshold or top-k still decides what is output."],
      ["Its worst-case cost is O(n²), like greedy NMS.", "Correct. n selection steps, each updating up to n scores."]
    ], correct: [0, 2, 4],
    explain: "On COCO test-dev the Gaussian version raised R-FCN from 31.1 to 32.4 AP and Faster R-CNN from 24.4 to 25.5 AP. AP rewards it because a lowered true positive still adds recall at the end of the ranking." },
  { id: "ap75", type: "single", diff: 2,
    stem: "<p>On COCO test-dev, Faster R-CNN with FPN and RetinaNet (both ResNet-101) both score AP50 = 59.1, but AP75 = 39.0 and 42.3. What does this tell you?</p>",
    options: [
      ["RetinaNet finds more objects.", "If it found more objects, AP50 would differ too. At IoU 0.5 they find the same share."],
      ["RetinaNet's boxes are tighter: more of its detections pass IoU 0.75, which also explains its higher AP@[.5:.95] (39.1 against 36.2).", "Correct. Equal AP50 with different AP75 isolates localization quality."],
      ["Faster R-CNN produces more duplicates.", "Duplicates hurt both thresholds; they do not explain a gap that exists only at 0.75."],
      ["The two numbers cannot be compared.", "They come from the same benchmark and evaluator; the comparison is exactly what AP75 is for."]
    ], correct: [1],
    explain: "Read AP50 for finding objects and AP75 for localization. A VOC-style metric would rank these two detectors as equal." },
  { id: "apcalc", type: "numeric", diff: 3,
    stem: "<p>One class, G = 5 objects. Detections sorted by score are TP, TP, FP, TP, FP, FP, TP. What is the all-point (VOC 2010+) AP? Three decimals.</p>",
    answer: 0.664, tol: 0.002, unit: "",
    mistakes: { 0.695: "That is the 11-point AP. The all-point version takes the exact area of the envelope.", 0.668: "That is the 101-point (COCO) value.", 0.571: "That is the precision at the last true positive, not the area." },
    explain: "Recall steps of 0.2 at ranks 1, 2, 4 and 7, with precision 1, 1, 0.75 and 0.571. The envelope at each step is the maximum precision at that recall or later: 1, 1, 0.75, 0.571. AP = 0.2 · (1 + 1 + 0.75 + 0.571) = 0.664. Recall 0.8 to 1.0 is never reached and adds nothing." },
  { id: "lowscore", type: "single", diff: 3,
    stem: "<p>You append 50 extra detections per image, all with scores below every existing detection. What happens to interpolated AP?</p>",
    options: [
      ["It can only stay the same or rise.", "Correct. Earlier points are unchanged, every envelope value is a maximum over a larger set, and any new true positive adds recall."],
      ["It falls, because precision drops with each false positive.", "Raw precision at the end drops, but the envelope at earlier recalls is a maximum and cannot fall, and recall that stays the same adds no area."],
      ["It stays exactly the same, because low-score detections never matter.", "A low-score detection that matches a missed object adds recall and area."],
      ["It depends on whether the IoU threshold is 0.5 or 0.75.", "The argument holds at every threshold."]
    ], correct: [0],
    explain: "That is why evaluation uses tiny score thresholds (0.05 in torchvision, 0.001 in Ultralytics validation) and why benchmarks cap detections per image. It is also why AP says little about behaviour at a deployed threshold." },
  { id: "lvis", type: "multi", diff: 3,
    stem: "<p>Which statements describe LVIS evaluation correctly? Select all that apply.</p>",
    options: [
      ["A detection of category c on an image that is in neither c's positive set nor its negative set is not evaluated.", "Correct. Nobody checked whether c is in that image, so the box can be neither right nor wrong."],
      ["False positives of c are counted on images verified to contain no c.", "Correct. The negative set is where hallucinated boxes are charged."],
      ["Unmatched detections of c are ignored on images flagged as not exhaustively annotated for c.", "Correct. Some instances there were missed by annotators, so an unmatched box may be right."],
      ["Each image may have at most 100 detections, as in COCO.", "No. LVIS allows 300 per image across all categories, because it has over 1,000 categories."],
      ["Rare categories are those with at most 100 training images.", "No. Rare is 1 to 10 images; 11 to 100 is common; more than 100 is frequent."]
    ], correct: [0, 1, 2],
    explain: "Moving Mask R-CNN from COCO's settings to 300 detections and score threshold 0 raised its LVIS v0.5 mask AP from 14.8 to 20.9: evaluation settings are part of the metric." },
  { id: "tide", type: "single", diff: 3,
    stem: "<p>Why does TIDE compute each error type's ΔAP by applying its oracle alone, instead of fixing the types one after another as COCO's analysis tool does?</p>",
    options: [
      ["Fixing them one after another is too slow.", "Speed is not the reason; both need only a few AP computations."],
      ["In a sequence, the gain of each fix depends on what was fixed before it (removing false positives changes precision for every later step), so the attribution depends on an arbitrary order.", "Correct. Individual oracles answer \"what would this fix alone gain?\""],
      ["Individual ΔAPs add up exactly to 100 − AP, unlike progressive ones.", "The reverse: progressive gains sum to the total by construction; individual ones generally do not."],
      ["COCO's tool cannot handle duplicates.", "Duplicates are not the point of the difference."]
    ], correct: [1],
    explain: "TIDE notes that progressive attribution favours the error types fixed last. The individual version matches how an engineer chooses what to work on, at the price of parts that do not sum to the whole." },
  { id: "order", type: "order", diff: 2,
    stem: "<p>Put the steps of computing COCO AP for a detector in order.</p>",
    items: ["Keep the top 100 detections per image and category, sorted by score", "Match detections to unmatched objects of their class with IoU ≥ t, in score order", "Accumulate precision and recall down the ranked list over all images", "Replace precision by its envelope, the maximum at that recall or higher", "Average the envelope at 101 recall levels", "Average over the 10 IoU thresholds and the categories with ground truth"],
    start: [3, 0, 5, 1, 4, 2],
    explain: "Match per image, accumulate per class over the dataset, interpolate, sample 101 points, then average over thresholds and classes." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "apder", code: "M", label: "Derivation", diff: 2,
    prompt: "Walk through exactly how average precision is computed for one class, from raw detections to the final number, and how COCO AP and VOC mAP differ.",
    model: `<ol>
<li><b>Collect</b> all detections of the class across the test set (image, score, box) and all ground-truth boxes, with their ignore flags (VOC "difficult", COCO crowd).</li>
<li><b>Sort</b> detections by score, highest first; COCO first keeps the top 100 per image and category.</li>
<li><b>Match</b> in that order: TP if an unmatched object of the class in the same image has IoU ≥ t (COCO takes the best unmatched one; VOC tests only the best-overlapping object and calls the detection a duplicate if that object is taken); otherwise FP. Matches to ignored objects are neither.</li>
<li><b>Accumulate:</b> p_k = TP_k / k, r_k = TP_k / G, with G the number of non-ignored objects.</li>
<li><b>Interpolate:</b> p_interp(r) = max of p_k over r_k ≥ r, the upper envelope.</li>
<li><b>Integrate:</b> VOC 2007: mean at 11 recall levels; VOC 2010+: exact area of the step envelope; COCO: mean at 101 levels. Unreached recall contributes 0.</li>
</ol>
<p><b>COCO AP:</b> repeat for IoU 0.50, 0.55, …, 0.95 and average; average over categories with ground truth (others get −1 and are skipped). Also AP50, AP75, AP<sub>S/M/L</sub> (mask area, unmatched boxes outside the range ignored), AR@1/10/100. <b>VOC mAP:</b> IoU above 0.5 only, +1 pixel widths, 11-point for 2007.</p>
<p><b>Why interpolation:</b> it removes ranking noise and makes each point the best achievable precision at that recall or higher.</p>`,
    must: ["Score sorting and greedy one-to-one matching at an IoU threshold", "Cumulative precision and recall definitions", "Envelope and area or sampling"],
    nice: ["11-point versus all-point versus 101-point", "COCO averaging over thresholds and classes"],
    senior: ["Evaluator differences: VOC's best-overlap rule, crowd and difficult handling, detection caps"],
    flags: ["Computes precision per image and averages", "Counts duplicates as true positives", "Thinks COCO AP and VOC mAP are on the same scale"],
    follow: ["Why can adding low-score detections never lower AP?", "What does AR@100 measure?", "What happens to a category with no ground truth in the test images?"] },
  { id: "locdbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your reimplementation of a published detector matches its COCO AP50 but is 6 points lower in AP@[.5:.95], and AP_S is especially poor. What do you investigate, in what order?",
    model: `<p><b>Reading:</b> objects are found (AP50 matches) but boxes are less precise, worst for small objects, whose IoU tolerance is a few pixels.</p>
<ul>
<li><b>Coordinates first (cheap, common):</b> undoing resize and letterbox padding, rounding, the +1 pixel convention, xywh versus xyxy in one code path, flips in test-time augmentation. A one-pixel systematic offset leaves AP50 intact and costs AP75 and AP<sub>S</sub>; plot predictions on a few images and the mean signed offset of matched boxes.</li>
<li><b>Evaluation settings:</b> official pycocotools, original image sizes, correct category ids, same detection cap and score threshold as the paper, NMS threshold and per-class versus class-agnostic as published.</li>
<li><b>Resolution and features:</b> test image size, feature-pyramid levels, stride: small objects lose localization first.</li>
<li><b>Box regression:</b> loss (L1 versus IoU-based, lesson 6.9), its weight, target normalization, which candidates are trained to regress (assignment).</li>
<li><b>Post-processing:</b> box fusion or NMS settings that merge neighbours; Soft-NMS parameters.</li>
</ul>
<p><b>Tools:</b> TIDE: a large Loc ΔAP confirms localization; AP across IoU thresholds and by size; compare with the authors' released checkpoint run through your evaluation code, which separates model problems from pipeline problems.</p>`,
    must: ["Interprets the gap as localization", "Checks coordinate conversions and resizing", "Uses official evaluation with matching settings"],
    nice: ["Resolution and feature-stride effects on small objects", "Box-regression loss and assignment"],
    senior: ["Runs the released checkpoint through own pipeline to isolate the bug"],
    flags: ["Suggests more data or a bigger backbone without diagnosis", "Ignores the evaluation pipeline"],
    follow: ["How would you detect a one-pixel offset quickly?", "Why does AP_S suffer most from it?", "How does an IoU loss help AP75?"] },
  { id: "shelf", code: "S", label: "System design", diff: 2,
    prompt: "You build a detector that flags empty gaps on supermarket shelves for restocking. Design the evaluation: data splits, matching rules, metrics and how the deployed threshold is chosen.",
    model: `<ul>
<li><b>Splits:</b> by store and camera, not by image (frames from one camera are near-duplicates); cover lighting, seasons and shelf layouts; label gaps and products densely; mark ambiguous regions as ignore.</li>
<li><b>Matching:</b> gaps are thin and their exact width is subjective, so IoU 0.5 may punish correct alerts; consider IoU 0.3 or centre-in-box matching, agreed with the business, and keep AP50 for model comparison.</li>
<li><b>NMS:</b> products stand edge to edge, so check same-class ground-truth overlaps and tune the threshold; consider class-agnostic NMS between "gap" and "product" if they overlap.</li>
<li><b>Metrics:</b> AP and AP by size during development; for the product, precision and recall of gap alerts at the deployed threshold, alerts per store per day, and counting error per shelf.</li>
<li><b>Threshold:</b> cost of a wasted worker trip versus lost sales; choose per-class thresholds on store-split validation to meet a precision target (alert fatigue) while maximizing recall; report intervals per store.</li>
<li><b>Production:</b> audit a sample of alerts and of non-alerted shelves weekly; track drift by store; re-pick thresholds after camera or layout changes and for every new model version.</li>
</ul>`,
    must: ["Split by store or camera", "Product metric at an operating point beyond AP", "Threshold chosen on validation from costs"],
    nice: ["Matching rule adapted to thin, subjective gaps", "NMS tuned for dense shelves"],
    senior: ["Auditing, drift monitoring and thresholds tied to model versions"],
    flags: ["Uses only mAP@0.5 to sign off", "Random image split with near-duplicate frames"],
    follow: ["How many audited alerts do you need for a reliable precision estimate?", "What changes if store layouts change monthly?", "How do you handle partly visible products?"] },
  { id: "nmsx", code: "X", label: "Compare and contrast", diff: 2,
    prompt: "Compare greedy NMS, Soft-NMS, weighted boxes fusion and NMS-free detection. When would you use each?",
    model: `<ul>
<li><b>Greedy NMS:</b> keep the top box, delete overlaps above Nt, repeat; per class by default. Simple, fast on GPU, standard. One hard threshold: deletes real neighbours in crowds or keeps duplicates if loose. Class-agnostic variant removes cross-class duplicates but lets overlapping objects of different classes compete.</li>
<li><b>Soft-NMS:</b> decays overlapping scores (linear above Nt, or Gaussian with σ). Same O(n²) cost, no retraining; about +1 AP on COCO for two-stage detectors of 2017; gains come from re-ranking, so they shrink at a fixed deployment threshold.</li>
<li><b>Weighted boxes fusion:</b> clusters boxes (IoU above 0.55) and averages coordinates weighted by score, rescaling the score by how many models agreed. Best for ensembles and test-time augmentation, whose errors are independent; slower; can merge true neighbours.</li>
<li><b>NMS-free:</b> one-to-one training (DETR, YOLOv10's one-to-one head) so the model outputs one box per object; no threshold, end-to-end export, predictable latency; needs the matching-based training of lesson 6.10.</li>
</ul>
<p><b>Choice:</b> greedy NMS for standard deployments; Soft-NMS or density-aware NMS for crowds when AP matters; WBF for competition ensembles; NMS-free when latency predictability, export or crowded scenes matter.</p>`,
    must: ["Mechanism of each", "Crowd failure of greedy NMS", "When each is appropriate"],
    nice: ["WBF for ensembles and TTA, and its score rescaling", "Per-class versus class-agnostic"],
    senior: ["Soft-NMS's AP gain versus fixed-threshold behaviour; latency variance of NMS"],
    flags: ["Says NMS is part of the training loss", "Thinks Soft-NMS needs retraining"],
    follow: ["How would you choose the NMS threshold?", "How does batched NMS run per-class NMS in one call?", "Why can NMS be a bottleneck on edge devices?"] },
  { id: "lvisp", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss LVIS's evaluation design. What problem does federated evaluation solve, what does it cost, and what does it imply for how you train and evaluate a long-tailed detector?",
    model: `<p><b>Problem:</b> exhaustive labels for over 1,000 categories in every image are unaffordable. Under COCO-style rules, every correct box on an unlabelled category would be a false positive, punishing models that know more classes.</p>
<p><b>Design:</b> for each category, a positive set (all instances labelled) and a negative set (verified absent); detections are evaluated only on those images; unmatched detections are ignored on images flagged not exhaustive. Categories are grouped by training-image count: rare 1–10, common 11–100, frequent above 100, reported as AP<sub>r</sub>, AP<sub>c</sub>, AP<sub>f</sub>. Up to 300 detections per image across categories.</p>
<p><b>Costs:</b> each category is scored on a different, sometimes small, image subset, so AP<sub>r</sub> is noisy; recall on positive images still needs exhaustive per-category labelling; and the per-image cap couples categories, so rare classes with low scores can be cut by the budget.</p>
<p><b>Implications:</b> evaluation settings are part of the result (Mask R-CNN on LVIS v0.5: mask AP 14.8 with COCO settings, 20.9 with 300 detections and no score threshold); training needs long-tail methods such as repeat-factor sampling (AP<sub>r</sub> 3.4 → 13.4) or adjusted losses; report AP<sub>r/c/f</sub>, not only AP. Later work (Dave et al., 2021) proposed a fixed AP implementation that keeps each category's AP independent of the others, and a pooled AP that rewards calibrated scores.</p>`,
    must: ["Explains why exhaustive labels are infeasible and what goes wrong without federation", "Positive and negative sets, not-exhaustive flag", "Rare, common, frequent groups"],
    nice: ["Effect of the 300-detection cap and score threshold on AP", "Repeat-factor sampling result"],
    senior: ["Cross-category coupling through the per-image budget and the variance of AP_r"],
    flags: ["Thinks LVIS is evaluated exactly like COCO", "Confuses federated evaluation with federated learning"],
    follow: ["How would Open Images handle the same problem?", "Why does a low score threshold matter more on LVIS than on COCO?", "How would you estimate the variance of AP_r?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l01",
  setup() {
    Iou.init(); Nms.init(); Ap.init(); Thr.init(); Tide.init();
    Course.onTheme(() => { Iou.render(); Nms.render(); Ap.render(); Thr.render(); Tide.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
