/* Lesson 13.9 · Flow matching and generative transformers */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const nf = (v) => Math.round(v).toLocaleString("en-US");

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

/* ================= Shared toy, network, training and samplers (module 13) ================= */
/* The block between FMCORE-BEGIN and FMCORE-END is the exact code that produced the lesson's measured numbers in Node.
   The diffusion side is 13.6's tiny DDPM unchanged: fm9Run({ kind: "diff", sched: "cosine" }) gives bit-identical weights to
   13.6's dd6Run({ sched: "cosine", param: "eps" }) with the same seed. */
/* FMCORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7, 13.3 and 13.6) */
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
/* fm9ModeHist: the per-mode frequency histogram of module 13's shared toy (same definition as 13.3's gn3ModeHist and 13.6's dd6ModeHist).
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target = 1/K per mode and 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function fm9ModeHist(pts, centres) {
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
/* spread inside the modes (13.6's measure): per-coordinate RMS distance of the good samples to their centre (target samples: about 0.097) */
function fm9Spread(pts, centres) {
  let ss = 0, ng = 0;
  for (let i = 0; i < pts.length / 2; i++) { const x = pts[2 * i], y = pts[2 * i + 1]; let bd = TOY_R * TOY_R, hit = false; for (const c of centres) { const d = (x - c[0]) ** 2 + (y - c[1]) ** 2; if (d <= bd) { bd = d; hit = true; } } if (hit) { ss += bd; ng++; } }
  return ng ? Math.sqrt(ss / ng / 2) : NaN;
}
/* target samples of the toy (seeded exactly as 13.3's gn3TargetSamples) */
function fm9TargetSamples(toy, seed, n) {
  const C = toyCentres(toy), u = rngU(seed * 104729 + 3), g = gauss(rngU(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * C.length); p[2 * i] = C[k][0] + TOY_SD * g(); p[2 * i + 1] = C[k][1] + TOY_SD * g(); }
  return p;
}

/* DDPM noise schedules with T steps (13.6's dd6Schedule): arrays indexed 1..T, abar[0] = 1 */
const FM9_T = 1000;
function fm9Schedule(kind, T) {
  const beta = new Float64Array(T + 1), abar = new Float64Array(T + 1); abar[0] = 1;
  if (kind === "linear") { for (let t = 1; t <= T; t++) beta[t] = 1e-4 + (0.02 - 1e-4) * (t - 1) / (T - 1); }
  else { const s = 0.008, f = (t) => Math.cos(((t / T) + s) / (1 + s) * Math.PI / 2) ** 2; for (let t = 1; t <= T; t++) beta[t] = Math.min(1 - f(t) / f(t - 1), 0.999); }
  for (let t = 1; t <= T; t++) abar[t] = abar[t - 1] * (1 - beta[t]);
  return { kind, T, beta, abar };
}

/* time embedding (13.6's dd6Embed): sinusoids of u in [0, 1] at E/2 frequencies; diffusion passes u = t/T, flow matching u = t */
const FM9_E = 16;
function fm9Embed(u, out, off) {
  for (let k = 0; k < FM9_E / 2; k++) { const w = Math.pow(2, k) * Math.PI; out[off + 2 * k] = Math.sin(w * u); out[off + 2 * k + 1] = Math.cos(w * u); }
}

/* the network of 13.6, unchanged: an MLP [x (2), emb (16)] -> 32 -> 32 -> 2 with ReLU, the embedding also fed to layer 2 (2,242 parameters) */
function fm9Net(H, g) {
  const nin = 2 + FM9_E, m = (n, s) => Float64Array.from({ length: n }, () => g() * s);
  const P = { W1: m(H * nin, Math.sqrt(2 / nin)), b1: new Float64Array(H), W2: m(H * H, Math.sqrt(2 / H)), U2: m(H * FM9_E, Math.sqrt(1 / FM9_E)), b2: new Float64Array(H), W3: m(2 * H, Math.sqrt(1 / H)), b3: new Float64Array(2) };
  return { nin, H, P, keys: ["W1", "b1", "W2", "U2", "b2", "W3", "b3"], h1: new Float64Array(H), h2: new Float64Array(H), out: new Float64Array(2) };
}
function fm9Clone(n) { const P = {}; for (const k of n.keys) P[k] = Float64Array.from(n.P[k]); return { nin: n.nin, H: n.H, P, keys: n.keys.slice(), h1: new Float64Array(n.H), h2: new Float64Array(n.H), out: new Float64Array(2) }; }
function fm9Fwd(n, x) {
  const { nin, H, P, h1, h2, out } = n;
  for (let j = 0; j < H; j++) { let s = P.b1[j]; const o = j * nin; for (let i = 0; i < nin; i++) s += P.W1[o + i] * x[i]; h1[j] = s > 0 ? s : 0; }
  for (let j = 0; j < H; j++) { let s = P.b2[j]; const o = j * H, oe = j * FM9_E; for (let i = 0; i < FM9_E; i++) s += P.U2[oe + i] * x[2 + i]; for (let i = 0; i < H; i++) s += P.W2[o + i] * h1[i]; h2[j] = s > 0 ? s : 0; }
  for (let j = 0; j < 2; j++) { let s = P.b3[j]; const o = j * H; for (let i = 0; i < H; i++) s += P.W3[o + i] * h2[i]; out[j] = s; }
  return out;
}
function fm9Bwd(n, x, dout, G, d1, d2) {
  const { nin, H, P, h1, h2 } = n;
  for (let i = 0; i < H; i++) d2[i] = 0;
  for (let j = 0; j < 2; j++) { const g = dout[j], o = j * H; G.b3[j] += g; for (let i = 0; i < H; i++) { G.W3[o + i] += g * h2[i]; d2[i] += g * P.W3[o + i]; } }
  for (let i = 0; i < H; i++) { if (h2[i] <= 0) d2[i] = 0; d1[i] = 0; }
  for (let j = 0; j < H; j++) { const g = d2[j]; if (g === 0) continue; const o = j * H; G.b2[j] += g; const oe = j * FM9_E; for (let i = 0; i < FM9_E; i++) G.U2[oe + i] += g * x[2 + i]; for (let i = 0; i < H; i++) { G.W2[o + i] += g * h1[i]; d1[i] += g * P.W2[o + i]; } }
  for (let j = 0; j < H; j++) { const g = h1[j] > 0 ? d1[j] : 0; if (g === 0) continue; const o = j * nin; G.b1[j] += g; for (let i = 0; i < nin; i++) G.W1[o + i] += g * x[i]; }
}

/* one training run, 13.6's budget: Adam, 3,000 steps of 128 examples, learning rate 0.02 with cosine decay to 5%, stratified times.
   kind "diff": DDPM epsilon-prediction on the schedule o.sched (13.6's default lab run).
   kind "fm":   flow matching on the straight path x_t = (1 - t) x0 + t x1, x0 ~ N(0, I) noise, x1 data, target x1 - x0.
   kind "reflow": the same loss on fixed pairs (x0, x1) = o.pairs (noise, the previous model's ODE output), starting from o.init's weights. */
