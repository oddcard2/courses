/* Lesson 13.3 · GANs: theory and training */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const LOG2 = Math.log(2);

/* theme colour of a CSS variable as [r, g, b], for painting canvases (as in lesson 3.7) */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

/* ================= Shared toy and GAN training core (module 13) ================= */
/* GANCORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lesson 3.7) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* the shared 2D toy of module 13: ring of 8 Gaussians (radius 2) or 5 x 5 grid, sd 0.1 */
const TOY_SD = 0.1, TOY_R = 0.3;
function toyCentres(toy) {
  const c = [];
  if (toy === "ring") for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  else for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) c.push([i, j]);
  return c;
}
/* gn3ModeHist: the per-mode frequency histogram of module 13's shared toy.
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target = 1/K per mode and 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function gn3ModeHist(pts, centres) {
  const n = pts.length / 2, K = centres.length, cnt = new Array(K).fill(0); let out = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1]; let best = -1, bd = TOY_R * TOY_R;
    for (let k = 0; k < K; k++) { const dx = x - centres[k][0], dy = y - centres[k][1], d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = k; } }
    if (best < 0) out++; else cnt[best]++;
  }
  const share = cnt.map(c => c / n), outside = out / n, t = 1 / K;
  let tv = outside; for (const s of share) tv += Math.abs(s - t); tv /= 2;
  let modes = 0; for (const s of share) if (s >= 0.01) modes++;
  return { share, outside, target: t, tv, modes, good: 1 - outside, n };
}

/* a 3-layer MLP with LeakyReLU(0.2) hidden units: nin -> H -> H -> nout */
const SLOPE = 0.2;
function mlp(nin, H, nout, g) {
  const m = (n, s) => Float64Array.from({ length: n }, () => g() * s);
  const P = { W1: m(H * nin, Math.sqrt(2 / nin)), b1: new Float64Array(H), W2: m(H * H, Math.sqrt(2 / H)), b2: new Float64Array(H), W3: m(nout * H, Math.sqrt(1 / H)), b3: new Float64Array(nout) };
  return { nin, H, nout, P, keys: ["W1", "b1", "W2", "b2", "W3", "b3"],
    h1: new Float64Array(H), h2: new Float64Array(H), s1: new Float64Array(H), s2: new Float64Array(H), out: new Float64Array(nout), d1: new Float64Array(H), d2: new Float64Array(H) };
}
function fwd(n, x) {
  const nin = n.nin, H = n.H, nout = n.nout, P = n.P, W1 = P.W1, b1 = P.b1, W2 = P.W2, b2 = P.b2, W3 = P.W3, b3 = P.b3, h1 = n.h1, h2 = n.h2, s1 = n.s1, s2 = n.s2, out = n.out;
  for (let j = 0; j < H; j++) { let v = b1[j]; for (let i = 0; i < nin; i++) v += W1[j * nin + i] * x[i]; const s = v > 0 ? 1 : SLOPE; s1[j] = s; h1[j] = v * s; }
  for (let j = 0; j < H; j++) { let v = b2[j]; const r = j * H; for (let i = 0; i < H; i++) v += W2[r + i] * h1[i]; const s = v > 0 ? 1 : SLOPE; s2[j] = s; h2[j] = v * s; }
  for (let k = 0; k < nout; k++) { let v = b3[k]; const r = k * H; for (let i = 0; i < H; i++) v += W3[r + i] * h2[i]; out[k] = v; }
  return out;
}
/* backward after fwd(n, x): upstream dout (length nout); adds parameter grads into G (if given) and dL/dx into dx (if given) */
function bwd(n, x, dout, G, dx) {
  const nin = n.nin, H = n.H, nout = n.nout, P = n.P, W1 = P.W1, W2 = P.W2, W3 = P.W3, h1 = n.h1, h2 = n.h2, s1 = n.s1, s2 = n.s2, d2 = n.d2, d1 = n.d1;
  d2.fill(0); d1.fill(0);
  for (let k = 0; k < nout; k++) { const r = k * H, dk = dout[k]; if (G) { const gW3 = G.W3; G.b3[k] += dk; for (let i = 0; i < H; i++) gW3[r + i] += dk * h2[i]; } for (let i = 0; i < H; i++) d2[i] += dk * W3[r + i]; }
  for (let j = 0; j < H; j++) d2[j] *= s2[j];
  const gW2 = G ? G.W2 : null, gb2 = G ? G.b2 : null;
  for (let j = 0; j < H; j++) { const r = j * H, dj = d2[j]; if (dj === 0) continue; if (G) { gb2[j] += dj; for (let i = 0; i < H; i++) gW2[r + i] += dj * h1[i]; } for (let i = 0; i < H; i++) d1[i] += dj * W2[r + i]; }
  for (let j = 0; j < H; j++) d1[j] *= s1[j];
  const gW1 = G ? G.W1 : null, gb1 = G ? G.b1 : null;
  for (let j = 0; j < H; j++) { const dj = d1[j]; if (G) { gb1[j] += dj; for (let i = 0; i < nin; i++) gW1[j * nin + i] += dj * x[i]; } if (dx) for (let i = 0; i < nin; i++) dx[i] += dj * W1[j * nin + i]; }
  return dx;
}
/* gradient penalty for a scalar critic: after fwd(D, x), g = dD/dx = W1^T (s1 * (W2^T (s2 * w3))).
   coef(g, out) writes dPenalty/dg (a 2-vector) into out; parameter grads of the penalty are added into G.
   With LeakyReLU the slopes are piecewise constant, so this double backprop is exact almost everywhere. */
