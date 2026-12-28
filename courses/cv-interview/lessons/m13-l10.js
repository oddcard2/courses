/* Lesson 13.10 · Control and personalization */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const grp = (v) => Math.round(v).toLocaleString("en-US");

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

/* ================= Computations (module 13) ================= */
/* The block between CP10CORE-BEGIN and CP10CORE-END is the exact code that produced the lesson's measured numbers in Node. */
/* CP10CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7, 13.3, 13.6 and 13.8) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ---------- Widget 1: zero convolutions (a 1D toy of ControlNet's wiring) ----------
   Signals have C = 3 channels and length L = 24. The frozen base block is F(x) = relu(conv3(x; Wf) + bf).
   The control branch: u = x + Z1(c) (a 1x1 convolution from the 1-channel condition c to C channels),
   h = relu(conv3(u; Wc) + bc) with Wc, bc a trainable copy of Wf, bf, and the output y = F(x) + Z2(h)
   (Z2: a 1x1 convolution C -> C). Target: y* = F(x) + T(c), where T writes a bump of height 0.8 in channel 0
   and -0.5 in channel 1 around every edge of c (a 3-tap blur of c).
   init "zero": Z1 and Z2 start at 0 (ControlNet); "gauss": both start N(0, 0.5^2), like an ordinary layer.
   Training: full batch of N = 16 pairs, Adam (lr 0.02, betas 0.9, 0.999), loss = mean squared error. */
const ZC_C = 3, ZC_L = 24, ZC_N = 16;
function zcData(seed) {
  const g = gauss(rngU(seed)), u = rngU(seed + 101);
  const Wf = new Float64Array(ZC_C * ZC_C * 3), bf = new Float64Array(ZC_C);
  for (let i = 0; i < Wf.length; i++) Wf[i] = 0.6 * g();
  for (let i = 0; i < ZC_C; i++) bf[i] = 0.1 * g();
  const X = [], Cs = [];
  for (let n = 0; n < ZC_N; n++) {
    const x = new Float64Array(ZC_C * ZC_L), c = new Float64Array(ZC_L);
    for (let k = 0; k < ZC_C; k++) { const f = 0.5 + 1.5 * u(), ph = 2 * Math.PI * u(), a = 0.5 + 0.5 * u(); for (let i = 0; i < ZC_L; i++) x[k * ZC_L + i] = a * Math.sin(f * i * 2 * Math.PI / ZC_L + ph); }
    const ne = 1 + Math.floor(3 * u());
    for (let e = 0; e < ne; e++) c[2 + Math.floor(u() * (ZC_L - 4))] = 1;
    X.push(x); Cs.push(c);
  }
  return { Wf, bf, X, Cs };
}
/* conv3 with zero padding: out[k][i] = b[k] + sum_j sum_d W[(k*C + j)*3 + d] * in[j][i + d - 1] */
function zcConv(W, b, inp, out) {
  for (let k = 0; k < ZC_C; k++) for (let i = 0; i < ZC_L; i++) {
    let s = b[k];
    for (let j = 0; j < ZC_C; j++) for (let d = 0; d < 3; d++) { const ii = i + d - 1; if (ii >= 0 && ii < ZC_L) s += W[(k * ZC_C + j) * 3 + d] * inp[j * ZC_L + ii]; }
    out[k * ZC_L + i] = s;
  }
}
function zcTarget(c, k, i) { const v = 0.25 * (c[i - 1] || 0) + 0.5 * c[i] + 0.25 * (c[i + 1] || 0); return k === 0 ? 0.8 * v * 2 : (k === 1 ? -0.5 * v * 2 : 0); }
/* one forward and backward pass over the batch; returns loss and fills gradients */
function zcPass(D, P, G, keep) {
  const C = ZC_C, L = ZC_L;
  for (const k in G) G[k].fill(0);
  let loss = 0; const out = [];
  const base = new Float64Array(C * L), u = new Float64Array(C * L), pre = new Float64Array(C * L), h = new Float64Array(C * L);
  for (let n = 0; n < ZC_N; n++) {
    const x = D.X[n], c = D.Cs[n];
    zcConv(D.Wf, D.bf, x, base); for (let i = 0; i < C * L; i++) base[i] = Math.max(0, base[i]);
    for (let k = 0; k < C; k++) for (let i = 0; i < L; i++) u[k * L + i] = x[k * L + i] + P.w1[k] * c[i] + P.b1[k];
    zcConv(P.Wc, P.bc, u, pre); for (let i = 0; i < C * L; i++) h[i] = Math.max(0, pre[i]);
    const y = new Float64Array(C * L), gy = new Float64Array(C * L);
    for (let k = 0; k < C; k++) for (let i = 0; i < L; i++) {
      let z = P.b2[k]; for (let j = 0; j < C; j++) z += P.W2[k * C + j] * h[j * L + i];
      y[k * L + i] = base[k * L + i] + z;
      const d = y[k * L + i] - (base[k * L + i] + zcTarget(c, k, i));
      loss += d * d; gy[k * L + i] = 2 * d / (ZC_N * C * L);
    }
    if (keep && n < 3) out.push({ base: Float64Array.from(base), y, tgt: Float64Array.from({ length: C * L }, (_, q) => base[q] + zcTarget(c, Math.floor(q / L), q % L)), c: Float64Array.from(c) });
    /* backward: Z2 */
    const gh = new Float64Array(C * L);
    for (let k = 0; k < C; k++) for (let i = 0; i < L; i++) {
      const g = gy[k * L + i]; G.b2[k] += g;
      for (let j = 0; j < C; j++) { G.W2[k * C + j] += g * h[j * L + i]; gh[j * L + i] += P.W2[k * C + j] * g; }
    }
    /* relu and the copied conv */
    const gp = new Float64Array(C * L); for (let i = 0; i < C * L; i++) gp[i] = pre[i] > 0 ? gh[i] : 0;
    const gu = new Float64Array(C * L);
    for (let k = 0; k < C; k++) for (let i = 0; i < L; i++) {
      const g = gp[k * L + i]; if (g === 0) continue; G.bc[k] += g;
      for (let j = 0; j < C; j++) for (let d = 0; d < 3; d++) { const ii = i + d - 1; if (ii >= 0 && ii < L) { G.Wc[(k * C + j) * 3 + d] += g * u[j * L + ii]; gu[j * L + ii] += P.Wc[(k * C + j) * 3 + d] * g; } }
    }
    /* Z1 */
    for (let k = 0; k < C; k++) for (let i = 0; i < L; i++) { G.w1[k] += gu[k * L + i] * c[i]; G.b1[k] += gu[k * L + i]; }
  }
  return { loss: loss / (ZC_N * C * L), out };
}
const zcNorm = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0));
/* train for `steps` Adam steps; record loss, gradient norms per group and the first examples' outputs at every step */
function zcTrain(o) {
  o = Object.assign({ init: "zero", steps: 150, lr: 0.02, seed: 7 }, o);
  const D = zcData(o.seed), g = gauss(rngU(o.seed + 7));
  const s0 = o.init === "zero" ? 0 : 0.5;
  const P = { w1: new Float64Array(ZC_C), b1: new Float64Array(ZC_C), Wc: Float64Array.from(D.Wf), bc: Float64Array.from(D.bf), W2: new Float64Array(ZC_C * ZC_C), b2: new Float64Array(ZC_C) };
  if (s0 > 0) { for (const k of ["w1", "b1", "W2", "b2"]) for (let i = 0; i < P[k].length; i++) P[k][i] = s0 * g(); }
  const G = {}, M = {}, V = {}; for (const k in P) { G[k] = new Float64Array(P[k].length); M[k] = new Float64Array(P[k].length); V[k] = new Float64Array(P[k].length); }
  const hist = [];
  for (let t = 0; t <= o.steps; t++) {
    const r = zcPass(D, P, G, true);
    let dev = 0, nb = 0; for (const e of r.out) for (let i = 0; i < e.y.length; i++) { dev += Math.abs(e.y[i] - e.base[i]); nb++; }
    hist.push({ loss: r.loss, dev: dev / nb, gZ2: Math.hypot(zcNorm(G.W2), zcNorm(G.b2)), gCopy: Math.hypot(zcNorm(G.Wc), zcNorm(G.bc)), gZ1: Math.hypot(zcNorm(G.w1), zcNorm(G.b1)), nW2: zcNorm(P.W2), out: r.out });
    if (t === o.steps) break;
    const b1 = 0.9, b2 = 0.999, bc1 = 1 - Math.pow(b1, t + 1), bc2 = 1 - Math.pow(b2, t + 1);
    for (const k in P) for (let i = 0; i < P[k].length; i++) {
      M[k][i] = b1 * M[k][i] + (1 - b1) * G[k][i]; V[k][i] = b2 * V[k][i] + (1 - b2) * G[k][i] * G[k][i];
      P[k][i] -= o.lr * (M[k][i] / bc1) / (Math.sqrt(V[k][i] / bc2) + 1e-8);
    }
  }
  return hist;
}

