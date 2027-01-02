/* Lesson 15.11 · 3D generation */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 1) => isFinite(v) ? (100 * v).toFixed(d) + "%" : "–";
const f2 = (v) => isFinite(v) ? v.toFixed(2) : "–";
const f3 = (v) => isFinite(v) ? v.toFixed(3) : "–";
const grp = (v) => Math.round(v).toLocaleString("en-US");
const sig3 = (v) => { if (!isFinite(v)) return "–"; if (v === 0) return "0"; const a = Math.abs(v); if (a >= 1e6) { const e = Math.floor(Math.log10(a)); return (v / Math.pow(10, e)).toFixed(2) + " × 10" + String(e).replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]); } if (a >= 100) return grp(v); if (a >= 1) return v.toFixed(a >= 10 ? 1 : 2); return v.toPrecision(2); };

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

/* ================= Score distillation on module 13's shared 2D toy ================= */
/* The block between G11CORE-BEGIN and G11CORE-END is the exact code that produced the lesson's measured numbers in Node. */
/* G11CORE-BEGIN */
/* seeded random numbers: uniform and Gaussian (as in lessons 3.7, 13.3, 13.6 and 13.8) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* The shared 2D toy of module 13, copied from lesson 13.8's script (ld8* functions, same definitions):
   a ring of 8 Gaussians, radius 2, sd 0.1. Two classes as in 13.8: class A = modes 1-4 (0°, 45°, 90°, 135°),
   class B = modes 5-8. The "prompt" here is class A, so the target is 25% on each of modes 1-4. */
const TOY_SD = 0.1, TOY_R = 0.3;
const G11_C = []; for (let k = 0; k < 8; k++) G11_C.push([2 * Math.cos(k * Math.PI / 4), 2 * Math.sin(k * Math.PI / 4)]);
const G11_LAB = G11_C.map((c, k) => (k <= 3 ? 0 : 1));
const G11_TARGET = G11_LAB.map(l => (l === 0 ? 0.25 : 0));
/* g11ModeHist: the module's per-mode frequency histogram (13.3's gn3ModeHist, 13.8's ld8ModeHist).
   Each sample goes to its nearest centre if it lies within 0.3 (3 sd) of it, otherwise to the "outside all modes" bin.
   tv = 0.5 * (sum_k |share[k] - 1/K| + outside); modes = number of k with share[k] >= 0.01; good = 1 - outside. */
