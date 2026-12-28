/* Lesson 13.5 · Style-based generation */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";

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

/* ================= Computations (also checked in Node) ================= */
/* SG5CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7 and 13.3) */
function sg5U(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function sg5G(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* the shared 2D toy of module 13: ring of 8 Gaussians (radius 2, centres at k·45° from (2, 0)) or 5 x 5 grid at -2..2; sd 0.1 */
const SG5_SD = 0.1, SG5_R = 0.3;
function sg5Centres(toy) {
  const c = [];
  if (toy === "ring") for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
  else for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) c.push([i, j]);
  return c;
}
/* sg5ModeHist: the module's per-mode frequency histogram, copied from 13.3's gn3ModeHist.
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   share[k] = count_k / n; outside = count_out / n; target = 1/K per mode and 0 outside;
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function sg5ModeHist(pts, centres) {
  const n = pts.length / 2, K = centres.length, cnt = new Array(K).fill(0); let out = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1]; let best = -1, bd = SG5_R * SG5_R;
    for (let k = 0; k < K; k++) { const dx = x - centres[k][0], dy = y - centres[k][1], d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = k; } }
    if (best < 0) out++; else cnt[best]++;
  }
  const share = cnt.map(c => c / n), outside = out / n, t = 1 / K;
  let tv = outside; for (const s of share) tv += Math.abs(s - t); tv /= 2;
  let modes = 0; for (const s of share) if (s >= 0.01) modes++;
  return { share, outside, target: t, tv, modes, good: 1 - outside, n };
}
/* this lesson's fourth measure: the spread inside the modes. Over the samples assigned to a mode (as in sg5ModeHist),
   the pooled per-axis standard deviation around each mode's own sample mean: sqrt(sum_k sum_i |x_i - mean_k|^2 / (2 m)),
   m = number of assigned samples. The target's own samples give about 0.097 (a 2D Gaussian cut at 3 sd);
   0 means every sample of a mode is the same point. */
function sg5Spread(pts, centres) {
  const n = pts.length / 2, K = centres.length, as = new Int32Array(n), sx = new Float64Array(K), sy = new Float64Array(K), c = new Float64Array(K);
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], y = pts[2 * i + 1]; let bd = SG5_R * SG5_R, best = -1;
    for (let k = 0; k < K; k++) { const dx = x - centres[k][0], dy = y - centres[k][1], d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = k; } }
    as[i] = best; if (best >= 0) { sx[best] += x; sy[best] += y; c[best]++; }
  }
  let s = 0, m = 0;
  for (let i = 0; i < n; i++) { const k = as[i]; if (k < 0) continue; s += (pts[2 * i] - sx[k] / c[k]) ** 2 + (pts[2 * i + 1] - sy[k] / c[k]) ** 2; m++; }
  return m ? Math.sqrt(s / m / 2) : NaN;
}
/* target samples of the toy, seeded */
function sg5Target(toy, seed, n) {
  const C = sg5Centres(toy), u = sg5U(seed * 104729 + 3), g = sg5G(sg5U(seed * 15485863 + 5)), p = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const k = Math.floor(u() * C.length); p[2 * i] = C[k][0] + SG5_SD * g(); p[2 * i + 1] = C[k][1] + SG5_SD * g(); }
  return p;
}

/* ---- the toy StyleGAN-shaped generator: mapping f: z (2) -> w (4), synthesis g: w (4) -> x (2), both 3-layer MLPs,
   32 hidden units, LeakyReLU(0.2). Trained offline with a copy of 13.3's lab code (non-saturating loss, R1 on real samples,
   3,000 steps); the weights below are stored as float32. */
function sg5Net(b64) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = new Float32Array(u8.buffer); let o = 0;
  const take = (n) => { const v = a.subarray(o, o + n); o += n; return v; };
  const layer = (nin, H, nout) => ({ nin, H, nout, W1: take(H * nin), b1: take(H), W2: take(H * H), b2: take(H), W3: take(nout * H), b3: take(nout) });
  const F = layer(2, 32, 4), G = layer(4, 32, 2);
  return { F, G };
}
function sg5Fwd(n, x) {
  const { nin, H, nout, W1, b1, W2, b2, W3, b3 } = n, h1 = new Float64Array(H), h2 = new Float64Array(H), out = new Float64Array(nout);
  for (let j = 0; j < H; j++) { let v = b1[j]; for (let i = 0; i < nin; i++) v += W1[j * nin + i] * x[i]; h1[j] = v > 0 ? v : 0.2 * v; }
  for (let j = 0; j < H; j++) { let v = b2[j]; for (let i = 0; i < H; i++) v += W2[j * H + i] * h1[i]; h2[j] = v > 0 ? v : 0.2 * v; }
  for (let k = 0; k < nout; k++) { let v = b3[k]; for (let i = 0; i < H; i++) v += W3[k * H + i] * h2[i]; out[k] = v; }
  return out;
}
function sg5Nearest(x, y, C) { let b = 0, bd = Infinity; for (let k = 0; k < C.length; k++) { const d = (x - C[k][0]) ** 2 + (y - C[k][1]) ** 2; if (d < bd) { bd = d; b = k; } } return b; }
/* prepare a generator for truncation: 2,000 fixed evaluation latents (seed 12345, as 13.3's lab), their w and
   untruncated samples, the global mean of W and the per-mode means of W from 10,000 other latents (seed 777).
   "Per-mode" labels a w by the mode nearest to its untruncated sample: the toy's stand-in for a class label. */
function sg5Prep(net, toy) {
  const C = sg5Centres(toy), K = C.length, mg = sg5G(sg5U(777)), z = new Float64Array(2);
  const wbar = new Float64Array(4), wk = C.map(() => new Float64Array(4)), cnt = new Array(K).fill(0);
  for (let i = 0; i < 10000; i++) {
    z[0] = mg(); z[1] = mg(); const w = sg5Fwd(net.F, z), x = sg5Fwd(net.G, w), k = sg5Nearest(x[0], x[1], C); cnt[k]++;
    for (let t = 0; t < 4; t++) { wbar[t] += w[t] / 10000; wk[k][t] += w[t]; }
  }
  for (let k = 0; k < K; k++) for (let t = 0; t < 4; t++) wk[k][t] /= Math.max(1, cnt[k]);
  const eg = sg5G(sg5U(12345)), n = 2000, Z = new Float64Array(2 * n), Wv = new Float64Array(4 * n), lab = new Int32Array(n);
  for (let i = 0; i < 2 * n; i++) Z[i] = eg();
  for (let i = 0; i < n; i++) { z[0] = Z[2 * i]; z[1] = Z[2 * i + 1]; const w = sg5Fwd(net.F, z), x = sg5Fwd(net.G, w); for (let t = 0; t < 4; t++) Wv[4 * i + t] = w[t]; lab[i] = sg5Nearest(x[0], x[1], C); }
  const xbar = sg5Fwd(net.G, wbar), xk = wk.map(w => Array.from(sg5Fwd(net.G, w)));
  return { net, toy, C, n, Z, Wv, lab, wbar, wk, cnt, xbar: [xbar[0], xbar[1]], xk };
}
/* truncated samples. mode "w": w' = wbar + psi (w - wbar); "wk": toward the sample's per-mode mean; "z": z' = psi z (toward Z's mean, 0) */
function sg5Trunc(P, mode, psi) {
  const pts = new Float64Array(2 * P.n), w2 = new Float64Array(4), z = new Float64Array(2);
  for (let i = 0; i < P.n; i++) {
    let x;
    if (mode === "z") { z[0] = psi * P.Z[2 * i]; z[1] = psi * P.Z[2 * i + 1]; x = sg5Fwd(P.net.G, sg5Fwd(P.net.F, z)); }
    else { const m = mode === "w" ? P.wbar : P.wk[P.lab[i]]; for (let t = 0; t < 4; t++) w2[t] = m[t] + psi * (P.Wv[4 * i + t] - m[t]); x = sg5Fwd(P.net.G, w2); }
    pts[2 * i] = x[0]; pts[2 * i + 1] = x[1];
  }
  const h = sg5ModeHist(pts, P.C);
  return { pts, h, spread: sg5Spread(pts, P.C) };
}