/* ---------- Widget 2: LoRA size calculator ----------
   Every LoRA'd matrix d_in -> d_out adds r (d_in + d_out) parameters. Shapes from the published configs:
   SD 1.5 U-Net (diffusers config: block_out_channels 320, 640, 1280; one transformer block per attention module;
   cross_attention_dim 768; 2 attention modules per down level, 3 per up level, 1 in the middle).
   SDXL U-Net (transformer_layers_per_block 1, 2, 10 at 320/640/1280, but the 320 level has no attention;
   cross_attention_dim 2048). FLUX.1 transformer (19 double-stream and 38 single-stream blocks, width 3072). */
function cp10Mats(preset) {
  const M = [];   /* [group, d_in, d_out, count] ; groups: "xkv" (cross-attention K, V), "attn" (other attention projections), "ff" */
  if (preset === "sd15" || preset === "sdxl") {
    const ctx = preset === "sd15" ? 768 : 2048;
    const levels = preset === "sd15" ? [[320, 5], [640, 5], [1280, 6]] : [[640, 2 * 2 + 2 * 3], [1280, 10 * 2 + 10 * 3 + 10]];
    for (const [C, n] of levels) {
      M.push(["attn", C, C, 4 * n]);          /* self-attention q, k, v, out */
      M.push(["attn", C, C, 2 * n]);          /* cross-attention q and out */
      M.push(["xkv", ctx, C, 2 * n]);         /* cross-attention k and v read the text tokens */
      M.push(["ff", C, 8 * C, n]);            /* GEGLU: C -> 2 x 4C */
      M.push(["ff", 4 * C, C, n]);
    }
  } else {
    const D = 3072, H = 4 * D;
    M.push(["attn", D, D, 8 * 19]);           /* double blocks: q, k, v, out for image and for text tokens */
    M.push(["attn", D, D, 3 * 38]);           /* single blocks: q, k, v */
    M.push(["ff", D, H, 2 * 19]); M.push(["ff", H, D, 2 * 19]);   /* image and text feed-forward */
    M.push(["ff", D, H, 38]); M.push(["ff", D + H, D, 38]);         /* single blocks: proj_mlp, proj_out */
  }
  return M;
}
const CP10_FULL = { sd15: 860e6, sdxl: 2.6e9, flux: 12e9 };   /* model cards and reports: 860M U-Net, 2.6B U-Net, 12B transformer */
function cp10Lora(o) {
  const M = cp10Mats(o.preset), want = o.target === "xkv" ? ["xkv"] : (o.target === "attn" ? ["xkv", "attn"] : ["xkv", "attn", "ff"]);
  let lora = 0, dense = 0, nm = 0;
  for (const [g, a, b, n] of M) if (want.includes(g)) { lora += n * o.r * (a + b); dense += n * a * b; nm += n; }
  const bytes = o.bytes || 2;
  return { lora, dense, nm, mb: lora * bytes / 1e6, denseMB: dense * bytes / 1e6, full: CP10_FULL[o.preset], fullMB: CP10_FULL[o.preset] * bytes / 1e6, pct: lora / CP10_FULL[o.preset] };
}

/* ---------- Widget 3: prior preservation on the module's ring (a seeded simulation) ----------
   The model's output distribution for a prompt embedding e is a mixture over the 8 ring modes (radius 2, sd 0.1)
   with weights softmax(W e); W (8 x 2) starts at zero, so both prompts begin uniform (the class distribution).
   Class prompt "a dog": e_c = (1, 0). Subject prompt "a [V] dog": e_s = (rho, sqrt(1 - rho^2)), rho = 0.8
   (they share the class word). Subject data: 4 photos, all in mode 1. Each step: subject loss = -log pi_1(e_s);
   prior loss = mean over 4 class samples drawn from the frozen model (seeded) of -log pi_k(e_c); total = subject + lambda * prior;
   plain gradient descent, lr 0.5. Measures as in the module: 2,000 samples per prompt, histogram, TV, modes covered. */
