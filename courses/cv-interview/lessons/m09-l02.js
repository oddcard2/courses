/* Lesson 9.2 · Adversarial examples */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
/* SVG text: fill and size go into an inline style, because the engine's svg.diag text rule overrides attributes */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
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
const mixRGB = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
const rgbStr = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const legend = (items) => items.map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:${dash ? "2px dashed" : "3px solid"} ${c}"></i>${l}</span>`).join("");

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
  function compute(dd, eps, margin) { const L1 = l1(dd), e = eps / 255; return { L1, worst: e * L1, rnd: e, ratio: L1, epsFlip: 255 * margin / L1, expect: e * Math.sqrt(2 * dd / Math.PI), l2: e * Math.sqrt(dd) }; }
  function render() {
    const eps = +$("#v92linE").value, margin = +$("#v92linM").value;
    $("#v92linEOut").textContent = eps % 1 ? eps.toFixed(2) : eps; $("#v92linMOut").textContent = margin.toFixed(1);
    const R = compute(d, eps, margin), e = eps / 255;
    const svg = $("#v92linSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), cW = css("--accent"), cR = css("--hot"), cM = css("--bad");
    const X0 = 60, X1 = 640, Y0 = 20, Y1 = 200, lx0 = 0, lx1 = 6, ly0 = -5, ly1 = 3;
    const sx = l => X0 + (X1 - X0) * (l - lx0) / (lx1 - lx0), sy = l => Y1 - (Y1 - Y0) * (Math.max(ly0, Math.min(ly1, l)) - ly0) / (ly1 - ly0);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    for (let k = ly0; k <= ly1; k++) { svgEl("line", { x1: X0, x2: X1, y1: sy(k), y2: sy(k), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(k) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, "1e" + k); }
    for (let k = 0; k <= 6; k++) txt(svg, { x: sx(k), y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, k === 0 ? "1" : "1e" + k);
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 12, fill: mu }, "input dimension d (log scale)");
    txt(svg, { x: X0 + 6, y: Y0 + 14, "font-size": 12, fill: mu }, "logit change (log scale)");
    const ym = Math.log10(margin);
    svgEl("line", { x1: X0, x2: X1, y1: sy(ym), y2: sy(ym), stroke: cM, "stroke-width": 1.4, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X0 + 6, y: sy(ym) - 5, "font-size": 11, fill: cM }, "margin " + margin.toFixed(1));
    let p = ""; for (let i = 0; i <= 120; i++) { const l = 6 * i / 120, v = e * Math.sqrt(2 * Math.pow(10, l) / Math.PI); p += (i ? "L" : "M") + sx(l).toFixed(1) + "," + sy(Math.log10(v)).toFixed(1); }
    svgEl("path", { d: p, fill: "none", stroke: cW, "stroke-width": 2.2 }, svg);
    svgEl("line", { x1: X0, x2: X1, y1: sy(Math.log10(e)), y2: sy(Math.log10(e)), stroke: cR, "stroke-width": 2, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: X1 - 6, y: sy(Math.log10(e)) + 14, "text-anchor": "end", "font-size": 11, fill: cR }, "random ±ε noise (std)");
    txt(svg, { x: sx(2.3), y: sy(Math.log10(e * Math.sqrt(2 * 10 ** 2.3 / Math.PI))) - 9, "text-anchor": "end", "font-size": 11, fill: cW }, "worst case ε·‖w‖₁");
    [[784, "MNIST"], [3072, "CIFAR"], [150528, "224²"]].forEach(([dd, lab]) => { const x = sx(Math.log10(dd)); svgEl("line", { x1: x, x2: x, y1: Y0, y2: Y1, stroke: line }, svg); txt(svg, { x: x + 3, y: Y1 - 6, "font-size": 10, fill: mu }, lab); });
    svgEl("circle", { cx: sx(Math.log10(d)), cy: sy(Math.log10(R.worst)), r: 5, fill: cW, stroke: css("--surface"), "stroke-width": 1.5 }, svg);
    $("#v92linRes").innerHTML = resCells([
      ["‖w‖₁ (sampled, ‖w‖₂ = 1)", R.L1.toFixed(1), `expected √(2d/π) = ${Math.sqrt(2 * d / Math.PI).toFixed(1)}`],
      ["Worst-case logit change", R.worst.toFixed(3), `ε‖w‖₁ with ε = ${eps}/255`],
      ["Random-noise change (std)", R.rnd.toFixed(4), `${R.ratio.toFixed(0)}× smaller than worst case`],
      ["ε needed to flip", R.epsFlip >= 255 ? "> 255/255 (impossible)" : R.epsFlip.toFixed(2) + "/255", `margin ${margin.toFixed(1)} / ‖w‖₁`],
      ["L2 attack, same length", R.l2.toFixed(3), `‖δ‖₂ = ε√d, gain ε√d‖w‖₂`]
    ]);
    return R;
  }
  function init() { segInit("v92linD", d, v => { d = v; render(); }); ["#v92linE", "#v92linM"].forEach(s => $(s).addEventListener("input", render)); render(); }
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
    const eps = +$("#v92pgdE").value; $("#v92pgdEOut").textContent = eps.toFixed(3).replace(/0$/, "");
    const svg = $("#v92pgdSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), C0 = css("--accent"), C1 = css("--hot"), CS = css("--bad"), CA = css("--good"), PALc = [C0, C1];
    if (!nets) { txt(svg, { x: 20, y: 40, "font-size": 12, fill: mu }, "training both models in your browser…"); $("#v92pgdRes").innerHTML = ""; return null; }
    const n = nets[model], steps = attack ? 10 : 1;
    const c0 = rgbOf("--accent"), c1 = rgbOf("--hot"), bg = rgbOf("--surface"), GW = 80, GH = 50;
    const url = imgFrom(GW, GH, (i, j) => { const x = [DX0 + (i + 0.5) * (DX1 - DX0) / GW, DY1 - (j + 0.5) * (DY1 - DY0) / GH], p = 1 / (1 + Math.exp(-fwd(n, x).z)), c = p > 0.5 ? c1 : c0, a = 0.10 + 0.22 * Math.abs(2 * p - 1);
      return mixRGB(bg, c, a); });
    svgEl("image", { x: PX, y: PY, width: (DX1 - DX0) * SC, height: (DY1 - DY0) * SC, href: url, preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: PX, y: PY, width: (DX1 - DX0) * SC, height: (DY1 - DY0) * SC, fill: "none", stroke: line }, svg);
    const ev = evalAt(n, eps, steps);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "v92pgdClip" }, defs); svgEl("rect", { x: PX, y: PY, width: (DX1 - DX0) * SC, height: (DY1 - DY0) * SC }, cp);
    const g = svgEl("g", { "clip-path": "url(#v92pgdClip)" }, svg);
    for (let i = 0; i < 200; i++) { const [x, y] = toS(te.X[i]), col = PALc[te.Y[i]];
      if (ev.flips[i]) { svgEl("path", { d: `M${x - 3.5},${y - 3.5}L${x + 3.5},${y + 3.5}M${x - 3.5},${y + 3.5}L${x + 3.5},${y - 3.5}`, stroke: col, "stroke-width": 2 }, g); }
      else svgEl("circle", { cx: x, cy: y, r: 3, fill: col, opacity: 0.8 }, g); }
    if (sel >= 0) { const x0 = te.X[sel], [sx0, sy0] = toS(x0), path = [];
      pgd(n, x0, te.Y[sel], eps, steps, path);
      svgEl("rect", { x: sx0 - eps * SC, y: sy0 - eps * SC, width: 2 * eps * SC, height: 2 * eps * SC, fill: "none", stroke: ink, "stroke-width": 1.4, "stroke-dasharray": "3 2" }, g);
      svgEl("path", { d: path.map((p, k) => { const s = toS(p); return (k ? "L" : "M") + s[0].toFixed(1) + "," + s[1].toFixed(1); }).join(""), fill: "none", stroke: ink, "stroke-width": 1.6 }, g);
      const end = toS(path[path.length - 1]); svgEl("circle", { cx: end[0], cy: end[1], r: 4, fill: "none", stroke: ink, "stroke-width": 2 }, g);
      svgEl("circle", { cx: sx0, cy: sy0, r: 5, fill: PALc[te.Y[sel]], stroke: ink, "stroke-width": 2 }, g); }
    txt(svg, { x: PX, y: 20, "font-size": 12, fill: mu }, (model ? "adversarially trained" : "standard") + " · crosses: flipped by " + (attack ? "PGD" : "FGSM") + " · click a point");
    /* curves */
    const CX0 = 425, CX1 = 665, CY0 = 30, CY1 = 250, sxe = e => CX0 + (CX1 - CX0) * e / 0.3, sya = a => CY1 - (CY1 - CY0) * a;
    svgEl("rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CY1 - CY0, fill: "none", stroke: line }, svg);
    [0, 0.25, 0.5, 0.75, 1].forEach(a => { svgEl("line", { x1: CX0, x2: CX1, y1: sya(a), y2: sya(a), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: CX0 - 4, y: sya(a) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, Math.round(100 * a) + "%"); });
    [0, 0.1, 0.2, 0.3].forEach(e => txt(svg, { x: sxe(e), y: CY1 + 14, "text-anchor": "middle", "font-size": 11, fill: mu }, String(e)));
    txt(svg, { x: (CX0 + CX1) / 2, y: CY1 + 30, "text-anchor": "middle", "font-size": 11, fill: mu }, "ε");
    txt(svg, { x: CX0, y: 20, "font-size": 11, fill: mu }, "test accuracy under attack");
    [0, 1].forEach(mi => [0, 1].forEach(ai => { const col = mi ? CA : CS;
      svgEl("path", { d: EGRID.map((e, k) => (k ? "L" : "M") + sxe(e).toFixed(1) + "," + sya(curves[mi][ai][k]).toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": mi === model ? 2.4 : 1.4, "stroke-dasharray": ai ? "" : "5 4", opacity: mi === model ? 1 : 0.6 }, svg); }));
    [[CS, "standard", ""], [CA, "adv. trained", ""], [mu, "solid PGD, dashed FGSM", "5 4"]].forEach(([col, lab], k) => { const y = sya(0.3) - 18 * k;
      if (k < 2) svgEl("line", { x1: CX0 + 10, x2: CX0 + 28, y1: y - 4, y2: y - 4, stroke: col, "stroke-width": 2.4 }, svg);
      txt(svg, { x: CX0 + (k < 2 ? 33 : 10), y, "font-size": 11, fill: col }, lab); });
    svgEl("line", { x1: sxe(eps), x2: sxe(eps), y1: CY0, y2: CY1, stroke: ink, "stroke-dasharray": "2 2" }, svg);
    svgEl("circle", { cx: sxe(eps), cy: sya(ev.acc), r: 4.5, fill: model ? CA : CS }, svg);
    const clean = evalAt(n, 0, 1).acc, other = evalAt(nets[1 - model], eps, steps).acc;
    $("#v92pgdRes").innerHTML = resCells([
      ["Clean test accuracy", (100 * clean).toFixed(1) + "%", model ? "adversarially trained" : "standard training"],
      [`Under ${attack ? "PGD-10" : "FGSM"}, ε = ${eps}`, (100 * ev.acc).toFixed(1) + "%", `other model: ${(100 * other).toFixed(1)}%`],
      ["Points flipped", String(ev.flips.filter(Boolean).length), "of 400 test points"],
      ["Training cost", model ? "≈ 4×" : "1×", model ? "3 PGD steps + 1 update per epoch" : "one forward/backward per point"]
    ]);
    return { acc: ev.acc, clean, other, curves };
  }
  function init() {
    segInit("v92pgdM", model, v => { model = v; render(); });
    segInit("v92pgdA", attack, v => { attack = v; render(); });
    /* keyboard route to other points: cycle through test points near the boundary of the standard model */
    $("#v92pgdNext").addEventListener("click", () => { if (!nets) return; const cand = []; for (let i = 0; i < 200; i++) { const z = Math.abs(fwd(nets[0], te.X[i]).z); if (z < 2.5) cand.push(i); } if (!cand.length) return; const k = cand.indexOf(sel); sel = cand[(k + 1) % cand.length]; render(); });
    $("#v92pgdE").addEventListener("input", render);
    const svg = $("#v92pgdSvg");
    svg.addEventListener("click", e => { if (!nets) return; const p = svgPt(svg, e); let b = -1, bd = 144;
      for (let i = 0; i < 200; i++) { const s = toS(te.X[i]), dd = (s[0] - p.x) ** 2 + (s[1] - p.y) ** 2; if (dd < bd) { bd = dd; b = i; } } if (b >= 0) { sel = b; render(); } });
    render();
    if (!busy) { busy = true; setTimeout(() => { prepare(); render(); }, 30); }
  }
  return { init, render, prepare: () => prepare(), state: () => ({ nets, curves, sel }) };
})();


/* ================= live lab core (same code as the Node prototype) ================= */
/* core of the 9.2 live lab; pasted verbatim into m09-l02.js */
const LAB = (function () {
  const P = 8, D = P * P, A = 0.3, PRES = 0.7, ETA = 0.03, SIG = 0.15, H = 32, N = 1000, EP = 20, BS = 32, LR = 0.01, K = 7, NTE = 500, NHIST = 200;
  const EG = [0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12, 0.14];
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
  const V = new Float64Array(D), Hb = new Float64Array(D), S = new Float64Array(D);
  for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) { const k = i * P + j; V[k] = (j === 3 || j === 4) ? 1 : 0; Hb[k] = (i === 3 || i === 4) ? 1 : 0; S[k] = (i + j) % 2 ? -1 : 1; }
  function sample(u, g) { const y = u() < 0.5 ? 1 : 0, pres = u() < PRES, x = new Float64Array(D), s = y ? 1 : -1;
    for (let k = 0; k < D; k++) { x[k] = ETA * s * S[k] + SIG * g(); if (pres) x[k] += A * (y ? V[k] : Hb[k]); } return { x, y, pres }; }
  function makeNet(seed) { const g = gauss(rngU(seed)); const n = { W1: Float64Array.from({ length: H * D }, () => g() * Math.sqrt(2 / D)), b1: new Float64Array(H), w2: Float64Array.from({ length: H }, () => g() * Math.sqrt(1 / H)), b2: new Float64Array(1) };
    n.keys = ["W1", "b1", "w2", "b2"]; n.m = n.keys.map(k => new Float64Array(n[k].length)); n.v = n.keys.map(k => new Float64Array(n[k].length)); n.t = 0; return n; }
  function fwd(n, x) { const a = new Float64Array(H); let z = n.b2[0];
    for (let h = 0; h < H; h++) { let s = n.b1[h]; const o = h * D; for (let k = 0; k < D; k++) s += n.W1[o + k] * x[k]; a[h] = s; if (s > 0) z += n.w2[h] * s; } return { a, z }; }
  /* gradient of the logistic loss with respect to the input; adds parameter gradients to G if given */
  function back(n, x, y, G, scale) { const f = fwd(n, x), p = 1 / (1 + Math.exp(-f.z)), dz = (p - y) * scale, gx = new Float64Array(D);
    if (G) G.b2[0] += dz;
    for (let h = 0; h < H; h++) { if (f.a[h] <= 0) continue; if (G) G.w2[h] += dz * f.a[h]; const d = dz * n.w2[h], o = h * D;
      if (G) { G.b1[h] += d; for (let k = 0; k < D; k++) G.W1[o + k] += d * x[k]; } for (let k = 0; k < D; k++) gx[k] += d * n.W1[o + k]; }
    return gx; }
  /* L-infinity attack: steps of size alpha on the sign of the gradient, projected on the eps-box; rs = random start */
  function attack(n, x, y, eps, steps, u, alpha, rs) { const xa = Float64Array.from(x); if (eps <= 0) return xa;
    if (rs) for (let k = 0; k < D; k++) xa[k] += eps * (2 * u() - 1);
    for (let s = 0; s < steps; s++) { const g = back(n, xa, y, null, 1); for (let k = 0; k < D; k++) { const v = xa[k] + alpha * Math.sign(g[k]); xa[k] = Math.min(x[k] + eps, Math.max(x[k] - eps, v)); } }
    return xa; }
  const fgsm = (n, x, y, eps) => attack(n, x, y, eps, 1, null, eps, false);
  const pgd = (n, x, y, eps, u) => attack(n, x, y, eps, 10, u, 0.25 * eps, true);
  function adam(n, G) { n.t++; const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** n.t, c2 = 1 - b2 ** n.t;
    n.keys.forEach((k, i) => { const w = n[k], g = G[k], m = n.m[i], v = n.v[i]; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= LR * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } }); }
  const pred = (n, x) => fwd(n, x).z > 0 ? 1 : 0;
  function acc(n, set, eps, kind, u) { let ok = 0; for (const e of set) { const xa = eps <= 0 ? e.x : kind === "fgsm" ? fgsm(n, e.x, e.y, eps) : pgd(n, e.x, e.y, eps, u); if (pred(n, xa) === e.y) ok++; } return ok / set.length; }
  /* a training run: 3 models (standard, FGSM, PGD-7) on the same batches; call epoch() EP times, then finish() */
  function Run(seed, epsTr) {
    const du = rngU(seed * 7 + 3), dg = gauss(rngU(seed * 11 + 5));
    this.tr = []; this.te = []; for (let i = 0; i < N; i++) this.tr.push(sample(du, dg)); for (let i = 0; i < NTE; i++) this.te.push(sample(du, dg));
    this.nets = [0, 1, 2].map(() => makeNet(seed * 13 + 1));
    this.au = rngU(seed * 5 + 9); this.eu = rngU(seed * 3 + 2); this.ou = rngU(seed * 17 + 4);
    this.eps = epsTr; this.ep = 0; this.b = 0; this.order = null;
    this.hist = this.nets.map(n => [[0, acc(n, this.te.slice(0, NHIST), 0), acc(n, this.te.slice(0, NHIST), epsTr, "pgd", this.eu)]]);
    this.curves = null;
  }
  /* one minibatch for all three models; returns true when an epoch ends */
  Run.prototype.batch = function () {
    if (this.b === 0) { const o = [...Array(N).keys()]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(this.ou() * (i + 1)); const t = o[i]; o[i] = o[j]; o[j] = t; } this.order = o; }
    const bs = Math.min(BS, N - this.b), eps = this.eps;
    this.nets.forEach((n, mi) => { const G = { W1: new Float64Array(H * D), b1: new Float64Array(H), w2: new Float64Array(H), b2: new Float64Array(1) };
      for (let q = this.b; q < this.b + bs; q++) { const e = this.tr[this.order[q]]; let x = e.x;
        if (mi === 1) x = fgsm(n, e.x, e.y, eps); else if (mi === 2) x = attack(n, e.x, e.y, eps, K, this.au, 2.5 * eps / K, true);
        back(n, x, e.y, G, 1 / bs); }
      adam(n, G); });
    this.b += bs;
    if (this.b >= N) { this.b = 0; this.ep++; const hs = this.te.slice(0, NHIST);
      this.nets.forEach((n, mi) => this.hist[mi].push([this.ep, acc(n, hs, 0), acc(n, hs, eps, "pgd", this.eu)])); return true; }
    return false;
  };
  /* final evaluation in small steps (one model, one attack, one eps each), so a page can spread it over frames */
  Run.prototype.finishStep = function () {
    if (!this.tasks) { this.tasks = []; this.curves = this.nets.map(() => ({ pgd: [], fgsm: [] })); for (let mi = 0; mi < 3; mi++) { EG.forEach((e, ei) => this.tasks.push(["pgd", mi, ei])); EG.forEach((e, ei) => this.tasks.push(["fgsm", mi, ei])); } this.ti = 0; }
    if (this.ti < this.tasks.length) { const [k, mi, ei] = this.tasks[this.ti++]; this.curves[mi][k][ei] = acc(this.nets[mi], this.te, EG[ei], k, this.eu); }
    if (this.ti >= this.tasks.length && !this.align) {
      /* share of each model's PGD perturbation that points along the texture against the label (1 = all of it), over 100 test images */
      this.align = this.nets.map(n => { let t = 0; for (const e of this.te.slice(0, 100)) { const xa = pgd(n, e.x, e.y, this.eps, this.eu), s = e.y ? 1 : -1; let v = 0; for (let k = 0; k < D; k++) v += -s * S[k] * (xa[k] - e.x[k]); t += v / (this.eps * D); } return t / 100; });
      return true; }
    return !!this.align;
  };
  Run.prototype.finish = function () { while (!this.finishStep()); };
  return { P, D, A, PRES, ETA, SIG, H, N, EP, BS, LR, K, NTE, NHIST, EG, V, Hb, S, rngU, gauss, sample, fwd, back, fgsm, pgd, Run, acc, pred };
})();

/* ================= live lab: standard, FGSM and PGD training ================= */
const Lab = (function () {
  const NAMES = ["Standard", "FGSM-trained", "PGD-trained"], COLS = ["--hot", "--accent", "--good"];
  let eps = 0.06, seed = 1, run = null, phase = "idle", raf = 0, t0 = 0, tDone = 0, mapIdx = -1, lastMark = "";
  function reset() {
    stop(); run = new LAB.Run(seed, eps); phase = "idle"; tDone = 0;
    mapIdx = run.te.findIndex(e => e.pres && e.y === 1);
    render();
  }
  function frame() {
    const ts = performance.now();
    while (performance.now() - ts < 14) {
      if (phase === "train") { if (run.ep < LAB.EP) run.batch(); else phase = "eval"; }
      else if (phase === "eval") { if (run.finishStep()) { phase = "done"; tDone = (performance.now() - t0) / 1000; break; } }
      else break;
    }
    /* redraw only when something visible changed: a new epoch, a few more evaluation steps, or the end */
    const mark = phase + ":" + run.ep + ":" + Math.floor((run.ti || 0) / 4);
    if (mark !== lastMark) { lastMark = mark; render(); }
    if (phase === "train" || phase === "eval") raf = requestAnimationFrame(frame); else { raf = 0; $("#v92labRun").textContent = "Train again"; }
  }
  function start() { if (phase === "done") reset(); phase = "train"; lastMark = ""; render(); t0 = performance.now(); $("#v92labRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (phase === "train" || phase === "eval") phase = "idle"; const b = $("#v92labRun"); if (b) b.textContent = "Train"; }

  function axes(svg, x0, x1, y0, y1, xt, xs, title, xlab) {
    const mu = css("--muted"), line = css("--line");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, title);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { const y = y1 - v * (y1 - y0); svgEl("line", { x1: x0, x2: x1, y1: y, y2: y, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 5, y: y + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    xt.forEach(v => txt(svg, { x: xs(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, xlab);
    svgEl("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: "none", stroke: mu, "stroke-width": 0.6 }, svg);
  }
  const path = (pts, col, dash, w, svg) => { if (pts.length < 2) return; svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": w || 2, "stroke-dasharray": dash ? "5 4" : "", "stroke-linejoin": "round" }, svg); };

  function render() {
    if (!run) return;
    const cols = COLS.map(c => css(c)), mu = css("--muted"), ink = css("--ink");
    /* per-epoch history */
    let svg = $("#v92labHist"); svg.innerHTML = "";
    const x0 = 42, x1 = 350, y0 = 24, y1 = 196, X = v => x0 + v / LAB.EP * (x1 - x0), Y = v => y1 - v * (y1 - y0);
    axes(svg, x0, x1, y0, y1, [0, 5, 10, 15, 20], X, `accuracy during training (PGD at ε = ${eps})`, "epoch");
    run.hist.forEach((h, mi) => { path(h.map(p => [X(p[0]), Y(p[1])]), cols[mi], true, 1.5, svg); path(h.map(p => [X(p[0]), Y(p[2])]), cols[mi], false, 2.2, svg); });
    /* final curves */
    svg = $("#v92labCurve"); svg.innerHTML = "";
    const emax = LAB.EG[LAB.EG.length - 1], XE = v => x0 + v / emax * (x1 - x0);
    axes(svg, x0, x1, y0, y1, [0, 0.04, 0.08, 0.12], XE, "after training: accuracy under attack", "attack ε");
    svgEl("line", { x1: XE(eps), x2: XE(eps), y1: y0, y2: y1, stroke: ink, "stroke-dasharray": "2 3" }, svg);
    if (run.curves) run.curves.forEach((c, mi) => {
      const pg = [], fg = []; LAB.EG.forEach((e, i) => { if (c.pgd[i] !== undefined) pg.push([XE(e), Y(c.pgd[i])]); if (c.fgsm[i] !== undefined) fg.push([XE(e), Y(c.fgsm[i])]); });
      path(fg, cols[mi], true, 1.5, svg); path(pg, cols[mi], false, 2.2, svg); });
    else txt(svg, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n" }, "shown after training");
    $("#v92labLeg").innerHTML = legend(NAMES.map((n, i) => [n, cols[i]]).concat([["solid: PGD · dashed: clean (left), FGSM (right)", mu, 1]]));
    /* perturbation maps */
    drawMaps();
    /* status and results */
    const st = phase === "train" ? `Training: epoch ${run.ep + 1} of ${LAB.EP}` : phase === "eval" ? "Evaluating attacks…" : phase === "done" ? `Done in ${tDone.toFixed(1)} s · seed ${seed}` : `Seed ${seed} · press Train`;
    $("#v92labStat").textContent = st;
    const ie = LAB.EG.indexOf(eps), done = phase === "done";
    $("#v92labRes").innerHTML = resCells(run.nets.map((n, mi) => {
      const h = run.hist[mi][run.hist[mi].length - 1];
      return done ? [NAMES[mi] + ` · PGD at ${eps}`, pct(run.curves[mi].pgd[ie]), `clean ${pct(run.curves[mi].pgd[0])} · FGSM ${pct(run.curves[mi].fgsm[ie])} · texture share ${run.align[mi].toFixed(2)}`]
        : [NAMES[mi] + ` · PGD at ${eps}`, pct(h[2]), `clean ${pct(h[1])} (200 test images)`];
    }).concat([["Training cost", "1× · 2× · 8×", "forward–backward passes per image"]]));
  }
  function drawMaps() {
    const svg = $("#v92labMap"); svg.innerHTML = "";
    const bg = rgbOf("--surface"), neg = rgbOf("--accent"), pos = rgbOf("--hot"), line = css("--line");
    const e = run.te[mapIdx], C = 13, P = LAB.P, u = LAB.rngU(4242);
    const panels = [{ v: e.x, r: 0.45, t: "test image (class 1)" }].concat(run.nets.map((n, mi) => { const xa = LAB.pgd(n, e.x, e.y, eps, u); return { v: xa.map((a, k) => a - e.x[k]), r: eps, t: NAMES[mi] + " · δ" }; }));
    panels.forEach((pn, i) => {
      const ox = 14 + (i % 2) * 166, oy = 26 + Math.floor(i / 2) * 150;
      txt(svg, { x: ox, y: oy - 9, class: "rs-n" }, pn.t);
      for (let r = 0; r < P; r++) for (let c = 0; c < P; c++) { const v = pn.v[r * P + c], t = Math.min(1, Math.abs(v) / pn.r);
        svgEl("rect", { x: ox + c * C, y: oy + r * C, width: C, height: C, fill: rgbStr(mixRGB(bg, v < 0 ? neg : pos, t)) }, svg); }
      svgEl("rect", { x: ox, y: oy, width: P * C, height: P * C, fill: "none", stroke: line }, svg);
      if (i) txt(svg, { x: ox, y: oy + P * C + 16, class: "rs-n" }, `range ±${eps}`); else txt(svg, { x: ox, y: oy + P * C + 16, class: "rs-n" }, "range ±0.45");
    });
  }
  function init() {
    segInit("v92labE", eps, v => { eps = v; reset(); });
    $("#v92labRun").addEventListener("click", () => { if (!raf) start(); });
    $("#v92labSeed").addEventListener("click", () => { seed++; reset(); start(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, state: () => ({ run, phase, seed, eps }) };
})();

/* ================= gradient-masking core ================= */
/* gradient-masking demo core: logistic regression on the lab's toy images, two "defenses", three attacks */
const MASK = (function (L) {
  const D = L.D, Q = 0.1, T = 1000, NTR = 1000, NTE = 400;
  const EG = [0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12, 0.16, 0.2, 0.3];
  let w, b, te, ws, bs;
  /* logistic regression by full-batch gradient descent */
  function logreg(tr) { const v = new Float64Array(D); let c = 0; const lr = 0.5, n = tr.length;
    for (let it = 0; it < 300; it++) { const gw = new Float64Array(D); let gb = 0;
      for (const e of tr) { let z = c; for (let k = 0; k < D; k++) z += v[k] * e.x[k]; const d = 1 / (1 + Math.exp(-z)) - e.y; gb += d; for (let k = 0; k < D; k++) gw[k] += d * e.x[k]; }
      c -= lr * gb / n; for (let k = 0; k < D; k++) v[k] -= lr * (gw[k] / n + 1e-3 * v[k]); }
    return [v, c]; }
  function fit() { const u = L.rngU(901), g = L.gauss(L.rngU(902)); const tr = []; for (let i = 0; i < NTR; i++) tr.push(L.sample(u, g)); te = []; for (let i = 0; i < NTE; i++) te.push(L.sample(u, g));
    [w, b] = logreg(tr);
    const u2 = L.rngU(903), g2 = L.gauss(L.rngU(904)), tr2 = []; for (let i = 0; i < 50; i++) tr2.push(L.sample(u2, g2));
    [ws, bs] = logreg(tr2); /* the attacker's own surrogate: same task, its own 50 images */ }
  const quant = x => x.map(v => Q * Math.round(v / Q));
  const lin = x => { let z = b; for (let k = 0; k < D; k++) z += w[k] * x[k]; return z; };
  /* the logit each pipeline outputs; def 0 none, 1 quantize, 2 saturate (logit times T) */
  const logit = (def, x) => def === 1 ? lin(quant(x)) : def === 2 ? T * lin(x) : lin(x);
  /* input gradient of the cross-entropy loss as an attacker computes it; mode "true" (exact), "adaptive" (BPDA or margin loss) */
  function grad(def, x, y, mode) { const s = y ? 1 : -1;
    if (def === 1) { if (mode === "true") return new Float64Array(D); /* rounding has zero derivative almost everywhere */
      const z = lin(quant(x)), d = 1 / (1 + Math.exp(-z)) - y; return w.map(v => d * v); /* BPDA: identity in the backward pass */ }
    if (def === 2) { if (mode === "true") { const z = T * lin(x), d = 1 / (1 + Math.exp(-z)) - y; return w.map(v => d * T * v); }
      return w.map(v => -s * v); /* margin (logit) loss, as Carlini and Wagner: no softmax, no saturation */ }
    if (def === 3) { let z = bs; for (let k = 0; k < D; k++) z += ws[k] * x[k]; const d = 1 / (1 + Math.exp(-z)) - y; return ws.map(v => d * v); }
    const z = lin(x), d = 1 / (1 + Math.exp(-z)) - y; return w.map(v => d * v); }
  function pgd(def, x, y, eps, mode, u) { const xa = Float64Array.from(x); if (eps <= 0) return xa; for (let k = 0; k < D; k++) xa[k] += eps * (2 * u() - 1);
    const al = 0.25 * eps; for (let s = 0; s < 10; s++) { const g = grad(def, xa, y, mode); for (let k = 0; k < D; k++) xa[k] = Math.min(x[k] + eps, Math.max(x[k] - eps, xa[k] + al * Math.sign(g[k]))); } return xa; }
  /* accuracy of pipeline def against an attack: "pgd" (exact gradient), "adaptive", "transfer" (PGD on the undefended model) */
  function acc(def, atk, eps, seed) { const u = L.rngU(seed || 77); let ok = 0;
    for (const e of te) { const xa = atk === "transfer" ? pgd(3, e.x, e.y, eps, "true", u) : pgd(def, e.x, e.y, eps, atk === "pgd" ? "true" : "adaptive", u); if ((logit(def, xa) > 0 ? 1 : 0) === e.y) ok++; }
    return ok / te.length; }
  function zeroGradShare(def) { let z = 0; for (const e of te) { const g = grad(def, e.x, e.y, "true"); if (g.every(v => v === 0)) z++; } return z / te.length; }
  return { fit, acc, EG, Q, T, zeroGradShare, get w() { return w; }, get te() { return te; } };
})(LAB);

/* ================= gradient-masking demo ================= */
const Mask = (function () {
  const DEF = ["no defense", "input quantization", "logit scaling ×1000"];
  const ATK = [["PGD, true gradient", "PGD, true gradient", "PGD, true gradient"], ["PGD", "BPDA (identity backward)", "margin loss (C&W)"], ["transfer from surrogate", "transfer from surrogate", "transfer from surrogate"]];
  const KEYS = ["pgd", "adaptive", "transfer"], COLS = ["--bad", "--good", "--accent"];
  let def = 1, ready = false; const cache = {};
  function curves(d) { if (!cache[d]) cache[d] = KEYS.map(k => MASK.EG.map(e => MASK.acc(d, k, e))); return cache[d]; }
  function render() {
    const eps = +$("#v92mskE").value; $("#v92mskEOut").textContent = eps.toFixed(2);
    const svg = $("#v92mskSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), cols = COLS.map(c => css(c));
    if (!ready) { txt(svg, { x: 20, y: 40, class: "rs-n" }, "training the classifier…"); return null; }
    const C = curves(def), X0 = 50, X1 = 420, Y0 = 26, Y1 = 214, emax = 0.3, X = e => X0 + e / emax * (X1 - X0), Y = v => Y1 - v * (Y1 - Y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "test accuracy under attack · " + DEF[def]);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(100 * v) + "%"); });
    [0, 0.1, 0.2, 0.3].forEach(e => txt(svg, { x: X(e), y: Y1 + 15, "text-anchor": "middle", class: "rs-n" }, String(e)));
    txt(svg, { x: X1, y: Y1 + 30, "text-anchor": "end", class: "rs-n" }, "attack ε");
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: mu, "stroke-width": 0.6 }, svg);
    svgEl("line", { x1: X(eps), x2: X(eps), y1: Y0, y2: Y1, stroke: ink, "stroke-dasharray": "2 3" }, svg);
    C.forEach((c, k) => { svgEl("path", { d: MASK.EG.map((e, i) => (i ? "L" : "M") + X(e).toFixed(1) + " " + Y(c[i]).toFixed(1)).join(""), fill: "none", stroke: cols[k], "stroke-width": 2.2, "stroke-dasharray": k === 2 ? "5 4" : "" }, svg); });
    /* legend on the right */
    ATK.forEach((a, k) => { const y = 60 + 26 * k; svgEl("line", { x1: 440, x2: 466, y1: y - 4, y2: y - 4, stroke: cols[k], "stroke-width": 2.4, "stroke-dasharray": k === 2 ? "5 4" : "" }, svg); txt(svg, { x: 472, y, class: "rs-n" }, a[def]); });
    txt(svg, { x: 440, y: 150, class: "rs-n" }, "the vertical line is the ε");
    txt(svg, { x: 440, y: 166, class: "rs-n" }, "chosen with the slider");
    const at = k => { const key = def + ":" + k + ":" + eps; if (!(key in cache)) cache[key] = MASK.acc(def, KEYS[k], eps); return cache[key]; };
    if (!(("z" + def) in cache)) cache["z" + def] = MASK.zeroGradShare(def);
    const z = cache["z" + def];
    const vals = [0, 1, 2].map(at), clean = C[0][0];
    const flag = def && vals[0] - Math.min(vals[1], vals[2]) > 0.1 ? "red flag: another attack does much better than PGD" : "attacks agree";
    $("#v92mskRes").innerHTML = resCells([
      ["Clean accuracy", pct(clean), DEF[def]],
      [ATK[0][def], pct(vals[0]), `at ε = ${eps.toFixed(2)} · zero gradient on ${pct(z)} of images`],
      [ATK[1][def], pct(vals[1]), "adaptive attack"],
      [ATK[2][def], pct(vals[2]), "surrogate trained on 50 images"],
      ["PGD at ε = 0.3", pct(C[0][MASK.EG.length - 1]), flag]
    ]);
    return { clean, vals, z, curves: C };
  }
  function init() {
    segInit("v92mskD", def, v => { def = v; render(); });
    $("#v92mskE").addEventListener("input", render);
    render();
    setTimeout(() => { MASK.fit(); ready = true; render(); }, 40);
  }
  return { init, render };
})();

/* ================= randomized-smoothing math ================= */
/* randomized-smoothing certificate: Clopper-Pearson lower bound and radius */
const RS = (function () {
  function lgamma(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const v of c) s += v / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
  function betacf(a, b, x) { const MAXIT = 300, EPS = 3e-14, FP = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FP) d = FP; d = 1 / d; let h = d;
    for (let m = 1; m <= MAXIT; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break; }
    return h; }
  /* regularized incomplete beta I_x(a, b) */
  function ibeta(x, a, b) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
  /* one-sided Clopper-Pearson lower bound for k successes in n trials at level alpha: the alpha quantile of Beta(k, n - k + 1) */
  function cpLower(k, n, alpha) { if (k <= 0) return 0; if (k >= n) return Math.pow(alpha, 1 / n); let lo = 0, hi = k / n;
    for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (ibeta(mid, k, n - k + 1) < alpha) lo = mid; else hi = mid; } return (lo + hi) / 2; }
  /* inverse standard normal CDF (Acklam), refined by one Newton step with erfc */
  function erfc(x) { const z = Math.abs(x), t = 1 / (1 + 0.5 * z); const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; }
  const Phi = x => 0.5 * erfc(-x / Math.SQRT2);
  function PhiInv(p) { if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00], b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01], c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00], d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pl = 0.02425; let q, r, x;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p <= 1 - pl) { q = p - 0.5; r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    else { q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    return x; }
  /* certificate for observed counts: radius sigma * PhiInv(lower bound), or abstain */
  function certify(k, n, sigma, alpha) { const pl = cpLower(k, n, alpha); return { pl, R: pl > 0.5 ? sigma * PhiInv(pl) : 0, abstain: pl <= 0.5 }; }
  return { cpLower, PhiInv, Phi, certify, ibeta };
})();

/* ================= randomized-smoothing certificate ================= */
const Cert = (function () {
  const NS = [100, 1000, 10000, 100000], ALPHA = 0.001, COLS = ["--muted", "--hot", "--accent", "--good"];
  let sigma = 0.5, n = 100000; const zs = {};
  const radius = (share, nn, s) => { const k = Math.round(share * nn); return RS.certify(k, nn, s, ALPHA); };
  function render() {
    const share = +$("#v92rsP").value; $("#v92rsPo").textContent = share.toFixed(3);
    const svg = $("#v92rsSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), cols = COLS.map(c => css(c));
    const X0 = 50, X1 = 420, Y0 = 26, Y1 = 214, rmax = 4.2 * sigma, X = p => X0 + (p - 0.5) / 0.5 * (X1 - X0), Y = r => Y1 - Math.min(r, rmax) / rmax * (Y1 - Y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, `certified L2 radius, σ = ${sigma}, α = ${ALPHA}`);
    for (let i = 0; i <= 4; i++) { const r = rmax * i / 4; svgEl("line", { x1: X0, x2: X1, y1: Y(r), y2: Y(r), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 5, y: Y(r) + 4, "text-anchor": "end", class: "rs-n" }, r.toFixed(2)); }
    [0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(p => txt(svg, { x: X(p), y: Y1 + 15, "text-anchor": "middle", class: "rs-n" }, p.toFixed(1)));
    txt(svg, { x: X1, y: Y1 + 30, "text-anchor": "end", class: "rs-n" }, "share of votes for the top class");
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: mu, "stroke-width": 0.6 }, svg);
    /* exact-probability curve */
    let d = ""; for (let i = 1; i < 200; i++) { const p = 0.5 + 0.5 * i / 200; d += (d ? "L" : "M") + X(p).toFixed(1) + " " + Y(sigma * RS.PhiInv(p)).toFixed(1); }
    svgEl("path", { d, fill: "none", stroke: ink, "stroke-width": 1.4, "stroke-dasharray": "5 4" }, svg);
    /* the curves do not depend on σ except for a factor, so Φ⁻¹ of the bound is computed once per n */
    NS.forEach((nn, k) => { if (!zs[nn]) zs[nn] = Array.from({ length: 201 }, (_, i) => radius(0.5 + 0.5 * i / 200, nn, 1).R);
      let q = ""; for (let i = 0; i <= 200; i++) { const p = 0.5 + 0.5 * i / 200; q += (q ? "L" : "M") + X(p).toFixed(1) + " " + Y(sigma * zs[nn][i]).toFixed(1); }
      svgEl("path", { d: q, fill: "none", stroke: cols[k], "stroke-width": nn === n ? 2.6 : 1.3, opacity: nn === n ? 1 : 0.75 }, svg); });
    const c = radius(share, n, sigma);
    svgEl("circle", { cx: X(share), cy: Y(c.R), r: 4.5, fill: cols[NS.indexOf(n)], stroke: ink, "stroke-width": 1 }, svg);
    NS.forEach((nn, k) => { const y = 50 + 22 * k; svgEl("line", { x1: 440, x2: 466, y1: y - 4, y2: y - 4, stroke: cols[k], "stroke-width": nn === n ? 2.6 : 1.3 }, svg); txt(svg, { x: 472, y, class: "rs-n" }, "n = " + nn.toLocaleString("en-US")); });
    svgEl("line", { x1: 440, x2: 466, y1: 134, y2: 134, stroke: ink, "stroke-width": 1.4, "stroke-dasharray": "5 4" }, svg); txt(svg, { x: 472, y: 138, class: "rs-n" }, "exact probability");
    const k = Math.round(share * n), exact = share > 0.5 && share < 1 ? sigma * RS.PhiInv(share) : share >= 1 ? Infinity : 0, cap = sigma * RS.PhiInv(Math.pow(ALPHA, 1 / n));
    $("#v92rsRes").innerHTML = resCells([
      ["Votes", `${k.toLocaleString("en-US")} of ${n.toLocaleString("en-US")}`, "noisy copies voting for the top class"],
      ["Lower bound p̲_A", c.pl.toFixed(5), "one-sided Clopper–Pearson, α = 0.001"],
      ["Certified radius", c.abstain ? "abstain" : c.R.toFixed(3), c.abstain ? "lower bound ≤ 0.5" : "σ·Φ⁻¹(p̲_A)"],
      ["Radius if p_A were exact", isFinite(exact) ? exact.toFixed(3) : "∞", "σ·Φ⁻¹(share)"],
      ["Largest possible radius", cap.toFixed(3), `${(cap / sigma).toFixed(2)}σ, when all ${n.toLocaleString("en-US")} copies agree`]
    ]);
    return { c, exact, cap };
  }
  function init() {
    segInit("v92rsS", sigma, v => { sigma = v; render(); });
    segInit("v92rsN", n, v => { n = v; render(); });
    $("#v92rsP").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Threat model", "What the attacker may change (L∞ 8/255 or L2 0.5 on CIFAR-10, L∞ 4/255 on ImageNet; patches; text), what they know (white-box, scores, labels, nothing), and the goal (any wrong class or a target)."],
  ["Linearity argument", "ε·sign(w) moves wᵀx by ε‖w‖₁ ≈ ε√(2d/π)‖w‖₂; random ±ε noise by only ε‖w‖₂. At 224²×3, 1/255 per pixel moves a unit-norm logit by 1.21."],
  ["FGSM", "x + ε·sign(∇ₓL): steepest ascent of the linearized loss in the L∞ ball. L2 version: ε·g/‖g‖₂. The gain is ε times the dual norm of the gradient."],
  ["PGD", "δ ← Π(δ + α·sign(∇L)) from a random start, e.g. α = 2/255, 10–20 steps for ε = 8/255, several restarts. The standard first-order attack."],
  ["C&W and DeepFool", "Minimal perturbations. DeepFool: step to the linearized boundary, |f|/‖∇f‖, repeat. C&W: ‖δ‖² + c·margin on logits, tanh for the pixel range."],
  ["Transfer and queries", "Attack a surrogate and send the result; or estimate gradients from scores (NES, SPSA), random search (Square Attack), labels only (boundary attack)."],
  ["Adversarial training", "min_θ E[max_δ L]; Danskin: train on the attacked points. Cost ≈ (K+1)×. Madry CIFAR-10: 87.3% clean, 45.8% under PGD-20 at 8/255."],
  ["Overfitting in robust training", "Catastrophic: FGSM training (zero start or α = 2ε) collapses to 0% PGD accuracy; fix with random start, α = 1.25ε, a PGD check per epoch. Robust: robust test accuracy peaks after the first LR decay; early-stop."],
  ["TRADES and extra data", "Clean CE + β·max KL(f(x)‖f(x')), β = 6: 84.9% clean, 56.6% PGD-20. 50 M generated images (Wang 2023): 93.3% clean, 70.7% AutoAttack."],
  ["Gradient masking", "Shattered, stochastic or vanishing gradients. Break with BPDA, EOT, logit margins, transfer, Square Attack. Athalye 2018: 7 of 9 defenses, 6 broken fully."],
  ["Evaluation", "AutoAttack (APGD-CE, APGD-T, FAB-T, Square), plus an adaptive attack. Accuracy → 0 as ε grows; iterative ≥ one-step; white-box ≥ transfer."],
  ["Randomized smoothing", "R = σΦ⁻¹(p̲_A), Clopper–Pearson bound from n = 100,000 samples, α = 0.001; R ≤ 3.81σ. ImageNet: 49% certified at L2 0.5; 110 s per image."]
];

/* ================= questions ================= */
const QS = [
  { id: "l1", type: "numeric", diff: 2,
    stem: "<p>A linear score w·x with d = 3,072 inputs and |w<sub>i</sub>| = 0.02 for every i. By how much can an L∞ perturbation with ε = 8/255 change the score at most?</p>",
    answer: 1.927, tol: 0.01, unit: "",
    mistakes: { 0.035: "That is ε times the L2 norm of w (0.02·√3072 ≈ 1.11). The L∞ budget pairs with the L1 norm.", 61.44: "That is ‖w‖₁ alone. Multiply by ε = 8/255 ≈ 0.0314.", 0.0314: "That is ε alone, the change of each input, not of the score." },
    explain: "<p>The maximizer is δ = ε·sign(w), and the change is ε‖w‖₁ = (8/255) × 3,072 × 0.02 = 0.0314 × 61.44 ≈ 1.93.</p>" },
  { id: "fgsm", type: "single", diff: 1,
    stem: "<p>FGSM sets δ = ε·sign(∇ₓL). Which optimization problem does this solve exactly?</p>",
    options: [
      ["Maximizing the true loss within the L∞ ball", "Only its linear approximation. For a curved loss the true maximizer can be elsewhere, which is why PGD iterates."],
      ["Maximizing the first-order (linearized) loss within the L∞ ball", "Correct: the maximizer of gᵀδ over ‖δ‖∞ ≤ ε is ε·sign(g)."],
      ["Finding the smallest perturbation that changes the class", "That is the goal of DeepFool or C&W, not of a fixed-budget step."],
      ["Maximizing the linearized loss within the L2 ball", "That would be ε·g/‖g‖₂."]
    ], correct: [1],
    explain: "<p>PGD improves on FGSM by re-linearizing after each small step and projecting back into the ball.</p>" },
  { id: "l2", type: "single", diff: 1,
    stem: "<p>For an L2 threat model with radius ε, the first-order optimal perturbation is:</p>",
    options: [
      ["ε·sign(g)", "That is the L∞ answer; its L2 norm is ε√d, far outside the L2 ball."],
      ["ε·g / ‖g‖₂", "Correct: by Cauchy–Schwarz the gain is at most ε‖g‖₂, reached along g."],
      ["ε·g / ‖g‖₁", "Its L2 norm is ε‖g‖₂/‖g‖₁, smaller than ε: it wastes budget."],
      ["ε on the coordinate with the largest |g<sub>i</sub>|, zero elsewhere", "That is the L1 answer (dual norm L∞)."]
    ], correct: [1],
    explain: "<p>The gain is always ε times the dual norm of the gradient: L∞ ↔ L1, L2 ↔ L2, L1 ↔ L∞.</p>" },
  { id: "pgdsteps", type: "numeric", diff: 1,
    stem: "<p>Adversarial training with 7-step PGD for the inner maximization. Roughly how many times more forward and backward passes per training step does it cost than standard training?</p>",
    answer: 8, tol: 0.1, unit: "×",
    mistakes: { 7: "Add the forward and backward pass of the weight update itself.", 14: "Count each PGD step as one forward plus one backward pass, like a training step." },
    explain: "<p>7 attack steps + 1 training step ≈ 8× the compute. Fast FGSM training with a random start costs 2×.</p>" },
  { id: "mask", type: "multi", diff: 2,
    stem: "<p>Which observations suggest that a defense relies on gradient masking? Select all that apply.</p>",
    options: [
      ["One-step attacks succeed more often than iterative ones", "Correct: an iterative attack can always take the one-step attack's step and continue."],
      ["Transfer attacks from another model succeed more often than white-box attacks", "Correct: the white-box attacker knows strictly more, so it is not using that knowledge."],
      ["Robust accuracy stays well above zero at very large ε", "Correct: with a large enough ε the attacker can turn the image into another class's image."],
      ["More PGD steps lower robust accuracy a little and then plateau", "That is normal convergence, the sign of an honest evaluation."],
      ["Random search finds adversarial examples where gradient attacks fail", "Correct: gradient-free attacks succeeding means the gradients are uninformative."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>These are the sanity checks of Athalye et al. (2018) and of later evaluation guidelines. The masking widget shows two of them on a real model.</p>" },
  { id: "bpda", type: "single", diff: 3,
    stem: "<p>A defense rounds every pixel to 8 levels before the classifier. Plain PGD gets nowhere. How does BPDA attack it?</p>",
    options: [
      ["It removes the rounding at test time", "The attacker cannot change the deployed defense; the attack is judged against the real pipeline."],
      ["It runs the real rounding in the forward pass and treats it as the identity in the backward pass, so the gradient of the classifier at the rounded image guides the attack", "Correct: because rounding is close to the identity, that gradient still points where the loss rises."],
      ["It averages gradients over many random seeds", "That is EOT, the fix for randomized defenses; rounding is deterministic."],
      ["It queries only the predicted labels", "That would be a decision-based attack, which works too but needs many more queries."]
    ], correct: [1],
    explain: "<p>Backward Pass Differentiable Approximation exploits that the preprocessing is approximately the identity. In the widget, BPDA turns the quantized model's 95.3% \"robust\" accuracy at ε = 0.06 back into 67.5%, the same as the undefended model.</p>" },
  { id: "smooth", type: "numeric", diff: 3,
    stem: "<p>Randomized smoothing with σ = 0.5. The lower confidence bound on the top-class probability is p̲<sub>A</sub> = 0.9, and p̄<sub>B</sub> = 1 − p̲<sub>A</sub>. Which L2 radius is certified? (Φ⁻¹(0.9) ≈ 1.2816)</p>",
    answer: 0.641, tol: 0.003, unit: "",
    mistakes: { 0.32: "That is σ/2 · Φ⁻¹(p̲_A); the second term, −Φ⁻¹(p̄_B) = Φ⁻¹(0.9), doubles it.", 1.282: "Multiply by σ = 0.5.", 0.45: "That is σ·p̲_A, not σ·Φ⁻¹(p̲_A)." },
    explain: "<p>R = σ/2 · (Φ⁻¹(0.9) − Φ⁻¹(0.1)) = σ·Φ⁻¹(0.9) = 0.5 × 1.2816 ≈ 0.641.</p>" },
  { id: "cap", type: "numeric", diff: 3,
    stem: "<p>CERTIFY with σ = 0.25, n = 100,000 noisy samples and α = 0.001. All 100,000 samples vote for the top class. Which radius is certified? (α<sup>1/n</sup> = 0.999931 and Φ⁻¹(0.999931) ≈ 3.81.)</p>",
    answer: 0.953, tol: 0.006, unit: "",
    mistakes: { 3.81: "Multiply by σ = 0.25.", 0.476: "With p̄_B = 1 − p̲_A the two halves add up to σ·Φ⁻¹(p̲_A), not σ/2 times it.", 0.25: "The radius is σ times Φ⁻¹ of the bound, not σ itself." },
    explain: "<p>When k = n the Clopper–Pearson lower bound is α<sup>1/n</sup>, so R = 0.25 × 3.81 ≈ 0.95. No base classifier can be certified further with this n and α: the sample size caps the radius at 3.81σ.</p>" },
  { id: "lip", type: "numeric", diff: 2,
    stem: "<p>Each logit of a network is 2-Lipschitz in L2. For an input, the correct-class logit exceeds the runner-up by 1.2. Within which L2 radius is the prediction guaranteed not to change?</p>",
    answer: 0.3, tol: 0.003, unit: "",
    mistakes: { 0.6: "Both logits can move, toward each other, so the margin can shrink by 2L‖δ‖: divide by 2L = 4.", 2.4: "Divide the margin by 2L; do not multiply.", 0.424: "That is m/(√2 L), the bound when the whole logit vector is L-Lipschitz, a different assumption." },
    explain: "<p>margin / (2L) = 1.2 / 4 = 0.3.</p>" },
  { id: "co", type: "single", diff: 3,
    stem: "<p>You train with FGSM from the clean image, step α = 2ε. After epoch 9, FGSM accuracy on training data is 85% and still rising, but a 5-step PGD check on a training batch suddenly reads 0%. What happened, and what do you do?</p>",
    options: [
      ["Robust overfitting; lower the learning rate", "Robust overfitting is a slow decline of robust test accuracy over many epochs. A sudden collapse of PGD accuracy on training data while FGSM accuracy rises is something else."],
      ["Catastrophic overfitting: the model has become robust only at FGSM's own points and its loss is sharply curved inside the ball. Stop at the last good epoch, and restart with a random start and α ≈ 1.25ε, keeping the PGD check", "Correct: Wong et al. (2020) describe this collapse and these fixes; zero-start FGSM training ended at 0% PGD accuracy, early stopping recovered 38.86%."],
      ["The PGD check is broken, because FGSM accuracy is high", "High FGSM accuracy with zero PGD accuracy is exactly the signature of a masked gradient, not of a bug in PGD."],
      ["The model is too small; double its width", "Capacity is not the cause, and wider networks show the same collapse."]
    ], correct: [1],
    explain: "<p>In the live lab at ε = 0.12 you see a milder version: the FGSM-trained model has 80–87% FGSM accuracy but 54–64% PGD accuracy, and its FGSM curve rises with ε.</p>" },
  { id: "trade", type: "single", diff: 2,
    stem: "<p>In the live lab, the PGD-trained model has about 10 points lower clean accuracy than the standard model. Why?</p>",
    options: [
      ["PGD training did not converge in 20 epochs", "Its PGD accuracy has plateaued by the end of training; the gap is not about optimization time."],
      ["The checkerboard texture predicts the label on clean images, but an attacker with ε = 0.06 can reverse it; a model that uses it gains clean accuracy and loses robust accuracy, so robust training learns to ignore it", "Correct: this is the trade-off of Tsipras et al. The perturbation maps show it: 81–94% of the standard model's attack is the reversed texture, 26–35% for the PGD-trained model."],
      ["The adversarial images are mislabelled", "They keep their true labels; the perturbation is too small to change the class."],
      ["Adversarial training always costs exactly 10 points", "The cost depends on the data, the model and the extra data available; 50 M generated images cut it to a few points on CIFAR-10."]
    ], correct: [1],
    explain: "<p>Without the bar (30% of images), only the texture tells the classes apart. The standard model uses it; the robust one does not, because under attack it points the wrong way.</p>" },
  { id: "eval", type: "single", diff: 3,
    stem: "<p>A paper reports 80% robust accuracy at ε = 8/255 on CIFAR-10 for a WRN-28-10 trained without extra data, using 20-step PGD with a fixed start. What is the most important additional evidence to ask for?</p>",
    options: [
      ["Clean accuracy on ImageNet", "A different task does not tell you whether this evaluation was strong enough."],
      ["AutoAttack and an adaptive attack designed for the defense, with restarts, plus accuracy against ε up to large values and a transfer and a gradient-free attack", "Correct: the claim is far above the field (about 57% without extra data, 71% with 50 M generated images, both with much larger networks), so it needs strong evaluation."],
      ["The training loss curve", "Training loss says nothing about the strength of the attack used for evaluation."],
      ["Results under FGSM", "A weaker attack can only report a higher number."]
    ], correct: [1],
    explain: "<p>Extraordinary robustness claims usually come from gradient masking or a weak attack. Ask for the checks first.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This PGD implementation produces adversarial examples that are often outside the allowed L∞ ball. What is wrong?</p><pre><code>x_adv = x + torch.empty_like(x).uniform_(-eps, eps)\nfor _ in range(steps):\n    x_adv.requires_grad_(True)\n    loss = F.cross_entropy(model(x_adv), y)\n    g, = torch.autograd.grad(loss, x_adv)\n    x_adv = (x_adv + alpha * g.sign()).detach()\n    x_adv = x_adv.clamp(0, 1)</code></pre>",
    options: [
      ["The random start must be zero", "Random starts are standard and help; they are inside the ball."],
      ["The projection onto the ε-ball is missing: after each step, clip x_adv to [x − eps, x + eps], then to [0, 1]", "Correct: without it the perturbation can grow to steps × alpha."],
      ["sign() should be removed", "sign() is right for an L∞ attack."],
      ["The cross-entropy should be minimized", "An untargeted attack maximizes the loss of the true class."]
    ], correct: [1],
    explain: "<p>x_adv = torch.min(torch.max(x_adv, x − eps), x + eps).clamp(0, 1).</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Intriguing properties (L-BFGS adversarial examples)", "FGSM and the linearity explanation", "PGD adversarial training (Madry et al.)", "Obfuscated gradients broken (Athalye et al.)", "Randomized smoothing certificate (Cohen et al.)", "AutoAttack"],
    start: [2, 5, 0, 3, 1, 4],
    explain: "<p>2013 → 2014 → 2017 → 2018 → 2019 → 2020.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why do adversarial examples exist for accurate image classifiers, and why do they transfer between models?",
    model: `<ul>
<li><b>Linearity in high dimensions:</b> networks are locally (piecewise) linear; a perturbation aligned with the gradient sign changes the logit by ε‖g‖₁, which grows with the number of pixels while each pixel changes imperceptibly. At 224²×3, 1/255 per pixel can move a unit-norm linear score by about 1.2.</li>
<li><b>Worst case versus random:</b> random noise of the same size changes the score by only ε‖g‖₂, about √d times less, so robustness to noise says little about robustness to attacks.</li>
<li><b>Non-robust features:</b> data contains predictive patterns people do not use; accuracy-maximizing training uses them (Ilyas et al.: training on "wrong" labels that agree only with perturbations still gave 63% test accuracy).</li>
<li><b>Transfer:</b> models trained on similar data learn the same non-robust features and similar gradient directions; transfer is weaker than white-box and strongest between similar models; ensembles and input diversity strengthen it.</li>
<li><b>Implication:</b> robustness must be asked for explicitly (adversarial training, certification) and usually costs accuracy and compute.</li>
</ul>`,
    must: ["Linearity and dimension argument", "Worst-case versus random directions", "An explanation of transfer"],
    nice: ["The non-robust-features view with its experiment"],
    senior: ["Frames it by threat model and relates it to natural robustness"],
    flags: ["Attributes it only to overfitting", "Thinks more ordinary data alone fixes it"],
    follow: ["Why are L∞ attacks stronger for larger images?", "What does adversarial training change in the features?", "Why do robust models have more interpretable gradients?"] },
  { id: "min", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive FGSM for L∞ and L2 budgets from a first-order expansion, write the PGD update with projection, and formulate adversarial training as a min–max problem. Why is it valid to train on the attacked points?",
    model: `<ul>
<li>L(x + δ) ≈ L(x) + gᵀδ, g = ∇ₓL. The best step in a ball of radius ε gains ε‖g‖<sub>*</sub>, the dual norm.</li>
<li><b>L∞:</b> δ = ε·sign(g), gain ε‖g‖₁ (Hölder). <b>L2:</b> δ = ε·g/‖g‖₂, gain ε‖g‖₂ (Cauchy–Schwarz).</li>
<li><b>PGD:</b> δ₀ ~ U(−ε, ε); δ<sub>t+1</sub> = Π(δ<sub>t</sub> + α·sign(∇<sub>δ</sub>L(x + δ<sub>t</sub>))), Π = clipping to [−ε, ε], then clip x + δ to [0, 1]. For L2, step along g/‖g‖₂ and rescale to the ball.</li>
<li><b>Adversarial training:</b> min<sub>θ</sub> E[max<sub>‖δ‖≤ε</sub> L(f<sub>θ</sub>(x + δ), y)].</li>
<li><b>Danskin:</b> the gradient of a max is the gradient at the maximizer (if unique and L smooth in θ), so an SGD step on the attacked batch is a step on the robust loss. Cost ≈ (K + 1)×.</li>
</ul>`,
    must: ["Correct FGSM for both norms", "PGD with projection", "The min–max objective"],
    nice: ["Dual norms in general"],
    senior: ["Danskin's theorem and what an approximate inner maximizer does (FGSM training failures)"],
    flags: ["Forgets the projection", "Uses sign() for an L2 attack"],
    follow: ["How would you attack under L1?", "Why random starts?", "What does TRADES change in the objective?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A teammate's new defense (an input denoiser plus random resizing in front of a standard classifier) shows 85% accuracy under PGD at ε = 8/255 on CIFAR-10, against 0% for the undefended model. How do you evaluate it properly?",
    model: `<ul>
<li><b>Suspect gradient masking:</b> the denoiser may shatter or vanish gradients, and random resizing makes them stochastic. 85% is far above any known defense without extra data (about 57% under AutoAttack).</li>
<li><b>Adaptive attacks:</b> BPDA through the denoiser (identity backward), EOT over random resizes (average 10–100 gradients per step), attack the full pipeline end to end, many steps and restarts.</li>
<li><b>Sanity checks:</b> accuracy against ε must go to 0; iterative must beat one-step; white-box must beat transfer; try a transfer attack from the undefended model and Square Attack.</li>
<li><b>Standard benchmark:</b> AutoAttack in its version for randomized defenses; release code.</li>
<li><b>Expectation:</b> preprocessing defenses of this kind have historically fallen to near-zero robustness under adaptive attacks.</li>
</ul>`,
    must: ["Gradient-masking hypothesis", "BPDA and EOT adaptive attacks", "Sanity checks"],
    nice: ["AutoAttack, transfer and gradient-free attacks"],
    senior: ["Calibrates the claim against the field and the history of broken defenses"],
    flags: ["Accepts the number", "Only increases the PGD steps"],
    follow: ["How does EOT work?", "What result would convince you the defense works?", "When is a certified defense preferable?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "You are responsible for the traffic-sign recognition module of a driver-assistance system. How do you assess and reduce adversarial risk?",
    model: `<ul>
<li><b>Threat model:</b> physical attackers (stickers, graffiti, patches, projected light), no access to the model, offline crafting; also natural failures (dirt, damage, glare).</li>
<li><b>Assessment:</b> red-team with physical attacks optimized with EOT on surrogates and, as a worst case, on the real model; test printed attacks across distance, angle, lighting and weather, on video, and measure the share of frames fooled (Eykholt et al. fooled 84.8% of frames from a moving car).</li>
<li><b>Model level:</b> training with occlusion and patch augmentation or patch-adversarial training; ensembles; certified patch defenses where affordable; robustness is only for the trained threat.</li>
<li><b>System level:</b> temporal consistency across frames, several cameras, map and speed-limit priors, plausibility checks (a 120 sign in a residential street), conservative fallback, driver alerts.</li>
<li><b>Process:</b> a safety case, monitoring and incident reports, periodic re-assessment as attacks improve.</li>
</ul>`,
    must: ["A physical threat model", "Realistic physical evaluation", "System-level mitigations"],
    nice: ["Model-level defenses with their limits"],
    senior: ["Safety case, cost–benefit, and natural failures in the same plan"],
    flags: ["Only proposes L∞ adversarial training", "Ignores natural failures"],
    follow: ["How would you test projected-light attacks?", "Which metrics go into the safety case?", "How do you resolve a conflict between the map and the camera?"] },
  { id: "pap", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss \"Adversarial Examples Are Not Bugs, They Are Features\" (Ilyas et al. 2019): the key experiments, what they imply, and their limits.",
    model: `<ul>
<li><b>Claim:</b> adversarial vulnerability comes from non-robust features: patterns that are predictive and generalize, but are brittle and meaningless to people.</li>
<li><b>Experiment 1:</b> relabel adversarially perturbed training images with the attack's target class; a model trained on this "mislabelled" set reaches 63.3% (random targets) and 43.7% (fixed class mapping) accuracy on the clean CIFAR-10 test set. The perturbations carry real class information.</li>
<li><b>Experiment 2:</b> a dataset rebuilt from a robust model's features gives standard training some robustness (about 48% under L2 0.25).</li>
<li><b>Implications:</b> explains transfer and the accuracy–robustness trade-off; robustness has to come from the objective or the data; human-aligned features are a prior we must impose.</li>
<li><b>Limits:</b> CIFAR-scale experiments with specific attacks; "feature" is defined relative to a model class; it does not say the linear argument is wrong, and some vulnerability may still come from model properties; in a 2019 Distill discussion of the paper, one response argued that part of the result comes from robust features leaking into the "non-robust" dataset.</li>
</ul>`,
    must: ["The relabelling experiment and its result", "The non-robust feature definition", "Link to transfer or the trade-off"],
    nice: ["The robust-dataset experiment"],
    senior: ["Discusses the limits and how it fits with the linearity view"],
    flags: ["Says adversarial examples are random noise", "Confuses it with label noise"],
    follow: ["How would you test this on ImageNet?", "Does it predict that robust models need more data?", "How does it relate to texture bias (9.3)?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m09-l02",
  setup() {
    Lin.init(); Adv.init(); Lab.init(); Mask.init(); Cert.init();
    Course.onTheme(() => { Lin.render(); Adv.render(); Lab.render(); Mask.render(); Cert.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