function g11ModeHist(pts, centres) {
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
/* TV distance against a non-uniform target (13.8's ld8TvTo), outside bin included with target 0 */
function g11TvTo(h, target) { let tv = h.outside; for (let k = 0; k < h.share.length; k++) tv += Math.abs(h.share[k] - target[k]); return tv / 2; }
/* diversity inside modes (new in this lesson): for each mode holding at least 2 particles, the per-coordinate RMS distance
   of its particles to THEIR OWN mean ("within"), and the distance of that mean from the mode's true centre ("offset");
   both averaged over the particles in modes. Target samples: within about 0.097 (13.6's value), offset about 0. */
function g11Within(P) {
  const K = 8, sx = new Float64Array(K), sy = new Float64Array(K), cnt = new Float64Array(K), who = [];
  for (let i = 0; i < P.length / 2; i++) {
    const x = P[2 * i], y = P[2 * i + 1]; let best = -1, bd = TOY_R * TOY_R;
    for (let k = 0; k < K; k++) { const d = (x - G11_C[k][0]) ** 2 + (y - G11_C[k][1]) ** 2; if (d <= bd) { bd = d; best = k; } }
    who.push(best); if (best >= 0) { sx[best] += x; sy[best] += y; cnt[best]++; }
  }
  let ss = 0, off = 0, n = 0;
  for (let i = 0; i < who.length; i++) {
    const k = who[i]; if (k < 0 || cnt[k] < 2) continue;
    const mx = sx[k] / cnt[k], my = sy[k] / cnt[k];
    ss += (P[2 * i] - mx) ** 2 + (P[2 * i + 1] - my) ** 2; off += Math.hypot(mx - G11_C[k][0], my - G11_C[k][1]); n++;
  }
  return n ? { within: Math.sqrt(ss / n / 2), offset: off / n } : { within: NaN, offset: NaN };
}
/* DDPM's linear schedule (beta 1e-4 to 0.02, T = 1,000), as 13.8's LD8_ABAR: abar at integer step t */
const G11_ABAR = (function () { const a = new Float64Array(1001); a[0] = 1; for (let t = 1; t <= 1000; t++) a[t] = a[t - 1] * (1 - (1e-4 + (0.02 - 1e-4) * (t - 1) / 999)); return a; })();
/* The exact noise prediction of a Gaussian mixture noised to abar, copied from 13.8's ld8Eps:
   component k becomes N(sqrt(abar) mu_k, (abar sd^2 + 1 - abar) I); the score is sum_k r_k(x) (sqrt(abar) mu_k - x)/v,
   with r_k the responsibilities, and eps = -sqrt(1 - abar) * score. Writes eps into out[o], out[o + 1]. */
const G11_BUF = { lw: new Float64Array(512) };
function g11Eps(C, wk, sd, ab, x, y, out, o) {
  const sa = Math.sqrt(ab), v = ab * sd * sd + 1 - ab, K = C.length; let mx = -Infinity;
  if (G11_BUF.lw.length < K) G11_BUF.lw = new Float64Array(K);
  const lw = G11_BUF.lw;
  for (let k = 0; k < K; k++) { if (wk[k] <= 0) { lw[k] = -Infinity; continue; } const dx = x - sa * C[k][0], dy = y - sa * C[k][1]; lw[k] = Math.log(wk[k]) - (dx * dx + dy * dy) / (2 * v); if (lw[k] > mx) mx = lw[k]; }
  let Z = 0, mxs = 0, mys = 0;
  for (let k = 0; k < K; k++) { if (lw[k] === -Infinity) continue; const w = Math.exp(lw[k] - mx); Z += w; mxs += w * sa * C[k][0]; mys += w * sa * C[k][1]; }
  const s1 = Math.sqrt(1 - ab) / v;
  out[o] = -s1 * (mxs / Z - x); out[o + 1] = -s1 * (mys / Z - y);
}
/* VSD's second score, computed exactly: the noised distribution of n particles (point masses, weight 1/n) is a mixture of
   n Gaussians N(sqrt(abar) theta_j, (1 - abar) I); this is its noise prediction at (x, y). ProlificDreamer has to LEARN it
   (a LoRA of the pretrained model trained on the current renders); on the toy it has a closed form. */
function g11EpsParticles(P, n, ab, x, y, out, o) {
  const sa = Math.sqrt(ab), v = 1 - ab; let mx = -Infinity;
  if (G11_BUF.lw.length < n) G11_BUF.lw = new Float64Array(n);
  const lw = G11_BUF.lw, inv = 1 / (2 * v);
  for (let k = 0; k < n; k++) { const dx = x - sa * P[2 * k], dy = y - sa * P[2 * k + 1]; const l = -(dx * dx + dy * dy) * inv; lw[k] = l; if (l > mx) mx = l; }
  let Z = 0, mxs = 0, mys = 0;
  for (let k = 0; k < n; k++) { const w = Math.exp(lw[k] - mx); Z += w; mxs += w * P[2 * k]; mys += w * P[2 * k + 1]; }
  const s1 = Math.sqrt(1 - ab) / v;
  out[o] = -s1 * (sa * mxs / Z - x); out[o + 1] = -s1 * (sa * mys / Z - y);
}
/* Score distillation of n particles. The "renderer" is the identity (each particle is its own 2D "image"), so dx/dtheta = I.
   Per step and particle: t ~ U{20..980} (DreamFusion's U(0.02, 0.98)), or U{20..500} in the second half with anneal
   (ProlificDreamer's schedule); z = sqrt(abar) x + sqrt(1 - abar) eps; guided eps~ = eps_u + w (eps_c - eps_u)
   (13.8's convention: w = 1 is the plain conditional model); gradient w(t) (eps~ - eps) for SDS, w(t) (eps~ - eps_q) for VSD,
   with uniform weighting w(t) = 1 (DreamFusion reports it performs like sigma^2). Plain gradient steps, learning rate
   decaying linearly from lr to 0. Particles start from N(0, I). */
function g11Distill(o) {
  o = Object.assign({ method: "sds", w: 1, n: 240, steps: 600, lr: 0.02, seed: 1, anneal: 0 }, o);
  const u = rngU(o.seed * 7919 + 17), g = gauss(u), n = o.n, P = new Float64Array(2 * n);
  for (let i = 0; i < 2 * n; i++) P[i] = g();
  return { P, u, g, o, s: 0 };
}
function g11DistillSteps(st, k) {
  const { P, u, g, o } = st, n = o.n, e = new Float64Array(6), G = new Float64Array(2 * n);
  const wc = G11_TARGET, wu = G11_LAB.map(() => 1 / 8);
  const end = Math.min(o.steps, st.s + k);
  for (let s = st.s; s < end; s++) {
    const tmax = (o.anneal && s >= o.steps / 2) ? 500 : 980;
    for (let i = 0; i < n; i++) {
      const t = 20 + Math.floor(u() * (tmax - 20 + 1)), ab = G11_ABAR[t], sa = Math.sqrt(ab), sb = Math.sqrt(1 - ab);
      const ex = g(), ey = g(), zx = sa * P[2 * i] + sb * ex, zy = sa * P[2 * i + 1] + sb * ey;
      g11Eps(G11_C, wu, TOY_SD, ab, zx, zy, e, 0); g11Eps(G11_C, wc, TOY_SD, ab, zx, zy, e, 2);
      const gx = e[0] + o.w * (e[2] - e[0]), gy = e[1] + o.w * (e[3] - e[1]);
      let rx = ex, ry = ey;
      if (o.method === "vsd") { g11EpsParticles(P, n, ab, zx, zy, e, 4); rx = e[4]; ry = e[5]; }
      G[2 * i] = gx - rx; G[2 * i + 1] = gy - ry;
    }
    const lr = o.lr * (1 - s / o.steps);
    for (let i = 0; i < 2 * n; i++) P[i] -= lr * G[i];
  }
  st.s = end;
  return st.s >= o.steps;
}
function g11RunDistill(o) { const st = g11Distill(o); while (!g11DistillSteps(st, 100)); return st.P; }
/* 13.8's guided DDIM sampler (ld8Guided, exact model) on 100 EDM-spaced levels: what the same guided score gives when it is
   SAMPLED from noise instead of distilled into particles. */
function g11Levels(nS, smax, smin) {
  const rho = 7, a = Math.pow(smax, 1 / rho), b = Math.pow(smin, 1 / rho), L = [];
  for (let i = 0; i < nS; i++) { const s = Math.pow(a + (nS > 1 ? i / (nS - 1) : 0) * (b - a), rho); L.push({ s, ab: 1 / (1 + s * s) }); }
  L.push({ s: 0, ab: 1 });
  return L;
}
function g11Sample(o) {
  o = Object.assign({ w: 1, n: 240, nS: 100, seed: 1 }, o);
  const L = g11Levels(o.nS, 157, 0.002), wc = G11_TARGET, wu = G11_LAB.map(() => 1 / 8);
  const g = gauss(rngU(o.seed * 7919 + 11)), pts = new Float64Array(2 * o.n), e = new Float64Array(4);
  for (let i = 0; i < 2 * o.n; i++) pts[i] = g();
  for (let j = 0; j < o.nS; j++) {
    const ab = L[j].ab, abp = L[j + 1].ab, ra = Math.sqrt(ab), rb = Math.sqrt(1 - ab), rap = Math.sqrt(abp), rbp = Math.sqrt(1 - abp);
    for (let i = 0; i < o.n; i++) {
      const x = pts[2 * i], y = pts[2 * i + 1];
      g11Eps(G11_C, wc, TOY_SD, ab, x, y, e, 2); g11Eps(G11_C, wu, TOY_SD, ab, x, y, e, 0);
      const ex = e[0] + o.w * (e[2] - e[0]), ey = e[1] + o.w * (e[3] - e[1]);
      const x0x = (x - rb * ex) / ra, x0y = (y - rb * ey) / ra;
      pts[2 * i] = rap * x0x + rbp * ex; pts[2 * i + 1] = rap * x0y + rbp * ey;
    }
  }
  return pts;
}
/* the widget's measures, against the class-A target */
function g11Stats(P) {
  const h = g11ModeHist(P, G11_C); let onA = 0, aModes = 0, bModes = 0;
  for (let k = 0; k < 8; k++) { if (G11_LAB[k] === 0) { onA += h.share[k]; if (h.share[k] >= 0.01) aModes++; } else if (h.share[k] >= 0.01) bModes++; }
  let r = 0; for (let i = 0; i < P.length / 2; i++) r += Math.hypot(P[2 * i], P[2 * i + 1]);
  const q = g11Within(P);
  return { h, onA, aModes, bModes, tvA: g11TvTo(h, G11_TARGET), rad: r / (P.length / 2), within: q.within, offset: q.offset };
}
/* G11CORE-END */

/* ================= Widget 1: score distillation on the toy ================= */
/* g11DrawHist: the module's per-mode frequency histogram, drawn as 13.8's ld8DrawHist (viewBox 0 0 360 210) */
function g11DrawHist(svg, h, label, tgt, tv) {
  clear(svg);
  const acc = css("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
  const K = h.share.length, x0 = 34, x1 = 286, y0 = 30, y1 = 170, ox0 = 310, ox1 = 346;
  let top = Math.max(2 * Math.max(...tgt), ...h.share); top = Math.ceil(top * 100 / (top > 0.2 ? 10 : 2)) * (top > 0.2 ? 10 : 2) / 100;
  const Y = (v) => y1 - Math.min(v, top) / top * (y1 - y0), Yo = (v) => y1 - v * (y1 - y0);
  txt(svg, { x: 4, y: 14, class: "rs-t" }, (label ? label + " · " : "") + "TV to the target " + tv.toFixed(3));
  [0, top / 2, top].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 4, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, (100 * v).toFixed(0) + "%"); });
  const w = (x1 - x0) / K;
  h.share.forEach((s, k) => {
    const x = x0 + k * w;
    svgEl("rect", { x: x + w * 0.15, y: Y(s), width: w * 0.7, height: y1 - Y(s), fill: acc }, svg);
    if (tgt[k] > 0) svgEl("rect", { x: x + w * 0.08, y: Y(tgt[k]), width: w * 0.84, height: y1 - Y(tgt[k]), fill: "none", stroke: ink, "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
    else svgEl("line", { x1: x + w * 0.08, y1: y1, x2: x + w * 0.92, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
    txt(svg, { x: x + w / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, String(k + 1));
  });
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, "mode (dashed: target 25% or 0%)");
  [0, 0.5, 1].forEach(v => { svgEl("line", { x1: ox0, y1: Yo(v), x2: ox1, y2: Yo(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: ox1 + 2, y: Yo(v) + 4, class: "rs-n" }, Math.round(100 * v) + ""); });
  svgEl("rect", { x: ox0 + 6, y: Yo(h.outside), width: ox1 - ox0 - 12, height: y1 - Yo(h.outside), fill: hot }, svg);
  svgEl("line", { x1: ox0 + 2, y1: y1, x2: ox1 - 2, y2: y1, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, "out");
  txt(svg, { x: (ox0 + ox1) / 2, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, pct(h.outside, 0));
  txt(svg, { x: (ox0 + ox1) / 2, y: y0 - 6, "text-anchor": "middle", class: "rs-n" }, "%");
}
/* scatter on a square canvas covering -4..4 (particles beyond are drawn at the edge): class A modes dashed in the accent
   colour, class B modes in the hot colour; particles coloured by where they land */
function g11Scatter(cv, P, start) {
  const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
  const W = cv.width, R = 4, S = W / (2 * R), X = (v) => W / 2 + v * S, Y = (v) => W / 2 - v * S;
  ctx.fillStyle = rgba(rgbOf("--sunk"), 1); ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = rgba(rgbOf("--line"), 1); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(-R), Y(0)); ctx.lineTo(X(R), Y(0)); ctx.moveTo(X(0), Y(-R)); ctx.lineTo(X(0), Y(R)); ctx.stroke();
  ctx.beginPath(); ctx.arc(X(0), Y(0), 2 * S, 0, 2 * Math.PI); ctx.stroke();
  const cA = rgbOf("--accent"), cB = rgbOf("--hot"), cI = rgbOf("--ink");
  ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
  G11_C.forEach((c, k) => { ctx.strokeStyle = rgba(G11_LAB[k] === 0 ? cA : cB, 0.9); ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), TOY_R * S, 0, 2 * Math.PI); ctx.stroke(); });
  ctx.setLineDash([]);
  if (start) { ctx.fillStyle = rgba(cI, 0.18); for (let i = 0; i < start.length / 2; i++) ctx.fillRect(X(Math.max(-3.95, Math.min(3.95, start[2 * i]))) - 1, Y(Math.max(-3.95, Math.min(3.95, start[2 * i + 1]))) - 1, 2, 2); }
  const fA = rgba(cA, 0.75), fB = rgba(cB, 0.75), fO = rgba(cI, 0.6);
  for (let i = 0; i < P.length / 2; i++) {
    const x = P[2 * i], y = P[2 * i + 1]; let best = -1, bd = TOY_R * TOY_R;
    for (let k = 0; k < 8; k++) { const d = (x - G11_C[k][0]) ** 2 + (y - G11_C[k][1]) ** 2; if (d <= bd) { bd = d; best = k; } }
    ctx.fillStyle = best < 0 ? fO : (G11_LAB[best] === 0 ? fA : fB);
    const px = Math.max(-3.93, Math.min(3.93, x)), py = Math.max(-3.93, Math.min(3.93, y));
    ctx.fillRect(X(px) - 2, Y(py) - 2, 4, 4);
  }
}

const Sd = (function () {
  const WS = [1, 2, 3, 7.5, 100];
  let method = "sds", wi = 0, anneal = 0, st = null, raf = 0, start = null, last = null;
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function init() {
    segInit("g11SdM", "0", (v) => { method = ["sds", "vsd", "sample"][v]; run(); });
    segInit("g11SdW", "0", (v) => { wi = +v; run(); });
    segInit("g11SdT", "0", (v) => { anneal = +v; run(); });
    $("#g11SdRun").addEventListener("click", run);
    Course.onCleanup(stop);
    run();
  }
  function run() {
    stop();
    const w = WS[wi];
    $("#g11SdT").querySelectorAll("button").forEach(b => { b.disabled = method === "sample"; });
    if (method === "sample") { st = null; start = null; last = g11Sample({ w }); render(true); return; }
    st = g11Distill({ method, w, anneal: anneal ? 0.5 : 0 }); start = st.P.slice();
    const perFrame = method === "vsd" ? 12 : 30;
    const tick = () => {
      const done = g11DistillSteps(st, perFrame); last = st.P;
      render(done);
      raf = done ? 0 : requestAnimationFrame(tick);
    };
    if (typeof requestAnimationFrame === "function") raf = requestAnimationFrame(tick);
    else { while (!g11DistillSteps(st, 100)); last = st.P; render(true); }
  }
  function render(done) {
    if (!last) return;
    const w = WS[wi], s = g11Stats(last);
    g11Scatter($("#g11SdCv"), last, start);
    g11DrawHist($("#g11SdH"), s.h, method === "sample" ? "sampled" : (done ? "after 600 steps" : "step " + (st ? st.s : 0)), G11_TARGET, s.tvA);
    const name = method === "sds" ? "SDS" : (method === "vsd" ? "VSD (exact particle score)" : "DDIM sampling (13.8)");
    $("#g11SdRes").innerHTML = resHTML([
      ["In class-A modes", pct(s.onA), "class-A modes with ≥ 1%: " + s.aModes + " of 4; class-B modes: " + s.bModes + " of 4"],
      ["TV to the class-A target", f3(s.tvA), "target: 25% on each of modes 1–4"],
      ["Spread inside a mode", f3(s.within), "target samples: about 0.097"],
      ["Mode mean off centre", f3(s.offset), "distance of each mode's particle mean from its true centre"],
      ["Mean distance from origin", f2(s.rad), "the modes sit at 2.00"],
      ["Method", name + ", w = " + w, method === "sample" ? "100 levels from noise, 240 samples" : (st ? "step " + st.s + " of 600 · 240 particles · t " + (anneal ? "U(0.02, 0.98), then U(0.02, 0.5)" : "U(0.02, 0.98)") : "")]
    ]);
  }
  return { init, render: () => render(!raf) };
})();

/* ================= Widget 2: representation calculator ================= */
/* Surface cells at grid resolution N: TRELLIS reports about 20K active voxels on average at 64³ (its table 3, L = 20K);
   a surface has area ∝ N², so L(N) = 20,000 (N/64)². This scaling is this lesson's assumption, labelled in the widget. */
const G11_L64 = 20000;
const g11Surface = (N) => G11_L64 * (N / 64) * (N / 64);
/* parametric rows: values stored (numbers), tokens if the representation were a transformer's sequence, and notes */
function g11RepRows(N, C) {
  const L = g11Surface(N);
  return [
    { k: "dense", name: "Dense voxel grid, C channels", vals: N * N * N * C, tok: N * N * N, render: "ray-march: 8-cell trilinear reads per sample", edit: "easy (local), but memory ∝ N³", gen: "3D U-Net; 3D-GAN at 64³" },
    { k: "tri", name: "Triplane, C channels", vals: 3 * N * N * C, tok: 3 * N * N, render: "per sample: 3 bilinear reads (12 texels) + small MLP", edit: "hard: one texel affects a whole line of space", gen: "2D generators and transformers (EG3D, LRM)" },
    { k: "sparse", name: "Sparse surface latent, C channels", vals: L * (C + 3), tok: L, render: "decode first (to Gaussians, a field or a mesh)", edit: "local: change the voxels you touch", gen: "sparse transformers (TRELLIS)" },
    { k: "mesh", name: "Mesh, one vertex per surface cell", vals: L * 3 + 2 * L * 3, tok: NaN, render: "rasterize: the cheapest, every engine reads it", edit: "the standard for artists, but topology is discrete", gen: "hard to generate directly (variable size and connectivity)" }
  ];
}
/* fixed rows from the papers (values = numbers stored) */
const G11_PUB = [
  { name: "Point-E point cloud", vals: 4096 * 6, note: "4,096 points × (xyz + RGB)", src: "Point-E, 2022" },
  { name: "LGM Gaussians", vals: 65536 * 14, note: "4 views × 128² = 65,536 Gaussians × 14 values", src: "LGM, 2024" },
  { name: "LRM triplane", vals: 3 * 64 * 64 * 80, note: "3 planes × 64² × 80 channels", src: "LRM, 2023" },
  { name: "EG3D triplane", vals: 3 * 256 * 256 * 32, note: "3 planes × 256² × 32 channels", src: "EG3D, 2022" },
  { name: "Shap-E latent", vals: 1024 * 1024, note: "1,024 × 1,024: the weights of an implicit MLP", src: "Shap-E, 2023" },
  { name: "CLAY vector set", vals: 2048 * 64, note: "up to 2,048 tokens × 64 channels", src: "CLAY, 2024" },
  { name: "TRELLIS structured latent", vals: G11_L64 * 8, note: "≈ 20K active voxels of 64³ × 8 channels (+ coordinates)", src: "TRELLIS, 2025" },
  { name: "TRELLIS.2 latent at 1024³", vals: 9600 * 32, note: "≈ 9.6K tokens × 32 channels, shape and PBR material", src: "TRELLIS.2, 2025" }
];
const Rp = (function () {
  const NS = [32, 64, 128, 256, 512, 1024], CS = [1, 4, 8, 32];
  let ni = 1, ci = 2;
  function init() {
    segInit("g11RpN", "1", (v) => { ni = v; render(); }); segInit("g11RpC", "2", (v) => { ci = v; render(); });
    render();
  }
  function render() {
    const N = NS[ni], C = CS[ci];
    const rows = g11RepRows(N, C), mb = (v) => v * 2 / 1048576;
    const maxV = Math.max(...rows.map(r => r.vals), ...G11_PUB.map(r => r.vals));
    const bar = (v) => `<span class="g11-bar"><span style="width:${Math.max(1, 100 * Math.log10(Math.max(v, 1)) / Math.log10(maxV)).toFixed(1)}%"></span></span>`;
    let h = `<table class="g11-tab"><thead><tr><th>At N = ${grp(N)}, C = ${C}</th><th class="num">Numbers stored</th><th class="num">MB at fp16</th><th class="num">Tokens</th><th>Size (log scale)</th></tr></thead><tbody>`;
    rows.forEach(r => { h += `<tr><td>${r.name}</td><td class="num">${sig3(r.vals)}</td><td class="num">${sig3(mb(r.vals))}</td><td class="num">${isFinite(r.tok) ? sig3(r.tok) : "–"}</td><td>${bar(r.vals)}</td></tr>`; });
    h += `<tr class="g11-sub"><td colspan="5">Published sizes (fixed; independent of the sliders)</td></tr>`;
    G11_PUB.forEach(r => { h += `<tr><td>${r.name} <span class="muted small">(${r.src})</span></td><td class="num">${sig3(r.vals)}</td><td class="num">${sig3(mb(r.vals))}</td><td class="num muted">${r.note}</td><td>${bar(r.vals)}</td></tr>`; });
    h += "</tbody></table>";
    $("#g11RpTab").innerHTML = h;
    let q = `<table class="g11-tab g11-qual"><thead><tr><th>Representation</th><th>To render</th><th>To edit</th><th>To generate</th></tr></thead><tbody>`;
    rows.forEach(r => { q += `<tr><td>${r.name.split(",")[0]}</td><td>${r.render}</td><td>${r.edit}</td><td>${r.gen}</td></tr>`; });
    q += `<tr><td>3D Gaussians</td><td>splat: sort and blend, real time (15.9)</td><td>move or delete splats; no surface</td><td>per-pixel Gaussians (LGM) or decoded from latents</td></tr>`;
    q += "</tbody></table>";
    $("#g11RpQual").innerHTML = q;
    const d = rows[0], s = rows[2], t = rows[1];
    $("#g11RpRes").innerHTML = resHTML([
      ["Dense ÷ triplane", (d.vals / t.vals).toFixed(1) + "×", "= N / 3: the triplane grows as N², the grid as N³"],
      ["Dense ÷ sparse surface latent", (d.vals / s.vals).toFixed(1) + "×", "active cells " + sig3(s.tok) + " of " + sig3(d.tok) + " (" + pct(s.tok / d.tok, 1) + ")"],
      ["Attention pairs, dense ÷ sparse", sig3((d.tok / s.tok) ** 2) + "×", "if every cell were a token: " + sig3(d.tok ** 2) + " against " + sig3(s.tok ** 2) + " pairs"]
    ]);
  }
  return { init, render };
})();

/* ================= Widget 3: multi-view consistency check on the shared room ================= */
/* G11GEO-BEGIN */
/* small linear algebra, copied from lesson 15.1's script (hand-written, tested there and here in Node) */
const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; };
const mv = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const tr = (A) => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);
const skew = (t) => [[0, -t[2], t[1]], [t[2], 0, -t[0]], [-t[1], t[0], 0]];
const inv3 = (M) => { const [a, b, c] = M[0], [d, e, f] = M[1], [g, h, i] = M[2]; const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g; const det = a * A + b * B + c * C; return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]]; };
/* one-sided Jacobi SVD (15.1's svd) */
function svd(Ain) {
  const m = Ain.length, n = Ain[0].length, A = Ain.map(r => r.slice());
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  let fro = 0; for (const r of A) for (const v of r) fro += v * v;
  const tiny = 1e-30 * fro;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      let a = 0, b = 0, g = 0;
      for (let i = 0; i < m; i++) { a += A[i][p] * A[i][p]; b += A[i][q] * A[i][q]; g += A[i][p] * A[i][q]; }
      if (a < tiny && a > 0) { for (let i = 0; i < m; i++) A[i][p] = 0; continue; }
      if (b < tiny && b > 0) { for (let i = 0; i < m; i++) A[i][q] = 0; continue; }
      if (g === 0 || a < tiny || b < tiny || Math.abs(g) <= 1e-15 * Math.sqrt(a * b)) continue;
      off = Math.max(off, Math.abs(g) / Math.sqrt(a * b));
      const zeta = (b - a) / (2 * g), tt = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
      const c = 1 / Math.sqrt(1 + tt * tt), s = c * tt;
      for (let i = 0; i < m; i++) { const x = A[i][p], y = A[i][q]; A[i][p] = c * x - s * y; A[i][q] = s * x + c * y; }
      for (let i = 0; i < n; i++) { const x = V[i][p], y = V[i][q]; V[i][p] = c * x - s * y; V[i][q] = s * x + c * y; }
    }
    if (off < 1e-14) break;
  }
  const S = []; for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < m; i++) s += A[i][j] * A[i][j]; S.push(Math.sqrt(s)); }
  const idx = S.map((s, i) => i).sort((i, j) => S[j] - S[i]);
  return { S: idx.map(i => S[i]), V: V.map(r => idx.map(i => r[i])), U: A.map(r => idx.map(i => (S[i] > 0 ? r[i] / S[i] : 0))) };
}
/* ================= shared room (module 15) =================
   Copied unchanged from lesson 15.1's script (block "shared room (module 15)").
   World frame in metres, right-handed: y up, z pointing from the 0° camera into the room,
   so x points to the 0° camera's LEFT. Ground plane y = 0.
   Boxes: centre x, z on the ground; w (along x) × h (height) × d (along z); colour variable.
   (C uses --hot: the theme has no --warn variable.)
   Cameras: 640 × 480 px, 60° horizontal FOV, f = 320 / tan 30° ≈ 554.26 px, principal point (320, 240),
   no skew, no distortion; height 1.5 m; on an arc of radius 5 m around (0, 0.5, 5.0), looking at it,
   at azimuths −30°, −15°, 0°, 15°, 30° (0° is the camera at (0, 1.5, 0); positive azimuth turns
   counter-clockwise seen from above, i.e. to the 0° camera's right).
   Projection code converts to OpenCV camera axes (x right, y down, z forward): X_cam = R X_world + t. */
