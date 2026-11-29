/* Lesson 4.6 · Tricks, imbalance and calibration */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");

/* ================= tricks ladder ================= */
const Ladder = (function () {
  const M = [
    { name: "ImageNet top-1 (%)", unit: "%", steps: [
      ["Baseline", 75.87, "ResNet-50, batch 256, FP32, step decay: the paper's own reproduction (the original ResNet paper reports 75.3%)."],
      ["Efficient", 76.21, "Batch 1024 with linear LR scaling, 5-epoch warmup, zero γ, no bias decay, FP16. Breakdown at batch 1024: linear scaling alone 75.17, + warmup 75.93, + zero γ 76.37, + no bias decay 76.03, + FP16 76.21. Each epoch takes 4.4 instead of 13.3 minutes."],
      ["ResNet-D", 77.16, "Architecture tweaks in the efficient setting: ResNet-B 76.66, ResNet-C 76.87, ResNet-D 77.16. FLOPs grow from 3.8 to 4.3 G (about 13%), but training throughput drops by only about 3%."],
      ["+ cosine", 77.91, "Cosine learning-rate decay instead of step decay (lesson 4.2)."],
      ["+ smoothing", 78.31, "Label smoothing with ε = 0.1."],
      ["+ mixup", 79.15, "Mixup with α = 0.2, trained 200 instead of 120 epochs (without distillation). Distillation without mixup gives 78.67 instead."],
      ["+ distill", 79.29, "Knowledge distillation from a ResNet-152-D teacher (T = 20) on top of mixup: the final 79.29%."]
    ] },
    { name: "Pascal VOC mAP, Faster R-CNN (%)", unit: "%", steps: [
      ["ResNet-50-B", 77.54, "Standard training of the backbone (76.14% ImageNet top-1)."],
      ["ResNet-D", 78.30, "Efficient training and the ResNet-D tweak (77.16% top-1)."],
      ["+ cosine", 79.23, "Cosine decay in backbone pretraining (77.91% top-1)."],
      ["+ smoothing", 80.71, "Label smoothing in backbone pretraining (78.34% top-1): the largest detection gain of all."],
      ["+ mixup", 81.10, "Mixup without distillation (79.16% top-1)."],
      ["+ distill", 81.33, "Distillation with mixup (79.29% top-1). Every ImageNet gain carried over to detection."]
    ] },
    { name: "ADE20K mIoU, FCN (%)", unit: "%", steps: [
      ["ResNet-50-B", 37.05, "Standard training of the backbone (76.14% ImageNet top-1)."],
      ["ResNet-D", 38.88, "Efficient training and the ResNet-D tweak."],
      ["+ cosine", 39.33, "Cosine decay: the only refinement that helped segmentation beyond the architecture."],
      ["+ smoothing", 38.75, "Label smoothing lowered mIoU despite higher ImageNet accuracy (78.34%)."],
      ["+ mixup", 37.99, "Mixup without distillation: lower still, despite 79.16% top-1."],
      ["+ distill", 38.40, "Distillation with mixup: 79.29% top-1, yet mIoU below the cosine model. Soft targets may blur pixel-level information."]
    ] }
  ];
  let m = 0, sel = 2;
  function render() {
    const D = M[m].steps; if (sel >= D.length) sel = D.length - 1;
    const svg = $("#svgLadder"); svg.innerHTML = "";
    const vals = D.map(d => d[1]);
    const lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 0.6);
    const x0 = 56, x1 = 664, y0 = 22, y1 = 214, Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    for (let v = lo; v <= hi; v++) {
      svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === lo ? 1.2 : 0.6 }, svg);
      txt(svg, { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, String(v));
    }
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, M[m].name.replace(/ \(%\)$/, ""));
    const bw = (x1 - x0) / D.length;
    D.forEach(([lab, v], i) => {
      const x = x0 + i * bw + bw * 0.2, w = bw * 0.6, down = i > 0 && v < D[i - 1][1];
      const g = svgEl("g", { class: "il-bar", tabindex: 0, role: "button", "aria-label": `${lab}: ${v}` }, svg);
      svgEl("rect", { x, y: Y(v), width: w, height: y1 - Y(v), rx: 3, fill: down ? css("--bad") : (i === 0 ? css("--muted") : css("--accent")), "fill-opacity": i === sel ? 1 : 0.7, stroke: i === sel ? css("--ink") : "none", "stroke-width": 1.5 }, g);
      txt(g, { x: x + w / 2, y: Y(v) - 6, "text-anchor": "middle", class: "il-v" }, v.toFixed(2));
      txt(g, { x: x + w / 2, y: y1 + 16, "text-anchor": "middle" }, lab);
      const pick = () => { sel = i; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    txt(svg, { x: x0, y: 258 }, `axis starts at ${lo}, not 0`);
    [["gain", css("--accent")], ["loss vs previous step", css("--bad")]].forEach(([lab, c], k) => {
      svgEl("rect", { x: x0 + 230 + k * 110, y: 248, width: 12, height: 12, rx: 2, fill: c }, svg);
      txt(svg, { x: x0 + 248 + k * 110, y: 258 }, lab);
    });
    const [lab, v, note] = D[sel];
    const d0 = sel > 0 ? v - D[sel - 1][1] : null;
    $("#ldRes").innerHTML = resCells([
      ["Step", lab, M[m].name],
      ["Value", v.toFixed(2), d0 === null ? "starting point" : `${d0 >= 0 ? "+" : "−"}${Math.abs(d0).toFixed(2)} vs previous step · ${(v - D[0][1] >= 0 ? "+" : "−") + Math.abs(v - D[0][1]).toFixed(2)} total`],
      ["What changed", "", note]
    ]).replace('<span class="v"></span>', "");
  }
  function init() { segInit("ldM", m, v => { m = v; render(); }); render(); }
  return { init, render };
})();

