/* Lesson 13.6 · Denoising diffusion */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const f3 = (v) => isFinite(v) ? v.toFixed(3) : "–";
const sciS = (v, d = 2) => { if (!isFinite(v)) return "–"; if (v === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(v))); if (e >= -2 && e < 4) return v.toFixed(Math.max(0, d + 1 - Math.max(e, 0))); return (v / Math.pow(10, e)).toFixed(d) + " × 10" + String(e).replace("-", "⁻").replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]); };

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

/* ================= Shared toy and the tiny DDPM (module 13) ================= */
/* The block between DIFFCORE-BEGIN and DIFFCORE-END is the exact code that produced the lesson's measured numbers in Node. */
/* DIFFCORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7 and 13.3) */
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
/* dd6ModeHist: the per-mode frequency histogram of module 13's shared toy (same definition as 13.3's gn3ModeHist).
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target = 1/K per mode and 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function dd6ModeHist(pts, centres) {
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

/* spread inside the modes: per-coordinate RMS distance of the good samples to their centre (target samples: about 0.097) */
function dd6Spread(pts, centres) {
  let ss = 0, ng = 0;
  for (let i = 0; i < pts.length / 2; i++) { const x = pts[2 * i], y = pts[2 * i + 1]; let bd = TOY_R * TOY_R, hit = false; for (const c of centres) { const d = (x - c[0]) ** 2 + (y - c[1]) ** 2; if (d <= bd) { bd = d; hit = true; } } if (hit) { ss += bd; ng++; } }
  return ng ? Math.sqrt(ss / ng / 2) : NaN;
}
/* target samples of the toy (seeded exactly as 13.3's gn3TargetSamples), for the reference view */
function dd6TargetSamples(toy, seed, n) {
  const C = toyCentres(toy), u = rngU(seed * 104729 + 3), g = gauss(rngU(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * C.length); p[2 * i] = C[k][0] + TOY_SD * g(); p[2 * i + 1] = C[k][1] + TOY_SD * g(); }
  return p;
}

/* noise schedules with T steps: arrays indexed 1..T (index 0: no noise, abar = 1) */
const DD6_T = 1000;
function dd6Schedule(kind, T) {
  const beta = new Float64Array(T + 1), abar = new Float64Array(T + 1); abar[0] = 1;
  if (kind === "linear") { for (let t = 1; t <= T; t++) beta[t] = 1e-4 + (0.02 - 1e-4) * (t - 1) / (T - 1); }
  else { const s = 0.008, f = (t) => Math.cos(((t / T) + s) / (1 + s) * Math.PI / 2) ** 2; for (let t = 1; t <= T; t++) beta[t] = Math.min(1 - f(t) / f(t - 1), 0.999); }
  for (let t = 1; t <= T; t++) abar[t] = abar[t - 1] * (1 - beta[t]);
  return { kind, T, beta, abar };
}

/* timestep embedding: sinusoids of t/T at E/2 frequencies (Transformer-style) */
const DD6_E = 16;
function dd6Embed(t, T, out, off) {
  const u = t / T;
  for (let k = 0; k < DD6_E / 2; k++) { const w = Math.pow(2, k) * Math.PI; out[off + 2 * k] = Math.sin(w * u); out[off + 2 * k + 1] = Math.cos(w * u); }
}

/* the denoiser: an MLP [x_t (2), emb(t) (16)] -> H -> H -> 2 with ReLU */
function dd6Net(H, g) {
  const nin = 2 + DD6_E, m = (n, s) => Float64Array.from({ length: n }, () => g() * s);
  const P = { W1: m(H * nin, Math.sqrt(2 / nin)), b1: new Float64Array(H), W2: m(H * H, Math.sqrt(2 / H)), U2: m(H * DD6_E, Math.sqrt(1 / DD6_E)), b2: new Float64Array(H), W3: m(2 * H, Math.sqrt(1 / H)), b3: new Float64Array(2) };
  return { nin, H, P, keys: ["W1", "b1", "W2", "U2", "b2", "W3", "b3"], h1: new Float64Array(H), h2: new Float64Array(H), out: new Float64Array(2) };
}
function dd6Fwd(n, x) {
  const { nin, H, P, h1, h2, out } = n;
  for (let j = 0; j < H; j++) { let s = P.b1[j]; const o = j * nin; for (let i = 0; i < nin; i++) s += P.W1[o + i] * x[i]; h1[j] = s > 0 ? s : 0; }
  for (let j = 0; j < H; j++) { let s = P.b2[j]; const o = j * H, oe = j * DD6_E; for (let i = 0; i < DD6_E; i++) s += P.U2[oe + i] * x[2 + i]; for (let i = 0; i < H; i++) s += P.W2[o + i] * h1[i]; h2[j] = s > 0 ? s : 0; }
  for (let j = 0; j < 2; j++) { let s = P.b3[j]; const o = j * H; for (let i = 0; i < H; i++) s += P.W3[o + i] * h2[i]; out[j] = s; }
  return out;
}
function dd6Bwd(n, x, dout, G, d1, d2) {
  const { nin, H, P, h1, h2 } = n;
  for (let i = 0; i < H; i++) d2[i] = 0;
  for (let j = 0; j < 2; j++) { const g = dout[j], o = j * H; G.b3[j] += g; for (let i = 0; i < H; i++) { G.W3[o + i] += g * h2[i]; d2[i] += g * P.W3[o + i]; } }
  for (let i = 0; i < H; i++) { if (h2[i] <= 0) d2[i] = 0; d1[i] = 0; }
  for (let j = 0; j < H; j++) { const g = d2[j]; if (g === 0) continue; const o = j * H; G.b2[j] += g; const oe = j * DD6_E; for (let i = 0; i < DD6_E; i++) G.U2[oe + i] += g * x[2 + i]; for (let i = 0; i < H; i++) { G.W2[o + i] += g * h1[i]; d1[i] += g * P.W2[o + i]; } }
  for (let j = 0; j < H; j++) { const g = h1[j] > 0 ? d1[j] : 0; if (g === 0) continue; const o = j * nin; G.b1[j] += g; for (let i = 0; i < nin; i++) G.W1[o + i] += g * x[i]; }
}