function penaltyGrad(n, coef, G) {
  const { nin, H, P, s1, s2 } = n;
  if (!n.pv2) { n.pv2 = new Float64Array(H); n.pv1 = new Float64Array(H); n.pg = new Float64Array(nin); n.pdel = new Float64Array(H); n.pgam = new Float64Array(nin); }
  const v2 = n.pv2, v1 = n.pv1, g = n.pg, del = n.pdel, gam = n.pgam;
  for (let k = 0; k < H; k++) v2[k] = s2[k] * P.W3[k];
  for (let j = 0; j < H; j++) { let u = 0; for (let k = 0; k < H; k++) u += P.W2[k * H + j] * v2[k]; v1[j] = s1[j] * u; }
  for (let i = 0; i < nin; i++) { let v = 0; for (let j = 0; j < H; j++) v += P.W1[j * nin + i] * v1[j]; g[i] = v; }
  coef(g, gam);
  for (let j = 0; j < H; j++) { let v = 0; for (let i = 0; i < nin; i++) { v += P.W1[j * nin + i] * gam[i]; G.W1[j * nin + i] += gam[i] * v1[j]; } del[j] = s1[j] * v; }
  for (let k = 0; k < H; k++) { let v = 0; const r = k * H; for (let j = 0; j < H; j++) { G.W2[r + j] += del[j] * v2[k]; v += P.W2[r + j] * del[j]; } G.W3[k] += s2[k] * v; }
  return g;
}
function zeros(n) { const G = {}; for (const k of n.keys) G[k] = new Float64Array(n.P[k].length); return G; }
function adamState(n) { return { t: 0, m: n.keys.map(k => new Float64Array(n.P[k].length)), v: n.keys.map(k => new Float64Array(n.P[k].length)) }; }
function adam(n, st, G, lr, b1, b2, scale) {
  st.t++; const c1 = 1 - Math.pow(b1, st.t), c2 = 1 - Math.pow(b2, st.t);
  n.keys.forEach((k, i) => { const w = n.P[k], g = G[k], m = st.m[i], v = st.v[i];
    for (let j = 0; j < w.length; j++) { const gj = g[j] * scale; m[j] = b1 * m[j] + (1 - b1) * gj; v[j] = b2 * v[j] + (1 - b2) * gj * gj; w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
}
const sigm = (a) => a >= 0 ? 1 / (1 + Math.exp(-a)) : Math.exp(a) / (1 + Math.exp(a));

/* the four losses: dL_D/d(real logit), dL_D/d(fake logit), dL_G/d(fake logit) */
const LOSSES = {
  mm: { name: "Minimax (saturating)", prob: 1, dR: (a) => sigm(a) - 1, dF: (f) => sigm(f), dG: (f) => -sigm(f), b1: 0.5, b2: 0.999 },
  ns: { name: "Non-saturating", prob: 1, dR: (a) => sigm(a) - 1, dF: (f) => sigm(f), dG: (f) => sigm(f) - 1, b1: 0.5, b2: 0.999 },
  wgp: { name: "WGAN-GP", dR: () => -1, dF: () => 1, dG: () => -1, gp: 10, nD: 3, b1: 0, b2: 0.9 },
  hr1: { name: "Hinge + R1", dR: (a) => a < 1 ? -1 : 0, dF: (f) => f > -1 ? 1 : 0, dG: () => -1, r1: 0.1, b1: 0.5, b2: 0.999 }
};

/* one training run, advanced step by step so the browser can draw between chunks.
   head: discriminator-only steps before training; sgdG: plain SGD learning rate for G (0 = Adam), the lab's "textbook start" */
function ganRun(opt) {
  const o = Object.assign({ loss: "ns", toy: "ring", seed: 1, H: 32, Z: 2, B: 32, steps: 2000, lrG: 1e-3, lrD: 3e-3, every: 100, nEval: 2000, head: 0 }, opt);
  const L = Object.assign({}, LOSSES[o.loss]), C = toyCentres(o.toy);
  if (o.r1 !== undefined) L.r1 = o.r1;
  if (!o.nD) o.nD = L.nD || 1;
  const ug = gauss(rngU(o.seed * 7919 + 17));
  const G = mlp(o.Z, o.H, 2, ug), D = mlp(2, o.H, 1, ug);
  const sG = adamState(G), sD = adamState(D);
  const du = rngU(o.seed * 104729 + 3), dg = gauss(rngU(o.seed * 15485863 + 5)), zg = gauss(rngU(o.seed * 32452843 + 11));
  const eg = gauss(rngU(12345)); /* the same 2,000 evaluation latents for every run */
  const zEval = new Float64Array(o.nEval * o.Z); for (let i = 0; i < zEval.length; i++) zEval[i] = eg();
  const hist = []; let step = 0, last = null;
  function sample(zArr, n) { const out = new Float64Array(2 * n), z = new Float64Array(o.Z); for (let i = 0; i < n; i++) { for (let j = 0; j < o.Z; j++) z[j] = zArr[i * o.Z + j]; const x = fwd(G, z); out[2 * i] = x[0]; out[2 * i + 1] = x[1]; } return out; }
  function evaluate() {
    const pts = sample(zEval, o.nEval), m = gn3ModeHist(pts, C), x = new Float64Array(2); let ds = 0;
    for (let i = 0; i < o.nEval; i++) { x[0] = pts[2 * i]; x[1] = pts[2 * i + 1]; const a = fwd(D, x)[0]; ds += L.prob ? sigm(a) : a; }
    hist.push({ step, modes: m.modes, good: m.good, tv: m.tv, d: ds / o.nEval }); last = { pts, m }; return last;
  }
  const xr = new Float64Array(2), xf = new Float64Array(2), xh = new Float64Array(2), z = new Float64Array(o.Z), dx = new Float64Array(2), one = new Float64Array(1);
  const fake = new Float64Array(2 * o.B), GD = zeros(D), GG = zeros(G);
  const r1coef = (g, out) => { out[0] = L.r1 * g[0]; out[1] = L.r1 * g[1]; };
  const gpcoef = (g, out) => { const nr = Math.sqrt(g[0] * g[0] + g[1] * g[1]) + 1e-12, c = 2 * L.gp * (nr - 1) / nr; out[0] = c * g[0]; out[1] = c * g[1]; };
  const fillZ = () => { for (let i = 0; i < o.Z; i++) z[i] = zg(); };
  const clear = (Gr) => { for (const k in Gr) Gr[k].fill(0); };
  function dStep() {
    clear(GD);
    for (let b = 0; b < o.B; b++) { fillZ(); const x = fwd(G, z); fake[2 * b] = x[0]; fake[2 * b + 1] = x[1]; }
    for (let b = 0; b < o.B; b++) {
      const k = Math.floor(du() * C.length); xr[0] = C[k][0] + TOY_SD * dg(); xr[1] = C[k][1] + TOY_SD * dg();
      xf[0] = fake[2 * b]; xf[1] = fake[2 * b + 1];
      const ar = fwd(D, xr)[0];
      one[0] = L.dR(ar); bwd(D, xr, one, GD, null);
      if (L.r1) penaltyGrad(D, r1coef, GD); /* R1 = (gamma/2)|grad D(x_real)|^2 */
      const af = fwd(D, xf)[0];
      one[0] = L.dF(af); bwd(D, xf, one, GD, null);
      if (L.gp) { const e = du(); xh[0] = e * xr[0] + (1 - e) * xf[0]; xh[1] = e * xr[1] + (1 - e) * xf[1]; fwd(D, xh); penaltyGrad(D, gpcoef, GD); }
    }
    adam(D, sD, GD, o.lrD, L.b1, L.b2, 1 / o.B);
  }
  function gStep() {
    clear(GG);
    for (let b = 0; b < o.B; b++) {
      fillZ(); const x = fwd(G, z); xf[0] = x[0]; xf[1] = x[1];
      const af = fwd(D, xf)[0];
      one[0] = L.dG(af); dx[0] = 0; dx[1] = 0; bwd(D, xf, one, null, dx);
      bwd(G, z, dx, GG, null);
    }
    if (o.sgdG) { G.keys.forEach(k => { const w = G.P[k], g = GG[k]; for (let j = 0; j < w.length; j++) w[j] -= o.sgdG * g[j] / o.B; }); } else adam(G, sG, GG, o.lrG, L.b1, L.b2, 1 / o.B);
  }
  function advance(k) { for (let i = 0; i < k && step < o.steps; i++) { for (let j = 0; j < o.nD; j++) dStep(); gStep(); step++; if (step % o.every === 0) evaluate(); } return step >= o.steps; }
  for (let i = 0; i < o.head; i++) dStep(); /* optional: the discriminator trains alone first */
  evaluate();
  return { o, C, hist, advance, evaluate, get last() { return last; }, get step() { return step; }, D, G };
}
/* GANCORE-END */

/* gn3DrawHist: the module's per-mode frequency histogram, drawn into an SVG with viewBox 0 0 360 210.
   h is a result of gn3ModeHist. Left panel: one bar per mode against the target's reference bar (dashed outline,
   1/K of the samples: 12.5% on the ring, 4% on the grid). Right panel: the "outside all modes" bin on its own
   0–100% axis, target 0%. The title line gives the total variation distance. */
function gn3DrawHist(svg, h, label) {
  svg.innerHTML = "";
  const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
  const K = h.share.length, t = h.target;
  const x0 = 34, x1 = 286, y0 = 30, y1 = 170, ox0 = 310, ox1 = 346;
  let top = Math.max(2 * t, ...h.share); top = Math.ceil(top * 100 / (top > 0.2 ? 10 : 2)) * (top > 0.2 ? 10 : 2) / 100;
  const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
  txt(svg, { x: 4, y: 14, class: "rs-t" }, (label ? label + " · " : "") + "TV distance to the target " + h.tv.toFixed(3));
  [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (100 * v).toFixed(top < 0.1 ? 1 : 0) + "%"); });
  const w = (x1 - x0) / K;
  h.share.forEach((s, k) => {
    const x = x0 + k * w;
    svgEl("rect", { x: x + w * 0.15, y: Y(s), width: w * 0.7, height: y1 - Y(s), fill: acc }, svg);
    svgEl("rect", { x: x + w * 0.08, y: Y(t), width: w * 0.84, height: y1 - Y(t), fill: "none", stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
    if (K <= 8 || k % 5 === 0 || k === K - 1) txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(k + 1));
  });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target " + (100 * t).toFixed(1) + "%)");
  [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: ox1 + 2, y: Yo(v) + 4, class: "rs-n" }, Math.round(100 * v) + ""); });
  svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
  svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 0));
  txt(svg, { x: (ox0 + ox1) / 2, y: y0 - 6, "text-anchor": "middle", class: "rs-n" }, "%");
}