const ROOM = {
  boxes: [
    { n: "A", x: -1.5, z: 4.0, w: 0.8, h: 0.8, d: 0.8, c: "--accent" },
    { n: "B", x: 0.0, z: 5.0, w: 1.0, h: 1.6, d: 0.6, c: "--good" },
    { n: "C", x: 1.6, z: 4.5, w: 0.6, h: 0.4, d: 0.6, c: "--hot" },
    { n: "D", x: -0.4, z: 6.5, w: 1.2, h: 0.6, d: 1.2, c: "--bad" },
    { n: "E", x: 0.9, z: 3.2, w: 0.4, h: 1.0, d: 0.4, c: "--muted" }
  ],
  W: 640, H: 480, hfov: 60, camH: 1.5, radius: 5, target: [0, 0.5, 5.0], azimuths: [-30, -15, 0, 15, 30]
};
const focalFromFov = (W, hfovDeg) => (W / 2) / Math.tan(hfovDeg / 2 * D2R);
const Kmat = (f, cx, cy) => [[f, 0, cx], [0, f, cy], [0, 0, 1]];
const F_ROOM = focalFromFov(ROOM.W, ROOM.hfov), K_ROOM = Kmat(F_ROOM, 320, 240);
function arcCenter(azDeg, h = ROOM.camH, r = ROOM.radius) { const a = azDeg * D2R, T = ROOM.target; return [T[0] - r * Math.sin(a), h, T[2] - r * Math.cos(a)]; }
/* look-at in OpenCV axes: the rows of R are the camera's x (right), y (down), z (forward) axes in world coordinates; t = −R C */
function lookAt(C, target) {
  const z = unit(sub(target, C)), x = unit(cross([0, -1, 0], z)), y = cross(z, x);
  const R = [x, y, z]; return { R, t: mv(R, C).map(v => -v), C };
}
const toCam = (cam, X) => { const c = mv(cam.R, X); return [c[0] + cam.t[0], c[1] + cam.t[1], c[2] + cam.t[2]]; };
const pix = (K, Xc) => ({ u: K[0][0] * Xc[0] / Xc[2] + K[0][1] * Xc[1] / Xc[2] + K[0][2], v: K[1][1] * Xc[1] / Xc[2] + K[1][2], z: Xc[2] });
const project = (K, cam, X) => pix(K, toCam(cam, X));
function boxCorners(b) { const out = []; for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) out.push([b.x + sx * b.w / 2, sy * b.h, b.z + sz * b.d / 2]); return out; }
function boxFaces(b) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, h = b.h;
  return [
    [[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]],
    [[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], [[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]],
    [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]]
  ];
}
/* relative pose of camera 2 w.r.t. camera 1 (X2 = R X1 + t), E = [t]× R, F = K2^−T E K1^−1 (15.1) */
function relPose(c1, c2) { const R = mm(c2.R, tr(c1.R)); const Rt1 = mv(R, c1.t); return { R, t: [c2.t[0] - Rt1[0], c2.t[1] - Rt1[1], c2.t[2] - Rt1[2]] }; }
const fundamental = (K1, K2, E) => mm(mm(tr(inv3(K2)), E), inv3(K1));
const Pmat = (K, R, t) => { const KR = mm(K, R), Kt = mv(K, t); return KR.map((r, i) => [r[0], r[1], r[2], Kt[i]]); };
/* symmetric epipolar distance in pixels, averaged over the two images (15.1's epiDist) */
function epiDist(F, a, b) {
  const l2x = F[0][0] * a[0] + F[0][1] * a[1] + F[0][2], l2y = F[1][0] * a[0] + F[1][1] * a[1] + F[1][2], l2z = F[2][0] * a[0] + F[2][1] * a[1] + F[2][2];
  const l1x = F[0][0] * b[0] + F[1][0] * b[1] + F[2][0], l1y = F[0][1] * b[0] + F[1][1] * b[1] + F[2][1];
  const e = Math.abs(b[0] * l2x + b[1] * l2y + l2z);
  return 0.5 * (e / Math.hypot(l2x, l2y) + e / Math.hypot(l1x, l1y));
}
/* n-view linear (DLT) triangulation: 15.1's two-view DLT with two rows per view */
function triangulateN(Ps, pts) {
  const rows = [];
  Ps.forEach((P, i) => { const a = pts[i]; rows.push([0, 1, 2, 3].map(j => a[0] * P[2][j] - P[0][j])); rows.push([0, 1, 2, 3].map(j => a[1] * P[2][j] - P[1][j])); });
  const X = svd(rows).V.map(r => r[3]);
  return [X[0] / X[3], X[1] / X[3], X[2] / X[3]];
}
const G11_CAMS = ROOM.azimuths.map(a => lookAt(arcCenter(a), ROOM.target));
const G11_P = G11_CAMS.map(c => Pmat(K_ROOM, c.R, c.t));
const G11_F = {};
for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) { const rp = relPose(G11_CAMS[i], G11_CAMS[j]); G11_F[i + "" + j] = fundamental(K_ROOM, K_ROOM, mm(skew(rp.t), rp.R)); }
/* The "generated" views: every view shows the shared room exactly, except the edited view, where one box is drawn moved
   sideways (world x), moved up (world y) or scaled about its footprint's centre by (1 + m). Matches are the 8 corners of each
   box (as a perfect matcher would return them, occlusion ignored), with Gaussian pixel noise of 0.5 px (seed 1).
   The cameras are the ones the generator was asked for, so F is known exactly. */