/* one training run: options {toy, sched, param ("eps" | "x0"), seed, steps, batch, H, lr} */
function dd6Run(opt) {
  const o = Object.assign({ toy: "ring", sched: "linear", param: "eps", seed: 1, steps: 3000, batch: 128, H: 32, lr: 2e-2, T: DD6_T }, opt);
  const C = toyCentres(o.toy), S = dd6Schedule(o.sched, o.T);
  const g = gauss(rngU(o.seed * 7919 + 11)), u = rngU(o.seed * 104729 + 17);
  const net = dd6Net(o.H, g);
  const G = {}; for (const k of net.keys) G[k] = new Float64Array(net.P[k].length);
  const M = net.keys.map(k => new Float64Array(net.P[k].length)), V = net.keys.map(k => new Float64Array(net.P[k].length));
  const x = new Float64Array(net.nin), d1 = new Float64Array(o.H), d2 = new Float64Array(o.H), dout = new Float64Array(2);
  let step = 0; const lossHist = [];
  let lossAcc = 0, lossN = 0;
  function trainStep() {
    for (const k of net.keys) G[k].fill(0);
    let L = 0;
    for (let b = 0; b < o.batch; b++) {
      const k = Math.floor(u() * C.length), x0 = C[k][0] + TOY_SD * g(), y0 = C[k][1] + TOY_SD * g();
      const t = 1 + Math.floor((b + u()) / o.batch * o.T), a = S.abar[t], sa = Math.sqrt(a), sb = Math.sqrt(1 - a);
      const e0 = g(), e1 = g();
      x[0] = sa * x0 + sb * e0; x[1] = sa * y0 + sb * e1; dd6Embed(t, o.T, x, 2);
      const y = dd6Fwd(net, x);
      const t0 = o.param === "eps" ? e0 : x0, t1 = o.param === "eps" ? e1 : y0;
      const r0 = y[0] - t0, r1 = y[1] - t1; L += r0 * r0 + r1 * r1;
      dout[0] = 2 * r0 / (2 * o.batch); dout[1] = 2 * r1 / (2 * o.batch);
      dd6Bwd(net, x, dout, G, d1, d2);
    }
    step++;
    const lr = o.lr * (0.05 + 0.95 * 0.5 * (1 + Math.cos(Math.PI * step / o.steps))), b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, step), c2 = 1 - Math.pow(b2, step);
    net.keys.forEach((k, i) => { const p = net.P[k], gg = G[k], m = M[i], v = V[i]; for (let j = 0; j < p.length; j++) { m[j] = b1 * m[j] + (1 - b1) * gg[j]; v[j] = b2 * v[j] + (1 - b2) * gg[j] * gg[j]; p[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
    lossAcc += L / (2 * o.batch); lossN++;
    if (step % 100 === 0) { lossHist.push(lossAcc / lossN); lossAcc = 0; lossN = 0; }
  }
  function advance(k) { for (let i = 0; i < k && step < o.steps; i++) trainStep(); return step >= o.steps; }
  return { o, C, S, net, advance, get step() { return step; }, lossHist };
}

/* respaced ancestral sampler (Nichol & Dhariwal's respacing): nS steps evenly spread over 1..T.
   Returns a sampler object that can be advanced a few steps at a time. */
function dd6Sampler(run, nS, n, seed, varKind, clip) {
  const { o, S, net } = run, T = o.T;
  const tau = [0]; for (let i = 1; i <= nS; i++) tau.push(Math.round(i * T / nS));
  const g = gauss(rngU(seed * 15485863 + 5));
  const pts = new Float64Array(2 * n); for (let i = 0; i < 2 * n; i++) pts[i] = g();
  const x = new Float64Array(net.nin), H = o.H, P = net.P, nin = net.nin;
  const base = new Float64Array(H), base2 = new Float64Array(H), W2T = new Float64Array(H * H);
  for (let j = 0; j < H; j++) for (let q = 0; q < H; q++) W2T[q * H + j] = P.W2[j * H + q];
  let i = nS;
  function stepOnce() {
    const t = tau[i], tp = tau[i - 1], a = S.abar[t], ap = S.abar[tp], bt = 1 - a / ap;
    const c0 = Math.sqrt(ap) * bt / (1 - a), c1 = Math.sqrt(1 - bt) * (1 - ap) / (1 - a);
    const sig = i > 1 ? Math.sqrt(varKind === "beta" ? bt : (1 - ap) / (1 - a) * bt) : 0;
    dd6Embed(t, T, x, 2);
    /* the embedding's contribution to layer 1 is the same for every sample at this step */
    for (let j = 0; j < H; j++) { let s = P.b1[j]; const off = j * nin; for (let q = 2; q < nin; q++) s += P.W1[off + q] * x[q]; base[j] = s; let s2 = P.b2[j]; const oe = j * DD6_E; for (let q = 0; q < DD6_E; q++) s2 += P.U2[oe + q] * x[2 + q]; base2[j] = s2; }
    const h1 = net.h1, h2 = net.h2, sa = Math.sqrt(a), sb = Math.sqrt(1 - a);
    for (let p = 0; p < n; p++) {
      const xx = pts[2 * p], yy = pts[2 * p + 1];
      for (let j = 0; j < H; j++) { const off = j * nin, s = base[j] + P.W1[off] * xx + P.W1[off + 1] * yy; h1[j] = s > 0 ? s : 0; }
      for (let j = 0; j < H; j++) h2[j] = base2[j];
      for (let q = 0; q < H; q++) { const hq = h1[q]; if (hq === 0) continue; const off = q * H; for (let j = 0; j < H; j++) h2[j] += W2T[off + j] * hq; }
      for (let j = 0; j < H; j++) if (h2[j] < 0) h2[j] = 0;
      let o0 = P.b3[0], o1 = P.b3[1]; for (let q = 0; q < H; q++) { o0 += P.W3[q] * h2[q]; o1 += P.W3[H + q] * h2[q]; }
      let x0, y0;
      if (o.param === "eps") { x0 = (xx - sb * o0) / sa; y0 = (yy - sb * o1) / sa; } else { x0 = o0; y0 = o1; }
      if (clip) { x0 = x0 > 3 ? 3 : x0 < -3 ? -3 : x0; y0 = y0 > 3 ? 3 : y0 < -3 ? -3 : y0; }
      pts[2 * p] = c0 * x0 + c1 * xx + sig * g(); pts[2 * p + 1] = c0 * y0 + c1 * yy + sig * g();
    }
    i--;
  }
  function advance(k) { for (let q = 0; q < k && i > 0; q++) stepOnce(); return i <= 0; }
  return { pts, advance, get left() { return i; }, nS };
}
/* DIFFCORE-END */

/* dd6DrawHist: the module's per-mode frequency histogram, drawn into an SVG with viewBox 0 0 360 210 (13.3's gn3DrawHist, same look).
   h is a result of dd6ModeHist. Left panel: one bar per mode against the target's reference bar (dashed outline,
   1/K of the samples: 12.5% on the ring, 4% on the grid). Right panel: the "outside all modes" bin on its own
   0–100% axis, target 0%. The title line gives the total variation distance. */
function dd6DrawHist(svg, h, label) {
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

/* scatter of 2D points on a square canvas, -3.2..3.2, with the toy's modes as dashed circles */
function dd6Scatter(cv, pts, C, opts) {
  const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
  const o = opts || {}, W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
  ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
  ctx.strokeStyle = rgba(rgbOf("--ink"), 0.5); ctx.setLineDash([3, 3]);
  for (const c of C) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); }
  ctx.setLineDash([]);
  const good = rgba(rgbOf("--accent"), 0.55), bad = rgba(rgbOf("--hot"), 0.55), plain = rgba(rgbOf("--ink"), 0.45);
  const n = (o.n || pts.length / 2);
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1];
    let col = plain;
    if (!o.plain) { let near = false; for (const c of C) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy <= TOY_R * TOY_R) { near = true; break; } } col = near ? good : bad; }
    ctx.fillStyle = col; ctx.fillRect(X(x) - 1.5, Y(y) - 1.5, 3, 3);
  }
}

/* ================= Widget 1: the forward process ================= */
const DD6_SCH = { linear: dd6Schedule("linear", DD6_T), cosine: dd6Schedule("cosine", DD6_T) };
const dd6SchName = (v) => v ? "cosine" : "linear";
function dd6First(S, f) { for (let t = 1; t <= S.T; t++) if (f(S.abar[t])) return t; return S.T; }
function dd6Count(S, f) { let n = 0; for (let t = 1; t <= S.T; t++) if (f(S.abar[t])) n++; return n; }
/* the drawn image: 64 x 64 values in [-1, 1]: dark background, a bright disc, a grey square, fine stripes */
const DD6_IMG = (function () {
  const N = 64, a = new Float64Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = -1;
    if ((x - 20) ** 2 + (y - 20) ** 2 <= 144) v = 1;
    if (x >= 36 && x < 58 && y >= 8 && y < 30) v = 0.2;
    if (x >= 6 && x < 58 && y >= 38 && y < 58) v = (Math.floor(y / 2) % 2) ? 1 : -1;
    a[y * N + x] = v;
  }
  return { N, a };
})();
const DD6_IMG_NOISE = (function () { const g = gauss(rngU(606)), n = new Float64Array(64 * 64); for (let i = 0; i < n.length; i++) n[i] = g(); return n; })();
const DD6_FWD_PTS = (function () { const p = dd6TargetSamples("ring", 1, 1000), g = gauss(rngU(707)), e = new Float64Array(2000); for (let i = 0; i < 2000; i++) e[i] = g(); return { p, e }; })();

