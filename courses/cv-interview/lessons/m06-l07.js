/* Lesson 6.7 · Class imbalance in dense detection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const keyHTML = (items) => items.map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:2px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");
const softplus = x => x > 30 ? x : x < -30 ? Math.exp(x) : Math.log1p(Math.exp(x));
const fmtSig = (v) => v === 0 ? "0" : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : Math.abs(v) >= 0.001 ? v.toPrecision(2) : v.toExponential(1);
const pct = v => !isFinite(v) ? "–" : v >= 0.1 ? (100 * v).toFixed(0) + "%" : v >= 0.001 ? (100 * v).toFixed(1) + "%" : "<0.1%";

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

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* LAB-CORE-START */
/* Toy dense detector for the live lab. No DOM in this block: the same code runs in Node for the 5-seed measurements. */
const LabCore = (function () {
  const G = 48, S = 4, N = G * G, NTR = 16, NTE = 12, BS = 2, STEPS = 300, EVAL = 5, LR = 0.05, MOM = 0.9;
  const LOGIT01 = Math.log(0.1 / 0.9);
  const METHODS = [
    { key: "ce", name: "Cross-entropy", kind: "ce", alpha: null },
    { key: "ace", name: "α-balanced CE, α = 0.75", kind: "ce", alpha: 0.75 },
    { key: "fl", name: "Focal loss, γ = 2, α = 0.25", kind: "fl", alpha: 0.25, gamma: 2 },
    { key: "ohem", name: "OHEM (CE on the hardest anchors)", kind: "ohem", alpha: null }
  ];
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const sp = (x) => x > 0 ? x + Math.log1p(Math.exp(-x)) : Math.log1p(Math.exp(x));
  const iou = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; const I = w * h; return I / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - I); };
  const inter = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? w * h : 0; };
  const anchorBox = (i) => { const cx = i % G + 0.5, cy = Math.floor(i / G) + 0.5; return [cx - S / 2, cy - S / 2, cx + S / 2, cy + S / 2]; };

  /* One 48 × 48 image with one 4 × 4 anchor per cell, 2 to 4 objects and 3 textured "clutter" patches.
     Each anchor has two features, standing in for a frozen backbone:
     u, objectness: share of the anchor covered by objects, raised a little on clutter, plus noise;
     v, fit: how well the anchor lines up with its best object (from the IoU), plus noise; on background
     it is pure noise, centred higher on clutter (texture looks a bit like an object's edges). */
  function makeImage(seed) {
    const u = rngU(seed), g = gauss(rngU(seed * 7 + 3)), objs = [], clut = [];
    const n = 2 + Math.floor(u() * 3);
    for (let t = 0; objs.length < n && t < 200; t++) {
      const w = 3.2 + u() * 2, h = 3.2 + u() * 2, x = 1 + u() * (G - 2 - w), y = 1 + u() * (G - 2 - h), b = [x, y, x + w, y + h];
      if (objs.some(o => !(b[0] > o[2] + 2 || b[2] < o[0] - 2 || b[1] > o[3] + 2 || b[3] < o[1] - 2))) continue;
      objs.push(b);
    }
    for (let k = 0; k < 3; k++) { const w = 6 + u() * 8, h = 6 + u() * 8, x = u() * (G - w), y = u() * (G - h); clut.push([x, y, x + w, y + h]); }
    const X = new Float64Array(2 * N), y = new Int8Array(N), q = new Float64Array(N);
    let npos = 0;
    for (let i = 0; i < N; i++) {
      const a = anchorBox(i);
      let best = 0, cov = 0;
      for (const o of objs) { best = Math.max(best, iou(a, o)); cov += inter(a, o) / (S * S); }
      q[i] = best; y[i] = best >= 0.5 ? 1 : best < 0.4 ? 0 : -1; if (y[i] === 1) npos++;
      const cx = i % G + 0.5, cy = Math.floor(i / G) + 0.5;
      const inC = best === 0 && clut.some(c => cx > c[0] && cx < c[2] && cy > c[1] && cy < c[3]);
      X[2 * i] = 2.5 * cov - 1 + (inC ? 0.7 : 0) + 0.6 * g();
      X[2 * i + 1] = best > 0 ? 4 * (best - 0.35) + 0.6 * g() : (inC ? 1.2 : 0) + 0.8 * g();
    }
    return { X, y, q, objs, clut, npos };
  }
  function makeData(seed) {
    const tr = [], te = [];
    for (let i = 0; i < NTR; i++) tr.push(makeImage(seed * 1000 + i + 1));
    for (let i = 0; i < NTE; i++) te.push(makeImage(seed * 1000 + 500 + i));
    return { tr, te };
  }
  /* loss and its derivative with respect to the logit z, for one anchor with label y */
  function lossGrad(kind, alpha, gamma, z, y) {
    const ce = y ? sp(-z) : sp(z), p = sig(z), pt = y ? p : 1 - p;
    const at = alpha == null ? 1 : (y ? alpha : 1 - alpha);
    if (kind === "fl") {
      const m = Math.pow(1 - pt, gamma), d = m * (gamma * pt * Math.log(Math.max(pt, 1e-300)) + pt - 1);
      return [at * m * ce, at * (y ? d : -d)];
    }
    return [at * ce, at * (p - y)];
  }
  const score = (r, d, i) => r.b + r.w[0] * d.X[2 * i] + r.w[1] * d.X[2 * i + 1];
  /* one SGD step with momentum on a batch of images; the loss is summed over anchors and divided by the number of positives */
  function step(r, imgs) {
    const M = r.M; let g0 = 0, g1 = 0, gb = 0, npos = 0, L = 0, Le = 0;
    for (const d of imgs) npos += d.npos;
    npos = Math.max(1, npos);
    for (const d of imgs) {
      let sel = null;
      if (M.kind === "ohem") {
        const c = [];
        for (let i = 0; i < N; i++) if (d.y[i] >= 0) { const z = score(r, d, i); c.push([d.y[i] ? sp(-z) : sp(z), i]); }
        c.sort((a, b) => b[0] - a[0]); sel = c.slice(0, r.B).map(a => a[1]);
      }
      const n = sel ? sel.length : N;
      for (let j = 0; j < n; j++) {
        const i = sel ? sel[j] : j, yi = d.y[i];
        if (yi < 0) continue;
        const z = score(r, d, i), lg = lossGrad(M.kind === "ohem" ? "ce" : M.kind, M.alpha, M.gamma, z, yi);
        L += lg[0]; if (!yi && z < LOGIT01) Le += lg[0];
        gb += lg[1]; g0 += lg[1] * d.X[2 * i]; g1 += lg[1] * d.X[2 * i + 1];
      }
    }
    const g = [g0 / npos, g1 / npos, gb / npos];
    for (let k = 0; k < 3; k++) r.v[k] = MOM * r.v[k] + g[k];
    r.w[0] -= LR * r.v[0]; r.w[1] -= LR * r.v[1]; r.b -= LR * r.v[2];
    return { L: L / npos, easy: L > 0 ? Le / L : 0 };
  }
  /* AP at IoU 0.5: per test image, the 40 best anchors after NMS at 0.5, greedy matching, all-point AP over all test images */
  function detect(r, d, max) {
    const s = new Float64Array(N), idx = new Array(N);
    for (let i = 0; i < N; i++) { s[i] = score(r, d, i); idx[i] = i; }
    idx.sort((a, b) => s[b] - s[a]);
    const keep = [];
    for (let k = 0; k < N && keep.length < max; k++) { const b = anchorBox(idx[k]); if (keep.some(e => iou(e.b, b) > 0.5)) continue; keep.push({ b, s: s[idx[k]] }); }
    return keep;
  }
  function evalAP(r, te) {
    const dets = []; let nGT = 0;
    for (const d of te) {
      nGT += d.objs.length;
      const used = new Uint8Array(d.objs.length);
      for (const e of detect(r, d, 40)) { let best = -1, bi = 0.5; d.objs.forEach((o, j) => { const v = iou(e.b, o); if (v >= bi && !used[j]) { bi = v; best = j; } }); if (best >= 0) used[best] = 1; dets.push([e.s, best >= 0 ? 1 : 0]); }
    }
    dets.sort((a, b) => b[0] - a[0]);
    let tp = 0, fp = 0; const P = [], R = [];
    for (const e of dets) { e[1] ? tp++ : fp++; P.push(tp / (tp + fp)); R.push(tp / nGT); }
    for (let i = P.length - 2; i >= 0; i--) P[i] = Math.max(P[i], P[i + 1]);
    let ap = 0, pr = 0; for (let i = 0; i < P.length; i++) { ap += (R[i] - pr) * P[i]; pr = R[i]; }
    return ap;
  }
  /* a session: four runs on the same data, the same batches and the same initial bias */
  function session(seed, pi, B) {
    const data = makeData(seed), pick = rngU(seed * 77 + 5), b0 = Math.log(pi / (1 - pi));
    const runs = METHODS.map(M => ({ M, B, w: [0, 0], b: b0, v: [0, 0, 0], ap: [], easy: [], acc: 0, accN: 0, first: null, wmax: 0 }));
    runs.forEach(r => r.ap.push([0, evalAP(r, data.te)]));
    let s = 0;
    function advance() {
      if (s >= STEPS) return false;
      const imgs = []; for (let k = 0; k < BS; k++) imgs.push(data.tr[Math.floor(pick() * NTR)]);
      s++;
      for (const r of runs) {
        const o = step(r, imgs);
        if (s === 1) r.first = { L: o.L, db: r.b - b0 };
        r.acc += o.easy; r.accN++;
        r.wmax = Math.max(r.wmax, Math.hypot(r.w[0], r.w[1]));
        if (s % EVAL === 0) { r.easy.push([s, r.acc / r.accN]); r.acc = 0; r.accN = 0; r.ap.push([s, evalAP(r, data.te)]); }
      }
      return s < STEPS;
    }
    return { data, runs, advance, steps: () => s };
  }
  return { G, S, N, STEPS, METHODS, session, detect, score, sig };
})();
/* LAB-CORE-END */

