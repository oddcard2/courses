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

const CARDS = [], QS = [], OES = [];

Course.lesson({
  id: "m13-l06",
  setup() {
    Fwd.init(); Post.init(); Tgt.init(); Lab.init();
    Course.onTheme(() => { Fwd.render(); Post.render(); Tgt.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