const Fwd = (function () {
  let t = 100, sch = 0;
  function drawImg(a) {
    const cv = $("#dd6FwImg"), ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const N = DD6_IMG.N, off = document.createElement("canvas"); off.width = N; off.height = N;
    const oc = off.getContext && off.getContext("2d"); if (!oc || !oc.createImageData) return;
    const im = oc.createImageData(N, N), lo = rgbOf("--sunk"), hi = rgbOf("--ink"), sa = Math.sqrt(a), sb = Math.sqrt(1 - a);
    for (let i = 0; i < N * N; i++) {
      const v = sa * DD6_IMG.a[i] + sb * DD6_IMG_NOISE[i], f = Math.min(1, Math.max(0, (v + 1) / 2));
      for (let c = 0; c < 3; c++) im.data[4 * i + c] = Math.round(lo[c] + (hi[c] - lo[c]) * f);
      im.data[4 * i + 3] = 255;
    }
    oc.putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, cv.width, cv.height);
  }
  function drawCurves() {
    const svg = $("#dd6FwCurve"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
    const x0 = 40, x1 = 346, X = (v) => x0 + v / DD6_T * (x1 - x0);
    /* top panel: abar_t; bottom panel: log SNR */
    const a0 = 26, a1 = 120, Ya = (v) => a1 - v * (a1 - a0);
    const l0 = 160, l1 = 270, LMAX = 12, LMIN = -14, Yl = (v) => l0 + (LMAX - Math.max(LMIN, Math.min(LMAX, v))) / (LMAX - LMIN) * (l1 - l0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "ᾱ_t: share of the signal's variance left");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Ya(v), x2: x1, y2: Ya(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Ya(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    txt(svg, { x: 4, y: 148, class: "rs-t" }, "log SNR = log(ᾱ_t / (1 − ᾱ_t))");
    [10, 0, -10].forEach(v => { svgEl("line", { x1: x0, y1: Yl(v), x2: x1, y2: Yl(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Yl(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [0, 250, 500, 750, 1000].forEach(v => txt(svg, { x: X(v), y: l1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: x1, y: l1 + 27, "text-anchor": "end", class: "rs-n" }, "step t");
    [["linear", acc, "0"], ["cosine", hot, "5 3"]].forEach(([k, col, dash]) => {
      const S = DD6_SCH[k]; let da = "", dl = "";
      for (let s = 1; s <= DD6_T; s += 3) { da += (da ? "L" : "M") + X(s).toFixed(1) + " " + Ya(S.abar[s]).toFixed(1); dl += (dl ? "L" : "M") + X(s).toFixed(1) + " " + Yl(Math.log(S.abar[s] / (1 - S.abar[s]))).toFixed(1); }
      svgEl("path", { d: da, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash }, svg);
      svgEl("path", { d: dl, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash }, svg);
      const th = dd6First(S, (a) => a < 0.5);
      svgEl("circle", { cx: X(th), cy: Ya(S.abar[th]), r: 3.5, fill: col }, svg);
    });
    svgEl("line", { x1: X(t), y1: a0 - 4, x2: X(t), y2: l1, stroke: ink, "stroke-width": 1, "stroke-dasharray": "2 2" }, svg);
    txt(svg, { x: x1, y: 14, "text-anchor": "end", class: "rs-n", style: "fill:" + acc }, "linear");
    txt(svg, { x: x1 - 44, y: 14, "text-anchor": "end", class: "rs-n", style: "fill:" + hot }, "cosine");
  }
  function render() {
    const k = dd6SchName(sch), S = DD6_SCH[k], a = t ? S.abar[t] : 1, sa = Math.sqrt(a), sb = Math.sqrt(1 - a);
    $("#dd6FwTo").textContent = String(t);
    drawImg(a);
    const P = DD6_FWD_PTS, q = new Float64Array(2000);
    for (let i = 0; i < 2000; i++) q[i] = sa * P.p[i] + sb * P.e[i];
    dd6Scatter($("#dd6FwToy"), q, toyCentres("ring"), { plain: true });
    drawCurves();
    const snr = a / (1 - a), other = DD6_SCH[dd6SchName(1 - sch)];
    $("#dd6FwRes").innerHTML = resHTML([
      ["ᾱ_t", t ? sciS(a, 3) : "1", "signal coefficient √ᾱ = " + sciS(sa, 3)],
      ["Noise std", sciS(sb, 3), "√(1 − ᾱ_t), per coordinate or pixel"],
      ["SNR", t ? sciS(snr, 3) : "∞", t ? "log SNR = " + Math.log(snr).toFixed(2) : "no noise yet"],
      ["Half the signal gone", "t = " + dd6First(S, (v) => v < 0.5), "ᾱ_t < 0.5 (" + dd6SchName(1 - sch) + ": t = " + dd6First(other, (v) => v < 0.5) + ")"],
      ["Steps with ᾱ_t < 0.01", String(dd6Count(S, (v) => v < 0.01)), "of 1,000 (" + dd6SchName(1 - sch) + ": " + dd6Count(other, (v) => v < 0.01) + ")"]
    ]);
  }
  function init() {
    $("#dd6FwT").addEventListener("input", (ev) => { t = +ev.target.value; render(); });
    segInit("dd6FwS", sch, (v) => { sch = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 2: the posterior q(x_{t-1} | x_t, x_0) ================= */
/* true-ELBO weight on ||eps - eps_hat||^2 with sigma_t^2 = beta-tilde_t: lambda_t = beta_t / (2 alpha_t (1 - abar_{t-1})), t >= 2,
   normalized so that its mean over t = 2..T is 1 (L_simple gives every t the weight 1) */
function dd6ElboW(S) {
  const w = new Float64Array(S.T + 1); let s = 0;
  for (let t = 2; t <= S.T; t++) { w[t] = S.beta[t] / (2 * (1 - S.beta[t]) * (1 - S.abar[t - 1])); s += w[t]; }
  const m = s / (S.T - 1); for (let t = 2; t <= S.T; t++) w[t] /= m;
  return w;
}
const DD6_ELBOW = { linear: dd6ElboW(DD6_SCH.linear), cosine: dd6ElboW(DD6_SCH.cosine) };
function dd6Post(S, t, x0, xt) {
  const b = S.beta[t], a = S.abar[t], ap = S.abar[t - 1];
  const c0 = Math.sqrt(ap) * b / (1 - a), c1 = Math.sqrt(1 - b) * (1 - ap) / (1 - a), vt = (1 - ap) / (1 - a) * b;
  return { b, a, ap, c0, c1, mu: c0 * x0 + c1 * xt, vt };
}
const Post = (function () {
  let t = 100, sch = 0, eps = 1;
  const X0 = 2;
  function render() {
    const k = dd6SchName(sch), S = DD6_SCH[k], p0 = dd6Post(S, t, X0, 0), xt = Math.sqrt(p0.a) * X0 + Math.sqrt(1 - p0.a) * eps, p = dd6Post(S, t, X0, xt);
    const muEps = (xt - p.b / Math.sqrt(1 - p.a) * eps) / Math.sqrt(1 - p.b);
    $("#dd6PoTo").textContent = String(t); $("#dd6PoEo").textContent = eps.toFixed(1);
    /* densities */
    const svg = $("#dd6PoSvg"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), mut = css("--muted"), line = css("--line");
    const x0p = 20, x1p = 340, y0p = 30, y1p = 150, XL = -4, XR = 4, X = (v) => x0p + (v - XL) / (XR - XL) * (x1p - x0p);
    const N = (x, m, v) => Math.exp(-0.5 * (x - m) ** 2 / v) / Math.sqrt(2 * Math.PI * v);
    const mPrior = Math.sqrt(p.ap) * X0, vPrior = 1 - p.ap, sdPost = Math.sqrt(p.vt);
    const top = Math.max(N(p.mu, p.mu, p.vt), N(mPrior, mPrior, vPrior));
    const Y = (v) => y1p - Math.min(1, v / top) * (y1p - y0p);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "x_{t−1}: before seeing x_t (grey) and after (accent)");
    svgEl("line", { x1: x0p, y1: y1p, x2: x1p, y2: y1p, stroke: line, "stroke-width": 1 }, svg);
    [-4, -2, 0, 2, 4].forEach(v => txt(svg, { x: X(v), y: y1p + 14, "text-anchor": "middle", class: "rs-n" }, String(v)));
    let dP = "", dQ = "";
    for (let i = 0; i <= 320; i++) { const x = XL + (XR - XL) * i / 320; dP += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(N(x, mPrior, vPrior)).toFixed(1); dQ += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(N(x, p.mu, p.vt)).toFixed(1); }
    svgEl("path", { d: dP, fill: "none", stroke: mut, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg);
    svgEl("path", { d: dQ, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    const mark = (v, col, lab, dy) => { if (v < XL || v > XR) return; svgEl("line", { x1: X(v), y1: y0p - 6, x2: X(v), y2: y1p, stroke: col, "stroke-width": 1.2 }, svg); txt(svg, { x: X(v), y: y0p - 10 + dy, "text-anchor": "middle", class: "rs-n", style: "fill:" + col }, lab); };
    mark(X0, ink, "x₀", 0); mark(xt, hot, "x_t", 0);
    txt(svg, { x: 4, y: 182, class: "rs-n" }, "posterior std " + sdPost.toPrecision(3) + " · prior std " + Math.sqrt(vPrior).toPrecision(3));
    /* ELBO weight panel */
    const sv2 = $("#dd6PoW"); sv2.innerHTML = "";
    const W = DD6_ELBOW[k], gx0 = 44, gx1 = 346, gy0 = 26, gy1 = 130, LT = 2, LB = -3;
    const GX = (v) => gx0 + v / DD6_T * (gx1 - gx0), GY = (v) => gy0 + (LT - Math.max(LB, Math.min(LT, Math.log10(v)))) / (LT - LB) * (gy1 - gy0);
    txt(sv2, { x: 4, y: 14, class: "rs-t" }, "Weight on step t: true ELBO (accent) vs L_simple (dashed)");
    [2, 1, 0, -1, -2, -3].forEach(v => { svgEl("line", { x1: gx0, y1: GY(Math.pow(10, v)), x2: gx1, y2: GY(Math.pow(10, v)), stroke: line, "stroke-width": 0.5 }, sv2); txt(sv2, { x: gx0 - 4, y: GY(Math.pow(10, v)) + 4, "text-anchor": "end", class: "rs-n" }, v === 0 ? "1" : "10" + (v < 0 ? "⁻" : "") + "⁰¹²³"[Math.abs(v)]); });
    [0, 500, 1000].forEach(v => txt(sv2, { x: GX(v), y: gy1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)));
    let dW = ""; for (let s = 2; s <= DD6_T; s += 2) dW += (dW ? "L" : "M") + GX(s).toFixed(1) + " " + GY(W[s]).toFixed(1);
    svgEl("path", { d: dW, fill: "none", stroke: acc, "stroke-width": 2 }, sv2);
    svgEl("line", { x1: gx0, y1: GY(1), x2: gx1, y2: GY(1), stroke: ink, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, sv2);
    svgEl("circle", { cx: GX(t), cy: GY(W[t]), r: 3.5, fill: hot }, sv2);
    $("#dd6PoRes").innerHTML = resHTML([
      ["β_t", sciS(p.b, 3), "ᾱ_{t−1} = " + sciS(p.ap, 3) + ", ᾱ_t = " + sciS(p.a, 3)],
      ["x_t", xt.toFixed(3), "√ᾱ_t·2 + √(1 − ᾱ_t)·ε"],
      ["Posterior mean", p.mu.toFixed(3), sciS(p.c0, 3) + "·x₀ + " + sciS(p.c1, 3) + "·x_t; from ε: " + muEps.toFixed(3)],
      ["Posterior variance", sciS(p.vt, 3), "β̃_t; β̃_t / β_t = " + (p.vt / p.b).toFixed(3)],
      ["ELBO weight at t", sciS(W[t], 3), "× the L_simple weight (mean over t = 1)"]
    ]);
  }
  function init() {
    $("#dd6PoT").addEventListener("input", (ev) => { t = +ev.target.value; render(); });
    $("#dd6PoE").addEventListener("input", (ev) => { eps = +ev.target.value; render(); });
    segInit("dd6PoS", sch, (v) => { sch = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 3: what the denoiser sees ================= */
/* exact posterior mean E[x0 | x_t] for the ring mixture: component k gives x_t ~ N(alpha mu_k, (alpha^2 s^2 + sigma^2) I) */
function dd6BayesX0(C, al, sg, xt) {
  const s2 = TOY_SD * TOY_SD, v = al * al * s2 + sg * sg, g = al * s2 / v;
  let lw = [], mx = -Infinity;
  for (const c of C) { const dx = xt[0] - al * c[0], dy = xt[1] - al * c[1], l = -0.5 * (dx * dx + dy * dy) / v; lw.push(l); if (l > mx) mx = l; }
  let Z = 0, ex = 0, ey = 0, wmax = 0;
  C.forEach((c, k) => { const w = Math.exp(lw[k] - mx); Z += w; ex += w * (c[0] + g * (xt[0] - al * c[0])); ey += w * (c[1] + g * (xt[1] - al * c[1])); });
  C.forEach((c, k) => { wmax = Math.max(wmax, Math.exp(lw[k] - mx) / Z); });
  return { x: ex / Z, y: ey / Z, wmax };
}
const DD6_X0 = [2.06, 0.07];
const DD6_EPS = [[0.9, -0.4], [-1.1, 1.3], [0.2, 1.6]];
const Tgt = (function () {
  let t = 250, sch = 0, draw = 0;
  function render() {
    const S = DD6_SCH[dd6SchName(sch)], a = S.abar[t], al = Math.sqrt(a), sg = Math.sqrt(1 - a), snr = a / (1 - a);
    const e = DD6_EPS[draw], x0 = DD6_X0, xt = [al * x0[0] + sg * e[0], al * x0[1] + sg * e[1]], C = toyCentres("ring");
    const b = dd6BayesX0(C, al, sg, xt), bx = [b.x, b.y], be = [(xt[0] - al * bx[0]) / sg, (xt[1] - al * bx[1]) / sg];
    const v = [al * e[0] - sg * x0[0], al * e[1] - sg * x0[1]], bv = [al * be[0] - sg * bx[0], al * be[1] - sg * bx[1]];
    $("#dd6TgTo").textContent = String(t);
    const svg = $("#dd6TgSvg"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line"), mut = css("--muted");
    const W = 300, S2 = W / 6.4, X = (u) => 10 + W / 2 + u * S2, Y = (u) => 10 + W / 2 - u * S2;
    svgEl("rect", { x: 10, y: 10, width: W, height: W, fill: "none", stroke: line }, svg);
    svgEl("line", { x1: X(-3.2), y1: Y(0), x2: X(3.2), y2: Y(0), stroke: line, "stroke-width": 0.5 }, svg);
    svgEl("line", { x1: X(0), y1: Y(-3.2), x2: X(0), y2: Y(3.2), stroke: line, "stroke-width": 0.5 }, svg);
    for (const c of C) svgEl("circle", { cx: X(c[0]), cy: Y(c[1]), r: TOY_R * S2, fill: "none", stroke: mut, "stroke-dasharray": "3 3" }, svg);
    const clampP = (p) => [Math.max(-3.15, Math.min(3.15, p[0])), Math.max(-3.15, Math.min(3.15, p[1]))];
    const XT = clampP(xt);
    svgEl("line", { x1: X(al * x0[0]), y1: Y(al * x0[1]), x2: X(XT[0]), y2: Y(XT[1]), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg);
    svgEl("line", { x1: X(XT[0]), y1: Y(XT[1]), x2: X(bx[0]), y2: Y(bx[1]), stroke: acc, "stroke-width": 1.5 }, svg);
    svgEl("circle", { cx: X(x0[0]), cy: Y(x0[1]), r: 4, fill: ink }, svg);
    svgEl("rect", { x: X(al * x0[0]) - 3, y: Y(al * x0[1]) - 3, width: 6, height: 6, fill: "none", stroke: ink }, svg);
    svgEl("circle", { cx: X(XT[0]), cy: Y(XT[1]), r: 4, fill: hot }, svg);
    svgEl("circle", { cx: X(bx[0]), cy: Y(bx[1]), r: 4.5, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    txt(svg, { x: 14, y: 26, class: "rs-n" }, "● x₀   □ √ᾱ·x₀   ● x_t (orange)   ○ best guess of x₀");
    const err = 0.1, rows = [
      ["ε", "(" + e[0].toFixed(2) + ", " + e[1].toFixed(2) + ")", "(" + be[0].toFixed(2) + ", " + be[1].toFixed(2) + ")", sciS(err * sg / al, 3), sciS(snr, 3) + " (SNR)"],
      ["x₀", "(" + x0[0].toFixed(2) + ", " + x0[1].toFixed(2) + ")", "(" + bx[0].toFixed(2) + ", " + bx[1].toFixed(2) + ")", "0.100", "1"],
      ["v", "(" + v[0].toFixed(2) + ", " + v[1].toFixed(2) + ")", "(" + bv[0].toFixed(2) + ", " + bv[1].toFixed(2) + ")", sciS(err * sg, 3), sciS(snr + 1, 3) + " (SNR + 1)"]
    ];
    $("#dd6TgTab").innerHTML = "<thead><tr><th>Predict</th><th>Target</th><th>Best possible prediction</th><th class=\"num\">x₀ error from an output error of 0.1</th><th class=\"num\">Weight on ‖x₀ − x̂₀‖²</th></tr></thead><tbody>" +
      rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td class="num">${r[3]}</td><td class="num">${r[4]}</td></tr>`).join("") + "</tbody>";
    $("#dd6TgRes").innerHTML = resHTML([
      ["Noise level", "σ/α = " + sciS(sg / al, 3), "ᾱ_t = " + sciS(a, 3) + ", log SNR = " + Math.log(snr).toFixed(2)],
      ["Best guess of x₀", "(" + bx[0].toFixed(2) + ", " + bx[1].toFixed(2) + ")", "E[x₀ | x_t], exact for the ring"],
      ["Weight of the top mode", pct(b.wmax), "posterior probability of the likeliest centre"]
    ]);
  }
  function init() {
    $("#dd6TgT").addEventListener("input", (ev) => { t = +ev.target.value; render(); });
    segInit("dd6TgS", sch, (v) => { sch = v; render(); });
    segInit("dd6TgD", draw, (v) => { draw = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 4: live lab, a tiny DDPM on the toy ================= */
const Lab = (function () {
  const NS = [1000, 100, 10];
  let sch = 0, par = 0, toy = 0, seed = 1, view = 0, showTarget = false;
  let run = null, samp = null, res = {}, phase = "idle", raf = 0, trainMs = 0, sampMs = {}, curS = -1;
  const toyName = () => toy ? "grid" : "ring";
  function reset() {
    stop();
    run = dd6Run({ toy: toyName(), sched: dd6SchName(sch), param: par ? "x0" : "eps", seed });
    samp = null; res = {}; sampMs = {}; trainMs = 0; phase = "idle"; curS = -1;
    $("#dd6Run").textContent = "Train and sample";
    render();
  }
  function frame() {
    const t0 = performance.now();
    if (phase === "train") {
      let done = false;
      while (!done && performance.now() - t0 < 14) done = run.advance(10);
      trainMs += performance.now() - t0;
      if (done) { phase = "sample"; curS = 0; samp = dd6Sampler(run, NS[0], 2000, seed, "post", true); sampMs[NS[0]] = 0; }
    } else if (phase === "sample") {
      let done = false;
      while (!done && performance.now() - t0 < 14) done = samp.advance(2);
      sampMs[NS[curS]] += performance.now() - t0;
      if (done) {
        res[NS[curS]] = { pts: samp.pts, h: dd6ModeHist(samp.pts, run.C), spread: dd6Spread(samp.pts, run.C) };
        curS++;
        if (curS < NS.length) { samp = dd6Sampler(run, NS[curS], 2000, seed, "post", true); sampMs[NS[curS]] = 0; }
        else { phase = "done"; samp = null; }
      }
    }
    render();
    if (phase === "train" || phase === "sample") raf = requestAnimationFrame(frame);
    else { raf = 0; $("#dd6Run").textContent = "Train again"; }
  }
  function start() { if (raf) return; if (phase !== "idle") reset(); phase = "train"; $("#dd6Run").textContent = "Running…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (phase === "train" || phase === "sample") phase = "paused"; }
  function drawLoss() {
    const svg = $("#dd6Loss"); svg.innerHTML = "";
    const acc = css("--accent"), line = css("--line");
    const x0 = 40, x1 = 346, y0 = 22, y1 = 110, N = run.o.steps, L = run.lossHist;
    const top = par ? 2.5 : 0.6, X = (v) => x0 + v / N * (x1 - x0), Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "training loss (" + (par ? "x₀" : "ε") + " MSE per coordinate, mean of 100 steps)");
    [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(2)); });
    [0, 1000, 2000, 3000].forEach(v => txt(svg, { x: X(v), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    let d = ""; L.forEach((v, k) => { d += (k ? "L" : "M") + X(100 * (k + 1)).toFixed(1) + " " + Y(v).toFixed(1); });
    if (d) svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2 }, svg);
  }
  function render() {
    if (!run) return;
    const C = run.C, nS = NS[view];
    let pts, label;
    if (showTarget) { pts = dd6TargetSamples(toyName(), seed, 2000); label = "target samples"; }
    else if (res[nS]) { pts = res[nS].pts; label = nS + " steps"; }
    else if (samp && NS[curS] === nS) { pts = samp.pts; label = nS + " steps, " + (samp.nS - samp.left) + " done"; }
    else if (samp) { pts = samp.pts; label = NS[curS] + " steps, " + (samp.nS - samp.left) + " done"; }
    else { pts = null; label = ""; }
    if (pts) {
      dd6Scatter($("#dd6Cv"), pts, C, {});
      dd6DrawHist($("#dd6Hist"), dd6ModeHist(pts, C), label);
    } else {
      dd6Scatter($("#dd6Cv"), new Float64Array(0), C, {});
      const sv = $("#dd6Hist"); sv.innerHTML = ""; txt(sv, { x: 4, y: 14, class: "rs-t" }, phase === "train" ? "training… samples come after step 3,000" : "press Train and sample");
    }
    drawLoss();
    const r = res[nS];
    const status = phase === "train" ? "training… " + run.step + " / " + run.o.steps : phase === "sample" ? "sampling with " + NS[curS] + " steps" : phase === "done" ? "done" : phase === "paused" ? "paused" : "press Train and sample";
    $("#dd6Res").innerHTML = resHTML([
      ["Training", run.step + " / " + run.o.steps, trainMs ? (trainMs / 1000).toFixed(1) + " s in this browser · " + status : status],
      ["Modes covered", r ? r.h.modes + " / " + C.length : "–", "≥ 1% of samples within 0.3"],
      ["Good samples", r ? pct(r.h.good) : "–", "within 0.3 of a centre"],
      ["TV distance", r ? r.h.tv.toFixed(3) : "–", r ? "outside " + pct(r.h.outside) + " + imbalance " + Math.max(0, r.h.tv - r.h.outside).toFixed(3) : "half the sum of |share − target|"],
      ["Spread inside modes", r ? r.spread.toFixed(3) : "–", "target samples: 0.097"],
      ["Network passes", (nS * 2000).toLocaleString("en-US"), nS + " per sample" + (sampMs[nS] && r ? " · " + (sampMs[nS] / 1000).toFixed(1) + " s" : "")]
    ]);
    const rows = NS.map(n => { const q = res[n]; return `<tr${n === nS ? ' class="dd6-cur"' : ""}><td class="num">${n.toLocaleString("en-US")}</td><td class="num">${q ? q.h.modes + " / " + C.length : "–"}</td><td class="num">${q ? pct(q.h.good) : "–"}</td><td class="num">${q ? q.h.tv.toFixed(3) : "–"}</td><td class="num">${q ? q.spread.toFixed(3) : "–"}</td></tr>`; }).join("");
    $("#dd6Sum").innerHTML = `<thead><tr><th class="num">Steps</th><th class="num">Modes</th><th class="num">Good</th><th class="num">TV</th><th class="num">Spread</th></tr></thead><tbody>${rows}</tbody>`;
  }
  function init() {
    segInit("dd6Sch", sch, (v) => { sch = v; reset(); });
    segInit("dd6Par", par, (v) => { par = v; reset(); });
    segInit("dd6Toy", toy, (v) => { toy = v; reset(); });
    segInit("dd6Seed", seed, (v) => { seed = v; reset(); });
    segInit("dd6View", view, (v) => { view = v; render(); });
    $("#dd6Tg").addEventListener("change", (ev) => { showTarget = ev.target.checked; render(); });
    $("#dd6Run").addEventListener("click", start);
    $("#dd6Reset").addEventListener("click", reset);
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["The forward step", "q(x_t | x_{t−1}) = N(√(1 − β_t)·x_{t−1}, β_t I). Fixed, not learned. DDPM: T = 1,000, β linear from 10⁻⁴ to 0.02. The √(1 − β) shrink keeps unit variance (variance preserving)."],
  ["Closed form at any step", "q(x_t | x₀) = N(√ᾱ_t x₀, (1 − ᾱ_t) I), ᾱ_t = ∏(1 − β_s). So x_t = √ᾱ_t x₀ + √(1 − ᾱ_t) ε: train at any t with one draw of ε. Linear schedule: ᾱ_T = 4.04 × 10⁻⁵."],
  ["SNR and schedules", "SNR(t) = ᾱ_t/(1 − ᾱ_t). Linear: ᾱ < 0.5 at t = 260, 327 of 1,000 steps with ᾱ < 0.01. Cosine (s = 0.008, β ≤ 0.999): ᾱ < 0.5 at t = 497, 65 such steps. Higher resolution needs more noise (shift log SNR by 2 log(64/d))."],
  ["The posterior q(x_{t−1} | x_t, x₀)", "Gaussian. Mean (√ᾱ_{t−1}β_t/(1 − ᾱ_t))·x₀ + (√α_t(1 − ᾱ_{t−1})/(1 − ᾱ_t))·x_t = (x_t − β_t/√(1 − ᾱ_t)·ε)/√α_t. Variance β̃_t = (1 − ᾱ_{t−1})β_t/(1 − ᾱ_t)."],
  ["ELBO to the ε loss", "L = L_T + Σ KL(q(x_{t−1}|x_t,x₀) ‖ p_θ(x_{t−1}|x_t)) + L₀. Same-variance Gaussians: squared mean difference = λ_t‖ε − ε_θ‖², λ_t = β_t²/(2σ_t²α_t(1 − ᾱ_t)). L_simple sets λ_t = 1."],
  ["What L_simple changes", "Down-weights tiny-noise steps (true weight 59× average at t = 2, linear) and up-weights high noise. Worse bits/dim, better images: DDPM table 2, FID 13.51 with the bound vs 3.17 with L_simple (ε-prediction)."],
  ["DDPM's denoiser", "U-Net (PixelCNN++ backbone), sinusoidal timestep embedding added in every residual block, GroupNorm, self-attention at 16 × 16, dropout 0.1. 35.7M params (CIFAR-10), 114M (256²). ADM: attention at 32/16/8, more heads, AdaGN."],
  ["Sampling cost", "One network pass per step: DDPM 1,000 (17 s per 256 CIFAR-10 images, TPU v3-8); ADM 250. Respacing: K evenly spaced steps with β' = 1 − ᾱ_{τ_i}/ᾱ_{τ_{i−1}}. Learned variances: ~100 steps near-full FID."],
  ["ε, x₀, v", "x_t = αx₀ + σε. x̂₀ = (x_t − σε̂)/α = αx_t − σv̂, v = αε − σx₀. Output error δ → x̂₀ error σδ/α, δ, σδ. Implied weight on ‖x₀ − x̂₀‖²: SNR, 1, SNR + 1."],
  ["Min-SNR-γ", "Weight x₀ error by min(SNR, γ), γ = 5: on the ε loss min(SNR, γ)/SNR, on x₀ min(SNR, γ), on v min(SNR, γ)/(SNR + 1). 3.4× faster to FID 10 on ImageNet 256 (Hang et al.)."],
  ["Zero terminal SNR", "Stable Diffusion's schedule ends at √ᾱ_T = 0.068 (SNR 0.0047): the image mean leaks into x_T, so no very bright or dark images. Fix: rescale to SNR 0, v-prediction, sample from step T, rescale CFG (Lin et al.)."],
  ["Why diffusion trains stably and covers modes", "Regression onto known noise, no adversary; maximizes a likelihood bound = forward KL, so missed data costs. Pays hundreds of passes per sample. Toy: all 8 ring modes, ≤ 16% per mode; failure when capacity is short is blur (grid), not collapse."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "dd6q_xt", type: "numeric", diff: 1,
    stem: "<p>At some step, ᾱ_t = 0.64. A clean value x₀ = 1.5 gets the noise draw ε = −0.5. What is x_t?</p>",
    answer: 0.9, tol: 0.005, unit: "",
    mistakes: { "0.78": "That uses ᾱ_t and 1 − ᾱ_t as the coefficients. They are variances; the coefficients are their square roots, 0.8 and 0.6.", "1.2": "That is only the signal part, √ᾱ_t·x₀ = 0.8 · 1.5; the noise part √(1 − ᾱ_t)·ε = 0.6 · (−0.5) = −0.3 is missing.", "1": "That adds the noise unscaled: x₀ + ε. The variance-preserving process shrinks the signal and scales the noise." },
    explain: "<p>x_t = √ᾱ_t·x₀ + √(1 − ᾱ_t)·ε = 0.8 · 1.5 + 0.6 · (−0.5) = 1.2 − 0.3 = 0.9.</p>" },
  { id: "dd6q_closed", type: "single", diff: 1,
    stem: "<p>Why can DDPM train at step t = 700 without running 700 noising steps?</p>",
    options: [
      ["Because the network is trained only at a few fixed steps, and 700 is not one of them.", "No: t is drawn uniformly from 1..1,000 at every training step."],
      ["Because sums of independent Gaussians are Gaussian, so q(x_t | x₀) has a closed form and x_t is one draw away.", "Correct. x_t = √ᾱ_t x₀ + √(1 − ᾱ_t) ε with a single ε."],
      ["Because the reverse process is used to produce training inputs.", "The reverse process is what is being learned; training inputs come from the fixed forward process."],
      ["Because the noise schedule is learned jointly with the network.", "DDPM's schedule is fixed. Even with a learned schedule, the closed form is what makes any t cheap."]
    ], correct: [1],
    explain: "<p>M1: the T forward steps compose into one Gaussian with mean √ᾱ_t x₀ and variance 1 − ᾱ_t, so any noise level costs one line of arithmetic.</p>" },
  { id: "dd6q_target", type: "single", diff: 1,
    stem: "<p>In DDPM's recommended setup, what does the network output, and with what loss?</p>",
    options: [
      ["The clean image x₀, with the exact variational bound.", "x₀-prediction was tried and gave worse samples in Ho et al.'s early experiments; the exact bound was not the chosen loss either."],
      ["The mean of the reverse step, with an L1 loss.", "Mean prediction was the baseline in their table 2 (with the bound or a mean squared error), not the recommendation."],
      ["The added noise ε, with an unweighted squared error averaged over uniform t.", "Correct. That is L_simple: FID 3.17 on CIFAR-10 in their ablation."],
      ["A real/fake score, with a cross-entropy loss.", "That is a GAN discriminator (13.3); diffusion has no adversary."]
    ], correct: [2],
    explain: "<p>ε_θ(x_t, t) regressed onto ε with ‖ε − ε_θ‖², t uniform: the simple loss, a reweighted ELBO.</p>" },
  { id: "dd6q_order", type: "order", diff: 1,
    stem: "<p>Put one iteration of DDPM's ancestral sampler (step t &gt; 1) in order.</p>",
    items: [
      "Run the network on (x_t, t) to get ε_θ",
      "Compute x̂₀ = (x_t − √(1 − ᾱ_t)·ε_θ)/√ᾱ_t and clip it to the data range",
      "Compute the posterior mean μ̃_t(x_t, x̂₀)",
      "Draw z ~ N(0, I) and set x_{t−1} = μ̃ + σ_t z"
    ],
    start: [3, 1, 0, 2],
    explain: "<p>Network, then the implied clean estimate (clipped), then the Gaussian posterior's mean, then fresh noise scaled by the step's standard deviation. At t = 1 the last step returns the mean without noise.</p>" },
  { id: "dd6q_amp", type: "numeric", diff: 2,
    stem: "<p>At a step with ᾱ_t = 0.2, an ε-prediction network is off by 0.1 in one coordinate. How far off is the implied x̂₀ in that coordinate?</p>",
    answer: 0.2, tol: 0.005, unit: "",
    mistakes: { "0.05": "That is (α/σ)·0.1, the inverse factor. x̂₀ = (x_t − σε̂)/α, so the error is (σ/α)·0.1.", "0.4": "That uses the variance ratio (1 − ᾱ)/ᾱ = 4 instead of its square root, 2.", "0.1": "That is x₀-prediction, where an output error passes through unchanged." },
    explain: "<p>σ/α = √0.8/√0.2 = 2, so the x̂₀ error is 2 · 0.1 = 0.2. As ᾱ_t → 0 the factor grows without bound: the reason ε-prediction fails at very high noise and v-prediction (factor σ) does not.</p>" },
  { id: "dd6q_simple", type: "multi", diff: 2,
    stem: "<p>Which statements about L_simple are true? Select all.</p>",
    options: [
      ["It is the ε-form of the bound with each step's weight λ_t replaced by 1.", "True: M3, last step."],
      ["Each step's term still has the posterior mean as its minimizer, so a perfect network is the same under both losses.", "True: reweighting changes how capacity is shared between steps, not what each step's optimum is."],
      ["It gives better bits per dimension than training on the true bound.", "False: Ho et al. found the true bound gives better codelengths; L_simple gives better samples."],
      ["It trains the reverse variances.", "False: L_simple does not depend on Σ_θ. Improved DDPM adds 0.001·L_vlb to learn them."],
      ["Relative to the bound, it down-weights the steps with the least noise.", "True: the bound's weight at t = 2 on the linear schedule is 59 times the average."]
    ], correct: [0, 1, 4],
    explain: "<p>L_simple is a reweighted ELBO: same per-step targets, flatter weights, better FID, worse likelihood, and no signal for the variance.</p>" },
  { id: "dd6q_code", type: "code", diff: 2,
    stem: "<p>This sampler step produces samples that drift and blur. Which line is wrong?</p><pre><code>eps = net(x, t)                                       # line 1\nmean = (x - beta[t] / sqrt(1 - abar[t]) * eps) / sqrt(abar[t])   # line 2\nif t &gt; 1:\n    x = mean + sqrt(beta_tilde[t]) * randn_like(x)        # line 4\nelse:\n    x = mean                                            # line 6</code></pre>",
    options: [
      ["Line 1: the network should get x₀, not x.", "The network only ever sees the noisy x_t; x₀ is what it estimates."],
      ["Line 2: the mean must be divided by √α_t, not √ᾱ_t.", "Correct. μ̃ = (x_t − β_t/√(1 − ᾱ_t)·ε)/√α_t. Dividing by √ᾱ_t inflates every step's mean, more at larger t."],
      ["Line 4: the noise should use β_t, never β̃_t.", "Both fixed choices are valid (Ho et al. found them similar); this is not the bug."],
      ["Line 6: noise must be added at the last step too.", "The last step returns the mean; adding noise would leave visible noise in the sample."]
    ], correct: [1],
    explain: "<p>Per step the scale should be 1/√α_t ≈ 1 + β_t/2. With 1/√ᾱ_t it is up to 1/0.0064 at t = T on the linear schedule: the chain is wrong from the first step.</p>" },
  { id: "dd6q_gn", type: "single", diff: 2,
    stem: "<p>Why do diffusion U-Nets use GroupNorm rather than BatchNorm?</p>",
    options: [
      ["Because GroupNorm has fewer parameters.", "Parameter count is not the reason; both have a scale and shift per channel."],
      ["Because each image in a batch has its own noise level, so batch statistics would mix nearly clean and nearly pure-noise inputs, and batches are small.", "Correct. GroupNorm normalizes each sample on its own."],
      ["Because BatchNorm cannot be combined with attention layers.", "It can; that is not why."],
      ["Because GroupNorm makes the network invariant to t.", "The network must not be invariant to t; it gets t through the embedding in every block."]
    ], correct: [1],
    explain: "<p>Lesson 4.3's argument, with an extra twist: in a diffusion batch the samples are not even from the same input distribution, because t differs per sample.</p>" },
  { id: "dd6q_guid", type: "single", diff: 2,
    stem: "<p>In ADM, raising the classifier-guidance scale from 1 to 10 on the conditional ImageNet model did what to precision and recall?</p>",
    options: [
      ["Both rose.", "Guidance is a trade-off, not a free gain."],
      ["Precision rose (0.82 → 0.88) and recall fell (0.52 → 0.32).", "Correct: fidelity up, diversity down, FID best in between (their table 4)."],
      ["Precision fell and recall rose.", "The other way round: guidance pushes samples toward class-typical regions."],
      ["Neither changed; only the Inception score changed.", "Both moved strongly."]
    ], correct: [1],
    explain: "<p>The guided mean μ + sΣ∇ log p(y | x_t) sharpens the class-conditional distribution, which is a fidelity–diversity knob like BigGAN's truncation.</p>" },
  { id: "dd6q_ratio", type: "numeric", diff: 3,
    stem: "<p>For DDPM's linear schedule (β₁ = 10⁻⁴, β₂ ≈ 1.199 × 10⁻⁴), what is β̃₂/β₂, the ratio of the posterior variance to the forward variance at t = 2? Three decimals.</p>",
    answer: 0.455, tol: 0.004, unit: "",
    mistakes: { "1": "β̃_t ≈ β_t holds at most steps, but not at the first ones: the ratio is (1 − ᾱ_{t−1})/(1 − ᾱ_t).", "0.5": "That would be exact if β₁ = β₂; β₂ is about 20% larger.", "0.982": "That is the ratio at t = 100." },
    explain: "<p>β̃₂/β₂ = (1 − ᾱ₁)/(1 − ᾱ₂) = 10⁻⁴ / (1 − (1 − 10⁻⁴)(1 − 1.199 × 10⁻⁴)) = 10⁻⁴ / 2.199 × 10⁻⁴ ≈ 0.455. This is why the choice between β and β̃ matters only near t = 0, and why Improved DDPM's learned interpolation between them is an easy target.</p>" },
  { id: "dd6q_v", type: "single", diff: 3,
    stem: "<p>With x_t = αx₀ + σε (α² + σ² = 1) and v = αε − σx₀, which expression recovers x₀ from a predicted v̂?</p>",
    options: [
      ["x̂₀ = (x_t − σv̂)/α", "That is the ε formula with v̂ in place of ε̂; it divides by α and is wrong for v."],
      ["x̂₀ = αx_t − σv̂", "Correct: α(αx₀ + σε) − σ(αε − σx₀) = (α² + σ²)x₀ = x₀. No division, so no blow-up as α → 0."],
      ["x̂₀ = σx_t + αv̂", "That expression recovers ε, not x₀."],
      ["x̂₀ = x_t − v̂", "Only true at α = 1, σ = 0 with v̂ = 0."]
    ], correct: [1],
    explain: "<p>(x_t, v) is (x₀, ε) rotated by the angle φ with cos φ = α: x₀ = αx_t − σv and ε = σx_t + αv. An output error δ in v becomes σδ in x̂₀.</p>" },
  { id: "dd6q_lin", type: "multi", diff: 3,
    stem: "<p>Lin et al. (2024) found that Stable Diffusion could not make very bright or very dark images. Which of these were among their fixes? Select all.</p>",
    options: [
      ["Rescale the noise schedule so that the terminal SNR is exactly zero.", "Yes: removes the signal leak at step T."],
      ["Train with v-prediction and the v loss.", "Yes: at zero SNR ε-prediction is trivial (ε = x_T), while v_T = x₀ still asks for the data."],
      ["Always start sampling from the last step T.", "Yes: some samplers started a few steps earlier."],
      ["Rescale classifier-free guidance.", "Yes: with zero terminal SNR, guidance overexposes images unless rescaled."],
      ["Switch to the linear DDPM schedule.", "No: the problem is any schedule whose ᾱ_T is not zero, and the linear schedule's is not zero either."]
    ], correct: [0, 1, 2, 3],
    explain: "<p>The leak was √ᾱ_T = 0.068: the image's mean brightness survives into x_T during training and is absent at sampling, so outputs stay at medium brightness.</p>" },
  { id: "dd6q_lab", type: "single", diff: 3,
    stem: "<p>In the lab, x₀-prediction with the cosine schedule reached up to 99.0% good samples on the ring, but its spread inside modes fell to 0.063 (target samples: 0.097). What is the best explanation?</p>",
    options: [
      ["The sampler is too short; with more steps the spread would recover.", "The 1,000-step sampler shows it; 100 steps give similar spreads. The cause is the trained network."],
      ["The flat x₀ loss gives the low-noise steps a weight of 1 where ε-prediction gives SNR, so the network barely learns the fine corrections that set the within-mode spread and pulls points toward the centres.", "Correct. M5's implied weights; the larger Node run (64 units, 20,000 steps) made it worse, 100.0% good with spread 0.051."],
      ["The clipping of x̂₀ to [−3, 3] squeezes the modes.", "Clipping only removes values beyond ±3; the modes sit at radius 2 with spread 0.1."],
      ["The good-sample measure is broken.", "The measure counts samples within 0.3 of a centre; it is working, and it cannot see spread inside that radius, which is why the lesson added the spread number."]
    ], correct: [1],
    explain: "<p>A high good share with too little spread is under-dispersion: samples land in the right places but without the data's variation. Only a within-mode measure catches it; on images the analogue is low recall at high precision.</p>" },
  { id: "dd6q_minsnr", type: "numeric", diff: 3,
    stem: "<p>Min-SNR with γ = 5, for an ε-prediction network: what weight goes on the ε loss at a step with SNR = 20?</p>",
    answer: 0.25, tol: 0.005, unit: "",
    mistakes: { "5": "That is the weight on the x₀ loss, min(SNR, γ). On the ε loss it is divided by SNR.", "1": "That would be the plain ε loss with no Min-SNR weighting.", "0.238": "That is the v-loss weight, min(SNR, γ)/(SNR + 1) = 5/21." },
    explain: "<p>The target weight on ‖x₀ − x̂₀‖² is min(20, 5) = 5. The ε loss already carries a factor SNR = 20 on x₀ errors, so its weight must be 5/20 = 0.25.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "dd6oe_eps", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why does DDPM predict the noise ε with an unweighted squared error, rather than predicting the reverse mean with the exact variational bound? What does that choice cost, and where does it break?",
    model: "<p>The reverse step's target mean is μ̃_t = (x_t − β_t/√(1 − ᾱ_t)·ε)/√α_t, so predicting ε and predicting μ̃ are equivalent up to a known affine map. Predicting μ̃ directly means outputting nearly x_t plus a tiny correction; ε has unit scale at every step, which suits one network shared across 1,000 noise levels, and ε_θ/√(1 − ᾱ_t) is an estimate of minus the score, linking DDPM to denoising score matching. The exact bound weights step t by λ_t = β_t²/(2σ_t²α_t(1 − ᾱ_t)), which is largest at the smallest t (about 59 times the average at t = 2 on the linear schedule). Those steps remove imperceptible noise; they matter for bits per dimension, not for appearance. Setting λ_t = 1 (L_simple) moves capacity to high-noise steps that decide content. In Ho et al.'s ablation: μ̃ with the bound and fixed variances, FID 13.22; ε with the bound, 13.51; ε with L_simple, 3.17.</p><p>Costs: worse likelihood (3.75 bits/dim, not competitive with likelihood models), no training signal for the variances (Improved DDPM adds 0.001·L_vlb), and at very high noise ε-prediction is trivial (ε ≈ x_t) while x̂₀ = (x_t − σε̂)/α amplifies errors by σ/α, which explodes at zero terminal SNR or in few-step sampling. Hence clipping x̂₀, v-prediction, and Min-SNR weighting.</p>",
    must: ["ε and μ̃ are affinely equivalent; ε has unit scale", "L_simple drops λ_t, which is largest at small t", "Better FID (3.17 vs ~13), worse likelihood"],
    nice: ["ε as a scaled score estimate", "L_simple does not train variances; hybrid loss"],
    senior: ["Names the high-noise failure (σ/α amplification, zero terminal SNR) and the fixes: clipping, v-prediction, Min-SNR"],
    flags: ["Says L_simple is a different model rather than a reweighted bound", "Claims ε-prediction is best at every noise level"],
    follow: ["What is the implied weight of the ε loss on x₀ errors?", "Why does L_simple not train the variances?", "What does v-prediction fix?"] },
  { id: "dd6oe_derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive q(x_t | x₀) for the DDPM forward process, then derive the mean and variance of q(x_{t−1} | x_t, x₀), and show how the mean can be written in terms of ε.",
    model: "<p><b>Closed form.</b> Induction: assume x_{t−1} = √ᾱ_{t−1}x₀ + √(1 − ᾱ_{t−1})ε̄. Then x_t = √α_t x_{t−1} + √(1 − α_t)ε_t = √ᾱ_t x₀ + [√(α_t(1 − ᾱ_{t−1}))ε̄ + √(1 − α_t)ε_t]. The bracket is a sum of independent Gaussians with variance α_t − ᾱ_t + 1 − α_t = 1 − ᾱ_t. So q(x_t | x₀) = N(√ᾱ_t x₀, (1 − ᾱ_t)I).</p><p><b>Posterior.</b> q(x_{t−1} | x_t, x₀) ∝ q(x_t | x_{t−1}) q(x_{t−1} | x₀), both Gaussian in x_{t−1}. Precision: α_t/β_t + 1/(1 − ᾱ_{t−1}) = (1 − ᾱ_t)/(β_t(1 − ᾱ_{t−1})), so β̃_t = (1 − ᾱ_{t−1})β_t/(1 − ᾱ_t). Mean = β̃_t × (√α_t x_t/β_t + √ᾱ_{t−1}x₀/(1 − ᾱ_{t−1})) = (√ᾱ_{t−1}β_t/(1 − ᾱ_t))x₀ + (√α_t(1 − ᾱ_{t−1})/(1 − ᾱ_t))x_t. Substituting x₀ = (x_t − √(1 − ᾱ_t)ε)/√ᾱ_t, the x_t coefficients sum to 1/√α_t and μ̃ = (x_t − β_t/√(1 − ᾱ_t)·ε)/√α_t.</p><p>Check numerically (linear schedule, t = 100, x₀ = 2, ε = 1): x_t = 2.215, μ̃ = 0.0191·2 + 0.9809·2.215 = 2.211 both ways; β̃/β = 0.982.</p>",
    must: ["Induction with sum of independent Gaussians, variance 1 − ᾱ_t", "Product of Gaussians: precision and mean", "β̃_t formula and μ̃ in x₀/x_t form", "ε form of μ̃"],
    nice: ["Numerical check or limiting cases (β̃ ≈ β except near t = 0)"],
    senior: ["Explains why conditioning on x₀ makes the posterior tractable, and what the model must estimate instead (E[x₀ | x_t])"],
    flags: ["Adds standard deviations instead of variances", "Forgets the Markov property when applying Bayes"],
    follow: ["What happens to β̃_t/β_t at t = 2?", "How do you sample with 50 respaced steps?", "Why is q(x_{t−1} | x_t) itself intractable?"] },
  { id: "dd6oe_gan", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare diffusion models and GANs on training stability, mode coverage and sampling cost. Use numbers where you can.",
    model: "<p><b>Stability.</b> Diffusion training is a regression onto noise that the fixed forward process computed exactly; the target does not move as the network learns, the loss decreases, and standard optimizers and EMA work (DDPM: Adam 2 × 10⁻⁴, EMA 0.9999). A GAN is a two-player game: the generator's target is a discriminator that changes at the same time, which brings saturation, oscillation and collapse, and needs penalties and careful balancing (13.3).</p><p><b>Coverage.</b> Diffusion maximizes a likelihood bound, i.e. minimizes the forward KL, so every missed data point costs; GAN generators follow a reverse-KL-like signal that tolerates missing modes. On the module's ring toy, every diffusion run covered all 8 modes with no mode above 16% of samples and 1–48% outside the modes at 1,000 steps; the GANs of 13.3 also covered the ring but left 35–62% outside. ADM's classifier-guided diffusion beat BigGAN-deep on ImageNet 256 (FID 4.59 vs 6.95) while keeping higher recall at matched precision.</p><p><b>Cost.</b> A GAN draws a sample in one network pass; DDPM needs 1,000 (17 s per 256 CIFAR-10 images on a TPU v3-8), ADM 250. Improved DDPM's learned variances get to ~100 steps; ODE solvers and distillation (13.7) to tens and one to four. Diffusion's failure mode when capacity is short is blur between modes (the toy grid: 30.8–49.6% good, near a uniform smear), not collapse.</p>",
    must: ["Regression vs game", "Forward KL / likelihood bound → coverage", "One pass vs hundreds of passes"],
    nice: ["Concrete numbers: ADM vs BigGAN FID, toy outside shares, DDPM timing"],
    senior: ["Notes the comparison depends on guidance/truncation settings and NFE, and that diffusion's characteristic failure is blur, not collapse"],
    flags: ["Says diffusion cannot fail to cover modes", "Compares FIDs without the number of network passes or guidance"],
    follow: ["How would you get diffusion to one step, and what does it cost?", "Why did unguided ADM lose to BigGAN at 256?", "Where do GANs still win in 2026?"] },
  { id: "dd6oe_dark", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You fine-tune a latent diffusion model for product photos. It cannot produce a clean pure-white background or a very dark night scene, even when the prompt asks for it; everything ends up mid-grey and washed out. Separately, when you cut sampling to 8 steps, some samples have extreme colour blotches. Diagnose both and say what you change.",
    model: "<p><b>Brightness.</b> Check the schedule's terminal SNR: compute √ᾱ_T. If it is not near zero (Stable Diffusion's is 0.068, SNR 0.0047), the image's mean (shared across all 16,384 latent values of a 64 × 64 × 4 latent) is readable in x_T during training, with an SNR about N times the per-value one. The model learns to keep that mean; at sampling it gets zero-mean noise and keeps 'medium brightness'. Fix (Lin et al.): rescale the schedule to zero terminal SNR; switch to v-prediction and v loss, because ε-prediction is trivial at zero SNR; make the sampler start at step T; rescale classifier-free guidance to avoid overexposure. Fine-tune, then verify on prompts that demand extreme brightness.</p><p><b>Blotches at 8 steps.</b> With ε-prediction, x̂₀ = (x_t − σε̂)/α amplifies errors by σ/α, which is huge at the first steps of a short schedule; with only 8 steps there is no time for later steps to correct. Check whether x̂₀ is clipped or thresholded, and whether the sampler's first step lands at a near-zero α. Fixes: v- (or x₀-) prediction, which has bounded amplification; a better few-step sampler (DDIM or DPM-Solver, 13.7) instead of ancestral steps with fixed variances; or distillation. The lesson's toy shows the same mechanism: without clipping, the cosine schedule with ε-prediction at 10 steps put 2.5–41.6% of samples far off the data.</p>",
    must: ["Non-zero terminal SNR leaks mean brightness; check √ᾱ_T", "Fixes: zero terminal SNR, v-prediction, start at T, rescale CFG", "ε-prediction's σ/α amplification at few steps"],
    nice: ["Why the mean is leaked most (averaging raises SNR)", "Clipping or a parameterization without division by α"],
    senior: ["Plans verification with targeted prompts and notes that fixing the schedule forces a change of parameterization and a fine-tune"],
    flags: ["Blames the VAE decoder or colour grading without checking the schedule", "Raises the guidance scale to force contrast"],
    follow: ["Why can't ε-prediction be used with zero terminal SNR?", "What does CFG rescaling do?", "How would you measure the brightness range of generated images?"] },
  { id: "dd6oe_sys", code: "S", label: "System design", diff: 3,
    prompt: "A factory wants 20,000 extra training images of 6 rare defect types (a few dozen real examples each) to train an on-line inspection classifier. Design a diffusion-based generation pipeline: model choice, conditioning, sampling budget and the checks before the images are used.",
    model: "<p><b>Model.</b> Fine-tune a pretrained latent diffusion model (13.8) rather than training from scratch on a few hundred images; condition on defect type (class token or text) and, where defects must sit on real parts, on an inpainting mask over a real defect-free image so the background and part geometry stay real (13.10 for control). Use v-prediction with a zero-terminal-SNR schedule if the base supports it, and keep a held-out set of real defects per type.</p><p><b>Budget.</b> Cost = images × passes × cost per pass (× 2 with classifier-free guidance). 20,000 images at 50 steps with guidance is 2 million network passes; measure seconds per image on the target GPU and decide whether a few-step sampler or distilled model is needed (13.7). Generation is offline, so quality usually beats speed here.</p><p><b>Checks</b> (the lab's measures, at image scale): a per-type histogram of generated images using an independent classifier, against the intended mix, with an 'unrecognized' bin (the outside share) and a TV distance; within-type variety (the spread: feature-space dispersion or recall against real examples), because diffusion can under-disperse; near-duplicate search against the real training images (memorization, 13.11); and human review of a sample per type. Finally, the only check that matters for the goal: train the classifier with and without the synthetic images and compare on real held-out defects (16.2, 16.4), with several seeds.</p>",
    must: ["Fine-tune a pretrained model with type conditioning", "Network-pass budget estimate", "Per-type counts with an independent classifier and off-type share", "Downstream evaluation on real held-out data"],
    nice: ["Inpainting on real parts; within-type variety; memorization check"],
    senior: ["Connects the toy's measures (histogram, TV, spread) to production checks and treats synthetic data as an experiment with a real-data ablation"],
    flags: ["Trusts FID alone", "Evaluates the classifier on synthetic images"],
    follow: ["How would you set the guidance scale?", "What if the classifier improves on synthetic tests but not on real ones?", "How do you detect that generated defects copy the training examples?"] }
];

Course.lesson({
  id: "m13-l06",
  setup() {
    Fwd.init(); Post.init(); Tgt.init(); Lab.init();
    Course.onTheme(() => { Fwd.render(); Post.render(); Tgt.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
