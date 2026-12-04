/* Lesson 4.6 · Tricks, imbalance and calibration */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const sgn = (d, k) => (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(k);

/* ================= tricks ladder (He et al., tables 3–9) ================= */
const Ladder = (function () {
  /* each step: [label, value, parent index (−1 = none), note] */
  const M = [
    { name: "ResNet-50 · ImageNet top-1 (%)", steps: [
      ["Baseline", 75.87, -1, "ResNet-50, batch 256, FP32, step decay: the paper's own reproduction (the original ResNet paper reports 75.3%)."],
      ["Efficient", 76.21, 0, "Batch 1024 with linear learning-rate scaling, 5-epoch warmup, zero γ, no bias decay, FP16. At batch 1024: linear scaling alone 75.17, + warmup 75.93, + zero γ 76.37, + no bias decay 76.03, + FP16 76.21. An epoch takes 4.4 instead of 13.3 minutes."],
      ["ResNet-50-D", 77.16, 1, "Architecture tweaks (lesson 3.6) on top of efficient training: ResNet-B 76.66, ResNet-C 76.87, ResNet-D 77.16. FLOPs grow from 3.8 to 4.3 G, training throughput drops by only about 3%."],
      ["+ cosine", 77.91, 2, "Cosine learning-rate decay instead of step decay (lesson 4.2)."],
      ["+ label smoothing", 78.31, 3, "Label smoothing with ε = 0.1 (lesson 3.2)."],
      ["+ distillation", 78.67, 4, "Distillation from a ResNet-152-D teacher at T = 20, on top of label smoothing, without mixup."],
      ["+ mixup (no KD)", 79.15, 4, "Mixup with α = 0.2 on top of label smoothing, trained 200 instead of 120 epochs, without distillation (lesson 4.4)."],
      ["+ mixup + KD", 79.29, 6, "Mixup and distillation together, with a teacher that was itself trained with mixup: the final 79.29%."]
    ] },
    { name: "Inception-V3 · ImageNet top-1 (%)", steps: [
      ["Baseline", 77.32, -1, "The paper's baseline training of Inception-V3 (table 3)."],
      ["Efficient", 77.50, 0, "Large batch, warmup, zero γ, no bias decay, FP16: 8 instead of 19.8 minutes per epoch."],
      ["+ cosine", 78.19, 1, "Cosine decay."],
      ["+ label smoothing", 78.40, 2, "Label smoothing, ε = 0.1."],
      ["+ distillation", 78.26, 3, "Distillation from the ResNet-152-D teacher lowers accuracy. The authors' reading: the teacher is from a different family, so its output distribution differs from what this student would produce."],
      ["+ mixup (no KD)", 78.77, 3, "Mixup still helps."],
      ["+ mixup + KD", 78.34, 5, "Adding distillation to mixup costs 0.43 points."]
    ] },
    { name: "MobileNet · ImageNet top-1 (%)", steps: [
      ["Baseline", 69.03, -1, "The paper's baseline training of MobileNet (table 3)."],
      ["Efficient", 71.90, 0, "Efficient training helps MobileNet most of all three models: +2.87 points, at 3.7 instead of 6.2 minutes per epoch."],
      ["+ cosine", 72.83, 1, "Cosine decay."],
      ["+ label smoothing", 72.93, 2, "Label smoothing, ε = 0.1."],
      ["+ distillation", 71.97, 3, "Distillation from the ResNet-152-D teacher costs almost a full point."],
      ["+ mixup (no KD)", 73.28, 3, "Mixup helps."],
      ["+ mixup + KD", 72.51, 5, "Distillation again hurts: −0.77 points."]
    ] },
    { name: "Faster R-CNN · Pascal VOC mAP (%)", steps: [
      ["ResNet-50-B", 77.54, -1, "Backbone trained the standard way (76.14% ImageNet top-1)."],
      ["ResNet-50-D", 78.30, 0, "Efficient training and the ResNet-D tweak (77.16% top-1)."],
      ["+ cosine", 79.23, 1, "Cosine decay in backbone pretraining (77.91% top-1)."],
      ["+ label smoothing", 80.71, 2, "Label smoothing in backbone pretraining (78.34% top-1): the largest detection gain of all."],
      ["+ distillation", 80.96, 3, "Distillation without mixup (78.67% top-1)."],
      ["+ mixup (no KD)", 81.10, 3, "Mixup without distillation (79.16% top-1)."],
      ["+ mixup + KD", 81.33, 5, "Both (79.29% top-1). Every ImageNet gain carried over to detection."]
    ] },
    { name: "FCN · ADE20K mIoU (%)", steps: [
      ["ResNet-50-B", 37.05, -1, "Backbone trained the standard way (76.14% ImageNet top-1)."],
      ["ResNet-50-D", 38.88, 0, "Efficient training and the ResNet-D tweak."],
      ["+ cosine", 39.33, 1, "Cosine decay: the best segmentation backbone of the whole table."],
      ["+ label smoothing", 38.75, 2, "Label smoothing lowers mIoU even though ImageNet top-1 rises to 78.34%."],
      ["+ distillation", 38.90, 3, "Distillation without mixup: still below the cosine model."],
      ["+ mixup (no KD)", 37.99, 3, "Mixup without distillation: 79.16% top-1, yet the second-worst mIoU after the plain baseline."],
      ["+ mixup + KD", 38.40, 5, "The most accurate ImageNet model (79.29%) is 0.93 mIoU behind the cosine model. The authors suggest soft targets blur pixel-level information."]
    ] }
  ];
  let m = 0, sel = 4;
  function render() {
    const D = M[m].steps; if (sel >= D.length) sel = D.length - 1;
    const svg = $("#svgLadder"); svg.innerHTML = "";
    const vals = D.map(d => d[1]);
    const lo = Math.floor(Math.min(...vals) - 0.6), hi = Math.ceil(Math.max(...vals) + 0.4);
    const x0 = 128, x1 = 352, rowH = 30, y0 = 24, X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    const yEnd = y0 + D.length * rowH;
    for (let v = lo; v <= hi; v++) {
      svgEl("line", { x1: X(v), y1: y0 - 6, x2: X(v), y2: yEnd, stroke: css("--line"), "stroke-width": v === lo ? 1.2 : 0.6 }, svg);
      txt(svg, { x: X(v), y: y0 - 10, "text-anchor": "middle" }, String(v));
    }
    D.forEach(([lab, v, par], i) => {
      const y = y0 + i * rowH + 5, h = rowH - 10;
      const down = par >= 0 && v < D[par][1];
      const g = svgEl("g", { class: "il-bar", tabindex: 0, role: "button", "aria-label": `${lab}: ${v.toFixed(2)}` }, svg);
      svgEl("rect", { x: x0 - 124, y: y - 3, width: x1 - x0 + 168, height: h + 6, fill: "none", "pointer-events": "all" }, g);
      svgEl("rect", { x: x0, y, width: Math.max(1, X(v) - x0), height: h, rx: 3, fill: down ? css("--bad") : (par < 0 ? css("--muted") : css("--accent")), "fill-opacity": i === sel ? 1 : 0.65, stroke: i === sel ? css("--ink") : "none", "stroke-width": 1.5 }, g);
      txt(g, { x: x0 - 8, y: y + h / 2 + 4, "text-anchor": "end", class: i === sel ? "il-v" : "" }, lab);
      txt(g, { x: X(v) + 5, y: y + h / 2 + 4, class: "il-v" }, v.toFixed(2));
      const pick = () => { sel = i; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    txt(svg, { x: 4, y: yEnd + 22 }, `axis starts at ${lo}, not 0`);
    [["gain", css("--accent")], ["loss vs parent", css("--bad")]].forEach(([lab, c], k) => {
      svgEl("rect", { x: 186 + k * 76, y: yEnd + 12, width: 11, height: 11, rx: 2, fill: c }, svg);
      txt(svg, { x: 201 + k * 76, y: yEnd + 22 }, lab);
    });
    svg.setAttribute("viewBox", `0 0 400 ${yEnd + 32}`);
    const [lab, v, par, note] = D[sel];
    const parTxt = par < 0 ? "starting point" : `${sgn(v - D[par][1], 2)} vs “${D[par][0]}”`;
    $("#ldRes").innerHTML = resCells([
      ["Step", lab, M[m].name],
      ["Value", v.toFixed(2), `${parTxt} · ${sgn(v - D[0][1], 2)} vs first row`],
      ["What changed", "", note]
    ]).replace('<span class="v"></span>', "");
  }
  function init() { segInit("ldM", m, v => { m = v; render(); }); render(); }
  return { init, render };
})();

/* ================= distillation temperature explorer ================= */
const KD = (function () {
  const HUSKY = ["husky", "malamute", "wolf", "fox", "cat", "car"];
  const P = [
    { cls: HUSKY, v: [9, 7, 5, 2, 0, -4], z: [4, 1, 3, 1.5, 0.5, 0.5], pair: [2, 5], what: "a husky photo" },
    { cls: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], v: [-12, -10, 12, -1.8, -11, -13, -12, -8.7, -9, -12], z: [-1, -1, 4, 0, -1, -2, -1, 1, -1, -2], pair: [3, 7], what: "a handwritten 2" },
    { cls: HUSKY, v: [4, 0.15, 0.1, 0.05, 0, 0], z: [4, 1, 3, 1.5, 0.5, 0.5], pair: [2, 5], what: "a husky photo, teacher trained with label smoothing" }
  ];
  let pre = 0;
  const softT = (a, T) => { const m = Math.max(...a); const e = a.map(x => Math.exp((x - m) / T)); const s = e.reduce((p, c) => p + c, 0); return e.map(x => x / s); };
  const zmean = a => { const m = a.reduce((p, c) => p + c, 0) / a.length; return a.map(x => x - m); };
  const norm = a => Math.sqrt(a.reduce((p, c) => p + c * c, 0));
  function grads(z, v, T) {
    const q = softT(z, T), p = softT(v, T), N = z.length, zz = zmean(z), vv = zmean(v);
    const g = q.map((qi, i) => (qi - p[i]) / T);
    const ap = zz.map((zi, i) => (zi - vv[i]) / (N * T * T));
    return { q, p, g, ap };
  }
  function render() {
    const S = P[pre], T = +$("#kdT").value, scale = $("#kdS").checked;
    $("#kdTOut").textContent = T.toFixed(1);
    const { q, p, g, ap } = grads(S.z, S.v, T), K = S.cls.length;
    const ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted");
    /* --- panel 1: soft targets and student outputs --- */
    let svg = $("#kdBars"); svg.innerHTML = "";
    const L = 36, R = 332, Tp = 26, B = 206, bw = (R - L) / K, Y = v => B - v * (B - Tp);
    [0, 0.25, 0.5, 0.75, 1].forEach(t => {
      svgEl("line", { x1: L, y1: Y(t), x2: R, y2: Y(t), stroke: line, "stroke-width": t === 0 ? 1 : 0.5 }, svg);
      txt(svg, { x: L - 5, y: Y(t) + 4, "text-anchor": "end" }, t.toFixed(2));
    });
    S.cls.forEach((c, i) => {
      const x = L + i * bw;
      svgEl("rect", { x: x + bw * 0.12, y: Y(p[i]), width: bw * 0.42, height: B - Y(p[i]), fill: acc, rx: 2 }, svg);
      svgEl("rect", { x: x + bw * 0.5, y: Y(q[i]), width: bw * 0.38, height: B - Y(q[i]), fill: "none", stroke: hot, "stroke-width": 1.6, rx: 2 }, svg);
      const t = txt(svg, { x: x + bw / 2, y: B + 14, "text-anchor": "middle" }, c);
      if (i === S.pair[0] || i === S.pair[1]) t.setAttribute("class", "il-v");
    });
    txt(svg, { x: L, y: 14, class: "ks-t" }, `softmax(·/T) at T = ${T.toFixed(1)}`);
    svgEl("rect", { x: L, y: B + 26, width: 10, height: 10, fill: acc, rx: 2 }, svg); txt(svg, { x: L + 14, y: B + 35 }, "teacher p (target)");
    svgEl("rect", { x: L + 150, y: B + 26, width: 10, height: 10, fill: "none", stroke: hot, "stroke-width": 1.6, rx: 2 }, svg); txt(svg, { x: L + 164, y: B + 35 }, "student q");
    /* --- panel 2: gradient on each student logit --- */
    svg = $("#kdGrad"); svg.innerHTML = "";
    const f = scale ? T * T : 1, gg = g.map(x => x * f);
    const gref = Math.max(...grads(S.z, S.v, 1).g.map(Math.abs)) * 1.15;
    const gmax = Math.max(gref, ...gg.map(Math.abs) .map(x => x * 1.05));
    const mid = (Tp + B) / 2, GY = v => mid - v / gmax * (B - Tp) / 2;
    svgEl("line", { x1: L, y1: mid, x2: R, y2: mid, stroke: ink, "stroke-width": 0.8 }, svg);
    [-1, -0.5, 0.5, 1].forEach(t => {
      svgEl("line", { x1: L, y1: GY(t * gmax), x2: R, y2: GY(t * gmax), stroke: line, "stroke-width": 0.5 }, svg);
      txt(svg, { x: L - 5, y: GY(t * gmax) + 4, "text-anchor": "end" }, (t * gmax).toFixed(2));
    });
    txt(svg, { x: L - 5, y: mid + 4, "text-anchor": "end" }, "0");
    S.cls.forEach((c, i) => {
      const x = L + i * bw, y1 = GY(gg[i]);
      svgEl("rect", { x: x + bw * 0.2, y: Math.min(y1, mid), width: bw * 0.6, height: Math.max(0.8, Math.abs(y1 - mid)), fill: gg[i] > 0 ? css("--bad") : css("--good"), "fill-opacity": 0.85, rx: 2 }, svg);
      txt(svg, { x: x + bw / 2, y: B + 14, "text-anchor": "middle" }, c);
    });
    txt(svg, { x: L, y: 14, class: "ks-t" }, scale ? "T² · ∂L/∂z = T(q − p)" : "∂L/∂z = (q − p)/T");
    svgEl("rect", { x: L, y: B + 26, width: 10, height: 10, fill: css("--good"), rx: 2 }, svg); txt(svg, { x: L + 14, y: B + 35 }, "push logit up");
    svgEl("rect", { x: L + 150, y: B + 26, width: 10, height: 10, fill: css("--bad"), rx: 2 }, svg); txt(svg, { x: L + 164, y: B + 35 }, "push logit down");
    /* --- panel 3: gradient size against T --- */
    svg = $("#kdCurve"); svg.innerHTML = "";
    const tl = 0.5, th = 30, CX = t => L + 8 + (Math.log(t) - Math.log(tl)) / (Math.log(th) - Math.log(tl)) * (R - L - 8);
    const Ts = []; for (let k = 0; k <= 80; k++) Ts.push(tl * Math.pow(th / tl, k / 80));
    const raw = Ts.map(t => norm(grads(S.z, S.v, t).g)), sc = raw.map((x, k) => x * Ts[k] * Ts[k]), apx = Ts.map(t => norm(grads(S.z, S.v, t).ap));
    const all = raw.concat(sc).filter(x => x > 0), ymin = Math.max(1e-5, Math.min(...all)), ymax = Math.max(...all);
    const lo = Math.floor(Math.log10(ymin)), hi = Math.ceil(Math.log10(ymax));
    const CY = v => B - (Math.log10(Math.max(v, Math.pow(10, lo))) - lo) / (hi - lo) * (B - Tp);
    for (let e = lo; e <= hi; e++) {
      svgEl("line", { x1: L + 8, y1: CY(Math.pow(10, e)), x2: R, y2: CY(Math.pow(10, e)), stroke: line, "stroke-width": 0.5 }, svg);
      txt(svg, { x: L + 4, y: CY(Math.pow(10, e)) + 4, "text-anchor": "end" }, e === 0 ? "1" : "1e" + e);
    }
    [0.5, 1, 2, 5, 10, 20].forEach(t => txt(svg, { x: CX(t), y: B + 14, "text-anchor": "middle" }, String(t)));
    txt(svg, { x: R, y: B + 28, "text-anchor": "end" }, "temperature T (log scale) →");
    /* draw ys against Ts, only where T >= from */
    const path = (ys, c, dash, w, from) => {
      let d = "";
      ys.forEach((y, k) => { if (Ts[k] < (from || 0)) return; d += (d ? "L" : "M") + CX(Ts[k]).toFixed(1) + " " + CY(y).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: c, "stroke-width": w || 2, "stroke-dasharray": dash || "" }, svg);
    };
    path(apx, mut, "4 3", 1.5, 1); /* the high-T approximation means nothing below T = 1 */
    path(raw, acc); path(sc, hot);
    svgEl("line", { x1: CX(T), y1: Tp, x2: CX(T), y2: B, stroke: ink, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
    const nr = norm(g);
    svgEl("circle", { cx: CX(T), cy: CY(nr), r: 4, fill: acc }, svg);
    svgEl("circle", { cx: CX(T), cy: CY(nr * T * T), r: 4, fill: hot }, svg);
    txt(svg, { x: L, y: 14, class: "ks-t" }, "gradient size ‖∂L/∂z‖ against T");
    const lg = [["raw", acc, ""], ["× T²", hot, ""], ["(z − v)/(N T²)", mut, "4 3"]];
    lg.forEach(([s, c, d], k) => { const x = L + k * 84; svgEl("line", { x1: x, y1: B + 40, x2: x + 16, y2: B + 40, stroke: c, "stroke-width": 2, "stroke-dasharray": d }, svg); txt(svg, { x: x + 20, y: B + 44 }, s); });
    /* --- readouts --- */
    const H = -p.reduce((s, x) => s + (x > 0 ? x * Math.log2(x) : 0), 0);
    const ia = S.pair[0], ib = S.pair[1], top = p.indexOf(Math.max(...p));
    const err = norm(g.map((x, i) => x - ap[i])) / nr;
    const ratio = p[ia] / p[ib];
    $("#kdRes").innerHTML = resCells([
      ["Teacher's top class", `${(100 * p[top]).toFixed(1)}%`, `“${S.cls[top]}” · ${(100 * (1 - p[top])).toFixed(1)}% spread over the other ${K - 1}`],
      ["Entropy of the target", `${H.toFixed(2)} bits`, `maximum for ${K} classes: ${Math.log2(K).toFixed(2)} bits`],
      [`${S.cls[ia]} : ${S.cls[ib]}`, ratio >= 100 ? Math.round(ratio).toLocaleString("en-US") + " : 1" : ratio.toFixed(2) + " : 1", "ratio of the teacher's two probabilities"],
      ["Gradient size", nr.toExponential(2), `× T² = ${(nr * T * T).toFixed(3)}`],
      ["Logit-matching approximation", `${(100 * err).toFixed(0)}% off`, "relative error of (z − v)/(N T²)"]
    ]);
    $("#kdWhat").textContent = S.what;
  }
  function init() {
    segInit("kdP", pre, v => { pre = v; render(); });
    $("#kdT").addEventListener("input", render); $("#kdS").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= imbalance lab ================= */
const Imb = (function () {
  const N0 = 800, T0 = 4000;
  const NAMES = ["Plain cross-entropy", "Inverse-frequency weights", "Effective-number weights", "Focal loss", "Post-hoc logit adjustment", "Logit-adjusted loss"];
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
  const effN = (beta, n) => (1 - Math.pow(beta, n)) / (1 - beta);
  /* class weights [w0, w1] for a training mode */
  function weights(mode, n0, n1, beta) {
    if (mode === 1) return [(n0 + n1) / (2 * n0), (n0 + n1) / (2 * n1)];
    if (mode === 2) { const a0 = 1 / effN(beta, n0), a1 = 1 / effN(beta, n1), s = a0 + a1; return [2 * a0 / s, 2 * a1 / s]; }
    return [1, 1];
  }
  /* train logistic regression z = w·x + b with full-batch Adam; mode 5 adds log(n1/n0) to z during training only */
  function train(P, mode, gam, beta) {
    let n1 = 0; P.forEach(p => { n1 += p[2]; }); const n0 = P.length - n1;
    const [w0, w1] = weights(mode, n0, n1, beta), off = mode === 5 ? Math.log(n1 / n0) : 0;
    const W = [0, 0, 0], m = [0, 0, 0], v = [0, 0, 0];
    for (let it = 1; it <= 1500; it++) {
      const G = [0, 0, 0]; let S = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], y = p[2];
        const z = W[0] * p[0] + W[1] * p[1] + W[2] + off, pr = 1 / (1 + Math.exp(-z)), wt = y ? w1 : w0;
        let d;
        if (mode === 3) { const pt = y ? pr : 1 - pr, s = y ? 1 : -1; d = s * Math.pow(1 - pt, gam) * (gam * pt * Math.log(Math.max(pt, 1e-12)) - (1 - pt)); }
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
  function model(ratio, mode, gam, beta) {
    const tm = mode === 4 ? 0 : mode;
    const key = `${ratio}|${tm}|${tm === 3 ? gam : 0}|${tm === 2 ? beta : 0}`;
    if (!cache.has(key)) {
      const n1 = Math.max(8, Math.round(N0 / ratio));
      cache.set(key, train(TR0.concat(TR1all.slice(0, n1)), tm, gam, beta));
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
  let mode = 0, beta = 0.999;
  function render() {
    const rv = +$("#imR").value, ratio = ratioOf(rv), gam = +$("#imG").value, thr = +$("#imT").value;
    $("#imROut").textContent = `1 : ${ratio}`; $("#imGOut").textContent = gam.toFixed(1); $("#imTOut").textContent = thr.toFixed(2);
    $("#imG").disabled = mode !== 3;
    $$b().forEach(b => { b.disabled = mode !== 2; });
    const n1 = Math.max(8, Math.round(N0 / ratio)), t1 = Math.max(20, Math.round(T0 / ratio));
    const TEST = TE0.concat(TE1all.slice(0, t1));
    const W = model(ratio, mode, gam, beta), shift = mode === 4 ? Math.log(N0 / n1) : 0;
    const Wp = model(ratio, 0, 0, beta);
    const R = metrics(W, shift, thr, TEST), Rp = metrics(Wp, 0, 0.5, TEST);
    /* scatter */
    const svg = $("#svgImb"); svg.innerHTML = "";
    const X0 = 30, X1 = 322, Y0 = 8, Y1 = 270, xa = -3.5, xb = 5, ya = -3.5, yb = 4.5;
    const SX = x => X0 + (x - xa) / (xb - xa) * (X1 - X0), SY = y => Y1 - (y - ya) / (yb - ya) * (Y1 - Y0);
    const tz = Math.log(thr / (1 - thr));
    /* predicted-minority half-plane clipped to the plot box */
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
    txt(svg, { x: X0, y: 292 }, `● majority ${N0}`).setAttribute("fill", css("--accent"));
    txt(svg, { x: X0 + 125, y: 292 }, `● minority ${n1}`).setAttribute("fill", css("--hot"));
    txt(svg, { x: X0, y: 310 }, "shaded: predicted minority · dashed: plain CE at 0.5");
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
    txt(pr, { x: A0, y: 292 }, "● current model at threshold").setAttribute("fill", css("--ink"));
    txt(pr, { x: A0, y: 310 }, "○ plain CE at threshold 0.5");
    const [w0, w1] = weights(mode === 4 ? 0 : mode, N0, n1, beta);
    const how = mode === 1 || mode === 2 ? `w₁/w₀ = ${(w1 / w0).toFixed(1)}` : mode === 4 ? `logit + ${Math.log(N0 / n1).toFixed(2)} after training` : mode === 5 ? `logit ${Math.log(n1 / N0).toFixed(2)} during training only` : mode === 3 ? `γ = ${gam.toFixed(1)}, no α` : "no correction";
    $("#imRes").innerHTML = resCells([
      ["Method", NAMES[mode], how],
      ["Accuracy", (100 * R.acc).toFixed(1) + "%", `plain CE at 0.5: ${(100 * Rp.acc).toFixed(1)}%`],
      ["Minority recall", R.rec.toFixed(2), `${R.tp} of ${R.tp + R.fn} found`],
      ["Minority precision", R.prec.toFixed(2), `${R.fp} false alarms`],
      ["F1 (minority)", R.f1.toFixed(2), `plain CE at 0.5: ${Rp.f1.toFixed(2)}`],
      ["Balanced accuracy", R.bal.toFixed(3), "mean of the two recalls"],
      ["Average precision", R.ap.toFixed(3), "threshold-free; ranking quality"]
    ]);
  }
  const $$b = () => Array.from($("#imB").querySelectorAll("button"));
  function init() {
    segInit("imM", mode, v => { mode = v; render(); });
    segInit("imB", beta, v => { beta = v; render(); });
    ["imR", "imG", "imT"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= calibration ================= */
const Cal = (function () {
  const K = 10, N = 6000, NV = 3000;
  const U = [], Y = [], YS = [];
  (function gen() {
    const R = mulberry32(7), g = gaussFrom(R), R2 = mulberry32(8);
    const draw = (u, c, r) => { let mx = -Infinity; for (let j = 0; j < K; j++) mx = Math.max(mx, c * u[j]); let S = 0; const e = new Float64Array(K); for (let j = 0; j < K; j++) { e[j] = Math.exp(c * u[j] - mx); S += e[j]; } let x = r * S, y = 0; for (; y < K - 1; y++) { x -= e[y]; if (x < 0) break; } return y; };
    for (let i = 0; i < N; i++) {
      const c = Math.floor(R() * K), s = 1 + R() * 6, u = new Float64Array(K);
      for (let j = 0; j < K; j++) u[j] = g() * 0.8 + (j === c ? s : 0);
      U.push(u); Y.push(draw(u, 1, R())); YS.push(draw(u, 0.5, R2()));
    }
  })();
  /* a: logit multiplier (k/T); labels: Y or YS; bins: count; mass: equal-mass bins */
  function stats(a, from, to, bins, labels, mass) {
    const L = labels || Y;
    let acc = 0, nll = 0, brier = 0, csum = 0; const rows = [];
    const e = new Float64Array(K);
    for (let i = from; i < to; i++) {
      const u = U[i]; let mx = -Infinity, am = 0;
      for (let j = 0; j < K; j++) { if (u[j] > u[am]) am = j; mx = Math.max(mx, a * u[j]); }
      let S = 0; for (let j = 0; j < K; j++) { e[j] = Math.exp(a * u[j] - mx); S += e[j]; }
      const conf = e[am] / S, ok = am === L[i] ? 1 : 0;
      acc += ok; csum += conf; nll -= Math.log(e[L[i]] / S);
      if (bins) { for (let j = 0; j < K; j++) { const p = e[j] / S, t = j === L[i] ? 1 : 0; brier += (p - t) * (p - t); } rows.push([conf, ok]); }
    }
    const n = to - from;
    let B = null, ece = 0;
    if (bins) {
      B = [];
      if (mass) {
        rows.sort((x, y) => x[0] - y[0]);
        for (let b = 0; b < bins; b++) {
          const s0 = Math.floor(b * n / bins), s1 = Math.floor((b + 1) * n / bins); if (s1 <= s0) continue;
          let c = 0, a2 = 0; for (let k = s0; k < s1; k++) { c += rows[k][0]; a2 += rows[k][1]; }
          B.push({ lo: b ? (rows[s0 - 1][0] + rows[s0][0]) / 2 : 0, hi: b < bins - 1 ? (rows[s1 - 1][0] + rows[Math.min(n - 1, s1)][0]) / 2 : 1, n: s1 - s0, c, a: a2 });
        }
      } else {
        for (let b = 0; b < bins; b++) B.push({ lo: b / bins, hi: (b + 1) / bins, n: 0, c: 0, a: 0 });
        rows.forEach(([c, o]) => { const b = Math.min(bins - 1, Math.floor(c * bins)); B[b].n++; B[b].c += c; B[b].a += o; });
      }
      B.forEach(b => { if (b.n) ece += Math.abs(b.a - b.c) / n; });
    }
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
  let mass = 0, shift = 0, fitted = null;
  function render() {
    const k = +$("#caK").value, T = +$("#caT").value, bins = +$("#caB").value;
    $("#caKOut").textContent = k.toFixed(1); $("#caBOut").textContent = bins;
    $("#caTOut").textContent = T.toFixed(2) + (fitted !== null && Math.abs(fitted - T) < 0.005 ? " (fitted)" : "");
    const L = shift ? YS : Y;
    const S = stats(k / T, NV, N, bins, L, mass), S1 = stats(k, NV, N, bins, L, mass), So = stats(k / T, NV, N, bins, L, !mass);
    /* reliability diagram */
    let svg = $("#svgCal"); svg.innerHTML = "";
    const x0 = 46, x1 = 330, y0 = 26, y1 = 262, X = v => x0 + v * (x1 - x0), Yp = v => y1 - v * (y1 - y0);
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: Yp(v), x2: x1, y2: Yp(v), stroke: css("--line"), "stroke-width": v === 0 ? 1 : 0.5 }, svg);
      txt(svg, { x: x0 - 6, y: Yp(v) + 4, "text-anchor": "end" }, v.toFixed(1));
      txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, v.toFixed(1));
    });
    S.B.forEach(b => {
      if (!b.n) return;
      const acc = b.a / b.n, conf = b.c / b.n, bx = X(b.lo) + 0.5, bw = Math.max(1, X(b.hi) - X(b.lo) - 1);
      svgEl("rect", { x: bx, y: Yp(acc), width: bw, height: y1 - Yp(acc), fill: css("--accent"), "fill-opacity": 0.8 }, svg);
      const top = Math.max(acc, conf), bot = Math.min(acc, conf);
      svgEl("rect", { x: bx, y: Yp(top), width: bw, height: Yp(bot) - Yp(top), fill: css("--bad"), "fill-opacity": 0.35, stroke: css("--bad"), "stroke-width": 0.6 }, svg);
    });
    svgEl("line", { x1: X(0), y1: Yp(0), x2: X(1), y2: Yp(1), stroke: css("--ink"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 31, "text-anchor": "middle" }, "confidence (max probability)");
    txt(svg, { x: 10, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 10 ${(y0 + y1) / 2})` }, "accuracy in bin");
    txt(svg, { x: x0, y: 14, class: "ks-t" }, "Reliability diagram");
    svgEl("rect", { x: x0 + 8, y: y0 + 8, width: 10, height: 10, fill: css("--accent") }, svg); txt(svg, { x: x0 + 22, y: y0 + 17 }, "accuracy");
    svgEl("rect", { x: x0 + 8, y: y0 + 24, width: 10, height: 10, fill: css("--bad"), "fill-opacity": 0.5 }, svg); txt(svg, { x: x0 + 22, y: y0 + 33 }, "gap to confidence");
    /* histogram of confidences: always on equal-width bins of 0.05 so the shape is comparable */
    svg = $("#svgCalH"); svg.innerHTML = "";
    const H = stats(k / T, NV, N, 20, L, 0);
    const h0 = 46, h1 = 330, maxC = Math.max(...H.B.map(b => b.n / H.n), 0.05), Hy = v => y1 - v / maxC * (y1 - y0 - 40);
    svgEl("line", { x1: h0, y1: y1, x2: h1, y2: y1, stroke: css("--line") }, svg);
    H.B.forEach((b, i) => {
      if (!b.n) return;
      const bx = h0 + i / 20 * (h1 - h0) + 0.5, bw = (h1 - h0) / 20 - 1;
      svgEl("rect", { x: bx, y: Hy(b.n / H.n), width: bw, height: y1 - Hy(b.n / H.n), fill: css("--muted"), "fill-opacity": 0.55 }, svg);
    });
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => txt(svg, { x: h0 + v * (h1 - h0), y: y1 + 15, "text-anchor": "middle" }, v.toFixed(1)));
    const HX = v => h0 + v * (h1 - h0);
    svgEl("line", { x1: HX(S.acc), y1: y0 + 34, x2: HX(S.acc), y2: y1, stroke: css("--accent"), "stroke-width": 2 }, svg);
    svgEl("line", { x1: HX(S.conf), y1: y0 + 34, x2: HX(S.conf), y2: y1, stroke: css("--bad"), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
    const lab = (x, y, s, c) => { const r = x > h1 - 110; txt(svg, { x: x + (r ? -5 : 5), y, "text-anchor": r ? "end" : "start" }, s).setAttribute("fill", c); };
    lab(HX(S.acc), y0 + 14, "accuracy " + (100 * S.acc).toFixed(1) + "%", css("--accent"));
    lab(HX(S.conf), y0 + 30, "avg confidence " + (100 * S.conf).toFixed(1) + "%", css("--bad"));
    txt(svg, { x: h0, y: 14, class: "ks-t" }, "Share of predictions by confidence");
    txt(svg, { x: (h0 + h1) / 2, y: y1 + 31, "text-anchor": "middle" }, "confidence");
    const nm = mass ? "equal-mass" : "equal-width", om = mass ? "equal-width" : "equal-mass";
    $("#caRes").innerHTML = resCells([
      ["Accuracy", (100 * S.acc).toFixed(1) + "%", "unchanged by T"],
      [`ECE (${bins} ${nm})`, (100 * S.ece).toFixed(2) + "%", `at T = 1: ${(100 * S1.ece).toFixed(2)}% · ${om}: ${(100 * So.ece).toFixed(2)}%`],
      ["NLL", S.nll.toFixed(3), `at T = 1: ${S1.nll.toFixed(3)}`],
      ["Brier", S.brier.toFixed(3), `at T = 1: ${S1.brier.toFixed(3)}`],
      ["Avg confidence", (100 * S.conf).toFixed(1) + "%", S.conf > S.acc + 0.01 ? "above accuracy: overconfident" : S.conf < S.acc - 0.01 ? "below accuracy: underconfident" : "matches accuracy"]
    ]);
  }
  function init() {
    ["caK", "caT", "caB"].forEach(id => $("#" + id).addEventListener("input", render));
    segInit("caM", mass, v => { mass = v; render(); });
    segInit("caS", shift, v => { shift = v; render(); });
    $("#caFit").addEventListener("click", () => { fitted = Math.round(fitT(+$("#caK").value) * 100) / 100; $("#caT").value = fitted; render(); });
    $("#caOne").addEventListener("click", () => { $("#caT").value = 1; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Bag of Tricks (He et al., 2018)", "ResNet-50 75.87 → 79.29 top-1 with efficient training, ResNet-D, cosine, label smoothing, mixup and distillation. Soft-target tricks helped detection but lowered segmentation mIoU."],
  ["No bias decay", "Weight decay only on conv and linear weights; not on biases or BN γ, β. They have few parameters, and decaying γ just rescales a layer's output."],
  ["Distillation loss", "CE(y, softmax(z)) + T²·CE(softmax(v/T), softmax(z/T)). Teacher logits v, student logits z. Gradient on z_i: (q_i − p_i)/T."],
  ["Why T²", "Soft-target gradients shrink like 1/T² at high T. Multiplying by T² keeps the balance with the hard-label term when you change T."],
  ["High-T limit", "With zero-mean logits, (q_i − p_i)/T ≈ (z_i − v_i)/(N T²): distillation becomes matching logits (Buciluǎ 2006, Ba & Caruana 2014)."],
  ["ResNet strikes back (2021)", "Plain ResNet-50 to 80.4% top-1: 600 epochs, LAMB, BCE loss, Mixup + CutMix, RandAugment, repeated augmentation, stochastic depth. 100 seeds: 79.72 ± 0.10."],
  ["Repeat-factor sampling (LVIS)", "r_c = max(1, √(t/f_c)), t = 0.001; an image repeats max_c r_c times per epoch. Rare AP 3.2 → 13.4 on LVIS v0.5."],
  ["Effective number (Cui 2019)", "E_n = (1 − βⁿ)/(1 − β), weight ∝ 1/E_n. Never above 1/(1 − β). β = 0.999, n = 1,000 → 632."],
  ["Logit adjustment (Menon 2021)", "Balanced error's Bayes rule: argmax_y f_y(x) − log π_y. Loss version: train on f_y + log π_y, predict with f_y."],
  ["Decoupling (Kang 2020)", "Learn features with ordinary sampling, then retrain only the classifier class-balanced (cRT) or rescale its weight norms (τ-norm, LWS). ImageNet-LT few-shot 7.7 → 30.3."],
  ["ECE", "Σ (|B_m|/n)·|acc − conf| over confidence bins (Guo: 15). Depends on bins, ignores non-top classes, not a proper score; report NLL or Brier too."],
  ["Temperature scaling", "softmax(z/T), T fitted on held-out NLL (convex in 1/T). Keeps argmax. CIFAR-100 ResNet-110 ECE 16.53% → 1.26%. Breaks under shift."]
];

/* ================= questions ================= */
const QS = [
  { id: "nobias", type: "single", diff: 1,
    stem: "<p>'No bias decay' in the bag-of-tricks recipe means weight decay is applied to which parameters?</p>",
    options: [
      ["All parameters except the final classifier", "No. The classifier's weight matrix is decayed like every other conv or linear weight."],
      ["Only the weights of convolution and fully connected layers; biases and BatchNorm γ and β are not decayed", "Correct. Those few parameters do not add much capacity, and decaying γ only shrinks a layer's output scale."],
      ["Only biases", "The reverse of the rule."],
      ["Only BatchNorm parameters", "These are exactly the parameters the rule excludes."]
    ], correct: [1],
    explain: "The exclusion is now the default in most training code (timm, torchvision references). Weights that feed a BN layer are still decayed, which keeps their effective learning rate stable (lesson 3.4)." },
  { id: "seg", type: "multi", diff: 2,
    stem: "<p>In He et al.'s transfer experiments, which refinements of the ResNet-50-D backbone <i>lowered</i> FCN segmentation mIoU on ADE20K, relative to the step they were added to? Select all that apply.</p>",
    options: [
      ["Cosine learning-rate decay", "No: it raised mIoU from 38.88 to 39.33, the best value in the table."],
      ["Label smoothing", "Correct: 39.33 → 38.75, while ImageNet top-1 rose to 78.34%."],
      ["Mixup without distillation (added on top of label smoothing)", "Correct: 38.75 → 37.99."],
      ["The ResNet-D architecture with efficient training", "No: 37.05 → 38.88, a large gain."]
    ], correct: [1, 2],
    explain: "All soft-target refinements left mIoU below the cosine model, even though they made the backbone more accurate on ImageNet. The same refinements all helped Faster R-CNN on VOC. A trick's value depends on the downstream task." },
  { id: "t2", type: "numeric", diff: 1,
    stem: "<p>A distillation run uses temperature T = 20, as in the bag-of-tricks paper. By what factor is the soft-target loss multiplied so that its gradients keep their size relative to the hard-label loss?</p>",
    answer: 400, tol: 0.5, unit: "×",
    mistakes: { 20: "That is T. The soft-target gradient shrinks like 1/T², so the factor is T² = 400.", 0.0025: "That is 1/T², the factor by which the gradient shrinks. The loss is multiplied by its inverse." },
    explain: "∂L/∂z_i = (q_i − p_i)/T, and at high temperature q_i − p_i itself scales like 1/T, so the gradient scales like 1/T². Multiplying by T² = 400 undoes that (math deep-dive M1)." },
  { id: "kdratio", type: "numeric", diff: 2,
    stem: "<p>A teacher's logits on a husky photo are 6 (husky), 2 (wolf) and −1 (car). At temperature T = 4, how many times more probable does its softened output make 'wolf' than 'car'? Two decimals.</p>",
    answer: 2.12, tol: 0.01, unit: "×",
    mistakes: { 20.09: "That is e³, the ratio at T = 1. At T = 4 the logit gap of 3 is divided by 4 first: e^0.75.", 3: "That is the logit gap, not a probability ratio.", 0.75: "That is the scaled gap; the ratio is e^0.75." },
    explain: "Ratios of softmax probabilities depend only on logit differences: p_wolf/p_car = exp((2 − (−1))/4) = e^0.75 ≈ 2.12. At T = 1 it is e³ ≈ 20.1, with p_car ≈ 0.0009: too small to give the student a useful gradient. Raising T keeps the ordering and makes the small probabilities visible." },
  { id: "match", type: "single", diff: 3,
    stem: "<p>Student logits z, teacher logits v, N classes, both zero-mean. What does the gradient of the soft-target cross-entropy with respect to z_i become when T is much larger than the logits?</p>",
    options: [
      ["(z_i − v_i)/(N T²): distillation reduces to matching logits with a squared error", "Correct. Expanding e^{x/T} ≈ 1 + x/T gives q_i − p_i ≈ (z_i − v_i)/(N T)."],
      ["(q_i − p_i)·T: the gradient grows with temperature", "It shrinks; the T² factor in the loss exists because of that."],
      ["Zero: at high temperature all outputs are uniform, so nothing is learned", "The outputs approach uniform, but their small differences carry the logit differences, scaled by 1/(NT)."],
      ["sign(z_i − v_i)/T, like an L1 penalty on logits", "The first-order expansion is linear in z_i − v_i, so the implied loss is quadratic, not L1."]
    ], correct: [0],
    explain: "Hinton et al. showed logit matching (Buciluǎ et al. 2006, Ba &amp; Caruana 2014) is the high-temperature limit of distillation. At moderate T, very negative teacher logits, which are poorly constrained, get less weight; that is one argument for intermediate temperatures." },
  { id: "rsb", type: "single", diff: 2,
    stem: "<p>'ResNet strikes back' trains ResNet-50 with binary cross-entropy (one sigmoid per class) instead of softmax cross-entropy. What was the stated reason?</p>",
    options: [
      ["BCE is cheaper to compute for 1,000 classes", "The cost of the loss is negligible either way."],
      ["With Mixup and CutMix an image contains two classes; BCE lets both be fully 'present' (target 1 each) instead of forcing their probabilities to share a total of 1", "Correct. The authors treat mixed images as multi-label and found it slightly better than CE."],
      ["Softmax cannot be combined with label smoothing", "It can; lesson 3.2 does exactly that."],
      ["BCE makes the network better calibrated, which raises top-1", "Calibration does not change the argmax, and the paper's reason concerns mixed images."]
    ], correct: [1],
    explain: "In the paper's A2 ablation (one seed each), the best BCE setting reached 79.85% top-1 and the best CE setting 79.31%. The authors are careful: they do not conclude BCE is better than CE in general, only with their targets. They also found SGD with BCE hard to make converge, one reason for using LAMB." },
  { id: "prec", type: "numeric", diff: 1,
    stem: "<p>An inspection model screens 10,000 parts containing 50 real defects. It flags 200 parts, 40 of which are real defects. What is its precision? Two decimals.</p>",
    answer: 0.2, tol: 0.005, unit: "",
    mistakes: { 0.8: "That is recall: 40 of 50 defects found. Precision is 40 of 200 flags.", 0.983: "That is accuracy, which the 9,950 good parts dominate." },
    explain: "Precision = TP/(TP + FP) = 40/200 = 0.20. Recall = 40/50 = 0.80. Accuracy = (40 + 9,790)/10,000 = 98.3%, which looks excellent and says little." },
  { id: "rfs", type: "numeric", diff: 1,
    stem: "<p>LVIS repeat-factor sampling uses r_c = max(1, √(t/f_c)) with t = 0.001. A category appears in 0.01% of training images (f_c = 0.0001). How many times per epoch is an image containing it repeated, if this is its rarest category? Two decimals.</p>",
    answer: 3.16, tol: 0.01, unit: "×",
    mistakes: { 10: "That is t/f_c without the square root. The square root softens the oversampling.", 1: "That would be true for a category in 0.1% of images or more." },
    explain: "√(0.001/0.0001) = √10 ≈ 3.16. The image's factor is the maximum over the categories it contains, so a common-object image that also holds one rare object gets repeated too." },
  { id: "effn", type: "numeric", diff: 3,
    stem: "<p>With the class-balanced loss of Cui et al. and β = 0.999, what is the effective number of samples for a class with n = 1,000 images? Round to the nearest integer.</p>",
    answer: 632, tol: 2, unit: "",
    mistakes: { 1000: "That is n itself, the limit β → 1. With β = 0.999, E = (1 − 0.999¹⁰⁰⁰)/0.001.", 368: "That is 1,000 × 0.999¹⁰⁰⁰ ≈ 1,000·e⁻¹; you need 1,000 × (1 − 0.999¹⁰⁰⁰)." },
    explain: "0.999¹⁰⁰⁰ ≈ e⁻¹ ≈ 0.368, so E = (1 − 0.368)/0.001 ≈ 632. The class's weight is proportional to 1/632 instead of 1/1,000, and no class can count for more than 1/(1 − β) = 1,000." },
  { id: "la", type: "single", diff: 3,
    stem: "<p>A model trained with plain cross-entropy on long-tailed data with class priors π_y is evaluated by balanced accuracy (mean per-class recall). What is the post-hoc logit adjustment of Menon et al., and why?</p>",
    options: [
      ["Predict argmax_y (f_y(x) + log π_y), to trust frequent classes more", "Adding the log prior favours common classes even more; the logits already contain the prior."],
      ["Predict argmax_y (f_y(x) − τ log π_y); with τ = 1 this is the Bayes-optimal rule for balanced error, because it ranks classes by p(x | y) instead of p(y | x)", "Correct (math deep-dive M3)."],
      ["Divide every logit by its class frequency", "Dividing logits is not the same as subtracting log priors, and it can change the order arbitrarily."],
      ["Retrain the classifier with class-balanced sampling", "That is decoupled classifier retraining (Kang et al.), a different method that needs another training run."]
    ], correct: [1],
    explain: "Balanced error weights every class equally, which is the error under a uniform test prior. Bayes' rule then says: divide the posterior by the training prior. The loss version trains with f_y + τ log π_y and predicts with f_y alone; on CIFAR-100-LT it reached 56.11% balanced error against 61.64% for plain training." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>The goal is class-balanced sampling. Training accuracy quickly reaches 100% on what seems to be a tiny set of images. What is wrong?</p><pre><code>counts = np.bincount(labels)            # labels: one entry per image\nclass_w = 1.0 / counts                  # one weight per class\nsampler = WeightedRandomSampler(weights=class_w,\n                                num_samples=len(labels))\nloader = DataLoader(ds, batch_size=64, sampler=sampler)</code></pre>",
    options: [
      ["WeightedRandomSampler needs replacement=False.", "With replacement=False, minority images cannot be repeated, which defeats balancing."],
      ["The sampler needs one weight per sample, not per class: with K weights it only ever draws indices 0…K−1, so training sees the first K images over and over. Use class_w[labels].", "Correct."],
      ["The weights must sum to 1.", "WeightedRandomSampler normalizes them itself."],
      ["num_samples must equal the number of classes.", "num_samples sets the number of draws per epoch; len(labels) is the usual choice."]
    ], correct: [1],
    explain: "weights = class_w[labels] gives each image the weight of its class, so every class is drawn about equally often. With many tiny classes, consider square-root sampling or repeat-factor sampling instead, to limit memorization of the rarest images." },
  { id: "ece", type: "numeric", diff: 2,
    stem: "<p>1,000 predictions fall into two confidence bins. Bin A: 600 predictions, mean confidence 0.90, accuracy 0.80. Bin B: 400 predictions, mean confidence 0.60, accuracy 0.65. What is the ECE?</p>",
    answer: 0.08, tol: 0.002, unit: "",
    mistakes: { 0.075: "That is the unweighted mean of the gaps. ECE weights each bin by its share of predictions.", 0.04: "Signed gaps cancel (0.06 − 0.02). ECE uses absolute gaps." },
    explain: "0.6 × |0.80 − 0.90| + 0.4 × |0.65 − 0.60| = 0.06 + 0.02 = 0.08. Note that bin B is underconfident and bin A overconfident: one temperature cannot fix both, since it moves all confidences the same way." },
  { id: "ts", type: "multi", diff: 3,
    stem: "<p>Which statements about temperature scaling are true? Select all that apply.</p>",
    options: [
      ["It does not change the predicted class or the accuracy.", "Correct: dividing all logits by T &gt; 0 preserves their order."],
      ["Its validation NLL is convex in 1/T, so the fit has a single optimum.", "Correct: the second derivative is the variance of the logits under the model's own distribution (M4)."],
      ["For an overconfident network, the fitted T is greater than 1.", "Correct: T &gt; 1 softens the probabilities."],
      ["A temperature fitted on clean validation data keeps the model calibrated under corruption or other shift.", "No: Ovadia et al. (2019) found calibration degrades with shift for every method, temperature scaling included."],
      ["It can fix a model that is overconfident on one class and underconfident on another.", "No: one shared T moves every class the same way. Vector or classwise methods are needed."]
    ], correct: [0, 1, 2],
    explain: "Its simplicity is both why it is robust (one parameter, convex objective, a few thousand validation images suffice) and why it cannot fix everything." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first public version).</p>",
    items: ["Platt scaling", "Distilling the knowledge in a neural network (Hinton et al.)", "Guo et al.: calibration of modern networks", "Bag of Tricks for image classification", "Logit adjustment for long-tail learning", "ResNet strikes back"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "1999 → 2015 → 2017 → 2018 → 2020 (ICLR 2021) → 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "defect", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your defect classifier reports 99.6% validation accuracy, but the production team says it misses most defects. Defects are about 0.5% of parts. What happened and what do you do?",
    model: `<p><b>Diagnosis:</b> with 0.5% prevalence, predicting "good" for everything gives 99.5% accuracy. 99.6% means the model barely beats that. Accuracy was the wrong metric, and the default 0.5 threshold is set for the training prior.</p>
<ul>
<li><b>Measure properly:</b> confusion matrix, defect recall and precision, PR curve and average precision on a validation set with the production prevalence; check per defect type.</li>
<li><b>Move the operating point:</b> choose the threshold for the recall the business needs (for example 95%), report precision there. This alone may solve most of the problem if the ranking (AP) is decent.</li>
<li><b>If ranking is poor:</b> improve learning of the rare class: class-balanced or square-root sampling, loss weights (effective number), focal loss, strong augmentation of defects, more defect data (targeted collection, synthetic defects, active learning on uncertain parts), higher resolution if defects are small.</li>
<li><b>Check the data:</b> label noise on defects, defects visible only at full resolution but lost by resizing, leakage between train and validation (the same part photographed twice).</li>
<li><b>If defects are too rare or too varied:</b> anomaly detection trained on good parts, combined with the classifier.</li>
<li><b>Production:</b> monitor the alarm rate and sample flagged and unflagged parts for review; re-pick the threshold when prevalence changes.</li>
</ul>`,
    must: ["Recognizes the accuracy baseline (99.5% for 'always good')", "Uses recall, precision, PR curve / AP", "Picks the threshold for a target recall"],
    nice: ["Imbalance remedies when the ranking is poor", "Data checks (resolution, leakage, label noise)"],
    senior: ["Anomaly-detection fallback, cost-based operating point and production monitoring"],
    flags: ["Only adds class weights without measuring", "Reports ROC-AUC as proof of success"],
    follow: ["How would you pick the threshold if a miss costs 100× a false alarm?", "Why can ROC-AUC look good here?", "How would you collect more defect examples efficiently?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive how a classifier's posterior should be corrected when the class prior changes between training and deployment, and show what this means for a binary classifier's threshold.",
    model: `<p><b>Assumption (label shift):</b> \\(p(x \\mid y)\\) is the same in training and deployment; only the prior changes from \\(\\pi\\) to \\(\\pi'\\).</p>
<p><b>Derivation:</b> by Bayes, \\(p(y \\mid x) = p(x \\mid y)\\pi_y / p(x)\\). So \\(p(x \\mid y) \\propto p(y \\mid x)/\\pi_y\\) as a function of y, and</p>
<p>\\[ p'(y \\mid x) = \\frac{p(y \\mid x)\\, \\pi'_y / \\pi_y}{\\sum_k p(k \\mid x)\\, \\pi'_k / \\pi_k}. \\]</p>
<p>In logits: \\(f'_y = f_y + \\log \\pi'_y - \\log \\pi_y\\) (softmax absorbs the normalizer).</p>
<p><b>Binary case:</b> the log-odds shift by \\(\\log\\frac{\\pi'_1/\\pi'_0}{\\pi_1/\\pi_0}\\). Example: trained on balanced data, deployed at 1% prevalence: the log-odds drop by \\(\\log 99 \\approx 4.6\\); equivalently, the original probability must exceed 0.99 before the corrected one exceeds 0.5.</p>
<p><b>Balanced error</b> corresponds to a uniform \\(\\pi'\\): subtract \\(\\log \\pi_y\\) (logit adjustment). <b>Cost-sensitive decisions</b> add the cost ratio: predict positive when \\(p'(1 \\mid x)/p'(0 \\mid x) \\gt c_{FP}/c_{FN}\\).</p>
<p><b>Caveats:</b> it needs the model to be calibrated under the training prior (fit a temperature first); the deployment prior must be known or estimated (for example with EM on unlabeled deployment predictions, Saerens et al. 2002); it fails if \\(p(x \\mid y)\\) also changes.</p>`,
    must: ["Bayes' rule with the label-shift assumption", "Ratio π′/π correction, in logit form", "Binary threshold equivalence"],
    nice: ["A numerical example", "Balanced error → logit adjustment"],
    senior: ["Needs calibration first, and an estimate of the new prior; cost-sensitive threshold"],
    flags: ["Claims retraining is the only option", "Confuses prior shift with covariate shift"],
    follow: ["How would you estimate the deployment prior without labels?", "How do class weights relate to this?", "What if the classifier is not calibrated?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare resampling, loss reweighting, focal loss, logit adjustment, decoupled classifier retraining and threshold tuning for an imbalanced image classification problem. When would you use each?",
    model: `<ul>
<li><b>Threshold tuning / post-hoc logit adjustment:</b> no retraining; fixes the decision rule for the target prior or metric. First thing to try; often enough when the model ranks well (good AP). Needs a validation set with the relevant prevalence.</li>
<li><b>Resampling (class-balanced, square-root, LVIS repeat-factor):</b> rare classes appear more often; more gradient signal for their features. Risk: memorizing repeated rare images; pair with strong augmentation. Repeat-factor sampling is the standard for long-tailed detection.</li>
<li><b>Loss reweighting:</b> the same expected gradient as oversampling, without repeated images, but noisier steps when weights are large; inverse frequency over-corrects, the effective number of samples softens it. On separable training data it changes little, because zero-loss solutions stay optimal.</li>
<li><b>Focal loss:</b> reweights by difficulty, not class: it removes the flood of easy examples, which matters with extreme imbalance among many candidates (dense detection, lesson 6.7).</li>
<li><b>Logit-adjusted loss:</b> principled for balanced error, consistent with its Bayes rule, little tuning.</li>
<li><b>Decoupled retraining (cRT, τ-norm, LWS):</b> learn features with ordinary sampling, fix only the classifier; cheap and strong on long tails.</li>
</ul>
<p><b>Common points:</b> all except threshold tuning change the predicted probabilities, so recalibrate or correct the prior if probabilities are used downstream. Evaluate with per-class metrics. Combine sensibly: instance-balanced feature learning, class-balanced classifier retraining, then thresholds for the operating point.</p>`,
    must: ["Correct mechanism of each", "Threshold / post-hoc adjustment as the cheap first step", "Focal loss = difficulty, not frequency"],
    nice: ["Memorization risk of oversampling", "Inverse-frequency over-correction and the effective number"],
    senior: ["Probability distortion and recalibration; decoupling features from the classifier"],
    flags: ["Says SMOTE on raw pixels is the standard fix", "Treats all methods as equivalent"],
    follow: ["Why does RetinaNet set α = 0.25 for the rare class?", "How would you handle 1,000 classes with a long tail?", "Why do classifier weight norms grow with class size?"] },
  { id: "kd", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why can a small student trained on a big teacher's outputs beat the same student trained on the labels? What do the temperature and the T² factor do, and when does distillation fail?",
    model: `<p><b>Soft targets carry more information.</b> A label says only "husky". The teacher's output also says the image looks more like a malamute than a wolf and much more like a wolf than a car. That similarity structure tells the student how the teacher generalizes. Hinton et al.'s MNIST student made 74 test errors with soft targets against 146 with labels, and soft targets let a speech model trained on 3% of the data reach 57.0% frame accuracy, against 44.5% with hard labels.</p>
<p><b>Temperature.</b> At T = 1 a confident teacher puts almost all mass on one class, so the informative ratios sit in probabilities like 10⁻⁶ that barely affect the loss. Dividing logits by T keeps the order and exposes those ratios. Too high a T brings in the very negative logits, which are noisy; intermediate values often work best.</p>
<p><b>T².</b> The gradient on a student logit is \\((q_i - p_i)/T\\), and at high T the difference itself scales like 1/T, so the gradient shrinks like 1/T². Multiplying the soft loss by T² keeps its weight relative to the label loss when T changes. In the limit it is logit matching.</p>
<p><b>When it fails:</b> a teacher trained with label smoothing (wrong classes made equal, lesson 3.2); a teacher from a different architecture family (bag of tricks: distillation hurt Inception-V3 and MobileNet); teacher and student seeing different crops; schedules too short (Beyer et al. needed thousands of epochs for 82.8% on ResNet-50).</p>`,
    must: ["Dark knowledge: wrong-class ratios carry similarity", "Temperature exposes small probabilities without changing the order", "T² compensates the 1/T² gradient scale"],
    nice: ["Hinton's numbers or another concrete result", "High-T limit = logit matching"],
    senior: ["Failure modes: smoothed teacher, family mismatch, inconsistent views; students rarely match teachers closely (Stanton et al.)"],
    flags: ["Says distillation works because the teacher is 'more accurate' and nothing else", "Thinks the temperature changes which class the teacher predicts"],
    follow: ["Why might intermediate temperatures beat very high ones?", "Why should teacher and student see the same augmented image?", "Can a student outperform its teacher?"] },
  { id: "triage", code: "S", label: "System design", diff: 3,
    prompt: "A model flags chest X-rays for urgent review in five hospitals. Clinicians will act on its probability (for example 'review within an hour if risk > 20%'). How do you make the probabilities trustworthy and keep them that way?",
    model: `<p><b>Development:</b></p>
<ul>
<li>Train with whatever helps ranking (resampling, augmentation), then <b>calibrate</b> on a held-out set: temperature scaling first; check reliability diagrams, ECE with stated binning, NLL and Brier, with bootstrap confidence intervals.</li>
<li><b>Per-site prevalence:</b> condition prevalence differs between hospitals; apply prior correction with each site's prevalence, and verify calibration per site and per subgroup (age, sex, scanner, portable against fixed X-ray).</li>
<li><b>Operating points:</b> report sensitivity, specificity and expected review workload at the clinical threshold (20%), not just AUC.</li>
</ul>
<p><b>Deployment:</b></p>
<ul>
<li><b>Local calibration:</b> collect a few hundred labeled cases per site before go-live, fit a site-specific temperature or prior; validate.</li>
<li><b>Monitoring:</b> track the score distribution and flag rate (cheap, label-free drift signals), and a rolling labeled sample to track calibration and sensitivity; re-fit when it drifts (new scanner, protocol, population).</li>
<li><b>Uncertainty and deferral:</b> ensembles for uncertainty; out-of-distribution checks for wrong body parts or bad images; route those to humans.</li>
<li><b>Governance:</b> document intended use, thresholds and per-site performance; a re-fitted temperature may count as a model change under medical-device rules.</li>
</ul>`,
    must: ["Post-hoc calibration with proper evaluation", "Per-site prior and calibration", "Monitoring and recalibration over time"],
    nice: ["Subgroup calibration", "Operating-point metrics and workload"],
    senior: ["Label-free drift signals, OOD deferral, and regulatory awareness"],
    flags: ["Uses softmax outputs as probabilities without checking", "A single global ECE as the only check"],
    follow: ["How many labeled cases do you need to fit a temperature at a new site?", "What would you do if calibration differs by subgroup?", "How do ensembles help calibration under shift?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l06",
  setup() {
    Ladder.init(); KD.init(); Imb.init(); Cal.init();
    Course.onTheme(() => { Ladder.render(); KD.render(); Imb.render(); Cal.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