const TOY_R = 0.3;
const CP10_C = (function () { const c = []; for (let k = 0; k < 8; k++) c.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]); return c; })();
function cp10Soft(W, e) { const l = []; let mx = -Infinity; for (let k = 0; k < 8; k++) { l[k] = W[2 * k] * e[0] + W[2 * k + 1] * e[1]; if (l[k] > mx) mx = l[k]; } let Z = 0; for (let k = 0; k < 8; k++) { l[k] = Math.exp(l[k] - mx); Z += l[k]; } return l.map(v => v / Z); }
function cp10Prior(o) {
  o = Object.assign({ lambda: 1, steps: 200, rho: 0.8, lr: 0.5, seed: 1, batch: 4 }, o);
  const ec = [1, 0], es = [o.rho, Math.sqrt(1 - o.rho * o.rho)], W = new Float64Array(16), u = rngU(o.seed * 31 + 5), trace = [];
  const rec = () => { const ps = cp10Soft(W, es), pc = cp10Soft(W, ec); trace.push({ subj: ps[0], cls0: pc[0], tvc: 0.5 * pc.reduce((s, p) => s + Math.abs(p - 0.125), 0), pc, ps }); };
  rec();
  for (let t = 0; t < o.steps; t++) {
    const G = new Float64Array(16);
    const ps = cp10Soft(W, es);
    for (let k = 0; k < 8; k++) { const d = ps[k] - (k === 0 ? 1 : 0); G[2 * k] += d * es[0]; G[2 * k + 1] += d * es[1]; }
    if (o.lambda > 0) {
      const pc = cp10Soft(W, ec);
      for (let b = 0; b < o.batch; b++) { const kk = Math.floor(8 * u()); for (let k = 0; k < 8; k++) { const d = (pc[k] - (k === kk ? 1 : 0)) * o.lambda / o.batch; G[2 * k] += d * ec[0]; G[2 * k + 1] += d * ec[1]; } }
    }
    for (let i = 0; i < 16; i++) W[i] -= o.lr * G[i];
    rec();
  }
  return trace;
}
/* draw n samples from a mixture over the ring modes with weights p (sd 0.1), seeded */
function cp10Sample(p, n, seed) {
  const u = rngU(seed), g = gauss(rngU(seed + 77)), pts = new Float64Array(2 * n), cum = []; let s = 0; for (const v of p) { s += v; cum.push(s); }
  for (let i = 0; i < n; i++) { const r = u() * s; let k = 0; while (k < 7 && r > cum[k]) k++; pts[2 * i] = CP10_C[k][0] + 0.1 * g(); pts[2 * i + 1] = CP10_C[k][1] + 0.1 * g(); }
  return pts;
}
/* the module's per-mode frequency histogram (same definition as 13.3's gn3ModeHist and 13.8's ld8ModeHist) */
function cp10ModeHist(pts, centres) {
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

/* ---------- Widget 4: preference tuning against a reward model with a blind spot (a seeded simulation) ----------
   An image is reduced to two features: a = how well it follows the prompt, s = colour saturation. The pretrained
   model (the reference) samples x = (a, s) ~ N(0, I). The tuned policy is N(m, I) (only the mean is learned).
   Reward model: r(x) = a + s (it learned "more saturated is better" from data where saturation never got extreme).
   Held-out human score: h(x) = a + s - s^2 / 2 (people like saturation up to s = 1, then less).
   Training: REINFORCE with a mean baseline on 32 seeded samples per step, plus a KL penalty beta * KL(N(m, I) || N(0, I)) = beta |m|^2 / 2:
   m <- m + eta (g_hat - beta m), eta = 0.05. The human score is the exact expectation E h = m_a + m_s - (m_s^2 + 1) / 2. */
function cp10Pref(o) {
  o = Object.assign({ beta: 0, steps: 200, eta: 0.05, batch: 32, seed: 1 }, o);
  const g = gauss(rngU(o.seed * 131 + 3)), m = [0, 0], tr = [];
  const rec = () => tr.push({ m: m.slice(), r: m[0] + m[1], h: m[0] + m[1] - (m[1] * m[1] + 1) / 2, kl: (m[0] * m[0] + m[1] * m[1]) / 2 });
  rec();
  for (let t = 0; t < o.steps; t++) {
    const xs = [], rs = []; let rb = 0;
    for (let b = 0; b < o.batch; b++) { const x = [m[0] + g(), m[1] + g()]; xs.push(x); const r = x[0] + x[1]; rs.push(r); rb += r; }
    rb /= o.batch; const gh = [0, 0];
    for (let b = 0; b < o.batch; b++) { gh[0] += (rs[b] - rb) * (xs[b][0] - m[0]) / o.batch; gh[1] += (rs[b] - rb) * (xs[b][1] - m[1]) / o.batch; }
    m[0] += o.eta * (gh[0] - o.beta * m[0]); m[1] += o.eta * (gh[1] - o.beta * m[1]);
    rec();
  }
  return tr;
}
/* human score and reward of a checkpoint whose update is scaled by lam (LoRA scaling, as DRaFT uses) */
function cp10Scaled(m, lam) { const a = lam * m[0], s = lam * m[1]; return { r: a + s, h: a + s - (s * s + 1) / 2, kl: (a * a + s * s) / 2 }; }
/* CP10CORE-END */

/* ================= drawing helpers ================= */
/* a line chart in an SVG (viewBox 0 0 380 H): xs on the x axis, series [{ ys, color, label, dash }],
   linear or log y axis, a dashed marker at index cur */
function cp10Lines(svg, xs, series, o) {
  svg.innerHTML = "";
  const ink = css("--ink"), line = css("--line"), H = o.h || 200, x0 = 46, x1 = 366, y0 = 30, y1 = H - 40, n = xs.length;
  const tf = o.log ? (v) => Math.log10(v) : (v) => v, lo = tf(o.ymin), hi = tf(o.ymax);
  const X = (i) => x0 + (xs[i] - xs[0]) / (xs[n - 1] - xs[0]) * (x1 - x0);
  const Y = (v) => { const t = Math.max(lo, Math.min(hi, tf(Math.max(v, o.log ? 1e-12 : -Infinity)))); return y1 - (t - lo) / (hi - lo) * (y1 - y0); };
  o.yticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": v === 0 ? 1 : 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, o.yfmt(v)); });
  o.xticks.forEach(v => { const i = xs.indexOf(v); if (i >= 0) txt(svg, { x: X(i), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, String(v)); });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 30, "text-anchor": "middle", class: "rs-n" }, o.xname);
  if (o.cur != null) svgEl("line", { x1: X(o.cur), y1: y0 - 4, x2: X(o.cur), y2: y1, stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
  let lx = x0;
  series.forEach(s => {
    let d = ""; s.ys.forEach((v, i) => { if (v == null || !isFinite(v)) return; d += (d ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); });
    if (d) svgEl("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-dasharray": s.dash || "" }, svg);
    if (o.cur != null && isFinite(s.ys[o.cur])) svgEl("circle", { cx: X(o.cur), cy: Y(s.ys[o.cur]), r: 3.5, fill: s.color }, svg);
    svgEl("line", { x1: lx, y1: 12, x2: lx + 14, y2: 12, stroke: s.color, "stroke-width": 2, "stroke-dasharray": s.dash || "" }, svg);
    txt(svg, { x: lx + 18, y: 16, class: "rs-n" }, s.label); lx += 28 + 6 * s.label.length;
  });
}

/* the module's histogram look (as 13.3, 13.6 and 13.8): accent bars, dashed target, an "outside" bin */
function cp10DrawHist(svg, h, label) {
  svg.innerHTML = "";
  const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
  const K = h.share.length, tgt = 1 / K;
  const x0 = 40, x1 = 300, y0 = 32, y1 = 168, ox0 = 320, ox1 = 356;
  let top = Math.max(2 * tgt, ...h.share); top = Math.ceil(top * 10) / 10;
  const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
  txt(svg, { x: 4, y: 14, class: "rs-t" }, label + " · TV distance to the target " + h.tv.toFixed(3));
  [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(100 * v) + "%"); });
  const w = (x1 - x0) / K;
  h.share.forEach((s, k) => {
    const x = x0 + k * w;
    svgEl("rect", { x: x + w * 0.15, y: Y(s), width: w * 0.7, height: y1 - Y(s), fill: acc }, svg);
    svgEl("rect", { x: x + w * 0.08, y: Y(tgt), width: w * 0.84, height: y1 - Y(tgt), fill: "none", stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(k + 1));
  });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 30, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target 12.5%)");
  [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); });
  svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
  svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 30, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 1));
}

/* scatter of ring samples on a square canvas (-3.2..3.2); modes as dashed circles, the subject's mode in --hot */
function cp10Scatter(cv, pts) {
  const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
  const W = cv.width, S = W / 6.4, X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
  ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(-3.2), Y(0)); ctx.lineTo(X(3.2), Y(0)); ctx.moveTo(X(0), Y(-3.2)); ctx.lineTo(X(0), Y(3.2)); ctx.stroke();
  const cA = rgbOf("--accent"), cH = rgbOf("--hot"), cI = rgbOf("--ink");
  ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
  CP10_C.forEach((c, k) => { ctx.strokeStyle = rgba(k === 0 ? cH : cI, k === 0 ? 0.95 : 0.5); ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); });
  ctx.setLineDash([]);
  ctx.fillStyle = rgba(cA, 0.55);
  for (let i = 0; i < pts.length / 2; i++) ctx.fillRect(X(pts[2 * i]) - 1.5, Y(pts[2 * i + 1]) - 1.5, 3, 3);
  ctx.fillStyle = rgba(cI, 0.9); ctx.font = "13px sans-serif";
  CP10_C.forEach((c, k) => ctx.fillText(String(k + 1), X(c[0] * 1.27) - 4, Y(c[1] * 1.27) + 5));
}