function g11EditedBox(b, kind, m) {
  if (kind === "scale") return Object.assign({}, b, { w: b.w * (1 + m), h: b.h * (1 + m), d: b.d * (1 + m) });
  if (kind === "y") return Object.assign({}, b, { y0: m });
  return Object.assign({}, b, { x: b.x + m });
}
function g11Corners(b) { const y0 = b.y0 || 0; return boxCorners(b).map(X => [X[0], X[1] + y0, X[2]]); }
function g11Observe(o) {
  const g = gauss(rngU(o.seed || 1)), noise = o.noise == null ? 0.5 : o.noise;
  return G11_CAMS.map((cam, v) => ROOM.boxes.map(b => {
    const bb = (v === o.view && b.n === o.box) ? g11EditedBox(b, o.kind, o.m) : b;
    return g11Corners(bb).map(X => { const p = project(K_ROOM, cam, X); return { u: p.u + noise * g(), v: p.v + noise * g(), z: p.z }; });
  }));
}
const g11Vis = (p) => p.z > 0 && p.u >= 0 && p.u <= ROOM.W && p.v >= 0 && p.v <= ROOM.H;
/* Test 1: for every pair of views, the symmetric epipolar distance of every corner seen in both (15.1's test).
   Test 2: for every view, triangulate each corner from the OTHER views (n-view DLT) and reproject it into this view. */
function g11Check(o) {
  const obs = g11Observe(o), B = ROOM.boxes.length;
  const pairs = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    const F = G11_F[i + "" + j], per = [];
    for (let b = 0; b < B; b++) { let mx = 0, n = 0; for (let c = 0; c < 8; c++) { const a = obs[i][b][c], q = obs[j][b][c]; if (g11Vis(a) && g11Vis(q)) { mx = Math.max(mx, epiDist(F, [a.u, a.v], [q.u, q.v])); n++; } } per.push(n ? mx : NaN); }
    pairs.push({ i, j, per });
  }
  const rep = [];
  for (let v = 0; v < 5; v++) {
    const per = [];
    for (let b = 0; b < B; b++) {
      let mx = 0, n = 0;
      for (let c = 0; c < 8; c++) {
        if (!g11Vis(obs[v][b][c])) continue;
        const Ps = [], pts = [];
        for (let w = 0; w < 5; w++) if (w !== v && g11Vis(obs[w][b][c])) { Ps.push(G11_P[w]); pts.push([obs[w][b][c].u, obs[w][b][c].v]); }
        if (Ps.length < 2) continue;
        const X = triangulateN(Ps, pts), p = project(K_ROOM, G11_CAMS[v], X);
        mx = Math.max(mx, Math.hypot(p.u - obs[v][b][c].u, p.v - obs[v][b][c].v)); n++;
      }
      per.push(n ? mx : NaN);
    }
    rep.push(per);
  }
  return { obs, pairs, rep };
}
/* G11GEO-END */

/* the shared room seen by a camera, drawn as 15.1's drawRoom, with a replaceable box list (for the edited view) */
function g11DrawRoom(svg, cam, boxes) {
  const W = ROOM.W, H = ROOM.H, K = K_ROOM, ink = css("--ink");
  svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk"), stroke: css("--line") }, svg);
  const g = svgEl("g", { stroke: css("--line"), "stroke-width": 1.5 }, svg);
  const seg = (A, Bp) => { let a = toCam(cam, A), b = toCam(cam, Bp); const near = 0.1; if (a[2] < near && b[2] < near) return; if (a[2] < near) { const s = (near - a[2]) / (b[2] - a[2]); a = a.map((v, i) => v + s * (b[i] - v)); } if (b[2] < near) { const s = (near - b[2]) / (a[2] - b[2]); b = b.map((v, i) => v + s * (a[i] - v)); } const p = pix(K, a), q = pix(K, b); svgEl("line", { x1: p.u, y1: p.v, x2: q.u, y2: q.v }, g); };
  for (let x = -3; x <= 3; x++) seg([x, 0, 1], [x, 0, 9]);
  for (let z = 1; z <= 9; z++) seg([-3, 0, z], [3, 0, z]);
  const faces = [];
  for (const b of boxes) for (const f of boxFaces(b)) {
    const y0 = b.y0 || 0, ps = f.map(X => project(K, cam, [X[0], X[1] + y0, X[2]]));
    if (ps.some(p => p.z <= 0.05)) continue;
    faces.push({ b, ps, zc: ps.reduce((s, p) => s + p.z, 0) / 4 });
  }
  faces.sort((p, q) => q.zc - p.zc);
  for (const f of faces) {
    const d = f.ps.map((p, i) => (i ? "L" : "M") + p.u.toFixed(1) + " " + p.v.toFixed(1)).join(" ") + "Z";
    svgEl("path", { d, fill: css(f.b.c), "fill-opacity": 0.75, stroke: ink, "stroke-width": 1.4, "stroke-linejoin": "round" }, svg);
  }
  for (const b of boxes) {
    const p = project(K, cam, [b.x, (b.y0 || 0) + b.h + 0.12, b.z - b.d / 2]);
    if (p.z > 0.05 && p.u > 0 && p.u < W && p.v > 0 && p.v < H) txt(svg, { x: p.u, y: p.v, "text-anchor": "middle" }, b.n, `fill:${ink};font-size:22px;font-weight:600`);
  }
}
/* homogeneous line clipped to the image (15.1's clipLine) */
function clipLine(l, W, H) {
  const pts = [], [a, b, c] = l, eps = 1e-9;
  if (Math.abs(b) > eps) { for (const u of [0, W]) { const v = -(a * u + c) / b; if (v >= -eps && v <= H + eps) pts.push([u, v]); } }
  if (Math.abs(a) > eps) { for (const v of [0, H]) { const u = -(b * v + c) / a; if (u >= -eps && u <= W + eps) pts.push([u, v]); } }
  const uniq = []; for (const p of pts) if (!uniq.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) uniq.push(p);
  return uniq.length >= 2 ? [uniq[0], uniq[1]] : null;
}