function fm9Run(opt) {
  const o = Object.assign({ kind: "fm", toy: "ring", sched: "cosine", seed: 1, steps: 3000, batch: 128, H: 32, lr: 2e-2, T: FM9_T, tSample: "uniform" }, opt);
  const C = toyCentres(o.toy), S = o.kind === "diff" ? fm9Schedule(o.sched, o.T) : null;
  const salt = o.kind === "diff" ? 0 : o.kind === "fm" ? 1 : 2;
  const g = gauss(rngU(o.seed * 7919 + 11 + 1000003 * salt)), u = rngU(o.seed * 104729 + 17 + 1000003 * salt);
  const net = o.init ? fm9Clone(o.init) : fm9Net(o.H, g);
  const G = {}; for (const k of net.keys) G[k] = new Float64Array(net.P[k].length);
  const M = net.keys.map(k => new Float64Array(net.P[k].length)), V = net.keys.map(k => new Float64Array(net.P[k].length));
  const x = new Float64Array(net.nin), d1 = new Float64Array(o.H), d2 = new Float64Array(o.H), dout = new Float64Array(2);
  const nP = o.pairs ? o.pairs.x0.length / 2 : 0;
  let step = 0; const lossHist = []; let lossAcc = 0, lossN = 0;
  function trainStep() {
    for (const k of net.keys) G[k].fill(0);
    let L = 0;
    for (let b = 0; b < o.batch; b++) {
      let t0, t1;
      if (o.kind === "diff") {
        const k = Math.floor(u() * C.length), x0 = C[k][0] + TOY_SD * g(), y0 = C[k][1] + TOY_SD * g();
        const t = 1 + Math.floor((b + u()) / o.batch * o.T), a = S.abar[t], sa = Math.sqrt(a), sb = Math.sqrt(1 - a);
        const e0 = g(), e1 = g();
        x[0] = sa * x0 + sb * e0; x[1] = sa * y0 + sb * e1; fm9Embed(t / o.T, x, 2);
        t0 = e0; t1 = e1;
      } else {
        let a0, a1, z0, z1;
        if (o.kind === "fm") { const k = Math.floor(u() * C.length); a0 = C[k][0] + TOY_SD * g(); a1 = C[k][1] + TOY_SD * g(); z0 = g(); z1 = g(); }
        else { const i = Math.floor(u() * nP); z0 = o.pairs.x0[2 * i]; z1 = o.pairs.x0[2 * i + 1]; a0 = o.pairs.x1[2 * i]; a1 = o.pairs.x1[2 * i + 1]; }
        let t = (b + u()) / o.batch;
        if (o.tSample === "logit") { const q = Math.min(Math.max(t, 1e-6), 1 - 1e-6); /* logit-normal(0, 1) by the inverse normal CDF of a stratified uniform */ t = 1 / (1 + Math.exp(-fm9Probit(q))); }
        x[0] = (1 - t) * z0 + t * a0; x[1] = (1 - t) * z1 + t * a1; fm9Embed(t, x, 2);
        t0 = a0 - z0; t1 = a1 - z1;
      }
      const y = fm9Fwd(net, x);
      const r0 = y[0] - t0, r1 = y[1] - t1; L += r0 * r0 + r1 * r1;
      dout[0] = 2 * r0 / (2 * o.batch); dout[1] = 2 * r1 / (2 * o.batch);
      fm9Bwd(net, x, dout, G, d1, d2);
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
/* inverse of the standard normal CDF (Acklam's rational approximation, relative error below 1.2e-9) */
function fm9Probit(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - 0.02425) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* a batched forward pass for sampling: the embedding's contribution is shared by all points at one time u */
function fm9Field(net) {
  const { H, P, nin } = net, base = new Float64Array(H), base2 = new Float64Array(H), W2T = new Float64Array(H * H), e = new Float64Array(nin), h1 = new Float64Array(H), h2 = new Float64Array(H);
  for (let j = 0; j < H; j++) for (let q = 0; q < H; q++) W2T[q * H + j] = P.W2[j * H + q];
  return function (pts, n, u, outv) {
    fm9Embed(u, e, 2);
    for (let j = 0; j < H; j++) { let s = P.b1[j]; const off = j * nin; for (let q = 2; q < nin; q++) s += P.W1[off + q] * e[q]; base[j] = s; let s2 = P.b2[j]; const oe = j * FM9_E; for (let q = 0; q < FM9_E; q++) s2 += P.U2[oe + q] * e[2 + q]; base2[j] = s2; }
    for (let p = 0; p < n; p++) {
      const xx = pts[2 * p], yy = pts[2 * p + 1];
      for (let j = 0; j < H; j++) { const off = j * nin, s = base[j] + P.W1[off] * xx + P.W1[off + 1] * yy; h1[j] = s > 0 ? s : 0; }
      for (let j = 0; j < H; j++) h2[j] = base2[j];
      for (let q = 0; q < H; q++) { const hq = h1[q]; if (hq === 0) continue; const off = q * H; for (let j = 0; j < H; j++) h2[j] += W2T[off + j] * hq; }
      for (let j = 0; j < H; j++) if (h2[j] < 0) h2[j] = 0;
      let o0 = P.b3[0], o1 = P.b3[1]; for (let q = 0; q < H; q++) { o0 += P.W3[q] * h2[q]; o1 += P.W3[H + q] * h2[q]; }
      outv[2 * p] = o0; outv[2 * p + 1] = o1;
    }
  };
}
/* starting noise for sampling: n points of N(0, I), seeded (the same draw for every model and step count) */
function fm9Noise(n, seed) { const g = gauss(rngU(seed * 15485863 + 5)), z = new Float64Array(2 * n); for (let i = 0; i < 2 * n; i++) z[i] = g(); return z; }

/* samplers. Each returns the n final points, starting from the given noise z (copied).
   fm9Euler: Euler on dx/dt = v(x, t) from t = 0 to 1 with nS equal steps (flow matching and reflow).
   fm9DDIM: deterministic DDIM (eta = 0) with nS steps evenly spread over 1..T, x0-estimate clipped to [-3, 3] as in 13.6.
   The optional trace(i, x) is called after every step (for drawing trajectories). */
function fm9Euler(net, z, nS, trace) {
  const n = z.length / 2, x = Float64Array.from(z), v = new Float64Array(2 * n), f = fm9Field(net), h = 1 / nS;
  for (let i = 0; i < nS; i++) { f(x, n, i * h, v); for (let j = 0; j < 2 * n; j++) x[j] += h * v[j]; if (trace) trace(i + 1, x); }
  return x;
}
function fm9DDIM(run, z, nS, trace) {
  const { o, S, net } = run, T = o.T, n = z.length / 2, x = Float64Array.from(z), ev = new Float64Array(2 * n), f = fm9Field(net);
  const tau = [0]; for (let i = 1; i <= nS; i++) tau.push(Math.round(i * T / nS));
  for (let i = nS; i >= 1; i--) {
    const t = tau[i], tp = tau[i - 1], a = S.abar[t], ap = S.abar[tp], sa = Math.sqrt(a), sb = Math.sqrt(1 - a), sap = Math.sqrt(ap), sbp = Math.sqrt(1 - ap);
    f(x, n, t / T, ev);
    for (let p = 0; p < 2 * n; p++) { let x0 = (x[p] - sb * ev[p]) / sa; x0 = x0 > 3 ? 3 : x0 < -3 ? -3 : x0; const e = (x[p] - sa * x0) / sb; x[p] = sap * x0 + sbp * e; }
    if (trace) trace(nS - i + 1, x);
  }
  return x;
}
/* reflow pairs: nP noise draws pushed through the trained flow with nS Euler steps */
function fm9Pairs(net, nP, nS, seed) { const z = fm9Noise(nP, seed * 31 + 7); return { x0: z, x1: fm9Euler(net, z, nS) }; }
/* straightness (Liu et al.): mean over samples and steps of |v(x_t, t) - (x_1 - x_0)|^2 along the Euler path with nS steps; 0 for a straight flow */
function fm9Straightness(net, z, nS) {
  const n = z.length / 2, x = Float64Array.from(z), v = new Float64Array(2 * n), f = fm9Field(net), h = 1 / nS, vs = [];
  for (let i = 0; i < nS; i++) { f(x, n, i * h, v); vs.push(Float64Array.from(v)); for (let j = 0; j < 2 * n; j++) x[j] += h * v[j]; }
  let s = 0; for (const vv of vs) for (let j = 0; j < 2 * n; j++) { const d = vv[j] - (x[j] - z[j]); s += d * d; }
  return s / (nS * n);
}
/* FMCORE-END */

/* ================= Exact velocity fields of the toy (no training) ================= */
/* EXACT-BEGIN */
/* Two probability paths from noise (t = 0) to data (t = 1), both of the form x_t = a(t) x1 + s(t) x0, x0 ~ N(0, I):
   "straight": a = t, s = 1 - t (rectified flow, flow matching's OT path with sigma_min = 0);
   "vp": a = sin(pi t / 2), s = cos(pi t / 2) (the variance-preserving cosine path of diffusion, written in flow time).
   For the toy mixture (centres mu_k, sd 0.1, equal weights) the marginal velocity E[a' x1 + s' x0 | x_t = x] is exact:
   given component k, x_t ~ N(a mu_k, (a^2 0.01 + s^2) I), E[x1 | x, k] = mu_k + a 0.01 / v (x - a mu_k), E[x0 | x, k] = s / v (x - a mu_k). */
function fm9Path(kind) {
  return kind === "straight" ? { a: (t) => t, s: (t) => 1 - t, da: () => 1, ds: () => -1 }
    : { a: (t) => Math.sin(Math.PI * t / 2), s: (t) => Math.cos(Math.PI * t / 2), da: (t) => Math.PI / 2 * Math.cos(Math.PI * t / 2), ds: (t) => -Math.PI / 2 * Math.sin(Math.PI * t / 2) };
}
function fm9ExactVel(P, C, x, y, t, out) {
  const a = P.a(t), s = P.s(t), da = P.da(t), ds = P.ds(t), q = TOY_SD * TOY_SD, v = a * a * q + s * s, K = C.length;
  let mx = -Infinity; const lw = fm9ExactVel.lw || (fm9ExactVel.lw = new Float64Array(32));
  for (let k = 0; k < K; k++) { const dx = x - a * C[k][0], dy = y - a * C[k][1]; lw[k] = -(dx * dx + dy * dy) / (2 * v); if (lw[k] > mx) mx = lw[k]; }
  let W = 0, vx = 0, vy = 0;
  for (let k = 0; k < K; k++) {
    const w = Math.exp(lw[k] - mx), rx = x - a * C[k][0], ry = y - a * C[k][1];
    vx += w * (da * (C[k][0] + a * q / v * rx) + ds * (s / v * rx)); vy += w * (da * (C[k][1] + a * q / v * ry) + ds * (s / v * ry)); W += w;
  }
  out[0] = vx / W; out[1] = vy / W; return out;
}
/* Euler with n equal steps on the exact field; optional trace(i, x) after every step */
function fm9ExactEuler(P, C, z, n, trace) {
  const N = z.length / 2, x = Float64Array.from(z), o = [0, 0];
  for (let i = 0; i < n; i++) { const t = i / n; for (let p = 0; p < N; p++) { fm9ExactVel(P, C, x[2 * p], x[2 * p + 1], t, o); x[2 * p] += o[0] / n; x[2 * p + 1] += o[1] / n; } if (trace) trace(i + 1, x); }
  return x;
}
/* do segments p1-p2 and q1-q2 cross (proper intersection)? */
function fm9Cross(a, b) {
  const d = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return d(a[0], a[1], a[2], a[3], b[0], b[1]) * d(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 && d(b[0], b[1], b[2], b[3], a[0], a[1]) * d(b[0], b[1], b[2], b[3], a[2], a[3]) < 0;
}
function fm9CountCross(segs) { let c = 0; for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (fm9Cross(segs[i], segs[j])) c++; return c; }
/* EXACT-END */

/* fm9DrawHist: the module's per-mode frequency histogram, drawn into an SVG with viewBox 0 0 360 210 (13.3's gn3DrawHist, same look).
   h is a result of fm9ModeHist. Left panel: one bar per mode against the target's reference bar (dashed outline,
   1/K of the samples: 12.5% on the ring, 4% on the grid). Right panel: the "outside all modes" bin on its own
   0–100% axis, target 0%. The title line gives the total variation distance. */
function fm9DrawHist(svg, h, label) {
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

/* scatter of 2D points on a square canvas, -3.2..3.2, with the toy's modes as dashed circles.
   opts: { plain, n, lines: [[x, y, x, y, ...], ...] polylines in ink, paths: [...] polylines in accent with dots } */
function fm9Scatter(cv, pts, C, opts) {
  const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
  const o = opts || {}, W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
  ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
  ctx.strokeStyle = rgba(rgbOf("--ink"), 0.5); ctx.setLineDash([3, 3]);
  for (const c of C) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); }
  ctx.setLineDash([]);
  const good = rgba(rgbOf("--accent"), o.lines || o.paths ? 0.3 : 0.55), bad = rgba(rgbOf("--hot"), o.lines || o.paths ? 0.3 : 0.55), plain = rgba(rgbOf("--ink"), 0.45);
  const n = pts ? (o.n || pts.length / 2) : 0;
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1];
    let col = plain;
    if (!o.plain) { let near = false; for (const c of C) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy <= TOY_R * TOY_R) { near = true; break; } } col = near ? good : bad; }
    ctx.fillStyle = col; ctx.fillRect(X(x) - 1.5, Y(y) - 1.5, 3, 3);
  }
  const poly = (L, col, wid, dots) => {
    ctx.strokeStyle = col; ctx.lineWidth = wid;
    for (const p of L) { ctx.beginPath(); for (let k = 0; k < p.length; k += 2) { if (k) ctx.lineTo(X(p[k]), Y(p[k + 1])); else ctx.moveTo(X(p[k]), Y(p[k + 1])); } ctx.stroke(); }
    if (dots) { ctx.fillStyle = col; for (const p of L) for (let k = 0; k < p.length; k += 2) ctx.fillRect(X(p[k]) - 2, Y(p[k + 1]) - 2, 4, 4); }
  };
  if (o.lines) poly(o.lines, rgba(rgbOf("--ink"), 0.55), 1, false);
  if (o.paths) poly(o.paths, rgba(rgbOf("--accent"), 0.95), 1.5, true);
}