/* ================= Widget 1: zero-convolution explorer ================= */
const ZeroConv = (function () {
  let init = 0, step = 0, ex = 0; const cache = {};
  const hist = (k) => cache[k] || (cache[k] = zcTrain({ init: k === 0 ? "zero" : "gauss", steps: 150 }));
  function render() {
    const H = hist(init), Hz = hist(0), Hg = hist(1), e = H[step].out[ex];
    const ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), mut = css("--muted"), line = css("--line");
    /* signal plot: channel 0 */
    const svg = $("#cp10ZSig"); svg.innerHTML = "";
    const x0 = 40, x1 = 366, y0 = 30, y1 = 160, L = ZC_L;
    let lo = Infinity, hi = -Infinity; for (const a of [e.base, e.tgt, e.y]) for (let i = 0; i < L; i++) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
    lo = Math.min(lo, 0); hi = Math.max(hi, 1); const pad = 0.1 * (hi - lo); lo -= pad; hi += pad;
    const X = (i) => x0 + i / (L - 1) * (x1 - x0), Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    for (let i = 0; i < L; i++) if (e.c[i] > 0) svgEl("rect", { x: X(i) - 4, y: y0, width: 8, height: y1 - y0, fill: css("--hot-soft") || line }, svg);
    svgEl("line", { x1: x0, y1: Y(0), x2: x1, y2: Y(0), stroke: line, "stroke-width": 1 }, svg);
    [[e.base, mut, "6 3", "frozen base F(x)"], [e.tgt, ink, "2 3", "target"], [e.y, acc, "", "base + branch"]].forEach(([a, col, dash, lab], j) => {
      let d = ""; for (let i = 0; i < L; i++) d += (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(a[i]).toFixed(1);
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": j === 2 ? 2.5 : 1.8, "stroke-dasharray": dash }, svg);
      const lx = x0 + j * 112; svgEl("line", { x1: lx, y1: 12, x2: lx + 14, y2: 12, stroke: col, "stroke-width": 2, "stroke-dasharray": dash }, svg);
      txt(svg, { x: lx + 18, y: 16, class: "rs-n" }, lab);
    });
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 18, "text-anchor": "middle", class: "rs-n" }, "position (shaded: an edge in the condition c) · channel 0");
    [lo + pad, hi - pad].forEach(v => txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(1)));
    /* loss curves */
    const xs = Hz.map((_, i) => i);
    cp10Lines($("#cp10ZLoss"), xs, [
      { ys: Hz.map(h => h.loss), color: acc, label: "zero init" },
      { ys: Hg.map(h => h.loss), color: hot, label: "Gaussian init", dash: "5 3" }
    ], { log: true, ymin: 1e-4, ymax: 3, yticks: [1e-4, 1e-3, 1e-2, 1e-1, 1], yfmt: (v) => String(v), xticks: [0, 50, 100, 150], xname: "training step (loss on a log scale)", cur: step });
    const h = H[step], g = (v) => v === 0 ? "0" : (v < 0.01 ? v.toExponential(1) : v.toFixed(3));
    $("#cp10ZRes").innerHTML = resHTML([
      ["Loss at step " + step, h.loss < 0.01 ? h.loss.toFixed(4) : h.loss.toFixed(3), "the frozen base alone: " + Hz[0].loss.toFixed(4)],
      ["Output minus base", h.dev.toFixed(4), "mean |y − F(x)| over 3 examples; 0 means the base is untouched"],
      ["Gradient norms", "Z₂ " + g(h.gZ2), "copy " + g(h.gCopy) + " · Z₁ " + g(h.gZ1)],
      ["‖W₂‖ (output zero conv)", h.nW2.toFixed(3), init === 0 ? "starts at exactly 0" : "starts random"]
    ]);
  }
  function init_() {
    segInit("cp10ZInit", init, (v) => { init = v; render(); });
    segInit("cp10ZEx", ex, (v) => { ex = v; render(); });
    $("#cp10ZStep").addEventListener("input", (ev) => { step = +ev.target.value; $("#cp10ZStepo").textContent = String(step); render(); });
    render();
  }
  return { init: init_, render };
})();