const Mv = (function () {
  const TH = 3, BOXES = ["A", "B", "C", "D", "E"], KINDS = ["x", "y", "scale"], KNAME = { x: "moved sideways", y: "moved up", scale: "drawn larger" };
  let box = 2, view = 2, kind = 0, partner = 0, setP = null;
  function init() {
    segInit("g11MvB", "2", (v) => { box = +v; render(); });
    segInit("g11MvV", "2", (v) => { view = +v; if (partner === view) partner = view === 0 ? 1 : 0; syncPartner(); render(); });
    segInit("g11MvK", "0", (v) => { kind = +v; render(); });
    setP = segInit("g11MvP", "0", (v) => { partner = +v; if (partner === view) { partner = view === 0 ? 1 : 0; syncPartner(); } render(); });
    $("#g11MvM").addEventListener("input", render);
    render();
  }
  function syncPartner() { if (setP) setP(partner); }
  function state() { const m = +$("#g11MvM").value; return { box: BOXES[box], view, kind: KINDS[kind], m, seed: 1, noise: 0.5 }; }
  function render() {
    const o = state(), r = g11Check(o), bi = box;
    $("#g11MvMo").textContent = o.kind === "scale" ? "+" + Math.round(100 * o.m) + "%" : o.m.toFixed(2) + " m";
    const az = (k) => (ROOM.azimuths[k] > 0 ? "+" : ROOM.azimuths[k] < 0 ? "−" : "") + Math.abs(ROOM.azimuths[k]) + "°";
    /* views */
    const v1 = $("#g11MvV1"), v2 = $("#g11MvV2"); clear(v1); clear(v2);
    const edited = ROOM.boxes.map(b => (b.n === o.box ? g11EditedBox(b, o.kind, o.m) : b));
    g11DrawRoom(v1, G11_CAMS[partner], ROOM.boxes);
    g11DrawRoom(v2, G11_CAMS[view], edited);
    const F = G11_F[partner + "" + view], bad = css("--bad"), ink = css("--ink"), acc = css("--accent");
    for (let c = 0; c < 8; c++) {
      const a = r.obs[partner][bi][c], q = r.obs[view][bi][c];
      if (!g11Vis(a)) continue;
      const l = mv(F, [a.u, a.v, 1]), seg = clipLine(l, ROOM.W, ROOM.H);
      if (seg) svgEl("line", { x1: seg[0][0], y1: seg[0][1], x2: seg[1][0], y2: seg[1][1], stroke: bad, "stroke-width": 1.6, "stroke-opacity": 0.85 }, v2);
      svgEl("circle", { cx: a.u, cy: a.v, r: 6, fill: acc, stroke: ink, "stroke-width": 1.5 }, v1);
      if (g11Vis(q)) { const dd = epiDist(F, [a.u, a.v], [q.u, q.v]); svgEl("circle", { cx: q.u, cy: q.v, r: 6, fill: dd > TH ? bad : acc, stroke: ink, "stroke-width": 1.5 }, v2); }
    }
    $("#g11MvC1").textContent = "Partner view " + az(partner) + ": box " + o.box + "'s corners";
    $("#g11MvC2").textContent = "Edited view " + az(view) + ": box " + o.box + " " + (o.m > 0 ? KNAME[o.kind] : "unchanged") + "; lines = epipolar lines of the partner's corners";
    /* pair table */
    let h = `<table class="g11-tab g11-pairs"><thead><tr><th>Pair</th>${BOXES.map(n => `<th class="num">${n}</th>`).join("")}</tr></thead><tbody>`;
    let epiFlags = [], repFlags = [];
    r.pairs.forEach(p => {
      const withEd = p.i === view || p.j === view;
      h += `<tr${withEd ? ' class="g11-hl"' : ""}><td>${az(p.i)} / ${az(p.j)}</td>` + p.per.map((v, b) => { const f = v > TH; if (f) epiFlags.push(az(p.i) + "/" + az(p.j) + " box " + BOXES[b]); return `<td class="num${f ? " g11-flag" : ""}">${isFinite(v) ? v.toFixed(1) : "–"}</td>`; }).join("") + "</tr>";
    });
    h += `<tr class="g11-sub"><td colspan="6">Reprojection: triangulate from the other four views, project into this one</td></tr>`;
    r.rep.forEach((per, v) => {
      h += `<tr${v === view ? ' class="g11-hl"' : ""}><td>view ${az(v)}</td>` + per.map((e, b) => { const f = e > TH; if (f) repFlags.push({ v, b, e }); return `<td class="num${f ? " g11-flag" : ""}">${isFinite(e) ? e.toFixed(1) : "–"}</td>`; }).join("") + "</tr>";
    });
    h += "</tbody></table>";
    $("#g11MvTab").innerHTML = h;
    const epiMax = Math.max(...r.pairs.map(p => p.per[bi]).filter(isFinite));
    const repEd = r.rep[view][bi], worst = repFlags.length ? repFlags.reduce((a, b) => (b.e > a.e ? b : a)) : null;
    $("#g11MvRes").innerHTML = resHTML([
      ["Epipolar test, box " + o.box, epiMax.toFixed(1) + " px worst", epiFlags.length ? "flags " + epiFlags.length + " pair(s) over " + TH + " px" : "nothing over " + TH + " px: the edit passes"],
      ["Reprojection into the edited view", f2(repEd) + " px worst", worst ? "largest error: view " + az(worst.v) + ", box " + BOXES[worst.b] + " (" + worst.e.toFixed(1) + " px)" : "nothing over " + TH + " px"],
      ["Noise floor", "0.5 px per coordinate", "clean corners reach about 2 px at worst; the threshold is " + TH + " px"]
    ]);
  }
  return { init, render, _state: state };
})();

/* ================= Widget 4: time and cost per asset ================= */
/* Times and hardware from each paper's own text (see the lesson's table for sources). dev = devices used in parallel.
   "stated: false" means the paper gives no inference GPU; the widget then counts one device and says so. */