/* target samples of the toy (2,000, seeded), for the reference view */
function gn3TargetSamples(toy, seed, n) {
  const C = toyCentres(toy), u = rngU(seed * 104729 + 3), g = gauss(rngU(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * C.length); p[2 * i] = C[k][0] + TOY_SD * g(); p[2 * i + 1] = C[k][1] + TOY_SD * g(); }
  return p;
}

/* ================= Live lab: four losses on the toy ================= */
const Lab = (function () {
  const KEYS = ["mm", "ns", "wgp", "hr1"];
  let loss = 1, toy = 0, seed = 1, textbook = false, showTarget = false, run = null, raf = 0, running = false, t0 = 0, elapsed = 0;
  const toyName = () => toy ? "grid" : "ring";
  function reset() {
    stop();
    run = ganRun({ loss: KEYS[loss], toy: toyName(), seed, head: textbook ? 500 : 0, sgdG: textbook ? 0.05 : 0 });
    elapsed = 0; render();
  }
  function frame() {
    const t = performance.now();
    let done = false;
    while (!done && performance.now() - t < 14) done = run.advance(5);
    elapsed += performance.now() - t;
    if (done) { running = false; raf = 0; }
    render();
    if (!done) raf = requestAnimationFrame(frame); else $("#gn3Run").textContent = "Train again";
  }
  function start() { if (running) return; if (run.step >= run.o.steps) reset(); running = true; $("#gn3Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#gn3Run"); if (b) b.textContent = "Train"; }
  function drawScatter(pts, C) {
    const cv = $("#gn3Cv"), ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
    ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
    ctx.strokeStyle = rgba(rgbOf("--ink"), 0.55); ctx.setLineDash([3, 3]);
    for (const c of C) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.setLineDash([]);
    const good = rgba(rgbOf("--accent"), 0.55), bad = rgba(rgbOf("--hot"), 0.55);
    for (let i = 0; i < pts.length / 2; i++) {
      const x = pts[2 * i], y = pts[2 * i + 1]; let near = false;
      for (const c of C) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy <= TOY_R * TOY_R) { near = true; break; } }
      ctx.fillStyle = near ? good : bad; ctx.fillRect(X(x) - 1.5, Y(y) - 1.5, 3, 3);
    }
  }
  function drawCurves() {
    const svg = $("#gn3Curve"); svg.innerHTML = "";
    const acc = css("--accent"), good = css("--good"), hot = css("--hot"), line = css("--line");
    const x0 = 34, x1 = 346, y0 = 22, y1 = 150, N = run.o.steps, K = run.C.length;
    const X = (v) => x0 + v / N * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "during training (2,000 samples every 100 steps)");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    [0, 500, 1000, 1500, 2000].forEach(v => txt(svg, { x: X(v), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: x1, y: y1 + 26, "text-anchor": "end", class: "rs-n" }, "generator steps");
    const series = [[e => e.modes / K, acc], [e => e.good, good], [e => e.tv, hot]];
    for (const [f, col] of series) { let d = ""; run.hist.forEach((e, k) => { d += (k ? "L" : "M") + X(e.step).toFixed(1) + " " + Y(f(e)).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-linejoin": "round" }, svg); }
  }
  function render() {
    if (!run) return;
    const C = run.C, last = run.last;
    const pts = showTarget ? gn3TargetSamples(toyName(), seed, 2000) : last.pts;
    const h = gn3ModeHist(pts, C);
    drawScatter(pts, C);
    gn3DrawHist($("#gn3Hist"), h, showTarget ? "target samples" : "generator, step " + run.step);
    drawCurves();
    const g = gn3ModeHist(last.pts, C), e = run.hist[run.hist.length - 1], L = LOSSES[KEYS[loss]];
    $("#gn3Res").innerHTML = resHTML([
      ["Step", run.step + " / " + run.o.steps, running ? "training…" : (run.step >= run.o.steps ? "done in " + (elapsed / 1000).toFixed(1) + " s" : "press Train")],
      ["Modes covered", g.modes + " / " + C.length, "≥ 1% of samples within 0.3"],
      ["Good samples", pct(g.good), "within 0.3 of a centre"],
      ["TV distance", g.tv.toFixed(3), "outside share " + pct(g.outside) + " + imbalance " + Math.max(0, g.tv - g.outside).toFixed(3)],
      [L.prob ? "Mean D(G(z))" : "Mean critic on fakes", e.d.toFixed(3), L.prob ? "0.5 = cannot tell" : "a score, not a probability"]
    ]);
  }
  function init() {
    segInit("gn3Loss", loss, (v) => { loss = v; reset(); });
    segInit("gn3Toy", toy, (v) => { toy = v; reset(); });
    segInit("gn3Seed", seed, (v) => { seed = v; reset(); });
    $("#gn3Tb").addEventListener("change", (ev) => { textbook = ev.target.checked; reset(); });
    $("#gn3Tg").addEventListener("change", (ev) => { showTarget = ev.target.checked; render(); });
    $("#gn3Run").addEventListener("click", start);
    $("#gn3Reset").addEventListener("click", reset);
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= Optimal discriminator on 1D densities ================= */
const gn3Norm = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
/* Jensen–Shannon divergence (nats) between N(0, s^2) and N(d, s^2), by numerical integration */
function gn3JS(d, s) {
  const a = -8 * s, b = d + 8 * s, n = 4000, h = (b - a) / n; let js = 0;
  for (let i = 0; i <= n; i++) {
    const x = a + i * h, p = gn3Norm(x, 0, s), q = gn3Norm(x, d, s), m = (p + q) / 2, w = (i === 0 || i === n) ? 0.5 : 1;
    if (p > 1e-300) js += w * 0.5 * p * Math.log(p / m);
    if (q > 1e-300) js += w * 0.5 * q * Math.log(q / m);
  }
  return js * h;
}
const Dst = (function () {
  const WIDTHS = [0.25, 0.5, 1];
  let d = 1, wi = 1;
  function render() {
    const s = WIDTHS[wi], acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line"), mut = css("--muted");
    let svg = $("#gn3DsSvg"); svg.innerHTML = "";
    const x0 = 30, x1 = 350, y0 = 24, y1 = 170, lo = -3, hi = 9, X = (v) => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    const pk = gn3Norm(0, 0, s), Yd = (v) => y1 - v / pk * (y1 - y0) * 0.95, Yp = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "densities and the optimal discriminator D*(x)");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Yp(v), x2: x1, y2: Yp(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Yp(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    for (let v = -2; v <= 8; v += 2) txt(svg, { x: X(v), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v));
    let dp = "", dq = "", dd = "";
    for (let i = 0; i <= 320; i++) { const x = lo + (hi - lo) * i / 320, p = gn3Norm(x, 0, s), q = gn3Norm(x, d, s), ds = p + q > 1e-300 ? p / (p + q) : (x < d / 2 ? 1 : 0);
      dp += (i ? "L" : "M") + X(x).toFixed(1) + " " + Yd(p).toFixed(1); dq += (i ? "L" : "M") + X(x).toFixed(1) + " " + Yd(q).toFixed(1); dd += (i ? "L" : "M") + X(x).toFixed(1) + " " + Yp(ds).toFixed(1); }
    svgEl("path", { d: dp, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    svgEl("path", { d: dq, fill: "none", stroke: hot, "stroke-width": 2 }, svg);
    svgEl("path", { d: dd, fill: "none", stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "5 3" }, svg);
    $("#gn3DsLeg").innerHTML = [["p_data = N(0, " + s + "²)", acc, 0], ["p_g = N(" + d.toFixed(1) + ", " + s + "²)", hot, 0], ["D*(x) = p_data / (p_data + p_g)", ink, 1]]
      .map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:2px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");
    /* JS against the shift */
    svg = $("#gn3DsJs"); svg.innerHTML = "";
    const jx0 = 30, jx1 = 350, jy0 = 22, jy1 = 120, JX = (v) => jx0 + v / 6 * (jx1 - jx0), JY = (v) => jy1 - v / 0.75 * (jy1 - jy0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "JS(p_data ‖ p_g) as p_g moves away (width " + s + ")");
    svgEl("line", { x1: jx0, y1: JY(LOG2), x2: jx1, y2: JY(LOG2), stroke: mut, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: jx1, y: JY(LOG2) - 4, "text-anchor": "end", class: "rs-n" }, "log 2 = 0.693");
    [0, 2, 4, 6].forEach(v => txt(svg, { x: JX(v), y: jy1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: jx1, y: jy1 + 26, "text-anchor": "end", class: "rs-n" }, "shift d");
    svgEl("line", { x1: jx0, y1: jy1, x2: jx1, y2: jy1, stroke: line }, svg);
    let pj = ""; for (let i = 0; i <= 120; i++) { const v = 6 * i / 120; pj += (i ? "L" : "M") + JX(v).toFixed(1) + " " + JY(gn3JS(v, s)).toFixed(1); }
    svgEl("path", { d: pj, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    const js = gn3JS(d, s), e = 1e-3, slope = (gn3JS(d + e, s) - gn3JS(Math.max(0, d - e), s)) / (d + e - Math.max(0, d - e));
    svgEl("circle", { cx: JX(d), cy: JY(js), r: 4, fill: hot }, svg);
    const dsAtG = gn3Norm(d, 0, s) / (gn3Norm(d, 0, s) + gn3Norm(d, d, s));
    $("#gn3DsRes").innerHTML = resHTML([
      ["JS(p_data ‖ p_g)", js.toFixed(4) + " nats", pct(js / LOG2) + " of log 2"],
      ["C(G) = −log 4 + 2·JS", (-Math.log(4) + 2 * js).toFixed(4), "−1.3863 only when p_g = p_data"],
      ["dJS / dd", Math.abs(slope) < 1e-10 ? "≈ 0" : slope.toExponential(2), "what pulls p_g toward the data"],
      ["D* at the centre of p_g", dsAtG.toExponential(2), "the discriminator's verdict on typical fakes"]
    ]);
    $("#gn3DdOut").textContent = d.toFixed(1);
  }
  function init() {
    $("#gn3Dd").addEventListener("input", (ev) => { d = +ev.target.value; render(); });
    segInit("gn3Dw", wi, (v) => { wi = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Saturating against non-saturating generator loss ================= */
const Sat = (function () {
  let a = -4.6;
  function render() {
    const p = 1 / (1 + Math.exp(-a)), acc = css("--accent"), hot = css("--hot"), line = css("--line"), ink = css("--ink");
    const svg = $("#gn3SatSvg"); svg.innerHTML = "";
    const x0 = 34, x1 = 350, y0 = 24, y1 = 160, X = (v) => x0 + v * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "size of the generator's gradient on the logit, |∂L_G/∂a|");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [0, 0.25, 0.5, 0.75, 1].forEach(v => txt(svg, { x: X(v), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: x1, y: y1 + 26, "text-anchor": "end", class: "rs-n" }, "D(G(z)): the discriminator's belief that a fake is real");
    svgEl("path", { d: `M${X(0)} ${Y(0)}L${X(1)} ${Y(1)}`, stroke: hot, "stroke-width": 2, fill: "none" }, svg);
    svgEl("path", { d: `M${X(0)} ${Y(1)}L${X(1)} ${Y(0)}`, stroke: acc, "stroke-width": 2, fill: "none" }, svg);
    svgEl("line", { x1: X(p), y1: y0, x2: X(p), y2: y1, stroke: ink, "stroke-dasharray": "4 3" }, svg);
    svgEl("circle", { cx: X(p), cy: Y(p), r: 4, fill: hot }, svg); svgEl("circle", { cx: X(p), cy: Y(1 - p), r: 4, fill: acc }, svg);
    $("#gn3SatLeg").innerHTML = [["minimax: log(1 − D), gradient size D", hot], ["non-saturating: −log D, gradient size 1 − D", acc]]
      .map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
    $("#gn3SatRes").innerHTML = resHTML([
      ["D(G(z))", p.toFixed(4), "logit a = " + a.toFixed(1)],
      ["Minimax gradient", p.toExponential(2), "loss log(1 − D) = " + Math.log(1 - p).toFixed(4)],
      ["Non-saturating gradient", (1 - p).toExponential(2), "loss −log D = " + (-Math.log(p)).toFixed(3)],
      ["Ratio", ((1 - p) / p).toFixed(p < 0.01 ? 0 : 2) + " ×", "non-saturating ÷ minimax"]
    ]);
    $("#gn3SaOut").textContent = a.toFixed(1);
  }
  function init() { $("#gn3Sa").addEventListener("input", (ev) => { a = +ev.target.value; render(); }); render(); }
  return { init, render };
})();

/* ================= Wasserstein against JS on parallel lines ================= */
const Par = (function () {
  let th = 1;
  function render() {
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted"), good = css("--good"), ink = css("--ink");
    const svg = $("#gn3ParSvg"); svg.innerHTML = "";
    /* left: the two segments */
    const px0 = 20, px1 = 140, py0 = 40, py1 = 160, PX = (v) => (px0 + px1) / 2 + v * 28, PY = (v) => py1 - v * (py1 - py0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "P₀ on x = 0, P_θ on x = θ");
    svgEl("line", { x1: px0, y1: py1, x2: px1, y2: py1, stroke: line }, svg);
    svgEl("line", { x1: PX(0), y1: PY(0), x2: PX(0), y2: PY(1), stroke: acc, "stroke-width": 4 }, svg);
    svgEl("line", { x1: PX(th), y1: PY(0), x2: PX(th), y2: PY(1), stroke: hot, "stroke-width": 4, opacity: 0.85 }, svg);
    [-2, 0, 2].forEach(v => txt(svg, { x: PX(v), y: py1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    /* right: divergences against theta */
    const x0 = 180, x1 = 350, y0 = 30, y1 = 160, X = (v) => x0 + (v + 2) / 4 * (x1 - x0), Y = (v) => y1 - v / 2.2 * (y1 - y0);
    [0, 1, 2].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [-2, 0, 2].forEach(v => txt(svg, { x: X(v), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: x1, y: y1 + 26, "text-anchor": "end", class: "rs-n" }, "θ");
    svgEl("path", { d: `M${X(-2)} ${Y(2)}L${X(0)} ${Y(0)}L${X(2)} ${Y(2)}`, stroke: acc, "stroke-width": 2, fill: "none" }, svg);
    svgEl("path", { d: `M${X(-2)} ${Y(LOG2)}L${X(-0.02)} ${Y(LOG2)}M${X(0.02)} ${Y(LOG2)}L${X(2)} ${Y(LOG2)}`, stroke: hot, "stroke-width": 2, fill: "none" }, svg);
    svgEl("path", { d: `M${X(-2)} ${Y(1)}L${X(-0.02)} ${Y(1)}M${X(0.02)} ${Y(1)}L${X(2)} ${Y(1)}`, stroke: good, "stroke-width": 2, fill: "none", "stroke-dasharray": "5 3" }, svg);
    svgEl("circle", { cx: X(0), cy: Y(0), r: 3.5, fill: ink }, svg);
    svgEl("line", { x1: X(th), y1: y0, x2: X(th), y2: y1, stroke: mut, "stroke-dasharray": "4 3" }, svg);
    $("#gn3ParLeg").innerHTML = [["W₁ = |θ|", acc], ["JS = log 2 (0 at θ = 0)", hot], ["TV = 1 (0 at θ = 0)", good]].map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
    const z = Math.abs(th) < 1e-9;
    $("#gn3ParRes").innerHTML = resHTML([
      ["W₁(P₀, P_θ)", Math.abs(th).toFixed(2), z ? "the minimum" : "gradient " + (th > 0 ? "+1" : "−1") + ": points home"],
      ["JS", z ? "0" : LOG2.toFixed(3), z ? "the supports coincide" : "constant: gradient 0"],
      ["KL(P₀ ‖ P_θ)", z ? "0" : "∞", z ? "the supports coincide" : "no common support"],
      ["TV", z ? "0" : "1", z ? "the supports coincide" : "constant: gradient 0"]
    ]);
    $("#gn3PtOut").textContent = th.toFixed(2);
  }
  function init() { $("#gn3Pt").addEventListener("input", (ev) => { th = +ev.target.value; render(); }); render(); }
  return { init, render };
})();

/* ================= Dirac-GAN (Mescheder et al. 2018) ================= */
/* L(θ, ψ) = f(ψθ) + f(0), f(t) = −log(1 + e^(−t)); G minimizes over θ, D maximizes over ψ.
   R1 = (γ/2)·ψ² (the discriminator's input gradient at the real point x = 0 is ψ). */
const gn3fp = (t) => 1 / (1 + Math.exp(t));   /* f'(t) */
function gn3Dirac(method, h, gam, n, th, ps) {
  const path = [[th, ps]];
  for (let i = 0; i < n; i++) {
    if (method === 1) { /* alternating: G first, then D sees the new θ */
      th = th - h * gn3fp(th * ps) * ps;
      ps = ps + h * gn3fp(th * ps) * th;
    } else {
      const g = gn3fp(th * ps), dth = -g * ps, dps = g * th - (method === 2 ? gam * ps : 0);
      th += h * dth; ps += h * dps;
    }
    path.push([th, ps]);
  }
  return path;
}
/* largest |eigenvalue| of the update's Jacobian at the equilibrium (f'(0) = 1/2) */
function gn3DiracRho(method, h, gam) {
  const a = 0.5;
  const M = method === 1 ? [[1, -h * a], [h * a, 1 - h * h * a * a]] : [[1, -h * a], [h * a, 1 - (method === 2 ? h * gam : 0)]];
  const tr = M[0][0] + M[1][1], det = M[0][0] * M[1][1] - M[0][1] * M[1][0], disc = tr * tr / 4 - det;
  if (disc >= 0) { const r = Math.sqrt(disc); return Math.max(Math.abs(tr / 2 + r), Math.abs(tr / 2 - r)); }
  return Math.sqrt(det);
}
const Dir = (function () {
  const NAMES = ["simultaneous", "alternating", "simultaneous + R1"];
  let method = 0, h = 0.1, gam = 1, N = 600;
  function render() {
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted"), ink = css("--ink");
    const svg = $("#gn3DirSvg"); svg.innerHTML = "";
    const c = 180, S = 52, X = (v) => c + v * S, Y = (v) => 115 - v * S;
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "θ (generator) against ψ (discriminator), " + N + " steps from (1, 1)");
    svgEl("line", { x1: X(-3.2), y1: Y(0), x2: X(3.2), y2: Y(0), stroke: line }, svg);
    svgEl("line", { x1: X(0), y1: Y(-2), x2: X(0), y2: Y(2), stroke: line }, svg);
    txt(svg, { x: X(3.2), y: Y(0) - 4, "text-anchor": "end", class: "rs-n" }, "θ");
    txt(svg, { x: X(0) + 5, y: Y(2) + 8, class: "rs-n" }, "ψ");
    for (let gx = -3; gx <= 3; gx += 0.75) for (let gy = -1.5; gy <= 1.5; gy += 0.75) {
      const g = gn3fp(gx * gy), vx = -g * gy, vy = g * gx - (method === 2 ? gam * gy : 0), L = Math.hypot(vx, vy) || 1;
      svgEl("line", { x1: X(gx), y1: Y(gy), x2: X(gx + 0.28 * vx / L), y2: Y(gy + 0.28 * vy / L), stroke: mut, "stroke-width": 1 }, svg);
    }
    const p = gn3Dirac(method, h, gam, N, 1, 1);
    let d = ""; p.forEach((q, i) => { const xx = Math.max(-3.3, Math.min(3.3, q[0])), yy = Math.max(-2.1, Math.min(2.1, q[1])); d += (i ? "L" : "M") + X(xx).toFixed(1) + " " + Y(yy).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: hot, "stroke-width": 1.5 }, svg);
    svgEl("circle", { cx: X(1), cy: Y(1), r: 4, fill: acc }, svg);
    svgEl("circle", { cx: X(0), cy: Y(0), r: 3.5, fill: ink }, svg);
    const end = p[p.length - 1], r0 = Math.SQRT2, r1 = Math.hypot(end[0], end[1]), rho = gn3DiracRho(method, h, gam);
    $("#gn3DirRes").innerHTML = resHTML([
      ["Method", NAMES[method], "step size h = " + h.toFixed(2) + (method === 2 ? ", γ = " + gam.toFixed(1) : "")],
      ["Distance to (0, 0)", r0.toFixed(3) + " → " + r1.toFixed(3), "after " + N + " steps"],
      ["|eigenvalue| at (0, 0)", rho.toFixed(4), rho > 1 + 1e-9 ? "> 1: spirals out" : rho < 1 - 1e-9 ? "< 1: converges" : "= 1: circles for ever"]
    ]);
    $("#gn3DhOut").textContent = h.toFixed(2); $("#gn3DgOut").textContent = gam.toFixed(1);
  }
  function init() {
    segInit("gn3DirM", method, (v) => { method = v; render(); });
    $("#gn3Dh").addEventListener("input", (ev) => { h = +ev.target.value; render(); });
    $("#gn3Dg").addEventListener("input", (ev) => { gam = +ev.target.value; render(); });
    render();
  }
  return { init, render };
})();


/* ================= Flashcards ================= */
const CARDS = [
  ["The GAN minimax objective", "min_G max_D E_x[log D(x)] + E_z[log(1 − D(G(z)))]. D is a real-vs-fake classifier; G is trained to make it wrong. Gradients reach G only through D."],
  ["Optimal discriminator", "D*(x) = p_data(x) / (p_data(x) + p_g(x)): pointwise maximum of a·log y + b·log(1 − y) at a/(a+b). The Bayes posterior of 'real' with equal priors."],
  ["What G minimizes against D*", "C(G) = −log 4 + 2·JS(p_data ‖ p_g). Minimum −log 4 ≈ −1.386 only at p_g = p_data, where D* = ½. JS ≤ log 2 ≈ 0.693, reached for disjoint supports."],
  ["Why the minimax loss saturates", "d log(1 − σ(a))/da = −D(G(z)): tiny when D confidently rejects fakes. Non-saturating −log D(G(z)) has −(1 − D). At D = 0.01 the ratio is 99. Same fixed point."],
  ["What the non-saturating loss follows", "With D optimal: the gradient of KL(p_g ‖ p_data) − 2·JS (Arjovsky & Bottou, theorem 2.5). Reverse KL punishes junk samples and tolerates dropped modes."],
  ["Perfect discriminator theorem", "If p_data and p_g live on low-dimensional manifolds that do not perfectly align, a perfect smooth D exists, JS = log 2, KL = ∞, and the minimax generator's gradient vanishes as D → D*."],
  ["DCGAN rules", "Strided convs (no pooling), BatchNorm, no FC hidden layers, ReLU + tanh in G, LeakyReLU 0.2 in D; batch 128, init std 0.02, Adam lr 0.0002, β₁ = 0.5."],
  ["Wasserstein-1 and its dual", "W₁ = inf over couplings of E‖x − y‖ = sup over 1-Lipschitz f of E_P f − E_Q f (Kantorovich–Rubinstein). Parallel lines: W₁ = |θ| while JS = log 2."],
  ["WGAN-GP", "Critic loss E f(fake) − E f(real) + λ E(‖∇f(x̂)‖ − 1)² on random interpolates x̂; λ = 10, 5 critic steps, Adam(1e-4, β = (0, 0.9)), no BatchNorm in the critic. The optimal critic has unit gradient between coupled points."],
  ["Spectral normalization and hinge", "W_SN = W/σ(W), σ by one power iteration per step with a warm start: every layer 1-Lipschitz, the net at most 1. Hinge: D on max(0, 1 − D(x)) + max(0, 1 + D(G(z))), G on −D(G(z))."],
  ["R1 and the Dirac-GAN", "Dirac-GAN eigenvalues ±f′(0)i: simultaneous steps spiral out (modulus √(1 + h²f′(0)²)), alternating ones circle. R1 = (γ/2)E_data‖∇D‖² adds −γψ, giving negative real parts: local convergence."],
  ["The toy's three measures", "Modes covered (≥ 1% within 0.3), good share (within 0.3 of any centre), per-mode histogram with an outside bin and TV = ½(Σ|s_k − 1/K| + outside). 25 at each of 8 vs 144 + 7×8: both 8/8 and 100%, TV 0 vs 0.595."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "gn3q_dstar", type: "numeric", diff: 1,
    stem: "<p>At a point x, the data density is 0.3 and the generator's density is 0.1. What is the optimal discriminator's output D*(x)?</p>",
    answer: 0.75, tol: 0.005, unit: "",
    mistakes: { "0.25": "That is p_g/(p_data + p_g), the probability that x is fake.", "3": "That is the density ratio p_data/p_g, which equals D*/(1 − D*), not D*.", "0.5": "D* = ½ only where the two densities are equal." },
    explain: "<p>D* = p_data/(p_data + p_g) = 0.3/0.4 = 0.75. The discriminator's odds D*/(1 − D*) = 3 are the density ratio.</p>" },
  { id: "gn3q_cg", type: "numeric", diff: 1,
    stem: "<p>Against the optimal discriminator, what is the generator's criterion C(G) at the global optimum p_g = p_data? Give it in nats, to three decimals.</p>",
    answer: -1.386, tol: 0.002, unit: "nats",
    mistakes: { "0": "C(G) = 0 when JS = log 2, the disjoint-support case, which is the worst point, not the optimum.", "-0.693": "That is −log 2. Both terms of V contribute log ½ at D = ½, so the total is 2·log ½ = −log 4.", "0.693": "That is the maximum of JS, log 2, not the value of C(G)." },
    explain: "<p>C(G) = −log 4 + 2·JS. At p_g = p_data, JS = 0, so C = −log 4 ≈ −1.386: each of the two expectations equals log ½.</p>" },
  { id: "gn3q_ns", type: "single", diff: 1,
    stem: "<p>What did Goodfellow et al. (2014) recommend for the generator in practice?</p>",
    options: [
      ["Minimize log(1 − D(G(z))) exactly as in the minimax game.", "That is the game's own loss; the paper notes that it saturates early in learning and recommends something else in practice."],
      ["Maximize log D(G(z)) instead.", "Correct. Same fixed point, much stronger gradients when D rejects the fakes."],
      ["Minimize the Wasserstein distance with a clipped critic.", "That is WGAN, three years later."],
      ["Train the discriminator to optimality before every generator step.", "The paper used k = 1 discriminator step per generator step, the cheapest option."]
    ], correct: [1],
    explain: "<p>Through the sigmoid, the minimax loss's logit gradient is −D(G(z)), nearly zero for confidently rejected fakes; −log D(G(z)) gives −(1 − D(G(z))) instead.</p>" },
  { id: "gn3q_disjoint", type: "multi", diff: 2,
    stem: "<p>The data and generator distributions have disjoint supports, and D is (near) optimal. Which statements are true? Select all.</p>",
    options: [
      ["JS(p_data ‖ p_g) = log 2.", "True: the mixture has each density at half its value on its own support, so each KL term is log 2 and JS is log 2."],
      ["The minimax generator's gradient vanishes as D approaches D*.", "True: Arjovsky and Bottou's theorem 2.4 bounds it by a term proportional to ε/(1 − ε)."],
      ["KL(p_data ‖ p_g) is finite and gives a useful gradient.", "False: with no common support the KL divergences are infinite."],
      ["The Wasserstein-1 distance still changes smoothly as p_g moves.", "True: W₁ measures how far mass must move, as in the parallel-lines example (W₁ = |θ|)."]
    ], correct: [0, 1, 3],
    explain: "<p>JS, KL and TV only register overlap; W₁ registers distance. This is why WGAN changes the distance and why penalties and noise were proposed to make the discriminator smoother.</p>" },
  { id: "gn3q_ratio", type: "numeric", diff: 2,
    stem: "<p>A fake gets D(G(z)) = 0.02. How many times larger is the non-saturating generator's gradient on the logit than the minimax generator's for this sample?</p>",
    answer: 49, tol: 0.5, unit: "×",
    mistakes: { "50": "1/0.02 = 50 ignores the 1 − D factor: (1 − 0.02)/0.02 = 49.", "0.02": "That is the minimax gradient itself, not the ratio.", "0.98": "That is the non-saturating gradient 1 − D itself, not the ratio." },
    explain: "<p>Minimax: |dℓ/da| = D = 0.02. Non-saturating: 1 − D = 0.98. Ratio 0.98/0.02 = 49.</p>" },
  { id: "gn3q_lip", type: "single", diff: 2,
    stem: "<p>Why must a WGAN critic be constrained to be (K-)Lipschitz?</p>",
    options: [
      ["So that its output stays between 0 and 1, like a probability.", "The critic has no sigmoid and its output is unbounded; the constraint is on its slope, not its range."],
      ["Without a slope bound, scaling the critic scales the objective, so the supremum is infinite for any two different distributions.", "Correct. With slope ≤ 1 the supremum equals W₁ (Kantorovich–Rubinstein); with slope ≤ K it is K·W₁."],
      ["To make the critic's loss convex in its parameters.", "Lipschitz constraints do not make the training problem convex."],
      ["Because BatchNorm in the critic requires it.", "WGAN-GP actually removes BatchNorm from the critic; the Lipschitz requirement comes from the duality."]
    ], correct: [1],
    explain: "<p>If f gives a gap δ, then c·f gives c·δ. Bounding the slope is what turns the supremum into the transport cost.</p>" },
  { id: "gn3q_gp", type: "single", diff: 2,
    stem: "<p>Where does WGAN-GP evaluate its gradient penalty?</p>",
    options: [
      ["Only on real samples.", "That is R1, a zero-centred penalty on the data."],
      ["Only on generated samples.", "That is R2 (zero-centred, on fakes)."],
      ["On random points of straight lines between a real and a generated sample.", "Correct. x̂ = εx + (1 − ε)x̃, ε ~ U[0, 1]; the optimal critic has unit gradient norm on segments between coupled points."],
      ["On the critic's weights, as a weight-decay term.", "That is a weight penalty; WGAN-GP penalizes the input gradient ‖∇ₓf‖."]
    ], correct: [2],
    explain: "<p>Proposition 1: along a segment from a generated point to its coupled real point, the optimal critic rises at rate 1, so its gradient there is a unit vector. Random interpolates are a cheap stand-in for the unknown coupling.</p>" },
  { id: "gn3q_code", type: "code", diff: 3,
    stem: "<p>A colleague's generator step (PyTorch-like). <code>d_fake</code> is the discriminator's logit on generated samples. Which statement is right?</p><pre><code>p_fake = torch.sigmoid(d_fake)\nloss_g = torch.log(1 - p_fake).mean()\nloss_g.backward()\nopt_g.step()</code></pre>",
    options: [
      ["This is the non-saturating loss; it is the recommended default.", "Non-saturating would be −log p_fake. This is log(1 − D), the minimax loss."],
      ["This is the minimax (saturating) loss: its logit gradient is −sigmoid(d_fake), near zero for fakes D rejects. Use -F.logsigmoid(d_fake).mean() instead.", "Correct. −log σ(a) = softplus(−a), whose logit gradient is −(1 − σ(a)); logsigmoid is also numerically safer than log(sigmoid(·))."],
      ["The sign is wrong: the generator should maximize log(1 − D(G(z))).", "The generator minimizes log(1 − D(G(z))) in the game; the problem is saturation, not the sign."],
      ["It is fine as long as the optimizer is plain SGD.", "SGD is where saturation hurts most; Adam's per-parameter scaling partly hides it."]
    ], correct: [1],
    explain: "<p>Write the loss in logits: minimax log(1 − σ(a)) = −softplus(a); non-saturating −log σ(a) = softplus(−a). Computing log of a sigmoid also loses precision when σ(a) is near 0 or 1.</p>" },
  { id: "gn3q_tv", type: "numeric", diff: 3,
    stem: "<p>On the 8-mode ring, a generator puts 50% of its samples in one mode and spreads the other 50% equally over the remaining seven modes; no sample falls outside the modes. What is the TV distance between its mode histogram and the target (12.5% per mode, 0% outside)?</p>",
    answer: 0.375, tol: 0.003, unit: "",
    mistakes: { "0.75": "That is the sum of absolute differences; TV is half of it.", "0": "Modes covered (8/8) and good share (100%) are perfect, but the histogram is not.", "0.5": "The over-filled mode contributes |0.5 − 0.125| = 0.375, and the seven others together the same 0.375; half the total is 0.375." },
    explain: "<p>Each other mode gets 0.5/7 ≈ 0.0714. Σ|s − t| = (0.5 − 0.125) + 7·(0.125 − 0.0714) = 0.375 + 0.375 = 0.75, and TV = 0.75/2 = 0.375. With no outside mass, all of it is imbalance.</p>" },
  { id: "gn3q_dirac", type: "multi", diff: 3,
    stem: "<p>On Mescheder et al.'s Dirac-GAN, which statements hold? Select all.</p>",
    options: [
      ["The Jacobian at the equilibrium has purely imaginary eigenvalues ±f′(0)i.", "True: the field is a rotation around (0, 0)."],
      ["Simultaneous gradient steps move away from the equilibrium for every step size h.", "True: the update's eigenvalues 1 ± h f′(0) i have modulus √(1 + h²f′(0)²) > 1."],
      ["WGAN-GP with a fixed number of critic steps and learning rate converges on it.", "False: the paper's lemma C.3 shows it does not converge locally under those conditions."],
      ["Adding R1 gives the linearized field eigenvalues with negative real part.", "True: (−γ ± √(γ² − 4f′(0)²))/2, so small enough steps converge."]
    ], correct: [0, 1, 3],
    explain: "<p>R1 adds −γψ to the discriminator's update, which damps the rotation. The widget shows 1.414 → 2.269 for simultaneous steps and → 0.000 with R1 (h = 0.1, γ = 1).</p>" },
  { id: "gn3q_order", type: "order", diff: 2,
    stem: "<p>Put these in order of first publication.</p>",
    items: ["Generative adversarial nets (Goodfellow et al.)", "DCGAN", "Wasserstein GAN", "Spectral normalization (SN-GAN)", "BigGAN", "R3GAN"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>2014 (June), 2015 (November), 2017 (January), 2018 (February), 2018 (September), 2025 on arXiv (January; NeurIPS 2024).</p>" },
  { id: "gn3q_gamma", type: "single", diff: 1,
    stem: "<p>SAGAN's attention block outputs y = γ·o + x with γ learnable. Why is γ initialized to 0?</p>",
    options: [
      ["So that the block starts as an identity and training begins as a plain convolutional GAN, mixing in non-local evidence as it becomes useful.", "Correct. The paper initializes γ to 0 for this reason."],
      ["Because attention weights must sum to zero.", "Softmax attention weights sum to one; γ only scales the block's output."],
      ["To make the block 1-Lipschitz.", "Spectral normalization handles the Lipschitz bound; γ = 0 is about a stable start."],
      ["Because the discriminator cannot use attention.", "SAGAN uses attention in both the generator and the discriminator."]
    ], correct: [0],
    explain: "<p>A zero-initialized residual gate is a common way to add a new branch without disturbing a network that trains: the same idea as zero-γ in residual blocks (4.6) and ControlNet's zero convolutions (13.10).</p>" },
  { id: "gn3q_trunc", type: "single", diff: 3,
    stem: "<p>In BigGAN's table 2 (128 × 128), FID is 8.7 and IS 98.8 without truncation, 7.7 and 126.5 at the best-FID threshold, and 25 and 206 at the highest-IS threshold. What does this show?</p>",
    options: [
      ["Truncation always improves both metrics, so the lowest threshold is best.", "FID gets much worse at the highest-IS setting (25)."],
      ["Lowering the threshold trades variety for per-sample quality: IS keeps rising, while FID first improves a little and then degrades as diversity collapses.", "Correct. FID compares whole distributions, so it penalizes the loss of variety that IS rewards."],
      ["IS and FID measure the same thing, so they must move together.", "They do not: IS rewards confident, distinct class predictions; FID compares feature statistics with real data, including spread."],
      ["Truncation changes the trained weights of the generator.", "It only changes how z is sampled at test time; BigGAN needed orthogonal regularization so that its generators responded well to it."]
    ], correct: [1],
    explain: "<p>Truncation is the quality–diversity knob of 13.1, applied after training. On the toy, the same move would raise the share of good samples and could worsen the histogram's balance; 13.11 discusses why one number cannot capture both.</p>" },
  { id: "gn3q_lab", type: "multi", diff: 3,
    stem: "<p>In this lesson's lab, with Adam, the minimax (saturating) loss covered the ring in all five seeds. Which explanations are consistent with what the lesson measured? Select all.</p>",
    options: [
      ["Adam rescales each parameter's step by its running gradient size, so a uniformly small gradient still gives a full-size step.", "Consistent: with a 500-step discriminator head start, the Adam minimax generator recovered D(G(z)) ≈ 0.4 within 100 steps."],
      ["With plain SGD and a discriminator head start, the minimax generator stuck at D(G(z)) = 0.000 in two of five seeds while the non-saturating one never did.", "Consistent: that is the lab's 'textbook start' (seeds 1 and 3)."],
      ["The minimax and non-saturating losses have different fixed points, and the toy happens to sit at the minimax one.", "False: both have the same fixed point, p_g = p_data with D = ½."],
      ["Covering all 8 modes means the generator matched the target.", "False: 38–65% good samples and TV distances of 0.35–0.62 on the ring; covering modes is not matching the distribution."]
    ], correct: [0, 1],
    explain: "<p>Saturation is a statement about gradient magnitude; adaptive optimizers normalize magnitude. The sample weighting (by D instead of 1 − D) is still different, and the failure appears with SGD.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "gn3oe_nonsat", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "The original GAN paper defines a minimax game but recommends a different generator loss in practice. Explain why, what the alternative is, and what it costs.",
    model: "<p>In the game the generator minimizes log(1 − D(G(z))). With D = σ(a), its gradient with respect to the logit is −σ(a) = −D(G(z)). Early in training the fakes are bad, the discriminator rejects them with D(G(z)) ≈ 0, and the gradient that should improve them is nearly zero: the loss saturates where learning is needed most. The non-saturating alternative maximizes log D(G(z)), whose logit gradient is −(1 − D(G(z))) ≈ −1 in the same situation (at D = 0.01, 99 times larger). Both losses are decreasing in D(G(z)), so the game's fixed point (p_g = p_data, D = ½) is unchanged.</p><p>The cost: it no longer descends the game's JS divergence. With an optimal D, Arjovsky and Bottou showed that its gradient is that of KL(p_g‖p_data) − 2·JS: a reverse KL, which heavily penalizes fakes off the data and barely penalizes missing modes, plus a JS term with the wrong sign. That is one account of why GANs drop modes. They also showed its updates become heavy-tailed (Cauchy) when D is near-optimal but noisy. In practice, with Adam on small models the minimax loss often trains anyway, because Adam normalizes gradient size; the difference shows with SGD or a very confident discriminator.</p>",
    must: ["Gradient of log(1 − D) on the logit is −D, ≈ 0 when D rejects fakes", "Non-saturating loss −log D(G(z)) with gradient −(1 − D)", "Same fixed point"],
    nice: ["Reverse-KL-like objective explains mode dropping"],
    senior: ["Notes that Adam's per-parameter normalization hides saturation, and that the per-sample weighting still differs"],
    flags: ["Says the non-saturating loss changes the optimum", "Confuses saturation with the discriminator overfitting"],
    follow: ["What is the gradient ratio at D(G(z)) = 0.1?", "Why does the hinge generator loss −D(G(z)) not saturate?", "How would you detect saturation in training logs?"] },
  { id: "gn3oe_derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the optimal discriminator for a fixed generator and show what the generator minimizes against it. What happens when the two supports do not overlap?",
    model: "<p>Write V = ∫ [p_d(x) log D(x) + p_g(x) log(1 − D(x))] dx (the fake expectation becomes an integral over x = G(z)). D is free at each x, and a·log y + b·log(1 − y) is maximized at y = a/(a + b), so D*(x) = p_d/(p_d + p_g). Substituting, with m = (p_d + p_g)/2: C(G) = E_{p_d}[log p_d/(2m)] + E_{p_g}[log p_g/(2m)] = −log 4 + KL(p_d‖m) + KL(p_g‖m) = −log 4 + 2·JS(p_d‖p_g). JS ≥ 0 with equality only at p_g = p_d, so the minimum is −log 4 with D* = ½.</p><p>If the supports are disjoint, m equals half of each density on its own support, both KL terms are log 2, JS = log 2 and C(G) = 0, for any disjoint p_g: the criterion is flat, so its gradient with respect to the generator is zero. Arjovsky and Bottou showed this is the normal case for distributions on low-dimensional manifolds, which motivates distances such as W₁ that still see how far apart the supports are.</p>",
    must: ["Pointwise maximization giving D* = p_d/(p_d + p_g)", "C(G) = −log 4 + 2·JS with the mixture m", "Minimum −log 4 at p_g = p_d, D* = ½"],
    nice: ["Disjoint supports: JS = log 2, gradient zero"],
    senior: ["Points out that the derivation assumes optimization over densities with an optimal D, which real training does not satisfy"],
    flags: ["Treats D as fixed while optimizing G inside the same argument", "Forgets the factor 2 or the −log 4"],
    follow: ["What is D*/(1 − D*), and where else is that trick used?", "Why does D = ½ everywhere not mean the discriminator is useless?", "What changes if real and fake samples are not drawn in equal proportion?"] },
  { id: "gn3oe_lip", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare weight clipping, the WGAN-GP gradient penalty, spectral normalization and R1. What does each constrain, why, and what does it cost?",
    model: "<p><b>Weight clipping</b> (WGAN) clips every critic weight to [−c, c], which bounds the Lipschitz constant crudely so the critic estimates K·W₁. It biases the critic toward simple functions with weights at ±c and makes gradients explode or vanish in deep critics; the WGAN authors themselves called it a terrible method. <b>WGAN-GP</b> penalizes (‖∇f(x̂)‖ − 1)² at random interpolates between real and fake samples, because the optimal critic has unit gradient on segments between coupled points; λ = 10, typically 5 critic steps, no BatchNorm in the critic; it costs a second backward pass per critic step, and being centred at 1 it never lets the critic go flat, so it does not converge on the Dirac-GAN. <b>Spectral normalization</b> divides each layer's weight by its top singular value, found by one warm-started power iteration, so the network is at most 1-Lipschitz; it is nearly free and needs no extra backward pass, but the per-layer product bound over-constrains D, and BigGAN found strong constraints on D cost quality. <b>R1</b> penalizes (γ/2)‖∇D‖² on real data only, zero-centred: it makes D flat on the data at the equilibrium and adds damping, giving local convergence (Mescheder et al.); it needs a gradient-of-gradient on real samples, often computed lazily every few steps, and γ must be tuned to the data.</p>",
    must: ["Clipping bounds weights crudely, with capacity and gradient problems", "GP: (‖∇‖ − 1)² on interpolates, motivated by unit gradient of the optimal critic", "SN: W/σ(W) via power iteration, per-layer bound", "R1: zero-centred penalty on real data, convergence"],
    nice: ["One-centred versus zero-centred: measure a distance versus damp the game"],
    senior: ["Discusses cost (extra backward passes, critic steps) and over-constraining D; picks one control rather than stacking all"],
    flags: ["Says spectral normalization makes D exactly 1-Lipschitz with equality", "Uses BatchNorm with a gradient penalty"],
    follow: ["Why does BatchNorm break the gradient penalty?", "What is R2 and why does R3GAN add it?", "How would you choose γ for R1?"] },
  { id: "gn3oe_debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team trains a GAN to generate product photos for 40 categories as extra training data. FID keeps improving and the samples look sharp, but the downstream classifier trained with them gets worse on some categories. What do you check, and what do you change?",
    model: "<p>Sharp samples and a better FID are compatible with mode imbalance or dropped categories: a generator can put most of its mass on easy categories. First measure balance directly: classify a few thousand generated images with an independent classifier and plot the per-category frequency histogram against the intended mix (2.5% each), with an 'unrecognized' bin; compute its TV distance and the off-category share; look at per-category precision and recall rather than one FID. Compare across seeds and checkpoints, because coverage can drift during training. Check whether the weak downstream categories are the under-produced ones, or produced but wrong (label noise in synthetic data).</p><p>Fixes, by cause: if categories are missing, condition the generator on the category (class-conditional BatchNorm or projection discriminator, 13.4) and sample categories at the intended rates; increase batch size so each category appears in every batch; strengthen the discriminator's convergence (R1, TTUR) rather than training G harder; avoid strong truncation, which trades variety for quality. If categories are present but wrong, filter generated samples with a classifier confidence threshold and per-category audits. Reconsider whether a diffusion model, with better coverage, is the better data source (16.2).</p>",
    must: ["FID and sharpness do not show per-category balance", "Measure a per-category histogram with an independent classifier", "Fixes: class conditioning, controlled sampling rates, discriminator regularization, avoid truncation"],
    nice: ["TV distance and off-category share as single numbers; seeds and checkpoints"],
    senior: ["Distinguishes under-production from mislabelled generations, and weighs switching to a diffusion source"],
    flags: ["Only looks at more samples by eye", "Raises the truncation to make samples look better"],
    follow: ["How many generated samples do you need to estimate a 2.5% share within ±0.5%?", "Why can a single FID hide a missing class?", "How does a projection discriminator use the label?"] },
  { id: "gn3oe_lucic", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss Lucic et al., 'Are GANs Created Equal?' (2018), and R3GAN (2024). What did each claim, and how should they change how you read a new GAN paper?",
    model: "<p>Lucic et al. trained many loss variants (minimax, non-saturating, WGAN, WGAN-GP and others) on the same architectures with the same budget of hyperparameter search and random restarts. They found that most reach similar scores with enough tuning, that none consistently beat the 2014 non-saturating GAN, and that many reported improvements may reflect larger computational budgets rather than better algorithms. The lesson: compare at equal tuning budgets, report several seeds with their spread, and treat single-run gains with suspicion.</p><p>R3GAN argues something compatible: many GAN tricks were patches for a loss without convergence guarantees. It combines a relativistic pairing loss (aimed at mode dropping) with zero-centred penalties on both real and fake data (R1 + R2), shows local convergence, finds on StackedMNIST that R1 alone diverged early and that the full loss covered all 1,000 modes, then strips StyleGAN2's tricks and modernizes the backbone, reporting FID 2.75 against 3.78 for StyleGAN2 on FFHQ-256 at similar size. Reading a new paper, ask: are baselines tuned as hard as the method; how many seeds; is the gain from the loss, the architecture or the budget (R3GAN changes both, so its ablation roadmap matters); and does it measure coverage and balance, not just one FID.</p>",
    must: ["Lucic: most losses tie under equal budgets and restarts", "Equal tuning budgets and multiple seeds", "R3GAN: RpGAN + R1 + R2, convergence, no tricks, modern backbone"],
    nice: ["StackedMNIST result: R1 alone diverged; full loss covered all 1,000 modes"],
    senior: ["Separates loss, architecture and budget effects; connects to the lab's seed spread"],
    flags: ["Concludes that the choice of loss never matters", "Quotes FID gains without settings"],
    follow: ["What is a relativistic discriminator?", "Why might R2 matter when R1 alone is not enough?", "How would you design a fair comparison of two GAN losses with a fixed GPU budget?"] }
];

Course.lesson({
  id: "m13-l03",
  setup() {
    Dst.init(); Sat.init(); Par.init(); Dir.init(); Lab.init();
    Course.onTheme(() => { Dst.render(); Sat.render(); Par.render(); Dir.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