/* ================= imbalance lab ================= */
const Imb = (function () {
  const N0 = 800, T0 = 4000;
  function genClass(seed, n, cls) {
    const g = gaussFrom(mulberry32(seed)), P = [];
    for (let i = 0; i < n; i++) {
      if (cls === 0) P.push([g(), g(), 0]);
      else { const a = g() * 0.45, b = g() * 1.1; P.push([1.9 + 0.8 * a - 0.6 * b, 1.1 + 0.6 * a + 0.8 * b, 1]); }
    }
    return P;
  }
  const TR0 = genClass(11, N0, 0), TE0 = genClass(12, T0, 0);
  const TR1all = genClass(21, N0, 1), TE1all = genClass(22, T0, 1);
  const cache = new Map();
  function train(P, mode, gam) {
    let n1 = 0; P.forEach(p => { n1 += p[2]; }); const n0 = P.length - n1;
    const w1 = mode === 1 ? P.length / (2 * n1) : 1, w0 = mode === 1 ? P.length / (2 * n0) : 1;
    const W = [0, 0, 0], m = [0, 0, 0], v = [0, 0, 0];
    for (let it = 1; it <= 1500; it++) {
      const G = [0, 0, 0]; let S = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], y = p[2];
        const z = W[0] * p[0] + W[1] * p[1] + W[2], pr = 1 / (1 + Math.exp(-z)), wt = y ? w1 : w0;
        let d;
        if (mode === 2) { const pt = y ? pr : 1 - pr, s = y ? 1 : -1; d = s * Math.pow(1 - pt, gam) * (gam * pt * Math.log(Math.max(pt, 1e-12)) - (1 - pt)); }
        else d = pr - y;
        d *= wt; G[0] += d * p[0]; G[1] += d * p[1]; G[2] += d; S += wt;
      }
      for (let k = 0; k < 3; k++) {
        const gk = G[k] / S; m[k] = 0.9 * m[k] + 0.1 * gk; v[k] = 0.999 * v[k] + 0.001 * gk * gk;
        W[k] -= 0.05 * (m[k] / (1 - Math.pow(0.9, it))) / (Math.sqrt(v[k] / (1 - Math.pow(0.999, it))) + 1e-8);
      }
    }
    return W;
  }
  function ratioOf(v) { const r = Math.pow(10, v); return r < 2 ? Math.round(r * 10) / 10 : Math.round(r); }
  function model(ratio, mode, gam) {
    const key = `${ratio}|${mode === 3 ? 0 : mode}|${mode === 2 ? gam : 0}`;
    if (!cache.has(key)) {
      const n1 = Math.max(8, Math.round(N0 / ratio));
      cache.set(key, train(TR0.concat(TR1all.slice(0, n1)), mode === 3 ? 0 : mode, gam));
    }
    return cache.get(key);
  }
  function metrics(W, shift, thr, T) {
    const tz = Math.log(thr / (1 - thr));
    let tp = 0, fp = 0, fn = 0, tn = 0;
    const sc = T.map(p => { const z = W[0] * p[0] + W[1] * p[1] + W[2] + shift; const pos = z > tz; if (pos && p[2]) tp++; else if (pos) fp++; else if (p[2]) fn++; else tn++; return [z, p[2]]; });
    sc.sort((a, b) => b[0] - a[0]);
    const np = tp + fn; let c = 0, ap = 0; const curve = [];
    sc.forEach((s, i) => { if (s[1]) { c++; ap += c / (i + 1); curve.push([c / np, c / (i + 1)]); } });
    ap /= np;
    const prec = tp + fp ? tp / (tp + fp) : 1, rec = tp / np;
    return { tp, fp, fn, tn, prec, rec, f1: prec + rec ? 2 * prec * rec / (prec + rec) : 0, bal: (rec + tn / (tn + fp)) / 2, acc: (tp + tn) / T.length, ap, curve };
  }
  let mode = 0;
  function render() {
    const rv = +$("#imR").value, ratio = ratioOf(rv), gam = +$("#imG").value, thr = +$("#imT").value;
    $("#imROut").textContent = `1 : ${ratio}`; $("#imGOut").textContent = gam.toFixed(1); $("#imTOut").textContent = thr.toFixed(2);
    $("#imG").disabled = mode !== 2;
    const n1 = Math.max(8, Math.round(N0 / ratio)), t1 = Math.max(20, Math.round(T0 / ratio));
    const TEST = TE0.concat(TE1all.slice(0, t1));
    const W = model(ratio, mode, gam), shift = mode === 3 ? Math.log(N0 / n1) : 0;
    const Wp = model(ratio, 0, 0);
    const R = metrics(W, shift, thr, TEST), Rp = metrics(Wp, 0, 0.5, TEST);
    /* scatter */
    const svg = $("#svgImb"); svg.innerHTML = "";
    const X0 = 30, X1 = 322, Y0 = 8, Y1 = 270, xa = -3.5, xb = 5, ya = -3.5, yb = 4.5;
    const SX = x => X0 + (x - xa) / (xb - xa) * (X1 - X0), SY = y => Y1 - (y - ya) / (yb - ya) * (Y1 - Y0);
    const tz = Math.log(thr / (1 - thr));
    /* predicted-minority half-plane clipped to the plot box (Sutherland–Hodgman against one line) */
    const F = (q) => W[0] * q[0] + W[1] * q[1] + W[2] + shift - tz;
    const box = [[xa, ya], [xb, ya], [xb, yb], [xa, yb]], poly = [];
    box.forEach((a, i) => {
      const b = box[(i + 1) % 4], fa = F(a), fb = F(b);
      if (fa > 0) poly.push(a);
      if ((fa > 0) !== (fb > 0)) { const t = fa / (fa - fb); poly.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    });
    if (poly.length > 2) svgEl("polygon", { points: poly.map(q => SX(q[0]).toFixed(1) + "," + SY(q[1]).toFixed(1)).join(" "), fill: css("--hot"), "fill-opacity": 0.13 }, svg);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: css("--line") }, svg);
    const pts0 = svgEl("g", {}, svg), pts1 = svgEl("g", {}, svg);
    TR0.forEach(p => { if (p[0] > xa && p[0] < xb && p[1] > ya && p[1] < yb) svgEl("circle", { cx: SX(p[0]), cy: SY(p[1]), r: 1.6, fill: css("--accent"), "fill-opacity": 0.45 }, pts0); });
    TR1all.slice(0, n1).forEach(p => { svgEl("circle", { cx: SX(p[0]), cy: SY(p[1]), r: 2.6, fill: css("--hot"), stroke: css("--surface"), "stroke-width": 0.6 }, pts1); });
    function line(w, b, c, dash) {
      const P = [];
      if (Math.abs(w[1]) > 1e-9) [xa, xb].forEach(x => { const y = -(w[0] * x + b) / w[1]; if (y >= ya && y <= yb) P.push([x, y]); });
      if (Math.abs(w[0]) > 1e-9) [ya, yb].forEach(y => { const x = -(w[1] * y + b) / w[0]; if (x >= xa && x <= xb) P.push([x, y]); });
      if (P.length >= 2) svgEl("line", { x1: SX(P[0][0]), y1: SY(P[0][1]), x2: SX(P[1][0]), y2: SY(P[1][1]), stroke: c, "stroke-width": 2, "stroke-dasharray": dash || "" }, svg);
    }
    line(Wp, Wp[2], css("--muted"), "5 4");
    line(W, W[2] + shift - tz, css("--ink"));
    txt(svg, { x: X0, y: 298 }, `● majority ${N0}`).setAttribute("fill", css("--accent"));
    txt(svg, { x: X0 + 125, y: 298 }, `● minority ${n1}`).setAttribute("fill", css("--hot"));
    txt(svg, { x: X0, y: 314 }, "shaded: predicted minority · dashed: plain CE at 0.5");
    /* PR curve */
    const pr = $("#svgPr"); pr.innerHTML = "";
    const A0 = 46, A1 = 318, B0 = 10, B1 = 250, PX = r => A0 + r * (A1 - A0), PY = p => B1 - p * (B1 - B0);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => {
      svgEl("line", { x1: A0, y1: PY(v), x2: A1, y2: PY(v), stroke: css("--line"), "stroke-width": v === 0 ? 1 : 0.5 }, pr);
      txt(pr, { x: A0 - 6, y: PY(v) + 4, "text-anchor": "end" }, v.toFixed(2));
      if (v > 0) txt(pr, { x: PX(v), y: B1 + 15, "text-anchor": "middle" }, v.toFixed(2));
    });
    txt(pr, { x: A1, y: B1 + 29, "text-anchor": "end" }, "recall (minority) →");
    txt(pr, { x: 10, y: (B0 + B1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(B0 + B1) / 2})` }, "precision");
    const prev = t1 / TEST.length;
    svgEl("line", { x1: A0, y1: PY(prev), x2: A1, y2: PY(prev), stroke: css("--muted"), "stroke-dasharray": "3 3" }, pr);
    txt(pr, { x: A1 - 2, y: PY(prev) - 4, "text-anchor": "end" }, `chance = prevalence ${prev.toFixed(3)}`);
    let d = ""; R.curve.forEach(([r, p], i) => { d += (i ? "L" : "M") + PX(r).toFixed(1) + " " + PY(p).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 1.8 }, pr);
    svgEl("circle", { cx: PX(Rp.rec), cy: PY(Rp.prec), r: 5, fill: css("--surface"), stroke: css("--muted"), "stroke-width": 2 }, pr);
    svgEl("circle", { cx: PX(R.rec), cy: PY(R.prec), r: 5.5, fill: css("--ink") }, pr);
    txt(pr, { x: A0, y: 298 }, "● current model at threshold").setAttribute("fill", css("--ink"));
    txt(pr, { x: A0, y: 314 }, "○ plain CE at threshold 0.5");
    $("#imRes").innerHTML = resCells([
      ["Accuracy", (100 * R.acc).toFixed(1) + "%", `plain CE at 0.5: ${(100 * Rp.acc).toFixed(1)}%`],
      ["Minority recall", R.rec.toFixed(2), `${R.tp} of ${R.tp + R.fn} found`],
      ["Minority precision", R.prec.toFixed(2), `${R.fp} false alarms`],
      ["F1 (minority)", R.f1.toFixed(2), `plain CE at 0.5: ${Rp.f1.toFixed(2)}`],
      ["Balanced accuracy", R.bal.toFixed(3), "mean of the two recalls"],
      ["Average precision", R.ap.toFixed(3), "threshold-free; ranking quality"]
    ]);
  }
  function init() {
    segInit("imM", mode, v => { mode = v; render(); });
    ["imR", "imG", "imT"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= calibration ================= */
const Cal = (function () {
  const K = 10, N = 6000, NV = 3000;
  const U = [], Y = [];
  (function gen() {
    const R = mulberry32(7), g = gaussFrom(R);
    for (let i = 0; i < N; i++) {
      const c = Math.floor(R() * K), s = 1 + R() * 6, u = new Float64Array(K);
      for (let j = 0; j < K; j++) u[j] = g() * 0.8 + (j === c ? s : 0);
      let mx = -Infinity; for (let j = 0; j < K; j++) mx = Math.max(mx, u[j]);
      let S = 0; const e = new Float64Array(K); for (let j = 0; j < K; j++) { e[j] = Math.exp(u[j] - mx); S += e[j]; }
      let r = R() * S, y = 0; for (; y < K - 1; y++) { r -= e[y]; if (r < 0) break; }
      U.push(u); Y.push(y);
    }
  })();
  function stats(a, from, to, bins) {
    let acc = 0, nll = 0, brier = 0, csum = 0;
    const B = bins ? Array.from({ length: bins }, () => ({ n: 0, c: 0, a: 0 })) : null;
    const e = new Float64Array(K);
    for (let i = from; i < to; i++) {
      const u = U[i]; let mx = -Infinity, am = 0;
      for (let j = 0; j < K; j++) { if (u[j] > u[am]) am = j; mx = Math.max(mx, a * u[j]); }
      let S = 0; for (let j = 0; j < K; j++) { e[j] = Math.exp(a * u[j] - mx); S += e[j]; }
      const conf = e[am] / S, ok = am === Y[i] ? 1 : 0;
      acc += ok; csum += conf; nll -= Math.log(e[Y[i]] / S);
      if (B) {
        for (let j = 0; j < K; j++) { const p = e[j] / S, t = j === Y[i] ? 1 : 0; brier += (p - t) * (p - t); }
        const b = Math.min(bins - 1, Math.floor(conf * bins)); B[b].n++; B[b].c += conf; B[b].a += ok;
      }
    }
    const n = to - from;
    let ece = 0; if (B) B.forEach(b => { if (b.n) ece += Math.abs(b.a - b.c) / n; });
    return { acc: acc / n, nll: nll / n, brier: brier / n, conf: csum / n, ece, B, n };
  }
  function fitT(k) {
    let lo = 0.2, hi = 6; const gr = (Math.sqrt(5) - 1) / 2, f = T => stats(k / T, 0, NV, 0).nll;
    let c = hi - gr * (hi - lo), d = lo + gr * (hi - lo), fc = f(c), fd = f(d);
    for (let it = 0; it < 40; it++) {
      if (fc < fd) { hi = d; d = c; fd = fc; c = hi - gr * (hi - lo); fc = f(c); }
      else { lo = c; c = d; fc = fd; d = lo + gr * (hi - lo); fd = f(d); }
    }
    return (lo + hi) / 2;
  }
  function render() {
    const k = +$("#caK").value, T = +$("#caT").value, bins = +$("#caB").value;
    $("#caKOut").textContent = k.toFixed(1); $("#caTOut").textContent = T.toFixed(2); $("#caBOut").textContent = bins;
    const S = stats(k / T, NV, N, bins), S1 = stats(k, NV, N, bins);
    const svg = $("#svgCal"); svg.innerHTML = "";
    /* reliability diagram */
    const x0 = 50, x1 = 320, y0 = 14, y1 = 254, X = v => x0 + v * (x1 - x0), Yp = v => y1 - v * (y1 - y0);
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: Yp(v), x2: x1, y2: Yp(v), stroke: css("--line"), "stroke-width": v === 0 ? 1 : 0.5 }, svg);
      txt(svg, { x: x0 - 6, y: Yp(v) + 4, "text-anchor": "end" }, v.toFixed(1));
      txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, v.toFixed(1));
    });
    S.B.forEach((b, i) => {
      if (!b.n) return;
      const acc = b.a / b.n, conf = b.c / b.n, bx = X(i / bins) + 0.5, bw = (x1 - x0) / bins - 1;
      svgEl("rect", { x: bx, y: Yp(acc), width: bw, height: y1 - Yp(acc), fill: css("--accent"), "fill-opacity": 0.8 }, svg);
      const top = Math.max(acc, conf), bot = Math.min(acc, conf);
      svgEl("rect", { x: bx, y: Yp(top), width: bw, height: Yp(bot) - Yp(top), fill: css("--bad"), "fill-opacity": 0.35, stroke: css("--bad"), "stroke-width": 0.6 }, svg);
    });
    svgEl("line", { x1: X(0), y1: Yp(0), x2: X(1), y2: Yp(1), stroke: css("--ink"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle" }, "confidence (max probability)");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "accuracy in bin");
    txt(svg, { x: x0 + 8, y: y0 + 14, class: "ks-t" }, "Reliability diagram");
    svgEl("rect", { x: x0 + 8, y: y0 + 24, width: 10, height: 10, fill: css("--accent") }, svg); txt(svg, { x: x0 + 22, y: y0 + 33 }, "accuracy");
    svgEl("rect", { x: x0 + 8, y: y0 + 40, width: 10, height: 10, fill: css("--bad"), "fill-opacity": 0.5 }, svg); txt(svg, { x: x0 + 22, y: y0 + 49 }, "gap to confidence");
    /* histogram */
    const h0 = 392, h1 = 664, maxC = Math.max(...S.B.map(b => b.n / S.n), 0.05), Hy = v => y1 - v / maxC * (y1 - y0 - 30);
    svgEl("line", { x1: h0, y1: y1, x2: h1, y2: y1, stroke: css("--line") }, svg);
    S.B.forEach((b, i) => {
      if (!b.n) return;
      const bx = h0 + i / bins * (h1 - h0) + 0.5, bw = (h1 - h0) / bins - 1;
      svgEl("rect", { x: bx, y: Hy(b.n / S.n), width: bw, height: y1 - Hy(b.n / S.n), fill: css("--muted"), "fill-opacity": 0.55 }, svg);
    });
    [0, 0.5, 1].forEach(v => txt(svg, { x: h0 + v * (h1 - h0), y: y1 + 15, "text-anchor": "middle" }, v.toFixed(1)));
    const HX = v => h0 + v * (h1 - h0);
    svgEl("line", { x1: HX(S.acc), y1: y0 + 26, x2: HX(S.acc), y2: y1, stroke: css("--accent"), "stroke-width": 2 }, svg);
    svgEl("line", { x1: HX(S.conf), y1: y0 + 26, x2: HX(S.conf), y2: y1, stroke: css("--bad"), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
    const lab = (x, y, s, c) => { const r = x > h1 - 110; txt(svg, { x: x + (r ? -5 : 5), y, "text-anchor": r ? "end" : "start" }, s).setAttribute("fill", c); };
    lab(HX(S.acc), y0 + 40, "accuracy", css("--accent"));
    lab(HX(S.conf), y0 + 56, "avg confidence", css("--bad"));
    txt(svg, { x: h0, y: y0 + 14, class: "ks-t" }, "Share of predictions per bin");
    txt(svg, { x: (h0 + h1) / 2, y: y1 + 32, "text-anchor": "middle" }, "confidence");
    $("#caRes").innerHTML = resCells([
      ["Accuracy", (100 * S.acc).toFixed(1) + "%", "unchanged by T"],
      [`ECE (${bins} bins)`, (100 * S.ece).toFixed(1) + "%", `at T = 1: ${(100 * S1.ece).toFixed(1)}%`],
      ["NLL", S.nll.toFixed(3), `at T = 1: ${S1.nll.toFixed(3)}`],
      ["Brier", S.brier.toFixed(3), `at T = 1: ${S1.brier.toFixed(3)}`],
      ["Avg confidence", (100 * S.conf).toFixed(1) + "%", S.conf > S.acc + 0.01 ? "above accuracy: overconfident" : S.conf < S.acc - 0.01 ? "below accuracy: underconfident" : "matches accuracy"]
    ]);
  }
  function init() {
    ["caK", "caT", "caB"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#caFit").addEventListener("click", () => { const T = fitT(+$("#caK").value); $("#caT").value = T.toFixed(2); render(); $("#caTOut").textContent = T.toFixed(2) + " (fitted)"; });
    $("#caOne").addEventListener("click", () => { $("#caT").value = 1; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Bag of Tricks (2018)", "ResNet-50 75.87 → 79.29 top-1: efficient training, ResNet-D, cosine, label smoothing, mixup, distillation. No extra inference cost to speak of."],
  ["Zero γ", "Initialize the last BN scale in each residual block to 0: every block starts as the identity, so the deep network trains like a shallow one at first."],
  ["No bias decay", "Apply weight decay only to conv and linear weights, not to biases or BN γ, β."],
  ["Tricks don't always transfer", "Soft-target tricks (label smoothing, mixup, distillation) raised detection mAP but lowered segmentation mIoU."],
  ["Imbalance metrics", "Per-class precision/recall, F1, balanced accuracy, PR curve and average precision. Accuracy and ROC-AUC hide the problem."],
  ["Resampling vs reweighting", "Equal in expectation; oversampling repeats rare images (memorization risk), reweighting gives noisier gradients. Both distort probabilities."],
  ["Effective number", "E_n = (1 − βⁿ)/(1 − β); weight ∝ 1/E_n. β = 0: no reweighting; β → 1: inverse frequency."],
  ["Focal loss", "−α_t (1 − p_t)^γ log p_t. γ = 2: easy examples (p_t = 0.9) get 1% of their CE loss. RetinaNet: α = 0.25, prior init π = 0.01."],
  ["Logit adjustment", "Prior shift π → π′: add log π′_y − log π_y to logits. Balanced error: subtract log π_y. Binary case = threshold change."],
  ["Decoupling (Kang et al.)", "Learn features with instance-balanced sampling, then retrain only the classifier class-balanced."],
  ["ECE", "Σ (|B_m|/n)·|acc − conf| over confidence bins (Guo: 15). Bin-dependent and not proper; report with NLL or Brier."],
  ["Temperature scaling", "softmax(z/T), T fitted on validation NLL (convex in 1/T). Keeps argmax and accuracy. Fails under distribution shift."]
];

/* ================= questions ================= */
const QS = [
  { id: "zerog", type: "single", diff: 2,
    stem: "<p>The bag-of-tricks paper initializes γ = 0 in the last BatchNorm layer of every residual block. What does this achieve?</p>",
    options: [
      ["It removes BatchNorm from the network.", "BN still normalizes; only its output scale starts at zero."],
      ["Each residual branch outputs zero at the start, so every block is the identity and the network initially behaves like a much shallower one, which is easier to train with large learning rates.", "Correct."],
      ["It prevents weight decay from acting on γ.", "That is the separate 'no bias decay' trick."],
      ["It makes the network sparse at inference time.", "γ is learned and becomes non-zero during training."]
    ], correct: [1],
    explain: "The same idea appears as 'zero-init residual' in Goyal et al. (2017) and in Fixup and SkipInit." },
  { id: "nobias", type: "single", diff: 1,
    stem: "<p>'No bias decay' means weight decay is applied to which parameters?</p>",
    options: [
      ["All parameters except the classifier", "No; the classifier weights are decayed."],
      ["Only the weights of convolution and fully connected layers; biases and BatchNorm γ and β are not decayed", "Correct."],
      ["Only biases", "The reverse."],
      ["Only BatchNorm parameters", "These are exactly the ones excluded."]
    ], correct: [1],
    explain: "Decaying BN scales and biases has no regularizing benefit and can hurt; this exclusion is now standard in most training recipes." },
  { id: "bigstep", type: "single", diff: 2,
    stem: "<p>In the ImageNet ablations of He et al., which single step improved ResNet-50 top-1 the most?</p>",
    options: [
      ["The ResNet-D architecture tweak (76.21 → 77.16)", "Correct: +0.95 points."],
      ["Cosine decay (77.16 → 77.91)", "+0.75: large, but smaller than ResNet-D."],
      ["Label smoothing (77.91 → 78.31)", "+0.40."],
      ["Distillation on top of mixup (79.15 → 79.29)", "+0.14."]
    ], correct: [0],
    explain: "Mixup was also large (+0.84 over label smoothing) but needed 200 epochs instead of 120." },
  { id: "prec", type: "numeric", diff: 1,
    stem: "<p>An inspection model screens 10,000 parts containing 50 real defects. It flags 200 parts, 40 of which are real defects. What is its precision? Two decimals.</p>",
    answer: 0.2, tol: 0.005, unit: "",
    mistakes: { 0.8: "That is recall: 40 of 50 defects found. Precision is 40 of 200 flags.", 0.98: "That is close to accuracy, which is dominated by the 9,950 good parts." },
    explain: "Precision = TP/(TP + FP) = 40/200 = 0.20. Recall = 40/50 = 0.80. Accuracy = (40 + 9,790)/10,000 = 98.3%, which looks excellent and says little." },
  { id: "effn", type: "numeric", diff: 3,
    stem: "<p>With the class-balanced loss of Cui et al. and β = 0.999, what is the effective number of samples for a class with n = 1,000 images? Round to the nearest integer.</p>",
    answer: 632, tol: 2, unit: "",
    mistakes: { 1000: "That is n itself, the limit β → 1. With β = 0.999, E = (1 − 0.999¹⁰⁰⁰)/0.001.", 368: "That is 1,000 × 0.999¹⁰⁰⁰ ≈ 1,000·e⁻¹; you need 1,000 × (1 − 0.999¹⁰⁰⁰)." },
    explain: "0.999¹⁰⁰⁰ ≈ e⁻¹ ≈ 0.368, so E = (1 − 0.368)/0.001 ≈ 632. The class's weight is proportional to 1/632 rather than 1/1000." },
  { id: "focal", type: "numeric", diff: 2,
    stem: "<p>With focal loss and γ = 2 (α ignored), an example is classified correctly with p_t = 0.9. By what factor is its loss smaller than its cross-entropy loss?</p>",
    answer: 100, tol: 0.5, unit: "×",
    mistakes: { 10: "That would be γ = 1. The factor is (1 − p_t)^γ = 0.1² = 0.01.", 1.23: "That is 1/0.81, the factor for a hard example with p_t = 0.1." },
    explain: "(1 − 0.9)² = 0.01, so the loss is 100× smaller. With p_t = 0.1 the factor is 0.81: hard examples keep most of their loss." },
  { id: "weights", type: "single", diff: 2,
    stem: "<p>You train a logistic-regression classifier with class weights w₁ = 10 for the rare class and w₀ = 1. Compared with unweighted training, what is the main effect?</p>",
    options: [
      ["The model learns a completely different, nonlinear boundary.", "The model is still linear."],
      ["The decision boundary moves toward the majority class, roughly as if the logit were shifted by log 10; a similar result can be had by lowering the threshold of the unweighted model.", "Correct: weighting acts like a prior change (M3)."],
      ["Precision on the rare class increases.", "Usually recall increases and precision falls."],
      ["Predicted probabilities become better calibrated.", "They now overestimate the rare class relative to its true frequency."]
    ], correct: [1],
    explain: "For deep networks weighting can also change the features, but the threshold effect is usually the largest part." },
  { id: "la", type: "single", diff: 3,
    stem: "<p>A model trained on long-tailed data with class priors π_y is evaluated with balanced accuracy. What is the post-hoc logit adjustment of Menon et al.?</p>",
    options: [
      ["Predict argmax_y (f_y(x) + log π_y)", "Adding the log prior favors common classes even more."],
      ["Predict argmax_y (f_y(x) − τ log π_y), with τ = 1 corresponding to the Bayes-optimal rule for a uniform test prior", "Correct."],
      ["Divide all logits by the class frequency", "Dividing logits is not the same as subtracting log priors."],
      ["Retrain the classifier with class-balanced sampling", "That is decoupled training (Kang et al.), a different method."]
    ], correct: [1],
    explain: "The loss version adds τ log π_y to the logits during training and predicts with f_y alone." },
  { id: "ece", type: "numeric", diff: 2,
    stem: "<p>1,000 predictions fall into two confidence bins. Bin A: 600 predictions, mean confidence 0.90, accuracy 0.80. Bin B: 400 predictions, mean confidence 0.60, accuracy 0.65. What is the ECE?</p>",
    answer: 0.08, tol: 0.002, unit: "",
    mistakes: { 0.075: "That is the unweighted mean of the gaps. ECE weights each bin by its share of predictions.", 0.04: "Signed gaps cancel (0.06 − 0.02). ECE uses absolute gaps." },
    explain: "0.6 × |0.80 − 0.90| + 0.4 × |0.65 − 0.60| = 0.06 + 0.02 = 0.08." },
  { id: "ts", type: "multi", diff: 2,
    stem: "<p>Which statements about temperature scaling are true? Select all that apply.</p>",
    options: [
      ["It does not change the predicted class or the accuracy.", "Correct: dividing all logits by T > 0 preserves their order."],
      ["T is fitted by minimizing NLL on a held-out validation set.", "Correct."],
      ["For an overconfident network, the fitted T is greater than 1.", "Correct: T > 1 softens the probabilities."],
      ["A temperature fitted on in-distribution data keeps the model calibrated under distribution shift.", "No: calibration degrades under shift (Ovadia et al., 2019)."],
      ["It can fix miscalibration that differs from class to class.", "One shared T cannot; vector or matrix scaling or classwise methods are needed."]
    ], correct: [0, 1, 2],
    explain: "Its simplicity is both why it is robust (one parameter, convex objective) and why it cannot fix everything." },
  { id: "guo", type: "multi", diff: 2,
    stem: "<p>According to Guo et al. (2017), which changes made networks <i>more</i> miscalibrated? Select all that apply.</p>",
    options: [
      ["Greater depth", "Correct."],
      ["Greater width (more filters per layer)", "Correct."],
      ["Adding Batch Normalization", "Correct: even when accuracy improved."],
      ["Stronger weight decay", "The opposite: less weight decay worsened calibration."]
    ], correct: [0, 1, 2],
    explain: "After the learning-rate drop, test NLL rises while test error keeps falling: the network overfits the likelihood by inflating its logits." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>The goal is class-balanced sampling. Training accuracy quickly reaches 100% on what seems to be a tiny set of images. What is wrong?</p><pre>counts = np.bincount(labels)            # labels: one entry per image\nclass_w = 1.0 / counts                  # one weight per class\nsampler = WeightedRandomSampler(weights=class_w,\n                                num_samples=len(labels))\nloader = DataLoader(ds, batch_size=64, sampler=sampler)</pre>",
    options: [
      ["WeightedRandomSampler needs replacement=False.", "With replacement=False, minority images cannot be repeated, which defeats balancing."],
      ["The sampler needs one weight per sample, not per class: with K weights it only ever draws indices 0…K−1, so training sees the first K images over and over. Use class_w[labels].", "Correct."],
      ["The weights must sum to 1.", "WeightedRandomSampler normalizes them."],
      ["num_samples must equal the number of classes.", "It sets the number of draws per epoch."]
    ], correct: [1],
    explain: "weights = class_w[labels] gives each image the weight of its class, so every class is drawn about equally often." },
  { id: "shift", type: "single", diff: 3,
    stem: "<p>A classifier was trained on data resampled to 50% positives. In deployment, positives are 1% of inputs. If you use its output probability directly as a risk score, what happens, and how do you fix it without retraining?</p>",
    options: [
      ["Nothing; probabilities do not depend on the training prior.", "They do: the posterior contains the prior."],
      ["It overestimates the risk of positives; multiply the odds by (0.01/0.99)/(0.5/0.5), i.e. add log(1/99) to the logit, then renormalize.", "Correct: prior-shift correction (M3)."],
      ["It underestimates risk; raise the temperature.", "Temperature changes sharpness, not the prior."],
      ["It overestimates risk; the only fix is to retrain on the true prior.", "A logit shift fixes it if class-conditionals are unchanged."]
    ], correct: [1],
    explain: "Then check calibration on a deployment-like validation set and re-fit a temperature if needed." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Platt scaling", "Guo et al.: calibration of modern networks", "Bag of Tricks for image classification", "Class-balanced loss (effective number)", "Logit adjustment for long-tail learning"],
    start: [2, 4, 0, 3, 1],
    explain: "1999 → 2017 → 2018 → 2019 → 2020 (ICLR 2021)." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "defect", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your defect classifier reports 99.6% validation accuracy, but the production team says it misses most defects. Defects are about 0.5% of parts. What happened and what do you do?",
    model: `<p><b>Diagnosis:</b> with 0.5% prevalence, predicting "good" for everything gives 99.5% accuracy. 99.6% means the model barely does better than that. Accuracy was the wrong metric, and the default 0.5 threshold is set for the training prior.</p>
<ul>
<li><b>Measure properly:</b> confusion matrix, defect recall and precision, PR curve and average precision on a validation set with the production prevalence; check per defect type.</li>
<li><b>Move the operating point:</b> choose the threshold for the recall the business needs (e.g. 95% recall), report precision there. This alone may solve most of the problem if the ranking (AP) is decent.</li>
<li><b>If ranking is poor:</b> improve learning of the rare class: class-balanced sampling or loss weights, focal loss, strong augmentation of defects, more defect data (targeted collection, synthetic defects, active learning on uncertain parts), higher resolution if defects are small.</li>
<li><b>Check the data:</b> label noise on defects, defects visible only at full resolution but lost by resizing, leakage between train and validation (same part photographed twice).</li>
<li><b>If defects are too rare or too varied:</b> anomaly detection trained on good parts (PatchCore-style), combined with the classifier.</li>
<li><b>Production:</b> monitor the alarm rate and sample flagged and unflagged parts for review; re-pick the threshold when prevalence changes.</li>
</ul>`,
    must: ["Recognizes accuracy paradox / baseline", "Uses recall, precision, PR/AP", "Threshold selection for target recall"],
    nice: ["Imbalance remedies when ranking is poor", "Data checks (resolution, leakage, label noise)"],
    senior: ["Anomaly detection fallback", "Cost-based operating point and production monitoring"],
    flags: ["Only adds class weights without measuring", "Reports ROC-AUC as proof of success"],
    follow: ["How would you pick the threshold if a miss costs 100× a false alarm?", "Why can ROC-AUC look good here?", "How would you collect more defect examples efficiently?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive how a classifier's posterior should be corrected when the class prior changes between training and deployment, and show what this means for a binary classifier's threshold.",
    model: `<p><b>Assumption (label shift):</b> \\(p(x \\mid y)\\) is the same in training and deployment; only the prior changes from \\(\\pi\\) to \\(\\pi'\\).</p>
<p><b>Derivation:</b> by Bayes, \\(p(y \\mid x) = p(x \\mid y)\\pi_y / p(x)\\). So \\(p(x \\mid y) \\propto p(y \\mid x)/\\pi_y\\) as a function of y, and</p>
<p>\\[ p'(y \\mid x) = \\frac{p(y \\mid x)\\, \\pi'_y / \\pi_y}{\\sum_k p(k \\mid x)\\, \\pi'_k / \\pi_k}. \\]</p>
<p>In logits: \\(f'_y = f_y + \\log \\pi'_y - \\log \\pi_y\\) (softmax absorbs the normalizer).</p>
<p><b>Binary case:</b> the log-odds shift by \\(\\log\\frac{\\pi'_1/\\pi'_0}{\\pi_1/\\pi_0}\\). Thresholding the corrected probability at 0.5 equals thresholding the original log-odds at \\(-\\log\\frac{\\pi'_1/\\pi'_0}{\\pi_1/\\pi_0}\\). Example: trained balanced, deployed at 1% prevalence: the log-odds drop by \\(\\log 99 \\approx 4.6\\); equivalently the original probability must exceed 0.99 to predict positive under the 0-1 loss.</p>
<p><b>Balanced error</b> corresponds to a uniform \\(\\pi'\\): subtract \\(\\log \\pi_y\\) (logit adjustment). <b>Cost-sensitive decisions</b> add the cost ratio: predict positive when \\(p'(1 \\mid x)/p'(0 \\mid x) \\gt c_{FP}/c_{FN}\\).</p>
<p><b>Caveats:</b> requires the model to be calibrated under the training prior (fit a temperature first); the deployment prior must be known or estimated (e.g. EM on unlabeled deployment predictions, Saerens et al. 2002); it fails if \\(p(x \\mid y)\\) also changes (covariate or concept shift).</p>`,
    must: ["Bayes rule with label-shift assumption", "Ratio π′/π correction, logit form", "Binary threshold equivalence"],
    nice: ["Numerical example", "Balanced error → logit adjustment"],
    senior: ["Needs calibration first; estimating the new prior", "Cost-sensitive threshold"],
    flags: ["Claims retraining is the only option", "Confuses prior shift with covariate shift"],
    follow: ["How would you estimate the deployment prior without labels?", "How do class weights relate to this?", "What if the classifier is not calibrated?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare oversampling, class-weighted loss, focal loss, logit adjustment and threshold tuning for an imbalanced image classification problem. When would you use each?",
    model: `<ul>
<li><b>Threshold tuning / post-hoc logit adjustment:</b> no retraining; fixes the decision rule for the target prior or metric. First thing to try; often enough when the model ranks well (good AP). Needs a validation set with the relevant prevalence.</li>
<li><b>Oversampling (class-balanced or repeat-factor sampling):</b> rare classes appear more often per epoch; more gradient signal for their features. Risk: memorizing repeated rare images; pair with strong augmentation. Standard for long-tailed detection (LVIS repeat-factor sampling).</li>
<li><b>Class-weighted loss:</b> same expected effect as oversampling without repetition, but noisier gradients when weights are large; inverse frequency can over-correct; the effective-number weighting softens it.</li>
<li><b>Focal loss:</b> reweights by difficulty, not class: it removes the flood of easy examples, which matters with extreme imbalance among many candidates (dense detection, segmentation of tiny structures). Needs α and prior bias initialization; makes probabilities less extreme.</li>
<li><b>Logit-adjusted loss / decoupled classifier retraining:</b> principled for long-tailed classification with balanced evaluation; strong results with little tuning.</li>
</ul>
<p><b>Common points:</b> all except threshold tuning change the predicted probabilities, so recalibrate or correct the prior if probabilities are consumed downstream. Evaluate with per-class metrics. Combine sensibly: e.g. instance-balanced feature learning, class-balanced classifier retraining, then threshold tuning.</p>`,
    must: ["Correct mechanism of each", "Threshold/post-hoc as cheap first step", "Focal loss = difficulty, not frequency"],
    nice: ["Memorization risk of oversampling", "Effective number / inverse-frequency over-correction"],
    senior: ["Probability distortion and recalibration", "Decoupling features and classifier"],
    flags: ["Says SMOTE on raw pixels is the standard fix", "Treats all methods as equivalent"],
    follow: ["Why does RetinaNet set α = 0.25 for the rare class?", "How would you handle 1,000 classes with a long tail?", "What is repeat-factor sampling?"] },
  { id: "triage", code: "S", label: "System design", diff: 3,
    prompt: "A model flags chest X-rays for urgent review in five hospitals. Clinicians will act on its probability (e.g. 'review within an hour if risk > 20%'). How do you make the probabilities trustworthy and keep them that way?",
    model: `<p><b>Development:</b></p>
<ul>
<li>Train with whatever helps ranking (resampling, augmentation), then <b>calibrate</b> on a held-out set: temperature scaling first; check reliability diagrams, ECE with stated binning, NLL and Brier, with bootstrap confidence intervals.</li>
<li><b>Per-site prevalence:</b> condition prevalence differs between hospitals; apply prior correction with each site's prevalence, and verify calibration per site and per subgroup (age, sex, scanner, portable vs fixed X-ray).</li>
<li><b>Operating points:</b> report sensitivity, specificity and expected review workload at the clinical threshold (20%), not just AUC.</li>
</ul>
<p><b>Deployment:</b></p>
<ul>
<li><b>Local calibration:</b> collect a few hundred labeled cases per site before go-live, fit site-specific temperature or prior; validate.</li>
<li><b>Monitoring:</b> track the score distribution and flag rate (cheap, label-free drift signals), and a rolling labeled sample to track calibration and sensitivity; re-fit when it drifts (new scanner, protocol, population).</li>
<li><b>Uncertainty and deferral:</b> ensembles or test-time augmentation for uncertainty; out-of-distribution detection for wrong body parts or bad images; route those to humans.</li>
<li><b>Governance:</b> document intended use, thresholds, per-site performance; regulatory requirements for changes (a re-fitted temperature may count as a model change).</li>
</ul>`,
    must: ["Post-hoc calibration with proper evaluation", "Per-site prior/calibration", "Monitoring and recalibration over time"],
    nice: ["Subgroup calibration", "Operating-point metrics and workload"],
    senior: ["Label-free drift signals, OOD/deferral", "Regulatory/governance awareness"],
    flags: ["Uses softmax outputs as probabilities without checking", "Single global ECE as the only check"],
    follow: ["How many labeled cases do you need to fit a temperature at a new site?", "What would you do if calibration differs by subgroup?", "How do ensembles help calibration?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l06",
  setup() {
    Ladder.init(); Imb.init(); Cal.init();
    Course.onTheme(() => { Ladder.render(); Imb.render(); Cal.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