/* ================= Widget 1: path explorer (exact velocity fields, no training) ================= */
const FM9_PX_N = 40, FM9_PX_M = 2000, FM9_PX_FINE = 200;
const Px = (function () {
  let path = 0, toy = 0, nS = 5, view = 0;
  const cache = {};
  const toyName = () => toy ? "grid" : "ring";
  /* everything that does not depend on the number of Euler steps, cached per toy and path */
  function base() {
    const key = toyName() + "|" + path;
    if (cache[key]) return cache[key];
    const C = toyCentres(toyName()), P = fm9Path(path ? "vp" : "straight");
    const z = fm9Noise(FM9_PX_N, 1), data = fm9TargetSamples(toyName(), 1, FM9_PX_N);
    /* conditional paths of independent pairs (noise i, data point i): x_t = a(t) x1 + s(t) x0 */
    const cond = [];
    for (let i = 0; i < FM9_PX_N; i++) { const p = []; for (let k = 0; k <= 40; k++) { const t = k / 40; p.push(P.a(t) * data[2 * i] + P.s(t) * z[2 * i], P.a(t) * data[2 * i + 1] + P.s(t) * z[2 * i + 1]); } cond.push(p); }
    /* the marginal ODE from the same starting points, fine steps */
    const ode = []; for (let i = 0; i < FM9_PX_N; i++) ode.push([z[2 * i], z[2 * i + 1]]);
    const end = fm9ExactEuler(P, C, z, FM9_PX_FINE, (k, x) => { if (k % 4 === 0) for (let i = 0; i < FM9_PX_N; i++) ode[i].push(x[2 * i], x[2 * i + 1]); });
    const segI = [], segR = [];
    for (let i = 0; i < FM9_PX_N; i++) { segI.push([z[2 * i], z[2 * i + 1], data[2 * i], data[2 * i + 1]]); segR.push([z[2 * i], z[2 * i + 1], end[2 * i], end[2 * i + 1]]); }
    /* 2,000 points for the measures, with a fine-step reference */
    const zM = fm9Noise(FM9_PX_M, 1), ref = fm9ExactEuler(P, C, zM, FM9_PX_FINE);
    const b = { C, P, z, cond, ode, crossI: fm9CountCross(segI), crossR: fm9CountCross(segR), zM, ref, byN: {} };
    cache[key] = b; return b;
  }
  function atN(b, n) {
    if (b.byN[n]) return b.byN[n];
    const tr = []; for (let i = 0; i < FM9_PX_N; i++) tr.push([b.z[2 * i], b.z[2 * i + 1]]);
    fm9ExactEuler(b.P, b.C, b.z, n, (k, x) => { for (let i = 0; i < FM9_PX_N; i++) tr[i].push(x[2 * i], x[2 * i + 1]); });
    const pts = fm9ExactEuler(b.P, b.C, b.zM, n);
    let err = 0; for (let i = 0; i < FM9_PX_M; i++) err += Math.hypot(pts[2 * i] - b.ref[2 * i], pts[2 * i + 1] - b.ref[2 * i + 1]);
    const r = { tr, pts, h: fm9ModeHist(pts, b.C), err: err / FM9_PX_M };
    b.byN[n] = r; return r;
  }
  function render() {
    const b = base(), r = atN(b, nS);
    fm9Scatter($("#fm9PxA"), null, b.C, { lines: b.cond });
    if (view === 0) fm9Scatter($("#fm9PxB"), r.pts, b.C, { lines: b.ode, paths: r.tr });
    else fm9Scatter($("#fm9PxB"), r.pts, b.C, {});
    $("#fm9PxNv").textContent = String(nS);
    $("#fm9PxRes").innerHTML = resHTML([
      ["Crossings: independent pairs", String(b.crossI), "of " + nf(FM9_PX_N * (FM9_PX_N - 1) / 2) + " pairs of straight segments noise → data point"],
      ["Crossings: ODE pairs", String(b.crossR), "segments noise → where the exact ODE takes it"],
      ["Euler steps", String(nS), nf(nS * FM9_PX_M) + " field evaluations for " + nf(FM9_PX_M) + " points"],
      ["Modes covered", r.h.modes + " / " + b.C.length, "≥ 1% of samples within 0.3"],
      ["Good samples", pct(r.h.good), "within 0.3 of a centre"],
      ["TV distance", r.h.tv.toFixed(3), "outside " + pct(r.h.outside) + " + imbalance " + Math.max(0, r.h.tv - r.h.outside).toFixed(3)],
      ["Distance to the exact ODE", r.err.toFixed(3), "mean distance of the end points from " + FM9_PX_FINE + "-step Euler"]
    ]);
  }
  function init() {
    segInit("fm9PxPath", path, (v) => { path = v; render(); });
    segInit("fm9PxToy", toy, (v) => { toy = v; render(); });
    segInit("fm9PxView", view, (v) => { view = v; render(); });
    const sl = $("#fm9PxN"); sl.value = String(nS);
    sl.addEventListener("input", () => { nS = +sl.value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 2: live lab, flow matching against diffusion, and one round of reflow ================= */
const FM9_LAB_NS = [1, 2, 3, 5, 10, 20, 50];
const FM9_LAB_PAIRS = 8000, FM9_LAB_PAIR_STEPS = 50, FM9_LAB_RF_STEPS = 1000;
/* 13.6's sampler on the same network (its cosine, epsilon model) at 1,000 ancestral steps, seeds 1-5, measured in Node with 13.6's code */
const FM9_REF6 = { ring: { good: [0.9055, 0.8770, 0.8120, 0.8665, 0.8955], tv: [0.1020, 0.1395, 0.1930, 0.1335, 0.1065] },
                   grid: { good: [0.3635, 0.3630, 0.3860, 0.3705, 0.3400], tv: [0.6365, 0.6370, 0.6140, 0.6295, 0.6600] } };
const FM9_MODELS = ["diff", "fm", "rf"], FM9_MNAME = { diff: "diffusion + DDIM", fm: "flow matching + Euler", rf: "reflow + Euler" };
const Lab = (function () {
  let toy = 0, seed = 1, model = 1, sIdx = 4, met = 0, showTr = false, showTarget = false;
  let st = null, raf = 0;
  const toyName = () => toy ? "grid" : "ring";
  function reset() {
    stop();
    st = { phase: "idle", d: fm9Run({ kind: "diff", sched: "cosine", seed, toy: toyName() }), f: fm9Run({ kind: "fm", seed, toy: toyName() }), r: null,
      pz: null, pe: null, pi: 0, pf: null, pv: null, res: { diff: {}, fm: {}, rf: {} }, ms: { diff: 0, fm: 0, pairs: 0, rf: 0, samp: 0 },
      z: fm9Noise(2000, seed), jobs: [], S: {}, C: toyCentres(toyName()) };
    $("#fm9LabRun").textContent = "Train and sample";
    render();
  }
  function startPairs() {
    /* the same arithmetic as fm9Pairs(net, 8000, 50, seed), split over frames */
    st.pz = fm9Noise(FM9_LAB_PAIRS, seed * 31 + 7); st.pe = Float64Array.from(st.pz); st.pv = new Float64Array(st.pe.length); st.pf = fm9Field(st.f.net); st.pi = 0;
  }
  function pairStep() {
    const n = FM9_LAB_PAIRS, h = 1 / FM9_LAB_PAIR_STEPS, x = st.pe, v = st.pv;
    st.pf(x, n, st.pi * h, v); for (let j = 0; j < 2 * n; j++) x[j] += h * v[j]; st.pi++;
    return st.pi >= FM9_LAB_PAIR_STEPS;
  }
  function frame() {
    const t0 = performance.now(); let done = false;
    if (st.phase === "diff") { while (!done && performance.now() - t0 < 14) done = st.d.advance(10); st.ms.diff += performance.now() - t0; if (done) st.phase = "fm"; }
    else if (st.phase === "fm") { while (!done && performance.now() - t0 < 14) done = st.f.advance(10); st.ms.fm += performance.now() - t0; if (done) { st.phase = "pairs"; startPairs(); } }
    else if (st.phase === "pairs") { while (!done && performance.now() - t0 < 14) done = pairStep(); st.ms.pairs += performance.now() - t0; if (done) { st.phase = "rf"; st.r = fm9Run({ kind: "reflow", seed, toy: toyName(), init: st.f.net, pairs: { x0: st.pz, x1: st.pe }, steps: FM9_LAB_RF_STEPS }); } }
    else if (st.phase === "rf") { while (!done && performance.now() - t0 < 14) done = st.r.advance(10); st.ms.rf += performance.now() - t0; if (done) { st.phase = "sample"; st.jobs = []; for (const m of FM9_MODELS) for (const n of FM9_LAB_NS) st.jobs.push([m, n]); } }
    else if (st.phase === "sample") {
      while (st.jobs.length && performance.now() - t0 < 14) {
        const [m, n] = st.jobs.shift();
        const pts = m === "diff" ? fm9DDIM(st.d, st.z, n) : fm9Euler(m === "fm" ? st.f.net : st.r.net, st.z, n);
        st.res[m][n] = { pts, h: fm9ModeHist(pts, st.C), spread: fm9Spread(pts, st.C) };
      }
      st.ms.samp += performance.now() - t0;
      if (!st.jobs.length) { st.S.fm = fm9Straightness(st.f.net, st.z, 50); st.S.rf = fm9Straightness(st.r.net, st.z, 50); st.phase = "done"; }
    }
    render();
    if (st.phase !== "done" && st.phase !== "paused") raf = requestAnimationFrame(frame);
    else { raf = 0; if (st.phase === "done") $("#fm9LabRun").textContent = "Train again"; }
  }
  function start() { if (raf) return; if (st.phase === "done") reset(); if (st.phase === "idle") st.phase = "diff"; else if (st.phase === "paused") st.phase = st.resume; $("#fm9LabRun").textContent = "Running…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (st && st.phase !== "idle" && st.phase !== "done" && st.phase !== "paused") { st.resume = st.phase; st.phase = "paused"; if ($("#fm9LabRun")) $("#fm9LabRun").textContent = "Continue"; } }
  function traces(m, n) {
    const k = 48, z = st.z.slice(0, 2 * k), tr = []; for (let i = 0; i < k; i++) tr.push([z[2 * i], z[2 * i + 1]]);
    const cb = (s, x) => { for (let i = 0; i < k; i++) tr[i].push(x[2 * i], x[2 * i + 1]); };
    if (m === "diff") fm9DDIM(st.d, z, n, cb); else fm9Euler(m === "fm" ? st.f.net : st.r.net, z, n, cb);
    return tr;
  }
  function drawCurve() {
    const svg = $("#fm9LabCurve"); svg.innerHTML = "";
    const line = css("--line"), ink = css("--ink"), col = { diff: css("--hot"), fm: css("--accent"), rf: css("--good") };
    const x0 = 40, x1 = 346, y0 = 24, y1 = 170, X = (n) => x0 + Math.log(n) / Math.log(50) * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, (met ? "TV distance to the target" : "share of good samples") + " against sampling steps");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, met ? v.toFixed(1) : Math.round(100 * v) + "%"); });
    FM9_LAB_NS.forEach(n => txt(svg, { x: X(n), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(n)));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 27, "text-anchor": "middle", class: "rs-n" }, "steps (network passes per sample), log scale");
    const ref = FM9_REF6[toyName()][met ? "tv" : "good"][seed - 1];
    svgEl("line", { x1: x0, y1: Y(ref), x2: x1, y2: Y(ref), stroke: ink, "stroke-width": 1, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: Y(ref) - 4, "text-anchor": "end", class: "rs-n" }, "13.6's sampler, 1,000 steps: " + (met ? ref.toFixed(3) : pct(ref)));
    for (const m of FM9_MODELS) {
      let d = ""; FM9_LAB_NS.forEach(n => { const q = st.res[m][n]; if (!q) return; const v = met ? q.h.tv : q.h.good; d += (d ? "L" : "M") + X(n).toFixed(1) + " " + Y(v).toFixed(1); svgEl("circle", { cx: X(n), cy: Y(v), r: m === FM9_MODELS[model] && n === FM9_LAB_NS[sIdx] ? 4.5 : 2.5, fill: col[m] }, svg); });
      if (d) svgEl("path", { d, fill: "none", stroke: col[m], "stroke-width": 2 }, svg);
    }
  }
  function render() {
    if (!st) return;
    const C = st.C, m = FM9_MODELS[model], n = FM9_LAB_NS[sIdx], q = st.res[m][n];
    if (showTarget) {
      const p = fm9TargetSamples(toyName(), seed, 2000);
      fm9Scatter($("#fm9LabCv"), p, C, {}); fm9DrawHist($("#fm9LabHist"), fm9ModeHist(p, C), "target samples");
    } else if (q) {
      fm9Scatter($("#fm9LabCv"), q.pts, C, showTr ? { paths: traces(m, n) } : {});
      fm9DrawHist($("#fm9LabHist"), q.h, FM9_MNAME[m] + ", " + n + (n > 1 ? " steps" : " step"));
    } else {
      fm9Scatter($("#fm9LabCv"), null, C, {});
      const sv = $("#fm9LabHist"); sv.innerHTML = "";
      txt(sv, { x: 4, y: 14, class: "rs-t" }, st.phase === "idle" ? "press Train and sample" : st.phase === "paused" ? "paused" : "training… samples come at the end");
    }
    drawCurve();
    const ph = st.phase === "diff" ? "training diffusion " + st.d.step + " / 3,000"
      : st.phase === "fm" ? "training flow matching " + st.f.step + " / 3,000"
      : st.phase === "pairs" ? "making reflow pairs: Euler step " + st.pi + " / " + FM9_LAB_PAIR_STEPS
      : st.phase === "rf" ? "reflow " + st.r.step + " / " + nf(FM9_LAB_RF_STEPS)
      : st.phase === "sample" ? "sampling" : st.phase === "done" ? "done" : st.phase === "paused" ? "paused" : "press Train and sample";
    const T = (v) => (v / 1000).toFixed(1) + " s";
    $("#fm9LabRes").innerHTML = resHTML([
      ["Status", ph, st.ms.diff ? "diffusion " + T(st.ms.diff) + " · flow matching " + T(st.ms.fm) + " · pairs " + T(st.ms.pairs) + " · reflow " + T(st.ms.rf) + " in this browser" : "three trainings, then 21 samplings of 2,000 points"],
      ["Shown", showTarget ? "target" : FM9_MNAME[m], showTarget ? "2,000 samples of the toy itself" : n + (n > 1 ? " steps" : " step") + " · " + nf(n * 2000) + " network passes"],
      ["Modes covered", q && !showTarget ? q.h.modes + " / " + C.length : "–", "≥ 1% of samples within 0.3"],
      ["Good samples", q && !showTarget ? pct(q.h.good) : "–", "within 0.3 of a centre"],
      ["TV distance", q && !showTarget ? q.h.tv.toFixed(3) : "–", q && !showTarget ? "outside " + pct(q.h.outside) + " + imbalance " + Math.max(0, q.h.tv - q.h.outside).toFixed(3) : "half the sum of |share − target|"],
      ["Spread inside modes", q && !showTarget && isFinite(q.spread) ? q.spread.toFixed(3) : "–", "target samples: about 0.097"],
      ["Straightness S", st.S.fm !== undefined ? st.S.fm.toFixed(3) + " → " + st.S.rf.toFixed(3) : "–", "flow matching → after reflow (0 = straight paths)"]
    ]);
    const cell = (mm, nn) => { const r = st.res[mm][nn]; return r ? `<td class="num">${pct(r.h.good)}</td><td class="num">${r.h.tv.toFixed(3)}</td>` : '<td class="num">–</td><td class="num">–</td>'; };
    const rows = FM9_LAB_NS.map((nn, i) => `<tr${i === sIdx ? ' class="fm9-cur"' : ""}><td class="num">${nn}</td>${cell("diff", nn)}${cell("fm", nn)}${cell("rf", nn)}</tr>`).join("");
    $("#fm9LabSum").innerHTML = `<thead><tr><th class="num" rowspan="2">Steps</th><th colspan="2">Diffusion, DDIM</th><th colspan="2">Flow matching</th><th colspan="2">Reflow</th></tr><tr><th class="num">Good</th><th class="num">TV</th><th class="num">Good</th><th class="num">TV</th><th class="num">Good</th><th class="num">TV</th></tr></thead><tbody>${rows}</tbody>`;
  }
  function init() {
    segInit("fm9LabToy", toy, (v) => { toy = v; reset(); });
    segInit("fm9LabSeed", seed, (v) => { seed = v; reset(); });
    segInit("fm9LabModel", model, (v) => { model = v; render(); });
    segInit("fm9LabSteps", sIdx, (v) => { sIdx = v; render(); });
    segInit("fm9LabMet", met, (v) => { met = v; render(); });
    $("#fm9LabTr").addEventListener("change", (ev) => { showTr = ev.target.checked; render(); });
    $("#fm9LabTg").addEventListener("change", (ev) => { showTarget = ev.target.checked; render(); });
    $("#fm9LabRun").addEventListener("click", () => { if (raf) stop(); else start(); });
    $("#fm9LabReset").addEventListener("click", reset);
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, _state: () => st };
})();

/* ================= Widget 3: DiT cost calculator ================= */
/* DiT's Table 4 (ImageNet 256 × 256, 400K training steps, FID-50K without guidance), and Table 1's model sizes */
const FM9_DIT = { S: [12, 384, 6], B: [12, 768, 12], L: [24, 1024, 16], XL: [28, 1152, 16] };
const FM9_DIT_T4 = { "S/8": [33, 0.36, 153.60], "S/4": [33, 1.41, 100.41], "S/2": [33, 6.06, 68.40], "B/8": [131, 1.42, 122.74], "B/4": [130, 5.56, 68.38], "B/2": [130, 23.01, 43.47],
  "L/8": [459, 5.01, 118.87], "L/4": [458, 19.70, 45.64], "L/2": [458, 80.71, 23.33], "XL/8": [676, 7.39, 106.41], "XL/4": [675, 29.05, 43.01], "XL/2": [675, 118.64, 19.47] };
/* cost of one forward pass in Gflops, counted as DiT counts them (multiply-adds): N blocks of 12 d^2 T (qkv, projection, 4x MLP)
   + 2 T^2 d (attention scores and weighted sum), plus patch embedding, final layer, adaLN modulation and the timestep MLP.
   Reproduces Table 4 within 0.6% for all twelve models. */
function fm9DitCost(N, d, p, I, C) {
  C = C || 4; const T = (I / p) * (I / p);
  const lin = N * 12 * d * d * T, att = N * 2 * T * T * d, other = T * p * p * C * d + T * d * p * p * 2 * C + N * 6 * d * d + 2 * d * d + 256 * d + d * d;
  const params = N * (18 * d * d + 19 * d) + p * p * C * d + d + 256 * d + 2 * d + d * d + 1001 * d + 2 * d * d + 2 * d + d * p * p * 2 * C + p * p * 2 * C;
  return { T, gf: (lin + att + other) / 1e9, attShare: att / (lin + att + other), params: params / 1e6 };
}
const Dit = (function () {
  const MS = ["S", "B", "L", "XL"], PS = [2, 4, 8], RS = [256, 512];
  let mi = 3, pi = 0, ri = 0, steps = 250, cfg = true;
  function render() {
    const m = MS[mi], [N, d, heads] = FM9_DIT[m], p = PS[pi], res = RS[ri], I = res / 8, c = fm9DitCost(N, d, p, I), key = m + "/" + p, tab = res === 256 ? FM9_DIT_T4[key] : null;
    const per = c.gf * steps * (cfg ? 2 : 1);
    $("#fm9DtSv").textContent = String(steps);
    $("#fm9DtRes").innerHTML = resHTML([
      ["Model", "DiT-" + key, N + " blocks, width " + d + ", " + heads + " heads; latent " + I + " × " + I + " × 4 for " + res + " × " + res + " images"],
      ["Tokens", nf(c.T), "(" + I + " / " + p + ")² patches of " + p + " × " + p + " × 4"],
      ["Gflops per pass", c.gf.toFixed(2), "our formula" + (tab ? " · paper's Table 4: " + tab[1].toFixed(2) : "") + " · attention " + pct(c.attShare)],
      ["Parameters", Math.round(c.params) + " M", tab ? "paper: " + tab[0] + " M" : "the patch size barely changes them"],
      ["FID-50K (400K steps, no guidance)", tab ? tab[2].toFixed(2) : "–", tab ? "DiT's Table 4" : "Table 4 covers 256 × 256 only"],
      ["Per image", (per / 1000).toFixed(1) + " Tflops", steps + " steps" + (cfg ? " × 2 for classifier-free guidance" : "")]
    ]);
    const svg = $("#fm9DtSvg"); svg.innerHTML = "";
    const line = css("--line"), acc = css("--accent"), ink = css("--ink"), hot = css("--hot");
    const x0 = 44, x1 = 346, y0 = 24, y1 = 176, lx = (v) => x0 + (Math.log10(v) + 0.5) / 2.6 * (x1 - x0), Y = (v) => y1 - v / 160 * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "DiT's Table 4: Gflops per pass against FID-50K");
    [0, 40, 80, 120, 160].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [0.5, 1, 5, 10, 50, 100].forEach(v => txt(svg, { x: lx(v), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 27, "text-anchor": "middle", class: "rs-n" }, "Gflops per forward pass (log scale)");
    for (const mm of MS) { let dd = ""; for (const pp of [8, 4, 2]) { const t = FM9_DIT_T4[mm + "/" + pp]; dd += (dd ? "L" : "M") + lx(t[1]).toFixed(1) + " " + Y(t[2]).toFixed(1); } svgEl("path", { d: dd, fill: "none", stroke: line, "stroke-width": 1 }, svg); }
    for (const k in FM9_DIT_T4) { const t = FM9_DIT_T4[k], cur = tab && k === key; svgEl("circle", { cx: lx(t[1]), cy: Y(t[2]), r: cur ? 5.5 : 3, fill: cur ? hot : acc }, svg); if (k.endsWith("/2") || k === "S/8") txt(svg, { x: lx(t[1]) + 6, y: Y(t[2]) - 5, class: "rs-n", style: "fill:" + ink }, k); }
  }
  function init() {
    segInit("fm9DtM", mi, (v) => { mi = v; render(); });
    segInit("fm9DtP", pi, (v) => { pi = v; render(); });
    segInit("fm9DtR", ri, (v) => { ri = v; render(); });
    const sl = $("#fm9DtS"); sl.value = String(steps); sl.addEventListener("input", () => { steps = +sl.value; render(); });
    $("#fm9DtCfg").addEventListener("change", (ev) => { cfg = ev.target.checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 4: steps per image ================= */
/* Class-conditional ImageNet 256 × 256, each method at the setting its paper reports. "positions" is our arithmetic from each
   method's design: raster and VAR decoding reuse cached keys and values, so each position is computed once; MaskGIT, MAR and DiT
   recompute every position at every pass (bidirectional attention). MAR also runs its small MLP denoiser 100 steps per token. */
const FM9_STEPS = [
  { name: "Raster autoregressive (VQGAN)", tokens: 256, passes: 256, positions: 256, fid: "15.78", note: "VQGAN's FID as listed in MaskGIT's Table 1; one token per pass" },
  { name: "MaskGIT", tokens: 256, passes: 8, positions: 8 * 256, fid: "6.18", note: "8 parallel decoding iterations, cosine mask schedule (Table 1)" },
  { name: "VAR-d30 (2.0B)", tokens: 680, passes: 10, positions: 680, fid: "1.92", note: "10 scales from 1 × 1 to 16 × 16 (1.73 with rejection sampling)" },
  { name: "MAR-H (943M)", tokens: 256, passes: 256, positions: 256 * 256, fid: "1.55", note: "with guidance; 256 steps; plus a 100-step MLP denoiser per token" },
  { name: "DiT-XL/2 (675M)", tokens: 256, passes: 250, positions: 250 * 256, fid: "2.27", note: "250 DDPM steps, guidance scale 1.5 (each step runs twice)" },
  { name: "MeanFlow-XL/2 (676M)", tokens: 256, passes: 1, positions: 256, fid: "3.43", note: "one network evaluation, guidance folded into training (13.7)" }
];
const Steps = (function () {
  let what = 0;
  function render() {
    const svg = $("#fm9StSvg"); svg.innerHTML = "";
    const line = css("--line"), acc = css("--accent"), ink = css("--ink");
    const key = what ? "positions" : "passes", mx = what ? 1e5 : 1e3;
    const x0 = 150, x1 = 340, rowH = 26, y0 = 26, L = (v) => x0 + Math.log10(Math.max(v, 1)) / Math.log10(mx) * (x1 - x0);
    svg.setAttribute("viewBox", "0 0 360 " + (y0 + rowH * FM9_STEPS.length + 24));
    txt(svg, { x: 4, y: 13, class: "rs-t" }, what ? "token positions computed per image (log scale)" : "sequential network passes per image (log scale)");
    const ticks = what ? [1, 10, 100, 1e3, 1e4, 1e5] : [1, 10, 100, 1000];
    ticks.forEach(v => { svgEl("line", { x1: L(v), y1: y0 - 4, x2: L(v), y2: y0 + rowH * FM9_STEPS.length, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: L(v), y: y0 + rowH * FM9_STEPS.length + 13, "text-anchor": "middle", class: "rs-n" }, v >= 1e3 ? (v / 1e3) + "k" : String(v)); });
    FM9_STEPS.forEach((r, i) => {
      const y = y0 + i * rowH;
      txt(svg, { x: x0 - 6, y: y + 15, "text-anchor": "end", class: "rs-n", style: "fill:" + ink }, r.name.replace(/ \(.*\)/, ""));
      svgEl("rect", { x: x0, y: y + 5, width: Math.max(2, L(r[key]) - x0), height: 14, fill: acc, rx: 2 }, svg);
      txt(svg, { x: Math.min(L(r[key]) + 4, x1 - 2), y: y + 16, "text-anchor": L(r[key]) + 40 > x1 ? "end" : "start", class: "rs-n", style: "fill:" + ink }, nf(r[key]));
    });
    $("#fm9StTab").innerHTML = "<thead><tr><th>Method</th><th class=\"num\">Image tokens</th><th class=\"num\">Passes</th><th class=\"num\">Positions</th><th class=\"num\">FID</th><th>Setting</th></tr></thead><tbody>" +
      FM9_STEPS.map(r => `<tr><td>${r.name}</td><td class="num">${nf(r.tokens)}</td><td class="num">${nf(r.passes)}</td><td class="num">${nf(r.positions)}</td><td class="num">${r.fid}</td><td>${r.note}</td></tr>`).join("") + "</tbody>";
  }
  function init() { segInit("fm9StW", what, (v) => { what = v; render(); }); render(); }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["A flow (CNF)", "dx/dt = v(x, t) moves noise (t = 0) to data (t = 1). The densities p_t obey the continuity equation ∂p_t/∂t = −div(p_t v). Trained by likelihood it needs an ODE solve per batch (FFJORD: about 5 days on 6 GPUs for its image models)."],
  ["Flow matching (FM, CFM)", "Pick a path x_t = a(t)x₁ + s(t)x₀ and regress v_θ(x_t, t) onto the per-pair velocity a′x₁ + s′x₀. Same gradient as regressing onto the intractable marginal field (Lipman et al., theorem 2); the loss keeps a constant: the target's conditional variance."],
  ["The straight path", "x_t = (1 − t)x₀ + t·x₁, target x₁ − x₀. From v̂: x̂₁ = x_t + (1 − t)v̂, ε̂ = x_t − t·v̂. ‖v̂ − u‖² = ‖ε̂ − ε‖²/t² = ‖x̂₁ − x₁‖²/(1 − t)². SD3 writes time the other way (t = 0 data)."],
  ["Diffusion is one path", "VP: a = sin φ, s = cos φ. Velocity per unit angle cos φ·x₁ − sin φ·x₀ = v-prediction (up to sign). ε, x₀ and v are linear read-outs of the same pair. Lipman et al. table 1, ImageNet 64: OT path FID 14.45 vs diffusion path 16.88 vs DDPM 17.36."],
  ["Straight pairs, curved flow", "Independent pairs cross, the field averages them, so ODE trajectories curve (they cannot cross). At t = 0 the field is E[x₁] − x₀: one Euler step puts every sample on the data mean. Toy: ring 0% good; grid 76–96% \"good\" in 1 mode, TV ≈ 0.96."],
  ["Reflow", "Pairs (z, ODE(z)), retrain the straight loss. Non-crossing pairs → zero conditional variance → straight flow. Straightness S = ∫E‖(x₁ − x₀) − v‖²dt. Convex transport costs do not increase; min S ≤ E‖X₁ − X₀‖²/K. CIFAR-10, 1 step: FID 378 → 12.21 (→ 4.85 distilled)."],
  ["The lab (ring, seeds 1–5)", "Same 2,242-parameter MLP and budget. 50 steps: FM 84.2–91.1% good (TV 0.093–0.158), DDIM 70.3–88.8%, 13.6's 1,000 ancestral steps 81.2–90.5%. 1 step: both 0%. Reflow: S 1.44–1.49 → 0.014–0.017; 1 step 51.4–68.1% good, 50 steps 72.9–85.4%."],
  ["SD3's recipe", "61 formulations ranked: rf/lognorm(0, 1) best (average rank 1.54). Logit-normal t: u ~ N(0, 1), t = sigmoid(u). Resolution shift t_m = αt_n/(1 + (α − 1)t_n), α = √(m/n); α = 3 at 1024². 16-channel VAE, CLIP-L + OpenCLIP-bigG + T5-XXL, MM-DiT up to depth 38, about 8B."],
  ["DiT", "Latent 32 × 32 × 4 at 256², patch p → T = (32/p)² tokens. adaLN-Zero: time + class regress γ, β and a residual gate α initialized to 0. Ablation (XL/2, 400K): 19.47 vs 25.21 adaLN, 26.14 cross-attention, 35.24 in-context. XL/2: 675M, 118.6 Gflops, FID 2.27 (cfg 1.5, 250 steps)."],
  ["DiT cost", "Gflops ≈ N(12d²T + 2T²d)/10⁹, attention share T/(6d + T). XL/2: 118.6 at 256², 524.5 at 512² (attention 3.6% → 12.9%). Per image ×steps ×2 with guidance: 250 × 2 × 118.6 ≈ 59 Tflops. FID follows Gflops, not parameters (L/2 beats XL/4)."],
  ["REPA and RAE", "REPA: align block 8 of SiT-XL (noisy input, MLP projection) to frozen DINOv2-B features of the clean image, λ = 0.5: > 17.5× faster, FID 1.42. RAE: diffuse in frozen DINOv2-B tokens (256 × 768) with a trained ViT decoder; width ≥ token dim; FID 1.51 unguided, 1.13 guided."],
  ["Autoregression returns", "DALL·E: 32 × 32 tokens, 12B. MaskGIT: 8 parallel passes, FID 6.18. VAR: scales 1…16, 680 tokens, 10 passes, FID 1.92 (1.73 rejection). MAR: continuous tokens, per-token MLP diffusion (100 steps), FID 1.55. Fewer sequential passes, not less arithmetic."],
  ["Unified and closed", "Transfusion: next-token on text + diffusion on image patches in one transformer (7B, 2T tokens). Janus-Pro: SigLIP for understanding, VQ tokens for generation, GenEval 0.80. GPT-4o (Mar 2025) and Gemini 2.5 Flash Image (Aug 2025): \"native\", architecture not published."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "fm9q_target", type: "single", diff: 1,
    stem: "<p>Flow matching with the straight path x_t = (1 − t)x₀ + t·x₁ (x₀ noise, x₁ data). What does the network regress onto for one training pair?</p>",
    options: [
      ["The added noise x₀.", "That is ε-prediction in diffusion. It can be converted from the velocity (ε̂ = x_t − t·v̂), but it is not flow matching's target."],
      ["The constant velocity x₁ − x₀.", "Correct. The time derivative of the straight path, the same at every t for that pair."],
      ["The score ∇ log p_t(x_t).", "That is score matching (13.7). It is related but scaled differently and not constant along the path."],
      ["The data point x₁ itself.", "That is x₁-prediction; the velocity loss equals it divided by (1 − t)², a different weighting."]
    ], correct: [1],
    explain: "<p>d/dt[(1 − t)x₀ + t·x₁] = x₁ − x₀. The loss is ‖v_θ(x_t, t) − (x₁ − x₀)‖² at random t.</p>" },
  { id: "fm9q_xt", type: "numeric", diff: 1,
    stem: "<p>Straight path, x₀ = −1 (noise), x₁ = 2 (data), t = 0.3. What is x_t?</p>",
    answer: -0.1, tol: 0.005, unit: "",
    mistakes: { "1.1": "That swaps the weights: it uses t on the noise and 1 − t on the data. At t = 0.3 the point is still mostly noise.", "3": "That is the velocity x₁ − x₀, the target, not the point.", "0.5": "That is the midpoint, t = 0.5." },
    explain: "<p>x_t = 0.7 · (−1) + 0.3 · 2 = −0.7 + 0.6 = −0.1.</p>" },
  { id: "fm9q_tokens", type: "numeric", diff: 1,
    stem: "<p>A DiT works on the latent of an autoencoder that downsamples by 8. For a 512 × 512 image and patch size 4, how many tokens does the transformer see?</p>",
    answer: 256, tol: 0, unit: "tokens",
    mistakes: { "1024": "That is patch size 2: (64/2)² = 1,024.", "4096": "That counts latent positions (64 × 64) without patching.", "16384": "That divides the image by 4 directly, skipping the autoencoder's factor 8." },
    explain: "<p>Latent side 512/8 = 64; tokens (64/4)² = 16² = 256, the same count as DiT-XL/2 at 256 × 256.</p>" },
  { id: "fm9q_order", type: "order", diff: 1,
    stem: "<p>Put one flow-matching training step (straight path) in order.</p>",
    items: [
      "Draw a data point x₁, a noise sample x₀ ~ N(0, I) and a time t",
      "Form x_t = (1 − t)x₀ + t·x₁",
      "Run the network on (x_t, t) to get v_θ",
      "Take a gradient step on ‖v_θ − (x₁ − x₀)‖²"
    ],
    start: [2, 0, 3, 1],
    explain: "<p>No ODE is solved: one point on the path, one regression target, one network pass, exactly as in DDPM's training step.</p>" },
  { id: "fm9q_adaln", type: "single", diff: 1,
    stem: "<p>In DiT's adaLN-Zero block, what is initialized to zero, and why?</p>",
    options: [
      ["The LayerNorm's scale γ, so that the block outputs zeros.", "γ is regressed from the condition; making it zero would erase the normalized features, not make the block an identity."],
      ["The layer that regresses the residual gates α, so every α starts at 0 and each block starts as the identity.", "Correct. With α = 0 the residual branch contributes nothing at first; blocks learn to contribute gradually."],
      ["The timestep embedding, so the network ignores time at first.", "The embedding is not zeroed; the condition must reach the modulation from the start."],
      ["The attention weights, so tokens do not mix at first.", "Attention is initialized normally; only the gates are zeroed."]
    ], correct: [1],
    explain: "<p>The time and class embeddings are summed and regress γ, β and α per sub-block; the regressing layer is zero-initialized so all α = 0. The ablation: 19.47 FID against 25.21 for plain adaLN.</p>" },
  { id: "fm9q_cfm", type: "single", diff: 2,
    stem: "<p>Why does regressing onto the per-pair velocity x₁ − x₀ train the right marginal field, when many pairs with different velocities pass through the same (x, t)?</p>",
    options: [
      ["Because pairs never pass through the same point.", "They do, everywhere, under the independent coupling; that is why the loss stays far above zero."],
      ["Because the squared-error minimizer is the conditional mean E[x₁ − x₀ | x_t = x], which is the marginal field; the two losses differ by a constant.", "Correct. Theorem 2 of Lipman et al.: identical gradients."],
      ["Because the network is trained only near t = 1, where pairs separate.", "t is drawn over the whole interval."],
      ["Because the per-pair velocity equals the marginal field for Gaussian data.", "Only for a single Gaussian with a special coupling; in general they differ, and the regression averages them."]
    ], correct: [1],
    explain: "<p>Expanding both losses, the quadratic and cross terms agree (the cross term by the definition of the marginal field as a posterior average) and the remaining term does not depend on θ (M1).</p>" },
  { id: "fm9q_onestep", type: "single", diff: 2,
    stem: "<p>A flow-matching model trained on independent pairs, sampled with one Euler step on the 5 × 5 grid, scores 76–96% \"good samples\" but covers 1 mode of 25, TV ≈ 0.96. What happened?</p>",
    options: [
      ["The model collapsed during training, like a GAN.", "Its 50-step samples cover 22–25 modes; the collapse is the sampler's, not the model's."],
      ["At t = 0 the best velocity is E[x₁] − x₀, so one step puts every sample on the data mean, which for the grid is the centre mode.", "Correct. On the ring the mean is (0, 0), outside every mode, so the same step scores 0%."],
      ["One step is too small; it should be longer than 1.", "A step of length 1 already goes from t = 0 to t = 1; the direction, not the length, is the problem."],
      ["The good-sample measure is computed wrongly.", "It is right: the samples are within 0.3 of a centre. It just cannot see that they are all at the same one; the histogram and TV can."]
    ], correct: [1],
    explain: "<p>Noise carries no information about the destination under the independent coupling, so v(x₀, 0) = E[x₁] − x₀ and x₀ + v = E[x₁]. Reflow or distillation is needed for one-step sampling.</p>" },
  { id: "fm9q_conv", type: "numeric", diff: 2,
    stem: "<p>Straight path at t = 0.8: x_t = 1.2 and the network predicts v̂ = 2. What clean data point x̂₁ does that imply?</p>",
    answer: 1.6, tol: 0.005, unit: "",
    mistakes: { "2.8": "That uses x_t + t·v̂. The remaining distance to t = 1 is 1 − t = 0.2, so x̂₁ = x_t + 0.2·v̂.", "-0.4": "That is the implied noise ε̂ = x_t − t·v̂, the other end of the line.", "3.2": "That adds the full velocity, as if t were 0." },
    explain: "<p>x̂₁ = x_t + (1 − t)·v̂ = 1.2 + 0.2 · 2 = 1.6. Check: ε̂ = 1.2 − 0.8 · 2 = −0.4, and 0.2 · (−0.4) + 0.8 · 1.6 = 1.2.</p>" },
  { id: "fm9q_reflow", type: "multi", diff: 2,
    stem: "<p>Which statements about one round of reflow are true? Select all.</p>",
    options: [
      ["It trains the same straight-path loss on pairs (z, ODE(z)) produced by the first flow.", "True: that is the whole procedure."],
      ["If those pairs' segments did not cross, the new flow's trajectories would be straight and one Euler step would be exact.", "True: zero conditional variance, so the field follows every segment (M3)."],
      ["It can make the samples better than the first flow's.", "False: its targets are the first flow's outputs, so at best it reproduces them. In the lab it lost a few points at 50 steps."],
      ["It does not increase any convex transport cost between noise and data.", "True: Liu et al.'s theorem."],
      ["It removes the need to train the first flow.", "False: the pairs come from the first flow's ODE."]
    ], correct: [0, 1, 3],
    explain: "<p>Reflow straightens the coupling the first flow already found. Straightness dropped about 100× in the lab (1.44–1.49 → 0.014–0.017) and 1 step went from 0% to 51.4–68.1% good.</p>" },
  { id: "fm9q_code", type: "code", diff: 2,
    stem: "<p>A flow-matching model trained with this code gives garbage when sampled by Euler from noise at t = 0 to t = 1 with x ← x + v·h. Which line is the bug?</p><pre><code>x1 = data_batch()                  # line 1\nx0 = randn_like(x1)                # line 2\nt = rand(B, 1)                     # line 3\nxt = t * x0 + (1 - t) * x1         # line 4\nloss = ((net(xt, t) - (x1 - x0))**2).mean()   # line 5</code></pre>",
    options: [
      ["Line 2: the noise must be uniform, not Gaussian.", "Gaussian noise is the standard source; any easy-to-sample source works with matching code."],
      ["Line 3: t must be drawn from a logit-normal distribution.", "That is SD3's choice of time weighting; uniform t is valid."],
      ["Line 4: the path runs from data at t = 0 to noise at t = 1, the opposite of the sampler and of the target's sign.", "Correct. With x_t = (1 − t)x₀ + t·x₁, the time derivative is x₁ − x₀. As written, the derivative is x₀ − x₁ and t = 0 is data (SD3's convention), so target, path and sampler disagree."],
      ["Line 5: the target should be x₀ − x₁.", "Only if the path were also reversed and the sampler ran from t = 1 to 0. Fixing line 4 is the change that matches the sampler."]
    ], correct: [2],
    explain: "<p>Pick one convention and keep the path, the target (its time derivative) and the sampler's direction consistent. Mixing SD3's convention (t = 0 data) with flow matching's (t = 0 noise) is a common bug.</p>" },
  { id: "fm9q_att", type: "numeric", diff: 3,
    stem: "<p>For a DiT block of width d = 1,152 on T = 1,024 tokens, what fraction of the block's multiply-adds is attention (QKᵀ and the weighted sum), using 12d²T for the projections and MLP and 2T²d for attention? Give a fraction between 0 and 1.</p>",
    answer: 0.129, tol: 0.002, unit: "",
    mistakes: { "0.036": "That is T = 256 (256 × 256 images with patch 2).", "0.069": "That counts only one of the two attention products (QKᵀ or the weighted sum of V): T²d instead of 2T²d.", "0.148": "That divides attention by the projections and MLP alone, T/(6d); the share is attention over the total, T/(6d + T)." },
    explain: "<p>Share = 2T²d/(12d²T + 2T²d) = T/(6d + T) = 1,024/(6,912 + 1,024) = 0.129. At 256 tokens it is 0.036: attention only becomes a large part of a DiT pass at high resolution or for video.</p>" },
  { id: "fm9q_var", type: "numeric", diff: 3,
    stem: "<p>A next-scale model predicts token maps of side 1, 2, 4, 8 and 16. How many tokens does it generate in total?</p>",
    answer: 341, tol: 0, unit: "tokens",
    mistakes: { "256": "That is only the last map, 16 × 16. Every scale's tokens are predicted.", "31": "That adds the sides, not the areas.", "5": "That is the number of sequential passes, one per scale." },
    explain: "<p>1 + 4 + 16 + 64 + 256 = 341, in 5 passes. VAR's own schedule (1, 2, 3, 4, 5, 6, 8, 10, 13, 16) gives 680 tokens in 10 passes.</p>" },
  { id: "fm9q_lab", type: "multi", diff: 3,
    stem: "<p>Which of these held across all five seeds of the lab on the ring? Select all.</p>",
    options: [
      ["Flow matching at 50 Euler steps came within 3.5 points of 13.6's 1,000-step ancestral sampler on the same budget.", "True: 84.2–91.1% against 81.2–90.5%, and ahead on three seeds."],
      ["Flow matching had more good samples than DDIM at every step count from 2 to 5.", "False: at 3 and 5 steps DDIM scored higher (for example 71.8–79.0% against 66.3–76.3% at 5). Flow matching was better balanced (lower TV), not more often in a mode."],
      ["One round of reflow made 1-step sampling usable, with all 8 modes covered.", "True: 51.4–68.1% good, 8 of 8 modes, against 0.0% before."],
      ["Reflow improved the 50-step quality over the flow it learned from.", "False: 72.9–85.4% against 84.2–91.1%."],
      ["At 2 DDIM steps, diffusion covered all 8 modes.", "False: only 4–5 modes, with one holding up to 21.3% of the samples."]
    ], correct: [0, 2],
    explain: "<p>The base objectives were close; the clear effects were reflow's straightening and the balance difference that only the histogram and TV show.</p>" },
  { id: "fm9q_closed", type: "single", diff: 3,
    stem: "<p>An interviewer asks how GPT-4o's native image generation works. Which answer is supported by OpenAI's own published material?</p>",
    options: [
      ["It is an autoregressive model over VQ tokens decoded by a diffusion model.", "OpenAI's addendum does not say this; it is a guess presented as fact."],
      ["It is DALL·E 3 called as a tool.", "The addendum contrasts it with the earlier DALL·E 3 models; it does not describe it as a tool call."],
      ["OpenAI's March 2025 system-card addendum says image generation is built natively into GPT-4o; it does not describe the generation method.", "Correct. Say what was published and when, and stop there."],
      ["It is a rectified-flow MM-DiT like SD3.", "Nothing published says so."]
    ], correct: [2],
    explain: "<p>For closed systems, quote their own cards and posts with dates. Google's Gemini 2.5 Flash Image post (August 2025) is similar: native, SynthID watermark, 1,290 output tokens per image, no architecture.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "fm9oe_steps", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Flow matching uses straight paths between noise and data. Why does a flow-matching model still need many sampling steps, and what does it take to sample in one step?",
    model: "<p>The straight path is per pair. In training, noise and data are paired at random, so the segments cross; the network sees the same (x, t) with different targets and learns their average, E[x₁ − x₀ | x_t]. The ODE that follows this averaged field has curved trajectories (they cannot cross, by uniqueness of ODE solutions). At t = 0, noise says nothing about the destination, so v(x₀, 0) = E[x₁] − x₀ and one Euler step puts every sample on the data mean: on the module's ring toy, 0% good samples; on the grid, everything in the centre mode (TV ≈ 0.96). Euler error then shrinks with steps: with the exact field on the ring, 3 steps give 49.4% good, 5 steps 88.5%, 10 steps 98.3%.</p><p>One-step sampling needs a coupling in which the noise determines the destination. Reflow builds it: pair z with ODE(z) from the trained flow and retrain the same loss; those pairs barely cross (2 crossings among 40 in the toy, against 118 for random pairs), so the new flow is nearly straight (straightness 1.44–1.49 → 0.014–0.017) and 1 step gave 51.4–68.1% good with all modes. Rectified flow's CIFAR-10 table: one step FID 378 for the first flow, 12.21 after reflow, 4.85 after distillation. The cost: reflow cannot exceed its teacher, and it lost a few points at 50 steps. In practice, one- to four-step image models come from distillation or consistency-style training (13.7).</p>",
    must: ["Per-pair straight ≠ marginal straight: crossing pairs are averaged", "One Euler step from independent coupling gives E[x₁]", "Reflow: pairs (z, ODE(z)), non-crossing → straight"],
    nice: ["Uniqueness of ODE solutions forbids crossing", "Numbers: toy or rectified-flow table"],
    senior: ["States reflow's limits (bounded by the teacher, cost of pairs) and names distillation/consistency as the practical route"],
    flags: ["Claims flow matching samples in one step by construction", "Confuses the conditional path with the learned trajectories"],
    follow: ["What is the straightness measure?", "Why can reflow not improve quality?", "How does MeanFlow avoid needing pairs?"] },
  { id: "fm9oe_derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the conditional flow-matching objective: show that its gradient equals that of the marginal flow-matching loss. Then, for the straight path, express x̂₁ and ε̂ in terms of a velocity prediction and give the implied weighting of the velocity loss on ε- and x₁-errors.",
    model: "<p><b>Marginal field.</b> With conditional paths p_t(x|x₁) generated by u_t(x|x₁), the marginal path p_t(x) = ∫p_t(x|x₁)q(x₁)dx₁ is generated by u_t(x) = ∫u_t(x|x₁)p_t(x|x₁)q(x₁)/p_t(x) dx₁ = E[u_t(x|x₁) | x_t = x] (integrate the conditional continuity equations).</p><p><b>Equal gradients.</b> L_FM = E_{p_t}‖v_θ − u_t‖² and L_CFM = E_{q,p_t(·|x₁)}‖v_θ − u_t(·|x₁)‖². Expand: the ‖v_θ‖² terms agree (same marginal over x); the cross terms agree because E_{q,p_t(·|x₁)}[v_θ·u_t(x|x₁)] = E_{p_t}[v_θ·u_t(x)] by the definition of u_t; the last terms are independent of θ. So L_CFM = L_FM + C and the gradients are equal. C is the expected conditional variance of the target, so the loss stays above zero (1.80–1.86 in the lab's ring runs).</p><p><b>Straight path.</b> x_t = (1 − t)x₀ + t·x₁, u = x₁ − x₀. From v̂: x̂₁ = x_t + (1 − t)v̂ and ε̂ = x̂₀ = x_t − t·v̂. An output error δ moves x̂₁ by (1 − t)δ and ε̂ by tδ, so ‖v̂ − u‖² = ‖ε̂ − ε‖²/t² = ‖x̂₁ − x₁‖²/(1 − t)²: the velocity loss is an ε-loss weighted by 1/t² and an x₁-loss weighted by 1/(1 − t)². Check: t = 0.25, x₀ = 1, x₁ = 2: x_t = 1.25, x̂₁ = 1.25 + 0.75 = 2, ε̂ = 1.25 − 0.25 = 1.</p>",
    must: ["Marginal field as conditional expectation of the conditional field", "Expansion of both losses; cross terms equal; constant independent of θ", "x̂₁ = x_t + (1 − t)v̂, ε̂ = x_t − t·v̂"],
    nice: ["Implied weights 1/t² and 1/(1 − t)²", "Why the loss does not reach zero"],
    senior: ["Connects the weighting to time sampling (logit-normal) and to v-prediction on the VP path"],
    flags: ["Claims the two losses are equal (not just their gradients)", "Gets the time convention backwards without noticing"],
    follow: ["Where does the continuity equation enter?", "What changes for the VP path?", "Why does SD3 reweight times?"] },
  { id: "fm9oe_debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team switched a class-conditional latent model from ε-prediction diffusion to rectified flow with the same DiT. At 50 Euler steps quality is a little better, but your product uses 4 steps, and there the new model's images are washed-out averages of several classes, worse than the old model with 4 DDIM steps. Diagnose and propose fixes.",
    model: "<p><b>Diagnosis.</b> The flow was trained on independent pairs, so its marginal trajectories curve: early in sampling the field points toward the mean of the plausible destinations (at t = 0 exactly E[x₁] − x₀). With 4 Euler steps the first step travels a quarter of the way toward that mean, and the remaining steps cannot recover the branching: samples end between modes, a blend of classes. The old model was sampled with DDIM, which is an Euler step in variables where single-point trajectories are straight, and with a step grid in DDPM's index, which spends steps differently. 'Flow matching needs fewer steps' did not hold for the base model in the lesson's lab either: at 5 steps flow matching scored 66.3–76.3% good samples against DDIM's 71.8–79.0%, though with better balance.</p><p><b>Check.</b> Measure the step-count curve for both models with the same evaluation (FID plus per-class counts and recall); look at the first step's output (it should be near the class mean); measure the straightness on a batch.</p><p><b>Fixes, cheapest first.</b> (1) A better step grid for 4 steps: shift the times toward noise (SD3's shift) or use a second-order solver if the budget allows 8 evaluations. (2) Guidance at few steps can help class separation but costs passes; count them. (3) Reflow on the model's own (noise, ODE-output) pairs, which in the toy turned 1 step from 0% to 51–68% good, at a small cost at many steps. (4) Distillation or a consistency/MeanFlow-style objective for 1–4 steps (13.7). Re-measure per-class balance, not only FID.</p>",
    must: ["Curved marginal flow from independent coupling; first step toward the mean", "DDIM is itself a good few-step ODE sampler", "Reflow or distillation for few steps"],
    nice: ["Step-grid choice (shift), second-order solvers", "Measure per-class balance"],
    senior: ["Insists on matched comparisons (sampler, steps, guidance, passes) and checks with a step-count curve before changing training"],
    flags: ["Raises the guidance scale until images look sharp", "Concludes rectified flow is worse in general"],
    follow: ["How would you measure straightness on images?", "What does reflow cost in compute?", "Would logit-normal time sampling help here?"] },
  { id: "fm9oe_sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the generation backend for an app feature that creates a 1024 × 1024 image from a prompt in under 2 seconds on one data-centre GPU, at large scale. Choose the model family, size, sampler and step count, and explain the cost arithmetic and the quality checks.",
    model: "<p><b>Family.</b> A latent flow-matching transformer (MM-DiT style) is the default with published recipes; at 1,024² with an 8× autoencoder and patch 2 it sees 4,096 image tokens plus text tokens. Per pass cost ≈ N(12d²T + 2T²d): a depth-38, width-2,432 model is about 14,800 Gflops (our estimate for SD3's largest), so 50 guided steps would be 100 passes, about 1.5 Pflops of multiply-adds per image: too slow for 2 s. A next-scale autoregressive model is an alternative where its serving stack (KV cache, batching) is already in place.</p><p><b>Budget.</b> Measure the GPU's real throughput at this sequence length (attention is 23% of a pass at 4,250 tokens), then solve for passes: if one pass of the chosen model takes ~0.1–0.2 s, the budget allows ~10 passes, so a smaller model and a distilled or reflowed 4-step sampler with guidance baked in (13.7). Decide model size and steps together: a bigger model with 4 steps vs a smaller one with 8.</p><p><b>Checks.</b> Before launch: the quality of the few-step model against the many-step teacher on a fixed prompt set (human ratings as the gate, FID/CLIP score as screens, 13.11 and 16.7), per-category balance and diversity (the lab's lesson: precision-like scores miss imbalance), latency percentiles under load, and safety filters and provenance (16.7). Re-evaluate after every distillation.</p>",
    must: ["Token count at 1024² and per-pass cost formula", "Passes = steps × guidance factor; budget from measured throughput", "Few-step distilled/reflowed sampler"],
    nice: ["Model size vs steps trade-off", "Attention share at high token counts"],
    senior: ["Ties the decision to measured latency percentiles and a human-rated quality gate, and checks diversity/balance after distillation"],
    flags: ["Quotes parameters instead of per-pass compute", "Ignores the guidance doubling"],
    follow: ["How would you serve variable aspect ratios?", "What if quality drops on rare categories after distillation?", "When would you pick VAR-style generation instead?"] },
  { id: "fm9oe_paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss DiT (Peebles and Xie). What did it change relative to the U-Net denoiser, what was its main finding, and what would you question in it?",
    model: "<p><b>Changes.</b> A plain ViT over patches of a VAE latent (32 × 32 × 4 at 256², patch 2/4/8 → 256/64/16 tokens), with no convolutional down/up-sampling and no long skips. Conditioning on time and class by adaptive LayerNorm with zero-initialized residual gates (adaLN-Zero): 19.47 FID at 400K steps against 25.21 for plain adaLN, 26.14 cross-attention and 35.24 in-context tokens.</p><p><b>Finding.</b> FID falls steadily with the Gflops per forward pass, whether from depth, width or more tokens; parameters alone do not predict it (DiT-L/2, 458 M, 80.71 Gflops, FID 23.33 beats DiT-XL/4, 675 M, 29.05 Gflops, 43.01). DiT-XL/2 (675 M, 118.6 Gflops) reached 2.27 on ImageNet 256 with guidance 1.5 and 250 DDPM steps; the backbone became the basis of SD3's MM-DiT, PixArt-α, SiT and REPA.</p><p><b>Questions.</b> Class-conditional ImageNet only; compute per image depends on 250 steps × 2 for guidance, which the Gflops-per-pass axis hides; FID at one guidance scale mixes quality and diversity; the comparison is at fixed training steps, not fixed training compute, so larger-Gflops models also used more training compute. Later work changed the objective (SiT, rectified flow) and the latent (RAE) and found gains at the same backbone.</p>",
    must: ["Patchified latent transformer; adaLN-Zero", "Gflops (not parameters) predict FID", "XL/2 numbers with the setting"],
    nice: ["The conditioning ablation numbers", "L/2 vs XL/4 example"],
    senior: ["Questions fixed-steps vs fixed-compute comparisons and per-image cost (steps × guidance)"],
    flags: ["Quotes FID 2.27 without guidance scale or steps", "Says DiT showed transformers need more parameters"],
    follow: ["How does MM-DiT differ?", "Why does the patch size matter so much?", "What would you change to train it for 1024²?"] }
];

Course.lesson({
  id: "m13-l09",
  setup() {
    Px.init(); Lab.init(); Dit.init(); Steps.init();
    Course.onTheme(() => { Px.render(); Lab.render(); Dit.render(); Steps.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