/* ---- modulated convolution: output standard deviation with and without demodulation.
   Weights w[j][i][k] ~ N(0, 1/(9 cin)) (seeded; StyleGAN's equalized learning rate scales by 1/sqrt(fan-in) the same way),
   8 output channels, cin input channels, 3x3 kernel (9 taps);
   inputs i.i.d. with unit standard deviation (StyleGAN2's assumption). sigma_j = sqrt(sum_{i,k} (s_i w_ijk)^2). */
function sg5Styles(kind, cin, seed) {
  const g = sg5G(sg5U(seed * 31 + 7)), s = new Float64Array(cin);
  for (let i = 0; i < cin; i++) s[i] = kind === "ones" ? 1 : kind === "spike" ? (i === 0 ? 8 : 1) : kind === "small" ? 0.25 : Math.exp(0.75 * g());
  return s;
}
function sg5Demod(cin, kind, seed, nmc) {
  const COUT = 8, KT = 9, wg = sg5G(sg5U(seed * 977 + 1)), s = sg5Styles(kind, cin, seed);
  const W = new Float64Array(COUT * cin * KT); const sc = 1 / Math.sqrt(KT * cin); for (let i = 0; i < W.length; i++) W[i] = sc * wg();
  const sigMod = new Float64Array(COUT), sigRaw = new Float64Array(COUT);
  for (let j = 0; j < COUT; j++) { let a = 0, b = 0; for (let i = 0; i < cin; i++) for (let k = 0; k < KT; k++) { const w = W[(j * cin + i) * KT + k]; a += (s[i] * w) ** 2; b += w * w; } sigMod[j] = Math.sqrt(a); sigRaw[j] = Math.sqrt(b); }
  /* Monte Carlo check: nmc random inputs (i.i.d. N(0, 1) over cin x 9 taps), output with modulated and demodulated weights */
  const xg = sg5G(sg5U(seed * 4241 + 9)), mcMod = new Float64Array(COUT), mcDem = new Float64Array(COUT), x = new Float64Array(cin * KT);
  for (let r = 0; r < nmc; r++) {
    for (let i = 0; i < x.length; i++) x[i] = xg();
    for (let j = 0; j < COUT; j++) { let y = 0; for (let i = 0; i < cin; i++) for (let k = 0; k < KT; k++) y += s[i] * W[(j * cin + i) * KT + k] * x[i * KT + k]; mcMod[j] += y * y; mcDem[j] += (y / sigMod[j]) ** 2; }
  }
  for (let j = 0; j < COUT; j++) { mcMod[j] = Math.sqrt(mcMod[j] / nmc); mcDem[j] = Math.sqrt(mcDem[j] / nmc); }
  return { s, sigMod, sigRaw, mcMod, mcDem, cin };
}
/* ---- the droplet mechanism on a 1D feature map of 64 positions: content ~ N(0, 1) (seeded), plus a spike of height A at position 44.
   Instance normalization uses this map's own mean and std, so the spike sets the scale of everything else.
   Demodulation divides by a factor computed from the weights alone, so the rest of the map keeps its scale. */
function sg5Spike(A) {
  const g = sg5G(sg5U(4242)), n = 64, x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = g();
  let m0 = 0; for (let i = 0; i < n; i++) m0 += x[i] / n; let v0 = 0; for (let i = 0; i < n; i++) v0 += (x[i] - m0) ** 2 / n;
  for (let i = 0; i < n; i++) x[i] = (x[i] - m0) / Math.sqrt(v0); /* content exactly mean 0, std 1 */
  const pos = 44; x[pos] += A;
  let m = 0; for (let i = 0; i < n; i++) m += x[i] / n; let v = 0; for (let i = 0; i < n; i++) v += (x[i] - m) ** 2 / n;
  const sd = Math.sqrt(v + 1e-8), xin = Array.from(x, t => (t - m) / sd);
  let rs = 0; for (let i = 0; i < n; i++) if (i !== pos) rs += xin[i] ** 2; /* the rest of the map after IN */
  return { x: Array.from(x), xin, pos, restIN: Math.sqrt(rs / (n - 1)), restDem: 1, sd };
}

/* ---- ADA controller on a simulated discriminator (a made-up model, not a trained network).
   Overfitting level the discriminator would reach: r_eq(p) = 1 - exp(-M / (N (1 + 15 p))), M = 20,000 images
   (how much the toy discriminator can memorize; augmentations multiply the distinct images it sees by 1 + 15 p).
   r follows r_eq with a lag of 100k images and needs about 20 passes over the data to start memorizing:
   r_eq is multiplied by 1 - exp(-t / (20 N)). The controller is the paper's: every 4 minibatches of 64 (256 images),
   estimate r_t = E[sign(D_train)] from 256 images (sampling noise sd sqrt((1 - r^2) / 256)), then
   p += sign(r_t - target) * 256 / 500k, clamped to [0, 1]. */
function sg5Ada(N, target, mode, seed, total) {
  const g = sg5G(sg5U(seed * 613 + 29)), step = 256, steps = Math.round((total || 5e6) / step), M = 20000, A = 15, lag = 1e5;
  let p = mode === "fixed" ? 0.9 : 0, r = 0;
  const P = new Float64Array(steps), R = new Float64Array(steps); let leak = 0;
  for (let s = 0; s < steps; s++) {
    const t = (s + 1) * step, req = (1 - Math.exp(-M / (N * (1 + A * p)))) * (1 - Math.exp(-t / (20 * N)));
    r += (req - r) * step / lag;
    const rhat = Math.max(-1, Math.min(1, r + g() * Math.sqrt(Math.max(0, 1 - r * r) / step)));
    if (mode === "ada") p = Math.min(1, Math.max(0, p + Math.sign(rhat - target) * step / 5e5));
    P[s] = p; R[s] = rhat; if (p > 0.8) leak++;
  }
  const tail = Math.round(5e5 / step); let pm = 0, rm = 0; for (let s = steps - tail; s < steps; s++) { pm += P[s] / tail; rm += R[s] / tail; }
  return { P, R, step, steps, pEnd: pm, rEnd: rm, leakFrac: leak / steps };
}

/* ---- the style-mixing illustration: a drawn face whose attributes are wired to layers the way Karras et al. (2019,
   figure 3) describe the three groups. 18 style inputs, two per resolution from 4x4 to 1024x1024. Which attribute
   sits on which layer inside a group is this drawing's choice; the paper reports groups only. */
const SG5_LAYERS = [
  ["pose", 0], ["hair volume", 1], ["face shape", 2], ["glasses", 3],
  ["fringe", 4], ["eyes open", 5], ["eye and nose size", 6], ["smile", 7],
  ["hair colour", 8], ["hair colour", 9], ["skin tone", 10], ["skin tone", 11], ["background", 12], ["background", 13],
  ["freckles", 14], ["freckles", 15], ["freckles", 16], ["freckles", 17]];
