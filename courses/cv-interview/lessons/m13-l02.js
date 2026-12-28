/* Lesson 13.2 · Variational autoencoders and discrete latents */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = pc(color); return t; };
/* theme colours, read once per theme (getComputedStyle per element is slow) */
let PAL = {};
const pc = (name) => PAL[name] || (PAL[name] = css(name));
const clear = (svg) => { while (svg.firstChild) svg.removeChild(svg.firstChild); };
const fmtN = (n) => Number(n).toLocaleString("en-US");

/* ================= seeded random numbers ================= */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= the module's shared 2D toy =================
   Ring: 8 Gaussians at radius 2 (angles k·45°, starting at (2, 0)), standard deviation 0.1.
   Measures (same in every lesson of module 13):
   - modes covered: a mode counts when at least 1% of samples lie within 0.3 (3 sd) of its centre;
   - share of good samples: fraction within 0.3 of any centre;
   - per-mode histogram: each sample goes to its nearest centre if within 0.3, otherwise to "outside";
     total variation distance to the target (1/8 per mode on the ring, 0 outside) = half the sum of |differences|. */
const RING = Array.from({ length: 8 }, (_, k) => [2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
function ringData(n, seed) { const g = gauss(rngU(seed)), u = rngU(seed + 101); const pts = []; for (let i = 0; i < n; i++) { const c = RING[Math.floor(u() * 8)]; pts.push([c[0] + 0.1 * g(), c[1] + 0.1 * g()]); } return pts; }
function toyMeasures(pts, centres) {
  const M = centres.length, hist = new Array(M + 1).fill(0);
  for (const p of pts) {
    let b = -1, bd = Infinity;
    for (let k = 0; k < M; k++) { const d = (p[0] - centres[k][0]) ** 2 + (p[1] - centres[k][1]) ** 2; if (d < bd) { bd = d; b = k; } }
    hist[bd <= 0.09 ? b : M]++;
  }
  const n = pts.length, freq = hist.map(c => c / n);
  let tv = freq[M]; for (let k = 0; k < M; k++) tv += Math.abs(freq[k] - 1 / M); tv /= 2;
  return { modes: hist.slice(0, M).filter(c => c >= 0.01 * n).length, good: 1 - freq[M], freq, tv };
}

/* ================= 1 · linear-Gaussian VAE in closed form =================
   Per principal direction with data variance l and s = beta·sigma²:
   active if l > s, w² = l − s, v = w/(w² + s), posterior variance d = s/(w² + s). */
function linVAE(lams, sig2, beta) {
  const s = beta * sig2;
  const dims = lams.map(l => {
    const active = l > s, w2 = active ? l - s : 0, w = Math.sqrt(w2);
    const v = w / (w2 + s), d = s / (w2 + s);
    const D = active ? s : l;                        // expected squared error with sampled z
    const R = active ? 0.5 * Math.log(l / s) : 0;    // KL(q||p) averaged over the data, nats
    return { l, active, w, v, d, D, R, shrink: w * v, C: w2 + sig2 };
  });
  const n = lams.length;
  const recon = -0.5 * n * Math.log(2 * Math.PI * sig2) - dims.reduce((a, q) => a + q.D, 0) / (2 * sig2);
  const kl = dims.reduce((a, q) => a + q.R, 0);
  const elbo = recon - kl;
  const ll = -0.5 * dims.reduce((a, q) => a + Math.log(2 * Math.PI * q.C) + q.l / q.C, 0);
  return { dims, recon, kl, elbo, ll, gap: ll - elbo, s };
}
const ELBO_DATA = [[1, 0.2], [0.5, 0.4], [1, 0.02]];
const ROT = Math.PI / 6;

const Elbo = (function () {
  let data = 0, logB = 0, logS = -1, samp = false;
  const pts = {};
  function points(k) {
    if (pts[k]) return pts[k];
    const g = gauss(rngU(1)), L = ELBO_DATA[k], out = [];
    for (let i = 0; i < 300; i++) out.push([Math.sqrt(L[0]) * g(), Math.sqrt(L[1]) * g()]);
    return (pts[k] = out); // principal coordinates
  }
  const toXY = (a, b) => [a * Math.cos(ROT) - b * Math.sin(ROT), a * Math.sin(ROT) + b * Math.cos(ROT)];
  function ellipse(svg, sx, sy, a, b, color, dash) {
    const N = 64; let d = "";
    for (let i = 0; i <= N; i++) { const t = 2 * Math.PI * i / N; const p = toXY(2 * Math.sqrt(a) * Math.cos(t), 2 * Math.sqrt(b) * Math.sin(t)); d += (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1); }
    const e = svgEl("path", { d, fill: "none", "stroke-width": 1.6 }, svg); e.style.stroke = pc(color); if (dash) e.setAttribute("stroke-dasharray", "4 3");
  }
  function render() {
    const beta = Math.pow(10, logB), sig2 = Math.pow(10, logS), L = ELBO_DATA[data];
    $("#s132Bo").textContent = beta.toFixed(2); $("#s132So").textContent = sig2.toFixed(3);
    const r = linVAE(L, sig2, beta);
    /* left: scatter */
    const svg = $("#s132ElboSvg"); clear(svg);
    const sx = x => 160 + x * 52, sy = y => 150 - y * 52;
    svgEl("line", { x1: 10, y1: 150, x2: 310, y2: 150, "stroke-width": 0.6 }, svg).style.stroke = pc("--line");
    svgEl("line", { x1: 160, y1: 10, x2: 160, y2: 290, "stroke-width": 0.6 }, svg).style.stroke = pc("--line");
    const P = points(data);
    for (const p of P) { const q = toXY(p[0], p[1]); svgEl("circle", { cx: sx(q[0]).toFixed(1), cy: sy(q[1]).toFixed(1), r: 1.6, opacity: 0.55 }, svg).style.fill = pc("--muted"); }
    if (samp) {
      const g = gauss(rngU(7));
      for (let i = 0; i < 300; i++) { const q = toXY(Math.sqrt(r.dims[0].C) * g(), Math.sqrt(r.dims[1].C) * g()); svgEl("circle", { cx: sx(q[0]).toFixed(1), cy: sy(q[1]).toFixed(1), r: 1.6, opacity: 0.6 }, svg).style.fill = pc("--hot"); }
    }
    ellipse(svg, sx, sy, L[0], L[1], "--ink", true);
    ellipse(svg, sx, sy, r.dims[0].C, r.dims[1].C, "--accent", false);
    for (let i = 0; i < 12; i++) {
      const p = P[i * 7], a = toXY(p[0], p[1]), b = toXY(p[0] * r.dims[0].shrink, p[1] * r.dims[1].shrink);
      const ln = svgEl("line", { x1: sx(a[0]).toFixed(1), y1: sy(a[1]).toFixed(1), x2: sx(b[0]).toFixed(1), y2: sy(b[1]).toFixed(1), "stroke-width": 1.2 }, svg); ln.style.stroke = pc("--good");
      svgEl("circle", { cx: sx(b[0]).toFixed(1), cy: sy(b[1]).toFixed(1), r: 2.4 }, svg).style.fill = pc("--good");
    }
    txt(svg, { x: 12, y: 18 }, "dashed: data · solid: model", "--muted");
    txt(svg, { x: 12, y: 32 }, "green: mean reconstructions", "--good");
    if (samp) txt(svg, { x: 12, y: 46 }, "orange: samples from the model", "--hot");
    txt(svg, { x: 12, y: 286 }, `latents active: ${r.dims.filter(d => d.active).length} of 2`, "--ink");
    /* right: rate–distortion curve */
    const rd = $("#s132RD"); clear(rd);
    const curve = [];
    for (let i = 0; i <= 160; i++) { const s = Math.pow(10, -3.5 + 5 * i / 160); let R = 0, D = 0; for (const l of L) { R += l > s ? 0.5 * Math.log(l / s) : 0; D += Math.min(l, s); } curve.push([R, D]); }
    const Rmax = Math.max(4, Math.ceil(curve[0][0])), Dmax = L[0] + L[1];
    const px = R => 44 + R / Rmax * 262, py = D => 262 - D / Dmax * 236;
    const ax = svgEl("path", { d: `M44 20 V262 H306`, fill: "none", "stroke-width": 1 }, rd); ax.style.stroke = pc("--line");
    let d = ""; curve.forEach((c, i) => { d += (i ? "L" : "M") + px(c[0]).toFixed(1) + " " + py(c[1]).toFixed(1); });
    svgEl("path", { d, fill: "none", "stroke-width": 1.8 }, rd).style.stroke = pc("--accent");
    const Dn = r.dims.reduce((a, q) => a + q.D, 0);
    svgEl("circle", { cx: px(r.kl).toFixed(1), cy: py(Dn).toFixed(1), r: 5 }, rd).style.fill = pc("--hot");
    for (let t = 0; t <= Rmax; t += Rmax > 6 ? 2 : 1) txt(rd, { x: px(t), y: 276, "text-anchor": "middle" }, String(t));
    txt(rd, { x: 175, y: 294, "text-anchor": "middle" }, "rate R = KL (nats)");
    txt(rd, { x: 40, y: py(Dmax) + 4, "text-anchor": "end" }, Dmax.toFixed(2));
    txt(rd, { x: 40, y: 266, "text-anchor": "end" }, "0");
    txt(rd, { x: 50, y: 16 }, "distortion D (squared error)");
    txt(rd, { x: 300, y: 40, "text-anchor": "end" }, `βσ² = ${r.s.toPrecision(2)}`, "--hot");
    $("#s132ElboRes").innerHTML = resHTML([
      ["Rate (KL)", r.dims.map(q => q.R.toFixed(3)).join(" + ") + " = " + r.kl.toFixed(3) + " nats", "per direction: ½ log(λ/βσ²) if active, else 0"],
      ["Squared error", r.dims.map(q => q.D.toFixed(3)).join(" + ") + " = " + Dn.toFixed(3), "per direction: min(λ, βσ²)"],
      ["ELBO", r.elbo.toFixed(3) + " nats", "reconstruction " + r.recon.toFixed(3) + " − KL " + r.kl.toFixed(3)],
      ["Exact log-likelihood", r.ll.toFixed(3) + " nats", "of the model with this W, σ²"],
      ["Gap", Math.abs(r.gap).toFixed(3) + " nats", "= KL from q to the true posterior"],
      ["Model variances", r.dims.map(q => q.C.toFixed(3)).join(", "), "data: " + L.join(", ")]
    ]);
  }
  function init() {
    segInit("s132Data", data, v => { data = v; render(); });
    $("#s132B").addEventListener("input", () => { logB = +$("#s132B").value; render(); });
    $("#s132S").addEventListener("input", () => { logS = +$("#s132S").value; render(); });
    $("#s132Samp").addEventListener("change", () => { samp = $("#s132Samp").checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= 2 · gradient estimators ================= */
const FUN = [
  { f: z => (z - 2) ** 2, df: z => 2 * (z - 2), exact: (m, s) => 2 * (m - 2) },
  { f: z => Math.sin(3 * z), df: z => 3 * Math.cos(3 * z), exact: (m, s) => 3 * Math.cos(3 * m) * Math.exp(-4.5 * s * s) },
  { f: z => (z > 0 ? 1 : 0), df: z => 0, exact: (m, s) => Math.exp(-0.5 * (m / s) ** 2) / (s * Math.sqrt(2 * Math.PI)) }
];
function estimates(fk, mu, sig, S, R, seed, baseline) {
  const F = FUN[fk], g = gauss(rngU(seed));
  const rep = new Float64Array(R), sf = new Float64Array(R), fv = new Float64Array(S), eps = new Float64Array(S);
  for (let r = 0; r < R; r++) {
    let a = 0, b = 0, tot = 0;
    for (let i = 0; i < S; i++) { eps[i] = g(); const z = mu + sig * eps[i]; fv[i] = F.f(z); tot += fv[i]; a += F.df(z); }
    for (let i = 0; i < S; i++) { const base = baseline && S > 1 ? (tot - fv[i]) / (S - 1) : 0; b += (fv[i] - base) * eps[i] / sig; }
    rep[r] = a / S; sf[r] = b / S;
  }
  const st = (x) => { let m = 0; for (const v of x) m += v; m /= x.length; let q = 0; for (const v of x) q += (v - m) ** 2; return { mean: m, sd: Math.sqrt(q / (x.length - 1)) }; };
  return { rep, sf, r: st(rep), s: st(sf), exact: F.exact(mu, sig) };
}
const quantile = (x, p) => { const a = Array.from(x).sort((u, v) => u - v); return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))]; };

const Grad = (function () {
  let fk = 0, mu = 0, sig = 1, S = 10, base = false, seed = 1;
  function render() {
    $("#s132Muo").textContent = mu.toFixed(1);
    const e = estimates(fk, mu, sig, S, 400, seed, base);
    let lo = Math.min(quantile(e.sf, 0.02), quantile(e.rep, 0.02), e.exact), hi = Math.max(quantile(e.sf, 0.98), quantile(e.rep, 0.98), e.exact);
    if (hi - lo < 0.2) { const c = (hi + lo) / 2; lo = c - 0.1; hi = c + 0.1; }
    const pad = 0.08 * (hi - lo); lo -= pad; hi += pad;
    const svg = $("#s132GradSvg"); clear(svg);
    const px = v => 20 + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 320;
    const strip = (arr, y0, label, color) => {
      txt(svg, { x: 20, y: y0 - 10 }, label, color);
      const u = rngU(99);
      for (const v of arr) svgEl("circle", { cx: px(v).toFixed(1), cy: (y0 + 6 + u() * 52).toFixed(1), r: 1.7, opacity: 0.55 }, svg).style.fill = pc(color);
    };
    strip(e.rep, 30, `pathwise: mean ${e.r.mean.toFixed(3)}, sd ${e.r.sd.toFixed(3)}`, "--accent");
    strip(e.sf, 130, `score function: mean ${e.s.mean.toFixed(3)}, sd ${e.s.sd.toFixed(3)}`, "--hot");
    const xe = px(e.exact);
    const l = svgEl("line", { x1: xe, y1: 24, x2: xe, y2: 196, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); l.style.stroke = pc("--ink");
    txt(svg, { x: xe, y: 212, "text-anchor": "middle" }, `exact ${e.exact.toFixed(3)}`, "--ink");
    txt(svg, { x: 20, y: 226 }, lo.toPrecision(3));
    txt(svg, { x: 340, y: 226, "text-anchor": "end" }, hi.toPrecision(3));
    const ratio = e.r.sd > 0 ? (e.s.sd / e.r.sd) ** 2 : Infinity;
    $("#s132GradRes").innerHTML = resHTML([
      ["Exact gradient", e.exact.toFixed(3), "d/dμ E[f(z)]"],
      ["Pathwise", `${e.r.mean.toFixed(3)} ± ${e.r.sd.toFixed(3)}`, "mean ± sd over 400 estimates"],
      ["Score function", `${e.s.mean.toFixed(3)} ± ${e.s.sd.toFixed(3)}`, base ? "with leave-one-out baseline" : "no baseline"],
      ["Variance ratio", isFinite(ratio) ? (ratio >= 100 ? fmtN(Math.round(ratio)) : ratio.toFixed(1)) : "∞ (pathwise is constant)", "score function ÷ pathwise"],
      ["Samples", `${fmtN(S)} per estimate`, `seed ${seed}`]
    ]);
  }
  function init() {
    segInit("s132F", fk, v => { fk = v; render(); });
    segInit("s132Sg", sig, v => { sig = v; render(); });
    segInit("s132N", S, v => { S = v; render(); });
    $("#s132Mu").addEventListener("input", () => { mu = +$("#s132Mu").value; render(); });
    $("#s132Base").addEventListener("change", () => { base = $("#s132Base").checked; render(); });
    $("#s132GNew").addEventListener("click", () => { seed = seed % 50 + 1; render(); });
    render();
  }
  return { init, render };
})();

/* ================= 3 · vector quantization on the ring ================= */
function vqInit(K, mode, pts, seed) {
  const u = rngU(seed * 7 + 3);
  if (mode === 0) return Array.from({ length: K }, () => pts[Math.floor(u() * pts.length)].slice());
  return Array.from({ length: K }, () => [0.2 * (u() - 0.5), 0.2 * (u() - 0.5)]); // small, near the origin
}
function vqAssign(pts, E) { const idx = new Int32Array(pts.length); for (let i = 0; i < pts.length; i++) { let b = 0, bd = Infinity; for (let k = 0; k < E.length; k++) { const d = (pts[i][0] - E[k][0]) ** 2 + (pts[i][1] - E[k][1]) ** 2; if (d < bd) { bd = d; b = k; } } idx[i] = b; } return idx; }
function vqStats(pts, E) {
  const idx = vqAssign(pts, E), K = E.length, n = new Array(K).fill(0); let mse = 0;
  for (let i = 0; i < pts.length; i++) { n[idx[i]]++; const e = E[idx[i]]; mse += (pts[i][0] - e[0]) ** 2 + (pts[i][1] - e[1]) ** 2; }
  let H = 0; for (const c of n) if (c) { const p = c / pts.length; H -= p * Math.log(p); }
  const m = toyMeasures(Array.from(idx, k => E[k]), RING);
  return { idx, n, used: n.filter(c => c > 0).length, perp: Math.exp(H), mse: mse / pts.length, modes: m.modes, good: m.good, freq: m.freq, tv: m.tv };
}
function vqState(E, lr, gamma) { const K = E.length; return { E, t: 0, lr, gamma, N: new Array(K).fill(1 / K), M: E.map(e => [e[0] / K, e[1] / K]) }; }
/* one full-batch step; rule 0 = codebook loss (gradient step, lr), 1 = EMA (gamma) */
function vqStep(st, pts, rule, restart, u) {
  const K = st.E.length, idx = vqAssign(pts, st.E), n = new Array(K).fill(0), sum = Array.from({ length: K }, () => [0, 0]);
  for (let i = 0; i < pts.length; i++) { const k = idx[i]; n[k]++; sum[k][0] += pts[i][0]; sum[k][1] += pts[i][1]; }
  const N = pts.length;
  for (let k = 0; k < K; k++) {
    if (rule === 0) {
      if (n[k]) { const mx = sum[k][0] / n[k], my = sum[k][1] / n[k], step = Math.min(1, 2 * st.lr * n[k] / N); st.E[k][0] -= step * (st.E[k][0] - mx); st.E[k][1] -= step * (st.E[k][1] - my); }
    } else {
      const g = st.gamma;
      st.N[k] = g * st.N[k] + (1 - g) * n[k] / N;
      st.M[k][0] = g * st.M[k][0] + (1 - g) * sum[k][0] / N; st.M[k][1] = g * st.M[k][1] + (1 - g) * sum[k][1] / N;
      st.E[k][0] = st.M[k][0] / st.N[k]; st.E[k][1] = st.M[k][1] / st.N[k];
    }
  }
  let restarted = 0;
  if (restart) for (let k = 0; k < K; k++) if (n[k] === 0) { const p = pts[Math.floor(u() * N)]; st.E[k] = p.slice(); st.N[k] = 1 / K; st.M[k] = [p[0] / K, p[1] / K]; restarted++; }
  st.t++;
  return restarted;
}
let VQPTS = null;
const vqPts = () => VQPTS || (VQPTS = ringData(2000, 1));

const Vq = (function () {
  let K = 16, init0 = 1, rule = 1, rs = false, seed = 1, st = null, u = null, paths = [], timer = 0, restarts = 0, stat = null, dyn = null;
  function reset() {
    stop();
    st = vqState(vqInit(K, init0, vqPts(), seed), 1, 0.9); u = rngU(seed * 13 + 5); restarts = 0;
    paths = st.E.map(e => [e.slice()]);
    render();
  }
  function step() { restarts += vqStep(st, vqPts(), rule, rs, u); st.E.forEach((e, k) => paths[k].push(e.slice())); }
  function stop() { if (timer) { clearInterval(timer); timer = 0; } const b = $("#s132Run"); if (b) b.disabled = false; }
  function run() {
    stop(); let left = 30; $("#s132Run").disabled = true;
    timer = setInterval(() => { step(); render(); if (--left <= 0) stop(); }, 30);
  }
  function render() {
    const pts = vqPts(), s = vqStats(pts, st.E);
    const root = $("#s132VqSvg");
    const sx = x => 160 + x * 62, sy = y => 160 - y * 62;
    if (!stat) { /* the data and the mode circles do not change: draw them once per theme */
      clear(root); stat = svgEl("g", {}, root);
      for (let i = 0; i < pts.length; i += 2) svgEl("circle", { cx: sx(pts[i][0]).toFixed(1), cy: sy(pts[i][1]).toFixed(1), r: 1.1, opacity: 0.45 }, stat).style.fill = pc("--muted");
      for (const c of RING) { const r = svgEl("circle", { cx: sx(c[0]), cy: sy(c[1]), r: 0.3 * 62, fill: "none", "stroke-width": 0.8, "stroke-dasharray": "2 2" }, stat); r.style.stroke = pc("--line"); }
      txt(stat, { x: 8, y: 312 }, "dashed circles: 0.3 around each mode");
      dyn = svgEl("g", {}, root);
    }
    const svg = dyn; clear(svg);
    paths.forEach((p) => { if (p.length < 2) return; let d = ""; p.forEach((q, i) => { d += (i ? "L" : "M") + sx(q[0]).toFixed(1) + " " + sy(q[1]).toFixed(1); }); const pa = svgEl("path", { d, fill: "none", "stroke-width": 0.9, opacity: 0.7 }, svg); pa.style.stroke = pc("--accent"); });
    st.E.forEach((e, k) => {
      const live = s.n[k] > 0;
      const c = svgEl("rect", { x: (sx(e[0]) - 4).toFixed(1), y: (sy(e[1]) - 4).toFixed(1), width: 8, height: 8, "stroke-width": 1.5 }, svg);
      c.style.stroke = pc(live ? "--accent" : "--bad"); c.style.fill = live ? pc("--accent") : "none";
    });
    txt(svg, { x: 8, y: 16 }, `step ${st.t} · filled: used · hollow: dead`, "--ink");
    /* histogram of quantized points per mode, against the target 12.5% */
    const h = $("#s132VqHist"); clear(h);
    const bw = 30, x0 = 22, y0 = 96, sc = 160; // 100% would be 160 px; axis to 50%
    const ax = svgEl("path", { d: `M${x0 - 4} 14 V${y0} H310`, fill: "none", "stroke-width": 1 }, h); ax.style.stroke = pc("--line");
    s.freq.forEach((f, k) => {
      const x = x0 + k * (bw + 2.5), hh = Math.min(0.5, f) * sc;
      svgEl("rect", { x, y: (y0 - hh).toFixed(1), width: bw, height: hh.toFixed(1) }, h).style.fill = pc(k < 8 ? "--accent" : "--bad");
      const t = k < 8 ? 0.125 : 0, ty = y0 - t * sc;
      const tl = svgEl("line", { x1: x - 1, y1: ty, x2: x + bw + 1, y2: ty, "stroke-width": 2 }, h); tl.style.stroke = pc("--ink");
      txt(h, { x: x + bw / 2, y: y0 + 12, "text-anchor": "middle" }, k < 8 ? String(k) : "out");
      if (f > 0.5) txt(h, { x: x + bw / 2, y: 24, "text-anchor": "middle" }, Math.round(100 * f) + "%", "--ink");
    });
    txt(h, { x: x0 - 6, y: y0 - 0.125 * sc + 4, "text-anchor": "end" }, "12.5%");
    txt(h, { x: x0 + 2, y: 10 }, `share per mode (bars) · target (black) · TV ${s.tv.toFixed(3)}`, "--ink");
    $("#s132VqRes").innerHTML = resHTML([
      ["Codes in use", `${s.used} of ${K}`, `perplexity ${s.perp.toFixed(1)}`],
      ["Quantization error", s.mse.toFixed(3), "mean ‖z − e_k‖²"],
      ["Modes covered", `${s.modes} of 8`, "quantized points, ≥ 1% within 0.3"],
      ["Share of good samples", s.good.toFixed(2), "quantized points within 0.3 of a mode"],
      ["TV distance to target", s.tv.toFixed(3), "0 = 12.5% per mode, none outside"],
      ["Restarts so far", String(restarts), rs ? "dead codes moved to data points" : "restarts off"]
    ]);
  }
  function init() {
    segInit("s132K", K, v => { K = v; reset(); });
    segInit("s132Init", init0, v => { init0 = v; reset(); });
    segInit("s132Rule", rule, v => { rule = v; reset(); });
    $("#s132Rs").addEventListener("change", () => { rs = $("#s132Rs").checked; reset(); });
    $("#s132Step").addEventListener("click", () => { stop(); step(); render(); });
    $("#s132Run").addEventListener("click", run);
    $("#s132VReset").addEventListener("click", reset);
    $("#s132VSeed").addEventListener("click", () => { seed = seed % 20 + 1; reset(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render: () => { stat = null; if (st) render(); } };
})();

/* ================= 4 · tokenizer budget calculator ================= */
const FSQ_LEVELS = [[8, 6, 5], [8, 5, 5, 5], [7, 5, 5, 5, 5], [8, 8, 8, 6, 5], [8, 8, 8, 5, 5, 5]];
/* res, q (0 grid with codebook, 1 FSQ, 2 1D), f, logK, fsq, n1d, hier, mask */
const TOK_PRESETS = [
  { res: "128", q: 0, f: 4, k: 9, l: 1, n: 32, h: false, m: false },   // VQ-VAE ImageNet 128: 32 × 32, K = 512
  { res: "256", q: 0, f: 8, k: 9, l: 1, n: 32, h: true, m: false },    // VQ-VAE-2: 32 × 32 + 64 × 64, K = 512
  { res: "256", q: 0, f: 8, k: 13, l: 1, n: 32, h: false, m: false },  // DALL·E dVAE: 32 × 32, 8,192
  { res: "224", q: 0, f: 16, k: 13, l: 1, n: 32, h: false, m: false }, // BEiT: 14 × 14 of the dVAE's 8,192
  { res: "256", q: 0, f: 16, k: 10, l: 1, n: 32, h: false, m: false }, // VQGAN f16, 1,024
  { res: "256", q: 0, f: 16, k: 14, l: 1, n: 32, h: false, m: false }, // VQGAN f16, 16,384
  { res: "256", q: 0, f: 8, k: 13, l: 1, n: 32, h: false, m: false },  // ViT-VQGAN f8, 8,192
  { res: "256", q: 0, f: 16, k: 18, l: 1, n: 32, h: false, m: false }, // MAGVIT-v2 LFQ, 2^18
  { res: "256", q: 1, f: 16, k: 10, l: 1, n: 32, h: false, m: false }, // FSQ [8, 5, 5, 5] at f16 (illustrative)
  { res: "256", q: 2, f: 16, k: 12, l: 1, n: 32, h: false, m: false }, // TiTok-L-32, 4,096 codes
  { res: "64", q: 0, f: 16, k: 7, l: 1, n: 32, h: false, m: true },    // PaLI-3 mask: 4 × 4 = 16 tokens, 128 codes
  { res: "288x512", q: 0, f: 16, k: 13, l: 1, n: 32, h: false, m: false } // GAIA-1: 18 × 32, 8,192
];
function tokBudget(o) {
  const [H, W] = o.res.includes("x") ? o.res.split("x").map(Number) : [Number(o.res), Number(o.res)];
  let tokens;
  if (o.q === 2) tokens = o.n;
  else { tokens = Math.floor(H / o.f) * Math.floor(W / o.f); if (o.h) tokens += Math.floor(2 * H / o.f) * Math.floor(2 * W / o.f); }
  const codes = o.q === 1 ? FSQ_LEVELS[o.l].reduce((a, b) => a * b, 1) : Math.pow(2, o.k);
  const bpt = Math.log2(codes), bits = tokens * bpt;
  const values = H * W * (o.m ? 1 : 3), raw = o.m ? H * W : H * W * 24;
  return { H, W, tokens, codes, bpt, bits, raw, ratio: raw / bits, vpt: values / tokens, att: (tokens / 256) ** 2 };
}
const Tok = (function () {
  const o = Object.assign({}, TOK_PRESETS[0]);
  let setQ = null;
  function sync() {
    $("#s132TRes").value = o.res; $("#s132TF").value = String(o.f); $("#s132TK").value = String(o.k);
    $("#s132TL").value = String(o.l); $("#s132TN").value = String(o.n); $("#s132TH").checked = o.h; $("#s132TM").checked = o.m;
    if (setQ) setQ(o.q);
  }
  function render() {
    const b = tokBudget(o);
    $("#s132TF").disabled = o.q === 2; $("#s132TH").disabled = o.q === 2;
    $("#s132TK").disabled = o.q === 1; $("#s132TL").disabled = o.q !== 1; $("#s132TN").disabled = o.q !== 2;
    const ratioTxt = b.ratio >= 100 ? fmtN(Math.round(b.ratio)) : b.ratio.toFixed(1);
    $("#s132TokRes").innerHTML = resHTML([
      ["Tokens per image", fmtN(b.tokens), o.q === 2 ? "fixed by the 1D tokenizer" : (o.h ? `${Math.floor(b.H / o.f)} × ${Math.floor(b.W / o.f)} + ${Math.floor(2 * b.H / o.f)} × ${Math.floor(2 * b.W / o.f)}` : `${Math.floor(b.H / o.f)} × ${Math.floor(b.W / o.f)} grid`)],
      ["Bits per token", b.bpt.toFixed(b.bpt % 1 ? 2 : 0), `log₂ ${fmtN(b.codes)} codes`],
      ["Bits per image", fmtN(Math.round(b.bits)), `raw: ${fmtN(b.raw)} bits`],
      ["Compression", ratioTxt + "×", "raw bits ÷ token bits"],
      ["Values per token", b.vpt >= 100 ? fmtN(Math.round(b.vpt)) : b.vpt.toFixed(1), o.m ? "mask pixels per token" : "pixel values (H·W·3) per token"],
      ["Sequence cost", `${fmtN(b.tokens)} positions`, `full attention ${b.att >= 1 ? b.att.toFixed(b.att < 10 ? 2 : 0) + "×" : "1/" + Math.round(1 / b.att)} of 256 tokens`]
    ]);
    const svg = $("#s132TokSvg"); clear(svg);
    const lg = v => Math.log10(Math.max(1, v)), maxL = 7, px = v => 120 + lg(v) / maxL * 220;
    const bar = (y, v, label, color, val) => {
      txt(svg, { x: 114, y: y + 13, "text-anchor": "end" }, label);
      svgEl("rect", { x: 120, y, width: Math.max(1, px(v) - 120).toFixed(1), height: 18 }, svg).style.fill = pc(color);
      txt(svg, { x: Math.min(px(v) + 4, 300), y: y + 13 }, val, "--ink");
    };
    bar(14, b.raw, "raw bits", "--muted", fmtN(b.raw));
    bar(40, b.bits, "token bits", "--accent", fmtN(Math.round(b.bits)));
    bar(80, b.tokens, "tokens", "--hot", fmtN(b.tokens));
    bar(106, 256, "VQGAN ref.", "--line", "256");
    for (let e = 0; e <= maxL; e++) { txt(svg, { x: px(Math.pow(10, e)), y: 150, "text-anchor": "middle" }, e === 0 ? "1" : "10" + "⁰¹²³⁴⁵⁶⁷"[e]); svgEl("line", { x1: px(Math.pow(10, e)), y1: 132, x2: px(Math.pow(10, e)), y2: 138, "stroke-width": 1 }, svg).style.stroke = pc("--line"); }
    txt(svg, { x: 230, y: 172, "text-anchor": "middle" }, "log scale");
  }
  function init() {
    setQ = segInit("s132TQ", o.q, v => { o.q = v; render(); });
    $("#s132TPre").addEventListener("change", () => { Object.assign(o, TOK_PRESETS[+$("#s132TPre").value]); sync(); render(); });
    $("#s132TRes").addEventListener("change", () => { o.res = $("#s132TRes").value; render(); });
    $("#s132TF").addEventListener("change", () => { o.f = +$("#s132TF").value; render(); });
    $("#s132TK").addEventListener("change", () => { o.k = +$("#s132TK").value; render(); });
    $("#s132TL").addEventListener("change", () => { o.l = +$("#s132TL").value; render(); });
    $("#s132TN").addEventListener("change", () => { o.n = +$("#s132TN").value; render(); });
    $("#s132TH").addEventListener("change", () => { o.h = $("#s132TH").checked; render(); });
    $("#s132TM").addEventListener("change", () => { o.m = $("#s132TM").checked; render(); });
    sync(); render();
  }
  return { init, render };
})();

/* ================= cards ================= */
const CARDS = [
  ["The ELBO in one line", "log p(x) ≥ E_q[log p(x|z)] − KL(q(z|x) ‖ p(z)); and log p(x) = ELBO + KL(q(z|x) ‖ p(z|x)). The gap is the KL to the true posterior; tight iff q is the posterior."],
  ["Gaussian KL to N(0, I)", "½ Σⱼ (μⱼ² + σⱼ² − 1 − log σⱼ²). μ = 1, σ = 0.5: 0.82 nats; μ = 0, σ = 0.1: 1.81 nats; μ = 2, σ = 1: 2 nats. Zero only at μ = 0, σ = 1 (a collapsed latent)."],
  ["Reparameterization", "z = μ + σ ⊙ ε, ε ~ N(0, I): gradients flow through μ and σ. Uses f′; the score-function estimator uses only f. Quadratic, μ = 0, σ = 1: variance 4 vs 87; σ = 0.1: 0.04 vs 1,656."],
  ["Why VAEs blur", "A Gaussian decoder is an L2 loss, minimized by the conditional mean: the average of all images consistent with the code. The KL leaves details unencoded, so the decoder averages them. Two equally likely edges: L2 prefers the ramp (1.0 vs 2.0)."],
  ["β-VAE and Locatello", "β-VAE weights the KL by β (β = 4: 99.2% on its 2D-shapes metric vs 61.6% for the VAE). Locatello et al. (2019): unsupervised disentanglement impossible without inductive biases; 12,000+ models, seeds mattered more than methods."],
  ["Posterior collapse and fixes", "KL → 0, z ignored (Bowman: 2 nats of 101 on PTB). Fixes: KL annealing, free bits (λ nats free per group), weaker decoders (word dropout), learned decoder variance. Linear VAE: direction collapses when λ ≤ βσ²."],
  ["IWAE", "log of the mean of K importance weights; L_K ≤ L_{K+1} ≤ log p(x). MNIST, k = 50: 84.78 → 82.90 nats, active units 17 + 5 → 26 + 7. Encoder gradient SNR falls like 1/√K (Rainforth et al.)."],
  ["VQ-VAE loss", "−log p(x|z_q) + ‖sg[z_e] − e‖² + β‖z_e − sg[e]‖², β = 0.25. Straight-through: z_q = z_e + sg[e − z_e]. EMA codebook (γ = 0.99) replaces the codebook term. Uniform prior: KL = log K, dropped."],
  ["Dead codes", "Only nearest codes get updates. Fixes: init from encoder outputs, restarts from the batch (Jukebox), low-dim ℓ2-normalized lookup (ViT-VQGAN: 4% → 96% usage), entropy penalty, FSQ/LFQ."],
  ["dVAE (DALL·E, BEiT)", "256 × 256 → 32 × 32 tokens of 8,192; Gumbel-softmax, τ 1 → 1/16 (cosine, 150k updates), KL weight 0 → 6.6; logit-Laplace likelihood. BEiT predicts its tokens on a 14 × 14 grid at 224 px."],
  ["VQGAN", "VQ + perceptual loss + patch GAN, adaptive weight λ = ‖∇L_rec‖ / (‖∇L_GAN‖ + 10⁻⁶) at the last decoder layer. f = 16: 256 tokens for 256 × 256; K = 1,024 typical. The same recipe trains latent diffusion's autoencoder."],
  ["FSQ, LFQ, TiTok", "FSQ: round a few bounded channels; [8, 5, 5, 5] = 1,000 codes, 100% usage vs 81% for VQ in MaskGIT. LFQ: signs of 18 channels, K = 2¹⁸. TiTok-L-32: 32 tokens, rFID 2.21, gFID 2.77."]
];

/* ================= questions ================= */
const QS = [
  { id: "gap", type: "single", diff: 1,
    stem: "<p>For a VAE with encoder \\(q_\\phi(z\\mid x)\\), what exactly is \\(\\log p_\\theta(x) - \\mathcal{L}(x)\\), the gap between the log-likelihood and the ELBO?</p>",
    options: [
      ["The KL from the encoder to the prior, \\(D_{\\mathrm{KL}}(q_\\phi(z\\mid x)\\Vert p(z))\\)", "That KL is a term <i>inside</i> the ELBO (the rate), not the gap."],
      ["The KL from the encoder to the true posterior, \\(D_{\\mathrm{KL}}(q_\\phi(z\\mid x)\\Vert p_\\theta(z\\mid x))\\)", "Correct. M1 gives it as an identity, so the gap is non-negative and zero exactly when q is the posterior."],
      ["The reconstruction error of the decoder", "Reconstruction is the other term inside the ELBO."],
      ["The KL from the true posterior to the encoder, \\(D_{\\mathrm{KL}}(p_\\theta(z\\mid x)\\Vert q_\\phi(z\\mid x))\\)", "Wrong direction. The ELBO's gap is the reverse KL, with q first, which is why q tends to be mode-seeking inside the posterior."]
    ], correct: [1],
    explain: "<p>\\(\\log p_\\theta(x) = \\mathcal{L}(x) + D_{\\mathrm{KL}}(q\\Vert p_\\theta(z\\mid x))\\). Since the left side does not depend on \\(\\phi\\), raising the ELBO in \\(\\phi\\) is variational inference.</p>" },
  { id: "klnum", type: "numeric", diff: 1,
    stem: "<p>A one-dimensional encoder outputs \\(\\mu = 1\\), \\(\\sigma = 0.5\\) for an image. What is \\(D_{\\mathrm{KL}}(\\mathcal{N}(\\mu,\\sigma^2)\\Vert\\mathcal{N}(0,1))\\) in nats? Two decimals.</p>",
    answer: 0.82, tol: 0.01, unit: "nats",
    mistakes: { 1.64: "That is μ² + σ² − 1 − log σ² without the factor ½.", 0.125: "Check the log term: −log σ² = −log 0.25 = +1.386, not −1.386.", 0.5: "That is μ²/2 only; the variance term adds 0.318.", 0.13: "The log term has the wrong sign: −log 0.25 is +1.386." },
    explain: "<p>½(1 + 0.25 − 1 − log 0.25) = ½(0.25 + 1.386) = 0.818 nats. A posterior ten times narrower than the prior (σ = 0.1) costs 1.81 nats even at μ = 0.</p>" },
  { id: "reparam", type: "single", diff: 1,
    stem: "<p>What does the reparameterization trick change so that ordinary backpropagation works through a sampled code?</p>",
    options: [
      ["It replaces the sample by its mean during training", "Then the model would be a deterministic autoencoder and the reconstruction term would not average over q."],
      ["It writes the sample as \\(z = \\mu_\\phi(x) + \\sigma_\\phi(x)\\odot\\varepsilon\\) with parameter-free noise \\(\\varepsilon\\sim\\mathcal{N}(0,I)\\), so \\(z\\) is a differentiable function of \\(\\phi\\)", "Correct. The randomness moves into an input, and the chain rule goes through μ and σ."],
      ["It multiplies the loss by \\(\\nabla_\\phi\\log q_\\phi(z)\\)", "That is the score-function (REINFORCE) estimator, the high-variance alternative."],
      ["It computes the KL term in closed form", "The closed-form KL removes sampling from the KL term, but the reconstruction term still needs a gradient through the sample."]
    ], correct: [1],
    explain: "<p>The pathwise estimator uses the derivative of the decoder's log-likelihood; that extra information is why its variance is usually far lower.</p>" },
  { id: "varnum", type: "numeric", diff: 2,
    stem: "<p>For \\(f(z) = (z-2)^2\\), \\(z\\sim\\mathcal{N}(\\mu,\\sigma^2)\\) at \\(\\mu = 0\\), \\(\\sigma = 1\\), the one-sample score-function estimate of \\(d/d\\mu\\,\\mathbb{E}f\\) has variance \\(c^4/\\sigma^2 + 14c^2 + 15\\sigma^2\\) with \\(c = \\mu - 2\\), and the pathwise estimate has variance \\(4\\sigma^2\\). What is the ratio of the two variances (score function ÷ pathwise)? One decimal.</p>",
    answer: 21.75, tol: 0.06, unit: "",
    mistakes: { 87: "87 is the score-function variance itself; divide by the pathwise variance 4.", 4: "4 is the pathwise variance.", 4.66: "That is the ratio of standard deviations; the question asks for variances." },
    explain: "<p>16 + 56 + 15 = 87; 87 / 4 = 21.75. The widget measures about 21 with 400 estimates of 10 samples. At σ = 0.1 the ratio is 1,656 / 0.04 = 41,400.</p>" },
  { id: "blur", type: "single", diff: 2,
    stem: "<p>Which is the best explanation of why VAE samples from a Gaussian decoder look blurry?</p>",
    options: [
      ["The decoder adds Gaussian pixel noise to every sample", "That noise is usually not added at all: people show the decoder mean. If it were added, it would look like grain, not blur."],
      ["The squared-error reconstruction is minimized by the conditional mean, the average of all images consistent with the code, and the KL term leaves fine details out of the code", "Correct. Averaging sharp alternatives gives a soft image."],
      ["Convolutional decoders cannot produce high frequencies", "GAN and diffusion decoders with the same layers produce sharp detail; the loss, not the architecture, is the cause."],
      ["The latent space is too low-dimensional to store any detail", "Even large latents blur when the decoder is trained with L2 on details the code does not determine."]
    ], correct: [1],
    explain: "<p>With two equally likely edge positions, the L2-optimal prediction is the ramp between them (expected error 1.0 against 2.0 for either sharp edge).</p>" },
  { id: "collapse", type: "multi", diff: 3,
    stem: "<p>Which of these reduce posterior collapse in a VAE with a strong autoregressive decoder? Select all that apply.</p>",
    options: [
      ["Annealing the KL weight from 0 to 1 early in training", "Correct (Bowman et al.), although Lucas et al. found that alone it often only delays collapse."],
      ["Free bits: each group of latents gets λ nats of KL for free", "Correct (Kingma et al. 2016): there is no reward for pushing a group's KL below λ."],
      ["Making the decoder stronger, for example with more autoregressive context", "Wrong. A decoder that models x without z is the cause: the latent then only costs KL."],
      ["Word dropout or a decoder with a limited receptive field", "Correct. A weaker decoder must rely on z; Bowman's inputless decoder raised the KL from 2 to 15 nats."],
      ["Increasing β above 1", "Wrong. β > 1 raises the price of each nat and collapses more latents."]
    ], correct: [0, 1, 3],
    explain: "<p>A learned decoder variance also helps: the model can lower σ² until a latent is worth its rate (in the linear VAE, a direction is active only if its variance exceeds βσ²).</p>" },
  { id: "linvae", type: "numeric", diff: 3,
    stem: "<p>A linear-Gaussian VAE on 2D data with principal variances 1 and 0.2, decoder variance \\(\\sigma^2 = 0.1\\), set to the exact optimum of the β-weighted ELBO with β = 1.5. What is the total rate (KL averaged over the data) in nats? Two decimals.</p>",
    answer: 1.09, tol: 0.01, unit: "nats",
    mistakes: { 1.5: "That is the rate at β = 1 (βσ² = 0.1), 1.498 nats.", 0.95: "That is the first direction only; the second is still active because 0.2 > βσ² = 0.15.", 0.81: "That is the rate at β = 2, where the second direction has collapsed.", 2.18: "Each direction contributes ½ log(λ/βσ²); the factor ½ is missing." },
    explain: "<p>The water level is βσ² = 0.15. Both directions are above it: ½ log(1/0.15) + ½ log(0.2/0.15) = 0.949 + 0.144 = 1.092 nats. At β = 2 the second direction (variance 0.2) reaches the level and collapses.</p>" },
  { id: "st", type: "code", diff: 2,
    stem: "<p>A VQ layer in PyTorch:</p><pre><code>d = torch.cdist(z_e, codebook)\nk = d.argmin(dim=-1)\ne = codebook[k]\nloss_vq = ((z_e.detach() - e) ** 2).mean() \\\n        + 0.25 * ((z_e - e.detach()) ** 2).mean()\nz_q = e\nx_hat = decoder(z_q)</code></pre><p>Training runs, the codebook moves, but the encoder's weights never change from the reconstruction loss. Why?</p>",
    options: [
      ["The commitment weight 0.25 is too small", "The weight changes how fast the encoder follows the codes, not whether reconstruction reaches it."],
      ["<code>z_q = e</code> has no path back to <code>z_e</code>; it should be <code>z_q = z_e + (e - z_e).detach()</code>, the straight-through estimator", "Correct. Indexing the codebook with argmin gives no gradient to z_e, so the reconstruction gradient stops at the codebook."],
      ["<code>torch.cdist</code> is not differentiable", "It is, but argmin after it is not, and the bug is that nothing routes the decoder's gradient around the argmin."],
      ["The codebook loss should have <code>e.detach()</code> instead of <code>z_e.detach()</code>", "That would swap the roles: the codebook term must move only the codes, so z_e is detached there."]
    ], correct: [1],
    explain: "<p>The encoder still gets the commitment gradient, which only pulls it towards its codes; it never learns what the decoder needs. With the straight-through line, ∂z_q/∂z_e = I.</p>" },
  { id: "dead", type: "multi", diff: 3,
    stem: "<p>Your VQ-VAE with K = 8,192 uses 300 codes after a day of training. Which changes are known to raise codebook usage? Select all that apply.</p>",
    options: [
      ["Reset unused codes to random encoder outputs from the current batch", "Correct: Jukebox's restarts."],
      ["Look codes up in a low-dimensional, ℓ2-normalized space", "Correct: ViT-VQGAN went from 4% usage with 256-dimensional lookup to 96% with 8 dimensions."],
      ["Initialize the codebook from encoder outputs (or k-means on them)", "Correct: the widget's data initialization keeps all 16 codes alive without restarts."],
      ["Switch the codebook update from the loss to EMA, with nothing else changed", "Wrong on its own: EMA, like the loss, only updates codes that win; in the widget both end with the same 5 live codes."],
      ["Replace VQ with FSQ", "Correct: a fixed product grid cannot strand codes; FSQ used 100% against VQ's 81% in its MaskGIT comparison."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Track usage and perplexity during training; a VQ layer that loses codes early rarely recovers them without one of these fixes.</p>" },
  { id: "tokbits", type: "numeric", diff: 1,
    stem: "<p>DALL·E's dVAE turns a 256 × 256 RGB image (8 bits per value) into a 32 × 32 grid of tokens from a vocabulary of 8,192. By what factor is the image compressed in bits? Round to the nearest whole number.</p>",
    answer: 118, tol: 1, unit: "×",
    mistakes: { 192: "192 is values per token (196,608 / 1,024), the paper's context reduction, not bits.", 1536: "That compares raw bits with the token count, not with token bits (13 per token).", 128: "Use log₂ 8,192 = 13 bits per token, not 12." },
    explain: "<p>Raw: 256 · 256 · 3 · 8 = 1,572,864 bits. Tokens: 1,024 · 13 = 13,312 bits. Ratio 118.2.</p>" },
  { id: "gumbel", type: "single", diff: 2,
    stem: "<p>How does DALL·E's dVAE get gradients through its discrete codes?</p>",
    options: [
      ["Nearest-neighbour lookup with a straight-through gradient, as in VQ-VAE", "That is VQ-VAE and VQGAN; the dVAE's encoder outputs logits instead."],
      ["A Gumbel-softmax relaxation: the decoder receives a softmax of noisy logits at temperature τ, annealed from 1 to 1/16", "Correct. The relaxed sample is reparameterized, so the dVAE trains as a VAE with a KL to a uniform prior."],
      ["The score-function estimator with a learned baseline", "That is the VIMCO-style baseline the VQ-VAE paper compared against."],
      ["It does not: the codebook is fixed and only the decoder is trained", "Both encoder and decoder are trained; BEiT later used the frozen result."]
    ], correct: [1],
    explain: "<p>τ followed a cosine schedule over 150,000 updates (linear annealing tended to diverge), and the KL weight rose from 0 to 6.6 over 5,000 updates, which improved codebook usage.</p>" },
  { id: "chron", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first arXiv version).</p>",
    items: ["Auto-Encoding Variational Bayes", "IWAE", "VQ-VAE", "VQGAN", "FSQ", "TiTok"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "<p>VAE December 2013; IWAE September 2015; VQ-VAE November 2017; VQGAN December 2020; FSQ September 2023; TiTok June 2024.</p>" },
  { id: "vqgan", type: "single", diff: 3,
    stem: "<p>VQGAN compresses 256 × 256 images to 16 × 16 tokens (f = 16), where a pixel-L2 VQ-VAE at that factor gives blurry reconstructions. What mainly makes f = 16 work?</p>",
    options: [
      ["A much larger codebook, so each token carries more bits", "VQGAN's usual codebook is 1,024: 10 bits per 768-value patch. The bits are few; what changed is what the decoder is asked to reproduce."],
      ["Perceptual and patch-adversarial losses, which let the decoder invent plausible texture instead of averaging, so tokens only carry structure", "Correct. Under L2 the decoder must output the conditional mean; under a perceptual and GAN loss it outputs a realistic sample."],
      ["The Transformer prior, which corrects the reconstructions", "The prior only generates token grids; reconstructions come from the autoencoder alone."],
      ["Straight-through gradients, which VQ-VAE did not use", "VQ-VAE used straight-through too."]
    ], correct: [1],
    explain: "<p>The price is fidelity: PSNR can be low while the image looks sharp, which matters for medical or document images.</p>" },
  { id: "tradeoff", type: "multi", diff: 3,
    stem: "<p>A team picks the tokenizer for a token-based image generator by reconstruction FID alone and chooses the one with the largest vocabulary. Which statements about the risks are supported by this lesson's sources? Select all that apply.</p>",
    options: [
      ["With plain VQ, MAGVIT-v2 found generation quality first improved and then got worse as the vocabulary grew, while reconstruction kept improving", "Correct (its figure 1)."],
      ["With LFQ, MAGVIT-v2 found both reconstruction and generation kept improving with vocabulary size", "Correct: structure in the codes changes the picture."],
      ["For continuous latents, raising the latent dimension improved reconstruction but needed much larger diffusion models and longer training for the same generation quality (Yao et al. 2025)", "Correct: the same dilemma for KL-regularized autoencoders."],
      ["A lower reconstruction FID always gives a lower generation FID with the same generator", "Wrong. MAGVIT-v2's VQ results are the counterexample: past a point, a larger vocabulary still lowered reconstruction FID but raised generation FID."],
      ["Tokens per image matter only for speed, never for quality", "Wrong. TiTok-L-32's 32 tokens gave better generation than 256 VQGAN tokens with the same MaskGIT generator."]
    ], correct: [0, 1, 2],
    explain: "<p>Judge a tokenizer by the generator trained on it, at a fixed generator budget.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "elbo", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the ELBO in two ways, say exactly what the gap is, and explain what maximizing it does to the encoder and to the decoder. Then derive the KL term for a diagonal Gaussian encoder and a standard-normal prior.",
    model: `<p><b>Jensen.</b> \\(\\log p(x) = \\log \\mathbb{E}_q[p(x,z)/q(z\\mid x)] \\ge \\mathbb{E}_q[\\log p(x,z) - \\log q(z\\mid x)] = \\mathbb{E}_q[\\log p(x\\mid z)] - \\mathrm{KL}(q\\Vert p(z))\\).</p>
<p><b>Gap.</b> Expanding \\(\\mathrm{KL}(q\\Vert p(z\\mid x))\\) with \\(p(z\\mid x) = p(x,z)/p(x)\\) gives \\(\\log p(x) = \\mathcal{L} + \\mathrm{KL}(q\\Vert p(z\\mid x))\\): an identity. The gap is the KL from the encoder to the true posterior, zero iff they are equal.</p>
<p><b>What it does.</b> The left side does not depend on φ, so maximizing in φ minimizes the KL to the posterior (an amortized E-step); maximizing in θ raises a bound on the likelihood (an M-step). Side effect: the decoder is pushed towards models whose posterior the encoder family can match.</p>
<p><b>KL.</b> For \\(\\mathcal{N}(\\mu_1,\\Sigma_1)\\) to \\(\\mathcal{N}(\\mu_2,\\Sigma_2)\\): \\(\\tfrac12[\\mathrm{tr}(\\Sigma_2^{-1}\\Sigma_1) + (\\mu_2-\\mu_1)^\\top\\Sigma_2^{-1}(\\mu_2-\\mu_1) - k + \\log|\\Sigma_2|/|\\Sigma_1|]\\); with \\(\\mathcal{N}(0,I)\\) and diagonal \\(\\Sigma_1\\): \\(\\tfrac12\\sum_j(\\mu_j^2+\\sigma_j^2-1-\\log\\sigma_j^2)\\). Example: μ = 1, σ = 0.5 costs 0.82 nats.</p>`,
    must: ["Jensen derivation with the log of an expectation", "Gap = KL(q ‖ true posterior), as an identity", "Closed-form diagonal Gaussian KL"],
    nice: ["EM interpretation (E-step, M-step)", "A numeric example of the KL"],
    senior: ["Notes the decoder bias towards posteriors the encoder family can fit", "Connects average ELBO to forward KL from data to model (mode covering)"],
    flags: ["Calls the KL to the prior the gap", "Says the bound is tight for any Gaussian encoder"],
    follow: ["How does IWAE tighten the bound, and what does it cost the encoder's gradient?", "Why does the encoder predict log σ² rather than σ?", "When is the gap exactly zero for a linear-Gaussian model?"] },
  { id: "estim", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why is the reparameterization gradient usually much lower in variance than the score-function gradient? When does it lose or fail, and what do you do for discrete latents?",
    model: `<p><b>Mechanism.</b> The score-function estimator multiplies the value f(z) by the random direction ε/σ; most of f is its average level, which carries no slope information but enters every estimate times noise, so the variance scales like f²/σ². The pathwise estimator averages f′(μ + σε): if f is close to linear over the posterior width, every sample gives nearly the same slope.</p>
<p><b>Numbers.</b> f = (z − 2)², μ = 0: variances 87 against 4 at σ = 1, 1,656 against 0.04 at σ = 0.1. A perfect constant baseline leaves 2f′(μ)², here 32.</p>
<p><b>When it loses.</b> f oscillating within σ (sin 3z at σ = 1: the pathwise estimate is about three times noisier); non-differentiable f (a step: the pathwise estimate is 0 everywhere, the true gradient 0.399).</p>
<p><b>Discrete latents.</b> argmax has zero gradient almost everywhere. Options: REINFORCE with baselines (VIMCO): unbiased, noisy; Gumbel-softmax with annealed τ (DALL·E dVAE): low variance, biased for τ > 0; straight-through (VQ-VAE, FSQ): biased by about the quantization error, cheap, works when the commitment loss keeps that error small.</p>`,
    must: ["Score function uses values only, pathwise uses gradients", "Variance argument (f²/σ² term vs smoothness of f′)", "At least two options for discrete latents"],
    nice: ["Exact numbers for a quadratic", "Baselines reduce but do not remove the score-function variance"],
    senior: ["Names when pathwise loses (oscillating f) and fails (non-differentiable f)", "States the bias of each discrete-latent option"],
    flags: ["Claims the pathwise estimator is always better", "Claims straight-through is unbiased"],
    follow: ["Derive the score-function variance for the quadratic.", "Why does a narrow posterior hurt the score function most?", "What is VIMCO's baseline?"] },
  { id: "deadcodes", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You train a VQ-VAE tokenizer with K = 8,192 at f = 16 for a token-based generator. After 20k steps the reconstruction loss plateaus, codebook perplexity is 140, and many codes have not been selected in 10k steps. Diagnose and fix, and say what you would monitor.",
    model: `<p><b>Diagnosis.</b> Codebook collapse: only the nearest code to some encoder output gets a gradient or EMA update, so codes that stopped winning never move. Usual causes: codes initialized at a different scale from encoder outputs (only hull codes win), encoder outputs drifting faster than codes, a high-dimensional lookup where distances concentrate. Perplexity 140 means about 7.1 bits per token used of the 13 available; the effective rate is a fraction of the design.</p>
<p><b>Fixes, measured one at a time.</b> (1) Initialize codes from encoder outputs or k-means on a batch. (2) Restart codes whose running usage falls below a threshold with random encoder outputs of the current batch (Jukebox). (3) Factorized, ℓ2-normalized lookup in 8–32 dimensions (ViT-VQGAN: 4% → 96% usage). (4) Check the commitment weight (≈0.25) and EMA decay (0.99). (5) If the codebook still collapses, use FSQ (e.g. [8, 8, 8, 5, 5, 5] for 64,000 codes) or LFQ with an entropy term.</p>
<p><b>Monitor.</b> Per-step codebook usage and perplexity, histogram of code frequencies, quantization error, reconstruction (and rFID), and above all generation quality of a small generator trained on the tokens: a larger vocabulary that the generator cannot model is not a win.</p>`,
    must: ["Identifies codebook collapse / dead codes and its mechanism", "At least three concrete fixes", "Monitoring of usage or perplexity"],
    nice: ["Converts perplexity into bits per token", "Mentions FSQ/LFQ as structural fixes"],
    senior: ["Evaluates tokenizer by downstream generation, not only reconstruction", "Changes one thing at a time with a measurement"],
    flags: ["Suggests only training longer", "Raises K further as the fix"],
    follow: ["Why do only codes on the codebook's convex hull win for distant inputs?", "Does EMA alone fix dead codes?", "How would you pick K for a fixed generator budget?"] },
  { id: "tokdesign", code: "S", label: "System design", diff: 3,
    prompt: "Design the image tokenizer for an autoregressive text-to-image model that must produce 512 × 512 images, given a generator budget fixed at about 1,024 positions per image. Choose quantizer, downsampling or token count, losses and evaluation, and give the bit budget.",
    model: `<p><b>Budget.</b> 1,024 positions at 512 × 512 means f = 16 for a 32 × 32 grid, or a 1D tokenizer with fewer tokens. A grid of 1,024 tokens with K = 2¹⁴ costs 14,336 bits against 6.3 M raw bits (439×).</p>
<p><b>Quantizer.</b> FSQ ([8, 8, 8, 6, 5], 15,360 codes, 13.9 bits) or LFQ for full codebook usage without auxiliary losses; a VQ codebook only with factorized ℓ2-normalized lookup and restarts. Larger vocabularies only if the generator's quality improves (MAGVIT-v2: with VQ, generation got worse past a point; with LFQ it kept improving).</p>
<p><b>Losses.</b> VQGAN recipe: L1/L2 + perceptual (LPIPS) + patch GAN with adaptive weight, GAN term switched on after the reconstruction has stabilized. Consider aligning latents with a pretrained vision encoder's features (VA-VAE's idea) to make the tokens easier to model.</p>
<p><b>Alternative.</b> A 1D tokenizer (TiTok-style) can give 128–256 tokens per image at similar reconstruction, freeing budget for a bigger generator, at the cost of losing the spatial grid that editing and inpainting use.</p>
<p><b>Evaluation.</b> rFID, PSNR/SSIM, codebook usage; then generation FID and text alignment of a small fixed generator trained on each candidate's tokens; human checks on text and faces, where tokenizers fail first.</p>`,
    must: ["Computes tokens and bits for the chosen setting", "Chooses a quantizer with a reason (usage, simplicity)", "Perceptual + adversarial losses"],
    nice: ["Considers a 1D tokenizer", "Mentions feature-aligned latents"],
    senior: ["Evaluates by downstream generation at a fixed budget", "Names failure modes (text, faces, fine detail) and the fidelity trade-off"],
    flags: ["Chooses by reconstruction alone", "Ignores the sequence-length budget"],
    follow: ["How does the choice change for a masked (MaskGIT-style) generator?", "What would you do for document images?", "How many bits per image does TiTok-L-32 use?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss β-VAE and Locatello et al. (2019): what β-VAE claimed, why the objective cannot guarantee disentanglement, what Locatello et al. proved and found, and what a practitioner should take from it.",
    model: `<p><b>β-VAE (Higgins et al., ICLR 2017).</b> Weights the KL by β > 1 as the Lagrangian of a capacity constraint; on a 2D-shapes dataset with known factors, β = 4 scored 99.2% on their metric against 61.6% for a VAE and 73.5% for InfoGAN, with blurrier reconstructions as the price.</p>
<p><b>Why no guarantee.</b> The isotropic prior and the KL are invariant to rotations of z: rotate codes and the decoder's input, and nothing in the objective changes. Only side effects (the diagonal posterior, optimization) favour axis alignment; in the linear case, the diagonal posterior is what selects the principal axes.</p>
<p><b>Locatello et al.</b> Proved that without inductive biases on models and data, unsupervised disentanglement is impossible: infinitely many entangled models give the same marginal. Trained more than 12,000 models of six methods on seven datasets: seeds and hyperparameters mattered more than the method; good models could not be selected without ground truth; more disentanglement did not reliably reduce downstream sample complexity.</p>
<p><b>Takeaway.</b> State the inductive biases and supervision; use weak supervision or a few labels if you need interpretable factors; evaluate across seeds and datasets.</p>`,
    must: ["β as a KL weight / capacity constraint", "Rotation invariance argument", "Locatello's impossibility result and seed finding"],
    nice: ["Numbers from either paper", "Blur trade-off at high β"],
    senior: ["Practical recommendation (supervision, seeds, model selection)", "Links to the linear VAE's diagonal posterior"],
    flags: ["Claims β-VAE guarantees disentanglement", "Ignores model selection without labels"],
    follow: ["What inductive bias could make disentanglement identifiable?", "How would you evaluate disentanglement without ground-truth factors?", "Does β > 1 still give a bound on log p(x)?"] }
];

Course.lesson({
  id: "m13-l02",
  setup() {
    Elbo.init(); Grad.init(); Vq.init(); Tok.init();
    Course.onTheme(() => { PAL = {}; Elbo.render(); Grad.render(); Vq.render(); Tok.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});

})();