/* ================= Widget 2: LoRA size calculator ================= */
const LoraCalc = (function () {
  let model = 0, tgt = 1, r = 4, bytes = 0, two = false;
  const MODELS = ["sd15", "sdxl", "flux"], NAMES = ["SD 1.5 U-Net", "SDXL U-Net", "FLUX.1 transformer"], TGTS = ["xkv", "attn", "ff"];
  const mbs = (v) => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 1 : 2) + " GB" : (v >= 10 ? v.toFixed(1) : v.toFixed(2)) + " MB";
  function render() {
    const btn = document.querySelector('#cp10LTgt button[data-v="0"]');
    if (btn) btn.disabled = model === 2;
    if (model === 2 && tgt === 0) { tgt = 1; setT(1); }
    const o = cp10Lora({ preset: MODELS[model], target: TGTS[tgt], r, bytes: bytes ? 4 : 2 }), k = two ? 2 : 1;
    $("#cp10LRes").innerHTML = resHTML([
      ["LoRA parameters", grp(k * o.lora), o.nm + " matrices × r(d_in + d_out)" + (two ? ", two adapters" : "")],
      ["File size", mbs(k * o.mb), (bytes ? "32-bit" : "16-bit") + " · " + (100 * k * o.pct).toFixed(3) + "% of the " + NAMES[model]],
      ["Full-rank update of the same matrices", grp(o.dense), mbs(o.denseMB) + (tgt === 0 && model === 0 ? " (Custom Diffusion trains these)" : "")],
      ["Whole model, as a fine-tuned copy", mbs(o.fullMB), grp(o.full) + " parameters"],
      two ? ["Two LoRAs merged", "rank ≤ " + (2 * r), "added into W₀: no inference cost, but the two scales can no longer be changed apart"] : ["Inference cost", "none if merged", "unmerged: " + grp(o.lora) + " extra multiply-adds per token position across the adapted matrices"]
    ]);
    /* log bar chart */
    const svg = $("#cp10LBar"); svg.innerHTML = "";
    const rows = [["LoRA" + (two ? " × 2" : ""), k * o.mb, css("--accent")], ["full-rank update", o.denseMB, css("--muted")], ["whole model", o.fullMB, css("--hot")]];
    const x0 = 120, x1 = 300, lo = -1, hi = 5, X = (v) => x0 + (Math.log10(Math.max(v, 0.1)) - lo) / (hi - lo) * (x1 - x0);
    rows.forEach((row, i) => {
      const y = 14 + i * 34;
      txt(svg, { x: x0 - 6, y: y + 15, "text-anchor": "end", class: "rs-n" }, row[0]);
      svgEl("rect", { x: x0, y, width: Math.max(1, X(row[1]) - x0), height: 22, fill: row[2] }, svg);
      txt(svg, { x: X(row[1]) + 4, y: y + 15, class: "rs-n" }, mbs(row[1]));
    });
    [0.1, 10, 1000, 100000].forEach(v => { svgEl("line", { x1: X(v), y1: 112, x2: X(v), y2: 117, stroke: css("--line"), "stroke-width": 1 }, svg); txt(svg, { x: X(v), y: 130, "text-anchor": "middle", class: "rs-n" }, v >= 1000 ? (v / 1000) + " GB" : v + " MB"); });
    txt(svg, { x: (x0 + x1) / 2, y: 146, "text-anchor": "middle", class: "rs-n" }, "size, log scale");
  }
  let setT = () => {};
  function init() {
    segInit("cp10LModel", model, (v) => { model = v; render(); });
    setT = segInit("cp10LTgt", tgt, (v) => { tgt = v; render(); });
    segInit("cp10LB", bytes, (v) => { bytes = v; render(); });
    $("#cp10LR").value = String(r);
    $("#cp10LR").addEventListener("change", (ev) => { r = +ev.target.value; render(); });
    $("#cp10LTwo").addEventListener("change", (ev) => { two = ev.target.checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 3: prior preservation ================= */
const Prior = (function () {
  let lam = 0, rho = 1, step = 200; const LAMS = [0, 0.5, 1, 2], RHOS = [0.5, 0.8, 0.95], cache = {};
  const trace = () => { const k = lam + "_" + rho; return cache[k] || (cache[k] = cp10Prior({ lambda: LAMS[lam], rho: RHOS[rho], steps: 300, lr: 0.25, batch: 8, seed: 1 })); };
  function render() {
    const t = trace()[step];
    const ps = cp10Sample(t.ps, 2000, 11), pc = cp10Sample(t.pc, 2000, 12);
    const hs = cp10ModeHist(ps, CP10_C), hc = cp10ModeHist(pc, CP10_C);
    cp10Scatter($("#cp10PCvS"), ps); cp10Scatter($("#cp10PCvC"), pc);
    cp10DrawHist($("#cp10PHist"), hc, "\"a dog\" after " + step + " steps");
    $("#cp10PRes").innerHTML = resHTML([
      ["Subject fit", pct(hs.share[0]), "of \"a [V] dog\" samples in the subject's mode (exact weight " + pct(t.subj) + ")"],
      ["Class drift", pct(hc.share[0]), "of \"a dog\" samples in the subject's mode (target 12.5%)"],
      ["Class TV distance", hc.tv.toFixed(3), "to the uniform target, outside bin included"],
      ["Class modes covered", hc.modes + " of 8", "share of good samples " + pct(hc.good)]
    ]);
  }
  function init() {
    segInit("cp10PLam", lam, (v) => { lam = v; render(); });
    segInit("cp10PRho", rho, (v) => { rho = v; render(); });
    $("#cp10PStep").addEventListener("input", (ev) => { step = +ev.target.value; $("#cp10PStepo").textContent = String(step); render(); });
    render();
  }
  return { init, render };
})();

/* ================= Widget 4: preference tuning drift ================= */
const Pref = (function () {
  let beta = 0, step = 200, scale = 1; const BETAS = [0, 0.25, 0.5, 1], cache = {};
  const trace = () => cache[beta] || (cache[beta] = cp10Pref({ beta: BETAS[beta], steps: 200, seed: 1 }));
  function render() {
    const tr = trace(), xs = tr.map((_, i) => i);
    let bi = 0; tr.forEach((t, i) => { if (t.h > tr[bi].h) bi = i; });
    cp10Lines($("#cp10RChart"), xs, [
      { ys: tr.map(t => t.r), color: css("--hot"), label: "reward model", dash: "5 3" },
      { ys: tr.map(t => t.h), color: css("--accent"), label: "held-out human score" }
    ], { h: 220, ymin: -10, ymax: 20, yticks: [-10, -5, 0, 5, 10, 15, 20], yfmt: (v) => String(v), xticks: [0, 50, 100, 150, 200], xname: "training step (values below −10 are drawn at −10)", cur: step });
    const s = cp10Scaled(tr[step].m, scale), f2 = (v) => v.toFixed(2);
    $("#cp10RRes").innerHTML = resHTML([
      ["Reward-model score", f2(s.r), "checkpoint " + step + (scale < 1 ? ", update × " + scale.toFixed(2) : "")],
      ["Held-out human score", f2(s.h), "started at −0.50; the best possible is 1.50"],
      ["KL to the pretrained model", f2(s.kl), "mean (a, s) = (" + f2(scale * tr[step].m[0]) + ", " + f2(scale * tr[step].m[1]) + ")"],
      ["Best checkpoint by human score", "step " + bi, "human " + f2(tr[bi].h) + ", reward " + f2(tr[bi].r)]
    ]);
  }
  function init() {
    segInit("cp10RBeta", beta, (v) => { beta = v; render(); });
    $("#cp10RStep").addEventListener("input", (ev) => { step = +ev.target.value; $("#cp10RStepo").textContent = String(step); render(); });
    $("#cp10RScale").addEventListener("input", (ev) => { scale = +ev.target.value; $("#cp10RScaleo").textContent = scale.toFixed(2); render(); });
    render();
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["ControlNet in one line", "Freeze the U-Net; train a copy of its 12 encoder blocks and middle block on (condition, image) pairs; feed the condition in and add the copy's outputs to the 12 skips and the middle block through 1 × 1 convolutions initialized at zero. At step 0 the model is exactly the base."],
  ["Why zero convolutions still learn", "y = Wh + b: ∂L/∂W = g hᵀ depends on the input h, not on W. The output zero conv moves on step 1; ∂L/∂h = Wᵀg = 0, so the copy and the input zero conv start on step 2. Gaussian init instead adds random features at step 0 (ablation: ≈ ControlNet-lite)."],
  ["ControlNet training facts", "50% empty prompts so the map carries semantics; sudden convergence, usually < 10k steps; +23% memory, +34% time per iteration on an A100; depth model: 200k samples, one RTX 3090 Ti, 5 days vs SD 2 depth's 12M+ images."],
  ["T2I-Adapter vs ControlNet", "T2I-Adapter: separate ~77M-parameter network, features added to the encoder at 4 scales, no timestep → runs once per image. ControlNet: encoder copy reading x_t and t → runs every step, adapts over the trajectory. Both: frozen base, stackable, a strength per condition."],
  ["IP-Adapter's decoupled cross-attention", "Z = softmax(QKᵀ/√d)V + λ·softmax(QK′ᵀ/√d)V′; only W′k, W′v (init from Wk, Wv) and a projection to 4 tokens are trained (~22M). λ = 0 is the original model. Appending tokens instead would make text and image compete in one softmax."],
  ["InstantID", "Identity embedding from a face recognition model (antelopev2), used as an IP-Adapter-style image prompt and as the cross-attention input of IdentityNet, a ControlNet on 5 facial keypoints. SDXL, one photo, no fine-tuning."],
  ["In-context editing (FLUX.1 Kontext)", "Context image tokens appended to the target's sequence; 3D RoPE positions (0, h, w) for the target, (i, h, w) for context image i. One flow-matching model for generation, local and global edits, character reference. Report: drift over successive edits, artifacts after ~6 edits."],
  ["Textual Inversion vs DreamBooth vs Custom Diffusion", "TI: one new word embedding (768 numbers in SD), model frozen; gist not exact shape. DreamBooth: all weights, rare token + class noun, prior preservation, ~1,000 steps, ~3 GB checkpoint. Custom Diffusion: cross-attention K, V + modifier token, ~75 MB, 200 real regularization images."],
  ["Prior preservation", "L = ‖x̂θ(x_t, \"a [V] dog\") − x‖² + λ‖x̂θ(x′_t, \"a dog\") − x_pr‖², x_pr from the frozen model, λ = 1. = Monte Carlo KL(old ‖ new) for the class prompt: zero gradient at θ₀. Table 3: PRES 0.664 → 0.493, DIV 0.371 → 0.391, DINO 0.712 → 0.684."],
  ["LoRA in a denoiser", "r(d_in + d_out) per matrix. SD 1.5: 128 attention projections, rank 4 → 797,184 params, 3.19 MB fp32. SDXL attention r16 → 46 MB fp16. FLUX.1 attention + FF r16 → 65M, 131 MB fp16. Merged: free at inference; separate: scalable."],
  ["Merging LoRAs", "W₀ + s₁ΔW₁ + s₂ΔW₂: adapter 2 adds s₂B₂A₂x on adapter 1's inputs; small if x ⟂ rows of A₂ (random: r/d_in), large for shared prompt tokens. ZipLoRA: per-column coefficients, push columns orthogonal, ≤ 100 steps, LoRAs frozen."],
  ["Preference tuning and reward hacking", "ReFL: reward through one late step. DRaFT: through the chain, K = 1 best; LoRA scaling fixes hacking. DDPO: denoising as an MDP, policy gradient. Diffusion-DPO: DPO with the ELBO, ε-errors vs a reference, β 2,000–5,000; SDXL preferred 70%. KL optimum: π_ref·exp(r/β)."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "cp10q_zero", type: "single", diff: 1,
    stem: "<p>What does ControlNet's zero convolution guarantee at the very first training step?</p>",
    options: [
      ["That the control branch never changes the base model's output.", "Only at initialization: after the first update the output zero convolution has non-zero weights and the branch changes the output."],
      ["That the combined model's output equals the pretrained model's output, because the branch adds exactly zero.", "Correct. Both zero convolutions output zero, so y_c = y and no random features reach the frozen decoder."],
      ["That every weight in the branch receives a zero gradient, so training starts slowly.", "Only the copy and the input zero convolution get zero gradient on step 1; the output zero convolution's gradient g hᵀ is non-zero."],
      ["That the trainable copy is initialized at zero.", "The copy is initialized with the pretrained encoder's weights; only the 1 × 1 convolutions start at zero."]
    ], correct: [1],
    explain: "<p>A zero convolution is a 1 × 1 convolution with weight and bias at zero. Its output is zero, so the controlled model starts as the base model; its weight gradient is the upstream gradient times its non-zero input, so it learns from the first step.</p>" },
  { id: "cp10q_grad", type: "code", diff: 3,
    stem: "<p>A control branch is wired as below and trained with plain SGD. Which parameters have a non-zero gradient on the first step?</p><pre><code>u = x + z1(c)          # z1: 1x1 conv, weight and bias = 0\nh = relu(copy(u))      # copy: pretrained weights, trainable\ny = base(x) + z2(h)    # z2: 1x1 conv, weight and bias = 0\nloss = mse(y, target)  # target != base(x)</code></pre>",
    options: [
      ["None: everything downstream of a zero weight has zero gradient.", "The gradient of z2's own weight is (∂L/∂y)·hᵀ, which does not involve z2's weight; h is non-zero."],
      ["Only z2's weight and bias.", "Correct. ∂L/∂h = W₂ᵀ(∂L/∂y) = 0, so copy and z1 get nothing on step 1; z2's weight gets g hᵀ ≠ 0 and its bias g ≠ 0."],
      ["z2 and copy, but not z1.", "copy's gradient passes through h, whose gradient W₂ᵀg is zero while W₂ = 0."],
      ["All of z1, copy and z2.", "That is true from step 2 on, once W₂ ≠ 0; on step 1 only z2 moves."]
    ], correct: [1],
    explain: "<p>M1: the weight gradient of y = Wh + b is g hᵀ and the input gradient is Wᵀg. With W = 0 the first is non-zero and the second is zero. The widget shows gradient norms 0.134 for z2 and exactly 0 for the copy and z1 at step 0.</p>" },
  { id: "cp10q_t2i", type: "single", diff: 2,
    stem: "<p>Why can T2I-Adapter compute its features once per generated image, while ControlNet's branch runs at every sampling step?</p>",
    options: [
      ["T2I-Adapter is smaller, so it fits in memory once.", "Size is not the reason; a small network that read x_t would also need re-running."],
      ["T2I-Adapter's features depend only on the condition map, not on the noisy latent or the timestep; ControlNet's copy reads both.", "Correct. Inputs that do not change between steps give features that do not change."],
      ["ControlNet is applied to the decoder, which changes every step.", "ControlNet copies the encoder; it runs every step because it reads x_t and t."],
      ["T2I-Adapter is only used with one-step distilled models.", "It was trained and used with ordinary multi-step Stable Diffusion sampling."]
    ], correct: [1],
    explain: "<p>Mou et al. kept the timestep out of the adapter so that its features could be reused at every step, and changed the training distribution of timesteps instead. ControlNet's branch adapts its residual to x_t and t, at the cost of an encoder-sized pass per step.</p>" },
  { id: "cp10q_ipa", type: "multi", diff: 2,
    stem: "<p>Which statements about IP-Adapter are correct? Select all that apply.</p>",
    options: [
      ["Image features enter through a second cross-attention with its own key and value projections, added to the text cross-attention's output.", "Correct: Z = Attn(Q, K, V) + λ·Attn(Q, K′, V′)."],
      ["The new key and value projections are initialized from the text ones, Wk and Wv.", "Correct: the paper initializes W′k, W′v from Wk, Wv to speed up training."],
      ["A new query projection is trained for the image attention.", "The image attention uses the same query as the text attention."],
      ["With λ = 0 the model is exactly the original text-to-image model.", "Correct: the image term vanishes and the text term was never changed."],
      ["It fine-tunes the whole U-Net, about 860 million parameters.", "It trains about 22 million parameters; the 860M-parameter model it beats on CLIP-I is a fine-tuned image-variation model."]
    ], correct: [0, 1, 3],
    explain: "<p>Decoupled cross-attention leaves the text path untouched and adds a scaled image path (M2). Trained on about 10 million pairs, the 22M-parameter adapter scored CLIP-I 0.828 on COCO, above fully fine-tuned image-variation models.</p>" },
  { id: "cp10q_cat", type: "numeric", diff: 2,
    stem: "<p>For one latent position, the exponentiated attention scores of the 77 text tokens sum to S<sub>T</sub> = 6 and those of 4 appended image tokens to S<sub>I</sub> = 2. If the image tokens are appended to the text in one softmax, what total weight does the text get at this position?</p>",
    answer: 0.75, tol: 0.005, unit: "",
    mistakes: { "1": "That is the decoupled case, where the text attention normalizes over its own tokens only.", "0.25": "That is the image tokens' share, S_I/(S_T + S_I).", "3": "That is S_T/S_I, a ratio, not a weight in [0, 1]." },
    explain: "<p>a = S<sub>T</sub>/(S<sub>T</sub> + S<sub>I</sub>) = 6/8 = 0.75: appending cuts the text's contribution by a quarter here. With decoupled cross-attention the text keeps weight 1 and the image term is added with λ (M2).</p>" },
  { id: "cp10q_ti", type: "single", diff: 1,
    stem: "<p>What does Textual Inversion optimize?</p>",
    options: [
      ["All weights of the denoiser, with a rare-token prompt.", "That is DreamBooth."],
      ["The key and value projections of the cross-attention layers.", "That is Custom Diffusion."],
      ["A single new embedding vector for a pseudo-word, with the text encoder and the denoiser frozen.", "Correct. In Stable Diffusion that vector has 768 numbers."],
      ["A LoRA on the text encoder.", "No weights of the text encoder change; only the new token's embedding is learned."]
    ], correct: [2],
    explain: "<p>Gal et al. learn one vector v* with the ordinary denoising loss on prompts like \"a photo of S*\". More vectors improved reconstruction but hurt editability, and a single word captures the gist more than the exact shape.</p>" },
  { id: "cp10q_order", type: "order", diff: 1,
    stem: "<p>Put the steps of DreamBooth with prior preservation in order.</p>",
    items: [
      "Collect 3 to 5 photos of the subject and pick a rare-token identifier and the class noun",
      "Generate about 1,000 class images with the frozen model from \"a [class noun]\"",
      "Fine-tune on \"a [V] [class noun]\" with the subject photos plus λ times the denoising loss on the class images",
      "Sample with prompts that place \"a [V] [class noun]\" in new contexts, and check class prompts for drift"
    ],
    start: [2, 0, 3, 1],
    explain: "<p>The class images must come from the model before it is fine-tuned: they define what \"a dog\" should keep producing. Checking class prompts afterwards catches language drift.</p>" },
  { id: "cp10q_prior", type: "single", diff: 2,
    stem: "<p>After DreamBooth fine-tuning without prior preservation, \"a dog\" mostly produces the user's dog. What is the best explanation?</p>",
    options: [
      ["The rare token was too rare, so the model ignored it.", "If the model ignored the identifier, the subject prompt would fail, not the class prompt."],
      ["The subject prompt and the class prompt share most of their embedding, so updates that teach \"a [V] dog\" also move \"a dog\"; nothing in the loss holds the class in place.", "Correct: language drift. Prior preservation adds a loss on the frozen model's own class samples."],
      ["The learning rate was too low.", "A low learning rate slows all change; it does not explain the class collapsing onto the subject."],
      ["The autoencoder was fine-tuned by mistake.", "DreamBooth leaves the autoencoder alone; the drift happens in the denoiser's shared weights."]
    ], correct: [1],
    explain: "<p>The widget's ring shows it: with no prior and overlap 0.8, after 200 steps 93.5% of \"a dog\" samples fall in the subject's mode (TV 0.824); with λ = 1 it is 20.4% (TV 0.100).</p>" },
  { id: "cp10q_cd", type: "single", diff: 2,
    stem: "<p>Why does Custom Diffusion fine-tune only the cross-attention key and value projections?</p>",
    options: [
      ["They are the largest layers of the U-Net.", "Cross-attention layers are about 5% of the parameters."],
      ["Text enters the denoiser only through them, and they changed the most when the whole model was fine-tuned on a new concept.", "Correct. Updating them binds the new token to the concept with about 75 MB per concept."],
      ["They are the only layers LoRA can be applied to.", "LoRA can be applied to any linear layer."],
      ["Self-attention layers are frozen in all diffusion models.", "They are trainable in the base model; Custom Diffusion chooses not to update them."]
    ], correct: [1],
    explain: "<p>Kumari et al. measured the rate of change of weights during full fine-tuning and found cross-attention changed most. Their per-concept update of K and V is about 75 MB, against about 3 GB for a DreamBooth checkpoint; by the widget's arithmetic it is 19.2 M parameters in SD 1.5.</p>" },
  { id: "cp10q_lora", type: "numeric", diff: 1,
    stem: "<p>A LoRA of rank 8 adapts one 1,280 × 1,280 projection. How many parameters does it add?</p>",
    answer: 20480, tol: 0.5, unit: "parameters",
    mistakes: { "10240": "That is r × 1,280, only one of the two factors.", "1638400": "That is the full matrix, 1,280².", "163840": "That is r × 1,280 × 16; LoRA's count is r(d_in + d_out)." },
    explain: "<p>r(d<sub>in</sub> + d<sub>out</sub>) = 8 × (1,280 + 1,280) = 20,480, against 1,638,400 for the full matrix: 1.25%.</p>" },
  { id: "cp10q_size", type: "numeric", diff: 1,
    stem: "<p>SD 1.5's 128 attention projections have Σ(d<sub>in</sub> + d<sub>out</sub>) = 199,296. What is the file size in MB (10⁶ bytes) of a rank-16 LoRA on all of them, stored in 16-bit floats?</p>",
    answer: 6.38, tol: 0.03, unit: "MB",
    mistakes: { "12.75": "That is 32-bit storage (4 bytes per parameter).", "3.19": "That is rank 4 in 32-bit, or rank 8 in 16-bit.", "1.59": "That is rank 4 in 16-bit." },
    explain: "<p>16 × 199,296 = 3,188,736 parameters × 2 bytes = 6.38 MB, about 0.37% of the 860M-parameter U-Net.</p>" },
  { id: "cp10q_merge", type: "single", diff: 3,
    stem: "<p>A subject LoRA and a style LoRA, each fine on its own, give distorted results when both are added at scale 1. Which explanation is most accurate?</p>",
    options: [
      ["LoRA updates cannot be added because their ranks differ.", "Updates of any ranks add; the sum has rank at most r₁ + r₂."],
      ["Each update acts on every input: on the inputs one adapter was trained for, the other adds s₂B₂A₂x, which is large when both read the same token directions or write aligned output columns.", "Correct. ZipLoRA measures the output overlap as the cosine similarity of columns and learns per-column merge coefficients."],
      ["Merging always doubles the learning rate, so both overshoot.", "Merging happens after training; there is no learning rate involved."],
      ["The base weights W₀ are overwritten by the first LoRA.", "W₀ is unchanged; the updates are added to it."]
    ], correct: [1],
    explain: "<p>M4: the interference term vanishes only if x is orthogonal to the rows of A₂. Random inputs put about r/d<sub>in</sub> of their squared length there (0.52% at d<sub>in</sub> = 768, r = 4); prompts that share words do not.</p>" },
  { id: "cp10q_hack", type: "multi", diff: 3,
    stem: "<p>Which are reported cases of reward hacking or reported mitigations in diffusion preference tuning? Select all that apply.</p>",
    options: [
      ["DDPO's prompt-alignment reward led the model to write number-like text instead of drawing the requested number of animals.", "Correct: a typographic attack on the vision–language reward."],
      ["DRaFT found that scaling down the learned LoRA weights worked best against reward overfitting.", "Correct; early stopping and KL regularization were also tried."],
      ["Diffusion-DPO needs a separately trained reward model, which it then maximizes with policy gradients.", "Diffusion-DPO trains directly on preference pairs; the reward model is implicit."],
      ["A KL penalty to the reference model bounds how far the tuned model can tilt toward the reward.", "Correct: the optimum is π_ref·exp(r/β)."],
      ["A reward that keeps rising during training proves the images are getting better.", "That is exactly what reward hacking breaks: in the widget the reward rises to 19.1 while the human score falls to −28.5."]
    ], correct: [0, 1, 3],
    explain: "<p>Any learned reward has blind spots that optimization finds. Early stopping on held-out human ratings, a KL budget and scaling the update are the standard defences; the widget shows all three.</p>" },
  { id: "cp10q_dpo", type: "single", diff: 3,
    stem: "<p>DPO's loss needs log π<sub>θ</sub>(x) for the preferred and rejected samples. How does Diffusion-DPO handle the fact that a diffusion model's likelihood is intractable?</p>",
    options: [
      ["It estimates the likelihood exactly with the probability-flow ODE for every pair.", "That would be possible but expensive; the paper does not do it."],
      ["It defines the objective over whole denoising chains, samples chains from the forward process, and uses the ELBO, so the log-ratio becomes a difference of noise-prediction errors of the model and the reference.", "Correct: eq. 14 compares ‖ε − ε_θ‖² with ‖ε − ε_ref‖² for winner and loser."],
      ["It trains a reward model first and backpropagates it through the sampler.", "That is DRaFT or ReFL; DPO avoids a reward model."],
      ["It replaces the likelihood by CLIP score.", "No: CLIP score is not a likelihood, and the method uses the model's own denoising errors."]
    ], correct: [1],
    explain: "<p>M5: KL-regularized reward maximization → closed-form optimum → Bradley–Terry → DPO; then chains, the forward process in place of the intractable reverse posterior, Jensen's inequality, and Gaussian KLs that become ε-errors. β (2,000–5,000) sets how far the model may move from the reference.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "cp10oe_zero", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain why ControlNet joins its trainable copy to the frozen model through zero-initialized convolutions. Why is the base model protected at the start, why does training not get stuck, and what would go wrong with ordinary initialization?",
    model: "<p><b>Wiring.</b> ControlNet copies the U-Net's encoder (12 blocks and the middle block) with its pretrained weights, feeds the condition in through a 1 × 1 convolution, and adds the copy's outputs to the frozen U-Net's skips through more 1 × 1 convolutions. All of these start with weight and bias at zero.</p><p><b>Protection.</b> A zero convolution outputs zero, so at step 0 the combined model is exactly the pretrained one: same loss, same samples, no random features reaching the frozen decoder.</p><p><b>Not stuck.</b> For y = Wh + b the weight gradient is g hᵀ: it depends on the input h (the copy's output, non-zero), not on W. So the output zero convolution moves on step 1. The gradient to h is Wᵀg = 0 at step 1, so the copy and the input zero convolution start on step 2. Only a weight whose input is also zero would be stuck, which is why LoRA initializes only B at zero.</p><p><b>Ordinary init.</b> Gaussian 1 × 1 convolutions add random residuals to every skip from step 0, which degrades samples and sends large early gradients into the copy, disturbing the pretrained features it was supposed to reuse. The paper's ablation with Gaussian-initialized convolutions fell to about the level of a lightweight branch without the copy. In the lesson's toy, zero init starts at the base's loss (0.035) and reaches 0.0002 in 150 steps, Gaussian init starts at 1.67 and is still at 0.028.</p>",
    must: ["Zero output → combined model equals the base at step 0", "Weight gradient = upstream gradient × input, non-zero", "Copy and input zero conv start learning one step later", "What random init would break"],
    nice: ["The paper's ablation result", "The same idea in LoRA's B = 0 and zero-initialized input channels"],
    senior: ["Notes when zero init does get stuck (zero weight with zero input) and why only one of LoRA's factors starts at zero"],
    flags: ["Says the zero weights never receive gradients", "Says the branch's output stays zero throughout training"],
    follow: ["What happens with Adam on the first step?", "Why copy the encoder and not the decoder?", "How would you add a second condition?"] },
  { id: "cp10oe_cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A design team wants to generate marketing images that keep (a) a given layout sketch, (b) the look of a reference photo, and (c) one specific product across hundreds of prompts. Compare ControlNet, T2I-Adapter, IP-Adapter and a DreamBooth-style LoRA for these needs.",
    model: "<p><b>(a) Layout.</b> ControlNet on scribbles or edges: an encoder copy that reads x<sub>t</sub> and t every step, strong adherence, adds an encoder pass per step. T2I-Adapter: a 77M-parameter network run once per image, cheaper, a little less adaptive. Both keep the base frozen and expose a strength.</p><p><b>(b) Look of a photo.</b> IP-Adapter: a CLIP image embedding projected to 4 tokens and read by a decoupled cross-attention (22M parameters), λ dials its weight without weakening the text. No training per reference, works with ControlNet.</p><p><b>(c) One product everywhere.</b> Encoder-based methods keep only what the embedding represents; for exact product identity a per-product fine-tune is stronger: DreamBooth with a rare token and class noun, as a LoRA (a few MB to ~100 MB) with prior preservation to avoid drift of the class. Even then subject similarity stays below real photos (DINO 0.668 vs 0.774 for DreamBooth on SD), so logos and labels are pasted back from real photos.</p><p><b>Combination.</b> Product LoRA + ControlNet for layout + IP-Adapter for mood, each with its own scale; check for interference, and evaluate per need: layout adherence (edge or depth re-extraction), product similarity (DINO), prompt alignment.</p>",
    must: ["Matches each need to a method with the reason", "Per-step vs per-image cost of ControlNet vs T2I-Adapter", "Decoupled cross-attention for image prompts", "Per-subject fine-tune with prior preservation for identity"],
    nice: ["Sizes and parameter counts", "Combining with scales"],
    senior: ["Protects exact product details outside the generator and defines a measurement per requirement"],
    flags: ["Uses full fine-tuning for every need", "Assumes an image prompt preserves exact product identity"],
    follow: ["How do you check that the layout was followed?", "What breaks when the product LoRA and a style LoRA are both loaded?", "Which of these would you move to a transformer base like FLUX.1?"] },
  { id: "cp10oe_dpo", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the Diffusion-DPO loss starting from KL-regularized reward maximization. Show where the closed-form optimum comes from, why the partition function cancels, and what approximations are needed for a diffusion model.",
    model: "<p><b>Optimum.</b> max<sub>π</sub> E<sub>π</sub>[r] − β KL(π ‖ π<sub>ref</sub>) is solved by π* = π<sub>ref</sub> exp(r/β)/Z(c) (Gibbs variational principle). Inverting: r = β log π*/π<sub>ref</sub> + β log Z(c).</p><p><b>Preferences.</b> Bradley–Terry: p(x<sup>w</sup> ≻ x<sup>l</sup>) = σ(r(x<sup>w</sup>) − r(x<sup>l</sup>)). The β log Z(c) terms are the same for both samples of a prompt and cancel. Parametrize π* by π<sub>θ</sub> and maximize the likelihood of the data: L = −E log σ(β log π<sub>θ</sub>(x<sup>w</sup>)/π<sub>ref</sub>(x<sup>w</sup>) − β log π<sub>θ</sub>(x<sup>l</sup>)/π<sub>ref</sub>(x<sup>l</sup>)).</p><p><b>Diffusion.</b> π<sub>θ</sub>(x₀) marginalizes over chains, so the objective is set on chains x<sub>0:T</sub> (the chain KL bounds the image KL), and the chain log-ratio is a sum of per-step log-ratios. Sampling p<sub>θ</sub>(x<sub>1:T</sub> | x₀) is intractable, so the forward process q(x<sub>1:T</sub> | x₀) replaces it; −log σ is convex, so Jensen's inequality moves the expectation over t outside, giving an upper bound with one timestep per pair. Each per-step term is a difference of Gaussian KLs, which in the ε-parametrization are squared noise-prediction errors.</p><p><b>Result.</b> L = −E log σ(−βTω(λ<sub>t</sub>)[‖ε<sup>w</sup> − ε<sub>θ</sub>(x<sup>w</sup><sub>t</sub>)‖² − ‖ε<sup>w</sup> − ε<sub>ref</sub>(x<sup>w</sup><sub>t</sub>)‖² − (same for l)]). Improve denoising of the winner relative to the reference more than of the loser. In the paper β = 2,000–5,000 with T folded in; SDXL tuned on 851k Pick-a-Pic pairs was preferred 70% of the time over the base on PartiPrompts.</p>",
    must: ["Closed-form KL-regularized optimum", "Bradley–Terry and cancellation of Z", "Chains, forward process in place of the reverse posterior", "Jensen and the ε-error form"],
    nice: ["Role of β and the weighting ω(λ_t)", "Reported data and results"],
    senior: ["States which steps are bounds or approximations and what that means for what is actually optimized"],
    flags: ["Says Diffusion-DPO trains a reward model", "Drops the reference model terms"],
    follow: ["What happens as β → 0?", "How does this compare with DRaFT on a differentiable reward?", "Can you apply the same loss to a flow-matching model?"] },
  { id: "cp10oe_debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You fine-tuned SDXL with a DreamBooth LoRA on 5 photos of a client's dog. The subject looks right, but now (1) \"a dog\" produces the client's dog, (2) all samples of the subject show the same pose as one training photo, and (3) when the user also loads a watercolour style LoRA the dog's face distorts. Diagnose each and fix it, with how you would measure.",
    model: "<p><b>(1) Language drift.</b> \"a [V] dog\" and \"a dog\" share weights; training only on the subject moves the class. Fix: prior preservation with ~1,000 frozen-model class samples (λ ≈ 1), or fewer steps or a lower rank; measure with a held-out class-prompt suite: DINO similarity of class samples to the subject (DreamBooth's PRES) and a per-attribute histogram (breeds, colours) against the base model's, as TV distance.</p><p><b>(2) Reduced diversity / overfitting.</b> Five photos and too many steps make the model snap to the training views. Fix: fewer steps, lower learning rate or rank, augment and caption photos with their pose and background, and prior preservation (it also raised DIV in the paper); measure pairwise LPIPS among samples per prompt (DreamBooth's DIV) and pose variety.</p><p><b>(3) LoRA interference.</b> Both adapters touch the same attention projections and respond to the same tokens; added at scale 1 their effects overlap. Fix: lower one or both scales, merge with learned per-column coefficients (ZipLoRA), or train subject and style jointly; measure subject similarity (DINO to the photos) and style similarity at each setting, and pick from the curve.</p><p><b>Process.</b> Keep the base, compare every checkpoint on the subject, class and style suites, and record the scales used.</p>",
    must: ["Drift explained by shared weights + prior preservation fix", "Overfitting to few views + steps/rank/lr", "Interference of added LoRAs + scales or ZipLoRA", "A measurement for each"],
    nice: ["PRES and DIV from the paper", "Histogram/TV over class attributes"],
    senior: ["Builds a standing evaluation suite (subject, class, style, general prompts) to compare checkpoints rather than eyeballing"],
    flags: ["Only lowers the learning rate", "Blames the base model"],
    follow: ["How many class samples do you need and why?", "Would Custom Diffusion's K, V-only update drift less?", "How do you detect that a LoRA memorized a training photo (13.11)?"] },
  { id: "cp10oe_sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a \"put yourself in the picture\" feature for a photo app: users upload selfies and get stylized portraits from prompts. Choose between per-user fine-tuning and an encoder-based method, and cover cost, latency, quality checks, consent and abuse.",
    model: "<p><b>Method.</b> Per-user DreamBooth-style LoRAs give the strongest identity but cost minutes of GPU time per user (DreamBooth: ~5 min on an A100 for full fine-tuning), storage per user (tens of MB), and a training queue. An encoder-based method (an identity embedding from a face recognition model, an IP-Adapter-style decoupled cross-attention, and weak keypoint control as in InstantID) works from one photo in one forward pass. For an app with many users, start encoder-based; offer per-user LoRAs as a premium path if identity scores demand it.</p><p><b>Serving.</b> One base model with adapters loaded per request; LoRAs kept unmerged so they can be swapped; distilled sampling for latency (13.7); a strength per control.</p><p><b>Quality.</b> Identity similarity between output and selfie with a recognition model (a threshold tuned on human ratings), prompt alignment, and a diversity check per user; drift over iterative edits measured against the original selfie.</p><p><b>Consent and abuse.</b> Verify that the uploaded face is the user's own (liveness or matching to the account), refuse uploads of other people and public figures, filter prompts and outputs (nudity, violence, impersonation), mark outputs with provenance and watermarks (13.11, 16.7), keep audit logs, delete selfies and embeddings on request. Do not rely on adversarial cloaks; they protect neither users nor third parties.</p>",
    must: ["Per-user fine-tune vs encoder-based trade-off with costs", "An identity metric as a gate", "Consent verification for the face", "Output filtering and provenance"],
    nice: ["Adapter serving and distillation for latency", "Iterative-edit drift"],
    senior: ["Treats consent and abuse as design requirements with concrete mechanisms, and ties method choice to unit economics"],
    flags: ["Lets users upload anyone's photos", "No identity or safety evaluation"],
    follow: ["How do you set the identity threshold?", "What do you store and for how long?", "How would you handle a request to remove someone's likeness?"] }
];

Course.lesson({
  id: "m13-l10",
  setup() {
    ZeroConv.init(); LoraCalc.init(); Prior.init(); Pref.init();
    Course.onTheme(() => { ZeroConv.render(); LoraCalc.render(); Prior.render(); Pref.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
