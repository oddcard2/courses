/* Lesson 9.2 · Adversarial examples */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3]; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/* ================= linear model in d dimensions ================= */
const Lin = (function () {
  let d = 150528; const cache = {};
  function l1(dd) {
    if (cache[dd]) return cache[dd];
    const g = gaussFrom(mulberry32(1000 + dd)), w = new Float64Array(dd); let s2 = 0;
    for (let i = 0; i < dd; i++) { w[i] = g(); s2 += w[i] * w[i]; }
    const n2 = Math.sqrt(s2); let s1 = 0; for (let i = 0; i < dd; i++) s1 += Math.abs(w[i]) / n2;
    return (cache[dd] = s1);
  }
  function compute(dd, eps, margin) { const L1 = l1(dd), e = eps / 255; return { L1, worst: e * L1, rnd: e, ratio: L1, epsFlip: 255 * margin / L1, expect: e * Math.sqrt(2 * dd / Math.PI) }; }
  function render() {
    const eps = +$("#linE").value, margin = +$("#linM").value;
    $("#linEOut").textContent = eps % 1 ? eps.toFixed(2) : eps; $("#linMOut").textContent = margin.toFixed(1);
    const R = compute(d, eps, margin), e = eps / 255;
    const svg = $("#svgLin"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 60, X1 = 640, Y0 = 20, Y1 = 200, lx0 = 0, lx1 = 6, ly0 = -5, ly1 = 3;
    const sx = l => X0 + (X1 - X0) * (l - lx0) / (lx1 - lx0), sy = l => Y1 - (Y1 - Y0) * (l - ly0) / (ly1 - ly0);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    for (let k = ly0; k <= ly1; k++) { svgEl("line", { x1: X0, x2: X1, y1: sy(k), y2: sy(k), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(k) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, "1e" + k); }
    for (let k = 0; k <= 6; k++) txt(svg, { x: sx(k), y: Y1 + 15, "text-anchor": "middle", "font-size": 10, fill: mu }, k === 0 ? "1" : "1e" + k);
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 11, fill: mu }, "input dimension d (log scale)");
    txt(svg, { x: X0 + 6, y: Y0 + 14, "font-size": 11, fill: mu }, "logit change (log scale)");
    const ym = Math.log10(margin);
    svgEl("line", { x1: X0, x2: X1, y1: sy(ym), y2: sy(ym), stroke: PAL[3], "stroke-width": 1.4, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X0 + 6, y: sy(ym) - 5, "font-size": 10, fill: PAL[3] }, "margin " + margin.toFixed(1));
    let p = ""; for (let i = 0; i <= 120; i++) { const l = 6 * i / 120, v = e * Math.sqrt(2 * Math.pow(10, l) / Math.PI); p += (i ? "L" : "M") + sx(l).toFixed(1) + "," + sy(Math.log10(v)).toFixed(1); }
    svgEl("path", { d: p, fill: "none", stroke: PAL[0], "stroke-width": 2.2 }, svg);
    svgEl("line", { x1: X0, x2: X1, y1: sy(Math.log10(e)), y2: sy(Math.log10(e)), stroke: PAL[1], "stroke-width": 2, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: X1 - 6, y: sy(Math.log10(e)) + 14, "text-anchor": "end", "font-size": 10, fill: PAL[1] }, "random ±ε noise (std)");
    txt(svg, { x: sx(2.3), y: sy(Math.log10(e * Math.sqrt(2 * 10 ** 2.3 / Math.PI))) - 9, "text-anchor": "end", "font-size": 10, fill: PAL[0] }, "worst case ε·‖w‖₁");
    [[784, "MNIST"], [3072, "CIFAR"], [150528, "224²"]].forEach(([dd, lab]) => { const x = sx(Math.log10(dd)); svgEl("line", { x1: x, x2: x, y1: Y0, y2: Y1, stroke: line }, svg); txt(svg, { x: x + 3, y: Y1 - 6, "font-size": 9, fill: mu }, lab); });
    const cx = sx(Math.log10(d)), cy = sy(Math.log10(R.worst));
    svgEl("circle", { cx, cy, r: 5, fill: PAL[0], stroke: css("--surface"), "stroke-width": 1.5 }, svg);
    $("#linRes").innerHTML = resCells([
      ["‖w‖₁ (sampled, ‖w‖₂ = 1)", R.L1.toFixed(1), `expected √(2d/π) = ${Math.sqrt(2 * d / Math.PI).toFixed(1)}`],
      ["Worst-case logit change", R.worst.toFixed(3), `ε‖w‖₁ with ε = ${eps}/255`],
      ["Random-noise change (std)", R.rnd.toFixed(4), `${R.ratio.toFixed(0)}× smaller than worst case`],
      ["ε needed to flip", R.epsFlip >= 255 ? "> 1 (impossible)" : R.epsFlip.toFixed(2) + "/255", `margin ${margin.toFixed(1)} / ‖w‖₁`]
    ]);
    return R;
  }
  function init() { segInit("linD", d, v => { d = v; render(); }); ["#linE", "#linM"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, compute };
})();

/* ================= adversarial training on two moons ================= */
const Adv = (function () {
  const H = 16, EP = 400, NOISE = 0.15, ETR = 0.2, EGRID = Array.from({ length: 13 }, (_, i) => 0.025 * i);
  let model = 0, attack = 1, nets = null, tr, te, curves, sel = -1, busy = false;
  function moons(n, seed) { const r = mulberry32(seed), g = gaussFrom(r), X = [], Y = [];
    for (let i = 0; i < n; i++) { const y = i % 2, t = Math.PI * r(); let x0, x1;
      if (y === 0) { x0 = Math.cos(t); x1 = Math.sin(t); } else { x0 = 1 - Math.cos(t); x1 = 0.5 - Math.sin(t); }
      X.push([x0 + NOISE * g(), x1 + NOISE * g()]); Y.push(y); } return { X, Y }; }
  function initNet(seed) { const g = gaussFrom(mulberry32(seed));
    return { W1: Array.from({ length: H }, () => [g() * 1.2, g() * 1.2]), b1: Array.from({ length: H }, () => 0.5 * g()), W2: Array.from({ length: H }, () => Array.from({ length: H }, () => g() / Math.sqrt(H))), b2: new Array(H).fill(0), w3: Array.from({ length: H }, () => g() / Math.sqrt(H)), b3: 0 }; }
  function fwd(n, x) { const h1 = n.W1.map((w, i) => Math.tanh(w[0] * x[0] + w[1] * x[1] + n.b1[i]));
    const h2 = n.W2.map((w, i) => { let s = n.b2[i]; for (let j = 0; j < H; j++) s += w[j] * h1[j]; return Math.tanh(s); });
    let z = n.b3; for (let j = 0; j < H; j++) z += n.w3[j] * h2[j]; return { h1, h2, z }; }
  function back(n, x, y, G, scale) { const { h1, h2, z } = fwd(n, x), p = 1 / (1 + Math.exp(-z)), dz = (p - y) * scale;
    const dh2 = h2.map((h, j) => n.w3[j] * dz * (1 - h * h));
    const dh1 = h1.map((h, k) => { let s = 0; for (let j = 0; j < H; j++) s += n.W2[j][k] * dh2[j]; return s * (1 - h * h); });
    if (G) { G.b3 += dz; for (let j = 0; j < H; j++) { G.w3[j] += dz * h2[j]; G.b2[j] += dh2[j]; for (let k = 0; k < H; k++) G.W2[j][k] += dh2[j] * h1[k]; }
      for (let k = 0; k < H; k++) { G.b1[k] += dh1[k]; G.W1[k][0] += dh1[k] * x[0]; G.W1[k][1] += dh1[k] * x[1]; } }
    let gx0 = 0, gx1 = 0; for (let k = 0; k < H; k++) { gx0 += dh1[k] * n.W1[k][0]; gx1 += dh1[k] * n.W1[k][1]; }
    return [gx0, gx1]; }
  const zeros = n => ({ W1: n.W1.map(() => [0, 0]), b1: n.b1.map(() => 0), W2: n.W2.map(r => r.map(() => 0)), b2: n.b2.map(() => 0), w3: n.w3.map(() => 0), b3: 0 });
  function pgd(n, x, y, eps, steps, path) { let a = x.slice(); if (path) path.push(a.slice()); if (eps <= 0) return a; const al = steps === 1 ? eps : 2.5 * eps / steps;
    for (let s = 0; s < steps; s++) { const g = back(n, a, y, null, 1); a = a.map((v, i) => Math.min(x[i] + eps, Math.max(x[i] - eps, v + al * Math.sign(g[i])))); if (path) path.push(a.slice()); } return a; }
  function train(D, adv, seed) { const n = initNet(seed), m = zeros(n), v = zeros(n); let t = 0; const lr = 0.01, b1 = 0.9, b2 = 0.999;
    for (let ep = 0; ep < EP; ep++) { const G = zeros(n), e = adv ? ETR * Math.min(1, ep / (EP * 0.3)) : 0;
      D.X.forEach((x, i) => { const xa = adv ? pgd(n, x, D.Y[i], e, 3) : x; back(n, xa, D.Y[i], G, 1 / D.X.length); });
      t++; const upd = (P, Gp, M, V, key) => { const gg = Gp[key], mm = M[key] = b1 * M[key] + (1 - b1) * gg, vv = V[key] = b2 * V[key] + (1 - b2) * gg * gg; P[key] -= lr * (mm / (1 - b1 ** t)) / (Math.sqrt(vv / (1 - b2 ** t)) + 1e-8); };
      upd(n, G, m, v, "b3");
      for (let j = 0; j < H; j++) { upd(n.w3, G.w3, m.w3, v.w3, j); upd(n.b2, G.b2, m.b2, v.b2, j); upd(n.b1, G.b1, m.b1, v.b1, j); for (let k = 0; k < H; k++) upd(n.W2[j], G.W2[j], m.W2[j], v.W2[j], k); upd(n.W1[j], G.W1[j], m.W1[j], v.W1[j], 0); upd(n.W1[j], G.W1[j], m.W1[j], v.W1[j], 1); } }
    return n; }
  const pred = (n, x) => fwd(n, x).z > 0 ? 1 : 0;
  function evalAt(n, eps, steps) { const flips = te.X.map((x, i) => pred(n, pgd(n, x, te.Y[i], eps, steps)) !== te.Y[i]); return { acc: 1 - flips.filter(Boolean).length / flips.length, flips }; }
  function prepare() {
    tr = moons(200, 3); te = moons(400, 4);
    nets = [train(tr, false, 9), train(tr, true, 9)];
    curves = nets.map(n => [1, 10].map(st => EGRID.map(e => evalAt(n, e, st).acc)));
    /* default selection: a test point that PGD flips for the standard model at 0.15 but not for the robust one */
    for (let i = 0; i < 200; i++) { const x = te.X[i], y = te.Y[i]; if (pred(nets[0], x) === y && pred(nets[0], pgd(nets[0], x, y, 0.15, 10)) !== y && pred(nets[1], pgd(nets[1], x, y, 0.15, 10)) === y) { sel = i; break; } }
  }
  const DX0 = -1.5, DX1 = 2.5, DY0 = -1.0, DY1 = 1.5, PX = 14, PY = 30, SC = 90;
  const toS = p => [PX + (p[0] - DX0) * SC, PY + (DY1 - p[1]) * SC];
  function render() {
    const eps = +$("#pgdE").value; $("#pgdEOut").textContent = eps.toFixed(3).replace(/0$/, "");
    const svg = $("#svgPgd"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    if (!nets) { txt(svg, { x: 20, y: 40, "font-size": 12, fill: mu }, "training both models in your browser…"); $("#pgdRes").innerHTML = ""; return null; }
    const n = nets[model], steps = attack ? 10 : 1;
    const c0 = hex(PAL[0]), c1 = hex(PAL[1]), GW = 80, GH = 50;
    const url = imgFrom(GW, GH, (i, j) => { const x = [DX0 + (i + 0.5) * (DX1 - DX0) / GW, DY1 - (j + 0.5) * (DY1 - DY0) / GH], p = 1 / (1 + Math.exp(-fwd(n, x).z)), c = p > 0.5 ? c1 : c0, a = 0.10 + 0.22 * Math.abs(2 * p - 1);
      return [Math.round(255 * (1 - a) + c[0] * a), Math.round(255 * (1 - a) + c[1] * a), Math.round(255 * (1 - a) + c[2] * a), 255]; });
    svgEl("image", { x: PX, y: PY, width: (DX1 - DX0) * SC, height: (DY1 - DY0) * SC, href: url, preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: PX, y: PY, width: (DX1 - DX0) * SC, height: (DY1 - DY0) * SC, fill: "none", stroke: line }, svg);
    const ev = evalAt(n, eps, steps);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "pgdClip" }, defs); svgEl("rect", { x: PX, y: PY, width: (DX1 - DX0) * SC, height: (DY1 - DY0) * SC }, cp);
    const g = svgEl("g", { "clip-path": "url(#pgdClip)" }, svg);
    for (let i = 0; i < 200; i++) { const [x, y] = toS(te.X[i]), col = PAL[te.Y[i]];
      if (ev.flips[i]) { svgEl("path", { d: `M${x - 3.5},${y - 3.5}L${x + 3.5},${y + 3.5}M${x - 3.5},${y + 3.5}L${x + 3.5},${y - 3.5}`, stroke: col, "stroke-width": 2 }, g); }
      else svgEl("circle", { cx: x, cy: y, r: 3, fill: col, opacity: 0.8 }, g); }
    if (sel >= 0) { const x0 = te.X[sel], [sx0, sy0] = toS(x0), path = [];
      pgd(n, x0, te.Y[sel], eps, steps, path);
      svgEl("rect", { x: sx0 - eps * SC, y: sy0 - eps * SC, width: 2 * eps * SC, height: 2 * eps * SC, fill: "none", stroke: ink, "stroke-width": 1.4, "stroke-dasharray": "3 2" }, g);
      svgEl("path", { d: path.map((p, k) => { const s = toS(p); return (k ? "L" : "M") + s[0].toFixed(1) + "," + s[1].toFixed(1); }).join(""), fill: "none", stroke: ink, "stroke-width": 1.6 }, g);
      const end = toS(path[path.length - 1]); svgEl("circle", { cx: end[0], cy: end[1], r: 4, fill: "none", stroke: ink, "stroke-width": 2 }, g);
      svgEl("circle", { cx: sx0, cy: sy0, r: 5, fill: PAL[te.Y[sel]], stroke: ink, "stroke-width": 2 }, g); }
    txt(svg, { x: PX, y: 20, "font-size": 11, fill: mu }, (model ? "adversarially trained" : "standard") + " · crosses: flipped by " + (attack ? "PGD" : "FGSM") + " · click a point");
    /* curves */
    const CX0 = 425, CX1 = 665, CY0 = 30, CY1 = 250, sxe = e => CX0 + (CX1 - CX0) * e / 0.3, sya = a => CY1 - (CY1 - CY0) * a;
    svgEl("rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CY1 - CY0, fill: "none", stroke: line }, svg);
    [0, 0.25, 0.5, 0.75, 1].forEach(a => { svgEl("line", { x1: CX0, x2: CX1, y1: sya(a), y2: sya(a), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: CX0 - 4, y: sya(a) + 4, "text-anchor": "end", "font-size": 10, fill: mu }, Math.round(100 * a) + "%"); });
    [0, 0.1, 0.2, 0.3].forEach(e => txt(svg, { x: sxe(e), y: CY1 + 14, "text-anchor": "middle", "font-size": 10, fill: mu }, String(e)));
    txt(svg, { x: (CX0 + CX1) / 2, y: CY1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "ε");
    txt(svg, { x: CX0, y: 20, "font-size": 11, fill: mu }, "test accuracy under attack");
    [0, 1].forEach(mi => [0, 1].forEach(ai => { const col = mi ? PAL[2] : PAL[3];
      svgEl("path", { d: EGRID.map((e, k) => (k ? "L" : "M") + sxe(e).toFixed(1) + "," + sya(curves[mi][ai][k]).toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": mi === model ? 2.4 : 1.4, "stroke-dasharray": ai ? "" : "5 4", opacity: mi === model ? 1 : 0.6 }, svg); }));
    [[PAL[3], "standard", ""], [PAL[2], "adv. trained", ""], [mu, "solid PGD, dashed FGSM", "5 4"]].forEach(([col, lab], k) => { const y = sya(0.3) - 18 * k;
      if (k < 2) svgEl("line", { x1: CX0 + 10, x2: CX0 + 28, y1: y - 4, y2: y - 4, stroke: col, "stroke-width": 2.4 }, svg);
      txt(svg, { x: CX0 + (k < 2 ? 33 : 10), y, "font-size": 10, fill: col }, lab); });
    svgEl("line", { x1: sxe(eps), x2: sxe(eps), y1: CY0, y2: CY1, stroke: ink, "stroke-dasharray": "2 2" }, svg);
    svgEl("circle", { cx: sxe(eps), cy: sya(ev.acc), r: 4.5, fill: model ? PAL[2] : PAL[3] }, svg);
    const clean = evalAt(n, 0, 1).acc, other = evalAt(nets[1 - model], eps, steps).acc;
    $("#pgdRes").innerHTML = resCells([
      ["Clean test accuracy", (100 * clean).toFixed(1) + "%", model ? "adversarially trained" : "standard training"],
      [`Under ${attack ? "PGD-10" : "FGSM"}, ε = ${eps}`, (100 * ev.acc).toFixed(1) + "%", `other model: ${(100 * other).toFixed(1)}%`],
      ["Points flipped", String(ev.flips.filter(Boolean).length), "of 400 test points"],
      ["Training cost", model ? "≈ 4×" : "1×", model ? "3 PGD steps + 1 update per epoch" : "one forward/backward per point"]
    ]);
    return { acc: ev.acc, clean, other, curves };
  }
  function init() {
    segInit("pgdM", model, v => { model = v; render(); });
    segInit("pgdA", attack, v => { attack = v; render(); });
    $("#pgdE").addEventListener("input", render);
    const svg = $("#svgPgd");
    svg.addEventListener("click", e => { if (!nets) return; const p = svgPt(svg, e); let b = -1, bd = 144;
      for (let i = 0; i < 200; i++) { const s = toS(te.X[i]), dd = (s[0] - p.x) ** 2 + (s[1] - p.y) ** 2; if (dd < bd) { bd = dd; b = i; } } if (b >= 0) { sel = b; render(); } });
    render();
    if (!busy) { busy = true; setTimeout(() => { prepare(); render(); }, 30); }
  }
  return { init, render, prepare: () => prepare(), state: () => ({ nets, curves, sel }) };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Adversarial example", "x + δ with small ‖δ‖ (e.g. L∞ ≤ 8/255) that changes the prediction; often transfers across models."],
  ["Linearity argument", "w·sign(w)ε = ε‖w‖₁ ≈ ε√(2d/π)‖w‖₂: grows with dimension while each pixel moves by ε."],
  ["FGSM", "x + ε·sign(∇ₓL): steepest ascent under L∞ for the linearized loss. One step."],
  ["PGD", "Repeat δ ← Π(δ + α·sign(∇L)) from a random start; α ≈ 2/255, 7–20 steps. Standard first-order attack."],
  ["C&W / DeepFool", "Minimal-norm perturbations by optimization or iterative linearization: r = |f| / ‖∇f‖."],
  ["Black-box", "Transfer from surrogates; score-based gradient estimation (NES, SPSA); decision-based boundary attacks."],
  ["Physical", "Printed images, stop-sign stickers, adversarial patches; optimize over transformations (EOT)."],
  ["Adversarial training", "min_θ E[max_δ L]: Madry CIFAR-10 87.3% clean, 45.8% PGD at 8/255. Cost ≈ (steps + 1)×."],
  ["Gradient masking", "Shattered, stochastic or vanishing gradients; broken by BPDA, EOT, transfer. 7 of 9 ICLR'18 defenses."],
  ["Evaluation", "Adaptive attacks, AutoAttack, many restarts; robust acc → 0 as ε grows; iterative ≥ one-step ≥ black-box."],
  ["Randomized smoothing", "R = σΦ⁻¹(p_A) (L2). ImageNet: 49% certified at radius 0.5. Monte Carlo, thousands of samples."],
  ["Trade-offs", "Robust models lose clean accuracy, need more data/capacity, overfit robustly; Lp robustness ≠ natural robustness."]
];

/* ================= questions ================= */
const QS = [
  { id: "l1", type: "numeric", diff: 2,
    stem: "<p>A linear score w·x with d = 3,072 inputs and |w<sub>i</sub>| = 0.02 for every i. By how much can an L∞ perturbation with ε = 8/255 change the score at most?</p>",
    answer: 1.927, tol: 0.01, unit: "",
    mistakes: { 0.035: "That uses the L2 norm of w (0.02·√3072 ≈ 1.11) instead of the L1 norm.", 61.44: "Multiply by ε = 8/255 ≈ 0.0314, not 1." },
    explain: "ε‖w‖₁ = (8/255) × 3,072 × 0.02 = 0.0314 × 61.44 ≈ 1.93." },
  { id: "fgsm", type: "single", diff: 1,
    stem: "<p>FGSM sets δ = ε·sign(∇ₓL). Which optimization problem does this solve exactly?</p>",
    options: [
      ["Maximizing the true loss within the L∞ ball", "Only its linear approximation."],
      ["Maximizing the first-order (linearized) loss within the L∞ ball", "Correct: the maximizer of gᵀδ over ‖δ‖∞ ≤ ε is ε·sign(g)."],
      ["Finding the smallest perturbation that changes the class", "That is DeepFool or C&W."],
      ["Maximizing the loss within the L2 ball", "That is ε·g/‖g‖₂."]
    ], correct: [1],
    explain: "PGD improves on FGSM by iterating and re-linearizing, with projection." },
  { id: "l2", type: "single", diff: 2,
    stem: "<p>For an L2 threat model with radius ε, the first-order optimal perturbation is:</p>",
    options: [
      ["ε·sign(g)", "That is for L∞."],
      ["ε·g / ‖g‖₂", "Correct: the gain is ε‖g‖₂, the dual norm of L2."],
      ["ε·g / ‖g‖₁", "Not norm-ε in L2."],
      ["A one-hot change of the largest gradient coordinate", "That is the L1 case."]
    ], correct: [1],
    explain: "The gain is always ε times the dual norm of the gradient: L∞ ↔ L1, L2 ↔ L2, L1 ↔ L∞." },
  { id: "pgdsteps", type: "numeric", diff: 1,
    stem: "<p>Adversarial training with 7-step PGD for the inner maximization. Roughly how many times more forward/backward passes per training step does it cost than standard training?</p>",
    answer: 8, tol: 0.1, unit: "×",
    mistakes: { 7: "Add the forward/backward pass for the weight update.", 14: "Each PGD step is one forward and one backward pass; count passes in pairs." },
    explain: "7 attack steps + 1 training step ≈ 8× compute; fast adversarial training reduces it with one-step attacks plus random starts." },
  { id: "mask", type: "multi", diff: 2,
    stem: "<p>Which observations suggest a defense relies on gradient masking? Select all that apply.</p>",
    options: [
      ["One-step attacks succeed more often than iterative ones", "Correct: iterative attacks should be at least as strong."],
      ["Black-box transfer attacks succeed more often than white-box attacks", "Correct."],
      ["Robust accuracy does not reach zero even at very large ε", "Correct: an unbounded attacker should always win."],
      ["Increasing PGD steps lowers robust accuracy a little and then plateaus", "That is normal convergence."],
      ["Random search finds adversarial examples where gradient attacks fail", "Correct."]
    ], correct: [0, 1, 2, 4],
    explain: "These are the sanity checks from the obfuscated-gradients and evaluation-guidelines papers." },
  { id: "bpda", type: "single", diff: 3,
    stem: "<p>A defense applies a non-differentiable quantization step before the classifier. How does BPDA attack it?</p>",
    options: [
      ["It removes the quantization at test time.", "The attacker cannot change the defense."],
      ["It runs the real quantization in the forward pass but replaces it with a differentiable approximation (often the identity) in the backward pass, giving useful gradients", "Correct."],
      ["It averages over random seeds.", "That is EOT, for randomized defenses."],
      ["It uses only label queries.", "That is a decision-based attack."]
    ], correct: [1],
    explain: "Backward Pass Differentiable Approximation exploits that the preprocessing is close to the identity." },
  { id: "smooth", type: "numeric", diff: 3,
    stem: "<p>Randomized smoothing with σ = 0.5. The lower confidence bound on the top-class probability is p<sub>A</sub> = 0.9 (and p<sub>B</sub> = 1 − p<sub>A</sub>). What L2 radius is certified? (Φ⁻¹(0.9) ≈ 1.2816)</p>",
    answer: 0.641, tol: 0.003, unit: "",
    mistakes: { 0.32: "That uses σ/2 · Φ⁻¹(p_A); with p_B = 1 − p_A the two terms add up to σΦ⁻¹(p_A).", 1.282: "Multiply by σ = 0.5.", 0.45: "That is σ·p_A." },
    explain: "R = σ/2 (Φ⁻¹(0.9) − Φ⁻¹(0.1)) = σ Φ⁻¹(0.9) = 0.5 × 1.2816 ≈ 0.64." },
  { id: "lip", type: "numeric", diff: 2,
    stem: "<p>Each logit of a network is 2-Lipschitz in L2. For an input, the correct-class logit exceeds the runner-up by 1.2. Within what L2 radius is the prediction guaranteed not to change?</p>",
    answer: 0.3, tol: 0.003, unit: "",
    mistakes: { 0.6: "Both logits can move, so the margin can shrink by 2L‖δ‖: divide by 2L = 4.", 2.4: "Divide the margin by 2L; do not multiply." },
    explain: "margin / (2L) = 1.2 / 4 = 0.3." },
  { id: "trade", type: "single", diff: 2,
    stem: "<p>Which is a commonly observed effect of PGD adversarial training on CIFAR-10?</p>",
    options: [
      ["Clean accuracy increases", "It usually decreases (e.g. from about 95% to about 87%)."],
      ["Clean accuracy drops, robust accuracy at the training ε rises substantially but stays well below clean accuracy, and robust test accuracy can peak and then decline during training (robust overfitting)", "Correct."],
      ["The model becomes robust to all corruptions and shifts", "Lp robustness transfers only partly."],
      ["Training becomes cheaper", "It becomes several times more expensive."]
    ], correct: [1],
    explain: "Madry et al.: 87.3% clean, 45.8% under PGD at ε = 8/255; early stopping on robust validation accuracy is standard." },
  { id: "trans", type: "single", diff: 2,
    stem: "<p>An attacker has no access to your model's gradients or scores, only to your public API's top-1 label. Which attacks remain possible?</p>",
    options: [
      ["None; hiding gradients is a defense", "Security through obscurity does not hold."],
      ["Transfer attacks crafted on a surrogate model, and decision-based attacks that query labels (e.g. boundary attack), limited by query budgets", "Correct."],
      ["Only white-box PGD", "They lack gradients."],
      ["Only physical attacks", "Digital attacks are still possible."]
    ], correct: [1],
    explain: "Rate limiting and query monitoring are therefore part of system-level defense." },
  { id: "patch", type: "single", diff: 2,
    stem: "<p>Why are adversarial patches a bigger practical concern for detectors in the physical world than L∞ perturbations?</p>",
    options: [
      ["They are invisible.", "Patches are visible."],
      ["They are unconstrained in a small region, can be printed and placed in the scene, and can be optimized to work across positions, scales and lighting (EOT); no access to the camera pipeline is needed", "Correct."],
      ["They require white-box access at test time.", "They are crafted once, offline."],
      ["They only work on classifiers.", "Patch attacks against detectors exist."]
    ], correct: [1],
    explain: "L∞ attacks require precise control of every pixel the camera captures, which is hard physically." },
  { id: "eval", type: "single", diff: 2,
    stem: "<p>A paper reports 70% robust accuracy at ε = 8/255 on CIFAR-10 using 20-step PGD with a fixed start. What is the most important additional evidence to ask for?</p>",
    options: [
      ["Clean accuracy on ImageNet", "Not the question."],
      ["Results under AutoAttack or adaptive attacks designed for the defense, with restarts, and accuracy curves as ε grows", "Correct."],
      ["Training loss curves", "Do not show robustness."],
      ["Results with FGSM", "A weaker attack does not help."]
    ], correct: [1],
    explain: "RobustBench top entries without extra data are far below 70% at this ε, so the claim needs strong evaluation." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This PGD implementation produces adversarial examples that are often outside the allowed L∞ ball. What is wrong?</p><pre>x_adv = x + torch.empty_like(x).uniform_(-eps, eps)\nfor _ in range(steps):\n    x_adv.requires_grad_(True)\n    loss = F.cross_entropy(model(x_adv), y)\n    g, = torch.autograd.grad(loss, x_adv)\n    x_adv = (x_adv + alpha * g.sign()).detach()\n    x_adv = x_adv.clamp(0, 1)</pre>",
    options: [
      ["The random start must be zero.", "Random starts are standard."],
      ["The projection onto the ε-ball is missing: after each step, clip x_adv to [x − eps, x + eps] (then to [0, 1])", "Correct."],
      ["sign() should be removed.", "Sign is right for L∞."],
      ["cross_entropy should be minimized.", "Untargeted attacks maximize it."]
    ], correct: [1],
    explain: "x_adv = torch.min(torch.max(x_adv, x − eps), x + eps).clamp(0, 1). Without it the perturbation grows to steps·alpha." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Intriguing properties (L-BFGS adversarial examples)", "FGSM and the linearity explanation", "PGD adversarial training (Madry et al.)", "Obfuscated gradients", "Randomized smoothing certificate (Cohen et al.)"],
    start: [2, 4, 0, 3, 1],
    explain: "2013 → 2014 → 2017 → 2018 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why do adversarial examples exist for accurate image classifiers, and why do they transfer between models?",
    model: `<ul>
<li><b>Linearity in high dimensions:</b> networks are locally (piecewise) linear; a perturbation aligned with the gradient sign changes the logit by ε‖g‖₁, which scales with the number of pixels while each pixel changes imperceptibly.</li>
<li><b>Non-robust features:</b> datasets contain predictive patterns that are imperceptible or brittle to humans; models use them because they help accuracy (Ilyas et al.); adversarial perturbations exploit them.</li>
<li><b>Geometry:</b> in high dimensions most points lie close to the decision boundary in some direction, even if far in random directions; random noise rarely aligns with the gradient (√d gap).</li>
<li><b>Transfer:</b> models trained on the same data learn similar non-robust features and similar gradient directions; ensembles of surrogates and input-diversity attacks increase transfer.</li>
<li><b>Implication:</b> robustness needs explicit objectives (adversarial training, certification) and usually costs accuracy and compute.</li>
</ul>`,
    must: ["Linearity / dimension argument", "Random vs worst-case directions", "Transfer explanation"],
    nice: ["Non-robust features view", "Implications for defenses"],
    senior: ["Threat-model framing", "Relation to natural robustness"],
    flags: ["Attributes it only to overfitting", "Thinks more data alone fixes it"],
    follow: ["Why are L∞ attacks stronger for larger images?", "What does adversarial training change in the features?", "Why do robust models have more interpretable gradients?"] },
  { id: "min", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive FGSM for L∞ and L2 budgets from a first-order expansion, write the PGD update with projection, and formulate adversarial training as a min–max problem.",
    model: `<ul>
<li>L(x + δ) ≈ L(x) + gᵀδ, g = ∇ₓL.</li>
<li><b>L∞:</b> max gᵀδ s.t. ‖δ‖∞ ≤ ε → δ = ε·sign(g), gain ε‖g‖₁ (Hölder, dual norm L1).</li>
<li><b>L2:</b> δ = ε·g/‖g‖₂, gain ε‖g‖₂.</li>
<li><b>PGD:</b> δ₀ ~ U(−ε, ε); δ_{t+1} = Π_{‖δ‖∞≤ε}(δ_t + α·sign(∇_δL(x + δ_t))), then clip x + δ to the valid pixel range; projection is coordinate-wise clipping for L∞, rescaling for L2.</li>
<li><b>Adversarial training:</b> min_θ E[max_{‖δ‖≤ε} L(f_θ(x + δ), y)]; Danskin: gradient of the max is the gradient at the maximizer, so train on PGD examples; cost ≈ (steps + 1)×.</li>
</ul>`,
    must: ["Correct FGSM for both norms", "PGD with projection", "Min–max objective"],
    nice: ["Dual norm argument", "Danskin's theorem"],
    senior: ["Step size and restarts choices", "Robust overfitting"],
    flags: ["Forgets projection", "Uses sign for L2"],
    follow: ["How would you do L1 attacks?", "Why random starts?", "What is TRADES?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A teammate's new defense (input denoiser + randomized resizing) shows 85% accuracy under PGD at ε = 8/255 on CIFAR-10, versus 0% for the undefended model. How do you evaluate it properly?",
    model: `<ul>
<li><b>Suspect gradient masking:</b> denoiser may be non-differentiable or shatter gradients; randomness causes stochastic gradients.</li>
<li><b>Adaptive attacks:</b> BPDA through the denoiser (identity approximation); EOT averaging gradients over random resizes; attack the full pipeline end-to-end; many steps and restarts.</li>
<li><b>Sanity checks:</b> accuracy vs ε must go to 0; iterative > single-step; white-box > transfer; try black-box score-based and transfer attacks from undefended surrogate.</li>
<li><b>Standard benchmarks:</b> AutoAttack (with the "rand" version for randomized defenses); compare to RobustBench numbers; publish attack code.</li>
<li><b>Expectation:</b> such preprocessing defenses have historically fallen to near-zero robustness under adaptive attacks.</li>
</ul>`,
    must: ["Gradient masking hypothesis", "BPDA/EOT adaptive attacks", "Sanity checks"],
    nice: ["AutoAttack", "Transfer and black-box attacks"],
    senior: ["Historical context", "Threat-model clarity"],
    flags: ["Accepts the number", "Only increases PGD steps"],
    follow: ["How does EOT work?", "What would convince you the defense works?", "When is a certified defense preferable?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "You are responsible for a traffic-sign recognition module in a driver-assistance system. How do you assess and mitigate adversarial risk?",
    model: `<ul>
<li><b>Threat model:</b> physical attackers (stickers, graffiti, patches), no access to the model; possibly projected light; consider natural errors too.</li>
<li><b>Assessment:</b> red-team with physical attacks optimized via EOT on surrogate and (worst-case) white-box models; evaluate across distance, angle, lighting, weather; measure attack success and detection of anomalies.</li>
<li><b>Model-level:</b> adversarial training with patch/occlusion threat models, data augmentation for occlusion, ensembles; certified patch defenses where feasible.</li>
<li><b>System-level:</b> temporal consistency across frames, multi-camera views, HD map priors and speed-limit databases, plausibility checks (a 120 sign in a residential area), conservative fallback behavior, driver alerts.</li>
<li><b>Process:</b> safety case documentation, monitoring and incident reporting, periodic re-assessment.</li>
</ul>`,
    must: ["Physical threat model", "Realistic evaluation", "System-level mitigations"],
    nice: ["Model-level defenses", "Map/temporal priors"],
    senior: ["Safety case and process", "Cost-benefit of robustness"],
    flags: ["Only proposes L∞ adversarial training", "Ignores natural failures"],
    follow: ["How would you test projected-light attacks?", "What metrics go into the safety case?", "How do you handle conflicting map and camera inputs?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l02",
  setup() {
    Lin.init(); Adv.init();
    Course.onTheme(() => { Lin.render(); Adv.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