const SG5_RES = [4, 4, 8, 8, 16, 16, 32, 32, 64, 64, 128, 128, 256, 256, 512, 512, 1024, 1024];
function sg5Face(seed) {
  const u = sg5U(seed * 2654435761 + 13);
  return { pose: 2 * u() - 1, hair: Math.floor(u() * 3), shape: 0.8 + 0.3 * u(), glasses: u() < 0.4 ? 1 : 0,
    fringe: Math.floor(u() * 3), eyes: u() < 0.75 ? 1 : 0, feat: 0.8 + 0.5 * u(), smile: 2 * u() - 1,
    hairCol: Math.floor(u() * 4), skin: Math.floor(u() * 3), bg: Math.floor(u() * 3), freck: Math.floor(u() * 1e6), freckN: Math.floor(u() * 3) };
}
/* which source supplies each attribute when layers [from, to) come from B and the rest from A: an attribute follows its first layer */
const SG5_ATTR = { pose: [0], hair: [1], shape: [2], glasses: [3], fringe: [4], eyes: [5], feat: [6], smile: [7], hairCol: [8, 9], skin: [10, 11], bg: [12, 13], freck: [14, 15, 16, 17], freckN: [14, 15, 16, 17] };
function sg5Mix(fa, fb, from, to) {
  const m = {};
  for (const k in SG5_ATTR) { const l = SG5_ATTR[k][0]; m[k] = l >= from && l < to ? fb[k] : fa[k]; }
  return m;
}
/* SG5CORE-END */

/* weights of the toy generator (mapping 2 -> 32 -> 32 -> 4, synthesis 4 -> 32 -> 32 -> 2), float32, base64; seed 1 of each toy */
const SG5_W = {
  ring: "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",
  grid: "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"
};

/* sg5DrawHist: the module's per-mode frequency histogram (as 13.3's gn3DrawHist), into an SVG with viewBox 0 0 360 210.
   Left: one bar per mode against the target's reference bar (dashed, 1/K: 12.5% on the ring, 4% on the grid).
   Right: the "outside all modes" bin on its own 0–100% axis, target 0%. The title gives the TV distance. */
function sg5DrawHist(svg, h, label) {
  svg.innerHTML = "";
  const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
  const K = h.share.length, t = h.target;
  const x0 = 34, x1 = 286, y0 = 30, y1 = 170, ox0 = 310, ox1 = 346;
  let top = Math.max(2 * t, ...h.share); top = Math.ceil(top * 100 / (top > 0.2 ? 10 : 2)) * (top > 0.2 ? 10 : 2) / 100;
  const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
  txt(svg, { x: 4, y: 14, class: "rs-t" }, (label ? label + " · " : "") + "TV distance " + h.tv.toFixed(3));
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

/* ================= Style mixing explorer (drawn) ================= */
const SG5_NAMES = [["pose", "pose"], ["hair", "hair volume"], ["shape", "face shape"], ["glasses", "glasses"], ["fringe", "fringe"], ["eyes", "eyes open or closed"], ["feat", "eye and nose size"], ["smile", "smile"], ["hairCol", "hair colour"], ["skin", "skin tone"], ["bg", "background"], ["freck", "freckles"]];
function sg5Changed(a, m) { return SG5_NAMES.filter(([k]) => k === "freck" ? (a.freck !== m.freck || a.freckN !== m.freckN) : a[k] !== m[k]).map(n => n[1]); }
const Mix = (function () {
  let group = 4, k = 8, sa = 1, sb = 4;
  const range = () => [[18, 18], [0, 4], [4, 8], [8, 18], [k, 18]][group];
  function face(svg, cx, f, label) {
    const ink = css("--ink"), hair = ["--ink", "--hot", "--muted", "--accent"].map(css)[f.hairCol], skin = ["--surface", "--hot-soft", "--cell"].map(css)[f.skin], bg = ["--accent-soft", "--good-soft", "--sunk"].map(css)[f.bg];
    const cy = 92, rx = 30 * f.shape, ry = 38, dx = 9 * f.pose;
    svgEl("rect", { x: cx - 58, y: 24, width: 116, height: 140, rx: 10, fill: bg, stroke: css("--line") }, svg);
    if (f.hair > 0) svgEl("path", { d: `M${cx - rx - 6} ${cy - 12} Q${cx} ${cy - ry - 26} ${cx + rx + 6} ${cy - 12} L${cx + rx + 6 + 2 * f.hair} ${cy + (f.hair === 2 ? 52 : 18)} L${cx - rx - 6 - 2 * f.hair} ${cy + (f.hair === 2 ? 52 : 18)} Z`, fill: hair }, svg);
    svgEl("ellipse", { cx: cx + dx * 0.3, cy, rx, ry, fill: skin, stroke: ink, "stroke-width": 1.2 }, svg);
    svgEl("path", { d: `M${cx - rx + dx * 0.3} ${cy - 10} Q${cx + dx * 0.3} ${cy - ry - 18} ${cx + rx + dx * 0.3} ${cy - 10} Q${cx + dx * 0.3} ${cy - ry + 2} ${cx - rx + dx * 0.3} ${cy - 10} Z`, fill: hair }, svg);
    if (f.fringe === 1) svgEl("path", { d: `M${cx - rx * 0.8 + dx * 0.3} ${cy - 22} Q${cx - 4 + dx * 0.3} ${cy - 10} ${cx + rx * 0.7 + dx * 0.3} ${cy - 30} L${cx + rx * 0.5 + dx * 0.3} ${cy - 34} Z`, fill: hair }, svg);
    if (f.fringe === 2) svgEl("rect", { x: cx - rx * 0.75 + dx * 0.3, y: cy - 34, width: rx * 1.5, height: 12, rx: 4, fill: hair }, svg);
    const ey = cy - 6, ex = 11, er = 3.2 * f.feat;
    for (const sgn of [-1, 1]) {
      const x = cx + dx + sgn * ex;
      if (f.eyes) svgEl("circle", { cx: x, cy: ey, r: er, fill: ink }, svg);
      else svgEl("line", { x1: x - er - 1, y1: ey, x2: x + er + 1, y2: ey, stroke: ink, "stroke-width": 1.6 }, svg);
      if (f.glasses) svgEl("circle", { cx: x, cy: ey, r: 8, fill: "none", stroke: ink, "stroke-width": 1.5 }, svg);
    }
    if (f.glasses) svgEl("line", { x1: cx + dx - ex + 8, y1: ey, x2: cx + dx + ex - 8, y2: ey, stroke: ink, "stroke-width": 1.5 }, svg);
    svgEl("path", { d: `M${cx + dx} ${ey + 5} L${cx + dx + 2} ${ey + 5 + 9 * f.feat} L${cx + dx - 2} ${ey + 6 + 9 * f.feat}`, fill: "none", stroke: ink, "stroke-width": 1.2 }, svg);
    const my = cy + 20; svgEl("path", { d: `M${cx + dx - 10} ${my} Q${cx + dx} ${my + 8 * f.smile} ${cx + dx + 10} ${my}`, fill: "none", stroke: ink, "stroke-width": 1.6 }, svg);
    if (f.freckN) { const u = sg5U(f.freck), n = f.freckN === 1 ? 6 : 14, fc = css("--muted");
      for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; svgEl("circle", { cx: cx + dx + side * (8 + 12 * u()), cy: cy + 4 + 8 * u(), r: 1.1, fill: fc }, svg); } }
    txt(svg, { x: cx, y: 16, "text-anchor": "middle", class: "rs-t" }, label);
  }
  function render() {
    const fa = sg5Face(sa), fb = sg5Face(sb), [from, to] = range(), fm = sg5Mix(fa, fb, from, to);
    const svg = $("#sg5MixSvg"); svg.innerHTML = "";
    face(svg, 62, fa, "source A (" + sa + ")"); face(svg, 190, fm, "mixed"); face(svg, 318, fb, "source B (" + sb + ")");
    const L = $("#sg5MixLay"); L.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), x0 = 10, bw = 20;
    txt(L, { x: 4, y: 12, class: "rs-n" }, "style inputs 0–17 (two per resolution); colour = source");
    for (let l = 0; l < 18; l++) {
      const fromB = l >= from && l < to;
      svgEl("rect", { x: x0 + l * bw, y: 20, width: bw - 2, height: 18, rx: 3, fill: fromB ? hot : acc }, L);
      txt(L, { x: x0 + l * bw + (bw - 2) / 2, y: 33, "text-anchor": "middle", class: "rs-n", style: "fill:" + css("--surface") }, fromB ? "B" : "A");
      if (l % 2 === 0) txt(L, { x: x0 + l * bw + bw - 1, y: 52, "text-anchor": "middle", class: "rs-n" }, String(SG5_RES[l]));
    }
    [[0, 4, "coarse"], [4, 8, "middle"], [8, 18, "fine"]].forEach(([a, b, n]) => {
      svgEl("line", { x1: x0 + a * bw, y1: 62, x2: x0 + b * bw - 2, y2: 62, stroke: css("--ink"), "stroke-width": 1 }, L);
      txt(L, { x: x0 + (a + b) * bw / 2, y: 76, "text-anchor": "middle", class: "rs-n" }, n);
    });
    const ch = sg5Changed(fa, fm);
    $("#sg5MixOut").textContent = (from >= to ? "B supplies no layers" : "B supplies layers " + from + "–" + (to - 1) + " (" + SG5_RES[from] + "² to " + SG5_RES[to - 1] + "²)") +
      " · differs from A in " + ch.length + " of 12 attributes" + (ch.length ? ": " + ch.join(", ") : "");
    $("#sg5MixKo").textContent = k;
  }
  let setG = null;
  function init() {
    setG = segInit("sg5MixG", group, (v) => { group = v; render(); });
    segInit("sg5MixA", sa, (v) => { sa = v; render(); });
    segInit("sg5MixB", sb, (v) => { sb = v; render(); });
    $("#sg5MixK").addEventListener("input", (ev) => { k = +ev.target.value; group = 4; setG(4); render(); });
    render();
  }
  return { init, render };
})();