/* ================= who contributes the loss: 100,000 anchors ================= */
const Sh = (function () {
  const GROUPS = [
    { key: "easy", name: "Easy negatives", n: 98880, mu: -5, sd: 1.0, pos: false, color: "--muted" },
    { key: "hard", name: "Hard negatives", n: 1000, mu: -2, sd: 1.2, pos: false, color: "--hot" },
    { key: "pos", name: "Positives", n: 120, mu: 1, sd: 1.5, pos: true, color: "--accent" }
  ];
  const NPOS = 120, GAMMAS = [0, 0.5, 1, 2, 5];
  let state = 1, gi = 3, logits = null, shift = 0;
  function sample() {
    const g = gauss(rngU(707));
    logits = GROUPS.map(G => { const a = new Float64Array(G.n); for (let i = 0; i < G.n; i++) a[i] = G.mu + G.sd * g(); return a; });
    /* the shift of every logit that makes the bias gradient of cross-entropy zero: sum of p = number of positives */
    const massAt = (d) => { let s = 0; logits.forEach(a => { for (let i = 0; i < a.length; i++) s += 1 / (1 + Math.exp(-(a[i] + d))); }); return s; };
    let lo = -10, hi = 5;
    for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2; if (massAt(m) > NPOS) hi = m; else lo = m; }
    shift = (lo + hi) / 2;
  }
  function pi() { return 0.001 * Math.pow(500, +$("#d67ShPi").value / 100); }
  /* per group: [summed loss, summed gradient on the bias] */
  function totals(gamma, alpha, useAlpha) {
    const d = state === 2 ? shift : 0;
    return GROUPS.map((G, k) => {
      const at = useAlpha ? (G.pos ? alpha : 1 - alpha) : 1;
      if (state === 0) {
        const p = pi(), ce = G.pos ? -Math.log(p) : -Math.log1p(-p), pt = Math.exp(-ce);
        return [G.n * at * Math.pow(1 - pt, gamma) * ce, G.n * (p - (G.pos ? 1 : 0))];
      }
      let s = 0, gb = 0; const a = logits[k];
      for (let i = 0; i < a.length; i++) {
        const z = a[i] + d, ce = G.pos ? softplus(-z) : softplus(z), pt = Math.exp(-ce);
        s += Math.pow(1 - pt, gamma) * ce; gb += 1 / (1 + Math.exp(-z)) - (G.pos ? 1 : 0);
      }
      return [at * s, gb];
    });
  }
  function bar(svg, y, label, sub, vals) {
    const tot = vals.reduce((a, b) => a + b, 0), x0 = 150, W = 500;
    txt(svg, { x: 8, y: y + 16, class: "ks-t" }, label);
    txt(svg, { x: 8, y: y + 34 }, sub);
    let x = x0;
    vals.forEach((v, k) => {
      const w = tot > 0 ? v / tot * W : 0;
      if (w > 0.3) svgEl("rect", { x, y, width: w, height: 30, fill: css(GROUPS[k].color), "fill-opacity": 0.85 }, svg);
      if (w > 44) { const t = txt(svg, { x: x + w / 2, y: y + 20, "text-anchor": "middle" }, pct(v / tot)); t.style.fill = css("--surface"); }
      x += w;
    });
    svgEl("rect", { x: x0, y, width: W, height: 30, fill: "none", stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: y + 48 }, `total ÷ positives = ${fmtSig(tot / NPOS)}`);
  }
  function render() {
    const gamma = GAMMAS[gi], alpha = +$("#d67ShA").value, p = pi();
    $("#d67ShAOut").textContent = alpha.toFixed(2);
    $("#d67ShPiOut").textContent = p < 0.1 ? p.toPrecision(2) : p.toFixed(2);
    $("#d67ShPi").disabled = state !== 0;
    const ceT = totals(0, 0, false), flT = totals(gamma, alpha, true);
    const ce = ceT.map(a => a[0]), fl = flT.map(a => a[0]);
    const svg = $("#d67ShSvg"); svg.innerHTML = "";
    bar(svg, 14, "Cross-entropy", "γ = 0, no α", ce);
    bar(svg, 104, "Focal loss", `γ = ${gamma}, α = ${alpha.toFixed(2)}`, fl);
    let lx = 150;
    GROUPS.forEach(G => {
      svgEl("rect", { x: lx, y: 196, width: 12, height: 12, fill: css(G.color), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: lx + 18, y: 207 }, `${G.name} (${G.n.toLocaleString("en-US")})`);
      lx += G.key === "easy" ? 200 : 175;
    });
    const sum = a => a.reduce((x, y) => x + y, 0), cT = sum(ce), fT = sum(fl), gb = sum(ceT.map(a => a[1])) / NPOS;
    const stName = ["every anchor starts at p = " + (p < 0.1 ? p.toPrecision(2) : p.toFixed(2)), "snapshot: fixed logits", `every logit shifted by ${shift.toFixed(2)}`][state];
    $("#d67ShRes").innerHTML = resCells([
      ["CE per positive", fmtSig(cT / NPOS), stName],
      ["FL per positive", fmtSig(fT / NPOS), `${fmtSig(cT / Math.max(fT, 1e-12))}× smaller total`],
      ["Easy-negative share", `${pct(ce[0] / cT)} → ${pct(fl[0] / fT)}`, "cross-entropy → focal loss"],
      ["CE gradient on the bias", (gb >= 0 ? "+" : "−") + fmtSig(Math.abs(gb)), Math.abs(gb) < 0.01 ? "zero: the bias has settled" : gb > 0 ? "positive: training pushes every score down" : "negative: training pushes every score up"]
    ]);
  }
  function init() {
    sample();
    segInit("d67ShS", state, v => { state = v; render(); });
    segInit("d67ShG", gi, v => { gi = v; render(); });
    $("#d67ShPi").addEventListener("input", render); $("#d67ShA").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= focal loss explorer ================= */
const Fl = (function () {
  const REF = [0, 0.5, 1, 2, 5];
  let mode = 0;
  const loss = (pt, g) => Math.pow(1 - pt, g) * -Math.log(pt);
  const grad = (pt, g) => Math.pow(1 - pt, g) * (1 - pt - g * pt * Math.log(pt));
  function render() {
    const g = +$("#d67FlG").value, a = +$("#d67FlA").value, pt = +$("#d67FlP").value;
    $("#d67FlGOut").textContent = g.toFixed(1).replace(/\.0$/, "");
    $("#d67FlAOut").textContent = a.toFixed(2);
    $("#d67FlPOut").textContent = pt.toFixed(2);
    const svg = $("#d67FlSvg"); svg.innerHTML = "";
    const X0 = 60, X1 = 640, Y0 = 260, Y1 = 20, ymax = mode === 0 ? 4 : 1, f = mode === 0 ? loss : grad;
    const sx = v => X0 + v * (X1 - X0), sy = v => Y0 - Math.min(v, ymax) / ymax * (Y0 - Y1);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "d67FlClip" }, defs);
    svgEl("rect", { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1 }, cp);
    for (let i = 0; i <= 5; i++) {
      const v = i / 5, x = sx(v);
      svgEl("line", { x1: x, y1: Y0, x2: x, y2: Y0 + 4, stroke: css("--muted") }, svg);
      txt(svg, { x, y: Y0 + 18, "text-anchor": "middle" }, v.toFixed(1));
    }
    const yt = mode === 0 ? [0, 1, 2, 3, 4] : [0, 0.25, 0.5, 0.75, 1];
    yt.forEach(v => { const y = sy(v); svgEl("line", { x1: X0, y1: y, x2: X1, y2: y, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 8, y: y + 4, "text-anchor": "end" }, String(v)); });
    svgEl("line", { x1: X0, y1: Y0, x2: X1, y2: Y0, stroke: css("--muted") }, svg);
    svgEl("line", { x1: X0, y1: Y0, x2: X0, y2: Y1, stroke: css("--muted") }, svg);
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 36, "text-anchor": "middle" }, "probability of the ground-truth class, pₜ");
    txt(svg, { x: X0 - 8, y: Y1 - 6 }, mode === 0 ? "loss" : "|∂loss / ∂logit|");
    const path = (gg) => { let d = ""; for (let i = 1; i <= 200; i++) { const p = i / 201; d += (i === 1 ? "M" : "L") + sx(p).toFixed(1) + "," + sy(f(p, gg)).toFixed(1); } return d; };
    svgEl("line", { x1: sx(pt), y1: Y0, x2: sx(pt), y2: Y1, stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg);
    REF.forEach(gg => {
      svgEl("path", { d: path(gg), fill: "none", stroke: css(gg === 0 ? "--ink" : "--muted"), "stroke-width": gg === 0 ? 1.4 : 1, "clip-path": "url(#d67FlClip)", "stroke-dasharray": gg === 0 ? "" : "3 3" }, svg);
    });
    const LX = 440;
    svgEl("rect", { x: LX - 8, y: 24, width: 196, height: 66, rx: 6, fill: css("--surface"), "fill-opacity": 0.92, stroke: css("--line") }, svg);
    [["CE (γ = 0)", "--ink", "", 1.4], ["γ = 0.5, 1, 2, 5", "--muted", "3 3", 1], ["chosen γ", "--accent", "", 3]].forEach(([l, c, da, w], i) => {
      const y = 40 + i * 20;
      svgEl("line", { x1: LX, y1: y - 4, x2: LX + 26, y2: y - 4, stroke: css(c), "stroke-width": w, "stroke-dasharray": da }, svg);
      txt(svg, { x: LX + 34, y }, l);
    });
    svgEl("path", { d: path(g), fill: "none", stroke: css("--accent"), "stroke-width": 3, "clip-path": "url(#d67FlClip)" }, svg);
    [[0, "--ink"], [g, "--accent"]].forEach(([gg, c]) => svgEl("circle", { cx: sx(pt), cy: sy(f(pt, gg)), r: 4.5, fill: css(c) }, svg));
    const ce = loss(pt, 0), fl = loss(pt, g), r = 1 / Math.pow(1 - pt, g);
    $("#d67FlRes").innerHTML = resCells([
      ["Cross-entropy", ce.toFixed(3), `gradient ${grad(pt, 0).toFixed(3)}`],
      [`Focal loss, γ = ${$("#d67FlGOut").textContent}`, fmtSig(fl), `gradient ${fmtSig(grad(pt, g))}`],
      ["Down-weighting", `${fmtSig(r)}×`, "CE ÷ FL = 1 / (1 − pₜ)^γ"],
      ["FL × α, positive", fmtSig(a * fl), `as a negative: × ${(1 - a).toFixed(2)} = ${fmtSig((1 - a) * fl)}`]
    ]);
  }
  function init() {
    segInit("d67FlM", mode, v => { mode = v; render(); });
    ["#d67FlG", "#d67FlA", "#d67FlP"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= live lab: four losses on one toy dense detector ================= */
const Lab = (function () {
  const COLS = ["--ink", "--muted", "--accent", "--hot"], DASH = [null, "5 3", null, "2 3"];
  const PIS = [0.01, 0.5], BSEL = [16, 64];
  let seed = 1, piI = 0, bI = 1, mapI = 2, S = null, raf = 0, running = false;
  function reset() { stop(); S = LabCore.session(seed, PIS[piI], BSEL[bI]); render(); }
  function frame() {
    const t0 = performance.now();
    while (performance.now() - t0 < 12 && S.advance()) { /* train in small chunks so the page stays responsive */ }
    render();
    if (S.steps() < LabCore.STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#d67LabRun").textContent = "Train again"; }
  }
  function run() { if (S.steps() >= LabCore.STEPS) reset(); running = true; $("#d67LabRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#d67LabRun"); if (b) b.textContent = "Train"; }
  function chart(svg, key, title, hi, ticks, fmt) {
    svg.innerHTML = "";
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196, line = css("--line"), T = LabCore.STEPS;
    const X = (v) => x0 + v / T * (x1 - x0), Y = (v) => y1 - Math.max(0, Math.min(hi, v)) / hi * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, title);
    ticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, fmt(v)); });
    [0, 100, 200, 300].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "training steps");
    S.runs.forEach((r, i) => {
      let d = ""; r[key].forEach((p, q) => { d += (q ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); });
      if (!d) return;
      const a = { d, fill: "none", stroke: css(COLS[i]), "stroke-width": i === 2 ? 2.6 : 1.8, "stroke-linejoin": "round" }; if (DASH[i]) a["stroke-dasharray"] = DASH[i];
      svgEl("path", a, svg);
    });
  }
  function drawMap() {
    const cv = $("#d67LabMap"), ctx = cv.getContext("2d"), G = LabCore.G, c = cv.width / G;
    const r = S.runs[mapI], d = S.data.te[0];
    const bg = rgbOf("--sunk"), hot = rgbOf("--accent");
    const img = ctx.createImageData(cv.width, cv.height);
    for (let i = 0; i < G * G; i++) {
      const p = LabCore.sig(LabCore.score(r, d, i)), t = Math.sqrt(p), gx = i % G, gy = Math.floor(i / G);
      const col = [0, 1, 2].map(k => Math.round(bg[k] + (hot[k] - bg[k]) * t));
      for (let yy = 0; yy < c; yy++) for (let xx = 0; xx < c; xx++) { const o = ((gy * c + yy) * cv.width + gx * c + xx) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255; }
    }
    ctx.putImageData(img, 0, 0);
    ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.strokeStyle = css("--muted");
    d.clut.forEach(b => ctx.strokeRect(b[0] * c, b[1] * c, (b[2] - b[0]) * c, (b[3] - b[1]) * c));
    ctx.setLineDash([]); ctx.lineWidth = 2; ctx.strokeStyle = css("--ink");
    d.objs.forEach(b => ctx.strokeRect(b[0] * c, b[1] * c, (b[2] - b[0]) * c, (b[3] - b[1]) * c));
    ctx.strokeStyle = css("--hot"); ctx.lineWidth = 2;
    if (S.steps() > 0) LabCore.detect(r, d, 6).forEach(e => ctx.strokeRect(e.b[0] * c + 1, e.b[1] * c + 1, (e.b[2] - e.b[0]) * c - 2, (e.b[3] - e.b[1]) * c - 2));
    $("#d67LabMapCap").textContent = `Scores of "${LabCore.METHODS[mapI].name}" on test image 1` + (S.steps() ? ", with its 6 best boxes after NMS" : " (before training)");
  }
  function render() {
    chart($("#d67LabEasy"), "easy", "easy negatives' share of each loss", 0.5, [0, 0.1, 0.2, 0.3, 0.4, 0.5], v => Math.round(v * 100) + "%");
    chart($("#d67LabAP"), "ap", "test AP at IoU 0.5", 1, [0, 0.2, 0.4, 0.6, 0.8, 1], v => v.toFixed(1));
    $("#d67LabKey").innerHTML = keyHTML(S.runs.map((r, i) => [r.M.kind === "ohem" ? `OHEM, ${r.B} anchors per image` : r.M.name, css(COLS[i]), !!DASH[i]]));
    drawMap();
    const last = (a) => a.length ? a[a.length - 1][1] : NaN, done = S.steps() >= LabCore.STEPS;
    $("#d67LabRes").innerHTML = resCells(S.runs.map(r => {
      const ang = Math.atan2(r.w[1], r.w[0]) * 180 / Math.PI;
      return [r.M.kind === "ohem" ? `OHEM (${r.B})` : r.M.key === "ace" ? "α-balanced CE" : r.M.key === "fl" ? "Focal loss" : "Cross-entropy",
        `AP ${last(r.ap).toFixed(3)}`,
        S.steps() ? `easy share ${pct(last(r.easy))} · direction ${ang.toFixed(0)}° · ‖w‖ ${Math.hypot(r.w[0], r.w[1]).toFixed(1)}` + (r.first ? ` · step-1 loss ${fmtSig(r.first.L)}` : "") : "before training"];
    }));
    $("#d67LabStep").textContent = done ? `done: ${LabCore.STEPS} steps` : `step ${S.steps()} of ${LabCore.STEPS}`;
  }
  function init() {
    segInit("d67LabPi", piI, v => { piI = v; reset(); });
    segInit("d67LabB", bI, v => { bI = v; reset(); });
    segInit("d67LabM", mapI, v => { mapI = v; render(); });
    $("#d67LabRun").addEventListener("click", () => { if (!running) run(); });
    $("#d67LabSeed").addEventListener("click", () => { seed++; $("#d67LabSeedOut").textContent = seed; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= prior-probability initialization explorer ================= */
const Pr = (function () {
  const NS = [10000, 100000, 200000], KS = [1, 80];
  let ni = 1, ki = 0;
  /* initial loss of all anchors when every output is σ(b) = π; positives are positive for one class, negative for the others */
  function at(pi, N, K, npos, kind) {
    const nNeg = N * K - npos, ceN = -Math.log1p(-pi), ceP = -Math.log(pi);
    if (kind === "ce") return { neg: nNeg * ceN, pos: npos * ceP };
    return { neg: nNeg * 0.75 * pi * pi * ceN, pos: npos * 0.25 * (1 - pi) * (1 - pi) * ceP };
  }
  function render() {
    const N = NS[ni], K = KS[ki], npos = Math.round(+$("#d67PrP").value), lp = Math.min(Math.log10(0.5), +$("#d67PrPi").value), pi = Math.pow(10, lp);
    $("#d67PrPOut").textContent = npos;
    $("#d67PrPiOut").textContent = pi >= 0.1 ? pi.toFixed(2) : pi.toPrecision(2);
    const svg = $("#d67PrSvg"); svg.innerHTML = "";
    const x0 = 56, x1 = 650, y0 = 22, y1 = 210, lo = -4, hi = Math.log10(0.5);
    const X = (l) => x0 + (l - lo) / (hi - lo) * (x1 - x0);
    const val = (l, kind) => { const r = at(Math.pow(10, l), N, K, npos, kind); return (r.neg + r.pos) / npos; };
    let ymax = -1, ymin = 9; for (let l = lo; l <= hi + 1e-9; l += 0.05) ["ce", "fl"].forEach(k => { const v = Math.log10(val(l, k)); ymax = Math.max(ymax, v); ymin = Math.min(ymin, v); });
    ymin = Math.floor(ymin); ymax = Math.ceil(ymax);
    const Y = (v) => y1 - (Math.log10(v) - ymin) / (ymax - ymin) * (y1 - y0);
    for (let e = ymin; e <= ymax; e++) { svgEl("line", { x1: x0, y1: Y(Math.pow(10, e)), x2: x1, y2: Y(Math.pow(10, e)), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(Math.pow(10, e)) + 4, "text-anchor": "end", class: "rs-n" }, e === 0 ? "1" : e === 1 ? "10" : "1e" + e); }
    [-4, -3, -2, -1].forEach(l => txt(svg, { x: X(l), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, "1e" + l));
    txt(svg, { x: X(hi), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, "0.5");
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "initial foreground probability π (log scale)");
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "initial loss ÷ number of positives (log scale)");
    [["ce", "--ink"], ["fl", "--accent"]].forEach(([k, c]) => {
      let d = ""; for (let l = lo, i = 0; l <= hi + 1e-9; l += 0.02, i++) d += (i ? "L" : "M") + X(l).toFixed(1) + " " + Y(val(l, k)).toFixed(1);
      svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": 2.4 }, svg);
      svgEl("circle", { cx: X(lp), cy: Y(val(lp, k)), r: 5, fill: css(c) }, svg);
    });
    svgEl("line", { x1: X(lp), y1: y0, x2: X(lp), y2: y1, stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg);
    svgEl("line", { x1: X(-2), y1: y1 - 6, x2: X(-2), y2: y1, stroke: css("--muted"), "stroke-width": 2 }, svg);
    $("#d67PrKey").innerHTML = keyHTML([["Cross-entropy", css("--ink")], ["Focal loss, γ = 2, α = 0.25", css("--accent")]]);
    const ce = at(pi, N, K, npos, "ce"), fl = at(pi, N, K, npos, "fl");
    const b = Math.log(pi / (1 - pi));
    /* first-step gradient of the CE loss (normalized by positives) on one class's bias: sum of (p − y) over anchors */
    const gb = (N * pi - npos / K) / npos;
    $("#d67PrRes").innerHTML = resCells([
      ["Bias b = −log((1 − π)/π)", b.toFixed(3), `π = ${pi >= 0.1 ? pi.toFixed(2) : pi.toPrecision(2)}`],
      ["CE per positive", fmtSig((ce.neg + ce.pos) / npos), `${pct(ce.neg / (ce.neg + ce.pos))} of it from negatives`],
      ["FL per positive", fmtSig((fl.neg + fl.pos) / npos), `${pct(fl.neg / (fl.neg + fl.pos))} of it from negatives`],
      ["CE gradient on each class bias", fmtSig(gb), `the sum of (p − y) ÷ positives; settles near b ≈ ${Math.log((npos / K) / (N - npos / K)).toFixed(1)}`]
    ]);
  }
  function init() {
    segInit("d67PrN", ni, v => { ni = v; render(); });
    segInit("d67PrK", ki, v => { ki = v; render(); });
    ["#d67PrP", "#d67PrPi"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["The imbalance in numbers", "RetinaNet: about 100k anchors per image at 600 px (about 200k at 800 × 1333); a COCO image has about 7 objects, so a few hundred anchors are positive."],
  ["Two problems the paper names", "Training is inefficient (most anchors are easy negatives that teach nothing) and, en masse, easy negatives can overwhelm training and give degenerate models."],
  ["Earlier fixes", "Cascades (Viola–Jones), bootstrapping / hard negative mining (Sung–Poggio, DPM, R-CNN), fixed 1:3 sampling (Fast R-CNN), 1:1 RPN sampling, OHEM, SSD's 3:1 hardest negatives, YOLO's λ<sub>noobj</sub> = 0.5."],
  ["Focal loss", "FL = −α<sub>t</sub>(1 − p<sub>t</sub>)<sup>γ</sup> log p<sub>t</sub>. Defaults γ = 2, α = 0.25. γ = 0 gives α-balanced CE."],
  ["Down-weighting", "CE ÷ FL = (1 − p<sub>t</sub>)<sup>−γ</sup>: p<sub>t</sub> = 0.9 → 100×, p<sub>t</sub> ≈ 0.968 → 1,000× (γ = 2). A hard example at p<sub>t</sub> = 0.1 keeps 81%."],
  ["Gradient on the logit", "∂FL/∂x = y(1 − p<sub>t</sub>)<sup>γ</sup>(γ p<sub>t</sub> log p<sub>t</sub> + p<sub>t</sub> − 1). Easy examples: falls like (1 − p<sub>t</sub>)<sup>γ+1</sup> instead of (1 − p<sub>t</sub>)."],
  ["α and γ", "Best α: 0.75 at γ = 0, 0.25 at γ = 2. Once γ removes the easy negatives, positives need less extra weight."],
  ["Prior initialization", "Final class bias b = −log((1 − π)/π), π = 0.01 → b ≈ −4.595. Without it, CE training diverged; with it, CE reached 30.2 AP (R-50, 600 px)."],
  ["Normalization", "Sum the focal loss over all non-ignored anchors and divide by the number of positive anchors, not by all anchors."],
  ["RetinaNet", "ResNet-FPN P3–P7, 256 channels, A = 9 anchors (3 ratios × 3 scales), IoU ≥ 0.5 positive, &lt; 0.4 negative; class and box subnets of four 3 × 3 convs, K sigmoids."],
  ["Results", "34.0 AP (FL) vs 31.1 (best α-CE), R-50; FL 36.0 vs best OHEM 32.8, R-101; 39.1 AP test-dev (R-101), 40.8 (ResNeXt-101)."],
  ["After focal loss", "GHM: weight by gradient density. QFL: IoU as the soft target. Varifocal: IoU target, positives weighted by q, only negatives focal. Long tail (LVIS): repeat-factor sampling, EQL, federated loss."]
];

/* ================= questions ================= */
const QS = [
  { id: "why", type: "single", diff: 1,
    stem: "<p>According to the RetinaNet paper, what mainly held one-stage detectors back in accuracy compared with two-stage detectors?</p>",
    options: [
      ["One-stage detectors used weaker backbones.", "Not the paper's argument: RetinaNet used the same ResNet-FPN backbones as the two-stage detectors it compared with."],
      ["The extreme imbalance between foreground and background anchors during training.", "Correct. Tens of thousands of easy background anchors per image make training inefficient and can overwhelm it; two-stage detectors avoid this with proposals and sampled minibatches."],
      ["One-stage detectors cannot use feature pyramids.", "RetinaNet is a one-stage detector built on FPN."],
      ["Without RoI pooling, box regression is impossible.", "Dense box regression from anchors works well; RetinaNet's box subnet does exactly that."]
    ], correct: [1],
    explain: "The paper's thesis: class imbalance during training is the central obstacle, and a loss that handles it lets a simple dense detector match two-stage accuracy." },
  { id: "down", type: "numeric", diff: 1,
    stem: "<p>With γ = 2, how many times smaller is the focal loss than cross-entropy for an example with p<sub>t</sub> = 0.9? Ignore α.</p>",
    answer: 100, tol: 0.5, unit: "×",
    mistakes: { 10: "That is (1 − p<sub>t</sub>)<sup>−1</sup>, the factor for γ = 1. With γ = 2 it is squared.", 81: "0.81 is the share of the loss that a hard example at p<sub>t</sub> = 0.1 keeps, (1 − 0.1)².", 0.01: "That is the factor the loss is multiplied by; the question asks how many times smaller." },
    explain: "CE ÷ FL = 1 / (1 − p<sub>t</sub>)<sup>γ</sup> = 1 / 0.1² = 100." },
  { id: "bias", type: "numeric", diff: 2,
    stem: "<p>RetinaNet initializes the bias of its last classification layer so that every anchor starts with foreground probability π = 0.01. What is the bias? Three decimals.</p>",
    answer: -4.595, tol: 0.01, unit: "",
    mistakes: { "4.595": "Wrong sign: σ(b) = 0.01 needs a negative logit.", "-1.996": "That uses log base 10; the sigmoid needs the natural log: −ln 99.", "-0.01": "The bias is a logit, not a probability.", "-4.605": "That is ln 0.01. The bias is ln(π/(1 − π)) = −ln 99, a little smaller in size." },
    explain: "b = −ln((1 − π)/π) = −ln 99 ≈ −4.595. The other layers start near zero, so the output logit starts at b and every anchor at σ(b) = 0.01." },
  { id: "init", type: "numeric", diff: 1,
    stem: "<p>With a zero bias, each of 100,000 anchors predicts p = 0.5. If 100 anchors are positive and the cross-entropy is summed and divided by the number of positives, what is the initial loss? One decimal.</p>",
    answer: 693.1, tol: 1, unit: "",
    mistakes: { 0.7: "That is the loss of a single anchor (ln 2). Sum over all 100,000 and divide by 100.", 69314.7: "That is the sum; divide by the 100 positives.", 0.693: "That is the mean over anchors, not the normalization RetinaNet uses." },
    explain: "100,000 × ln 2 / 100 ≈ 693.1, of which 99.9% comes from background anchors. With π = 0.01 it would be about 14.6." },
  { id: "alpha", type: "single", diff: 3,
    stem: "<p>Positives are rare, yet with γ = 2 the best α (the weight on positives) was 0.25, below 0.5. Why?</p>",
    options: [
      ["It is a typo; α should be 0.75.", "The paper's table gives α = 0.25 for γ = 2 and explains it; 0.75 was the best for γ = 0."],
      ["The modulating factor already removes most of the easy negatives' loss, so the negatives that remain are few and hard; positives no longer need extra weight, and slightly more weight on those hard negatives worked best.", "Correct. α and γ interact: as γ grows, the best α falls (0.75 at γ = 0, 0.5 at γ = 0.5, 0.25 at γ = 1 and 2)."],
      ["Positives already get a large box-regression loss.", "α only scales the classification loss, and the box loss does not compete with it for the same outputs."],
      ["α = 0.25 makes the focal loss convex.", "Convexity has nothing to do with it; the choice was empirical, with a clear reason."]
    ], correct: [1],
    explain: "Paper, table 1(b): γ = 0 → α = 0.75 (31.1 AP), γ = 0.5 → α = 0.5 (32.9), γ = 1 and 2 → α = 0.25 (33.7, 34.0). The paper: α should be decreased slightly as γ is increased." },
  { id: "parts", type: "multi", diff: 2,
    stem: "<p>Which are part of RetinaNet as described in the paper? Select all that apply.</p>",
    options: [
      ["FPN levels P3 to P7", "Correct. P3–P5 from the FPN top-down path; P6 and P7 from strided 3 × 3 convolutions on C5 and P6."],
      ["9 anchors per position: 3 aspect ratios × 3 scales", "Correct. Ratios 1:2, 1:1, 2:1; scales 2<sup>0</sup>, 2<sup>1/3</sup>, 2<sup>2/3</sup>."],
      ["Separate classification and box subnets of four 3 × 3 convolutions each, shared across pyramid levels", "Correct. The two subnets have the same structure but separate parameters."],
      ["A softmax over K + 1 classes including background", "No: K independent sigmoids, and background is the absence of any class."],
      ["RoI pooling of proposals", "No: it is a one-stage detector with no proposals."]
    ], correct: [0, 1, 2],
    explain: "The box subnet is class-agnostic: 4A outputs per position. The class subnet has KA sigmoid outputs." },
  { id: "assign", type: "single", diff: 1,
    stem: "<p>How does RetinaNet label its anchors for training?</p>",
    options: [
      ["IoU ≥ 0.7 positive, IoU &lt; 0.3 negative", "Those are the RPN's thresholds (lesson 6.4)."],
      ["IoU ≥ 0.5 positive, IoU &lt; 0.4 background, in between ignored", "Correct. Each anchor goes to at most one ground-truth box, the one with its highest IoU."],
      ["Only the single best anchor per object is positive", "That is closer to YOLOv3's assignment."],
      ["Anchors whose centre lies inside a box are positive", "That resembles anchor-free rules such as FCOS's (lesson 6.8)."]
    ], correct: [1],
    explain: "The gap between 0.4 and 0.5 keeps ambiguous anchors out of the loss." },
  { id: "ohem", type: "single", diff: 2,
    stem: "<p>The RetinaNet paper trained the same ResNet-101-FPN detector with OHEM instead of the focal loss. What happened, and why does the paper think so?</p>",
    options: [
      ["OHEM was about 1 AP better but slower.", "No: OHEM was worse in every setting."],
      ["The best OHEM setting reached 32.8 AP against 36.0 for the focal loss. OHEM drops the easy examples entirely, while the focal loss keeps every example with a smoothly reduced weight.", "Correct. Every OHEM setting, with or without a 1:3 ratio, scored between 24.0 and 32.8."],
      ["They were identical, because both focus on hard examples.", "No: 3.2 AP apart."],
      ["OHEM cannot be applied to a one-stage detector.", "The paper applied it: each anchor scored by its loss, NMS, then a minibatch of the highest-loss anchors."]
    ], correct: [1],
    explain: "Table 1(d) of the paper: OHEM with batch 128 per image and NMS 0.5 was best at 32.8; batch 512 with a 1:3 ratio was worst at 24.0." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>This focal loss gives NaN after some iterations, once the logits grow large. What is wrong, and what is the fix?</p><pre><code>p = torch.sigmoid(logits)\np_t = torch.where(y == 1, p, 1 - p)\nalpha_t = torch.where(y == 1, alpha, 1 - alpha)\nloss = -alpha_t * (1 - p_t) ** gamma * torch.log(p_t)\nloss = loss.sum() / num_pos</code></pre>",
    options: [
      ["gamma must be an integer.", "A fractional γ works fine in floating point."],
      ["For large |logit| the sigmoid rounds to exactly 0 or 1, so log(p_t) = log(0) = −inf, and 0 × inf = NaN. Compute ce = F.binary_cross_entropy_with_logits(logits, y, reduction='none'), then p_t = exp(−ce) and loss = alpha_t · (1 − p_t)<sup>γ</sup> · ce.", "Correct: the log-sum-exp form never takes the log of a rounded probability. torchvision's sigmoid_focal_loss computes it this way."],
      ["num_pos must be a float64.", "Not the cause, though num_pos must be clamped to at least 1."],
      ["torch.where blocks gradients.", "It passes gradients to the selected branch."]
    ], correct: [1],
    explain: "Also clamp num_pos to at least 1: an image without positives would otherwise divide by zero." },
  { id: "balance", type: "single", diff: 3,
    stem: "<p>A logistic classifier with a free bias is trained with plain cross-entropy until its gradient is zero, on 100 positive and 100,000 negative anchors. What must hold at that point?</p>",
    options: [
      ["Every negative has p below 0.001.", "Not required: some negatives can score high if the features cannot separate them."],
      ["The sum of the predicted probabilities over all anchors equals 100, the number of positives.", "Correct. The gradient on the bias is Σ(p<sub>i</sub> − y<sub>i</sub>); setting it to zero gives Σp = Σy. So the negatives' total probability equals the positives' missing probability Σ(1 − p), which caps how much loss the easy negatives can still carry."],
      ["The easy negatives carry most of the loss.", "The balance rules that out at the optimum: their loss is about Σp over them, which cannot exceed the positives' Σ(1 − p)."],
      ["The bias equals −log 1,000.", "The bias settles near the log of the class ratio only if the features carry no information; with informative features it can be anywhere."]
    ], correct: [1],
    explain: "This is why 'easy negatives dominate the loss' describes the start of training, or a model far from a stationary point. Once the bias has settled, the easy negatives still pull on the weights, but with a total probability no larger than the positives' missing mass. The focal loss changes which anchors that pull comes from." },
  { id: "k80", type: "numeric", diff: 3,
    stem: "<p>RetinaNet on COCO has K = 80 sigmoid outputs per anchor. With 100,000 anchors, 120 of them positive (each positive for one class and negative for the other 79), and every output starting at π = 0.01, what is the initial cross-entropy divided by the number of positives? Round to a whole number.</p>",
    answer: 675, tol: 3, unit: "",
    mistakes: { 13: "That is the single-class case (K = 1). With 80 sigmoids, every anchor contributes 80 terms, 79 or 80 of them negative.", 578: "That is the zero-bias, single-class value (100,000 × ln 2 / 120).", 670: "Close: add the positives' own terms, 120 × ln 100 / 120 ≈ 4.6." },
    explain: "Negative terms: 100,000 × 80 − 120 ≈ 8.0 M, each −ln 0.99 ≈ 0.01005, about 80,400. Positive terms: 120 × 4.605 ≈ 553. (80,400 + 553) / 120 ≈ 675. Even with the prior, negatives carry 99% of the initial CE; the gradient on each class bias is about (100,000 × 0.01 − 1.5)/120 ≈ 8.3, a moderate push down, not the zero-bias explosion (about 417). With the focal loss (γ = 2, α = 0.25) the initial value is only about 1.18, and 96% of it comes from the positives." },
  { id: "vfl", type: "single", diff: 2,
    stem: "<p>Quality focal loss (GFL) and varifocal loss both train the class score towards the IoU of the predicted box. What does varifocal loss do differently?</p>",
    options: [
      ["It uses the IoU as the target only for negatives.", "Negatives have target 0 in both."],
      ["It applies the focal down-weighting only to negatives and weights each positive by its target IoU q, so high-quality positives count more.", "Correct. VFL = −q(q log p + (1 − q) log(1 − p)) for q &gt; 0 and −α p<sup>γ</sup> log(1 − p) for q = 0, with α = 0.75 and γ = 2."],
      ["It predicts the IoU in a separate branch, like FCOS's centerness.", "That is the design both papers replace with one joint score."],
      ["It drops the sigmoid and regresses IoU with an L2 loss.", "Both keep a sigmoid and a cross-entropy-style loss with a soft target."]
    ], correct: [1],
    explain: "QFL down-weights every example by |y − σ|<sup>β</sup> (β = 2); VFL keeps the positives' full signal because they are rare, and focuses only the negatives." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these answers to the object–background imbalance in chronological order, earliest first.</p>",
    items: ["Bootstrapping of hard negatives (Sung and Poggio's face detector)", "Viola–Jones boosted cascade", "Online hard example mining (OHEM)", "Focal loss (RetinaNet)", "Quality focal loss (Generalized Focal Loss)"],
    start: [3, 1, 4, 0, 2],
    explain: "1994 → 2001 → 2016 → 2017 → 2020." },
  { id: "lvis", type: "single", diff: 2,
    stem: "<p>On LVIS, a sigmoid classifier trained with cross-entropy scores rare categories poorly. Which explanation and fix go together?</p>",
    options: [
      ["Rare classes have too many positives; the fix is the focal loss.", "Rare classes have few positives, and the focal loss reweights by difficulty, not by class."],
      ["Every foreground object of one class is a negative for all the other classes, so a rare class receives far more 'not me' gradients than 'me' gradients. Equalization loss drops those negative terms for rare and common classes on foreground proposals.", "Correct. EQL (λ = 1.76 × 10<sup>−3</sup>) raised mask AP from 20.1 to 22.8 and rare-class AP from 7.2 to 11.3 with Mask R-CNN R-50-FPN on LVIS v0.5."],
      ["LVIS images are larger; the fix is more anchors.", "Image size has nothing to do with it."],
      ["Rare classes are mislabeled; the fix is OHEM.", "OHEM would concentrate on noisy labels, making it worse."]
    ], correct: [1],
    explain: "The federated loss (CenterNet2) follows the same idea differently: per image, it computes the sigmoid loss only for the classes present plus 50 sampled classes, so classes that were never checked in that image do not count as negatives." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the focal loss: what problem it addresses in dense detectors, how it works, and how it differs from class weighting and from hard-example mining.",
    model: `<p><b>Problem.</b> A dense detector scores about 100,000 anchors per image; a few hundred are positive. Each easy negative has a small cross-entropy, but there are so many that, early in training and in the gradient on the weights, they carry most of the signal while teaching the model nothing new. Two-stage detectors avoid this with proposals and 1:3 sampling.</p>
<p><b>Mechanism.</b> FL = −α<sub>t</sub>(1 − p<sub>t</sub>)<sup>γ</sup> log p<sub>t</sub>. The factor is about 1 for misclassified anchors and goes to 0 for well-classified ones: with γ = 2, p<sub>t</sub> = 0.9 loses 100× and 0.968 loses 1,000×, while p<sub>t</sub> = 0.1 keeps 81%. The gradient on the logit falls like (1 − p<sub>t</sub>)<sup>γ+1</sup> instead of (1 − p<sub>t</sub>). Every anchor stays in the loss, which is divided by the number of positives.</p>
<p><b>Against α weighting.</b> α scales whole classes by a constant: it fixes counts but cannot tell an easy negative from a hard one. Best α-CE: 31.1 AP; FL: 34.0 (ResNet-50, 600 px).</p>
<p><b>Against OHEM.</b> OHEM keeps only the highest-loss anchors and drops the rest, a hard and noisy cut that needs a batch size and an NMS threshold; FL reweights everything smoothly. Same ResNet-101 detector: 36.0 against 32.8 for the best OHEM setting.</p>
<p><b>Supporting pieces.</b> The prior initialization (π = 0.01) for a stable start, and α = 0.25 because γ already removes the easy negatives.</p>`,
    must: ["The imbalance with numbers (anchors per image, positives)", "The formula and what γ does to easy and hard examples", "How it differs from α weighting and from OHEM"],
    nice: ["The 100× and 1,000× numbers", "Normalization by the number of positives"],
    senior: ["Explains that α and γ interact and why the best α falls", "Separates the prior initialization (stability) from the loss shape (focus)"],
    flags: ["Says the focal loss fixes long-tailed foreground classes", "Confuses γ with α", "Thinks easy examples are removed from the loss"],
    follow: ["Why is the best α 0.25?", "What happens without the prior initialization?", "Would the focal loss help the second stage of Faster R-CNN?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradient of the focal loss with respect to the logit for a positive example, show how it behaves for easy and hard examples, and derive the prior-probability bias initialization.",
    model: `<p><b>Gradient.</b> p = σ(x), y = 1, p<sub>t</sub> = p, FL = −(1 − p)<sup>γ</sup> log p (α left out).</p>
<ul>
<li>∂FL/∂p = γ(1 − p)<sup>γ−1</sup> log p − (1 − p)<sup>γ</sup>/p.</li>
<li>∂p/∂x = p(1 − p).</li>
<li>∂FL/∂x = γp(1 − p)<sup>γ</sup> log p − (1 − p)<sup>γ+1</sup> = (1 − p)<sup>γ</sup>(γp log p + p − 1).</li>
</ul>
<p>Check: γ = 0 gives p − 1, the cross-entropy gradient.</p>
<p><b>Easy (p → 1).</b> log p ≈ −(1 − p), so the bracket ≈ −(1 + γ)(1 − p) and the gradient ≈ −(1 + γ)(1 − p)<sup>γ+1</sup>: it vanishes much faster than CE's (1 − p).</p>
<p><b>Hard (p → 0).</b> (1 − p)<sup>γ</sup> → 1 and γp log p → 0, so the gradient → −1, like CE.</p>
<p><b>Prior initialization.</b> With the other weights near zero, the output logit starts at the bias b. We want σ(b) = π: 1/(1 + e<sup>−b</sup>) = π, so e<sup>−b</sup> = (1 − π)/π and b = −log((1 − π)/π). For π = 0.01, b ≈ −4.595. Each background output then starts with loss −log 0.99 ≈ 0.01 instead of log 2 ≈ 0.69; for 100,000 anchors and 120 positives (one class), the initial CE per positive falls from about 578 to about 13, and the first gradient on the bias from about 416 to about 7.3.</p>`,
    must: ["Correct chain-rule result", "Limits for easy and hard examples", "Bias from σ(b) = π"],
    nice: ["Sanity check at γ = 0", "Initial loss numbers with and without the prior"],
    senior: ["Says why the other weights must start near zero for the bias to set the prior", "Adds that at a CE optimum Σp = Σy, so the prior only matters at the start"],
    flags: ["Forgets the derivative of the modulating factor", "Bias with the wrong sign", "Uses log base 10"],
    follow: ["What is the gradient for a negative?", "Why does CE with the prior already reach 30.2 AP?", "How would you set π for a model with 80 classes and 10× more anchors?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You train a RetinaNet-style detector on a new dataset. The classification loss spikes in the first iterations, then the model outputs almost no detections: every score is below 0.05. What do you check, in what order?",
    model: `<ul>
<li><b>Prior bias.</b> Is the last classification bias set to −log((1 − π)/π)? A custom head or a re-initialization often drops it. Check the loss at iteration 0: with π = 0.01 and the focal loss it should be about 1 per positive for one class, not hundreds.</li>
<li><b>Positives.</b> Count positive anchors per image. Box format bugs (xywh against xyxy, normalized against pixels), anchors much smaller or larger than the objects, or thresholds set too high give zero positives, and the model learns "background everywhere".</li>
<li><b>Loss code.</b> Numerically stable (from BCE-with-logits), α on positives and 1 − α on negatives, summed over anchors and divided by the number of positives clamped to at least 1, not averaged over all anchors.</li>
<li><b>Labels.</b> Class indices off by one, or background encoded as class 0 in a sigmoid head (it must be "all zeros").</li>
<li><b>Learning rate.</b> Warmup; a large batch with a large initial rate can blow up the first steps.</li>
<li><b>Thresholds.</b> After the fix, focal-loss scores are lower than CE scores; tune the score threshold on validation data.</li>
</ul>`,
    must: ["Bias initialization", "Count positives per image (assignment and box format)", "Loss normalization and numerical stability"],
    nice: ["Expected loss value at iteration 0", "Warmup"],
    senior: ["Logs positives per image and the loss split by positives, hard and easy negatives", "Re-tunes the score threshold after changing the loss"],
    flags: ["Raises γ first", "Removes background anchors from the loss"],
    follow: ["How would you visualize the anchor assignment?", "Why can 'background everywhere' be a stable state?", "What loss value do you expect at iteration 0 with 80 classes?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare ways of handling the object–background imbalance: proposals with fixed-ratio sampling, SSD's hard negative mining, OHEM, the focal loss, GHM and the IoU-aware variants (quality focal, varifocal).",
    model: `<ul>
<li><b>Proposals + sampling (Faster R-CNN).</b> The RPN removes most background; the second stage sees 25% positives. Robust; costs a second stage, and discarded regions teach nothing.</li>
<li><b>Hard negative mining (SSD, 3:1).</b> Keep the hardest negatives, at most three per positive. Simple; a hard cut, sensitive to label noise and to the ratio.</li>
<li><b>OHEM.</b> Pick the highest-loss examples online, with NMS to avoid duplicates. Fine for two-stage RoIs (VOC07 67.2 → 69.9 with VGG16); in RetinaNet it lost to the focal loss (32.8 against 36.0).</li>
<li><b>Focal loss.</b> Smooth reweighting of every example by difficulty, two hyperparameters (γ, α), needs the prior initialization and normalization by positives.</li>
<li><b>GHM.</b> Weight each example by the inverse density of its gradient norm: down-weights the many easy examples and also the rare, very hard outliers. Small gain over FL (35.8 against 35.6 AP, R-50).</li>
<li><b>QFL / VFL.</b> The class score's target becomes the IoU of the predicted box, so the score ranks boxes by localization quality as well, which helps NMS and AP at strict thresholds.</li>
</ul>
<p><b>Choice.</b> Focal loss or an IoU-aware variant is the default for dense one-stage detectors; sampling stays in two-stage RPNs and heads. With noisy labels, prefer soft schemes, or GHM, over strict hardest-k mining.</p>`,
    must: ["Mechanism of each", "Hard selection against soft reweighting", "Where each is used today"],
    nice: ["OHEM against FL numbers", "IoU-valued targets"],
    senior: ["Label noise and outliers: why hard mining and pure focusing can over-weight them", "Interaction with assignment (lesson 6.8)"],
    flags: ["Says SSD uses the focal loss", "Says the focal loss removes the need for an assignment rule"],
    follow: ["Why does hard mining amplify label noise?", "How is the QFL target defined for negatives?", "Would you use the focal loss for image classification with 1% positives?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "The RetinaNet paper claims that class imbalance was the main obstacle for one-stage detectors. Discuss the evidence for and against that claim, using the paper's own ablations and later work.",
    model: `<p><b>For.</b> With everything else fixed (ResNet-FPN, same anchors and training), changing the loss moved AP from 31.1 (best α-balanced CE) to 34.0 (FL, γ = 2) with ResNet-50, and FL beat every OHEM variant by at least 3.2 AP with ResNet-101. Plain CE without the prior initialization diverged. The final one-stage detector matched or beat the two-stage detectors of the time (39.1 AP test-dev with ResNet-101).</p>
<p><b>Nuances in the same paper.</b> The prior initialization alone made CE train to 30.2 AP: much of "the imbalance problem" was a stability problem at the start, solved by a bias. The remaining gain from the loss shape was about 4 AP. FPN and the anchor design also matter: 1 anchor per position gave 30.3, 9 anchors 34.0.</p>
<p><b>Later work.</b> ATSS (2020) showed that much of the gap between anchor-based and anchor-free detectors came from how positives are assigned (lesson 6.8), not from the loss. IoU-aware targets (QFL, VFL) gained another 0.5 to 1.5 AP by changing what the score means. Dynamic assignment and NMS-free one-to-one matching changed the picture again.</p>
<p><b>Verdict.</b> Imbalance was a real obstacle and the focal loss a clean fix, but "the main obstacle" bundles three things: unstable starts (fixed by the prior), wasted gradient on easy negatives (fixed by the loss shape) and the choice of positives (fixed later by assignment).</p>`,
    must: ["Quotes the ablation numbers (α-CE against FL, FL against OHEM)", "Separates the prior initialization from the loss", "Mentions later evidence (ATSS or IoU-aware targets)"],
    nice: ["Anchor ablation (1 against 9 anchors)", "Speed and accuracy against Faster R-CNN with FPN"],
    senior: ["Explains why a single-factor ablation inside one detector cannot prove 'the main obstacle'", "Proposes an experiment: CE with prior and tuned sampling against FL, several seeds"],
    flags: ["Takes the claim as proven", "Ignores the prior initialization"],
    follow: ["What experiment would isolate the effect of the loss from the assignment?", "Why might FL help less with a better assignment?", "What changed when detectors stopped using NMS?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l07",
  setup() {
    Sh.init(); Fl.init(); Lab.init(); Pr.init();
    Course.onTheme(() => { Sh.render(); Fl.render(); Lab.render(); Pr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