const G11_METHODS = [
  { name: "DreamFusion", kind: "opt", sec: 5400, dev: 4, hw: "TPUv4 chips", stated: true, src: "1.5 h on a 4-chip TPUv4 machine" },
  { name: "Magic3D", kind: "opt", sec: 2400, dev: 8, hw: "A100", stated: true, src: "40 min (15 + 25) on 8 A100" },
  { name: "MVDream + SDS", kind: "opt", sec: 5400, dev: 1, hw: "V100", stated: true, src: "≈ 1.5 h on one V100 (appendix; ≈ 2 h in sec. 4.2)" },
  { name: "Zero-1-to-3 + SJC", kind: "opt", sec: 1200, dev: 1, hw: "V100", stated: true, src: "20 min, measured in DreamGaussian's table 1" },
  { name: "DreamGaussian", kind: "opt", sec: 120, dev: 1, hw: "V100", stated: true, src: "2 min image-to-3D on a V100" },
  { name: "Point-E (1B)", kind: "ff", sec: 90, dev: 1, hw: "V100", stated: true, src: "1.5 V100-minutes (table 1)" },
  { name: "Shap-E", kind: "ff", sec: 13, dev: 1, hw: "V100", stated: true, src: "≈ 13 s on one V100" },
  { name: "Instant3D", kind: "ff", sec: 20, dev: 1, hw: "GPU not stated", stated: false, src: "within 20 s (abstract)" },
  { name: "LRM", kind: "ff", sec: 5, dev: 1, hw: "A100", stated: true, src: "≈ 5 s on one A100, mesh included" },
  { name: "LGM", kind: "ff", sec: 5, dev: 1, hw: "GPU not stated", stated: false, src: "≈ 5 s (4 s views + 1 s Gaussians)" },
  { name: "CLAY", kind: "ff", sec: 45, dev: 1, hw: "A100", stated: true, src: "≈ 45 s on one A100, PBR textures included" },
  { name: "TRELLIS", kind: "ff", sec: 10, dev: 1, hw: "GPU not stated", stated: false, src: "about 10 s (figure 1)" },
  { name: "TRELLIS.2 at 1024³", kind: "ff", sec: 17, dev: 1, hw: "H100", stated: true, src: "≈ 17 s on an H100 (introduction)" }
];
function g11Cost(m, assets, price) { const devH = m.sec * m.dev / 3600; return { devH, totH: devH * assets, cost: devH * assets * price, wallH: m.sec * assets / 3600 }; }
const Tc = (function () {
  const AS = [1, 10, 100, 1000, 10000];
  let ai = 3;
  function init() {
    segInit("g11TcA", "3", (v) => { ai = +v; render(); });
    $("#g11TcP").addEventListener("input", render);
    render();
  }
  function render() {
    const assets = AS[ai], price = +$("#g11TcP").value;
    $("#g11TcPo").textContent = "$" + price.toFixed(2);
    const rows = G11_METHODS.map(m => Object.assign({ m }, g11Cost(m, assets, price)));
    const lo = Math.log10(Math.min(...rows.map(r => r.devH))), hi = Math.log10(Math.max(...rows.map(r => r.devH)));
    const money = (v) => v >= 100 ? "$" + grp(v) : "$" + v.toFixed(2);
    const secs = (s) => s >= 3600 ? (s / 3600).toFixed(1) + " h" : (s >= 60 ? (s / 60).toFixed(s % 60 ? 1 : 0) + " min" : s + " s");
    let h = `<table class="g11-tab g11-cost"><thead><tr><th>Method</th><th class="num">Time per asset</th><th>Hardware</th><th class="num">Device-hours per asset</th><th>log scale</th><th class="num">${grp(assets)} asset${assets > 1 ? "s" : ""}</th></tr></thead><tbody>`;
    rows.forEach(r => {
      const w = 4 + 96 * (Math.log10(r.devH) - lo) / (hi - lo);
      h += `<tr class="${r.m.kind === "opt" ? "g11-opt" : ""}"><td>${r.m.name}</td><td class="num">${secs(r.m.sec)}</td><td>${r.m.dev > 1 ? r.m.dev + " × " : ""}${r.m.hw}${r.m.stated ? "" : " (1 assumed)"}</td><td class="num">${sig3(r.devH)}</td><td><span class="g11-bar${r.m.kind === "opt" ? " g11-bar-opt" : ""}"><span style="width:${w.toFixed(1)}%"></span></span></td><td class="num">${sig3(r.totH)} h · ${money(r.cost)}</td></tr>`;
    });
    h += "</tbody></table>";
    $("#g11TcTab").innerHTML = h;
    const df = rows[0], lrm = rows.find(r => r.m.name === "LRM");
    $("#g11TcRes").innerHTML = resHTML([
      ["DreamFusion ÷ LRM, wall clock", grp(df.m.sec / lrm.m.sec) + "×", "1.5 h against 5 s per asset"],
      ["DreamFusion ÷ LRM, device-hours", grp(df.devH / lrm.devH) + "×", "4 TPUv4 chips against one A100: not the same device"],
      [grp(assets) + " assets at $" + price.toFixed(2) + " per device-hour", money(df.cost) + " against " + money(lrm.cost), "your price; training cost not included (LRM: 128 A100 for about 3 days)"]
    ]);
  }
  return { init, render };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["The SDS gradient", "\\(\\nabla_\\theta L_{\\mathrm{SDS}} = \\mathbb{E}_{t,\\epsilon}[w(t)(\\hat\\epsilon_\\phi(z_t; y, t) - \\epsilon)\\,\\partial x/\\partial\\theta]\\), with \\(z_t = \\alpha_t x + \\sigma_t\\epsilon\\) and \\(x = g(\\theta)\\) a render. The diffusion loss's gradient with the U-Net Jacobian dropped (DreamFusion, 2022)."],
  ["What SDS optimizes", "A weighted sum over noise levels of \\(\\mathrm{KL}(q(z_t \\mid x)\\,\\|\\,p_\\phi(z_t \\mid y))\\): it pushes one render toward high noised density. Mode seeking, no term for diversity; the \\(-\\epsilon\\) term has zero mean and only reduces variance."],
  ["Why ω = 100 in DreamFusion", "Small guidance over-smooths: averaged over noise levels, the pull goes to a compromise between modes. High guidance sharpens but extrapolates: at high noise the guided fixed point is \\(m_\\varnothing + w(m_y - m_\\varnothing)\\), beyond the data, hence oversaturation. Image sampling uses about 5–30."],
  ["The Janus problem", "Multi-faced objects from SDS: each view is pushed independently toward what the 2D model finds most likely for the prompt, usually a front view. Fixes: view-dependent prompts (DreamFusion), multi-view diffusion priors (MVDream), 3D-native generators."],
  ["VSD in one line", "Replace SDS's \\(\\epsilon\\) by \\(\\epsilon_q\\), the noise prediction of the renders' own noised distribution (a LoRA trained on the renders, with the camera as input). With one particle \\(\\epsilon_q = \\epsilon\\) and VSD is SDS. Works at CFG 7.5 (ProlificDreamer, 2023)."],
  ["Multi-view diffusion", "Generate several views jointly with shared attention and camera conditioning: Zero-1-to-3 (one view, relative pose; Objaverse, 12 views per object), MVDream (4 views, inflated self-attention), SV3D (21-frame orbits from SVD). Consistent-looking, not guaranteed consistent."],
  ["Large reconstruction models", "A transformer maps images to a 3D representation in one pass: LRM (about 500M parameters, DINO features to a 3 × 64² × 80 triplane, about 5 s on an A100), LGM (4 views to 65,536 Gaussians). Trained on about 1M objects."],
  ["Structured latents (TRELLIS)", "Latents only on active voxels of a 64³ grid: about 20K voxels × 8 channels, with DINOv2 features aggregated from renders; generated in two rectified-flow stages (which voxels, then their latents); decoded to Gaussians, radiance fields or meshes."],
  ["Hunyuan3D 2.x", "Shape first (a flow DiT on a vector-set VAE latent, up to 3,072 tokens, mesh by marching cubes), then texture from multi-view diffusion baked to maps; 2.1 adds PBR (albedo, metallic, roughness) and open training code; 2.1's licence excludes the EU, UK and South Korea."],
  ["Triplane vs dense grid", "Dense \\(N^3C\\) values, triplane \\(3N^2C\\): a factor \\(N/3\\) smaller. EG3D: 3 × 256² × 32 = 6.29M against 537M. A query samples three planes and runs a small MLP."],
  ["Consistency checks", "Epipolar distance catches only errors perpendicular to the epipolar line; triangulating from the other views and reprojecting catches the rest. With cameras on a horizontal arc, horizontal shifts hide from the pairwise test."],
  ["Production needs", "Clean, watertight or at least manifold topology, a polygon budget, UV maps, PBR materials, correct scale and pivot; and data you may use: Objaverse objects carry their own CC licences, about 77K of them non-commercial."]
];

/* ================= quiz ================= */
const QS = [
  { id: "drop", type: "single", diff: 1,
    stem: "<p>DreamFusion's score distillation gradient is the gradient of the diffusion training loss with respect to the 3D parameters, with one term removed. Which?</p>",
    options: [
      ["The Jacobian of the diffusion network's output with respect to its noisy input, \\(\\partial\\hat\\epsilon/\\partial z_t\\)", "Correct. Backpropagating through the U-Net is expensive and, the paper reports, works poorly (it is poorly conditioned at small noise); without it the update is \\(w(t)(\\hat\\epsilon - \\epsilon)\\,\\partial x/\\partial\\theta\\)."],
      ["The renderer's Jacobian \\(\\partial x/\\partial\\theta\\)", "That term is kept: it is how the image-space signal reaches the NeRF's parameters."],
      ["The noise term \\(\\epsilon\\)", "Kept. It has zero mean, so in expectation it changes nothing, but it cancels most of \\(\\hat\\epsilon\\)'s noise and lowers the variance."],
      ["The weighting \\(w(t)\\)", "Kept: DreamFusion uses \\(w(t) = \\sigma_t^2\\) and notes that uniform weighting performed similarly."]
    ], correct: [0],
    explain: "<p>\\(\\nabla_\\theta L = \\mathbb{E}[w(t)(\\hat\\epsilon - \\epsilon)\\,\\frac{\\partial\\hat\\epsilon}{\\partial z_t}\\,\\alpha_t\\frac{\\partial x}{\\partial\\theta}]\\); SDS drops \\(\\partial\\hat\\epsilon/\\partial z_t\\) (and folds \\(\\alpha_t\\) into \\(w\\)). The result is still the gradient of a weighted KL between noised renders and the model's noised distribution (DreamFusion's eq. 4).</p>" },
  { id: "tri", type: "numeric", diff: 1,
    stem: "<p>EG3D's triplane has three planes of 256 × 256 with 32 channels. How many numbers does it store, in millions?</p>",
    answer: 6.29, tol: 0.01, unit: "million",
    mistakes: { 2.1: "That is one plane, 256² × 32 = 2.10M: there are three.", 537: "That is a dense 256³ × 32 grid, 536.9M: the triplane stores only the three axis-aligned planes.", 0.2: "That is 3 × 256² without the 32 channels." },
    explain: "<p>\\(3 \\times 256^2 \\times 32 = 6{,}291{,}456\\): 6.29M, against 536.9M for a dense 256³ grid with the same channels, a factor \\(N/3 = 85.3\\).</p>" },
  { id: "janus", type: "single", diff: 1,
    stem: "<p>A text-to-3D run with SDS and the prompt \"a corgi\" returns a dog with a face on the front and another on the back. What is the most direct cause?</p>",
    options: [
      ["Each sampled view is pushed toward what the 2D model finds most likely for the prompt, and for \"a corgi\" that is a front view with a face.", "Correct. Nothing in a 2D prior ties views together; the back view looks more like the prompt with a face. View-dependent prompts reduce it, multi-view priors (MVDream) largely remove it."],
      ["The NeRF's positional encoding has too few frequencies.", "Too few frequencies blur detail; they do not create a second face."],
      ["The guidance scale is too low.", "Low guidance over-smooths; the Janus problem appears at the usual high guidance too."],
      ["The camera poses were estimated wrongly by COLMAP.", "Text-to-3D samples its own cameras; there is no COLMAP step."]
    ], correct: [0],
    explain: "<p>DreamFusion appends \"front view\", \"side view\", \"back view\" or \"overhead view\" by camera angle to reduce it; MVDream calls it the multi-face Janus issue and fixes it with a prior trained on views of 3D objects.</p>" },
  { id: "toy", type: "multi", diff: 2,
    stem: "<p>In this lesson's score distillation widget (240 particles, 600 steps, class A = modes 1–4 as the prompt, seed 1), which statements are true?</p>",
    options: [
      ["SDS at w = 1 leaves most particles between modes: 30.0% land in a mode, at a mean distance of 1.72 from the origin.", "True: the average over noise levels pulls toward a compromise, the toy's version of over-smoothing."],
      ["SDS at w = 2 puts 85.8% of particles in modes, but only modes 2 and 3 get any.", "True: mode seeking; the two modes farthest from class B win."],
      ["VSD at w = 1 covers all four class-A modes, with a TV distance of 0.238.", "True, against 0.700 for SDS at the same guidance."],
      ["At w = 100 SDS collapses every particle exactly onto the centre of mode 2.", "False: at w = 100 the guided extrapolation pushes particles far past the ring (mean distance 8.08), the toy's oversaturation; none lands in a mode."]
    ], correct: [0, 1, 2],
    explain: "<p>The toy's numbers are measured; over seeds 1–5 the SDS w = 1 share in modes is 29–38% and VSD's TV 0.21–0.32. The size of w that tips the toy over (7.5) is much lower than in images, because its two classes barely overlap.</p>" },
  { id: "extrap", type: "numeric", diff: 2,
    stem: "<p>At a high noise level both the conditional and the unconditional noised distributions are close to Gaussians with the same variance, with means \\(\\alpha_t m_y\\) and \\(\\alpha_t m_\\varnothing\\). Take \\(m_\\varnothing = 0\\) and \\(|m_y| = 1.3\\). Where does the guided SDS update at that level push a particle, as a distance from the origin, for w = 7.5 (w = 1 is no guidance)?</p>",
    answer: 9.75, tol: 0.05, unit: "",
    mistakes: { 1.3: "That is w = 1: the class mean itself.", 8.45: "That is (w − 1)·1.3, the guidance term alone; the fixed point is m∅ + w(m_y − m∅).", 0.17: "That divides by w; guidance multiplies the class direction." },
    explain: "<p>The guided score \\((1-w)\\nabla\\log p_\\varnothing + w\\nabla\\log p_y\\) is zero where \\(z = \\alpha_t(m_\\varnothing + w(m_y - m_\\varnothing))\\); in terms of the render, \\(x^* = 7.5 \\times 1.3 = 9.75\\): far outside the data, which sits at radius 2. Lower noise levels pull back toward the modes, so the time-averaged result in the widget stops at a mean radius of 2.68.</p>" },
  { id: "vsd1", type: "single", diff: 2,
    stem: "<p>When does variational score distillation reduce exactly to SDS?</p>",
    options: [
      ["When the variational distribution is a single point mass (one particle), so the renders' noised distribution is one Gaussian and its noise prediction is the sampled \\(\\epsilon\\) itself.", "Correct: \\(\\epsilon_q(z_t) = (z_t - \\alpha_t x)/\\sigma_t = \\epsilon\\). ProlificDreamer states SDS is VSD with a Dirac distribution."],
      ["When the guidance scale is 7.5.", "7.5 is ProlificDreamer's choice for VSD, not a condition for equivalence."],
      ["When the LoRA has rank 1.", "The LoRA's rank sets how well it estimates the second score, not whether VSD equals SDS."],
      ["Never: VSD optimizes a different divergence.", "Both minimize a weighted KL between noised distributions; VSD does it over a distribution of 3D parameters, SDS over one point."]
    ], correct: [0],
    explain: "<p>VSD's update is \\(w(t)(\\epsilon_{\\mathrm{pre}} - \\epsilon_q)\\,\\partial g/\\partial\\theta\\). With several particles, \\(\\epsilon_q\\) includes the other particles, and the difference acts as a repulsion that keeps them spread; in the toy VSD keeps all four modes.</p>" },
  { id: "detach", type: "code", diff: 3,
    stem: "<p>A common SDS implementation in PyTorch:</p><pre><code>x = render(theta, cam)                       # differentiable\nt = randint(20, 981); eps = randn_like(x)\nz = sqrt(ab[t]) * x + sqrt(1 - ab[t]) * eps\nwith torch.no_grad():\n    e_u, e_c = unet(z, t, null), unet(z, t, text)\n    e = e_u + w * (e_c - e_u)\ng = (1 - ab[t]) * (e - eps)\nloss = 0.5 * ((x - (x - g).detach()) ** 2).sum()\nloss.backward()</code></pre><p>What does the last loss achieve?</p>",
    options: [
      ["Its gradient with respect to x is exactly g, so backward() sends the SDS gradient into theta through the renderer only, without backpropagating through the U-Net.", "Correct: d/dx of ½‖x − c‖² is x − c = g when c = x − g is a constant. Its value is ½‖g‖², which means nothing; do not log it as a training loss."],
      ["It minimizes the distance between the render and the denoised image.", "The target x − g is not the denoised image; it is a device to inject g as a gradient."],
      ["It is wrong: without the U-Net Jacobian the gradient is zero.", "The gradient is g, as intended: dropping the U-Net Jacobian is the point of SDS."],
      ["It doubles the gradient because of the square.", "The ½ cancels the 2 from the square."]
    ], correct: [0],
    explain: "<p>The no_grad block is also what makes the U-Net Jacobian disappear: e is a constant. The weight (1 − ᾱ_t) is DreamFusion's \\(\\sigma_t^2\\).</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put TRELLIS's image-to-3D inference steps in order.</p>",
    items: [
      "Encode the input image (DINOv2 features) as the condition",
      "Generate the sparse structure: which voxels of the 64³ grid are active (rectified flow on a 16³ × 8 latent)",
      "Generate the 8-channel latent of each active voxel (the structured latent)",
      "Decode the structured latent to 3D Gaussians, a radiance field or a mesh",
      "Bake appearance onto the mesh for export (textures for a game or viewer)"
    ], start: [2, 4, 0, 3, 1],
    explain: "<p>Two generation stages, then a choice of decoders from the same latent. The structure stage decides where the surface is; the latent stage decides what it looks like and its fine geometry.</p>" },
  { id: "epi", type: "single", diff: 2,
    stem: "<p>In the consistency widget, box C is moved 0.2 m sideways in the 0° view only. The pairwise epipolar test reaches only 3.0 px (noise alone reaches about 2 px); moved 0.2 m up, it reaches 27.6 px. Why the difference?</p>",
    options: [
      ["The cameras sit on a horizontal arc at one height, so epipolar lines run nearly horizontally; a sideways shift moves the corners along their lines, which the test cannot see.", "Correct. The epipolar test measures only the component perpendicular to the line; the reprojection test (triangulate from the other views) sees 25.5 px for the same sideways edit."],
      ["Box C is too small to be seen in the 0° view.", "It is visible; its corners are matched in every pair."],
      ["Vertical shifts change the box's depth.", "Moving up does not change depth much; it moves corners across the nearly horizontal lines."],
      ["The noise is larger horizontally.", "The noise is the same, 0.5 px, in both coordinates."]
    ], correct: [0],
    explain: "<p>A sideways shift in one view is what a slightly different depth would look like: the pair stays consistent with some 3D point. A third view breaks that tie, which is why multi-view checks triangulate and reproject.</p>" },
  { id: "slat", type: "numeric", diff: 3,
    stem: "<p>A dense 64³ latent grid with 8 channels against TRELLIS's structured latent with 20,000 active voxels and 8 channels (count channels only, not coordinates). How many times more numbers does the dense grid hold?</p>",
    answer: 13.1, tol: 0.1, unit: "×",
    mistakes: { 7.6: "That is the active share in percent (20,000 / 262,144 = 7.6%), not the ratio.", 172: "That is the ratio of attention pairs if every cell were a token, (262,144 / 20,000)², not of numbers stored.", 104.9: "That compares 262,144 × 8 with 20,000 alone: count 8 channels on both sides." },
    explain: "<p>\\(64^3 \\times 8 = 2{,}097{,}152\\) against \\(20{,}000 \\times 8 = 160{,}000\\): 13.1×. The saving grows with resolution, because a surface covers about \\(N^2\\) cells and the grid \\(N^3\\).</p>" },
  { id: "lrmblur", type: "single", diff: 3,
    stem: "<p>An LRM-style model trained with pixel and LPIPS losses gives sharp front views but blurry backs for single-image input. What is the best explanation?</p>",
    options: [
      ["The back is ambiguous given one image; a deterministic regressor trained with a reconstruction loss predicts something close to the average of the plausible backs, which is blurry.", "Correct. Regression to the mean under uncertainty; fixes generate the missing views first (Instant3D, LGM with multi-view diffusion) or generate in a 3D latent space (TRELLIS, Hunyuan3D)."],
      ["The triplane's resolution, 64 × 64, is too low for the back only.", "Resolution limits both sides equally."],
      ["DINO features cannot encode backs.", "The encoder sees only the front; the issue is what the decoder must guess, not the features."],
      ["The model overfits the training set's backs.", "Overfitting would give sharp (memorized) backs, not blurry ones."]
    ], correct: [0],
    explain: "<p>The same reason L2-trained image models blur (13.1): under a squared loss the optimum is the conditional mean. A generative model samples one plausible back instead.</p>" },
  { id: "prod", type: "multi", diff: 2,
    stem: "<p>A game studio wants generated props for a mobile game. Which are real requirements on the output, beyond looking right in a turntable render?</p>",
    options: [
      ["A polygon budget (for example a few thousand triangles for a small prop) and a clean, preferably manifold mesh", "Yes: generators output dense marching-cubes meshes that need retopology or decimation."],
      ["UV maps and PBR textures (albedo, roughness, metallic) rather than lighting baked into the colour", "Yes: baked lighting looks wrong under the game's lights; Hunyuan3D 2.1 and CLAY generate PBR maps for this reason."],
      ["Known licence and provenance of the training data", "Yes: commercial use depends on it; Objaverse objects carry their creators' licences, some non-commercial."],
      ["A CLIP R-Precision above the ground-truth images' score", "No: CLIP scores are a screening metric, not a production requirement, and beating real images on them usually means the metric was overfitted."]
    ], correct: [0, 1, 2],
    explain: "<p>Also: correct real-world scale and pivot, level of detail variants, and collision meshes. Human review stays in the loop for hero assets.</p>" },
  { id: "clip", type: "single", diff: 3,
    stem: "<p>DreamFusion's table 1 reports CLIP R-Precision 75.1 (ViT-B/32, colour renders) against 68.3 for Dream Fields as originally reported. What caveat does the same paper give?</p>",
    options: [
      ["The authors' reimplementation of Dream Fields scores 78.6 on the same model, and a 99.9 with CLIP B/16 is likely overfit because that CLIP also guided training.", "Correct. A metric computed with the model that guided the optimization rewards fitting that model; evaluate with a held-out model and with humans."],
      ["The numbers come from different prompts.", "Both use the same prompt set; the caveat is about the metric."],
      ["R-Precision cannot be computed for NeRFs.", "It is computed on renders, like any image."],
      ["DreamFusion's geometry scores are higher than its colour scores.", "No: geometry (textureless) scores are lower, 42.5 on B/32."]
    ], correct: [0],
    explain: "<p>That is why later work adds human studies and geometry checks, and why 3D evaluation stays harder than 2D (13.11).</p>" },
  { id: "cost", type: "numeric", diff: 3,
    stem: "<p>Magic3D reports 40 minutes per asset on 8 A100 GPUs. How many A100-hours do 1,000 assets take?</p>",
    answer: 5333, tol: 5, unit: "A100-hours",
    mistakes: { 667: "That is wall-clock hours (1,000 × 40 min): multiply by the 8 GPUs.", 320000: "That is A100-minutes: divide by 60.", 5.33: "That is per asset." },
    explain: "<p>\\(40/60 \\times 8 = 5.33\\) A100-hours per asset, 5,333 for 1,000. LRM's 5 s on one A100 gives 1.39 A100-hours for the same 1,000 assets (training excluded).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "sdsderiv", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the score distillation sampling gradient from the diffusion training loss. Say what it optimizes, why DreamFusion needs a guidance scale of 100, and what that costs.",
    model: `<p><b>Setup.</b> A differentiable renderer gives \\(x = g(\\theta, c)\\). The diffusion loss on that image: \\(L(\\theta) = \\mathbb{E}_{t,\\epsilon}[w(t)\\|\\hat\\epsilon_\\phi(\\alpha_t x + \\sigma_t\\epsilon; y, t) - \\epsilon\\|^2]\\).</p>
<p><b>Gradient.</b> Chain rule: \\(\\nabla_\\theta L = \\mathbb{E}[w(t)(\\hat\\epsilon - \\epsilon)\\,\\frac{\\partial\\hat\\epsilon}{\\partial z_t}\\,\\alpha_t\\,\\frac{\\partial x}{\\partial\\theta}]\\) (constants into \\(w\\)). The U-Net Jacobian is expensive and poorly conditioned; dropping it gives \\(\\nabla_\\theta L_{\\mathrm{SDS}} = \\mathbb{E}[w(t)(\\hat\\epsilon - \\epsilon)\\,\\partial x/\\partial\\theta]\\).</p>
<p><b>What it is.</b> With \\(\\hat\\epsilon = -\\sigma_t\\nabla\\log p_t(z_t \\mid y)\\), the expected update moves the render up the noised log-density; DreamFusion shows it is the gradient of \\(\\mathbb{E}_t[\\frac{\\sigma_t}{\\alpha_t}w(t)\\,\\mathrm{KL}(q(z_t \\mid x)\\,\\|\\,p_\\phi(z_t \\mid y))]\\). The \\(-\\epsilon\\) term has zero mean and acts as a control variate.</p>
<p><b>Guidance.</b> The objective is mode seeking over one point: no entropy term. At low guidance the average over noise levels pulls toward a compromise, so results are smooth and dull. Guidance \\(\\tilde\\epsilon = \\epsilon_\\varnothing + w(\\epsilon_y - \\epsilon_\\varnothing)\\) sharpens, but at high noise its fixed point is \\(m_\\varnothing + w(m_y - m_\\varnothing)\\), outside the data: oversaturated colours, over-smooth geometry, little diversity across seeds, and the Janus problem from per-view mode seeking. VSD (CFG 7.5) and multi-view priors are the standard fixes.</p>`,
    must: ["Chain rule with the U-Net Jacobian, and dropping it", "Final form w(t)(ε̂ − ε)∂x/∂θ", "Mode seeking / KL interpretation", "High guidance: oversaturation and low diversity"],
    nice: ["The −ε term as a zero-mean control variate"],
    senior: ["Gaussian fixed-point argument for extrapolation, and VSD as the single-particle generalization"],
    flags: ["Claims SDS samples from the model", "Says the renderer Jacobian is dropped"],
    follow: ["Why does uniform weighting work about as well as σ²?", "What happens if you keep the U-Net Jacobian?", "How would you pick t's range?"] },
  { id: "families", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare three families of 3D generators: optimization with score distillation, multi-view diffusion followed by a reconstruction model, and native 3D latent diffusion. Cover speed, quality, consistency, diversity, data needs and failure modes.",
    model: `<p><b>Score distillation</b> (DreamFusion, Magic3D, ProlificDreamer): no 3D training data, any prompt a 2D model knows; per-asset optimization of 40 min to hours on several GPUs (DreamFusion 1.5 h on 4 TPUv4 chips); mode seeking gives oversaturation and low diversity, and per-view optimization gives the Janus problem. Good for open-vocabulary concepts, bad for throughput.</p>
<p><b>Multi-view diffusion + reconstruction</b> (Zero-1-to-3, MVDream, SV3D; then LRM, Instant3D, LGM): seconds per asset (Instant3D within 20 s, LGM about 5 s). Views are generated jointly, so they look consistent but are not guaranteed to be; residual inconsistency becomes ghosting or blur in the reconstruction. Needs multi-view renders of 3D datasets plus 2D pretraining.</p>
<p><b>Native 3D latent diffusion</b> (CLAY, TRELLIS, Hunyuan3D 2.x, TRELLIS.2, SAM 3D): a VAE compresses shapes into latents (vector sets, structured sparse voxels), a diffusion or flow transformer generates them; consistent by construction, good geometry, seconds to a minute (TRELLIS about 10 s, TRELLIS.2 about 17 s at 1024³ on an H100). Needs large, cleaned 3D datasets (500K–1M assets), and inherits their licences and biases; weaker on concepts rare in 3D data, which is why conditioning on images from 2D models is common.</p>
<p><b>Judgment.</b> For production throughput and editable meshes: native 3D, with a 2D model upstream for text. For odd concepts or research: distillation. Multi-view plus reconstruction sits in between and is still the common single-image route.</p>`,
    must: ["Speed difference with numbers", "Consistency by construction vs by attention", "Data requirements of each", "One failure mode per family"],
    nice: ["Diversity: SDS mode seeking vs sampling"],
    senior: ["Chooses by requirement (throughput, topology, licences) and mentions hybrid pipelines"],
    flags: ["Treats multi-view diffusion as exactly consistent", "Ignores data licences"],
    follow: ["Where does SAM 3D's data engine fit?", "What would you measure to pick between two native models?", "When would you still use SDS in 2026?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your image-to-3D pipeline (multi-view diffusion to four views, then a feed-forward Gaussian reconstructor) produces assets with ghosted double edges on thin parts and a blurry back. How do you find the cause and fix it?",
    model: `<p><b>Hypotheses.</b> (1) The four generated views are not geometrically consistent, so the reconstructor averages two positions (ghosting). (2) The camera poses given to the reconstructor do not match the ones the diffusion model generated (convention or elevation mismatch). (3) The back is under-determined and the reconstructor regresses to the mean. (4) Resolution: 256 px inputs cannot hold thin parts.</p>
<p><b>Tests.</b> Match features between generated views and run the consistency checks of this lesson with the requested cameras: epipolar distance per pair and, because horizontal errors hide on a horizontal orbit, triangulate-and-reproject per view. Large errors localized to one view or one part confirm (1). Render the reconstruction at the input cameras and measure PSNR per view: a view the reconstruction cannot match points to inconsistency or a pose error. Swap in ground-truth renders of a test object as input: if ghosting disappears, the generator is at fault; if not, the reconstructor or poses are. Check conventions (OpenCV vs OpenGL, elevation sign) with a known object.</p>
<p><b>Fixes.</b> Better multi-view prior (more views, video-model orbits such as SV3D), filtering of inconsistent samples by the reprojection check, re-generation with another seed, or a native 3D generator for the category; for the back, generate more views or add SDS refinement on unseen regions (SV3D's masked SDS).</p>`,
    must: ["Inconsistent views as a hypothesis, with a test", "Pose/convention mismatch as a hypothesis", "Ground-truth input ablation"],
    nice: ["Per-view re-rendering error"],
    senior: ["Knows the epipolar test misses along-line errors and adds reprojection"],
    flags: ["Only tunes the reconstructor's learning rate", "Blames the renderer without testing"],
    follow: ["How would you automate rejection of bad generations?", "What threshold would you pick and how?", "How does this change with a native 3D generator?"] },
  { id: "retail", code: "S", label: "System design", diff: 2,
    prompt: "Design a system that turns sellers' product photos into 3D models for an AR \"view in your room\" feature on a marketplace with millions of listings.",
    model: `<p><b>Requirements.</b> Real scale (the AR placement must be the right size), plausible appearance from a few casual photos, seconds to minutes per item, low cost per item, a human-free path for the long tail, and no misleading the buyer: the model must match the product.</p>
<p><b>Pipeline.</b> Segment the product (7.7); if the seller gives several photos with parallax, reconstruct (15.8–15.10: feed-forward reconstruction then splats or a mesh) because measured beats inferred; with one photo, use an image-to-3D model that predicts shape, texture and layout (SAM 3D, which Meta's November 2025 post says supports Marketplace's View in Room). Scale from category priors, listed dimensions or a reference object. Export a decimated, textured mesh (glTF/USDZ) with PBR maps.</p>
<p><b>Quality control.</b> Render the model at the input camera and compare with the photo (silhouette IoU, LPIPS); flag low scores for re-capture prompts to the seller or human review; category-level human audits. Label generated models as approximate.</p>
<p><b>Cost.</b> At 5–60 s per item on one GPU, a million items is about 1,400–17,000 GPU-hours; batch offline, cache, regenerate only when photos change. Measure conversion and returns with an A/B test (16.4).</p>`,
    must: ["Reconstruction when views exist, generation when not", "Scale handling", "Automatic quality check against the input photo", "Throughput and cost estimate"],
    nice: ["Export formats and PBR for AR engines"],
    senior: ["Honesty to buyers (approximate models), seller re-capture loop, and online metrics"],
    flags: ["Uses SDS optimization per listing", "No quality gate"],
    follow: ["How do you handle transparent or shiny products?", "How would you detect a model that is the wrong size?", "What if a seller uploads a photo of a different product?"] },
  { id: "trellis", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss TRELLIS (Structured 3D Latents for Scalable and Versatile 3D Generation, CVPR 2025): its core idea, what the representation buys, how it is trained and evaluated, and its limitations.",
    model: `<p><b>Idea.</b> A structured latent (SLAT): a sparse set of active voxels on a 64³ grid (about 20K on average), each with an 8-channel latent. Features come from DINOv2 applied to many renders of the object and averaged into each voxel; a sparse VAE learns latents that several decoders turn into 3D Gaussians, radiance fields or meshes.</p>
<p><b>Generation.</b> Two rectified-flow transformers: the first generates the sparse structure (a 64³ occupancy compressed to a 16³ × 8 latent), the second the latents on the active voxels. Models up to about 2B parameters, trained on about 500K assets from Objaverse-XL, ABO, 3D-FUTURE and HSSD; 50 sampling steps with CFG 3; about 10 s per asset by the paper's figure.</p>
<p><b>What it buys.</b> Cost ∝ surface, not volume (13× fewer numbers than a dense 64³ × 8 latent); one latent, several output formats; local editing by regenerating chosen voxels.</p>
<p><b>Limits to probe.</b> 64³ structure limits thin detail (TRELLIS.2 moves to 1024³ with a 16× compressed latent); appearance is baked, not PBR (TRELLIS.2 adds materials); training data licences; evaluation uses a 1,250-asset subset of Toys4k with CLIP score, Fréchet and kernel distances on Inception, DINOv2 and PointNet++ features, and a user study (104 participants; TRELLIS chosen in 94.5% of image-to-3D trials), so it measures distribution match and preference more than geometric accuracy; the inference GPU for the 10 s is not stated.</p>`,
    must: ["Sparse active voxels with per-voxel latents", "Two-stage generation (structure then latents)", "Multiple decoders"],
    nice: ["Numbers: 64³, 20K voxels, 8 channels, 500K assets"],
    senior: ["Limitations and how TRELLIS.2 addresses them; evaluation critique"],
    flags: ["Calls it a NeRF", "Claims it is trained from images only"],
    follow: ["Why DINOv2 features rather than RGB?", "How would you make it output PBR materials?", "What breaks at 256³ and why?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m15-l11",
  setup() {
    Sd.init(); Rp.init(); Mv.init(); Tc.init();
    Course.onTheme(() => { Sd.render(); Rp.render(); Mv.render(); Tc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