/* ================= Truncation on the toy ================= */
const Tr = (function () {
  const TOYS = ["ring", "grid"], MODES = ["w", "wk", "z"];
  let toy = 0, mode = 0, psi = 1, showTarget = false;
  const prep = {};
  const P = () => prep[TOYS[toy]] || (prep[TOYS[toy]] = sg5Prep(sg5Net(SG5_W[TOYS[toy]]), TOYS[toy]));
  function scatter(pts, C, marks) {
    const cv = $("#sg5TrCv"), ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
    ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
    ctx.strokeStyle = rgba(rgbOf("--ink"), 0.55); ctx.setLineDash([3, 3]);
    for (const c of C) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), SG5_R * S, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.setLineDash([]);
    const good = rgba(rgbOf("--accent"), 0.55), bad = rgba(rgbOf("--hot"), 0.55);
    for (let i = 0; i < pts.length / 2; i++) {
      const x = pts[2 * i], y = pts[2 * i + 1]; let near = false;
      for (const c of C) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy <= SG5_R * SG5_R) { near = true; break; } }
      ctx.fillStyle = near ? good : bad; ctx.fillRect(X(x) - 1.5, Y(y) - 1.5, 3, 3);
    }
    ctx.strokeStyle = rgba(rgbOf("--ink"), 1); ctx.lineWidth = 2.5;
    for (const m of marks) { const a = X(m[0]), b = Y(m[1]); ctx.beginPath(); ctx.moveTo(a - 6, b - 6); ctx.lineTo(a + 6, b + 6); ctx.moveTo(a + 6, b - 6); ctx.lineTo(a - 6, b + 6); ctx.stroke(); }
  }
  function render() {
    const p = P(), C = p.C;
    let pts, h, sp, marks;
    if (showTarget) { pts = sg5Target(TOYS[toy], 1, 2000); h = sg5ModeHist(pts, C); sp = sg5Spread(pts, C); marks = []; }
    else {
      const r = sg5Trunc(p, MODES[mode], psi); pts = r.pts; h = r.h; sp = r.spread;
      marks = mode === 0 ? [p.xbar] : mode === 1 ? p.xk : [Array.from(sg5Fwd(p.net.G, sg5Fwd(p.net.F, [0, 0])))];
    }
    scatter(pts, C, marks);
    sg5DrawHist($("#sg5TrHist"), h, showTarget ? "target samples" : "ψ = " + psi.toFixed(2));
    const mk = mode === 0 ? "g(w̄) at (" + p.xbar.map(v => v.toFixed(2)).join(", ") + ")" : mode === 1 ? "crosses: g(w̄ₖ) for each mode" : "cross: g(f(0))";
    $("#sg5TrRes").innerHTML = resHTML([
      ["Modes covered", h.modes + " / " + C.length, "≥ 1% of samples within 0.3"],
      ["Good samples", pct(h.good), "within 0.3 of a centre"],
      ["TV distance", h.tv.toFixed(3), "histogram against the target"],
      ["Spread in modes", isFinite(sp) ? sp.toFixed(3) : "–", "target about 0.097"],
      ["Marked", showTarget ? "–" : (mode === 2 ? "z = 0" : mode === 0 ? "global mean" : "per-mode means"), showTarget ? "target samples" : mk]
    ]);
    $("#sg5TrPo").textContent = psi.toFixed(2);
  }
  function init() {
    segInit("sg5TrToy", toy, (v) => { toy = v; render(); });
    segInit("sg5TrMode", mode, (v) => { mode = v; render(); });
    $("#sg5TrP").addEventListener("input", (ev) => { psi = +ev.target.value; render(); });
    $("#sg5TrTg").addEventListener("change", (ev) => { showTarget = ev.target.checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Demodulation calculator ================= */
const Dm = (function () {
  const KINDS = ["ones", "spike", "lognormal", "small"];
  let cin = 16, kind = 0, on = true, A = 20;
  const cache = {};
  const get = () => { const key = cin + ":" + kind; return cache[key] || (cache[key] = sg5Demod(cin, KINDS[kind], 1, 4000)); };
  function render() {
    const r = get(), acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line"), good = css("--good");
    const bars = on ? Array.from(r.sigMod, () => 1) : Array.from(r.sigMod), dots = on ? Array.from(r.mcDem) : Array.from(r.mcMod);
    const svg = $("#sg5DmSvg"); svg.innerHTML = "";
    const x0 = 40, x1 = 350, y0 = 26, y1 = 170, top = Math.max(1.5, Math.ceil(Math.max(...bars, ...dots) * 2) / 2), Y = (v) => y1 - v / top * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, on ? "output standard deviation, demodulated" : "output standard deviation, modulated only");
    [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(v < 10 ? 2 : 1)); });
    svgEl("line", { x1: x0, y1: Y(1), x2: x1, y2: Y(1), stroke: ink, "stroke-dasharray": "4 3" }, svg);
    const w = (x1 - x0) / 8;
    for (let j = 0; j < 8; j++) {
      const x = x0 + j * w;
      svgEl("rect", { x: x + w * 0.18, y: Y(bars[j]), width: w * 0.64, height: y1 - Y(bars[j]), fill: on ? good : acc }, svg);
      svgEl("circle", { cx: x + w / 2, cy: Y(dots[j]), r: 3.5, fill: hot }, svg);
      txt(svg, { x: x + w / 2, y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, "j=" + (j + 1));
    }
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "bars: exact · dots: 4,000 random inputs · dashed: 1");
    const lo = Math.min(...dots), hi = Math.max(...dots), smax = Math.max(...r.s), smin = Math.min(...r.s);
    $("#sg5DmRes").innerHTML = resHTML([
      ["Exact σⱼ, modulated", Math.min(...r.sigMod).toFixed(2) + "–" + Math.max(...r.sigMod).toFixed(2), "√Σ (sᵢ wᵢⱼₖ)² over " + cin + " × 9 weights"],
      ["Measured, shown", lo.toFixed(2) + "–" + hi.toFixed(2), on ? "after dividing by σⱼ" : "modulated weights"],
      ["Styles", smin.toFixed(2) + "–" + smax.toFixed(2), "largest ÷ smallest " + (smax / smin).toFixed(1)]
    ]);
    /* spike panel */
    const s = sg5Spike(A), sp = $("#sg5DmSp"); sp.innerHTML = "";
    const px0 = 30, px1 = 350, py0 = 24, py1 = 150, lim = 4, PX = (i) => px0 + i / 63 * (px1 - px0), PY = (v) => (py0 + py1) / 2 - Math.max(-lim, Math.min(lim, v)) / lim * (py1 - py0) / 2;
    txt(sp, { x: 4, y: 14, class: "rs-t" }, "one feature map, 64 positions (clipped at ±4)");
    [-4, 0, 4].forEach(v => { svgEl("line", { x1: px0, y1: PY(v), x2: px1, y2: PY(v), stroke: line, "stroke-width": 0.5 }, sp); txt(sp, { x: px0 - 4, y: PY(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    const path = (arr) => arr.map((v, i) => (i ? "L" : "M") + PX(i).toFixed(1) + " " + PY(v).toFixed(1)).join("");
    svgEl("path", { d: path(s.x), fill: "none", stroke: good, "stroke-width": 1.6 }, sp);
    svgEl("path", { d: path(s.xin), fill: "none", stroke: hot, "stroke-width": 1.6 }, sp);
    txt(sp, { x: PX(s.pos), y: py0 - 2, "text-anchor": "middle", class: "rs-n" }, "spike " + A);
    $("#sg5DmSpOut").innerHTML = `<span class="rs-key"><i style="border-top:2px solid ${good}"></i>demodulated path (no data statistics): rest of map RMS 1.00</span> · <span class="rs-key"><i style="border-top:2px solid ${hot}"></i>instance-normalized: map sd ${s.sd.toFixed(2)}, rest of map RMS ${s.restIN.toFixed(2)}</span>`;
    $("#sg5DmAo").textContent = A;
  }
  function init() {
    segInit("sg5DmC", cin, (v) => { cin = v; render(); });
    segInit("sg5DmS", kind, (v) => { kind = v; render(); });
    $("#sg5DmOn").addEventListener("change", (ev) => { on = ev.target.checked; render(); });
    $("#sg5DmA").addEventListener("input", (ev) => { A = +ev.target.value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= ADA controller ================= */
const Ada = (function () {
  const MODES = ["ada", "off", "fixed"];
  let N = 2000, mode = 0, target = 0.6;
  function render() {
    const r = sg5Ada(N, target, MODES[mode], 1), acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
    const svg = $("#sg5AdaSvg"); svg.innerHTML = "";
    const x0 = 34, x1 = 350, y0 = 26, y1 = 170, X = (t) => x0 + t / 5e6 * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "p and r_t, seed 1");
    svgEl("rect", { x: x0, y: Y(1), width: x1 - x0, height: Y(0.8) - Y(1), fill: css("--hot-soft") }, svg);
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [0, 1, 2, 3, 4, 5].forEach(v => txt(svg, { x: X(v * 1e6), y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, v + "M"));
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "training images shown to D");
    txt(svg, { x: x1 - 2, y: Y(1) + 11, "text-anchor": "end", class: "rs-n" }, "p > 0.8: leaks possible");
    txt(svg, { x: x1, y: 14, "text-anchor": "end", class: "rs-n" }, "thick: p · thin: r_t" + (mode === 0 ? " · dashed: target" : ""));
    if (mode === 0) svgEl("line", { x1: x0, y1: Y(target), x2: x1, y2: Y(target), stroke: ink, "stroke-dasharray": "4 3" }, svg);
    const every = 32; let dr = "", dp = "";
    for (let s = 0; s < r.steps; s += every) {
      let m = 0, c = 0; for (let q = s; q < Math.min(r.steps, s + every); q++) { m += r.R[q]; c++; }
      const t = (s + every / 2) * r.step;
      dr += (s ? "L" : "M") + X(t).toFixed(1) + " " + Y(Math.max(0, m / c)).toFixed(1);
      dp += (s ? "L" : "M") + X(t).toFixed(1) + " " + Y(r.P[s]).toFixed(1);
    }
    svgEl("path", { d: dr, fill: "none", stroke: hot, "stroke-width": 1.5 }, svg);
    svgEl("path", { d: dp, fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    let first = -1; for (let s = 0; s < r.steps; s++) if (r.P[s] >= 0.5) { first = s; break; }
    $("#sg5AdaRes").innerHTML = resHTML([
      ["p at the end", r.pEnd.toFixed(2), "mean of the last 500k images"],
      ["r_t at the end", r.rEnd.toFixed(2), mode === 0 ? "target " + target : "no controller"],
      ["Time with p > 0.8", pct(r.leakFrac, 0), "share of the 5M images"],
      ["p first ≥ 0.5", first < 0 ? "never" : ((first + 1) * r.step / 1e6).toFixed(2) + "M images", N / 1000 + "k training images"]
    ]);
  }
  function init() {
    segInit("sg5AdaN", N, (v) => { N = v; render(); });
    segInit("sg5AdaM", mode, (v) => { mode = v; render(); });
    segInit("sg5AdaT", target, (v) => { target = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["What does StyleGAN's mapping network do, and why?", "An 8-layer MLP maps z (512, Gaussian) to w (512). W's distribution is learned, so it need not follow the prior and can be less warped; attributes become closer to linear directions (separability 10.78 in Z → 3.61 in W)."],
  ["AdaIN in StyleGAN", "After each convolution, normalize every channel over positions, then scale and shift it by a style y = A(w): y_s (x − μ)/σ + y_b. Each style controls one convolution before the next normalization overrides it."],
  ["What do coarse, middle and fine styles control?", "Coarse (4²–8²): pose, general hair style, face shape, glasses. Middle (16²–32²): smaller features, hair style, eyes open or closed. Fine (64²–1024²): colour scheme and microstructure."],
  ["Noise inputs", "Per-pixel Gaussian noise added after each convolution, scaled per channel. It controls stochastic detail (hair placement, pores, freckles) without changing identity, and halved path length (446.2 → 200.5)."],
  ["Truncation in W", "w' = w̄ + ψ(w − w̄). Variance shrinks by ψ²: more typical, better samples, less diversity. FIDs are reported without it. On multimodal data truncate toward class or cluster centres."],
  ["Why droplets?", "AdaIN normalizes each map by its own statistics. A strong local spike dominates them, letting the generator scale the rest of the map at will: it sneaks signal strength past the normalization."],
  ["Weight demodulation", "w' = s_i w; w'' = w' / √(Σ w'² + ε). Divides by the output standard deviation expected for i.i.d. unit-variance inputs, computed from weights only, so data cannot game it."],
  ["Path length regularizer", "E(‖J_wᵀ y‖ − a)², y Gaussian in image space, a a running mean. Minimized by a Jacobian orthogonal up to a global scale; smoother generator, lower PPL, easier inversion."],
  ["Lazy regularization", "Compute R1 every 16 and the path length term every 8 minibatches, multiplied by k. Same FID (4.39 → 4.38), much less compute and memory."],
  ["ADA in one line", "Augment reals and fakes identically before D with probability p; every 4 minibatches move p by 256/500k toward r_t = E[sign D_train] = 0.6; keep p below about 0.8 to avoid leaks."],
  ["Texture sticking and its fix", "Details stuck to pixel coordinates in animation, from borders, per-pixel noise, positional inputs and aliasing. StyleGAN3: band-limited signals, sinc upsampling, nonlinearities wrapped in 2× up/down, Fourier features, no noise."],
  ["Distortion–editability trade-off", "Codes far from W (per-layer, unconstrained) reconstruct real photos better but edit worse. e4e stays near W; PTI inverts into W and fine-tunes the generator around that pivot."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "sg5q_map", type: "single", diff: 1,
    stem: "<p>In StyleGAN, where does the latent z enter the generator?</p>",
    options: [
      ["As the 4 × 4 input of the synthesis network, through a dense layer.", "That is the traditional design StyleGAN replaced; its synthesis network starts from a learned constant."],
      ["Only through the mapping network: f(z) = w, and w enters every layer as a style via a learned affine transform.", "Correct. The synthesis network never sees z directly."],
      ["As the per-pixel noise images.", "The noise is a separate random input for stochastic detail, not z."],
      ["Concatenated to every feature map.", "No: styles rescale channels; nothing is concatenated."]
    ], correct: [1],
    explain: "<p>An 8-layer MLP maps z to w; 18 affine transforms turn w into 18 styles; the synthesis network starts from a learned 4 × 4 × 512 constant.</p>" },
  { id: "sg5q_wplus", type: "numeric", diff: 1,
    stem: "<p>A 1024 × 1024 StyleGAN has 18 style inputs and w ∈ ℝ<sup>512</sup>. How many numbers does a code in W+ (one w per style input) contain?</p>",
    answer: 9216, tol: 0, unit: "numbers",
    mistakes: { "512": "That is a code in W, one w shared by all layers.", "18": "That is the number of style inputs, not the number of values.", "1024": "That is the resolution." },
    explain: "<p>18 × 512 = 9,216. W+ gives each layer its own w, which reconstructs real photos better and edits worse.</p>" },
  { id: "sg5q_fine", type: "single", diff: 1,
    stem: "<p>You copy the styles of layers 8–17 (64 × 64 to 1024 × 1024) from face B into face A. What changes, according to the StyleGAN paper?</p>",
    options: [
      ["Pose and face shape.", "Those come from the coarse styles, 4² to 8²."],
      ["Mainly the colour scheme and microstructure.", "Correct. Fine styles act at high resolution after the layout is fixed."],
      ["Whether the eyes are open.", "A middle-style attribute (16² to 32²)."],
      ["Nothing visible: fine layers only add noise.", "Noise is a separate input; fine styles visibly change colours and texture."]
    ], correct: [1],
    explain: "<p>Figure 3 of the paper: coarse styles bring pose, hair style, face shape and glasses; middle styles smaller features and eyes; fine styles colour and microstructure.</p>" },
  { id: "sg5q_adain", type: "numeric", diff: 2,
    stem: "<p>One channel of a feature map has the values (1, 3, 5, 7) over its four positions. AdaIN with style y<sub>s</sub> = 2, y<sub>b</sub> = 1 (population standard deviation) is applied. What is the output at the position whose input is 7? Give three decimals.</p>",
    answer: 3.683, tol: 0.005, unit: "",
    mistakes: { "7": "That is 2·(7 − 4)/1 + 1: you forgot to divide by the standard deviation √5.", "1.342": "That is the normalized value before the style is applied.", "15": "That is 2·7 + 1: the style applied without normalizing first." },
    explain: "<p>μ = 4, σ = √5 ≈ 2.236, normalized value (7 − 4)/2.236 = 1.342, output 2·1.342 + 1 = 3.683. The output channel has mean 1 and standard deviation 2 whatever the input statistics were.</p>" },
  { id: "sg5q_demod", type: "numeric", diff: 2,
    stem: "<p>A modulated 1 × 1 convolution has, for output j, weights w = (0.6, 0.8) on two input channels and styles s = (3, 1). After modulation and demodulation (ε ignored), what is the weight on input channel 1? Three decimals.</p>",
    answer: 0.914, tol: 0.002, unit: "",
    mistakes: { "1.8": "That is the modulated weight 3·0.6 before demodulation.", "0.6": "That ignores the style.", "0.75": "That is 3/(3+1): demodulation divides by the root of the sum of squares, √3.88, not by the sum of styles." },
    explain: "<p>w′ = (1.8, 0.8), √(1.8² + 0.8²) = √3.88 ≈ 1.970, so w″ = (0.914, 0.406). The weights have unit norm again, so unit-variance independent inputs give a unit-variance output; the style changed the mix between channels, not the scale.</p>" },
  { id: "sg5q_drop", type: "multi", diff: 2,
    stem: "<p>Which statements about StyleGAN's droplet artifacts are true? Select all.</p>",
    options: [
      ["They appear in the intermediate feature maps around 64 × 64 and get stronger at higher resolutions.", "True, as the StyleGAN2 paper reports."],
      ["The generator creates a strong localized spike that dominates the normalization statistics.", "True: that is the paper's explanation."],
      ["They were caused by the per-pixel noise inputs.", "False: removing the normalization step, not the noise, removed them."],
      ["Weight demodulation removes them because its divisor depends only on the weights and styles.", "True: no data value can change the factor."],
      ["They raised FFHQ FID from 2.84 to 4.40.", "False: demodulation alone moved FID only from 4.40 to 4.39; FID barely registers droplets."]
    ], correct: [0, 1, 3],
    explain: "<p>Instance normalization divides by the map's own standard deviation, so a spike controls the scale of everything else. Demodulation normalizes by expected statistics instead.</p>" },
  { id: "sg5q_pl", type: "single", diff: 2,
    stem: "<p>StyleGAN2's path length regularizer penalizes (‖J<sub>w</sub><sup>⊤</sup>y‖ − a)² for Gaussian image-space directions y. Which Jacobian minimizes it?</p>",
    options: [
      ["J<sub>w</sub> = 0 everywhere.", "Then the image does not depend on w at all, and ‖Jᵀy‖ = 0 ≠ a once a is the running average of a working generator."],
      ["A Jacobian orthogonal up to one global scale, the same at every w.", "Correct. Equal singular values minimize the spread of ‖Jᵀy‖ (Cauchy–Schwarz), and a single scale everywhere matches the running mean a."],
      ["A Jacobian with one large singular value and the rest zero.", "That has the largest spread for a given expected squared length (M4's example: variance 0.727 against 0.429)."],
      ["Any Jacobian: the penalty only acts on the discriminator.", "It is a generator regularizer, computed lazily every 8 minibatches."]
    ], correct: [1],
    explain: "<p>E(ℓ − a)² = Var(ℓ) + (Eℓ − a)². The first term wants equal singular values, the second the same scale at every w: a fixed-size step in W gives a fixed-size change in the image.</p>" },
  { id: "sg5q_psi", type: "numeric", diff: 1,
    stem: "<p>Truncation in W with ψ = 0.6 toward the mean. By what factor does the expected squared distance of a sample to w̄ change?</p>",
    answer: 0.36, tol: 0.005, unit: "×",
    mistakes: { "0.6": "That is the factor on the distance itself; the squared distance (and the variance) scales by ψ².", "0.4": "That is 1 − ψ, the share of the deviation removed." },
    explain: "<p>w′ − w̄ = ψ(w − w̄), so ‖w′ − w̄‖² = ψ²‖w − w̄‖², and the covariance becomes ψ²Σ. 0.6² = 0.36.</p>" },
  { id: "sg5q_multi", type: "single", diff: 3,
    stem: "<p>A StyleGAN trained on photos of 20 very different product categories gives poor, oddly similar samples when you truncate toward the global mean w̄ with ψ = 0.6. What is the most likely explanation and fix?</p>",
    options: [
      ["ψ is too high; use ψ = 0.2.", "Stronger truncation pulls samples even closer to the same point: worse diversity, and no better if that point is between categories."],
      ["The global mean lies between the categories, so samples are dragged across low-density space toward one rendering; truncate toward per-category means or k-means cluster centres of W instead.", "Correct. This is why StyleGAN-XL uses class-wise means and Mokady et al. cluster W with k-means for multi-modal truncation."],
      ["Truncation only works in Z; switch to BigGAN's resampling.", "StyleGAN truncates in W on purpose, and the toy shows Z truncation does not fix the multimodal problem either."],
      ["The mapping network is too deep; remove it.", "Removing it would make W = Z and the space more entangled; the problem is the choice of centre."]
    ], correct: [1],
    explain: "<p>Interpolating toward one centre only helps if the path to it stays in high-density territory. In the lesson's toy ring the global mean renders outside every mode in all 5 seeds, and per-mode truncation raises good samples to 81.5–99.8% at ψ = 0.5.</p>" },
  { id: "sg5q_adacode", type: "code", diff: 2,
    stem: "<p>A teammate adds augmentation to a small-data GAN. What is wrong?</p><pre><code>real_aug = augment(real, p)          # random flips, 90° rotations, colour\nd_real   = D(real_aug)\nd_fake   = D(G(z))                   # generated images, not augmented\nloss_D   = softplus(-d_real) + softplus(d_fake)\nloss_G   = softplus(-D(G(z)))</code></pre>",
    options: [
      ["Nothing: augmenting the real images is the standard cure for overfitting.", "In a classifier yes; in a GAN, augmenting only the reals teaches G to produce augmented-looking images (it leaks)."],
      ["The fakes must pass through the same augmentation before D, in both the D and G losses; otherwise the augmentation leaks into the generated distribution.", "Correct. ADA augments everything D sees, and keeps p below about 0.8."],
      ["The softplus losses should be replaced by WGAN-GP.", "The loss is not the problem; this is the non-saturating loss with logits."],
      ["p should be 1 so every image is augmented.", "At p = 1 even correct augmentation of both leaks: the operator is no longer invertible (M5)."]
    ], correct: [1],
    explain: "<p>D compares augmented reals with raw fakes, so G wins by imitating augmented reals: rotated faces, shifted colours. Apply augment(·, p) to G(z) as well, in both losses, with p controlled by r<sub>t</sub>.</p>" },
  { id: "sg5q_cond", type: "numeric", diff: 3,
    stem: "<p>An augmentation chosen uniformly from a finite group (including the identity) is applied with probability p = 0.75. What is the condition number of the resulting operator on distributions?</p>",
    answer: 4, tol: 0.01, unit: "",
    mistakes: { "1.333": "That is 1/p; the smallest eigenvalue is 1 − p, not p.", "0.25": "That is the smallest eigenvalue, 1 − p; the condition number is its reciprocal over the largest (1).", "Infinity": "Only p = 1 makes it singular." },
    explain: "<p>A<sub>p</sub> = (1 − p)I + pU with U a projection: eigenvalues 1 and 1 − p = 0.25, condition number 1/0.25 = 4. Differences between the generator and the data shrink up to 4× before D sees them.</p>" },
  { id: "sg5q_order", type: "order", diff: 1,
    stem: "<p>Put these in the order they appeared.</p>",
    items: ["Progressive growing of GANs", "StyleGAN: mapping network and AdaIN styles", "StyleGAN2: weight demodulation", "StyleGAN2-ADA: adaptive discriminator augmentation", "StyleGAN3: alias-free generator"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>October 2017, December 2018, December 2019, June 2020, June 2021 (arXiv submission dates).</p>" },
  { id: "sg5q_stick", type: "multi", diff: 3,
    stem: "<p>Which of these did the StyleGAN3 authors identify as sources of the positional information behind texture sticking? Select all.</p>",
    options: [
      ["Image borders.", "True: padding tells the network where the edge is."],
      ["Per-pixel noise inputs.", "True: they are fixed in pixel coordinates; StyleGAN3 removed them."],
      ["Aliasing from imperfect upsampling and pointwise nonlinearities.", "True: grid-locked after-images and folded high frequencies."],
      ["The mapping network.", "False: it acts on w, which has no spatial position."],
      ["Positional encodings such as the learned constant input.", "True: StyleGAN3 replaced the constant with Fourier features."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>The fix treats feature maps as band-limited continuous signals: a cropped margin, no noise inputs, Fourier features, sinc upsampling and nonlinearities wrapped in 2× up- and downsampling.</p>" },
  { id: "sg5q_inv", type: "single", diff: 3,
    stem: "<p>You must edit the age of real customer portraits and keep identity exactly, offline, with a few minutes per person available. Which inversion approach fits best?</p>",
    options: [
      ["Optimize a W+ code with a perceptual loss and edit it.", "Best reconstruction but codes far from W edit poorly: identity and realism degrade along the age direction."],
      ["Run an e4e encoder and edit its output.", "One pass and edits well, but loses some identity detail; fine for real time, not for exact identity."],
      ["Invert into W, then fine-tune the generator around that pivot (pivotal tuning), and edit the W code.", "Correct. The code stays in the editable region and the tuned generator restores identity; a few minutes per identity on one GPU."],
      ["Retrain StyleGAN on the customer's photos.", "Far too costly, and one person's photos are not a distribution to train on."]
    ], correct: [2],
    explain: "<p>The distortion–editability trade-off: W+ and unconstrained codes reconstruct better and edit worse; W edits best. PTI keeps W and moves the generator instead (450 + 350 iterations, under 3 minutes on an RTX 2080 in its paper).</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "sg5oe_droplet", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "StyleGAN images show droplet-shaped artifacts. Explain their cause and why StyleGAN2's weight demodulation removes them. What does demodulation give up?",
    model: "<p>StyleGAN applies AdaIN after each convolution: every feature map is normalized by its own mean and standard deviation over positions, then scaled by the style. That deliberately removes the magnitudes of features, but those magnitudes carry information. The generator found a loophole: a strong, localized spike dominates the map's statistics, so the normalization divides everything else by a number the spike controls. By choosing the spike's height the generator sets the scale of the rest of the map, smuggling magnitude past the normalization. The spike grows into the droplet; the authors found it in feature maps from about 64 × 64 up, and removing normalization removed it.</p><p>StyleGAN2 moves the style into the weights (w′ = s<sub>i</sub>w) and divides each output's weights by √Σw′², the output standard deviation expected for independent unit-variance inputs. The divisor depends only on weights and styles, so no activation can change it. The trade-off: it is a statistical normalization. With correlated inputs the output variance is only approximately 1, and nothing re-centres the data (they found the mean unnecessary). FID barely moved (4.40 → 4.39) because Inception features hardly register droplets; the evidence for the fix was the feature maps, the images and a lower path length.</p>",
    must: ["Instance normalization divides by the map's own statistics", "A localized spike controls the divisor and lets the generator rescale the rest", "Demodulation divides by an expected std computed from weights and styles only"],
    nice: ["Gives the formulas w′ = s w, w″ = w′/√(Σw′² + ε) and the i.i.d. assumption"],
    senior: ["Notes FID barely changed and argues for judging a fix by the failure it targets"],
    flags: ["Blames the noise inputs or progressive growing", "Says demodulation normalizes the activations of each image"],
    follow: ["Why can the mean be dropped?", "How does this relate to Weight Standardization?", "What would you measure to show the droplets are gone?"] },
  { id: "sg5oe_pl", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive why StyleGAN2's path length regularizer E_{w,y}(‖J_wᵀy‖ − a)², with y ~ N(0, I) in image space and a a running mean, is minimized by a Jacobian that is orthogonal up to a global scale.",
    model: "<p>Take the SVD of J (M × L) with singular values σ<sub>l</sub>. For y ~ N(0, I<sub>M</sub>), Jᵀy is Gaussian with covariance JᵀJ, so in its eigenbasis ‖Jᵀy‖² = Σσ<sub>l</sub>²g<sub>l</sub>² with independent standard normal g<sub>l</sub>. Then E‖Jᵀy‖² = Σσ<sub>l</sub>² = ‖J‖<sub>F</sub>² and Var‖Jᵀy‖² = 2Σσ<sub>l</sub>⁴. With ℓ = ‖Jᵀy‖, the penalty is E(ℓ − a)² = Var(ℓ) + (Eℓ − a)². The second term asks every w to have the same expected length, since a is one number for the whole space. The first term is the spread over random y. For a fixed total S = Σσ<sub>l</sub>², Cauchy–Schwarz gives Σσ<sub>l</sub>⁴ ≥ S²/L, with equality iff all σ<sub>l</sub> are equal, so the spread is smallest when J scales every direction of W by the same factor: orthogonal up to scale. In high dimension ℓ concentrates at √S and the statement becomes exact in the limit. Example with L = 2, S = 2: equal singular values give Var ℓ ≈ 0.429, singular values (√2, 0) give ≈ 0.727. The effect: a fixed step in W changes the image by a fixed amount in every direction and everywhere, which lowered PPL (158.0 → 122.5) and made the generator easier to invert.</p>",
    must: ["E‖Jᵀy‖² = ‖J‖_F², Var‖Jᵀy‖² = 2Σσ⁴", "Decomposition into variance plus level term", "Equal singular values minimize Σσ⁴ at fixed Σσ² (Cauchy–Schwarz)"],
    nice: ["Computes the L = 2 example or notes concentration in high dimension"],
    senior: ["Connects to PPL, inversion and lazy computation via a vector–Jacobian product"],
    flags: ["Claims the regularizer forces J = I", "Confuses Jᵀy with Jy"],
    follow: ["Why is a vector–Jacobian product cheap?", "Why might this help inversion?", "What happens to the regularizer at higher resolution?"] },
  { id: "sg5oe_choose", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A video-call product wants a stylized avatar that follows the user's head pose and expression in real time on a single consumer GPU, for one domain (faces). Compare a StyleGAN-family approach with a diffusion approach.",
    model: "<p>StyleGAN family: one network pass per frame (tens of milliseconds; StyleGAN-XL's own table gives 0.07 V100-seconds at 256²), a compact W with known editing directions, encoders such as pSp or e4e for one-pass inversion of each frame, and StyleGAN3's alias-free layers so texture moves with the face instead of sticking to the screen. Weaknesses: one domain only, encoders lose some identity, and rare looks (unusual accessories) reconstruct poorly; ADA or fine-tuning from FFHQ helps with a small stylized dataset. Diffusion: better coverage and text control, easy restyling, but tens of denoising passes per frame unless distilled to one to four steps, and frame-to-frame consistency needs extra work (lesson 13.12). Decision: for a real-time, single-domain avatar, start with a StyleGAN3 or distilled one-step generator, measure latency and temporal stability (EQ-T, flicker), and evaluate identity preservation with a face-recognition model and human ratings; keep diffusion for offline restyling or as a teacher for distillation.</p>",
    must: ["One pass against many denoising steps; real-time budget", "Inversion with an encoder for each frame", "Texture sticking and StyleGAN3 for video"],
    nice: ["Mentions distillation of diffusion to few steps as the alternative"],
    senior: ["Defines measurable gates: latency, temporal stability, identity similarity, human ratings"],
    flags: ["Picks diffusion without addressing per-frame cost", "Ignores temporal consistency"],
    follow: ["How would you measure flicker?", "How would you keep identity exact?", "What if the product must support any art style from a text prompt?"] },
  { id: "sg5oe_debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You train StyleGAN2 on 3,000 images of a rare animal. FID improves for a while, then rises. You add random 90° rotations and colour jitter to the real images, and now about a quarter of the samples are upside down and colours drift. What is going on, and what do you do?",
    model: "<p>Two problems. First, the rising FID with a small dataset is discriminator overfitting: D memorizes the 3,000 images, its outputs on reals and fakes drift apart, and its gradients stop helping G. Check r<sub>t</sub> = E[sign D(real)] or validation-set outputs: they confirm it. Second, the fix leaked: augmenting only the reals tells G that rotated, recoloured images are real, so G produces them. The cure is ADA: apply the same augmentation to everything D sees (reals and fakes, in both D's and G's losses), with probability p controlled by r<sub>t</sub> against a target of 0.6, step 256/500k images per update, and keep p below about 0.8, where leaks become possible. For orientation-sensitive data, prefer non-geometric augmentations or check outputs for rotations. Also try fine-tuning from a related pretrained generator, freeze some discriminator layers, and track FID with several seeds and a held-out set.</p>",
    must: ["Diagnoses discriminator overfitting on small data", "Explains the leak from augmenting only reals", "Augment reals and fakes with probability p < 1, adaptively"],
    nice: ["Names r_t, target 0.6 and the 0.8 safety range"],
    senior: ["Adds transfer learning and checks generated samples for leaked transformations"],
    flags: ["Simply adds more augmentation to real images", "Sets p = 1 to maximize augmentation"],
    follow: ["Why is augmentation with p < 1 invertible?", "How would you estimate overfitting without a validation set?", "Would you use rotations for medical slides?"] },
  { id: "sg5oe_paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss 'A Style-Based Generator Architecture for GANs' (StyleGAN, 2018). What did it claim, how did it measure its claims, and what did the follow-up papers show was wrong or incomplete?",
    model: "<p>Claims: a mapping network to an intermediate W, styles injected by AdaIN in every layer, a learned constant input and per-pixel noise give scale-specific control and a less entangled latent space, with better image quality. Evidence: table 1's ablation on FFHQ (FID 8.04 → 4.40, though 8.04 → 5.25 came from tuning the baseline), style mixing figures, and two new disentanglement measures, perceptual path length and linear separability (10.78 in Z against 3.61 in W). The paper was careful that disentanglement cannot be guaranteed without supervision and that FIDs were computed without truncation. Follow-ups: StyleGAN2 showed AdaIN caused droplet artifacts and replaced it with weight demodulation; showed progressive growing caused phase artifacts; turned low PPL from a metric into a regularizer. ADA showed the design still overfit small data. StyleGAN3 showed details stuck to pixel coordinates because of positional references and aliasing. StyleGAN-XL showed it failed on ImageNet without new training tricks. Its lasting contributions: the intermediate latent space and per-layer conditioning (adaptive normalization later conditions diffusion transformers on the timestep), and W as an editing space.</p>",
    must: ["Mapping network and W, AdaIN styles, constant input, noise", "PPL and separability as evidence", "Droplets and demodulation in StyleGAN2"],
    nice: ["Notes how much of the FID gain was tuning", "Mentions progressive growing's phase artifacts or texture sticking"],
    senior: ["Traces the legacy to adaptive normalization in diffusion transformers and to latent editing"],
    flags: ["Claims StyleGAN proved disentanglement", "Quotes FID gains without the ablation context"],
    follow: ["Is linear separability a good disentanglement metric?", "Why compute FID without truncation?", "Which StyleGAN idea survives in diffusion models?"] }
];

Course.lesson({
  id: "m13-l05",
  setup() {
    Mix.init(); Tr.init(); Dm.init(); Ada.init();
    Course.onTheme(() => { Mix.render(); Tr.render(); Dm.render(); Ada.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
